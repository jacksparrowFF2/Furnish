'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const P=require('../src/core/product-rules.js'),G=require('../src/core/layout-geometry.js');
const M=require('../src/render/lift-desk-model.js'),S=require('../src/core/snapping.js');
const E=require('../src/io/blender-export.js'),J=require('../src/core/project-core.js'),W=require('../src/core/work-state.js');
const near=(a,b)=>assert(Math.abs(a-b)<.01,a+' vs '+b);
const f={type:'desk_dl09_max',id:'desk',name:'升降桌',w:1400,d:650,h:745,cx:0,cy:0,rot:0,color:'#c1a17c',mountHeight:0};
(async()=>{
 const T=await import(JSON.parse(fs.readFileSync(require.resolve('../index.html'),'utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three);
 assert.equal(P.initial(f).mountHeight,0);
 assert.throws(()=>P.validate({...f,h:624}));
 assert.throws(()=>P.validate({...f,h:1276}));
 for(const [h,mountHeight,rot,flip] of [[625,0,0,false],[745,100,90,true],[1275,0,0,true],[920,35,27,false]]){
  const item={...f,h,mountHeight,rot,flip};
  P.validate(item);
  const group=M.build(T,item);
  const box=name=>new T.Box3().setFromObject(group.getObjectByName(name),true);
  near(box('top').max.y*1000,h+mountHeight);
  near(box('top').min.y*1000,h+mountHeight-25);
  near(box('left-lower').min.x*1000,-587);
  near(box('left-lower').max.x*1000,-527);
  near(box('right-saddle').max.x*1000,600);
  near(box('right-saddle').max.z*1000,287.5);
  near(box('right-foot').max.z*1000,290);
  near(box('left-lower').max.y*1000,mountHeight+465);
  near(box('right-middle').max.y*1000,mountHeight+566+(h-745)/2);
  near(box('handset').min.y*1000,mountHeight+h-52);
  group.rotation.y=-rot*Math.PI/180;group.scale.x=flip?-1:1;group.userData.fid=f.id;group.updateMatrixWorld(true);
  const b=new T.Box3().setFromObject(group,true);
  const parts=G.bodyParts(item);
  assert.equal(parts.length,43);
  for(const [i,axis] of ['x','y','z'].entries()){
   const limits=parts.map(p=>p.vertices.map(v=>v[i]));
   near(Math.min(...limits.map(a=>Math.min(...a))),b.min[axis]*1000);
   near(Math.max(...limits.map(a=>Math.max(...a))),b.max[axis]*1000);
  }
  assert.equal(E.snapshot(T,{groups:[group],camera:new T.PerspectiveCamera()}).meshCount,43);
 }
 const probe={...f,id:'probe',type:'block',w:100,d:100,cx:800,h:850};
 near(S.directional(f,{furniture:[probe]}).r.distance,50);
 const hit=(cx,mountHeight)=>G.volumeOverlap(f,{...probe,cx,h:25,mountHeight});
 assert(!hit(0,300));assert(hit(557,300));assert(hit(605,300));assert(!hit(557,745));
 const fixture=require('./helpers/wall-finish-fixture.cjs').fixture();
 const work={...fixture.work,furniture:[{...f,h:970,mountHeight:20}]};
 const restore=W.create({makeId:()=> 'x',colorFor:()=> '#fff',materials:require('../src/data/catalog.js').materials}).restore;
 let saved=work;
 for(let i=0;i<3;i++){
  saved=restore(J.unpack(J.pack({planId:fixture.plan.id,current:saved,designs:[{name:'DL09',work:saved}],catalog:[]})).current,fixture.plan);
  assert.deepEqual(saved.furniture,work.furniture);
 }
 console.log('PASS DL09 lift, rigid parts, mount, solids, export, snapping and restore');
})().catch(e=>{console.error(e);process.exitCode=1});
