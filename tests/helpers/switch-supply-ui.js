'use strict';
const assert=require('node:assert/strict');
module.exports=async(p,V)=>{
 const errors=[];
 const asset=require('../../src/io/model-assets.js').local('panel-bull-g12-blender-asset.js');
 const install=data=>{window.FurnishPanelBullG12Asset=data;};
 await p.addInitScript(install,asset);
 await p.evaluate(install,asset);
 p.on('pageerror',e=>errors.push(e.message));
 await p.evaluate(async()=>{
  await setView('2d');
  const base={type:'panel_bull_g12',name:'门外开关',cx:1800,cy:1800,w:86,h:86,d:10,color:'#ffffff',mountHeight:1100,id:'outside',rot:180,panelVariant:'switch1-single'};
  const inside={...base,id:'inside',rot:0,name:'门内开关',cy:1975,panelVariant:'switch2-single',panelActions:[{key:0,gesture:'press',targetId:'lamp',action:'toggle'}]};
  const lamp={id:'lamp',type:'surface_light',name:'顶灯',w:400,d:400,h:50,cx:2500,cy:3600,rot:0,mountHeight:2500,color:'#fff'};
  mutate(()=>state.furniture.push(base,inside,lamp));
  FurnishElectricalUI.setMode('electrical');
 });
 const select=id=>p.evaluate(id=>{ui.sel={kind:'furn',id};renderPanel();drawer('panel',true);},id);
 const controls=p.locator('#panel [data-panel-actions]');
 const press=()=>controls.locator('[data-action-test]').click();
 const result=()=>controls.locator('[data-action-result]').textContent();
 await select('outside');
 await controls.locator('[data-action-supply]').click({timeout:4000});
 await controls.locator('[data-action-target]').selectOption('inside');
 await controls.locator('[data-actions-save]').click();
 const read=()=>p.evaluate(()=>getF('outside')?.panelActions?.[0]?.targetId);
 assert.equal(await read(),'inside');
 await p.evaluate(()=>undo());assert.equal(await read(),undefined);
 await p.evaluate(()=>redo());assert.equal(await read(),'inside');
 await select('outside');await press();assert.match(await result(),/已断电/);
 await select('inside');await press();assert.match(await result(),/试按无效/);
 await V.screenshot('blocked');
 await select('outside');await press();assert.match(await result(),/恢复供电/);
 await select('inside');await press();assert.match(await result(),/已[开关]灯/);
 await p.evaluate(async()=>{await autosave.flush();await repositoryClient?.flush?.();});
 await p.reload();await p.locator('#repository-loading').waitFor({state:'hidden'});
 assert.equal(await read(),'inside');
 if(V.mode==='desktop'){
  const points=await p.evaluate(async()=>(await FurnishMcp.execute('get_current_plan')).electricalPoints);
  assert.equal(points.find(r=>r.id==='outside').supplies[0].id,'inside');
  assert.equal(points.find(r=>r.id==='inside').suppliedBy.id,'outside');
 }
 const prior=await p.evaluate(async()=>{
  await setView('2d');
  FurnishElectricalUI.setMode('lighting');
  drawer('panel',true);
  return JSON.stringify(state);
 });
 const cards=p.locator('[data-light-card]'),route=p.locator('[data-light-route]');
 const arrow=p.locator('[data-supply-route="outside"][data-supply-target="inside"]');
 assert.equal(await arrow.count(),1);
 assert.equal(await arrow.locator('[stroke-dasharray]').count(),1);
 assert.equal(await p.locator('[data-light-route]').count(),1);
 assert.equal(await cards.count(),2);
 assert.match(await p.locator('.light-legend').innerText(),/串级供电/);
 assert.match(await cards.filter({has:p.locator('[data-light-panel="inside"]')}).innerText(),/由 .* 供电/);
 await p.mouse.move(10,10);
 await V.screenshot('supply');
 await p.locator('[data-light-panel="outside"]').hover();
 assert(await arrow.evaluate(e=>e.classList.contains('light-preview')));
 await p.locator('[data-light-panel="outside"]').click();
 assert.equal(await p.locator('.light-card[data-related]').count(),2);
 assert.equal(await arrow.getAttribute('opacity'),'1');
 assert.equal(await route.getAttribute('opacity'),'0.12');
 assert.equal(await p.evaluate(()=>JSON.stringify(state)),prior);
 assert(await p.evaluate(()=>preparePlanSVG().svg.querySelector('[data-supply-route="outside"] [stroke-dasharray]')!==null));
 for(const rotation of [0,90,180,270]){
  const gap=await p.evaluate(rotation=>{
   state.drawing={...state.drawing,rotation};
   renderAll();
   const rect=document.querySelector('[data-light-switch="inside"]').getBoundingClientRect();
   const tip=document.querySelector('[data-supply-route] path:last-child');
   const point=new DOMPoint(0,0).matrixTransform(tip.getScreenCTM());
   return Math.max(rect.left-point.x,point.x-rect.right,rect.top-point.y,point.y-rect.bottom);
  },rotation);
  assert(gap>0&&gap<4,'arrow tip next to target '+rotation+' '+gap);
 }
 await p.evaluate(()=>{
  const source=getF('outside');
  const next={...getF('inside'),id:'branch',cx:4200,panelActions:undefined};
  state.furniture.push(next);
  source.panelActions.push({...source.panelActions[0],targetId:next.id});
  renderAll();
 });
 assert.equal(await p.locator('[data-supply-route]').count(),2);
 await p.locator('[data-light-panel="inside"]').click();
 assert.equal(await arrow.getAttribute('opacity'),'1');
 assert.equal(await p.locator('[data-supply-target="branch"]').getAttribute('opacity'),'0.12');
 assert.equal(await p.locator('[data-light-panel="outside"]').locator('..').locator('[data-light-row]').getAttribute('aria-pressed'),'true');
 assert.deepEqual(errors,[]);
 return ['supply, undo/redo, blocked, restored, reload, supply arrows, rotation, export, branches'];
};
