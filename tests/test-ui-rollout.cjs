/* Production desktop acceptance. All edits run in a private copy and profile. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),http=require('node:http'),crypto=require('node:crypto');
const {_electron}=require("playwright");
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const root=path.resolve(__dirname,'..');
const source=path.join(root,'tests/fixtures/fictional-workspace.furnish.json');
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
async function main(){
 const before=hash(source),job=createRun({parent:path.join(root,'verification.noindex/ui-rollout'),prefix:'verification-'}),run=job.dir;
 let desktop,passed=false;const errors=[];
 try{
  const isolated=job.workspace('workspace',root);
  job.copy(source,'workspace/projects/workspace.furnish.json',{disposable:false});
  const server=http.createServer();await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));const port=server.address().port;await new Promise(r=>server.close(r));
  const env={...process.env,FURNISH_DESKTOP_ROOT:isolated,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(port),FURNISH_MCP_DISABLE:'1'};delete env.ELECTRON_RUN_AS_NODE;
  desktop=await _electron.launch({executablePath:require('../scripts/launch-desktop.cjs').desktopExecutable(root),env,timeout:60000});
  const page=await desktop.firstWindow();page.setDefaultTimeout(25000);page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',async dialog=>{
   try{if(dialog.type()==='beforeunload')await dialog.accept();else await dialog.dismiss();}
   catch(error){if(!error.message.includes('No dialog is showing'))errors.push(error.message);}
  });
  await page.waitForURL(`http://127.0.0.1:${port}/`);await page.waitForFunction(()=>!repositoryBooting&&!!window.FurnishWorkflowTools);
  await page.locator('#repository-loading').waitFor({state:'hidden'});
  assert.deepEqual(errors,[],'desktop boot must have no renderer exceptions');
  const resize=async width=>{await desktop.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,960),width);await page.waitForFunction(w=>Math.abs(innerWidth-w)<=1,width);await page.waitForTimeout(400);};
  await resize(1440);
 page.setDefaultTimeout(6000);
 const key=k=>page.keyboard.press(k),loc=s=>page.locator(s),click=s=>loc(s).first().click({timeout:3000});
 const shot=name=>page.screenshot({path:path.join(run,name+'.png'),scale:'css'});
 const point=(x,y)=>page.evaluate(([x,y])=>{const r=svg.getBoundingClientRect();return [r.left+(x-view.x0)*view.s,r.top+(y-view.y0)*view.s]},[x,y]);
 console.log(run);
 await page.evaluate(()=>{document.querySelector('#design-canvas')?.click();drawer('lib',true);fitView();selectIds(['fixture-sofa']);renderAll()});
 await page.waitForTimeout(450);await shot('start');
 const read=()=>page.evaluate(()=>({x:getF('fixture-sofa').cx,angle:getF('fixture-sofa').rot,count:state.furniture.length,history:undoStack.length,rows:[...document.querySelectorAll('#lib .item')].filter(n=>{const r=n.getBoundingClientRect();return r.height&&r.top>0&&r.bottom<=innerHeight}).length,fields:[...document.querySelectorAll('#panel input:enabled')].map(n=>n.id)}));
 assert.ok(await page.evaluate(()=>{
  const rect=id=>document.querySelector(id).getBoundingClientRect();
  return rect('#space-status').bottom<=rect('#fab').top&&rect('footer').left>=rect('.canvas-rail').right;
 }),'footer coordinates and space checks must remain unobstructed');
 const start=await read();console.log(start);assert.ok(start.rows>1);
 await click('#catalog-placed-tab');await click('#catalog-add-tab');
 assert.equal((await read()).count,1);
 await loc('#fX').fill('2000',{timeout:3000});await key('Escape');await key('Tab');
 const cancelled=await read();console.log(cancelled);
 assert.deepEqual(cancelled,start);
 await page.mouse.dblclick(...await point(1850,750));const after=await read();console.log(after);
 await shot('detail');
 await key('Escape');await page.evaluate(()=>{selectIds(['fixture-sofa']);document.activeElement.blur()});await key('r');assert.equal((await read()).angle,90);await page.evaluate(()=>undo());
 await page.evaluate(()=>{selectIds(['fixture-sofa']);renderAll();setTheme('system')});
 await page.emulateMedia({colorScheme:'dark'});
 await page.waitForFunction(()=>curTheme()==='dark');await page.waitForTimeout(450);await shot('dark');
 await page.evaluate(()=>{dispatchEvent(new Event('beforeprint'));if(curTheme()!=='light')throw Error('print');dispatchEvent(new Event('afterprint'))});
 assert.equal(await page.evaluate(()=>curTheme()),'dark');
 await page.evaluate(()=>setTheme('light'));
 await loc('#fX').fill('1800-18*2');
 await loc('#quantity-preview').waitFor({state:'attached',timeout:3000});
 assert.equal((await read()).x,1850);
 await key('Escape');await loc('#fX').fill('1800-18*2');await key('Enter');
 assert.equal((await read()).x,1764);await page.evaluate(()=>undo());assert.equal((await read()).x,1850);
 await loc('#fX').fill('1/0');await key('Enter');
 assert.equal(await loc('#fX').getAttribute('aria-invalid'),'true');await key('Escape');
 const dragLabel=async cancel=>{
  const label=loc('label:has(#fX)');await label.scrollIntoViewIfNeeded();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const rect=await label.boundingBox(),x=rect.x+10,y=rect.y+10;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+40,y,{steps:8});
  assert.equal(await loc('#fX').inputValue(),'1870');assert.equal((await read()).x,1850);if(cancel)await key('Escape');await page.mouse.up();
 };
 await dragLabel(true);assert.equal((await read()).history,start.history);
 await dragLabel(false);assert.equal((await read()).x,1870);assert.equal((await read()).history,start.history+1);
 await page.evaluate(()=>undo());
 await loc('#fW').fill('1800-18*2');await key('Tab');
 assert.equal(await page.evaluate(()=>getF('fixture-sofa').w),1764);
 await page.evaluate(()=>undo());
 for(const [dir,value] of [['l',50],['t',30]]){
  await click('#panel [data-distance-edit="'+dir+'"]');
  await loc('#gap-popover input').fill(String(value),{timeout:2500});await key('Enter');
  assert.equal(await page.evaluate(d=>Math.round(directionalMeasurements()[d].distance),dir),value);
 }
 await page.evaluate(()=>{undo();undo();drawer('lib',true)});
 await loc('#libSearch').fill('沙发');await click('#lib .catalog-item-thumb');
 assert.equal((await read()).count,1);await key('Escape');assert.equal((await read()).count,1);
 await page.evaluate(()=>drawer('lib',true));await click('#lib .catalog-item-thumb');
 await page.waitForTimeout(350);
 const dest=await point(3700,3000);await page.mouse.move(...dest);await shot('ghost');await page.mouse.click(...dest);
 assert.equal((await read()).count,2);await page.evaluate(()=>undo());assert.equal((await read()).count,1);
 await page.evaluate(()=>{selectIds(['fixture-sofa']);fitView()});
 const samples=[];
 const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
 const stats=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
 for(const view of ['3d','split','3d','split','3d','split']){
  const metrics=await page.evaluate(async view=>{
   const t=performance.now();await setView(view);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   return {view:viewMode,ms:Math.round(performance.now()-t),heap:performance.memory?.usedJSHeapSize};
  },view);
  const prev=await stats();await page.waitForTimeout(350);const idle=await stats();
  metrics.idleTaskMs=Math.round((idle.TaskDuration-prev.TaskDuration)*1000);
  const r=await loc('#view3d canvas').first().boundingBox();
  const sx=r.x+r.width*.65,sy=r.y+r.height*.6;
  await page.mouse.move(sx,sy);await page.mouse.down();
  const dragStart=Date.now();await page.mouse.move(sx+24,sy,{steps:8});
  metrics.orbitMs=Date.now()-dragStart;await page.mouse.move(sx,sy,{steps:8});await page.mouse.up();
  samples.push(metrics);assert.equal(metrics.view,view);
 }
 fs.writeFileSync(path.join(run,'view.json'),JSON.stringify(samples,null,2));console.log(samples);await page.waitForTimeout(500);await shot('linked');
 const bar=loc('#view-divider'),box=await bar.boundingBox();
 await page.mouse.move(box.x+4,box.y+180);await page.mouse.down();await page.mouse.move(box.x+64,box.y+180);await page.mouse.up();
 const ratio=await page.evaluate(()=>splitRatio);assert.ok(ratio>.5);
 await page.evaluate(async()=>{await setView('2d');await setView('split')});
 assert.equal(await page.evaluate(()=>splitRatio),ratio);await bar.dblclick();
 assert.equal(await page.evaluate(()=>splitRatio),.5);
 await page.evaluate(()=>{select(null);fitView()});await page.mouse.click(...await point(1850,750));
 assert.equal(await page.evaluate(()=>ui.sel?.id),'fixture-sofa');
 await page.evaluate(async()=>{select(null);await View3D.automationReady()});
 await page.waitForFunction(()=>View3D.indoorDaylightStatus()?.state!=='preparing',null,{timeout:25000});
 const hit=await page.evaluate(()=>View3D.furnitureScreenPoint(getF('fixture-sofa')));console.log('3D point',hit);
 await shot('before-pick');assert.ok(await page.evaluate(({x,y})=>document.elementFromPoint(x,y).matches('#view3d canvas'),hit));
 await page.mouse.click(hit.x,hit.y);await page.waitForFunction(()=>ui.sel?.id==='fixture-sofa');
 assert.equal(await page.evaluate(()=>ui.sel?.id),'fixture-sofa');
 await loc('#fX').fill('+=100');await loc('#scene-quantity-preview polygon').waitFor({state:'attached',timeout:3000});
 await key('Enter');assert.equal((await read()).x,1950);await page.evaluate(()=>undo());assert.equal((await read()).x,1850);
 await click('#stack-views');await page.waitForTimeout(400);await shot('stacked');
 const horizontal=await bar.boundingBox();
 await page.mouse.move(horizontal.x+140,horizontal.y+4);await page.mouse.down();await page.mouse.move(horizontal.x+140,horizontal.y+64);await page.mouse.up();
 assert.ok(await page.evaluate(()=>splitRatio>.5));await bar.dblclick();assert.equal(await page.evaluate(()=>splitRatio),.5);
 await page.evaluate(async()=>{await setView('2d');fitView()});
 await page.evaluate(()=>selectIds(['fixture-sofa']));
 await click('#panel [data-pick-reference]');
 const wall=await page.evaluate(()=>directionalMeasurements().l.entity.id);
 await click('#plan [data-wall="w'+wall+'"]');
 await loc('#gap-popover input').waitFor({timeout:2400});await key('Escape');
 await click('#panel [data-pick-reference]');await page.mouse.click(...await point(3100,3200));
 assert.equal(await loc('#gap-popover').count(),0);assert.equal((await read()).x,1850);
 const [x,y]=await point(1850,750);await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+80,y,{steps:6});await page.keyboard.type('120');await key('Enter');await page.mouse.up();
 const moved=await page.evaluate(()=>{const f=getF('fixture-sofa');return Math.hypot(f.cx-1850,f.cy-750)});
 assert.ok(Math.abs(moved-120)<.01,String(moved));await page.evaluate(()=>undo());
 // The fictional workspace has no project asset manifest.
 await page.evaluate(data=>{window.FurnishPanelBullG12Asset=data;},require('../src/io/model-assets.js').local('panel-bull-g12-blender-asset.js'));
 await page.evaluate(()=>{
  const panels=[300,300,350].map((mountHeight,i)=>({id:'socket'+i,name:'插座',type:'panel_bull_g12',panelVariant:'socket5-diagonal',w:86,d:10,h:86,cx:2500+i*120,cy:2000,rot:0,mountHeight,color:'#ffffff'}));
  mutate(()=>state.furniture.push(...panels));selectIds(panels.map(f=>f.id));
 });
 const heights=()=>page.evaluate(()=>state.furniture.slice(-3).map(f=>f.mountHeight));
 for(const [raw,expected] of [['400',[400,400,400]],['+=50',[350,350,400]]]){
  await page.evaluate(()=>selectIds(['socket0','socket1','socket2']));
  await loc('#batch-bottom').fill(raw,{timeout:2400});await key('Enter');
  assert.deepEqual(await heights(),expected);await page.evaluate(()=>undo());
  assert.deepEqual(await heights(),[300,300,350]);
 }
 await page.evaluate(()=>undo());
 const routes=[];
 for(const [toggle,button,rows,cancel] of [['wiring','[data-wire-new="power"]','[data-wire-remove]','#wiring-cancel'],['water','[data-water-new="cold"]','[data-remove]','[data-cancel]']]){
  await page.evaluate(t=>document.getElementById(t+'-toggle').click(),toggle);
  await click(button);
  for(const x of [1500,2500])await page.mouse.click(...await point(x,2300));
  const count=()=>loc('#panel '+rows).count(),initial=await count();await key('Escape');const kept=await count();await page.mouse.click(...await point(3000,2300));
  routes.push([initial,kept,await count()]);console.log(routes);
  const wire=toggle==='wiring';
  await loc(wire?'#wiring-height':'#panel [data-height]').fill('1200');
  await click(wire?'[data-wire-append]':'#panel [data-append]');assert.equal(await count(),4);
  await click(wire?'#wiring-form [type=submit]':'#panel [data-save]');
  const pathPoints=await page.evaluate(w=>w?state.wireRoutes?.[0]?.points:state.siteBook?.routes?.[0]?.points,wire);
  assert.equal(pathPoints?.length,4);assert.equal(pathPoints[3].z,1200);
  assert.equal(pathPoints[3].x,pathPoints[2].x);assert.equal(pathPoints[3].y,pathPoints[2].y);
  await page.evaluate(t=>document.getElementById(t+'-toggle').click(),toggle);
 }
 await page.evaluate(()=>FurnishRepository.flush());await page.reload();await page.waitForFunction(()=>!repositoryBooting);
 assert.deepEqual(await page.evaluate(()=>[state.wireRoutes[0].points.length,state.siteBook.routes[0].points.length]),[4,4]);
 assert.deepEqual(cancelled,start);assert.equal(after.angle,0);assert.deepEqual(routes,[[2,2,3],[2,2,3]]);assert.deepEqual(errors,[]);assert.equal(hash(source),before);
 passed=true;
 }finally{try{if(desktop)await desktop.close()}finally{job.finish(passed)}}
}
main().catch(e=>{console.error(e);process.exitCode=1})
