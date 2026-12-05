# 建模资产存放与整理

2026-10-31。**Furnish仓库是资产及元信息的统一来源**。[产品索引](../projects/1601/assets/models/README.md)和[机器可读索引](../projects/1601/assets/models/index.json)随Git提交，使用项目相对路径，记录当前发布源、来源哈希、其他版本、材质工程、型号文档和构造入口。本机D盘整理库仅是可选导出副本，不负责判断正式版本。整理不改变加载、产品规则、项目数据或材质发布能力。

## 产品目录：输入到输出

```text
projects/1601/assets/models/
  README.md / index.html / index.json       # 项目统一入口，自动生成
  <product-id>/
    asset.json                            # 人工维护的输入资料清单
    README.md                             # 自动生成的产品导航
    references/
      user/                               # 用户上传原图
      product-page/                       # 商品页参考资料
      product-page-original/              # 另行保留的原格式图片
      annotations/                        # 用户细节批注
      sources/                            # 原始URL清单等支持文件
    v1/、v2/…                             # 既有BLEND／GLB版本，原路径保持
```

本轮完成39份产品／设计档案、130张参考图；121张来自前一轮整理清单，另补收原目录已有的9张AVIF。迁移97份已有图片和2份来源URL清单，补回33张此前未入库的上传／设计图。旧资料页`docs/references/README.md`保留导航，原图已统一归产品目录；从`docs/validation`移走的仅为输入图片，测试截图／报告仍留在验收目录。

`asset.json`记录产品标识、类型关联、建模路线、型号文档、来源链接；每张图包含项目内路径、来源类别、SHA256、字节数、已知上传附件名和历史项目路径。图片／二进制按原字节校验，来源JSON清单及运行JS文本在索引中标明`utf8-lf`换行归一化，避免Git跨系统检出换行触发假变更。历史路径是迁移依据，不是有效文件入口。商品页与用户上传资料分开，原格式不擅自转码；12张找不到的原图只登记缺失及依据文档，不生成占位假图。设计参考档案不等于已实现独立产品；无参考图的模型明确显示尚未归档原图。

源工程的选择继续读取已发布运行资产的`sourceSha256`，不在资料清单里另建“当前版本”指针。运行网格在`projects/1601/assets/runtime`，产品规则／构造器仍在`src/core`／`src/render`；所有输入输出由产品导航关联。原模型／运行文件、尺寸语义和缓存未改动。

后续导入选定本机图片：

```powershell
node scripts/import-model-reference.cjs chair-s05118 <图片路径> user
node scripts/import-model-reference.cjs chair-s05118 <图片路径> annotations
node scripts/index-model-assets.cjs --write
node scripts/index-model-assets.cjs --check
```

只向已有产品档案导入，按哈希去重，同名不同内容另存带哈希的文件，不覆盖旧图，也不联网。补来源链接／判定缺失图对应关系时编辑`asset.json`，不把不同版本外观当作同一实物。创建新产品时先按现有档案结构建立资料清单；未知型号保留未知。

## 商品采集与自动归档

根据具体商品建模时，在选定适用型号／规格后采集同一商品的标题、店铺、商品号、页面价、完整来源链接和采集日期。关联对应的产品 ID，归档实际用到的商品图、说明书等参考文件。建模交付时核对总览、档案和型号文档。

- 京东和淘宝／天猫用已有 cn-scraper 环境运行 `capture-model-product.py`。命令读取详情并保存档案，随后刷新本地总览、产品说明和 JSON 索引。新建档案时提供 `--model-name`，先登记为参考资料，模型接入时按原流程补入生产类型、文档和验证。已有档案沿原产品 ID 续录。如果用户提供分享链接，用 `--source-url` 保留同一商品的完整原链接。
- 其它来源或已有采集回执，用 Furnish MCP 的 `archive_product_reference` 附 `capture`，或把同一结构的 UTF-8 JSON 送给 `node scripts/research/archive-model-product.cjs` 的标准输入。命令输入包括 `productId`、`sourceUrl`、`capturedOn`、`capture`，可选 `modelName`、`note` 及 `imageBase64`／`imageType`。MCP 归档后执行下节索引更新。多张参考图按原图导入流程登记，说明书存入 `supportingFiles`。
- `capture` 含 `title`、可选 `shop`、`itemCode`、`variant`，及 `priceFen`（人民币整数分）和 `priceScope`。已知价格范围取 `sku`、`default-selection` 或 `page-display`，有明确价格时可以为 0。缺价、区间价或价格含义无法辨明时，填 `priceFen: null` 和 `priceScope: "unknown"`。淘宝详情返回页面默认选项价。页面价按日期保存为档案历史，方案确认单价仍由采购操作显式填写。

