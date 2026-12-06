# M29 — Báo cáo Tổng hợp Giai đoạn `EVAL` (8,000 ảnh: 6,500 BDD100K + 1,500 KITTI)

## 1. Cấu trúc thư mục `results/eval/`

| Đường dẫn | Vai trò |
| :--- | :--- |
| `results/eval/eval_cache.json` | Cache inference 1 lần duy nhất trên 8,000 ảnh `EVAL` (`YOLOv11l` Stage 3, `imgsz=1280`, `conf=0.10`) — dùng chung cho mọi phiên bản Policy |
| `results/eval/v0_sum/eval_v0_report.json` | Báo cáo `EVAL` lần 1 với `Policy v0` (cộng tổng thô, $\alpha = 0.00$) |
| `results/eval/v1_density_norm/eval_v1_report.json` | Báo cáo `EVAL` lần 2 với `Policy v1` (chuẩn hóa mật độ, $\alpha = 0.60$, đã khóa làm `Policy final` cho `PILOT`) |
| `results/eval/v1_density_norm/eval_v0_vs_v1_comparison.png` | Biểu đồ đối chiếu trực quan `Policy v0` vs `Policy v1` trên `BDD100K` và `KITTI` |

---

## 2. Kiểm chứng Calibration (O3) trên dữ liệu chưa từng thấy (`EVAL`)

Áp dụng thẳng cặp tham số Platt Scaling khóa cứng từ `CALIB` ($T^* = 0.7059,\ b^* = +0.9618$):

| Domain | Số ảnh | Tổng box (`conf >= 0.25`) | ECE Raw | ECE Platt | Kết luận |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **EVAL-BDD100K** | 6,500 | 132,875 | 0.1761 | **0.0046** (`-97.4%`) | **Đạt O3** — tổng quát hóa xuất sắc trên in-domain |
| **EVAL-KITTI** (5 lớp chung) | 1,500 | 14,892 | 0.2187 | 0.3298 | Domain Shift hạ tỷ lệ TP chung xuống `47.25%` (vs `76.47%` BDD) |

* **Phát hiện lớp BDD-only mới trên KITTI (`conf >= 0.50`):** `2,647` đối tượng (`traffic sign: 1,555`, `traffic light: 494`, `bike: 422`, `bus: 173`, `motor: 3`).

---

## 3. So sánh trực tiếp `Policy v0` ($\alpha=0.00$) vs `Policy v1` ($\alpha=0.60$)

### 3.1. Công thức `Policy v1` (Chính sách C — khóa cứng cho `PILOT`)

$$S_C^{(v1)}(x) = \frac{\sum_{i \in H}(1 - p_{\text{cal},i}) + 0.35\,n_{\text{low}} + 0.30\,n_{\text{tiny}} + 0.50\,n_{\text{overlap}} + 0.40\,n_{\text{rare}}}{\max(1, |H|)^{0.60}}$$

Ngưỡng cắt `CUTOFFS_V1` tính từ phân vị tập `CALIB` (4,000 BDD):
* **Budget 30%:** `A = 1.5409` | `B = 0.9004` | **`C = 1.6330`**
* **Budget 40% (mặc định):** `A = 1.4328` | `B = 0.8307` | **`C = 1.4893`**
* **Budget 50%:** `A = 1.3327` | `B = 0.7533` | **`C = 1.3649`**

### 3.2. Điểm vận hành mặc định (Budget 40% — Chính sách C)

