# M29 — Báo cáo Tổng hợp Giai đoạn `EVAL` (So sánh Công bằng cùng % Review & KITTI 5 Class Chung)

## 1. Nguyên tắc đánh giá chuẩn xác (đã khắc phục 2 lỗi logic)
1. **So sánh công bằng tại ĐÚNG CÙNG % Review (`Exact 30% / 40% / 50%`):** Cả 3 chính sách `A / B / C` đẩy **đúng bằng nhau số lượng ảnh** vào hàng đợi review (tránh trường hợp policy đẩy nhiều ảnh hơn trông có vẻ bắt nhiều lỗi hơn).
2. **Định nghĩa rõ 2 chỉ số Leakage:**
   * **`Final Dataset Leakage`** $= \frac{\sum_{x \in \mathcal{A}} E_x}{\sum_{x \in \mathcal{A} \cup \mathcal{R}} |G_x|} \times 100\%$: tỷ lệ lỗi còn sót lại trong **toàn bộ Bộ nhãn cuối** (sau khi nhánh Review đã được giả lập sửa sạch 100%).
   * **`Auto-Accept Error Rate`** $= \frac{\sum_{x \in \mathcal{A}} E_x}{\sum_{x \in \mathcal{A}} |G_x|} \times 100\%$: mật độ lỗi riêng trong nhóm ảnh tự chấp nhận.
3. **KITTI chỉ đánh giá trên đúng 5 class chung (`{0:person, 1:rider, 2:car, 4:truck, 9:train}`)** cho **cả bước chấm điểm rủi ro (`score_image`) lẫn bước chấm lỗi (`evaluate_image_errors`)** — không để 5 lớp BDD-only làm nhiễu điểm rủi ro KITTI.

---

## 2. Ngưỡng khóa từ CALIB

EVAL và PILOT đọc tham số Platt và ngưỡng C đầy đủ từ `calibration_summary_platt.json`. Ngưỡng ở ngân sách 40% là 9,772079140744413. Trên EVAL-BDD, 2.707/6.500 ảnh vào hàng đợi, 58,35% ảnh được tự chấp nhận, 60,12% lỗi nằm trong hàng đợi. Nhánh tự chấp nhận có 46,91 lỗi/100 GT, tương ứng 19,32 lỗi/100 GT toàn tập. ECE giảm từ 0,1613 xuống 0,0037.

## 3. So sánh ở cùng số ảnh review

Giữ cùng số ảnh để so sánh khả năng xếp hạng. Baseline đếm tất cả box có confidence ≥ 0,10 trong phạm vi lớp của từng miền. Đường random biểu diễn kỳ vọng lý thuyết của chọn đều.

### EVAL-BDD100K · 6.500 ảnh, 10 lớp

| Review | Chính sách | Lỗi được bắt (%) | Lỗi lọt / 100 GT toàn tập | Lỗi lọt / 100 GT tự nhận | Precision auto (%) | Recall auto (%) |
|---:|---|---:|---:|---:|---:|---:|
| 30% | A · confidence thô | 45,05 | 26,62 | 48,83 | 76,15 | 61,45 |
| 30% | B · Platt | 45,00 | 26,65 | 48,19 | 76,63 | 61,92 |
| 30% | C · Platt + 5 cờ | 46,22 | 26,06 | 47,39 | 76,57 | 62,90 |
| 30% | Đếm box (conf ≥ 0,10) | 46,05 | 26,14 | 48,70 | 75,50 | 62,06 |
| 30% | Chọn ngẫu nhiên (kỳ vọng) | 30,00 | — | — | — | — |
| 40% | A · confidence thô | 57,08 | 20,79 | 48,93 | 76,41 | 61,24 |
| 40% | B · Platt | 57,16 | 20,76 | 47,86 | 77,18 | 62,02 |
| 40% | C · Platt + 5 cờ | 58,40 | 20,16 | 46,93 | 76,96 | 63,25 |
| 40% | Đếm box (conf ≥ 0,10) | 58,16 | 20,27 | 48,63 | 75,67 | 62,17 |
| 40% | Chọn ngẫu nhiên (kỳ vọng) | 40,00 | — | — | — | — |
| 50% | A · confidence thô | 68,00 | 15,50 | 48,91 | 76,70 | 61,29 |
| 50% | B · Platt | 68,12 | 15,44 | 47,63 | 77,54 | 62,24 |
| 50% | C · Platt + 5 cờ | 69,14 | 14,95 | 46,27 | 77,64 | 63,82 |
| 50% | Đếm box (conf ≥ 0,10) | 68,49 | 15,27 | 49,20 | 75,41 | 61,91 |
| 50% | Chọn ngẫu nhiên (kỳ vọng) | 50,00 | — | — | — | — |

### EVAL-KITTI · 1.500 ảnh, 5 lớp chung

KITTI dùng ngân sách cố định cho phép thử chuyển miền. ECE từ 0,2318 lên 0,3325 khi dùng Platt của BDD.

| Review | Chính sách | Lỗi được bắt (%) | Lỗi lọt / 100 GT toàn tập | Lỗi lọt / 100 GT tự nhận | Precision auto (%) | Recall auto (%) |
|---:|---|---:|---:|---:|---:|---:|
| 30% | A · confidence thô | 54,75 | 43,04 | 78,11 | 53,22 | 70,79 |
| 30% | B · Platt | 54,47 | 43,30 | 74,62 | 54,57 | 71,19 |
| 30% | C · Platt + 5 cờ | 52,98 | 44,72 | 73,86 | 54,71 | 71,83 |
| 30% | Đếm box (conf ≥ 0,10) | 53,29 | 44,42 | 84,06 | 50,73 | 70,07 |
| 30% | Chọn ngẫu nhiên (kỳ vọng) | 30,00 | — | — | — | — |
| 40% | A · confidence thô | 66,01 | 32,32 | 75,31 | 54,82 | 70,95 |
| 40% | B · Platt | 65,33 | 32,98 | 71,06 | 56,47 | 71,47 |
| 40% | C · Platt + 5 cờ | 63,98 | 34,26 | 69,11 | 57,05 | 72,35 |
| 40% | Đếm box (conf ≥ 0,10) | 64,24 | 34,01 | 82,73 | 51,47 | 69,88 |
| 40% | Chọn ngẫu nhiên (kỳ vọng) | 40,00 | — | — | — | — |
| 50% | A · confidence thô | 75,78 | 23,03 | 70,36 | 57,61 | 71,15 |
| 50% | B · Platt | 75,12 | 23,66 | 66,58 | 59,14 | 71,55 |
| 50% | C · Platt + 5 cờ | 73,94 | 24,78 | 63,52 | 60,08 | 72,82 |
| 50% | Đếm box (conf ≥ 0,10) | 73,97 | 24,76 | 81,05 | 52,71 | 70,12 |
| 50% | Chọn ngẫu nhiên (kỳ vọng) | 50,00 | — | — | — | — |

![Benchmark cùng ngân sách review](eval_fair_comparison.png)

![Ví dụ kiểm tra ảnh KITTI](kitti_visual_check_val_002486.png)