~~~sh
RESEARCH_PYTHON="$HOME/.local/share/uv/tools/cn-scraper-mcp/bin/python"
"$RESEARCH_PYTHON" scripts/research/capture-model-product.py toshiba-d232 jd 10232038915570
~~~

`asset.json` 的 `productCaptures` 是可选采集历史，旧档案可继续读取。同一条资料重试会去重，新价格或日期保留为新记录。总览显示最近一笔的价格、日期及商品页，产品档案可查完整记录。若回执为 `archived:true`、`indexUpdated:false`，资料已落盘，排除错误后重新生成索引即可。

### 属性面板参考价

索引生成同时把已核对的归档规格提取到 `projects/1601/assets/runtime/archived-product-prices.js`，桌面和离线网页直接读取该文件。金额、采集日期和完整商品链接沿原始 `productCaptures`。在 `scripts/lib/model-price-index.cjs` 登记新的商品规格或不同归档规格标识，更新已登记规格的价格时沿用相同标识，然后运行下方索引命令并刷新界面。有效采集按日期取最新，同日取后归档的记录。未定价记录保留于档案。

参考价匹配生产类型，并在有多个销售规格时核对对应的颜色、面板款式、筒灯功率／色温或套装。已保存的明确固定型号在调布局尺寸后仍显示对应商品的原规格。无明确型号的旧实例须匹配目录尺寸。按单件建模的对象不折算整箱或多件装，单独的扫拖机器人机身不使用含基站的套装价，米家窗帘仅用标准版硬件归档价。当前匹配不了的对象沿用原参考价规则。已填写的方案单价（含 0 元）优先，归档参考价在其下方单独显示。清空手填单价可恢复自动参考价。

## 统一入口与维护

```powershell
node scripts/index-model-assets.cjs --write
node scripts/index-model-assets.cjs --check
```

前者更新项目内 README／JSON 和离线参考价，后者检查生成结果、来源哈希与所列文件；生成结果可重复且不包含生成时间戳、机器绝对路径或当前方案。输入沿现有生产规则和 `model-profiles` 验证清单。新增／发布模型后更新索引并随资产一起提交。应用继续沿现有模型加载清单读取网格。

模型源、运行资产、规则、资料按职责留在现有目录，通过产品索引关联，而不是把它们强行搬到同一个文件夹。D盘副本用于人工查看、精修或交付，修改副本后仍须经原发布流程回到项目。

2026-11-05：当前全屋精修工作工程已按原字节复制至仓库忽略目录`.local/blender-projects/1601/`，当前绑定由`.local/blender-project.json`维护；D盘原工程和其它历史渲染成果保留为数据存档。材质库、采集及CAD工具分别归`.local/blender-libraries/1601/`、`.local/research-tools/`和`.local/tools/cad/`，旧升级实现归`.local/history/furnish-upgrade/`。本机导航为`.local/workspace-index.html`；私人全屋工程不进入公共资产索引或Git。正式方案、备份和恢复副本仍由原保存配置读取D盘`Furnish项目`。归位验证与边界见[记录](validation/local-workspace-relocation-20261105/README.md)。

## 正式来源与用途

| 位置 | 内容 | 使用约定 |
|---|---|---|
| `projects/1601/assets/models/<product-id>/` | 产品资料清单、输入参考图；适用时含BLEND／GLB和材质工程 | 保留模型版本路径，运行资产来源哈希决定当前源 |
| `projects/1601/assets/runtime/*-blender-asset.js` | 已发布的离线几何／基础材质 | 浏览器直接打开与本地服务共用；不能独立移动或手改 |
| `src/render/*-model.js`、部分`index.html`入口 | 生产模型装配及参数化构造 | 预览、空间实体及生产导出共用 |
| `src/core/` | 产品默认值、部件、尺寸／运动等规则 | 不能以导出静态网格替换柜体参数化规则 |
| `scripts/blender-model-*.py`、`scripts/blender-asset.cjs` | 可重复建模与严格发布 | 新目录重建，失败不覆盖上一有效资产 |
| `docs/<型号>.md`、`docs/validation/` | 资料依据、验收报告及测试截图 | 参考原图由产品目录关联；历史报告内旧路径保留为当时证据，不改写哈希 |
| `output/`、`.local/` | 隔离验证副本、试验、渲染任务、下载及精修绑定 | 不视为正式模型库，不因目录名／大小判断可删除 |

