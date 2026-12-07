# So sanh metric: GT goc vs GT sua (sim_top10pct)

Quy tac: `correction_rules_v1.md` sha256 `c5a5db495149ec78…`. tau* = 9.7721, Platt T = 0.6650, b = 0.8718 (khoa tu CALIB, khong doi). Domain: BDD100K.

> **MO PHONG, KHONG PHAI KET QUA THAT.** Coi moi nghi van trong top 10.0% anh la GT sai va model dung. Day la can tren cua anh huong.

## EVAL: 650 anh doi GT

Hanh dong: R1/thay: 1193, R2/them: 175

| Metric | GT goc | GT sua | Chenh |
| --- | ---: | ---: | ---: |
| O1 workload reduction % (tai tau*) | 58.35 | 58.35 | +0 |
| O2 error recall % (tai tau*) | 60.12 | 60.16 | +0.04 |
| O3 ECE tho | 0.1613 | 0.1716 | +0.0103 |
| O3 ECE Platt | 0.0037 | 0.0116 | +0.0079 |
| O4 loi / 100 GT phan auto-accept | 46.91 | 45.99 | -0.92 |
| Loi lot / toan bo GT % | 19.32 | 18.94 | -0.38 |
| Khong review: loi / 100 GT | 48.45 | 47.54 | -0.91 |
| Detector precision % | 74.99 | 76.02 | +1.03 |
| Detector recall % | 62.7 | 63.49 | +0.79 |
| So box GT | 158915 | 159090 | +175 |
| Tong loi | 76993 | 75627 | -1366 |
| Spot-check 5%: loi / 100 GT | 47.72 | 46.57 | -1.15 |
| Spot-check 5%: CI95 tren | 50.4 | 49.2 | -1.2 |
| Loi wrong_cls (khong review) | 3213 | 2444 | -769 |
| Loi loc_err (khong review) | 12292 | 11870 | -422 |
| Loi fp_err (khong review) | 17724 | 17549 | -175 |
| Loi fn_err (khong review) | 43764 | 43764 | +0 |
| SC @30pct review: C | 46.22 | 46.25 | +0.03 |
| SC @30pct review: dem box | 46.05 | 46.0 | -0.05 |
| SC @30pct review: C - dem box | 0.17 | 0.25 | +0.08 |
| SC @40pct review: C | 58.4 | 58.42 | +0.02 |
| SC @40pct review: dem box | 58.16 | 58.12 | -0.04 |
| SC @40pct review: C - dem box | 0.24 | 0.3 | +0.06 |
| SC @50pct review: C | 69.14 | 69.16 | +0.02 |
| SC @50pct review: dem box | 68.49 | 68.48 | -0.01 |
| SC @50pct review: C - dem box | 0.65 | 0.68 | +0.03 |

## PILOT: 650 anh doi GT

Hanh dong: R1/thay: 1173, R2/them: 160

| Metric | GT goc | GT sua | Chenh |
| --- | ---: | ---: | ---: |
| O1 workload reduction % (tai tau*) | 58.88 | 58.88 | +0 |
| O2 error recall % (tai tau*) | 60.09 | 60.16 | +0.07 |
| O3 ECE tho | 0.1612 | 0.1712 | +0.01 |
| O3 ECE Platt | 0.0029 | 0.0106 | +0.0077 |
| O4 loi / 100 GT phan auto-accept | 46.91 | 45.96 | -0.95 |
| Loi lot / toan bo GT % | 19.32 | 18.93 | -0.39 |
| Khong review: loi / 100 GT | 48.41 | 47.52 | -0.89 |
| Detector precision % | 74.99 | 76.0 | +1.01 |
| Detector recall % | 62.72 | 63.49 | +0.77 |
| So box GT | 158103 | 158263 | +160 |
| Tong loi | 76542 | 75213 | -1329 |
| Spot-check 5%: loi / 100 GT | 46.58 | 46.08 | -0.5 |
| Spot-check 5%: CI95 tren | 49.33 | 48.77 | -0.56 |
| Loi wrong_cls (khong review) | 3151 | 2428 | -723 |
| Loi loc_err (khong review) | 12315 | 11869 | -446 |
| Loi fp_err (khong review) | 17597 | 17437 | -160 |
| Loi fn_err (khong review) | 43479 | 43479 | +0 |
| SC @30pct review: C | 46.74 | 46.84 | +0.1 |
| SC @30pct review: dem box | 46.31 | 46.31 | +0 |
| SC @30pct review: C - dem box | 0.43 | 0.53 | +0.1 |
| SC @40pct review: C | 58.74 | 58.81 | +0.07 |
| SC @40pct review: dem box | 58.36 | 58.37 | +0.01 |
| SC @40pct review: C - dem box | 0.38 | 0.44 | +0.06 |
| SC @50pct review: C | 69.41 | 69.48 | +0.07 |
| SC @50pct review: dem box | 68.99 | 68.99 | +0 |
| SC @50pct review: C - dem box | 0.42 | 0.49 | +0.07 |

Ghi chu: diem rui ro cua policy khong phu thuoc GT, nen phan vung review/auto (O1) khong doi; GT sua chi doi so loi (O2, O4, spot-check), ECE va baseline. Bao cao song song ca 2 cot.
