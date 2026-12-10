# M29: Confidence-Based Human Review (BDD100K & KITTI)

> **Chủ đề:** AI-Assisted Annotation (Focus **Object Detection / 2D BBox 10 class**)  
> **Mục tiêu** — Dùng YOLOv11l Stage 3, Platt và điểm rủi ro để chọn ảnh cần review trên CVAT. Workload reduction đo tỷ lệ ảnh được tự chấp nhận trước spot-check. Phút công được ước tính riêng từ thời gian review và spot-check.

---

## 1. Quy trình Step-by-Step (5 bước)

![M29 Step-by-Step Workflow](workflow/mermaid-diagram.svg)

1. **Step 1 — Dữ liệu (`22,000` ảnh, 0% overlap, 0 box lỗi qua [scripts/verify_dataset.py](scripts/verify_dataset.py)):**
   * `train/` (`2k` BDD 10 class) · `calib/` (`4k` BDD) · `eval/` (`6.5k` BDD + `1.5k` KITTI) · `pilot/` (`6.5k` BDD + `1.5k` KITTI).
   * **KITTI Cross-Domain:** Tuyệt đối không dùng để train; khi đánh giá chỉ tính trên **đúng 5 class chung** (`person, rider, car, truck, train`) cho **cả bước chấm điểm rủi ro lẫn bước chấm lỗi**.
2. **Step 2 — Pre-label Model & Calibration (`CALIB 4k`):**
   * Finetune `YOLOv11l` qua 3 chặng (`640px` AL $\to$ `1280px` Stage 2 $\to$ `1280px` Stage 3 Box Refine: `mAP50-95 = 0.2981` TTA, đối chứng `YOLOv12l`).
   * Fit Platt trên CALIB bằng nhãn ghép 1–1. EVAL và PILOT dùng nguyên tham số đã khóa.
3. **Step 3 — Chính sách Rủi ro 5 Cờ (`Expected-Error SUM 5-Flag`):**
   $$S_C(x) = \sum_{i \in H}(1 - p_{\text{cal},i}) + 0.35\,n_{\text{low}} + 0.30\,n_{\text{tiny}} + 0.50\,n_{\text{overlap}} + 0.40\,n_{\text{rare}}$$
   * Tách 2 luồng theo ngưỡng cắt khóa từ `CALIB` (`τ_C* = 9.7721` @ Budget 40%) hoặc top-$K\%$ Review Budget.
4. **Step 4 — Benchmark Offline & Chốt Policy (`EVAL 8k`, có GT):**
   * So sánh công bằng **3 chính sách `A / B / C` tại ĐÚNG CÙNG % Review (`Exact 30% / 40% / 50%`)**, đo `Error Recall`, **`Final Dataset Leakage`** (lỗi lọt / tổng GT toàn tập), **`Auto-Accept Error Rate`** và `AutoPrec / AutoRec` $\implies$ **CHỐT CỨNG `Policy final`**.
5. **Step 5 — Đo Báo cáo cuối & Pilot CVAT (`PILOT 8k`):**
   * Áp dụng **duy nhất 1 `Policy final` đã khóa** (không chỉnh sửa Policy nữa) để báo cáo số liệu cuối, đo mẫu Spot-check 5% (CI 95% theo cụm ảnh), và bấm giờ người thật trên CVAT (`10–100` ảnh) để tính **Estimator (`phút công`, `số người`, `MAPE`)**.

---

## 2. Kết quả thực nghiệm đã đạt được

### A. Pre-label Detector (tập `val` 200 ảnh, 3,677 instances)

| Mô hình / Giai đoạn | `imgsz` | Precision | Recall | mAP50 | mAP50-95 | Ghi chú |
|---|---:|---:|---:|---:|---:|---|
| `YOLOv12l` — Round 3 (đối chứng) | 640 | 0.630 | 0.455 | 0.479 | 0.272 | Tốt ở `motor` (`0.424`) |
| `YOLOv11l` — Round 3 (AL 4 vòng) | 640 | 0.665 | 0.451 | 0.490 | 0.277 | Nhỉnh hơn `YOLOv12l` cùng 640px |
| `YOLOv11l` — Stage 2 Finetune | 1280 | 0.668 | 0.492 | **0.520** | 0.295 | Tăng mạnh vật thể nhỏ |
| **`YOLOv11l` — Stage 3 Box Refine (TTA)** | **1280** | **0.635** | **0.501** | **0.511** | **0.2981** | **Model chốt:** `truck` `0.437 -> 0.565` ([models/visual/](models/visual/)) |

