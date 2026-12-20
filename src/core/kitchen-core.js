/* Kitchen assemblies and countertop attachments, millimetres; no app state. */
(function(root){
'use strict';
const roles={door:'门柜',drawer:'抽屉柜',sink:'水槽柜',hob:'灶台柜',empty:'设备空位'};
const isWall=f=>f?.type==='kitchenwall';
const tallRules=()=>sinkProducts().definition('counter').kitchenTall;
const moduleMountHeight=(f,m)=>m.cabinetPlacement?.independent?m.cabinetPlacement.mountHeight??0:0;
const moduleHeight=(f,m)=>m.cabinetPlacement?.independent&&m.structure?.cabinet?.version===2?m.structure.h:m.role==='tall'?(m.height??tallRules().defaultHeight):f.kitchen.baseHeight;
const bodyHeight=f=>Math.max(f.kitchen.baseHeight,...[...f.kitchen.modules,...(f.kitchen.endExtensions||[])].filter(m=>m.cabinetPlacement?.enabled!==false).map(m=>moduleMountHeight(f,m)+moduleHeight(f,m)));
const overallHeight=f=>Math.max(f.kitchen.baseHeight+(hasCountertop(f)?f.kitchen.thickness:0),bodyHeight(f));
const plinthRules=()=>{const R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);return R.definition('counter').kitchenPlinth;};
const plinth=f=>isWall(f)||f.kitchen?.laundry?.floorOpen?0:f.kitchen?.plinth??plinthRules().default;
const baseElevation=f=>isWall(f)?(root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null)).value(f,'mountHeight'):(root.FurnishProducts||require('./product-rules.js')).elevationDelta(f);
const moduleRoles=f=>isWall(f)?{door:'门柜',drawer:'抽屉柜',empty:'预留空位',custom:'保留内部结构'}:isLaundry(f)?{...roles,open:'开放格'}:{...roles,tall:tallRules().label};
const isLaundry=f=>f?.type==='counter'&&!!f.kitchen?.laundry;
const hasCountertop=f=>!isWall(f)&&f.kitchen?.laundry?.countertop!==false;
const laundryRules=()=>sinkProducts().definition('counter').laundry;
function laundryPreset(){const r=laundryRules();return {version:1,shape:'straight',depth:r.depth,baseHeight:r.baseHeight,thickness:r.thickness,laundry:{countertop:true},modules:[{run:0,width:r.width-r.bayWidth,role:'sink'},{run:0,width:r.bayWidth,role:'empty'}]};}
function catalogSpec(item){if(item[10]==='vessel-sink')return {sinkStyle:'vessel',sinkBowlHeight:sinkProducts().value({type:'ksink'},'sinkBowlHeight')};return ['laundry','laundry-left'].includes(item[10])?{kitchen:laundryPreset(),flip:item[10]==='laundry-left'}:{};}
const isLaundryAreaItem=item=>['laundry-area-left','laundry-area-right'].includes(item?.[10]);
// An assembly is persisted inside its cabinet, not as a furniture group.
function laundryBase(f){const next=clone(f);delete next.kitchen.laundry.assembly;delete next.kitchen.laundry.appliance;return next;}
function assemblyConfig(f,create=false){const host=isLaundry(f)?f.kitchen.laundry:f.kitchen;if(!host)return {};if(create)return host.assembly??={};return host.assembly??{};}
function assemblyCorners(f,p){const Corner=root.FurnishCornerCabinet||require('./corner-cabinet-core.js');if(Corner.is(p)){const [x,y]=local(f,p.cx,p.cy),a=(f.flip?-1:1)*((p.rot||0)-(f.rot||0))*Math.PI/180;return Corner.outline(p).map(([u,v])=>[x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a)]);}const [x,y]=local(f,p.cx,p.cy),angle=(f.flip?-1:1)*((p.rot||0)-(f.rot||0))*Math.PI/180;return [[-p.w/2,-p.d/2],[p.w/2,-p.d/2],[p.w/2,p.d/2],[-p.w/2,p.d/2]].map(([a,b])=>[x+a*Math.cos(angle)-b*Math.sin(angle),y+a*Math.sin(angle)+b*Math.cos(angle)]);}
function laundryParts(f,{includeDisabled=false}={}){
 const a=assemblyConfig(f);
 return Object.keys(a).filter(key=>['upper','open','sink'].includes(key)||/^cabinet[0-9]+$/.test(key)).flatMap(key=>{const s=a[key];if(!s||s.enabled===false&&!includeDisabled)return [];const slot=key==='sink'?layout(laundryBase(f)).find(m=>m.index===s.module):null,[cx,cy]=world(f,(slot?.x??0)+(s.x??0),(slot?.y??0)+(s.y??0)),part={...clone(s),name:s.name??({upper:'吊柜',open:'开放柜',sink:'水槽'}[key]??('独立柜箱 '+key.slice(7))),id:f.id+':'+key,type:key==='sink'?'ksink':[2,3].includes(s.cabinet?.version)?'cabinet':'kitchenwall',color:s.color??f.color,w:s.w??f.w,cx,cy,rot:((f.rot||0)+(f.flip?-(s.rot??0):s.rot??0)+360)%360,flip:!!f.flip};delete part.x;delete part.y;delete part.enabled;
 if(key==='sink'){part.counterLink={hostId:f.id,module:s.module,offset:{x:s.x??0,y:s.y??0}};part.counterElevation=f.kitchen.baseHeight+f.kitchen.thickness+baseElevation(f);delete part.module;}else{part.mountHeight=(part.mountHeight??0)+baseElevation(f);if(part.cabinet&&part.cabinet.backThickness===undefined&&f.kitchen.backThickness!==undefined&&cabinet().backThicknessAvailable(part.cabinet))part.cabinet.backThickness=f.kitchen.backThickness;}return [{key,furniture:part}];});
}
// Front strips stored in an embedded custom cabinet retain their own geometry
// in the parent's plan drawing and collision broad phase as well as in 3D.
function hasSideClosures(f){return !!(f.kitchen?.modules?.some(m=>m.structure?.cabinet?.sideClosures)||Object.values(f.kitchen?.laundry?.assembly||{}).some(p=>p.cabinet?.sideClosures));}
function sideClosureParts(f){
 if(!hasSideClosures(f))return [];
 const C=cabinet(),out=[];
 const add=(part,x,y,rotation,key)=>{const a=rotation*Math.PI/180,c=C.config(part);for(const p of C.sideClosureParts(part,c)){const points=[[p.x-p.w/2,p.z-p.d/2],[p.x+p.w/2,p.z-p.d/2],[p.x+p.w/2,p.z+p.d/2],[p.x-p.w/2,p.z+p.d/2]];out.push({...p,key,poly:points.map(([u,v])=>[x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a)]),color:C.sideClosureColor(part,p.column,c)});}};
 if(f.kitchen?.modules?.some(m=>m.structure?.cabinet?.sideClosures))for(const m of cabinetLayout(f))if(m.structure?.cabinet?.sideClosures)add(moduleFurniture(f,m),m.x,m.y,m.rot,'module:'+m.index);
 if(Object.values(f.kitchen?.laundry?.assembly||{}).some(p=>p.cabinet?.sideClosures))for(const {key,furniture:part} of laundryParts(f))if(part.cabinet?.sideClosures){const [x,y]=local(f,part.cx,part.cy);add(part,x,y,0,'laundry:'+key);}
 return out;
}
function alignLaundryBack(f){
 if(!isLaundry(f)||!f.kitchen.laundry.assembly)throw Error('请选择整体洗衣柜');
 if(f.locked)throw Error('柜体已锁定');
 const next=clone(f);for(const key of ['upper','open']){const part=next.kitchen.laundry.assembly[key];if(part)part.y=(part.d-next.d)/2;}
 return configure(next,next.kitchen);
}
function laundrySideBoards(f){
 const s=f.kitchen?.laundry?.sidePanels;if(!s)return [];return layout(f).filter(m=>m.role==='empty').flatMap(m=>[['left',-1],['right',1]].flatMap(([side,sign])=>s[side]&&Math.abs(m.x+sign*m.width/2-sign*f.w/2)<.01?[{side,x:sign*(f.w/2-s.thickness/2),y:m.y,w:s.thickness,d:runDepth(f,m.run),bottom:0,top:f.kitchen.baseHeight}]:[]));
}
// Close the two newly exposed rear-notch faces, inside the remaining carcass.
function laundryNotchBoards(f){
 const n=f.kitchen?.laundry?.notch;if(!n)return [];
 const sign=n.side==='left'?-1:1,edge=sign*(f.w/2-n.width),back=-f.d/2,boards=[];
 for(const m of cabinetLayout(f).filter(m=>m.role!=='empty')){
  const saved=moduleFurniture(f,m).cabinet,config=saved.version===2?{thickness:saved.boxes[0].thickness,backThickness:saved.boxes[0].backThickness}:saved,t=config.thickness,bt=cabinet().backThickness(config),bottom=moduleMountHeight(f,m)+(f.kitchen.laundry.floorOpen&&m.role==='sink'?0:plinth(f)),top=moduleMountHeight(f,m)+moduleHeight(f,m);
  const left=m.x-m.width/2,right=m.x+m.width/2,rear=m.y-(m.depth??f.kitchen.depth)/2,front=m.y+(m.depth??f.kitchen.depth)/2;
  const x1=Math.max(left,n.side==='left'?-f.w/2:edge),x2=Math.min(right,n.side==='left'?edge:f.w/2),y=back+n.depth;
  if(x2>x1&&y>=rear&&y+bt<=front){const panel=cabinet().backPanelPart({d:0},{w:x2-x1,h:top-bottom,rear:y,bottom},config);if(panel)boards.push({partId:"notch:"+m.index+"/rear",x:(x1+x2)/2,y:panel.z,w:panel.w,d:panel.d,bottom,top});}
  const y1=Math.max(rear,back),y2=Math.min(front,y+bt),x=edge-sign*t/2;
  if(y2>y1&&x-t/2>=left-.01&&x+t/2<=right+.01)boards.push({partId:"notch:"+m.index+"/side",x,y:(y1+y2)/2,w:t,d:y2-y1,bottom,top});
 }
 return boards;
}
function laundryBay(f,m){const boards=laundrySideBoards(f).filter(b=>Math.abs(b.x-m.x)<m.width/2),left=boards.filter(b=>b.x<m.x).reduce((n,b)=>n+b.w,0),right=boards.filter(b=>b.x>m.x).reduce((n,b)=>n+b.w,0);return {...m,width:m.width-left-right,x:m.x+(left-right)/2};}
function laundryHeight(f){return Math.max(overallHeight(f),...laundryParts(f).map(({key,furniture:p})=>key==='sink'?sinkProducts().vertical(p).top:p.mountHeight+p.h));}
function integrateLaundryArea(list,id){
 const result=clone(list),f=result.find(f=>f.id===id);if(!isLaundry(f))throw Error('请选择洗衣机柜');if(f.kitchen.laundry.assembly)return result;
 const members=result.filter(g=>g.groupId&&g.groupId===f.groupId),sink=members.find(g=>g.counterLink?.hostId===id&&g.type==='ksink'),walls=members.filter(g=>g.type==='kitchenwall'&&g.cabinet),washer=members.find(g=>sinkProducts().definition(g)?.laundryKind==='washer');
 if(!sink||walls.length!==2||!washer||members.length!==5||members.some(g=>g.locked||Math.abs((g.rot||0)-(f.rot||0))>.001||!!g.flip!==!!f.flip))throw Error('需要未锁定的完整旧洗衣区才能转换');
 const assembly={};for(const [key,p] of [['sink',sink],...walls.map(g=>[g.cabinet.columns.every(c=>c.door==='none')?'open':'upper',g])]){const [x,y]=local(f,p.cx,p.cy),s={d:p.d,x:x||0,y:y||0,color:p.color};if(p.w!==f.w||key==='sink')s.w=p.w;if(key==='sink'){s.module=p.counterLink.module;const slot=layout(f)[s.module];s.x-=slot.x;s.y-=slot.y;if(p.sinkNotch)s.sinkNotch=clone(p.sinkNotch);if(p.sinkDrain!==undefined)s.sinkDrain=p.sinkDrain;}else Object.assign(s,{h:p.h,mountHeight:p.mountHeight,cabinet:clone(p.cabinet)});assembly[key]=s;}
 if(!assembly.upper||!assembly.open)throw Error('旧洗衣区的吊柜和开放格结构不完整');
 Object.assign(f.kitchen.laundry,{appliance:{w:washer.w,d:washer.d,h:sinkProducts().height(washer),mountHeight:sinkProducts().value(washer,'mountHeight')},assembly,floorOpen:true,sidePanels:{left:true,right:true,thickness:laundryRules().sideThickness}});f.name='完整阳台洗衣柜';delete f.groupId;delete washer.groupId;washer.laundryHostId=id;
 const remove=new Set([sink.id,...walls.map(g=>g.id)]),next=result.filter(g=>!remove.has(g.id));normalize(next);validateList(next);return next;
}
function createLaundryCabinet(source,makeId,side='left'){return integrateLaundryArea(createLaundryArea(source,makeId,makeId(),side),source.id);}
function createLaundryArea(source,makeId,groupId,side='left'){
 if(typeof makeId!=='function'||!['left','right'].includes(side)||![source.cx,source.cy].every(Number.isFinite))throw Error('洗衣区模板输入无效');sinkProducts().validateField({},'groupId',groupId);
 const r=laundryRules(),a=r.area,C=cabinet(),base=configure({...source,type:'counter',flip:false,name:'洗衣机柜 · 水槽与设备空位'},{...laundryPreset(),laundry:{countertop:true,notch:{side:'left',width:a.notch,depth:a.notch}}});
 delete base.flip;
 const washer=centerLaundryInBay(base,{id:makeId(),name:'洗衣机',type:'washer',cx:base.cx,cy:base.cy,w:600,d:600,h:sinkProducts().height({type:'washer'}),...sinkProducts().initial({type:'washer'}),rot:base.rot||0,color:'#f3f4f1'},1);
 const sink=attach({id:makeId(),name:'阳台定制水槽（可设异形缺角）',type:'ksink',cx:base.cx,cy:base.cy,w:a.sinkWidth,d:a.sinkDepth,rot:base.rot||0,color:'#ebe9e3',sinkNotch:{side:'left',width:a.notch,depth:a.notch}},base,0);
 const wall=(name,depth,height,bottom,count,door,color)=>{const [cx,cy]=world(base,0,-base.d/2+a.serviceGap+depth/2);const f={id:makeId(),type:'kitchenwall',name,w:base.w,d:depth,h:height,mountHeight:bottom,cx,cy,rot:base.rot||0,color,cabinet:{...C.preset('wall').cabinet,plinth:0,doorOverlay:'full',columns:Array.from({length:count},()=>({door,doorOpen:false,handle:'none',shelves:[],drawers:[]}))}};C.validate(f);return f;};
 let items=[base,washer,sink,wall('阳台封闭吊柜',a.upperDepth,a.upperHeight,a.upperBottom,4,'left','#f3f1ec'),wall('阳台双开放格',a.openDepth,a.openHeight,a.openBottom,2,'none','#bc936b')];
 items.forEach(f=>f.groupId=groupId);normalize(items);if(side==='left')items=switchLaundrySides(items,base.id);items.forEach(f=>sinkProducts().validate(f));return items;
}
function setLaundryDoors(list,id,open){
 if(typeof open!=='boolean')throw Error('柜门开合状态无效');const host=list.find(f=>f.id===id);if(!isLaundry(host))throw Error('请选择洗衣机柜');
 const C=cabinet(),targets=list.filter(f=>(f.id===id||host.groupId&&f.groupId===host.groupId)&&(f.kitchen||C.supported(f)));
 if(targets.some(f=>f.locked))throw Error('柜体已锁定，请先解锁');const ids=new Set(targets.map(f=>f.id));
 return list.map(f=>{if(!ids.has(f.id))return f;let next=clone(f);if(next.kitchen){for(const m of cabinetLayout(next))if(m.structure?.cabinet?.version===2)next=toggle(next,m.index,undefined,open);else if(m.role!=='empty'&&m.role!=='drawer'&&moduleDoor(next,m)!=='none')next=toggle(next,m.index,undefined,open);for(const {key,furniture:p} of laundryParts(next).filter(p=>p.key!=='sink')){if(p.cabinet?.version===3){if(p.cabinet.door.enabled)assemblyConfig(next,true)[key].cabinet=(root.FurnishCornerCabinet||require('./corner-cabinet-core.js')).setOpening(p,open).cabinet;continue;}if(p.cabinet?.version===2){assemblyConfig(next,true)[key].cabinet=(root.FurnishCabinetBuilder||require('./cabinet-builder-core.js')).setOpening(p,open).cabinet;continue;}const config=C.config(p);for(const col of config.columns){col.doorOpen=col.door!=='none'&&open;col.doorAngle=col.doorOpen?C.maxDoorAngle(config,col):0;col.doorLeaves?.forEach(leaf=>{leaf.open=col.doorOpen;leaf.angle=col.doorAngle;});}assemblyConfig(next,true)[key].cabinet=config;}return next;}
 if(next.cabinet?.version===3)return next.cabinet.door.enabled?(root.FurnishCornerCabinet||require('./corner-cabinet-core.js')).setOpening(next,open):next;const c=C.config(next);c.columns.forEach((col,i)=>{if(C.frontDoor(next,i,c)==='none')return;col.doorOpen=open;col.doorAngle=open?C.maxDoorAngle(c,col):0;col.doorLeaves?.forEach(leaf=>{leaf.open=open;leaf.angle=col.doorAngle;});if(col.doorSections)Object.values(col.doorSections).forEach(section=>{section.open=open;section.angle=col.doorAngle;});});next.cabinet=c;return C.validate(next);});
}
function laundrySide(f){const bay=isLaundry(f)&&layout(f).find(m=>m.role==='empty');return bay?(bay.x*(f.flip?-1:1)<0?'left':'right'):null;}
// Reflect the host, attached devices, fitted laundry appliances and explicit group together.
function switchLaundrySides(list,id){
 const host=list.find(f=>f.id===id);if(!isLaundry(host))throw Error('请选择洗衣机柜');validate(host);
 const bays=layout(host).filter(m=>m.role==='empty'),R=sinkProducts();
 const inBay=f=>{
  if(!sinkProducts().family(f,'laundry')||f.obj)return false;
  const bottom=R.value(f,'mountHeight'),h=R.height(f);if(![f.cx,f.cy,f.w,f.d,bottom,h].every(Number.isFinite)||f.w<=0||f.d<=0||h<=0||bottom<0||hasCountertop(host)&&bottom+h>host.kitchen.baseHeight+baseElevation(host)-dropHeight(host)+1e-6)return false;
  const points=[[-f.w/2,-f.d/2],[f.w/2,-f.d/2],[f.w/2,f.d/2],[-f.w/2,f.d/2]].map(p=>local(host,...world(f,...p)));
  return bays.some(b=>points.every(([x,y])=>x>=b.x-b.width/2-1e-6&&x<=b.x+b.width/2+1e-6&&y>=b.y-runDepth(host,b.run)/2-1e-6&&y<=b.y+runDepth(host,b.run)/2+1e-6));
 };
 const moving=new Set(list.filter(f=>f.id===id||f.counterLink?.hostId===id||host.groupId&&f.groupId===host.groupId||f.laundryHostId===id||inBay(f)).map(f=>f.id));
 if(list.some(f=>moving.has(f.id)&&f.locked))throw Error('柜体或随同切换的设备／组成员已锁定，请先解锁');
 return list.map(f=>{if(!moving.has(f.id))return f;const next=clone(f),[x,y]=local(host,f.cx,f.cy),[cx,cy]=world(host,-x,y);next.cx=cx;next.cy=cy;next.rot=((2*(host.rot||0)-(f.rot||0))%360+360)%360;if(f.flip)delete next.flip;else next.flip=true;return next;});
}

