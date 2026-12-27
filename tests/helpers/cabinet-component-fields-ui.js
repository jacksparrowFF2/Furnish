'use strict';
module.exports=async(p,V)=>{
 const assert=require('node:assert/strict'),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const cases=[
  ['shelf','lowerGap','+=2cm',362],['panel','front','+=5',23],
  ['divider','leftNet','+=1cm',283],['rail','railLength','55cm',550],
  ['plinth','height','9cm',90],['topClosure','height','+=15',65],
  ['trim','size','+=0.5',18.5],['board','w','-=10',554],
  ['openZone','zoneHeight','+=10',190],['deviceBay','height','60cm',600]
 ];
 await p.evaluate(kinds=>{
  const B=FurnishCabinetBuilder,K=FurnishKitchen;
  const items=kinds.map((kind,i)=>B.add(B.create({id:kind,cx:2000+1200*i,cy:3000,rot:0}),kind,{boxId:'box1'}).furniture);
  let f=B.create({id:'batch',cx:4000,cy:5000,rot:0});
  for(const at of [.25,.65])f=B.add(f,'shelf',{boxId:'box1',at}).furniture;
  f=B.editBoardShape(f,{boxId:'box1',componentId:f.cabinet.boxes[0].components[1].id},{front:10});
  let i=0;
  const laundry=K.createLaundryCabinet({id:'laundry',color:'#f3f1ec',cx:7000,cy:5000,rot:0},()=> 'unit'+ ++i)[0];
  mutate(()=>state.furniture=[...items,f,laundry]);
 },cases.map(c=>c[0]));
 const el=s=>p.locator(s).first(),field=k=>el('[data-builder-value="'+k+'"]'),saved=id=>p.evaluate(id=>getF(id),id);
 const undo=el('[data-builder-undo]'),redo=el('[data-builder-redo]');
 async function open(id){
  await p.evaluate(id=>FurnishCabinetBuilderUI.open(id),id);
  await el('.cabinet-design canvas').waitFor();
  if(id!=='laundry')await el('.builder-tree-component').click();
 }
 async function save(){
  await el('#dlgActions [data-i].primary').click();
  await p.locator('.cabinet-design').waitFor({state:'detached'});
 }
 async function preview(input,value){
  assert(await input.evaluate(n=>n.classList.contains('quantity')));
  await input.fill(value);
  await p.waitForFunction(()=>document.querySelector('[data-builder-draft]').textContent==='参数预览中',null,{timeout:3500});
 }
 for(const [id,key,raw,expected] of cases){
  await open(id);
  if(id==='shelf'){
   const display=el('.builder-display summary'),snap=el('[data-builder-snap]'),doors=el('[data-builder-doors]');
   await display.click();
   assert.equal(await snap.getAttribute('role'),'switch');
   await snap.locator('..').click({position:{x:40,y:12}});
   assert(!await snap.isChecked());
   await snap.focus();await p.keyboard.press('Space');assert(await snap.isChecked());
   await doors.selectOption('ghost');
   assert.equal(await doors.evaluate(n=>n.offsetHeight),30);
   assert(await undo.isDisabled());
   const view=el('[data-builder-view]');
   await view.click();assert.equal(await view.getAttribute('aria-pressed'),'true');
   await view.click();assert.equal(await view.getAttribute('aria-pressed'),'false');
   const removable=field('removable');
   await removable.focus();await p.keyboard.press('Space');
   assert(await removable.isChecked());
   assert(await removable.evaluate(n=>n===document.activeElement),'restore checkbox focus after redraw');
   await V.screenshot('controls');
   const theme=await p.evaluate(()=>{const root=document.documentElement,old=root.dataset.theme;root.dataset.theme='dark';return old;});
   await p.evaluate(()=>Promise.all(document.querySelector('#dlg').getAnimations({subtree:true}).filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{}))));
   assert.equal(await el('#editor-strip input').evaluate(n=>getComputedStyle(n).backgroundColor),await doors.evaluate(n=>getComputedStyle(n).backgroundColor));
   await V.screenshot('controls-dark');
   await p.evaluate(old=>{if(old)document.documentElement.dataset.theme=old;else delete document.documentElement.dataset.theme;},theme);
   await undo.click();assert(!await removable.isChecked());
   await doors.selectOption('auto');await display.click();
  }
  const before=await saved(id),input=field(key),original=await input.inputValue();
  const summary=el('[data-component-measures]'),old=await summary.count()?await summary.textContent():null;
  await preview(input,raw);
  if(id==='shelf'){
   assert.equal(await field('upperGap').inputValue(),'304');
   assert.equal(await field('shelfPosition').inputValue(),'380');
  }
  if(id==='divider')assert.match(await summary.textContent(),/283.*18.*263/);
  if(id==='trim'){
   assert.match(await el('[data-builder-size]').textContent(),/618.5/);
   assert.match(await el('.builder-measure').textContent(),/18.5/);
  }
  if(id==='rail')assert.match(await summary.textContent(),/564.*7.*550/);
  if(['shelf','divider','rail','trim'].includes(id))await V.screenshot(id);
  await input.press('Escape');
  assert.equal(await input.inputValue(),original);
  if(id==='shelf')assert.equal(await field('upperGap').inputValue(),'324');
  if(old)assert.equal(await summary.textContent(),old);
  assert(await undo.isDisabled());
  await input.fill(raw);
  await input.press('Tab');
  assert.equal(Number(await input.inputValue()),expected,id);
  if(id==='shelf')assert(await field('upperGap').evaluate(n=>document.activeElement===n));
  if(id==='divider'){
   assert.equal(await field('rightNet').inputValue(),'263');
   await field('rightNet').fill('99');await field('rightNet').press('Enter');
   assert.equal(await field('rightNet').getAttribute('aria-invalid'),'true');
   await field('rightNet').press('Escape');
  }
  assert.deepEqual(await saved(id),before);
  await undo.click();assert.equal(await input.inputValue(),original);assert(await undo.isDisabled());
  await redo.click();assert.equal(Number(await input.inputValue()),expected);
  await save();assert.notDeepEqual(await saved(id),before);
 }
 await open('batch');
 await el('.builder-group:has([data-batch-all]) summary').click();
 await el('[data-batch-all]').click();
 await el('[data-batch-field]').selectOption('front');
 const batch=el('[aria-label="批量设置值"]');
 assert.equal(await batch.inputValue(),'');
 await preview(batch,'+=5');await batch.press('Enter');
 assert(await undo.isDisabled());
 await el('[data-batch-apply]').click();
 assert.equal(await field('front').inputValue(),'5');
 await p.locator('.builder-tree-component').last().click();
 assert.equal(await field('front').inputValue(),'15');
 await undo.click();assert(await undo.isDisabled());
 await el('.builder-group:has([data-run-gap]) summary').click();
 const gap=el('[data-run-gap]');
 await preview(gap,'20cm');await gap.press('Tab');
 assert(await undo.isDisabled());
 await el('[data-run-apply]').click();
 await el('.builder-tree-component').click();
 assert.equal(await field('lowerGap').inputValue(),'200');
 await save();
 await open('laundry');
 await el('[data-assembly-pick="sink"]').click();
 const x=el('[data-assembly-sink=x]'),start=Number(await x.inputValue());
 await preview(x,'+=1');await x.press('Enter');
 assert.equal(Number(await x.inputValue()),start+1);
 await el('[data-assembly-worktop]').click();
 const thickness=el('[data-worktop-setting=thickness]'),old=Number(await thickness.inputValue());
 await preview(thickness,'+=1');await thickness.press('Enter');
 assert.equal(Number(await thickness.inputValue()),old+1);
 const manual=el('[data-worktop-manual]');
 const expand=async()=>{if(!await manual.evaluate(e=>e.open))await manual.locator('summary').click();};
 const points=()=>el('[data-worktop-polygon]').getAttribute('points');
 await expand();
 const before=await points();
 await preview(el('[data-worktop-extension=width]'),'30cm');
 assert.notEqual(await points(),before);
 await p.keyboard.press('Escape');
 assert.equal(await points(),before);
 await el('[data-worktop-extend]').click();
 const extended=await points();
 assert.notEqual(extended,before);
 await expand();
 await preview(el('[data-worktop-coordinate="0"]'),'-=20');
 assert.notEqual(await points(),extended);
 await p.keyboard.press('Escape');
 assert.equal(await points(),extended);
 await save();
 const items=await p.evaluate(()=>structuredClone(state.furniture));
 await p.waitForFunction(()=>!savePending);
 await p.evaluate(async()=>{if(repositoryClient?.flush)await repositoryClient.flush();});
 await p.reload({waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>!repositoryBooting);
 assert.deepEqual(await p.evaluate(()=>state.furniture),items);
 assert.deepEqual(errors,[]);
 return {passed:true,components:cases.map(c=>c[0])};
};
