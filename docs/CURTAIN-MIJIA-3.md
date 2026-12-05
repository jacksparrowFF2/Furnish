# 米家智能窗帘 3 · MJZNCL09LM

选中布帘或纱帘，在属性中把操控方式设为「电动」，再选「米家 3」。单开仅有一片帘，向选定电机侧收拢。双开时两片同步开关。米家 3 Pro 仅用于双开，并保留已有实例的左右帘独立开合。更换型号可保留电机安装侧。站在室内面对窗帘选左装或右装。

## 尺寸与依据

- [参数图](../projects/1601/assets/models/curtain-mijia-3-motor/references/dimensions.png)标注 MJZNCL09LM，电机宽 × 深 × 高为 103 × 54 × 77 mm。生产网格以 77 mm 为完整高度。
- [外壳与安装示意](../projects/1601/assets/models/curtain-mijia-3-motor/references/installation.png)标注主壳高 55 mm，显示单侧驱动和延长挂钩。[开合模式实物说明](https://weibo.com/2/detail/5355797447185307)提供单轨单开、对开线索。
- 模型表现主壳、接缝、单侧驱动颈、套环、释放钮、配对键和指示灯。轨道、驱动接口细部、端部让位和高度搭接按图估算。安装位置可在方案中左右调整，轨道端固定点、现场净空及出线另需核对。

## 采购

2026-11-29 采集京东 SKU 100317270147 的商品页显示价 ¥535.50。其国补备案字段写 MJZNCL07LM，[参数图](../projects/1601/assets/models/curtain-mijia-3-motor/references/dimensions.png)写 MJZNCL09LM。报价映射到该商品页面作为参考，实际选项和结算待核对。采购清单按电机含拼接轨列一项。帘体沿用每米单价 × 轨道长度 × 褶倍。

完整链接和采集记录见[商品档案](../projects/1601/assets/models/curtain-mijia-3-motor/README.md)。

## 模型与复验

- Blender 5.3.0 作者预检涵盖 9 个有稳定身份的网格。固定尺寸源、离线运行资产和发布哈希见商品档案。
- 用 `node scripts/blender-asset.cjs author-curtain-mijia-3-motor <新目录>` 重建。检查外包、安装端和帘片开合后，再以 `publish-curtain-mijia-3-motor <GLB>` 发布。
- 用 `node tests/test-curtain-mijia-3.cjs` 复验单开、左右装、几何、采购区分、旧款切换及保存恢复。
- 隔离桌面复验了型号切换、右装、撤销／重做、采购参考与保存刷新。生产整链路复验通过本地服务及离线直接打开、GLB 导出和 Blender 回读，并查看了闭合斜视及单开渲染。
