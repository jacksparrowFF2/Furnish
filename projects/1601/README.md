# 1601 项目

| 内容 | 位置 |
| --- | --- |
| 本机正式工作区 | `workspace.furnish.json`，由仓库的 `.local/storage.json` 指向 `projects/1601/` |
| 正式工作区的整库备份与恢复副本 | `backups/`、`recoveries/`。旧 case 级历史留在 `case-history/`，手工备份及旧导出归档在 `manual-backups/` |
| 原始户型 | 正式工作区中名称为 `1601` 的 `workspace.customPlans` 条目，户型 ID 为 `custom_mv37igji` |
| 当前布置 | `workspace.work[custom_mv37igji]` |
| 各个 case | `workspace.designs` 中匹配该户型 ID 的条目，当前可编辑 case 由 `workspace.activeDesigns[custom_mv37igji]` 指向。旧 case 还可能在正式目录的 `backups/`、`recoveries/`、手工备份和项目导出里 |
| 各 case 的当前文件及独立版本 | 本机 `cases/<方案名称>/current.furnish.json` 和同目录的 `history/`。方案1 的目录为 `cases/方案1 · 插座点位深化/`，目录中的 `.case.json` 记录稳定 ID。旧历史副本留在正式存储目录 |
| 自定义 OBJ 和项目专用参数化几何 | 随家具记录保存于当前布置和各 case。外部作者文件可与其它项目资产一起归档 |
| 三件旧版床品的作者工程与交换模型 | [assets/models/bedding/v2/](assets/models/bedding/v2/)，含 BLEND、GLB、OBJ 和放置记录 |
| 项目型号档案 | [assets/models/](assets/models/)，含作者工程、GLB、参考资料和索引 |
| 项目运行时资源 | [assets/runtime/](assets/runtime/)，含离线模型网格和归档参考价 |
| 模型验证工程 | [assets/validation/](assets/validation/)，存放项目专用 Blender 对比工程 |
| 项目专用建模与渲染脚本 | [scripts/](scripts/) |
| 客厅效果图与床品验收 | [客厅样板](../../docs/BLENDER-1601-LIVING.md) · [床品同机位对照](../../docs/validation/1601-bedding-visual-20261124/README.md) |

正式存档路径以应用的「保存位置与历史备份」为准。本机工作区、备份、恢复记录和 case 目录均由 Git 忽略。仓库上一级的 [旧工作区](../workspace.furnish.json) 用于复现历史和运行旧测试。新 case 在正式工作区创建，可通过 Furnish 单独导出。

项目使用的具体型号在 [现有型号索引](assets/models/index.json) 查找其作者工程、GLB、运行时 JS 和构造入口。型号资产的全部版本采用同一归属，内嵌 OBJ 随 case 保持项目归属。
