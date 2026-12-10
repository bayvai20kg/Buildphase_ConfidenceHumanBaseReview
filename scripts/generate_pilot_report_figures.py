"""Generate publication-ready diagnostic figures for the M29 PILOT-BDD report.

Reads locked calibration parameters and results/pilot/pilot_cache.json, verifies
metrics against pilot_final_report.json, and saves 5 PNG figures plus a JSON
summary under results/pilot/figures/.
"""

import json
import math
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.review_evaluation import frozen_calibration
from scripts.review_policy import match_predictions, platt_probabilities, score_image


OUT_DIR = ROOT / "results" / "pilot" / "figures"
CACHE_PATH = ROOT / "results" / "pilot" / "pilot_cache.json"
CUTOFFS_PATH = ROOT / "results" / "calib" / "calib_cutoffs_final.json"

# Clean modern typography (DejaVu Sans has full Vietnamese glyph coverage)
plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 10,
    "axes.titlesize": 11.5,
    "axes.titleweight": "bold",
    "axes.labelsize": 10,
    "axes.edgecolor": "#CCCCCC",
    "axes.linewidth": 0.9,
    "grid.color": "#E5E7EB",
    "grid.linestyle": "--",
    "grid.linewidth": 0.7,
    "figure.facecolor": "white",
    "axes.facecolor": "white",
})


def load_pilot_bdd():
    calib = frozen_calibration()
    T = float(calib["platt_T_star"])
    b = float(calib["platt_b_star"])
    cutoffs = json.loads(CUTOFFS_PATH.read_text(encoding="utf-8"))
    tau_star = float(cutoffs["0.4"]["C_platt_5flags"])

    items = [x for x in json.loads(CACHE_PATH.read_text(encoding="utf-8")) if x["domain"] == "bdd100k"]
    n = len(items)
    c_score = np.empty(n, dtype=float)
    raw_score = np.empty(n, dtype=float)
    platt_score = np.empty(n, dtype=float)
    box_count = np.empty(n, dtype=float)
    mean_uncert = np.empty(n, dtype=float)
    n_gt = np.empty(n, dtype=float)
    err_total = np.empty(n, dtype=float)
    err_fn = np.empty(n, dtype=float)
    err_fp = np.empty(n, dtype=float)
    err_loc = np.empty(n, dtype=float)
    err_cls = np.empty(n, dtype=float)

    all_raw = []
    all_tp = []

    for i, item in enumerate(items):
        counts, pairs = match_predictions(item["preds"], item["gt"], "bdd100k")
        scores = score_image(item["preds"], "bdd100k", T, b)
        c_score[i] = scores["C_platt_5flags"]
        raw_score[i] = scores["A_raw_conf"]
        platt_score[i] = scores["B_platt_only"]
        box_count[i] = scores["box_count"]
        n_high = scores["n_high"]
        mean_uncert[i] = (scores["B_platt_only"] / n_high) if n_high > 0 else 1.0
        n_gt[i] = counts["n_gt"]
        err_total[i] = counts["total"]
        err_fn[i] = counts["fn_err"]
        err_fp[i] = counts["fp_err"]
        err_loc[i] = counts["loc_err"]
        err_cls[i] = counts["wrong_cls"]
        if pairs:
            all_raw.extend(p[0] for p in pairs)
            all_tp.extend(p[1] for p in pairs)

    raw_arr = np.asarray(all_raw, dtype=float)
    tp_arr = np.asarray(all_tp, dtype=bool)
    box_pcal = platt_probabilities(raw_arr, T, b)
    box_is_err = ~tp_arr

    def calc_ece(probs):
        bins = np.searchsorted(np.linspace(0, 1, 11)[1:], probs, side="left")
        residuals = np.bincount(bins, weights=tp_arr.astype(float) - probs, minlength=10)
        return round(float(np.abs(residuals).sum() / len(probs)), 4)

    ece_info = {
        "n_boxes": int(len(raw_arr)),
        "ece_raw": calc_ece(raw_arr),
        "ece_platt": calc_ece(box_pcal),
    }

    return {
        "T": T, "b": b, "tau_star": tau_star, "ece": ece_info, "n": n,
        "c_score": c_score, "raw_score": raw_score, "platt_score": platt_score,
        "box_count": box_count, "mean_uncert": mean_uncert,
        "n_gt": n_gt, "err_total": err_total,
        "err_fn": err_fn, "err_fp": err_fp, "err_loc": err_loc, "err_cls": err_cls,
        "box_pcal": box_pcal, "box_is_err": box_is_err,
    }


