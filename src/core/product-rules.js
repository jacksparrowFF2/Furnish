/* Product capabilities shared by browser/Node. No DOM, storage or geometry engine. */
(function(root){
'use strict';
const numeric=(min,max,message)=>({min,max,message});
// Model capability limits; decorative panel thickness is not a fabrication requirement.
// Linear wooden drawer layout profile; clearances are model allowances, not runner specifications.
const cabinetDrawerBox=Object.freeze({sideClearance:10,bottomThickness:12,bottomLift:12,topGap:6,componentVersion:1});
const cabinetBackPanel=Object.freeze({min:0,max:50,default:18,componentVersion:1,validate(value){if(!Number.isFinite(value)||value<this.min||value>this.max)throw Error('背板厚度须为 '+this.min+'–'+this.max+' mm，0表示无背板');return value;}});
const cabinetBuilder=Object.freeze({
 sideHinge:Object.freeze({formatVersion:127,counts:Object.freeze([0,2,3,4]),defaultCount:2,inset:110,minHeight:320,minWidth:100,minThickness:15,maxThickness:24}),
 maxBoxes:24,maxComponents:100,snap:10,version:2,boxDimensions:{w:{min:150,max:3000,profileMax:6000},d:{min:150,profileMin:50,max:1200},h:{min:200,max:3200}},corner90:{version:2,formatVersion:93,outer:{min:300,max:1200,default:900},depth:{min:180,max:900},height:{min:400,max:1200,default:830},opening:{min:120},rail:{min:40,max:120},shelves:{max:8,minGap:40},defaults:{depthA:600,depthB:600,thickness:18,backThickness:18,plinth:100,hand:'left',panelMode:'one',top:'solid',railWidth:60,shelfMode:'one',shelfSetback:20,bodyColor:'#bc936b',base:'legs',shelves:[{id:'shelf1',bottom:450,removable:false}],door:{enabled:true,hardware:'layout',gap:1,jointGap:1,edgeGap:1,maxAngle:135,foldAngle:60,sequence:'fold-first',foldShare:.25,open:false,progress:0}}},nativeLaundry:{version:1,formatVersion:80},nativePlacement:{version:1,formatVersion:83,maxOffset:6000,maxBottom:20000,fields:['independent','mountHeight','x','enabled']},profiles:{sideExtrusionFormatVersion:95,version:2,formatVersion:82,maxParts:2000},deviceOpenings:{version:2,legacyDeviceDepthVersion:3},drawerAppearance:{formatVersion:89,handleRule:1,kinds:['drawers','drawerModule','slidingTop'],finishes:['solid','wood']},plinthAppearance:{formatVersion:88},worktop:{formatVersion:87,maxVertices:32,maxSpan:6000},placement:{alignments:['back','front','center','custom'],maxOffset:1200},editing:{minGap:40,minBay:100,minInnerHeight:100},drawers:{minHeight:60,maxHeight:500,maxLayers:10,maxLanes:8,defaultExtension:1},trim:{size:{min:1,max:100}},horizontal:{removableDefault:false,ghostOpacity:.25,removableKinds:['shelf','panel'],maxEdgeGap:20,shapeKeys:['extendLeft','extendRight','face','edgeGap']},openZone:{version:1,minHeight:40,doorDropMargin:1,light:{h:4,d:12,offset:10}},linear:{travel:.7,travelFormatVersion:104,sideLift:24,sideTop:40},splitDoor:{minHeight:60},foldDoor:{version:1,formatVersion:92,maxWidth:1200,maxAngle:180,maxFold:120,stepDegrees:1,sweepError:.02,contactTolerance:.05,defaultPrimary:300,defaultSecondary:180,defaultAngle:135,defaultFold:60,defaultShare:.25},multiDoor:{version:1,minSegments:1,maxSegments:12,minHeight:60},rail:{size:{min:16,max:40,default:25},endGap:{min:0,max:50,default:2}}});
// Explicit component hardware only. Old plinths keep their original solid base.
const cabinetService=Object.freeze({version:1,formatVersion:86,leg:{diameter:32,pad:50,edge:50,minHeight:40},plinth:{thickness:12,gap:2},vent:{columns:12,rows:3,slotWidth:45,slotHeight:6,gapX:12,gapY:8,maxHoles:240},innerTray:{height:60,topInset:18,gap:12,minHeight:30,maxHeight:120,wall:6,divider:4,cells:6}});
const woodVeneers=new Map((root.FurnishWoodVeneers??(typeof require==='function'?require('../data/wood-veneers.js'):[])).map(v=>[v.id,Object.freeze(v)]));
const cabinetSurfaces=Object.freeze([
 Object.freeze({id:'solid',name:'素色板'}),
 Object.freeze({id:'walnut',name:'胡桃木纹理（原版）'}),
 ...woodVeneers.values()
]);
function withCabinetBodySurface(f,surface){
 const next=JSON.parse(JSON.stringify(f)),target=next.kitchen??next.cabinet;
 if(!target||!cabinetAppearance.surfaces.includes(surface))throw Error('柜身饰面无效');
 const old=target.appearance;
 const hex=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(value)?value:fallback;
 target.appearance={...old,
  bodyColor:old?.bodyColor??hex(target.bodyColor,hex(f.color,'#bc936b')),
  frontColor:old?.frontColor??hex(f.color,'#e8dfd3'),
  bodySurface:surface};
 cabinetAppearance.validate(target.appearance);
 return next;
}
function requiresCabinetVeneer(value){
 if(!value||typeof value!=='object')return false;
 return woodVeneers.has(value.surface)||woodVeneers.has(value.bodySurface)||Object.values(value).some(requiresCabinetVeneer);
}
const cabinetAppearance=Object.freeze({formatVersion:96,plinthFormatVersion:98,veneerFormatVersion:99,options:cabinetSurfaces,veneer:id=>woodVeneers.get(id),requiresVeneer:requiresCabinetVeneer,withBodySurface:withCabinetBodySurface,frontKinds:['door','splitDoor','multiDoor','foldDoor','drawers','drawerModule','slidingTop'],surfaces:Object.freeze(cabinetSurfaces.map(s=>s.id)),componentKinds:['box','board','shelf','panel','divider','openZone','door','splitDoor','multiDoor','foldDoor','drawers','drawerModule','slidingTop','trim','topClosure','plinth'],validate(v){if(v===undefined)return;const object=v&&typeof v==='object'&&!Array.isArray(v),body=object&&['bodyColor','frontColor','bodySurface'].some(k=>Object.hasOwn(v,k));if(!object||Object.keys(v).some(k=>!['bodyColor','frontColor','bodySurface','plinth'].includes(k))||!body&&!v.plinth||body&&(!['bodyColor','frontColor'].every(k=>/^#[0-9a-f]{6}$/i.test(v[k]))||!this.surfaces.includes(v.bodySurface)))throw Error('柜体风格外观无效');if(v.plinth!==undefined){const p=v.plinth;if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['color','surface'].includes(k))||!/^#[0-9a-f]{6}$/i.test(p.color)||!this.surfaces.includes(p.surface))throw Error('踢脚外观无效');}return v;},withPlinth(f,value){const next=JSON.parse(JSON.stringify(f)),target=next.kitchen??next.cabinet;if(!target)throw Error('请选择柜体');if(value!==undefined)this.validate({plinth:value});const clear=v=>{if(!v||typeof v!=='object')return;if(v.appearance?.plinth){delete v.appearance.plinth;if(!Object.keys(v.appearance).length)delete v.appearance;}const B=root.FurnishCabinetBuilder||(typeof require==='function'?require('./cabinet-builder-core.js'):null);if(B?.isPlinth(v)){delete v.color;delete v.surface;}for(const [k,x]of Object.entries(v))if(k!=='profile')clear(x);};if(value!==undefined){clear(target);(target.appearance??={}).plinth=JSON.parse(JSON.stringify(value));}else if(target.appearance){delete target.appearance.plinth;if(!Object.keys(target.appearance).length)delete target.appearance;}return next;}});
const cabinetDetail=Object.freeze({plinthHeight:{min:0,max:250},inset:{min:0,max:300},shelfMinDepth:1,plinthInset:40});
const cabinetTiers=Object.freeze({minHeight:200,minDepth:150,maxDepth:1200,version:1});
const cabinetConstruction={modes:['shared','independent'],default:'shared',joints:['separate','shared'],endPanel:{min:0,max:50},minBoxWidth:150,stackedMinClearance:40};
// Layout profile, not a hardware specification. Rod axis is below its upper board.
const wardrobeHanging={template:'wardrobe-hanging',profile:25,endGap:2,topOffset:60,minGap:600};
const cabinetDoorLimits={min:1,max:180,sections:['storage','lower','upper','display','fridgeUpper'],maxLeaves:12};
const cabinetTopClosure={height:{min:0,max:300,default:50},doorGap:{min:0,max:50,default:10}};
// Software design range; width is the visible front strip, not board thickness.
const cabinetSideClosure={width:{min:1,max:300,default:50},sides:['left','right']};
const pegboardAssembly={parts:['upper','left','right','lower','displayShelves','hooks','light'],accessoryParts:['displayShelves','hooks','light'],legacyParts:['accessories'],structureParts:['upper','left','right','lower'],thickness:18,hatch:{modes:['manual','auto'],maxPanels:16,minWeb:20,margin:20,min:50,gap:2,angle:100,defaultWidth:400,defaultHeight:300,fitPadding:10,padding:{sides:['top','bottom','left','right'],min:0,max:100},maxRearGap:500,alignmentDegrees:1},holes:{diameter:9,minDiameter:2,maxDiameter:30,margin:30,pitch:40,maxCount:3000,maxAxis:200,minWeb:2},bottom:{min:0,max:20000}};
const kitchen=()=>root.FurnishKitchen||(typeof require==='function'?require('./kitchen-core.js'):null);
// Sample names follow the user's photos. Pitch/relief are visual estimates (mm),
// not supplier specifications; IOR 1.5 is a rendering approximation.
const artGlassPatterns={
 clear:{label:'超白透明（无花纹）',pitch:100,relief:0,roughness:.015},
 cube:{label:'水立方',pitch:120,relief:9,roughness:.035},
 reeded:{label:'大灯芯',pitch:8,relief:.7,roughness:.04},
 fluted:{label:'长虹',pitch:24,relief:2.0,roughness:.025},
 'silver-wave':{label:'银波纹',pitch:100,relief:5,roughness:.05},
 'water-wave':{label:'水波纹',pitch:130,relief:5,roughness:.09},
 ingot:{label:'金元宝',pitch:35,relief:2.5,roughness:.035},
 pear:{label:'香梨',pitch:48,relief:.28,roughness:.15},
 mist:{label:'银霞',pitch:75,relief:.7,roughness:.12},
 diamond:{label:'钻石',pitch:80,relief:1.15,roughness:.075}
};
// Layout labels describe the face. Product selection also distinguishes the switch mechanism.
const g12SwitchMechanisms=[
 ['single','单极','通断触点'],['double','双控','转换触点'],['intermediate','中途掣','中途开关']
];
const panelVariants=Object.freeze(Object.fromEntries([
 ...[['单','一'],['双','二'],['三','三'],['四','四']].flatMap(([count,legacyCount],i)=>
  g12SwitchMechanisms.slice(0,i<2?3:2).map(([mode,legacyListLabel,mechanism])=>[
   'switch'+(i+1)+'-'+mode,{label:count+'开开关',mechanism,legacyLabel:legacyCount+'位'+legacyListLabel,
    legacyListLabel,group:'开关类',control:'conventional',gangs:i+1}
  ])),
 ...[
  ['socket5','5孔插座','二三极连体',10],
  ['socket5-wide','宽版5孔插座','二三极宽体'],
  ['socket16','3孔插座','一位三极（16A）',16,'一位三极'],
  ['socket5-switch','5孔插座带开关','二三极＋双控开关',10,undefined,'转换触点'],
  ['socket16-switch','3孔插座带开关','三极＋单极开关',16],
  ['socket4','双2孔插座','二位二极连体'],
  ['socket5-separated','分体5孔插座','二极＋三极分体'],
  ['socket7','双2孔＋3孔插座','二位二极＋三极连体'],
  ['socket5-3usb','5孔插座带三口USB','二三极＋三位USB'],
  ['socket5-ac','5孔插座带双口USB（A+C）','二三极＋二位USB（A+C）']
 ].map(([id,name,legacyLabel,ratedAmps,legacyListLabel,mechanism])=>[id,{
  label:ratedAmps?name+'（'+ratedAmps+'A）':name,listLabel:name,legacyLabel,legacyListLabel,mechanism,
  group:'插座类',control:'conventional',ratedAmps
 }]),
 ['socket5-diagonal',{label:'10A斜五孔',listLabel:'斜五孔插座',legacyListLabel:'斜五孔',group:'插座类',control:'conventional',ratedAmps:10}],
 ...[['blank','白板'],['phone','一位电话'],['net5','一位电脑'],['net6','一位电脑（六类）'],['tv','一位电视'],['tv-push','插入式一分支电视'],['phone-net5','一位电话＋电脑'],['phone-net6','一位电话＋电脑（六类）'],['net5-double','二位电脑'],['net6-double','二位电脑（六类）'],['tv-net5','一位电脑＋电视'],['tv-net6','一位电脑＋电视（六类）']].map(([id,label])=>[id,{label,group:'信息类'}]),
 ...[['cable','出线孔'],['doorbell','一位带荧光门铃开关'],['bell','呼叫开关'],['nightlight','人体感应地脚灯']].map(([id,label])=>[id,{label,group:'电子类',...(id==='nightlight'?{control:'sensor'}:{})}])
]));
// Additional 86 variants share the legacy type; old G12 keys/defaults stay unchanged.
const xiaomiPanelVariants=Object.freeze(Object.fromEntries(['2','2pro'].flatMap(series=>[1,2,3].flatMap(gangs=>['white','grey'].map(color=>{
 const pro=series==='2pro',name='小米智能开关'+(pro?'2 Pro':'2'),finish=color==='white'?'白色':'深空灰';
 const label=name+' · '+['','单开','双开','三开'][gangs]+' · '+finish;
 return ['xiaomi-'+series+'-'+gangs+'-'+color,{label,listLabel:name+' · '+finish,group:name,control:'smart',series,gangs,color,depth:pro?5:7.9,totalDepth:pro?34.8:(gangs===3?34.7:30.7),brand:'小米/Xiaomi',model:name,sourceUrl:'https://item.jd.com/'+(pro?'100434281318':'100313419465')+'.html'}];
})))));
const wirelessPanelVariants=Object.fromEntries([
 ['white','白色','100197232066','#f5f5f3'],['grey','深空灰','100282401934','#414247']
].map(([color,finish,sku,faceColor])=>['xiaomi-wireless-2-'+color,{
 label:'小米智能无线开关（双开） · '+finish,listLabel:'小米智能无线开关 · '+finish,
 group:'小米智能无线开关',control:'smart',series:'wireless',gangs:2,color,faceColor,
 requiresWiring:false,depth:11,totalDepth:11,brand:'小米/Xiaomi',model:'XMWS01XS',
 sourceUrl:'https://item.m.jd.com/product/'+sku+'.html'
}]));
const panelOptions=Object.freeze({...panelVariants,...xiaomiPanelVariants,...wirelessPanelVariants,
 'xiaomi-screen-white':Object.freeze({
  label:'小米智能中控屏 · 白色',listLabel:'小米智能中控屏 · 白色',group:'小米智能中控屏',
  control:'smart',series:'screen',color:'white',requiresWiring:true,depth:12.4,totalDepth:39.4,
  brand:'小米/Xiaomi',model:'XMZHP02LM',sourceUrl:'https://item.jd.com/100224242369.html'
 })
});
// Series finish names from the official shop. Hex values are layout previews.
const g12Colors=Object.freeze([
 ['#f5f5f2','暮雪白'],['#adacaa','太空银'],['#c2a989','星辰金'],
 ['#b79a85','奶绒咖'],['#898784','丝绒灰'],['#ebe5d8','米绒白'],
 ['#f3ecd9','象牙白'],['#c9b58f','香槟金'],['#53565b','星空灰'],['#282a2d','皓钻黑']
].map(Object.freeze));
function panelSpec(f){const key=value(f,'panelVariant');return panelOptions[key];}
function panelProductLabel(spec){return spec.mechanism?spec.label+'（'+spec.mechanism+'）':spec.label;}
const panelActions=Object.freeze({formatVersion:112,cycleFormatVersion:113,supplyFormatVersion:128,maxActions:48,gestures:Object.freeze(['press','double','hold']),actions:Object.freeze(['toggle','on','off','open','close','cycle','supply']),lightActions:Object.freeze(['toggle','on','off'])});
function panelKeys(f){
 const spec=f&&!f.obj&&panelSpec(f);
 if(!spec?.gangs)return [];
 const labels=[[],['单键'],['左键','右键'],['左键','中键','右键'],['键 1','键 2','键 3','键 4']][spec.gangs];
 return labels.map((label,key)=>({key,label,gestures:spec.control==='smart'?panelActions.gestures:['press']}));
}
function wiredSwitch(f){
 return !!f&&family(f,'wall-panel')&&panelKeys(f).length>0&&panelSpec(f).requiresWiring!==false;
}
function retainedPanelActions(f,entries){
 const keys=panelKeys(f);
 return entries.filter(entry=>keys[entry.key]?.gestures.includes(entry.gesture)&&(entry.action!=='supply'||wiredSwitch(f)));
}
function panelActionTarget(f){
 if(!f||f.obj)return null;
 const def=definition(f);
 if(curtainDrive(f)?.mode==='electric'||supports(f,'coveringMotorized')&&value(f,'coveringMotorized')===true)return 'covering';
 return def?.downlight||def?.panelLight||def?.heaterLight||supports(f,'lightPreviewLevel')||['floorlamp','pendant'].includes(f.type)?'light':null;
}
function panelTargetActions(f){
 const target=panelActionTarget(f);
 return target==='light'?panelActions.lightActions:target==='covering'?['toggle','open','close','cycle']:[];
}
function panelColorPresets(f){return family(f,'wall-panel')&&!f.obj&&!panelSpec(f).series?g12Colors:[];}
function panelSpatialKey(f){
 const key=value(f,'panelVariant'),spec=panelSpec(f);
 if(spec.series)return key.replace(/-(white|grey)$/,'');
 return spec.group==='插座类'||key==='bell'?key+':recess-v2':key;
}
function editPanelVariant(f,key){
 key=validateField(f,'panelVariant',key);const old=panelSpec(f),spec=panelOptions[key],stock=old.depth||10;
 if(!old.series&&!spec.series)return keepPanelActions({...f,panelVariant:key});
 const metadata=spec.series?{brand:spec.brand,model:spec.model,sourceUrl:spec.sourceUrl}:{...types.panel_bull_g12.identity};
 // Preserve custom names, width/height, elevation and explicitly customized depths.
 const next={...f,panelVariant:key,...metadata,d:Math.abs(f.d-stock)<.001?(spec.depth||10):f.d,color:spec.faceColor??(spec.series?(spec.color==='white'?'#f5f5f3':'#535558'):'#f5f5f2')};
 return keepPanelActions(next);
}
function keepPanelActions(f){
 if(!supports(f,'networkPort'))delete f.networkPort;
 if(f.panelLinks!==undefined&&!supports(f,'panelLinks'))delete f.panelLinks;
 if(f.panelActions!==undefined){
  const kept=retainedPanelActions(f,f.panelActions);
  if(kept.length)f.panelActions=kept;
  else delete f.panelActions;
 }
 return f;
}
function applyPanelEdit(f,next){
 if(next.panelActions===undefined)delete f.panelActions;
 if(next.networkPort===undefined)delete f.networkPort;
 if(next.panelLinks===undefined)delete f.panelLinks;
 return Object.assign(f,next);
}
const fields={
 panelVariant:{values:Object.keys(panelOptions),message:'请选择有效的86面板种类'},
 networkPort:{boolean:true,formatVersion:125,message:'网络端口仅适用于出线孔，须为布尔值'},
 panelLinks:{formatVersion:115,message:'面板双控关联无效'},
 panelActions:{message:'面板按键配置无效'},
 inventoryArray:{message:'物品阵列参数无效'},
 paperArray:{message:'纸品阵列参数无效'},
 pose3D:{message:'三维姿态须为当前物品支持的单位四元数'},
 bottomPhysical:{boolean:true,message:'窗帘底部基准标记须为布尔值'},
 lightPreviewLevel:numeric(0,100,'预览亮度须为0–100%'),
 lightKelvin:{values:[2700,3000,4000],message:'灯带预览色温须为2700K、3000K或4000K'},
 bedLinensVisible:{boolean:true,message:'床的示意床品显示状态须为布尔值'},
 deskLampVisible:{boolean:true,message:'书桌装饰台灯显示状态须为布尔值'},
 petTrayOpen:{boolean:true,message:'喂食器抽拉状态须为布尔值'},
 foldingChairFolded:{boolean:true,message:'折叠椅状态须为展开或折叠'},
 artGlassPattern:{values:Object.keys(artGlassPatterns),message:'请选择有效的艺术玻璃花纹'},
 windowSurroundSides:{values:['three','four'],message:'木制窗套须为三面或四面'},
 windowSurroundThickness:numeric(1,100,'木制窗套板厚须为 1–100 mm'),
 rackLowerHeight:numeric(200,19000,'下层台面高度须为 200–19000 mm'),
 rackUpperDepth:numeric(100,3000,'上层深度须为 100–3000 mm'),
 rackPost:numeric(15,80,'立柱粗细须为 15–80 mm'),
 rackBoard:numeric(10,50,'层板厚度须为 10–50 mm'),
 rackSlatGap:numeric(0,25,'板条间隙须为 0–25 mm'),
 tvImage:{custom:true,message:'电视图片须为不超过 2 MB 的内嵌 PNG/JPEG 图片'},
 sofaBedOpen:{boolean:true,message:"沙发床展开状态无效"},
 stoolCount:{...numeric(1,12,'叠放数量须为 1–12 的整数'),integer:true},
 stoolPitch:numeric(50,200,'每把叠放增高须为 50–200 mm'),
 sideTableUpperOpen:{boolean:true,message:'边几上抽屉开合无效'},
 sideTableLowerOpen:{boolean:true,message:'边几下抽屉开合无效'},
 downlightWatts:{values:[5,7],message:"筒灯功率须为5W或7W"},
 downlightKelvin:{values:[3000,4000,6500],message:"筒灯色温须为3000K、4000K或6500K"},
 manifoldLengths:{custom:true,message:'上下排主管长度须分别为 55–10000 mm'},
 manifoldLoops:{...numeric(1,12,'分水器路数须为 1–12 的整数'),integer:true},
 pipeBoxShape:{values:['four','three','two'],message:'包管柜结构须为四面、三面或直角两面'},
 pipeBoxOpenSide:{values:['back','front','left','right'],message:'包管柜敞开面须为前、后、左或右面'},
 pipeBoxCorner:{values:['front-left','front-right','back-left','back-right'],message:'包管柜须保留两个相邻面'},
 pipeBoxThickness:numeric(1,100,'包管柜板厚须为 1–100 mm'),
 washerDoorSide:{values:['left','right'],message:'洗衣机开门方向须为向左或向右'},
 washerDoorAngle:numeric(0,110,'洗衣机圆门角度须为0–110度'),
 laundryHostId:{string:true,max:200,message:'洗衣机柜关联编号无效'},
 groupId:{string:true,max:200,message:'家具组编号须为 1–200 字的非空字符串'},
 fridgeLeftAngle:numeric(0,100,'冰箱左门角度须为0–100度'),
 fridgeRightAngle:numeric(0,100,'冰箱右门角度须为0–100度'),
 fridgeUpperExtension:numeric(0,1,'冰箱上抽屉行程比例须为0–1'),
 fridgeLowerExtension:numeric(0,1,'冰箱下抽屉行程比例须为0–1'),
 hoodPanelOpen:{boolean:true,message:'烟机面板开合设置无效'},
 dishwasherDoorOpen:{boolean:true,message:'洗碗机折叠门开合设置无效'},
 miniWasherLids:{values:['closed','left','right','both'],formatVersion:123,message:'迷你洗衣机顶盖状态无效'},
 teaBarUpperOpen:{boolean:true,message:'茶吧机上层柜门开合设置无效'},
 teaBarLowerOpen:{boolean:true,message:'茶吧机下层柜门开合设置无效'},
 foldingTablePose:{values:['round','single','capsule'],message:'折叠桌形态须为圆桌、单边收起或胶囊桌'},
 hoodGeometry:{custom:true,message:'烟机几何尺寸无效'},
 hobCutout:{custom:true,message:'灶具开孔尺寸无效'},
 kitchen:{custom:true,message:'厨房配置无效'},
 sinkNotch:{custom:true,message:'水槽缺角无效'},
 sinkStyle:{values:['inset','vessel'],message:'定制水槽样式须为嵌入盆或台上盆'},
 sinkBowlHeight:numeric(50,400,'盆体高度／深度须为 50–400 mm'),
 counterLink:{custom:true,message:'台面关联无效'},
 counterElevation:numeric(0,40000,'台面离地高度须为 0–40000 mm'),
 sinkDrain:{values:['arrow-ae59120-2'],formatVersion:122,message:'下水器型号无效'},
 sinkInstall:{values:['top','flush','under'],message:'水槽安装方式须为台上、台中或台下'},
 mountHeight:numeric(0,20000,'设备底部离地高度须为 0–20000 mm'),
 stackHeight:numeric(0,1000,'洗烘连接层高度须为 0–1000 mm'),
 showerMixerHeight:numeric(0,40000,'混水器中心离地高度须为 0–40000 mm'),
 showerRise:numeric(100,500,'花洒顶部调节段须为 100–500 mm'),
 showerHandAngle:numeric(0,35,'手持花洒角度须为 0–35°'),
 curtainMotorSide:{values:['left','right'],formatVersion:119,message:'电机安装侧须为左装或右装'},
 curtainFullness:{...numeric(1,Number.MAX_SAFE_INTEGER,'窗帘褶倍率须为不小于 1 的有效数字'),default:2,formatVersion:118},
 curtainPrices:{formatVersion:117,message:'窗帘分项单价须为 0–10000000 元'},
 curtainDrive:{formatVersion:116,message:'窗帘驱动配置无效'},
 curtainStyle:{values:['single','double'],message:'窗帘样式须为单开或双开'},
 curtainOpen:numeric(0,1,'窗帘收起比例须为 0–1'),
 curtainLeftOpen:numeric(0,1,'左帘收起比例须为 0–1'),
 curtainRightOpen:numeric(0,1,'右帘收起比例须为 0–1'),
 blindAngle:numeric(0,85,'百叶角度须为 0–85°'),
 coveringMotorized:{boolean:true,formatVersion:114,message:'电动升降设置无效'},
 shadeMode:{values:['day','night'],message:'柔纱帘调光须为日间或夜间'},
 slidingStackSide:{values:['left','right'],message:'收门方向须为左侧或右侧'},
 slidingOpen:{boolean:true,message:'门扇开合设置无效'},
 floorTrack:{boolean:true,message:'轨道设置无效'},
 slidingTrackOrder:{values:['leading-front','leading-back'],message:'活动扇所在侧须为靠正面或靠背面'},
 heaterSocket:{point:true,message:'热水器插座须有有效 X、Y 和 0–20000 mm 离地高度'}
};
const laundry={family:'laundry',actions:['alignLaundryBay'],height:850,anchor:'bottom',defaults:{mountHeight:0,stackHeight:20},fields:['mountHeight','stackHeight','laundryHostId'],create:['mountHeight']};
const surfaceMeasurement={wallContactTolerance:5};
const linkedSurfaceOffset={max:20000}; // Local module axes, mm; missing offsets retain centred placement.
const arrowSink={embedded:true,measureSurfaceBoundary:true,surfaceMeasurement,linkedSurfaceOffset,family:'arrow-sink',height:240,sink:{rimThickness:.8,nominalDepth:450,faucetRise:360,nominalInnerWidth:640},defaults:{counterElevation:860,sinkInstall:'top'},fields:['counterLink','counterElevation','sinkInstall','sinkDrain'],create:['counterElevation','sinkInstall']};
const doorPairing={values:['end','start'],default:'end',singleHinge:{values:['left','right'],default:'left'},layout:{values:['left','right','pair','paired'],maxLeaves:24}};
// Editable leaf widths are model dimensions, not hardware installation limits.
const doorWidths={minWidth:50,maxLeaves:24,gap:2};
const hobCutoutLimits={min:1,max:20000,moduleMargin:20};
const washer={...laundry,kind:'洗衣机',laundryKind:'washer',washerMotion:true,solidModel:{global:'FurnishWasherModel',module:'washer'},defaults:{...laundry.defaults,washerDoorAngle:0,washerDoorSide:'left'},fields:[...laundry.fields,'washerDoorAngle','washerDoorSide'],create:[...laundry.create,'washerDoorAngle','washerDoorSide']};
const foldingTable={solidModel:{global:'FurnishFoldingTableModel',module:'folding-table'},family:'folding-table',height:760,defaults:{foldingTablePose:'round'},fields:['foldingTablePose'],create:['foldingTablePose'],identity:{brand:'源氏木语/YESWOOD',model:'白蜡木原木色 · 象牙白岩板折叠餐桌',sourceUrl:'https://item.jd.com/10195288580856.html'}};
const electricalBox={family:'electrical-box',wallRecess:true,height:400,anchor:'bottom',defaults:{mountHeight:1200},fields:['mountHeight'],create:['mountHeight']};
// Generic made-to-measure covering assumptions, not a manufacturer's installation specification.
const covering={defaultFrontClearance:0,family:'window-covering',height:1800,anchor:'bottom',defaults:{mountHeight:900,curtainOpen:0},fields:['mountHeight','curtainOpen'],create:['mountHeight','curtainOpen'],solidModel:{global:'FurnishWindowCoveringModel',module:'window-covering',base:'mountHeight'}};
const curtainOpening=Object.freeze({formatVersion:111,sideFields:Object.freeze(['curtainLeftOpen','curtainRightOpen'])});
const mijiaCurtainMotor=Object.freeze({
 id:'mijia-3-pro',brand:'米家',
 references:{
  diagram:'assets/models/curtain-mijia-3-pro-motor/references/installation.jpg',
  dimensions:'assets/models/curtain-mijia-3-pro-motor/references/dimensions.jpg',
 },
 model:'米家智能窗帘 3 Pro · MJZNCL08LM',
 sourceUrl:'https://item.jd.com/100341996966.html',
 size:[111,93,59],minHeight:150,trackDepth:32,trackHeight:27,
 footprintMin:{w:300,d:59},styles:['double'],independent:true,assetId:'curtain_mijia_3_pro',trackSeat:15,
});
const mijiaCurtain3Motor=Object.freeze({
 id:'mijia-3',brand:'米家',model:'米家智能窗帘 3 · MJZNCL09LM',formatVersion:120,
 sourceUrl:'https://item.jd.com/100317270147.html',assetId:'curtain_mijia_3_motor',
 references:{dimensions:'assets/models/curtain-mijia-3-motor/references/dimensions.png',diagram:'assets/models/curtain-mijia-3-motor/references/installation.png'},
 size:[103,77,54],minHeight:120,trackDepth:26,trackHeight:24,trackSeat:10,
 footprintMin:{w:300,d:54},styles:['single','double'],
});
const curtainMotors=Object.freeze([mijiaCurtain3Motor,mijiaCurtainMotor]);
function curtainDrive(f){
 const spec=definition(f)?.covering;
 if(!spec?.soft||f.obj)return null;
 if(root.FurnishModelAssets&&!root.FurnishModelAssets.hasProject())return {mode:'manual'};
 return f.curtainDrive??(spec.motor?{mode:'electric',motor:mijiaCurtainMotor.id}:{mode:'manual'});
}
function curtainMotor(f){
 const drive=curtainDrive(f);
 return drive?.mode==='electric'?curtainMotors.find(motor=>motor.id===drive.motor)??null:null;
}
const curtainMotorLocalSide=f=>f?.curtainMotorSide??(curtainMotor(f)?'left':null);
const oppositeCurtainSide=side=>side==='left'?'right':'left';
function curtainMotorSide(f){
 const side=curtainMotorLocalSide(f);
 return side&&f.flip?oppositeCurtainSide(side):side;
}
function editCurtainMotorSide(f,side){
 if(side===null&&supports(f,'curtainMotorSide')){delete f.curtainMotorSide;return;}
 validateField(f,'curtainMotorSide',side);
 f.curtainMotorSide=f.flip?oppositeCurtainSide(side):side;
}
const curtainPriceLabels=Object.freeze({fabric:'帘体',track:'轨道',motor:'电机（含轨道）'});
const curtainPurchaseComponents=Object.freeze({manual:Object.freeze(['fabric','track']),electric:Object.freeze(['fabric','motor'])});
const curtainPurchaseKeys=f=>curtainPurchaseComponents[curtainDrive(f)?.mode]??[];
const legacyCurtain=f=>!!definition(f)?.covering?.motor;
const curtainFabricRates=Object.freeze({cloth:55,sheer:30});
function curtainFabricEstimate(f){
 if(!curtainDrive(f)||!Number.isFinite(f.w)||f.w<=0)return null;
 const rate=curtainFabricRates[definition(f).covering.kind],trackMeters=f.w/1000;
 const fullness=value(f,'curtainFullness'),meters=Number((trackMeters*fullness).toPrecision(15));
 return {trackMeters,fullness,meters,rate,amount:Math.round(f.w*fullness*rate/10)/100};
}
function curtainPriceKey(f,component){
 return component==='fabric'&&!legacyCurtain(f)||component==='motor'&&legacyCurtain(f)&&curtainMotor(f)===mijiaCurtainMotor?'price':component;
}
function editCurtainPrice(f,component,price){
 if(!curtainPurchaseKeys(f).includes(component))throw Error('该窗帘采购分项已变更');
 const key=curtainPriceKey(f,component);
 if(price!==null&&(!Number.isFinite(price)||price<0||price>1e7))throw Error(fields.curtainPrices.message);
 if(key==='price'){
  if(price===null)delete f.price;
  else f.price=price;
  return;
 }
 const prices={...f.curtainPrices};
 if(price===null)delete prices[key];
 else prices[key]=price;
 if(Object.keys(prices).length)f.curtainPrices=prices;
 else delete f.curtainPrices;
}
function editCurtainDrive(f,drive){
 const next={...f,curtainDrive:validateField(f,'curtainDrive',drive)};
 if(next.curtainDrive.mode==='manual')delete next.curtainMotorSide;
 if(!curtainMotor(next)?.independent)for(const key of curtainOpening.sideFields)delete next[key];
 const previous=curtainDrive(f);
 if(previous.motor!==next.curtainDrive.motor||previous.label!==next.curtainDrive.label){
  const {motor,...prices}=next.curtainPrices||{};
  if(Object.keys(prices).length)next.curtainPrices=prices;
  else delete next.curtainPrices;
 }
 validate(next);
 if(!curtainMotor(next)?.independent)for(const key of curtainOpening.sideFields)delete f[key];
 f.curtainDrive=next.curtainDrive;
 if(next.curtainDrive.mode==='manual')delete f.curtainMotorSide;
 if(next.curtainPrices)f.curtainPrices=next.curtainPrices;
 else delete f.curtainPrices;
}
function mijiaCurtain(kind,fabric){
 return {
  ...covering,kind,height:2400,defaults:{mountHeight:0,curtainOpen:0,curtainStyle:'double'},
  fields:[...covering.fields,'curtainStyle','curtainDrive'],
  footprintMin:mijiaCurtainMotor.footprintMin,clearanceReview:'missing',
  solidModel:{...covering.solidModel,geometryVersion:1},
  covering:{kind:fabric,soft:true,motor:{size:mijiaCurtainMotor.size,minHeight:mijiaCurtainMotor.minHeight,trackDepth:mijiaCurtainMotor.trackDepth,trackHeight:mijiaCurtainMotor.trackHeight}},
  identity:{brand:'米家',model:'米家智能窗帘 3 Pro · MJZNCL08LM',sourceUrl:'https://item.jd.com/100341996966.html'},
 };
}
const coverSpecs={head:50,hem:14,cellPitch:30,slatPitch:38,slatThickness:1.5,band:90,bambooPitch:10,sheet:1};
function mijiaCeiling(model,asset,global,lumens,sourceUrl){
 const round=model.startsWith('D');
 return {kind:'吸顶灯',family:'surface-light',height:60,anchor:'bottom',defaultFrontClearance:0,
  defaults:{mountHeight:2500,lightPreviewLevel:100},fields:['mountHeight','lightPreviewLevel'],create:['mountHeight'],
  solidModel:{global:'FurnishBathHeaterModel',module:'bath-heater',geometryVersion:1},
  ...(!round?{}:{planShape:{exponent:1,segments:64}}),
  panelLight:{asset,global,color:'#fff1dc',previewCandela:lumens/Math.PI,round},
  identity:{brand:'小米/米家',model,sourceUrl}};
}
function hotataRack(length,width,sku,asset){
 const dryingRack={width,depth:530,raisedHeight:460,maxDrop:1500,rowSpacing:450,seatSpacing:1600,seatDiameter:80,asset};
 return {kind:'手摇晾衣架',family:'manual-drying-rack',height:dryingRack.raisedHeight,anchor:'bottom',floorPassageAbove:2100,
  defaultFrontClearance:0,defaults:{mountHeight:2180},fields:['mountHeight'],create:['mountHeight'],dryingRack,
  solidModel:{global:'FurnishDryingRackModel',module:'drying-rack',geometryVersion:1},
  identity:{brand:'好太太/Hotata',model:`Y024 · 米粉${length}米 · 四杆`,sourceUrl:`https://item.jd.com/${sku}.html`}};
}
const hotataCrank={width:96,depth:64,height:160,pivotHeight:112,lineExitHeight:158,lineExitDepth:-23};
const types={
 bed:{defaults:{bedLinensVisible:true},fields:['bedLinensVisible']},
 bed_mattress_y83b33:{kind:'床垫',family:'bed-linen',bedAsset:'mattress-y83b33',assetGlobal:'FurnishY83B33MattressAsset',height:220,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishYeswoodBedModel',module:'bed-yeswood-y83b33',geometryVersion:2}},
 bed_pillow_y83b33:{kind:'枕头',family:'bed-linen',bedAsset:'pillow-y83b33',assetGlobal:'FurnishY83B33PillowAsset',height:140,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishYeswoodBedModel',module:'bed-yeswood-y83b33',geometryVersion:2}},
 bed_pillow_atour_pro4:{kind:'枕头',family:'bed-linen',bedAsset:'pillow-atour-pro4',assetGlobal:'FurnishAtourPro4PillowAsset',height:100,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],identity:{brand:'亚朵星球',model:'深睡枕 Pro 4.0 · 岩溪蓝 10 cm',sourceUrl:'https://item.jd.com/100385738150.html'},solidModel:{global:'FurnishYeswoodBedModel',module:'bed-yeswood-y83b33',geometryVersion:1}},
 bed_duvet_y83b33:{kind:'被子',family:'bed-linen',bedAsset:'duvet-y83b33',assetGlobal:'FurnishY83B33DuvetAsset',height:245,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishYeswoodBedModel',module:'bed-yeswood-y83b33',geometryVersion:2}},
 bed_mattress_y17b02:{kind:'床垫',family:'bed-linen',bedAsset:'mattress-y17b02',assetGlobal:'FurnishY17B02MattressAsset',height:160,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishYeswoodBedModel',module:'bed-yeswood-y83b33',geometryVersion:1}},
 bed_duvet_y17b02:{kind:'被子',family:'bed-linen',bedAsset:'duvet-y17b02',assetGlobal:'FurnishY17B02DuvetAsset',height:185,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishYeswoodBedModel',module:'bed-yeswood-y83b33',geometryVersion:1}},
 bed_yeswood_y17b02:{kind:'床',family:'yeswood-storage-bed',bedAsset:'bed-yeswood-y17b02',assetGlobal:'FurnishY17B02BlenderAsset',height:1000,anchor:'bottom',defaultFrontClearance:0,
  defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],
  identity:{brand:'源氏木语',model:'Y17B02 · 半夏樱桃木箱体床 1.2 × 2.0 米',sourceUrl:'https://item.taobao.com/item.htm?id=600871898009'},
  solidModel:{global:'FurnishYeswoodBedModel',module:'bed-yeswood-y83b33',geometryVersion:1}},
 bed_yeswood_y83b33:{kind:'床',family:'yeswood-storage-bed',height:917,anchor:'bottom',defaultFrontClearance:0,
  defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],
  identity:{brand:'源氏木语',model:'Y83B33180TV1',sourceUrl:'https://item.jd.com/100044602286.html?pcdk=MG4r60Y2ibeWxq_vo-JHkagkgWIlqGNJ52dg6jGhCaw%3D.M8AW.sbc1'},
  solidModel:{global:'FurnishYeswoodBedModel',module:'bed-yeswood-y83b33',geometryVersion:3}},
 desk_dl09_max:{
  kind:'电动升降桌',family:'lift-desk',height:745,anchor:'bottom',defaultFrontClearance:0,
  defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],
  liftDesk:{minHeight:625,maxHeight:1275,minWidth:1200,maxWidth:1800,minDepth:600,maxDepth:800},
  solidModel:{global:'FurnishLiftDeskModel',module:'lift-desk',geometryVersion:2},
  identity:{brand:'普格瑞司',model:'DL09 Max · 白色椭圆三节双电机架配原木色桌板',sourceUrl:'https://detail.tmall.com/item.htm?id=941314958141&skuId=6210922458174'}
 },
 desk:{defaults:{deskLampVisible:true},fields:['deskLampVisible'],deskDecoration:{formatVersion:90}},
 track_socket_bull_gb50k:{
  kind:'轨道插座',family:'track-socket',height:94,anchor:'bottom',clearanceReview:'missing',
  footprintMin:{w:20,d:2},defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],
  panelLine:['公牛 GN-GB50K','BULL GN-GB50K'],
  trackSocket:{control:'conventional',width:500,depth:36,railDepth:13.9,moduleDiameter:68,moduleCenters:[-60,60,180],label:'500 mm轨道 · 三个五孔'},
  solidModel:{global:'FurnishBullGB50KModel',module:'track-socket-bull-gb50k',geometryVersion:1},
  identity:{brand:'公牛/BULL',model:'GN-GB50K · 墨云灰 · 50厘米＋3个五孔',sourceUrl:'https://item.jd.com/100396204646.html'}
 },
 panel_bull_g12:{kind:'86开关插座面板',family:'wall-panel',panelLine:['公牛 G12','BULL G12'],clearanceReview:'missing',height:86,anchor:'bottom',footprintMin:{w:20,d:2},defaultFrontClearance:0,defaults:{mountHeight:0,panelVariant:'socket5-diagonal',networkPort:false},fields:['mountHeight','panelVariant'],create:['mountHeight','panelVariant'],nightLight:{variant:'nightlight',part:'diffuser',color:'#ffe2aa',previewCandela:.6,reach:1800},solidModel:{global:'FurnishPanelBullG12Model',module:'panel-bull-g12',geometryVersion:1},identity:{brand:'公牛/BULL',model:'G12 · 暮雪白 · 86型面板',sourceUrl:'https://item.jd.com/100071863715.html'}},
 art_glass_partition:{kind:'玻璃隔断',family:'art-glass',height:2400,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0,artGlassPattern:'fluted'},fields:['mountHeight','artGlassPattern'],create:['mountHeight','artGlassPattern'],glass:{minWidth:100,minDepth:3,maxDepth:30,minHeight:100,maxSize:6000},solidModel:{global:'FurnishArtGlassModel',module:'art-glass',geometryVersion:1}},
 drying_rack_hotata_y024:hotataRack('2.4',2444,'100220349957','FurnishHotataY024Asset'),
 drying_rack_hotata_y024_2m:hotataRack('2',2030,'100294066834','FurnishHotataY024TwoMetreAsset'),
 crank_hotata_y024_2m:{kind:'壁装手摇器',family:'manual-drying-rack-crank',height:hotataCrank.height,anchor:'bottom',
  defaultFrontClearance:0,defaults:{mountHeight:838},fields:['mountHeight'],create:['mountHeight'],dryingCrank:hotataCrank,
  solidModel:{global:'FurnishDryingRackModel',module:'drying-rack',geometryVersion:1},
  identity:{brand:'好太太/Hotata',model:'Y024 · 米粉2米 · 随机手摇器',sourceUrl:'https://item.jd.com/100294066834.html'}},
 balcony_plant_rack:{kind:'置物架',height:1600,defaultFrontClearance:0,garden:{kind:'rack',post:30,board:20,minWidth:600,minDepth:200,minHeight:800},solidModel:{global:'FurnishBalconyGardenModel',module:'balcony-garden',geometryVersion:1}},
 balcony_plant_rack_step:{kind:'置物架',height:1300,defaultFrontClearance:0,defaults:{rackLowerHeight:800,rackUpperDepth:300,rackPost:30,rackBoard:20,rackSlatGap:8},fields:['rackLowerHeight','rackUpperDepth','rackPost','rackBoard','rackSlatGap'],create:['rackLowerHeight','rackUpperDepth','rackPost','rackBoard','rackSlatGap'],garden:{kind:'rack',stepped:true,minWidth:600,minDepth:400,minHeight:1000},solidModel:{global:'FurnishBalconyGardenModel',module:'balcony-garden',geometryVersion:1}},
 plant_clivia:{kind:'绿植',height:650,anchor:'bottom',defaultFrontClearance:0,garden:{kind:'clivia',potDiameter:260,potHeight:230},defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishBalconyGardenModel',module:'balcony-garden',geometryVersion:2}},
 plant_spider:{kind:'绿植',height:450,anchor:'bottom',defaultFrontClearance:0,garden:{kind:'spider',potDiameter:180,potHeight:170},defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishBalconyGardenModel',module:'balcony-garden',geometryVersion:2}},
 plant_peperomia:{kind:'绿植',height:500,anchor:'bottom',defaultFrontClearance:0,garden:{kind:'peperomia',potDiameter:160,potHeight:150},defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishBalconyGardenModel',module:'balcony-garden',geometryVersion:2}},
 tv:{fields:['tvImage'],tvScreen:{maxInputBytes:20*1024*1024,maxDataLength:2*1024*1024,maxWidth:1600,maxHeight:900,maxSourcePixels:40e6}},
 sofa_bed_yeswood_y107h03:{height:770,family:"sofa-bed",sofaBedProfile:"y107h03",defaults:{sofaBedOpen:false},fields:["sofaBedOpen"],create:["sofaBedOpen"],sofaBedMotion:{size:[1250,770,838],foldLength:590,fixedPadDepth:760,padThickness:50,bedBase:250},solidModel:{global:"FurnishSofaBedModel",module:"sofa-bed",version:3},identity:{brand:"源氏木语/YESWOOD",model:"Y107H03 · 1.25米 · 山毛榉原木色 / 梨白",sourceUrl:"https://item.jd.com/10222453768218.html?pcdk=tYm4zPuxlfwfMDJGKB3FpmsLp6UaRNDrZfrEncvYAtvwb3VqGIj8y7DNuXVth1_2.rQ4a.tlbT"}},
 stool_citylong_370:{defaultFrontClearance:0,height:467,anchor:'bottom',family:'stack-stool',defaults:{mountHeight:0,stoolCount:1,stoolPitch:70},fields:['stoolCount','stoolPitch','mountHeight'],create:['stoolCount','stoolPitch','mountHeight'],solidModel:{global:'FurnishStackStoolModel',module:'stack-stool'},identity:{brand:'禧天龙/CITYLONG',model:'软包高凳 · 370×370×467 mm（型号未确认）'}},
 chair_ikea_vihals:{kind:'椅子',height:800,envelope:f=>{const l=(root.FurnishFoldingChair||require('./folding-chair-core.js')).layout(f),bottom=value(f,'mountHeight');return [bottom,bottom+l.height];},defaultFrontClearance:0,family:'folding-chair',foldingChairProfile:'vihals',defaults:{foldingChairFolded:false,mountHeight:0},fields:['foldingChairFolded','mountHeight'],create:['foldingChairFolded','mountHeight'],foldingChairMotion:{mainPivot:[0,0,180],rearPivot:[0,548.5,-68.5],seatPivot:[0,430,-115],mainAngle:27,rearAngle:-16,seatAngle:-90,seatDrop:80,foldedNominal:[430,880,90]},solidModel:{global:'FurnishFoldingChairModel',module:'folding-chair',geometryVersion:2},identity:{brand:'宜家/IKEA',model:'VIHALS 维哈斯 · 905.927.38 · 白色',sourceUrl:'https://item.jd.com/10167132712534.html'}},
 chair_yeswood_s05118:{height:840,family:'lounge-chair',armchairProfile:'s05118',solidModel:{global:'FurnishArmchairModel',module:'armchair',geometryVersion:2},identity:{brand:'源氏木语/YESWOOD',model:'S05118 · 白蜡木原木色／奶茶色 · 660×660×840',sourceUrl:'https://item.jd.com/10115482828125.html'}},
 armchair_yeswood_berlin:{height:845,family:'lounge-chair',armchairProfile:'berlin',solidModel:{global:'FurnishArmchairModel',module:'armchair'},identity:{brand:'源氏木语/YESWOOD',model:'柏林休闲沙发椅 · 米色 · 710×850×845'}},
 armchair_yeswood_y09hs:{height:905,armchairProfile:'original',family:'lounge-chair',solidModel:{global:'FurnishArmchairModel',module:'armchair'},identity:{brand:'源氏木语/YESWOOD',model:'单人沙发椅 · 亚麻色 · 725×900×905',sourceUrl:'https://detail.tmall.com/item.htm?id=1013742104698&mi_id=0000YOu__P7FO1Od4DVMBOKIdVmXewhzkN4eAYmXTAOn9nU&skuId=6131810120970&spm=tbpc.boughtlist.suborder_itemtitle.1.24b02e8dUKATHx'}},
 sidetable_tmall_635382906309:{defaultFrontClearance:0,family:'side-table',sideTable:{minWidth:500,minDepth:180,minHeight:560,stone:11,post:42.5,upperClearance:185,travel:220},height:612,defaults:{sideTableUpperOpen:false,sideTableLowerOpen:false},fields:['sideTableUpperOpen','sideTableLowerOpen'],create:['sideTableUpperOpen','sideTableLowerOpen'],solidModel:{global:'FurnishSideTableModel',module:'side-table'},identity:{model:'双抽岩板边几 · 680×300×612',sourceUrl:'https://detail.tmall.com/item.htm?abbucket=0&id=635382906309&mi_id=0000n64ioooJG8d3oTuI_3sSR6yl6NubVt7Jui-6QXW-OA4&rn=1d72a6e371179b1c55984da266deb1b9&skuId=5776584417656&spm=a1z10.3-b-s.w4011-14781637738.244.629a5884FD6Y30'}},
 curtain_mijia_3_pro:mijiaCurtain('布帘','cloth'),
 curtain_mijia_3_pro_sheer:mijiaCurtain('纱帘','sheer'),
 curtain_sheer:{...covering,height:2400,defaults:{mountHeight:0,curtainOpen:0,curtainStyle:'double'},fields:[...covering.fields,'curtainStyle','curtainDrive'],create:[...covering.create,'curtainStyle'],solidModel:undefined,covering:{kind:'sheer',soft:true}},
 blind_venetian:{...covering,defaults:{...covering.defaults,blindAngle:85,coveringMotorized:false},fields:[...covering.fields,'blindAngle','coveringMotorized'],create:[...covering.create,'blindAngle'],covering:{kind:'venetian'}},
 blind_honeycomb:{...covering,covering:{kind:'honeycomb'}},
 blind_zebra:{...covering,defaults:{...covering.defaults,shadeMode:'day'},fields:[...covering.fields,'shadeMode'],create:[...covering.create,'shadeMode'],covering:{kind:'zebra'}},
 blind_bamboo:{...covering,covering:{kind:'bamboo'}},
 blind_roller:{...covering,covering:{kind:'roller'}},
 pocketdoor_double:{family:'pocket-door',height:2640,defaults:{slidingOpen:true},fields:['slidingOpen'],create:['slidingOpen'],solidModel:{global:'FurnishSlidingOpeningModel',module:'sliding-opening'},pocket:{minWidth:1600,minDepth:120,minHeight:1800,skin:18,leaf:40,end:30,overlap:20,head:300,bottom:10,reserve:100}},
 pocketdoor_triple:{family:'pocket-door',height:2640,defaults:{slidingOpen:true,slidingStackSide:'left'},fields:['slidingOpen','slidingStackSide'],create:['slidingOpen','slidingStackSide'],solidModel:{global:'FurnishSlidingOpeningModel',module:'sliding-opening'},pocket:{panels:3,minWidth:2000,minDepth:200,minHeight:1800,skin:18,leaf:40,end:30,overlap:20,head:300,bottom:10,reserve:120,laneGap:10}},
 bookshelf_yeswood_y00y06:{height:1900,defaultFrontClearance:0,family:'corner-bookcase',cornerBookcase:{thickness:20,base:30,levels:5,armRatio:250/450,minWidth:150,minDepth:150,minHeight:300},solidModel:{global:'FurnishCornerBookcaseModel',module:'corner-bookcase'},identity:{brand:'源氏木语/YESWOOD',model:'Y00Y06045 · 五层转角书柜',sourceUrl:'https://item.jd.com/100093046007.html'}},
 bookshelf_yeswood_y00y06058:{height:1900,defaultFrontClearance:0,family:'corner-bookcase',cornerBookcase:{profile:'580',width:580,depth:580,thickness:20,base:30,levels:5,armRatio:250/450,minWidth:150,minDepth:150,minHeight:300},solidModel:{global:'FurnishCornerBookcaseModel',module:'corner-bookcase'},identity:{brand:'源氏木语/YESWOOD',model:'Y00Y06058 · 五层转角书柜',sourceUrl:'https://item.jd.com/100093046001.html'}},
 bookshelf_yeswood_y52y09:{height:750,bookcase:{template:'book-y52y09-low',width:1115,depth:230,thickness:18,edgeRadius:6},identity:{brand:'源氏木语/YESWOOD',model:'Y52Y09 · 三列两层 · 无底框',sourceUrl:'https://item.jd.com/100266639340.html'}},
 acwall_midea_mxc3p:{kind:'壁挂空调',family:'wall-aircon',wallAirconProfile:'mxc3p',floorPassageAbove:2100,height:295,anchor:'bottom',defaultFrontClearance:0,clearanceReview:'missing',defaults:{mountHeight:2200},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishMideaWallAirconModel',module:'acwall-midea',geometryVersion:1},identity:{brand:'美的/Midea',model:'风尊三代 Pro · 大1.5匹 · KFR-35GW/MXC3P',sourceUrl:'https://item.jd.com/100328209650.html'}},
 desk_lamp_mijia_pro:{kind:'阅读台灯',family:'desk-light',height:470,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0,lightPreviewLevel:100},fields:['mountHeight','lightPreviewLevel'],create:['mountHeight'],solidModel:{global:'FurnishDeskLampModel',module:'desk-lamp'},deskLight:{color:'#fff1dc',kelvin:4000,previewCandela:120,faces:[{part:'diffuser-left',center:[-143,435.7,167],width:226,depth:44},{part:'diffuser-right',center:[143,435.7,167],width:226,depth:44}],baseCenter:[0,-130.5],baseSize:[213,159]},identity:{brand:'小米/米家',model:'桌面学习灯 Pro · MJTD07YL · 白色',sourceUrl:'https://item.jd.com/100118995289.html'}},
 night_light_mijia_4:{kind:'壁装小夜灯',family:'night-light',height:93.4,anchor:'bottom',footprintMin:{w:50,d:10},clearanceReview:'missing',defaultFrontClearance:0,defaults:{mountHeight:300,lightPreviewLevel:100},fields:['mountHeight','lightPreviewLevel'],create:['mountHeight'],solidModel:{global:'FurnishMijiaNightLight4Model',module:'night-light-mijia-4'},mijiaNightLight:{color:'#ffbd80',kelvin:2800,lumens:15},identity:{brand:'米家',model:'MJYD06YL · 白色',sourceUrl:'https://item.jd.com/100416720136.html'}},
 cove_light:{kind:'床头反射灯槽',family:'cove-light',height:35,anchor:'bottom',defaultFrontClearance:0,footprintMin:{w:100,d:25},defaults:{mountHeight:1250,lightPreviewLevel:30,lightKelvin:3000},fields:['mountHeight','lightPreviewLevel','lightKelvin'],create:['mountHeight','lightPreviewLevel','lightKelvin'],solidModel:{global:'FurnishCoveLightModel',module:'cove-light',geometryVersion:1},coveLight:{formatVersion:91,wall:1.5,minHeight:20,stripWidth:10,emitterHeight:6,previewCandelaPerM:100,colors:{2700:'#ffd1a0',3000:'#ffdbb3',4000:'#ffe7ce'}}},
 ceiling_light_mijia_l90:mijiaCeiling('L90','mijia-ceiling-l90','FurnishMijiaCeilingL90',8000,'https://www.mi.com/shop/buy/detail?product_id=22566'),
 ceiling_light_mijia_l60:mijiaCeiling('L60','mijia-ceiling-l60','FurnishMijiaCeilingL60',5000,'https://www.mi.com/shop/buy/detail?product_id=22569'),
 ceiling_light_mijia_d40:mijiaCeiling('D40','mijia-ceiling-d40','FurnishMijiaCeilingD40',3000,'https://www.mi.com/tw/product/xiaomi-smart-ceiling-light-d40/specs/'),
 ceiling_light_mijia_d30:mijiaCeiling('D30','mijia-ceiling-d30','FurnishMijiaCeilingD30',1700,'https://www.mi.com/hk/product/xiaomi-smart-ceiling-light-d30/specs/'),
 ceiling_light_mijia_d20:mijiaCeiling('D20','mijia-ceiling-d20','FurnishMijiaCeilingD20',900,'https://www.mi.com/tw/product/xiaomi-smart-ceiling-light-d20/specs/'),
 surface_light:{kind:'柔光吸顶灯',family:'surface-light',clearanceReview:'missing',height:50,anchor:'bottom',footprintMin:{w:60,d:40},defaultFrontClearance:0,defaults:{mountHeight:2500,lightPreviewLevel:100},fields:['mountHeight','lightPreviewLevel'],create:['mountHeight'],solidModel:{global:'FurnishBathHeaterModel',module:'bath-heater'},panelLight:{frame:5,color:'#fff1dc',previewCandela:100,referenceArea:240000,columns:1,rows:1,bounceCandela:4,bounceDrop:900,bounceReach:4000}},
 panel_light_300x600:{family:'ceiling-panel-device',clearanceReview:'missing',height:35,anchor:'bottom',defaults:{mountHeight:2500},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishBathHeaterModel',module:'bath-heater'},ceilingPanel:{width:300,length:600,rim:2,alignment:.1},panelLight:{watts:24,frame:3,color:'#fff4e4',previewCandela:60,columns:2,rows:3,bounceCandela:3,bounceDrop:900,bounceReach:4000}},
 fan_airmate_fa18_x231:{kind:'空气循环扇',clearanceReview:'missing',height:1100,anchor:'bottom',defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],circulator:{referenceHeight:1100,baseHeight:38,headBottom:586,segment:274,presets:[552,826,1100]},defaultFrontClearance:0,solidModel:{global:'FurnishCirculatorModel',module:'circulator',geometryVersion:2},identity:{brand:'艾美特/AIRMATE',model:'小暴风 PRO FA18-X231',sourceUrl:'https://item.jd.com/100324618104.html'}},
 bath_heater_aopu_se2:{family:'ceiling-panel-device',clearanceReview:'missing',height:112,anchor:'bottom',defaults:{mountHeight:2500},fields:['mountHeight'],create:['mountHeight'],identity:{brand:'奥普/AUPU',model:'SE2'},heaterLight:{part:'diffuser',color:'#fff1dc',previewCandela:60},factoryController:{name:'原厂无线面板',otherFunctions:'换气／取暖'},solidModel:{global:'FurnishBathHeaterModel',module:'bath-heater'},ceilingPanel:{width:300,length:600,rim:2,alignment:.1,profile:'se2',bodyHeight:110,minCeilingDrop:130}},
 bath_heater_300x600:{family:'ceiling-panel-device',clearanceReview:'missing',height:180,anchor:'bottom',defaults:{mountHeight:2500},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishBathHeaterModel',module:'bath-heater'},ceilingPanel:{width:300,length:600,rim:2,alignment:.1}},
 downlight_labot_ip65_7w:{kind:'防水筒灯',family:'downlight',clearanceReview:'missing',height:45,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:2500},fields:['mountHeight'],create:['mountHeight'],planShape:{exponent:1,segments:64},solidModel:{global:'FurnishDownlightModel',module:'downlight',geometryVersion:1},downlight:{asset:'downlight-labot-ip65',diameter:85,rim:2,cutout:77.5,cutoutMin:75,cutoutMax:80,watts:7,kelvin:4000,lumens:null,previewLumens:500,beam:100,color:'#ffd1a3',emitterRadius:24.8,emitterHeight:30},identity:{brand:'拉伯塔/LABOT',model:'IP65防水筒灯 · 7W全白4000K · JD10087901407535',sourceUrl:'https://item.jd.com/10087901407535.html'}},
 downlight_philips_dl269:{family:"downlight",clearanceReview:"missing",height:45,anchor:"bottom",defaults:{mountHeight:2500,downlightWatts:5,downlightKelvin:4000},fields:["mountHeight","downlightWatts","downlightKelvin"],create:["mountHeight","downlightWatts","downlightKelvin"],planShape:{exponent:1,segments:64},downlight:{diameter:85,rim:2,cutout:76.5,cutoutMin:75,cutoutMax:78,lumens:380,kelvin:4000,watts:5,beam:100,flux:{5:{3000:360,4000:380,6500:380},7:{3000:480,4000:500,6500:500}},colors:{3000:"#ffb16e",4000:"#ffd1a3",6500:"#fffafe"}},identity:{brand:"飞利浦/PHILIPS",model:"品焕 DL269"}},
 heating_manifold:{wallFinishOpening:'rectangle',rearService:true,solidModel:{global:'FurnishManifoldModel',module:'manifold'},family:'heating-manifold',height:600,anchor:'bottom',defaults:{mountHeight:0,manifoldLoops:5},fields:['mountHeight','manifoldLoops','manifoldLengths'],create:['mountHeight','manifoldLoops','manifoldLengths'],manifold:{width:800,depth:180,pitch:50,endWidth:150,minLeft:100,minRun:55,maxLeft:10000,minHeight:400,minDepth:80}},
 electrical_box_strong:{...electricalBox},electrical_box_weak:{...electricalBox},
 bench_yeswood_oak:{solidModel:{global:'FurnishShoeBenchModel',module:'shoe-bench'},family:'shoe-bench',height:450,envelope:()=>[0,450],identity:{brand:'源氏木语/YESWOOD',model:'橡木软包换鞋凳 · 80cm'}},
 coffeetable_yeswood_cherry:{solidModel:{global:'FurnishCherryCoffeeTableModel',module:'cherry-coffee-table'},family:'coffee-table',height:450,envelope:()=>[0,450],identity:{brand:'源氏木语/YESWOOD',model:'樱桃木茶几 · 1.2米白色岩板面'}},
 aircon_midea_ultra_2hp:{family:'floor-aircon',height:1856,envelope:()=>[0,1856],planShape:{kind:'superellipse',exponent:.7,segments:96,bodyWidth:383,bodyDepth:424,label:{x:-135,width:16,offset:3},rear:{width:220,z:-213.5,referenceWidth:395,referenceDepth:436},version:1},clearanceReview:'missing',identity:{brand:'美的/Midea',model:'KFR-51LW/N8KS1-1U'}},
 tea_table_800:{solidModel:{global:'FurnishTeaTableModel',module:'tea-table'},family:'tea-table',height:720,teaTable:{cabinetHeight:720,accessoryTop:897},envelope:()=>[0,720]},
 tea_bar_mijia_pro:{solidModel:{global:'FurnishTeaBarModel',module:'tea-bar'},family:'tea-bar',height:1155,envelope:()=>[0,1155],defaults:{teaBarUpperOpen:false,teaBarLowerOpen:false},fields:['teaBarUpperOpen','teaBarLowerOpen'],create:['teaBarUpperOpen','teaBarLowerOpen'],teaBar:{width:315,depth:310,height:1155,hingeX:-147.5,front:146,thickness:14,angle:100,bottle:{diameter:270,height:500,neckDiameter:55,neckHeight:80,bottom:36,z:0,capHeight:14,adapterHeight:22},doors:[{section:'upper',key:'teaBarUpperOpen',bottom:601.5,top:809},{section:'lower',key:'teaBarLowerOpen',bottom:17,top:600}]},identity:{brand:'米家/Mijia',model:'智能茶吧机 Pro 立式'}},
 beverage_can_330ml:{"kind":"330ml易拉罐","family":"storage-supply","storageSupply":"beverage-can-330","storageSupplyRevision":2,"height":115.2,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"module":"storage-supply","geometryVersion":1,"global":"FurnishStorageSupplyModel"},"identity":{"brand":"","model":"330ml标准罐 · Ø66.2×115.2 · 闭罐通用外观","sourceUrl":"https://www.hanacans.com/aluminum-can-body"}},
 beverage_can_500ml:{"kind":"500ml易拉罐","family":"storage-supply","storageSupply":"beverage-can-500","storageSupplyRevision":2,"height":168,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"module":"storage-supply","geometryVersion":1,"global":"FurnishStorageSupplyModel"},"identity":{"brand":"","model":"500ml标准罐 · Ø66×168 · 闭罐通用外观","sourceUrl":"https://www.hanacans.com/aluminum-can-body"}},
 trolley_ikea_raskog_large:{"kind":"宜家大号拉斯克手推车","family":"storage-supply","storageSupply":"trolley-ikea-raskog-large","storageSupplyRevision":2,"height":770,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"IKEA/宜家","model":"RÅSKOG · 305.916.66 · 350×450×770","sourceUrl":"https://www.ikea.cn/cn/zh/p/raskog-la-si-ke-shou-tui-che-hui-lu-se-30591666/"}},
 toolbox_shimoyama_9l:{"kind":"霜山9L工具收纳箱","family":"storage-supply","storageSupply":"toolbox-shimoyama-9l","storageSupplyRevision":2,"height":180,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":2},"identity":{"brand":"霜山/SHIMOYAMA","model":"9L · 340×240×180 · 闭盖提手放平","sourceUrl":"https://item.jd.com/10192952050315.html"}},
 toolbox_jiabangshou_390:{"kind":"佳帮手透明工具箱","family":"storage-supply","storageSupply":"toolbox-jiabangshou-390","storageSupplyRevision":2,"height":210,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"佳帮手","model":"大号390×270×210 · 空箱闭盖参考","sourceUrl":"https://item.jd.com/100359220602.html"}},
 toolbox_sata_95101:{"kind":"世达95101工具箱","family":"storage-supply","storageSupply":"storage-toolbox","height":115,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"世达/SATA","model":"95101 · 360×150×115 · 静态收起参考","sourceUrl":"https://item.jd.com/100024900561.html"}},
 medicine_box_reference:{"kind":"家用双层药箱","family":"storage-supply","storageSupply":"medicine-box","height":200,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"","model":"双层大号340×250×200 · 不透明结构示意","sourceUrl":"https://item.jd.com/10234345780237.html"}},
 toilet_paper_pack_reference:{"kind":"整提卷纸","family":"storage-supply","storageSupply":"toilet-paper-pack","height":340,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"","model":"12卷排列示意 · 高340参考、宽深估算","sourceUrl":"https://www.xiaohongshu.com/search_result/67076b09000000001902ecbb?xsec_token=AB9V66ek8x0EioYIN56MWrDw7q5aMQhYQIvIqEGotPigc=&xsec_source="}},
 tissue_pack_reference:{"kind":"整提抽纸","family":"storage-supply","storageSupply":"tissue-pack","height":200,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"","model":"6包排列示意 · 高200参考、宽深估算","sourceUrl":"https://www.xiaohongshu.com/search_result/67076b09000000001902ecbb?xsec_token=AB9V66ek8x0EioYIN56MWrDw7q5aMQhYQIvIqEGotPigc=&xsec_source="}},
 toilet_roll_heartlink_layer9:{"kind":"心相印卷纸","family":"storage-supply","storageSupply":"heartlink-roll-layer","storageSupplyRevision":2,"height":140,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":2},"identity":{"brand":"心相印","model":"用户确认单卷Ø100×140；9卷层／三层27卷，不含外箱","sourceUrl":""}},
 tissue_heartlink_layer6:{"kind":"心相印抽纸","family":"storage-supply","storageSupply":"heartlink-tissue-layer","storageSupplyRevision":2,"height":50,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"心相印","model":"用户确认单包140×100×50；6包层／四层24包，不含外箱","sourceUrl":""}},
 cat_food_myfoodie_2kg:{"kind":"2kg猫粮袋","family":"storage-supply","storageSupply":"cat-food-2kg","storageSupplyRevision":2,"height":400,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"麦富迪（外观参考）","model":"2kg紫白夹心粮参考；通用袋尺寸260×400+120","sourceUrl":""}},
 freeze_dry_bucket_meoof_6l:{"kind":"6L冻干桶","family":"storage-supply","storageSupply":"freeze-dry-bucket-6l","storageSupplyRevision":2,"height":187,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"meoof（图示）","model":"6L升级款 · 316×309×187 · 闭盖参考","sourceUrl":"https://item.jd.com/100200386205.html"}},
 wet_wipes_pack_170:{"kind":"湿巾","family":"storage-supply","storageSupply":"wet-wipes-pack","storageSupplyRevision":2,"height":70,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"","model":"用户确认170×110×70；闭盖包装示意，品牌型号未知","sourceUrl":""}},
 pet_feeding_insert:{kind:'喂食金属架',family:'feeding-insert',height:470,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0,petTrayOpen:false},fields:['mountHeight','petTrayOpen'],create:['mountHeight','petTrayOpen'],feedingFrame:{tube:20,wall:1.5,plate:2,trayWidth:230,trayTop:32,feeder:{w:220,d:324,h:370},minWidth:550,maxWidth:1200,minDepth:330,maxDepth:800,minHeight:450,maxHeight:1000},solidModel:{global:'FurnishPetFeedingFrameModel',module:'pet-feeding-frame',geometryVersion:1},identity:{model:'定制落地金属架＋米家2喂食器 · 结构布局草案'}},
 pet_bowl_petstar_180:{kind:'猫水碗',family:'pet-supply',petSupply:'bowl',height:65,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishPetSupplyModel',module:'pet-supply',geometryVersion:1},identity:{brand:'PETSTAR',model:'不锈钢水碗 · 图示直径180×高65',sourceUrl:'https://item.jd.com/100173178564.html'}},
 cat_litter_yanxuan_25kg:{kind:'猫砂包装',family:'pet-supply',petSupply:'bag',height:80,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishPetSupplyModel',module:'pet-supply',geometryVersion:2},identity:{brand:'网易严选',model:'四合一混合猫砂2.5kg · 250×220×80用户尺寸',sourceUrl:'https://item.jd.com/100015934864.html'}},
 pet_feeder_mijia_2:{solidModel:{global:'FurnishPetFeederModel',module:'pet-feeder'},family:'pet-feeder',height:370,envelope:()=>[0,370],identity:{brand:'米家/Mijia',model:'智能宠物喂食器 2'}},
 switch_tplink_sg1008d:{kind:'网络交换机',family:'network-switch',height:25,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],networkJacks:{count:8,pitch:14.4,center:13.5},solidModel:{global:'FurnishSG1008DModel',module:'switch-sg1008d',geometryVersion:1}},
 router_xiaomi_ra80:{kind:'路由器',family:'router',height:222,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishRouterRA80Model',module:'router-ra80',geometryVersion:1}},
 cat_tower_jd_10141711472484:{kind:'猫爬架',family:'pet-cat-tree',height:2400,solidModel:{global:'FurnishCatTowerModel',module:'cat-tower',geometryVersion:1},catTower:{minHeight:2100,maxHeight:2750,fixedHeight:1980,topAssembly:100,referenceHeight:2400,topParts:['spring-washer','pressure-spring','top-disc-lower','top-disc-middle','top-disc','ceiling-pad']},identity:{model:'通天柱·套餐二',sourceUrl:'https://item.jd.com/10141711472484.html'}},
 cat_tree:{solidModel:{global:'FurnishCatTreeModel',module:'cat-tree'},family:'pet-cat-tree',height:1430,envelope:()=>[0,1430]},
 litter_box:{family:'pet-litter-box',height:400,envelope:()=>[0,400]},
 block:{family:'placeholder',height:1000,anchor:'bottom',defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight']},
 quartz_sill:{family:'window-lining',defaultFrontClearance:0,height:20,anchor:'bottom',defaults:{mountHeight:600},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishWindowLiningModel',module:'window-lining'},windowLining:{kind:'stone',minWidth:50,minDepth:20,minHeight:10,maxSize:20000}},
 window_surround:{family:'window-lining',defaultFrontClearance:0,height:1600,anchor:'bottom',defaults:{mountHeight:620,windowSurroundSides:'four',windowSurroundThickness:18},fields:['mountHeight','windowSurroundSides','windowSurroundThickness'],create:['mountHeight','windowSurroundSides','windowSurroundThickness'],solidModel:{global:'FurnishWindowLiningModel',module:'window-lining'},windowLining:{kind:'wood',minWidth:50,minDepth:20,minHeight:50,maxSize:20000}},
 pipebox:{family:'pipe-box',height:2400,anchor:'bottom',defaults:{mountHeight:0,pipeBoxThickness:18,pipeBoxShape:'three',pipeBoxOpenSide:'back',pipeBoxCorner:'front-left'},fields:['mountHeight','pipeBoxThickness','pipeBoxShape','pipeBoxOpenSide','pipeBoxCorner'],create:['mountHeight','pipeBoxThickness','pipeBoxShape']},
 table_folding_1100:{...foldingTable,folding:{diameter:1100,closedDepth:740,singleDepth:920,top:32,leg:75,apron:120}},
 table_folding_1200:{...foldingTable,folding:{diameter:1200,closedDepth:793,singleDepth:996.5,top:32,leg:75,apron:120}},
 table_folding_1300:{...foldingTable,folding:{diameter:1305,closedDepth:848,singleDepth:1075,top:32,leg:75,apron:120}},
 sink_arrow_680:{...arrowSink,identity:{brand:'ARROW/箭牌',model:'AE5568459G23-YNC',sourceUrl:'https://item.jd.com/100199201484.html'}},
 sink_arrow_750:{...arrowSink,sink:{...arrowSink.sink,geometryVersion:3},identity:{brand:'ARROW/箭牌',model:'AE5575459G23-YNC',sourceUrl:'https://item.jd.com/100199201484.html'}},
 counter:{family:'kitchen',kitchenPlinth:{default:100,min:0,max:250},kitchenTall:{label:'高柜',defaultHeight:2200,minHeight:1200,maxHeight:3200},moduleDividers:true,drawerTiers:{boundaryResize:true,snapPixels:8,defaultCount:3,minCount:1,maxCount:10,minHeight:96,plinth:100,board:18,legacyOffset:150,legacyMin:60,styles:{standard:{label:'普通抽屉'},'dish-basket':{label:'碗碟篮（两外抽、三层）',minHeights:[300,220,100],hiddenTier:2,outerTier:1}}},kitchenDepth:{min:50,max:1200,drawerMin:72,emptyMinWidth:50},kitchenShapes:{straight:{runs:[0],ends:[0]},L:{runs:[0,1],ends:[0,1]},U:{runs:[0,1,2],ends:[0,2],independentResize:true,outerResize:true,runDepth:{min:50,max:1200}}},endResize:{fields:['length','cabinetDepth'],minLength:150,maxLength:3000,minDepth:50,maxDepth:1200},cornerPartitions:{sides:['left','right'],retained:false,roleDefaults:{drawer:true,tall:true}},avoidance:{enabled:false,minDepth:150,unoccupiedRoles:['door','sink','hob']},fields:['kitchen'],create:['kitchen']},
 kitchenwall:{height:700,anchor:'bottom',defaults:{mountHeight:1480},hoodBay:{ceilingDefault:true,minSideGap:0},moduleDividers:true,moduleMaxWidth:6000,drawerTiers:{boundaryResize:true,snapPixels:8,defaultCount:3,minCount:1,maxCount:10,minHeight:96,plinth:0,board:18,legacyOffset:50,legacyMin:60},kitchenShapes:{straight:{runs:[0],ends:[0]},L:{runs:[0,1],ends:[0,1]},U:{runs:[0,1,2],ends:[0,2],independentResize:true,outerResize:true,runDepth:{min:50,max:1200}}},fields:['mountHeight','kitchen'],create:['mountHeight','kitchen']},
 stove_fotile_th36b:{embedded:true,measureSurfaceBoundary:true,surfaceMeasurement,hobCutout:{...hobCutoutLimits,widthRatio:660/750,depthRatio:350/440},height:138,defaults:{counterElevation:860},fields:['counterLink','counterElevation','hobCutout'],create:['counterElevation'],identity:{brand:'方太/FOTILE',model:'TH36B-T'}},
 rangehood_fotile_jcd10ta:{hoodMotion:true,hoodShape:{bodyHeight:345,coverWidth:480,coverDepth:310,width:900,depth:350},solidModel:{global:'FurnishFotileModel',module:'fotile',geometryVersion:3},height:520,anchor:'bottom',hoodGeometry:{min:10,max:20000},defaults:{mountHeight:1315,hoodPanelOpen:false},fields:['mountHeight','hoodPanelOpen','hoodGeometry'],create:['mountHeight','hoodPanelOpen'],identity:{brand:'方太/FOTILE',model:'JCD10TA'}},
 rangehood_fotile_03_jcd10ta:{hoodMotion:true,hoodShape:{bodyHeight:307,coverWidth:400,coverDepth:306,width:900,depth:355,duct:{offsetX:-79,fromWall:159,collarDiameter:184,diameter:200,length:700}},solidModel:{global:'FurnishFotileModel',module:'fotile',geometryVersion:2},height:515,anchor:'bottom',hoodGeometry:{min:10,max:20000},defaults:{mountHeight:1343,hoodPanelOpen:false},fields:['mountHeight','hoodPanelOpen','hoodGeometry'],create:['mountHeight','hoodPanelOpen'],identity:{brand:'方太/FOTILE',model:'CXW-358-03-JCD10TA',sourceUrl:'https://item.jd.com/100265637237.html'}},
 stove:{standaloneSurface:true,measureSurfaceBoundary:true,surfaceMeasurement,hobCutout:{...hobCutoutLimits,inset:30},fields:['counterLink','counterElevation','hobCutout']},ksink:{standaloneSurface:true,linkedSurfaceOffset,surfaceMeasurement,fields:['counterLink','counterElevation','sinkNotch','sinkStyle','sinkBowlHeight','sinkDrain'],defaults:{sinkStyle:'inset',sinkBowlHeight:150},vessel:{minSize:80,defaultDepth:400,rim:15,floor:12,drain:45,faucetRise:300,faucetClearance:100},notch:{min:20,margin:80,bodyDepth:220,rim:20,floor:12,faucetRise:292}},
 washer:{...washer},washer_littleswan_tg10k60w:{...washer,washerProfile:'tg10k60w',washerGeometryVersion:4,identity:{brand:'小天鹅/LittleSwan',model:'TG10K60W'},installation:{referenceWidth:625,referenceDepth:600,referenceHeight:865,closedCabinetDepth:605,sideClearance:15,topClearance:15,rearClearance:30,source:'用户提供的TG10K60W安装图（开放不封闭柜）'}},dryer:{...laundry,laundryKind:'dryer'},
 filter_xiaoyuer_dbp10:{kind:'前置过滤器',family:'water-prefilter',height:345,anchor:'bottom',defaultFrontClearance:0,
  defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],
  identity:{brand:'小鱼儿',model:'DBP-10',sourceUrl:'https://item.jd.com/10046945494651.html'},
  solidModel:{global:'FurnishDBP10Model',module:'filter-dbp10',geometryVersion:2}},
 water_purifier_mijia_1200g:{family:'under-sink-purifier',height:379,anchor:'bottom',defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],identity:{brand:'米家/Mijia',model:'净水器 2 1200G'}},
 dishwasher_mijia_countertop:{solidModel:{global:'FurnishDishwasherModel',module:'dishwasher'},foldAsset:true,family:'countertop-dishwasher',height:598,anchor:'bottom',defaults:{mountHeight:860,dishwasherDoorOpen:false},fields:['mountHeight','dishwasherDoorOpen'],create:['mountHeight','dishwasherDoorOpen'],identity:{brand:'米家/Mijia',model:'智能洗碗机 台式 5套'},foldDoor:{nominalWidth:550,nominalHeight:598,nominalDepth:350,openDepth:600,openingBottom:52,openingTop:584},installation:{ventSide:'left',sideClearance:200,worktopToCabinet:650,topAccess:50,frontOffset:80}},
 aquarium_mijia_2pro:{family:'aquarium',height:334,anchor:'bottom',defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],identity:{brand:'米家/Mijia',model:'智能鱼缸 2 Pro',sourceUrl:'https://item.jd.com/100317574693.html'}},
 waterheater_flat:{family:'flat-heater',height:565,anchor:'bottom',defaults:{mountHeight:1650},fields:['mountHeight','heaterSocket'],create:['mountHeight']},
 shower_arrow_cream:{family:'arrow-shower',height:1749,anchor:'mixer',defaults:{showerMixerHeight:1000,showerRise:400,showerHandAngle:180*.20/Math.PI},fields:['mountHeight','showerMixerHeight','showerRise','showerHandAngle'],create:['showerMixerHeight'],identity:{brand:'ARROW/箭牌',model:'AE34129ZMKW-P2'}},
 tripleslidingwindow:{family:'sliding',height:1500,anchor:'bottom',defaults:{mountHeight:900,floorTrack:true},fields:['mountHeight','floorTrack'],create:['mountHeight']},
 telescopicdoor20:{family:'sliding',telescopic:{panels:2,allMoving:true,cornerTolerance:1,leafDepth:40,defaultDepth:100,glass:'ultra-clear'},solidModel:{global:'FurnishSlidingOpeningModel',module:'sliding-opening',sliding:true},height:2400,defaults:{floorTrack:false,slidingTrackOrder:'leading-front',slidingStackSide:'left',slidingOpen:false},fields:['floorTrack','slidingTrackOrder','slidingStackSide','slidingOpen']},
 doubleslidingdoor:{family:'sliding',telescopic:{panels:2,cornerTolerance:1},solidModel:{global:'FurnishSlidingOpeningModel',module:'sliding-opening',sliding:true},height:2400,defaults:{floorTrack:false,slidingTrackOrder:'leading-front'},fields:['floorTrack','slidingTrackOrder']},
 tripleslidingdoor:{family:'sliding',telescopic:{panels:3,cornerTolerance:1},solidModel:{global:'FurnishSlidingOpeningModel',module:'sliding-opening',sliding:true},height:2400,defaults:{floorTrack:false,slidingTrackOrder:'leading-front'},fields:['floorTrack','slidingTrackOrder']},
 slidingdoor:{family:'sliding',height:2100,defaults:{floorTrack:true},fields:['floorTrack']},
 curtain:{defaultFrontClearance:0,family:'window-covering',height:2400,anchor:'bottom',covering:{kind:'cloth',soft:true},defaults:{curtainStyle:'double',curtainOpen:0,mountHeight:0},fields:['curtainStyle','curtainOpen','mountHeight','curtainDrive'],create:['curtainStyle','curtainOpen','mountHeight']},
 fridge:{height:1800},fridge_french_drawer:{height:1910,solidModel:{global:'FurnishFridgeModel',module:'fridge'},fields:['fridgeLeftAngle','fridgeRightAngle','fridgeUpperExtension','fridgeLowerExtension'],defaults:{fridgeLeftAngle:0,fridgeRightAngle:0,fridgeUpperExtension:0,fridgeLowerExtension:0},fridgeMotion:{size:[833,1910,595],angle:100,travel:350,parts:[{role:'left',key:'fridgeLeftAngle',axis:'y',sign:1,pivot:[-413.5,800,281.5]},{role:'right',key:'fridgeRightAngle',axis:'y',sign:-1,pivot:[413.5,800,281.5]},{role:'upper',key:'fridgeUpperExtension',axis:'z',pivot:[0,0,0]},{role:'lower',key:'fridgeLowerExtension',axis:'z',pivot:[0,0,0]}]}},sofa_yeswood_cherry:{solidModel:{global:'FurnishYeswoodSofaModel',module:'yeswood-sofa',rounded:true,geometryVersion:2},height:895},mirror:{height:1650},
 aircon:{height:1800},dishwasher:{height:840},rug:{height:16},bench:{height:440},beanbag:{height:720},barstool:{height:775},custom:{height:800},customround:{height:800},toilet:{height:796}
};
for(const type of ["bed","sofa","armchair","cornersofa","dresser","desk","chair","coffeetable","table","roundtable","island","barstool","officechair","bench"])types[type]={...types[type],solidModel:{global:'FurnishBasicFurnitureModel',module:'basic-furniture',positionSeed:true}};
types.bed.solidModel={...types.bed.solidModel,positionSeed:false,geometryVersion:'bedding-drape-v1'};
// Installation review coverage is a product capability, not a saved instance field.
for(const type of ['heating_manifold','electrical_box_strong','electrical_box_weak','tea_bar_mijia_pro','water_purifier_mijia_1200g','aquarium_mijia_2pro','stove_fotile_th36b','rangehood_fotile_jcd10ta','stove','fridge','washer','washer_littleswan_tg10k60w','waterheater','waterheater_flat','tv','fridge_french_drawer','aircon','acwall','dishwasher','dishwasher_mijia_countertop','dryer','purifier','robot_p20max_tank','robot_p20max_plumbed','robot_p20max']){
 types[type]={...types[type],clearanceReview:type==='waterheater_flat'?'heater':type==='dishwasher_mijia_countertop'?'dishwasher':'missing'};
}
// Optional kitchen door pairing keeps the historical leading single leaf by default.
types.counter.doorPairing=doorPairing;types.kitchenwall.doorPairing=doorPairing;
types.counter.doorWidths=doorWidths;types.kitchenwall.doorWidths=doorWidths;
types.counter.laundry={outerResize:true,sideThickness:18,sideMin:10,sideMax:50,width:1340,depth:630,baseHeight:900,thickness:20,bayWidth:640,notchMin:20,minRemainingDepth:150,area:{upperHeight:600,upperBottom:1800,upperDepth:350,openHeight:200,openBottom:1600,openDepth:320,serviceGap:0,notch:100,sinkWidth:600,sinkDepth:500}};
types.storage_bin_shallow_large={"kind":"橱柜收纳盒","family":"storage-supply","storageSupply":"storage-bin-shallow-large","storageSupplyRevision":2,"storageBin":true,"height":150,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"懒角落","model":"浅柜-大号","sourceUrl":"https://item.jd.com/100259402044.html"}};
types.storage_bin_deep_medium={"kind":"橱柜收纳盒","family":"storage-supply","storageSupply":"storage-bin-deep-medium","storageSupplyRevision":2,"storageBin":true,"height":150,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"懒角落","model":"深柜-中号","sourceUrl":"https://item.jd.com/100259402044.html"}};
types.storage_bin_deep_large={"kind":"橱柜收纳盒","family":"storage-supply","storageSupply":"storage-bin-deep-large","storageSupplyRevision":2,"storageBin":true,"height":150,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"懒角落","model":"深柜-大号","sourceUrl":"https://item.jd.com/100259402044.html"}};
types.storage_bin_deeper_medium={"kind":"橱柜收纳盒","family":"storage-supply","storageSupply":"storage-bin-deeper-medium","storageSupplyRevision":2,"storageBin":true,"height":150,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"懒角落","model":"加深-中号","sourceUrl":"https://item.jd.com/100259402044.html"}};
types.storage_bin_deeper_large={"kind":"橱柜收纳盒","family":"storage-supply","storageSupply":"storage-bin-deeper-large","storageSupplyRevision":2,"storageBin":true,"height":150,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"懒角落","model":"加深-大号","sourceUrl":"https://item.jd.com/100259402044.html"}};
types.storage_bin_ultradeep_medium={"kind":"橱柜收纳盒","family":"storage-supply","storageSupply":"storage-bin-ultradeep-medium","storageSupplyRevision":2,"storageBin":true,"height":150,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"懒角落","model":"超深-中号","sourceUrl":"https://item.jd.com/100259402044.html"}};
types.storage_bin_ultradeep_large={"kind":"橱柜收纳盒","family":"storage-supply","storageSupply":"storage-bin-ultradeep-large","storageSupplyRevision":2,"storageBin":true,"height":150,"anchor":"bottom","defaultFrontClearance":0,"defaults":{"mountHeight":0},"fields":["mountHeight"],"create":["mountHeight"],"solidModel":{"global":"FurnishStorageSupplyModel","module":"storage-supply","geometryVersion":1},"identity":{"brand":"懒角落","model":"超深-大号","sourceUrl":"https://item.jd.com/100259402044.html"}};
// Preserve historical model envelopes, including dimension-derived bounds.
const tvHeight=f=>f.h??f.w*9/16;
const envelopes={acwall:()=>[2170,2510],waterheater:f=>[1300,1950+Math.min(f.d/2,230)],tv:f=>[1200-tvHeight(f)/2,1200+tvHeight(f)/2],wallart:f=>[1280,1280+Math.min(950,Math.max(500,f.w*.45))],mirror:()=>[50,1700],pendant:()=>[2100,2627],baycushion:()=>[450,900],stove:()=>[862,2330],ksink:()=>[862,1182],vanity:()=>[330,1960]};
for(const [type,envelope] of Object.entries(envelopes))types[type]={...types[type],envelope};
// Historical vanity body/installation, separate from its basin, faucet and mirror envelope.
types.vanity.cabinet={bodyHeight:450,bottom:330,aboveBody:1180,min:200,max:3200};
for(const type of ['purifier','crib','sidetable','shower','bathtub','floorlamp','plant','piano','treadmill','dryingrack'])types[type]={...types[type],solidModel:{global:'FurnishLegacyFurnitureModel',module:'legacy-furniture',positionSeed:true,rounded:true},productionEnvelope:true};
types.plant.solidModel={...types.plant.solidModel,positionSeed:false,geometryVersion:1};
// Photo clothes use the existing static inventory/elevation/persistence contract.
// Width/depth/height describe the whole silhouette including its reference hook.
for(const [type,profile,kind,height,brand,model,sourceUrl] of [
 ['garment_down_short_photo','garment-short-down','短款羽绒服',960,'优衣库/UNIQLO（外观参考）','449725 · 照片厚片；悬挂尺寸估算','https://www.uniqlo.com/jp/ja/products/E449725-000/00'],
 ['garment_down_long_photo','garment-long-down','长款羽绒服',1260,'优衣库/UNIQLO（外观参考）','473548 · 照片厚片；悬挂尺寸估算','https://item.jd.com/10177558893420.html'],
 ['garment_jacket_photo','garment-autumn-jacket','秋季外套',800,'优衣库/UNIQLO（外观参考）','459592 · 照片厚片；悬挂尺寸估算','https://www.uniqlo.com/us/en/products/E459592-000/00?colorDisplayCode=37'],
])types[type]={kind,family:'storage-supply',storageSupply:profile,storageSupplyRevision:2,garmentPhoto:true,footprintMin:{w:100,d:10},height,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],solidModel:{global:'FurnishStorageSupplyModel',module:'storage-supply',geometryVersion:1},identity:{brand,model,sourceUrl}};
// The published kitchen assets predate the catalog. Retain their original
// orientation for existing OBJ placements and use +Z as the new items' front.
for(const [type,kind,name,size,color,asset,assetGlobal,brand,model,sourceUrl,options] of [
 ['kettle_mijia_mjjysh01ym','热水壶','米家恒温电水壶 2 Pro · MJJYSH01YM',[273,155,242],'#f1f0ed',
  'mijia-kettle-mjjysh01ym','FurnishMijiaKettleAsset','米家','MJJYSH01YM','https://www.mi.com/shop/buy/detail?product_id=16735',{plan:'kettle'}],
 ['rice_cooker_supor_f40h8093s','电饭煲','苏泊尔 IH 电饭煲 4 L · F40H8093S',[270,326,235],'#c5a880',
  'supor-rice-cooker-f40h8093s','FurnishSuporF40H8093SAsset','苏泊尔','F40H8093S','https://item.jd.com/100256686079.html',{reverse:true,drawer:true}],
 ['air_fryer_joyoung_kl65_v573','空气炸锅','九阳空气炸锅 6.5 L · KL65-V573',[270,374,332],'#343839',
  'joyoung-air-fryer-kl65-v573','FurnishJoyoungV573Asset','九阳','KL65-V573','https://item.jd.com/100066859056.html',{reverse:true,drawer:true}],
 ['griddle_liven_lr_d3027s','电饼铛','利仁可拆洗电饼铛 · LR-D3027S',[346,381,172],'#292b2a',
  'liven-griddle-lr-d3027s','FurnishLivenD3027SAsset','利仁','LR-D3027S','https://item.jd.com/100071917903.html',{reverse:true}],
 ['microwave_midea_pm20m2','微波炉','美的微波炉 20 L · PM20M2',[459,352,281],'#2a2b2c',
  'midea-microwave-pm20m2','FurnishMideaPM20M2Asset','美的','PM20M2','https://item.jd.com/100033969830.html',{reverse:true,plan:'microwave'}],
 ['oven_toshiba_d232','微蒸烤一体机','东芝小白茶 Mix · D232',[420,399,337],'#ece9e2',
  'toshiba-d232','FurnishToshibaD232Asset','东芝','D232','https://item.jd.com/10232038915570.html',{plan:'microwave'}],
 ['mini_washer_mijia_xhqb10mj103','迷你洗烘机','米家双区洗烘机 1 kg · XHQB10MJ103',[530,371,410],'#f2f2ef',
  'mijia-xhqb10mj103','FurnishMijiaXHQB10MJ103Asset','米家','XHQB10MJ103','https://item.jd.com/100359230878.html',{plan:'twin-washer',category:'appliances/laundry',
   lids:{version:1,angle:90,hinge:[399,-175],height:[392,410],depth:[-175,89],span:[3,251]}}],
 ['water_heater_haier_ec8fa','小厨宝','海尔 8 L 小厨宝 · EC8FA',[248,257,345],'#f1f2f2',
  'haier-ec8fa','FurnishHaierEC8FAAsset','海尔','EC8FA','https://item.jd.com/100257356702.html',{plan:'top-ports',category:'appliances/climate'}],
 ['iron_panasonic_ni_m150np_p','电熨斗','松下有绳电熨斗 · NI-M150NP-P',[113,255,126],'#e8a8ac',
  'panasonic-ni-m150np-p','FurnishPanasonicNIM150NPPAsset','松下','NI-M150NP-P','https://item.jd.com/100413373716.html',{plan:'steam-iron',category:'appliances/laundry'}],
 ['wok_ikea_vardagen_10488383','炒锅','宜家 VARDAGEN 瓦达恩带盖炒锅 32 cm · 104.883.83',[376.39,481.4,158.01],'#383736',
  'ikea-vardagen-wok-10488383','FurnishIkeaVardagenWokAsset','宜家/IKEA','104.883.83','https://www.ikea.cn/cn/zh/p/vardagen-wok-with-lid-carbon-steel-10488383/',{reverse:true,plan:'wok',cookware:true}],
 ['pot_ikea_365_40484251','蒸锅','宜家 IKEA 365+ 蒸锅组合底锅 5 L · 404.842.51',[311.63,234.38,263.95],'#c3c6c8',
  'ikea-365-steam-pot-40484251','FurnishIkea365SteamerPotAsset','宜家/IKEA','404.842.51','https://www.ikea.cn/cn/zh/p/ikea-365-dai-gai-guo-bu-xiu-gang-40484251/',{plan:'pot',cookware:true}],
 ['steamer_ikea_stabil_90163525','蒸屉','宜家 STABIL 斯塔比尔蒸屉 5 L · 901.635.25',[327.95,230.08,80.01],'#c3c6c8',
  'ikea-stabil-steamer-90163525','FurnishIkeaStabilSteamerAsset','宜家/IKEA','901.635.25','https://www.ikea.cn/cn/zh/p/stabil-si-ta-bi-er-zheng-ti-bu-xiu-gang-90163525/',{plan:'insert',cookware:true}],
]){
 const [width,depth,height]=size;
 types[type]={kind,height,anchor:'bottom',defaultFrontClearance:0,defaults:{mountHeight:0},fields:['mountHeight'],create:['mountHeight'],
  ...(options.lids?{defaults:{mountHeight:0,miniWasherLids:'closed'},fields:['mountHeight','miniWasherLids'],productionEnvelope:true}:{}),
  solidModel:{global:'FurnishKitchenCountertopApplianceModel',module:'kitchen-countertop-appliance',geometryVersion:options.lids?2:1},
  identity:{brand,model,sourceUrl},countertop:{name,width,depth,color,asset,assetGlobal,...options}};
}
// Preserve each historical installation mechanism. New floor offsets are applied
// at shared production/spatial boundaries, never inside individual constructors.
for(const [type,rule] of Object.entries(types)){
 const cloth=rule.covering?.kind==='cloth'||rule.covering?.kind==='sheer';
 types[type]={...rule,...(cloth?{physicalEnvelope:f=>[value(f,'mountHeight')+20,value(f,'mountHeight')+height(f)],fields:[...(rule.fields||[]),'bottomPhysical'],create:[...(rule.create||[]),'bottomPhysical'],defaults:{...rule.defaults,bottomPhysical:false}}:{}),bottomElevation:{mode:rule.anchor==='mixer'?'mixer':rule.fields?.includes('counterElevation')?'surface':rule.fields?.includes('mountHeight')?'native':'offset',...(cloth?{datumGap:20}:{})}};
}
// Free tilt is a rigid-inventory capability, not an installation override.
for(const rule of Object.values(types))if(rule.storageSupply||rule.petSupply||rule.family==='placeholder'){rule.fields=[...rule.fields,'pose3D'];rule.freeRotation=true;}
// Historical layers remain untouched until the user edits their array.
for(const [type,kind,count,columns,rows] of [['toilet_roll_heartlink_layer9','roll',9,3,3],['tissue_heartlink_layer6','tissue',6,3,2]]){
 const r=types[type];r.paperArray={kind,count,columns,rows,maxCount:200,maxAxis:50,maxGap:1000,minUnit:10,maxUnit:20000,orientations:kind==='roll'?['upright','side-x','side-z']:['upright','turn','edge-x','edge-z'],patterns:['grid','stagger']};r.fields.push('paperArray');
}
// Linked arrays generate ordinary production furniture records, retaining unit IDs.
const inventoryArrayDefaults=Object.freeze({columns:1,rows:1,gapX:0,gapZ:0,gapY:0,pattern:'grid',angle:0});
for(const type of [...Object.keys(types).filter(t=>types[t].storageBin),'block','toolbox_jiabangshou_390','beverage_can_330ml','beverage_can_500ml','cat_litter_yanxuan_25kg','cat_food_myfoodie_2kg','chair_ikea_vihals','wet_wipes_pack_170']){
 const r=types[type];r.inventoryArray={maxCount:200,maxAxis:50,minGap:type==='chair_ikea_vihals'?-1000:0,maxGap:1000,patterns:['grid','stagger'],angles:[0,90,180,270]};r.fields=[...(r.fields||[]),'inventoryArray'];
}
// Bounds derived from the existing production shapes, not supplier dimensions.
// They correct nominal envelope errors while preserving omitted legacy poses.
 types.pendant.physicalEnvelope=f=>[2120-Math.min(f.w,f.d)*.08,2620];
 types.wallart.physicalEnvelope=f=>{const h=Math.min(950,Math.max(500,f.w*.45));return [1280+h*.13,1280+h*1.5];};
 types.rug.physicalEnvelope=()=>[2,15.5];types.rug.bottomElevation.newBottom=0;
