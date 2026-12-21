'use strict';
const assert=require('node:assert/strict');
const E=require('../src/core/electrical-core.js');
const J=require('../src/core/project-core.js');
const R=require('../src/core/repository-core.js');
const Cache=require('../src/io/workspace-cache.js');
const plan=require('../src/data/plans.js')[0];
const W=require('../src/core/work-state.js').create({makeId:()=> 'fixture',colorFor:()=> '#fff',materials:require('../src/data/catalog.js').materials});
const socket={id:'outlet',name:'插座',color:'#fff',type:'panel_bull_g12',w:86,d:10,h:86,cx:3000,cy:1000,rot:0,mountHeight:457,panelVariant:'socket5-diagonal'};
const data={...socket,id:'network',panelVariant:'phone-net6'};
const box={id:'box',type:'electrical_box_strong',name:'强电箱',color:'#fff',w:300,d:120,h:400,mountHeight:300,cx:0,cy:1000,rot:0};
const route={id:'wire',kind:'power',name:'客厅电线',points:[
 {x:0,y:1000,z:500,furnitureId:box.id},
 {x:0,y:1000,z:900},
 {x:3000,y:1000,z:900},
 {x:3000,y:1000,z:500,furnitureId:socket.id},
]};
const model={furnitureDatum:'survey',rooms:[]};
const clone=structuredClone;
assert.equal(E.routeGeometry(route,model,[box,socket]).length,3800);
const diagonal={...route,points:[{x:0,y:0,z:0},{x:300,y:400,z:1200}]};
assert.equal(E.routeGeometry(diagonal,model,[]).length,1300);
function bends(points,axes){
 return points.slice(1,-1).map((p,i)=>{
  const u=axes.map(k=>p[k]-points[i][k]),v=axes.map(k=>points[i+2][k]-p[k]);
  return u.reduce((sum,n,j)=>sum+n*v[j],0)/(Math.hypot(...u)*Math.hypot(...v));
 }).filter(Number.isFinite);
}
const network=points=>E.routeGeometry({kind:'network',points},model,[]);
const xy=['x','y'],xyz=[...xy,'z'];
const right=[{x:0,y:0,z:0},{x:1000,y:0,z:0},{x:1000,y:1000,z:0}];
const rounded=network(right);
assert.deepEqual(rounded.path,[right[0],{x:850,y:0,z:0},{x:1000,y:150,z:0},right[2]]);
assert.equal(rounded.length,1700+150*Math.SQRT2);
assert.equal(E.routeGeometry({...route,points:right},model,[]).length,2000);
const obtuse=[right[0],right[1],{x:1500,y:1000,z:0}];
assert.deepEqual(network(obtuse).path,obtuse);
const shortAdjacent=[...right.slice(0,2),{x:1000,y:90,z:0},{x:1400,y:90,z:0}];
assert.equal(network(shortAdjacent).path.length,6);
assert.deepEqual(network(shortAdjacent).path.slice(2,4).map(p=>p.y),[30,60]);
for(const points of [
 right,
 [right[0],right[1],{x:400,y:1000,z:0}],
 [{...right[0],z:0},{...right[1],z:800},{...right[2],z:1800}],
 [{...right[0],z:0},{...right[1],z:800},{...right[2],z:0}],
]){
 const shape=network(points);
 assert.equal(shape.reversals.length,0);
 assert(shape.path.length>3);
 for(const axes of [xy,xyz])assert(bends(shape.path,axes).every(dot=>dot>0));
}
const wallRiser=[{x:800,y:400,z:60},{x:0,y:0,z:60},{x:0,y:0,z:500}];
for(const points of [wallRiser,wallRiser.slice().reverse()]){
 const shape=network(points);
 assert.deepEqual(shape.path,points);
 assert.equal(shape.length,Math.hypot(800,400)+440);
}
// A later planar bend still receives its chamfer without moving the wall foot.
const mixed=[wallRiser[2],wallRiser[1],{...right[1],z:60},{...right[2],z:60}];
const mixedPath=network(mixed).path;
assert.deepEqual(mixedPath.slice(0,2),mixed.slice(0,2));
assert.equal(mixedPath.length,5);
for(const folded of [
 [right[0],right[1],{x:800,y:0,z:0}],
 [right[0],{...right[0],z:500},{...right[0],z:200}],
]){
 assert.deepEqual(network(folded).reversals,[1]);
 assert.equal(network(folded).length,null);
}

assert.equal(E.routeGeometry(route,model,[box,{...socket,mountHeight:557}]).length,3700);
assert.equal(E.routeGeometry(route,model,[box,{...socket,cx:3300}]).points.at(-1).x,3300);
const room={id:'r',poly:[[-100,-100],[4000,-100],[4000,2000],[-100,2000]]};
const finish={furnitureDatum:'finished-floor',rooms:[room],floorFinish:{areas:{r:{id:'r',finishedZ:20}}}};
assert.equal(E.routeGeometry(route,finish,[box,socket]).length,3760);
for(const [p,furniture] of [[model,[box]],[model,[box,{...data,id:socket.id}]],[{...finish,floorFinish:{areas:{r:{id:'r'}}}},[box,socket]]]){
 const g=E.routeGeometry(route,p,furniture);
 assert.equal(g.length,null);
 assert.deepEqual(g.points.at(-1),{...route.points.at(-1),unresolved:true});
}
assert.equal(E.endpointKind(data),'network');
assert.equal(E.endpointKind({...box,type:'electrical_box_weak'}),'network');
assert.equal(E.endpointKind({...data,panelVariant:'tv'}),null);
assert.equal(E.endpointKind({...data,panelVariant:'cable'}),null);

