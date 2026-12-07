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

### 3.1. `EVAL-BDD100K` (6,500 ảnh, 10 class, khớp 1-1 chuẩn — Baseline không review: `Prec=74.99%`, `Rec=62.70%`, `FinalLeak=48.45%`)

| Exact Review (Pass) | Policy | ErrRecall | FinalLeak *(gốc 48.45%)* | AutoErrRate | AutoPrec | AutoRec |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **30% (`1,950` ảnh / Pass 70%)** | `A_raw_conf` | 45.05% | 26.62% | 48.83% | 76.15% | 61.45% |
| **30% (`1,950` ảnh / Pass 70%)** | `B_platt_only` | 45.03% | 26.63% | 48.20% | 76.63% | 61.91% |
| **30% (`1,950` ảnh / Pass 70%)** | **`C_platt_5flags`** | **46.26%** | **26.03%** | **47.37%** | **76.56%** | **62.94%** |
| **40% (`2,600` ảnh / Pass 60%)** | `A_raw_conf` | 57.08% | 20.79% | 48.93% | 76.41% | 61.24% |
| **40% (`2,600` ảnh / Pass 60%)** | `B_platt_only` | 57.14% | 20.77% | 47.92% | 77.15% | 61.95% |
| **40% (`2,600` ảnh / Pass 60%)** | **`C_platt_5flags`** | **58.38%** | **20.16%** | **46.92%** | **76.97%** | **63.26%** |
| **50% (`3,250` ảnh / Pass 50%)** | `A_raw_conf` | 68.00% | 15.50% | 48.91% | 76.70% | 61.29% |
| **50% (`3,250` ảnh / Pass 50%)** | `B_platt_only` | 68.15% | 15.43% | 47.69% | 77.46% | 62.21% |
| **50% (`3,250` ảnh / Pass 50%)** | **`C_platt_5flags`** | **69.15%** | **14.95%** | **46.28%** | **77.62%** | **63.83%** |

### 3.2. Báo cáo bổ sung — `EVAL-KITTI` (1,500 ảnh, Cross-Domain Shift — không tính đạt/trượt)

*(Lọc chặt chỉ 5 class chung cho cả scoring & eval, khớp 1-1 chuẩn; Baseline không review: `Prec=45.87%`, `Rec=67.71%`, `FinalLeak=95.10%`)*

| Exact Review (Pass) | Policy | ErrRecall | FinalLeak *(gốc 95.10%)* | AutoErrRate | AutoPrec | AutoRec |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **30% (`450` ảnh / Pass 70%)** | `A_raw_conf` | 54.75% | 43.04% | 78.11% | 53.22% | 70.79% |
| **30% (`450` ảnh / Pass 70%)** | `B_platt_only` | 54.49% | 43.28% | 74.68% | 54.55% | 71.17% |
| **30% (`450` ảnh / Pass 70%)** | **`C_platt_5flags`** | **52.91%** | **44.78%** | **74.00%** | **54.63%** | **71.81%** |
| **40% (`600` ảnh / Pass 60%)** | `A_raw_conf` | 66.01% | 32.32% | 75.31% | 54.82% | 70.95% |
| **40% (`600` ảnh / Pass 60%)** | `B_platt_only` | 65.35% | 32.96% | 71.18% | 56.45% | 71.51% |
| **40% (`600` ảnh / Pass 60%)** | **`C_platt_5flags`** | **63.89%** | **34.34%** | **69.16%** | **57.02%** | **72.34%** |
| **50% (`750` ảnh / Pass 50%)** | `A_raw_conf` | 75.78% | 23.03% | 70.36% | 57.61% | 71.15% |
| **50% (`750` ảnh / Pass 50%)** | `B_platt_only` | 75.15% | 23.63% | 66.82% | 59.05% | 71.50% |
| **50% (`750` ảnh / Pass 50%)** | **`C_platt_5flags`** | **73.89%** | **24.83%** | **63.66%** | **60.03%** | **72.78%** |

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
