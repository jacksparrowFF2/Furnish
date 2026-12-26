'use strict';
const {input:verificationInput}=require('../scripts/lib/verification-inputs.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),C=require('../src/core/side-table-core.js'),P=require('../src/core/product-rules.js'),M=require('../src/core/cabinet-motion.js'),G=require('../src/core/layout-geometry.js'),S=require('../src/core/snapping.js'),D=require('../src/core/design-core.js'),J=require('../src/core/project-core.js'),A=require(verificationInput('projects/1601/assets/runtime/side-table-blender-asset.js'));
const f={id:'side',name:'边几',type:'sidetable_tmall_635382906309',cx:2500,cy:2500,w:680,d:300,h:612,rot:0,color:'#bd8e5d'},near=(a,b)=>assert(Math.abs(a-b)<.003,`${a} != ${b}`),plan={id:'p',walls:[],wins:[],doors:[],beams:[],rooms:[{id:'r',poly:[[0,0],[8000,0],[8000,8000],[0,8000]]}],ceilingHeight:3000};
assert.equal(A.parts.length,35);assert.equal(A.sourceSha256,crypto.createHash('sha256').update(fs.readFileSync(require.resolve(verificationInput('projects/1601/assets/models/side-table/side-table-v1.glb')))).digest('hex'));assert.deepEqual(A.motions.map(p=>p.role).sort(),['lower','upper']);
const bounds=parts=>[0,1,2].map(k=>[Math.min(...parts.flatMap(p=>p.vertices.map(v=>v[k]))),Math.max(...parts.flatMap(p=>p.vertices.map(v=>v[k])))]);
for(const dims of [{w:680,d:300,h:612},{w:850,d:400,h:800},{w:500,d:180,h:560}]){
 const item={...f,...dims},parts=M.solidParts(item),b=bounds(parts);assert.equal(parts.length,35);for(const [k,n]of [[0,dims.w],[1,dims.h],[2,dims.d]])near(b[k][1]-b[k][0],n);
 const stone=parts.find(p=>p.partRole==='stone');near(stone.vertical.top-stone.vertical.bottom,11);
 const all=C.reference(item);near(all.find(p=>p.name==='top-apron-1').center[1]-20.5-(all.find(p=>p.name==='shelf').center[1]+10),185);
 const byName=n=>parts.find(p=>p.partRole===n),fixed=parts.filter(p=>!/^upper-|^lower-/.test(p.partRole));
 for(const phase of [0,.5,1]){const {T,point}=require('../src/core/model-solid-recorder.js'),model=require('../src/render/side-table-model.js').build(T,item);model.children.find(p=>p.name==='drawer-upper').position.x=-C.travel(item)*phase/1000;const moving=[];model.traverse(n=>{if(n.name?.startsWith('upper-')&&n.geometry){const a=n.geometry.attributes.position.array,vertices=[];for(let i=0;i<a.length;i+=3)vertices.push(point(n,a.slice(i,i+3)).map(v=>v*1000));moving.push({vertices});}});const b=bounds(moving);for(const p of fixed){const r=bounds([p]),overlap=r.every((v,k)=>Math.min(v[1],b[k][1]+(k===0?item.cx:k===2?item.cy:0))-Math.max(v[0],b[k][0]+(k===0?item.cx:k===2?item.cy:0))>.003);assert(!overlap,'Drawer passes through fixed structure: '+p.partRole);}}
}
const refs=C.reference(),top=refs.find(p=>p.name==='upper-bottom'),side=refs.find(p=>p.name==='upper-side-1'),back=refs.find(p=>p.name==='upper-back'),front=refs.find(p=>p.name==='upper-front');near((back.center[0]-6)-(front.center[0]+9),240);near(side.center[2]*2-12,220);near(side.size[1],80);
for(const rot of [0,37,90,180])for(const flip of [false,true]){const item={...f,rot,flip},a=rot*Math.PI/180,world=(x,z)=>{x*=flip?-1:1;return [2500+x*Math.cos(a)-z*Math.sin(a),2500+x*Math.sin(a)+z*Math.cos(a)];},at=world(-440,116),block={id:'block',name:'障碍',type:'block',cx:at[0],cy:at[1],w:20,d:20,h:20,mountHeight:270,rot},open={...item,sideTableUpperOpen:true};assert(!G.volumeOverlap(item,block));assert(G.volumeOverlap(open,block));assert(J.spaceCheck(plan,[item,block],{scanPassages:false}).some(i=>i.section==='side-table:upper'&&!i.pending));assert(!G.volumeOverlap(open,{...block,mountHeight:700}));}
const empty={id:'inside',type:'block',name:'格内设备',cx:2620,cy:2500,w:150,d:150,h:100,mountHeight:100,rot:0};assert(!G.volumeOverlap(f,empty));assert(!G.volumeOverlap(f,{...empty,mountHeight:375}));assert(G.volumeOverlap(f,{...empty,mountHeight:374}));assert(!G.volumeOverlap(f,{...empty,mountHeight:700}));assert(G.volumeOverlap(f,{...empty,type:'unknown-device',h:undefined,mountHeight:374}));const zone=C.openingZones(f)[1],inside=[[2250,2490],[2270,2490],[2270,2510],[2250,2510]];assert(require('../src/core/cabinet-core.js').openingIntersects(zone,inside,{bottom:270,top:280},J.intersects));assert(require('../src/core/cabinet-core.js').openingIntersects(zone,inside,null,J.intersects));assert(!require('../src/core/cabinet-core.js').openingIntersects(zone,inside,{bottom:700,top:710},J.intersects));assert(G.volumeOverlap(f,{...empty,cx:2480,mountHeight:150}));
const barrier={id:'external',type:'block',cx:2000,cy:2500,w:100,d:1000,h:1000,rot:0};near(S.directional(f,{furniture:[barrier]}).l.distance,110);
const open={...f,sideTableUpperOpen:true,sideTableLowerOpen:true};assert.equal(D.replaceFurniture(open,{...f,type:'sidetable'}).sideTableUpperOpen,undefined);assert.equal(P.value(f,'sideTableUpperOpen'),false);assert.throws(()=>P.validateField(f,'sideTableUpperOpen',1));assert.throws(()=>P.validate({...f,w:499}));
const fingerprint=J.checkFingerprint({kind:'cabinetdrawer',id:f.id},plan,[f],800);assert.notEqual(fingerprint,J.checkFingerprint({kind:'cabinetdrawer',id:f.id},plan,[open],800));assert.equal(fingerprint,J.checkFingerprint({kind:'cabinetdrawer',id:f.id},plan,[{...f,color:'#fff',price:10}],800));
console.log('PASS side table: 35 production meshes, dimensions/thickness/net clearances, drawer inner dimensions, rigid travel/self collision, rotated/mirrored sweep and solid collision, containment/penetration/contact/height, directional spacing, validation/replacement/confirmation');

(async()=>{
 const html=fs.readFileSync('index.html','utf8');
 const {imports}=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
 const T=await import(imports.three);
 const {build}=require('../src/render/side-table-model.js');
 const wood=new T.MeshStandardMaterial({color:'#765239',roughness:.55});
 const production=build(T,{...f,color:'#765239'},{wood}),preview=build(T,f);
 const find=(model,name)=>model.getObjectByName(name);
 const grain=find(production,'post-1-1').material.map,stone=find(production,'stone').material.map;
 assert(grain?.isDataTexture&&stone?.isDataTexture&&grain!==stone);
 assert.equal(wood.map,null,'shared material passed by the app stays unmodified');
 assert.equal(find(preview,'post-1-1').material.map,grain,'preview uses the same production texture');
 assert.equal(find(preview,'stone').material.map,stone);
 assert.equal(find(production,'castor-1-1').material.map,null);
 assert.equal(find(production,'upper-front').material.color.getHexString(),'765239');
 for(const [name,along,face] of [['post-1-1',1,2],['top-apron-1',0,2],['upper-front',2,0]]){
  const {position,normal,uv}=find(production,name).geometry.attributes;
  const sample=[];
  for(let i=0;i<position.count;i++)if(Math.abs(normal.array[i*3+face])>.99999)sample.push(i);
  assert(sample.length>2,name);
  const offset=uv.getY(sample[0])-position.array[sample[0]*3+along]/.64;
  for(const i of sample)assert(Math.abs(uv.getY(i)-position.array[i*3+along]/.64-offset)<1e-5,name);
 }
 console.log('PASS side table production wood and stone maps, recolor, shared preview and board grain directions');
})().catch(error=>{console.error(error);process.exitCode=1;});
