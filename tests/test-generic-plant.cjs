'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const model=require('../src/render/legacy-furniture-model.js');
const products=require('../src/core/product-rules.js');
const solids=require('../src/core/furniture-solids.js');
const project=require('../src/core/project-core.js');

(async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
 const T=await import(imports.three);
 const old={id:'test-plant',type:'plant',name:'绿植',w:400,d:350,h:1100,cx:8840,cy:2370,rot:0,color:'#8eaa7c'};
 const moving={...old,id:'test-plant-moved',cx:9100,cy:2400,rot:37,flip:true,mountHeight:275};
 const near=(a,b,tolerance=1e-5)=>assert(Math.abs(a-b)<tolerance,`${a} differs from ${b}`);
 const bounds=(parts)=>({bottom:Math.min(...parts.map(p=>p.vertical.bottom)),top:Math.max(...parts.map(p=>p.vertical.top))});
 for(const f of [old,{...old,w:700,d:700},{...old,w:1200,d:80,h:undefined}]){
  const built=model.build(T,f),shifted=model.build(T,{...f,cx:9100,cy:2400});
  built.updateMatrixWorld(true);
  const trunk=built.getObjectByName('plant-stem');
  const toWorld=(mesh,y)=>mesh.localToWorld(new T.Vector3(0,y,0));
  const trunkEnd=toWorld(trunk,trunk.geometry.parameters.height/2),trunkBase=toWorld(trunk,-trunk.geometry.parameters.height/2);
  const spine=new T.Line3(trunkBase,trunkEnd);
  const leaves=built.children.filter(child=>child.name.startsWith('plant-blade-'));
  assert(leaves.length>=20);
  for(const [k,leaf] of leaves.entries()){
   const stem=built.getObjectByName(`plant-petiole-${k}`),length=stem.geometry.parameters.height;
   const start=toWorld(stem,-length/2),end=toWorld(stem,length/2);
   const {position,normal,color}=leaf.geometry.attributes;
   const leafBase=new T.Vector3().fromBufferAttribute(position,0);
   assert(spine.closestPointToPointParameter(start,false)>0&&spine.closestPointToPointParameter(start,false)<1);
   near(spine.closestPointToPoint(start,true,new T.Vector3()).distanceTo(start),0);
   const petiole=new T.Line3(start,end);
   assert(petiole.closestPointToPointParameter(leafBase,false)>.6&&petiole.closestPointToPointParameter(leafBase,false)<1);
   near(petiole.closestPointToPoint(leafBase,true,new T.Vector3()).distanceTo(leafBase),0);
   assert.equal(leaf.material.vertexColors,true);
   assert(color.array.every(value=>value>0&&value<=1));
   for(let i=0;i<normal.count;i++)near(new T.Vector3().fromBufferAttribute(normal,i).length(),1);
   const edges=new Map(),index=leaf.geometry.index.array;
   for(let i=0;i<index.length;i+=3){
    const [a,b,c]=Array.from(index.slice(i,i+3),j=>new T.Vector3().fromBufferAttribute(position,j));
    assert(T.Triangle.getNormal(a,b,c,new T.Vector3()).lengthSq()>.99);
    for(let j=0;j<3;j++){
     const pair=[index[i+j],index[i+(j+1)%3]].sort((x,y)=>x-y).join(',');
     edges.set(pair,(edges.get(pair)||0)+1);
    }
   }
   assert([...edges.values()].every(count=>count===2),'each leaf is closed and manifold');
   assert.deepEqual(position.array,shifted.getObjectByName(leaf.name).geometry.attributes.position.array);
  }
  const box=new T.Box3().setFromObject(built,true),numeric=bounds(solids.parts(f));
  near(box.min.y*1000,numeric.bottom,.01);
  near(box.max.y*1000,numeric.top,.01);
  assert(box.min.x>=-f.w/2000&&box.max.x<=f.w/2000);
  assert(box.min.z>=-f.d/2000&&box.max.z<=f.d/2000);
 }
 const normalRange=products.vertical(old),movedRange=products.vertical(moving);
 near(movedRange.bottom,normalRange.bottom+275);
 near(movedRange.top,normalRange.top+275);
 assert.deepEqual(bounds(solids.parts(moving)),{bottom:movedRange.bottom,top:movedRange.top});
 assert.equal(products.definition(old).solidModel.geometryVersion,1);
 const reopened=project.unpack(project.pack({planId:'p1',current:{furniture:[old,moving]},designs:[],catalog:[]}));
 assert.deepEqual(reopened.current.furniture,[old,moving]);
 console.log('PASS generic plant stem and leaf connectivity, closed blades, placement-independent geometry, solids, elevation and project round trip');
})().catch(error=>{console.error(error);process.exitCode=1;});