### B. Hiệu chỉnh xác suất

CALIB có 80.923 box với confidence ≥ 0,25. Platt được fit một lần với T = 0,66496305 và b = 0,87182095. Nhãn TP dùng cùng lần ghép 1–1 với bộ chấm lỗi. ECE trên CALIB (in-sample) là 0,1616 trước hiệu chỉnh, 0,1377 sau Temperature Scaling và 0,0029 sau Platt.

![Reliability Diagram](results/calib/reliability_diagram_platt.png)

### C. Kết quả tại ngưỡng khóa và so sánh ở cùng ngân sách

| BDD ở τ = 9,77207914 | Ảnh review / tổng | Ảnh tự chấp nhận | Lỗi được bắt | Lỗi lọt / 100 GT tự nhận | Lỗi lọt / 100 GT toàn tập | ECE thô → Platt |
|---|---:|---:|---:|---:|---:|---:|
| CALIB | 1.600 / 4.000 | 60,00% | 59,36% | 46,93 | 19,71 | 0,1616 → 0,0029 |
| EVAL | 2.707 / 6.500 | 58,35% | 60,12% | 46,91 | 19,32 | 0,1613 → 0,0037 |
| PILOT | 2.673 / 6.500 | 58,88% | 60,09% | 46,91 | 19,32 | 0,1612 → 0,0029 |

EVAL đã được dùng để chọn SUM thay cho biến thể chia theo mật độ. Để đối chiếu SC, giữ đúng 40% review trên EVAL-BDD. C bắt 58,40% lỗi, confidence thô 57,08%, Platt-only 57,16%, đếm box 58,16% và chọn ngẫu nhiên có kỳ vọng 40%. Các trọng số của C là hệ số thiết kế. A trong repo tương ứng B (confidence thô) trong memo.

KITTI là phép thử chuyển miền trên 5 lớp chung. Với 40% review, C bắt 63,98% lỗi trên EVAL-KITTI và 64,64% trên PILOT-KITTI. Số liệu từng chính sách và từng miền nằm trong [bảng benchmark EVAL](results/eval/eval_summary.md).

![Benchmark EVAL](results/eval/eval_fair_comparison.png)

### D. Mục tiêu và spot-check PILOT

PILOT-BDD cung cấp số cuối cho O1 (tỷ lệ ảnh tự chấp nhận), O2 (tỷ lệ lỗi đưa vào review) và O4 (lỗi trên 100 vật thể chuẩn trong nhánh tự nhận). O3 đạt theo tiêu chí ECE giảm trên BDD. Các mục tiêu định lượng O1, O2, O4 và trần C1 chờ mentor chốt.

Mẫu QA trên PILOT-BDD gồm 191 ảnh, 1.485 lỗi và 3.188 vật thể chuẩn. Mật độ là 46,58 lỗi/100 GT, khoảng tin cậy 95% theo cụm ảnh **[43,83, 49,33]**. Trường `approved_ceiling_errors_per_100_gt` hiện là `null`. Khi có trần đã duyệt, notebook mô phỏng siết ngưỡng ×0,85 và xuất các ảnh cần review bổ sung riêng với kết quả ngưỡng khóa.

### E. Chạy lại từ cache

1. Chạy `kaggle/3_calib.ipynb` với `calib_cache.json`.
2. Chạy `4_eval.ipynb` và `5_pilot.ipynb` với cache tương ứng và **cùng** `calibration_summary_platt.json` vừa xuất. Có thể dùng biến môi trường `M29_CALIB_SUMMARY` để chỉ định file và `M29_POLICY_CONFIG` để chọn config cho PILOT.
3. Sau khi đưa kết quả vào `results/calib`, `results/eval` và `results/pilot`, chạy `python scripts/sync_review_config.py` để đồng bộ bản config công bố.
4. Chạy `python scripts/build_pilot_estimator.py` để đóng gói mẫu ngẫu nhiên BDD đúng với COCO. Ghi thời gian thực vào CSV review và CSV spot-check. Nếu dùng giả định về thời gian, estimator ghi nguồn giả định trong kết quả.
5. Khi sửa hàm dùng chung trong `scripts/`, chạy `python scripts/sync_review_notebooks.py` để cập nhật các notebook Kaggle độc lập. Chạy `python -m unittest discover -s tests` để kiểm tra hồi quy.

