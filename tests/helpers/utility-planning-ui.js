'use strict';
module.exports=async(p,V)=>{
 const assert=require('node:assert/strict'),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 if(V.mode!=='desktop'){
  const {workspace}=require('../fixtures/fictional-workspace.furnish.json');
  await p.evaluate(async w=>{w.updatedAt=Date.now();localStorage.setItem('huxing-design-v'+w.v,JSON.stringify(w));await FurnishStorage.write(w);},workspace);
  await p.reload();await p.waitForFunction(()=>!repositoryBooting);
 }
 const asset=require('../../src/io/model-assets.js').local('panel-bull-g12-blender-asset.js');
 const install=data=>{window.FurnishPanelBullG12Asset=data;};
 await p.addInitScript(install,asset);await p.evaluate(install,asset);
 const click=id=>p.click('#ut-'+id),check=async()=>{assert.deepEqual(errors,[]);assert.equal(await p.innerText('#ut-error'),'');};
 const open=async()=>{await p.click('[data-project-action="design-services"]');await p.click('[data-project-action="design-utilities"]');};
 const count=()=>p.evaluate(()=>[state.wireRoutes?.length||0,state.siteBook?.routes.length||0]);
 await p.evaluate(()=>{
  const socket={id:'outlet',name:'插座',color:'#fff',type:'panel_bull_g12',w:86,d:10,h:86,cx:3800,cy:2400,rot:0,mountHeight:457,panelVariant:'socket5-diagonal'};
  const box={id:'box',type:'electrical_box_strong',name:'强电箱',color:'#fff',w:300,d:120,h:400,mountHeight:300,cx:800,cy:1000,rot:0};
  mutate(()=>{state.furniture=[box,socket];});
 });
 await p.addStyleTag({content:'*{transition:none!important;animation:none!important}'});
 await open();await click('preview');await check();await V.screenshot('candidate');
 assert.deepEqual(await count(),[0,0]);
 await click('apply');assert.deepEqual(await count(),[1,0]);
 await open();await p.selectOption('#ut-kind','cold');
 for(const [id,v] of Object.entries({ax:700,ay:800,az:300,bx:3400,by:2200,bz:1100,diameter:25}))await p.fill('#ut-'+id,String(v));
 await click('preview');await check();await click('apply');
 assert.deepEqual(await count(),[1,1]);
 await p.evaluate(()=>undo());assert.deepEqual(await count(),[1,0]);
 await p.evaluate(()=>redo());assert.deepEqual(await count(),[1,1]);
 await p.waitForFunction(()=>!savePending);
 if(V.mode==='desktop')await p.evaluate(()=>repositoryClient.flush());
 await p.reload({waitUntil:'domcontentloaded',timeout:60000});await p.waitForFunction(()=>!repositoryBooting);
 assert.deepEqual(await count(),[1,1]);
 await open();await click('tab1');await check();
 await p.waitForTimeout(250);await V.screenshot('review');
 const before=await p.evaluate(()=>structuredClone(state.wireRoutes[0]));
 await p.click('[data-ut-bends="0"]');await p.fill('#ut-new-height','1600');await click('change');await check();await click('replace');
 const after=await p.evaluate(()=>state.wireRoutes[0]);
 assert.equal(after.id,before.id);assert.equal(after.points[1].z,1600);assert.deepEqual(after.points.at(-1),before.points.at(-1));
 await open();await click('tab1');await p.click('[data-ut-name="0"]');await p.fill('#ut-new-name','测试回路');await click('change');
 assert.equal(await p.evaluate(()=>state.wireRoutes[0].name),'测试回路');
 await open();
 await click('tab2');await p.fill('#ut-rate0','20');await check();await V.screenshot('bill');
 assert.equal(await p.locator('#ut-print').count(),0);
 await click('deliver');assert(await p.isVisible('#ut-saved'),await p.innerText('#toast'));await check();
 assert.equal(await p.inputValue('#ut-rate0'),'20');
 assert.equal(await p.locator('#ut-create').count(),0);
 await click('tab1');
 assert.equal(await p.locator('[data-ut-bends],[data-ut-name]').count(),0);
 await p.selectOption('#ut-system','cold');
 await p.click('[data-ut-design]');
 assert(await p.isVisible('.ut-current'));
 await p.click('[data-ut-name]');await p.fill('#ut-new-name','交底返回验收');await click('change');
 assert.equal(await p.innerText('#dlgTitle'),'水电交底');
 assert.equal(await p.inputValue('#ut-system'),'cold');
 assert.match(await p.innerText('.ut-current'),/交底返回验收/);
 await p.selectOption('#ut-system','');await click('tab2');
 if(V.mode!=='desktop'){
  for(const type of ['print','dxf','csv']){
   const event=p.waitForEvent('download',{timeout:6000});
   await click(type);const download=await event;
   const text=require('node:fs').readFileSync(await download.path(),'utf8');
   assert(text.includes({print:'ME-02',dxf:'SHEET_WATER',csv:'外径'}[type]));
   if(type==='print'){
    const page=await p.context().newPage();await page.setContent(text);
    await page.screenshot({path:V.artifact(V.mode+'-sheet.png')});await page.close();
   }
  }
 }
 await click('tab1');await p.selectOption('#ut-system','cold');await check();
 assert.equal(await p.locator('[data-ut-single]').count(),1);
 if(V.mode==='http'){
  await click('view');await p.waitForSelector('#showcase[data-ready]',{timeout:60000});
  assert.match(await p.inputValue('[aria-label="定位管线"]'),/^site\//);await V.screenshot('3d');
 }
 assert.deepEqual(errors,[]);return ['bound circuit','water','undo/redo','reload','takeoff','filter'];
};
