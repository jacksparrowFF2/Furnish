/* Diagnostic-only Electron runs against a copied production workspace. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),{_electron}=require('playwright');
const {hashFile,prepareWorkspace,freePort}=require('./lib/electron-diagnostics.cjs');
const {createRun}=require('./lib/test-artifacts.cjs');
const root=path.resolve(__dirname,'..');

function instrumentSolids(source){
 let code=source;
 function inject(anchor,replacement){
  if(!code.includes(anchor))throw Error('Unknown furniture solids instrumentation point: '+anchor);
  code=code.replace(anchor,replacement);
 }
 inject(' const supported=',` const profile={calls:0,worldHits:0,localHits:0,builds:{}};
 function meshCounts(entries,partsFor){
  let count=0,vertices=0,parts=0;
  for(const entry of entries){
   count++;
   for(const part of partsFor(entry)){vertices+=part.vertices.length;parts++;}
  }
  return {entries:count,vertices,parts};
 }
 const supported=`);
 inject('if(!supported(f))return null;','if(!supported(f))return null;profile.calls++;');
 const build='profile.builds[f.type]=(profile.builds[f.type]||0)+1;';
 let localCounts,worldCounts,resetInstances='';
 if(code.includes('const cache=new Map(),worldCache=new Map();')){
  // Explicit source revisions can predate the bounded mesh cache.
  inject('if(worldCache.has(worldKey)){','if(worldCache.has(worldKey)){profile.worldHits++;');
  inject('if(records){cache.delete','if(records){profile.localHits++;cache.delete');
  inject('if(!records){','if(!records){'+build);
  localCounts='meshCounts(cache.values(),entry=>entry)';
  worldCounts='meshCounts(worldCache.values(),entry=>entry)';
 }else{
  inject('return {\n   get(key){',`return {
   clear(){entries.clear();bytes=0;},
   totals(){return meshCounts(entries.values(),entry=>entry.parts);},
   get(key){`);
  inject('const instanceCache=','let instanceCache=');
  inject('if(hit){\n   if(instance?', 'if(hit){\n   profile.worldHits++;\n   if(instance?');
  inject('if(!local){','if(local)profile.localHits++;\n  if(!local){'+build);
  localCounts='cache.totals()';
  worldCounts='worldCache.totals()';
  resetInstances='if(instanceCache)instanceCache=new WeakMap();';
 }
 inject('const api={supported,parts};',`const api={supported,parts,
  clearProfileCaches:()=>{cache.clear();worldCache.clear();${resetInstances}},
  profile:()=>({...profile,local:${localCounts},world:${worldCounts}})
 };`);
 return code;
}

function configureAssets(workspace,variant){
 if(variant!=='json-assets'&&variant!=='without-assets')return;
 const index=path.join(workspace,'index.html'),html=fs.readFileSync(index,'utf8');
 const assetScripts=/<script (?:data-)?src="((?:src\/data|assets\/models\/runtime|projects\/1601\/assets\/runtime)\/[^"]*-asset\.js)"[^>]*><\/script>/g;
 if(variant==='without-assets'){
  fs.writeFileSync(index,html.replace(assetScripts,''));
  return;
 }
 for(const [,name] of html.matchAll(assetScripts)){
  const file=path.join(workspace,name),code=fs.readFileSync(file,'utf8');
  const binding=/const\s+\w+\s*=\s*(?=\{)/.exec(code);
  const start=binding?binding.index+binding[0].length:-1,end=code.lastIndexOf(';if(typeof module');
  if(start<0||end<=start)throw Error('Unknown asset wrapper: '+name);
  const literal=code.slice(start,end);
  JSON.parse(literal);
  fs.writeFileSync(file,code.slice(0,start)+'JSON.parse('+JSON.stringify(literal)+')'+code.slice(end));
 }
 // The HTTP loader reads the payload as data. Decode the diagnostic wrapper
 // in the copied loader so the asset still loads on demand without evaluated JS.
 const loader=path.join(workspace,'src/io/model-assets.js');
 if(fs.existsSync(loader)){
  const code=fs.readFileSync(loader,'utf8');
  const pattern='(?=\\{)',decode='const asset=JSON.parse(source.slice(start.index+start[0].length,end));';
  if(!code.includes(pattern)||!code.includes(decode))throw Error('Unknown model asset loader for JSON comparison');
  const instrumented=code.replace(pattern,'(?=\\{|JSON\\.parse\\()').replace(decode,`const payload=source.slice(start.index+start[0].length,end);
  const prefix='JSON.parse(';
  const json=payload.startsWith(prefix)?JSON.parse(payload.slice(prefix.length,-1)):payload;
  const asset=JSON.parse(json);`);
  fs.writeFileSync(loader,instrumented);
 }
}

async function run(variant){
 const job=createRun({parent:path.join(root,'verification.noindex/2d-memory'),prefix:'profile-'}),run=job.dir;
 let workspace,app,cdp,passed=false;
 const errors=[],records=[];
 try{
  const input=prepareWorkspace(job);workspace=input.workspace;
  const revision=process.env.FURNISH_MEMORY_SOURCE_REVISION;if(revision){if(!/^[a-f0-9]{7,40}$/.test(revision))throw Error('Expected an immutable source revision');for(const name of ['furniture-solids.js','project-core.js','repository-core.js'])fs.writeFileSync(path.join(workspace,'src/core',name),require('node:child_process').execFileSync('git',['show',revision+':src/core/'+name],{cwd:root,maxBuffer:2000000}));}
  configureAssets(workspace,variant);
  // Counters capture only counts, never additional mesh references.
  const solidFile=path.join(workspace,'src/core/furniture-solids.js');
  fs.writeFileSync(solidFile,instrumentSolids(fs.readFileSync(solidFile,'utf8')));
  const zoneFile=path.join(workspace,'src/core/zone-geometry.js');fs.writeFileSync(zoneFile,fs.readFileSync(zoneFile,'utf8').replace('function decompose(polys,predicate){',"function decompose(polys,predicate){root.__zoneProfile=(root.__zoneProfile||0)+1;"));
  // The instrumentation exists only in this copied backend, never the source server.
  fs.appendFileSync(path.join(workspace,'scripts/serve.cjs'),`\nconst profileFs=require('node:fs'),profilePath=require('node:path').join(__dirname,'../.local/memory-profile.jsonl');let profileTick=0;setInterval(()=>{profileFs.mkdirSync(require('node:path').dirname(profilePath),{recursive:true});let stage='natural';if(++profileTick===20&&!process.env.FURNISH_MEMORY_STEADY){require('node:v8').setFlagsFromString('--expose_gc');require('node:vm').runInNewContext('gc')();stage='forced-gc';}profileFs.appendFileSync(profilePath,JSON.stringify({stage,time:Date.now(),...process.memoryUsage()})+'\\n');},1000).unref();\n`);
  const env={...process.env,FURNISH_DESKTOP_ROOT:workspace,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(await freePort()),FURNISH_MCP_DISABLE:'1'};delete env.ELECTRON_RUN_AS_NODE;
  app=await _electron.launch({executablePath:require('./launch-desktop.cjs').desktopExecutable(root),env,timeout:60000});
  const page=await app.firstWindow();page.on('pageerror',e=>errors.push(e.message));cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
  async function sample(stage){const heap=await cdp.send('Runtime.getHeapUsage'),metrics=await app.evaluate(({app})=>app.getAppMetrics());const row={stage,time:Date.now(),heap,metrics,counters:await page.evaluate(()=>({solids:window.FurnishFurnitureSolids?.profile?.(),decompose:window.__zoneProfile}))};records.push(row);console.log(variant+' '+stage+' heap='+Math.round(heap.usedSize/1048576)+' MiB');}
  await page.waitForFunction(()=>window.FurnishRepository&&typeof repositoryBooting!=='undefined'&&!repositoryBooting,null,{timeout:120000});
  await sample('ready');await page.waitForTimeout(5000);await sample('idle-5s');if(process.env.FURNISH_MEMORY_STEADY){await page.waitForTimeout(25000);await sample('idle-30s');await page.waitForTimeout(30000);await sample('idle-60s');}
  await cdp.send('HeapProfiler.collectGarbage');await page.waitForTimeout(1000);await sample('after-renderer-gc');
  if(!process.env.FURNISH_MEMORY_STEADY&&!process.env.FURNISH_MEMORY_RETENTION){
  await cdp.send('HeapProfiler.startSampling',{samplingInterval:32768,includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true});
  await page.reload();await page.waitForFunction(()=>window.FurnishRepository&&typeof repositoryBooting!=='undefined'&&!repositoryBooting,null,{timeout:120000});await sample('reload');
  const profile=(await cdp.send('HeapProfiler.stopSampling')).profile;fs.writeFileSync(path.join(run,'allocations.json'),JSON.stringify(profile));
  await cdp.send('HeapProfiler.collectGarbage');await sample('reload-after-gc');}
  if(process.env.FURNISH_MEMORY_RETENTION){await page.evaluate(()=>FurnishFurnitureSolids.clearProfileCaches());await cdp.send('HeapProfiler.collectGarbage');await sample('after-drop-solid-caches');await page.evaluate(()=>{for(const key of Object.keys(window))if(/Asset$/.test(key)&&window[key]?.parts)delete window[key];});await cdp.send('HeapProfiler.collectGarbage');await sample('after-drop-asset-globals');}
  const state=await page.evaluate(()=>({planId:PLAN.id,furniture:state.furniture.length,designs:store.designs.length,work:Object.keys(store.work).length,view:viewMode,assets:performance.getEntriesByType('resource').filter(x=>x.name.includes('-asset.js')).map(x=>({url:new URL(x.name).pathname,bytes:x.decodedBodySize})),assetData:Object.keys(window).filter(k=>/Asset$/.test(k)&&window[k]?.parts).map(k=>({name:k,parts:window[k].parts.length,positionNumbers:window[k].parts.reduce((s,p)=>s+(p.positions?.length||0),0),normalNumbers:window[k].parts.reduce((s,p)=>s+(p.normals?.length||0),0)})),storeBytes:JSON.stringify(store).length,undo:undoStack.length,redo:redoStack.length,dom:document.getElementsByTagName('*').length}));
  await page.waitForTimeout(3000);await sample('final');
  const sourceUnchanged=hashFile(input.source)===input.sourceHash;
  const result={variant,sourceRevision:revision||'working-tree',workspace,sourceUnchanged,records,state,errors,backend:fs.existsSync(path.join(workspace,'.local/memory-profile.jsonl'))?fs.readFileSync(path.join(workspace,'.local/memory-profile.jsonl'),'utf8').trim().split('\n').map(JSON.parse):[]};
  fs.writeFileSync(path.join(run,'memory-2d.json'),JSON.stringify(result,null,2));await page.screenshot({path:path.join(run,'2d.png')});console.log(path.join(run,'memory-2d.json'));
  if(!sourceUnchanged)throw Error('Source workspace changed during profiling; inspect memory-2d.json');
  passed=true;
 }catch(error){fs.writeFileSync(path.join(run,'failure.json'),JSON.stringify({variant,workspace,error:error.message,errors,records},null,2));throw error;}finally{await cdp?.detach().catch(()=>{});await app?.close();job.finish(passed);}
}
async function main(){for(const v of (process.env.FURNISH_MEMORY_VARIANTS||'baseline,json-assets').split(','))await run(v);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
