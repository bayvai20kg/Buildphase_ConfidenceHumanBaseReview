# Tin nhắn giao việc: audit GT PILOT (dán vào nhóm)


Làm audit GT cho PILOT theo hướng "máy khoanh vùng, người chốt". Script đã viết và test xong, nằm trong repo: code ở `scripts/gt_audit/`, tài liệu ở `docs/gt_audit/` (đọc `docs/gt_audit/README.md`). Máy đã lọc sẵn: top 10% ảnh nghi vấn PILOT + ảnh đối chứng trộn ngẫu nhiên = **715 ảnh, 1.459 box cần bấm quyết định**, chia làm 3 task. Mô phỏng cho thấy kể cả GT sai nhiều thì O1, O2 gần như không đổi, nên việc này để **đo và báo cáo cho chắc**, không phải để chữa số.

## Lịch và hạn

| # | Việc | Ai | Công | Hạn |
| --- | --- | --- | --- | --- |
| 1 | Đọc và chốt `docs/gt_audit/correction_rules_v1.md` | Chi + Khang | 30 phút | **Thứ 3 08/12, 12:00** |
| 2 | Chạy `export_cvat build` + `stage` (chép ảnh BDD), tạo 6 task CVAT, giao việc | Phú | 1,5–2 giờ | **Thứ 3 08/12, 20:00** |
| 3 | Chấm Task A (task_01_A, task_02_A, task_03_A) | Dũng | 4–4,5 giờ | **Thứ 5 10/12, 12:00** |
| 4 | Chấm Task B (task_01_B, task_02_B, task_03_B) | Giáp | 4–4,5 giờ | **Thứ 5 10/12, 12:00** |

| 5 | Gộp A và B, đo đồng thuận, tạo task phân xử | Phú | 1 giờ | **Thứ 5 10/12, 18:00** |
| 6 | Phân xử các box A và B bất đồng | Khang | 1–1,5 giờ | **Thứ 6 11/12, 12:00** |
| 7 | Chạy lệnh áp quyết định + chạy lại metric, gửi báo cáo | Phú | 30 phút | **Thứ 6 11/12, 18:00** |

Cách ước: khoảng 5 giây cho mỗi box đỏ, cộng 5–10 giây liếc toàn ảnh, nên mỗi task 250 ảnh mất khoảng 1–1,5 giờ. Nếu kappa ở bước 5 < 0,6 thì phải họp thống nhất và chấm lại phần bất đồng, mất thêm khoảng nửa ngày, ăn vào ngày dự phòng 12/12.

## Task A và Task B là gì

Task A và Task B là **cùng một bộ ảnh, cùng box, cùng câu hỏi**, giao cho 2 người chấm **độc lập** để đo độ đồng thuận. A và B không chia nhau ảnh: mỗi người chấm đủ 715 ảnh.

| Task CVAT | Ảnh (theo tên file) | Số ảnh | Số box đỏ cần quyết định | Người chấm | Gợi ý làm |
| --- | --- | ---: | ---: | --- | --- |
| task_01_A / task_01_B | 00001 → 00250 | 250 | 498 | Dũng / Giáp | Thứ 4 09/12, sáng |
| task_02_A / task_02_B | 00251 → 00500 | 250 | 514 | Dũng / Giáp | Thứ 4 09/12, chiều |
| task_03_A / task_03_B | 00501 → 00715 | 215 | 447 | Dũng / Giáp | Thứ 5 10/12, sáng |

**Trong mỗi task, người chấm làm gì:**
1. Mở job, bật **Attribute annotation mode**, lọc `label == "MODEL"`. Box xanh lá = GT gốc, box đỏ = model.
2. Với từng box đỏ, chọn `quyet_dinh`:
   - `gt_dung`: GT đúng, model sai hoặc thừa.
   - `model_dung`: model đúng cả lớp lẫn vị trí, GT sai lớp, lệch hoặc thiếu.
   - `ca_hai_sai`: có vật thể nhưng cả hai sai, **bắt buộc vẽ box `SUA`** đúng và chọn `lop`.
   - `khong_ro`: không chắc chắn. Phân vân thì chọn cái này.
3. Liếc toàn ảnh 5–10 giây. Chỉ sửa lỗi GT **rõ ràng**: tick `xoa_box` nếu box GT không có vật thể, vẽ `SUA` nếu thiếu nhãn, gắn tag `LOI_KHAC`.
4. `Ctrl + S`, sang ảnh sau. Không bỏ trống box đỏ nào (để `chua_cham` thì bị đẩy sang phân xử).
5. **Không trao đổi với người kia trong lúc chấm.** Không mở `manifest.csv`.
6. Bấm giờ từng task vào `docs/gt_audit/review_timesheet_template.csv` (giờ bắt đầu, kết thúc, số ảnh xong).
7. Xong task: Export "CVAT for images 1.1", không kèm ảnh, đổi tên thành `A_task_0X.xml` (Dũng) hoặc `B_task_0X.xml` (Giáp), gửi Phú.