function freeze(v){if(v&&typeof v==='object'&&!Object.isFrozen(v)){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
freeze(fields);freeze(types);freeze(artGlassPatterns);
// The generic washer is registered after the catalogue elevation pass.
const publicWasher=freeze({...laundry,kind:'洗衣机',laundryKind:'washer',bottomElevation:types.washer.bottomElevation});
function definition(f){
 const type=typeof f==='string'?f:f?.type;
 if(type==='washer'&&root.FurnishModelAssets&&!root.FurnishModelAssets.hasProject())return publicWasher;
 return Object.hasOwn(types,type)?types[type]:null;
}
// Local mm outline; custom models retain the rectangular fallback.
// Curvature is a visual estimate, never an installation requirement.
function assemblyBounds(f){if(f?.cabinet?.template!=='entry-pegboard'&&f?.cabinet?.version!==2&&f?.cabinet?.version!==3&&!f?.kitchen)return null;const C=root.FurnishCabinet||(typeof require==='function'?require('./cabinet-core.js'):null);return C?.assemblyBounds(f)??null;}
// Concept construction dimensions, not a hardware specification. Total width includes both pockets.
function pocketLayout(f){
 const r=definition(f)?.pocket;if(!r||f.obj)return null;
 const h=height(f);if(!(f.w>=r.minWidth&&f.d>=r.minDepth&&h>=r.minHeight))throw Error(`口袋门草模总宽至少${r.minWidth}、墙厚至少${r.minDepth}、总高至少${r.minHeight} mm`);
 if(r.panels===3){
  const opening=(f.w-r.reserve)*r.panels/(r.panels+1),pocket=f.w-opening,clearHeight=h-r.head,leaf=(opening+(r.panels-1)*r.overlap)/r.panels,sign=value(f,'slidingStackSide')==='right'?-1:1,start=-f.w/2+pocket,parked=-f.w/2+r.end+20+leaf/2,parts=[];
  for(const face of [-1,1])parts.push({key:'pocket-skin',partId:'skin:'+face,w:pocket,d:r.skin,h:clearHeight,x:sign*(-f.w/2+pocket/2),z:face*(f.d-r.skin)/2,bottom:0});
  parts.push({key:'pocket-end',partId:'end',w:r.end,d:f.d,h:clearHeight,x:sign*(-f.w/2+r.end/2),z:0,bottom:0},{key:'pocket-header',partId:'header',w:f.w,d:f.d,h:r.head,x:0,z:0,bottom:clearHeight});
  const leaves=Array.from({length:r.panels},(_,i)=>({side:i,closed:sign*(start+leaf/2+i*(leaf-r.overlap)),opened:sign*parked,width:leaf,z:(i-(r.panels-1)/2)*(r.leaf+r.laneGap)}));
  for(const l of leaves)parts.push({key:'pocket-leaf',partId:'leaf:'+l.side,w:leaf,d:r.leaf,h:clearHeight-r.bottom,x:value(f,'slidingOpen')?l.opened:l.closed,z:l.z,bottom:r.bottom,side:l.side});
  return {opening,pocket,clearHeight,leaves,parts,panels:r.panels};
 }
 const opening=f.w/2-r.reserve,pocket=(f.w-opening)/2,clearHeight=h-r.head,leaf=opening/2+r.overlap,travel=opening/2+r.overlap+2,parts=[];
 for(const side of [-1,1]){
  const x=side*(opening/2+pocket/2);
  for(const face of [-1,1])parts.push({key:'pocket-skin',partId:'skin:'+side+':'+face,w:pocket,d:r.skin,h:clearHeight,x,z:face*(f.d-r.skin)/2,bottom:0});
  parts.push({key:'pocket-end',partId:'end:'+side,w:r.end,d:f.d,h:clearHeight,x:side*(f.w-r.end)/2,z:0,bottom:0});
 }
 parts.push({key:'pocket-header',partId:'header',w:f.w,d:f.d,h:r.head,x:0,z:0,bottom:clearHeight});
 const leaves=[-1,1].map(side=>({side,closed:side*(leaf/2+1),opened:side*(leaf/2+1+travel),width:leaf}));
 for(const l of leaves)parts.push({key:'pocket-leaf',partId:'leaf:'+l.side,w:leaf,d:r.leaf,h:clearHeight-r.bottom,x:value(f,'slidingOpen')?l.opened:l.closed,z:0,bottom:r.bottom,side:l.side});
 return {opening,pocket,clearHeight,leaves,parts};
}
// Pole-only height adjustment; unlabelled short heights are layout estimates.
function circulatorLayout(f){
 const r=definition(f)?.circulator;if(!r||f.obj)return null;
 const h=height(f),fixed=r.referenceHeight-r.headBottom+r.baseHeight,effective=Math.max(fixed,h),length=effective-fixed,count=length<=1e-6?0:length<=r.segment+1e-6?1:2;
 return {height:h,fixed,poleLength:length,count,segmentLength:count?length/count:0,shift:effective-r.referenceHeight,legacyScale:h<fixed?h/fixed:1,presets:r.presets};
}
function stoolStack(f){if(!family(f,'stack-stool')||f.obj)return null;const count=value(f,'stoolCount'),pitch=value(f,'stoolPitch'),singleHeight=height(f);return {count,pitch,singleHeight,height:singleHeight+(count-1)*pitch};}
function dimensions(f){if(definition(f)?.feedingFrame&&!f.obj){const l=(root.FurnishPetFeedingCore||require('./pet-feeding-core.js')).layout(f);return {w:f.w,d:f.d+l.shift,h:height(f)};}if(definition(f)?.foldingChairProfile&&!f.obj){const l=(root.FurnishFoldingChair||require('./folding-chair-core.js')).layout(f);return {w:l.size[0],d:l.size[2],h:l.height};}if(definition(f)?.sofaBedProfile&&!f.obj){const b=(root.FurnishSofaBed||require('./sofa-bed-core.js')).layout(f);return {w:f.w,d:b.depth,h:height(f)};}const stack=stoolStack(f);if(stack)return {w:f.w,d:f.d,h:stack.height};const p=f.cabinet?.sideClosures;if(p&&!f.obj)return {w:f.w+(p.left||0)+(p.right||0),d:f.d,h:f.h??height(f)};const b=assemblyBounds(f);return b?{w:b.w,d:b.d,h:b.h}:{w:f.w,d:f.d,h:f.h??height(f)};}
// Reference geometry only: widths include valves/caps, left length starts at the header inlet.
function manifoldLayout(f){
 const r=definition(f)?.manifold;if(!r||f.obj)return null;
 const loops=value(f,'manifoldLoops'),railWidth=r.endWidth+(loops-1)*r.pitch,leftLength=f.w-railWidth;
 if(!Number.isInteger(loops)||loops<fields.manifoldLoops.min||loops>fields.manifoldLoops.max)throw Error(fields.manifoldLoops.message);
 if(!Number.isFinite(leftLength)||leftLength<r.minLeft||leftLength>r.maxLeft)throw Error(`左侧主管长度须为 ${r.minLeft}–${r.maxLeft} mm`);
 // Missing configuration keeps the previous model's physical positions; edits materialise independent values.
 const lengths=f.manifoldLengths??{upper:leftLength,lower:leftLength*.55};
 if(f.manifoldLengths!==undefined){validateField(f,'manifoldLengths',lengths);if(Math.abs(Math.max(lengths.upper,lengths.lower)-leftLength)>1e-6)throw Error('主管长度与分水器总宽不一致');}
 if(!Number.isFinite(f.d)||f.d<r.minDepth||!Number.isFinite(height(f))||height(f)<r.minHeight)throw Error(`分水器模型深度至少 ${r.minDepth} mm，高度至少 ${r.minHeight} mm`);
 return {loops,railWidth,leftLength,lengths:{...lengths},pitch:r.pitch,inlet:-f.w/2+leftLength};
}
function editManifold(f,changes){
 if(f.locked)throw Error('家具已锁定，请先解锁');const old=manifoldLayout(f);if(!old)throw Error('不是分水器模型');
 const next={...f,manifoldLoops:changes.loops??old.loops,manifoldLengths:{upper:changes.upper??changes.leftLength??old.lengths.upper,lower:changes.lower??old.lengths.lower}};validateField(next,'manifoldLoops',next.manifoldLoops);
 const r=definition(f).manifold;next.w=Math.max(next.manifoldLengths.upper,next.manifoldLengths.lower)+r.endWidth+(next.manifoldLoops-1)*r.pitch;
 if(next.w>20000)throw Error('分水器总宽不能超过 20000 mm');validate(next);return next;
}
function resizeManifold(f,next){
 if(!definition(f)?.manifold||f.obj||next.w===f.w)return;
 const old=manifoldLayout(f),left=next.w-old.railWidth,ratio=left/old.leftLength;
 // Explicit overall resizing scales both independently saved lengths. No ratio is imposed by a single-row edit.
 if(f.manifoldLengths)next.manifoldLengths={upper:old.lengths.upper*ratio,lower:old.lengths.lower*ratio};
}
function planBodyOutline(f,segments){
 if(!f.obj&&definition(f)?.feedingFrame)return (root.FurnishPetFeedingCore||require('./pet-feeding-core.js')).outline(f);
 if(!f.obj&&definition(f)?.foldingChairProfile)return (root.FurnishFoldingChair||require('./folding-chair-core.js')).outline(f);
 if(!f.obj&&definition(f)?.sofaBedProfile)return (root.FurnishSofaBed||require("./sofa-bed-core.js")).outline(f);
 if(!f.obj&&family(f,'corner-bookcase'))return (root.FurnishCornerBookcase||require('./corner-bookcase-core.js')).outline(f);
 if(!f.obj&&family(f,'side-table'))return (root.FurnishSideTable||require('./side-table-core.js')).outline(f);
 if(!f.obj&&definition(f)?.washerMotion)return (root.FurnishWasherMotion||require('./washer-motion-core.js')).outline(f);
 if(!f.obj&&definition(f)?.hoodMotion)return (root.FurnishHoodMotion||require('./hood-motion-core.js')).outline(f);
 if(!f.obj&&definition(f)?.foldAsset)return (root.FurnishDishwasherFold||require('./dishwasher-fold-core.js')).outline(f);
 if(!f.obj&&definition(f)?.fridgeMotion)return (root.FurnishFridge||require('./fridge-core.js')).outline(f);
 if(!f.obj&&f.cabinet?.sideClosures)return (root.FurnishCabinet||require('./cabinet-core.js')).sideClosureOutline(f);
 const b=assemblyBounds(f);if(b)return [[b.left,b.back],[b.right,b.back],[b.right,b.front],[b.left,b.front]];
 const shape=!f.obj&&definition(f)?.planShape;if(!shape)return null;
 const count=segments||shape.segments,signed=v=>Math.abs(v)<1e-12?0:Math.sign(v)*Math.pow(Math.abs(v),shape.exponent);
 return Array.from({length:count},(_,i)=>{const t=i*2*Math.PI/count;return [f.w/2*signed(Math.sin(t)),f.d/2*signed(Math.cos(t))];});
}
function planOutline(f,segments,context){
 if(f?.cabinet?.version===3)return (root.FurnishCornerCabinet||require('./corner-cabinet-core.js')).outline(f);
 if(f?.pose3D)return (root.FurnishProductPose||require('./product-pose.js')).outline(f);
 if(!f.obj&&definition(f)?.telescopic?.allMoving)return slidingLayout(f,context?slidingCorner(f,context.furniture,context.plan):null).railOutline;
 const points=planBodyOutline(f,segments);if(!points)return null;
 const rear=definition(f)?.planShape?.rear;if(!rear)return points;
 const x=rear.width/2*f.w/rear.referenceWidth,z=rear.z*f.d/rear.referenceDepth;
 // Convex hull includes the projecting rear filter; no recessed void is claimed.
 const shape=definition(f).planShape,label=shape.label,labelZ=(shape.bodyDepth/2*Math.pow(1-Math.pow(Math.abs(label.x/(shape.bodyWidth/2)),2/shape.exponent),shape.exponent/2)+label.offset+.5)*f.d/rear.referenceDepth;
 const labels=[-1,1].map(sign=>[(label.x+sign*label.width/2)*f.w/rear.referenceWidth,labelZ]);
 const sorted=[...points,[-x,z],[x,z],...labels].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
 const half=pts=>{const out=[];for(const p of pts){while(out.length>1&&cross(out[out.length-2],out[out.length-1],p)<=0)out.pop();out.push(p);}out.pop();return out;};
 return [...half(sorted),...half([...sorted].reverse())];
}

function editCurtainOpening(f,changes){
 const keys=['curtainOpen',...curtainOpening.sideFields].filter(key=>Object.hasOwn(changes,key));
 for(const key of keys){
  if(!supports(f,key))throw Error('不支持的产品参数：'+key);
  if(changes[key]!==null)validateField(f,key,changes[key]);
 }
 if(keys.includes('curtainOpen'))for(const key of curtainOpening.sideFields)delete f[key];
 for(const key of keys){
  if(changes[key]===null)delete f[key];
  else f[key]=changes[key];
 }
}
function coveringLayout(f){
 const spec=definition(f)?.covering;if(!spec||f.obj)return null;
 const h=height(f),open=value(f,'curtainOpen'),parts=[],add=(role,w,d,h,x,bottom,z=0,angle=0)=>parts.push({role,w,d,h,x,bottom,z,angle});
 const motor=curtainMotor(f);
 if(motor){
  const {size:[w,height,d],trackHeight,trackDepth}=motor;
  const rightMounted=curtainMotorLocalSide(f)==='right',endInset=w+2;
  const left=-f.w/2+(rightMounted?0:endInset),right=f.w/2-(rightMounted?endInset:0);
  const single=value(f,'curtainStyle')==='single';
  const fabric=(single?[[left,right]]:[[left,-3],[3,right]]).map(([start,end],index)=>{
   const width=end-start,packed=width*.16,stackRight=single?rightMounted:index===1;
   const field=motor.independent?curtainOpening.sideFields[index]:undefined;
   return {width,closed:(start+end)/2,opened:stackRight?end-packed/2:start+packed/2,field,open:field?value(f,field):open};
  });
  return {...spec,open,h,count:fabric.length,parts,trackHeight,trackDepth,fabric,motor:{id:motor.id,w,h:height,d,x:(rightMounted?1:-1)*(f.w-w)/2,bottom:h-trackHeight-height+motor.trackSeat,rightMounted}};
 }
 if(spec.soft)return {kind:spec.kind,soft:true,open,h,count:value(f,'curtainStyle')==='single'?1:2,parts};
 const r=coverSpecs,head=Math.min(r.head,h*.15),hem=Math.min(r.hem,h*.08),available=h-head-hem,stack=spec.kind==='roller'||spec.kind==='zebra'||spec.kind==='bamboo'?Math.min(75,available*.25):Math.min(available*.25,Math.max(40,spec.kind==='venetian'?Math.ceil(available/r.slatPitch)*r.slatThickness*1.8:available*.055)),drop=available*(1-open)+stack*open,bottom=h-head-drop-hem;
 add('headrail',f.w,f.d,head,0,h-head);add('bottom-rail',f.w,Math.min(f.d,20),hem,0,bottom);
 if(spec.kind==='roller')add('cloth',f.w,Math.min(r.sheet,f.d),drop,0,bottom+hem);
 if(spec.kind==='zebra'){
  const band=Math.min(r.band,available/4),offset=value(f,'shadeMode')==='night'?band:0;
  for(const [layer,z]of [[0,-f.d*.15],[1,f.d*.15]]){
   add('sheer',f.w,r.sheet,drop,0,bottom+hem,z);
   for(let i=-1;i<Math.ceil(drop/(band*2))+1;i++){const start=i*band*2+(layer?offset:0),a=Math.max(0,start),b=Math.min(drop,start+band);if(b>a)add('opaque-band',f.w,r.sheet,b-a,0,bottom+hem+a,z+2);}
  }
 }
 if(spec.kind==='venetian'){
  const count=Math.min(160,Math.max(2,Math.ceil(available/r.slatPitch))),pitch=drop/count,depth=Math.min(f.d-4,available/count*.98),thickness=r.slatThickness,wanted=value(f,'blindAngle')*Math.PI/180*(1-open);let angle=wanted;for(let i=0;i<24&&Math.sin(angle)*depth+Math.cos(angle)*thickness>pitch*.99;i++)angle*=.9;const span=Math.abs(Math.sin(angle))*depth+Math.abs(Math.cos(angle))*thickness;
  for(let i=0;i<count;i++){const center=bottom+hem+(drop-span)/Math.max(1,count-1)*i+span/2;add('slat',f.w,depth,thickness,0,center-thickness/2,0,angle);}
 }
 if(spec.kind==='bamboo'){
  const count=Math.min(280,Math.max(2,Math.ceil(drop/r.bambooPitch))),pitch=drop/count;
  for(let i=0;i<count;i++)add('bamboo-reed',f.w,Math.min(5,f.d*.2),pitch*.86,0,bottom+hem+i*pitch);
  for(const x of [-.3,.3])add('binding',2,Math.min(2,f.d*.1),drop,f.w*x,bottom+hem,Math.min(4,f.d*.3));
 }
 if(spec.kind==='honeycomb'){
  const count=Math.min(120,Math.max(2,Math.ceil(available/r.cellPitch))),pitch=drop/count,depth=Math.min(f.d-4,35),length=Math.hypot(pitch/2,depth/2),angle=Math.atan2(depth,pitch),thickness=Math.min(1,pitch*.08);
  for(let i=0;i<count;i++)for(const [side,half]of [[-1,0],[1,0],[-1,1],[1,1]]){const center=bottom+hem+(i+(half?.75:.25))*pitch;add('cell-wall',f.w,thickness,length,0,center-length/2,side*depth/4,(half?-1:1)*side*angle);}
 }
 return {...spec,open,h,head,hem,drop,bottom,parts};
}
const supports=(f,key)=>key==='networkPort'?family(f,'wall-panel')&&!f.obj&&value(f,'panelVariant')==='cable':key==='curtainMotorSide'?curtainDrive(f)?.mode==='electric':curtainOpening.sideFields.includes(key)?!!curtainMotor(f)?.independent:(key==='curtainDrive'||key==='curtainPrices'||key==='curtainFullness')?!!curtainDrive(f):key==='panelLinks'?!!panelSpec(f)?.gangs&&!f.obj:key==='panelActions'?panelKeys(f).length>0:key==='paperArray'?!!definition(f)?.paperArray&&!f.obj:key==='pose3D'?!!definition(f)?.freeRotation&&!f.obj:key==='sinkDrain'?!!definition(f)?.fields?.includes(key)&&!f.obj:key==='groupId'||key==='mountHeight'&&bottomMode(f)==='offset'||definition(f)?.fields?.includes(key)||false;
const family=(f,name)=>definition(f)?.family===name;
function value(f,key){
 if(f[key]!=null)return f[key];
 if(key==='curtainFullness'&&supports(f,key))return fields.curtainFullness.default;
 if(key==='mountHeight'&&bottomMode(f)==='offset')return legacyBottom(f);
 if(curtainOpening.sideFields.includes(key)&&supports(f,key))return value(f,'curtainOpen');
 return definition(f)?.defaults?.[key];
}
// UI quantities share one contract; layers are derived, never a second saved count.
function arrayQuantityEdit(count,config,key,input,limits){
 const capacity=config.rows*config.columns,layers=Math.ceil(count/capacity),max=key==='layers'||key==='count'?limits.maxCount:limits.maxAxis;
 if(!['count','layers','rows','columns'].includes(key)||!Number.isInteger(input)||input<1||input>max)throw Error('总数、层、排、列须为范围内的正整数');
 if(key==='layers'){if(input===layers)return {};const next=input*capacity;if(next>limits.maxCount)throw Error('层 × 排 × 列不能超过'+limits.maxCount+'件');return {count:next};}
 return {[key]:input};
}
function inventoryArrayConfig(f){return definition(f)?.inventoryArray&&!f.obj?f.inventoryArray??{...inventoryArrayDefaults}:null;}
function inventoryArraySpacing(f,config){
 const size=dimensions(f),swap=config.angle%180!==0,w=swap?size.d:size.w,d=swap?size.w:size.d,h=size.h,stepX=w+config.gapX,stepZ=d+config.gapZ,stepY=h+config.gapY;
 if(![stepX,stepZ,stepY].every(v=>Number.isFinite(v)&&v>0))throw Error('间距须大于对应方向单件尺寸的负值，确保相邻中心间距大于0 mm');
 return {w,d,h,stepX,stepZ,stepY};
}
function paperArrayConfig(f){
 const r=definition(f)?.paperArray;if(!r||f.obj)return null;
 return f.paperArray??{count:r.count,columns:r.columns,rows:r.rows,unitW:f.w/r.columns,unitD:f.d/r.rows,unitH:height(f),gapX:0,gapZ:0,gapY:0,orientation:'upright',pattern:'grid'};
}
function paperArrayLayout(f){
 const r=definition(f)?.paperArray,a=paperArrayConfig(f);if(!a)return null;
 const keys=['count','columns','rows','unitW','unitD','unitH','gapX','gapZ','gapY','orientation','pattern'];
 if(typeof a!=='object'||Array.isArray(a)||Object.keys(a).length!==keys.length||Object.keys(a).some(k=>!keys.includes(k)))throw Error(fields.paperArray.message);
 for(const key of ['count','columns','rows'])if(!Number.isInteger(a[key])||a[key]<1||a[key]>(key==='count'?r.maxCount:r.maxAxis))throw Error('数量须为1–'+r.maxCount+'整数，每排数量／每层排数须为1–'+r.maxAxis+'整数');
 for(const key of ['unitW','unitD','unitH'])if(!Number.isFinite(a[key])||a[key]<r.minUnit||a[key]>r.maxUnit)throw Error('单件尺寸须为'+r.minUnit+'–'+r.maxUnit+' mm');
 for(const key of ['gapX','gapZ','gapY'])if(!Number.isFinite(a[key])||a[key]<0||a[key]>r.maxGap)throw Error('纸品间距须为0–'+r.maxGap+' mm');
 if(!r.orientations.includes(a.orientation)||!r.patterns.includes(a.pattern))throw Error('纸品朝向或排列无效');
 // Permutations are rigid rotations, applied identically to the source meshes.
 const size=a.orientation==='turn'?[a.unitD,a.unitH,a.unitW]:['side-x','edge-x'].includes(a.orientation)?[a.unitH,a.unitW,a.unitD]:['side-z','edge-z'].includes(a.orientation)?[a.unitW,a.unitD,a.unitH]:[a.unitW,a.unitH,a.unitD];
 const pitch=[size[0]+a.gapX,size[1]+a.gapY,size[2]+a.gapZ],cells=[];
 for(let i=0;i<a.count;i++){const layer=Math.floor(i/(a.columns*a.rows)),row=Math.floor(i/a.columns)%a.rows,col=i%a.columns;cells.push({index:i,layer,row,col,center:[col*pitch[0]+(a.pattern==='stagger'&&row%2?pitch[0]/2:0),layer*pitch[1]+size[1]/2,row*pitch[2]]});}
 const min=[Math.min(...cells.map(c=>c.center[0]))-size[0]/2,0,Math.min(...cells.map(c=>c.center[2]))-size[2]/2],max=[Math.max(...cells.map(c=>c.center[0]))+size[0]/2,Math.max(...cells.map(c=>c.center[1]))+size[1]/2,Math.max(...cells.map(c=>c.center[2]))+size[2]/2];
 const w=max[0]-min[0],h=max[1],d=max[2]-min[2];if(Math.max(w,h,d)>20000)throw Error('纸品阵列整体尺寸不能超过20000 mm');
 for(const c of cells){c.center[0]-=(min[0]+max[0])/2;c.center[2]-=(min[2]+max[2])/2;}
 return {config:a,size,cells,w,h,d,layers:cells.at(-1).layer+1};
}
function editPaperArray(f,patch){
 if(!supports(f,'paperArray')||f.obj)throw Error('此物品不支持纸品阵列');
 if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error(fields.paperArray.message);
 const paperArray={...paperArrayConfig(f),...patch},l=paperArrayLayout({...f,paperArray});
 return {...f,paperArray,w:l.w,d:l.d,h:l.h};
}
function clearPaperArray(f){
 const a=paperArrayConfig(f),r=definition(f)?.paperArray;if(!a||!f.paperArray)return {...f};
 const next={...f,w:a.unitW*r.columns,d:a.unitD*r.rows,h:a.unitH};delete next.paperArray;paperArrayLayout(next);return next;
}
function gardenLayout(f){
 const rule=definition(f)?.garden;if(!rule?.stepped||f.obj)return null;
 const lower=value(f,'rackLowerHeight'),upperDepth=value(f,'rackUpperDepth'),post=value(f,'rackPost'),board=value(f,'rackBoard'),gap=value(f,'rackSlatGap'),h=height(f);
 for(const key of ['rackLowerHeight','rackUpperDepth','rackPost','rackBoard','rackSlatGap']){const v=value(f,key),r=fields[key];if(!Number.isFinite(v)||v<r.min||v>r.max)throw Error(r.message);}
 if(lower>h-100)throw Error('上层台面须比下层至少高100mm');
 if(upperDepth>f.d-50||upperDepth<post*2+50)throw Error('上层深度须保留至少50mm阶梯退台及有效板面');
 if(post*4>=f.w||board+post>=lower)throw Error('立柱／板厚与架体尺寸冲突');
 return {lower,upperDepth,post,board,gap};
}
const footprintMinimum=(f,key)=>curtainMotor(f)?curtainMotor(f).footprintMin[key]:!f.obj&&definition(f)?.footprintMin?.[key]!==undefined?definition(f).footprintMin[key]:!f.obj&&definition(f)?.glass?(key==='w'?definition(f).glass.minWidth:definition(f).glass.minDepth):!f.obj&&definition(f)?.windowLining?(key==='w'?definition(f).windowLining.minWidth:definition(f).windowLining.minDepth):!f.obj&&key==='d'&&definition(f)?.telescopic?.leafDepth?definition(f).telescopic.panels*definition(f).telescopic.leafDepth:Number.isFinite(f?.[key])&&f[key]>0?Math.min(50,f[key]):50;
const height=f=>f.h??definition(f)?.height;
function dryingRackLayout(f){
 const spec=definition(f)?.dryingRack;if(!spec||f.obj)return null;
 const drop=height(f)-spec.raisedHeight,bottom=value(f,'mountHeight');
 if(!Number.isFinite(drop)||drop<0||drop>spec.maxDrop)throw Error(`晾衣架当前总高须为 ${spec.raisedHeight}–${spec.raisedHeight+spec.maxDrop} mm`);
 return {drop,bottom,top:bottom+height(f)};
}
function editDryingRackDrop(f,drop){
 const layout=dryingRackLayout(f),spec=definition(f)?.dryingRack;
 if(!layout||!Number.isFinite(drop)||drop<0||drop>spec.maxDrop)throw Error('晾衣架下降量须为 0–1500 mm');
 return {...editBottomHeight(f,layout.top-spec.raisedHeight-drop),h:spec.raisedHeight+drop};
}
function bottomMode(f){if(f?.obj)return 'offset';const r=definition(f),mode=r?.bottomElevation?.mode||'offset';return mode==='surface'&&(f.mountHeight!==undefined||r.standaloneSurface&&(f.counterElevation===undefined&&!f.counterLink&&!f.sinkNotch&&f.sinkBowlHeight===undefined&&!vesselSink(f)))?'offset':mode;}
const elevationOrigins=new WeakMap();
function elevationOriginal(f){return elevationOrigins.get(f)||f;}
function elevationSource(f){if(bottomMode(f)!=='offset'||f.mountHeight===undefined)return f;const source={...f};delete source.mountHeight;elevationOrigins.set(source,elevationOriginal(f));return source;}
function legacyBottom(f){const bottom=f.obj?0:nativeVertical(elevationSource(f))?.bottom;return Number.isFinite(bottom)?Math.abs(bottom)<1e-7?0:bottom:0;}
function bottomHeight(f){return bottomMode(f)==='offset'?(f.mountHeight??legacyBottom(f)):vertical(f)?.bottom??value(f,'mountHeight')??0;}
function elevationDelta(f){if(!f.obj&&f.bottomPhysical&&definition(f)?.bottomElevation.datumGap)return -definition(f).bottomElevation.datumGap;return bottomMode(f)==='offset'&&f.mountHeight!==undefined?f.mountHeight-legacyBottom(f):0;}
function editBottomHeight(f,bottom){
 if(!Number.isFinite(bottom)||bottom<0||bottom>fields.mountHeight.max)throw Error(fields.mountHeight.message);
 const next={...f},mode=bottomMode(f),delta=bottom-bottomHeight(f);
 if(Math.abs(delta)<1e-8&&mode!=='offset'&&mode!=='native')return next;
 if(mode==='mixer'){next.showerMixerHeight=showerInstallation(f).mixer+delta;validateField(next,'showerMixerHeight',next.showerMixerHeight);delete next.mountHeight;}
 else if(mode==='surface'){
  next.counterElevation=value(f,'counterElevation')??862;next.counterElevation+=bottom-(nativeVertical(next)?.bottom??0);
  validateField(next,'counterElevation',next.counterElevation);next.mountHeight=bottom;delete next.counterLink;
 }else {next.mountHeight=validateField(f,'mountHeight',bottom);if(!f.obj&&definition(f)?.bottomElevation.datumGap)next.bottomPhysical=true;}
 return next;
}
function elevatedRange(f,range){const d=elevationDelta(f);return range&&d?{...range,bottom:range.bottom+d,top:range.top+d}:range;}
function elevatedParts(f,parts){const d=elevationDelta(f);return !d?parts:parts?.map(p=>({...p,...(p.vertices?{vertices:p.vertices.map(([x,y,z])=>[x,y+d,z])}:{}),...(p.vertical?{vertical:{...p.vertical,bottom:p.vertical.bottom+d,top:p.vertical.top+d}}:{})}));}
function elevatedZones(f,zones){const d=elevationDelta(f);return !d?zones:zones.map(z=>({...z,...(z.slices?{slices:elevatedZones(f,z.slices)}:{}),...(z.ranges?{ranges:z.ranges.map(([a,b])=>[a+d,b+d])}:{}),...(z.sweep?.profile?{sweep:{...z.sweep,profile:z.sweep.profile.map(([x,y])=>[x,y+d])}}:{})}));}
const cabinetSpec=f=>definition(f)?.cabinet;
const cabinetBase=f=>f.type==='kitchenwall'?value(f,'mountHeight'):cabinetSpec(f)?.bottom??0;
const catalogMinimum=(f,key)=>curtainMotor(f)?curtainMotor(f).footprintMin[key]:!f.obj&&definition(f)?.footprintMin?.[key]!==undefined?definition(f).footprintMin[key]:!f.obj&&definition(f)?.glass?footprintMinimum(f,key):50;
function validateField(f,key,v){
 const rule=fields[key];if(!rule||!supports(f,key))throw Error(rule?.message||'不支持的产品参数：'+key);
 if(key==='curtainPrices'){
  if(!v||typeof v!=='object'||Array.isArray(v)||!Object.keys(v).length||
    Object.entries(v).some(([part,price])=>!Object.hasOwn(curtainPriceLabels,part)||curtainPriceKey(f,part)==='price'||!Number.isFinite(price)||price<0||price>1e7||
      part==='motor'&&curtainDrive(f).mode!=='electric'))throw Error(rule.message);
  return {...v};
 }
 if(key==='curtainDrive'){
  if(!v||typeof v!=='object'||Array.isArray(v))throw Error(rule.message);
  if(v.mode==='manual'&&Object.keys(v).length===1)return {mode:'manual'};
  if(v.mode!=='electric'||Object.keys(v).some(k=>!['mode','motor','label'].includes(k))||
     (!['pending','other'].includes(v.motor)&&!curtainMotors.some(motor=>motor.id===v.motor))||
     (Object.hasOwn(v,'label')&&(v.motor!=='other'||typeof v.label!=='string'||!v.label.trim()||v.label.length>120)))throw Error(rule.message);
  return {mode:'electric',motor:v.motor,...(v.label?{label:v.label.trim()}:{})};
 }
 if(key==='panelLinks'){
  if(!Array.isArray(v)||!v.length||v.length>1999)throw Error(rule.message);
  const targets=new Set();
  for(const entry of v){
   const id=entry?.targetId,methods=entry?.methods;
   if(!entry||Object.keys(entry).length!==2||typeof id!=='string'||!id.trim()||id.length>200||id===f.id||targets.has(id)||
      !Array.isArray(methods)||methods.length>2||new Set(methods).size!==methods.length||methods.some(m=>m!=='wired'&&m!=='mijia'))throw Error(rule.message);
   targets.add(id);
  }
  return v.map(({targetId,methods})=>({targetId,methods:[...methods]}));
 }
 if(key==='panelActions'){
  if(!Array.isArray(v)||!v.length||v.length>panelActions.maxActions)throw Error(rule.message);
  const seen=new Set(),keys=panelKeys(f);
  for(const entry of v){
   if(!entry||Object.keys(entry).length!==4||!Number.isInteger(entry.key)||!keys[entry.key]?.gestures.includes(entry.gesture)||
      !panelActions.actions.includes(entry.action)||typeof entry.targetId!=='string'||!entry.targetId.trim()||entry.targetId.length>200||
      entry.targetId===f.id)throw Error(rule.message);
   if(entry.action==='supply'&&!wiredSwitch(f))throw Error('无线开关不能向其他开关供电');
   const slot=JSON.stringify([entry.key,entry.gesture,entry.targetId]);
   if(seen.has(slot))throw Error('同一按键动作只能配置该设备一次');
   seen.add(slot);
  }
  return v.map(entry=>({...entry}));
 }
 if(key==='inventoryArray'){
  const r=definition(f).inventoryArray,keys=['id','index','columns','rows','gapX','gapZ','gapY','pattern','angle'];
  if(f.obj||!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||Object.keys(v).some(k=>!keys.includes(k))||typeof v.id!=='string'||!v.id||v.id.length>200||!Number.isInteger(v.index)||v.index<0||v.index>=r.maxCount||!['columns','rows'].every(k=>Number.isInteger(v[k])&&v[k]>=1&&v[k]<=r.maxAxis)||!['gapX','gapZ','gapY'].every(k=>Number.isFinite(v[k])&&v[k]>=r.minGap&&v[k]<=r.maxGap)||!r.patterns.includes(v.pattern)||!r.angles.includes(v.angle))throw Error(rule.message);
  inventoryArraySpacing(f,v);return {...v};
 }
 if(key==='paperArray'){if(!v||typeof v!=='object')throw Error(rule.message);paperArrayLayout({...f,paperArray:v});return {...v};}
 if(key==='pose3D'){if(!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite)||Math.abs(Math.hypot(...v)-1)>1e-7)throw Error(rule.message);return v.slice();}
 if(key==='tvImage'){
  if(f.obj||typeof v!=='string'||v.length>definition(f).tvScreen.maxDataLength||!/^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)[A-Za-z0-9+/]*={0,2}$/.test(v))throw Error(rule.message);
  return v;
 }
 if(key==='manifoldLengths'){const r=definition(f).manifold;if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==2||!['upper','lower'].every(k=>Object.hasOwn(v,k)&&typeof v[k]==='number'&&Number.isFinite(v[k])&&v[k]>=r.minRun&&v[k]<=r.maxLeft))throw Error(rule.message);return v;}
 if(key==='sinkNotch'){const r=definition(f).notch;if(f.obj||!v||Object.keys(v).some(k=>!['side','width','depth'].includes(k))||!['left','right'].includes(v.side)||![v.width,v.depth].every(Number.isFinite)||v.width<r.min||v.depth<r.min||v.width>f.w-r.margin||v.depth>f.d-r.margin)throw Error('水槽后角缺口宽深至少 20 mm，剩余宽深至少 80 mm');return v;}
 if(key==='hobCutout'){
  const limits=definition(f).hobCutout;
  if(f.obj)throw Error('自定义模型不支持灶具开孔参数');
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['w','d'].includes(k))||Object.values(v).some(n=>typeof n!=='number'||!Number.isFinite(n)||n<limits.min||n>limits.max))throw Error(`开孔宽／深须为 ${limits.min}–${limits.max} mm`);
  const size=hobCutout({...f,hobCutout:v});if(size.w>f.w||size.d>f.d)throw Error('开孔宽／深不能超过灶具面板宽／深');return v;
 }
 if(key==='hoodGeometry'){
  const limits=definition(f).hoodGeometry,keys=['bodyHeight','coverWidth','coverDepth'];
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k))||Object.values(v).some(n=>typeof n!=='number'||!Number.isFinite(n)||n<limits.min||n>limits.max))throw Error('烟机分段尺寸须为 10–20000 mm');
  const spec=hoodInstallation({...f,hoodGeometry:v});
  if(spec.bodyHeight>=height(f)||spec.coverWidth>f.w||spec.coverDepth>f.d)throw Error('主机高度须小于总高，装饰罩宽／深不能超过整机宽／深');return v;
 }
 if(key==='kitchen'){kitchen().validate({...f,kitchen:v});return v;}if(key==='counterLink'){kitchen().validateLink({...f,counterLink:v});return v;}
 const finite=n=>typeof n==='number'&&Number.isFinite(n);
 const valid=rule.point?v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>['x','y','z'].includes(k))&&[v.x,v.y,v.z].every(finite)&&Math.abs(v.x)<=1e6&&Math.abs(v.y)<=1e6&&v.z>=0&&v.z<=20000
  :rule.string?typeof v==='string'&&!!v.trim()&&v.length<=rule.max:rule.boolean?typeof v==='boolean':rule.values?rule.values.includes(v):finite(v)&&v>=rule.min&&v<=rule.max;
 if(['windowSurroundThickness','windowSurroundSides'].includes(key))windowLining({...f,[key]:v});if(!valid||rule.integer&&!Number.isInteger(v))throw Error(rule.message);if(key==='foldingChairFolded'&&f.inventoryArray)inventoryArraySpacing({...f,foldingChairFolded:v},f.inventoryArray);if(['pipeBoxThickness','pipeBoxShape','pipeBoxOpenSide','pipeBoxCorner'].includes(key))pipeBoxPanels({...f,[key]:v});return v;
}
// Optional layout reference in plan millimetres. Like the furniture ID it
// survives product replacement, independently of product-specific fields.
function validClearanceBox(box){
 return Array.isArray(box)&&box.length===4&&box.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e7)&&box[2]>box[0]&&box[3]>box[1];
}
function validate(f){
 const lift=definition(f)?.liftDesk;
 if(lift&&!f.obj&&(![f.w,f.d,height(f)].every(Number.isFinite)||f.w<lift.minWidth||f.w>lift.maxWidth||f.d<lift.minDepth||f.d>lift.maxDepth||height(f)<lift.minHeight||height(f)>lift.maxHeight))
  throw Error(`DL09 Max 布局模型宽 ${lift.minWidth}–${lift.maxWidth}、深 ${lift.minDepth}–${lift.maxDepth}、高 ${lift.minHeight}–${lift.maxHeight} mm`);
 if(f.clearanceBox!==undefined&&!validClearanceBox(f.clearanceBox))throw Error('家具测距边界框无效');
 const motor=curtainMotor(f);if(motor&&(!motor.styles.includes(value(f,'curtainStyle'))||![f.w,f.d,height(f)].every(Number.isFinite)||f.w<motor.footprintMin.w||f.d<motor.footprintMin.d||height(f)<motor.minHeight))throw Error(`${motor.model} 布局模型适用于${motor.styles.map(style=>style==='single'?'单开':'双开').join('／')}，宽至少 ${motor.footprintMin.w}、深至少 ${motor.footprintMin.d}、高至少 ${motor.minHeight} mm`);if(definition(f)?.dryingRack)dryingRackLayout(f);if(definition(f)?.coveLight&&!f.obj)coveLightLayout(f);if(f.paperArray!==undefined){validateField(f,'paperArray',f.paperArray);const l=paperArrayLayout(f);if(['w','d','h'].some(k=>!Number.isFinite(f[k])||Math.abs(f[k]-l[k])>.001))throw Error('纸品阵列整体尺寸须与单件和排列一致');}if(definition(f)?.feedingFrame&&!f.obj)(root.FurnishPetFeedingCore||require('./pet-feeding-core.js')).layout(f);const tower=!f.obj&&definition(f)?.catTower;if(tower&&(!Number.isFinite(height(f))||height(f)<tower.minHeight||height(f)>tower.maxHeight))throw Error(`通天柱模型高度须为${tower.minHeight}–${tower.maxHeight}mm`);artGlass(f);gardenLayout(f);const garden=definition(f)?.garden;if(!f.obj&&garden?.kind==='rack'&&(![f.w,f.d,height(f)].every(Number.isFinite)||f.w<garden.minWidth||f.d<garden.minDepth||height(f)<garden.minHeight))throw Error(`开放花架宽至少${garden.minWidth}、深至少${garden.minDepth}、高至少${garden.minHeight}mm`);windowLining(f);const cb=definition(f)?.cornerBookcase;if(!f.obj&&cb&&(f.w<cb.minWidth||f.d<cb.minDepth||height(f)<cb.minHeight))throw Error(`转角书柜布局草模宽深至少${cb.minWidth}、高至少${cb.minHeight} mm`);const st=definition(f)?.sideTable;if(!f.obj&&st&&(f.w<st.minWidth||f.d<st.minDepth||height(f)<st.minHeight))throw Error(`边几布局草模宽至少${st.minWidth}、深至少${st.minDepth}、高至少${st.minHeight} mm`);if(definition(f)?.covering&&f.type!=='curtain'&&(![f.w,f.d,height(f)].every(Number.isFinite)||f.w<100||f.d<20||height(f)<100))throw Error('通用窗饰模型宽至少100、深至少20、高至少100mm');pocketLayout(f);if(!f.obj&&definition(f)?.telescopic?.leafDepth)slidingTracks(f);for(const key of Object.keys(fields))if(f[key]!==undefined)validateField(f,key,f[key]);manifoldLayout(f);if(family(f,'pipe-box')&&!f.obj)pipeBoxPanels(f);if(vesselSink(f)&&(![f.w,f.d].every(v=>Number.isFinite(v)&&v>=definition(f).vessel.minSize)))throw Error('台上盆宽深至少 80 mm');return f;}
