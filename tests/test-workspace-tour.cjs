'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),net=require('node:net');
const {_electron}=require('playwright');
const Artifacts=require('../scripts/lib/test-artifacts.cjs');
const {runtimeFiles}=require('../scripts/package-desktop.cjs');
const {desktopExecutable}=require('../scripts/launch-desktop.cjs');
const root=path.resolve(__dirname,'..');
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
async function loopbackPort(){
 const socket=net.createServer();
 await new Promise((resolve,reject)=>socket.once('error',reject).listen(0,'127.0.0.1',resolve));
 const {port}=socket.address();
 await new Promise(resolve=>socket.close(resolve));
 return port;
}
async function main(exercise,{nativeWindow=false}={}){
 // Direct picking and editing exercise a populated electrical and wiring plan.
 const source=process.env.FURNISH_TEST_PROJECT||(exercise?require('../scripts/workspace-files.cjs').create(root).info().file:
  require('../scripts/lib/verification-inputs.cjs').input('projects/1601/archives/legacy-root-workspace.furnish.json',root));
 const original=hash(source),job=Artifacts.createRun({parent:path.join(root,'verification.noindex/desktop-verification'),prefix:exercise?'workspace-edit-':'workspace-tour-'});
 let app,passed=false;
 try{
  const work=job.workspace('workspace',root,{directories:['src','styles','vendor'],files:['index.html','manifest.webmanifest']});
  job.copy(source,'workspace/projects/workspace.furnish.json',{disposable:false});
  for(const name of runtimeFiles)job.copy(path.join(root,'scripts',name),path.join('workspace/scripts',name));
  job.discard('profile');
  const port=await loopbackPort(),env={...process.env,FURNISH_DESKTOP_ROOT:work,FURNISH_DESKTOP_PROFILE:path.join(job.dir,'profile'),FURNISH_PORT:String(port)};
  delete env.ELECTRON_RUN_AS_NODE;
  app=await _electron.launch({executablePath:desktopExecutable(root),env,timeout:60000});
  const page=await app.firstWindow(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(25000);
  await page.waitForURL(`http://127.0.0.1:${port}/`);
  console.log(job.dir);
  await page.locator('#repository-loading').waitFor({state:'hidden'});
  if(!nativeWindow)await page.setViewportSize({width:1500,height:960});
  page.setDefaultTimeout(10000);
  const click=async s=>page.locator(s).first().click();
  const tool=require('./helpers/workspace-menu.cjs')(page);
  const action=k=>click('#project-stage-actions [data-project-action="'+k+'"]');
  const design=k=>action('design-'+k);
  const close=async()=>{if(await page.isVisible('#dlgClose'))await click('#dlgClose');};
  const initial=exercise?null:await page.evaluate(()=>snap()),entries=[];
  const capture=async(name,expect)=>{
   if(expect)await page.locator(expect).first().waitFor({state:'visible'});
   await page.waitForTimeout(360);
   const file=name+'.png';
   await page.screenshot({path:path.join(job.dir,file),animations:'disabled',scale:'css'});
   const meta=await page.evaluate(()=>({
    title:$('#dlg').hidden?'':$('#dlgTitle').innerText,
    overflow:[...document.querySelectorAll('#designBar,#workspace-tools,#dlgBody,.dlg-box,#project-stage-actions,.purchase-browser,#editor-strip,.dlg-actions')].filter(el=>!el.closest("[inert]")&&el.clientWidth&&el.scrollWidth>el.clientWidth+4).map(el=>[el.id||el.className,el.scrollWidth-el.clientWidth])
   }));
   entries.push({name,file,...meta});console.log(name,meta.title,JSON.stringify(meta.overflow));
   fs.writeFileSync(path.join(job.dir,'views.json'),JSON.stringify(entries,null,2));
  };
  const editor=async(k,expect='#dlg')=>{await tool(k);await capture(k,expect);await close();};
  const info=await page.evaluate(()=>({count:state.furniture.length,profiles:state.ceilings?.items.filter(i=>i.kind==='profile').length,cabinets:state.furniture.filter(f=>furnitureUsesDetailedDesign(f)).map(f=>({id:f.id,name:f.name,type:FurnishCornerCabinet.is(f)?'corner':FurnishKitchen.isLaundry(f)?'laundry':f.kitchen?f.type:'cabinet',locked:furnitureLocked(f)}))}));
  console.log('Furniture',info.count);
  await click('[data-project-stage="design"]');
  if(exercise){
   await exercise({app,page,click,tool,design,action,close,capture,info,job});
   assert.deepEqual(errors,[]);
   passed=true;
   return;
  }
  await click('[data-project-stage="source"]');await capture('home');
  await click('[data-project-action="source-library"]');await capture('gallery','#project-home-library');await page.keyboard.press('Escape');
  for(const step of ['drawing','height','changes','compare','survey','rooms']){
   await click('button[data-preparation-step="'+step+'"]');await capture('prep-'+step);
  }
  if(await page.isVisible('#trace-close'))await click('#trace-close');
  await click('[data-project-stage="design"]');
  for(const menu of ['saveMenu','moreMenu','showMenu']){
   await click('#'+menu+' summary');await capture(menu);await click('#'+menu+' summary');
  }
  await click('.rail-tool-menu summary');await capture('canvas-tools','#canvas-tool-pop');await page.keyboard.press('Escape');
  await click('#bar-create-design');await capture('new-design','#dlg');await close();
  await click('#bar-manage-designs');await capture('manager','#dlg');
  await click('#design-manager-tab-history');await capture('history');await close();
  await click('#workspace-search');await capture('commands','#cmdIn');await page.keyboard.press('Escape');
  await design('canvas');await capture('furniture');
  await tool('library');await capture('library');
  await page.evaluate(()=>selectIds([state.furniture[0].id]));await capture('properties');
  await editor('wardrobe');
  for(const type of new Set(info.cabinets.map(f=>f.type))){
   const f=info.cabinets.find(f=>f.type===type&&!f.locked);if(!f)continue;
   await page.evaluate(id=>selectIds([id]),f.id);
   await tool('cabinets');
   if(await page.isVisible('#dlg')){await capture('builder-'+type);await close();}
   else throw Error('No editor '+type);
  } // cabinets
  await page.evaluate(()=>select(null));
  await design('finishes');await capture('finishes');
  await tool('level');await capture('level','[data-tiling-finish][open]');
  await page.selectOption('[data-tiling-focus]',{index:1});
  assert.ok(await page.isVisible('[data-tiling-finish][open] [data-tile-field="tileThickness"]'));
  await close();
  for(const k of ['tile','wall'])await editor(k);
  await tool('presets');await capture('presets','#tile-preset-panel');await click('[data-preset-new]');await capture('preset-editor');await close();await click('[data-preset-close]');
  await design('finishes');await tool('ceiling');await capture('ceiling');await editor('ceiling-studio');
  const ring=await page.evaluate(()=>state.ceilings?.regions?.find(r=>r.style==='ring')?.id);
  if(ring){
   await page.evaluate(selectionId=>FurnishCeilingDesign.open({selectionId}),ring);
   await click('[data-design-stage="section"]');await capture('assembly');
   await click('[data-assembly-part="gypsum"]');
   await page.evaluate(()=>document.querySelector('[data-assembly-panel="gypsum"] [data-design-part]')?.click());
   if(await page.isVisible('#ceiling-editor')){await capture('section');await close();}
   // Returning from a part can restore the studio on the next frame.
   const cancel=page.locator('#dlg [data-design-action="cancel"]');
   await cancel.click();
   await page.locator('#dlg').waitFor({state:'hidden'});
  }
  await design('services');await capture('services');await tool('electrical');await capture('electrical');
  await capture('points','aside.lib #electrical-list-dock');
  assert.equal(await page.isVisible('#lib'),false);
  await click('#resource-tool');await capture('points-collapsed','#view-workspace #electrical-list-dock');
  assert(await page.isVisible('#electrical-list-close'));
  await click('#resource-tool');await page.locator('aside.lib #electrical-list-dock').waitFor();
  await click('#electrical-list-close');
  for(const k of ['lighting','wiring','water']){await tool(k);await capture(k);}
  await design('canvas');await design('services');
  await editor('network');
  await tool('design-utilities');await capture('design-utilities','#ut-create');
  await click('#ut-tab1');await capture('utility-review','#ut-report');
  await click('#ut-tab2');await capture('utility-bill','#ut-bill');await close();
  await tool('lights');
  const largest=await page.evaluate(()=>{
   const rooms=FurnishProject.effectivePlan(PLAN,state).rooms.filter(r=>r.counted!==false);
   const sizes=rooms.map(r=>{const [x,y,X,Y]=FurnishGeometry.bbox(r.poly);return Math.min(X-x,Y-y);});
   return sizes.indexOf(Math.max(...sizes));
  });
  await page.selectOption('#lr-room',String(largest));
  await capture('lights');await click('#lr-generate');
  assert.equal(await page.innerText('#lr-error'),'');
  await capture('lights-results','[data-apply-lamps]');await close();
  await design('experience');await capture('experience');
  for(const k of ['design-stay','path'])await editor(k);
  await design('effects');await capture('effects');await editor('capture');
  await design('space');await capture('review-menu');await tool('space');await capture('review','[data-index-issue]');
  if(await page.locator('[data-work-tool="design-impact"]').count())await editor('design-impact');
  await editor('design-living');
  await click('[data-space-full]');await capture('full-check','#dlg');await close();
  for(const k of ['usage','systems','structure','buying','products','pricing']){await tool(k);await capture(k);await close();}
  await design('budget');await tool('budget');await capture('budget','#cost-editor');
  for(const k of ['orders','purchases']){await click('[data-budget-view="'+k+'"]');await capture(k);}
  await close();
  for(const toolId of ['prices','materials']){
   await tool(toolId);
   await capture(toolId,'#dlg');await close();
  }
  await design('compare');await capture('compare','#cmp-result');await close();
  await click('[data-project-stage="delivery"]');await capture('drawings','#contractor-sheet-preview');
  await click('#fileMenu summary');await capture('exports');await click('#fileMenu summary');
  await page.selectOption('#contractor-scope','electrical');await capture('drawings-electrical');
  await action('delivery-site');await capture('delivery-site','.site-dialog');await click('.site-dialog [data-exit]');
  for(const k of ['utilities','presentation','report','records']){await action('delivery-'+k);await capture('delivery-'+k,'#dlg');await close();}
  await click('[data-project-stage="design"]');
  await design('experience');
  await page.evaluate(async()=>{await setView('3d');await View3D.automationReady();});
  await page.keyboard.press('Escape');await capture('scene');
  await click('.rail-tool-menu summary');await capture('scene-tools','#canvas-tool-pop');await page.keyboard.press('Escape');
  await click('#scene-light-menu summary');await capture('scene-light');await page.keyboard.press('Escape');
  for(const [k,sel,exit] of [['tour','#showcase','[data-action="exit"]'],['site','.site-dialog','[data-exit]'],['model','#showcase','[data-action="exit"]'],['sun','#dlg','#dlgClose'],['hd','#lighting-preview','#lighting-close'],['render','#blender-dock','#blender-dock-close']]){
   await tool(k,['tour','site'].includes(k)?'experience':'effects');
   if(sel==='#showcase'){
    await page.locator('#showcase[data-ready]').waitFor({timeout:160000});
    assert.equal(await page.locator('#showcase .sc-loading').isVisible(),false);
    assert.equal(await page.locator('#showcase canvas').evaluate(c=>getComputedStyle(c).opacity),'1');
   }
   await capture(k,sel);await click(sel+' '+exit);
  }
  await design('materials');await capture('materials-menu');
  for(const key of ['style','floors','walls','doors','facing','soft']){
   await tool(key);await capture('finish-'+key,'#material-panel');await click('[data-material-close]');
  }
  await page.evaluate(()=>setView('2d'));
  assert.ok(await page.evaluate(v=>snap()===v,initial),'navigating changed design');
  assert.deepEqual(entries.filter(e=>e.overflow.length),[]);
  assert.deepEqual(errors,[]);passed=true;console.log('PASS',entries.length);
 }finally{
  if(app){if(!passed)await app.evaluate(({app})=>app.exit()).catch(()=>{});await app.close().catch(()=>{});}
  const unchanged=hash(source)===original;
  job.finish(passed&&unchanged);assert(unchanged);
 }
}
module.exports=main;
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
