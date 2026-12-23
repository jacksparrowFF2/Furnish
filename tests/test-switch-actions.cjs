'use strict';
const assert=require('node:assert/strict');
const Products=require('../src/core/product-rules.js');
const Electrical=require('../src/core/electrical-core.js');
const Project=require('../src/core/project-core.js');
const Repository=require('../src/core/repository-core.js');
const WorkspaceCache=require('../src/io/workspace-cache.js');
const Design=require('../src/core/design-core.js');
const Ceiling=require('../src/core/ceiling-core.js');
const plan=require('../src/data/plans.js')[0];
const Work=require('../src/core/work-state.js').create({
 makeId:()=> 'fixture',colorFor:()=> '#fff',materials:require('../src/data/catalog.js').materials
});

const panel={id:'switch',type:'panel_bull_g12',panelVariant:'xiaomi-2pro-2-white',name:'书房开关',w:86,d:5,h:86,cx:400,cy:500,rot:0,mountHeight:1057,color:'#fff'};
const lamp={id:'lamp',type:'surface_light',name:'顶灯',w:400,d:400,h:50,cx:500,cy:600,rot:0,mountHeight:2500,color:'#fff'};
const curtain={id:'curtain',type:'curtain_mijia_3_pro',name:'布帘',w:2400,d:100,h:2400,cx:600,cy:700,rot:0,mountHeight:0,color:'#ccc',curtainOpen:0};
assert.equal(Electrical.actionTargetLabel({type:'ceiling_light_mijia_d40',brand:'小米/米家',name:'主卧睡眠区 · 米家吸顶灯 D40'},['主卧']),'睡眠区吸顶灯');
assert.equal(Electrical.actionTargetLabel({type:'curtain_mijia_3_pro_sheer',brand:'米家',name:'主卧飘窗 · 米家智能窗帘 3 Pro · 暖白纱帘'},['主卧']),'飘窗纱帘');
assert.equal(Electrical.actionTargetLabel({...lamp,name:'镜前补光 · 规划占位'}),'镜前补光');
assert.equal(Electrical.actionTargetLabel({type:'panel_light_300x600',name:'厨房平板灯 · 300×600 · 24W'},['厨房']),'主灯');
assert.equal(Electrical.actionTargetLabel({type:'panel_light_300x600',name:'厨房备餐平板灯 · 300×600 · 24W'},['厨房']),'备餐平板灯');
{
 const source={...panel,panelActions:[{key:0,gesture:'press',action:'toggle',targetId:lamp.id}]};
 const other={...source,id:'other',panelVariant:'xiaomi-wireless-2-white',rot:90,cx:800};
 const third={...source,id:'third',panelVariant:'switch1-single',rot:270,cx:900};
 assert.deepEqual([source,other,third].map(f=>Electrical.switchType(Products.panelSpec(f))),['零火智能','无线智能','常规']);
 const items=[source,other,third,lamp],before=JSON.stringify(items);
 const pairs=Electrical.controlPairs({furniture:items});
 assert.deepEqual(pairs.shared.get(source.id).get(other.id),new Set([lamp.id]));
 assert.deepEqual([...pairs.links.get(source.id).keys()],[other.id,third.id]);
 assert.equal(pairs.links.get(source.id).get(other.id).size,0);
 assert.equal(JSON.stringify(items),before);
 assert.equal(Electrical.controlPairs(items.slice(0,-1)).links.size,0);
 assert.equal(Electrical.controlPairs([source,{...other,panelActions:[]},lamp]).links.size,0);
 const covering=f=>({...f,panelActions:[{key:0,gesture:'press',targetId:curtain.id,action:'open'}]});
 assert.equal(Electrical.controlPairs([covering(source),covering(other),curtain]).links.size,0);
}
const bindings=[
 {key:0,gesture:'press',targetId:lamp.id,action:'toggle'},
 {key:0,gesture:'press',targetId:curtain.id,action:'open'},
 {key:1,gesture:'double',targetId:lamp.id,action:'off'},
 {key:1,gesture:'hold',targetId:curtain.id,action:'close'}
];
const configured={...panel,panelActions:Products.validateField(panel,'panelActions',bindings)};
{
 const far={...lamp,id:'far',cx:2200},other={...panel,id:'other',panelActions:[bindings[1]]};
 const source={...configured,panelActions:[{...bindings[0],targetId:'far'},...bindings,
  {...bindings[0],gesture:'hold',action:'off'},{...bindings[2],targetId:'missing'}]};
 const work={furniture:[source,other,curtain,far,lamp]};
 const summary=visible=>Electrical.lightingControls(work,[],visible).routes.map(r=>[r.source.id,r.key,...r.stops.map(t=>t.id)]);
 assert.deepEqual(summary(),[['switch',0,'lamp','far'],['switch',1,'lamp']]);
 assert.deepEqual(summary(f=>f!==lamp),[['switch',0,'far']]);
 assert.deepEqual(summary(f=>f!==source),[]);
 const colors=visible=>Electrical.lightingControls(work,[],visible).routes.map(r=>r.control);
 assert.deepEqual(colors(),['smart','smart'],'all keys use their source switch type');
 const peer={...panel,id:'peer',panelVariant:'switch1-double',panelActions:[bindings[0]]};
 work.furniture.push(peer);
 assert.deepEqual(colors(),['smart','smart','conventional']);
 const wireless={...panel,id:'wireless',panelVariant:'xiaomi-wireless-2-white',panelActions:[bindings[0]]};
 const routes=Electrical.lightingControls({furniture:[...work.furniture,wireless]},[]).routes;
 assert.deepEqual(routes.map(r=>[r.source.id,r.reserveNeutral]),[
  ['switch',true],['switch',true],['peer',false],['wireless',false]
 ],'neutral reminder follows the powered smart panel, even when the same light is shared');
 assert.deepEqual(colors(f=>f!==peer),['smart','smart']);
 assert.deepEqual(colors(f=>f!==lamp),['smart']);
 assert.deepEqual(colors(f=>f!==source),['conventional']);
 peer.panelVariant='switch1-single';
 assert.deepEqual(Electrical.lightingControls({furniture:[peer,lamp]},[]).routes.map(r=>r.control),['conventional']);
 assert.deepEqual(Electrical.lightingControls(work,[]).routes[0].stops.map(t=>t.id),['lamp','far']);
}
assert.deepEqual(Products.panelKeys(panel).map(key=>key.label),['左键','右键']);
assert.equal(Products.panelKeys({...panel,panelVariant:'switch1-single'})[0].gestures.length,1);
assert(!Products.supports({...panel,panelVariant:'net6'},'panelActions'));
for(const entries of [[{...bindings[0],key:2}],[{...bindings[0],targetId:panel.id}],[bindings[0],bindings[0]]]){
 assert.throws(()=>Products.validateField(panel,'panelActions',entries));
}
assert.deepEqual(Products.editPanelVariant(configured,'xiaomi-2pro-2-grey').panelActions,bindings);
assert.deepEqual(Products.editPanelVariant(configured,'switch1-single').panelActions,bindings.slice(0,2));
assert.equal(Products.editPanelVariant(configured,'net6').panelActions,undefined);
assert.deepEqual(Products.editPanelVariant(panel,'xiaomi-2pro-2-grey').panelActions,undefined);

