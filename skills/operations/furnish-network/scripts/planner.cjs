'use strict';
// All coordinates and lengths are in Furnish mm. A port is a logical socket,
// not the faceplate through which a cable happens to pass.
const path=require('node:path');
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function check(ok,message){if(!ok)throw Error(message);}
function triple(v){
 check(Array.isArray(v)&&v.length===3&&v.every(Number.isFinite),'需要三个有限的毫米坐标');
 return v;
}
const point=v=>{const [x,y,z]=triple(v);return {x,y,z};};
const xyz=p=>[p.x,p.y,p.z];
const same=(p,q)=>xyz(p).every((v,i)=>Math.abs(v-xyz(q)[i])<1e-6);
const round=n=>Math.round(n*1e6)/1e6;

const ends=r=>[r.points[0],r.points.at(-1)].map(p=>p.jack?{id:p.furnitureId,jack:p.jack}:p.furnitureId??xyz(p));
function topology(links){
 const ids=new Set(),ports=new Set(),rows=[];
 for(const {id,from,to,spare=false} of links){
  check(typeof id==='string'&&id.trim()&&!ids.has(id),'线路 ID 缺失或重复');ids.add(id);
  check(typeof spare==='boolean','备用状态无效');
  if(spare)check(from==null&&to==null,'备用线不能占用逻辑端口');
  else for(const p of [from,to]){
   check(typeof p==='string'&&p.trim()&&p.trim()===p&&!ports.has(p),'逻辑端口缺失或重复占用：'+p);
   ports.add(p);
  }
  rows.push([id,from??null,to??null,spare]);
 }
 return rows.sort(([a],[b])=>a.localeCompare(b));
}

// A route is solved between two terminal stubs. Corridor pins are physical
// constraints, not endpoints. Never use an obsolete wall riser after a move.
function solve(rule,a,b,locate){
 const result=[];
 function add(p){
  if(result.length&&same(result.at(-1),p)){
   if(p.furnitureId)result[result.length-1]=p;
  }else result.push(p);
 }
 add(a);
 if(rule.mode==='floor'){
  const z=rule.z;
  check(Number.isFinite(z),'缺少走线标高');
  function foot(p,offset){
   const [dx,dy]=offset??[0,0];
   return point([p.x+dx,p.y+dy,p.z]);
  }
  const start=foot(a,rule.startOffset),end=foot(b,rule.endOffset);
  add(start);add({...start,z});
  const pins=(rule.pins??[]).map(([x,y])=>point([x,y,z]));
  const target=pins[0]??end;
  if(rule.laneX!==undefined){
   const x=rule.laneX,fan=rule.fan??0,y=start.y+fan;
   check([x,fan].every(Number.isFinite),'分线路径无效');
   const turn=Math.min(rule.bend??0,Math.abs(x-start.x),Math.abs(target.x-x),Math.abs(target.y-y)/2);
   check(Number.isFinite(turn)&&turn>=0,'转角退距无效');
   const sign=Math.sign(target.y-y);
   add({x:x+Math.sign(start.x-x)*turn,y,z});
   add({x,y:y+sign*turn,z});
   const exit=rule.exit??turn;
   check(Number.isFinite(exit)&&exit>=0&&exit+turn<=Math.abs(target.y-y),'出线退距无效');
   add({x,y:target.y-sign*exit,z});
   if(rule.exit===undefined)add({x:x+Math.sign(target.x-x)*turn,y:target.y,z});
  }else if(!pins.length)add({x:start.x,y:end.y,z});
  pins.forEach(add);
  add({...end,z});add(end);
 }else if(rule.mode==='patch'){
  // Use a vertical service gap, with each bend following its own port height.
  for(const pin of rule.via??[]){
   if(Array.isArray(pin)&&pin.length===2){
    const [x,y]=pin;add(point([x,y,result.at(-1).z]));add(point([x,y,b.z]));
   }else add(locate(pin,false));
  }
 }else throw Error('走线模式须为 floor 或 patch');
 add(b);
 return result;
}

