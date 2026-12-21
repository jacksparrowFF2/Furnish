'use strict';
const assert=require('node:assert/strict');
module.exports=async(p,V)=>{
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.evaluate(async()=>{
  await setView('2d');
  const base={type:'panel_bull_g12',name:'中控屏',cx:1800,cy:1800,w:86,h:86,d:10,rot:0,color:'#ffffff',mountHeight:1100,id:'screen'};
  const screen=FurnishProducts.editPanelVariant(base,'xiaomi-screen-white');
  mutate(()=>state.furniture.push(screen));
  document.querySelector('[data-plan-mode="lighting"]').click();
 });
 const count=selector=>p.locator(selector).count();
 assert.deepEqual(errors,[]);
 assert.equal(await count('[data-neutral-for="screen"]'),1);
 assert.equal(await count('[data-light-route="screen"]'),0);
 await V.screenshot('screen-neutral');
 return ['neutral without lighting routes'];
};
