/* Real browser regression; only a private workspace copy may be written. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const V=require('../scripts/lib/browser-verification.cjs'),Artifacts=require('../scripts/lib/test-artifacts.cjs');
async function main(){
 const job=Artifacts.createRun({prefix:'ceiling-plan-'}),run=job.dir,results=[];
 let server,browser;
 try{
 const root=job.workspace('workspace 离线 #',V.projectRoot,{directories:['src','styles','assets','vendor','templates'],files:['index.html']});
 server=await V.staticServer(root);
 browser=await V.loadPlaywright().chromium.launch(V.configuration().launchOptions);
 for(const mode of ['http','file']){
  const config=V.configuration({FURNISH_VERIFY_ROOT:root,FURNISH_VERIFY_URL:server.baseURL}),ctx=await browser.newContext({viewport:{width:1500,height:1100},offline:mode==='file'}),p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await ctx.addInitScript(workspace=>{if(!localStorage.getItem('display-test-seeded')){localStorage.setItem('huxing-design-v25',JSON.stringify(workspace));localStorage.setItem('display-test-seeded','1');}},JSON.parse(fs.readFileSync(path.join(root,'projects/workspace.furnish.json'),'utf8')).workspace);
  const ready=async()=>p.locator('#repository-loading').waitFor({state:'hidden'}),toggle=async k=>{
   if(await p.isVisible(`[data-plan-mode="${k}"]`))return p.locator(`[data-plan-mode="${k}"]`).click();
   await p.locator(`#project-stage-actions [data-project-action="design-${k==='ceiling'?'finishes':'canvas'}"]`).click();
   if(k==='ceiling')await p.locator('[data-work-tool="ceiling"]').click();
  };
  try{
   await p.goto((mode==='http'?server.baseURL:config.fileBase)+'index.html');await ready();
   await p.evaluate(()=>{closeDrawers();select(null);fitView();});
   const initial=await p.evaluate(()=>({state:JSON.stringify(state),undo:undoStack.length,redo:redoStack.length}));
   await p.screenshot({animations:'disabled',path:path.join(run,mode+'-furniture.png')});await toggle('ceiling');
   await p.screenshot({animations:'disabled',path:path.join(run,mode+'-ceiling.png')});
   assert.deepEqual(await p.evaluate(()=>({state:JSON.stringify(state),undo:undoStack.length,redo:redoStack.length})),initial,'mode is not a design mutation');
   assert.equal(await p.locator('[data-plan-mode="ceiling"]').getAttribute('aria-pressed'),'true');
   await p.reload();await ready();assert.equal(await p.evaluate(()=>ui.planMode),'ceiling','refresh remembers mode');
   // Load a small known plan through the real import UI, retaining real-plan screenshots above.
   await p.locator('[data-project-stage="source"]').click();
   const chooser=p.waitForEvent('filechooser');
   await p.locator('[data-project-action="source-import"]').click();
   // An empty imported drawing starts in preparation. Seed the legacy design before opening it.
   const fixture=await p.evaluate(data=>{
    const input=FurnishProject.unpack(data);
    input.current.designNote='吊顶显示验收';
    return FurnishProject.pack(input);
   },require('./fixtures/ceilings.furnish.json'));
   await (await chooser).setFiles({name:'ceilings.furnish.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
   await p.getByRole('button',{name:'导入并打开',exact:true}).click();
   await p.locator('#dlg').waitFor({state:'hidden'});
   await p.evaluate(()=>{
    const C=FurnishCeiling,r={id:'display_area',name:'显示验收吊顶',polygon:[[500,500],[3500,500],[3500,2200],[500,2200]],style:'ring',height:2400,thickness:12,center:true,sections:[C.componentPreset('gypsum','low')]};
    const next=C.setRegion(state,r);mutate(()=>{state.ceilings=next.ceilings;state.furniture=[{id:'display_bed',type:'bed',name:'参考床',color:'#c9d6df',w:1800,d:2000,cx:1600,cy:1300,rot:0},{id:'display_light',type:'downlight_philips_dl269',name:'筒灯',w:85,d:85,cx:1800,cy:1200,rot:0,mountHeight:2400}];});closeDrawers();fitView();
   });
   await p.locator('[data-project-stage="design"]').click();
   await toggle('ceiling');
   assert.equal(await p.locator('#gFurn [data-fid="display_bed"]').getAttribute('opacity'),'.25');
   assert.equal(await p.locator('#gFurn [data-fid="display_light"]').getAttribute('opacity'),null);
   assert.match(await p.locator('[data-ceiling-level]').textContent(),/底部距地砖 2400 mm/);
   assert.equal(await p.evaluate(()=>document.querySelector('#gCeilings').nextElementSibling.id),'gLabels','ceiling drawn above furniture and walls');
   const hit=await p.evaluate(()=>{const c=state.ceilings.items.find(c=>c.regionId==='display_area'&&c.kind==='profile'),points=FurnishCeiling.footprint(c),a=points[0],b=points[1],pt=new DOMPoint((a[0]+b[0])/2,(a[1]+b[1])/2).matrixTransform(document.querySelector('#gCeilings').getScreenCTM());return {x:pt.x,y:pt.y};});await p.mouse.click(hit.x,hit.y);assert.equal(await p.evaluate(()=>ui.sel?.kind),'ceiling','real contour click selects ceiling');
   assert.equal(await p.locator('[data-ceiling-highlight]').count(),2,'complete region highlighted');
   assert.equal(await p.evaluate(()=>document.querySelector('#plan').lastElementChild.id),'gCeilingSelection');
   assert.equal(await p.locator('#gCeilingSelection').getAttribute('pointer-events'),'none');
   await p.screenshot({animations:'disabled',path:path.join(run,mode+'-selection.png')});
   assert.ok(await p.evaluate(()=>{const out=preparePlanSVG().svg;return !out.querySelector('#gCeilingSelection,[data-ceiling-target]')&&out.querySelector('[data-ceiling-level]')&&out.querySelector('#gFurn [data-fid="display_bed"]').getAttribute('opacity')==='.25';}),'export retains mode and excludes edit overlays');
   await toggle('furniture');assert.equal(await p.locator('[data-ceiling-id]').first().getAttribute('fill'),'none');assert.equal(await p.locator('[data-ceiling-id]').first().getAttribute('stroke-dasharray'),'6 4');
   assert.equal(await p.locator('#gFurn [data-fid="display_bed"]').getAttribute('opacity'),null);assert.equal(await p.locator('[data-ceiling-level]').count(),0);
   assert.equal(await p.locator('[data-ceiling-highlight]').count(),0,'switching editing modes clears the selection');
   await p.evaluate(()=>{select(null);renderFurn();renderSel();});assert.equal(await p.locator('[data-ceiling-highlight]').count(),0);
   await toggle('ceiling');await p.evaluate(()=>{renderFurn();renderSel();});assert.equal(await p.locator('#gFurn [data-fid="display_bed"]').getAttribute('opacity'),'.25','partial redraw retains mode');
   await p.evaluate(()=>{state.drawing={...(state.drawing||{}),rotation:90};renderAll();fitView();});assert.equal(await p.locator('#gCeilings').getAttribute('transform'),'rotate(90)');
   await p.screenshot({animations:'disabled',path:path.join(run,mode+'-rotation.png')});
   await p.evaluate(()=>{const c=state.ceilings.items[0];FurnishCeilingUI.selectObject(c.id);});
   // Hidden default layer must hide normal drawing, labels and selection together.
   await p.evaluate(()=>{const next=FurnishLayers.update(state,'0',{visible:false});mutate(()=>state.objectLayers=next.objectLayers);});
   assert.equal(await p.locator('[data-ceiling-highlight]').count(),0);assert.equal(await p.locator('[data-ceiling-level]').count(),0);
   assert.ok(await p.evaluate(()=>preparePlanSVG({visibleLayers:false}).svg.querySelector('[data-ceiling-level]')),'complete export restores hidden ceiling labels');
   await p.locator('#undo').click();assert.ok(await p.locator('[data-ceiling-level]').count()>0);
   const data=await p.evaluate(()=>{const packed=FurnishProject.pack({planId:PLAN.id,current:state,designs:[],catalog:[]});const restored=FurnishProject.unpack(packed);return {before:JSON.stringify(state.ceilings),after:JSON.stringify(restored.current.ceilings)};});assert.equal(data.before,data.after,'project roundtrip');
   if(process.env.FURNISH_VERIFY_NARROW){
    await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{closeDrawers();fitView();});await toggle('furniture');await toggle('ceiling');
    const box=await p.locator('.plan-display').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=390,'mode control fits narrow viewport');
    await p.screenshot({animations:'disabled',path:path.join(run,mode+'-mobile.png')});
   }
   assert.equal(await p.locator('[data-model-error]').count(),0,'valid reference furniture');
   await p.evaluate(()=>setLang('en'));assert.equal(await p.locator('[data-plan-mode="ceiling"]').textContent(),'Ceiling');await p.evaluate(()=>setTheme('dark'));
   await p.screenshot({animations:'disabled',path:path.join(run,mode+'-dark-en.png')});
   await p.setViewportSize({width:1500,height:1100});
   const aluminum=await p.evaluate(()=>{
    const C=FurnishCeiling,region={id:'display_aluminum',name:'铝扣板',polygon:[[500,500],[3500,500],[3500,2200],[500,2200]],style:'aluminum',height:2400,thickness:8,center:true,aluminum:{...C.aluminumDefaults(),direction:90,origin:[520,520]},sections:[C.componentPreset('gypsum','low')]};
    const next=C.setRegion({},region),item=next.ceilings.items[0];
    const heater={id:'display_heater',type:'bath_heater_300x600',name:'浴霸',w:300,d:600,h:180,cx:1420,cy:970,rot:90},lamp={...getF('display_light'),cx:2000,cy:1120};
    const plan=FurnishProject.effectivePlan(PLAN,state);
    for(const f of [heater,lamp])f.mountHeight=2398-FurnishProducts.floorBase(plan,f,[heater,lamp]).z;
    mutate(()=>{state.ceilings=next.ceilings;state.furniture=[heater,lamp];});
    const count=C.aluminumLayout(item).panels.flatMap(p=>p.polygons).length;
    return {id:item.id,count};
   });
   const panels=p.locator('[data-ceiling-panels]');
   assert.equal(await panels.getAttribute('pointer-events'),'none','panel outlines cannot steal selection');
   assert.equal((await panels.locator('[data-ceiling-panel-edges]').getAttribute('d')).match(/M/g).length,aluminum.count-1,'the heater replaces one complete panel');
   assert.equal(await panels.locator('[data-ceiling-panel-device]').getAttribute('data-ceiling-panel-device'),'display_heater');
   assert.equal(await panels.locator('[data-ceiling-panel-hole]').getAttribute('cy'),'1120');
   assert.match(await panels.locator('[clip-path]').getAttribute('clip-path'),/ceiling-panel-holes/);
   assert.equal(await p.locator(`[data-ceiling-id="${aluminum.id}"]`).getAttribute('stroke-dasharray'),null,'aluminum outer boundary is solid');
   await p.evaluate(()=>mutate(()=>getF('display_light').cy+=60));
   assert.equal(await panels.locator('[data-ceiling-panel-hole]').getAttribute('cy'),'1180','moving a lamp updates its opening');
   await p.locator('#undo').click();
   assert.equal(await panels.locator('[data-ceiling-panel-hole]').getAttribute('cy'),'1120');
   await p.evaluate(()=>{const next=FurnishLayers.update(state,'0',{visible:false});mutate(()=>state.objectLayers=next.objectLayers);});
   assert.equal(await panels.isHidden(),true);
   assert.ok(await p.evaluate(()=>{
    const selector='[data-ceiling-panels]',visible=preparePlanSVG().svg.querySelector(selector),all=preparePlanSVG({light:true,visibleLayers:false}).svg.querySelector(selector);
    return visible.style.display==='none'&&all.style.display===''&&all.querySelector('[data-ceiling-panel-edges]').getAttribute('stroke')===PAL_LIGHT.winLine;
   }),'export keeps panel geometry and respects layer and palette options');
   await p.locator('#undo').click();
   await toggle('furniture');assert.equal(await panels.count(),0);
   await toggle('ceiling');assert.equal(await panels.isVisible(),true);
   await p.screenshot({animations:'disabled',path:path.join(run,mode+'-aluminum.png')});
   assert.deepEqual(errors,[]);results.push({mode,status:'PASS'});
  }catch(e){await p.screenshot({animations:'disabled',path:path.join(run,mode+'-failure.png')});throw e;}finally{await ctx.close();}
 }}finally{await browser?.close();await server?.close();fs.writeFileSync(path.join(run,'results.json'),JSON.stringify(results,null,2));job.finish(results.length===2);console.log('Evidence: '+run);}
 console.log('PASS 2D plan modes, aluminum contours and openings, persistence, layering, selection, exports, rotation over HTTP/file://');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