// User-facing kinds are independent of renderer IDs, product identities and plan names.
const kindGroups={
 '艺术玻璃隔断':'art_glass_partition', '石英石窗台板':'quartz_sill', '木制窗套':'window_surround',
 '叠放方凳':'stool_citylong_370', '占位体':'block', '平板灯':'panel_light_300x600', '浴霸':'bath_heater_aopu_se2 bath_heater_300x600',
 '筒灯':'downlight_philips_dl269', '地暖分水器':'heating_manifold', '强电箱':'electrical_box_strong', '弱电箱':'electrical_box_weak',
 '鱼缸':'aquarium_mijia_2pro', '燃气灶':'stove stove_fotile_th36b', '抽油烟机':'rangehood_fotile_jcd10ta rangehood_fotile_03_jcd10ta',
 '冰箱':'fridge fridge_french_drawer', '洗衣机':'washer washer_littleswan_tg10k60w', '烘干机':'dryer',
 '电热水器':'waterheater waterheater_flat', '电视':'tv', '立式空调':'aircon aircon_midea_ultra_2hp', '壁挂空调':'acwall',
 '洗碗机':'dishwasher dishwasher_mijia_countertop', '净水器':'water_purifier_mijia_1200g', '茶吧机':'tea_bar_mijia_pro',
 '空气净化器':'purifier', '扫拖机器人':'robot_p20max', '扫拖机器人套装':'robot_p20max_tank robot_p20max_plumbed',
 '管道包覆柜':'pipebox', '收纳柜':'cabinet', '床头柜':'nightstand', '衣柜':'wardrobe', '斗柜':'chest',
 '书柜':'bookshelf bookshelf_yeswood_y52y09 bookshelf_yeswood_y00y06 bookshelf_yeswood_y00y06058', '电视柜':'tvstand', '鞋柜':'shoecab', '床':'bed', '婴儿床':'crib',
 '单人沙发椅':'armchair armchair_yeswood_y09hs armchair_yeswood_berlin', '沙发':'sofa sofa_yeswood_cherry sofa_bed_yeswood_y107h03', '转角沙发':'cornersofa', '懒人沙发':'beanbag',
 '茶几':'coffeetable coffeetable_yeswood_cherry', '茶台':'tea_table_800', '梳妆台':'dresser', '书桌':'desk',
 '圆桌':'roundtable', '边几':'sidetable sidetable_tmall_635382906309', '餐桌':'table',
 '折叠餐桌':'table_folding_1100 table_folding_1200 table_folding_1300', '岛台':'island', '橱柜':'counter',
 '水槽':'ksink sink_arrow_680 sink_arrow_750', '厨房吊柜':'kitchenwall', '蒸烤箱高柜':'ovencol',
 '换鞋凳':'bench bench_yeswood_oak', '椅子':'chair chair_yeswood_s05118 chair_ikea_vihals', '吧椅':'barstool', '办公椅':'officechair',
 '浴室柜':'vanity', '马桶':'toilet', '淋浴房':'shower', '花洒':'shower_arrow_cream', '浴缸':'bathtub',
 '落地灯':'floorlamp', '吊灯':'pendant', '飘窗垫':'baycushion', '地毯':'rug', '布帘':'curtain', '纱帘':'curtain_sheer','窗帘电机':'accessory_curtain_mijia_3_pro',
 '百叶帘':'blind_venetian', '蜂巢帘':'blind_honeycomb', '柔纱帘':'blind_zebra', '竹帘':'blind_bamboo', '卷帘':'blind_roller',
 '置物架':'balcony_plant_rack balcony_plant_rack_step', '绿植':'plant plant_clivia plant_spider plant_peperomia', '装饰画':'wallart', '镜子':'mirror', '钢琴':'piano', '跑步机':'treadmill',
 '口袋门':'pocketdoor_double pocketdoor_triple', '推拉门':'slidingdoor', '联动推拉门':'telescopicdoor20 doubleslidingdoor tripleslidingdoor',
 '联动推拉窗':'tripleslidingwindow', '猫爬架':'cat_tree', '宠物喂食器':'pet_feeder_mijia_2', '猫砂盆':'litter_box', '晾衣架':'dryingrack',
 '自定义家具':'custom customround'
};
const kinds=Object.freeze(Object.fromEntries(Object.entries(kindGroups).flatMap(([kind,ids])=>ids.split(' ').map(id=>[id,kind]))));
const floorSamples=Object.freeze([
 Object.freeze({id:'oak_wood_planks',name:'自然橡木直铺',repeatMm:1200}),
 Object.freeze({id:'pale_matte_oak',name:'浅哑光橡木',repeatMm:2400,roughnessTexture:false,formatVersion:121}),
 Object.freeze({id:'plank_flooring_04',name:'深棕木直铺',repeatMm:2000}),
 Object.freeze({id:'herringbone_parquet',name:'木地板人字拼',repeatMm:3400}),
 Object.freeze({id:'interior_tiles',name:'米色方砖',repeatMm:1900})
]);
const floorSample=id=>floorSamples.find(sample=>sample.id===id);
const tileSheens=Object.freeze([
 Object.freeze({id:'satin',name:'柔光砖',description:'宽而柔的反光'}),
 Object.freeze({id:'gloss',name:'亮面砖',description:'清晰的窗光倒影'}),
 Object.freeze({id:'matte',name:'哑光砖',description:'低反光，亮斑很淡'})
]);
const tileSheen=id=>tileSheens.find(sheen=>sheen.id===id);
const supportsTileSheen=(kind,sample)=>sample?sample==='interior_tiles':(root.FurnishFloorFinish||require('./floor-finish-core.js')).tiled(kind);
const interiorDoorLeaves=Object.freeze({
 original:{name:'原有门扇',en:'Original',color:'#efe6d8',casing:'none'},
 flush:{name:'平板木门',en:'Flush wood door',color:'#e7ded1',casing:'flat-double'},
 panel:{name:'框板木门',en:'Recessed-panel wood door',color:'#e7ded1',casing:'flat-double',shape:'panel'},
 frosted:{name:'窄框磨砂玻璃门',en:'Slim-frame frosted glass',color:'#343638',casing:'narrow-double',glass:'mist'},
 reeded:{name:'窄框长虹玻璃门',en:'Slim-frame fluted glass',color:'#343638',casing:'narrow-double',glass:'reeded'}
});
const interiorDoorCasings=Object.freeze({
 auto:{name:'随门扇样式',en:'Match door style'},
 none:{name:'无遮边套线',en:'No casing'},
 'flat-double':{name:'平板双包套',en:'Flat double-sided casing',profile:[[54,9]]},
 'stepped-double':{name:'阶梯双包套',en:'Stepped double-sided casing',profile:[[58,8],[27,5]]},
 'narrow-double':{name:'窄边双包套',en:'Slim double-sided casing',profile:[[26,6]]},
 'narrow-single':{name:'窄边单包套（原开启对侧）',en:'Slim single-sided casing (opposite original swing)',profile:[[26,6]],single:true}
});
const interiorDoorAppearance=Object.freeze({formatVersion:110,leaves:interiorDoorLeaves,casings:interiorDoorCasings});
const styleAppearance=Object.freeze({formatVersion:97,materialFormatVersion:105,tileSheenFormatVersion:106,wallTileMaterialFormatVersion:107,interiorDoorAppearance,floorSamples,floorSample,tileSheens,tileSheen,supportsTileSheen,scopes:['cabinet','curtains','furniture','frames','bays','floors'],surfaces:['floor','bay','frame'],palette:['front','body','soft','wood','textile','sheer','pop','frame','bay','floor']});
function styleRole(f){
 if(!f||f.obj)return null;const r=definition(f);if(!r)return null;
 if(r.family==='window-covering')return r.covering?.kind==='sheer'?'sheer':'textile';
 if(r.family==='sliding'||r.family==='pocket-door')return 'frame';
 const k=kind(f);if(k==='单人沙发椅')return 'pop';if(['床','沙发','转角沙发','懒人沙发','椅子','办公椅','吧椅','换鞋凳','飘窗垫'].includes(k))return 'soft';
 if(['茶几','茶台','梳妆台','书桌','圆桌','边几','餐桌','折叠餐桌','婴儿床','岛台','置物架','书柜'].includes(k))return 'wood';if(k==='地毯')return 'textile';return null;
}
function kind(f){const id=typeof f==='string'?f:f?.type;return definition(f)?.kind||(Object.hasOwn(kinds,id)?kinds[id]:'未分类');}
const kettleNames=/(?:[电電][热熱]?|[热熱])水[壶壺]/g;
function matchesSearch(fields,query){
 const text=fields.join(' ').toLowerCase();
 let alternate;
 return query.trim().toLowerCase().split(/\s+/).every(word=>{
  if(text.includes(word))return true;
  if(!word.match(kettleNames))return false;
  alternate??=text.replace(kettleNames,'热水壶');
  return alternate.includes(word.replace(kettleNames,'热水壶'));
 });
}
function supportsAction(f,action){return !f?.obj&&!!definition(f)?.actions?.includes(action);}
// Exact historical defaults only: personal plan names are never inferred or overwritten.
function upgradeIdentity(f){return f.type==='washer_littleswan_tg10k60w'&&f.name==='小天鹅 TG10K60W · 10kg'?{...f,name:'小天鹅洗衣机 TG10K60W · 10kg'}:f;}
// Drain seats are relative to the sink reference plane, in local millimetres.
const sinkDrainModel=Object.freeze({id:'arrow-ae59120-2',version:5,inlet:110,outlet:50,seat:465,compactDrop:340,faceParts:Object.freeze(['top-flange','top-strainer'])});
// AE5575459G23-YNC. The hole centre is scaled from the 750 x 450 plan,
 // not the 185.5 dimension of the small front mounting hole.
