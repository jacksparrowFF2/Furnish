# 方太 CXW-358-03-JCD10TA 风机箱局部复核

2026-12-24。将[前一款 JCD10TA 的 B 版金属效果](../hood-jcd10ta-v3-20261224/README.md)用于 03 型号的四片风机箱壁。已查看原商品图和上一版斜视，商品图中上部被吊柜遮住，银色材质为用户选定的示意方案。保留 2 mm 独立箱壁、顶面开口与偏置管路，不加选配外罩。正面玻璃、下片和控制标记保持原样。

## 观察与修改

| 原 v1 | 只改几何 | 正式 v2 |
|---|---|---|
| ![原版](before.png) | ![倒角](geometry.png) | ![金属](after.png) |

本机 Blender 5.3.0，同一 Cycles 棚拍、75 mm 镜头、方位 24°、仰角 12°，512 px、10 采样。四片板分别施加 0.3 mm 三段倒角、35° 边角筛选及面积加权法线，顶沿和转角产生窄高光。单独设置 #aeb2b5、金属度 1、粗糙度 0.35，箱体比原黑色更亮。每片 188 个三角面。管身继续使用金属度 0.82、粗糙度 0.34。其它 18 件生产离线数据逐件保持一致。

## 生产传递与空间

| 正面 | 斜视 | 开启 |
|---|---|---|
| ![正面](front.png) | ![斜视](oblique.png) | ![开启](open.png) |

两款烟机通过 `FURNISH_BROWSER_CHANNEL=chrome node scripts/verify/verify-model-pipeline.cjs hood-03,hood cpu`。本机报告在 verification.noindex/model-pipeline/selection-7lJBOA.noindex，附加检查在 verification.noindex/hood-03-v2.noindex。生产导出场景使用自己的照明，箱壁反射比棚拍暗。三个下载工程按对象材质槽复查四片箱壁和管身通过。将前片错误替换为管身材质的样本被独立发布器拒绝，旧版回读仍为 v1。

核对 900 × 355 × 515 mm、700 mm 管段、旋转镜像、离地与碰撞、项目往返。追加按实际底高 1282.5 mm 检查 33 个开合位置，四片箱壁固定，7 件随动网格均在原扫掠剖面内。更新本款生产几何版本，不更改方案参数。HTTP、离线独立预览及项目预览均核实 v2 和环境反射。未复核施工条件或处理原网格告警。

## SHA256

| 文件 | 摘要 |
|---|---|
| references/product.jpg | 2199984261e3add5419681b879189135b29b2a7c5cb11711b1c8f025f95a225b |
| v1/hood-03-v1.blend | f0e6d7119524a7ebb3fe0827222e2a2174d277ab93d8981e0ae44355432d10a8 |
| v2/hood-03-v1.blend | 234f27e3217bbe33e8ce19085b8b905cf4a2d437c4ccc4d26ff7515731e6c714 |
| v2/hood-03-v1.glb | 5d2bd9805e313192cd826e96c6a6d8d5f714b86c7d9abd9df5c6328a64954f39 |
| hood-03-blender-asset.js | 4363b030e5985ceb3735535967f1e127dfe08eb5818cbb1021b4710bb7c72866 |
| scripts/blender-model-hood.py | 509ba6fab58ba5ec630f1d24f8f5fb5e8cdf65287bea8733f05891d10e247fc7 |