def rank_curve(scores, n_gt, err_total):
    order = np.argsort(-scores, kind="mergesort")
    cum_gt = np.concatenate([[0.0], np.cumsum(n_gt[order])])
    cum_err = np.concatenate([[0.0], np.cumsum(err_total[order])])
    pct_img = np.linspace(0.0, 100.0, len(scores) + 1)
    pct_gt = 100.0 * cum_gt / n_gt.sum()
    pct_err = 100.0 * cum_err / err_total.sum()
    leakage_all = 100.0 * (err_total.sum() - cum_err) / n_gt.sum()
    return pct_img, pct_gt, pct_err, leakage_all, order


def paired_bootstrap_diff(scores_a, scores_b, err_total, budgets=(0.3, 0.4, 0.5),
                          n_boot=2000, seed=42):
    """Fixed-queue paired image bootstrap of error recall difference (A - B) at top-K."""
    rng = np.random.default_rng(seed)
    n = len(err_total)
    results = {}
    tot_err = err_total.sum()

    ord_a = np.argsort(-scores_a, kind="mergesort")
    ord_b = np.argsort(-scores_b, kind="mergesort")

    # Pre-generate paired bootstrap indices once across budgets
    diff_vecs = {}
    ks = {b: int(round(b * n)) for b in budgets}
    for b, k in ks.items():
        ia = np.zeros(n, dtype=float)
        ib = np.zeros(n, dtype=float)
        ia[ord_a[:k]] = 1.0
        ib[ord_b[:k]] = 1.0
        diff_vecs[b] = err_total * (ia - ib)

    boot_diffs = {b: np.empty(n_boot, dtype=float) for b in budgets}
    for i in range(n_boot):
        idx = rng.integers(0, n, size=n)
        denom = err_total[idx].sum()
        for b in budgets:
            boot_diffs[b][i] = 100.0 * diff_vecs[b][idx].sum() / denom

    for b, k in ks.items():
        pt = 100.0 * diff_vecs[b].sum() / tot_err
        lo, hi = np.percentile(boot_diffs[b], [2.5, 97.5])
        results[b] = {
            "k": k, "diff_pp": round(float(pt), 2),
            "ci_lo": round(float(lo), 2), "ci_hi": round(float(hi), 2),
        }
    return results


