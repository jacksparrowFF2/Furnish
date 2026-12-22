'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const K=global.FurnishKitchen=require('../src/core/kitchen-core.js');
global.FurnishCabinet=require('../src/core/cabinet-core.js');
const cabinet=require('../src/render/cabinet-model.js'),preview=require('../src/render/sink-service-preview.js');
(async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const T=await import(JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three);
 const box=(w,h,d,color,x,y,z)=>{
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}));
  o.position.set(x,y+h/2,z);return o;
 };
 const k=K.configure({id:'k',type:'counter',name:'Kitchen',w:1000,d:600,cx:0,cy:0,rot:0,color:'#eee'},
  {version:1,shape:'straight',baseHeight:830,depth:600,thickness:20,modules:[{run:0,width:1000,role:'sink'}]});
 const mod=K.cabinetLayout(k)[0],part=K.moduleFurniture(k,mod);
 const shell=cabinet.buildRaw(T,part,box);shell.userData.kitchenModule=mod.index;
 const models=new T.Group(),host=new T.Group(),filter=new T.Group(),ro=new T.Group();
 host.add(shell);host.userData.fid=k.id;
 Object.assign(filter.userData,{fid:'f',furnishAsset:'dbp10'});
 Object.assign(ro.userData,{fid:'ro',waterPurifier:true});
 models.add(host,filter,ro);
 const f={id:'f',type:'filter_xiaoyuer_dbp10',w:183,d:183,h:345,mountHeight:218};
 const items=[k,f,{id:'ro',type:'water_purifier_mijia_1200g',w:163,d:445,h:379}];
 const p=preview.create(T),all=name=>p.group.getObjectsByProperty('name',name);
 const near=(v,n)=>assert(Math.abs(v-n)<1e-5,v+' vs '+n);
 const bounds=o=>{o.updateWorldMatrix(true,false);return new T.Box3().setFromObject(o,true);};
 const count=shell.children.length;
 p.build(models,items,false);
 assert.equal(all('35 mm cup').length,4);
 assert.equal(all('Main').length,0);
 assert.equal(all('Bypass valve').length,0);
 p.build(models,items);
 assert.equal(shell.children.length,count);
 assert.equal(all('35 mm cup').length,4);
 assert.equal(all('Service tube stub').length,3);
 near(bounds(all('Wall connection')[0]).getCenter(new T.Vector3()).y,.306);
 assert.equal(all("PPR elbow").length,8);
 assert(all("PPR elbow").every(o=>o.geometry.type==="TubeGeometry"));
 assert.equal(all("Socket").length,16);
 near(bounds(all("Escutcheon")[1]).max.x,.231);
 near(bounds(all("Valve")[0]).getCenter(new T.Vector3()).x,-.205);
 near(bounds(all('Main')[0]).getCenter(new T.Vector3()).y,.491);
 // Every wall stub tees off below the isolation valve. The return
 // crosses above the bracket, with the opposite handle state.
 const horizontal=o=>{const size=bounds(o).getSize(new T.Vector3());return size.x>size.y;};
 for(const bypass of [true,false]){
  p.build(models,items,true,[],bypass);
  assert.equal(all('Bypass tee').length,2);
  assert.equal(all('Bypass riser').length,2);
  assert.equal(all('Bypass header').length,2);
  assert.equal(all('Valve handle').length,2);
  assert.equal(horizontal(all('Bypass handle')[0]),bypass);
  assert(all('Valve handle').every(o=>horizontal(o)===bypass));
  for(const [i,tee] of all('Bypass tee').entries()){
   assert(bounds(tee).intersectsBox(bounds(all('Wall connection')[i])));
   assert(bounds(tee).max.y<bounds(all('Valve')[i]).min.y);
   assert(bounds(tee).intersectsBox(bounds(all('Tee branch')[i])));
   assert(bounds(all('Bypass header')[i]).min.y>(f.mountHeight+f.h)/1000);
   near(bounds(all('Bypass riser')[i]).getCenter(new T.Vector3()).x,i ? .128 : -.128);
  }
 }
 const pivots=[];shell.traverse(o=>{if(o.userData.motion?.kind==='cabinetdoor')pivots.push(o);});
 assert.equal(pivots.length,2);
 const cup=all('35 mm cup')[0],shoe=all('Mounting plate')[0];
 const start=bounds(cup),fixed=bounds(shoe);
 for(const node of pivots)node.rotation.y=node.rotation.y?0:node.userData.motion.angle;
 p.update();assert(!bounds(cup).equals(start));assert(bounds(shoe).equals(fixed));
 for(const flip of [1,-1]){
  filter.scale.x=flip;filter.rotation.y=Math.PI/2;filter.position.y=.06;
  p.update();const b=bounds(all('Union')[1]);
  near(b.getCenter(new T.Vector3()).y,.551);near(b.getCenter(new T.Vector3()).z,-flip*.1115);
 }
 global.FurnishServices=require('../src/core/service-core.js');
 const riser={at:[-24,-201],radius:50};
 for(const flip of [false,true]){
  p.build(models,[{...f,rot:270,cx:0,cy:0,flip}],true,[riser]);
  assert.equal(all('Threaded elbow').length,1);
  assert.equal(all('Vertical union').length,2);
  const compact=flip?0:1;
  assert(bounds(all('Tee branch')[compact]).intersectsBox(bounds(all('Bypass riser')[compact])));
  near(bounds(all('Bypass valve')[0]).getCenter(new T.Vector3()).y,.657);
  near(all('Threaded nipple')[0].position.x,(flip?-1:1)*.09575);
 }
 p.build(models,items);
 filter.visible=false;p.update();assert.equal(all('Union')[0].parent.visible,false);
 p.build(models,[{...f,w:250}]);assert.equal(p.group.children.length,0);
 p.build(models,items);p.clear();assert.equal(p.group.children.length,0);
 const B=require('../src/core/cabinet-builder-core.js'),P=require('../src/core/project-core.js');
 const bay=structuredClone(k);
 const {w,d,h,cabinet:config}=B.resize(B.create(),{w:1000,d:600,h:830});
 config.boxes[0].backThickness=0;
 bay.kitchen.modules[0].structure={w,d,h,cabinet:config};
 const bottle={...f,name:'DBP',color:'#fff',rot:0,cx:0,cy:-136.5};
 const work={furniture:[bay,bottle]};
 const restored=P.unpack(P.pack({planId:'demo',current:work,designs:[],catalog:[]})).current.furniture;
 p.build(models,restored,false,[],false,'screen');
 assert.equal(all('Cover').length,12);
 assert.equal(all('Bypass riser').length,0);
 near(bounds(all('Cover')[0]).max.z,-.0935);
 p.build(models,restored,true,[],true,'open');
 assert.equal(all('Cover').length,0);
 assert.equal(all('Bypass tee').length,2);
 p.build(models,restored,true,[],false,'xray');
 assert.equal(all('Wall run').length,2);
 assert.equal(all('Cover').length,0);
 assert(preview.coveredBay({...bottle,rot:270,cx:-136.5,cy:0},[{...bay,rot:270,flip:true}]));
 assert.equal(preview.coveredBay({...bottle,cy:-137.5},[bay]),null);
 config.boxes[0].backThickness=18;
 assert.equal(preview.coveredBay(bottle,[bay]),null);
 const v=B.add(B.create({id:'test',cx:1500,cy:1500,rot:0}),'door',{boxId:'box1'});
 assert.throws(()=>B.update(v.furniture,v.selected,{hingeCount:1}),/铰链/);
 for(const mode of ['double','left','right','up'])for(const n of [0,2,3,4]){
  const item=B.update(v.furniture,v.selected,{mode,hingeCount:n,angle:53,open:true});
  const work={furniture:[item]};
  const pack=P.pack({planId:'demo',current:work,designs:[{name:'hinge',work}],catalog:[]});
  assert.equal(pack.version,127);
  const R=require('../src/core/repository-core.js'),D=require('../src/core/design-core.js'),Cache=require('../src/io/workspace-cache.js');
  const planId=require('../src/data/plans.js')[0].id;
  const disk=R.parse(JSON.parse(R.text({v:127,planId,work:{[planId]:work},designs:[]})));
  const cached=Cache.load({key:'huxing-design-v127',read:key=>key.endsWith('127')?JSON.stringify(disk):null});
  assert.deepEqual(cached.work[planId].furniture[0],item);
  assert.deepEqual(D.pasteFurniture({cx:item.cx,cy:item.cy,items:[item]},{x:4000,y:4000},{x:0,y:0,w:10000,h:10000},()=> 'copy').items[0].cabinet,item.cabinet);
  assert.equal(D.replaceFurniture(item,{type:'chair',name:'chair',w:500,d:500,color:'#fff'}).cabinet,undefined);
  const restored=P.unpack(pack);
  assert.deepEqual(restored.current.furniture[0],item);
  assert.deepEqual(restored.designs[0].work,work);
  for(const f of [item,B.convertDoor(item,v.selected)]){
   const model=cabinet.buildRaw(T,f,box);
   p.cabinet(model,f);
   assert.equal(all('35 mm cup').length,mode==='up'?0:mode==='double'?n*2:n);
  }
 }
 console.log('PASS sink service geometry, live door pose, mirror, floor offset and teardown');
})().catch(e=>{console.error(e.message,e.stack.slice(-440));process.exitCode=1;});
