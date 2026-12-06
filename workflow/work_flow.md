# Build Phase Workflow — Confidence-Based Human Review (M29)

> **Định hướng cốt lõi:** Quy trình gọn gàng theo đúng **5 bước (Step-by-Step)** bám sát mục tiêu M29: `Dữ liệu 22k` $\to$ `Pre-label & Platt Calibration` $\to$ `Expected-Error 5-Flag Policy` $\to$ `Benchmark công bằng & Chốt Policy trên EVAL` $\to$ `Báo cáo cuối & Pilot CVAT trên PILOT`.

---

## 1. Sơ đồ tổng thể (Step-by-Step)

![M29 Step-by-Step Workflow](mermaid-diagram.svg)

---

## 2. Chi tiết từng bước

### Step 1: Chuẩn bị & Tách 4 tập độc lập (`22,000` ảnh — Focus 2D BBox)
* **10 class BDD100K:** `person, rider, car, bus, truck, bike, motor, traffic light, traffic sign, train`.
* **Phân chia 0% overlap, 0 box lỗi (`scripts/verify_dataset.py`):**
  * `train/` (`2,000` BDD): `1,400 train + 400 test` (AL Pool: `180 -> 540 -> 1,080 -> 1,800`) + `200 val`.
  * `calib/` (`4,000` BDD): chỉ dùng fit **Platt Scaling** và tính phân vị ngưỡng cắt `τ*`.
  * `eval/` (`6,500` BDD + `1,500` KITTI): có GT để benchmark công bằng `A / B / C` và chốt cứng **`Policy final`**.
  * `pilot/` (`6,500` BDD + `1,500` KITTI): áp đúng 1 `Policy final` để đo báo cáo cuối & Pilot bấm giờ người thật trên CVAT.
* **Quy tắc Cross-Domain KITTI:** Tuyệt đối không dùng KITTI để train; khi đánh giá trên KITTI, **lọc chặt chỉ giữ 5 class chung (`person, rider, car, truck, train`)** cho **cả bước chấm điểm rủi ro lẫn bước chấm lỗi**.

### Step 2: Pre-label Model & Calibration (`CALIB 4k`)
* **Pre-label Model:** `YOLOv11l` finetune 3 chặng (`640px` AL $\to$ `1280px` Stage 2 $\to$ `1280px` Stage 3 Box Refine: `mAP50-95 = 0.2981` TTA, đối chứng `YOLOv12l`), suy luận ở lưới `conf = 0.10`.
* **Calibration:** Nâng cấp từ Temperature Scaling (`ECE = 0.1539`) lên **Platt Scaling 2 tham số (`T*=0.7059, b*=+0.9618`)**, giảm ECE từ `0.1756 -> 0.0055` (`-96.9%` trên `CALIB`) và kiểm chứng độc lập trên `EVAL-BDD`: `0.1761 -> 0.0046` (`-97.4%`, **Đạt O3**).

### Step 3: Chấm điểm Rủi ro 5 Cờ (`Expected-Error SUM 5-Flag Policy`)
Tổng số lỗi kỳ vọng trên mỗi ảnh (tỷ lệ thuận với mật độ vật thể trong ảnh):
$$S_C(x) = \sum_{i \in H}(1 - p_{\text{cal},i}) + 0.35\,n_{\text{low}} + 0.30\,n_{\text{tiny}} + 0.50\,n_{\text{overlap}} + 0.40\,n_{\text{rare}}$$
* `H`: box chính `conf >= 0.25`; `L`: ứng viên mờ `[0.10, 0.25)` (`n_low = |L|`).
* `n_tiny`: box diện tích `< 225 px²`; `n_overlap`: cùng class `IoU > 0.55` hoặc khác class `IoU > 0.70`; `n_rare`: 5 lớp hiếm `{bike, motor, rider, bus, train}`.
* Tách 2 luồng: **Nhánh Review CVAT** (`risk_score >= τ*`) và **Nhánh Auto-Accept** (`risk_score < τ*`).

### Step 4: Benchmark Công bằng & Chốt Policy (`EVAL 8k`, có GT)
* **Bộ nhãn cuối** = Nhánh Review (giả lập người sửa sạch 100% theo GT) + Nhánh Auto-Accept (giữ nguyên pre-label).
* **So sánh công bằng `A (Raw)` / `B (Platt Only)` / `C (Platt + 5 Flags)` tại ĐÚNG CÙNG % Review (`Exact 30% / 40% / 50%`)**:
  * `Error Recall`: tỷ lệ lỗi bắt được trong nhánh Review.
  * **`Final Dataset Leakage`** $= \frac{\sum_{x \in \mathcal{A}} E_x}{\sum_{x \in \mathcal{A} \cup \mathcal{R}} |G_x|} \times 100\%$: tỷ lệ lỗi còn sót lại trong toàn bộ Bộ nhãn cuối (4 loại lỗi: `wrong_cls, loc_err, fp_err, fn_err`).
  * `Auto-Accept Error Rate`, `AutoPrec`, `AutoRec`: chất lượng riêng nhóm tự chấp nhận.
* **Chốt cứng `Policy final`** (`SUM` 5-Flag, `τ_C* = 9.4553` @ Budget 40% trên BDD) và không chỉnh sửa nữa.

### Step 5: Đo Báo cáo cuối & Pilot người thật CVAT (`PILOT 8k`)
* Chạy [kaggle/5_pilot.ipynb](../kaggle/5_pilot.ipynb) với **duy nhất 1 `Policy final`** đã chốt để xuất báo cáo cuối (`BDD` 10 class & `KITTI` 5 class chung), đo mẫu **Spot-check 5% (Wald CI 95%)** và xuất `cvat_pilot_sample_100_coco.json` + `cvat_pilot_timing_log.csv`.
* Người thật bấm giờ review mẫu `10–100` ảnh trên CVAT theo [review_guideline.md](review_guideline.md), rồi chạy [scripts/build_pilot_estimator.py](../scripts/build_pilot_estimator.py) để tính **Estimator (`phút công`, `% Time Saving`, `số người`, `MAPE`)**.
* *(Mở rộng Production sau triển khai: lấy mẫu Spot-check 5% định kỳ; nếu `CI 95% Upper` vượt trần cho phép thì tự động siết ngưỡng `τ*`.)*