function notchedRing(w,d,n){const x=-w/2,y=-d/2;if(!n)return [[x,y],[x+w,y],[x+w,y+d],[x,y+d]];return n.side==='left'?[[x+n.width,y],[x+w,y],[x+w,y+d],[x,y+d],[x,y+n.depth],[x+n.width,y+n.depth]]:[[x,y],[x+w-n.width,y],[x+w-n.width,y+n.depth],[x+w,y+n.depth],[x+w,y+d],[x,y+d]];}
function laundryCut(f){const n=f.kitchen?.laundry?.notch;if(!n)return [];const x=n.side==='left'?-f.w/2:f.w/2-n.width,y=-f.d/2;return [[x,y],[x+n.width,y],[x+n.width,y+n.depth],[x,y+n.depth]];}
function centerLaundryInBay(host,device,index){
 if(host.locked||device.locked)throw Error('请先解锁柜体与设备');
 if(!isLaundry(host)||!sinkProducts().supportsAction(device,'alignLaundryBay'))throw Error('请选择洗衣机柜和洗烘设备');validate(host);
 const raw=layout(host).find(m=>m.index===index&&m.role==='empty'),m=raw&&laundryBay(host,raw);if(!m)throw Error('请选择设备空位');
 const R=sinkProducts(),h=R.height(device),bottom=R.value(device,'mountHeight');
 if(![device.w,device.d,h,bottom].every(Number.isFinite)||device.w>m.width||device.d>runDepth(host,m.run)||bottom<0||hasCountertop(host)&&bottom+h>host.kitchen.baseHeight+baseElevation(host)-dropHeight(host))throw Error('洗烘设备超出空位净宽、净深或台面下净高');
 const [cx,cy]=world(host,m.x,m.y+(runDepth(host,m.run)-device.d)/2),next={...device,cx,cy,rot:host.rot||0,flip:!!host.flip};
 const cut=laundryCut(host);if(cut.length){const p=local(host,cx,cy),n=host.kitchen.laundry.notch,x=cut[0][0];if(p[0]+device.w/2>x&&p[0]-device.w/2<x+n.width&&p[1]-device.d/2<-host.d/2+n.depth)throw Error('设备与管道缺角相交');}
 return next;
}
const edgeStyles={plain:'单板无下挂',square:'直角下挂',reverse:'反收下挂',bevel:'45°斜切下挂'};
const cornerSide=f=>f.kitchen.corner??'left';
const counterDepth=f=>isWall(f)?f.kitchen.depth:f.kitchen.counterDepth??f.kitchen.depth;
const runDepth=(f,run)=>f.kitchen.shape==='U'?(f.kitchen.runDepths?.[run]??f.kitchen.depth):f.kitchen.depth;
const runCounterDepth=(f,run)=>runDepth(f,run)+counterDepth(f)-f.kitchen.depth;
const outerResizable=f=>!!f?.kitchen&&(isLaundry(f)?!!laundryRules().outerResize:!!shapeRules(f)?.outerResize);
const shapeRules=f=>{const R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);return (R.definition(f)??R.definition('counter')).kitchenShapes?.[f.kitchen.shape];};
const runs=f=>shapeRules(f)?.runs??[];
const endRuns=f=>shapeRules(f)?.ends??[];
const runName=(f,run)=>run===0?'主边':run===2?'回折边':f.kitchen.shape==='U'?'连接边':'转角边';
const runNormal=m=>m.rot===180?[0,-1]:m.rot===90?[-1,0]:m.rot===270?[1,0]:[0,1];
const runLength=(f,run)=>f.kitchen.modules.filter(m=>m.run===run).reduce((sum,m)=>sum+m.width,0);
const extension=(f,run)=>f.kitchen.endExtensions?.find(e=>e.run===run)??{run,length:0,depth:runCounterDepth(f,run)};
// The two open arms may have independent lengths; extensions belong to their free ends.
function dimensions(f){
 const k=f.kitchen,sum=run=>runLength(f,run);
 if(k.shape==='U')return {w:runDepth(f,1)+Math.max(sum(0)+extension(f,0).length,sum(2)+extension(f,2).length),d:runDepth(f,0)+runDepth(f,2)+sum(1)};
 return {w:sum(0)+(k.shape==='L'?k.depth:0)+extension(f,0).length,d:k.shape==='L'?k.depth+sum(1)+extension(f,1).length:counterDepth(f)};
}
function bodyBounds(f){const right=f.kitchen.shape!=='straight'&&cornerSide(f)==='right';if(f.kitchen.shape==='U')return {x:-f.w/2,y:-f.d/2,w:f.w,d:f.d,right};const w=f.w-extension(f,0).length,d=f.d-(f.kitchen.shape==='L'?extension(f,1).length:0);return {x:-f.w/2+(right?extension(f,0).length:0),y:-f.d/2,w,d,right};}
const edgeStyle=f=>f.kitchen.edgeStyle??'plain';
const dropHeight=f=>!isWall(f)&&['square','reverse'].includes(edgeStyle(f))?(f.kitchen.dropHeight??20):0;
const clone=v=>JSON.parse(JSON.stringify(v));
const cabinet=()=>root.FurnishCabinet||(typeof require==='function'?require('./cabinet-core.js'):null);
const avoidanceRules=()=>{const R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);return R.definition({type:'counter'}).avoidance;};
const partitionRules=()=>{const R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);return R.definition({type:'counter'}).cornerPartitions;};
const depthRules=()=>{const R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);return R.definition({type:'counter'}).kitchenDepth;};
const endResizeRules=()=>{const R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);return R.definition({type:'counter'}).endResize;};
const drawerRules=f=>{
 const R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null),r=(R.definition(f??'counter')??R.definition('counter')).drawerTiers;
 const p=isWall(f)?0:f?.kitchen?.plinth??plinthRules().default;
 // Keep the exact historical three-box geometry at the historical base height.
 return {...r,plinth:p,legacyOffset:r.legacyOffset+p-r.plinth};
};
const drawerSpan=f=>f.kitchen.baseHeight-dropHeight(f)-drawerRules(f).plinth;
const drawerStyle=m=>m.drawerStyle??'standard';
const drawerStyleRule=(f,m)=>drawerRules(f).styles?.[drawerStyle(m)];
const drawerMinimum=(f,m,tier)=>drawerStyleRule(f,m)?.minHeights?.[tier]??drawerRules(f).minHeight;
const drawerLabel=(m,tier)=>drawerStyle(m)==='dish-basket'?['下外抽 · 底层篮','上外抽 · 中层篮','顶层内抽'][tier]:`抽屉 ${tier+1}`;
function setDrawerStyle(f,index,style){
 if(f.locked)throw Error('请先解锁厨房');const m=f.kitchen.modules[index],rule=drawerRules(f).styles?.[style];if(m?.role!=='drawer'||!rule)throw Error('该模块不支持此抽屉样式');if(style===drawerStyle(m))return clone(f);
 const k=clone(f.kitchen),target=k.modules[index];if(style==='standard')delete target.drawerStyle;else target.drawerStyle=style;
 if(rule.minHeights){const values=drawerHeights(f,m),min=rule.minHeights;if(drawerSpan(f)<min.reduce((a,b)=>a+b,0))throw Error('碗碟篮可分配高度至少 620 mm');target.drawerHeights=values.length===min.length&&values.every((v,i)=>v>=min[i])?values:[drawerSpan(f)-min[1]-min[2],min[1],min[2]];}
 delete target.drawerOpen;delete target.drawerExtensions;return configure(f,k);
}
function drawerHeights(f,m){
 if(m.role!=='drawer')return [];if(m.drawerHeights!==undefined)return clone(m.drawerHeights);
 const min=drawerStyleRule(f,m)?.minHeights;if(min)return [drawerSpan(f)-min[1]-min[2],min[1],min[2]];
 const r=drawerRules(f),height=Math.max(r.legacyMin,(f.kitchen.baseHeight-dropHeight(f)-r.legacyOffset)/r.defaultCount),values=Array(r.defaultCount).fill(height);values[0]+=r.board;values[values.length-1]=drawerSpan(f)-values.slice(0,-1).reduce((a,b)=>a+b,0);return values;
}
function drawerExtension(m,tier){return m.drawerOpen?.[tier]?(m.drawerExtensions?.[tier]??1):0;}
function setDrawerExtension(f,index,tier,percent){
 if(f.kitchen?.modules[index]?.role!=='drawer')throw Error('请选择有效抽屉');
 if(!Number.isFinite(percent)||percent<0||percent>100)throw Error('抽屉拉出程度须为 0–100%');
 const next=toggle(f,index,tier,percent>0),m=next.kitchen.modules[index];
 m.drawerExtensions=Array.from({length:drawerHeights(next,m).length},(_,i)=>m.drawerExtensions?.[i]??1);m.drawerExtensions[tier]=percent/100;return validate(next);
}
function validateDrawers(f,m){
 const r=drawerRules(f),values=m.drawerHeights;
 if(m.drawerExtensions!==undefined&&(m.role!=='drawer'||!Array.isArray(m.drawerExtensions)||m.drawerExtensions.length!==drawerHeights(f,m).length||Array.from(m.drawerExtensions).some(v=>!Number.isFinite(v)||v<0||v>1)))throw Error('抽屉拉出比例须为各层 0–1 数组');
 for(const key of ['finish','handle','doorColor'])if(m[key]!==undefined){if(['empty','custom'].includes(m.role))throw Error('此模块请在内部结构设置面板外观');cabinet().withDoorSetting({},key,m[key]);}
 if(m.drawerStyle!==undefined&&(m.role!=='drawer'||!Object.hasOwn(r.styles??{},m.drawerStyle)))throw Error('抽屉样式无效或不适用于该模块');
 const rule=drawerStyleRule(f,m);if(rule?.minHeights){const v=drawerHeights(f,m);if(v.length!==rule.minHeights.length||v.some((h,i)=>!Number.isFinite(h)||h<rule.minHeights[i]))throw Error('碗碟篮须为三层，自下而上至少 300、220、100 mm');if(m.drawerOpen?.[rule.hiddenTier]&&!m.drawerOpen?.[rule.outerTier])throw Error('请先拉出上外抽，再拉出顶层内抽');}
 if(values!==undefined&&(m.role!=='drawer'||!Array.isArray(values)||values.length<r.minCount||values.length>r.maxCount||Array.from(values).some(v=>!Number.isFinite(v)||v<r.minHeight)||Math.abs(values.reduce((a,b)=>a+b,0)-drawerSpan(f))>.01))throw Error(`抽屉须为 ${r.minCount}–${r.maxCount} 层，每层至少 ${r.minHeight} mm，层高合计须等于可分配高度 ${drawerSpan(f)} mm`);
}
function setDrawerCount(f,index,count,{equal=false}={}){
 if(drawerStyleRule(f,f.kitchen.modules[index]??{})?.minHeights)throw Error('碗碟篮固定三层，请切换普通抽屉后调整层数');
 if(f.locked)throw Error('请先解锁厨房');const m=f.kitchen.modules[index],r=drawerRules(f);if(m?.role!=='drawer'||!Number.isInteger(count)||count<r.minCount||count>r.maxCount||count*r.minHeight>drawerSpan(f)+1e-8)throw Error(`抽屉层数须为 ${r.minCount}–${Math.min(r.maxCount,Math.floor(drawerSpan(f)/r.minHeight))} 层`);
 if(!equal&&count===drawerHeights(f,m).length)return clone(f);const k=clone(f.kitchen);k.modules[index].drawerHeights=Array.from({length:count},()=>drawerSpan(f)/count);return configure(f,k);
}
function setDrawerHeight(f,index,tier,height){
 if(f.locked)throw Error('请先解锁厨房');const m=f.kitchen.modules[index],r=drawerRules(f);if(m?.role!=='drawer'||!Number.isInteger(tier))throw Error('请选择有效抽屉层');const values=drawerHeights(f,m);if(tier<0||tier>=values.length||!Number.isFinite(height)||height<r.minHeight)throw Error(`每层抽屉高度至少 ${r.minHeight} mm`);
 let difference=height-values[tier];if(Math.abs(difference)<1e-8)return clone(f);values[tier]=height;
 if(height<drawerMinimum(f,m,tier))throw Error(`该层高度至少 ${drawerMinimum(f,m,tier)} mm`);
 for(let j=values.length-1;j>=0&&Math.abs(difference)>1e-8;j--){if(j===tier)continue;const change=difference>0?Math.min(difference,Math.max(0,values[j]-drawerMinimum(f,m,j))):difference;values[j]-=change;difference-=change;}
 if(Math.abs(difference)>1e-8)throw Error('其他抽屉层剩余高度不足，请减少层数或调整高度');const k=clone(f.kitchen);k.modules[index].drawerHeights=values;return configure(f,k);
}
function resizeDrawerBoundary(f,index,boundary,delta){
 if(f.locked)throw Error('请先解锁厨房');validate(f);const m=f.kitchen.modules[index];if(m?.role!=='drawer'||!Number.isInteger(boundary)||!Number.isFinite(delta))throw Error('请选择有效的抽屉层间分界线');
 const values=drawerHeights(f,m);if(boundary<0||boundary>=values.length-1)throw Error('请选择有效的抽屉层间分界线');if(Math.abs(delta)<1e-8)return clone(f);
 values[boundary]+=delta;values[boundary+1]-=delta;const k=clone(f.kitchen);k.modules[index].drawerHeights=values;return configure(f,k);
}
// Only the immediately touching drawers on this run supply alignment references.
function drawerBoundaryTargets(f,index,boundary){
 const m=f.kitchen?.modules[index];if(f.locked||m?.role!=='drawer'||m.drawerOpen?.some(Boolean)||!Number.isInteger(boundary))return [];
 const values=drawerHeights(f,m);if(boundary<0||boundary>=values.length-1)return [];
 const row=f.kitchen.modules.map((module,column)=>({module,column})).filter(v=>v.module.run===m.run),at=row.findIndex(v=>v.column===index),base=drawerRules(f).plinth+values.slice(0,boundary+1).reduce((a,b)=>a+b,0),targets=[];
 for(const other of [row[at-1],row[at+1]]){if(other?.module.role!=='drawer'||other.module.drawerOpen?.some(Boolean))continue;const heights=drawerHeights(f,other.module);let height=drawerRules(f).plinth;
  for(let tier=0;tier<heights.length-1;tier++){height+=heights[tier];if(drawerStyle(other.module)==='dish-basket'&&tier===1)continue;const delta=height-base;try{resizeDrawerBoundary(f,index,boundary,delta);targets.push({column:other.column,boundary:tier,height,delta});}catch{/* A reference must respect both adjacent tier minimums. */}}
 }return targets;
}
const cornerPartition=(m,side)=>m.cornerPartitions?.[side]??partitionRules().roleDefaults[m.role]??partitionRules().retained;
function validatePartitions(m){const p=m.cornerPartitions;if(p!==undefined&&(!p||Array.isArray(p)||typeof p!=='object'||Object.entries(p).some(([side,keep])=>!partitionRules().sides.includes(side)||typeof keep!=='boolean')))throw Error('转角竖向隔板须按模块左／右侧设置保留或取消');}
const zones=()=>root.FurnishZoneGeometry||(typeof require==='function'?require('./zone-geometry.js'):null);
const rectPoly=s=>[[-s.w/2,-s.d/2],[s.w/2,-s.d/2],[s.w/2,s.d/2],[-s.w/2,s.d/2]].map(([x,y])=>[x+s.x,y+s.y]);
const moduleDoor=(f,m)=>m.role==='drawer'||m.role==='empty'||m.role==='open'?'none':m.door??'auto';
const moduleLeafCount=(f,m)=>{const door=moduleDoor(f,m);return door==='none'?0:door==='auto'?cabinet().autoDoorCount(m.width??m.length):door==='double'?2:1;};
const moduleLeafState=(f,m,leaf)=>cabinet().doorLeafState(f.kitchen,m,leaf);
const moduleLeafAngle=(f,m,leaf)=>cabinet().doorLeafAngle(f.kitchen,m,leaf);
const moduleMaxAngle=(f,m,leaf)=>cabinet().maxDoorAngle(f.kitchen,m,leaf===undefined?undefined:'storage',leaf);
function setModuleDoorLimit(f,index,leaf,value){if(f.locked)throw Error('请先解锁柜体');const next=clone(f),m=next.kitchen.modules[index]??next.kitchen.endExtensions?.find(e=>e.run===index-next.kitchen.modules.length&&e.length);if(!m||m.role==='custom'||!Number.isInteger(leaf)||leaf<0||leaf>=moduleLeafCount(next,m))throw Error('请选择有效门扇');const edited=cabinet().withDoorLimit(m,'storage',leaf,value);if(edited.doorLimits)m.doorLimits=edited.doorLimits;else delete m.doorLimits;return configure(next,next.kitchen);}
const moduleAngle=(f,m)=>moduleDoor(f,m)==='none'?0:cabinet().doorAngle(f.kitchen,m);
function defaults(f){const n=Math.max(1,Math.ceil(f.w/600));if(isWall(f))return {version:1,shape:'straight',depth:f.d,baseHeight:f.h??700,thickness:0,modules:Array.from({length:n},()=>({run:0,width:f.w/n,role:'door'}))};return {version:1,shape:'straight',depth:f.d,baseHeight:820,thickness:40,modules:Array.from({length:n},()=>({run:0,width:f.w/n,role:'door'}))};}
function validate(f){sinkProducts().cabinetAppearance.validate(f.kitchen?.appearance);
 if(!f.kitchen)return f;const k=f.kitchen,finite=Number.isFinite;if([...k.modules??[],...k.endExtensions??[]].some(m=>m?.cabinetPlacement!==undefined))(root.FurnishCabinetAssembly||require('./cabinet-assembly-core.js')).validateLaundry(f);
 for(const value of [k.backThickness,...(k.modules||[]).map(m=>m?.backThickness),...(k.endExtensions||[]).map(e=>e?.backThickness)])if(value!==undefined)sinkProducts().cabinetBackPanel.validate(value);
 if(k.laundry!==undefined){const l=k.laundry,r=laundryRules();if(!isLaundry(f)||k.shape!=='straight'||!l||typeof l!=='object'||Array.isArray(l)||Object.keys(l).some(key=>!['countertop','notch','assembly','sidePanels','floorOpen','appliance','worktop'].includes(key))||l.countertop!==undefined&&typeof l.countertop!=='boolean'||k.endExtensions?.some(e=>e.length))throw Error('洗衣机柜仅支持一字形，台面开关须为布尔值');if(l.notch!==undefined){const n=l.notch;if(!n||Object.keys(n).some(key=>!['side','width','depth'].includes(key))||!['left','right'].includes(n.side)||![n.width,n.depth].every(finite)||n.width<r.notchMin||n.width>f.w-r.notchMin||n.depth<r.notchMin||n.depth>k.depth-r.minRemainingDepth)throw Error('管道后角缺口须保留至少 150 mm 柜深，缺口宽深至少 20 mm');}}
 if(k.worktop!==undefined&&(isLaundry(f)||isWall(f)))throw Error('普通厨房台面轮廓须用于厨房地柜');
 if(k.worktop!==undefined||k.laundry?.worktop!==undefined)(root.FurnishCabinetAssembly||require('./cabinet-assembly-core.js')).validateWorktop(f);
 if(isLaundry(f)){const l=k.laundry,r=laundryRules();for(const key of ['assembly','sidePanels','appliance'])if(l[key]!==undefined&&(!l[key]||Array.isArray(l[key])||typeof l[key]!=='object'))throw Error('洗衣柜分区参数须为对象');if(l.appliance){const a=l.appliance;if(Object.keys(a).some(key=>!['w','d','h','mountHeight'].includes(key))||![a.w,a.d,a.h,a.mountHeight].every(finite)||a.w<1||a.d<1||a.h<1||a.mountHeight<0||Math.max(a.w,a.d,a.h,a.mountHeight)>20000)throw Error('洗衣机尺寸和离地设置无效');const bay=layout(laundryBase(f)).find(m=>m.role==='empty');if(!bay)throw Error('整体洗衣柜须保留洗衣机设备空位');centerLaundryInBay({...f,locked:false,kitchen:{...k,laundry:{...l,appliance:undefined,assembly:undefined}}},{type:'washer',...a},bay.index);}if(l.floorOpen!==undefined&&typeof l.floorOpen!=='boolean')throw Error('落地无底板设置无效');if(l.sidePanels){const p=l.sidePanels;if(Object.keys(p).some(key=>!['left','right','thickness'].includes(key))||typeof p.left!=='boolean'||typeof p.right!=='boolean'||!finite(p.thickness)||p.thickness<r.sideMin||p.thickness>r.sideMax)throw Error('侧板厚须为 10–50 mm');}if(l.assembly){if(Object.keys(l.assembly).length>sinkProducts().cabinetBuilder.maxBoxes)throw Error('洗衣区分区最多24个');if(Object.keys(l.assembly).some(key=>!['upper','open','sink'].includes(key)&&!/^cabinet[0-9]+$/.test(key)))throw Error('洗衣柜整体配置无效');for(const [key,p] of Object.entries(l.assembly)){if(!p||Object.keys(p).some(key=>!['enabled','w','d','h','mountHeight','x','y','color','cabinet','module','sinkNotch','sinkStyle','sinkBowlHeight','sinkDrain','name','rot'].includes(key))||p.enabled!==undefined&&typeof p.enabled!=='boolean'||p.name!==undefined&&(typeof p.name!=='string'||!p.name.trim()||p.name.length>80)||![p.x??0,p.y??0].every(finite)||p.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(p.color))throw Error('洗衣柜分区配置无效');const derived=laundryParts({...f,kitchen:{...k,laundry:{...l,assembly:{[key]:p}}}},{includeDisabled:true})[0].furniture;sinkProducts().validate(derived);if(key==='sink'){const base=clone(f);delete base.kitchen.laundry.assembly;if(p.enabled!==false){fit(derived,base,p.module);if(!onSurface(derived,base))throw Error('水槽偏移后超出台面或与缺角相交');}}else{cabinet().validate(derived);if(/^cabinet[0-9]+$/.test(key)){if(![2,3].includes(p.cabinet?.version)||Math.abs(p.x??0)+derived.w/2>6000||Math.abs(p.y??0)+derived.d/2>6000)throw Error('独立柜箱须使用组件结构且位于设计范围内');}else if(!(p.cabinet?.version===2&&k.modules.some(m=>m.cabinetPlacement?.independent))&&(Math.abs(p.x??0)+derived.w/2>f.w/2+.01||Math.abs(p.y??0)+derived.d/2>f.d/2+.01))throw Error('吊柜和开放格须位于整柜占地范围内');}}}}
 if(![f.w,f.d].every(v=>finite(v)&&v>0&&v<=20000))throw Error('厨房外包宽深须在 0–20000 mm 内');
 if(k.corner!==undefined&&!['left','right'].includes(k.corner))throw Error('厨房转角须为左转角或右转角');
 if(k.doorOverlay!==undefined&&!['full','half','inset'].includes(k.doorOverlay))throw Error('厨房柜门盖板方式无效');
 cabinet().validateDoorSettings(k);
 if(k.autoAvoid!==undefined&&typeof k.autoAvoid!=='boolean')throw Error('厨房自动避让须为布尔值');
 if(k.runDepths!==undefined){const rule=shapeRules(f)?.runDepth;if(!rule||!Array.isArray(k.runDepths)||k.runDepths.length!==3||Array.from(k.runDepths).some(v=>!finite(v)||v<rule.min||v>rule.max))throw Error('三边独立柜深须为三个 50–1200 mm 数值，仅 U 形支持');}
 if(k.obstacleFit!==undefined){const fit=k.obstacleFit;if(!k.autoAvoid||!fit||!Array.isArray(fit.depths)||fit.depths.length>50||!Array.isArray(fit.cuts)||fit.cuts.length>100)throw Error('厨房自动避让结果无效');const seen=new Set();for(const row of fit.depths){const end=row?.index>=k.modules.length?extension(f,row.index-k.modules.length):null,m=end?.length?end:k.modules[row?.index],limit=end?.length?end.cabinetDepth??Math.min(1200,end.depth):runDepth(f,m?.run);if(!m||m.role&&!avoidanceRules().unoccupiedRoles.includes(m.role)&&!(m.role==='drawer'&&row.rearService===true)||row.rearService!==undefined&&(row.rearService!==true||isWall(f))||!Number.isInteger(row.index)||seen.has(row.index)||!finite(row.depth)||row.depth<avoidanceRules().minDepth||row.depth>limit)throw Error('自动避让柜深无效');seen.add(row.index);}for(const poly of fit.cuts){zones().validatePolygon(poly);if(poly.some(p=>p.some(v=>Math.abs(v)>20000)))throw Error('自动台面缺口坐标超限');}}
 if(k.counterDepth!==undefined&&(!finite(k.counterDepth)||k.counterDepth<k.depth||k.counterDepth>k.depth+100))throw Error('台面深度须不小于柜深，前沿挑出最多 100 mm');
 if(k.obstacleFit?.corners!==undefined){const values=k.obstacleFit.corners,blocks=cornerBlocks(f),seen=new Set();if(!Array.isArray(values)||values.length>blocks.length)throw Error('转角自动避让结果无效');for(const row of values){const b=blocks[row?.index],min=avoidanceRules().minDepth;if(!b||!Number.isInteger(row.index)||seen.has(row.index)||![row.width,row.depth].every(finite)||row.width<min||row.width>b.w||row.depth<min||row.depth>b.d)throw Error('转角避让宽深无效');seen.add(row.index);}}
 if(k.endExtensions!==undefined){if(!Array.isArray(k.endExtensions)||k.endExtensions.length>2)throw Error('台面末端延伸配置无效');const seen=new Set();for(const e of k.endExtensions){if(!e||!endRuns(f).includes(e.run)||seen.has(e.run)||!finite(e.length)||e.length!==0&&e.length<150||e.length>3000||!finite(e.depth)||e.depth<endResizeRules().minDepth||e.depth>runCounterDepth(f,e.run)||e.cabinetDepth!==undefined&&(!finite(e.cabinetDepth)||e.cabinetDepth<endResizeRules().minDepth||e.cabinetDepth>Math.min(1200,e.depth))||e.backPanel!==undefined&&typeof e.backPanel!=='boolean'||e.doorOpen!==undefined&&typeof e.doorOpen!=='boolean')throw Error('末端薄柜宽须为 0（不添加）或 150–3000 mm；台面／柜深至少 50 mm，柜深不超过台面深；背板及开合须为布尔值');if(e.doorRatios!==undefined)throw Error('末端薄柜暂不支持逐扇门宽');cabinet().validateDoorSettings(e);cabinet().validateDoorLimits(e,moduleLeafCount(f,e));cabinet().validateDoorLayout(e,moduleLeafCount(f,e));if(e.doorLeaves&&e.doorLeaves.length!==moduleLeafCount(f,e))throw Error('末端薄柜逐扇开合数量须与门数一致');if(e.length&&(e.backThickness!==undefined||k.backThickness!==undefined)){const part=endLayout(f).find(m=>m.index===k.modules.length+e.run);if(part)cabinet().validate(moduleFurniture(f,part));}seen.add(e.run);}}
 if(k.edgeStyle!==undefined&&!Object.hasOwn(edgeStyles,k.edgeStyle)||k.dropHeight!==undefined&&(!finite(k.dropHeight)||k.dropHeight<0||k.dropHeight>100))throw Error('台面下挂样式或高度无效（0–100 mm）');
 if(!['counter','kitchenwall'].includes(f.type)||f.obj||!k||k.version!==1||!shapeRules(f)||![k.depth,k.baseHeight,k.thickness].every(finite)||k.depth<depthRules().min||k.depth>depthRules().max||(isWall(f)?k.baseHeight<200||k.baseHeight>3200||k.thickness!==0:k.baseHeight<400||k.baseHeight>1200||k.thickness<10||k.thickness>100)||!Array.isArray(k.modules)||!k.modules.length||k.modules.length>48)throw Error('厨房配置无效：柜深 50–1200、柜高 400–1200、台面厚 10–100 mm');
 if(isWall(f)&&f.h!==undefined&&f.h!==k.baseHeight)throw Error('吊柜高度须与分排柜高一致');
 const pr=plinthRules();if(k.plinth!==undefined&&(!finite(k.plinth)||isWall(f)&&k.plinth!==0||k.plinth<pr.min||k.plinth>pr.max))throw Error(`地柜底座高须为 ${pr.min}–${pr.max} mm，吊柜不设置底座`);
 const sums=[0,0,0];for(const m of k.modules){if(m?.height!==undefined&&(m.role!=='tall'||!finite(m.height)))throw Error('仅高柜支持独立柜高');if(m?.role==='tall'){const h=moduleHeight(f,m),r=tallRules();if(!finite(h)||h<r.minHeight||h>r.maxHeight||h<=k.baseHeight+k.thickness)throw Error(`高柜高度须为 ${r.minHeight}–${r.maxHeight} mm，且高于台面`);}if(!m||!runs(f).includes(m.run)||!Object.hasOwn(moduleRoles(f),m.role)||!finite(m.width)||m.width<(m.role==='empty'?depthRules().emptyMinWidth:150)||m.width>((root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null)).definition(f)?.moduleMaxWidth??3000))throw Error('厨房模块宽须为 150–3000 mm，功能与所在边须有效');if(m.role==='drawer'&&runDepth(f,m.run)<depthRules().drawerMin)throw Error(`抽屉柜深须至少 ${depthRules().drawerMin} mm 以容纳现有板件`);cabinet().validateDoorSettings(m);cabinet().validateDoorLimits(m,moduleLeafCount(f,m));cabinet().validateDoorLayout(m,moduleLeafCount(f,m));if(m.doorRatios!==undefined){if(['custom','drawer','empty','open'].includes(m.role))throw Error('此模块不支持逐扇门宽');cabinet().validateDoorWidths(moduleFurniture(f,{...m,index:0,x:0,y:0,rot:0}),0);}validatePartitions(m);validateDrawers(f,m);if(m.shelves!==undefined&&(!['door','open','tall'].includes(m.role)||!Array.isArray(m.shelves)||m.shelves.some(v=>!Number.isFinite(v))))throw Error('自定义层板须为门柜的毫米高度数组');if(m.structure!==undefined&&m.role!=='custom'&&!(m.role!=='empty'&&m.structure?.cabinet?.version===2))throw Error('保留结构仅适用于保留内部结构模块');if(!isWall(f)&&(k.plinth!==undefined||k.backThickness!==undefined||m.backThickness!==undefined||m.role==='tall')&&m.role!=='empty')cabinet().validate(moduleFurniture(f,{...m,index:0,x:0,y:0,rot:0}));if(isWall(f)&&m.role!=='empty'||m.shelves!==undefined||m.structure!==undefined){if(!isWall(f)&&m.structure!==undefined&&!(m.structure.cabinet?.version===2))throw Error('保留结构仅用于吊柜');cabinet().validate(moduleFurniture(f,{...m,index:0,x:0,y:0,rot:0}));}if(m.doorLeaves&&m.doorLeaves.length!==moduleLeafCount(f,m))throw Error('逐扇开合数量须与模块门数一致');if(m.doorOpen!==undefined&&typeof m.doorOpen!=='boolean'||m.drawerOpen!==undefined&&(!Array.isArray(m.drawerOpen)||m.drawerOpen.length!==(m.role==='drawer'?drawerHeights(f,m).length:drawerRules().defaultCount)||m.drawerOpen.some(v=>typeof v!=='boolean')))throw Error('厨房模块开合状态无效');sums[m.run]+=m.width;}
 if(!isLaundry(f)&&k.assembly!==undefined){const a=k.assembly;if(!a||Array.isArray(a)||typeof a!=='object'||Object.keys(a).length>sinkProducts().cabinetBuilder.maxBoxes)throw Error('组合柜箱配置无效');for(const [key,p]of Object.entries(a)){if(!/^cabinet[0-9]+$/.test(key)||!p||Object.keys(p).some(k=>!['enabled','w','d','h','mountHeight','x','y','rot','color','cabinet','name'].includes(k))||![2,3].includes(p.cabinet?.version)||![p.x??0,p.y??0,p.mountHeight??0,p.rot??0].every(finite)||Math.max(Math.abs(p.x??0),Math.abs(p.y??0))>6000||!Number.isInteger((p.rot??0)/90)||p.enabled!==undefined&&typeof p.enabled!=='boolean')throw Error('组合柜箱须使用乐高结构和有效位置');const part=laundryParts({...f,kitchen:{...k,assembly:{[key]:p}}},{includeDisabled:true})[0]?.furniture;if(!part)throw Error('组合柜箱不存在');sinkProducts().validate(part);cabinet().validate(part);}}
 const expected=dimensions(f);if(runs(f).some(run=>sums[run]<150)||Math.abs(f.w-expected.w)>.01||Math.abs(f.d-expected.d)>.01)throw Error('厨房外包尺寸须与模块长度、转角及台面延伸一致');
 if(k.shape==='U'&&sums[1]<=2*(counterDepth(f)-k.depth))throw Error('U 形须有三边模块，内侧台面不能相交或封闭');
 if(k.obstacleFit?.cuts.length&&topGeometry(f).rings.filter(r=>zones().signed(r)>0).length!==topGeometry({...f,kitchen:{...k,obstacleFit:undefined}}).rings.filter(r=>zones().signed(r)>0).length)throw Error('自动缺口不能切断或移除整片台面');
 return f;
}
function configure(f,k){
 if(f.locked)throw Error('家具已锁定，请先解锁');const next={...f,kitchen:clone(k)};Object.assign(next,dimensions(next));
 if(isWall(f)){if(k.thickness!==0)throw Error('吊柜不设置台面厚度');for(const m of next.kitchen.modules)if(m.role==='drawer'&&!m.drawerHeights&&drawerSpan(next)<drawerRules(next).defaultCount*drawerRules(next).minHeight){const count=Math.max(1,Math.floor(drawerSpan(next)/drawerRules(next).minHeight));m.drawerHeights=Array(count).fill(drawerSpan(next)/count);}}
 if(f.kitchen){const oldSpan=drawerSpan(f),span=drawerSpan(next);if(Math.abs(span-oldSpan)>1e-8)next.kitchen.modules.forEach((m,i)=>{const old=f.kitchen.modules[i];if(m.role==='drawer'&&m.drawerHeights&&JSON.stringify(m.drawerHeights)===JSON.stringify(old?.drawerHeights)){const min=drawerStyleRule(next,m)?.minHeights;if(min){const total=min.reduce((a,b)=>a+b,0),extra=oldSpan-total;m.drawerHeights=m.drawerHeights.map((v,j)=>min[j]+(extra>1e-8?(v-min[j])*(span-total)/extra:j===0?span-total:0));}else m.drawerHeights=m.drawerHeights.map(v=>v*span/oldSpan);}});}
 // Explicit shelf levels follow tall-height edits only when not independently edited.
 if(f.kitchen)next.kitchen.modules.forEach((m,i)=>{const old=f.kitchen.modules[i];if(!old||!(m.role==='tall'||old.role==='tall')||!['door','tall'].includes(m.role)||!m.shelves||JSON.stringify(m.shelves)!==JSON.stringify(old.shelves))return;const before=moduleHeight(f,old)-plinth(f)-36,after=moduleHeight(next,m)-plinth(next)-36;if(before!==after)m.shelves=m.shelves.map(v=>v*after/before);});
 if(f.kitchen&&k.shape===f.kitchen.shape){
  const dx=k.shape==='U'?((next.w-f.w)/2-(runDepth(next,1)-runDepth(f,1)))*(cornerSide(next)==='right'?-1:1):(k.endExtensions!==undefined||f.kitchen.endExtensions!==undefined)?(next.w-f.w)/2*(k.shape==='L'&&cornerSide(next)==='right'?-1:1):0;
  const dy=k.shape==='U'?(next.d-f.d)/2-(runDepth(next,0)-runDepth(f,0)):k.shape==='L'?(k.endExtensions!==undefined||f.kitchen.endExtensions!==undefined?(next.d-f.d)/2:0):k.counterDepth!==undefined?(next.d-f.d)/2:0;
  const [cx,cy]=world(f,dx,dy);next.cx=cx;next.cy=cy;
 }
 if(isLaundry(next)&&next.d!==f.d)for(const key of Object.keys(f.kitchen?.laundry?.assembly||{}).filter(k=>k!=='sink')){const old=f.kitchen?.laundry?.assembly?.[key],part=next.kitchen.laundry.assembly?.[key];if(old&&part&&Math.abs((old.y??0)-(old.d-f.d)/2)<.01&&part.y===old.y)part.y=(part.d-next.d)/2;}
 delete next.kitchen.obstacleFit;
 for(const m of next.kitchen.modules){if(m.role!=='tall')delete m.height;if(['custom','empty'].includes(m.role))for(const key of ['finish','handle','doorColor'])delete m[key];if(m.role==='custom')for(const key of ['door','doorOpen','doorAngle','doorMaxAngle','doorLimits','doorLeaves','doorPairing','doorSingleHinge','doorLayout','doorRatios','shelves'])delete m[key];if(m.role==='drawer'||m.role==='empty')for(const key of ['door','doorOpen','doorAngle','doorMaxAngle','doorLimits','doorLeaves','doorPairing','doorSingleHinge','doorLayout','doorRatios'])delete m[key];if(moduleDoor(next,m)!=='auto'){delete m.doorPairing;delete m.doorSingleHinge;delete m.doorLayout;}if(moduleDoor(next,m)==='none'||cabinet().verticalDoor(moduleDoor(next,m))||m.doorRatios&&m.doorRatios.length!==moduleLeafCount(next,m))delete m.doorRatios;if(moduleDoor(next,m)==='none'){delete m.doorOpen;delete m.doorAngle;delete m.doorLeaves;}if(m.role!=='custom'&&!(m.role!=='empty'&&m.structure?.cabinet?.version===2))delete m.structure;if(!['door','open','tall'].includes(m.role))delete m.shelves;if(m.role!=='drawer'){delete m.drawerExtensions;delete m.drawerOpen;delete m.drawerHeights;delete m.drawerStyle;}else {if(Array.isArray(m.drawerExtensions))m.drawerExtensions=Array.from({length:drawerHeights(next,m).length},(_,i)=>m.drawerExtensions[i]??1);if(Array.isArray(m.drawerOpen))m.drawerOpen=Array.from({length:drawerHeights(next,m).length},(_,i)=>m.drawerOpen[i]??false);}}for(const m of [...next.kitchen.modules,...(next.kitchen.endExtensions||[])]){const count=moduleLeafCount(next,m);if(m.doorLayout){cabinet().validateDoorSettings(m);if(count)m.doorLayout=cabinet().fitDoorLayout(m.doorLayout,count);else delete m.doorLayout;}const fitted=cabinet().fitDoorLimits(m,count);if(fitted.doorLimits)m.doorLimits=fitted.doorLimits;else delete m.doorLimits;if(!count)delete m.doorLeaves;else if(m.doorLeaves){m.doorLeaves=Array.from({length:count},(_,i)=>m.doorLeaves[i]??{open:false});m.doorOpen=m.doorLeaves.some(s=>s.open);}}if(isWall(next))next.h=next.kitchen.baseHeight;else delete next.h;delete next.cabinet;return validate(next);}
