'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {objGeometry,objMaterial}=require('../src/render/model-primitives.js');

(async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
 const T=await import(imports.three);
 const unrelated={positions:[0,0,0, .45,0,0, 0,0,.35]};
 const other=objGeometry(T,unrelated,'505.279.62');
 const ordinary=objMaterial(T,other,'#ccc0a8');
 assert(!other.userData.svartsenapCotton&&ordinary.map===null&&ordinary.normalMap===null);
 assert.equal(ordinary.roughness,.75);

 const geometry=new T.BufferGeometry();
 geometry.userData.svartsenapCotton=true;
 const natural=objMaterial(T,geometry,'#ccc0a8');
 const tinted=objMaterial(T,geometry,'#ad977b');
 assert.equal(natural.roughness,.91);
 assert.deepEqual(natural.normalScale.toArray(),[.35,.35]);
 assert.equal(natural.color.getHexString(),'ccc0a8');
 assert.equal(tinted.color.getHexString(),'ad977b');
 for(const role of ['map','normalMap']){
  const texture=natural[role];
  assert.equal(texture,tinted[role],'both instances must reuse the weave');
  assert(texture.generateMipmaps&&texture.minFilter===T.LinearMipmapLinearFilter);
  assert.equal(texture.wrapS,T.RepeatWrapping);
 }
 assert.equal(natural.map.colorSpace,T.SRGBColorSpace);
 assert.equal(natural.normalMap.colorSpace,T.NoColorSpace);
 const colors=natural.map.image.data.filter((_,i)=>i%4===0);
 assert(Math.min(...colors)>230&&Math.max(...colors)-Math.min(...colors)>=8);
 console.log('PASS imported cotton mat uses shared filtered textures while unrelated OBJ retains its original finish');
})().catch(error=>{console.error(error);process.exitCode=1;});
