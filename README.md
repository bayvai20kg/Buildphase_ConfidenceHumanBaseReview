# M29: Confidence-Based Human Review (BDD100K & KITTI)

> **Chủ đề:** AI-Assisted Annotation (Mức độ Nâng cao — Focus **Object Detection / 2D BBox 10 class**)  
> **Mục tiêu cốt lõi:** Thay vì bắt reviewer kiểm tra thủ công 100% dữ liệu, hệ thống dùng mô hình tiền gán nhãn **`YOLOv11l` (Stage 3 Box Refinement, `1280px`)** kết hợp **Hiệu chỉnh Độ tin cậy (Platt Scaling: `T*=0.7059, b*=+0.9618`)** và **Chính sách Đánh giá Rủi ro 5 Cờ chuẩn hóa mật độ (`Policy v1`, $\alpha = 0.60$)** để tự động chấp nhận (*Auto-Accept*) các ảnh an toàn, đẩy các ảnh rủi ro cao vào **Hàng đợi Review CVAT kèm thẻ lý do**, đồng thời kiểm soát tỷ lệ lỗi lọt (*Leakage Rate*) qua **5% Production Spot-check Audit (Wald CI 95%)**.

---

## 1. Tổng quan bài toán & Góp ý chuyên môn

* **Đầu vào:** Tập dữ liệu giao thông **BDD100K** (10 class) và tập kiểm chứng **Cross-Domain Shift (KITTI)** được quy đổi về chung hệ 10 class qua [kaggle/bdd.yaml](kaggle/bdd.yaml) *(KITTI tuyệt đối không dùng để train)*.
* **Đầu ra chính đã hoàn thiện & khóa cứng:**
  1. **Confidence Calibration (O3 PASS):** Fit **Platt Scaling** trên `CALIB (4,000 BDD)` giảm **ECE** từ `0.1756` $\to$ **`0.0055`** (`-96.9%`); kiểm chứng độc lập trên `EVAL-BDD (6,500 ảnh)` giảm `0.1761` $\to$ **`0.0046`** (`-97.4%`).
  2. **Review Policy `v1` & CVAT Guideline:** Bộ tham số khóa cứng `v1_density_normalized_final` ([results/calib/review_policy_config.json](results/calib/review_policy_config.json)) kèm quy chuẩn gán nhãn 10 class & thao tác 5 cờ trên CVAT ([workflow/review_guideline.md](workflow/review_guideline.md)).
  3. **Benchmark Offline trên `EVAL (8,000 ảnh)` (`v0 -> v1` + Ablation + Visual Check):** Báo cáo đầy đủ tại [results/eval/eval_summary.md](results/eval/eval_summary.md) và 5 ảnh trực quan đối chiếu GT vs Pre-label tại [results/eval/v1_density_norm/visual_rejected/](results/eval/v1_density_norm/visual_rejected/).
  4. **Hold-out `PILOT (8,000 ảnh)` & CVAT Estimator Toolkit:** Sẵn sàng chạy 1 lần qua [kaggle/5_pilot.ipynb](kaggle/5_pilot.ipynb) và [scripts/build_pilot_estimator.py](scripts/build_pilot_estimator.py).
  5. **Báo cáo kỹ thuật LaTeX đầy đủ (Overleaf-ready):** [docs/m29_full_technical_report.tex](docs/m29_full_technical_report.tex).

---

## 2. Kiến trúc Workflow & Phân chia 4 tập dữ liệu (`22,000 ảnh`)

```mermaid
flowchart TD
    A["1. Chuẩn bị 22,000 ảnh (Focus 2D BBox 10 class)<br/>• Train: 2k BDD (1,800 AL Pool + 200 Val)<br/>• CALIB: 4k BDD | EVAL: 8k | PILOT: 8k<br/>(6.5k BDD + 1.5k KITTI mỗi tập; KHÔNG train KITTI)"] --> B["2. Pre-label Model: YOLOv11l Finetuned<br/>640px AL 4 vòng -> 1280px Stage 2 -> Stage 3 Box Refine<br/>(Đối chứng kiến trúc: YOLOv12l)"]

    B --> C["3. Platt Calibration trên CALIB (4k BDD)<br/>T_star = 0.7059, b_star = +0.9618<br/>ECE: 0.1756 -> 0.0055 (CALIB) | 0.1761 -> 0.0046 (EVAL-BDD)"]

    C --> D{"4. Policy v1 (5-Flag Density-Normalized)<br/>alpha = 0.60 | tau_C = 1.4893 (@ 40% Budget)"}

    D -->|"risk_score >= 1.4893"| E["Hàng đợi Review CVAT<br/>(kèm thẻ lý do flags & risk_score)"]
    D -->|"risk_score < 1.4893"| F["Tự chấp nhận<br/>(Auto-Accept)"]

    E --> G["5. Benchmark & Tinh chỉnh trên EVAL (8k, có GT)<br/>So 3 chính sách A / B / C (BDD & KITTI)<br/>Nâng cấp v0 (SUM) -> v1 (alpha=0.60) -> Khóa Policy final"]
    F --> G
    G -. "Tinh chỉnh Policy v0 -> v1 (chỉ trên EVAL)" .-> D

    E -. "Áp dụng Policy final (KHÔNG chỉnh sửa)" .-> H["6. PILOT (8k ảnh): Đo số liệu báo cáo cuối<br/>+ Bấm giờ người thật CVAT (10-100 ảnh) -> Estimator (phút công, số người, MAPE)"]
    F -. "Vận hành Production thực tế (sau triển khai)" .-> I["Giám sát Spot-check 5% (Wald CI 95%)<br/>Chỉ siết tau trong Production nếu lỗi lọt vượt trần"]
```

