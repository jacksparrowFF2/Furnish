/* Shared browser / Node module; no DOM or application state dependencies. */
(function(root){
'use strict';
const products=typeof module==='object'&&module.exports?require('../core/product-rules.js'):root.FurnishProducts;
const cabinets=typeof module==='object'&&module.exports?require('../core/cabinet-core.js'):root.FurnishCabinet;
const kitchen=typeof module==='object'&&module.exports?require('../core/kitchen-core.js'):root.FurnishKitchen;
// Local plan Y points toward the foot of the bed. Elevations are above the finished floor.
const y17b02Bedding=[
 {type:'bed_yeswood_y17b02',dy:0,mountHeight:0},
 {type:'bed_mattress_y17b02',dy:0,mountHeight:400},
 {type:'bed_pillow_atour_pro4',dy:-775,mountHeight:560},
 {type:'bed_duvet_y17b02',dy:240,mountHeight:410}
];
const furnitureAssemblies=new Map([['y17b02-bedding',y17b02Bedding]]);
const isAssemblyItem=it=>furnitureAssemblies.has(it?.[10])||kitchen.isLaundryAreaItem(it);
const countertopItems=Object.entries(products.types).filter(([,rule])=>rule.countertop);
function countertopLibrary(cookware){
 return countertopItems.filter(([,rule])=>!!rule.countertop.cookware===cookware).map(([type,{countertop,height,identity}])=>
  [type,countertop.name,countertop.width,countertop.depth,countertop.color,undefined,height,null,null,null,null,identity]);
}
const MATS = {
  wood:    {name:'橡木地板', price:320, sw:'#d8b88a'},
  walnut:  {name:'胡桃木地板', price:380, sw:'#9b7250'},
  tile800: {name:'800 地砖', price:220, sw:'#ebe6dc'},
  tile600: {name:'600 地砖', price:160, sw:'#dfe3e1'},
  marble:  {name:'大理石', price:650, sw:'#f1eee8'},
  antislip:{name:'300 防滑砖', price:140, sw:'#d3d8d4'},
  terrazzo:{name:'水磨石', price:280, sw:'#e6dfd3'},
  carpet:  {name:'满铺地毯', price:200, sw:'#c9c3d3'},
};
// 家具库：[类型, 名称, 宽, 深, 颜色, 参考单价 ¥, 高, 自定义ID, 帘型, 柜体模板, 组合配置, 商品资料]
const LIB = [
  {cat:'占位体', items:[
    ['block','方块占位体',1000,1000,'#a8b6c4',undefined,products.height({type:'block'})]
  ]},
  {cat:'电器', items:[
    ['track_socket_bull_gb50k','公牛 GB50K 轨道插座 · 500 mm＋3五孔 · 墨云灰',products.definition('track_socket_bull_gb50k').trackSocket.width,products.definition('track_socket_bull_gb50k').trackSocket.depth,'#4b4d4f',undefined,products.height({type:'track_socket_bull_gb50k'})],
    ['panel_bull_g12','86开关插座面板 · 公牛／小米（种类可选）',86,10,'#f5f5f2',undefined,86],
    ['panel_light_300x600','厨房平板灯 · 300×600 · 24W',300,600,'#f5f5f2',undefined,products.height({type:'panel_light_300x600'})],
    ['fan_airmate_fa18_x231','艾美特 小暴风 PRO FA18-X231 空气循环扇',300,300,'#eeeee9',undefined,products.height({type:'fan_airmate_fa18_x231'})],
    ['bath_heater_aopu_se2','奥普 SE2 风暖浴霸',300,600,'#f5f5f3',undefined,products.height({type:'bath_heater_aopu_se2'})],
    ['bath_heater_300x600','风暖浴霸 · 300×600通用占位',300,600,'#f5f5f0',undefined,products.height({type:'bath_heater_300x600'})],
    ["downlight_philips_dl269","飞利浦品焕筒灯 DL269",85,85,"#f4f4f0",undefined,45],
    ["downlight_labot_ip65_7w","拉伯塔 IP65防水筒灯 · 7W全白4000K",85,85,"#f4f4f0",undefined,45],
    ['heating_manifold','地暖分水器（路数可调）',products.definition('heating_manifold').manifold.width,products.definition('heating_manifold').manifold.depth,'#c6a258',undefined,products.height({type:'heating_manifold'})],
    ['electrical_box_strong','强电箱（尺寸自定）',300,120,'#eceeea',undefined,400],
    ['electrical_box_weak','弱电箱（尺寸自定）',400,120,'#eceeea',undefined,400],
    ["aquarium_mijia_2pro","米家智能鱼缸 2 Pro",505,292,"#191c20",0,products.height({type:"aquarium_mijia_2pro"})],
    ["stove_fotile_th36b","方太燃气灶 TH36B-T",750,440,"#111214",0,products.height({type:"stove_fotile_th36b"})],
    ["rangehood_fotile_03_jcd10ta","方太抽油烟机 03-JCD10TA（带出风管）",900,355,"#111214",0,515],
    ["rangehood_fotile_jcd10ta","方太抽油烟机 JCD10TA",900,350,"#111214",0,products.height({type:"rangehood_fotile_jcd10ta"})],
    ...countertopLibrary(false),
    ["stove","燃气灶",750,450,"#dcdcdc",2500],
    ["fridge","冰箱",700,700,"#dfe4e8",4000],
    ["washer_littleswan_tg10k60w","小天鹅洗衣机 TG10K60W · 10kg",595,560,"#f1f0ed",undefined,850],
    ["washer","洗衣机",600,600,"#e6ebee",2800,products.height({type:"washer"})],
    ["waterheater","电热水器",800,450,"#f4f4f2",1800],
    ["waterheater_flat","扁桶电热水器 60L",700,320,"#fafafa",0,products.height({type:"waterheater_flat"})],
    ["switch_tplink_sg1008d","TP-LINK TL-SG1008D · 8 口千兆交换机",158,100,"#46474d",undefined,25],
    ["router_xiaomi_ra80","小米 AX3000 路由器 · RA80",97,97,"#282b30",undefined,222],
    ["tv","65 寸电视",1450,80,"#1d1d1f",4500],
    ["tv","55 寸电视",1230,80,"#1d1d1f",3000],
    ["fridge","对开门冰箱",910,700,"#c9ced3",7000],
    ["fridge_french_drawer","纯平四门冰箱（双抽屉）",833,595,"#f1f0ed",0,products.height({type:"fridge_french_drawer"})],
    ["tv","75 寸电视",1660,80,"#1d1d1f",6000,935],
    ["tv","85 寸电视",1880,90,"#1d1d1f",8500,1060],
    ["tv","100 寸电视",2210,100,"#1d1d1f",15000,1245],
    ["aircon","柜机空调",500,380,"#f6f7f8",6500],
    ["aircon_midea_ultra_2hp","美的酷省电 Ultra 立式空调 · 2匹室内机",395,436,"#e5e7e8",0,products.height({type:"aircon_midea_ultra_2hp"})],
    ["acwall","挂机空调",900,250,"#f6f7f8",3200],
    ["acwall_midea_mxc3p","美的风尊三代 Pro 挂机 · 大1.5匹",870,199,"#f4f4f1",undefined,295],
    ["dishwasher","洗碗机",600,600,"#c9ced3",4500],
    ["dishwasher_mijia_countertop","米家台面洗碗机 · 5套",550,350,"#f4f3ef",0,products.height({type:"dishwasher_mijia_countertop"})],
    ["dryer","烘干机",600,600,"#e6ebee",3800,products.height({type:"dryer"})],
    ["filter_xiaoyuer_dbp10","小鱼儿轻松大白瓶 · 10 寸单联基础款（PP）",183,183,"#f3f3f1",undefined,345],
    ["water_purifier_mijia_1200g","米家净水器 2 · 1200G",163,445,"#f6f6f4",0,products.height({type:"water_purifier_mijia_1200g"})],
    ["tea_bar_mijia_pro","米家智能茶吧机 Pro 立式",315,310,"#eeefec",0,products.height({type:"tea_bar_mijia_pro"})],
    ["purifier","空气净化器",400,300,"#f4f4f2",2000],
    ["robot_p20max_tank","石头 P20 Max 水箱版套装",450,450,"#f5f6f5",0,450],
    ["robot_p20max_plumbed","石头 P20 Max 上下水版套装",381,475,"#f5f6f5",0,300],
    ["robot_p20max","石头 P20 Max 扫拖机器人",350,352,"#f5f6f5",0,79.8]
  ]},
  {cat:'厨房锅具',items:countertopLibrary(true)},
  {cat:'柜体', items:[
    ["balcony_plant_rack","阳台开放花架 · 下部猫砂位",1880,500,"#5b615a",undefined,1600],
    ["balcony_plant_rack_step","两层阶梯花架 · 后排浅台／下部开放",1160,550,"#b89b74",undefined,1300],
    ["art_glass_partition","艺术玻璃隔断",900,8,"#ffffff",undefined,products.height({type:"art_glass_partition"})],
    ["quartz_sill","石英石窗台板",1800,600,"#eeeae2",undefined,products.height({type:"quartz_sill"})],
    ["window_surround","木制窗套",1800,600,"#c49b70",undefined,products.height({type:"window_surround"})],
    ["pipebox","管道包覆柜",400,300,"#f3f1ec",0,products.height({type:"pipebox"})],
    ["cabinet","收纳柜",1000,450,"#f3f1ec",1800,1800,null,null,"storage"],
    ["nightstand","床头柜",450,400,"#e8dccb",600],
    ["wardrobe","衣柜",2000,600,"#efe6d8",4500],
    ["chest","六斗柜",1200,500,"#e8dccb",1800],
    ["bookshelf","书架",800,300,"#e2cfb4",900],
    ["bookshelf_yeswood_y00y06","源氏木语 Y00Y06045 · 五层转角书柜",450,450,"#c49b70",undefined,1900],
    ["bookshelf_yeswood_y00y06058","源氏木语 Y00Y06058 · 0.58m · 五层转角书柜",580,580,"#c49b70",undefined,1900],
    ["bookshelf_yeswood_y52y09","源氏木语 Y52Y09 · 750高六格书柜",1115,230,"#c49b70",undefined,750,null,null,'book-y52y09-low'],
    ["tvstand","电视柜",2400,400,"#e2cfb4",2200],
    ["shoecab","鞋柜",1000,350,"#efe6d8",1600],
    ["cabinet","餐边柜",1600,400,"#efe6d8",3200],
  ]},
  {cat:'床', items:[
    ["bed_yeswood_y83b33","源氏木语 Y83B33 悬浮箱体床 · 1.8米（原木色）",1840,2150,"#fff0db",undefined,products.height({type:"bed_yeswood_y83b33"})],
    ["bed_yeswood_y17b02","源氏木语 Y17B02 半夏床品组合 · 1.2米",1340,2120,"#fff1da",undefined,products.height({type:"bed_yeswood_y17b02"}),null,null,null,"y17b02-bedding"],
    ["bed_yeswood_y17b02","源氏木语 Y17B02 半夏樱桃木箱体床 · 1.2米",1260,2120,"#fff1da",undefined,products.height({type:"bed_yeswood_y17b02"})],
    ["bed_mattress_y17b02","半夏搭配床垫 · 米白 1.2米",1200,2000,"#e4dac7",undefined,products.height({type:"bed_mattress_y17b02"})],
    ["bed_duvet_y17b02","半夏搭配单人被 · 灰绿",1340,1590,"#95a188",undefined,products.height({type:"bed_duvet_y17b02"})],
    ["bed_duvet_y83b33","Y83B33 搭配被子 · 暖白",1940,1560,"#e2d8c5",undefined,products.height({type:"bed_duvet_y83b33"})],
    ["bed_pillow_atour_pro4","亚朵星球 深睡枕 Pro 4.0 · 岩溪蓝 10 cm",700,420,"#9fb6cd",undefined,products.height({type:"bed_pillow_atour_pro4"})],
    ["bed_pillow_y83b33","Y83B33 搭配枕头 · 米白",790,480,"#eadfcd",undefined,products.height({type:"bed_pillow_y83b33"})],
    ["bed_mattress_y83b33","Y83B33 搭配床垫 · 米白 1.8米",1800,2000,"#e4dac7",undefined,products.height({type:"bed_mattress_y83b33"})],
    ["bed","双人床 2.0m",2000,2200,"#c9d6df",4600],
    ["bed","双人床 1.8m",1800,2000,"#c9d6df",3800],
    ["bed","双人床 1.5m",1500,2000,"#d8c7dc",3000],
    ["bed","单人床",1200,2000,"#e8d5b5",1800],
    ["crib","婴儿床",1250,700,"#efe3d0",1200]
  ]},
  {cat:'沙发', items:[
    ["sofa_bed_yeswood_y107h03","源氏木语 Y107H03 沙发床 1.25米（梨白）",1250,838,"#c89d68",undefined,products.height({type:"sofa_bed_yeswood_y107h03"})],
    ["armchair_yeswood_berlin","源氏木语 柏林单人沙发椅（含腰枕）",710,850,"#bd915f",undefined,products.height({type:"armchair_yeswood_berlin"})],
    ["armchair_yeswood_y09hs","源氏木语 单人沙发椅（亚麻色）",725,900,"#be9465",undefined,products.height({type:"armchair_yeswood_y09hs"})],
    ["sofa_yeswood_cherry","源氏木语 樱桃木三人沙发 2.16m（梨白）",2160,892,"#eee9df",0,products.height({type:"sofa_yeswood_cherry"})],
    ["sofa_yeswood_cherry","源氏木语 樱桃木三人沙发 2.16m（灯芯绒松绿）",2160,892,"#53634b",0,products.height({type:"sofa_yeswood_cherry"}),null,null,null,null,{brand:'源氏木语/YESWOOD',model:'Y102H11 · 樱桃木 2.16 米三人位 · 灯芯绒松绿',sourceUrl:'https://www.hoihome.tw/SalePage/Index/11062200'}],
    ["sofa","三人沙发",2400,900,"#b7c4b0",5200],
    ["sofa","双人沙发",1700,880,"#c3cbd6",3600],
    ["cornersofa","转角沙发",2800,1700,"#b7c4b0",7800],
    ["armchair","单人沙发",850,850,"#d6b99a",1800],
    ["beanbag","懒人沙发",800,800,"#e0b98f",600],
    ["armchair","阅读椅",750,800,"#c9a98a",1600]
  ]},
  {cat:'桌 · 台', items:[
    ["coffeetable_yeswood_cherry","源氏木语 樱桃木茶几 · 1.2m（白色岩板）",1200,650,"#bd7846",0,products.height({type:"coffeetable_yeswood_cherry"})],
    ["tea_table_800","藤编移动茶台 · 80cm",800,400,"#68432e",0,products.height({type:"tea_table_800"})],
    ["dresser","梳妆台",1000,450,"#efe6d8",1500],
    ["desk_dl09_max","普格瑞司 DL09 Max · 电动升降桌",1400,650,"#c1a17c",undefined,745],
    ["desk","书桌",1200,600,"#e2cfb4",1200],
    ["coffeetable","茶几",1300,650,"#e8dccb",1500],
    ["roundtable","圆茶几",800,800,"#e2cfb4",1200],
    ["sidetable","边几",500,500,"#d9c3a3",500],
    ["sidetable_tmall_635382906309","双抽岩板边几 · 68cm",680,300,"#bd8e5d",undefined,612],
    ["table","餐桌",1400,800,"#e2cfb4",2400],
    ["table_folding_1100","源氏木语折叠餐桌 · 1100款",1100,1100,"#bd925f",0,760],
    ["table_folding_1200","源氏木语折叠餐桌 · 1200款",1200,1200,"#bd925f",0,760],
    ["table_folding_1300","源氏木语折叠餐桌 · 1300款",1305,1305,"#bd925f",0,760],
    ["table","六人餐桌",1800,900,"#d8c2a2",3600],
    ["roundtable","圆桌",1000,1000,"#e2cfb4",2200],
    ["island","岛台",1800,900,"#e9e5de",6800],
    ["island","大岛台",2400,1000,"#e9e5de",9800],
    ["desk","长书桌",1600,700,"#d8c2a2",2200]
  ]},
  {cat:'阳台柜', items:[
    ['counter','完整阳台洗衣柜',1340,630,'#f3f1ec',undefined,undefined,null,null,null,'laundry-area-left'],
    ['counter','基础洗衣机柜',1340,630,'#f3f1ec',undefined,undefined,null,null,null,'laundry-left'],
    ['ksink','阳台定制水槽（可设异形缺角）',600,500,'#e8e6df',undefined],
    ['ksink','阳台台上盆 · 圆角单盆',560,400,'#f5f4ef',undefined,undefined,undefined,undefined,undefined,'vessel-sink']
  ]},
  {cat:'厨房', items:[
    ["counter","橱柜台面",1600,600,"#e9e5de",6400],
    ["kitchenwall","厨房吊柜",800,350,"#e9e5de",undefined,700],
    ["ovencol","蒸烤箱高柜",600,600,"#efe6d8",9000]
  ]},
  {cat:'椅 · 凳', items:[
    ['stool_citylong_370','禧天龙 软包叠放方凳 · 37cm',370,370,'#eee9dc',undefined,467],
    ["bench_yeswood_oak","源氏木语 橡木软包换鞋凳 · 80cm",800,300,"#bd925f",0,products.height({type:"bench_yeswood_oak"})],
    ['chair_ikea_vihals','宜家 VIHALS 维哈斯折叠椅（白色／展开）',430,470,'#eeeee7',undefined,products.height({type:'chair_ikea_vihals'})],
    ['chair_ikea_vihals','宜家 VIHALS 维哈斯折叠椅（绿色）',430,470,'#74856b',undefined,products.height({type:'chair_ikea_vihals'}),null,null,null,null,{brand:'宜家/IKEA',model:'VIHALS 维哈斯 · 805.927.53 · 绿色',sourceUrl:'https://www.ikea.cn/cn/zh/p/vihals-folding-chair-green-80592753/'}],
    ['chair_yeswood_s05118','源氏木语 S05118 书椅（原木／奶茶色）',660,660,'#be9568',undefined,products.height({type:'chair_yeswood_s05118'})],
    ["chair","椅子",450,480,"#cfc6b8",400],
    ["chair","餐椅",450,480,"#cfc6b8",450],
    ["barstool","吧椅",420,420,"#6b5d4c",500],
    ["officechair","办公椅",620,620,"#4a4f55",1500],
    ["bench","换鞋凳",800,350,"#d9c9a8",600]
  ]},
  {cat:'卫浴 · 水槽', items:[
    ["vanity","浴室柜",800,500,"#eef1f3",2400],
    ["vanity","双盆浴室柜",1200,500,"#eef1f3",4200],
    ["ksink","水槽",800,450,"#e1e6ea",1500],
    ["sink_arrow_680","箭牌日式集渣水槽 · 680",680,450,"#85898a",0,products.height({type:'sink_arrow_680'})],
    ["sink_arrow_750","箭牌日式集渣水槽 · 750",750,450,"#85898a",0,products.height({type:'sink_arrow_750'})],
    ["toilet","马桶",400,700,"#ffffff",2200],
    ["shower","淋浴房",900,900,"#e4edf2",3500],
    ["shower_arrow_cream","箭牌 奶油白壁挂花洒 AE34129ZMKW-P2",420,515,"#eee7d8",0,products.height({type:"shower_arrow_cream"})],
    ["bathtub","浴缸",1600,750,"#eef3f6",4800]
  ]},
  {cat:'灯具', items:[
    ['cove_light','床头反射灯槽 · L2灯带方案占位',2000,45,'#f0f0eb',undefined,35],
    ['ceiling_light_mijia_l90','米家吸顶灯 L90',900,600,'#f5f5f2',undefined,60],
    ['ceiling_light_mijia_l60','米家吸顶灯 L60',600,600,'#f5f5f2',undefined,60],
    ['ceiling_light_mijia_d40','米家吸顶灯 D40',450,450,'#f5f5f2',undefined,60],
    ['ceiling_light_mijia_d30','米家吸顶灯 D30',350,350,'#f5f5f2',undefined,60],
    ['ceiling_light_mijia_d20','米家吸顶灯 D20',250,250,'#f5f5f2',undefined,60],
    ['surface_light','柔光吸顶灯 · 通用规划占位',600,400,'#f5f5f2',undefined,50],
    ['desk_lamp_mijia_pro','米家桌面学习灯 Pro · MJTD07YL',520,420,'#f5f5f2',undefined,470],
    ['night_light_mijia_4','米家夜灯 4 · MJYD06YL',93.4,41.1,'#f1f0ec',undefined,93.4],
    ["floorlamp","落地灯",450,450,"#3d3a34",600],
    ["pendant","吊灯",700,700,"#e8dfc8",900],
    ["pendant","餐厅吊灯",900,900,"#d9cdb2",1200]
  ]},
  {cat:'布艺', items:[
    ["baycushion","飘窗垫",520,1800,"#e7dccd",600],
    ["rug","地毯",2400,1700,"#d9cbb8",900],
    ["curtain","布帘",1000,180,"#c9d3da",null,2400],
    ["curtain_sheer","纱帘",1000,120,"#f4f1e8",null,2400],
    ["blind_venetian","百叶帘 · 可调叶片",1500,65,"#ded6c7",null,1800],
    ["blind_honeycomb","蜂巢帘 · 折叠升降",1500,60,"#ece3d5",null,1800],
    ["blind_zebra","日夜柔纱帘 · 斑马帘",1500,75,"#d5c5ab",null,1800],
    ["blind_bamboo","竹帘 · 卷收",1500,65,"#a88a5d",null,1800],
    ["blind_roller","卷帘 · 平面布",1500,75,"#d6d2c8",null,1800]
  ]},
  {cat:'装饰', items:[
    ["plant_clivia","君子兰 · 开花盆栽（布局估算）",600,450,"#264d25",undefined,650],
    ["plant_spider","金边吊兰 · 盆栽（布局估算）",450,450,"#477643",undefined,450],
    ["plant_peperomia","豆瓣绿 · 盆栽（布局估算）",400,400,"#477643",undefined,500],
    ["plant","绿植",500,500,"#a9c39b",200],
    ["plant","大绿植",700,700,"#9dbb8c",450],
    ["wallart","装饰画 横",1500,60,"#8a7a5e",800],
    ["wallart","装饰画 小",900,60,"#a08a66",400],
    ["mirror","穿衣镜",500,60,"#dfe6ea",500,1650]
  ]},
  {cat:'运动 · 乐器', items:[
    ["piano","立式钢琴",1500,600,"#1f1d1b",18000],
    ["treadmill","跑步机",800,1800,"#3a3a3c",3500]
  ]},
  {cat:'门 · 隔断', items:[
    ["pocketdoor_double","双侧口袋门隔断 · 布局草模",2800,160,"#c5b59d",undefined,2640],
    ["pocketdoor_triple","单侧三联动口袋门 · 布局草模",2800,220,"#c5b59d",undefined,2640],
    ["slidingdoor","双扇推拉门",1800,120,"#41474b",2800,2100],
    ["telescopicdoor20","2+0 同向联动门 · 超白玻璃",1800,products.definition('telescopicdoor20').telescopic.defaultDepth,"#41474b",0,2400],
    ["doubleslidingdoor","双联动推拉门",1800,90,"#41474b",0,2400],
    ["tripleslidingdoor","三联动推拉门",2400,90,"#41474b",4800,2400],
    ["tripleslidingwindow","三联动推拉窗",1800,90,"#41474b",0,1500]
  ]},
  {cat:'囤货用品', items:[
    ["trolley_ikea_raskog_large", "手推车 · 宜家大号拉斯克",350,450,"#747b6b",undefined,770],
    ["toilet_roll_heartlink_layer9", "心相印卷纸 · 9卷层（3层27卷）", 300, 300, "#f2f0e8",undefined,140],
    ["tissue_heartlink_layer6", "心相印抽纸 · 6包层（4层24包）", 420, 200, "#70a88f",undefined,50],
    ["beverage_can_330ml", "易拉罐 · 330ml标准罐", 66.2, 66.2, "#f1f2ed", undefined, 115.2],
    ["beverage_can_500ml", "易拉罐 · 500ml标准罐", 66, 66, "#f1f2ed", undefined, 168],
    ["storage_bin_shallow_large","收纳盒 · 懒角落浅柜 · 大号",200,210,"#eeefeb",undefined,150],
    ["storage_bin_deep_medium","收纳盒 · 懒角落深柜 · 中号",150,280,"#eeefeb",undefined,150],
    ["storage_bin_deep_large","收纳盒 · 懒角落深柜 · 大号",200,280,"#eeefeb",undefined,150],
    ["storage_bin_deeper_medium","收纳盒 · 懒角落加深 · 中号",150,350,"#eeefeb",undefined,150],
    ["storage_bin_deeper_large","收纳盒 · 懒角落加深 · 大号",200,350,"#eeefeb",undefined,150],
    ["storage_bin_ultradeep_medium","收纳盒 · 懒角落超深 · 中号",150,450,"#eeefeb",undefined,150],
    ["storage_bin_ultradeep_large","收纳盒 · 懒角落超深 · 大号",200,450,"#eeefeb",undefined,150],
    ["toolbox_shimoyama_9l", "工具收纳箱 · 霜山9L", 340, 240, "#e5e3db",undefined,180],
    ["toolbox_jiabangshou_390", "透明工具箱 · 佳帮手大号", 390, 270, "#e2e6e4",undefined,210],
    ["freeze_dry_bucket_meoof_6l", "冻干桶 · meoof 6L", 316, 309, "#e8e2d7",undefined,187],
    ["cat_food_myfoodie_2kg", "猫粮袋 · 2kg紫白参考", 260, 120, "#863478",undefined,400],
    ["wet_wipes_pack_170", "湿巾 · 170×110×70用户尺寸", 170, 110, "#8aafb6",undefined,70],
    ["toolbox_sata_95101", "世达95101工具箱 · 收起参考", 360, 150, "#205843",undefined,115],
    ["medicine_box_reference", "家用双层药箱 · 340×250×200参考", 340, 250, "#e7e4dc",undefined,200],
    ["toilet_paper_pack_reference", "整提卷纸 · 220×220×340估算", 220, 220, "#664895",undefined,340],
    ["tissue_pack_reference", "整提抽纸 · 330×120×200估算", 330, 120, "#2b9bb9",undefined,200],
  ]},
  {cat:'衣物', items:[
    ['garment_down_short_photo','短款羽绒服 · 优衣库照片厚片（尺寸估算）',720,110,'#202126',undefined,960],
    ['garment_down_long_photo','长款羽绒服 · 优衣库照片厚片（尺寸估算）',650,130,'#23252e',undefined,1260],
    ['garment_jacket_photo','秋季夹克 · 优衣库照片厚片（尺寸估算）',730,45,'#5d4b34',undefined,800],
  ]},
  {cat:'生活用品', items:[
    ["cat_tower_jd_10141711472484","猫爬架 · 通天柱套餐二",800,470,"#dfc79d",0,products.height({type:"cat_tower_jd_10141711472484"})],
    ["cat_tree","猫爬架 · 绿叶成荫围栏款",500,500,"#75a533",0,products.height({type:"cat_tree"})],
    ['pet_feeding_insert','定制喂食金属架＋米家2 · 抽拉补粮',550,330,'#71777b',undefined,470],
    ['pet_bowl_petstar_180','PETSTAR 猫水碗 · 180×65',180,180,'#f0dfb7',undefined,65],
    ['cat_litter_yanxuan_25kg','网易严选 猫砂2.5kg袋 · 250×220×80',250,220,'#eeede8',undefined,80],
    ["pet_feeder_mijia_2","米家智能宠物喂食器 2",220,324,"#efeee8",0,products.height({type:"pet_feeder_mijia_2"})],
    ["litter_box","封闭式猫砂盆",440,510,"#eeede5",0,products.height({type:"litter_box"})],
    ["dryingrack","晾衣架",1400,550,"#cfd6d9",500],
    ['crank_hotata_y024_2m','好太太 Y024 2米款 · 壁装手摇器',products.definition('crank_hotata_y024_2m').dryingCrank.width,products.definition('crank_hotata_y024_2m').dryingCrank.depth,'#e5d6ac',undefined,products.height({type:'crank_hotata_y024_2m'})],
    ...[['drying_rack_hotata_y024','2.4'],['drying_rack_hotata_y024_2m','2']].map(([type,length])=>{
      const rule=products.definition(type),{width,depth}=rule.dryingRack;
      return [type,`好太太手摇升降晾衣架 Y024 · 米粉${length}米四杆`,width,depth,'#e5d6ac',undefined,rule.height];
    })
  ]},
  {cat:'柜体搭建',items:[['cabinet','乐高式柜体 · 拖入组件搭建',600,450,'#f3f1ec',undefined,720,null,null,'builder']]},
];

const TYPE_PRICE = {};
LIB.forEach(c=>c.items.forEach(i=>TYPE_PRICE[i[0]]??=i[5]));

const retiredCurtains=[
    ["curtain","不透光布帘 2.4m",2400,180,"#c9d3da",null],
    ["curtain","不透光布帘 3m",3000,180,"#b9c4cc",null],
    ["curtain","单开窗帘 2.4m",2400,180,"#c9d3da",null,2400,null,"single"],
    ["curtain","双开窗帘 2.4m",2400,180,"#c9d3da",null,2400,null,"double"],
    ["curtain_mijia_3_pro","米家智能窗帘 3 Pro",2400,100,"#d6b99a",null,2400],
    ["curtain_mijia_3_pro_sheer","米家智能窗帘 3 Pro · 纱帘",2400,100,"#efe6d8",null,2400],
    ["curtain_sheer","半透光纱帘 · 双开",2400,120,"#f4f1e8",null,2400],
];
// Hidden historical specifications still serve placed items' price and size reset.
const retiredItems=[
 ...retiredCurtains,
 ["washer_littleswan_tg10k60w","小天鹅 TG10K60W · 10kg",595,560,"#f1f0ed",undefined,850],
 // Historical names keep their exact specifications and side when old projects look them up.
    ['counter','完整阳台洗衣区 · 左洗衣机',1340,630,'#f3f1ec',undefined,undefined,null,null,null,'laundry-area-left'],
    ['counter','完整阳台洗衣区 · 右洗衣机',1340,630,'#f3f1ec',undefined,undefined,null,null,null,'laundry-area-right'],
    ['counter','洗衣机柜 · 左洗衣机／右水槽',1340,630,'#f3f1ec',undefined,undefined,null,null,null,'laundry-left'],
    ['counter','洗衣机柜 · 水槽与设备空位',1340,630,'#f3f1ec',undefined,undefined,null,null,null,'laundry'],

 ...cabinets.templates.filter(t=>t[0]!=='storage').map(t=>['cabinet',t[1],t[2],t[3],'#f3f1ec',['corner90','tv-floor','entry-pegboard','entry-console','sideboard-wall','sideboard-fridge'].includes(t[0])?undefined:Math.round(t[2]*t[4]/1000),t[4],null,null,t[0]]),
 ['wardrobe','衣柜 2.4m',2400,600,'#efe6d8',5400],
 ['wardrobe','小衣柜',1200,550,'#efe6d8',2200],
 ['shoecab','玄关柜',1400,380,'#e6dccc',2600],
 ['cabinet','储物柜',1000,400,'#efe6d8',1500],
 ['bookshelf','大书架',1600,350,'#e2cfb4',2400]
];
const findItem=(type,name)=>LIB.flatMap(c=>c.items).find(i=>i[0]===type&&i[1]===name)||retiredItems.find(i=>i[0]===type&&i[1]===name)||null;
function assemblyMembers(it){
 const recipe=furnitureAssemblies.get(it?.[10]);
 return recipe?.map(({type,dy,mountHeight})=>{
  const member=LIB.find(group=>group.cat==='床').items.find(entry=>entry[0]===type&&!isAssemblyItem(entry));
  if(!member)throw Error('家具组合缺少单件库条目：'+type);
  return {item:member,dy,mountHeight};
 })??[];
}
// Browsing is a derived view: historical specifications and price precedence stay unchanged.
const categoryNames={'阳台柜':'洗衣 · 家政','厨房':'厨房橱柜','门 · 隔断':'门窗 · 隔断','生活用品':'宠物'};
const petTypes=new Set(['pet_feeding_insert','pet_bowl_petstar_180','cat_litter_yanxuan_25kg','aquarium_mijia_2pro','cat_tower_jd_10141711472484','cat_tree','pet_feeder_mijia_2','litter_box']);
function curtainCatalogAlias(type,name){
 const old=retiredCurtains.find(it=>it[1]===name&&(type===undefined||it[0]===type));
 if(!old)return null;
 const templateType=old[0]==='curtain_mijia_3_pro'?'curtain':old[0]==='curtain_mijia_3_pro_sheer'?'curtain_sheer':old[0];
 return LIB.find(group=>group.cat==='布艺').items.find(it=>it[0]===templateType);
}
function restoreFavoriteKey(key){
 let entry;
 try{entry=JSON.parse(key);}catch{return key;}
 const replacement=Array.isArray(entry)&&entry.length===2?curtainCatalogAlias(...entry):null;
 return replacement?itemKey(replacement):key;
}
function restoreRecentEntry(entry){
 if(!entry||entry.catalogId)return entry;
 const replacement=typeof entry==='string'?curtainCatalogAlias(undefined,entry):curtainCatalogAlias(entry.type,entry.name);
 return replacement?{type:replacement[0],name:replacement[1]}:entry;
}
const itemFabricEstimate=it=>products.curtainFabricEstimate({type:it[0],w:it[2]});
const itemPrice=it=>itemFabricEstimate(it)?.amount??it[5];
function browseLibrary(library=LIB){
 const groups=new Map();
 for(const c of library)for(const it of c.items){
  const cat=petTypes.has(it[0])?'宠物':it[0]==='dryingrack'?'洗衣 · 家政':categoryNames[c.cat]||c.cat;
  if(!groups.has(cat))groups.set(cat,[]);
  groups.get(cat).push(it);
 }
 // Keep the familiar category order, even when an early item moved to Pets.
 const order=new Set([...library.map(c=>categoryNames[c.cat]||c.cat),...groups.keys()]);
 return [...order].filter(cat=>groups.has(cat)).map(cat=>({cat,items:groups.get(cat)}));
}
// Navigation is a derived product taxonomy; source groups still serve legacy lookup.
const navigationGroups=[
 {id:'furniture',name:'家具',en:'Furniture',children:[['beds','床','Beds'],['sofas','沙发','Sofas'],['tables','桌台','Tables'],['seating','椅凳','Seating']]},
 {id:'cabinetry',name:'柜体',en:'Cabinetry',children:[['storage','收纳柜','Storage'],['custom','定制柜','Custom cabinets'],['vanity','浴室柜','Vanities'],['enclosures','窗套与包覆','Window lining & enclosures']]},
 {id:'appliances',name:'家电与设备',en:'Appliances',children:[['cooking','厨房电器','Kitchen appliances'],['laundry','洗烘设备','Washers & dryers'],['climate','空调与温控','Climate'],['living','生活电器','Home appliances'],['services','安装设备','Service equipment']]},
 {id:'decor',name:'软装与灯饰',en:'Decor & lighting',children:[['lighting','灯具','Lighting'],['textiles','窗饰与布艺','Textiles'],['accessories','绿植与装饰','Accessories']]},
 {id:'fixtures',name:'门窗与卫浴',en:'Doors & bathroom',children:[['openings','门窗隔断','Doors & windows'],['sanitary','卫浴器具','Bathroom fixtures'],['sinks','水槽与台盆','Sinks']]},
 {id:'other',name:'其他用品',en:'Other items',children:[['cookware','厨房锅具','Cookware'],['pets','宠物用品','Pets'],['leisure','运动与乐器','Sports & music'],['drying','晾晒用品','Drying racks'],['custom','我的家具','My items'],['general','其他','Other']]},
 {id:'auxiliary',name:'辅助工具',en:'Layout tools',children:[['blocks','占位体','Placeholders']]}
];
const navigationTypeGroups={
 'appliances/cooking':['stove','stove_fotile_th36b','rangehood_fotile_jcd10ta','rangehood_fotile_03_jcd10ta','fridge','fridge_french_drawer','dishwasher','dishwasher_mijia_countertop','filter_xiaoyuer_dbp10','water_purifier_mijia_1200g'],
 'appliances/laundry':['washer','washer_littleswan_tg10k60w','dryer'],
 'appliances/climate':['fan_airmate_fa18_x231','aircon','aircon_midea_ultra_2hp','acwall','acwall_midea_mxc3p','waterheater','waterheater_flat','bath_heater_aopu_se2','bath_heater_300x600'],
 'appliances/services':['track_socket_bull_gb50k','heating_manifold','electrical_box_strong','electrical_box_weak'],
 'decor/lighting':['ceiling_light_mijia_l90','ceiling_light_mijia_l60','ceiling_light_mijia_d40','ceiling_light_mijia_d30','ceiling_light_mijia_d20','cove_light','surface_light','desk_lamp_mijia_pro','night_light_mijia_4','floorlamp','pendant','panel_light_300x600','downlight_philips_dl269','downlight_labot_ip65_7w']
};
function navigationCategory(it,cat){
 if(it[7])return 'other/custom';
 const countertop=products.definition(it[0])?.countertop;
 if(countertop)return countertop.category||(countertop.cookware?'other/cookware':'appliances/cooking');
 if(it[0]==='block')return 'auxiliary/blocks';
 if(['pipebox','quartz_sill','window_surround','art_glass_partition'].includes(it[0]))return 'cabinetry/enclosures';
 if(it[0]==='vanity')return 'cabinetry/vanity';
 if(['counter','kitchenwall','ovencol'].includes(it[0]))return 'cabinetry/custom';
 if(['ksink','sink_arrow_680','sink_arrow_750'].includes(it[0]))return 'fixtures/sinks';
 if(it[0]==='dryingrack'||products.definition(it[0])?.dryingRack||products.definition(it[0])?.dryingCrank)return 'other/drying';
 for(const [id,types]of Object.entries(navigationTypeGroups))if(types.includes(it[0]))return id;
 return {'床':'furniture/beds','沙发':'furniture/sofas','桌 · 台':'furniture/tables','椅 · 凳':'furniture/seating','柜体':'cabinetry/storage','柜体搭建':'cabinetry/storage','电器':'appliances/living','灯具':'decor/lighting','布艺':'decor/textiles','装饰':'decor/accessories','门窗 · 隔断':'fixtures/openings','卫浴 · 水槽':'fixtures/sanitary','宠物':'other/pets','运动 · 乐器':'other/leisure'}[cat]||'other/general';
}
function navigation(library=browseLibrary()){
 const buckets=new Map();
 for(const c of library)for(const it of c.items){const id=navigationCategory(it,c.cat);if(!buckets.has(id))buckets.set(id,[]);buckets.get(id).push(it);}
 return navigationGroups.map(g=>({...g,children:g.children.map(([key,name,en])=>({id:g.id+'/'+key,name,en,items:buckets.get(g.id+'/'+key)||[]})).filter(c=>c.items.length)})).filter(g=>g.children.length);
}
const uses=[['living','客厅','Living'],['bedroom','卧室','Bedroom'],['dining','餐厅','Dining'],['study','书房','Study'],['kitchen','厨房','Kitchen'],['laundry','洗衣家政','Laundry'],['bathroom','卫浴','Bathroom'],['entry','玄关','Entry'],['pet','宠物','Pets']];
const useTypes={
 living:['art_glass_partition','quartz_sill','window_surround','sofa_bed_yeswood_y107h03','armchair_yeswood_berlin','armchair_yeswood_y09hs','sofa','sofa_yeswood_cherry','cornersofa','armchair','beanbag','coffeetable','coffeetable_yeswood_cherry','roundtable','sidetable','sidetable_tmall_635382906309','tea_table_800','switch_tplink_sg1008d','router_xiaomi_ra80','tea_bar_mijia_pro','tv','tvstand','aircon','aircon_midea_ultra_2hp','acwall','acwall_midea_mxc3p','purifier','plant','rug','floorlamp'],
 bedroom:['quartz_sill','window_surround','bed_yeswood_y83b33','bed_yeswood_y17b02','bed_mattress_y83b33','bed_mattress_y17b02','bed_pillow_atour_pro4','bed_pillow_y83b33','bed_duvet_y83b33','bed_duvet_y17b02','bed','crib','nightstand','wardrobe','chest','dresser','curtain','curtain_sheer','blind_venetian','blind_honeycomb','blind_zebra','blind_bamboo','blind_roller','mirror','acwall','acwall_midea_mxc3p'],
 dining:['chair_ikea_vihals','table','table_folding_1100','table_folding_1200','table_folding_1300','roundtable','chair','barstool','island','cabinet','pendant'],
 study:['chair_ikea_vihals','quartz_sill','window_surround','chair_yeswood_s05118','stool_citylong_370','desk','desk_dl09_max','chair','officechair','bookshelf','bookshelf_yeswood_y52y09','bookshelf_yeswood_y00y06','bookshelf_yeswood_y00y06058','armchair','floorlamp'],
 kitchen:[...countertopItems.filter(([,rule])=>!rule.countertop.category).map(([type])=>type),'panel_light_300x600','stove','stove_fotile_th36b','rangehood_fotile_jcd10ta','rangehood_fotile_03_jcd10ta','fridge','fridge_french_drawer','dishwasher','dishwasher_mijia_countertop','filter_xiaoyuer_dbp10','water_purifier_mijia_1200g','ksink','sink_arrow_680','sink_arrow_750','ovencol','kitchenwall','island'],
 laundry:['mini_washer_mijia_xhqb10mj103','water_heater_haier_ec8fa','iron_panasonic_ni_m150np_p','washer_littleswan_tg10k60w','washer','dryer','dryingrack','drying_rack_hotata_y024','drying_rack_hotata_y024_2m','crank_hotata_y024_2m','robot_p20max','robot_p20max_tank','robot_p20max_plumbed'],
 bathroom:['bath_heater_aopu_se2','bath_heater_300x600','vanity','toilet','shower','shower_arrow_cream','bathtub','waterheater','waterheater_flat'],
 entry:['electrical_box_strong','electrical_box_weak','shoecab','bench_yeswood_oak','bench','mirror'],pet:[...petTypes]
};
function itemUses(it){
 const result=uses.filter(([id])=>useTypes[id].includes(it[0])).map(([id])=>id);
 if(products.definition(it[0])?.garmentPhoto)result.push('bedroom','entry');
 if(products.definition(it[0])?.garden){if(!result.includes('living'))result.push('living');if(!result.includes('laundry'))result.push('laundry');}
 if(it[0]==='counter')result.push(String(it[10]||'').startsWith('laundry')?'laundry':'kitchen');
 if(it[0]==='ksink'&&LIB.find(c=>c.cat==='阳台柜').items.includes(it))result.push('laundry');
 return result;
}
const itemKey=it=>JSON.stringify(it[7]?['custom',it[7]]:[it[0],it[0]==='washer_littleswan_tg10k60w'&&it[1]==='小天鹅洗衣机 TG10K60W · 10kg'?'小天鹅 TG10K60W · 10kg':it[1]]);
function itemHeight(it){
 const f={type:it[0],name:it[1],w:it[2],d:it[3],h:it[6]};
 return products.height(f)??(cabinets.supported(f)?cabinets.height(f):undefined);
}
const itemIdentity=it=>it[11]??products.definition(it[0])?.identity;
function matches(it,{query='',maxWidth=0,maxDepth=0,use='all'}={},extra={}){
 const identity=itemIdentity(it)||{},itemUse=itemUses(it);
 const fields=[products.kind(it[0]),it[1],products.curtainDrive({type:it[0]})?'窗帘 帘体 单开窗帘 双开窗帘 curtain':null,...itemUse.map(id=>uses.find(u=>u[0]===id).slice(1).join(' ')),identity.brand,identity.model,extra.name,extra.brand,extra.model];
 return products.matchesSearch(fields,query)&&(!maxWidth||it[2]<=maxWidth)&&(!maxDepth||it[3]<=maxDepth)&&(use==='all'||itemUse.includes(use));
}
const api={restoreFavoriteKey,restoreRecentEntry,itemFabricEstimate,itemPrice,materials:MATS,library:LIB,typePrices:TYPE_PRICE,findItem,browseLibrary,navigation,uses,itemUses,itemKey,itemHeight,itemIdentity,matches,isAssemblyItem,assemblyMembers};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.FurnishCatalogData=api;
})(typeof globalThis!=='undefined'?globalThis:this);
