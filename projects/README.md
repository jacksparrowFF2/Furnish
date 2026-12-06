# Furnish 项目目录

项目以户型为基础，可以包含多个 case。每个 case 对应一个命名的装修方案，项目模型可由多个 case 共用。使用按型号公开登记的公有模型时，case 只保存该模型的引用和实例参数。

| 位置 | 内容 |
| --- | --- |
| [1601/](1601/README.md) | 1601 确认归属的建模文件、项目专用脚本和存档位置说明 |
| `workspace.furnish.json` | 未配置正式目录时的默认保存入口，由 Git 忽略。旧真实存档放在 1601 的本机归档 |
| 应用「保存位置与历史备份」中的实际目录 | 在用工作区、正式历史备份与恢复副本。配置来自 `.local/storage.json` |
| `<项目>/cases/<方案名称>/` | 登记项目的本机案例目录，内含 `current.furnish.json` 与 `history/`。Furnish 通过目录里的 `.case.json` 找到对应方案。Git 忽略这部分私有数据 |

新项目特有的模型源、参考资料和中间交换模型按 `projects/<项目>/assets/models/<模型>/` 归档，专用脚本放在该项目的 `scripts/`。在正式保存目录内，户型、当前布置及命名方案继续用 Furnish 工作区格式保存。独立 case 文件通过已有导出入口生成，避免把一个可编辑方案维护成两份正式数据。

随项目保留 `project.json` 和可选的 `assets/runtime/manifest.json`。在新电脑安装私有项目后，本地服务会读取项目清单。要直接打开 `index.html` 使用私有模型，先从程序根目录运行 `node scripts/project-models.cjs` 生成本机索引。

整体换机时，把私有项目放到新程序的 `projects/<项目>/`。正式工作区沿 [桌面迁移步骤](../docs/DESKTOP.md#重新打包与迁移)复制。若要沿用项目内的正式文件，在新机首次启动前，把仓库 `.local/storage.json` 的 `version` 设为 `1`，`directory` 设为已复制的项目目录绝对路径。已有正式工作区时先分别保留两份文件。

应用源码、公有模型与项目资产的盘点口径见 [源码与模型的分享边界](../docs/PROJECT-ASSET-BOUNDARIES.md)。
