# Nhật ký quyết định Stage 5

Nhóm 57   •   M29   •   WBS 1.3.1 và 1.3.2   •   Người giữ bản ghi là Chi   •   Cập nhật ngày 13/12/2026

**Giữ ngưỡng C ở 11,59535 trên BDD100K. O1, O2, SC và O3 đạt mục tiêu trên PILOT-BDD. O4 chưa đạt. Trần kiểm soát C1 là 44,4 lỗi/100 GT tự chấp nhận.**

Ngày 13/12/2026, nhóm cập nhật số đo CVAT trong D26–D28. D26 thay D25. Mức giảm thời gian trên 150 ảnh là 64,79%. Bản ghi D01–D16 và nội dung D25 ban đầu nằm trong lịch sử của decision_log.md.

[Memo bản 5](memo_muc_tieu.md) · [Báo cáo Stage 5](M29_Bao_cao_Stage5_Nhom57_CVAT.pdf) · [Bản in D17–D28](M29_Decision_log_Stage5_CVAT.pdf)

## Sổ quyết định hiện hành

| Mã | Ngày ghi nhận | Phạm vi | Quyết định | Căn cứ | Thay cho hoặc liên quan |
| --- | --- | --- | --- | --- | --- |
| D17 | 13/12/2026 | Nhóm 57 | YOLO11l Stage 5 session 4 toàn ảnh | Cùng SHA-256 của trọng số | D08, D15 |
| D18 | 13/12/2026 | Nhóm 57 | Học hệ số trên CALIB và giữ τ = 11,59535 | CALIB chọn đúng 40% ảnh | D09, D11, D12, D16 |
| D19 | 13/12/2026 | Nhóm 57 | Giữ O1 và O2 ≥ 55%, báo thêm theo GT | PILOT-BDD, trang 2 | D04, D13, D14 |
| D20 | 13/12/2026 | Nhóm 57 | So SC theo ba ngân sách ảnh | So sánh theo cặp, trang 3 | D16 |
| D21 | 13/12/2026 | Nhóm 57 | O3 đạt trên BDD, tách KITTI | ECE, trang 10 | D09, D14 |
| D22 | 13/12/2026 | Nhóm 57 | O4 chưa đạt mức 3 lỗi/100 GT tự chấp nhận | 41,35 lỗi/100 GT, trang 5 | D14 |
| D23 | 13/12/2026 | Nội bộ | Chốt trần 44,4 và quy tắc ba trường hợp | CALIB trước review, trang 6 | D14 |
| D24 | 13/12/2026 | Nội bộ | Giữ ngưỡng C | Cận trên 43,15, trang 6 | Áp dụng D23 |
| D25 | 13/12/2026 | Nhóm 57 | Dùng lô CVAT làm lại để dự toán thời gian rà nhãn | Hai lượt trên 150 ảnh, trang 7 | D15 |
| D26 | 13/12/2026 | Nhóm 57 | Dùng job 58–60 và 32–34 trên cùng 150 ảnh | 250,45 và 88,19 giây/ảnh, giảm 64,79% | Thay D25 |
| D27 | 13/12/2026 | Nhóm 57 | Đối chiếu 150 cặp, kiểm thêm 147 cặp có nhãn gán | Ít hơn 134 và 74 lỗi, trang 8 | D26 |
| D28 | 13/12/2026 | Nhóm 57 | Dự toán theo ảnh và GT | 67,55 và 82,32 giờ công, trang 7 | D26 |

## Căn cứ và cách áp dụng

### D17 · Chọn bộ kết quả Stage 5 session 4

Dùng YOLO11l ở 1.280 px, FP32, dự đoán toàn ảnh. Ba tệp CALIB, EVAL và PILOT có cùng mã SHA-256 của trọng số, bắt đầu bằng f219d5a25b9a. Giữ cách ghép 1–1 theo confidence giảm dần của D10. Mỗi lỗi sai lớp, lệch vị trí, box thừa hoặc bỏ sót tính một đơn vị.

Thay D08 và cập nhật D15 cho lần báo cáo này. Nguồn là trường prediction_provenance trong ba tệp kết quả. Chưa có kết quả Hybrid SAHI trong bộ này.

### D18 · Khóa tham số học trên CALIB

Chọn Platt với T = 0,527667 và b = 1,373039. Học điểm C bằng bình phương tối thiểu không âm để dự báo tổng số lỗi mỗi ảnh. Chọn ngưỡng 11,595349164753 trên CALIB để đưa 1.600/4.000 ảnh đi kiểm. Áp nguyên ngưỡng cho EVAL và PILOT.

