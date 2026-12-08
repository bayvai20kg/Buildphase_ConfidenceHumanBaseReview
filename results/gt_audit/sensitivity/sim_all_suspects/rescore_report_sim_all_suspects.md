# So sanh metric: GT goc vs GT sua (sim_all_suspects)

Quy tac: `correction_rules_v1.md` sha256 `c5a5db495149ec78…`. tau* = 9.7721, Platt T = 0.6650, b = 0.8718 (khoa tu CALIB, khong doi). Domain: BDD100K.

> **MO PHONG, KHONG PHAI KET QUA THAT.** Coi moi nghi van trong top 100.0% anh la GT sai va model dung. Day la can tren cua anh huong.

## EVAL: 3472 anh doi GT

Hanh dong: R1/thay: 5186, R2/them: 564

| Metric | GT goc | GT sua | Chenh |
| --- | ---: | ---: | ---: |
| O1 workload reduction % (tai tau*) | 58.35 | 58.35 | +0 |
| O2 error recall % (tai tau*) | 60.12 | 60.22 | +0.1 |
| O3 ECE tho | 0.1613 | 0.2044 | +0.0431 |
| O3 ECE Platt | 0.0037 | 0.0444 | +0.0407 |
| O4 loi / 100 GT phan auto-accept | 46.91 | 43.14 | -3.77 |
| Loi lot / toan bo GT % | 19.32 | 17.78 | -1.54 |
| Khong review: loi / 100 GT | 48.45 | 44.69 | -3.76 |
| Detector precision % | 74.99 | 79.3 | +4.31 |
| Detector recall % | 62.7 | 66.07 | +3.37 |
| So box GT | 158915 | 159479 | +564 |
| Tong loi | 76993 | 71266 | -5727 |
| Spot-check 5%: loi / 100 GT | 47.72 | 43.61 | -4.11 |
| Spot-check 5%: CI95 tren | 50.4 | 46.19 | -4.21 |
| Loi wrong_cls (khong review) | 3213 | 1147 | -2066 |
| Loi loc_err (khong review) | 12292 | 9195 | -3097 |
| Loi fp_err (khong review) | 17724 | 17160 | -564 |
| Loi fn_err (khong review) | 43764 | 43764 | +0 |
| SC @30pct review: C | 46.22 | 46.28 | +0.06 |
| SC @30pct review: dem box | 46.05 | 45.96 | -0.09 |
| SC @30pct review: C - dem box | 0.17 | 0.32 | +0.15 |
| SC @40pct review: C | 58.4 | 58.49 | +0.09 |
| SC @40pct review: dem box | 58.16 | 58.05 | -0.11 |
| SC @40pct review: C - dem box | 0.24 | 0.44 | +0.2 |
| SC @50pct review: C | 69.14 | 69.22 | +0.08 |
| SC @50pct review: dem box | 68.49 | 68.45 | -0.04 |
| SC @50pct review: C - dem box | 0.65 | 0.77 | +0.12 |

## PILOT: 3452 anh doi GT

Hanh dong: R1/thay: 5179, R2/them: 561

| Metric | GT goc | GT sua | Chenh |
| --- | ---: | ---: | ---: |
| O1 workload reduction % (tai tau*) | 58.88 | 58.88 | +0 |
| O2 error recall % (tai tau*) | 60.09 | 60.29 | +0.2 |
| O3 ECE tho | 0.1612 | 0.2044 | +0.0432 |
| O3 ECE Platt | 0.0029 | 0.0437 | +0.0408 |
| O4 loi / 100 GT phan auto-accept | 46.91 | 43.0 | -3.91 |
| Loi lot / toan bo GT % | 19.32 | 17.73 | -1.59 |
| Khong review: loi / 100 GT | 48.41 | 44.64 | -3.77 |
| Detector precision % | 74.99 | 79.32 | +4.33 |
| Detector recall % | 62.72 | 66.1 | +3.38 |
| So box GT | 158103 | 158664 | +561 |
| Tong loi | 76542 | 70829 | -5713 |
| Spot-check 5%: loi / 100 GT | 46.58 | 42.5 | -4.08 |
| Spot-check 5%: CI95 tren | 49.33 | 45.17 | -4.16 |
| Loi wrong_cls (khong review) | 3151 | 1124 | -2027 |
| Loi loc_err (khong review) | 12315 | 9188 | -3127 |
| Loi fp_err (khong review) | 17597 | 17037 | -560 |
| Loi fn_err (khong review) | 43479 | 43480 | +1 |
| SC @30pct review: C | 46.74 | 47.0 | +0.26 |
| SC @30pct review: dem box | 46.31 | 46.27 | -0.04 |
| SC @30pct review: C - dem box | 0.43 | 0.73 | +0.3 |
| SC @40pct review: C | 58.74 | 58.93 | +0.19 |
| SC @40pct review: dem box | 58.36 | 58.36 | +0 |
| SC @40pct review: C - dem box | 0.38 | 0.57 | +0.19 |
| SC @50pct review: C | 69.41 | 69.57 | +0.16 |
| SC @50pct review: dem box | 68.99 | 68.94 | -0.05 |
| SC @50pct review: C - dem box | 0.42 | 0.63 | +0.21 |

Ghi chu: diem rui ro cua policy khong phu thuoc GT, nen phan vung review/auto (O1) khong doi; GT sua chi doi so loi (O2, O4, spot-check), ECE va baseline. Bao cao song song ca 2 cot.
