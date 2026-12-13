# M29 · Ưu tiên ảnh cần rà soát bằng độ tin cậy của mô hình

**Nhóm 57 · Build Phase · YOLO11l Stage 5, session 4**

[Báo cáo PDF](docs/M29_Bao_cao_Stage5_Nhom57_CVAT.pdf) · [Slide PowerPoint](docs/M29_Slide_Stage5_Nhom57.pptx) · [Bản Word](docs/M29_Bao_cao_Stage5_Nhom57.docx) · [Memo mục tiêu](docs/M29_Memo_muc_tieu_v5_CVAT.pdf) · [Decision log](docs/M29_Decision_log_Stage5_CVAT.pdf) · [Worklog](WORKLOG.md) · [Dataset Kaggle](https://www.kaggle.com/datasets/khangvu0510/m29-group-57-stage-5-session-4)

Nếu chỉ có thời gian mở khoảng 40% số ảnh, nhóm nên kiểm tra những ảnh nào trước? M29 dùng dự đoán của YOLO11l để ước tính số lỗi trên từng ảnh. Ảnh có điểm rủi ro C cao được đưa vào hàng đợi để người duyệt kiểm tra.

Trên **PILOT-BDD**, nhóm mở 2.653/6.500 ảnh (40,82%) và đưa 43.273/70.558 lỗi (61,33%) vào hàng đợi. Sau khi kiểm mẫu thêm 192 ảnh, số ảnh cần mở giảm **56,23%** so với rà toàn bộ. Phần tự chấp nhận còn **41,35 lỗi/100 GT**, cao hơn mục tiêu 3. Nhóm dùng điểm C để ưu tiên công việc và tiếp tục kiểm soát chất lượng nhãn.

## Workflow của nhóm

```mermaid
flowchart TD
    A["Ảnh và trọng số YOLO11l Stage 5"] --> B["Dự đoán box, lớp và confidence trên từng ảnh"]
    B --> C["CALIB · Học điểm C và khóa ngưỡng trên BDD100K"]
    C --> D["EVAL · Đánh giá trên BDD100K và KITTI"]
    C --> E["PILOT-BDD · Chấm điểm 6.500 ảnh"]
    E --> F["C ≥ 11,59535 · Đưa 2.653 ảnh vào hàng đợi"]
    E --> G["C < 11,59535 · Tự chấp nhận 3.847 ảnh"]
    G --> H["C1 · Kiểm mẫu 192 ảnh để quyết định giữ hay siết ngưỡng"]
    D --> J["Báo cáo, memo và decision log"]
    F --> J
    H --> J
    K["CVAT · Gán từ đầu và rà nhãn gợi ý trên cùng 150 ảnh"] --> J
```

| Bước | Nhóm thực hiện | Đầu ra để đối chiếu |
| --- | --- | --- |
| **1. Chuẩn bị dữ liệu và nhãn gợi ý** | Gắn dataset Kaggle của nhóm. Dùng YOLO11l Stage 5 session 4 ở 1.280 px, FP32, dự đoán trên toàn ảnh. Lưu các box có confidence từ 0,10 để tính đặc trưng rủi ro. | Ảnh, nhãn tham chiếu (GT) và dự đoán theo từng tập. [Cấu trúc dữ liệu](dataset/README.md) · [Notebook chạy toàn bộ](kaggle/M29_Run_All.ipynb) |
| **2. Học và khóa chính sách trên CALIB** | Trên 4.000 ảnh BDD100K, ghép các box có confidence từ 0,25 với GT theo quy tắc 1–1. Hiệu chỉnh confidence bằng Platt. Dùng số lỗi sai lớp, lệch vị trí, thừa và bỏ sót để học điểm C dự báo tổng lỗi trên mỗi ảnh. Chọn phân vị 60% của C để đưa 1.600 ảnh vào hàng đợi. | Hệ số và ngưỡng trong `calibration_summary_platt.json` của [ZIP CALIB](results/stage5_session4_calib_results.zip). |
| **3. Đánh giá trên EVAL** | Áp dụng chính sách đã khóa. Trên BDD100K, đo số ảnh phải mở, tỷ lệ lỗi trong hàng đợi và lỗi còn lại ở nhánh tự chấp nhận. So các cách xếp hạng khi được mở cùng số ảnh. Trên KITTI, đánh giá khả năng chuyển miền với năm lớp chung. | `eval_final_report.json` trong [ZIP EVAL](results/stage5_session4_eval_gt_goc_results.zip). |
| **4. Lập hàng đợi PILOT và kiểm mẫu** | Trên BDD100K, dùng ngưỡng trong sơ đồ. Trên KITTI, lấy 600/1.500 ảnh có C cao nhất. Khi rà một ảnh, người duyệt đọc cờ rủi ro, xóa box thừa, sửa lớp và vị trí, thêm vật thể bị sót rồi kiểm lại toàn ảnh. Với nhánh tự chấp nhận BDD, dùng mẫu 192 ảnh để đối chiếu với trần C1. | `review_queue_pilot.json` trong [ZIP PILOT](results/stage5_session4_pilot_gt_goc_results.zip) · [Hướng dẫn rà ảnh](workflow/review_guideline.md) · [Quyết định C1](docs/M29_C1_Stage5.json) |
| **5. Đo trên CVAT và chốt báo cáo** | Bấm giờ hai lượt trên cùng 150 ảnh, một lượt gán từ đầu và một lượt rà nhãn Stage 5. Ghi thêm lô kiểm mẫu CVAT hoàn thành 147 ảnh. Tổng hợp số giây và thao tác theo job, đối chiếu nhãn sau mỗi lượt với cùng GT. | [Số đo của chín job](results/cvat_timing.csv) · [Phân công và worklog](WORKLOG.md) · [Quyết định D26–D28](docs/decision_log.md) |

## Thành viên và công việc

| Thành viên | Mã học viên | Phụ trách |
| --- | --- | --- |
| Vũ Gia Khang | 2A202604069 | Mã nguồn, notebook, demo, kết quả và tài liệu dự án cùng Khánh Chi |
| Trần Khánh Chi | 2A202603338 | Mã nguồn, notebook, demo, kết quả và tài liệu dự án cùng Gia Khang |
| Khưu Minh Phú | 2A202603337 | Rà soát GT của bộ dữ liệu và trực tiếp thực hiện phần chính của đợt đo CVAT cùng Tuấn Dũng |
| Trần Tuấn Dũng | 2A202603345 | Rà soát GT của bộ dữ liệu và trực tiếp thực hiện phần chính của đợt đo CVAT cùng Minh Phú |
| Phan Đình Giáp | 2A202603252 | Tham gia thu thập số liệu trên CVAT |

Xem [nhật ký công việc](WORKLOG.md) để đối chiếu từng mốc với tài liệu, kết quả và các job CVAT.

## Kết quả chính

Bảng dưới đối chiếu ba tập BDD100K tại cùng ngưỡng đã khóa trên CALIB.

| Chỉ số trên BDD100K | CALIB | EVAL | PILOT |
| --- | ---: | ---: | ---: |
| Ảnh vào hàng đợi / tổng ảnh | 1.600 / 4.000 | 2.699 / 6.500 | 2.653 / 6.500 |
| O1 · Giảm số ảnh cần mở trước kiểm mẫu | 60,00% | 58,48% | 59,18% |
| O2 · Tỷ lệ lỗi nằm trong hàng đợi | 60,62% | 62,08% | 61,33% |
| O3 · ECE trước → sau hiệu chỉnh | 0,2142 → 0,0069 | 0,2136 → 0,0053 | 0,2137 → 0,0044 |
| O4 · Lỗi/100 GT tự chấp nhận | 41,29 | 40,83 | 41,35 |

**So sánh cùng số ảnh.** Nếu mỗi phương pháp chỉ được chọn 2.600 ảnh PILOT-BDD, điểm C đưa 60,44% lỗi vào hàng đợi. Đếm số box đạt 60,02% và dùng confidence thô đạt 58,35%. Với cùng công sức tính theo số ảnh, C đưa thêm lần lượt 300 và 1.475 lỗi vào diện kiểm tra. O2 đo số lỗi có cơ hội được rà, còn số lỗi thực sự được sửa cần đo riêng.

**Kiểm mẫu C1.** Trong 192 ảnh lấy từ nhánh tự chấp nhận, nhóm ghi nhận 1.334 lỗi trên 3.280 GT. Cận trên của khoảng tin cậy 95% là 43,15 lỗi/100 GT, thấp hơn trần nội bộ 44,4. Nhóm giữ ngưỡng C theo [quy tắc C1](docs/M29_C1_Stage5.json). Mục tiêu chất lượng O4 vẫn chưa đạt.

**Đo trên CVAT.** Trên cùng 150 ảnh, gán nhãn từ đầu mất 250,45 giây/ảnh và rà nhãn gợi ý mất 88,19 giây/ảnh, giảm **64,79%**. Chỉ 72 ảnh thuộc hàng đợi hiện tại và 101 ảnh đổi người thao tác giữa hai lượt. Tỷ lệ này mô tả lô đã đo. Xem [số liệu theo job](results/cvat_timing.csv) và [báo cáo trang 7–8](docs/M29_Bao_cao_Stage5_Nhom57_CVAT.pdf#page=7).

## Dữ liệu và cách chạy lại trên Kaggle

**[M29 Group 57 – Stage 5 Session 4 trên Kaggle](https://www.kaggle.com/datasets/khangvu0510/m29-group-57-stage-5-session-4)** là bộ dữ liệu riêng tư. Cần đăng nhập bằng tài khoản được cấp quyền. Gói dùng để chạy lại phần đánh giá gồm 20.000 ảnh, ba tệp nhãn JSON và trọng số `weights/best.pt`. Tập huấn luyện và tập validation được quản lý riêng.

| Tập | BDD100K | KITTI | Tổng ảnh | Kết quả tải về |
| --- | ---: | ---: | ---: | --- |
| CALIB | 4.000 | 0 | 4.000 | [Hiệu chỉnh và ngưỡng](results/stage5_session4_calib_results.zip) |
| EVAL | 6.500 | 1.500 | 8.000 | [Đánh giá](results/stage5_session4_eval_gt_goc_results.zip) |
| PILOT | 6.500 | 1.500 | 8.000 | [Hàng đợi và kiểm mẫu](results/stage5_session4_pilot_gt_goc_results.zip) |

1. Nhập [M29_Run_All.ipynb](kaggle/M29_Run_All.ipynb) vào Kaggle, chọn **Add Input** và gắn dataset ở trên.
2. Bật GPU, cho phép Internet nếu cần cài thư viện và chọn **Run All**. Kiểm tra số ảnh đầu vào theo bảng.
3. Tải ba ZIP đầu ra về `results/`. Demo và chương trình kiểm tra C1 đọc trực tiếp các ZIP này.
4. Đối chiếu kết quả BDD100K và KITTI riêng. Trên PILOT-KITTI, ECE tăng từ 0,2002 lên 0,3536 nên kết luận về hiệu chỉnh chỉ áp dụng cho BDD100K.

Báo cáo dùng dự đoán YOLO trên toàn ảnh. [Hybrid SAHI](kaggle/M29_Hybrid_SAHI_Run_All.ipynb) là thí nghiệm bổ sung. Xem [hướng dẫn Kaggle](kaggle/README.md) và [nguồn, giấy phép dữ liệu](dataset/README.md).

## Chạy Review Studio

Từ thư mục gốc, dùng PowerShell trên Windows với Python 3.11 trở lên. Lần chạy đầu cần Internet để cài thư viện.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\review_demo\run.ps1
```

Mở [127.0.0.1:8765](http://127.0.0.1:8765/) hoặc địa chỉ chương trình in ra. Demo có 20 ảnh minh họa tạo bằng mã. Để dùng lô PILOT tối đa 48 ảnh, đặt ảnh vào `dataset/pilot/images/` trước lần khởi tạo đầu tiên. [Hướng dẫn Review Studio](review_demo/README.md) có thêm cách kết nối CVAT và chạy trên Linux, macOS.

## Kiểm tra và tra cứu

Dùng Python 3.11 và NumPy để kiểm tra mã nhúng trong notebook, tính lại C1 và chạy các bài kiểm thử.

```bash
python -m scripts.sync_review_notebooks --check
python scripts/m29_c1_stage5.py
python -m unittest discover -s tests -v
```

| Nội dung | Vị trí |
| --- | --- |
| Phạm vi, mục tiêu và quyết định | [Đề bài](docs/topic/) · [Memo bản 5](docs/memo_muc_tieu.md) · [D17–D28](docs/decision_log.md) |
| Quy trình và kiểm tra nhãn | [Quy trình](workflow/work_flow.md) · [Hướng dẫn review](workflow/review_guideline.md) · [Quy tắc rà GT](docs/gt_audit/correction_rules_v1.md) |
| Mã nguồn và kết quả | [Mã nguồn](scripts/) · [Kiểm thử](tests/) · [Trọng số](models/weights/best.pt) · [Kết quả](results/) |
