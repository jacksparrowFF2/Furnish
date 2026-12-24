/* Coordinates follow the wire editor (plan x/y and elevation z, mm).
   References survive deletion so historical records stay identifiable. */
(function(root){
'use strict';
const kinds={power:['强电','#cc4919'],network:['弱电','#7855ce'],control:['灯控','#ad7100'],cold:['冷水','#1677d0'],hot:['热水','#da315c'],drain:['排水','#526171'],condensate:['冷凝水','#039eae'],air:['新风','#198453']};
const types=['图纸','封板前照片','施工变更','验收','保修','其他'];
function validate(book){
 const ids=new Set(),check=v=>{if(!v)throw Error('管线或竣工资料格式错误，请检查编号、附件和坐标');};
 const str=(s,max=160)=>typeof s==='string'&&s.length<=max&&!s.includes('\0');
 const coord=p=>p&&[p.x,p.y,p.z].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6);
 function list(rows,max){
  check(Array.isArray(rows)&&rows.length<=max);
  for(const r of rows){
   check(r&&str(r.id)&&r.id.trim()&&!ids.has(r.id)&&str(r.name)&&r.name.trim()&&str(r.room));
   ids.add(r.id);
  }
  return rows;
 }
 check(book);
 for(const r of list(book.routes,500)){
  check(Object.hasOwn(kinds,r.kind)&&typeof r.kind==='string'&&typeof r.built==='boolean'&&str(r.device));
  check(Number.isFinite(r.diameter)&&r.diameter>0&&r.diameter<=2000);
  check(Array.isArray(r.points)&&r.points.length>=2&&r.points.length<=256&&r.points.every(coord));
  check(r.points.slice(1).every((p,i)=>distance(p,r.points[i])>.001));
 }
 for(const r of list(book.records,2000)){
  check(types.includes(r.type)&&str(r.note,4000)&&str(r.wall)&&str(r.route)&&str(r.date,10)&&(!r.date||/^\d{4}-\d\d-\d\d$/.test(r.date)));
  check(r.point===null||coord(r.point));
  check(str(r.file,255)&&!/[\\/]/.test(r.file)&&str(r.hash,64)&&(r.file?/^[a-f0-9]{64}$/.test(r.hash):!r.hash));
 }
}
function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);}
function lines(work,plan){
 const E=root.FurnishElectrical||require('./electrical-core.js');
 return [...(work.wireRoutes||[]).map(r=>({...r,key:'wire/'+r.id,diameter:r.conduitDiameter,...E.routeGeometry(r,plan,work.furniture)})),
 ...(work.siteBook?.routes||[]).map(r=>({...r,key:'site/'+r.id,path:r.points,length:r.points.slice(1).reduce((sum,p,i)=>sum+distance(p,r.points[i]),0)}))];
}
// Slab intersection against expanded bounds. Conservative for angled boards.
function crosses(a,b,lo,hi,r){
 let enter=0,exit=1;
 for(const [i,k] of ['x','y','z'].entries()){
  const delta=b[k]-a[k],l=lo[i]-r-a[k],h=hi[i]+r-a[k];
  if(!delta){if(l>0||h<0)return false;continue;}
  enter=Math.max(enter,Math.min(l/delta,h/delta));
  exit=Math.min(exit,Math.max(l/delta,h/delta));
  if(enter>exit)return false;
 }
 return true;
}
function obstacles(plan,work){
 const G=root.FurnishGeometry||require('./layout-geometry.js'),D=root.FurnishDraft||require('./floorplan-core.js'),boxes=[];
 function add(name,poly,z,deviceId){
  if(!poly?.length)return;
  const x=poly.map(p=>p[0]),y=poly.map(p=>p[1]);
  boxes.push({name,...(deviceId?{deviceId}:{}),lo:[Math.min(...x),Math.min(...y),z?.bottom??-Infinity],hi:[Math.max(...x),Math.max(...y),z?.top??Infinity]});
 }
 for(const b of plan.beams||[]){
  const z=D.beamVertical(b,plan.ceilingHeight),known=Number.isFinite(b.bottomHeight)&&z;
  add((b.name||b.id||'梁')+(known?'':'（梁高未知）'),b.poly,known||null);
 }
 for(const [i,[x,y,u,v]] of plan.walls.entries())add('墙 '+(i+1),[[x,y],[u,v]],null);
 for(const f of work.furniture){
  let parts;
  try{parts=G.bodyParts(f,plan,work.furniture);}
  catch(error){
   if(!/资产缺失|缺少.*资产/.test(error.message))throw error;
   for(const p of G.footprints(f))add((f.name||f.type)+'（资产缺失，按全高核对）',p,null,f.id);
   continue;
  }
  for(const part of parts){
   const vs=part.vertices;
   if(vs?.length){
    const h=vs.map(v=>v[1]);
    add(f.name||f.type,vs.map(v=>[v[0],v[2]]),{bottom:Math.min(...h),top:Math.max(...h)},f.id);
   }else add(f.name||f.type,part.p,part.vertical,f.id);
  }
 }
 return boxes;
}
function hits(line,boxes){
 if(line.length==null)return [];
 const ends=line.path.slice(1);
 return [...new Set(boxes.filter(o=>ends.some((b,i)=>crosses(line.path[i],b,o.lo,o.hi,(line.diameter||0)/2))).map(o=>o.name))];
}
const waterKinds=Object.freeze(['cold','hot','drain','condensate']);
function assertWaterEdit(before,after){
 const E=root.FurnishElectrical||require('./electrical-core.js');
 if(after.siteBook)validate(after.siteBook);
 const restricted=w=>({...w,siteBook:{records:[],routes:[],...w.siteBook,
  routes:(w.siteBook?.routes||[]).filter(r=>!waterKinds.includes(r.kind))}});
 E.assertEditable(restricted(before),restricted(after));
 const locked=w=>[w.wireRoutes,w.objectLayers,w.furniture.filter(E.panel)];
 if(JSON.stringify(locked(before))!==JSON.stringify(locked(after)))throw Error('水路视图中电气点位、布线与图层只读');
}
const api={waterKinds,assertWaterEdit,validate,kinds,types,lines,crosses,obstacles,hits};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishSiteBook=api;
})(globalThis);
