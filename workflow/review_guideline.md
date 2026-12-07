# Hướng dẫn Gán nhãn & Review (Labeling & Review Guideline — M29)

> **Áp dụng cho:** Hệ thống *Confidence-Based Human Review* trên **BDD100K** + **KITTI (cross-domain)**, sử dụng công cụ **CVAT** với pre-label từ **`YOLOv11l` (Stage 3, `1280px`)**.
> **Phạm vi:** Focus hoàn toàn vào **2D Bounding Box (BBox)** cho **10 class giao thông**.

---

## 1. Danh mục 10 Class & Ranh giới các cặp dễ nhầm

Bảng màu chuẩn đã được cấu hình sẵn trong [cvat_classes.json](../cvat_classes.json). Khi gán nhãn hoặc review trên CVAT, tuân thủ nghiêm ranh giới dưới đây:

| ID | Class | Định nghĩa ngắn gọn | Lưu ý tránh nhầm lẫn |
|---:|---|---|---|
| 0 | `person` | Người đi bộ, người đứng trên vỉa hè, người đang băng qua đường. | **Không** gán `person` cho người đang lái/ngồi trên xe đạp hoặc xe máy (dùng `rider`). |
| 1 | `rider` | Người đang ngồi/điều khiển `bike` hoặc `motor`. | Vẽ **box riêng** cho `rider` và **box riêng** cho phương tiện (`bike`/`motor`) bên dưới. |
| 2 | `car` | Ô tô con: sedan, hatchback, SUV, crossover, taxi, xe bán tải (pickup), xe van chở khách cỡ nhỏ. | **Hay bị model nhầm sang `truck`:** Xe bán tải (pickup) và xe van nhỏ (mini-van/SUV vuông) trong chuẩn BDD100K đều gán là **`car`**. |
| 3 | `bus` | Xe buýt công cộng, xe khách cỡ lớn, xe buýt trường học. | Phân biệt với `truck` dựa vào hàng cửa sổ dọc thân xe và khoang chở hành khách. |
| 4 | `truck` | Xe tải thùng, xe tải hạng nặng, xe đầu kéo, xe chở hàng chuyên dụng cỡ lớn. | **Không** gán cho xe bán tải/SUV gia đình. Với xe đầu kéo gắn rơ-moóc, vẽ 1 box bao trọn cả đầu kéo + thùng hàng. |
| 5 | `bike` | Xe đạp (có hoặc không có người lái). | Chỉ vẽ phần xe đạp; nếu có người lái thì thêm box `rider` riêng. |
| 6 | `motor` | Xe máy, xe tay ga, mô tô (có hoặc không có người lái). | Phân biệt với `bike` nhờ bánh dày hơn, đèn pha, động cơ/ống xả, biển số. |
| 7 | `traffic light` | Đèn tín hiệu giao thông (đèn cho xe, đèn cho người đi bộ). | Chỉ vẽ **hộp đèn** (không bao cả cột/cần treo dài). |
| 8 | `traffic sign` | Biển báo giao thông (biển cấm, chỉ dẫn, tên đường, biển tốc độ, biển dừng). | Chỉ vẽ **mặt biển báo**, không bao cột sắt; **không** gán biển quảng cáo cửa hàng. |
| 9 | `train` | Tàu hỏa, tàu điện mặt đất (tram/light rail). | Lớp cực hiếm — luôn kiểm tra kỹ tránh nhầm với `bus` dài. |

---

## 2. Quy tắc vẽ & siết Bounding Box (Labeling Rules)

1. **Độ khít (Tightness):**
   - 4 cạnh của bounding box phải **ôm sát mép ngoài cùng** của vật thể (sai số tối đa **2–3 pixel**), không cắt lẹm vào thân vật thể và không để thừa khoảng trống mặt đường/bầu trời.
2. **Vật thể bị che khuất (Occlusion) & Cắt mép ảnh (Truncation):**
   - Chỉ vẽ **phần nhìn thấy được** của vật thể — **không** đoán kéo dài box sang phần bị vật khác che khuất hoặc vượt ra ngoài biên ảnh.
   - Nếu vật thể bị che khuất trên **80%** đến mức không còn nhận ra chắc chắn loại phương tiện/người → **bỏ qua (không gán)**.
3. **Ngưỡng kích thước tối thiểu:**
   - Vật thể ở quá xa, mờ nhòe hoặc kích thước nhỏ hơn **`15 × 15 px`** (`< 225 px²`) mà mắt thường không chắc chắn thuộc class nào → **không gán** (tránh tạo nhiễu).
   - *Ngoại lệ:* `traffic light` và `traffic sign` ở xa dù nhỏ (`~10 × 20 px`) nhưng nhìn rõ hình dáng/ánh đèn vẫn **giữ và gán nhãn**.
4. **Không gán trùng & không gán phản chiếu:**
   - Mỗi vật thể thật chỉ có **duy nhất 1 box**.
   - **Không** gán hình ảnh phản chiếu trên gương chiếu hậu, cửa kính tòa nhà hoặc bóng đổ trên mặt đường.

---

## 3. Quy trình Review nhanh theo 5 Cờ trên CVAT (`5-Flag Action Playbook`)

Ảnh đẩy vào **Hàng đợi Review CVAT** (`review_queue_pilot.json`) đã được sắp xếp theo `risk_score` giảm dần và gắn sẵn thẻ lý do (`flags`). Người review **không cần dò lại từ đầu**, mà xử lý đúng trọng tâm theo thẻ cờ:

| Thẻ cờ (`flag`) | Dấu hiệu kích hoạt từ hệ thống | Thao tác bắt buộc của Reviewer trên CVAT |
|---|---|---|
| **`low_confidence`** | Có box có `p_cal < 0,55` hoặc ảnh không có box với confidence ≥ 0,25. | Kiểm tra các box có conf thấp → **xóa ngay** nếu là nền/biển quảng cáo (FP), hoặc **đổi lại class đúng** (thường là `car`/`truck`/`bus`). Nếu ảnh trống, quét 1 lượt xem model có bỏ sót vật thể không. |
| **`abnormal_size`** | Có box diện tích `< 225 px²` (`< 15 × 15 px`). | Zoom vào các box siêu nhỏ → **xóa** nếu là nhiễu/đốm sáng tòa nhà; **giữ & siết khít** nếu là `traffic light` / `traffic sign` / xe ở xa nhìn rõ. |
| **`spatial_overlap`** | Có hai box cùng lớp với IoU > 0,55 hoặc khác lớp với IoU > 0,70. | Kiểm tra cặp box đè lên nhau → **xóa box lệch/thừa**, chỉ giữ lại **1 box khít nhất**. |
| **`false_negative_risk`** | Có `>= 8` ứng viên yếu trong vùng `[0.10, 0.25)`. | Quét nhanh các khu vực đông xe, vỉa hè khuất bóng hoặc cuối đường → **vẽ bổ sung** các `person`, `car`, `traffic sign` bị model bỏ sót. |
| **`rare_class`** | Xuất hiện `bike`, `motor`, `rider`, `bus`, `train`. | Rà soát kỹ đúng ranh giới class (`rider` tách khỏi `bike`/`motor`, `bus` không nhầm `truck`/`car`). |

**Thứ tự thao tác chuẩn cho 1 ảnh trên CVAT (mục tiêu `15–45 giây/ảnh`):**
1. Đọc thẻ `flags` → xử lý đúng vùng bị gắn cờ trước.
2. Xóa box thừa (FP / trùng lặp) → Sửa nhãn sai (Class Error) → Kéo siết box lệch (Loc Error) → Vẽ bổ sung vật thể sót (FN).
3. Lưu (`Ctrl + S`) và chuyển sang ảnh tiếp theo.

---

## 4. Quy tắc riêng cho ảnh KITTI (Cross-Domain Evaluation)

Tập `EVAL` và `PILOT` chứa `1,500` ảnh KITTI (`1224 × 370`, không dùng khi train) để kiểm định khả năng chịu **domain shift**:
- **5 lớp chung có GT gốc trên KITTI:** `person`, `rider`, `car`, `truck`, `train` → bắt buộc review đầy đủ và chính xác để chấm benchmark công bằng.
- **5 lớp chỉ có trong hệ 10 class BDD (`bus`, `bike`, `motor`, `traffic light`, `traffic sign`):**
  - Khi chấm benchmark offline với GT KITTI gốc, hệ thống tự lọc theo `KITTI_SHARED_IDS`.
  - Khi review mở rộng trên CVAT cho mục tiêu nâng cấp dữ liệu thực tế, vẫn giữ và duyệt các box `traffic light`, `traffic sign`, `bike`, `motor`, `bus` hợp lệ.

---

## 5. Quy trình Pilot, Log Thời gian & 5% Spot-check QA Audit

### A. Log thời gian Pilot (phục vụ Estimator Spreadsheet)
- Dùng mẫu ngẫu nhiên tối đa 100 ảnh BDD do PILOT xuất trong `cvat_pilot_timing_log.csv`. COCO và thư mục ảnh CVAT dùng cùng danh sách này. Điền thời gian QA vào `cvat_pilot_spot_timing_log.csv` cho các ảnh auto-accept được chọn.
- Ghi nhận cho mỗi ảnh: `image_name`, `domain (bdd/kitti)`, `flags`, `số box ban đầu`, `số thao tác sửa (thêm/xóa/sửa)`, và **`thời gian thực tế (giây)`**.
- Từ tốc độ trung bình (`giây/ảnh`), dùng **Estimator Spreadsheet** dự báo tổng **phút công**, **số nhân sự cần thiết**, và kiểm chứng sai số dự báo bằng **MAPE**.

### B. Tiêu chuẩn chấm 4 loại lỗi trong 5% Spot-check Audit (trên nhóm Auto-Accept)
Định kỳ trích ngẫu nhiên **5%** ảnh từ nhánh **Auto-Accept** để QA kiểm tra độc lập và đếm lỗi theo 4 loại chuẩn:
1. **`wrong_cls` (Sai nhãn):** Box khớp vị trí (`IoU >= 0.50`) nhưng gán sai class.
2. **`loc_err` (Lệch box):** Box lệch đáng kể so với mép vật thể (`0.10 <= IoU < 0.50`).
3. **`fp_err` (Nhận nhầm nền):** Box vẽ vào vùng không có vật thể mục tiêu (`IoU < 0.10`).
4. **`fn_err` (Bỏ sót vật thể):** Vật thể rõ ràng thỏa quy tắc Mục 2 nhưng không có box nào.

- Tính mật độ bằng tổng số lỗi trong mẫu chia cho tổng GT, nhân 100. Khoảng tin cậy 95% tính theo cụm ảnh, có hiệu chỉnh lấy mẫu hữu hạn. Ảnh có FP vẫn đóng góp vào tử số.
- Khi mentor đã duyệt trần C1, điền giá trị vào trường `production_audit.approved_ceiling_errors_per_100_gt`. Nếu cận trên vượt trần, mô phỏng PILOT nhân ngưỡng với 0,85, chuyển thêm ảnh sang review rồi lấy mẫu lại. Khi trần còn `null`, sử dụng ngưỡng đã khóa. Báo cáo giữ riêng kết quả của ngưỡng ban đầu và quyết định sau spot-check.