Thay D09, D11 và D12, cụ thể hóa D16. Mã chính sách là expected_error_nonnegative_ls_calib_v1. Công thức và hệ số nằm ở trang 4 của báo cáo và trường risk_model trong kết quả CALIB.

### D19 · Giữ đơn vị kiểm là ảnh, báo thêm theo vật thể

Dùng PILOT-BDD để kết luận và EVAL-BDD để đối chiếu. Ở ngưỡng đã khóa, C chọn 2.653/6.500 ảnh chứa 92.113/158.103 GT và 43.273/70.558 lỗi. O1 đạt 59,18%, O2 đạt 61,33%. Mục tiêu của mỗi chỉ số vẫn là ít nhất 55%. Khối lượng giảm 41,74% nếu tính theo GT.

Giữ vai trò các tập theo D04 và D13. Cập nhật số liệu D14 bằng memo bản 5. Báo cáo trang 2 giải thích vì sao tỷ lệ lỗi vào hàng đợi khác tỷ lệ lỗi được sửa.

### D20 · Đánh giá SC ở cùng số ảnh

So với confidence thô, C tăng lần lượt 1,71, 2,09 và 1,93 điểm phần trăm ở 30%, 40% và 50% ảnh. Khi mỗi cách chọn đúng 2.600 ảnh, C đạt 60,44%, hơn đếm box 300 lỗi. Độ bao phủ 61,33% ở D19 ứng với 53 ảnh bổ sung. Ở mức 50%, lợi thế so với đếm box chưa rõ.

Bổ sung D16. Báo cáo trang 3 và memo bản 5 ghi khoảng tin cậy 95% từ 2.000 lượt lấy mẫu lại theo cặp. Dùng tên đầy đủ của từng cách xếp để tránh nhầm ký hiệu A/B giữa Charter và mã nguồn.

## Phạm vi áp dụng và kiểm soát chất lượng

### D21 · Giới hạn kết luận O3 trong BDD100K

Trên PILOT-BDD, ECE giảm từ 0,2137 xuống 0,0044, dưới mốc 0,05. Trên PILOT-KITTI, ECE tăng từ 0,2002 lên 0,3536. Giữ KITTI làm đối chiếu trên năm lớp chung. Cần hiệu chỉnh và kiểm chứng riêng trước khi áp dụng cho KITTI.

Cập nhật D09 và D14 theo báo cáo trang 10. ECE dùng 10 khoảng xác suất bằng nhau, chỉ xét box có confidence từ 0,25.

### D22 · Giữ mục tiêu O4 và ghi nhận chưa đạt

Giữ mức tối đa 3 lỗi/100 GT trong nhánh tự chấp nhận. Có 27.285 lỗi trên 65.990 GT, tức 41,35 lỗi/100 GT. Mức 17,26 lỗi/100 GT dùng mẫu số toàn tập và giả định sửa hết lỗi trong hàng đợi. Nhóm báo riêng hai chỉ số.

Thay đề xuất O4 tại D14. Báo cáo trang 5 trình bày đường cong lỗi còn lại và giới hạn khi biết trước số lỗi.

### D23 · Chốt trần C1 và quy tắc lấy thêm mẫu

Lấy 43.075 lỗi trên 96.973 GT của CALIB trước review, nhân 100 và làm tròn xuống một chữ số thập phân để được 44,4. Trần này được chốt nội bộ khi lập báo cáo, sau lần chạy gốc. Giá trị approved_ceiling_errors_per_100_gt trong ZIP PILOT gốc vẫn là null.

| So sánh khoảng tin cậy 95% | Quyết định cho đợt kiểm |
| --- | --- |
| Cận trên ≤ 44,4 | Giữ ngưỡng C. |
| Cận dưới ≤ 44,4 < cận trên | Lấy thêm ảnh chưa kiểm và tính lại trên mẫu gộp. |
| Cận dưới > 44,4 | Nhân ngưỡng với 0,85 rồi kiểm mẫu mới. |

Thay đề xuất C1 ở D14. Báo cáo trang 6 và M29_C1_Stage5.json ghi quyết định nội bộ. Không có xác nhận phê duyệt từ mentor trong tệp kết quả.

### D24 · Giữ ngưỡng sau khi kiểm lại PILOT

Mẫu 192/3.847 ảnh có 1.334 lỗi trên 3.280 GT, tương đương 40,67 lỗi/100 GT. Khoảng 95% từ 38,19 đến 43,15 nằm dưới trần. Sau kiểm mẫu, O1 còn 56,23%. Nếu hạ ngưỡng 15%, hàng đợi tăng 750 ảnh và O1 chỉ còn 47,65% trước kiểm mẫu.

