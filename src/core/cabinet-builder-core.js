/* Canonical component cabinet: mm, stable ownership, no legacy configuration persisted. */
(function(root){
 'use strict';
 const C=()=>root.FurnishCabinet||require('./cabinet-core.js'),P=()=>root.FurnishProducts||require('./product-rules.js'),copy=v=>JSON.parse(JSON.stringify(v));
 const Profiles=()=>root.FurnishCabinetProfiles||require('./cabinet-component-profiles.js');
 const is=f=>f?.cabinet?.version===2;
 const palette=[['box','空柜箱','□'],['board','结构板件','▬'],['deviceBay','设备预留区','▢'],['shelf','活动层板','━'],['divider','竖隔板','┃'],['door','门组','▯'],['splitDoor','分段门','▤'],['multiDoor','多段门','▥'],['foldDoor','L形联动门','⌞'],['openZone','开放区','▢'],['panel','结构横板','▬'],['drawerModule','独立抽屉','☷'],['slidingTop','活动上盖抽屉','⇆'],['rail','挂衣杆','↔'],['drawers','抽屉组','☷'],['plinth','踢脚与调节脚','▰'],['topClosure','顶封板','▔'],['trim','收口板','▏']].map(([kind,name,icon])=>({kind,name,icon}));
 const rules=()=>P().cabinetBuilder;
 const check=(v,min,max,name)=>{if(!Number.isFinite(v)||v<min||v>max)throw Error(`${name}须为 ${min}–${max}${name.includes('角度')?'°':name.includes('比例')||name.includes('相对')?'':' mm'}`);};
 const keys=(v,allowed)=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k)))throw Error('柜体组件字段无效');};
 function nodes(p){return [p,...(p.kind==='multiDoor'?p.segments.flatMap(s=>[s,...s.leaves]):[])];}
 function idOf(c,prefix){const ids=new Set(c.boxes.flatMap(b=>[b.id,...b.components.flatMap(p=>nodes(p).map(n=>n.id))]));let n=1;while(ids.has(prefix+n))n++;return prefix+n;}
 function rekeyNested(c,p){if(p.kind==='multiDoor')for(const s of p.segments){s.id=idOf(c,'segment');for(const leaf of s.leaves)leaf.id=idOf(c,'leaf');}}
 function empty(base={}){const {cabinet,kitchen,...rest}=copy(base);return {...rest,type:'cabinet',name:'乐高式柜体',w:600,d:450,h:720,color:base.color||'#f3f1ec',mountHeight:base.mountHeight??0,cabinet:{version:2,boxes:[]}};}
 function box(id='box1'){return {id,w:600,d:450,h:720,thickness:18,backThickness:18,bottom:true,components:[]};}
 function create(base={}){return fit({...empty(base),cabinet:{version:2,boxes:[box()]}});}
 const starters=[
  {id:'wardrobe',name:'挂叠衣柜',description:'长衣单挂，短衣叠放，下部两抽。',size:[600,600,2200],boxes:[
   [['rail',.85],['shelf',.93],['multiDoor']],
   [['drawers'],['shelf',.35],['shelf',.53],['shelf',.71],['shelf',.89],['multiDoor']],
  ]},
  {id:'sideboard',name:'餐边收纳柜',description:'一侧层板收纳餐具，另一侧开放陈列、下部两抽。',size:[600,420,900],boxes:[
   [['shelf',.52],['multiDoor']],
   [['drawers'],['shelf',.6]],
  ]},
  {id:'linen',name:'可调层板高柜',description:'下部放大件，上部四块活动层板，可调整间距。',size:[600,450,1800],boxes:[
   [['shelf',.28],['shelf',.47],['shelf',.66],['shelf',.85],['multiDoor']],
  ]},
 ];
 function starter(id){
  const recipe=starters.find(item=>item.id===id);
  if(!recipe)throw Error('找不到柜体搭配');
  const [w,d,h]=recipe.size;
  let furniture=empty();
  let target;
  for(const parts of recipe.boxes){
   const added=addBox(furniture,{target,params:{...box(),w,d,h}});
   furniture=added.furniture;
   target=added.selected.boxId;
   for(const [kind,at] of parts){
    furniture=add(furniture,kind,{boxId:target,at,...(kind==='multiDoor'?{params:doorComponent(1)}:{})}).furniture;
   }
  }
  return validate({...furniture,name:recipe.name});
 }
 function boxLimits(b){return Object.fromEntries(Object.entries(rules().boxDimensions).map(([key,v])=>[key,{min:b.carcass===false?v.profileMin??v.min:v.min,max:b.carcass===false?v.profileMax??v.max:v.max}]));}
 function isPlinth(p){return p?.kind==='plinth'||p?.kind==='board'&&Array.isArray(p.profile?.parts)&&p.profile.parts.length>0&&p.profile.parts.every(v=>v?.metadata?.cabinetSection==='plinth');}
 function drawerAppearance(p){return rules().drawerAppearance.kinds.includes(p?.kind);}
 function drawerColor(f,p){return p.color??(p.finish==='wood'?C().palette.body:f.color??C().palette.front);}
 function drawerFaceStyle(f,p,theme=f.cabinet?.appearance){
  const wood=p.finish==='wood';
  const surface=p.surface??(wood?theme?.bodySurface:undefined)??'solid';
  const veneer=P().cabinetAppearance.veneer(surface);
  const color=p.color??(veneer?veneer.baseColorTintSrgb??'#ffffff':undefined)??(surface==='walnut'?theme?.bodyColor??'#765239':wood?theme?.bodyColor:f.color??theme?.frontColor)??drawerColor(f,p);
  return {surface,color};
 }
 function plinthColor(f,p){return p.color??p.profile?.parts.find(v=>v.material?.color)?.material.color??(p.support==='legs'?f.color:C().palette.body)??C().palette.front;}
 function baseHeight(b){return b.baseLevel??b.components.find(p=>p.kind==='plinth')?.height??0;}
 function closure(b){return b.components.find(p=>p.kind==='topClosure');}
 function covered(b){return b.components.some(p=>p.kind==='foldDoor')||!!b.frontBand||!!closure(b)||b.components.some(p=>['door','splitDoor','multiDoor','drawers','drawerModule','slidingTop'].includes(p.kind));}
 function frontDepth(b){return b.d-(covered(b)?b.thickness:0);}
 // Draw only rectangular board extensions outside all cabinet boxes.
 function planExtensions(f){
  const rows=layout(f),out=[];
  function subtract([l,a,r,v],{box:b,x,z}){
   const left=Math.max(l,x-b.w/2),right=Math.min(r,x+b.w/2);
   const back=Math.max(a,z-b.d/2),front=Math.min(v,z+b.d/2);
   if(left>=right||back>=front)return [[l,a,r,v]];
   return [[l,a,left,v],[right,a,r,v],[left,a,right,back],[left,front,right,v]]
    .filter(([x0,y0,x1,y1])=>x1-x0>1e-6&&y1-y0>1e-6);
  }
  for(const {box:b,x,z} of rows){
   if(b.carcass!==false)continue;
   for(const p of b.components){
    if(p.kind!=='board'||p.removed||!p.profile)continue;
    for(const part of Profiles().transformed(b,p)){
     if(part.geometry.kind!=='box')continue;
     const {lo,hi}=Profiles().bounds([part]);
     let pieces=[[x+lo[0],z+lo[2],x+hi[0],z+hi[2]]];
     for(const row of rows){
      pieces=pieces.flatMap(piece=>subtract(piece,row));
      if(!pieces.length)break;
     }
     for(const [l,a,r,v] of pieces)out.push([[l,a],[r,a],[r,v],[l,v]]);
    }
   }
  }
  return out;
 }
 // Local plan coordinates. The outer box already includes the front band.
 function carcassFronts(f){
  if(f?.cabinet?.version!==2)return [];
  return layout(f).flatMap(({box,x,z})=>{
   if(!covered(box))return [];
   // Converted boxes may consist solely of captured boards. Only an actual
   // full-width top supplies their continuous front, never the nominal depth.
   if(box.carcass===false){
    for(const component of box.components){
     if(component.kind!=='board'||!component.profile||component.removed)continue;
     for(const part of Profiles().transformed(box,component)){
      if(!part.metadata?.cabinetTop||part.geometry.kind!=='box')continue;
      const {lo,hi}=Profiles().bounds([part]);
      if(Math.abs(lo[0]+box.w/2)>1e-6||Math.abs(hi[0]-box.w/2)>1e-6||hi[2]>=box.d/2-1e-6)continue;
      return [{id:box.id,a:[x+lo[0],z+hi[2]],b:[x+hi[0],z+hi[2]]}];
     }
    }
    return [];
   }
   const front=z-box.d/2+frontDepth(box);
   return [{id:box.id,a:[x-box.w/2,front],b:[x+box.w/2,front]}];
  });
 }
 function bodyHeight(b){return b.h-(closure(b)?.height??0);}
 function innerHeight(b){return bodyHeight(b)-baseHeight(b)-2*b.thickness;}
 function trims(b,side){return b.components.filter(p=>p.kind==='trim'&&p.side===side).reduce((v,p)=>v+p.size,0);}
 function bays(b){const t=b.thickness,left=-b.w/2+t,right=b.w/2-t,dividers=b.components.filter(p=>p.kind==='divider').sort((a,b)=>a.at-b.at),out=[];let edge=left,key='left';for(const p of dividers){const x=left+(right-left)*p.at;out.push({id:key,left:edge,right:x-t/2,width:x-t/2-edge,center:(edge+x-t/2)/2,divider:p.id});edge=x+t/2;key=p.id;}out.push({id:key,left:edge,right,width:right-edge,center:(edge+right)/2});return out;}
 function layout(f){
  const boxes=f.cabinet.boxes,found=new Map(),visiting=new Set();
  function resolve(b){if(found.has(b.id))return found.get(b.id);if(visiting.has(b.id))throw Error('柜箱连接不能形成循环');visiting.add(b.id);let x=0,y=0,z=b.d/2;const l=trims(b,'left'),r=trims(b,'right'),top=trims(b,'top');
   if(b.attach){const parent=boxes.find(p=>p.id===b.attach.boxId);if(!parent)throw Error('柜箱连接目标不存在');const p=resolve(parent),gap=b.attach.gap??0;
    const alignment=b.attach.align??'back';z=p.z+(alignment==='front'?(parent.d-b.d)/2:alignment==='center'?0:(b.d-parent.d)/2)+(b.attach.offset??0);
    if(b.attach.side==='right'){x=p.right+gap+b.w/2+l;y=p.y;}
    if(b.attach.side==='left'){x=p.left-gap-b.w/2-r;y=p.y;}
    if(b.attach.side==='top'){x=p.left+b.w/2+l;y=p.top+gap;}
    if(b.attach.side==='bottom'){x=p.left+b.w/2+l;y=p.y-gap-b.h-top;}
   }
   const v={box:b,x,y,z,left:x-b.w/2-l,right:x+b.w/2+r,top:y+b.h+top};found.set(b.id,v);visiting.delete(b.id);return v;
  }
  const out=boxes.map(resolve);if(!out.length)return [];
  const left=Math.min(...out.map(p=>p.left)),right=Math.max(...out.map(p=>p.right)),bottom=Math.min(...out.map(p=>p.y)),rear=Math.min(...out.map(p=>p.z-p.box.d/2)),front=Math.max(...out.map(p=>p.z+p.box.d/2));
  return out.map(p=>({...p,x:p.x-(left+right)/2,y:p.y-bottom,z:p.z-(rear+front)/2,left:p.left-(left+right)/2,right:p.right-(left+right)/2,top:p.top-bottom}));
 }
 function dimensions(f){const a=layout(f);return a.length?{w:Math.max(...a.map(p=>p.right))-Math.min(...a.map(p=>p.left)),d:Math.max(...a.map(p=>p.z+p.box.d/2))-Math.min(...a.map(p=>p.z-p.box.d/2)),h:Math.max(...a.map(p=>p.top))}:{w:600,d:450,h:720};}
 function fit(f){return {...f,...dimensions(f)};}
 // Resize connected carcasses, never their boards, hardware or connection gaps.
 // Fixed trims can switch which branch defines the envelope, so solve against
 // the real connection layout rather than multiplying the assembly bounds.
 function resize(f,values){
  if(f.locked)throw Error('柜体已锁定');const next=copy({...f,...values,cabinet:f.cabinet}),axes=['w','d','h'].filter(k=>values[k]!==undefined&&Math.abs(values[k]-f[k])>1e-7);if(!axes.length)return validate(next);
  if(!next.cabinet.boxes.length)throw Error('请先添加柜箱');delete next.cabinet.reusable;
  for(const axis of axes){const target=values[axis];check(target,10,20000,'整组尺寸');const sizes=next.cabinet.boxes.map(b=>({b,rigid:axis==='h'?baseHeight(b)+(closure(b)?.height??0):0,size:b[axis]})),apply=scale=>{for(const {b,rigid,size}of sizes)b[axis]=rigid+(size-rigid)*scale;return dimensions(next)[axis];};
   if(target<=apply(0)+1e-7)throw Error('目标尺寸不足以保留连接间隙、踢脚及收口');let low=0,high=Math.max(1,target/f[axis])*2;while(apply(high)<target)high*=2;for(let i=0;i<48;i++){const middle=(low+high)/2;if(apply(middle)<target)low=middle;else high=middle;}apply((low+high)/2);
  }
  for(const b of next.cabinet.boxes)for(const p of b.components)Profiles().rebaseBoard(b,p);return validate(fit(next));
 }
 function trimParts(f){return layout(f).flatMap(p=>p.box.components.filter(v=>v.kind==='trim').map(v=>({boxId:p.box.id,componentId:v.id,side:v.side,w:v.side==='top'?p.box.w:v.size,h:v.side==='top'?v.size:p.box.h,d:p.box.thickness,x:p.x+(v.side==='left'?-(p.box.w+v.size)/2:v.side==='right'?(p.box.w+v.size)/2:0),bottom:p.y+(v.side==='top'?p.box.h:0),z:p.z+p.box.d/2-p.box.thickness/2})));}
 function derived(f){let column=0;return layout(f).map(part=>{
  const b=part.box,p=baseHeight(b),t=b.thickness,inner=innerHeight(b),lanes=bays(b),maps=[];
  const columns=lanes.map(bay=>{const ps=b.components.filter(p=>p.bay===bay.id),shelves=ps.filter(p=>p.kind==='shelf').sort((a,b)=>a.at-b.at),door=ps.find(p=>['door','splitDoor','multiDoor'].includes(p.kind)),drawers=ps.find(p=>p.kind==='drawers');const renderShelves=shelves.filter(p=>!p.profile),renderDoor=door?.profile?undefined:door,renderDrawers=drawers?.profile?undefined:drawers;maps.push({bay:bay.id,shelves:renderShelves,allShelves:shelves,door,drawers:renderDrawers});return {width:bay.width,door:renderDoor?.kind==='door'?renderDoor.mode:'none',doorOpen:!!door?.open,...(door?.kind==='door'?{doorMaxAngle:door.maxAngle,doorAngle:door.angle??door.maxAngle,handle:door.handle,finish:door.finish,doorColor:door.color??f.color}:{}),...(!renderDoor&&renderDrawers?{finish:renderDrawers.finish??'solid',handle:renderDrawers.handle??'bar',doorColor:drawerColor(f,renderDrawers)}:{}),drawers:renderDrawers?renderDrawers.heights.map((height,i)=>({height,...drawerStates(drawers)[i]})):[],shelves:renderShelves.map(p=>p.at*inner),...(renderShelves.some(p=>p.front||p.back)?{shelfInsets:renderShelves.map(p=>p.front||p.back?{front:p.front,back:p.back}:null)}:{}),...(b.bottom||b.carcass===false?{}:{bottomPanel:false})};});
  const cap=closure(b),plinth=b.components.find(p=>p.kind==='plinth');
  if(plinth)columns[0].plinth={enabled:true,height:p,inset:plinth.inset};
  const cfg={version:1,...(f.cabinet.appearance?{appearance:copy(f.cabinet.appearance)}:{}),template:b.d<150?'kitchen-base':'storage',thickness:t,backThickness:b.backThickness,plinth:p,doorOverlay:covered(b)?'full':'inset',columns,...(cap?{topClosure:{height:cap.height,doorGap:cap.doorGap}}:{})},offset=column;column+=columns.length;
  return {...part,column:offset,maps,furniture:{id:f.id,type:'cabinet',name:f.name,color:f.color,cx:0,cy:0,rot:0,flip:false,mountHeight:0,w:b.w,d:b.d,h:b.h,cabinet:cfg}};
 });}
 // A segmented front uses the same production door constructor and sweep rules.
 // These temporary face frames never become additional carcasses or saved data.
 function frontRange(row,map,p=map.door){return p?.range?{bottom:p.range.bottom*row.box.h-(p.drop??0),top:p.range.top*row.box.h}:{bottom:baseHeight(row.box)+(map.drawers?.heights.reduce((n,h)=>n+h,0)??0)-(p?.drop??0),top:C().topDoorLimit(row.furniture,row.furniture.cabinet)};}
 function fronts(f){return derived(f).flatMap(row=>row.maps.flatMap((map,i)=>{
  return row.box.components.filter(p=>p.bay===map.bay&&['splitDoor','multiDoor'].includes(p.kind)).flatMap(p=>{
  const cfg=row.furniture.cabinet,span=C().frontSpan(row.furniture,i,cfg),range=frontRange(row,map,p);let previous=0;
  const bands=p.kind==='multiDoor'?p.segments:[{...p,id:'lower',top:p.split,leaves:Array.from({length:p.mode==='double'?2:1},()=>({...p.lower}))},{...p,id:'upper',top:1,leaves:Array.from({length:p.mode==='double'?2:1},()=>({...p.upper}))}];
  return bands.map(segment=>{const low=range.bottom+(range.top-range.bottom)*previous,high=range.bottom+(range.top-range.bottom)*segment.top;previous=segment.top;
   return {boxId:row.box.id,componentId:p.id,kind:p.kind,column:row.column+i,section:segment.id,leaves:segment.leaves,openingMargin:p.drop?rules().openZone.doorDropMargin:0,x:row.x+(span.left+span.right)/2,y:row.y+low,z:row.z,
    furniture:{id:f.id,type:'cabinet',color:f.color,cx:0,cy:0,rot:0,mountHeight:0,w:span.right-span.left,d:row.box.d,h:high-low,cabinet:{version:1,template:'storage',thickness:row.box.thickness,backThickness:0,plinth:0,doorOverlay:'full',columns:[{door:segment.mode,doorOpen:false,doorLeaves:segment.leaves.map(leaf=>({open:leaf.open,angle:leaf.angle??leaf.maxAngle??segment.maxAngle})),doorLimits:{storage:Object.fromEntries(segment.leaves.map((leaf,j)=>[j,leaf.maxAngle??segment.maxAngle]))},doorMaxAngle:segment.maxAngle,handle:segment.handle,finish:segment.finish,doorColor:segment.color??f.color,shelves:[],drawers:[]}]}}
   };
  });
 });}));}
 function railParts(f){return layout(f).flatMap(row=>row.box.components.filter(p=>p.kind==='rail').map(p=>{const bay=bays(row.box).find(b=>b.id===p.bay);return {boxId:row.box.id,componentId:p.id,w:bay.width-2*p.endGap,h:p.size,d:p.size,x:row.x+bay.center,bottom:row.y+baseHeight(row.box)+row.box.thickness+p.at*innerHeight(row.box)-p.size/2,z:row.z-row.box.d/2+p.depth};}));}
 // An open zone owns its boundary panels and optional side/back openings.
 // Coordinates are ratios of carcass height; the derived board dimensions are mm.
 function zoneBounds(b,p){return {bottom:p.from*bodyHeight(b),top:p.to*bodyHeight(b)};}
 // Horizontal boards share editing coordinates; purpose still owns its links.
 function horizontalSelection(f,s){const {component:p}=selection(f,s);return p?.kind==='shelf'?{role:'adjustable',label:'活动层板'}:p?.kind==='panel'?{role:'fixed',label:'固定层板'}:p?.kind==='openZone'&&['lower','upper'].includes(s?.board)&&p[s.board]?{role:s.board,label:s.board==='lower'?'开放区下边界层板':'开放区上边界层板'}:null;}
 function shelfRemovable(f,s){const {component:p}=selection(f,s);if(!horizontalSelection(f,s))return rules().horizontal.removableDefault;return p[s?.board?s.board+'Removable':'removable']??rules().horizontal.removableDefault;}
 function markShelfRemovable(f,s,value){if(!horizontalSelection(f,s))throw Error('请选择层板');if(typeof value!=='boolean')throw Error('可拆卸标记须为布尔值');return edit(f,c=>{const p=c.boxes.find(b=>b.id===s.boxId).components.find(p=>p.id===s.componentId);p[s.board?s.board+'Removable':'removable']=value;if(!value)delete p[s.board?s.board+'IgnoreCollision':'ignoreCollision'];});}
 function shelfCollisionIgnored(f,s){if(!shelfRemovable(f,s))return false;const {component:p}=selection(f,s);return p[s.board?s.board+'IgnoreCollision':'ignoreCollision']??false;}
 function setShelfCollisionIgnored(f,s,value){if(!horizontalSelection(f,s))throw Error('请选择层板');if(typeof value!=='boolean')throw Error('碰撞开关须为布尔值');if(!shelfRemovable(f,s)&&value)throw Error('仅可拆卸层板可关闭碰撞');return edit(f,c=>{const p=c.boxes.find(b=>b.id===s.boxId).components.find(p=>p.id===s.componentId),key=s.board?s.board+'IgnoreCollision':'ignoreCollision';if(value)p[key]=true;else delete p[key];});}
 function horizontalPicks(f){return f.cabinet.boxes.flatMap(b=>b.components.flatMap(p=>['shelf','panel'].includes(p.kind)?[{boxId:b.id,componentId:p.id}]:p.kind==='openZone'?['lower','upper'].filter(k=>p[k]).map(board=>({boxId:b.id,componentId:p.id,board})):[]));}
 function horizontalShape(b,p,board){const zone=p.kind==='openZone',shape=zone?p[board+'Shape']??{}:p;return {face:shape.face??false,edgeGap:shape.edgeGap??0,extendLeft:shape.extendLeft??(zone&&p.extendSides&&['left','both'].includes(p.side)),extendRight:shape.extendRight??(zone&&p.extendSides&&['right','both'].includes(p.side))};}
 function shelfShape(b,p){const v=panelPart(b,{...horizontalShape(b,p),bay:p.bay,at:0,front:0,back:0});return {w:v.w,x:v.x};}
 function panelPart(b,p){const bay=bays(b).find(v=>v.id===p.bay),span=p.face?{left:bay.left-(p.bay==='left'?b.thickness:b.thickness/2),right:bay.right+(bay.id===bays(b).at(-1).id?b.thickness:b.thickness/2)}:{left:bay.left,right:bay.right};return {w:span.right-span.left+(p.extendLeft?b.thickness:0)+(p.extendRight?b.thickness:0)-2*(p.edgeGap??0),h:b.thickness,d:b.d-p.front-p.back,x:(span.left+span.right)/2+((p.extendRight?1:0)-(p.extendLeft?1:0))*b.thickness/2,bottom:p.at*bodyHeight(b),z:(p.back-p.front)/2};}
 function zoneParts(f){return layout(f).flatMap(row=>row.box.components.flatMap(p=>{
  const b=row.box,bay=bays(b).find(v=>v.id===p.bay);let parts=[];
  if(p.kind==='panel')parts=[{...panelPart(b,p),role:'panel'}];
  if(p.kind==='openZone'){const v=zoneBounds(b,p),extendLeft=p.extendSides&&['left','both'].includes(p.side),extendRight=p.extendSides&&['right','both'].includes(p.side);for(const [enabled,y,front,role]of [[p.lower,v.bottom-b.thickness,p.lowerFront,'lower'],[p.upper,v.top,p.upperFront,'upper']])if(enabled)parts.push({...panelPart(b,{...p,at:y/bodyHeight(b),front,back:p[role+'Back']??b.backThickness,...horizontalShape(b,p,role)}),role});if(p.light){const r=rules().openZone.light;parts.push({w:bay.width,h:r.h,d:r.d,x:bay.center,bottom:v.top-r.offset,z:b.d/2-b.thickness-r.d,role:'light'});}}
  return parts.map(v=>({...v,boxId:b.id,componentId:p.id,kind:p.kind,x:v.x+row.x,bottom:v.bottom+row.y,z:v.z+row.z}));
 }));}
 function shellOptions(row){const b=row.box,sideCuts=[],backCuts=b.backBottom?[{left:-b.w/2,right:b.w/2,bottom:0,top:b.backBottom,remove:true}]:[];for(const p of b.components){const bay=bays(b).find(v=>v.id===p.bay);if(p.kind==='openZone'){const v=zoneBounds(b,p);for(const side of ['left','right'])if(p.side===side||p.side==='both')sideCuts.push({side,...v,back:-b.d/2+p.rearLip-b.thickness,front:b.d/2});
   const add=(bottom,top,remove)=>backCuts.push({left:bay.left,right:bay.right,bottom,top,remove});if(p.back&&p.backAtPanels)add(v.bottom-(p.lower?b.thickness:0),v.top+(p.upper?b.thickness:0),false);else{add(v.bottom,v.top,!p.back);if(p.lower)add(v.bottom-b.thickness,v.bottom,!p.backAtPanels);if(p.upper)add(v.top,v.top+b.thickness,!p.backAtPanels);}
  }}return {sideCuts,backCuts,skipTop:b.top===false};}
 // Service details are actual solids, including every web between vent slots.
 function ventHoles(p){if(!p.vent)return [];const v=p.vent,w=v.columns*v.slotWidth+(v.columns-1)*v.gapX,h=v.rows*v.slotHeight+(v.rows-1)*v.gapY;return Array.from({length:v.rows},(_,r)=>Array.from({length:v.columns},(_,c)=>({left:-w/2+c*(v.slotWidth+v.gapX),bottom:-h/2+r*(v.slotHeight+v.gapY),w:v.slotWidth,h:v.slotHeight}))).flat();}
 function boardPieces(p){let pieces=[{left:-p.w/2,right:p.w/2,bottom:-p.h/2,top:p.h/2}];for(const hole of ventHoles(p)){pieces=pieces.flatMap(q=>{const l=Math.max(q.left,hole.left),r=Math.min(q.right,hole.left+hole.w),b=Math.max(q.bottom,hole.bottom),t=Math.min(q.top,hole.bottom+hole.h);if(r<=l||t<=b)return [q];return [[q.left,l,q.bottom,q.top],[r,q.right,q.bottom,q.top],[l,r,q.bottom,b],[l,r,t,q.top]].filter(([l,r,b,t])=>r-l>1e-6&&t-b>1e-6).map(([left,right,bottom,top])=>({left,right,bottom,top}));});}return pieces.map((v,i)=>({role:'web-'+i,w:v.right-v.left,h:v.top-v.bottom,d:p.d,x:p.x+(v.left+v.right)/2,bottom:p.y+v.bottom,z:p.z}));}
 function detailParts(f){return layout(f).flatMap(row=>row.box.components.flatMap(p=>{
  const b=row.box,r=P().cabinetService;let parts=[];
  if(p.kind==='board'&&!p.profile&&!p.removed)parts=boardPieces(p).map(v=>({...v,legacyIdentity:p.vent===undefined&&p.removable===undefined&&p.removed===undefined}));
  if(p.kind==='plinth'&&p.support==='legs'){
   const h=p.height,t=r.plinth.thickness,pad=r.leg.pad,diam=r.leg.diameter,front=b.d/2-p.inset-t,rear=-b.d/2+Math.max(b.backThickness+pad/2,r.leg.edge),xs=[-b.w/2+pad/2,b.w/2-pad/2],zs=[rear,front-pad/2],circle=(radius,count=12)=>Array.from({length:count},(_,i)=>[Math.cos(i*Math.PI*2/count)*radius,Math.sin(i*Math.PI*2/count)*radius]);
   if(p.feet!==false)for(const [side,x]of xs.entries())for(const [end,z]of zs.entries()){
    for(const [key,w,d,bottom,height]of [['pad',pad,pad,0,8],['stem',diam,diam,8,h-14],['mount',pad,pad,h-6,6]])parts.push({role:`leg-${side}-${end}-${key}`,w,h:height,d,x,bottom,z,poly:circle(w/2),color:'#303438',hardware:true});
    if(end===1&&!p.removed){const outer=diam/2+4,inner=diam/2+1,arc=(radius,reverse=false)=>Array.from({length:13},(_,i)=>{const a=(reverse?12-i:i)*Math.PI/12;return [Math.cos(a)*radius,Math.sin(a)*radius];});parts.push({role:`clip-${side}`,w:outer*2,h:8,d:outer,x,bottom:h/2-4,z,poly:[...arc(outer),...arc(inner,true)],color:'#25282a',hardware:true});const length=front-z-inner;parts.push({role:`clip-bridge-${side}`,w:18,h:12,d:Math.max(1,length),x,bottom:h/2-6,z:front-length/2,color:'#25282a',hardware:true});}
   }
   if(!p.removed&&h>r.plinth.gap*2)parts.push({role:'detachable-front',w:b.w-2,h:h-2*r.plinth.gap,d:t,x:0,bottom:r.plinth.gap,z:front+t/2});
  }
  return parts.map(v=>({...v,boxId:b.id,componentId:p.id,kind:p.kind,x:row.x+v.x,bottom:row.y+v.bottom,z:row.z+v.z}));
 }));}
 function serviceChanges(p,values){const out={...values},r=P().cabinetService;
  if(out.ventEnabled!==undefined){out.vent=out.ventEnabled?{...r.vent,columns:Math.max(1,Math.min(r.vent.columns,Math.floor((p.w-2+r.vent.gapX)/(r.vent.slotWidth+r.vent.gapX)))),rows:Math.max(1,Math.min(r.vent.rows,Math.floor((p.h-2+r.vent.gapY)/(r.vent.slotHeight+r.vent.gapY))))}:null;if(out.vent)delete out.vent.maxHoles;delete out.ventEnabled;}
  for(const key of ['columns','rows','slotWidth','slotHeight','gapX','gapY'])if(out['vent_'+key]!==undefined){out.vent={...(out.vent??p.vent),[key]:out['vent_'+key]};delete out['vent_'+key];}
  if(out.trayEnabled!==undefined){out.innerTray=out.trayEnabled?{height:r.innerTray.height,topInset:r.innerTray.topInset,open:false,extension:1}:null;if(out.innerTray)out.boxTopInset=Math.max(p.boxTopInset,out.innerTray.height+out.innerTray.topInset+r.innerTray.gap);delete out.trayEnabled;}
  for(const key of ['height','topInset','open','extension'])if(out['tray_'+key]!==undefined){out.innerTray={...(out.innerTray??p.innerTray),[key]:out['tray_'+key]};delete out['tray_'+key];}
  if(out.innerTray?.open){out.open=true;out.extension=Math.max(p.extension??1,out.innerTray.extension??1);}if(out.support==='solid')out.removed=false;if(out.removable===false)out.removed=false;return out;
 }
 function serviceConfig(c){return c?.version===2&&c.boxes?.some(b=>b.components?.some(p=>p.support!==undefined||p.vent!==undefined||p.innerTray!==undefined||p.removed!==undefined||p.kind==='board'&&p.removable!==undefined));}
 function linearTravel(b,p){return p.travelMm??b.d*rules().linear.travel;}
 function linearParts(f){return derived(f).flatMap(row=>row.box.components.filter(p=>!p.profile&&!p.removed&&['drawerModule','slidingTop'].includes(p.kind)).map(p=>{const b=row.box,i=row.maps.findIndex(m=>m.bay===p.bay),bay=bays(b)[i],span=C().frontSpan(row.furniture,i,row.furniture.cabinet);return {row,p,b,bay,span,column:row.column+i,bottom:(p.bottom??0)*bodyHeight(b)};}));}
 function linearZones(f,{passage=800}={}){return linearParts(f).flatMap(({row,p,b,span,column,bottom})=>{const low=p.kind==='slidingTop'?baseHeight(b):Math.min(bottom,bottom+p.frontBottomOffset),high=p.kind==='slidingTop'?bodyHeight(b):Math.max(bottom+p.height-p.boxTopInset,bottom+p.height+p.frontTopOffset-1),travel=linearTravel(b,p),front=row.z+b.d/2,left=span.left+row.x,right=span.right+row.x,common={column,componentId:p.id,boxId:b.id,...(p.kind==='slidingTop'?{lid:true}:{drawer:0})};return [{...common,kind:'cabinetdrawer',poly:[[left,front],[right,front],[right,front+travel],[left,front+travel]],ranges:[[row.y+low,row.y+high]]},...(passage>0?[{...common,kind:'cabinetpassage',poly:[[left,front+travel],[right,front+travel],[right,front+travel+passage],[left,front+travel+passage]],ranges:[[0,2000]]}]:[])];});}
 function validateExtras(b,p){
  for(const key of ['vent','innerTray'])if(p[key]!==undefined&&p[key]!==null&&(typeof p[key]!=='object'||Array.isArray(p[key])))throw Error('通风孔或内抽配置须为对象');
  if(p.profile&&(p.vent||p.innerTray||p.removed!==undefined||p.kind==='board'&&p.removable!==undefined))throw Error('原异形部件暂不支持这些检修结构，请安装标准板件或独立抽屉');
  for(const key of ['removed','removable','feet'])if(p[key]!==undefined&&typeof p[key]!=='boolean')throw Error('拆卸或地脚开关无效');
  if(p.removed&&!(['drawerModule'].includes(p.kind)||p.kind==='plinth'&&p.support==='legs'||p.kind==='board'&&p.removable))throw Error('此部件不支持拆卸');
  if(p.kind==='plinth'&&p.support!==undefined){if(!['solid','legs'].includes(p.support))throw Error('底座构造无效');if(p.support==='legs'){const r=P().cabinetService;if(b.carcass===false||b.baseLevel!==undefined)throw Error('原独立形状柜箱暂不支持自动地脚，请使用标准柜箱');if(p.height<r.leg.minHeight||p.feet!==false&&b.d-p.inset-r.plinth.thickness-r.leg.pad/2<Math.max(b.backThickness+r.leg.pad/2,r.leg.edge)+r.leg.pad)throw Error('地脚高度或前后空间不足');}}
  if(p.vent){keys(p.vent,['columns','rows','slotWidth','slotHeight','gapX','gapY']);const v=p.vent;for(const k of ['columns','rows'])if(!Number.isInteger(v[k])||v[k]<1)throw Error('通风孔行列须为正整数');if(v.columns*v.rows>P().cabinetService.vent.maxHoles)throw Error('通风孔数量过多');for(const k of ['slotWidth','slotHeight','gapX','gapY'])check(v[k],1,1000,'通风孔尺寸');const width=v.columns*v.slotWidth+(v.columns-1)*v.gapX,height=v.rows*v.slotHeight+(v.rows-1)*v.gapY;if(width>p.w-2||height>p.h-2)throw Error('通风孔超出挡板边界');}
  if(p.innerTray){const q=p.innerTray,r=P().cabinetService.innerTray;keys(q,['height','topInset','open','extension']);check(q.height,r.minHeight,r.maxHeight,'内抽高');check(q.topInset,0,p.height,'内抽上退');check(q.extension,0,1,'内抽伸出比例');if(typeof q.open!=='boolean'||p.lanes!==1||p.states)throw Error('内抽仅用于单列独立抽屉');if(p.boxTopInset<q.height+q.topInset+r.gap)throw Error('内抽与碗碟抽盒之间空间不足');}
 for(const key of rules().horizontal.removableKinds.includes(p.kind)?['removable','ignoreCollision']:p.kind==='openZone'?['lowerRemovable','upperRemovable','lowerIgnoreCollision','upperIgnoreCollision']:[])if(p[key]!==undefined&&typeof p[key]!=='boolean')throw Error('可拆卸或碰撞开关须为布尔值');for(const [mark,ignore]of [['removable','ignoreCollision'],['lowerRemovable','lowerIgnoreCollision'],['upperRemovable','upperIgnoreCollision']])if(p[ignore]===true&&p[mark]!==true)throw Error('仅可拆卸层板可关闭碰撞');if(['shelf','panel','openZone'].includes(p.kind)&&!bays(b).some(v=>v.id===p.bay))throw Error('组件所属隔间不存在');const bool=(...names)=>{for(const k of names)if(typeof p[k]!=='boolean')throw Error('组件开关无效');};
  for(const shape of p.kind==='shelf'?[Object.fromEntries(rules().horizontal.shapeKeys.filter(k=>p[k]!==undefined).map(k=>[k,p[k]]))]:p.kind==='openZone'?[p.lowerShape,p.upperShape].filter(v=>v!==undefined):[]){keys(shape,rules().horizontal.shapeKeys);for(const key of ['face','extendLeft','extendRight'])if(shape[key]!==undefined&&typeof shape[key]!=='boolean')throw Error('层板形状开关无效');if(shape.edgeGap!==undefined)check(shape.edgeGap,0,rules().horizontal.maxEdgeGap,'层板侧留缝');}
  if(p.kind==='shelf'&&bays(b).every(v=>v.width>=rules().editing.minBay)&&shelfShape(b,p).w<1)throw Error('层板宽度不足1mm');
  if(p.kind==='panel'){check(p.at,0,1,'结构板相对高度');check(p.front,0,b.d-1,'结构板前退');check(p.back,0,b.d-p.front-1,'结构板后退');bool('extendLeft','extendRight','face');check(p.edgeGap,0,20,'板侧留缝');const v=panelPart(b,p);if(v.w<1||v.bottom+v.h>bodyHeight(b)+1e-6)throw Error('结构板超出柜箱');}
  if(p.kind==='openZone'){check(p.from,0,1,'开放区底部比例');check(p.to,0,1,'开放区顶部比例');bool('back','lower','upper','extendSides','backAtPanels','light');if(!['none','left','right','both'].includes(p.side))throw Error('开放侧无效');const v=zoneBounds(b,p);if(v.top-v.bottom<rules().openZone.minHeight||p.lower&&v.bottom<b.thickness||p.upper&&v.top+b.thickness>bodyHeight(b)+1e-6)throw Error('开放区边界超出柜箱');const bs=bays(b);if(['left','both'].includes(p.side)&&p.bay!==bs[0].id||['right','both'].includes(p.side)&&p.bay!==bs.at(-1).id)throw Error('侧开口须位于外侧隔间');check(p.rearLip,0,b.d-1,'侧开口后沿');check(p.upperFront,0,b.d-(p.upperBack??b.backThickness)-1,'上板前退');check(p.lowerFront,0,b.d-(p.lowerBack??b.backThickness)-1,'下板前退');for(const board of ['lower','upper'])if(p[board]&&panelPart(b,{...horizontalShape(b,p,board),bay:p.bay,at:0,front:0,back:0}).w<1)throw Error('边界层板宽度不足1mm');for(const key of ['lowerBack','upperBack'])if(p[key]!==undefined)check(p[key],b.backThickness,b.d-p[key.replace('Back','Front')]-1,'边界层板后退');}
  if(['drawerModule','slidingTop'].includes(p.kind)){bool('open');check(p.extension??1,0,1,'抽出比例');}
  if(p.kind==='drawerModule'&&p.travelMm!==undefined){if(p.profile)throw Error('异形抽屉沿原模型运动');check(p.travelMm,1,b.d,'抽屉完全伸出行程');}
  if(p.kind==='drawerModule'){check(p.bottom,0,1,'抽屉底部比例');check(p.height,60,600,'抽屉层高');check(p.boxTopInset,0,p.height-40,'抽盒上退');check(p.frontBottomOffset,-300,300,'抽面下边偏移');check(p.frontTopOffset,-300,300,'抽面上边偏移');if(!Number.isInteger(p.lanes)||p.lanes<1||p.lanes>rules().drawers.maxLanes||!['bar','knob','none'].includes(p.handle))throw Error('抽屉并列数或把手无效');const bottom=p.bottom*bodyHeight(b),top=bottom+p.height+p.frontTopOffset;if(bottom+p.frontBottomOffset<0||top>bodyHeight(b)+1e-6||top-bottom-p.frontBottomOffset<40||bottom+p.height-p.boxTopInset>bodyHeight(b))throw Error('抽屉超出柜箱');if((bays(b).find(v=>v.id===p.bay).width-(p.lanes-1)*b.thickness)/p.lanes<100)throw Error('抽屉净宽不足100mm');}
  if(p.kind==='slidingTop'){check(p.cableGap,0,Math.min(150,b.d-3*b.thickness),'上盖后方藏线空隙');if(b.top!==false)throw Error('活动上盖需要移除固定顶板');}
  if(p.kind==='multiDoor'){if(p.range){keys(p.range,['bottom','top']);check(p.range.bottom,0,1,'门组底部比例');check(p.range.top,p.range.bottom+.001,1,'门组顶部比例');}check(p.drop??0,0,Math.min(300,p.range?p.range.bottom*b.h:baseHeight(b)+(b.components.find(v=>v.kind==='drawers'&&v.bay===p.bay)?.heights.reduce((n,h)=>n+h,0)??0)),'门板下延');}
 }
 function validate(f,{draft=false}={}){
  if(!is(f)||!['cabinet','vanity'].includes(f.type)||f.kitchen||f.obj)throw Error('组件柜须使用独立组件结构');const c=f.cabinet;keys(c,['version','boxes','reusable','appearance']);P().cabinetAppearance.validate(c.appearance);if(!Array.isArray(c.boxes)||c.boxes.length>(rules().maxBoxes)||!draft&&!c.boxes.length)throw Error('请至少拖入一个柜箱，最多24箱');
  const ids=new Set(),unique=id=>{if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(id)||id==='left'||ids.has(id))throw Error('柜箱和组件ID须唯一且不使用保留名称');ids.add(id);};
  for(const [i,b]of c.boxes.entries()){
   keys(b,['id','w','d','h','thickness','backThickness','bottom','top','frontBand','backBottom','carcass','baseLevel','components','attach','surface','color']);unique(b.id);if(b.surface!==undefined&&!P().cabinetAppearance.surfaces.includes(b.surface)||b.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(b.color))throw Error('柜箱饰面或颜色无效');if(b.carcass!==undefined&&typeof b.carcass!=='boolean')throw Error('柜箱框架开关无效');if(b.baseLevel!==undefined)check(b.baseLevel,0,b.h-100,'柜内底部基准');if(b.frontBand!==undefined&&typeof b.frontBand!=='boolean')throw Error('前面板空间标记无效');if(b.backBottom!==undefined)check(b.backBottom,0,b.h-b.thickness,'背板底部标高');for(const [k,min,max]of [...Object.entries(boxLimits(b)).map(([key,r])=>[key,r.min,r.max]),['thickness',12,30],['backThickness',0,50]])check(b[k],min,max,k);if(b.top!==undefined&&typeof b.top!=='boolean')throw Error('柜箱顶板开关无效');if(typeof b.bottom!=='boolean'||!Array.isArray(b.components)||b.components.length>(b.carcass===false?2000:rules().maxComponents))throw Error('柜箱底板或组件数量无效');
   if(i===0&&b.attach||i>0&&!b.attach)throw Error('首箱是起点，其余柜箱须连接到已有柜箱');if(b.attach){keys(b.attach,['boxId','side','gap','align','offset']);if(!['left','right','top','bottom'].includes(b.attach.side)||b.attach.boxId===b.id)throw Error('请选择柜箱的有效拼接侧');check(b.attach.gap===undefined?0:b.attach.gap,0,300,'拼接间距');const r=rules().placement;if(b.attach.align!==undefined&&!r.alignments.includes(b.attach.align))throw Error('柜箱前后对齐基准无效');check(b.attach.offset??0,-r.maxOffset,r.maxOffset,'前后偏移');}
   const singular=new Set();for(const p of b.components){unique(p.id);const common=['id','kind','profile'];if(p.profile)Profiles().validate(p.profile);const fields={board:['name','w','h','d','x','y','z','vent','removable','removed','color'],deviceBay:['bay','height','depth','rear'],divider:['at'],shelf:['bay','at','front','back','removable','ignoreCollision',...rules().horizontal.shapeKeys],door:['hingeCount','bay','mode','maxAngle','angle','open','handle','finish','color'],multiDoor:['hingeCount','bay','segments','range','drop'],foldDoor:['bay','x','z','bottom','height','primaryWidth','secondaryWidth','side','jointGap','edgeGap','maxAngle','foldAngle','sequence','foldShare','open','progress','color'],openZone:['bay','from','to','side','back','lower','upper','lowerFront','upperFront','lowerBack','upperBack','lowerShape','upperShape','lowerRemovable','upperRemovable','lowerIgnoreCollision','upperIgnoreCollision','extendSides','rearLip','backAtPanels','light'],panel:['bay','at','front','back','removable','ignoreCollision','extendLeft','extendRight','face','edgeGap'],drawerModule:['bay','bottom','height','lanes','boxTopInset','frontBottomOffset','frontTopOffset','open','extension','handle','states','innerTray','removed','color','finish','travelMm'],slidingTop:['bay','open','extension','cableGap','color','finish'],splitDoor:['hingeCount','bay','mode','maxAngle','split','lower','upper','handle','finish','color'],rail:['bay','at','depth','size','endGap'],topClosure:['height','doorGap'],drawers:['bay','heights','open','extension','states','color','finish','handle'],plinth:['height','inset','support','feet','removed','color'],trim:['side','size']};if(!Object.hasOwn(fields,p.kind))throw Error('未知柜体组件');keys(p,[...common,...fields[p.kind],...(P().cabinetAppearance.componentKinds.includes(p.kind)?['surface','color']:[])]);if(p.surface!==undefined&&!P().cabinetAppearance.surfaces.includes(p.surface)||p.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(p.color))throw Error('组件饰面或颜色无效');
    if(['divider','shelf'].includes(p.kind))check(p.at,.001,.999,'组件相对位置');
    if(p.kind==='board'){for(const k of ['w','h','d'])check(p[k],1,6000,'板件尺寸');for(const k of ['x','y','z'])check(p[k],-6000,6000,'板件位置');if(typeof p.name!=='string'||p.name.length>80)throw Error('板件名称无效');}if(p.kind==='deviceBay'){check(p.height,100,b.h,'设备净高');check(p.depth,150,1200,'设备净深');check(p.rear,-1200,1200,'设备后沿');}if(p.kind==='shelf'){check(p.front,0,p.profile?b.d:300,'前沿退让');check(p.back,0,p.profile?b.d:300,'后沿退让');}
    if(p.hingeCount!==undefined&&!rules().sideHinge.counts.includes(p.hingeCount))throw Error('侧铰链数量无效');
    if(['door','splitDoor'].includes(p.kind)){if(!['left','right','double','up','down'].includes(p.mode)||!['bar','knob','none'].includes(p.handle)||!['solid','wood','glass'].includes(p.finish)||p.color!==undefined&&!/^#[\da-f]{6}$/i.test(p.color))throw Error('门组配置无效');check(p.maxAngle,1,180,'门最大角度');const states=p.kind==='door'?[p]:['lower','upper'].map(k=>{keys(p[k],['open','angle']);return p[k];});for(const s of states){if(typeof s.open!=='boolean')throw Error('门组开关无效');check(s.angle===undefined?p.maxAngle:s.angle,0,p.maxAngle,'开门角度');}if(p.kind==='splitDoor')check(p.split,.001,.999,'门分段比例');}
    if(p.kind==='multiDoor'){
     const r=rules().multiDoor;if(!Array.isArray(p.segments)||p.segments.length<r.minSegments||p.segments.length>r.maxSegments)throw Error('多段门须有1–12个门段');let prior=0;
     for(const segment of p.segments){keys(segment,['id','top','mode','maxAngle','handle','finish','color','leaves']);unique(segment.id);check(segment.top,.001,1,'门段顶部比例');if(segment.top<=prior)throw Error('门段须从下到上连续排列');prior=segment.top;
      if(!['left','right','double','up','down'].includes(segment.mode)||!['bar','knob','none'].includes(segment.handle)||!['solid','wood','glass'].includes(segment.finish)||segment.color!==undefined&&!/^#[\da-f]{6}$/i.test(segment.color))throw Error('门段外观或开向无效');check(segment.maxAngle,1,180,'门段最大角度');
      if(!Array.isArray(segment.leaves)||(p.profile?segment.leaves.length<1||segment.leaves.length>24:segment.leaves.length!==(segment.mode==='double'?2:1)))throw Error('门段门扇数量须与开向一致');for(const leaf of segment.leaves){keys(leaf,['id','open','angle','maxAngle']);unique(leaf.id);if(typeof leaf.open!=='boolean')throw Error('门扇开关无效');const limit=leaf.maxAngle??segment.maxAngle;if(leaf.maxAngle!==undefined)check(leaf.maxAngle,1,180,'门扇限位角度');check(leaf.angle===undefined?limit:leaf.angle,0,limit,'门扇开启角度');}
     }if(prior!==1)throw Error('最后门段须覆盖到门组顶部');
    }
    if(p.kind==='foldDoor'){const r=rules().foldDoor;for(const k of ['x','z'])check(p[k],-6000,6000,'联动门轴位置');check(p.bottom,0,b.h-60,'联动门底部');check(p.height,60,b.h-p.bottom,'联动门高度');for(const k of ['primaryWidth','secondaryWidth'])check(p[k],60,r.maxWidth,'联动门片宽');check(p.maxAngle,1,r.maxAngle,'主轴限位');check(p.foldAngle,0,r.maxFold,'折叠限位');check(p.jointGap,0,30,'门间缝');check(p.edgeGap,0,30,'转角退让');check(p.foldShare,.05,.95,'先折行程比例');check(p.progress,0,1,'联动开合进度');if(typeof p.open!=='boolean'||!['left','right'].includes(p.side)||!['fold-first','simultaneous'].includes(p.sequence)||p.color!==undefined&&!/^#[\da-f]{6}$/i.test(p.color)||p.profile)throw Error('联动门配置无效');}
    if(p.kind==='topClosure'){const r=P().cabinetTopClosure;check(p.height,r.height.min,r.height.max,'顶封板高');check(p.doorGap,r.doorGap.min,r.doorGap.max,'门顶退让');}
    if(p.kind==='rail'){const r=rules().rail;check(p.at,.001,.999,'挂衣杆相对位置');check(p.size,r.size.min,r.size.max,'挂衣杆截面');check(p.endGap,r.endGap.min,r.endGap.max,'挂衣杆端部间距');check(p.depth,b.backThickness+p.size/2,frontDepth(b)-p.size/2,'杆心距柜背');const y=baseHeight(b)+b.thickness+p.at*innerHeight(b),base=baseHeight(b)+b.thickness;if(y-p.size/2<base-1e-6||y+p.size/2>bodyHeight(b)-b.thickness+1e-6)throw Error('挂衣杆超出柜腔净高');const drawers=b.components.find(q=>q.kind==='drawers'&&q.bay===p.bay);if(drawers&&y-p.size/2<base+drawers.heights.reduce((n,v)=>n+v,0))throw Error('挂衣杆与抽屉区域相交');}
    if(['drawers','drawerModule'].includes(p.kind)&&p.states!==undefined){const count=p.kind==='drawers'?p.heights?.length:p.lanes;if(!Array.isArray(p.states)||p.states.length!==count)throw Error('独立抽屉状态须与层数或列数一致');for(const state of p.states){keys(state,['open','extension']);if(typeof state.open!=='boolean')throw Error('抽屉开关须为布尔值');check(state.extension,0,1,'独立抽屉伸出比例');}}
    if(p.kind==='drawers'){const r=rules().drawers;if(!Array.isArray(p.heights)||!p.heights.length||p.heights.length>r.maxLayers||typeof p.open!=='boolean')throw Error('抽屉组须有1–10层');p.heights.forEach(v=>check(v,r.minHeight,r.maxHeight,'抽屉层高'));check(p.extension===undefined?r.defaultExtension:p.extension,0,1,'抽屉伸出比例');}
    if(p.color!==undefined&&p.kind==='board'&&(!isPlinth(p)||typeof p.color!=='string'||!/^#[\da-f]{6}$/i.test(p.color)))throw Error('仅踢脚板支持此颜色字段');if(p.kind==='plinth'){if(p.color!==undefined&&(typeof p.color!=='string'||!/^#[\da-f]{6}$/i.test(p.color)))throw Error('踢脚颜色无效');check(p.height,0,250,'踢脚高');check(p.inset,0,Math.min(300,b.d-1),'踢脚前沿内退');}
    if(drawerAppearance(p)){if(p.color!==undefined&&(typeof p.color!=='string'||!/^#[\da-f]{6}$/i.test(p.color))||p.finish!==undefined&&!rules().drawerAppearance.finishes.includes(p.finish)||p.kind==='drawers'&&p.handle!==undefined&&!['bar','knob','none'].includes(p.handle))throw Error('抽面外观无效');}
    if(p.kind==='trim'){if(!['left','right','top'].includes(p.side))throw Error('收口板侧无效');check(p.size,rules().trim.size.min,rules().trim.size.max,'收口宽');}
    validateExtras(b,p);
    if(['door','splitDoor','drawers','slidingTop','plinth','trim','topClosure'].includes(p.kind)){const key=(['splitDoor','multiDoor'].includes(p.kind)?'door':p.kind)+':'+(p.bay??p.side??'');if(singular.has(key))throw Error('此位置已有同类组件，请选中编辑或移除后再添加');singular.add(key);}
   }
   const bs=bays(b),bayIds=new Set(bs.map(v=>v.id));if(bs.some(v=>v.width<100))throw Error('每个隔间须保留至少100mm净宽');if(b.components.some(p=>['shelf','door','splitDoor','multiDoor','foldDoor','rail','drawers','openZone','panel','drawerModule','slidingTop'].includes(p.kind)&&!bayIds.has(p.bay)))throw Error('组件所属隔间不存在');if(innerHeight(b)<rules().editing.minInnerHeight)throw Error('顶封板和踢脚后须保留至少100mm净高');if(closure(b)&&trims(b,'top'))throw Error('顶封板与顶部收口不能重复设置');
   for(const bay of bs){const zones=b.components.filter(p=>p.kind==='openZone'&&p.bay===bay.id);for(let i=0;i<zones.length;i++)for(let j=i+1;j<zones.length;j++){const a=zoneBounds(b,zones[i]),z=zoneBounds(b,zones[j]);if(Math.min(a.top,z.top)>Math.max(a.bottom,z.bottom)+1e-6)throw Error('开放区相互重叠');}const fronts=b.components.filter(p=>p.bay===bay.id&&['door','splitDoor','multiDoor','foldDoor'].includes(p.kind));const row={box:b,furniture:{w:b.w,d:b.d,h:b.h,cabinet:{thickness:b.thickness,plinth:baseHeight(b),topClosure:closure(b)}}},ranges=fronts.map(p=>p.kind==='foldDoor'?{bottom:p.bottom,top:p.bottom+p.height}:frontRange(row,{door:p},p));for(let i=0;i<ranges.length;i++)for(let j=i+1;j<ranges.length;j++)if(Math.min(ranges[i].top,ranges[j].top)>Math.max(ranges[i].bottom,ranges[j].bottom)+1e-6)throw Error('门组范围相互重叠');}
   const rods=b.components.filter(p=>p.kind==='rail');if(rods.some(p=>bs.find(v=>v.id===p.bay).width<=2*p.endGap))throw Error('挂衣杆端部间距超过隔间净宽');for(let i=0;i<rods.length;i++)for(let j=i+1;j<rods.length;j++)if(rods[i].bay===rods[j].bay&&Math.abs((rods[i].at-rods[j].at)*innerHeight(b))<(rods[i].size+rods[j].size)/2&&Math.abs(rods[i].depth-rods[j].depth)<(rods[i].size+rods[j].size)/2)throw Error('挂衣杆相互重叠');
  }
  if(c.reusable!==undefined){keys(c.reusable,['kind','params']);if(!palette.some(p=>p.kind===c.reusable.kind)||c.reusable.params?.kind!==c.reusable.kind)throw Error('保存组件类型无效');const canonical=v=>JSON.stringify(v,(_,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value),parts=c.boxes.length===1?c.boxes[0].components:[],sample=copy(parts.find(p=>p.kind===c.reusable.kind)??null);let valid=parts.length===1;
   if(sample&&sample.kind==='slidingTop'&&parts.length===2){const zone=copy(parts.find(p=>p.kind==='openZone'));if(zone){delete zone.id;const expected={...defaultPart('openZone',c.boxes[0]),from:0,to:1,back:false,lower:false,upper:false};delete expected.id;valid=canonical(zone)===canonical(expected);}}
   if(sample)delete sample.id;if(!valid||!sample||canonical(sample)!==canonical(c.reusable.params))throw Error('保存组件参数须与实际组件一致');}
  const parts=derived(f);for(const part of parts){C().validate(part.furniture);for(const [i,map]of part.maps.entries())for(const rod of part.box.components.filter(p=>p.kind==='rail'&&p.bay===map.bay)){const y=baseHeight(part.box)+part.box.thickness+rod.at*innerHeight(part.box),z=rod.depth-part.box.d/2;for(let j=0;j<map.shelves.length;j++){if(shelfCollisionIgnored(f,{boxId:part.box.id,componentId:map.shelves[j].id}))continue;const shelf=C().shelfPart(part.furniture,i,j);if(shelf.bottom<y+rod.size/2-1e-6&&shelf.bottom+shelf.h>y-rod.size/2+1e-6&&shelf.z-shelf.d/2<z+rod.size/2-1e-6&&shelf.z+shelf.d/2>z-rod.size/2+1e-6)throw Error('挂衣杆与层板相交');}}}for(const part of fronts(f))if(part.furniture.h-2<(part.kind==='multiDoor'?rules().multiDoor.minHeight:rules().splitDoor.minHeight))throw Error('每段门板须至少60mm高');
  for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){const a=parts[i],b=parts[j];if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1e-6&&Math.min(a.top,b.top)-Math.max(a.y,b.y)>1e-6)throw Error('柜箱实体相互重叠，请更换拼接位置');}
  const size=dimensions(f);for(const [key,max]of [['w',6000],['d',1200],['h',3200]])check(size[key],key==='w'?150:key==='d'?(c.boxes.every(b=>b.carcass===false)?50:150):200,max,'整组'+key);if(!draft&&['w','d','h'].some(k=>Math.abs(f[k]-size[k])>.001))throw Error('组合外尺寸须与实际柜箱一致');check(f.mountHeight??0,0,20000,'柜底离地');return f;
 }
 function edit(f,fn){if(f.locked)throw Error('柜体已锁定');const next=copy(f);delete next.cabinet.reusable;fn(next.cabinet);const result=fit(next);return validate(result,{draft:true});}
 function doorComponent(count=3,bay='left'){if(!Number.isInteger(count)||count<1||count>rules().multiDoor.maxSegments)throw Error('多段门须有1–12个门段');return {id:'',kind:'multiDoor',bay,segments:Array.from({length:count},(_,i)=>({id:'',top:(i+1)/count,mode:'double',maxAngle:90,handle:'bar',finish:'solid',leaves:[{id:'',open:false},{id:'',open:false}]}))};}
 function defaultPart(kind,b,bay='left',at=.5){const common={id:'',kind};return kind==='foldDoor'?{...common,bay,x:-b.w/2+b.thickness,z:b.d/2,bottom:baseHeight(b)+1,height:innerHeight(b)+b.thickness-2,primaryWidth:rules().foldDoor.defaultPrimary,secondaryWidth:rules().foldDoor.defaultSecondary,side:'right',jointGap:2,edgeGap:1,maxAngle:rules().foldDoor.defaultAngle,foldAngle:rules().foldDoor.defaultFold,sequence:'fold-first',foldShare:rules().foldDoor.defaultShare,open:false,progress:1}:kind==='board'?{...common,name:'结构板',w:b.w-2*b.thickness,h:b.thickness,d:b.d-b.backThickness,x:0,y:b.h/2,z:b.backThickness/2}:kind==='deviceBay'?{...common,bay,height:b.h-2*b.thickness,depth:b.d-b.backThickness,rear:-b.d/2+b.backThickness}:kind==='openZone'?{...common,bay,from:.35,to:.6,side:'none',back:true,lower:true,upper:true,lowerFront:b.thickness,upperFront:b.thickness,extendSides:false,rearLip:b.thickness,backAtPanels:true,light:false}:kind==='panel'?{...common,bay,at,front:b.thickness,back:b.backThickness,extendLeft:false,extendRight:false,face:false,edgeGap:0}:kind==='drawerModule'?{...common,bay,bottom:(baseHeight(b)+b.thickness)/bodyHeight(b),height:160,lanes:1,boxTopInset:b.thickness,frontBottomOffset:0,frontTopOffset:0,open:false,extension:1,handle:'bar'}:kind==='slidingTop'?{...common,bay,open:false,extension:1,cableGap:30}:kind==='shelf'?{...common,bay,at,front:0,back:0}:kind==='divider'?{...common,at}:kind==='door'?{...common,bay,mode:'double',maxAngle:90,open:false,handle:'bar',finish:'solid'}:kind==='multiDoor'?doorComponent(3,bay):kind==='splitDoor'?{...common,bay,mode:'double',maxAngle:90,split:.65,lower:{open:false},upper:{open:false},handle:'bar',finish:'solid'}:kind==='rail'?{...common,bay,at,depth:b.d/2,size:rules().rail.size.default,endGap:rules().rail.endGap.default}:kind==='topClosure'?{...common,height:P().cabinetTopClosure.height.default,doorGap:P().cabinetTopClosure.doorGap.default}:kind==='drawers'?{...common,bay,heights:[160,160],open:false,extension:1}:kind==='plinth'?{...common,height:80,inset:40}:kind==='trim'?{...common,side:'left',size:18}:null;}
 function appendBox(c,params,target,side,gap,placement){
  if(c.boxes.length&&!c.boxes.some(v=>v.id===target))throw Error('请先选择拼接目标柜箱');
  const source=params?copy(params):box(),b={...source,id:idOf(c,'box'),components:[]},ids=new Map();delete b.attach;if(c.boxes.length)b.attach={boxId:target,side,gap,...placement};c.boxes.push(b);
  for(const p of source.components){const next={...p,id:idOf(c,'part')};ids.set(p.id,next.id);b.components.push(next);rekeyNested(c,next);}
  for(const p of b.components)if(ids.has(p.bay))p.bay=ids.get(p.bay);return {boxId:b.id};
 }
 function addBox(f,{target,side='right',gap=0,params}={}){let selected;const furniture=edit(f,c=>{selected=appendBox(c,params,target,side,gap);});return {furniture,selected};}
 function add(f,kind,{boxId,bay='left',at=.5,params}={}){if(kind==='box')return addBox(f,{target:boxId,params});let selected;const furniture=edit(f,c=>{const b=c.boxes.find(v=>v.id===boxId);if(!b)throw Error('请先将组件拖入柜箱');const p=params?copy(params):defaultPart(kind,b,bay,at);if(!p||p.kind!==kind)throw Error('组件类型无效');p.id=idOf(c,'part');if(['shelf','door','splitDoor','multiDoor','foldDoor','rail','drawers','openZone','panel','drawerModule','slidingTop','deviceBay'].includes(kind))p.bay=bay;if(['shelf','divider','rail'].includes(kind))p.at=at;if(kind==='slidingTop'){b.top=false;const lanes=bays(b);for(const lane of lanes)if(lane.id!==bay&&!b.components.some(v=>v.kind==='panel'&&v.bay===lane.id&&v.at===(bodyHeight(b)-b.thickness)/bodyHeight(b)))b.components.push({...defaultPart('panel',b,lane.id,(bodyHeight(b)-b.thickness)/bodyHeight(b)),id:idOf(c,'part'),front:0,back:0,face:true,edgeGap:1});const z=defaultPart('openZone',b,bay);if(!b.components.some(v=>v.kind==='openZone'&&v.bay===bay&&v.from===0&&v.to===1&&!v.back&&!v.lower&&!v.upper))b.components.push({...z,id:idOf(c,'part'),from:0,to:1,back:false,lower:false,upper:false});p.id=idOf(c,'part');}b.components.push(p);rekeyNested(c,p);selected={boxId,componentId:p.id};});return {furniture,selected};}
 function selection(f,s){const b=f.cabinet.boxes.find(b=>b.id===s?.boxId);return {box:b,component:b?.components.find(p=>p.id===s?.componentId)};}
 function update(f,s,changes){if(!s.componentId&&['thickness','backThickness'].some(k=>Object.hasOwn(changes,k))&&['w','h','d'].some(k=>Object.hasOwn(changes,k))){const dimensions=Object.fromEntries(['w','h','d'].filter(k=>Object.hasOwn(changes,k)).map(k=>[k,changes[k]])),rest=copy(changes);for(const k of Object.keys(dimensions))delete rest[k];return update(update(f,s,dimensions),s,rest);}return edit(f,c=>{const b=c.boxes.find(b=>b.id===s.boxId);if(!b)throw Error('柜箱不存在');const p=s.componentId?b.components.find(p=>p.id===s.componentId):b;if(!p)throw Error('组件不存在');if(['id','kind','components','attach'].some(k=>Object.hasOwn(changes,k)))throw Error('身份与连接须使用组件操作');const values=copy(changes);if(!p.kind&&p.carcass===false&&['bottom','top'].some(k=>Object.hasOwn(values,k)&&values[k]!==p[k]))throw Error('请在结构树选择实际顶底板编辑或删除');const boxBefore=!p.kind?copy(p):null,frameBefore=boxBefore&&p.components.some(v=>v.profile)&&['thickness','backThickness'].some(k=>Object.hasOwn(values,k)&&values[k]!==p[k])?copy(p):null;if(['drawers','drawerModule'].includes(p.kind)&&p.states){const states=drawerStates(p);if(Array.isArray(values.heights)&&values.states===undefined)values.states=values.heights.map((_,i)=>states[i]??{open:p.open,extension:p.extension??rules().drawers.defaultExtension});if(values.lanes!==undefined){if(!Number.isInteger(values.lanes))throw Error('抽屉列数须为整数');check(values.lanes,1,rules().drawers.maxLanes,'抽屉列数');if(values.states===undefined)values.states=Array.from({length:values.lanes},(_,i)=>states[i]??{open:p.open,extension:p.extension??rules().drawers.defaultExtension});}if(values.open!==undefined||values.extension!==undefined)values.states=(values.states??states).map(v=>({...v,...(values.open!==undefined?{open:values.open}:{}),...(values.extension!==undefined?{extension:values.extension}:{})}));}if(p.profile&&Object.keys(values).some(k=>p.kind==='drawerModule'?['lanes','handle','boxTopInset','frontBottomOffset','frontTopOffset'].includes(k):p.kind==='shelf'?['face','edgeGap','extendLeft','extendRight'].includes(k):p.kind==='slidingTop'?k==='cableGap':false))delete p.profile;Object.assign(p,values);for(const key of ['surface','color',...(isPlinth(p)||drawerAppearance(p)?['finish']:[])])if(Object.hasOwn(changes,key)&&changes[key]===undefined)delete p[key];if(boxBefore&&Object.hasOwn(values,'thickness'))for(const component of p.components)if(component.kind==='panel'&&!component.profile&&Math.abs(component.at*bodyHeight(boxBefore)+boxBefore.thickness-bodyHeight(boxBefore))<.001)component.at=(bodyHeight(p)-p.thickness)/bodyHeight(p);if(frameBefore)Profiles().editFrame(frameBefore,p,{makeId:()=>idOf(c,'part')});if(!frameBefore&&!p.kind&&['w','h','d','thickness'].some(k=>Object.hasOwn(values,k)))for(const component of p.components)Profiles().rebaseBoard(p,component);});}
 function connect(f,boxId,target,side,gap=0,placement){return edit(f,c=>{const b=c.boxes.find(b=>b.id===boxId);if(!b||c.boxes[0]===b)throw Error('起点柜箱不能重接；可调整其尺寸');const prior=b.attach??{};b.attach={boxId:target,side,gap,...Object.fromEntries(['align','offset'].filter(k=>(placement??prior)[k]!==undefined).map(k=>[k,(placement??prior)[k]]))};});}
 function remove(f,s){if(s?.board&&horizontalSelection(f,s))return update(f,s,{[s.board]:false});return edit(f,c=>{const b=c.boxes.find(b=>b.id===s.boxId);if(!b)throw Error('柜箱不存在');if(!s.componentId){if(c.boxes.some(v=>v.attach?.boxId===b.id))throw Error('请先移走或删除连接在此箱上的柜箱');c.boxes=c.boxes.filter(v=>v!==b);return;}const p=b.components.find(v=>v.id===s.componentId);if(p?.kind==='divider'&&b.components.some(v=>v.bay===p.id))throw Error('此隔板右侧仍有组件，请先移动或移除');b.components=b.components.filter(v=>v.id!==s.componentId);});}
 function drop(f,kind,point,params){const parts=layout(f);if(kind==='box'){if(!parts.length)return addBox(f,{params});const p=parts.reduce((best,p)=>Math.hypot(point.x-p.x,point.y-(p.y+p.box.h/2))<Math.hypot(point.x-best.x,point.y-(best.y+best.box.h/2))?p:best),dx=(point.x-p.x)/p.box.w,dy=(point.y-p.y-p.box.h/2)/p.box.h,side=Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'bottom':'top';return addBox(f,{target:p.box.id,side,params});}
  const p=parts.find(p=>point.x>=p.x-p.box.w/2&&point.x<=p.x+p.box.w/2&&point.y>=p.y&&point.y<=p.y+p.box.h);if(!p)throw Error('请将组件拖入柜箱内部');const b=p.box,t=b.thickness,localX=point.x-p.x,base=baseHeight(b)+t,inner=innerHeight(b),bs=bays(b),bay=bs.find(b=>localX>=b.left&&localX<=b.right);if(!bay&&!['plinth','trim','topClosure'].includes(kind))throw Error('目标是结构板，请移至柜腔');if(kind==='trim'){const side=[['left',Math.abs(localX+b.w/2)],['right',Math.abs(localX-b.w/2)],['top',Math.abs(point.y-p.y-b.h)]].sort((a,b)=>a[1]-b[1])[0][0];params={...(params??defaultPart(kind,b)),side};}if(kind==='board'){params={...copy(params??defaultPart(kind,b)),x:localX,y:point.y-p.y};if(params.profile)params.profile.box={...params.profile.box,w:b.w,d:b.d,h:b.h,thickness:b.thickness,base:baseHeight(b)};}const snap=rules().snap;let at=kind==='divider'?Math.round((localX+b.w/2-t)/snap)*snap/(b.w-2*t):Math.round((point.y-p.y-base)/snap)*snap/inner;at=Math.max(.001,Math.min(.999,at));if(['openZone','panel','drawerModule'].includes(kind)){params=copy(params??defaultPart(kind,b,bay?.id??'left'));const h=bodyHeight(b),level=Math.round((point.y-p.y)/snap)*snap;if(kind==='panel')params.at=Math.max(0,Math.min(h-b.thickness,level))/h;if(kind==='drawerModule')params.bottom=Math.max(Math.max(0,-params.frontBottomOffset),Math.min(h-params.height-Math.max(0,params.frontTopOffset),level-params.height/2))/h;if(kind==='openZone'){const height=(params.to-params.from)*h,min=params.lower?b.thickness:0,max=h-(params.upper?b.thickness:0),bottom=Math.max(min,Math.min(max-height,level-height/2));params.from=bottom/h;params.to=(bottom+height)/h;}}return add(f,kind,{boxId:b.id,bay:bay?.id??'left',at,params});}
 function move(f,s,point){if(s?.board&&horizontalSelection(f,s)){const row=layout(f).find(v=>v.box.id===s.boxId);if(point.x<row.x-row.box.w/2||point.x>row.x+row.box.w/2)throw Error('开放区边界层板只能在所属柜箱内调整；跨柜请复制为固定层板');return {furniture:moveShelf(f,s,point.y-row.y,{snap:true,clamp:true}),selected:s};}const source=selection(f,s);if(!source.box)throw Error('组件不存在');if(!s.componentId){const parts=layout(f).filter(p=>p.box.id!==s.boxId);if(!parts.length)throw Error('起点柜箱位置由整组控制');const p=parts.reduce((a,b)=>Math.hypot(point.x-a.x,point.y-a.y-a.box.h/2)<Math.hypot(point.x-b.x,point.y-b.y-b.box.h/2)?a:b),dx=(point.x-p.x)/p.box.w,dy=(point.y-p.y-p.box.h/2)/p.box.h,side=Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'bottom':'top';return {furniture:connect(f,s.boxId,p.box.id,side),selected:s};}
  const p=source.component;if(!p)throw Error('组件不存在');let next=remove(f,s);const result=drop(next,p.kind,point,p),fresh=result.selected.componentId;next=result.furniture;const target=selection(next,result.selected).component;nodes(target).forEach((node,i)=>node.id=nodes(p)[i].id);validate(next);return {furniture:next,selected:{...result.selected,componentId:p.id}};
 }
 function insert(f,config,point){
  validate(fit({...create(),cabinet:copy(config)}));const root=config.boxes[0],first=drop(f,'box',point,root),map=new Map([[root.id,first.selected.boxId]]),pending=config.boxes.slice(1);
  const furniture=edit(first.furniture,c=>{while(pending.length){const i=pending.findIndex(b=>map.has(b.attach.boxId));if(i<0)throw Error('柜箱连接目标不可达');const b=pending.splice(i,1)[0],s=appendBox(c,b,map.get(b.attach.boxId),b.attach.side,b.attach.gap??0,Object.fromEntries(['align','offset'].filter(k=>b.attach[k]!==undefined).map(k=>[k,b.attach[k]])));map.set(b.id,s.boxId);}});return {furniture,selected:first.selected};
 }
 function transfer(source,pick,target,point){
  const selected=selection(source,pick);if(!selected.component)throw Error('请选择要移动的柜内组件');
  const params=pick.board?boardParams(source,pick):copy(selected.component),from=remove(source,pick),added=drop(target,pick.board?'panel':params.kind,point,params);
  // Target trees have their own identity namespace. Preserve the incoming ID
  // when available; conflicts receive one deterministic ID without renaming
  // or removing any existing target component.
  const to=added.furniture,part=selection(to,added.selected).component,occupied=new Set(to.cabinet.boxes.flatMap(b=>[b.id,...b.components.filter(p=>p!==part).flatMap(nodes).map(p=>p.id)]));
  const old=nodes(params),fresh=nodes(part);for(let i=0;i<fresh.length;i++){const wanted=old[i]?.id;let id=wanted;if(!id||occupied.has(id)){let n=1;while(occupied.has('moved'+n))n++;id='moved'+n;}fresh[i].id=id;occupied.add(id);}
  validate(from,{draft:true});validate(to);return {source:from,furniture:to,selected:{...added.selected,componentId:part.id}};
 }
 function drawerStates(p){return Array.from({length:p.kind==='drawerModule'?p.lanes:p.heights.length},(_,i)=>({...p.states?.[i]??{open:p.open,extension:p.extension??rules().drawers.defaultExtension}}));}
 function updateDrawer(f,s,index,value){const {component:p}=selection(f,s);if(!['drawers','drawerModule'].includes(p?.kind)||!Number.isInteger(index)||index<0||index>=drawerStates(p).length)throw Error('请选择有效抽屉层');check(value,0,100,'抽屉伸出百分比');const states=drawerStates(p);if(states.length===1)return update(f,s,{open:value>0,extension:value/100});states[index]={open:value>0,extension:value/100};return update(f,s,{states});}
 function motionState(f,part){const row=derived(f).find(p=>part.column>=p.column&&part.column<p.column+p.maps.length),map=row?.maps[part.column-row.column],p=part.componentId?row?.box.components.find(p=>p.id===part.componentId):part.drawer!==undefined?row?.box.components.find(p=>p.kind==='drawerModule'&&p.bay===map?.bay)??map?.drawers:part.lid?row?.box.components.find(p=>p.kind==='slidingTop'&&p.bay===map?.bay):row?.box.components.find(p=>p.kind==='multiDoor'&&p.bay===map?.bay&&p.segments.some(s=>s.id===part.section))??map?.door;if(!p)throw Error('活动组件不存在');if(part.innerTray||part.section==='innerTray'){if(!p.innerTray)throw Error('内抽不存在');return {row,p,state:p.innerTray,limit:100,innerTray:true};}if(p.kind==='splitDoor'&&!['lower','upper'].includes(part.section))throw Error('请选择上段或下段门');
  if(p.kind==='drawerModule'&&part.lane!==undefined){if(!Number.isInteger(part.lane)||part.lane<0||part.lane>=p.lanes)throw Error('请选择有效抽屉列');return p.lanes===1?{row,p,state:drawerStates(p)[0],limit:100}:{row,p,state:drawerStates(p)[part.lane],limit:100,drawer:part.lane};}
  if(p.kind==='drawers'&&part.drawer!==undefined){if(!Number.isInteger(part.drawer)||part.drawer<0||part.drawer>=p.heights.length)throw Error('请选择有效抽屉层');return {row,p,state:drawerStates(p)[part.drawer],limit:100,drawer:part.drawer};}
  if(p.kind==='foldDoor')return {row,p,state:p,limit:100};
  if(p.kind==='multiDoor'){const segment=p.segments.find(s=>s.id===part.section);if(!segment)throw Error('请选择有效门段');const leaf=part.leafId?segment.leaves.find(l=>l.id===part.leafId):segment.leaves[part.leaf??0];if(!leaf||part.leaf!==undefined&&(!Number.isInteger(part.leaf)||part.leaf<0))throw Error('请选择有效门扇');return {row,p,segment,state:leaf,limit:leaf.maxAngle??segment.maxAngle};}
  return {row,p,state:p.kind==='splitDoor'?p[part.section]:['drawers','drawerModule'].includes(p.kind)&&p.states?{...p,open:drawerStates(p).every(v=>v.open)}:p,limit:['drawers','drawerModule','slidingTop'].includes(p.kind)?100:p.maxAngle};
 }
 function motion(f,part,value){if(!Number.isFinite(value))throw Error('开启程度须为有效数值');const {row,p,segment,state,limit,drawer,innerTray}=motionState(f,part);if(value<0||value>limit)throw Error('开启程度超出组件范围');const s={boxId:row.box.id,componentId:p.id};if(innerTray)return update(f,s,{open:value>0?true:p.open,extension:value>0?Math.max(p.extension??1,value/100):p.extension??1,innerTray:{...p.innerTray,open:value>0,extension:value/100}});if(['drawers','drawerModule'].includes(p.kind)&&drawer!==undefined)return updateDrawer(f,s,drawer,value);if(p.kind==='multiDoor')return updateLeaf(f,s,segment.id,state.id,{open:value>0,angle:value});if(p.kind==='foldDoor')return update(f,s,{open:value>0,progress:value/100});const changes=p.kind==='splitDoor'?{[part.section]:{open:value>0,angle:value}}:p.kind==='door'?{open:value>0,angle:value}:{open:value>0,extension:value/100};return update(f,s,changes);}
 function doorSelection(c,s,segmentId){const p=c.boxes.find(b=>b.id===s.boxId)?.components.find(p=>p.id===s.componentId),segment=p?.segments?.find(v=>v.id===segmentId);if(p?.kind!=='multiDoor'||!segment)throw Error('门段不存在');return {p,segment};}
 function updateSegment(f,s,segmentId,changes){return edit(f,c=>{keys(changes,['top','mode','maxAngle','handle','finish','color']);const {p,segment}=doorSelection(c,s,segmentId);if(p.profile&&['top','mode','handle','finish','color'].some(k=>Object.hasOwn(changes,k)&&changes[k]!==segment[k])){delete p.profile;for(const s of p.segments){s.leaves=s.leaves.slice(0,s.mode==='double'?2:1);}}Object.assign(segment,copy(changes));const count=p.profile?segment.leaves.length:segment.mode==='double'?2:1;segment.leaves=segment.leaves.slice(0,count);while(segment.leaves.length<count)segment.leaves.push({id:idOf(c,'leaf'),open:false});for(const leaf of segment.leaves)if(leaf.angle>(leaf.maxAngle??segment.maxAngle))leaf.angle=leaf.maxAngle??segment.maxAngle;});}
 function updateLeaf(f,s,segmentId,leafId,changes){return edit(f,c=>{keys(changes,['open','angle','maxAngle']);const {segment}=doorSelection(c,s,segmentId),leaf=segment.leaves.find(v=>v.id===leafId);if(!leaf)throw Error('门扇不存在');for(const [key,value]of Object.entries(changes))if(value===undefined)delete leaf[key];else leaf[key]=value;if(Object.hasOwn(changes,'maxAngle')&&leaf.angle>(leaf.maxAngle??segment.maxAngle))leaf.angle=leaf.maxAngle??segment.maxAngle;});}
 function splitSegment(f,s,segmentId){return edit(f,c=>{const {p,segment}=doorSelection(c,s,segmentId);if(p.profile){delete p.profile;for(const s of p.segments??[]){s.leaves=s.leaves.slice(0,s.mode==='double'?2:1);}}if(p.segments.length>=rules().multiDoor.maxSegments)throw Error('多段门最多12段');const i=p.segments.indexOf(segment),top=segment.top,previous=p.segments[i-1]?.top??0;segment.top=(top+previous)/2;const next={...copy(segment),id:idOf(c,'segment'),top,leaves:segment.leaves.map(l=>({...l,id:'',open:false}))};p.segments.splice(i+1,0,next);for(const leaf of next.leaves){leaf.id=idOf(c,'leaf');delete leaf.angle;}});}
 function removeSegment(f,s,segmentId){return edit(f,c=>{const {p,segment}=doorSelection(c,s,segmentId);if(p.profile){delete p.profile;for(const s of p.segments??[]){s.leaves=s.leaves.slice(0,s.mode==='double'?2:1);}}if(p.segments.length===1)throw Error('至少保留一个门段');const i=p.segments.indexOf(segment);if(i>0)p.segments[i-1].top=segment.top;p.segments.splice(i,1);});}
 function setDoorOpening(f,s,open,segmentId){return edit(f,c=>{if(typeof open!=='boolean')throw Error('开关无效');const p=c.boxes.find(b=>b.id===s.boxId)?.components.find(p=>p.id===s.componentId);if(p?.kind!=='multiDoor')throw Error('请选择多段门');const segments=segmentId?[doorSelection(c,s,segmentId).segment]:p.segments;for(const segment of segments)for(const leaf of segment.leaves){leaf.open=open;leaf.angle=open?leaf.maxAngle??segment.maxAngle:0;}});}
 function convertDoor(f,s){return edit(f,c=>{const b=c.boxes.find(b=>b.id===s.boxId),p=b?.components.find(p=>p.id===s.componentId);if(!p||!['door','splitDoor'].includes(p.kind))throw Error('请选择普通门组或上下分段门');const source=copy(p),bands=source.kind==='door'?[['storage',1,source]]:[['lower',source.split,source.lower],['upper',1,source.upper]];Object.keys(p).forEach(k=>delete p[k]);Object.assign(p,{id:source.id,kind:'multiDoor',...(source.hingeCount===undefined?{}:{hingeCount:source.hingeCount}),bay:source.bay,segments:[]});for(const [,top,state]of bands){const segment={id:idOf(c,'segment'),top,mode:source.mode,maxAngle:source.maxAngle,handle:source.handle,finish:source.finish,...(source.color?{color:source.color}:{}),leaves:[]};p.segments.push(segment);for(let i=0;i<(source.mode==='double'?2:1);i++)segment.leaves.push({id:idOf(c,'leaf'),open:state.open,...(state.angle===undefined?{}:{angle:state.angle})});}});}
 function spatial(f){const c=copy(f.cabinet);delete c.reusable;delete c.appearance;for(const b of c.boxes){delete b.surface;delete b.color;}for(const b of c.boxes)for(const p of b.components)for(const node of [p,...(p.segments||[])])for(const key of ['surface','color','finish','name','removable','lowerRemovable','upperRemovable'])delete node[key];for(const b of c.boxes)for(const p of b.components)if(p.profile){if(p.profile.frame){delete p.profile.frame.reference;delete p.profile.frame.current;}delete p.profile.baseline.color;delete p.profile.baseline.segments;for(const part of p.profile.parts){delete part.material;if(part.motion)delete part.motion.phase;}}const separateDrawerHardware=c.boxes.some(b=>b.components.some(p=>p.kind==='drawers'&&!p.profile&&p.handle!==undefined&&b.components.some(d=>d.bay===p.bay&&!d.profile&&['door','splitDoor','multiDoor'].includes(d.kind))));
  return {...c,...(separateDrawerHardware?{drawerHandleRule:rules().drawerAppearance.handleRule}:{}),...(c.boxes.some(b=>b.components.some(p=>p.kind==='foldDoor'))?{foldDoorRule:rules().foldDoor.version}:{}),...(f.cabinet.boxes.some(b=>b.components.some(p=>p.kind==='board'&&p.profile))?{profileBoundsRule:'rigid-outer-faces-v1'}:{}),...(f.cabinet.boxes.some(b=>b.components.some(p=>p.profile?.parts.some(part=>part.motion)))?{profileOpeningRule:'drawer-passage-v1'}:{}),...(serviceConfig(f.cabinet)?{serviceRule:P().cabinetService.version}:{}),componentRule:rules().version,...(hasZones(f)?{openZoneRule:rules().openZone.version}:{}),...(c.boxes.some(b=>b.components.some(p=>p.kind==='multiDoor'))?{multiDoorRule:rules().multiDoor.version}:{})};}
 function specification(f){const c=copy(f.cabinet);delete c.reusable;for(const b of c.boxes)for(const p of b.components){if(p.profile){if(p.profile.frame){delete p.profile.frame.reference;delete p.profile.frame.current;}delete p.profile.baseline.segments;for(const part of p.profile.parts)if(part.motion)part.motion.phase=0;}if(p.removed!==undefined)p.removed=false;if(p.innerTray){p.innerTray.open=false;p.innerTray.extension=1;}if(p.kind==='foldDoor'){p.open=false;p.progress=1;}if(p.kind==='door'){p.open=false;delete p.angle;}if(p.kind==='splitDoor'){p.lower={open:false};p.upper={open:false};}if(p.kind==='multiDoor')for(const s of p.segments)for(const leaf of s.leaves){leaf.open=false;delete leaf.angle;}if(['drawers','drawerModule','slidingTop'].includes(p.kind)){p.open=false;delete p.extension;delete p.states;}}return c;}
 function preset(f,s,name){if(!name?.trim()||name.length>80)throw Error('组件名称须为1–80字');const v=selection(f,s);let out;if(!s?.boxId){out=copy(f);out.cabinet=specification(f);}else if(!s.componentId){out=create();out.cabinet.boxes=[copy(v.box)];delete out.cabinet.boxes[0].attach;out=fit(out);}else{const p=s.board?boardParams(f,s):copy(v.component);if(!p)throw Error('组件不存在');delete p.id;const b=copy(v.box);b.components=[];delete b.attach;if(p.bay!==undefined)p.bay='left';out=create();out.cabinet.boxes=[b];const value=add(out,p.kind,{boxId:b.id,at:p.at??.5,params:p});out=value.furniture;out.cabinet.reusable={kind:p.kind,params:p};}const reusableKind=out.cabinet.reusable?.kind;out.cabinet=specification(out);if(reusableKind){const params=copy(out.cabinet.boxes[0].components.find(p=>p.kind===reusableKind));delete params.id;out.cabinet.reusable={kind:reusableKind,params};}return {...out,id:undefined,name:name.trim(),cx:0,cy:0,rot:0,flip:false,mountHeight:0,price:0};}
 // Explicit one-time conversion. Unsupported recipes/overrides fail closed;
 // production never interprets a legacy tree as a component cabinet.
 function upgrade(f,options={}){
  if(is(f))return validate(copy(f));if(f.locked)throw Error('柜体已锁定');
  try{const result=upgradeStandard(f,options);if(options.frontBand)for(const b of result.cabinet.boxes)b.frontBand=true;return Profiles().equivalent(f,result)?result:Profiles().convert(f);}catch(error){if(f.kitchen||f.obj)throw error;return Profiles().convert(f);}
 }
 function upgradeStandard(f,{referencePrice}={}){
  if(is(f))return validate(copy(f));if(f.locked)throw Error('柜体已锁定');
  if(['entry-console','tv-floor'].includes(C().config(f).template))return upgradeZones(f);
  const c=C().config(f),unsupported=()=>{throw Error('此柜含暂不能完整升级的结构，请保留原柜');};
  if(!['cabinet','nightstand','bookshelf','chest','shoecab','wardrobe'].includes(f.type)||f.kitchen||f.obj||!['storage','book','wardrobe-hanging'].includes(c.template)||Object.keys(c).some(k=>!['version','template','thickness','backThickness','plinth','boxConstruction','boxJoints','doorOverlay','doorMaxAngle','columns','topClosure','appearance'].includes(k)))unsupported();C().validate(f);
  const result={...copy(f),type:'cabinet',h:C().height(f),mountHeight:P().bottomHeight(f),cabinet:{version:2,boxes:[],...(c.appearance?{appearance:copy(c.appearance)}:{})}},assembly=C().assemblyLayout(f,c),lanes=C().layout(f);
  if(f.type!=='cabinet'&&f.price===undefined&&f.referencePrice===undefined){const catalog=root.FurnishCatalogData||(typeof require==='function'?require('../data/catalog.js'):null);result.referencePrice=referencePrice??catalog?.typePrices[f.type]??0;}
  for(const group of assembly.boxes){
   const b={...box('box'+(result.cabinet.boxes.length+1)),w:group.width,d:f.d,h:C().height(f),thickness:c.thickness,backThickness:C().backThickness(c),components:[]};
   if(result.cabinet.boxes.length)b.attach={boxId:result.cabinet.boxes.at(-1).id,side:'right',gap:0};result.cabinet.boxes.push(b);
   const addPart=value=>{const p={...value,id:idOf(result.cabinet,'part')};b.components.push(p);return p.id;};
   if(c.plinth)addPart({kind:'plinth',height:c.plinth,inset:P().cabinetDetail.plinthInset});if(c.topClosure)addPart({kind:'topClosure',...copy(c.topClosure)});
   let bay='left';for(let i=group.start;i<group.end;i++){
    const col=c.columns[i];if(Object.keys(col).some(k=>!['width','door','doorOpen','doorAngle','doorMaxAngle','doorLeaves','doorLimits','doorSections','handle','finish','doorColor','drawers','drawerColumns','shelves','shelfInsets','bottomPanel','topOpen'].includes(k))||col.topOpen||col.drawers.length&&(col.drawerColumns??1)!==1)unsupported();
    if(i>group.start)bay=addPart({kind:'divider',at:(lanes[i].left-c.thickness/2-group.left-c.thickness)/(b.w-2*c.thickness)});
    if(col.bottomPanel===false){if(group.count!==1)unsupported();b.bottom=false;}
    for(const [j,level]of col.shelves.entries())addPart({kind:'shelf',bay,at:level/innerHeight(b),front:col.shelfInsets?.[j]?.front??0,back:col.shelfInsets?.[j]?.back??0});
    const hanging=c.template==='wardrobe-hanging'?C().hangingLayout(f,i,c):null;
    if(col.door!=='none'){
     if(C().doorOverlay(f,c)!=='full')unsupported();const states=col.doorLeaves??[{open:!!col.doorOpen,angle:col.doorAngle??C().maxDoorAngle(c,col)}],distinct=states.some(state=>state.open!==states[0].open||(state.angle??C().maxDoorAngle(c,col))!==(states[0].angle??C().maxDoorAngle(c,col)));
     if(hanging||col.doorLimits||distinct){
      const fallback={open:!!col.doorOpen,angle:col.doorAngle},bands=hanging?.bands??[{section:'storage',bottom:c.plinth+col.drawers.reduce((n,d)=>n+d.height,0),top:C().topDoorLimit(f,c)}],bottom=bands[0].bottom,top=bands.at(-1).top,part={kind:'multiDoor',bay,segments:[]};addPart(part);const p=b.components.at(-1);
      for(const [index,band]of bands.entries()){
       const segment={id:idOf(result.cabinet,'segment'),top:index===bands.length-1?1:(band.top-bottom)/(top-bottom),mode:col.door,maxAngle:col.doorMaxAngle??c.doorMaxAngle??90,handle:col.handle??'bar',finish:col.finish??'solid',...(col.doorColor?{color:col.doorColor}:{}),leaves:[]};p.segments.push(segment);
       for(let j=0;j<(col.door==='double'?2:1);j++){const state=hanging?(col.doorSections?.[band.section]??fallback):(col.doorLeaves?.[j]??fallback),limit=C().maxDoorAngle(c,col,band.section,j),own=Object.hasOwn(col.doorLimits?.[band.section]??{},j);segment.leaves.push({id:idOf(result.cabinet,'leaf'),open:!!state.open,angle:Math.min(state.angle??C().maxDoorAngle(c,col,band.section),limit),...(own?{maxAngle:limit}:{})});}
      }
     }else addPart({kind:'door',bay,mode:col.door,open:states[0].open,angle:states[0].angle??C().maxDoorAngle(c,col),maxAngle:C().maxDoorAngle(c,col),handle:col.handle??'bar',finish:col.finish??'solid',...(col.doorColor?{color:col.doorColor}:{})});
    }
    if(col.drawers.length){const states=col.drawers.map(d=>{if(Object.keys(d).some(k=>!['height','open','extension','lanes'].includes(k))||d.lanes&&(d.lanes.length!==1||Object.keys(d.lanes[0]).some(k=>!['open','extension'].includes(k))))unsupported();return d.lanes?.[0]??d;}),distinct=states.some(d=>d.open!==states[0].open||(d.extension??1)!==(states[0].extension??1));if(C().doorOverlay(f,c)!=='full')unsupported();addPart({kind:'drawers',bay,heights:col.drawers.map(d=>d.height),open:!!states[0].open,extension:states[0].extension??1,...(distinct?{states:states.map(d=>({open:!!d.open,extension:d.extension??1}))}:{})});}
    if(hanging)for(const rod of hanging.rods)addPart({kind:'rail',bay,at:(rod.y-baseHeight(b)-b.thickness)/innerHeight(b),depth:rod.z+b.d/2,size:rod.size,endGap:(lanes[i].width-rod.w)/2});

   }
  }
  return validate(fit(result));
 }
 function upgradeZones(f){
  C().validate(f);const c=C().config(f),fail=()=>{throw Error('此柜含暂不能完整升级的结构，请保留原柜');};
  if(!['cabinet','vanity'].includes(f.type)||f.kitchen||f.obj||c.thickness!==18||c.plinth||c.boxConstruction&&c.boxConstruction!=='shared'||c.tiers||c.boxJoints||c.stackedBoxes||c.doorOverlay!=='full')fail();
  if(Object.keys(c).some(k=>!['version','template','thickness','backThickness','plinth','doorOverlay','doorMaxAngle','columns','topClosure','entry','appearance'].includes(k)))fail();
  const out={...copy(f),mountHeight:P().bottomHeight(f),cabinet:{version:2,boxes:[],...(c.appearance?{appearance:copy(c.appearance)}:{})}},b={...box(),w:f.w,d:f.d,h:C().height(f),thickness:c.thickness,backThickness:C().backThickness(c),bottom:!c.entry,components:[]};out.cabinet.boxes.push(b);
  const add=p=>{p.id=idOf(out.cabinet,'part');b.components.push(p);if(p.kind==='multiDoor')rekeyNested(out.cabinet,p);return p.id;},panel=(bay,y,front=18,extra={})=>add({...defaultPart('panel',b,bay,y/bodyHeight(b)),front,back:b.backThickness,...extra}),zone=(bay,from,to,extra={})=>add({...defaultPart('openZone',b,bay),from:from/bodyHeight(b),to:to/bodyHeight(b),...extra});
  if(c.topClosure)add({kind:'topClosure',...copy(c.topClosure)});
  if(c.entry){
   if(c.columns.length!==1)fail();const e=c.entry,col=c.columns[0],lower=e.shoeHeight+e.lowerHeight,upper=lower+e.nicheHeight,drawers=col.drawers.reduce((n,d)=>n+d.height,0);
   if(Object.keys(col).some(k=>!['width','door','doorAngle','doorOpen','doorMaxAngle','doorLeaves','doorSections','drawerColumns','drawers','handle','finish','doorColor','shelves','shelfInsets','topOpen'].includes(k))||col.topOpen||col.drawers.length>1||col.doorLeaves)fail();
   zone('left',0,e.shoeHeight-b.thickness,{lower:false,upper:true,upperFront:b.thickness});
   if(e.shoeShelf!==false)panel('left',e.shoeHeight/2-b.thickness);
   zone('left',lower,upper,{side:e.openSide,lowerFront:0,upperFront:b.thickness,extendSides:true,backAtPanels:false,light:true});
   for(const [i,level]of col.shelves.entries())add({kind:'shelf',bay:'left',at:level/innerHeight(b),front:col.shelfInsets?.[i]?.front??0,back:col.shelfInsets?.[i]?.back??0});
   if(col.door!=='none')for(const [section,bottom,top,drop]of [['lower',e.shoeHeight-b.thickness,lower-(drawers||b.thickness),e.lowerDoorDrop??0],['upper',upper,C().topDoorLimit(f,c),0]]){
    const state=col.doorSections?.[section]??{open:col.doorOpen,angle:col.doorAngle},maxAngle=C().maxDoorAngle(c,col,section),p=doorComponent(1);p.range={bottom:bottom/b.h,top:top/b.h};p.drop=drop;const segment=p.segments[0];Object.assign(segment,{mode:col.door,maxAngle,handle:col.handle??'bar',finish:col.finish??'solid',...(col.doorColor?{color:col.doorColor}:{})});segment.leaves=Array.from({length:col.door==='double'?2:1},()=>({id:'',open:!!state.open,angle:state.angle??maxAngle}));add(p);
   }
   if(drawers){const d=col.drawers[0],states=d.lanes?.map(v=>({open:!!v.open,extension:v.extension??1}));add({...defaultPart('drawerModule',b),bottom:(lower-drawers)/bodyHeight(b),height:drawers,lanes:col.drawerColumns??1,frontTopOffset:-b.thickness,open:!!d.open,extension:d.extension??1,handle:col.handle??'bar',...(states?{states}:{})});}
  }else{
   if(c.topClosure)fail();const lanes=C().layout(f);b.top=false;let bay='left';
   for(const [i,col]of c.columns.entries()){
    if(Object.keys(col).some(k=>!['width','cableGap','door','doorColor','doorOpen','drawers','finish','handle','shelves','top','topOpen'].includes(k))||col.door!=='none'||col.shelves.length||col.drawers.length>1||!['fixed','drawer'].includes(col.top))fail();
    if(i)bay=add({kind:'divider',at:(lanes[i].left-b.thickness/2+b.w/2-b.thickness)/(b.w-2*b.thickness)});
    if(col.top==='drawer'){if(col.drawers.length)fail();zone(bay,0,bodyHeight(b),{lower:false,upper:false,back:false});add({kind:'slidingTop',bay,open:!!col.topOpen,extension:1,cableGap:col.cableGap??0});}
    else{panel(bay,bodyHeight(b)-b.thickness,0,{back:0,face:true,edgeGap:1});if(col.drawers.length){const d=col.drawers[0];if(d.lanes)fail();add({...defaultPart('drawerModule',b,bay),bottom:b.thickness/bodyHeight(b),height:d.height,frontBottomOffset:-b.thickness,open:!!d.open,extension:d.extension??1,handle:col.handle??'bar'});}}
   }
  }
  return validate(fit(out));
 }
 // Measurements read the same closed production boards used for collisions.
 // They never turn an open box boundary into an invented physical board.
 function measurementRows(f){
  const M=root.FurnishCabinetMotion||require('./cabinet-motion.js'),records=M.boards(f,{includeStatic:true}).map(v=>({...v,left:Math.min(...v.poly.map(p=>p[0])),right:Math.max(...v.poly.map(p=>p[0])),back:Math.min(...v.poly.map(p=>p[1])),front:Math.max(...v.poly.map(p=>p[1]))}));
  return derived(f).map(row=>({...row,records:records.filter(v=>v.metadata.cabinetBuilder?.boxId===row.box.id)}));
 }
 function cavityBands(row,bay,{ignoreShelves=false}={}){
  const b=row.box,t=b.thickness,left=row.x+bay.left,right=row.x+bay.right,base=row.y+(b.bottom?baseHeight(b)+t:0),cap=b.top!==false||b.components.some(p=>p.kind==='slidingTop'&&p.bay===bay.id),top=row.y+bodyHeight(b)-(cap?t:0),eps=.001;
  const across=v=>v.right>left+eps&&v.left<right-eps;
  const drawers=row.records.filter(v=>v.motion?.kind==='cabinetdrawer'&&!v.metadata.cabinetPart?.lid&&across(v)&&v.back<row.z+b.d/2-t-eps),floor=base,drawerBands=[];for(const key of new Set(drawers.map(v=>v.metadata.cabinetBuilder.componentId+':'+(v.motion.drawer??0)))){const parts=drawers.filter(v=>v.metadata.cabinetBuilder.componentId+':'+(v.motion.drawer??0)===key);drawerBands.push({bottom:Math.min(...parts.map(v=>v.bottom)),top:Math.max(...parts.map(v=>v.top)),metadata:{}});}
  const boards=row.records.filter(v=>(!v.motion||v.metadata.cabinetPart?.lid&&!v.metadata.cabinetDrawerBoard)&&(!ignoreShelves||v.metadata.cabinetBuilder?.kind!=='shelf')&&across(v)&&(v.top-v.bottom<=t+eps||b.carcass===false&&v.metadata.cabinetSection==='plinth')&&v.front-v.back>t+eps&&v.top>floor+eps&&v.bottom<top-eps).concat(drawerBands.filter(v=>v.top>floor+eps&&v.bottom<top-eps)).sort((a,b)=>a.bottom-b.bottom),bands=[];let bottom=floor,lower=null;
  for(const v of boards){if(v.bottom>bottom+eps)bands.push({bottom,top:v.bottom,lower,upper:v});if(v.top>bottom){bottom=v.top;lower=v;}}
  if(top>bottom+eps)bands.push({bottom,top,lower,upper:null});return bands;
 }
 // Use the panel metadata, never the bay opening or the projected open width.
 function doorWidths(row,bay){
  const groups=[];
  for(const v of row.records){
   const {cabinetDoorSize:size,cabinetBuilder:part,cabinetFoldDoor:fold}=v.metadata;
   if(!size||!(size.width>0))continue;
   const door=row.box.components.find(p=>p.id===part.componentId);
   if(door?.bay!==bay.id)continue;
   const section=part.segmentId??size.section,componentId=door.id;
   const same=groups.find(g=>g.componentId===componentId&&g.section===section&&g.width===size.width&&!fold);
   if(same){same.count++;continue;}
   let a=[v.left,v.top,v.front],b=[v.right,v.top,v.front];
   if(fold){
    const pose=foldPose(row.box,door,0),edge=size.leaf?pose.secondary.slice(1,3):pose.primary.slice(2,4);
    [a,b]=edge.map(([x,z])=>[row.x+x,v.top,row.z+z]);
   }
   groups.push({componentId,section,width:size.width,count:1,a,b});
  }
  return groups;
 }
 function measurements(f,{ignoreShelves=false}={}){
  return measurementRows(f).flatMap(row=>bays(row.box).map((bay,index)=>{
   const b=row.box,left=row.x+bay.left,right=row.x+bay.right,back=row.z-b.d/2,front=row.z+b.d/2,eps=.001,backs=row.records.filter(v=>v.metadata.cabinetBack&&v.right>left+eps&&v.left<right-eps),faces=row.records.filter(v=>v.motion&&(v.motion.kind==='cabinetdoor'||v.metadata.cabinetDrawerBoard==='front')&&v.front-v.back<=b.thickness+eps&&(b.carcass===false||v.front>=front-eps)&&v.right>left+eps&&v.left<right-eps),sides=b.carcass===false?row.records.filter(v=>!v.motion&&(v.metadata.cabinetSide||v.metadata.cabinetDivider)&&v.right-v.left<=b.thickness+eps):[];
   const spaces=cavityBands(row,bay,{ignoreShelves}).map(gap=>{
    const levels=[...new Set([gap.bottom,gap.top,...backs.flatMap(v=>[v.bottom,v.top]),...faces.flatMap(v=>[v.bottom-1,v.top+1]),...sides.flatMap(v=>[v.bottom,v.top])].filter(v=>v>=gap.bottom&&v<=gap.top))].sort((a,b)=>a-b),depths=[];
    for(let i=1;i<levels.length;i++){const low=levels[i-1],high=levels[i];if(high-low<eps)continue;const y=(low+high)/2,active=backs.filter(v=>v.bottom<y&&v.top>y),rear=Math.max(back,...active.map(v=>v.front)),panels=faces.filter(v=>v.bottom-1<y+eps&&v.top+1>y-eps),outer=sides.filter(v=>v.bottom<y&&v.top>y),center=(left+right)/2,leftSide=outer.filter(v=>v.right<=center).sort((a,b)=>b.right-a.right)[0],rightSide=outer.filter(v=>v.left>=center).sort((a,b)=>a.left-b.left)[0],bodyFront=Math.min(front,...[leftSide,rightSide].filter(Boolean).map(v=>v.front)),edge=Math.min(bodyFront,...panels.map(v=>v.back)),prior=depths.at(-1),item={bottom:low,top:high,rear,front:edge,depth:edge-rear,backThickness:rear-back,doorThickness:panels.length?Math.max(...panels.map(v=>v.front-v.back)):0,openBack:!active.length,openFront:b.carcass===false&&!panels.length&&!leftSide&&!rightSide};if(prior&&Math.abs(prior.rear-rear)<eps&&Math.abs(prior.front-edge)<eps)prior.top=high;else depths.push(item);}
    return {bottom:gap.bottom,top:gap.top,height:gap.top-gap.bottom,depths,lowerBoard:horizontalSelection(f,gap.lower?.metadata.cabinetBuilder)?gap.lower.metadata.cabinetBuilder:null,upperBoard:horizontalSelection(f,gap.upper?.metadata.cabinetBuilder)?gap.upper.metadata.cabinetBuilder:null,lowerShelf:gap.lower?.metadata.cabinetBuilder?.kind==='shelf'?gap.lower.metadata.cabinetBuilder.componentId:null,upperShelf:gap.upper?.metadata.cabinetBuilder?.kind==='shelf'?gap.upper.metadata.cabinetBuilder.componentId:null};
   });return {doorWidths:doorWidths(row,bay),boxId:b.id,bay:bay.id,index,column:row.column+index,x:(left+right)/2,left,right,y:row.y,z:row.z,front,back,width:bay.width,bottomOpen:!b.bottom,topOpen:b.top===false&&!b.components.some(p=>p.kind==='slidingTop'&&p.bay===bay.id),sideOpen:b.components.some(p=>p.kind==='openZone'&&p.bay===bay.id&&p.side!=='none'),spaces};
  }));
 }
 function shelfInfo(f,s){
  const purpose=horizontalSelection(f,s),{box:b,component:p}=selection(f,s);if(!purpose)throw Error('请选择层板');const row=measurementRows(f).find(v=>v.box.id===b.id),part=row.records.find(v=>v.metadata.cabinetBuilder?.componentId===p.id&&(!s.board||v.metadata.cabinetSection===s.board));if(!part)throw Error('层板生产实体不存在');
  const eps=.001,obstacles=row.records.filter(v=>v.boardIndex!==part.boardIndex&&!(s.board==='upper'&&v.metadata.cabinetBuilder?.componentId===p.id&&v.metadata.cabinetSection==='light')&&v.right>part.left+eps&&v.left<part.right-eps&&v.front>part.back+eps&&v.back<part.front-eps&&(!v.motion||v.motion.kind==='cabinetdrawer'));
  const floor=row.y+(b.bottom?baseHeight(b)+b.thickness:0),ceiling=row.y+bodyHeight(b)-(b.top!==false||b.components.some(v=>v.kind==='slidingTop'&&v.bay===p.bay)?b.thickness:0),bottom=Math.min(part.bottom,Math.max(floor,...obstacles.filter(v=>v.top<=part.bottom+eps).map(v=>v.top))),top=Math.max(part.top,Math.min(ceiling,...obstacles.filter(v=>v.bottom>=part.top-eps).map(v=>v.bottom))),gap=purpose.role==='adjustable'?rules().editing.minGap:0;
  let min=bottom+gap-row.y,max=top-b.thickness-gap-row.y;
  if(p.kind==='shelf'){min=Math.max(min,baseHeight(b)+b.thickness+.001*innerHeight(b));max=Math.min(max,baseHeight(b)+b.thickness+.999*innerHeight(b));}
  else if(p.kind==='openZone'){if(s.board==='lower')max=Math.min(max,p.to*bodyHeight(b)-rules().openZone.minHeight-b.thickness);else min=Math.max(min,p.from*bodyHeight(b)+rules().openZone.minHeight);}
  const clean=v=>Math.abs(v)<eps?0:v,minFront=p.kind==='shelf'?(covered(b)?b.thickness:0):0,minBack=p.kind==='shelf'||p.kind==='openZone'?b.backThickness:0;
  const shape=horizontalShape(b,p,s.board),maxWidth=panelPart(b,{...shape,edgeGap:0,bay:p.bay,at:0,front:0,back:0}).w;return {shape,maxWidth,boxId:b.id,componentId:p.id,board:s.board,bay:p.bay,...purpose,column:row.column+row.maps.findIndex(v=>v.bay===p.bay),position:part.bottom-row.y,bottom:part.bottom,top:part.top,width:part.right-part.left,depth:part.front-part.back,front:part.front,back:part.back,insets:{front:clean(row.z+b.d/2-part.front),back:clean(part.back-(row.z-b.d/2)),minFront,minBack},x:(part.left+part.right)/2,y:row.y,thickness:part.top-part.bottom,min,max,lower:{height:part.bottom-bottom,bottom,top:part.bottom,min:min+row.y-bottom,max:max+row.y-bottom},upper:{height:top-part.top,bottom:part.top,top,min:top-(max+row.y+b.thickness),max:top-(min+row.y+b.thickness)}};
 }
 // Rigid drawer positioning uses closed production boards, including overlay
 // fronts and the fixed separator between lanes. Limits are real XZ overlaps,
 // so a face covering a carcass edge does not invent an internal obstruction.
 function drawerInfo(f,s){
  const {box:b,component:p}=selection(f,s);if(p?.kind!=='drawerModule')throw Error('请选择独立抽屉');if(p.removed){const installed=copy(f);selection(installed,s).component.removed=false;return drawerInfo(installed,s);}
  const row=measurementRows(f).find(v=>v.box.id===b.id),own=row.records.filter(v=>v.metadata.cabinetBuilder?.componentId===p.id),eps=.001,position=p.bottom*bodyHeight(b);
  if(!own.length)throw Error('抽屉生产实体不存在');
  let min=Math.max(0,-p.frontBottomOffset),max=Math.min(bodyHeight(b)-p.height-p.frontTopOffset,bodyHeight(b)-p.height+p.boxTopInset);
  const obstacles=row.records.filter(v=>v.metadata.cabinetBuilder?.componentId!==p.id&&(!v.motion||v.motion.kind==='cabinetdrawer'));
  for(const part of own)for(const other of obstacles){
   if(other.right<=part.left+eps||other.left>=part.right-eps||other.front<=part.back+eps||other.back>=part.front-eps)continue;
   if(other.top<=part.bottom+eps)min=Math.max(min,position+other.top-part.bottom);
   if(other.bottom>=part.top-eps)max=Math.min(max,position+other.bottom-part.top);
  }
  return {position,min,max,y:row.y,boxId:b.id,componentId:p.id,x:(Math.min(...own.map(v=>v.left))+Math.max(...own.map(v=>v.right)))/2,bottom:Math.min(...own.map(v=>v.bottom)),top:Math.max(...own.map(v=>v.top)),front:Math.max(...own.map(v=>v.front))};
 }
 function moveDrawer(f,s,value,{snap=false,clamp=false}={}){
  if(!Number.isFinite(value))throw Error('抽屉高度无效');const info=drawerInfo(f,s),{box:b}=selection(f,s);if(info.min>info.max+1e-6)throw Error('相邻板件之间没有足够的抽屉编辑空间');
  if(snap){value=Math.round(value/rules().snap)*rules().snap;const targets=linearParts(f).filter(v=>v.p.kind==='drawerModule'&&(v.b.id!==b.id||v.p.id!==s.componentId)).map(v=>v.row.y+v.bottom-info.y).filter(v=>v>=info.min&&v<=info.max&&Math.abs(v-value)<=8).sort((a,b)=>Math.abs(a-value)-Math.abs(b-value));if(targets.length)value=targets[0];}
  if(clamp)value=Math.max(info.min,Math.min(info.max,value));if(value<info.min-1e-6||value>info.max+1e-6)throw Error('抽屉高度超出相邻板件及柜箱的可调范围');
  return update(f,s,{bottom:value/bodyHeight(b)});
 }
 function translationLimits(row,own,position,min,max,{includeDoors=false,zone=false}={}){
  const eps=.001,ids=new Set(own.map(v=>v.metadata?.cabinetBuilder?.componentId));
  const obstacles=row.records.filter(v=>!ids.has(v.metadata.cabinetBuilder?.componentId)&&(!v.motion||includeDoors||v.motion.kind==='cabinetdrawer')&&!(zone&&(v.metadata.cabinetBack||v.metadata.cabinetSide)));
  for(const part of own)for(const other of obstacles){if(other.right<=part.left+eps||other.left>=part.right-eps||other.front<=part.back+eps||other.back>=part.front-eps)continue;if(other.top<=part.bottom+eps)min=Math.max(min,position+other.top-part.bottom);if(other.bottom>=part.top-eps)max=Math.min(max,position+other.bottom-part.top);}
  return {min,max};
 }
 // Transient editing descriptors are shared by the canvas and numeric fields.
 // Anchored components expose their size, not a free-standing placement field.
 function componentEditInfo(f,s){
  const {box:b,component:p}=selection(f,s);if(!p)return null;
  if(horizontalSelection(f,s))return {...shelfInfo(f,s),axis:'y',field:'shelfPosition',label:'层板板底距柜底'};
  if(p.kind==='divider')return {...dividerInfo(f,s),axis:'x',field:'dividerX',label:'隔板距左内侧'};
  if(p.kind==='drawerModule')return {...drawerInfo(f,s),axis:'y',field:'drawerBottom',label:'抽盒底基准距柜底'};
  if(p.kind==='plinth')return {position:p.height,min:P().cabinetDetail.plinthHeight.min,max:Math.min(P().cabinetDetail.plinthHeight.max,bodyHeight(b)-2*b.thickness-rules().editing.minInnerHeight),axis:'y',field:'height',label:'踢脚高'};
  if(p.kind==='topClosure')return {position:p.height,min:P().cabinetTopClosure.height.min,max:Math.min(P().cabinetTopClosure.height.max,b.h-baseHeight(b)-2*b.thickness-rules().editing.minInnerHeight),axis:'y',direction:-1,field:'height',label:'顶封板高'};
  if(p.kind==='trim')return {position:p.size,...rules().trim.size,axis:p.side==='top'?'y':'x',direction:p.side==='left'?-1:1,field:'size',label:'收口宽'};
  if(!['rail','openZone','multiDoor'].includes(p.kind))return null;
  const row=measurementRows(f).find(v=>v.box.id===b.id),own=row.records.filter(v=>v.metadata.cabinetBuilder?.componentId===p.id),base=baseHeight(b)+b.thickness;
  if(p.kind==='rail'){const position=p.at*innerHeight(b),limits=translationLimits(row,own,position,Math.max(.001*innerHeight(b),p.size/2),Math.min(.999*innerHeight(b),innerHeight(b)-p.size/2));return {position,...limits,axis:'y',field:'level',label:'杆心距底板基准'};}
  if(p.kind==='openZone'){const position=p.from*bodyHeight(b),height=(p.to-p.from)*bodyHeight(b),limits=translationLimits(row,own.filter(v=>v.metadata.cabinetSection!=='light'),position,p.lower?b.thickness:0,bodyHeight(b)-(p.upper?b.thickness:0)-height,{zone:true});for(const q of b.components.filter(q=>q.kind==='openZone'&&q.bay===p.bay&&q.id!==p.id)){const v=zoneBounds(b,q);if(v.top<=position+.001)limits.min=Math.max(limits.min,v.top);if(v.bottom>=position+height-.001)limits.max=Math.min(limits.max,v.bottom-height);}return {position,height,...limits,axis:'y',field:'zoneFrom',label:'开放区净底距柜底'};}
  const map=row.maps.find(v=>v.bay===p.bay),range=frontRange(row,map,p),span=range.top-range.bottom;
  if(s.boundary){const i=p.segments.findIndex(v=>v.id===s.segmentId);if(i<0||i===p.segments.length-1)return null;const gap=rules().multiDoor.minHeight+2;return {position:range.bottom+span*p.segments[i].top,min:range.bottom+span*(p.segments[i-1]?.top??0)+gap,max:range.bottom+span*p.segments[i+1].top-gap,axis:'y',field:'segmentBoundary',label:'门缝距柜底'};}
  const position=range.bottom+(p.drop??0);return {position,height:span,...translationLimits(row,own,position,p.drop??0,b.h-span+(p.drop??0),{includeDoors:true}),axis:'y',field:'rangeBottom',label:'门组原下缘距柜底'};
 }
 function adjustComponent(f,s,value,{snap=false,clamp=false}={}){
  const {box:b,component:p}=selection(f,s);if(horizontalSelection(f,s))return moveShelf(f,s,value,{snap,clamp});if(p?.kind==='divider')return moveDivider(f,s,value,{snap,clamp});if(p?.kind==='drawerModule')return moveDrawer(f,s,value,{snap,clamp});
  const info=componentEditInfo(f,s);if(!info||!Number.isFinite(value))throw Error('组件编辑数值无效');if(info.min>info.max+1e-6)throw Error('当前组件没有可调空间');if(snap)value=Math.round(value/rules().snap)*rules().snap;if(clamp)value=Math.max(info.min,Math.min(info.max,value));if(value<info.min-1e-6||value>info.max+1e-6)throw Error('组件位置或尺寸超出可调范围');if(Math.abs(value-info.position)<1e-9)return f;
  if(p.kind==='rail')return clearRail(update(f,s,{at:value/innerHeight(b)}),s);
  if(p.kind==='openZone')return update(f,s,{from:value/bodyHeight(b),to:(value+info.height)/bodyHeight(b)});
  if(p.kind==='multiDoor'){const row=derived(f).find(v=>v.box.id===b.id),range=frontRange(row,row.maps.find(v=>v.bay===p.bay),p);return s.boundary?updateSegment(f,s,s.segmentId,{top:(value-range.bottom)/(range.top-range.bottom)}):update(f,s,{range:{bottom:value/b.h,top:(value+info.height-(p.drop??0))/b.h}});}
  return update(f,s,{[info.field]:value});
 }
 function clearRail(f,s){const row=measurementRows(f).find(v=>v.box.id===s.boxId),part=row.records.find(v=>v.metadata.cabinetBuilder?.componentId===s.componentId),eps=.001;if(row.records.some(v=>v!==part&&(!v.motion||v.motion.kind==='cabinetdrawer')&&v.right>part.left+eps&&v.left<part.right-eps&&v.front>part.back+eps&&v.back<part.front-eps&&v.top>part.bottom+eps&&v.bottom<part.top-eps))throw Error('挂衣杆与实际板件相交');return f;}
 function componentSizeInfo(f,s,key){
  const {box:b,component:p}=selection(f,s);if(!p)return null;
  if(key==='railLength'&&p.kind==='rail'){const width=bays(b).find(v=>v.id===p.bay).width;return {min:Math.max(1,width-2*rules().rail.endGap.max),max:width-2*rules().rail.endGap.min};}
  if(key==='zoneHeight'&&p.kind==='openZone')return {min:rules().openZone.minHeight,max:(p.upper?shelfInfo(f,{...s,board:'upper'}).max:bodyHeight(b))-p.from*bodyHeight(b)};
  if(key==='rangeHeight'&&p.kind==='multiDoor'){const row=derived(f).find(v=>v.box.id===b.id),range=frontRange(row,row.maps.find(v=>v.bay===p.bay),p);let prior=0,min=(p.drop??0)+.001*b.h;for(const segment of p.segments){min=Math.max(min,(rules().multiDoor.minHeight+2)/(segment.top-prior));prior=segment.top;}return {min,max:b.h-range.bottom};}
  return null;
 }
 function editComponentSize(f,s,key,value){
  const {box:b,component:p}=selection(f,s);if(!Number.isFinite(value))throw Error('组件尺寸无效');
  const bounds=componentSizeInfo(f,s,key);if(bounds&&(value<bounds.min-1e-6||value>bounds.max+1e-6))throw Error('组件尺寸超出可调范围');
  if(p?.kind==='rail'){if(key==='railLength'){const width=bays(b).find(v=>v.id===p.bay).width;return clearRail(update(f,s,{endGap:(width-value)/2}),s);}if(['depth','size','endGap'].includes(key))return clearRail(update(f,s,{[key]:value}),s);}
  if(key==='zoneHeight'&&p?.kind==='openZone'){check(value,rules().openZone.minHeight,bodyHeight(b),'开放区净高');return p.upper?moveShelf(f,{...s,board:'upper'},p.from*bodyHeight(b)+value):update(f,s,{to:p.from+value/bodyHeight(b)});}
  if(key==='rangeHeight'&&p?.kind==='multiDoor'){const row=derived(f).find(v=>v.box.id===b.id),range=frontRange(row,row.maps.find(v=>v.bay===p.bay),p);return update(f,s,{range:{bottom:(range.bottom+(p.drop??0))/b.h,top:(range.bottom+value)/b.h}});}
  throw Error('此组件没有该尺寸编辑项');
 }
 function componentGuides(f,s){
  const {box:b,component:p}=selection(f,s);if(!p||horizontalSelection(f,s))return [];
  const row=layout(f).find(v=>v.box.id===b.id),bay=bays(b).find(v=>v.id===p.bay),front=row.z+b.d/2+25,x=row.x+(bay?.center??0),guide=(field,label,value,a,z,extra={})=>({field,label,value,a,b:z,pick:s,...extra});
  if(p.kind==='rail'){const r=railParts(f).find(v=>v.componentId===p.id&&v.boxId===b.id),y=r.bottom+r.h/2,base=row.y+baseHeight(b)+b.thickness;return [guide('level','杆心高度',p.at*innerHeight(b),[x,base,front],[x,y,front]),guide('railLength','杆长',r.w,[x-r.w/2,y,front],[x+r.w/2,y,front]),guide('depth','杆心距背',p.depth,[x,y,row.z-b.d/2],[x,y,r.z],{netDepth:true})];}
  if(p.kind==='openZone'&&!s.board){const low=row.y+p.from*bodyHeight(b),high=row.y+p.to*bodyHeight(b);return [guide('zoneFrom','整区净底',low-row.y,[x,row.y,front],[x,low,front]),guide('zoneHeight','开放区净高',high-low,[row.x+bay.left,low,front],[row.x+bay.left,high,front])];}
  if(p.kind==='multiDoor'){const d=derived(f).find(v=>v.box.id===b.id),range=frontRange(d,d.maps.find(v=>v.bay===p.bay),p),low=range.bottom+row.y,high=range.top+row.y;return [guide('rangeBottom','门组原下缘',range.bottom+(p.drop??0),[x,row.y,front],[x,low+(p.drop??0),front]),guide('rangeHeight','门组覆盖高',high-low,[row.x+bay.left,low,front],[row.x+bay.left,high,front]),...p.segments.slice(0,-1).map(segment=>{const y=low+(high-low)*segment.top;return guide('segmentBoundary','拖动门缝',y-row.y,[row.x+bay.left,y,front],[row.x+bay.right,y,front],{drag:true,pick:{boxId:b.id,componentId:p.id,segmentId:segment.id,boundary:true}});})];}
  if(['plinth','topClosure','trim'].includes(p.kind)){const info=componentEditInfo(f,s),y=p.kind==='topClosure'?row.y+b.h-p.height:p.kind==='trim'&&p.side==='top'?row.y+b.h:row.y,side=p.kind==='trim'&&p.side!=='top',edge=row.x+(p.side==='left'?-1:1)*b.w/2;return [guide(info.field,info.label,info.position,side?[edge,row.y+b.h/2,front]:[x,y,front],side?[edge+(p.side==='left'?-p.size:p.size),row.y+b.h/2,front]:[x,y+info.position,front])];}
  return [];
 }
 function moveShelf(f,s,value,{snap=false,clamp=false}={}){
  if(!Number.isFinite(value))throw Error('层板高度无效');const info=shelfInfo(f,s),{box:b,component:p}=selection(f,s);if(info.min>info.max)throw Error('相邻板件之间没有足够的层板编辑空间');
  if(snap){if(p.kind==='shelf'){const row=derived(f).find(v=>v.box.id===b.id),i=row.maps.findIndex(v=>v.bay===p.bay),j=row.maps[i].shelves.findIndex(v=>v.id===p.id),base=baseHeight(b)+b.thickness;value=C().snapShelf(row.furniture,i,j,value-base)+base;}else value=Math.round(value/rules().snap)*rules().snap;const targets=measurementRows(f).flatMap(v=>v.records.filter(v=>horizontalSelection(f,v.metadata.cabinetBuilder)&&!(v.metadata.cabinetBuilder.componentId===p.id&&v.metadata.cabinetBuilder.board===s.board)).map(v=>v.bottom-info.y)).filter(v=>v>=info.min&&v<=info.max&&Math.abs(v-value)<=8).sort((a,b)=>Math.abs(a-value)-Math.abs(b-value));if(targets.length)value=targets[0];}
  if(clamp)value=Math.max(info.min,Math.min(info.max,value));if(value<info.min-1e-6||value>info.max+1e-6)throw Error('层板高度超出相邻板件及结构用途的可调范围');
  return update(f,s,p.kind==='shelf'?{at:(value-baseHeight(b)-b.thickness)/innerHeight(b)}:p.kind==='panel'?{at:value/bodyHeight(b)}:{[s.board==='lower'?'from':'to']:(value+(s.board==='lower'?b.thickness:0))/bodyHeight(b)});
 }
 function editShelfClearance(f,s,side,value){const info=shelfInfo(f,s),gap=info[side];if(!['lower','upper'].includes(side)||!Number.isFinite(value)||value<gap.min-1e-6||value>gap.max+1e-6)throw Error('层板净高超出可调范围');return moveShelf(f,s,side==='lower'?gap.bottom-info.y+value:gap.top-info.y-info.thickness-value);}
 function editBoardShape(f,s,changes){
  const {box:b,component:p}=selection(f,s),info=shelfInfo(f,s);keys(changes,['front','back','depth','width',...rules().horizontal.shapeKeys]);let front=changes.front??info.insets.front,back=changes.back??info.insets.back;const shape={...info.shape,...Object.fromEntries(rules().horizontal.shapeKeys.filter(k=>changes[k]!==undefined).map(k=>[k,changes[k]]))};if(changes.depth!==undefined){check(changes.depth,1,b.d,'层板深');front=b.d-back-changes.depth;}
  if(changes.width!==undefined){const max=panelPart(b,{...shape,edgeGap:0,bay:p.bay,at:0,front:0,back:0}).w;shape.edgeGap=(max-changes.width)/2;}
  check(shape.edgeGap,0,rules().horizontal.maxEdgeGap,'层板侧留缝');check(front,info.insets.minFront,b.d-back-1,'层板前退');check(back,info.insets.minBack,b.d-front-1,'层板后退');const extra=Object.fromEntries(rules().horizontal.shapeKeys.filter(k=>shape[k]!==info.shape[k]).map(k=>[k,shape[k]]));
  return update(f,s,p.kind==='shelf'?{front:front-info.insets.minFront,back:back-b.backThickness,...extra}:p.kind==='panel'?{front,back,...extra}:{[s.board+'Front']:front,[s.board+'Back']:back,...(Object.keys(extra).length?{[s.board+'Shape']:{...(p[s.board+'Shape']??{}),...extra}}:{})});
 }
 function boardParams(f,s){const {box:b,component:p}=selection(f,s);if(!horizontalSelection(f,s))throw Error('请选择层板');if(p.kind!=='openZone')return copy(p);const v=zoneParts(f).find(v=>v.componentId===p.id&&v.role===s.board);return {...defaultPart('panel',b,p.bay),...(p[s.board+'Removable']!==undefined?{removable:p[s.board+'Removable'],...(p[s.board+'IgnoreCollision']!==undefined?{ignoreCollision:p[s.board+'IgnoreCollision']}:{})}:{}),at:(v.bottom-layout(f).find(v=>v.box.id===b.id).y)/bodyHeight(b),front:p[s.board+'Front'],back:p[s.board+'Back']??b.backThickness,...horizontalShape(b,p,s.board)};}
 function dividerInfo(f,s){const {box:b,component:p}=selection(f,s);if(p?.kind!=='divider')throw Error('请选择竖隔板');const bs=bays(b),i=bs.findIndex(v=>v.divider===p.id),left=bs[i],right=bs[i+1],position=p.at*(b.w-2*b.thickness);return {position,left:left.width,right:right.width,min:position-left.width+rules().editing.minBay,max:position+right.width-rules().editing.minBay};}
 function moveDivider(f,s,value,{snap=false,clamp=false}={}){if(!Number.isFinite(value))throw Error('隔板位置无效');const info=dividerInfo(f,s),{box:b}=selection(f,s);if(snap)value=Math.round(value/rules().snap)*rules().snap;if(clamp)value=Math.max(info.min,Math.min(info.max,value));if(value<info.min||value>info.max)throw Error('隔板两侧须保留至少100mm净宽');return update(f,s,{at:value/(b.w-2*b.thickness)});}
 function resizeBay(f,s,bay,width){check(width,rules().editing.minBay,3000,'隔间净宽');const {box:b}=selection(f,s),bs=bays(b),i=bs.findIndex(v=>v.id===bay);if(i<0)throw Error('隔间不存在');if(bs.length===1)return update(f,{boxId:b.id},{w:width+2*b.thickness});const id=i<bs.length-1?bs[i].divider:bs[i-1].divider,part={boxId:b.id,componentId:id},info=dividerInfo(f,part);return moveDivider(f,part,info.position+(width-bs[i].width)*(i<bs.length-1?1:-1));}
 // Horizontal widths refer to clear bays; box widths refer to carcass exteriors.
 function equalBays(f,s){const {box:b}=selection(f,s);if(!b)throw Error('请先选择柜箱');const dividers=b.components.filter(p=>p.kind==='divider').sort((a,b)=>a.at-b.at);if(!dividers.length)throw Error('当前柜箱没有可均分的左右分格');const inner=b.w-2*b.thickness,width=(inner-dividers.length*b.thickness)/(dividers.length+1);if(width<rules().editing.minBay-1e-6)throw Error('均分后隔间净宽不足100mm');return edit(f,c=>{const target=c.boxes.find(v=>v.id===b.id);dividers.forEach((p,i)=>{target.components.find(v=>v.id===p.id).at=((i+1)*width+(i+.5)*b.thickness)/inner;});});}
 function equalBoxTargets(f,s,scope='row',boxIds=[]){
  if(scope==='selected'){if(!Array.isArray(boxIds)||boxIds.some(id=>!f.cabinet.boxes.some(b=>b.id===id)))throw Error('指定柜箱已变化，请重新勾选');return f.cabinet.boxes.filter(b=>boxIds.includes(b.id)).map(b=>b.id);}
  if(!['row','all'].includes(scope))throw Error('柜箱均分范围无效');if(scope==='all')return f.cabinet.boxes.map(b=>b.id);
  const {box:b}=selection(f,s);if(!b)return [];const ids=new Set([b.id]);let changed=true;while(changed){changed=false;for(const box of f.cabinet.boxes){if(!box.attach||!['left','right'].includes(box.attach.side))continue;if(ids.has(box.id)||ids.has(box.attach.boxId)){for(const id of [box.id,box.attach.boxId])if(!ids.has(id)){ids.add(id);changed=true;}}}}return [...ids];
 }
 function equalBoxWidths(f,s,{scope='row',boxIds=[]}={}){const ids=equalBoxTargets(f,s,scope,boxIds);if(ids.length<2)throw Error(scope==='selected'?'请至少勾选两个柜箱':scope==='row'?'当前横排不足两个横向连接的柜箱':'整组不足两个柜箱');const width=f.cabinet.boxes.filter(b=>ids.includes(b.id)).reduce((n,b)=>n+b.w,0)/ids.length;if(f.cabinet.boxes.filter(b=>ids.includes(b.id)).every(b=>Math.abs(b.w-width)<1e-7))return validate(f);return edit(f,c=>{for(const b of c.boxes)if(ids.includes(b.id))b.w=width;});}
 const horizontalKey=s=>s?.componentId+':'+(s?.board??'');
 function equalLayerPicks(f,s,mode='adjustable'){if(!['adjustable','fixed','all'].includes(mode))throw Error('层板均分类型无效');const {box:b,component:p}=selection(f,s);if(!b)return [];const bay=p?.bay??s?.bay??'left';return horizontalPicks(f).filter(pick=>{const v=selection(f,pick).component;return pick.boxId===b.id&&v.bay===bay&&(mode==='all'||(horizontalSelection(f,pick).role==='adjustable')===(mode==='adjustable'));});}
 // Only redistribute a continuous run of adjustable shelves. Fixed boards,
 // drawers and other measured boundaries stay outside the run.
 function shelfRun(f,pick){
  const {box,component}=selection(f,pick);
  if(component?.kind!=='shelf')return [];
  const spaces=measurements(f).find(r=>r.boxId===box.id&&r.bay===component.bay)?.spaces??[];
  let first=spaces.findIndex(v=>v.upperShelf===component.id);
  if(first<0)return [];
  let last=first;
  const joined=i=>spaces[i]?.upperShelf&&spaces[i].upperShelf===spaces[i+1]?.lowerShelf;
  while(joined(first-1))first--;
  while(joined(last))last++;
  return spaces.slice(first,last+1);
 }
 function distributeShelves(f,pick,height,locks){
  const {box}=selection(f,pick);
  const next=height===box.h?copy(f):update(f,{boxId:box.id},{h:height});
  const run=shelfRun(next,pick),before=shelfRun(f,pick);
  if(f.locked||run.length<2||run.length!==locks.length||run.length!==before.length||
     run.some((g,i)=>g.upperShelf!==before[i].upperShelf||g.lowerShelf!==before[i].lowerShelf))
   throw Error('可调层板范围已改变，请重新选择');
  const free=locks.filter(v=>v===null).length;
  if(!free)throw Error('至少留一格自动分配');
  const gap=locks.reduce((n,v,i)=>n+run[i].height-(v??0),0)/free;
  const heights=locks.map(v=>v??gap);
  if(heights.some(v=>!Number.isFinite(v)||v<rules().editing.minGap-1e-6))throw Error('剩余净高不足，请降低固定值或增加柜高');
  const b=selection(next,pick).box,y=layout(next).find(r=>r.box.id===b.id).y;
  let bottom=run[0].bottom;
  for(const [i,g] of run.slice(0,-1).entries()){
   const shelf=b.components.find(p=>p.id===g.upperShelf);
   bottom+=heights[i];
   shelf.at=(bottom-y-baseHeight(b)-b.thickness)/innerHeight(b);
   bottom+=b.thickness;
  }
  delete next.cabinet.reusable;
  const result=validate(fit(next)),actual=shelfRun(result,pick);
  if(actual.length!==run.length||actual.some((g,i)=>g.upperShelf!==run[i].upperShelf||Math.abs(g.height-heights[i])>.001))
   throw Error('实际净高受其他构件影响，无法按指定尺寸分配');
  return result;
 }
 function equalLayers(f,s,mode='adjustable'){
  const {box:b,component:p}=selection(f,s);if(!b)throw Error('请先选择柜箱或隔间');const bayId=p?.bay??s?.bay??'left',picks=equalLayerPicks(f,s,mode);if(!picks.length)throw Error(mode==='fixed'?'当前隔间没有固定层板或开放区边界板':mode==='all'?'当前隔间没有层板':'当前隔间没有活动层板');
  const row=measurementRows(f).find(v=>v.box.id===b.id),bay=bays(b).find(v=>v.id===bayId),keys=new Set(picks.map(horizontalKey)),members=picks.map(pick=>({pick,part:row.records.find(v=>horizontalKey(v.metadata.cabinetBuilder)===horizontalKey(pick))}));if(members.some(v=>!v.part))throw Error('层板生产实体不存在');
  const filtered={...row,records:row.records.filter(v=>!keys.has(horizontalKey(v.metadata.cabinetBuilder)))},bands=cavityBands(filtered,bay),rails=filtered.records.filter(v=>v.metadata.cabinetHangingRod&&members.some(({part})=>v.right>part.left+.001&&v.left<part.right-.001&&v.front>part.back+.001&&v.back<part.front-.001));
  // Rods are editing obstacles, not invented storage platforms. Split only this
  // operation's usable bands; ordinary interior measurements keep their meaning.
  let spaces=bands;for(const rail of rails)spaces=spaces.flatMap(v=>rail.top<=v.bottom+.001||rail.bottom>=v.top-.001?[v]:[{...v,top:Math.max(v.bottom,rail.bottom)},{...v,bottom:Math.min(v.top,rail.top)}].filter(v=>v.top-v.bottom>.001));
  const next=copy(f);let assigned=0;for(const band of spaces){const group=members.filter(({part})=>part.bottom>=band.bottom-.001&&part.top<=band.top+.001).sort((a,b)=>a.part.bottom-b.part.bottom),gap=(band.top-band.bottom-group.length*b.thickness)/(group.length+1);if(group.length&&gap<rules().editing.minGap-1e-6)throw Error('当前结构区净高不足，无法均分层板');assigned+=group.length;group.forEach(({pick},i)=>{const target=selection(next,pick).component,bottom=band.bottom-row.y+gap*(i+1)+b.thickness*i;if(target.kind==='shelf')target.at=(bottom-baseHeight(b)-b.thickness)/innerHeight(b);else if(target.kind==='panel')target.at=bottom/bodyHeight(b);else target[pick.board==='lower'?'from':'to']=(bottom+(pick.board==='lower'?b.thickness:0))/bodyHeight(b);});}
  if(assigned!==members.length)throw Error('待均分层板与其他结构重叠，请先调整位置');return validate(fit(next));
 }
 function equalShelves(f,s){return equalLayers(f,s,'adjustable');}
 function equalizeInfo(f,s,{scope='row',boxIds=[]}={}){const {box:b,component:p}=selection(f,s);if(!b)return null;const bay=p?.bay??s?.bay??'left',boxes=equalBoxTargets(f,s,scope,boxIds),width=boxes.length?f.cabinet.boxes.filter(v=>boxes.includes(v.id)).reduce((n,v)=>n+v.w,0)/boxes.length:0,preview=copy(f);for(const v of preview.cabinet.boxes)if(boxes.includes(v.id))v.w=width;return {boxId:b.id,bay,index:bays(b).findIndex(v=>v.id===bay),bays:bays(b).length,boxes,width,previewWidth:dimensions(preview).w,adjustable:equalLayerPicks(f,s,'adjustable').length,fixed:equalLayerPicks(f,s,'fixed').length};}

 function setOpening(f,open){if(typeof open!=='boolean')throw Error('开合状态无效');return edit(f,c=>{for(const b of c.boxes)for(const p of b.components){if(p.kind==='foldDoor'){p.open=open;p.progress=open?1:0;}if(p.kind==='door'){p.open=open;p.angle=open?p.maxAngle:0;}if(p.kind==='splitDoor')for(const key of ['lower','upper'])p[key]={open,angle:open?p.maxAngle:0};if(p.kind==='multiDoor')for(const segment of p.segments)for(const leaf of segment.leaves){leaf.open=open;leaf.angle=open?leaf.maxAngle??segment.maxAngle:0;}if(['drawers','drawerModule','slidingTop'].includes(p.kind)){p.open=open;p.extension=open?1:0;if(p.innerTray){p.innerTray.open=open;p.innerTray.extension=open?1:0;}if(p.states)p.states=p.states.map(()=>({open,extension:open?1:0}));}}});}
 function hasZones(f){return is(f)&&f.cabinet.boxes.some(b=>b.top!==undefined||b.components.some(p=>['openZone','panel','drawerModule','slidingTop'].includes(p.kind)||p.range||p.drop!==undefined));}
 // L-corner double-axis linkage. Angles describe a configurable layout path,
 // not a manufacturer hinge constraint; both leaf prisms share this source.
 function foldPose(b,p,phase=p.open?p.progress:0){
  const u=Math.max(0,Math.min(1,phase)),first=p.sequence==='fold-first',a=p.maxAngle*Math.PI/180*(first?Math.max(0,(u-p.foldShare)/(1-p.foldShare)):u),q=p.foldAngle*Math.PI/180*(first?Math.min(1,u/p.foldShare):u),sign=p.side==='left'?-1:1,t=b.thickness;
  const rotate=([x,z],v)=>[x*Math.cos(v)-z*Math.sin(v),x*Math.sin(v)+z*Math.cos(v)],place=([x,z])=>[p.x+sign*x,p.z+z],rect=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]];
  const primary=rect(0,-t,p.primaryWidth,t).map(v=>place(rotate(v,a))),secondary=rect(p.jointGap,p.edgeGap,t,p.secondaryWidth).map(v=>{const w=rotate(v,q);return place(rotate([w[0]+p.primaryWidth,w[1]],a));});
  return {primary,secondary,primaryAngle:a*180/Math.PI,foldAngle:q*180/Math.PI};
 }
 function foldParts(f,phase){if(!f.cabinet.boxes.some(b=>b.components.some(p=>p.kind==='foldDoor')))return [];return derived(f).flatMap(row=>row.box.components.filter(p=>p.kind==='foldDoor').flatMap(p=>{
  const pose=foldPose(row.box,p,phase),column=row.column+bays(row.box).findIndex(v=>v.id===p.bay);
  return ['primary','secondary'].map((role,leaf)=>({boxId:row.box.id,componentId:p.id,column,role,leaf,poly:pose[role].map(([x,z])=>[x+row.x,z+row.z]),bottom:row.y+p.bottom,top:row.y+p.bottom+p.height,color:p.color??f.color??C().palette.front}));
 }));}
 const foldZoneCache=new Map();
 function foldZones(f){if(!f.cabinet.boxes.some(b=>b.components.some(p=>p.kind==='foldDoor')))return [];const spatialKey=spatial(f);for(const b of spatialKey.boxes)for(const p of b.components)if(p.kind==='foldDoor'){delete p.open;delete p.progress;}const key=JSON.stringify(spatialKey);if(foldZoneCache.has(key))return foldZoneCache.get(key);const hull=points=>{const s=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),half=v=>{const o=[];for(const p of v){while(o.length>1&&cross(o.at(-2),o.at(-1),p)<=0)o.pop();o.push(p);}return o;};return half(s).slice(0,-1).concat(half(s.slice().reverse()).slice(0,-1));};
  const result=derived(f).flatMap(row=>row.box.components.filter(p=>p.kind==='foldDoor').flatMap(p=>{
   const split=p.sequence==='fold-first'?[0,p.foldShare,1]:[0,1],slices=[[],[]],ranges=[[row.y+p.bottom,row.y+p.bottom+p.height]],column=row.column+bays(row.box).findIndex(v=>v.id===p.bay);
   for(let stage=1;stage<split.length;stage++){
    const lo=split[stage-1],hi=split[stage],start=foldPose(row.box,p,lo),end=foldPose(row.box,p,hi),degrees=Math.abs(end.primaryAngle-start.primaryAngle)+Math.abs(end.foldAngle-start.foldAngle),radius=p.primaryWidth+p.secondaryWidth+2*row.box.thickness+p.jointGap+p.edgeGap,steps=Math.max(1,Math.ceil(degrees/rules().foldDoor.stepDegrees),Math.ceil(degrees*Math.PI/180*Math.sqrt(radius/(8*rules().foldDoor.sweepError))));
    // Bound both rotating radius vectors; keep error below the local contact tolerance.
    const pad=radius*Math.pow(degrees*Math.PI/180/steps,2)/8+1e-7;
    for(let i=0;i<steps;i++){const a=lo+(hi-lo)*i/steps,b=lo+(hi-lo)*(i+1)/steps,A=foldPose(row.box,p,a),D=foldPose(row.box,p,b);
     for(const [leaf,role]of ['primary','secondary'].entries()){const points=[...A[role],...D[role]].flatMap(([x,z])=>[[-pad,-pad],[pad,-pad],[pad,pad],[-pad,pad]].map(([dx,dz])=>[row.x+x+dx,row.z+z+dz]));slices[leaf].push({poly:hull(points),ranges,phaseLo:a,phaseHi:b});}
    }
   }
   return slices.map((parts,leaf)=>({kind:'cabinetdoor',foldDoor:true,column,section:'foldDoor',boxId:row.box.id,componentId:p.id,leaf,poly:hull(parts.flatMap(v=>v.poly)),ranges,slices:parts}));
  }));foldZoneCache.set(key,result);if(foldZoneCache.size>8)foldZoneCache.delete(foldZoneCache.keys().next().value);return result;
 }
 const api={shelfRun,distributeShelves,planExtensions,carcassFronts,linearTravel,foldPose,foldParts,foldZones,boxLimits,drawerAppearance,drawerColor,drawerFaceStyle,isPlinth,plinthColor,serviceChanges,ventHoles,boardPieces,detailParts,serviceConfig,transfer,drawerStates,updateDrawer,shelfCollisionIgnored,setShelfCollisionIgnored,shelfRemovable,markShelfRemovable,componentSizeInfo,componentEditInfo,adjustComponent,editComponentSize,componentGuides,drawerInfo,moveDrawer,horizontalShape,shelfShape,horizontalSelection,horizontalPicks,boardParams,editBoardShape,measurements,shelfInfo,moveShelf,editShelfClearance,dividerInfo,moveDivider,resizeBay,equalBays,equalBoxWidths,equalBoxTargets,equalLayerPicks,equalLayers,equalizeInfo,equalShelves,setOpening,hasZones,zoneBounds,zoneParts,shellOptions,linearParts,linearZones,defaultPart,is,palette,doorComponent,starters:starters.map(({id,name,description})=>({id,name,description})),starter,empty,create,box,bays,layout,dimensions,trimParts,railParts,fronts,derived,validate,fit,resize,baseHeight,bodyHeight,innerHeight,frontDepth,addBox,add,update,connect,remove,drop,selection,move,insert,motion,motionState,updateSegment,updateLeaf,splitSegment,removeSegment,setDoorOpening,convertDoor,frontRange,spatial,specification,preset,upgrade};root.FurnishCabinetBuilder=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
