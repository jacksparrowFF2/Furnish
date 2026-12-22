/* Wall-local coordinates in mm. u increases to screen right, z upwards. */
(function(root){
'use strict';
const geometry=()=>root.FurnishGeometry||require('./layout-geometry.js');
const design=()=>root.FurnishDesign||require('./design-core.js');
const right=face=>face.axis===0?face.side:-face.side;
const depth=(face,p)=>(p[face.normal]-face.position)*face.side;
function nearest(faces,p){
 return faces.filter(f=>depth(f,p)>=-5).sort((a,b)=>score(a)-score(b))[0];
 function score(f){return Math.hypot(depth(f,p),Math.max(0,f.lo-p[f.axis],p[f.axis]-f.hi));}
}
function gaps(face,plan,items,ids,limit){
 const G=geometry(),D=design(),s=right(face);
 const lo=Math.min(s*face.lo,s*face.hi),hi=Math.max(s*face.lo,s*face.hi);
 const sources=[],targets=[],out={};
 for(const f of items){
  const selected=ids.includes(f.id);
  for(const {p,vertical:v} of G.bodyParts(f,plan,items)){
   const d=p.map(q=>depth(face,q)),u=p.map(q=>q[face.axis]*s);
   if(!v||Math.min(...d)>limit||Math.max(...d)<-1||Math.max(...u)<lo||Math.min(...u)>hi){
    if(selected&&!v)return {};
    continue;
   }
   const box={l:Math.min(...u),r:Math.max(...u),b:v.bottom,t:v.top,id:f.id,name:f.name};
   if(selected)sources.push(box);else targets.push(box);
  }
 }
 if(!ids.every(id=>sources.some(a=>a.id===id)))return {};
 // A perpendicular finish can shorten a structural wall at either end.
 for(const q of plan.wallFinish?.solids||[]){
  if(q.normal!==face.axis)continue;
  const [x,y,X,Y]=q.rect;
  const d=[depth(face,[x,y]),depth(face,[X,Y])];
  if(Math.max(...d)<0||Math.min(...d)>limit)continue;
  const u=s*q.rect[face.axis],v=s*q.rect[face.axis+2];
  targets.push({l:Math.min(u,v),r:Math.max(u,v),b:q.bottom,t:q.top,id:q.partId,name:'相邻墙完成面'});
 }
 const heights=new Map();
 for(const a of sources){
  if(!heights.has(a.id))heights.set(a.id,D.furnitureHeightMeasurements(items.find(f=>f.id===a.id),plan,items));
  const h=heights.get(a.id);
  consider('l',a.l,lo,(a.t+a.b)/2,'wall-left','墙面左端');
  consider('r',a.r,hi,(a.t+a.b)/2,'wall-right','墙面右端');
  if(h.bottom!=null)consider('b',a.b,h.vertical.bottom-h.bottom,(a.l+a.r)/2,'floor','完成地面');
  if(h.roofGap!=null)consider('t',a.t,h.vertical.top+h.roofGap,(a.l+a.r)/2,'roof','原顶');
  for(const b of targets){
   const left=Math.max(a.l,b.l),bottom=Math.max(a.b,b.b),top=Math.min(a.t,b.t),end=Math.min(a.r,b.r);
   if(top>bottom+.001){
    consider('l',a.l,b.r,(bottom+top)/2,b.id,b.name);
    consider('r',a.r,b.l,(bottom+top)/2,b.id,b.name);
   }
   if(end>left+.001){
    consider('b',a.b,b.t,(left+end)/2,b.id,b.name);
    consider('t',a.t,b.b,(left+end)/2,b.id,b.name);
   }
  }
 }
 return out;
 function consider(dir,start,end,cross,id,name){
  const distance=(end-start)*(dir==='t'||dir==='r'?1:-1);
  if(distance<-.001||out[dir]?.distance<=distance)return;
  const point=n=>dir==='l'||dir==='r'?[n,cross]:[cross,n];
  out[dir]={distance:Math.max(0,distance),a:point(start),b:point(end),id,name};
 }
}
function place(face,plan,work,ids,limit,dir,value){
 const items=work.furniture,D=design(),P=root.FurnishProducts||require('./product-rules.js'),G=geometry();
 const members=items.filter(f=>ids.includes(f.id));
 if(!Number.isFinite(value)||value<0||value>20000)throw Error('请输入 0–20000 mm 的净距');
 if(!members.length||members.some(f=>f.locked||f.pose3D)||D.expandGroups(items,ids).some(id=>!ids.includes(id)))throw Error('请选中完整且未锁定的组，并使用常规姿态');
 const current=gaps(face,plan,items,ids,limit)[dir];
 if(!current)throw Error('请重新选择参照');
 const delta=(current.distance-value)*(dir==='t'||dir==='r'?1:-1);
 if(Math.abs(delta)<1e-7)return [];
 let moved;
 if(dir==='l'||dir==='r'){
  // Translate against a fixed plan datum. Keep the standard swept path,
  // room and linked-device checks even when the reference is at another depth.
  const axis=face.axis,step=right(face)*delta,key=axis?(step>0?'b':'t'):(step>0?'r':'l');
  const boundary=G.bbox(members.flatMap(f=>G.footprints(f).flat())).map((n,i)=>n+(i<2?-1:1)*(Math.abs(step)+1));
  const options={boundary,fromCenter:false},ref=(root.FurnishSnapping||require('./snapping.js')).directional(members,options)[key];
  if(!ref)throw Error('无法确定物体外沿');
  moved=D.placeSelectionAtDirectionalGap(plan,work,ids,key,ref.distance-Math.abs(step),options);
 }else{
  for(const f of items){
   const host=f.counterLink?.hostId||D.laundryStack(f,items)?.lowerId;
   if(host&&(ids.includes(host)||ids.includes(f.id)))throw Error('请在关联设备设置中调整高度');
  }
  moved=members.map(f=>P.editBottomHeight(f,P.bottomHeight(f)+delta));
 }
 const proposed=items.map(f=>moved.find(m=>m.id===f.id)||f);
 for(const f of moved){
  const h=D.furnitureHeightMeasurements(f,plan,proposed);
  if(h.bottom==null||h.roofGap==null||h.bottom<-.001||h.roofGap<-.001)throw Error('移动超出地面或原顶，或标高未知');
  if(dir==='l'||dir==='r')continue;
  const swept=G.bodyParts(f,plan,proposed).map(part=>{
   if(!part.vertical)throw Error('实体高度未知');
   return {p:part.p,vertical:{bottom:part.vertical.bottom-Math.max(delta,0),top:part.vertical.top-Math.min(delta,0)}};
  });
  if(plan.ceilings&&(root.FurnishCeiling||require('./ceiling-core.js')).checks(plan,swept.map(q=>({...q,f}))).some(q=>q.id===f.id))throw Error('移动路径与吊顶冲突');
  for(const beam of plan.beams||[]){
   const v=(root.FurnishDraft||require('./floorplan-core.js')).beamVertical(beam,(root.FurnishProject||require('./project-core.js')).ceilingHeight(plan));
   if(swept.some(q=>G.polygonOverlap(q.p,beam.poly,.001)&&(!v||v.assumed||q.vertical.top>v.bottom&&q.vertical.bottom<v.top)))throw Error('移动路径与梁冲突或梁标高未知');
  }
  for(const other of items)if(!ids.includes(other.id)&&G.solidForCollision(other)){
   for(const q of G.bodyParts(other,plan,items))if(swept.some(p=>G.polygonOverlap(p.p,q.p,.001)&&(!q.vertical||Math.min(p.vertical.top,q.vertical.top)>Math.max(p.vertical.bottom,q.vertical.bottom)+.001)))throw Error('移动路径被家具阻挡或高度未知');
  }
 }
 const after=gaps(face,plan,proposed,ids,limit)[dir];
 if(!after||after.id!==current.id||Math.abs(after.distance-value)>.01)throw Error('移动后最近参照改变，无法达到目标净距');
 return moved;
}
const api={right,nearest,gaps,place};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.FurnishWallElevation=api;
})(globalThis);
