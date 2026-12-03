# M29: Confidence-Based Human Review (BDD100K & KITTI)

> **Chủ đề:** AI-assisted Annotation (Mức độ Nâng cao — Focus **Object Detection / BBox**)  
> **Mục tiêu cốt lõi:** Thay vì bắt reviewer kiểm tra thủ công 100% dữ liệu, hệ thống dùng mô hình tiền gán nhãn (`RF-DETR`) kết hợp **Hiệu chỉnh Độ tin cậy (Temperature Scaling)** và **Chính sách Đánh giá Rủi ro 5 Cờ** để tự động chấp nhận (*Auto-Accept*) các ảnh an toàn và chỉ đẩy những ảnh bất thường vào hàng đợi **Human Review**, đồng thời kiểm soát chặt tỷ lệ lỗi lọt (*Leakage Rate*).

---

## 1. Tổng quan bài toán & Góp ý chuyên môn

* **Đầu vào:** Tập dữ liệu giao thông **BDD100K** (10 class) và tập kiểm chứng **Domain Shift (KITTI)** được quy đổi về chung hệ 10 class qua [kaggle/bdd.yaml](kaggle/bdd.yaml) *(KITTI tuyệt đối không dùng để train)*.
* **Đầu ra bắt buộc:**
  1. **Review Policy:** Chính sách lọc 5 cờ rủi ro + cơ chế hiệu chỉnh Confidence (Temperature Scaling).
  2. **Review Queue:** Hàng đợi ảnh cần duyệt (sắp xếp theo `risk_score`, kèm lý do từng cờ để đẩy lên CVAT).
  3. **Benchmark (`Baseline -> Pilot`):** Đo **Error Recall**, **Review Workload Reduction**, **Leakage Rate (4 loại lỗi)** trên Auto-Accept, và **Production 5% Audit (CI 95%)**.
* **Điều chỉnh theo góp ý Mentor:** Tập trung hoàn toàn vào **Bounding Box (`bbox`)** để tối ưu nguồn lực, bổ sung bước **Confidence Calibration** và tách rạch ròi 4 tập độc lập **`train` / `calib` / `eval` / `pilot`**.

---

## 2. Kiến trúc Workflow & Phân chia 4 tập dữ liệu

```mermaid
flowchart TD
    A["1. Train Model Pre-label<br/>dataset/train/ (2,000 ảnh BDD)"] -->|Active Learning: Seed 10% -> 40%| B["rfdetr_best.pth<br/>(Focus BBox)"]
    C["2. Bộ 20,000 ảnh Đánh giá<br/>(17k BDD khó/đa dạng + 3k KITTI)"] --> D["calib (4,000 BDD)"]
    C --> E["eval (6,500 BDD + 1,500 KITTI)"]
    C --> F["pilot (6,500 BDD + 1,500 KITTI)"]

    B --> G["3. Pre-label + Temperature Scaling T*"]
    D -->|Fit T* & chọn ngưỡng τ*| G
    G --> H{"4. Policy 5 Cờ Rủi Ro"}

    H -->|Dính >= 1 cờ| I["Human Review Queue<br/>(Sửa nhãn trên CVAT)"]
    H -->|Không dính cờ| J["Auto-Accept"]

    J --> K["Trên tập Eval (có GT)<br/>Đo Error Recall, Workload Reduction,<br/>4 loại lỗi Leakage (BDD vs KITTI)"]
    J --> L["Trên tập Pilot (giả lập Prod)<br/>Trích 5% Audit + CI 95%<br/>Vượt trần -> Siết ngưỡng τ*"]
```

### Vai trò của 4 tập dữ liệu:
1. **`train/` (2,000 ảnh BDD100K):** `1,400 train` + `400 test` (đều đã chuẩn hóa có GT thật) dùng cho Active Learning (`Seed 10% = 180 ảnh`), `200 val` dùng để validate lúc train.
2. **`calib/` (4,000 ảnh BDD100K):** Fit nhiệt độ $T^*$ (*Temperature Scaling*), đo **ECE** trước/sau hiệu chỉnh và chọn ngưỡng $\tau^*$.
3. **`eval/` (6,500 BDD + 1,500 KITTI):** Benchmark khách quan **Baseline (Raw Conf)** vs **M29 Policy**, tách riêng kết quả BDD và KITTI (chỉ đối chiếu 5 class giao nhau trên KITTI để giữ khách quan).
4. **`pilot/` (6,500 BDD + 1,500 KITTI):** Giả lập vận hành thực tế $\rightarrow$ xuất `review_queue_pilot.json` + **5% Audit CI 95%** + **Safety Feedback Loop**.

---

## 3. Cấu trúc thư mục

```text
├── đề/                                       # Ảnh đề bài M29
├── workflow/                                 # Sơ đồ kiến trúc (work_flow.md, workflow sơ khai.png)
├── ref/                                      # 5 tài liệu tham khảo (Active Learning, Pseudo-Labeling, ActiveLab)
├── scripts/
│   ├── prepare_remaining_bdd.py              # Tách riêng 68,463 train + 9,800 val BDD100K còn lại
│   └── prepare_datasets_22k.py               # Chọn lọc & chia 20,000 ảnh ra calib / eval / pilot
├── kaggle/
│   ├── bdd.yaml                              # Schema 10 class BDD100K + mapping từ kitti.yaml
│   ├── rfdetr_train_only_kaggle.ipynb        # Step 1: Train Only RF-DETR AL (150 epochs) -> rfdetr_best.pth
│   ├── rfdetr_al_m29_kaggle.ipynb            # Full Pipeline: Train + Calib + Eval + Pilot
│   └── optional_experiments/                 # Thử nghiệm phụ (Committee YOLOv12l + RF-DETR, KITTI Adapt)
├── rp.md                                     # Báo cáo tiến độ nghiên cứu tới hiện tại & kế hoạch tiếp theo
└── .gitignore                                # Ignore toàn bộ ảnh, zip, checkpoint (>100MB)
```

---

## 4. Công việc sắp và chuẩn bị làm (Next Steps)

- [ ] **Step 1 (Train Pre-label Model):** Chạy `kaggle/rfdetr_train_only_kaggle.ipynb` trên Kaggle GPU (T4/P100) với bộ `bdd-train-2k.zip` (tổng 150 epochs qua 4 vòng AL) để thu được `rfdetr_best.pth`.
- [ ] **Step 2 (Calibration trên `calib/`):** Chạy `rfdetr_best.pth` trên 4,000 ảnh `calib` để tính $T^*$, đo **ECE trước/sau hiệu chỉnh**, và chốt $\tau^*$.
- [ ] **Step 3 (Benchmark trên `eval/`):** Đo bảng so sánh **Baseline vs Policy 5 cờ** (*Error Recall*, *Workload Reduction*, *Leakage Rate 4 loại lỗi*) trên cả **BDD** và **KITTI (Domain Shift)**.
- [ ] **Step 4 (Pilot & Báo cáo):** Xuất `review_queue_pilot.json`, thử nghiệm gán/duyệt mẫu trên CVAT để đo thời gian tiết kiệm thực tế (`baseline -> pilot`), chạy **5% Audit CI 95%** và hoàn thiện slide/báo cáo nghiệm thu.
