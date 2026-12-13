# Nhật ký công việc · M29

**Nhóm 57 · Build Phase · Cập nhật ngày 13/12/2026**

[Tổng quan](README.md) · [Báo cáo Stage 5](docs/M29_Bao_cao_Stage5_Nhom57_CVAT.pdf) · [Nhật ký quyết định](docs/decision_log.md)

## Phân công

| Thành viên | Mã học viên | Phần việc |
| --- | --- | --- |
| Vũ Gia Khang | 2A202604069 | Cùng Trần Khánh Chi phụ trách mã nguồn, notebook, demo, tổng hợp kết quả và tài liệu trong kho dự án. |
| Trần Khánh Chi | 2A202603338 | Cùng Vũ Gia Khang phụ trách các phần việc trong kho dự án và giữ nhật ký quyết định của nhóm. |
| Khưu Minh Phú | 2A202603337 | Rà soát nhãn tham chiếu (GT) của bộ dữ liệu và tham gia chính vào việc thu thập số liệu trên CVAT. |
| Trần Tuấn Dũng | 2A202603345 | Rà soát nhãn tham chiếu (GT) của bộ dữ liệu và tham gia chính vào việc thu thập số liệu trên CVAT. |
| Phan Đình Giáp | 2A202603252 | Tham gia thu thập số liệu trên CVAT. |

## Các mốc thực hiện

Ngày trong bảng là ngày ghi nhận thay đổi trong Git và nhật ký quyết định. Các mốc về CVAT ghi thời điểm tổng hợp số liệu của nhóm.

| Tháng 12/2026 | Công việc | Kết quả và tài liệu đối chiếu |
| --- | --- | --- |
| 03/12 | Khởi tạo quy trình phát hiện vật thể trên BDD100K và KITTI. | [Phạm vi đề tài](docs/topic/) và [cấu trúc dữ liệu](dataset/README.md) |
| 06–07/12 | Xây dựng ba bước CALIB, EVAL và PILOT. Thống nhất cách ghép một dự đoán với một GT, hiệu chỉnh confidence bằng Platt và so sánh các cách xếp hạng ảnh. | [Quy trình đánh giá](workflow/work_flow.md) và [mã tính điểm](scripts/review_policy.py) |
| 08/12 | Xây dựng quy trình rà GT trên EVAL và PILOT. Quy định cách xử lý khi hai người đánh giá khác nhau. | [Quy tắc rà GT](docs/gt_audit/correction_rules_v1.md) và [hướng dẫn review](workflow/review_guideline.md) |
| 08–09/12 | Hoàn thiện Review Studio, bổ sung quy trình giao lô trên CVAT và ghi thời gian thao tác. | [Hướng dẫn demo](review_demo/README.md) |
| 10/12 | Rà lại cách đo các mục tiêu và mốc đánh giá sai số hiệu chỉnh ECE. | [Memo ngày 10/12](docs/history/memo_2026-12-10.md) |
| 13/12 | Đối chiếu nhãn, trọng số và dự đoán Stage 5 session 4 trên 20.000 ảnh. Giữ ngưỡng 11,59535 cho EVAL và PILOT. | [Kết quả ba tập](results/), [kiểm tra C1](docs/M29_C1_Stage5.json) và [quyết định D17–D24](docs/decision_log.md) |
| 13/12 | Tổng hợp chín job CVAT, đối chiếu thời gian và lỗi trên cùng lô ảnh. Cập nhật báo cáo, memo và quyết định D26–D28. | [Thời gian theo job](results/cvat_timing.csv), [memo bản 5](docs/memo_muc_tieu.md) và [báo cáo, trang 7–8](docs/M29_Bao_cao_Stage5_Nhom57_CVAT.pdf#page=7) |

## Đối chiếu công việc trên CVAT

| Lượt thao tác | Job | Ảnh hoàn thành | Giờ công | Giây/ảnh |
| --- | --- | ---: | ---: | ---: |
| Gán nhãn từ đầu | 58, 59, 60 | 150 | 10,44 | 250,45 |
| Rà nhãn gợi ý | 32, 33, 34 | 150 | 3,67 | 88,19 |
| Kiểm mẫu riêng | 50, 51, 52 | 147 | 1,96 | 48,00 |

Hai lượt đầu dùng cùng 150 ảnh. Nhóm tiết kiệm **6,76 giờ công** trên lô này, tính từ chênh lệch tổng số giây trước khi làm tròn. Mỗi dòng là tổng của ba job. [Tệp CSV](results/cvat_timing.csv) ghi thời gian và số lần thêm, sửa, xóa box theo job.

Lô kiểm mẫu CVAT gồm 147 ảnh. Quyết định C1 dùng một mẫu riêng gồm 192 ảnh từ 3.847 ảnh tự chấp nhận trên PILOT-BDD.
