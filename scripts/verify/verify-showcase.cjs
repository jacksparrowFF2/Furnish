'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),http=require('node:http'),crypto=require('node:crypto');
const {_electron}=require('playwright');
const root=path.resolve(__dirname,'../..'),{runtimeFiles}=require('../package-desktop.cjs'),Artifacts=require('../lib/test-artifacts.cjs');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
async function freePort(){const s=http.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function main(){
 if(!process.argv[2])throw Error('Expected a workspace file and optional quick, drag or full mode');
 const mode=process.argv[3]||'full';
 if(!['full','quick','drag'].includes(mode))throw Error('Unknown verification mode');
 const source=path.resolve(process.argv[2]),before=hash(source);
 const job=Artifacts.createRun({prefix:'showcase-'}),run=job.dir;let passed=false,desktop;
 console.log(run);
 const report={mode,sourceHash:before,errors:[],views:{}};
 try{
 const isolated=job.workspace('workspace',root,{directories:['src','styles','vendor','assets'],files:['index.html','manifest.webmanifest']});
 job.copy(source,'workspace/projects/workspace.furnish.json',{disposable:false});
 for(const name of runtimeFiles)job.copy(path.join(root,'scripts',name),path.join('workspace/scripts',name));
 const port=await freePort(),env={...process.env,FURNISH_DESKTOP_ROOT:isolated,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(port),FURNISH_MCP_DISABLE:'1'};
 delete env.ELECTRON_RUN_AS_NODE;
 desktop=await _electron.launch({executablePath:require('../launch-desktop.cjs').desktopExecutable(root),env,timeout:60000});
 const page=await desktop.firstWindow();page.setDefaultTimeout(60000);
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('console',m=>{if(/WebGLProgram|Shader Error|INVALID_OPERATION|Furnish GTAO:/.test(m.text()))report.errors.push(m.text().slice(0,350));});
 await page.waitForURL('http://127.0.0.1:'+port+'/');
 await page.waitForFunction(()=>typeof repositoryBooting!=='undefined'&&!repositoryBooting&&!!window.FurnishRepository);
 await page.locator('#repository-loading').waitFor({state:'hidden'});
 const start=Date.now();
 report.count=await page.evaluate(async()=>{
  if(FurnishElectricalUI.active())FurnishElectricalUI.setMode('furniture');
  drawer('lib',false);drawer('panel',false);select(null);
  await setView('3d');await View3D.automationReady();return state.furniture.length;
 });
 report.enterMs=Date.now()-start;console.log(report.count,report.enterMs);
 const snap=async name=>{
  await page.waitForTimeout(850);
  await page.screenshot({path:path.join(run,name+'.png')});
  report.views[name]=await desktop.evaluate(({app})=>app.getAppMetrics().map(p=>[p.type,p.memory.workingSetSize]));
  console.log(name);
 };
 await page.waitForFunction(()=>View3D.indoorDaylightStatus()?.state!=='preparing',null,{timeout:120000});
 report.daylight=await page.evaluate(()=>View3D.indoorDaylightStatus()?.state);
 await snap('whole');
 async function gesture(selector,point){
  const b=await page.locator(selector).first().boundingBox(),x=point?.x??b.x+b.width*.52,y=point?.y??b.y+b.height*.46;
  const samples=await page.evaluateHandle(()=>{const a=[];let end=false;function f(t){a.push(t);if(!end)requestAnimationFrame(f);}requestAnimationFrame(f);return ()=>{end=true;return a.slice(1).map((t,i)=>t-a[i]);};});
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+100,y+30,{steps:30});await page.mouse.up();
  try{return await samples.evaluate(fn=>fn());}finally{await samples.dispose();}
 }
 report.orbit=await gesture('#view3d canvas');
 if(mode!=='quick'){
  const item=await page.evaluate(async()=>{
   const f=state.furniture.find(f=>f.type.startsWith('armchair')&&!furnitureLocked(f));
   if(!f)return null;
   const {id,cx:x,cy:y}=f;
   await View3D.automationCamera({mode:'orbit',position:{x,y:y+5,z:2450},target:{x,y,z:0},horizontalFov:55});
   selectIds([id]);ui.sceneMove=true;View3D.sync();renderFab();
   return {id,x,y,point:View3D.furnitureScreenPoint(f)};
  });
  if(item?.point){
   await page.waitForTimeout(450);
   await snap('drag-target');
   for(const [dx,dy] of [[40,55],[0,-75],[-45,60],[90,15]]){
    const point={x:item.point.x+dx,y:item.point.y+dy};
    const clear=await page.evaluate(p=>document.elementFromPoint(p.x,p.y)===document.querySelector('#view3d canvas'),point);
    if(!clear)continue;
    report.drag=await gesture('#view3d canvas',point);
    report.moved=await page.evaluate(({id,x,y})=>{
     const f=getF(id),moved=f.cx!==x||f.cy!==y;
     if(moved)undo();
     return moved;
    },item);
    if(report.moved)break;
   }
   await page.evaluate(()=>{select(null);ui.sceneMove=false;View3D.sync();renderFab();});
   console.log('drag',report.moved);assert.ok(report.moved,'Selected armchair did not move');
  }
 }
 const views={living:[9530,5320,7600,3800],bed:[6380,4550,4650,3160],kitchen:[8160,8680,6850,9630],bath:[6160,6940,4580,7740],laundry:[9560,1720,7060,1600],night:[9530,5320,7600,3800]};
 const pose=([x,y,a,b])=>({mode:'orbit',position:{x,y,z:1470},target:{x:a,y:b,z:810},horizontalFov:78});
 if(mode==='full')for(const [name,v] of Object.entries(views)){
  await page.evaluate(async({camera,night})=>{
   await View3D.automationCamera(camera);
   if(night)mutate(()=>{state.scene3d=FurnishDesign.patchSceneSettings(state.scene3d,{hour:21,night:true,lamps:true});},{sceneFirst:true});
   if(!night)await View3D.automationReady();
  },{camera:pose(v),night:name==='night'});
  if(name==='night')await page.waitForTimeout(15000);
  else await page.waitForFunction(()=>View3D.indoorDaylightStatus()?.state!=='preparing',null,{timeout:120000});
  await snap(name);
  if(await page.locator('#viewport-preset').count()){
   for(const preset of ['high','custom']){
    await page.locator('#viewport-preset').evaluate((el,preset)=>{el.value=preset;el.dispatchEvent(new Event('change'));},preset);
    if(preset==='high')await snap(name+'-high');
   }
  }
 }
 {
  if(mode==='full'){
   await page.evaluate(async()=>{await View3D.automationCamera({preset:'iso'});});
  }
  const prior=await page.evaluate(()=>JSON.stringify(state));
  const camera=await page.evaluate(()=>View3D.automationCamera());
  page.on('dialog',async dialog=>{console.error(dialog.message());await dialog.dismiss();});
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,250));});
  const t=Date.now();
  await page.click('#vShowcase');
  await page.waitForSelector('#showcase[data-ready=model]',{timeout:25000});
  report.modelMs=Date.now()-t;
  await snap('model');
  const pixels=()=>page.locator('#showcase canvas').evaluate(c=>c.toDataURL());
  const still=await pixels();
  report.modelOrbit=await gesture('#showcase canvas');
  await snap('rotated');
  report.rotated=still!==await pixels();console.log('rotated',report.rotated);
  assert.ok(report.rotated);
  await page.click('#showcase [data-action=fit]');
  for(const name of ['grey','white','shell']){
   await page.click('[data-sc='+name+']');
   await page.waitForSelector('#showcase[data-ready='+name+']');
   await snap(name);
  }
  for(const [field,value] of Object.entries({labels:'area',quality:'high',bg:'slate',walls:'auto',lens:'perspective'}))await page.selectOption('#showcase [name='+field+']',value);
  await snap('labels');
  await page.click('#showcase summary');await page.uncheck('#showcase input[value=furniture]');
  await page.click('#showcase [data-action=top]');await snap('hidden');
  await page.keyboard.press('Escape');await page.waitForSelector('#showcase',{state:'detached'});
  await snap('return');
  await page.click('#vTour');
  await page.waitForSelector('#showcase[data-ready=model]');
  await page.uncheck('[data-ease]');await page.click('[data-next="1"]');
  await snap('tour');
  await page.keyboard.press('Escape');await page.waitForSelector('#showcase',{state:'detached'});
  await page.click('#vSite');await snap('site-book');
  await page.click('.site-dialog [data-view=""]');await page.waitForSelector('#showcase[data-ready=model]');
  await snap('services');await page.keyboard.press('Escape');
  await page.waitForSelector('#showcase',{state:'detached'});
  assert.deepEqual(await page.evaluate(()=>View3D.automationCamera()),camera);
  assert.ok(prior===await page.evaluate(()=>JSON.stringify(state)),'View changed saved design');
 }
 assert.deepEqual(report.errors,[]);passed=true;
 }finally{
  if(desktop)await desktop.close();
  report.passed=passed;
  fs.writeFileSync(path.join(run,'results.json'),JSON.stringify(report,null,2));
  job.finish(passed);assert.equal(hash(source),before);
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
