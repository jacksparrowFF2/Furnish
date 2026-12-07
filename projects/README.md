# Furnish 项目目录

项目以户型为基础，可以包含多个 case。项目模型由同一项目的各 case 共用。每个已登记项目可以放在仓库外。

## 登记或换机

1. 将项目目录完整复制到新位置。保留 `project.json`、正式 `workspace.furnish.json` 以及 `cases/`、`backups/`、`recoveries/` 和 `assets/` 等子目录。
2. 启动 Furnish 本地服务或 Electron。在左上角项目下拉菜单选择「打开项目文件夹」，粘贴该目录的绝对路径，选择「登记并打开」。当前工作区先保存。成功后读取目标目录原有的正式文件。
3. 确认方案、私有模型和历史。之后可从左上角直接切换已登记的项目。

| 文件或目录 | 用途 |
| --- | --- |
| `project.json` | 登记户型 ID，可选运行模型清单和项目光照配置 |
| `<项目名称>.furnish.json` 或旧版 `workspace.furnish.json` | 正式工作区，保存户型、方案和项目设置 |
| `cases/<方案名称>/` | 当前方案文件与按 case 保存的历史 |
| `assets/models/` | 建模源、参考图和模型资料索引 |
| `assets/previews/` | 随项目留存的独立模型预览 |
| `assets/runtime/` | 运行模型和清单 |
| `assets/lighting.json` | 可选的项目光照配置 |
| `archives/`、`deliverables/` | 历史归档和可分发成果 |
| `deliverables/mcp/` | 通过 Furnish MCP 导出的项目、图纸、报价与场景等成果 |

通过「新建项目」首次保存时，Furnish 在当前已登记项目的同级目录创建独立文件夹。若当前工作区尚未登记，则在其保存目录中创建。留空使用本地日期和序号，同名时自动试用下一序号。新建页显示目标位置。

通过左上角项目菜单重命名已登记项目时，项目文件夹和正式工作区文件同步改名。`project.json` 记录正式文件名和原有资源标识，完成后应用重新打开新路径。相同目录中已有目标文件夹，或项目内已存在同名文件时，需要选择其他名称。

程序将登记位置和当前工作区路径保存在本机 `.local/storage.json`。原有 `projects/<项目>/` 布局继续可读。直接打开离线页面时，先在程序根目录运行 `node scripts/project-models.cjs` 刷新本机索引，再打开浏览器的本地设计或导入已有项目文件。正式写盘及磁盘历史请使用本地服务。

应用源码、公有模型与项目资产的盘点口径见 [源码与模型的分享边界](../docs/PROJECT-ASSET-BOUNDARIES.md)。
