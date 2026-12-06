# 长期验收证据

这里汇集随仓库同步的历史验收报告与证据。结论对应各轮代码、输入与执行范围。本机自动化生成的完整截图和日志通常位于不入 Git 的 `output/`。

## 历史报告

- [全量回归与复验汇总](../../projects/1601/archives/validation/regression-history.md) 记录 2026-10-24 至 2026-11-11 的七轮报告，含首跑失败、修复后复验、各轮范围及证据链接。
- [柜型参数与生产模型复核](cabinet-parameter-parity-20261107.md) 记录 21 个模板以及厨房模块、洗衣附属柜的参数与验证。
- [断网直接打开与完整项目恢复](offline-acceptance-20261016.md) 记录 10 月 14 日项目往返与 10 月 16 日断网 `file://` 冷启动补验。可复跑的入口见 [浏览器验收](../BROWSER-VERIFICATION.md)。
- [2026-10-12 改进总结与项目审视](review-20261012.md) 记录当日修复、回归结果和剩余架构边界。
- [多选功能区合并](../../projects/1601/archives/validation/multi-region-merge/README.md) 记录真实图纸、孔洞示例、导出重导入及用户目视确认。

## 原始结果与图像

- [2026-10-16 UI 审视报告](ui-audit-20261016/report.html)：报告及配套 15 张截图一起保留，相对图片链接可独立使用。
- [模型入口迁移后的 79 项全量验收](browser-full79-20261016.json)：首轮 77／2、两处验收时序修正、最终 79／79 通过与既有设计／本地文件哈希核对。
- [78 项浏览器全量验收](browser-full-20261016.json)：初始失败名单、修复后逐项通过结果与数据保护范围；[水槽标注前后](../MEASUREMENTS.md#开孔与外沿标签分离2026-10-16-全量浏览器复验)保留实际显示问题证据。
- [验收脚本归类](script-layout-20261016.json)：源内容一致性、目录变化、兼容入口及迁移后的专项复验。
- [模型入口第一批](../../projects/1601/archives/validation/model-entry-batch1-20261016.json)：冰箱／热水器生产模型复用、几何一致性、HTTP／断网文件模式及设计保护范围。
- [模型入口第二批](../../projects/1601/archives/validation/model-entry-batch2-20261016.json)：洗烘／三联动复用，全部预览取消模型源码截取，保留机身缩放、连接层和移动门扇链路。
- [1601 仓库保存验收](repository-saves/1601-saved.png)：设计文件保存提示及当前布置；判定与实机边界见 [仓库保存](../REPOSITORY-SAVES.md)。
- [区域合并记录](../../projects/1601/archives/validation/multi-region-merge/merge-validation.json)、[带孔往返记录](../../projects/1601/archives/validation/multi-region-merge/hole-reimport-validation.json)、[恢复截图](../../projects/1601/archives/validation/multi-region-merge/hole-reimported.png)：保留原有区域合并证据。
- 模型截图位于 `models/`，由相应模型文档和 [迁移清单](output-cleanup-20261016.json) 定位。包括鱼缸、水槽、洗碗机、餐边柜、折叠餐桌、扫拖机器人、花洒、沙发、电视柜、热水器和二维遮挡对照。

预览 HTML 通过 `node scripts/generate-previews.cjs` 重新生成，不作为长期证据重复保存。原 output 文件在整理时全部保留在本机；没有压缩、重绘或重新截图替换归档图。
