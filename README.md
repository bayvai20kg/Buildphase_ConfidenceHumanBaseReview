# M29 · Confidence-Based Human Review

Nhóm 57 dùng YOLO11l Stage 5 session 4 để tạo nhãn gợi ý và xếp thứ tự ảnh cần kiểm tra trên BDD100K. Trên PILOT-BDD, nhóm chọn 2.653 trong 6.500 ảnh, đưa 61,33% số lỗi vào hàng đợi. Nhánh tự chấp nhận còn 41,35 lỗi/100 GT, cao hơn mục tiêu 3 lỗi/100 GT.

| Tài liệu | Nội dung |
| --- | --- |
| [Báo cáo PDF](docs/M29_Bao_cao_Stage5_Nhom57_CVAT.pdf) · [Word](docs/M29_Bao_cao_Stage5_Nhom57.docx) | Kết quả CALIB, EVAL, PILOT và đo thời gian CVAT |
| [Memo bản 5](docs/M29_Memo_muc_tieu_v5_CVAT.pdf) · [Markdown](docs/memo_muc_tieu.md) | Mục tiêu, tiêu chí đánh giá và giới hạn áp dụng |
| [Decision log](docs/M29_Decision_log_Stage5_CVAT.pdf) · [Lịch sử đầy đủ](docs/decision_log.md) | Cấu hình đã chốt và căn cứ ra quyết định |
| [Quy trình](workflow/work_flow.md) · [Hướng dẫn review](workflow/review_guideline.md) | Ghép nhãn, kiểm mẫu và xử lý các cờ trên ảnh |

## Chạy demo trên Windows

Mở PowerShell tại thư mục gốc của dự án với Python 3.11 trở lên.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\review_demo\run.ps1
```

Mở địa chỉ do chương trình in ra, mặc định là [127.0.0.1:8765](http://127.0.0.1:8765/). Lần đầu chạy cần Internet để cài thư viện. Demo đọc ZIP CALIB trực tiếp và có sẵn 20 ảnh mẫu. Khi có ảnh trong `dataset/pilot/images/`, demo tạo thêm lô PILOT tối đa 48 ảnh ở lần khởi tạo. Xem [hướng dẫn Review Studio](review_demo/README.md) để kết nối CVAT hoặc dùng Linux và macOS.

## Tái lập kết quả

1. Xem [cấu trúc dữ liệu và giấy phép](dataset/README.md). Dự án lưu ba tệp nhãn tham chiếu trong `dataset/` và trọng số tại `models/weights/best.pt`. Ảnh đầu vào và phiên làm việc CVAT được lưu tại máy người dùng.
2. Chạy [notebook toàn quy trình](kaggle/M29_Run_All.ipynb) hoặc lần lượt chạy CALIB rồi EVAL và PILOT theo [hướng dẫn Kaggle](kaggle/README.md). Dùng [notebook Hybrid SAHI](kaggle/M29_Hybrid_SAHI_Run_All.ipynb) cho thí nghiệm bổ sung.
3. Đặt ba tệp ZIP đầu ra trong [results](results/). Bộ kết quả đi kèm dùng YOLO toàn ảnh. Ngưỡng C bằng 11,59535 là phân vị 60% trên 4.000 ảnh CALIB.
4. Đối chiếu [thời gian CVAT theo job](results/cvat_timing.csv) với trang 7–8 của báo cáo. Trên 150 ảnh, thời gian giảm từ 250,45 xuống 88,19 giây/ảnh, tương đương 64,79%. Lô đo này có 72 ảnh thuộc hàng đợi hiện tại.

Với Python 3.11 và NumPy, chạy các lệnh sau từ thư mục gốc để kiểm tra mã nhúng trong notebook, tái lập [quyết định C1](docs/M29_C1_Stage5.json) và chạy bộ kiểm thử.

```bash
python -m scripts.sync_review_notebooks --check
python scripts/m29_c1_stage5.py
python -m unittest discover -s tests -v
```
