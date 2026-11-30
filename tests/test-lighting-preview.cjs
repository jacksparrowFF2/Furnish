'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),L=require('../src/core/lighting-core.js'),D=require('../src/render/downlight-model.js'),H=require('../src/render/bath-heater-model.js'),E=require('../src/io/blender-export.js');
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
(async()=>{
 const T=await import(JSON.parse(fs.readFileSync(require.resolve('../index.html'),'utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three);
 near(L.photometric(L.radiometric(100)),100);near(L.panel(100,.59,.39)*.59*.39,100/683);assert.throws(()=>L.panel(10,0,1));assert.equal(L.environment(true).exposure,10);
 const {solarEnvironment}=L;
 assert.deepEqual(solarEnvironment(-6),solarEnvironment(30,true));
 assert.deepEqual(solarEnvironment(30),{sky:1,environment:L.environment(false,12,Math.sin(Math.PI/6))});
 for(const direction of [[0,1,0],[6,8,0],[12,16,0]]){
  const softened=L.softDaylight(3,direction,1),up=direction[1]/Math.hypot(...direction);
  assert(softened.sun>0&&softened.sun<3&&softened.diffuseSky>0);
  near(softened.sun*up+softened.diffuseSky*Math.PI,3*up);
 }
 assert.deepEqual(L.softDaylight(3,[1,0,0],1),{sun:3,diffuseSky:0});
 assert.deepEqual(L.softDaylight(3,[1,1,0],0),{sun:3,diffuseSky:0});
 const solarTint=[.96,.92,.88],midday=L.environment(false);
 const weights=[.2126,.7152,.0722],lux=rgb=>L.photometric(rgb.reduce((sum,value,i)=>sum+weights[i]*value,0));
 for(const direction of [[0,1,0],[6,8,0],[0,16,12]]){
  const field=L.calibratedDaylight(midday,direction,1,solarTint),up=direction[1]/Math.hypot(...direction);
  const irradiance=L.horizontalSkyIrradiance(field);
  irradiance.forEach((value,i)=>near(value,field.skyIrradiance[i]));
  const ground=L.groundRadiance(irradiance,solarTint.map(value=>value*field.sun*up));
  ground.forEach((value,i)=>near(value*Math.PI/L.exteriorGroundColor[i],irradiance[i]+field.sun*up*solarTint[i]));
  const toward=L.skyRadiance(field,.35,.8),away=L.skyRadiance(field,.35,-.8);
  assert(lux(toward)>lux(away),'the cloudy sky retains a broad sunward distribution');
  assert(lux(L.skyRadiance(field,.12,.3))>2*lux(L.skyRadiance(field,.95,.3)),'low sky contributes more to windows per unit solid angle');
  const integrated=[0,0,0];
  for(let row=0;row<48;row++)for(let col=0;col<96;col++){
   const y=(row+.5)/48,angle=2*Math.PI*col/96,r=Math.sqrt(1-y*y);
   const alignment=(r*(Math.cos(angle)*direction[0]+Math.sin(angle)*direction[2])+y*direction[1])/Math.hypot(...direction);
   L.skyRadiance(field,y,alignment).forEach((value,j)=>integrated[j]+=value*y*2*Math.PI/(48*96));
  }
  assert(Math.abs(lux(integrated)-16000)<40,'independent angular integration verifies the diffuse calibration');
  near(lux(irradiance),16000);
  const former={direction,world:midday.world,sky:1,sunColor:solarTint,...L.softDaylight(midday.sun,direction,1)};
  const formerSky=L.horizontalSkyIrradiance(former);
  near(field.sun,former.sun*10000/(lux(formerSky)+former.sun*up*lux(solarTint)));
 }
 const horizon=L.calibratedDaylight(midday,[1,0,0],.5,solarTint);
 assert.deepEqual(horizon.world,midday.world);
 assert.equal(horizon.cloudWorld,undefined);
 near(horizon.sun,midday.sun);
 const overhead=[0,1,0],analytic=L.calibratedDaylight(midday,overhead,1,solarTint);
 require('../src/data/daylight-window-landscape.js');
 const measured=L.calibratedDaylight(midday,overhead,1,solarTint);
 assert(measured.skyAzimuth,'loading the HDR asset supplies the measured profile');
 near(lux(measured.skyIrradiance),lux(analytic.skyIrradiance));
 const skyColor=globalThis.FurnishWindowLandscape.skyColor;
 const diffuse=analytic.skyIrradiance.map(value=>value/16000);
 const soft=L.softDaylight(midday.sun,overhead,1).diffuseSky*Math.PI;
 const incident=L.horizontalSkyIrradiance({direction:overhead,world:midday.world,sky:1,sunColor:solarTint,diffuseSky:soft/Math.PI});
 const ambient=(lux(incident)-lux(solarTint)*soft)/lux(skyColor);
 for(let i=0;i<3;i++){
  near(measured.skyIrradiance[i]/16000,(skyColor[i]*ambient+solarTint[i]*soft)/lux(incident));
  assert.notEqual(measured.skyIrradiance[i]/16000,diffuse[i]);
 }
 near(measured.sun*lux(solarTint)/lux(measured.skyIrradiance),globalThis.FurnishWindowLandscape.sunNormalToDiffuseHorizontal);
 assert(measured.sun>analytic.sun,'the HDR solar disk supplies the daytime beam');
 const measuredHorizon=L.calibratedDaylight(midday,[1,0,0],.5,solarTint);
 assert.equal(measuredHorizon.skyAzimuth,undefined,'the measured profile fades out into dusk');
 assert.deepEqual(measuredHorizon.skyIrradiance,horizon.skyIrradiance);
 near(measuredHorizon.sun,horizon.sun);
 const tintShift=field=>[1,-1].map(sign=>lux(L.directionalSkyRadiance(field,0,.3,sign*Math.sqrt(.91),.3)));
 const [far,nearWindow]=tintShift(measured),[former]=tintShift(analytic);
 assert(nearWindow>former*1.04&&far<former,'the measured sky redistributes light between opposing apertures');
 const integrated=field=>{
  const sum=[0,0,0],rows=96,columns=192;
  for(let r=0;r<rows;r++)for(let c=0;c<columns;c++){
   const y=(r+.5)/rows,radius=Math.sqrt(1-y*y),angle=(c+.5)*2*Math.PI/columns;
   L.directionalSkyRadiance(field,radius*Math.cos(angle),y,radius*Math.sin(angle),y)
    .forEach((v,i)=>sum[i]+=v*y*2*Math.PI/(rows*columns));
  }
  return sum;
 };
 const calibrated=integrated(measured),unprofiled=integrated({...measured,skyAzimuth:undefined});
 calibrated.forEach((value,i)=>{
  assert(Math.abs(value-measured.skyIrradiance[i])/measured.skyIrradiance[i]<.002,'the angular field integrates to the measured irradiance');
  assert(Math.abs(value-unprofiled[i])/unprofiled[i]<.00025,'the azimuth profile preserves the irradiance of each channel');
 });
 const profile=measured.skyAzimuth;
 near(L.skyReflectionFactor(profile,0,-.3,Math.sqrt(.91))*profile.glossyScale,1);
 for(let step=0;step<32;step++){
  const phi=step*Math.PI/16,factor=L.skyReflectionFactor(profile,Math.cos(phi),0,Math.sin(phi));
  assert(factor>0&&factor<=1,'encoded window throughput fits in the existing texture range');
 }
 assert(L.skyReflectionFactor(profile,0,0,-1)>L.skyReflectionFactor(profile,0,0,1));
 let lastAmbient=solarEnvironment(-6).environment.ambient*10,lastSun=0;
 for(let altitude=-6;altitude<=6;altitude+=.25){
  const {environment:e}=solarEnvironment(altitude),ambient=e.ambient*e.exposure,sun=e.sun*e.exposure;
  assert(ambient>=lastAmbient&&ambient-lastAmbient<.04);
  assert(sun>=lastSun&&sun-lastSun<.13);
  if(altitude<=0)assert.equal(sun,0);
  lastAmbient=ambient;lastSun=sun;
 }
 for(const spec of Object.values(require('../scripts/lib/mijia-ceiling-light-specs.json'))){
  const [w,h,d]=spec.size,f={type:spec.type,w,h,d,mountHeight:2450,color:'#fff'},lamp=H.build(T,f);
  assert.deepEqual(lamp.children.filter(o=>o.isMesh).map(o=>o.name).sort(),[...spec.parts].sort());
  const box=new T.Box3().setFromObject(lamp),size=box.getSize(new T.Vector3());for(const [actual,mm] of [[size.x,w],[size.y,h],[size.z,d]])assert(Math.abs(actual*1000-mm)<.1);
  D.setLights(lamp,true);const [face]=L.collect(T,[lamp]).rects;assert(face?.radiance>0&&face.position[1]<2.45&&face.normal[1]<-.999);
  const diffuser=lamp.getObjectByName('diffuser'),original=diffuser.material;
  diffuser.material=original.clone();
  D.setLights(lamp,false);assert(original.emissiveIntensity>0);assert.equal(L.collect(T,[lamp]).rects.length,0);
  D.setLights(lamp,true);assert.equal(L.collect(T,[lamp]).rects.length,1);
  diffuser.visible=false;assert.equal(L.collect(T,[lamp]).rects.length,0);
  lamp.remove(diffuser);assert.equal(L.collect(T,[lamp]).rects.length,0);
 }
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),items=[];
 for(let i=0;i<28;i++){
  const f={id:'f'+i,type:'surface_light',w:600,d:400,h:50,mountHeight:2590,color:'#fff'},g=H.build(T,f);g.userData.fid=f.id;g.position.set(i, .06,0);g.rotation.y=i*Math.PI/11;g.scale.x=i%2?-1:1;D.setLights(g,true);scene.add(g);items.push(g);
 }
 const budget=D.limitLights(scene,camera);assert.equal(budget.lights,24);assert.equal(budget.shadows,6);
 const enabled=[];scene.traverse(o=>{if(o.isLight&&o.visible)enabled.push(o);});assert(enabled.every(o=>!L.isFill(o)),'virtual fill never takes the last slot from a direct light');assert(enabled.slice(0,6).every(o=>o.castShadow));
 const canonical=L.collect(T,[scene]);assert.equal(canonical.rects.length,28,'HD sources ignore the raster budget');assert.equal(canonical.spots.length,0,'no punctual area surrogates or virtual bounces');
 for(const r of canonical.rects){near(r.position[1],2.649);near(r.width,.59);near(r.height,.39);near(new T.Vector3().fromArray(r.u).dot(new T.Vector3().fromArray(r.normal)),0);const normal=new T.Vector3().crossVectors(new T.Vector3().fromArray(r.u),new T.Vector3().fromArray(r.v));near(normal.dot(new T.Vector3().fromArray(r.normal)),-1);}
 D.setLights(items[0],false);items[1].visible=false;assert.equal(L.collect(T,[scene]).rects.length,26,'off and hidden fixture negatives');
 const bath=D.build(T,{type:'downlight_labot_ip65_7w',w:85,d:85,h:45,mountHeight:2450});D.setLights(bath,true);
 const bathSources=L.collect(T,[bath]);assert.equal(bathSources.rects.length,1);assert.equal(bathSources.spots.length,0,'the same light is not injected as both a face and a cone');
 const C=require('../src/core/ceiling-core.js'),M=require('../src/render/ceiling-model.js'),c={id:'arc',kind:'profile',name:'Arc emitter',roomId:'r',height:2700,path:C.joinedPath({a:[0,0],b:[4800,0],normal:[0,1]},{a:[4800,0],b:[4800,4800],normal:[-1,0]}),section:C.lowCove()};c.section.light.corner={mode:'arc',radius:200};c.section.light.angle=0;
 const strip=M.build(T,{items:[c]},{wash:false}),rectangles=L.collect(T,[strip]).rects;assert(rectangles.length>2,'curved emitting faces are sampled');for(const r of rectangles){near(new T.Vector3().fromArray(r.u).dot(new T.Vector3().fromArray(r.normal)),0);assert(r.width>0&&r.height>0);}
 assert.equal(L.collect(T,[M.build(T,{items:[c]},{wash:false,lamps:false})]).rects.length,0);
 const lamp=new T.SpotLight('#fff',L.radiometric(169)),target=new T.Object3D();lamp.target=target;lamp.userData.downlightLight=true;lamp.userData.radiometricLight=true;scene.add(lamp,target);D.setLights(lamp,true);D.limitLights(scene,camera,{lights:1});
 const viewportSun=new T.DirectionalLight('#fff',.9);
 viewportSun.userData.radiometricLight=true;
 const exported=E.snapshot(T,{groups:[scene],camera,sun:viewportSun,sunIntensity:3});
 const spots=exported.scene.children.filter(o=>o.isSpotLight);assert.equal(spots.length,1,'export ignores raster culling and drops area surrogates');near(spots[0].intensity,169);
 near(exported.scene.getObjectByName('FurnishSun').intensity,L.photometric(3));
 near(viewportSun.intensity,.9);
 exported.dispose();D.setLights(lamp,false);assert.equal(L.collect(T,[scene]).spots.length,0);
 const manifest=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../vendor/lighting-preview/manifest.json')));
 for(const f of manifest.files){assert(!/(^|\/)(aux|con|prn|nul|com[1-9]|lpt[1-9])(?=\.|\/|$)/i.test(f.path),'portable Windows filename: '+f.path);const buffer=fs.readFileSync(path.resolve(__dirname,'../vendor/lighting-preview',f.path));assert.equal(crypto.createHash('sha256').update(buffer).digest('hex'),f.sha256,f.path);}
 assert(manifest.files.some(f=>f.path.endsWith('generateMeshBVH.worker.js')));assert(manifest.files.some(f=>f.path.endsWith('.tza')));
 const indoor=require('../src/core/indoor-daylight-core.js');globalThis.FurnishIndoorDaylightCore=indoor;
 require('../src/render/indoor-daylight.js');
 const walls=new T.Group(),ring=new T.Mesh(new T.RingGeometry(.43,1.15,128,3),new T.MeshStandardMaterial());
 ring.rotation.x=-Math.PI/2;ring.position.y=2.5;ring.castShadow=true;ring.userData.ceiling={part:'section'};walls.add(ring);
 assert(ring.geometry.attributes.position.count>320);
 const plan={rooms:[{poly:[[-1050,-1050],[1050,-1050],[1050,1050],[-1050,1050]],ceilingHeight:2700}],walls:[],wins:[],doors:[],slides:[]};
 const snapshot=globalThis.FurnishIndoorDaylight.snapshot(T,{plan,floor:new T.Group(),walls,furniture:new T.Group(),wx:mm=>mm/1000,wz:mm=>mm/1000,ground:0,maxTextureSize:256});
 const points=indoor.prepare(snapshot).grids[0].points;
 assert(points.some(p=>Math.hypot(p.px,p.pz)<.4&&p.ceiling===undefined),'a ring ceiling keeps the open center');
 assert(points.some(p=>Math.hypot(p.px,p.pz)>.5&&Math.abs(p.ceiling-2.5)<1e-5),'the physical cove still occludes light and relocates probes along its edges');
 console.log('PASS light units, emitter visibility and material replacement, light budgets, photometric export, exact cove openings and offline dependency hashes');
})().catch(e=>{console.error(e);process.exitCode=1;});
