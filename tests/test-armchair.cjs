'use strict';
const {input:verificationInput}=require('../scripts/lib/verification-inputs.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),url=require('node:url');
const berlin=process.argv.includes('--berlin');
const A=require(verificationInput(berlin?'projects/1601/assets/runtime/armchair-berlin-blender-asset.js':'projects/1601/assets/runtime/armchair-blender-asset.js')),M=require('../src/render/armchair-model.js'),P=require('../src/core/product-rules.js'),G=require('../src/core/layout-geometry.js'),S=require('../src/core/snapping.js'),J=require('../src/core/project-core.js');
const f={id:'chair',name:'单人沙发',type:berlin?'armchair_yeswood_berlin':'armchair_yeswood_y09hs',w:berlin?710:725,d:berlin?850:900,h:berlin?845:905,cx:0,cy:0,rot:0,color:'#be9465'},near=(a,b)=>assert(Math.abs(a-b)<.003,`${a} != ${b}`);
assert.equal(A.sourceSha256,crypto.createHash('sha256').update(fs.readFileSync(require.resolve(verificationInput(berlin?'projects/1601/assets/models/armchair-berlin/v3/armchair-berlin-v1.glb':'projects/1601/assets/models/armchair/v4/armchair-v1.glb')))).digest('hex'));
assert.equal(A.parts.length,28);assert.equal(new Set(A.parts.map(p=>p.identity)).size,28);assert.equal(P.height({...f,h:undefined}),berlin?845:905);
if(berlin){assert(A.parts.some(p=>p.name==='waist-pillow'));assert.equal(A.parts.filter(p=>p.name.startsWith('straight-arm')).length,2);assert(!A.parts.some(p=>p.name==='back-headrest'));}
if(berlin){const seat=A.parts.find(p=>p.name==='seat-cushion');for(const [axis,size]of [[0,620],[2,710]]){const v=seat.positions.filter((_,i)=>i%3===axis);near((Math.max(...v)-Math.min(...v))*1000,size);}const rail=A.parts.find(p=>p.name==='seat-front-rail').positions.filter((_,i)=>i%3===1);assert(Math.max(...rail)*1000>=310,'Frame must support the seat cushion');}
const seatY=A.parts.find(p=>p.name==='seat-cushion').positions.filter((_,i)=>i%3===1);near(Math.max(...seatY)*1000,460);near((Math.max(...seatY)-Math.min(...seatY))*1000,berlin?150:120);
for(const p of A.parts){assert(p.positions.every(Number.isFinite));assert.equal(p.positions.length,p.normals.length);for(let i=0;i<p.normals.length;i+=3)near(Math.hypot(...p.normals.slice(i,i+3)),1);}
(async()=>{
const T=await import(JSON.parse(fs.readFileSync(require.resolve('../index.html'),'utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three);
for(const dimensions of [{},{w:f.w*1.2,d:f.d*1.2,h:f.h*1.2}]){
 const item={...f,...dimensions},model=M.build(T,item),b=new T.Box3().setFromObject(model);near(b.min.y,0);for(const [axis,size]of [['x',item.w],['y',item.h],['z',item.d]])near((b.max[axis]-b.min[axis])*1000,size);
 assert.equal(model.userData.furnishAsset,berlin?'armchair-yeswood-berlin@1':'armchair-yeswood-y09hs@1');assert.equal(model.children.length,28);
 for(const mesh of model.children){assert(mesh.geometry.index.count>0);assert.equal(mesh.userData.furnishStablePart,(berlin?'armchair-berlin-v1:':'armchair-v1:')+mesh.name);}
 if(berlin){
  const fabric=model.children.filter(mesh=>mesh.material.normalMap);
  assert.equal(fabric.length,6,'Only the Berlin fabric and piping use the weave');
  const weave=fabric[0].material.normalMap;
  assert(weave.generateMipmaps&&weave.minFilter===T.LinearMipmapLinearFilter);
  const fabricColor=fabric[0].material.map;
  assert(fabricColor.generateMipmaps&&fabricColor.colorSpace===T.SRGBColorSpace);
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  const q=new T.Vector2(),r=new T.Vector2(),s=new T.Vector2();
  for(const mesh of fabric){
   const {position,uv}=mesh.geometry.attributes;
   assert.equal(mesh.material.normalMap,weave);
   assert.equal(mesh.material.map,fabricColor);
   for(let i=0;i<position.count;i+=3){
    a.fromBufferAttribute(position,i);b.fromBufferAttribute(position,i+1).sub(a);c.fromBufferAttribute(position,i+2).sub(a);
    q.fromBufferAttribute(uv,i);r.fromBufferAttribute(uv,i+1).sub(q);s.fromBufferAttribute(uv,i+2).sub(q);
    const area=b.cross(c).length();
    if(area>1e-10)assert((r.x*s.y-r.y*s.x)*.008**2>=.57*area,'UVs cannot collapse on side panels or flip the weave normals');
   }
  }
  const rail=model.getObjectByName('seat-front-rail');
  const {position,uv}=rail.geometry.attributes;
  assert(rail.material.map.generateMipmaps&&rail.material.map.minFilter===T.LinearMipmapLinearFilter);
  let frontFaces=0;
  for(let i=0;i<position.count;i+=3){
   a.fromBufferAttribute(position,i);b.fromBufferAttribute(position,i+1).sub(a);c.fromBufferAttribute(position,i+2).sub(a);
   b.cross(c);
   const area=b.length();
   if(area<=1e-10||Math.abs(b.z)<.9*area)continue;
   frontFaces++;
   q.fromBufferAttribute(uv,i);r.fromBufferAttribute(uv,i+1).sub(q);s.fromBufferAttribute(uv,i+2).sub(q);
   assert(Math.abs(r.cross(s))>=12*area,'Wood grain must cover the forward and rearward faces of the front rail');
  }
  assert(frontFaces>0);
  for(const name of ['straight-arm--1','straight-arm-1'])assert.equal(model.getObjectByName(name).material.roughness,.64);
  assert.equal(rail.material.roughness,A.parts.find(p=>p.name===rail.name).material.roughness);
 }
}
for(const rot of [0,37,90])for(const flip of [false,true]){
 const item={...f,rot,flip},bounds=G.bbox(G.footprints(item).flat()),wall={id:'wall',type:'block',cx:bounds[2]+150,cy:0,w:100,d:2500,h:1500,rot:0};
 near(S.directional(item,{furniture:[wall]}).r.distance,100);assert(!G.volumeOverlap(item,wall));
 const enclosing={...wall,cx:0,w:2000,d:2000};assert(G.volumeOverlap(item,enclosing));assert(S.directional(item,{furniture:[enclosing]}).r.containedBoundary);
 const solid={id:'solid',type:'block',cx:0,cy:0,w:100,d:100,h:100,mountHeight:380,rot:0};assert(G.volumeOverlap(item,solid));assert(!G.volumeOverlap(item,{...solid,mountHeight:1100}));
 const snap={grid:1,scale:1,wallSnap:true,guides:false,rects:[[0,-1500,0,1500]],furniture:[]},half=-bounds[0];near(S.move(item,half+6,0,snap).position[0],half);
}
const parts=G.bodyParts(f);assert.equal(parts.length,28);assert(parts.every(p=>p.vertices?.length&&p.faces?.length));
const seatZ=A.parts.filter(p=>['seat-cushion','seat-front-seam'].includes(p.name)).flatMap(p=>p.positions.filter((_,i)=>i%3===2)),front=Math.max(...seatZ)*1000,contact={id:'contact',type:'block',cx:0,cy:front+50,w:100,d:100,h:30,mountHeight:385,rot:0};
assert(!G.volumeOverlap(f,contact));assert(G.volumeOverlap(f,{...contact,cy:contact.cy-.1}));assert(G.volumeOverlap(f,{...contact,type:'unknown-device',h:undefined,cy:0}));
const noDrift=J.validateWork({furniture:[f]});assert.deepEqual(J.validateWork(noDrift),noDrift);
const packed=J.pack({planId:'chair-plan',current:{furniture:[f]},designs:[{name:'沙发方案',work:{furniture:[f]}}],catalog:[]}),restored=J.unpack(packed);assert.deepEqual(restored.current.furniture,[f]);assert.deepEqual(restored.designs[0].work.furniture,[f]);
console.log('PASS armchair provenance, 28 production parts, bounds, resize, defaults, normals, rotation/mirror, spacing, containment, collision/height, snapping and project/named-design roundtrip');
})().catch(e=>{console.error(e);process.exitCode=1;});