| Domain | Phiên bản | Pass (WR) | Error Recall | AutoPrec | AutoRec | Leakage | Leaked (`cls / loc / fp / fn`) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **BDD100K** (6,500) | `v0` ($\alpha=0.00$) | 58.38% | 60.09% | 78.34% | 64.40% | 46.27% | `1,547 / 5,505 / 4,608 / 18,628` |
| **BDD100K** (6,500) | **`v1` ($\alpha=0.60$)** | **57.09%** | **60.24%** | **79.65%** | **67.51%** | **42.78%** | `1,634 / 5,902 / 4,629 / 18,008` |
| *Chênh lệch (`v1 - v0`)* | | *-1.29%* | **+0.15%** | **+1.31%** | **+3.11%** | **-3.49%** | |
| **KITTI** (1,500) | `v0` ($\alpha=0.00$) | 88.20% | 22.19% | 50.27% | 71.54% | 86.62% | `353 / 1,668 / 4,046 / 1,357` |
| **KITTI** (1,500) | **`v1` ($\alpha=0.60$)** | **73.60%** | **34.11%** | **52.18%** | **72.77%** | **81.81%** | `274 / 1,540 / 3,311 / 1,162` |
| *Chênh lệch (`v1 - v0`)* | | *-14.60%* | **+11.92%** | **+1.91%** | **+1.23%** | **-4.81%** | |

---

## 4. Toàn bộ bảng benchmark `Policy v1` ($\alpha = 0.60$) — Đối chứng A / B / C

### 4.1. EVAL-BDD100K (6,500 ảnh)

| Budget | Policy | Review / Auto | Pass (WR) | ErrRecall | AutoPrec | AutoRec | Leakage |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **30%** | `A_raw_conf` | 1,982 / 4,518 | 69.51% | 45.47% | 78.21% | 63.59% | 46.89% |
| **30%** | `B_platt_only` | 1,983 / 4,517 | 69.49% | 44.48% | 78.75% | 64.59% | 45.72% |
| **30%** | **`C_platt_5flags`** | **2,026 / 4,474** | **68.83%** | **46.06%** | **78.84%** | **66.42%** | **44.20%** |
| **40%** | `A_raw_conf` | 2,698 / 3,802 | 58.49% | 58.66% | 78.75% | 63.77% | 46.46% |
| **40%** | `B_platt_only` | 2,623 / 3,877 | 59.65% | 56.22% | 79.47% | 64.86% | 45.07% |
| **40%** | **`C_platt_5flags`** | **2,789 / 3,711** | **57.09%** | **60.24%** | **79.65%** | **67.51%** | **42.78%** |
| **50%** | `A_raw_conf` | 3,302 / 3,198 | 49.20% | 68.49% | 79.31% | 63.95% | 46.00% |
| **50%** | `B_platt_only` | 3,341 / 3,159 | 48.60% | 67.95% | 80.33% | 65.11% | 44.35% |
| **50%** | **`C_platt_5flags`** | **3,413 / 3,087** | **47.49%** | **69.92%** | **80.19%** | **68.14%** | **42.02%** |

### 4.2. EVAL-KITTI (1,500 ảnh — Cross-Domain Shift)

| Budget | Policy | Review / Auto | Pass (WR) | ErrRecall | AutoPrec | AutoRec | Leakage |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **30%** | `A_raw_conf` | 97 / 1,403 | 93.53% | 14.33% | 49.76% | 70.74% | 87.74% |
| **30%** | `B_platt_only` | 131 / 1,369 | 91.27% | 17.93% | 50.21% | 71.01% | 86.47% |
| **30%** | **`C_platt_5flags`** | **261 / 1,239** | **82.60%** | **23.76%** | **50.91%** | **71.77%** | **84.86%** |
| **40%** | `A_raw_conf` | 165 / 1,335 | 89.00% | 22.50% | 50.86% | 71.23% | 84.77% |
| **40%** | `B_platt_only` | 221 / 1,279 | 85.27% | 26.88% | 51.62% | 71.43% | 82.74% |
| **40%** | **`C_platt_5flags`** | **396 / 1,104** | **73.60%** | **34.11%** | **52.18%** | **72.77%** | **81.81%** |
| **50%** | `A_raw_conf` | 256 / 1,244 | 82.93% | 31.85% | 52.28% | 71.83% | 81.14% |
| **50%** | `B_platt_only` | 319 / 1,181 | 78.73% | 35.52% | 53.09% | 72.21% | 79.08% |
| **50%** | **`C_platt_5flags`** | **540 / 960** | **64.00%** | **46.25%** | **54.11%** | **74.30%** | **77.19%** |

![So sánh Policy v0 vs Policy v1](v1_density_norm/eval_v0_vs_v1_comparison.png)
