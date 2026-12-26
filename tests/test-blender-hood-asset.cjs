'use strict';
const {input:verificationInput}=require('../scripts/lib/verification-inputs.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),C=require('../src/core/hood-motion-core.js'),P=require('../src/core/product-rules.js'),G=require('../src/core/layout-geometry.js'),M=require('../src/core/cabinet-motion.js'),S=require('../src/core/snapping.js'),Project=require('../src/core/project-core.js'),Model=require('../src/render/hood-asset-model.js'),A=require(verificationInput('projects/1601/assets/runtime/hood-blender-asset.js'));
const f={id:'hood',name:'JCD10TA',type:'rangehood_fotile_jcd10ta',cx:2500,cy:2500,w:900,d:350,h:520,mountHeight:1315,rot:0,color:'#111214'},plan={id:'test',walls:[],doors:[],wins:[],beams:[],rooms:[{id:'room',poly:[[0,0],[8000,0],[8000,8000],[0,8000]]}],ceilingHeight:3000},near=(a,b,e=.002)=>assert(Math.abs(a-b)<e,`${a} != ${b}`);
assert.equal(A.parts.length,27);assert.equal(A.sourceSha256,crypto.createHash('sha256').update(fs.readFileSync(require.resolve(verificationInput('projects/1601/assets/models/hood/v3/hood-v1.glb')))).digest('hex'));assert.deepEqual(A.motions.map(m=>[m.role,m.axis,m.pivot]),[['panel','x',[0,345,171]]]);
assert.equal(A.version,3);
assert.equal(P.definition(f).solidModel.geometryVersion,A.version);
assert.notEqual(P.definition({type:'rangehood_fotile_03_jcd10ta'}).solidModel.geometryVersion,A.version);
const cover=A.parts.find(p=>p.name==='chimney-cover');
assert.equal(cover.positions.length,188*9);
assert.equal(cover.material.color,'#aeb2b5');
assert.equal(cover.material.metalness,1);
near(cover.material.roughness,.35,1e-6);
for(const [axis,min,max] of [[0,-240,240],[1,345,520],[2,-175,135]]){
 const positions=cover.positions.filter((_,i)=>i%3===axis).map(v=>v*1000);
 near(Math.min(...positions),min);near(Math.max(...positions),max);
 for(const edge of [min+.3,max-.3])assert(positions.some(v=>Math.abs(v-edge)<.001),'missing 0.3 mm edge');
}
for(const rot of [0,37,90,180])for(const flip of [false,true]){const host={...f,rot,flip},world=(x,z)=>{x*=flip?-1:1;const a=rot*Math.PI/180;return [host.cx+x*Math.cos(a)-z*Math.sin(a),host.cy+x*Math.sin(a)+z*Math.cos(a)];},at=world(0,218),obstacle={id:'block',name:'障碍',type:'block',w:120,d:15,h:30,mountHeight:1370,cx:at[0],cy:at[1],rot,flip},open={...host,hoodPanelOpen:true};assert(!G.volumeOverlap(host,obstacle));assert(G.volumeOverlap(open,obstacle));assert.equal(G.collisions([open,obstacle]).length,1);
 const checks=(item,b=obstacle,p=plan)=>Project.spaceCheck(p,[item,b],{scanPassages:false}).filter(i=>i.section==='hood:panel');assert(checks(host).some(i=>!i.pending));assert(checks(open).some(i=>!i.pending));assert(!checks(host,{...obstacle,mountHeight:2000}).length);
}
const open={...f,hoodPanelOpen:true},front=Math.max(...C.outline(open).map(p=>p[1])),obstacle={id:'front',type:'block',cx:2500,cy:2500+front+150,w:5000,d:100,h:3000,rot:0};near(S.directional(open,{furniture:[obstacle]}).b.distance,100);
const midOnly={id:'mid',name:'中间路径障碍',type:'block',w:30,d:10,h:10,mountHeight:1460,cx:2500,cy:2625,rot:0};assert(!G.volumeOverlap(f,midOnly));assert(!G.volumeOverlap(open,midOnly));assert(Project.spaceCheck(plan,[f,midOnly],{scanPassages:false}).some(i=>i.section==='hood:panel'&&!i.pending));
const emptyCorner=[[2450,2715],[2550,2715],[2550,2725],[2450,2725]],zone=C.openingZones(f)[0],Cab=require('../src/core/cabinet-core.js');assert(!Cab.openingIntersects(zone,emptyCorner,{bottom:1645,top:1650},Project.intersects),'empty upper-front AABB corner must remain clear');assert(Cab.openingIntersects(zone,emptyCorner,null,Project.intersects),'unknown height remains conservative');
const unknownBeam={id:'beam',poly:[[2450,2600],[2550,2600],[2550,2650],[2450,2650]]};assert(Project.spaceCheck({...plan,beams:[unknownBeam]},[f],{scanPassages:false}).some(i=>i.section==='hood:panel'&&i.pending));
const key=Project.checkFingerprint({kind:'cabinetdoor',id:f.id},plan,[f],800);assert.equal(Project.checkFingerprint({kind:'cabinetdoor',id:f.id},plan,[{...f,price:100,color:'#fff'}],800),key);assert.notEqual(Project.checkFingerprint({kind:'cabinetdoor',id:f.id},plan,[open],800),key);
(async()=>{const html=fs.readFileSync(require.resolve('../index.html'),'utf8'),T=await import(JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three),recorder=require('../src/core/model-solid-recorder.js'),E=require('../src/io/blender-export.js');let identity;
 const reflected=new T.Texture(),calls=[];
 const production=require('../src/render/fotile-model.js').build(T,f,{coverMaterial:(color,props)=>{
  calls.push(color);return new T.MeshStandardMaterial({...props,envMap:reflected});
 }});
 assert.deepEqual(calls,['#aeb2b5']);
 assert.equal(production.getObjectByName('chimney-cover').material.envMap,reflected);
 assert.equal(production.getObjectByName('sloped-glass').material.envMap,null);
 for(const host of [f,{...f,w:1080,d:420,h:624},{...f,h:515,hoodGeometry:{bodyHeight:330,coverWidth:600,coverDepth:280}}])for(const phase of [0,.25,.5,.75,1]){
  const group=Model.build(T,host,{phase});group.updateMatrixWorld(true);const numeric=Model.build(recorder.T,host,{phase}),meshes=[],records=[];group.traverse(n=>{if(n.isMesh)meshes.push(n);});numeric.traverse(n=>{if(n.geometry)records.push(n);});assert.equal(meshes.length,27);const hinge=group.children[0].children.find(n=>n.userData.fotilePart==='panel-hinge'),rig=C.pose(host,phase);near(hinge.rotation.x,rig.angle,1e-10);assert.deepEqual(group.scale.toArray(),[1,1,1]);
  const installed=group.getObjectByName('chimney-cover');
  assert.equal(installed.geometry.attributes.position.count,188*3);
  near(installed.material.roughness,.35,1e-6);
  assert.equal(installed.material.metalness,1);
  const solids=records.map((node,i)=>{const a=node.geometry.attributes.position.array,vs=Array.from({length:a.length/3},(_,j)=>recorder.point(node,a.slice(j*3,j*3+3)).map(v=>v*1000)),vertical={bottom:Math.min(...vs.map(v=>v[1])),top:Math.max(...vs.map(v=>v[1]))},actual=new T.Box3().setFromObject(meshes[i],true);for(const [k,axis]of ['x','y','z'].entries()){near(actual.min[axis]*1000,Math.min(...vs.map(v=>v[k])));near(actual.max[axis]*1000,Math.max(...vs.map(v=>v[k])));}return {vertices:vs,faces:Array.from({length:node.geometry.index.length/3},(_,j)=>node.geometry.index.slice(j*3,j*3+3)),vertical,name:node.userData.fotilePart};});
  const moving=solids.filter(p=>A.parts.find(a=>a.name===p.name)?.role),fixed=solids.filter(p=>!A.parts.find(a=>a.name===p.name)?.role);assert.equal(moving.length,7);assert.equal(fixed.length,20);for(const a of moving)for(const b of fixed)assert(!(Math.min(Math.max(...a.vertices.map(v=>v[0])),Math.max(...b.vertices.map(v=>v[0])))-Math.max(Math.min(...a.vertices.map(v=>v[0])),Math.min(...b.vertices.map(v=>v[0])))>.001&&G.polygonOverlap(C.hull(a.vertices.map(v=>[v[2],v[1]])),C.hull(b.vertices.map(v=>[v[2],v[1]])),.001)),`${phase}: ${a.name} / ${b.name}`);
  const zone=C.openingZones(host)[0];for(const part of moving)for(const v of part.vertices){assert(v[1]>=zone.ranges[0][0]-.001&&v[1]<=zone.ranges[0][1]+.001);assert(v[2]<=Math.max(...zone.sweep.profile.map(v=>v[0]))+.001);assert(G.inPoly(v[2],v[1],zone.sweep.profile),'sweep profile must contain actual moving vertices');}
  group.userData.fid=f.id;const snap=E.snapshot(T,{groups:[group],camera:new T.PerspectiveCamera()});try{const keys=snap.scene.children.filter(n=>n.isMesh).map(n=>n.userData.furnishPartKey).sort();assert.equal(new Set(keys).size,27);if(identity)assert.deepEqual(keys,identity);identity=keys;}finally{snap.dispose();}
 }
 console.log('PASS Blender hood: 27 parts, horizontal hinge, rigid independent body/cover fit, real/numeric geometry, sampled self-clearance, complete conservative profile, current collisions/distances, transforms and stable identity');
})().catch(e=>{console.error(e);process.exitCode=1;});
