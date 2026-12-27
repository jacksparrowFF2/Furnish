'use strict';
const assert=require('node:assert/strict');
module.exports=async(p,V)=>{
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.evaluate(async()=>{
  await setView('2d');
  const base={type:'panel_bull_g12',name:'中控屏',cx:1800,cy:1800,w:86,h:86,d:10,rot:0,color:'#ffffff',mountHeight:1100,id:'screen'};
  const screen=FurnishProducts.editPanelVariant(base,'xiaomi-screen-white');
  const wireless=FurnishProducts.editPanelVariant({...base,id:'wireless',cx:1890},'xiaomi-wireless-2-white');
  const mains=FurnishProducts.editPanelVariant({...base,id:'mains',cx:1980},'xiaomi-2pro-2-white');
  const lamp={id:'lamp',type:'surface_light',name:'顶灯',w:400,d:400,h:50,cx:2500,cy:3600,rot:0,mountHeight:2500,color:'#fff'};
  const ordinary=FurnishProducts.editPanelVariant({...base,id:'ordinary',cx:2070},'switch1-single');
  for(const f of [ordinary,wireless,mains])f.panelActions=[{key:0,gesture:'press',targetId:'lamp',action:'toggle'}];
  mutate(()=>state.furniture.push(screen,wireless,mains,ordinary,lamp));
  document.querySelector('[data-plan-mode="lighting"]').click();
 });
 const count=selector=>p.locator(selector).count();
 assert.deepEqual(errors,[]);
 assert.equal(await count('[data-neutral-for="screen"]'),1);
 assert.equal(await count('[data-light-route="screen"]'),0);
 for(const [id,label,color] of [['wireless','无线智能','#16734b'],['mains','零火智能','#28669b'],['screen','中控屏','#28669b']]){
  const badge=p.locator('[data-'+(id==='wireless'?'wireless':'neutral')+'-for="'+id+'"]');
  assert.equal(await badge.locator('text').textContent(),label);
  assert.equal(await badge.locator('rect').getAttribute('fill'),color);
 }
 assert.equal(await count('[data-neutral-for="ordinary"],[data-wireless-for="ordinary"],[data-neutral-for="wireless"]'),0);
 assert.equal(await count('[data-light-route="ordinary"]'),1);
 await V.screenshot('screen-neutral');
 return ['neutral without lighting routes'];
};
