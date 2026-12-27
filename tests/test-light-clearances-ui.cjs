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
  const bubble=page.locator('#boundary-bubble');
  assert.equal(await page.locator('#fab [data-draw-boundary]').count(),0);
  const checkAnchor=async(dx=0)=>{
    const rect=await bubble.boundingBox();
    assert(rect&&rect.y+rect.height<y-56);
    assert(Math.abs(rect.x+rect.width/2-x-dx)<2);
  };
  await checkAnchor();
  await page.evaluate(()=>{view.x0-=400;applyView({navigation:true});});
  await page.waitForFunction(()=>!fabPositionFrame);
  await checkAnchor(100);
  await page.evaluate(()=>{view.x0+=400;applyView({navigation:true});});
  await page.waitForFunction(()=>!fabPositionFrame);
  await checkAnchor();
  const zoom=async scale=>{
    await page.evaluate(s=>{const f=getF('light-test');view.s=s;view.x0=f.cx-svg.clientWidth/2/s;view.y0=f.cy-svg.clientHeight/2/s;applyView({navigation:true});},scale);
    await page.waitForFunction(()=>!fabPositionFrame);
  };
  await zoom(.4);await checkAnchor();assert((await bubble.boundingBox()).y<y-90);
  await zoom(.25);await checkAnchor();
  await page.evaluate(()=>{view.y0+=1200;applyView({navigation:true});});
  await page.waitForFunction(()=>!fabPositionFrame);
  assert((await bubble.boundingBox()).y>y-300+56);
  await zoom(.25);
  await page.locator('#stage').screenshot({path:path.join(run.dir,'bubble.png'),scale:'css'});
  await click('#boundary-bubble [data-draw-boundary]');
  await bubble.waitFor({state:'hidden',timeout:1500});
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
  const reselect=()=>page.evaluate(()=>{selectIds(['light-test']);renderAll();});
  const edgeDrag=async (edge,dx,dy)=>{
    const hit=page.locator(`[data-box-edge="${edge}"] line`).first();
    const line=await hit.boundingBox();
    const sx=line.x+line.width*.27,sy=line.y+line.height*.27;
    await page.mouse.move(sx,sy);await page.mouse.down();
    await page.mouse.move(sx+dx,sy+dy,{steps:4});
  };
  for(const [index,dx,dy,dir] of [[0,-25,0,'l'],[1,0,-25,'t'],[2,25,0,'r'],[3,0,25,'b']]){
    await edgeDrag(index,dx,dy);
    assert.deepEqual(await savedBox(),expected);
    const delta=(await gaps())[dir].distance-m[dir].distance;
    assert(Math.abs(delta-100)<1,`${dir} preview changed by ${delta} mm`);
    if(index===2)await page.locator('#stage').screenshot({path:path.join(run.dir,'edge-drag.png'),scale:'css'});
    await page.mouse.up();
    const changed=expected.slice();changed[index]+=4*(dx+dy);
    assert.deepEqual(await savedBox(),changed);
    assert.deepEqual(await page.evaluate(()=>{const {cx,cy}=getF('light-test');return {cx,cy};}),coords);
    await page.evaluate(()=>undo());assert.deepEqual(await savedBox(),expected);await reselect();
  }
  // The model right edge is the bottom edge on a quarter-turned sheet.
  await page.evaluate(()=>{
    const f=getF('light-test');
    mutate(()=>state.drawing={...state.drawing,rotation:90});
    selectIds([f.id]);renderAll();
    view.s=.25;view.x0=-f.cy-svg.clientWidth/2/view.s;view.y0=f.cx-svg.clientHeight/2/view.s;applyView();
  });
  await edgeDrag(2,0,25);await page.mouse.up();
  assert.deepEqual(await savedBox(),expected.map((v,i)=>i===2?v+100:v));
  await page.evaluate(()=>{undo();undo();selectIds(['light-test']);renderAll();});
  await zoom(.25);
  assert.deepEqual(await savedBox(),expected);
  await edgeDrag(2,-155,0);
  assert.equal((await gaps()).r.distance,225);
  await page.keyboard.press('Escape');await page.mouse.up();
  assert.deepEqual(await savedBox(),expected);assert.equal((await gaps()).r.distance,m.r.distance);
  await page.waitForFunction(()=>!savePending);
  await page.evaluate(()=>repositoryClient.flush());
  await page.screenshot({path:path.join(run.dir,'box.png'),scale:'css'});
  await page.locator('#plan').screenshot({path:path.join(run.dir,'rays.png'),scale:'css'});
  await click('#panel [data-center-origin]');assert(Math.abs((await gaps()).r.distance-m.r.distance+225)<.01);
  assert.equal(await page.locator('#fab-editor').count(),0);
  await click('#panel [data-center-origin]');assert.equal((await gaps()).r.distance,m.r.distance);
  await click('#fab [data-fab-edit="distance"]');
  await click('#fab-editor [data-center-origin]');assert(Math.abs((await gaps()).r.distance-m.r.distance+225)<.01);
  await click('#fab-editor [data-center-origin]');
  await click('#fab-editor [data-distance-save="t"]');
  assert.deepEqual(await page.evaluate(()=>state.measures.at(-1)),{a:m.t.a,b:m.t.b});
  if(!await page.locator('#fab-editor').count())await click('#fab [data-fab-edit="distance"]');
  await click('#fab-editor [data-distance-edit="r"]');
  await page.locator('#directional-gap-input').fill(String(m.r.distance-20));await click('#dlgActions .primary');
  await page.waitForFunction(cx=>Math.abs(getF('light-test').cx-cx-20)<.01,coords.cx);
  await page.waitForFunction(()=>!fabPositionFrame);
  await checkAnchor(5);
  await page.evaluate(()=>undo());assert.equal(await page.evaluate(()=>getF('light-test').cx),coords.cx);
  await page.evaluate(()=>redo());
  await page.evaluate(()=>{selectIds(['light-test']);renderAll();});
  assert.deepEqual(await savedBox(),expected);
  await click('#boundary-bubble [data-draw-boundary]');await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-edit-overlay="boundary-preview"]').count(),0);
  // Grab away from the corner, then snap to the nearby block's outer corner.
  await edgeDrag(2,45,214);
  await page.locator('[data-edit-overlay="boundary-snap"][visibility="visible"]').waitFor();
  await page.mouse.up();
  expected[2]+=200;
  assert.deepEqual(await savedBox(),expected);
  await page.waitForFunction(()=>!savePending);await page.evaluate(()=>repositoryClient.flush());
  await page.reload();await ready();
  assert(Math.abs(await page.evaluate(()=>getF('light-test').cx)-coords.cx-20)<.01);
  assert.deepEqual(await savedBox(),expected);
  await page.evaluate(()=>{ui.layers.clear=false;selectIds(['light-test']);renderAll();});
  await page.locator('[data-edit-overlay="clearance-box"]').waitFor();
  await click('#boundary-bubble [data-clear-boundary]');assert.equal(await savedBox(),undefined);
  await page.evaluate(()=>undo());assert.deepEqual(await savedBox(),expected);
  await page.evaluate(()=>{selectIds(['light-test']);renderAll();});
  await click('#boundary-bubble [data-draw-boundary]');
  await page.keyboard.down('Alt');await page.mouse.move(x-170,y-144);
  assert.equal(await page.locator('[data-edit-overlay="boundary-snap"]').getAttribute('visibility'),'hidden');
  await page.keyboard.up('Alt');await page.keyboard.press('Escape');
  assert.deepEqual(await savedBox(),expected);
  await page.evaluate(()=>{selectIds(['light-test','snap-test']);renderAll();});
  await click('#boundary-bubble [data-clear-boundary]');assert.equal(await savedBox(),undefined);
  await page.evaluate(()=>undo());assert.deepEqual(await savedBox(),expected);
  await page.evaluate(()=>{
    const light=getF('light-test');
    mutate(()=>{light.locked=true;});selectIds([light.id]);renderAll();
  });
  assert.equal(await page.locator('[data-box-edge]').count(),0);
  assert.equal(await page.locator('[data-edit-overlay="clearance-box"]').count(),1);
  assert.deepEqual(errors,[]);passed=true;
 }finally{
  if(!passed){console.log(errors);await page?.screenshot({path:path.join(run.dir,'failure.png'),scale:'css'}).catch(()=>{});}
  if(app){await app.evaluate(({app})=>app.exit(0)).catch(()=>{});await app.close().catch(()=>{});}
  run.finish(passed);
 }
}
runTest().catch(e=>{console.error(e);process.exitCode=1;});