// Reorder within a run; the returned map keeps linked devices attached to their module.
function editModules(f,operation,index,{at=index+1,width=600,grow=true,run=f.kitchen.modules[index]?.run??0}={}){
 const k=clone(f.kitchen),items=k.modules.map((module,old)=>({module,old})),source=items[index];
 if(!source)throw Error('请选择模块');if(isLaundry(f))throw Error('整体洗衣柜的设备位和水槽位须保留，请使用整柜高级选项调整');
 let selected=index;
 if(operation==='move'){
  if(!Number.isInteger(at)||!items[at]||items[at].module.run!==source.module.run)throw Error('请在同一边内排序模块');items.splice(index,1);items.splice(at,0,source);selected=at;
 }else if(operation==='delete'){
  if(items.filter(e=>e.module.run===source.module.run).length===1)throw Error('每条柜边至少保留一个模块');items.splice(index,1);selected=items.findIndex(e=>e.module.run===source.module.run);
 }else if(['add','copy'].includes(operation)){
  if(items.length>=48||!Number.isInteger(at)||at<0||at>items.length||!runs(f).includes(run))throw Error('模块数量或插入位置无效');
  const module=operation==='copy'?clone(source.module):{run,width,role:'door'};run=module.run;items.splice(at,0,{module,old:null});selected=at;
 }else throw Error('模块操作无效');
 if(!grow&&operation!=='move'){
  const affected=operation==='delete'?source.module.run:items[selected].module.run,oldTotal=k.modules.filter(m=>m.run===affected).reduce((s,m)=>s+m.width,0),group=items.filter(e=>e.module.run===affected),sum=group.reduce((s,e)=>s+e.module.width,0);
  for(const e of group)e.module.width*=oldTotal/sum;
 }
 k.modules=items.map(e=>e.module);const furniture=configure(f,k);
 return {furniture,selected,remap:new Map(items.flatMap((e,i)=>e.old===null?[]:[[e.old,i]]))};
}
// Explicit shape edits preserve retained module indices and remap only removed runs.
function changeShape(f,shape,corner='left'){
 const k=clone(f.kitchen),previous=k.shape;k.shape=shape;k.corner=corner;if(corner==='left')delete k.corner;
 if(shape!=='U')delete k.runDepths;
 const allowed=runs({...f,kitchen:k});if(!allowed.length)throw Error('厨房形状无效');const remap=new Map();k.modules=k.modules.filter((m,i)=>{if(!allowed.includes(m.run))return false;remap.set(i,remap.size);return true;});
 for(const run of allowed)if(!k.modules.some(m=>m.run===run))k.modules.push({run,width:600,role:'door'});
 if(k.endExtensions){k.endExtensions=k.endExtensions.map(e=>({...e,run:shape==='U'&&previous==='L'&&e.run===1?2:previous==='U'&&shape==='L'&&e.run===2?1:e.run})).filter(e=>endRuns({...f,kitchen:k}).includes(e.run));}
 const next=configure(f,k);
 // Adding/removing the third arm keeps the existing L corner and retained runs fixed.
 if(previous!==shape&&previous!=='straight'&&shape!=='straight'&&cornerSide(f)===corner){const a=cornerBlock(f),b=cornerBlock(next),old=world(f,a.x,a.y),now=world(next,b.x,b.y);next.cx+=old[0]-now[0];next.cy+=old[1]-now[1];}
 return {furniture:next,remap};
}
const terminalIndex=(f,run)=>{const indices=f.kitchen.modules.flatMap((m,i)=>m.run===run?[i]:[]);return run===0&&f.kitchen.shape!=='straight'&&cornerSide(f)==='right'?indices[0]:indices.at(-1);};
// Transient grip geometry in the same local mm frame as the production stone.
function runHandles(f){
 if(!f.kitchen||!shapeRules(f)?.independentResize)return [];validate(f);
 const k=f.kitchen,b=bodyBounds(f),sign=b.right?-1:1,x=u=>b.x+(b.right?b.w-u:u);
 return runs(f).map(run=>{
  const e=extension(f,run),D=runCounterDepth(f,run),length=(run===1?runDepth(f,0)+runDepth(f,2):runDepth(f,1))+runLength(f,run)+e.length;
  return {run,name:runName(f,run),length,index:terminalIndex(f,run),span:e.length?e.depth:D,x:run===1?x(D/2):x(length),y:run===0?b.y+(e.length?e.depth:D)/2:run===2?b.y+b.d-(e.length?e.depth:D)/2:b.y+b.d-runCounterDepth(f,2),dx:run===1?0:sign,dy:run===1?1:0};
 });
}
function resizeRun(f,run,length,{furniture=[]}={}){
 if(f.locked)throw Error('家具已锁定，请先解锁');
 const handle=runHandles(f).find(h=>h.run===run);if(!handle||!Number.isFinite(length))throw Error('请选择有效的 U 形厨房边和长度');
 const delta=length-handle.length;if(Math.abs(delta)<1e-8)return clone(f);
 const k=clone(f.kitchen);k.modules[handle.index].width+=delta;
 // configure keeps the first corner fixed when the derived envelope changes.
 // Editing the connector translates the return arm, without resizing its bays.
 const next=configure(f,k);
 for(const device of furniture)if(device.counterLink?.hostId===f.id)fit(device,next,device.counterLink.module);
 return next;
}
// A shared boundary redistributes the two adjacent widths, keeping the run fixed.
function dividerHandles(f){
 const R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);if(!f.kitchen||!R.definition(f)?.moduleDividers)return [];validate(f);
 const all=cabinetLayout(f),handles=[];
 for(const run of runs(f)){const modules=all.filter(m=>m.run===run),angle=(modules[0]?.rot??0)*Math.PI/180,u=[Math.cos(angle),Math.sin(angle)],n=[-u[1],u[0]],dot=(m,v)=>m.x*v[0]+m.y*v[1];modules.sort((a,b)=>dot(a,u)-dot(b,u));
  for(let i=1;i<modules.length;i++){const a=modules[i-1],b=modules[i],at=(dot(a,u)+a.width/2+dot(b,u)-b.width/2)/2;if(Math.abs(dot(a,u)+a.width/2-dot(b,u)+b.width/2)>.01)continue;
   const da=a.depth??runDepth(f,run),db=b.depth??runDepth(f,run),a0=dot(a,n)-da/2,a1=dot(a,n)+da/2,b0=dot(b,n)-db/2,b1=dot(b,n)+db/2;if(Math.min(a1,b1)-Math.max(a0,b0)<=.01)continue;
   const lo=Math.min(a0,b0),hi=Math.max(a1,b1),mid=(lo+hi)/2;
   handles.push({key:`${a.index}:${b.index}`,run,left:a.index,right:b.index,leftWidth:a.width,rightWidth:b.width,x:u[0]*at+n[0]*mid,y:u[1]*at+n[1]*mid,dx:u[0],dy:u[1],span:hi-lo});
  }
 }
 return handles;
}
function resizeDivider(f,key,delta,{furniture=[]}={}){
 if(f.locked)throw Error('家具已锁定，请先解锁');validate(f);
 const h=dividerHandles(f).find(h=>h.key===key);if(!h||!Number.isFinite(delta))throw Error('请选择有效的柜间分界线');if(Math.abs(delta)<1e-8)return clone(f);
 const k=clone(f.kitchen),set=(index,width)=>{if(index<k.modules.length)k.modules[index].width=width;else {const rules=endResizeRules();if(width<rules.minLength||width>rules.maxLength)throw Error(`末端薄柜宽须为 ${rules.minLength}–${rules.maxLength} mm`);k.endExtensions.find(e=>e.run===index-k.modules.length).length=width;}};
 set(h.left,h.leftWidth+delta);set(h.right,h.rightWidth-delta);const next=configure(f,k);Object.assign(next,{cx:f.cx,cy:f.cy,w:f.w,d:f.d});validate(next);
 for(const device of furniture)if(device.counterLink?.hostId===f.id)fit(device,next,device.counterLink.module);
 return next;
}
// Thin ends have their own edges; their edits never change ordinary module widths.
function extensionHandles(f){
 if(!f.kitchen)return [];validate(f);
 return endLayout(f).flatMap(m=>{const e=extension(f,m.run),n=runNormal(m),dx=m.run===0||f.kitchen.shape==='U'?(f.kitchen.shape!=='straight'&&cornerSide(f)==='right'?-1:1):0,dy=dx?0:1,back={x:m.x-n[0]*m.depth/2,y:m.y-n[1]*m.depth/2};
  return [{run:m.run,field:'length',name:runName(f,m.run)+'薄柜宽',value:e.length,x:back.x+dx*e.length/2+n[0]*e.depth/2,y:back.y+dy*e.length/2+n[1]*e.depth/2,dx,dy,span:e.depth},{run:m.run,field:'cabinetDepth',name:runName(f,m.run)+'薄柜柜深',value:m.depth,x:m.x+n[0]*m.depth/2,y:m.y+n[1]*m.depth/2,dx:n[0],dy:n[1],span:e.length}];
 });
}
function resizeExtension(f,run,field,value){
 if(f.locked)throw Error('家具已锁定，请先解锁');validate(f);
 const rule=endResizeRules(),e=extension(f,run);if(!rule.fields.includes(field)||!endRuns(f).includes(run)||!e.length||!Number.isFinite(value))throw Error('薄柜拉伸边界无效');
 const min=field==='length'?rule.minLength:rule.minDepth,max=field==='length'?rule.maxLength:Math.min(rule.maxDepth,e.depth);
 if(value<min||value>max)throw Error(`薄柜${field==='length'?'宽':'柜深'}须在 ${min}–${max} mm 内`);
 const current=field==='length'?e.length:e.cabinetDepth??Math.min(rule.maxDepth,e.depth);if(Math.abs(value-current)<1e-8)return clone(f);
 const k=clone(f.kitchen);k.endExtensions=k.endExtensions.map(row=>row.run===run?{...row,[field]:value}:row);return configure(f,k);
}
// Canonical (before furniture mirror) outer edges address the touching cabinet row.
function outerEdge(f,edge){
 if(!outerResizable(f)||!['left','right','top','bottom'].includes(edge))throw Error('请选择有效的 U 形厨房外边');
 if(isLaundry(f)){if(edge==='top'||edge==='bottom')return {kind:'laundry-depth',run:0};return {kind:'laundry-width',run:0,index:edge==='left'?0:f.kitchen.modules.length-1};}
 if(edge==='top'||edge==='bottom')return {kind:'depth',run:edge==='top'?0:2};
 if(edge===(cornerSide(f)==='right'?'right':'left'))return {kind:'depth',run:1};
 const lengths=endRuns(f).map(run=>({run,length:runLength(f,run)+extension(f,run).length})),longest=Math.max(...lengths.map(v=>v.length)),run=lengths.find(v=>Math.abs(v.length-longest)<1e-6).run;
 return {kind:'width',run,index:terminalIndex(f,run)};
}
function resizeOuter(f,edge,delta,{furniture=[]}={}){
 if(f.locked)throw Error('家具已锁定，请先解锁');validate(f);
 const target=outerEdge(f,edge);if(!Number.isFinite(delta))throw Error('外边调整尺寸无效');if(Math.abs(delta)<1e-8)return clone(f);
 const k=clone(f.kitchen);
 if(target.kind==='laundry-width'){k.modules[target.index].width+=delta;const sink=k.laundry.assembly?.sink;if(sink&&sink.module===target.index)sink.w=(sink.w??f.w)+delta;}
 else if(target.kind==='laundry-depth'){k.depth+=delta;if(k.counterDepth!==undefined)k.counterDepth+=delta;}
 else if(target.kind==='depth'){k.runDepths=runs(f).map(run=>runDepth(f,run));k.runDepths[target.run]+=delta;}
 else {
  k.modules[target.index].width+=delta;
  const available=runLength(f,target.run)+extension(f,target.run).length+delta;
  if(endRuns(f).some(run=>run!==target.run&&runLength(f,run)+extension(f,run).length>available+1e-6))throw Error('另一边长度保持固定，不能越过其末端；请用三边独立手柄调整');
 }
 const next=configure(f,k),dx=edge==='left'?-delta/2:edge==='right'?delta/2:0,dy=edge==='top'?-delta/2:edge==='bottom'?delta/2:0;
 const [cx,cy]=world(f,dx,dy);next.cx=cx;next.cy=cy;
 for(const device of furniture)if(device.counterLink?.hostId===f.id)fit(device,next,device.counterLink.module);
 return next;
}
// The outer handles change run lengths, never proportionally scale every bay.
// Preserve saved middle bays; the free-end bay absorbs the length difference.
function resize(f,next){
 const k=clone(f.kitchen);if(isWall(f)&&next.h!==undefined&&next.h!==f.h)k.baseHeight=next.h;const changeRun=(run,length)=>{
  const delta=length-runLength(f,run);if(Math.abs(delta)<1e-8)return;
  const index=terminalIndex(f,run);
  if(index===undefined)throw Error('厨房所在边没有可调整的末端模块');
  k.modules[index].width+=delta;
 };
 if(k.shape==='U'){
  if(next.w!==f.w){
   const lengths=endRuns(f).map(run=>({run,length:runLength(f,run)+extension(f,run).length})),longest=Math.max(...lengths.map(row=>row.length)),active=lengths.find(row=>Math.abs(row.length-longest)<1e-6),available=next.w-runDepth(f,1);
   // The main arm wins a tie. The other arm is a fixed independent design.
   if(lengths.some(row=>row!==active&&row.length>available+1e-6))throw Error('另一边长度保持固定，不能继续缩短整体宽度；请在功能模块中单独调整该边');
   changeRun(active.run,available-extension(f,active.run).length);
  }
  if(next.d!==f.d)changeRun(1,next.d-runDepth(f,0)-runDepth(f,2));
 }else{
  if(k.shape==='straight'){
   const extra=counterDepth(f)-k.depth;k.depth=next.d-extra;
   if(k.counterDepth!==undefined)k.counterDepth=next.d;
  }
  if(next.w!==f.w)changeRun(0,next.w-(k.shape==='L'?k.depth:0)-extension(f,0).length);
  if(k.shape==='L'&&next.d!==f.d)changeRun(1,next.d-k.depth-extension(f,1).length);
 }
 // configure validates the terminal bay's ordinary 150–3000 mm capability,
 // updates leaf counts and clears derived obstacle fitting atomically.
 return configure(next,k);
}
// Explicit, undoable repair. First validate the recorded module structure;
// only reconcile its derived envelope, never invent missing configuration.
function repairDimensions(f,keepEnvelope=true){
 const canonical=configure(f,f.kitchen);
 const repaired=keepEnvelope?resize(canonical,{...canonical,w:f.w,d:f.d}):canonical;
 return {...f,w:repaired.w,d:repaired.d,kitchen:repaired.kitchen};
}
function layout(f){validate(f);return rawLayout(f);}
function rawLayout(f){
 const k=f.kitchen,b=bodyBounds(f),offset=[k.shape!=='straight'&&!b.right?k.depth:0,k.depth,k.depth];
 if(k.shape==='U'){
  const d0=runDepth(f,0),d1=runDepth(f,1),d2=runDepth(f,2);offset[0]=offset[2]=d1;offset[1]=d0;
  return k.modules.map((m,index)=>{
   const start=offset[m.run];offset[m.run]+=m.width;
   // Main/right follows the saved L ordering; the new return starts at its corner.
   const depth=runDepth(f,m.run),x=m.run===1?d1/2:m.run===0&&b.right?2*d1+runLength(f,0)-start-m.width/2:start+m.width/2;
   return {...m,index,depth,x:b.x+(b.right?b.w-x:x),y:m.run===0?b.y+d0/2:m.run===2?b.y+b.d-d2/2:b.y+start+m.width/2,w:m.run===1?depth:m.width,d:m.run===1?m.width:depth,rot:m.run===0?0:m.run===2?180:b.right?90:270};
  });
 }
 return k.modules.map((m,index)=>{const start=offset[m.run];offset[m.run]+=m.width;return {...m,index,x:m.run===0?b.x+start+m.width/2:b.x+(b.right?b.w-k.depth/2:k.depth/2),y:m.run===0?b.y+k.depth/2:b.y+start+m.width/2,w:m.run===0?m.width:k.depth,d:m.run===0?k.depth:m.width,rot:m.run===0?0:b.right?90:270};});
}
function cornerBlock(f){const b=bodyBounds(f),w=runDepth(f,1),d=runDepth(f,0);return {x:b.x+(b.right?b.w-w/2:w/2),y:b.y+d/2,w,d};}
function endLayout(f){const b=bodyBounds(f),k=f.kitchen;return endRuns(f).flatMap(run=>{const e=extension(f,run);if(!e.length)return [];const d=e.cabinetDepth??Math.min(1200,e.depth);if(k.shape==='U'){const x=runDepth(f,1)+runLength(f,run)+e.length/2;return [{...e,index:k.modules.length+run,role:'door',width:e.length,depth:d,backPanel:e.backThickness!==undefined?e.backThickness>0:e.backPanel??false,x:b.x+(b.right?b.w-x:x),y:run===0?b.y+d/2:b.y+b.d-d/2,w:e.length,d,rot:run===0?0:180}];}return [{...e,index:k.modules.length+run,role:'door',width:e.length,depth:d,backPanel:e.backThickness!==undefined?e.backThickness>0:e.backPanel??false,x:run===0?(b.right?b.x-e.length/2:b.x+b.w+e.length/2):b.x+(b.right?b.w-d/2:d/2),y:run===0?b.y+d/2:b.y+b.d+e.length/2,w:run===0?e.length:d,d:run===0?d:e.length,rot:run===0?0:b.right?90:270}];});}
function cabinetLayout(f){return [...layout(f),...endLayout(f)].filter(m=>m.cabinetPlacement?.enabled!==false).map(m=>m.cabinetPlacement?(root.FurnishCabinetAssembly||require('./cabinet-assembly-core.js')).laundryPlacement(f,m):m).map(m=>{if(m.cabinetPlacement?.independent)return m;const fit=f.kitchen.obstacleFit?.depths.find(row=>row.index===m.index),depth=fit?.depth;if(depth===undefined)return m;const nominal=m.depth??f.kitchen.depth,shift=(nominal-depth)/2,normal=runNormal(m);return {...m,...(fit.rearService?{backPanel:false,...(f.kitchen.backThickness!==undefined||m.backThickness!==undefined?{backThickness:0}:{})}:{}),depth,x:m.x+normal[0]*shift,y:m.y+normal[1]*shift,w:m.run===1?depth:m.width,d:m.run===1?m.width:depth};});}
function cornerBlocks(f){if(f.kitchen.shape==='straight')return [];const b=cornerBlock(f),d=runDepth(f,2);return f.kitchen.shape==='U'?[b,{...b,y:f.d/2-d/2,d}]:[b];}
function cornerLayout(f){return cornerBlocks(f).map((b,index)=>{const fit=f.kitchen.obstacleFit?.corners?.find(row=>row.index===index);if(!fit)return {...b,index};const sx=cornerSide(f)==='right'?-1:1,sy=index===0?1:-1;return {...b,index,x:b.x+sx*(b.w-fit.width)/2,y:b.y+sy*(b.d-fit.depth)/2,w:fit.width,d:fit.depth};});}
// Contacts are independent of the user's choice to keep each side panel.
function cornerConnections(f,m,blinds=cornerLayout(f)){const a=m.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a),depth=m.depth??f.kitchen.depth;return blinds.flatMap(b=>{const x=(b.x-m.x)*c+(b.y-m.y)*s,y=-(b.x-m.x)*s+(b.y-m.y)*c,w=b.width??Math.abs(b.w*c)+Math.abs(b.d*s),d=b.depth??Math.abs(b.w*s)+Math.abs(b.d*c),back=Math.max(-depth/2,y-d/2),front=Math.min(depth/2,y+d/2);return Math.abs(Math.abs(x)-(m.width+w)/2)<.01&&front-back>.01?[{side:x<0?'left':'right',back,front}]:[];});}
function adjacentOpenings(f,m,blinds=cornerLayout(f),mirrored=false){return cornerConnections(f,m,blinds).map(o=>({...o,side:mirrored?(o.side==='left'?'right':'left'):o.side})).filter(o=>!cornerPartition(m,o.side));}
function adjacentSides(f,m,blinds=cornerLayout(f)){return adjacentOpenings(f,m,blinds).map(o=>o.side);}
// Shelf levels are measured above the base's inner floor, as in cabinet-core.
function moduleShelves(m,h,wall=false,p=wall?0:plinthRules().default){
 const offset=wall?(m.role==='open'?140:36):p+40;
 if(m.role==='tall')h=m.height??tallRules().defaultHeight;
 return m.role==='open'?m.shelves??[Math.round((h-offset)/2)]:['door','tall'].includes(m.role)?m.shelves??[Math.round((h-offset)/2)]:[];
}
function cornerShelves(f,index){return cornerLayout(f)[index]?moduleShelves({role:'door'},f.kitchen.baseHeight,isWall(f),plinth(f)):[];}
// Two hollow corners in U; the second reflects the first toward the opposite run.
function cornerBoards(f,blocks=cornerLayout(f)){const t=18,h=f.kitchen.baseHeight,p=plinth(f),c={thickness:t,backThickness:f.kitchen.backThickness};return blocks.flatMap((b,i)=>{const sign=i===1?-1:1,sx=cornerSide(f)==='right'?1:-1,side=b.x+sx*(b.w-t)/2,shelves=b.shelves??cornerShelves(f,b.index??i),rear=cabinet().backPanelPart({d:b.d},{w:b.w,h:h-p-2*t,bottom:p+t},c),bt=rear?.d??0;return [{partId:'bottom',x:b.x,y:b.y,w:b.w,d:b.d,bottom:p,top:p+t},{partId:'top',x:b.x,y:b.y,w:b.w,d:b.d,bottom:h-t,top:h},...(rear?[{partId:'back',x:b.x,y:b.y+sign*rear.z,w:rear.w,d:rear.d,bottom:rear.bottom,top:rear.bottom+rear.h}]:[]),{partId:'side',x:side,y:b.y,w:t,d:b.d,bottom:p+t,top:h-t},...shelves.map((level,slot)=>({partId:'shelf:'+slot,x:b.x-sx*t/2,y:b.y+sign*bt/2,w:b.w-t,d:b.d-bt,bottom:p+t+level,top:p+2*t+level,shelf:true}))].map(row=>({...row,partId:'corner:'+(b.index??i)+'/'+row.partId,cornerIndex:b.index??i}));});}
// Match the adjacent production base's configured plinth and 40 mm front recess.
function cornerPlinth(f,blocks=cornerLayout(f)){const p=plinth(f);if(!p)return [];const sign=cornerSide(f)==='right'?-1:1,recess=40;return blocks.flatMap((b,i)=>{const v=i===1?-1:1,back=b.y-v*b.d/2;return [{partId:"body",x:b.x,y:back+v*(b.d-recess)/2,w:b.w,d:b.d-recess,bottom:0,top:p},{partId:"front-return",x:b.x-sign*recess/2,y:back+v*(b.d-recess/2),w:b.w-recess,d:recess,bottom:0,top:p}].map(row=>({...row,partId:"corner-plinth:"+(b.index??i)+"/"+row.partId,cornerIndex:b.index??i}));});}

