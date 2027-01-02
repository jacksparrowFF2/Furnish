# 应用、公有模型与项目资产

1601 是项目，命名装修方案是 case。户型、case、项目模型和项目交付属于项目数据。一个模型可以被同一项目的多个 case 引用。

| 内容 | 当前路径 | 归属和混放情况 |
| --- | --- | --- |
| 应用源码 | `index.html`、`src/core/`、`src/io/`、`src/ui/`、`src/render/`、`styles/`、`vendor/`、`desktop/`、通用 `scripts/` | 承担编辑和构造逻辑。私有运行模型通过安装的项目清单登记 |
| 原版自带模型 | [公有模型白名单](../assets/models/public-models.json) 的 `builtInTypes`，构造在 `src/render/` 等应用入口 | 原版家具库随 Furnish 提供的 52 种通用模型为公有。参数化柜体的构造器通用，某个 case 保存的柜体尺寸、板件和宿主关系属于项目 |
| 应用运行数据 | `src/data/`、`assets/materials/` | 内置户型、通用家具目录、语言与材质资源 |
| 公有静态模型文件 | [assets/models/public-models.json](../assets/models/public-models.json) 的 `files` | 按相对文件路径登记，当前为空。当前所有 Blender 建模成果均属私有项目 |
| 项目型号档案 | 外部项目的 `assets/models/<型号>/`、`assets/models/index.html` | 保存作者工程、交换文件、参考图、采购来源，同时索引运行网格和验证 |
| 1601 正式户型和 case | 本机配置的 `workspace.furnish.json` 以及同目录的备份、恢复和手工导出 | 原始户型、各 case、项目内嵌模型和某些内置户型编辑槽同存于工作区。定位 case 使用记录 ID，使用名称查找时可能遇到重命名 |
| 1601 运行模型 | 外部项目的 `assets/runtime/`、正式工作区家具 OBJ | 运行目录和归档参考价通过本机项目清单登记，家具记录沿用原模型类型或内嵌 OBJ |
| 1601 素材与归档 | 外部项目的 `archives/`、`deliverables/` | 归档清单记录从仓库迁出的资料。历史提交仍可能含原数据 |

## 分享边界

通用构造器可以随应用源码分发。当前所有使用 Blender 建立的模型均为私有项目资产。源工程、GLB、OBJ、生成的运行时 JS、模型专用贴图及参考资料继承模型的归属，验证用 Blender 对比工程也按项目保管。模型进入家具库或被多个 case 引用时，归属照旧。其他具体型号只有明确纳入公有模型白名单才进入分享包。材质、归档价格、样例户型及专属脚本按来源检查。

原版清单以仓库首次拆出的家具目录（`a03d325e`）为依据。`washer` 和 `curtain` 的原版通用构造属于公有模型，后来挂接在相同类型下的 Blender 洗衣机网格和电机资产继续随项目保管。制作公有分享版时，这两类应选用其通用构造；完整项目继续使用当前生产模型分派。

## 生成可分享的源码 ZIP

运行 `node scripts/export-share.cjs output/share/Furnish-Share.zip`。构建从空目录开始，逐个复制[应用文件白名单](../scripts/share/manifest.json)，再生成[虚构户型](../scripts/share/sample-plan.json)和一个样例方案。家具库只登记 52 种原版通用类型。分享 ZIP 排除 1601 的存档和历史、私有模型文件、验证资料、附件及 Git 历史。

接收者解压后运行 `node scripts/serve.cjs --open`，即可在浏览器中编辑 2D／3D，保存到解压目录并恢复方案历史。直接打开 `index.html` 也可离线使用，需用本地服务写入正式工作区和磁盘历史。分享版以浏览器为入口，完整项目的 Electron 及 Blender 工作流有各自的入口。

运行 `node tests/test-share-package.cjs output/share/Furnish-Share.zip` 验证准备交付的 ZIP。验收核对归档清单，并在隔离解压目录启动应用，验证编辑、保存、刷新、恢复和离线渲染。收到真实项目数据的旧 Git 历史和普通便携包需单独管理。

## 发布 GitHub Pages

`node scripts/export-share.cjs --pages <新目录>` 沿用公有模型和应用文件白名单，生成静态网站。入口加载虚构公寓和通用家具库，编辑保存在当前浏览器。完整项目可手动导入、导出。桌面版继续提供正式文件保存、已登记项目资源、交互式演示 ZIP 及 Blender 工作流。

`main` 上影响公开应用的提交通过 [Pages 工作流](../.github/workflows/github-pages.yml) 部署。网站发布物仅含静态运行资源和虚构样例，从新目录生成。

`index.html` 新增或删除本地脚本、样式时，同步更新 `scripts/share/manifest.json` 的 `include`（随包文件）或 `omitted`（公开版去掉的文件）；构建会拒绝未登记的引用。

## 打开外部项目

通过「导入／导出 → 打开项目目录」登记已有外部项目，选择后直接打开原正式工作区。项目的 `project.json` 登记 `planId`，可用 `modelManifest` 指向 `assets/runtime/manifest.json`。HTTP 根据当前户型绑定清单，构造器首次使用时才读模型。用 `node scripts/project-models.cjs` 生成直接打开所用的本机索引，登记或更新模型后重新生成。未安装项目时，继续使用公有家具库及通用模型。1601 的开口、房间、灯具及表面效果配置由项目的 `assets/lighting.json` 提供。灯具光晕及实时日光可在普通户型使用。

本地服务从静态路由排除整库、备份、恢复副本及整套资料档案。项目静态路径只提供清单登记的运行文件和属性面板使用的参考图。工作区和 case 历史使用原保存和恢复接口。个人桌面便携包如需随带项目资产，通过 `--portable --with-project 1601` 明确选择。正式工作区仍按配置读取。

旧仓库根工作区逐字节归档到 外部项目的 `archives/legacy-root-workspace.furnish.json`。通用回归默认使用 `tests/fixtures/fictional-workspace.furnish.json`。确实需要原图和真实几何的验收使用本机归档，保留原有输入。运行 `node scripts/storage-report.cjs` 查看应用、公有白名单、项目资源和正式存档的位置。
