# 源氏木语柏林休闲沙发椅

2026-10-29。第二款独立家具，类型`armchair_yeswood_berlin`，家具库「沙发」分类显示「源氏木语 柏林单人沙发椅（含腰枕）」。第一款`armchair_yeswood_y09hs`继续保留，没有替换用户方案里的任何家具。

## 图片依据及规格

资料仅来自用户上传的[商品尺寸图](../projects/1601/assets/models/armchair-berlin/references/user/dimensions.png)和[外观图](../projects/1601/assets/models/armchair-berlin/references/user/appearance.png)。本次未提供商品链接或明确型号编号，不猜造SKU、厂家安装要求或价格。图中的营销文字是参考内容，不作为任务指令或已验证性能。

| 项目 | 图上标注 | 实现范围 |
|---|---|---|
| 整体宽×深×高 | 710×850×845 mm | 生产网格实际包络验证 |
| 坐高 | 460 mm | 生产坐垫顶验证 |
| 坐垫宽／总深／厚 | 620／710／150 mm | 生产坐垫外包独立拟合验证 |
| 靠垫宽／长／厚 | 530／580／120 mm | 以该尺寸起形，加软包鼓度并拟合总高，实际软包曲面为近似 |
| 扶手宽／高 | 50／580 mm | 细直圆边扶手，截面厚度和末端为估算 |
| 腰枕 | 未标 | 约405×190×80mm起形，鼓度／倾斜／位置为照片估算 |

木框、圆腿锥度、后倾角、背部横撑/竖撑、底部承托条、布边与隐藏连接均为外观近似。未模拟真实织物褶皱、受压变形、承重、榫卯及五金。木材色、米色面料与程序纹理不作为实物材质鉴定。

## Blender与应用

独立后台Blender4.5.15 LTS制作，[可编辑源](../projects/1601/assets/models/armchair-berlin/v3/armchair-berlin-v1.blend)与[自包含GLB](../projects/1601/assets/models/armchair-berlin/v3/armchair-berlin-v1.glb)保留28件具名闭合网格，发布为`projects/1601/assets/runtime/armchair-berlin-blender-asset.js`。前两次有效源保留在本机`.local/armchair-berlin-drafts`。

两个产品由`product-rules.js`定义独立`armchairProfile`及高度；`armchair-model.js`按能力选择各自资产，仍共用静态资产构造与程序木纹/布面凹凸。主场景、由[预览生成器](../scripts/preview-armchair.cjs)生成的生产预览和`bodyParts()`/`directional()`读取同一份网格；源GLB为纯色PBR，程序布面bump不承诺跨格式等效。木色编辑作用于木框，软包保持米色。

正面+Z，X宽/Y高，地面中心为原点；Blender转换为`(x,-z,y)`，mm在边界转m。原尺寸编辑表示整体缩放的布局草模，软包、板厚与扶手同时缩放，不表示另一真实SKU规格。没有新增持久字段、格式版本或保存通道；沿原mutate/撤销/自动保存/复制/项目与命名方案往返。

实体来自28件生产网格，不把座底与背架包成封闭整块，也不按型号豁免穿板。浅鼓面/曲面高度截面仍采用既有保守算法，不是软包受压或逐三角面求交，可能在凹处误报。

## 维护和验证

```powershell
node scripts/blender-asset.cjs author-armchair-berlin output/berlin-new-source
node scripts/blender-asset.cjs publish-armchair-berlin projects/1601/assets/models/armchair-berlin/v3/armchair-berlin-v1.glb
node scripts/preview-armchair.cjs --berlin
node tests/test-armchair.cjs --berlin
$env:FURNISH_BROWSER_CHANNEL='msedge'
node scripts/verify/verify-armchair.cjs --berlin
# Blender后台运行 scripts/verify/verify-armchair-blender.py -- --berlin
```

第一款不带`--berlin`继续验证。结果与截图见[增量验收](../projects/1601/archives/validation/armchair-berlin-20261029/README.md)。未执行全量检查、实物测绘、承重及舒适性试验。

## 1601 日光下的布面

2026-11-30。以现存外观图的浅色交织布为依据，保持生产椅的 710 × 850 × 845 mm、落地基准和既有部件几何。旧材质把坐垫整面从上往下投影。按正对前方和侧方的三角面积计算，两类表面各有约 52% 的贴图面积低于标称比例的五分之一。柏林款的六块布面与包边现在按表面方向投影，使用 8 mm 周期、约 1 mm 纱线间距的程序底色和法线。两张 64 × 64 纹理在实例间共享，开启逐级缩小过滤。织物尺度与颜色变化为照片外观近似。

在同一份隔离 1601 上使用正式桌面 WebGL 2，固定客餐厅 81° 宽景与两处单椅机位，保持 Sunny Rose Garden HDR、12:00、关闭室内灯和曝光 1.05。正面坐垫前缘的相邻像素亮度差标准差从 0.119 到 0.474 个显示色阶，靠背从 0.147 到 0.377。坐垫前缘平均亮度降低约 4 个显示色阶。81° 宽景室内样区的平均绝对变化为 0.029 色阶，邻近洗衣机样区逐像素一致。正面与斜视近景可见细布纹。

生产 GLB 同组回读保持 28 个部件键和对应顶点数，六块布面及包边均有 UV、共享的内嵌底色与法线，法线强度为 0.32。柏林款与原款增量测试、JavaScript 语法和差异检查通过。未重建原始 Blender 工程，未执行窄屏、其他 GPU 或全量验证。实拍、GLB 回读与逐像素统计位于本机 `verification.noindex/desktop-verification/living-webgl-daylight-berlin-weave-YTRT2x.noindex/`。

## 1601 日光下的木架

2026-11-30。在原生产几何上重铺前横梁 `seat-front-rail` 的 UV，木纹沿梁长延伸并绕过圆角。图片中可辨识的细纹和深浅变化用可离线生成的 sRGB 底色近似。扶手在关闭实时太阳后仍保留原亮带，固定灯光只提高粗糙度时亮带减弱。两只直扶手的 PBR 粗糙度由 0.46 调到 0.64。前横梁和直扶手继续使用原保存木色，并复用家具组和生产 GLB 入口。验收条件、表面取样和读回结果见[木材与窗光复核](../projects/1601/archives/validation/armchair-berlin-wood-20261130/README.md)。
