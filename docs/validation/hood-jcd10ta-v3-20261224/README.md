# 方太 JCD10TA 金属装饰罩 v3 局部复核

2026-12-24。目标是复现用户选定的 B 版，保留 900 × 350 × 520 mm 闭合外形和原始安装基准。只修改固定的 chimney-cover。对照依据为先前已查看的同款试验渲染，未以照片推算厂家尺寸，未新增采购资料。

## 识别特征与对照

金属罩顶部和侧边需有窄高光，正面反射柔和。保留顶板遮挡、正面玻璃及控制标记。观察同一 75 mm 镜头、方位 24°、仰角 12° 的 512 px Cycles 棚拍，固定采样 6 和种子 10。

| [原版](hoodA.png) | [仅倒角及法线](hoodG.png) | [选定效果](hoodB.png) | [发布源复拍](final.png) |
|---|---|---|---|
| ![A](hoodA.png) | ![G](hoodG.png) | ![B](hoodB.png) | ![v3](final.png) |

G 的上沿高光更清楚。B 的金属正面更亮。v3 复拍保留两处特征。0.3 mm 三段倒角、35° 边角筛选、按面面积加权法线及 0.35 粗糙度均为视觉取值。基色 #aeb2b5、金属度 1。整件从 952 增至 1128 个三角面。对比 v2 和 v3 离线数据，另 26 件未改变。

## 生产传递

| 正面 | 斜视 | 上翻 |
|---|---|---|
| ![正面](front.png) | ![斜视](oblique.png) | ![开启](open.png) |

正式导出场景光照与棚拍不同，金属罩反射偏暗，面板开启时罩体保持固定。HTTP 与离线文件验证均通过。三个下载工程按对象材质槽回读均为 188 个罩体三角面、金属度 1 和粗糙度 0.35。单独的 material-studio.blend 含程序微表面，常量 GLB 不含该节点。独立预览和主视口只给此型号罩体接入房间反射。

运行 `FURNISH_BROWSER_CHANNEL=chrome node scripts/verify/verify-model-pipeline.cjs hood cpu`，作者预检及负例、独立发布、实体测距碰撞、旋转镜像、高度分离、项目恢复、闭合至开启扫掠和下载工程复开通过。27 件、7 件随动，主机与罩体独立拟合。三款家电原有通用网格告警按用户要求保留。未复验其它型号或厂家实物。

## 本机证据与 SHA256

Blender 5.3.0 位于 /Applications/Blender.app/Contents/MacOS/Blender，生产渲染使用 CPU。登记项目内的相对目录为 assets/models/hood。整链路报告在 verification.noindex/model-pipeline/selection-uZ1S57.noindex，局部回读在 verification.noindex/hood-jcd10ta-v3.noindex。

| 输入或输出 | SHA256 |
|---|---|
| v2/hood-v1.blend | 4172ffa56f4736218420b1f89835f9653ef7b1d207e64b3e739beff2f9db5fee |
| hoodB.png | b0b78af4c31f6978e8e0cdc469d8dd365fd1f64019c220300bc0d2c4a7f94c2d |
| scripts/blender-model-hood.py | 5a83c9726365b41df4aa5418b0efa53d9257086433c02c65f09cbad5c810401b |
| v3/hood-v1.blend | ece8ec8ea0996a154e46a640c1be774f57539f8f2c27873f9d0c8267e8adf80d |
| v3/hood-v1.glb | b0617f422ef7de0e4a5b040947c3ba05c9cc1dfeca558a61a150055ef4c3636a |
| hood-blender-asset.js | a4f132ff5af263c7ee121b0521df90910624f4c147d648466f2355c1c353ec56 |
