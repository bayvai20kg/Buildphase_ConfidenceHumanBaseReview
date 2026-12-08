# Thong ke nghi van GT sai (tu dong, CHUA co nguoi xac nhan)

Nghi van = noi model bat dong voi GT. Chua phai loi GT: nguoi cham moi quyet dinh.

## EVAL (bdd100k): 6500 anh, 158915 box GT

- Nguong: thieu_nhan conf>=0.7, sai_lop conf>=0.5, box_lech conf>=0.5 va IoU 0.30-0.50, dien tich toi thieu 0.0 px2
- **3472 anh nghi van (53.42%)**, 5750 box (3.62 / 100 box GT)
- Theo loai (box / anh): sai_lop 2081 / 1614, box_lech 3105 / 2274, thieu_nhan 564 / 512
- Anh theo conf lon nhat: 0.9+: 48, 0.8-0.9: 603, 0.7-0.8: 1035, 0.5-0.7: 1786
- Box theo dien tich (px2): >=9216: 956, 1024-9216: 2439, 225-1024: 1939, <225: 416
- Theo phan vung policy tai tau*: auto 1636 anh (43.13% cua vung), review 1836 anh (67.82% cua vung)
- Lop model hay bi nghi nhat: car 2556, traffic sign 894, traffic light 849, person 554, truck 537, bus 201
- Cap nham lop GT->model: truck->car 584, bus->truck 259, bus->car 238, rider->person 218, car->truck 210, truck->bus 112, car->bus 61, traffic light->traffic sign 58, traffic sign->traffic light 51, person->car 35

## PILOT (bdd100k): 6500 anh, 158103 box GT

- Nguong: thieu_nhan conf>=0.7, sai_lop conf>=0.5, box_lech conf>=0.5 va IoU 0.30-0.50, dien tich toi thieu 0.0 px2
- **3452 anh nghi van (53.11%)**, 5740 box (3.63 / 100 box GT)
- Theo loai (box / anh): sai_lop 2045 / 1587, box_lech 3134 / 2263, thieu_nhan 561 / 516
- Anh theo conf lon nhat: 0.9+: 57, 0.8-0.9: 569, 0.7-0.8: 1068, 0.5-0.7: 1758
- Box theo dien tich (px2): >=9216: 945, 1024-9216: 2401, <225: 425, 225-1024: 1969
- Theo phan vung policy tai tau*: review 1802 anh (67.41% cua vung), auto 1650 anh (43.11% cua vung)
- Lop model hay bi nghi nhat: car 2493, traffic sign 920, traffic light 894, truck 545, person 537, bus 188
- Cap nham lop GT->model: truck->car 579, bus->truck 259, bus->car 216, rider->person 216, car->truck 203, truck->bus 108, traffic light->traffic sign 67, traffic sign->traffic light 65, car->bus 53, person->car 41
