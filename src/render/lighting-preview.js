/* Separate r187 module graph: the r160 editor and its WebGL context stay intact. */
import * as T from '../../vendor/lighting-preview/three/build/three.webgpu.js';
import {GLTFLoader} from '../../vendor/lighting-preview/three/examples/jsm/loaders/GLTFLoader.js';
import {WebGPUPathTracer,OIDNDenoiser} from '../../vendor/lighting-preview/three-gpu-pathtracer/src/webgpu/index.js';
import {GenerateMeshBVHWorker} from '../../vendor/lighting-preview/three-mesh-bvh/src/workers/GenerateMeshBVHWorker.js';
import {initUNetFromURL} from '../../vendor/lighting-preview/oidn-webgpu/dist/oidn.js';
import {skyTexture,exteriorGround} from './progressive-daylight.js';
let token=null,renderer=null,tracer=null,scene=null,stopped=false;
let live=false,liveCamera=null,liveProjection=null,viewKey=null,aspect=1,edge=1200,liveVersion=0,paused=false,liveComplete=false;
function isolateBVHInputs(scene){
 const seen=new Set();scene.traverse(o=>{if(!o.isMesh||seen.has(o.geometry))return;const g=o.geometry;seen.add(g);if(g.attributes.position)g.setAttribute('position',g.attributes.position.clone({}));if(g.index)g.setIndex(g.index.clone());});
}
function previewCpuBuffers(scene,tracer){
 const buffers=new Set(),add=value=>{const a=value?.isInterleavedBufferAttribute?value.data.array:value?.array||value;if(ArrayBuffer.isView(a)&&a.buffer instanceof ArrayBuffer)buffers.add(a.buffer);else if(a instanceof ArrayBuffer)buffers.add(a);};
 scene?.traverse(o=>{const g=o.geometry;if(!g)return;for(const a of [g.index,...Object.values(g.attributes),...Object.values(g.morphAttributes).flat()])add(a);for(const root of g.boundsTree?._roots||[])add(root);add(g.boundsTree?._indirectBuffer);});
 for(const node of Object.values(tracer?._bvhData?.storage||{}))add(node.value);
 for(const root of tracer?._bvhData?.bvh?._roots||[])add(root);
 const paths=tracer?._pathTracer;for(const key of ['rayDataStorage','rayQueue','shadowRayQueue','queueCounters','rayIntersectionsStorage','shadowRayIntersectionsStorage','mediumQueue','sampleCountersStorage','pixelQueue'])add(paths?.[key]);
 return buffers;
}
function releaseCpuBuffers(buffers){let bytes=0;for(const buffer of buffers){if(!buffer.byteLength||typeof buffer.transfer!=='function')continue;const length=buffer.byteLength;try{buffer.transfer(0);bytes+=length;}catch{}}return bytes;}
function updateLiveProjection(){liveCamera.projectionMatrix.fromArray(globalThis.FurnishProgressivePolicy.projectionMatrix(liveProjection,liveCamera.coordinateSystem===T.WebGPUCoordinateSystem));liveCamera.projectionMatrixInverse.copy(liveCamera.projectionMatrix).invert();}
function renderLoop(){renderer?.setAnimationLoop(()=>{if(stopped||paused)return;try{tracer.renderSample();}catch(error){fail(error);}});}
function resizeLive(nextEdge){liveComplete=false;edge=nextEdge;const {width,height}=globalThis.FurnishProgressivePolicy.size(aspect,edge);renderer.setSize(width,height);tracer.reset();}
function updateLiveCamera(data){if(!live||!tracer||!liveCamera)return;
 const valid=a=>Array.isArray(a)&&a.length===16&&a.every(Number.isFinite),c0=data.camera;
 if(!c0||!valid(c0.matrixWorld)||!valid(c0.projectionMatrix)||!Number.isFinite(c0.aspect)||c0.aspect<.1||c0.aspect>10||!Number.isFinite(c0.near)||!Number.isFinite(c0.far))throw Error('相机数据无效');liveVersion++;viewKey=data.viewKey;const c=data.camera;aspect=c.aspect;liveCamera.aspect=c.aspect;liveCamera.matrixWorld.fromArray(c.matrixWorld);liveCamera.matrixWorld.decompose(liveCamera.position,liveCamera.quaternion,liveCamera.scale);liveCamera.updateMatrixWorld(true);liveProjection=c.projectionMatrix.slice();liveCamera.near=c.near;liveCamera.far=c.far;updateLiveProjection();resizeLive(edge);tracer.updateCamera();paused=false;tracer.pause=false;renderLoop();}