### F. Dữ liệu train bổ sung

Chạy `python -m scripts.prepare_train_expansion` từ thư mục dự án để chuẩn bị mặc định 4.000 ảnh BDD mới, một nửa chọn theo điểm cảnh khó và một nửa phân tầng theo scene, weather, timeofday. Nguồn ảnh mới là phần BDD train còn lại. Ảnh train cũ đủ điều kiện được trộn lại, validation giữ bộ 200 ảnh hiện hành.

Script lọc tên ảnh và tiền tố ID với validation, CALIB, EVAL, PILOT. Nội dung ảnh được kiểm tra bằng SHA-256 tệp, SHA-256 pixel RGB và perceptual hash với khoảng cách Hamming tối đa 4. Bộ xuất nằm ở `dataset/train_expanded/`, gồm `images/`, `labels/`, `data.yaml`, `manifest.json`, `leakage_report.json`. Gói upload Kaggle nằm ở `kaggle_upload/bdd-train-expanded.zip`. Số lượng sau lọc và thống kê loại ảnh được ghi trong báo cáo. Có thể đổi số ảnh bằng `--new-images` và dùng `--out`, `--zip` cho một lần chuẩn bị khác.

Để bổ sung vào một tập mở rộng đã có, dùng `--base-expanded dataset/train_expanded` cùng đường dẫn `--out` và `--zip` mới. Lúc này `--new-images` là số ảnh thêm trong lần chạy. Script kiểm tra lại tập gốc, giữ nguyên các cặp ảnh và nhãn, rồi lọc ảnh mới cả với các ảnh train đã giữ. Báo cáo phân biệt số ảnh thêm lần này (`new_images_this_run`) và số ảnh bổ sung tích lũy (`new_images`).

Tiền tố ID là phép lọc thận trọng theo tên tệp, chưa được xác nhận bằng metadata video. Perceptual hash có thể bỏ sót ảnh gần trùng. Checkpoint hiện có đã học tập train gốc. EVAL và PILOT đã được xem kết quả, nên một đánh giá cuối độc lập cho vòng phát triển mới cần thêm holdout mới.

## 3. Cấu trúc thư mục chính

* [workflow/](workflow/) — `mermaid-diagram.svg`, `work_flow.md`, `review_guideline.md`, `mentor.webp`
* [results/calib/](results/calib/) — `calibration_summary_platt.json`, `review_policy_config.json`, `reliability_diagram_platt.png`, `calib_cache.json`
* [results/eval/](results/eval/) — `eval_cache.json`, `eval_final_report.json`, `eval_summary.md`, `eval_fair_comparison.png`
* [kaggle/](kaggle/) — `1_train_640.ipynb`, `2_train_1280_refine.ipynb`, `3_calib.ipynb`, `4_eval.ipynb`, `5_pilot.ipynb`, `bdd.yaml`
* [scripts/](scripts/) — `prepare_remaining_bdd.py`, `prepare_datasets_22k.py`, `verify_dataset.py`, `build_pilot_estimator.py`
* [docs/m29_full_technical_report.tex](docs/m29_full_technical_report.tex) — Báo cáo kỹ thuật LaTeX đầy đủ (Overleaf-ready)

---

## 4. Tiến độ thực hiện

- [x] **Step 1:** Chuẩn hóa `22,000` ảnh (`0 overlap`, `0 bad_boxes`), xuất bộ nhãn CVAT & `review_guideline.md`.
- [x] **Step 2:** Hoàn tất huấn luyện detector và hiệu chỉnh Platt với nhãn TP ghép 1–1 trên CALIB.
- [x] **Step 3 & 4:** Chốt **Expected-Error `SUM` 5-Flag Policy** sau benchmark công bằng tại cùng % Review trên `EVAL` (`BDD` 10 class & `KITTI` 5 class chung).
- [ ] **Step 5:** Đã chạy PILOT và xuất mẫu ngẫu nhiên. Còn bấm giờ người thật trên CVAT để chốt số giờ công.
