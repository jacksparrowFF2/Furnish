/* Parametric cabinetry, in millimetres. Shared by editor, scene and imports. */
(function(root){
 'use strict';
 const types=['cabinet','wardrobe','shoecab','bookshelf','bookshelf_yeswood_y52y09','chest','nightstand','tvstand','ovencol','kitchenwall','vanity'];
 const builder=()=>root.FurnishCabinetBuilder||(typeof require==='function'?require('./cabinet-builder-core.js'):null);
 const corner=()=>root.FurnishCornerCabinet||(typeof require==='function'?require('./corner-cabinet-core.js'):null);
 const cornerCabinet=f=>f?.cabinet?.version===3&&corner().is(f);
 const componentCabinet=f=>f?.cabinet?.version===2;
 const products=()=>root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);
 const palette={body:'#bc936b',front:'#f3f1ec'};
 const templates=[
  ['storage','收纳柜',1000,450,1800,2,'double',4,0],
  ['pantry800','800 库 · 食品高柜',800,600,2200,1,'double',5,0],
  ['pantry500','500 库 · 窄高柜',500,600,2200,1,'left',5,0],
  ['sideboard','餐边柜 · 门柜',1600,400,900,3,'left',1,0],
  ['sideboard-drawers','餐边柜 · 抽屉组合',1600,450,900,3,'left',1,2],
  ['sideboard-open','餐边柜 · 开放展示',1600,400,1200,3,'none',2,1],
  ['sideboard-mixed','餐边柜 · 开放格与门柜',1800,450,1800,3,'mixed',3,1],
  ['sideboard-wall','餐边柜 · 操作台与玻璃展示柜',1980,450,2430,4,'left',0,0],
  ['sideboard-fridge','餐边柜 · 冰箱位与玻璃展示柜',2156,600,2400,4,'left',0,0],
  ['wardrobe','衣柜 · 分区收纳',2000,600,2200,4,'left',3,1],
  ['wardrobe-hanging','衣柜 · 双柜挂衣与明抽',1800,630,2350,2,'double',1,0],
  ['shoe','鞋柜 · 双门',1000,350,1100,2,'left',4,0],
  ['book','书柜 · 开放层板',1200,350,2000,3,'none',5,0],
  ['book-y52y09-low','源氏木语 Y52Y09 · 750高六格书柜',1115,230,750,3,'none',1,0],
  ['chest','斗柜 · 四层抽屉',800,500,1000,1,'none',0,4],
  ['corner90','90° L型转角柜',900,900,830,1,'none',0,0],
  ['base','厨房地柜',800,600,850,2,'left',1,0],
  ['wall','壁柜',800,350,700,2,'left',1,0],
  ['tv','电视柜 · 抽屉与开放格',2000,400,500,4,'none',0,1],
  ['tv-floor','落地电视柜 · 上盖抽屉藏线',3000,400,240,5,'none',0,0],
  ['entry-pegboard','玄关柜 · 洞洞板换鞋区',674,350,2400,1,'double',0,2],
  ['entry-console','玄关柜二 · 置物台与鞋柜',1200,350,2400,3,'left',0,1],
 ];
 const templateGroups=[
  {name:'收纳与衣柜',en:'Storage and wardrobes',ids:['storage','wardrobe','wardrobe-hanging','pantry800','pantry500']},
  {name:'餐边柜',en:'Sideboards',ids:['sideboard','sideboard-drawers','sideboard-open','sideboard-mixed','sideboard-wall','sideboard-fridge']},
  {name:'玄关与鞋柜',en:'Entry and shoe cabinets',ids:['shoe','entry-pegboard','entry-console']},
  {name:'书柜与斗柜',en:'Bookcases and drawer chests',ids:['book','book-y52y09-low','chest']},
  {name:'电视柜',en:'TV cabinets',ids:['tv','tv-floor']},
  {name:'厨房与壁柜',en:'Kitchen and wall cabinets',ids:['base','corner90','wall']}
 ];
 function templateType(id){
  if(!templates.some(t=>t[0]===id))throw Error('柜体模板无效');
  return {'wardrobe-hanging':'wardrobe',wardrobe:'wardrobe',shoe:'shoecab',book:'bookshelf','book-y52y09-low':'bookshelf_yeswood_y52y09',chest:'chest',tv:'tvstand','tv-floor':'tvstand',wall:'kitchenwall'}[id]||'cabinet';
 }
 const supported=f=>!!f&&types.includes(f.type)&&!f.obj;
 const defaultId=f=>({wardrobe:'wardrobe',shoecab:'shoe',bookshelf:'book',bookshelf_yeswood_y52y09:'book-y52y09-low',chest:'chest',tvstand:'tv',nightstand:'chest',ovencol:'pantry500',kitchenwall:'wall',vanity:'base'}[f.type]||(/储物|收纳/.test(f.name||'')?'storage':'sideboard'));
 const doorOptions=[['none','无柜门（开放格）','No door (open)'],['left','左铰链单门','Left hinge'],['right','右铰链单门','Right hinge'],['double','左右对开双门','Paired doors'],['up','上翻门','Lift up'],['down','下翻门','Fold down']];
 const verticalDoor=door=>door==='up'||door==='down';
 const inheritedDoorLimit=(c,col,section)=>section==='display'?(col?.displayMaxAngle??col?.doorMaxAngle??c.doorMaxAngle??90):(col?.doorMaxAngle??c.doorMaxAngle??90);
 const maxDoorAngle=(c,col,section,leaf)=>{
  const base=inheritedDoorLimit(c,col,section);
  if(leaf!==undefined)return col?.doorLimits?.[section??'storage']?.[leaf]??base;
  const values=section===undefined?Object.values(col?.doorLimits||{}).flatMap(v=>Object.values(v)):Object.values(col?.doorLimits?.[section]||{});
  return Math.max(base,...values);
 };
 function withDoorLimit(settings,section='storage',leaf=0,value){
  const next=JSON.parse(JSON.stringify(settings));next.doorLimits??={};next.doorLimits[section]??={};
  if(value===undefined)delete next.doorLimits[section][leaf];else next.doorLimits[section][leaf]=value;
  if(!Object.keys(next.doorLimits[section]).length)delete next.doorLimits[section];if(!Object.keys(next.doorLimits).length)delete next.doorLimits;
  validateDoorLimits(next);return next;
 }
 function validateDoorLimits(settings,count){
  const limits=settings.doorLimits;if(limits===undefined)return;const r=products().cabinetDoorLimits;
  if(!limits||typeof limits!=='object'||Array.isArray(limits)||Object.entries(limits).some(([section,leaves])=>!r.sections.includes(section)||!leaves||typeof leaves!=='object'||Array.isArray(leaves)||Object.entries(leaves).some(([key,v])=>!/^\d+$/.test(key)||String(Number(key))!==key||Number(key)>=(typeof count==='function'?count(section):count??r.maxLeaves)||!Number.isFinite(v)||v<r.min||v>r.max)))throw Error('逐扇柜门最大角度须对应有效门板，且为 1–180°');
 }
 function fitDoorLimits(settings,count){
  if(!settings.doorLimits)return settings;const next={...settings,doorLimits:{}};
  for(const [section,leaves] of Object.entries(settings.doorLimits)){const n=typeof count==='function'?count(section):count,kept=Object.fromEntries(Object.entries(leaves).filter(([leaf])=>Number(leaf)<n));if(Object.keys(kept).length)next.doorLimits[section]=kept;}
  if(!Object.keys(next.doorLimits).length)delete next.doorLimits;return next;
 }
 function doorLimitCount(f,column,c,section){const col=c.columns[column];if(section==='display')return c.sideboard&&sideboardDisplayGroups(f).some(g=>g.column===column)&&displayDoor(col)!=='none'?(displayDoor(col)==='double'?2:1):0;const key=c.sideboard&&col.fridgeBay?'fridgeUpper':splitDoors(c,col)?['lower','upper']:['storage'];return (Array.isArray(key)?key.includes(section):key===section)?frontLeafCount(f,column,c):0;}
 // Removing an override restores the existing renderer's fallback; equal values may stay explicit.
 function withDoorSetting(settings,key,value){
  if(!['finish','handle','doorColor','doorMaxAngle','displayMaxAngle'].includes(key))throw Error('不支持的柜门参数');
  const next={...settings};if(value===undefined)delete next[key];else next[key]=value;
  validateDoorSettings(next);
  if(next.finish!==undefined&&!['solid','wood','glass'].includes(next.finish)||next.handle!==undefined&&!['bar','knob','none'].includes(next.handle)||next.doorColor!==undefined&&!/^#[0-9a-f]{6}$/i.test(next.doorColor))throw Error('门板材质、颜色或把手无效');
  return next;
 }
 const hangingWardrobe=c=>c.template===products().wardrobeHanging.template;
 const splitDoors=(c,col)=>!!c.entry||!!c.sideboard&&!col.fridgeBay||hangingWardrobe(c)||!!c.stackedBoxes;
 const doorState=(col,section)=>col.doorSections?.[section]??{open:col.doorOpen,angle:col.doorAngle};
 const doorAngle=(c,col,section,leaf)=>{const state=doorState(col,section);return state.open?Math.min(state.angle??maxDoorAngle(c,col,section),maxDoorAngle(c,col,section,leaf)):0;};
 const displayDoor=col=>col.displayDoor??(col.door==='none'?'none':'up');
 const displayAngle=(c,col,leaf)=>col.displayOpen?Math.min(col.displayAngle??maxDoorAngle(c,col,'display'),maxDoorAngle(c,col,'display',leaf)):0;
 const doorLeafState=(c,col,leaf)=>col.doorLeaves?.[leaf]??{open:!!col.doorOpen,angle:col.doorAngle??maxDoorAngle(c,col)};
 const doorLeafAngle=(c,col,leaf)=>{const state=doorLeafState(c,col,leaf);return state.open?Math.min(state.angle??maxDoorAngle(c,col),maxDoorAngle(c,col,'storage',leaf)):0;};
 const doorPairing=settings=>settings?.doorPairing??products().definition('counter').doorPairing.default;
 const singleDoorLeaf=(count,pairing)=>count>=3&&count%2===1?(pairing==='start'?count-1:0):null;
 const doorSingleHinge=(settings,door='left')=>settings?.doorSingleHinge??(door==='right'?'right':products().definition('counter').doorPairing.singleHinge.default);
 function doorLayout(count,settings,door='left'){
  if(settings.doorLayout)return [...settings.doorLayout];
  const result=[];for(let i=0;i<count;){if(i===singleDoorLeaf(count,doorPairing(settings))||i===count-1){result.push(doorSingleHinge(settings,door));i++;}else{const a=rightDoorHinge(door,i,count,doorPairing(settings),doorSingleHinge(settings,door)),b=rightDoorHinge(door,i+1,count,doorPairing(settings),doorSingleHinge(settings,door));result.push(...(!a&&b?['pair','paired']:[a?'right':'left',b?'right':'left']));i+=2;}}return result;
 }
 function fitDoorLayout(layout,count){const next=layout.slice(0,count);if(next.at(-1)==='pair')next[next.length-1]='left';while(next.length<count)next.push('left');return next;}
 function validateDoorLayout(settings,count){if(settings.doorLayout&&settings.doorLayout.length!==count)throw Error('自定义柜门布局数量须与实际门扇数一致');}
 function editDoorLayout(settings,count,index,value,door='left'){
  if(!Number.isInteger(index)||index<0||index>=count||!['left','right','pair'].includes(value)||value==='pair'&&index===count-1)throw Error('请选择有效门扇和相邻配对');
  const next={...settings,doorLayout:doorLayout(count,settings,door)},a=next.doorLayout;
  const split=i=>{if(a[i]==='pair'){a[i]='left';a[i+1]='right';}else if(a[i]==='paired'){a[i-1]='left';a[i]='right';}};
  split(index);if(value==='pair'){split(index+1);a[index]='pair';a[index+1]='paired';}else a[index]=value;return next;
 }
 function configureDoorLayout(settings,count,mode,edits=[],door='left'){
  let next={...settings};if(mode==='all')next.doorLayout=Array(count).fill(doorSingleHinge(settings,door));
  else if(mode==='custom'){const previous=doorLayout(count,settings,door);next.doorLayout=previous;for(const [i,value] of edits)if(value!==previous[i]&&value!=='paired')next=editDoorLayout(next,count,i,value,door);}
  else {delete next.doorLayout;if(mode!==doorPairing(settings))next.doorPairing=mode;}
  return next;
 }
 function doorLayoutModes(count){return count<2?[]:[...(doorPairingOptions(count).length?doorPairingOptions(count):[['end','自动相邻配对'],['start','从第 1 扇开始配对']]),['custom','自定义（逐扇设置）'],['all','全部独立']];}
 function doorPairingOptions(count){
  if(count<3||count%2===0)return [];
  return products().definition('counter').doorPairing.values.map(value=>{const groups=[];for(let i=1;i<=count;){if(value==='end'&&i===1||i===count){groups.push(`第 ${i} 扇独立`);i++;}else{groups.push(`${i}、${i+1} 配对`);i+=2;}}return [value,groups.join('；')];});
 }
 function validateDoorSettings(settings){
  validateDoorLimits(settings);
  if(settings.doorRatios!==undefined){const a=settings.doorRatios,r=doorWidthRules();if(!Array.isArray(a)||a.length<2||a.length>r.maxLeaves||Array.from(a).some(v=>!Number.isFinite(v)||v<=0)||Math.abs(a.reduce((s,v)=>s+v,0)-1)>1e-8)throw Error('门板宽度比例须为合计 1 的有效正数数组');}
  if(settings.doorLayout!==undefined){const a=settings.doorLayout,r=products().definition('counter').doorPairing.layout;if(!Array.isArray(a)||!a.length||a.length>r.maxLeaves||Array.from(a).some((v,i)=>!r.values.includes(v)||v==='pair'&&a[i+1]!=='paired'||v==='paired'&&a[i-1]!=='pair'))throw Error('自定义柜门布局须逐扇指定左右铰链或相邻对开，配对不可重叠');}
  if(settings.doorSingleHinge!==undefined&&!products().definition('counter').doorPairing.singleHinge.values.includes(settings.doorSingleHinge))throw Error('独立门扇铰链须为左铰链或右铰链');
  if(settings.doorPairing!==undefined&&!products().definition('counter').doorPairing.values.includes(settings.doorPairing))throw Error('自动配门顺序须为前端或末端开始配对');
  if(settings.doorLeaves!==undefined&&(!Array.isArray(settings.doorLeaves)||!settings.doorLeaves.length||settings.doorLeaves.length>24||settings.doorLeaves.some(s=>!s||typeof s.open!=='boolean'||s.angle!==undefined&&(!Number.isFinite(s.angle)||s.angle<0||s.angle>180))))throw Error('逐扇柜门开合须为 1–24 项，角度须为 0–180°');
  for(const key of ['door','displayDoor'])if(settings[key]!==undefined&&!doorOptions.some(o=>o[0]===settings[key]))throw Error('柜门方向须为无门、左开、右开、对开、上翻或下翻');
  for(const key of ['doorMaxAngle','displayMaxAngle'])if(settings[key]!==undefined&&(!Number.isFinite(settings[key])||settings[key]<1||settings[key]>180))throw Error('铰链最大开启角度须为 1–180°');
  for(const key of ['doorAngle','displayAngle'])if(settings[key]!==undefined&&(!Number.isFinite(settings[key])||settings[key]<0||settings[key]>180))throw Error('柜门当前开启角度须为 0–180°');
 }
 // Millimetre poses shared by all production door builders. Faces use a 1 mm edge gap.
 function doorPose(door,left,right,bottom,top,front,leaf=0,count=door==='double'?2:1,pairing,singleHinge,layout,ratios,thickness=0){
  const span=doorLeafSpan(left,right,leaf,count,ratios),width=span.right-span.left,height=top-bottom-2,center=(span.left+span.right)/2,vertical=verticalDoor(door),rightHinge=rightDoorHinge(door,leaf,count,pairing,singleHinge,layout),sign=vertical?door==='up'?-1:1:rightHinge?1:-1;
  // Side hinges sit on the face's front corner, including its 1 mm edge gap.
  // Compensate child Z so the closed face is unchanged and thickness swings away.
  const arm=width/2-(vertical?0:1);
  return {pivot:[vertical?center:center+(rightHinge?1:-1)*arm,door==='up'?top-1:bottom+1,front+(vertical?0:thickness/2)],localZ:vertical?0:-thickness/2,axis:vertical?'x':'y',sign,right:rightHinge,width:width-2,height,localX:vertical?0:(rightHinge?-1:1)*arm,localBottom:door==='up'?-height:0};
 }
 const doorWidthRules=()=>products().definition('counter').doorWidths;
 function doorLeafSpan(left,right,leaf,count,ratios){const width=right-left,offset=ratios?ratios.slice(0,leaf).reduce((s,v)=>s+v,0):leaf/count;return {left:left+width*offset,right:left+width*(offset+(ratios?ratios[leaf]:1/count))};}
 function frontWidths(f,index,c=config(f)){const span=frontSpan(f,index,c),count=frontLeafCount(f,index,c);return Array.from({length:count},(_,j)=>{const s=doorLeafSpan(span.left,span.right,j,count,c.columns[index].doorRatios);return s.right-s.left-doorWidthRules().gap;});}
 function validateDoorWidths(f,index,c=config(f)){const col=c.columns[index];if(col.doorRatios!==undefined&&(c.template!=='kitchen-base'||c.hoodBayHeight!==undefined||c.entry||c.sideboard||verticalDoor(frontDoor(f,index,c))||col.doorRatios.length!==frontLeafCount(f,index,c)||frontWidths(f,index,c).some(v=>v<doorWidthRules().minWidth-1e-8)))throw Error(`逐扇门板宽度仅用于多扇侧开门，数量须与门数一致，每扇至少 ${doorWidthRules().minWidth} mm`);}
 function setDoorWidth(f,index,leaf,value){
  const c=config(f),col=c.columns[index],r=doorWidthRules(),values=frontWidths(f,index,c),count=values.length;
  if(!col||count<2||verticalDoor(frontDoor(f,index,c))||!Number.isInteger(leaf)||leaf<0||leaf>=count||!Number.isFinite(value)||value<r.minWidth)throw Error(`请选择有效门板并填写至少 ${r.minWidth} mm 的宽度`);
  if(Math.abs(values[leaf]-value)<1e-8)return {...f,cabinet:c};
  let delta=value-values[leaf];if(delta>values.reduce((s,v,j)=>s+(j===leaf?0:Math.max(0,v-r.minWidth)),0)+1e-8)throw Error('门板宽度超出可分配范围，请给其他门板保留最小宽度');
  values[leaf]=value;for(let j=count-1;j>=0&&Math.abs(delta)>1e-8;j--){if(j===leaf)continue;const used=delta>0?Math.min(delta,values[j]-r.minWidth):delta;values[j]-=used;delta-=used;}
  const total=values.reduce((s,v)=>s+v+r.gap,0);col.doorRatios=values.map(v=>(v+r.gap)/total);validateDoorWidths(f,index,c);return {...f,cabinet:c};
 }
 const drawerCount=col=>col.drawerColumns??(col.door==='double'&&!col.pegboard?2:1);
 const drawerState=(drawer,lane)=>drawer.lanes?.[lane]??drawer;
 function withDrawerColumns(col,count){
  if(!Number.isInteger(count)||count<1||count>12)throw Error('抽屉分列须为 1–12 列的整数');
  const next=JSON.parse(JSON.stringify(col));
  if(count===drawerCount(col))return next;
  next.drawerColumns=count;
  next.drawers.forEach((drawer,j)=>{
   const source=col.drawers[j];
   if(count===1){
    // A merged drawer has one motion state. Preserve the furthest open lane.
    const states=Array.from({length:drawerCount(col)},(_,lane)=>drawerState(source,lane));
    drawer.open=states.some(v=>v.open);
    drawer.extension=drawer.open?Math.max(...states.map(v=>v.open?(v.extension??1):0)):(source.extension??1);
    delete drawer.lanes;
   }else drawer.lanes=Array.from({length:count},(_,lane)=>{const state=drawerState(source,lane);return {open:state.open,extension:state.extension??1};});
  });
  return next;
 }
 // Door leaves share a bay in pairs. Widths include half of each divider,
 // so a 1350 mm front has one nominal 450 mm leaf and a 900 mm pair.
 function autoDoors(f){
  const c=config(f),previous=c.columns;
  if(c.columns.some(col=>col.bottomPanel===false)&&c.columns.some(col=>col.bottomPanel!==false))throw Error('混合无底开口请按隔间配门，避免自动重分改变开口');
  if(independent(c)||hasLocalPlinth(c)){
   const columns=[],joints=[];for(const part of boxParts(f)){const next=autoDoors(part.furniture).cabinet;if(c.columns[part.column].plinth)next.columns[0].plinth=JSON.parse(JSON.stringify(c.columns[part.column].plinth));if(columns.length)joints.push('separate');joints.push(...Array(Math.max(0,next.columns.length-1)).fill('shared'));columns.push(...next.columns);}
   c.columns=columns;if(independent(c))storeBoxJoints(c,joints);else delete c.boxJoints;return validate({...f,cabinet:c});
  }
  delete c.boxJoints;
  if(c.hoodBayHeight!==undefined)throw Error('烟机嵌合吊柜保留左右储物区与中部嵌合区，请使用嵌合尺寸调整');
  if(c.sideboard){
   const index=previous.findIndex(col=>col.fridgeBay),fixed=index<0?null:{...previous[index],width:widths(f)[index]},storage=previous.filter(col=>!col.fridgeBay),sideboard=c.sideboard;
   delete c.sideboard;c.columns=storage;
   const storageWidth=f.w-(fixed?fixed.width+c.thickness:0);if(storageWidth<2*c.thickness+100)throw Error('总宽不足：冰箱位净宽保持固定，餐边柜每个分区至少 100 mm');
   const result=autoDoors({...f,w:storageWidth,cabinet:c}).cabinet;result.sideboard=sideboard;
   if(fixed)result.columns=index===0?[fixed,...result.columns]:[...result.columns,fixed];return {...f,cabinet:result};
  }
  if(previous.some(col=>col.door==='none'||col.top==='drawer'))throw Error('自动配门仅适用于门柜；开放格和上盖抽屉请手动分区');
  const leaves=autoDoorCount(f.w),groups=Array.from({length:Math.ceil(leaves/2)},(_,i)=>i===0&&leaves%2?1:2);
  const sources=previous.flatMap(col=>Array.from({length:drawerCount(col)},(_,lane)=>col.drawers.map(d=>({...drawerState(d,lane)}))));let offset=0;
  c.columns=groups.map((count,i)=>{const col=JSON.parse(JSON.stringify(previous[Math.min(i,previous.length-1)]));delete col.doorLimits;col.door=count===2?'double':'left';delete col.doorRatios;if(col.doorLayout)col.doorLayout=fitDoorLayout(col.doorLayout,count);col.drawerColumns=c.template==='entry-pegboard'?1:count;col.drawers.forEach((drawer,j)=>{drawer.lanes=Array.from({length:col.drawerColumns},(_,lane)=>{const state=sources[offset+lane]?.[j];return {open:state?.open??false,extension:state?.extension??1};});if(drawer.lanes.every(v=>v.open===drawer.lanes[0].open&&v.extension===drawer.lanes[0].extension)){drawer.open=drawer.lanes[0].open;drawer.extension=drawer.lanes[0].extension;delete drawer.lanes;}});offset+=col.drawerColumns;if(i>=previous.length){col.doorOpen=false;if(col.doorSections)for(const state of Object.values(col.doorSections))state.open=false;}return col;});
  c.columns.forEach((col,i)=>col.width=f.w*groups[i]/leaves-columnAllowance(c,i));
  return {...f,cabinet:c};
 }
 function mergeDoors(f,index){
  const c=config(f),a=c.columns[index],b=c.columns[index+1],values=widths(f);
  if(!a||!b||!['left','right'].includes(a.door)||!['left','right'].includes(b.door))throw Error('请选择两个相邻的单门分区');
  const structure=col=>{const {door,doorOpen,doorAngle,doorSections,width,drawerColumns,plinth,...rest}=col;rest.drawers=rest.drawers.map(({open,extension,lanes,...drawer})=>drawer);return JSON.stringify(rest);};
  if(JSON.stringify(boxPlinth(c,index))!==JSON.stringify(boxPlinth(c,index+1)))throw Error('相邻柜箱踢脚不同，请先统一后合并');
  if(structure(a)!==structure(b))throw Error('合并前请将相邻分区的层板、抽屉和门板规格设为一致');
  const leftCount=drawerCount(a),rightCount=drawerCount(b);a.drawers.forEach((drawer,j)=>drawer.lanes=[...Array.from({length:leftCount},(_,k)=>({open:drawerState(drawer,k).open,extension:drawerState(drawer,k).extension??1})),...Array.from({length:rightCount},(_,k)=>({open:drawerState(b.drawers[j],k).open,extension:drawerState(b.drawers[j],k).extension??1}))]);a.drawerColumns=leftCount+rightCount;
  const joints=boxJoints(c),gap=boxTopology(c).joints[index]==='separate'?2:1;
  c.columns.forEach((col,i)=>col.width=values[i]);a.width+=b.width+gap*c.thickness;a.door='double';a.doorOpen=a.doorOpen||b.doorOpen;c.columns.splice(index+1,1);if(independent(c)){joints.splice(index,1);storeBoxJoints(c,joints);}
  return validate({...f,cabinet:c});
 }
 function presetRaw(id){
  const t=templates.find(t=>t[0]===id);if(!t)throw Error('柜体模板无效');
  const [key,name,w,d,h,n,door,shelves,drawers]=t,thickness=18,plinth=['tv-floor','book-y52y09-low'].includes(key)?0:60,inside=h-plinth-2*thickness;
  if(key==='sideboard-wall'||key==='sideboard-fridge'){
   const fridge=key==='sideboard-fridge';
   return autoDoors({name,w,d,h,color:palette.front,cabinet:{version:1,template:key,thickness,plinth:60,
    sideboard:{baseHeight:fridge?810:960,counterThickness:20,nicheHeight:fridge?510:600,displayHeight:300,lowerDepth:fridge?410:450,upperDepth:350,fridgeHeight:fridge?1915:1830,...(fridge?{fridgeDepth:600}:{})},
    columns:Array.from({length:4},(_,i)=>({door:i===0&&fridge?'double':'left',doorOpen:false,handle:'none',shelves:[],drawers:fridge&&i===0?[]:[{height:140,open:false}],...(fridge?{width:i===0?800:422,...(i===0?{fridgeBay:true}:{})}:{})}))}});
  }
  if(key==='wardrobe-hanging')return {name,w,d,h,color:palette.front,cabinet:{version:1,template:key,thickness,plinth:60,doorOverlay:'full',boxConstruction:'independent',columns:[{door:'double',doorOpen:false,drawerColumns:1,shelves:[h-60-36-518],drawers:[{height:191,open:false},{height:227,open:false}]},{door:'double',doorOpen:false,drawerColumns:1,shelves:[850,h-60-36-518],drawers:[]}]}};
  if(key==='entry-pegboard')return autoDoors({name,w,d,h,color:'#f3f1ec',cabinet:{version:1,template:key,thickness,plinth:0,pegboardParts:{},columns:[{door:'double',doorOpen:false,doorBottom:1796,pegboard:true,handle:'none',shelves:[1778],drawers:[{height:180,open:false},{height:180,open:false}]}]}});
  if(key==='entry-console')return autoDoors({name,w,d,h,color:'#f3f1ec',cabinet:{version:1,template:key,thickness,plinth:0,entry:{shoeHeight:360,lowerHeight:620,nicheHeight:379,openSide:'left'},columns:Array.from({length:3},()=>({door:'left',doorOpen:false,handle:'none',shelves:[577,1862],drawers:[{height:150,open:false}]}))}});
  const result={name,w,d,h,color:key==='book-y52y09-low'?'#c49b70':palette.front,cabinet:{version:1,template:key,thickness,plinth,columns:Array.from({length:n},(_,i)=>{
   const heights=key==='tv-floor'&&i!==2?[inside]:Array(drawers).fill(Math.min(160,Math.floor(inside/(drawers+2)))),bottom=heights.reduce((a,b)=>a+b,0);
   return {door:door==='mixed'?(i===1?'none':'left'):door,doorOpen:false,shelves:Array.from({length:shelves},(_,j)=>key==='book-y52y09-low'?(inside-thickness)/2:Math.round(bottom+(inside-bottom)*(j+1)/(shelves+1))),drawers:heights.map(height=>({height,open:false})),...(key==='tv-floor'?{top:i===2?'drawer':'fixed',topOpen:false,cableGap:i===2?30:0,finish:'solid',handle:'none'}:{})};
  })}};if(key==='tv-floor')result.cabinet.doorOverlay='full';return ['left','double'].includes(door)?autoDoors(result):result;
 }
 function preset(key){if(key==='corner90')return corner().create();
  if(key==='builder')return builder().create();
  const f=presetRaw(key),c=f.cabinet;
  if(c.template==='entry-pegboard')c.pegboardParts=Object.fromEntries(products().pegboardAssembly.parts.map(k=>[k,true]));
  return f;
 }
 function stackedBoxesAvailable(f,c=config(f)){return constructionAvailable(f,c)&&!products().definition(f)?.bookcase;}
 function setStackedBoxes(f,enabled){
  if(typeof enabled!=='boolean')throw Error('上下分柜开关须为布尔值');
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  const c=config(f),before=!!c.stackedBoxes;
  if(enabled)c.stackedBoxes=true;else delete c.stackedBoxes;
  if(before!==enabled&&!hangingWardrobe(c))for(const col of c.columns){
   if(enabled){
    if(col.doorLimits?.storage){col.doorLimits.lower=structuredClone(col.doorLimits.storage);col.doorLimits.upper=structuredClone(col.doorLimits.storage);delete col.doorLimits.storage;}
   }else{
    if(col.doorSections){delete col.doorLeaves;col.doorOpen=col.doorSections.lower.open;if(col.doorSections.lower.angle!==undefined)col.doorAngle=col.doorSections.lower.angle;delete col.doorSections;}
    if(col.doorLimits){if(col.doorLimits.lower)col.doorLimits.storage=col.doorLimits.lower;delete col.doorLimits.lower;delete col.doorLimits.upper;if(!Object.keys(col.doorLimits).length)delete col.doorLimits;}
   }
  }
  return validate({...f,cabinet:c});
 }
 // Explicit upper/lower assembly. The root cabinet is the lower recipe;
 // only the upper recipe is nested, so lower data has one persisted owner.
 function tiersAvailable(f,c=config(f)){return constructionAvailable(f,c)&&!hangingWardrobe(c)&&!products().definition(f)?.bookcase;}
 function tierParts(f){
  const c=config(f),v=c.tiers;if(!v)return [];
  const panels=endPanels(c),width=f.w-panels.left-panels.right,x=(panels.left-panels.right)/2;
  const lower=JSON.parse(JSON.stringify(c));delete lower.tiers;delete lower.endPanels;delete lower.sideClosures;
  const upper=JSON.parse(JSON.stringify(v.upper));delete upper.endPanels;delete upper.sideClosures;
  return [{key:'lower',bottom:0,x,z:(v.lowerDepth-f.d)/2,furniture:{...f,w:width,d:v.lowerDepth,h:v.height,cabinet:lower,mountHeight:0,cx:0,cy:0,rot:0,flip:false}},
   {key:'upper',bottom:v.height,x,z:(v.upperDepth-f.d)/2,furniture:{...f,w:width,d:v.upperDepth,h:height(f)-v.height,cabinet:upper,mountHeight:0,cx:0,cy:0,rot:0,flip:false}}];
 }
 function createTiers(f){
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  const c=config(f);if(c.tiers)return JSON.parse(JSON.stringify(f));if(!tiersAvailable(f,c))throw Error('此专用柜型不支持普通上下柜组合');
  const t=c.thickness,oldStack=!!c.stackedBoxes,H=height(f),level=oldStack?c.plinth+2*t+c.columns[0].shelves.at(-1):Math.max(products().cabinetTiers.minHeight,Math.min(H-products().cabinetTiers.minHeight,Math.round(H*.65))),closure=c.topClosure;
  if(oldStack&&c.columns.some(col=>Math.abs(c.plinth+2*t+col.shelves.at(-1)-level)>.001))throw Error('转换独立上下柜前须将各柜箱分界调为同高');
  delete c.stackedBoxes;delete c.topClosure;
  const upper=JSON.parse(JSON.stringify(c));delete upper.endPanels;delete upper.sideClosures;upper.plinth=0;if(closure)upper.topClosure=closure;
  const states=(col,key)=>{if(col.doorSections){const state=col.doorSections[key];col.doorOpen=state.open;if(state.angle!==undefined)col.doorAngle=state.angle;delete col.doorSections;delete col.doorLeaves;}if(col.doorLimits){const limit=col.doorLimits[key]??col.doorLimits.storage;col.doorLimits=limit?{storage:limit}:undefined;if(!col.doorLimits)delete col.doorLimits;}};
  c.columns.forEach(col=>{if(oldStack)col.shelves.pop();states(col,'lower');});
  upper.columns.forEach(col=>{col.shelves=[];delete col.shelfInsets;delete col.plinth;delete col.bottomPanel;col.drawers=[];col.drawerColumns=1;states(col,'upper');});
  let lower={...f,h:oldStack?level:H,cabinet:c};if(!oldStack)lower=resize(lower,{...lower,h:level});
  lower.cabinet.tiers={height:level,lowerDepth:f.d,upperDepth:f.d,upper};
  return validate({...f,h:H,cabinet:lower.cabinet});
 }
 function withTier(f,key,value){
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  const c=config(f),part=tierParts(f).find(p=>p.key===key);if(!part||value.w!==part.furniture.w||value.d!==part.furniture.d||value.h!==part.furniture.h||value.cabinet?.tiers||value.cabinet?.stackedBoxes||value.cabinet?.sideClosures!==undefined||value.mountHeight!==0||value.type!==part.furniture.type||Object.values(endPanels(value.cabinet)).some(n=>n!==0))throw Error('请在上下柜整体设置中修改宽、深、高；子柜仅编辑自身结构');
  if(key==='upper')c.tiers.upper=JSON.parse(JSON.stringify(value.cabinet));else{const tiers=c.tiers,panels=c.endPanels,closures=c.sideClosures;Object.assign(c,JSON.parse(JSON.stringify(value.cabinet)));for(const field of Object.keys(c))if(!['tiers','endPanels','sideClosures'].includes(field)&&!Object.hasOwn(value.cabinet,field))delete c[field];c.tiers=tiers;if(panels)c.endPanels=panels;if(closures)c.sideClosures=closures;}
  return validate({...f,cabinet:c});
 }
 function configureTiers(f,values={}){
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  const c=config(f),v=c.tiers;if(!v)throw Error('请先启用独立上下柜');
  const next={...f,...Object.fromEntries(['w','h','mountHeight'].filter(k=>values[k]!==undefined).map(k=>[k,values[k]]))},split=values.height??v.height*(height(next)/height(f)),lowerDepth=values.lowerDepth??v.lowerDepth,upperDepth=values.upperDepth??v.upperDepth;
  const oldParts=tierParts(f),panels={left:values.leftPanel??endPanels(c).left,right:values.rightPanel??endPanels(c).right},width=next.w-panels.left-panels.right;
  if(panels.left||panels.right)c.endPanels=panels;else delete c.endPanels;
  const changed=oldParts.map(p=>resize(p.furniture,{...p.furniture,w:width,d:p.key==='lower'?lowerDepth:upperDepth,h:p.key==='lower'?split:height(next)-split}));
  const lower=changed[0].cabinet;if(c.endPanels)lower.endPanels=c.endPanels;if(c.sideClosures)lower.sideClosures=c.sideClosures;
  lower.tiers={height:split,lowerDepth,upperDepth,upper:changed[1].cabinet};return validate({...next,d:Math.max(lowerDepth,upperDepth),cabinet:lower});
 }
 function validateTiers(f){
  const c=config(f),v=c.tiers,r=products().cabinetTiers;
  if(!Array.isArray(c.columns)||!tiersAvailable(f,c)||c.stackedBoxes||!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['height','lowerDepth','upperDepth','upper'].includes(k))||![f.w,height(f),v.height,v.lowerDepth,v.upperDepth].every(Number.isFinite)||v.height<r.minHeight||height(f)-v.height<r.minHeight||[v.lowerDepth,v.upperDepth].some(d=>d<r.minDepth||d>r.maxDepth)||f.d!==Math.max(v.lowerDepth,v.upperDepth)||!v.upper||!Array.isArray(v.upper.columns)||v.upper.plinth!==0||v.upper.columns.some(col=>col.plinth!==undefined)||v.upper.endPanels!==undefined||v.upper.sideClosures!==undefined||v.upper.tiers||v.upper.stackedBoxes)throw Error('上下柜须各至少200mm高，深度150–1200mm，总深取两柜最大值，禁止嵌套分柜');
  const panels=endPanels(c),rule=products().cabinetConstruction.endPanel;
  if(!Number.isFinite(f.w)||f.w<150||f.w>6000||!Number.isFinite(f.h)||f.h<2*r.minHeight||f.h>3200||f.mountHeight!==undefined&&(!Number.isFinite(f.mountHeight)||f.mountHeight<0||f.mountHeight>20000)||c.endPanels!==undefined&&(!c.endPanels||typeof c.endPanels!=='object'||Array.isArray(c.endPanels)||Object.keys(c.endPanels).some(k=>!['left','right'].includes(k)))||c.topClosure||[panels.left,panels.right].some(n=>!Number.isFinite(n)||n<rule.min||n>rule.max))throw Error('上下柜整体宽高或见光板无效；顶封板请在上柜设置');
  if(c.sideClosures!==undefined){const p=c.sideClosures,r=products().cabinetSideClosure;if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!r.sides.includes(k))||!r.sides.every(k=>Number.isFinite(p[k])&&(p[k]===0||p[k]>=r.width.min&&p[k]<=r.width.max)))throw Error('左右收口宽度须为1–300 mm，0表示关闭');}
  for(const part of tierParts(f)){if(!tiersAvailable(part.furniture,part.furniture.cabinet))throw Error('上下子柜须使用普通可组合柜型');validate(part.furniture);}
  return f;
 }
 function hangingLayout(f,column,c=config(f)){
  if(hasLocalPlinth(c)){const p=columnPart(f,column),v=hangingLayout(p.furniture,column-p.column,p.furniture.cabinet);return v?{...v,rods:v.rods.map(r=>({...r,x:r.x+p.center}))}:null;}
  if(!hangingWardrobe(c)&&!c.stackedBoxes)return null;
  const col=c.columns[column],bay=layout(f)[column],base=c.plinth+c.thickness,topShelf=col.shelves.at(-1),rule=products().wardrobeHanging;
  if(topShelf===undefined)return null;
  const bands=[{section:'lower',bottom:base+col.drawers.reduce((n,d)=>n+d.height,0)-c.thickness+frontInset(f,c),top:base+topShelf+(c.stackedBoxes?c.thickness:c.thickness/2)},{section:'upper',bottom:base+topShelf+(c.stackedBoxes?c.thickness:c.thickness/2),top:topDoorLimit(f,c)}];
  const rods=(hangingWardrobe(c)?spaces(f,column).slice(0,-1):[]).filter(g=>g.height>=rule.minGap).map(g=>({x:bay.center,y:base+g.top-rule.topOffset,z:0,w:bay.width-2*rule.endGap,size:rule.profile}));
  return {bands,rods};
 }
 // Obsolete authoring switches are consumed once at the input boundary.
 // Runtime components use explicit thickness and current compartment settings.
 function canonicalConfig(source){
  const upper=source.tiers?.upper,nextUpper=upper?canonicalConfig(upper):upper;
  if(source.backPanel===undefined&&source.autoDoors===undefined&&source.entry?.autoColumns===undefined&&source.entry?.editable===undefined&&nextUpper===upper)return source;
  const c=JSON.parse(JSON.stringify(source));if(nextUpper!==upper)c.tiers.upper=nextUpper;
  if(c.backPanel!==undefined){if(typeof c.backPanel!=='boolean')throw Error('柜体背板开关须为布尔值');if(c.backPanel===false&&!c.entry&&!c.sideboard)c.backThickness=0;delete c.backPanel;}
  if(c.autoDoors!==undefined&&typeof c.autoDoors!=='boolean')throw Error('自动配门设置无效');delete c.autoDoors;
  if(c.entry){if(c.entry.autoColumns!==undefined&&typeof c.entry.autoColumns!=='boolean')throw Error('玄关柜自动分区设置无效');delete c.entry.autoColumns;delete c.entry.editable;}
  return c;
 }
 function config(f){if(cornerCabinet(f))return {version:1,template:'corner90',thickness:f.cabinet.thickness,backThickness:f.cabinet.backThickness,plinth:f.cabinet.plinth,columns:[{door:'none',doorOpen:false,drawers:[],shelves:[]}]};
  if(f.cabinet)return canonicalConfig(JSON.parse(JSON.stringify(f.cabinet)));
  if(f.type==='vanity'){const c=preset('base').cabinet;c.plinth=0;c.columns=Array.from({length:f.w>=1100?2:1},()=>({door:'double',doorOpen:false,shelves:[],drawers:[]}));return c;}
  const p=presetRaw(defaultId(f));p.cabinet.columns=p.cabinet.columns.slice(0,Math.max(1,Math.floor((f.w-18)/118)));
  if(f.type==='nightstand')p.cabinet.columns[0].drawers=p.cabinet.columns[0].drawers.slice(0,2);
  const h=height(f),inside=h-p.cabinet.plinth-36,old=p.h-p.cabinet.plinth-36;
  for(const c of p.cabinet.columns){c.shelves=c.shelves.map(v=>Math.round(v*inside/old));c.drawers=c.drawers.map(v=>({...v,height:Math.max(60,Math.round(v.height*inside/old))}));}
  return p.cabinet.columns.every(col=>col.door!=='none'&&col.top!=='drawer')?autoDoors({...f,cabinet:p.cabinet}).cabinet:p.cabinet;
 }
 function height(f){if(componentCabinet(f))return builder().dimensions(f).h;if(f.kitchen)return f.kitchen.baseHeight;if(f.type==='vanity')return f.cabinet?.bodyHeight??products().cabinetSpec(f).bodyHeight;return f.h||({nightstand:500,chest:850,shoecab:1000,tvstand:450,bookshelf:1800,kitchenwall:700}[f.type])||preset(defaultId(f)).h;}
 function topClosure(c){return {height:c.topClosure?.height??0,doorGap:c.topClosure?.doorGap??0};}
 function sideClosureAvailable(f,c=config(f)){return supported(f)&&!f.kitchen&&c.template!=='entry-pegboard';}
 function sideClosures(c){return {left:c.sideClosures?.left??0,right:c.sideClosures?.right??0};}
 function frontColor(f,column,c=config(f)){
  const face=c.columns[column],rounded=c.template===products().definition('bookshelf_yeswood_y52y09')?.bookcase?.template,color=c.appearance?.frontColor??f.color??palette.front;
  return face.doorColor||(face.finish==='wood'&&!rounded?(c.appearance?.bodyColor??palette.body):!c.sideboard&&(c.entry||doorOverlay(f,c)!=='inset')&&color==='#d5c4bb'?'#f3f1ec':color);
 }
 function sideClosureColor(f,column,c=config(f)){return frontColor(f,column,c);}
 function setSideClosures(f,value){
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  const c=config(f),rule=products().cabinetSideClosure;
  if(!sideClosureAvailable(f,c)||!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!rule.sides.includes(k))||!rule.sides.every(k=>Number.isFinite(value[k])&&(value[k]===0||value[k]>=rule.width.min&&value[k]<=rule.width.max)))throw Error('左右收口宽度须为1–300 mm，0表示关闭');
  if(value.left||value.right)c.sideClosures={...value};else delete c.sideClosures;
  return validate({...f,cabinet:c});
 }
 // Independent front-facing strips outside the nominal cabinet. They never
 // change the cabinet centre, clear widths or existing end-panel thickness.
 function sideClosureParts(f,c=config(f)){
  if(c.tiers)return tierParts(f).flatMap(part=>sideClosureParts({...part.furniture,w:f.w,cabinet:{...part.furniture.cabinet,sideClosures:c.sideClosures}}, {...part.furniture.cabinet,sideClosures:c.sideClosures}).map(p=>({...p,tier:part.key,bottom:p.bottom+part.bottom,z:p.z+part.z})));
  const widths=sideClosures(c),parts=[],t=c.thickness;
  for(const side of products().cabinetSideClosure.sides){
   const w=widths[side];if(!w)continue;
   const column=side==='left'?0:c.columns.length-1,col=c.columns[column],s=c.sideboard;
   const split=s&&!col.fridgeBay?s.baseHeight+s.counterThickness+s.nicheHeight:null;
   const bands=split===null?[{bottom:0,h:height(f),depth:s?(s.fridgeDepth??f.d):f.d}]:[{bottom:0,h:split,depth:s.lowerDepth},{bottom:split,h:height(f)-split,depth:s.upperDepth}];
   bands.forEach((band,index)=>parts.push({side,column,index,w,h:band.h,d:t,x:(side==='left'?-1:1)*(f.w+w)/2,z:(s?sideboardPosition(f,col.fridgeBay?'fridge':index===0?'lower':'upper',c).rear:-f.d/2)+band.depth-t/2,bottom:band.bottom}));
  }
  return parts;
 }
 function sideClosureOutline(f){
  const parts=sideClosureParts(f),p=sideClosures(config(f)),left=-f.w/2,right=f.w/2,back=-f.d/2,front=f.d/2;
  const span=side=>{const a=parts.filter(p=>p.side===side);return [Math.min(...a.map(p=>p.z-p.d/2)),Math.max(...a.map(p=>p.z+p.d/2))];};
  const points=[[left,back],[right,back]];
  if(p.right){const [a,b]=span('right');points.push([right,a],[right+p.right,a],[right+p.right,b],[right,b]);}
  points.push([right,front],[left,front]);
  if(p.left){const [a,b]=span('left');points.push([left,b],[left-p.left,b],[left-p.left,a],[left,a]);}
  return points.filter((point,i)=>!i||point.some((v,j)=>v!==points[i-1][j]));
 }
 function topClosureAvailable(f,c=config(f)){return constructionAvailable(f,c)||supported(f)&&!f.kitchen&&f.type!=='vanity'&&(!!c.entry||!!c.sideboard);}
 function topClosureParts(f,c=config(f)){
  const H=topClosure(c).height;if(!H)return [];
  const t=c.thickness,back=-f.d/2,segments=c.sideboard?moduleLayout(f).map((m,column)=>({...m,column,depth:c.columns[column].fridgeBay?(c.sideboard.fridgeDepth??f.d):c.sideboard.upperDepth,rear:sideboardPosition(f,c.columns[column].fridgeBay?'fridge':'upper',c).rear})):assemblyLayout(f,c).boxes.map(m=>({...m,depth:f.d}));
  const fronts=segments.map(s=>({...s,front:(s.rear??back)+s.depth-t})),returns=[];
  for(let i=0;i<fronts.length-1;i++){
   const a=fronts[i],b=fronts[i+1],difference=Math.abs(a.front-b.front);if(difference<=t)continue;
   const deep=a.front>b.front?a:b,sign=deep===a?-1:1;
   // The return stays on the deeper module's side of the door seam.
   // Its shallow end meets the side of the shallow fascia, behind the door.
   returns.push({column:deep.column,kind:'return',w:t,d:difference,x:b.left+sign*t/2,z:(a.front+b.front)/2-t});
  }
  return [...fronts.map(s=>({column:s.column,kind:'front',w:s.width,d:t,x:s.center,z:s.front-t/2})),...returns].map(p=>({...p,bottom:bodyHeight(f),h:H}));
 }
 function bodyHeight(f){return height(f)-(f.cabinet?.topClosure?.height??0);}
 // The leaf overlaps the closure. Explicit gap is measured to the actual top
 // edge, including the historical 1 mm perimeter gap supplied by doorPose().
 function topDoorLimit(f,c=config(f)){return frontHeight(f,c)-frontInset(f,c)-Math.max(0,topClosure(c).doorGap-1);}
 function setTopClosure(f,value){
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  const c=config(f);if(!topClosureAvailable(f,c))throw Error('此结构暂不支持通用顶封板；洞洞板、烟机嵌合及抽拉台面须单独设计');
  if(value.height===topClosure(c).height&&value.doorGap===topClosure(c).doorGap&&Object.keys(value).every(k=>['height','doorGap'].includes(k)))return JSON.parse(JSON.stringify(f));
  if(value.height||value.doorGap){c.topClosure={...value};if(value.height)c.doorOverlay='full';}else delete c.topClosure;
  return validate({...f,h:height(f),cabinet:c});
 }
 // Used by the single input upgrade boundary and explicit design operations.
 // Keep optional structural defaults intact; door edits protect the effective
 // drawer count without needlessly changing existing procurement signatures.
 function upgradeDesign(f){if(cornerCabinet(f))return corner().validate(JSON.parse(JSON.stringify(f)));
  if(componentCabinet(f))return builder().validate(JSON.parse(JSON.stringify(f)));
  const next=JSON.parse(JSON.stringify(f)),c=config(f);
  if(c.template==='entry-pegboard'){
   const rule=products().pegboardAssembly,old=c.pegboardParts||{};
   c.pegboardParts=Object.fromEntries(rule.parts.map(k=>[k,old[k]??(rule.accessoryParts.includes(k)?old.accessories:undefined)??true]));
  }
  next.cabinet=c;return validate(next);
 }
 function frontHeight(f,c=config(f)){return c.template==='kitchen-base'&&Number.isFinite(c.frontTop)?c.frontTop:height(f);}
 // Kitchen module configs are derived, never written into the saved kitchen.
 function kitchenOverlay(f,c=config(f)){return f.type==='kitchenwall'||c.template==='kitchen-base'||c.template==='base';}
 function doorOverlay(f,c=config(f)){return c.doorOverlay??(kitchenOverlay(f,c)||!!c.entry||c.template==='entry-pegboard'||f.type==='wardrobe'||['storage','wardrobe'].includes(c.template)?'full':'inset');}
 function fullOverlay(f,c=config(f)){return doorOverlay(f,c)==='full';}
 function frontSpan(f,index,c=config(f)){
  if(c.hoodBayHeight!==undefined&&index!==1){const inset=frontInset(f,c);return index===0?{left:-f.w/2+inset,right:0}:{left:0,right:f.w/2-inset};}
  const part=assemblyLayout(f,c).compartments[index],bay=part.clear,mode=doorOverlay(f,c),t=c.thickness,cover=mode==='inset'?0:t/2;
  return {left:bay.left-(mode==='full'&&part.startsBox?t:cover),right:bay.left+bay.width+(mode==='full'&&part.endsBox?t:cover)};
 }
 function frontInset(f,c=config(f)){const mode=doorOverlay(f,c);return mode==='full'?0:mode==='half'?c.thickness/2:c.thickness;}
 // Hood storage partitions are internal; two outer-hinged leaves cover the whole cabinet.
 // Shared nominal-width rule; kitchen fronts keep their functional cavity intact.
 const autoDoorCount=width=>Math.max(1,Math.min(24,Math.max(Math.round(width/450),Math.ceil(width/500))));
 function frontLeafCount(f,index,c=config(f)){const door=frontDoor(f,index,c);return door==='none'?0:c.hoodBayHeight===undefined&&!verticalDoor(door)&&c.template==='kitchen-base'&&c.autoFrontWidth!==undefined?autoDoorCount(c.autoFrontWidth):door==='double'?2:1;}
 const rightDoorHinge=(door,leaf,count,pairing,singleHinge,layout)=>layout?['right','paired'].includes(layout[leaf]):singleHinge!==undefined&&leaf===singleDoorLeaf(count,pairing)?singleHinge==='right':door==='right'||count>1&&(pairing==='start'?leaf%2===1:leaf%2===(count%2?0:1)&&!(count%2&&leaf===0));
 // Hood storage partitions are internal; two outer-hinged leaves cover the whole cabinet.
 function pegboardParts(f,c=config(f)){if(c.template!=='entry-pegboard')return null;const rule=products().pegboardAssembly;const parts=Object.fromEntries(rule.parts.map(key=>[key,c.pegboardParts?.[key]!==false]));return {...parts,accessories:rule.accessoryParts.some(key=>parts[key]),thickness:rule.thickness};}
 function movablePegboard(f,c=config(f)){const parts=pegboardParts(f,c);return !!parts&&c.columns.length===1&&products().pegboardAssembly.structureParts.every(key=>!parts[key])&&c.columns.every(col=>col.pegboard);}
 function purePegboard(f,c=config(f)){const parts=pegboardParts(f,c);return !!parts&&c.columns.length===1&&products().pegboardAssembly.parts.every(key=>!parts[key])&&c.columns.every(col=>col.pegboard);}
 function pegboardPlacement(f,c=config(f)){
  if(!movablePegboard(f,c))return null;
  const base=c.plinth+c.thickness+Math.min(...c.columns.map(col=>col.drawers.reduce((n,d)=>n+d.height,0))),bottom=c.pegboardBottom??base;
  return {bottom,offset:bottom-base};
 }
 // Panel-local hatch coordinates, shared with production geometry and opening sweeps.
 function pegboardRegion(f,column,c=config(f)){
  const col=c.columns[column];if(c.template!=='entry-pegboard'||!col?.pegboard)return null;
  const bay=layout(f)[column],bottom=col.drawers.reduce((n,d)=>n+d.height,0),base=c.plinth+c.thickness;
  return {left:bay.left,width:bay.width,bottom:base+bottom,top:base+col.doorBottom-c.thickness,depth:-f.d/2+c.thickness,thickness:backThickness(c,'pegboard'),offset:pegboardPlacement(f,c)?.offset??0};
 }
 // One lattice for the fixed board and its leaf; missing settings stay derived.
 function pegboardHoles(f,column,c=config(f)){
  const col=c.columns[column];if(!col?.pegboard)return null;
  const r=pegboardRegion(f,column,c)??{width:layout(f)[column].width,bottom:col.drawers.reduce((n,d)=>n+d.height,0),top:col.doorBottom-c.thickness};
  const rule=products().pegboardAssembly.holes,h=c.columns[column].pegboardHoles??{},width=r.width,height=r.top-r.bottom;
  const diameter=h.diameter??rule.diameter,margin=Math.max(rule.margin,diameter/2+rule.minWeb),spanX=width-2*margin,spanY=height-2*margin;
  const columns=h.columns??Math.max(2,Math.floor(spanX/rule.pitch)+1),rows=h.rows??Math.max(2,Math.floor(spanY/rule.pitch)+1);
  const pitchX=h.columns===undefined?rule.pitch:spanX/(columns-1),pitchY=h.rows===undefined?rule.pitch:spanY/(rows-1);
  return {diameter,columns,rows,marginX:(width-pitchX*(columns-1))/2,marginY:(height-pitchY*(rows-1))/2,pitchX,pitchY};
 }
 function validatePegboardHoles(f,column){
  const h=f.cabinet.columns[column].pegboardHoles;if(h===undefined)return;
  const rule=products().pegboardAssembly.holes,r=pegboardHoles(f,column),keys=['diameter','rows','columns'];
  if(!h||typeof h!=='object'||Array.isArray(h)||Object.keys(h).some(k=>!keys.includes(k))||!r||!keys.every(k=>Number.isFinite(h[k]))||h.diameter<rule.minDiameter||h.diameter>rule.maxDiameter||!['rows','columns'].every(k=>Number.isInteger(h[k])&&h[k]>=2&&h[k]<=rule.maxAxis)||h.rows*h.columns>rule.maxCount||Math.min(r.pitchX,r.pitchY)<h.diameter+rule.minWeb)throw Error('孔径须为 2–30 mm，行列各 2–200，总孔位不超过 3000，孔间净距至少 2 mm');
 }
 function pegboardBoxCandidates(f,column,furniture,plan){
  const r=pegboardRegion(f,column);if(!r)return [];
  const P=products(),rule=P.pegboardAssembly.hatch,angle=(f.rot||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle),base=P.floorBase(plan,f,furniture);if(!base.known)return [];
  const local=(x,z)=>{const dx=x-f.cx,dz=z-f.cy;return [(dx*cos+dz*sin)*(f.flip?-1:1),-dx*sin+dz*cos];},out=[];
  for(const box of furniture){
   if(box.id===f.id||box.obj||!P.definition(box)?.wallRecess||P.modelError(box))continue;
   const a=(box.rot||0)*Math.PI/180;if(Math.cos(a-angle)<Math.cos(rule.alignmentDegrees*Math.PI/180))continue;
   const points=[-1,1].map(side=>local(box.cx+side*box.w/2*Math.cos(a)-box.d/2*Math.sin(a),box.cy+side*box.w/2*Math.sin(a)+box.d/2*Math.cos(a)));
   if(points.some(p=>p[1]>r.depth+1e-6||r.depth-p[1]>rule.maxRearGap+1e-6))continue;
   const v=P.vertical(box),datum=P.floorBase(plan,box,furniture);if(!v||!datum.known)continue;
   const left=Math.min(...points.map(p=>p[0]))-r.left,right=Math.max(...points.map(p=>p[0]))-r.left,bottom=v.bottom+datum.z-base.z-r.bottom-r.offset,top=v.top+datum.z-base.z-r.bottom-r.offset;
   if(right<=0||left>=r.width||top<=0||bottom>=r.top-r.bottom)continue;
   out.push({id:box.id,name:box.name||'电箱',left,right,bottom,top});
  }return out;
 }
 // Closed access opening versus the union of eligible box front faces, in board-local mm.
 function pegboardHatchAlignment(f,column,furniture,plan){
  const r=pegboardRegion(f,column),h=config(f).columns[column]?.pegboardHatch;if(!r||!h)return null;
  const boxes=pegboardBoxCandidates(f,column,furniture,plan);if(!boxes.length)return {column,pending:true,message:'未找到后方电箱，无法测量实际余量'};
  const box={left:Math.min(...boxes.map(b=>b.left)),right:Math.max(...boxes.map(b=>b.right)),bottom:Math.min(...boxes.map(b=>b.bottom)),top:Math.max(...boxes.map(b=>b.top))},opening={left:h.left,right:h.left+h.w,bottom:h.bottom,top:h.bottom+h.h},padding=pegboardHatchPadding(h),actual={left:box.left-opening.left,right:opening.right-box.right,bottom:box.bottom-opening.bottom,top:opening.top-box.top};
  const point=(x,y)=>[r.left+x,r.bottom+r.offset+y,r.depth+r.thickness+2],cx=(box.left+box.right)/2,cy=(box.bottom+box.top)/2;
  const edges={left:[point(opening.left,cy),point(box.left,cy)],right:[point(box.right,cy),point(opening.right,cy)],bottom:[point(cx,opening.bottom),point(cx,box.bottom)],top:[point(cx,box.top),point(cx,opening.top)]};
  const outline=rect=>[[rect.left,rect.bottom],[rect.right,rect.bottom],[rect.right,rect.top],[rect.left,rect.top]].map(([x,y])=>point(x,y));
  return {column,boxIds:boxes.map(b=>b.id),box:outline(box),opening:outline(opening),sides:products().pegboardAssembly.hatch.padding.sides.map(side=>({side,actual:Math.round(actual[side]*1e6)/1e6,target:padding[side],matches:Math.abs(actual[side]-padding[side])<=1e-6,a:edges[side][0],b:edges[side][1]}))};
 }
 // Separate local openings retain the fixed web between distant boxes.
 function pegboardHatchEnvelope(h){
  if(!h.panels)return h;
  const left=Math.min(...h.panels.map(p=>p.left)),bottom=Math.min(...h.panels.map(p=>p.bottom));
  return {...h,left,bottom,w:Math.max(...h.panels.map(p=>p.left+p.w))-left,h:Math.max(...h.panels.map(p=>p.bottom+p.h))-bottom};
 }
 function pegboardHatches(f,column,c=config(f)){
  const r=pegboardRegion(f,column,c),h=c.columns[column]?.pegboardHatch;if(!r||!h||r.thickness<=0)return [];
  const rule=products().pegboardAssembly.hatch;
  return (h.panels??[h]).map((p,leaf)=>({...p,leaf,left:r.left+p.left,bottom:r.bottom+p.bottom,top:r.bottom+p.bottom+p.h,depth:r.depth,thickness:r.thickness,offset:r.offset,gap:rule.gap,angle:rule.angle}));
 }
 function pegboardHatchAlignments(f,column,furniture,plan){
  const h=config(f).columns[column]?.pegboardHatch;if(!h?.panels)return [pegboardHatchAlignment(f,column,furniture,plan)].filter(Boolean);
  const boxes=pegboardBoxCandidates(f,column,furniture,plan);
  return h.panels.map((p,leaf)=>{const next=JSON.parse(JSON.stringify(f));next.cabinet.columns[column].pegboardHatch={...h,...p};delete next.cabinet.columns[column].pegboardHatch.panels;
   const ids=new Set(boxes.filter(b=>b.right>p.left&&b.left<p.left+p.w&&b.top>p.bottom&&b.bottom<p.bottom+p.h).map(b=>b.id));
   return {...pegboardHatchAlignment(next,column,furniture.filter(b=>ids.has(b.id)),plan),leaf};});
 }
 function pegboardHatchPadding(hatch){
  const rule=products().pegboardAssembly.hatch,padding=hatch?.padding;
  if(padding===undefined)return Object.fromEntries(rule.padding.sides.map(key=>[key,rule.fitPadding]));
  if(!padding||typeof padding!=='object'||Array.isArray(padding)||Object.keys(padding).length!==rule.padding.sides.length||!rule.padding.sides.every(key=>Object.hasOwn(padding,key)&&Number.isFinite(padding[key])&&padding[key]>=rule.padding.min&&padding[key]<=rule.padding.max))throw Error(`自动适配上下左右余量须分别为 ${rule.padding.min}–${rule.padding.max} mm`);
  return {...padding};
 }
 function fitPegboardHatch(f,column,{furniture,plan,padding}={}){
  if(f.locked)throw Error('家具已锁定，请先解锁');
  const sides=products().pegboardAssembly.hatch.padding.sides,insets=padding===undefined?pegboardHatchPadding(f.cabinet?.columns?.[column]?.pegboardHatch):pegboardHatchPadding({padding:typeof padding==='number'?Object.fromEntries(sides.map(key=>[key,padding])):padding});
  const boxes=pegboardBoxCandidates(f,column,furniture??[],plan);if(!boxes.length)throw Error('未找到板后 500 mm 内、正面朝向一致且投影相交的电箱，请核对位置和高度基准');
  const next=JSON.parse(JSON.stringify(f)),col=next.cabinet.columns[column],old=col.pegboardHatch??defaultPegboardHatch(f,column),rule=products().pegboardAssembly.hatch;
  let panels=boxes.map(b=>({left:b.left-insets.left,bottom:b.bottom-insets.bottom,w:b.right-b.left+insets.left+insets.right,h:b.top-b.bottom+insets.top+insets.bottom}));
  // Only adjacent/overlapping access areas share a cover; distant boxes never bridge the intervening board.
  for(let merged=true;merged;){merged=false;outer:for(let i=0;i<panels.length;i++)for(let j=i+1;j<panels.length;j++){
   const a=panels[i],b=panels[j],dx=Math.max(a.left,b.left)-Math.min(a.left+a.w,b.left+b.w),dy=Math.max(a.bottom,b.bottom)-Math.min(a.bottom+a.h,b.bottom+b.h);
   if(dx>=rule.minWeb-1e-7||dy>=rule.minWeb-1e-7)continue;
   panels[i]=pegboardHatchEnvelope({panels:[a,b]});delete panels[i].panels;panels.splice(j,1);merged=true;break outer;
  }}
  panels.sort((a,b)=>a.bottom-b.bottom||a.left-b.left);
  const prior=old.panels??[old],used=new Set();
  panels=panels.map(p=>{const match=prior.map((v,i)=>({v,i,d:Math.hypot(v.left+v.w/2-p.left-p.w/2,v.bottom+v.h/2-p.bottom-p.h/2)})).filter(v=>!used.has(v.i)).sort((a,b)=>a.d-b.d)[0];if(match)used.add(match.i);
   return {...Object.fromEntries(['left','bottom','w','h'].map(k=>[k,Math.round(p[k]*1e6)/1e6])),hinge:match?.v.hinge??old.hinge,open:match?.v.open??old.open};});
  col.pegboardHatch=panels.length===1?{...old,...panels[0]}:pegboardHatchEnvelope({...old,panels});
  if(panels.length===1)delete col.pegboardHatch.panels;
  try{return validate(next);}catch(e){throw Error('适配范围超出洞洞板可用区域，请调整电箱／板的位置或余量。'+e.message);}
 }
 // Recompute in the existing application transaction, storing only valid geometry.
 function editPegboardHatchMargin(f,column,side,value,context,leaf){
  if(f.locked)throw Error('家具已锁定，请先解锁');
  const rule=products().pegboardAssembly.hatch.padding;if(!rule.sides.includes(side))throw Error('余量方向无效');
  const next=JSON.parse(JSON.stringify(f)),h=next.cabinet?.columns[column]?.pegboardHatch;if(!h)throw Error('检修盖板不存在');
  h.padding={...pegboardHatchPadding(h),[side]:value};pegboardHatchPadding(h);
  if(h.mode==='auto')return fitPegboardHatch(next,column,context);
  const target=h.panels?.[leaf??0]??h,alignment=pegboardHatchAlignments(f,column,context.furniture,context.plan)[leaf??0];if(!alignment||alignment.pending)throw Error('未找到后方电箱，无法按余量定位');
  const actual=alignment.sides.find(s=>s.side===side).actual,delta=value-actual;
  if(side==='left'){target.left-=delta;target.w+=delta;}else if(side==='right')target.w+=delta;else if(side==='bottom'){target.bottom-=delta;target.h+=delta;}else target.h+=delta;
  for(const key of ['left','bottom','w','h'])target[key]=Math.round(target[key]*1e6)/1e6;
  next.cabinet.columns[column].pegboardHatch=pegboardHatchEnvelope(h);
  return validate(next);
 }
 function setPegboardHatchMode(f,column,mode,context){
  if(f.locked)throw Error('家具已锁定，请先解锁');
  if(!products().pegboardAssembly.hatch.modes.includes(mode))throw Error('检修盖板模式无效');
  const next=mode==='auto'?fitPegboardHatch(f,column,context):JSON.parse(JSON.stringify(f));
  if(!next.cabinet.columns[column].pegboardHatch)throw Error('请先设置检修盖板');
  next.cabinet.columns[column].pegboardHatch.mode=mode;return validate(next);
 }
 function normalizePegboardHatches(furniture,plan,{editable=f=>!f.locked}={}){
  furniture.forEach((f,index)=>{
   if(!(Array.isArray(f.cabinet?.columns)&&f.cabinet.columns.some(col=>col?.pegboardHatch?.mode==='auto'))||!editable(f)||products().modelError(f))return;
   let next=f;
   for(let i=0;i<f.cabinet.columns.length;i++)if(f.cabinet.columns[i].pegboardHatch?.mode==='auto'){
    try{next=fitPegboardHatch(next,i,{furniture,plan});}catch{} // Retain valid geometry; the shared check reports why adaptation is pending.
   }
   if(JSON.stringify(next.cabinet)!==JSON.stringify(f.cabinet))furniture[index]=next;
  });return furniture;
 }
 function pegboardAutoChecks(f,furniture,plan){
  const issues=[];
  f.cabinet?.columns?.forEach((col,column)=>{
   const h=col.pegboardHatch;if(h?.mode!=='auto')return;
   try{const next=fitPegboardHatch({...f,locked:false},column,{furniture,plan}).cabinet.columns[column].pegboardHatch;if(['left','bottom','w','h'].some(k=>Math.abs(h[k]-next[k])>1e-6)||(h.panels?.length??0)!==(next.panels?.length??0)||h.panels?.some((p,i)=>['left','bottom','w','h'].some(k=>Math.abs(p[k]-next.panels[i][k])>1e-6)))throw Error('盖板尚未同步，请解除柜体／图层锁定后重新适配');}
   catch(e){issues.push({kind:'pegboardfit',id:f.id,column,name:f.name,pending:true,message:`${f.name||'洞洞板'} · 分区 ${column+1} 自动适配待核对：${e.message}，保留上次有效盖板`});}
  });return issues;
 }
 function defaultPegboardHatch(f,column){const r=pegboardRegion(f,column),rule=products().pegboardAssembly.hatch;if(!r)throw Error('该分区没有洞洞板');const w=Math.min(rule.defaultWidth,r.width-2*rule.margin),h=Math.min(rule.defaultHeight,r.top-r.bottom-2*rule.margin);return {left:(r.width-w)/2,bottom:(r.top-r.bottom-h)/2,w,h,hinge:'left',open:false};}
 function pegboardHatch(f,column,c=config(f)){
  const region=pegboardRegion(f,column,c),h=c.columns[column]?.pegboardHatch;if(!region||!h||region.thickness<=0)return null;
  const rule=products().pegboardAssembly.hatch;
  return {...h,left:region.left+h.left,bottom:region.bottom+h.bottom,top:region.bottom+h.bottom+h.h,depth:region.depth,thickness:region.thickness,offset:region.offset,gap:rule.gap,angle:rule.angle};
 }
 function validatePegboardHatch(f,column){
  const c=f.cabinet,h=c.columns[column].pegboardHatch;if(h===undefined)return;
  const r=pegboardRegion(f,column,c),rule=products().pegboardAssembly.hatch,keys=['left','bottom','w','h','hinge','open','mode','padding','panels'];
  pegboardHatchPadding(h);
  if(h?.panels!==undefined){
   if(!Array.isArray(h.panels)||h.panels.length<2||h.panels.length>rule.maxPanels)throw Error('检修盖板分块数量无效');
   for(const p of h.panels){if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['left','bottom','w','h','hinge','open'].includes(k)))throw Error('检修盖板分块字段无效');const single=JSON.parse(JSON.stringify(f));single.cabinet.columns[column].pegboardHatch={...p};validatePegboardHatch(single,column);}
   const envelope=pegboardHatchEnvelope(h);if(['left','bottom','w','h'].some(k=>Math.abs(h[k]-envelope[k])>1e-6))throw Error('检修盖板分块与总范围不一致');
   for(let i=0;i<h.panels.length;i++)for(let j=i+1;j<h.panels.length;j++){const a=h.panels[i],b=h.panels[j],dx=Math.max(a.left,b.left)-Math.min(a.left+a.w,b.left+b.w),dy=Math.max(a.bottom,b.bottom)-Math.min(a.bottom+a.h,b.bottom+b.h);if(dx<rule.minWeb-1e-7&&dy<rule.minWeb-1e-7)throw Error('检修盖板分块之间须保留至少 '+rule.minWeb+' mm 固定板');}
  }
  if(!r||!h||h.mode!==undefined&&!rule.modes.includes(h.mode)||typeof h!=='object'||Array.isArray(h)||Object.keys(h).some(k=>!keys.includes(k))||!['left','right'].includes(h.hinge)||typeof h.open!=='boolean'||![h.left,h.bottom,h.w,h.h].every(Number.isFinite)||h.w<rule.min||h.h<rule.min||h.left<rule.margin||h.bottom<rule.margin||h.left+h.w>r.width-rule.margin+1e-7||h.bottom+h.h>r.top-r.bottom-rule.margin+1e-7)throw Error('检修盖板宽高至少 50 mm，四边须保留 20 mm 固定板；仅用于玄关洞洞板开放区');
 }
 // Actual closed assembly envelope. The numeric production recorder also powers collision geometry.
 const assemblyBoundsCache=new Map();
 function recordedAssemblyBounds(f,key){
  const cached=assemblyBoundsCache.get(key);if(cached)return {...cached};
  const M=root.FurnishCabinetMotion||(typeof require==='function'?require('./cabinet-motion.js'):null);if(!M)return null;
  const records=M.boards(f,{includeStatic:true});if(!records.length)return null;
  const xs=records.flatMap(b=>b.poly.map(p=>p[0])),zs=records.flatMap(b=>b.poly.map(p=>p[1])),left=Math.min(...xs),right=Math.max(...xs),back=Math.min(...zs),front=Math.max(...zs),bottom=Math.min(...records.map(b=>b.bottom)),top=Math.max(...records.map(b=>b.top));
  const bounds={left,right,back,front,bottom,top,w:right-left,d:front-back,h:top-bottom};
  if(assemblyBoundsCache.size>=128)assemblyBoundsCache.delete(assemblyBoundsCache.keys().next().value);
  assemblyBoundsCache.set(key,bounds);return {...bounds};
 }
 function assemblyBounds(f){if(cornerCabinet(f))return corner().dimensions(f);
  if(componentCabinet(f)&&f.type!=='vanity'&&f.cabinet.boxes.some(b=>b.carcass===false||b.components.some(p=>p.kind==='board'))){
   // The standalone board recorder reads the cabinet's own configuration.
   // Include saved values so in-place edits invalidate this local outline.
   const bounds=recordedAssemblyBounds(f,JSON.stringify(f));if(bounds)return bounds;
  }
  if(f?.kitchen&&(f.kitchen.laundry?.worktop||f.kitchen.modules?.some(m=>m.cabinetPlacement?.independent)||Object.keys((root.FurnishKitchen||require('./kitchen-core.js')).assemblyConfig(f)).some(k=>/^cabinet[0-9]+$/.test(k))))return (root.FurnishCabinetAssembly||require('./cabinet-assembly-core.js')).bounds(f);
  if(f?.obj||f?.cabinet?.template!=='entry-pegboard'||!f.cabinet.pegboardParts||!Object.values(f.cabinet.pegboardParts).some(v=>v===false))return null;
  return recordedAssemblyBounds({...f,rot:0,flip:false},JSON.stringify([f.type,f.w,f.d,f.h,f.cabinet]));
 }
 function resizeAssembly(f,values){
  const b=assemblyBounds(f);if(!b)return resize(f,{...f,...values});
  let next=JSON.parse(JSON.stringify(f));const c=next.cabinet,parts=pegboardParts(f),freestandingPanel=!parts.upper&&!parts.lower&&!parts.left&&!parts.right;
  for(const key of ['w','d','h'])if(values[key]!==undefined&&(!Number.isFinite(values[key])||values[key]<=0))throw Error('请输入有效的剩余实体尺寸');
  if(freestandingPanel){
   if(values.d!==undefined&&Math.abs(values.d-b.d)>.01)throw Error('洞洞板深度由 18 mm 板厚及保留附件决定');
   if(values.w!==undefined)next=scaleWidths(f,{...next,w:values.w+(c.columns.length+1)*c.thickness});
   if(values.h!==undefined){for(const col of next.cabinet.columns){const old=col.doorBottom,index=col.shelves.findIndex(v=>Math.abs(v+c.thickness-old)<.01),boundary=col.drawers.reduce((n,d)=>n+d.height,0)+c.thickness+values.h;col.doorBottom=boundary;if(index>=0)col.shelves[index]=boundary-c.thickness;}
    next.h=Math.max(height(f),...next.cabinet.columns.map(col=>col.doorBottom+c.plinth+2*c.thickness+100));}
  }else{
   const dims={...f,h:height(f)};for(let step=0;step<20;step++){const current=step?assemblyBounds(next):b;let changed=false;for(const key of ['w','d','h'])if(values[key]!==undefined&&Math.abs(values[key]-current[key])>.001){dims[key]+=values[key]-current[key];changed=true;}if(!changed)break;next=resize(f,dims);}const result=assemblyBounds(next);if(['w','d','h'].some(key=>values[key]!==undefined&&Math.abs(values[key]-result[key])>.01))throw Error('剩余实体尺寸受板件结构约束，请调整部件设置');
  }
  return validate(next);
 }
 function frontDoor(f,index,c=config(f)){if(pegboardParts(f,c)?.upper===false)return 'none';return c.hoodBayHeight!==undefined&&index===1?'none':c.columns[index].door;}
 const independent=c=>c.boxConstruction==='independent';
 // Resolve physical box ownership once. This is derived data, never another
 // persisted tree. Outer boundaries have full side boards; shared dividers
 // contribute half a board to each neighbouring compartment.
 function boxTopology(c){
  const n=c.columns.length,t=c.thickness,joints=Array.from({length:Math.max(0,n-1)},(_,i)=>independent(c)&&c.boxJoints?.[i]!=='shared'?'separate':'shared'),boxes=[],compartments=[];
  let start=0;for(let i=0;i<n;i++)if(i===n-1||joints[i]==='separate'){
   const box=boxes.length;boxes.push({index:box,start,end:i+1});
   for(let column=start;column<=i;column++){const startsBox=column===start,endsBox=column===i;compartments.push({column,box,localIndex:column-start,startsBox,endsBox,allowance:t*((startsBox?1:.5)+(endsBox?1:.5))});}start=i+1;
  }
  return {boxes,compartments,joints,structureWidth:(n+boxes.length)*t+panelWidth(c)};
 }
 const columnAllowance=(c,index)=>boxTopology(c).compartments[index].allowance;
 function boxJoints(c){return boxTopology(c).joints;}
 function storeBoxJoints(c,joints){if(joints.some(v=>v==='shared'))c.boxJoints=joints;else delete c.boxJoints;}
 function boxRanges(c){return boxTopology(c).boxes.map(({start,end})=>({start,end}));}
 const minColumnWidth=(c,index)=>{const a=boxTopology(c),part=a.compartments[index],box=a.boxes[part.box];return Math.max(100,independent(c)&&box.end-box.start===1?products().cabinetConstruction.minBoxWidth-part.allowance:0);};
 function setBoxJoints(f,joints){
  const c=config(f),rule=products().cabinetConstruction;
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  if(!independent(c)||!constructionAvailable(f,c)||!Array.isArray(joints)||joints.length!==c.columns.length-1||Array.from(joints).some(v=>!rule.joints.includes(v)))throw Error('请为独立柜体的每个相邻隔间选择同箱隔板或独立柜箱');
  if(JSON.stringify(joints)===JSON.stringify(boxJoints(c)))return JSON.parse(JSON.stringify(f));
  const outer=moduleWidths(f),profiles=boxProfiles(c);storeBoxJoints(c,[...joints]);restoreBoxProfiles(c,profiles);c.columns.forEach((col,i)=>col.width=outer[i]-columnAllowance(c,i));
  return validate({...f,cabinet:c});
 }
 function constructionAvailable(f,c=config(f)){return supported(f)&&!f.kitchen&&!c.entry&&!c.sideboard&&c.hoodBayHeight===undefined&&!['entry-pegboard','tv-floor','kitchen-base'].includes(c.template)&&f.type!=='vanity'&&c.columns.every(col=>!col.pegboard&&!col.fridgeBay&&col.top!=='drawer'&&col.doorBottom===undefined);}
 function endPanels(c){return {left:c.endPanels?.left??0,right:c.endPanels?.right??0};}
 function panelWidth(c){const p=endPanels(c);return p.left+p.right;}
 function structureWidth(c){return boxTopology(c).structureWidth;}
 function assemblyLayout(f,c=config(f)){
  const topology=boxTopology(c),t=c.thickness,equal=(f.w-topology.structureWidth)/c.columns.length;
  let left=-f.w/2+endPanels(c).left+t;
  const compartments=topology.compartments.map(part=>{
   const width=c.columns[part.column].width??equal,clear={left,width,center:left+width/2},outerLeft=left-(part.startsBox?t:t/2),right=left+width+(part.endsBox?t:t/2),module={left:outerLeft,right,width:right-outerLeft,center:(outerLeft+right)/2,allowance:part.allowance};
   left+=width+(part.endsBox?2:1)*t;
   return {...part,clear,module};
  });
  const boxes=topology.boxes.map(part=>{const left=compartments[part.start].module.left,right=compartments[part.end-1].module.right;return {...part,column:part.start,count:part.end-part.start,left,right,width:right-left,center:(left+right)/2};});
  return {...topology,boxes,compartments};
 }
 function widths(f){return assemblyLayout(f).compartments.map(part=>part.clear.width);}
 function layout(f){if(componentCabinet(f))return builder().derived(f).flatMap(p=>layout(p.furniture).map(v=>({...v,left:v.left+p.x,center:v.center+p.x})));return assemblyLayout(f).compartments.map(part=>part.clear);}
 function moduleLayout(f){return assemblyLayout(f).compartments.map(part=>part.module);}
 // Explicit conversion preserves the outer envelope and column order; panels take width from end boxes.
 function setConstruction(f,mode,panels=mode==='independent'?endPanels(config(f)):{left:0,right:0}){
  const rule=products().cabinetConstruction,c=config(f);
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  if(!constructionAvailable(f,c)||!rule.modes.includes(mode))throw Error('此组合请使用专用柜体结构；普通柜箱支持共享隔板或独立柜箱');
  if(!panels||typeof panels!=='object'||Array.isArray(panels)||Object.keys(panels).some(k=>!['left','right'].includes(k))||!['left','right'].every(k=>Number.isFinite(panels[k])&&panels[k]>=rule.endPanel.min&&panels[k]<=rule.endPanel.max)||mode!=='independent'&&(panels.left||panels.right))throw Error('见光板仅用于独立柜箱，左右厚度须为0–50 mm');
  if(mode===(c.boxConstruction??rule.default)&&panels.left===endPanels(c).left&&panels.right===endPanels(c).right)return JSON.parse(JSON.stringify(f));
  const oldPanels=endPanels(c),outer=moduleWidths(f),n=c.columns.length,profiles=boxProfiles(c);
  c.boxConstruction=mode;if(mode==='shared')delete c.boxJoints;restoreBoxProfiles(c,profiles);if(panels.left||panels.right)c.endPanels={...panels};else delete c.endPanels;
  c.columns.forEach((col,i)=>{col.width=outer[i]-columnAllowance(c,i)+(i===0?oldPanels.left-panels.left:0)+(i===n-1?oldPanels.right-panels.right:0);});
  return validate({...f,cabinet:c});
 }
 function boxParts(f,assembly=assemblyLayout(f)){
  const source=config(f);
  return assembly.boxes.map(({column,count,left,width,center})=>{
   const c=JSON.parse(JSON.stringify(source));c.boxConstruction='shared';delete c.boxJoints;delete c.endPanels;delete c.sideClosures;c.columns=c.columns.slice(column,column+count);
   const profile=hasLocalPlinth(source)?boxPlinth(source,column):null;if(profile){c.plinth=profile.height;c.columns.forEach(col=>delete col.plinth);}
   return {column,count,left,width,center,...(profile?{plinthProfile:profile}:{}),furniture:{...f,w:width,cabinet:c}};
  });
 }
 function localStructureAvailable(f,c=config(f)){return constructionAvailable(f,c)&&!products().definition(f)?.bookcase&&!c.stackedBoxes&&!c.tiers;}
 const hasLocalPlinth=c=>c.columns.some(col=>col.plinth!==undefined);
 function boxPlinth(c,column){const range=boxRanges(c).find(r=>column>=r.start&&column<r.end),v=c.columns[range.start].plinth;return {enabled:v?.enabled??true,height:v?.height??c.plinth,inset:v?.inset??products().cabinetDetail.plinthInset};}
 function columnPlinth(c,column){return boxPlinth(c,column).height;}
 function columnPart(f,column){return boxParts(f).find(p=>column>=p.column&&column<p.column+p.count);}
 function restoreBoxProfiles(c,profiles){for(const col of c.columns)delete col.plinth;for(const range of boxRanges(c)){const selected=profiles.slice(range.start,range.end),values=selected.map(p=>JSON.stringify(p.effective));if(values.some(v=>v!==values[0]))throw Error('同一柜箱须使用相同踢脚；请先统一相邻柜箱踢脚再合箱');if(selected.some(p=>p.explicit))c.columns[range.start].plinth={...selected[0].effective};}}
 function boxProfiles(c){return c.columns.map((_,i)=>({effective:boxPlinth(c,i),explicit:c.columns[boxRanges(c).find(r=>i>=r.start&&i<r.end).start].plinth!==undefined}));}
 function setBoxPlinth(f,column,value){
  if(f.locked)throw Error('柜体已锁定，请先解锁');const c=config(f);if(!localStructureAvailable(f,c)||!Number.isInteger(column)||!c.columns[column])throw Error('请选择普通柜箱');
  const range=boxRanges(c).find(r=>column>=r.start&&column<r.end),old=boxPlinth(c,column),rule=products().cabinetDetail;
  if(value!==null&&(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['enabled','height','inset'].includes(k))||typeof value.enabled!=='boolean'||!Number.isFinite(value.height)||value.height<rule.plinthHeight.min||value.height>rule.plinthHeight.max||!Number.isFinite(value.inset)||value.inset<rule.inset.min||value.inset>rule.inset.max))throw Error('踢脚高度须为0–250mm，后退量0–300mm，独立设置开启状态');
  const height=value?.height??c.plinth,ratio=(bodyHeight(f)-height-2*c.thickness)/(bodyHeight(f)-old.height-2*c.thickness);
  for(let i=range.start;i<range.end;i++){if(Math.abs(ratio-1)>1e-12){c.columns[i].shelves=c.columns[i].shelves.map(v=>Math.round(v*ratio));c.columns[i].drawers=c.columns[i].drawers.map(v=>({...v,height:Math.round(v.height*ratio)}));}delete c.columns[i].plinth;}
  if(value)c.columns[range.start].plinth={...value};return validate({...f,cabinet:c});
 }
 function setBottomPanel(f,column,enabled){if(f.locked)throw Error('柜体已锁定，请先解锁');const c=config(f);if(!localStructureAvailable(f,c)||!Number.isInteger(column)||!c.columns[column]||typeof enabled!=='boolean')throw Error('请选择普通柜体隔间及有效底板状态');if(enabled)delete c.columns[column].bottomPanel;else c.columns[column].bottomPanel=false;return validate({...f,cabinet:c});}

 function shelfInsetAvailable(f,column,shelf,c=config(f)){const col=c.columns[column];return !c.tiers&&backThicknessAvailable(c)&&!!col&&Number.isInteger(shelf)&&shelf>=0&&shelf<col.shelves.length&&!(c.stackedBoxes&&shelf===col.shelves.length-1)&&!(col.doorBottom!==undefined&&Math.abs(col.shelves[shelf]+c.thickness-col.doorBottom)<.001);}
 function shelfInset(c,column,shelf){return {front:c.columns[column].shelfInsets?.[shelf]?.front??0,back:c.columns[column].shelfInsets?.[shelf]?.back??0};}
 function shelfDepthLayout(f,column,shelf,c=config(f),section='storage'){const v=depthLayout(f,column,c,section),inset=shelfInset(c,column,shelf);return {...v,shelfDepth:v.shelfDepth-inset.front-inset.back,shelfCenter:v.shelfCenter+(inset.back-inset.front)/2};}
 function shelfPart(f,column,shelf,c=config(f)){
  if(hasLocalPlinth(c)){const part=columnPart(f,column),v=shelfPart(part.furniture,column-part.column,shelf,part.furniture.cabinet);return {...v,x:v.x+part.center,column};}
  const col=c.columns[column],bay=layout(f)[column],bottom=c.plinth+c.thickness+col.shelves[shelf],section=c.entry?(bottom<c.plinth+c.entry.shoeHeight+c.entry.lowerHeight?'lower':'upper'):c.sideboard?(col.fridgeBay?'fridgeUpper':bottom<c.sideboard.baseHeight?'lower':bottom<c.sideboard.baseHeight+c.sideboard.counterThickness+c.sideboard.nicheHeight+c.sideboard.displayHeight?'display':'upper'):'storage',depth=shelfDepthLayout(f,column,shelf,c,section),bookcase=products().definition(f)?.bookcase;
  if(bookcase&&c.template===bookcase.template){depth.shelfDepth=f.d-c.thickness;depth.shelfCenter=c.thickness/2;}
  return {column,shelf,w:bay.width,h:c.thickness,d:depth.shelfDepth,x:bay.center,bottom,z:depth.shelfCenter,section};
 }
 function plinthPart(f,c=config(f),profile){const v=profile??{enabled:true,height:c.plinth,inset:products().cabinetDetail.plinthInset};return v.enabled&&v.height>0?{w:f.w,h:v.height,d:f.d-v.inset,x:0,bottom:0,z:-v.inset/2}:null;}
 function bottomParts(f,c=config(f)){
  const frame=carcassFrame(f,c),part={h:c.thickness,d:frame.bodyDepth,bottom:c.plinth,z:frame.bodyCenter};
  if(!c.columns.some(col=>col.bottomPanel===false))return [{...part,w:f.w,x:0,site:'cabinet-model:site-47'}];
  return assemblyLayout(f,c).compartments.flatMap((m,i)=>{
   if(c.columns[i].bottomPanel===false)return [];
   // A divider beside an open floor reaches the ground; the remaining bottom
   // meets its face rather than overlapping half its thickness.
   const left=m.startsBox?c.thickness:c.columns[i-1].bottomPanel===false?0:c.thickness/2,right=m.endsBox?c.thickness:c.columns[i+1].bottomPanel===false?0:c.thickness/2;
   return [{...part,w:m.clear.width+left+right,x:m.clear.center+(right-left)/2,column:i,site:'cabinet-bottom:column:'+i}];
  });
 }

 function replaceShelves(f,column,values){const c=config(f),col=c.columns[column],old=[...col.shelves],insets=col.shelfInsets;col.shelves=[...values];if(insets){col.shelfInsets=values.map(v=>insets[old.indexOf(v)]??null);if(col.shelfInsets.every(v=>v===null))delete col.shelfInsets;}return validate({...f,cabinet:c});}
 function setShelfInset(f,column,shelf,value){if(f.locked)throw Error('柜体已锁定，请先解锁');const c=config(f),rule=products().cabinetDetail.inset;if(!shelfInsetAvailable(f,column,shelf,c)||!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['front','back'].includes(k))||!['front','back'].every(k=>Number.isFinite(value[k])&&value[k]>=rule.min&&value[k]<=rule.max))throw Error('活动层板前后退让须为0–300mm；结构板不使用活动板退让');const col=c.columns[column];col.shelfInsets=Array.from({length:col.shelves.length},(_,i)=>i===shelf?(value.front||value.back?{...value}:null):col.shelfInsets?.[i]??null);if(col.shelfInsets.every(v=>v===null))delete col.shelfInsets;return validate({...f,cabinet:c});}
 function moduleWidths(f){return moduleLayout(f).map(m=>m.width);}
 function moduleWidthLimits(f,column,{grow=true}={}){const c=config(f),modules=moduleLayout(f),m=modules[column],other=column===modules.length-1?column-1:column+1;if(!Number.isInteger(column)||!m)throw Error('柜体模块不存在');return {min:Math.max(minColumnWidth(c,column)+m.allowance,grow?150-f.w+m.width:0),max:grow?6000-f.w+m.width:other<0?m.width:m.width+widths(f)[other]-minColumnWidth(c,other)};}
 function adjustModuleWidth(f,column,width,{grow=true,clamp=false}={}){
  const options={grow,clamp};
  const limits=moduleWidthLimits(f,column,options),m=moduleLayout(f)[column];
  if(!Number.isFinite(width))throw Error('请输入有效的模块外宽');
  if(options.clamp)width=Math.max(limits.min,Math.min(limits.max,width));
  if(width<limits.min||width>limits.max)throw Error(`模块外宽须为 ${Number(limits.min.toFixed(2))}–${Number(limits.max.toFixed(2))} mm，须保留有效内部空间`);
  return adjustColumnWidth(f,column,width-m.allowance,options);
 }
 function scaleWidths(f,next){
  if(next.cabinet.hoodBayHeight!==undefined){const c=next.cabinet,center=widths(f)[1],side=(next.w-4*c.thickness-center)/2;c.columns.forEach((col,i)=>col.width=i===1?center:side);return next;}
  const c=next.cabinet,fridge=!!c.sideboard&&c.columns.some(col=>col.fridgeBay);if(!fridge&&!c.columns.some(col=>col.width!==undefined))return next;
  const old=widths(f),space=next.w-structureWidth(c),total=old.reduce((a,b)=>a+b,0);
  if(fridge){const fixed=c.columns.reduce((n,col,i)=>n+(col.fridgeBay?old[i]:0),0),available=space-fixed,flexible=total-fixed,count=c.columns.filter(col=>!col.fridgeBay).length;if(available<count*100)throw Error('总宽不足：冰箱位净宽保持固定，餐边柜每个分区至少 100 mm');c.columns.forEach((col,i)=>col.width=col.fridgeBay?old[i]:old[i]*available/flexible);}else c.columns.forEach((col,i)=>col.width=old[i]*space/total);return next;
 }
 function setColumnWidth(f,column,width){
  if(!Number.isFinite(width)||width<100)throw Error('分区净宽须至少 100 mm');
  const c=config(f),values=widths(f);if(!c.columns[column])throw Error('柜体分区不存在');values[column]=width;
  c.columns.forEach((col,i)=>col.width=values[i]);return validate({...f,w:values.reduce((a,b)=>a+b,0)+structureWidth(c),cabinet:c});
 }
 // Divider dragging redistributes at fixed total; module number edits grow total.
 // The old setColumnWidth helper remains the explicit grow-total operation.
 function adjustColumnWidth(f,column,width,{grow=false,clamp=false}={}){
  if(grow)return setColumnWidth(f,column,width);
  const c=config(f),values=widths(f),other=column===values.length-1?column-1:column+1;
  if(!Number.isInteger(column)||!c.columns[column]||!Number.isFinite(width))throw Error('请选择有效分区并填写净宽');
  if(other<0){if(Math.abs(width-values[column])<1e-6)return validate({...f,cabinet:c});throw Error('单分区没有相邻隔间可补差，请选择随分区调整总宽');}
  if(c.hoodBayHeight!==undefined)throw Error('烟机嵌合柜请使用嵌合区宽度调整，保持居中与两侧对称');
  const min=minColumnWidth(c,other),max=values[column]+values[other]-min;
  if(clamp)width=Math.max(minColumnWidth(c,column),Math.min(max,width));
  if(width<minColumnWidth(c,column)||width>max)throw Error(`分区净宽须为 ${minColumnWidth(c,column)}–${Number(max.toFixed(2))} mm，相邻分区须保留有效柜箱宽度`);
  values[other]=width===max?min:values[other]-(width-values[column]);values[column]=width;
  c.columns.forEach((col,i)=>col.width=values[i]);
  return validate({...f,cabinet:c});
 }
 // Module operations preserve the actual column objects and return an index map.
 // Outer widths include shared half dividers; stored widths remain clear spans.
 function editModules(f,operation,index,{at=index+1,width=600,grow=true}={}){
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  const c=config(f),n=c.columns.length;
  if(c.hoodBayHeight!==undefined||c.template==='entry-pegboard')throw Error('此组合有固定结构，请在整柜高级选项中调整组合结构');
  if(!Number.isInteger(index)||!c.columns[index])throw Error('请选择模块');
  const assembly=assemblyLayout(f,c),entries=c.columns.map((col,i)=>({col,old:i,group:assembly.compartments[i].box,profile:boxProfiles(c)[i],width:assembly.compartments[i].module.width}));let selected=index;
  if(operation==='delete'){
   if(n===1)throw Error('至少保留一个模块');if(entries[index].col.fridgeBay)throw Error('冰箱位请通过柜体模板调整，避免丢失设备空位');
   entries.splice(index,1);selected=Math.min(index,entries.length-1);
  }else if(operation==='move'){
   if(!Number.isInteger(at)||at<0||at>=n)throw Error('目标模块位置无效');const item=entries.splice(index,1)[0];entries.splice(at,0,item);selected=at;
  }else if(['add','copy'].includes(operation)){
   if(n>=12)throw Error('最多 12 个模块');if(!Number.isInteger(at)||at<0||at>n)throw Error('插入位置无效');
   if(operation==='copy'&&entries[index].col.fridgeBay)throw Error('冰箱位不能复制，请添加储物模块');
   if(!Number.isFinite(width)||width<150||width>6000)throw Error('新模块外宽须为 150–6000 mm');
   const col=operation==='copy'?JSON.parse(JSON.stringify(entries[index].col)):{door:'none',doorOpen:false,handle:'none',shelves:[],drawers:[]};
   if(operation==='add'&&c.stackedBoxes)col.shelves=[entries[Math.min(index,n-1)].col.shelves.at(-1)];
   entries.splice(at,0,{col,old:null,profile:operation==='copy'?entries[index].profile:{effective:{enabled:true,height:c.plinth,inset:products().cabinetDetail.plinthInset},explicit:false},width:operation==='copy'?entries[index].width:width});selected=at;
  }else throw Error('模块操作无效');
  if(entries.some((e,i)=>e.col.fridgeBay&&i!==0&&i!==entries.length-1))throw Error('冰箱位须位于柜体一端');
  if(c.sideboard&&!entries.some(e=>!e.col.fridgeBay))throw Error('设备位旁至少保留一个储物模块');
  c.columns=entries.map(e=>e.col);if(independent(c))storeBoxJoints(c,entries.slice(1).map((e,i)=>e.old!==null&&entries[i].old!==null&&e.group===entries[i].group?'shared':'separate'));
  restoreBoxProfiles(c,entries.map(e=>e.profile));
  const allowance=i=>columnAllowance(c,i);
  const total=grow||operation==='move'?entries.reduce((s,e)=>s+e.width,0)+panelWidth(c):f.w;
  if(total<150||total>6000)throw Error('操作后整柜宽度须为 150–6000 mm');
  if(!grow&&operation!=='move'){
   const flexible=entries.filter(e=>!e.col.fridgeBay),fixed=entries.filter(e=>e.col.fridgeBay).reduce((s,e)=>s+e.width,0);
   let remaining=total-panelWidth(c)-fixed,free=[...flexible];
   const minimum=e=>minColumnWidth(c,entries.indexOf(e))+allowance(entries.indexOf(e));
   while(free.length){const weight=free.reduce((s,e)=>s+e.width,0),small=free.filter(e=>remaining*e.width/weight<minimum(e));
    if(!small.length){for(const e of free)e.width=remaining*e.width/weight;break;}
    for(const e of small){e.width=minimum(e);remaining-=e.width;}free=free.filter(e=>!small.includes(e));
    if(remaining<-.001)throw Error('总宽不足，每个模块须保留至少 100 mm 净宽');
   }
  }
  c.columns=entries.map((e,i)=>({...e.col,width:e.width-allowance(i)}));
  return {furniture:validate({...f,w:total,cabinet:c}),selected,remap:new Map(entries.flatMap((e,i)=>e.old===null?[]:[[e.old,i]]))};
 }
 function structuralBoards(f){
  const c=config(f),s=c.sideboard;
  if(c.entry){
   const e=c.entry,t=c.thickness,p=c.plinth,S=e.shoeHeight,L=e.lowerHeight,N=e.nicheHeight,h=bodyHeight(f),lowerShelves=c.columns.flatMap(col=>col.shelves.filter(y=>y<S+L)),upperShelves=c.columns.flatMap(col=>col.shelves.filter(y=>y>=S+L+N)),drawers=Math.max(0,...c.columns.map(col=>col.drawers.reduce((n,d)=>n+d.height,0))),minLower=Math.max(300,drawers+120),base=p+S-t,counter=p+S+L-t,ceiling=p+S+L+N;
   return [{section:'entryLowerBase',column:0,label:'下柜底层板（联动开放区）',position:base,thickness:t,key:'shoeHeight',value:S,min:Math.max(180,entryLowerDoorDrop(c)+t-p-frontInset(f,c)),max:Math.min(S+L-minLower,...lowerShelves.map(y=>y+t-40)),lower:base-(entryShoeShelf(c)?p+S/2:p?p+t:0),upper:Math.min(counter,...lowerShelves.map(y=>p+t+y))-(base+t),lowerScale:entryShoeShelf(c)?.5:1},
    {section:'entryCounter',column:0,label:'置物台板（联动下柜高度）',position:counter,thickness:t,key:'lowerHeight',value:L,min:Math.max(minLower,...lowerShelves.map(y=>y+40+drawers+2*t-S)),max:L+N-100,lower:counter-Math.max(p+S,...lowerShelves.map(y=>p+2*t+y)),upper:N},
    {section:'entryUpperBase',column:0,label:'上柜底层板（联动置物区）',position:ceiling,thickness:t,key:'nicheHeight',value:N,min:100,max:Math.min(h-200-p-S-L,...upperShelves.map(y=>y-40-S-L)),lower:N,upper:Math.min(h-t,...upperShelves.map(y=>p+t+y))-(ceiling+t)}];
  }
  if(!s)return [];
  const storage=c.columns.findIndex(col=>!col.fridgeBay),fridge=c.columns.findIndex(col=>col.fridgeBay),t=c.thickness,h=bodyHeight(f),display=s.baseHeight+s.counterThickness+s.nicheHeight,upper=display+s.displayHeight;
  const rows=[{section:'counter',column:storage,label:'操作台面',position:s.baseHeight,thickness:s.counterThickness,key:'baseHeight',min:c.plinth+160,max:h-160-s.counterThickness-s.nicheHeight-s.displayHeight,lower:s.baseHeight,upper:s.nicheHeight},
   {section:'displayBottom',column:storage,label:'展示区下层板',position:display,thickness:t,key:'nicheHeight',min:200,max:s.nicheHeight+s.displayHeight-120,lower:s.nicheHeight,upper:s.displayHeight-t},
   {section:'displayTop',column:storage,label:'展示区上层板',position:upper,thickness:t,key:'displayHeight',min:120,max:h-160-display,lower:s.displayHeight-t,upper:h-upper-2*t}];
  if(fridge>=0)rows.push({section:'fridgeCeiling',column:fridge,label:'设备位上方层板',position:s.fridgeHeight,thickness:t,key:'fridgeHeight',min:200,max:h-160,lower:s.fridgeHeight,upper:h-s.fridgeHeight-2*t});
  return rows.filter(row=>row.column>=0).map(row=>({...row,value:s[row.key]}));
 }
 function editStructuralBoard(f,section,side,value){
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  const row=structuralBoards(f).find(b=>b.section===section);if(!row||!['upper','lower','position'].includes(side)||!Number.isFinite(value))throw Error('请输入有效的板件位置');
  // The worktop moves the storage band; display bands use their own height.
  if(section==='counter'&&side==='upper')throw Error('台面上方净高请调整展示区下层板');
  const delta=side==='position'?value-row.position:side==='lower'?(value-row.lower)/(row.lowerScale??1):(row.upper-value)/(row.upperScale??1),nextValue=row.value+delta;
  if(nextValue<row.min||nextValue>row.max)throw Error(`此板件的结构参数须为 ${row.min}–${row.max} mm`);
  const next={...f,cabinet:config(f)};
  if(next.cabinet.entry){const e=next.cabinet.entry;e[row.key]=nextValue;if(section==='entryLowerBase')e.lowerHeight-=delta;if(section==='entryCounter')e.nicheHeight-=delta;return validate(next);}
  next.cabinet.sideboard[row.key]=nextValue;
  if(section==='displayBottom')next.cabinet.sideboard.displayHeight-=delta;
  return validate(next);
 }
 function repartition(f,count){
  if(!Number.isInteger(count)||count<1||count>12)throw Error('分区数须为 1–12 的整数');
  const c=config(f),previous=c.columns,profiles=boxProfiles(c),fridge=previous.findIndex(col=>col.fridgeBay);
  if(boxTopology(c).boxes.some(box=>box.end-box.start>1)&&independent(c)&&count!==previous.length)throw Error('此柜已分箱，请通过模块管理增删隔间，以保留柜箱分组；均分可保持现有隔间数');
  if(c.hoodBayHeight!==undefined)throw Error('烟机嵌合柜须保留居中的三分区，请使用嵌合尺寸调整');
  if(fridge>=0&&count<2)throw Error('冰箱位旁至少保留一个储物分区');
  const fixed=fridge<0?null:{...previous[fridge],width:widths(f)[fridge]},sources=previous.filter(col=>!col.fridgeBay),n=count-(fixed?1:0);
  c.columns=Array.from({length:n},(_,i)=>{const col=JSON.parse(JSON.stringify(sources[Math.min(i,sources.length-1)]));delete col.width;if(i>=sources.length){col.doorOpen=false;col.doorLeaves?.forEach(state=>state.open=false);col.topOpen=false;if(col.displayOpen!==undefined)col.displayOpen=false;if(col.doorSections)for(const state of Object.values(col.doorSections))state.open=false;col.drawers.forEach(drawer=>{drawer.open=false;drawer.lanes?.forEach(state=>state.open=false);});}return col;});
  if(fixed)c.columns=fridge===0?[fixed,...c.columns]:[...c.columns,fixed];
  restoreBoxProfiles(c,c.columns.map((_,i)=>profiles[Math.min(i,profiles.length-1)]));
  const allowances=c.columns.map((_,i)=>columnAllowance(c,i)),fixedIndex=c.columns.findIndex(col=>col.fridgeBay);
  const outer=(f.w-panelWidth(c)-(fixedIndex<0?0:c.columns[fixedIndex].width+allowances[fixedIndex]))/n;
  c.columns.forEach((col,i)=>{if(!col.fridgeBay)col.width=outer-allowances[i];});

  return validate({...f,cabinet:c});
 }
 // Fit fronts to existing bays; never add/remove dividers, shelves or drawers.
 function fitDoors(f,column){
  const c=config(f);if(!Number.isInteger(column)||!c.columns[column])throw Error('柜体分区不存在');
  if(c.hoodBayHeight!==undefined)throw Error('烟机嵌合柜使用整柜联动门，请在门板设置中调整');
  const col=c.columns[column],lanes=drawerCount(col);if(col.top==='drawer')throw Error('上盖抽屉不能同时配柜门，请先改用固定顶板');
  const count=Math.min(2,autoDoorCount(widths(f)[column]+c.thickness));
  col.door=count===2?'double':doorSingleHinge(col,col.door);delete col.doorLayout;delete col.doorRatios;delete col.doorLimits;
  if(drawerCount(col)!==lanes)col.drawerColumns=lanes;

  return validate({...f,cabinet:c});
 }
 function entryShoeShelf(c){return c.entry?.shoeShelf??products().cabinetEntry.shoeShelfDefault;}
 function entryLowerDoorDrop(c){return c.entry?.lowerDoorDrop??products().cabinetEntry.lowerDoorDropDefault;}
 function entryLowerDoorDropLimit(f,c=config(f)){return c.plinth+c.entry.shoeHeight-c.thickness+frontInset(f,c);}
 function entryLowerDoorBounds(f,column,c=config(f)){const e=c.entry,col=c.columns[column],total=col.drawers.reduce((n,d)=>n+d.height,0),inset=frontInset(f,c);return {bottom:entryLowerDoorDropLimit(f,c)-entryLowerDoorDrop(c),top:c.plinth+e.shoeHeight+e.lowerHeight-(col.drawers.length?total:c.thickness)-inset};}
 function entryBands(f,column){const c=f.cabinet||config(f),e=c.entry,total=c.columns[column].drawers.reduce((n,v)=>n+v.height,0);return [{bottom:e.shoeHeight-c.thickness,top:e.shoeHeight+e.lowerHeight-total-c.thickness},{bottom:e.shoeHeight+e.lowerHeight+e.nicheHeight,top:bodyHeight(f)-c.plinth-2*c.thickness}];}
 function setSideboardDrawerHeight(f,value){const c=config(f);if(!c.sideboard||!Number.isFinite(value)||value<60)throw Error('餐边柜浅抽屉高度须至少 60 mm');c.columns.forEach(col=>{if(!col.fridgeBay)col.drawers=[{...col.drawers[0],height:value,open:col.drawers[0]?.open??false}];});return validate({...f,cabinet:c});}
 function configureHoodBay(f,width=500,clearHeight=175,{grow=false}={}){
  if(f.type!=='kitchenwall'||f.obj||f.locked)throw Error('请选择未锁定的厨房吊柜');
  const c=config(f);if(grow&&c.hoodBayHeight!==undefined)f={...f,w:f.w+width-widths(f)[1]};
  const side=(f.w-4*c.thickness-width)/2,old=c.hoodBayHeight!==undefined?c.columns:null;
  c.plinth=0;c.hoodBayHeight=clearHeight;
  c.columns=[0,1,2].map(i=>old?{...old[i],width:i===1?width:side}:{width:i===1?width:side,door:i===1?'none':i===0?'left':'right',doorOpen:false,handle:'none',shelves:i===1?[]:[Math.round((bodyHeight(f)-2*c.thickness)/2)],drawers:[]});
  return validate({...f,cabinet:c});
 }
 function hoodBayCeiling(f,c=config(f)){return c.hoodBayCeiling??products().definition('kitchenwall').hoodBay.ceilingDefault;}
 function setHoodSideGap(f,hood,gap,options){
  const part=products().hoodInstallation(hood),bay=hoodBay(f),rule=products().definition('kitchenwall').hoodBay;
  if(!part||!bay)throw Error('请选择烟机嵌合柜和对应烟机');
  if(!Number.isFinite(gap)||gap<rule.minSideGap)throw Error('每侧预留间隙须为非负毫米数');
  return configureHoodBay(f,part.coverWidth+2*gap,bay.height,options);
 }
 function hoodBay(f){if(f.kitchen){const part=(root.FurnishKitchen||(typeof require==='function'?require('./kitchen-core.js'):null)).hoodHosts(f)[0];return part?hoodBay(part):null;}if(f.type!=='kitchenwall'||f.obj||f.cabinet?.hoodBayHeight===undefined)return null;const c=config(f),bay=layout(f)[1];return {...bay,height:c.hoodBayHeight,depth:f.d-c.thickness};}
 function hoodBayFit(host,hood){
  if(host.kitchen){const parts=(root.FurnishKitchen||(typeof require==='function'?require('./kitchen-core.js'):null)).hoodHosts(host),results=parts.map(part=>hoodBayFit(part,hood));return results.find(v=>v?.fits)||results[0]||null;}
  const bay=hoodBay(host),P=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null),part=P.hoodInstallation(hood);if(!bay||!part)return null;
  const a=(host.rot||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a),b=(hood.rot||0)*Math.PI/180,fc=Math.cos(b),fs=Math.sin(b),sign=host.flip?-1:1;
  const local=(x,y)=>{const dx=x-host.cx,dy=y-host.cy;return [sign*(dx*co+dy*si),-dx*si+dy*co];};
  const cover=local(hood.cx-part.coverOffset*fs,hood.cy+part.coverOffset*fc),corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy])=>{const x=sx*part.coverWidth/2,y=sy*part.coverDepth/2;return [cover[0]+sign*((x*fc-y*fs)*co+(x*fs+y*fc)*si),cover[1]-(x*fc-y*fs)*si+(x*fs+y*fc)*co];});
  const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]),base=P.value(host,'mountHeight'),bottom=P.value(hood,'mountHeight'),reasons=[];
  if(![...xs,...ys,base,bottom,part.bodyHeight,part.coverHeight].every(Number.isFinite))return {fits:false,reasons:['烟机或吊柜位置／高度未知']};
  if(Math.abs(((hood.rot||0)-(host.rot||0)+540)%360-180)>1e-6)reasons.push('烟机与吊柜朝向须一致');
  if(Math.min(...xs)<bay.left-1e-6||Math.max(...xs)>bay.left+bay.width+1e-6)reasons.push('烟机装饰罩超出中部净宽');
  if(Math.min(...ys)<-host.d/2-1e-6||Math.max(...ys)>host.d/2-host.cabinet.thickness+1e-6)reasons.push('烟机装饰罩超出中部净深');
  const mm=v=>Number(v.toFixed(3))||'<0.001',bodyDelta=bottom+part.bodyHeight-base;
  if(bodyDelta>1e-6)reasons.push(`烟机主机进入吊柜底板／侧储物区（上沿高出柜底 ${mm(bodyDelta)} mm）`);
  if(bodyDelta<-1e-6)reasons.push(`烟机主机上沿尚未与吊柜底部齐平（低于柜底 ${mm(-bodyDelta)} mm）`);
  // Match the production boards: removing the ceiling leaves the back panel
  // starting one board thickness higher, plus the actual top and centre shelves.
  const c=config(host),coverTop=bottom+P.height(hood)+(part.duct?.length??0)-base,limits=[{height:height(host)-c.thickness,label:'吊柜顶板'}];
  if(hoodBayCeiling(host,c))limits.push({height:bay.height,label:'空腔上方横板'});
  else if(backThickness(c)>0&&Math.min(...ys)<-host.d/2+backThickness(c)-1e-6)limits.push({height:bay.height+c.thickness,label:'中部背板'});
  if(Math.min(...ys)<host.d/2-1.5*c.thickness-1e-6&&Math.max(...ys)>-host.d/2+c.thickness/2+1e-6)for(const shelf of c.columns[1].shelves)limits.push({height:c.plinth+c.thickness+shelf,label:'中部层板'});
  const limit=limits.sort((a,b)=>a.height-b.height)[0];
  if(coverTop>limit.height+1e-6)reasons.push(`烟机${part.duct?'出风管':'装饰罩'}超出嵌合净高（进入${limit.label}，高出 ${mm(coverTop-limit.height)} mm）`);
  return {fits:!reasons.length,reasons,width:bay.width,height:bay.height,depth:bay.depth,clearances:{left:Math.min(...xs)-bay.left,right:bay.left+bay.width-Math.max(...xs)}};
 }
 function centerHoodInBay(host,hood,flush=false){
  if(host.kitchen){const targets=(root.FurnishKitchen||(typeof require==='function'?require('./kitchen-core.js'):null)).hoodHosts(host),target=targets.find(v=>hoodBayFit(v,hood)?.fits)||targets[0];if(!target)throw Error('吊柜没有烟机嵌合区');return centerHoodInBay(target,hood,flush);}const bay=hoodBay(host),P=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null),part=P.hoodInstallation(hood);if(!bay||!part)throw Error('请选择带嵌合区的厨房吊柜和烟机');if(hood.locked)throw Error('烟机已锁定，请先解锁');
  const a=(host.rot||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a),x=bay.center*(host.flip?-1:1),current=(hood.cx-host.cx)*co+(hood.cy-host.cy)*si,delta=x-current;
  const next={...hood,cx:hood.cx+delta*co,cy:hood.cy+delta*si};
  if(flush){const y=-host.d/2+hood.d/2;next.cx=host.cx+x*co-y*si;next.cy=host.cy+x*si+y*co;next.rot=host.rot||0;next.flip=!!host.flip;next.mountHeight=P.value(host,'mountHeight')-part.bodyHeight;if(next.mountHeight<0)throw Error('吊柜高度不足，烟机底部将低于地面');const fit=hoodBayFit(host,next);if(!fit.fits)throw Error(fit.reasons.join('；'));}
  if(![next.cx,next.cy].every(Number.isFinite))throw Error('烟机或吊柜位置无效');return next;
 }
 // The empty fridge bay is a real cavity, not the cabinet's solid footprint.
 // Containment is measured in cabinet-local coordinates after rotation/mirroring.
 function fridgeBay(cabinet){if(!supported(cabinet))return null;if(componentCabinet(cabinet)){const B=builder();for(const row of B.layout(cabinet)){const p=row.box.components.find(p=>p.kind==='deviceBay');if(p){const bay=B.bays(row.box).find(b=>b.id===p.bay);return {index:B.derived(cabinet).find(r=>r.box.id===row.box.id).column+B.bays(row.box).findIndex(v=>v.id===bay.id),bay:{left:row.x+bay.left,width:bay.width,center:row.x+bay.center},depth:p.depth,height:p.height,rear:row.z+p.rear,front:row.z+p.rear+p.depth};}}return null;}const c=config(cabinet),index=c.columns.findIndex(col=>col.fridgeBay);if(!c.sideboard||index<0)return null;const pos=sideboardPosition(cabinet,'fridge',c);return {index,bay:layout(cabinet)[index],depth:c.sideboard.fridgeDepth??cabinet.d,height:c.sideboard.fridgeHeight,rear:pos.rear,front:pos.front};}
 function fridgeBayFit(cabinet,fridge){
  const slot=fridgeBay(cabinet);if(!slot||!['fridge','fridge_french_drawer'].includes(fridge?.type)||fridge.obj)return null;
  const {index,bay,depth,height}=slot,H=(root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null)).height(fridge),values=[cabinet.cx,cabinet.cy,cabinet.w,cabinet.d,fridge.cx,fridge.cy,fridge.w,fridge.d,H,height,depth,bay.left,bay.width];
  if(!values.every(Number.isFinite)||fridge.w<=0||fridge.d<=0||H<=0)return {fits:false,reasons:['冰箱或预留位尺寸／位置无效']};
  const a=(cabinet.rot||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a),b=(fridge.rot||0)*Math.PI/180,fc=Math.cos(b),fs=Math.sin(b),sign=cabinet.flip?-1:1;
  const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy])=>{const dx=fridge.cx+sx*fridge.w/2*fc-sy*fridge.d/2*fs-cabinet.cx,dy=fridge.cy+sx*fridge.w/2*fs+sy*fridge.d/2*fc-cabinet.cy;return [sign*(dx*co+dy*si),-dx*si+dy*co];});
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),clearances={left:Math.min(...xs)-bay.left,right:bay.left+bay.width-Math.max(...xs),rear:Math.min(...ys)-slot.rear,front:slot.front-Math.max(...ys),top:height-H},reasons=[],fmt=v=>Math.round(v*100)/100;
  if(clearances.left< -1e-6)reasons.push(`冰箱超出预留位左侧 ${fmt(-clearances.left)} mm`);
  if(clearances.right< -1e-6)reasons.push(`冰箱超出预留位右侧 ${fmt(-clearances.right)} mm`);
  if(clearances.rear< -1e-6)reasons.push(`冰箱超出预留位后沿 ${fmt(-clearances.rear)} mm`);
  if(clearances.front< -1e-6)reasons.push(`冰箱超出预留位前沿 ${fmt(-clearances.front)} mm`);
  if(clearances.top< -1e-6)reasons.push(`冰箱高度 ${fmt(H)} mm 大于预留位净高 ${fmt(height)} mm，超出 ${fmt(-clearances.top)} mm`);
  return {fits:reasons.length===0,clearances,reasons,column:index,width:bay.width,depth,height:height};
 }
 function fridgeFitsBay(cabinet,fridge){return fridgeBayFit(cabinet,fridge)?.fits===true;}
 function centerFridgeInBay(cabinet,fridge){
  const slot=fridgeBay(cabinet);if(!slot||!['fridge','fridge_french_drawer'].includes(fridge?.type))throw Error('请选择带冰箱预留位的餐边柜和冰箱');
  if(fridge.locked)throw Error('冰箱已锁定，请先解锁');
  const {bay}=slot;
  const a=(cabinet.rot||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a),center=bay.center*(cabinet.flip?-1:1),current=(fridge.cx-cabinet.cx)*co+(fridge.cy-cabinet.cy)*si,delta=center-current;
  if(Math.abs(delta)<1e-6)return {...fridge};
  const next={...fridge,cx:fridge.cx+delta*co,cy:fridge.cy+delta*si};if(![next.cx,next.cy].every(Number.isFinite))throw Error('冰箱或柜体位置无效');return next;
 }
 function setSideboardFridgeDepth(f,value){const c=config(f);if(!c.sideboard||!c.columns.some(col=>col.fridgeBay)||!Number.isFinite(value)||value<150||value>1200)throw Error('冰箱位深度须为 150–1200 mm');c.sideboard.fridgeDepth=value;return validate({...f,d:c.sideboard.placements?assembly().sideboardLayout({...f,cabinet:c},c).d:Math.max(value,c.sideboard.lowerDepth,c.sideboard.upperDepth),cabinet:c});}
 function sideboardDisplayGroups(f){const c=config(f),bays=layout(f),indexes=c.columns.map((col,i)=>col.fridgeBay?-1:i).filter(i=>i>=0),groups=[];
  for(let k=0;k<indexes.length;){const i=indexes[k],pair=c.columns[i].door!=='double'&&k+1<indexes.length&&c.columns[indexes[k+1]].door!=='double',columns=indexes.slice(k,k+(pair?2:1)),first=bays[columns[0]],last=bays[columns.at(-1)];groups.push({column:columns[0],columns,left:first.left,width:last.left+last.width-first.left});k+=columns.length;}return groups;
 }
 function sideboardBands(f,column){const c=f.cabinet||config(f),s=c.sideboard,offset=c.plinth+c.thickness,upper=s.baseHeight+s.counterThickness+s.nicheHeight+s.displayHeight;
  return c.columns[column].fridgeBay?[{bottom:s.fridgeHeight+c.thickness-offset,top:bodyHeight(f)-c.thickness-offset}]:[{bottom:0,top:s.baseHeight-c.columns[column].drawers.reduce((n,d)=>n+d.height,0)-c.thickness-offset},{bottom:upper+c.thickness-offset,top:bodyHeight(f)-c.thickness-offset}];
 }
 function shelfThickness(c,column,shelf){return c.thickness*(c.stackedBoxes&&shelf===c.columns[column].shelves.length-1?2:1);}
 function shelfLimits(f,column,shelf){
  if(hasLocalPlinth(config(f))){const p=columnPart(f,column);return shelfLimits(p.furniture,column-p.column,shelf);}
  const c=config(f),col=c.columns[column];if(!col||!Number.isInteger(shelf)||shelf<0||shelf>=col.shelves.length)throw Error('层板不存在');
  const bottom=c.hoodBayHeight!==undefined&&column===1?c.hoodBayHeight:col.drawers.reduce((n,d)=>n+d.height,0);
  if(c.entry||c.sideboard){const band=(c.entry?entryBands:sideboardBands)(f,column).find(b=>col.shelves[shelf]>=b.bottom&&col.shelves[shelf]<=b.top);if(!band)throw Error('层板必须位于上下储物柜内');return {min:Math.ceil(Math.max(band.bottom+40,shelf?col.shelves[shelf-1]+c.thickness+40:band.bottom+40)),max:Math.floor(Math.min(band.top-c.thickness-40,shelf+1<col.shelves.length?col.shelves[shelf+1]-c.thickness-40:band.top-c.thickness-40))};}
  return {min:Math.ceil(shelf?col.shelves[shelf-1]+c.thickness+40:bottom+40),max:Math.floor((shelf+1<col.shelves.length?col.shelves[shelf+1]:bodyHeight(f)-c.plinth-2*c.thickness)-shelfThickness(c,column,shelf)-40)};
 }
 function moveShelf(f,column,shelf,value){
  if(!Number.isFinite(value))throw Error('层板高度无效');const limits=shelfLimits(f,column,shelf),c=config(f);
  const col=c.columns[column],attached=col.doorBottom!==undefined&&Math.abs(col.shelves[shelf]+c.thickness-col.doorBottom)<.01;
  col.shelves[shelf]=Math.max(limits.min,Math.min(limits.max,Math.round(value)));if(c.stackedBoxes&&shelf===col.shelves.length-1){const range=boxRanges(c).find(b=>column>=b.start&&column<b.end);for(let i=range.start;i<range.end;i++)c.columns[i].shelves[c.columns[i].shelves.length-1]=col.shelves[shelf];}if(attached)col.doorBottom=col.shelves[shelf]+c.thickness;return validate({...f,cabinet:c});
 }
 // Clearances use the actual adjacent faces from spaces(), including storage bands.
 // They are derived values; only the existing shelf elevation is persisted.
 function shelfClearances(f,column,shelf){
  const c=config(f),limits=shelfLimits(f,column,shelf),position=c.columns[column].shelves[shelf],gaps=spaces(f,column);
  const col=c.columns[column];if(col.doorBottom!==undefined&&Math.abs(position+c.thickness-col.doorBottom)<.01){limits.max=Math.min(limits.max,bodyHeight(f)-c.plinth-3*c.thickness-100);if(col.pegboard)limits.min=Math.max(limits.min,col.drawers.reduce((n,d)=>n+d.height,0)+100);}
  const thickness=shelfThickness(c,column,shelf),lower=gaps.find(g=>Math.abs(g.top-position)<1e-6),upper=gaps.find(g=>Math.abs(g.bottom-position-thickness)<1e-6);
  if(!lower||!upper)throw Error('层板相邻净空不可用');
  return {position,thickness,lower:{...lower,min:limits.min-lower.bottom,max:limits.max-lower.bottom},upper:{...upper,min:upper.top-thickness-limits.max,max:upper.top-thickness-limits.min}};
 }
 function editShelfClearance(f,column,shelf,side,value){
  if(!['upper','lower'].includes(side))throw Error('层板净高方向无效');
  const gap=shelfClearances(f,column,shelf)[side];
  if(!Number.isFinite(value)||value<gap.min-1e-6||value>gap.max+1e-6)throw Error(`${side==='upper'?'上方':'下方'}净高须为 ${Number(gap.min.toFixed(2))}–${Number(gap.max.toFixed(2))} mm`);
  const c=config(f),col=c.columns[column],attached=col.doorBottom!==undefined&&Math.abs(col.shelves[shelf]+c.thickness-col.doorBottom)<.01;
  col.shelves[shelf]=side==='upper'?gap.top-shelfThickness(c,column,shelf)-value:gap.bottom+value;
  if(c.stackedBoxes&&shelf===col.shelves.length-1){const range=boxRanges(c).find(b=>column>=b.start&&column<b.end);for(let i=range.start;i<range.end;i++)c.columns[i].shelves[c.columns[i].shelves.length-1]=col.shelves[shelf];}if(attached)col.doorBottom=col.shelves[shelf]+c.thickness;
  return validate({...f,cabinet:c});
 }
 function moveDivider(f,index,delta){
  const values=widths(f);if(!Number.isInteger(index)||index<0||index>=values.length-1||!Number.isFinite(delta))throw Error('分隔板无效');
  if(Math.abs(delta)<1e-8)return JSON.parse(JSON.stringify(f));
  return adjustModuleWidth(f,index,moduleWidths(f)[index]+delta,{clamp:true});
 }
 // Shared rear-panel component. Sections choose their envelope, not a new thickness rule.
 function backThicknessAvailable(c){return Array.isArray(c?.columns)&&c.template!==products().definition('bookshelf_yeswood_y52y09')?.bookcase?.template;}
 const assembly=()=>root.FurnishCabinetAssembly||require('./cabinet-assembly-core.js');
 function sideboardPosition(f,section,c){if(c.sideboard.placements)return assembly().sideboardPart(f,section,c);const s=c.sideboard,depth=['fridge','fridgeUpper'].includes(section)?s.fridgeDepth??f.d:['upper','display'].includes(section)?s.upperDepth:s.lowerDepth;return {depth,rear:-f.d/2,front:-f.d/2+depth};}
 function backComponentVersion(c){return c.entry||c.sideboard||c.columns?.some(col=>col.pegboard||col.drawers?.length&&drawerCount(col)>1)?products().cabinetBackPanel.componentVersion:undefined;}
 function backThickness(c,kind='solid'){
  c=canonicalConfig(c);return c.backThickness??(kind==='pegboard'?products().pegboardAssembly.thickness:c.thickness);
 }
 function backPanelPart(f,{w,h,x=0,bottom=0,kind='solid',rear},c=config(f)){
  const d=backThickness(c,kind);if(!(d>0&&w>0&&h>0))return null;
  const back=rear??(-f.d/2+(kind==='pegboard'?c.thickness:0));
  return {w,h,d,x,bottom,z:back+d/2,rear:back,front:back+d,kind};
 }
 function depthLayout(f,column=0,c=config(f),section='storage'){
  if(c.tiers)return null;
  const col=c.columns[column];if(!col)return null;
  let total=f.d,door=col.door,kind='solid',inset=0,hasBack=col.top!=='drawer',shelfAtFront=false,label='柜箱';
  if(c.entry){label={storage:'下柜',lower:'下柜',shoe:'底部开放区',niche:'置物区',upper:'上柜'}[section]??section;if(['shoe','niche'].includes(section)){door='none';shelfAtFront=section==='niche';}}
  else if(c.sideboard){const v=c.sideboard,fridge=col.fridgeBay;total=fridge?(v.fridgeDepth??f.d):['upper','display'].includes(section)?v.upperDepth:v.lowerDepth;label=fridge?(section==='fridgeUpper'?'冰箱位顶柜':'冰箱设备位'):{storage:'下柜',lower:'下柜',niche:'操作区',display:'展示柜',upper:'上柜'}[section];if(fridge&&section!=='fridgeUpper'){hasBack=false;door='none';shelfAtFront=true;}else if(section==='niche'){door='none';shelfAtFront=true;}else if(section==='display')door=displayDoor(col);}
  else if(col.pegboard&&['lower','upper'].includes(section)){hasBack=pegboardParts(f,c)?.[section]!==false;kind='surround';label=section==='lower'?'洞洞板下部背板':'洞洞板上部背板';}
  else if(col.pegboard&&section!=='lower'&&section!=='upper'){kind='pegboard';inset=c.thickness;door='none';label='洞洞板区';}
  else if(col.top==='drawer')label='抽拉顶柜（无固定背板）';
  if(section==='drawers'){door='panel';label='抽屉区（量至抽面内侧）';}
  const rearBase=c.sideboard?sideboardPosition(f,col.fridgeBay?'fridge':section,c).rear:-f.d/2;
  const thickness=hasBack?backThickness(c,kind):0,rearInset=thickness>0?inset:0,doorThickness=door==='none'?0:c.thickness,rear=rearBase+rearInset+thickness,front=rearBase+total-doorThickness;
  const shelfFront=shelfAtFront?front:Math.min(front,rearBase+total-(doorOverlay(f,c)==='inset'?0:c.thickness));
  return {section,label,total,backThickness:thickness,rearInset,doorThickness,rear,front,clearDepth:front-rear,shelfDepth:shelfFront-rear,shelfCenter:(rear+shelfFront)/2};
 }
 function depthSections(f,column=0,c=config(f)){
  if(componentCabinet(f)){const B=builder(),row=B.measurements(f).find(v=>v.column===column);return row?row.spaces.flatMap(s=>s.depths.map(d=>({...d,section:'storage',label:'柜腔',clearDepth:d.depth,total:f.d,shelfDepth:d.depth,shelfCenter:(d.rear+d.front)/2}))):[];}

  if(hasLocalPlinth(c)&&!c.tiers){const p=columnPart(f,column);return depthSections(p.furniture,column-p.column,p.furniture.cabinet);}
  if(c.tiers)return tierParts(f).flatMap(part=>depthSections(part.furniture,column,part.furniture.cabinet).map(v=>({...v,tier:part.key,bottom:v.bottom+part.bottom,top:v.top+part.bottom})));
  const col=c.columns[column];if(!col)return [];
  const sections=c.entry?['shoe','lower','niche','upper']:c.sideboard?(col.fridgeBay?['storage','fridgeUpper']:['lower','niche','display','upper']):col.pegboard?[...(pegboardParts(f,c)?.lower!==false?['lower']:[]),'storage',...(pegboardParts(f,c)?.upper!==false?['upper']:[])]:col.drawers.length?['drawers','storage']:['storage'];
  const base=c.plinth+c.thickness,top=bodyHeight(f)-c.thickness,drawerTop=base+col.drawers.reduce((sum,v)=>sum+v.height,0);
  let ranges={drawers:[base,drawerTop],storage:[drawerTop,top]};
  if(c.entry){const e=c.entry,shoe=c.plinth+e.shoeHeight,lower=shoe+e.lowerHeight,upper=lower+e.nicheHeight;ranges={shoe:[c.plinth?base:0,shoe-c.thickness],lower:[shoe,lower-col.drawers.reduce((sum,v)=>sum+v.height,0)],niche:[lower,upper],upper:[upper+c.thickness,top]};}
  else if(c.sideboard){const s=c.sideboard,niche=s.baseHeight+s.counterThickness,display=niche+s.nicheHeight,upper=display+s.displayHeight;ranges=col.fridgeBay?{storage:[0,s.fridgeHeight],fridgeUpper:[s.fridgeHeight+c.thickness,top]}:{lower:[base,s.baseHeight-c.thickness],niche:[niche,display],display:[display+c.thickness,upper],upper:[upper+c.thickness,top]};}
  else if(col.pegboard){const region=pegboardRegion(f,column,c),offset=region?.offset??0;ranges={lower:[base+offset,drawerTop+offset],storage:[(region?.bottom??drawerTop)+offset,(region?.top??top)+offset],upper:[base+col.doorBottom+offset,top+offset]};}
  return sections.map(section=>{const [bottom,end]=ranges[section]??[base,top];return {...depthLayout(f,column,c,section),bottom,top:end,...(purePegboard(f,c)?{storage:false}:{})};});
 }
 // Transient cabinet-box frame, in mm. Recipes retain their own section heights,
 // open sides and shared/independent-box constraints; no new persisted schema.
 function carcassFrame(f,c=config(f)){
  const overlay=doorOverlay(f,c)!=='inset',t=c.thickness;
  return {width:f.w,height:bodyHeight(f),depth:f.d,thickness:t,plinth:c.plinth,
   bodyDepth:overlay?f.d-t:f.d,bodyCenter:overlay?-t/2:0,
   split:c.stackedBoxes&&c.boxConstruction!=='independent'?c.plinth+2*t+c.columns[0].shelves.at(-1):null};
 }
 function hardwareComponentVersion(c){if(!c.sideboard)return undefined;return [c.columns?.some(col=>col.handle==='knob')?'round-knob-v1':'',c.columns?.some(col=>col.handle===undefined)?'default-bar-v1':''].filter(Boolean).join(',')||undefined;}
 function drawerDepthLayout(f,depth=f.d,c=config(f)){
  const t=c.thickness,rear=backThickness(c),base=c.sideboard?sideboardPosition(f,'lower',c).rear:-f.d/2;
  return {depth:depth-2*t-rear,center:base+(depth+rear)/2,rearCenter:base+rear+t/2};
 }
 // Shared mm assembly for every linear wooden drawer. The front and
 // motion belong to the recipe; the box joins and side clearance do not.
 function drawerBoxParts(f,{width,x=0,bottom=0,height,depth=f.d},c=config(f)){
  const r=products().cabinetDrawerBox,t=c.thickness,v=drawerDepthLayout(f,depth,c),outer=width-2*r.sideClearance,inner=outer-2*t,low=bottom+r.bottomLift,sideBottom=low+r.bottomThickness,sideHeight=height-r.bottomLift-r.bottomThickness-r.topGap;
  if(![width,x,bottom,height,depth].every(Number.isFinite)||inner<=0||v.depth<=0||sideHeight<=0)throw Error('抽盒净宽、净深和侧板高度须大于0');
  return [
   {role:'bottom',w:inner,h:r.bottomThickness,d:v.depth,x,bottom:low,z:v.center},
   ...[-1,1].map(side=>({role:'side',side,w:t,h:sideHeight,d:v.depth,x:x+side*(outer-t)/2,bottom:sideBottom,z:v.center})),
   {role:'back',w:inner,h:sideHeight,d:t,x,bottom:sideBottom,z:v.rearCenter}
  ];
 }
 function drawerComponentVersion(c){return c.columns?.some(col=>col.drawers?.length&&col.top!=='drawer')?products().cabinetDrawerBox.componentVersion:undefined;}
 function spaces(f,column){
  const c=config(f),col=c.columns[column];if(!col)throw Error('柜体分区不存在');
  let bottom=c.hoodBayHeight!==undefined&&column===1?c.hoodBayHeight:col.drawers.reduce((n,d)=>n+d.height,0);if(col.bottomPanel===false&&!col.drawers.length){const p=boxPlinth(c,column);bottom=(p.enabled?p.height:0)-p.height-c.thickness;}const result=[];
  if(c.entry||c.sideboard){for(const band of (c.entry?entryBands:sideboardBands)(f,column)){let bottom=band.bottom;for(const top of [...col.shelves.filter(v=>v>=band.bottom&&v<band.top),band.top]){result.push({bottom,top,height:top-bottom});bottom=top+c.thickness;}}return result;}
  for(const top of [...col.shelves,bodyHeight(f)-columnPlinth(c,column)-2*c.thickness]){result.push({bottom,top,height:top-bottom});bottom=top+c.thickness*(c.stackedBoxes&&top===col.shelves.at(-1)?2:1);}return result;
 }
 function snapShelf(f,column,shelf,value){
  const c=config(f),limits=shelfLimits(f,column,shelf),col=c.columns[column],bottom=shelf?col.shelves[shelf-1]+c.thickness:col.drawers.reduce((n,d)=>n+d.height,0);
  const start=c.entry||c.sideboard?Math.max(bottom,(c.entry?entryBands:sideboardBands)(f,column).find(b=>col.shelves[shelf]>=b.bottom&&col.shelves[shelf]<=b.top).bottom):bottom,candidates=[...c.columns.flatMap((col,i)=>i===column?[]:col.shelves.map(y=>y+columnPlinth(c,i)-columnPlinth(c,column))),...[200,250,300,350,400,450,500,600].map(gap=>start+gap)];
  const close=candidates.filter(v=>v>=limits.min&&v<=limits.max&&Math.abs(v-value)<=8).sort((a,b)=>Math.abs(a-value)-Math.abs(b-value));
  return Math.max(limits.min,Math.min(limits.max,close[0]??Math.round(value/10)*10));
 }
 function editStructure(f,column,operation,index,target){
  const c=config(f),col=c.columns[column];if(!col)throw Error('柜体分区不存在');
  const oldShelves=[...col.shelves],oldInsets=col.shelfInsets;
  if(operation==='addShelf'||operation==='copyShelf'){
   if(col.shelves.length>=20)throw Error('每个分区最多 20 块层板');
   let gaps=spaces(f,column).filter(g=>g.height>=80+c.thickness&&(!c.stackedBoxes||g.top<=col.shelves.at(-1)));
   if(operation==='copyShelf'){if(!Number.isInteger(index)||!col.shelves[index])throw Error('层板不存在');const level=col.shelves[index];gaps.sort((a,b)=>Math.abs(a.bottom-level)-Math.abs(b.bottom-level));}else gaps.sort((a,b)=>b.height-a.height);
   if(!gaps.length)throw Error('没有足够空间添加层板');const gap=gaps[0];col.shelves.push(Math.round((gap.bottom+gap.top-c.thickness)/2));col.shelves.sort((a,b)=>a-b);
  }else if(operation==='deleteShelf'){if(c.stackedBoxes&&index===col.shelves.length-1)throw Error('分柜顶／底板不能按普通层板删除，请先关闭上下分柜');if(!Number.isInteger(index)||index<0||index>=col.shelves.length)throw Error('层板不存在');col.shelves.splice(index,1);if(col.shelfInsets)col.shelfInsets.splice(index,1);
  }else if(operation==='equalShelves'){
   if(c.stackedBoxes){const bottom=col.drawers.reduce((n,d)=>n+d.height,0),top=col.shelves.at(-1),n=col.shelves.length-1,space=(top-bottom-n*c.thickness)/(n+1);if(space<40)throw Error('下柜净空间不足，无法均分');col.shelves=[...Array.from({length:n},(_,i)=>Math.round(bottom+space*(i+1)+c.thickness*i)),top];return validate({...f,cabinet:c});}
   if(c.entry||c.sideboard){for(const band of (c.entry?entryBands:sideboardBands)(f,column)){const indexes=col.shelves.map((v,i)=>v>=band.bottom&&v<band.top?i:-1).filter(i=>i>=0),space=(band.top-band.bottom-indexes.length*c.thickness)/(indexes.length+1);if(space<40)throw Error('净空间不足，无法均分');indexes.forEach((index,j)=>col.shelves[index]=Math.round(band.bottom+space*(j+1)+c.thickness*j));}return validate({...f,cabinet:c});}
   const bottom=col.drawers.reduce((n,d)=>n+d.height,0),n=col.shelves.length,space=(bodyHeight(f)-columnPlinth(c,column)-2*c.thickness-bottom-n*c.thickness)/(n+1);
   if(space<40)throw Error('净空间不足，无法均分');col.shelves=Array.from({length:n},(_,i)=>Math.round(bottom+space*(i+1)+c.thickness*i));
  }else if(operation==='addDrawer'){
   if(c.hoodBayHeight!==undefined)throw Error('烟机柜整组对开门内不设置外露抽屉');
   if(c.sideboard){if(col.fridgeBay)throw Error('冰箱位不能添加抽屉');if(col.drawers.length)throw Error('餐边柜台面下只保留一排浅抽屉');col.drawers.push({height:140,open:false});return validate({...f,cabinet:c});}
   if(c.entry){if(col.drawers.length>=10)throw Error('每个分区最多 10 个抽屉');const total=col.drawers.reduce((n,d)=>n+d.height,0),lower=entryBands(f,column)[0],last=col.shelves.filter(v=>v>=lower.bottom&&v<lower.top).at(-1),max=Math.min(c.entry.lowerHeight-total-120,last===undefined?Infinity:lower.top-last-c.thickness-40);if(max<60)throw Error('下柜空间不足，请调整层板或抽屉');col.drawers.push({height:Math.min(150,Math.floor(max)),open:false});return validate({...f,cabinet:c});}
   if(col.drawers.length>=10)throw Error('每个分区最多 10 个抽屉');const bottom=col.drawers.reduce((n,d)=>n+d.height,0),max=(col.shelves[0]??bodyHeight(f)-columnPlinth(c,column)-2*c.thickness-20)-40-bottom;
   if(max<60)throw Error('底部空间不足，请先抬高或移除层板');col.drawers.push({height:Math.min(160,Math.floor(max)),open:false});
  }else if(operation==='deleteDrawer'){if(!col.drawers[index])throw Error('抽屉不存在');col.drawers.splice(index,1);
  }else if(operation==='copyDrawers'){if(!Number.isInteger(target)||target===column||!c.columns[target])throw Error('请选择另一个目标分区');c.columns[target].drawers=JSON.parse(JSON.stringify(col.drawers));c.columns[target].drawerColumns=drawerCount(col);
  }else throw Error('柜体操作无效');if(oldInsets&&['addShelf','copyShelf'].includes(operation)){col.shelfInsets=col.shelves.map(v=>{const old=oldShelves.indexOf(v);return old>=0?oldInsets[old]??null:operation==='copyShelf'?oldInsets[index]??null:null;});}return validate({...f,cabinet:c});
 }
 // Local plan coordinates: front is +Y, and mirroring reverses the hinge side.
 function openingZones(f,options){const P=products();return P.elevatedZones(f,nativeOpeningZones(P.elevationSource(f),options));}
