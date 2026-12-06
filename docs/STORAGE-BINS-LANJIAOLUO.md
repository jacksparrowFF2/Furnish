# 懒角落直角橱柜收纳盒

家具库搜索“收纳盒”或“懒角落”，七款独立单品；组合装复用单品数量，不新增重复型号。用户确认本次只做固定尺寸，纵向伸缩款待补资料。商品身份已通过京东详情读取和实际页面规格选项核对：[懒角落京东商品](https://item.jd.com/100259402044.html)。

| 型号 | 宽×深×高 mm | 类型后缀 |
|---|---|---|
| 浅柜大号 | 200×210×150 | shallow_large |
| 深柜中号 | 150×280×150 | deep_medium |
| 深柜大号 | 200×280×150 | deep_large |
| 加深中号 | 150×350×150 | deeper_medium |
| 加深大号 | 200×350×150 | deeper_large |
| 超深中号 | 150×450×150 | ultradeep_medium |
| 超深大号 | 200×450×150 | ultradeep_large |

类型前缀`storage_bin_`，资产前缀`storage-bin-`，下划线替换为连字符。尺寸来自用户附件1/3和商品页选项；页面数字按深×宽×高展示，应用按宽×深×高存储。ABS来自用户附件1；深柜大号图注明手测约±5mm，不视为精密制造公差。价格未逐规格核实，全部保持未知。

正面为局部+Z的U形低口。五件稳定生产部件为底板、左/右/后壁和前U壁，顶部及取物口采用真实开口，薄壁内表面和底板可见。约2.5mm壁厚、3mm底板、60mm前低沿、14mm前立边、8mm低口转角及小倒角均为照片估算。实际外包闭合标称尺寸；外部大圆角、连续注塑圆滑连接及底部隐藏筋脚简化，未声明厂家净空/容量/稳定堆码能力。箱内物品不随本模型创建。

底部离地复用`mountHeight`，新建0，与150mm自身高度独立；支持原刚体姿态`pose3D`。尺寸编辑为非标布局缩放，包含壁厚同比缩放，不能当作其它实物SKU。二维沿原矩形占地；三维、数值实体和GLB共用`storage-supply-model → static-asset-model`。数值碰撞按具名部件的保守轮廓/高度处理，U壁包络可能覆盖取物口空角；空盒视觉不等于已验证可向盒内放置任意物品，不新增包含/同阵列碰撞豁免。

七款均支持[inventoryArray](INVENTORY-ARRAY.md)：总数1–200、层/排/列、左右/前后/上下0–1000mm间距、整齐/隔排错位、单件0/90/180/270°转向。各盒为独立家具记录，保留采购资料和真实尺寸。首次数量编辑一次`mutate`建立关联；复制重分阵列ID、解除保留物品和位置。空间确认/缓存沿实际几何、位置、姿态变化；只建立关联或改价格不额外失效。旧单件不自动补阵列。单件最低v57、倾斜v58；显式收纳盒阵列v68，项目/工作区/恢复缓存保留旧版本读取，v67预留给同期柜体上下柜字段。

各款源工程、GLB和固定光照复核工程位于`projects/1601/assets/models/storage-supplies/<profile>/v1/`，离线资产位于`src/data/<profile>-blender-asset.js`；参考原图/哈希归档于`projects/1601/assets/models/<profile>/asset.json`。作者/发布沿原命令，例如`node scripts/blender-asset.cjs author-storage-bin-deep-large <新目录>`和`publish-storage-bin-deep-large <GLB>`。七项已进入`verify-model-pipeline.cjs --list`。详细目视记录、技术检查、未执行项见[验收](../projects/1601/archives/validation/storage-bins-20261107/README.md)。
