# TL-SG1008D 外观及接线复核

2026-12-21。京东 3660988，国内金属版。京东正面图 front.png（SHA256 aea25c2de79c6218296ccd90c0f3f190956bc3acbc33a6414650f437e21cf80e），局部 x10 y382 宽780 高140。TP-LINK 官方 424.pdf（SHA256 838a4cd1c43fe5cf550d1ad7c9c2b6f96d9f91ff4c6d942e8e3aa82154f990e9）。尺寸见规格页。图中深灰折边机身、浅色金属八联框、卡扣口朝上、底部成排触点、左下电源灯、八个链路灯、端口下方编号和顶面压印。背面与底面细节未知。按正面宽约 480 px 对应 158 mm 估算，孔距约 14.4 mm。色泽与脚垫高度为近似。

## 复核结果

Blender 5.3.0，Cycles CPU。灰模先核对折边和联框宽度，结构稿增加卡扣、接触片和灯位，材质稿调整顶标、脚垫及触点高度。原图和三阶段视图见本机 verification.noindex/sg，正式链路 selection-O8ckgx.noindex。独立发布 164 件。预检及负例、空间测试、HTTP 和离线构造、GLB 导出、Blender 回读、三视角和下载工程重开均通过。生产网口侧框的中心高度为 13.5 mm。铭牌字形、脚垫、指示灯和反射近似。背面电源接口未建模，未验证插头卡扣和弯曲半径。
f1c50eb07c93cdc5e804f8061dcf14a68209af654d626e681a65a7ce42d26d53  scripts/blender-model-switch-tplink-sg1008d.py
42a33ddb85ccaf5f99730ca341c25d607484871fc5f371bdcedd12f3947aa367  verification.noindex/sg/finish/switch-tplink-sg1008d-blender-asset.js
c4bf8ce26fa7188dd660d095496fbfcebedafa06388c31823b0880b42fbd80d4  verification.noindex/sg/finish/switch-tplink-sg1008d-v1.blend
94420b17d76b28ea4bda1dbe1c909f53d0a8b08990870f62b0d3701825da8f71  verification.noindex/sg/finish/switch-tplink-sg1008d-v1.glb
