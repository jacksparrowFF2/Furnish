/* Desktop and offline acceptance of the first project workflow integration. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {_electron,chromium}=require('playwright');
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const {desktopExecutable}=require('../scripts/launch-desktop.cjs');
const root=path.resolve(__dirname,'..');
const legacy=path.join(root,'tests/fixtures/beam-heights-project.json');
function drawing(){
 const corners=[[0,0],[6400,0],[6400,4500],[0,4500]];
 const lines=corners.flatMap(([x,y],i)=>{
  const [a,b]=corners[(i+1)%corners.length];
  return [0,'LINE',8,'隔墙',10,x,20,y,11,a,21,b];
 });
 return [0,'SECTION',2,'ENTITIES',...lines,0,'ENDSEC',0,'EOF',''].join('\n');
}
async function freePort(){
 const server=http.createServer();
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const port=server.address().port;
 await new Promise(resolve=>server.close(resolve));
 return port;
}
async function stage(page,id){
 const button=page.locator(`[data-project-stage="${id}"]`);
 if(await button.getAttribute('aria-expanded')!=='true')await button.click();
}
const action=(page,id)=>page.locator(`[data-project-action="${id}"]`).click();
async function ready(page){
 await page.waitForFunction(()=>!repositoryBooting);
 await page.locator('#repository-loading').waitFor({state:'hidden'});
}
async function walk(page,job,mode,copy,surveyCopy,download){
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('dialog',dialog=>dialog.accept());
 await ready(page);
 assert.equal(await page.locator('[data-project-stage]').count(),5);
 assert.equal(await page.locator('#projectWorkspace,#tgSpace,#planBtn').count(),0);
 assert.ok(await page.locator('#fileMenu').isHidden());
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-workflow-header.png')});
 const untouched=await page.evaluate(()=>FurnishRepositoryCore.text(store));
 await stage(page,'source');
 assert.equal(await page.evaluate(()=>FurnishRepositoryCore.text(store)),untouched,'navigation writes no design state');
 await action(page,'source-library');
 await page.locator('#gallery').waitFor({state:'visible'});
 assert.equal(await page.locator('#gallery-new,#gallery-import').count(),0);
 await page.keyboard.press('Escape');
 assert.ok(await page.locator('[data-project-action="source-library"]').evaluate(el=>el===document.activeElement));
 await action(page,'source-files');
 assert.ok(await page.locator('#pr-export').isVisible());
 await page.keyboard.press('Escape');
 await action(page,'source-new');
 await page.locator('#trace-name').fill('工作流 DXF 验收');
 await page.locator('#trace-dxf-file').setInputFiles({name:'workflow-test.dxf',mimeType:'application/dxf',buffer:Buffer.from(drawing())});
 await page.locator('#dxf-unit').selectOption('1');
 await page.getByRole('button',{name:'导入校验后的户型',exact:true}).click();
 await page.locator('#trace-finish').click();
 await page.locator('.trace-overlay').waitFor({state:'hidden'});
 assert.equal(await page.locator('[data-project-stage="survey"]').getAttribute('aria-current'),'step');
 assert.equal(await page.evaluate(()=>state.architecture.draft.source),'dxf');
 assert.equal(await page.evaluate(()=>ROOMS.filter(r=>r.counted!==false).length),1);
 await action(page,'survey-rooms');
 await page.locator('[data-room-use]').first().selectOption('living');
 await page.getByRole('button',{name:'保存房间设置',exact:true}).click();
 await stage(page,'changes');
 await action(page,'changes-edit');
 await page.locator('#trace-confirm').click();
 await page.locator('#trace-finish').click();
 await page.locator('.trace-overlay').waitFor({state:'hidden'});
 assert.ok(await page.evaluate(()=>state.architecture.phase==='design'&&!!state.architecture.baseline));
 await stage(page,'design');
 assert.equal(await page.locator('[data-project-action="survey-beam"]').count(),0);
 await action(page,'design-space');
 assert.ok(await page.locator('[data-space-filter]').first().isVisible());
 await stage(page,'delivery');
 assert.ok(await page.locator('#project-stage-actions #fileMenu > summary').isVisible());
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-delivery.png')});
 await action(page,'delivery-draw');
 const output=path.join(job.dir,mode+'-drawings.html');
 await download(output,()=>page.getByRole('button',{name:'下载打印图册',exact:true}).click());
 const html=fs.readFileSync(output,'utf8');
 assert.match(html,/工作流 DXF 验收/);
 assert.match(html,/PL-01/);
 assert.match(html,/PL-10/);
 console.log('PASS '+mode+' DXF → survey → original structure → printable drawings');

 await stage(page,'source');
 const chooser=page.waitForEvent('filechooser');
 await action(page,'source-import');
 await (await chooser).setFiles(copy);
 await page.getByRole('button',{name:'导入并打开',exact:true}).click();
 await page.locator('#dlg').waitFor({state:'hidden'});
 assert.equal(await page.locator('[data-project-stage="design"]').getAttribute('aria-current'),'step');
 const existing=await page.evaluate(()=>({id:PLAN.id,count:PLANS.length}));
 await stage(page,'source');
 const restoreChooser=page.waitForEvent('filechooser');
 await action(page,'source-import');
 await (await restoreChooser).setFiles(copy);
 await page.locator('#import-restore-existing').check();
 await page.getByRole('button',{name:'导入并打开',exact:true}).click();
 await page.locator('#dlg').waitFor({state:'hidden'});
 assert.deepEqual(await page.evaluate(()=>({id:PLAN.id,count:PLANS.length})),existing,'explicit restore retains the compatible project identity');
 const beam=await page.evaluate(()=>state.architecture.draft.beams[0].id);
 assert.ok(await page.evaluate(id=>{
  const b=state.architecture.draft.beams.find(b=>b.id===id);
  return !('bottomHeight' in b)&&FurnishDraft.beamVertical(b,FurnishProject.ceilingHeight(state)).assumed;
 },beam),'legacy unknown beam remains unknown after opening');
 await page.locator('[data-view="3d"]').click();
 await page.waitForFunction(()=>is3D()&&!switching&&document.querySelector('#stage').classList.contains('is3d'),null,{timeout:120000});
 await page.evaluate(async()=>{
  selectIds(['side']);
  const c=await View3D.automationCamera();
  await View3D.automationCamera({mode:'orbit',position:{x:c.position.x+700,y:c.position.y-500,z:c.position.z},target:c.target,focusIds:['side']});
 });
 const camera=()=>page.evaluate(async()=>({camera:await View3D.automationCamera(),selection:ui.sel,lens:FurnishNavigation.cameraFov(),calibration:FurnishNavigation.cameraCalibration()}));
 const before=await camera();
 const layout=await page.evaluate(()=>({baseline:state.architecture.baseline,furniture:state.furniture,version:FurnishProject.formatVersion([state],store.custom)}));
 await stage(page,'survey');
 await action(page,'survey-beam');
 await page.locator('#beam-review-bottom').fill('1850');
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();
 assert.match(await page.locator('#beam-review-error').innerText(),/同时录入/);
 await page.getByRole('button',{name:'返回原机位',exact:true}).click();
 assert.deepEqual(await camera(),before,'discarded entry returns with original 3D context');
 await action(page,'survey-beam');
 assert.equal(await page.locator('#beam-review-bottom').inputValue(),'');
 await page.locator('#beam-review-bottom').fill('1850');
 await page.locator('#beam-review-top').fill('2200');
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();
 assert.match(await page.locator('#beam-review-status').innerText(),/已应用/,await page.locator('#beam-review-error').innerText());
 await page.screenshot({path:path.join(job.dir,mode+'-beam-review.png')});
 await page.getByRole('button',{name:'返回原机位',exact:true}).click();
 await page.waitForFunction(()=>$('#vRestoreWalls').hidden===false);
 const after=await camera();
 const checkPoint=(a,b)=>['x','y','z'].forEach(axis=>assert.ok(Math.abs(a[axis]-b[axis])<1e-6));
 checkPoint(before.camera.position,after.camera.position);
 checkPoint(before.camera.target,after.camera.target);
 for(const key of ['mode','horizontalFov','verticalFov','focusIds','temporaryFocusClipping'])assert.deepEqual(after.camera[key],before.camera[key],key);
 for(const key of ['selection','lens','calibration'])assert.deepEqual(after[key],before[key],key);
 const persisted=()=>page.evaluate(id=>FurnishDraft.beamVertical(PLAN.beams.find(b=>b.id===id),FurnishProject.ceilingHeight(state)),beam);
 assert.equal((await persisted()).bottom,1850);
 assert.deepEqual(await page.evaluate(()=>({baseline:state.architecture.baseline,furniture:state.furniture,version:FurnishProject.formatVersion([state],store.custom)})),layout);
 await page.screenshot({path:path.join(job.dir,mode+'-original-view.png')});
 await page.locator('#undo').click();assert.equal((await persisted()).assumed,true);
 await page.locator('#redo').click();assert.equal((await persisted()).bottom,1850);
 assert.equal(await page.evaluate(()=>saveNow()),true);
 await page.reload();await ready(page);
 assert.equal((await persisted()).bottom,1850);
 assert.deepEqual(errors,[]);
 console.log('PASS '+mode+' legacy project → 3D beam review → same pose and selection → undo, redo and reload');
 await walkSurvey(page,job,mode,surveyCopy);
}
function surveyFixture(job){
 const source=JSON.parse(fs.readFileSync(legacy,'utf8'));
 const work=source.payload.current;
 work.rooms.room1.use='unassigned';
 work.architecture.draft.openings.push(
  {id:'review-window',name:'待测窗',wall:'wall1',kind:'window',t:.55,length:1200,side:1,entry:false,sill:900,head:2400,review:'window-height'},
  {id:'review-door',name:'待确认门',wall:'wall0',kind:'door',t:.5,length:900,side:1,entry:true,review:'door-gap'}
 );
 const project=require('../src/core/project-core.js');
 const copy={...project.pack(source.payload),version:source.version};
 assert.equal(project.unpack(copy).current.architecture.draft.openings.length,2);
 const file=path.join(job.dir,'legacy-survey-copy.furnish.json');
 fs.writeFileSync(file,JSON.stringify(copy));
 work.architecture.phase='design';
 work.architecture.baseline=structuredClone(work.architecture.draft);
 const locked=path.join(job.dir,'legacy-locked-survey-copy.furnish.json');
 fs.writeFileSync(locked,JSON.stringify({...project.pack(source.payload),version:source.version}));
 return {file,locked};
}
async function walkSurvey(page,job,mode,{file,locked}){
 const item=(kind,id)=>page.locator(`[data-survey-item][data-kind="${kind}"][data-object-id="${id}"]`);
 const list=async()=>{
  await stage(page,'survey');await action(page,'survey-list');
  await page.locator('#survey-review-list').waitFor({state:'visible'});
 };
 const returned=async()=>page.locator('#survey-review-list').waitFor({state:'visible'});
 const close=()=>page.locator('#dlgClose').click();
 const load=async file=>{
  await stage(page,'source');
  const chooser=page.waitForEvent('filechooser');
  await action(page,'source-import');
  await (await chooser).setFiles(file);
  await page.getByRole('button',{name:'导入并打开',exact:true}).click();
  await page.locator('#dlg').waitFor({state:'hidden'});
 };
 await load(file);
 const version=await page.evaluate(()=>FurnishProject.formatVersion([state],store.custom));
 const before=await page.evaluate(()=>snap());
 await list();
 assert.equal(await page.locator('[data-survey-item]').count(),6);
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-survey-checklist.png')});
 await item('beam','beam-door').click();
 assert.equal(await page.locator('#beam-review-id').inputValue(),'beam-door');
 assert.equal(await page.locator('#beam-review-preview .survey-plan-highlight').count(),1);
 await page.locator('#beam-review-bottom').fill('1800');
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();
 assert.match(await page.locator('#beam-review-error').innerText(),/同时录入/);
 await page.getByRole('button',{name:'返回清单',exact:true}).click();
 await returned();
 assert.equal(await page.evaluate(()=>snap()),before);
 assert.ok(await item('beam','beam-door').evaluate(el=>el===document.activeElement));
 await item('beam','beam-door').click();
 await page.locator('#beam-review-bottom').fill('1850');
 await page.locator('#beam-review-top').fill('2200');
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();
 await returned();
 assert.equal(await item('beam','beam-door').count(),0);

 await item('opening','review-window').click();
 assert.equal(await page.locator('.trace-opening-review [data-o="review-window"][stroke="#ef5a24"]').count(),1);
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-survey-opening.png')});
 await page.locator('#op-sill').fill('947');
 await page.locator('#op-cancel').click();
 await returned();
 assert.equal(await item('opening','review-window').count(),1);
 assert.equal(await page.evaluate(()=>state.architecture.draft.openings[0].sill),900);
 await item('opening','review-window').click();
 await page.locator('#op-sill').fill('947');
 await page.locator('#op-apply').click();
 await returned();
 assert.equal(await item('opening','review-window').count(),0);
 assert.equal(await page.evaluate(()=>state.architecture.draft.openings[0].sill),947);

 await item('opening','review-door').click();
 await page.locator('#op-side').selectOption('-1');
 await page.locator('#op-apply').click();
 await returned();
 assert.equal(await item('opening','review-door').count(),0);
 assert.equal(await page.evaluate(()=>state.architecture.draft.openings[1].side),-1);

 await item('room','room1').click();
 assert.equal(await page.locator('.survey-location-preview .survey-plan-highlight').count(),1);
 assert.equal(await page.locator('[data-room-use]').count(),1);
 await page.locator('[data-room-use="room1"]').selectOption('living');
 await page.getByRole('button',{name:'返回清单',exact:true}).click();
 await returned();
 assert.equal(await item('room','room1').count(),1);
 await item('room','room1').click();
 await page.locator('[data-room-use="room1"]').selectOption('living');
 await page.getByRole('button',{name:'保存房间设置',exact:true}).click();
 await returned();
 assert.equal(await item('room','room1').count(),0);
 await close();
 await page.locator('#undo').click();await list();
 assert.equal(await item('room','room1').count(),1);
 await close();
 await page.locator('#redo').click();
 assert.equal(await page.evaluate(()=>saveNow()),true);
 await page.reload();await ready(page);await list();
 assert.deepEqual(await page.locator('[data-survey-item]').evaluateAll(rows=>rows.map(row=>row.dataset.objectId)),['beam-drawer','beam-lift']);
 assert.equal(await page.evaluate(()=>FurnishProject.formatVersion([state],store.custom)),version);
 await close();
 await load(locked);
 await list();
 assert.match(await item('opening','review-window').innerText(),/已锁定/);
 await item('opening','review-window').click();
 assert.ok(await page.locator('#op-sill').isDisabled());
 assert.ok(await page.locator('#op-apply').isDisabled());
 assert.equal(await page.locator('.trace-opening-review [data-o="review-window"][stroke="#ef5a24"]').count(),1);
 await page.keyboard.press('Escape');
 await returned();
 assert.equal(await item('opening','review-window').count(),1);
 await close();
 console.log('PASS '+mode+' survey checklist → exact beam, opening and room → apply, cancel, undo, redo and reload');
}
async function main(){
 const job=createRun({parent:path.join(root,'verification.noindex/project-flow'),prefix:'verification-'});
 let desktop,browser,passed=false;
 try{
  const workspace=job.workspace('workspace',root,{privateProjects:false,files:['index.html','manifest.webmanifest']});
  const copy=job.copy(legacy,'legacy-input.furnish.json',{disposable:false}),surveyCopy=surveyFixture(job);
  const port=await freePort();
  const env={...process.env,FURNISH_DESKTOP_ROOT:workspace,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(port),FURNISH_MCP_DISABLE:'1'};
  delete env.ELECTRON_RUN_AS_NODE;
  desktop=await _electron.launch({executablePath:desktopExecutable(root),env,timeout:60000});
  const page=await desktop.firstWindow();
  await page.waitForURL(`http://127.0.0.1:${port}/`);
  await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1440,960));
  await walk(page,job,'desktop',copy,surveyCopy,async(file,click)=>{
   await desktop.evaluate(({BrowserWindow},destination)=>{
    globalThis.testDownload=new Promise(resolve=>BrowserWindow.getAllWindows()[0].webContents.session.once('will-download',(_event,item)=>{
     item.setSavePath(destination);item.once('done',(_event,status)=>resolve(status));
    }));
   },file);
   await click();
   assert.equal(await desktop.evaluate(()=>globalThis.testDownload),'completed');
  });
  await desktop.close();desktop=null;
  browser=await chromium.launch({headless:true,channel:'chrome'});
  const offline=await browser.newPage({viewport:{width:1440,height:960},offline:true});
  await offline.goto(pathToFileURL(path.join(workspace,'index.html')).href);
  await walk(offline,job,'file',copy,surveyCopy,async(file,click)=>{
   const pending=offline.waitForEvent('download');
   await click();await (await pending).saveAs(file);
  });
  assert.equal(fs.readFileSync(copy,'utf8'),fs.readFileSync(legacy,'utf8'));
  passed=true;
 }finally{
  if(browser)await browser.close();
  if(desktop)await desktop.close();
  job.finish(passed);
  console.log('RESULTS '+job.dir);
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
