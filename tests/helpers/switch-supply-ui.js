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
  const inside={...base,id:'inside',rot:0,name:'门内开关',cy:1975,panelVariant:'switch2-single',panelActions:[{key:0,gesture:'press',targetId:'lamp',action:'toggle'},{key:1,gesture:'press',targetId:'shower',action:'toggle'}]};
  const lamp={id:'lamp',type:'surface_light',name:'顶灯',w:400,d:400,h:50,cx:2500,cy:3600,rot:0,mountHeight:2500,color:'#fff'};
  mutate(()=>state.furniture.push(base,inside,lamp,{...lamp,id:'shower',cx:1400,name:'淋浴灯'}));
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
 assert.equal(await route.count(),2);
 assert.equal(await cards.count(),2);
 assert.match(await p.locator('.light-legend').innerText(),/串级供电/);
 assert.match(await cards.filter({has:p.locator('[data-light-panel="inside"]')}).innerText(),/由 .* 供电/);
 const downstream=await p.locator('[data-light-panel="inside"] b').innerText();
 const purpose=await cards.filter({has:p.locator('[data-light-panel="outside"]')}).innerText();
 assert(purpose.includes('为 '+downstream+' 供电')&&!purpose.includes('双开'),purpose);
 await p.mouse.move(10,10);
 await V.screenshot('supply');
 await p.locator('[data-light-panel="outside"]').hover();
 await p.evaluate(()=>applyView());
 await p.locator('[data-supply-target="inside"].light-preview').waitFor({state:'attached',timeout:3000});
 assert.equal(await p.locator('[data-light-route].light-preview').count(),2);
 assert.equal(await p.locator('g.light-preview [data-light-id]').count(),2);
 await p.locator('[data-light-panel="outside"]').click();
 assert.equal(await p.locator('.light-card[data-related]').count(),2);
 assert.equal(await arrow.getAttribute('opacity'),'1');
 assert.deepEqual(await route.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('opacity'))),['1','1']);
 assert.equal(await p.locator('[data-light-id][data-lit]').count(),2);
 assert.equal(await p.locator('[data-light-row][aria-pressed="true"]').count(),3);
 await V.screenshot('chain');
 await p.locator('[data-light-switch="outside"] + text').click();
 assert.equal(await p.locator('[data-light-id][data-lit]').count(),0);
 const shower=p.locator('g[data-light-focus="shower"]');
 await shower.hover();
 await p.locator('[data-supply-target="inside"].light-preview').waitFor({state:'attached',timeout:3000});
 assert.equal(await p.locator('[data-light-route].light-preview').count(),1);
 assert.equal(await p.locator('g.light-preview [data-light-id]').count(),1);
 await shower.click();
 const checkShower=async()=>{
  assert.equal(await arrow.getAttribute('opacity'),'1');
  assert.equal(await p.locator('.light-card[data-related]').count(),2);
  assert.equal(await p.locator('[data-light-row][aria-pressed="true"]').count(),2);
  assert.deepEqual(await route.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('opacity'))),['0.12','1']);
  assert.equal(await p.locator('[data-light-id][data-lit]').count(),1);
  assert.equal(await p.locator('[data-light-id][data-lit]').getAttribute('data-light-id'),'shower');
 };
 await checkShower();
 await V.screenshot('upstream');
 await shower.click();
 const right=p.locator('[data-light-panel="inside"]').locator('..').locator('[data-light-row]').nth(1);
 await right.hover();
 await p.locator('[data-supply-target="inside"].light-preview').waitFor({state:'attached',timeout:3000});
 assert.equal(await p.locator('[data-light-route].light-preview').count(),1);
 await right.click();
 await checkShower();
 assert.equal(await right.getAttribute('aria-pressed'),'true');
 await V.screenshot('key-upstream');
 await p.locator('[data-light-switch="outside"] + text').click();
 assert.equal(await p.locator('[data-light-id][data-lit]').count(),2);
 assert.equal(await p.evaluate(()=>JSON.stringify(state)),prior);
 assert(await p.evaluate(()=>preparePlanSVG().svg.querySelector('[data-supply-route="outside"] [stroke-dasharray]')!==null));
 for(const rotation of [0,90,180,270]){
  const errors=await p.evaluate(rotation=>{
   state.drawing={...state.drawing,rotation};
   // At overview scale even the single-key panel uses a pin, independent of sidebar width.
   renderAll();
   view.s=1/20;
   applyView();
   const actual=(node,x,y)=>new DOMPoint(x,y).matrixTransform(node.getScreenCTM());
   const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
   const supply=document.querySelector('[data-supply-route] [stroke-dasharray]');
   const terminal=(line,end=false)=>{
    const point=line.getPointAtLength(end?line.getTotalLength():0);
    return actual(line,point.x,point.y);
   };
   const expected=(x,y)=>actual(document.querySelector('#gElectrical'),x,y);
   return [
    distance(terminal(supply),expected(1800,1795)),
    distance(terminal(supply,true),expected(1800,1975)),
    ...['inside','outside'].map(id=>distance(actual(document.querySelector('[data-panel-pin="'+id+'"]'),0,0),expected(1800,getF(id).cy))),
    ...[...document.querySelectorAll('[data-light-route]')].map(line=>
     distance(terminal(line),expected(1800+(Number(line.dataset.key)-.5)*43,1980)))
   ];
  },rotation);
  assert(errors.every(n=>n<.1),'physical panel anchors '+rotation+' '+errors);
 }
 await p.evaluate(()=>{
  const source=getF('outside');
  const next={...getF('inside'),id:'branch',cx:4200,panelActions:undefined};
  const root={...source,id:'root',cx:3200,panelActions:[{...source.panelActions[0],targetId:source.id}]};
  state.furniture.push(next,root);
  source.panelActions.push({...source.panelActions[0],targetId:next.id});
  renderAll();
 });
 assert.equal(await p.locator('[data-supply-route]').count(),3);
 const insidePanel=p.locator('[data-light-panel="inside"]');
 await p.locator('[data-light-panel="outside"]').click();
 await insidePanel.hover();
 await p.locator('[data-supply-route="root"].light-preview').waitFor({state:'attached',timeout:3000});
 assert.equal(await p.locator('[data-supply-route].light-preview').count(),2);
 await insidePanel.click();
 assert.equal(await p.locator('[data-supply-route="root"]').getAttribute('opacity'),'1');
 assert.equal(await p.locator('.light-card[data-related]').count(),3);
 assert.equal(await p.locator('[data-light-row][aria-pressed="true"]').count(),4);
 assert.equal(await p.locator('[data-light-id][data-lit]').count(),2);
 assert.deepEqual(await route.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('opacity'))),['1','1']);
 await V.screenshot('panel-upstream');
 assert.equal(await arrow.getAttribute('opacity'),'1');
 assert.equal(await p.locator('[data-supply-target="branch"]').getAttribute('opacity'),'0.12');
 assert.equal(await p.locator('[data-light-panel="outside"]').locator('..').locator('[data-light-row]').getAttribute('aria-pressed'),'true');
 assert.deepEqual(errors,[]);
 return ['supply, undo/redo, blocked, restored, reload, supply arrows, rotation, export, branches'];
};
