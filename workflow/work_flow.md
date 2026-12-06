# Build Phase Workflow — Confidence-Based Human Review (M29)

> **Định hướng cốt lõi:** Kết hợp cấu trúc chuẩn 5 giai đoạn + vòng kiểm soát lỗi lọt Production của Mentor với thiết kế mở rộng của nhóm (**Focus BBox 10 class**, **tập dữ liệu 22k tách độc lập BDD100K + KITTI cross-domain**, **finetune `YOLOv11l` 1280px**, **5-Flag Policy**, và **vòng lặp khép kín Active Learning Retraining**).

---

## 1. Sơ đồ tổng thể (Flowchart)

```mermaid
flowchart TD
    subgraph S1["1. Chuẩn bị dữ liệu (22,000 ảnh - Focus BBox 10 class)"]
        D1["BDD100K + KITTI (KHÔNG train KITTI)<br/>• Train: 2k BDD (180 Seed 10% + 1,620 AL Pool + 200 Val)<br/>• 10 class: person, rider, car, bus, truck, bike, motor, traffic light, traffic sign, train"]
        D2["Chia tập đánh giá độc lập (20k):<br/>• CALIB: 4k BDD<br/>• EVAL: 8k (6.5k BDD + 1.5k KITTI - có GT)<br/>• PILOT: 8k (6.5k BDD + 1.5k KITTI - Prod)"]
        D1 --> D2
    end

    subgraph S2["2. Pre-label & Hiệu chỉnh Confidence"]
        M1["Pre-label Model: YOLOv11l Finetuned<br/>(AL 4 vòng 640px -> Stage 2 1280px -> Stage 3 Box Refine)<br/>Đối chứng kiến trúc: YOLOv12l"]
        M2["Sinh Pre-label BBox (10 class)"]
        M3["Temperature Scaling (T*) trên tập CALIB (4k)<br/>• Đo ECE trước / sau hiệu chỉnh & Reliability Diagram<br/>• Chốt ngưỡng tin cậy τ*"]
        M1 --> M2 --> M3
    end

    R{"3. Điểm rủi ro mỗi ảnh (5-Flag Policy)<br/>1. Conf sau hiệu chỉnh < τ*<br/>2. Box quá nhỏ (< 400 px²)<br/>3. Box trùng lặp (cùng class, IoU > 0.7)<br/>4. Nguy cơ bỏ sót (>=3 candidate 0.10–0.25)<br/>5. Class hiếm (bike, motor, rider, bus, train)"}

    Q["Hàng đợi review CVAT<br/>kèm lý do gắn cờ (Reason Tags)"]
    A["Tự chấp nhận<br/>(Auto-Accept)"]

    subgraph S4["4. Benchmark offline — Tập EVAL (8k, có GT)"]
        E1["Bộ nhãn cuối<br/>(Human-reviewed + Auto-Accept)"]
        E2["So sánh 3 chính sách A / B / C<br/>(tách riêng BDD in-domain & KITTI cross-domain):<br/>• Error Recall @ % review<br/>• % giảm workload<br/>• Tỉ lệ lỗi lọt 4 loại lỗi (gồm vật thể sót)"]
        E1 --> E2
    end

    subgraph S5["5. Pilot người thật & Estimator — Tập PILOT (8k)"]
        P1["Pilot người thật trên CVAT<br/>Log thời gian / ảnh (giây/ảnh)"]
        P2["Estimator Spreadsheet<br/>• Phút công & Số người cần thiết<br/>• Sai số dự báo MAPE"]
        P1 --> P2
    end

    SC["Spot-check → Ước lượng lỗi lọt<br/>(Tính khoảng tin cậy 95% CI - Wald)"]
    AL["Vòng lặp Active Learning Retraining<br/>• Trộn Experience Replay: 70% nhãn sạch mới + 30% cũ<br/>• Fine-tune lại Pre-label Model (giảm LR)"]

    D2 --> M1
    M3 --> R
    R -- "có cờ" --> Q
    R -- "không cờ" --> A

    Q -.-> P1
    Q --> E1
    A --> E1

    A -. "production: lấy mẫu 5%" .-> SC
    SC -. "vượt trần lỗi (> 3%): siết ngưỡng τ*" .-> R

    E1 --> AL
    AL -. "Nâng cấp detector cho đợt dữ liệu mới" .-> M1
```

---

## 2. Chi tiết từng giai đoạn

### Giai đoạn 1: Chuẩn bị & Tách tập độc lập (`22,000 ảnh`)
- **Phạm vi bài toán:** Focus hoàn toàn vào **Object Detection (BBox)** trên **10 class** giao thông của BDD100K (`person`, `rider`, `car`, `bus`, `truck`, `bike`, `motor`, `traffic light`, `traffic sign`, `train`).
- **Tách dữ liệu nghiêm ngặt (0% trùng lặp giữa các tập, KHÔNG đưa KITTI vào train):**
  - **`Train` (2,000 BDD):** `1,400 train + 400 test` (dùng cho vòng Active Learning tích lũy từ `10%` Seed = `180` ảnh → `540` → `1,080` → `1,800` ảnh) + `200 val`.
  - **`CALIB` (4,000 BDD):** Chỉ dùng để fit **Temperature Scaling (`T*`)** và chọn ngưỡng tin cậy **`τ*`**.
  - **`EVAL` (8,000 ảnh = 6,500 BDD + 1,500 KITTI):** Có Ground Truth để chấm benchmark offline và kiểm chứng độ bền khi chuyển miền sang KITTI (cross-domain shift).
  - **`PILOT` (8,000 ảnh = 6,500 BDD + 1,500 KITTI):** Dùng cho thử nghiệm gán nhãn người thật trên CVAT và mô phỏng vận hành Production.

