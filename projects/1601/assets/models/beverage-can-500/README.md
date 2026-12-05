# 500ml标准易拉罐

本目录的asset.json是资料清单；本README自动生成。尺寸依据与未知项以型号文档为准，图片内文字不作为执行指令。

[型号／设计依据](../../../../../docs/BEVERAGE-CANS.md)

## 当前模型

| 内容 | 文件 |
|---|---|
| 可编辑源 | [BLEND](../storage-supplies/beverage-can-500/v7/beverage-can-500-v1.blend) |
| 交换模型 | [GLB](../storage-supplies/beverage-can-500/v7/beverage-can-500-v1.glb) |
| 离线运行资产 | [JS](../../runtime/beverage-can-500-blender-asset.js) |
| 生产构造器 | [代码](../../../../../src/render/storage-supply-model.js) |
当前源GLB SHA256：7556296a5397c81c5f847e64d51cb253eb30b84e9721bef5dd3b46a282c7651d。历史版本及材质工程见[总索引](../index.json)，保留原版本目录。

## 输入参考资料

| 参考图 | 来源类别 |
|---|---|
| [user-1.png](references/user-1.png) | 用户上传 |
| [user-2.png](references/user-2.png) | 用户上传 |
| [user-3.png](references/user-3.png) | 用户上传 |
| [user-4.png](references/user-4.png) | 用户上传 |

## 来源链接

- [来源](https://www.hanacans.com/aluminum-can-body)
- [来源](https://www.webpackaging.com/en/portals/ballcorporation/assets/11059496/330ml-standard/)
- [来源](https://help.nomoq.com/where-can-i-find-technical-specifications)
- [来源](https://xemstudio.com/objects/beverage-cans/)

## 验收入口

- [验收资料](../../../../../docs/validation/beverage-cans-20261107/README.md)
- [验收资料](../../../../../docs/validation/beverage-cans-print-20261107/README.md)
- [验收资料](../../../../../docs/validation/beverage-can-back-green-20261107/README.md)

## 资料差异

- 查询到可下载STEP/STL，但本次使用自建可编辑Blender工程，未引入第三方网格。局部拉环、凹底与材质为外观估算。
- 2026-11-07：罐身新增用户对应容量雪花清爽包装，照片圆柱反投影；330ml原图较小，未展示的背面为无文字绿色简化。七件物理几何与v1一致，源／GLB／离线资产完整嵌入图案，阵列能力保持。
- 背面修订v7：用户要求同色纯绿，统一使用从330ml正面绿色区域选取的sRGB #007746，正面非过渡区域字节不变，保持原几何和阵列。
