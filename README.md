# M29: Confidence-Based Human Review (BDD100K & KITTI)

> **Chủ đề:** AI-assisted Annotation (Mức độ Nâng cao — Focus **Object Detection / BBox 10 class**)  
> **Mục tiêu cốt lõi:** Thay vì bắt reviewer kiểm tra thủ công 100% dữ liệu, hệ thống dùng mô hình tiền gán nhãn **`YOLOv11l` (Stage 3 Box Refinement, `1280px`)** kết hợp **Hiệu chỉnh Độ tin cậy (Platt Scaling: $T^*, b^*$)** và **Chính sách Đánh giá Rủi ro 5 Cờ (`5-Flag Risk Scoring`)** để tự động chấp nhận (*Auto-Accept*) các ảnh an toàn, đẩy các ảnh rủi ro cao vào **Hàng đợi Review CVAT kèm thẻ lý do**, đồng thời kiểm soát chặt tỷ lệ lỗi lọt (*Leakage Rate*) qua **5% Production Spot-check Audit**.

---

## 1. Tổng quan bài toán & Góp ý chuyên môn

* **Đầu vào:** Tập dữ liệu giao thông **BDD100K** (10 class) và tập kiểm chứng **Domain Shift (KITTI)** được quy đổi về chung hệ 10 class qua [kaggle/bdd.yaml](kaggle/bdd.yaml) *(KITTI tuyệt đối không dùng để train)*.
* **Đầu ra bắt buộc:**
  1. **Confidence Calibration:** Hiệu chỉnh xác suất trên tập `CALIB (4,000 BDD)` — **Platt Scaling** hạ **ECE** từ `0.1756` xuống **`0.0055`** (giảm **96.9%**).
  2. **Review Policy & Guideline:** Chính sách 5 cờ rủi ro ([calib/review_policy_config.json](calib/review_policy_config.json)) kèm hướng dẫn gán nhãn/review trên CVAT ([workflow/review_guideline.md](workflow/review_guideline.md)).
  3. **Review Queue:** Hàng đợi ảnh cần duyệt (sắp xếp theo `risk_score`, kèm thẻ lý do `flags` cho CVAT).
  4. **Benchmark (`A / B / C`) & Pilot Estimator:** Đo **Error Recall @ % review**, **Workload Reduction**, **Leakage Rate (4 loại lỗi)** trên `EVAL` (tách riêng BDD & KITTI), **Pilot người thật trên CVAT (`phút công`, `số người`, `MAPE`)**, và **Production 5% Audit (CI 95%)**.
* **Điều chỉnh theo góp ý Mentor:** Tập trung hoàn toàn vào **Bounding Box (`bbox`)**, tách rạch ròi 4 tập độc lập **`train` / `calib` / `eval` / `pilot`** (`0% overlap`), hiệu chỉnh Confidence trước khi áp Review Policy, và so sánh **3 chính sách A / B / C** ([workflow/mentor.webp](workflow/mentor.webp), [workflow/work_flow.md](workflow/work_flow.md)).

---

## 2. Kiến trúc Workflow & Phân chia 4 tập dữ liệu (`22,000 ảnh`)

```mermaid
flowchart TD
    A["1. Chuẩn bị 22,000 ảnh (Focus BBox 10 class)<br/>• Train: 2k BDD (1,800 AL Pool + 200 Val)<br/>• CALIB: 4k BDD | EVAL: 8k | PILOT: 8k<br/>(6.5k BDD + 1.5k KITTI mỗi tập; KHÔNG train KITTI)"] --> B["2. Pre-label Model: YOLOv11l Finetuned<br/>640px AL 4 vòng -> 1280px Stage 2 -> Stage 3 Box Refine<br/>(Đối chứng kiến trúc: YOLOv12l)"]

    B --> C["3. Calibration trên CALIB (4k BDD)<br/>Temperature Scaling vs Platt Scaling (T*=0.7059, b*=+0.9618)<br/>ECE: 0.1756 -> 0.0055 (-96.9%)"]

    C --> D{"4. 5-Flag Risk Policy<br/>risk_score >= τ_risk* (mặc định 9.46 @ 40% Review)"}

    D -->|Rủi ro cao / Có cờ| E["Hàng đợi Review CVAT<br/>(kèm thẻ lý do flags & risk_score)"]
    D -->|Rủi ro thấp| F["Tự chấp nhận<br/>(Auto-Accept — Giảm 60% Workload)"]

    E --> G["5. Benchmark Offline — EVAL (8k, có GT)<br/>So 3 chính sách A / B / C (tách BDD & KITTI)<br/>Error Recall · Workload Red · Leakage 4 lỗi"]
    F --> G

    E -.-> H["6. Pilot người thật trên CVAT (PILOT 8k)<br/>Log giây/ảnh -> Estimator (phút công, số người, MAPE)"]
    F -. "Production: lấy mẫu 5%" .-> I["Spot-check Audit (CI 95%)<br/>Vượt trần > 3% -> Hạ τ_risk* (x0.85)"]
    I -. "Safety Feedback Loop" .-> D
```