function arrow750Layout(f){
 if(f.type!=='sink_arrow_750')return null;
 const sx=f.w/750,sz=f.d/450;
 return {x:-195*sx,z:-75*sz,trayW:226.5*sx,trayD:161.5*sz,
  tapX:158*sx,capX:323*sx,tapZ:-173*sz,deckX:115*sx,deckZ:-133*sz};
}
function sinkOutlet(f, customInset=false){
 if(f.obj)return null;
 const layout=arrow750Layout(f);
 if(layout)return {x:layout.x,z:layout.z,level:-height(f)*237/240,reference:value(f,'counterElevation'),opening:110};
 if(family(f,'arrow-sink'))return {x:-(f.w-40)*.27,z:f.d*411/450*.12,level:-height(f)*200/240,reference:value(f,'counterElevation'),opening:110};
 if(f.type!=='ksink')return null;
 const reference=f.counterElevation??862;
 if(vesselSink(f))return {x:0,z:0,level:0,reference,opening:definition(f).vessel.drain,vessel:true};
 if(customInset||f.sinkNotch||f.sinkBowlHeight!==undefined){
  const {rim,floor}=definition(f).notch,w=f.w-2*rim,d=f.d-2*rim,n=f.sinkNotch;
  // A large back-corner notch may cut through the centre. Pick the larger
  // clear rectangle when a centred flange would touch the notch or a wall.
  const candidates=[[0,0,Math.min(w,d)/2]];
  if(n){
   const side=n.side==='left'?1:-1;
   candidates[0][2]=Math.min(candidates[0][2],Math.hypot(Math.max(0,w/2-n.width),Math.max(0,d/2-n.depth)));
   candidates.push([side*n.width/2,0,Math.min(w-n.width,d)/2],[0,n.depth/2,Math.min(w,d-n.depth)/2]);
  }
  const [x,z,radius]=candidates[0][2]>=sinkDrainModel.inlet/2?candidates[0]:candidates.reduce((a,b)=>a[2]>=b[2]?a:b);
  return {x,z,level:floor-sinkBodyDepth(f),reference,opening:Math.max(0,Math.min(sinkDrainModel.inlet,2*radius)),inset:true};
 }
 return {x:f.w>=750?-f.w*.23:0,z:30,level:4,reference,opening:null,legacy:true};
}
function sinkDrainPartVisible(placement,name){
 if(name.startsWith('compact-'))return !placement.return750;
 if(name.startsWith('return750-')||['outlet-bellows','outlet-smooth','outlet-lower-bellows','outlet-tail'].includes(name))return placement.return750;
 return placement.flange||!sinkDrainModel.faceParts.includes(name);
}
function sinkDrainPlacement(f, customInset=false){
 if(f.sinkDrain!==sinkDrainModel.id)return null;
 const p=sinkOutlet(f,customInset);
 if(!p)return null;
 const featured=p.inset&&p.opening===sinkDrainModel.inlet;
 // Ceramic and undersized custom mouths retain their original openings.
 // Use a short alignment stub to show the shared axis on these models.
 const stub=p.vessel?40:p.inset&&!featured?definition(f).notch.floor:0;
 const drop=stub||(p.legacy?12:3);
 const return750=f.type==='sink_arrow_750'&&f.w===750&&f.d===450&&height(f)===240;
 return {...p,return750,drop:return750?sinkDrainModel.seat:sinkDrainModel.compactDrop,seat:p.level-drop,flange:!p.vessel&&(!p.inset||featured),stub};
}
const sinkBodyDepth=f=>f.sinkBowlHeight??definition(f).notch.bodyDepth;
const vesselSink=f=>f?.type==='ksink'&&!f.obj&&value(f,'sinkStyle')==='vessel';
// Imported OBJ furniture uses its placement envelope in plan geometry.
// Keep the mesh on the original record for rendering, editing and saves.
const planFurnitureInput=f=>f.obj?{...f,obj:true}:f;
// Report broken model records without migrating, deleting or rewriting them.
function modelError(f){try{validate(f);if(f.cabinet)(root.FurnishCabinet||require('./cabinet-core.js')).validate(f);return null;}catch(e){return e.message||String(e);}}
function downlightSpec(f){
 const spec=!f?.obj&&definition(f)?.downlight;if(!spec)return null;
 if(!spec.flux)return {watts:spec.watts,kelvin:spec.kelvin,lumens:spec.lumens,previewLumens:spec.previewLumens,color:spec.color,beam:spec.beam,photometry:'estimated-preview'};
 const watts=value(f,'downlightWatts'),kelvin=value(f,'downlightKelvin');validateField(f,'downlightWatts',watts);validateField(f,'downlightKelvin',kelvin);
 return {watts,kelvin,lumens:spec.flux[watts][kelvin],color:spec.colors[kelvin],beam:spec.beam};
}
function editDownlight(f,key,v){
 if(!definition(f)?.downlight||!['downlightWatts','downlightKelvin'].includes(key)||f.obj)throw Error('不支持的筒灯参数');
 validateField(f,key,v);const next={...f,[key]:v};
 if(next.name==='飞利浦品焕筒灯 DL269 · 5W 4000K')next.name='飞利浦品焕筒灯 DL269';
 if(next.model==='品焕 DL269 · 5W 4000K')next.model=definition(f).identity.model;
 return next;
}
function initial(f){
 const result={};for(const key of definition(f)?.create||[]){
  if(key==='kitchen'&&f.type==='kitchenwall'&&(!Number.isFinite(f.w)||!Number.isFinite(f.d)))continue;
  if(key==='manifoldLengths'){
   const r=definition(f).manifold,upper=(f.w??r.width)-r.endWidth-(value(f,'manifoldLoops')-1)*r.pitch;
   result[key]={...(f.manifoldLengths??{upper,lower:Math.min(330,upper)})};
  }else result[key]=key==='kitchen'?kitchen().defaults(f):value(f,key);
 }
 if(bottomMode(f)==='offset')result.mountHeight=definition(f)?.bottomElevation.newBottom??bottomHeight(f);
 if(!f.obj&&definition(f)?.bottomElevation.datumGap)result.bottomPhysical=true;
 return {...result,...(definition(f)?.defaultFrontClearance!==undefined?{frontClearance:definition(f).defaultFrontClearance}:{}),...definition(f)?.identity};
}
// Static vertical boards; top/bottom stay open. Missing shape retains the legacy U. All values are mm.
// Tea bar door geometry, shared by production, plan symbols and opening checks.
function teaBarDoors(f){
 const r=definition(f)?.teaBar;if(!r||f.obj)return [];
 const sx=f.w/r.width,sz=f.d/r.depth,sy=height(f)/r.height;
 return r.doors.map(door=>{
  const polygon=degrees=>{const a=degrees*Math.PI/180;return [[-r.width/2-r.hingeX,-r.thickness/2],[r.width/2-r.hingeX,-r.thickness/2],[r.width/2-r.hingeX,r.thickness/2],[-r.width/2-r.hingeX,r.thickness/2]].map(([x,z])=>[(r.hingeX+x*Math.cos(a)-z*Math.sin(a))*sx,(r.front+x*Math.sin(a)+z*Math.cos(a))*sz]);};
  return {...door,bottom:door.bottom*sy,top:door.top*sy,open:!!value(f,door.key),poly:polygon(value(f,door.key)?r.angle:0),polygon};
 });
}
function teaBarOpeningZones(f){return elevatedZones(f,nativeTeaBarOpeningZones(elevationSource(f)));}
function nativeTeaBarOpeningZones(f){
 const r=definition(f)?.teaBar;if(!r||f.obj)return [];
 const hull=points=>{const sorted=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]),cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),half=ps=>{const out=[];for(const p of ps){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p);}return out;};return [...half(sorted).slice(0,-1),...half(sorted.slice().reverse()).slice(0,-1)];};
 const a=(f.rot||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a),transform=([x,y])=>{x*=f.flip?-1:1;return [(f.cx||0)+x*co-y*si,(f.cy||0)+x*si+y*co];};
 return teaBarDoors(f).map((d,column)=>({kind:'cabinetdoor',column,section:d.section,poly:hull(Array.from({length:51},(_,i)=>d.polygon(r.angle*i/50)).flat()).map(transform),ranges:[[d.bottom,d.top]]}));
}
// Full-width horizontal boards cap the two side boards. No back or face trim.
function artGlass(f){
 const r=definition(f)?.glass;if(!r||f.obj)return null;
 const h=height(f),bottom=value(f,'mountHeight'),pattern=value(f,'artGlassPattern');
 if(![f.w,f.d,h,bottom].every(Number.isFinite)||f.w<r.minWidth||f.w>r.maxSize||h<r.minHeight||h>r.maxSize||f.d<r.minDepth||f.d>r.maxDepth||bottom<0||bottom>fields.mountHeight.max)throw Error('艺术玻璃宽高须为100–6000、厚度3–30、底部离地0–20000 mm（软件范围，非安装要求）');
 if(!Object.hasOwn(artGlassPatterns,pattern))throw Error(fields.artGlassPattern.message);
 return {w:f.w,d:f.d,h,bottom,pattern};
}
function windowLining(f){
 const rule=definition(f)?.windowLining;if(!rule||f.obj)return null;
 const w=f.w,d=f.d,h=height(f),bottom=value(f,'mountHeight');
 if(![w,d,h,bottom].every(Number.isFinite)||w<rule.minWidth||d<rule.minDepth||h<rule.minHeight||Math.max(w,d,h)>rule.maxSize||bottom<0||bottom>fields.mountHeight.max)throw Error('窗台板／窗套尺寸或离地高度无效');
 if(rule.kind==='stone')return {kind:'stone',parts:[{key:'slab',x:0,z:0,w,d,h,bottom}]};
 const t=value(f,'windowSurroundThickness'),sides=value(f,'windowSurroundSides'),four=sides==='four';
 if(!fields.windowSurroundSides.values.includes(sides))throw Error(fields.windowSurroundSides.message);
 if(!Number.isFinite(t)||t<fields.windowSurroundThickness.min||t>fields.windowSurroundThickness.max)throw Error(fields.windowSurroundThickness.message);
 const clearWidth=w-2*t,clearHeight=h-(four?2:1)*t;
 if(clearWidth<=0||clearHeight<=0)throw Error('窗套板厚须保留正的内部净宽与净高');
 return {kind:'wood',sides,thickness:t,clearWidth,clearHeight,parts:[
  {key:'left',x:-(w-t)/2,z:0,w:t,d,h:clearHeight,bottom:bottom+(four?t:0)},
  {key:'right',x:(w-t)/2,z:0,w:t,d,h:clearHeight,bottom:bottom+(four?t:0)},
  {key:'top',x:0,z:0,w,d,h:t,bottom:bottom+h-t},
  ...(four?[{key:'bottom',x:0,z:0,w,d,h:t,bottom}]:[])
 ]};
}
function pipeBoxSignature(f){
 if(!family(f,'pipe-box')||f.obj)return null;
 const shape=value(f,'pipeBoxShape');return [shape,shape==='three'?value(f,'pipeBoxOpenSide'):shape==='two'?value(f,'pipeBoxCorner'):null];
}
function pipeBoxSides(f){
 if(!family(f,'pipe-box')||f.obj)return null;
 const [shape,direction]=pipeBoxSignature(f),sides=['left','right','front','back'];
 if(!fields.pipeBoxShape.values.includes(shape))throw Error(fields.pipeBoxShape.message);
 if(shape==='four')return sides;
 const key=shape==='three'?'pipeBoxOpenSide':'pipeBoxCorner';
 if(!fields[key].values.includes(direction))throw Error(fields[key].message);
 return sides.filter(side=>shape==='three'?side!==direction:direction.split('-').includes(side));
}
function pipeBoxPanels(f){
 if(!family(f,'pipe-box')||f.obj)return null;
 const w=f.w,d=f.d,h=height(f),t=value(f,'pipeBoxThickness'),bottom=value(f,'mountHeight'),sides=pipeBoxSides(f),rule=fields.pipeBoxThickness;
 if(f.cabinet||f.kitchen)throw Error('包管柜不支持内部柜体结构');
 if(![w,d,h,t,bottom].every(Number.isFinite)||w<50||d<50||h<10||Math.max(w,d,h)>20000||t<rule.min||t>rule.max||bottom<0||bottom>fields.mountHeight.max)throw Error('包管柜尺寸或离地高度无效');
 const has=side=>sides.includes(side),widthBoards=Number(has('left'))+Number(has('right')),depthBoards=Number(has('front'))+Number(has('back'));
 if(widthBoards*t>=w||depthBoards*t>=d)throw Error(`包管柜外宽须大于${widthBoards===2?'两倍':''}板厚，外深须大于${depthBoards===2?'两倍':''}板厚`);
 return sides.map(key=>key==='left'||key==='right'?{key,w:t,d:d-depthBoards*t,h,x:(key==='left'?-1:1)*(w-t)/2,z:(Number(has('back'))-Number(has('front')))*t/2,bottom}:{key,w,d:t,h,x:0,z:(key==='front'?1:-1)*(d-t)/2,bottom});
}
// Missing overrides retain the historical opening; explicit values are absolute mm.
function hobCutout(f){const spec=definition(f)?.hobCutout;if(!spec||f.obj)return null;return {w:f.hobCutout?.w??(spec.widthRatio===undefined?f.w-spec.inset:f.w*spec.widthRatio),d:f.hobCutout?.d??(spec.depthRatio===undefined?f.d-spec.inset:f.d*spec.depthRatio)};}
function editHobCutout(f,key,n){if(f.locked)throw Error('家具已锁定，请先解锁');const next={...f,hobCutout:{...f.hobCutout,[key]:n}};validateField(next,'hobCutout',next.hobCutout);return next;}
// w/d describe the current horizontal bounding box. Missing pose reads round,
// without migrating old instances. Keep the physical frame fixed when folding.
function foldingTableGeometry(f){
 const spec=definition(f)?.folding;if(!spec||f.obj)return null;
 const pose=value(f,'foldingTablePose'),ratio=pose==='capsule'?spec.closedDepth/spec.diameter:pose==='single'?spec.singleDepth/spec.diameter:1;
 const fullDepth=f.d/ratio,cut=fullDepth*(spec.singleDepth/spec.diameter-.5),backCut=fullDepth*(spec.closedDepth/spec.diameter)-cut;
 const offset=pose==='single'?(fullDepth-f.d)/2:pose==='capsule'?(backCut-cut)/2:0;
 return {...spec,pose,fullDepth,cut,backCut,offset,ratio};
}
function editFoldingTablePose(f,pose){
 if(pose===undefined){const poses=fields.foldingTablePose.values;pose=poses[(poses.indexOf(value(f,'foldingTablePose'))+1)%poses.length];}
 if(f.locked)throw Error('家具已锁定，请先解锁');validateField(f,'foldingTablePose',pose);
 const old=foldingTableGeometry(f);if(!old)throw Error('当前模型不支持折叠桌形态');
 const spec=definition(f).folding,ratio=pose==='capsule'?spec.closedDepth/spec.diameter:pose==='single'?spec.singleDepth/spec.diameter:1;
 const depth=old.fullDepth*ratio,next={...f,foldingTablePose:pose,d:Math.abs(depth-Math.round(depth*1e6)/1e6)<1e-8?Math.round(depth*1e6)/1e6:depth},geom=foldingTableGeometry(next),delta=old.offset-geom.offset,a=(f.rot||0)*Math.PI/180;
 if(next.d<50||next.d>20000)throw Error('切换后的深度须为 50–20000 mm');
 next.cx=f.cx-Math.sin(a)*delta;next.cy=f.cy+Math.cos(a)*delta;return next;
}
// Shared sampled circle segments for the production slabs and SVG outline.
function foldingTableOutline(f,region='visible'){
 const s=foldingTableGeometry(f);if(!s)return null;
 const low=region==='front'?s.cut:region==='back'?-s.fullDepth/2:region==='center'||s.pose==='capsule'?-s.backCut:-s.fullDepth/2;
 const high=region==='back'?-s.backCut:region==='front'?s.fullDepth/2:region==='center'||s.pose!=='round'?s.cut:s.fullDepth/2;
 const angle=v=>Math.asin(Math.max(-1,Math.min(1,2*v/s.fullDepth))),a=angle(low),b=angle(high),points=[];
 const n=Math.max(8,Math.ceil((b-a)*48/Math.PI));
 const angles=Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);if(a<0&&b>0)angles.push(0);angles.sort((x,y)=>x-y);
 for(const t of angles)points.push([f.w/2*Math.cos(t),s.fullDepth/2*Math.sin(t)+s.offset]);
 for(const t of [...angles].reverse())points.push([-f.w/2*Math.cos(t),s.fullDepth/2*Math.sin(t)+s.offset]);return points;
}
// Full opening reservation is independent of the current display pose. Only the
// Reservation covers depth-scaled reference and fitted rigid leaf reach; installation distances stay absolute mm.
function dishwasherInstallation(f){
 const def=definition(f);if(!def?.foldDoor||f.obj)return null;const spec=def.foldDoor,bottom=value(f,'mountHeight'),h=height(f),extension=Math.max(f.d*(spec.openDepth-spec.nominalDepth)/spec.nominalDepth,250*h/spec.nominalHeight);
 return {...def.installation,bottom,top:bottom+h,extension,openDepth:f.d+extension,openingBottom:bottom+Math.min(h*spec.openingBottom/spec.nominalHeight,70*h/spec.nominalHeight-18*Math.min(h/spec.nominalHeight,f.d/spec.nominalDepth)),openingTop:bottom+h*spec.openingTop/spec.nominalHeight,nominal:Math.abs(f.w-spec.nominalWidth)<1e-6&&Math.abs(f.d-spec.nominalDepth)<1e-6&&Math.abs(h-spec.nominalHeight)<1e-6};
}
// Legacy bottom datum is read, never filled into saved records implicitly.
function showerInstallation(f){const nominal=types.shower_arrow_cream.height,offset=646.889539615265*(f.h??nominal)/nominal,mixer=f.showerMixerHeight??(f.mountHeight!==undefined?f.mountHeight+offset:types.shower_arrow_cream.defaults.showerMixerHeight),bottom=mixer-offset;return {mixer,bottom,top:bottom+(f.h??nominal)*(1+(value(f,'showerRise')-types.shower_arrow_cream.defaults.showerRise)/nominal)};}
// Matches the production JCD10TA chimney; these are model dimensions, not installation clearances.
function hoodInstallation(f){
 const rule=definition(f),shape=rule?.hoodShape;
 if(!shape||f.obj)return null;
 const h=height(f),bodyHeight=f.hoodGeometry?.bodyHeight??h*shape.bodyHeight/rule.height;
 const coverDepth=f.hoodGeometry?.coverDepth??f.d*shape.coverDepth/shape.depth;
 const duct=shape.duct&&{...shape.duct,z:shape.duct.fromWall-f.d/2};
 return {bodyHeight,coverHeight:h-bodyHeight,coverWidth:f.hoodGeometry?.coverWidth??f.w*shape.coverWidth/shape.width,coverDepth,coverOffset:(coverDepth-f.d)/2,...(duct?{duct}:{})};
}
function editHoodGeometry(f,key,n){
 if(f.locked)throw Error('家具已锁定，请先解锁');
 const next={...f,hoodGeometry:{...f.hoodGeometry,[key]:n}};validateField(next,'hoodGeometry',next.hoodGeometry);return next;
}
// Outer resizing retains each section's proportion; individual section edits use absolute mm.
function resizeHoodGeometry(f,next){
 if(f.hoodGeometry){next.hoodGeometry={...f.hoodGeometry};for(const [key,axis] of [['bodyHeight','h'],['coverWidth','w'],['coverDepth','d']])if(f.hoodGeometry[key]!==undefined)next.hoodGeometry[key]*=(axis==='h'?height(next)/height(f):next[axis]/f[axis]);validateField(next,'hoodGeometry',next.hoodGeometry);}return next;
}
function migrate(f){const next={...f};
 if(f.clearanceBox!==undefined){
  if(validClearanceBox(f.clearanceBox))next.clearanceBox=f.clearanceBox.slice();
  else delete next.clearanceBox;
 }
 if(family(f,'arrow-shower')){next.showerMixerHeight=showerInstallation(f).mixer;delete next.mountHeight;}return next;}
