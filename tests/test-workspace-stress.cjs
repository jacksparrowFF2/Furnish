'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const run=require('./test-workspace-tour.cjs');
run(async({app,page,job,design,action,tool,click,close})=>{
 const cycles=Number(process.env.FURNISH_CYCLES||6),clean=Number(process.env.FURNISH_CLEAN_RELOADS??2),interval=Number(process.env.FURNISH_RELOAD_INTERVAL||1);
 assert(Number.isInteger(clean)&&clean>=0&&Number.isInteger(interval)&&interval>0);
 assert(Number.isInteger(cycles)&&cycles>0);
 const log=path.join(job.dir,'stress.jsonl');
 const record=data=>fs.appendFileSync(log,JSON.stringify(data)+'\n');
 const cdp=await page.context().newCDPSession(page);
 await app.evaluate(({app})=>{
  const peaks={};
  function sample(){
   for(const {type,memory} of app.getAppMetrics()){
    if(!['Tab','Browser','GPU'].includes(type))continue;
    peaks[type]=Math.max(peaks[type]||0,Math.round(memory.workingSetSize/1024));
   }
  }
  const timer=setInterval(sample,150);
  globalThis.takePeaks=()=>{sample();const result={...peaks};for(const k in peaks)peaks[k]=0;return result;};
  globalThis.stopSampling=()=>clearInterval(timer);
  app.on('render-process-gone',(_,web,detail)=>console.error('Renderer exited',JSON.stringify(detail),JSON.stringify(peaks)));
 });
 app.process().stderr.on('data',b=>{if(/Renderer exited|out of memory|FATAL|OOM/i.test(b))record({error:b.toString().slice(0,450)});});
 page.on('crash',()=>record({crash:true}));
 let i=0;
 async function step(label,fn){
  record({start:label,i});
  const t=performance.now();
  await fn();
  const ms=Math.round(performance.now()-t);
  const {usedSize,totalSize}=await cdp.send('Runtime.getHeapUsage');
  const peak=await app.evaluate(()=>globalThis.takePeaks());
  const data={i,label,ms,heap:Math.round(usedSize/1048576),total:Math.round(totalSize/1048576),...peak};
  record(data);console.log(i,label,ms,data.heap,data.total,peak.Tab);
 }
 const digest=()=>page.evaluate(async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(snap())))).join('.'));
 const saved=async()=>{await page.evaluate(async()=>{await FurnishRepository.flush();});await page.waitForFunction(()=>!savePending&&!saveErr&&repositoryClient.status.mode==='saved',null,{timeout:60000});};
 const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
 const reload=async()=>{
  await page.reload({waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>!repositoryBooting&&!switching,null,{timeout:60000});
  assert.equal(await page.evaluate(()=>repositoryClient.status.mode),'saved','must reload from the project without fallback');
  await paint();
 };
 console.log('round step ms heapMiB totalMiB peakWorkingSetMiB');
 record(await page.evaluate(()=>({sizes:Object.fromEntries(Object.entries(state).map(([k,v])=>[k,JSON.stringify(v).length])),limit:performance.memory.jsHeapSizeLimit})));
 let expected=await digest();
 await step('initial',paint);
 for(i=1;i<=cycles;i++){
  if(i>clean){
   const slides=process.env.FURNISH_STRESS_TITLE==='1';
   await step('switch',async()=>{
    await click('[data-project-stage="design"]');
    await design('finishes');await tool('tile');await close();
    assert(await page.evaluate(()=>!$('#dlgActions').onclick&&!$('#dlgActions').childElementCount),'hidden editor retained its actions');
    await design('budget');await tool('budget');await click('[data-budget-view="orders"]');await close();
    if(slides){
     await click('[data-project-stage="delivery"]');await action('delivery-presentation');await click('#presentation-overview');
    }else{await design('experience');await tool('sun');}
    await paint();
   });
   await step('edit',async()=>{
    if(slides)await page.fill('#presentation-title','压力测试 '+i);
    else await page.fill('#sun-latitude',String(30+i/100));
    await click('#dlgActions .primary');
    if(slides){await page.locator('#presentation-overview').waitFor();await close();await click('[data-project-stage="design"]');await design('canvas');}
    await paint();
   });
   await step('save',saved);
   const changed=await digest();assert.notEqual(changed,expected);
   await step('undo',async()=>{await click('#undo');await paint();});
   assert.equal(await digest(),expected);
   await step('redo',async()=>{await click('#redo');await paint();});
   await step('flush',saved);
   assert.equal(await digest(),changed);
   expected=changed;
  }
  if(process.env.FURNISH_RETAINED==='1'){
   // Diagnostic run only. Do not perturb normal timing and peak measurements.
   await cdp.send('HeapProfiler.collectGarbage');
   const {usedSize}=await cdp.send('Runtime.getHeapUsage');
   record({i,retained:Math.round(usedSize/1048576),history:await page.evaluate(()=>undoStack.length),...await cdp.send('Memory.getDOMCounters')});
  }
  if(i<=clean||i%interval===0||i===cycles){
   await step('reload',reload);
   assert.equal(await digest(),expected);
  }
 }
 await app.evaluate(()=>globalThis.stopSampling());
 record({passed:true,cycles});
 console.log('PASS',cycles);
}).catch(e=>{console.error(e.stack?.slice(0,600));process.exitCode=1;});