// Temporary straight rows for each bent kitchen run, viewed from its own front. Never saved.
function assemblyFaces(p){const q=((p.rot??0)%360+360)%360;return p.cabinet?.version===3?[q,(q+(p.cabinet.hand==='left'?-90:90)+360)%360]:[q];}
function assemblyFacesAngle(p,angle){return assemblyFaces(p).some(q=>Math.abs(((q-angle+540)%360)-180)<.001);}
function elevationAssembly(f,row,run,indices){if(!f.kitchen.assembly)return row;const originals=cabinetLayout(f).filter(m=>m.run===run),sample=originals[0];if(!sample)return row;const angle=sample.rot*Math.PI/180,axis=[Math.cos(angle),Math.sin(angle)],display=cabinetLayout(row),pairs=originals.map(m=>({source:m,target:display.find(d=>(d.index>=indices.length?f.kitchen.modules.length+run:indices[d.index])===m.index)})).filter(p=>p.target),first=pairs[0];if(!first)return row;const second=pairs.find(p=>Math.abs((p.source.x-first.source.x)*axis[0]+(p.source.y-first.source.y)*axis[1])>1),slope=second?Math.sign((second.target.x-first.target.x)/((second.source.x-first.source.x)*axis[0]+(second.source.y-first.source.y)*axis[1])):(!!f.flip!==!!row.flip?-1:1);row.kitchen.assembly=Object.fromEntries(Object.entries(f.kitchen.assembly).filter(([,p])=>assemblyFacesAngle(p,sample.rot)).map(([key,p])=>{const dx=(p.x??0)-first.source.x,dy=(p.y??0)-first.source.y;return [key,{...clone(p),x:first.target.x+slope*(dx*axis[0]+dy*axis[1]),y:first.target.y-dx*axis[1]+dy*axis[0],rot:((p.rot??0)-sample.rot+360)%360}];}));
 if(f.kitchen.worktop){const A=root.FurnishCabinetAssembly||require('./cabinet-assembly-core.js'),Z=zones(),projected=outline(f).map(([x,y])=>{const dx=x-first.source.x,dy=y-first.source.y;return [first.target.x+slope*(dx*axis[0]+dy*axis[1]),first.target.y-dx*axis[1]+dy*axis[0]];}),mask=[outline(row),...A.worktopSupports(row).map(p=>p.poly)],pieces=Z.decompose([projected,...mask],p=>Z.inside(p,projected)&&mask.some(r=>Z.inside(p,r))),rings=Z.outline(pieces).rings;if(rings.length===1)row.kitchen.worktop={outline:rings[0]};}
 return row;}
