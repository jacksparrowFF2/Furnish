# 浏览器验收输入

这些文件是固定测试输入，验收运行时复制到独立副本；不使用本机 Downloads、外部 D 盘目录或已有 output。

- `reimport-input.furnish.json`：原工作流验收的合成项目，含材料包装价、锁定原始结构、家具与命名方案，用于重新生成后续下载、绘图、房间净距及采购用例的输入。
- 需要原图、梁、管线或区域定义的 1601 专项验收从本机 `projects/1601/archives/browser-fixtures/` 复制历史输入。原图与派生快照一并归档。

这些是历史固定快照，不跟随 `projects/workspace.furnish.json` 中的当前设计更新。原始本地文件保留。浏览器验收入口与环境说明见 [浏览器验收](../../../docs/BROWSER-VERIFICATION.md)。
