# M29 Review Studio

Mini web điều phối confidence-based human review. Bản ZIP chạy bằng Python 3.11+ trên máy điều phối. Lô mẫu có sẵn 20 ảnh đường phố được tạo bằng code, GT và prelabel giả lập, gồm 8 ảnh có GT và 12 ảnh chưa có GT. Lần chạy đầu cần Internet để cài thư viện Python.

## 1. Chạy trên máy khác

Giải nén toàn bộ ZIP, mở terminal trong thư mục chứa `review_demo`, rồi chạy một trong hai lệnh:

**Windows**

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\review_demo\run.ps1
```

**Ubuntu / macOS**

```bash
bash review_demo/run.sh
```

Mở `http://127.0.0.1:8765/` trong trình duyệt. Giữ terminal mở trong lúc dùng. Chế độ chạy thử dùng SQLite và một bộ ảnh nhỏ, không cần Docker, CVAT, token hay checkpoint YOLO.

### Kịch bản trình diễn

1. Chọn lô **DEMO · 20 ảnh mẫu**. Bên cạnh hàng đợi có các nhánh **Cần review**, **Đối chiếu GT**, **Lấy mẫu không GT** và **Tự chấp nhận**. Đổi tỷ lệ 10%, 15% hoặc 20%, rồi bấm **Tạo lô mẫu mới** để thử lại.
2. Bấm **Chia thử cho 3 người**. Hệ thống chia các ảnh cần review cho An, Bình và Chi. Tab **Thống kê** hiện số ảnh của từng người. Đây là giao việc mô phỏng ngay trong mini web.
3. Chọn một ảnh trong bảng tiến độ. Thử chuyển lớp, vẽ hoặc xóa box, rồi **Lưu kết quả**. Mini web điền sẵn tên người được giao. Thời gian và số thao tác cập nhật sau khi lưu. Có thể review thêm ảnh của các thành viên khác.
4. Vào **Thống kê**, tải **Xuất CSV**, **Ảnh và nhãn đã duyệt** hoặc **ZIP fine-tune mẫu**. Gói mẫu có nhãn YOLO và metadata đánh dấu dữ liệu tổng hợp. Ảnh `minh-hoa-01.png` cố ý trùng ảnh của tập giữ riêng giả lập để trình diễn bộ lọc trùng.

## 2. Giao job thật trên CVAT Online

Nút **Mở CVAT Online** mở [app.cvat.ai](https://app.cvat.ai/), trang đăng nhập và giao việc của CVAT. Đường dẫn chỉ mở trang. Để mini web tạo task, gán người và kéo nhãn tự động, cần API token và Organization của bạn.

1. Tạo hoặc chọn Organization trên CVAT Online và thêm ba tài khoản làm review. Tài khoản điều phối cần quyền tạo task và gán job. Kiểm tra giới hạn cộng tác theo [gói CVAT Online](https://docs.cvat.ai/docs/account_management/subscription-management/).
2. Tạo [Personal Access Token](https://docs.cvat.ai/docs/api_sdk/access_tokens/) có quyền ghi trong tài khoản điều phối. Token nhập ẩn tại terminal, chỉ giữ trong phiên chạy.
3. Dừng mini web bằng Ctrl+C, sau đó khởi động lại theo chế độ Online:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\review_demo\run.ps1 -Cvat Online
```

```bash
bash review_demo/run.sh online
```

4. Điền slug Organization, ba username cách nhau bằng dấu phẩy và token. Mở lại mini web, bấm **Kiểm tra kết nối**. Để thử với ảnh tổng hợp, bấm **Tạo lô mẫu mới**. Để chạy dữ liệu riêng, chọn **Nạp dữ liệu**.
5. Bấm **Giao job thật trên CVAT** và xác nhận số ảnh cùng nơi nhận. Demo gửi ảnh trong hàng đợi và prelabel, không gửi GT gốc. Một ảnh tương ứng một job, tối đa ba task cho một lô. Người chấm dùng link job trong dashboard hoặc mở mục Jobs trên CVAT, lưu nhãn, rồi đặt trạng thái **Completed**.
6. Mini web tự đồng bộ khoảng 30 giây một vòng hoặc chọn **Đồng bộ CVAT**. Số giây hoạt động và box thêm, sửa, xóa lấy từ sự kiện CVAT. Chúng phụ thuộc vào quyền xuất sự kiện và [Analytics của CVAT](https://docs.cvat.ai/docs/qa-analytics/analytics/). Thiếu Analytics hoặc quyền xuất vẫn có thể theo dõi trạng thái job và nhận nhãn đã hoàn tất.

Với CVAT tự host, dùng `-Cvat Custom` hoặc `bash review_demo/run.sh custom` để nhập URL máy chủ. Cả nhóm cần truy cập cùng máy chủ. Nếu bạn dùng Ubuntu WSL với Traefik định tuyến theo `Host: localhost`, dùng `http://localhost:8080` trên máy điều phối.

## 3. Dữ liệu thực và chống leakage

- Nạp JPEG/PNG với [manifest mẫu](web/manifest-example.json). `gt: []` là GT xác nhận ảnh không có box. Dùng `gt: null` hoặc bỏ trường nếu chưa có GT. Ảnh có GT dùng ngưỡng rủi ro và độ lệch prelabel/GT. Trong nhóm ảnh chưa có GT, lấy mẫu ngẫu nhiên 10–20% và làm tròn lên.
- ZIP chạy sẵn với prelabel có trong manifest. Nếu muốn sinh prelabel cho ảnh mới, cài `ultralytics` trong môi trường Python của demo và trỏ `M29_MODEL_WEIGHTS` tới checkpoint YOLO Stage 3 của dự án.
- Gói **Ảnh và nhãn đã duyệt** giữ ảnh, nhãn YOLO đã review và bản JSON prelabel/GT gốc. **Ứng viên fine-tune** cho dữ liệu thật chỉ nhận lô Production và cần thư mục dataset của repo với đầy đủ calib, eval, pilot và validation. Có thể trỏ tới thư mục đó bằng `M29_DATASET_DIR`. Demo từ chối xuất ứng viên nếu thiếu bộ ảnh đối chiếu. Gói fine-tune mẫu dùng bộ ảnh đối chiếu tổng hợp có sẵn.
- ZIP không chứa token, lịch sử review, ảnh dự án, database hay trọng số. Dữ liệu review mới được lưu trong `review_demo/.local/`.
