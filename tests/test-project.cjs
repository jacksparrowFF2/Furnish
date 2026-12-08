const {rootPath}=require('./helpers/paths.cjs');
const assert=require('node:assert/strict'),fs=require('fs'),D=require('../src/io/dxf-import.js'),G=require('../src/core/floorplan-core.js'),P=require('../src/core/project-core.js');
const clone=v=>JSON.parse(JSON.stringify(v));let passed=0;const test=(n,fn)=>{fn();passed++;console.log('PASS '+n);};
const fixture=()=>{const parsed=D.parse(fs.readFileSync(rootPath('examples/sample-centerlines.dxf'),'utf8'));const draft=D.draft(parsed,{layers:['WALL_CENTER'],mmPerUnit:1,id:'custom_project',name:'测试'});draft.walls.forEach((w,i)=>w.kind=i===4?'n':'b');return draft;};
const work=()=>({architecture:{draft:fixture(),phase:'survey'},furniture:[],rooms:{},renovation:[]});
const design=()=>{const d=fixture();return {draft:clone(d),baseline:clone(d),phase:'design'};};
test('Survey preserves existing openings before structure confirmation',()=>{const a=work().architecture;a.draft.openings=[{id:'entry',wall:a.draft.walls[0].id,t:.25,length:900,kind:'door',side:1,entry:true}];assert.equal(P.architecture(a).phase,'survey');assert.equal(G.build(a.draft).doors.length,1);});
test('Old projects migrate to locked structures',()=>{const a=P.architecture({draft:fixture()});assert.equal(a.phase,'design');assert.deepEqual(a.baseline,a.draft);});
test('Design rejects changes to the confirmed original bearing structure',()=>{const a=design();a.draft.walls[0].thickness=300;assert.throws(()=>P.architecture(a),/locked/);});
test('Exterior walls are locked after confirmation',()=>{const a=design();a.baseline.walls[0].kind=a.draft.walls[0].kind='e';a.draft.walls.shift();assert.throws(()=>P.assertStructure(a.baseline,a.draft),/locked/);});
test('Real partition demolition merges rooms and updates area',()=>{const a=design(),old=G.build(a.draft);a.draft.walls.pop();const next=G.build(a.draft);assert.equal(old.rooms.length,2);assert.equal(next.rooms.length,1);assert.equal(P.quantities(next,a).removed,4);assert(Math.abs(P.quantities(next,a).net-22.04)<1e-6);});
test('Moving a partition changes both room areas while preserving bearing walls',()=>{const a=design();const w=a.draft.walls[4];w.a[0]+=250/a.draft.scale;w.b[0]+=250/a.draft.scale;P.architecture(a);const p=G.build(a.draft);assert.equal(p.rooms.length,2);assert.notEqual(P.area(p.rooms[0].poly),P.area(p.rooms[1].poly));assert.equal(P.changes(a.baseline,a.draft).removed.length,1);assert.equal(P.changes(a.baseline,a.draft).added.length,1);});
test('Room materials follow spatial overlap after demolition',()=>{const a=design(),old=G.build(a.draft);a.draft.walls.pop();const next=G.build(a.draft),map=P.remapRooms(old.rooms,next.rooms,{room1:{name:'客厅',mat:'wood'},room2:{name:'卧室',mat:'tile'}});assert.equal(map.room1.name,'客厅');assert.equal(map.room1.mat,'wood');});
test('Automatic construction quantities update without overwriting manual values',()=>{const rows=[{name:'人工',source:'net',quantity:1,price:100,unit:'m²'},{name:'水电',source:'manual',quantity:2,price:500,unit:'项'}];assert.equal(P.extraCosts(rows,{net:20}).total,3000);assert.equal(P.extraCosts(rows,{net:30}).total,4000);assert.equal(rows[0].quantity,1);assert.throws(()=>P.extraCosts([{...rows[0],price:-1}],{net:20}),/无效/);});
test('Paint deductions use door height rather than wall thickness',()=>{const d=fixture();d.openings=[{id:'d',wall:d.walls[0].id,t:.25,length:900,kind:'door',side:1,entry:true}];const p=G.build(d),q=P.quantities(p);assert(Math.abs((q.wall-q.paint)-.9*2.1)<1e-8);});
test('Project backup roundtrip preserves baseline, designs, costs and catalog',()=>{const w=work(),payload={planId:'custom_project',current:w,designs:[{name:'方案 A',work:clone(w)}],catalog:[{name:'柜子',w:1000,d:600,h:2000,price:3000}]};assert.deepEqual(P.unpack(JSON.parse(JSON.stringify(P.pack(payload)))),payload);});
test('Corrupt and future backups fail before import',()=>{const b=P.pack({planId:'custom_project',current:work(),designs:[],catalog:[]});b.payload.current.furniture.push({});assert.throws(()=>P.unpack(b),/完整性/);assert.throws(()=>P.unpack({...b,version:999}),/版本/);});
test('Legacy plan JSON migrates to the portable project format',()=>{const w=work();w.plan='custom_project';const p=P.unpack(w);assert.equal(p.planId,'custom_project');assert.deepEqual(p.designs,[]);});
test('Spatial checks detect a blocked door swing',()=>{const plan={walls:[],rooms:[],doors:[{h:[0,0],c:[1,0],o:[0,1],len:900}]};const f={id:'chair',type:'chair',name:'椅子',cx:350,cy:350,w:200,d:200,rot:0};assert(P.spaceCheck(plan,[f]).some(i=>i.kind==='door'));assert(!P.spaceCheck(plan,[{...f,cx:2000}]).some(i=>i.kind==='door'));});
test('Cabinet front clearance rotates with the furniture',()=>{const plan={walls:[[500,-500,600,500,'n']],rooms:[],doors:[]},f={id:'cabinet',type:'custom',name:'柜',cx:0,cy:0,w:400,d:400,rot:-90,frontClearance:600};assert(P.spaceCheck(plan,[f]).some(i=>i.kind==='front'));assert(!P.spaceCheck(plan,[{...f,rot:90}]).some(i=>i.kind==='front'));});
test('OBJ supports triangulation and negative indices',()=>{const obj='v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 0 1\nf -4 -3 -2 -1\n';const mesh=P.parseOBJ(obj);assert.equal(mesh.positions.length,18);assert.deepEqual(mesh.max,[1,1,1]);assert.throws(()=>P.parseOBJ('v 0 0 0\nf 1 2 3'),/不存在/);});
test('Overlapping door swings and swing-wall collisions are reported',()=>{const doors=[{h:[0,0],c:[1,0],o:[0,1],len:900},{h:[500,0],c:[1,0],o:[0,1],len:900}];const issues=P.spaceCheck({walls:[[300,300,400,400,'n']],rooms:[],doors},[]);assert(issues.some(i=>i.kind==='swings'));assert(issues.some(i=>i.kind==='swingwall'));});
test('Flat, non-finite and empty imported meshes are rejected before restoration',()=>{for(const positions of [[],[0,0,0,1,0,0,0,1,0],[NaN,0,0,1,0,0,0,1,1]])assert.throws(()=>P.validateWork({furniture:[{id:'mesh',cx:0,cy:0,w:100,d:100,rot:0,obj:{positions}}]}),/模型/);});
test('Backup preserves raw attachments and rejects malformed attachment data',()=>{const w=work();w.assets=[{name:'original.dxf',data:'RFhG'}];const p=P.unpack(P.pack({planId:'custom_project',current:w,designs:[],catalog:[]}));assert.deepEqual(p.current.assets,w.assets);w.assets[0].data='<script>';assert.throws(()=>P.validateWork(w),/附件/);});
test('Interior door deducts both painted wall faces',()=>{const d=fixture();d.openings=[{id:'inside',wall:d.walls[4].id,t:.5,length:900,kind:'door',side:1,entry:false}];const q=P.quantities(G.build(d));assert(Math.abs((q.wall-q.paint)-.9*2.1*2)<1e-8);});
test('Retained openings keep sill heights and swing overrides after IDs reindex',()=>{const before={doorRefs:['removed','retained'],winRefs:['win'],doors:[{rect:[0,0,900,200]},{rect:[1000,1000,1900,1200]}]},after={doorRefs:['retained'],winRefs:['win'],doors:[{rect:[2000,1000,2900,1200]}]},settings={d:{1:{h:[1900,1200],c:[-1,0],o:[0,-1]}},w:{0:1.2}};const mapped=P.remapOpenings(before,after,settings);assert.deepEqual(mapped.d[0].h,[2900,1200]);assert.deepEqual(mapped.d[0].o,[0,-1]);assert.equal(mapped.w[0],1.2);});
test('Renovation impact tracks beam elevation, removed partitions and linked spaces in old designs',()=>{
 const d=fixture(),wall=d.walls[4].id;
 d.openings=[{id:'partition-door',wall,t:.5,length:900,kind:'door',side:1,entry:false,review:'door-gap'}];
 d.beams=[{id:'beam',name:'梁',poly:[[320,250],[520,250],[520,350],[320,350]],review:'beam-height'}];
 const plan=G.build(d),seed={...work(),architecture:{draft:clone(d),baseline:clone(d),phase:'design'},furniture:[
  {id:'near',type:'seat',name:'梁下物件',cx:1650,cy:1150,w:300,d:300,rot:0},
  {id:'far',type:'seat',name:'隔壁物件',cx:4600,cy:3500,w:300,d:300,rot:0}
 ]};
 const signature=w=>P.renovationImpact(plan,w).items.map(i=>[i.kind,i.id,i.change||i.reason]);
 const scope=clone(seed);
 assert.deepEqual(signature(scope),[]);
 delete scope.architecture.draft.openings[0].review;
 assert.deepEqual(signature(scope),[],'manual review alone does not change opening geometry');
 scope.architecture.draft=G.editBeam(scope.architecture.draft,'beam',1850,2200);
 assert.deepEqual(signature(scope),[['beam','beam','changed'],['room','room1','nearby'],['furniture','near','projection']]);
 scope.architecture.draft.walls.pop();
 scope.architecture.draft.openings=[];
 const expected=[['wall',wall,'removed'],['opening','partition-door','removed'],['beam','beam','changed'],['room','room1','boundary'],['furniture','near','room'],['furniture','far','room']];
 assert.deepEqual(signature(scope),expected);
 const payload={planId:d.id,current:scope,designs:[],catalog:[]};
 assert.deepEqual(signature(P.unpack(P.pack(payload)).current),expected);
 assert.deepEqual(signature(seed),[],'derive without altering the saved original');
});
test('Renovation impact uses effective opening overrides and legacy wall identities',()=>{
 const d=fixture();
 d.openings=[
  {id:'slide',wall:d.walls[0].id,t:.25,length:1400,kind:'slide',side:1,entry:false},
  {id:'window',wall:d.walls[2].id,t:.28,length:900,kind:'window',side:1,entry:false}
 ];
 const base=G.build(d),work={rooms:{},furniture:[]};
 assert.deepEqual(P.renovationImpact(base,work).items,[]);
 const changed={...work,open:{s:{0:{panels:3}},w:{0:{sill:1.1}}},demolished:['w0']};
 const items=P.renovationImpact(base,changed,{structuresOnly:true}).items;
 assert.deepEqual(items.map(i=>[i.kind,i.id,i.change]),[['wall','builtin_0','removed'],['opening','window','changed'],['opening','slide','changed']]);
 assert.equal(items.find(i=>i.id==='slide').index,0);
 assert.deepEqual(P.renovationImpact(base,{...work,architecture:{phase:'survey',draft:d}}),{hasBaseline:false,items:[]});
});
test('Workflow resumption uses existing sources, reviews, layout and delivery evidence',()=>{
 const d=fixture(),working={...work(),architecture:{phase:'survey',draft:d}};
 d.beams=[
  {id:'unknown',name:'待量梁',poly:[[320,250],[520,250],[520,350],[320,350]],review:'beam-height'},
  {id:'recorded',name:'已录梁',poly:[[980,250],[1090,250],[1090,350],[980,350]],review:'beam-height',bottomHeight:2240,topHeight:2500},
  {id:'roof',name:'贴顶梁',poly:[[471,640],[580,640],[580,740],[471,740]],review:'beam-height',ceilingThickness:260}
 ];
 d.openings=[
  {id:'candidate',wall:d.walls[2].id,t:.28,length:900,kind:'window',side:1,entry:false,sill:900,head:2400,review:'window-height'},
  {id:'stored',wall:d.walls[0].id,t:.25,length:900,kind:'door',side:1,entry:true}
 ];
 const p=G.build(d),original=clone(working);
 let progress=P.workflowProgress(p,working);
 assert.equal(progress.resume,'survey');
 assert.equal(progress.source.kind,'dxf');
 assert.equal(progress.structure.status,'unverified');
 assert.deepEqual(progress.survey,{pending:4,beams:3,modelBeams:1,roofBasedBeams:1,openings:2,candidateOpenings:1,rooms:2,unassignedRooms:2});
 assert.deepEqual(working,original,'workflow progress is read-only');
 working.architecture.draft=G.editBeam(d,'unknown',2130,2400);
 working.architecture.draft=G.editOpening(working.architecture.draft,'candidate',{sill:950,head:2400});
 working.rooms=Object.fromEntries(p.rooms.map(r=>[r.id,{use:'living'}]));
 progress=P.workflowProgress(p,working);
 assert.equal(progress.resume,'changes');
 assert.equal(progress.survey.pending,0);
 working.architecture=P.architecture({...working.architecture,phase:'design'});
 working.furniture.push({id:'chair',type:'chair',name:'座椅',cx:1650,cy:1150,w:350,d:350,h:800,brand:'试验',model:'A',price:50,rot:0});
 const issues=[{id:'chair',kind:'front',ignored:true},{id:'chair',kind:'outside'}];
 progress=P.workflowProgress(p,working,{changes:2,space:{status:'ready',issues}});
 assert.equal(progress.resume,'design');
 assert.deepEqual(progress.structure,{status:'locked',changes:2});
 assert.deepEqual(progress.design,{furniture:1,ceiling:0,hasLayout:true,pending:1,accepted:1,status:'ready'});
 assert.equal(progress.delivery.pending,1);
 progress=P.workflowProgress(p,working,{space:{status:'checking',issues},delivery:{generated:1,changed:1,changedDrawings:true,manualPending:2}});
 assert.equal(progress.resume,'delivery');
 assert.equal(progress.design.accepted,0,'a running review may not use counts from a previous geometry');
 assert.equal(progress.delivery.pending,2);
 assert.equal(progress.delivery.changedDrawings,true);
 assert.equal(P.workflowProgress({walls:[],rooms:[]},{rooms:{},furniture:[]}).resume,'source');
});
test('New project preparation follows construction order and invalidates a stale comparison',()=>{
 const current=work(),a=current.architecture;
 a.preparationComparison=null;
 a.draft.openings=[{id:'bay',wall:a.draft.walls[0].id,t:.3,length:900,kind:'window',side:1,entry:false,review:'window-height',sill:900,head:2400}];
 a.draft.beams=[{id:'beam',name:'次梁',poly:[[320,250],[520,250],[520,350],[320,350]],review:'beam-height'}];
 const plan=()=>G.build(a.draft),progress=()=>P.projectPreparation(plan(),current);
 assert.equal(progress().next,'height');
 current.ceilingHeight=2800;
 assert.equal(progress().next,'height');
 Object.assign(a.draft.beams[0],{bottomHeight:2200,topHeight:2600});
 assert.equal(progress().next,'changes');
 a.phase='design';a.baseline=clone(a.draft);
 assert.equal(progress().next,'compare');
 a.preparationComparison=progress().comparison;
 assert.equal(progress().next,'survey');
 delete a.draft.openings[0].review;
 assert.equal(progress().next,'rooms');
 assert.doesNotThrow(()=>P.assertStructure(a.baseline,a.draft));
 a.draft.openings[0].length=950;
 assert.throws(()=>P.assertStructure(a.baseline,a.draft),/locked/);
 a.draft.openings[0].length=900;
 assert.equal(progress().next,'rooms');
 current.rooms=Object.fromEntries(plan().rooms.map(room=>[room.id,{use:'living'}]));
 assert.equal(progress().ready,true);
 const saved=P.unpack(P.pack({planId:a.draft.id,current,designs:[],catalog:[]})).current;
 assert.equal(P.projectPreparation(plan(),saved).ready,true);
 a.draft.walls[4].thickness+=20;
 assert.equal(progress().ready,false);
 assert.equal(progress().next,'compare');
});
console.log(`${passed} product roadmap regression checks passed`);
