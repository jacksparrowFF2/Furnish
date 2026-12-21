'use strict';
const assert=require('node:assert/strict'),P=require('../src/core/product-rules.js'),E=require('../src/core/electrical-core.js');
const S=require('../src/core/furniture-solids.js'),asset=require('../src/io/model-assets.js').local('switch-tplink-sg1008d-blender-asset.js');
const f={type:'switch_tplink_sg1008d',id:'sw',name:'TL-SG1008D',w:158,d:100,h:25,rot:0,cx:0,cy:0,mountHeight:0};
assert.equal(P.initial({type:f.type}).mountHeight,0);
const plan={furnitureDatum:'survey',rooms:[]};
for(let jack=1;jack<=8;jack++){
 const end=E.switchJack(f,jack,plan,[f]);
 const frame=asset.parts.filter(p=>p.name.startsWith('RJ45-'+jack+' rail')).flatMap(p=>p.positions);
 assert.ok(frame.length);
 const bounds=[0,1,2].map(i=>frame.filter((_,j)=>j%3===i).map(x=>x*1000));
 const center=arr=>(Math.min(...arr)+Math.max(...arr))/2;
 assert.ok(Math.abs(center(bounds[0])-end.x)<.001);
 assert.ok(Math.abs(center(bounds[1])-end.z)<.001);
 assert.ok(Math.abs(Math.max(...bounds[2])-end.y)<.001);
 for(const flip of [false,true]){
  const g={...f,rot:270,flip,mountHeight:42};
  assert.deepEqual(E.switchJack(g,jack,plan,[g]),{furnitureId:'sw',jack,x:50,y:flip?end.x:-end.x,z:55.5});
 }
}
for(const mountHeight of [0,42]){
 const mesh=S.parts({...f,mountHeight});
 assert.equal(mesh.length,asset.parts.length);
 const y=mesh.flatMap(p=>p.vertices.map(v=>v[1]));
 assert.ok(Math.abs(Math.min(...y)-mountHeight)<.001&&Math.abs(Math.max(...y)-mountHeight-25)<.001);
}
console.log('PASS SG1008D eight production jack centres, orientation and elevation');
