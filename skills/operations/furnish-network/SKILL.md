---
name: furnish-network
description: "在 Furnish 中规划家庭网络、比较弱电箱与电视柜集中布线、核对网络端口与线长。用户要移动光猫、主副路由、交换机、旁路由或出线口，保持逻辑拓扑自动重布网线，或检查 WAN、LAN、有线回程、备用线时使用。"
---

# Furnish 网络规划

先分清两件事。逻辑拓扑说明哪两个端口相连。实际走线描述导线经过哪个出线口、竖井、线槽和房间。设备移位只改变走线，除非用户明确改接。

## 读取和建档

1. 通过 Furnish MCP 的 get_current_plan 和 get_wire_routes 核对活动户型、方案 ID、revision、保存状态、设备位置、面板属性和线路。两次读取版本不一致时重读。用户只要比较就只读，试验用隔离副本，明确调整指定方案时直接按范围操作。家具移位或方案切换沿用 furnish-operation 流程，写入用最新 revision 和唯一 requestId，回读保存状态。
2. 从 Furnish 仓库根目录运行下列命令。将 CLI 设为本技能实际目录下 scripts/network.cjs 的路径。需要 Node 和本地 Furnish 源码。连接异常查 get_connection_status，不直接改正式项目 JSON。
3. 查找 .local/furnish-network/ 下对应活动方案 ID 的 JSON。首次规划或变更安装区时读 [配置与走线](references/routing.md)。只在本地记录 ID 和坐标。不同方案按设备角色映射新 ID，复核相同的线路 ID 和逻辑端口。只凭相近名称、距离或线号不能推断接线。
4. 画出入户光纤、光猫、主路由 WAN、主路由 LAN、交换机、房间终端与有线回程。单列备用线和待选设备。按实际端口核对占用和容量，交换机上联也占一口。多条线可共享出线孔，核对 networkPort。光纤、供电、专用 IPTV、未确定的旁路由分开记录。只配置已确认的连接，不自动新增网线或挪动其它区域。

## 设备移位后

对已完成的移动运行 preview。检查识别的安装区、逻辑摘要、端点、全部折点和长度差。用户已授权重布线时，按本次 preview 值执行 apply。零差异时跳过写入。没有对应安装区时依据新位置补充物理规则，保留拓扑摘要。若只需出图和比较，停在预览。

```sh
CLI=skills/operations/furnish-network/scripts/network.cjs
PROFILE=".local/furnish-network/$DESIGN_ID.json"
node "$CLI" graph "$PROFILE"
node "$CLI" preview "$PROFILE"
node "$CLI" apply "$PROFILE" "$PREVIEW"
```

用户要在接下来移动时自动跟随，先核对所有候选安装区并取得零差异预览。用下面的命令代替 apply。它在指定秒数内等待首次产生线路变化的已保存编辑，批量更新一次即退出。分步搬移多台设备时，等全部移完再统一 preview 和 apply。不要让监听跨方案或长期驻留。

```sh
node "$CLI" follow "$PROFILE" "$PREVIEW" 120
```

脚本只通过桌面 MCP 更新既有网线路径，保留名称、类型和管径。旧名称可能仍含原位置，应在结果中说明。版本变化、端点改接、保存异常或回读不符时停止，附 requestId 和实际状态。不要换 ID 重试。仅 applied 成功且 persisted 为真并回读一致才报告已保存。

## 交付与边界

给出拓扑、按线号的起止和长度变化、固定布线与柜内跳线分项、备用线位置、未改动部分及保存结果。按用户需要给平面示意。线长取 Furnish 三维倒角后的路径，施工余量和成品跳线规格另算。设备到面板若未建路径，注明未计的尾线。

单独核对设备散热、电源适配器、开门、检修、光纤弯曲、管道内径与线径、强弱电间距、障碍和穿墙条件。缺数据标待复核。脚本只检查已配置通道、端点和路径几何，不能据此判定施工可行、无线覆盖或箱门净空。