function sinkInstallation(f,host){const spec=definition(f).sink,thickness=host?.kitchen?.thickness??40,surface=host?.kitchen?host.kitchen.baseHeight+thickness+(root.FurnishKitchen||require('./kitchen-core.js')).baseElevation(host):860+(host?elevationDelta(host):0),upper=host?surface+(value(f,'sinkInstall')==='under'?-thickness:value(f,'sinkInstall')==='top'?spec.rimThickness:0):value(f,'counterElevation');return {upper,bottom:upper-height(f),top:upper+spec.faucetRise*Math.min(f.d/spec.nominalDepth,Math.max(0,f.w-40)/spec.nominalInnerWidth)};}
// Furniture dimensions stay relative to the selected datum. Architectural
// elevations (ceilings, openings, beams and fixed sockets) remain absolute.
const furnitureDatum=Object.freeze({default:'finished-floor',legacy:'survey',values:Object.freeze(['survey','finished-floor'])});
function floorHost(f,furniture){const id=f.counterLink?.hostId||f.laundryHostId;return id&&furniture.find(v=>v.id===id);}
function floorBase(plan,f,furniture=plan?.furniture||[],trail=new Set()){
 if(plan?.furnitureDatum!==furnitureDatum.default)return {z:0,known:true};
 if(trail.has(f.id))return {z:0,known:false};trail=new Set(trail);trail.add(f.id);
 const host=floorHost(f,furniture);
 if(host)return floorBase(plan,host,furniture,trail);
 const F=root.FurnishFloorFinish||require('./floor-finish-core.js');
 let candidates=F.at(plan,[f.cx,f.cy]);
 if(!candidates.length&&definition(f)?.wallRecess){const a=(f.rot||0)*Math.PI/180,q=f.d/2+1;candidates=F.at(plan,[f.cx-Math.sin(a)*q,f.cy+Math.cos(a)*q]);}
 if(!candidates.length){
  const G=root.FurnishGeometry||require('./layout-geometry.js'),Z=root.FurnishZoneGeometry||require('./zone-geometry.js'),footprints=G.footprints(f);
  candidates=(plan.rooms||[]).filter(r=>r.counted!==false).map(room=>{const polys=room.polys||[room.poly],overlap=Z.area(Z.decompose([...polys,...footprints],p=>polys.some(q=>Z.inside(p,q))&&footprints.some(q=>Z.inside(p,q))));return {room,overlap,...(plan.floorFinish?.areas[room.id]||{id:room.id,finishedZ:0})};}).filter(a=>a.overlap>1e-6).sort((a,b)=>b.overlap-a.overlap);
  // A bay platform is architectural. Furniture in it shares the adjoining
  // room's floor datum, without moving the measured platform or window sill.
  if(!candidates.length){const bay=(plan.rooms||[]).find(r=>r.counted===false&&Z.inside([f.cx,f.cy],r.poly));if(bay)for(let i=0;i<bay.poly.length&&!candidates.length;i++){const a=bay.poly[i],b=bay.poly[(i+1)%bay.poly.length],mid=a.map((v,j)=>(v+b[j])/2);candidates=[[.1,0],[-.1,0],[0,.1],[0,-.1]].flatMap(d=>F.at(plan,mid.map((v,j)=>v+d[j])));}}
 }
 const area=candidates[0];return area?{z:Number.isFinite(area.finishedZ)?area.finishedZ:0,known:Number.isFinite(area.finishedZ),roomId:area.roomId||area.id}:{z:0,known:false};
}
// Floor-use area counts the whole standing envelope, including legs/plinths;
// textiles and hosted appliances do not reserve a second ground footprint.
function floorStanding(f,range){
 if(family(f,'window-covering')||['rug','curtain'].includes(f.type)||definition(f)?.embedded||f.counterLink?.hostId||f.laundryHostId)return false;
 if(!range)return null;
 return range.bottom<=1e-6&&range.top>1e-6;
}
function validateDatum(work){if(work?.furnitureDatum!==undefined&&!furnitureDatum.values.includes(work.furnitureDatum))throw Error('家具高度基准须为毛坯或完成地面');}
function vertical(f){if(f.pose3D){const info=(root.FurnishProductPose||require('./product-pose.js')).frame(f);return {bottom:info.bottom,top:info.top,source:'production-pose'};}return elevatedRange(f,nativeVertical(elevationSource(f)));}
function nativeVertical(f){
 const drain=sinkDrainPlacement(f);
 if(drain){
  const range=nativeVertical({...f,sinkDrain:undefined}),bottom=drain.reference+drain.seat-drain.drop;
  return {bottom:Math.min(bottom,range?.bottom??bottom),top:Math.max(drain.reference+drain.level,range?.top??0),source:'model'};
 }
 if(f.obj)return {bottom:0,top:f.h||800,source:f.h===undefined?'model':'recorded'};
 if(definition(f)?.productionEnvelope){if(![f.w,f.d].every(Number.isFinite))return null;const S=root.FurnishFurnitureSolids||(typeof require==='function'?require('./furniture-solids.js'):null),parts=S?.parts(elevationSource(f));if(parts?.length)return {bottom:Math.abs(Math.min(...parts.map(p=>p.vertical.bottom)))<1e-7?0:Math.min(...parts.map(p=>p.vertical.bottom)),top:Math.max(...parts.map(p=>p.vertical.top)),source:'production-mesh'};}

 const exact=definition(f)?.physicalEnvelope;if(exact){const [bottom,top]=exact(f);return [bottom,top].every(Number.isFinite)?{bottom,top,source:'model'}:null;}
 const stack=stoolStack(f);if(stack){const bottom=value(f,'mountHeight');return {bottom,top:bottom+stack.height,source:'model'};}
 if(!f.obj&&definition(f)?.hoodMotion){const b=(root.FurnishHoodMotion||require('./hood-motion-core.js')).bounds(f),z=value(f,'mountHeight');return {bottom:z+b.bottom,top:z+b.top,source:'model'};}
 if(!f.obj&&definition(f)?.foldAsset){const b=(root.FurnishDishwasherFold||require('./dishwasher-fold-core.js')).bounds(f),z=value(f,'mountHeight');return {bottom:z+b.bottom,top:z+b.top,source:'model'};}
 const b=assemblyBounds(f);
 if(b){
  // Kitchen assembly bounds are local. Wall units use a native installation
  // height, unlike base cabinets whose offset is applied by elevatedRange.
  const base=f.kitchen&&f.type==='kitchenwall'?kitchen().baseElevation(f):0;
  return {bottom:base+b.bottom,top:base+b.top,source:'model'};
 }
 if(vesselSink(f)){const base=f.counterElevation??862;return {bottom:base,top:base+Math.max(value(f,'sinkBowlHeight')+definition(f).vessel.faucetClearance,definition(f).vessel.faucetRise),source:'model'};}
 if(f.type==='ksink'&&(f.sinkNotch||f.sinkBowlHeight!==undefined)){const base=f.counterElevation??862,r=definition(f).notch;return {bottom:base-sinkBodyDepth(f),top:base+r.faucetRise,source:'model'};}
 if(family(f,'arrow-sink')){const {bottom,top}=sinkInstallation(f);return {bottom,top,source:'model'};}
 if(f.kitchen){const bottom=f.type==='kitchenwall'?value(f,'mountHeight'):0;return {bottom,top:(f.kitchen.laundry?.assembly||f.kitchen.assembly)?kitchen().laundryHeight(f):bottom+kitchen().overallHeight(f),source:'recorded'};}
 if(f.type==='vanity'&&f.cabinet){const spec=cabinetSpec(f);return {bottom:spec.bottom,top:spec.bottom+(f.cabinet.version===2?(root.FurnishCabinet||require('./cabinet-core.js')).height(f):f.cabinet.bodyHeight??spec.bodyHeight)+spec.aboveBody,source:'recorded'};}
 if(f.type==='stove_fotile_th36b'){const h=height(f),base=value(f,'counterElevation');return {bottom:base-80*h/138,top:base+58*h/138,source:'model'};}
 if(['stove','ksink'].includes(f.type)&&f.counterElevation!==undefined)return {bottom:f.counterElevation,top:f.counterElevation+(f.type==='ksink'?320:40),source:'model'};
 const def=definition(f);if(def?.teaTable&&!f.obj)return {bottom:0,top:height(f)*def.teaTable.accessoryTop/def.teaTable.cabinetHeight,source:'model'};if(def?.envelope){const [bottom,top]=def.envelope(f);return {bottom,top:def.foldingChairProfile?top:f.h===undefined?top:bottom+f.h,source:f.h===undefined?'model':'recorded'};}
 if(!def?.anchor)return null;if(def.anchor==='mixer'){const {bottom,top}=showerInstallation(f);return {bottom,top,source:'model'};}
 // The native envelope supplies the legacy offset itself. Read the original
 // anchor here so a missing mountHeight cannot re-enter legacyBottom().
 const bottom=f.mountHeight??def.defaults?.mountHeight??0;
 return {bottom,top:bottom+height(f),source:f.h===undefined||f.type==='tripleslidingwindow'?'model':'recorded'};
}
// A motor retrofit keeps the existing made-to-measure cloth and mounting datum.
function coveringRetrofit(previous,candidate){
 const source=definition(previous)?.covering,target=definition(candidate),motor=target?.covering?.motor;
 if(!motor||!source?.soft||source.kind!==target.covering.kind||source.motor||previous.obj||value(previous,'curtainStyle')!=='double')return candidate;
 if(previous.d<target.footprintMin.d||previous.w<target.footprintMin.w||height(previous)<motor.minHeight)return candidate;
 return {...candidate,w:previous.w,d:previous.d,h:height(previous),color:previous.color??candidate.color,curtainOpen:value(previous,'curtainOpen'),mountHeight:value(previous,'mountHeight'),bottomPhysical:value(previous,'bottomPhysical')};
}
const softCoveringOnly=f=>!!definition(f)?.covering?.soft&&!curtainMotor(f);
const solidModel=f=>definition(f)?.covering?.soft?(curtainMotor(f)?covering.solidModel:null):definition(f)?.solidModel;
const clearanceReview=f=>curtainMotor(f)?'missing':definition(f)?.covering?.soft?null:definition(f)?.clearanceReview;
function retainReplacementField(previous,next,key){return key!=='curtainPrices'&&(key==='groupId'||supports(next,key)&&supports(previous,key)&&(key==='sinkDrain'||key==='floorTrack'||key==='slidingTrackOrder'||key==='panelLinks'||previous.type===next.type||family(previous,'laundry')&&family(next,'laundry')||key==='mountHeight'&&definition(previous)?.dryingRack&&definition(next)?.dryingRack));}
// Remove incompatible parameters before checking the replacement's outer size.
function customSinkCandidate(next,candidate){
 if(next.type!=='ksink')return;
 for(const key of ['sinkStyle','sinkBowlHeight'])if(candidate[key]!==undefined)next[key]=validateField(next,key,candidate[key]);
 if(vesselSink(next))delete next.sinkNotch;
}
function replacementResizeSource(previous,candidate){
 const next={...previous};delete next.paperArray;for(const key of Object.keys(fields))if(!retainReplacementField(previous,candidate,key))delete next[key];
 if(previous.type===candidate.type)customSinkCandidate(next,candidate);
 // Cross-product resizing keeps placement without imposing source construction limits.
 else if(family(candidate,'art-glass')||definition(candidate)?.footprintMin)next.type=candidate.type;
 else if(definition(previous)?.dryingRack||definition(previous)?.manifold||family(previous,'window-lining')||family(previous,'art-glass'))next.type='custom';
 return next;
}
function replacement(previous,next,candidate){
 if(previous.type==='vanity'){if(!candidate.cabinet)delete next.cabinet;if(candidate.h!==undefined)next.h=candidate.h;}
 for(const key of Object.keys(fields)){
  if(key==='groupId')continue; // Layout membership survives product replacement.
  // Family permits washer↔dryer and track styles; installation belongs to the
  // specific product except for the laundry family. Socket is a world point.
  const retain=retainReplacementField(previous,next,key);
  if(!retain)delete next[key];
 }
 if(supports(next,'paperArray')&&(candidate.paperArray||previous.type===next.type&&previous.paperArray))Object.assign(next,editPaperArray(next,candidate.paperArray||previous.paperArray));
 if(definition(next)?.dryingRack){
  if(definition(previous)?.dryingRack)next.h=height(previous);
  next.frontClearance=candidate.frontClearance??definition(next).defaultFrontClearance;
 }
 if(definition(next)?.dryingRack||definition(next)?.washerProfile||definition(next)?.ceilingPanel||definition(next)?.downlight||definition(next)?.manifold||family(next,'floor-aircon')||family(next,'wall-aircon')||family(next,'tea-bar')||family(next,'placeholder')||family(next,'under-sink-purifier')||family(next,'pipe-box')||family(next,'art-glass')||family(next,'window-lining')||family(next,'folding-table')||family(next,'arrow-sink')||definition(next)?.hoodMotion||['stove_fotile_th36b','aquarium_mijia_2pro','dishwasher_mijia_countertop'].includes(next.type)){for(const [key,v] of Object.entries(initial(next)))if(next[key]===undefined||key==='brand'||key==='model'||key==='sourceUrl'&&!next[key])next[key]=v;}
 if(family(next,'folding-table')&&previous.type===next.type){const full=foldingTableGeometry({...candidate,foldingTablePose:candidate.foldingTablePose??'round'}).fullDepth;next.d=full*foldingTableGeometry(next).ratio;}
 if(supports(next,'curtainStyle')&&(candidate.curtainStyle!==undefined||previous.type===next.type&&previous.curtainStyle!==undefined||!definition(next).covering.motor))next.curtainStyle=candidate.curtainStyle??(previous.type===next.type?value(previous,'curtainStyle'):value({type:next.type},'curtainStyle'));
 if(family(next,'window-covering'))next.frontClearance=candidate.frontClearance??definition(next).defaultFrontClearance;
 if(family(next,'window-lining')||family(next,'art-glass'))next.frontClearance=candidate.frontClearance??definition(next).defaultFrontClearance;
 if(supports(next,'curtainFullness')){
  const fullness=candidate.curtainFullness??(supports(previous,'curtainFullness')?previous.curtainFullness:undefined);
  if(fullness!==undefined)next.curtainFullness=validateField(next,'curtainFullness',fullness);
 }
 if(supports(next,'curtainDrive')&&candidate.curtainDrive!==undefined)next.curtainDrive=validateField(next,'curtainDrive',candidate.curtainDrive);
 if(supports(next,'curtainMotorSide')){
  const side=candidate.curtainMotorSide??previous.curtainMotorSide;
  if(side!==undefined)next.curtainMotorSide=validateField(next,'curtainMotorSide',side);
 }else delete next.curtainMotorSide;
 if(family(next,'window-covering'))for(const key of [...definition(next).fields,...curtainOpening.sideFields.filter(k=>supports(next,k))]){
  if(key==='curtainDrive'||key==='curtainStyle')continue;
  if(key==='coveringMotorized'||curtainOpening.sideFields.includes(key)){
   if(candidate[key]!==undefined)next[key]=candidate[key];
  }else if(key==='curtainOpen'&&previous.type===next.type&&curtainOpening.sideFields.some(k=>next[k]!==undefined)){
   next[key]=value(previous,key);
  }else if(candidate[key]!==undefined||next[key]===undefined)next[key]=candidate[key]??value({type:next.type},key);
 }
 if(next.type==='ksink'){customSinkCandidate(next,candidate);validate(next);}
 if(family(next,'arrow-shower')){delete next.mountHeight;next.showerMixerHeight=previous.type===next.type?showerInstallation(previous).mixer:value({type:next.type},'showerMixerHeight');for(const [key,v] of Object.entries(definition(next).identity))next[key]=candidate[key]||v;}
 if(next.type==='tripleslidingwindow')next.mountHeight=previous.type===next.type?value(previous,'mountHeight'):value({type:next.type},'mountHeight');
 if(next.type==='kitchenwall')next.mountHeight=previous.type===next.type?value(previous,'mountHeight'):value({type:next.type},'mountHeight');
 if(bottomMode(next)==='offset'&&next.mountHeight===undefined)next.mountHeight=bottomHeight(next);
 keepPanelActions(next);
 if(family(next,'window-covering')){for(const key of curtainOpening.sideFields)if(!supports(next,key))delete next[key];validate(next);}
 if(definition(next)?.dryingRack||definition(next)?.manifold||family(next,'pipe-box')||family(next,'art-glass')||family(next,'window-lining'))validate(next);return next;
}
// Shared millimetre track geometry. The leading leaf is furthest from the stack.
const slidingGlass=Object.freeze({color:'#f7fcff',planColor:'#f3fafc',opacity:.18,roughness:.12});
const slidingTrackSpec=Object.freeze({floorWidth:4,floorHeight:8,hangingClearance:4});
const slidingFloorHeight=f=>Math.min(slidingTrackSpec.floorHeight,height(f)/20);
const slidingBottom=(f,enabled=value(f,'floorTrack'))=>enabled?slidingFloorHeight(f):slidingTrackSpec.hangingClearance;
function slidingTracks(f,{panels=definition(f)?.telescopic?.panels??3,slim=true,order=value(f,'slidingTrackOrder')??'leading-front',leafDepth:fixedDepth=definition(f)?.telescopic?.leafDepth}={}){
 if(fixedDepth&&Number.isFinite(f.d)&&f.d<panels*fixedDepth)throw Error('整组深度至少 '+(panels*fixedDepth)+' mm，才能容纳 '+panels+' 扇各厚 '+fixedDepth+' mm 的门扇');
 const leafDepth=fixedDepth??Math.min(slim?18:25,f.d/(panels+1)*.7),pitch=(f.d-leafDepth)/(fixedDepth?panels-1:panels),direction=order==='leading-back'?-1:1;
 return {panels,leafDepth,pitch,direction,leadingOffset:(panels-1)/2*pitch*direction};
}
function slidingLayout(f,corner=null,options={}){
 const allMoving=options.allMoving??definition(f)?.telescopic?.allMoving;
 if(allMoving){
  const tracks=slidingTracks(f,options),edge=Math.min(16,f.w/20,height(f)/12),jamb=9,side=options.stackSide??value(f,'slidingStackSide'),sign=side==='right'?-1:1;
  // The far parking rail stays fixed when a neighbor changes the closing end.
  const baseWidth=(f.w-2*jamb+edge)/2,end=corner?corner.leafEnd*sign:f.w/2-jamb,width=(end+f.w/2-jamb+edge)/2,step=width-edge;
  const railStart=-f.w/2-baseWidth-jamb,railEnd=f.w/2,parked=railStart+jamb+width/2,first=-f.w/2+jamb+width/2;
  const railOutline=corner?[[railStart*sign,-f.d/2],[corner.x-corner.slope*f.d/2,-f.d/2],[corner.x+corner.slope*f.d/2,f.d/2],[railStart*sign,f.d/2]]:[[railStart*sign,-f.d/2],[railEnd*sign,-f.d/2],[railEnd*sign,f.d/2],[railStart*sign,f.d/2]];
  const leaves=Array.from({length:2},(_,i)=>({x:(first+step*i)*sign,opened:parked*sign,z:(i-.5)*tracks.pitch*tracks.direction,width}));
  const half=slidingTrackSpec.floorWidth/2,cut=z=>corner?corner.x+corner.slope*z:railEnd*sign,floorTracks=leaves.map((leaf,i)=>({leafIndex:i,z:leaf.z,start:railStart*sign,end:cut(leaf.z),outline:[[railStart*sign,leaf.z-half],[cut(leaf.z-half),leaf.z-half],[cut(leaf.z+half),leaf.z+half],[railStart*sign,leaf.z+half]]}));
  return {...tracks,allMoving:true,edge,jamb,width,mirrored:sign<0,railOutline,leaves,floorTracks,floorRailHeight:slidingFloorHeight(f),bottomClearance:corner?.floorClearance??slidingBottom(f,options.floorTrack??value(f,'floorTrack'))};
 }
 const tracks=slidingTracks(f,options),slim=options.slim??true,edge=Math.min(slim?16:28,f.w/20,height(f)/12),jamb=slim?9:edge;
 const mirrored=(options.stackSide??(corner?.side==='left'?'right':'left'))==='right',sign=mirrored?-1:1,end=corner?corner.leafEnd*sign:f.w/2-jamb;
 const width=(end+f.w/2-jamb+(tracks.panels-1)*edge)/tracks.panels,step=width-edge,opened=-f.w/2+jamb+width/2;
 const railOutline=corner?[[sign*-f.w/2,-f.d/2],[corner.x-corner.slope*f.d/2,-f.d/2],[corner.x+corner.slope*f.d/2,f.d/2],[sign*-f.w/2,f.d/2]]:[[-f.w/2,-f.d/2],[f.w/2,-f.d/2],[f.w/2,f.d/2],[-f.w/2,f.d/2]];
 const leaves=Array.from({length:tracks.panels},(_,i)=>({x:(opened+step*i)*sign,opened:opened*sign,z:(i-(tracks.panels-1)/2)*tracks.pitch*tracks.direction,width}));
 const movingOnly=options.floorTrackMode?options.floorTrackMode==='moving':!!definition(f)?.telescopic,half=slidingTrackSpec.floorWidth/2,cut=z=>corner?corner.x+corner.slope*z:sign*f.w/2;
 const floorTracks=leaves.flatMap((leaf,i)=>movingOnly&&Math.abs(leaf.x-leaf.opened)<=1e-6?[]:[{leafIndex:i,z:leaf.z,start:sign*-f.w/2,end:cut(leaf.z),outline:[[sign*-f.w/2,leaf.z-half],[cut(leaf.z-half),leaf.z-half],[cut(leaf.z+half),leaf.z+half],[sign*-f.w/2,leaf.z+half]]}]);
 return {...tracks,edge,jamb,width,mirrored,railOutline,leaves,floorTracks,floorRailHeight:slidingFloorHeight(f),bottomClearance:corner?.floorClearance??slidingBottom(f,options.floorTrack??value(f,'floorTrack'))};
}
// Resizing uses the far stacking end of the complete rail as its fixed datum.
function slidingResizeFrame(f){
 if(f.obj||!definition(f)?.telescopic?.allMoving)return null;
 const layout=slidingLayout(f),xs=layout.railOutline.map(p=>p[0]),lo=Math.min(...xs),hi=Math.max(...xs),flip=f.flip?-1:1,sign=(value(f,'slidingStackSide')==='right'?-1:1)*flip;
 const x=value(f,'slidingStackSide')==='right'?hi:lo,y=-f.d/2*sign,a=(f.rot||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),point=(x,y)=>[f.cx+x*flip*c-y*s,f.cy+x*flip*s+y*c],center=point((lo+hi)/2,0);
 return {local:[x*flip,y],anchor:point(x,y),proxy:{...f,type:'custom',w:hi-lo,d:f.d,cx:center[0],cy:center[1],rot:(f.rot||0)+(sign<0?180:0),flip:false}};
}
function resizeSliding(f,values){
 const next={...f,...values};validate(next);const before=slidingResizeFrame(f),after=slidingResizeFrame(next);
 if(before&&after){next.cx+=before.anchor[0]-after.anchor[0];next.cy+=before.anchor[1]-after.anchor[1];}return next;
}
// Automatic L joint: only a unique perpendicular end-to-end partner at the
// same known rail elevation. Mid-span crossings and ambiguous junctions stay intact.
function slidingCorner(f,furniture=[],plan){
 const eligible=v=>!!definition(v)?.telescopic&&!v.obj&&[v.cx,v.cy,v.w,v.d,height(v)].every(Number.isFinite)&&v.w>v.d*2&&v.d>0&&height(v)>0&&Number.isFinite(v.rot??0)&&!modelError(v);
 if(!eligible(f))return null;
 const items=[f,...furniture.filter(v=>v.id!==f.id&&eligible(v))];
 const axis=v=>{const a=(v.rot||0)*Math.PI/180;return [Math.cos(a),Math.sin(a)];};
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
 const candidates=v=>{
  const u=axis(v),base=floorBase(plan,v,items),out=[];if(!base.known)return out;
  for(const other of items){
   if(other.id===v.id)continue;const q=axis(other);if(Math.abs(dot(u,q))>1e-6)continue;
   const otherBase=floorBase(plan,other,items),tol=definition(v).telescopic.cornerTolerance;
   if(!otherBase.known||Math.abs(base.z+height(v)-otherBase.z-height(other))>tol)continue;
   const delta=[other.cx-v.cx,other.cy-v.cy],den=cross(u,q),t=cross(delta,q)/den,s=cross(delta,u)/den;
   if(Math.abs(Math.abs(t)-v.w/2)>other.d/2+tol||Math.abs(Math.abs(s)-other.w/2)>v.d/2+tol)continue;
   // Native coordinates include furniture mirroring; the builder may mirror
   // again to stack away from this free corner.
   const flip=v.flip?-1:1,x=t*flip,side=x>0?'right':'left',towardOther=[-Math.sign(s)*q[0],-Math.sign(s)*q[1]],normal=[-u[1],u[0]];
   if(definition(v).telescopic.allMoving&&side===value(v,'slidingStackSide'))continue;
   // Rectangular leaves meet end-to-face, never on the rail's miter plane.
   // One leaf runs through the joint; the other stops at its near surface.
   // Directed corner axes choose complementary roles, independent of IDs.
   const otherTracks=slidingTracks(other),through=cross(u,q)*Math.sign(t)*Math.sign(s)>0;
   const otherNormal=[-q[1],q[0]],leafEnd=(t+dot(otherNormal,u)*otherTracks.leadingOffset+Math.sign(t)*(through?1:-1)*otherTracks.leafDepth/2)*flip;
   const slope=-Math.sign(t)*flip*other.d/(dot(towardOther,normal)*v.d),layout=slidingLayout(v,{side,leafEnd,x,slope});if(layout.width<=2*layout.edge)continue;
   const floorClearance=Math.max(slidingBottom(v),otherBase.z-base.z+slidingBottom(other));
   out.push({other,side,x,leafEnd,through,floorClearance,slope,partnerLeafDepth:otherTracks.leafDepth});
  }return out;
 };
 const hits=candidates(f);if(hits.length!==1)return null;const reciprocal=candidates(hits[0].other);if(reciprocal.length!==1||reciprocal[0].other.id!==f.id)return null;
 const {other,side,x,slope,leafEnd,through,floorClearance,partnerLeafDepth}=hits[0];return {partnerId:other.id,side,x,slope,leafEnd,through,floorClearance,partnerLeafDepth};
}
// Derived geometry capability; no field is added to saved furniture instances.
function serviceCut(f){const C=root.FurnishCabinet||(typeof require==='function'?require('./cabinet-core.js'):null);return !f.obj&&(C.supported(f)||['counter','vanity'].includes(f.type));}
// Ceiling defaults describe design examples, not manufacturer requirements.
const ceiling={min:.1,epsilon:1e-6,max:20000,maxVertices:128,maxItems:200,maxRegions:100,maxSections:8,snapPixels:12,flatThickness:12,newChannelEnabled:false,aluminum:{width:300,length:600,thickness:8,gap:1,trim:20,direction:0,maxAngle:360,maxPanels:2000},uniformInset:200,sectionRotationStep:15,sectionRotationTolerance:4,
 corner:{maxLegs:2,angle:90,lightSetback:0,lightRadius:8,compactInnerRadius:1,arcChordError:.05,arcMaxAngle:3,arcMaxSegments:1024},
 endCap:{thickness:12,lightGap:5},
 lowCove:{drop:300,projection:70,back:20,bottom:10,front:10,lip:30},light:{u:40,d:290,angle:-90,width:10,thickness:2},
 // Design examples; the wash-channel envelope is read from the user's image.
 componentPresets:{gypsum:[{id:'plain',name:'封闭边吊'},{id:'low',name:'窄边托板'},{id:'wide',name:'宽边托板'}],channel:[{id:'wash',name:'43.5 mm 洗顶灯槽'},{id:'upMount',name:'39 mm 上发光 · 安装卡槽'},{id:'up',name:'39 mm 上发光 · 简化'}]},
 soffit:{drop:250,projection:300,back:12,bottom:12,front:12},
 sectionPresets:{low:{drop:300,projection:70,back:20,bottom:10,front:10,lip:30},wide:{drop:250,projection:300,back:12,bottom:12,front:12,lip:40}},
 washChannel:{width:43.5,height:18.5,clearWidth:12.5,wall:2,gap:8},
 // 39 / 22.5 / 13.6 / 18.6 are user-image labels. Remaining values are editable design assumptions.
 upChannel:{mountDetail:false,mountProjection:4,mountHeight:7,mountBridge:3.5,mountFootHeight:4.5,mirrorU:false,mirrorD:false,rotation:0,width:39,bodyWidth:22.5,opening:13.6,height:18.6,wall:1.5,rail:2,wingThickness:1.5,u:300,d:238,diffuserEnabled:true,diffuserThickness:1,diffuserInset:.5,lightEnabled:true,lightWidth:10,lightThickness:2,lightOffsetU:0,lightOffsetD:0,lightAngle:-90}};
