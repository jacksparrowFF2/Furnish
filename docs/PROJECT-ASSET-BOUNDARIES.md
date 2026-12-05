# 应用、公有模型与项目资产

1601 是项目，命名装修方案是 case。户型、case、项目模型和项目交付属于项目数据。一个模型可以被同一项目的多个 case 引用。

| 内容 | 当前路径 | 归属和混放情况 |
| --- | --- | --- |
| 应用源码 | `index.html`、`src/core/`、`src/io/`、`src/ui/`、`src/render/`、`styles/`、`vendor/`、`desktop/`、通用 `scripts/` | 承担应用逻辑和通用构造。部分型号构造、选择逻辑和资产路径仍直接接在应用入口或模块中 |
| 通用模型 | `src/render/basic-furniture-model.js`、`src/render/legacy-furniture-model.js`、`src/render/cabinet-model.js` 等应用构造入口 | 沙发、桌椅等通用模型由代码生成。参数化柜体的构造器通用，某个 case 保存的柜体尺寸、板件和宿主关系属于项目 |
| 应用运行数据 | `src/data/`、`assets/materials/` | 内置户型、通用家具目录、语言与材质资源 |
| 公有静态模型 | [assets/models/public-models.json](../assets/models/public-models.json) | 白名单按相对文件路径登记。当前所有 Blender 建模成果均属私有项目，清单为空 |
| 项目型号档案 | `projects/1601/assets/models/<型号>/`、[索引](../projects/1601/assets/models/index.json) | 保存作者工程、交换文件、参考图、采购来源，同时索引运行网格和验证 |
| 1601 正式户型和 case | 本机配置的 `workspace.furnish.json` 以及同目录的备份、恢复和手工导出 | 原始户型、各 case、项目内嵌模型和某些内置户型编辑槽同存于工作区。定位 case 使用记录 ID，使用名称查找时可能遇到重命名 |
| 1601 运行模型 | `projects/1601/assets/runtime/`、正式工作区家具 OBJ | 运行目录包含 84 份预生成网格和归档参考价。浏览器和 Node 从项目路径加载，家具记录继续引用原模型类型或内嵌 OBJ |
| 1601 素材与成果 | `docs/validation/`、`verification.noindex/`、`output/`、`.local/`、附件与 Git 历史 | 房间截图、导出、备份、渲染工程及原始参考资料散存在此。核对内容后按项目保管 |

## 分享边界

通用构造器可以随应用源码分发。当前所有使用 Blender 建立的模型均为私有项目资产。源工程、GLB、OBJ、生成的运行时 JS、模型专用贴图及参考资料继承模型的归属，验证用 Blender 对比工程也按项目保管。模型进入家具库或被多个 case 引用时，归属照旧。其他具体型号只有明确纳入公有模型白名单才进入分享包。材质、归档价格、样例户型及专属脚本按来源检查。

向他人分享时，从空目录按白名单组包，使用虚构户型和通用模型检验启动。现有 Git 历史包含 1601 旧工作区，普通便携包也会携带应用当前引用的型号资源。这两种交付都应在发布前单独检查。

## 结构改进

项目目录使用现有保存与导出格式。桌面便携包按需复制项目模型目录，项目工作区与历史备份沿独立的存档路径管理。浏览器和预览保持同一网格格式，历史验证材料里的路径记录对应当时的版本，旧的生成预览可以重新生成。运行 `node scripts/storage-report.cjs` 查看应用、公有白名单、项目资源和正式存档的位置。
