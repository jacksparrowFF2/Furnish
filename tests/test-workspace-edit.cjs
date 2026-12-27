'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const run=require('./test-workspace-tour.cjs');
run(async({app,page:p,click,tool,design,action,close,capture,info,job})=>{
 await app.evaluate(({app})=>{
  app.on('render-process-gone',(_,web,detail)=>console.error('Renderer exited',detail.reason,detail.exitCode));
 });
 app.process().stderr.on('data',data=>{if(/Renderer exited|out of memory|FATAL/i.test(data))console.error(data.toString().slice(0,300));});
 const results=[],field=s=>p.locator(s).first(),visible=s=>field(s).isVisible();
 const fill=async(s,v)=>{await field(s).fill(String(v));await field(s).press('Tab');};
 const reveal=async s=>{
  const chains=await field(s).evaluate(n=>{const a=[];for(let el=n.parentElement;el;el=el.parentElement)if(el.tagName==='DETAILS'&&!el.open)a.unshift([...document.querySelectorAll('details')].indexOf(el));return a;});
  for(const i of chains)await p.locator('details').nth(i).locator(':scope > summary').click();
 };
 const apply=()=>click('#dlgActions .primary');
 // Hash the complete serialized design in the renderer. Large plans can be tens of MB per snapshot.
 const snapshot=()=>p.evaluate(async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(snap())))).join('.'));
 const same=async(expected,label)=>assert.equal(await snapshot(),expected,label);
 const canvas=async()=>{
  await design('canvas');
  if(await visible('#workspace-tools'))await p.keyboard.press('Escape');
 };
 const ready=async()=>{await p.waitForFunction(()=>!repositoryBooting&&!switching,null,{timeout:60000});await click('[data-project-stage="design"]');await canvas();};
 const save=async()=>{await p.evaluate(async()=>{await FurnishRepository.flush();});await p.waitForFunction(()=>!savePending);};
 const reload=async()=>{await save();await p.reload({waitUntil:'domcontentloaded',timeout:60000});await ready();};
 const check=async(name,fn,write=true)=>{
  if(process.env.FURNISH_EDIT_CASES&&!process.env.FURNISH_EDIT_CASES.split(',').includes(name))return;
  try{
   await canvas();
   const before=await snapshot(),depth=await p.evaluate(()=>undoStack.length);
   await fn();
   await p.locator('#dlg').waitFor({state:'hidden'});
   const after=await snapshot();
   assert.equal(after!==before,write,name+' mutation');
   assert.equal(await p.evaluate(()=>undoStack.length),depth+Number(write),'undo count');
   if(write){
    await design('experience');await canvas();
    await click('#undo');await same(before,'undo');
    await click('#redo');await same(after,'redo');
    await save();
    if(process.env.FURNISH_EDIT_RELOAD_EACH==='1'){
     console.log('Before reload',name,await p.evaluate(()=>performance.memory.usedJSHeapSize));
     await reload();await same(after,name+' reload');
    }
   }else await same(before,'cancel');
   results.push({name,write,ok:true});console.log('PASS',name);
  }catch(error){
   const message=error.message.slice(0,330);console.error('FAIL',name,message);
   if(p.isClosed()||message.includes('crashed'))throw error;
   await p.screenshot({path:path.join(job.dir,name+'-failure.png')});
   console.log(await p.locator('.project-error:visible,[role="alert"]:visible').allTextContents());
   results.push({name,ok:false,message});
   await reload();
  }
  fs.writeFileSync(path.join(job.dir,'flows.json'),JSON.stringify(results,null,2));
 };
 for(const type of new Set(info.cabinets.map(f=>f.type))){
  const f=info.cabinets.find(f=>f.type===type&&!f.locked);if(!f)continue;
  await check(type,async()=>{
   await p.evaluate(id=>selectIds([id]),f.id);await tool('cabinets');
   const key=await field('[data-builder-name]').count()?'[data-builder-name]':'[data-assembly-overall="w"]';
   await reveal(key);
   const old=await field(key).inputValue(),next=key.includes('name')?'柜体验收':String(Number(old)+10);
   await fill(key,next);
   await click('[data-builder-undo]');assert.equal(await field(key).inputValue(),old);
   await click('[data-builder-redo]');assert.equal(await field(key).inputValue(),next);
   await capture(type);await apply();
  });
 }
 await check('wardrobe',async()=>{
  await tool('wardrobe');
  const answer=await p.evaluate(()=>{
   const Q=FurnishWardrobeQuestionnaire,answers=Object.fromEntries(Q.questions.map(q=>[q.id,{value:q.options?(q.type==='multi'?[]:null):['number','measurement'].includes(q.type)?null:'',note:'',...(q.type==='measurement'?{source:'unknown'}:{})}]));
   answers.caseName.value='衣柜巡检';answers.location.value='指定区域';answers.shortCount.value=10;answers.longCount.value=0;
   return {format:Q.SCHEMA,version:1,status:'complete',answers};
  });
  await p.setInputFiles('[data-w-import]',{name:'answer.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(answer))});
  await p.waitForFunction(()=>document.querySelector('[data-w-answer]').textContent.includes('衣柜巡检'));
  await fill('[data-w-area="w"]',1800);await fill('[data-w-area="d"]',600);await fill('[data-w-area="h"]',2200);
  await click('[data-w-generate]');await field('[data-w-candidate="access"]').click({timeout:60000});
  await capture('wardrobe','[data-w-model] canvas');await click('[data-w-scene]');
  await p.locator('#wardrobe-scene-banner[data-ready="true"]').waitFor({timeout:60000});
  await click('[data-w-return]');await field('[data-w-candidate]').waitFor();
  assert.equal(await p.getAttribute('[data-w-candidate="access"]','aria-pressed'),'true');
  await close();await p.evaluate(()=>setView('2d'));
 },false);
 for(const id of ['level','tile','wall'])await check(id,async()=>{
  await design('finishes');await tool(id);
  const fieldId=id==='level'?'tileThickness':'gap',key='[data-tile-field="'+fieldId+'"]';
  await reveal(key);await fill(key,Number(await field(key).inputValue())===3?4:3);
  await field(key).press('Enter');await click('#dlgActions button:first-child');await capture(id,'[data-tiling-close-note]');await click('[data-tiling-continue]');await apply();await close();
 });
 await check('surface-return',async()=>{
  await design('finishes');await tool('tile');
  const focus=await field('[data-tiling-focus]').inputValue();
  await click('[data-tiling-open-materials]');
  await p.locator('#material-panel').waitFor({timeout:60000});
  assert.equal(await p.evaluate(()=>FurnishMaterialUI.target()?.kind),'floor');
  await click('[data-material-layout]');await field('[data-tiling-focus]').waitFor();
  assert.equal(await field('[data-tiling-focus]').inputValue(),focus);
  assert.equal(await field('[data-tiling-focus]').locator('option').count(),1);
  await close();await p.evaluate(()=>setView('2d'));
 },false);
 await check('preset',async()=>{
  await design('finishes');await tool('presets');await click('[data-preset-new]');
  await fill('[data-preset-name]','巡检预设');await field('[data-preset-name]').press('Enter');await apply();await capture('preset','[data-preset-new]');await click('[data-preset-close]');
 });
 const section=async()=>{
  await design('finishes');await tool('ceiling-studio');
  const id=await p.evaluate(()=>state.ceilings.regions.find(r=>r.style==='ring').id);
  await p.selectOption('[data-design="region"]',id);
  await reveal('[data-design="name"]');await fill('[data-design="name"]','区域草稿');
  await click('[data-design-stage="section"]');await click('[data-assembly-part="gypsum"]');
  await click('[data-assembly-panel="gypsum"] [data-design-part]');
  await capture('section','#ceiling-editor');
 };
 await check('section-back',async()=>{
  await section();await p.keyboard.press('Escape');
  await field('#ceiling-design').waitFor({timeout:3000});
  assert.equal(await field('[data-design="name"]').inputValue(),'区域草稿');await click('[data-design-action="cancel"]');
 },false);
 await check('ceiling',async()=>{
  await section();await click('[data-ceiling-action="apply"]');await capture('ceiling','#ceiling-design');
  await click('[data-design-action="apply"]');
  assert(await visible('#ceiling-design'));
  assert(await field('[data-design-action="apply"]').isDisabled());
  await click('[data-design-action="save"]');
 });
 for(const id of ['wiring','water'])await check(id,async()=>{
  await design('services');await tool(id);
  const wire=id==='wiring',input=wire?'#wiring-name':'#panel [data-name]';
  if(wire)await click('[data-wire-edit]');
  else if(await visible('[data-water-edit]'))await click('[data-water-edit]');
  else{
   await click('[data-water-new]');await click('#panel [data-append]');await click('#panel [data-append]');
   await fill('#panel [data-point="1"][data-axis="x"]',800);
  }
  await fill(input,'巡检'+id);await canvas();assert.equal(await field(input).inputValue(),'巡检'+id);
  await click('[data-project-stage="delivery"]');assert.equal(await p.getAttribute('[data-project-stage="design"]','aria-current'),'step');
  const before=await snapshot();
  // A fresh window can have an empty undo stack. Exercise the shortcut in
  // that case instead of waiting for a disabled button to accept a click.
  if(await field('#undo').isDisabled())await p.keyboard.press(process.platform==='darwin'?'Meta+z':'Control+z');
  else await click('#undo');
  await same(before,'draft undo');assert.equal(await field(input).inputValue(),'巡检'+id);
  await capture(id);await click(wire?'#wiring-form [type="submit"]':'#panel [data-save]');await canvas();
 });
 await check('network',async()=>{
  await design('services');await tool('network');
  const other=await p.evaluate(()=>[...$('#net-second').options].find(o=>o.value&&o.value!==$('#net-first').value)?.value);
  assert(other);await p.selectOption('#net-second',other);await fill('#net-notes input','网络对照');
  await capture('network','#net-pages svg');await p.selectOption('#net-second','');await close();
 },false);
 await check('utility',async()=>{
  await design('services');await tool('design-utilities');await click('#ut-tab1');await click('[data-ut-name]');await fill('#ut-new-name','验收回路');await capture('utility');await click('#ut-change');
 });
 await check('lights',async()=>{
  await design('services');await tool('lights');
  const options=await p.locator('#lr-room option').count();
  for(let i=0;i<options;i++){
   await p.selectOption('#lr-room',String(i));await click('#lr-generate');
   if(await visible('[data-apply-lamps]:enabled'))break;
  }
  await capture('lights');await click('[data-apply-lamps]:enabled');
 });
 await check('purchase',async()=>{
  await design('budget');await tool('budget');await click('[data-budget-view="purchases"]');await fill('#purchase-note','巡检备注');
  await p.fill('#purchase-search','没有匹配项XYZ');await p.fill('#purchase-search','');
  assert.equal(await field('#purchase-note').inputValue(),'巡检备注');
  await click('[data-purchase-select="1"]');assert.notEqual(await field('#purchase-note').inputValue(),'巡检备注');
  await click('[data-purchase-select="0"]');await click('[data-budget-view="orders"]');await click('[data-budget-view="purchases"]');
  assert.equal(await field('#purchase-note').inputValue(),'巡检备注');await capture('purchase');await click('#purchase-apply');await close();
 });
 await check('order',async()=>{
  await design('budget');await tool('budget');await click('[data-budget-view="orders"]');await click('#purchase-new');
  await fill('#order-number','CHECK-01');await fill('#order-vendor','验收');
  await fill('[data-line-unitPrice]',45);await click('[data-budget-view="budget"]');await click('[data-budget-view="orders"]');
  assert.equal(await field('#order-number').inputValue(),'CHECK-01');
  await click('#order-save');assert.equal(await field('#order-error').innerText(),'');await capture('order');await close();
 });
 await check('budget',async()=>{
  await design('budget');await tool('budget');await click('[data-budget-view="purchases"]');
  for(let i=0;i<await p.locator('[data-purchase-select]').count()&&!await visible('#purchase-add-budget');i++)await p.locator('[data-purchase-select]').nth(i).click();
  await click('#purchase-add-budget');await fill('#cost-price',237);await click('#cost-add');await capture('budget');await close();
 });
 await check('price-return',async()=>{
  await design('budget');await tool('budget');await click('#cost-new');await fill('#cost-name','待确认工序');await fill('#cost-price',129);
  await click('[data-budget-view="orders"]');await click('[data-budget-view="budget"]');
  assert.equal(await field('#cost-name').inputValue(),'待确认工序');
  await click('.budget-navigation [data-price-details]');await click('[data-price-filter="missing"]');await capture('prices');
  await click('#dlgBody [data-material-specs]');await field('#material-price').waitFor();await close();
  await field('[data-price-filter="missing"].on').waitFor();
  await click('#dlgBody [data-purchase-ledger]');await click('[data-budget-view="budget"]');
  await click('.budget-navigation [data-price-details]');await click('[data-basis-item]');
  await field('#prod-form').waitFor();await close();await field('[data-price-filter="all"].on').waitFor();
  await close();await field('#cost-name').waitFor();assert.equal(await field('#cost-price').inputValue(),'129');
  await close();
 },false);
 await check('specs',async()=>{
  await design('budget');await tool('budget');await click('.budget-navigation [data-material-specs]');
  await fill('#material-length',600);await fill('#material-width',600);await fill('#material-price',153);
  await p.selectOption('#material-select',{index:1});await p.selectOption('#material-select',{index:0});
  assert.equal(await field('#material-price').inputValue(),'153');
  await field('#material-price').press('Enter');await capture('specs');
  await p.selectOption('#material-select',{index:1});await fill('#material-price',119);
  await p.selectOption('#material-select',{index:0});await apply();
  assert.equal(await field('#material-price').inputValue(),'119');
  await close();await field('#cost-editor').waitFor();await close();
 });
 await check('slides',async()=>{
  await click('[data-project-stage="delivery"]');await action('delivery-presentation');await click('#presentation-overview');
  await fill('#presentation-title','待取消');await p.keyboard.press('Escape');await click('#presentation-overview');
  assert.notEqual(await field('#presentation-title').inputValue(),'待取消');
  await fill('#presentation-title','验收标题');await field('#presentation-title').press('Enter');await apply();
  await capture('slides','.presentation');await click('#presentation-add');await close();
  await click('#presentation-preview-show');await p.selectOption('#slide-audience',{index:1});await close();
  await field('#presentation-overview').waitFor();await close();await click('[data-project-stage="design"]');
 });
 await check('report',async()=>{
  await click('[data-project-stage="delivery"]');await action('delivery-report');await fill('#delivery-title','成果巡检');
  await click('[data-report-review="products"]');await click('#delivery-review-rows [data-kind="spec"]');
  await fill('#prod-brand','副本验收');await click('#prod-save');await capture('report','#delivery-review-rows');
  await p.getByRole('button',{name:'返回方案成果',exact:true}).click();
  assert.equal(await field('#delivery-title').inputValue(),'成果巡检');await close();await click('[data-project-stage="design"]');
 });
 await check('occupancy',async()=>{
  await design('experience');await tool('design-stay');await p.selectOption('#stay-plan','2');await click('#stay-go');
  await p.locator('#stay[open]').waitFor({timeout:60000});await click('#stay-note');await click('#stay-finish');
  await click('#stay-review');await capture('occupancy','#lr-list');await click('#dlgActions button');await p.locator('#stay-review').waitFor();await close();await tool('path','experience');await click('#lr-all');
  await capture('routes','#lr-path .lr-row');await close();await p.evaluate(()=>setView('2d'));
 },false);
 await check('site',async()=>{
  await click('[data-project-stage="delivery"]');await action('delivery-site');await click('[data-add="records"]');await fill('.site-dialog [name=title]','验收记录');
  await p.setInputFiles('.site-dialog [name=file]',{name:'record.png',mimeType:'image/png',buffer:await p.screenshot()});
  await click('.site-dialog form button');await capture('site','[data-save]');await click('.site-dialog [data-exit]');await click('[data-project-stage="design"]');await p.evaluate(()=>setView('2d'));
 });
 await check('comparison',async()=>{
  await design('compare');await p.selectOption('#cmp-b',{index:2});await capture('comparison','#cmp-result svg');await close();
 },false);
 await check('previews',async()=>{
  await design('effects');
  for(const [id,dock,quality,exit] of [['hd','#lighting-preview','#lighting-quality','#lighting-close'],['render','#blender-dock','#blender-quality','#blender-dock-close']]){
   await tool(id);await p.locator(dock).waitFor({timeout:60000});await p.selectOption(quality,{index:1});
   await p.locator(dock).getByText('放大预览').click();await capture(id,dock+'.editor-expanded');
   await p.locator(dock).getByText('还原',{exact:true}).click();await click(exit);
  }
  await p.evaluate(()=>setView('2d'));
 },false);
 await check('material',async()=>{
  await design('materials');await tool('style');await click('[data-style-preview]');
  await capture('material','[data-material-apply]:enabled');await click('[data-material-continue]');
  assert(await visible('#material-panel'));
  assert(await field('[data-material-continue]').isDisabled());
  await click('[data-material-apply]');
  await p.evaluate(()=>setView('2d'));
 });
 await check('solar',async()=>{
  await design('effects');await tool('sun');await fill('#sun-latitude','32.04');await apply();
  await p.evaluate(()=>setView('2d'));
 });
 assert(results.length,'No matching edit cases');
 if(process.env.FURNISH_EDIT_CASES)assert.deepEqual(new Set(results.map(r=>r.name)),new Set(process.env.FURNISH_EDIT_CASES.split(',')));
 const final=await snapshot();
 await reload();await same(final,'reload');
 console.log('PASS saved reload',results.length);
 assert.deepEqual(results.filter(r=>!r.ok),[]);
}).catch(e=>{console.error(e.message.slice(0,240));process.exitCode=1;});
