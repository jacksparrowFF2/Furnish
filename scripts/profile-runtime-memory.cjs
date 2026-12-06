/* Natural process-group RSS and macOS physical footprint, with no forced GC. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process'),{_electron}=require('playwright');
const root=path.resolve(__dirname,'..'),{freePort,snapshot}=require('./lib/electron-diagnostics.cjs');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function run(label,workspace,directory,source){
 const revision=label==='before'?(process.env.FURNISH_RUNTIME_BASELINE||'f076ba37'):null;
 const files=(process.env.FURNISH_RUNTIME_FILES||'scripts/server-runtime.cjs,scripts/serve.cjs').split(',');
 if(revision)for(const name of files)fs.writeFileSync(path.join(workspace,name),execFileSync('git',['show',revision+':'+name],{cwd:root,maxBuffer:20000000}));
 const codeHashes=Object.fromEntries(files.map(name=>[name,crypto.createHash('sha256').update(fs.readFileSync(path.join(workspace,name))).digest('hex')]));
 const env={...process.env,FURNISH_DESKTOP_ROOT:workspace,FURNISH_DESKTOP_PROFILE:path.join(directory,'profile'),FURNISH_PORT:String(await freePort()),FURNISH_MCP_DISABLE:'1'};delete env.ELECTRON_RUN_AS_NODE;
 const app=await _electron.launch({executablePath:require('./launch-desktop.cjs').desktopExecutable(root),env,timeout:60000}),records=[],errors=[],timeline=[];
 let peakTimer=null,peakPhase='starting';const peakIntervalMs=2000;
 function reading(stage,i){const rss=snapshot(app.process().pid),row={time:new Date().toISOString(),phase:peakPhase,rss};if(process.platform==='darwin'){const target=path.join(directory,stage+'-'+i+'-footprint.json');try{execFileSync('/usr/bin/footprint',['-f','bytes','--noCategories','-j',target,...rss.processes.map(x=>String(x.pid))],{stdio:'pipe',timeout:20000});const physical=JSON.parse(fs.readFileSync(target));row.physicalMiB=physical['total footprint']/1048576;row.physicalProcesses=physical.processes.map(x=>({pid:x.pid,name:x.name,bytes:x.footprint}));row.footprintErrors=physical.errors;}catch(e){row.physicalError=e.message;}}return row;}
 try{
  const page=await app.firstWindow();page.on('pageerror',e=>errors.push(e.message));
  const ready=()=>page.waitForFunction(()=>window.FurnishRepository&&typeof repositoryBooting!=='undefined'&&!repositoryBooting,null,{timeout:120000});
  await ready();
  await page.addInitScript(()=>localStorage.setItem('furnish-observation-v1','smooth'));await page.reload();await ready();
  async function sample(stage){
   const readings=[];
   for(let i=0;i<3;i++){
    const row=reading(stage,i);
    readings.push(row);if(i<2)await pause(1000);
   }
   const state=await page.evaluate(()=>({
    planId:PLAN.id,furniture:state.furniture.length,view:viewMode,
    viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,
    renderMode:FurnishProgressiveView.mode(),
    daylightState:View3D.indoorDaylightStatus()?.state
   }));
   records.push({stage,state,readings});console.log(label+' '+stage+' RSS '+Math.round(readings[1].rss.attributedRssMiB)+' MiB; footprint '+Math.round(readings[1].physicalMiB)+' MiB');
  }
  if(!process.argv.includes('--3d-only')){await pause(30000);await sample('2d-idle');}
  if(!process.argv.includes('--2d-only')){
   await page.evaluate(()=>setView('3d'));await page.waitForFunction(()=>viewMode==='3d'&&!switching);await pause(6000);await sample('3d-smooth');
   if(process.argv.includes('--peak')){peakPhase='switch-to-daylight';timeline.push(reading('timeline',0));peakTimer=setInterval(()=>timeline.push(reading('timeline',timeline.length)),peakIntervalMs);}
   await page.locator('#progressive-mode').selectOption('raster-daylight');
   await page.waitForFunction(()=>View3D.indoorDaylightStatus()?.state!=='preparing',null,{timeout:180000});
   await pause(6000);await sample('3d-daylight');if(peakTimer){clearInterval(peakTimer);peakTimer=null;}
   if(!process.argv.includes('--3d-only')){await page.evaluate(()=>setView('2d'));await pause(20000);await sample('return-2d');}
  }
  const unchanged=crypto.createHash('sha256').update(fs.readFileSync(source.source)).digest('hex')===source.sourceHash;
  const result={label,peakIntervalMs,maxSampledPhysicalMiB:timeline.length?Math.max(...timeline.map(x=>x.physicalMiB||0)):null,timeline,revision:revision||'working-tree',codeHashes,workspace,source,sourceUnchanged:unchanged,records,errors,forcedGC:false};fs.writeFileSync(path.join(directory,'runtime-memory.json'),JSON.stringify(result,null,2));await page.screenshot({path:path.join(directory,'final.png')});console.log(path.join(directory,'runtime-memory.json'));
  if(errors.length||!unchanged||process.platform==='darwin'&&[...timeline,...records.flatMap(r=>r.readings)].some(r=>!Number.isFinite(r.physicalMiB)||r.footprintErrors?.length))throw Error('Invalid run; inspect runtime-memory.json');
 }finally{if(peakTimer)clearInterval(peakTimer);await app.close();}
}
(async()=>{
 const A=require('./lib/test-artifacts.cjs'),job=A.createRun({parent:path.join(root,'verification.noindex/runtime-memory'),prefix:'profile-'});let passed=false;
 try{
  const sourceRoot=path.resolve(process.env.FURNISH_RUNTIME_SOURCE_ROOT||root),file=path.resolve(process.env.FURNISH_TEST_PROJECT||require('./workspace-files.cjs').create(sourceRoot).info({inspect:false}).file),source={source:file,sourceHash:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')},options={directories:['src','styles','vendor','assets','scripts'],files:['index.html','manifest.webmanifest']};
  // Freeze all shared code once, before any variant starts. Only explicit files
  // differ between A and B. Owned source copies are removed after all apps close.
  const frozen=job.workspace('baseline',sourceRoot,options);job.copy(file,'baseline/projects/workspace.furnish.json',{disposable:false});for(const name of (process.env.FURNISH_RUNTIME_FILES||'scripts/server-runtime.cjs,scripts/serve.cjs').split(','))fs.copyFileSync(path.join(root,name),path.join(frozen,name));
  let i=0;for(const label of (process.env.FURNISH_RUNTIME_VARIANTS||'before,after').split(',')){
   const relative='run-'+i++,workspace=job.workspace(relative+'/workspace',frozen,options),directory=path.dirname(workspace);job.discard(relative+'/profile');
   await run(label,workspace,directory,source);
  }
  passed=true;
 }catch(error){fs.writeFileSync(path.join(job.dir,'failure.json'),JSON.stringify({message:error.message,stack:error.stack},null,2));throw error;}finally{job.finish(passed);console.log('Evidence: '+job.dir);}
})().catch(e=>{console.error(e);process.exitCode=1;});