function placeOpening(zone,f,x=0,y=0,z=0){const a=(f.rot||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a),v=shiftOpening(zone,y);return {...v,poly:v.poly.map(([px,pz])=>{px=(px+x)*(f.flip?-1:1);pz+=z;return [(f.cx||0)+px*co-pz*si,(f.cy||0)+px*si+pz*co];}),...(v.sweep?{sweep:{...v.sweep,left:v.sweep.left+x,right:v.sweep.right+x,profile:v.sweep.profile.map(([d,h])=>[d+z,h]),cx:f.cx||0,cy:f.cy||0,rot:f.rot||0,flip:!!f.flip}}:{}),...(v.slices?{slices:v.slices.map(p=>placeOpening(p,f,x,0,z))}:{})};}
function nativeOpeningZones(f,{passage=800}={}){if(cornerCabinet(f))return nativeOpeningZones(corner().derived(f),{passage});
  if(componentCabinet(f)){const B=builder();return [...B.foldZones(f).map(z=>placeOpening(z,f)),...(root.FurnishCabinetProfiles||require('./cabinet-component-profiles.js')).zones(f,{passage}).map(z=>placeOpening(z,f)),...B.linearZones(f,{passage}).map(z=>placeOpening(z,f)),...B.derived(f).flatMap(p=>nativeOpeningZones(p.furniture,{passage}).map(zone=>({...placeOpening(zone,f,p.x,p.y,p.z),column:zone.column+p.column,boxId:p.box.id}))),...B.fronts(f).filter(p=>!B.selection(f,{boxId:p.boxId,componentId:p.componentId}).component?.profile).flatMap(p=>nativeOpeningZones(p.furniture,{passage}).filter(z=>z.kind==='cabinetdoor').map(zone=>({...placeOpening({...zone,ranges:zone.ranges.map(([a,b])=>[a-(p.openingMargin??0),b+(p.openingMargin??0)])},f,p.x,p.y,p.z),column:p.column,section:p.section,boxId:p.boxId,componentId:p.componentId,...(p.leaves[zone.leaf??0]?.id?{leafId:p.leaves[zone.leaf??0].id,leaf:zone.leaf??0}:{})})))].map(z=>f.type==='vanity'?shiftOpening(z,products().cabinetBase(f)):z);}
  if(f.cabinet?.tiers)return tierParts(f).flatMap(part=>nativeOpeningZones(part.furniture,{passage}).map(zone=>({...placeOpening(zone,f,part.x,part.bottom,part.z),tier:part.key})));
  if(hasLocalPlinth(config(f)))return boxParts(f).flatMap(part=>nativeOpeningZones({...part.furniture,cx:0,cy:0,rot:0,flip:false},{passage}).map(zone=>({...placeOpening(zone,f,part.center,0,0),column:zone.column+part.column})));
  if(f.type==='vanity'&&!f.cabinet)return [];
  const c=config(f),bays=layout(f),zones=[],transform=points=>{const a=(f.rot||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a);return points.map(([x,y])=>{x*=f.flip?-1:1;return [(f.cx||0)+x*co-y*si,(f.cy||0)+x*si+y*co];});};
  const verticalZone=(column,section,door,left,right,bottom,top,front,angle,half=c.thickness/2)=>{
   const pivot=door==='up'?top:bottom,length=top-bottom,sign=door==='up'?-1:1,points=[],steps=Math.max(1,Math.ceil(angle/2));
   for(let k=0;k<=steps;k++){const a=angle*Math.PI/180*k/steps;for(const r of [0,length])for(const q of [-half,half])points.push([front+r*Math.sin(a)+q*Math.cos(a),pivot+sign*(r*Math.cos(a)-q*Math.sin(a))]);}
   const profile=convexHull(points),depths=profile.map(p=>p[0]),min=Math.min(...depths),max=Math.max(...depths);
   zones.push({column,kind:'cabinetdoor',section,poly:transform([[left,min],[right,min],[right,max],[left,max]]),ranges:[[Math.min(...profile.map(p=>p[1])),Math.max(...profile.map(p=>p[1]))]],sweep:{left,right,profile,cx:f.cx||0,cy:f.cy||0,rot:f.rot||0,flip:!!f.flip}});
  };
  c.columns.forEach((col,i)=>{
   const bay=bays[i],front=c.sideboard?sideboardPosition(f,col.fridgeBay?'fridge':'lower',c).front:f.d/2,overlay=doorOverlay(f,c)!=='inset',span=frontSpan(f,i,c),left=span.left,right=span.right,inset=frontInset(f,c);
   const h=bodyHeight(f),t=c.thickness,p=c.plinth,total=col.drawers.reduce((n,d)=>n+d.height,0),base=p+t;
   const upper=c.sideboard?c.sideboard.baseHeight+c.sideboard.counterThickness+c.sideboard.nicheHeight+c.sideboard.displayHeight:0;
   const bands=c.sideboard?(col.fridgeBay?[[c.sideboard.fridgeHeight+t+1,h-1]]:[[p+1,c.sideboard.baseHeight-total-(col.drawers.length?12:0)-1],[upper+1,h-1]])
    :c.entry?[[p+c.entry.shoeHeight-t+1,col.drawers.length?p+c.entry.shoeHeight+c.entry.lowerHeight-total-1:p+c.entry.shoeHeight+c.entry.lowerHeight-t-1],[p+c.entry.shoeHeight+c.entry.lowerHeight+c.entry.nicheHeight+1,h-1]]
    :[[col.doorBottom!==undefined?base+col.doorBottom-t+inset+1:base+total-t+inset+1,topDoorLimit(f,c)-1]];
   if(hangingWardrobe(c)||c.stackedBoxes)bands.splice(0,bands.length,...hangingLayout(f,i,c).bands.map(b=>[b.bottom+1,b.top-1]));
   if(c.entry||c.sideboard&&c.doorOverlay!==undefined)for(const band of bands){band[0]+=inset;band[1]-=inset;}
   // Explicit drops use the complete actual lower door height. Missing/zero
   // retains the historical 1 mm inset of opening-zone records.
   if(c.entry&&entryLowerDoorDrop(c)>0){const b=entryLowerDoorBounds(f,i,c);bands[0]=[b.bottom,b.top];}
   if(c.topClosure&&(c.entry||c.sideboard))bands[bands.length-1][1]=topDoorLimit(f,c)-1;
   const door=frontDoor(f,i,c);
   const bandSection=index=>c.sideboard&&col.fridgeBay?'fridgeUpper':splitDoors(c,col)?index===0?'lower':'upper':'storage';
   if(verticalDoor(door)){
    bands.forEach(([bottom,top],index)=>{const section=bandSection(index),z=c.sideboard?sideboardPosition(f,col.fridgeBay?'fridge':index===0?'lower':'upper',c).front-t/2:f.d/2-(overlay||c.doorOverlay!==undefined||col.doorBottom!==undefined?t/2:0);verticalZone(i,section,door,left+1,right-1,bottom,top,z,maxDoorAngle(c,col,section,0));});
   }else if(door!=='none'){
    const n=frontLeafCount(f,i,c);
    bands.forEach((band,index)=>{const section=bandSection(index),front=c.sideboard?sideboardPosition(f,col.fridgeBay?'fridge':index===0?'lower':'upper',c).front-t/2:f.d/2-(overlay||c.doorOverlay!==undefined||col.doorBottom!==undefined?t/2:0);
     for(let j=0;j<n;j++){const pose=doorPose(door,left,right,0,100,front,j,n,doorPairing(col),doorSingleHinge(col,door),col.doorLayout,col.doorRatios,c.thickness),points=sideDoorSweep(pose,c.thickness,maxDoorAngle(c,col,section,j)*Math.PI/180);
      zones.push({column:i,kind:'cabinetdoor',leaf:j,section,poly:transform(points),ranges:[band].filter(([a,b])=>b>a)});
     }
    });
   }
   // Preserve legacy grouped height bands when no per-leaf limits were authored.
   if(!col.doorLimits&&!c.sideboard&&!c.stackedBoxes&&!(c.entry&&entryLowerDoorDrop(c)>0)&&!verticalDoor(door))for(let j=0;j<frontLeafCount(f,i,c);j++){const matches=zones.filter(z=>z.column===i&&z.kind==='cabinetdoor'&&z.leaf===j);if(matches.length){matches[0].section='storage';matches[0].ranges=matches.flatMap(z=>z.ranges);for(const other of matches.slice(1))zones.splice(zones.indexOf(other),1);}}
   if(pegboardParts(f,c)?.lower!==false&&(col.drawers.length||col.top==='drawer')){const travel=(c.sideboard?c.sideboard.lowerDepth:f.d)*.7;
    const bottom=c.sideboard?c.sideboard.baseHeight-total:c.entry?p+c.entry.shoeHeight+c.entry.lowerHeight-total:overlay?p:base;
    const top=col.top==='drawer'?h:c.template==='tv-floor'&&overlay?h-t-1:c.sideboard?c.sideboard.baseHeight-t:c.entry?p+c.entry.shoeHeight+c.entry.lowerHeight-t:kitchenOverlay(f,c)?col.door==='none'?frontHeight(f,c)-inset-1:base+total-t-1:base+total-(overlay?t:0);
    zones.push({column:i,kind:'cabinetdrawer',poly:transform([[left,front],[right,front],[right,front+travel],[left,front+travel]]),ranges:[[bottom,top]]});
    if(passage>0)zones.push({column:i,kind:'cabinetpassage',poly:transform([[left,front+travel],[right,front+travel],[right,front+travel+passage],[left,front+travel+passage]]),ranges:[[0,2000]]});
   }
  });
  if(c.sideboard)for(const group of sideboardDisplayGroups(f)){
   const col=c.columns[group.column],door=displayDoor(col);if(door==='none')continue;const front=sideboardPosition(f,'upper',c).front,top=c.sideboard.baseHeight+c.sideboard.counterThickness+c.sideboard.nicheHeight+c.sideboard.displayHeight-1,bottom=top-c.sideboard.displayHeight+2,angle=maxDoorAngle(c,col,'display');
   if(verticalDoor(door))verticalZone(group.column,'display',door,group.left+1,group.left+group.width-1,bottom,top,front-c.thickness/2,maxDoorAngle(c,col,'display',0),c.thickness/2+1);
   else {const n=door==='double'?2:1;for(let j=0;j<n;j++){const pose=doorPose(door,group.left,group.left+group.width,0,100,front-c.thickness/2,j,n,undefined,undefined,undefined,undefined,c.thickness),points=sideDoorSweep(pose,c.thickness,maxDoorAngle(c,col,'display',j)*Math.PI/180);zones.push({column:group.column,kind:'cabinetdoor',section:'display',leaf:j,poly:transform(points),ranges:[[bottom,top]]});}}
  }
  c.columns.forEach((col,i)=>{for(const h of pegboardHatches(f,i,c)){const right=h.hinge==='right',sign=right?-1:1,left=h.left+h.gap,width=h.w-2*h.gap,hinge=left+(right?width:0),front=h.depth+h.thickness,points=[];
   for(let k=0;k<=50;k++){const a=h.angle*Math.PI/180*k/50;for(const x of [0,sign*width])for(const z of [-h.thickness,0])points.push([hinge+x*Math.cos(a)-sign*z*Math.sin(a),front+sign*x*Math.sin(a)+z*Math.cos(a)]);}
   zones.push({column:i,kind:'cabinetdoor',section:'pegboardHatch',leaf:h.leaf,poly:transform(convexHull(points)),ranges:[[h.bottom+h.gap+h.offset,h.top-h.gap+h.offset]]});
  }});
  const bottom=f.type==='kitchenwall'||f.type==='vanity'?products().cabinetBase(f):0;if(bottom)for(const zone of zones){zone.ranges=zone.ranges.map(([a,b])=>[a+bottom,b+bottom]);if(zone.sweep)zone.sweep.profile=zone.sweep.profile.map(([z,y])=>[z,y+bottom]);}return zones;
 }
 // Sample the same finite-thickness face and inset pivot used by production.
 function sideDoorSweep(pose,thickness,angle){
  const points=[],steps=Math.max(1,Math.ceil(angle/(Math.PI/90)));
  for(let k=0;k<=steps;k++){const a=pose.sign*angle*k/steps,co=Math.cos(a),si=Math.sin(a);for(const x of [pose.localX-pose.width/2,pose.localX+pose.width/2])for(const z of [pose.localZ-thickness/2,pose.localZ+thickness/2])points.push([pose.pivot[0]+x*co+z*si,pose.pivot[2]-x*si+z*co]);}
  return convexHull(points);
 }
 function shiftOpening(zone,z){return {...zone,...(zone.slices?{slices:zone.slices.map(s=>shiftOpening(s,z))}:{}),ranges:zone.ranges.map(([a,b])=>[a+z,b+z]),...(zone.sweep?{sweep:{...zone.sweep,profile:zone.sweep.profile.map(([d,h])=>[d,h+z])}}:{})};}
 function convexHull(points){
  const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const half=list=>{const out=[];for(const p of list){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p);}return out;};
  return [...half(sorted).slice(0,-1),...half(sorted.reverse()).slice(0,-1)];
 }
 function clipOpening(poly,axis,edge,above){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],ai=above?a[axis]>=edge:a[axis]<=edge,bi=above?b[axis]>=edge:b[axis]<=edge;if(ai)out.push(a);if(ai!==bi){const k=(edge-a[axis])/(b[axis]-a[axis]);out.push(a.map((v,j)=>v+k*(b[j]-v)));}}return out;}
 function openingIntersects(zone,poly,vertical,intersects){
  if(zone.slices)return zone.slices.some(slice=>openingIntersects(slice,poly,vertical,intersects));
  // Disjoint known heights cannot intersect, regardless of the XY sweep.
  // Unknown heights still use the exact planar check and remain pending.
  if(vertical&&!zone.ranges.some(([bottom,top])=>Math.min(top,vertical.top)-Math.max(bottom,vertical.bottom)>1e-6))return false;
  if(!intersects(zone.poly,poly))return false;
  if(!vertical)return true; // Caller labels missing height as pending verification.
  if(!zone.sweep)return true;
  const s=zone.sweep,a=s.rot*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
  let footprint=poly.map(([x,y])=>{x-=s.cx;y-=s.cy;return [(x*co+y*si)*(s.flip?-1:1),-x*si+y*co];});
  footprint=clipOpening(clipOpening(footprint,0,s.left,true),0,s.right,false);if(footprint.length<3)return false;
  const depths=footprint.map(p=>p[1]);let section=s.profile;
  for(const [axis,edge,above] of [[0,Math.min(...depths),true],[0,Math.max(...depths),false],[1,vertical.bottom,true],[1,vertical.top,false]])section=clipOpening(section,axis,edge,above);
  const area=Math.abs(section.reduce((sum,p,i)=>{const q=section[(i+1)%section.length];return sum+p[0]*q[1]-p[1]*q[0];},0))/2;
  return area>1e-6;
 }
 function validate(f){products().cabinetAppearance.validate(f.cabinet?.appearance);if(cornerCabinet(f))return corner().validate(f);
  if(componentCabinet(f))return builder().validate(f);
  if(f.cabinet?.tiers!==undefined)return validateTiers(f);
  if(!supported(f))throw Error('此家具不支持柜体设计');
  const c=f.cabinet?canonicalConfig(f.cabinet):f.cabinet,h=bodyHeight(f),finite=v=>typeof v==='number'&&Number.isFinite(v);
  if(c?.backThickness!==undefined){if(!backThicknessAvailable(c))throw Error('固定成品模型的背板厚度不能独立修改');products().cabinetBackPanel.validate(c.backThickness);}
  if(c?.hoodBayCeiling!==undefined&&(typeof c.hoodBayCeiling!=='boolean'||c.hoodBayHeight===undefined))throw Error('烟机空腔横板开关须为布尔值且仅用于烟机嵌合柜');
  if(c?.doorOverlay!==undefined&&!['full','half','inset'].includes(c.doorOverlay))throw Error('柜门盖板方式须为全盖、半盖或无盖');
  if(c?.doorMaxAngle!==undefined&&(!finite(c.doorMaxAngle)||c.doorMaxAngle<1||c.doorMaxAngle>180))throw Error('柜门最大开启角度须为 1–180°');
  if(c?.frontTop!==undefined&&(c.template!=='kitchen-base'||!finite(c.frontTop)||c.frontTop<c.plinth+200||c.frontTop>h))throw Error('厨房派生门板顶高无效');
  const minDepth=c?.template==='kitchen-base'||f.type==='kitchenwall'?products().definition('counter').kitchenDepth.min:150;
  if(![f.w,f.d,height(f)].every(finite)||f.w<150||f.w>6000||f.d<minDepth||f.d>1200||height(f)<200||height(f)>3200)throw Error(`柜宽 150–6000、深 ${minDepth}–1200、高 200–3200 mm`);
  if(!c||c.version!==1||!finite(c.thickness)||c.thickness<12||c.thickness>30||!finite(c.plinth)||c.plinth<0||c.plinth>250||!Array.isArray(c.columns)||c.columns.length<1||c.columns.length>12)throw Error('柜板厚 12–30 mm，底座高 0–250 mm，分区 1–12 个');
  if(c.boxConstruction!==undefined&&(!products().cabinetConstruction.modes.includes(c.boxConstruction)||!constructionAvailable(f,c)))throw Error('独立柜箱结构仅适用于普通储物柜、衣柜和书柜');
  if(c.stackedBoxes!==undefined){
   if(c.stackedBoxes!==true||!independent(c)||!stackedBoxesAvailable(f,c))throw Error('上下分柜仅用于普通独立柜箱，关闭时移除设置');
   for(const {start,end} of boxRanges(c)){
    const levels=c.columns.slice(start,end).map(col=>col.shelves?.at(-1));
    if(levels.some(v=>!finite(v)||Math.abs(v-levels[0])>.001||h-c.plinth-2*c.thickness-v-2*c.thickness<products().cabinetConstruction.stackedMinClearance))throw Error('上下分柜须保留最高层板，同一柜箱分界须齐平，上柜双板以上净高至少40 mm');
   }
  }
  if(c.topClosure!==undefined){const v=c.topClosure,r=products().cabinetTopClosure;if(!topClosureAvailable(f,c)||!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['height','doorGap'].includes(k))||!['height','doorGap'].every(k=>finite(v[k])&&v[k]>=r[k].min&&v[k]<=r[k].max)||v.height>0&&doorOverlay(f,c)!=='full')throw Error('顶封板高须为0–300、门顶退让0–50 mm；仅用于支持的柜体，封板配全盖门');}
  if(c.sideClosures!==undefined){const p=c.sideClosures,r=products().cabinetSideClosure;if(!sideClosureAvailable(f,c)||!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!r.sides.includes(k))||!r.sides.every(k=>finite(p[k])&&(p[k]===0||p[k]>=r.width.min&&p[k]<=r.width.max)))throw Error('左右收口宽度须为1–300 mm，0表示关闭');}
  if(c.endPanels!==undefined){const p=c.endPanels,r=products().cabinetConstruction.endPanel;if(!independent(c)||!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['left','right'].includes(k))||!['left','right'].every(k=>finite(p[k])&&p[k]>=r.min&&p[k]<=r.max))throw Error('独立柜箱左右见光板厚须为0–50 mm');}
  if(c.boxJoints!==undefined&&(!independent(c)||!Array.isArray(c.boxJoints)||c.boxJoints.length!==c.columns.length-1||Array.from(c.boxJoints).some(v=>!products().cabinetConstruction.joints.includes(v))))throw Error('柜箱分组须逐个相邻隔间指定独立双侧板或同箱共享隔板');
  if(independent(c)&&boxParts(f).some(part=>part.width<products().cabinetConstruction.minBoxWidth))throw Error('独立柜箱外宽须至少150 mm');
  if(c.bodyHeight!==undefined&&(f.type!=='vanity'||!finite(c.bodyHeight)||c.bodyHeight<products().cabinetSpec(f).min||c.bodyHeight>products().cabinetSpec(f).max))throw Error('浴室柜箱体高度须为 200–3200 mm，仅适用于浴室柜');
  if(c.hoodBayHeight!==undefined&&(f.type!=='kitchenwall'||c.entry||c.sideboard||c.plinth!==0||c.columns.length!==3||!finite(c.hoodBayHeight)||c.hoodBayHeight<80||c.hoodBayHeight>h-2*c.thickness-100||Math.abs(widths(f)[0]-widths(f)[2])>.01||c.columns.some(col=>col.drawers.length)||c.columns.some(col=>col.top==='drawer'||col.pegboard||col.doorBottom!==undefined)||c.columns[1].shelves.some(y=>y<c.hoodBayHeight)))throw Error('烟机嵌合区须为居中的三分区吊柜，净高至少 80 mm，上方保留 100 mm；中部不能设置底部抽屉');
  if(c.entry){const e=c.entry;const drop=entryLowerDoorDrop(c);if(e.lowerDoorDrop!==undefined&&!finite(e.lowerDoorDrop)||!finite(drop)||drop<products().cabinetEntry.lowerDoorDropMin||drop>entryLowerDoorDropLimit(f,c))throw Error('下柜门下延须为非负毫米数，且门板下沿不能低于柜体底部');if(e.shoeShelf!==undefined&&typeof e.shoeShelf!=='boolean')throw Error('底部开放区中层板开关须为布尔值');if(!['none','left','right','both'].includes(e.openSide)||![e.shoeHeight,e.lowerHeight,e.nicheHeight].every(finite)||e.shoeHeight<180||e.lowerHeight<300||e.nicheHeight<100||e.shoeHeight+e.lowerHeight+e.nicheHeight+c.plinth>h-200)throw Error('玄关柜分层尺寸或镂空侧无效；上柜须保留至少 200 mm');if(c.columns.some(col=>!col||!Array.isArray(col.drawers)||col.drawers.reduce((n,d)=>n+(d?.height||0),0)>e.lowerHeight-120||col.pegboard||col.doorBottom!==undefined||col.top==='drawer'))throw Error('下柜抽屉须给门柜保留 120 mm；置物台结构使用固定顶板');}
  if(c.sideboard){const s=c.sideboard;
   if(c.entry||!['baseHeight','counterThickness','nicheHeight','displayHeight','lowerDepth','upperDepth','fridgeHeight'].every(k=>finite(s[k]))||s.baseHeight<c.plinth+160||s.counterThickness<12||s.counterThickness>50||s.nicheHeight<200||s.displayHeight<120||s.baseHeight+s.counterThickness+s.nicheHeight+s.displayHeight>h-160||s.lowerDepth<150||s.lowerDepth>f.d||s.upperDepth<150||s.upperDepth>1200||!s.placements&&s.upperDepth>s.lowerDepth||s.fridgeHeight<200||s.fridgeHeight>h-160)throw Error('餐边柜分层尺寸无效；上柜至少保留 160 mm，柜深不能超出总深');
   const fridge=c.columns.filter(col=>col.fridgeBay);if(fridge.length>1||fridge.length&&!(c.columns[0].fridgeBay||c.columns.at(-1).fridgeBay)||c.columns.every(col=>col.fridgeBay))throw Error('冰箱位须为最左或最右的单个分区，旁边须有餐边柜');
   if(s.placements!==undefined)assembly().validateSideboard(f,c);
   if(!s.placements&&(s.fridgeDepth!==undefined&&(!finite(s.fridgeDepth)||s.fridgeDepth<150||s.fridgeDepth>1200)||fridge.length&&Math.abs(Math.max(s.fridgeDepth??f.d,s.lowerDepth,s.upperDepth)-f.d)>.01))throw Error('冰箱位深度须为 150–1200 mm；总深由冰箱位与下柜最大深度确定');
   if(!s.placements&&!fridge.length&&Math.abs(Math.max(s.lowerDepth,s.upperDepth)-f.d)>.01)throw Error('无冰箱餐边柜的总深须等于下柜与台面深度');
   if(c.columns.some(col=>col.fridgeBay&&col.drawers?.length||col.drawers?.length>1||col.drawers?.reduce((n,d)=>n+(d?.height||0),0)>s.baseHeight-c.plinth-160||col.top==='drawer'||col.pegboard||col.doorBottom!==undefined))throw Error('餐边柜只支持台面下一排浅抽屉，须给下柜保留 160 mm；冰箱位不能设置抽屉');
  }
  if(c.pegboardBottom!==undefined){const rule=products().pegboardAssembly.bottom;if(c.template!=='entry-pegboard'||!finite(c.pegboardBottom)||c.pegboardBottom<rule.min||c.pegboardBottom>rule.max)throw Error(`洞洞板底部离地高度须为 ${rule.min}–${rule.max} mm`);}
  if(c.pegboardParts!==undefined){const parts=c.pegboardParts,keys=[...products().pegboardAssembly.parts,...products().pegboardAssembly.legacyParts];if(c.template!=='entry-pegboard'||!parts||typeof parts!=='object'||Array.isArray(parts)||Object.keys(parts).some(k=>!keys.includes(k)||typeof parts[k]!=='boolean')||Object.values(parts).some(v=>v===false)&&c.columns.some(col=>!col.pegboard))throw Error('洞洞板组件设置无效；删除组合部件时须保留洞洞板开放区');}
  const inner=h-c.plinth-2*c.thickness,explicit=c.columns.filter(col=>col?.width!==undefined).length;
  if(c.columns.some(col=>!col||typeof col!=='object'))throw Error('柜体分区无效');
  if(explicit&&explicit!==c.columns.length)throw Error('须为所有分区指定净宽');
  const values=widths(f);
  const minBoardDepth=(c.template==='kitchen-base'||f.type==='kitchenwall')&&!c.columns.some(col=>col.drawers?.length)?2*c.thickness+1:4*c.thickness;
  if(inner<100||values.some(v=>!finite(v)||v<100)||f.d<minBoardDepth||c.backThickness!==undefined&&f.d<backThickness(c)+(c.columns.some(col=>col.drawers?.length)?3*c.thickness:c.thickness+1))throw Error('内部净高、分区净宽须至少 100 mm，柜深须容纳板件');
  if(Math.abs(values.reduce((a,b)=>a+b,0)+structureWidth(c)-f.w)>.01)throw Error('分区净宽加结构板及见光板须等于柜体总宽');
  for(const col of c.columns){
   const index=c.columns.indexOf(col),inner=h-columnPlinth(c,index)-2*c.thickness;
   if(inner<100)throw Error('局部踢脚以上须保留至少100mm柜内净高');
   if(col.bottomPanel!==undefined&&(col.bottomPanel!==false||!localStructureAvailable(f,c)))throw Error('局部无底板仅用于普通可组合柜体');
   if(col.plinth!==undefined){const rule=products().cabinetDetail,v=col.plinth;if(!localStructureAvailable(f,c)||!boxTopology(c).compartments[index].startsBox||!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['enabled','height','inset'].includes(k))||typeof v.enabled!=='boolean'||!Number.isFinite(v.height)||v.height<rule.plinthHeight.min||v.height>rule.plinthHeight.max||!Number.isFinite(v.inset)||v.inset<rule.inset.min||v.inset>rule.inset.max||v.inset>=f.d)throw Error('局部踢脚须位于柜箱首格，高0–250mm，后退0–300mm且小于柜深');}
   if(col.shelfInsets!==undefined){if(!Array.isArray(col.shelfInsets)||col.shelfInsets.length!==col.shelves.length)throw Error('层板退让数量须与层板一致');for(const [j,v]of col.shelfInsets.entries()){if(v===null)continue;const rule=products().cabinetDetail.inset;if(!shelfInsetAvailable(f,index,j,c)||!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['front','back'].includes(k))||!['front','back'].every(k=>Number.isFinite(v[k])&&v[k]>=rule.min&&v[k]<=rule.max)||shelfPart(f,index,j,c).d<products().cabinetDetail.shelfMinDepth)throw Error('活动层板前后退让须为0–300mm，实体剩余深度至少1mm');}}
   if(hangingWardrobe(c)&&(col.shelves.length<1||col.doorBottom!==undefined||col.top==='drawer'))throw Error('挂衣柜须有顶部储物层板，不能同时使用上盖抽屉或开放区门底设置');
   if(col.drawerStyle!==undefined){const R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null),min=R.definition('counter').drawerTiers.styles[col.drawerStyle]?.minHeights;if(!min||c.template!=='kitchen-base'||f.type==='kitchenwall'||col.door!=='none'||col.drawers?.length!==min.length||drawerCount(col)!==1||col.shelves?.length||col.drawers.some((v,j)=>v.height+c.thickness*((j===0?1:0)+(j===min.length-1?1:0))<min[j]-.0001))throw Error('碗碟篮样式仅适用于满足分层下限的地柜三层单列抽屉');}
   if(!c.sideboard&&['displayDoor','displayMaxAngle'].some(key=>col[key]!==undefined))throw Error('展示门设置仅适用于分层餐边柜');
   if(col.doorSections!==undefined){const states=col.doorSections;if(!splitDoors(c,col)||!states||typeof states!=='object'||Array.isArray(states)||Object.keys(states).some(k=>!['lower','upper'].includes(k))||['lower','upper'].some(k=>!states[k]||typeof states[k].open!=='boolean'||states[k].angle!==undefined&&(!finite(states[k].angle)||states[k].angle<0||states[k].angle>180)))throw Error('上下柜门独立开合设置无效');}
   if(col.displayOpen!==undefined&&(typeof col.displayOpen!=='boolean'||!c.sideboard)||col.displayAngle!==undefined&&(!finite(col.displayAngle)||col.displayAngle<0||col.displayAngle>180||!c.sideboard))throw Error('展示柜开合设置无效');
   if(col.fridgeBay!==undefined&&(typeof col.fridgeBay!=='boolean'||!c.sideboard))throw Error('冰箱位配置无效');
   if(col.drawerColumns!==undefined&&(!Number.isInteger(col.drawerColumns)||col.drawerColumns<1||col.drawerColumns>12)||col.drawers.length&&(values[c.columns.indexOf(col)]-(drawerCount(col)-1)*c.thickness)/drawerCount(col)<60)throw Error('抽屉分列须为 1–12 列，每列净宽至少 60 mm');
   for(const drawer of col.drawers)if(drawer.lanes!==undefined&&(!Array.isArray(drawer.lanes)||drawer.lanes.length!==drawerCount(col)||drawer.lanes.some(v=>!v||typeof v.open!=='boolean'||v.extension!==undefined&&(!finite(v.extension)||v.extension<0||v.extension>1))))throw Error('独立抽屉开合配置无效');
   if(col.top!==undefined&&!['fixed','drawer'].includes(col.top)||col.topOpen!==undefined&&typeof col.topOpen!=='boolean'||col.cableGap!==undefined&&(!finite(col.cableGap)||col.cableGap<0||col.cableGap>Math.min(100,f.d-4*c.thickness)))throw Error('顶盖类型或后侧留缝无效（0–100 mm，须容纳板件）');
   if(col.top==='drawer'&&(col.door!=='none'||col.drawers.length||col.shelves.length))throw Error('上盖抽屉不能同时设置柜门、层板或普通抽屉');
   if(!doorOptions.some(o=>o[0]===col.door)||typeof col.doorOpen!=='boolean'||!Array.isArray(col.drawers)||col.drawers.length>10||!Array.isArray(col.shelves)||col.shelves.length>20)throw Error('柜门、层板或抽屉配置无效');
   if(col.doorBottom!==undefined&&(!finite(col.doorBottom)||col.doorBottom<0||col.doorBottom>inner-100)||col.pegboard!==undefined&&typeof col.pegboard!=='boolean')throw Error('上柜门底部高度或洞洞板配置无效');
   if(col.doorAngle!==undefined&&(!finite(col.doorAngle)||col.doorAngle<0||col.doorAngle>180)||col.finish!==undefined&&!['solid','wood','glass'].includes(col.finish)||col.handle!==undefined&&!['bar','knob','none'].includes(col.handle)||col.doorColor!==undefined&&!/^#[0-9a-f]{6}$/i.test(col.doorColor))throw Error('门板材质、颜色、把手或开启角度无效');
   validateDoorLimits(col,section=>doorLimitCount(f,c.columns.indexOf(col),c,section));
   validatePegboardHoles(f,c.columns.indexOf(col));validatePegboardHatch(f,c.columns.indexOf(col));validateDoorSettings(col);validateDoorLayout(col,pegboardParts(f,c)?.upper===false?(col.door==='none'?0:col.door==='double'?2:1):frontLeafCount(f,c.columns.indexOf(col),c));validateDoorWidths(f,c.columns.indexOf(col),c);
   let bottom=0;for(const drawer of col.drawers){if(!drawer||!finite(drawer.height)||drawer.height<60||typeof drawer.open!=='boolean'||drawer.extension!==undefined&&(!finite(drawer.extension)||drawer.extension<0||drawer.extension>1))throw Error('抽屉高度至少 60 mm，拉出程度须为 0–100%');bottom+=drawer.height;}
   if(bottom>inner)throw Error('抽屉总高度超出柜内净高');
   if(col.top!=='drawer'&&col.drawerStyle!=='dish-basket'&&col.drawers.length){
    const lanes=drawerCount(col),width=(values[c.columns.indexOf(col)]-(lanes-1)*c.thickness)/lanes,depth=c.sideboard?c.sideboard.lowerDepth:f.d;
    col.drawers.forEach((drawer,j)=>drawerBoxParts(f,{width,depth,height:drawer.height-((c.entry||c.sideboard||doorOverlay(f,c)!=='inset')&&j===col.drawers.length-1?c.thickness:0)},c));
   }
   if(!c.entry&&!c.sideboard&&col.door!=='none'&&topDoorLimit(f,c)+frontInset(f,c)-columnPlinth(c,index)-(col.doorBottom??bottom)-2*frontInset(f,c)<=2)throw Error('抽屉或分界层板占满柜门高度，请先调整内部结构');
   if(col.doorBottom!==undefined&&(col.doorBottom<bottom||!col.shelves.some(v=>Math.abs(v+c.thickness-col.doorBottom)<.01)))throw Error('上柜门底部须对齐一块层板上表面，并高于抽屉');
   if(col.pegboard&&(col.doorBottom===undefined||col.doorBottom-c.thickness-bottom<100||col.top==='drawer'))throw Error('洞洞板需要至少 100 mm 高的开放区及固定顶板');
   let last=c.entry||c.sideboard?0:bottom;for(const shelf of col.shelves){if(!finite(shelf)||shelf-last<40||shelf>inner-c.thickness-40||(c.entry||c.sideboard)&&!(c.entry?entryBands:sideboardBands)(f,c.columns.indexOf(col)).some(b=>shelf>=b.bottom+40&&shelf<=b.top-c.thickness-40))throw Error('层板须在储物柜内递增，与抽屉、顶板及相邻层板留出至少 40 mm');last=shelf+c.thickness;}
  }
  return f;
 }
 // Compose geometry before validating, allowing the editor to apply explicit
 // interior overrides in the same atomic operation. All dimensions are mm.
 function scaleStructure(f,next){
  const c=next.cabinet,old=config(f);
  if(backThicknessAvailable(c)&&c.backThickness===undefined&&c.thickness!==old.thickness)c.backThickness=backThickness(old);
  if(c.sideboard){const scale=bodyHeight(next)/bodyHeight(f);if(bodyHeight(next)!==bodyHeight(f))for(const key of ['baseHeight','nicheHeight','displayHeight','fridgeHeight'])c.sideboard[key]=Math.round(c.sideboard[key]*scale);if(next.d!==f.d){if(c.columns.some(col=>col.fridgeBay))c.sideboard.fridgeDepth=(c.sideboard.fridgeDepth??f.d)*next.d/f.d;c.sideboard.lowerDepth*=next.d/f.d;c.sideboard.upperDepth*=next.d/f.d;}}
  if(c.entry){const scale=(bodyHeight(next)-c.plinth)/(bodyHeight(f)-old.plinth);if(Math.abs(scale-1)>1e-12)for(const key of ['shoeHeight','lowerHeight','nicheHeight'])c.entry[key]=Math.round(c.entry[key]*scale);}
  for(const [index,col]of c.columns.entries()){const ratio=(bodyHeight(next)-columnPlinth(c,index)-2*c.thickness)/(bodyHeight(f)-columnPlinth(old,index)-2*old.thickness),divider=col.doorBottom===undefined?-1:col.shelves.findIndex(v=>Math.abs(v+old.thickness-col.doorBottom)<.01);if(Math.abs(ratio-1)>1e-12){col.shelves=col.shelves.map(v=>Math.round(v*ratio));col.drawers=col.drawers.map(v=>({...v,height:Math.round(v.height*ratio)}));}if(col.doorBottom!==undefined)col.doorBottom=divider<0?col.doorBottom*ratio:col.shelves[divider]+c.thickness;}
  return next.w===f.w&&c.thickness===old.thickness?next:scaleWidths(f,next);
 }
 function resize(f,next){if(cornerCabinet(f))return corner().resize(f,next);
  if(componentCabinet(f))return builder().resize(f,next);
  if(f.cabinet?.tiers)return configureTiers({...f,...Object.fromEntries(['cx','cy','rot','flip','resizeAnchor'].filter(k=>Object.hasOwn(next,k)).map(k=>[k,next[k]]))},{w:next.w,h:next.h??height(f),mountHeight:next.mountHeight,...(next.d!==f.d?{lowerDepth:f.cabinet.tiers.lowerDepth*next.d/f.d,upperDepth:f.cabinet.tiers.upperDepth*next.d/f.d}:{})});
  if(f.type==='vanity'&&next.h!==f.h&&next.h!==undefined){next={...next,cabinet:{...config(f),bodyHeight:next.h}};if(f.h===undefined)delete next.h;else next.h=f.h;}
  if(!f.cabinet){if(supported(next))validate({...next,cabinet:config(next)});return next;}
  const sized=scaleStructure(f,{...next,cabinet:JSON.parse(JSON.stringify(next.cabinet??config(f)))});sized.cabinet.columns=sized.cabinet.columns.map((col,i)=>fitDoorLimits(col,section=>doorLimitCount(sized,i,sized.cabinet,section)));return validate(sized);
 }
 // Reuse existing per-leaf/per-lane state; sectioned fronts retain their shared controls.
 function setPartOpening(f,part,value){if(cornerCabinet(f)){if(!Number.isFinite(value)||value<0||value>100)throw Error('开启进度须为0–100%');return corner().setOpening(f,value>0,value/100);}
  if(componentCabinet(f))return builder().motion(f,part,value);
  if(f.cabinet?.tiers){const p=tierParts(f).find(p=>p.key===part.tier);if(!p)throw Error('请选择上柜或下柜部件');return withTier(f,p.key,setPartOpening(p.furniture,{...part,tier:undefined},value));}
  const c=config(f),col=c.columns[part.column];if(!col||!Number.isFinite(value))throw Error('开启参数无效');
  if(part.drawer!==undefined){
   const drawer=col.drawers[part.drawer],count=drawerCount(col),lane=part.lane??0;
   if(!drawer||!Number.isInteger(lane)||lane<0||lane>=count||value<0||value>100)throw Error('抽屉拉出程度须为 0–100%');
   if(count>1||drawer.lanes){drawer.lanes??=Array.from({length:count},(_,i)=>{const state=drawerState(drawer,i);return {open:!!state.open,extension:state.extension??1};});drawer.lanes[lane]={open:value>0,extension:value/100};}
   else{drawer.open=value>0;drawer.extension=value/100;}
  }else{
   const display=part.section==='display',limit=maxDoorAngle(c,col,part.section,part.leaf);
   if(value<0||value>limit)throw Error(`柜门开启角度须为 0–${limit}°`);
   if(display){if(!c.sideboard||displayDoor(col)==='none'||!sideboardDisplayGroups(f).some(group=>group.column===part.column))throw Error('展示柜门不存在');col.displayOpen=value>0;col.displayAngle=value;}
   else if(frontDoor(f,part.column,c)==='none')throw Error('柜门不存在');
   else if(splitDoors(c,col)){if(!['upper','lower'].includes(part.section))throw Error('请选择上柜或下柜门');col.doorSections??={lower:{...doorState(col,'lower')},upper:{...doorState(col,'upper')}};col.doorSections[part.section]={open:value>0,angle:value};}
   else if(c.sideboard){col.doorOpen=value>0;col.doorAngle=value;}
   else{const leaf=part.leaf??0,count=frontLeafCount(f,part.column,c);if(!Number.isInteger(leaf)||leaf<0||leaf>=count)throw Error('柜门门扇不存在');col.doorLeaves=Array.from({length:count},(_,i)=>({...doorLeafState(c,col,i)}));col.doorLeaves[leaf]={open:value>0,angle:value};}
  }
  return validate({...f,cabinet:c});
 }
 function toggle(f,column,drawer,lid=false,lane,section,leaf,tier,componentId){if(cornerCabinet(f))return corner().setOpening(f,!f.cabinet.door.open);
  if(componentCabinet(f)){const B=builder(),part={column,drawer,lid,lane,section,leaf,componentId},{state,limit}=B.motionState(f,part);return B.motion(f,part,state.open?0:limit);}
  if(f.cabinet?.tiers){const p=tierParts(f).find(p=>p.key===tier);if(!p)throw Error('请选择上柜或下柜');return withTier(f,tier,toggle(p.furniture,column,drawer,lid,lane,section,leaf));}
  const c=config(f),col=c.columns[column];if(!col)throw Error('柜体分区不存在');
  if(section==='pegboardHatch'){if(!pegboardHatch(f,column,c))throw Error('检修盖板不存在');const h=col.pegboardHatch;if(h.panels&&leaf!==undefined){if(!Number.isInteger(leaf)||!h.panels[leaf])throw Error('检修盖板分块不存在');h.panels[leaf].open=!h.panels[leaf].open;}else{h.open=!h.open;h.panels?.forEach(p=>p.open=h.open);}}
  else if(section==='display'){if(!c.sideboard||displayDoor(col)==='none'||!sideboardDisplayGroups(f).some(group=>group.column===column))throw Error('玻璃展示柜不存在');col.displayOpen=!col.displayOpen;if(col.displayOpen)col.displayAngle=maxDoorAngle(c,col,'display');}
  else if(['lower','upper'].includes(section)&&splitDoors(c,col)&&drawer===undefined){if(frontDoor(f,column,c)==='none')throw Error('该分区没有柜门');col.doorSections??={lower:{open:col.doorOpen,angle:col.doorAngle??maxDoorAngle(c,col)},upper:{open:col.doorOpen,angle:col.doorAngle??maxDoorAngle(c,col)}};const state=col.doorSections[section];state.open=!state.open;if(state.open)state.angle=maxDoorAngle(c,col);}
  else if(lid){if(col.top!=='drawer')throw Error('此分区没有可开合上盖');col.topOpen=!col.topOpen;}
  else if(drawer===undefined&&leaf!==undefined&&!c.entry&&!c.sideboard)return setPartOpening(f,{column,leaf},doorLeafAngle(c,col,leaf)>0?0:maxDoorAngle(c,col,'storage',leaf));
  else if(drawer===undefined){if(frontDoor(f,column,c)==='none')throw Error('该分区没有柜门');col.doorOpen=!col.doorOpen;if(col.doorOpen)col.doorAngle=maxDoorAngle(c,col);col.doorLeaves?.forEach(state=>{state.open=col.doorOpen;if(state.open)state.angle=maxDoorAngle(c,col);});if(col.doorSections)for(const state of Object.values(col.doorSections)){state.open=col.doorOpen;state.angle=maxDoorAngle(c,col);}}else{const d=col.drawers[drawer];if(!d)throw Error('抽屉不存在');if(lane!==undefined){if(!Number.isInteger(lane)||lane<0||lane>=drawerCount(col))throw Error('抽屉列不存在');if(!d.lanes)d.lanes=Array.from({length:drawerCount(col)},()=>({open:d.open,extension:d.extension??1}));const state=d.lanes[lane];state.open=!state.open;if(state.open&&state.extension===0)state.extension=1;}else{d.open=!d.open;if(d.open&&d.extension===0)d.extension=1;d.lanes?.forEach(v=>{v.open=d.open;if(v.open&&v.extension===0)v.extension=1;});}}
  return validate(f.type==='vanity'?{...f,cabinet:c}:{...f,h:height(f),cabinet:c});
 }
 function specification(f){if(cornerCabinet(f))return corner().specification(f);if(componentCabinet(f))return builder().specification(f);const c=config(f);if(c.tiers){const parts=tierParts(f);return {...c,tiers:{...c.tiers,upper:specification(parts[1].furniture)},columns:specification(parts[0].furniture).columns};}return {...c,columns:c.columns.map(col=>{const {doorAngle,doorLeaves,doorSections,topOpen,displayOpen,displayAngle,...rest}=col;return {...rest,...(col.pegboardHatch?{pegboardHatch:{...col.pegboardHatch,open:false,...(col.pegboardHatch.panels?{panels:col.pegboardHatch.panels.map(p=>({...p,open:false}))}:{})}}:{}),doorOpen:false,drawers:col.drawers.map(d=>{const {extension,lanes,...rest}=d;return {...rest,open:false};})};})};}
 // Derived side openings: only matching, parallel entry cabinets within 20 mm.
 // Plan-local X reverses under mirroring; height remains floor-based.
 function installationBase(f){const P=products();return P.elevationDelta(P.elevationOriginal(f));}
 function nearCabinetSide(f,other,tolerance){
  const angle=((other.rot||0)-(f.rot||0)+540)%360-180;if(Math.abs(angle)>.1)return null;
  const a=(f.rot||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a),x=(other.cx||0)-(f.cx||0),y=(other.cy||0)-(f.cy||0),dx=x*co+y*si;
  return Math.abs(Math.abs(dx)-(f.w+other.w)/2)>tolerance?null:{dx,dy:-x*si+y*co};
 }
 function sideOpenings(f,items=[]){
  if(componentCabinet(f))return [];
  if(!supported(f))return [];const c=config(f),cuts=[],e=c.entry;
  if(e){const bottom=c.plinth+e.shoeHeight+e.lowerHeight;for(const side of ['left','right'])if(e.openSide===side||e.openSide==='both')cuts.push({side,bottom,top:bottom+e.nicheHeight,back:-f.d/2,front:f.d/2});return cuts;}
  for(const other of items){
   if(other===f||f.id&&other.id===f.id||!supported(other))continue;
   const offset=nearCabinetSide(f,other,20);if(!offset)continue;
   const {dx,dy}=offset,oc=config(other),oe=oc.entry;if(!oe)continue;
   const otherSide=dx*(other.flip?-1:1)>0?'left':'right';if(oe.openSide!==otherSide&&oe.openSide!=='both')continue;
   const side=dx*(f.flip?-1:1)>0?'right':'left',col=c.columns[side==='left'?0:c.columns.length-1];if(!col.pegboard)continue;
   const dyBase=installationBase(other)-installationBase(f),base=c.plinth+c.thickness,bottom=Math.max(dyBase+oc.plinth+oe.shoeHeight+oe.lowerHeight,base+col.drawers.reduce((n,v)=>n+v.height,0)),top=Math.min(dyBase+oc.plinth+oe.shoeHeight+oe.lowerHeight+oe.nicheHeight,base+col.doorBottom-c.thickness),back=Math.max(-f.d/2,dy-other.d/2),front=Math.min(f.d/2,dy+other.d/2);
   if(top>bottom&&front-back>=50)cuts.push({side,bottom,top,back,front});
  }return cuts;
 }
 // Exposed connecting side boards belong to the wooden niche, not the doors.
 function joinedSideFinishes(f,items=[]){
  if(componentCabinet(f))return [];
  if(!supported(f))return [];const c=config(f),result=[];
  if(!c.entry){for(const cut of sideOpenings(f,items)){const col=c.columns[cut.side==='left'?0:c.columns.length-1],base=c.plinth+c.thickness;result.push({side:cut.side,bottom:base+col.drawers.reduce((n,v)=>n+v.height,0),top:base+col.doorBottom-c.thickness,gap:0});}return result;}
  const a=(f.rot||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
  for(const other of items){if(other===f||f.id&&other.id===f.id||!supported(other)||!nearCabinetSide(other,f,20))continue;const oc=config(other);if(oc.entry)continue;const openings=sideOpenings(other,[f]);if(!openings.length)continue;const dx=((other.cx||0)-(f.cx||0))*co+((other.cy||0)-(f.cy||0))*si,side=dx*(f.flip?-1:1)>0?'right':'left';
   const col=oc.columns[openings[0].side==='left'?0:oc.columns.length-1],base=oc.plinth+oc.thickness+installationBase(other)-installationBase(f);result.push({side,bottom:base+col.drawers.reduce((n,v)=>n+v.height,0),top:base+col.doorBottom-oc.thickness,gap:Math.max(0,Math.abs(dx)-(f.w+other.w)/2)});
  }return result;
 }
 // Share the pegboard cabinet's side, removing the console's duplicate side.
 // Each module keeps its plan width; the console gains the removed 18 mm inside.
 function sharedSides(f,items=[]){
  if(componentCabinet(f))return [];
  if(!supported(f)||!f.cabinet)return [];const c=config(f),entry=!!c.entry;if(!entry&&c.template!=='entry-pegboard'||c.thickness!==18)return [];
  const result=[];
  for(const other of items){
   if(other===f||f.id&&other.id===f.id||!supported(other)||!other.cabinet||Math.abs(f.d-other.d)>1)continue;
   const offset=nearCabinetSide(f,other,1);if(!offset||Math.abs(offset.dy)>1)continue;
   const {dx}=offset,oc=config(other);if(oc.thickness!==18||(entry?(!!oc.entry||oc.template!=='entry-pegboard'):!oc.entry))continue;
   if(Math.abs(bodyHeight(f)-bodyHeight(other))>1||Math.abs(installationBase(f)-installationBase(other))>1||c.plinth!==oc.plinth)continue;
   const side=dx*(f.flip?-1:1)>0?'right':'left',peerSide=dx*(other.flip?-1:1)>0?'left':'right';if(pegboardParts(f,c)?.[side]===false||pegboardParts(other,oc)?.[peerSide]===false)continue;if(!result.some(v=>v.side===side))result.push({side,owner:!entry});
  }return result;
 }
 function spatialConfig(f){if(cornerCabinet(f))return corner().spatial(f);
  if(componentCabinet(f)){try{return builder().spatial(f);}catch{return {invalid:JSON.parse(JSON.stringify(f.cabinet))};}}
  if(!supported(f)||f.kitchen)return undefined;
  let c;try{c=config(f);if(f.cabinet!==undefined)validate(f);}catch{c={invalid:f.cabinet===undefined?null:JSON.parse(JSON.stringify(f.cabinet))};}
  const scrub=v=>{if(!v||typeof v!=='object')return;for(const key of Object.keys(v)){if(['color','doorColor','finish','surface','appearance','pegboardHoles'].includes(key))delete v[key];else scrub(v[key]);}};scrub(c);if(c.tiers){const parts=tierParts(f);return {tierComponentRule:products().cabinetTiers.version,endPanels:c.endPanels,sideClosures:c.sideClosures,tiers:{height:c.tiers.height,lowerDepth:c.tiers.lowerDepth,upperDepth:c.tiers.upperDepth,lower:spatialConfig(parts[0].furniture),upper:spatialConfig(parts[1].furniture)}};}if(drawerComponentVersion(c))c.drawerComponentRule=drawerComponentVersion(c);if(backComponentVersion(c))c.backComponentRule=backComponentVersion(c);if(hardwareComponentVersion(c))c.hardwareComponentRule=hardwareComponentVersion(c);if(c.columns?.some((col,i)=>col.shelves?.length&&depthLayout(f,i,c)))c.shelfDepthRule='solid-rear-face-v1';c.doorPoseRule='finite-thickness-hinges-v1';if(c.sideboard&&c.columns?.some(col=>col.fridgeBay))c.fridgeUpperFrameRule='reserved-door-band-and-top-joint-v2';if(hangingWardrobe(c))c.hangingRule={...products().wardrobeHanging};return c;
 }
 // Local plan surfaces. An outline (e.g. the fridge bay) does not hide
 // the appliance beneath it. Keep separate rings for stepped assemblies.
 function planSections(f){
  const c=f.cabinet,sections=[];
  const add=(id,left,rear,right,front,inset=0,outlineOnly=false)=>{
   const ring=[[left,rear],[right,rear],[right,front],[left,front]];
   const line=inset>0?{id,a:[left,front-inset],b:[right,front-inset]}:null;
   sections.push({id,ring,line,outlineOnly});
  };
  if(componentCabinet(f)){
   const B=builder();
   for(const ring of B.planExtensions(f))sections.push({ring});
   for(const {box:b,x,z} of B.layout(f))add(b.id,x-b.w/2,z-b.d/2,x+b.w/2,z+b.d/2);
   for(const p of B.trimParts(f))add(p.componentId,p.x-p.w/2,p.z-p.d/2,p.x+p.w/2,p.z+p.d/2);
   for(const p of B.foldParts(f))sections.push({ring:p.poly});
   return {sections,lines:B.carcassFronts(f)};
  }
  if(c.sideboard){
   const t=c.thickness;
   layout(f).forEach((bay,i)=>{
    for(const key of c.columns[i].fridgeBay?['fridge']:['lower','upper']){
     const pos=sideboardPosition(f,key,c);
     add(key+i,bay.left-t,pos.rear,bay.left+bay.width+t,pos.front,t,key==='fridge');
    }
   });
  }else if(c.template==='entry-pegboard'&&assemblyBounds(f)){
   const b=assemblyBounds(f);
   if(b)add('pegboard',b.left,b.back,b.right,b.front);
  }else if(c.tiers){
   for(const {key,x,z,furniture:g} of tierParts(f)){
    for(const {id,ring,line} of planSections(g).sections){
     const [[l,r],,[u,v]]=ring;
     add(key+id,x+l,z+r,x+u,z+v,line?v-line.a[1]:0);
    }
   }
   const ends=endPanels(c);
   for(const side of ['left','right'])if(ends[side]){
    const left=side==='left'?-f.w/2:f.w/2-ends[side];
    add(side,left,-f.d/2,left+ends[side],f.d/2);
   }
  }else{
   const inset=f.d-carcassFrame(f,c).bodyDepth;
   if(c.boxConstruction==='independent'){
    assemblyLayout(f,c).boxes.forEach((b,i)=>add('body'+i,b.left,-f.d/2,b.left+b.width,f.d/2,inset));
    const ends=endPanels(c);
    if(ends.left)add('left',-f.w/2,-f.d/2,-f.w/2+ends.left,f.d/2);
    if(ends.right)add('right',f.w/2-ends.right,-f.d/2,f.w/2,f.d/2);
   }else add('body',-f.w/2,-f.d/2,f.w/2,f.d/2,inset);
  }
  for(const p of sideClosureParts(f,c))add(p.side,p.x-p.w/2,p.z-p.d/2,p.x+p.w/2,p.z+p.d/2);
  return {sections,lines:sections.flatMap(p=>p.line?[p.line]:[])};
 }
 const api={planSections,fridgeBay,drawerMotionRules:()=>products().cabinetBuilder.linear,backComponentVersion,backPanelPart,depthSections,drawerDepthLayout,backThicknessAvailable,backThickness,depthLayout,entryLowerDoorDrop,entryLowerDoorDropLimit,entryLowerDoorBounds,entryShoeShelf,frontColor,stackedBoxesAvailable,setStackedBoxes,shelfThickness,sideClosureColor,sideClosureAvailable,sideClosures,setSideClosures,sideClosureParts,sideClosureOutline,hangingWardrobe,hangingLayout,topClosureAvailable,topClosureParts,boxJoints,boxRanges,setBoxJoints,topClosure,bodyHeight,topDoorLimit,setTopClosure,constructionAvailable,setConstruction,boxParts,endPanels,structureWidth,pegboardHatchEnvelope,pegboardHatches,pegboardHatchAlignments,editPegboardHatchMargin,pegboardHatchAlignment,pegboardHatchPadding,setPegboardHatchMode,normalizePegboardHatches,pegboardAutoChecks,pegboardHoles,pegboardBoxCandidates,fitPegboardHatch,defaultPegboardHatch,pegboardRegion,pegboardHatch,movablePegboard,purePegboard,pegboardPlacement,assemblyBounds,resizeAssembly,pegboardParts,spatialConfig,palette,types,templates,supported,defaultId,preset,config,height,frontHeight,kitchenOverlay,doorOverlay,fullOverlay,frontSpan,frontInset,doorWidthRules,doorLeafSpan,frontWidths,validateDoorWidths,setDoorWidth,frontDoor,autoDoorCount,frontLeafCount,rightDoorHinge,doorPairing,doorPairingOptions,doorLayout,fitDoorLayout,validateDoorLayout,editDoorLayout,configureDoorLayout,doorLayoutModes,singleDoorLeaf,doorSingleHinge,widths,layout,scaleWidths,setColumnWidth,autoDoors,mergeDoors,fitDoorLimits,doorLimitCount,inheritedDoorLimit,withDoorLimit,validateDoorLimits,maxDoorAngle,doorAngle,doorState,doorLeafState,doorLeafAngle,splitDoors,drawerCount,drawerState,withDrawerColumns,entryBands,sideboardBands,sideboardDisplayGroups,configureHoodBay,hoodBayCeiling,setHoodSideGap,hoodBay,hoodBayFit,centerHoodInBay,setSideboardDrawerHeight,setSideboardFridgeDepth,fridgeFitsBay,fridgeBayFit,centerFridgeInBay,shelfLimits,moveShelf,shelfClearances,editShelfClearance,moveDivider,spaces,snapShelf,editStructure,openingZones,placeOpening,convexHull,shiftOpening,openingIntersects,validate,resize,setPartOpening,toggle,specification,sideOpenings,joinedSideFinishes,sharedSides,doorOptions,verticalDoor,doorPose,validateDoorSettings,displayDoor,displayAngle};
 Object.assign(api,{sideboardPosition,plinthPart,bottomParts,localStructureAvailable,hasLocalPlinth,boxPlinth,setBoxPlinth,setBottomPanel,shelfInsetAvailable,shelfInset,shelfDepthLayout,shelfPart,setShelfInset,replaceShelves,tiersAvailable,tierParts,createTiers,configureTiers,withTier,boxTopology,assemblyLayout,drawerBoxParts,drawerComponentVersion,carcassFrame,hardwareComponentVersion,editModules,structuralBoards,editStructuralBoard,moduleLayout,moduleWidths,moduleWidthLimits,adjustModuleWidth,withDoorSetting,templateGroups,templateType,adjustColumnWidth,repartition,fitDoors,scaleStructure,upgradeDesign});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishCabinet=api;
})(typeof globalThis!=='undefined'?globalThis:this);
