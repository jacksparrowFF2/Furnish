'use strict';
const {input:verificationInput}=require('../scripts/lib/verification-inputs.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const three=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three;
const Bath=require('../src/render/bath-heater-model.js');
const Cove=require('../src/render/cove-light-model.js');
const Shadows=require('../src/render/raster-shadows.js');

async function checkComposition(){
 const {ShaderChunk:original}=await import(three);
 const T={ShaderChunk:{...original}};
 assert(Bath.installRaster(T)&&Cove.installRaster(T)&&Shadows.install(T));
 const {lights_fragment_begin:lights,shadowmap_pars_fragment:source}=T.ShaderChunk;
 assert.equal((source.match(/furnishPlaneCompare\( shadowMap/g)||[]).length,16);
 assert.match(lights,/vDirectionalShadowCoord\[ i \], furnishReceiverSlope/);
 assert.match(lights,/furnishShadowSlope\(vSpotLightCoord\[ i \]\)/);
 assert.match(lights,/furnishShadowAt, furnishReceiverSlope/);
 assert.match(lights,/getPointShadow\(/);
 assert.match(lights,/furnishCeilingArea\(/);
 assert.match(lights,/furnishCoveLight\(/);
 assert.match(lights,/for \(int i=0;i<NUM_SPOT_LIGHTS;i\+\+\)/,'WebGL 2 shares the BRDF across untextured spots');
 assert.match(source,/return furnishWideShadow\(shadowMap,shadowMapSize,shadowCoord.xyz,receiverSlope,-shadowRadius\)/);
 assert.match(source,/if\(shadowRadius < -16.0\)/,'solar PCSS uses a separate range from fixture filters');
 const camera={near:1,far:60,left:-11,right:11};
 const scale=-Shadows.solarRadius(camera)-16;
 assert(Math.abs(scale*22/59-Math.tan(.27*Math.PI/180))<1e-10,'solar softness represents the solar disc in shadow-camera units');
 assert.match(source,/float dx = texelSize.x;/,'Standard soft shadows retain the original taps');
 assert.equal(Shadows.install(T),true);
 assert.equal(T.ShaderChunk.shadowmap_pars_fragment,source);
 assert.equal(T.ShaderChunk.lights_fragment_begin,lights);
 assert.match(html,/FurnishCoveLightModel.installRaster\(THREE\);\s*FurnishRasterShadows.install\(THREE\);/);
}

function checkSolarPass(){
 const sun={},spot={},envelope={visible:false},passes=[];
 const detail={visible:true},completed=[];
 const shadows={needsUpdate:true,render(lights){
  passes.push({lights,envelope:envelope.visible,dirty:this.needsUpdate});
  this.needsUpdate=false;
 }};
 const move=Shadows.solarPass(shadows,sun,envelope,{
  preview:()=>true,detail,afterSun:()=>completed.push(detail.visible)
 });
 const draw=(lights=[spot,sun])=>{passes.length=0;shadows.render(lights);assert.equal(envelope.visible,false);return [...passes];};
 assert.deepEqual(draw(),[
  {lights:[sun],envelope:true,dirty:true},{lights:[spot],envelope:false,dirty:true}
 ]);
 assert.deepEqual(draw(),[]);
 move();
 assert.deepEqual(draw([spot]),[],'A hidden sun keeps its pending refresh');
 assert.deepEqual(draw(),[{lights:[sun],envelope:true,dirty:true}]);
 shadows.needsUpdate=true;
 assert.deepEqual(draw([sun]),[{lights:[sun],envelope:true,dirty:true}]);
 assert.equal(shadows.needsUpdate,false,'A sun-only scene returns to idle');
 assert.deepEqual(completed,[true,true,true],'transmission reads the actual curtain after preview visibility is restored');
}

async function checkWebGL(){
 const V=require('../scripts/lib/browser-verification.cjs');
 const launch=V.configuration().launchOptions;
 const browser=await V.loadPlaywright().chromium.launch({...launch,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage();
  const errors=[];
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  const files=['src/core/product-rules.js','projects/1601/assets/runtime/panel-bull-g12-blender-asset.js',
   'projects/1601/assets/runtime/panel-xiaomi-switch2-blender-asset.js','src/render/static-asset-model.js','src/render/panel-bull-g12-model.js',
   'src/render/bath-heater-model.js','src/render/cove-light-model.js','src/render/raster-shadows.js'];
  await page.route('http://localhost/**',route=>{
   const name=new URL(route.request().url()).pathname.slice(1);
   if(files.includes(name))return route.fulfill({path:verificationInput(name,root),contentType:'text/javascript'});
   if(name==='three.js')return route.fulfill({body:Buffer.from(three.split(',')[1],'base64'),contentType:'text/javascript'});
   const scripts=files.map(file=>'<script src="/'+file+'"></script>').join('');
   return route.fulfill({contentType:'text/html',body:scripts+'<script type="module">import * as T from "/three.js"; window.T=T;</script>'});
  });
  await page.goto('http://localhost/');
  await page.waitForFunction(()=>window.T);
  const results=await page.evaluate(()=>{
   const T=window.T,size=256;
   FurnishBathHeaterModel.installRaster(T);
   FurnishCoveLightModel.installRaster(T);
   const old={...T.ShaderChunk};
   FurnishRasterShadows.install(T);
   const fixed={...T.ShaderChunk};
   const scene=new T.Scene();
   const panel=FurnishPanelBullG12Model.build(T,{type:'panel_bull_g12',panelVariant:'xiaomi-2pro-2-white',w:86,h:86,d:5,mountHeight:0});
   scene.add(panel,new T.HemisphereLight(0xffffff,0xffffff,1));
   const blocker=new T.Mesh(new T.BoxGeometry(.011,.11,.01),new T.MeshStandardMaterial({colorWrite:false,depthWrite:false}));
   blocker.position.set(-.016,.059,.017);
   blocker.castShadow=true;
   scene.add(blocker);
   const camera=new T.OrthographicCamera(-.055,.055,.055,-.055,.01,10);
   camera.position.set(0,.043,.3);
   camera.lookAt(0,.043,0);
   const target=new T.WebGLRenderTarget(size,size);
   const renderer=new T.WebGLRenderer();
   renderer.shadowMap.enabled=true;
   renderer.shadowMap.type=T.PCFSoftShadowMap;
   const pixels=new Uint8Array(size*size*4);
   const sun=new T.DirectionalLight(0xffffff,2.6);
   sun.position.set(6,18,14);
   Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:1,far:60});
   sun.shadow.camera.updateProjectionMatrix();
   sun.shadow.bias=-.00001;sun.shadow.normalBias=.001;
   sun.castShadow=true;
   const spot=new T.SpotLight(0xffffff,2.6,4,Math.PI/3,0,0);
   spot.position.copy(sun.position).multiplyScalar(.1);
   spot.target.position.y=.04;
   spot.castShadow=true;
   spot.shadow.bias=-.0001;
   const render=(chunks,blocked,cast=true,key=chunks===old?'before':'after')=>{
    Object.assign(T.ShaderChunk,chunks);
    panel.traverse(part=>{
     if(!part.isMesh)return;
     part.castShadow=cast;
     part.material.customProgramCacheKey=()=>key;
     part.material.needsUpdate=true;
    });
    blocker.visible=blocked;
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
    const sampled=[];
    for(let y=80;y<180;y++)for(let x=46;x<112;x++)sampled.push(pixels[(y*size+x)*4]);
    return sampled;
   };
   const changed=(a,b,threshold)=>a.filter((value,i)=>value-b[i]>=threshold).length;
   const results=[];
   for(const [name,light,size] of [['sun-2048',sun,2048],['sun-4096',sun,4096],['spot',spot,512]]){
    light.shadow.map?.dispose();
    light.shadow.map=null;
    light.shadow.mapSize.setScalar(size);
    scene.add(light,light.target);
    const reference=render(fixed,false,false),before=render(old,false),after=render(fixed,false);
    const shadow=render(fixed,true);
    results.push({name,before:changed(reference,before,4),after:changed(reference,after,4),
     projectedShadow:changed(after,shadow,8)});
    scene.remove(light,light.target);
   }
   const unrolled={...fixed,lights_fragment_begin:fixed.lights_fragment_begin.replace('NUM_SPOT_LIGHTS >= 8','NUM_SPOT_LIGHTS >= 100')};
   const spots=[spot,...Array.from({length:7},(_,i)=>{
    const light=spot.clone();
    light.intensity=.12;
    light.position.x+=.07*(i-3);
    light.castShadow=i===1;
    return light;
   })];
   for(const light of spots)scene.add(light,light.target);
   const texture=new T.DataTexture(Uint8Array.of(70,125,185,255),1,1);
   texture.needsUpdate=true;
   const manySpots=[];
   for(const mode of ['shadows','projected map','without shadows']){
    spot.map=mode==='projected map'?texture:null;
    renderer.shadowMap.enabled=mode!=='without shadows';
    const usual=render(unrolled,true,true,'unrolled spots '+mode);
    const compact=render(fixed,true,true,'compact spots '+mode);
    manySpots.push({mode,difference:Math.max(...usual.map((value,i)=>Math.abs(value-compact[i])))});
   }
   for(const light of spots){scene.remove(light,light.target);light.shadow.map?.dispose();}
   texture.dispose();renderer.shadowMap.enabled=true;
   // A single straight, oblique caster edge should darken monotonically
   // along each column. The old sparse taps jump at individual texel boundaries.
   const edgeScene=new T.Scene(),edgeCamera=new T.OrthographicCamera(-.5,.5,.5,-.5,.01,10);
   edgeCamera.position.z=2;
   const receiver=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshStandardMaterial({color:0xaaaaaa,roughness:1}));
   receiver.receiveShadow=true;
   const edge=new T.Mesh(new T.PlaneGeometry(2,1.5),new T.MeshStandardMaterial({side:T.DoubleSide,colorWrite:false,depthWrite:false}));
   edge.position.set(0,.72,.1);
   edge.rotation.z=.37;
   edge.castShadow=true;
   const key=new T.DirectionalLight(0xffffff,2.6);
   key.position.z=4;key.castShadow=true;key.shadow.mapSize.setScalar(32);
   Object.assign(key.shadow.camera,{left:-.5,right:.5,bottom:-.5,top:.5,near:.01,far:8});
   key.shadow.camera.updateProjectionMatrix();
   edgeScene.add(receiver,edge,key,new T.AmbientLight(0xffffff,.4));
   const sparse={...old,shadowmap_pars_fragment:old.shadowmap_pars_fragment
    .replace('float dx = texelSize.x;','vec2 filterStep = texelSize * max(1.0,-shadowRadius);\nfloat dx = filterStep.x;')
    .replace('float dy = texelSize.y;','float dy = filterStep.y;').replace('uv + texelSize,','uv + filterStep,')};
   const sampleEdge=(chunks,radius,program)=>{
    Object.assign(T.ShaderChunk,chunks);
    receiver.material.customProgramCacheKey=()=>program;
    receiver.material.needsUpdate=true;
    key.shadow.radius=radius;
    renderer.setRenderTarget(target);
    renderer.render(edgeScene,edgeCamera);
    renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
    let reverse=0,transition=0;
    for(let x=48;x<208;x++){
     const value=y=>pixels[(y*size+x)*4],bright=value(35),dark=value(220);
     if(bright-dark<20)throw Error(`Independent caster shadow missing at ${program}, caster ${edge.position.z}, column ${x}, ${bright}/${dark}`);
     for(let y=36;y<=220;y++){
      if(value(y)>value(y-1)+2)reverse++;
      if(value(y)<bright-3&&value(y)>dark+3)transition++;
     }
    }
    return {reverse,transition};
   };
   const edges={sparse:sampleEdge(sparse,-2.9,'sparse'),standard:sampleEdge(fixed,1,'standard'),
    wide:sampleEdge(fixed,-2.9,'wide')};
   if(!renderer.capabilities.isWebGL2)throw Error('The sunlight penumbra fixture requires WebGL 2');
   edgeCamera.position.z=7;
   key.position.set(0,0,8);
   key.shadow.map.dispose();key.shadow.map=null;key.shadow.mapSize.setScalar(1024);
   key.shadow.camera.far=16;key.shadow.camera.updateProjectionMatrix();
   const radius=FurnishRasterShadows.solarRadius(key.shadow.camera);
   edge.position.z=.06;
   const solarNear=sampleEdge(fixed,radius,'solar');
   edge.position.z=3;
   const solarFar=sampleEdge(fixed,radius,'solar');
   // Thin vertical receiver just below a roof. Its extrapolated plane can
   // pass above the roof within one shadow sample, despite the real surface
   // and the complete filter footprint being occluded.
   const seamScene=new T.Scene(),seamCamera=new T.OrthographicCamera(-.36,.36,.06,-.06,.01,10);
   seamCamera.position.set(0,.90,1.4);seamCamera.lookAt(0,.976,0);
   const fascia=new T.Mesh(new T.PlaneGeometry(.6,.012),new T.MeshStandardMaterial({color:0xaaaaaa,roughness:1}));
   fascia.position.y=.976;fascia.receiveShadow=true;
   const covering=new T.Mesh(new T.PlaneGeometry(3,3),new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false,depthWrite:false}));
   covering.position.y=1;covering.rotation.x=-Math.PI/2;covering.castShadow=true;
   const seamSun=new T.DirectionalLight(0xffffff,3);
   seamSun.position.set(0,20,6);seamSun.castShadow=true;seamSun.shadow.mapSize.setScalar(4096);
   Object.assign(seamSun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:1,far:60});
   seamSun.shadow.camera.updateProjectionMatrix();
   seamSun.shadow.bias=-.00001;seamSun.shadow.normalBias=.001;
   seamSun.shadow.radius=FurnishRasterShadows.solarRadius(seamSun.shadow.camera);
   seamScene.add(fascia,covering,seamSun,seamSun.target,new T.AmbientLight(0xffffff,.25));
   const beforeJunction={...fixed,shadowmap_pars_fragment:fixed.shadowmap_pars_fragment.replace(
    /   \/\/ At a junction[^]*?(?=   return min\(search)/,'')};
   const extrapolated={...beforeJunction,shadowmap_pars_fragment:beforeJunction.shadowmap_pars_fragment.replace(
    /if\(rawRange\.x>0\.5\*texelDepth[^\n]+return -2\.0;/,'')};
   const nearOnly={...beforeJunction,shadowmap_pars_fragment:beforeJunction.shadowmap_pars_fragment.replace(
    '(scale*rawRange.y<0.5||rawRange.x>2.0*depthVariation)','scale*rawRange.y<0.5')};
   if(extrapolated.shadowmap_pars_fragment===fixed.shadowmap_pars_fragment||nearOnly.shadowmap_pars_fragment===fixed.shadowmap_pars_fragment)throw Error('Missing solar guard in regression shader');
   const fasciaLight=(chunks,program,covered,intensity=3)=>{
    Object.assign(T.ShaderChunk,chunks);
    fascia.material.customProgramCacheKey=()=>program;fascia.material.needsUpdate=true;
    covering.visible=covered;seamSun.intensity=intensity;
    renderer.setRenderTarget(target);renderer.render(seamScene,seamCamera);
    renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
    return pixels[(128*size+128)*4];
   };
   const ambient=fasciaLight(fixed,'fascia ambient',true,0);
   const fasciaSamples={ambient,old:fasciaLight(extrapolated,'fascia old',true),fixed:fasciaLight(fixed,'fascia fixed',true),
    open:fasciaLight(fixed,'fascia fixed',false)};
   seamSun.position.set(3,20,18);
   const junctionSamples=[.984,.988,.991,.994,.997].map(y=>{
    fascia.position.y=y;seamCamera.lookAt(0,y,0);
    return {y,ambient:fasciaLight(fixed,'fascia fixed',true,0),
     old:fasciaLight(beforeJunction,'fascia before junction',true),
     fixed:fasciaLight(fixed,'fascia fixed',true),open:fasciaLight(fixed,'fascia fixed',false)};
   });
   fascia.position.y=.976;seamCamera.lookAt(0,.976,0);
   // A grazing smooth receiver under a distant, continuous roof. The
   // contact-only guard leaves the broad blocker in the extrapolation path.
   covering.position.y=2.8;
   seamSun.position.set(0,20,.06);
   const normals=fascia.geometry.attributes.normal;
   for(let i=0;i<normals.count;i++)normals.setXYZ(i,0,.24,Math.sqrt(1-.24**2));
   normals.needsUpdate=true;
   const distantFascia={ambient:fasciaLight(fixed,'fascia fixed',true,0),
    old:fasciaLight(nearOnly,'fascia near only',true),
    fixed:fasciaLight(fixed,'fascia fixed',true),
    open:fasciaLight(fixed,'fascia fixed',false)};
   seamSun.shadow.map?.dispose();
   const room=new T.Scene(),overhead=new T.OrthographicCamera(-2,2,2,-2,.01,10);
   overhead.position.set(0,5,0);overhead.up.set(0,0,-1);overhead.lookAt(0,0,0);
   const floor=new T.Mesh(new T.PlaneGeometry(4,4),new T.MeshStandardMaterial({color:0xaaaaaa}));
   floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;
   const roof=new T.Mesh(new T.BoxGeometry(4,.04,4),new T.MeshBasicMaterial());
   roof.position.y=2;roof.castShadow=true;
   const jambs=new T.Group();
   for(const [width,height,x,y] of [[1.5,2,-1.25,1],[1.5,2,1.25,1],[1,.6,0,.3],[1,.4,0,1.8]]){
    const wall=new T.Mesh(new T.BoxGeometry(width,height,.08),roof.material);
    wall.position.set(x,y,-2);wall.castShadow=true;jambs.add(wall);
   }
   const glass=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshPhysicalMaterial({transparent:true,opacity:.18,depthWrite:false,side:T.DoubleSide}));
   glass.position.set(0,1.1,-2);
   const envelope=new T.Group();envelope.add(roof,jambs);envelope.visible=false;
   const daylight=new T.DirectionalLight(0xffffff,3);daylight.castShadow=true;
   daylight.shadow.mapSize.setScalar(1024);
   Object.assign(daylight.shadow.camera,{left:-4,right:4,bottom:-4,top:4,near:.1,far:25});
   daylight.shadow.radius=FurnishRasterShadows.solarRadius(daylight.shadow.camera);
   daylight.position.set(0,5,-10);
   room.add(floor,glass,envelope,daylight,daylight.target,new T.AmbientLight(0xffffff,.25));
   renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
   const renderShadows=renderer.shadowMap.render;
   const updateSun=FurnishRasterShadows.solarPass(renderer.shadowMap,daylight,envelope);
   function sampleFloor(){
    renderer.setRenderTarget(target);renderer.render(room,overhead);
    renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
    return [[128,128],[64,128],[128,35]].map(([x,y])=>pixels[(y*size+x)*4]);
   }
   const low=sampleFloor();
   daylight.position.set(0,10,0);updateSun();
   const overheadOnly=sampleFloor();
   const daylightSamples={low,overheadOnly};
   const optics=new T.Scene(),opticsCamera=new T.OrthographicCamera(-1,1,1,-1,.1,10);
   opticsCamera.position.z=3;
   const solar=new T.DirectionalLight(0xffffff,1);
   solar.position.set(0,0,4);solar.castShadow=true;solar.shadow.mapSize.setScalar(256);
   Object.assign(solar.shadow.camera,{left:-1,right:1,bottom:-1,top:1,near:.1,far:8});
   solar.shadow.camera.updateProjectionMatrix();
   solar.shadow.radius=FurnishRasterShadows.solarRadius(solar.shadow.camera);
   const transmission=FurnishRasterShadows.solarTransmission(T,renderer.capabilities);
   const receiverMaterial=new T.MeshStandardMaterial({color:0xffffff,roughness:1});
   receiverMaterial.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,transmission.uniforms);
    shader.fragmentShader='#define FURNISH_SOLAR_TRANSMISSION\n'+shader.fragmentShader;
   };
   const back=new T.Mesh(new T.PlaneGeometry(2,2),receiverMaterial);back.receiveShadow=true;
   const glazing=new T.Group(),voile=new T.Group();
   function layer(group,width,center,depth,opacity,tag){
    const mesh=new T.Mesh(new T.BoxGeometry(width,1.7,.01),new T.MeshBasicMaterial({transparent:true,opacity,colorWrite:false,depthWrite:false}));
    mesh.position.set(center,0,depth);Object.assign(mesh.userData,tag);group.add(mesh);
    return mesh;
   }
   layer(glazing,1.6,0,.6,.28,{bayWindowIndex:0});
   const fabric=layer(voile,.7,.4,.4,.84,{coveringPart:'sheer-panel'});
   const solid=new T.Mesh(new T.BoxGeometry(.14,.9,.03),new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}));
   solid.position.set(-.5,0,.3);solid.castShadow=true;
   optics.add(back,glazing,voile,solid,solar,solar.target);
   renderer.shadowMap.render=renderShadows;
   renderer.shadowMap.autoUpdate=true;
   function sampleTransmissions(revision=1){
    optics.updateMatrixWorld(true);solar.shadow.updateMatrices(solar);
    transmission.update(solar,glazing,voile,revision);
    renderer.setRenderTarget(target);renderer.render(optics,opticsCamera);
    renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
    return [8,62,105,172,226].map(x=>pixels[(128*size+x)*4]);
   }
   const covered=sampleTransmissions();
   // Zoom in on the sheer edge, where the source disc is only millimetres
   // across. A planar edge cuts a circular segment out of that source.
   const halfWidth=.012;
   Object.assign(opticsCamera,{left:-halfWidth,right:halfWidth,bottom:-halfWidth,top:halfWidth});
   opticsCamera.updateProjectionMatrix();
   const sheerEdges=[0,Math.PI/4].map(angle=>{
    const cos=Math.cos(angle),sin=Math.sin(angle);
    fabric.rotation.z=angle;fabric.position.set(.4*cos,.4*sin,.4);
    opticsCamera.position.set(.05*cos,.05*sin,3);
    sampleTransmissions();
    const strip=Array.from({length:size},(_,i)=>pixels[(128*size+i)*4]);
    const shade=strip[0]-strip.at(-1),errorsAtEdge=[];
    for(let i=0;i<size;i++){
     const x=halfWidth*((2*(i+.5)/size-1)*cos+sin/size),radius=Math.tan(.27*Math.PI/180)*(x<0?.405:.395);
     if(Math.abs(x)>radius)continue;
     const d=x/radius;
     const expected=.5+(Math.asin(d)+d*Math.sqrt(1-d*d))/Math.PI;
     errorsAtEdge.push(Math.abs((strip[0]-strip[i])/shade-expected));
    }
    return {angle,shade,samples:errorsAtEdge.length,mae:errorsAtEdge.reduce((sum,value)=>sum+value,0)/errorsAtEdge.length};
   });
   opticsCamera.position.set(0,0,3);
   Object.assign(opticsCamera,{left:-1,right:1,bottom:-1,top:1});opticsCamera.updateProjectionMatrix();
   fabric.rotation.z=0;fabric.position.set(-.4,0,.4);
   const moved=sampleTransmissions();
   const solarTransmission={covered,moved,...transmission.status()};
   // Face the same receiving side while moving the sun through the sheet.
   // Keep the color-pass receiver separate from its optical blockers.
   const scattering=receiverMaterial.clone();
   scattering.onBeforeCompile=shader=>{
    receiverMaterial.onBeforeCompile(shader);
    shader.uniforms.furnishSolarReceiverPane=transmission.receiverPane(scattering);
    shader.fragmentShader='#define FURNISH_VOILE_SCATTER 0.32\n'+shader.fragmentShader;
   };
   voile.visible=false;
   const direct=sampleTransmissions()[0];
   back.material=scattering;
   const front=sampleTransmissions()[0];
   solar.position.z=-4;
   glazing.children[0].position.z=-.6;
   solid.position.z=-.3;
   const rear=sampleTransmissions();
   back.material=receiverMaterial;
   const rearWithout=sampleTransmissions();
   back.material=scattering;
   solar.shadow.radius=1;
   const regularShadow=sampleTransmissions();
   const twoSidedVoile={direct,front,rear,rearWithout,regularShadow};
   // The received point is on the real plane inside a folded sheet's much
   // thicker bounding volume. Only this receiver's own proxy can be skipped.
   back.geometry.computeBoundingBox();
   back.geometry.boundingBox.min.z=-.08;back.geometry.boundingBox.max.z=.08;
   back.userData.coveringPart='sheer-panel';back.userData.voileSlope=[.8,.02];
   scattering.transparent=true;scattering.opacity=.84;scattering.needsUpdate=true;
   voile.visible=true;voile.add(back);
   fabric.position.set(.4,0,-.4);
   solar.shadow.radius=FurnishRasterShadows.solarRadius(solar.shadow.camera);
   const withoutSelf=sampleTransmissions(2),assigned=transmission.receiverPane(scattering).value;
   delete back.userData.voileSlope;
   const withSelf=sampleTransmissions(3);
   back.userData.voileSlope=[.8,.02];
   solar.position.set(4,0,-.4);
   sampleTransmissions(4);
   const grazing=transmission.receiverPane(scattering).value;
   const ownPane={withoutSelf,withSelf,assigned,grazing};
   renderer.dispose();
   target.dispose();
   return {results,manySpots,edges,daylightSamples,solarNear,solarFar,fasciaSamples,junctionSamples,distantFascia,solarTransmission,sheerEdges,twoSidedVoile,ownPane};
  });
  assert.deepEqual(errors,[]);
  for(const sample of results.results){
   assert(sample.before>=100,'The old shader must reproduce the bands: '+JSON.stringify(sample));
   assert(sample.after<=2,'The corrected receiver remains smooth: '+JSON.stringify(sample));
   assert(sample.projectedShadow>=100,'A nearby independent caster still darkens the panel: '+JSON.stringify(sample));
  }
  for(const sample of results.manySpots)assert(sample.difference<=1,'Many-spot shading matches the expanded shader: '+JSON.stringify(sample));
  const {sparse,wide,standard}=results.edges;
  assert(sparse.reverse>100,'The stretched taps must reproduce edge shimmer: '+JSON.stringify(results.edges));
  assert.equal(wide.reverse,0,'The wide penumbra darkens smoothly across texel boundaries');
  assert(wide.transition>standard.transition*1.2,'The corrected wide filter still softens the edge');
  assert(results.solarFar.transition>results.solarNear.transition*1.2,
   'A farther solar blocker makes a wider penumbra while preserving lit and shaded cores: '+JSON.stringify(results));
  const fascia=results.fasciaSamples;
  assert(fascia.old>fascia.ambient+5,'The old projected plane admits false sunlight: '+JSON.stringify(fascia));
  assert(Math.abs(fascia.fixed-fascia.ambient)<=1,'The complete roof shadow matches ambient fill: '+JSON.stringify(fascia));
  assert(fascia.open>fascia.fixed+10,'The same receiver still lights up without a roof: '+JSON.stringify(fascia));
  assert(results.junctionSamples.slice(1).every(row=>row.old>row.ambient+5),
   'The previous filter leaks at several roof contact distances');
  assert(results.junctionSamples.every(row=>Math.abs(row.fixed-row.ambient)<=1&&row.open>row.fixed+10),
   'A continuous nearby roof blocks direct sun while an open ray still reaches the receiver');
  const distant=results.distantFascia;
  assert(distant.old>distant.ambient+5,'The original contact-only guard leaks beneath a distant roof: '+JSON.stringify(distant));
  assert(Math.abs(distant.fixed-distant.ambient)<=1,'The separate blocker fully shades the grazing receiver: '+JSON.stringify(distant));
  assert(distant.open>distant.fixed+10,'Removing the distant blocker restores the sun: '+JSON.stringify(distant));
  const {low,overheadOnly}=results.daylightSamples;
  assert(low[0]>low[1]+25&&low[0]>low[2]+25,'A low sun lights the floor through the glazing only');
  assert(overheadOnly.every(value=>Math.abs(value-low[1])<=2),'Overhead sun is blocked while the roof stays out of the color pass');
  const {covered,moved,panes,omitted}=results.solarTransmission;
  const quantizedNear=(value,expected)=>Math.abs(value-expected)<=2;
  assert.equal(panes,2);
  assert.equal(omitted,0);
  assert(covered[0]>15&&covered[1]<=1,'full sun and opaque shadow retain independent visibility: '+JSON.stringify(results.solarTransmission));
  assert(quantizedNear(covered[2],covered[0]*.72),'glazing transmits 72% of the direct beam');
  assert(quantizedNear(covered[3],covered[0]*.72*.16),'voile and glazing multiply along the same solar path');
  assert(covered[4]>covered[3]&&quantizedNear(moved[3],covered[2]),'moving the real voile transform reveals the glazed opening');
  assert(results.sheerEdges.every(row=>row.shade>20&&row.samples>=36&&row.mae<.06),
   'the solar transition across a straight or diagonal sheer edge follows the disc area: '+JSON.stringify(results.sheerEdges));
  const {direct,front,rear,rearWithout,regularShadow}=results.twoSidedVoile;
  assert(direct>50&&quantizedNear(front,direct*.68)&&quantizedNear(rear[0],direct*.32),JSON.stringify(results.twoSidedVoile));
  assert(rear[1]<=1&&quantizedNear(rear[2],rear[0]*.72),'backlit fabric retains the opaque shadow and glass transmission');
  assert(rearWithout.every(v=>v<=1)&&regularShadow.every(v=>v<=1),'the backside term is restricted to tagged solar shadows');
  const {withoutSelf,withSelf,assigned,grazing}=results.ownPane;
  assert(assigned>=0&&grazing===-1,'own pane is omitted only when rays clear its folds');
  assert(withoutSelf[0]>15&&quantizedNear(withSelf[0],withoutSelf[0]*.4),JSON.stringify(results.ownPane));
  assert(quantizedNear(withoutSelf[2],withoutSelf[0]*.72),'glazing remains on the light path');
  assert(withoutSelf[1]<=1&&quantizedNear(withoutSelf[3],withoutSelf[2]*.16),'an opaque caster and a separate sheer still attenuate the light');
  console.log('PASS WebGL shadow bands, independent occluder, wide penumbra and window daylight',results);
 }finally{await browser.close();}
}

(async()=>{
 await checkComposition();
 checkSolarPass();
 console.log('PASS raster shadow shader composition, idempotence and independent solar cache');
 if(process.argv.includes('--webgl'))await checkWebGL();
})().catch(error=>{console.error(error);process.exitCode=1;});