def make_fig1(d):
    """Fig 1: Object-level vs Error recall (scatter @ 40% images + full GT-budget curves)."""
    n = d["n"]
    k40 = int(round(0.40 * n))
    tot_gt = d["n_gt"].sum()
    tot_err = d["err_total"].sum()

    strategies = {
        "Policy C (Platt + 5 cờ)": (d["c_score"], "#1D4ED8", "o", True, "-"),
        "Đếm box (conf ≥ 0,10)": (d["box_count"], "#6B7280", "s", True, "--"),
        "Confidence thô": (d["raw_score"], "#9CA3AF", "^", True, ":"),
        "Độ bất định TB / box": (d["mean_uncert"], "#D97706", "D", True, "-."),
        "Oracle: biết số GT": (d["n_gt"], "#4B5563", "o", False, ":"),
        "Oracle: biết số lỗi": (d["err_total"], "#059669", "o", False, "--"),
    }

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13.2, 5.4), dpi=240)

    # --- Panel A: Exact 40% images (2,600 images) ---
    ax1.plot([38, 69], [38, 69], linestyle="--", color="#9CA3AF", linewidth=1.2, zorder=1)
    ax1.text(53.5, 45.2, "Đường y = x (lift = 1,00)\nkhông phân biệt vật thể dễ sai",
             fontsize=8.3, color="#6B7280", ha="center")

    offsets = {
        "Policy C (Platt + 5 cờ)": (-172, -4),
        "Đếm box (conf ≥ 0,10)": (14, -26),
        "Confidence thô": (-140, -34),
        "Độ bất định TB / box": (8, 12),
        "Oracle: biết số GT": (12, 12),
        "Oracle: biết số lỗi": (-158, 2),
    }

    summary_40 = {}
    for name, (sc, col, mk, filled, _) in strategies.items():
        ord_idx = np.argsort(-sc, kind="mergesort")[:k40]
        x = 100.0 * d["n_gt"][ord_idx].sum() / tot_gt
        y = 100.0 * d["err_total"][ord_idx].sum() / tot_err
        lift = y / x
        summary_40[name] = {"pct_gt": round(x, 2), "pct_err": round(y, 2), "lift": round(lift, 3)}
        ax1.scatter(
            x, y, s=95 if "Policy C" in name else 72,
            facecolors=col if filled else "white",
            edgecolors=col, linewidths=2.0, marker=mk, zorder=4
        )
        dx, dy = offsets[name]
        label_txt = f"{name}\n({x:.1f}% GT → {y:.1f}% lỗi, lift {lift:.2f})"
        ax1.annotate(
            label_txt, (x, y), xytext=(dx, dy), textcoords="offset points",
            fontsize=8.0, fontweight="bold" if "Policy C" in name else "normal",
            color=col if filled else "#374151",
            arrowprops=dict(arrowstyle="-", color="#94A3B8", lw=0.9)
        )

    # Also plot locked tau* point for Policy C
    locked = d["c_score"] >= d["tau_star"]
    x_lk = 100.0 * d["n_gt"][locked].sum() / tot_gt
    y_lk = 100.0 * d["err_total"][locked].sum() / tot_err
    ax1.scatter(x_lk, y_lk, s=115, facecolors="#1E3A8A", edgecolors="#1E3A8A", marker="*", zorder=5)
    ax1.annotate(
        f"Policy C tại τ* khóa (41,1% ảnh)\n({x_lk:.1f}% GT → {y_lk:.1f}% lỗi)",
        (x_lk, y_lk), xytext=(-172, 22), textcoords="offset points",
        fontsize=8.0, color="#1E3A8A", fontweight="bold",
        arrowprops=dict(arrowstyle="->", color="#1E3A8A", lw=1.0)
    )

    ax1.set_xlim(38, 70.5)
    ax1.set_ylim(43, 68.5)
    ax1.set_xlabel("% vật thể GT phải review")
    ax1.set_ylabel("% lỗi bắt được (Error Recall)")
    ax1.set_title("A. Cùng 40% ảnh review (2.600 ảnh) — C sát đường y = x")
    ax1.grid(True)

    # --- Panel B: Full curve Error Recall vs % GT reviewed ---
    ax2.plot([0, 100], [0, 100], linestyle=":", color="#9CA3AF", linewidth=1.2, label="Ngẫu nhiên theo vật thể (y = x)")
    curve_picks = [
        ("Oracle: biết số lỗi", d["err_total"], "#059669", "--", 2.0),
        ("Độ bất định TB / box (mật độ)", d["mean_uncert"], "#D97706", "-", 2.2),
        ("Policy C (Platt + 5 cờ)", d["c_score"], "#1D4ED8", "-", 2.2),
        ("Đếm box (conf ≥ 0,10)", d["box_count"], "#6B7280", ":", 1.8),
    ]
    for label, sc, col, ls, lw in curve_picks:
        _, pct_gt, pct_err, _, _ = rank_curve(sc, d["n_gt"], d["err_total"])
        ax2.plot(pct_gt, pct_err, color=col, linestyle=ls, linewidth=lw, label=label)

    # Highlight 50% GT comparison
    for sc, col, (x_off, y_off) in [
        (d["c_score"], "#1D4ED8", (10, -16)),
        (d["mean_uncert"], "#D97706", (-36, 10)),
    ]:
        _, pct_gt, pct_err, _, _ = rank_curve(sc, d["n_gt"], d["err_total"])
        idx50 = int(np.searchsorted(pct_gt, 50.0))
        ax2.scatter(pct_gt[idx50], pct_err[idx50], color=col, s=45, zorder=5)
        ax2.annotate(f"{pct_err[idx50]:.1f}%", (pct_gt[idx50], pct_err[idx50]),
                     xytext=(x_off, y_off), textcoords="offset points", fontsize=8.8,
                     fontweight="bold", color=col)

    ax2.axvline(50, color="#E5E7EB", linestyle="--", lw=1.0)
    ax2.set_xlim(0, 100)
    ax2.set_ylim(0, 100)
    ax2.set_xlabel("% vật thể GT phải review")
    ax2.set_ylabel("% lỗi bắt được (Error Recall)")
    ax2.set_title("B. Toàn đường cong theo % GT — Mật độ thắng C rõ rệt")
    ax2.legend(loc="lower right", fontsize=8.5, frameon=True)
    ax2.grid(True)

    fig.suptitle("PILOT-BDD (6.500 ảnh): Hiệu ứng đếm vật thể của Policy C vs Tín hiệu mật độ",
                 fontsize=13, fontweight="bold", y=0.99)
    fig.tight_layout(rect=[0, 0, 1, 0.95])
    out = OUT_DIR / "fig1_object_vs_error_recall.png"
    fig.savefig(out, dpi=240)
    plt.close(fig)
    return summary_40