const legacy={...W.fresh(plan),furniture:[box,socket]};
const work={...legacy,wireRoutes:[route]};
const payload={planId:plan.id,current:legacy,designs:[{name:'布线',work}],catalog:[]};
const packed=J.pack(payload);
assert.equal(packed.version,102);
assert(J.pack({...payload,designs:[]}).version<102);
assert.deepEqual(J.unpack(packed).designs[0].work.wireRoutes,[route]);
assert.deepEqual(W.restore(clone(work),plan).wireRoutes,[route]);
assert(!Object.hasOwn(W.restore(clone(legacy),plan),'wireRoutes'));
const workspace={v:101,planId:plan.id,work:{[plan.id]:legacy},designs:[]};
const next={...workspace,v:102,work:{[plan.id]:work},designs:[{...payload.designs[0],planId:plan.id}]};
const saved=R.parse(JSON.parse(R.text(next)));
assert.equal(saved.v,102);
assert.deepEqual(saved.work[plan.id].wireRoutes,[route]);
assert.deepEqual(saved.designs[0].work.wireRoutes,[route]);
const caches={'huxing-design-v101':JSON.stringify(workspace),'huxing-design-v102':JSON.stringify(next)};
const load=read=>Cache.load({read,key:'huxing-design-v102',firstPlan:plan,restore:W.restore});
assert.deepEqual(load(key=>caches[key]),next);
assert.deepEqual(load(key=>key.endsWith('101')?caches[key]:null),workspace);
const sized={...work,wireRoutes:[{...route,conduitDiameter:25}]};
const sizedProject=J.pack({...payload,current:sized,designs:[{name:'线管外径',work:sized}]});
assert.equal(sizedProject.version,103);
const sizedRestored=J.unpack(sizedProject);
assert.equal(sizedRestored.current.wireRoutes[0].conduitDiameter,25);
assert.equal(sizedRestored.designs[0].work.wireRoutes[0].conduitDiameter,25);
assert.deepEqual(W.restore(W.restore(clone(sized),plan),plan).wireRoutes,sized.wireRoutes);
const sizedWorkspace={...next,v:103,work:{[plan.id]:sized},designs:[{name:'线管外径',planId:plan.id,work:sized}]};
assert.deepEqual(R.parse(JSON.parse(R.text(sizedWorkspace))).work[plan.id].wireRoutes,sized.wireRoutes);
caches['huxing-design-v103']=JSON.stringify(sizedWorkspace);
const loadLatest=read=>Cache.load({read,key:'huxing-design-v103',firstPlan:plan,restore:W.restore});
assert.equal(loadLatest(key=>caches[key]).v,103);
assert.equal(loadLatest(key=>key.endsWith('102')?caches[key]:null).v,102);
assert.equal(E.conduitProfile().diameter,20);
E.assertEditable(legacy,work);
E.assertEditable(work,legacy);
assert.throws(()=>E.assertEditable(work,{...work,furniture:[{...box,cx:10},socket]}),/只读/);
for(const fail of [
 r=>r.kind='coax',
 r=>r.name='   ',
 r=>r.points.splice(1),
 r=>r.points[1].z=Infinity,
 r=>r.points[1].x='10',
 r=>r.points[1].furnitureId=socket.id,
 r=>r.points[2]={...r.points[1]},
 r=>r.conduitDiameter=21,
 r=>r.conduitDiameter='20',
 r=>r.conduitDiameter=null,
]){
 const bad=clone(work);
 fail(bad.wireRoutes[0]);
 assert.throws(()=>E.assertEditable(work,bad));
 assert.throws(()=>W.restore(clone(bad),plan));
 assert.throws(()=>J.validateWork(bad));
}
assert.throws(()=>E.validateRoutes([route,route]));
console.log('PASS wiring geometry, anchor changes and loss, edit protection, import, named designs, workspace and cache compatibility');

// A restored panel can have a new ID. Repair the link and its fallback coordinates together.
{
 const moved={...socket,id:'restored',cy:1040};
 const points=structuredClone(route.points);
 points.at(-1).furnitureId=moved.id;
 const patch={id:route.id,points};
 const apply=updates=>E.updateRoutePoints([route],updates,model,[box,moved]);
 const [saved]=apply([patch]);
 assert.deepEqual(saved.points.at(-1),{x:3000,y:1040,z:500,furnitureId:moved.id});
 assert.equal(E.routeGeometry(saved,model,[box,moved]).unresolved,false);
 assert.throws(()=>apply([patch,patch]),/重复/);
 assert.throws(()=>apply([{...patch,id:'missing'}]),/不存在/);
 assert.throws(()=>apply([route]),/端点/);
 assert.equal(route.points.at(-1).furnitureId,socket.id);
}

