'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),http=require('node:http');
const {createRun}=require('../scripts/lib/test-artifacts.cjs'),{desktopExecutable}=require('../scripts/launch-desktop.cjs');
const root=path.resolve(__dirname,'..');
async function runTest(){
 const run=createRun({prefix:'bed-fit-'}),errors=[];
 console.log(run.dir);
 let app,page,passed=false;
 try{
  const work=run.workspace('workspace',root,{directories:['src','styles','vendor','scripts'],files:['index.html','manifest.webmanifest']});
  const probe=http.createServer();
  await new Promise((r,reject)=>probe.once('error',reject).listen(0,'127.0.0.1',r));
  const port=probe.address().port;
  await new Promise(r=>probe.close(r));
  const env={...process.env,FURNISH_DESKTOP_ROOT:work,FURNISH_DESKTOP_PROFILE:run.discard('profile'),FURNISH_PORT:String(port)};
  delete env.ELECTRON_RUN_AS_NODE;
  app=await require('playwright')._electron.launch({executablePath:desktopExecutable(root),env,timeout:60000});
  page=await app.firstWindow();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  const ready=async()=>{await page.waitForFunction(()=>typeof repositoryBooting!=='undefined'&&!repositoryBooting);await page.locator('#repository-loading').waitFor({state:'hidden'});};
  await ready();
  await page.evaluate(()=>{
    setPlan(PLANS[0].id);
    const [cx,cy]=ROOMS[0].at;
    const f=(type,w,d,h,mountHeight,dx=0)=>({type,id:type,name:type,groupId:'set',color:'#aa9977',cx:cx+dx,cy,w,d,h,mountHeight,rot:270});
    mutate(()=>{state.furniture=[f('bed_yeswood_y17b02',1368,2080,900,0),
      f('bed_mattress_y17b02',1350,2000,80,360,24),f('bed_duvet_y17b02',1510,1411,100,361,378.5),
      f('bed_pillow_atour_pro4',700,420,100,440,-751)];});
  });
  const read=()=>page.evaluate(()=>state.furniture.map(f=>[f.w,f.d,f.mountHeight,f.cx-state.furniture[0].cx]));
  const original=await read();
  await page.evaluate(()=>{
    const f=state.furniture[0];
    mutate(()=>Object.assign(f,FurnishDesign.resizeFurniture(f,{w:1518,d:2180})),{furnitureId:f.id});
  });
  const wider=await read();
  assert.deepEqual(wider.slice(1),[[1500,2100,360,24],[1660,1511,361,378.5],[700,420,440,-801]]);
  await page.evaluate(()=>undo());assert.deepEqual(await read(),original);
  await page.evaluate(()=>redo());assert.deepEqual(await read(),wider);
  await page.evaluate(()=>mutate(()=>{state.furniture[1].h=140;}));
  const raised=await read();assert.deepEqual(raised.map(i=>i[2]),[0,360,421,500]);
  await page.evaluate(async()=>{await autosave.flush();await repositoryClient.flush();});
  await page.reload();await ready();assert.deepEqual(await read(),raised);
  await page.evaluate(()=>mutate(()=>{state.furniture[2].locked=true;}));
  await assert.rejects(page.evaluate(()=>mutate(()=>{state.furniture[1].h=120;})),/锁定/);
  assert.deepEqual(await read(),raised);
  assert.deepEqual(errors,[]);passed=true;console.log('PASS grouped bedding resize, undo, redo, save, reload and lock');
 }finally{
  if(!passed){console.log(errors);await page?.screenshot({path:path.join(run.dir,'failure.png'),scale:'css'}).catch(()=>{});}
  if(app){await app.evaluate(({app})=>app.exit(0)).catch(()=>{});await app.close().catch(()=>{});}
  run.finish(passed);
 }
}
runTest().catch(e=>{console.error(e);process.exitCode=1;});
