'use strict';
module.exports=async(p,V)=>{
 const assert=require('node:assert/strict'),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 if(V.mode!=='desktop'){
  const {workspace}=require('../fixtures/fictional-workspace.furnish.json');
  await p.evaluate(async w=>{w.updatedAt=Date.now();localStorage.setItem('huxing-design-v'+w.v,JSON.stringify(w));await FurnishStorage.write(w);},workspace);
  await p.reload();await p.waitForFunction(()=>!repositoryBooting);
 }
 await p.evaluate(()=>{
  const entries=FurnishCatalogData.library.flatMap(c=>c.items);
  const items=['fridge','stove'].map((type,i)=>createCatalogFurniture(entries.find(it=>it[0]===type),1500+i*2000,1200)[0]);
  mutate(()=>{state.furniture=items;});
  FurnishWorkflowTools.openSpace();
 });
 await p.addStyleTag({content:'*{transition:none!important;animation:none!important}'});
 p.setDefaultTimeout(15000);
 await p.click('[data-work-tool="design-living"]:visible,[data-living-open]:visible');
 const check=async()=>{assert.deepEqual(errors,[]);assert.equal(await p.innerText('#lr-error'),'');};
 await check();await V.screenshot('review');
 const tool=require('./workspace-menu.cjs')(p);
 await p.click('#dlgClose');await tool('path','experience');assert(await p.isVisible('#lr-path svg'));await p.click('#lr-all');await check();
 await p.click('[data-scene-index="1"]');await check();await V.screenshot('route');
 assert.match(await p.innerText('#lr-path'),/找到候选路径/);
 await p.click('#dlgClose');await tool('lights','services');assert(!await p.isVisible('#lr-profile'));assert(await p.isVisible('#lr-results svg'));await p.click('#lr-generate');await check();await V.screenshot('lights');
 const count=()=>p.evaluate(()=>state.furniture.length);
 assert.equal(await count(),2);
 await p.fill('#lr-cols','2');assert.equal(await p.locator('[data-apply-lamps]').count(),0);
 await p.click('#lr-generate');await p.locator('[data-apply-lamps]').first().click();assert.deepEqual(errors,[]);
 const added=await count();assert(added>2);
 await p.evaluate(()=>undo());assert.equal(await count(),2);
 await p.evaluate(()=>redo());assert.equal(await count(),added);
 await p.waitForFunction(()=>!savePending);
 if(V.mode==='desktop')await p.evaluate(()=>repositoryClient.flush());
 await p.reload({waitUntil:'domcontentloaded',timeout:60000});await p.waitForFunction(()=>!repositoryBooting);
 assert.equal(await count(),added);assert.deepEqual(errors,[]);
 await p.addStyleTag({content:'*{transition:none!important;animation:none!important}'});
 await p.click('[data-project-action="design-space"]');await p.click('[data-project-action="design-living"]');await check();
 await p.selectOption('#lr-level','3');await p.selectOption('#lr-area','1');await V.screenshot('unlinked');
 await p.locator('#lr-list [data-locate]').filter({hasText:'定位'}).first().click();
 await p.locator('#impact-return').waitFor();
 assert(await p.evaluate(()=>!!ui.sel));assert.deepEqual(errors,[]);
 await p.click('#impact-return');
 assert.equal(await p.inputValue('#lr-level'),'3');assert.equal(await p.inputValue('#lr-area'),'1');
 return ['review','route','lights','undo','redo','reload'];
};