function nativeElevationRuns(f){
 validate(f);
 if(f.kitchen.shape==='U')return runs(f).map(run=>{
  const k=f.kitchen,all=layout(f),sample=all.find(m=>m.run===run),angle=sample.rot*Math.PI/180,axis=[Math.cos(angle),Math.sin(angle)],project=p=>(p.x*axis[0]+p.y*axis[1])*(f.flip?-1:1);
  const depth=runDepth(f,run),D=runCounterDepth(f,run),corners=cornerBlocks(f).map((b,index)=>({...b,index})).filter(b=>run===1||b.index===(run===0?0:1)),slots=[...all.filter(m=>m.run===run).map(m=>({index:m.index,module:clone(k.modules[m.index]),at:project(m)})),...corners.map(b=>({index:null,cornerIndex:b.index,nominal:b,module:{run:0,width:run===1?b.d:b.w,role:'empty'},at:project(b)}))].sort((a,b)=>a.at-b.at);
  const ext=extension(f,run),end=endLayout(f).find(m=>m.run===run),flip=!!end&&project(end)<slots[0].at;if(flip)slots.reverse();const modules=slots.map(s=>({...s.module,run:0})),length=modules.reduce((sum,m)=>sum+m.width,0),row={...clone(f),cx:0,cy:0,rot:0,flip,w:length+ext.length,d:D,kitchen:{...clone(k),shape:'straight',depth,counterDepth:D,modules}};
  delete row.kitchen.worktop;delete row.kitchen.runDepths;delete row.kitchen.endExtensions;delete row.kitchen.obstacleFit;if(ext.length)row.kitchen.endExtensions=[{...ext,run:0}];const depths=slots.flatMap((s,i)=>{const fit=k.obstacleFit?.depths.find(r=>r.index===s.index);return fit?[{...fit,index:i}]:[];}),endFit=end&&k.obstacleFit?.depths.find(r=>r.index===end.index);if(endFit)depths.push({...endFit,index:modules.length});if(depths.length)row.kitchen.obstacleFit={depths,cuts:[]};const bounds=layout(row),blinds=slots.flatMap((s,i)=>{if(s.index!==null)return [];const fit=cornerLayout(f)[s.cornerIndex],w=run===1?fit.d:fit.w,d=run===1?fit.w:fit.d;return [{x:bounds[i].x+(project(fit)-project(s.nominal))*(flip?-1:1),y:bounds[i].y+(depth-d)/2,width:w,depth:d,shelves:cornerShelves(f,s.cornerIndex)}];});
  return {run,title:runName(f,run)+'正视',indices:slots.map(s=>s.index),endIndex:k.modules.length+run,mirror:!!f.flip!==flip,blind:blinds,furniture:elevationAssembly(f,row,run,slots.map(s=>s.index))};
 });
 if(f.kitchen.shape!=='L')return [];
 const k=f.kitchen,right=cornerSide(f)==='right';
 return [0,1].map(run=>{
  const reverse=run===0?!!f.flip:(!right !== !!f.flip),indices=k.modules.map((m,i)=>m.run===run?i:null).filter(i=>i!==null);
  let slots=indices.map(index=>({index,module:clone(k.modules[index])}));
  const blind={index:null,module:{run:0,width:k.depth,role:'empty'}};
  if(run===1||!right)slots.unshift(blind);else slots.push(blind);
  const ext=extension(f,run),flip=ext.length>0&&((run===0&&right)!==reverse);if(reverse!==flip)slots.reverse();
  const modules=slots.map(s=>({...s.module,run:0})),length=modules.reduce((sum,m)=>sum+m.width,0);
  const row={...clone(f),cx:0,cy:0,rot:0,flip,w:length+ext.length,d:counterDepth(f),kitchen:{...clone(k),shape:'straight',modules}};
  delete row.kitchen.worktop;delete row.kitchen.obstacleFit;const depths=slots.flatMap((s,i)=>{const fit=f.kitchen.obstacleFit?.depths.find(r=>r.index===s.index);return fit?[{...fit,index:i}]:[];});const endFit=f.kitchen.obstacleFit?.depths.find(r=>r.index===f.kitchen.modules.length+run);if(endFit)depths.push({...endFit,index:modules.length});if(depths.length)row.kitchen.obstacleFit={depths,cuts:[]};delete row.kitchen.endExtensions;if(ext.length)row.kitchen.endExtensions=[{...ext,run:0}];const bounds=layout(row),at=slots.findIndex(s=>s===blind);
  const nominal=cornerBlocks(f)[0],fit=cornerLayout(f)[0],sample=layout(f).find(m=>m.run===run),angle=sample.rot*Math.PI/180,project=p=>(p.x*Math.cos(angle)+p.y*Math.sin(angle))*(f.flip?-1:1),depth=run===0?fit.d:fit.w;
  return {run,title:run===0?'主边正视':'转角边正视',indices:slots.map(s=>s.index),endIndex:f.kitchen.modules.length+run,mirror:reverse!==flip,blind:{x:bounds[at].x+(project(fit)-project(nominal))*(flip?-1:1),y:bounds[at].y+(k.depth-depth)/2,width:run===0?fit.w:fit.d,depth,shelves:cornerShelves(f,0)},furniture:elevationAssembly(f,row,run,slots.map(s=>s.index))};
 });
}
// Additional Lego cabinets may face a side not present in the original L/U recipe.
// Derive temporary views from their actual transforms, without changing that recipe.
function elevationRuns(f){
 const rows=nativeElevationRuns(f),angleOf=p=>((p.rot??0)%360+360)%360,near=(a,b)=>Math.abs(((a-b+540)%360)-180)<.001;
 const nativeAngles=runs(f).map(run=>layout(f).find(m=>m.run===run)?.rot??0),parts=laundryParts(f).filter(p=>p.key!=='sink'),extra=[];
 for(const {key} of parts)for(const angle of assemblyFaces(assemblyConfig(f)[key]))if(!nativeAngles.some(a=>near(a,angle))&&!extra.some(a=>near(a,angle)))extra.push(angle);
 if(!extra.length)return rows;
 if(!rows.length){const row=clone(f);row.cx=row.cy=row.rot=0;delete row.kitchen.assembly;rows.push({run:0,title:runName(f,0)+'正视',indices:f.kitchen.modules.map((_,i)=>i),endIndex:f.kitchen.modules.length,mirror:false,furniture:elevationAssembly(f,row,0,f.kitchen.modules.map((_,i)=>i))});}
 for(const angle of extra){
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),entries=parts.filter(p=>assemblyFacesAngle(assemblyConfig(f)[p.key],angle)).map(({key})=>{const p=assemblyConfig(f)[key];const rot=((p.rot??0)-angle+360)%360,side=Math.abs(Math.sin(rot*Math.PI/180))>.5;return {key,p,rot,pw:side?p.d:p.w,pd:side?p.w:p.d,x:(p.x??0)*c+(p.y??0)*s,z:-(p.x??0)*s+(p.y??0)*c};}),left=Math.min(...entries.map(v=>v.x-v.pw/2)),right=Math.max(...entries.map(v=>v.x+v.pw/2)),back=Math.min(...entries.map(v=>v.z-v.pd/2)),front=Math.max(...entries.map(v=>v.z+v.pd/2)),cx=(left+right)/2,cz=(back+front)/2,w=right-left,d=front-back;
  const row={...clone(f),cx:0,cy:0,rot:0,flip:false,w,d:Math.max(d,150),kitchen:{...clone(f.kitchen),shape:'straight',depth:Math.max(150,Math.min(1200,d)),counterDepth:Math.max(150,Math.min(1240,d)),modules:[{run:0,width:w,role:'empty'}],assembly:Object.fromEntries(entries.map(v=>[v.key,{...clone(v.p),x:v.x-cx,y:v.z-cz,rot:v.rot}]))}};
  delete row.kitchen.runDepths;delete row.kitchen.endExtensions;delete row.kitchen.obstacleFit;delete row.kitchen.laundry;delete row.kitchen.worktop;
  const A=root.FurnishCabinetAssembly||require('./cabinet-assembly-core.js'),Z=zones(),projected=hasCountertop(f)?topGeometry(f).polys.map(poly=>poly.map(([x,y])=>[x*c+y*s-cx,-x*s+y*c-cz])):[],mask=A.worktopSupports(row).map(v=>v.poly),pieces=Z.decompose([...projected,...mask],p=>projected.some(r=>Z.inside(p,r))&&mask.some(r=>Z.inside(p,r))),previewSurface=Z.outline(pieces);
  const project=([x,y])=>[x*c+y*s-cx,-x*s+y*c-cz];
  previewSurface.frontEdges=frontEdges(f).map(e=>({...e,a:project(e.a),b:project(e.b),normal:[e.normal[0]*c+e.normal[1]*s,-e.normal[0]*s+e.normal[1]*c]}));
  previewSurface.edges=edgeParts(f).flatMap(e=>{const poly=rectPoly(e).map(project),clipped=Z.decompose([poly,...mask],p=>Z.inside(p,poly)&&mask.some(r=>Z.inside(p,r)));return clipped.map((poly,i)=>{const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]),l=Math.min(...xs),r=Math.max(...xs),b=Math.min(...ys),t=Math.max(...ys);return {...e,partId:e.partId+':clip:'+i,x:(l+r)/2,y:(b+t)/2,w:r-l,d:t-b};});});
  rows.push({run:'assembly:'+angle,assemblyOnly:true,previewSurface,title:'新增柜边正视 · '+angle+'°',indices:[null],endIndex:null,mirror:false,furniture:row});
 }
 return rows;
}
function slabs(f){
 if(f.kitchen.shape==='U'){
  const b=bodyBounds(f),d1=runDepth(f,1),D0=runCounterDepth(f,0),D1=runCounterDepth(f,1),D2=runCounterDepth(f,2),rect=(x,y,w,d)=>({x:b.x+(b.right?b.w-x:x),y:b.y+y,w,d});
  const a=d1+runLength(f,0),c=d1+runLength(f,2),parts=[rect(a/2,D0/2,a,D0),rect(D1/2,(b.d+D0-D2)/2,D1,b.d-D0-D2),rect(c/2,b.d-D2/2,c,D2)];
  for(const run of endRuns(f)){const e=extension(f,run);if(e.length)parts.push(rect(d1+runLength(f,run)+e.length/2,run===0?e.depth/2:b.d-e.depth/2,e.length,e.depth));}
  return parts;
 }
 const k=f.kitchen,b=bodyBounds(f),depth=counterDepth(f),parts=[{x:b.x+b.w/2,y:b.y+depth/2,w:b.w,d:depth}];if(k.shape==='L')parts.push({x:b.x+(b.right?b.w-depth/2:depth/2),y:b.y+(b.d+depth)/2,w:depth,d:b.d-depth});for(const run of [0,1]){const e=extension(f,run);if(!e.length)continue;parts.push(run===0?{x:b.right?b.x-e.length/2:b.x+b.w+e.length/2,y:b.y+e.depth/2,w:e.length,d:e.depth}:{x:b.x+(b.right?b.w-e.depth/2:e.depth/2),y:b.y+b.d+e.length/2,w:e.depth,d:e.length});}return parts;}
// Walk the continuous top perimeter from the outside corner, including narrowed ends.
const worktopConfig=f=>isLaundry(f)?f.kitchen.laundry?.worktop:f.kitchen?.worktop;
function outline(f){
 if(worktopConfig(f))return clone(worktopConfig(f).outline);
 if(f.kitchen.shape==='U'){
  const b=bodyBounds(f),D0=runCounterDepth(f,0),D1=runCounterDepth(f,1),D2=runCounterDepth(f,2),a=extension(f,0),e=extension(f,2),l0=runDepth(f,1)+runLength(f,0),l2=runDepth(f,1)+runLength(f,2),points=[[0,0],[l0+a.length,0]];
  if(a.length)points.push([l0+a.length,a.depth],[l0,a.depth]);
  points.push([l0,D0],[D1,D0],[D1,b.d-D2],[l2,b.d-D2]);
  if(e.length)points.push([l2,b.d-e.depth],[l2+e.length,b.d-e.depth]);
  points.push([l2+e.length,b.d],[0,b.d]);
  const clean=points.filter((p,i)=>!i||p[0]!==points[i-1][0]||p[1]!==points[i-1][1]).map(([u,v])=>[b.x+(b.right?b.w-u:u),b.y+v]);
  return b.right?clean.reverse():clean;
 }
 const b=bodyBounds(f),D=counterDepth(f),a=extension(f,0),e=extension(f,1),points=[[0,0],[b.w+a.length,0]];if(a.length)points.push([b.w+a.length,a.depth],[b.w,a.depth]);points.push([b.w,D]);if(f.kitchen.shape==='straight')points.push([0,D]);else {points.push([D,D],[D,b.d]);if(e.length)points.push([e.depth,b.d],[e.depth,b.d+e.length]);points.push([0,b.d+e.length]);}const clean=points.filter((p,i)=>!i||p[0]!==points[i-1][0]||p[1]!==points[i-1][1]).map(([u,v])=>[b.x+(b.right?b.w-u:u),b.y+v]);return b.right?clean.reverse():clean;}
