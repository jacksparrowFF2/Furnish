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
async function walk(page,job,mode,copy,download){
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('dialog',dialog=>dialog.accept());
 await ready(page);
 assert.equal(await page.locator('[data-project-stage]').count(),5);
 const untouched=await page.evaluate(()=>FurnishRepositoryCore.text(store));
 await stage(page,'source');
 assert.equal(await page.evaluate(()=>FurnishRepositoryCore.text(store)),untouched,'navigation writes no design state');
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
 await action(page,'design-canvas');
 await stage(page,'delivery');
 await page.screenshot({path:path.join(job.dir,mode+'-delivery.png')});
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
 await stage(page,'design');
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
}
async function main(){
 const job=createRun({parent:path.join(root,'verification.noindex/project-flow'),prefix:'verification-'});
 let desktop,browser,passed=false;
 try{
  const workspace=job.workspace('workspace',root,{privateProjects:false,files:['index.html','manifest.webmanifest']});
  const copy=job.copy(legacy,'legacy-input.furnish.json',{disposable:false});
  const port=await freePort();
  const env={...process.env,FURNISH_DESKTOP_ROOT:workspace,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(port),FURNISH_MCP_DISABLE:'1'};
  delete env.ELECTRON_RUN_AS_NODE;
  desktop=await _electron.launch({executablePath:desktopExecutable(root),env,timeout:60000});
  const page=await desktop.firstWindow();
  await page.waitForURL(`http://127.0.0.1:${port}/`);
  await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1440,960));
  await walk(page,job,'desktop',copy,async(file,click)=>{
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
  await walk(offline,job,'file',copy,async(file,click)=>{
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