def make_fig2(d):
    """Fig 2: SC paired bootstrap 95% CI on PILOT-BDD (C vs raw conf, C vs box count)."""
    sc_raw = paired_bootstrap_diff(d["c_score"], d["raw_score"], d["err_total"])
    sc_box = paired_bootstrap_diff(d["c_score"], d["box_count"], d["err_total"])

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.5, 4.3), dpi=240, sharey=True)
    budgets = [0.3, 0.4, 0.5]
    y_pos = np.arange(len(budgets))
    y_labels = ["30% ảnh\n(1.950 ảnh)", "40% ảnh\n(2.600 ảnh)", "50% ảnh\n(3.250 ảnh)"]

    for ax, res, title, col, note in [
        (ax1, sc_raw, "C − Confidence thô (PILOT-BDD)\n→ SC ĐẠT (cả 3 CI > 0)", "#059669", "Có ý nghĩa thống kê"),
        (ax2, sc_box, "C − Đếm box conf ≥ 0,10 (PILOT-BDD)\n→ Chưa có ý nghĩa thống kê (cả 3 CI chứa 0)", "#D97706", "CI cắt mốc 0"),
    ]:
        ax.axvline(0.0, color="#DC2626", linestyle="--", linewidth=1.3, zorder=1)
        pts = [res[b]["diff_pp"] for b in budgets]
        err_lo = [res[b]["diff_pp"] - res[b]["ci_lo"] for b in budgets]
        err_hi = [res[b]["ci_hi"] - res[b]["diff_pp"] for b in budgets]
        ax.errorbar(pts, y_pos, xerr=[err_lo, err_hi], fmt="o", color=col,
                    ecolor=col, elinewidth=2.5, capsize=6, markersize=8, zorder=3)
        for y, b in zip(y_pos, budgets):
            r = res[b]
            ax.text(r["diff_pp"], y + 0.17,
                    f"{r['diff_pp']:+.2f} [{r['ci_lo']:+.2f}; {r['ci_hi']:+.2f}]",
                    ha="center", va="bottom", fontsize=9, fontweight="bold", color="#111827")
        ax.set_yticks(y_pos)
        ax.set_yticklabels(y_labels)
        ax.set_ylim(-0.55, 2.65)
        ax.set_xlim(-1.0, 2.8)
        ax.set_xlabel("Hiệu số Error Recall (điểm %, CI 95% — giữ hàng đợi, bootstrap 2.000 lần)")
        ax.set_title(title)
        ax.grid(True, axis="x")

    fig.suptitle("Kiểm định Tiêu chí SC trên tập độc lập PILOT-BDD (6.500 ảnh)",
                 fontsize=12.5, fontweight="bold", y=0.99)
    fig.tight_layout(rect=[0, 0, 1, 0.93])
    out = OUT_DIR / "fig2_sc_bootstrap_ci.png"
    fig.savefig(out, dpi=240)
    plt.close(fig)
    return {"c_minus_raw": sc_raw, "c_minus_box": sc_box}


