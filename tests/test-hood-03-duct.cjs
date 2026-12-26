'use strict';
const {input:verificationInput}=require('../scripts/lib/verification-inputs.cjs');
const assert=require('node:assert/strict');
const Products=require('../src/core/product-rules.js');
const Geometry=require('../src/core/layout-geometry.js');
const Asset=require(verificationInput('projects/1601/assets/runtime/hood-03-blender-asset.js'));
const Design=require('../src/core/design-core.js');

const type='rangehood_fotile_03_jcd10ta';
const hood={id:'hood',type,name:'03-JCD10TA',w:900,d:355,h:515,cx:2000,cy:2000,rot:0,mountHeight:1300,color:'#111214'};
const near=(actual,expected)=>assert(Math.abs(actual-expected)<.002,`${actual} != ${expected}`);
const Motion=require('../src/core/hood-motion-core.js');
const recorder=require('../src/core/model-solid-recorder.js');
const model=require('../src/render/fotile-model.js');
assert.equal(Asset.version,2);
assert.equal(Products.definition(hood).solidModel.geometryVersion,Asset.version);
const walls=Motion.spec(hood).parts.filter(p=>p.section==='fan');
assert.equal(walls.length,4);
for(const wall of walls){
 const part=Asset.parts.find(p=>p.name===wall.name);
 assert.equal(part.identity,'hood-03-v1:'+wall.name);
 assert.equal(part.positions.length,188*9);
 assert.equal(part.material.color,'#aeb2b5');
 near(part.material.metalness,1);near(part.material.roughness,.35);
 for(let axis=0;axis<3;axis++){
  const values=part.positions.filter((_,i)=>i%3===axis).map(v=>v*1000);
  const low=wall.center[axis]-wall.size[axis]/2;
  near(Math.min(...values),low);near(Math.max(...values),low+wall.size[axis]);
  assert(values.some(v=>Math.abs(v-low-.3)<.001));
 }
}
for(const hoodPanelOpen of [false,true]){
 const reflected=[];
 const group=model.build(recorder.T,{...hood,mountHeight:1282.5,rot:180,hoodPanelOpen},{coverMaterial:(color,props)=>{
  reflected.push(color);return props;
 }});
 assert.deepEqual(reflected,Array(4).fill('#aeb2b5'));
 near(group.children[0].position.y,1.2825);
}
const ductPart=f=>Geometry.bodyParts(f).find(p=>p.partRole==='exhaust-duct');
for(const [rot,flip] of [[0,false],[37,false],[180,true]]){
 const f={...hood,rot,flip};
 const duct=ductPart(f);
 assert(duct);
 near(duct.vertical.bottom,1815);
 near(duct.vertical.top,2515);
 const phi=rot*Math.PI/180,x=flip?79:-79,z=-18.5;
 const [cx,cy]=[f.cx+x*Math.cos(phi)-z*Math.sin(phi),f.cy+x*Math.sin(phi)+z*Math.cos(phi)];
 const obstacle={id:'board',type:'block',cx,cy,w:60,d:60,h:18,rot,mountHeight:2350};
 assert(Geometry.volumeOverlap(f,obstacle));
 assert(!Geometry.volumeOverlap(f,{...obstacle,mountHeight:2520}));
 assert(!Geometry.volumeOverlap(f,{...obstacle,cx:cx+180}));
 const open=ductPart({...f,hoodPanelOpen:true});
 assert.deepEqual(open.p,duct.p);
 const elevated=ductPart({...f,mountHeight:1400});
 near(elevated.vertical.top,2615);
}
const resized=ductPart(Design.resizeFurniture(hood,{h:550,d:375}));
near(resized.vertical.top-resized.vertical.bottom,700);
assert.equal(Products.hoodInstallation(hood).duct.collarDiameter,184);
assert.equal(Products.hoodInstallation({...hood,type:'rangehood_fotile_jcd10ta'}).duct,undefined);
const tube=Asset.parts.find(p=>p.name==='exhaust-duct'),positions=tube.positions;
near(tube.material.roughness,.34);near(tube.material.metalness,.82);
for(let i=0;i<positions.length;i+=3){
 const radial=Math.hypot(positions[i]+.079,positions[i+2]+.0185);
 assert(radial>=.0949&&radial<=.1001);
}
console.log('PASS 03-JCD10TA production duct offset, tube wall, collision, motion isolation, resizing and elevation');
