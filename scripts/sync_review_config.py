"""Refresh the published config from CALIB and EVAL while preserving operational settings."""

import argparse
import json
from pathlib import Path


RESULTS = Path(__file__).resolve().parents[1] / "results"


def sync(check):
    path = RESULTS / "calib/review_policy_config.json"
    config = json.loads(path.read_text(encoding="utf-8"))
    calib = json.loads((path.parent / "calibration_summary_platt.json").read_text(encoding="utf-8"))
    evaluation = json.loads((RESULTS / "eval/eval_final_report.json").read_text(encoding="utf-8"))
    locked = evaluation["locked_operating_point_domains"]["bdd100k"]
    platt = {"T_star": calib["platt_T_star"], "b_star": calib["platt_b_star"]}
    cutoff = calib["cutoffs_final_from_calib"]["0.4"]["C_platt_5flags"]
    if (evaluation["platt"] != platt or locked["tau_risk_star_policy_c"] != cutoff
            or evaluation["matching_protocol"] != calib["matching_protocol"]):
        raise ValueError("Re-run EVAL with the current CALIB artifact.")
    config["matching_protocol"] = calib["matching_protocol"]
    config["calibration"].update(platt, ece_raw=calib["ece_raw"], ece_temp_scaling_only=calib["ece_temp_scaling"],
                                 ece_platt_scaling=calib["ece_platt_scaling"])
    config["cutoffs_final_from_calib"] = calib["cutoffs_final_from_calib"]
    for budget, point in calib["operating_points_from_calib"].items():
        key = f"budget_{round(100 * float(budget))}pct_review" + ("_default" if budget == "0.4" else "")
        config["operating_points_from_calib"][key] = {
            "workload_reduction_pct": point["workload_reduction_pct"],
            "tau_risk_star_policy_c": point["tau_risk_star_policy_c"],
            "calib_error_recall_pct": point["error_recall_pct"]}
    budget_results = evaluation["exact_equal_budget_domains"]
    config["default_operating_point_final"].update(
        tau_risk_star_policy_c=cutoff, eval_bdd_locked=locked,
        eval_bdd_exact_40pct=budget_results["bdd100k"]["exact_review_40pct"]["C_platt_5flags"],
        eval_kitti_5shared_exact_40pct=budget_results["kitti"]["exact_review_40pct"]["C_platt_5flags"])
    if check:
        if config != json.loads(path.read_text(encoding="utf-8")):
            raise SystemExit("Published config differs from CALIB/EVAL. Run scripts/sync_review_config.py.")
    else:
        path.write_text(json.dumps(config, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    sync(parser.parse_args().check)
