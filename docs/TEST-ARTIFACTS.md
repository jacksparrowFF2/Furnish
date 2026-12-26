# 验证产物目录与自动清理

验证批次、隔离方案、日志、截图和临时包默认写入根目录的 `verification.noindex/`。常用分组为 `desktop-verification/`、`playwright/`、`model-pipeline/`。新验证入口复用 `scripts/lib/test-artifacts.cjs`。预览生成器在验证副本中仍可将应用预览生成到该副本的 `output/`，随副本登记清理。

使用 `scripts/lib/test-artifacts.cjs` 的验证入口，在关闭测试应用／浏览器后调用 `job.finish(passed)`。成功或正常结束的失败验证均自动清理登记的 `disposable` 源码／资产副本；失败状态与失败报告仍保留。截图、日志、报告、项目文件必须位于未登记为 disposable 的路径。不要把整个工作区或包含方案的父目录登记为 disposable。

`job.discard('profile')` 或 `profile-<engine>` 只清理明确列出的图形／网络缓存子目录，完整保留 Local Storage、IndexedDB、Cookie 和其它配置数据，符合条件的成功批次按下文整包归档。未登记的缓存不猜测删除。`generated()` 登记的未变更生成文件仅在成功时清理，失败时保留以供排查。整目录临时夹具 `removeEntire` 仍仅在成功时删除。

Electron 的 `profile-2d-memory` 与 `profile-runtime-memory` 分别在 `2d-memory/` 和 `runtime-memory/` 下建立隔离批次，关闭测试应用后清理登记的副本和缓存，保留复制的方案及采样报告。原生启动验收使用 deferCleanup 登记两套测试工作区和各模式 profile，保留启动报告和截图。通用清理器拒绝处理含符号链接的包。

需要保留完整调试现场时设置 `FURNISH_KEEP_TEST_WORKSPACES=1`，或在该测试目录放置 `.keep`。异常终止、进程仍运行、归属锁不匹配、未知旧目录或含符号链接的目录均保留并记录原因。通用 finish 只处理本次归属明确的目录。

专项验证：`node tests/test-test-artifacts.cjs`，覆盖成功／失败清理、证据与方案保留、浏览器存储、显式保留、活动／中断锁、越界、所有权及符号链接拒绝。

## 更新后清理测试副本

`npm run desktop:update` 在正式复验后调用 `scripts/lib/verification-cleanup.cjs`，在本次 macos-updates 目录写入 `verification-cleanup.json`，记录文件数、逻辑字节数、批次和跳过原因。APFS 克隆的实际释放量可能较小。

只检查根目录及一级分组下有归属记录的成功批次，处理延后清理或清理异常的登记项。旧原生启动测试曾强制保留整个现场，仅逐批复核并有与 token 相符的 .furnish-reviewed-copies 及成功报告时例外处理。新批次尊重显式保留。失败、占用、锁定、.keep、无法确认来源或占用时保留。设置 FURNISH_KEEP_TEST_WORKSPACES=1 可停用此次历史清理。

只逐文件删除与原件 SHA-256 一致的登记源码及资产副本、登记 profile 下已知缓存文件。保留方案与备份、持久存储、未登记的签名包、日志、报告、截图、变更文件及未知内容。处理后以 .furnish-pruned 标记，避免重复处理。清理期间避免并发手动编辑测试目录。专项测试见 `node tests/test-macos-verification-cleanup.cjs`。

## 测试快照无损归档

新建批次通过 `job.workspace('workspace', …)` 初始化空的项目目录、登记 `workspace/src` 并成功结束后，`finish(true)` 自动压缩隔离副本中的大快照。延后清理的批次由一键更新完成占用检查后处理。失败、中断、恢复旧批次、显式保留和未登记工作区不参与。需要原路径继续调试时，运行前设置 `FURNISH_KEEP_TEST_WORKSPACES=1`。

范围限于测试批次的 `workspace/projects` 内 1–384 MiB 的 Furnish 工作区或项目 JSON，包括 `workspace.furnish.json`、时间戳与 UUID 命名的备份和各 case 的 `current.furnish.json`。不读取外部项目登记来定位快照。已有同名归档、多硬链接、链接路径、固定保留、后续改动或压缩无收益时保留原件。截图、报告、日志、历史压缩包和浏览器持久存储不参与归档。

归档与原件同目录。优先使用 Zstandard，旧 Node 采用 gzip。独占创建、刷盘并从磁盘解压逐字节对照，复核归属与文件状态后才移除未压缩副本。批次的 `.furnish-test-run.json` 或更新的 `verification-cleanup.json` 在 `snapshots` 中记录相对路径、SHA-256 和大小。需要恢复时在该测试目录用 `zstd -dk 文件名.zst` 或 `gzip -dk 文件名.gz`，用 `shasum -a 256 文件名` 对照回执，不覆盖已存在的文件。

专项检查运行 `node tests/test-test-snapshots.cjs`。归档仍占空间，测试证据与失败现场也会继续增长，不按日期淘汰。

## 原生启动测试包