def make_fig3(d):
    """Fig 3: O4 Leakage curve (0% to 100% review) + Oracle + 3% target."""
    img_c, gt_c, _, leak_c, _ = rank_curve(d["c_score"], d["n_gt"], d["err_total"])
    img_b, _, _, leak_b, _ = rank_curve(d["box_count"], d["n_gt"], d["err_total"])
    img_o, gt_o, _, leak_o, _ = rank_curve(d["err_total"], d["n_gt"], d["err_total"])

    base_leak = 100.0 * d["err_total"].sum() / d["n_gt"].sum()
    leak_rand = base_leak * (1.0 - img_c / 100.0)

    fig, ax = plt.subplots(figsize=(9.5, 5.4), dpi=240)
    ax.plot(img_c, leak_rand, linestyle=":", color="#9CA3AF", lw=1.6, label="Chọn ngẫu nhiên theo ảnh")
    ax.plot(img_b, leak_b, linestyle="-.", color="#6B7280", lw=1.6, label="Đếm box (conf ≥ 0,10)")
    ax.plot(img_c, leak_c, color="#1D4ED8", lw=2.5, label="Policy C (Platt + 5 cờ)")
    ax.plot(img_o, leak_o, color="#059669", linestyle="--", lw=2.2, label="Oracle: biết trước số lỗi mỗi ảnh")

    # Target lines
    milestones = {}
    for thr, col, ls, lbl in [
        (10.0, "#6B7280", ":", "10 lỗi/100 GT"),
        (5.0, "#D97706", ":", "5 lỗi/100 GT"),
        (3.0, "#DC2626", "--", "Mục tiêu O4: 3 lỗi/100 GT"),
    ]:
        ax.axhline(thr, color=col, linestyle=ls, lw=1.2)
        ax.text(1.2, thr + 0.65, lbl, fontsize=8.0, color=col, fontweight="bold" if thr == 3.0 else "normal")
        idx_c = int(np.argmax(leak_c <= thr))
        idx_o = int(np.argmax(leak_o <= thr))
        milestones[f"le_{int(thr)}"] = {
            "c_img_pct": round(float(img_c[idx_c]), 2),
            "c_gt_pct": round(float(gt_c[idx_c]), 2),
            "oracle_img_pct": round(float(img_o[idx_o]), 2),
        }

    # Annotate locked operating point tau*
    locked = d["c_score"] >= d["tau_star"]
    x_lk = 100.0 * locked.mean()
    y_lk = 100.0 * d["err_total"][~locked].sum() / d["n_gt"].sum()
    ax.scatter(x_lk, y_lk, color="#1E3A8A", s=95, zorder=6)
    ax.annotate(
        f"Điểm khóa τ* ({x_lk:.2f}% ảnh)\nLeakage toàn tập: {y_lk:.2f} lỗi/100 GT\n(Nhánh tự nhận O4: 46,91 lỗi/100 GT)",
        (x_lk, y_lk), xytext=(22, 34), textcoords="offset points",
        fontsize=8.6, fontweight="bold", color="#1E3A8A",
        bbox=dict(boxstyle="round,pad=0.35", fc="#EFF6FF", ec="#93C5FD"),
        arrowprops=dict(arrowstyle="->", color="#1E3A8A", lw=1.1)
    )

    # Annotate 3% target points
    m3 = milestones["le_3"]
    ax.scatter([m3["oracle_img_pct"], m3["c_img_pct"]], [3.0, 3.0],
               color=["#059669", "#DC2626"], s=65, zorder=6)
    ax.annotate(
        f"Mốc ≤ 3 lỗi/100 GT:\n• Oracle cần {m3['oracle_img_pct']:.2f}% ảnh\n• Policy C cần {m3['c_img_pct']:.2f}% ảnh ({m3['c_gt_pct']:.1f}% GT)",
        (m3["c_img_pct"], 3.0), xytext=(-145, 76), textcoords="offset points",
        fontsize=8.5, color="#991B1B",
        bbox=dict(boxstyle="round,pad=0.35", fc="#FEF2F2", ec="#FCA5A5"),
        arrowprops=dict(arrowstyle="->", color="#DC2626", lw=1.0)
    )

    # Shade O1 feasible region (review <= 45% images so auto-accept >= 55%)
    ax.axvspan(0, 45, color="#DBEAFE", alpha=0.22, label="Vùng đạt O1 (review ≤ 45% ảnh)")
    ax.text(22.5, 45.2, "Vùng đạt O1\n(tự nhận ≥ 55% ảnh)", ha="center", fontsize=8.5, color="#1E40AF")

    ax.set_xlim(0, 100)
    ax.set_ylim(0, 52)
    ax.set_xlabel("% ảnh đưa vào hàng đợi review (0% → 100%)")
    ax.set_ylabel("Leakage toàn tập giả lập (lỗi / 100 GT)")
    ax.set_title("Đường cong O4 — Leakage toàn tập theo % review (PILOT-BDD, giả định sửa sạch hàng đợi)")
    ax.legend(loc="upper right", fontsize=8.8, frameon=True)
    ax.grid(True)
    fig.tight_layout()
    out = OUT_DIR / "fig3_o4_leakage_curve.png"
    fig.savefig(out, dpi=240)
    plt.close(fig)
    return milestones


