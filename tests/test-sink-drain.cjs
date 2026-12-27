const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm');
const P=require('../src/core/product-rules.js'),K=require('../src/core/kitchen-core.js'),G=require('../src/core/layout-geometry.js');
const D=require('../src/core/design-core.js'),Project=require('../src/core/project-core.js'),Assembly=require('../src/core/cabinet-assembly-core.js');
const projects=require('../scripts/project-models.cjs'),root=require('node:path').resolve(__dirname,'..');
const asset=projects.readLocal(root,'arrow-ae59120-2-blender-asset.js');
const manifestPath=projects.projectPath(root,'projects/1601/assets/models/arrow-ae59120-2/asset.json');
if(!asset&&!fs.existsSync(manifestPath)){console.log('SKIP optional AE59120-2 project asset is not installed');process.exit(0);}
assert(asset,'missing installed drain asset');
const manifest=require(manifestPath);
const id=P.sinkDrainModel.id,base={id:'sink',type:'ksink',name:'水槽',w:680,d:450,cx:2000,cy:2000,rot:0,color:'#eee',counterElevation:862};
const plan={walls:[],rooms:[],doors:[]},bed={id:'obstacle',type:'table',name:'障碍物',w:100,d:100,h:100,cx:0,cy:0,rot:0};
const close=(a,b)=>assert(Math.abs(a-b)<.02,`${a} versus ${b}`);
const through=opts=>({...base,...opts,sinkDrain:id});

assert.equal(crypto.createHash('sha256').update(fs.readFileSync(projects.projectPath(root,manifest.publishedAccessory.glb))).digest('hex'),asset.sourceSha256);
assert.equal(asset.version,P.sinkDrainModel.version);
const cup=asset.parts.find(part=>part.name==='trap-cup');
close(P.sinkDrainModel.seat-Math.min(...cup.positions.filter((_,i)=>i%3===1))*1000,243.5);
assert(asset.parts.some(part=>part.name==='auxiliary-cap'));
assert(asset.parts.some(part=>part.name==='overflow-union'));
assert(asset.parts.some(part=>part.name==='return750-bellows'));
const spec=require('../scripts/lib/arrow-ae59120-2-spec.json');
assert.deepEqual(asset.parts.map(p=>p.name).sort(),spec.parts);
const limits=(name,i)=>{
 const a=asset.parts.find(p=>p.name===name).positions.filter((_,k)=>k%3===i).map(v=>1000*v);
 return [Math.min(...a),Math.max(...a)];
};
const diameter=(name,i)=>{const [lo,hi]=limits(name,i);return hi-lo;};
close(diameter('top-flange',0),110);
close(diameter('outlet-tail',2),50);
close(limits('trap-cup',2).reduce((a,b)=>a+b)/2,-175);
close(limits('return750-gasket',1).reduce((a,b)=>a+b)/2-P.sinkDrainModel.seat,200);
close(limits('return750-gasket',2).reduce((a,b)=>a+b)/2,75);
close(limits('outlet-tail',2).reduce((a,b)=>a+b)/2,-175);
for(const p of asset.parts)assert.equal(!!p.material.transparent,p.name==='trap-cup');
const kitchen=through({type:'sink_arrow_750',w:750,h:240,cx:6390,cy:9147,rot:270,counterElevation:850.8});
const purifier={id:'ro',type:'water_purifier_mijia_1200g',w:163,d:445,h:379,cx:6322.5,cy:9430.5,mountHeight:120,rot:270};
const translated={...kitchen,cy:kitchen.cy-70};
const hasReturn=f=>G.sinkDrainParts(f).some(p=>p.sinkDrainPart==='return750-head');
assert(hasReturn(kitchen));
assert(!hasReturn({...kitchen,w:740}));
assert(!hasReturn(through({})));
assert(G.volumeOverlap(kitchen,purifier));
assert(!G.volumeOverlap(translated,purifier));
close(G.bbox(G.bodyParts(purifier)[0].p)[1]-G.bbox(G.sinkDrainParts(translated).filter(p=>p.sinkDrainPart==='trap-cup').flatMap(p=>p.p))[3],39);
assert.equal(P.sinkDrainPlacement(base),null);
assert.throws(()=>P.validate({...base,sinkDrain:'unknown'}),/下水器/);
assert.throws(()=>P.validate({...bed,sinkDrain:id}),/下水器/);
const arrow=through({type:'sink_arrow_680',sinkInstall:'under',counterElevation:820});
const asymmetric=through({w:650,d:450,sinkBowlHeight:230,sinkNotch:{side:'left',width:400,depth:290}});
const vessel=through({sinkStyle:'vessel',sinkBowlHeight:150});
assert.equal(P.sinkDrainPlacement(vessel).opening,45);
assert.equal(P.sinkDrainPlacement(vessel).flange,false);
assert.notDeepEqual([P.sinkOutlet(asymmetric).x,P.sinkOutlet(asymmetric).z],[0,0]);
assert.equal(P.sinkOutlet(through({w:800})).x,-184);

