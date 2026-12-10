# Audit code Khang, ngày 07/12/2026

Repo `bayvai20kg/Buildphase_ConfidenceHumanBaseReview`, nhánh `main`, HEAD `58eef5f`.
8 commit trong ngày 07/12 (giờ VN): `83fd93b`, `ff44d2a`, `d078c23`, `13ccad6`, `3695d9a`, `6c0fd7b`, `a5ea045`, `58eef5f`. Audit trạng thái cuối (`58eef5f`) của `kaggle/3_calib`, `4_eval`, `5_pilot.ipynb`, `scripts/build_pilot_estimator.py`, `results/*`, README.

Cách kiểm: viết lại độc lập hàm chấm lỗi + điểm rủi ro, chạy trên `results/{calib,eval,pilot}/*_cache.json` có sẵn trong repo (script: `verify_khang_0712.py` cùng thư mục).

## Đánh giá tổng thể

**Dùng được, số không bịa, nhưng có 3 lỗi phương pháp cần sửa trước khi đưa số vào memo/báo cáo cuối.**

Điểm tốt đã xác minh:
- Mọi số trong `eval_final_report.json` và `pilot_final_report.json` tính lại khớp đến 2 chữ số thập phân. Không có hàm hay thư viện bịa; notebook chạy được từ cache.
- Không có data leakage: 0 ảnh trùng giữa calib/eval/pilot, 0 ảnh trùng với 2.000 ảnh BDD dùng để train.
- Platt khóa từ CALIB, không fit lại trên EVAL/PILOT. PILOT-BDD dùng đúng τ* = 9,4553 khóa từ CALIB.

## Lỗi theo mức nghiêm trọng

### Cao

1. **EVAL không dùng ngưỡng τ\* khóa từ CALIB.** `4_eval.ipynb` cell 4 (vòng `for pct in (30,40,50)`) lấy top-k ảnh trên chính EVAL, nên "workload giảm 60%" đúng theo cách tính, không phải kết quả đo. Config `default_operating_point_final.eval_bdd_exact_40pct` ghi WR 60% là sai bản chất. Áp τ\* = 9,4553 thật lên EVAL-BDD thì: review 41,68%, **WR 58,32%, error recall 60,22%**. README dòng 102–103 đang ghép WR đo ở τ\* (58,32%) với recall đo ở top-k (58,38%).
2. **Lợi thế của C gần như toàn bộ đến từ mật độ box, không từ 5 cờ.** Một baseline ngây thơ "xếp ảnh theo số box dự đoán (conf ≥ 0,10)" đạt 58,16% @40% EVAL-BDD, C đạt 58,38% (chỉ hơn 0,22 điểm). PILOT: 58,36% vs 58,76%. Tương quan hạng giữa điểm C và số box = 0,89. Trần lý thuyết (biết trước GT) @40% = 64,5%. SC (C ≥ B) đạt về hình thức (+1,24 điểm) nhưng nên báo kèm baseline đếm box. Trọng số 0,35/0,30/0,50/0,40, ngưỡng 225 px²/IoU 0,55/0,70 và điểm 2,0 cho ảnh không có box đều hard-code, repo không có code fit hay căn cứ.
3. **Spot-check Wald CI sai đơn vị mẫu.** `5_pilot.ipynb` cell 3: lấy mẫu theo ảnh nhưng tính CI với n = số vật thể, coi các vật thể độc lập. Mô phỏng 300 lần: CI "95%" chỉ chứa giá trị thật **80–81%** số lần. Nửa độ rộng đúng (ước lượng tỷ số theo cụm ảnh) ≈ 2,3–2,6 điểm %, không phải 1,7. Thêm: tử số có cả FP nên "tỷ lệ lỗi" không phải tỷ lệ nhị thức (KITTI lên 95%). Vòng siết τ\* × 0,85 chỉ ghi trong config, code không cài.
4. **File memo của Chi bị ghi đè.** Commit `58eef5f` thay toàn bộ nội dung `Memo đề xuất mục tiêu` bằng code notebook 3_calib. Bản cũ khôi phục được từ commit `c02d6e8`.
5. **Chọn công thức policy trên EVAL (RULE-04).** `83fd93b` đổi sang v1 (α = 0,60), `58eef5f` quay lại v0 SUM sau khi so trên EVAL, trước khi mentor chốt mục tiêu. EVAL không còn là tập sạch, nên số chính thức nên lấy từ PILOT. Code và report của v1 đã bị xóa nên số ablation trong LaTeX (58,31% vs 56,90%) không kiểm chứng được, và 58,31 lệch với 58,38 hiện tại.

### Trung bình

