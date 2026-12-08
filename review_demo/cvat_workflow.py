"""Persist CVAT assignments and the last review/analytics snapshot in SQLite."""

import json
import logging
import threading
from contextlib import closing

from review_demo.cvat import Client, CvatError, now, settings, summarize_events

lock = threading.Lock()
logger = logging.getLogger(__name__)


def schema(conn):
    conn.executescript("""
    CREATE TABLE IF NOT EXISTS cvat_batches (
      batch TEXT PRIMARY KEY REFERENCES batches, url TEXT, org TEXT, error TEXT, synced TEXT
    );
    CREATE TABLE IF NOT EXISTS cvat_groups (
      batch TEXT REFERENCES cvat_batches, member TEXT, task_id INTEGER, upload_request TEXT,
      seeded_at TEXT, ready INTEGER DEFAULT 0, events_request TEXT, events_synced TEXT, events_error TEXT,
      PRIMARY KEY(batch, member)
    );
    CREATE TABLE IF NOT EXISTS cvat_jobs (
      task TEXT PRIMARY KEY REFERENCES tasks, member TEXT, frame INTEGER, job_id INTEGER,
      stage TEXT, state TEXT, assignee TEXT, updated TEXT, labels TEXT, activity TEXT
    );
    """)


def plan(conn, bid, config):
    conn.execute("INSERT INTO cvat_batches(batch,url,org) VALUES(?,?,?)",
                 (bid, config["url"], config["org"]))
    rows = conn.execute("""SELECT id FROM tasks WHERE batch=? AND route IN ('review','gt_check','spot')
                           ORDER BY CASE route WHEN 'review' THEN 0 WHEN 'gt_check' THEN 1 ELSE 2 END,
                           risk DESC, id""", (bid,))
    for index, row in enumerate(rows):
        member = config["users"][index % len(config["users"])]
        conn.execute("INSERT OR IGNORE INTO cvat_groups(batch,member) VALUES(?,?)", (bid, member))
        conn.execute("INSERT INTO cvat_jobs(task,member) VALUES(?,?)", (row["id"], member))
    if not config["url"]:
        stamp = now()
        conn.execute("UPDATE cvat_batches SET synced=? WHERE batch=?", (stamp, bid))
        conn.execute("UPDATE cvat_groups SET ready=1,events_synced=? WHERE batch=?", (stamp, bid))
        conn.execute("""UPDATE cvat_jobs SET job_id=rowid,assignee=member,stage='annotation',state='new'
                        WHERE task IN (SELECT id FROM tasks WHERE batch=?)""", (bid,))


def save_sample_review(conn, task, member, labels, seconds, operations, stamp):
    row = conn.execute("SELECT member,activity FROM cvat_jobs WHERE task=?", (task,)).fetchone()
    if not row or row["member"] != member:
        raise CvatError("Hãy lưu bằng tên thành viên được giao ảnh mẫu.")
    activity = json.loads(row["activity"] or "{}")
    totals = activity.setdefault(member, dict(milliseconds=0, added=0, updated=0, deleted=0))
    totals["milliseconds"] += seconds * 1000
    for name in operations:
        totals[name] += operations[name]
    conn.execute("""UPDATE cvat_jobs SET labels=?,state='completed',updated=?,activity=? WHERE task=?""",
                 (json.dumps(labels), stamp, json.dumps(activity), task))


def status(conn, bid):
    batch = conn.execute("SELECT * FROM cvat_batches WHERE batch=?", (bid,)).fetchone()
    if batch is None:
        return None
    result = dict(batch)
    result["practice"] = not bool(result["url"])
    result["groups"] = [dict(r) for r in conn.execute("""
        SELECT member,task_id,ready,events_synced,events_error FROM cvat_groups WHERE batch=? ORDER BY rowid
    """, (bid,))]
    result["jobs"] = [dict(r) for r in conn.execute("""
        SELECT j.task,t.name,t.route,j.member,j.job_id,j.stage,j.state,j.assignee,j.updated,
               j.labels IS NOT NULL AS returned,j.activity
        FROM cvat_jobs j JOIN tasks t ON t.id=j.task WHERE t.batch=? ORDER BY t.rowid
    """, (bid,))]
    task_ids = {group["member"]: group["task_id"] for group in result["groups"]}
    for job in result["jobs"]:
        job["activity"] = json.loads(job["activity"]) if job["activity"] else {}
        jid = job["job_id"]
        job["url"] = (f'{result["url"]}/tasks/{task_ids[job["member"]]}/jobs/{jid}'
                      if jid and not result["practice"] else None)
    return result


def update_group(conn, group, **values):
    assignments = ",".join(f"{name}=?" for name in values)
    conn.execute(f"UPDATE cvat_groups SET {assignments} WHERE batch=? AND member=?",
                 (*values.values(), group["batch"], group["member"]))
    conn.commit()
    group.update(values)


def dispatch(conn, client, group, users, classes, original_labels):
    member, bid = group["member"], group["batch"]
    rows = [dict(r) for r in conn.execute("""
        SELECT t.id,t.mime,t.image,t.preds FROM tasks t JOIN cvat_jobs j ON j.task=t.id
        WHERE t.batch=? AND j.member=? ORDER BY t.rowid
    """, (bid, member))]
    task_id = group["task_id"]
    if task_id is None:
        task_id = client.create_task(f"M29 {bid} {member}", classes)
        update_group(conn, group, task_id=task_id)
    request = group["upload_request"]
    if not request and not group["seeded_at"]:
        task = client.json("GET", f"api/tasks/{task_id}")
        if not task["size"]:
            request = client.upload(task_id, rows)
            update_group(conn, group, upload_request=request)
    if request and not group["seeded_at"] and not client.result(request):
        return
    jobs = client.assignments(task_id, rows)
    if not group["seeded_at"]:
        for row in rows:
            row["preds"] = json.loads(row["preds"])
        client.seed(task_id, jobs, client.label_ids(task_id, classes), original_labels)
        update_group(conn, group, seeded_at=now())
    remote = client.jobs(task_id)
    for row, frame, job_id in jobs:
        if (remote[job_id].get("assignee") or {}).get("id") != users[member]:
            client.json("PATCH", f"api/jobs/{job_id}", json={"assignee": users[member]})
        conn.execute("UPDATE cvat_jobs SET frame=?,job_id=? WHERE task=?", (frame, job_id, row["id"]))
        conn.commit()
    update_group(conn, group, ready=1)