### Giai đoạn 2: Pre-label & Hiệu chỉnh Confidence
- **Pre-label Model (ý tưởng nâng cấp của nhóm):** Thay vì chỉ dùng YOLO pretrained COCO nguyên bản, nhóm huấn luyện **`YOLOv11l`** trên 2k ảnh BDD qua 3 chặng:
  1. Active Learning 4 vòng ở `640px` (`mAP50 = 0.490`, `mAP50-95 = 0.277`).
  2. Finetune Stage 2 ở `1280px` (`mAP50 = 0.520`, `mAP50-95 = 0.295`).
  3. Stage 3 Box Refinement ở `1280px` (`box=10.0, dfl=2.0`, tắt `mosaic/mixup/copy_paste` → `mAP50-95 = 0.2981` với TTA, lớp `truck` tăng từ `0.437 → 0.565`).
  *(Có đối chứng thực nghiệm với `YOLOv12l` ở `640px` đạt `mAP50 = 0.479`, `mAP50-95 = 0.272`).*
- **Hiệu chỉnh xác suất trên `CALIB` (4k):** Chạy **Temperature Scaling (`T*`)** để biến raw confidence thành xác suất đáng tin cậy; đánh giá **ECE trước / sau**, vẽ **Reliability Diagram** và chốt ngưỡng **`τ*`**.

### Giai đoạn 3: Chấm điểm rủi ro mỗi ảnh (`5-Flag Review Policy`)
Mỗi ảnh sau khi pre-label sẽ đi qua bộ kiểm tra 5 cờ:
1. **Low Calibrated Confidence:** Có dự đoán có confidence sau hiệu chỉnh `< τ*`.
2. **Tiny / Anomalous Box:** Box quá nhỏ (`diện tích < 400 px²`) dễ nhiễu hoặc khó định vị.
3. **Spatial Overlap / Duplicate:** Hai box cùng class chồng lấn mạnh (`IoU > 0.7`).
4. **Missed-Object Risk:** Có `>= 3` candidate rơi vào vùng thấp (`0.10 – 0.25`), cảnh báo nguy cơ bỏ sót (FN).
5. **Rare / High-Risk Class (mở rộng của nhóm):** Xuất hiện các lớp ít mẫu/dễ nhầm (`bike`, `motor`, `rider`, `bus`, `train`).

- **Nếu có cờ (`>= 1` flag):** Đẩy vào **Hàng đợi review CVAT** kèm thẻ lý do (`Reason Tags`) để người review sửa đúng chỗ cần sửa.
- **Nếu không cờ:** **Tự chấp nhận (`Auto-Accept`)** không tốn công review.

### Giai đoạn 4: Benchmark Offline trên tập `EVAL` (8k, có GT)
- Ghép kết quả 2 nhánh thành **Bộ nhãn cuối**.
- **So sánh 3 chính sách `A / B / C`** (ví dụ: *A: Baseline không lọc / ngưỡng thô* vs *B: Chỉ lọc theo Confidence đã hiệu chỉnh* vs *C: Full 5-Flag Policy*), báo cáo tách riêng **BDD (in-domain)** và **KITTI (cross-domain)**:
  - **Error Recall @ % review** (tỷ lệ lỗi bắt được tương ứng tỷ lệ ảnh phải review).
  - **% Giảm Workload** (Workload Reduction).
  - **Tỉ lệ lỗi lọt (Leakage Rate)** cho cả 4 loại lỗi: *False Negative (vật thể sót)*, *False Positive (nhận nhầm nền)*, *Class Error (nhầm lớp)*, *Localization Error (lệch box)*.

### Giai đoạn 5: Pilot người thật & Estimator (`PILOT`, 8k)
- **Pilot trên CVAT:** Upload ảnh & nhãn pre-label lên CVAT (đã có sẵn bộ file `cvat_classes.json` và `cvat_labels/*.zip`), người thật review theo hàng đợi có cờ và **log thời gian / ảnh**.
- **Estimator Spreadsheet:** Từ thời gian thực tế đo được, tính **tổng phút công**, **số nhân sự cần thiết** theo tiến độ, và kiểm định độ chính xác dự báo bằng **MAPE**.

### Vòng kiểm soát Production & Vòng lặp Active Learning khép kín
- **Production Safety Audit (từ `Auto-Accept`):** Định kỳ **lấy mẫu ngẫu nhiên 5%** các ảnh tự chấp nhận để **Spot-check** và ước lượng tỷ lệ lỗi lọt thực tế (kèm khoảng tin cậy 95% CI). Nếu lỗi lọt **vượt trần cho phép (`> 3%`)**, tự động **siết lại ngưỡng `τ*`** (đẩy nhiều ca nhạy cảm sang review hơn).
- **Active Learning Retraining Loop (ý tưởng của nhóm):** Bộ nhãn sạch tích lũy sau review (`GT mới + Auto-Accept sạch`) được trộn theo tỷ lệ **Experience Replay (70% mới + 30% cũ)** để fine-tune ngược lại **Pre-label Model**, giúp chất lượng pre-label ngày càng cao và giảm dần workload ở các đợt sau.
