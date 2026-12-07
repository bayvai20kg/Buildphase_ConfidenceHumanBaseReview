# M29 — Báo cáo Tổng hợp Giai đoạn `EVAL` (So sánh Công bằng cùng % Review & KITTI 5 Class Chung)

## 1. Nguyên tắc đánh giá chuẩn xác (đã khắc phục 2 lỗi logic)
1. **So sánh công bằng tại ĐÚNG CÙNG % Review (`Exact 30% / 40% / 50%`):** Cả 3 chính sách `A / B / C` đẩy **đúng bằng nhau số lượng ảnh** vào hàng đợi review (tránh trường hợp policy đẩy nhiều ảnh hơn trông có vẻ bắt nhiều lỗi hơn).
2. **Định nghĩa rõ 2 chỉ số Leakage:**
   * **`Final Dataset Leakage`** $= \frac{\sum_{x \in \mathcal{A}} E_x}{\sum_{x \in \mathcal{A} \cup \mathcal{R}} |G_x|} \times 100\%$: tỷ lệ lỗi còn sót lại trong **toàn bộ Bộ nhãn cuối** (sau khi nhánh Review đã được giả lập sửa sạch 100%).
   * **`Auto-Accept Error Rate`** $= \frac{\sum_{x \in \mathcal{A}} E_x}{\sum_{x \in \mathcal{A}} |G_x|} \times 100\%$: mật độ lỗi riêng trong nhóm ảnh tự chấp nhận.
3. **KITTI chỉ đánh giá trên đúng 5 class chung (`{0:person, 1:rider, 2:car, 4:truck, 9:train}`)** cho **cả bước chấm điểm rủi ro (`score_image`) lẫn bước chấm lỗi (`evaluate_image_errors`)** — không để 5 lớp BDD-only làm nhiễu điểm rủi ro KITTI.

---

## 2. Công thức `Policy final` (Expected Error `SUM` 5-Flag)

$$S_C(x) = \sum_{i \in H}(1 - p_{\text{cal},i}) + 0.35\,n_{\text{low}} + 0.30\,n_{\text{tiny}} + 0.50\,n_{\text{overlap}} + 0.40\,n_{\text{rare}}$$

* **Platt Scaling khóa từ `CALIB`:** $T^* = 0.7059,\ b^* = +0.9618$ (kiểm chứng độc lập trên `EVAL-BDD`: ECE giảm `0.1761 -> 0.0046`, **`-97.4%` — Đạt O3**).
* **Ngưỡng phân vị trên `CALIB` (`4,000` BDD):** Budget 30%: `10.9778` | **Budget 40% (mặc định): `9.4553`** | Budget 50%: `8.0360`.

---

## 3. Kết quả Benchmark Công bằng tại ĐÚNG CÙNG % Review (`results/eval/eval_final_report.json`)

### 3.1. `EVAL-BDD100K` (6,500 ảnh, 10 class — Baseline không review: `Prec=76.43%`, `Rec=63.90%`, `FinalLeak=47.76%`)

| Exact Review (Pass) | Policy | ErrRecall | FinalLeak *(gốc 47.76%)* | AutoErrRate | AutoPrec | AutoRec |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **30% (`1,950` ảnh / Pass 70%)** | `A_raw_conf` | 44.90% | 26.32% | 48.27% | 77.43% | 62.48% |
| **30% (`1,950` ảnh / Pass 70%)** | `B_platt_only` | 44.87% | 26.33% | 47.65% | 77.89% | 62.93% |
| **30% (`1,950` ảnh / Pass 70%)** | **`C_platt_5flags`** | **46.23%** | **25.68%** | **46.71%** | **77.92%** | **64.06%** |
| **40% (`2,600` ảnh / Pass 60%)** | `A_raw_conf` | 56.94% | 20.56% | 48.39% | 77.66% | 62.24% |
| **40% (`2,600` ảnh / Pass 60%)** | `B_platt_only` | 57.00% | 20.53% | 47.39% | 78.34% | 62.91% |
| **40% (`2,600` ảnh / Pass 60%)** | **`C_platt_5flags`** | **58.31%** | **19.91%** | **46.32%** | **78.28%** | **64.34%** |
| **50% (`3,250` ảnh / Pass 50%)** | `A_raw_conf` | 67.86% | 15.35% | 48.42% | 77.80% | 62.17% |
| **50% (`3,250` ảnh / Pass 50%)** | `B_platt_only` | 68.03% | 15.27% | 47.18% | 78.58% | 63.11% |
| **50% (`3,250` ảnh / Pass 50%)** | **`C_platt_5flags`** | **69.10%** | **14.75%** | **45.69%** | **78.85%** | **64.84%** |