const overlap=G.bodyParts(arrow).find(p=>p.sinkDrainPart==='compact-tail');
assert(!G.bodyParts(arrow).some(p=>p.sinkDrainPart==='outlet-tail'));
assert(!G.bodyParts(kitchen).some(p=>p.sinkDrainPart==='compact-tail'));
for(const [host,drop] of [[arrow,340],[kitchen,465]]){
 const placement=P.sinkDrainPlacement(host);
 const bottom=Math.min(...G.sinkDrainParts(host).map(p=>p.vertical.bottom));
 close(placement.reference+placement.seat-bottom,drop);
 close(P.vertical(host).bottom,bottom);
}
const hit={...bed,cx:(overlap.p[0][0]+overlap.p[2][0])/2,cy:(overlap.p[0][1]+overlap.p[2][1])/2,mountHeight:overlap.vertical.bottom};
assert(G.collisions([arrow,hit]).some(pair=>pair.includes(arrow.id)));
assert(Project.spaceCheck(plan,[arrow,hit],{scanPassages:false}).some(i=>i.kind==='overlap'&&i.message.startsWith('下水器')));
for(const focusId of [arrow.id,hit.id]){
 assert(Project.spaceCheck(plan,[arrow,hit],{focusId,scanPassages:false}).some(i=>i.kind==='overlap'&&i.message.startsWith('下水器')));
}
assert(!G.collisions([arrow,{...hit,mountHeight:0}]).length);
const reversed={...arrow,rot:31,flip:true},out=P.sinkDrainPlacement(reversed);
const bounds=G.sinkDrainParts(reversed).filter(p=>p.sinkDrainPart==='top-flange');
const [x,z]=K.world(reversed,out.x,out.z);
close(bounds[0].p.reduce((s,p)=>s+p[0],0)/4,x);
close(bounds[0].p.reduce((s,p)=>s+p[1],0)/4,z);
const raised={...reversed,mountHeight:610};
close(Math.min(...G.bodyParts(raised).filter(p=>p.sinkDrainPart).map(p=>p.vertical.bottom)),610);

