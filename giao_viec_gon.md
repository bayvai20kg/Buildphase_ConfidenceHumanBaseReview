📌 **Audit GT PILOT: máy khoanh vùng, người chốt**

Máy đã lọc sẵn 715 ảnh PILOT (1.459 box) cần người xác nhận GT đúng hay sai. Mục đích là đo và báo cáo, không phải chữa số.

**Phân công và hạn**
- **Chi + Khang**: chốt quy tắc sửa GT (`correction_rules_v1.md`). Hạn **T3 08/12, 12:00**
- **Phú**: tạo 6 task CVAT, chép ảnh BDD, giao task. Hạn **T3 08/12, 20:00**
- **Dũng (Task A)** và **Giáp (Task B)**: mỗi người chấm đủ 3 task, khoảng 4 giờ. Hạn **T5 10/12, 12:00**
  - task_01: ảnh 00001–00250 (sáng T4)
  - task_02: ảnh 00251–00500 (chiều T4)
  - task_03: ảnh 00501–00715 (sáng T5)
- **Phú**: gộp kết quả A và B, tạo task phân xử. Hạn **T5 10/12, 18:00**
- **Khang**: phân xử các box A và B chấm khác nhau. Hạn **T6 11/12, 12:00**
- **Phú**: chạy lệnh ra báo cáo, gửi nhóm. Hạn **T6 11/12, 18:00**
- T7 12/12: dự phòng

**Task A và B:** cùng ảnh, cùng câu hỏi. Hai người chấm **độc lập, không trao đổi** để đo độ đồng thuận.

**Cách chấm:** bật Attribute annotation mode, lọc box đỏ `MODEL`, mỗi box chọn 1:
`gt_dung` · `model_dung` · `ca_hai_sai` (vẽ thêm box `SUA`) · `khong_ro` (không chắc thì chọn cái này)
Liếc toàn ảnh 5–10 giây, chỉ sửa lỗi GT rõ ràng. Bấm giờ từng task. Xong thì export "CVAT for images 1.1" gửi Phú.

Hướng dẫn chi tiết: `docs/gt_audit/README.md` và `correction_rules_v1.md`.