const cabinetEntry=Object.freeze({shoeShelfDefault:true,lowerDoorDropDefault:0,lowerDoorDropMin:0});
function coveLightLayout(f){
 const P=definition(f)?.coveLight;if(!P||f.obj)return null;
 const w=f.w,d=f.d,h=height(f),t=P.wall;if(![w,d,h].every(Number.isFinite)||w<100||d<25||h<P.minHeight)throw Error('反射灯槽至少100×25×20mm');
 return {w,d,h,t,base:value(f,'mountHeight'),innerWidth:w-2*t,stripWidth:P.stripWidth,emitterHeight:P.emitterHeight,emitterZ:0,level:value(f,'lightPreviewLevel')/100,color:P.colors[value(f,'lightKelvin')],candela:w/1000*P.previewCandelaPerM*value(f,'lightPreviewLevel')/100};
}
// Direct footprint fields are opt-in for generic layout primitives.
// Specialist models keep their original sizing controls and constraints.
function editableFootprint(f){
 return !!f&&!f.model&&!f.obj&&!f.paperArray&&!f.pose3D&&!f.inventoryArray&&!f.cabinet&&!f.kitchen&&
  ['block','sofa','custom','customround','table','bed','desk'].includes(f.type);
}
const api={editableFootprint,validClearanceBox,curtainMotors,curtainMotorLocalSide,curtainMotorSide,editCurtainMotorSide,curtainFabricEstimate,curtainPurchaseKeys,curtainPriceLabels,curtainPriceKey,editCurtainPrice,legacyCurtain,curtainDrive,curtainMotor,mijiaCurtainMotor,mijiaCurtain3Motor,editCurtainDrive,solidModel,clearanceReview,curtainOpening,editCurtainOpening,coveringRetrofit,softCoveringOnly,dryingRackLayout,editDryingRackDrop,styleAppearance,styleRole,cabinetAppearance,coveLightLayout,panelVariants,panelOptions,xiaomiPanelVariants,panelSpec,panelProductLabel,panelColorPresets,panelSpatialKey,panelActions,wiredSwitch,panelKeys,panelActionTarget,panelTargetActions,editPanelVariant,applyPanelEdit,cabinetService,cabinetBuilder,inventoryArrayDefaults,inventoryArrayConfig,inventoryArraySpacing,arrayQuantityEdit,clearPaperArray,paperArrayConfig,paperArrayLayout,editPaperArray,cabinetDetail,cabinetTiers,cabinetDrawerBox,cabinetBackPanel,cabinetEntry,bottomMode,bottomHeight,editBottomHeight,elevationOriginal,elevationSource,elevationDelta,elevatedRange,elevatedParts,elevatedZones,circulatorLayout,catalogMinimum,artGlass,artGlassPatterns,gardenLayout,windowLining,stoolStack,cabinetDoorLimits,kind,kinds,matchesSearch,supportsAction,upgradeIdentity,wardrobeHanging,coveringLayout,coverSpecs,pocketLayout,cabinetSideClosure,cabinetTopClosure,cabinetConstruction,slidingGlass,slidingResizeFrame,resizeSliding,slidingLayout,slidingTracks,slidingCorner,downlightSpec,editDownlight,manifoldLayout,editManifold,resizeManifold,footprintMinimum,dimensions,assemblyBounds,pegboardAssembly,planBodyOutline,planOutline,floorStanding,teaBarDoors,teaBarOpeningZones,sinkBodyDepth,vesselSink,arrow750Layout,sinkOutlet,sinkDrainModel,sinkDrainPartVisible,sinkDrainPlacement,ceiling,types,fields,definition,supports,family,value,height,tvHeight,cabinetSpec,cabinetBase,validateField,validate,modelError,planFurnitureInput,initial,migrate,pipeBoxSignature,pipeBoxSides,pipeBoxPanels,hobCutout,editHobCutout,foldingTableGeometry,foldingTableOutline,editFoldingTablePose,dishwasherInstallation,sinkInstallation,showerInstallation,hoodInstallation,editHoodGeometry,resizeHoodGeometry,furnitureDatum,floorHost,floorBase,validateDatum,vertical,replacementResizeSource,replacement,serviceCut};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishProducts=api;
})(typeof globalThis!=='undefined'?globalThis:this);