let serial=0;
const makeId=()=>`item-${++serial}`;
const [cabinet]=K.createLaundryCabinet({id:'laundry',cx:2000,cy:2000,rot:0,color:'#eee'},makeId,'left');
const insetCabinet=Assembly.editSink(cabinet,{sinkDrain:id});
const vesselCabinet=Assembly.editSink(insetCabinet,{sinkStyle:'vessel'});
const payload={planId:'demo',current:{furniture:[asymmetric,vesselCabinet]},designs:[{name:'前一款',work:{furniture:[arrow,insetCabinet]}}],catalog:[]};
const packed=Project.pack(payload);
assert.equal(packed.version,122);
assert.deepEqual(Project.unpack(JSON.parse(JSON.stringify(packed))),payload);
assert.equal(K.assemblyConfig(vesselCabinet).sink.sinkDrain,id);
assert(G.bodyParts(vesselCabinet).some(p=>p.sinkDrainPart==='compact-tail'));
assert(!G.bodyParts(cabinet).some(p=>p.sinkDrainPart));
assert.throws(()=>Assembly.editSink(cabinet,{sinkDrain:'other'}),/下水器/);
const restored=D.restoreFurniture(payload.current.furniture,{makeId,colorFor:()=> '#fff'});
assert.deepEqual(D.restoreFurniture(restored,{makeId,colorFor:()=> '#fff'}),restored);
assert.equal(P.replacement(arrow,{...arrow,type:'ksink'},vessel).sinkDrain,id);
assert.equal(P.replacement(arrow,{...arrow,type:'chair'},bed).sinkDrain,undefined);
const finger=f=>Project.checkFingerprint({kind:'overlap'},plan,[f],800);
assert.notEqual(finger(arrow),finger({...arrow,sinkDrain:undefined}));
assert.equal(finger(arrow),finger({...arrow,color:'#777',price:7718}));
assert.notEqual(finger(insetCabinet),finger(vesselCabinet));

(async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8'),imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
 const T=await import(imports.three),context=vm.createContext({
  FurnishProducts:P,FurnishKitchen:K,FurnishCabinet:require('../src/core/cabinet-core.js'),FurnishPartIdentity:require('../src/core/part-identity.js'),
  FurnishArrowAE59120BlenderAsset:asset,FurnishStaticAssetModel:require('../src/render/static-asset-model.js')
 });
 for(const name of ['solid-cut','cabinet-model','sink-model','kitchen-model'])vm.runInContext(fs.readFileSync(require.resolve('../src/render/'+name+'.js'),'utf8'),context);
 const box=(w,h,d,color,x,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}));m.position.set(x,y+h/2,z);return m;};
 const inspect=(model,f,inset=false)=>{
  model.updateMatrixWorld(true);
  const drain=model.getObjectByProperty('name','basket-housing')?.parent;
  assert(drain?.userData.sinkPart===id);
  const {x,z,reference,seat,flange}=P.sinkDrainPlacement(f,inset),position=drain.getWorldPosition(new T.Vector3());
  const [px,pz]=K.world(f,x,z);
  close(px,position.x*1000);close(pz,position.z*1000);
  close(reference+seat+P.elevationDelta(f),position.y*1000);
  assert.equal(!!drain.getObjectByName('top-flange'),flange);
  assert.equal(drain.getObjectByName('trap-cup').material.transparent,true);
  assert(!model.getObjectByProperty('name','drain-outlet'));
 };
 for(const f of [arrow,reversed,raised,through({}),asymmetric,vessel]){
  const render=context.FurnishSinkModel,customInset=f.sinkBowlHeight!==undefined&&!P.vesselSink(f);
  const m=P.family(f,'arrow-sink')?render.build(T,f):P.vesselSink(f)?render.buildVessel(T,f):customInset?render.buildNotched(T,f):render.buildDrain(T,f);
  const y=P.family(f,'arrow-sink')?m.position.y:!customInset&&!P.vesselSink(f)?.862:0;
  m.position.set(f.cx/1000,y+P.elevationDelta(f)/1000,f.cy/1000);m.scale.x=f.flip?-1:1;m.rotation.y=-f.rot*Math.PI/180;
  inspect(m,f,customInset);
 }
 for(const f of [insetCabinet,vesselCabinet,{...insetCabinet,rot:57,flip:true}]){
  const main=context.FurnishKitchenModel.build(T,f,box,{furniture:[]});
  main.position.set(f.cx/1000,0,f.cy/1000);main.scale.x=f.flip?-1:1;main.rotation.y=-f.rot*Math.PI/180;
  inspect(main,K.laundryParts(f).find(row=>row.key==='sink').furniture,true);
 }
 console.log('PASS source hash, actual drain mesh alignment, rotated/mirrored and raised variants, collision, old data and v122 roundtrip');
})().catch(error=>{console.error(error);process.exitCode=1;});
