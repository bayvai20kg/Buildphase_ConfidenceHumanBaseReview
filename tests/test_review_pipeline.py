import csv
import json
import math
import random
import tempfile
from zipfile import ZipFile
import unittest
from pathlib import Path

from scripts import sync_review_notebooks
from scripts.build_pilot_estimator import build_estimator
from scripts.pilot_audit import feedback_loop, spot_check, write_timing_manifest
from scripts.review_policy import match_predictions, score_image


class ReviewPipelineTests(unittest.TestCase):
    def test_matching_reserves_gt_and_labels_duplicates_negative(self):
        target = {"cls": 2, "box": [0, 0, 18, 18]}
        preds = [dict(target, conf=0.35), dict(target, conf=0.9), dict(target, conf=0.15)]
        counts, labels = match_predictions(preds, [target])
        self.assertEqual(labels, [(0.9, True), (0.35, False)])
        self.assertEqual((counts["tp"], counts["fp_err"], counts["fn_err"]), (1, 1, 0))
        counts, labels = match_predictions([dict(target, cls=4, conf=0.99)] + preds, [target])
        self.assertEqual(counts["wrong_cls"], 1)
        self.assertFalse(any(label for _, label in labels))
        counts, _ = match_predictions([dict(target, box=[0, 0, 9, 9], conf=0.8)], [target])
        self.assertEqual((counts["loc_err"], counts["fn_err"]), (1, 0))

    def test_box_baseline_includes_low_boxes_in_domain(self):
        preds = [{"cls": cls, "conf": conf, "box": [0, 0, 10, 10]}
                 for cls, conf in [(0, 0.25), (7, 0.9), (1, 0.10), (0, 0.09)]]
        kitti = score_image(preds, "kitti", 1, 0)
        self.assertEqual((kitti["box_count"], kitti["n_high"], kitti["n_low_candidates"]), (2, 1, 1))
        self.assertEqual(score_image([], "bdd100k", 1, 0)["C_platt_5flags"], 2.0)

    def test_spot_check_counts_images_and_allows_fp_density_above_100(self):
        rows = [({}, {}, {"n_gt": 1, "total": n}) for n in [1, 2, 3, 4]]
        result, sample = spot_check(rows, 0.5, random.Random(7))
        x, y = [r[2]["total"] for r in sample]
        expected = 50 * (x + y) + 100 * 1.96 * math.sqrt(0.5 / 2) * abs(x - y) / math.sqrt(2)
        self.assertAlmostEqual(result["ci95_upper_errors_per_100_gt"], expected)
        self.assertEqual(spot_check(rows, 1.0, random.Random(7))[0]["ci95_half_pct"], 0)
        self.assertIsNone(spot_check(rows, 0.25, random.Random(7))[0]["ci95_upper_pct"])
        self.assertIsNone(spot_check([({}, {}, {"n_gt": 0, "total": 2})], 1, random.Random(7))[0]["errors_per_100_gt"])

    def test_feedback_uses_only_approved_ceiling(self):
        check = {"ci95_upper_errors_per_100_gt": 12, "audit_imgs": 2}
        rows = [({}, {"C_platt_5flags": 9}, {"n_gt": 1, "total": 1})] * 2
        self.assertEqual(feedback_loop(rows, 10, check, None, 0.85, 1, 42)["final_tau"], 10)
        self.assertEqual(feedback_loop(rows, 10, check, 12, 0.85, 1, 42)["status"], "within_ceiling")
        tight = feedback_loop(rows, 10, check, 10, 0.85, 1, 42)
        self.assertEqual((tight["status"], tight["final_tau"], tight["review_imgs_at_final_tau"]), ("all_review", 8.5, 2))

    def test_manifest_rerun_keeps_human_entries(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "timing.csv"
            p.write_text("domain,rel_path,review_sec\nbdd100k,a.jpg,37\n", encoding="utf-8")
            rows = [{"domain": "bdd100k", "rel_path": "a.jpg"}]
            fields = ["domain", "rel_path", "review_sec"]
            write_timing_manifest(p, rows, fields, ["review_sec"])
            previous = p.read_bytes()
            with self.assertRaises(ValueError):
                write_timing_manifest(p, [], fields, ["review_sec"])
            self.assertEqual(p.read_bytes(), previous)
            with p.open(encoding="utf-8") as file:
                self.assertEqual(next(csv.DictReader(file))["review_sec"], "37")

    def test_estimator_accounts_for_spot_checks_and_observed_domain(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            report = root / "pilot.json"
            report.write_text(json.dumps({"audit_sample_rate": 0.1, "domains": {
                "bdd100k": {"review_imgs": 40, "auto_imgs": 60, "total_imgs": 100}}}), encoding="utf-8")
            timings = root / "review.csv"
            timings.write_text("domain,review_sec,manual_sec\nbdd100k,30,60\nkitti,500,500\n", encoding="utf-8")
            (root / "cvat_pilot_spot_timing_log.csv").write_text("domain,spot_sec\nbdd100k,10\n", encoding="utf-8")
            result = build_estimator(report, timings, root / "summary.csv")
            self.assertEqual((result["t_policy_total_min"], result["t_spot_check_min"], result["time_saving_pct"]),
                             (21, 1, 79))
            self.assertEqual(result["spot_time_source"], "measured")

    def test_estimator_handles_all_auto_with_measured_spot_time(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            report = root / "pilot.json"
            report.write_text(json.dumps({"audit_sample_rate": 0.05, "domains": {
                "bdd100k": {"review_imgs": 0, "auto_imgs": 100, "total_imgs": 100}}}), encoding="utf-8")
            timings = root / "review.csv"
            timings.write_text("domain,review_sec,manual_sec\nbdd100k,,60\n", encoding="utf-8")
            spot = root / "spot.csv"
            spot.write_text("domain,spot_sec\nbdd100k,12\n", encoding="utf-8")
            result = build_estimator(report, timings, root / "summary.csv", spot_timing_csv=spot)
            self.assertEqual((result["t_review_min"], result["t_spot_check_min"], result["time_saving_pct"]),
                             (0, 1, 99))

    def test_feedback_does_not_reaudit_unchanged_queue(self):
        rows = [({}, {"C_platt_5flags": 0.1}, {"n_gt": 1, "total": 2})] * 10
        check = {"ci95_upper_errors_per_100_gt": 200, "audit_imgs": 2}
        result = feedback_loop(rows, 10, check, 10, 0.85, 0.5, 42)
        self.assertEqual((result["status"], len(result["history"])), ("all_review", 1))

    def test_embedded_sources_and_frozen_results_agree(self):
        sync_review_notebooks.sync(check=True)
        results = Path(__file__).resolve().parents[1] / "results"
        with ZipFile(results / "stage5_session4_calib_results.zip") as archive:
            calib = json.loads(archive.read("calibration_summary_platt.json"))
        with ZipFile(results / "stage5_session4_pilot_gt_goc_results.zip") as archive:
            pilot = json.loads(archive.read("pilot_final_report.json"))
            rows = archive.read("cvat_pilot_timing_log.csv").decode("utf-8-sig").splitlines()
            timing = [row["file_name"] for row in csv.DictReader(rows)]
            coco = json.loads(archive.read("cvat_pilot_sample_100_coco.json"))
        self.assertEqual(pilot["prediction_provenance"], calib["prediction_provenance"])
        self.assertEqual(pilot["risk_model"], calib["risk_model"])
        self.assertEqual(pilot["tau_bdd_star"], calib["locked_operating_point"]["tau_risk_star_policy_c"])
        self.assertEqual(pilot["platt"], {"T_star": calib["platt_T_star"], "b_star": calib["platt_b_star"]})
        self.assertEqual(pilot["matching_protocol"], calib["matching_protocol"])
        self.assertEqual(timing, [im["file_name"] for im in coco["images"]])