### Vai trò của 4 tập dữ liệu (đã kiểm chứng `OVERLAP = 0`, `bad_boxes = 0` qua [scripts/verify_dataset.py](scripts/verify_dataset.py)):
1. **`train/` (2,000 ảnh BDD100K — 36,092 boxes):** `1,400 train + 400 test` (AL Pool từ 10% Seed = `180` → `540` → `1,080` → `1,800` ảnh) + `200 val`.
2. **`calib/` (4,000 ảnh BDD100K — 96,973 boxes):** Fit **Platt Scaling (`T*, b*`)**, đo **ECE**, vẽ Reliability Diagram và khóa ngưỡng **`τ_risk*`**.
3. **`eval/` (6,500 BDD + 1,500 KITTI — 169,004 boxes):** Benchmark khách quan **3 chính sách A / B / C**, tách riêng BDD (in-domain) và KITTI (cross-domain shift, đối chiếu 5 class chung).
4. **`pilot/` (6,500 BDD + 1,500 KITTI — 168,434 boxes):** Xuất `review_queue_pilot.json` cho Pilot người thật trên CVAT + **5% Audit CI 95%** + **Safety Feedback Loop**.

---

## 3. Kết quả thực nghiệm đã đạt được

### A. Huấn luyện Pre-label Detector (trên tập `val` 200 ảnh, 3,677 instances)

| Mô hình / Giai đoạn | `imgsz` | Precision | Recall | mAP50 | mAP50-95 | Ghi chú |
|---|---:|---:|---:|---:|---:|---|
| `YOLOv12l` — Round 3 (đối chứng) | 640 | 0.630 | 0.455 | 0.479 | 0.272 | Tốt ở `motor` (`0.424`) |
| `YOLOv11l` — Round 3 (AL 4 vòng) | 640 | 0.665 | 0.451 | 0.490 | 0.277 | Nhỉnh hơn `YOLOv12l` cùng 640px |
| `YOLOv11l` — Stage 2 Finetune | 1280 | 0.668 | 0.492 | **0.520** | 0.295 | Tăng mạnh vật thể nhỏ (`car`, `person`, đèn/biển) |
| **`YOLOv11l` — Stage 3 Box Refine (TTA)** | **1280** | **0.635** | **0.501** | **0.511** | **0.2981** | **Model chốt chính thức:** `truck` tăng `0.437 → 0.565`, box khít & sạch FP hơn ([models/visual/](models/visual/)) |

### B. Confidence Calibration trên `CALIB` (4,000 ảnh BDD, 80,923 boxes `conf >= 0.25`)

| Phương pháp | Tham số | ECE | Mức giảm ECE |
|---|---|---:|---:|
| Raw Confidence (Chưa hiệu chỉnh) | — | `0.1756` | Baseline *(Underconfident)* |
| Temperature Scaling (1 tham số) | `T* = 0.6647` | `0.1539` | `-12.4%` |
| **Platt Scaling (2 tham số — Chọn)** | **`T* = 0.7059`, `b* = +0.9618`** | **`0.0055`** | **`-96.9%`** |

![Reliability Diagram](calib/reliability_diagram_platt.png)

### C. Chính sách 5-Flag Risk Scoring & Benchmark sơ bộ trên `CALIB` ([calib/review_policy_config.json](calib/review_policy_config.json))

| Ngân sách Review (Giảm Workload) | `A: Raw Conf` (`Error Recall`) | `B: Platt Only` (`Error Recall`) | **`C: Platt + 5 Flags` (`Error Recall`)** | Ngưỡng khóa `τ_risk*` |
|---|---:|---:|---:|---:|
| 30% Review (Giảm **70%**) | 45.8% | 46.0% | **47.4%** | `10.98` |
| **40% Review (Giảm 60%)** *(Mặc định)* | 57.7% | 57.8% | **59.3%** | **`9.46`** |
| 50% Review (Giảm **50%**) | 68.3% | 68.6% | **69.9%** | `8.04` |

---

## 4. Cấu trúc thư mục

