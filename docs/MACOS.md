2026-11-15 实机进展：原生签名桌面、技能/MCP、隔离保存与离线三维、WebGPU 渐进观察和 Blender 建模已通过本轮增量验收，详见[实机记录](validation/macos-native-20261115/README.md)。正式云盘数据同步及私人精修工程接入仍待完成；用户明确 Cycles 继续在 Windows 执行，Mac 不要求 Cycles 验收。下文准备期的待验项按该记录区分，不整体追认为通过。

# Mac mini 迁移与实机验证

Furnish 1.0 的 Apple Silicon 便携包发布状态见 [GitHub Releases](https://github.com/jacksparrowFF2/Furnish/releases/tag/v1.0)。下载后用 Finder 将 ZIP 完整解压到有写入权限的位置，双击其中的 `Furnish.app`，保留同目录的程序资源。便携包内置运行时，可直接离线启动。源码安装及本机工作区迁移见下文。

历史便携包使用 ad-hoc 签名，未经 Apple 公证。如果首次启动时提示开发者无法验证，可在确认下载来源和 SHA-256 后，在「系统设置 → 隐私与安全性」中对该应用选择「仍要打开」。[Apple 的打开说明](https://support.apple.com/zh-cn/102445)

2026-11-16快捷启动修复：保留Electron原文件名的Mac包及符号链接快捷入口现按实际嵌入位置找到包外配置。源码更新后，已有 `.app` 内的桌面壳也需更新并重新签名；不能仅更新网页源码。新增无root覆盖变量的真实启动验收见[修复记录](validation/macos-startup-20261116/README.md)。

2026-11-16资料采集补充：淘宝详情接口受限时的登录浏览器适配、代码入口、连接重载及验收记录见 [CN-SCRAPER-TAOBAO.md](CN-SCRAPER-TAOBAO.md)。登录配置及私人回执不随仓库迁移。

2026-11-15交接入口：Mac端AI先读 [MAC-AI-HANDOFF.md](MAC-AI-HANDOFF.md)，其中包含真实数据核对方法、完整工作区与单项目的范围区别、首次接入正式目录步骤及新增渐进WebGPU的待验点。实际路径与项目快照由用户通过本机补充提供，不写入公开交接文件。下文准备日期与计划保留为历史，不表示实机已执行。

准备日期：2026-11-13；计划实机验证：2026-11-14。目标为用户指定的 Mac mini M6 / 24GB，按 Apple Silicon arm64 路线准备，不预估该型号的实际帧率、可容纳模型量或渲染性能。当前结果是代码适配和 Windows 回归，Mac 原生签名、GUI、WebGL 与 Blender 仍待实测。

## 首次准备

在 Mac 的用户可写目录克隆仓库，例如 `~/Documents/GitHub/Furnish`。保留现有 Windows 电脑及其正式设计文件，先从原桌面的保存状态确认保存成功，再导出**最新完整项目**。仅存在浏览器／桌面缓存中的编辑必须先保存或导出；Git 仓库的示例工作区不一定是最新正式方案。

在 Mac 安装原生 arm64 Node.js **24.9+**、Git；需要建模时安装原生 Apple Silicon Blender（现有接口最低 4.2，优先沿用已验证的工程版本）。Codex MCP 需要新机器自身的 Codex CLI／插件配置；若暂不使用 Blender 或 MCP，可先验收布局功能。

在仓库 Terminal 中运行：

```bash
node -p 'process.platform + " " + process.arch'
# 应为 darwin arm64；若为 x64，先改用原生 Node，再安装依赖。
npm ci
mkdir -p output/mac-preflight
node scripts/doctor-macos.cjs --json > output/mac-preflight/environment.json
# 日常安装按下文配置签名后执行
```

首次依赖安装需要联网。若 `npm ci` 的 Electron 安装脚本被本机 npm 策略禁用，先按本机策略允许该依赖，再执行 `node node_modules/electron/install.js`；不要从 Windows 复制 `node_modules`。本机包内签名保护的 `local-root.json` 指向本次 Mac 源码目录，后续更新网页源码刷新即可；更新 `desktop/` 壳需用新的空输出目录重新打包并重启。

环境预检只读检查平台、Node/Electron 架构、工作目录写权限、macOS 打包工具，以及 Blender／Codex 程序发现；返回 `preflightPassed` 不代表实机验收完成。预检失败返回非零退出码；JSON 仍完整输出，便于排查。24GB 是目标机器配置，不是程序要预先申请的内存。

## 日常入口与文件位置

- 日常桌面：`npm run desktop`（开发模式另用 `npm run desktop:dev`，使用独立的 Electron 身份），或打包后双击 `start-furnish-desktop.command`。源码入口需要 Node，打包目录内的同名入口可直接使用包内运行时。
- 本地服务：双击 `start-furnish.command`，或 `node scripts/serve.cjs --open`，默认打开系统浏览器并绑定 `127.0.0.1:8765`。
- 原离线入口：直接打开 `index.html`，保留二维、三维、缓存和手动导入导出；正式文件自动保存与 Blender 服务需要 HTTP／桌面入口。
- `.command` 保持 LF 和可执行位；若通过 ZIP/文件复制丢失执行位，可在仓库中执行 `chmod +x ./*.command`。Finder 不读取交互 shell 的启动配置，入口补充 `/opt/homebrew/bin` 和 `/usr/local/bin`；nvm 等自定义 Node 路径可从已配置的 Terminal 启动。
- 便携工作区位于 `.app` **旁边**。本机包连接源码目录。`--portable` 包使用包外层目录的 `projects/workspace.furnish.json`，可加 `--with-project 1601` 随包复制已登记的私有模型。移动时一起保留包旁的程序资源和工作区。
- 桌面缓存：`~/Library/Application Support/Furnish/desktop/<工作目录哈希>`；不同工作目录隔离，区分大小写的 Mac 文件系统不会混用仅大小写不同的路径。
- Cmd+S 保存；Cmd+Z / Cmd+Shift+Z 撤销／重做。Mac“编辑”菜单在普通文本输入中调用原生编辑，在画布和编辑器中沿现有键盘／撤销链处理。关闭最后一个窗口后保留应用及其后台，点击 Dock 或再次启动可重开；Cmd+Q 才退出并关闭自己拥有的后台，借用后台保留。

## 一键更新

在 Apple Silicon Mac 主仓库的 `main` 上完成提交，暂停正式方案写入后运行 `npm run desktop:update`，也可双击根目录的 `update-furnish.command`。首次使用先按下节配置登录钥匙串与 `.local/macos-signing.json`，保持已固定的 Dock 入口和桌面 MCP 可用。命令本身不执行 Git 提交、拉取或推送。纯文档改动无需更新应用。

1. 核对主目录、提交、工作区和证书。除本地附件目录外，未提交改动会中止更新。在全新 .noindex 目录构建本机包，签名前写入提交号，运行隔离启动与签名连续性验证。
2. 独立打包便携 DMG，挂载并启动可写副本，通过后发布到 `release/dmg/`。最近两版的本机签名包及应用备份留作重试和回退，便携打包临时目录在完成后释放。
3. 通过正式窗口 MCP 核对保存状态和项目。必要时先启动已安装的版本。仅对已保存且无待写入的正式实例请求正常退出。检查旧版签名要求后安装，刷新并回读 Dock 路径及书签。启动固定入口，比对正式文件路径、项目、活动方案与家具 ID。首次安装没有旧窗口基线。
4. 验收目录位于 `verification.noindex/macos-updates/`。只读查询本次启动的文稿权限日志，无法匹配时标记未验证，仍需观察实际提示。命令不会替用户授予权限。正式复验通过后才清理旧版，详见下文。

**中断处理。** 脚本在 `.local/macos-updates/` 按完整提交号记录已通过的构建阶段，解决提示或失败原因后重跑同一命令。重复运行会复核签名与镜像摘要，已安装相同提交时跳过替换和退出，仍检查 Dock 和正式窗口。若 Dock 或项目恢复失败，先看安装器打印的备份路径和当前实体包，勿假设已回退。硬中断留下 `running.lock` 时核对其中的 PID、子进程和并行会话，确认没有活动任务后方可移走该锁。同名 DMG 没有匹配记录时先保留并核实来源，禁止直接覆盖。

### 旧版本清理

以主线提交顺序保留当前和上一已验证版本。正式实体应用始终保留，安装器的 `~/Applications/.furnish-<UUID>.noindex/previous.app` 属于被替换的那一版。只检查指定的备份目录、`release/Furnish-darwin-arm64-*.noindex` 和有记录且摘要匹配的 DMG。未满两个验收版本时保留全部。清理结果和跳过原因见当次验收目录的 `cleanup.json`。

清理会复查进程、当前用户打开的文件、Dock、启动配置和项目路径。需要长期保留的目录在顶层放置 `.keep`。遇到未知来源、签名失败、配置不符、变更文件、额外数据、外部链接或占用会保留并报告。测试目录另按[更新后清理测试副本](TEST-ARTIFACTS.md#更新后清理测试副本)逐文件核对，结果见 verification-cleanup.json。无法核实占用或回退包时先排查原因，再重跑更新。

早期没有验收记录的短哈希目录须能唯一定位到更早的主线提交，校验应用标识、签名、目录结构及每个包外文件。源码按原提交或当前主线同路径内容比对。早期独有源码须先人工独立归档到 `.local/legacy-build-files/<完整提交号>/<原相对路径>`，仅已跟踪源码与归档逐字节一致时才允许移除该副本。无版本号的历史实体备份须另有已核对的目录和 CDHash 记录。未确认的内容不按时间强删，实际留存数量可能超过两版。

## 日常版固定签名与安装

在 Xcode 设置的 Apple Accounts 中选自己的账号和团队，在 Manage Certificates 中创建或选用 Apple Development 代码签名身份。私钥留在登录钥匙串。运行 `security find-identity -v -p codesigning`，核对团队并在主目录被忽略的 `.local/macos-signing.json` 写入 `{"fingerprint":"证书的40位指纹"}`，仅存公开指纹。若设置环境变量 `FURNISH_MAC_SIGN_IDENTITY`，须与文件一致。不要提交私钥或设置全局信任。没有有效身份时停止日常打包。

固定实体路径为 `~/Applications/Furnish.app`，原仓库的工作目录与缓存键沿用。首次迁移保留旧链接和目标，后续旧包留在安装器打印的隐藏 .noindex 备份目录。只在新版验收后清理。已固定的 Dock 项由脚本同步，未固定时可从 Applications 手动拖入。若 Dock 步骤失败，先核实安装结果，再单独运行 `swift scripts/update-macos-dock.swift ~/Applications/Furnish.app`。检查 `.local/desktop-executable.json` 和 `FURNISH_DESKTOP_EXE` 是否另行覆盖启动路径。

本机包核对证书、标识 `local.furnish.desktop` 和系统生成的指定要求，拒绝按 cdhash 绑定。启动测试在隔离副本中用同一身份签署两种不同内容并比较要求。两处都未设置指纹时该测试只做临时签名启动检查。更新时旧实体包也须通过相同证书与要求检查，证书轮换前需另行核对新旧要求并安排迁移。原理见 [Apple TN3127](https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements)。

首次切换后按实际需要授权，记录弹窗请求方与资源。再用另一提交安装，核实 Dock、工作目录与同一操作是否仍提示。不要重置 TCC 或开启全盘访问。独立进程、不同资源及系统策略可能另行请求权限。

便携包命令（输出必须尚不存在）：

```bash
node scripts/package-desktop.cjs --portable --adhoc --out "$HOME/Documents/Furnish-portable.noindex"
```

打包按 [Electron 手工分发结构](https://www.electronjs.org/docs/latest/tutorial/application-distribution) 放置 `Contents/Resources/app`，更新应用及 Helper 标识，写入 Furnish 图标并执行签名与校验。仅便携包可显式使用 `--adhoc`，不承诺跨版本授权延续。签名或校验失败即打包失败，保留失败目录以便排查，不把它作为有效包继续使用；再次打包选择新路径。便携流程不含公证。首次本机启动的系统提示待实测，不通过关闭 Gatekeeper 或沙箱处理故障。

## DMG 打包与本机更新

日常更新由一键入口完成。以下分步命令仅供排查独立便携包，使用新的临时目录和镜像路径，避免占用一键入口的正式输出。

```bash
revision="$(git rev-parse --short HEAD)"
version="$(node -p 'require("./package.json").version')"
staging="release/build-${revision}.noindex"
image="$staging/Furnish-${version}-${revision}.dmg"
node scripts/package-desktop.cjs --portable --adhoc --out "$staging/Furnish-macos-arm64" &&
  bash scripts/package-macos-dmg.sh "$staging/Furnish-macos-arm64" "$image" &&
  node tests/test-desktop-portable.cjs "$image"
```

挂载 DMG 后，把整个 `Furnish-macos-arm64` 目录复制到用户可写位置，再打开目录中的 `Furnish.app`。应用使用同目录的运行资源和工作区。

本机日常版按上文固定签名与安装流程执行。安装验收完成后按 Git 提交先后在 `release/dmg/` 中保留最近两个通过验证的版本，删除此目录更早的 Furnish DMG。便携构建副本属于当次打包，可在验收后清理。

## 从 Windows 迁移

1. 从原应用导出最新完整项目，备份原正式文件、恢复副本及重要 Blender 工程；不要用仓库示例覆盖它们。
2. 在 Mac 的“帮助 → 关于 Furnish”确认源码工作目录；在顶部保存状态检查新机器实际保存位置。导入已导出的项目，保存到 Mac 用户可写目录，刷新、退出重开后核对户型、方案数量、家具数和代表性柜体／设备。原机器保持备份。
3. **不直接复制 Windows `.local/`、浏览器配置、桌面缓存或 `node_modules`**。其中存储位置、桌面 EXE、Blender 工程等可能含 `D:\…` 等绝对路径；需要的恢复文件作为独立备份保留，再按项目导入，而非整目录覆盖新机器本机配置。
4. Blender 精修 `.blend`、外部贴图及源资产另行迁移，保留源工程；在 Mac 重新登记工程位置并核对贴图。应用正式离线模型已随仓库资源提供，不能把作者机 `output/` 当成必需运行目录。
5. Mac 与 Windows 不同时编辑同一个通过云盘共享的正式文件。轮换机器时先保存并导出／提交最新成果，再在另一端读取；保留原修订冲突检查。

Blender 自动寻找 `/Applications/Blender.app/Contents/MacOS/Blender`、`~/Applications/Blender.app/Contents/MacOS/Blender`、Homebrew 及 PATH。自定义安装可在启动服务前设置 `FURNISH_BLENDER` 为**实际可执行文件**，不是 `.app` 目录。MCP 菜单或 `connect-codex.command` 复用原注册流程；CLI 不在 PATH/Homebrew 时设置 `FURNISH_CODEX_CLI`，不覆盖现有禁用／工具限制。新装建模插件需重新 `furnish_model bind` 到 Mac checkout。

现有 Cycles worker 已支持 Metal 发现、自动 GPU 失败后回退 CPU，本次没有改写渲染设备策略；Mac 是否实际启用 Metal 应以任务回执为准。普通 GUI／后台 Blender 与 DSH 的 virtual-gui 是不同能力，后者上游未实现 macOS provider，不列为本次已支持功能。

## 2026-11-14 实机清单

先跑环境预检，再从 Windows 导出的最新完整项目复制一份，专用于验收。自动验收已有隔离源码、端口、缓存与项目；不要在正式方案里试验。

```bash
npx playwright install chromium
node tests/test-desktop-macos.cjs
node tests/test-desktop-lifecycle.cjs
node tests/test-desktop-executable.cjs
node tests/test-desktop.cjs
node tests/test-blender-discovery.cjs
node tests/test-blender-render.cjs
FURNISH_TEST_PROJECT="$HOME/Documents/1601-验收副本.furnish.json" npm run verify:desktop
```

`verify:desktop` 默认寻找标准打包位置。若用了自定义输出，改用 `node scripts/verify-desktop.cjs "/自定义目录/Furnish.app/Contents/MacOS/Electron"`，同样可设置 `FURNISH_TEST_PROJECT`。`test-desktop-macos` 使用夹具检查组装逻辑，不能代替实际签名／启动；真正的签名在 `desktop:package` 执行。环境预检和实际打包也须单独成功。

| 验证项 | 明天应记录的结果 |
|---|---|
| 原生运行 | macOS 版本、芯片、24GB 内存、Node/Electron 为 arm64、打包签名校验成功、实际双击启动 |
| 原项目兼容 | 当前户型、命名方案、家具数、柜体板件／开合、设备离地和贴图正确；不发生原位置漂移 |
| 编辑与保存 | Cmd+S、Cmd+Z、Cmd+Shift+Z、复制粘贴、文本输入、刷新、退出重开、保存路径可写 |
| Mac 窗口行为 | 关窗后 Dock 重开、二次启动重开、Cmd+Q 清理自有服务、未保存关闭保护、原生文件对话框 |
| 图形与输入 | 2D/3D 切换、镜像材质／玻璃、柜门动画、鼠标右键／触控板双指滚动及拖动、Retina 缩放、窄屏 |
| 离线与导出 | 断网 file:// 2D/3D、HTTP 保存、项目往返、PNG/GLB、打印 PDF |
| 稳定性 | 当前 1601 场景连续操作 15–30 分钟，记录卡顿、首开 3D 时间、内存压力与是否持续增长；先建立实机基线 |
| Blender 建模 | GUI 自动开窗、MCP 连接、模型编辑／保存、GLB 导出回读；若测渲染，另记 Metal/CPU 回执 |

自动验收的 `output/desktop-verification/verification-*/results.json` 额外记录实际平台、架构、Electron/Chromium/Node 版本、系统内存、GPU 状态、首次切入 3D 的端到端耗时和当时的进程内存。该耗时包含页面操作和等待，不是 GPU 帧率；单次内存快照不能证明无泄漏。截图和失败详情保留在同一目录，人工补记上述触控板、长时间稳定性和建模结果。

24GB 的资源策略先沿现有按需渲染、模型缓存、预览释放及 DPR 最大 2 的实现。明天用真实方案和显示器建立基线，再按实际瓶颈调整；本次没有按芯片名称硬编码降画质、GPU 后端或内存上限。
