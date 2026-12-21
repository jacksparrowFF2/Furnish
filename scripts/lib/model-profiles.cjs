/* Verification inventory, not application product rules. Parameters come from production cores. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),P=require('../../src/core/product-rules.js'),C=require('../../src/data/catalog.js'),B=require('../../src/core/cabinet-core.js'),K=require('../../src/core/kitchen-core.js');
// First split catalog (a03d325): original generic types are excluded unless their
// later model-specific adaptation is explicitly listed below.
const originalTypes=new Set(require('../../assets/models/public-models.json').builtInTypes);
const assetTypes={'pet-bowl':'pet_bowl_petstar_180','litter-bag':'cat_litter_yanxuan_25kg','cat-tower':'cat_tower_jd_10141711472484','fan-x231':'fan_airmate_fa18_x231','chair-vihals':'chair_ikea_vihals','chair-s05118':'chair_yeswood_s05118','sofa-bed':'sofa_bed_yeswood_y107h03',se2:'bath_heater_aopu_se2',y52y09:'bookshelf_yeswood_y52y09',fridge:'fridge_french_drawer',dishwasher:'dishwasher_mijia_countertop',hood:'rangehood_fotile_jcd10ta',washer:'washer','washer-tg10k60w':'washer_littleswan_tg10k60w','side-table':'sidetable_tmall_635382906309',armchair:'armchair_yeswood_y09hs','armchair-berlin':'armchair_yeswood_berlin','stack-stool':'stool_citylong_370'};
assetTypes['hood-03']='rangehood_fotile_03_jcd10ta';
assetTypes['downlight-labot-ip65']='downlight_labot_ip65_7w';
assetTypes['bed-yeswood-y83b33']='bed_yeswood_y83b33';
assetTypes['bed-yeswood-y17b02']='bed_yeswood_y17b02';
assetTypes['mattress-y17b02']='bed_mattress_y17b02';
assetTypes['duvet-y17b02']='bed_duvet_y17b02';
assetTypes['mattress-y83b33']='bed_mattress_y83b33';
assetTypes['pillow-atour-pro4']='bed_pillow_atour_pro4';
assetTypes['pillow-y83b33']='bed_pillow_y83b33';
assetTypes['duvet-y83b33']='bed_duvet_y83b33';
assetTypes['desk-dl09-max']='desk_dl09_max';
assetTypes['desk-lamp-mijia-pro']='desk_lamp_mijia_pro';
assetTypes['night-light-mijia-4']='night_light_mijia_4';
assetTypes['drying-rack-hotata-y024']='drying_rack_hotata_y024';
assetTypes['drying-rack-hotata-y024-2m']='drying_rack_hotata_y024_2m';
assetTypes['crank-hotata-y024-2m']='crank_hotata_y024_2m';
assetTypes['acwall-midea-mxc3p']='acwall_midea_mxc3p';
assetTypes['curtain-mijia-3-motor']='curtain';
assetTypes['curtain-mijia-3-pro-motor']='curtain_mijia_3_pro';
assetTypes['track-socket-bull-gb50k']='track_socket_bull_gb50k';
assetTypes['toshiba-d232']='oven_toshiba_d232';
assetTypes['mijia-xhqb10mj103']='mini_washer_mijia_xhqb10mj103';
assetTypes['haier-ec8fa']='water_heater_haier_ec8fa';
assetTypes['panasonic-ni-m150np-p']='iron_panasonic_ni_m150np_p';
const suites={
 pet_feeding_insert:['pet-feeding-frame'],
 'pet-bowl':['pet-supplies'],'litter-bag':['pet-supplies'],
 'cat-tower':['cat-tower'],
 'fan-x231':['fan-x231','fan-height'],
 'chair-vihals':['chair-vihals','folding-chair-state'],
 art_glass_partition:['art-glass'],quartz_sill:['window-lining'],window_surround:['window-lining'],
 'chair-s05118':['chair-s05118'],
 'sofa-bed':['sofa-bed','sofa-bed-project-v40'],
 se2:['blender-appliance-asset','bath-heater-se2'],y52y09:['blender-bookcase-asset','bookcase-y52y09'],fridge:['blender-fridge-motion','fridge-project-v31'],dishwasher:['blender-dishwasher-asset','dishwasher-project-v32','dishwasher-clearances'],hood:['blender-hood-asset','hood-project-v33'],washer:['blender-washer-asset','washer-project-v35'],'washer-tg10k60w':['blender-washer-materials','blender-washer-tg10k60w','washer-front-confirmation','washer-project-v35'],'side-table':['side-table','side-table-project-v36'],armchair:['armchair'],'armchair-berlin':['armchair-berlin'],'stack-stool':['stack-stool'],
 block:['block'],panel_light_300x600:['panel-light'],bath_heater_300x600:['bath-heater-se2'],downlight_philips_dl269:['downlight'],heating_manifold:['manifold','manifold-zero-gap'],electrical_box_strong:['electrical-box'],electrical_box_weak:['electrical-box'],aquarium_mijia_2pro:['aquarium'],stove_fotile_th36b:['fotile'],waterheater_flat:['waterheater-flat','waterheater-furniture-clearances'],aircon_midea_ultra_2hp:['aircon-midea'],water_purifier_mijia_1200g:['water-purifier'],tea_bar_mijia_pro:['tea-bar'],robot_p20max_tank:['robot-vacuum'],robot_p20max_plumbed:['robot-vacuum'],robot_p20max:['robot-vacuum'],pipebox:['pipebox'],sofa_yeswood_cherry:['yeswood-sofa'],coffeetable_yeswood_cherry:['cherry-coffee-table'],tea_table_800:['tea-table'],bench_yeswood_oak:['shoe-bench'],shower_arrow_cream:['shower-arrow'],cat_tree:['cat-tree'],pet_feeder_mijia_2:['pet-feeder'],litter_box:['litter-box'],mirror:['mirror'],tv:['tv-view-consistency']
};
suites['hood-03']=['hood-03-duct'];
suites['downlight-labot-ip65']=['downlight-labot'];
for(const id of ['bed-yeswood-y83b33','mattress-y83b33','pillow-y83b33','duvet-y83b33','pillow-atour-pro4','bed-yeswood-y17b02','mattress-y17b02','duvet-y17b02'])
 suites[id]=['bottom-elevation'];
suites['acwall-midea-mxc3p']=['acwall-midea'];
suites['curtain-mijia-3-motor']=['curtain-mijia-3','curtain-procurement'];
suites.curtain_mijia_3_pro_sheer=suites['curtain-mijia-3-pro-motor']=['curtain-mijia-3-pro','window-coverings'];
suites['track-socket-bull-gb50k']=['track-socket-bull-gb50k'];
suites['toshiba-d232']=['kitchen-countertop-appliance-assets'];
for(const id of ['mijia-xhqb10mj103','haier-ec8fa','panasonic-ni-m150np-p'])suites[id]=suites['toshiba-d232'];
suites['drying-rack-hotata-y024']=suites['drying-rack-hotata-y024-2m']=['drying-rack-hotata'];
suites['crank-hotata-y024-2m']=['drying-rack-hotata'];
assetTypes['filter-xiaoyuer-dbp10']='filter_xiaoyuer_dbp10';suites['filter-xiaoyuer-dbp10']=['filter-dbp10'];
assetTypes['switch-tplink-sg1008d']='switch_tplink_sg1008d';suites['switch-tplink-sg1008d']=['switch-sg1008d'];
assetTypes['router-xiaomi-ra80']='router_xiaomi_ra80';suites['router-xiaomi-ra80']=['router-ra80'];
suites['night-light-mijia-4']=['night-light-mijia-4'];
suites['desk-dl09-max']=['lift-desk'];
suites['desk-lamp-mijia-pro']=['desk-lamp'];suites.cove_light=['cove-light'];
const mijiaCeilingLights=require('./mijia-ceiling-light-specs.json');
for(const [id,spec] of Object.entries(mijiaCeilingLights)){assetTypes[id]=spec.type;suites[id]=['lighting-preview'];}
suites.surface_light=['lighting-preview','lighting-planning'];
const copy=o=>JSON.parse(JSON.stringify(o));
assetTypes['panel-xiaomi-switch2']='panel_bull_g12';suites['panel-xiaomi-switch2']=['panel-xiaomi-switch2'];
assetTypes['panel-xiaomi-screen']='panel_bull_g12';suites['panel-xiaomi-screen']=['panel-xiaomi-screen','electrical-planning'];
assetTypes['panel-xiaomi-wireless']='panel_bull_g12';suites['panel-xiaomi-wireless']=['panel-xiaomi-wireless','electrical-planning'];
assetTypes['panel-bull-g12']='panel_bull_g12';suites['panel-bull-g12']=['panel-bull-g12'];
assetTypes['corner-bookcase']='bookshelf_yeswood_y00y06';assetTypes['corner-bookcase-580']='bookshelf_yeswood_y00y06058';suites['corner-bookcase-580']=['corner-bookcase-580'];suites['corner-bookcase']=['corner-bookcase'];
suites.tripleslidingwindow=['telescopic-floor-tracks'];
const supplySpecs=require('./storage-supply-specs.json');for(const [id,s] of Object.entries(supplySpecs)){assetTypes[id]=s.type;suites[id]=['storage-supplies'];}
const garmentSpecs=require('./garment-photo-specs.json');for(const [id,s] of Object.entries(garmentSpecs)){assetTypes[id]=s.type;suites[id]=['garment-photos'];}
for(const [id,s] of Object.entries(supplySpecs))if(s.shape==='beverage-can')suites[id].push('beverage-cans','beverage-can-print');
for(const [id,s] of Object.entries(supplySpecs))if(s.shape==='open-storage-bin')suites[id].push('storage-bins');
suites['trolley-ikea-raskog-large'].push('raskog-trolley');
suites['cat-food-2kg']=['storage-supplies','cat-food-2kg'];
function testsFor(id,type){
 const garden=P.definition(type)?.garden;
 const base=suites[id]||suites[type]||(type.startsWith('table_folding_')?['folding-table']:type.startsWith('sink_arrow_')?['sink','sink-plan-snapping']:garden?['balcony-garden',...(garden.stepped?['stepped-plant-rack']:[])]:P.definition(type)?.covering||type==='curtain'?['window-coverings','window-covering-mount']:type.startsWith('pocketdoor_')?['pocket-door','wide-pocket-door','pocket-identities']:P.definition(type)?.telescopic||type==='slidingdoor'?['telescopic-20','telescopic-floor-tracks']:B.supported({type})?['cabinet-model','cabinet-interior-distances']:[]);
 const list=[...base];
 if(P.definition(type)?.countertop&&!list.includes('kitchen-countertop-appliance-assets'))list.push('kitchen-countertop-appliance-assets');
 if(id==='block')list.splice(0,list.length,'block-placeholder');
 if(type==='curtain'&&!list.includes('curtain-height'))list.push('curtain-height');
 for(const name of list)if(!fs.existsSync(path.join(root,'tests/test-'+name+'.cjs')))throw Error('Missing model suite: '+id+'/'+name);
 return list;
}
function itemFixture(item){const f={type:item[0],name:item[1],w:item[2],d:item[3],color:item[4],...P.initial({type:item[0],w:item[2],d:item[3]})};if(item[6])f.h=item[6];if(!f.h)f.h=P.height(f);if(item[8])f.curtainStyle=item[8];return f;}
function operate(f){
 f=copy(f);const d=P.definition(f)||{};
 if(d.circulator)Object.assign(f,{h:d.circulator.presets[0],mountHeight:760});
 else if(d.dryingRack)return P.editDryingRackDrop(f,900);
 else if(d.feedingFrame)f.petTrayOpen=true;
 else if(d.foldingChairProfile)f.foldingChairFolded=true;
 else if(d.sofaBedProfile)f.sofaBedOpen=true;
 else if(f.type==='window_surround')f.windowSurroundSides='three';
 else if(d.fridgeMotion)Object.assign(f,{fridgeLeftAngle:100,fridgeRightAngle:100,fridgeUpperExtension:1,fridgeLowerExtension:1});
 else if(d.washerMotion)f.washerDoorAngle=110;
 else if(d.countertop?.lids)f.miniWasherLids='both';
 else if(f.type==='dishwasher_mijia_countertop')f.dishwasherDoorOpen=true;
 else if(d.hoodMotion)f.hoodPanelOpen=true;
 else if(f.type==='sidetable_tmall_635382906309')Object.assign(f,{sideTableUpperOpen:true,sideTableLowerOpen:true});
 else if(f.type==='stool_citylong_370')f.stoolCount=4;
 else if(d.family==='folding-table')return P.editFoldingTablePose(f,'capsule');
 else if(f.type==='tea_bar_mijia_pro')Object.assign(f,{teaBarUpperOpen:true,teaBarLowerOpen:true});
 else if(d.covering||f.type==='curtain')f.curtainOpen=1;
 else if(P.supports(f,'slidingOpen'))f.slidingOpen=!P.value(f,'slidingOpen');
 if(f.cabinet){for(const col of f.cabinet.columns||[]){if(col.door!=='none'){col.doorOpen=true;col.doorAngle=90;}for(const drawer of col.drawers||[])drawer.open=true;if(col.top==='drawer')col.topOpen=true;}}
 if(f.kitchen){for(const m of f.kitchen.modules){m.doorOpen=true;for(const dr of m.drawers||[])if(typeof dr==='object')dr.open=true;}}
 if(f.kitchen){
  for(let i=0;i<f.kitchen.modules.length;i++)if(f.kitchen.modules[i].role==='drawer')for(let j=0;j<K.drawerHeights(f,f.kitchen.modules[i]).length;j++)f=K.toggle(f,i,j,true);
  if(f.kitchen.laundry?.assembly)for(const part of K.laundryParts(f))if(part.key!=='sink'&&part.furniture.cabinet)f.kitchen.laundry.assembly[part.key].cabinet=operate(part.furniture).cabinet;
 }
 return f;
}
const projectPaths=require('../project-models.cjs');
function sourceFiles(profile){
 const runtime='projects/1601/assets/runtime/'+profile+'-blender-asset.js',asset=require(projectPaths.projectPath(root,runtime)),base=projectPaths.projectPath(root,'projects/1601/assets/models/'+(supplySpecs[profile]?'storage-supplies':profile)),files=[];
 const walk=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(entry.name.startsWith(profile+'-v')&&/^\d+\.glb$/.test(entry.name.slice(profile.length+2)))files.push(file);}};walk(base);
 const glb=files.find(file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')===asset.sourceSha256);
 if(!glb||!fs.existsSync(glb.replace(/\.glb$/,'.blend')))throw Error('Cannot locate published author source: '+profile);
 return {runtime,glb:projectPaths.logicalPath(root,glb),blend:projectPaths.logicalPath(root,glb.replace(/\.glb$/,'.blend')),...(asset.variants?{variantFiles:Object.keys(asset.variants).map(key=>key+'.glb')}:{}),parts:asset.parts.length,id:asset.id,productionIdentity:profile==='y52y09'?'cabinet-boards':profile.startsWith('curtain-mijia-3')?'subassembly':'direct',prefixes:[...new Set(asset.parts.map(p=>p.identity.slice(0,p.identity.indexOf(':')+1)))]};
}
function profiles(){
 const items=C.library.flatMap(c=>c.items),byType=new Map(items.map(i=>[i[0],i])),out=[];
 for(const [id,type]of Object.entries(assetTypes)){const f=itemFixture(id==='curtain-mijia-3-pro-motor'?[type,'米家智能窗帘 3 Pro',2400,100,'#d3ba9e']:byType.get(type));if(id==='curtain-mijia-3-motor')Object.assign(f,{name:P.mijiaCurtain3Motor.model,curtainStyle:'single',curtainDrive:{mode:'electric',motor:P.mijiaCurtain3Motor.id}});if(id==='panel-xiaomi-switch2')Object.assign(f,P.editPanelVariant(f,'xiaomi-2pro-2-white'));if(id==='panel-xiaomi-screen')Object.assign(f,P.editPanelVariant(f,'xiaomi-screen-white'),{name:'小米智能中控屏'});if(id==='panel-xiaomi-wireless')Object.assign(f,P.editPanelVariant(f,'xiaomi-wireless-2-white'),{name:'小米智能无线开关（双开） · 白色'});if(id==='y52y09')Object.assign(f,B.preset('book-y52y09-low'),{type});out.push({id,type,route:'blender',fixture:f,asset:sourceFiles(id),tests:testsFor(id,type)});}
 for(const [type,item]of byType)if(!originalTypes.has(type)&&!Object.values(assetTypes).includes(type))out.push({id:type,type,route:'parametric',fixture:itemFixture(item),tests:testsFor(type,type)});
 for(const [id,type]of [['mirror','mirror'],['curtain-single','curtain'],['curtain-double','curtain'],['tv-75','tv'],['tv-85','tv'],['tv-100','tv']]){
  const item=items.find(i=>i[0]===type&&(type==='tv'?i[1].startsWith(id.slice(3)):true));
  out.push({id,type,route:'parametric',fixture:{...itemFixture(item),...(type==='curtain'?{curtainStyle:id.slice(8)}:{})},tests:testsFor(id,type),origin:'later adaptation of original type'});
 }
 // Explicit templates carry their real board layout; the original generic
 // furniture entry is not substituted for the user's later custom cabinetry.
 for(const [template]of B.templates){if(template==='book-y52y09-low')continue;const f=B.preset(template),type=template.startsWith('wardrobe')?'wardrobe':template.startsWith('tv')?'tvstand':template==='shoe'?'shoecab':template==='book'?'bookshelf':template==='chest'?'chest':template==='wall'?'kitchenwall':'cabinet';
  out.push({id:'cabinet--'+template,type,route:'parametric',fixture:{...f,type},tests:['cabinet-model','cabinet-interior-distances',...(template==='entry-pegboard'?['entry-pegboard']:template==='entry-console'?['entry-console']:template==='tv-floor'?['tv-floor']:[])]});
 }
 const dropped=B.preset('entry-console');dropped.cabinet.entry.lowerDoorDrop=100;out.push({id:'cabinet--entry-console-drop',type:'cabinet',route:'parametric',fixture:{...dropped,type:'cabinet'},tests:['entry-door-drop','entry-console']});
 const entryBase={...B.preset('entry-console'),type:'cabinet'},entryRow=B.structuralBoards(entryBase)[0],entryMoved=B.editStructuralBoard(entryBase,entryRow.section,'position',entryRow.position+10);out.push({id:'cabinet--entry-console-structure',type:'cabinet',route:'parametric',fixture:entryMoved,tests:['entry-structural-drag','entry-console']});
 for(const side of ['left','right']){
  const f=K.configure({type:'counter',name:'洗衣柜',color:'#f3f1ec'},K.laundryPreset());out.push({id:'laundry--'+side,type:'counter',route:'parametric',fixture:{...f,flip:side==='left'},tests:['laundry-cabinet','laundry-area']});
  let n=0;const full=K.createLaundryCabinet({id:'model-pilot',type:'counter',cx:0,cy:0,rot:0,color:'#f3f1ec'},()=> 'laundry-member-'+(++n),side);out.push({id:'laundry-area--'+side,type:'counter',route:'parametric',fixture:full[0],companions:full.slice(1),tests:['laundry-cabinet','laundry-area']});
 }
 const kitchen=K.configure({type:'counter',name:'高低柜组合',w:1800,d:600,color:'#f3f1ec'}, {...K.defaults({w:1800,d:600}),modules:[{run:0,width:600,role:'tall',height:2200},{run:0,width:600,role:'door'},{run:0,width:600,role:'drawer'}]});
 out.push({id:'kitchen--tall',type:'counter',route:'parametric',fixture:kitchen,tests:['kitchen-tall','kitchen']});
 for(const shape of ['L','U']){const modules=[{run:0,width:900,role:'hob'},{run:0,width:600,role:'drawer'},{run:1,width:700,role:'door'},{run:1,width:500,role:'door'},...(shape==='U'?[{run:2,width:900,role:'sink'}]:[])],f=K.configure({id:'model-pilot',name:shape+'形厨房',type:'counter',cx:0,cy:0,rot:0,color:'#f3f1ec'},{version:1,shape,depth:600,counterDepth:630,baseHeight:820,thickness:20,modules});out.push({id:'kitchen--'+shape,type:'counter',route:'parametric',fixture:f,tests:['kitchen-u','kitchen-resize','kitchen-corner-fit']});}
 const vessel=items.find(i=>i[10]==='vessel-sink');out.push({id:'sink--vessel',type:'ksink',route:'parametric',fixture:{...itemFixture(vessel),...K.catalogSpec(vessel)},tests:['sink','sink-surface','laundry-resize-vessel']});
 for(const p of out){p.fixture={id:'model-pilot',cx:0,cy:0,rot:0,flip:false,...p.fixture};if(!p.fixture.h)p.fixture.h=P.height(p.fixture);p.fixture=copy(p.fixture);if(P.definition(p.fixture)?.dryingRack||P.definition(p.fixture)?.ceilingPanel||P.definition(p.fixture)?.downlight||P.definition(p.fixture)?.panelLight?.asset)p.detailView='underside';p.resizePolicy=p.type==='tv'?'coupled-screen':'independent';p.alternate=operate(p.fixture);p.alternateKind=p.id==='stack-stool'?'nested-stack':JSON.stringify(p.fixture)!==JSON.stringify(p.alternate)?'operating':'back';for(const name of p.tests)if(!fs.existsSync(path.join(root,'tests/test-'+name+'.cjs')))throw Error('Missing suite '+name);}
 return out;
}
module.exports={profiles,sourceFiles,operate,originalTypes,assetTypes};
