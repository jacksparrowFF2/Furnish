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
  job.copy(privateProject.file,'editor/projects/'+privateProject.name+'/project.json');
  job.copy(path.dirname(privateProject.manifest),'editor/projects/'+privateProject.name+'/assets/runtime');
  for(const reference of privateProject.references)job.copy(path.join(root,reference),'editor/'+reference);
  const mirror=projects.offline(dir);job.discard(mirror);

  const running=await start(dir,log);server=running.server;
  const {origin}=running;
  for(const privatePath of ['/projects/workspace.furnish.json','/projects/'+privateProject.name+'/project.json','/projects/'+privateProject.name+'/assets/runtime/manifest.json','/projects/'+privateProject.name+'/backups/private.json','/docs/validation/private.png','/.local/storage.json','.git/config']){
   assert.equal((await fetch(origin+'/'+privatePath.replace(/^\//,''))).status,403,privatePath);
  }
  assert.ok((await fetch(origin+'/api/furnish/project-models').then(r=>r.json())).some(project=>project.planId===plan));
  for(const reference of privateProject.references)assert.equal((await fetch(origin+'/'+reference)).status,200);
  checks.push('static storage rejected, model registration available');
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

  fs.copyFileSync(input,path.join(dir,'projects/workspace.furnish.json'));
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await boot(page,origin);
  assert.deepEqual(await page.evaluate(()=>({plan:PLAN.id,caseId:store.activeDesigns[PLAN.id]})),{plan,caseId});
  assert.ok(await page.evaluate(name=>globalThis[name]?.format===1,privateModel.name));
  await page.evaluate(()=>setView('3d'));
  assert.equal(await page.evaluate(()=>is3D()),true);
  const bad=await page.evaluate(()=>state.furniture.flatMap(f=>furnitureError(f)?[[f.type,furnitureError(f)]]:[]));
  assert.deepEqual(bad,[]);
  await page.screenshot({path:path.join(job.dir,'private-3d.png')});
  await page.evaluate(()=>setView('2d'));
  const history='/api/furnish/case-history/'+[plan,caseId].map(encodeURIComponent).join('/');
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
  checks.push('1601 active case opens without 3D model errors, edits save, and earlier case restores');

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
