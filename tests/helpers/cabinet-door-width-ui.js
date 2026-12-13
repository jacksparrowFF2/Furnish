'use strict';
module.exports=async(p,V)=>{
 const assert=require('node:assert/strict');
 await p.setViewportSize({width:1440,height:928});
 await p.evaluate(()=>{
  const B=FurnishCabinetBuilder,box={boxId:'box1'};
  let f=B.update(B.create({id:'test-door-width',cx:2000,cy:2000,rot:0}),box,{w:805,h:2350,d:350});
  for(let i=1;i<=5;i++)f=B.add(f,'shelf',{...box,at:i/6}).furniture;
  f=B.add(f,'door',box).furniture;
  const params=f.cabinet.boxes[0],next=B.addBox(f,{target:box.boxId,params});
  f=B.addBox(next.furniture,{target:next.selected.boxId,params}).furniture;
  f=B.update(f,{...box,componentId:params.components.at(-1).id},{open:true});
  mutate(()=>{state.furniture=[f];});FurnishCabinetBuilderUI.open(f.id);
 });
 await p.locator('#cab-builder canvas').waitFor();
 const check=async width=>{
  const expected='门板宽 '+width+' mm × 2 扇';
  assert((await p.locator('[data-builder-inspector]').innerText()).includes(expected));
  await p.waitForFunction(t=>[...document.querySelectorAll('#cab-builder [data-door-width]')].some(n=>n.textContent===t&&n.offsetWidth),expected,{timeout:4000});
 };
 await check(400.5);
 await p.locator('[data-builder-view]').click();
 await p.locator('.builder-display summary').click();
 await p.selectOption('[data-builder-doors]','normal');
 await check(400.5);
 await V.screenshot('door-width');
 await p.locator('[data-builder-dimensions]').uncheck();
 assert.equal(await p.locator('#cab-builder [data-door-width]:visible').count(),0);
 await p.locator('[data-builder-dimensions]').check();
 const input=p.locator('[data-builder-value=w]');
 await input.fill('825');await input.press('Enter');await check(410.5);
 await p.click('[data-builder-undo]');await check(400.5);
 await p.click('[data-builder-redo]');await check(410.5);
 await p.getByRole('button',{name:'门组 1',exact:true}).first().click();await check(410.5);
 await p.getByRole('button',{name:'保存柜体搭建',exact:true}).click();
 await p.locator('#cab-builder').waitFor({state:'detached'});
 await p.evaluate(()=>FurnishCabinetBuilderUI.open('test-door-width'));await check(410.5);
 return ['box, open pair, door group, dimensions toggle, resize, undo/redo, save and reopen'];
};
