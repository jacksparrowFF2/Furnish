/* Transient operation points and controls. World coordinates in mm. */
(function(root){
'use strict';
const G=root.FurnishGeometry||require('./layout-geometry.js'),P=root.FurnishProducts||require('./product-rules.js'),
 Project=root.FurnishProject||require('./project-core.js'),Route=root.FurnishRoute||require('./route-core.js'),
 E=root.FurnishElectrical||require('./electrical-core.js');
const scenes=[['入户','入户','开关'],['做饭','取物','做饭'],['洗衣','入户','洗衣'],['起夜','起夜','如厕'],['扫地机器人','扫地机','入户']];
const profiles={person:{width:550,height:1700,reach:650},robot:{width:360,height:100}};
function local(f,x,y){
 const a=f.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 if(f.flip)x=-x;
 return [f.cx+x*c-y*s,f.cy+x*s+y*c];
}
function role(f){
 if(P.panelKeys(f).length)return '开关';
 if(/^bed$|^bed_yeswood/.test(f.type))return '床';
 if(/^robot_p20max/.test(f.type))return '扫地机';
 if(/^fridge/.test(f.type))return '取物';
 if(/^washer|^dryer/.test(f.type))return '洗衣';
 if(/^stove|^ksink|^sink_arrow|^dishwasher/.test(f.type))return '做饭';
 if(f.type==='toilet')return '如厕';
 if(f.type==='cabinet'||f.type==='vanity'||f.kitchen)return '柜体';
 if(P.family(f,'wall-panel')||/^electrical_box|^waterheater|^water_purifier/.test(f.type))return '检修';
 return null;
}
function review(plan,work,person=profiles.person){
 const {width,height,reach,bottom=0}=person;
 if(!Number.isFinite(bottom)||bottom< -2000||bottom>2000||!(width>=200&&width<=1200&&height>=500&&height<=2400&&reach>=200&&reach<=1500))throw Error('请检查身高、通行宽度及手臂触及范围');
 const furniture=work.furniture,points=[],rows=[],radius=width/2,space=Route.standingSpace(plan,furniture,{height,bottom}),
  panels=furniture.filter(f=>P.panelKeys(f).length),controls=E.lightingControls(work,plan.rooms),
  linked=new Set(controls.routes.flatMap(r=>r.stops.map(t=>t.id)));
 function report(f,group,message,level='风险'){
  rows.push({id:f.id,name:f.name,group,message,level});
 }
 function point(id,name,kind,xy){
  const room=plan.rooms.find(r=>G.inPoly(...xy,r.poly));
  points.push({id,name,kind,x:xy[0],y:xy[1],roomId:room?.id,bottom});
 }
 for(const t of controls.lights)if(!linked.has(t.id)&&furniture.some(f=>f.id===t.id))
  report(t.source,'灯控','未找到有效按键关联。核实独立控制或补充开关动作。','待确认');
 for(const [i,d] of (plan.doors||[]).entries()){
  if(!d.h||!d.o||!d.c||!d.len)continue;
  const center=d.h.map((n,k)=>n+d.c[k]*d.len/2);
  for(const side of [1,-1]){
   const xy=center.map((n,k)=>n+side*d.o[k]*(radius+150));
   if(plan.rooms.some(r=>G.inPoly(...xy,r.poly)))point(plan.doorRefs?.[i]||String(i),(d.name||'门 '+(i+1))+(side===1?' · 开启侧':' · 对侧'),d.entry?'入户':'房门',xy);
  }
  for(const leaf of G.doorLeaves(d))for(const f of panels){
   const dx=f.cx-leaf.h[0],dy=f.cy-leaf.h[1],along=dx*leaf.c[0]+dy*leaf.c[1],across=dx*leaf.o[0]+dy*leaf.o[1];
   const v=G.doorOpenVector(leaf),depth=dx*v[0]+dy*v[1];
   if(depth>0&&depth<leaf.len&&Math.abs(dx*v[1]-dy*v[0])<=150)
    report(f,'开关','门打开后可能遮住面板，检查全开位置或移到把手侧。');
   else if(d.doorType!=='double'&&along<=0&&along>=-reach&&Math.abs(across)<=200)
    report(f,'开关','靠近门轴侧，请核对进门时能否从把手侧操作。','待确认');
  }
 }
 for(const f of furniture){
  const kind=role(f);
  if(!kind||P.modelError(f))continue;
  if(kind==='床'){
   for(const sign of [-1,1]){
    const xy=local(f,sign*(f.w/2+radius+10),0);
    point(f.id,f.name+(sign<0?' · 左侧':' · 右侧'),'起夜',xy);
    const head=local(f,sign*Math.max(0,f.w/2-150),-f.d/2+250);
    const room=plan.rooms.find(r=>G.inPoly(...head,r.poly));
    if(!space.probe(xy,radius)&&!panels.some(p=>Math.hypot(head[0]-p.cx,head[1]-p.cy)<=reach&&
      (!room||G.inPoly(...local(p,0,p.d/2+25),room.poly))))
     report(f,'开关',(sign<0?'左':'右')+'侧床头平面 '+reach+' mm 内未找到开关，请核对关灯方式与高度。','待确认');
   }
   continue;
  }
  const front=f.d/2,robot=kind==='扫地机',offset=robot?profiles.robot.width/2+30:radius+20;
  const xy=local(f,0,front+offset);
  point(f.id,f.name,kind,xy);
  if(robot)continue;
  if(kind==='开关'){
   if(!(f.panelActions?.length||f.panelLinks?.length))report(f,'灯控','未指定控制对象，请配置按键动作或确认用途。','待确认');
   if(offset>reach)report(f,'开关','正面站位超过设定的水平触及距离，请复核侧身操作。');
  }
  const zones=Project.furnitureOpeningZones(f).filter(z=>z.kind!=='cabinetpassage');
  const a=f.rot*Math.PI/180;
  let extension=front;
  for(const z of zones)for(const [x,y] of z.poly)
   extension=Math.max(extension,(y-f.cy)*Math.cos(a)-(x-f.cx)*Math.sin(a));
  const group=kind==='开关'?'开关':kind==='检修'?'检修':'操作';
  const samples=Math.max(1,Math.ceil(f.w/800));
  for(let j=0;j<samples;j++){
   const x=f.w*((j+.5)/samples-.5);
   const at=local(f,x,extension+offset),hit=space.probe(at,radius);
   if(extension>front+1)point(f.id,f.name+' · 开启后 '+(j+1),'取放',at);
   if(hit){
    const obstacle=furniture.find(v=>v.id===hit.id);
    report(f,group,(zones.length?'完整开启后':'正面')+'第 '+(j+1)+' 处站位受限（'+(obstacle?.name||'室内边界或建筑构件')+'）。核对侧向操作、取物或检修净空。');
    rows.at(-1).at=at;break;
   }
  }
 }
 return {points,rows,controls,pending:space.pending,unmodeled:space.unmodeled};
}
function route(plan,work,from,to,profile,doorStates){
 return Route.check(plan,work.furniture,{from,to,doorStates,width:profile.width,height:profile.height,bottom:profile.bottom??from.bottom??0,resolution:50});
}
function scenarios(points){
 return scenes.map(([name,a,b])=>({name,from:points.find(p=>p.kind===a),to:points.find(p=>p.kind===b),robot:a==='扫地机'}));
}
const api={review,profiles,local,route,scenarios};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishLiving=api;
})(globalThis);
