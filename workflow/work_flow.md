                                  [BUILD PHASE WORKFLOW - M29]
                                               │
            ┌──────────────────────────────────┴──────────────────────────────────┐
            ▼                                                                     ▼
   [1. DATASET TRAIN (2,000 ảnh)]                                   [2. DATASET ĐÁNH GIÁ (20,000 ảnh)]
   • Folder: dataset/train/                                         • 17,000 BDD khó & đa dạng + 3,000 KITTI
   • Active Learning trên 1,400 train:                              • KITTI KHÔNG dùng để train (Domain Shift)
     Seed Set 10% (140 ảnh) -> 280 -> 420 -> 560                    • Tách sẵn thành 3 folder độc lập:
   • Model: RF-DETR (Focus BBox) + 200 val                            ├─► dataset/calib/ (4,000 BDD)
   • Xuất checkpoint: rfdetr_best.pth                                 ├─► dataset/eval/  (6,500 BDD + 1,500 KITTI)
            │                                                         └─► dataset/pilot/ (6,500 BDD + 1,500 KITTI)
            └──────────────────────────────────┬──────────────────────────────────┘
                                               ▼
                                  [3. PRE-LABEL & CALIBRATION]
                                  • Inference RF-DETR (conf >= 0.10)
                                  • Fit Temperature T* & dò τ* trên dataset/calib/
                                               │
                                               ▼
                        ┌──────────────────────────────────────────────┐
                        │        4. POLICY TO REVIEW (5 CỜ BBOX)       │
                        │ 1. Confidence sau hiệu chỉnh < τ             │
                        │ 2. Kích thước dị thường (area < 400 px²)     │
                        │ 3. Trùng lặp không gian (cùng class IoU>0.7) │
                        │ 4. Nguy cơ bỏ sót (>=3 cand trong 0.10-0.25) │
                        │ 5. Class hiếm (bike, motor, rider, bus,train)│
                        └──────────────┬───────────────────────────────┘
                                       │
                  ┌────────────────────┴────────────────────┐
         [Dính >= 1 cờ]                              [Không dính cờ]
                  │                                         │
                  ▼                                         ▼
           [HUMAN REVIEW]                            [AUTO-ACCEPT]
      (Đẩy vào Review Queue / CVAT)            (Tự động chấp nhận nhãn)
                  │                                         │
                  │                       ┌─────────────────┴─────────────────┐
                  │                       ▼                                   ▼
                  │             [TRÊN TẬP EVAL (8k) - CÓ GT]        [TRÊN TẬP PILOT (8k) - PROD]
                  │             • Đo Error Recall (%)               • Trích ngẫu nhiên 5% Auto-Accept
                  │             • Đo Workload Reduction (%)         • Tính Leakage Rate + CI 95% (Wald)
                  │             • Đo Leakage Rate (4 loại lỗi)      • Nếu CI95% upper > trần lỗi:
                  │             • Tách riêng BDD vs KITTI             -> Tự động siết ngưỡng τ lên
                  └───────────────────────┴───────────────────────────────────┘
                                          │
                                          ▼
                         [BÁO CÁO M29: Baseline -> Pilot + Queue]