function planner(root){
 const core=name=>require(path.resolve(root,'src/core',name+'.js'));
 const E=core('electrical-core'),P=core('product-rules'),Pose=core('product-pose'),J=core('project-core');
 function plan(snapshot,profile){
  const {work,plan:base,activeDesign,revision}=snapshot;
  check(profile.version===1&&base.id===profile.planId&&activeDesign?.id===profile.designId&&profile.designId,'配置与活动户型或方案不符');
  check(work?.furniture&&Array.isArray(work.wireRoutes)&&revision,'需要完整方案、线路与 revision');
  const source=work.architecture?base:require(path.resolve(root,'src/data/plans.js')).find(p=>p.id===base.id)??base;
  const room=J.effectivePlan(source,work),items=work.furniture,routes=work.wireRoutes;
  E.validateRoutes(routes);
  const map=new Map(items.map(f=>[f.id,f]));
  check(map.size===items.length,'家具 ID 重复');
  const get=id=>{check(map.has(id),'找不到设备或面板：'+id);return map.get(id);};
  const graph=topology(profile.links);
  check(graph.length&&hash(graph)===profile.topologyHash,'逻辑拓扑未确认或发生变化');
  const sites={};
  for(const [role,device] of Object.entries(profile.devices??{})){
   const f=get(device.id);
   const hits=Object.entries(device.sites).filter(([,zone])=>{
    const [x,y,z]=triple(zone.min),[X,Y,Z]=triple(zone.max);
    return f.cx>=x&&f.cx<=X&&f.cy>=y&&f.cy<=Y&&f.mountHeight>=z&&f.mountHeight<=Z;
   });
   check(hits.length===1,role+' 的位置不属于唯一安装区，请核对物理出线口');
   sites[role]=hits[0][0];
  }
  function locate(spec,terminal=true){
   if(Array.isArray(spec))return point(spec);
   const f=get(spec.id);
   if(spec.jack!==undefined){
    check(terminal&&spec.port===undefined&&spec.offset===undefined,'交换机网口必须是独立端点');
    const p=E.switchJack(f,spec.jack,room,items);
    check(p,'交换机型号、网口或标高无效：'+spec.id);
    return p;
   }
   if(spec.port!==undefined){
    check(spec.offset===undefined,'不能同时指定模型网口与手动偏移');
    const router=require(path.resolve(root,'src/render/router-ra80-model.js'));
    spec={id:spec.id,offset:router.portOffset(f,spec.port)};
   }
   if(spec.offset===undefined){
    check(terminal&&E.endpointKind(f)==='network','需要已启用的网络面板或弱电箱：'+spec.id);
    const p=E.endpoint(f,room,items);triple(xyz(p));
    return {...p,furnitureId:f.id};
   }
   const local=triple(spec.offset).slice(),base=P.floorBase(room,f,items);
   check(base.known,'设备地面标高未知：'+f.id);
   check(!f.obj,'导入模型须明确提供绝对端点');
   if(f.flip)local[0]*=-1;
   const delta=Pose.rotate(Pose.multiply(f.pose3D??[0,0,0,1],Pose.axis('z',f.rot||0)),local);
   const v=P.vertical(f);
   check(v&&Number.isFinite(v.bottom)&&Number.isFinite(v.top),'设备高度未知：'+f.id);
   const center=[f.cx,f.cy,base.z+(v.bottom+v.top)/2];
   return point(center.map((t,i)=>round(t+delta[i])));
  }
  const updates=[],rows=[];
  for(const link of profile.links){
   const r=routes.find(t=>t.id===link.id);
   check(r?.kind==='network','找不到指定网线：'+link.id);
   const choices=link.by?Object.values(link.rules):[link.rule];
   const rule=link.by?link.rules[sites[link.by]]:link.rule;
   check(rule&&(!link.by||Object.hasOwn(sites,link.by)),'缺少安装区路由：'+link.id);
   const anchor=locate(rule.a),b=locate(rule.b);
   const a=rule.lead?locate(rule.lead.start):anchor;
   if(rule.lead)check(rule.mode==='floor'&&a.jack&&anchor.furnitureId&&P.supports(get(anchor.furnitureId),'networkPort'),'柜内引线须连接交换机及出线孔');
   for(const p of [a,b])if(p.jack){
    check(!link.spare&&[link.from,link.to].includes('Switch.'+p.jack),'物理网口与逻辑拓扑不符：'+link.id);
   }
   const original=ends(r);
   // Both ends must belong to ONE installation. Unbound coordinates are
   // accepted only at the computed position or an explicitly recorded pair.
   const known=choices.some(c=>['a','b'].every((key,i)=>{
    const spec=key==='a'&&c.lead&&typeof original[i]!=='string'?c.lead.start:c[key];
    if(spec.jack!==undefined)return equal(original[i],{id:spec.id,jack:spec.jack});
    if(Array.isArray(spec))return equal(spec,original[i]);
    if(spec.port===undefined&&spec.offset===undefined)return spec.id===original[i];
    return Array.isArray(original[i]);
   }));
   const registered=[...(link.acceptedEnds??[]),profile.lastEnds?.[r.id]];
   check(known&&(original.every(p=>typeof p==='string')||equal(original,ends({points:[a,b]}))||
    registered.some(pair=>equal(pair,original))),'原线路端点未登记，拒绝覆盖：'+r.id);
   check(!same(a,b),'端点重合：'+r.id);
   const through=r.points.slice(1,-1).filter(p=>p.furnitureId);
   check(through.length<=1&&through.every(p=>choices.some(c=>c.lead&&c.a.id===p.furnitureId)),'出线孔改接，请核对：'+link.id);
   const floor=solve(rule,anchor,b,locate);
   const points=rule.lead?[...solve({mode:'patch',via:rule.lead.via},a,anchor,locate).slice(0,-1),...floor]:floor;
   const before=E.routeGeometry(r,room,items,map);
   const [candidate]=E.updateRoutePoints([r],[{id:r.id,points}],room,items);
   const after=E.routeGeometry(candidate,room,items,map);
   check(after.length>0&&!after.unresolved&&!after.reversals.length,'线路无效：'+r.id);
   const changed=!equal(r.points,candidate.points);
   if(changed)updates.push({id:r.id,points:candidate.points});
   rows.push({id:r.id,name:r.name,from:link.from,to:link.to,spare:!!link.spare,
    mode:rule.mode,changed,beforeMm:before.length,mm:after.length,start:a,end:b});
  }
  check(updates.length<=100,'超过单批 100 条，不做部分写入');
  const expected=E.updateRoutePoints(routes,updates,room,items);
  const summary={rulesHash:hash([profile.devices,profile.links]),planId:base.id,designId:activeDesign.id,revision,sites,topologyHash:hash(graph),rows,
   totalMm:rows.reduce((n,r)=>n+r.mm,0),updates};
  return {summary:{...summary,preview:hash(summary)},expected};
 }
 return plan;
}
module.exports={planner,topology,hash,ends};
