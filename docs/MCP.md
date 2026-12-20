开关可通过 get_furniture_parameters 读取 panelLinks，configure_furniture 整体替换双控关联列表。变更双控对象时同步检查两端的关联记录和 panelActions。

2026-11-08（组件柜升级）：普通柜参数查询可返回cabinetUpgrade动作，configure_furniture以true显式转换；整批预演、保持家具ID/原物理尺寸/参考价，一次mutate和正式保存，可撤销；动作不持久化，不与cabinet/replacementCatalogKey混用。未支持结构明确拒绝，先copy_design试点。见[组件柜契约](CABINET-BUILDER.md)。

# Furnish 专用 MCP

方案操作技能源文件位于 [furnish-operation](../skills/operations/furnish-operation/SKILL.md)。安装到 Codex 技能目录后可用 `$furnish-operation`，也可由方案操作请求自动匹配；内容覆盖读取／复制／编辑、revision 与请求去重、空间与目视复核、保存异常处理及按需采购／交付。技能不替代工具当前 schema，也不因安装而刷新已有聊天的工具或技能清单。

当前能力版本为 **9**，共 **42** 项工具。`edit_room_regions` 支持房间拆分、合并和功能区边界调整，先用 `get_building` 读取方案版本与模型坐标。详见[房间与功能区编辑](MCP-CAPABILITIES.md#房间与功能区编辑)。

`export_artifact` 支持 `contractor_dxf` 与 `contractor_html` 专业交底图册。已登记户型的导出随项目收在 `deliverables/mcp/`，1601 使用本机登记的外部项目目录。返回的绝对文件路径、字节数和 SHA256 可用于交付核对。详见[导出契约](MCP-CAPABILITIES.md#成果文件)。

能力版本 5 增加 `get_current_plan.workMode` 和 `set_work_mode`，支持家具、插座与吊顶工作模式。

2026-11-26（能力版本 3）：当前 40 项工具。户型首建、连续动线、逐面选材和同版本图册见[全屋设计与交底](WHOLE-HOME-WORKFLOW.md)，方案讲解另见[PRESENTATION.md](PRESENTATION.md)。新增资料归档／采购、组件编辑、净距、文件导出、建筑及方案管理的完整契约见 [MCP-CAPABILITIES.md](MCP-CAPABILITIES.md)；旧版本数量与验收日期保留为历史。

MCP 连接正在运行的 Furnish 桌面主窗口。它读取的是当前画布和保存状态，包括尚在保存中的编辑，不是重新解析一份磁盘项目来代替桌面状态。默认连接本仓库；桌面快捷方式的 `furnish-desktop.json` 须指向相同工作目录。

## 工具与坐标

| 工具 | 行为 |
| --- | --- |
| `get_current_plan` | 返回当前户型、方案列表、家具完整记录、模型坐标说明、保存状态、撤销计数及 `revision`。`includeDetails:true` 另返回当前完整 `work`。 |
| `copy_design` | 以当前布置创建并进入具名可编辑副本，原方案保留。调用现有 `FurnishDesignUI.createDesign`，不另建复制／保存机制。 |
| `switch_design` | 按当前户型的 `designId` 切换已有可编辑方案；先保存当前布置，沿界面同一切换链，清空跨方案撤销。相同目标为无变化操作，不恢复历史或切换其它户型。 |
| `update_furniture` | 按家具 ID 一次批量修改 `cx/cy/w/d/h/rot`，先完整预演与校验，再通过一次原 `mutate()` 应用，整批可从界面撤销／重做。 |
| `list_catalog` | 查询内置及“我的家具”，可按 `query` 过滤；返回唯一 `catalogKey`、初始尺寸及组合标记。 |
| `add_furniture` | 用 `catalogKey/cx/cy` 在精确模型中心新增。与界面共用 `createCatalogFurniture`，完整洗衣区连同关联成员一起新增；返回全部 `addedIds`。不吸附、取整或自动避让。 |
| `add_furniture_batch` | 最多100个单件库条目，连同普通尺寸／参数整批预演，一次撤销与保存；返回顺序对应输入。组合及结构动作走原专用入口。 |
| `get_furniture_parameters` | 按 `id` 返回当前家具、通用参数与产品能力、范围、默认值；普通柜另提供完整 `cabinet`。 |
| `configure_furniture` | `updates:[{id,parameters:{...}}]` 批量配置名称、颜色、镜像、前方预留及产品支持的安装、开合、照明、柜体／厨房等参数。完整预演后一次 `mutate`、撤销和保存。 |
| `set_work_mode` | 切换 `mode: furniture/electrical/ceiling`，吊顶入口用于 2D。沿用界面选择及本机偏好。返回 `workMode`、`modeChanged` 及 revision，切换本身不产生方案修订或撤销项。 |
| `get_camera` | 返回二维／三维模式、当前视口、二维视图及三维生产相机的实际位姿、FOV和临时聚焦裁切标记。 |
| `set_camera` | 切换 `view:2d/3d`；三维支持鸟瞰／漫游、预设、家具／房间聚焦、显式位置与目标及水平 FOV。相机调整不写项目、不进撤销栈。 |
| `take_screenshot` | `target:viewport/window`，默认画布。桌面原生 PNG 以 MCP `image` 内容块返回，并附 revision、相机、保存状态及图片宽高；没有任意路径写入或自动下载。 |
| `check_space` | 使用当前方案保存的 `spaceThreshold` 和生产 `spaceCheck`；支持 `focusIds`，输出未知信息和既有确认状态，不改变家具或确认记录。 |
| `get_ceilings` | 读取完整区域、实际生产构件、完成面净高／距顶范围和新建截面示例。 |
| `configure_ceilings` | 按完整区域批量新增／替换，或按区域 ID 删除；调用 `setRegion/removeRegion` 重新生成生产构件，一次 `mutate` 和正式保存。 |
| `remove_furniture` | 删除明确指定的家具并清理图层分配；锁定／重复／不存在的 ID 整批拒绝，不隐式级联。 |
| `configure_scene` | 编辑原 `scene3d` 的昼夜、独立的主灯和夜灯、日照、剖切及标注设置，沿原撤销与保存链。 |

输入使用 mm，`cx/cy` 是户型模型坐标中的家具中心，`w/d` 是家具局部宽深，`h` 是机身高度，`rot` 是角度。屏幕旋转、缩放、镜像不改变这些输入的解释。尺寸调整复用 `resizeFurniture` 及原尺寸基准；尺寸可能联动中心或关联家具，调用者应读取返回的实际结果。省略字段保持原值，不把缺失高度补成厂家尺寸。安装高度、开合、灯光和柜体／厨房结构由参数接口按原产品能力编辑；墙体编辑和新材质节点仍不在此接口范围。

新增、配置、尺寸编辑、复制、方案切换、工作模式和相机控制请求需要 `planId`、读取时的 `revision` 和唯一 `requestId`。先读取，再复制方案，使用复制结果的新 revision 调整家具。方案被手工修改、撤销／重做或页面重载后，旧 revision 失效；不会自动重读后强行套用旧请求。完全相同的 requestId 重试返回原回执，同一 ID 携带不同参数则拒绝；回执缓存仅限本次页面会话最近 200 次修改，重载后须重新读取，不盲目重放。

```json
{
  "planId": "从读取结果获取",
  "revision": "从最近一次读取或修改回执获取",
  "requestId": "每次新操作的唯一编号",
  "updates": [{"id": "家具ID", "cx": 3200, "cy": 5800, "w": 1800, "d": 450}]
}
```

沿用现有方案语义：复制并进入新方案会清空跨方案撤销栈，复制本身不是家具编辑撤销项；原方案和恢复点保留。新方案内的家具修改可撤销／重做。单件／图层锁定、正在拖动／绘制／模态编辑、无效参数或已知保存冲突会拒绝写操作。允许形成空间冲突的有效布局，后续通过空间核对判断，不擅自移动避让。

修改后等待原 `repositoryClient.flush()`，返回 `applied` 和 `persisted`。保存期间出现外部修订冲突时可能 `applied:true,persisted:false`：画布编辑和原恢复缓存保留，正式文件不会被覆盖；MCP 工具以错误回执提示，不能将其表述为保存成功。读取仍可用，后续写入停止，沿界面原恢复流程处理。请求超时也不能证明未执行，先重新读取；不要换 requestId 盲目重试。

## 新增、参数与视觉核对

建议流程：`get_current_plan` → `copy_design` → `list_catalog` → `add_furniture` → `get_furniture_parameters` → `configure_furniture`／`update_furniture` → `check_space` → `set_camera` → `take_screenshot`。每次方案修改使用最新回执的 revision。

参数字段从当前产品规则派生，不能用此接口改 `id/type/obj` 或注入任意状态。普通柜 `cabinet`、厨房 `kitchen` 等嵌套对象**整体替换**，先读取完整配置再修改；板厚、分区和尺寸链仍须符合原核心规则。非法字段、越界数值或受锁定成员导致整批拒绝。`null` 删除可选覆盖，恢复原缺省读取语义，不把缺失值写成新默认；名称和颜色须显式填写。仅支持所选产品实际具备的参数，不把通用布局初值当作厂家安装要求。请求上限统一为 3 MiB，以容纳原有内嵌电视图片能力，不放宽产品本身的限制。

相机 `position/target` 均为 `{x,y,z}`：x/y 与家具 cx/cy 同属户型模型坐标，z 为绝对离地毫米；内部只在三维边界换算米并减户型原点。`mode` 为 `orbit/walk`，`preset` 为 `whole/top`；或指定 `focusIds` 家具、`roomId` 房间，四种取景互斥，聚焦／预设采用鸟瞰。家具聚焦复用界面定位与临时遮挡裁切，读回 `focusIds/temporaryFocusClipping`，显式位姿或整屋预设恢复墙体。显式鸟瞰位姿的镜头至旋转中心距离至少 150 mm，与交互缩放下限一致。单件开关或插座可由 `focusIds` 取近景，实际距离受面板尺寸、视口与周围遮挡影响。最终位姿以读回结果为准。漫游目标读回沿镜头方向的一米参考点，表示同一视线。设置 `horizontalFov:40–90` 沿原本机镜头偏好并关闭当前模式的物理校准；实际垂直上限仍沿原规则。相机回执为 `viewChanged:true/undoable:false`，不宣称项目保存。

```json
{"planId":"读取值","revision":"最新值","requestId":"camera-review-1","view":"3d","mode":"walk","position":{"x":4000,"y":5000,"z":1600},"target":{"x":4000,"y":7000,"z":1600},"horizontalFov":60}
```

截图等相机过渡和生产门扇／推拉门／窗帘端态稳定后捕获真实画布；捕获前后再核对方案、视角、视口，变化则拒绝并提示重试。拖动、绘制、模态编辑及临时替换／风格预览时拒绝截图。浏览器和 `file://` 不创建桌面捕获端点；断网直接打开原应用仍保持可用。

## 注册与启动入口

选择应用菜单 **MCP → 注册并连接 Codex（MCP）** 会启动／复用当前桌面本机端点。Windows 可按 `Alt` 显示菜单，macOS 使用系统菜单栏。该入口使用官方 Codex CLI 注册 `furnish`，并启动短期 stdio 连接验证全部工具。成功后启用“启动时检查 Codex 注册”，开关保存在本机 `.local/codex-mcp-registration.json`。首次使用须点击连接入口。

Windows 可双击仓库根目录的 **connect-codex.cmd**。Windows 和 macOS 都可在实际源码目录运行下列命令。

```sh
npm run mcp:connect
# 只读检查注册状态与新连接工具清单
node scripts/register-codex-mcp.cjs --status
# 关闭启动时检查
node scripts/register-codex-mcp.cjs --no-automatic
```

本机包入口与桌面快捷方式同读 `furnish-desktop.json`，保持原工作目录；一键入口同时启动／复用 Furnish 桌面并等鉴权读取就绪；不关闭已有窗口、不改变布置。桌面包使用自带 Electron 的 Node 模式作为 stdio 运行时，无需另装 Node；源码目录的 cmd/npm 入口仍需 Node。**Codex 负责启动其 stdio 子进程，Furnish 负责启动桌面连接端点**，不用另开终端挂着 MCP 服务。此功能不会给 Codex 增加“自动打开 Furnish 窗口”的行为；需要窗口时运行一键入口或桌面快捷方式。

工具会从 PATH 和本机 Codex 安装目录发现 CLI；特殊位置可用 `FURNISH_CODEX_CLI` 或 `--codex` 指定实际程序，桌面程序可用 `--desktop` 指定，工作目录可用 `--root` 指定。已有同目录注册直接保留命令、超时、工具限制和禁用设置，不重复注册；同名 `furnish` 指向其它目录时拒绝覆盖。首次写入前备份现有 Codex 配置到被 Git 忽略的 `.local/codex-mcp-backups`，实际写入交给 `codex mcp add`，不自行重写 TOML，也不把全局配置纳入仓库。

菜单“检查 Codex 注册与工具”及 CLI `--status` 为只读注册检查，验证的是**新 stdio 连接**。已打开的 Codex 聊天需重载 MCP 才能发现新版工具。若有 `enabled_tools/disabled_tools` 限制，另报有效数量并保留原限制。自动检查失败只记录诊断，不妨碍 Furnish 编辑。`FURNISH_MCP_DISABLE=1` 继续禁止桌面端点和一键启动。

## 连接与本机配置

入口为 `node scripts/furnish-mcp.cjs`，或 `npm run mcp`。它使用 MCP 2025-11-25 的 stdio 生命周期和换行 JSON-RPC，协商兼容 2025-06-18、2025-03-26、2024-11-05。工具清单以 `tools/list` 为准。

也可通过 Codex CLI 手动添加 stdio 服务。将路径换为本机实际源码目录，含空格时保留引号。

```sh
codex mcp add furnish -- node "<Furnish 源码目录>/scripts/furnish-mcp.cjs"
```

建议在 `[mcp_servers.furnish]` 设置 `tool_timeout_sec = 180`，与本地保存等待匹配。配置由 Codex 管理，不把用户全局配置纳入 Git。已有聊天可能需要在 MCP 设置中重新加载服务或打开新聊天，才能发现新增工具。[Codex 官方配置说明](https://learn.chatgpt.com/docs/extend/mcp)。协议依据 [MCP stdio](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) 与 [Tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)。

桌面主进程创建 `127.0.0.1` 随机端口、随机会话令牌和 `.local/desktop-mcp/runtime.json` 发现记录。stdio 客户端只读取该工作目录的记录；HTTP 连接验证令牌、Host，拒绝带 Origin／Sec-Fetch-Site 的浏览器请求，没有 CORS。端点只转发已校验的固定命令到主窗口，不接受调用者脚本；网页沙箱、无 Node 集成保持。令牌不出现在工具回执或日志中，退出时关闭端点并移除本实例记录。`FURNISH_MCP_DISABLE=1` 可在启动前禁用；浏览器和 file:// 页面不会创建监听端点。

本机包网页沿源码刷新；接入 MCP 改动了 `desktop/main.cjs`，原生截图同样需要本次新桌面壳，因此旧包须备份并更新 `resources/app/main.cjs` 后重启，或在新目录重打包。便携包通过原复制式打包携带两个 MCP 运行脚本及共用核心。

## 验证

`tests/test-furnish-mcp.cjs` 验证真实 stdio 初始化／工具发现／调用、错误参数、未启动桌面、HTTP 鉴权和来源拒绝、退出清理。`tests/test-furnish-mcp-desktop.cjs` 用真实打包 EXE、独立项目／缓存／端口及真实 stdio 客户端验证复制、按库新增及完整洗衣区、参数／柜门配置与删除覆盖、批量尺寸／位置、相机预设／显式位姿／聚焦／漫游、原生二维与三维图片、撤销／重做、锁定、旧版本、生产核对、保存、刷新和断网 file://。测试从正式文件只读取快照，核对端点与保存路径属于隔离根目录；记录正式文件与仓库文件前后哈希，如用户并行编辑导致变化如实报告，不覆盖或回滚用户编辑。

此接口继承现有空间算法边界；未知高度、资料缺失和路径可达性不因使用 MCP 而变为已通过。截图可以直接用于目视核对；工具成功回执及算法结果不能替代看图，截图包括当前可见界面、标签与选中叠层，并非离线渲染。


## 受限家具库替换（2026-11-06）

get_furniture_parameters返回只写动作replacementCatalogKey。configure_furniture中使用list_catalog返回的完整catalogKey，可将占位体替换为单件库模型，保持ID／中心／朝向，采用新品规格，并按产品规则清理不兼容字段；可同时给新型号设置其支持的参数（如mountHeight）。动作键不写入项目。无效条目、锁定对象和关联洗衣组合拒绝，整批原子预演、一次撤销与原flush保持；组合模型仍走组合入口。

## 2026-11-07：保留现有成员的物品阵列

三类产品参数增加只读inventoryArray及受限arrayEdit动作；新建指定已有memberIds与唯一arrayId，须匹配当前位置／姿态才关联，既有关联可编辑数量／行列／间距／排列／转向或解除。整批预演、revision／requestId、一次mutate和保存回执保持，动作键不持久化。参数与示例见[物品阵列](INVENTORY-ARRAY.md)。


## 吊顶与照明场景编辑（2026-11-13）

新增吊顶／照明工具与批量新增入口后共16个工具；已加载的桌面主进程和stdio服务需要重新启动才能发现新清单，重启前应先由用户完成未保存的编辑器草稿。仍使用当前桌面状态，不能用改写正式JSON代替接口。

`configure_ceilings` 接收可选 `regions:[完整区域]` 和 `removeIds:[区域ID]`，至少提供一项有效操作。同一ID不能重复或同时新增／替换与删除。先 `get_ceilings` 读取，再保留所编辑区域的 `id/partIds/centerId`；无关区域与独立旧构件保持。全部区域通过共享吊顶核心重新生成，最后统一检查项目、锁定图层、模板截面与实际生产构件一致性；任何错误均不应用整批。删除构件同时移除对应图层分配，原撤销可完整恢复。

保存的 `region.height` 是模型绝对标高mm。`get_ceilings.measurements` 的 `aboveFloor` 和 `roofGap` 由实际生产构件与完成地面派生，不可将净高直接回写height；无实体或未知地面返回null，不补造高度。`sectionPresets` 是现有共享构造的示例，并非本户型或厂家安装要求。

`remove_furniture` 只删明确指定的ID，沿现有家具删除与图层清理语义，不自动扩大到其它家具。操作前应先读完整组合，列出需要一起删除的成员。

`configure_scene.settings` 接收 `night/lamps/nightLights/hour/cut/furn/labels/wallNumbers/clearances` 的任意非空子集。 `lamps` 控制常规照明，`nightLights` 独立控制夜景中的低位灯。显式夜灯开关随方案保存，可撤销，使用 v101。旧方案首次调整主灯时保留旧夜灯偏好。

上述编辑工具沿已有revision/requestId鉴权、请求去重、排队及flush回执。编辑器打开时写操作拒绝；applied:true/persisted:false仍必须报告未保存，不换请求ID重试。专项回归包含区域增删改、错误整批回滚、锁定、撤销重做、保存刷新与正式文件隔离。

`add_furniture_batch` 接受最多100个单件库产品，按输入顺序返回addedIds。每项可带cx/cy/w/d/h/rot和普通产品parameters，复用库构造、resizeFurniture、产品规则与applyWork，整批一次mutate/flush。组合、物品阵列和柜体／替换等结构动作须走原专用入口；某一项无效或默认层锁定时整批拒绝，不遗留半成品。


## 2026-11-17：切换已有命名方案

`switch_design` 接收 `planId / revision / requestId / designId`。目标ID必须来自当前 `get_current_plan.designs`；只允许当前户型已有的可编辑方案，拒绝历史记录、其它户型、缺失或无效目标。先沿原repository flush保存当前布置，再调用界面同一 `switchDesign` 链，保留当前独立成果、切换目标、清空跨方案撤销栈，最后再次flush并返回完整当前状态和新revision。拖动、绘制、编辑器或临时预览、正式保存冲突时拒绝。

切换成功返回 `applied:true / designChanged:true / undoable:false`；已经选中目标时返回 `applied:false / designChanged:false`，保留原撤销栈。相同requestId的完全相同重试返回原回执，不会再次切换；相同ID不同参数拒绝。`persisted:false`始终以MCP错误回执呈现，已经切换但未保存时保留内存状态，不换ID盲目重试。工具总数现为17；既有桌面主进程需重启加载固定命令白名单，既有Codex stdio连接需重载工具列表。原方案文件不需要迁移。

增量验证：`node tests/test-furnish-mcp.cjs`、`node tests/test-design-switching.cjs`、`node tests/test-mcp-design-switch-ui.cjs`。最后一项复用独立工作目录／缓存／端口的真实桌面验证，覆盖A/B独立修改、重复请求、无效目标、编辑器保护、保存失败回执和刷新恢复。

### 已有线路的路径与端点

使用 get_wire_routes 读取 routes，每条记录中 points 是持久路径，geometry 包含实时端点、切角、长度和失联状态。update_wire_routes 携带 planId、revision、唯一 requestId 和 updates，每项提供已有 id 与完整 points。各点填写绝对 x、y、z（mm），首尾可带 furnitureId。关联点用当前中心坐标刷新存档，失联、重复、折返或未知线路整批拒绝。保留其它线路与管径，沿正常撤销、保存流程。修改前先完成布线草稿。