### 3.2. Báo cáo bổ sung — `EVAL-KITTI` (1,500 ảnh, Cross-Domain Shift — không tính đạt/trượt)

*(Lọc chặt chỉ 5 class chung cho cả scoring & eval; Baseline không review: `Prec=47.25%`, `Rec=69.74%`, `FinalLeak=94.57%`)*

| Exact Review (Pass) | Policy | ErrRecall | FinalLeak *(gốc 94.57%)* | AutoErrRate | AutoPrec | AutoRec |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **30% (`450` ảnh / Pass 70%)** | `A_raw_conf` | 54.78% | 42.76% | 77.60% | 54.04% | 71.88% |
| **30% (`450` ảnh / Pass 70%)** | `B_platt_only` | 54.52% | 43.01% | 74.20% | 55.50% | 72.40% |
| **30% (`450` ảnh / Pass 70%)** | **`C_platt_5flags`** | **53.09%** | **44.37%** | **73.32%** | **55.71%** | **73.24%** |
| **40% (`600` ảnh / Pass 60%)** | `A_raw_conf` | 66.07% | 32.08% | 74.76% | 55.53% | 71.87% |
| **40% (`600` ảnh / Pass 60%)** | `B_platt_only` | 65.38% | 32.74% | 70.71% | 57.22% | 72.49% |
| **40% (`600` ảnh / Pass 60%)** | **`C_platt_5flags`** | **64.03%** | **34.02%** | **68.50%** | **58.07%** | **73.67%** |
| **50% (`750` ảnh / Pass 50%)** | `A_raw_conf` | 75.82% | 22.87% | 69.85% | 58.30% | 72.00% |
| **50% (`750` ảnh / Pass 50%)** | `B_platt_only` | 75.21% | 23.44% | 66.28% | 59.79% | 72.39% |
| **50% (`750` ảnh / Pass 50%)** | **`C_platt_5flags`** | **74.01%** | **24.58%** | **63.02%** | **61.04%** | **74.00%** |

#### Giải thích nguyên nhân & Khuyến nghị cho KITTI (báo cáo bổ sung)
* **Không tính đạt/trượt trên KITTI:** Đúng theo Memo, KITTI đóng vai trò kiểm chứng *Domain Shift* để chỉ ra giới hạn khi mang nguyên bộ Policy + Calibration học trên BDD100K sang một tập có quy chuẩn gán nhãn khác hẳn.
* **4 nguyên nhân trực tiếp:**
  1. **Khác quy chuẩn gán nhãn vật thể nhỏ:** `75.6%` số FP trên KITTI (`4,000 / 5,288`) là box cao `< 25px` — vật thể thật ở xa nhưng KITTI không gán nhãn (minh họa rõ trên [kitti_visual_check_val_002486.png](kitti_visual_check_val_002486.png)). Nếu lọc đồng bộ `h >= 25px`, `Prec` gốc tăng `47.25% -> 64.97%` và `AutoErrRate` @40% giảm xuống `41.06%`.
  2. **Khác ranh giới lớp:** KITTI bỏ qua 5 lớp BDD-only (`traffic sign`, `traffic light`, `bike`, `bus`, `motor`) và quy `Van -> car` (trong khi model BDD dễ đoán là `truck`).
  3. **Platt Scaling bị ngược dấu:** Trên KITTI mô hình chuyển sang *overconfident* (TP tụt `76.47% -> 47.25%`), fit lại trên KITTI cho `T ≈ 0.41, b ≈ −1.99` ngược hẳn với `b* = +0.9618` của BDD, làm `ECE` tăng `0.2187 -> 0.3298` và khiến `A > B > C` ở cùng % review.
  4. **Chênh lệch mật độ vật thể:** KITTI thưa hơn BDD (`~9.9` vs `~20.4` box/ảnh), không thể dùng chung ngưỡng $\tau_{\text{BDD}}^* = 9.4553$.
* **Hướng xử lý khi triển khai thật cho KITTI:** Cần **Review Policy riêng** (tái hiệu chỉnh Platt, đặt ngưỡng $\tau$ riêng, và đồng bộ cờ theo quy chuẩn nhãn KITTI) hoặc **fine-tune riêng model** trên dữ liệu KITTI. (Trần lý thuyết biết trước GT ở 40% là `68.39%`, nên mức `64–66%` hiện tại đã gần chạm trần của model chưa fine-tune.)

![KITTI Visual Check](kitti_visual_check_val_002486.png)

![Fair Equal-Budget Benchmark A vs B vs C](eval_fair_comparison.png)
