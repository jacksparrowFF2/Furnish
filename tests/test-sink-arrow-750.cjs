'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const P=require('../src/core/product-rules.js'),G=require('../src/core/layout-geometry.js'),
 K=require('../src/core/kitchen-core.js'),S=require('../src/render/sink-model.js'),V=require('../src/render/furniture-svg.js');
const f={id:'basin',type:'sink_arrow_750',name:'750',w:750,d:450,h:240,cx:6390,cy:9147,rot:270,
 counterElevation:850.8,sinkInstall:'top',color:'#85898a'};
const close=(a,b)=>assert(Math.abs(a-b)<.001,a+' vs '+b);
const a=P.arrow750Layout(f),out=P.sinkOutlet(f);
close(out.x+375,180);close(out.z+225,150);close(out.opening,110);
close(a.trayW,226.5);close(a.trayD,161.5);close(375-a.tapX,217);close(375-a.capX,52);close(a.tapZ+225,52);
assert.equal(P.arrow750Layout({...f,type:'sink_arrow_680'}),null);
assert.match(V.render(f.type,f.w,f.d,f.color,{ink:'#333'},{...f,sinkDrain:P.sinkDrainModel.id}),/translate\(-195 -75\)/);
(async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const T=await import(JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three);
 const body=S.build(T,f);
 const meshes={};
 body.traverse(m=>{if(m.isMesh)meshes[m.userData.sinkPart]=m;});
 // The flat-to-sloped transition must share both edges with the walls.
 for(const key of ['bowl-walls','bowl-floor','bowl-slope']){
  const v=meshes[key].geometry.attributes.position;
  for(const z of [-188,180])assert(Array.from({length:v.count},(_,i)=>i).some(i=>
   Math.hypot(v.getX(i)*1000+75,v.getY(i)*1000+200,v.getZ(i)*1000-z)<.001),key+' missing shared vertex '+z);
 }
 const pos=meshes['sump-floor'].geometry.attributes.position;
 const radii=Array.from({length:pos.count},(_,i)=>Math.hypot(pos.getX(i)*1000-out.x,pos.getZ(i)*1000-out.z));
 close(Math.min(...radii),55);assert(radii.filter(r=>Math.abs(r-55)<.001).length>=24);
 const basket=new T.Box3().setFromObject(meshes['drain-tray']).getCenter(new T.Vector3());
 close(basket.x*1000,out.x);close(basket.z*1000,out.z);
 const inlet=meshes['drain-outlet'];close(inlet.position.x*1000,out.x);close(inlet.position.z*1000,out.z);
 // The published drain is optional in a public workspace.
 const asset=require('../src/io/model-assets.js');
 if(!asset.local('arrow-ae59120-2-blender-asset.js'))return console.log('SKIP private drain asset');
 const sink={...f,sinkDrain:P.sinkDrainModel.id};
 const assembly=S.build(T,sink);
 assembly.updateMatrixWorld(true);
 const pieces={};
 assembly.traverse(m=>{if(m.isMesh)pieces[m.userData.sinkPart||m.name]=m;});
 assert(!pieces['overflow-slot']);
 const gasket=assembly.getObjectByName('return750-gasket');
 assert(gasket);
 const seal=new T.Box3().setFromObject(gasket).getCenter(new T.Vector3());
 const bezel=new T.Box3().setFromObject(pieces['overflow-bezel']).getCenter(new T.Vector3());
 close(seal.y*1000,bezel.y*1000);close(seal.z*1000,bezel.z*1000);
 close(seal.y*1000,f.counterElevation-40);
 const vertices=gasket.geometry.attributes.position;
 let contacts=0;
 for(let i=0;i<vertices.count;i++){
  const v=new T.Vector3().fromBufferAttribute(vertices,i).applyMatrix4(gasket.matrixWorld);
  if(v.x<-.351)continue;
  close(v.x*1000,-349+(f.counterElevation-v.y*1000-10)/35);
  contacts++;
 }
 assert(contacts>=8);
 const ray=new T.Raycaster(new T.Vector3(-.32,seal.y,seal.z),new T.Vector3(-1,0,0));
 assert.equal(ray.intersectObjects([pieces['bowl-walls'],pieces['overflow-wall'],pieces['overflow-bezel'],gasket]).length,0);
 assert(ray.intersectObject(assembly.getObjectByName('return750-back')).length);
 for(const rot of [0,90,270,37])for(const flip of [false,true]){
  const item={...sink,rot,flip};
  const band=G.bodyParts(item).find(p=>p.sinkDrainPart==='top-flange');
  const [l,t,r,b]=G.bbox(band.p),[x,y]=K.world(item,out.x,out.z);
  close((l+r)/2,x);close((t+b)/2,y);
 }
 const ro={id:'ro',type:'water_purifier_mijia_1200g',w:163,d:445,h:379,cx:6322.5,cy:9430.5,mountHeight:120,rot:270};
 assert(!G.volumeOverlap(f,ro));
 assert(G.volumeOverlap(sink,ro));
 assert(!G.volumeOverlap({...sink,cy:sink.cy-60},ro));
 console.log('PASS arrow 750 drawn aperture, tray, drain alignment and original purifier position');
})().catch(e=>{console.error(e);process.exitCode=1;});