6. Nhãn TP không nhất quán: fit Platt + ECE dùng `any()` (không khớp 1-1, box trùng cũng thành TP), còn chấm lỗi dùng khớp 1-1 (`3_calib` cell 3, `4_eval` cell 4 `compute_domain_ece`). ECE 0,0055 trên CALIB là in-sample (fit và đo cùng dữ liệu), số O3 hợp lệ là EVAL 0,0046.
7. Policy A tên "raw conf" là sum(1 − conf), không phải "review 100%" như Charter. Tên A/B/C vẫn lệch Charter.
8. Config và `workflow/review_guideline.md` (dòng 50–52, 87) vẫn lệch: 225 vs 400 px², IoU 0,55 vs 0,70, ≥ 8 vs ≥ 3 ứng viên, τ × 0,85 vs + 0,05, ngưỡng 3%.
9. Cờ `low_confidence` (p_cal < 0,55) bật ở gần như mọi ảnh trong hàng đợi, nên không giúp reviewer. Các cờ chỉ là nhãn hiển thị; cờ FN ≥ 8 không vào điểm.
10. KITTI trên PILOT lấy top-40% ngay trên PILOT, không có ngưỡng khóa (đã ghi là phần bổ sung, chấp nhận được).
11. Estimator (`scripts/build_pilot_estimator.py`): bấm giờ trên 100 ảnh rủi ro cao nhất nên thời gian review/ảnh bị lệch cao; hard-code manual 90 s và n_prod 8.000; time saving bỏ qua thời gian spot-check; MAPE là in-sample; script im lặng khi gom được 0 ảnh. Script chạy được (đã thử với dữ liệu giả).

### Thấp

12. Không có test tự động. Hàm chấm lỗi và điểm rủi ro chép lại ở 3 notebook (hiện giống nhau, dễ lệch về sau).
13. Config làm tròn cũ: ECE 0,0055 vs 0,0056, cutoff 10,9778 vs 10,9777.

## Đề xuất sửa (giao Khang/Phú)

1. Trong `4_eval`, thêm bảng "tại τ\* khóa" (WR, recall, auto-error) bên cạnh bảng top-k; sửa config và README dòng 102–103.
2. Thêm baseline "đếm box" và "random" vào bảng SC và hình `eval_fair_comparison.png`.
3. Đổi CI spot-check sang ước lượng tỷ số theo cụm ảnh (hoặc bootstrap theo ảnh); tách FP khỏi tỷ lệ theo vật thể, hoặc đổi tên thành "lỗi / 100 vật thể"; cài vòng siết τ\* trong code.
4. Khôi phục memo từ `c02d6e8`.
5. Ghi decision log: policy SUM được chọn trên EVAL, số chính thức lấy từ PILOT.
6. Thống nhất config với guideline; dùng khớp 1-1 cho cả nhãn Platt.

## Số liệu mới dùng được cho objectives_memo (đã xác minh)

| Mục | CALIB | EVAL-BDD tại τ\* | PILOT-BDD tại τ\* (đề xuất làm số chính thức) |
| --- | --- | --- | --- |
| O1 workload reduction | 60,00% | 58,32% (review 41,68%) | **58,78%** (review 41,22%) |
| O2 error recall | 59,33% | 60,22% | **60,21%** |
| O3 ECE thô → Platt | 0,1756 → 0,0056 (in-sample) | 0,1761 → 0,0046 | 0,1752 → 0,0048 |
| O4 lỗi / vật thể GT phần auto-accept | 46,96% | 46,86% | **46,91%** |
| Lỗi lọt / toàn bộ GT (final leakage) | 19,72% | 19,27% | 19,26% |
| Baseline không review | 48,49 lỗi/100 vật thể | 48,45 | 48,41 |

SC ở cùng 40% review, EVAL-BDD: C 58,38% · B 57,14% · A 57,08% · đếm box 58,16% · random 40%. Ở 30/50%: C 46,26/69,15, B 45,03/68,15.

Bước siết τ\* (spot-check 5% auto-accept PILOT-BDD, 191 ảnh, 3.298 vật thể): p̂ = 46,42%, cận trên Wald 48,12% (hẹp quá); cận trên sửa theo cụm ≈ 49%.
- Nếu mentor chọn cách (a) của memo, trần = mức CALIB tại τ\* + 3 điểm = 46,96 + 3 = **49,96%**. Cận trên ≈ 49% < 49,96% nên không siết. Số này thay cho 49,4% trong memo cũ (memo cũ dùng cách khớp không 1-1).
- Nếu giữ 3% tuyệt đối thì luôn siết.

Lưu ý: memo bản 2 dùng số cách khớp cũ (47,9 lỗi/100 vật thể, 46,4% phần auto). Từ 07/12 code đã chuyển sang khớp 1-1, nên cần thay bằng các số trong bảng trên. Error recall CALIB (47,4/59,3/69,9%) không đổi.