function frontEdges(f){const rings=topGeometry(f).rings.filter(r=>zones().signed(r)>0),b=bodyBounds(f),a=extension(f,0),edges=[],supports=worktopConfig(f)?(root.FurnishCabinetAssembly||require('./cabinet-assembly-core.js')).worktopSupports(f):[];for(const [ring,points] of rings.entries())for(let i=0;i<points.length;i++){const p=points[i],q=points[(i+1)%points.length],dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy);if(!length)continue;const normal=[dy/length,-dx/length],u=b.right?b.x+b.w-p[0]:p[0]-b.x;if(supports.some(s=>{if(Math.abs(s.normal[0]-normal[0])>.001||Math.abs(s.normal[1]-normal[1])>.001)return false;const [a,b]=s.front,axis=[b[0]-a[0],b[1]-a[1]],span=Math.hypot(...axis),project=v=>((v[0]-a[0])*axis[0]+(v[1]-a[1])*axis[1])/span;return Math.abs((p[0]-a[0])*normal[0]+(p[1]-a[1])*normal[1])<.01&&Math.min(Math.max(project(p),project(q)),span)-Math.max(Math.min(project(p),project(q)),0)>.01;})||(f.kitchen.shape==='U'?(normal[1]>0&&p[1]<=b.y+runCounterDepth(f,0)+.01||normal[1]<0&&p[1]>=b.y+b.d-runCounterDepth(f,2)-.01||normal[0]===(b.right?-1:1)&&(u<runCounterDepth(f,1)+.01||endRuns(f).some(run=>Math.abs(u-runDepth(f,1)-runLength(f,run))<.01&&extension(f,run).length>0))):normal[1]>0||f.kitchen.shape==='L'&&normal[0]===(b.right?-1:1)&&u<counterDepth(f)+.01||a.length&&normal[0]===(b.right?-1:1)&&Math.abs(u-b.w)<.01&&a.depth<counterDepth(f)))edges.push({partId:"perimeter-edge:"+(ring?ring+":":"")+i,a:p,b:q,normal});}return edges;}
function edgeParts(f){if(!hasCountertop(f))return [];const k=f.kitchen,h=dropHeight(f);if(!h)return [];const t=Math.min(k.thickness,20),parts=frontEdges(f).map(e=>({partId:e.partId,x:(e.a[0]+e.b[0])/2-e.normal[0]*t/2,y:(e.a[1]+e.b[1])/2-e.normal[1]*t/2,w:Math.abs(e.b[0]-e.a[0])||t,d:Math.abs(e.b[1]-e.a[1])||t,bottom:k.baseHeight-h,top:k.baseHeight,normal:e.normal}));if(k.shape!=='straight'){const b=bodyBounds(f),D=runCounterDepth(f,1),n=b.right?-1:1;for(const v of (k.shape==='U'?[1,-1]:[1])){const c=[b.x+(b.right?b.w-D:D),v===1?b.y+runCounterDepth(f,0):b.y+b.d-runCounterDepth(f,2)];parts.push({partId:"corner-joint:"+v,x:c[0]-n*t/2,y:c[1]-v*t/2,w:t,d:t,bottom:k.baseHeight-h,top:k.baseHeight,normal:[n,v]});}}if(edgeStyle(f)!=='reverse')return parts;const lip=Math.min(t,20),height=Math.min(10,h);return parts.flatMap(p=>[{...p,partId:p.partId+"/upper",bottom:p.bottom+height},{...p,partId:p.partId+"/lip",x:p.x-p.normal[0]*lip/2,y:p.y-p.normal[1]*lip/2,w:p.w+Math.abs(p.normal[0])*lip,d:p.d+Math.abs(p.normal[1])*lip,top:p.bottom+height}]).filter(p=>p.top>p.bottom);}
function tallCuts(f){return rawLayout(f).filter(m=>m.role==='tall').map(m=>{const D=runCounterDepth(f,m.run),n=runNormal(m),depth=runDepth(f,m.run),shift=(D-depth)/2;return rectPoly({...m,x:m.x+n[0]*shift,y:m.y+n[1]*shift,w:m.rot===90||m.rot===270?D:m.width,d:m.rot===90||m.rot===270?m.width:D});});}
function topGeometry(f){const cuts=[...tallCuts(f),...(f.kitchen.obstacleFit?.cuts||[]),...(laundryCut(f).length?[laundryCut(f)]:[])],poly=outline(f);if(!cuts.length&&!worktopConfig(f))return {poly,rings:[poly],polys:slabs(f).map(rectPoly)};const Z=zones(),pieces=Z.decompose([poly,...cuts],p=>Z.inside(p,poly)&&!cuts.some(c=>Z.inside(p,c)));return Z.outline(pieces);}
function area(f){return zones().area(topGeometry(f).polys)/1e6;}
function world(f,x,y){x*=f.flip?-1:1;const a=(f.rot||0)*Math.PI/180;return [f.cx+x*Math.cos(a)-y*Math.sin(a),f.cy+x*Math.sin(a)+y*Math.cos(a)];}
function local(f,x,y){const a=(f.rot||0)*Math.PI/180,dx=x-f.cx,dy=y-f.cy;return [(dx*Math.cos(a)+dy*Math.sin(a))*(f.flip?-1:1),-dx*Math.sin(a)+dy*Math.cos(a)];}
function baseFootprints(f){const extra=laundryParts(f).filter(p=>/^cabinet[0-9]+$/.test(p.key)).map(({furniture:p})=>{return assemblyCorners(f,p);});if(isWall(f))return [...cabinetLayout(f).filter(m=>m.role!=='empty'),...cornerLayout(f)].map(rectPoly).concat(extra).map(poly=>poly.map(p=>world(f,...p)));let pieces=topGeometry(f).polys;if(extra.length)pieces=zones().decompose([...pieces,...extra],p=>pieces.some(r=>zones().inside(p,r))||extra.some(r=>zones().inside(p,r)));if(f.kitchen.obstacleFit?.cuts.length||f.kitchen.modules.some(m=>m.role==='tall'||m.cabinetPlacement?.independent)){const Z=zones(),all=[...pieces,...cabinetLayout(f).filter(m=>m.role!=='empty').map(rectPoly),...(f.kitchen.shape!=='straight'?cornerBoards(f).map(rectPoly):[])];pieces=Z.decompose(all,p=>all.some(poly=>Z.inside(p,poly)));}return pieces.map(p=>p.map(([x,y])=>world(f,x,y)));}
function footprints(f){return [...baseFootprints(f),...sideClosureParts(f).map(p=>p.poly.map(point=>world(f,...point)))];}
function lowerBodyParts(f){if(isWall(f)){const bottom=baseElevation(f);return [...cabinetLayout(f).filter(m=>m.role!=='empty').map(m=>({p:rectPoly(m).map(p=>world(f,...p)),vertical:{bottom,top:bottom+f.kitchen.baseHeight}})),...cornerBoards(f).map(m=>({p:rectPoly(m).map(p=>world(f,...p)),vertical:{bottom:bottom+m.bottom,top:bottom+m.top}}))];}const k=f.kitchen,poly=s=>[[-s.w/2,-s.d/2],[s.w/2,-s.d/2],[s.w/2,s.d/2],[-s.w/2,s.d/2]].map(([x,y])=>world(f,x+s.x,y+s.y)),lower=cabinetLayout(f).filter(m=>m.role!=='empty');return [...(k.shape!=='straight'?[...cornerBoards(f),...cornerPlinth(f)].map(s=>({p:poly(s),vertical:{bottom:s.bottom,top:s.top}})):[]),...lower.flatMap(s=>{const cut=laundryCut(f),Z=zones(),ring=rectPoly(s),pieces=cut.length?Z.decompose([ring,cut],p=>Z.inside(p,ring)&&!Z.inside(p,cut)):[ring];return pieces.map(p=>({p:p.map(p=>world(f,...p)),vertical:{bottom:moduleMountHeight(f,s),top:moduleMountHeight(f,s)+moduleHeight(f,s)}}));}),...(hasCountertop(f)?topGeometry(f).polys:[]).map(p=>({p:p.map(([x,y])=>world(f,x,y)),vertical:{bottom:k.baseHeight,top:k.baseHeight+k.thickness}})),...edgeParts(f).map(s=>({p:poly(s),vertical:{bottom:s.bottom,top:s.top}}))];}
const sinkProducts=()=>root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);
const arrowSink=f=>sinkProducts().family(f,'arrow-sink');
const isSink=f=>f.type==='ksink'||arrowSink(f);
const isDevice=f=>isSink(f)||['stove','stove_fotile_th36b'].includes(f.type);
const sinkMode=f=>{const R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);return R.value(f,'sinkInstall');};
const cutout=f=>sinkProducts().vesselSink(f)?{w:sinkProducts().definition(f).vessel.drain,d:sinkProducts().definition(f).vessel.drain,r:sinkProducts().definition(f).vessel.drain/2}:arrowSink(f)?sinkMode(f)==='under'?{w:f.w-40,d:f.d*411/450,r:20*f.d/450}:{w:f.w-20,d:f.d*430/450,r:15*f.d/450}:sinkProducts().hobCutout(f)??{w:f.w-30,d:f.d-30};
// Rounded openings share their transforms with the production countertop.
function openingRing(f,spec=cutout(f)){if(f.sinkNotch&&!sinkProducts().vesselSink(f)){const n=f.sinkNotch;return notchedRing(spec.w,spec.d,{...n,width:n.width,depth:n.depth});}const {w,d}=spec,r=Math.max(0,Math.min(spec.r||0,w/2,d/2)),p=[];for(const [x,y,start] of [[w/2-r,d/2-r,0],[-w/2+r,d/2-r,90],[-w/2+r,-d/2+r,180],[w/2-r,-d/2+r,270]])for(let j=0;j<=8;j++){const a=(start+j*90/8)*Math.PI/180;p.push([x+r*Math.cos(a),y+r*Math.sin(a)]);}return p;}
function surfaceGeometry(host){if(host.kitchen&&!hasCountertop(host))return {poly:[],polys:[],rings:[]};const poly=[[-host.w/2,-host.d/2],[host.w/2,-host.d/2],[host.w/2,host.d/2],[-host.w/2,host.d/2]];return host.kitchen?topGeometry(host):{poly,polys:[poly],rings:[poly]};}
function onSurface(f,host){
 if(host.type!=='counter'||host.obj||host===f||host.id&&host.id===f.id)return false;
 try{if(host.kitchen)validate(host);const Z=zones(),surface=surfaceGeometry(host),rect=notchedRing(f.w,f.d,sinkProducts().vesselSink(f)?undefined:f.sinkNotch).map(p=>local(host,...world(f,...p))),pieces=Z.decompose([rect,...surface.polys],p=>Z.inside(p,rect)&&!surface.polys.some(poly=>Z.inside(p,poly)));return Z.area(pieces)<.01;}catch{return false;}
}
function support(f,list){const hosts=list.filter(h=>onSurface(f,h));return (f.counterLink&&hosts.find(h=>h.id===f.counterLink.hostId))||hosts[0]||null;}
// A measuring cell is a module's strip of the actual top, not the full run.
// It is derived only; neither module membership nor measuring edges are saved.
function measurementSurface(f,host){
 const surface=surfaceGeometry(host);if(!host.kitchen)return {...surface,moduleKey:null};
 const Z=zones(),point=local(host,f.cx,f.cy),rows=cabinetLayout(host).map(m=>{
  const n=runNormal(m),extensionDepth=m.index>=host.kitchen.modules.length?extension(host,m.run).depth:null,over=extensionDepth===null?runCounterDepth(host,m.run)-runDepth(host,m.run):extensionDepth-m.depth;
  return {...m,x:m.x+n[0]*over/2,y:m.y+n[1]*over/2,w:m.w+Math.abs(n[0])*over,d:m.d+Math.abs(n[1])*over,moduleKey:'module:'+m.index};
 }),corners=cornerLayout(host).map(m=>({...m,moduleKey:'corner:'+m.index})),contains=m=>point[0]>=m.x-m.w/2-1e-6&&point[0]<=m.x+m.w/2+1e-6&&point[1]>=m.y-m.d/2-1e-6&&point[1]<=m.y+m.d/2+1e-6;
 const candidates=rows.filter(contains),m=candidates.find(m=>host.id&&f.counterLink?.hostId===host.id&&m.index===f.counterLink.module)||candidates[0]||corners.find(contains);
 if(!m)return {...surface,moduleKey:null};
 // A shallow cabinet can sit forward of the back edge of a custom worktop.
 // Keep the side seams and front, then clip the rear extension to real material.
 if(worktopConfig(host)&&candidates.includes(m)){
  const [nx,ny]=runNormal(m),back=nx*m.x+ny*m.y-(nx?m.w:m.d)/2;
  const extra=Math.max(0,...surface.poly.map(([x,y])=>back-nx*x-ny*y));
  m.x-=nx*extra/2;m.y-=ny*extra/2;
  m.w+=Math.abs(nx)*extra;m.d+=Math.abs(ny)*extra;
 }
 const rect=rectPoly(m),geometry=Z.outline(Z.decompose([rect,...surface.polys],p=>Z.inside(p,rect)&&surface.polys.some(poly=>Z.inside(p,poly))));
 return {...geometry,moduleKey:m.moduleKey,moduleIndex:m.index,moduleName:m.moduleKey.startsWith('corner:')?'转角 '+(m.index+1):'模块 '+(m.index+1)};
}
function relativeDevices(list,base){return base?list.map(f=>isDevice(f)?{...f,counterElevation:(sinkProducts().value(f,'counterElevation')??862)-base}:f):list;}
function deviceOpenings(host,list){
 const linked=f=>!!host.id&&f.counterLink?.hostId===host.id;
 list=[host,...list.filter(v=>v!==host&&(!host.id||v.id!==host.id)),...laundryParts(host).filter(p=>p.key==='sink').map(p=>p.furniture)];
 const surfaceTop=host.kitchen?host.kitchen.baseHeight+host.kitchen.thickness+baseElevation(host):860;
 return list.filter(f=>!f.obj&&isDevice(f)&&(linked(f)||support(f,list)===host&&(isSink(f)||Math.abs((sinkProducts().value(f,'counterElevation')??862)-surfaceTop)<.5))).map(f=>{
  const m=!f.id?.endsWith(':sink')&&linked(f)&&host.kitchen?layout(host)[f.counterLink.module]:null,pose=m?{...f,...linkedPlacement(f,host,m)}:f;
  return {device:f,ring:openingRing(f).map(p=>local(host,...world(pose,...p)))};
 });
}
// Only fixed top boards are opened. Lower shelves, drawers and hardware remain
// actual solids and must be checked against the appliance rather than erased.
function deviceTopBoard(metadata,bottom,top,cabinetTop){return !!metadata.cabinetTop||!metadata.cabinetPart&&top-bottom<=50&&Math.abs(top-cabinetTop)<.1&&(metadata.cabinetBuilder?.kind==='board'||metadata.cabinetBuilder?.kind==='panel'||['top','baseTop'].includes(metadata.cabinetSection));}
function deviceBodyCuts(host,list){
 if(!host.kitchen||!hasCountertop(host))return [];
 const P=sinkProducts(),top=host.kitchen.baseHeight+host.kitchen.thickness;
 return deviceOpenings(host,list).flatMap(({device,ring})=>{
  if(P.vesselSink(device))return [];
  const basin=device.type==='ksink'&&(device.sinkNotch||device.sinkBowlHeight!==undefined||isLaundry(host)&&device.id===host.id+':sink');
  const depth=basin?P.sinkBodyDepth(device):P.height(device);
  return Number.isFinite(depth)&&depth>0?[{device,ring,top,bottom:top-depth}]:[];
 });
}

function slabGeometry(host,list,recess=false){const Z=zones(),surface=surfaceGeometry(host),cuts=deviceOpenings(host,list).map(({device,ring})=>recess&&arrowSink(device)&&sinkMode(device)==='flush'?openingRing(device,{w:device.w,d:device.d,r:12}).map(p=>local(host,...world(device,...p))):ring);return cuts.length?Z.outline(Z.decompose([...surface.polys,...cuts],p=>surface.polys.some(poly=>Z.inside(p,poly))&&!cuts.some(poly=>Z.inside(p,poly)))):surface;}
function ringArea(ring){return zones().signed(ring);}
function ringInside(point,ring){return zones().inside(point,ring);}
function deviceSignature(host,list){return deviceOpenings(host,list).map(({device:f,ring})=>[f.id,f.type,f.w,f.d,f.h,f.sinkInstall,f.sinkStyle,f.sinkBowlHeight,ring]);}
// Nominal opening within the supplied adjustable range; resizing is a layout approximation.
function validateLink(f){const l=f.counterLink;if(l===undefined)return;if(!isDevice(f)||!l||typeof l!=='object'||typeof l.hostId!=='string'||!l.hostId||l.hostId.length>200||!Number.isInteger(l.module)||l.module<0||l.module>47)throw Error('水槽／灶具的台面关联无效');
 if(l.offset!==undefined){const rule=sinkProducts().definition(f)?.linkedSurfaceOffset,o=l.offset;if(!rule||!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!['x','y'].includes(k))||![o.x,o.y].every(v=>Number.isFinite(v)&&Math.abs(v)<=rule.max))throw Error('水槽关联偏移须为有效的模块局部毫米坐标');}
}
function linkedPlacement(f,host,m){const o=f.counterLink?.offset||{x:0,y:0},a=m.rot*Math.PI/180,[cx,cy]=world(host,m.x+o.x*Math.cos(a)-o.y*Math.sin(a),m.y+o.x*Math.sin(a)+o.y*Math.cos(a));return {cx,cy,rot:((host.rot||0)+(host.flip?-m.rot:m.rot)+360)%360,flip:!!host.flip};}
function moveLinkedSink(f,host,cx,cy){
 if(!sinkProducts().definition(f)?.linkedSurfaceOffset||!f.counterLink||f.counterLink.hostId!==host?.id)throw Error('请选择已关联模块厨房的水槽');
 if(f.locked||host.locked)throw Error('请先解锁水槽与厨房');
 const m=layout(host)[f.counterLink.module];if(!m)throw Error('关联的水槽模块不存在');
 const [x,y]=local(host,cx,cy),a=m.rot*Math.PI/180,dx=x-m.x,dy=y-m.y,next={...f,cx,cy,counterLink:{...f.counterLink,offset:{x:dx*Math.cos(a)+dy*Math.sin(a),y:-dx*Math.sin(a)+dy*Math.cos(a)}}};
 fit(next,host,next.counterLink.module);return next;
}
function fit(f,host,index){const m=layout(host)[index],role=isSink(f)?'sink':'hob';if(!m||m.role!==role)throw Error('请选择对应的水槽柜或灶台柜');const angle=m.rot,depth=runDepth(host,m.run),opening=sinkProducts().hobCutout(f),margin=sinkProducts().definition(f)?.hobCutout?.moduleMargin;
 if(opening){if(Math.max(f.w,opening.w+2*margin)>m.width||Math.max(f.d,opening.d+2*margin)>depth)throw Error('灶具面板须在模块内，开孔须保留模型边距 '+margin+' mm');}
 else if(f.w>m.width-40||f.d>depth-40)throw Error('设备尺寸须在模块和柜深内保留模型边距 20 mm');
 if(f.counterLink?.offset!==undefined){validateLink(f);const o=f.counterLink.offset;if(Math.abs(o.x)+f.w/2>m.width/2+1e-6||o.y-f.d/2 < -depth/2-1e-6||o.y+f.d/2>runCounterDepth(host,m.run)-depth/2+1e-6)throw Error('水槽须完整留在关联模块内，请减小移动距离');}
 if(isLaundry(host)||opening||f.counterLink?.offset!==undefined){if(!hasCountertop(host))throw Error('请先启用台面');if(!onSurface({...f,...linkedPlacement(f,host,m)},host))throw Error('设备面板超出台面或与台面缺口相交，请调整尺寸或独立定位');}return {m,angle};}
