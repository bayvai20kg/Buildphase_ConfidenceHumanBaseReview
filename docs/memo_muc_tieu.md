# Memo mục tiêu số và kết quả Stage 5

Nhóm 57 gửi mentor   •   WBS 1.1.3   •   Bản 5 ngày 13/12/2026   •   Cập nhật số đo CVAT

**Nhóm giữ ngưỡng C để chọn ảnh cần kiểm trên BDD100K. Sau khi tính cả kiểm mẫu, số ảnh cần mở giảm 56,23%. Lượt rà nhãn trên 150 ảnh giảm 64,79% thời gian. Phần tự chấp nhận còn 41,35 lỗi/100 GT so với mục tiêu 3.**

### Đánh giá theo mục tiêu trên PILOT-BDD

| Mã | Tiêu chí | Kết quả | Đánh giá |
| --- | --- | --- | --- |
| O1 | Giảm ít nhất 55% số ảnh cần mở | 59,18% trước kiểm mẫu | Đạt |
| O2 | Đưa ít nhất 55% lỗi vào hàng đợi | 43.273/70.558 = 61,33% | Đạt |
| SC | C ≥ điểm thô ở 30%, 40% và 50% ảnh | C cao hơn ở cả ba mức | Đạt |
| O3 | ECE giảm, xét thêm mốc ≤ 0,05 | 0,2137 → 0,0044 | Đạt trên BDD |
| O4 | ≤ 3 lỗi/100 GT tự chấp nhận | 41,35 lỗi/100 GT | Chưa đạt |
| C1 | Kiểm 5% ảnh, trần 44,4 lỗi/100 GT | Cận trên 95% là 43,15 | Giữ ngưỡng |

GT là vật thể có trong nhãn tham chiếu. O2 tính lỗi có trong ảnh được chọn, dù người duyệt có sửa được lỗi đó hay không. O1 và O2 giữ nguyên mục tiêu từ memo trước. C1 được chốt nội bộ sau lần chạy.

### Cùng một ngưỡng trên ba tập BDD100K

| Chỉ số | CALIB | EVAL | PILOT |
| --- | --- | --- | --- |
| Ảnh kiểm / tổng ảnh | 1.600 / 4.000 | 2.699 / 6.500 | 2.653 / 6.500 |
| O1   Giảm số ảnh trước kiểm mẫu | 60,00% | 58,48% | 59,18% |
| O2   Tỷ lệ lỗi vào hàng đợi | 60,62% | 62,08% | 61,33% |
| O3   ECE thô → sau Platt | 0,2142 → 0,0069 | 0,2136 → 0,0053 | 0,2137 → 0,0044 |
| Lỗi/100 GT ban đầu | 44,42 | 44,58 | 44,63 |
| O4   Lỗi/100 GT tự chấp nhận | 41,29 | 40,83 | 41,35 |
| Lỗi còn lại/100 GT toàn tập¹ | 17,49 | 16,91 | 17,26 |

¹ Giả định sửa hết lỗi trên ảnh đã chọn và không tạo lỗi mới. CALIB dùng để học tham số, EVAL để đối chiếu và PILOT-BDD để kết luận. Mỗi tập EVAL và PILOT còn có 1.500 ảnh KITTI được đánh giá riêng.

### Thiết lập dùng cho báo cáo

YOLO11l Stage 5 session 4 dự đoán trên toàn ảnh ở 1.280 px. Nhóm học tham số Platt (T = 0,527667 và b = 1,373039) cùng trọng số điểm C trên 4.000 ảnh CALIB. Phân vị 60% của điểm C là 11,59535. Ngưỡng này chọn 40% ảnh CALIB và được giữ nguyên cho EVAL, PILOT.

ECE đo độ lệch giữa độ tin cậy và tỷ lệ dự đoán đúng, tính theo 10 khoảng xác suất bằng nhau, có trọng số theo số box với confidence từ 0,25. ECE sau Platt trên PILOT-KITTI tăng từ 0,2002 lên 0,3536.

