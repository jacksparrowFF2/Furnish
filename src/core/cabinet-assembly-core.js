/* Editing adapter for native combined cabinets. Keeps recipes and device links. */
(function(root){
 'use strict';
 const C=()=>root.FurnishCabinet||require('./cabinet-core.js'),K=()=>root.FurnishKitchen||require('./kitchen-core.js'),P=()=>root.FurnishProducts||require('./product-rules.js'),copy=v=>JSON.parse(JSON.stringify(v));
 const supported=f=>!!f&&(!!f.kitchen||C().supported(f));
 function shift(depth,reference,placement={}){return (placement.align==='front'?reference-depth:placement.align==='center'?(reference-depth)/2:0)+(placement.offset??0);}
 function validatePlacement(p,depth,reference,minDepth=150){const r=P().cabinetBuilder.placement;if(!p||Array.isArray(p)||typeof p!=='object'||Object.keys(p).some(k=>!['align','offset'].includes(k))||!r.alignments.includes(p.align??'back')||!Number.isFinite(p.offset??0)||Math.abs(p.offset??0)>r.maxOffset)throw Error('柜体对齐基准或前后偏移无效');if(!Number.isFinite(depth)||depth<minDepth||depth>1200||!Number.isFinite(reference))throw Error('柜深须为'+minDepth+'–1200 mm');}
 function sideboardLayout(f,c=f.cabinet){const s=c.sideboard,depths={lower:s.lowerDepth,upper:s.upperDepth,...(c.columns.some(v=>v.fridgeBay)?{fridge:s.fridgeDepth??f.d}:{})},reference=Math.max(...Object.values(depths)),rows=Object.entries(depths).map(([key,depth])=>({key,depth,back:shift(depth,reference,s.placements?.[key])})),min=Math.min(...rows.map(v=>v.back)),max=Math.max(...rows.map(v=>v.back+v.depth)),d=max-min;return {d,rows:rows.map(v=>({...v,rear:v.back-min-d/2,front:v.back-min-d/2+v.depth}))};}
 function sideboardPart(f,section,c=f.cabinet){const key=['upper','display'].includes(section)?'upper':['fridge','fridgeUpper'].includes(section)?'fridge':'lower';return sideboardLayout(f,c).rows.find(v=>v.key===key);}
 function validateSideboard(f,c=f.cabinet){const s=c.sideboard,p=s.placements;if(p!==undefined){if(!p||Array.isArray(p)||typeof p!=='object'||Object.keys(p).some(k=>!['lower','upper','fridge'].includes(k)))throw Error('餐边柜模块对齐配置无效');const layout=sideboardLayout(f,c);for(const part of layout.rows)validatePlacement(p[part.key]??{},part.depth,f.d);for(const key of Object.keys(p))if(!layout.rows.some(v=>v.key===key))throw Error('餐边柜对齐模块不存在');if(Math.abs(layout.d-f.d)>.01)throw Error('总深须与各柜体模块及前后偏移一致');}}
 function independentModule(m){return m?.cabinetPlacement?.independent===true&&m.structure?.cabinet?.version===2;}
 // These are existing host fields; edits stay atomic and validate production data.
 function editSink(f,changes){
  if(f.locked)throw Error('请先解锁柜体');const next=copy(f),p=K().assemblyConfig(next).sink;
  if(!p)throw Error('此组合没有内嵌水槽');const allowed=['w','d','module','x','y','color','sinkStyle','sinkBowlHeight','sinkNotch','sinkDrain','enabled'];
  if(!changes||Object.keys(changes).some(k=>!allowed.includes(k)))throw Error('水槽编辑字段无效');
  for(const [key,value]of Object.entries(changes))if(value===undefined)delete p[key];else p[key]=copy(value);
  if(changes.sinkStyle==='vessel'){delete p.sinkNotch;if(f.kitchen.laundry?.assembly?.sink?.sinkStyle!=='vessel')p.d=Math.min(p.d,P().definition('ksink').vessel.defaultDepth);}
  return K().validate(next);
 }
 function editPartColor(f,id,color){
  if(f.locked)throw Error('请先解锁柜体');const next=copy(f),p=K().assemblyConfig(next)[id];
  if(!p||id==='sink')throw Error('请选择附属柜箱');if(color!==undefined&&(typeof color!=='string'||!/^#[\da-f]{6}$/i.test(color)))throw Error('柜箱颜色无效');
  if(color===undefined)delete p.color;else p.color=color;return K().validate(next);
 }
 function laundryPlacement(f,m){const p=m.cabinetPlacement;if(!p)return m;const own=independentModule(m),depth=own?m.structure.d:p.depth??f.kitchen.depth,width=own?m.structure.w:m.width;validatePlacement({align:p.align,offset:p.offset},depth,f.kitchen.depth,own?K().depthRules().min:150);const reference=K().runDepth(f,m.run),rear=shift(depth,reference,p),a=(m.rot??0)*Math.PI/180,delta=rear+(depth-reference)/2,x=p.x??0;return {...m,width,depth,x:m.x+x*Math.cos(a)-Math.sin(a)*delta,y:m.y+x*Math.sin(a)+Math.cos(a)*delta,w:m.rot===90||m.rot===270?depth:width,d:m.rot===90||m.rot===270?width:depth};}
 function validateLaundry(f){for(const m of [...f.kitchen.modules,...(f.kitchen.endExtensions||[])]){const p=m.cabinetPlacement;if(p===undefined)continue;const r=P().cabinetBuilder.nativePlacement,own=independentModule(m);if(m.role==='empty'||!p||Array.isArray(p)||Object.keys(p).some(k=>!['depth','align','offset',...r.fields].includes(k))||p.independent!==undefined&&!own||!own&&r.fields.some(k=>p[k]!==undefined))throw Error('柜箱独立位置须用于组件柜结构');validatePlacement({align:p.align,offset:p.offset},p.depth,K().runDepth(f,m.run),own?K().depthRules().min:150);if(own){if(p.enabled!==undefined&&typeof p.enabled!=='boolean')throw Error('柜箱启用状态无效');if(!Number.isFinite(p.mountHeight??0)||(p.mountHeight??0)<0||(p.mountHeight??0)>r.maxBottom||!Number.isFinite(p.x??0)||Math.abs(p.x??0)>r.maxOffset||Math.abs(p.depth-m.structure.d)>.001)throw Error('柜箱安装位置或独立总深无效');}else{const rear=shift(p.depth,K().runDepth(f,m.run),p);if(rear<-.001||rear+p.depth>K().runDepth(f,m.run)+.001)throw Error('柜箱须位于连续台面总深范围内；请先调整整组台面深度');}}}
 // Freeze the current physical carcass before changing its independent inputs.
 function setModulePart(f,id,part){
  if(f.locked)throw Error('请先解锁柜体');const next=copy(f),row=modules(f).find(r=>r.id===id);if(!row?.module||part.cabinet?.version!==2)throw Error('请选择组件柜箱');
  const m=next.kitchen.modules[row.module.index]??next.kitchen.endExtensions.find(e=>e.run===row.module.index-next.kitchen.modules.length);
  m.structure={w:part.w,d:part.d,h:part.h,cabinet:copy(part.cabinet)};m.cabinetPlacement={...row.placement,depth:part.d,independent:true,mountHeight:row.module.cabinetPlacement?.mountHeight??0};
  return K().validate(next);
 }
 // Keep a unique touching side fixed when resizing a separate snapped carcass.
 // Derive contact from the existing placement; detached/ambiguous boxes keep centre.
 function setPart(f,id,part){
  if(id.startsWith('base:'))return setModulePart(f,id,part);
  if(f.locked)throw Error('请先解锁柜体');const next=copy(f),p=K().assemblyConfig(next)[id],row=placementRows(f).find(r=>r.id===id);
  if(!p||!row||part.cabinet?.version!==2)throw Error('请选择组件柜箱');
  if(/^cabinet[0-9]+$/.test(id)&&Math.abs(part.w-row.furniture.w)>1e-7){
   const a=row.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a),half=row.furniture.w/2,contacts=new Set();
   for(const other of placementRows(f)){if(other.id===id||Math.min(row.y+row.furniture.h,other.y+other.furniture.h)-Math.max(row.y,other.y)<=.001)continue;
    const points=K().assemblyCorners(f,other.furniture).map(([x,z])=>[(x-row.x)*c+(z-row.z)*s,-(x-row.x)*s+(z-row.z)*c]),xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    if(Math.min(row.furniture.d/2,Math.max(...zs))-Math.max(-row.furniture.d/2,Math.min(...zs))<=.001)continue;
    if(Math.abs(Math.max(...xs)+half)<.01)contacts.add('left');
    if(Math.abs(Math.min(...xs)-half)<.01)contacts.add('right');
   }
   if(contacts.size===1){const delta=(part.w-row.furniture.w)/2*(contacts.has('left')?1:-1);p.x=(p.x??0)+delta*c;p.y=(p.y??0)+delta*s;}
  }
  Object.assign(p,{w:part.w,d:part.d,h:part.h,cabinet:copy(part.cabinet)});return K().validate(next);
 }
 // Alignment is an explicit position edit, never a persistent size/height binding.
 function alignmentTargets(f,id){
  const rows=placementRows(f),row=rows.find(r=>r.id===id);if(!row)return [];
  const same=r=>Math.abs(((r.rot-row.rot)%360+540)%360-180)<.001;
  const score=r=>(Math.min(row.y+row.furniture.h,r.y+r.furniture.h)>Math.max(row.y,r.y)?0:20000)+Math.hypot(r.x-row.x,r.z-row.z);
  return rows.filter(r=>r.id!==id&&same(r)).sort((a,b)=>score(a)-score(b));
 }
 function alignPart(f,id,targetId,align='front'){
  if(!['front','back','center'].includes(align))throw Error('请选择前沿、后沿或中心对齐');
  const row=placementRows(f).find(r=>r.id===id),target=alignmentTargets(f,id).find(r=>r.id===targetId);
  if(!row||!target||!/^cabinet[0-9]+$/.test(id))throw Error('请选择独立柜箱及同方向的对齐柜箱');
  const a=row.rot*Math.PI/180,dx=-Math.sin(a),dz=Math.cos(a),edge=align==='front'?1:align==='back'?-1:0,
   delta=(target.x-row.x)*dx+(target.z-row.z)*dz+edge*(target.furniture.d-row.furniture.d)/2,p=K().assemblyConfig(f)[id];
  return edit(f,id,{x:(p.x??0)+delta*dx,y:(p.y??0)+delta*dz});
 }
 // Only a unique added carcass may own a new outer grip; never resize the old host.
 function outerCabinetHandles(f){
  if(!f.kitchen)return [];const b=bounds(f),edges={left:b.left,right:b.right,top:b.back,bottom:b.front},native={left:-f.w/2,right:f.w/2,top:-f.d/2,bottom:f.d/2},rows=placementRows(f).filter(r=>/^cabinet[0-9]+$/.test(r.id));
  return Object.entries(edges).flatMap(([edge,value])=>{if(Math.abs(value-native[edge])<.01)return [];const axis=['left','right'].includes(edge)?0:1,low=['left','top'].includes(edge),candidates=rows.filter(r=>{const poly=K().assemblyCorners(f,r.furniture),v=poly.map(p=>p[axis]);return Math.abs((low?Math.min(...v):Math.max(...v))-value)<.01;});if(candidates.length!==1)return [];const r=candidates[0];return [{id:r.id,edge,x:axis===0?value:r.x,z:axis===1?value:r.z}];});
 }
 function resizeCabinetEdge(f,id,edge,delta){
  if(!Number.isFinite(delta)||!['left','right','top','bottom'].includes(edge))throw Error('请选择有效柜箱外边');
  if(!outerCabinetHandles(f).some(h=>h.id===id&&h.edge===edge))throw Error('柜箱外边已变化，请重新选择');
  if(f.locked)throw Error('请先解锁柜体');if(Math.abs(delta)<1e-8)return copy(f);
  const row=placementRows(f).find(r=>r.id===id),p=K().assemblyConfig(f)[id],dx=edge==='left'?-1:edge==='right'?1:0,dz=edge==='top'?-1:edge==='bottom'?1:0,a=row.rot*Math.PI/180,axis=Math.abs(dx*Math.cos(a)+dz*Math.sin(a))>.5?'w':'d';
  return edit(f,id,{[axis]:row.furniture[axis]+delta,x:(p.x??0)+dx*delta/2,y:(p.y??0)+dz*delta/2});
 }
 function modules(f){
  if(f.cabinet?.sideboard){const s=f.cabinet.sideboard;return sideboardLayout(f).rows.map(v=>({...v,id:v.key,label:{lower:'下柜与连续台面',upper:'展示柜与上柜',fridge:'冰箱位与顶柜'}[v.key],placement:s.placements?.[v.key]??{align:'back',offset:0}}));}
  if(f.kitchen)return [...K().cabinetLayout(f).map(m=>({id:'base:'+m.index,label:(independentModule(m)?'柜箱组 ':m.role==='empty'?'预留空位 ':K().isWall(f)?'吊柜 ':'地柜 ')+(m.index+1),depth:m.depth??f.kitchen.depth,width:m.width,placement:m.cabinetPlacement??{align:'back',offset:0},module:m,...(m.structure?.cabinet?.version===2?{furniture:K().moduleFurniture(f,m)}:{})})),...K().laundryParts(f).map(p=>({id:p.key,label:p.furniture.name,depth:p.furniture.d,width:p.furniture.w,furniture:p.furniture}))];return C().supported(f)?[{id:'body',label:f.name||'柜箱',depth:f.d,width:f.w,furniture:f}]:[];
 }
 function edit(f,id,values){
  if(f.locked)throw Error('请先解锁柜体');let next=copy(f);if(!supported(next))throw Error('请选择洗衣区或餐边柜');const row=modules(next).find(v=>v.id===id);if(!row)throw Error('柜体模块不存在');
  if(id==='body'){const {depth,align,offset,...rest}=values;return C().resize(next,{...next,...rest,...(depth!==undefined?{d:depth}:{})});}
  if(next.cabinet?.sideboard){const s=next.cabinet.sideboard;if(s.fridgeDepth===undefined&&next.cabinet.columns.some(c=>c.fridgeBay))s.fridgeDepth=f.d;if(values.depth!==undefined)s[{lower:'lowerDepth',upper:'upperDepth',fridge:'fridgeDepth'}[id]]=values.depth;if(values.depth!==undefined||values.align!==undefined||values.offset!==undefined){(s.placements??={})[id]={...row.placement,...(values.align!==undefined?{align:values.align}:{}),...(values.offset!==undefined?{offset:values.offset}:{})};}next.d=sideboardLayout(next).d;return C().validate(next);}
    if(id.startsWith('base:')){const m=next.kitchen.modules[row.module.index]??next.kitchen.endExtensions.find(e=>e.run===row.module.index-next.kitchen.modules.length);if(row.furniture?.cabinet?.version===2&&(independentModule(m)||['h','w','d','mountHeight','x'].some(k=>values[k]!==undefined))){const B=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js'),part=B.resize(row.furniture,{w:values.w??row.furniture.w,d:values.depth??values.d??row.depth,h:values.h??row.furniture.h});next=setModulePart(next,id,part);const target=next.kitchen.modules[row.module.index]??next.kitchen.endExtensions.find(e=>e.run===row.module.index-next.kitchen.modules.length);for(const k of ['align','offset','mountHeight','x'])if(values[k]!==undefined)target.cabinetPlacement[k]=values[k];return K().validate(next);}m.cabinetPlacement={depth:row.depth,...row.placement,...values};return K().validate(next);}
  const p=K().assemblyConfig(next,true)[id],oldDepth=p.d,oldY=p.y??0;for(const key of ['w','d','h','mountHeight','x','y','rot'])if(values[key]!==undefined)p[key]=values[key];if(values.depth!==undefined)p.d=values.depth;
  if(values.align!==undefined||values.offset!==undefined||values.depth!==undefined){const oldRear=oldY+(next.d-oldDepth)/2,alignment=values.align??'custom',offset=values.offset??(alignment==='custom'?oldRear:0);p.y=shift(p.d,next.d,{align:alignment,offset})+(p.d-next.d)/2;}
  if(p.cabinet?.version===3){const Corner=root.FurnishCornerCabinet||require('./corner-cabinet-core.js');Corner.validate({...row.furniture,w:p.w,d:p.d,h:p.h});return K().validate(next);}
  if(p.cabinet?.version===2){const B=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js'),old=row.furniture,resized=B.resize(old,{w:p.w,d:p.d,h:p.h});next=setPart(f,id,resized);const target=K().assemblyConfig(next,true)[id];for(const key of ['mountHeight','x','y','rot'])if(values[key]!==undefined)target[key]=p[key];if(values.align!==undefined||values.offset!==undefined||values.depth!==undefined)target.y=p.y;}
  return K().validate(next);
 }
 function addCabinet(f,{open=false}={}){if(f.locked||!f.kitchen)throw Error('请选择已解锁洗衣区');const B=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js'),next=copy(f),a=K().assemblyConfig(next,true);if(Object.keys(a).length>=P().cabinetBuilder.maxBoxes)throw Error('洗衣区分区最多24个');let n=1;while(a['cabinet'+n])n++;const key='cabinet'+n;let part=B.create();part=B.update(part,{boxId:'box1'},{w:Math.min(600,f.w),d:Math.min(350,f.d),h:700});if(!open)part=B.add(part,'door',{boxId:'box1'}).furniture;a[key]={w:part.w,d:part.d,h:part.h,mountHeight:f.kitchen.baseHeight+f.kitchen.thickness+600,x:-f.w/2+part.w/2,y:(part.d-f.d)/2,cabinet:part.cabinet};return {furniture:K().validate(next),id:key};}
 function removeCabinet(f,id){if(f.locked||!/^cabinet[0-9]+$/.test(id)||!K().assemblyConfig(f)[id])throw Error('仅可移除新增的独立柜箱');const next=copy(f);delete K().assemblyConfig(next,true)[id];return K().validate(next);}
 function placementRows(f){return modules(f).filter(r=>[2,3].includes(r.furniture?.cabinet?.version)).map(row=>{const [x,z]=K().local(f,row.furniture.cx,row.furniture.cy);return {...row,x,z,rot:row.module?.rot??K().assemblyConfig(f)[row.id]?.rot??0,y:row.module?(row.module.cabinetPlacement?.mountHeight??0):row.furniture.mountHeight-K().baseElevation(f)};});}
 function opening(f){if(!f.kitchen)return null;const upper=placementRows(f).find(r=>r.id==='upper');if(!upper)return null;const bottom=f.kitchen.baseHeight+(K().hasCountertop(f)?f.kitchen.thickness:0),top=upper.y,left=Math.max(-f.w/2,upper.x-upper.furniture.w/2),right=Math.min(f.w/2,upper.x+upper.furniture.w/2);return top>bottom&&right>left?{left,right,x:(left+right)/2,bottom,top,w:right-left,h:top-bottom,front:f.d/2}:null;}
 function setOpening(f,open){if(f.locked||typeof open!=='boolean')throw Error('请选择已解锁柜体及有效开合状态');if(K().isLaundry(f))return K().setLaundryDoors([f],f.id,open)[0];let next=copy(f);if(next.kitchen){for(const m of K().cabinetLayout(next).filter(m=>m.role!=='empty'))if(m.structure||m.role==='drawer'||K().moduleDoor(next,m)!=='none')next=K().toggle(next,m.index,undefined,open);const B=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js');for(const [key,p]of Object.entries(K().assemblyConfig(next)))if([2,3].includes(p.cabinet?.version)){const part=K().laundryParts(next).find(r=>r.key===key)?.furniture;if(part&&(p.cabinet.version!==3||p.cabinet.door.enabled))p.cabinet=(p.cabinet.version===3?(root.FurnishCornerCabinet||require('./corner-cabinet-core.js')):B).setOpening(part,open).cabinet;}return next;}const c=C().config(next),display=c.sideboard?new Set(C().sideboardDisplayGroups(next).map(p=>p.column)):new Set();for(const [i,col]of c.columns.entries()){if(C().frontDoor(next,i,c)!=='none'){col.doorOpen=open;col.doorAngle=open?C().maxDoorAngle(c,col):0;if(col.doorLeaves)col.doorLeaves.forEach((state,leaf)=>Object.assign(state,{open,angle:open?C().maxDoorAngle(c,col,undefined,leaf):0}));if(C().splitDoors(c,col))for(const section of ['lower','upper'])(col.doorSections??={})[section]={open,angle:open?C().maxDoorAngle(c,col,section):0};}if(display.has(i)&&C().displayDoor(col)!=='none'){col.displayOpen=open;col.displayAngle=open?C().maxDoorAngle(c,col,'display'):0;}for(const d of col.drawers){d.open=open;d.extension=open?1:0;d.lanes?.forEach(l=>Object.assign(l,{open,extension:open?1:0}));}if(col.top==='drawer')col.topOpen=open;}return C().validate({...next,cabinet:c});}
 // Use the Lego drop solver; translate only at the native assembly boundary.
 // Adding beside an old base must not recenter/resize that base or its devices.
 function drop(f,payload,point){
  if(f.locked||!f.kitchen)throw Error('请选择已解锁洗衣区');if(!point||![point.x,point.y].every(Number.isFinite))throw Error('请在正视柜体区域安装');
  if(payload.kind==='corner90'){const Corner=root.FurnishCornerCabinet||require('./corner-cabinet-core.js'),next=copy(f),part=Corner.validate(copy(payload.params)),a=K().assemblyConfig(next,true);if(Object.keys(a).length>=P().cabinetBuilder.maxBoxes)throw Error('组合模块已满');let x=point.x,z=0,rot=0;if(point.elevation!==undefined){const view=K().elevationRuns(f).find(v=>v.run===point.elevation);if(!view)throw Error('正视图已变化，请重新放置');rot=view.assemblyOnly?Number(String(view.run).split(':')[1]):K().layout(f).find(m=>m.run===view.run).rot;const key=Object.keys(view.furniture.kitchen.assembly??{})[0],target=key?view.furniture.kitchen.assembly[key]:K().cabinetLayout(view.furniture).find(m=>view.indices[m.index]!==null),source=key?K().assemblyConfig(f)[key]:K().cabinetLayout(f).find(m=>m.index===(target.index>=view.indices.length?view.endIndex:view.indices[target.index]));if(!source||!target)throw Error('此视图缺少安装基准');const dx=point.x-(target.x??0),angle=rot*Math.PI/180;x=(source.x??0)+dx*Math.cos(angle);z=(source.y??0)+dx*Math.sin(angle);}let n=1;while(a['cabinet'+n])n++;const id='cabinet'+n;a[id]={w:part.w,d:part.d,h:part.h,x,y:z,rot,mountHeight:Math.max(0,point.y),color:part.color,name:part.name,cabinet:copy(part.cabinet)};K().validate(next);return {furniture:next,id,selected:{boxId:'corner90'},preview:{furniture:part}};}const B=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js'),allRows=placementRows(f),elevation=point.elevation===undefined?null:K().elevationRuns(f).find(r=>r.run===point.elevation),rows=elevation?K().cabinetLayout(elevation.furniture).flatMap(m=>{const index=m.index>=elevation.indices.length?elevation.endIndex:elevation.indices[m.index],r=allRows.find(r=>r.module?.index===index);return r?[{...r,x:m.x,z:m.y}]:[];}).concat(placementRows(elevation.furniture).filter(r=>!r.module).map(r=>({...allRows.find(a=>a.id===r.id),x:r.x,z:r.z,y:r.y}))):allRows,boxes=rows.flatMap(row=>B.layout(row.furniture.cabinet?.version===3?(root.FurnishCornerCabinet||require('./corner-cabinet-core.js')).derived(row.furniture):row.furniture).map(p=>({row,p,x:row.x+p.x,y:row.y+p.y}))),adding=['box','assembly'].includes(payload.kind);
  const hit=adding?boxes.reduce((a,b)=>!a||Math.hypot(point.x-b.x,point.y-b.y-b.p.box.h/2)<Math.hypot(point.x-a.x,point.y-a.y-a.p.box.h/2)?b:a,null):boxes.find(v=>point.x>=v.x-v.p.box.w/2&&point.x<=v.x+v.p.box.w/2&&point.y>=v.y&&point.y<=v.y+v.p.box.h);
  if(!hit)throw Error('请将组件拖入柜箱内部');if(hit.row.furniture.cabinet?.version===3)throw Error('L型转角柜为整体参数组件，请在参数面板编辑');const row=hit.row,source=row.furniture,local={x:point.x-row.x,y:point.y-row.y};let movedSource;const result=payload.move&&payload.module!==row.id?(()=>{const previous=allRows.find(v=>v.id===payload.module);if(!previous)throw Error('原组件所属模块不存在');const moved=B.transfer(previous.furniture,payload.move,source,local);movedSource={row:previous,furniture:moved.source};return moved;})():payload.move?B.move(source,payload.move,local):payload.kind==='assembly'?B.insert(source,payload.params,local):B.drop(source,payload.kind,local,payload.params),before=B.layout(source)[0],after=B.layout(result.furniture),anchor=after.find(p=>p.box.id===before.box.id),position={x:row.x+before.x-anchor.x,y:row.y+before.y-anchor.y,z:row.z+before.z-anchor.z};
  let next=copy(f),id=row.id,part=result.furniture,selected=result.selected;
  if(adding){const existing=new Set(source.cabinet.boxes.map(b=>b.id)),added=result.furniture.cabinet.boxes.filter(b=>!existing.has(b.id)).map(copy);delete added[0].attach;part=B.fit({...B.create(),cabinet:{version:2,boxes:added}});B.validate(part);const rootBefore=after.find(p=>p.box.id===added[0].id),rootAfter=B.layout(part)[0];position.x+=rootBefore.x-rootAfter.x;position.y+=rootBefore.y-rootAfter.y;position.z+=rootBefore.z-rootAfter.z;if(row.module&&!independentModule(row.module)&&added[0]&&result.furniture.cabinet.boxes.find(b=>b.id===added[0].id)?.attach?.side==='top'&&K().hasCountertop(f))position.y=Math.max(position.y,f.kitchen.baseHeight+f.kitchen.thickness);
   for(const b of B.layout(part))for(const other of boxes){const overlap=(a,b,c,d)=>Math.min(b,d)-Math.max(a,c)>1e-6;if(overlap(position.x+b.x-b.box.w/2,position.x+b.x+b.box.w/2,other.x-other.p.box.w/2,other.x+other.p.box.w/2)&&overlap(position.y+b.y,position.y+b.top,other.y,other.row.y+other.p.top)&&overlap(position.z+b.z-b.box.d/2,position.z+b.z+b.box.d/2,other.row.z+other.p.z-other.p.box.d/2,other.row.z+other.p.z+other.p.box.d/2))throw Error('柜箱实体相互重叠，请更换拼接位置');}
   const a=K().assemblyConfig(next,true);if(Object.keys(a).length>=P().cabinetBuilder.maxBoxes)throw Error('洗衣区分区最多24个');let n=1;while(a['cabinet'+n])n++;id='cabinet'+n;const actual=allRows.find(v=>v.id===row.id),angle=(actual.rot??0)*Math.PI/180,dx=position.x-row.x,dz=position.z-row.z,stored=elevation?{x:actual.x+dx*Math.cos(angle)-dz*Math.sin(angle),z:actual.z+dx*Math.sin(angle)+dz*Math.cos(angle)}:position;a[id]={rot:actual.rot??0,w:part.w,d:part.d,h:part.h,mountHeight:position.y,x:stored.x,y:stored.z,cabinet:part.cabinet};if(!a[id].rot)delete a[id].rot;const own=K().laundryParts(next).find(p=>p.key===id).furniture,poly=K().assemblyCorners(next,own),bottom=position.y,top=bottom+part.h,Z=()=>root.FurnishZoneGeometry||require('./zone-geometry.js'),overlap=q=>Z().area(Z().decompose([poly,q],p=>Z().inside(p,poly)&&Z().inside(p,q)))>.001;for(const other of allRows){const low=other.y,high=low+other.furniture.h;if(Math.min(top,high)-Math.max(bottom,low)>1e-6&&overlap(K().assemblyCorners(f,other.furniture)))throw Error('新增柜箱与原组合模块重叠，请更换位置');}for(const corner of K().cornerLayout(f))if(bottom<f.kitchen.baseHeight&&top>0&&overlap([[corner.x-corner.w/2,corner.y-corner.d/2],[corner.x+corner.w/2,corner.y-corner.d/2],[corner.x+corner.w/2,corner.y+corner.d/2],[corner.x-corner.w/2,corner.y+corner.d/2]]))throw Error('新增柜箱与原转角柜重叠，请更换位置');
  }else if(row.module)Object.assign(next,setModulePart(next,row.id,part));else Object.assign(K().assemblyConfig(next,true)[id],{w:part.w,d:part.d,h:part.h,cabinet:part.cabinet});
  if(movedSource){const {row:r,furniture:p}=movedSource;if(r.module)Object.assign(next,setModulePart(next,r.id,p));else Object.assign(K().assemblyConfig(next,true)[r.id],{w:p.w,d:p.d,h:p.h,cabinet:p.cabinet});}
  K().validate(next);return {furniture:next,id,selected,preview:{furniture:part,selected,position,elevation:point.elevation,flip:elevation?!!elevation.furniture.flip:!!f.flip},target:row.id};
 }
 function componentizePart(f,options={}){if(f.cabinet?.version!==2&&options.sideCuts?.length)return (root.FurnishCabinetProfiles||require('./cabinet-component-profiles.js')).convert(f,options);try{return componentizeSimplePart(f,options);}catch(error){const P=root.FurnishCabinetProfiles||require('./cabinet-component-profiles.js');return P.convert(f,options);}}
 function componentizeKitchen(f){if(!f.kitchen)return copy(f);const out=copy(f);for(const m of K().cabinetLayout(f).filter(m=>m.role!=='empty')){const p=componentizePart(K().moduleFurniture(f,m),{floorOpen:!!f.kitchen.laundry?.floorOpen&&m.role==='sink',sideCuts:K().adjacentOpenings(f,m,K().cornerLayout(f),false).map(o=>({...o,bottom:K().plinth(f)+18,top:f.kitchen.baseHeight-18}))}),target=out.kitchen.modules[m.index]??out.kitchen.endExtensions.find(e=>e.run===m.index-out.kitchen.modules.length);target.structure={w:p.w,d:p.d,h:p.h,cabinet:p.cabinet};for(const key of ['door','doorOpen','doorAngle','doorMaxAngle','doorLeaves','doorLimits','doorRatios','doorLayout','doorPairing','doorSingleHinge','shelves','drawerHeights','drawerOpen','drawerExtensions','drawerStyle','backThickness','backPanel','finish','handle','doorColor'])delete target[key];}for(const {key,furniture:p}of K().laundryParts(f).filter(p=>p.key!=='sink')){const target=K().assemblyConfig(out,true)[key];Object.assign(target,{cabinet:(p.cabinet?.version===3?p:componentizePart(p)).cabinet,w:p.w,d:p.d,h:p.h});}return K().validate(out);}
 function componentizeSimplePart(f,{floorOpen=false}={}){
  const B=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js');if(B.is(f))return B.validate(copy(f));const c=C().config(f),source=copy(f);source.type='cabinet';delete source.kitchen;delete source.laundryFloorOpen;
  if(!['wall','base','kitchen-base','storage','book'].includes(c.template)||c.frontTop!==undefined||c.columns.some(p=>p.pegboard||p.top==='drawer'))throw Error('此原柜结构尚不能无损转为乐高组件');
  const full=C().doorOverlay(f,c)==='full',cfg=copy(c);delete cfg.autoFrontWidth;cfg.template='storage';cfg.doorOverlay=full?'full':'inset';
  for(let i=0;i<cfg.columns.length;i++){const count=C().frontLeafCount(f,i,c);if(count>2)throw Error('此原柜超过双扇的自动门组尚不能无损转换');cfg.columns[i].door=count===2?'double':C().frontDoor(f,i,c);}
  source.cabinet=cfg;const out=B.upgrade(source,{frontBand:full});for(const b of out.cabinet.boxes){if(full)b.frontBand=true;if(floorOpen){b.bottom=false;b.backBottom=c.plinth+c.thickness;}}
  B.validate(B.fit(out));const M=root.FurnishCabinetMotion||require('./cabinet-motion.js'),signature=value=>M.boards(value,{includeStatic:true}).map(v=>JSON.stringify({poly:v.poly.map(p=>p.map(n=>Math.round(n*10000)/10000)).sort(),bottom:Math.round(v.bottom*10000)/10000,top:Math.round(v.top*10000)/10000,phase:Math.round((v.phase??0)*10000)/10000,motion:v.motion?{axis:v.motion.axis,angle:v.motion.angle,travel:v.motion.travel}:null,pivot:v.motion?.pivot?.map(n=>Math.round(n*10000)/10000)})).sort();if(JSON.stringify(signature(f))!==JSON.stringify(signature(out)))throw Error('此柜生产板件或开合尚不能无损转换，原结构已保留');return out;
 }
 function componentizeLaundry(f){return K().isLaundry(f)?componentizeKitchen(f):copy(f);}
 // Editing explicitly replaces the former empty span with an independent
 // ordinary carcass. Legacy conversion remains lossless for read-only callers.
 function editableKitchen(f){
  const next=componentizeKitchen(f);if(!K().isLaundry(next))return next;
  const B=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js');
  for(const m of next.kitchen.modules.filter(m=>m.role==='empty')){
   const b=B.box();Object.assign(b,{w:m.width,d:next.kitchen.depth,h:next.kitchen.baseHeight,bottom:false,backThickness:0,thickness:next.kitchen.laundry.sidePanels?.thickness??b.thickness});
   const part=B.fit({...B.create(),cabinet:{version:2,boxes:[b]}});B.validate(part);
   m.role='open';m.structure={w:part.w,d:part.d,h:part.h,cabinet:part.cabinet};
  }
  delete next.kitchen.laundry.sidePanels;delete next.kitchen.laundry.appliance;
  for(const row of modules(next).filter(r=>r.module&&r.furniture?.cabinet?.version===2))Object.assign(next,setModulePart(next,row.id,row.furniture));
  return K().validate(next);
 }
 function createLaundryCabinet(source,makeId,side){
  const items=K().createLaundryCabinet(source,makeId,side),host=editableKitchen(items[0]),S=root.FurnishSnapping||require('./snapping.js');items[0]=host;
  for(let i=1;i<items.length;i++)if(P().supportsAction(items[i],'alignLaundryBay')){
   const target=S.cabinetTargets(items[i],{furniture:[host]}).find(t=>t.moduleId==='base:1');
   if(!target)throw Error('新建洗衣柜的实际净空无法容纳设备');items[i]=S.alignCabinet(items[i],target,{furniture:[host]});delete items[i].laundryHostId;
  }
  return items;
 }
 const Z=()=>root.FurnishZoneGeometry||require('./zone-geometry.js');
 function validateWorktop(f){const value=K().worktopConfig(f);if(value===undefined)return;const r=P().cabinetBuilder.worktop;if(!f.kitchen||K().isWall(f)||!value||Array.isArray(value)||Object.keys(value).some(k=>k!=='outline')||!Array.isArray(value.outline)||value.outline.length>r.maxVertices)throw Error('异形台面轮廓无效');const poly=value.outline;Z().validatePolygon(poly);if(poly.length<4||poly.some((p,i)=>{const q=poly[(i+1)%poly.length];return p[0]!==q[0]&&p[1]!==q[1];}))throw Error('异形台面须为无自交的直角多边形');const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]);if([...xs,...ys].some(n=>Math.abs(n)>r.maxSpan)||Math.max(...xs)-Math.min(...xs)>r.maxSpan||Math.max(...ys)-Math.min(...ys)>r.maxSpan)throw Error('异形台面超出设计范围');if(Math.abs(Z().signed(poly))<10000)throw Error('台面有效面积过小');}
 function setWorktop(f,outline){if(f.locked||!f.kitchen||K().isWall(f)||!K().hasCountertop(f))throw Error('请选择已解锁且有台面的地柜');const next=copy(f),host=K().isLaundry(next)?next.kitchen.laundry:next.kitchen;if(outline===null)delete host.worktop;else{const poly=copy(outline);if(Z().signed(poly)<0)poly.reverse();host.worktop={outline:poly};}validateWorktop(next);return K().validate(next);}
 // Facing directions are a command boundary; saved outlines and the local API stay canonical.
 // Rebuild from the native surface and actual carcasses meeting its underside.
 function worktopSupports(f){
  const B=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js'),height=f.kitchen.baseHeight,overhang=Math.max(0,K().counterDepth(f)-f.kitchen.depth),result=[];
  for(const row of placementRows(f)){
   const Corner=root.FurnishCornerCabinet||require('./corner-cabinet-core.js');if(Corner.is(row.furniture)){if(Math.abs(row.y+row.furniture.h-height)>.01)continue;const a=row.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a),tr=([x,z])=>[row.x+x*c-z*s,row.z+x*s+z*c];for(const v of Corner.supports(row.furniture,overhang))result.push({id:row.id,poly:v.poly.map(tr),front:v.front.map(tr),normal:[v.normal[0]*c-v.normal[1]*s,v.normal[0]*s+v.normal[1]*c]});continue;}
   const a=row.rot*Math.PI/180,c=Math.round(Math.cos(a)),s=Math.round(Math.sin(a)),transform=([x,z])=>[row.x+x*c-z*s,row.z+x*s+z*c];
   for(const p of B.layout(row.furniture)){
    if(Math.abs(row.y+p.y+p.box.h-height)>.01)continue;let left=p.x-p.box.w/2,right=p.x+p.box.w/2,rear=p.z-p.box.d/2,front=p.z+p.box.d/2;
    if(p.box.carcass===false){
     const M=root.FurnishCabinetMotion||require('./cabinet-motion.js'),boards=M.boards(row.furniture,{includeStatic:true}).filter(b=>b.metadata?.cabinetBuilder?.boxId===p.box.id&&['box','board','panel'].includes(b.metadata.cabinetBuilder.kind)&&Math.abs(b.top-p.top)<.01);
     if(!boards.length)continue;const xs=boards.flatMap(b=>b.poly.map(p=>p[0])),zs=boards.flatMap(b=>b.poly.map(p=>p[1]));left=Math.min(...xs);right=Math.max(...xs);rear=Math.min(...zs);front=Math.max(...zs);
    }
    result.push({id:row.id,poly:[[left,rear],[right,rear],[right,front+overhang],[left,front+overhang]].map(transform),front:[[left,front+overhang],[right,front+overhang]].map(transform),normal:[-s,c]});
   }
  }
  return result;
 }
 function generateWorktop(f){
  const base=setWorktop(f,null),rings=[K().outline(base),...worktopSupports(base).map(p=>p.poly)],pieces=Z().decompose(rings,p=>rings.some(r=>Z().inside(p,r))),outline=Z().outline(pieces).rings;
  if(outline.length!==1)throw Error('同高度柜箱与主台面不连续或围成内孔，请先调整柜箱或手动编辑台面');
  return setWorktop(f,outline[0]);
 }
 function extendWorktopFacing(f,values={}){const side=values.side??'left';return extendWorktop(f,{...values,side:f.flip?(side==='left'?'right':side==='right'?'left':side):side});}
 function extendWorktop(f,{side='left',width=300,depth=f.d,offset=0}={}){const r=P().cabinetBuilder.worktop;if(!['left','right'].includes(side)||![width,depth,offset].every(Number.isFinite)||width<20||width>r.maxSpan||depth<50||depth>r.maxSpan)throw Error('请填写有效台面延伸尺寸');const poly=K().outline(f),xs=poly.map(p=>p[0]),left=Math.min(...xs),right=Math.max(...xs),x=side==='left'?left-width:right-1,y=-f.d/2+offset,rect=[[x,y],[x+width+1,y],[x+width+1,y+depth],[x,y+depth]],pieces=Z().decompose([poly,rect],p=>Z().inside(p,poly)||Z().inside(p,rect)),rings=Z().outline(pieces).rings;if(rings.length!==1)throw Error('台面延伸必须与原台面连成一体');return setWorktop(f,rings[0]);}
 function moveWorktopVertex(f,index,target){return setWorktop(f,Z().moveOrthogonalVertex(K().outline(f),index,target));}
 function bounds(f){const points=[...K().outline(f),...modules(f).filter(r=>r.module&&r.furniture).flatMap(r=>K().assemblyCorners(f,r.furniture)),...K().laundryParts(f).filter(p=>p.key!=='sink').flatMap(({furniture:p})=>{return K().assemblyCorners(f,p);})],left=Math.min(-f.w/2,...points.map(p=>p[0])),right=Math.max(f.w/2,...points.map(p=>p[0])),back=Math.min(-f.d/2,...points.map(p=>p[1])),front=Math.max(f.d/2,...points.map(p=>p[1])),top=Math.max(K().overallHeight(f),...K().laundryParts(f).filter(p=>p.key!=='sink').map(({furniture:p})=>p.mountHeight-K().baseElevation(f)+p.h));return {left,right,back,front,bottom:0,top,w:right-left,d:front-back,h:top};}
 function spatialIssues(f){
  const entries=[...(f.kitchen?.modules||[]).map((m,i)=>({m,i})),...(f.kitchen?.endExtensions||[]).map(m=>({m,i:f.kitchen.modules.length+m.run}))],own=new Set([...entries.flatMap(({m,i})=>independentModule(m)&&m.cabinetPlacement.enabled!==false?['module:'+i]:[]),...K().laundryParts(f).filter(p=>[2,3].includes(p.furniture.cabinet?.version)).map(p=>'laundry:'+p.key)]);if(!own.size)return [];
  const M=root.FurnishCabinetMotion||require('./cabinet-motion.js'),G=root.FurnishGeometry||require('./layout-geometry.js'),parts=M.solidParts(f,{}),group=p=>p.boardKey?.match(/^(module:[0-9]+|laundry:[^/]+)\//)?.[1]??(p.boardKey?.startsWith('台面:')?'worktop':null),issues=[],seen=new Set();
  for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){const a=parts[i],b=parts[j],x=group(a),y=group(b);if(!x||!y||x===y||!own.has(x)&&!own.has(y))continue;const key=[x,y].sort().join('|');if(seen.has(key)||!G.verticalOverlap(f,f,[a.vertical,b.vertical])||!G.polygonOverlap(M.section(a,b.vertical),M.section(b,a.vertical),1e-6))continue;seen.add(key);const label=v=>v==='worktop'?'连续台面':v.startsWith('module:')?'柜箱 '+(Number(v.slice(7))+1):modules(f).find(r=>r.id===v.slice(8))?.label??'附属柜';issues.push({kind:'assembly',id:f.id,name:f.name,component:x,otherComponent:y,message:label(x)+'与'+label(y)+'的实际板件相交，请调整柜箱位置、尺寸或台面；两者不会自动互相拉伸'});}
  return issues;
 }
 const api={editSink,editPartColor,worktopSupports,generateWorktop,outerCabinetHandles,resizeCabinetEdge,extendWorktopFacing,alignmentTargets,alignPart,setPart,spatialIssues,independentModule,setModulePart,createLaundryCabinet,editableKitchen,componentizeKitchen,setOpening,opening,placementRows,drop,componentizePart,componentizeLaundry,bounds,supported,shift,validatePlacement,sideboardLayout,sideboardPart,validateSideboard,laundryPlacement,validateLaundry,modules,edit,addCabinet,removeCabinet,validateWorktop,setWorktop,extendWorktop,moveWorktopVertex};root.FurnishCabinetAssembly=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
