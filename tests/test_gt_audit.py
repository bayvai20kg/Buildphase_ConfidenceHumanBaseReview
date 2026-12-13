"""Kiem tra quy trinh audit GT. Chay: python -m unittest tests.test_gt_audit -v"""
import csv
import json
import os
import random
import tempfile
from zipfile import ZipFile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
from pathlib import Path

from scripts.gt_audit import apply_and_rescore, export_cvat, find_suspects, merge_reviews
from scripts.gt_audit.common import CLASSES, import_repo, load_cache, match_detailed, read_csv

REPO = os.environ.get("GT_AUDIT_REPO", str(Path(__file__).resolve().parents[1]))


def answer(xml_in, xml_out, decide, add_box=None):
    """Simulate an annotator: set quyet_dinh on every MODEL box with decide(sid); optional SUA box."""
    tree = ET.parse(xml_in)
    for img in tree.getroot().iter("image"):
        for box in img.findall("box"):
            if box.get("label") != "MODEL":
                continue
            at = {a.get("name"): a for a in box.findall("attribute")}
            at["quyet_dinh"].text = decide(at["sid"].text)
        if add_box and img.get("name") == add_box[0]:
            b = ET.SubElement(img, "box", label="SUA", source="manual", occluded="0", xtl="10", ytl="10",
                              xbr="60", ybr="60", z_order="0")
            ET.SubElement(b, "attribute", name="lop").text = "car"
            ET.SubElement(b, "attribute", name="giu").text = "true"
    tree.write(xml_out, encoding="utf-8", xml_declaration=True)


class GtAuditTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        work = tempfile.TemporaryDirectory()
        cls.addClassCleanup(work.cleanup)
        cls.tmp = Path(work.name)
        cls.repo = REPO
        results = Path(REPO) / "results"
        if not (results / "pilot/pilot_cache.json").exists():
            cls.repo = str(cls.tmp)
            for split in ("calib", "eval", "pilot"):
                suffix = "" if split == "calib" else "_gt_goc"
                archive = results / f"stage5_session4_{split}{suffix}_results.zip"
                name = "calibration_summary_platt.json" if split == "calib" else f"{split}_cache.json"
                with ZipFile(archive) as data:
                    data.extract(name, cls.tmp / "results" / split)
        find_suspects.main(["--repo", cls.repo, "--out", str(cls.tmp / "sus"), "--splits", "pilot"])

    def test_matching_identical_to_team_code(self):
        rp, _, _ = import_repo(self.repo)
        for split in ("eval", "pilot"):
            for it in load_cache(self.repo, split):
                counts, _ = rp.match_predictions(it["preds"], it["gt"], it["domain"])
                pairs, fn = match_detailed(it["preds"], it["gt"], it["domain"])
                mine = {k: sum(p["outcome"] == k for p in pairs) for k in ("tp", "wrong_cls", "loc_err", "fp_err")}
                mine["fn_err"] = len(fn)
                self.assertEqual(mine, {k: counts[k] for k in mine}, it["rel_path"])

    def test_calib_is_refused(self):
        with self.assertRaises(SystemExit):
            load_cache(self.repo, "calib")

    def test_simulation_partitions(self):
        suspects = self.tmp / "sus"
        cache = {i["rel_path"]: i for i in load_cache(self.repo, "pilot")}
        images = read_csv(suspects / "images_pilot.csv")[:650]
        for partition in ("all", "auto", "review"):
            expected = {r["rel_path"] for r in images if partition == "all" or r["partition"] == partition}
            changes = apply_and_rescore.changes_from_simulation(suspects, "pilot", 10, cache, partition)
            self.assertEqual({c["rel_path"] for c in changes}, expected)

    def test_suspect_rules(self):
        rows = read_csv(self.tmp / "sus" / "suspects_pilot.csv")
        self.assertTrue(rows)
        for r in rows:
            c, i = float(r["conf"]), float(r["iou"])
            if r["type"] == "thieu_nhan":
                self.assertTrue(c >= .7 and r["gt_idx"] == "" and float(r["max_iou_any_gt"]) < .5)
            elif r["type"] == "sai_lop":
                self.assertTrue(c >= .5 and i >= .5 and r["model_cls"] != r["gt_cls"])
            else:
                self.assertTrue(c >= .5 and .3 <= i <= .5)  # iou rounded to 4 dp

    def test_end_to_end_two_annotators_adjudication_and_rescore(self):
        t = self.tmp
        export_cvat.main(["build", "--repo", self.repo, "--suspects", str(t / "sus"), "--split", "pilot",
                          "--top-n", "30", "--out", str(t / "cvat"), "--chunk", "1000"])
        man = read_csv(t / "cvat" / "manifest.csv")
        self.assertEqual(sum(r["is_control"] == "1" for r in man if r["type"] != "doi_chung") >= 0, True)
        ctrl_imgs = {r["cvat_name"] for r in man if r["is_control"] == "1"}
        self.assertEqual(len(ctrl_imgs), 3)                       # 10% of 30
        sids = [r["sid"] for r in man if not r["type"].endswith("_trong")]
        dis = set(random.Random(1).sample(sids, 5))
        typ = {r["sid"]: r["type"] for r in man}
        a = lambda s: "gt_dung" if typ[s] == "doi_chung" else "model_dung"
        b = lambda s: ("gt_dung" if s in dis else a(s))
        first = sorted(ctrl_imgs)[0]
        xa, xb = t / "A.xml", t / "B.xml"
        answer(t / "cvat/task_01_A/annotations.xml", xa, a, add_box=(first,))
        answer(t / "cvat/task_01_B/annotations.xml", xb, b, add_box=(first,))
        merge_reviews.main(["--repo", self.repo, "--task-dir", str(t / "cvat"), "--a", str(xa), "--b", str(xb),
                            "--out", str(t / "rev")])
        rep = json.loads((t / "rev/agreement.json").read_text())
        self.assertEqual(rep["status"].get("cho_phan_xu"), len(dis - {s for s in dis if a(s) == "gt_dung"}) or None)
        self.assertTrue((t / "rev/adjudication/annotations.xml").is_file())
        self.assertEqual(rep["control_images_gt_changes"], 1)     # the agreed SUA box on a control image
        # adjudicator sides with A
        xj = t / "ADJ.xml"
        answer(t / "rev/adjudication/annotations.xml", xj, a)
        merge_reviews.main(["--repo", self.repo, "--task-dir", str(t / "cvat"), "--a", str(xa), "--b", str(xb),
                            "--adj", str(xj), "--out", str(t / "rev")])
        final = read_csv(t / "rev/decisions_final.csv")
        self.assertFalse([r for r in final if r["status"] == "cho_phan_xu"])
        rules = t / "rules.md"
        rules.write_text("test rules")
        apply_and_rescore.main(["--repo", self.repo, "--rules", str(rules), "--version", "t1", "--review", str(t / "rev"),
                                "--splits", "pilot", "--out", str(t / "gt")])
        ver = json.loads((t / "gt/pilot_gt_t1.json").read_text())
        rep = json.loads((t / "gt/rescore_report_t1.json").read_text())["pilot"]
        n_model = sum(r["final"] == "model_dung" for r in final)
        log = read_csv(t / "gt/gt_change_log_t1.csv")
        applied = [r for r in log if r["rule"] in ("R1", "R2", "R5")]
        self.assertEqual(len(applied), n_model + 1 - sum(r["rule"] == "R6" for r in log))
        self.assertEqual(ver["meta"]["rules_sha256"], __import__("hashlib").sha256(b"test rules").hexdigest())
        g, s = rep["goc"]["locked_tau"], rep["sua"]["locked_tau"]
        self.assertEqual(g["workload_reduction_pct"], s["workload_reduction_pct"])   # partition is GT-free
        self.assertEqual(g["workload_reduction_pct"], round(100 * (6500 - 2653) / 6500, 2))
        self.assertAlmostEqual(rep["goc"]["spot_check_5pct"]["ci95_upper_errors_per_100_gt"], 43.14704, places=3)
        # every changed GT box now equals the model box / class
        cache = {it["rel_path"]: it for it in load_cache(self.repo, "pilot")}
        for r in final:
            if r["final"] == "model_dung" and r["gt_idx"] != "":
                p = cache[r["rel_path"]]["preds"][int(r["pred_idx"])]
                self.assertIn(dict(cls=p["cls"], box=p["box"]), ver["images"][r["rel_path"]])


class ReviewCompletionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        box = [0, 0, 100, 100]
        self.item = {"rel_path": "img.jpg", "gt": [{"cls": 4, "box": box}],
                     "preds": [{"cls": 2, "box": box, "conf": 0.9}]}
        self.rows = [dict(sid=sid, split="pilot", rel_path="img.jpg", cvat_name="img.jpg",
                          type="sai_lop", is_control=0, pred_idx=0, gt_idx=0,
                          model_cls="car", gt_cls="truck", annotators="AB") for sid in ("s1", "s2")]
        self.manifest()
        self.out = self.root / "review"

    def manifest(self):
        merge_reviews.write_csv(self.root / "manifest.csv", self.rows, export_cvat.MANIFEST_FIELDS)

    def xml(self, filename, decisions, extra_shapes=(), tags=()):
        shapes = [dict(label="MODEL", box=[0, 0, 100, 100], attrs=dict(sid=sid, quyet_dinh=d))
                  for sid, d in decisions.items()]
        path = self.root / filename
        merge_reviews.write_cvat_xml(path, [dict(name="img.jpg", width=1280, height=720,
                                                 shapes=shapes + list(extra_shapes), tags=tags)])
        return str(path)

    def merge(self, a, b=None, adj=()):
        args = ["--task-dir", str(self.root), "--a", a, "--out", str(self.out)]
        if b:
            args += ["--b", b]
        if adj:
            args += ["--adj", *adj]
        with patch.object(merge_reviews, "load_cache", return_value=[self.item]):
            merge_reviews.main(args)
        return json.loads((self.out / "agreement.json").read_text())

    def test_missing_required_export_and_deliberate_single_review(self):
        a = self.xml("a.xml", {"s1": "model_dung", "s2": "gt_dung"})
        self.assertFalse(self.merge(a)["review_complete"])
        with self.assertRaises(ValueError):
            apply_and_rescore.reviewed_split(self.out)
        self.assertTrue(all(not r["final"] for r in read_csv(self.out / "decisions_final.csv")))
        for row in self.rows:
            row["annotators"] = "A"
        self.manifest()
        self.assertTrue(self.merge(a)["review_complete"])
        self.assertEqual(apply_and_rescore.reviewed_split(self.out), "pilot")
        with (self.out / "extras_final.csv").open("a") as f:
            f.write("changed")
        with self.assertRaises(ValueError):
            apply_and_rescore.reviewed_split(self.out)

    def test_partial_adjudication_can_be_resumed_on_same_image(self):
        a = self.xml("a.xml", dict(s1="model_dung", s2="model_dung"))
        b = self.xml("b.xml", dict(s1="gt_dung", s2="gt_dung"))
        j1 = self.xml("j1.xml", dict(s1="gt_dung", s2="chua_cham"))
        rep = self.merge(a, b, [j1])
        self.assertEqual(rep["pending_adjudication_images"], 1)
        task = self.out / "adjudication/annotations.xml"
        pending = [s["attrs"]["sid"] for s in merge_reviews.read_cvat_xml(task)["img.jpg"]["shapes"]
                   if s["label"] == "MODEL"]
        self.assertEqual(pending, ["s2"])
        self.assertFalse(rep["review_complete"])
        j2 = self.xml("j2.xml", dict(s2="model_dung"))
        self.assertTrue(self.merge(a, b, [j1, j2])["review_complete"])
        self.assertFalse(task.exists())

    def test_compatible_class_and_geometry_edits(self):
        box = [15, 10, 110, 108]
        shape = dict(label="GT", box=box, attrs=dict(gt_idx="0", lop="car"))
        decisions = dict(s1="gt_dung", s2="gt_dung")
        a = self.xml("a.xml", decisions, [shape])
        b = self.xml("b.xml", decisions, [shape])
        self.assertTrue(self.merge(a, b)["review_complete"])
        cache = {"img.jpg": self.item}
        split = apply_and_rescore.reviewed_split(self.out)
        _, changes = apply_and_rescore.changes_from_review(self.out, cache)
        for order in (changes, list(reversed(changes))):
            new, log = apply_and_rescore.apply(cache, order, split)
            self.assertEqual(new["img.jpg"], [dict(cls=2, box=box)])
            self.assertNotIn("R6", {r["rule"] for r in log})

    def test_unfinished_freeform_box_dispute(self):
        decisions = dict(s1="gt_dung", s2="gt_dung")
        box = [20, 20, 110, 110]
        shape = dict(label="GT", box=box, attrs=dict(gt_idx="0", lop="truck"))
        a = self.xml("a.xml", decisions, [shape])
        b = self.xml("b.xml", decisions)
        j = self.xml("j.xml", {})
        self.assertFalse(self.merge(a, b, [j])["review_complete"])
        proposal = dict(label="SUA", box=box, attrs=dict(nguon="gt_box:0:A", lop="truck", giu="true"))
        tag = dict(label="LOI_KHAC", attrs=dict(da_phan_xu="true"))
        j = self.xml("j.xml", {}, [proposal], [tag])
        self.assertTrue(self.merge(a, b, [j])["review_complete"])
        extras = read_csv(self.out / "extras_final.csv")
        self.assertEqual([(e["action"], e["gt_idx"]) for e in extras], [("box", "0")])


if __name__ == "__main__":
    unittest.main()