Áp dụng D23. Kiểm lại bằng scripts/m29_c1_stage5.py trên dữ liệu đã lưu. Nhóm chưa thay ngưỡng vận hành hay ghi đè kết quả Kaggle.

### D25 · Lượt đo trước và quyết định thay thế

D25 dùng kết quả gán nhãn lượt đầu. Sau khi đối chiếu các tệp CVAT cập nhật, nhóm dùng D26 cho toàn bộ số đo trong báo cáo và memo bản 5. Bản ghi gốc của D25 nằm trong lịch sử quyết định.

## Cập nhật số đo CVAT và dự toán

**D26 thay D25. Nhóm chọn lượt gán từ đầu ở các job 58–60 và lượt rà nhãn ở các job 32–34. Trên cùng 150 ảnh, thời gian giảm 64,79%. Số liệu này dùng cho báo cáo trang 7–8 và memo bản 5.**

### D26 · Chọn bộ nhật ký hiện hành

Nhóm dùng ba tệp ZIP mới trong thư mục cvat_đo. Mỗi dòng thời gian phải khớp mã job và người thực hiện trong review-log.csv. Nhóm cộng số giây từ tệp timing của người được giao rồi chia cho số ảnh hoàn tất.

| Tệp nguồn | Job CVAT | Ảnh | Tổng giây | Giây/ảnh |
| --- | --- | --- | --- | --- |
| pilot_label.zip | 58–60 | 150 | 37.567,645 | 250,45 |
| pilot_review.zip | 32–34 | 150 | 13.229,156 | 88,19 |
| spot_review.zip | 50–52 | 147 | 7.056,234 | 48,00 |

Chênh lệch là 24.338,489 giây trên 150 ảnh. Ba thành viên cùng xử lý 50 ảnh mỗi lượt. Có 49 ảnh giữ nguyên người làm và 101 ảnh đổi người. Số thao tác giảm từ 3.086 xuống 673, tương đương 78,19%.

### D27 · Đối chiếu nhãn theo cặp và kiểm tra tệp trống

Tính trên toàn bộ 150 cặp ảnh có 4.244 GT. Nhãn gán từ đầu có 2.189 lỗi, nhãn sau rà có 2.055 lỗi. Giữ các ảnh CVAT ghi hoàn tất trong phép tính chính. So sánh thêm 147 cặp sau khi loại ba ảnh có tệp gán nhãn trống. Chênh lệch giảm từ 134 xuống 74 lỗi.

| Ảnh có tệp nhãn trống ở job 60 | GT | Lỗi gán | Lỗi rà |
| --- | --- | --- | --- |
| 00500_5d3e49b0-f3aa2c83.jpg | 31 | 31 | 5 |
| 00393_35a5b99f-70a4e580.jpg | 41 | 41 | 17 |
| 00474_0a4773b8-1f7d3939.jpg | 20 | 20 | 10 |

Ba tệp nhãn YOLO trống khớp với danh sách nhãn rỗng trong review-results.json. Lô kiểm mẫu riêng cũng có 147 ảnh hoàn tất, thuộc các job 50–52.

### D28 · Dự toán nhân công theo ảnh và theo vật thể

Dự toán 67,55 giờ gồm 64,99 giờ rà 2.653 ảnh và 2,56 giờ kiểm 192 ảnh. Nếu tính theo 92.113 GT cần rà rồi cộng thời gian kiểm mẫu, dự toán là 82,32 giờ. Nhóm dùng cả hai cách vì hàng đợi có 34,72 GT/ảnh so với 28,29 GT/ảnh trong lô đo.

Theo nhóm, lần dự đoán này dùng Stage 5 trên máy khác. Chỉ 72/150 ảnh thuộc hàng đợi hiện hành. Các bộ dự đoán khác bản lưu session 4. D26–D28 giới hạn kết luận về thời gian và chất lượng nhãn trong lô đo.

## Nguồn để tái lập

| Tập | Tệp trong `results/` | Nội dung cần đối chiếu |
| --- | --- | --- |
| CALIB | `stage5_session4_calib_results.zip` | `calibration_summary_platt.json` → `locked_operating_point`, `risk_model`, `baseline_no_review` |
| EVAL | `stage5_session4_eval_gt_goc_results.zip` | `eval_final_report.json` → `locked_operating_point_domains.bdd100k` |
| PILOT | `stage5_session4_pilot_gt_goc_results.zip` | `pilot_final_report.json` → `domains.bdd100k`, `risk_benchmark.bdd100k`, `ece_on_pilot` |

