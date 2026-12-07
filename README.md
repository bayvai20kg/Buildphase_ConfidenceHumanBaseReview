# M29: Confidence-Based Human Review (BDD100K & KITTI)

> **Chủ đề:** AI-Assisted Annotation (Focus **Object Detection / 2D BBox 10 class**)  
> **Mục tiêu cốt lõi:** Thay vì kiểm tra thủ công 100% ảnh pre-label, hệ thống kết hợp **`YOLOv11l` (Stage 3, `1280px`)**, **Platt Scaling (`T*=0.7059, b*=+0.9618`)**, và **Chính sách Đánh giá Rủi ro 5 Cờ (`Expected-Error SUM 5-Flag`)** để phân luồng tự động giữa **Nhánh Review (CVAT)** và **Nhánh Auto-Accept (Pass)**, giảm mạnh tỷ lệ lỗi lọt vào **Bộ nhãn cuối (`Final Dataset Leakage`)** trong khi tiết kiệm 50–70% công sức duyệt.

---

## 1. Quy trình Step-by-Step (5 bước)

![M29 Step-by-Step Workflow](workflow/mermaid-diagram.svg)

1. **Step 1 — Dữ liệu (`22,000` ảnh, 0% overlap, 0 box lỗi qua [scripts/verify_dataset.py](scripts/verify_dataset.py)):**
   * `train/` (`2k` BDD 10 class) · `calib/` (`4k` BDD) · `eval/` (`6.5k` BDD + `1.5k` KITTI) · `pilot/` (`6.5k` BDD + `1.5k` KITTI).
   * **KITTI Cross-Domain:** Tuyệt đối không dùng để train; khi đánh giá chỉ tính trên **đúng 5 class chung** (`person, rider, car, truck, train`) cho **cả bước chấm điểm rủi ro lẫn bước chấm lỗi**.
2. **Step 2 — Pre-label Model & Calibration (`CALIB 4k`):**
   * Finetune `YOLOv11l` qua 3 chặng (`640px` AL $\to$ `1280px` Stage 2 $\to$ `1280px` Stage 3 Box Refine: `mAP50-95 = 0.2981` TTA, đối chứng `YOLOv12l`).
   * **Platt Scaling 2 tham số (`T*=0.7059, b*=+0.9618`):** Hạ **ECE** từ `0.1756 -> 0.0055` (`-96.9%` trên `CALIB`) và kiểm chứng độc lập trên `EVAL-BDD`: `0.1761 -> 0.0046` (`-97.4%`, **Đạt O3**).
3. **Step 3 — Chính sách Rủi ro 5 Cờ (`Expected-Error SUM 5-Flag`):**
   $$S_C(x) = \sum_{i \in H}(1 - p_{\text{cal},i}) + 0.35\,n_{\text{low}} + 0.30\,n_{\text{tiny}} + 0.50\,n_{\text{overlap}} + 0.40\,n_{\text{rare}}$$
   * Tách 2 luồng theo ngưỡng cắt khóa từ `CALIB` (`τ_C* = 9.4553` @ Budget 40%) hoặc top-$K\%$ Review Budget.
4. **Step 4 — Benchmark Offline & Chốt Policy (`EVAL 8k`, có GT):**
   * So sánh công bằng **3 chính sách `A / B / C` tại ĐÚNG CÙNG % Review (`Exact 30% / 40% / 50%`)**, đo `Error Recall`, **`Final Dataset Leakage`** (lỗi lọt / tổng GT toàn tập), **`Auto-Accept Error Rate`** và `AutoPrec / AutoRec` $\implies$ **CHỐT CỨNG `Policy final`**.
5. **Step 5 — Đo Báo cáo cuối & Pilot CVAT (`PILOT 8k`):**
   * Áp dụng **duy nhất 1 `Policy final` đã khóa** (không chỉnh sửa Policy nữa) để báo cáo số liệu cuối, đo mẫu Spot-check 5% (Wald CI 95%), và bấm giờ người thật trên CVAT (`10–100` ảnh) để tính **Estimator (`phút công`, `số người`, `MAPE`)**.

