'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),E=require('../src/io/blender-export.js');
(async()=>{
 const T=await import(JSON.parse(fs.readFileSync(require.resolve('../index.html'),'utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three);
 const source=new T.BoxGeometry(.7,.4,.9),a=new T.MeshStandardMaterial({color:'#123456'}),b=new T.MeshPhysicalMaterial({color:'#abcdef',transmission:.5}),root=new T.Group(),camera=new T.PerspectiveCamera();root.userData.fid='shared';
 const meshes=[];for(let i=0;i<100;i++){const m=new T.Mesh(source.clone(),i%2?a:b);m.position.set(i*.1,.2,-.3);m.rotation.y=i*.01;m.scale.x=i%3?-1:1;m.userData.furnishPartToken='part:'+i;root.add(m);meshes.push(m);}
 const originalGeometry=meshes[0].geometry,saved=Array.from(source.attributes.position.array);
 originalGeometry.setAttribute('furnishReceiverUv',new T.Float32BufferAttribute(new Float32Array(originalGeometry.attributes.position.count*2).fill(.4),2));
 originalGeometry.setAttribute('furnishReceiverAnchor',originalGeometry.attributes.position.clone());
 const copy=E.snapshot(T,{groups:[root],camera}),out=copy.scene.children.filter(o=>o.isMesh);
 assert(!out[0].geometry.attributes.furnishReceiverUv&&originalGeometry.attributes.furnishReceiverUv,'render-only receiver coordinates stay in the live scene');
 assert(!out[0].geometry.attributes.furnishReceiverAnchor&&originalGeometry.attributes.furnishReceiverAnchor,'the solved receiver pose stays in the live scene');
 assert.equal(out.length,100);assert.equal(new Set(out.map(m=>m.geometry)).size,100,'public snapshots own independent geometry');assert.notEqual(out[0].geometry,source);assert.notEqual(out[0].geometry.attributes.position.array,source.attributes.position.array,'snapshot is independent of live edits');assert.equal(new Set(out.map(m=>m.userData.furnishPartKey)).size,100);assert.equal(new Set(out.map(m=>m.material)).size,2,'material assignments remain independent');
 for(let i=0;i<out.length;i++){assert(out[i].matrix.equals(meshes[i].matrixWorld));for(const key of Object.keys(source.attributes))assert.deepEqual(out[i].geometry.attributes[key].array,source.attributes[key].array);assert.deepEqual(out[i].geometry.index.array,source.index.array);}
 let ownedDisposals=0,sourceDisposals=0;for(const m of out)m.geometry.addEventListener('dispose',()=>ownedDisposals++);source.addEventListener('dispose',()=>sourceDisposals++);
 originalGeometry.attributes.position.setX(0,123);assert.equal(out[0].geometry.attributes.position.getX(0),saved[0],'asynchronous export snapshot stays frozen');const next=E.snapshot(T,{groups:[root],camera});assert.equal(next.scene.children[0].geometry.attributes.position.getX(0),123,'next snapshot sees new geometry');assert.notEqual(next.scene.children[0].geometry,out[0].geometry,'no cross-export cache');next.dispose();copy.dispose();assert.equal(ownedDisposals,100);originalGeometry.attributes.position.setX(0,saved[0]);assert.equal(sourceDisposals,0);
 const sheared=new T.Group();sheared.scale.set(-1.2,.8,1.1);sheared.rotation.y=.57;for(let i=0;i<2;i++){const m=new T.Mesh(source,a);m.rotation.set(.17,.23+i*.1,.31);sheared.add(m);}const affine=E.snapshot(T,{groups:[sheared],camera}),parts=affine.scene.children.filter(o=>o.isMesh);assert.notEqual(parts[0].geometry,parts[1].geometry,'distinct residual shear owns distinct geometry');affine.dispose();
 // Read the real production GLB with an independent loader. Reuse must not
 // merge per-node identity, transform, material, or mirrored geometry.
 require('../vendor/three-r160/gltf-exporter.offline.js');const previousReader=globalThis.FileReader;
 globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();});}};
 try{
  const oldX=originalGeometry.attributes.position.getX(0),encoding=E.encode(T,{groups:[root],camera});originalGeometry.attributes.position.setX(0,oldX+1000);const encoded=await encoding;originalGeometry.attributes.position.setX(0,oldX);const jsonLength=new DataView(encoded.buffer).getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(encoded.buffer,20,jsonLength)));
  const thin=doc.materials.find(m=>m.extensions?.KHR_materials_transmission);
  assert.equal(thin.extensions.KHR_materials_transmission.transmissionFactor,.5);
  assert.equal(thin.extensions.KHR_materials_volume,undefined);
  assert(!doc.extensionsUsed.includes('KHR_materials_volume'));
  const bulk=new T.Group();bulk.userData.fid='optics';
  for(const [i,attenuationDistance] of [2,Infinity].entries()){
   const mesh=new T.Mesh(source,new T.MeshPhysicalMaterial({transmission:.8,thickness:.004,attenuationDistance}));
   mesh.userData.furnishPartToken='bulk:'+i;bulk.add(mesh);
  }
  const volumeExport=await E.encode(T,{groups:[bulk],camera});
  const volumeLength=new DataView(volumeExport.buffer).getUint32(12,true);
  const volumeDoc=JSON.parse(new TextDecoder().decode(new Uint8Array(volumeExport.buffer,20,volumeLength)));
  const volumes=volumeDoc.materials.map(m=>m.extensions.KHR_materials_volume);
  assert.deepEqual(volumes.map(v=>v.thicknessFactor),[.004,.004]);
  assert.deepEqual(volumes.map(v=>v.attenuationDistance),[2,undefined]);
  // Change a byte deliberately outside the sampled hash positions. The full
  // comparison must reject this collision rather than merge nearby vertices.
  const negative=new T.Group();negative.userData.fid='negative';for(let i=0;i<2;i++){const geometry=source.clone();if(i)new Uint8Array(geometry.attributes.position.array.buffer)[1]^=1;const node=new T.Mesh(geometry,a);node.userData.furnishPartToken='negative:'+i;negative.add(node);}const collision=await E.encode(T,{groups:[negative],camera}),size=new DataView(collision.buffer).getUint32(12,true),collisionDoc=JSON.parse(new TextDecoder().decode(new Uint8Array(collision.buffer,20,size)));assert.equal(collisionDoc.meshes.length,2,'sample-hash collision cannot merge different vertex bits');
  assert.equal(doc.nodes.filter(n=>n.mesh!==undefined).length,100);assert.equal(doc.meshes.length,2,'byte-identical source geometries share export data without merging nodes');
  assert(doc.meshes.every(m=>m.primitives.every(p=>!Object.keys(p.attributes).some(key=>key.startsWith('_FURNISHRECEIVER')))));
  const {GLTFLoader}=await import('../vendor/lighting-preview/three/examples/jsm/loaders/GLTFLoader.js'),gltf=await new GLTFLoader().parseAsync(encoded.buffer,'');gltf.scene.updateMatrixWorld(true);const restored=[];gltf.scene.traverse(o=>{if(o.isMesh)restored.push(o);});assert.equal(restored.length,100);
  for(const node of restored){const i=Number(node.userData.furnishPartKey.split(':').at(-1)),original=meshes[i];assert.equal(node.userData.furnishId,'shared');assert.equal(node.material.color.getHex(),original.material.color.getHex());for(let j=0;j<source.attributes.position.count;j++){const x=new T.Vector3().fromBufferAttribute(source.attributes.position,j).applyMatrix4(original.matrixWorld),y=new T.Vector3().fromBufferAttribute(node.geometry.attributes.position,j).applyMatrix4(node.matrixWorld);assert(x.distanceTo(y)<1e-5,'actual GLB world vertices stay exact within TRS serialization tolerance');}}
 }finally{if(previousReader)globalThis.FileReader=previousReader;else delete globalThis.FileReader;}
 console.log('PASS synchronous export array reuse, exact attributes/indices/transforms, per-node identities/materials, source isolation, fresh snapshots, shear ownership and disposal');
})().catch(e=>{console.error(String(e.stack||e).replace(/data:text\/javascript;base64,[A-Za-z0-9+/=]+/g,'three-r160'));process.exitCode=1;});