- Trọng số có SHA-256 `f219d5a25b9ab694b66f893eb336556d65370d9d54a853b9eac3418dd0641231`. Ba tập dùng chung mã chính sách `expected_error_nonnegative_ls_calib_v1`.
- Kiểm C1 dùng seed 42. [Mã kiểm tra](../scripts/m29_c1_stage5.py) tạo [bản ghi C1](M29_C1_Stage5.json) từ dữ liệu lưu. Trên 10.000 lần lấy mẫu, quy tắc cũ kích hoạt siết nhầm 35,46% ở mức hiện tại. Quy tắc D23 chuyển các trường hợp này sang lấy thêm mẫu.
- Nhật ký thao tác nằm trong `cvat_đo/pilot_label.zip`, `cvat_đo/pilot_review.zip` và `cvat_đo/spot_review.zip`. Các tiền tố SHA-256 lần lượt là c59c70125ac4, b0fc136112bd và bd7a8c08ea32. Mỗi ZIP chứa tệp timing, review-log.csv, review-results.json và reviewed-dataset.zip.
- Hybrid SAHI là hướng thử tiếp theo. Kết quả hiện tại chỉ dùng dự đoán toàn ảnh. Theo RULE-04 và RULE-06, thay đổi chính sách ở vòng sau cần có phiên bản và bản ghi mới trước EVAL. Chọn tham số trên CALIB, giữ riêng dữ liệu đánh giá.

## Việc cần xác nhận ngoài phạm vi báo cáo

Mục tiêu và quy tắc trong memo bản 5 là căn cứ viết báo cáo. Chưa có bản xác nhận của mentor về WBS 1.1.4 hoặc giao thức PILOT trong các tệp đã đối chiếu. Cần lưu minh chứng nếu có phê duyệt. Khi bàn giao, bổ sung mã commit và phiên bản dữ liệu Kaggle nếu có. Không gán mã commit cũ cho lần chạy này.

## Lịch sử D01–D16

Bảng giữ nguyên các dòng gốc. Các thông số và đề xuất cũ chỉ dùng để truy vết. D17–D28 ở đầu tài liệu xác định cấu hình và kết luận hiện hành.

