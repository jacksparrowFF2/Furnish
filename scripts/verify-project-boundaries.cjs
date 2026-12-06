'use strict';

/* Run the current editor against a copy of the configured private workspace. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const {createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const artifacts=require('./lib/test-artifacts.cjs');
const chrome=require('./lib/browser-verification.cjs');
const {freePort}=require('./lib/electron-diagnostics.cjs');
const projects=require('./project-models.cjs');
const repository=require('./workspace-files.cjs');
const root=chrome.projectRoot;
const checksum=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function start(dir,log){
 const port=await freePort(),origin='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['scripts/serve.cjs'],{cwd:dir,env:{...process.env,FURNISH_PORT:String(port)},stdio:['ignore',log,log]});
 try{
  for(let i=0;i<200;i++){
   try{if((await fetch(origin+'/api/furnish/server')).ok)return {server,origin};}catch{}
   if(server.exitCode!==null)throw Error('Isolated service stopped');
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('Isolated service did not start');
 }catch(error){server.kill();throw error;}
}
async function boot(page,url){
 await page.goto(url);
 await page.waitForFunction(()=>typeof repositoryBooting==='boolean'&&!repositoryBooting,{},{timeout:100000});
}
async function main(){
 const job=artifacts.createRun({prefix:'project-boundaries-'});
 const log=fs.openSync(path.join(job.dir,'server.log'),'w');
 console.log('Verification: '+job.dir);
 let browser,server,passed=false;
 const checks=[];
 try{
  const official=repository.create(root),input=official.info({inspect:false}).file,hash=checksum(input),read=official.read();
  const plan=read.workspace.planId,caseId=read.workspace.activeDesigns[plan];
  const privateProject=projects.registered(root).find(project=>project.planId===plan);
  assert.ok(privateProject&&caseId,'Open a registered private project with an active case before verification');
  const privateModel=privateProject.assets.find(asset=>asset.name==='FurnishPanelBullG12Asset');
  const dir=job.workspace('editor',root,{privateProjects:false});
  const location='external projects/'+privateProject.name,external=path.join(job.dir,location);
  job.copy(privateProject.file,location+'/project.json');
  job.copy(path.dirname(privateProject.manifest),location+'/assets/runtime');
  if(privateProject.lighting)job.copy(privateProject.lighting.file,location+'/assets/lighting.json');
  for(const reference of privateProject.references)job.copy(projects.localPath(privateProject,reference),location+'/'+reference.split('/').slice(2).join('/'));
  for(const name of ['cases','case-history'])if(fs.existsSync(path.join(privateProject.directory,name)))job.copy(path.join(privateProject.directory,name),location+'/'+name,{disposable:false});
  job.copy(input,location+'/workspace.furnish.json',{disposable:false});
  const publicFile=path.join(dir,'projects/workspace.furnish.json'),publicHash=checksum(publicFile);

  const running=await start(dir,log);server=running.server;
  const {origin}=running;
  for(const privatePath of ['/projects/workspace.furnish.json','/projects/'+privateProject.name+'/project.json','/projects/'+privateProject.name+'/assets/runtime/manifest.json','/projects/'+privateProject.name+'/backups/private.json','/docs/validation/private.png','/.local/storage.json','.git/config']){
   assert.equal((await fetch(origin+'/'+privatePath.replace(/^\//,''))).status,403,privatePath);
  }
  assert.deepEqual(await fetch(origin+'/api/furnish/project-models').then(r=>r.json()),[]);
  checks.push('static storage rejected, unregistered project invisible');
  browser=await chrome.loadPlaywright().chromium.launch(chrome.configuration().launchOptions);
  const publicContext=await browser.newContext(),publicPage=await publicContext.newPage(),meshRequests=[];
  publicPage.on('request',req=>{if(req.url().includes('/assets/runtime/'))meshRequests.push(req.url());});
  await boot(publicPage,origin);
  await publicPage.evaluate(()=>setView('3d'));
  assert.equal(await publicPage.evaluate(()=>is3D()),true);
  assert.deepEqual(meshRequests,[]);
  assert.equal(await publicPage.evaluate(()=>new Set(libAll().flatMap(group=>group.items.map(item=>item[0]))).size),52);
  await publicContext.close();
  checks.push('ordinary workspace opens and renders with stock catalog and zero project mesh requests');

  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error'&&message.text().includes('Error:'))errors.push(message.text());});
  await boot(page,origin);
  const initial=await fetch(origin+'/api/furnish/workspace').then(r=>r.json());
  await page.locator('[data-project-stage="source"]').click();
  await page.locator('[data-project-action="source-directory"]').click();
  await page.locator('#project-directory').fill(external);
  await page.getByRole('button',{name:'登记并打开',exact:true}).click();
  await page.waitForFunction(plan=>!repositoryBooting&&(PLAN.id===plan||document.querySelector('#project-open-status')?.textContent),plan,{timeout:60000});
  const openError=await page.locator('#project-open-status').textContent({timeout:500}).catch(()=>null);
  assert.ok(!openError,openError);
  assert.ok(!fs.existsSync(path.join(dir,'projects',privateProject.name)));
  assert.ok((await fetch(origin+'/api/furnish/project-models').then(r=>r.json())).some(project=>project.planId===plan&&!!project.lighting));
  for(const reference of privateProject.references){
   const response=await fetch(origin+'/'+reference);
   assert.equal(response.status,200);
   assert.ok(Buffer.from(await response.arrayBuffer()).equals(fs.readFileSync(projects.localPath(privateProject,reference))));
  }
  const stale=await fetch(origin+'/api/furnish/workspace',{method:'PUT',headers:{
   'Content-Type':'application/json','X-Furnish-Request':'workspace-v1','X-Furnish-Workspace':encodeURIComponent(initial.storage.file)
  },body:JSON.stringify({workspace:initial.workspace,baseRevision:initial.revision})});
  assert.equal(stale.status,409);
  assert.equal(checksum(publicFile),publicHash);
  checks.push('external directory registered and opened through the UI, old workspace and unlisted files protected');
  const mirror=projects.offline(dir);job.discard(mirror);
  job.discard(path.join(external,'assets/lighting.offline.js'));
  assert.deepEqual(await page.evaluate(()=>({plan:PLAN.id,caseId:store.activeDesigns[PLAN.id]})),{plan,caseId});
  assert.ok(await page.evaluate(name=>globalThis[name]?.format===1,privateModel.name));
  assert.equal(await page.evaluate(()=>FurnishStyles.architecturalPaint(PLAN)),privateProject.lighting?.data.paint);
  await page.evaluate(()=>setView('3d'));
  assert.equal(await page.evaluate(()=>is3D()),true,errors.join('\n'));
  const bad=await page.evaluate(()=>state.furniture.flatMap(f=>furnitureError(f)?[[f.type,furnitureError(f)]]:[]));
  assert.deepEqual(bad,[]);
  await page.screenshot({path:path.join(job.dir,'private-3d.png')});
  await page.evaluate(()=>setView('2d'));
  const history='/api/furnish/case-history/'+[plan,caseId].map(encodeURIComponent).join('/');
  const records=await fetch(origin+history).then(r=>r.json());
  assert.ok(records.length,'existing external case history is readable');
  const baseline=await page.evaluate(({plan,caseId})=>FurnishRepository.saveCaseVersion(plan,caseId),{plan,caseId});
  assert.ok(baseline.id);
  const furniture=await page.evaluate(()=>{
   const f=state.furniture.find(f=>!furnitureLocked(f)&&f.type==='sofa')??state.furniture.find(f=>!furnitureLocked(f));
   const saved={id:f.id,name:f.name};
   mutate(()=>{f.name='隔离验收记录';});
   return saved;
  });
  await page.evaluate(()=>FurnishRepository.flush());
  await page.reload();await page.waitForFunction(()=>!repositoryBooting,{},{timeout:100000});
  assert.equal(await page.evaluate(id=>getF(id).name,furniture.id),'隔离验收记录');
  const restored=await fetch(origin+history+'/'+baseline.id).then(r=>r.json());
  await page.evaluate(value=>FurnishDesignUI.previewRecovery(value),restored);
  await page.getByRole('button',{name:'恢复此方案',exact:true}).click();
  await page.evaluate(()=>FurnishRepository.flush());
  assert.equal(repository.create(dir).read().workspace.work[plan].furniture.find(f=>f.id===furniture.id).name,furniture.name);
  assert.deepEqual(errors,[]);
  await context.close();
  checks.push('external project lighting, private meshes, reference images and existing histories keep working');

  const offline=await browser.newContext({offline:true}),offlinePage=await offline.newPage();
  const original=read.workspace.work[plan],draft=structuredClone(original.architecture.draft);
  delete draft.sourceDXF;
  const floor=require('../src/core/floorplan-core.js').build(draft),seed=require('../src/core/work-state.js').create({
   makeId:()=> 'isolated-item',colorFor:()=> '#ededed',materials:require('../src/data/catalog.js').materials
  }).fresh(floor);
  seed.furniture=original.furniture.filter(f=>f.type==='panel_bull_g12').slice(0,1);
  assert.ok(seed.furniture.length,'private case has a model in the manifest');
  const core=require('../src/core/repository-core.js');
  const cached=core.validate({v:read.workspace.v,planId:plan,work:{[plan]:seed},customPlans:[seed.architecture.draft],custom:[],designs:[],updatedAt:Date.now()});
  assert.ok(Buffer.byteLength(JSON.stringify(cached))<4e6,'offline seed fits localStorage');
  await offline.addInitScript(value=>localStorage.setItem('huxing-design-v'+value.v,JSON.stringify(value)),cached);
  await boot(offlinePage,pathToFileURL(path.join(dir,'index.html')).href);
  assert.equal(await offlinePage.evaluate(()=>PLAN.id),plan);
  assert.equal(await offlinePage.evaluate(()=>FurnishStyles.architecturalPaint(PLAN)),privateProject.lighting?.data.paint);
  assert.ok(await offlinePage.evaluate(name=>globalThis[name]?.format===1,privateModel.name));
  await offlinePage.evaluate(()=>setView('3d'));
  assert.equal(await offlinePage.evaluate(()=>is3D()),true);
  assert.equal(await offlinePage.evaluate(()=>furnitureError(state.furniture[0])),null);
  await offline.close();
  checks.push('direct offline opening loads the active project model');
  assert.equal(checksum(input),hash);
  checks.push('formal workspace byte-for-byte unchanged');
  passed=true;
 }catch(error){
  fs.writeFileSync(path.join(job.dir,'failure.json'),JSON.stringify({checks,error:error.stack},null,2));throw error;
 }finally{
  if(browser)await browser.close();
  if(server?.exitCode===null){const closed=once(server,'exit');server.kill();await closed;}
  fs.closeSync(log);
  fs.writeFileSync(path.join(job.dir,'results.json'),JSON.stringify({passed,checks},null,2)+'\n');
  job.finish(passed);
 }
 console.log('PASS '+checks.join(', '));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
