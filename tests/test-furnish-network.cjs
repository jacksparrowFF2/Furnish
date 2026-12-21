'use strict';
const assert=require('node:assert/strict');
const {planner,hash,topology,ends}=require('../skills/operations/furnish-network/scripts/planner.cjs');
const {run}=require('../skills/operations/furnish-network/scripts/network.cjs');
const plan=planner(require('node:path').resolve(__dirname,'..'));
const a={id:'device',offset:[10,0,0]},b=[2000,1200,400];
const links=[{id:'wan',from:'ont.lan',to:'router.wan',by:'ont',rules:{
 local:{mode:'patch',a,b,via:[[1500,1000]]},
 far:{mode:'floor',z:30,a:{id:'panel'},b:{id:'box'},laneX:1200,bend:100}
}}];
const profile={version:1,planId:'p1',designId:'design',links,topologyHash:hash(topology(links)),devices:{
 ont:{id:'device',sites:{local:{min:[0,0,0],max:[1800,2000,500]},far:{min:[2000,0,0],max:[3000,2000,500]}}}
}};
const saved={mode:'saved',pending:false};
const snapshot={plan:{id:'p1'},activeDesign:{id:'design'},revision:'one',save:saved,work:{
 furniture:[{type:'block',id:'device',cx:800,cy:800,w:100,h:100,d:100,rot:0,mountHeight:50}],
 wireRoutes:[{id:'wan',name:'WAN',kind:'network',points:[{x:810,y:800,z:100},{x:2000,y:1200,z:400}]},
 {id:'power',name:'AC',kind:'power',points:[{x:50,y:100,z:100},{x:200,y:1200,z:400}]}]
}};
async function test(){
 const initial=plan(snapshot,profile);
 assert.equal(initial.summary.updates.length,1);
 assert.deepEqual(initial.expected[1],snapshot.work.wireRoutes[1]);
 assert.throws(()=>topology([...links,{...links[0],id:'duplicate'}]),/重复/);
 assert.throws(()=>topology([{...links[0],spare:true}]),/备用/);
 assert.throws(()=>plan(snapshot,{...profile,links:[{...links[0],to:'router.lan'}]}),/拓扑/);
 assert.throws(()=>plan(snapshot,{...profile,designId:'other'}),/方案/);
 const mixed=structuredClone(snapshot);
 mixed.work.wireRoutes[0].points[0].furnitureId='panel';
 assert.throws(()=>plan(mixed,profile),/未登记/);
 const ready=structuredClone(snapshot);
 ready.work.wireRoutes=initial.expected;
 const moved=structuredClone(ready);
 moved.revision='two';
 const f=moved.work.furniture[0];
 f.rot=90;f.flip=true;f.mountHeight+=50;
 assert.throws(()=>plan(moved,profile),/未登记/);
 const registered={...profile,lastEnds:{wan:ends(initial.expected[0])}};
 const result=plan(moved,registered);
 assert.deepEqual(result.summary.rows[0].start,{x:800,y:790,z:150});
 f.cx=1900;assert.throws(()=>plan(moved,registered),/唯一安装区/);
 f.cx=2100;assert.throws(()=>plan(moved,registered),/找不到设备/);
 f.cx=800;
 let state=ready,writes=0;
 async function call(name,args){
  if(name==='get_current_plan')return state;
  if(name==='get_wire_routes'){state=moved;return {revision:state.revision};}
  assert.equal(name,'update_wire_routes');assert.equal(args.revision,state.revision);
  assert.ok(args.requestId);assert.deepEqual(args.updates,result.summary.updates);
  writes++;
  state={...state,work:{...state.work,wireRoutes:result.expected},revision:'three'};
  return {applied:true,persisted:true,revision:state.revision};
 }
 const token=(await run(call,plan,profile,'preview')).preview;
 const edited=structuredClone(profile);
 edited.links[0].rules.far.laneX+=20;
 await assert.rejects(run(call,plan,edited,'follow',token),/不匹配/);
 await assert.rejects(run(call,plan,profile,'apply','old'),/不匹配/);
 assert.equal((await run(call,plan,profile,'apply',token)).changed,0);
 assert.equal(writes,0);
 assert.equal((await run(call,plan,profile,'follow',token,8)).changed,1);
 assert.equal(writes,1);
 state=moved;
 await assert.rejects(run(async(name,args)=>name==='update_wire_routes'?{applied:true,persisted:false}:call(name,args),
  plan,registered,'apply',result.summary.preview),/persisted=false/);
 assert.equal((await run(call,plan,registered,'apply',result.summary.preview)).changed,1);
 assert.equal(writes,2);
 console.log('furnish-network OK');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
