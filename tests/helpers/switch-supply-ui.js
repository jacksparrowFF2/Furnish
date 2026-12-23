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
  const base={type:'panel_bull_g12',name:'门外开关',cx:1800,cy:1800,w:86,h:86,d:10,rot:0,color:'#ffffff',mountHeight:1100,id:'outside',panelVariant:'switch1-single'};
  const inside={...base,id:'inside',name:'门内开关',cx:2200,panelVariant:'switch2-single',panelActions:[{key:0,gesture:'press',targetId:'lamp',action:'toggle'}]};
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
 assert.deepEqual(errors,[]);
 return ['supply, undo/redo, blocked, restored, reload'];
};