Quy tắc đầy đủ: `docs/gt_audit/correction_rules_v1.md`. Lệnh cho Phú: `docs/gt_audit/README.md` mục 2 và 3.

**Nhắc:** không sửa GT gốc, không động vào CALIB, báo cáo luôn 2 cột GT gốc và GT sửa. Số chính thức vẫn là GT gốc. EVAL làm sau 13/12 nếu cần, cùng quy tắc.


## Bổ sung: log thời gian đo trên CVAT (thư mục `cvat_đo/`)

Nguồn: 3 file export trong `cvat_đo/` (commit 1369811, 14/12): `pilot_label.zip` (file `timing-manual.csv`), `pilot_review.zip` và `spot_review.zip` (file `timing-review.csv`), đối chiếu với `review-log.csv` trong từng file. Thời gian là `working_seconds` do CVAT analytics ghi cho người được giao job, đồng bộ lúc 11/12 22:35–22:37 UTC.

### 1. Labeling thủ công (pilot_label): vẽ box từ đầu, 150 ảnh PILOT

| Người | Subset | CVAT task/job | Ảnh xong | Thời gian | Giây/ảnh | Box thêm / sửa / xoá |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| Dũng (dung123) | 1 | task 48 / job 58 | 50/50 | 200,7 phút | 240,8 | 1.037 / 10 / 0 |
| Giáp (giappd) | 2 | task 49 / job 59 | 50/50 | 187,6 phút | 225,1 | 970 / 15 / 1 |
| Phú (phukhuu39) | 3 | task 50 / job 60 | 50/50 | 237,8 phút | 285,4 | 1.053 / 0 / 0 |
| **Tổng** | | | **150** | **10,44 giờ** | **250,5** | 3.060 / 25 / 1 |

### 2. Review có model gợi ý (pilot_review): cùng 150 ảnh PILOT ở trên

| Người | Subset | CVAT task/job | Ảnh xong | Thời gian | Giây/ảnh | Box thêm / sửa / xoá |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| Dũng (dung123) | 1 | task 22 / job 32 | 50/50 | 70,7 phút | 84,8 | 23 / 121 / 148 |
| Giáp (giappd) | 2 | task 23 / job 33 | 50/50 | 53,9 phút | 64,6 | 14 / 57 / 59 |
| Phú (phukhuu39) | 3 | task 24 / job 34 | 50/50 | 96,0 phút | 115,2 | 29 / 113 / 109 |
| **Tổng** | | | **150** | **3,67 giờ** | **88,2** | 66 / 291 / 316 |

### 3. Spot-check (spot_review): 147 ảnh khác, toàn bộ route `gt_check`

| Người | Subset | CVAT task/job | Ảnh xong | Thời gian | Giây/ảnh | Box thêm / sửa / xoá |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| Dũng (dung123) | 1 | task 40 / job 50 | 49/49 | 24,2 phút | 29,6 | 10 / 50 / 47 |
| Giáp (giappd) | 2 | task 41 / job 51 | 49/49 | 41,6 phút | 50,9 | 27 / 60 / 60 |
| Phú (phukhuu39) | 3 | task 42 / job 52 | 49/49 | 51,8 phút | 63,5 | 51 / 96 / 46 |
| **Tổng** | | | **147** | **1,96 giờ** | **48,0** | 88 / 206 / 153 |

### 4. So sánh nhanh

| Cách làm | Giây/ảnh | So với labeling thủ công |
| --- | ---: | --- |
| Labeling thủ công | 250,5 | mốc 100% |
| Review có model gợi ý | 88,2 | nhanh hơn khoảng 2,8 lần, tiết kiệm khoảng 65% thời gian |
| Spot-check | 48,0 | nhanh hơn khoảng 5,2 lần |

Trên cùng 150 ảnh PILOT, labeling thủ công mất 10,44 giờ công, review mất 3,67 giờ công. Labeling thủ công trung bình vẽ khoảng 20 box mỗi ảnh. Ở bước review, người chấm chủ yếu sửa và xoá box của model (291 sửa, 316 xoá), ít khi phải vẽ thêm (66 box).

Ghi chú khi đọc số: trong `review-log.csv` có thêm dòng của tài khoản vugiakhang trên một số job (ví dụ job 32, 33, 34, 51, 52) với khoảng 670–1.261 box thêm trong vài giây đến vài phút. Đây nhiều khả năng là thao tác nạp sẵn box (import) khi tạo job, không phải thời gian chấm, nên không tính vào bảng trên. Spot-check dùng bộ ảnh khác PILOT nên chỉ so sánh tốc độ, không so sánh trên cùng ảnh. Đây là số đo pilot với 3 người, mỗi người 1 subset khác nhau, nên chênh lệch giữa người có thể do độ khó subset.
