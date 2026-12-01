'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {create}=require('../src/render/model-primitives.js');
const asset=require('../src/data/rug-pile-texture.js');

async function checkRug(){
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const three=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three;
 const T=await import(three);
 const {applyRugPile,box,mat}=create(T);
 const tint=mat('#d9cbb8',{roughness:1});
 const outer=box(2.4,.01,1.7,tint),inner=box(2.14,.002,1.44,tint);
 outer.castShadow=false;
 outer.userData.floorContactReceiver=true;
 const positions=outer.geometry.attributes.position.array.slice();
 applyRugPile(outer);
 applyRugPile(inner);
 assert.equal(outer.material,inner.material,'surfaces with the same base material share their textured material');
 const otherColor=box(1,.01,1,mat('#93837b',{roughness:1}));
 applyRugPile(otherColor);
 const {map,normalMap,color}=outer.material;
 assert.notEqual(otherColor.material,outer.material);
 assert.equal(otherColor.material.map,map);
 assert.equal(otherColor.material.normalMap,normalMap);
 assert.equal(map.colorSpace,T.SRGBColorSpace);
 assert.equal(normalMap.colorSpace,T.NoColorSpace);
 for(const texture of [map,normalMap]){
  assert.equal(texture.image.data.byteLength,128*128*4);
  assert.equal(texture.wrapS,T.RepeatWrapping);
  assert.equal(texture.wrapT,T.RepeatWrapping);
  assert.equal(texture.minFilter,T.LinearMipmapLinearFilter);
  assert(texture.generateMipmaps);
 }
 assert.deepEqual(outer.geometry.attributes.position.array,positions);
 assert.equal(outer.castShadow,false);
 assert.equal(outer.receiveShadow,true);
 assert.equal(outer.userData.floorContactReceiver,true);
 assert.equal(outer.material.roughness,1);
 assert.equal(outer.material.userData.floorReflectance,'#d9cbb8');
 for(const channel of ['r','g','b'])assert(Math.abs(color[channel]*asset.linearMean-tint.color[channel])<1e-7);
 const bytes=Buffer.from(asset.pixels,'base64');
 for(let channel=0;channel<3;channel++){
  const values=Array.from({length:asset.size**2},(_,i)=>bytes[3*i+channel]);
  const mean=values.reduce((sum,value)=>sum+value,0)/values.length;
  let repeat=0,energy=0;
  for(let i=0;i<values.length;i++){
   const x=i%asset.size,row=i-x;
   const value=values[i]-mean;
   repeat+=value*(values[row+(x+8)%asset.size]-mean);
   energy+=value*value;
  }
  assert(energy>0&&repeat/energy<.65,'the scanned tuft variation is retained without the old strong repeat');
 }
 for(const surface of [outer,inner]){
  const {uv,position,normal}=surface.geometry.attributes;
  const corner=Array.from({length:normal.count},(_,i)=>i).find(i=>normal.getY(i)===1&&position.getX(i)>0&&position.getZ(i)>0);
  assert(Math.abs(uv.getX(corner)*.16-position.getX(corner))<1e-7);
  assert(Math.abs(uv.getY(corner)*.16+position.getZ(corner))<1e-7);
 }
 console.log('rug pile: shared offline maps, material tint, metre UVs and contact flags passed');
}

checkRug().catch(error=>{console.error(error);process.exitCode=1;});