### Vai trò của 4 tập dữ liệu (`OVERLAP = 0`, `bad_boxes = 0` qua [scripts/verify_dataset.py](scripts/verify_dataset.py)):
1. **`train/` (2,000 ảnh BDD100K — 36,092 boxes):** `1,400 train + 400 test` (AL Pool: `180 -> 540 -> 1,080 -> 1,800` ảnh) + `200 val`.
2. **`calib/` (4,000 ảnh BDD100K — 96,973 boxes):** Fit **Platt Scaling (`T*, b*`)**, đo **ECE**, vẽ Reliability Diagram và khóa phân vị ngưỡng cắt `CUTOFFS_V1`.
3. **`eval/` (6,500 BDD + 1,500 KITTI — 169,004 boxes):** Kiểm chứng **O3**, benchmark **A / B / C**, chẩn đoán *Density Bias*, chạy **Ablation Study** để nâng cấp **`Policy v0 -> v1`** ($\alpha = 0.60$).
4. **`pilot/` (6,500 BDD + 1,500 KITTI — 168,434 boxes):** **KHÔNG tinh chỉnh Policy nữa** — chỉ chạy đúng **1 bộ `Policy final`** đã chốt từ `EVAL` để đo số liệu báo cáo cuối cùng, kiểm chứng Spot-check 5% và xuất `cvat_pilot_sample_100_coco.json` cho Pilot bấm giờ người thật trên CVAT tính Estimator.

---

## 3. Kết quả thực nghiệm đã đạt được

### A. Huấn luyện Pre-label Detector (trên tập `val` 200 ảnh, 3,677 instances)

| Mô hình / Giai đoạn | `imgsz` | Precision | Recall | mAP50 | mAP50-95 | Ghi chú |
|---|---:|---:|---:|---:|---:|---|
| `YOLOv12l` — Round 3 (đối chứng) | 640 | 0.630 | 0.455 | 0.479 | 0.272 | Tốt ở `motor` (`0.424`) |
| `YOLOv11l` — Round 3 (AL 4 vòng) | 640 | 0.665 | 0.451 | 0.490 | 0.277 | Nhỉnh hơn `YOLOv12l` cùng 640px |
| `YOLOv11l` — Stage 2 Finetune | 1280 | 0.668 | 0.492 | **0.520** | 0.295 | Tăng mạnh vật thể nhỏ (`car`, `person`, đèn/biển) |
| **`YOLOv11l` — Stage 3 Box Refine (TTA)** | **1280** | **0.635** | **0.501** | **0.511** | **0.2981** | **Model chốt:** `truck` hồi phục `0.437 -> 0.565`, box khít & sạch FP ([models/visual/](models/visual/)) |

### B. Confidence Calibration (`CALIB` 4,000 BDD & Kiểm chứng độc lập O3 trên `EVAL-BDD` 6,500 ảnh)

| Tập / Phương pháp | Tham số | ECE | Mức giảm ECE |
|---|---|---:|---:|
| `CALIB` — Raw Confidence | — | `0.1756` | Baseline *(Underconfident)* |
| `CALIB` — Temperature Scaling (1 tham số) | `T* = 0.6647` | `0.1539` | `-12.4%` |
| **`CALIB` — Platt Scaling (2 tham số — Chọn)** | **`T* = 0.7059`, `b* = +0.9618`** | **`0.0055`** | **`-96.9%`** |
| **`EVAL-BDD` — Kiểm chứng O3 (không fit lại)** | **Khóa `(0.7059, +0.9618)`** | **`0.1761 -> 0.0046`** | **`-97.4%` (ĐẠT O3)** |

