'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const V=require('../scripts/lib/browser-verification.cjs'),{createRun}=require('../scripts/lib/test-artifacts.cjs');
async function main(){
 const root=path.resolve(__dirname,'..'),job=createRun({prefix:'workspace-nav-'});
 console.log(job.dir);
 let browser,server,passed=false;
 try{
  const dir=job.workspace('workspace',root,{privateProjects:false,files:['index.html','manifest.webmanifest']});
  server=await V.staticServer(dir);
  browser=await V.loadPlaywright().chromium.launch(V.configuration().launchOptions);
  for(const [mode,url] of [['file',pathToFileURL(path.join(dir,'index.html')).href],['http',server.baseURL]]){
   const page=await browser.newPage({viewport:{width:1440,height:950}});
   const errors=[];
   page.on('pageerror',error=>{console.error(error);errors.push(error.message);});
   page.setDefaultTimeout(5000);
   const click=selector=>page.locator(selector).first().click();
   const action=id=>click('[data-project-action="'+id+'"]');
   const tool=require('./helpers/workspace-menu.cjs')(page);
   const shot=async label=>{await page.waitForTimeout(250);await page.screenshot({path:path.join(job.dir,mode+'-'+label+'.png')});};
   const snapshot=()=>page.evaluate(()=>snap());
   try{
    await page.goto(url);
    await click('[data-project-stage="design"]');
    await page.waitForFunction(()=>!repositoryBooting);
    const before=await snapshot();
    await shot('design');
    const handle=page.locator('#properties-resize');
    const width=()=>handle.getAttribute('aria-valuenow').then(Number);
    const original=await width();
    await handle.press('ArrowLeft');assert.equal(await width(),original+10);
    await handle.press('ArrowRight');assert.equal(await width(),original);
    await click('#workspace-search');await page.fill('#cmdIn','网络分析报告');
    assert.equal(await page.locator('#cmdList .cmd-it').count(),1);
    await page.fill('#cmdIn','水电与灯光 智能排灯');
    assert.ok(await page.locator('#cmdList').getByText('智能排灯').first().isVisible());
    await page.keyboard.press('Enter');
    await page.locator('#lr-room').waitFor();
    assert.equal(await page.innerText('#dlgTitle'),'智能排灯');
    await page.fill('#lr-cols','5');await page.keyboard.press('Control+k');
    assert.ok(await page.locator('#editor-strip input[type=search]').evaluate(el=>el===document.activeElement));
    assert.equal(await page.inputValue('#lr-cols'),'5');
    assert.ok(await page.isHidden('#cmd'));
    await click('#dlgClose');
    await page.evaluate(()=>selectIds([state.furniture[0].id]));
    await click('.property-jumps button:last-child');
    assert.equal(await page.isChecked('#ut-device'),true);
    await click('#dlgClose');
    await page.locator('.property-jumps').getByText('资料',{exact:true}).click();
    assert.ok(await page.locator('[data-property-fold="identity"]').evaluate(el=>el.open));
    await page.evaluate(()=>select(null));
    assert.deepEqual(await page.locator('#project-stage-actions [data-project-action]').allTextContents(),['硬装','家具布置','水电与灯光','材质','入住体验','效果与表现','预算与采购','校核','比较方案']);
    assert.equal(await page.locator('aside.lib [data-work-tool],[data-tool="demolish"]').count(),0);
    await page.locator('[data-project-action="design-finishes"]').press('Enter');
    await page.keyboard.press('End');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.workTool),'ceiling-studio');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.projectAction),'design-finishes');
    for(const id of ['finishes','canvas','services','materials','experience','budget','space']){
     await action('design-'+id);
     assert.ok(await page.locator('#workspace-tools[data-section="design-'+id+'"] button:visible').first().isVisible(),id);
    }
    await tool('space');await shot('review');
    await page.locator('[data-index-issue]').first().click();
    assert.ok(await page.evaluate(()=>!!ui.sel));
    await tool('products');
    const product=page.locator('#delivery-review-rows [data-kind="spec"]').first();
    if(await product.isVisible()){
     await product.click();await page.locator('#prod-select').waitFor();
     assert.equal(await page.getAttribute('#dlg','data-workspace-action'),'design-space');
     await click('#dlgClose');await page.locator('#delivery-review-rows').waitFor();
    }
    await click('#dlgClose');
    for(const [id,section,title,selector] of [['design-living','space','全屋体检','#lr-list'],['path','experience','生活动线与站位','#lr-path']]){
     await tool(id,section);
     assert.equal(await page.innerText('#dlgTitle'),title);
     assert.ok(await page.isVisible(selector));
     if(id==='design-living'){
      const counts=(await page.locator('[data-review-category] b').allTextContents()).map(Number);
      assert.equal(counts.length,6);assert.equal(counts[0],counts.slice(1).reduce((a,b)=>a+b,0));
      for(const key of ['usage','systems','structure','buying','space','all']){
       await click('[data-review-category="'+key+'"]');
       const total=Number(await page.innerText('[data-review-category="'+key+'"] b'));
       assert.equal(await page.locator('#lr-list .lr-row').count(),total);
      }
     }
     assert.equal(await page.locator('#lr-room,[id^=lr-tab]').count(),0);
     await click('#dlgClose');
    }
    await action('design-services');await tool('lights');
    assert.equal(await page.locator('#lr-profile,#lr-list,#lr-path,[id^=lr-tab]').count(),0);
    await click('#dlgClose');await tool('electrical');
    const dock=page.locator('aside.lib #electrical-list-dock');
    await dock.waitFor();
    assert.equal(await page.locator('[data-work-tool="points"]').count(),0);
    assert.match(await page.innerText('.electrical-panel h3'),/电位预留/);
    assert.equal(await page.isVisible('#electrical-panel-list'),false);
    assert.equal(await page.isVisible('#electrical-show-points'),false);
    await shot('services');
    await click('#electrical-list-close');
    await page.locator('#lib[data-panel-library]').waitFor();
    await click('#electrical-show-points');await dock.waitFor();
    for(const alias of ['插座清单','插座与开关','电位预留']){
     await page.evaluate(()=>openCmd());await page.fill('#cmdIn',alias);
     const result=page.locator('#cmdList .cmd-it').filter({hasText:'电位预留'});
     assert.equal(await result.count(),1);
     await result.click();await dock.waitFor();
    }
    await tool('water');await page.locator('[data-water-new]').first().waitFor();
    assert(await dock.isHidden());
    await tool('electrical');await dock.waitFor();
    await click('#electrical-wiring');await page.locator('#wiring-back').waitFor();
    assert(await dock.isHidden());
    await tool('electrical');await dock.waitFor();
    await tool('design-utilities');await click('#dlgClose');
    await action('design-canvas');
    await action('design-effects');await tool('capture');
    await page.waitForSelector('#presentation-preview img');
    assert.equal(await page.getAttribute('#dlg','data-workspace-action'),'design-effects');
    await click('#dlgClose');
    await action('design-canvas');
    await action('design-budget');await tool('budget');
    assert.equal(await page.innerText('#dlgTitle'),'工程预算');
    assert.equal(await page.isVisible('.canvas-rail'),false);
    for(const [view,title] of [['orders','订单与到货'],['purchases','家具家电采购清单']]){
     await click('[data-budget-view="'+view+'"]');assert.equal(await page.innerText('#dlgTitle'),title);
    }
    await click('#dlgClose');await page.locator('.canvas-rail').waitFor();
    await click('[data-project-stage="delivery"]');
    await shot('delivery');
    await click('#contractor-thumbs');
    await click('.sheet-choice input');await page.locator('.sheet-choice input').nth(1).click();
    const download=page.waitForEvent('download');
    await click('#contractor-download-print');
    const output=await download;
    assert.match(output.suggestedFilename(),/选页/);
    const html=require('node:fs').readFileSync(await output.path(),'utf8');
    const manifest=JSON.parse(html.match(/id="furnish-drawing-manifest">([^<]+)</)[1]);
    assert.deepEqual(manifest.sheets.map(s=>s.number),['PL-01','PL-02']);
    assert.equal(await page.evaluate(()=>FurnishPresentationUI.deliveryProgress().generated),0);
    await click('#contractor-clear');await click('#contractor-thumbs');
    await action('delivery-presentation');await click('#presentation-preview-show');await click('#dlgClose');
    await action('delivery-utilities');
    assert.equal(await page.locator('#ut-create,#ut-tab0').count(),0);
    await page.locator('#ut-csv').waitFor();await click('#ut-tab1');await page.locator('#ut-report').waitFor();
    await click('#dlgClose');
    await action('delivery-report');await click('#dlgClose');
    await action('delivery-records');await shot('records');
    assert.equal(await snapshot(),before);
    await click('#record-version');await page.fill('#presentation-version','导航测试');
    await click('#dlgActions .primary');await click('#dlgClose');
    await click('[data-project-stage="design"]');
    const after=await snapshot();assert.notEqual(before,after);
    await click('#undo');assert.equal(await snapshot(),before);
    await click('#redo');assert.equal(await snapshot(),after);
    await page.waitForTimeout(1800);await page.reload();await page.waitForFunction(()=>!repositoryBooting);
    assert.equal(await snapshot(),after);
    await click('[data-project-stage="design"]');
    await tool('electrical','services');
    await tool('lighting','services');
    for(const restore of [false,true]){
     if(restore){await page.reload();await page.waitForFunction(()=>!repositoryBooting);await click('[data-project-stage="design"]');}
     assert.equal(await page.evaluate(()=>ui.planMode),'lighting');
     assert.equal(await page.isDisabled('#tgLib'),true);
     assert.equal(await page.getAttribute('#tgLib','aria-expanded'),'false');
     assert.equal(await page.evaluate(()=>!!panes.hideLib),false);
    }
    await shot('lighting-restored');
    await action('design-canvas');
    assert.equal(await page.isEnabled('#tgLib'),true);
    assert.equal(await page.getAttribute('#tgLib','aria-expanded'),'true');
    assert.equal(await snapshot(),after);
    assert.deepEqual(errors,[]);
    console.log(mode,'passed');
   }catch(e){await shot('failure');throw e;}
   finally{await page.close();}
  }
  passed=true;
 }finally{await browser?.close();await server?.close();job.finish(passed);}
}
main().catch(e=>{console.error(e.stack.slice(0,1400));process.exitCode=1;});
