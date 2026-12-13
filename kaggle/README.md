# M29 trên Kaggle

1. Đăng nhập bằng tài khoản được cấp quyền và mở [M29 Group 57 – Stage 5 Session 4](https://www.kaggle.com/datasets/khangvu0510/m29-group-57-stage-5-session-4). Dataset riêng tư này chứa trọng số YOLO11l và 20.000 ảnh kèm nhãn.
2. Nhập [M29_Run_All.ipynb](M29_Run_All.ipynb) vào Kaggle. Chọn **Add Input** để gắn dataset của nhóm. Chọn GPU, bật Internet nếu cần cài Ultralytics 8.4.210 rồi chạy **Run All**.
3. Kiểm tra bước đầu hiển thị CALIB 4.000, EVAL 8.000 và PILOT 8.000 ảnh. Notebook tự dùng kết quả CALIB cho hai tập còn lại.
4. Lưu kết quả và tải ba tệp ZIP từ thư mục /kaggle/working.

| Gói kết quả | Thư mục giải nén trong dự án |
| --- | --- |
| stage5_session4_calib_results.zip | results/calib |
| stage5_session4_eval_gt_goc_results.zip | results/eval |
| stage5_session4_pilot_gt_goc_results.zip | results/pilot |

Cấu hình dùng YOLO11l Stage 5 session 4 ở 1.280 px, FP32, batch 4. Khi cần chạy tách từng bước, dùng ba notebook trong thư mục này.

## So sánh Hybrid SAHI với YOLO toàn ảnh

Dùng [M29_Hybrid_SAHI_Run_All.ipynb](M29_Hybrid_SAHI_Run_All.ipynb) với cùng dataset của nhóm. Chạy một notebook này là đủ để có cả hai kết quả. Bật GPU và Internet để cài SAHI 0.14.2 và Ultralytics 8.4.210 nếu thiếu.

1. CALIB gồm 4.000 ảnh. Chọn ngưỡng riêng cho các box bổ sung, hiệu chỉnh Platt và tính điểm C riêng cho mỗi phương án.
2. EVAL và PILOT mỗi tập 8.000 ảnh. Giữ nguyên các tham số đã chọn. BDD100K và KITTI có kết quả riêng.
3. Tải `/kaggle/working/M29_Hybrid_Results.zip`. Hai thư mục `full` và `hybrid` chứa các báo cáo tương ứng. Không trộn các tệp hiệu chỉnh và dự đoán giữa hai thư mục.

Mở `comparison.csv` và xem hai dòng PILOT BDD100K trước. Cột `fn_saved` dương là giảm số vật thể bỏ sót, `fp_added` dương là tăng box thừa, `delta_errors` âm là giảm tổng bốn loại lỗi. So sánh thêm `O2_at_40pct` ở cùng số ảnh kiểm và `O4` ở ngưỡng đã khóa. Xem `calib_thresholds.csv` và `selection.json` để biết cách chọn ngưỡng. Thời gian đo không tính đọc ảnh, hiệu chỉnh và xuất báo cáo.

Các phần dự đoán được lưu mỗi 100 ảnh ở `/kaggle/working/M29_parts`. Có thể chạy lại trong cùng phiên nếu các tệp này vẫn còn.


## Chạy từng tập

Nhãn lấy từ phiên bản Git `91175807`. Ba tệp JSON khớp mã SHA-256 trong notebook tương ứng. Mô hình dùng chung là `stage5-session.4.zip`.

| Thứ tự | Notebook | Dữ liệu đầu vào ngoài mô hình | Kết quả |
| --- | --- | --- | --- |
| 1 | calib.ipynb | stage5_session4_calib_gt_goc.zip | stage5_session4_calib_results.zip |
| 2 | eval.ipynb | stage5_session4_eval_gt_goc.zip và kết quả bước 1 | stage5_session4_eval_gt_goc_results.zip |
| 2 | pilot.ipynb | stage5_session4_pilot_gt_goc.zip và kết quả bước 1 | stage5_session4_pilot_gt_goc_results.zip |

Hai notebook ở bước 2 có thể chạy song song sau khi hoàn tất CALIB. Đặt ba ZIP kết quả vào `results/`. Demo và script C1 đọc trực tiếp các tệp này. Khi dùng công cụ audit GT, giải nén từng tệp vào thư mục tương ứng trong bảng trên.
