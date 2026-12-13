"""Load local Stage 5 artifacts from an unpacked run or the Kaggle exports."""
import json
import logging
from zipfile import BadZipFile, ZipFile

CALIBRATION = "results/calib/calibration_summary_platt.json"
CALIB_ZIP = "results/stage5_session4_calib_results.zip"
PILOT_ZIP = "results/stage5_session4_pilot_gt_goc_results.zip"


def load_calibration(root):
    path = root / CALIBRATION
    if path.is_file():
        return json.loads(path.read_bytes())
    archive = root / CALIB_ZIP
    if not archive.is_file():
        raise FileNotFoundError(f"Thiếu CALIB. Cần {path} hoặc {archive}.")
    try:
        with ZipFile(archive) as z:
            return json.loads(z.read(path.name))
    except (BadZipFile, KeyError, ValueError) as exc:
        raise ValueError(f"Không đọc được {path.name} trong {archive}.") from exc


def load_pilot(root, provenance):
    path = root / "results/pilot/pilot_cache.json"
    archive = root / PILOT_ZIP
    try:
        if path.is_file():
            metadata = path.with_name("pilot_cache_metadata.json")
            if metadata.is_file():
                check_pilot(json.loads(metadata.read_bytes()), provenance)
            return json.loads(path.read_bytes())
        if archive.is_file() and provenance.get("checkpoint") == "stage5-session.4":
            with ZipFile(archive) as z:
                check_pilot(json.loads(z.read("pilot_cache_metadata.json")), provenance)
                return json.loads(z.read(path.name))
    except (OSError, BadZipFile, KeyError, ValueError) as exc:
        logging.getLogger(__name__).warning("Bỏ qua lô PILOT, vẫn dùng được lô mẫu: %s", exc)
    return []


def check_pilot(metadata, provenance):
    if metadata.get("split") != "pilot" or metadata.get("prediction_provenance") != provenance:
        raise ValueError("Thông tin mô hình của PILOT không khớp CALIB.")
