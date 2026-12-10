# Furnish 桌面版

2026-11-13：新增 macOS arm64/x64 原生打包和 `.command` 入口、`.app` 外工作目录、Mac 编辑菜单及关窗后 Dock 重开。Mac mini 24GB 的环境准备、迁移和待实测项见 [macOS](MACOS.md)；本页其余 Windows 路径仍指 Windows，macOS 实机尚未执行。

2026-11-07（图标）：正式EXE、窗口、桌面和已固定任务栏入口统一使用暖陶色户型标识，打包自动写入八档原生ICO资源。源SVG、重建入口、本机备份及验证见[应用图标](DESKTOP-IDENTITY.md)。

2026-11-07：桌面退出排查新增本机有界生命周期日志（`.local/desktop-runtime/events.jsonl`），并修复可选MCP桥启动失败会关闭已加载窗口的路径。用户约5分钟3D自退出尚未复现；实际415秒隔离测试、系统卡死记录与部署范围见[排查记录](validation/desktop-exit-20261107/README.md)。

桌面版提供独立窗口和自带的 Electron 45.0.0 运行环境。Windows 解包后双击 `Furnish.exe`，无需另装 Node.js 或浏览器，运行不需要联网。打包入口支持 Windows x64 和 macOS arm64/x64，须在目标系统用对应架构依赖原生打包；这仍是使用 Chromium 内核的桌面程序。

2026-10-31：Ctrl+S立即保存当前已应用方案；未保存修改最迟1分钟自动保存。顶部保存状态显示未保存／保存中／最后成功时间，点击可立即保存或查看路径和失败原因。每次编辑仍即时写恢复缓存；编辑窗口草稿需先点击其应用／保存设计。切到后台不立即写正式文件，关闭时的原保存保护保留。

