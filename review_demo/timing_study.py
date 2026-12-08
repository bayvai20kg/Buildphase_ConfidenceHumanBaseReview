"""Matched CVAT trials for manual annotation and prelabel review."""

import random
import uuid
from datetime import datetime

from review_demo import cvat_workflow


TIMING_SESSIONS_DDL = """
CREATE TABLE IF NOT EXISTS timing_sessions (
  parent TEXT NOT NULL REFERENCES batches,
  batch TEXT NOT NULL UNIQUE REFERENCES batches,
  reviewer TEXT NOT NULL,
  method TEXT NOT NULL CHECK(method IN ('manual','review')),
  subset TEXT NOT NULL CHECK(subset IN ('1','2','3')),
  PRIMARY KEY(parent,reviewer,method)
);
"""


def schema(conn):
    with conn:
        conn.execute("BEGIN IMMEDIATE")
        definition = conn.execute("SELECT sql FROM sqlite_master WHERE name='timing_sessions'").fetchone()
        if definition is None:
            conn.execute(TIMING_SESSIONS_DDL)
        elif "'3'" not in definition[0]:
            conn.execute("ALTER TABLE timing_sessions RENAME TO timing_sessions_legacy")
            conn.execute(TIMING_SESSIONS_DDL)
            conn.execute("INSERT INTO timing_sessions SELECT * FROM timing_sessions_legacy")
            conn.execute("DROP TABLE timing_sessions_legacy")


def plan(conn, parent, batch, config, reviewers):
    images = [r[0] for r in conn.execute("SELECT id FROM tasks WHERE batch=? ORDER BY rowid", (parent,))]
    group_count = len(reviewers)
    if len(images) < group_count:
        raise ValueError(f"Cần ít nhất {group_count} ảnh để chia {group_count} nhóm.")
    random.Random(f"timing:{parent}").shuffle(images)
    children = []
    for index in range(group_count):
        subset = images[index::group_count]
        for offset, method in enumerate(("manual", "review")):
            reviewer = reviewers[(index + offset) % group_count]
            child = uuid.uuid4().hex
            title = "Gán từ đầu" if method == "manual" else "Review prelabel"
            conn.execute("INSERT INTO batches VALUES(?,?,?,?)",
                         (child, f'{batch["name"]} · {title} · nhóm {index + 1}', batch["source"], batch["rate"]))
            conn.executemany("""
                INSERT INTO tasks(id,batch,name,image,mime,w,h,preds,gt,risk,flags,route,errors)
                SELECT ?,?,name,image,mime,w,h,CASE WHEN ?='manual' THEN '[]' ELSE preds END,
                       'null',risk,flags,'review','null'
                FROM tasks WHERE id=?
            """, [(f"{child}-{i:04d}", child, method, original) for i, original in enumerate(subset)])
            cvat_workflow.plan(conn, child, {**config, "users": [reviewer]})
            conn.execute("INSERT INTO timing_sessions VALUES(?,?,?,?,?)",
                         (parent, child, reviewer, method, str(index + 1)))
            children.append(child)
    return children


def _analytics_after_completion(job_updated, events_synced):
    if not job_updated or not events_synced:
        return False
    try:
        return datetime.fromisoformat(events_synced) >= datetime.fromisoformat(job_updated)
    except (TypeError, ValueError):
        return False


def status(conn, parent):
    sessions = conn.execute("""
        SELECT batch, reviewer, method, subset FROM timing_sessions WHERE parent=?
        ORDER BY subset,method
    """, (parent,)).fetchall()
    if not sessions:
        return None
    entries = []
    for row in sessions:
        snapshot = cvat_workflow.status(conn, row["batch"])
        group = snapshot["groups"][0]
        jobs = snapshot["jobs"]
        first = jobs[0]
        completed = sum(j["returned"] for j in jobs)
        timed = {}
        for job in jobs:
            for name, activity in job["activity"].items():
                if activity.get("milliseconds", 0):
                    timed[name] = timed.get(name, 0) + activity["milliseconds"]
        valid = (completed == len(jobs) and all(j["assignee"] == row["reviewer"] for j in jobs)
                 and _analytics_after_completion(first["updated"], group["events_synced"]))
        seconds = timed[row["reviewer"]] / 1000 if valid and set(timed) == {row["reviewer"]} else None
        entries.append({
            "reviewer": row["reviewer"], "method": row["method"], "subset": row["subset"],
            "images": len(jobs), "completed": completed, "state": first["state"],
            "job_url": first["url"], "seconds": seconds,
            "seconds_per_image": seconds / len(jobs) if seconds is not None else None,
            "error": snapshot["error"] or group["events_error"] or (
                "Analytics ghi nhận nhiều người làm trên job này." if set(timed) - {row["reviewer"]} else None),
        })
    totals = {}
    for method in ("manual", "review"):
        arm = [e for e in entries if e["method"] == method]
        images = sum(e["images"] for e in arm)
        seconds = sum(e["seconds"] for e in arm) if all(e["seconds"] is not None for e in arm) else None
        totals[method] = {"images": images, "completed": sum(e["completed"] for e in arm),
                          "seconds": seconds, "seconds_per_image": seconds / images if seconds is not None else None}
    manual = totals["manual"]["seconds"]
    review = totals["review"]["seconds"]
    rate = (1 - review / manual) * 100 if manual and review is not None else None
    return {"sessions": entries, "totals": totals, "time_saved_pct": rate}
