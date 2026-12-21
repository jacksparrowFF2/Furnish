# 小米 RA80 外观与接口核对

2026-12-21。初建黑色单机，京东 100114109536，97 × 97 × 222 mm。参考原件在 1601 的 assets/models/router-xiaomi-ra80/references。小米商品图 front.jpg（SHA256 b14d27d05fbe82c7dd382fa571149bc66ae06b5a0e8d544ce2f9c423fdb60fec）可见四面立板、转角竖槽、前部双灯和上方金色字标。RA80 背照 rear.jpg（SHA256 d48166a4a22f216f39427f2c84834e21bbbe6f3305bb8b01c4da64caee3f28ec）局部 x443 y197 宽260 高620。自下向上为复位孔、电源、蓝色 WAN、三个黑色 LAN、圆键。照片未标注开孔尺寸，依据 RJ45 外观比例估算，不能作为开模图。结构、材质、正式传递分开核对。

## 验收

Blender 5.3.0，macOS，Cycles CPU。作者脚本 scripts/blender-model-router-xiaomi-ra80.py。第一轮灰模确认四面壳板和角槽，第二轮核对凹入接口、上下格栅，第三轮重设节点基色后复核黑壳、蓝框和双灯。初版字标超出外包 0.2 mm，移回边缘。金字仅作笔画示意。三阶段图在本机 verification.noindex/ra80 的 shape、detail、v1。独立发布检查 235 件，正式整链路 selection-2bEKqO.noindex 通过作者预检、负例、发布、空间、HTTP、直接打开、GLB 及 Blender 工程回读和三个视角。机身以侧棱作为正面，标准机位斜看接口，另从背面正视检查。端口高度为照片估计，未核对实物。
4fa2f02fbc270a17560b8ad0232f6b26f720547a8e25ae2cc0400b50d9f8d0e1  scripts/blender-model-router-xiaomi-ra80.py
eec62bb899312a13099bd27526ded7c8b1c24e47f5c76b56a779faf9ec712f47  router-xiaomi-ra80-blender-asset.js
41337c5a3ce14d15402eab330fdc67a4e9e89a07ec1287d65655b7cfd9c09b20  router-xiaomi-ra80-v1.blend
5162a8ad1ed19e7a415f0776ce4cc0c684ba971c6245590018b2bc46e705815c  router-xiaomi-ra80-v1.glb
