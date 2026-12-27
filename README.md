# Furnish

Furnish 是一款离线运行的住宅装修设计工具。从户型图开始，用同一套方案完成 2D 布置和 3D 漫游，检查家具净距与门抽开合，整理工程预算和采购记录，最后生成可打印、可在 CAD 中编辑的施工交底图册。基本设计功能无需账号或联网。

[在线体验](https://jacksparrowff2.github.io/Furnish/) · [下载桌面版](https://github.com/jacksparrowFF2/Furnish/releases/tag/v1.0) · [快速开始](#快速开始) · [导入设计师分享的项目](#导入设计师分享的项目) · [备份与迁移](#备份与迁移) · [开发与贡献](#开发与贡献)

在线版的方案保存在当前浏览器。换设备时，可导出完整项目，再在新设备上导入继续编辑。

![Furnish 当前桌面界面的二维布置、家具库和方案待办](docs/screenshots/01-2d-plan.png)

*三室两厅示例的 2D 布置。另见同一方案的 [3D 鸟瞰](docs/screenshots/02-3d-scene.png)。*

## 快速开始

| 使用方式 | 如何启动 | 方案保存 |
| --- | --- | --- |
| Windows x64 桌面版 | 从发布页下载 `Furnish-1.0-windows-x64.exe` 后双击，首次启动会解包。也可下载 `Furnish-windows-x64.zip`，完整解压到可写目录后打开其中的 `Furnish.exe`。两种方式均自带运行环境。 | 本地项目文件和磁盘历史 |
| macOS 桌面版 | Apple Silicon 用户可按指引从源码打包并启动 `Furnish.app`。公开安装包以 GitHub 发布页的附件为准。 | 本地项目文件和磁盘历史 |
| 本地服务 + 浏览器 | 安装 Node.js 24，在源码根目录运行 `node scripts/serve.cjs`，打开默认地址 `http://127.0.0.1:8765`。Windows 也可运行 `start-furnish.cmd`，macOS 可运行 `start-furnish.command`。 | 本地项目文件和磁盘历史 |
| 浏览器直接打开 | 下载或克隆完整源码目录，双击 `index.html`。无需安装依赖或启动服务，可离线体验内置户型、2D 和 3D。 | 浏览器本地缓存，可手动导入和导出项目 |

PDF 底图导入和项目正式写盘请使用桌面版或本地服务。安装、签名和打包步骤见 [Windows 桌面版](docs/DESKTOP.md) 和 [macOS 桌面版](docs/MACOS.md)。

## 导入设计师分享的项目

设计师发来一份完整的 Furnish 项目，里面有同一户型的「浅色沙发」和「灰绿沙发」两套方案。可以用 [三室两厅示例项目](docs/examples/three-bedroom.furnish.json) 跟着操作。在 GitHub 文件页点击下载原始文件，将它保存为 `three-bedroom.furnish.json`。

### 1. 选择项目文件

打开 Furnish，点击顶部「项目前置」，再点「导入项目文件」。在系统文件选择窗口中选中下载的 `three-bedroom.furnish.json` 并打开。

![项目前置页面，橙框标出导入项目文件按钮](docs/screenshots/import-01-entry.png)

### 2. 核对预览并导入

核对项目名「三室两厅设计示例」、平面缩略图和 **2 份设计方案**。展开「查看文件中的全部方案与历史记录」可核对名称。确认后点击「导入并打开」。如果弹窗提供「恢复到现有户型」选项，首次练习可保持未勾选，以独立户型导入。

![项目导入预览展开了浅色沙发和灰绿沙发，橙框标出导入并打开](docs/screenshots/import-02-preview.png)

### 3. 切换方案并保存

进入「设计与校核」，在画布左上方的方案下拉框切换「浅色沙发」和「灰绿沙发」，可以看到客厅沙发的颜色变化。点击「3D」查看同一方案的空间效果。在桌面版或本地服务中按 `Ctrl+S` 或 `⌘S` 保存，并查看顶部保存状态。

![导入后的设计与校核界面，橙框标出已选灰绿沙发的方案下拉框](docs/screenshots/import-03-switch.png)

设计师可通过「更多 → 项目备份与附件 → 导出完整项目」生成这个文件。若收到的是 Furnish 的「方案成果」HTML，先在报告中点「下载可编辑项目」，再按上面的步骤导入。若收到的是普通 DXF、图片或 PDF，请走「项目前置 → 新建项目」的图纸导入流程。

## 从户型到交付

1. **项目前置**。从内置户型开始，或新建项目导入自己的图纸。DXF 支持正交墙中心线和闭合墙体轮廓，也可用图片或 PDF 作底图，标定比例后描图。核对墙型、门窗和实测尺寸，确认原始结构，再做拆改。已有设计可通过「导入项目文件」继续编辑。[DXF 导入指南](docs/DXF-IMPORT.md)
2. **设计与校核**。在 2D 画布布置家具家电，按毫米调整尺寸、离地高度和净距。在 3D 鸟瞰或漫游中查看同一方案的材质、照明及开合效果。可配置定制柜体、吊顶、灯具、开关和插座，并用「空间核对」定位占墙、越界、重叠及开启冲突等待核对事项。保存命名方案后，可比较布置与预算，在「工程预算与采购」中维护预算条目、订单、到货和实付记录。[柜体设计](docs/CABINET-DESIGN.md) · [电气点位](docs/ELECTRICAL-PLANNING.md) · [照明规划](docs/LIGHTING-PLANNING.md)
3. **出图交付**。预览十张施工主图及相关明细，逐页处理待确认项，再导出毫米单位的 CAD DXF，或导出 A4 横向 HTML 图册并打印为 PDF。还可单独生成方案成果、平面图片和报价 CSV，或从桌面版导出可离线浏览的交互式 3D 演示。[施工交底图册](docs/CONTRACTOR-DRAWINGS.md) · [方案讲解](docs/PRESENTATION.md)

导入图纸后，墙型和缺失标高需结合现场复尺确认。现场安装条件、管线走法和施工做法须由交接方复核。预算随已录入的单价、工程量和损耗计算，待询价项目可继续补录。

## 备份与迁移

- **日常保存**。桌面版和本地服务会自动保存。按 `Ctrl+S` 或 `⌘S` 可立即保存已应用的修改，顶部保存状态可查看实际路径及写入结果。
- **迁移一个户型**。在「更多 → 项目备份与附件」导出完整项目，再到目标电脑的「项目前置 → 导入项目文件」核对并导入。完整项目包含当前布置、该户型的命名方案、历史记录、家具库和附件。
- **迁移已登记的项目文件夹**。如果项目使用私有运行模型或其他随项目存放的资源，保留整个项目目录。复制后，通过左上角项目菜单的「打开项目文件夹」重新登记。

[项目目录与登记](projects/README.md) · [本地保存与历史恢复](docs/REPOSITORY-SAVES.md) · [公有模型与项目资产](docs/PROJECT-ASSET-BOUNDARIES.md)

## Blender 与 Codex

- **Blender**。可导出当前 3D 场景的 GLB，或安装 Blender 后通过本地服务使用场景同步与 Cycles 渲染。[Blender 同步](docs/BLENDER-SYNC.md) · [渲染说明](docs/BLENDER-RENDER.md)
- **Furnish MCP**。连接正在运行的桌面版后，可让 Codex 读取方案、调整布置、执行空间核对及导出成果。[连接指南](docs/MCP.md)
- **Furnish × Blender 插件**。为固定型号家具和家电提供参考图测量、Blender 建模和生产资产验证流程。[插件说明](plugins/furnish-blender/README.md)

## 开发与贡献

界面改进参考[桌面交互与界面设计规范](docs/UI-DESIGN-STANDARD.md)和[分阶段改进计划](docs/UI-IMPROVEMENT-PLAN.md)。两份文档区分目标体验与当前已实现能力。

网页入口为 `index.html`，前端使用原生 SVG 绘制平面、Three.js 绘制三维，无需前端构建。浏览器和 Node.js 共用 `src/core/` 中的设计、产品和几何规则。桌面入口在 `desktop/`，维护脚本和回归测试分别在 `scripts/` 和 `tests/`。

使用 Node.js 24 从源码启动 Electron：

```sh
npm ci
npm run desktop
```

提交改动前，阅读仓库维护约定，保留旧项目读取和离线直接打开的兼容性，并按影响范围运行增量验证。涉及加载机制时，分别验证本地 HTTP 和离线 `file://`。浏览器验收需先安装 Chromium（`npx playwright install chromium`），再用 `node scripts/verify-browser.cjs --list` 查找用例。

[维护约定](AGENTS.md) · [架构](docs/ARCHITECTURE.md) · [扩展指南](docs/DEVELOPMENT-GUIDE.md) · [验证脚本](scripts/README.md) · [改进记录](docs/IMPROVEMENTS.md)

## 许可

本项目从 [原版 Furnish](https://github.com/oxomkbk/Furnish) 延续开发，采用 [MIT 许可证](LICENSE)。第三方依赖的许可随 [vendor 目录](vendor/) 中的对应组件提供。