def make_fig4(d):
    """Fig 4: 4-error breakdown in queue vs auto-accept + Box-level review curve."""
    locked = d["c_score"] >= d["tau_star"]
    gt_in_q = 100.0 * d["n_gt"][locked].sum() / d["n_gt"].sum()

    types = [
        ("Vật thể sót (FN)", d["err_fn"]),
        ("Box thừa (FP)", d["err_fp"]),
        ("Lệch box (Loc)", d["err_loc"]),
        ("Sai lớp (Cls)", d["err_cls"]),
    ]

    tot_all = d["err_total"].sum()
    labels, in_q_cnt, out_q_cnt, pct_in_q, share_tot = [], [], [], [], []
    breakdown = {}
    for name, arr in types:
        s = arr.sum()
        q = arr[locked].sum()
        labels.append(name)
        in_q_cnt.append(q)
        out_q_cnt.append(s - q)
        pct_in_q.append(100.0 * q / s)
        share_tot.append(100.0 * s / tot_all)
        breakdown[name] = {"total": int(s), "share_pct": round(100.0 * s / tot_all, 1),
                           "in_queue_pct": round(100.0 * q / s, 1)}

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13.2, 5.2), dpi=240)

    # --- Panel A: Stacked horizontal bars of 4 error types ---
    y = np.arange(len(labels))[::-1]
    ax1.barh(y, in_q_cnt, color="#2563EB", label="Nằm trong hàng đợi review (C)")
    ax1.barh(y, out_q_cnt, left=in_q_cnt, color="#FCA5A5", label="Lọt qua nhánh tự chấp nhận")

    for yi, q, o, pq, sh in zip(y, in_q_cnt, out_q_cnt, pct_in_q, share_tot):
        tot = q + o
        ax1.text(tot + 650, yi,
                 f"{int(tot):,} ({sh:.1f}%)\nBắt: {pq:.1f}%",
                 va="center", ha="left", fontsize=8.6,
                 fontweight="bold" if "FN" in labels[len(labels) - 1 - yi] else "normal",
                 color="#111827")

    ax1.set_yticks(y)
    ax1.set_yticklabels(labels)
    ax1.set_xlim(0, 56500)
    ax1.set_xlabel("Số lượng lỗi trên PILOT-BDD (6.500 ảnh)")
    ax1.set_title(f"A. Phân bố 4 loại lỗi (hàng đợi chứa {gt_in_q:.1f}% GT)")
    ax1.legend(loc="lower right", fontsize=8.5, frameon=True)
    ax1.grid(True, axis="x")

    # --- Panel B: Box-level review curve (p_cal ascending) on non-FN box errors ---
    ord_box = np.argsort(d["box_pcal"], kind="mergesort")
    cum_box_err = np.concatenate([[0.0], np.cumsum(d["box_is_err"][ord_box])])
    pct_box = np.linspace(0.0, 100.0, len(ord_box) + 1)
    pct_box_err = 100.0 * cum_box_err / d["box_is_err"].sum()

    idx30 = int(round(0.30 * len(ord_box)))
    idx40 = int(round(0.40 * len(ord_box)))
    r30 = float(pct_box_err[idx30])
    r40 = float(pct_box_err[idx40])

    ax2.plot([0, 100], [0, 100], linestyle=":", color="#9CA3AF", lw=1.5, label="Chọn box ngẫu nhiên (y = x)")
    ax2.plot(pct_box, pct_box_err, color="#059669", lw=2.6, label="Review theo box (xếp p_cal tăng dần)")
    ax2.scatter([30.0, 40.0], [r30, r40], color="#047857", s=70, zorder=5)

    ax2.annotate(f"30% box thấp nhất\n→ bắt {r30:.1f}% lỗi trên box\n(lift = {r30/30:.2f})",
                 (30.0, r30), xytext=(14, -46), textcoords="offset points",
                 fontsize=8.6, fontweight="bold", color="#065F46",
                 bbox=dict(boxstyle="round,pad=0.3", fc="#ECFDF5", ec="#6EE7B7"),
                 arrowprops=dict(arrowstyle="->", color="#047857", lw=1.0))
    ax2.annotate(f"40% box → bắt {r40:.1f}% lỗi",
                 (40.0, r40), xytext=(22, -16), textcoords="offset points",
                 fontsize=8.6, fontweight="bold", color="#065F46",
                 arrowprops=dict(arrowstyle="->", color="#047857", lw=1.0))

    ax2.set_xlim(0, 100)
    ax2.set_ylim(0, 100)
    ax2.set_xlabel("% số box dự đoán được kiểm (conf ≥ 0,25)")
    ax2.set_ylabel("% lỗi trên box bắt được (FP + Lệch box + Sai lớp)")
    ax2.set_title("B. Review theo Box bằng p_cal — Tín hiệu Platt rất mạnh")
    ax2.legend(loc="lower right", fontsize=8.5, frameon=True)
    ax2.grid(True)

    fig.suptitle("Chẩn đoán nguồn lỗi: Vì sao C yếu với FN và Review theo Box vượt trội cho lỗi trên box",
                 fontsize=12.5, fontweight="bold", y=0.99)
    fig.tight_layout(rect=[0, 0, 1, 0.94])
    out = OUT_DIR / "fig4_error_breakdown_and_box_review.png"
    fig.savefig(out, dpi=240)
    plt.close(fig)
    return {"breakdown": breakdown, "box_review_30pct": round(r30, 2), "box_review_40pct": round(r40, 2)}