---

## 2. Kết quả thực nghiệm đã đạt được

### A. Pre-label Detector (tập `val` 200 ảnh, 3,677 instances)

| Mô hình / Giai đoạn | `imgsz` | Precision | Recall | mAP50 | mAP50-95 | Ghi chú |
|---|---:|---:|---:|---:|---:|---|
| `YOLOv12l` — Round 3 (đối chứng) | 640 | 0.630 | 0.455 | 0.479 | 0.272 | Tốt ở `motor` (`0.424`) |
| `YOLOv11l` — Round 3 (AL 4 vòng) | 640 | 0.665 | 0.451 | 0.490 | 0.277 | Nhỉnh hơn `YOLOv12l` cùng 640px |
| `YOLOv11l` — Stage 2 Finetune | 1280 | 0.668 | 0.492 | **0.520** | 0.295 | Tăng mạnh vật thể nhỏ |
| **`YOLOv11l` — Stage 3 Box Refine (TTA)** | **1280** | **0.635** | **0.501** | **0.511** | **0.2981** | **Model chốt:** `truck` `0.437 -> 0.565` ([models/visual/](models/visual/)) |

### B. Confidence Calibration (`CALIB` 4,000 BDD & Kiểm chứng O3 trên `EVAL-BDD` 6,500 ảnh)

| Tập / Phương pháp | Tham số | ECE | Mức giảm ECE |
|---|---|---:|---:|
| `CALIB` — Raw Confidence | — | `0.1756` | Baseline *(Underconfident)* |
| `CALIB` — Temperature Scaling (1 tham số) | `T* = 0.6647` | `0.1539` | `-12.4%` |
| **`CALIB` — Platt Scaling (2 tham số — Chọn)** | **`T* = 0.7059`, `b* = +0.9618`** | **`0.0055`** | **`-96.9%`** |
| **`EVAL-BDD` — Kiểm chứng O3 (không fit lại)** | **Khóa `(0.7059, +0.9618)`** | **`0.1761 -> 0.0046`** | **`-97.4%` (ĐẠT O3)** |

![Reliability Diagram](results/calib/reliability_diagram_platt.png)

### C. Benchmark Công bằng trên `EVAL` tại ĐÚNG CÙNG % Review ([results/eval/eval_summary.md](results/eval/eval_summary.md))

#### 1) `EVAL-BDD100K` (6,500 ảnh, 10 class — Baseline không review: `FinalLeak = 47.76%`, `Prec = 76.43%`, `Rec = 63.90%`)

| Exact Review (Pass) | Policy | ErrRecall | FinalLeak *(gốc 47.76%)* | AutoErrRate | AutoPrec | AutoRec |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **30% (`1,950` ảnh / Pass 70%)** | `A_raw_conf` | 44.90% | 26.32% | 48.27% | 77.43% | 62.48% |
| **30% (`1,950` ảnh / Pass 70%)** | `B_platt_only` | 44.87% | 26.33% | 47.65% | 77.89% | 62.93% |
| **30% (`1,950` ảnh / Pass 70%)** | **`C_platt_5flags`** | **46.23%** | **25.68%** | **46.71%** | **77.92%** | **64.06%** |
| **40% (`2,600` ảnh / Pass 60%)** | `A_raw_conf` | 56.94% | 20.56% | 48.39% | 77.66% | 62.24% |
| **40% (`2,600` ảnh / Pass 60%)** | `B_platt_only` | 57.00% | 20.53% | 47.39% | 78.34% | 62.91% |
| **40% (`2,600` ảnh / Pass 60%)** | **`C_platt_5flags`** | **58.31%** | **19.91%** | **46.32%** | **78.28%** | **64.34%** |
| **50% (`3,250` ảnh / Pass 50%)** | `A_raw_conf` | 67.86% | 15.35% | 48.42% | 77.80% | 62.17% |
| **50% (`3,250` ảnh / Pass 50%)** | `B_platt_only` | 68.03% | 15.27% | 47.18% | 78.58% | 63.11% |
| **50% (`3,250` ảnh / Pass 50%)** | **`C_platt_5flags`** | **69.10%** | **14.75%** | **45.69%** | **78.85%** | **64.84%** |

