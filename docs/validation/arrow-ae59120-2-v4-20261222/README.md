# AE59120-2 v4 溢水连接复核 · 2026-12-22

依据用户两张商品细节图和本地同款档案。原图、源工程和运行网格保存在项目 1601。安装图显示提篮后有明显直段及锁母，杯体侧后的主排先转弯再竖直下落，另一条细管从上弯头回到盆壁。旧版缺少回管，且根据透视缩短的投影估算了横管。新偏距 175 mm 仍为估算，详见[型号记录](../../SINK-DRAIN-ARROW-AE59120-2.md)。

|相同安装基准侧视 v3|v4|
|---|---|
|![旧](before.jpg)|![新](after.jpg)|

1. 轮廓阶段对照横管、弯头和下垂段。初稿软管本身约 507 mm，超过标称长度，废弃。
2. 结构阶段斜跨盆底，端面至方口中心约 432 mm。初稿接头背部与开孔旁板件相交，改为阶梯背壳。方口仍对中，蓝垫沿斜壁收口。局部视图隐藏其他家具。
3. 材质沿用原 PVC、透明杯和密封垫。仰视检查锁母、蓝垫及内芯，未改变透射算法。照片不能确定接头背部和软管最小弯曲半径。

![斜视](angle.jpg) ![仰视](under.jpg)
![生产回读](installed.jpg) ![局部](joint.jpg)

Blender 5.3.0 独立发布校验，HTTP 与离线文件生产 GLB 各回读 36 个配件部件。座径 110，杯底落差 243.5 mm。检验回管和接头与盆壁的三角面相交、方口与开孔中心、密封面斜率及孔心射线。方案的开孔按生产板件计算。未复核施工密封、工具空间或地排位置。

## SHA-256

```
28f9fade62dc4c1c911c1b749afb7ce9a769c5ed1b6dd8cd31f54e8a9c65be75  scripts/blender-model-arrow-ae59120-2.py
3553a3c56f2b60bbd029cfb3caf68889b4601dd105e0e607eae984b5b154888d  codex-clipboard-9ce1bf3f-51df-4f12-9cbf-066a16d2548d.png
2c0873e4cea8d1ca899b98376881ec20c1a0a41915eb06e04956ac11a686d3fb  codex-clipboard-c4fa405d-e5dd-43a8-a958-d02c38d0d9d4.png
e383243f7d389eb09e0e3c3cff39297e6902a7bc1dd1b299e573626e2fbb59aa  v4/arrow-ae59120-2-v4.glb
41b6bca727550ba0bae93396fa56c16d3105780fa5c51c94b70188f72796eeb0  v4/arrow-ae59120-2-v4.blend
455a2cfa4af6d79737b87cdfa24f9a326a42bdf41adae06b3748dd2a1a6ffa4e  kit/arrow-ae59120-2-v4-kit.glb
e56878a5278d1cfbf2cb82cddc1799cd369ec83ba561faa4bee6bed2570acfe8  kit/arrow-ae59120-2-v4-kit.blend
09df338e1069cf8e49aaf7e59f22e1ee2f2cfe201616040b3e963a04f071411f  v4/arrow-ae59120-2-blender-asset.js
```

## v5 兼容复验

v4 竖排套用到洗衣柜后碰到小厨宝，v5 另存收拢波纹管及尾件，按宿主互斥显示。750 的 36 个部件与 v4 逐项一致，HTTP 和 file:// 重新导出并回读。洗衣柜按柜内实体复核，恢复 340 mm 收拢落差后尾件不再相交。

```
f3a99012a6e6c9fed4e6fab51bff4422de8dc36b7f2639f7e49c3186fa329d53  scripts/blender-model-arrow-ae59120-2.py
455a2cfa4af6d79737b87cdfa24f9a326a42bdf41adae06b3748dd2a1a6ffa4e  arrow-ae59120-2-v5-kit.glb
5d695ee700d1ca9ba330492d58c8b6b32e2c9c66bd6bba258eba2aa9af3ffd21  arrow-ae59120-2-v5.glb
```
