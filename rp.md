# Báo cáo Tiến độ Nghiên cứu — Đề tài M29 (Tính đến 03/12/2026)

## 1. Nội dung đã nghiên cứu & hoàn thành tới ngày hôm nay

### 1.1. Phân tích đề bài & Lý thuyết nền tảng
* **Phân tích yêu cầu đề M29 (*Confidence-Based Human Review*):** Xác định rõ 3 đầu ra bắt buộc (`Review Policy`, `Review Queue`, `Benchmark`), 5 cờ rủi ro (*Low Confidence sau hiệu chỉnh*, *Abnormal Size < 400 px²*, *Spatial Overlap IoU > 0.7*, *False Negative Risk 0.10–0.25*, *Rare Class*), và cơ chế kiểm soát chất lượng 2 tầng (Benchmark có GT đo 4 loại lỗi *Leakage Rate* vs Production 5% Audit + CI 95%).
* **Tổng hợp 5 tài liệu tham khảo (`ref/`):**
  * Rút ra quy trình **Active Learning** chuẩn: khởi tạo *Seed Set 5–10%*, Transfer Learning, *Experience Replay (70% mới + 30% cũ)* chống *Catastrophic Forgetting*, giảm Learning Rate theo vòng ($\eta_t = \eta_0 \cdot 0.85^t$).
  * Nhận diện rủi ro *Confirmation Bias* và *Class Imbalance* trong Pseudo-labeling (Kage et al., 2023) để tách biệt rõ luồng *Auto-Accept* với luồng *Train*.
* **Tiếp thu góp ý của Mentor (01/12/2026):**
  * Chốt hướng **focus Object Detection (`bbox`)** bằng `RFDETRBase` (thay vì ôm thêm segmentation gây quá tải).
  * Chỉnh sửa lại kiến trúc workflow: bổ sung bước **Confidence Calibration (Temperature Scaling)** và tách rạch ròi 3 tập **`calib` / `eval` / `pilot`**.

### 1.2. Chuẩn bị & Chuẩn hóa Dữ liệu (22,000 ảnh sạch, không rò rỉ)
* **Khắc phục lỗi khớp nhãn BDD100K:** Phát hiện bộ `bdd100k_det_20_labels` có hậu tố `-0000100.jpg` khiến match trực tiếp với JSON bị 0 ảnh $\rightarrow$ viết hàm chuẩn hóa khớp **100%**. Thay thế 400 ảnh `test` không có GT công khai bằng 400 ảnh BDD100K có GT thật để toàn bộ **2,000 ảnh `train/`** đều có nhãn chuẩn.
* **Kiểm tra & tách phần còn lại của BDD100K:** Lọc từ `BDD100K.zip` (100k) thu được **68,463** ảnh train + **9,800** ảnh val có nhãn `box2d` chưa sử dụng.
* **Xây dựng bộ đánh giá 20,000 ảnh khó & đa dạng (kèm KITTI):**
  * Chọn **17,000 ảnh BDD100K** (50% ca khó: ban đêm, mưa/sương mù, class hiếm, vật thể nhỏ/che khuất; 50% phân tầng đa dạng theo `scene/weather/timeofday`).
  * Chọn **3,000 ảnh KITTI** (`1,496 val` + `1,504 train` khó nhất), map từ 8 class `kitti.yaml` sang 10 class `bdd.yaml` (KITTI **không dùng để train** nhằm kiểm chứng Domain Shift).
  * Tách thành 3 folder độc lập: `calib/` (`4,000` BDD), `eval/` (`6,500` BDD + `1,500` KITTI), `pilot/` (`6,500` BDD + `1,500` KITTI).

### 1.3. Xây dựng Code & Đóng gói cho Kaggle
* Hoàn thiện [kaggle/rfdetr_train_only_kaggle.ipynb](kaggle/rfdetr_train_only_kaggle.ipynb) (chỉ chạy train `RFDETRBase` bằng Active Learning: Seed 10% = 180 ảnh, tổng 150 epochs `[25, 30, 40, 55]`, ước tính ~1.5–2.5h trên Kaggle GPU T4/P100).
* Hoàn thiện [kaggle/rfdetr_al_m29_kaggle.ipynb](kaggle/rfdetr_al_m29_kaggle.ipynb) cho toàn bộ pipeline `Train -> Calib -> Eval -> Pilot`.
* Rút gọn JSON và đóng gói `bdd-train-2k.zip` (**213.8 MB**) và `bdd-m29-dataset.zip` (**1.42 GB**) sẵn sàng upload Kaggle.

---

## 2. Những công việc sắp và chuẩn bị làm

### Giai đoạn 1: Huấn luyện Model Pre-label (Ưu tiên trước mắt)
1. Upload `bdd-train-2k.zip` lên Kaggle Dataset và chạy `kaggle/rfdetr_train_only_kaggle.ipynb` (150 epochs chia qua 4 vòng AL).
2. Lưu lại **Learning Curve** (mAP qua từng vòng $180 \to 360 \to 540 \to 720$ ảnh) và checkpoint **`rfdetr_best.pth`**.

### Giai đoạn 2: Hiệu chỉnh & Benchmark M29 (`calib` $\rightarrow$ `eval`)
3. Load `rfdetr_best.pth` chạy trên **4,000 ảnh `calib/`**:
   * Tối ưu nhiệt độ $T^*$ bằng **Temperature Scaling**, đo chỉ số **ECE** trước và sau hiệu chỉnh.
   * Quét ngưỡng $\tau \in [0.60, 0.85]$ để chọn $\tau^*$ tối ưu.
4. Chạy đánh giá độc lập trên **8,000 ảnh `eval/`** (tách riêng **6,500 BDD** và **1,500 KITTI**):
   * So sánh **Baseline (Raw Conf)** vs **M29 Policy (Calibrated + 5 Flags)**.
   * Báo cáo đầy đủ: **Error Recall (%)**, **Review Workload Reduction (%)**, và **Leakage Rate** theo 4 loại lỗi (*wrong_cls, loc_err, fp_err, fn_err*).
   * Thống kê số lượng class BDD-only (`traffic light`, `traffic sign`, `bus`, `bike`, `motor`) phát hiện thêm trên ảnh KITTI.

### Giai đoạn 3: Chạy thử nghiệm Pilot & Hoàn thiện báo cáo
5. Chạy trên **8,000 ảnh `pilot/`** để xuất `review_queue_pilot.json`.
6. Thực hiện **Production 5% Audit** trên tập Auto-Accept, tính **CI 95% (Wald)** và kiểm chứng cơ chế **Safety Feedback Loop** (tự động siết $\tau$ khi vượt trần lỗi).
7. *(Nếu triển khai thực nghiệm trên CVAT)* Đưa một mẫu từ `review_queue_pilot.json` lên CVAT để đo thời gian sửa nhãn trung bình/ảnh so với vẽ thủ công (`baseline -> pilot`), tổng hợp báo cáo cuối kỳ.