const send=(type,values={})=>parent.postMessage({channel:'furnish-lighting-preview',token,type,...values},location.origin);
const status=message=>send('status',{message});
async function sendLiveImage(version=liveVersion){
 const canvas=renderer?.domElement;if(!canvas)return;
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!stopped&&version===liveVersion&&liveComplete&&blob)send('live-image',{viewKey,blob,width:canvas.width,height:canvas.height});
}
function stop(){stopped=true;renderer?.setAnimationLoop(null);}
function fail(error){if(stopped)return;console.warn('Furnish HD preview:',error?.stack||error);stop();send('error',{message:String(error?.message||error).slice(0,350)});}
let disposal=null;
function dispose(releaseCpu=false){if(disposal)return disposal;stop();disposal=(async()=>{
 const buffers=releaseCpu&&liveComplete?previewCpuBuffers(scene,tracer):null;
 tracer?.dispose();tracer=null;
 if(scene){const resources=new Set();if(scene.environment?.isTexture)resources.add(scene.environment);scene.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of [o.material].flat().filter(Boolean)){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v);}});for(const r of resources)r.dispose();scene.clear();scene=null;}
 liveCamera=null;const ownedRenderer=renderer;renderer=null;await ownedRenderer?.dispose();
 // Only after a settled frame and GPU teardown: these buffers belong solely to
 // this immutable iframe. Detaching them releases backing stores even when the
 // retired realm awaits natural GC. Older engines keep the normal GC fallback.
 return buffers?releaseCpuBuffers(buffers):0;
})();return disposal;}
window.addEventListener('pagehide',()=>{dispose().catch(console.warn);});
async function run(data){
 token=data.token;live=data.mode==='live';viewKey=data.viewKey;aspect=data.aspect;edge=data.edge||1200;if(live)document.body.classList.add('live');const started=performance.now();
 try{
  if(!(data.buffer instanceof ArrayBuffer)||data.buffer.byteLength>512*1024*1024||!Number.isFinite(data.aspect)||data.aspect<.1||data.aspect>10)throw Error('场景数据无效');
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});if(!adapter||adapter.isFallbackAdapter)throw Error('当前设备未提供可用的 WebGPU，请检查图形驱动或使用 Blender 渲染');
  if(stopped)return;
  const requiredLimits={maxStorageBufferBindingSize:Math.min(adapter.limits.maxStorageBufferBindingSize,536870912),maxBufferSize:Math.min(adapter.limits.maxBufferSize,536870912)};
  renderer=new T.WebGPURenderer({antialias:false,trackTimestamp:true,powerPreference:'high-performance',requiredLimits});renderer.setPixelRatio(1);
  const targetEdge=live?edge:(data.quality==='fine'?1920:1200),{width,height}=globalThis.FurnishProgressivePolicy.size(data.aspect,targetEdge),samples=live?globalThis.FurnishProgressivePolicy.quality(data.quality).samples:(data.quality==='fine'?1024:128);
  renderer.setSize(width,height);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=data.environment.exposure;renderer.outputColorSpace=T.SRGBColorSpace;document.body.append(renderer.domElement);await renderer.init();
  renderer.backend.device.addEventListener('uncapturederror',e=>{e.preventDefault();fail(e.error);});renderer.backend.device.lost.then(info=>{if(!stopped)fail(Error('图形设备连接中断：'+info.message));});
  if(stopped)return;status('正在读取生产模型…');
  const gltf=await new GLTFLoader().parseAsync(data.buffer,'');if(stopped)return;
  scene=new T.Scene();scene.add(gltf.scene);scene.background=new T.Color(data.environment.background);scene.environment=new T.Color().fromArray(data.environment.world);scene.environmentIntensity=1;
  if(live&&data.daylight){
   const {sky,sunDirection}=data.daylight;
   scene.environment=skyTexture(T,data.environment.world,sky,new T.Vector3().fromArray(sunDirection).normalize());
   scene.add(exteriorGround(T,data.daylight));
  }
  if(data.solarEnvelope instanceof Float32Array&&data.solarEnvelope.length){
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.BufferAttribute(data.solarEnvelope,3));
   geometry.computeVertexNormals();
   const blocker=new T.Mesh(geometry,new T.MeshStandardMaterial());
   blocker.visibleToSurfaceRays=false;
   scene.add(blocker);
  }
  const camera=gltf.cameras[0];if(!camera)throw Error('场景缺少相机');camera.aspect=data.aspect;camera.updateProjectionMatrix();if(live){camera.removeFromParent();scene.add(camera);liveCamera=camera;liveProjection=globalThis.FurnishProgressivePolicy.projectionMatrix(data.camera?.projectionMatrix);camera.updateProjectionMatrix=updateLiveProjection;updateLiveProjection();}scene.updateMatrixWorld(true);
  // Workers transfer position/index buffers and reorder indices. Isolate only
  // those inputs per unique geometry; normals/UVs/colors remain read-only.
  isolateBVHInputs(scene);
  const remove=[];scene.traverse(o=>{
   if(o.isLight){if(!o.isDirectionalLight)remove.push(o);else o.intensity/=683;}
   if(o.isMesh&&o.userData.furnishAreaEmitter){o.material=(Array.isArray(o.material)?o.material:[o.material]).map(m=>{const c=m.clone();if(c.emissive){c.emissive.setRGB(0,0,0);c.emissiveIntensity=0;}return c;});if(o.material.length===1)o.material=o.material[0];}
  });for(const o of remove)o.removeFromParent();
  for(const r of data.lighting.rects){const light=new T.RectAreaLight(new T.Color().fromArray(r.color),r.radiance,r.width,r.height);light.position.fromArray(r.position);light.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().fromArray(r.u),new T.Vector3().fromArray(r.v),new T.Vector3().fromArray(r.normal).negate()));light.visibleToCameraRays=true;scene.add(light);}
  for(const r of data.lighting.spots){const light=new T.SpotLight(new T.Color().fromArray(r.color),r.intensity,r.distance,r.angle,r.penumbra,2);light.position.fromArray(r.position);light.target.position.fromArray(r.target);scene.add(light,light.target);}
  // This iframe owns one immutable scene. Recompute features for each new
  // snapshot; camera/size updates do not change its actual materials.
  globalThis.FurnishPathTracerFeatures={...globalThis.FurnishProgressivePolicy.materialFeatures(scene),inPlaceOutput:navigator.gpu.wgslLanguageFeatures?.has('readonly_and_readwrite_storage_textures')===true};
  tracer=new WebGPUPathTracer(renderer);tracer.maxBounces=8;tracer.maxTransparentBounces=16;tracer.maxSamples=samples;tracer.minSamples=1;tracer.renderDelay=0;tracer.fadeDuration=0;tracer.asyncCompile=true;
  // Spend more work per settled-view submission, keeping all sampling and optical settings intact.
  tracer.frameBudget=1000000;tracer.targetFrameTime=32;
  const denoiser=new OIDNDenoiser({initUNetFromURL,auxWeightsUrl:new URL('../../vendor/lighting-preview/rt_hdr_alb_nrm_small.tza',import.meta.url).href,maxTileSize:512});denoiser.addEventListener('error',e=>fail(e.error));denoiser.addEventListener('progress',e=>status('正在降噪 · '+Math.round(e.progress*100)+'%'));tracer.setDenoiser(denoiser);
  tracer.setBVHWorker(GenerateMeshBVHWorker);tracer.addEventListener('progress',e=>{if(!stopped&&e.stage==='building')status('正在准备场景 · '+Math.round(e.progress*100)+'%');});
  status('正在准备场景…');await tracer.setSceneAsync(scene,camera);if(stopped)return;if(live){updateLiveCamera({camera:data.camera,viewKey:data.viewKey});send('live-ready',{viewKey});}
  tracer.addEventListener('complete',async()=>{
   if(stopped)return;if(live){const version=liveVersion;await renderer.backend.device.queue.onSubmittedWorkDone();if(stopped||version!==liveVersion)return;liveComplete=true;renderer.setAnimationLoop(null);send('live-complete',{viewKey,samples,frameTime:tracer.frameTime});
    // Capture the already tone-mapped canvas losslessly. The editor can keep this
    // exact settled image while releasing this iframe's CPU/GPU working set.
    await sendLiveImage(version);return;}
   try{await renderer.backend.device.queue.onSubmittedWorkDone();
    const blob=await new Promise(resolve=>renderer.domElement.toBlob(resolve,'image/png'));if(stopped)return;if(!blob)throw Error('无法生成预览图片');
    stop();send('complete',{blob,width,height,samples,seconds:(performance.now()-started)/1000});
   }catch(error){fail(error);}
  });
  // The tracer already measures counts to detect completion. Reuse that result instead of
  // submitting another reduction and GPU readback from a separate polling timer.
  let lastReport=-Infinity;
  tracer.addEventListener('progress',e=>{if(stopped||paused||liveComplete||e.stage!=='rendering'||!e.samples)return;const now=performance.now();if(now-lastReport<1300)return;lastReport=now;const count=e.samples;if(live)send('live-progress',{viewKey,samples:count.avg,frameTime:tracer.frameTime});else status('正在预览 · '+Math.floor(count.avg)+' / '+samples+' 采样');});
  status('正在编译并开始预览…');renderLoop();
 }catch(error){fail(error);}
}
window.addEventListener('message',e=>{if(e.source!==parent||e.origin!==location.origin||e.data?.channel!=='furnish-lighting-preview'||e.data.type!=='scene'||token!==null)return;run(e.data);});
window.addEventListener('message',e=>{if(e.source!==parent||e.origin!==location.origin||e.data?.channel!=='furnish-lighting-preview'||e.data.token!==token||!live||stopped)return;const d=e.data;if(d.type==='dispose'){dispose(true).then(releasedCpuBytes=>send('released',{releasedCpuBytes})).catch(error=>{console.warn(error);send('released');});return;}try{if(d.type==='pause'){paused=true;if(tracer)tracer.pause=true;renderer?.setAnimationLoop(null);}else if(d.type==='resume'){paused=false;if(tracer)tracer.pause=false;if(liveComplete){send('live-complete',{viewKey,samples:tracer.maxSamples,frameTime:tracer.frameTime});sendLiveImage().catch(error=>console.warn(error));}else renderLoop();}else if(d.type==='camera')updateLiveCamera(d);else if(d.type==='resize'&&tracer&&[640,800,1200].includes(d.edge)){liveVersion++;resizeLive(d.edge);paused=false;tracer.pause=false;renderLoop();}}catch(error){fail(error);}});
send('ready');