const work={...Work.fresh(plan),furniture:[configured,lamp,curtain]},before=structuredClone(work);
const simulated=new Map(),press=(key,gesture,furniture=work.furniture)=>Electrical.testPanelActions(configured,key,gesture,furniture,simulated);
assert.deepEqual(press(0,'press').map(r=>[r.status,r.value]),[['light',true],['covering',true]]);
assert.deepEqual(press(0,'press').map(r=>r.value),[false,true]);
assert.deepEqual(press(1,'hold').map(r=>r.value),[false]);
assert.equal(press(1,'double',[configured,curtain])[0].status,'unavailable');
assert.deepEqual(work,before);
{
 const lights=[lamp,{...lamp,id:'lamp-two'},{...lamp,id:'lamp-three'}];
 const group=lights.map(target=>({key:1,gesture:'press',targetId:target.id,action:'toggle'}));
 const other={...lamp,id:'other-lamp'};
 const mixedActions=[...group,{key:1,gesture:'press',targetId:other.id,action:'off'},
  {key:1,gesture:'press',targetId:curtain.id,action:'toggle'}];
 const preview=new Map([[lamp.id,true],[other.id,true]]);
 const press=()=>Electrical.testPanelActions(panel,1,'press',[...lights,other,curtain],preview,false,mixedActions).map(r=>r.value);
 assert.deepEqual(press(),[true,true,true,false,true]);
 assert.deepEqual(press(),[false,false,false,false,false]);
 assert.deepEqual(press(),[true,true,true,false,true]);
}
{
 const cloth={...curtain,curtainOpen:1,curtainRightOpen:.5};
 const sheer={...curtain,id:'sheer',type:'curtain_mijia_3_pro_sheer',curtainOpen:1};
 const group=[cloth,sheer].map(target=>({key:1,gesture:'press',targetId:target.id,action:'toggle'}));
 const targets=[panel,cloth,sheer],states=new Map();
 const pressGroup=()=>Electrical.testPanelActions(panel,1,'press',targets,states,false,group).map(r=>r.value);
 assert.deepEqual(pressGroup(),[true,true]);
 assert.deepEqual(pressGroup(),[false,false]);
 states.set(sheer.id,true);
 assert.deepEqual(pressGroup(),[true,true]);
}
const payload={planId:plan.id,current:work,designs:[{name:'备选',work:structuredClone(work)}],catalog:[]};
const packed=Project.pack(payload);
assert.equal(packed.version,Products.panelActions.formatVersion);
assert.deepEqual(Project.unpack(packed),payload);
assert.deepEqual(Work.restore(Project.unpack(packed).current,plan).furniture[0].panelActions,bindings);
const cache={v:112,planId:plan.id,work:{[plan.id]:work},designs:[]};
assert.deepEqual(WorkspaceCache.load({read:key=>key==='huxing-design-v112'?JSON.stringify(cache):null,firstPlan:plan,key:'huxing-design-v112'}).work[plan.id].furniture[0].panelActions,bindings);
const stored=JSON.parse(Repository.text(Repository.validate(cache)));
assert.equal(stored.version,112);
assert.deepEqual(Repository.parse(stored).work[plan.id].furniture[0].panelActions,bindings);
{
 const zebra={...curtain,type:'blind_zebra',name:'北窗斑马帘',d:75,h:1452,mountHeight:845};
 const venetian={...zebra,type:'blind_venetian',name:'北窗百叶帘',d:65,blindAngle:85};
 const planned={...panel,panelActions:[{key:1,gesture:'press',targetId:zebra.id,action:'cycle'}]};
 assert(!Object.hasOwn(Products.initial(venetian),'coveringMotorized'));
 assert(!Products.panelActionTarget(venetian));
 assert.throws(()=>Products.validateField(venetian,'coveringMotorized','true'));
 assert.throws(()=>Products.validate({...zebra,coveringMotorized:true}));
 const press=(f,states,now)=>Electrical.testPanelActions(planned,1,'press',[planned,f],states,false,planned.panelActions,now)[0];
 const states=new Map();
 assert.equal(press(zebra,states,0).status,'unavailable');
 assert.equal(states.size,0);
 const replaced=Design.replaceFurniture(zebra,{...venetian,id:undefined,coveringMotorized:true},{anchor:'center'});
 assert.equal(replaced.id,zebra.id);
 assert.equal(Products.panelActionTarget(replaced),'covering');
 assert.deepEqual(Products.coveringLayout(replaced),Products.coveringLayout({...replaced,coveringMotorized:false}));
 assert.equal(press(replaced,states,0).command,'open');
 assert.equal(press(replaced,states,1500).command,'stop');
 assert.deepEqual(states.get(zebra.id).levels,[.375]);
 assert.equal(press(replaced,states,2000).command,'close');
 assert.equal(press({...replaced,coveringMotorized:false},states,2100).status,'unavailable');
 assert.equal(Design.replaceFurniture(replaced,venetian).coveringMotorized,true);
 assert.equal(Design.replaceFurniture(replaced,zebra).coveringMotorized,undefined);
 const motorWork={...work,furniture:[planned,replaced]},motorPayload={...payload,current:motorWork};
 const version=Products.fields.coveringMotorized.formatVersion;
 assert.equal(Project.pack({...payload,current:{...motorWork,furniture:[planned,zebra]}}).version,113);
 assert.equal(Project.pack({...payload,designs:[{name:'电动百叶',work:motorWork}]}).version,version);
 const roundtrip=Project.pack(motorPayload);
 assert.equal(roundtrip.version,version);
 const restored=Work.restore(Project.unpack(roundtrip).current,plan);
 assert.equal(restored.furniture[1].coveringMotorized,true);
 assert.equal(restored.furniture[0].panelActions[0].targetId,zebra.id);
 const previousCache={...cache,v:113},motorCache={...cache,v:version,work:{[plan.id]:motorWork}};
 const file=JSON.parse(Repository.text(Repository.validate(motorCache)));
 assert.equal(file.version,version);
 assert.equal(Repository.parse(file).work[plan.id].furniture[1].coveringMotorized,true);
 const read=key=>key==='huxing-design-v113'?JSON.stringify(previousCache):null;
 assert.deepEqual(WorkspaceCache.load({read,firstPlan:plan,key:'huxing-design-v'+version}),previousCache);
 assert.deepEqual(WorkspaceCache.load({read:key=>key==='huxing-design-v'+version?JSON.stringify(motorCache):read(key),firstPlan:plan,key:'huxing-design-v'+version}),JSON.parse(JSON.stringify(motorCache)));
}
{
 const cloth={...curtain,curtainRightOpen:.6};
 const sheer={...curtain,id:'sheer',type:'curtain_mijia_3_pro_sheer'};
 const cycle=[cloth,sheer].map(target=>({key:1,gesture:'press',targetId:target.id,action:'cycle'}));
 const legacy=cycle.map(entry=>({...entry,key:0,action:'toggle'}));
 const actions=Products.validateField(panel,'panelActions',[...cycle,...legacy]);
 const switchWithCycle={...panel,panelActions:actions};
 const targets=[switchWithCycle,cloth,sheer],states=new Map();
 const pressAt=(now,key=1)=>Electrical.testPanelActions(switchWithCycle,key,'press',targets,states,false,actions,now);
 const commands=now=>pressAt(now).map(r=>r.command);
 assert(!Products.panelTargetActions(lamp).includes('cycle'));
 assert.deepEqual(commands(0),['open','open']);
 assert.deepEqual(commands(1000),['stop','stop']);
 assert.deepEqual(states.get(cloth.id).levels,[.25,.85]);
 assert.deepEqual(states.get(sheer.id).levels,[.25,.25]);
 assert.deepEqual(commands(2000),['close','close']);
 assert.deepEqual(commands(2100),['stop','stop']);
 assert.deepEqual(commands(2200),['open','open']);
 assert.deepEqual(commands(7000),['close','close']);
 assert.deepEqual(pressAt(7100,0).map(r=>r.value),[true,true]);
 assert.deepEqual(commands(7200),['close','close']);
 const cycleWork={...work,furniture:targets},cyclePayload={...payload,current:cycleWork};
 const cycleProject=Project.pack(cyclePayload);
 assert.equal(cycleProject.version,Products.panelActions.cycleFormatVersion);
 assert.equal(Project.pack({...payload,designs:[{name:'循环',work:cycleWork}]}).version,cycleProject.version);
 assert.deepEqual(Work.restore(Project.unpack(cycleProject).current,plan).furniture[0].panelActions,actions);
 const cycleCache={...cache,v:113,work:{[plan.id]:cycleWork}};
 const cycleRecord=JSON.parse(Repository.text(Repository.validate(cycleCache)));
 assert.equal(cycleRecord.version,113);
 assert.deepEqual(Repository.parse(cycleRecord).work[plan.id].furniture[0].panelActions,actions);
 const read=key=>key==='huxing-design-v112'?JSON.stringify(cache):null;
 assert.deepEqual(WorkspaceCache.load({read,firstPlan:plan,key:'huxing-design-v113'}),cache);
 assert.deepEqual(WorkspaceCache.load({read:key=>key==='huxing-design-v113'?JSON.stringify(cycleCache):read(key),firstPlan:plan,key:'huxing-design-v113'}),cycleCache);
}
const swapped={...configured};
{
 const roomId=plan.rooms[0].id;
 const housing={id:'profile',roomId,kind:'profile',name:'客厅吊顶 · 上发光型材',height:2550,path:{a:[100,100],b:[1400,100],normal:[0,1]},section:Ceiling.sectionPreset('up')[1].section};
 const stripId='ceiling-light:'+housing.id;
 const targetPlan=[{id:roomId,name:'客餐厅',poly:[[0,0],[1500,0],[1500,1500],[0,1500]]}];
 const stripBindings=[{key:0,gesture:'press',targetId:stripId,action:'toggle'}];
 const first={...panel,panelActions:stripBindings},second={...first,id:'second-switch'};
 const unlit={...housing,id:'unlit',section:{...housing.section,light:undefined}};
 const layout={...work,furniture:[first,second,lamp],ceilings:{version:1,items:[housing,unlit]}};
 const strips=Electrical.panelActionTargets(layout,targetPlan).filter(t=>!layout.furniture.some(f=>f.id===t.id));
 assert.equal(strips.length,1);
 const [resolved]=strips;
 const controls=Electrical.lightingControls(layout,targetPlan);
 const strip=controls.lights.find(t=>t.id===stripId);
 const [[start,end]]=strip.stripLines;
 assert.deepEqual(start,[100,100+housing.section.light.u]);
 assert.deepEqual(end,[1400,start[1]]);
 for(const path of Electrical.lightingPaths(controls)){
  const [x,y]=path.split(' ').slice(-2).map(Number);
  assert(x>=100&&x<=1400);
  assert.equal(y,start[1]);
 }
 assert.deepEqual([resolved.id,resolved.label,resolved.room.id,resolved.actions],[stripId,'客厅灯带',roomId,['toggle','on','off']]);
 const preview=new Map();
 const press=f=>Electrical.testPanelActions(f,0,'press',layout,preview,false)[0];
 assert.equal(press(first).value,true);
 assert.equal(press(second).value,false);
 assert.equal(press(second).target,housing);
 assert.equal(Electrical.testPanelActions(first,0,'press',{...layout,ceilings:undefined},preview)[0].status,'unavailable');
 const restored=Project.unpack(Project.pack({...payload,current:layout})).current;
 assert.deepEqual(restored.furniture[0].panelActions,stripBindings);
 assert.equal(Electrical.testPanelActions(restored.furniture[0],0,'press',restored,new Map())[0].value,true);
}
Products.applyPanelEdit(swapped,Products.editPanelVariant(swapped,'net6'));
assert(!Object.hasOwn(swapped,'panelActions'));
let copyId=0;
const copy=items=>Design.pasteFurniture({items,cx:400,cy:500},{x:1000,y:1500},{x:-3000,y:-3000,w:10000,h:10000},()=>`copy-${++copyId}`).items;
assert.equal(copy([configured])[0].panelActions[0].targetId,lamp.id);
const [switchCopy,lampCopy]=copy([configured,lamp]);
assert.equal(switchCopy.panelActions[0].targetId,lampCopy.id);
assert.equal(switchCopy.panelActions[1].targetId,curtain.id);
console.log('switch actions: variants, validation, shared preview, missing targets and saved project/cache round trips passed');

