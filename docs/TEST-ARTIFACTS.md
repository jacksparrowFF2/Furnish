# 验证产物目录与自动清理

验证批次、隔离方案、日志、截图和临时包默认写入根目录的 `verification.noindex/`。常用分组为 `desktop-verification/`、`playwright/`、`model-pipeline/`。新验证入口复用 `scripts/lib/test-artifacts.cjs`。预览生成器在验证副本中仍可将应用预览生成到该副本的 `output/`，随副本登记清理。

使用 `scripts/lib/test-artifacts.cjs` 的验证入口，在关闭测试应用／浏览器后调用 `job.finish(passed)`。成功或正常结束的失败验证均自动清理登记的 `disposable` 源码／资产副本；失败状态与失败报告仍保留。截图、日志、报告、项目文件必须位于未登记为 disposable 的路径。不要把整个工作区或包含方案的父目录登记为 disposable。

`job.discard('profile')` 或 `profile-<engine>` 只清理明确列出的图形／网络缓存子目录，不删除 Local Storage、IndexedDB、Cookie 或其它配置数据。未登记的缓存不猜测删除。`generated()` 登记的未变更生成文件仅在成功时清理，失败时保留以供排查。整目录临时夹具 `removeEntire` 仍仅在成功时删除。

Electron 的 `profile-2d-memory` 与 `profile-runtime-memory` 分别在 `2d-memory/` 和 `runtime-memory/` 下建立隔离批次，关闭测试应用后清理登记的副本和缓存，保留复制的方案及采样报告。原生启动验收使用 deferCleanup 登记两套测试工作区和各模式 profile，保留签名包和启动证据。通用清理器拒绝处理含符号链接的包。

需要保留完整调试现场时设置 `FURNISH_KEEP_TEST_WORKSPACES=1`，或在该测试目录放置 `.keep`。异常终止、进程仍运行、归属锁不匹配、未知旧目录或含符号链接的目录均保留并记录原因。通用 finish 只处理本次归属明确的目录。

专项验证：`node tests/test-test-artifacts.cjs`，覆盖成功／失败清理、证据与方案保留、浏览器存储、显式保留、活动／中断锁、越界、所有权及符号链接拒绝。

## 更新后清理测试副本

`npm run desktop:update` 在正式复验后调用 `scripts/lib/verification-cleanup.cjs`，在本次 macos-updates 目录写入 `verification-cleanup.json`，记录文件数、逻辑字节数、批次和跳过原因。APFS 克隆的实际释放量可能较小。

只检查根目录及一级分组下有归属记录的成功批次，处理延后清理或清理异常的登记项。旧原生启动测试曾强制保留整个现场，仅逐批复核并有与 token 相符的 .furnish-reviewed-copies 及成功报告时例外处理。新批次尊重显式保留。失败、占用、锁定、.keep、无法确认来源或占用时保留。设置 FURNISH_KEEP_TEST_WORKSPACES=1 可停用此次历史清理。

只逐文件删除与原件 SHA-256 一致的登记源码及资产副本、登记 profile 下已知缓存文件。保留方案与备份、持久存储、签名包、日志、报告、截图、变更文件及未知内容。处理后以 .furnish-pruned 标记，避免重复处理。清理期间避免并发手动编辑测试目录。专项测试见 `node tests/test-macos-verification-cleanup.cjs`。