| # | Ngày | Quyết định | Người quyết | Lý do / bằng chứng | Phiên bản liên quan | Thay cho |
| --- | --- | --- | --- | --- | --- | --- |
| D01 | 29/11/2026 | Nhận đề rút gọn của mentor "Confidence-Based Human Review and Annotation cost estimation" (M29 + M48), thay đề gộp nhóm nộp | Mentor (Sponsor) | Mentor gửi lại bản rút gọn; nhóm dùng bản này | BRD v1.1 | — |
| D02 | 29/11/2026 | Bỏ K5 (chất lượng nhãn cuối, biên δ); chất lượng chứng minh qua K3/O4 dưới trần chốt trước | Mentor | Kiểm định δ cần cỡ mẫu lớn (BRD B-changelog) | BRD v1.1 | — |
| D03 | 03/12/2026 | Chia 22k ảnh theo ảnh, seed 42: Train 2k BDD (180 seed + 1.620 pool + 200 val), CALIB 4k BDD, EVAL 8k, PILOT 8k (mỗi tập 6,5k BDD + 1,5k KITTI); KITTI không dùng để train | Khang | `scripts/prepare_datasets_22k.py`; kiểm tra 0 ảnh trùng 06/12 | seed 42 | — |
| D04 | 06/12/2026 | Dữ liệu đánh giá luôn tách 3 tập calib / eval / pilot, mỗi tập chỉ một vai trò | Khang, Chi | Chống rò rỉ đáp án (RULE-04) | — | — |
| D05 | 06/12/2026 | Chọn YOLOv11l làm pre-label model (bỏ YOLOv12l 1280px khỏi phạm vi) | Khang | Cùng 640px, AL vòng 3: YOLOv11l mAP50-95 0,277 vs YOLOv12l 0,272 | — | — |
| D06 | 06/12/2026 | Đặt tên phiên bản policy theo người: `review_policy_<Tên>_ver<N>`; Khang commit bản sơ bộ `review_policy_Khang_ver0`, cả nhóm sửa trên bản này, gộp và đóng băng ở 4.2.1 | Khang, Chi | Nhiều người sửa song song vẫn truy vết được | `review_policy_Khang_ver0` | — |
| D07 | 06/12/2026 | Charter v2.0 và Plan v2.1 làm baseline sprint 06–13/12 | Chi, Khang | Chờ mentor phê duyệt (Charter mục 6) | Charter v2.0 | Charter v1.1 |
| D08 | 07/12/2026 | Model pre-label chốt: YOLOv11l Stage 3 Box Refine, 1280 px (đóng mục M1) | Khang | `README.md`: mAP50-95 0,2981 (TTA) | YOLOv11l Stage 3 1280 | — |
| D09 | 07/12/2026 | Hiệu chỉnh confidence bằng Platt 2 tham số thay cho temperature scaling, fit trên CALIB: T\* = 0,6650, b\* = 0,8718 | Khang, Chi | `results/calib/calibration_summary_platt.json`; ECE PILOT-BDD 0,1612 → 0,0029 | commit `1366018` | Charter (temperature scaling) |
| D10 | 07/12/2026 | Ghép dự đoán với GT 1–1 tham lam theo confidence giảm dần, dùng chung cho calib/eval/pilot; lỗi gồm 4 loại (sai lớp, lệch box IoU 0,10–0,50, box thừa, vật thể sót) | Khang, Chi | Audit 07/12 (`audit_khang_0712_v2`) | commit `1366018` | — |
| D11 | 07/12/2026 | Điểm rủi ro C dùng công thức SUM: Σ(1 − p_cal) + 0,35·n_low + 0,30·n_tiny + 0,50·n_overlap + 0,40·n_rare (bỏ biến thể chia theo mật độ) | Khang | `results/calib/review_policy_config.json` | commit `1366018` | — |
| D12 | 07/12/2026 | Khóa τ\* = 9,7721 (review 40% ảnh CALIB), áp nguyên cho EVAL và PILOT, không chọn lại | Khang, Chi | `results/calib/calib_cutoffs_final.json` | commit `1366018` | — |
| D13 | 07/12/2026 | Số chính thức lấy từ PILOT-BDD; EVAL chỉ để đối chiếu vì đã dùng để chọn công thức SUM (D11) | Chi, Khang | RULE-04; audit 07/12 | memo mục tiêu bản 3 | — |
| D14 | 07/12/2026 | Memo mục tiêu bản 3 gửi mentor: đề xuất O1 ≥ 55%, O2 ≥ 55%, SC (C ≥ confidence thô ở 30/40/50%), O3 (ECE sau < trước); O4/C1 chờ mentor chọn nghĩa của 3%, nhóm đề xuất cách (a) trần 49,93 lỗi/100 GT | Chi | `Memo đề xuất mục tiêu`; PILOT-BDD: O1 58,88%, O2 60,09%, O4 46,91, spot-check 46,58 [43,83; 49,33] | memo bản 3 | Memo bản 2 |
| D15 | 10/12/2026 | Dùng YOLO11l Stage 5 epoch 11 cho quy trình làm lại. Lưu bản cũ và số đo CVAT Stage 3 làm đối chứng | Khang | CALIB có 4.000 ảnh với đúng checkpoint Stage 5 epoch 11 | Stage 5 epoch 11 | D08, D09, D12 cho bản làm lại |
| D16 | 10/12/2026 | Fit điểm C theo số lỗi và mô hình đối chiếu theo mật độ lỗi trên CALIB. EVAL/PILOT so ở ngân sách theo ảnh và vật thể, PILOT-BDD báo CI chênh lệch | Khang | Góp ý mentor và kết quả CALIB epoch 11 | expected_error_nonnegative_ls_calib_v1 | D11 cho bản làm lại |

## Trường cần lưu cho mỗi lần chạy

Giữ quy ước WBS 1.3.1 về thông tin truy vết. Ghi `model_version`, `policy_version`, `dataset_version`, `split`, `domain`, `seed`, `T_star`, `b_star`, `tau_star`, `run_id` và `commit`. Bổ sung SHA-256 của trọng số và nhãn khi có. Dùng mã thực tế từ tệp kết quả cho các trường đã xác minh.


## Bản ghi gốc D25 đã được D26 thay thế

Dùng lô CVAT làm lại để dự toán thời gian rà nhãn

Nhóm làm lại lô đo sau khi mất dữ liệu CVAT cũ. Theo nhóm, dự đoán được tạo bằng Stage 5 trên máy khác. Trên cùng 150 ảnh, rà nhãn do mô hình gợi ý mất 88,19 giây/ảnh so với 213,65 giây/ảnh khi gán nhãn. Thời gian giảm 58,72% và số thao tác giảm 78,70%.

Cập nhật D15 theo báo cáo trang 7. Mức giảm áp dụng cho lô đo, có 104 ảnh đổi người thực hiện. Dự toán 67,55 giờ công cho 2.653 ảnh và 192 ảnh kiểm mẫu dùng để lập kế hoạch.
