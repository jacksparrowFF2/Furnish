/* Disposable rehearsal. Never assign the rehearsal work to the editor. */
(function(root){
'use strict';
const L=root.FurnishLiving||require('./living-review.js'),U=root.FurnishUtilities||require('./utility-planning.js'),
 R=root.FurnishRoute||require('./route-core.js'),E=root.FurnishElectrical||require('./electrical-core.js'),
 G=root.FurnishGeometry||require('./layout-geometry.js'),P=root.FurnishProducts||require('./product-rules.js'),
 D=root.FurnishDesign||require('./design-core.js'),M=root.FurnishCabinetMotion||require('./cabinet-motion.js');
const sitting=f=>/^sofa|^chair|^dining_chair/.test(f.type)?'坐下':/^(bed$|bed_yeswood)/.test(f.type)?'躺下':null;
const point=p=>[p.x,p.y];
function create(plan,source,profile){
 const person={...L.profiles.person,bottom:0,...profile};
 if(!Number.isFinite(person.eye)||person.eye<300||person.eye>person.height)throw Error('视高须在 300 mm 与身高之间');
 const work=structuredClone(source),view={...plan,furniture:work.furniture};
 const review=L.review(view,work,person),utilities=U.inspect(view,work);
 const settings=D.sceneSettings(work.scene3d),states=new Map(),lights=new Map(),issues=[],doorStates=[];
 const session={person,work,review,utilities,lights,issues,doorStates,night:settings.night,lamps:settings.lamps,nightLights:settings.nightLights??settings.lamps};
 const item=id=>work.furniture.find(f=>f.id===id);
 const makeSpace=()=>R.standingSpace(view,work.furniture,{bottom:person.bottom,height:person.height,doorStates});
 let space=makeSpace();
 const radius=person.width/2;
 const blocked=(p,to=p)=>space.probe(point(p),radius,point(to));
 function record(message,id,position=session.position){
  if(!issues.some(r=>r.id===id&&r.message===message))issues.push({message,id,at:position&&point(position)});
  return message;
 }
 function enter(p){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))throw Error('请选择室内站位');
  const hit=blocked(p);
  if(hit)throw Error(record('该站位被'+obstacle(hit)+'阻挡，请换一个位置。',hit.id,p));
  session.position={x:p.x,y:p.y};session.seat=null;
 }
 function obstacle(hit){return item(hit.id)?.name||({'door-open':'打开的门扇','door-closed':'关闭的门扇',beam:'梁',ceiling:'层高','floor-level':'地面高差'}[hit.kind]||'室内边界或建筑构件');}
 function move(dx,dy){
  if(session.seat||!session.position||!Number.isFinite(dx+dy))return false;
  const p=session.position,next={x:p.x+dx,y:p.y+dy},hit=blocked(p,next);
  if(hit)return record('通行受阻 · '+obstacle(hit),hit.id);
  session.position=next;return true;
 }
 function setDoors(open){
  doorStates.splice(0,doorStates.length,...open.map((v,index)=>({index,state:v?'open':'closed'})));
  space=makeSpace();
 }
 function toggleDoor(index){
  const door=plan.doors[index],d=doorStates[index];
  if(!d||!door)throw Error('门扇资料不完整');
  if(G.doorSwingPolygons(door).some(poly=>R.discHits(point(session.position),radius,poly)))
   throw Error(record('站在门扇扫掠范围内，请退开。',plan.doorRefs?.[index]));
  const old=d.state;
  d.state=old==='open'?'closed':'open';
  try{space=makeSpace();}catch(e){d.state=old;throw e;}
  return d.state==='open';
 }
 function change(f,next){
  const index=work.furniture.indexOf(f);
  if(index<0||next.id!==f.id)throw Error('对象已变化');
  work.furniture[index]=next;
  try{
   const updated=makeSpace(),hit=updated.probe(point(session.position),radius);
   if(hit)throw Error(record(f.name+' 操作后站位不足，请移到侧面。',f.id));
   space=updated;
  }catch(error){work.furniture[index]=f;throw error;}
 }
 function actions(f,part){
  if(!f)return [];
  const options=[],def=P.definition(f);
  if(part)options.push({label:part.drawer!=null?'开合抽屉':'开合柜门',part});
  for(const k of P.panelKeys(f))for(const gesture of k.gestures){
   if(gesture!=='press'&&!f.panelActions?.some(a=>a.key===k.key&&a.gesture===gesture))continue;
   options.push({key:k.key,gesture,label:k.label+({press:'',double:' · 双击',hold:' · 长按'}[gesture]||'')});
  }
  for(const m of def?.fridgeMotion?.parts||[])options.push({field:m.key,value:m.axis==='z'?1:def.fridgeMotion.angle,label:{left:'左门',right:'右门',upper:'上抽屉',lower:'下抽屉'}[m.role]});
  for(const [field,value,label] of [['washerDoorAngle',110,'洗衣机门'],['dishwasherDoorOpen',true,'洗碗机门'],['slidingOpen',true,'推拉门'],['curtainOpen',1,'窗帘']])
   if(P.supports(f,field))options.push({field,value,label});
  if(sitting(f))options.push({label:sitting(f),sit:true});
  return options;
 }
 function updateLights(){
  lights.clear();
  for(const t of utilities.controls.lights)if(states.has(t.id))lights.set(t.id,states.get(t.id));
  for(const [id,on] of E.supplyLights(work,E.supplyParents(work.furniture),states,session.lamps))lights.set(id,on);
 }
 function press(f,o){
  const results=E.testPanelActions(f,o.key,o.gesture,work,states,session.lamps);
  if(!results.length)return record(f.name+' · 此按键未配置动作',f.id);
  updateLights();
  return results.map(r=>{
   if(r.status==='unpowered')return record(f.name+' · 上级开关已断电',f.id);
   if(r.status==='unavailable')return record(f.name+' · 控制目标待核对',f.id);
   const target=item(r.targetId),name=target?.name||r.target?.name||'目标';
   if(r.status==='covering'&&target&&P.supports(target,'curtainOpen')){
    const next=structuredClone(target);
    if(r.command==='stop')return name+' · 暂停';
    const value=r.command?r.command==='open':r.value;
    P.editCurtainOpening(next,{curtainOpen:value?1:0});change(target,next);states.set(target.id,value);
    return name+(value?' · 打开':' · 关闭');
   }
   if(r.status==='covering')return name+' · 仅模拟指令';
   return name+(r.value?' · 开':' · 关');
  }).join('，');
 }
 function act(id,o){
  const f=item(id);if(!f||!o)throw Error('未找到可操作的部件');
  if(o.gesture)return press(f,o);
  if(o.sit){
   const lying=o.label==='躺下',[x,y]=L.local(f,0,lying?-f.d*.32:0);
   session.seat={id,x,y,eye:Math.round(person.eye*(lying?.46:.73))};
   return f.name+' · 估算视角，起身后可走动';
  }
  let next=structuredClone(f);
  if(o.part)next={...M.togglePart({...next,locked:false},o.part),locked:f.locked};
  else if(o.field){
   const value=P.value(f,o.field)?(typeof o.value==='boolean'?false:0):o.value;
   if(o.field==='curtainOpen')P.editCurtainOpening(next,{curtainOpen:value});
   else next[o.field]=P.validateField(f,o.field,value);
  }else throw Error('缺少开合参数');
  change(f,next);
  return f.name+' · '+o.label+'已切换';
 }
 function connection(id){
  const keys=utilities.circuitByDevice.get(id)||[];
  const lines=utilities.rows.filter(r=>keys.includes(r.key));
  const reasons=utilities.missing.filter(m=>m.id===id).map(m=>m.reason);
  return [...new Set([...lines.map(l=>l.name+(l.built?'（实测）':'')+(l.issues.length?' · 待核':'')),...reasons])].join(' / ');
 }
 function scene(mode){
  session.night=mode!=='day';session.lamps=mode==='evening';session.nightLights=mode==='night'||session.lamps;
  states.clear();updateLights();
 }
 function path(to){return L.route(view,work,session.position,to,person,doorStates);}
 return Object.assign(session,{enter,move,setDoors,toggleDoor,actions,act,connection,scene,item,blocked,record,path,space:()=>space});
}
const api={create,sitting};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishOccupancy=api;
})(globalThis);
