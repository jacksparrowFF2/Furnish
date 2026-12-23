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
const wallCore=()=>root.FurnishWallFinish||require('./wall-finish-core.js');
const panels=members=>members.length>0&&members.every((root.FurnishElectrical||require('./electrical-core.js')).panel);
// A return and the end of a partition can overlap on one physical face.
// Keep all sources so door/window cuts are evaluated on the union.
function continuousFaces(faces){
 const result=[];
 for(const f of [...faces].sort((a,b)=>a.lo-b.lo)){
  const prev=result.find(q=>q.roomId===f.roomId&&q.axis===f.axis&&q.side===f.side&&Math.abs(q.position-f.position)<1e-6&&f.lo<=q.hi+1e-6);
  if(prev){prev.hi=Math.max(prev.hi,f.hi);prev.parts.push(f);}
  else result.push({...f,parts:[f]});
 }
 return result;
}
// Match the back of the plate along its normal. Allow shallow backing
// layers in older designs, but never reach across a room to a distant wall.
function panelFace(plan,members,faces){
 if(!panels(members))return null;
 const candidates=faces||wallCore().faces(plan);
 let best=null,score=Infinity;
 for(const face of candidates.length===1?candidates:continuousFaces(candidates)){
  let distance=0;
  const matches=members.every(f=>{
   const a=(f.rot||0)*Math.PI/180,p=[f.cx,f.cy],u=p[face.axis];
   if(f.pose3D||[-Math.sin(a),Math.cos(a)][face.normal]*face.side<.99999||
     u-f.w/2<face.lo-1e-6||u+f.w/2>face.hi+1e-6)return false;
   const back=depth(face,p)-f.d/2;
   if(back< -2)return false;
   const v=design().furnitureVerticalBounds(f,plan,members);
   const finish=v&&(plan.wallFinish?.solids||[]).find(q=>q.roomId===face.roomId&&q.normal===face.normal&&q.side===face.side&&
    (face.parts||[face]).some(part=>part.wallId===q.wallId)&&q.rect[face.axis]<=u&&q.rect[face.axis+2]>=u&&q.bottom<=v.bottom&&q.top>=v.top);
   const offset=finish?(finish.rect[face.normal+(face.side===1?2:0)]-face.position)*face.side:0;
   distance=Math.max(distance,Math.abs(back-offset));
   return back<=50||Math.abs(back-offset)<=2;
  });
  if(matches&&distance<score){best=face;score=distance;}
 }
 return best;
}
// Complement the production wall sections in horizontal bands. A window is
// a boundary at plate height only between its sill and head.
function wallVoids(face,plan){
 const height=plan.rooms.find(r=>r.id===face.roomId)?.ceilingHeight??plan.ceilingHeight??2800;
 const sections=(face.parts||[face]).flatMap(part=>wallCore().faceSections(plan,part,height)
  .filter(q=>Math.abs(q.segment[face.normal+(face.side===1?2:0)]-face.position)<1e-6));
 const levels=[...new Set([0,height,...sections.flatMap(q=>[q.bottom,q.top])])].sort((a,b)=>a-b);
 const result=[],axis=face.axis,s=right(face);
 for(let i=1;i<levels.length;i++){
  const b=levels[i-1],t=levels[i];
  const spans=sections.filter(q=>q.top>b&&q.bottom<t).map(q=>q.segment).sort((a,b)=>a[axis]-b[axis]);
  let start=face.lo;
  function add(end){
   if(end-start<=1e-6)return;
   const l=Math.min(s*start,s*end),r=Math.max(s*start,s*end);
   result.push({l,r,b,t,id:'wall-void:'+l+':'+r,name:'墙面边界／洞口'});
  }
  for(const span of spans){
   add(Math.min(face.hi,span[axis]));
   start=Math.max(start,span[axis+2]);
   if(start>=face.hi)break;
  }
  add(face.hi);
 }
 return result;
}
function gaps(face,plan,items,ids,limit){
 const G=geometry(),D=design(),s=right(face);
 const lo=Math.min(s*face.lo,s*face.hi),hi=Math.max(s*face.lo,s*face.hi);
 const members=items.filter(f=>ids.includes(f.id)),wallOnly=panels(members);
 if(wallOnly&&!panelFace(plan,members,[face]))return {};
 const sources=[],targets=wallOnly?wallVoids(face,plan):[],out={};
 for(const f of items){
  const selected=ids.includes(f.id);
  if(wallOnly){
   if(!selected)continue;
   const v=D.furnitureVerticalBounds(f,plan,items),u=s*[f.cx,f.cy][face.axis];
   if(!v)return {};
   const box={l:u-f.w/2,r:u+f.w/2,b:v.bottom,t:v.top,id:f.id};
   if(targets.some(q=>Math.min(q.r,box.r)-Math.max(q.l,box.l)>1e-6&&Math.min(q.t,box.t)-Math.max(q.b,box.b)>1e-6))return {};
   sources.push(box);continue;
  }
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
  if(q.normal!==face.axis||wallOnly&&q.roomId!==face.roomId)continue;
  const [x,y,X,Y]=q.rect;
  const d=[depth(face,[x,y]),depth(face,[X,Y])];
  if(Math.max(...d)<0||Math.min(...d)>(wallOnly?Math.max(...members.map(f=>depth(face,[f.cx,f.cy]))):limit))continue;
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
 const rows=gaps(face,plan,items,ids,limit),current=rows[dir];
 if(!current)throw Error('请重新选择参照');
 const delta=(current.distance-value)*(dir==='t'||dir==='r'?1:-1);
 if(Math.abs(delta)<1e-7)return [];
 if(panels(members)){
  const opposite=rows[({l:'r',r:'l',t:'b',b:'t'})[dir]];
  if(opposite&&value-current.distance>opposite.distance+1e-6)throw Error('移动将越过安装墙面边界或洞口');
 }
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
const api={right,nearest,panels,panelFace,gaps,place};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.FurnishWallElevation=api;
})(globalThis);
