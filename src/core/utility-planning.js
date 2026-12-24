/* Service routes use existing wire and site records. Coordinates are absolute mm. */
(function(root){
'use strict';
const B=root.FurnishSiteBook||require('./site-book-core.js'),E=root.FurnishElectrical||require('./electrical-core.js'),
 F=root.FurnishFloorFinish||require('./floor-finish-core.js'),G=root.FurnishGeometry||require('./layout-geometry.js');
const kinds=['power','network','control','cold','hot','drain'];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const axes=['x','y','z'];
const xyz=p=>({x:p.x,y:p.y,z:p.z});
const valid=p=>p&&axes.every(k=>Number.isFinite(p[k]));
const ends=line=>[line.path[0],line.path.at(-1)];
const wire=kind=>kind==='power'||kind==='network';
function terminals(plan,work,kind){
 const result=[],furniture=work.furniture;
 const add=(label,point,extra)=>result.push({label,...point,...extra});
 if(wire(kind)){
  for(const f of furniture)if(E.endpointKind(f)===kind)
   add(f.name,E.endpoint(f,plan,furniture),{furnitureId:f.id,box:!!E.boxKind(f)});
  return result.sort((a,b)=>Number(b.box)-Number(a.box));
 }
 const lights=E.lightingControls(work,plan.rooms);
 if(kind==='control'){
  const pairs=new Map();
  for(const r of lights.routes){
   const s=r.source;
   if(!E.endpointKind(s))continue;
   if(!pairs.has(s.id))pairs.set(s.id,new Set());
   for(const t of r.stops)pairs.get(s.id).add(t.id);
  }
  for(const [id,targets] of pairs){
   const f=furniture.find(o=>o.id===id);
   add(f.name,E.endpoint(f,plan,furniture),{device:id,targets:[...targets]});
  }
  for(const t of lights.lights){
   const f=furniture.find(o=>o.id===t.id);
   if(f)add(f.name,E.endpoint(f,plan,furniture),{device:f.id,light:true});
  }
  return result;
 }
 for(const n of work.notes||[])if(n.serviceKind===kind){
  const levels=[...new Set(F.at(plan,[n.x,n.y]).map(a=>a.finishedZ))];
  const z=levels.length===1&&Number.isFinite(levels[0])&&Number.isFinite(n.serviceHeight)?levels[0]+n.serviceHeight:null;
  add(n.text,{x:n.x,y:n.y,z},{noteId:n.id});
 }
 for(const m of plan.markers||[])if(m.kind===kind)add(m.name||'立管',{x:m.at[0],y:m.at[1],z:null},{markerId:m.id});
 for(const f of furniture)if(!E.panel(f)&&!E.boxKind(f)&&!lights.lights.some(t=>t.id===f.id))
  add(f.name+' · 中心参考',{x:f.cx,y:f.cy,z:null},{device:f.id});
 return result;
}
function measure(line){
 if(line.length==null)return null;
 let horizontal=0,vertical=0;
 for(let i=1;i<line.path.length;i++){
  const a=line.path[i-1],b=line.path[i];
  horizontal+=Math.hypot(a.x-b.x,a.y-b.y);vertical+=Math.abs(a.z-b.z);
 }
 return {horizontal,vertical,total:line.length};
}
// Closest distance between two finite 3D segments, including parallel runs.
function clearance(a,b,c,d){
 const sub=(p,q)=>axes.map(k=>p[k]-q[k]),dot=(u,v)=>u.reduce((s,x,i)=>s+x*v[i],0);
 const u=sub(b,a),v=sub(d,c),w=sub(a,c),A=dot(u,u),B=dot(u,v),C=dot(v,v),D=dot(u,w),E=dot(v,w);
 const clamp=x=>Math.min(1,Math.max(0,x)),det=A*C-B*B;
 let s=det>0?clamp((B*E-C*D)/det):0,t=C?(B*s+E)/C:0;
 if(t<=0||!C){t=0;s=A?clamp(-D/A):0;}
 else if(t>=1){t=1;s=A?clamp((B-D)/A):0;}
 return Math.hypot(...w.map((x,i)=>x+s*u[i]-t*v[i]));
}
function extent(path){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const p of path)for(let i=0;i<3;i++){
  const n=p[axes[i]];lo[i]=Math.min(lo[i],n);hi[i]=Math.max(hi[i],n);
 }
 return {lo,hi};
}
function contact(a,b){
 if(a.length==null||b.length==null)return false;
 const limit=((a.diameter||0)+(b.diameter||0))/2;
 if(a.extent&&b.extent&&axes.some((_,i)=>a.extent.hi[i]+limit<b.extent.lo[i]||b.extent.hi[i]+limit<a.extent.lo[i]))return false;
 for(let i=1;i<a.path.length;i++)for(let j=1;j<b.path.length;j++){
  const p=a.path[i-1],q=a.path[i],r=b.path[j-1],s=b.path[j];
  if(axes.some(k=>Math.max(p[k],q[k])+limit<Math.min(r[k],s[k])||Math.max(r[k],s[k])+limit<Math.min(p[k],q[k])))continue;
  if(clearance(p,q,r,s)<limit-1e-6)return true;
 }
 return false;
}
function obstacles(plan,work){
 const boxes=B.obstacles(plan,work);
 for(const c of plan.ceilings?.items||[])if(c.kind==='flat'){
  const [x,y,X,Y]=G.bbox(c.polygon);
  boxes.push({name:c.name||'平顶',lo:[x,y,c.height],hi:[X,Y,c.height+c.thickness]});
 }
 return boxes;
}
function warnings(line,boxes,others,plan){
 const issues=new Set();
 if(line.length==null)return ['端点失联、标高未知或线路折返，长度未计'];
 const [first,last]=ends(line);
 if(dist(first,last)<.001)issues.add('首尾重合，请核对接线');
 const rooms=(plan.physicalRooms||plan.rooms).filter(r=>r.counted!==false);
 for(let i=1;i<line.path.length;i++){
  const a=line.path[i-1],b=line.path[i];
  if(dist(a,b)<.001)issues.add('存在重复折点');
  if(Math.max(a.z,b.z)>plan.ceilingHeight)issues.add('超过方案层高');
  const mid=[(a.x+b.x)/2,(a.y+b.y)/2];
  if(!rooms.some(r=>G.inPoly(...mid,r.poly))&&!(plan.walls||[]).some(([x,y,X,Y])=>x<=mid[0]&&mid[0]<=X&&y<=mid[1]&&mid[1]<=Y))
   issues.add('线段中点超出室内范围，请复核');
  for(const o of boxes){
   if(o.deviceId&&((i===1&&o.deviceId===line.fromId)||(i===line.path.length-1&&o.deviceId===line.toId)))continue;
   if(B.crosses(a,b,o.lo,o.hi,(line.diameter||0)/2))issues.add('交叠待核 · '+o.name);
  }
 }
 for(const other of others)if(other.key!==line.key&&other.built===line.built&&contact(line,other))issues.add('管线相交或共端 · '+other.name);
 if(line.kind==='drain')issues.add('需核实排水方向、坡度和接入标高');
 return [...issues];
}
function lines(plan,work){
 const wires=new Map((work.wireRoutes||[]).map(r=>[r.id,r]));
 return B.lines(work,plan).map(l=>{
  const source=l.key.startsWith('wire/')?wires.get(l.id):null;
  return {...l,extent:extent(l.path),built:!!l.built,protectedPorts:source?.points.some((p,i)=>p.jack||i&&i<source.points.length-1&&p.furnitureId),fromId:source?.points[0].furnitureId,toId:source?.points.at(-1).furnitureId||l.device};
 });
}
function inspect(plan,work,boxes=obstacles(plan,work)){
 const rows=lines(plan,work),missing=[],ids=new Set(work.furniture.map(f=>f.id));
 const groups=new Map(),assigned=new Set(),graph=new Map();
 const controls=E.lightingControls(work,plan.rooms),switches=terminals(plan,work,'control');
 const circuitByDevice=new Map(),connectedLights=new Set();
 for(const r of rows){
  r.issues=warnings(r,boxes,[],plan);
  if(r.kind==='control'&&!r.built&&r.toId){
   const match=switches.filter(p=>p.targets?.includes(r.toId)&&valid(p)&&dist(p,r.path[0])<1);
   const target=switches.find(p=>p.light&&p.device===r.toId);
   if(match.length===1&&valid(target)&&dist(target,r.path.at(-1))<1){
    r.matchedSwitch=match[0].device;
    connectedLights.add(JSON.stringify([r.matchedSwitch,r.toId]));
   }else r.issues.push('控制端点与当前开关动作或坐标不一致，请复核');
  }
  for(const id of [r.fromId,r.matchedSwitch,r.toId])if(id){
   if(!circuitByDevice.has(id))circuitByDevice.set(id,[]);
   circuitByDevice.get(id).push(r.key);
  }
  if(r.toId&&!ids.has(r.toId))r.issues.push('关联设备已移除');
  if(!r.diameter)r.issues.push('管径未知');
  if(r.length==null)continue;
  const k=JSON.stringify([r.kind,r.name]);
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(r);
  if(!r.key.startsWith('wire/'))continue;
  if(!r.fromId||!r.toId)r.issues.push('存在未绑定设备的端点');
  for(const [a,b] of [[r.fromId,r.toId],[r.toId,r.fromId]])if(a){
   assigned.add(a);
   if(!graph.has(a))graph.set(a,new Set());
   if(b)graph.get(a).add(b);
  }
 }
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];
  if(a.built!==b.built||!contact(a,b))continue;
  a.issues.push('管线相交或共端 · '+b.name);b.issues.push('管线相交或共端 · '+a.name);
 }
 const reachable=new Set(work.furniture.filter(E.boxKind).map(f=>f.id));
 for(const id of reachable)for(const next of graph.get(id)||[])reachable.add(next);
 for(const f of work.furniture){
  const kind=E.endpointKind(f);
  if(kind&&!E.boxKind(f)&&!reachable.has(f.id))missing.push({kind,id:f.id,name:f.name,reason:assigned.has(f.id)?'未追溯至箱体':'未关联线路'});
 }
 for(const kind of ['cold','hot','drain'])for(const t of terminals(plan,work,kind).filter(t=>t.noteId||t.markerId)){
  if(!valid(t)||!rows.some(l=>l.kind===kind&&ends(l).some(p=>dist(t,p)<1)))
   missing.push({kind,name:t.label,reason:!valid(t)?'接口标高待核':'未匹配管线端点'});
 }
 const requested=new Set();
 for(const r of controls.routes)if(E.endpointKind(r.source)){
  for(const t of r.stops){
   const key=JSON.stringify([r.source.id,t.id]);
   if(!requested.has(key)&&!connectedLights.has(key))missing.push({kind:'control',id:r.source.id,name:r.source.name+' → '+t.name,reason:'仅有控制动作，核实是否需要实体线路'});
   requested.add(key);
  }
 }
 for(const group of groups.values()){
  const design=group.filter(r=>!r.built),built=group.filter(r=>r.built);
  if(design.length===1&&built.length===1){
   const [a,b]=ends(design[0]),[c,d]=ends(built[0]);
   const delta=Math.min(Math.max(dist(a,c),dist(b,d)),Math.max(dist(a,d),dist(b,c)));
   built[0].comparison={delta,length:built[0].length-design[0].length};
  }
 }
 return {rows,missing,reachable,circuitByDevice,controls,graph};
}
function candidates(plan,work,settings,boxes=obstacles(plan,work)){
 const {kind,start,end,level,diameter,name,id}=settings;
 if(!kinds.includes(kind)||!valid(start)||!valid(end)||!Number.isFinite(level)||Math.abs(level)>20000||dist(start,end)<.001)
  throw Error('请填写两个不同端点的 XYZ 坐标及走线标高。');
 if(!name?.trim()||name.length>80)throw Error('请填写 1–80 字回路或管段名称');
 if(!Number.isFinite(diameter)||diameter<=0||diameter>2000)throw Error('请检查管径');
 if(start.furnitureId&&start.furnitureId===end.furnitureId)throw Error('请选择不同端点');
 const existing=lines(plan,work).filter(l=>l.key!==settings.excludeKey);
 const a={...xyz(start),z:level},b={...xyz(end),z:level};
 const trials=[['横向优先',{...a,x:b.x}],['纵向优先',{...a,y:b.y}]];
 for(const k of ['x','y'])for(const delta of [-300,300]){
  const v=(delta<0?Math.min:Math.max)(a[k],b[k])+delta;
  trials.push([k.toUpperCase()+' 偏移 '+delta,{...a,[k]:v},{...b,[k]:v}]);
 }
 const variants=[],seen=new Set();
 for(const [title,...via] of trials){
  const points=[];
  for(const p of [xyz(start),a,...via,b,xyz(end)])if(!points.length||dist(p,points.at(-1))>.001)points.push(p);
  for(let i=points.length-2;i>0;i--){
   const [p,q,r]=points.slice(i-1,i+2);
   if(Math.abs(dist(p,q)+dist(q,r)-dist(p,r))<.00001)points.splice(i,1);
  }
  if(points.length<2||points.some((q,i)=>i>0&&i<points.length-1&&axes.some(k=>
   (q[k]-points[i-1][k])*(points[i+1][k]-q[k])<0)))continue;
  const key=JSON.stringify(points);
  if(seen.has(key))continue;
  seen.add(key);
  const route={kind,id,name:name.trim(),points};
  let line;
  if(wire(kind)){
   route.conduitDiameter=diameter;
   for(const [endpoint,point] of [[start,points[0]],[end,points.at(-1)]])if(endpoint.furnitureId)point.furnitureId=endpoint.furnitureId;
   E.validateRoutes([route]);
   const geo=E.routeGeometry(route,plan,work.furniture);
   if(geo.length==null)continue;
   line={...route,...geo,diameter,key:'wire/'+id,built:false};
  }else{
   Object.assign(route,{device:end.device||'',room:E.roomFor(plan.rooms,end.x,end.y)?.id||'',diameter,built:false});
   B.validate({routes:[route],records:[]});
   line=B.lines({siteBook:{routes:[route]}},plan)[0];
  }
  line.fromId=start.furnitureId||start.device;line.toId=end.furnitureId||end.device;
  line.extent=extent(line.path);
  const issues=warnings(line,boxes,existing,plan);
  if(existing.some(r=>!r.built&&kind===r.kind&&r.length!=null&&
    (dist(start,r.path[0])<1&&dist(end,r.path.at(-1))<1||dist(start,r.path.at(-1))<1&&dist(end,r.path[0])<1)))
   issues.push('已有相同端点的设计线路，请检查重复');
  if(kind==='control'&&!start.targets?.includes(end.device))issues.push('未匹配现有开关动作，请核实控制关系');
  variants.push({title,route,line,issues});
 }
 if(!variants.length)throw Error('端点失联或折线回转，请检查端点与标高。');
 return variants.sort((a,b)=>a.issues.length-b.issues.length||a.line.length-b.line.length);
}
// Only replace bends. Keep the stored identity, anchored endpoints and archive links.
function canReroute(line){
 return !line.built&&line.length!=null&&line.diameter&&kinds.includes(line.kind)&&
  (line.key.startsWith('wire/')===wire(line.kind))&&!line.protectedPorts;
}
function reroute(plan,work,line,level,boxes){
 if(!canReroute(line))throw Error('请在原编辑器核对该线路或端口。');
 const [a,b]=ends(line),start=xyz(a),end=xyz(b);
 if(wire(line.kind)){
  if(line.fromId)start.furnitureId=line.fromId;
  if(line.toId)end.furnitureId=line.toId;
 }else if(line.toId)end.device=line.toId;
 if(line.matchedSwitch)start.targets=[line.toId];
 return candidates(plan,work,{...line,start,end,level,excludeKey:line.key},boxes);
}
function replacePath(work,line,choice){
 if(!canReroute(line)||choice.id!==line.id||choice.kind!==line.kind)throw Error('当前管线无法改线');
 const isWire=line.key.startsWith('wire/'),routes=isWire?work.wireRoutes:work.siteBook.routes;
 const previous=routes.find(r=>r.id===line.id);
 if(!previous||previous.built||previous.points.some((p,i)=>p.jack||i&&i<previous.points.length-1&&p.furnitureId))throw Error('竣工、端口或中间关联不可覆盖');
 const next=routes.map(r=>r===previous?{...r,points:[r.points[0],...choice.points.slice(1,-1),r.points.at(-1)]}:r);
 if(isWire){E.validateRoutes(next);return {wireRoutes:next};}
 const siteBook={...work.siteBook,routes:next};B.validate(siteBook);return {siteBook};
}
function append(work,route){
 if(wire(route.kind)){
  const wireRoutes=[...(work.wireRoutes||[]),route];
  E.validateRoutes(wireRoutes);return {wireRoutes};
 }
 const book=work.siteBook||{records:[],routes:[]},siteBook={...book,routes:book.routes.concat(route)};
 B.validate(siteBook);return {siteBook};
}
function quantities(rows){
 const map=new Map();
 for(const r of rows){
  const key=[r.kind,r.diameter||'?',Number(r.built)].join('/');
  if(!map.has(key))map.set(key,{key,kind:r.kind,diameter:r.diameter,built:r.built,horizontal:0,vertical:0,total:0,count:0,unknown:0});
  const sum=map.get(key),m=measure(r);
  if(!m){sum.unknown++;continue;}
  sum.count++;
  for(const k of ['horizontal','vertical','total'])sum[k]+=m[k];
 }
 return [...map.values()];
}
const api={kinds,terminals,clearance,contact,obstacles,inspect,lines,measure,quantities,candidates,append,canReroute,reroute,replacePath};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishUtilities=api;
})(globalThis);
