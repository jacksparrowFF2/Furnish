# 艾美特 FA18-X231 空气循环扇

2026-11-04 新建。家具库 → 电器 → 冷暖电器，搜索“循环扇”或“X231”。独立 type `fan_airmate_fa18_x231`，不改现有方案，也不替换其它产品。

## 资料与尺寸

- [用户商品页](https://item.jd.com/100324618104.html)：京东工具读取为“小暴风 PRO”、FA18-X231，产品长300／宽300／高1100mm，三叶、叶径180mm，旋钮控制。动态售价不写为产品固定价格，目录价格保留未知。
- [同型号营销原图](../projects/1601/assets/models/fan-x231/references/product-promotion.jpg)，来源[产品介绍](https://news.mydrivers.com/1/1111/1111755.htm)，图片明确标注FA18-X231和110cm。用于白色外观、旋涡网罩、U形支架、控制柱和圆底座估算；没有实机近照，不能称实测还原。图中“9寸大风筒”不作为扇叶直径。
- 默认外包宽×深×高为300×300×1100mm，落地底面0，正面局部+Z；底座直径300mm，机头外径270mm、机头中心965mm、控制柱等细节为照片估算。外包不含线缆；不编造散热／操作预留。

## 模型与编辑

v2独立后台Blender制作29件具名网格（全高含两段立柱）：底座、胶垫、支杆、控制柱、黑旋钮与四处示意刻点、U形架／双侧转轴、真实开口筒壳、前后网罩、三片独立叶片、电机外罩及中心徽盖。保留白塑料、灰白网罩、黑旋钮、金属装饰、橡胶的独立PBR材质；难辨小字不编造。U架截面、叶片桨距、内部结构和背网均为可视近似。

保持水平送风，未实现自动摇头、俯仰和叶片旋转。属性提供“加长立柱”0／1／2段，复用h保存总高：约552／826／1100mm。只有全高1100mm、底座300mm有标注；短档由用户[尺寸图](../projects/1601/assets/models/fan-x231/references/user-dimensions.png)及[接缝批注](../projects/1601/assets/models/fan-x231/references/user-pole-joint.png)结合既有548mm杆长均分估算，未得到短档厂家尺寸。

增减杆时保留机头、控制柱和底座的竖向尺寸，平移上部；立柱按0／1／2段构造，各档27／28／29件，稳定身份不随遍历重排。底部离地mountHeight新建／缺失0，可独立填桌面或承托面高度，生产与实体只加一次。w/d继续作为布局拟合；自定义h≥552时仅调整立柱，旧h<552使用压缩兼容近似并保留原总高，不静默抬高。自定义缩放不是另一实物规格，新增档位不虚构实物接头或运动轨迹。

沿既有配色编辑可染主体白色区域，黑旋钮／金属／网罩保持分区。没有新增专用持久字段；本型号新保存采用v48，历史项目仍可读。h与mountHeight参与现有缓存和空间确认，几何版本2只定向失效该型号旧几何确认，价格／配色不清空间确认。保存、撤销重做与复制继续走原机制。

生产使用 `circulator-model` → `static-asset-model`，显示与数值实体同源。空间沿 `bodyParts()`／`directional()`，不增加空腔或碰撞豁免；细网罩和筒壳的数值分部轮廓保守处理，不能作为逐三角形穿孔／气流／施工校核。

## 可编辑产物与验证

- [BLEND源](../projects/1601/assets/models/fan-x231/v2/fan-x231-v1.blend)、[GLB](../projects/1601/assets/models/fan-x231/v2/fan-x231-v1.glb)、[作者脚本](../scripts/blender-model-fan-x231.py)。
- [视觉与技术记录](../projects/1601/archives/validation/fan-x231-visual-20261104/README.md)。单型号增量验证：作者预检及六项真实负例、独立发布、生产尺寸／空间／项目往返、HTTP与断网file、正式GLB回读、GPU三机位及下载工程重开。未运行其它型号整链路或全量检查。
- 重建入口：`node scripts/blender-asset.cjs author-fan-x231 <新目录>`；发布：`publish-fan-x231 <GLB>`；隔离验证：`node scripts/verify/verify-model-pipeline.cjs fan-x231 gpu`。

2026-11-04开始、2026-11-05完成的[拆杆与离地高度增量](../projects/1601/archives/validation/fan-x231-height-20261104/README.md)，包含三档、非零承托高度、v48恢复及桌面控件验证；v1源和原视觉记录保留。