function attach(f,host,index){if(f.locked||host.locked)throw Error('请先解锁设备与厨房');const next={...f,counterLink:{hostId:host.id,module:index}};delete next.mountHeight;fit(next,host,index);return next;}
// Explicit linking may convert an ordinary door cabinet; never replace other functions.
function attachment(list,id,hostId,index){
 const f=list.find(v=>v.id===id),host=list.find(v=>v.id===hostId);
 if(!f||!isDevice(f)||f.obj||!host||host.type!=='counter'||!host.kitchen||host.obj)throw Error('请选择有效设备与模块厨房');
 if(f.locked||host.locked)throw Error('请先解锁设备与厨房');
 if(list.some(v=>v.id!==id&&v.counterLink?.hostId===hostId&&v.counterLink.module===index))throw Error('该模块已关联设备');
 validate(host);const k=clone(host.kitchen),m=k.modules[index];let next=host;
 if(!isSink(f)&&m?.role==='door'&&!isLaundry(host)){m.role='hob';next=configure(host,k);}
 return {host:next,device:attach(f,next,index)};
}
function attachmentTargets(f,list){
 const targets=[];for(const host of list.filter(h=>h.type==='counter'&&h.kitchen&&!h.obj)){
  try{validate(host);}catch{continue;}
  for(const m of layout(host))if(m.role===(isSink(f)?'sink':'hob')||!isSink(f)&&m.role==='door'&&!isLaundry(host)){
   let reason='';try{attachment(list,f.id,host.id,m.index);}catch(e){reason=e.message;}
   targets.push({host,m,convert:m.role==='door',reason});
  }
 }return targets;
}
function normalize(list,before=[]){
 for(const f of list){if(!f.laundryHostId)continue;const host=list.find(h=>h.id===f.laundryHostId&&isLaundry(h));if(!host){delete f.laundryHostId;continue;}const bay=layout(host).find(m=>m.role==='empty');if(!bay){delete f.laundryHostId;continue;}const settings=host.kitchen.laundry.appliance;if(settings&&!f.locked)Object.assign(f,clone(settings));if(!f.locked)Object.assign(f,centerLaundryInBay({...host,locked:false},f,bay.index));}

 for(const f of list){if(!f.counterLink)continue;const host=list.find(h=>h.id===f.counterLink.hostId&&h.type==='counter'&&h.kitchen&&!h.obj);if(!host){delete f.counterLink;continue;}
  // A broken host needs explicit repair; keep its appliances and links intact.
  try{validate(host);}catch{continue;}
  const old=before.find(o=>o.id===f.id),oldHost=old&&before.find(h=>h.id===old.counterLink?.hostId);
  // Editing an attached appliance's position explicitly detaches it.
  const offsetEdited=sinkProducts().definition(f)?.linkedSurfaceOffset&&JSON.stringify(f.counterLink.offset)!==JSON.stringify(old?.counterLink?.offset);
  if(!offsetEdited&&old?.counterLink&&oldHost&&host.cx===oldHost.cx&&host.cy===oldHost.cy&&host.rot===oldHost.rot&&!!host.flip===!!oldHost.flip&&(f.cx!==old.cx||f.cy!==old.cy||f.rot!==old.rot||!!f.flip!==!!old.flip)){delete f.counterLink;continue;}
  let result;try{result=fit(f,host,f.counterLink.module);}catch(e){delete f.counterLink;continue;}
  Object.assign(f,linkedPlacement(f,host,result.m));f.counterElevation=host.kitchen.baseHeight+host.kitchen.thickness+baseElevation(host);
 }
 return normalizeSinks(list);
}
function normalizeSinks(list){for(const f of list.filter(v=>arrowSink(v)&&!v.obj&&!v.locked&&v.mountHeight===undefined)){const host=support(f,list);if(host)f.counterElevation=sinkProducts().sinkInstallation(f,host).upper;}return list;}
function validateList(list){for(const f of list){validate(f);validateLink(f);if(f.counterLink){const host=list.find(h=>h.id===f.counterLink.hostId&&h.kitchen);if(!host)throw Error('关联的厨房台面不存在');fit(f,host,f.counterLink.module);if(list.some(g=>g!==f&&g.counterLink?.hostId===host.id&&g.counterLink.module===f.counterLink.module))throw Error('同一厨房模块只能关联一件水槽或灶具');}}}
function moduleFurniture(f,m){if(m.structure?.cabinet?.version===2){if(Object.keys(m.structure).some(k=>!['w','d','h','cabinet'].includes(k))||![m.structure.w,m.structure.d,m.structure.h].every(Number.isFinite))throw Error('组件柜尺寸基准无效');const B=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js'),[cx,cy]=world(f,m.x,m.y),source={...f,...clone(m.structure),type:'cabinet',kitchen:undefined,mountHeight:0,cx,cy,rot:((f.rot||0)+(f.flip?-m.rot:m.rot)+360)%360};delete source.laundryFloorOpen;B.validate(source);if(m.cabinetPlacement?.independent){source.mountHeight=moduleMountHeight(f,m);return source;}return B.resize(source,{w:m.width,d:m.depth??f.kitchen.depth,h:moduleHeight(f,m)});}const C=cabinet(),spec=C.preset('base'),c=spec.cabinet;kitchenModuleConfig(c,m,moduleHeight(f,m),m.role==='tall'?0:dropHeight(f),f.kitchen,isWall(f));if(f.kitchen.doorOverlay!==undefined)c.doorOverlay=f.kitchen.doorOverlay;if(f.kitchen.laundry?.floorOpen&&m.role==='sink')c.plinth=0;const [cx,cy]=world(f,m.x,m.y),part={...f,kitchen:undefined,type:isWall(f)?'kitchenwall':'cabinet',w:m.width,d:m.depth??f.kitchen.depth,h:moduleHeight(f,m),cabinet:c,cx,cy,rot:((f.rot||0)+(f.flip?-m.rot:m.rot)+360)%360};if(f.kitchen.laundry?.floorOpen&&m.role==='sink')part.laundryFloorOpen=true;if(m.role==='custom'){if(!m.structure||!isWall(f)||Object.keys(m.structure).some(key=>!['w','d','h','cabinet'].includes(key))||![m.structure.w,m.structure.d,m.structure.h].every(Number.isFinite))throw Error('吊柜保留结构缺少尺寸基准');const source={...part,...clone(m.structure),type:'kitchenwall',kitchen:undefined};if(C.backThicknessAvailable(source.cabinet)&&source.cabinet.backThickness===undefined&&(m.backThickness!==undefined||f.kitchen.backThickness!==undefined))source.cabinet.backThickness=m.backThickness??f.kitchen.backThickness;C.validate(source);const target={...source,w:part.w,d:part.d,h:part.h,cx,cy,rot:part.rot,flip:part.flip};return part.h===source.h?C.validate(C.scaleWidths(source,target)):C.resize(source,target);}return part;}
// Shared 2D plan references, in the host's local frame. The module outline
// shows the installed footprint even when a leaf is open in the 3D view.
const planModuleCache=new WeakMap();
function planModules(f){
 const key=JSON.stringify([f.type,f.w,f.d,f.h,f.kitchen]),old=planModuleCache.get(f);
 if(old?.key===key)return old.rows;
 const rows=cabinetLayout(f).map(m=>{
  const ring=rectPoly(m);
  if(m.role==='empty')return {m,ring,fronts:[]};
  const unit=moduleFurniture(f,m),angle=m.rot*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const point=([x,z])=>[m.x+x*c-z*s,m.y+x*s+z*c];
  let lines;
  if(unit.cabinet.version===2){
   lines=(root.FurnishCabinetBuilder||require('./cabinet-builder-core.js')).carcassFronts(unit);
  }else{
   const frame=cabinet().carcassFrame(unit),front=frame.bodyCenter+frame.bodyDepth/2;
   lines=front<unit.d/2-1e-6?[{a:[-unit.w/2,front],b:[unit.w/2,front]}]:[];
  }
  return {m,ring,fronts:lines.map(({a,b})=>({a:point(a),b:point(b)}))};
 });
 planModuleCache.set(f,{key,rows});
 return rows;
}
function fromWall(f){if(!isWall(f)||f.obj)throw Error('请选择厨房吊柜');if(f.kitchen)return clone(f);const C=cabinet(),c=C.config(f),h=C.height(f);C.validate({...f,h,cabinet:c});return configure(f,{version:1,shape:'straight',depth:f.d,baseHeight:h,thickness:0,modules:[{run:0,width:f.w,role:'custom',structure:{w:f.w,d:f.d,h,cabinet:c}}]});}
function moduleDoorWidths(f,index){const m=cabinetLayout(f).find(m=>m.index===index);if(!m||m.role==='custom')return [];return cabinet().frontWidths(moduleFurniture(f,m),0);}
function setModuleDoorWidth(f,index,leaf,value){if(f.locked)throw Error('请先解锁柜体');const m=cabinetLayout(f).find(m=>m.index===index);if(!m||m.role==='custom')throw Error('请在内部结构编辑中调整门板');const part=cabinet().setDoorWidth(moduleFurniture(f,m),0,leaf,value),k=clone(f.kitchen);if(part.cabinet.columns[0].doorRatios)k.modules[index].doorRatios=part.cabinet.columns[0].doorRatios;return configure(f,k);}
function moduleShelfLimits(f,index,shelf){const m=cabinetLayout(f).find(m=>m.index===index);if(!m||index>=f.kitchen.modules.length||!['door','open','tall'].includes(m.role))throw Error('请选择门柜或开放格层板');return cabinet().shelfLimits(moduleFurniture(f,m),0,shelf);}
function moveModuleShelf(f,index,shelf,value){if(f.locked)throw Error('请先解锁吊柜');const m=cabinetLayout(f).find(m=>m.index===index);moduleShelfLimits(f,index,shelf);const part=cabinet().moveShelf(moduleFurniture(f,m),0,shelf,value),k=clone(f.kitchen);k.modules[index].shelves=part.cabinet.columns[0].shelves;return configure(f,k);}
function moduleShelfClearances(f,index,shelf){const m=cabinetLayout(f).find(m=>m.index===index);moduleShelfLimits(f,index,shelf);return cabinet().shelfClearances(moduleFurniture(f,m),0,shelf);}
function editModuleShelfClearance(f,index,shelf,side,value){if(f.locked)throw Error('请先解锁柜体');const m=cabinetLayout(f).find(m=>m.index===index);moduleShelfLimits(f,index,shelf);const part=cabinet().editShelfClearance(moduleFurniture(f,m),0,shelf,side,value),k=clone(f.kitchen);k.modules[index].shelves=part.cabinet.columns[0].shelves;return configure(f,k);}
function setModuleDoorAngle(f,index,leaf,value){if(f.locked)throw Error('请先解锁柜体');const m=cabinetLayout(f).find(m=>m.index===index);if(!m||['empty','drawer','open','custom'].includes(m.role))throw Error('请选择普通模块门扇');const part=cabinet().setPartOpening(moduleFurniture(f,m),{column:0,leaf},value),k=clone(f.kitchen);(k.modules[index]??k.endExtensions?.find(e=>e.run===index-k.modules.length)).doorLeaves=part.cabinet.columns[0].doorLeaves;return configure(f,k);}
function snapModuleShelf(f,index,shelf,value){const m=cabinetLayout(f).find(m=>m.index===index),limits=moduleShelfLimits(f,index,shelf),targets=cabinetLayout(f).filter(v=>v.index!==index&&v.run===m.run&&v.role==='door').flatMap(v=>moduleShelves(v,f.kitchen.baseHeight,isWall(f),plinth(f)));let next=value,best=8;for(const target of targets)if(target>=limits.min&&target<=limits.max&&Math.abs(value-target)<=best){next=target;best=Math.abs(value-target);}return next;}
function hoodHosts(f){return isWall(f)&&f.kitchen?cabinetLayout(f).filter(m=>m.role==='custom').map(m=>moduleFurniture(f,m)).filter(part=>cabinet().hoodBay(part)):[];}
function kitchenModuleConfig(c,m,h,drop=0,k={},wall=false){
 const r=drawerRules({type:wall?'kitchenwall':'counter',kitchen:k});
 c.template='kitchen-base';if(m.backThickness!==undefined||k.backThickness!==undefined)c.backThickness=m.backThickness??k.backThickness;if(m.backThickness!==undefined)c.backPanel=m.backThickness>0;else if(m.backPanel!==undefined)c.backPanel=m.backPanel;c.plinth=r.plinth;if(m.door===undefined)c.autoFrontWidth=m.width;else delete c.autoFrontWidth;if(k.doorMaxAngle!==undefined)c.doorMaxAngle=k.doorMaxAngle;if(drop)c.frontTop=h-drop;else delete c.frontTop;
 const min=r.styles?.[drawerStyle(m)]?.minHeights;if(min&&!m.drawerHeights)m={...m,drawerHeights:[h-drop-r.plinth-min[1]-min[2],min[1],min[2]]};
 const front=h-drop,drawer=Math.max(r.legacyMin,(front-r.legacyOffset)/r.defaultCount),door=m.role==='drawer'||m.role==='empty'||m.role==='open'?'none':m.door??'left';let drawers=[];
 if(m.role==='drawer'){
  drawers=m.drawerHeights?m.drawerHeights.map((height,i,values)=>({height:height-c.thickness*((i===0?1:0)+(i===values.length-1?1:0)),open:!!m.drawerOpen?.[i],...(m.drawerExtensions?{extension:m.drawerExtensions[i]}:{})})):Array.from({length:r.defaultCount},(_,i)=>({height:drawer,open:!!m.drawerOpen?.[i],...(m.drawerExtensions?{extension:m.drawerExtensions[i]}:{})}));
  // Absorb accepted sub-millimetre sum tolerance in the top box, never in the saved tiers.
  if(m.drawerHeights){const prior=drawers.slice(0,-1).reduce((sum,d)=>sum+d.height,0);drawers.at(-1).height=front-c.plinth-2*c.thickness-prior-1e-8;}
 }
 c.columns=[{...Object.fromEntries(['finish','handle','doorColor'].filter(key=>m[key]!==undefined).map(key=>[key,m[key]])),...(m.doorLimits?{doorLimits:clone(m.doorLimits)}:{}),...(m.doorRatios?{doorRatios:clone(m.doorRatios)}:{}),...(m.doorLayout?{doorLayout:clone(m.doorLayout)}:{}),...(m.doorSingleHinge!==undefined?{doorSingleHinge:m.doorSingleHinge}:{}),...(m.doorPairing!==undefined?{doorPairing:m.doorPairing}:{}),...(drawerStyle(m)==='dish-basket'?{drawerStyle:m.drawerStyle}:{}),door,doorOpen:door!=='none'&&!!m.doorOpen,...(m.doorMaxAngle!==undefined?{doorMaxAngle:m.doorMaxAngle}:{}),...(m.doorAngle!==undefined?{doorAngle:m.doorAngle}:{}),...(m.doorLeaves?{doorLeaves:clone(m.doorLeaves)}:{}),shelves:moduleShelves(m,h,wall,c.plinth),drawers}];return c;
}

function toggle(f,index,drawer,open,leaf,bay=0,lid=false,lane,section,componentId,sourceSection){if(section?.startsWith('laundry:')){if(f.locked)throw Error('柜体已锁定');const key=section.slice(8),next=clone(f),part=laundryParts(next).find(p=>p.key===key)?.furniture;if(!part||key==='sink')throw Error('请选择柜门');assemblyConfig(next,true)[key].cabinet=cabinet().toggle(part,index,drawer,lid,lane,sourceSection,leaf,undefined,componentId).cabinet;return validate(next);}if(f.locked)throw Error('请先解锁厨房');const next=clone(f),m=next.kitchen.modules[index]??next.kitchen.endExtensions?.find(e=>e.run===index-next.kitchen.modules.length&&e.length);if(m?.structure?.cabinet?.version===2){const part=moduleFurniture(next,cabinetLayout(next).find(v=>v.index===index)),B=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js'),edited=open===undefined?cabinet().toggle(part,bay,drawer,lid,lane,section,leaf,undefined,componentId):B.setOpening(part,open);m.structure={w:edited.w,d:edited.d,h:edited.h,cabinet:edited.cabinet};return validate(next);}if(m?.role==='custom'){const part=moduleFurniture(next,{...cabinetLayout(next).find(v=>v.index===index)}),edited=open===undefined?cabinet().toggle(part,bay,drawer,lid,lane,section,leaf):clone(part);if(open!==undefined)for(const col of edited.cabinet.columns){col.doorOpen=open&&col.door!=='none';if(col.doorOpen)col.doorAngle=cabinet().maxDoorAngle(edited.cabinet,col);col.doorLeaves?.forEach(state=>{state.open=col.doorOpen;if(state.open)state.angle=cabinet().maxDoorAngle(edited.cabinet,col);});if(col.top==='drawer')col.topOpen=open;for(const d of col.drawers){d.open=open;d.lanes?.forEach(v=>v.open=open);}}m.structure={w:edited.w,d:edited.d,h:edited.h,cabinet:edited.cabinet};return validate(next);}if(!m||m.role==='empty'||moduleDoor(f,m)==='none'&&m.role!=='drawer')throw Error('该模块没有柜门或抽屉');if(m.role==='drawer'){if(!Number.isInteger(drawer)||drawer<0||drawer>=drawerHeights(f,m).length)throw Error('请选择抽屉');const values=m.drawerOpen??Array(drawerHeights(f,m).length).fill(false);m.drawerOpen=[...values];m.drawerOpen[drawer]=open??!values[drawer];if(m.drawerExtensions&&m.drawerOpen[drawer]&&m.drawerExtensions[drawer]===0)m.drawerExtensions[drawer]=1;const rule=drawerStyleRule(next,m);if(rule?.minHeights){if(drawer===rule.hiddenTier&&m.drawerOpen[drawer]){m.drawerOpen[rule.outerTier]=true;if(m.drawerExtensions)m.drawerExtensions[rule.outerTier]=1;}if(drawer===rule.outerTier&&!m.drawerOpen[drawer])m.drawerOpen[rule.hiddenTier]=false;}}else if(leaf!==undefined){const count=moduleLeafCount(next,m);if(!Number.isInteger(leaf)||leaf<0||leaf>=count)throw Error('请选择有效门扇');m.doorLeaves=Array.from({length:count},(_,j)=>clone(moduleLeafState(next,m,j)));const state=m.doorLeaves[leaf];state.open=open??!state.open;if(state.open)state.angle=moduleMaxAngle(next,m,leaf);m.doorOpen=m.doorLeaves.some(s=>s.open);if(m.doorOpen)m.doorAngle=moduleMaxAngle(next,m);}else{m.doorOpen=open??!m.doorOpen;if(m.doorOpen)m.doorAngle=moduleMaxAngle(next,m);if(m.doorLeaves)m.doorLeaves.forEach(s=>{s.open=m.doorOpen;if(s.open)s.angle=moduleMaxAngle(next,m);});}return validate(next);}
function specification(f){const k=clone(f.kitchen);for(const p of Object.values(assemblyConfig({...f,kitchen:k})))if(p.cabinet?.version===3)p.cabinet=(root.FurnishCornerCabinet||require('./corner-cabinet-core.js')).specification({cabinet:p.cabinet});else if(p.cabinet?.version===2)p.cabinet=(root.FurnishCabinetBuilder||require('./cabinet-builder-core.js')).specification({cabinet:p.cabinet});[...k.modules,...(k.endExtensions||[])].forEach((m,i)=>{delete m.doorOpen;delete m.doorAngle;delete m.doorLeaves;delete m.drawerOpen;delete m.drawerExtensions;if(m.cabinetPlacement?.independent&&m.structure?.cabinet?.version===2){m.structure.cabinet=(root.FurnishCabinetBuilder||require('./cabinet-builder-core.js')).specification({cabinet:m.structure.cabinet});}else if(m.structure){const part=moduleFurniture(f,cabinetLayout(f).find(v=>v.index===i));m.structure={w:part.w,d:part.d,h:part.h,cabinet:cabinet().specification(part)};}});return k;}
function lowerOpeningZones(f,options){const C=root.FurnishCabinet||(typeof require==='function'?require('./cabinet-core.js'):null);return cabinetLayout(f).filter(m=>m.role!=='empty').flatMap(m=>C.openingZones(moduleFurniture(f,m),options).map(z=>({...z,column:m.index,...(m.role==='custom'||m.structure?.cabinet?.version===2?{bay:z.column}:{})})));}
// Clip convex obstacle pieces to a module-width strip. Front stays fixed.
function clipAxis(poly,axis,edge,sign){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],inside=sign*(a[axis]-edge)>=-1e-8,next=sign*(b[axis]-edge)>=-1e-8;if(inside)out.push(a);if(inside!==next){const t=(edge-a[axis])/(b[axis]-a[axis]);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}}return out;}
function adaptObstacles(f,plan,list=[]){
 const next=clone(f),k=next.kitchen,notes=[];if(!k||f.locked)return {furniture:next,notes};delete k.obstacleFit;validate(next);if(!k.autoAvoid)return {furniture:next,notes};
 const Z=zones(),G=root.FurnishGeometry||(typeof require==='function'?require('./layout-geometry.js'):null),R=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null),Draft=root.FurnishDraft||(typeof require==='function'?require('./floorplan-core.js'):null),obstacles=[];
 const modules=cabinetLayout(next),blocks=cornerBlocks(next),top=outline(next);
 const moduleCorners=modules.flatMap(m=>{const a=m.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return rectPoly({x:0,y:0,w:m.width,d:m.depth??k.depth}).map(([x,y])=>[m.x+x*c-y*s,m.y+x*s+y*c]);});
 const [x0,y0,x1,y1]=G.bbox([...top,...moduleCorners,...blocks.flatMap(rectPoly)]);
 const clearance=1e-7,base=baseElevation(next);
 const add=(p,vertical,name,flags={})=>{
  if(!p?.length)return;
  const polygon=p.map(([x,y])=>local(next,x,y)),[loX,loY,hiX,hiY]=G.bbox(polygon);
  // The full nominal modules, corner blocks and worktop bound every exact cut.
  if(hiX<x0-clearance||hiY<y0-clearance||loX>x1+clearance||loY>y1+clearance)return;
  obstacles.push({...flags,p:polygon,vertical:vertical?{...vertical,bottom:vertical.bottom-base,top:vertical.top-base}:null,name});};
 for(const w of plan.walls||[])add([[w[0],w[1]],[w[2],w[1]],[w[2],w[3]],[w[0],w[3]]],w[5]?.vertical||{bottom:0,top:w[4]==='low'?Math.min(1000,plan.ceilingHeight??2800):plan.ceilingHeight??2800},'墙体');
 for(const b of plan.beams||[]){const v=Draft.beamVertical(b,plan.ceilingHeight??2800);add(b.poly,v?.assumed?null:v,b.name||'房梁');}
 // Automatic trimming must not nest a kitchen into another cabinet's cavity.
 // Keep that operation's placement envelope; deliberate internal measurements
 // and collision checks use actual boards through the geometry core.
 for(const other of list){if(other.id===f.id||other.kitchen||!G.solidForCollision(other)||R.modelError(other))continue;const parts=cabinet().supported(other)?G.footprints(other).map(p=>({p,vertical:(root.FurnishDesign||require('./design-core.js')).furnitureVerticalBounds(other)})):G.bodyParts(other);const service=!isWall(f)&&!other.obj&&R.definition(other)?.rearService===true;
  // Reserve the complete service assembly behind boards, not separate pipe gaps.
  // Stone still uses actual production solids; no fictitious installation margin.
  if(service)for(const p of G.footprints(other))add(p,(root.FurnishDesign||require('./design-core.js')).furnitureVerticalBounds(other),other.name||'后部设备',{rearService:true,bodyOnly:true});
  for(const part of parts)add(part.p,part.vertical,other.name||'障碍物',{skipBody:service});}
 const overlapsHeight=(v,lo,hi)=>v&&Math.min(v.top,hi)-Math.max(v.bottom,lo)>1e-6,depths=[],cuts=[],corners=[],linked=new Set(list.filter(v=>v.counterLink?.hostId===f.id).map(v=>v.counterLink.module));
 // A role alone does not prove that equipment has been installed. Protect real
 // surface devices too, including freely placed devices without counterLink.
 for(const device of list.filter(v=>isDevice(v)&&onSurface(v,next))){const polys=G.footprints(device).map(poly=>poly.map(p=>local(next,...p)));for(const m of layout(next))if(polys.some(poly=>Z.area(Z.decompose([rectPoly(m),poly],p=>Z.inside(p,rectPoly(m))&&Z.inside(p,poly)))>.01))linked.add(m.index);}
 const usable=obstacles.map(o=>({...o,pieces:Z.decompose([o.p],p=>Z.inside(p,o.p))}));
 for(const m of modules){
  if(m.role==='empty')continue;const nominal=m.depth??k.depth,angle=m.rot*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);let back=-nominal/2,serviceBack=-nominal/2,otherBack=-nominal/2;
  for(const o of usable){if(o.skipBody||!overlapsHeight(o.vertical,o.rearService?0:plinth(f),moduleHeight(f,m)))continue;for(const piece of o.pieces){let p=piece.map(([x,y])=>[(x-m.x)*c+(y-m.y)*s,-(x-m.x)*s+(y-m.y)*c]);const inRearHalf=o.rearService&&Math.max(...p.map(v=>v[1]))<=1e-6;for(const [axis,edge,sign] of [[0,-m.width/2,1],[0,m.width/2,-1],[1,-nominal/2,1],[1,nominal/2,-1]])p=clipAxis(p,axis,edge,sign);if(p.length>2&&Math.abs(Z.signed(p))>.01){const edge=Math.max(...p.map(v=>v[1]));back=Math.max(back,edge);if(inRearHalf)serviceBack=Math.max(serviceBack,edge);else otherBack=Math.max(otherBack,edge);}}}
  const depth=Math.round((nominal/2-back)*1e6)/1e6;if(depth>=nominal-1e-5)continue;
  const rearService=serviceBack>-nominal/2+1e-6;
  if(!avoidanceRules().unoccupiedRoles.includes(m.role)&&!(m.role==='drawer'&&rearService&&otherBack<=serviceBack+1e-6)||linked.has(m.index)){notes.push(`模块 ${m.index+1} 含设备或抽屉，保留柜深，请手动核对`);continue;}
  if(depth<avoidanceRules().minDepth-1e-6){notes.push(`模块 ${m.index+1} 剩余柜深不足 ${avoidanceRules().minDepth} mm，保留原柜体，请调整位置`);continue;}
  depths.push({index:m.index,depth:Math.max(avoidanceRules().minDepth,depth),...(rearService?{rearService:true}:{})});
 }
 for(const [index,b] of blocks.entries()){
  const sx=cornerSide(next)==='right'?-1:1,sy=index===0?1:-1,min=avoidanceRules().minDepth;let ix=0,iy=0;
  for(const o of usable){if(o.skipBody||!overlapsHeight(o.vertical,o.rearService?0:plinth(f),k.baseHeight))continue;for(const piece of o.pieces){let p=piece.map(([x,y])=>[(x-b.x)*sx+b.w/2,(y-b.y)*sy+b.d/2]);for(const [axis,edge,sign] of [[0,ix,1],[0,b.w,-1],[1,iy,1],[1,b.d,-1]])p=clipAxis(p,axis,edge,sign);if(p.length<3||Math.abs(Z.signed(p))<=.01)continue;
    const xmin=Math.min(...p.map(q=>q[0])),ymin=Math.min(...p.map(q=>q[1])),xmax=Math.max(...p.map(q=>q[0])),ymax=Math.max(...p.map(q=>q[1])),options=[];
    if(xmin<=ix+1e-5&&b.w-xmax>=min-1e-6)options.push({axis:0,value:xmax,loss:(xmax-ix)*(b.d-iy)});
    if(ymin<=iy+1e-5&&b.d-ymax>=min-1e-6)options.push({axis:1,value:ymax,loss:(ymax-iy)*(b.w-ix)});
    options.sort((a,b)=>a.loss-b.loss);if(!options.length){notes.push(`转角 ${index+1} 无法从背面安全让空，请手动核对`);continue;}if(options[0].axis===0)ix=options[0].value;else iy=options[0].value;
  }}
  if(ix>1e-5||iy>1e-5)corners.push({index,width:Math.max(min,Math.round((b.w-ix)*1e6)/1e6),depth:Math.max(min,Math.round((b.d-iy)*1e6)/1e6)});
 }
 for(const o of usable){if(o.bodyOnly)continue;if(!o.vertical){if(Z.area(Z.decompose([top,o.p],p=>Z.inside(p,top)&&Z.inside(p,o.p)))>.01)notes.push(`${o.name} 高度未知，未自动减薄或切台面`);continue;}if(!overlapsHeight(o.vertical,k.baseHeight,k.baseHeight+k.thickness))continue;
  if(Z.area(Z.decompose([top,o.p],p=>Z.inside(p,top)&&Z.inside(p,o.p)))<=.01)continue;
  const protects=layout(next).filter(m=>linked.has(m.index)).some(m=>Z.area(Z.decompose([rectPoly(m),o.p],p=>Z.inside(p,rectPoly(m))&&Z.inside(p,o.p)))>.01);
  if(protects){notes.push(`${o.name} 影响已关联设备模块，台面保留并提示冲突`);continue;}
  const clipped=o.pieces.map(piece=>{let p=piece;for(const [axis,edge,sign] of [[0,-f.w/2,1],[0,f.w/2,-1],[1,-f.d/2,1],[1,f.d/2,-1]])p=clipAxis(p,axis,edge,sign);return p;}).filter(p=>p.length>2&&Math.abs(Z.signed(p))>.01),proposed=[...cuts,...clipped],remaining=Z.outline(Z.decompose([top,...proposed],p=>Z.inside(p,top)&&!proposed.some(poly=>Z.inside(p,poly))));
  if(remaining.rings.filter(r=>Z.signed(r)>0).length!==1){notes.push(`${o.name} 会切断或移除台面，保留原台面并提示冲突`);continue;}
  if(proposed.length>100){notes.push('障碍物过多，未继续自动切台面');break;}cuts.push(...clipped);
 }
 if(depths.length||cuts.length||corners.length)k.obstacleFit={depths,cuts,...(corners.length?{corners}:{})};validate(next);return {furniture:next,notes};
}
function normalizeObstacles(list,plan){
 if(!list.some(f=>f.kitchen?.autoAvoid))return list;
 // Only kitchens are changed below. Keep their snapshot, and preserve the
 // read-only obstacle identities so production mesh caches survive a commit.
 const source=list.map(f=>f.kitchen?clone(f):f);for(const f of list){if(!f.kitchen?.autoAvoid||f.locked)continue;try{f.kitchen=adaptObstacles(f,plan,source).furniture.kitchen;}catch{/* Broken models keep their existing record and review warning. */}}return list;}
