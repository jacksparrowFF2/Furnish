'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),http=require('node:http');
const {createRun}=require('../scripts/lib/test-artifacts.cjs'),{desktopExecutable}=require('../scripts/launch-desktop.cjs');
const root=path.resolve(__dirname,'..');
async function runTest(){
 const run=createRun({prefix:'light-clearances-'}),errors=[];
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
  const coords=await page.evaluate(()=>{
    setPlan(PLANS[0].id);
    const [cx,cy]=ROOMS[0].at;
    const light={id:'light-test',type:'surface_light',name:'吸顶灯',cx,cy,w:450,d:450,h:60,rot:90,mountHeight:2400,color:'#eeeeee'};
    mutate(()=>{state.furniture=[light,{...light,id:'snap-test',type:'block',name:'参照',cx:cx-800,cy:cy-700,w:200,d:200,mountHeight:0},
      {...light,id:'snap-end',type:'block',name:'终点',cx:cx+800,cy:cy+700,w:200,d:200,mountHeight:0}];state.drawing={...state.drawing,rotation:0};});
    ui.layers.clear=true;ui.layers.furn=true;selectIds([light.id]);renderAll();
    view.s=.25;view.x0=cx-svg.clientWidth/2/view.s;view.y0=cy-svg.clientHeight/2/view.s;applyView();
    return {cx,cy};
  });
  await page.waitForTimeout(300);
  const box=await page.locator('#plan').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  const click=s=>page.locator(s).click();
  await click('#fab [data-draw-boundary]');
  await page.mouse.move(x-170,y-144);
  await page.locator('[data-edit-overlay="boundary-snap"][visibility="visible"]').waitFor();await page.mouse.down();await page.mouse.move(x+170,y+145,{steps:6});await page.mouse.up();
  await page.locator('[data-clear-boundary]').waitFor();
  const gaps=()=>page.evaluate(()=>directionalMeasurements(selItems()));
  const m=await gaps();
  assert.equal(m.l.entity.kind,'boundary');assert(Math.abs(m.r.distance-700)<5);
  const savedBox=()=>page.evaluate(()=>getF('light-test').clearanceBox);
  const expected=await savedBox();
  assert.deepEqual(expected,[coords.cx-700,coords.cy-600,coords.cx+700,coords.cy+600]);
  await page.evaluate(()=>undo());assert.equal(await savedBox(),undefined);
  await page.evaluate(()=>{redo();selectIds(['snap-test']);renderAll();});
  assert.equal(await page.locator('[data-edit-overlay="clearance-box"]').count(),0);
  await page.evaluate(()=>{selectIds(['light-test']);renderAll();});
  assert.deepEqual(await savedBox(),expected);
  await page.locator('[data-edit-overlay="clearance-box"]').waitFor();
  await page.screenshot({path:path.join(run.dir,'box.png'),scale:'css'});
  await page.locator('#plan').screenshot({path:path.join(run.dir,'rays.png'),scale:'css'});
  await click('#fab [data-fab-edit="distance"]');
  await click('[data-center-origin]');assert(Math.abs((await gaps()).r.distance-m.r.distance+225)<.01);
  await click('[data-center-origin]');
  await click('#fab-editor [data-distance-save="t"]');
  assert.deepEqual(await page.evaluate(()=>state.measures.at(-1)),{a:m.t.a,b:m.t.b});
  if(!await page.locator('#fab-editor').count())await click('#fab [data-fab-edit="distance"]');
  await click('#fab-editor [data-distance-edit="r"]');
  await page.locator('#directional-gap-input').fill(String(m.r.distance-20));await click('#dlgActions .primary');
  await page.waitForFunction(cx=>Math.abs(getF('light-test').cx-cx-20)<.01,coords.cx);
  await page.evaluate(()=>undo());assert.equal(await page.evaluate(()=>getF('light-test').cx),coords.cx);
  await page.evaluate(()=>redo());
  await page.evaluate(()=>{selectIds(['light-test']);renderAll();});
  assert.deepEqual(await savedBox(),expected);
  await click('#fab [data-draw-boundary]');await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-edit-overlay="boundary-preview"]').count(),0);
  await page.waitForFunction(()=>!savePending);await page.evaluate(()=>repositoryClient.flush());
  await page.reload();await ready();
  assert(Math.abs(await page.evaluate(()=>getF('light-test').cx)-coords.cx-20)<.01);
  assert.deepEqual(await savedBox(),expected);
  await page.evaluate(()=>{ui.layers.clear=false;selectIds(['light-test']);renderAll();});
  await page.locator('[data-edit-overlay="clearance-box"]').waitFor();
  await click('#fab [data-clear-boundary]');assert.equal(await savedBox(),undefined);
  await page.evaluate(()=>undo());assert.deepEqual(await savedBox(),expected);
  await page.evaluate(()=>{selectIds(['light-test']);renderAll();});
  await click('#fab [data-draw-boundary]');
  await page.keyboard.down('Alt');await page.mouse.move(x-170,y-144);
  assert.equal(await page.locator('[data-edit-overlay="boundary-snap"]').getAttribute('visibility'),'hidden');
  await page.keyboard.up('Alt');await page.keyboard.press('Escape');
  assert.deepEqual(await savedBox(),expected);
  await page.evaluate(()=>{selectIds(['light-test','snap-test']);renderAll();});
  await click('#fab [data-clear-boundary]');assert.equal(await savedBox(),undefined);
  await page.evaluate(()=>undo());assert.deepEqual(await savedBox(),expected);
  assert.deepEqual(errors,[]);passed=true;
 }finally{
  if(!passed){console.log(errors);await page?.screenshot({path:path.join(run.dir,'failure.png')}).catch(()=>{});}
  if(app){await app.evaluate(({app})=>app.exit(0)).catch(()=>{});await app.close().catch(()=>{});}
  run.finish(passed);
 }
}
runTest().catch(e=>{console.error(e);process.exitCode=1;});