四种启动模式全部通过并关窗后，专用清理器立即处理当次批次。它核对批次令牌、最终签名后的目录清单、应用路径、四份截图、测试快捷链接和进程占用。通过后仅删除测试副本与该快捷链接，保留 `result.json`、截图及 `cleanup.json`。验收失败、清单变化、外部链接、占用或显式保留时不删除测试包。延后批次在一键更新成功后可再次核对。没有签名后清单的历史包不自动删除。正式应用、发布目录和安装器备份仍遵循各自的保留策略。

回归检查运行 `node tests/test-native-bundle-cleanup.cjs` 和 `node tests/test-macos-verification-cleanup.cjs`。

## 浏览器目录和截图

macOS 新建的受管批次成功结束后，对直接登记的 `profile` 和 `profile-<名称>` 检查进程、打开文件、正式路径、批次锁和目录清单。包含 Local Storage 或 IndexedDB、大小在 1–512 MiB 的测试目录，用系统 Python 3 和标准库写入同级 `<目录名>.tar.gz`，包括空目录。回读每个成员核对内容、复核清单和占用，压缩有收益才移除已核实的原文件。不会单独清走数据库日志。若无法检查、遇到占用、链接、同名归档、内容变化或显式保留，则保留现场。失败、恢复旧批次和未登记目录不参与。

普通收尾在 `.furnish-test-run.json` 的 `profileArchives` 记录归档名、大小与 SHA-256 或跳过原因。延后收尾只处理带有本机制登记的批次，在对应清理报告中记录。需要继续用原目录调试时，运行前设置 `FURNISH_KEEP_TEST_WORKSPACES=1`。恢复时先用 `shasum -a 256 profile.tar.gz` 核对成功回执，再用 `tar -xzf profile.tar.gz -C 新建的空目录`。恢复的是测试文件，浏览器和系统钥匙串的跨机兼容性未验证。

普通成功批次对根目录 100,000 字节至 64 MiB 的 PNG 尝试 APFS 写时复制。每组 `.furnish-screen-index.json` 只记最近 2048 个内容哈希的路径提示。替换前核对复制内容和原文件状态，截图保留独立路径，删除索引不会丢失图片。文件系统共享块不减少逻辑大小。测试见 `tests/test-screen-sharing.cjs` 和 `tests/test-test-profiles.cjs`。

本机历史整理将部分成功批次的 `test-data.tar.gz`、`test-data-maintenance.tar.gz`、`test-backups-cleanup-20261126.tar.gz` 转成同名 `.tar.zst`，保留原始 tar 字节。旧报告仍记载迁移前文件名。用 `zstd --long=28 -dc 文件.tar.zst | shasum -a 256` 对照 `verification.noindex/compact-review/tar*.jsonl` 中的 `tarSHA256`，再单独解包到空目录。该目录还保管本次历史浏览器归档、快照与写时复制的清单，随证据保留。历史转存不在普通测试时重跑。

运行 `npm run storage:report` 查看按路径和扩展名分组的占用。保留的独有图片、失败现场、恢复数据和归档仍会增长。不要按体积或日期整批删除。

## 复验通过后的失败现场

模型整链路、浏览器用例和项目流程在新批次成功收尾后，调用 `scripts/lib/resolved-tests.cjs` 检查同组已结束的失败批次。只处理有归属标记、常规收尾已完成且失败结束早于本次开始的批次。复验不得缺项。无法核实正式路径、占用、锁和归属时保留。可用 `.keep` 或 `FURNISH_KEEP_TEST_WORKSPACES=1` 保留调试现场。不会按时间或体积淘汰旧目录。

- 模型要求设备、Blender 身份、型号、路线、类型和夹具哈希一致，两次源输入均未在各自运行期间变化，失败阶段在新报告中明确通过。仅清理生成登记里哈希相符的文档、参考图和 PDF 副本。保留模型源、场景、阶段日志、渲染对照和报告。已清理的旧批次不可继续用 `--resume`，请新开验证。
- 浏览器要求旧批次选中的用例全部在同一次新验证中通过。预览准备或监听失败还须有新预览日志。仅移除登记过的未改动 `preview.html`，保留失败截图和诊断。
- 项目流程记录脚本、旧项目夹具和截图的 SHA-256。脚本和输入一致、后续整流程通过且同名截图字节一致时，可移除失败批次里的重复画面。受 Git 跟踪的文件引用该批次或现场有 Markdown 记录时跳过。保留独有截图和通过批次的原图。没有截图登记的旧批次不自动处理。

在已处理批次内查看 `.furnish-resolved.json`，按 `success` 找到同组复验批次，按 `files` 查对应相对路径。原失败状态保持不变。测试见 `node tests/test-resolved-tests.cjs`。

本机专项复核记录在 `verification.noindex/resolution-review/`。其中 `screens.jsonl` 按原路径指向保留的同名截图，两个路径均以验证根目录为基准。历史渲染测试包的映射和原始 tar 哈希见 `raster.json`、`tar.jsonl`，转存后按上节的 Zstandard 方法恢复。保留这些索引。