function bodyParts(f){const P=root.FurnishProducts||require('./product-rules.js');return P.elevatedParts(f,nativeBodyParts(P.elevationSource(f)));}
function nativeBodyParts(f){return [...lowerBodyParts(f),...laundrySideBoards(f).map(b=>({p:rectPoly(b).map(p=>world(f,...p)),vertical:{bottom:b.bottom,top:b.top}})),...laundryParts(f).filter(p=>p.key!=='sink').flatMap(({furniture:p})=>cabinet().layout(p).map(()=>({p:rectPoly({x:0,y:0,w:p.w,d:p.d}).map(v=>world(p,...v)),vertical:{bottom:p.mountHeight,top:p.mountHeight+p.h}})).slice(0,1))];}
function openingZones(f,options){const P=(root.FurnishProducts||require('./product-rules.js'));return P.elevatedZones(f,nativeOpeningZones(P.elevationSource(f),options));}
function nativeOpeningZones(f,options){return [...lowerOpeningZones(f,options),...laundryParts(f).filter(p=>p.key!=='sink').flatMap(({key,furniture:p})=>cabinet().openingZones(p,options).map(z=>({...z,sourceSection:z.section,section:'laundry:'+key})))];}
function backComponentVersion(f){
 if(!f.kitchen)return undefined;
 try{if(f.kitchen.backThickness!==undefined||cabinetLayout(f).filter(m=>m.role!=='empty').some(m=>cabinet().backComponentVersion(cabinet().config(moduleFurniture(f,m))))||laundryParts(f).some(p=>p.furniture.cabinet&&cabinet().backComponentVersion(p.furniture.cabinet)))return sinkProducts().cabinetBackPanel.componentVersion;}catch{/* Invalid saved structures remain fingerprintable for diagnostics. */}
 return undefined;
}
function componentVersion(f,read){
 try{const C=cabinet(),configs=[...cabinetLayout(f).filter(m=>m.role!=='empty').map(m=>C.config(moduleFurniture(f,m))),...laundryParts(f).map(p=>p.furniture.cabinet).filter(Boolean)];return configs.map(read).find(Boolean);}catch{return undefined;}
}
function hardwareComponentVersion(f){return componentVersion(f,cabinet().hardwareComponentVersion);}
function spatialConfig(f,furniture=[]){if(!f.kitchen)return undefined;const k=clone(f.kitchen);
 if(isWall(f)&&sinkProducts().assemblyBounds(f))k.wallAssemblyElevationRule=1;
 if(!isWall(f)){
 const rule=sinkProducts().cabinetBuilder.deviceOpenings,legacy=f=>!f.obj&&['ksink','stove'].includes(f.type);
 let affected=false;
 try{affected=(assemblyConfig(f).sink||furniture.some(legacy))&&deviceOpenings(f,furniture).some(({device})=>legacy(device)&&!sinkProducts().vesselSink(device));}catch{/* Retained invalid cabinets still need a serializable fingerprint. */}
 k.deviceOpeningRule=affected?rule.legacyDeviceDepthVersion:rule.version;
}if(Object.values(assemblyConfig(f)).some(p=>p.enabled!==false&&[2,3].includes(p.cabinet?.version)))k.assemblyCollisionRule='all-component-carcasses-v2';const scrub=v=>{if(!v||typeof v!=='object')return;for(const key of Object.keys(v)){if(['color','doorColor','finish','surface','appearance','name'].includes(key))delete v[key];else scrub(v[key]);}};for(const m of k.modules)if(m.structure?.cabinet?.version===2)m.structure.cabinet=(root.FurnishCabinetBuilder||require('./cabinet-builder-core.js')).spatial({cabinet:m.structure.cabinet});for(const p of Object.values(assemblyConfig({...f,kitchen:k})))if(p.cabinet?.version===3)p.cabinet=(root.FurnishCornerCabinet||require('./corner-cabinet-core.js')).spatial({cabinet:p.cabinet});else if(p.cabinet?.version===2)p.cabinet=(root.FurnishCabinetBuilder||require('./cabinet-builder-core.js')).spatial({cabinet:p.cabinet});scrub(k);if(assemblyConfig(f).sink?.sinkDrain)k.sinkDrainGeometry=sinkProducts().sinkDrainModel.version;k.doorPoseRule='finite-thickness-hinges-v1';const drawerVersion=componentVersion(f,cabinet().drawerComponentVersion);if(drawerVersion)k.drawerComponentRule=drawerVersion;const backVersion=backComponentVersion(f);if(backVersion)k.backComponentRule=backVersion;const hardwareVersion=hardwareComponentVersion(f);if(hardwareVersion)k.hardwareComponentRule=hardwareVersion;return k;}
const api={planModules,relativeDevices,deviceTopBoard,deviceBodyCuts,worktopConfig,moduleMountHeight,assemblyCorners,assemblyConfig,drawerExtension,setDrawerExtension,hasSideClosures,sideClosureParts,setModuleDoorLimit,tallRules,moduleHeight,overallHeight,tallCuts,moveLinkedSink,attachment,attachmentTargets,moduleDoorWidths,setModuleDoorWidth,outerResizable,spatialConfig,alignLaundryBack,laundryNotchBoards,laundryParts,laundryHeight,laundrySideBoards,laundryBay,integrateLaundryArea,createLaundryCabinet,isLaundryAreaItem,createLaundryArea,setLaundryDoors,laundrySide,switchLaundrySides,isLaundry,hasCountertop,laundryPreset,catalogSpec,notchedRing,laundryCut,centerLaundryInBay,measurementSurface,drawerStyle,drawerStyleRule,drawerMinimum,drawerLabel,setDrawerStyle,isWall,plinthRules,plinth,baseElevation,bodyHeight,moduleRoles,fromWall,moduleShelfClearances,editModuleShelfClearance,setModuleDoorAngle,snapModuleShelf,moveModuleShelf,moduleShelfLimits,hoodHosts,drawerBoundaryTargets,resizeDrawerBoundary,drawerRules,drawerSpan,drawerHeights,setDrawerCount,setDrawerHeight,slabGeometry,ringArea,ringInside,isSink,arrowSink,sinkMode,openingRing,surfaceGeometry,onSurface,support,deviceOpenings,deviceSignature,normalizeSinks,dividerHandles,resizeDivider,depthRules,endResizeRules,extensionHandles,resizeExtension,partitionRules,cornerPartition,cornerConnections,moduleShelves,cornerShelves,adjacentOpenings,cornerLayout,runDepth,runCounterDepth,outerEdge,resizeOuter,runHandles,resizeRun,changeShape,shapeRules,runs,endRuns,runName,runNormal,runLength,cornerBlocks,adjacentSides,isDevice,cutout,roles,edgeStyles,counterDepth,extension,bodyBounds,cornerPlinth,endLayout,cabinetLayout,cornerBoards,edgeStyle,dropHeight,defaults,cornerSide,cornerBlock,validate,configure,resize,repairDimensions,layout,elevationRuns,slabs,outline,frontEdges,edgeParts,area,topGeometry,avoidanceRules,adaptObstacles,normalizeObstacles,world,local,footprints,bodyParts,validateLink,fit,attach,normalize,validateList,moduleFurniture,kitchenModuleConfig,moduleDoor,moduleLeafCount,moduleLeafState,moduleLeafAngle,moduleMaxAngle,moduleAngle,toggle,specification,openingZones};
api.editModules=editModules;
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishKitchen=api;
})(typeof globalThis!=='undefined'?globalThis:this);