![Reliability Diagram](results/calib/reliability_diagram_platt.png)

### C. Kết quả Benchmark `EVAL` (8,000 ảnh): Nâng cấp `Policy v0` $\to$ `Policy v1` ($\alpha = 0.60$)

Công thức **`Policy v1` (Chính sách C — khóa cứng tại $\tau_C^* = 1.4893$ @ Budget 40%)**:

$$S_C^{(v1)}(x) = \frac{\sum_{i \in H}(1 - p_{\text{cal},i}) + 0.35\,n_{\text{low}} + 0.30\,n_{\text{tiny}} + 0.50\,n_{\text{overlap}} + 0.40\,n_{\text{rare}}}{\max(1, |H|)^{0.60}}$$

| Domain | Phiên bản Policy C (Budget 40%) | Pass (WR) | Error Recall | AutoPrec | AutoRec | Leakage |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **BDD100K** (6,500) | `v0` ($\alpha=0.00$, $\tau=9.46$) | 58.38% | 60.09% | 78.34% | 64.40% | 46.27% |
| **BDD100K** (6,500) | **`v1` ($\alpha=0.60$, $\tau=1.4893$)** | **57.09%** | **60.24%** (`+0.15%`) | **79.65%** (`+1.31%`) | **67.51%** (`+3.11%`) | **42.78%** (`-3.49%`) |
| **KITTI** (1,500) | `v0` ($\alpha=0.00$, $\tau=9.46$) | 88.20% | 22.19% | 50.27% | 71.54% | 86.62% |
| **KITTI** (1,500) | **`v1` ($\alpha=0.60$, $\tau=1.4893$)** | **73.60%** | **34.11%** (`+11.92%`) | **52.18%** (`+1.91%`) | **72.77%** (`+1.23%`) | **81.81%** (`-4.81%`) |

* **Hiệu suất lọc trên `EVAL-BDD`:** Review `42.9%` ảnh nhưng bắt được **`60.24%`** tổng số lỗi (**gấp `1.40x` chọn ngẫu nhiên**), trong khi **Chính sách C thắng cả A (`Raw`) và B (`Platt only`)** ở mọi mức ngân sách `30% / 40% / 50%` trên cả `BDD100K` lẫn `KITTI` (chi tiết đầy đủ tại [results/eval/eval_summary.md](results/eval/eval_summary.md)).
* **Khám phá Cross-Domain trên `EVAL-KITTI` (`conf >= 0.50`):** Tự phát hiện `2,647` đối tượng thuộc 5 lớp BDD-only mà GT gốc KITTI không có nhãn (`traffic sign: 1,555`, `traffic light: 494`, `bike: 422`, `bus: 173`, `motor: 3`).

![So sánh Policy v0 vs Policy v1](results/eval/v1_density_norm/eval_v0_vs_v1_comparison.png)

---

## 4. Cấu trúc thư mục

