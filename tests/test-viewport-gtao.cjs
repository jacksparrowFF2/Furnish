'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
require('../src/render/viewport-gtao.js');
require('../src/render/viewport-bloom.js');
require('../vendor/three-r160/smaa.offline.js');
require('../src/render/viewport-smaa.js');

(async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
 const T=await import(imports.three);
 let target=null,width=2841,height=1555,status=1,failSmaa=false,allowHDR=true,failHDR=false;
 const recorded=[];
 const gl={SAMPLES:1,FRAMEBUFFER:2,FRAMEBUFFER_COMPLETE:1,
  getParameter:()=>4,getExtension:()=>allowHDR?{}:null,getInternalformatParameter:()=>[8,4,2],
  checkFramebufferStatus:()=>target?.width===200||(failSmaa&&target?.texture.format===T.RGFormat)||
   (failHDR&&target?.texture.type===T.HalfFloatType)?0:status,
  isContextLost:()=>false};
 const renderer={
  capabilities:{isWebGL2:true,maxSamples:4},
  info:{autoReset:true,reset(){}},
  outputColorSpace:T.SRGBColorSpace,
  getContext:()=>gl,getRenderTarget:()=>target,
  setRenderTarget(value){target=value;},
  getDrawingBufferSize(out){return out.set(width,height);},
  render(scene){const material=scene.children[0]?.material,uniforms=material?.uniforms;recorded.push({scene,target,background:scene.background?.clone(),toneMapped:material?.toneMapped,linear:material?.defines?.FURNISH_LINEAR_VIEWPORT,reach:uniforms?.reach?.value,strength:uniforms?.strength?.value,aoLimit:uniforms?.aoLimit?.value});}
 };
 let lookupsLoaded=0;
 global.Image=class {set src(value){assert.match(value,/^data:image\/png;base64,/);this.onload();}};
 const effect=FurnishViewportGTAO.create(T,renderer,{onSmaaChange:()=>lookupsLoaded++});
 const model=new T.Scene(),camera=new T.PerspectiveCamera();
 const background=new T.Color(0x1c2130);
 model.background=background;
 assert.equal(effect.draw(model,camera),true);
 assert.equal(recorded.length,4);
 assert.equal(recorded[0].scene,model);
 assert.equal(model.background,background);
 assert.deepEqual(recorded[0].background.toArray().map(value=>Math.round(value*255)),[28,33,48]);
 const [first,half,filtered]=recorded.map(x=>x.target);
 assert.deepEqual([first.width,first.height],[2841,1555]);
 assert.deepEqual([half.width,half.height],[1421,778]);
 assert.equal(first.samples,4);
 assert.ok(first.depthTexture.isDepthTexture);
 assert.deepEqual([filtered.width,filtered.height],[1421,778]);
 assert.equal(recorded[3].target,null);
 assert.equal(renderer.info.autoReset,true);
 assert.equal(recorded[1].reach,.34);assert.equal(recorded[3].aoLimit,.145);
 recorded.length=0;
 assert.equal(effect.draw(model,camera,{contactOnly:true}),true);
 assert.equal(recorded[1].reach,.18);assert.equal(recorded[3].strength,.38);assert.equal(recorded[3].aoLimit,.105);
 recorded.length=0;
 assert.equal(effect.draw(model,camera),true);
 assert.equal(recorded[1].reach,.34);assert.equal(recorded[3].strength,.43);assert.equal(recorded[3].aoLimit,.145);
 recorded.length=0;
 assert.equal(effect.draw(model,camera,{aoEnabled:false}),true);
 assert.equal(recorded.length,2);
 assert.equal(recorded[0].target,first);
 recorded.length=0;
 assert.equal(effect.draw(model,camera,{aoEnabled:false,smaaEnabled:true}),true);
 assert.equal(lookupsLoaded,2);
 assert.equal(recorded.length,4);
 assert.equal(recorded[0].target,first);
 assert.equal(recorded[1].target.texture.format,T.RGFormat);
 assert.deepEqual([recorded[1].target.width,recorded[1].target.height],[2841,1555]);
 assert.equal(recorded[3].target,null);
 let smaaBuffersReleased=0;
 for(const {target} of recorded.slice(1,3))target.addEventListener('dispose',()=>smaaBuffersReleased++);
 recorded.length=0;
 assert.equal(effect.draw(model,camera,{aoEnabled:true,smaaEnabled:true}),true);
 assert.equal(recorded.length,7);
 assert.equal(recorded[1].target,half);
 assert.equal(lookupsLoaded,2);
 effect.releaseSMAA();
 assert.equal(smaaBuffersReleased,2);
 const lamp=new T.Group();
 lamp.userData.fid='fmwf2mkf12';
 const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({emissive:0xffde9e}));
 mesh.material.userData.ceilingPanelEmitter=true;
 const brightWall=new T.Mesh(mesh.geometry,mesh.material.clone());
 lamp.add(mesh);model.add(lamp,brightWall);
 recorded.length=0;
 assert.equal(effect.draw(model,camera,{aoEnabled:false,bloomRevision:1}),true);
 assert.equal(recorded.length,5);
 assert.equal(recorded[0].target,first);
 const seed=recorded[1];
 assert.equal(seed.scene.children.length,1,'Bright unrelated surfaces cannot seed Bloom');
 const proxy=seed.scene.children[0];
 assert.equal(proxy.geometry,mesh.geometry);
 assert.deepEqual([seed.target.width,seed.target.height],[1421,778]);
 assert.deepEqual([recorded[2].target.width,recorded[2].target.height],[711,389]);
 assert.equal(recorded[4].target,null);
 recorded.length=0;
 assert.equal(effect.draw(model,camera,{aoEnabled:true,bloomRevision:1}),true);
 assert.equal(recorded.length,7);
 assert.equal(recorded[0].target,first);
 assert.equal(recorded[1].target,half);
 assert.equal(recorded[3].target,seed.target);
 lamp.visible=false;
 recorded.length=0;
 assert.equal(effect.draw(model,camera,{aoEnabled:false,bloomRevision:1}),true);
 assert.equal(recorded.length,2);
 lamp.visible=true;
 mesh.material.emissiveIntensity=0;
 recorded.length=0;
 assert.equal(effect.draw(model,camera,{aoEnabled:false,bloomRevision:1}),true);
 assert.equal(recorded.length,2);
 mesh.material.emissiveIntensity=1;
 let geometryDisposed=false;
 mesh.geometry.addEventListener('dispose',()=>{geometryDisposed=true;});
 effect.releaseBloom();
 assert.equal(geometryDisposed,false);
 let released=0;
 first.addEventListener('dispose',()=>released++);
 half.addEventListener('dispose',()=>released++);
 filtered.addEventListener('dispose',()=>released++);
 width=800;height=600;recorded.length=0;
 assert.equal(effect.draw(model,camera),true);
 assert.equal(released,3);
 assert.deepEqual([recorded[1].target.width,recorded[1].target.height],[400,300]);
 const warn=console.warn;console.warn=()=>{};
 try{assert.equal(effect.draw(model,camera,{aoEnabled:true,bloomRevision:1}),true);}finally{console.warn=warn;}
 assert.equal(effect.available(),true,'Bloom framebuffer failure must keep GTAO available');
 assert.equal(effect.bloomAvailable(),false);
 failSmaa=true;console.warn=()=>{};
 try{assert.equal(effect.draw(model,camera,{aoEnabled:true,smaaEnabled:true}),true);}finally{console.warn=warn;}
 assert.equal(effect.smaaAvailable(),false);
 assert.equal(effect.available(),true,'SMAA framebuffer failure must keep GTAO available');
 target=first;assert.equal(effect.draw(model,camera),false);
 assert.equal(target,first);
 target=null;status=0;width=700;
 console.warn=()=>{};
 try{assert.equal(effect.draw(model,camera),false);}finally{console.warn=warn;}
 assert.equal(target,null);
 assert.equal(effect.available(),false);
 assert.equal(renderer.info.autoReset,true);
 effect.dispose();
 status=1;failSmaa=false;width=1176;height=949;recorded.length=0;
 const hdr=FurnishViewportGTAO.create(T,renderer);
 let scoped=0;
 const hdrOptions={aoEnabled:false,linearHDR:true,withLinearColor:render=>{assert.equal(target.texture.type,T.HalfFloatType);render();scoped++;}};
 assert.equal(hdr.draw(model,camera,hdrOptions),true);
 assert.equal(scoped,1);
 const [linearTarget,resolved]=recorded;
 assert.equal(linearTarget.target.samples,4);
 assert.equal(linearTarget.target.texture.type,T.HalfFloatType);
 assert.equal(linearTarget.target.isXRRenderTarget,undefined);
 assert.deepEqual(linearTarget.background.toArray(),background.toArray());
 assert.equal(resolved.target,null);
 assert.equal(resolved.linear,1);
 assert.equal(resolved.toneMapped,true);
 recorded.length=0;
 assert.equal(hdr.draw(model,camera,{...hdrOptions,aoEnabled:true,smaaEnabled:true}),true);
 assert.equal(recorded.length,7);
 assert.equal(recorded[0].target,linearTarget.target);
 assert.equal(recorded[3].linear,1);
 assert.equal(recorded[3].target.texture.internalFormat,'RGBA8');
 assert.equal(recorded[3].target.isXRRenderTarget,true);
 width=1500;height=1200;recorded.length=0;
 assert.equal(hdr.draw(model,camera,hdrOptions),true);
 assert.equal(recorded[0].target.samples,2);
 let hdrReleased=false;
 recorded[0].target.addEventListener('dispose',()=>{hdrReleased=true;});
 width=1920;height=1080;recorded.length=0;
 assert.equal(hdr.draw(model,camera,hdrOptions),false);
 assert(hdrReleased);
 assert.equal(recorded.length,0);
 width=1176;height=949;failHDR=true;
 console.warn=()=>{};
 try{assert.equal(hdr.draw(model,camera,{...hdrOptions,aoEnabled:true}),true);}finally{console.warn=warn;}
 assert.equal(recorded[0].target.texture.type,T.UnsignedByteType);
 assert.equal(hdr.linearSamples(),0);
 assert.equal(hdr.available(),true);
 assert.equal(target,null);
 hdr.dispose();
 allowHDR=false;recorded.length=0;
 const fallback=FurnishViewportGTAO.create(T,renderer);
 assert.equal(fallback.draw(model,camera,hdrOptions),false);
 assert.equal(recorded.length,0);
 fallback.dispose();
 delete global.Image;
 console.log('PASS viewport color and HDR, GTAO, selective Bloom and SMAA, independent fallback and resource lifecycle');
})().catch(error=>{console.error(error);process.exitCode=1;});
