'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {inPoly}=require('../src/core/layout-geometry.js');
const {luminance,groundRadiance,directionalSkyRadiance}=require('../src/core/lighting-core.js');
require('../src/render/interior-daylight.js');
globalThis.FurnishIndoorDaylightCore=require('../src/core/indoor-daylight-core.js');
require('../src/render/indoor-daylight.js');

(async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const T=await import(JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three);
 const scene=new T.Scene(),archFloor=new T.Group(),archUp=new T.Group(),furnG=new T.Group();
 scene.add(archFloor,archUp,furnG);
 const id='area_fmv3qb1oi4',poly=[[0,0],[3800,0],[3800,5000],[0,5000]];
 const mainBedroom='area_fmv3p1fkz7',balcony='area_fmv3p2ig914';
 const plan={id:'custom_mv37igji',
  winRefs:['cad_window_9_3','cad_window_11_5:front','cad_window_8_2','cad_window_6_0'],
  wins:[
   {rect:[500,-240,3400,0],sill:.65,head:2.3},
   {rect:[5300,-700,7200,-480],sill:.647,head:2.295},
   {rect:[5600,5000,7100,5240],sill:.955,head:2.307},
   {rect:[8130,1000,8370,1800],sill:.9,head:2.2}
  ],
  rooms:[{id,poly},{id:balcony,poly:[[0,0],[3800,0],[3800,800],[0,800]]},
   {id:'area_fmv3qb1oi5',poly:[[3800,0],[4500,0],[4500,5000],[3800,5000]]},
   {id:mainBedroom,poly:[[5000,0],[7500,0],[7500,5000],[5000,5000]]},
   {id:'bay_cad_window_11_5',poly:[[5300,-480],[7200,-480],[7200,0],[5300,0]]},
   {id:'area_fmv3qcck717',poly:[[8370,800],[10370,800],[10370,3000],[8370,3000]]}
  ]};
 const material=new T.MeshStandardMaterial({color:'#73604a',roughness:.48});
 const floorMaterial=material.clone();
 floorMaterial.map=new T.Texture();
 floorMaterial.userData.tileFinish={layout:{width:800,height:800,gap:2}};
 const floor=new T.Mesh(new T.PlaneGeometry(3.8,5),floorMaterial);
 floor.rotation.x=-Math.PI/2;
 floor.position.set(1.9,.06,2.5);
 floor.userData={floor:true,room:id};
 archFloor.add(floor);
 const receiverFloor=new T.Group(),receiverWalls=new T.Group(),receiverFurniture=new T.Group();
 const floors=[id,plan.rooms[2].id].map((room,i)=>{
  const mesh=floor.clone();
  mesh.geometry=floor.geometry.clone();
  mesh.position.x+=4*i;
  mesh.userData={floor:true,room};
  receiverFloor.add(mesh);
  return mesh;
 });
 const threshold=floors[0].clone();
 threshold.geometry=new T.PlaneGeometry(.12,1);
 threshold.position.set(3.86,.06,2.5);
 threshold.userData.doorway='threshold';
 receiverFloor.add(threshold);
 const rug=new T.Group();
 rug.position.set(1.5,.06,2);
 rug.rotation.y=.37;
 receiverFurniture.add(rug);
 const rugLayers=[[2,.01,1,.007],[1.8,.002,.8,.013],[1.6,.002,.6,.0145]].map(([w,h,d,y])=>{
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material.clone());
  mesh.userData.floorContactReceiver=true;
  mesh.position.y=y;
  rug.add(mesh);
  return mesh;
 });
 const gl={MAX_3D_TEXTURE_SIZE:1,getParameter:()=>256};
 const renderer={capabilities:{isWebGL2:true},getContext:()=>gl};
 const daylight=FurnishIndoorDaylight.create(T,renderer,{invalidate(){},onChange(){}});
 const skyLight={direction:[1,2,1],world:[.4,.5,.6],sky:1,sun:3,sunColor:[1,.95,.90],skyIrradiance:[23,24,25]};
 const analyticSky=daylight.background(skyLight);
 assert.equal(analyticSky.image[0].image.width,32,'the analytical background works with the asset absent');
 assert.equal(daylight.background(null),null);
 require('../src/data/daylight-window-landscape.js');
 const landscape=globalThis.FurnishWindowLandscape;
 const png=Buffer.from(landscape.image.split(',')[1],'base64');
 assert.deepEqual([landscape.width,landscape.height],[4096,512]);
 assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[landscape.width,landscape.height]);
 const nativeImage=globalThis.Image,photos=[];
 globalThis.Image=class {set src(value){assert(value.startsWith('data:image/png;base64,'));photos.push(this);}};
 try{
  const horizonScene=new T.Scene();
  let refreshed=0;
  const horizon=FurnishIndoorDaylight.create(T,renderer,{compileScene:horizonScene,invalidate(){},onChange(){refreshed++;}});
  const pending=horizon.background(skyLight);
  assert(pending.isCubeTexture,'analytical sky is visible while the offline image loads');
  assert.equal(horizonScene.children.length,0);
  photos.at(-1).onload();
  assert.equal(refreshed,1);
  assert.equal(horizon.background(skyLight),null);
  const [mesh]=horizonScene.children,{furnishOutdoorPhoto,furnishOutdoorPhotoGain,furnishOutdoorPhotoOffset}=mesh.material.uniforms;
  const photo=furnishOutdoorPhoto.value,gain=furnishOutdoorPhotoGain.value;
  assert.equal(photo.name,landscape.name);
  assert.equal(furnishOutdoorPhotoOffset.value,landscape.horizonOffset);
  assert.equal(photo.colorSpace,T.SRGBColorSpace);
  assert.equal(photo.wrapS,T.RepeatWrapping);
  assert.equal(horizon.background({...skyLight,skyIrradiance:[10,11,12]}),null);
  assert.equal(furnishOutdoorPhoto.value,photo,'a lighting change reuses the image texture');
  assert(furnishOutdoorPhotoGain.value>0&&furnishOutdoorPhotoGain.value<gain);
  const expectedGain=luminance(pending.userData.ground)*1.65*landscape.radianceLimit;
  assert(Math.abs(gain-expectedGain)>1e-6,'the analytic cube updates when illumination changes');
  assert.equal(furnishOutdoorPhotoGain.value,expectedGain,'the HDR photo uses a scalar luminance gain');
  const groundMaterial=new T.MeshStandardMaterial();
  horizon.exteriorGround(groundMaterial,skyLight);
  const groundShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <aomap_fragment>\n#include <opaque_fragment>'};
  groundMaterial.onBeforeCompile(groundShader,renderer);
  const display=mesh.material.uniforms.furnishOutdoorDisplayHDR;
  assert.equal(groundShader.uniforms.furnishOutdoorDisplayHDR,display,'the horizon and the exterior ground share the linear viewport display gate');
  horizon.setDisplayHDR(true);
  assert.equal(display.value,1);
  assert.deepEqual(groundShader.uniforms.furnishGroundSky.value.toArray(),skyLight.skyIrradiance,'display compression leaves illumination input unchanged');
  horizon.setDisplayHDR(false);
  assert.equal(display.value,0);
  let disposed=false;
  photo.addEventListener('dispose',()=>{disposed=true;});
  assert.equal(horizon.background(null),null);
  assert(disposed);
  assert.equal(horizonScene.children.length,0);
  horizon.background(skyLight);
  const late=photos.at(-1).onload;
  horizon.background(null);
  late();
  assert.equal(refreshed,1,'a stale image callback cannot restore the old backdrop');
  const fallback=horizon.background(skyLight);
  photos.at(-1).onerror();
  assert.equal(horizon.background(skyLight),fallback,'an invalid image leaves the analytical sky visible');
  assert.equal(horizonScene.children.length,0);
  horizon.background(null);
 }finally{
  if(nativeImage===undefined)delete globalThis.Image;
  else globalThis.Image=nativeImage;
 }
 daylight.request({key:'room floors',geometryKey:'room floors',groups:[receiverFloor,receiverWalls,receiverFurniture]});
 assert.equal(daylight.status().state,'preparing');
 assert(floors.every(mesh=>mesh.geometry.hasAttribute('furnishReceiverUv')),'floor buffers are present before the next draw');
 assert(rugLayers.every(mesh=>mesh.geometry.hasAttribute('furnishReceiverAnchor')),'rug buffers are present before the next draw');
 assert(threshold.geometry.hasAttribute('furnishReceiverUv'),'doorway tile gets the same receiver buffer as the room floor');
 daylight.reset();
 const thresholdPoly=[[3800,2000],[3920,2000],[3920,3000],[3800,3000]];
 const floorPlan={...plan,walls:[],doors:[],slides:[],floorFinish:{doorways:[{roomId:id,room:{poly:thresholdPoly}}]}};
 const floorSnapshot=FurnishIndoorDaylight.snapshot(T,{plan:floorPlan,floor:receiverFloor,walls:receiverWalls,
  furniture:receiverFurniture,wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256});
 assert.equal(floorSnapshot.floorTriangles,6,'the transport prefix includes the room floors and doorway threshold');
 assert.equal(floorSnapshot.furnitureTriangleStart,floorSnapshot.geometry.length/13,'hidden furniture does not enter the transport mesh');
 assert.deepEqual(floorSnapshot.receivers.charts.map(chart=>[chart.floorRoom,chart.plane]),[[0,.06],[2,.06]],'coplanar floors have independent room charts at the finished height');
 assert([...floors,threshold].every(mesh=>mesh.geometry.getAttribute('furnishReceiverUv').array.every((value,i)=>
  i%2===0?value>0&&value<1:value>1&&value<2)),'room floors and doorway tiles mark their atlas UVs as absolute daylight');
 assert(Math.abs(floorSnapshot.receivers.charts[0].U-3.92)<1e-6,'the coplanar doorway extends its owning room chart');
 assert.deepEqual(floorSnapshot.floorDoorways,[{owner:0,poly:[[3.8,2],[3.92,2],[3.92,3],[3.8,3]]}]);
 {
  const door=[1000,500,1900,630],other=plan.rooms[2].id,group=new T.Group();
  const jamb=new T.Mesh(new T.BoxGeometry(.4,2.7,.13),material);
  jamb.position.set(.8,1.35,.565);
  jamb.userData={recessWall:true,paintFaces:{faces:[4,5]}};
  group.add(jamb);
  const finished={
   areas:{[id]:{finishedZ:60},[other]:{finishedZ:60}},
   joints:[{thresholdAvailable:true,roomIds:[id,other],seams:[[[1000,565],[1450,565]],[[1450,565],[1900,565]]]}]
  };
  const snap=finish=>FurnishIndoorDaylight.snapshot(T,{
   plan:{...plan,walls:[],doors:[{rect:door}],slides:[],floorFinish:finish},floor:receiverFloor,walls:group,
   furniture:receiverFurniture,wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256,doorHeight:2.1
  }).receivers;
  const doorway=snap(finished);
  assert.deepEqual(doorway.charts.filter(c=>c.revealTop).map(c=>[c.face,c.plane,c.revealTop]),[[0,1,2.1]],
   'the opening end face receives its own illumination while the other wall cap stays excluded');
  assert.equal(doorway.seams.filter(s=>Math.abs(s.length-.9)<1e-6&&s.plane===.06).length,1,
   'contiguous parts of a same-level doorway share one floor light chart');
  const stepped=snap({...finished,joints:[{...finished.joints[0],thresholdAvailable:false}]});
  assert(!stepped.seams.some(s=>Math.abs(s.length-.9)<1e-6&&s.plane===.06),'a height change does not share floor seam lighting');
 }
 const textileMaterial=new T.MeshStandardMaterial({color:'#eee9df'}),textiles=new T.Group();
 const cushion=new T.Mesh(new T.BoxGeometry(.8,.2,.6),textileMaterial);
 textiles.add(cushion);
 function transportColor(triangle=0){
  const {geometry,furnitureTriangleStart}=FurnishIndoorDaylight.snapshot(T,{plan:{...plan,walls:[],doors:[],slides:[]},floor:new T.Group(),walls:new T.Group(),
   furniture:textiles,wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256,shown:true});
  assert.equal(furnitureTriangleStart,0,'the first triangle belongs to furniture in a furniture-only snapshot');
  return geometry.slice(triangle*13+9,triangle*13+12);
 }
 const bare=transportColor();
 textileMaterial.userData.diffuseMapGain=.95;
 const woven=transportColor();
 assert(bare.length===3&&bare.every((value,i)=>value>0&&Math.abs(woven[i]-.95*value)<1e-6),'cloth uses its mean linear texture reflectance in the bounce solve');
 const veneer=require('../src/data/wood-veneers.js').find(finish=>finish.id==='black-walnut-warm');
 const walnut=new T.MeshStandardMaterial({color:veneer.baseColorTintSrgb,map:new T.Texture()});
 walnut.map.userData.baseColorLinearMean=veneer.baseColorLinearMean;
 const plain=new T.MeshStandardMaterial({color:veneer.baseColorTintSrgb});
 // A mixed-material cabinet board must use its own finish on each face.
 cushion.material=[walnut,plain,plain,plain,plain,plain];
 const tint=walnut.color.toArray(),tintedMean=tint.map((value,i)=>value*veneer.baseColorLinearMean[i]);
 assert(transportColor().every((value,i)=>Math.abs(value-tintedMean[i])<1e-6));
 assert(transportColor(2).every((value,i)=>Math.abs(value-tint[i])<1e-6));
 walnut.userData.floorReflectance='#808080';
 const explicit=new T.Color('#808080').r;
 assert(transportColor().every(value=>Math.abs(value-explicit)<1e-6),'an explicit measured finish takes precedence');
 {
  const walls=new T.Group(),furniture=new T.Group(),duvet=new T.Group();
  const drape=new T.BoxGeometry(1.4,.2,1.9,8,2,8);
  const drapedMesh=new T.Mesh(drape,plain);
  drapedMesh.position.y=.6;
  duvet.add(drapedMesh);furniture.add(duvet);
  const bay=new T.Mesh(new T.BoxGeometry(1.2,.45,.6),plain);
  bay.position.set(.7,.225,.3);
  bay.castShadow=true;bay.userData.bayPlatform=true;walls.add(bay);
  const header=new T.Mesh(new T.BoxGeometry(1.2,.4,.6),plain);
  header.position.set(.7,2.5,.3);
  header.userData.bayHeaderPart='bay-upper-wall:test:0';walls.add(header);
  const snapshot=()=>FurnishIndoorDaylight.snapshot(T,{plan:{...plan,walls:[],doors:[],slides:[]},floor:new T.Group(),
   walls,furniture,wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256,shown:true});
  const approximate=snapshot();
  assert.equal(approximate.geometry.length/13-approximate.furnitureTriangleStart,12);
  assert(approximate.receivers.charts.some(chart=>chart.face===4&&chart.plane===.6&&Math.abs(chart.v)<1e-6&&Math.abs(chart.V-2.7)<1e-6),
   'the window header and bay platform use the same coplanar receiver');
  assert(header.geometry.getAttribute('furnishReceiverUv').array.some((v,i)=>i%2===1&&v>0));
  assert(approximate.receivers.charts.every(chart=>chart.axis!==1),'bay tops keep their existing surface path');
  for(const asset of ['duvet-y83b33@1','duvet-y17b02@1']){
   duvet.userData.furnishAsset=asset;
   const exact=snapshot();
   assert.equal(exact.geometry.length/13-exact.furnitureTriangleStart,drape.index.count/3);
   assert.equal(exact.solids.length,approximate.solids.length-1,'the cloth does not exclude probes inside a false box');
  }
 }
 const budgetFloor=new T.Group(),budgetWalls=new T.Group();
 const wideFloor=new T.Mesh(new T.PlaneGeometry(6,6),floorMaterial);
 wideFloor.rotation.x=-Math.PI/2;
 wideFloor.userData={floor:true,room:id};
 budgetFloor.add(wideFloor);
 const wideCeiling=new T.Mesh(new T.PlaneGeometry(6,6),material);
 wideCeiling.rotation.x=Math.PI/2;
 wideCeiling.position.y=2.7;
 wideCeiling.userData.layerObject='roomCeiling:'+id;
 budgetWalls.add(wideCeiling);
 const chartSpacing=(maxTextureSize,shown=false)=>Object.fromEntries(FurnishIndoorDaylight.snapshot(T,{
  plan:{...plan,walls:[],doors:[],slides:[]},floor:budgetFloor,walls:budgetWalls,furniture:receiverFurniture,
  wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize,shown
 }).receivers.charts.map(c=>[c.face,c.step]));
 assert.deepEqual(chartSpacing(25),{2:.68,3:.68},'a full receiver atlas keeps the base resolution');
 assert.deepEqual(chartSpacing(32),{2:.68,3:.68*Math.SQRT1_2},'free atlas space refines only the ceiling');
 const beamWalls=new T.Group();
 for(const [i,x] of [1,3].entries()){
  const beam=new T.Mesh(new T.BoxGeometry(.238,.26,1.5),material.clone());
  beam.position.set(x,2.53,2.5);beam.userData.beam='beam-'+i;beam.castShadow=true;
  beamWalls.add(beam);
 }
 const beamSnapshot=(limit,includeBeams)=>FurnishIndoorDaylight.snapshot(T,{
  plan:{...plan,walls:[],doors:[],slides:[]},floor:budgetFloor,walls:includeBeams?beamWalls:budgetWalls,
  furniture:receiverFurniture,wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:limit
 });
 const beamField=(limit,includeBeams)=>beamSnapshot(limit,includeBeams).receivers;
 beamWalls.add(wideCeiling.clone());
 const full=beamField(256,true),withoutBeams=beamField(256,false);
 const roofChart=full.charts.find(chart=>chart.face===3&&!chart.beam);
 assert(roofChart.surfaceRooms.some(Boolean)&&roofChart.surfaceRooms.every(code=>code===0||code===1),
  'the structural ceiling atlas uses its tagged room through the outer edge');
 const roofUV=beamWalls.children.at(-1).geometry.getAttribute('furnishReceiverUv');
 assert(roofUV.array.every((value,i)=>i%2!==0||Math.floor(value)===1),'the ceiling passes its room to the renderer');
 {
  const extents=[[0,1000],[1000,2000],[2000,3000],[3000,4000]],walls=new T.Group();
  const rooms=extents.map(([x,X],i)=>{
   const id='zone'+i,top=i===2?2.55:2.7;
   const roof=new T.Mesh(new T.PlaneGeometry(1,2),material);
   roof.rotation.x=Math.PI/2;roof.position.set((x+X)/2000,top,1);
   roof.userData.layerObject='roomCeiling:'+id;walls.add(roof);
   return {id,parentRoom:i===3?'separate':'open',ceilingHeight:top*1000,poly:[[x,0],[X,0],[X,2000],[x,2000]]};
  });
  const snapshot=FurnishIndoorDaylight.snapshot(T,{plan:{rooms,walls:[],wins:[],doors:[],slides:[]},
   walls,floor:new T.Group(),furniture:new T.Group(),wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256});
  const roofCharts=snapshot.receivers.charts;
  assert.equal(roofCharts.length,3,'ceiling charts respect real partitions and changes in height');
  const shared=roofCharts.find(c=>c.ceilingParent==='open'&&c.plane===2.7);
  assert.deepEqual([...new Set(shared.surfaceRooms)].filter(Boolean),[1,2],'shared ceilings keep their separate volume owners');
  for(const [i,mesh] of walls.children.entries()){
   const uv=mesh.geometry.getAttribute('furnishReceiverUv');
   assert.equal(Math.floor(uv.getX(0)),-i-1,'ceiling UVs preserve the volume owner and indicate shared coverage');
  }
 }
 const beams=full.charts.filter(chart=>chart.beam);
 assert.equal(beams.length,2,'disjoint beam undersides on the same plane need separate charts');
 assert(beams.every(chart=>chart.face===3&&chart.plane===2.4&&chart.step===.12));
 const beamSides=full.charts.filter(chart=>chart.beamSide);
 assert.deepEqual(beamSides.map(chart=>chart.face).sort(),[0,0,1,1,4,4,5,5]);
 assert(beamSides.every(chart=>chart.step===.16));
 assert.deepEqual(full.charts.filter(chart=>!chart.beam&&!chart.beamSide),withoutBeams.charts,
  'beam charts leave existing dimensions and sample locations intact');
 const beamGeometry=beamWalls.children[0].geometry.attributes;
 for(let i=0;i<beamGeometry.normal.count;i++){
  assert.equal(beamGeometry.furnishReceiverUv.getX(i)>0,beamGeometry.normal.getY(i)<.9,
   'only the underside and vertical faces use the atlas');
  if(beamGeometry.normal.getX(i)>.9)assert.equal(Math.floor(beamGeometry.furnishReceiverUv.getX(i)),1,
   'a beam side with one verified receiving room uses its exact room at the wall');
 }
 for(const beam of beamWalls.children.filter(mesh=>mesh.userData.beam))beam.scale.z=3;
 const small=beamField(25,true).charts;
 assert(small.filter(chart=>chart.beam||chart.beamSide).every(chart=>chart.beamSide&&chart.axis===2),
  'a small atlas omits oversized beam faces while retaining the ends that fit');
 assert.deepEqual(small.filter(chart=>!chart.beamSide),beamField(25,false).charts);
 for(const beam of beamWalls.children.filter(mesh=>mesh.userData.beam))beam.scale.z=1;
 const beamCeiling=(x,height)=>{
  const mesh=new T.Mesh(new T.PlaneGeometry(.8,1.7),material);
  mesh.rotation.x=Math.PI/2;mesh.position.set(x,height,2.5);
  mesh.userData={ceilingPaint:true,ceiling:{part:'flat'}};
  return mesh;
 };
 beamWalls.add(beamCeiling(1.52,2.49),beamCeiling(3.52,2.30));
 const prepared=FurnishIndoorDaylightCore.prepare(beamSnapshot(256,true));
 const side=plane=>prepared.receivers.charts.find(chart=>chart.beamSide&&chart.face===0&&chart.plane===plane);
 const exposed=side(1.119).surfacePoints;
 const heights=Array.from(exposed).filter((v,i)=>i%2&&Number.isFinite(v));
 assert(heights.some(v=>v>2.4&&v<2.49)&&heights.every(v=>v>=2.4&&v<2.49),
  'the upper atlas rows use the exposed side immediately below the lowered ceiling');
 assert(side(3.119).surfacePoints.every(Number.isNaN),'a lower ceiling covers the whole beam side');
 const windowWalls=new T.Group();
 function addWallForRefinement(z,angle=0){
  const mesh=new T.Mesh(new T.PlaneGeometry(6,2.7),material);
  mesh.position.set(2,1.35,z);mesh.rotation.y=angle;
  mesh.userData.wallFinish=true;
  windowWalls.add(mesh);
 }
 addWallForRefinement(.025);
 {
  const adjacentWalls=new T.Group();
  const fixed=new T.Mesh(new T.PlaneGeometry(1,1),material);
  const mixed=new T.Mesh(new T.PlaneGeometry(.6,1),material);
  fixed.position.set(3.3,1.5,1);mixed.position.set(3.8,1.5,1.4);
  for(const mesh of [fixed,mixed]){mesh.userData.wallFinish=true;adjacentWalls.add(mesh);}
  const rooms=plan.rooms.map(r=>({...r,poly:r.poly.map(([x,z])=>[x===3800?3799.8:x,z])}));
  const zoned=FurnishIndoorDaylight.snapshot(T,{
   plan:{...plan,rooms,walls:[],doors:[],slides:[]},floor:new T.Group(),walls:adjacentWalls,furniture:receiverFurniture,
   wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256
  });
  const roomCodes=mesh=>mesh.geometry.getAttribute('furnishReceiverUv').array.filter((_,i)=>i%2===0).map(Math.floor);
  assert(roomCodes(fixed).every(code=>code===1));
  assert(roomCodes(mixed).every(code=>code===0),'a multi-room wall keeps spatial lookup');
  const chart=zoned.receivers.charts.find(chart=>chart.face===4&&chart.plane===1);
  assert(chart.surfaceRooms.some((code,i)=>code===1&&Math.abs(chart.surfacePoints[2*i]-3.8)<1e-6),
   'the atlas guard at the continuous wall edge inherits the same room');
 }
 addWallForRefinement(-.24,Math.PI);
 for(let i=0;i<62;i++)addWallForRefinement(1+i*.055);
 const windowWallSnapshot=FurnishIndoorDaylight.snapshot(T,{
  plan:{...plan,walls:[],doors:[],slides:[]},floor:budgetFloor,walls:windowWalls,furniture:receiverFurniture,
  wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256
 });
 const windowCharts=windowWallSnapshot.receivers.charts;
 assert.equal(windowCharts.find(c=>c.plane===.025).step,.24,'spare space resolves the inside finished window surround');
 assert.equal(windowCharts.find(c=>c.plane===-.24).step,.48,'the outward surface uses base spacing');
 assert.equal(windowCharts.find(c=>c.plane===1).step,.48,'unrelated walls use base spacing');
 assert(windowCharts.reduce((n,c)=>n+c.rows*c.cols,0)<=10240,'refinement stays within the original atlas budget');
 for(const [x,z,side] of [[.025,1.5,1],[3.74,1.5,1],[1.6,2.5,1],[4,1.5,-1]]){
  const wall=new T.Mesh(new T.PlaneGeometry(3,2.7),material);
  wall.rotation.y=side*Math.PI/2;
  wall.position.set(x,1.35,z);
  wall.userData.wallFinish=true;
  windowWalls.add(wall);
 }
 const sideWallCharts=FurnishIndoorDaylight.snapshot(T,{
  plan:{...plan,wins:[plan.wins[0]],walls:[],doors:[],slides:[]},floor:budgetFloor,walls:windowWalls,
  furniture:receiverFurniture,wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256
 }).receivers.charts;
 const sideStep=plane=>sideWallCharts.find(c=>c.axis===0&&c.plane===plane).step;
 assert.equal(sideStep(.025),.34,'the perpendicular wall next to the window uses the spare atlas budget');
 assert.equal(sideStep(3.74),.48,'a wall pointing away from the window retains base spacing');
 assert.equal(sideStep(1.6),.48,'an interior wall beyond the window surround retains base spacing');
 assert.equal(sideStep(4),.48,'a wall in the next room retains base spacing');
 const recessWalls=new T.Group(),recessFurniture=new T.Group();
 for(const [x,direction] of [[1,1],[1.84,-1],[2.5,1]]){
  const wall=new T.Mesh(new T.PlaneGeometry(1.2,2.7),material);
  wall.rotation.y=direction*Math.PI/2;
  wall.position.set(x,1.35,2);
  wall.userData.wallFinish=true;
  recessWalls.add(wall);
 }
 const overhang=new T.Mesh(new T.BoxGeometry(.34,.018,1.2),material);
 overhang.position.set(1.17,1.759,2);
 recessFurniture.add(overhang);
 const recessSteps=(shown,limit=256)=>FurnishIndoorDaylight.snapshot(T,{
  plan:{...plan,wins:[],walls:[],doors:[],slides:[]},floor:new T.Group(),walls:recessWalls,furniture:recessFurniture,
  wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:limit,shown
 }).receivers.charts.map(chart=>chart.step);
 assert.deepEqual(recessSteps(true),[.12,.24,.24],'refine only the narrow wall directly behind the board');
 assert.deepEqual(recessSteps(false),[.24,.24,.24],'hidden furniture does not use receiver capacity');
 assert.deepEqual(recessSteps(true,24),[.24,.34,.34],'limited space uses a finer wall chart only where it fits');
 const tiles=recessWalls.children[0].clone();
 tiles.position.x+=.01;
 tiles.userData.wallTiling=true;
 recessWalls.add(tiles);
 const layers=recessSteps(true);
 assert.equal(layers[3],.12,'the visible finish gets the finest spacing');
 assert(layers[0]>layers[3],'the backing yields the finest spacing to the finish');
 assert.deepEqual(layers.slice(1,3),[.24,.24],'other walls keep the original spacing');
 const guardWalls=new T.Group();
 for(const wall of windowWalls.children)if(wall.position.x===2)guardWalls.add(wall.clone());
 for(const [low,high] of [[0,1.32],[1.32,1.39],[1.39,1.85],[1.85,2.24],[2.24,3]]){
  const wall=new T.Mesh(new T.PlaneGeometry(high-low,2.7),material);
  wall.rotation.y=Math.PI/2;
  wall.position.set(.025,1.35,(low+high)/2);
  wall.userData.wallFinish=true;
  guardWalls.add(wall);
 }
 const roomWithNotches={...plan.rooms[0],poly:[
  [0,0],[3800,0],[3800,5000],[0,5000],[0,2240],[180,2240],[180,1850],[0,1850],
  [0,1390],[180,1390],[180,1320],[0,1320]
 ]};
 const guarded=FurnishIndoorDaylight.snapshot(T,{
  plan:{...plan,wins:[plan.wins[0]],rooms:[roomWithNotches,...plan.rooms.slice(1)],walls:[],doors:[],slides:[]},
  floor:budgetFloor,walls:guardWalls,furniture:receiverFurniture,
  wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256
 }).receivers.charts.find(c=>c.face===0&&c.plane===.025);
 assert.equal(guarded.step,.34);
 const closeGuard=4+5*guarded.cols,wideGap=6+5*guarded.cols;
 assert.equal(guarded.surfaceRooms[closeGuard],1,'the nearby guard uses the room on the exposed wall');
 assert(Math.abs(guarded.surfacePoints[2*closeGuard]-1.391)<1e-5,'the guard samples slightly inside the real triangle');
 assert.equal(guarded.surfaceRooms[wideGap],0,'the guard does not extend across a wide gap');
 assert(Math.abs(guarded.surfacePoints[2*wideGap]-2.04)<1e-5);
 const narrowFloors=new T.Group();
 for(const [room,x] of [[id,1.95],[plan.rooms[2].id,4.1]]){
  const mesh=new T.Mesh(new T.PlaneGeometry(room===id?3.3:.58,1.2),floorMaterial);
  mesh.rotation.x=-Math.PI/2;mesh.position.set(x,.06,.6);
  mesh.userData={floor:true,room};
  narrowFloors.add(mesh);
 }
 const narrowFloorSnapshot=maxTextureSize=>FurnishIndoorDaylight.snapshot(T,{
  plan:{...plan,wins:[plan.wins[0]],rooms:[plan.rooms[0],plan.rooms[2]],walls:[],doors:[],slides:[]},
  floor:narrowFloors,walls:new T.Group(),furniture:receiverFurniture,wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize
 }).receivers.charts;
 const refinedFloorCharts=narrowFloorSnapshot(256),smallFloorCharts=narrowFloorSnapshot(24);
 assert.deepEqual(refinedFloorCharts.map(c=>c.step),[.16,.24],'only the floor next to the window uses the extra sample budget');
 assert.deepEqual(smallFloorCharts.map(c=>c.step),[.24,.24],'a narrow texture backs out of floor refinement');
 assert.deepEqual(refinedFloorCharts.map(c=>!!c.windowFloor),[true,false],'only the refined window floor uses the local bounce');
 assert(!smallFloorCharts.some(c=>c.windowFloor),'texture fallback also backs out of the local bounce');
 const cutoutWalls=new T.Group();
 for(const x of [.125,1.875]){
  const piece=new T.Mesh(new T.PlaneGeometry(.25,.25),material);
  piece.rotation.x=Math.PI/2;piece.position.set(x,2.7,.125);
  piece.userData.layerObject='roomCeiling:'+id;
  cutoutWalls.add(piece);
 }
 const cutout=FurnishIndoorDaylight.snapshot(T,{plan:{...plan,walls:[],doors:[],slides:[]},floor:new T.Group(),
  walls:cutoutWalls,furniture:receiverFurniture,wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256});
 assert.equal(cutout.floorTriangles,0,'the ceiling never enters the floor prefix');
 const [cutoutChart]=cutout.receivers.charts;
 const cutoutU=column=>cutoutChart.surfacePoints[2*column];
 assert.equal(cutoutU(1),Math.fround(.24),'regular samples within the ceiling stay at their grid point');
 assert.equal(cutoutU(2),.25,'the first guard sample is on the ceiling edge');
 assert(Number.isNaN(cutoutU(4)),'the opening between separated ceiling pieces stays empty');
 assert.equal(cutoutU(7),1.75,'the guard on the other side belongs to the other ceiling piece');
 const rugSnapshot=()=>FurnishIndoorDaylight.snapshot(T,{plan:{...plan,walls:[],doors:[],slides:[]},floor:receiverFloor,walls:receiverWalls,
  furniture:receiverFurniture,wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256,shown:true});
 const rugCharts=rugSnapshot().receivers.charts.filter(chart=>chart.rug);
 assert.equal(rugCharts.length,1,'all layers share the highest rug surface');
 assert.equal(rugCharts[0].plane,.076);
 const rugMesh=rugLayers[0],attrs=rugMesh.geometry.attributes;
 const top=Array.from({length:attrs.position.count},(_,i)=>i).filter(i=>attrs.normal.getY(i)===1);
 assert.equal(top.length,4);
 for(let i=0;i<attrs.position.count;i++){
  assert.equal(attrs.furnishReceiverUv.getX(i)>0,top.includes(i),'only the top receives the rug field');
  if(top.includes(i)){
   const world=rugMesh.localToWorld(new T.Vector3().fromBufferAttribute(attrs.position,i));
   const anchor=new T.Vector3().fromBufferAttribute(attrs.furnishReceiverAnchor,i);
   assert(world.distanceTo(anchor)<1e-6,'the marker stores the solved world pose');
  }
 }
 const vertex=top[0],oldAnchor=attrs.furnishReceiverAnchor.getX(vertex);
 rug.position.x+=.4;
 assert.equal(attrs.furnishReceiverAnchor.getX(vertex),oldAnchor,'the old field stays anchored while moving');
 rugSnapshot();
 assert(Math.abs(attrs.furnishReceiverAnchor.getX(vertex)-oldAnchor-.4)<1e-6,'the next solve installs the moved rug coordinates');
 rug.visible=false;
 assert(!rugSnapshot().receivers.charts.some(chart=>chart.rug),'hidden rugs add no receiver charts');
 const diningTable=require('../src/render/folding-table-model.js').build(T,{type:'table_folding_1100',w:1100,d:850,h:760,foldingTablePose:'single'});
 const coffee=require('../src/render/cherry-coffee-table-model.js').build(T,{type:'coffeetable_yeswood_cherry',w:1200,d:650,h:450});
 diningTable.position.set(2.6,0,2);
 coffee.position.set(1.2,0,3);
 receiverFurniture.add(diningTable,coffee);
 const tableCharts=rugSnapshot().receivers.charts.filter(chart=>chart.tabletop);
 assert.deepEqual(tableCharts.map(chart=>[chart.plane,chart.step]),[[.76,.12],[.45,.12]],'the deployed tabletop and stone slab have independent high-resolution charts');
 const tops=[];
 diningTable.traverse(mesh=>{if(mesh.userData.foldingTablePart?.endsWith('-ivory-top'))tops.push(mesh);});
 assert.equal(tops.length,3);
 for(const mesh of tops){
  const uv=mesh.geometry.getAttribute('furnishReceiverUv');
  assert.equal(!!uv,!mesh.parent.userData.folded,'folded leaves do not receive the tabletop field');
  if(uv){
   const normals=mesh.geometry.attributes.normal;
   for(let i=0;i<uv.count;i++)assert.equal(uv.getX(i)>0,normals.getY(i)>.999,'only the top surface binds the texture');
  }
 }
 const diningTop=tops.find(mesh=>mesh.geometry.hasAttribute('furnishReceiverAnchor'));
 const tableAnchor=diningTop.geometry.getAttribute('furnishReceiverAnchor');
 const tableVertex=Array.from({length:tableAnchor.count},(_,i)=>i).find(i=>tableAnchor.getY(i)>0);
 const previousX=tableAnchor.getX(tableVertex);
 diningTable.position.x+=.28;
 assert.equal(tableAnchor.getX(tableVertex),previousX,'old tabletop light keeps its world position during a drag');
 rugSnapshot();
 assert(Math.abs(tableAnchor.getX(tableVertex)-previousX-.28)<1e-6);
 diningTable.visible=false;
 assert.equal(rugSnapshot().receivers.charts.filter(chart=>chart.tabletop).length,1,'hiding the entire table removes its chart');
 receiverFurniture.remove(diningTable,coffee);
 const largeTop=new T.Mesh(new T.BoxGeometry(10,.02,1),material);
 largeTop.userData.cherryCoffeePart='white-stone';
 receiverFurniture.add(largeTop);
 assert.deepEqual(chartSpacing(25,true),{2:.68,3:.68},'tabletop charts never force a coarser atlas for room surfaces');
 assert(largeTop.geometry.getAttribute('furnishReceiverUv').array.every(value=>value===0),'an unpacked tabletop uses volume lighting');
 receiverFurniture.remove(largeTop);
 {
 const cabinet=new T.Group();
 const side=new T.Mesh(new T.BoxGeometry(.018,1.2,.45),material);
 side.userData.cabinetSide='left';side.position.set(1,1,1);
 const shelf=new T.Mesh(new T.BoxGeometry(.6,.018,.45),material);
 shelf.userData.cabinetShelf={column:0,shelf:0};shelf.position.set(1.4,1,1);
 const angled=side.clone();angled.geometry=side.geometry.clone();angled.rotation.y=.01;
 const sliding=new T.Group(),moving=shelf.clone();moving.geometry=shelf.geometry.clone();
 sliding.userData.motion={kind:'cabinetdrawer'};sliding.add(moving);
 const round=new T.Mesh(new T.CylinderGeometry(.2,.2,.5,24),material);
 const baselineSolids=rugSnapshot().solids;
 cabinet.add(side,shelf,angled,sliding,round);receiverFurniture.add(cabinet);
 const cabinetSnapshot=rugSnapshot(),newSolids=cabinetSnapshot.solids.slice(baselineSolids.length);
 assert.deepEqual(newSolids.map(solid=>solid.exactBox),[true,true,true,true,false],
  'only actual box meshes can mask hidden wall samples');
 const panelCharts=cabinetSnapshot.receivers.charts.filter(chart=>chart.panel);
 assert.deepEqual(panelCharts.map(chart=>chart.face).sort(),[0,1,2,3],'both broad faces of each fixed orthogonal panel are sampled');
 assert(panelCharts.every(chart=>chart.step===.16));
 for(const [mesh,axis] of [[side,0],[shelf,1]]){
  const {normal,furnishReceiverUv:uv}=mesh.geometry.attributes;
  for(let i=0;i<uv.count;i++)assert.equal(uv.getY(i)<0,Math.abs(axis===0?normal.getX(i):normal.getY(i))>.999);
  assert(mesh.geometry.hasAttribute('furnishReceiverAnchor'),'fixed-panel irradiance stores a world-space anchor');
 }
 assert(!angled.geometry.hasAttribute('furnishReceiverUv'));
 assert(!moving.geometry.hasAttribute('furnishReceiverUv'));
 const panelAnchor=side.geometry.getAttribute('furnishReceiverAnchor'),panelX=panelAnchor.getX(0);
 cabinet.position.x+=.2;
 assert.equal(panelAnchor.getX(0),panelX);
 rugSnapshot();
 assert(Math.abs(panelAnchor.getX(0)-panelX-.2)<1e-6,'new geometry installs an anchor for the panel after a move');
 receiverFurniture.remove(cabinet);
 }
 const framedWall=new T.Group();
 function boxAt(dimensions,position,finish=material,data={}){
  const mesh=new T.Mesh(new T.BoxGeometry(...dimensions),finish);
  mesh.position.fromArray(position);mesh.userData={bayWindowIndex:0,...data};framedWall.add(mesh);return mesh;
 }
 for(const x of [.5,1.48,2.6,3.4])boxAt([.04,1.65,.06],[x,1.475,-.12]);
 for(const y of [.67,2.28])boxAt([2.9,.04,.06],[1.95,y,-.12]);
 boxAt([.04,1.65,.01],[1.8,1.475,-.12],new T.MeshStandardMaterial({transparent:true,opacity:.2}));
 boxAt([.04,1.65,.01],[1.91,1.475,-.12],new T.MeshPhysicalMaterial({transmission:1}));
 const movingSash=boxAt([.04,1.65,.06],[2,1.475,-.12],material,{door:{kind:'slide'}});
 boxAt([.04,1.65,.06],[2.2,1.475,-.05]);
 const painted=boxAt([2.8,2,.06],[1.9,1.1,4.5],material,{bayWindowIndex:undefined,wallFinish:true});
 const movingPainted=boxAt([2.8,2,.06],[1.9,1.1,3.9],material,{bayWindowIndex:undefined,wallFinish:true});
 floorMaterial.roughness=.13;
 const frameScene=FurnishIndoorDaylight.snapshot(T,{plan:{...plan,wins:[plan.wins[0]],rooms:[plan.rooms[0]],walls:[],doors:[],slides:[]},
  floor:receiverFloor,walls:framedWall,furniture:receiverFurniture,wx:n=>n/1000,wz:n=>n/1000,ground:-.015,maxTextureSize:256,
  movingParts:[movingSash,movingPainted]});
 floorMaterial.roughness=.48;
 assert.equal(frameScene.windowDetail,true,'the production shiny floor requests refined reflection visibility');
 assert.equal(frameScene.reflectionFloor,.06,'the reflection uses the top of the actual glossy floor');
 assert.equal(floorSnapshot.reflectionFloor,undefined,'the ordinary floor does not allocate a planar reflection');
 const framedOpening=frameScene.openings[0],round=n=>Number(n.toFixed(5));
 assert.deepEqual(frameScene.groundProfile,{...landscape.groundDiffuse,offset:landscape.horizonOffset});
 assert.deepEqual(framedOpening.frame.edges.map(round),[-1.43,1.43,-.785,.785]);
 assert.deepEqual(framedOpening.frame.mullions.map(interval=>interval.map(round)).sort((a,b)=>a[0]-b[0]),[[-.49,-.45],[.63,.67]]);
 const solveFrame=geometry=>{
  const core=FurnishIndoorDaylightCore,iterator=core.bake(core.prepare(geometry),skyLight,{bounces:1});
  let next;do{next=iterator.next();}while(!next.done);
  return next.value;
 };
 const withFrame=solveFrame(frameScene),withoutFrame=solveFrame({...frameScene,openings:[{...framedOpening,frame:undefined}]});
 assert.deepEqual(withFrame.windows[0].frame,framedOpening.frame);
 assert(withFrame.volume.some((value,index)=>value!==withoutFrame.volume[index]),
  'frame silhouettes reach the reflected diffuse field from production meshes');
 assert.deepEqual(withFrame.windowVolume,withoutFrame.windowVolume,'frame silhouettes reuse the original window visibility');
 const workerBefore=globalThis.Worker,locationBefore=globalThis.location;
 const activeGroups=[new T.Group(),new T.Group(),new T.Group()];
 const activeFloor=floor.clone();
 activeFloor.material=floor.material.clone();
 activeGroups[0].add(activeFloor);
 const activeRug=rug.clone();
 activeRug.userData={fid:'rug',floorBase:{known:true,z:60}};
 activeRug.position.set(1.5,.06,2);
 activeRug.visible=true;
 for(const layer of activeRug.children)layer.material=layer.material.clone();
 activeGroups[2].add(activeRug);
 const activeMesh=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial());
 activeGroups[2].add(activeMesh);
 const testDiningTable=new T.Group(),testDiningLeaf=new T.Group(),testTabletop=new T.Mesh(new T.BoxGeometry(1,.005,.65),new T.MeshStandardMaterial());
 testTabletop.position.y=.7975;testTabletop.userData.foldingTablePart='center-ivory-top';
 testDiningTable.userData.fid='folding-table';testDiningLeaf.add(testTabletop);testDiningTable.add(testDiningLeaf);activeGroups[2].add(testDiningTable);
 const surfaceProp=(id,geometry,x,y)=>{
  const owner=new T.Group(),mesh=new T.Mesh(geometry,new T.MeshStandardMaterial());
  owner.userData.fid=id;owner.position.set(x,y,0);owner.add(mesh);mesh.castShadow=true;
  activeGroups[2].add(owner);return {owner,mesh};
 };
 const testDiningMat=surfaceProp('table-mat',new T.BoxGeometry(.40,.004,.30).translate(0,.002,0),0,.801);
 const testDiningBowl=surfaceProp('dining-bowl',new T.CylinderGeometry(.06,.027,.048,20).translate(0,.024,0),0,.805);
 const unsupportedBowl=surfaceProp('not-over-the-table',new T.CylinderGeometry(.04,.025,.048,16).translate(0,.024,0),1.1,.805);
 const original=activeMesh.material;
 original.onBeforeCompile=()=>{};
 original.onBeforeCompile.furnishRoomDaylight=true;
 const defaultKey=original.customProgramCacheKey();
 const hoodMaterial=new T.MeshPhysicalMaterial({color:'#101214',roughness:.075,clearcoat:.9,clearcoatRoughness:.045});
 const hoodGlass=new T.Mesh(new T.BoxGeometry(1,.5,.01),hoodMaterial);
 hoodGlass.userData.fotilePart='sloped-glass';
 activeGroups[2].add(hoodGlass);
 const ceilingDisplay=require('../src/render/ceiling-model.js').createDisplay(T);
 const ceilingMaterial=new T.MeshStandardMaterial();
 const ceiling=new T.Mesh(new T.BoxGeometry(1,.1,1),ceilingMaterial),ceilingCamera=new T.PerspectiveCamera();
 ceiling.userData.ceiling={part:'flat'};
 const wallPaint=new T.MeshStandardMaterial(),plaster=new T.MeshStandardMaterial();
 const upperGeometry=new T.BoxGeometry(.12,2.7,2).translate(0,1.35,0);
 upperGeometry.groups[1].materialIndex=6;
 const upperWall=new T.Mesh(upperGeometry,[...Array(6).fill(wallPaint),plaster]);
 upperWall.userData={paintFaces:{id:'cutaway-wall',faces:[0,1]},wallSubstrateMaterial:6};
 activeGroups[1].add(ceiling,upperWall);
 ceilingCamera.position.y=3;
 ceilingDisplay.update(activeGroups[1],ceilingCamera,'ghost');
 let notify;
 const materialDaylight=FurnishIndoorDaylight.create(T,renderer,{invalidate(){},onChange(){notify?.();},
  materialForMesh:ceilingDisplay.sourceMaterial});
 const shaderFor=mat=>{
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <aomap_fragment>'};
  mat.onBeforeCompile(shader,renderer);return shader;
 };
 try{
  globalThis.location={protocol:'https:'};
  globalThis.Worker=class{
   postMessage({id}){this.onmessage({data:{id,field:withFrame,ms:0}});}
   terminate(){}
  };
  const ready=new Promise(resolve=>{notify=resolve;});
  const job={key:'day',geometryKey:'geometry',light:skyLight,groups:activeGroups,readGeometry:()=>frameScene};
  materialDaylight.request(job);
  await ready;
  assert(materialDaylight.active());
  assert(ceiling.material.transparent,'the overhead camera retains its transparent preview during the solve');
  ceilingCamera.position.y=-1;
  ceilingDisplay.update(activeGroups[1],ceilingCamera,'ghost');
  assert.equal(ceiling.material,ceilingMaterial);
  assert.match(shaderFor(ceiling.material).fragmentShader,/sampler3D furnishIrradiance/,
   'the solid ceiling receives the already-solved daylight after moving below it');
  const wallShader=shaderFor(wallPaint),plasterShader=shaderFor(plaster),ceilingShader=shaderFor(ceiling.material);
  assert.match(wallShader.fragmentShader,/^#define FURNISH_CUTAWAY_WALL\n[\s\S]*float furnishCutawayWallSeam\(/,
   'the wall define also reaches the shared shader helpers');
  assert.match(ceilingShader.fragmentShader,/^#define FURNISH_CUTAWAY_CEILING\n/);
  assert.match(plasterShader.fragmentShader,/#define FURNISH_CUTAWAY_CEILING\n/,
   'the hidden wall finish uses the same open-sky response as the back of the closure');
  assert.doesNotMatch(wallShader.fragmentShader,/#define FURNISH_CUTAWAY_CEILING\n/,
   'painted groups on the same wall keep the ordinary wall response');
  assert.doesNotMatch(shaderFor(activeMesh.material).fragmentShader,/#define FURNISH_CUTAWAY_(?:WALL|CEILING)/);
  const cutawayGeneration=materialDaylight.status().generation;
  materialDaylight.setCutawayView(1,2.7);
  assert.equal(wallShader.uniforms.furnishCutawayRoofHeight.value,2.7);
  assert.equal(ceilingShader.uniforms.furnishCutawayWeight.value,1);
  materialDaylight.setCutawayView(0,2.7);
  assert.equal(wallShader.uniforms.furnishCutawayWeight.value,0);
  assert.equal(materialDaylight.status().generation,cutawayGeneration);
  ceilingDisplay.clear();
  ceiling.removeFromParent();
  upperWall.removeFromParent();
  assert.equal(original.defines.FURNISH_BAKED_DAYLIGHT,1);
  const daylightFragment=shaderFor(original).fragmentShader;
  assert.doesNotMatch(daylightFragment,/clearcoatSpecularIndirect=furnishDirectionalIrradiance/);
  assert.match(shaderFor(hoodMaterial).fragmentShader,/clearcoatSpecularIndirect=furnishDirectionalIrradiance/);
  assert.equal(hoodMaterial.color.getHexString(),'101214');
  hoodGlass.removeFromParent();
  assert.match(daylightFragment,/sampler3D furnishIrradiance/);
  assert.match(daylightFragment,/vec3 e=furnishDirectionalIrradiance\(p,n,room\)/);
  assert.match(daylightFragment,/if\(oblique<=0\.0\)return cube;/,'axial shading can reuse the original three lookups');
  materialDaylight.updateContacts(activeGroups[2]);
  {
   const floorShader=shaderFor(activeFloor.material),{furnishRugCount,furnishRugBoxes,furnishRugEdges}=floorShader.uniforms;
   assert.match(floorShader.fragmentShader,/indirectDiffuse\*=1\.0-furnishRugContact\(furnishIrradiancePosition\)/);
   assert.doesNotMatch(shaderFor(activeRug.children[0].material).fragmentShader,/float furnishRugContact\(/);
   assert.equal(furnishRugCount.value,1,'only the outer layer supplies the floor footprint');
   assert.deepEqual(furnishRugBoxes.value[0].toArray(),[1.5,2,1,.5]);
   assert(Math.abs(furnishRugEdges.value[0].z-.062)<1e-7);
   assert(Math.abs(furnishRugEdges.value[0].w-.01)<1e-7);
   assert(Math.abs(furnishRugEdges.value[0].y-Math.sin(.37))<1e-7);
   activeRug.position.x+=.125;
   activeRug.scale.x=-1;
   materialDaylight.updateContacts(activeGroups[2]);
   assert.deepEqual(furnishRugBoxes.value[0].toArray(),[1.625,2,1,.5],'translation and mirroring use the real world footprint');
   activeRug.visible=false;
   materialDaylight.updateContacts(activeGroups[2]);
   assert.equal(furnishRugCount.value,0,'a hidden rug stops shading the floor');
   activeRug.visible=true;
   materialDaylight.updateContacts(activeGroups[2]);
   assert.equal(furnishRugCount.value,1,'showing the rug restores the current footprint without a new light solve');
  }
  const tableShader=shaderFor(testTabletop.material),tableUniforms=tableShader.uniforms;
  assert.equal(tableUniforms.furnishTableContactCount.value,3,'the mat and the two bowl footprints match the real tabletop');
  const matShadowY=tableUniforms.furnishTableContactShapes.value[0].x;
  assert(matShadowY>.8&&matShadowY<testDiningMat.owner.position.y-.00014,
   'the mat shades its support while staying below the mat fibers');
  assert(tableUniforms.furnishTableContactBoxes.value[1].z<tableUniforms.furnishTableContactBoxes.value[2].z,
   'the bowl foot is narrower than its rim');
  assert.match(tableShader.fragmentShader,/furnishTableContact\(furnishIrradiancePosition\)/);
  assert.match(shaderFor(testDiningMat.mesh.material).fragmentShader,/furnishTableContact\(furnishIrradiancePosition\)/,'a mat receives its own supported objects');
  assert.doesNotMatch(shaderFor(unsupportedBowl.mesh.material).fragmentShader,/float furnishTableContact\(/);
  testDiningBowl.owner.position.x=.14;
  materialDaylight.updateContacts(activeGroups[2]);
  assert.equal(tableUniforms.furnishTableContactCount.value,1,'moving a bowl clears its old contact while the existing light field is reused');
  testDiningBowl.owner.position.x=0;testDiningTable.position.x=.1;
  materialDaylight.updateContacts(activeGroups[2]);
  assert.equal(tableUniforms.furnishTableContactCount.value,0,'moving the table clears its old decor contacts');
  testDiningTable.position.x=0;
  materialDaylight.updateContacts(activeGroups[2]);
  assert.equal(tableUniforms.furnishTableContactCount.value,3,'restoring both poses restores their contacts');
  {
   const outline=new T.Shape([new T.Vector2(2,-.45),new T.Vector2(3.8,-.45),new T.Vector2(3.8,.45),new T.Vector2(2,.45)]);
   outline.holes.push(new T.Path([new T.Vector2(2.97,-.2),new T.Vector2(2.97,.2),new T.Vector2(3.43,.2),new T.Vector2(3.43,-.2)]));
   const slabGeometry=new T.ExtrudeGeometry(outline,{depth:.04,bevelEnabled:false}).rotateX(Math.PI/2).translate(0,.85,0);
   const counter=new T.Group(),slab=new T.Mesh(slabGeometry,new T.MeshStandardMaterial());
   slab.userData.kitchenSlab=true;
   counter.add(slab);activeGroups[2].add(counter);
   const box=()=>new T.BoxGeometry(.16,.085,.16).translate(0,.0425,0);
   const supported=surfaceProp('supported-counter-prop',box(),2.45,.85);
   const inOpening=surfaceProp('prop-in-sink-opening',box(),3.2,.85);
   const raised=surfaceProp('floating-counter-prop',box(),2.85,.91);
   const request=async key=>{
    const waiting=new Promise(resolve=>{notify=resolve;});
    materialDaylight.request({...job,key,geometryKey:key});
    await waiting;
    materialDaylight.updateContacts(activeGroups[2]);
   };
   await request('countertop and support');
   const counterShader=shaderFor(slab.material);
   assert.match(counterShader.fragmentShader,/furnishTableContact\(furnishIrradiancePosition\)/,'a production worktop receives local contact shadows');
   assert.equal(tableUniforms.furnishTableContactCount.value,5,'only the worktop-supported prop adds two footprints');
   assert(tableUniforms.furnishTableContactBoxes.value.slice(3,5).every(box=>Math.abs(box.x-2.45)<.001));
   supported.owner.position.y=.91;
   materialDaylight.updateContacts(activeGroups[2]);
   assert.equal(tableUniforms.furnishTableContactCount.value,3,'lifting a prop stops using the old worktop footprint');
   supported.owner.position.y=.85;
   materialDaylight.updateContacts(activeGroups[2]);
   assert.equal(tableUniforms.furnishTableContactCount.value,5);
   for(const node of [counter,supported.owner,inOpening.owner,raised.owner])node.removeFromParent();
   await request('countertop removed');
   assert.equal(tableUniforms.furnishTableContactCount.value,3,'removing an assembly preserves the table footprints');
  }
  const floorUniforms=shaderFor(original).uniforms;
  const {data:frameData,width:frameWidth,height:frameHeight}=floorUniforms.furnishFloorWindowFrames.value.image;
  assert.equal(shaderFor(original).uniforms.furnishWindowVisibility.value.image.depth,withFrame.height*2,'both visibility blocks share one WebGL texture');
  const floorReflection=landscape.floorReflection;
  assert.equal(frameWidth,floorReflection.width);
  assert.equal(floorUniforms.furnishFloorPhotoRows.value,floorReflection.height);
  assert.equal(frameHeight,3+floorReflection.height+floorReflection.height/2);
  assert.deepEqual(Array.from(frameData.slice(0,4)),Array.from(new Float32Array(framedOpening.frame.edges)));
  assert.equal(frameData[4*(frameWidth-1)+2],Math.fround(landscape.horizonOffset));
  const radiance=Buffer.from(floorReflection.rgb16,'base64');
  assert.equal(radiance.length,6*floorReflection.width*floorReflection.height);
  const skyDirection=new T.Vector3().fromArray(skyLight.direction).normalize();
  const groundGain=1.65*luminance(groundRadiance(skyLight.skyIrradiance,skyLight.sunColor.map(v=>v*skyLight.sun*skyDirection.y)));
  const lastRow=floorReflection.height-1,firstGround=4*(lastRow+3)*frameWidth;
  assert.deepEqual(Array.from(frameData.slice(firstGround,firstGround+3)),
   [0,2,4].map(i=>Math.fround(groundGain*T.DataUtils.fromHalfFloat(radiance.readUInt16LE(6*lastRow*frameWidth+i)))));
  assert.equal(frameData[4*(frameWidth-1)+3],1,'the atlas calibration gain is applied only once');
  let analytic=0,photo=0,coverage=0;
  for(let row=0;row<floorReflection.height;row++){
   const top=90*(.5-row/floorReflection.height),bottom=Math.max(25,90*(.5-(row+1)/floorReflection.height));
   if(top<=bottom)break;
   const a=bottom*Math.PI/180,b=top*Math.PI/180;
   const y=Math.sqrt((Math.sin(a)**2+Math.sin(b)**2)*.5),r=Math.sqrt(1-y*y),weight=Math.sin(b)**2-Math.sin(a)**2;
   for(let col=0;col<frameWidth;col++){
    const azimuth=2*Math.PI*((col+.5)/frameWidth-landscape.horizonOffset),x=r*Math.cos(azimuth),z=r*Math.sin(azimuth);
    const at=4*((row+3)*frameWidth+col);
    analytic+=weight*luminance(directionalSkyRadiance(skyLight,x,y,z,x*skyDirection.x+y*skyDirection.y+z*skyDirection.z));
    photo+=weight*luminance(frameData.subarray(at,at+3));
    coverage+=weight;
   }
  }
  assert(Math.abs((photo-analytic)/coverage)<.001,'the uploaded HDR sky matches the room sky over the same projected angular band');
  const filteredAt=4*(3+floorReflection.height)*frameWidth;
  const filtered=frameData.subarray(filteredAt);
  assert(filtered.every(value=>Number.isFinite(value)&&value>=0));
  assert(filtered.some((value,i)=>{
   const channel=i%4,left=12*frameWidth+2*i-channel;
   return channel!==3&&Math.abs(value-(frameData[left]+frameData[left+4])/2)>.02;
  }),
   'the shared atlas carries a distinct, roughness-filtered HDR level');
  const supportGroup=new T.Group(),support=new T.Group(),legGeometry=new T.BoxGeometry(.045,.5,.045).translate(0,.25,0);
  const position=legGeometry.attributes.position;
  for(let i=0;i<position.count;i++)position.setX(i,position.getX(i)-position.getY(i)*.8);
  const leg=new T.Mesh(legGeometry,material);
  leg.castShadow=true;
  support.userData={fid:'splayed-support',floorBase:{known:true,z:0}};
  support.position.set(1.1,0,2.5);
  support.add(leg);supportGroup.add(support);
  materialDaylight.updateContacts(supportGroup);
  const floorShaderWithContact=shaderFor(activeFloor.material);
  assert(floorShaderWithContact.fragmentShader.includes('furnishReceiverAtlasUv.y>1.0'));
  assert(floorShaderWithContact.fragmentShader.includes('vec4 localDay=texture2D(furnishReceiverAtlas,floorUv);'));
  assert(floorShaderWithContact.fragmentShader.includes('e=mix(e,localE,coverage);'));
  assert(floorShaderWithContact.fragmentShader.includes('if(furnishFixtureIrradianceActive>0.0&&coverage>0.0)'));
  assert.doesNotMatch(tableShader.fragmentShader,/vec2 floorUv=/,'movable tabletop shaders retain the original correction');
  assert.match(floorShaderWithContact.fragmentShader,/texelFetch\(furnishIrradianceRooms,/);
  assert.match(floorShaderWithContact.fragmentShader,/texture2D\(furnishIrradianceRooms,uv\)\.a/);
  assert.equal(floorShaderWithContact.uniforms.furnishFloorContact,undefined);
  const roomTexture=floorShaderWithContact.uniforms.furnishIrradianceRooms.value;
  assert.equal(roomTexture.minFilter,T.LinearFilter,'contact shadows use hardware filtering, and metadata reads exact texels');
  const contact=roomTexture.image;
  const [minX,minZ,maxX,maxZ]=withFrame.bounds;
  function floorContactAt(x,z){
   const u=Math.floor(contact.width*(x-minX)/(maxX-minX)),v=Math.floor(contact.height*(z-minZ)/(maxZ-minZ));
   return contact.data[4*(u+v*contact.width)+3];
  }
  assert.ok(floorContactAt(1.1,2.5)>70,'the floor shadow attaches to the real foot');
  assert.equal(floorContactAt(.84,2.5),0,'the raised part of the leg no longer projects a contact onto the floor');
  support.position.x+=.6;
  support.scale.x=-1;
  materialDaylight.updateContacts(supportGroup);
  assert.equal(floorContactAt(1.1,2.5),0,'moving the model clears the previous cast');
  assert.ok(floorContactAt(1.7,2.5)>70,'the mirrored foot casts at its new position');
  assert(contact.data.every((value,i)=>i%4===3||value===withFrame.mask[i]),'contact edits preserve room and height channels');
  assert(withFrame.mask.every((value,i)=>i%4!==3||!value),'the immutable solver mask never receives contact edits');
  support.position.y+=.25;
  materialDaylight.updateContacts(supportGroup);
  assert.equal(floorContactAt(1.7,2.5),0,'a raised support no longer contributes floor contact');
  const dx=(maxX-minX)/contact.width,dz=(maxZ-minZ)/contact.height,half=.012;
  const smallFoot=new T.Group(),smallLeg=new T.Mesh(new T.BoxGeometry(2*half,.24,2*half).translate(0,.12,0),material);
  smallFoot.userData={fid:'narrow-support',floorBase:{known:true,z:0}};
  smallFoot.position.set(minX+(Math.floor((1.1-minX)/dx)+.5)*dx,0,minZ+(Math.floor((2.5-minZ)/dz)+.5)*dz);
  smallLeg.castShadow=true;smallFoot.add(smallLeg);supportGroup.add(smallFoot);
  materialDaylight.updateContacts(supportGroup);
  const edge=d=>d/Math.hypot(d,.022),angularWidth=d=>(edge(half-d)-edge(-half-d))*.5;
  let expected=0;
  for(let j=0;j<16;j++)for(let i=0;i<16;i++){
   const u=((i+.5)/16-.5)*dx,v=((j+.5)/16-.5)*dz;
   const fade=1-Math.max(0,Math.abs(u)-half,Math.abs(v)-half)/.20;
   expected+=255*fade*angularWidth(u)*angularWidth(v)/256;
  }
  assert(Math.abs(floorContactAt(smallFoot.position.x,smallFoot.position.z)-expected)<3,
   'a narrow foot covers the texel area without gaining weight at its center');
  assert.notEqual(original.customProgramCacheKey(),defaultKey);
  const cutaway=require('../src/render/scene-observation.js').create(T);
  cutaway.update(new T.PerspectiveCamera(),new T.Box3(new T.Vector3(-1,-1,-1),new T.Vector3(1,1,1)),activeGroups[2]);
  const clipped=activeMesh.material;
  assert.notEqual(clipped,original);
  assert.equal(clipped.defines.FURNISH_BAKED_DAYLIGHT,1);
  assert.match(shaderFor(clipped).fragmentShader,/sampler3D furnishIrradiance/);
  cutaway.clear();
  activeMesh.material=new T.MeshStandardMaterial();
  materialDaylight.request({...job,key:'updated'});
  assert.equal(original.defines.FURNISH_BAKED_DAYLIGHT,undefined,'detached variants restore their legacy program');
  assert.equal(original.customProgramCacheKey(),defaultKey);
  assert.doesNotMatch(shaderFor(original).fragmentShader,/sampler3D furnishIrradiance/);
  assert.equal(activeMesh.material.defines.FURNISH_BAKED_DAYLIGHT,undefined,'plain materials keep the same active shader defines');
  assert.match(shaderFor(activeMesh.material).fragmentShader,/sampler3D furnishIrradiance/);
  materialDaylight.reset();
  assert.equal(activeMesh.material.defines.FURNISH_BAKED_DAYLIGHT,undefined);
  const idleShader=shaderFor(activeMesh.material);
  assert.doesNotMatch(idleShader.fragmentShader,/sampler3D furnishIrradiance/);
  assert(idleShader.uniforms.furnishIrradiance,'cached realtime programs retain the shared uniform table on return');
  clipped.onBeforeRender(renderer);
  assert.equal(clipped.defines.FURNISH_BAKED_DAYLIGHT,undefined,'an inherited draw hook drops dormant textures on a cached copy');

  const requests=[];
  let failFixtureUpdate=false,replacedMaterial;
  globalThis.Worker=class{
   postMessage({id,light,fixturesOnly}){
    requests.push(fixturesOnly);
    if(fixturesOnly&&failFixtureUpdate){
     this.onmessage({data:{id,error:'fixture update failed'}});
     return;
    }
    if(fixturesOnly)replacedMaterial=activeMesh.material=new T.MeshStandardMaterial();
    const fixtureVolume=light.fixtures?withFrame.volume.slice():null;
    const field=fixturesOnly?{fixturesOnly,fixtureVolume,fixtureOrders:4,width:withFrame.width,depth:withFrame.depth,height:withFrame.height}:
     {...withFrame,fixtureVolume,fixtureOrders:fixtureVolume?4:0};
    this.onmessage({data:{id,field,ms:10}});
   }
   terminate(){}
  };
  const litJob={...job,key:'fixtures-on',daylightKey:'unchanged-daylight',fixtureKey:job.geometryKey,light:{...job.light,fixtures:{}}};
  const requestAndWait=next=>new Promise(resolve=>{notify=resolve;materialDaylight.request(next);});
  await requestAndWait(litJob);
  const lightingUniforms=shaderFor(activeMesh.material).uniforms;
  const liveDaylight=lightingUniforms.furnishIrradiance.value;
  const liveFixture=lightingUniforms.furnishFixtureIrradiance.value;
  const litBytes=materialDaylight.status().bytes;
  let fixtureDisposals=0;
  liveFixture.addEventListener('dispose',()=>fixtureDisposals++);
  assert(materialDaylight.fixturesActive());
  await requestAndWait({...job,key:'fixtures-off',daylightKey:litJob.daylightKey});
  assert.equal(requests.length,1,'switching off only the fixtures skips the worker');
  assert.equal(materialDaylight.status().reusedDaylight,true);
  assert.equal(materialDaylight.status().bytes,litBytes-withFrame.volume.byteLength);
  assert.equal(materialDaylight.status().fixtureOrders,0);
  assert.equal(lightingUniforms.furnishIrradiance.value,liveDaylight);
  assert.equal(lightingUniforms.furnishFixtureIrradiance.value,null);
  assert.equal(fixtureDisposals,1);
  assert(!materialDaylight.fixturesActive());
  await requestAndWait(litJob);
  assert.equal(requests.length,2,'turning on rebuilds the released fixture layer');
  assert(materialDaylight.fixturesActive());
  assert.equal(lightingUniforms.furnishIrradiance.value,liveDaylight,'turning fixtures on preserves the original daylight texture');
  const replacedShader=shaderFor(replacedMaterial);
  assert.match(replacedShader.fragmentShader,/sampler3D furnishIrradiance/,'materials replaced during the solve still use daylight');
  assert.equal(replacedShader.uniforms.furnishIrradiance.value,liveDaylight);
  activeMesh.material=new T.MeshStandardMaterial();
  materialDaylight.refreshMaterials(activeGroups);
  const washedShader=shaderFor(activeMesh.material);
  assert.match(washedShader.fragmentShader,/sampler3D furnishIrradiance/,'a later material refresh preserves daylight without solving again');
  assert.equal(washedShader.uniforms.furnishIrradiance.value,liveDaylight);
  assert.equal(materialDaylight.status().bytes,litBytes);
  assert.equal(materialDaylight.status().reusedDaylight,true);
  await requestAndWait({...job,key:'new-sun-and-fixtures-off',daylightKey:'changed-daylight',light:{...job.light,sun:0}});
  assert.deepEqual(requests,[false,true,false],'only an unchanged daylight request with re-enabled fixtures can skip the daylight solve');
  assert.equal(materialDaylight.status().reusedDaylight,undefined);
  const noSunAtlas=shaderFor(activeMesh.material).uniforms.furnishFloorWindowFrames.value.image.data;
  assert.deepEqual(noSunAtlas.subarray(12*frameWidth,12*frameWidth+3),frameData.subarray(12*frameWidth,12*frameWidth+3),
   'changing the direct solar beam does not change the calibrated upper sky');
  assert(noSunAtlas[firstGround]<frameData[firstGround],'the photographed ground still responds to direct sun');
  failFixtureUpdate=true;
  await requestAndWait({...litJob,key:'new-sun-and-fixtures-on',daylightKey:'changed-daylight',light:{...litJob.light,sun:0}});
  assert.deepEqual(requests.slice(3),[true,false],'a failed fixture-only solve falls back to the full solve once');
  assert(materialDaylight.fixturesActive());
  materialDaylight.reset();
  activeFloor.removeFromParent();

  const compileScene=new T.Scene(),compileCamera=new T.PerspectiveCamera();
  const glass=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshPhysicalMaterial({transmission:1}));
  compileScene.add(...activeGroups,glass);
  activeMesh.material=original;
  let linkReady=false,dragging=false,surface=null,requested,queued,changed=0;
  const passes=[],maskPasses=[];
  const queuedProgram={program:{},isReady:()=>linkReady,getUniforms(){}};
  const compileRenderer={...renderer,extensions:{has:()=>true},info:{programs:[]},
   autoClear:false,shadowMap:{enabled:true},
   getRenderTarget:()=>surface,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
   setRenderTarget:t=>{surface=t;},render(batch,view){
    assert(surface?.isWebGLRenderTarget);
    assert.equal(surface.texture.format,T.RGBAFormat);
    assert.equal(surface.texture.type,T.HalfFloatType);
    assert(surface.depthTexture.isDepthTexture,'the mirror depth attachment is sampleable');
    assert.equal(surface.depthTexture.type,T.UnsignedIntType);
    assert.equal(surface.depthTexture.minFilter,T.NearestFilter);
    assert.equal(surface.depthTexture.image.width,surface.width);
    assert.equal(surface.depthTexture.image.height,surface.height);
    assert(batch.children[0].geometry.attributes.reflectance.normalized);
    assert(batch.children[1].geometry.attributes.pane.normalized);
    const opaque=batch.children[0],{position,planarReceiver}=opaque.geometry.attributes;
    assert(planarReceiver?.normalized&&planarReceiver.array instanceof Uint16Array);
    assert(!batch.children[1].geometry.hasAttribute('planarReceiver'),'transparent panes only transmit mirror light');
    assert.match(opaque.material.fragmentShader,/furnishReceiverInRoom\(surfaceReceiver\.xy,sharedCeiling\?0\.0:room\)/);
    const verticesOn=mesh=>Array.from({length:position.count},(_,i)=>i)
     .filter(i=>Math.abs(position.getZ(i)-mesh.position.z)<.031);
    const fixed=verticesOn(painted).filter(i=>planarReceiver.getX(i)>0);
    assert(fixed.length,'fixed painted geometry reads its surface chart');
    assert(verticesOn(movingPainted).every(i=>planarReceiver.getX(i)===0),'a moving surface stays on the volume fallback');
    const authored=painted.geometry.attributes.position,chart=painted.geometry.attributes.furnishReceiverUv;
    for(const i of fixed){
     const indices=Array.from({length:authored.count},(_,j)=>j).filter(j=>chart.getY(j)>0&&
      Math.abs(authored.getX(j)+painted.position.x-position.getX(i))<1e-6&&
      Math.abs(authored.getY(j)+painted.position.y-position.getY(i))<1e-6&&
      Math.abs(authored.getZ(j)+painted.position.z-position.getZ(i))<1e-6);
     assert(indices.some(j=>{
      const room=Math.floor(chart.getX(j));
      return Math.abs(chart.getX(j)-room-planarReceiver.getX(i))<1e-5&&
       Math.abs(chart.getY(j)-planarReceiver.getY(i))<1e-5&&
       planarReceiver.array[3*i+2]===room;
     }),'the reflected triangle carries the same chart coordinates as the visible wall');
    }
    assert.equal(opaque.material.uniforms.furnishReceiverAtlasActive.value,Number(warming.status().state==='ready'));
    assert.equal(batch.children[1].material.depthWrite,false,'a pane attenuates color without replacing the solid hit depth');
    assert.equal(batch.children[1].material.blendDstAlpha,T.SrcAlphaFactor);
    assert.equal(compileRenderer.shadowMap.enabled,false);
    assert.equal(compileRenderer.autoClear,true);
    maskPasses.push({target:surface,y:view.position.y,material:batch.children[0].material,opaque:batch.children[0].geometry.attributes.position.array.slice()});
   },compile(batch){
    const visits=[];batch.traverse(mesh=>visits.push(mesh));
    assert.deepEqual(visits,[activeMesh,glass]);
    assert.equal(original.defines.FURNISH_BAKED_DAYLIGHT,1);
    passes.push(surface?'linear':'screen');
    compileRenderer.info.programs=[queuedProgram];
   }};
  globalThis.Worker=class{
   postMessage({id}){requested(()=>this.onmessage({data:{id,field:withFrame,ms:0}}));}
   terminate(){}
  };
  const warming=FurnishIndoorDaylight.create(T,compileRenderer,{compileScene,compileCamera,invalidate(){},onChange(){changed++;},interacting:()=>dragging,
   withCompileLights(fixtures,compile){assert.equal(fixtures,false);compile();}});
  try{
   queued=new Promise(resolve=>{requested=resolve;});
   warming.request(job);
   (await queued)();
   assert.deepEqual(passes,['screen','linear']);
   assert.equal(surface,null);
   assert.equal(original.defines.FURNISH_BAKED_DAYLIGHT,undefined,'the visible fallback keeps its own program');
   assert.equal(warming.status().state,'preparing','a solved field waits for pending programs');
   warming.reset();
   linkReady=true;
   await new Promise(resolve=>setTimeout(resolve,30));
   assert.equal(changed,0,'leaving cancels installation of a completed field');
   assert.equal(warming.status().state,'off');
   linkReady=false;
   queued=new Promise(resolve=>{requested=resolve;});
   warming.request(job);
   (await queued)();
   linkReady=true;
   dragging=true;
   await new Promise(resolve=>setTimeout(resolve,30));
   assert.equal(warming.status().state,'preparing','shader initialization yields to active camera input');
   dragging=false;
   await new Promise(resolve=>setTimeout(resolve,30));
   assert.equal(warming.status().state,'ready');
   assert.equal(changed,1);
   warming.reset();
   queued=new Promise(resolve=>{requested=resolve;});
   warming.request(job);
   const finishWorker=await queued;
   const originalPasses=passes.length;
   dragging=true;
   compileCamera.position.z=.2;
   finishWorker();
   await new Promise(resolve=>setTimeout(resolve,30));
   assert.equal(warming.status().state,'preparing','an empty shader queue does not install a field mid-drag');
   assert.equal(passes.length,originalPasses,'the viewport keeps its existing shaders while moving');
   dragging=false;
   await new Promise(resolve=>setTimeout(resolve,40));
   assert.deepEqual(passes.slice(originalPasses),['screen','linear'],'the final camera prepares both color passes');
   assert.equal(warming.status().state,'ready');
   compileCamera.position.y=1.6;
   warming.updateReflection(false);
   const firstMask=warming.status().reflection;
   assert.equal(firstMask.active,true);
   assert.equal(firstMask.revision,1);
   assert.equal(maskPasses[0].y,2*.066-1.6,'the physical floor is the camera mirror plane');
   assert.equal(surface,null);
   assert.equal(compileRenderer.shadowMap.enabled,true);
   assert.equal(compileRenderer.autoClear,false);
   warming.updateReflection(false);
   assert.equal(maskPasses.length,1,'a stationary view reuses the projected mask');
   compileCamera.position.x=.12;
   warming.updateReflection(false);
   assert.equal(maskPasses.length,2,'a camera move updates without rebuilding the light field');
   assert.equal(warming.status().state,'ready');
   movingSash.position.x+=.25;
   warming.updateReflection(true);
   assert.equal(warming.status().reflection.active,true);
   assert.equal(maskPasses.length,3,'a translating frame redraws even with a fixed camera');
   const moved=maskPasses[2].opaque.filter((value,i)=>value!==maskPasses[1].opaque[i]);
   assert.equal(moved.length,movingSash.geometry.index.count,'the moving leaf is the only changed proxy');
   assert(maskPasses[2].opaque.every((value,i)=>value===maskPasses[1].opaque[i]||i%3===0&&Math.abs(value-maskPasses[1].opaque[i]-.25)<1e-6));
   movingSash.position.x-=.25;
   warming.updateReflection(false);
   assert.deepEqual(maskPasses[3].opaque,maskPasses[1].opaque,'the final frame tracks the leaf back to its start');
   const litRevision=warming.status().reflection.revision;
   queued=new Promise(resolve=>{requested=resolve;});
   warming.request({...job,key:'different-light',light:{...job.light,sun:0}});
   const finishNewLight=await queued;
   finishNewLight();
   await new Promise(resolve=>setTimeout(resolve,30));
   warming.updateReflection(false);
   assert.equal(warming.status().reflection.revision,litRevision+1,'new illumination refreshes reflection colors at a fixed camera');
   movingSash.removeFromParent();
   warming.updateReflection(true);
   assert.equal(warming.status().reflection.active,false,'a removed proxy needs a new snapshot');
   framedWall.add(movingSash);
   queued=new Promise(resolve=>{requested=resolve;});
   warming.request({...job,key:'new-geometry',geometryKey:'other-geometry'});
   warming.updateReflection(false);
   assert.equal(warming.status().reflection.active,false,'a geometry revision rejects its predecessor mask');
   const finishSameLayout=await queued;
   warming.updateReflection(false);
   assert.equal(warming.status().reflection.active,true,'a fresh mask can use the unchanged window layout while lighting solves');
   assert.equal(maskPasses.at(-1).material,maskPasses[0].material,'new geometry reuses the planar color program');
   assert.equal(warming.status().state,'preparing');
   finishSameLayout();
   await new Promise(resolve=>setTimeout(resolve,30));
   queued=new Promise(resolve=>{requested=resolve;});
   warming.request({...job,key:'new-window',geometryKey:'new-window',readGeometry:()=>({...frameScene,reflectionLayout:'moved-window'})});
   await queued;
   warming.updateReflection(false);
   assert.equal(warming.status().reflection.active,false,'a new aperture layout must wait for matching window uniforms');
   let disposed=false;
   maskPasses[0].target.addEventListener('dispose',()=>{disposed=true;});
   warming.reset();
   assert(disposed,'leaving realtime daylight frees the mask target');
  }finally{warming.reset();}
 }finally{
  materialDaylight.reset();
  if(workerBefore===undefined)delete globalThis.Worker;else globalThis.Worker=workerBefore;
  if(locationBefore===undefined)delete globalThis.location;else globalThis.location=locationBefore;
 }
 const paint=new T.MeshStandardMaterial({color:'#f4f0e8',roughness:.92});
 const wall=new T.Mesh(new T.BoxGeometry(1.2,2.8,.2),[paint,paint,paint,paint,paint,paint]);
 wall.position.set(.6,1.4,-.1);wall.userData.recessWall=true;archUp.add(wall);
 const sideWall=new T.Mesh(new T.BoxGeometry(.2,2.8,1.1),paint);
 sideWall.position.set(-.1,1.4,.55);sideWall.userData.recessWall=true;archUp.add(sideWall);
 const lintel=new T.Mesh(new T.BoxGeometry(.9,.7,.2),paint);
 lintel.position.set(1.65,2.45,-.1);lintel.userData.recessWall=true;archUp.add(lintel);
 const model=new T.Group(),foot=new T.Mesh(new T.BoxGeometry(.05,.5,.05),material);
 foot.position.y=.25;
 model.position.set(1,.06,2);
 model.userData={fid:'chair',floorBase:{roomId:id,known:true,z:60}};
 model.add(foot);furnG.add(model);
 const pilot=FurnishInteriorDaylight.create(T,scene,{wx:n=>n/1000,wz:n=>n/1000,inside:inPoly});
 const paneMaterial=new T.MeshPhysicalMaterial({roughness:.05,transparent:true,opacity:.28,depthWrite:false});
 pilot.prepareGlass(paneMaterial);
 const paneShader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};
 paneMaterial.onBeforeCompile(paneShader);
 assert.match(paneShader.fragmentShader,/reflect\(-windowView,normal\)/);
 assert.match(paneShader.fragmentShader,/furnishWindowPanel\.xy/);
 assert.equal(paneMaterial.roughness,.05);
 assert.equal(paneMaterial.opacity,.28);
 const slidingPane=new T.MeshStandardMaterial({transparent:true,opacity:.18,depthWrite:false,side:T.DoubleSide});
 pilot.prepareSlidingGlass(slidingPane);
 const slidingKey=slidingPane.customProgramCacheKey(),slidingCompile=slidingPane.onBeforeCompile;
 pilot.prepareSlidingGlass(slidingPane);
 assert.equal(slidingPane.onBeforeCompile,slidingCompile,'rebuilding with a cached material binds the shader only once');
 assert.equal(slidingPane.customProgramCacheKey(),slidingKey);
 const slidingShader={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader};
 slidingPane.onBeforeCompile(slidingShader);
 assert.match(slidingShader.fragmentShader,/if\(furnishDaylightTransportActive>0\.0\)/);
 assert.match(slidingShader.fragmentShader,/1\.0-sqrt\(max\(0\.0,1\.0-opacity\)\)/);
 assert.match(slidingShader.fragmentShader,/outgoingLight=totalSpecular\/max\(diffuseColor.a,0\.01\)/);
 assert.doesNotMatch(slidingShader.fragmentShader,/furnishWindowEmitter/);
 assert.equal(slidingPane.opacity,.18,'ray transport still reads the production opacity');
 // The renderer now resolves lighting through the registered project.
 const projects=require('../scripts/project-models.cjs').registered(require('node:path').resolve(__dirname,'..'));
 const profile=projects.find(project=>project.planId===plan.id)?.lighting?.data;
 if(!profile?.daylight)throw Error('This integration test needs the matching registered daylight project');
 globalThis.FurnishModelAssets={lightingFor:id=>id===plan.id?profile:null};
 const begin=p=>pilot.begin(p,archFloor,archUp,furnG,[{id:'chair',type:'chair'}]);
 pilot.setLight(1);
 begin(plan);pilot.contacts();
 const [sky,patch]=pilot.overlay.children;
 assert.ok(sky.visible&&sky.isInstancedMesh&&patch.isInstancedMesh);
 assert.equal(sky.count,4);
 assert.equal(patch.count,1);
 assert.notEqual(foot.material,material);
 assert.equal(foot.material.color.getHex(),material.color.getHex());
 const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <aomap_fragment>'};
 foot.material.onBeforeCompile(shader);
 const floorShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <shadowmap_pars_fragment>\n#include <roughnessmap_fragment>\n#include <lights_fragment_begin>\n#include <aomap_fragment>'};
 floor.material.onBeforeCompile(floorShader);
 assert.notEqual(floor.material,foot.material,'Surface-specific hooks never replace generic shared materials');
 assert.match(floorShader.fragmentShader,/floorContact/);
 assert.match(floorShader.fragmentShader,/if\(furnishDaylightTransportActive<0\.5\)\{\s*vec3 floorProximity/,
  'the floor fallback does not attenuate solved wall and furniture shadows a second time');
 assert.match(floorShader.fragmentShader,/finishTileUV/,'Saved layouts receive actual tile shading');
 assert.match(floorShader.fragmentShader,/#include <shadowmap_pars_fragment>/,'Decorated materials share the production shadow filter');
 assert.match(floorShader.fragmentShader,/furnishDaylightTransportActive>0\.5\?directionalLightShadow\.shadowRadius:-furnishReceiverSpread/,
  'Real-time daylight uses the solar blocker search and smooth view keeps its decorative filter');
 assert.match(floorShader.fragmentShader,/spotLightShadow.shadowRadius, vSpotLightCoord/,'Spot filters are unchanged');
 assert.equal(floor.material.roughness,floorMaterial.roughness);
 assert.equal(floor.material.map,floorMaterial.map);
 const finish=shader.uniforms.furnishFinishField.value.image;
 const finishBounds=shader.uniforms.furnishFinishBounds.value;
 const contact=(x,z,channel=0)=>{
  const col=Math.floor((x-finishBounds.x)*finishBounds.z*finish.width);
  const row=Math.floor((z-finishBounds.y)*finishBounds.w*finish.height);
  return finish.data[(col+row*finish.width)*4+channel];
 };
 assert.ok(contact(.6,.025)>100,'Floor receives a narrow contact term in front of the physical wall');
 assert.equal(contact(.6,.30),0);
 assert.equal(contact(1.65,.025),0,'An elevated lintel does not shade the doorway floor');
 assert.ok(contact(.08,.08,2)>125,'Both low wall planes attenuate the corner');
 assert.equal(contact(.82,.08,2),0,'A single wall is not treated as a corner');
 const wallShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <roughnessmap_fragment>\n#include <lights_fragment_begin>\n#include <aomap_fragment>'};
 wall.material[0].onBeforeCompile(wallShader);
 assert.match(wallShader.fragmentShader,/paintGrain/);
 assert.match(wallShader.fragmentShader,/verticalFalloff,paintCoverage\*emitter.w/);
 assert.doesNotMatch(wallShader.fragmentShader,/furnishSoftWindowReflection/);
 assert.match(wallShader.fragmentShader,/float interior=hasPaint/,'A room-facing finish mask limits wall lighting');
 assert.match(wallShader.fragmentShader,/if\(hasPaint>0\.0&&furnishDaylightTransportActive<0\.5\)\{\s*float localCorner/);
 pilot.setTransport(true);
 assert.equal(floorShader.uniforms.furnishDaylightTransportActive.value,1);
 assert.equal(wallShader.uniforms.furnishDaylightTransportActive.value,1);
 assert.equal(patch.visible,false,'physical daylight owns the corresponding floor contact');
 pilot.setTransport(false);
 assert.equal(patch.visible,true,'leaving the mode restores the fallback contact');
 const {width,height,data}=shader.uniforms.furnishDaylightMap.value.image;
 const bounds=shader.uniforms.furnishDaylightBounds.value;
 const sample=(x,y)=>{
  const col=Math.floor((x/1000-bounds.x)*bounds.z*width),row=Math.floor((y/1000-bounds.y)*bounds.w*height);
  return Array.from(data.slice(4*(col+width*row),4*(col+width*row)+4));
 };
 assert.ok(sample(1900,350)[0]>sample(1900,4000)[0],'Daylight falls off into the living room');
 assert.equal(sample(1900,-140)[0],0,'The daylight map fades beyond the exterior boundary');
 assert.ok(sample(3740,2300)[0]<sample(3150,2300)[0],'Living daylight fades at the hall transition');
 assert.deepEqual(sample(4100,2300),[0,0,0,0],'The hall receives no invented window');
 assert.deepEqual(sample(6250,2400).slice(2),[2,3],'Both physical master bedroom apertures contribute');
 assert.ok(sample(6250,200)[0]>sample(6250,4400)[0],'Bay light reaches the sleep area');
 assert.ok(sample(6250,4400)[1]>sample(6250,200)[1],'The opposite window lights the reading end');
 assert.deepEqual(sample(9200,1400).slice(2),[4,0],'A side-wall aperture lights its own kitchen');
 const shapes=shader.uniforms.furnishWindowShapes.value;
 assert.deepEqual(shapes.slice(2).map(shape=>shape.toArray().slice(2)),[[0,1],[0,-1],[1,0],[0,0],[0,0],[0,0]]);
 const sources=shader.uniforms.furnishDaylightSources.value;
 assert.ok(Math.abs(sources[2].y-1.471)<1e-9&&sources[2].z===-.48);
 assert.equal(sources[3].z,5);
 assert.equal(sources[1].w,1);
 assert.equal(sources[2].w,0);
 pilot.setLight(.8,{position:[0,.3,-1],warm:.7});
 assert.ok(shader.uniforms.furnishSkyTint.value.z<1);
 const skyTint=new T.Color();
 sky.getColorAt(0,skyTint);assert.ok(skyTint.b<1);
 sky.getColorAt(1,skyTint);assert.equal(skyTint.b,1);
 assert.equal(shader.uniforms.furnishDaylightStrength.value,.8);
 const transform=new T.Matrix4();
 patch.getMatrixAt(0,transform);
 assert.ok(Math.abs(transform.elements[13]-.0625)<1e-6);
 model.position.x+=.5;
 pilot.contacts();patch.getMatrixAt(0,transform);
 assert.equal(transform.elements[12],1.5);
 furnG.visible=false;pilot.contacts();assert.equal(patch.count,0);
 furnG.visible=true;pilot.contacts();assert.equal(patch.count,1);
 floor.visible=false;pilot.contacts();assert.equal(patch.count,0);
 floor.visible=true;pilot.contacts();assert.equal(patch.count,1);
 model.position.y+=.3;pilot.contacts();assert.equal(patch.count,0);
 archUp.visible=false;pilot.contacts();assert.equal(shader.uniforms.furnishWallContact.value,0);
 archUp.visible=true;pilot.contacts();assert.equal(shader.uniforms.furnishWallContact.value,1);
 const cabinet=new T.Group(),sideboardId='fmv62bwbp1';
 cabinet.position.set(2,.06,3);
 cabinet.userData={fid:sideboardId,floorBase:{roomId:id,known:true,z:60}};
 const base=new T.Mesh(new T.BoxGeometry(.82,.08,.4),material);
 base.position.y=.04;cabinet.add(base);
 const door=new T.Mesh(new T.BoxGeometry(.82,.64,.02),paint);
 door.position.set(0,.4,.2);door.userData.cabinetDoorSize={width:820,height:640};
 const backboards=[.55,.85].map(y=>{
  const board=new T.Mesh(new T.BoxGeometry(.9,.3,.024),material);
  board.position.set(0,y,-.2);
  board.userData.cabinetSection='operationBack';cabinet.add(board);
  return board;
 });
 const veneerSource=new T.MeshStandardMaterial({color:'#765239',map:new T.Texture(),normalMap:new T.Texture(),roughness:.7});
 const veneerBoard=new T.Mesh(new T.BoxGeometry(.29,.9,.02),veneerSource);
 veneerBoard.userData.cabinetSurface='black-walnut-warm';
 cabinet.add(veneerBoard);
 cabinet.add(door);furnG.add(cabinet);
 pilot.begin(plan,archFloor,archUp,furnG,[{id:'chair',type:'chair'},{id:sideboardId,type:'cabinet'}]);
 pilot.contacts();
 assert.equal(patch.count,3);
 patch.getMatrixAt(0,transform);
 assert.ok(Math.abs(transform.elements[14]-3.2)<1e-6,'An unlabelled fixed board uses its physical edge');
 const cabinetShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <aomap_fragment>'};
 door.material.onBeforeCompile(cabinetShader);
 assert.match(cabinetShader.fragmentShader,/lacquer/);
 assert.match(cabinetShader.fragmentShader,/furnishSoftWindowReflection/);
 assert.match(cabinetShader.fragmentShader,/emitter.w\*windowFacing/);
 assert.match(cabinetShader.fragmentShader,/fwidth\(edgeDistance\)/);
 assert.ok(Math.abs(cabinetShader.uniforms.furnishEdgeMax.value.y-.32)<1e-6);
 assert.equal(door.geometry.parameters.width,.82,'The finish treatment preserves production face dimensions');
 const boardShaders=backboards.map(board=>{
  const s={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <aomap_fragment>'};
  board.material.onBeforeCompile(s);return s;
 });
 assert.match(boardShaders[0].fragmentShader,/furnishRoomDaylight/);
 assert.doesNotMatch(boardShaders[0].fragmentShader,/furnishNiche|openingAt/,'Board edges no longer have a painted-on shadow');
 assert.equal(backboards[0].material,backboards[1].material,'Split panels use the same lighting across their joint');
 assert.match(floorShader.fragmentShader,/directLight.color\*=furnishSunThroughWindow/);
 assert.match(floorShader.fragmentShader,/vec3 hit=travel\*sun-delta/);
 assert.match(floorShader.fragmentShader,/incidence<=0.001.*return 0.0/);
 const veneerShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <roughnessmap_fragment>'};
 veneerBoard.material.onBeforeCompile(veneerShader);
 assert.match(veneerShader.fragmentShader,/vMapUv\/1.0000/);
 assert.equal(veneerBoard.material.map,veneerSource.map,'Veneer keeps its physical UV and resolved texture');
 assert.equal(veneerBoard.material.normalMap,veneerSource.normalMap);
 assert.equal(veneerBoard.material.color.getHex(),veneerSource.color.getHex());
 base.userData.cabinetSection='bottom';
 const lowFront=door.clone();lowFront.position.set(0,.321,.22);
 lowFront.userData.cabinetDrawerBoard='front';cabinet.add(lowFront);
 const innerBoard=new T.Mesh(new T.BoxGeometry(.02,.3,.4),material);
 innerBoard.position.y=.168;cabinet.add(innerBoard);
 const insetSupport=new T.Mesh(new T.BoxGeometry(.025,.4,.3),material);
 insetSupport.position.set(.1,.2,0);cabinet.add(insetSupport);
 pilot.begin(plan,archFloor,archUp,furnG,[{id:sideboardId,type:'cabinet'}]);
 pilot.contacts();
 assert.equal(patch.count,3,'An overlapping support, low drawer front and elevated divider add no extra shadow');
 patch.getMatrixAt(0,transform);
 assert.ok(Math.abs(transform.elements[14]-3.2)<1e-6,'The soft shadow starts at the fixed base edge');
 assert.ok(Math.abs(Math.hypot(...transform.elements.slice(4,7))-.10)<1e-6,'The base contact falls to zero 50mm from its edge');
 cabinet.position.y+=.012;pilot.contacts();assert.equal(patch.count,0);
 cabinet.position.y-=.012;
 cabinet.rotation.y=Math.PI/2;cabinet.scale.x=-1;cabinet.remove(base,insetSupport);
 const footMesh=new T.Mesh(new T.BoxGeometry(.025,.12,.025),material);
 footMesh.position.set(.28,.06,.1);cabinet.add(footMesh);
 const pegboard=new T.Mesh(new T.BoxGeometry(.82,.8,.018),material);
 pegboard.position.set(0,.4,-.1);cabinet.add(pegboard);
 const contactFloor=floor.clone();contactFloor.position.x=4.15;contactFloor.userData={floor:true,room:'area_fmv3qb1oi5'};
 archFloor.add(contactFloor);cabinet.position.x=4.15;cabinet.userData.floorBase.roomId=contactFloor.userData.room;
 pilot.begin(plan,archFloor,archUp,furnG,[{id:sideboardId,type:'bookshelf_yeswood_y52y09'}]);
 pilot.contacts();assert.equal(patch.count,2,'A bookcase outside the living area keeps its two distinct contacts');
 const support=[];
 for(let i=0;i<patch.count;i++){
  patch.getMatrixAt(i,transform);
  support.push([transform.elements[12],transform.elements[14],Math.hypot(...transform.elements.slice(4,7))].map(n=>Math.round(n*1000)));
 }
 assert.deepEqual(support,[[4250,3280,85],[4050,3000,78]],'Mirrored and rotated feet and thin boards retain compact shadows');
 archFloor.remove(contactFloor);cabinet.position.y+=.1;
 const sofa=new T.Group(),sofaBase=new T.Mesh(new T.BoxGeometry(2,.12,.8),material);
 sofaBase.position.y=.06;sofa.add(sofaBase);sofa.position.set(2,.06,.5);sofa.rotation.y=Math.PI/2;
 sofa.userData={fid:'sofa',floorBase:{roomId:id,known:true,z:60}};furnG.add(sofa);
 pilot.begin(plan,archFloor,archUp,furnG,[{id:'sofa',type:'sofa_yeswood_cherry',w:2000,d:800,h:870}]);
 pilot.contacts();
 assert.equal(shader.uniforms.furnishSofaVisible.value,1);
 assert.equal(shader.uniforms.furnishSofaPose.value.x,2);
 assert.equal(shader.uniforms.furnishSofaPose.value.w,1);
 assert.ok(Math.abs(shader.uniforms.furnishSofaSize.value.w-.93)<1e-8);
 sofa.position.x+=.3;pilot.contacts();assert.equal(shader.uniforms.furnishSofaPose.value.x,2.3);
 sofa.visible=false;pilot.contacts();assert.equal(shader.uniforms.furnishSofaVisible.value,0);
 sofa.visible=true;sofa.position.y+=.1;pilot.contacts();assert.equal(shader.uniforms.furnishSofaVisible.value,0);
 pilot.setLight(0);assert.equal(sky.visible,false);
 assert.equal(shader.uniforms.furnishDaylightStrength.value,0);
 const dining='area_fmv3qajd93';
 const secondBedroom='area_fmv3oztg03';
 const nightPlan={...plan,
  ceilings:{items:[{kind:'flat',height:2480,polygon:[[8370,800],[10370,800],[10370,3000],[8370,3000]]}]},
  winRefs:[...plan.winRefs,'cad_window_10_4:front'],
  wins:[...plan.wins,{rect:[8700,5000,10100,5240],sill:.647,head:2.304}],
  rooms:[...plan.rooms.map(room=>[id,'area_fmv3qb1oi5'].includes(room.id)?{...room,parentRoom:'slab'}:room),{id:dining,poly:[[4600,0],[4900,0],[4900,5000],[4600,5000]]},
   {id:secondBedroom,poly:[[8500,3400],[10500,3400],[10500,5000],[8500,5000]]}]};
 const roof=new T.Mesh(new T.PlaneGeometry(3.8,5),paint);
 roof.rotation.x=Math.PI/2;roof.position.set(1.9,2.7,2.5);
 roof.userData={layerObject:'roomCeiling:'+id,structuralCeilingPaint:true};archUp.add(roof);
 const studyRoof=roof.clone(),secondRoof=roof.clone(),hallRoof=roof.clone();
 studyRoof.position.x=6.25;studyRoof.userData.layerObject='roomCeiling:'+mainBedroom;
 secondRoof.position.x=9.5;secondRoof.userData.layerObject='roomCeiling:'+secondBedroom;
 hallRoof.position.x=4.2;hallRoof.userData.layerObject='roomCeiling:area_fmv3qb1oi5';
 const bareCeiling=hallRoof.clone(),steppedCeiling=hallRoof.clone();
 bareCeiling.userData.structuralCeilingPaint=false;
 steppedCeiling.position.y=2.55;
 const secondGypsum=new T.Mesh(new T.BoxGeometry(1,.012,.4),paint);
 secondGypsum.position.set(9.5,2.51,4.8);secondGypsum.userData.ceilingPaint=true;
 const metalPanel=new T.Mesh(new T.BoxGeometry(.6,.012,.3),paint);
 metalPanel.position.copy(secondGypsum.position);
 const aluminum=new T.Mesh(new T.BoxGeometry(.6,.012,.3),new T.MeshStandardMaterial({color:'#bfc1bc',roughness:.48,metalness:.12}));
 const aluminumSource=aluminum.material;
 aluminum.position.set(9.5,2.48,2.5);aluminum.userData.ceiling={part:'panel',id:'kitchen-flat'};
 archUp.add(studyRoof,secondRoof,hallRoof,bareCeiling,steppedCeiling,secondGypsum,metalPanel,aluminum);
 const lamp=new T.Group(),emitter=new T.MeshStandardMaterial({color:'#fff5e0',emissive:'#fff5e0'});
 lamp.position.set(1.9,2.5,2.5);
 lamp.userData.lightingRects=[{position:[0,0,0],normal:[0,-1,0],radiance:4,width:.6,height:.6,color:'#fff0d0',material:emitter}];
 furnG.add(lamp);
 begin({...nightPlan,id:'other'});begin(nightPlan);
 pilot.setNight(true);pilot.contacts();
 const nightShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:
  '#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <aomap_fragment>'};
 roof.material.onBeforeCompile(nightShader);
 assert.match(nightShader.fragmentShader,/furnishNightMap/);
 assert.match(nightShader.fragmentShader,/paintGrain/,'The room ceiling uses the same paint grain as the wall');
 assert.equal(nightShader.uniforms.furnishFinishTexture.value,wallShader.uniforms.furnishFinishTexture.value);
 for(const surface of [studyRoof,secondRoof])assert.equal(surface.material,roof.material);
 assert.notEqual(secondGypsum.material,paint);
 assert.equal(hallRoof.material,roof.material,'paint continues across a same-height functional boundary');
 assert.notEqual(steppedCeiling.material,roof.material,'a different ceiling elevation does not inherit the adjacent profile');
 assert.notEqual(bareCeiling.material,roof.material,'unpainted substrate keeps its own finish');
 assert.equal(metalPanel.material,paint);
 const aluminumShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <roughnessmap_fragment>\n#include <aomap_fragment>'};
 aluminum.material.onBeforeCompile(aluminumShader);
 assert.match(aluminumShader.fragmentShader,/furnishUpperReturn/);
 assert.doesNotMatch(aluminumShader.fragmentShader,/paintGrain/);
 assert.doesNotMatch(aluminumShader.fragmentShader,/if\(furnishDaylightStrength>0\.0\)/,'The new aluminum receiver leaves its daytime shading alone');
 assert.equal(aluminum.material.metalness,aluminumSource.metalness,'Aluminum retains its production material properties');
 assert.match(nightShader.fragmentShader,/openings\.x\+openings\.y/,'The main bedroom ceiling receives both physical apertures');
 const paintAt=(x,z)=>{
  const {x:x0,y:z0,z:sx,w:sz}=nightShader.uniforms.furnishFinishBounds.value;
  const {width,height,data}=nightShader.uniforms.furnishFinishField.value.image;
  return data[4*(Math.floor((x-x0)*sx*width)+Math.floor((z-z0)*sz*height)*width)+1];
 };
 assert.equal(paintAt(6.25,4.8),255);
 assert.equal(paintAt(9.5,4.2),255);
 assert.equal(paintAt(6.25,-.3),255,'The painted window recess continues into the bay');
 assert.equal(paintAt(4.1,2.5),0,'Corridor faces do not inherit bedroom paint');
 assert.equal(paintAt(9.5,2.5),0,'Kitchen faces retain their finish');
 pilot.setNight(true,.015);
 assert.equal(nightShader.uniforms.furnishCeilingAmbient.value,.015*.44);
 const night=nightShader.uniforms;
 const sampleNight=(x,z)=>{
  const {x:x0,y:z0,z:sx,w:sz}=night.furnishNightBounds.value;
  const {width,height,data}=night.furnishNightMap.value.image;
  return data[4*(Math.floor((x-x0)*sx*width)+Math.floor((z-z0)*sz*height)*width)];
 };
 const sampleUpper=(x,z)=>{
  const {x:x0,y:z0,z:sx,w:sz}=night.furnishNightBounds.value;
  const {width,height,data}=night.furnishUpperReturn.value.image;
  const i=4*(Math.floor((x-x0)*sx*width)+Math.floor((z-z0)*sz*height)*width);
  return Array.from(data.slice(i,i+4));
 };
 assert.ok(sampleNight(1.9,2.5)>sampleNight(.15,4.8));
 assert.ok(sampleUpper(.07,2.5)[0]>sampleNight(.07,2.5),'Upper return reaches a lit room edge');
 assert.equal(sampleUpper(4.1,2.5)[0],0,'An unlit neighboring room receives no baked energy');
 assert.equal(sampleNight(4.1,2.5),0,'Return does not cross the corridor');
 assert.equal(sampleNight(4.7,2.5),0,'A darker adjacent zone has its own light budget');
 assert.equal(night.furnishNightActive.value,1);
 assert.ok(night.furnishFinishLights.value[0].w>0);
 const bedroomLights=[[6.25,1.4],[6.25,4.3],[9.5,4.2]].map(([x,z])=>{
  const light=lamp.clone(false);
  light.userData.lightingRects=[{...lamp.userData.lightingRects[0],material:emitter.clone()}];
  light.position.set(x,2.5,z);
  furnG.add(light);
  return light;
 });
 begin(nightPlan);pilot.contacts();
 assert.ok(sampleNight(6.25,1.4)>0&&sampleNight(6.25,4.3)>0);
 assert.ok(sampleNight(9.5,4.2)>0);
 assert.equal(sampleNight(4.1,2.5),0);
 assert.equal(sampleNight(9.5,2.5),0);
 assert.equal(night.furnishFinishLights.value[1].w,0,'Bedroom lamps do not become dining finish lights');
 bedroomLights[2].visible=false;pilot.contacts();
 assert.equal(sampleNight(9.5,4.2),0,'Hidden bedroom lamps no longer illuminate the paint');
 assert.equal(sampleUpper(9.5,4.2)[0],0,'The hidden lamp also stops the upper return');
 bedroomLights.forEach(light=>furnG.remove(light));
 const kitchenLamp=lamp.clone(false);
 kitchenLamp.userData.lightingRects=[{...lamp.userData.lightingRects[0],u:[1,0,0],material:emitter.clone()}];
 kitchenLamp.position.set(9.5,2.5,2.5);furnG.add(kitchenLamp);
 const kitchenId='area_fmv3qcck717';
 const backsplash=new T.Mesh(new T.BoxGeometry(.01,.8,1.2),paint);
 backsplash.position.set(8.37,1.3,2.5);
 backsplash.userData.wallTiling={roomId:kitchenId};
 archUp.add(backsplash);
 const upwardLamp=lamp.clone(false);
 upwardLamp.position.set(6.25,1.25,2);
 upwardLamp.userData.lightingRects=[{...lamp.userData.lightingRects[0],normal:[0,1,0],u:[1,0,0],width:1.997}];
 furnG.add(upwardLamp);begin(nightPlan);pilot.contacts();
 assert.equal(paneShader.uniforms.furnishWindowRaster.value,1);
 assert.deepEqual(paneShader.uniforms.furnishWindowPanel.value.toArray(),[.3,.3,1,0]);
 assert.equal(paneShader.uniforms.furnishWindowEmitter.value.w,.35);
 const currentSky=pilot.overlay.children[0];
 assert.ok(currentSky.visible,'The aperture keeps a backdrop at night');
 pilot.setNight(false,.015);pilot.contacts();
 assert.ok(currentSky.visible,'The backdrop is independent of indoor lamp switches');
 assert.equal(paneShader.uniforms.furnishWindowEmitter.value.w,0);
 pilot.setNight(true,.015);pilot.contacts();
 assert.ok(sampleUpper(9.5,2.5)[0]>0,'Kitchen surfaces can use their own fixture');
 assert.ok(sampleNight(8.40,2.5)>0,'Backsplash receives return near the room boundary');
 assert.equal(sampleNight(8.1,2.5),0,'Kitchen return is local');
 assert.equal(pilot.panelRoom({x:9.5,z:2.5}),kitchenId);
 assert.equal(pilot.panelRoom({x:4.1,z:2.5}),undefined);
 const backsplashShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <aomap_fragment>'};
 backsplash.material.onBeforeCompile(backsplashShader);
 assert.match(backsplashShader.fragmentShader,/returned\*gain/);
 assert.doesNotMatch(backsplashShader.fragmentShader,/float furnishApertureSun/,'The kitchen retains its own direct lighting');
 assert.equal(backsplash.material.color.getHex(),paint.color.getHex());
 const kitchenCabinet=new T.Group(),matteFace=new T.Mesh(new T.BoxGeometry(.5,.8,.02),paint);
 matteFace.userData.cabinetDoorSize={width:500,height:800};
 kitchenCabinet.userData={fid:'kitchen-test',floorBase:{roomId:kitchenId,known:true,z:60}};
 kitchenCabinet.position.set(9.5,1.1,2.5);kitchenCabinet.add(matteFace);furnG.add(kitchenCabinet);
 pilot.begin(nightPlan,archFloor,archUp,furnG,[{id:'kitchen-test',type:'kitchenwall'}]);
 const mirrorFace=new T.Mesh(matteFace.geometry,paint);
 mirrorFace.userData.vanityMirror=true;kitchenCabinet.add(mirrorFace);
 pilot.begin(nightPlan,archFloor,archUp,furnG,[{id:'kitchen-test',type:'kitchenwall'}]);
 const receiverShaderSource=mesh=>{
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <aomap_fragment>'};
  mesh.material.onBeforeCompile(shader);return shader.fragmentShader;
 };
 assert.match(receiverShaderSource(mirrorFace),/directSpecular=spec/);
 assert.doesNotMatch(receiverShaderSource(matteFace),/directSpecular=spec/);
 assert.match(receiverShaderSource(matteFace),/gain\+=low/);
 kitchenCabinet.remove(mirrorFace);
 const matteShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <roughnessmap_fragment>\n#include <normal_fragment_maps>'};
 matteFace.material.onBeforeCompile(matteShader);
 assert.match(matteShader.fragmentShader,/furnishFineEdges\*min/);
 assert.equal(matteShader.uniforms.furnishFineEdges.value,0);
 pilot.setFineEdges(true);assert.equal(matteShader.uniforms.furnishFineEdges.value,1);
 pilot.setFineEdges(false);assert.equal(matteShader.uniforms.furnishFineEdges.value,0);
 assert.equal(matteFace.geometry.parameters.width,.5);
 assert.match(matteShader.fragmentShader,/furnishFinishPosition.xy\/0.1150/);
 assert.match(matteShader.fragmentShader,/dFdx\(finishGrain.b\)/);
 assert.equal(matteFace.material.color.getHex(),paint.color.getHex());
 kitchenLamp.userData.lightingRects[0].material.emissiveIntensity=0;pilot.contacts();
 assert.equal(sampleNight(8.40,2.5),0,'A switched-off kitchen fixture has no return');
 assert.equal(paneShader.uniforms.furnishWindowEmitter.value.w,0,'The hidden source no longer reflects');
 kitchenLamp.userData.lightingRects[0].material.emissiveIntensity=1;pilot.contacts();
 assert.equal(sampleUpper(9.5,2.5)[3],Math.round(255*2.7/6),'A ceiling drop does not produce a step in the wall return');
 const floorReturn=sampleUpper(1.9,2.5)[0];
 floor.visible=false;pilot.contacts();
 assert.equal(sampleUpper(1.9,2.5)[0],0,'Hidden floor removes the floor-driven upper return');
 floor.visible=true;pilot.contacts();
 assert.equal(sampleUpper(1.9,2.5)[0],floorReturn);
 const previousTile=floor.material.userData.tileFinish;
 floor.material.userData.tileFinish={...previousTile,color:'#303030'};
 begin(nightPlan);pilot.contacts();
 assert.ok(sampleUpper(1.9,2.5)[0]<floorReturn/3,'Layout texture color controls the strength of the reflected light');
 floor.material.userData.tileFinish=previousTile;
 assert.ok(sampleUpper(6.9,2)[0]>sampleUpper(6.25,2.65)[0],'Upward return follows the actual strip axis');
 assert.equal(sampleNight(6.9,2),0,'Upward source stays out of the floor return');
 furnG.remove(kitchenLamp,upwardLamp);
 const clothSource=new T.MeshPhysicalMaterial({sheen:.52});
 const cloth=new T.Mesh(new T.BoxGeometry(.8,.4,.7),clothSource);
 sofa.position.y=.06;sofa.add(cloth);
 const table=new T.Group(),stoneSource=new T.MeshStandardMaterial({roughness:.28});
 const stone=new T.Mesh(new T.BoxGeometry(.9,.02,.5),stoneSource);
 stone.userData.cherryCoffeePart='white-stone';table.add(stone);
 table.position.set(2,.5,1);
 table.userData={fid:'table',floorBase:{roomId:id,known:true,z:60}};
 furnG.add(table);
 pilot.begin(nightPlan,archFloor,archUp,furnG,[{id:'sofa',type:'sofa_yeswood_cherry'},{id:'table',type:'coffeetable_yeswood_cherry'}]);
 const outputFor=mesh=>{
  const s={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <aomap_fragment>'};
  mesh.material.onBeforeCompile(s);
  return s.fragmentShader;
 };
 assert.match(outputFor(cloth),/grazing\*grazing/);
 assert.doesNotMatch(outputFor(cloth),/furnishSoftWindowReflection/);
 assert.match(outputFor(stone),/furnishSoftWindowReflection/,'The slab sees the production window without a baked environment map');
 const slabCode=outputFor(stone);
 const fallback=Array.from(slabCode.matchAll(/#ifndef USE_ROUGHNESSMAP([\s\S]*?)#endif/g),match=>match[1]);
 assert.equal(fallback.length,2,'the generic slab shader stays behind the missing-map guard');
 assert.match(fallback[0],/diffuseColor.rgb\*=0.91;\s+roughnessFactor=max\(roughnessFactor,0.31\);/);
 assert.match(fallback[0],/furnishFinishPosition.xz\/0.1750/);
 assert.match(fallback[0],/roughnessFactor=mix\(roughnessFactor,finishRoughness,0.78\);/);
 assert.match(fallback[1],/dFdx\(finishGrain.b\)/);
 assert.equal(stone.material.roughness,stoneSource.roughness);
 assert.equal(cloth.material.sheen,clothSource.sheen);
 pilot.contacts();
 const cachedNight=night.furnishNightMap.value;
 lamp.visible=false;pilot.contacts();
 assert.equal(night.furnishNightActive.value,0,'Hiding the emitter removes its return');
 lamp.visible=true;pilot.contacts();
 assert.equal(night.furnishNightMap.value,cachedNight,'Camera frames retain the baked field');
 emitter.emissiveIntensity=0;pilot.contacts();
 assert.equal(night.furnishNightActive.value,0);
 pilot.setNight(false);
 begin({...plan,id:'other'});
 assert.equal(pilot.overlay.children.length,0);
 assert.equal(paneShader.uniforms.furnishWindowRaster.value,0);
 assert.equal(night.furnishUpperReturn.value,null);
 assert.equal(foot.material,material);
 begin(plan);
 const previousMap=shader.uniforms.furnishDaylightMap.value;
 const [opening,...rest]=plan.wins;
 begin({...plan,wins:[{...opening,head:opening.head+.2},...rest]});
 assert.notEqual(shader.uniforms.furnishDaylightMap.value,previousMap);
 assert.ok(Math.abs(shapes[1].y-(opening.head+.2-opening.sill)/2)<1e-9,'An edited window updates the ray aperture');
 begin({...plan,winRefs:[]});
 assert.equal(pilot.overlay.children.length,1);
 assert.equal(foot.material,material);

 const entryId='area_fmv3qb1oi5';
 const entryFloor=new T.Mesh(new T.PlaneGeometry(1.5,5),floorMaterial);
 entryFloor.position.set(4.55,.06,2.5);
 entryFloor.rotation.x=-Math.PI/2;
 entryFloor.userData={floor:true,room:entryId};
 archFloor.add(entryFloor);
 const openEntry={id:entryId,parentRoom:'shared',poly:[[3800,0],[5300,0],[5300,5000],[3800,5000]]};
 const openPlan={...plan,rooms:[{id,poly,parentRoom:'shared'},plan.rooms[1],openEntry]};
 const entryShader=()=>{
  const output={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:
   '#include <roughnessmap_fragment>\n#include <lights_fragment_begin>\n#include <aomap_fragment>'};
  entryFloor.material.onBeforeCompile(output);
  return output;
 };
 begin(openPlan);
 const openShader=entryShader();
 assert.match(openShader.fragmentShader,/furnishRoomDaylight/);
 assert.doesNotMatch(openShader.fragmentShader,/furnishSunThroughWindow/,'Entry spill uses the existing physical direct shadows');
 const openTexture=openShader.uniforms.furnishDaylightMap.value;
 const lookup=openShader.uniforms.furnishDaylightBounds.value;
 const openingLight=(x,y,channel=0)=>{
  const {width,height,data}=openShader.uniforms.furnishDaylightMap.value.image;
  const col=Math.floor((x/1000-lookup.x)*lookup.z*width),row=Math.floor((y/1000-lookup.y)*lookup.w*height);
  return data[4*(col+row*width)+channel];
 };
 const livingEdge=openingLight(3770,2300),entryEdge=openingLight(3830,2300);
 assert.ok(entryEdge>0&&Math.abs(livingEdge-entryEdge)<=8,'Adjoining texels on either side of the open boundary have almost equal energy');
 assert.ok(entryEdge>openingLight(4310,2300)&&openingLight(4310,2300)>openingLight(4850,2300));
 assert.equal(openingLight(5200,2300),0,'Spill fades out inside the entry');
 const separated={...openEntry,poly:[[3930,0],[5300,0],[5300,5000],[3930,5000]]};
 begin({...openPlan,rooms:[...openPlan.rooms.slice(0,2),separated]});
 assert.notEqual(openShader.uniforms.furnishDaylightMap.value,openTexture,'Closing the open boundary invalidates the field');
 assert.equal(openingLight(4010,2300),0,'A gap between room footprints keeps the entry behind a wall unlit');
 begin({...openPlan,rooms:[...openPlan.rooms.slice(0,2),{...openEntry,parentRoom:'separate'}]});
 assert.equal(openingLight(4010,2300),0,'A different physical room does not receive spill');

 const diningZone={id:dining,parentRoom:'shared',poly:[[0,5000],[3800,5000],[3800,8000],[0,8000]]};
 const extendedEntry={...openEntry,poly:[[3800,0],[5300,0],[5300,8000],[3800,8000]]};
 const joinedPlan={...openPlan,rooms:[...openPlan.rooms.slice(0,2),extendedEntry,diningZone],
  winRefs:[...plan.winRefs,'cad_window_23_6'],wins:[...plan.wins,plan.wins[0]]};
 begin(joinedPlan);
 const diningEdge=openingLight(3770,6700),entryDiningEdge=openingLight(3830,6700);
 assert.ok(entryDiningEdge>0&&Math.abs(diningEdge-entryDiningEdge)<=8,'Window light also crosses the open dining–entry edge beyond the living-room falloff');
 assert.ok(entryDiningEdge>openingLight(4310,6700)&&openingLight(4310,6700)>openingLight(4850,6700));
 assert.equal(openingLight(5200,6700),0);
 assert.ok(openingLight(3830,2300,1)>0,'The second window still crosses the adjoining living edge');
 assert.equal(openingLight(3830,6700,1),0,'The second window has no light path via the dining zone');
 const blockedDining={...diningZone,poly:[[0,5000],[3680,5000],[3680,8000],[0,8000]]};
 begin({...joinedPlan,rooms:[...joinedPlan.rooms.slice(0,-1),blockedDining]});
 assert.equal(openingLight(3830,6700),0,'A wall gap blocks the dining path even with another open edge at the entry');
 begin({...joinedPlan,rooms:[...joinedPlan.rooms.slice(0,-1),{...diningZone,parentRoom:'separate'}]});
 assert.equal(openingLight(3830,6700),0,'A boundary between separate physical rooms never contributes daylight');
 // The open bay uses its boards and a nearby appliance, with no contact
 // left behind when the appliance is lifted, hidden or moved off the counter.
 const board=(section,size,y,z)=>{
  const mesh=new T.Mesh(new T.BoxGeometry(...size),material);
  mesh.position.set(0,y,z);mesh.userData.cabinetSection=section;cabinet.add(mesh);
  return mesh;
 };
 cabinet.position.set(2,.06,3);cabinet.userData.floorBase.roomId=id;
 const counter=board('counter',[.90,.02,.44],.78,0);
 board('operationBack',[.90,.42,.02],1,-.21);
 board('displayBottom',[.90,.02,.36],1.22,-.04);
 const oven=new T.Group(),ovenId='fmwvo7jc21';
 oven.userData={fid:ovenId,floorBase:{roomId:id,known:true,z:60}};
 const ovenBody=new T.Mesh(new T.BoxGeometry(.35,.22,.30),material);
 ovenBody.position.y=.11;oven.add(ovenBody);oven.position.set(2,.85,3);oven.rotation.y=cabinet.rotation.y;furnG.add(oven);
 pilot.begin(plan,archFloor,archUp,furnG,[{id:sideboardId,type:'cabinet',cabinet:{sideboard:{}}},{id:ovenId,type:'oven_toshiba_d232'}]);
 const counterShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <aomap_fragment>'};
 counter.material.onBeforeCompile(counterShader);pilot.contacts();
 assert.match(counterShader.fragmentShader,/depth=max\(0.0,furnishNicheBounds.w-nichePoint.z\)/);
 const gain=counterShader.uniforms.furnishCounterContactGain,footprint=counterShader.uniforms.furnishCounterContact.value;
 assert.ok(gain.value>.99);
 assert.ok(Math.abs(footprint.z-.175)<1e-6&&Math.abs(footprint.w-.15)<1e-6);
 oven.position.y+=.051;pilot.contacts();assert.equal(gain.value,0);
 oven.position.y-=.051;oven.visible=false;pilot.contacts();assert.equal(gain.value,0);
 oven.visible=true;oven.position.x+=.8;pilot.contacts();assert.equal(gain.value,0);
 oven.position.x-=.8;pilot.contacts();assert.ok(gain.value>.99);
 pilot.reset();assert.equal(gain.value,0);assert.equal(counter.material,material);

 const tray=new T.Group(),trayId='softdecor_80376725',tableId='fmvglvcws1';
 const trayMesh=new T.Mesh(new T.BoxGeometry(.30,.02,.21),material);
 trayMesh.position.y=.01;tray.add(trayMesh);
 table.userData.fid=tableId;
 tray.userData.fid=trayId;tray.position.set(2,.511,1);furnG.add(tray);
 pilot.begin(plan,archFloor,archUp,furnG,[{id:tableId,type:'coffeetable_yeswood_cherry'},{id:trayId,obj:{}}]);
 const slabShader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <aomap_fragment>'};
 stone.material.onBeforeCompile(slabShader);pilot.contacts();
 const shadow=slabShader.uniforms.furnishStoneContactGain;
 assert.ok(shadow.value>.9,'A nearby tray casts contact on its slab');
 tray.position.y+=.05;pilot.contacts();assert.equal(shadow.value,0);
 tray.position.y-=.05;tray.visible=false;pilot.contacts();assert.equal(shadow.value,0);
 tray.visible=true;tray.position.z+=.6;pilot.contacts();assert.equal(shadow.value,0);
 tray.position.z-=.6;pilot.contacts();assert.ok(shadow.value>.9);
 pilot.reset();assert.equal(shadow.value,0);assert.equal(stone.material,stoneSource);

 {
  const lighting=require('../src/core/lighting-core.js'),downlights=require('../src/render/downlight-model.js');
  const lightGroup=new T.Group(),panel=new T.Group(),nominal=7.5;
  const emitterMaterial=new T.MeshStandardMaterial({emissive:0xfff7ef,emissiveIntensity:nominal});
  Object.assign(emitterMaterial.userData,{ceilingPanelEmitter:true,emissionOn:nominal});
  const emitter=new T.Mesh(new T.BoxGeometry(.6,.03,.3),emitterMaterial);
  emitter.name='diffuser';
  panel.position.set(2,2.3,2);
  Object.assign(panel.userData,{fid:'lamp',floorBase:{roomId:id,known:true,z:60},lightingRects:[
   {position:[0,0,0],u:[1,0,0],v:[0,0,-1],normal:[0,-1,0],width:.6,height:.3,radiance:nominal,color:'#fff7ef',material:emitterMaterial,emitterName:emitter.name}
  ]});
  lightGroup.add(panel);panel.add(emitter);
  const switches={sourceMaterial:pilot.sourceMaterial};
  const decorateLamp=()=>pilot.begin(plan,archFloor,archUp,lightGroup,[{id:'lamp',type:'panel_light_300x600'}]);
  downlights.setLights(lightGroup,false,switches);
  decorateLamp();
  assert.notEqual(emitter.material,emitterMaterial);
  downlights.setLights(lightGroup,true,switches);
  assert.equal(emitter.material.emissiveIntensity,nominal);
  assert.equal(emitterMaterial.emissiveIntensity,nominal);
  pilot.reset();decorateLamp();
  assert.equal(emitter.material.emissiveIntensity,nominal,'ceiling wash can rebuild the lit material');
  assert.equal(lighting.collect(T,[lightGroup]).rects[0].radiance,nominal);
  downlights.withPreviewLights(lightGroup,new Map([['lamp',false]]),()=>{
   assert.equal(emitter.material.emissiveIntensity,0);
   assert.equal(emitterMaterial.emissiveIntensity,nominal,'temporary previews leave the source alone');
  });
  assert.equal(emitter.material.emissiveIntensity,nominal);
  downlights.setLights(lightGroup,false,switches);
  pilot.reset();decorateLamp();
  assert.equal(emitter.material.emissiveIntensity,0);
  assert.equal(lighting.collect(T,[lightGroup]).rects.length,0);
  pilot.reset();
 }
 console.log('PASS scoped windows, open-entry daylight falloff, night return, surface materials, contacts, visibility and cleanup');
})().catch(error=>{console.error(error);process.exitCode=1;});
