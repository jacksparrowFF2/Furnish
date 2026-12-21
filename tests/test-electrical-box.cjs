const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const R=require('../src/core/product-rules.js'),E=require('../src/core/electrical-box-core.js'),M=require('../src/render/electrical-box-model.js'),D=require('../src/core/design-core.js'),P=require('../src/core/project-core.js'),G=require('../src/core/layout-geometry.js'),S=require('../src/core/snapping.js');
const plan={id:'test',ceilingHeight:2800,walls:[[0,0,3000,200]],rooms:[{id:'room',poly:[[0,200],[3000,200],[3000,3000],[0,3000]]}],doors:[],wins:[],slides:[],beams:[]};
const f={id:'box',type:'electrical_box_strong',name:'强电箱',w:300,d:120,h:400,mountHeight:1200,cx:1400,cy:400,rot:0,color:'#eeeeea'};
assert.equal(require('../src/data/catalog.js').library.flatMap(c=>c.items).filter(i=>E.supported({type:i[0]})).length,2);
assert.deepEqual(R.initial(f),{mountHeight:1200});assert.deepEqual(R.vertical(f),{bottom:1200,top:1600,source:'recorded'});assert.equal(R.vertical({...f,mountHeight:0}).bottom,0);
const embedded=E.embed(f,plan);assert.deepEqual([embedded.cx,embedded.cy,embedded.rot],[1400,140,0]);assert(E.contained(embedded,plan));assert(!E.contained({...embedded,d:201},plan));
assert.throws(()=>E.embed({...f,d:201},plan));assert.throws(()=>R.validate({...f,mountHeight:-1}));
for(const [at,rot] of [[[1400,-10],180],[[-10,100],90],[[3010,100],270]]){const v=E.embed({...f,w:50,cx:at[0],cy:at[1]},plan);assert.equal(v.rot,rot);assert(E.contained(v,plan));}
const round=P.unpack(P.pack({planId:'test',current:{furniture:[embedded]},designs:[{id:'named',name:'箱体',work:{furniture:[embedded]}}],catalog:[]}));assert.deepEqual(round.current.furniture,[embedded]);assert.deepEqual(round.designs[0].work.furniture,[embedded]);
let restored=[embedded];for(let i=0;i<3;i++)restored=D.restoreFurniture(restored,{makeId:()=> 'x',colorFor:()=> '#eee'});assert.deepEqual(restored,[embedded]);
assert.equal(D.replaceFurniture(embedded,{type:'chair',name:'chair',w:400,d:400}).mountHeight,0);
const copied=D.pasteFurniture({items:[embedded],cx:embedded.cx,cy:embedded.cy},{x:1800,y:140},{x:0,y:0,w:3000,h:3000},()=> 'copy').items[0];assert.equal(copied.mountHeight,1200);assert.equal(copied.id,'copy');
for(const key of ['w','d','h'])assert.throws(()=>D.resizeFurniture(f,{[key]:0}));
const finished={...plan,wallFinish:{solids:[{rect:[0,200,3000,225],normal:1,side:1,bottom:0,top:2800}]}};
const inset=E.embed(f,finished);assert.equal(inset.cy+inset.d/2,225);assert(E.contained(inset,finished));assert(!E.contained({...inset,cy:inset.cy+.1},finished));
assert(E.contained({...embedded,mountHeight:2400},plan));assert(!E.contained({...embedded,mountHeight:2400.1},plan));
const floorPlan={...plan,furnitureDatum:'finished-floor',floorFinish:{areas:{room:{id:'room',finishedZ:50}}}};assert.equal(R.floorBase(floorPlan,embedded,[embedded]).z,50);assert.equal(E.cuts(floorPlan,[embedded])[0].bottom,1250);
assert(!P.spaceCheck(plan,[embedded],{scanPassages:false}).some(i=>['wall','outside'].includes(i.kind)));
assert(P.spaceCheck(plan,[{...embedded,d:201}],{scanPassages:false}).some(i=>i.kind==='wall'&&i.pending));
const peer={...embedded,id:'peer'};assert(G.collisions([embedded,peer]).length);assert(!G.collisions([embedded,{...peer,mountHeight:1600}]).length);
for(const rot of [0,37,90])for(const flip of [false,true]){const a={...f,cx:1500,cy:1500,rot,flip},peer={...a,id:'peer',w:1000,d:1000};const measurements=S.directional(a,{plan:{...plan,walls:[]},rects:[],furniture:[a,peer]});assert(Object.values(measurements).some(v=>v?.containedBoundary));assert(G.bodyParts(a,plan,[a]).length);}
(async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8'),imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports,T=await import(imports.three),near=(a,b)=>assert(Math.abs(a-b)<2e-6,`${a} != ${b}`);
 // Execute the actual scene cache path: moving an existing object must retain its installation height.
 const cacheState={furniture:[{...embedded}],rooms:{},furnitureDatum:'survey'},sceneGroup=new T.Group(),cacheContext=vm.createContext({FurnishDownlightModel:{supported:()=>false,setLights(){}},state:cacheState,furnG:sceneGroup,PLAN:plan,wx:v=>v/1000,wz:v=>v/1000,M:v=>v/1000,FurnishProducts:R,FurnishProject:P,FurnishDesign:D,FurnishCabinet:require('../src/core/cabinet-core.js'),furnitureError:()=>null,buildFurniture:(f,{inspectBox})=>{const g=M.build(T,f,{inspect:inspectBox});g.position.set(f.cx/1000,0,f.cy/1000);g.userData.fid=f.id;return g;},clearGroup:()=>{},applyGrow:()=>{},syncModelErrors:()=>{},opt:{furn:true}});
 Object.assign(cacheContext,{THREE:T,FurnishKitchen:require('../src/core/kitchen-core.js'),demo:false,interiorDaylight:null,FurnishElectricalBoxModel:M,materialLighting:null,materialLook:false,continuousCove:null,
  FurnishDrawerContents:require('../src/core/drawer-contents.js'),
  FurnishKitchenCountertopApplianceModel:require('../src/render/kitchen-countertop-appliance-model.js'),
  renderedObjPositions:new WeakMap(),furnitureRenderErrors:new Map()});
 const {betweenFunctions,loadSceneFurniture}=require('./helpers/production-source.cjs');
 vm.runInContext(betweenFunctions(html,'sameObjPositions','buildFurn'),cacheContext);
 loadSceneFurniture(html,cacheContext);vm.runInContext('buildFurn()',cacheContext);assert.equal(cacheContext.furnitureRenderErrors.size,0);const cached=sceneGroup.children[0];near(new T.Box3().setFromObject(cached).min.y,1.2);cacheState.furniture[0].cx+=100;vm.runInContext('buildFurn()',cacheContext);assert.equal(sceneGroup.children[0],cached);near(new T.Box3().setFromObject(cached).min.y,1.2);
 const weak={...embedded,type:'electrical_box_weak',flip:true,rot:37};
 cacheState.furniture=[weak];
 const rebuild=()=>{vm.runInContext('buildFurn()',cacheContext);assert.equal(cacheContext.furnitureRenderErrors.size,0);return sceneGroup.children[0];};
 const model=rebuild(),pivot=model.children.find(m=>m.isGroup);
 const plate=pivot.children.find(m=>m.userData.electricalBoxPart==='door');
 assert(pivot.children.every(m=>m.userData.weakBoxDoor));
 const pins=model.children.filter(m=>m.userData.electricalBoxPart==='pin');
 assert.equal(pins.length,2);
 for(const pin of pins){near(pin.position.x,pivot.position.x);near(pin.position.z,pivot.position.z);}
 assert(!M.canInspect(embedded));assert.equal(M.advance(cached,1),false);
 M.toggleInspection(weak);assert.equal(rebuild(),model);assert(!M.inspecting({...weak}));
 M.advance(model,.225);near(pivot.rotation.y,-Math.PI/4);
 M.toggleInspection(weak);rebuild();M.advance(model,.225);near(pivot.rotation.y,0);
 M.toggleInspection(weak);rebuild();
 const axis=pivot.getWorldPosition(new T.Vector3()),radius=plate.getWorldPosition(new T.Vector3()).distanceTo(axis);
 for(let i=0;i<45;i++){
  M.advance(model,.01);
  near(plate.getWorldPosition(new T.Vector3()).distanceTo(axis),radius);
  near(pivot.getWorldPosition(new T.Vector3()).distanceTo(axis),0);
 }
 near(pivot.rotation.y,-Math.PI/2);assert(!M.advance(model,.01));
 for(const rot of [0,37,90])for(const flip of [false,true]){
  model.rotation.y=-rot*Math.PI/180;model.scale.x=flip?-1:1;
  const world=plate.getWorldPosition(new T.Vector3()),a=rot*Math.PI/180;
  const offset=world.sub(pivot.getWorldPosition(new T.Vector3()));
  near(offset.x,-radius*Math.sin(a));near(offset.z,radius*Math.cos(a));
  model.updateMatrixWorld(true);
  const ray=new T.Raycaster(model.localToWorld(new T.Vector3(0,1.4,.5)),new T.Vector3(Math.sin(a),0,-Math.cos(a)));
  assert.equal(ray.intersectObject(model,true)[0].object.userData.electricalBoxPart,'back');
 }
 M.toggleInspection(weak);rebuild();M.advance(model,1);near(pivot.rotation.y,0);
 const renderer=fs.readFileSync(require.resolve('../src/render/plan-renderer.js'),'utf8'),layer={innerHTML:'',attrs:{},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},insertAdjacentHTML(where,v){this.innerHTML=v+this.innerHTML;}},state={furniture:[embedded],demolished:[]};
 const context=vm.createContext({FurnishDownlightModel:{supported:()=>false,setLights(){}},$:()=>layer,state,WALLS:plan.walls,PAL:{},ui:{layers:{}},tr:a=>a,furnitureError:()=>null,FurnishProducts:R,FurnishGeometry:G,FurnishZoneGeometry:require('../src/core/zone-geometry.js')});vm.runInContext(renderer.slice(renderer.indexOf('function renderWalls(){'),renderer.indexOf('function offsetBayPath')),context);vm.runInContext('renderWalls()',context);assert.equal(layer.attrs['clip-path'],'url(#electrical-wall-plan-cut)');assert(layer.innerHTML.includes('clipPathUnits="userSpaceOnUse"'));state.furniture=[];vm.runInContext('renderWalls()',context);assert.equal(layer.attrs['clip-path'],undefined);
 for(const type of ['electrical_box_strong','electrical_box_weak'])for(const [w,d,h] of [[300,120,400],[680,160,520],[50,50,10]])for(const rot of [0,37,90])for(const flip of [false,true]){const model=M.build(T,{...f,type,w,d,h,flip});model.rotation.y=-rot*Math.PI/180;model.scale.x=flip?-1:1;const b=new T.Box3().setFromObject(model),size=b.getSize(new T.Vector3()),a=rot*Math.PI/180;near(b.min.y,1.2);near(size.y,h/1000);near(size.x,(Math.abs(Math.cos(a))*w+Math.abs(Math.sin(a))*d)/1000);near(size.z,(Math.abs(Math.sin(a))*w+Math.abs(Math.cos(a))*d)/1000);}
 // Real wall triangles at the coincident front face: cut reveals the box and preserves the far side.
 for(const rot of [0,37,90]){const wall=new T.Mesh(new T.BoxGeometry(3,2.8,.2),new T.MeshBasicMaterial({side:T.DoubleSide}));wall.position.set(1.5,1.4,.1);const cut={cx:1500,cy:140,w:300,d:120,bottom:1200,top:1600,rot};M.cutMesh(T,wall,[cut]);wall.updateMatrixWorld(true);assert.equal(new T.Raycaster(new T.Vector3(1.5,1.4,.3),new T.Vector3(0,0,-1)).intersectObject(wall).filter(h=>h.point.z>.1).length,0);if(rot!==90)assert(new T.Raycaster(new T.Vector3(1.5,1.4,-.1),new T.Vector3(0,0,1)).intersectObject(wall).length);for(const a of Object.values(wall.geometry.attributes))assert(a.array.every(Number.isFinite));}
 const {fixture}=require('./helpers/wall-finish-fixture.cjs'),F=require('../src/core/wall-finish-core.js'),fixtureData=fixture(),face=F.faces(fixtureData.plan).find(v=>v.wallId==='north');let work=F.edit(fixtureData.work,face,{tileThickness:10,bondThickness:15}),ep=P.effectivePlan(fixtureData.plan,work),box=E.embed({...f,cx:1500,cy:400},ep);assert(E.contained(box,ep));
 const wallFinish=require('../src/render/wall-finish-model.js').build(T,ep),cuts=E.cuts(ep,[box]);wallFinish.traverse(mesh=>{if(mesh.geometry)M.cutMesh(T,mesh,cuts);});wallFinish.updateMatrixWorld(true);const ray=new T.Raycaster(new T.Vector3(box.cx/1000,1.4,.4),new T.Vector3(0,0,-1));assert.equal(ray.intersectObject(wallFinish,true).length,0,'production bond and tile are cut away at the box');
 // Loading declaration/resource checks restricted to the current entry, with no historical preview traversal.
 const classic=[];for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){if(/importmap|type="module"/.test(m[1]))continue;const src=m[1].match(/src="([^"]+)"/);classic.push(src?fs.readFileSync(require('node:path').resolve(__dirname,'..',src[1]),'utf8'):m[2]);}new vm.Script(classic.join('\n;\n'));
 console.log('PASS electrical boxes: catalog, placement, bounds, collision, distances, restore/roundtrip, production geometry and wall cut triangles');
})().catch(e=>{console.error(e);process.exitCode=1;});
