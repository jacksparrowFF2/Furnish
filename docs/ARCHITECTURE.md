2026-12-06（外部项目）。本地服务可登记并打开已有项目目录，登记和当前正式路径写入同一份本机配置。写入携带发起窗口的工作区身份，项目切换后可拒绝过期窗口的保存。私有模型、参考图和光照配置按项目清单解析。case 文件及历史直接使用登记目录。见 [登记或换机](../projects/README.md#登记或换机)。

2026-12-06（项目模型按户型加载）。项目清单登记既有模型全局名和相对运行路径；HTTP 在户型切换时绑定并按需读网格，直接打开通过本机索引加载所选户型。仓库测试默认使用虚构工作区，正式工作区及历史保存格式沿用。见 [应用、公有模型与项目资产](PROJECT-ASSET-BOUNDARIES.md)。

2026-12-06（方案序号与名称）。界面列表按顺序派生序号，正式文件沿用方案名称和稳定 case ID。登记项目以保存名称建立 case 目录，改名时移动整目录并保留历史文件。旧编号名称通过正式保存锁迁移。见 [按 case 保存版本](REPOSITORY-SAVES.md#按-case-保存版本)。

2026-12-06（技能目录）。方案操作、家具与设备建模、Blender 场景与渲染的技能源文件集中维护。Blender 插件安装目录保留随包技能。见 [Furnish 技能目录](../skills/README.md)。

2026-12-06（case 历史）。正式保存沿同一工作区锁先归档变更前的单个 case，独立记录带户型、case ID、时间和内容哈希。恢复只通过现有保存入口更新目标 case。浏览器恢复点携带可选 case ID，旧无归属恢复点保留。见 [按 case 保存版本](REPOSITORY-SAVES.md#按-case-保存版本)。

2026-12-06（项目模型路径）。公有静态模型使用 `assets/models/public-models.json` 白名单。1601 的型号档案和运行网格分别在 `projects/1601/assets/models` 与 `projects/1601/assets/runtime`。浏览器保留 HTTP 延迟读取与 file:// 经典脚本路径，Node 模型解析和后台指纹读取同一套项目网格。桌面包单独复制资产目录。项目类型、case ID 和保存格式沿原契约。

2026-12-01（施工图按参考 DWG 排版）。同一组纸面实体驱动 A4 横向打印和模型空间 CAD 输出。按原图框坐标、图签和 PL 图号组织十页，点位、尺寸、图例及引线直接进对应图面。见 [图册契约](CONTRACTOR-DRAWINGS.md)。

2026-12-01（装修公司交底图册）。十张主图与定位附表从同一有效方案派生，CAD 模型空间按真实毫米横排，矢量 HTML 用于 A3 打印。给排水接口沿文字标注保存，复用电气点位、控制关系和吊顶核心，不增加并行保存路径。详见 [图册契约](CONTRACTOR-DRAWINGS.md)。

2026-12-01（三维默认实时日光）。没有有效本机偏好时，三维默认使用主 WebGL 2 画布的实时日光。日景全高场景使用原照度 Worker，断网直接打开使用本地求解。已有本机选项及不可用时的流畅光照仍可使用。见 [入口和回归](../projects/1601/archives/validation/indoor-daylight-20261129/README.md#实时日光默认入口与家具拖动)。

2026-11-28（本机文件布局）。`output/` 存桌面包、独立预览和设计交付。`verification.noindex/` 存测试工作区和验证证据，由公共验证模块管理。`projects/`、`.local/` 和正式桌面入口继续沿现有存储与加载路径。见 [目录与长期资料](OUTPUT-ARTIFACTS.md)。

2026-11-18（问卷衣柜候选）：wardrobe-questionnaire-core共享离线答卷契约，wardrobe-planner-core从需求与区域派生三种v2组件柜并复用生产实体和spaceCheck；独立UI支持导入、区域定位、比较及只读房间预览，明确采用后沿原mutate保存。公共三维previewIds复用局部观察遮挡，不更改工作区或选择；无新项目字段／格式，旧实例不迁移。见[流程、范围与验证](WARDROBE-QUESTIONNAIRE-PLANNER.md)。

2026-11-17（插座布置视图）：electrical-core在原mutate／commit及撤销入口保护家具布局，仅允许面板编辑和柜体开合；electrical-planning在原平面增加编号、完成地面高度与实际板面定位。面板沿原家具记录与项目保存，无新持久字段／版本；详见[ELECTRICAL-PLANNING.md](ELECTRICAL-PLANNING.md)。

2026-11-17（导出只读复用与预览CPU释放）：blender-export公有snapshot保持独立深复制，encode复用同步读取的属性并按完整字节共享重复几何；生产部件身份／矩阵不合并。lighting-preview保持Worker输入所有权，在原收敛图与GPU退出后释放孤立iframe的CPU缓冲，无主场景或持久格式变化。见[契约与同场景验证](../projects/1601/archives/validation/scene-memory-20261117/README.md)。

2026-11-17（方案讲解与交付）：presentation-core提供可选讲解文档、来源／内容指纹与过期判定；presentation-ui复用原mutate、生产画布及相机，design-ui同源生成分阅读对象的多图成果。项目／工作区／缓存94兼容旧缺失，人工确认与原空间核对独立；MCP增加读取及原子配置讲解，共35项工具。见[讲解契约](PRESENTATION.md)。

2026-11-17（收敛工作集释放）：progressive-view沿原生产快照和主View3D碰撞／拾取，原精度收敛画布无损转到轻量二维画布后显式销毁WebGPU工作集；短时导航仍复用，空闲释放后相机／投影／场景变化重建，原生画质预算、模型和持久链不变。见[生命周期与实测](../projects/1601/archives/validation/progressive-memory-20261117/README.md)。

2026-11-17（L形柜门）：组件柜foldDoor沿原构造器派生刚性双轴门片；二维、三维、实体与完整分段扫掠共用cabinet-builder核心。原mutate/撤销/保存及v92项目、仓库、缓存保持单通道；同宿主板件及抽屉交互加入适用核对，不改变旧门组。见[CABINET-FOLD-DOOR.md](CABINET-FOLD-DOOR.md)。

2026-11-17（MCP工作流补齐）：mcp-core声明33项固定工具；renderer沿原商品／采购、组件柜、空间、建筑、方案与导出核心完成操作。stdio将产品档案操作限定到既有assets/models目录，桌面主进程将成果限定到.local/mcp-exports；不接受任意路径或脚本。复用原mutate／flush／revision／requestId与项目格式，新增诊断分别比较传输层／页面清单。见[MCP契约](MCP-CAPABILITIES.md)。

2026-11-14（默认渐进观察）：progressive-view-core集中相机稳定键／视口与性能分级，progressive-view UI沿公有生产快照把独立r187光追叠加到主画布；相机更新复用BVH，场景变更重建，交互辅助与性能回退仍由r160负责。高清下载与Cycles沿原入口；仅本机画质偏好，无新项目字段／保存通道。见[契约](LIGHTING-PREVIEW.md)及[验收](../projects/1601/archives/validation/progressive-view-20261114/README.md)。

2026-11-14（项目迁移入口）：workflow-tools在同一菜单提供完整项目导入／导出与动态范围说明，project-ui沿原pack/unpack和restore增加名称预览与文件类型说明；原单布置JSON保留高级入口，无新保存通道／格式。见[桌面迁移](DESKTOP.md#重新打包与迁移)及[增量验收](validation/project-transfer-20261114/README.md)。

2026-11-14（风尊三代Pro挂机）：独立acwall_midea_mxc3p沿Blender静态资产与acwall-midea生产构造供显示／数值实体，mountHeight和h沿product-rules及原mutate／保存／缓存链；无新格式或状态机制。新增两段离线经典脚本，发布器拒绝退化零法线，保留旧通用acwall。见[型号契约](ACWALL-MIDEA-MXC3P.md)。

2026-11-14（床头灯带）：新增定制cove-light参数化生产构造与实际向上发光面，数值实体与GLB复用；lightPreviewLevel／lightKelvin沿v91原保存恢复链，亮度与色温不清空间确认。新灯槽通过显式标记独立于顶灯开关，隐藏仍关闭；旧光源语义不变。通用面灯和米家台灯可选预览亮度，旧缺失100%。见[契约](COVE-LIGHT.md)。

2026-11-14（米家桌面学习灯）：MJTD07YL采用Blender静态源／独立发布资产，desk-lamp生产构造同时供显示、实体与两块向下面光源；沿统一光学单位和GLB快照。deskLampVisible仅为原书桌装饰台灯提供可选开关，旧缺失保留、显式参数最低v90，共享恢复、缓存与核对链路，无新保存通道。见[型号契约](DESK-LAMP-MIJIA-PRO.md)。

2026-11-14（灯光高清预览）：lighting-core统一运行时单位／曝光、主照明预算与生产发光面；View3D公有快照沿原GLB，独立iframe使用离线r187/WebGPU，r160只负责快速编辑。短修订＋相机签名取消过期预览，关闭释放GPU；无新项目字段／保存通道或构建工具。基础Cycles使用新元数据与SPEC，精修参数保持；详见[契约](LIGHTING-PREVIEW.md)与[增量验收](../projects/1601/archives/validation/lighting-preview-20261114/README.md)。

2026-11-14（客厅光照对照／完整吊顶导出）：独立试验目录使用同一生产GLB与相机对照WebGPU路径追踪和Cycles，尚未接入生产渲染器。导出缺省建筑scope补用ceiling.id，修复两片铝扣板稳定部件同名冲突，区域内重复仍拒绝；无新持久字段。实际结果、光照单位／曝光边界及增量验收见[对照](../projects/1601/archives/validation/living-lighting-comparison-20261114/README.md)。

2026-11-13（macOS准备）：desktop/policy共用.app外工作目录，main增加Mac菜单编辑路由与关窗重开；原mutate、后台归属和持久链不变。package-desktop复用离线复制，新增原生Mach-O架构门禁、Helper标识及本机签名校验；.command保持LF／可执行位，Blender与CLI补Mac路径。doctor-macos只读预检，原隔离verify-desktop记录环境／内存与3D首开耗时；无新前端脚本或构建工具。Mac实机待验，见[迁移](MACOS.md)与[准备验收](validation/macos-preparation-20261113/README.md)。

2026-11-13（吊顶照明规划）：MCP核心与桥接新增区域读写、单件批量新增、显式删除与已有场景设置，共16工具，沿共享核心／mutate／flush。surface_light复用参数灯体，SE2／G12只增加运行时展示光；原实体与安装语义保持。正式渲染按相机及显卡能力限制采样与阴影，修复全屋灯光uniform溢出；无新方案字段／保存通道。见[契约](LIGHTING-PLANNING.md)。

2026-11-13（柜体编辑复查）：共享componentInspector补齐抽面外观，native-adapter沿原草稿补齐水槽、台面与整组字段；同一选择保留折叠。kitchen-core统一设备开孔与固定顶板选择，生产CSG／数值实体消费相同孔环，邻接设备在标高边界换算一次；停用部件校验不临时强制启用。抽面最低v89沿原项目／仓库／缓存，无新脚本、构建或保存通道；适用开孔派生规则v2。见[验收](validation/cabinet-editor-audit-20261113/README.md)。

2026-11-12（组件编辑体验）：cabinet-builder.mountShell共用本机调宽与属性优先布局，native-adapter以同一@worktop选择连续台面；未新增脚本或保存通道。product-rules.plinthAppearance声明可选踢脚色最低v88，builder-core受限识别实际踢脚，生产模型按组件覆盖材质并排除硬件。完整配置驱动显示缓存，原空间签名继续排除配色；项目／仓库／缓存保留旧版读取。见[验收](validation/cabinet-editor-experience-20261112/README.md)。

2026-11-12（厨房柜箱台面）：cabinet-assembly-core将显式轮廓生成复用于一字/L/U厨房，worktopSupports共用同顶高实际承托轮廓与局部正面出挑。kitchen-core从kitchen.worktop供2D、生产台面、扣孔、下挂、实体与分边正视；无新脚本或保存通道。显式新轮廓最低v87，旧洗衣柜laundry.worktop不迁移。见[KITCHEN-DESIGN.md](KITCHEN-DESIGN.md#按柜箱轮廓生成厨房台面2026-11-12)。

2026-11-12（柜体检修结构）：product-rules.cabinetService定义可选地脚／可拆前板、标准板通风孔、独立内抽及v86；cabinet-builder-core派生孔间实体和硬件，cabinet-model共用生产构造与记录器。新地脚模式修正无底侧／背起点，旧构造不变。共享搭建器沿原草稿／mutate，项目、仓库和离线缓存接收v86，无新脚本或保存通道。见[检修契约](CABINET-KITCHEN-SERVICE.md)。

2026-11-11（86面板）：product-rules集中panelVariants与mountHeight，panel-bull-g12-model选择37款Blender离线网格；静态构造供正式场景和实体，款式进入缓存／空间签名及采购分组。v84沿原mutate／项目／仓库／缓存；只新增两段经典资产／模型脚本，不引入状态或构建机制。见[型号契约](PANEL-BULL-G12.md)。

2026-11-11（旧编辑器入口清理）：删除已停用的模板柜工作区及柜体／厨房编辑器转发API，生产调用直接进入`FurnishCabinetBuilderUI`；仍用于原生厨房／洗衣区的背板和外观表单移至`src/ui/cabinet-form-controls.js`。删除旧浏览器命令别名及88份旧浏览器脚本、3份旧手工编辑器脚本和1份冗余命令包装，现行160专项保留。恢复与生产构造兼容保留；损坏柜体的元数据识别和空间签名不再阻断其它家具修复，不自动补造或删除损坏记录。见[全量检查](../projects/1601/archives/validation/regression-history.md#2026-11-11-全量检查与缺陷修复)。

2026-11-11（原柜箱独立尺寸）：cabinet-assembly-core统一提交原组件柜尺寸与安装位置；kitchen-core、生产模型／实体与二维直接消费显式独立结构，连续台面保留自身基准。独立板件与台面／附属柜相交进入编辑器和全案核对；新语义v83贯穿原项目／仓库／恢复缓存，无新加载脚本或保存通道。旧缺失保持原规则，见[验收](validation/cabinet-native-independence-20261111/README.md)。

2026-11-11（Codex Blender插件）：plugins/furnish-blender通过标准stdio MCP封装锁定的DSH独立runtime，不依赖DSH宿主包；本机数据目录生成Node内置TS转换结果，带认证回环Gateway保留上游会话与队列。furnish_model调用原verify-model-pipeline的隔离流程，生产几何／发布／项目保存保持原入口；无新增应用经典脚本或构建依赖。供应补丁只修队列失败退出和工程载入顺序。见[Codex工作流](CODEX-BLENDER-PLUGIN.md)。

2026-11-09（原柜完整组件化补齐）：餐边柜与一字／L／U 厨房原模块真正保存 v2 组件树；特殊旧构造以生产物理轮廓归属实际组件，不保存旧模板。跨模块拖放原子更新两端，分边点选与净深标注读取真实身份和板件。未知输入报错保留，取消旧参数编辑回退；显式新语义最低 v81，原阳台标准组件保持 v80。通过 180 组配置、42 组真实网格／材质、213 种项目配置及桌面逐板 GLB 核验，边界与证据见[完整组件化验收](validation/cabinet-complete-lego-20261109/README.md)。

2026-11-09（乐高交互与细节统一）：按实际拖放差异及四处截图批注，普通柜和原阳台组件柜共用workspaceTools、componentTree、componentInspector、previewDoors、placement；预览共用生产绿色预览、组件标注及鼠标／方向键手势。移除阳台独立布局样式、圆形模块号及简化组件属性，开放操作区沿实际台面顶与上柜底派生并可调整净高；不生成虚构封板。无新持久字段，原v80链保持；专用水槽／连续台面／设备关联继续原宿主规则。见[对照审视](validation/cabinet-editor-parity-20261109/README.md)。

2026-11-08（原洗衣柜真实组件化）：原地柜保存m.structure的v2组件树，原吊柜／开放柜转换为同一组件树；编辑前在可取消草稿转换并逐板／枢轴／开合核对，直接编辑层板、隔板、门、抽屉，不再回退旧模板参数。frontBand／backBottom保留原前面板空间及无底背板标高，显式新语义最低v80；当前阳台36块生产实体一致。见[验收](validation/laundry-existing-lego-20261108/README.md)。

2026-11-08（唯一乐高编辑器）：按用户明确要求取消独立组合编辑界面，所有柜体／厨房入口统一为FurnishCabinetBuilderUI.open；原生结构以cabinet-builder-native-adapter在同一mountShell、组件库、结构树、属性栏与生产预览内编辑，无二级柜体编辑跳转。移除旧普通柜／厨房弹窗实现，保留原数据及专用构造。无新持久字段，见[统一契约](CABINET-ASSEMBLY-EDITOR.md)。

2026-11-08（洗衣区／餐边柜模块设计）：cabinet-assembly-core与assembly-editor经典脚本在保留专用配方的前提下统一新界面入口；独立柜箱复用v2生产树，原地柜／餐边柜共享模块支持前后基准与偏移；laundry.worktop直角轮廓沿topGeometry/slabGeometry进入二维、生产实体、碰撞和GLB。显式新语义最低v79，沿原草稿／mutate／项目／仓库／缓存，见[组合编辑契约](CABINET-ASSEMBLY-EDITOR.md)。

2026-11-08（可拆卸层板标记）：组件柜沿共享水平板选择保存可选removable／lowerRemovable／upperRemovable；生产几何以独立透明材质保留，spatial排除能力标记但包含独立ignoreCollision开关；solidParts按板件元数据排除关闭碰撞的板件，实际删除继续原结构链。UI沿原草稿历史与mutate保存，显式标记最低v77并保留旧项目／仓库／缓存读取。见[CABINET-BUILDER.md](CABINET-BUILDER.md#可拆卸层板标记2026-11-08)。

2026-11-08（衣物厚片）：三款garmentPhoto复用storage-supply/static-asset与原底部离地和姿态边界；三个经典离线资产脚本含照片UV／RGBA，BG0衍生alpha只用于作者轮廓。新模板storageSupplyRevision2沿v57／pose v58，无新实例字段或保存通道，见[衣物契约](GARMENT-PHOTO-CARDS.md)。

2026-11-08（统一层板编辑）：cabinet-builder-core用稳定组件／边界身份统一活动、固定及开放区边界层板，生产矩形形状与原shelf构造参数共用，UI共用拖动／属性／历史。可选形状与边界后退最低v76，原缺省不补写，沿当前／命名／组件库／项目／仓库／file缓存；无新脚本加载或保存通道。见[层板契约](CABINET-BUILDER.md#层板编辑与结构用途统一2026-11-08)。

2026-11-08（多段门）：multiDoor保存1–12段及逐扇稳定身份/姿态/限位，共用生产doorPose、门构造与完整扫掠；新建单段/上下门同走此结构。显式升级挂衣柜读取原门段和挂衣杆，最低v74。未增加脚本/保存通道，原其它组件柜空间规则不升级。见[契约](CABINET-BUILDER.md#多段门与逐门扇开合2026-11-08)。

2026-11-08（组件柜扩展）：柜箱重接复用按依赖分配稳定身份；v2新增顶封板、上下分段门及挂衣杆，共用生产门构造/扫掠/板件实体。显式升级仅在输入边界一次转换，不保存旧配置；MCP cabinetUpgrade沿原批量预演/mutate/保存。新组件最低v73，基本v2仍v72。见[搭建契约](CABINET-BUILDER.md#重接复用三类组件与试点升级2026-11-08)。

2026-11-08（霜山提手默认）：按用户确认改为放平静态资产，catalog／product-rules新建高180mm；本型号geometryVersion2覆盖几何缓存与确认，无新字段／格式。旧保存高度不改写。见[局部复验](../projects/1601/archives/validation/toolbox-shimoyama-folded-20261108/README.md)。

2026-11-08（组件柜搭建）：新增cabinet-builder-core与cabinet-builder经典脚本，v2组件树以稳定ID／连接／相对安装位置持久，核心派生mm板件调用共用生产构造；正视拖放、三维、数字实体、场景门抽和GLB同源。库沿store.custom／原mutate保存，含新树最低v72，保留toolbox v71及其余格式。见[乐高式搭建](CABINET-BUILDER.md)。

2026-11-08（霜山9L工具箱）：新增storageSupply独立类型及经典离线资产脚本，Blender 13件沿storage-supply→static-asset生产显示／实体／导出；mountHeight及pose3D沿v57/v58，无新字段或保存通道。见[型号](TOOLBOX-SHIMOYAMA-9L.md)。

2026-11-08（工具箱阵列）：toolbox_jiabangshou_390复用inventoryArray普通家具记录及原属性/MCP/mutate，显式阵列最低v71，项目/工作区/离线缓存保留历史版本读取；生产资产/实体/安装基准沿原单件，无新字段或保存通道。见[工具箱](TOOLBOX-JIABANGSHOU-390.md#关联阵列2026-11-08)。

2026-11-08（柜体局部结构）：cabinet-core统一活动层板／底板／分柜踢脚mm实体及柜箱高度，cabinet-model共用生产组件；旧编辑开关在读取边界集中消费，空间确认与缓存沿完整cabinet。显式局部字段及上柜嵌套字段最低v70，沿原mutate／项目／工作区／离线缓存，无新增脚本或保存通道。见[契约](CABINET-LOCAL-STRUCTURE.md)。

2026-11-07（方块阵列）：block复用inventoryArray普通家具记录及原属性/MCP/mutate，显式字段最低v69并兼容旧工作区/缓存；无新模型或保存通道。见[方块](BLOCK-PLACEHOLDER.md)。

2026-11-07（上下柜独立布局）：cabinet.tiers以根配置为下柜、独立upper配置为上柜，tierParts统一后沿对齐、深度／高度及局部偏移；两柜继续调用同一生产构造、板件记录器和组合核心。选择临时tier键路由门抽，父草稿统一mutate；v67项目识别复用已协调的67／68版本基础，无新加载脚本。见[分层契约](CABINET-TIERS.md)。

2026-11-07（懒角落收纳盒）：七款150mm高固定规格复用storageSupply与inventoryArray，五件Blender薄壁/前U口资产供生产显示、实体和导出同源；新增七个本地经典资产脚本。底部mountHeight默认0，显式阵列v68并保留历史缓存/项目读取，无新实例字段或保存通道。见[型号及边界](STORAGE-BINS-LANJIAOLUO.md)。

2026-11-07（预览净深）：cabinet-core.depthSections派生临时高度区段，cabinet-preview在模型标注中显示净深，厨房沿生产组矩阵投影；正视保留数值，避让小窗／选中轮廓。无新字段、几何或保存变化，见[验收](validation/cabinet-depth-label-20261107/README.md)。

2026-11-07（罐身包装）：两款标准罐独立作者／发布器在原七件几何上加入受限body UV／内嵌图案，storage-supply-model为各规格阵列共享DataTexture；数值记录器不消费材质。GLB／离线file共用同源图，无新加载脚本／实例字段／空间版本，原v66阵列保持。见[包装与传递](BEVERAGE-CANS.md#雪花清爽包装2026-11-07)。

2026-11-07（佳帮手工具箱）：新增storageSupply类型及一个本地经典资产脚本，沿storage-supply-model→static-asset-model共用生产显示/实体/导出。mountHeight与pose3D复用v57/v58，无新持久字段或保存通道；透明白名单按型号/部件限制，见[工具箱](TOOLBOX-JIABANGSHOU-390.md)。

2026-11-07（柜体组合核心）：cabinet-core.boxTopology定义横向柜箱与隔间归属，assemblyLayout统一mm净宽／模块外宽／柜箱边界；旧查询只投影该布局。生产模型、二维、顶封板、门板范围、编辑树及模块操作共用，自动配门按现有柜箱执行。无新脚本、项目字段／格式或保存通道，见[组合契约](CABINET-COMPONENTS.md)。

2026-11-07（标准罐）：两款beverage_can复用storageSupply生产构造与既有inventoryArray普通家具记录；新增两个本地经典资产脚本，仍沿static-asset、产品离地及mutate保存，无新持久字段。显式罐阵列最低v66，项目／工作区／缓存保留历史读取；单件v57及pose3D v58保持。见[易拉罐](BEVERAGE-CANS.md)。

2026-11-07（三维垂直尺）：scene-measure保留原始表面两点，按世界竖轴派生锁定终点，虚线显示表面参考；按钮与Shift共用临时状态，完成后冻结该条锁定方式，可还原原始斜距，无持久字段或加载变化。见[垂直锁定](MEASUREMENTS.md#垂直锁定2026-11-07)。

2026-11-07（三维测量）：scene-measure经典脚本保存临时两点与屏幕标注，主三维注入生产网格射线、可见性与观察裁切；底部工具栏常驻入口及M共用，沿原OrbitControls导航并隔开家具／柜门交互。世界m转显示mm，几何变化清除，无新项目字段／格式／保存通道，见[测量说明](MEASUREMENTS.md)。

2026-11-07（6L冻干桶）：独立storageSupply类型复用现有static-asset与生产实体／二维矩形占地，新增一个本地经典资产脚本；尺寸316×309×187、mountHeight新建0，现有v57／pose v58能力与保存链保持，无新字段。Blender源／10件部件及验证见[6L冻干桶](FREEZE-DRY-BUCKET-6L.md)。

2026-11-07（原位物品阵列）：product-rules声明猫砂／猫粮／VIHALS的inventoryArray，design-core沿现有家具记录生成、复制和解除；保留单品ID及生产构造，不另建模型／保存通道。UI和MCP受限arrayEdit共用预演／mutate，v63往返；原位关联不改变空间输入，数量编辑读取真实折叠包络，见[物品阵列](INVENTORY-ARRAY.md)。

2026-11-07（纸品阵列）：product-rules统一卷纸／抽纸的可选paperArray、排布及派生外包；storage-supply-model复用原Blender单件，旧缺失继续原层。沿属性／MCP／mutate及v62项目／工作区／缓存，三维、姿态与实体缓存覆盖参数，无新加载脚本或保存通道。见[纸品阵列](PAPER-ARRAY.md)。

2026-11-07（2kg猫粮袋）：独立storageSupply条目沿既有生产构造／实体／保存链；本型号受限RGBA与UV标签供HTTP及离线file同源使用，独立Blender发布器保留通用无贴图发布范围，无新实例字段。见[模型契约](CAT-FOOD-2KG.md)。

2026-11-07（柜型参数复核）：cabinetFrontAppearance统一门／抽面及厨房模块外观；kitchenModuleConfig把可选模块外观和drawerExtensions传入共享构造，v61贯穿项目／仓库／缓存。净深仍只派生实体；原结构配方保留，见[参数矩阵](validation/cabinet-parameter-parity-20261107.md)。

2026-11-07（柜体组件化）：cabinet-core.carcassFrame提供mm柜箱基准，cabinet-model.createComponents统一生产板件、门扇、抽盒、把手与随动身份；柜型配方保留分段和设备约束。无新字段、脚本或保存通道；定向修复餐边圆钮和上下分柜重复身份，见[共享组件](CABINET-COMPONENTS.md)。

2026-11-07（共享背板）：cabinet-core.backPanelPart／depthSections统一参数化柜的实体与分段净深，cabinet-model沿原身份构造；柜体／厨房／附属柜共用数字输入。厨房默认、模块、末端与扩展柜型背板采用v60，普通v59及旧缺失保持；无新脚本或保存通道，见[组件契约](CABINET-NET-DEPTH.md)。

2026-11-07（独立背板）：product-rules集中背板范围／默认，cabinet-core按独立backThickness推导普通柜内表面；生产背板、层板及抽盒同源。新字段采用v59项目／工作区／缓存，旧缺失保留原厚度；沿原草稿／mutate／保存，详见[净深契约](CABINET-NET-DEPTH.md)。

2026-11-07（用户纸品尺寸）：新增心相印9卷层／6包层与湿巾三款Blender资产，storageSupplyRevision=2仅为新类型选择v57；仍复用storage-supply-model、安装离地与原MCP／mutate保存，无新持久字段。单件尺寸与27／24数量见[囤货柜修订](STORAGE-CABINET-2400.md)。

2026-11-07：storageSupply族与四款静态Blender离线资产共用storage-supply-model→static-asset，新增经典脚本供正式显示／数值实体；仅含本族数据采用v56，沿原mutate／MCP保存。三等宽柜副本与尺寸依据见[囤货柜](STORAGE-CABINET-2400.md)。

2026-11-06：windows-integrity Node／PowerShell只读标签查询共用于启动与打包，检查实际EXE的SACL强制完整性而不读写审计策略；源码和MCP拒绝Low运行时，打包明确提示不可启动产物。两脚本进入runtimeFiles，无网页或持久数据变化，见[根因验证](../projects/1601/archives/validation/desktop-integrity-20261106/README.md)。

2026-11-06：launch-desktop供源码cmd和MCP启动共用本机运行时位置，优先显式／环境／.local覆盖后再查标准目录；随runtimeFiles打包。仅桌面Node脚本，无网页加载、装修数据或保存语义变更。见[启动恢复](DESKTOP.md#2026-11-06启动目录故障恢复)。

2026-11-06：cabinet-core 为entry派生结构板及净高系数；生产板件补充cabinetInspect，cabinet-preview／editor共用结构板拖动、快照取消和原草稿保存。无新网页脚本、字段或格式版本，见 [结构板链路](ENTRY-STRUCTURAL-BOARDS.md)。

2026-11-06：cabinet-core 集中 entry 下门下延边界，cabinet-model 与预览／数值板件／GLB共用原生产构造；UI沿草稿／mutate。完整cabinet缓存和确认覆盖lowerDoorDrop，含字段采用v55；无新脚本或保存通道。见 [门板下延](ENTRY-DOOR-DROP.md)。

2026-11-06：pet-feeding-core 统一定制架构造与线性扫掠，pet-feeding-frame-model 内嵌原喂食器生产构造器；新经典脚本，petTrayOpen 进入原 UI／mutate、实体／3D 缓存及项目核对。含类型采用 v54，见 [金属架契约](PET-FEEDING-INSERT.md)。

# 模块与加载约定

2026-11-07（三维直接操纵）：selection-transform提供XYZ手柄、三旋转环和环上固定数值条，取消浮卡评分换位。新增product-pose经典核心，共用真实生产顶点、二维投影、实体和Three刚体姿态；product-rules限定独立日用品／方块可倾斜，可选pose3D采用v58，旧缺失不迁移。沿design-core与一次mutate提交，无新保存通道。HTTP／断网file／隔离桌面和正式GLB已验证，见[直接操纵](3D-ELEVATION-CONTROLS.md)。

2026-11-06（宠物用品）：两款独立类型复用pet-supply-model→static-asset-model，Blender源／离线脚本供显示、实体与导出共用；新增经典脚本并实测HTTP／断网file。含新类型采用v53，MCP配置增加受限库替换动作，沿原replaceFurniture与mutate／flush，不存动作键。见[模型及调研](PET-SUPPLIES.md)。

2026-11-06（底部开放区）：product-rules集中entry底部中层板默认，cabinet-core读取可选entry.shoeShelf，生产模型按稳定身份取消一块板；UI沿草稿／mutate，CabinetMotion、缓存及空间确认读取原完整配置。含字段采用v52项目／工作区／缓存，无新加载脚本；见[验收](../projects/1601/archives/validation/pet-station-20261106/README.md)。

2026-11-05（柜体调整方向）：design-core统一resizeAnchorPosition与local-left/right；snapping.resize扩展有符号移动侧，canvas/selection沿原生产尺寸和拖动链路。柜体草稿尺寸/模块编辑复用端点换算，旧世界基准不迁移；新枚举项目/工作区/缓存v51，无新经典模块或保存通道。见[验证与边界](validation/cabinet-resize-direction-20261105/README.md)。


2026-11-05（柜体上下分箱）：cabinet-core统一stackedBoxes、双板净高与门段；cabinet-model以原生产构造派生双板及分段侧/背板，整高endPanels保持。cabinet-preview可从同箱任一隔间选择共用分界；UI沿原草稿/mutate，首开视口全屏、属性问号与宽度适配。含字段的项目/工作区/恢复缓存v50，旧缺失不补写，无新加载脚本。见[验收](validation/cabinet-design-20261105/README.md)。


2026-11-05（测试清单与净距复验）：model-profiles按garden能力选择既有共用测试；浮动净距复用wall-finish-fixture的四壁用例并沿clearanceFrame验证产品局部动作／拒绝。仅验证清单、夹具和导航索引维护，无新增生产脚本、项目字段或应用状态通道，见[复验](validation/test-failure-fixes-20261105/README.md)。

2026-11-05（测试目录收尾）：scripts/lib/test-artifacts统一批次身份／排他锁、共用工作副本与成功清理；浏览器、模型、桌面入口及13个合成缓存／项目测试接入，六个专项浏览器用例复用调度器工作区。报告与新增成果保留，失败／中断／未知旧目录不扫除；无生产加载、项目格式或保存通道变化。见[生成物约定](OUTPUT-ARTIFACTS.md#测试目录自动收尾2026-11-05)。

2026-11-05（存量离地补齐）：product-rules集中bottomElevation及底部／原安装基准转换；共用生产边界平移显示、数值实体及开启空间。十类旧内联构造移入legacy-furniture-model，仍为原几何；新增经典脚本。v49支持通用offset与帘布bottomPhysical，原生字段、旧缺失和原保存通道保留。参照[产品契约](PRODUCT-RULES.md#2026-11-05存量类型的离地补齐)及[验收](validation/bottom-elevation-20261105/README.md)。

2026-11-05（通天柱猫爬架）：product-rules声明独立身份、2100–2750mm高度范围及顶部拟合规则；cat-tower-model沿static-asset消费60件离线Blender网格，h仅改变杆和顶撑，显示／实体／GLB同源。新增资产与经典模型脚本，无新持久字段、格式或保存通道；保留旧cat_tree，见[型号契约](CAT-TOWER-JD-10141711472484.md)。

2026-11-05（循环扇拆杆／离地）：product-rules.circulatorLayout集中档位及尺寸链；circulator-model对29件Blender资产仅变换两段立柱与上部平移，复用h和mountHeight。属性沿mutate，原h／离地及geometryVersion2覆盖三维／实体／确认；本型号新保存v48并读取旧项目和缓存，无新专用字段或加载脚本。见[拆杆验收](../projects/1601/archives/validation/fan-x231-height-20261104/README.md)。

2026-11-04（FA18-X231循环扇）：product-rules注册1100mm静态落地产品，circulator-model复用static-asset读取28件Blender离线网格，显示／实体／导出同源；新增资产和经典模型脚本，无新字段／格式／保存通道。见[FAN-AIRMATE-FA18-X231](FAN-AIRMATE-FA18-X231.md)。

2026-11-04（净距标注）：drawing-core.clearanceFrame统一单件产品轴与多选图纸轴，canvas-interactions测距／数字定位共用旋转；plan-renderer与property-panel共用方向及生产参照名称。snapping只在派生结果补充enclosingStructure，沿原包含查询区分内板件和外部结构，未改实际距离／碰撞／项目字段。加载与保存通道保持，见[验收与底层评估](../projects/1601/archives/validation/clearance-labels-20261104/README.md)。

2026-11-04（折叠椅端态与配色）：folding-chair-core统一三组刚性端态与实际顶点包络；product-rules声明foldingChairFolded／既有mountHeight和geometryVersion2。生产、二维、实体、缓存／空间确认同源；主体配色沿color，销钉不染色。显式配置采用项目／工作区／恢复缓存v47，旧缺失展开且不补写。新增一个经典核心脚本，无独立保存通道；见[端态与收纳](CHAIR-IKEA-VIHALS.md)。

2026-11-04（VIHALS折叠椅）：product-rules声明独立chair_ikea_vihals身份、800mm高度和落地包络；folding-chair-model复用static-asset构造及官方15件网格，专用受限发布器内嵌UV／512²颜色与ORM贴图。新增两个本地经典资产／模型脚本，测距与碰撞沿原生产记录器，无新字段／格式或保存通道；展开静态及来源外包差异见[VIHALS](CHAIR-IKEA-VIHALS.md)。

2026-11-03（艺术玻璃）：product-rules统一九款花纹、尺寸和离地；art-glass-model生产参数化闭合板及单面内嵌法线供主场景／GLB／数值实体共用。新经典脚本支持HTTP及离线file，artGlassPattern参与3D缓存而不影响空间确认；含新类型采用v46并保留历史工作区读取。见[玻璃隔断](ART-GLASS.md)。

2026-11-03（侧收口）：product-rules集中侧枚举与50mm初值／范围，cabinet-core派生外侧正面薄板、配色及占地；cabinet-model供预览、数字板件与GLB共用，SVG和厨房父组合显示同源投影。可选cabinet.sideClosures使用v45项目／工作区／恢复缓存，旧缺失不开启；完整配置覆盖实体与三维缓存／空间确认，颜色仍排除。原草稿、mutate、保存与经典脚本加载保持，见[收口验收](../projects/1601/archives/validation/cabinet-side-closure-20261103/README.md)。

2026-11-02（工作区层级）：workflow-tools沿drawer／panes提供任务快捷切换与紧凑工具菜单，observation-layers沿原mutate提供分组展开及按可用画布宽度浮动；菜单中的铺砖／吊顶入口与工具选中态同步调整调用方。核对概览与画布入口共用review计数，预算只移动原有DOM到折叠容器，不另建保存通道。history-sharing的方案选择器仍调用switchDesign；catalog-compact仅使用huxing-panes本机偏好。无新加载脚本或项目字段，见[工作区验收](../projects/1601/archives/validation/workspace-ui-20261102/README.md)。

2026-11-01（阶梯花架）：product-rules.gardenLayout集中派生及校验五项独立结构输入，balcony-garden-model生成上下错位的板条与真实立柱。实体／三维缓存及核对上下文只为阶梯款追加结构值；属性沿mutate、MCP沿产品能力配置，采用v44项目／工作区／恢复缓存，无新脚本加载。原花架和其它型号的核对上下文保持，见[阶梯款](../projects/1601/archives/validation/stepped-rack-20261101/README.md)。

2026-11-01（拖动缓存）：FurnitureSolids在局部几何读取／重建前命中世界实体LRU，避免形状工作集超过32项时反复构造静止家具；键、容量、生产几何和空间语义不变。主三维的盆栽增量位姿沿产品安装能力恢复mountHeight。无新字段或加载资源，见[性能验收](validation/balcony-drag-performance-20261101/README.md)。

2026-10-31（阳台分层花架）：balcony-garden-model提供通用参数化开放架及三种盆栽，product-rules声明类型／高度／已有安装能力；实际结构沿FurnitureSolids→CabinetMotion提供柜内实体，冠幅与薄叶共用生产几何。新增一个经典脚本，无新字段／保存通道／格式版本；旧plant模型保持，见[BALCONY-GARDEN.md](BALCONY-GARDEN.md)。

## 2026-10-31：洗衣机门向

product-rules集中washerDoorSide能力／默认left；washer-motion-core统一门组反射、轴心、姿态、当前轮廓和12片扫掠，washer-model复用原资产，仅门组变换。属性沿mutate，实体／3D缓存及洗衣机确认读取方向；显式字段采用v43项目／工作区／恢复缓存并读取旧版本，无新脚本。见[洗衣机方向](WASHER-LITTLESWAN-TG10K60W.md)。

2026-10-31（MCP注册启动）：register-codex-mcp沿官方CLI仅创建缺失的furnish注册并探测新stdio连接，保留已有超时／工具限制／禁用与异目录绑定；桌面MCP菜单共用ensureMcp，首次连接后可选本机启动检查。一键cmd／npm入口启动或复用桌面并等鉴权就绪，打包运行时可自带Node模式。无装修字段／网页加载／保存变化，见[MCP注册与启动](MCP.md#注册与启动入口)。

2026-10-31（MCP设计与视觉）：mcp-core扩展家具库／新增／产品配置与相机／截图固定命令。UI与MCP共用createCatalogFurniture，配置沿产品能力、完整工作区预演及原mutate／flush；主场景公开受限相机与端态等待接口，桌面capturePage输出原生PNG，stdio返回image块。无新项目字段／加载脚本／保存通道，桌面壳需更新，见[MCP契约](MCP.md)。

2026-10-31（飘窗窗上墙体）：bay-window-core.upperWalls按凹入式飘窗实际轮廓、窗顶和邻室房顶派生实体；bay-window-model用于正式三维／GLB，wall-finish-core.spatial以同源有限高度墙体供实体、开启与量距复用。新增一个经典本地脚本，无新持久字段／格式变化；适用确认纳入派生上下文，见[验收](../projects/1601/archives/validation/bay-upper-walls-20261031/README.md)。

2026-10-31（S05118视觉精修）：保留17件身份，v8软包圆肩／连续鼓度／贴面滚边与环扶手过渡由Blender作者源发布；armchair-model仅对S05118环扶手按路径生成木纹UV。型号solidModel.geometryVersion进入已有实体规则缓存、3D实例缓存和空间确认上下文，定向失效旧几何确认，无新持久字段／加载脚本；见[分阶段视觉与生产复核](../projects/1601/archives/validation/chair-s05118-visual-20261031/README.md)。

2026-10-31（飘窗板材）：product-rules.windowLining统一石英石板与三／四面木套的尺寸链、安装和板件；window-lining-model参数化生产构造供主场景／GLB／FurnitureSolids记录器复用，沿CabinetMotion进入实际空洞与净距。属性仍走mutate；两专用字段参与缓存及定向空间确认，含新类型采用v42项目／工作区／缓存。新增一个经典脚本，见[窗台板与包套](WINDOW-LINING.md)。

2026-10-31（全量回归基座）：tests/helpers/production-source按函数名提取当前生产区段并拒绝缺失，旧场景fixture不再绑定空参数签名；layer-context补真实沙发床／单人椅生产模块，归档测试沿产品legacyPaths核对迁移后原图。仅测试维护，无生产加载／模型／保存变更；415套件及浏览器／桌面结果见[全量验收](../projects/1601/archives/validation/regression-history.md#2026-10-31-全量检查与测试入口修复)。

2026-10-31（产品资料目录）：参考原图统一到assets/models/<id>/references，asset.json维护来源类别／哈希／历史路径／缺失记录，生成每产品README及可离线搜索总览。model-asset-index校验39份档案并关联15组生产模型及参数化目录；import-model-reference本机导入去重且同名不覆盖。旧资料文档链接更新，历史验收记录保留，模型与运行文件路径／哈希不变；见[资料结构](MODEL-ASSET-STORAGE.md#产品目录输入到输出)。

2026-10-31（资产索引）：model-asset-index沿product-rules／model-profiles生成assets/models的相对路径README／JSON，来源哈希识别当前GLB，保留其它版本／材质工程并列出参数化及目录条目；不参与应用加载。index-model-assets更新／核对，organize-model-assets仅导出可选本机副本，全屋绑定留在.local。见[存放说明](MODEL-ASSET-STORAGE.md)。

2026-10-31（电视图片）：product-rules注册可选tvImage与图片范围；property-panel本机解码缩小后沿mutate保存内嵌JPEG。model-primitives独立CanvasTexture供原生产电视屏幕使用，图片签名驱动重建，clearGroup沿材质dispose释放纹理；不变几何与空间确认。含图片项目／工作区v41、旧缓存兼容，无新增加载脚本；见[验收](../projects/1601/archives/validation/tv-custom-image-20261031/README.md)。

2026-10-31（S05118书椅）：产品规则注册独立chair_yeswood_s05118与840mm高度，armchair-model按s05118配置读取17件Blender离线资产，二维保留环扶手轮廓。仅新增一个经典资产脚本，既有生产实体／测距／碰撞、mutate和恢复链路复用，无新字段／版本；见[型号契约](CHAIR-YESWOOD-S05118.md)。

2026-10-31（物体方向）：drawing-core.furnitureDirections沿产品局部轴派生选中家具四向标注，plan-renderer在gSel编辑覆盖层绘制并反转图纸文字角度。directions开关复用huxing-ui本机偏好，旧偏好缺失默认开启；无项目字段、空间规则、撤销或加载机制变化。见[验收](validation/furniture-directions-20261031/README.md)。

2026-10-31（家电材质扩展）：受限物理常量覆盖TG透射玻璃、冰箱涂层与烟机不透明黑玻璃；后两构造器共用createMaterial。TG清理光学轴心退化几何并升几何版本4，空间确认改读实际版本，缓存沿已有版本键失效；无新持久字段。三款作者／发布、双入口导出、空间、GPU与精修下载回读见[第二阶段](../projects/1601/archives/validation/appliance-materials-stage2-20261031/README.md)。

2026-10-31（家电材质）：model-primitives.createMaterial统一标准／物理材质选择，全局缓存与洗衣机共用；仅TG白名单常量扩展经asset_pbr→离线模块→生产GLB→Blender。程序微表面保留在独立精修模板，未烘焙至GLB；TG玻璃薄壳引入仅本型号几何版本3，无新字段。见[第一阶段验收](../projects/1601/archives/validation/appliance-materials-20261031/README.md)。

2026-10-31（后台自动接替）：server-runtime跟踪后台依赖和延迟加载的core/data/render生产源，检查ctime／mtime／大小与文件集后按内容计算代码指纹；backend-update预检经典／ES模块语法并通过固定本机启动器在同根目录同端口接替。预检代际变化拒绝接替旧服务，渲染busy时延后，新程序继承桌面owner以正确退出。repository-workspace启动／写入前检查并先保全缓存，repository-storage在更新等待后合并最新pending，不刷新state或撤销栈；旧页面写请求仍有503及原重试兜底。读取修订按已记录格式生成storedText，避免新格式推导把未改文件误判成外部修改。见[自动更新契约](REPOSITORY-SAVES.md#2026-10-31后台自动更新与工作区版本)。

2026-10-31（保存版本诊断）：repository-storage恢复候选改读共用repository-core.workspaceVersions，移除第二份硬编码版本表；core区分未知工作区版本与结构错误，服务以422及WORKSPACE_VERSION_UNSUPPORTED返回支持版本，GET工作区附支持清单，UI保留错误元数据。旧后台失败后仍由原pending／retry续写最新快照，不重建状态或绕过版本校验。见[保存契约](REPOSITORY-SAVES.md)。

2026-10-31（家具库面板）：workflow-tools在原网格的--lib-w上增加可捕获指针／键盘的分隔条，panes.libraryWidth沿huxing-panes记忆；按窗口与图层／属性开关限制宽度，窄屏仍用抽屉。catalog-collections改为原四来源的select，catalog-ui沿原libUI切换，分类／用途／尺寸统一折叠并显示有效条件；无项目字段、撤销通道或加载变化。见[验收](../projects/1601/archives/validation/library-ui-20261031/README.md)。

2026-10-31（沙发床端态）：sofa-bed-core派生6个运动父节点和占地，103件Blender生产模型（细节资产v3）在拟合后作刚性端态变换；sofaBedOpen沿mutate、v40项目／工作区／缓存恢复，定向确认与实体缓存同步。新增一个经典核心脚本，HTTP／file及实际EXE隔离验证，见[契约](SOFA-BED-YESWOOD-Y107H03.md)。

2026-10-31（Y107H03沙发床）：独立sofa-bed静态Blender资产由产品规则注册，生产构造／SVG／目录与数值实体同步；新增两个经典本地脚本，无新字段／版本。49件收起模型、HTTP／断网file、实际EXE隔离保存和GPU三机位见[型号契约](SOFA-BED-YESWOOD-Y107H03.md)。

2026-10-31（手动优先保存）：编辑仍沿 save／autosave 即时写恢复缓存，repository-storage 通过 debounce:false 将首个未保存修改的60秒作为固定兜底期限，后续编辑只替换待写快照；dirty与pending区分待保存／写入中。全局Ctrl+S先提交普通属性输入，再沿原flush／retry确认正式文件；无变化不新增文件修订。顶部显示状态及成功时间，离页切后台不再立即写文件，关闭时原flush和未保存提示保留；MCP仍显式flush。无新项目字段或加载脚本，见[保存契约](REPOSITORY-SAVES.md)。

2026-10-31（Furnish MCP）：stdio入口 furnish-mcp通过 desktop-mcp 的鉴权本机端点连接主桌面窗口；mcp-core共用工具清单与参数校验，mcp-bridge以当前画布为准，沿 createDesign／resizeFurniture／mutate／repositoryClient.flush 和生产spaceCheck执行四种固定命令。revision覆盖页面会话、保存时间、当前状态及方案绑定，requestId去重；无独立项目写入、撤销或持久字段。两个经典本地脚本末尾加载，HTTP／file保持；桌面壳需更新并重启。见 [MCP 契约](MCP.md)。

2026-10-31（0.58米转角柜）：Y00Y06058以独立type／Blender源与离线资产加入目录，产品规则选择标称580×580×1900及模型比例；共用corner-bookcase核心／生产适配器按各自源逐板拟合。旧450款资产／数据保持，无新持久字段；两款重建发布、空间、HTTP／断网file逐部件导出回读及GPU三机位／工程重开通过。见[580款契约](CORNER-BOOKCASE-YESWOOD-Y00Y06058.md)。

2026-10-31（模型整链路覆盖）：model-profiles维护后引入产品／参数化柜体清单，隔离批次按各自路线执行具名资产作者预检／发布、空间与结构专项、双入口生产导出、逐部件Blender回读、实际GPU三机位与下载工程重开。原建模路线／资产／持久结构保留；Y52Y09继续使用柜体板件身份，组合按全部关联成员回读。缓存动画通过公开导出逐片核对保存目标端态，不以传递一致或总包络代替姿态正确。对照发现五类升降帘局部实体漏加安装高，通过solidModel.base声明由共用记录器加一次，缓存读取声明，空间确认只对适用模型追加语义标记。见[流程](BLENDER-MODELING-PIPELINE.md)及[90项验收](validation/model-pipeline-20261031/README.md)。

2026-10-31（转角书柜）：corner-bookcase-core按产品规则派生五层L形板件，corner-bookcase-model逐板拟合14件Blender离线网格；生产构造器经FurnitureSolids／CabinetMotion提供21个保留缺角的空间片，SVG与平面共用L形轮廓。原mutate与尺寸／项目恢复保持，无新字段或版本；三个经典本地脚本已验HTTP与断网file，见[型号契约](CORNER-BOOKCASE-YESWOOD-Y00Y06.md)。

2026-10-31（叠放方凳）：product-rules.stoolStack派生总高，stack-stool-model按数量／增高重复独立Blender离线网格；主场景与bodyParts／directional／柜内六向净距共用生产构造。属性沿mutate编辑stoolCount／stoolPitch及原mountHeight，缓存和本类型确认覆盖输入。含方凳项目／工作区v39及可读旧版的v39缓存；新增两个经典本地脚本，HTTP及断网file已验证。70mm增高是可调图片估算，见[方凳契约](STACK-STOOL-CITYLONG-370.md)。

2026-10-31（平面重绘性能）：layout-geometry的volumeOverlap每对家具仅解析一次生产板件，并用完整投影包围盒排除分离板件，再沿原高度裁切与多边形精判。app碰撞结果只在withCanvasPlan同步绘制作用域内共享，属性栏／页头与图层共用，异常后释放，不跨编辑或恢复保存缓存。model-solid-recorder按网格预计算仿射变换，furniture-solids保留生产顶点／面结构；无持久字段、格式或加载顺序变化。见[启动验收](validation/startup-performance-20261031/README.md)。

2026-10-30（建模验收入口）：verify-model-pipeline在私有副本串联TG10K60W作者／发布、几何／状态、HTTP及file生产导出、Blender回读和三机位正式API渲染／下载工程重开。washer作者保存前复用spec预检材质与运动归属，发布限制不变；生产运行、资产与持久字段未改动。见[整链路流程](BLENDER-MODELING-PIPELINE.md)。

2026-10-30（顶部文件操作拆分）：取消三页签文件面板，saved 状态节点移到顶部 saveMenu，点击展示原保存详情与位置／备份设置；fileMenu保留ID但只提供导出，JSON导入随自动快照／本机恢复副本移到更多。方案／历史只从方案栏管理，移除菜单旧绑定及重复重置按钮。workflow-tools统一三入口的定位、互斥和Esc，原保存／导出／恢复处理保持，无新增持久字段或加载脚本。

2026-10-30（历史入口统一）：文件菜单「方案与恢复」只保留命名历史的管理入口；历史列表及恢复／复制／改名／删除统一在 design-ui 管理窗口。history-sharing.restoreDesignHistory 直接沿原 snapshot／commit 恢复，移除对菜单隐藏按钮的依赖。自动快照和本机恢复副本归入独立「数据恢复」区，快照数量沿 renderHist 更新，无持久字段或保存链变化。

2026-10-30（方案切换）：顶部独立方案栏只列 `designs[].editable === true` 的设计方案，缺失标记的旧命名记录保留为历史。可选 `activeDesigns[planId]` 记录当前方案；原 `save()` 将当前 work 深复制到选中方案，沿原缓存／正式文件保存。切换先校验、保存当前方案并保留恢复点，清空当前撤销栈后恢复目标，原始结构仍受保护；首次创建／切换为原当前布置保留独立方案。项目导入保留 editable 标记并解除当前绑定，工作区恢复保留绑定并校验引用。无新增脚本或存储通道，见[方案契约](DESIGN-SWITCHING.md)。

2026-10-30（保存回执）：repository-storage对结果不确定的写入核对尝试内容／原基准，仅精确一致时确认已落盘，暂时故障有限退避重试，真实冲突继续阻止；后续编辑保留原错误。workspace-files按文件路径及完全相同原文复用校验结果、对外复制，不凭mtime／大小跳过校验，备份不重复恢复已校验原文。原保存链、格式及file分支保持，见[回执验收](../projects/1601/archives/validation/save-acknowledgement-20261030/README.md)。

2026-10-30（本地正式存档）：workspace-files统一本机目录配置、正式文件原子写入、先备份后替换、历史保留与损坏原文恢复；repository-server沿原同源API提供位置／历史／恢复接口。repository-storage仍消费内容修订并拒绝并行覆盖，UI沿原保存链增加位置设置、下载及整工作区恢复；显式恢复重设缓存清洁基准，防止旧缓存续写覆盖所选版本。本机数据外置至D盘，未选位置保留projects兼容；file://不访问文件接口，版本校验共用核心目录。无新加载脚本、项目字段或撤销通道，见[本地保存契约](REPOSITORY-SAVES.md)。

2026-10-30（建筑门角度）：floorplan-core集中建筑门逐扇hingeAngles范围（1–180°，旧缺失90°）；layout-geometry派生每扇角度、二维末端和扫掠，入口生产模型沿原门轴方向旋转。属性沿mutate写open.d，草稿复制／洞口重排与项目恢复保留字段；含字段采用项目／工作区v38及隔离恢复缓存，不新增加载脚本。见[对开门](DOUBLE-DOORS.md)。

2026-10-30（两级目录）：catalog.navigation在既有browseLibrary之上派生产品大类／细类，保留原条目引用、原目录与历史查找／价格优先级。app按导航组展示并映射回原ci/ii选品键，分类只存在于libUI；用途／搜索／尺寸仍沿原matches，不新增持久字段或加载脚本。见[目录验收](validation/catalog-navigation-20261030/README.md)。

2026-10-30（Scoop兼容）：洗衣机作者脚本在布尔切割后重建单材质槽并统一面索引，兼容Blender5.2的空槽行为；发布契约保持严格，仅增强错误诊断。运行资产／模型／持久字段未改写，Scoop正式导出与OptiX渲染证据见[验证](validation/scoop-tg10k60w-20261030/README.md)。

2026-10-30（逐扇铰链限位）：product-rules集中cabinetDoorLimits范围，cabinet-core按门段／门扇解析可选doorLimits；生产柜门当前姿态、运动板件最大角度与openingZones同源。柜体及厨房编辑器沿原草稿／mutate保存；包含逐扇限位的数据采用项目／工作区v37和独立恢复缓存，旧缺失不物化，已有脚本加载顺序保持。见[开启规则](CABINET-OPENING-3D.md)及[验收](validation/cabinet-leaf-limits-20261030/README.md)。

2026-10-29（柏林单人沙发）：产品核心armchairProfile选择两款独立离线资产，armchair-model共用构造和程序材质，第一款几何保持；柏林新增28件直扶手／厚垫／腰枕生产网格、目录与SVG。沿现有实体、尺寸编辑、mutate及保存恢复，无新持久字段／格式。经典脚本同时验证服务和file，见[柏林契约](ARMCHAIR-YESWOOD-BERLIN.md)。

2026-10-29（单人沙发椅）：armchair-model通过static-asset-model读取28件离线Blender网格，主场景／生产预览和数值实体同源；产品核心定义905mm高度与身份，目录及SVG新增独立类型。沿原mutate／尺寸编辑及bodyParts／directional，无新持久字段／版本；普通本地脚本随直接打开和服务路径加载。见[模型契约](ARMCHAIR-YESWOOD-TMALL-1013742104698.md)。

2026-10-29（家具库替换）：catalog-ui以临时会话将原家具库点击／键盘选品路由为候选，plan SVG使用可移除的预览层；design-core.replaceFurniture增加可选定位基准，局部背面中点随旋转固定。原commit中的家具归一化抽为normalizeFurnitureEdit供方案副本预演与正式提交共用，仍一次mutate及原撤销／自动保存。导出排除临时标记，无新持久字段／格式或加载脚本，见[专项验收](validation/furniture-replacement-20261029/README.md)。

2026-10-29（启动恢复）：serve 在监听成功后启动 server-recovery 独立工作线程，本机随机控制端口及实例令牌写入 `.local/server-runtime/<端口>.json`。重复启动探测超时后，仅向本目录／原端口绑定的控制路由申请恢复；线程两次探测主线程均超时才结束自身进程，由新启动器接管原端口。正常服务继续沿原指纹复用／优雅重启；不按磁盘 PID 或端口扫描结果杀进程，无新增项目字段或网页加载路径。旧版无恢复线程、全进程挂起及控制线程失效仍须人工关闭，取代下方启动协议中对新版主线程卡死的处理边界。

2026-10-29（TG正面精修）：v2为47具名网格／5随动件，按实机近照扩大并重做门框、控制区与内筒。发布器只对该款door-glass允许受限Alpha，保留生产／数值实体同源；圆形内件独立拟合，新门径／轴心有专用空间确认失效标记。原型号和v35保存格式保持，见[型号](WASHER-LITTLESWAN-TG10K60W.md)。

2026-10-29（双抽岩板边几）：side-table-core派生具名板件、短边抽屉及完整扫掠，side-table-model逐板拟合35个离线Blender网格；solidModel沿CabinetMotion／bodyParts／directional保留开放格。两个布尔开合字段使用v36项目／工作区／缓存，原mutate与撤销保持。见[尺寸与边界](SIDE-TABLE-TMALL-635382906309.md)。

2026-10-29（TG10K60W）：washer-motion-core按产品washerProfile选择独立Blender资产与尺寸，旧通用型保持；新型号复用门角、生产实体、完整扫掠及v35链路。洗衣柜按laundry能力，叠放按设备类别识别，防止两台不同型号洗衣机误配成洗烘。新增一个本地资产脚本，见[型号契约](WASHER-LITTLESWAN-TG10K60W.md)。

2026-10-29（Blender洗衣机圆门）：washer-motion-core保持圆环／投入口拟合并派生12个高度片完整扫掠，washer-model读取15个离线网格；appliance正式入口沿原连接层与外层离地，实体入口内部离地。cabinet-core共享开启判定可消费派生高度片，原竖向剖面保持。角度、缓存和空间确认同步，含洗衣机的方案使用v35。见[契约](WASHER-BLENDER-MOTION.md)。

2026-10-29（次卧挂衣柜）：显式wardrobe-hanging模板沿现有cabinet结构，product-rules集中方杆／顶距布局参数，cabinet-core.hangingLayout按层板派生杆和上下门段，cabinet-model生产构造与cabinet-motion实体同源。沿已有doorSections、mutate及完整cabinet缓存／确认，未新增持久字段、加载或格式版本；旧wardrobe保持。见[模板及当前1601](SECONDARY-WARDROBE.md)。

2026-10-29（通用窗饰）：product-rules.coveringLayout集中窗饰姿态及帘片，window-covering-model用于新增六类生产模型及五类升降帘的实体记录；原布帘保留构造并保存curtainOpen。二维、属性、实体缓存与空间确认消费同一能力，沿mutate／原保存通道。新语义项目／工作区v34及独立缓存，旧缺失不物化。新增经典脚本在场景前加载，资源保持本地，见[窗饰契约](WINDOW-COVERINGS.md)。

2026-10-29（Blender烟机上翻）：hood-motion-core拟合独立主机／装饰罩和刚性水平轴玻璃，hood-asset-model装配27个离线网格；fotile正式入口仅将JCD10TA转发资产，灶具保持。当前轮廓及生产实体接入共用空间链，完整扫掠复用柜体竖向剖面；定位同源，确认和v33仓库／缓存同步。见[契约](HOOD-BLENDER-MOTION.md)。

2026-10-29（Blender洗碗机折叠端态）：dishwasher-fold-core提供参考部件及嵌套水平轴，dishwasher-asset-model装配60个离线网格，原dishwasher-model正式build转发资产入口。产品能力注册生产实体，当前轮廓、测距及碰撞同源，原安装检查继续独立核对完整预留。含该款方案使用v32，缓存／仓库和确认标记同步。见[流程契约](DISHWASHER-BLENDER-FOLD.md)。

2026-10-29（Blender冰箱活动部件）：fridge-core与product-rules派生门轴／行程和完整扫掠，fridge-model装配具名离线网格，显示与数值实体共用生产构造；属性、二维轮廓、核对定位及3D缓存覆盖四个可选运动字段。含该款的方案使用v31，仓库和缓存读写同步支持。见[活动资产契约](FRIDGE-BLENDER-MOTION.md)。

2026-10-29（扩大口袋门）：pocketdoor_triple通过原pocketLayout／sliding-opening-model生成三轨单侧入袋，7件实体由原生产记录器读取；旧双侧9件构造保持。沿既有slidingStackSide、slidingOpen与mutate保存，无新字段或加载脚本；checkContext对口袋门族追加构造、姿态和收门侧以使空间确认准确失效。见[当前口袋门](POCKET-DOOR.md)。

2026-10-29：定制口袋门草模的总宽／墙袋／开口／板件由product-rules.pocketLayout派生，复用已有sliding-opening-model加载入口及开合控制；furniture-solids从该生产模型读取9件实体，SVG同源。可选slidingOpen复用既有能力、mutate、恢复和项目链路，无新脚本或格式版本。见[草模契约](POCKET-DOOR.md)。

2026-10-29：Y52Y09低书柜沿product-rules身份／高度、cabinet-core模板和原cabinet-model实现；圆润外观不超生产板件包络，数值实体仍由cabinet-motion记录。无新持久字段、加载脚本或版本，原命名方案和mutate保存链路保持。见[模型契约](BOOKCASE-YESWOOD-Y52Y09.md)。

2026-10-29（厨房单模块高柜）：product-rules集中高柜能力与初值，kitchen-core按模块高度派生生产门柜、台面断开、完整占地及垂直范围；三栏编辑器仍使用父草稿／一次mutate，主预览与展开沿生产模型。可选模块height及tall角色采用项目／工作区v30和独立缓存，旧缺失保持；无新脚本或加载顺序，见 [高柜契约](KITCHEN-DESIGN.md#单模块高柜2026-10-29)。

2026-10-28（桌面窗口生命周期）：desktop/main.cjs 在 closed 时清主窗口引用，重复启动及异步显示／加载检查窗口销毁状态；退出等待后端时保留单实例锁并合并重开请求，清理结束后原生 relaunch。沿原后端关闭与保存提示，无新持久字段或网页加载路径。见 [桌面验收](validation/desktop-lifecycle-20261028/README.md)。

2026-10-28（选中浮条固定）：property-panel的positionFab统一按底部canvas-rail实际屏幕矩形定位，固定居中并保留12px；共用快捷面板在其上方滚动展开。移除旧对象避让评分及顶部／右侧保留区，不再改变SVG视口或临时平移选中项。窄画布核对提示避开条带，原mutate、撤销与保存保持，无新持久字段或加载路径。取代下方2026-10-16浮动工具条的自动避让说明，见[改进记录](IMPROVEMENTS.md#2026-10-28选中浮动条固定在底部菜单上方)。


2026-10-28（分层柜顶封）：柜体核心统一顶部可用能力及mm板件描述，餐边按上柜／冰箱深度分段并补返板，玄关上下门范围分别派生。洗衣上柜复用父子草稿，增加当前子柜整体设置入口，父级提交仍一次mutate。特殊分层cap使用项目／工作区v29及新缓存，旧缺失保持，加载顺序不变。见 [专用构造](CABINET-DESIGN-STANDARD.md#12-分层柜与洗衣上柜的顶部构造2026-10-28)。

2026-10-28（柜箱内分格）：cabinet-core以相邻隔间连接派生实际柜箱，分配宽与箱体宽分开；生产构造器按箱生成壳体，箱内共享隔板，元数据映射全局隔间，SVG与实体复用。编辑器增加连接选择及箱数预告，原草稿／mutate／历史链路保持；可选boxJoints使用项目／工作区v28与新缓存，旧缺失保持。见 [分箱契约](CABINET-DESIGN-STANDARD.md#11-柜箱与箱内隔间分层2026-10-28)。

2026-10-28（顶封板）：产品核心集中范围与启用初值，cabinet-core区分完成高／柜箱高／实际门顶；生产构造器逐箱生成门后封板，内部净高、面板、开启和实体复用同源高度。编辑器仍经草稿及mutate保存；新字段采用项目／工作区v27与新缓存，旧缺失保持，脚本加载顺序不变。见 [顶部构造](CABINET-DESIGN-STANDARD.md#10-顶部封板与门顶退让2026-10-28)。

2026-10-28（独立柜箱）：产品核心cabinetConstruction集中能力；cabinet-core统一共享／独立的结构占宽、模块外宽与转换，生产cabinet-model复用单柜构造并映射全局部件身份。二维与数值实体读取同一布局；左右见光板是独立板件。原编辑草稿／mutate／自动保存保持，新语义使用项目／工作区v26及独立缓存，旧缺失结构保持；无新脚本或加载顺序。见 [柜箱契约](CABINET-DESIGN-STANDARD.md#9-已实现的独立柜箱与1601调整2026-10-28)。

2026-10-28（柜体三栏工作区）：cabinet-editor 共享工作区布局、常驻结构列表、模块预览及会话历史，普通／厨房编辑器仍各自拥有原草稿。柜体与厨房核心 editModules 返回不可变结果及索引映射，厨房父级组合关联映射；生产结构板通过具名 inspect 元数据连接原 sideboard 参数。双预览共用生产构造器并分别释放；无新持久字段、加载或保存通道。见 [工作区契约](CABINET-DESIGN.md#三栏工作区与模块管理2026-10-28取代上方界面布局说明)。

2026-10-28（2+0无柱转角）：slidingCorner接入allMoving并要求关闭端／向外收门及互为唯一伙伴；slidingLayout保持收门远端基点，生产构造器取消转角侧框并共用顶／地轨斜接、矩形门扇直边搭接。伙伴实际门厚参与拉手退让，二维选择可传上下文读取拼口；现有缓存与恢复链路复用，仅有效2+0转角确认追加语义标记。无新字段／脚本，见 [转角契约](TELESCOPIC-OPENINGS.md)。


2026-10-28（门扇厚度与玻璃）：产品核心telescopic.leafDepth/defaultDepth集中2+0固定40 mm及新建100 mm，slidingTracks统一轨距与几何下限；库／预览读取新建深度，旧显式深度保持。slidingGlass供家具SVG、建筑二维和共用生产模型统一超白玻璃；固定厚度确认增加规则标记。无新字段或加载，见 [联动门](TELESCOPIC-OPENINGS.md)。


2026-10-27（2+0定位修正）：产品核心slidingResizeFrame／resizeSliding统一完整轨道、固定收门端基点和编辑矩形；design数值尺寸、snapping拖动与画布手柄共用。planOutline返回生产轨道，选择／吸附读取真实非对称边界，移动释放避墙同步；无新持久字段或加载。见 [联动门](TELESCOPIC-OPENINGS.md)。


2026-10-27（2+0 同向联动门）：product-rules 的 allMoving 能力派生两活动扇、洞口旁延伸轨道和叠合位置；现有 sliding-opening-model／SVG 共用。可选 slidingStackSide／slidingOpen 沿字段能力、mutate、恢复和项目保存，数值实体缓存／确认读取实际姿态；主场景复用现有对象更新开合目标，无新脚本或存储通道。见 [联动门](TELESCOPIC-OPENINGS.md)。


2026-10-27（吊顶显示）：ceiling-model为铝扣板板面与缝底分配不同显示深度优先级，生产几何保持；createDisplay临时管理三维实体／25%透视／隐藏及顶面轮廓。主场景在图层、定位裁切和Blender快照前恢复原材质／可见性；偏好沿huxing-ui保存，不进项目／空间确认／撤销，无新加载脚本。见 [吊顶显示](CEILINGS.md#三维实体透视隐藏与铝扣板条纹2026-10-27)。

2026-10-27（灯带照明）：ceiling-model从生产lightLayout发光面派生长度加权柔光及局部反射近似，不改实体或持久字段；顶灯按钮沿原sync即时重建建筑。实时近似光源不进入Blender快照，灯光阴影随重建释放。见[灯带实时照明](CEILINGS.md#灯带实时照明2026-10-27)。

2026-10-27（厨房平板灯）：product-rules登记panelLight与ceilingPanel能力，bath-heater-model复用整板设备入口生成窄框／发光面及2×3采样的向下半球柔光／两处有阴影的局部向上反射近似，downlight-model.setLights统一控制。原整板开口、数值实体、缓存／确认和mutate保存链路保持，无新增加载或持久字段。见 [厨房平板灯](KITCHEN-PANEL-LIGHT.md)。
2026-10-27（SE2浴霸）：product-rules以ceilingPanel.profile区分SE2与既有通用占位，bath-heater-model复用加载入口及生产实体记录；目录、二维和属性共享产品能力。无新字段或脚本，整板开口／缓存／确认／mutate保存保持。见[模型契约](BATH-HEATER-AOPU-SE2.md)。


2026-10-27（吊顶统一与吸附状态）：独立区域为唯一编辑入口，ceiling-editor只编辑区域部件草稿；移除旧独立构件／平顶表单、固定立面裁切重算及ceiling-core自动升级分支，旧固定字段拒绝。低／宽预设和洗顶材质显式化，当前工作区补齐稳定部件身份且生产items不变。ceiling-design从具名参考和当前边实时派生吸附／贴合提示，不新增存储或保存通道。见[当前吊顶](CEILINGS.md#当前模型与吸附状态2026-10-27取代旧独立构件及升级流程)。

2026-10-27（全量回归）：精修渲染在同一合并事务内按实际保留对象统计材质绑定，不按可变化的导出路径计数；分别返回原有、匹配、删除对象数。同步匹配与材质保护规则不变。旧独立吊顶新建 UI 的 CLI 名称显式映射到当前部件／升级／照明流程，历史脚本保留；连续灯带和端板用已升级的独立灯槽验收。见 [本轮全量记录](../projects/1601/archives/validation/regression-history.md#2026-10-27-主线及方案回归)。

2026-10-27（可选 Windows 桌面壳）：`desktop/main.cjs` 用沙箱 Electron 窗口加载原本地 HTTP 页面，`backend.cjs` 启动／复用正式 serve、同源保存与 Blender 接口。自启服务通过进程 IPC 关闭，借用的原服务保留；网页加载顺序、持久格式、mutate 和直接 file:// 路径不变。`package-desktop.cjs` 仅复制运行时与原资源，本机包链接源码工作目录，便携包无个人数据且以程序目录保存。详见 [桌面版](DESKTOP.md)。

2026-10-27（恢复副本版本统一）：repository-core.workspaceVersions集中工作区版本目录；核心校验、文件解析与repository-server恢复接口共用，避免新格式能读写却不能备份，导致启动保存中止。恢复副本仍原样保留，仲裁、冲突保护和原保存通道不变。真实HTTP覆盖全部已支持版本的备份及后续写回。

2026-10-27（总体截面与灯槽启停）：section-editor默认总体组合，部件页仍只画当前截面；ceiling-core以sectionActive统一过滤停用灯槽实体，setChannelEnabled保留完整配方和稳定身份，其他板件继续使用完整配方定位。可选channelEnabled进入v25项目／工作区／缓存、复制与复用，沿原mutate及升级通道。移除重复节点按钮及普通区域中新建直线／L形入口，已有独立构件按需显示。见[总体与启停](CEILINGS.md#总体效果与灯槽启停2026-10-27)。

2026-10-27（吊顶部件统一编辑）：ceiling-core集中componentPreset／replaceAssemblyPart／removeAssemblyPart、稳定partIds／centerId及excludedPresets校验；upgradeWork由恢复与项目导入调用，拆分石膏光源并继承图层。section-editor按材质归属组织部件预设、单独轮廓与生产预览，组合视图显式选择；设计页仅保留整套构造复用。新字段和空区域使用v24项目／工作区／独立缓存，原mutate及旧缓存恢复保持，无新加载脚本。详见[部件与升级](CEILINGS.md#按部件编辑删除预设与旧设计升级2026-10-27)。

2026-10-26（可选灯槽与流程）：ceiling-core的plainSoffit生成无模板普通板形，plainSoffitValues仅对完整匹配轮廓派生尺寸，assemblyInfo/editAssembly共用。product-rules集中设计示例；ceiling-design按区域／形式／构造组织控件与可选方案，新区域默认无槽配方，section-editor按实际构造显示参数及生产预览。仍沿原regions/items、完整缓存／确认和一次mutate，无新字段、版本或加载脚本。见[可选灯槽](CEILINGS.md#吊顶形式与可选灯槽2026-10-26)。

2026-10-26（吊顶截面复用与点选）：ceiling-core.reuseAssembly深复制组合截面及连接，并以目标底标高换算独立中央板；ceiling-design在原草稿复用项目内区域和旧截面，不新增存储。ceiling-editor共用selectObject入口，主二维轮廓固定像素命中、主三维沿现有可见网格射线命中及层过滤；浮动栏「编辑吊顶」、双击进入对应区域或旧编辑器。load补绘已保存二维轮廓，沿原mutate／恢复，无新字段或版本。见 [吊顶复用](CEILINGS.md#复用已建截面与主画布编辑入口2026-10-26)。

2026-10-26（铝扣板排版）：ceiling-core统一排板局部／世界变换、固定起点和完整格匹配，旧0°／90°保持原索引，二维／生产三维／圆孔及浴霸开口共用。ceiling-design在原草稿提供数值、取点、拖动、居中／沿边和复制基准，仍一次mutate；新origin与扩展direction使用v22项目／工作区／缓存，旧数据不补写，项目平移同步起点。有浴霸时起点进入空间确认，保留纯饰面及非空间编辑契约，见 [排版](CEILINGS.md#铝扣板排版与固定起铺点2026-10-26)。

2026-10-26（吊顶设备开孔）：产品能力ceilingPanel定义通用浴霸整板规格／安装基准，ceiling-core共用完整板格匹配、占用、贴合及派生开口；生产网格移除板面与缝底，筒灯仍沿downlightHoles。新增bath-heater-model普通脚本及solidModel能力，主场景、数值实体与预览复用；设备方向／尺寸／标高进入建筑缓存，有浴霸时排板方向／收边进入确认。无新持久字段或版本，原mutate／拖动commit及恢复保持，见 [设备安装](CEILINGS.md#筒灯圆孔与风暖浴霸整板替换2026-10-26)。

2026-10-26（铝扣板吊顶）：ceiling-core复用独立区域及flat构件，aluminumLayout集中裁切300×600排板和周边收边；生产ceiling-model与设计二维共用，面板和缝底使用独立实体及稳定行列身份。可选aluminum参数和新样式使用v21项目／工作区／独立缓存，旧数据不补写，原mutate／恢复链路保持。空间核对保守使用原平板包络，外观参数不清除确认；完整吊顶仍进入三维缓存。见 [铝扣板](CEILINGS.md#300600-mm-铝扣板2026-10-26)。

2026-10-25（最新主线全量复验）：筒灯生产网格使用固定 furnishStablePart，与 v3 同步协议一致，安装资料缺失由产品能力统一进入待核对。开启碰撞仍逐板判断，结果按家具 ID 汇总名称，独立扫掠按位置区分，避免重复板件刷屏或同文案门扇合并；没有新增持久字段。所有预览生成器遵守 FURNISH_VERIFY_ROOT，遗留生产预览模板在模型前加载共享身份模块。验收工具在私有副本中复制当前方案，数值编辑等待浮动窗口忙碌状态结束；真实 Blender 记录阶段、延长大场景验收等待。见 [全量记录](../projects/1601/archives/validation/regression-history.md#2026-10-25-主线及方案快照)。

2026-10-25（平顶共面与仰视）：生产`ceiling-model`为flat单独分配有负polygonOffset的饰面材质，梁底共面时由平顶饰面赢得深度测试；不改顶点、板底板厚或模型身份。主场景OrbitControls最大极角从0.495π放宽至0.995π，允许观察目标下方，漫游控制与俯视预设保持。`ceiling-design`从有效方案画梁投影，复用beamVertical标注，ResizeObserver仅更新参考图示尺寸并随会话销毁。无新持久字段、加载脚本或空间规则。见 [共面与仰视](CEILINGS.md#平顶共面闪纹与环绕仰视2026-10-25)。

2026-10-25（联动门直边修正）：产品核心共用 `slidingTracks/slidingLayout` 与转角直边搭接端点；生产移动门扇全部改为矩形，二维由原渲染入口传入方案／家具上下文读取同一布局。可选 `slidingTrackOrder` 沿原字段能力、mutate、项目与缓存链路，空间确认使用 v2；顶轨连接及无转角柱保留，无新脚本或保存通道。见 [活动扇内外](TELESCOPIC-OPENINGS.md#活动扇内外与矩形直边搭接2026-10-25-后续修正)。

2026-10-25（全区域统一退让）：`ceiling-core.roomInsetBoundary`复用生产闭合拼角偏移，以参考房间轮廓生成绝对内退边界；UI先校验整个区域生成，再替换当前区域XY轮廓，名称／样式／标高／截面保持。默认输入集中于产品规则，未应用值属会话状态，不增项目字段；沿原mutate／缓存和撤销。统一后继续使用单边退让，重新统一明确覆盖局部边界。见 [统一退让](CEILINGS.md#整个区域统一退让2026-10-25)。

2026-10-25（吊顶边距输入）：`zone-geometry.boundaryEdgeMeasurements/setBoundaryEdgeDistance`以轮廓朝向、平行重叠边及有符号法向距离派生读数；明确参考房间边后复用整边平移。UI显示实时标注与毫米输入，先校验生成再采用；未应用输入保留并阻止保存。读数／参考选择只在会话中派生，无新持久字段或加载脚本。见 [退让尺寸](CEILINGS.md#边线距离与精确退让2026-10-25)。

2026-10-25（吊顶整边拖动）：`zone-geometry.moveBoundaryEdge`按原边法线平移连续共线节点，匹配平行且投影重叠的房间参考边；二维边命中区复用原pointer拖动／取消与草稿保存，不新增持久字段或脚本。点击、双击加点与拖动阈值分开，Esc恢复拖前轮廓。见 [整边契约](CEILINGS.md#顶点编辑与边界吸附2026-10-25)。

2026-10-25（吊顶边界操作）：二维画布提供常驻顶点选择／增删、沿边加点与后一边横竖调整；`zone-geometry`共用alignPoint、线段投影、边界吸附和直边关联顶点移动。户型编辑器原alignPoint转发同一实现；吊顶只写独立区域草稿，不调用功能区联动编辑。无新持久字段、版本或加载脚本，仍沿最后一次mutate保存。见 [吊顶边界](CEILINGS.md#顶点编辑与边界吸附2026-10-25)。

2026-10-25（双／三联动转角）：产品核心 `slidingCorner` 集中派生同高、唯一、垂直端部的拼接面；生产 `sliding-opening-model` 与数值实体记录器共用，主场景和实体缓存包括连接派生，邻居变化重建。双联动与三联动门登记生产实体能力，`bodyParts` 传递原方案／家具上下文，碰撞 broad phase 覆盖斜切外角。无新增脚本或持久字段，独立及建筑洞口接口保留。见 [联动移门](TELESCOPIC-OPENINGS.md#双三联动无立柱转角2026-10-25)。

2026-10-25（组合吊顶截面）：`ceiling-section-editor.js`普通脚本在截面编辑器后、设计工作区前加载；分部件草稿复用原会话及mutate。`ceiling-core`集中生成上发光型材、柔光板、翼边连接与样段，二维和生产三维共享，预览支持更新而不重建画布。新可选材质／柔光板及centerConnection使用v18项目与独立缓存，旧字段缺失保留原生成。详见 [截面契约](CEILINGS.md#分部件截面与中央板连接2026-10-25)。

2026-10-25（局部电箱检修）：柜体核心按后方电箱生成可选 pegboardHatch.panels，各块独立开合；生产固定板统一多孔 Shape，数值记录器逐孔取差，实体和开启检查保留中间固定板。沿原 cabinet／mutate／恢复及完整缓存，确认增加 pegboard-local-hatches-v2，无新加载脚本。见 [分块盖板](ENTRY-PEGBOARD-CABINET.md#分开的电箱使用局部检修盖板2026-10-25)。

2026-10-25（独立吊顶区域）：`ceiling-design.js` 在原截面编辑器后以普通脚本加载，提供独立矩形／多边形绘制、节点坐标与拖动、区域／样式／截面页签及自动预览；整个会话最后一次mutate保存。`ceilings.regions` 保存独立设计配置，构件用regionId关联；共享核心生成／校验配置与构件一致，旧roomId构件不迁移。闭合profile路径扩展closed+多段miter，生产模型、灯带、实际碰撞和预览共用偏移交点；凹形／斜边支持，窄处失效显式报错。新语义使用项目／工作区v17及独立缓存，保留旧键与升级前仓库恢复副本。详见 [吊顶契约](CEILINGS.md)。

2026-10-25：吊顶入口增加区域／样式／截面／生成工作区，`ceiling-core.sectionPreset/designRegion` 展开为原有 profile／flat；矩形闭合回型用四份半边L形共享中点端面。截面编辑器可将结果回传工作区草稿，最终仍一次mutate，预览复用生产模型。无新字段、版本或加载脚本；区域共用户型功能区，具体限制见 [吊顶设计](CEILINGS.md)。

2026-10-25：墙层planSolids提供离地设备缺口的二维投影，实际三维层与面积保持；分水器图例使用俯视示意。数字定位按成员复用房间边界、以完整扫掠包围盒排除远处障碍，房间凸片包含证明保留精确并集回退；高度边界16份LRU按实际输入失效。openDialog的可选floating供三类数字编辑器使用，拖动／窗口外操作与成功关闭沿原mutate链路，无新项目字段或加载路径，见[验收](HEATING-MANIFOLD.md#2d-显示距离应用性能与浮动编辑2026-10-25)。

2026-10-25：拖动的吸附读取和新位姿绘制分别使用独立只读 canvas scope，不跨家具写入复用；原始 DXF 字符串直接比较，仍参与值失效，避免每帧反复 JSON 转义。project-core 缓存户型拓扑后复制再应用覆盖；floor-finish-core 保留四份派生（含毛坯/完成面），返回副本。世界板件、实际高度截面及旋转边线按生产记录复用；净距用完整投影下界和射线背向判定排除无法改善当前精确结果的候选，保留工作台墙面优先搜索。柜体缓存键读取生产构造器实际使用的共侧板、侧开口、连接饰面和完整台面设备/孔环输入；热用实体使用有界 LRU。排序仍逐对检查当前重叠，仅缓存高度/包围盒，承托链由产品核心 floorHost 共用；标签只改实际变化的 DOM。无新项目字段或加载路径，见 [连续拖动验收](../projects/1601/archives/validation/drag-performance-20261025/README.md)。

2026-10-25：`src/core/part-identity.js` 在所有模型之前加载，共用同步生成作用域、具名条目、逻辑槽位及实例记录。生产构造点保留 v2 标签作为升级别名；v3 身份由调用范围与条目名称组成，不以运行时创建顺序或实例存储下标排序。厨房角板／收口、墙面裁剪条派生部件名称，不新增持久字段。独立预览与数值实体记录器同步接入，见 [生成器身份契约](BLENDER-SYNC.md#2026-10-25生成器内部身份-v3)。

2026-10-24：生产模型在固定构造点记录 furnishPartSource 与仅用于组内排序的创建标记，Blender 导出生成实例作用域内的 v2 部件身份；几何与节点路径不再作为已覆盖部件的身份。明确部件优先使用 furnishStablePart，重复生成族携带数量约束。传输 protocol 2 防止旧插件误接新版身份。无项目字段、保存或加载依赖变化，见 [同步契约](BLENDER-SYNC.md)。

2026-10-24：2D 成功模型校验按完整家具值复用；furniture-solids 的生产网格世界变换使用有界缓存。canvasEffectivePlan 覆盖家具、安装基准与填缝输入，平移/缩放同次绘制共用派生计划；吸附、绘制顺序和碰撞读取同一接口，设备临时位置仍独立派生。四向净距缓存覆盖完整 PLAN/work、临时墙窗、所选成员、可见家具开关及图纸旋转，单件与成员数组统一；平移/缩放不改变毫米结果。核心测距先按生产板件完整投影保守排除双轴均无交叠的候选，再走原高度裁剪与精确截面。无新持久字段或加载路径，详见 [1601 性能验收](../projects/1601/archives/validation/performance-2d-20261024/README.md)。

2026-10-24：墙层派生实体补充墙侧方向，measurementWallRelevant供四向测距读取真实高度与分水器毛坯零点；数值定位按候选位置重算饰层缺口及边界，允许厨房派生避让变化、保留名义配置保护。wallDatum只为测量元数据，沿原mutate与坐标保存；见[零点复核](HEATING-MANIFOLD.md#四向净距的毛坯墙零点复核2026-10-24)。

2026-10-24：`downlight-model.js` 提供DL269生产几何和向下SpotLight，`ceiling-core.downlightHoles/fitDownlight` 共用标准筒灯与平顶安装判定，生产平顶由此派生圆孔；安装只写原mountHeight并沿mutate，缓存补齐筒灯输入，Blender快照保留SpotLight。光源规格增加可选downlightWatts／downlightKelvin，产品核心共用六种光通量与近似灯色；安装不新增字段，无新格式版本。详见 [筒灯](DOWNLIGHT-PHILIPS-DL269.md)。

2026-10-24：分水器外包默认 800×180×600 mm；wallFinishOpening 能力在墙层核心派生矩形不贴砖区，生产瓷砖／粘结层、墙砖立面及空间边界共用。原墙不变；画布／建筑缓存覆盖设备及地面标高，放置与单件吸附按临时设备计划核对。无新持久字段或加载脚本，见 [墙砖避让](HEATING-MANIFOLD.md#毛坯墙基准与后铺瓷砖避让2026-10-24)。

2026-10-24 全量复验：自动检修盖板的入口扫描先检查分区数组／成员，损坏旧记录继续进入原恢复界面，不影响正常家具事务；安装资料待核对能力集中补入产品定义。专用浏览器验收归入 scripts/verify，预览遵守 FURNISH_VERIFY_ROOT，禁止覆盖真实预览。无新持久版本或保存通道。见 [完整记录](validation/full-regression-20261024/summary.json)。

2026-10-23：分水器默认总高 500 mm（用户确认）；产品能力 rearService 供厨房自动避让预留完整后部空间，派生 obstacleFit.depths[].rearService:true。cabinetLayout 共用减深及取消背板，生产板件、抽屉运动、测距与展开预览读取同一结果；原恢复／commit 重算，无新加载或保存通道。确认追加 manifold-rear-service-v1，详见 [后方安装](HEATING-MANIFOLD.md#厨房地柜后方安装2026-10-23)。

2026-10-23：分水器可选 manifoldLengths={upper,lower} 保存独立上下排主管长度，产品核心派生最大长度外包并校验 w 一致性；旧缺失读取原几何、首次编辑才物化。生产模型用相切圆弧网格及分段实体记录器共用转角；两项长度进入三维／实体缓存、空间确认与采购分组，确认语义加入 manifold-curved-elbows-v2。无新脚本或保存通道，见 [分水器](HEATING-MANIFOLD.md)。

2026-10-23：预览余量标注的就地输入通过 actions.hatchMargin 转发柜体核心 editPegboardHatchMargin；自动模式重适配，手动模式保持对边。柜体保存先提交未完成输入，沿原 read／refresh／mutate，无新字段或加载脚本。见 [点击余量编辑](ENTRY-PEGBOARD-CABINET.md#点击预览余量直接编辑2026-10-23)。

2026-10-23：`manifold-model.js` 提供分水器生产／独立预览及实体记录器共用构造器，产品核心集中路数范围、右排宽与左长编辑。可选 manifoldLoops 和既有 w／d／h／mountHeight 沿原恢复、项目与 mutate 链路；路数覆盖实体／三维缓存、空间确认及采购分组。普通脚本在主场景前加载，HTTP 和断网 file:// 专项通过，无新格式或保存通道。见 [分水器](HEATING-MANIFOLD.md)。

2026-10-23：柜体核心 pegboardHatchAlignment 派生电箱投影、关闭检修口及四边实测／设定余量；cabinet-preview 复用原相机、SVG 轮廓和尺寸开关。编辑器 input 更新生产草稿预览，保存仍为一次 mutate；无新字段、加载脚本或缓存输入。见 [预览对齐](ENTRY-PEGBOARD-CABINET.md#三维预览的电箱对齐标注2026-10-23)。

2026-10-23：检修盖板可选 padding={top,bottom,left,right}，产品核心集中方向／默认／范围，柜体核心统一严格读取。适配、自动同步和恢复共用已保存四边余量，旧缺失各 10 mm 且不补写。沿完整 cabinet 缓存／确认和原保存历史，无新加载脚本。见 [四边余量](ENTRY-PEGBOARD-CABINET.md#自动适配的四边独立余量2026-10-23)。

2026-10-23：检修盖板可选 mode=manual/auto，柜体核心集中模式校验、同步及失配核对。应用 commit 保存前、work-state 恢复后调用 normalizePegboardHatches，电箱和盖板为同一历史事务；失配保留有效几何并进入项目 pending 检查。旧缺失为手动，无 ID 绑定、额外保存或新加载脚本。见 [自动／手动](ENTRY-PEGBOARD-CABINET.md#检修盖板自动手动模式2026-10-23)。

2026-10-23：柜体核心新增洞洞板电箱投影适配和统一孔阵，规则集中在 pegboardAssembly；可选 columns[].pegboardHoles 沿原完整 cabinet 保存／缓存，空间确认忽略普通圆孔配置。固定板生产 Shape 含矩形检修孔，cabinet-motion 直接读取矩形孔派生四片板件；无新增加载脚本。见 [电箱适配与孔阵](ENTRY-PEGBOARD-CABINET.md#按后方电箱适配与可调孔阵2026-10-23)。

2026-10-23：玄关洞洞板局部检修盖板使用可选 `cabinet.columns[].pegboardHatch`，产品核心集中范围，柜体核心共用局部区域、校验及包含板厚的扫掠。生产柜体分割静板并记录穿孔运动盖板，沿现有 solidParts／开启／预览／主场景及完整 cabinet 缓存与存储链路；没有新加载脚本或顶层字段。见 [洞洞板检修盖板](ENTRY-PEGBOARD-CABINET.md#电箱前的局部检修盖板2026-10-23)。

2026-10-23：`electrical-box-core.js` 共用强／弱电箱的墙面定位、裁切输入及容纳检查，产品核心登记 wallRecess 能力并沿用现有尺寸／mountHeight 字段；`electrical-box-model.js` 提供生产模型和保留 UV 的墙面三角裁切。二维墙层按箱体投影剪裁，属性仍通过原 mutate 编辑。建筑缓存加入裁切输入，原家具缓存覆盖尺寸与安装；无新持久字段、项目版本或存储通道。见 [强弱电箱](ELECTRICAL-BOXES.md)。

2026-10-22：基础家具生产构造器抽到 `basic-furniture-model.js`；`model-solid-recorder.js` 为生产构造器提供同步数值适配，`furniture-solids.js` 共用读取 24 类实体，不新增持久结构或兼容分支。开门／折叠／随机种子进入缓存，空间确认标识升级 v2。Blender 导出补充部件角色身份，接收器先规划匹配再可回滚地应用，提交后清理旧对象。见 [实体覆盖](FURNITURE-SOLIDS.md)、[同步契约](BLENDER-SYNC.md) 和 [验收](validation/p1-solids-sync-20261022/summary.json)。

2026-10-21 全量回归：家具输入升级对原本结构损坏的记录保留完整原值，继续升级正常同伴，由既有修复界面处理；项目导入／保存仍严格校验，不补造损坏结构。Blender快照将非等比缩放与旋转产生的残余剪切烘焙到独立网格，输出可准确分解的镜像TRS；带剪切的实例自动展开，源模型不变。二维模式显式关闭透明三维层的鼠标命中。见 [本轮验收](../projects/1601/archives/validation/full-regression-blender-20261021/summary.json)。

2026-10-21：`blender-project.cjs`仅通过本机CLI登记精修工程；原任务API增加基础／精修来源及有限机位选项，提交复制工程快照。`blender-refined.py`从快照加载精修参数并调用同步合并，`apply_snapshot(...,capture_camera=True)`可保留本次GLB相机供自由视角渲染，默认同步行为不变。进度返回`renderInfo`，无新增项目字段。`skills/furnish-blender`记录可复用操作契约。详见 [精修工程绑定](BLENDER-RENDER.md#精修工程绑定)。

2026-10-21：`blender-render.js` 使用独立的临时画布侧栏替代通用模态对话框，保留原任务 API、关闭重开恢复和同步发布器，不增加项目字段；相机操作不会被弹窗遮罩阻断。`blender-1601-regions.py` 在独立精修工程副本中生成四个固定区域机位和图片，不接入项目恢复或通用渲染 worker。见 [固定区域样板](BLENDER-1601-LIVING.md#固定区域机位2026-10-21)。

2026-10-21：`blender-sync.js` 通过生产三维签名发布稳定后的完整快照；`blender-sync-server.cjs` 提供本机密钥、不可变版本与回执；独立 Blender 插件在主线程更新受管理网格，保留精修材质、机位和灯光。标识、隐藏状态和实例展开仅在导出边界处理，无新项目字段或保存通道。见 [持续同步契约](BLENDER-SYNC.md)。

2026-10-21：`render-1601-living.cjs` 通过隔离浏览器只读导出保存的真实 1601；`blender-1601-living.py` 在独立工程中实现客厅材质／光照／机位样板，记录源哈希、网格及姿态差异，不挂接主应用加载或持久化。见 [1601 客厅样板](BLENDER-1601-LIVING.md)。

2026-10-21：Blender worker 增加自动优先 GPU／仅 GPU／CPU 参数，旧客户端默认自动；设备后端及回退结果随任务原子进度文件进入 API 和 UI，不新增项目持久字段。支持商店版并通过本机 RTX 4070 Ti SUPER OptiX 实测，见 [GPU 渲染](BLENDER-RENDER.md#gpu-渲染2026-10-21)。

2026-10-21：三维新增 Blender GLB 导出与本地一键渲染。`blender-export.js` 快照生产网格、世界姿态、相机及基础灯光，离线使用 r160 官方导出器普通脚本工厂；`blender-render.js` 管理临时 UI，原三维门面仅增加快照接口。本地 `blender-server.cjs` 在仓库 API 前处理固定 worker 任务，支持商店执行别名和进度文件，不改项目数据或保存链路。见 [Blender 渲染契约](BLENDER-RENDER.md)。

2026-10-21：家具空隙和统一升级。product-rules 的 solidModel 能力将换鞋凳／樱桃木茶几接入 furniture-solids 数值记录器；直接执行生产构造器，共用 CabinetMotion.section / verticalSection、Geometry.bodyParts / volumeOverlap 和 Snapping.directional。弯板按窄条拆分，记录实际杆件与网格；圆角基础件保留边缘小范围保守盒。furniture-upgrade 统一将旧组合厨房转换为标准地柜＋吊柜＋背板，普通／嵌套柜体物化当前配置，取消散落的 legacyParts / KitchenModel.legacy 生产分支；恢复、导入和新建沿原保存链路。没有新字段／格式版本；原当前、命名方案及图层一并升级。详见 [统一升级](CABINET-DESIGN.md#统一家具升级与实际实体2026-10-21)、[验收记录](validation/furniture-solids-upgrade-20261021/summary.json)。

2026-10-21：水槽四向净距可保存 `counterLink.offset` 模块局部毫米偏移，产品核心集中能力与范围，厨房核心共用适配／恢复／生产孔环；设计核心数值定位和原 mutate 写入完整关联。旧缺失保持居中；既有 link／孔环缓存及核对输入覆盖偏移，无新加载脚本或保存通道。契约见 [关联偏移](SINK-ARROW.md#关联水槽的四向净距偏移2026-10-21)。

2026-10-20：洞洞板置物板、挂钩和灯带由 cabinet-core.pegboardParts 共用单项／旧总开关回退规则，生产构造器分别生成三组实体；原 pegboardPlacement 继续平移全部保留子节点。UI 七项控制沿原草稿／mutate 保存，未编辑旧数据不物化新项；无新脚本或加载／格式变化。见 [独立附件](ENTRY-PEGBOARD-CABINET.md#置物板挂钩灯带独立开关2026-10-20)。

2026-10-20：洞洞板独立离地能力由柜体核心 movablePegboard 共用判定（上柜／左右封板／下柜已移除，附件可保留）；原生产构造器平移全部保留子节点，预览与主场景／板件／外包继续共用 pegboardPlacement。无新保存通道或字段，确认升级为 pegboard-envelope-v3-accessory-height。见 [带附件离地](ENTRY-PEGBOARD-CABINET.md#洞洞板与保留附件共同调高2026-10-20)。

2026-10-20：纯洞洞板可选 cabinet.pegboardBottom 由产品核心定义范围，柜体核心 pegboardPlacement 派生相对原构造位置的平移；生产构造器平移板件子节点，避免主场景重新定位根组时丢失高度。板件记录、实际外包、碰撞和尺寸预览复用此结果，原 mutate／缓存／项目链路保留，无新增脚本或加载变化。见 [纯板离地](ENTRY-PEGBOARD-CABINET.md#纯洞洞板独立离地高度2026-10-20)。

2026-10-20：洞洞板部件删除后的整体尺寸统一由 cabinet-core.assemblyBounds() 从生产柜体毫米板件记录派生；产品核心 dimensions／planBodyOutline／vertical 共用，普通柜体预览、属性、平面占地及尺寸标注消费同一边界。原构造参数仅供重建，派生尺寸不反向物化或增加迁移；含删部件方案的确认增加 pegboard-envelope-v2。见 [实际尺寸](ENTRY-PEGBOARD-CABINET.md#剩余实体尺寸联动2026-10-20-复验)。

2026-10-20：柜体与厨房编辑器共用 `cabinetObjectHeader()` 生成临时两级部件查找和唯一对象标题；选中部件的常用字段与高级组设置分开。生产预览 `activateDoor` 转发真实门板点击到原核心开合，尺寸标签仍只选择，分边预览共用回调。宽屏／内容尺寸仅影响布局；无新字段、版本或加载／保存通道。见 [柜体简化](CABINET-DESIGN.md)。

2026-10-20：新增 `shoe-bench-model.js`，主场景与独立预览共用橡木软包换鞋凳生产构造器；目录 800 × 300 mm，产品核心默认高 450 mm。沿原普通脚本、尺寸／颜色／旋转镜像及保存链路，无新持久字段或版本。见 [换鞋凳模型](SHOE-BENCH.md)。

2026-10-20：新增 `cherry-coffee-table-model.js`，主场景与独立预览共用樱桃木白色岩板茶几生产构造器；产品规则定义落地默认高 450 mm、目录 1200 × 650 mm，属性复用原高度编辑。普通脚本在主应用前加载，沿原旋转／镜像、缓存和保存链路，无新字段或版本。HTTP 与离线 file 专项通过，见 [模型说明](CHERRY-COFFEE-TABLE.md)。

2026-10-20 飘窗复查：主画布与独立项目统一通过 `bay-window-core.applyWindows()` 应用窗覆盖及齐平高度；三个编辑界面的高度输入共用 `property-panel.linkWindowHeightInputs()`，保持原普通脚本加载顺序。尺寸预览／提交共用 `project-core.remapOpenings()` 保留窗扇形式与叠合侧，仅更新几何高度；内置编辑副本的高度写回整组建筑洞口，`floorplan-core.editOpening()` 同步关联窗面与台体。无新持久字段或项目版本，当前实际两处飘窗已按 HTTP／离线 file 及生产三维复验，源项目数据未改。见 [飘窗复查](BAY-WINDOWS.md#2026-10-20升级后复查与当前项目验收)。

2026-10-20：`bay-window-core.js` 在 project-core 前加载，共用飘窗部件、范围、高度同步及锁定；窗体／台面进入同一属性与快捷栏。用户已确认台面完成面与窗体下沿始终齐平，共用高度参数，不增加独立下沿或偏移设置；修改台面高保持窗高并同步窗顶高。内置与自定义窗统一 `bayId`，原平面几何与已有 open.w／rooms／draft.bay 存储保留。`floorplan-core.upgrade()` 集中移除旧 bayGroup、补关联及物化原默认类型；恢复／导出覆盖当前、命名、基线与修订。含建筑飘窗使用项目／工作区 v16 与独立缓存；仓库保存区分磁盘旧修订和归一化结果，升级前归档旧工作区。详见 [飘窗整体与升级](BAY-WINDOWS.md)。

2026-10-20：阳台洗衣柜目录合并为完整／基础两入口，沿用原 `laundry-area-left/laundry-left` 新建能力及设计器左右镜像；旧四名称只保留于隐藏规格查找，不重写项目。规格面板说明组合内容，两个水槽保持，未增加字段／加载／保存通道。见 [洗衣柜入口](LAUNDRY-CABINET.md)。

2026-10-20：家居库“当前方案”通过 `src/core/furniture-management-core.js` 共用中心点房间归属、检索和整批锁定／图层／采购修改；`src/ui/current-furniture.js` 管理临时房间筛选及独立勾选，接入原 `mutate()`、`renderAll()` 与选择高亮钩子。核心普通脚本加载在布局几何后，UI 加载在 catalog-ui 后；2D／3D 均可进入。复用现有 `locked/objectLayers/purchaseStatus`，无新增持久字段或版本。语义与验收见 [当前方案家具管理](IMPROVEMENTS.md#2026-10-20当前方案家具管理)。

2026-10-20：家居库通过 `catalog.browseLibrary()` 派生展示分类，原始 `library/findItem/typePrices` 保留规格及估价顺序；用途标签、多词及品牌型号搜索共用目录纯函数。主应用沿原索引添加／拖放与 mutate；`catalog-ui.js` 提供规格详情及原添加入口。`huxing-catalog-favorites` 仅为本机浏览器偏好，不加入项目／工作区或空间确认；搜索／分类／用途／尺寸状态不持久化。无新脚本、加载顺序或项目版本变化。具体范围与边界见 [家居库改进](IMPROVEMENTS.md#2026-10-20家居库分类用途筛选与本机收藏)。

2026-10-20 第三批收尾：`cabinet-core.withDoorSetting()` 共用可选门板外观／铰链字段覆盖及删除校验，两个设计器复用 `cabinetSettingControl()` 显示来源、固定相同值和恢复继承。只删除用户主动恢复的覆盖，保留历史默认及原草稿／mutate；无新字段、版本、加载或保存通道。见 [柜体设计](CABINET-DESIGN.md)。

2026-10-20 第二批：柜体／厨房设计用临时对象目标驱动同一草稿参数区，生产预览 `selectPart()` 与射线／标注点击统一选择柜体、隔间、层板、门板及抽屉；开合留在显式控件。厨房表单直接生成对象分组，删除 `arrange()` 与旧页面状态。旧设计在保存时经 `cabinet-core.upgradeDesign()` 统一物化／清理停用偏好，取消不升级；实际板件、安装语义与采购规格保留，无新持久字段／版本／加载顺序变化。见 [对象参数与升级](CABINET-DESIGN.md#对象参数与旧设计升级2026-10-20第二批)。

2026-10-20：茶台生产模型补充静态茶具与储物罐，h 仍为柜体高；`product-rules.types.tea_table_800.teaTable` 定义720 mm柜体／897 mm含陈设默认包络，`vertical()` 派生比例总高。无新持久字段，`tea-table-accessories-v1` 只对含本型号的空间确认升级语义。见 [茶台模型](TEA-TABLE-800.md)。

2026-10-20：柜体普通缩放与详细设计共用 `cabinet-core.scaleStructure()`，保持分区并按比例分配普通净宽；数值净宽与生产隔板操作共用 `adjustColumnWidth()`。重分隔间 `repartition()` 和保留隔间配门 `fitDoors()` 为独立草稿操作，旧自动偏好不再触发隐式重排。表单直接生成所属页面／结构分组，删除控件选择器推断分类。无新持久字段或加载变化，见 [柜体操作契约](CABINET-DESIGN.md#尺寸与显式设计操作2026-10-20)。

2026-10-20：新增 `tea-table-model.js` 供静态藤编移动茶台生产 3D 与独立预览共用，目录 800 × 400 mm、产品核心默认高 720 mm（含脚轮与挡边）；无新持久字段。2D、原尺寸编辑／保存恢复和缓存复用既有链路。见 [茶台模型](TEA-TABLE-800.md)。

2026-10-20：茶吧机上下柜门与内部结构沿生产构造器实现，`product-rules` 共用门轴、100° 估算角度、当前投影及完整开启范围；可选 `teaBarUpperOpen/teaBarLowerOpen` 进入原属性 / mutate、保存恢复、缓存和空间核对。内胆 / 杯架与水桶可由独立柜门露出，见 [茶吧机](TEA-BAR-MIJIA-PRO.md)。

2026-10-20：`tea-bar-model.js` 为米家立式茶吧机生产 3D 与独立预览共用构造器，产品核心默认高 1155 mm，目录 315 × 310 mm；2D 与属性高度同步，无新增持久字段。见 [茶吧机模型](TEA-BAR-MIJIA-PRO.md)。

2026-10-19：本地服务启动通过 `server-runtime.cjs` 对入口及递归静态相对 require 依赖生成内容指纹，覆盖延迟加载的后端校验。`serve.cjs` 提供同源实例信息与带实例令牌的重启接口；重复启动只复用相同真实目录及相同指纹的服务，代码变化时请求原进程排空连接并关闭，由新启动进程接管端口。磁盘设计、缓存及独立 UI 文件不进入后端指纹。旧版无控制接口的服务须先停止一次，不猜测或强杀端口进程。

2026-10-19：新增 `pet-feeder-model.js`，生产 3D、独立预览共用静态米家喂食器 2 构造器，目录与产品核心给出 220 × 324 × 370 mm（总深含食盆）。2D、属性高度及原保存/撤销链路同步，无新持久字段。见 [喂食器模型](PET-FEEDER-MIJIA-2.md)。

2026-10-19：`layers-core.js` 共用命名图层、隐式 0 层、稳定物体分配与层锁；`observation-layers.js` 提供管理表和生产 2D／3D 可见性适配。可选 work.objectLayers 沿原 mutate／历史／保存，含图层使用外层 v15 与独立缓存。层锁与单件锁叠加，归一化前后保护编辑；显隐不改空间输入、几何缓存或确认。数据、复制与成果输出契约见 [物体图层](OBJECT-LAYERS.md)。

2026-10-19：厨房普通模块的可选 doorRatios 保存门宽比例，柜体核心共用实际分扇跨度供生产板面、把手、铰轴和开启扫掠。逐扇 mm 输入及均分沿原草稿／mutate，保留结构内层复用；缺失均分、不补写旧数据。能力范围位于 product-rules，完整 kitchen/cabinet 进入原缓存与确认。见 [双门与门宽](KITCHEN-WALL-ADJUST.md#双门与逐扇门宽2026-10-19)。

2026-10-19：洗衣柜通过 kitchen-core.outerResizable/outerEdge/resizeOuter 接入已有四边拖拽；水槽端同步调整内置定制盆宽，设备端独立，普通厨房规则不变。ksink 可选 sinkStyle/sinkBowlHeight 由产品核心统一定义，生产台上盆共用 sink-model.buildVessel 与排水孔几何；2D、包络、缓存、空间确认、项目及原 mutate 同步。见 [按端缩放与台上盆](LAUNDRY-CABINET.md#按端缩放与台上盆2026-10-19)。

2026-10-19提交范围：本次main仅收录统一铺砖及其依赖，保留此前家电预留与实际户型文件改动在本地。准确暂存源码已通过218套回归、12个内置户型及HTTP／断网file://四项专项；此前219套记录为包含其它未提交修改的整工作区验收。见[提交验收](validation/tile-workspace-main-20261019/summary.json)。

2026-10-19收尾：重复墙地／美缝／引导／起点UI删除表单与提交逻辑，只转发统一铺砖；预设库应用也转回同一草稿。`tile-parameters-core.js`共用字段、能力与关联组，`tile-editor-core.editLinked`显式区分本地组独立与预设订阅同步；恢复不重套预设。`tile-interaction-core.js`供实际SVG／生产三维共用毫米坐标、单带补丁和屏幕吸附，手势取消回退完整草稿，三维射线和户型图直接选面。`wall-finish-core.editFields`逐段保留未修改层厚，核对读取每带布局。家具基准、预设及铺贴仍一次mutate，无新保存通道／持久字段／版本。当前契约见[铺砖工作区](TILE-WORKSPACE.md)。

2026-10-19：主墙地砖入口收拢到`tile-workspace.js`，统一稳定表面选择、部分字段草稿、实际平面／立面及隔离生产3D预览，一次mutate应用。`tile-editor-core.js`复用墙地、美缝核心，保留现有字段、分带与预设关联；无迁移或版本变化。`tile-layout-preview.js`复用生产构造器，草稿不替换全局state；对话框增加可选beforeClose守护。旧入口转入同一工作区，预设管理从内部进入。流程与边界见[铺砖工作区](TILE-WORKSPACE.md)。

2026-10-19：三维墙面编号与家电预留检查分别读取 `scene3d.wallNumbers/clearances`，沿原展示设置校验、恢复及保存，缺省为显示；无家具字段或项目版本变更。产品规则 `clearanceReview` 集中定义电器覆盖，三维共用原热水器与洗碗机检查，未知设备显示无数据，标注避让覆盖预留标签。视图开关不进入空间确认。见 [显示开关](IMPROVEMENTS.md#2026-10-19三维墙面编号与家电预留显示开关)。

2026-10-19：铺贴预设应用后在`tilePresets.version=2`的`bindings`记录稳定墙侧／地面、预设分项及勾选参数组。`tile-preset-core.save(work,preset,plan)`原子同步关联表面，UI一次mutate保存库与实际排版；解除／删除关联保留实体参数。无关联旧快照不推断迁移。含关联使用外层版本14与v14缓存；恢复不隐式套用，复制内置户型时重映射墙侧绑定。详情见[关联更新](TILE-PRESET-INTERACTION.md#关联更新与独立设计)。

2026-10-19：墙砖可选`bands`保存同墙上下分带，核心在`elevation()`派生各带布局、真实洞口裁切与分界缝，生产`wall-tiling-model.js`、立面和地面起点预览读取同一分带几何。`wall-tile-bands.js`共用数字表单用于单墙和预设，显式应用仍走mutate。可选行字段继承整墙，起铺／对缝独立；实际分带或分带预设使用外层版本13，不迁移旧数据。单墙整面3D手柄对分带转到数字编辑，避免错误覆盖多种规格。见[同墙上下分带](TILE-PRESET-INTERACTION.md#同一面墙上下分带)。

2026-10-19：`tile-preset-core.js`校验预设快照与多分项，在旧墙地完成面字段上原子应用；`tile-presets.js`提供正式保存、拖放／点选、墙面编号分配和生产核心排版草稿，保存沿原mutate。可选`tilePresets`或`tileGrout.walls`使用外层版本12，旧数据不自动添加或套用；单墙颜色进入生产材质，房间／统一颜色编辑清除对应单墙覆盖。瓷砖观察以临时视图标志隐藏家具和相关CSS2D标注／拾取，不覆盖已存家具可见性。见[预设范围与操作](TILE-PRESET-INTERACTION.md)。

2026-10-19：`tile-grout-core.js` 校验可选按房间的墙／地美缝颜色并派生默认跟色；`tile-grout-preview.js` 临时替换生产材质，`tile-grout.js` 复用浮动编辑器和原mutate保存。正式排版材质的Canvas／GPU缝色一致，旧地面示意纹理只改原缝像素；没有几何或标高迁移。自定义颜色使用外层版本11，旧项目继续缺省跟色；缓存与仓库兼容旧版本，纯颜色不改空间确认。见[美缝颜色设置](FLOOR-FINISHES.md#按房间设置美缝颜色2026-10-19)。

2026-10-18：`snapWall()` 的描墙／端点模式增加有限墙面候选，按生产实体端边和端帽求接触，固定另一端并复验真实边界；原整墙平移／墙角优先保留。避开门窗洞口，最短仍为 50 mm；UI 使用原屏幕半径、蓝圈和草稿历史，无新增持久字段。见 [墙端贴面](IMPROVEMENTS.md#2026-10-18新墙端点直接吸附实际墙面)。

2026-10-18：主三维短墙联动复验直接观察生产地面网格、墙体包围盒和区域标签，覆盖三维开启时保存改墙、撤销重做、刷新及项目往返。`project-core.quantities()` 对物理房间的 `rings` 逐环累计真实墙周长，避免孔洞兼容 `poly` 中往返桥线虚增墙面工程量；无新字段。见 [面积与主三维复验](IMPROVEMENTS.md#2026-10-18两段短墙的面积与主三维联动复验)。

2026-10-18：功能区 `poly/rings` 保留设计边界，`applyZones()` 与当前实际房间求交派生可用边界；只允许被当前墙实体遮住的部分，越过墙进入其他空间、区域重叠或无有效面积仍拒绝。`fitZonesToWalls()` 只校验／匹配父空间，不再永久裁切，反复改墙不会留下旧位置碎片。房间网格可输出孤立短墙的真实孔洞 `rings/polys`，2D／生产地面共用。沿原草稿历史／建筑 commit，无新字段或版本，见 [可逆墙区派生](IMPROVEMENTS.md#2026-10-18短墙反复编辑的区域边界与真实孔洞)。下方旧裁切验收保留为历史记录。

2026-10-18：户型核心共用 `minWallLength=50` 供描墙、属性与项目校验读取；`wallCorners/snapWall` 按实际 `wallRect`（含端帽和连接）派生墙角候选，并在试吸附后复验双方真实角点。编辑器在原草稿历史中支持整墙平移与端点伸缩，使用屏幕 12 px 半径和临时蓝圈；保存继续沿原建筑 commit／自动保存，无新持久字段。范围与验收见 [短墙与墙角吸附](IMPROVEMENTS.md#2026-10-1850-mm-短墙与实际墙角吸附)。

2026-10-18：抽屉实际外面板在生产构造器开孔前读取网格宽高，附带只读 `cabinetDrawerSize` 元数据，与柜门共享初始尺寸标注和完整清单。厨房模块／保留结构／洗衣柜附属柜复用原标识，碗碟篮仅计真实两块外面板；不新增持久字段或保存通道，见 [抽屉面板尺寸](CABINET-DESIGN.md#抽屉面板宽高2026-10-18)。

2026-10-18：共用柜体预览的整体尺寸页同时投影全部生产门板尺寸，门板页按当前分区聚焦；完整清单独立于分区筛选。厨房生产门板元数据区分洗衣柜附属柜，末端薄柜按所属边标识，保留结构附带内部分区。展开视图切换模块不再重显父预览清单。无新增持久数据或保存通道，见 [柜门尺寸](CABINET-DESIGN.md#进入设计即显示门板尺寸2026-10-18)。

2026-10-18：建筑洞口增加可选 `doorType:single/double`，主属性选择门型与向内／向外，描图新增门可选对开。`layout-geometry` 共用门扇、扇形与覆盖恢复，2D、生产3D、漫游和空间核对分别读取两扇半宽门；3D点击任一扇联动。沿原 `state.open`／mutate、自动保存及项目链路，门型进入已有建筑缓存与空间确认；旧缺失单门不补写。兼容、范围与验收见 [对开门](DOUBLE-DOORS.md)。

2026-10-18：管道包覆柜属性增加直接方向选择：三面选前／后／左／右敞开，两面选四组相邻保留面。可选 `pipeBoxOpenSide/pipeBoxCorner` 缺失读取原背面敞开／正面＋左面，不补写旧记录；尺寸和姿态不随方向变化。产品核心按实际保留面派生板件及净空边界，有效方向签名共用模型缓存、空间确认和采购分组，切换结构保留另一方向选择。兼容、截图及验证见 [管道包覆柜](PIPE-ENCLOSURE.md#直接选择方向2026-10-18)。

2026-10-18：管道包覆柜增加四面围合、三面 U 形和相邻垂直两面 L 形选择，上下始终敞开，方向复用旋转／镜像。可选 `pipeBoxShape` 新建为 three，旧缺失按原三面读取且不补写；结构能力、净空校验与实际板件共用产品核心，2D／3D、实体核对、采购分组、缓存与空间确认同步。复制、替换、撤销及项目往返沿原链路，边界与验证见 [管道包覆柜](PIPE-ENCLOSURE.md)。

2026-10-18：单墙3D独立起点由`wall-origin-3d.js`管理临时指针草稿，`wall-origin-preview.js`在生产墙砖表面更新UV并生成手柄／轮廓；局部U／绝对Z共用屏幕线段吸附，临时观察剖切独立清理。应用复用墙砖edit与mutate，仅选定墙解除followFloor，无新持久字段，见[单墙三维起点](WALL-TILING.md#单墙三维独立起点2026-10-18)。

2026-10-18：卫生间3D起铺点以`floor-origin-preview.js`暂存生产地面／关联墙砖的原UV，调用共用UV生成器原位更新；主场景射线只取本区域可见地面。圆环以区域内等价砖角表示远处基准；角点与实际完成面墙边以屏幕12px吸附，沿墙切向滑动，区域墙边缓存随建筑重建清空；拖动在父级捕获指针、按帧更新并冻结OrbitControls；取消手势恢复拖动前草稿。UI草稿不写state或历史，应用仍用`setLayoutBasis()`／mutate，关闭和重建清理；无新持久字段，见[动态起铺点](FLOOR-FINISHES.md#卫生间3d动态起铺点2026-10-18)。

2026-10-18：合并后的增强吊顶与墙地砖跟随统一使用外层版本9及独立v9缓存，`project-core.formatVersion()`供项目、仓库和自动保存共用；旧v7/v8均可读，首次无v9时选最新旧缓存，仓库仲裁前归档全部分歧候选。以下v7/v8说明保留为历史记录，当前契约见[合并兼容](REPOSITORY-SAVES.md#合并后的版本9兼容2026-10-18)。

2026-10-18：地面核心派生门洞两侧铺贴与真实高差，2D／3D／DXF／落点及核对共用；生产 surface／layers 分开纹理顶面与真实侧面，砖缝增强不改物理节距。墙砖核心 floorAlignment／alignFloor 用地砖坐标计算沿墙宽度及偏移，UI 单墙草稿或一次批量mutate保存 followFloor 关联，派生排版随地砖变化；含关联时使用外层v7。详见 [门洞与高差](FLOOR-FINISHES.md#门洞补铺可读砖缝与真实高差2026-10-18) 和 [墙地对缝](WALL-TILING.md#墙地对缝2026-10-18)。

2026-10-18：地面核心 `setLayers()` 共用全区域层厚批量写入与卫生间例外，UI 草稿预览后一次 mutate，沿原 floorFinishes 记录与版本。墙砖批量入口默认各自完成地面以上0，与原单墙默认一致；引导接受直接层厚及各自起铺线，不强制参考高差或共用绝对线。旧显式起铺设置保留，详见 [地面标高](FLOOR-FINISHES.md#批量设置地面标高2026-10-18) 与 [墙砖](WALL-TILING.md)。

2026-10-17：完整洗衣柜新增 `kitchen.laundry.assembly` 整体配置，通过 `laundryParts()` 派生吊柜、开放格与水槽供同一生产构造器和空间规则使用；家具列表仅整柜及复用的独立洗衣机，后者以产品能力字段 `laundryHostId` 对齐。统一设计器共享一个草稿和 mutate，实际旧五件模板经显式迁移收拢，普通恢复不自动转换。设备外侧支撑板进入净宽，落地水槽柜取消真实底板和底座。详见 [整体洗衣柜](LAUNDRY-CABINET.md#整体柜体支撑侧板与落地水槽柜2026-10-17-更新)。

2026-10-17：`scene-observation.js` 提供主场景临时观察取景和建筑剖切。定位家具按全部选中生产模型的真实世界包围盒（含柜门姿态）适配透视画面与浮条预留，第一次朝主选中家具正面观察；相机朝向驱动建筑材质克隆上的裁切平面，原材质与共享缓存不变，拾取／落点排除被裁切交点。恢复、取消选择、漫游与退出清理临时状态；漫游以全高墙派生，不覆盖已存低墙偏好。无持久字段、历史或保存通道变化，见 [观察取景](IMPROVEMENTS.md#2026-10-17整组家具三维取景与临时建筑剖切)。

2026-10-17：`kitchen-core.createLaundryArea()` 从产品能力生成五件已编组完整阳台洗衣区，目录组合标记仅在新增时使用，不进入持久数据；原 groupId／counterLink 保留复制与项目恢复。多选属性复用洗衣区左右和开门控制，`setLaundryDoors()` 委托原模块／柜体开合，所有应用沿 mutate。详见 [组合模板](LAUNDRY-CABINET.md#完整组合模板与柜门2026-10-17)。

2026-10-17：阳台洗衣机柜复用 counter 的 kitchen 模块、连续台面和设备空位，新增可选 kitchen.laundry；定制 ksink 的可选 sinkNotch 共用凹形孔环。产品核心定义示例和边界，厨房核心派生缺角与设备定位，生产柜体／盆体／2D 和缓存核对同步消费，编辑仍走 mutate。详见 [洗衣机柜](LAUNDRY-CABINET.md)。

2026-10-17：`navigation-input.js` 共用触摸板／鼠标 wheel 解释、SVG 视口平移与三维相机导航；原普通脚本顺序离线加载。操作设备作为独立本机偏好，不进入工作区或项目结构；视图事件不调用 mutate。主三维空格拖动切换原 OrbitControls 的左键平移，并避开家具编辑。识别策略和实机边界见 [触摸板操作](IMPROVEMENTS.md#2026-10-17win11-触摸板视图操作)。

2026-10-17：主3D场景保留原像素比、抗锯齿及阴影分辨率，改用显式阴影刷新。相机与标注只令画面失效；建筑／家具同步、三维拖动、门窗／窗帘动画、场景伸缩、日照及家具可见性改变通过 `invalidate(true)` 更新阴影。事件对象不会被误认成阴影刷新请求。详见 [3D阴影复用](IMPROVEMENTS.md#2026-10-17三维镜头操作与阴影复用)。

2026-10-17：`plan-renderer.js` 为只读画布层复用一份按实际建筑／完成面输入校验的户型派生，同次全图绘制共享该结果；自动尺寸分开缓存几何链和随缩放／朝向／主题变化的 SVG 排版。`canvas-interactions.js` 将家具／标注拖动事件合并到下一帧，松手先补齐最后位置，取消丢弃待执行事件；双指接管前先处理原单指位置。没有新持久字段或保存通道，详见 [性能改进与实测](IMPROVEMENTS.md#2026-10-17二维画布性能优化)。

2026-10-17：`finish-guide-core.js`只读派生厨卫／阳台地面、参考高差和已启用墙砖起铺状态，`finish-guide.js`将四步导航接到原浮动编辑器、墙砖列表及空间核对。没有新项目字段或独立保存／进度通道；应用仍由原编辑器mutate，导航草稿提示仅作用于引导内按钮。见[铺贴设定引导](FINISH-SETUP-GUIDE.md)。

2026-10-17：`ceiling-core.endOpening/endCaps`按真实槽底与挡边派生开放端局部封片，灯带共用端板内侧退让；生产构造器复用直段挤出，增加两端近景，统一实体核对读取板件。可选`profile.ends`使用外层版本8／独立v8缓存，保留旧记录及关闭后的配置。转角初值改R8，已有圆弧可显式收小；不强制迁移旧值。见[吊顶说明](CEILINGS.md)。

2026-10-17：灯带可由分段显式改为四分之一圆弧连续绕角，`ceiling-core.lightLayout()`派生统一环截面、平面占地、中心线及槽腔／承托检查；`ceiling-model`复用无内部端盖的环截面扫掠，主场景和转角近景共用。可选`light.corner:{mode,radius}`使用外层版本7／独立v7缓存，旧分段L形继续6；保存撤销沿原通道，未应用输入与取消范围不变。见[吊顶说明](CEILINGS.md)。

2026-10-16：`ceiling-core.js`提供可选吊顶截面、区域直边／两段凸90°L形路径、分段灯带和显式单面／两边平顶固定连接；`ceiling-model.js`复用真实凹形截面供主场景及独立2D编辑器的三维预览。UI草稿应用仍走mutate，实体核对与建筑缓存消费同一派生；直边沿用外层版本5／v5缓存，L形及转角字段用版本6／独立v6缓存，旧数据无吊顶时不补写。首版范围与未实现边界见[吊顶截面编辑](CEILINGS.md)。

2026-10-16：`wall-tiling-core.js` 独立保存可选 wallTiling，不改 wallFinishes 厚度；复用真实墙侧绑定和 faceSections 洞口标高。项目在完成面／地面之后派生区域墙砖立面，`wall-tiling-model.js` 绘制生产表面与统一 UV；`wall-tiling.js` 复用浮动编辑器及 mutate，提供厨卫／阳台列表、即时立面、SVG 和统一起铺高度。纯排版不触发家具归一化或清空间确认，建筑缓存覆盖排版；含新字段使用外层版本 4 与独立 v4 缓存，仍读旧文件与缓存。规则与验收见 [墙砖铺贴](WALL-TILING.md)。

2026-10-16：`wall-finish-core.js` 共用墙侧绑定、绝对 mm 厚度、门窗标高和完成面派生；`effectivePlan()` 保留毛坯墙房间，`spatial()` 供吸附、净距与空间核对读取。二维与 `wall-finish-model.js` 三维生产构造器读取同一实体。仅饰面提交跳过家具／厨房联动，含饰面的恢复保留柜体配置；当前／命名方案及工作区按使用情况写外层版本 2，新版兼容版本 1。接口、输入范围、数据映射及验证见 [墙面完成面](WALL-FINISHES.md)。

2026-10-16：`property-panel.js` 的原选中浮条提供宽深快捷编辑和四向净距入口，柜体调用原详细设计器，尺寸／定位仍走原核心及 mutate 历史保存。临时面板和浮条按 SVG 刷新后的屏幕矩形联合避让；窄屏或没有可用空位时，原 DOM 移入顶部／右侧保留区，SVG 采用剩余视口，原 ResizeObserver 与屏幕转换继续处理视图。保留区变化后只做必要的临时平移以显示选中项，不写项目位置或缩放值；`plan-renderer` 仅调度下一帧定位。侧栏和快捷面板共用测量数值及参照名，无新持久字段、规则白名单或加载资源。行为与屏幕避让边界见 [改进记录](IMPROVEMENTS.md#2026-10-16家具浮动工具条快捷尺寸与四向定位)。

2026-10-16：验收实现集中至 `scripts/verify/`，70 个浏览器函数内容保持，8 个 Node 实现仅修正相对导入路径。根目录保留统一入口和原独立 Node 命令的委托入口；维护分工见 [脚本入口](../scripts/README.md)。规则回归同时解析全部独立验收实现的本地 require，避免目录迁移留下失效依赖。预览生成器暂保留原位置，应用加载与设计格式不变。

2026-10-16：浏览器验收通过 `scripts/verify-browser.cjs` 统一调度，`scripts/lib/browser-verification.cjs` 提供可迁移路径、文件 URL、服务地址及 Playwright 启动配置。验收在含特殊字符的独立副本生成预览，使用随机端口的只读静态服务与临时浏览器存储；固定图纸和合成输入维护在 tests/fixtures/browser，工作流前置显式排序。应用加载和真实设计文件不变，详见 [浏览器验收](BROWSER-VERIFICATION.md)。

2026-10-16：`output/` 统一作为不入 Git 的本地生成目录；参考图、技能及精选证据分别维护在 `docs/references`、`skills/furnish-modeling`、`docs/validation`。`generate-previews.cjs` 从源码重建预览；缺失生成器的旧餐边柜／热水器视图由 `templates/previews` 与当前入口离线引擎装配，热水器复用当前家具生产代码。独立临时副本回归确保生成器不依赖本机已有 output，维护资料链接单独校验。应用加载与设计保存格式保持。见 [资料与生成物](OUTPUT-ARTIFACTS.md)。

2026-10-16：`repository-core.js` 共用工作区校验与稳定序列化，`repository-storage.js` 协调缓存基准和延迟文件写入，`repository-workspace.js` 统一接管启动恢复。原 `save()` 和 mutate／撤销链路追加文件保存；本地服务提供固定路径、同源、版本比较和临时文件替换接口。`projects/workspace.furnish.json` 保存全部工作槽与共享库，`.local/furnish-recovery` 保存不入 Git 的迁移／冲突副本；文件优先于无基准旧缓存，IndexedDB 不再按时间异步覆盖文件。直接打开文件沿用缓存，无 Git 自动操作。见 [仓库保存](REPOSITORY-SAVES.md)。

2026-10-16：折叠餐桌三规格共用产品能力 `folding-table` 与可选枚举 `foldingTablePose`，产品核心派生板形、当前占地及固定桌架的形态编辑。`folding-table-model.js` 提供主场景／预览共用生产构造器，普通脚本保持离线加载；尺寸缩放在子组内，兼容根组缓存位姿更新。形态进入3D签名与空间确认，UI沿mutate与原保存历史。资料推算、兼容和边界见 [折叠餐桌](TABLE-FOLDING-YESWOOD.md)。

2026-10-16：水槽／燃气灶的测量区域由 `kitchen-core.measurementSurface()` 派生为本模块与真实台面的交集；`snapping.directional()` 和 `surfaceOpening()` 共用紧邻实体墙优先、开放方向模块边界规则。产品规则集中定义 5 mm 几何贴邻容差，UI 显式提供墙窗分界及未拆除墙；数字定位固定模块参照。无新持久字段或加载资源，见 [测量规则](MEASUREMENTS.md#水槽燃气灶的模块边界与紧邻墙优先2026-10-16)。

2026-10-16：`dishwasher-model.js` 提供米家台面洗碗机生产构造器，主场景和独立预览共用；普通脚本加载及现有离线 import map 保持原方式。产品规则集中定义底部离地／机身高度／折叠状态与展开深度，UI 经 mutate 编辑；2D 显示展开门板，生产缓存和核对上下文包含 `dishwasherDoorOpen`；实体仍取闭合机身，`project-core.dishwasherChecks()` 独立派生完全开门保守包络及图片安装预留，属性／吊柜草稿／全案共用，空间标记为 `dishwasher-installation-v1`，上下文新增窗的投影和标高。兼容、资料及验收见 [台面洗碗机](DISHWASHER-MIJIA-COUNTERTOP.md)。

2026-10-16：箭牌水槽启用已有 `measureSurfaceBoundary` 能力，与燃气灶共用 `snapping.directional()` 的台面出口边量距和 `surfaceOpening()` 的生产孔型／孔边距；原 hobOpening 保留兼容别名。画布、属性、数字定位和导出继续消费原链路，橙色孔边距标签在显示轴下与绿色外沿净距错开。没有新持久字段或加载资源，已确认生产模型保持。见 [水槽台面交互](SINK-ARROW.md#与台面交互对齐燃气灶2026-10-16)。

2026-10-16：燃气灶可选 `hobCutout.w/d` 由产品能力定义历史默认公式、绝对 mm 范围和替换清理，厨房 `cutout()` 统一消费；二维虚线／孔边距与关联台面三维孔洞同步，宿主签名已有派生孔环，核对上下文新增完整参数。UI 经原 mutate 编辑和恢复默认，无新保存通道或加载资源。替换前尺寸校验与最终替换共用产品字段保留判定。见 [手动开孔](FOTILE-APPLIANCES.md#手动开孔尺寸2026-10-16)。

2026-10-16：`cabinet-core` 统一处理可选 `doorLayout` 逐扇相邻配对，厨房模块派生为同名生产列设置；导入校验和尺寸截补共用规则，预览／运动板件／开启区消费同一方向，不新增保存通道。生产门板附带非持久 `cabinetDoorSize` 元数据，预览投影标签及完整清单读取实际宽高，L／U 子预览共用。详见 [自定义配对与尺寸](CABINET-DESIGN.md#自定义门板配对与逐扇尺寸2026-10-16)。

2026-10-16：`cabinet-core.hoodBayFit()` 按实际横板开关、顶板、中部层板和罩体深度与背板的相交计算高度限制，主机齐平提示附带毫米高差；不改用户设备位置或尺寸。核对标记为 `hood-bay-v5-actual-ceiling`，完整结构继续进入原上下文。见 [嵌合高度](KITCHEN-WALL-ADJUST.md#嵌合高度与真实板件2026-10-16)。

2026-10-15：烟机嵌合柜可选 `cabinet.hoodBayCeiling:false` 取消中部横板，缺失按产品能力 `kitchenwall.hoodBay.ceilingDefault:true` 保留旧板件。生产底板覆盖内隔板下沿，修复两侧板厚范围的缺角。每侧间隙由 `setHoodSideGap()` 读取实际装饰罩宽并转换成原中部净宽，UI 草稿共用 `readHoodBayFields()`，不新增间隙持久字段；完整 cabinet/structure 已进入缓存与恢复，核对标记为 `hood-bay-v4-cavity-details`。见 [空腔细节](KITCHEN-WALL-ADJUST.md#烟机空腔横板缺角与两侧间隙2026-10-15)。

2026-10-15：保留结构烟机柜的 `frontLeafCount()` 不再按旧 `autoFrontWidth` 重分门扇，生产门板与开启区共用两侧原门型。`layout-geometry.bodyParts()` 从产品 `hoodInstallation()` 分别派生低位主机和高位装饰罩；四向量距对通过 `hoodBayFit()` 的烟机／宿主不互作阻挡，失配仍参与。空间核对标记为 `hood-bay-v3-module-fronts`。见 [模块烟机柜修复](KITCHEN-WALL-ADJUST.md#模块烟机柜门板与安装修复2026-10-15)。

2026-10-15：四向净距在 `snapping.directional()` 中按参考家具逐成员调用共享 `layout-geometry.verticalOverlap()`；高度明确分离或仅竖向接触的成员不参与该参考的轮廓扫描，高度未知保守保留，墙窗仍按平面计算。画布、属性与精确定位共用结果；没有新增持久字段、缓存或加载资源。见 [吊柜与四向净距](MEASUREMENTS.md#吊柜与四向净距2026-10-15)。

2026-10-15：`kitchenwall` 可选 kitchen 复用分排及边界编辑，吊柜使用零台面／零新踢脚及独立安装高度。`fromWall()` 仅在草稿中保存旧模块尺寸基准和原结构；内部编辑返回外层草稿，最终一次 mutate。`openDialog` 的可选关闭回调用于返回草稿，不新增保存或历史通道；实体、管线、开启、房间模型与展开读取实际模块和离地。详见 [吊柜调节](KITCHEN-WALL-ADJUST.md)。

2026-10-15：`kitchen-core.drawerBoundaryTargets()` 提供同排相邻抽屉的可行分界高度，预览按 `counter.drawerTiers.snapPixels` 投影吸附并画临时辅助线；仍由原相邻层编辑和编辑器草稿／mutate 保存，无新持久字段。见 [相邻抽屉吸附](KITCHEN-DESIGN.md#相邻抽屉层间吸附2026-10-15)。

2026-10-15：厨房抽屉层间拖动通过 `kitchen-core.resizeDrawerBoundary()` 只补差相邻两层；共享预览投影真实面板并映射展开行的原模块索引，临时拖动快照与数字草稿由厨房编辑器管理，最终沿用原 mutate 保存，无新增字段。详见 [抽屉层间编辑](KITCHEN-DESIGN.md#抽屉层间拖动与高度数字入口2026-10-15)。

2026-10-15：燃气灶的 `measureSurfaceBoundary` 派生能力由产品规则提供；`snapping.directional()` 复用厨房 `onSurface()` 完整承托判定，在包含灶具的台面实体区间量到出口边。画布和属性共用结果，保存仍只写原测量端点，无新字段或加载资源。详见 [灶具四向实体边距](MEASUREMENTS.md#燃气灶到台面实体边界2026-10-15)。

2026-10-15：箭牌水槽由 `src/render/sink-model.js` 生产构造，安装能力在产品规则，实际孔型／完整台面承托判定在厨房核心。`deviceOpenings()`／`slabGeometry()` 为模块及旧组合台面提供同一毫米孔洞几何，合并重叠开孔后再三角化；`deviceSignature()` 覆盖宿主相对关系，`normalizeSinks()` 沿用 commit／restore 派生安装高度。普通脚本新增本地构造器，独立预览复用生产模型和原离线 import map，HTTP／断网 file:// 已验证。详见 [水槽](SINK-ARROW.md)。

2026-10-15：`snapping.js` 提供有限占地边界测量吸附和按当前图纸视角计算的四向最近净距；普通家具按旋转矩形，厨房读取生产台面轮廓。四向共用分段扫描，画布不再叠加原仅墙面的辅助线；可选择单条测量删除，四向预览支持单方向／一次保存全部有效方向，均经原 `mutate()` 保存现有固定端点，无新增持久字段或加载资源。详见 [2D 测量](MEASUREMENTS.md)。

四向数字可点击输入目标净距；`design-core.placeSelectionAtDirectionalGap()` 共用 `expandGroups()`，固定外部参考，按显示轴让全部成员平移相同位移，验证整组精确净距、各成员生产部件扫掠、房间和外部墙窗／家具，并预演原生产联动链路。`snapping.directional()` 接受单件或数组，计算成员实际外侧轮廓并排除组内参考；组内空隙不当实体。UI 在一次 `mutate()` 内更新所有成员 `cx/cy`，保存线保持固定端点；单件兼容接口仍委托同一核心，共享 SAT 原碰撞默认容差不变。任一锁定成员禁用整个定位，关联方须全部选中；复杂配置联动限制见 [精确定位](MEASUREMENTS.md#点击数字精确定位)。

2026-10-14：`src/core/drawing-core.js` 共用可选图纸设置校验、显示坐标变换、投影尺寸与方向；`src/ui/drawing-tools.js` 通过现有 mutate 和导出适配器装配朝向、指北针及尺寸设置。详见 [图纸朝向](DRAWING-ORIENTATION.md)。`project-core.js` 的空间检查采用保守包围框提前排除和扫描线候选筛选，review 只缓存最后一份完整规则输入／名称／异常和接受记录，返回独立副本；价格、采购和图纸显示不清除空间确认。3D 家具签名排除未用于生产几何的价格与采购字段，真北单独更新示意光照。

2026-10-14：`src/ui/workflow-tools.js` 在现有 UI 扩展后装配画布旁工具、保存入口、价格依据／材料规格、空间侧栏、临时风格预览和净距对话框；共用现有 `ui`、`mutate()`、项目规则与属性面板，没有新工作状态或保存通道。`src/core/wall-distance-core.js` 提供毫米净距与原子联动，`src/core/placement-suggestions.js` 只返回通过占地／开启及全案间隙检查的候选，不移动锁定、编组、厨房或关联设备。`src/io/dxf-export.js` 生成布局交接 DXF。材料规格及价格依据仍属于 `project-core.js`；详见 [材料采购](MATERIAL-PURCHASING.md)、[墙间净距](WALL-DISTANCE.md)、[DXF 导出](DXF-EXPORT.md)。

临时风格预览仅向生产 3D 家具构造器提供配色副本，源工作方案、2D 和预算保持原值；应用家具配色或完整风格分别经 `mutate()`。方案内容改变时预览失效，预览期间不提供交付截图，防止临时外观混入真实成果。新增脚本保持原有普通脚本加载，无 async 或网络依赖。

厨房模块规则在 `src/core/kitchen-core.js`，生产构造器在 `src/render/kitchen-model.js`，属性表单在 `src/ui/kitchen-editor.js`。产品能力由 `product-rules.js` 管理；厨房核心加载在产品规则之前，构造器只在调用时读取柜体生产模型。旧组合、新厨房、设备关联及独立吊柜的契约见 [厨房设计](KITCHEN-DESIGN.md)。

边界预留由 `snapping.kitchenGaps()`／`setKitchenGap()` 提供临时参考与精确尺寸提案，UI 经原 mutate 应用，不走整体位移。避让同时派生 `obstacleFit.corners`，名义 `cornerBlocks()` 与生产 `cornerLayout()` 分离；板件、底座、空腔及展开共用实际转角，`adjacentOpenings()` 只切真实相邻重叠范围。见 [预留与转角](KITCHEN-DESIGN.md#边界预留输入与转角减浅齐平2026-10-15)。

厨房的外框和独立边长拉伸共用 `snapping.js` 内部 `kitchenEdgeSnap()`：整条活动边段与有限墙窗／家具边界对齐，支持端点附近接触，排除自身及关联设备，分别服从贴墙与对齐开关。吸附候选须通过原尺寸／设备约束，旋转参考线采用临时两点线段；不新增持久字段。范围及验收见 [厨房吸附](KITCHEN-DESIGN.md#外框与独立边长的家具吸附2026-10-15)。

2026-10-15：模块厨房增加 U 形三边及两个空腔转角，产品规则 `counter.kitchenShapes` 定义模块／末端边，厨房核心共用派生轮廓、设备、开启与避让；2D 与生产模型消费同一几何。三边展开沿用生产预览及原索引，不保存临时行；L/U 显式转换保留同侧转角与原模块世界基准。数据和边界见 [U 形厨房](KITCHEN-DESIGN.md#u-形三边连续台面2026-10-15)。

U 形画布增加三边独立手柄，并保留原外包宽／深／角点手柄：`kitchen-core.runHandles()` 提供生产局部坐标，`resizeRun()` 只改目标末端模块，`snapping.resizeKitchenRun()` 做旋转／镜像投影、相对网格及有限墙面吸附。独立边 UI 沿用原指针快照／commit，固定首转角，不做整组推离；连接边变化仅平移回折边。独立边长能力为 `counter.kitchenShapes.U.independentResize`。U 形四条外框边共用 `outerEdge()`／`resizeOuter()` 与 `snapping.resizeKitchenOuter()`，整边抓取，固定对侧和内侧；背边只改对应一排柜深，开口边只改长边末端柜宽。可选 `kitchen.runDepths` 缺失时沿用原 depth，生产模型、矩形盲角展开、设备及空间检查共用每排深度，详见 [四边与柜深](KITCHEN-DESIGN.md#u-形外框四边与独立柜深2026-10-15)。旧 `resize()` 仍供整体尺寸兼容调用。见 [三边手柄](KITCHEN-DESIGN.md#u-形三边独立拉伸手柄2026-10-15)。

Furnish 使用浏览器原生脚本，无需构建。直接打开 `index.html` 的兼容性是拆分代码时的约束；三维场景协调与 Three.js 的 data-URL import map 继续保留在入口中。

## 生产模型与预览入口（分两批，2026-10-16）

`src/render/model-primitives.js` 以普通脚本／Node 共用的 `FurnishModelPrimitives.create(THREE, RoundedBoxGeometry, mat)` 提供原有几何与装饰工具，输入输出仍为 m，底面基准保持。主页面注入原有带缓存和环境反射的材质函数，不另建材质缓存。

`src/render/appliance-model.js` 的 `FurnishApplianceModel.create(THREE, RoundedBoxGeometry, {primitives, products, design})` 返回 `supported(f)` 和 `build(f, {furniture})`。支持原冰箱、纯平四门冰箱、扁桶热水器及洗烘设备，输入家具仍为 mm。构造器只生成产品局部几何，不应用 `cx/cy`、旋转、镜像或写入家具。冰箱在地面；热水器按原规则在内部几何中计入底部离地，不能再叠加一次 mountHeight。洗烘机身保留原根组高度缩放，通过显式传入的家具列表共用设计核心派生连接层，连接层高度补偿同一缩放；外层离地仍由主页面或预览放置。主页面 `buildFurniture()` 继续负责 OBJ 优先、世界放置、镜像、fid、后处理和缓存。

`src/render/sliding-opening-model.js` 的 `FurnishSlidingOpeningModel.create(THREE, {primitives, products})` 返回家具 `build(f)` 与建筑洞口 `buildOpening(w,d,h,count,color,options)`。家具输入 mm，原建筑接口仍用 m；返回原移动门扇／轨道和共享动画元数据。家具窗台仍在内部子组计入，整体姿态由调用者应用。主页面保留 `buildSlidingDoor()` 薄适配函数，原开合、拾取和漫游阻挡继续使用相同对象。

冰箱、热水器、洗烘和三联动四类预览直接加载生产模块；现有全部 19 个预览生成时只从入口读取离线 import map，不再按家具源码标记截取模型。其他已有专用模型维持原接口，剩余通用家具分派仍在入口中。原导入映射、普通脚本加载顺序和 `file://` 离线策略保持，无构建步骤。验收记录见 [首批](../projects/1601/archives/validation/model-entry-batch1-20261016.json)与[第二批](../projects/1601/archives/validation/model-entry-batch2-20261016.json)。

## 数据与规则

- `src/core/product-rules.js`：产品默认高度、安装基准、持久字段能力/校验、旧数据迁移及替换清理。浏览器 `FurnishProducts` / Node `require()` 共用，无 DOM、网络和 Three.js；目录、设计、项目、属性、新建及相关 3D 使用同一接口。加载在柜体核心后、花洒模型与设计核心前，保持普通脚本及离线兼容。详见 [产品规则与兼容验收](PRODUCT-RULES.md)。

- `src/data/plans.js`：内置户型。
- `src/data/catalog.js`：材料、家具分类与按类型估算的参考价格。自定义家具仍来自浏览器存储。
- `src/data/i18n.js`：英文名称、简繁转换与按语言选择文案。当前语言及 DOM 更新由主应用管理。
- `src/data/style-presets.js`：风格预设。
- `src/core/style-core.js`：应用家具配色与房间材料，复用 `design-core.js` 的房间用途规则。调用者负责撤销、保存、渲染和提示。
- `src/core/layout-geometry.js`：面积、周长、旋转外包框、点在多边形内判断、分离轴碰撞与整组范围。`collisions(furniture)` 显式接收家具数组；保留 5 mm 容差和椅子／桌子等例外。
- `src/core/work-state.js`：`create({makeId, colorFor, materials})` 提供工作方案的 `fresh(plan)`、`restore(work, plan)` 和 `restoreFurniture(list)`。复用设计与结构规则，保留有效位置和项目附加字段；恢复按原行为更新传入的工作对象，自定义结构先重建并核对户型编号。
- 同一工作规则实例的 `prepareShared(work, plan, lockedOriginal)` 先复制校验、恢复字段、保护已确认结构，再核对目标户型；准备失败不改应用状态。
- `src/core/snapping.js`：移动吸附与测量点吸附显式接收网格、缩放、墙窗范围、家具及排除集合，返回坐标和参考线，不修改 UI。复用旋转外包框，保留像素容差、最近候选和并列候选的先后规则。
- `src/render/furniture-svg.js`：`render(type, width, depth, color, palette)` 生成单件家具图例，`shade(color, factor)` 处理颜色。图例使用调用时的调色板，不读取当前主题。

2D 家具由 `design-core.planFurnitureOrder()` 派生稳定层叠顺序，分离高度按底到顶绘制；桌椅整体高度交叠或未知时共用 `layout-geometry.tuckedSeatUnder()` 将椅面置于桌面下。`drawing-core.furnitureLabels()` 避让桌面覆盖区，`syncFurnOrder()` 同步拖动中的 DOM 与标签；不改变保存的家具顺序。整件层叠及圆桌标签保守避让的边界见 [改进记录](IMPROVEMENTS.md#2026-10-15餐椅推进餐桌下的平面遮挡)。

拖椅时 `syncTuckedSeatPreview()` 根据当前指针操作给交叠的静止桌面添加临时属性，CSS 设 25% 不透明度；`endDrag()` 在结束／取消时清除，重新绘制按实时操作派生。圆桌／书桌共用桌椅类型接口；不写项目字段，成果导出移除属性。见 [透视预览与边界](IMPROVEMENTS.md#2026-10-15圆桌书桌遮挡与拖椅透视预览)。

这些模块不读取 DOM 或当前应用状态。浏览器通过 `FurnishPlans`、`FurnishCatalogData`、`FurnishI18n`、`FurnishStylePresets`、`FurnishStyles` 获取数据与接口；Node 通过 `require()` 直接读取同一份实现。`FurnishCatalog` 保留给现有家具库 UI 接口，避免与静态数据混用。风格和户型测试无需按源码文本位置截取代码。

## 浏览器适配与主应用

- `src/ui/budget-panel.js`：概览、家具清单、报价面板与 CSV 导出；计算仍交给 `project-core.js`。
- `src/ui/property-panel.js`：属性面板分派、浮动工具条、房间／单件／多选家具／内置门窗属性及标注编辑。调用时读取当前状态，继续通过 `mutate()` 进入统一撤销与自动保存；墙体、自定义窗和飘窗仍交给项目 UI 的扩展接口。
- `src/ui/canvas-interactions.js`：视图变换、吸附适配、鼠标／触屏指针、滚轮及画布菜单。文件加载只声明函数和操作状态；主应用在状态及 DOM 就绪后调用一次 `initializeCanvasInteractions()` 绑定事件。拖动取消恢复拖动前状态及工作槽，不写保存或撤销记录。
- `src/ui/history-sharing.js`：命名方案列表、恢复点节流／界面和分享载入协调。主应用调用一次 `initializeHistorySharing()`，读取缓存并绑定浏览器行为；分享准备完成后才保留恢复点、登记户型、应用和刷新。
- `src/ui/furniture-actions.js`：选择、剪贴板、旋转、对齐、尺寸恢复及定位操作；复用现有规则、历史与渲染。
- `src/io/image-export.js`：浏览器下载与 PNG 导出。
- `src/io/workspace-cache.js`：`load({read, firstPlan, restore, key})` 读取 v2 缓存，缺失／不可读时尝试把 v1 工作迁移至第一套户型；异常时返回空工作区。存储访问由调用者注入，模块本身不读取浏览器 API。
- `src/io/autosave.js`：自动保存协调器，注入缓存写入、历史缓存清理、项目写入及状态通知。缓存失败清理历史并重试，再由 IndexedDB 兜底；两处均失败才提示备份。每次保存的序号及工作对象／版本检查阻止旧回调覆盖新提示，`invalidate()` 取消清空操作前的回调。
- `src/io/recovery-storage.js`：恢复点缓存读取、有效 IndexedDB 记录合并和持久化结果协调；每次写入使用独立序号，防止同一数组上的旧请求覆盖新结果，清空前可使回调失效。
- `src/io/share-codec.js`：保留 `r` 原文和 `z` deflate-raw 格式。压缩格式不可用时生成原文链接；异步载入协调器只应用最新请求，校验失败不应用，完成后允许重新载入同一链接。
- `src/render/plan-renderer.js`：材质图案、房间、家具、墙体、门窗、尺寸、测量、标注、选择框及整幅画布刷新。图层继续使用实时状态与原有排序、缓存和 UI 扩展钩子。
- `src/app.js`：当前户型、状态、历史、操作表与事件委托、键盘及应用初始化。

浏览器适配与画布图层文件是普通脚本，与 `app.js` 共用全局词法作用域。其顶层只声明函数、常量或局部操作状态，不读取尚未初始化的 `state`、`ui`、`PLAN` 或 DOM；调用时读取最新状态，避免撤销、切换户型或载入项目后继续引用旧对象。

自动保存协调器以 UMD 提供 `FurnishAutosave.create()`，自身不访问 DOM 或浏览器存储。`app.js` 负责工作槽和版本更新，注入访问 `localStorage` 的函数，避免在初始化时触发受限存储访问；`project-storage.js` 负责 IndexedDB 事务排队及同步序列化快照。清空本机数据时先使工作和恢复点的保存回调失效，清空失败则重新保存两者并恢复提示。历史快照由历史／分享适配模块协调。

工作方案与缓存模块分别提供 `FurnishWork`、`FurnishWorkspaceCache`，Node 使用 `require()`。主应用注入实际编号生成器、颜色及材料，将接口绑定为原有 `freshWork`、`fixWork`、`sanitizeFurn`，供 UI 扩展继续复用；缓存加载保持 v2 优先，IndexedDB 的异步恢复仍由项目 UI 协调。恢复不是完整项目校验，导入流程仍先使用 `project-core.js` 校验再应用。

入口加载顺序为：原有数据与 core/io → 户型、语言、家具和风格预设 → 风格规则与浏览器适配 → 布局几何、家具图例、画布图层 → `app.js` → 创建 DOM 按钮及挂接行为的 UI 扩展 → 三维模块。不要给这些脚本添加 `async`，也不要将提前加载的适配文件改成独立 ESM 后继续依赖全局词法变量。

## 样式与成果导出

`styles/app.css` 提供主样式；随后加载 `styles/floorplan-editor.css` 和 `styles/project-workspace.css`，保留原有覆盖顺序。编辑器和工作台不再动态插入样式。

成果 HTML 的内嵌样式继续由导出代码生成，使用户下载的成果能够独立打开；它不依赖上述应用样式文件。

## 验证

### 空间规则与确认契约（2026-10-12）

画布与全案实体重叠共用 `FurnishGeometry.verticalOverlap(a,b)`。已知垂直范围不相交（含面接触）免除，未知高度保守保留。画布预先计算高度范围，避免逐对重复计算。柜门/抽屉开启区域现携带实际高度区间，上翻门另有竖向扫掠截面；共用 `FurnishCabinet.openingIntersects()`。详见 [三维开启检查](CABINET-OPENING-3D.md)。

`checkFingerprint()` 现生成 `{version:3, issue, context}`。上下文包括平面、垂直、镜像、柜体配置、房间计数状态、实际物理房间边界、项目/房间净高及完整梁数组（含已录入梁底／梁顶）；`review()` 每次只序列化一次共享上下文。旧六项数组和 v2 缺少本轮语义，保留但要求重新核对。采购/价格/颜色不进入上下文。新增检查输入或改变检查语义时同步维护契约及回归。

扩展经验见 [DEVELOPMENT-GUIDE.md](DEVELOPMENT-GUIDE.md)。

检查范围遵循 [AGENTS.md 的验证与交付约定](../AGENTS.md#验证与交付)，默认采用增量检查：根据实际改动，检查改动模块及相关依赖、调用方和受影响的数据链路，运行对应语法检查与回归测试。普通脚本共享作用域、入口资源路径及内置户型仅在受影响时纳入检查；不默认遍历无关的历史生成预览。纯文档修改检查内容与差异即可。

浏览器与视觉验收按受影响流程选择，界面变化按适用范围验证保存、撤销重做、刷新及窄屏。主题、户型画布、应用风格、语言切换、家具复制及尺寸编辑、预算 CSV、PNG、编辑器、项目工作台与 3D 是按影响选择的验收范围，不是每次修改的必跑清单。修改加载机制（包括拆分三维加载方式）时，实际验证 `file://` 和本地服务，不能以服务成功代替直接打开验收。

涉及加载机制、共享核心规则、持久数据恢复等跨模块改动时，按实际影响扩大检查范围；仅在用户明确要求或影响无法合理限定时运行 `node scripts/check.cjs` 全量检查，并说明原因。该命令检查源码语法、普通脚本共享作用域声明、入口资源路径、历史生成预览、全部回归与内置户型。交付说明实际检查范围、已通过项、未执行项及失败原因，不把增量通过表述为全量通过。

## 本次整理收尾与后续边界

目录归类、规则抽取、画布与属性界面、自动保存、工作迁移、历史／分享协调的主要整理已完成。规则模块可直接测试，普通脚本共享声明和加载顺序由检查脚本验证；实际浏览器流程覆盖了分享、恢复、撤销重做、下载、全部户型及三维切换。

主入口仍包含命令、家具库、户型选择及部分事件装配，浏览器适配仍共用全局词法状态；这是保留现有原生脚本和离线加载方式的现状。本次结构整理在此收尾，不按入口体积或文件数量继续拆分。后续按具体功能或缺陷调整模块；三维代码拆分另行评估，先补齐真实离线文件打开及实机触屏验收。

## 多选功能区合并（2026-10-11）

`FurnishDraft.mergeRegions(input, ids, definition)` 接受至少两个唯一区域 ID。区域须位于同一物理房间，通过具有正长度的共用边形成连通图；链状和 T 形均允许，点接触和不连通拒绝。函数克隆输入，精确分解所选区域的并集、恢复外轮廓及 rings 孔洞，并以覆盖差及面积校验保证原子性。跨旧直线分界时，将受影响物理空间中的未选区域物化保留，`settingSource` 帮助保留改名、用途和材料设置。

合并对话框勾选多个区域，独立选择名称、用途和材料来源，也可直接编辑输出字段。每次变化在草稿副本上调用同一合并计算；SVG 使用 `fill-rule="evenodd"` 显示孔洞。确认后只记录一次编辑器 checkpoint，取消不写入应用状态。

明确选择的材料存为区域定义的 `mat` + `materialExplicit: true`，build 将标记传播到区域模型。`remapRooms` 对仍存在的区域首先保留当前设置（包括后续属性面板修改）；对新区域采用明确材料，其次精确重叠来源，最后物理父房间材料。拆分明确材料区域也继承该标记。draft 和 rooms 均使用现有项目序列化，兼容不带标记的旧文件。

房梁高度使用户型核心 `beamVertical()` / `editBeam()`，单位、校验与旧数据兼容契约见 [BEAM-HEIGHTS.md](BEAM-HEIGHTS.md)。界面确认仍经 `mutate()`；3D 缓存包含梁数组。

2026-10-13：梁实体碰撞由 `spaceCheck()` 产生独立 `beam` 结果（家具 `id` + `beamId`）。与开启障碍共用刚性家具预计算包络与梁高度，已知范围使用 `verticalOverlap()`；未知高度为 pending。属性、柜体草稿、全案共享检查，全案定位同时标出梁与家具。详见 [梁实体检查](BEAM-HEIGHTS.md)。
2026-10-14：`drawing-core.js` 的 `netSpans()` 按点到首个实际房间多边形边界求截面，支持 rings 孔洞与斜边，拒绝边界点。`src/ui/room-measure.js` 只存临时选点与 SVG 预览，保存时经 `mutate()` 添加两条现有测量线，无新增持久字段。功能区按所在 physicalRooms 测量；测量文字的可读角度与屏幕旋转共用 `textAngle()`。
2026-10-14：`src/core/purchasing-core.js` 提供本地订单校验、商品／材料快照、到货和实付汇总；`src/ui/purchasing-tools.js` 通过 `mutate()` 编辑可选 `work.purchaseOrders`。项目导入和工作恢复共用校验，采购不参与空间确认或三维缓存。字段、分金额规则及历史关联边界见 [材料采购](MATERIAL-PURCHASING.md)。
2026-10-14：`src/io/image-export.js` 的 `preparePlanSVG()` 是 PNG、成果 SVG 和打印共用的清理／定字号／内容范围路径。PNG 使用当前可见图层，成果使用浅色完整图层；去除所有 `[data-edit-overlay]` 及临时定位图层。`drawing-core.rasterSize()` 限制栅格单边和总像素，不限制矢量 SVG。
2026-10-14：`drawing-core.furnitureLabels()` 在显示坐标下计算最多两行家具名称、字号、冲突筛选及内部位置；毫米模型坐标不变。`plan-renderer` 缓存派生结果，`refreshFurnitureLabels()` 只更新文字并在相同排版下跳过 DOM 更新，选择／缩放和 `preparePlanSVG()` 共用接口。完整名称留在根 title、属性和成果表格。

2026-10-15：模块地柜抽屉可选 `drawerStyle: dish-basket`。产品能力定义三层下限，厨房核心共用样式、层高及内外抽开合联动，生产柜体列派生两块外面板与三层篮架；外部分界和相邻吸附排除隐藏内抽分界。保存仍走编辑器草稿／mutate，完整 kitchen 进入原缓存与核对签名。见 [碗碟篮](KITCHEN-DESIGN.md#碗碟篮两块外面板与三层内部抽篮2026-10-15)。

2026-10-16：`floor-finish-core.js` 统一功能区地面层厚、目标／参考标高及原图直铺网格；`effectivePlan()` 在墙面完成面后派生地面，`floor-finish-model.js` 提供生产层厚实体与同基准 UV。属性通过原 mutate 编辑，空间核对只读取标高与区域几何，纯排版不清确认。新文件外层版本 3，含地面设置后使用独立 v3 缓存，旧项目无设置时保持。见 [地面数据契约](FLOOR-FINISHES.md)。

2026-10-16：区域地砖编辑复用 property-panel 的 mountFabEditor 与浮条停靠布局；floor-finishes 在属性栏／浮动栏使用同一表单及原 mutate，区域列表直接调用 floor-finish-core.setEnabled。可选 enabled:false 关闭但保留参数，派生时排除关闭区域及失效参考；无新保存通道。见 [浮动地面编辑](FLOOR-FINISHES.md#浮动编辑与区域列表2026-10-16)。

2026-10-16：起铺点通过 floor-finish-core.snapOrigin 比较区域完成面角点，UI 用真实屏幕矩阵换算 12 px 阈值。临时 gFloorOrigin 标记带 data-edit-overlay，随 applyView 重绘、取消或关闭清理，不进入状态或成果导出；点击仅改表单，应用仍走 mutate。

2026-10-16：区域列表可打开全屋统一起铺点浮动表单，与单区域共用 bindOriginPicker。floor-finish-core.setLayoutBasis 只批量写现有 layout.origin／可选 angle，保持其它设置及开关；旧区域预设以 enabled:false 保存，不建立全局字段或隐式关联。一次 mutate 完成批量应用，仍可逐区独立修改。见 [统一起铺点](FLOOR-FINISHES.md#全区域统一起铺点)。

2026-10-18：墙地自动对缝使用 wallTiling.surfaces[].followFloor 可选布尔字段，由 wall-tiling-core 派生有效布局，不改写地面编辑的状态与历史。墙砖派生缓存包含完整 floorFinishes 输入；2D立面／SVG／3D共用 elevation。新语义项目／工作区外层v7与huxing-design-v7缓存，旧记录缺字段保持手动，具体契约见 WALL-TILING.md。

2026-10-18：可选work.furnitureDatum由产品核心floorBase统一派生完成地面基准；新建为finished-floor、旧缺失保留survey。生产家具根组加一次偏移，世界实体／开启／梁吊顶／安装预留及切孔同步，原高度字段不累计。版本10与独立v10缓存保留旧项目／缓存读取。墙面枚举共用区域内编号，三维编号点击原单墙编辑，批量墙层厚复用wallFinishes；详情见FLOOR-FINISHES.md与WALL-TILING.md。

2026-10-20：产品规则 `planBodyOutline/planOutline` 为显式登记的美的空调提供基体截面与含突出部的凸投影；布局核心统一旋转镜像，选择／距离／吸附／实体与梁检查／占地共用轮廓，其它类型矩形回退。曲线采样点不作为角点磁吸。无新增持久字段或加载变化，含该型号的核对使用 `product-plan-shapes-v1`；详见 [模型边界](AIRCON-MIDEA-ULTRA.md#2026-10-20-旋转边界与净距修正)。

2026-10-20：`cabinet-motion.js` 扩展已有生产构造器记录器到静板与当前运动板，`solidParts/section/verticalSection` 供 `layout-geometry.bodyParts()`、四向测距与柜内定位共用。普通柜和厨房模块的设备空腔按实际板件判断，浮动净距补上下距离及负值穿板。原运动切孔 API、加载顺序和项目字段不变；确认增加 `cabinet-inner-solids-v1` 并读取普通柜有效默认结构，纯配色不清确认。厨房自动避让保留整体占位，梁命中按家具／梁去重；兼容与精度边界见 [柜内实际板件净距](CABINET-DESIGN.md#柜内设备与实际板件净距2026-10-20)。

2026-10-20：产品核心集中旧柜结构参数，cabinet-core.legacyParts() 派生实际柜体；生产构造器与 cabinet-motion 共用，旧 counter／vanity 记录不物化新字段。见 [旧柜体升级](LEGACY-CABINET-UPGRADE.md)。

2026-10-20：柜体核心 moduleLayout/moduleWidths/adjustModuleWidth 将旧 columns[].width 净空存储映射到模块外宽，普通柜设计器与生产预览共用；共用隔板按中心线分配，厨房父模块继续原外宽。无新字段、加载顺序或保存通道；具体参数及兼容性见 [模块外宽](CABINET-DESIGN.md#模块外宽统一入口2026-10-20)。

2026-10-25（截面直接变换）：共用ceiling-core提供整体变换、顶点／边线和角度吸附；section-editor在原草稿同步型材、灯带和柔光板，复用生产三维更新。右键菜单由ceiling-editor共用，区域和轮廓沿原几何校验增删节点。可选模板rotation需要v19，0缺失保持v18；不新增状态或撤销通道。详见 [截面交互](CEILINGS.md#截面直接变换与鼠标节点编辑2026-10-25)。

2026-10-25（独立截面实时编辑）：ceiling-editor在原会话上自动校验输入、实时更新拖点和生产预览；节点／尺寸注记以像素适配，组合放大图共用注记并响应resize。ceiling-core提供sectionMeasurements及mirrorSection，镜像保留参数模板、同步光源与柔光板；新可选镜像及关闭中央板时未激活的翼边参照使用v20，旧v18／v19不补字段。沿原mutate／缓存／撤销链路，无新加载脚本。见 [实时截面](CEILINGS.md#独立截面自动更新标注与镜像2026-10-25)。

2026-10-26（组合图精调与卡槽）：ceiling-section-editor在原草稿中保存会话级viewBox、共用wheel／pan解释，按源／目标阶段选择顶点或投影点后调用transformSection精确定位；修改参数保留2D视图并复用生产3D。ceiling-core在显式mountDetail模板中生成H形及下挡边，产品规则集中示意尺寸；v23仅用于新字段，旧简化轮廓不迁移。详见 [接缝与卡槽](CEILINGS.md#组合剖面缩放精确贴合与安装卡槽2026-10-26)。


## 2026-10-29：Blender 静态家电资产试点

SE2 浴霸的 Blender 源工程导出 GLB，经独立后台导入校验后发布为普通脚本资产；static-asset-model 同时供真实 Three 和数值实体记录器读取。主入口在 bath-heater-model 前加载资产和构造器，原产品规则、二维、变换、保存及撤销通道保持，无新持久字段。原29个部件身份及尺寸编辑行为保留，file:// 与 HTTP 均已实测。受限发布能力及版本维护见 [资产试点](BLENDER-ASSET-PILOT.md)。


## 2026-10-29：Blender 成品书柜资产

Y52Y09源工程／GLB由受限y52y09发布配置校验为12块具名板件，bookcase-asset-model在生产柜体构造完成后按元数据替换板件网格；板件位置、尺寸和保守实体仍沿原柜体核心及solidParts，原六格、结构编辑和v3部件身份保持。主入口和对应预览在cabinet-model前加载资产与适配器，无新持久字段／项目版本；HTTP及断网file已验证。见 [书柜模型与资产验收](BOOKCASE-YESWOOD-Y52Y09.md)。

## 2026-10-29：家具种类、身份与共通动作

product-rules 集中派生 kind，保留 type 为模型／数据兼容 ID；name 作为可编辑显示名称，brand/model 仍沿原资料字段。共享 laundry → washer profile 定义空位对齐与门角，具体型号仅覆盖自身资料；kitchen UI 与核心同读 supportsAction。furniture-upgrade 在既有恢复／项目输入链路精确升级已知旧默认名，catalog 保留旧规格查询；无新脚本、持久字段、格式版本或保存通道。采购与成果显示派生种类。契约见 [产品规则](PRODUCT-RULES.md#家具身份与共通动作2026-10-29)。


2026-10-30（相机视角）：navigation-input 提供水平镜头偏好及水平／垂直 FOV 换算，主场景默认水平 60°、可调 40–90°，竖屏垂直上限 75°。现有经典脚本加载顺序不变；镜头偏好仅存本机独立键，不进入项目、撤销或空间核对。进入3D、resize、2D对齐过渡及预设取景均消费实际投影；漫游按完成地面上方1.6m平视。

2026-10-30（物理校准）：navigation-input 以屏幕参数或实测标尺派生设备像素毫米尺寸，按画布宽高、真实 DPR 与眼距计算漫游垂直／水平投影；鸟瞰继续原手动镜头。独立本机校准键，不新增项目字段／加载脚本／撤销通道。主场景切换、resize及DPR变化同步投影；显示菜单定位复用workflow-tools视口限制。24／27寸与6.5寸预设仅填草稿、不猜分辨率；详见[物理校准](CAMERA-CALIBRATION.md)。

2026-10-30（自动屏幕信息）：校准表单默认由screen.width与DPR估算横向像素，预设尺寸和眼距可直接应用；保留手动分辨率及标尺精校，明确100%初始页面缩放条件，不宣称读取原生分辨率。鸟瞰／漫游的镜头标签随模式更新，沿既有手动偏好及投影接口；无新持久字段或加载机制，见[校准说明](CAMERA-CALIBRATION.md)。

2026-10-30（底部视角弹窗）：相机表单从显示菜单移到主场景非模态底部弹窗，底部视角按钮打开，保留原表单和本机偏好接口。navigation-input的可选orbitEnabled独立记录鸟瞰开关，旧enabled继续表示漫游，旧记录鸟瞰默认手动；两模式共用屏幕尺度与眼距。鸟瞰校准适配距离、预设范围及远平面，漫游视点保持；无项目字段、撤销或加载机制变化，详见[视角契约](CAMERA-CALIBRATION.md)。

2026-10-30（紧凑视角面板）：底部视角表单默认仅保留尺寸、眼距、FOV和自动／手动按钮，其余字段及说明统一收进高级设置，重新打开先折叠。沿原表单提交校准，手动按钮只关闭当前模式校准；无效字段展开定位，标尺提交先展开再读取真实宽度。原偏好／项目／加载接口保持，见[相机设置](CAMERA-CALIBRATION.md)。

2026-11-04（宽视角）：navigation-input手动水平范围扩展至40–120°、垂直上限120°，默认60°及原本机键保持；视角滑块同步范围并继续显示实际水平角，竖屏按投影上限收窄。物理校准公式／范围、相机位姿和项目链路保持，无新字段或加载变化。见[视角校准](CAMERA-CALIBRATION.md)。

## 2026-11-17：二维内存共享与恢复派生

FurnitureSolids保留完整顶点／索引及原缓存键，只在不可变记录内共享重复坐标；调用者不得原位改写返回顶点。Project.withDraftCache供Repository.validate的同步事务复用已校验户型派生，最多8项，完全相同的输入复用派生，其余输入执行完整草稿校验；校验只读共享派生，公开的 effectivePlan 在应用覆盖前深拷贝，正常／异常退出均释放；事务外及原effectivePlan缓存保持原契约。没有新状态、加载或持久机制，见[增量验收](validation/memory-optimization-20261117/README.md)。

## 2026-11-17：源码指纹与静态流

server-runtime.watch跨轮只保留依赖路径、stat签名和摘要，原始字节仅供本次哈希；无require字节的文件不做依赖扫描解码，仍参与原SHA协议和更新预检。serve静态资源采用有背压读流，打开／stat后发送原MIME与no-store头，关闭／错误释放流；API、存档、owner和前端加载入口不变。整组RSS／physical footprint的区别及范围见[验收](../projects/1601/archives/validation/runtime-memory-20261117/README.md)。

### 参数化90°转角柜

`src/core/corner-cabinet-core.js`维护cabinet v3/corner90参数，派生临时v2生产板件与foldDoor，沿共享构造器／实体／扫掠输出；不保存派生boxes。`src/ui/corner-cabinet.js`提供独立及宿主共用参数控件；组合厨房按两个实际朝向派生正视。最低项目v93、旧v1/v2保留，几何和工艺边界见[CABINET-CORNER90.md](CABINET-CORNER90.md)。

## 2026-11-18：二维拖动延迟

FurnitureSolids沿完整生产键为活家具弱引用保留当前局部／世界实体，固定LRU容量保持；厨房避让快照只复制会改写的厨房。移动无位姿／辅助线变化时跳过重绘，孔洞展示依真实输入失效，排序提前做原包络排除。松手复用原defer保存；project-core的reviewSteps/spaceCheckSteps统一同步核对与可取消分片自动核对，无新状态或持久格式。186件1601同包隔离实测、精度对照及剩余延迟见[验收](validation/drag-latency-20261118/README.md)。

2026-11-18（柜体风格）：style-core沿原mutate生成cabinet／kitchen.appearance，product-rules集中饰面与格式规则；cabinet-model在同源生产板件上应用角色材质及物理尺度UV，组合厨房传递外观。组件surface／color优先，v96沿原项目、仓库与缓存，空间签名排除纯外观。见[契约](validation/cabinet-style-20261118/README.md)。

2026-11-18（风格分项配色）：product-rules集中六类范围与主色角色；style-core派生临时工作副本及work.styleAppearance，建筑／家具同步消费并将预览键纳入缓存。地面／飘窗／窗框默认与独立覆盖沿v97原项目、仓库和恢复链，颜色不进入空间确认；旧地面贴图着色由场景拥有并释放。见[风格契约](STYLE-SCHEMES.md)。

## 2026-11-19：主三维空闲释放与模型内存

主 View3D 在返回二维后等待 20 秒。短时切回取消计时器，复用当前场景。空闲后保留截图及鸟瞰相机位姿，释放场景网格、渲染目标及主 WebGL 上下文。恢复沿原场景签名和模型构造重建，同一机位保留原画质。切换方案清除旧截图和机位。WebGL 不支持显式上下文释放时保留原快速切换行为。

生产页面的 `model-assets` 模板登记生成的经典资产路径和原全局名称。桌面及 HTTP 在构造器首次同步读取对应资产时请求同源文件并解析其中的 JSON，成功后复用原始模型数据。当前方案的二维核对也可触发加载。重试沿原读取路径，直接打开 `file://` 继续使用经典本地脚本。新增生成型模型时在该模板登记路径与全局名称。独立预览和 Node 的资产格式及加载方式保持。

家具生产实体的局部／世界 LRU 分别保留最多 32／128 个条目，数组估算预算分别为 32／64 MiB。活家具仅持有对近期实体的弱引用，既可复用近期模型，又允许回收已经逐出的旧记录。预算为缓存数组的保守估算，整应用内存另以进程组实测。顶点、面索引、包络和截面继续沿生产模型计算。

## 2026-11-19：主灯与夜灯分控

design-core 的 sceneSettings 保留旧方案的缺省夜灯值，patchSceneSettings 供显示菜单及 MCP 共用，沿原 mutate 链保存。downlight-model 同步地脚灯的直接光、可见性与发光面，独立于常规照明；渲染签名读取实际夜灯状态。显式字段及讲解取景沿 v101 项目、仓库与缓存。
2026-11-25（建筑平开门材质）。product-rules 定义门扇与套线选项，style-core 按共用门洞键校验与映射可选 doorFinishes。interior-door-model 复用生产门轴／端态并生成静态套线、随动门板与五金，主三维选材和 GLB 读取同一批部件。项目、工作区与恢复缓存沿既有入口支持 v110。见 [室内门扇与包套](MATERIAL-WORKSPACE.md#室内门扇与包套)。