// Two independent cables may terminate at one pass-through without changing its model.
{
 const P=require('../src/core/product-rules.js');
 const hole={...data,panelVariant:'cable'};
 assert.equal(P.value(hole,'networkPort'),false);
 const active={...hole,networkPort:true},weak={...box,type:'electrical_box_weak'};
 assert.equal(E.endpointKind(active),'network');
 assert.throws(()=>P.validate({...data,networkPort:true}),/网络端口/);
 assert.throws(()=>P.validate({...active,networkPort:'yes'}),/网络端口/);
 const wires=['wan','spare'].map(id=>({id,kind:'network',name:id,points:[route.points[0],{...route.points.at(-1),furnitureId:active.id}]}));
 const view={...legacy,furniture:[weak,active],wireRoutes:wires};
 const project=J.pack({...payload,current:view,designs:[{name:'直出',work:view}]});
 assert.equal(project.version,125);
 const restored=J.unpack(project);
 const disk={...next,v:125,work:{[plan.id]:view},designs:[{name:'直出',planId:plan.id,work:view}]};
 const stored=R.parse(JSON.parse(R.text(disk)));
 const cached=Cache.load({key:'huxing-design-v125',read:key=>key==='huxing-design-v125'?JSON.stringify(stored):null,firstPlan:plan,restore:W.restore});
 for(const item of [restored.current,restored.designs[0].work,stored.work[plan.id],cached.work[plan.id],W.restore(W.restore(clone(view),plan),plan)]){
  const moved=clone(item.furniture);
  Object.assign(moved[1],{cx:3200,cy:910,mountHeight:607});
  assert.equal(item.wireRoutes.length,2);
  for(const wire of item.wireRoutes){
   assert.deepEqual(E.routeGeometry(wire,model,moved).points.at(-1),{x:3200,y:910,z:650});
   assert(E.routeGeometry(wire,model,[weak,hole]).unresolved);
  }
 }
 const changed={...active};
 P.applyPanelEdit(changed,P.editPanelVariant(changed,'tv'));
 assert(!Object.hasOwn(changed,'networkPort'));
 assert.equal(E.endpointKind(changed),null);
}

// The cabinet lead and the room run form ONE cable. Its panel is a pinned
// waypoint; neither chamfer pass may cut across it.
{
 const sw={id:'switch',name:'SG1008D',type:'switch_tplink_sg1008d',color:'#444',cx:2500,cy:1000,rot:270,w:158,d:100,h:25,mountHeight:42};
 const through={...data,id:'through',networkPort:true,panelVariant:'cable'};
 const end={...data,id:'room',cx:5000};
 const network={kind:'network',name:'03',id:'third',points:[
  {...E.switchJack(sw,2,model,[sw])},{x:2800,y:980,z:55.5},
  {x:3000,y:1000,z:500,furnitureId:'through'},{x:3000,y:1000,z:30},
  {x:5000,y:1000,z:30},{x:5000,y:1000,z:500,furnitureId:'room'}
 ]};
 const wired={...legacy,furniture:[sw,through,end],wireRoutes:[network]};
 const project=J.pack({...payload,current:wired,designs:[{name:'柜内段',work:wired}]});
 assert.equal(project.version,126);
 const restored=J.unpack(project);
 const disk=R.parse(JSON.parse(R.text({...next,v:126,work:{[plan.id]:wired},designs:[{name:'柜内段',planId:plan.id,work:wired}]})));
 assert.equal(disk.v,126);
 const cached=Cache.load({key:'huxing-design-v126',read:k=>k.endsWith('126')?JSON.stringify(disk):null,firstPlan:plan,restore:W.restore});
 for(const item of [restored.current,restored.designs[0].work,disk.work[plan.id],cached.work[plan.id],W.restore(W.restore(clone(wired),plan),plan)]){
  const [r]=item.wireRoutes;
  assert.deepEqual(r,network);
  const g=E.routeGeometry(r,model,[{...sw,cx:2600},{...through,cy:1111},end]);
  assert.equal(g.points[0].x,2650);
  assert.equal(g.points[2].y,1111);
  assert(g.path.includes(g.points[2]));
  assert.equal(g.unresolved,false);
  assert(E.routeGeometry(r,model,[sw,{...through,networkPort:false},end]).unresolved);
  assert(E.routeGeometry(r,model,[through,end]).unresolved);
 }
 const bad=clone(network);
 for(const jack of [0,9,2.5,'3']){
  bad.points[0].jack=jack;
  assert.throws(()=>E.validateRoutes([bad]),/网口编号/);
 }
 assert.throws(()=>E.validateRoutes([network,{...network,id:'duplicate'}]),/重复占用/);
 const second=clone(network);second.id='fourth';second.points[0].jack=3;
 E.validateRoutes([network,second]);
}
