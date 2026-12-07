"""
M29 — Pilot CVAT Packager & Estimator Builder
---------------------------------------------
Chạy sau khi tải pilot_results.zip từ Kaggle (5_pilot.ipynb) và giải nén vào results/pilot/:
  1. Tự động gom đúng 100 ảnh đầu hàng đợi từ dataset/pilot/ sang results/pilot/cvat_upload_100_images/
     để kéo-thả lên CVAT cùng file cvat_pilot_sample_100_coco.json.
  2. Đọc bảng log thời gian review người thật (results/pilot/cvat_pilot_timing_log.csv) sau khi bạn
     bấm giờ trên CVAT (10-100 ảnh) để tính toàn bộ chỉ số Estimator Spreadsheet:
       - T_total (phút công)
       - Time Saving (%)
       - N_reviewers (số nhân sự tối thiểu theo ca & deadline)
       - MAPE (%) kiểm chứng sai số dự báo theo các lô (batch)
"""
import argparse
import csv
import json
import math
import shutil
from pathlib import Path
import numpy as np


def package_cvat_images(pilot_dir: Path, queue_path: Path, out_img_dir: Path, top_k: int = 100, domain: str = "bdd100k") -> int:
    queue = json.loads(queue_path.read_text(encoding="utf-8"))
    if domain != "all":
        queue = [item for item in queue if item.get("domain") == domain]
    out_img_dir.mkdir(parents=True, exist_ok=True)
    copied = 0
    for item in queue[:top_k]:
        src = pilot_dir / item["rel_path"]
        if src.exists():
            shutil.copy2(src, out_img_dir / src.name)
            copied += 1
    return copied


def build_estimator(
    report_path: Path,
    timing_csv: Path,
    out_csv: Path,
    domain: str = "bdd100k",
    n_prod: int = 8000,
    shift_hours: float = 6.0,
    deadline_days: float = 3.0,
    default_manual_sec: float = 90.0,
) -> dict:
    report = json.loads(report_path.read_text(encoding="utf-8"))
    domains = report.get("domains", {})
    if domain in domains:
        q_size = domains[domain].get("review_imgs", 0)
        total_pilot = max(1, domains[domain].get("total_imgs", 0))
        spot_info = domains[domain].get("spot_check_5pct", {})
    else:
        audit = report.get("production_5pct_audit", {})
        comb = audit.get("combined_all_domains_ref", audit)
        q_size = comb.get("review_queue_size", 0)
        a_size = comb.get("auto_accept_size", 0)
        total_pilot = max(1, q_size + a_size)
        spot_info = comb
    review_rate = q_size / total_pilot

    review_secs, manual_secs = [], []
    if timing_csv.exists():
        with open(timing_csv, "r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                rs = row.get("review_sec", "").strip()
                ms = row.get("manual_sec", "").strip()
                if rs:
                    review_secs.append(float(rs))
                if ms:
                    manual_secs.append(float(ms))

    if not review_secs:
        return {
            "status": "WAITING_FOR_CVAT_TIMING",
            "domain_scope": domain,
            "review_rate_pct": round(review_rate * 100.0, 2),
            "spot_check_5pct": spot_info,
            "message": f"Chưa có cột review_sec trong {timing_csv}. Hãy bấm giờ 20-100 ảnh trên CVAT rồi điền vào cột review_sec và chạy lại script.",
        }

    mean_review = float(np.mean(review_secs))
    mean_manual = float(np.mean(manual_secs)) if manual_secs else default_manual_sec

    t_total_min = (review_rate * n_prod * mean_review) / 60.0
    t_manual_min = (n_prod * mean_manual) / 60.0
    time_saving_pct = (1.0 - (review_rate * mean_review) / max(1e-6, mean_manual)) * 100.0
    n_reviewers = math.ceil(t_total_min / (shift_hours * 60.0 * deadline_days))

    # Tính MAPE theo từng lô 5 ảnh trên nửa sau (nếu có >= 20 ảnh đã bấm giờ)
    mape_pct = None
    if len(review_secs) >= 20:
        half = len(review_secs) // 2
        pred_sec = float(np.mean(review_secs[:half]))
        batches = [review_secs[i : i + 5] for i in range(half, len(review_secs), 5) if len(review_secs[i : i + 5]) >= 3]
        if batches:
            apes = [abs(sum(b) - pred_sec * len(b)) / max(1e-6, sum(b)) * 100.0 for b in batches]
            mape_pct = round(float(np.mean(apes)), 2)

    summary = {
        "status": "OK",
        "domain_scope": domain,
        "n_timed_review_imgs": len(review_secs),
        "n_timed_manual_imgs": len(manual_secs),
        "review_rate_pct": round(review_rate * 100.0, 2),
        "mean_review_sec_per_img": round(mean_review, 2),
        "mean_manual_sec_per_img": round(mean_manual, 2),
        "n_prod_imgs": n_prod,
        "t_manual_total_min": round(t_manual_min, 1),
        "t_policy_total_min": round(t_total_min, 1),
        "time_saving_pct": round(time_saving_pct, 2),
        "shift_hours_per_day": shift_hours,
        "deadline_days": deadline_days,
        "n_reviewers_required": n_reviewers,
        "mape_pct": mape_pct,
        "spot_check_5pct_p_hat_pct": spot_info.get("p_hat_pct"),
        "spot_check_5pct_ci95_upper_pct": spot_info.get("ci95_upper_pct"),
    }

    with open(out_csv, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Metric", "Value", "Description"])
        for k, v in summary.items():
            w.writerow([k, v, ""])

    return summary


def main() -> None:
    ap = argparse.ArgumentParser(description="Package Top-100 Pilot images for CVAT & build Estimator CSV")
    ap.add_argument("--pilot-dir", type=Path, default=Path("dataset/pilot"))
    ap.add_argument("--results-dir", type=Path, default=Path("results/pilot"))
    ap.add_argument("--domain", type=str, default="bdd100k", choices=["bdd100k", "kitti", "all"])
    ap.add_argument("--n-prod", type=int, default=8000)
    ap.add_argument("--shift-hours", type=float, default=6.0)
    ap.add_argument("--deadline-days", type=float, default=3.0)
    ap.add_argument("--default-manual-sec", type=float, default=90.0)
    args = ap.parse_args()

    queue_path = args.results_dir / "review_queue_pilot.json"
    report_path = args.results_dir / "pilot_final_report.json"
    timing_csv = args.results_dir / "cvat_pilot_timing_log.csv"
    out_img_dir = args.results_dir / "cvat_upload_100_images"
    out_est_csv = args.results_dir / "pilot_estimator_summary.csv"

    if not queue_path.exists() or not report_path.exists():
        print(f"[INFO] Chưa tìm thấy {queue_path} hoặc {report_path}.")
        print("       Hãy chạy kaggle/5_pilot.ipynb trên Kaggle rồi giải nén pilot_results.zip vào results/pilot/.")
        return

    copied = package_cvat_images(args.pilot_dir, queue_path, out_img_dir, top_k=100, domain=args.domain)
    print(f"[OK] Đã gom {copied} ảnh ưu tiên review -> {out_img_dir}")

    summary = build_estimator(
        report_path=report_path,
        timing_csv=timing_csv,
        out_csv=out_est_csv,
        domain=args.domain,
        n_prod=args.n_prod,
        shift_hours=args.shift_hours,
        deadline_days=args.deadline_days,
        default_manual_sec=args.default_manual_sec,
    )
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