#### 2) Báo cáo bổ sung — `EVAL-KITTI` (1,500 ảnh, Cross-Domain Shift — **không tính đạt/trượt**)

*(Lọc chặt đúng 5 class chung cho cả scoring & eval; Baseline không review: `FinalLeak = 94.57%`, `Prec = 47.25%`, `Rec = 69.74%`)*

| Exact Review (Pass) | Policy | ErrRecall | FinalLeak *(gốc 94.57%)* | AutoErrRate | AutoPrec | AutoRec |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **40% (`600` ảnh / Pass 60%)** | `A_raw_conf` | 66.07% | 32.08% | 74.76% | 55.53% | 71.87% |
| **40% (`600` ảnh / Pass 60%)** | `B_platt_only` | 65.38% | 32.74% | 70.71% | 57.22% | 72.49% |
| **40% (`600` ảnh / Pass 60%)** | **`C_platt_5flags`** | **64.03%** | **34.02%** | **68.50%** | **58.07%** | **73.67%** |

> **Giải thích vì sao không áp chung Policy BDD100K sang KITTI (báo cáo mở rộng về Domain Shift & Label Mismatch):**
> Đúng như Memo, KITTI được dùng làm bài kiểm tra sức chịu đựng (*stress test*) chuyển miền và báo cáo như phát hiện, **không tính đạt/trượt**. Khi cùng % review, thứ tự trên KITTI đảo ngược (`A > B > C` ở cả 30/40/50%, bảng đủ tại [eval_summary.md](results/eval/eval_summary.md)) và tỷ lệ lỗi lọt gốc rất cao (`94.57%`) do 4 nguyên nhân cốt lõi:
> 1. **Khác quy chuẩn gán nhãn vật thể nhỏ:** KITTI không gán nhãn các vật thể quá nhỏ ở xa (`h < 25px`), trong khi model train trên BDD100K vẫn phát hiện tốt → **`75.6%` tổng số FP trên KITTI** (`4,000 / 5,288` box) là các vật thể thật cao `< 25px` bị chấm thành FP. Nếu lọc đồng bộ theo quy ước KITTI (`h >= 25px`), `Prec` gốc tăng từ `47.25% -> 64.97%` và `AutoErrRate` @40% giảm từ `74.76% -> 41.06%`.
> 2. **Khác định nghĩa lớp & hệ nhãn:** KITTI không gán 5 lớp BDD-only (`traffic sign`, `traffic light`, `bike`, `bus`, `motor`), đồng thời lớp `Van` trong KITTI được quy về `car` nhưng model BDD dễ dự đoán là `truck`.
> 3. **Ngược chiều hiệu chỉnh xác suất (Platt Inversion):** Tham số Platt học trên BDD (`b* = +0.9618`, kéo confidence lên cho mô hình *underconfident*) khi chuyển sang KITTI (nơi mô hình thành *overconfident*, TP tụt `76.47% -> 47.25%`) bị ngược dấu (fit lại trên KITTI cho `T ≈ 0.41, b ≈ −1.99`), làm ECE tăng `0.2187 -> 0.3298`.
> 4. **Khác mật độ vật thể:** Ảnh KITTI thưa hơn BDD (`~9.9` vs `~20.4` box/ảnh), nên ngưỡng cắt $\tau_{\text{BDD}}^* = 9.4553$ không dùng chung được mà phải lấy phân vị theo ngân sách trên chính miền đích.
>
> **Khuyến nghị triển khai cho miền mới (KITTI):** Không ép dùng chung một bộ Policy cho hai bộ dữ liệu khác hẳn quy chuẩn gán nhãn. Với KITTI cần **(a) xây dựng Review Policy riêng** (tái hiệu chỉnh Platt, đặt ngưỡng $\tau$ riêng, và đồng bộ bộ cờ theo quy chuẩn nhãn KITTI như lọc `h >= 25px`), hoặc **(b) fine-tune model riêng** trên một tập nhỏ dữ liệu KITTI trước khi áp dụng hệ thống tự chấp nhận. Trần lý thuyết (biết trước GT) ở 40% trên KITTI hiện tại là `68.39%`, nên cả 3 policy (`64–66%`) đều đã rất sát trần.