def pull_labels(conn, client, group, classes, validate_boxes, fresh):
    task_id = group["task_id"]
    remote = client.jobs(task_id)
    if client.json("GET", f"api/tasks/{task_id}/data/meta").get("deleted_frames"):
        raise CvatError("Task CVAT có frame bị xóa. Kiểm tra lại trên CVAT trước khi xuất nhãn.")
    rows = list(conn.execute("""
        SELECT j.*,t.w,t.h FROM cvat_jobs j JOIN tasks t ON j.task=t.id
        WHERE t.batch=? AND j.member=?
    """, (group["batch"], group["member"])))
    label_ids = None
    changes = []
    for row in rows:
        job = remote.get(row["job_id"])
        if not job or job["start_frame"] != row["frame"] or job["stop_frame"] != row["frame"]:
            raise CvatError(f"Job {row['job_id']} đã đổi hoặc không còn trên CVAT.")
        stage, state, updated = job["stage"], job["state"], job.get("updated_date")
        labels = row["labels"]
        if state != "completed":
            labels = None
        elif fresh or labels is None or updated is None or updated != row["updated"]:
            if label_ids is None:
                label_ids = client.label_ids(task_id, classes)
            raw = client.completed_labels(row["job_id"], row["frame"], label_ids)
            try:
                labels = json.dumps(validate_boxes(raw, row["w"], row["h"]))
            except (TypeError, ValueError, KeyError) as exc:
                raise CvatError(f"Job {row['job_id']} có tọa độ box không hợp lệ.") from exc
        assignee = (job.get("assignee") or {}).get("username")
        changes.append((stage, state, assignee, updated, labels, row["task"]))
    conn.executemany("""UPDATE cvat_jobs SET stage=?,state=?,assignee=?,updated=?,labels=?
                        WHERE task=?""", changes)
    conn.commit()
    return {r["job_id"]: r["task"] for r in rows}


def pull_events(conn, client, group, jobs):
    request = group["events_request"]
    try:
        if not request:
            request = client.start_events(group["task_id"], group["seeded_at"])
            update_group(conn, group, events_request=request, events_error=None)
            return
        result = client.result(request)
        if not result:
            return
        if not result.get("result_url"):
            raise CvatError("CVAT không trả đường dẫn tới CSV sự kiện.")
        data = client.request("GET", result["result_url"]).content.decode("utf-8-sig")
        activity = summarize_events(data, jobs, group["seeded_at"])
        for jid, tid in jobs.items():
            conn.execute("UPDATE cvat_jobs SET activity=? WHERE task=?", (json.dumps(activity[jid]), tid))
        update_group(conn, group, events_request=None, events_synced=now(), events_error=None)
    except (CvatError, UnicodeError, ValueError) as exc:
        update_group(conn, group, events_request=None, events_error=f"Chưa đồng bộ analytics. {exc}")


def sync(db, bid, classes, original_labels, validate_boxes, *, fresh=False):
    """Run one sync step. Fresh export checks completed state again without writing to CVAT."""
    if not lock.acquire(blocking=fresh):
        return
    try:
        with closing(db()) as conn:
            batch = conn.execute("SELECT * FROM cvat_batches WHERE batch=?", (bid,)).fetchone()
            if not batch:
                return
            groups = [dict(row) for row in conn.execute("SELECT * FROM cvat_groups WHERE batch=?", (bid,))]
            if not groups:
                return
            config = settings()
            try:
                if not config["enabled"] or (config["url"], config["org"]) != (batch["url"], batch["org"]):
                    raise CvatError("Cần kết nối lại đúng địa chỉ và Organization CVAT của lô này.")
                with Client(config) as client:
                    errors = []
                    for group in groups:
                        try:
                            if not group["ready"] and not fresh:
                                users = client.users([group["member"]])
                                dispatch(conn, client, group, users, classes, original_labels)
                            if group["ready"]:
                                jobs = pull_labels(conn, client, group, classes, validate_boxes, fresh)
                                if not fresh:
                                    pull_events(conn, client, group, jobs)
                        except CvatError as exc:
                            conn.rollback()
                            errors.append(f'{group["member"]}: {exc}')
                    if errors:
                        raise CvatError(" ".join(errors))
                    conn.execute("UPDATE cvat_batches SET error=NULL,synced=? WHERE batch=?", (now(), bid))
                    conn.commit()
            except (CvatError, KeyError, TypeError, ValueError) as exc:
                conn.rollback()
                if not isinstance(exc, CvatError):
                    logger.exception("Unexpected CVAT response for batch %s", bid)
                    exc = CvatError("Phản hồi CVAT thiếu dữ liệu cần thiết. Kiểm tra phiên bản CVAT.")
                conn.execute("UPDATE cvat_batches SET error=? WHERE batch=?", (str(exc), bid))
                conn.commit()
                if fresh:
                    raise exc
    finally:
        lock.release()