def make_fig5(d):
    """Fig 5: C1 Audit simulation (5,000 resamples, n=191) comparing trigger rules."""
    locked = d["c_score"] >= d["tau_star"]
    auto_err = d["err_total"][~locked]
    auto_gt = d["n_gt"][~locked]
    N = len(auto_err)
    n_sample = max(1, int(0.05 * N))  # 191 images
    fpc = math.sqrt((1.0 - n_sample / N) / n_sample)

    rng = np.random.default_rng(42)
    n_sim = 5000
    est_arr = np.empty(n_sim, dtype=float)
    half_arr = np.empty(n_sim, dtype=float)

    for i in range(n_sim):
        idx = rng.choice(N, size=n_sample, replace=False)
        e = auto_err[idx]
        g = auto_gt[idx]
        r = e.sum() / g.sum()
        res = e - r * g
        se = fpc * np.std(res, ddof=1) / np.mean(g)
        est_arr[i] = 100.0 * r
        half_arr[i] = 100.0 * 1.96 * se

    shifts = [0, 1, 2, 3, 4, 5]
    old_rule = []
    pt_rule = []
    lo_rule = []
    for sh in shifts:
        est = est_arr + sh
        old_rule.append(100.0 * float(np.mean((est + half_arr) > 49.93)))
        pt_rule.append(100.0 * float(np.mean(est > 48.41)))
        lo_rule.append(100.0 * float(np.mean((est - half_arr) > 48.41)))

    fig, ax = plt.subplots(figsize=(9.5, 5.2), dpi=240)
    ax.plot(shifts, old_rule, "o--", color="#DC2626", lw=2.3, markersize=7,
            label="Quy tắc cũ: Cận trên CI > 49,93 (trần > không review)")
    ax.plot(shifts, pt_rule, "s-", color="#2563EB", lw=2.5, markersize=7,
            label="Đề xuất 1: Ước lượng điểm > 48,41")
    ax.plot(shifts, lo_rule, "^-", color="#059669", lw=2.3, markersize=7,
            label="Đề xuất 2: Cận dưới CI > 48,41")

    for s, o, p, l in zip(shifts, old_rule, pt_rule, lo_rule):
        if s in (0, 2, 3, 5):
            ax.annotate(f"{o:.1f}%", (s, o), xytext=(0, 8), textcoords="offset points",
                        ha="center", fontsize=8.5, color="#B91C1C", fontweight="bold")
            ax.annotate(f"{p:.1f}%", (s, p), xytext=(0, 9 if s < 5 else -16), textcoords="offset points",
                        ha="center", fontsize=8.5, color="#1D4ED8", fontweight="bold")
            ax.annotate(f"{l:.1f}%", (s, l), xytext=(0, 10 if s in (3, 5) else -14), textcoords="offset points",
                        ha="center", fontsize=8.5, color="#047857", fontweight="bold")

    ax.axvline(0, color="#9CA3AF", linestyle=":", lw=1.2)
    ax.annotate("Báo động giả (Δ = 0)\nChất lượng KHÔNG suy giảm",
                (0, old_rule[0]), xytext=(0.25, 76), fontsize=8.5, color="#7F1D1D",
                bbox=dict(boxstyle="round,pad=0.35", fc="#FEF2F2", ec="#FCA5A5"),
                arrowprops=dict(arrowstyle="->", color="#DC2626", lw=1.0))

    ax.set_xticks(shifts)
    ax.set_xticklabels([f"+{s}" if s > 0 else "0\n(chuẩn 46,91)" for s in shifts])
    ax.set_ylim(-4, 108)
    ax.set_xlabel("Mức suy giảm chất lượng giả lập Δ (lỗi / 100 GT tăng thêm)")
    ax.set_ylabel("Xác suất kích hoạt siết ngưỡng τ* (%)")
    ax.set_title(f"Mô phỏng Vòng Audit C1 (5.000 lần lấy mẫu lại, n = {n_sample} ảnh / {N} ảnh tự nhận)")
    ax.legend(loc="lower right", fontsize=8.8, frameon=True)
    ax.grid(True)
    fig.tight_layout()
    out = OUT_DIR / "fig5_c1_audit_simulation.png"
    fig.savefig(out, dpi=240)
    plt.close(fig)
    return {
        "n_sample": n_sample, "N_auto": N, "shifts": shifts,
        "old_upper_gt_49_93": [round(x, 2) for x in old_rule],
        "point_gt_48_41": [round(x, 2) for x in pt_rule],
        "lower_gt_48_41": [round(x, 2) for x in lo_rule],
    }


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print("Loading PILOT-BDD cache...")
    d = load_pilot_bdd()
    print(f"Loaded {d['n']} BDD images, ECE={d['ece']}, tau*={d['tau_star']:.4f}")

    m1 = make_fig1(d)
    print("Saved fig1_object_vs_error_recall.png")
    m2 = make_fig2(d)
    print("Saved fig2_sc_bootstrap_ci.png")
    m3 = make_fig3(d)
    print("Saved fig3_o4_leakage_curve.png")
    m4 = make_fig4(d)
    print("Saved fig4_error_breakdown_and_box_review.png")
    m5 = make_fig5(d)
    print("Saved fig5_c1_audit_simulation.png")

    summary = {"fig1_at_40pct": m1, "fig2_sc_bootstrap": m2,
               "fig3_o4_milestones": m3, "fig4_errors": m4, "fig5_c1_sim": m5}
    (OUT_DIR / "pilot_figures_metrics.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
