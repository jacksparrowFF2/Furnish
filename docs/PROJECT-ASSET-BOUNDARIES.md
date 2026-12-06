# 应用、公有模型与项目资产

1601 是项目，命名装修方案是 case。户型、case、项目模型和项目交付属于项目数据。一个模型可以被同一项目的多个 case 引用。

| 内容 | 当前路径 | 归属和混放情况 |
| --- | --- | --- |
| 应用源码 | `index.html`、`src/core/`、`src/io/`、`src/ui/`、`src/render/`、`styles/`、`vendor/`、`desktop/`、通用 `scripts/` | 承担应用逻辑和通用构造。部分型号构造、选择逻辑和资产路径仍直接接在应用入口或模块中 |
| 原版自带模型 | [公有模型白名单](../assets/models/public-models.json) 的 `builtInTypes`，构造在 `src/render/` 等应用入口 | 原版家具库随 Furnish 提供的 52 种通用模型为公有。参数化柜体的构造器通用，某个 case 保存的柜体尺寸、板件和宿主关系属于项目 |
| 应用运行数据 | `src/data/`、`assets/materials/` | 内置户型、通用家具目录、语言与材质资源 |
| 公有静态模型文件 | [assets/models/public-models.json](../assets/models/public-models.json) 的 `files` | 按相对文件路径登记，当前为空。当前所有 Blender 建模成果均属私有项目 |
| 项目型号档案 | `projects/1601/assets/models/<型号>/`、[索引](../projects/1601/assets/models/index.json) | 保存作者工程、交换文件、参考图、采购来源，同时索引运行网格和验证 |
| 1601 正式户型和 case | 本机配置的 `workspace.furnish.json` 以及同目录的备份、恢复和手工导出 | 原始户型、各 case、项目内嵌模型和某些内置户型编辑槽同存于工作区。定位 case 使用记录 ID，使用名称查找时可能遇到重命名 |
| 1601 运行模型 | `projects/1601/assets/runtime/`、正式工作区家具 OBJ | 运行目录包含 84 份预生成网格和归档参考价。浏览器和 Node 从项目路径加载，家具记录继续引用原模型类型或内嵌 OBJ |
| 1601 素材与成果 | `docs/validation/`、`verification.noindex/`、`output/`、`.local/`、附件与 Git 历史 | 房间截图、导出、备份、渲染工程及原始参考资料散存在此。核对内容后按项目保管 |

## 分享边界

通用构造器可以随应用源码分发。当前所有使用 Blender 建立的模型均为私有项目资产。源工程、GLB、OBJ、生成的运行时 JS、模型专用贴图及参考资料继承模型的归属，验证用 Blender 对比工程也按项目保管。模型进入家具库或被多个 case 引用时，归属照旧。其他具体型号只有明确纳入公有模型白名单才进入分享包。材质、归档价格、样例户型及专属脚本按来源检查。

原版清单以仓库首次拆出的家具目录（`a03d325e`）为依据。`washer` 和 `curtain` 的原版通用构造属于公有模型，后来挂接在相同类型下的 Blender 洗衣机网格和电机资产继续随项目保管。制作公有分享版时，这两类应选用其通用构造；完整项目继续使用当前生产模型分派。

## 生成可分享的源码 ZIP

运行 `node scripts/export-share.cjs output/share/Furnish-Share.zip`。构建从空目录开始，逐个复制[应用文件白名单](../scripts/share/manifest.json)，再生成[虚构户型](../scripts/share/sample-plan.json)和一个样例方案。家具库只登记 52 种原版通用类型。分享 ZIP 排除 1601 的存档和历史、私有模型文件、验证资料、附件及 Git 历史。

接收者解压后运行 `node scripts/serve.cjs --open`，即可在浏览器中编辑 2D／3D，保存到解压目录并恢复方案历史。直接打开 `index.html` 也可离线使用，需用本地服务写入正式工作区和磁盘历史。分享版以浏览器为入口，完整项目的 Electron 及 Blender 工作流有各自的入口。

运行 `node tests/test-share-package.cjs output/share/Furnish-Share.zip` 验证准备交付的 ZIP。验收核对归档清单，并在隔离解压目录启动应用，验证编辑、保存、刷新、恢复和离线渲染。收到真实项目数据的旧 Git 历史和普通便携包需单独管理。

## 结构改进

项目目录使用现有保存与导出格式。桌面便携包按需复制项目模型目录，项目工作区与历史备份沿独立的存档路径管理。浏览器和预览保持同一网格格式，历史验证材料里的路径记录对应当时的版本，旧的生成预览可以重新生成。运行 `node scripts/storage-report.cjs` 查看应用、公有白名单、项目资源和正式存档的位置。