```text
├── đề/                                       # Ảnh đề bài M29
├── Memo đề xuất mục tiêu                     # Memo mục tiêu dự án (WBS 1.1.3)
├── docs/
│   ├── m29_full_technical_report.tex         # Báo cáo kỹ thuật LaTeX toàn diện (Overleaf-ready)
│   └── m29_calibration_policy_report.tex     # Báo cáo chuyên sâu phần Calibration & Policy
├── workflow/
│   ├── mentor.webp                           # Sơ đồ góp ý chuẩn từ Mentor
│   ├── work_flow.md                          # Workflow chi tiết (Mermaid + giải thích 5 giai đoạn)
│   ├── mermaid-diagram.svg                   # Sơ đồ xuất từ work_flow.md
│   └── review_guideline.md                   # Hướng dẫn gán nhãn 10 class & thao tác 5 cờ trên CVAT
├── results/
│   ├── calib/
│   │   ├── calibration_summary_platt.json    # Platt Scaling (T*=0.7059, b*=+0.9618, ECE=0.0055)
│   │   ├── review_policy_config.json         # Bộ tham số khóa cứng Policy v1 (alpha=0.60)
│   │   ├── reliability_diagram_platt.png     # Biểu đồ Reliability (Raw vs Temp vs Platt)
│   │   └── calib_cache.json                  # Cache dự đoán 4,000 ảnh CALIB
│   └── eval/
│       ├── eval_cache.json                   # Cache duy nhất 8,000 ảnh EVAL
│       ├── eval_summary.md                   # Bảng tổng hợp kết quả EVAL (v0 vs v1, A/B/C)
│       ├── v0_sum/eval_v0_report.json        # Báo cáo EVAL lần 1 (Policy v0, alpha=0.00)
│       └── v1_density_norm/
│           ├── eval_v1_report.json           # Báo cáo EVAL lần 2 (Policy v1, alpha=0.60)
│           ├── eval_v0_vs_v1_comparison.png  # Biểu đồ so sánh v0 vs v1
│           └── visual_rejected/              # 5 ảnh trực quan GT vs Pre-label các ca bị chặn
├── dataset/                                  # Chỉ track 6 file nhãn JSON gọn (<21MB/file); ảnh nặng đã ignore
│   ├── train/labels/*.json                   # 1,400 train + 200 val + 400 test (chuẩn keyframe 2k)
│   └── {calib,eval,pilot}/annotations_bdd10.json
├── models/
│   ├── yolo11l_all_rounds_size640/           # Kết quả & weights AL 4 vòng (640px)
│   ├── yolo11l_all_rounds_size1280/          # Kết quả & weights Stage 2 (1280px)
│   ├── yolo11l_stage3_box_refine/            # Kết quả & weights Stage 3 Box Refinement (Model chính)
│   ├── yolo12l_all_rounds/                   # Kết quả & weights đối chứng YOLOv12l (640px)
│   └── visual/                               # 14+ ảnh so sánh trực quan tất cả phiên bản weight
├── kaggle/
│   ├── bdd.yaml                              # Schema 10 class BDD100K
│   ├── 1_train_640.ipynb                     # Train AL 4 vòng 640px
│   ├── 2_train_1280_refine.ipynb             # Train Stage 3 Box Refinement 1280px
│   ├── 3_calib.ipynb                         # Chạy Calibration trên CALIB 4k
│   ├── 4_eval.ipynb                          # Inference & Benchmark Policy v1 trên EVAL 8k
│   └── 5_pilot.ipynb                         # Hold-out PILOT 8k + Audit 5% + Xuất COCO CVAT & Log CSV
├── scripts/
│   ├── prepare_remaining_bdd.py              # Lọc phần BDD100K còn lại
│   ├── prepare_datasets_22k.py               # Chia 20,000 ảnh ra calib / eval / pilot
│   ├── verify_dataset.py                     # Kiểm tra toàn vẹn 22k ảnh (0 overlap, 0 bad_boxes)
│   └── build_pilot_estimator.py              # Gom Top-100 ảnh CVAT & tính Estimator (phút công, số người, MAPE)
├── cvat_classes.json                         # File khai báo 10 nhãn Raw JSON cho CVAT
├── ref/                                      # 5 tài liệu tham khảo (Active Learning, Pseudo-Labeling)
├── rp.md                                     # Nhật ký báo cáo tiến độ
└── .gitignore                                # Ignore ảnh nặng, zip, video (*.mp4) và sam3.pt
```

---

## 5. Tiến độ thực hiện (Checklist)

- [x] **Bước 1 (Dữ liệu 22k):** Chuẩn hóa 100% keyframe, tách 4 tập độc lập `train / calib / eval / pilot` (`0 overlap`, `0 bad_boxes`), xuất bộ nhãn CVAT & [workflow/review_guideline.md](workflow/review_guideline.md).
- [x] **Bước 2 (Pre-label Detector):** Hoàn tất train `YOLOv11l` qua 3 chặng (`640px` AL $\to$ `1280px` Stage 2 $\to$ `1280px` Stage 3 Box Refine, `mAP50-95 = 0.2981` TTA), đối chứng `YOLOv12l` và xuất 14 ảnh visual so sánh.
- [x] **Bước 3 (Calibration trên `CALIB` 4k):** Hoàn tất **Platt Scaling** (`T*=0.7059, b*=+0.9618`), giảm ECE `0.1756 -> 0.0055` (`-96.9%`).
- [x] **Bước 4 (Benchmark & Tinh chỉnh Policy trên `EVAL` 8k):** Kiểm chứng O3 (`ECE: 0.1761 -> 0.0046`), chạy đối chứng `A / B / C` (tách BDD & KITTI), chạy Ablation Study nâng cấp **`Policy v0 -> v1` ($\alpha = 0.60$)**, kiểm tra trực quan 5 ca bị chặn ([results/eval/eval_summary.md](results/eval/eval_summary.md)).
- [ ] **Bước 5 (Hold-out `PILOT` 8k, Pilot CVAT & Estimator):** Chạy [kaggle/5_pilot.ipynb](kaggle/5_pilot.ipynb) trên Kaggle $\to$ giải nén vào `results/pilot/` $\to$ chạy [scripts/build_pilot_estimator.py](scripts/build_pilot_estimator.py), bấm giờ người thật trên CVAT (`10–100` ảnh) để chốt **Estimator (`phút công`, `số người`, `MAPE`)**, **5% Audit CI 95%** và khóa bản cuối báo cáo LaTeX.
