# 路径配置 v1

用 get_current_plan 的 plan.id、activeDesign.id、家具 id 以及 get_wire_routes 的线路 id 建立私有 JSON。下面是单线示例。把占位值换成实际 ID 和 mm 坐标。首次建档用 graph 打印排序后的逻辑表，按已确认接线逐条检查，再把输出的 topologyHash 记入配置。移位后禁止直接重签逻辑表来绕过不一致。

```json
{
  "version": 1,
  "planId": "plan",
  "designId": "design",
  "topologyHash": "首次核对后填入",
  "devices": {
    "ont": {
      "id": "modem",
      "sites": {
        "entry": {"min":[100,100,500],"max":[500,300,900]},
        "tv": {"min":[2000,3000,0],"max":[2600,3450,400]}
      }
    }
  },
  "links": [{
    "id": "cable01",
    "from": "ont.LAN1",
    "to": "router.WAN",
    "by": "ont",
    "rules": {
      "entry": {
        "mode":"floor","a":{"id":"weakBox"},"b":{"id":"tvPanel"},
        "z":30,"startOffset":[0,60],"laneX":900,"bend":200,
        "pins":[[1800,2900],[1900,3000]]
      },
      "tv": {
        "mode":"patch","a":{"id":"modem","offset":[0,60,0]},
        "via":[[2400,3300]],"b":[2500,3300,550]
      }
    },
    "acceptedEnds":[[[2250,3260,120],[2500,3300,550]]]
  }]
}
```

- 同一实际插口使用相同、区分大小写的逻辑名。每条普通线的 from 和 to 独占端口。备用线写 `"spare":true`，省略 from、to，保留线号和两处存放端。物理 a、b 按原路径首尾顺序，允许与逻辑方向相反。无安装区切换可省略 by、rules，直接用 rule。
- by 选择驱动角色。用设备的 cx、cy、mountHeight 与 min、max 闭区间匹配，必须命中唯一区域。检查设备尺寸和所在柜格后再划区。箱内线按箱口集中出线时，箱内平移不会移动墙上出线口。缺少任一启用的设备或端点时整批停止。
- 端点 `{"id":"panel"}` 绑定网络面板、启用网络端口的出线孔或弱电箱。`{"id":"device","offset":[x,y,z]}` 表示相对机身中心的局部横向、平面纵向和竖向偏移，跟随镜像、旋转和离地高度。先复核设备基准和实际接口朝向。绝对坐标 [x,y,z] 用于未建模的固定端。后两类在 Furnish 内保存为坐标，需要技能再次计算才能跟随。
- 小米 RA80 端点使用 `{"id":"设备 ID","port":"WAN"}` 或 LAN1、LAN2、LAN3，按机身背面自下向上的物理次序，由模型计算中心。LAN 编号为模型寻址约定。移位后用 preview 复核柜内通道，再应用。
- acceptedEnds 只登记核实过的原始端点对，有关联写家具 ID，自由端写绝对三元组。例中对应光猫移位前的位置。首次移位前抄录原始端点，严禁用猜测坐标补全。CLI 成功保存后按配置摘要在 .local/furnish-network/ 写入最近端点 *.last.json。撤销、改配置或切换历史版本导致端点不匹配时，回读确认实际接线后再更新登记。
- floor 从两端按 startOffset、endOffset（平面增量）转到立管，升降到绝对标高 z，沿 laneX 走到第一个固定 pins 点或末端。fan 是起段纵向错位，bend 是转角退距，exit 可指定离开通道的纵向退距并斜接目标。pins 仅固定公共走廊和需保留的末段，不复制旧设备引出段。无 laneX 且无 pins 时按纵向再横向连接。
- patch 在柜内按 via 依次穿过服务空隙。二维点在上一段与终点的高度间竖向连接，三维点固定，带 offset 的设备点可随动。无 via 时直连。按实际线槽和电源避让设置，脚本不搜索未知障碍。
- 预览输出 rows、updates、totalMm 和本次 preview 摘要。beforeMm 为当前窗口几何，设备移位后可能已随面板变化或失效。比较两个方案要分别读两次总长。逻辑摘要只覆盖线 ID、端口对与备用状态。设备角色到物理插口的映射需要在建档时核准。
