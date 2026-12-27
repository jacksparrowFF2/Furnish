'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const http=require('node:http'),path=require('node:path'),vm=require('node:vm');
const {pathToFileURL}=require('node:url');
const {_electron}=require('playwright');
const A=require('../scripts/lib/test-artifacts.cjs'),root=path.resolve(__dirname,'..');
const {runtimeFiles}=require('../scripts/package-desktop.cjs');
const C=require('../src/core/repository-core.js'),P=require('../src/core/project-core.js');
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function main(){
 const job=A.createRun({parent:path.join(root,'verification.noindex/desktop-verification'),prefix:'interactive-demo-'}),run=job.dir;
 let app,releaseSave,passed=false;
 try{
  const dir=job.discard('workspace');
  for(const name of ['index.html','manifest.webmanifest','LICENSE','assets','src','styles','templates','vendor'])job.copy(path.join(root,name),path.join('workspace',name));
  for(const name of runtimeFiles)job.copy(path.join(root,'scripts',name),path.join('workspace/scripts',name));
  const project=P.unpack(require('./fixtures/cabinet-opening-3d-project.json'));
  const planId=project.planId,work=project.current,name='当前演示方案',history='另一套布置的说明';
  const designs=[{id:'active',planId,name,editable:true,ts:1,work},{id:'history',planId,name:history,editable:true,ts:2,work}];
  const workspace=path.join(dir,'projects/workspace.furnish.json');
  fs.mkdirSync(path.dirname(workspace),{recursive:true});
  fs.writeFileSync(workspace,C.text({v:123,planId,work:{[planId]:work},customPlans:[work.architecture.draft],custom:[],designs,activeDesigns:{[planId]:'active'}}));
  const original=sha(workspace),saveGate=new Promise(resolve=>{releaseSave=resolve;});
  const server=http.createServer();
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  const env={...process.env,FURNISH_DESKTOP_ROOT:dir,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(port),FURNISH_MCP_DISABLE:'1'};
  delete env.ELECTRON_RUN_AS_NODE;
  app=await _electron.launch({executablePath:require('../scripts/launch-desktop.cjs').desktopExecutable(root),env,timeout:60000});
  const page=await app.firstWindow();
  page.setDefaultTimeout(45000);
  await page.waitForFunction(()=>typeof repositoryBooting!=='undefined'&&!repositoryBooting&&!!window.FurnishRepository);
  const url=new URL('/api/furnish/interactive-demo',page.url());
  const headers={'Content-Type':'application/json','X-Furnish-Request':'interactive-demo-v1'};
  assert.equal((await fetch(url,{method:'POST',headers:{...headers,Origin:'https://example.com'},body:'{}'})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers,body:'{}'})).status,400);
  await page.route('**/api/furnish/workspace',async route=>{
   if(route.request().method()==='PUT')await saveGate;
   await route.continue();
  });
  const edited=await page.evaluate(()=>{
   const f=state.furniture[0],color='#265781';
   mutate(()=>{f.color=color;});
   return {id:f.id,color,count:state.furniture.length,undo:undoStack.length,work:snap()};
  });
  await page.locator('[data-project-stage="delivery"]').click();
  const menu=page.locator('#fileMenu>summary');
  const button=page.getByRole('button',{name:'导出交互式演示',exact:true});
  await page.route('**/api/furnish/interactive-demo',route=>route.fulfill({
   status:500,json:{error:'打包失败测试'}
  }),{times:1});
  await menu.click();
  await button.click();
  await page.locator('#toast').filter({hasText:'打包失败测试'}).waitFor();
  assert.equal(await page.locator('#file-demo').isEnabled(),true);
  const zipFile=path.join(run,'desktop-demo.zip');
  await app.evaluate(({BrowserWindow},file)=>{
   globalThis.demoDownload=new Promise(resolve=>{
    const session=BrowserWindow.getAllWindows()[0].webContents.session;
    const timer=setTimeout(()=>{session.removeListener('will-download',save);resolve(null);},45000);
    function save(_event,item){
     item.setSavePath(file);
     item.once('done',(_e,state)=>{clearTimeout(timer);resolve({state,name:item.getFilename()});});
    }
    session.once('will-download',save);
   });
  },zipFile);
  await menu.click();
  await button.waitFor();
  await page.screenshot({path:path.join(run,'desktop-menu.png'),animations:'disabled'});
  await button.click();
  assert.deepEqual(await app.evaluate(()=>globalThis.demoDownload),{state:'completed',name:name+' · 交互式演示.zip'});
  assert.equal(sha(workspace),original,'export must work before the independently queued save');
  assert.equal(await page.evaluate(()=>snap()),edited.work);
  assert.equal(await page.evaluate(()=>undoStack.length),edited.undo);

  const extracted=job.discard('extracted');
  const {extract}=await import('@electron-internal/extract-zip');
  await extract(zipFile,{dir:extracted});
  const viewer=path.join(extracted,'Furnish-demo'),source=fs.readFileSync(path.join(viewer,'demo-data.js'),'utf8');
  const scene=vm.runInNewContext(source+'\nFurnishDemo');
  assert.equal(scene.title,name);
  assert.equal(scene.work.furniture.length,edited.count);
  assert.equal(scene.work.furniture.find(f=>f.id===edited.id).color,edited.color);
  assert.ok(!source.includes(history));
  assert.equal(fs.existsSync(path.join(viewer,'src/app.js')),false);

  const opened=app.waitForEvent('window');
  await app.evaluate(async({BrowserWindow},url)=>{
   globalThis.demoWindow=new BrowserWindow({width:1440,height:900,show:false,webPreferences:{backgroundThrottling:false,sandbox:true,contextIsolation:true,nodeIntegration:false}});
   await globalThis.demoWindow.loadURL(url);
  },pathToFileURL(path.join(viewer,'index.html')).href);
  const demo=await opened;
  await demo.waitForFunction(()=>document.querySelector('#view3d-loading')?.hidden||document.body.innerText.includes('无法打开演示'),null,{timeout:60000});
  assert.equal(await demo.locator('#view3d-loading').isVisible(),false,await demo.locator('#view3d-loading').innerText());
  await demo.locator('#demo-toolbar').waitFor();
  assert.equal(await demo.locator('#demo-title').textContent(),name);
  assert.equal(await demo.evaluate(()=>furnitureRenderErrors.size),0);
  assert.equal(await demo.locator('form,input,[contenteditable]').count(),0);
  await demo.locator('#stage.animating').waitFor({state:'detached'});
  await demo.locator('#view3d').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  await demo.screenshot({path:path.join(run,'offline-demo.png')});
  await app.evaluate(()=>globalThis.demoWindow.close());
  releaseSave();
  await page.evaluate(()=>FurnishRepository.flush());
  assert.notEqual(sha(workspace),original,'normal auto-save still commits the pending edit');
  passed=true;
  console.log('PASS native ZIP export, pending edit snapshot, no export-side save or undo, and offline read-only viewer: '+run);
 }finally{
  releaseSave?.();
  if(app){await app.evaluate(()=>globalThis.demoWindow?.close()).catch(()=>{});await app.close();}
  job.finish(passed);
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
