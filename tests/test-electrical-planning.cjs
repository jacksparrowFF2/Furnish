'use strict';
const assert=require('node:assert/strict'),E=require('../src/core/electrical-core.js'),P=require('../src/core/product-rules.js'),G=require('../src/core/layout-geometry.js'),B=require('../src/core/cabinet-builder-core.js'),J=require('../src/core/project-core.js');
const panel={id:'p',name:'插座',color:'#fff',type:'panel_bull_g12',w:86,d:10,h:86,cx:0,cy:0,rot:0,mountHeight:500,panelVariant:'socket5-diagonal'};
const cabinet={id:'c',name:'柜体',color:'#fff',type:'cabinet',w:1000,d:600,h:1000,cx:2000,cy:2000,rot:0,mountHeight:0,cabinet:{version:2,boxes:[{id:'box1',w:1000,d:600,h:1000,thickness:18,backThickness:18,bottom:true,components:[]}]}};
const clone=v=>structuredClone(v),work={furniture:[cabinet,panel],rooms:{},measures:[],notes:[]},edit=fn=>{const next=clone(work);fn(next);return next;};
assert(E.panel(panel));assert(!E.panel(cabinet));E.assertEditable(work,{...work,scene3d:{night:true,hour:18}});
E.assertEditable(work,edit(w=>Object.assign(w.furniture[1],{cx:42,mountHeight:1300,panelVariant:'switch1-single'})));
for(const fn of [w=>w.furniture[0].cx++,w=>w.furniture[0].w++,w=>w.furniture[0].rot=90,w=>w.furniture[0].mountHeight=50,w=>w.furniture[0].cabinet.boxes[0].thickness=20,w=>w.furniture.shift(),w=>w.furniture.push({...cabinet,id:'new'}),w=>w.rooms.a={},w=>w.measures.push({a:{x:0,y:0},b:{x:1,y:1}}),w=>w.furniture[1].groupId='mixed'])assert.throws(()=>E.assertEditable(work,edit(fn)));
const door=B.add(cabinet,'multiDoor',{boxId:'box1'}).furniture;
const opened=B.setOpening(door,true);E.assertEditable({...work,furniture:[door,panel]},{...work,furniture:[opened,panel]});
assert.throws(()=>E.assertEditable({...work,furniture:[door,panel]},{...work,furniture:[{...opened,cx:2001},panel]}));
for(const rot of [0,37,90])for(const flip of [false,true]){
 const c={...cabinet,rot,flip},w={...work,furniture:[c,panel]},faces=E.surfaces({walls:[]},w,panel).filter(s=>s.label.includes('侧板'));assert.equal(faces.length,4);
 for(const s of faces){const p=E.place(panel,s,s.length/2),hit=E.nearest(p,[s],.001);assert(hit);assert(Math.abs(hit.offset-s.length/2)<1e-6);assert(!G.volumeOverlap(p,c,null,w.furniture),'touching the side face must not penetrate a production board');assert.throws(()=>E.place(panel,s,42.9));}
 assert.equal(E.surfaces({walls:[]},w,{...panel,mountHeight:1001}).length,0,'no cabinet face above its production height');
 assert.equal(E.surfaces({walls:[]},w,{...panel,mountHeight:950}).length,0,'full panel height must fit');
}
const floors={walls:[],furnitureDatum:'finished-floor',rooms:[{id:'low',poly:[[0,0],[1000,0],[1000,3000],[0,3000]]},{id:'high',poly:[[1000,0],[3000,0],[3000,3000],[1000,3000]]}],floorFinish:{areas:{low:{id:'low',finishedZ:0},high:{id:'high',finishedZ:600}}}};
const low={...panel,cx:500,cy:2000,mountHeight:100},high={...low,cx:2000};assert.equal(E.surfaces(floors,work,low).length,0);assert(E.surfaces(floors,work,high).length>0,'moving across floor datums invalidates the face cache');
const unknown=clone(floors);delete unknown.floorFinish.areas.high.finishedZ;assert.equal(E.surfaces(unknown,work,high).length,0,'unknown floor height must not invent a cabinet mounting face');
const faces=E.surfaces({walls:[[0,0,1000,200]]},work,panel);assert.equal(faces.filter(s=>s.kind==='wall').length,4);
{
 const rect=(x,y,X,Y)=>[[x,y],[X,y],[X,Y],[x,Y]];
 const plan={walls:[[1000,0,1100,1000]],rooms:[{id:'home',poly:rect(0,0,1000,1000)},{id:'other',poly:rect(1100,0,2000,1000)}]};
 const source={...panel,cx:995,cy:50,rot:90},copy=(items=[source],f=source,p=plan)=>E.nearbyPanelCopy(f,p,{furniture:items});
 assert.equal(E.roomFor(plan.rooms,source.cx+300,source.cy+300).id,'other','generic duplication crosses the wall');
 assert.deepEqual(copy(),{...source,cy:140},'same mounting face with 4 mm edge gap');
 const neighbor={...source,id:'peer',cy:140,locked:true};
 assert.deepEqual(copy([source,neighbor]),{...source,cy:230},'extend an occupied row without moving its members');
 const close={...source,id:'close',cy:227},clear=copy([source,close]);
 assert(clear&&(Math.abs(close.cx-clear.cx)>=source.d||Math.abs(close.cy-clear.cy)>=90),'avoid slipping a new panel into a 1 mm gap');
 assert.deepEqual(copy([{...source,cy:950}],{...source,cy:950}),{...source,cy:860},'reverse direction at the end of the face');
 const narrow={walls:[[1000,0,1100,100]],rooms:[{id:'small',poly:rect(900,0,1000,100)}]},center={...source,cy:50};
 assert.deepEqual(copy([center],center,narrow),{...center,cx:942},'use a nearby position in the same room when both sides are blocked');
 assert.equal(copy([center],center,{...narrow,rooms:[{id:'tight',poly:rect(990,0,1000,100)}]}),null,'no room for a safe copy');
 const c={...cabinet,rot:37,flip:true},cabinetPlan={walls:[],rooms:[{id:'room',poly:rect(0,0,4000,4000)}]};
 const side=E.surfaces(cabinetPlan,{furniture:[c]},panel).find(s=>s.label.includes('侧板'));
 const attached=E.place(panel,side,side.length/2),next=copy([attached,c],attached,cabinetPlan);
 assert(next&&E.nearest(next,[side],1e-6),'copy stays mounted on a rotated and mirrored cabinet');
 assert(Math.abs(Math.hypot(attached.cx-next.cx,attached.cy-next.cy)-90)<1e-6);
 const rail={...source,type:'track_socket_bull_gb50k',w:500,d:36,h:94,cx:982,cy:300};
 const longer={walls:[[1000,0,1100,1500]],rooms:[{id:'home',poly:rect(0,0,1000,1500)}]};
 assert.deepEqual(copy([rail],rail,longer),{...rail,cy:804},'use the actual width of the track socket');
}
{
 const plan={walls:[[0,0,1000,200,'low']],wallFinish:{solids:[{rect:[0,200,1000,215],bottom:0,top:1000}]}};
 const f={...panel,cx:500,cy:232,rot:90},items=[f];
 const faces=E.surfaces(plan,{furniture:items},f);
 assert.equal(E.nearest(f,faces,30),null,'same-orientation lookup must not report an existing attachment');
 const hit=E.snapMount(f,faces,12,plan,items);
 assert.deepEqual([hit.position.cx,hit.position.cy,hit.position.rot],[500,220,0]);
 assert.equal(E.snapMount(f,faces,11.99,plan,items),null);
 assert.equal(E.snapMount({...f,cx:10},faces,20,plan,items),null,'no overhang along the face');
 assert.equal(E.snapMount({...f,cy:195},faces,30,plan,items),null,'no attraction through the wall or finish');
 assert.equal(E.surfaces(plan,{furniture:items},{...f,mountHeight:950}).length,0,'no wall face beyond the full mounting height');
 const rotated={...cabinet,rot:37,flip:true},cabinetPlan={walls:[]},cabinetWork={furniture:[rotated,f]};
 const sides=E.surfaces(cabinetPlan,cabinetWork,f).filter(s=>s.label.includes('侧板'));
 for(const side of sides){
  const expected=E.place(f,side,side.length/2),raw={...f,cx:expected.cx+side.normal[0]*10,cy:expected.cy+side.normal[1]*10};
  const snap=E.snapMount(raw,sides,12,cabinetPlan,cabinetWork.furniture);
  assert(snap,'both sides of the rotated, mirrored board are usable');
  assert(Math.hypot(snap.position.cx-expected.cx,snap.position.cy-expected.cy)<1e-6);
  assert.equal(snap.position.rot,expected.rot);
 }
}
{
 const fixed={...panel,id:'switch',cx:410,cy:205,panelVariant:'switch2-double',panelActions:[{key:0,gesture:'press',targetId:'lamp',action:'toggle'}]};
 const rail={type:'track_socket_bull_gb50k',name:'轨道插座',w:500,d:36,h:94,color:'#555',frontClearance:0};
 const plan={walls:[[0,0,1200,200]]},beside={...panel,id:'peer',cx:500,cy:205};
 const next=E.replacePanel(fixed,panel,'xiaomi-2pro-2-white',plan,{furniture:[fixed,beside]});
 assert.deepEqual([next.id,next.name,next.cx,next.cy-next.d/2,next.mountHeight,next.rot,next.panelActions],
  [fixed.id,fixed.name,fixed.cx,200,fixed.mountHeight,fixed.rot,fixed.panelActions]);
 const replaced=E.replacePanel(fixed,rail,undefined,plan,{furniture:[fixed]});
 assert.deepEqual([replaced.id,replaced.name,replaced.type,replaced.w,replaced.cy-replaced.d/2,replaced.mountHeight,replaced.panelActions],
  [fixed.id,fixed.name,rail.type,500,200,fixed.mountHeight,undefined]);
 const back=E.replacePanel(replaced,panel,'socket4',plan,{furniture:[replaced]});
 assert.deepEqual([back.id,back.panelVariant,back.w,back.cy-back.d/2,back.mountHeight],[fixed.id,'socket4',86,200,fixed.mountHeight]);
 assert.throws(()=>E.replacePanel(fixed,rail,undefined,plan,{furniture:[fixed,beside]}),/重叠/);
 const edge={...fixed,cx:70};
 assert.throws(()=>E.replacePanel(edge,rail,undefined,plan,{furniture:[edge]}),/安装面/);
}
{
 const field={walls:[[0,0,1200,200]]};
 const place=(id,cx,options={})=>({...panel,id,cx,cy:205,...options});
 const fit=(before,after,plan=field,options)=>{
  const next={furniture:clone(after)};
  E.normalizePanelGaps({furniture:before},next,()=>plan,options);
  return next.furniture;
 };
 const anchor=place('anchor',200);
 for(const [raw,expected] of [[135,90],[136,136],[140,140],[86,90],[88,90],[90,90],[80,90]]){
  const peer=place('peer',200+raw);
  assert.deepEqual(fit([anchor],[anchor,peer]).map(f=>f.cx),[200,200+expected]);
 }
 const wider=place('wide',310,{w:120,d:20,cy:210});
 assert.equal(fit([anchor],[anchor,wider])[1].cx,307);
 for(const options of [{cy:208},{mountHeight:503},{rot:180},{type:'track_socket_bull_gb50k'}]){
  const peer=place('peer',310,options);
  assert.deepEqual(fit([anchor],[anchor,peer]),[anchor,peer]);
 }
 const left=place('left',200),center=place('center',310),right=place('right',425);
 const compact=fit([left,right],[left,center,right]);
 assert.deepEqual(compact.map(f=>f.cx),[200,290,380]);
 assert.deepEqual(fit(compact,compact),compact);
 assert.deepEqual(fit([left,right],[left,center,right],field,{locked:f=>f.id!=='center'}).map(f=>f.cx),[200,310,425]);
 assert.deepEqual(fit([left,right],[left,center,right],field,{locked:f=>f.id==='right'}).map(f=>f.cx),[245,335,425]);
 const overlap=place('move',1140),edge=place('edge',1100,{locked:true});
 assert.deepEqual(fit([edge],[edge,overlap]).map(f=>f.cx),[1100,1140],'cannot push a panel beyond its mounting face');
 const fixed={...anchor,locked:true},obstacle=place('upright',251,{rot:90}),incoming=place('incoming',333);
 assert.deepEqual(fit([fixed,obstacle],[fixed,obstacle,incoming]),[fixed,obstacle,incoming],'cannot create a collision with an out-of-row panel');
 const rotatedA=place('a',195,{cy:200,rot:90}),rotatedB=place('b',195,{cy:320,rot:90,flip:true});
 const moved=fit([rotatedA],[rotatedA,rotatedB],{walls:[[200,0,400,1200]]})[1];
 assert(Math.abs(moved.cx-195)<1e-7);
 assert(Math.abs(moved.cy-290)<1e-7);
 assert.deepEqual(fit([left,center],[{...left,name:'仅改名'},center]),[{...left,name:'仅改名'},center]);
}
assert.equal(E.points(work)[0].number,'E01');assert.equal(E.points(work)[0].center,543);
assert.equal(E.pointName(' E35 · N3：玄关入户三键 · N3 · 与通道端 E15 双控 '),'玄关入户三键 · 与通道端 E15 双控');
assert.equal(E.pointName('E35入户三键 · 公牛 G12 / 客厅 L90'),'入户三键 · 公牛 G12 / 客厅 L90');
assert.equal(E.pointName('E27灯头 / 16A'),'灯头 / 16A');
assert.equal(E.pointName('E27A 型号'),'E27A 型号');
assert.equal(E.displayName({...panel,name:'E35 · 玄关插座'}),'玄关插座');
assert.equal(E.displayName({...cabinet,name:'E35 · 玄关柜体'}),'E35 · 玄关柜体');
assert.equal(E.renamePoint('插座','E60 · 玄关充电'),'玄关充电');
assert.equal(E.renamePoint('N3 · 地脚灯','N4 · 夜间地脚灯'),'夜间地脚灯');
assert.equal(E.renamePoint('E35入户三键','入户三键'),'入户三键');
assert.equal(E.renamePoint('E35入户三键','E32 · Entry switches'),'Entry switches');
assert.equal(E.renamePoint('插座','B03 · 洗衣机电源'),'洗衣机电源');
assert.throws(()=>E.renamePoint('插座','E60 · N3'),/请输入用途／名称/);
assert.equal(E.purpose('E25 · 主卧普通床头柜电源 · 台灯及充电',['主卧']),'普通床头柜电源 · 台灯及充电');
assert.equal(E.purpose('N3 · 次卧下床落脚灯 · N3 · 独立感应',['次卧']),'下床落脚灯 · 独立感应');
assert.equal(E.purpose('E18 · 原独立进线 E1 · 次卧备用',['厨房']),'原独立进线 E1 · 次卧备用');
const switchPoint=(id,name,panelVariant='switch1-double')=>({...panel,id,name,panelVariant});
const wired=switchPoint('wired','E29 · 主卧阅读区灯 · 与门口 E67 有线双控');
const wiredPeer=switchPoint('outside','E67 · 走廊开关');
const smart=switchPoint('smart','E27 · 床头窗帘 · 与门口 E28 米家场景联动','xiaomi-2pro-3-white');
const smartPeer=switchPoint('door','E28 · 门口窗帘','xiaomi-2pro-2-white');
const switches=[panel,wired,smartPeer,smart,wiredPeer];
for(const order of [switches,[...switches].reverse()]){
 const pairs=E.controlPairs(order);
 assert.deepEqual(pairs.links.get(wired.id),new Map([[wiredPeer.id,new Set(['wired'])]]));
 assert.deepEqual(pairs.links.get(wiredPeer.id),new Map([[wired.id,new Set(['wired'])]]));
 assert.deepEqual(pairs.links.get(smart.id),new Map([[smartPeer.id,new Set(['mijia'])]]));
 assert.equal(pairs.references.get(smart.id).get('E28'),smartPeer.id);
}
{
 const at=(f,cx)=>({...f,cx,cy:2000});
 const outsideA=at({...panel,id:'outside-a'},4000),outsideB=at({...panel,id:'outside-b'},5000);
 const fixtures=[at(wired,500),at(wiredPeer,2000),outsideA,at(smart,600),outsideB,at(smartPeer,2200)];
 const summarize=furniture=>E.points({furniture},floors).map(({id,room,number})=>[id,room?.id,number]);
 assert.deepEqual(summarize(fixtures),[
  [smart.id,'low','A01'],[wired.id,'low','A02'],[smartPeer.id,'high','B01'],
  [wiredPeer.id,'high','B02'],[outsideA.id,undefined,'C01'],[outsideB.id,undefined,'C02']
 ]);
 assert.deepEqual(summarize([...fixtures].reverse()),summarize(fixtures));
 const pairs=E.controlPairs(fixtures,floors.rooms);
 const targetId=pairs.references.get(wired.id).get('E67');
 assert.equal(targetId,wiredPeer.id);
 assert.deepEqual(pairs.locations.get(targetId),{room:floors.rooms[1],number:'B02'});
 const moved=[at(wired,2500),...fixtures.slice(1)];
 assert.deepEqual(summarize(moved).slice(0,4),[
  [smart.id,'low','A01'],[wired.id,'high','B01'],[smartPeer.id,'high','B02'],[wiredPeer.id,'high','B03']
 ]);
 assert.equal(E.controlPairs(moved,floors.rooms).references.get(wired.id).get('E67'),targetId);
 for(const [index,prefix] of [[7,'H'],[8,'J'],[12,'N'],[13,'P'],[23,'Z'],[24,'AA'],[32,'AJ'],[37,'AP']]){
  const rooms=Array.from({length:index},(_,i)=>({id:'vacant'+i,poly:[]}));
  assert.equal(E.pointLocations([outsideA],rooms).get(outsideA.id).number,prefix+'01');
 }
 const emptyRooms=Array.from({length:25},(_,i)=>({id:'empty'+i,poly:[]}));
 const locations=E.pointLocations(fixtures,[...emptyRooms,...floors.rooms]);
 assert.deepEqual([wired.id,wiredPeer.id,outsideA.id].map(id=>locations.get(id).number),['AB02','AC02','AD01']);
}
{
 const room=floors.rooms[0];
 const at=(id,cx,mountHeight=500)=>({...panel,id,cx,cy:5,mountHeight});
 const entries=[at('far',910),at('right',195),at('upper',140,1200),at('left',100)];
 const sorted=['left','right','upper','far'];
 for(const poly of [room.poly,[...room.poly].reverse(),[...room.poly.slice(1),room.poly[0]]]){
  const plan={...floors,rooms:[{...room,poly}]};
  assert.deepEqual(E.points({furniture:entries},plan).map(row=>row.id),sorted);
  assert.deepEqual(E.points({furniture:entries.slice().reverse()},plan).map(row=>row.number),['A01','A02','A03','A04']);
 }
}
assert(!E.controlPairs([...switches,switchPoint('duplicate','E67 · 另一开关')]).links.has(wired.id));
assert(!E.controlPairs([wired,{...wiredPeer,name:'门口开关'}]).links.size);
const [migratedWired, migratedPeer]=E.migratePointNames(clone([wired,wiredPeer]));
const renamedPeer={...migratedPeer,name:E.renamePoint(migratedPeer.name,'E02 · 过道开关')};
assert.equal(E.pointName(renamedPeer.name),'过道开关');
assert.deepEqual(E.controlPairs([renamedPeer,migratedWired]).links.get(wired.id),new Map([[wiredPeer.id,new Set(['wired'])]]));
assert(!E.controlPairs([wired,{...wiredPeer,panelVariant:'socket5-diagonal'}]).links.size);
assert(!E.controlPairs([{...wired,name:'E29 · 不与 E67 双控'},wiredPeer]).links.size);
assert.deepEqual(E.controlPairs([smart,{...smartPeer,name:'E28 · 与 E27 两地控制'}]).links.get(smartPeer.id).get(smart.id),new Set(['mijia']));
assert.deepEqual(E.controlPairs([smart,{...smartPeer,name:'E28 · 与 E27 有线双控'}]).links.get(smartPeer.id).get(smart.id),new Set(['mijia','wired']));
for(const [description,methods] of [
 ['双控（电路）',['wired']],['双控(智能)',['mijia']],['无线联动',['mijia']],['双控',[]]
]){
 const source={...wired,name:'E29 · 与 E67 '+description};
 assert.deepEqual(E.controlPairs([source,wiredPeer]).links.get(wiredPeer.id).get(source.id),new Set(methods));
}
const plan=require('../src/data/plans.js')[0],W=require('../src/core/work-state.js').create({makeId:()=> 'fixture',colorFor:()=> '#fff',materials:require('../src/data/catalog.js').materials}),full={...W.fresh(plan),furniture:[cabinet,panel]},payload={planId:plan.id,current:full,designs:[{name:'插座布置',work:clone(full)}],catalog:[]};
assert.deepEqual(J.unpack(J.pack(payload)),payload);let restored=clone(full);for(let i=0;i<3;i++)restored=W.restore(clone(restored),plan);assert.deepEqual(restored.furniture,full.furniture);P.validate(panel);
const legacy={...full,furniture:[wired,wiredPeer,smart,smartPeer]};
const migrated=J.unpack(J.pack({...payload,current:legacy,designs:[{name:'双控旧方案',work:clone(legacy)}]}));
assert.deepEqual(migrated.current.furniture,migrated.designs[0].work.furniture);
assert(migrated.current.furniture.every(f=>!/^E\d/.test(f.name)));
assert(!migrated.current.furniture[0].name.includes('E67'));
assert.deepEqual(E.controlPairs(migrated.current.furniture).links,E.controlPairs(legacy.furniture).links);
assert.equal(J.pack(migrated).version,115);
assert.deepEqual(J.unpack(J.pack(migrated)),migrated);
assert.deepEqual(W.restore(clone(migrated.current),plan).furniture,migrated.current.furniture);
const ambiguous=E.migratePointNames(clone([wired,wiredPeer,switchPoint('duplicate','E67 · 另一开关')]));
assert(ambiguous[0].name.includes('E67'),'unresolved references retain their original evidence');
assert(!E.controlPairs(ambiguous).links.size);
let nextId=0;
const pasted=require('../src/core/design-core.js').pasteFurniture({items:migrated.current.furniture,cx:0,cy:0},{x:0,y:0},{x:-1000,y:-1000,w:10000,h:10000},()=> 'copy'+(++nextId)).items;
assert.deepEqual(pasted[0].panelLinks,[{targetId:pasted[1].id,methods:['wired']}]);
assert.throws(()=>P.validate({...wired,panelLinks:[{targetId:wired.id,methods:['wired']}]}),/双控关联无效/);
console.log('electrical planning: protected layout, opening exception, actual inner/outer board faces, rotated/mirrored contact, height limits and project round trip passed');