当前盘点：15组Blender配置，93组整链路清单配置中另有78组参数化配置；家具库137条目、110种type。验证配置数、产品类型数与可下载文件数是不同概念。源目录现有26个BLEND（含4份material-studio）与22个GLB；不能把48个文件当成48个产品。

## 本机整理副本

本次输出 `D:/1601装修/建模资产库`，产品图片独立位于同级的 `建模参考图片`。打开 `资产总览.html`，可按产品／型号搜索，进入当前BLEND／GLB、型号文档、生产构造器和作者脚本。

```text
建模资产库/
  资产总览.html
  资产索引.json
  资产文件清单.csv
  家具库条目.csv / 全部家具库条目.json
  Blender成品模型/
    <产品名> [profile]/
      当前发布源/           # 本次识别的BLEND和GLB副本
      离线运行资产/         # 供追溯，非独立运行包
      其他保留版本/         # 非当前发布源，保留原相对版本路径
      材质精修工程/         # 不混作作者几何源
      来源记录.json
      来源与使用说明.txt
  参数化模型/
    配置索引.json
    说明.txt
```

本次复制63个资产文件，全部逐项SHA256验证；源文件未移动、重命名或删除。当前GLB由`model-profiles.sourceFiles()`按运行模块的`sourceSha256`定位，同时保留同路径BLEND，拒绝来源不符；不根据vN大小或mtime猜测当前源。BLEND与GLB配对沿现有约定，本次不重开Blender证明二者几何一致，不新增模型验收结论。

副本中的历史／材质工程保留可恢复性，不表示均已验证或可直接发布。修改副本不会自动同步到Furnish，应在新版本目录精修，经作者预检、独立发布及对应增量验证后更新正式源。程序材质节点不等于已烘焙GLB贴图。

参数化柜体、窗饰及旧构造没有独立作者BLEND，索引保留真实构造路线。需要某个尺寸／姿态的静态GLB时从Furnish实际生产入口导出；历史测试导出不充当当前官方模型。137条家具库条目另列，避免将78组验证样本误称为全部参数化产品。

## 更新与核对

```powershell
node scripts/organize-model-assets.cjs D:/1601装修/建模资产库-新快照
```

只接受新的空目录，拒绝覆盖已整理／已精修副本。脚本重新读取生产规则／验证清单，检查当前来源哈希，复制并核对源与副本，生成索引。新导出同时带上39份产品输入档案、130图与2份来源清单，与原63份模型文件合计234份文件；已验证完整复制及源未变。产品输入位于`产品输入资料/<产品名> [id]/`，不再依赖旧D盘图片库。文档链接指向本机原仓库，不保证整个整理目录移动到其它电脑后仍能打开这些链接；模型副本本身可单独导入。

Tripo下载原包／GLB／贴图先放独立待审核目录，按产品与任务ID留存。没有通过单位、身份、材质能力及生产链路验证前不写入离线运行资产。本次未调用Tripo或自动上传文件。

前一轮检查包括63个副本哈希、98个本机入口及16份整屋工程。输入目录统一后，本轮通过：130张图片和2份来源清单哈希、39份档案完整性、12份缺失记录、项目相对路径、生成索引一致性、越界／缺文件／坏哈希／同名文件保留负例；HTTP与断网file总览均可解码130图、打开237个入口，搜索与390px窄屏正常。迁移97张旧图与Git源逐字节相符、2份URL清单JSON内容相符；原63个BLEND／GLB／运行文件哈希未变。新增test-model-assets及两款旧单人椅／S05118回归通过。无新增界面脚本或模型加载变化，未重跑桌面、GPU渲染、其他型号几何或全量项目检查。
