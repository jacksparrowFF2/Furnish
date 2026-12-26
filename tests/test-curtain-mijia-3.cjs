'use strict';
const {input:verificationInput}=require('../scripts/lib/verification-inputs.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const R=require('../src/core/product-rules.js'),P=require('../src/core/project-core.js');
const G=require('../src/core/layout-geometry.js'),M=require('../src/render/window-covering-model.js');
const SVG=require('../src/render/furniture-svg.js'),D=require('../src/core/design-core.js');
const Repo=require('../src/core/repository-core.js'),Cache=require('../src/io/workspace-cache.js');
const asset=require(verificationInput('projects/1601/assets/runtime/curtain-mijia-3-motor-blender-asset.js'));
const f={id:'m3',name:'布帘',type:'curtain',cx:2000,cy:1000,rot:0,w:2500,d:100,h:2300,color:'#e9e7e0',mountHeight:30,
 curtainStyle:'single',curtainOpen:1,curtainDrive:{mode:'electric',motor:'mijia-3'}};
R.validate(f);
assert.throws(()=>R.validate({...f,curtainDrive:{mode:'electric',motor:'mijia-3-pro'}}),/双开/);
assert.throws(()=>R.validate({...f,d:53}),/54/);
const right={...f};
R.editCurtainMotorSide(right,'right');
const mirror={...f,flip:true};
const double={...right,curtainStyle:'double'};
for(const curtain of [f,right,mirror,double])R.validate(curtain);
const layout=R.coveringLayout(f),rightLayout=R.coveringLayout(right);
assert.equal(layout.fabric.length,1);
assert.equal(layout.motor.x,-rightLayout.motor.x);
assert.equal(layout.fabric[0].opened,-rightLayout.fabric[0].opened);
assert(layout.fabric[0].opened<0);
assert.equal(R.curtainMotorSide(mirror),'right');
assert.deepEqual(R.coveringLayout(double).fabric.map(p=>[p.field,p.open]),[[undefined,1],[undefined,1]]);
assert.throws(()=>R.editCurtainOpening(double,{curtainLeftOpen:1}));
assert.equal(R.coveringLayout({...f,type:'curtain_sheer'}).kind,'sheer');
assert(SVG.render(f.type,f.w,f.d,f.color,{ink:'#333'},right).includes(`x="${rightLayout.motor.x-51.5}" y="-27" width="103"`));

const legacy={...double,type:'curtain_mijia_3_pro',model:R.mijiaCurtainMotor.model,curtainDrive:undefined,price:900,curtainLeftOpen:.2,curtainRightOpen:.8};
const amounts=curtain=>P.curtainPurchaseParts(curtain).map(({component,price})=>[component,price]);
assert.deepEqual(amounts(legacy),[['fabric',275],['motor',900]]);
R.editCurtainDrive(legacy,{mode:'electric',motor:'mijia-3'});
assert.equal(legacy.curtainLeftOpen,undefined);
assert.equal(legacy.curtainMotorSide,'right');
assert.equal(P.archivedFurniturePrice(legacy),null);
assert.deepEqual(amounts(legacy),[['fabric',275],['motor',535.5]]);
assert.deepEqual(amounts(f),[['fabric',275],['motor',535.5]]);
assert.deepEqual(amounts({...f,type:'curtain_sheer'}),[['fabric',150],['motor',535.5]]);
R.editCurtainDrive(legacy,{mode:'electric',motor:'mijia-3-pro'});
assert.deepEqual(amounts(legacy),[['fabric',275],['motor',900]]);
assert.equal(P.curtainMotorOffer().priceFen,83250);
assert.equal(P.curtainMotorOffer(R.curtainMotor(f)).priceFen,53550);

const work={furniture:[right]},project={planId:'p1',current:work,designs:[{name:'米家 3',work}],catalog:[]};
assert.equal(P.pack(project).version,120);
assert.deepEqual(P.unpack(P.pack(project)).designs[0].work.furniture,[right]);
const stored=Repo.parse(JSON.parse(Repo.text({v:119,planId:'p1',work:{p1:work},designs:[]})));
assert.equal(stored.v,120);
assert.deepEqual(Cache.load({key:'huxing-design-v120',read:key=>key.endsWith('120')?JSON.stringify(stored):null}).work.p1.furniture,[right]);
const pasted=D.pasteFurniture({items:[right],cx:2000,cy:1000},{x:3000,y:2000},{x:0,y:0,w:10000,h:10000},()=> 'copy').items[0];
assert.equal(pasted.curtainDrive.motor,'mijia-3');
assert.equal(R.curtainMotorSide(pasted),'right');

(async()=>{
 const imports=JSON.parse(fs.readFileSync(require.resolve('../index.html'),'utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports,T=await import(imports.three);
 for(const curtain of [f,right,mirror,double]){
  const current=R.coveringLayout(curtain),g=M.build(T,curtain);
  const motor=g.children.find(child=>child.userData.furnishAsset);
  const bounds=new T.Box3().setFromObject(motor,true);
  const dims=bounds.getSize(new T.Vector3()).toArray().map(x=>x*1000);
  dims.forEach((dim,i)=>assert(Math.abs(dim-asset.sizeMm[i])<.03));
  assert.equal(motor.children.length,9);
  assert(Math.abs(bounds.getCenter(new T.Vector3()).x*1000-current.motor.x)<.03);
  assert(Math.abs(bounds.min.y*1000-current.motor.bottom)<.03);
  const panels=g.children.filter(child=>child.userData.coveringPart==='fabric-panel');
  assert.equal(panels.length,current.fabric.length);
  if(panels.length===1){
   const fabric=new T.Box3().setFromObject(panels[0],true);
   assert(current.motor.rightMounted?fabric.max.x<bounds.min.x:fabric.min.x>bounds.max.x);
  }
  assert(G.bodyParts(curtain).some(part=>part.partRole==='motor-housing'));
 }
 console.log('PASS Mijia 3 single and linked double, motor geometry, two installation sides, pricing and v120 restore');
})().catch(error=>{console.error(error);process.exitCode=1;});