2026-10-31（自动后台更新）：本机代码或已发布模型变化后，保存前自动检查并在原端口接替后台，保留当前窗口、编辑与撤销，不强制刷新页面。有渲染任务、代码未完整就绪或文件冲突时延后／提示并保留待保存内容。更新进程继承后台归属，退出只关闭本桌面拥有的服务；借用服务保持。详见[自动更新与数据版本](REPOSITORY-SAVES.md#2026-10-31后台自动更新与工作区版本)。

## 本机使用

已打包的本机入口是 `release/Furnish-win32-x64/Furnish.exe`。也可双击仓库根目录的 `start-furnish-desktop.cmd`。必须保留整个程序文件夹，不能只移动 EXE。

默认打包生成旁边的 `furnish-desktop.json`，其中 `root` 指向本次打包的源码目录。桌面版直接加载该目录中的正式网页和 `scripts/serve.cjs`，所以本机继续更新源码即可使用新功能。窗口标题以 Furnish 开头；菜单可以打开工作目录、在浏览器打开同一服务、刷新和全屏。

桌面版与原浏览器版共用本地服务选择的正式文件（未设置时为 `projects/workspace.furnish.json`，可在“顶部“已保存／未保存”状态按钮 → 保存位置与历史备份”修改）及恢复副本；Blender 配置及输出仍在原工作目录。保留原项目格式、原子保存、文件锁、版本冲突保护和 `mutate()` 撤销链路。修改保存位置时复制并保留源数据，不覆盖目标已有的不同项目。

Chrome／Edge 的缓存不由桌面版直接读取。如果尚有仅存在浏览器缓存的编辑，先用原来的 `start-furnish.cmd` 在原浏览器保存到文件，或导出项目后在桌面版导入。桌面版缓存独立存放在 `%APPDATA%/Furnish/desktop/<工作目录哈希>`；不同目录互不混用。首次打开没有桌面缓存时仍使用原来的文件优先和恢复副本规则。

同一工作目录重复启动会激活仍有效的已有窗口。窗口已关闭且后台正在退出时，新的启动请求会合并为后端清理完成后一次重新启动，不再访问已销毁窗口。同目录本地服务已经运行且代码相同时直接复用；后端代码变化沿原启动脚本的指纹协议重启。其他目录或其他程序占用端口时明确报错，不连接错误的设计文件。默认端口仍为 8765，`FURNISH_PORT` 可指定其他固定端口。

新版服务提供独立恢复线程。主线程无响应时，再次启动浏览器入口或重新启动桌面版，会在验证本目录、原端口及实例令牌后，连续两次探测主线程；均超时才结束该服务自身并恢复原端口，保持原浏览器来源及缓存地址。恢复记录在 `.local/server-runtime`，不写入项目。正常服务不被强制重启；其他目录、其他程序和缺少有效恢复记录的旧版服务不会被自动结束。全进程挂起或恢复线程也失效时仍需手动关闭原服务。强制恢复无法补回尚未完成的请求；已有项目原子保存、锁与恢复副本机制继续负责磁盘一致性，不承诺保留未写入编辑。

### 关闭、退出与刷新

关闭窗口、退出应用或从“视图 → 刷新”（macOS `⌘R`，Windows `Ctrl+R`）时，桌面版先等待原保存流程，写入成功后自动继续。文件冲突、保存失败或等待超过 20 秒才提示。选择保留恢复缓存后退出或刷新，须先确认最新快照已写入缓存。重开时按原规则恢复编辑或提供“本机恢复副本”。开发者工具直接重载和页面导航仍由页面的 `beforeunload` 拦截未保存改动。

桌面版自己启动的服务随应用退出关闭，已有且被借用的浏览器服务保留。从桌面菜单打开的浏览器若依赖桌面托管服务，退出桌面版后需使用原启动脚本重新启动服务。两个窗口同时编辑仍会触发原有修订冲突保护，不自动合并修改。

窗口通过保存检查并关闭后，桌面 MCP 断开剩余连接。桌面拥有的 HTTP 服务允许未结束的响应继续传输 1 秒，随后关闭仍在等待的连接。生命周期日志记录退出清理开始、MCP 关闭和清理结束，便于区分保存等待与后台退出延迟。

## Codex MCP 连接

按 `Alt` 显示桌面菜单，使用“**MCP → 注册并连接 Codex（MCP）**”，或双击 `connect-codex.cmd` 一次完成注册与启动检查。连接成功后默认启用本机“启动时检查 Codex 注册”，可从同一菜单关闭。已有绑定、工具限制和禁用状态均保留；该功能不修改装修方案。Codex 管理 stdio 进程，Furnish 管理桌面端点；已经打开的 Codex 聊天若仍只见旧工具，需在 Codex 重载 MCP。详细行为见[MCP注册与启动](MCP.md#注册与启动入口)。

## 日常调试优先入口

专用 MCP 可读取和修改当前桌面方案，提供复制、家具位置／尺寸和生产空间核对，沿原撤销／保存链路。工具、版本条件及接入方法见 [MCP 使用说明](MCP.md)。

优先从桌面快捷方式启动的 Furnish 复现问题和做最终目视验收。先通过“帮助 → 关于 Furnish”核对工作目录，再通过顶部保存状态核对正式文件位置及当前方案。正式窗口以只读检查为主；面板展开状态、缩放等本机偏好可与浏览器不同，两端不应同时编辑同一方案。

本机包的 `furnish-desktop.json` 指向源码目录，因此修改该目录的网页脚本、样式或资产后，在桌面窗口刷新即可加载。开发者工具位于“视图 → 开发者工具”。修改后端后通过原启动协议重启服务；修改 `desktop/` 壳代码或 Electron 运行时则需更新打包文件并重启，单独刷新页面不会更新 `resources/app` 中的副本。

涉及布置编辑、保存、导入或恢复的验收，先复制顶部保存状态显示的当前正式文件，再用同一打包 EXE 及 `FURNISH_DESKTOP_ROOT`、`FURNISH_DESKTOP_PROFILE`、`FURNISH_PORT` 指向独立源码／设计副本、缓存和空闲端口。复用 `scripts/verify-desktop.cjs` 的隔离方式；该脚本默认复制仓库 `projects/workspace.furnish.json`，也可用 `FURNISH_TEST_PROJECT` 指定外置正式文件，原文件散列在验收前后核对，所有修改只写入副本。EXE默认共用本机配置路径发现，也接受命令行显式路径。复现当前用户方案时不复制指向正式保存目录的 `.local/storage.json`，不清理用户缓存或覆盖正式文件来制造一致。

桌面优先不取代按改动范围执行的 HTTP／断网 file:// 兼容验收。尤其修改加载机制时仍须实际验证两个入口。

## 2026-11-06：启动目录故障恢复

本机原桌面目录在加载应用代码前以`0x80000003`退出，重启Windows无效；原始Electron的`--version`同样失败，而Node模式正常。独立官方45.2.3在项目目录仍失败；复制到D盘正常继承权限的独立目录即可正常查询版本。随后将原45.0.0桌面整包复制到`D:\1601装修\Furnish程序\Furnish-win32-x64`，相同EXE哈希`8E84549B05D27D444DA2957653200D1E0AC287EFF0FC5722B92835B9E0821A59`的打包应用通过隔离真实桌面检查。证据指向原启动目录／权限环境；未进一步确定具体ACE，因此不将虚拟显卡或应用层代码认定为根因。

随后已确认具体原因为仓库SACL中可继承的Low Mandatory Level（S-1-16-4096），原EXE继承后新进程以Low运行，无法创建沙箱窗口站；D盘同文件Low／Medium往返复现。源码与MCP启动、打包增加只读完整性检查。标签写入者及时间缺少审计，不归因于Playwright安装或某次Codex更新。完整证据与预防见[低完整性复盘](../projects/1601/archives/validation/desktop-integrity-20261106/README.md)。

恢复保留原包、桌面缓存、源码工作目录及D盘正式保存路径，不关闭沙箱、不修改驱动、不重置项目ACL。快捷方式原件及旧目标保存在`.local/desktop-recovery-20261106`，桌面快捷方式改指向D盘整包。正式MCP读取和截图已确认原方案恢复、保存状态为saved。用户最新缓存沿原恢复链保存，不用旧仓库示例文件覆盖。

源码启动脚本与MCP启动探针共用`scripts/launch-desktop.cjs`的路径选择：显式路径优先，其次`FURNISH_DESKTOP_EXE`，其次本机`.local/desktop-executable.json`的绝对`executable`，再使用原标准打包位置。损坏或不存在的本机配置明确失败，不静默启动另一个包。配置只在本机保存，不进入项目JSON；源码cmd入口使用本机Node，整包EXE仍不需要Node。打包文件清单包含新脚本。可移动程序目录，但必须保留整个运行时并确认`furnish-desktop.json`仍指向正确源码；不把本机D盘路径提交为其它电脑默认值。

增量检查：`test-desktop-executable`、`test-codex-mcp-registration`通过；`test-entry-structural-drag-desktop`使用迁移后的原45.0.0包、隔离源码／缓存／项目通过，确认sandbox=true、contextIsolation=true、nodeIntegration=false及真实鼠标／保存／刷新。报告`verification.noindex/desktop-verification/entry-structure-mXxHRO/result.json`。未运行全量桌面验收或系统权限修复。

## 浏览器入口保留

- 原 `start-furnish.cmd` 和 `node scripts/serve.cjs` 保持可用。
- 直接打开 `index.html` 保留离线二维／三维、本地缓存和手动导入导出；原来需 HTTP 的 PDF 导入及仓库保存仍需本地服务。
- 导出 JSON、项目、CSV、SVG／PNG 继续使用原网页逻辑，桌面版使用原生保存对话框。打印仍由 Chromium 提供。
- Blender 接口沿用正式服务，仍需要用户另行安装 Blender；桌面运行时不包含 Blender。

### 导出交互式演示

编辑完成后，打开「出图交付 → 其他导出 → 导出交互式演示」，在桌面的保存对话框选择 ZIP 位置。文件采用点击时画布上的当前方案，包括已经应用、正在等待自动保存的修改。接收者解压后打开 `Furnish-demo/index.html`，可离线浏览、漫游和体验门抽开合。演示属性只读，刷新会恢复导出时的开合状态。

## 重新打包与迁移

### 双平台下载包与 Release

Windows x64 同时提供单文件 `Furnish-1.0-windows-x64.exe`。双击后，首次启动将便携运行环境展开到 `%LOCALAPPDATA%\Furnish\Standalone\1.0.0\Furnish-windows-x64` 并打开应用。之后直接复用该目录，默认方案保存在其中的 `projects/`。首次启动的时间包含解压。EXE 未做 Windows 代码签名。

从已验收的 Windows 便携 ZIP 构建单文件入口。Windows 自带的 .NET Framework C# 编译器负责嵌入整个 ZIP。

```powershell
node scripts/package-windows-standalone.cjs release/Furnish-windows-x64.zip release/Furnish-1.0-windows-x64.exe
```

`.github/workflows/desktop-release.yml` 在 `main` 更新时生成 Windows x64 便携 ZIP。手动运行或推送 `v*` 标签时，在 `macos-15` Apple Silicon runner 上同时生成 macOS 便携 ZIP 和 `Furnish.dmg`。两个作业都从 ZIP 解压并启动桌面程序。当前版本还会挂载 DMG，复制目录并启动验收。Actions 构建产物保留 14 天。标签与 `package.json` 版本匹配且两个作业通过后，流程一次发布两个 ZIP、DMG 和 `SHA256SUMS.txt`。发布名用 `1.0`，Git 标签用 `v1.0`，应用内部版本用 `1.0.0`。已存在的 Release 拒绝覆盖。

下载后须完整解压再运行 Furnish.exe。便携包提供公开的离线运行资源。继续原方案请先从旧应用导出完整项目再导入。Windows 包未做代码签名；macOS 包使用 ad-hoc 签名，未经 Apple 公证。便携包解压即用。自动流程覆盖桌面后台、程序版本和原生 2D 启动。

如果标签已经推送但发布作业未完成，可在主分支手动运行工作流并填写现有的 `release_tag`。工作流从指定标签检出源码，使用主分支的打包流程重新验收，标签仍指向原提交。若某个平台已先行公开，可从成功的构建作业下载另一平台的 ZIP，核对文件哈希后将该 ZIP 和相应校验文件追加到原发布。

首次准备开发依赖需要联网，已有完整依赖后打包仅复制本机文件，不改写网页源码，不引入网页构建过程：

```powershell
npm ci
node node_modules/electron/install.js
npm run desktop:package
```

`npm run desktop` 使用已安装的 Electron 从源码启动。本机生成物被现有 `output/` 忽略规则排除，不提交大体积运行时。

打包拒绝覆盖已有目录，防止覆盖其中的用户设计。重打包时选择新路径：

```powershell
node scripts/package-desktop.cjs --out release/Furnish-next
```

发布或复制到其他电脑时生成独立便携目录：

```powershell
node scripts/package-desktop.cjs --portable --out release/Furnish-portable
```

换电脑迁移当前户型时，在旧电脑打开「更多 → 项目备份与附件」，导出完整项目。文件包含当前布置、该户型的全部命名方案与历史记录、家具库及附件。其他户型分别导出。新电脑使用「项目 → 导入项目文件」，核对预览中的方案数量和名称，再点「导入并打开」。如果同一自定义户型已存在且基线相容，可以在预览中勾选恢复到现有户型。仅需交换当前布置时，在「出图交付 → 其他导出」选择 JSON。自动保存的整个工作区 `workspace.furnish.json` 沿保存位置和恢复入口处理。

迁移已登记的完整项目时，把项目目录复制到新电脑，从左上角项目下拉菜单选择「打开项目文件夹」登记并打开。首次启动后核对户型、命名方案和历史。精修 Blender 工程和其它本机绝对路径在新电脑重新登记。旧版的未登记整库可按现有存档和备份流程迁移到程序默认的 `projects/`。详见 [项目登记和换机](../projects/README.md#登记或换机)。

普通本机包含 `root` 路径，移动到其他电脑后不会静默回退到空设计；路径不可用时明确报错。使用便携打包方式或明确修改 `furnish-desktop.json` 的 `root`。

### 仅运行便携包

用目标平台及架构的 Electron 打包。macOS 本机输出用 `.noindex` 后缀：

```sh
node scripts/package-desktop.cjs --portable --with-project 1601 --runtime-only --out release/Furnish-runtime.noindex
```

此选项保留程序、离线生产模型、材质、商品档案和参考图，省去 `projects/1601/assets/models/` 内的 `.blend`、`.blend` 数字备份及发布 `.glb`。档案仍保留建模文件的来源路径，查阅或重建这些文件时使用本机项目档案。主程序中的场景 GLB 导出继续使用离线生产模型。`--portable` 单独使用时只打包程序资源。加 `--with-project 1601` 可带上该项目的模型档案。两种便携包都从新目录启动，通过原项目导入入口接续设计。

## 验证与边界

`node tests/test-desktop.cjs` 检查目录解析、导航限制、服务复用／关闭、端口冲突及拒绝覆盖打包。`npm run verify:desktop` 启动真实打包 EXE，在 `verification.noindex/desktop-verification/` 创建独立源码／设计／缓存副本，验收恢复、编辑、键盘撤销重做、保存、导出、WebGL、打印、HTTP 浏览器共享、直接 file:// 与退出重启。可通过 `node scripts/verify-desktop.cjs <EXE路径>` 指定其他包。 默认跳过窄屏检查。使用 `npm run verify:desktop -- --narrow` 开启 390 px 内容宽度的溢出检查和截图，也可用 `node scripts/verify-desktop.cjs --narrow <EXE路径>` 同时指定程序。脚本检查源设计哈希，绝不把验收编辑写回原工作区。

页面使用隔离上下文和渲染器沙箱，不启用 Node；网页继续通过原同源 HTTP 接口读写。外链交给系统浏览器，阻止 file/javascript 等外部导航。本机页面请求直连，不依赖系统代理。桌面壳不暴露任意文件读写或执行命令的桥接接口。依据 [Electron 安全说明](https://www.electronjs.org/docs/latest/tutorial/security) 和[手动分发方式](https://www.electronjs.org/docs/latest/tutorial/application-distribution)。

当前交付为未签名的便携文件夹，未提供安装器、自动更新或文件关联。不能保证系统不会对未签名程序显示来源提示。只验证实际执行的流程；物理打印机、完整 Blender 渲染、所有模型编辑器和其他 Windows 架构不属于本次桌面专项的全量验证。

2026-10-28 窗口生命周期专项：`node tests/test-desktop-lifecycle.cjs` 覆盖生产监听器的销毁／异步加载竞态；`node tests/test-desktop-native.cjs` 使用独立缓存与临时页面，以可控的后端延迟验证真实 Electron 单实例激活、关闭期间重复启动及原生 relaunch。后者需要本机 Electron 和回环连接；结果存于 `verification.noindex/playwright/desktop-lifecycle-*/`。详见 [验收记录](validation/desktop-lifecycle-20261028/README.md)。


## 2026-11-17：聚焦搜索中的测试应用副本

macOS 的 test-artifacts 新建运行目录追加 `.noindex`，保留失败证据时也避免 Spotlight 收录测试应用；默认 Mac 打包目录改为 `release/Furnish-darwin-<arch>.noindex`。启动器优先新路径，兼容已有正式安装的旧路径。显式 `--out` 不改写调用方路径，Mac 测试／临时打包及备份必须放在 `.noindex` 目录内；只有正式安装入口供日常搜索。清理旧副本时先检查 Applications 链接真实目标与运行进程，只删除闲置应用包，保留项目、缓存、报告和回执。迁移正式应用时保持包旁 `furnish-desktop.json` 指向原工作目录，并同步更新 Applications 与 Dock 入口。Spotlight 旧结果消退取决于系统索引刷新，不以 mdfind 空结果宣称 UI 已验收。