## Lợi ích của C phụ thuộc vào đơn vị chi phí

**C chọn 40,82% ảnh chứa 58,26% số vật thể và 61,33% số lỗi. So với chọn ngẫu nhiên theo ảnh, C cao hơn 20,51 điểm phần trăm. So với tỷ lệ vật thể phải rà, chênh lệch chỉ còn 3,07 điểm.**

Hàng đợi có 92.113 GT trên 2.653 ảnh, trung bình 34,72 GT/ảnh. Nhánh tự chấp nhận có 65.990 GT trên 3.847 ảnh, trung bình 17,15 GT/ảnh. Khối lượng giảm 41,74% theo GT. Số lỗi trên mỗi GT được rà cao gấp 1,053 lần trung bình toàn tập.

### Nếu mỗi phương pháp được mở cùng số ảnh

| Tỷ lệ lỗi vào hàng đợi | 1.950 ảnh · 30% | 2.600 ảnh · 40% | 3.250 ảnh · 50% |
| --- | --- | --- | --- |
| Chọn ngẫu nhiên, theo kỳ vọng | 30,00% | 40,00% | 50,00% |
| Confidence thô | 46,49% | 58,35% | 69,03% |
| Đếm box từ confidence 0,10 | 47,70% | 60,02% | 70,63% |
| Điểm C học trên CALIB | 48,20% | 60,44% | 70,95% |
| Biết trước số GT | 49,47% | 61,53% | 72,14% |
| Biết trước số lỗi | 53,82% | 65,63% | 75,51% |

Ở 2.600 ảnh, C đưa 42.648 lỗi vào hàng đợi, nhiều hơn đếm box 300 lỗi và hơn confidence thô 1.475 lỗi. Áp ngưỡng vận hành sẽ chọn thêm 53 ảnh chứa 625 lỗi. Vì vậy O2 tăng từ 60,44% ở mức cố định lên 61,33% ở ngưỡng vận hành.

| Tỷ lệ ảnh | C trừ confidence thô · CI 95% | C trừ đếm box · CI 95% |
| --- | --- | --- |
| 30% | +1,71 [1,25 đến 2,13] | +0,50 [0,13 đến 0,73] |
| 40% | +2,09 [1,63 đến 2,49] | +0,43 [0,15 đến 0,71] |
| 50% | +1,93 [1,48 đến 2,35] | +0,32 [−0,01 đến 0,61] |

Đơn vị là điểm phần trăm. Nhóm lấy mẫu lại theo cặp ở cấp ảnh 2.000 lần với seed 42 và tính chênh lệch trước khi làm tròn. Ở mức 50%, khoảng tin cậy so với đếm box chứa 0 nên chưa thể kết luận C tốt hơn.

### Nếu giới hạn ở 50% tổng số vật thể

C chọn 2.203 ảnh với 79.031 GT và 37.512 lỗi. Xếp theo mật độ lỗi chọn 3.096 ảnh với 79.042 GT và 41.056 lỗi. Chỉ thêm 11 GT nhưng phải mở thêm 893 ảnh để đưa thêm 3.544 lỗi vào hàng đợi. Nhóm giữ C cho bài toán giới hạn lượt mở ảnh.

Số GT chỉ dùng để so sánh sau khi chấm. Mô hình mật độ là phương án đối chiếu. Trên PILOT-KITTI ở 40% ảnh, C đạt 65,84%, thấp hơn 67,76% của confidence thô trên năm lớp chung.

## Trần kiểm soát và chi phí kiểm tra

**Nhóm chốt trần C1 ở 44,4 lỗi/100 GT và giữ ngưỡng C bằng 11,59535. C1 kiểm soát nguy cơ chất lượng suy giảm. Mục tiêu O4 vẫn là tối đa 3 lỗi/100 GT tự chấp nhận.**