![KITTI Visual Check](results/eval/kitti_visual_check_val_002486.png)

![Fair Equal-Budget Benchmark](results/eval/eval_fair_comparison.png)

### D. Đối chiếu mục tiêu (Memo WBS 1.1.3)

| Mã | Tiêu chí | Kết quả `EVAL-BDD` | Trạng thái |
|---|---|---|---|
| O3 | ECE sau < trước | `0.1761 -> 0.0046` | **Đạt** |
| SC | ER của C ≥ ER của confidence thô ở cùng % review | C `58.31%` vs A `56.94%` (40%); C cao nhất ở cả 30/40/50% | **Đạt** |
| O1 | Workload reduction tại τ* | `60%` (budget 40%) | Chờ mentor chốt ngưỡng |
| O2 | Error recall | `58.31%` | Chờ mentor chốt ngưỡng |
| O4 | Lỗi lọt (theo vật thể, phần tự chấp nhận) | AutoErrRate `46.32%`; Final leakage `19.91%` | Chờ mentor chốt ngưỡng |
| C1 | Trần cận trên CI 95% của spot-check | — | Chờ mentor chốt (trần `3%` trong config là chưa thực tế khi AutoErrRate ~46%) |

> Tên chính sách trong repo khác với Memo: **A (repo, conf thô) = B (Memo)**; Memo gọi A là "review 100%".

---

## 3. Cấu trúc thư mục chính

* [workflow/](workflow/) — `mermaid-diagram.svg`, `workflow_final.png`, `work_flow.md`, `review_guideline.md`, `mentor.webp`
* [results/calib/](results/calib/) — `calibration_summary_platt.json`, `review_policy_config.json`, `reliability_diagram_platt.png`, `calib_cache.json`
* [results/eval/](results/eval/) — `eval_cache.json`, `eval_final_report.json`, `eval_summary.md`, `eval_fair_comparison.png`, `kitti_visual_check_val_002486.png`, `v1_density_norm/visual_rejected/`
* [kaggle/](kaggle/) — `1_train_640.ipynb`, `2_train_1280_refine.ipynb`, `3_calib.ipynb`, `4_eval.ipynb`, `5_pilot.ipynb`, `bdd.yaml`
* [scripts/](scripts/) — `prepare_remaining_bdd.py`, `prepare_datasets_22k.py`, `verify_dataset.py`, `build_pilot_estimator.py`
* [docs/m29_full_technical_report.tex](docs/m29_full_technical_report.tex) — Báo cáo kỹ thuật LaTeX đầy đủ (Overleaf-ready)

---

## 4. Tiến độ thực hiện

- [x] **Step 1:** Chuẩn hóa `22,000` ảnh (`0 overlap`, `0 bad_boxes`), xuất bộ nhãn CVAT & `review_guideline.md`.
- [x] **Step 2:** Hoàn tất train `YOLOv11l` 3 chặng (`1280px`, `mAP50-95 = 0.2981` TTA) & Platt Calibration (`ECE: 0.1756 -> 0.0055` CALIB; `0.1761 -> 0.0046` EVAL-BDD).
- [x] **Step 3 & 4:** Chốt **Expected-Error `SUM` 5-Flag Policy** sau benchmark công bằng tại cùng % Review trên `EVAL` (`BDD` 10 class & `KITTI` 5 class chung).
- [ ] **Step 5:** Chạy [kaggle/5_pilot.ipynb](kaggle/5_pilot.ipynb) trên `PILOT` (`8,000` ảnh) $\to$ bấm giờ người thật trên CVAT (`10–100` ảnh) $\to$ chạy [scripts/build_pilot_estimator.py](scripts/build_pilot_estimator.py) để chốt bảng Estimator & báo cáo cuối.