{
 const feed=targetId=>({key:0,gesture:'press',action:'supply',targetId});
 const master={...panel,id:'master',panelVariant:'switch1-single',panelActions:[feed('branch')]};
 const branch={...master,id:'branch',panelActions:[feed('child')]};
 const child={...master,id:'child',panelActions:[{...feed(lamp.id),action:'toggle'}]};
 const furniture=[master,branch,child,lamp],layout={...work,furniture};
 const parents=Electrical.supplyParents(furniture),states=new Map();
 const press=f=>Electrical.testPanelActions(f,0,'press',layout,states)[0];
 const light=()=>Electrical.supplyLights(layout,parents,states,false).get(lamp.id);
 assert.equal(press(child).value,true);
 assert.equal(press(master).value,false);
 assert.equal(light(),false);
 assert.equal(press(branch).status,'unpowered');
 assert.equal(press(child).status,'unpowered');
 assert.equal(press(master).value,true);
 assert.equal(light(),true);
 press(branch);press(master);press(master);
 assert.equal(press(child).status,'unpowered');
 assert.equal(light(),false);
 assert.throws(()=>Project.validateWork({...layout,furniture:[master,branch,{...child,panelActions:[feed(master.id)]}]}),/循环/);
 assert.throws(()=>Electrical.supplyParents([...furniture,{...master,id:'second'}]),/一个上级/);
 assert.throws(()=>Electrical.supplyParents([master,lamp]),/有线开关/);
 assert.throws(()=>Electrical.supplyParents([master,{...branch,panelVariant:'xiaomi-wireless-2-white'}]),/有线开关/);
 assert.equal(copy([master])[0].panelActions,undefined);
 const copied=copy(furniture);
 assert.equal(copied[0].panelActions[0].targetId,copied[1].id);
 const packed=Project.pack({...payload,current:layout});
 assert.equal(packed.version,128);
 assert.equal(Project.pack({...payload,designs:[{name:'串级',work:layout}]}).version,128);
 assert.deepEqual(Work.restore(Project.unpack(packed).current,plan).furniture[0].panelActions,master.panelActions);
 const saved={...cache,v:128,work:{[plan.id]:layout}};
 const record=JSON.parse(Repository.text(Repository.validate(saved)));
 assert.equal(record.version,128);
 assert.deepEqual(Repository.parse(record).work[plan.id].furniture[0].panelActions,master.panelActions);
 assert.deepEqual(WorkspaceCache.load({read:k=>k==='huxing-design-v128'?JSON.stringify(saved):null,key:'huxing-design-v128'}).work[plan.id].furniture[0].panelActions,master.panelActions);
}