Trước khi kiểm, CALIB có 43.075 lỗi trên 96.973 GT, tương đương 44,4196 lỗi/100 GT. Nhóm làm tròn xuống để trần không vượt mức ban đầu. Lấy ngẫu nhiên 192 trong 3.847 ảnh tự chấp nhận cho 1.334 lỗi trên 3.280 GT, tức 40,67 lỗi/100 GT. Khoảng tin cậy 95% từ 38,19 đến 43,15 bao gồm kết quả chấm cả nhánh là 41,35.

| Điều kiện kiểm mẫu | Quyết định nội bộ |
| --- | --- |
| Cận trên ≤ 44,4 | Giữ ngưỡng như trên PILOT. |
| Cận dưới ≤ 44,4 < cận trên | Kiểm thêm ảnh chưa chọn và tính lại trên mẫu gộp. |
| Cận dưới > 44,4 | Hạ ngưỡng C 15% rồi lấy mẫu mới. |

Kiểm lại 10.000 lượt lấy mẫu cho thấy nếu siết ngay khi cận trên vượt trần thì 35,46% số lượt sẽ siết nhầm ở mức lỗi hiện tại. Quy tắc mới chuyển các lượt này sang kiểm thêm. Tệp PILOT gốc vẫn để trống trần.

### Khoảng cách đến O4

Có 27.285 lỗi ngoài hàng đợi. Chia cho 65.990 GT tự chấp nhận được 41,35 lỗi/100 GT. Nếu sửa hết lỗi trong hàng đợi rồi chia số lỗi còn lại cho cả 158.103 GT, kết quả là 17,26 lỗi/100 GT. Để đưa chỉ số toàn tập xuống 3, C cần kiểm 79,54% ảnh. Ngay cả khi biết trước số lỗi cũng cần kiểm 75,51% ảnh.

Sau kiểm mẫu, nhóm cần mở 2.845/6.500 ảnh, còn dư 80 ảnh trước khi O1 xuống dưới 55%. Nếu hạ ngưỡng một bước, số ảnh trong hàng đợi tăng 750 nhưng O4 chỉ giảm 1,14 lỗi/100 GT. Do 81,95% vật thể bị bỏ sót có diện tích dưới 1.024 px², nhóm ưu tiên thử phát hiện vật thể nhỏ ở vòng sau.

### Thời gian và chất lượng nhãn trên cùng 150 ảnh

| Lượt thao tác | Số ảnh | Giờ công | Giây/ảnh | Giây/GT |
| --- | --- | --- | --- | --- |
| Gán từ đầu | 150 | 10,44 | 250,45 | 8,85 |
| Rà nhãn gợi ý | 150 | 3,67 | 88,19 | 3,12 |
| Kiểm mẫu riêng | 147 | 1,96 | 48,00 | 2,84 |

Trên 4.244 GT, rà nhãn giảm 64,79% thời gian và 78,19% số thao tác. Số lỗi giảm từ 2.189 xuống 2.055. Bỏ ba cặp ảnh có tệp gán nhãn trống, lợi thế của lượt rà còn 74 lỗi trên 4.152 GT. Mức giảm thời gian tính trên toàn lô, với 49 ảnh giữ nguyên người làm và 101 ảnh đổi người.

Dự toán gồm 2.653 ảnh rà và 192 ảnh kiểm mẫu. Tính theo ảnh cần 67,55 giờ công. Tính phần rà theo số GT cần tổng cộng 82,32 giờ. Lô CVAT có 72 ảnh trong hàng đợi và các dự đoán khác bản lưu session 4. Kết quả thời gian chỉ áp dụng trực tiếp cho lô đo.

Đối chiếu báo cáo Stage 5 trang 2–10, quyết định D26–D28 và tệp M29_C1_Stage5.json trong docs.

[Báo cáo Stage 5](M29_Bao_cao_Stage5_Nhom57_CVAT.pdf) · [Decision log](decision_log.md) · [Kết quả kiểm C1](M29_C1_Stage5.json)
