'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const three=JSON.parse(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports.three;
const model=path.join(root,'src/render/floor-finish-model.js');

async function checkComposition(){
 const T=await import(three);
 const ctx=vm.createContext({document:{createElement:()=>({getContext:()=>({fillRect(){}})})}});
 vm.runInContext(fs.readFileSync(model,'utf8'),ctx,{filename:model});
 const layout={width:800,height:800,gap:2};
 const floor=ctx.FurnishFloorFinishModel;
 for(const sheen of ['gloss','satin']){
  const material=floor.material(T,layout,{sheen});
  const windows=[{center:[0,1,0],shape:[1,1,0,1],divisions:1}];
  floor.tileReflection(T,material,windows,{value:new T.Vector4()},'tileJoint');
  const shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};
  material.onBeforeCompile(shader);
  const fragment=shader.fragmentShader;
  assert.equal(fragment.includes('roughnessFactor=mix('),sheen==='satin');
  assert.equal(fragment.includes('totalSpecular*=1.0-tileJoint;'),sheen==='gloss');
  assert.ok(fragment.includes(sheen==='gloss'?'*sheen*(0.11+0.34*edge*edge)*(1.0-0.0)':'*sheen*(0.11+0.34*edge*edge)*(1.0-tileJoint)'));
  assert.ok(fragment.includes('material.clearcoat*=1.0-tileJoint;'));
  assert.ok(material.map.isCanvasTexture,'the source material still carries its export map');
  material.map.dispose();material.dispose();
 }
 console.log('PASS prefiltered gloss shader composition and export texture');
}

async function checkWebGL(){
 const browserTools=require('../scripts/lib/browser-verification.cjs');
 const browser=await browserTools.loadPlaywright().chromium.launch({...browserTools.configuration().launchOptions,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.route('http://localhost/**',route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/model.js')return route.fulfill({path:model,contentType:'text/javascript'});
   if(url.pathname==='/three.js')return route.fulfill({body:Buffer.from(three.split(',')[1],'base64'),contentType:'text/javascript'});
   return route.fulfill({contentType:'text/html',body:'<script src="/model.js"></script><script type="module">import * as T from "/three.js"; window.T=T;</script>'});
  });
  await page.goto('http://localhost/');
  await page.waitForFunction(()=>window.T);
  const results=await page.evaluate(()=>{
   const T=window.T,size=64,gap=2,pitch=800+gap;
   const renderer=new T.WebGLRenderer(),target=new T.WebGLRenderTarget(size,size),scene=new T.Scene();
   const camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);
   camera.position.z=2;
   const geometry=new T.PlaneGeometry(2,2),uv=geometry.attributes.uv,source=uv.array.slice();
   function material(gap){
    const m=FurnishFloorFinishModel.material(T,{width:800,height:800,gap},{floorKind:'tile800',sheen:'gloss'});
    const compile=m.onBeforeCompile;
    m.onBeforeCompile=shader=>{
     compile(shader);
     shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',
      'gl_FragColor=vec4(tileJoint,material.roughness,material.clearcoat,1.0);\nreturn;\n#include <lights_fragment_begin>');
    };
    return m;
   }
   const tile=material(gap),noGap=material(0),mesh=new T.Mesh(geometry,tile);
   scene.add(mesh);
   renderer.setRenderTarget(target);
   const pixels=new Uint8Array(size*size*4),cases=[];
   for(const [dx,dy] of [[.016,0],[.016,.008],[-.016,.008],[0,.016],[.65,.55]]){
    for(const offset of [0,.25,.5,.75]){
     // One axis crosses the seam at a controlled subpixel phase. The other
     // stays between seams, so the reference is a one-dimensional integral.
     for(let i=0;i<uv.count;i++)
      uv.setXY(i,1-gap/(2*pitch)+(source[2*i]-.5)*size*dx+(source[2*i+1]-.5)*size*dy+offset*(dx||dy),.3);
     uv.needsUpdate=true;
     renderer.render(scene,camera);
     renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
     cases.push({dx,dy,offset,samples:Array.from({length:9},(_,i)=>{
      const x=size/2+i-4,y=size/2+i-4;
      return {x,y,value:Array.from(pixels.slice(4*(x+y*size),4*(x+y*size)+3))};
     })});
    }
   }
   mesh.material=noGap;
   renderer.render(scene,camera);
   renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
   const noJoint=Array.from(pixels.slice(0,3));
   const webgl2=renderer.capabilities.isWebGL2;
   geometry.dispose();
   for(const m of [tile,noGap]){m.map.dispose();m.dispose();}
   target.dispose();renderer.dispose();
   return {webgl2,cases,noJoint};
  });
  assert.equal(results.webgl2,true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(results.noJoint,[0,33,163]);
  const gap=2/802,steps=160;
  for(const {dx,dy,offset,samples} of results.cases)for(const {x,y,value} of samples){
   const offsetX=dx===0?0:offset,offsetY=dx===0?offset:0;
   let covered=0;
   for(let j=0;j<steps;j++)for(let i=0;i<steps;i++){
    const at=dx*(x-32+offsetX+(i+.5)/steps)+dy*(y-32+offsetY+(j+.5)/steps);
    if(Math.abs(at-Math.round(at))<gap/2)covered++;
   }
   const expected=Math.abs(dx)+Math.abs(dy)>=1?gap:covered/(steps*steps);
   assert.ok(Math.abs(value[0]/255-expected)<.009,JSON.stringify({dx,dy,offset,x,y,value,expected}));
   assert.equal(value[1],33,'grout coverage leaves the tile reflection lobe at its original roughness');
   assert.ok(Math.abs(value[2]/255-.64*(1-expected))<.009,'only the tile fraction contributes clearcoat');
  }
  console.log('PASS WebGL 2 gloss-joint area, subpixel motion, reversed gradients, grazing and zero gap');
 }finally{await browser.close();}
}
(async()=>{
 await checkComposition();
 if(process.argv.includes('--webgl'))await checkWebGL();
})().catch(error=>{console.error(error);process.exitCode=1;});
