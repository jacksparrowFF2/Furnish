'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const V=require('../scripts/lib/browser-verification.cjs'),{createRun}=require('../scripts/lib/test-artifacts.cjs');
async function checkContrast(page,selector,minimum){
 const ratios=await page.evaluate(selector=>{
  const luminance=css=>{
   const [r,g,b]=css.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
   return .2126*r+.7152*g+.0722*b;
  };
  return [...document.querySelectorAll(selector)].map(el=>{
   let surface=el;
   while(getComputedStyle(surface).backgroundColor==='rgba(0, 0, 0, 0)')surface=surface.parentElement;
   const fg=luminance(getComputedStyle(el).color),bg=luminance(getComputedStyle(surface).backgroundColor);
   return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
  });
 },selector);
 assert.ok(ratios.length>=minimum&&ratios.every(r=>r>=4.5),selector+' contrast '+ratios);
}
const checkStudioHeader=page=>checkContrast(page,'#dlgTitle,#dlgClose,.dlg-head #editor-strip button',2);
async function main(){
 const root=path.resolve(__dirname,'..'),job=createRun({prefix:'professional-ui-'});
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
    assert.ok(await page.locator('#impact-return').isHidden());
    for(const [section,id,profile] of [
     ['canvas','wardrobe','wardrobe'],['finishes','tile','tiles'],['finishes','ceiling-studio','ceiling'],
     ['services','network','network'],['services','design-utilities','utilities'],['experience','path','living']
    ]){
     await action('design-'+section);await tool(id);
     assert.equal(await page.getAttribute('#dlg','data-studio'),profile,id);
     await checkStudioHeader(page);
     if(profile==='ceiling'){
      assert.ok(await page.locator('#dlgActions').isHidden());
      assert.ok(await page.locator('.ceiling-studio-grid').evaluate(el=>el.scrollTop===0&&el.getBoundingClientRect().bottom<=document.querySelector('.ceiling-studio-footer').getBoundingClientRect().top));
      await click('[data-design-uniform] summary');
      assert.ok(await page.locator('[data-design="uniform-distance"]').isVisible());
      await click('[data-design-uniform] summary');
      await page.locator('.ceiling-studio-grid').evaluate(el=>el.scrollTop=0);
     }
     if(profile==='network'){
      await page.evaluate(()=>setTheme('dark'));await checkStudioHeader(page);
      await page.evaluate(()=>setTheme('light'));
     }
     await shot(profile);
     const toggle=page.locator('#editor-strip [aria-pressed]');
     if(await toggle.count()){
      await toggle.click();await shot(profile+'-canvas');await toggle.click();
     }
     await click('#dlgClose');
    }
    assert.equal(await snapshot(),before);
    await action('design-finishes');await tool('presets');
    await click('[data-preset-new]');await shot('preset');
    assert.equal(await page.getAttribute('#dlg','data-studio'),'preset');
    await click('#dlgClose');await click('[data-preset-close]');
    await action('design-services');await tool('electrical');await page.fill('#point-search','面板');await click('#electrical-list-close');
    await action('design-canvas');
    await page.selectOption('#workspace-room',{index:1});
    await page.evaluate(()=>selectIds([state.furniture[0].id]));
    await page.locator('.property-jumps').getByText('采购',{exact:true}).click();
    await page.fill('#purchase-note','保留草稿');
    await page.selectOption('#purchase-sort','subtotal');await shot('procurement');
    assert.equal(await page.inputValue('#purchase-note'),'保留草稿');
    await click('#purchase-add-budget');await page.fill('#cost-price','200');await click('#cost-add');
    assert.equal(await page.textContent('#cost-error'),'');
    const linked=await page.inputValue('#cost-locations select');
    await click('#cost-locations button');
    assert.equal(await page.evaluate(()=>ui.sel.id),linked);
    await page.locator('.property-jumps button').filter({hasText:'预算 ·'}).first().click();
    assert.equal(await page.inputValue('#cost-price'),'200');
    await click('#dlgClose');await click('#undo');
    assert.equal(await snapshot(),before);
    await action('design-space');await tool('space');
    await page.locator('[data-index-issue]').first().waitFor();
    assert.ok(await page.locator('#workspace-index,.issue-index,[data-index-issue]').evaluateAll(rows=>rows.every(el=>el.scrollWidth<=el.clientWidth+1)),'room and issue text wraps within the review list');
    await page.locator('[data-index-issue]').last().click();
    assert.equal(await page.locator('#panel .space-card').count(),1);
    await click('[data-space-filter="all"]');
    assert.equal(await page.inputValue('.issue-controls select:first-child'),'all');
    await page.locator('.issue-controls select').nth(2).selectOption({index:1});
    await click('[data-index-issue]');
    await action('design-canvas');
    await page.evaluate(async()=>{
     const c=FurnishPresentation,doc=c.data(state);
     const first=await FurnishPresentationUI.capture();
     await setView('3d');
     const second=await FurnishPresentationUI.capture();
     await View3D.automationCamera({preset:'top'});
     doc.pages=[first,second].map((capture,i)=>({...c.page(uid()),title:'讲解图 '+i,capture:{...capture,sourceKey:'p1-0000000000000000'}}));
     mutate(()=>state.presentation=doc);
     await View3D.automationReady();
     FurnishPresentationUI.open();
    });
    await page.evaluate(()=>{
     closeDialog();
     mutate(()=>state.presentation.pages[1].furnitureIds=['missing-reference']);
     FurnishPresentationUI.open();
    });
    const broken=await snapshot();
    await click('#refresh-slides');
    await page.waitForFunction(()=>!document.querySelector('.slide-progress'));
    assert.match(await page.textContent('#presentation-error'),/关联对象/);
    assert.equal(await snapshot(),broken);
    await page.evaluate(()=>{closeDialog();undo();FurnishPresentationUI.open();});
    if(mode==='http'){
     await page.evaluate(async()=>{closeDialog();await setView('2d');FurnishDesignUI.showStage('delivery');toast('交付提示');});
     await checkContrast(page,'#toast',1);
     await page.evaluate(()=>FurnishPresentationUI.open());
    }
    const pose=()=>page.evaluate(async()=>{await View3D.automationReady();return View3D.automationCamera();});
    const prior=mode==='file'?await pose():null,old=await snapshot();
    await shot('presentation');
    await click('#refresh-slides');
    await page.waitForFunction(()=>!document.querySelector('.slide-progress'),null,{timeout:60000});
    assert.equal(await page.textContent('#presentation-error'),'');
    assert.ok(await page.isDisabled('#refresh-slides'));
    await click('#dlgClose');
    const after=await snapshot();
    assert.notEqual(old,after);
    if(!prior){
     assert.equal(await page.evaluate(()=>is3D()),false);
     await click('[data-project-stage="design"]');
    }
    const camera=prior?await pose():null;
    if(prior)for(const p of ['target','position'])for(const axis of ['x','y','z'])assert.ok(Math.abs(camera[p][axis]-prior[p][axis])<0.01);
    assert.deepEqual(JSON.parse(old).scene3d,JSON.parse(after).scene3d);
    await click('#undo');assert.equal(await snapshot(),old);
    await click('#redo');assert.equal(await snapshot(),after);
    await page.evaluate(async()=>{
     await setView('2d');
     const api=FurnishPresentationUI;
     const {manifest}=FurnishContractorExport.current();
     for(const version of ['v1','v2'])api.rememberExport('contractor-pdf',{...manifest,version});
     api.records();
    });
    assert.equal(await page.locator('[data-receipt]').count(),2);
    assert.equal(await page.evaluate(()=>FurnishPresentationUI.deliveryProgress().generated),1);
    await click('[data-receipt]');await shot('history');
    assert.ok((await page.textContent('.delivery-ledger')).includes('图页一致'));
    await click('#dlgClose');
    assert.equal(await snapshot(),after);
    await page.waitForTimeout(1800);await page.reload();await page.waitForFunction(()=>!repositoryBooting);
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
