'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
global.FurnishProducts=require('../src/core/product-rules.js');
global.FurnishElectrical=require('../src/core/electrical-core.js');
const {categories,fit,placeLabel}=require('../src/render/showcase.js');
const type=categories(require('../src/data/catalog.js').library);
for(const [id,key] of Object.entries({cabinet:'cabinet',counter:'cabinet',fridge:'device',window_surround:'structure',floorlamp:'light',panel_bull_g12:'panel',plant:'decor',nightstand:'furniture'}))assert.equal(type({type:id}),key,id);
const used=[];
for(let i=0;i<3;i++)assert.ok(placeLabel(104,88,70,30,210,180,used));
assert.equal(placeLabel(-500,200,30,20,100,100,used),undefined);
for(const a of used)for(const b of used)if(a!==b)assert.ok(Math.abs(a.top-b.top)>=a.h||Math.abs(a.left-b.left)>=a.w);
(async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
 const T=await import(imports.three);
 for(const dir of [[.5,.95,1],[-.76,.42,.11],[0,1,.0001]]){
  const direction=new T.Vector3(...dir).normalize(),aspect=1.75;
  const bounds=new T.Box3(new T.Vector3(-16,-.38,-8),new T.Vector3(4,3,6));
  const {target,half}=fit(T,bounds,direction,aspect);
  const camera=new T.OrthographicCamera(-half*aspect,half*aspect,half,-half,.01,120);
  camera.position.copy(target).addScaledVector(direction,40);camera.lookAt(target);camera.updateMatrixWorld();
  for(const x of [-16,4])for(const y of [-.38,3])for(const z of [-8,6]){
   const p=new T.Vector3(x,y,z).project(camera);assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.93);
  }
 }
 console.log('PASS orthographic fit, label collision and product visibility groups');
})().catch(e=>{console.error(e);process.exitCode=1;});