```text
├── đề/                                       # Ảnh đề bài M29
├── Memo đề xuất mục tiêu                     # Memo mục tiêu dự án
├── workflow/
│   ├── mentor.webp                           # Sơ đồ góp ý chuẩn từ Mentor
│   ├── work_flow.md                          # Workflow chi tiết (Mermaid + giải thích 5 giai đoạn)
│   └── review_guideline.md                   # Hướng dẫn gán nhãn 10 class & thao tác 5 cờ trên CVAT
├── calib/
│   ├── calibration_summary_platt.json        # Kết quả Platt Scaling (T*=0.7059, b*=+0.9618, ECE=0.0055)
│   ├── review_policy_config.json             # Toàn bộ tham số Policy 5 cờ & ngưỡng khóa τ_risk*
│   ├── reliability_diagram_platt.png         # Biểu đồ Reliability 3 đường (Raw vs Temp vs Platt)
│   └── calib_cache.json                      # Cache dự đoán 4,000 ảnh CALIB
├── dataset/                                  # Chỉ track 6 file nhãn JSON gọn (<21MB/file); ảnh nặng đã ignore
│   ├── train/labels/*.json                   # 1,400 train + 200 val + 400 test (đã lọc chuẩn 2k)
│   └── {calib,eval,pilot}/annotations_bdd10.json
├── models/
│   ├── yolo11l_all_rounds_size640/           # Kết quả & weights AL 4 vòng (640px)
│   ├── yolo11l_all_rounds_size1280/          # Kết quả & weights Stage 2 (1280px)
│   ├── yolo11l_stage3_box_refine/            # Kết quả & weights Stage 3 Box Refinement (Model chính)
│   ├── yolo12l_all_rounds/                   # Kết quả & weights đối chứng YOLOv12l (640px)
│   └── visual/                               # 14 ảnh so sánh trực quan tất cả phiên bản weight
├── kaggle/
│   ├── bdd.yaml                              # Schema 10 class BDD100K
│   ├── yolo11l_train_only_kaggle.ipynb       # Train AL 4 vòng 640px
│   ├── yolo11l_stage3_box_refine_kaggle.ipynb# Train Stage 3 Box Refinement 1280px
│   ├── yolo12l_stage2_1280_kaggle.ipynb      # Train mở rộng YOLOv12l 1280px
│   ├── yolo11l_calib_only_kaggle.ipynb       # Chạy riêng bước Calibration trên CALIB 4k
│   └── yolo11l_m29_eval_pilot_kaggle.ipynb   # Full Pipeline: Platt Calib -> Policy -> EVAL (A/B/C) -> PILOT
├── scripts/
│   ├── prepare_remaining_bdd.py              # Lọc phần BDD100K còn lại
│   ├── prepare_datasets_22k.py               # Chia 20,000 ảnh ra calib / eval / pilot
│   └── verify_dataset.py                     # Kiểm tra toàn vẹn 22k ảnh (0 overlap, 0 bad_boxes)
├── cvat_classes.json                         # File khai báo 10 nhãn Raw JSON cho CVAT
├── ref/                                      # 5 tài liệu tham khảo (Active Learning, Pseudo-Labeling)
├── rp.md                                     # Báo cáo tiến độ chi tiết
└── .gitignore                                # Ignore ảnh nặng, zip, và sam3.pt (>100MB)
```

---

## 5. Tiến độ thực hiện (Checklist)

- [x] **Bước 1 (Dữ liệu 22k):** Chuẩn hóa 100% keyframe, tách 4 tập độc lập `train / calib / eval / pilot` (`0 overlap`, `0 bad_boxes`), xuất bộ nhãn CVAT & [workflow/review_guideline.md](workflow/review_guideline.md).
- [x] **Bước 2 (Pre-label Detector):** Hoàn tất train `YOLOv11l` qua 3 chặng (`640px` AL → `1280px` Stage 2 → `1280px` Stage 3 Box Refine, `mAP50-95 = 0.2981` TTA), đối chứng `YOLOv12l` và xuất 14 ảnh visual so sánh.
- [x] **Bước 3 (Calibration & Policy):** Hoàn tất trên `CALIB (4,000 BDD)` — **Platt Scaling** giảm ECE từ `0.1756 → 0.0055`, chốt bộ tham số **5-Flag Risk Policy** ([calib/review_policy_config.json](calib/review_policy_config.json)).
- [ ] **Bước 4 (Benchmark Offline trên `EVAL` 8k):** Chạy [kaggle/yolo11l_m29_eval_pilot_kaggle.ipynb](kaggle/yolo11l_m29_eval_pilot_kaggle.ipynb) trên Kaggle để xuất bảng so sánh 3 chính sách `A / B / C` (`Error Recall`, `Workload Reduction`, `Leakage Rate 4 loại lỗi`) tách riêng BDD & KITTI (`m29_benchmark_report.json`).
- [ ] **Bước 5 (Pilot CVAT, Estimator & Báo cáo):** Xuất `review_queue_pilot.json`, chạy Pilot người thật trên CVAT đo thời gian/ảnh → hoàn thiện **Estimator Spreadsheet (`phút công`, `số người`, `MAPE`)**, **5% Audit CI 95%** và slide nghiệm thu.
