 'use strict';
// All archive API requests are intercepted; only fresh browser caches may change.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),V=require('../scripts/lib/browser-verification.cjs');
(async()=>{
 const server=await V.staticServer(V.projectRoot),browser=await V.loadPlaywright().chromium.launch(V.configuration().launchOptions);
 const output=path.join(V.projectRoot,'verification.noindex/playwright/file-menu');fs.mkdirSync(output,{recursive:true});
 try{for(const protocol of ['http','file']){
  const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),page=await context.newPage(),errors=[];let requests=0;
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/api/furnish/**',route=>{requests++;const endpoint=new URL(route.request().url()).pathname;
   const workspace=JSON.parse(fs.readFileSync(path.join(V.projectRoot,'tests/fixtures/fictional-workspace.furnish.json'),'utf8')).workspace;
   const storage={file:'D:/1601装修/Furnish项目/workspace.furnish.json',savedAt:Date.now(),directory:'D:/1601装修/Furnish项目',retention:'30 天'};
   return route.fulfill({json:endpoint.endsWith('/workspace')?{workspace,revision:'menu-fixture',storage}:endpoint.endsWith('/storage')?storage:[]});
  });
  await page.goto(protocol==='http'?server.baseURL+'index.html':pathToFileURL(path.join(V.projectRoot,'index.html')).href);
  await page.locator('#repository-loading').waitFor({state:'hidden'});
  assert.equal(await page.locator('[data-file-tab],#manageDesigns,#saveDesign,#file-pane-history').count(),0);
  assert(await page.locator('header #saveMenu #saved').isVisible());assert((await page.locator('#saved').innerText()).length>0);
  await page.locator('#saveMenu>summary').click();assert(await page.locator('#file-save-status').isVisible());
  await page.locator('#storage-settings').click();assert.equal(await page.locator('#saveMenu').getAttribute('open'),null);
  if(protocol==='http'){await page.locator('#storage-retry').waitFor({state:'visible'});await page.locator('#dlgClose').click();
   // Save failure and retry remain truthful after moving the indicator into the header.
   await page.evaluate(()=>{window.testClient=repositoryClient;repositoryClient={status:{mode:'error',message:'验收：磁盘不可写'},schedule(){},async retry(){window.testRetried=true;}};syncSaved();});
   assert(await page.locator('#saved').evaluate(el=>el.classList.contains('err')));
   await page.locator('#saveMenu>summary').click();assert((await page.locator('#file-save-status').innerText()).includes('磁盘不可写'));
   await page.locator('#storage-settings').click();await page.locator('#storage-retry').click();await page.waitForFunction(()=>window.testRetried);await page.locator('#dlgClose').click();
   await page.evaluate(()=>{repositoryClient=window.testClient;delete window.testClient;syncSaved();});
  }else{assert.equal(await page.locator('#storage-directory').count(),0);assert.equal(requests,0);}
  const stage=async id=>{
   const button=page.locator(`[data-project-stage="${id}"]`);
   if(await button.getAttribute('aria-current')!=='step')await button.click();
  };
  const action=id=>page.locator(`[data-project-action="${id}"]`).click();
  await stage('delivery');
  await page.locator('#fileMenu>summary').click();assert.equal((await page.locator('#fileMenu>summary').innerText()).trim(),'其他导出');
  assert.equal(await page.locator('#fileMenu #importJson,#fileMenu #purchaseList').count(),0);
  for(const id of ['file-dxf','exportPng','exportCsv','printPlan'])assert(await page.locator('#'+id).isVisible(),id);
  const download=page.waitForEvent('download');await page.locator('#exportCsv').click();await download;assert.equal(await page.locator('#fileMenu').getAttribute('open'),null);
  // Move a real full-project download through the visible import entry, including named designs.
  await page.evaluate(()=>{store.designs=store.designs.filter(d=>d.planId!==PLAN.id);for(const [id,name,editable] of [['transfer-a','迁移方案 A',true],['transfer-b','迁移方案 B',true],['transfer-history','迁移前历史',false]])store.designs.push({id,name,planId:PLAN.id,editable,ts:Date.now(),work:JSON.parse(snap())});renderDesigns();});
  await page.locator('#moreMenu>summary').click();await page.locator('#project-backup').click();assert.match(await page.locator('#file-project-scope').innerText(),/2 个设计方案/);
  const projectDownload=page.waitForEvent('download');await page.locator('#pr-export').click();const projectFile=await projectDownload;await page.locator('#dlgClose').click();
  const projectPath=await projectFile.path(),packed=JSON.parse(fs.readFileSync(projectPath,'utf8'));assert.equal(packed.format,'furnish-project');assert.equal(packed.payload.designs.length,3);
  const choose=async file=>{await stage('source');const chooser=page.waitForEvent('filechooser');await action('source-import');await (await chooser).setFiles(file);};
  await page.evaluate(()=>{store.designs=[];delete store.activeDesigns?.[PLAN.id];renderDesigns();});await choose(projectPath);
  assert((await page.locator('#project-import-preview').innerText()).includes('2 份设计方案 · 1 份历史记录'));
  await page.locator('#import-design-list>summary').click();assert((await page.locator('#import-design-list').innerText()).includes('迁移方案 B'));
  await page.getByRole('button',{name:'导入并打开',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>store.designs.filter(d=>d.planId===PLAN.id&&d.editable).map(d=>d.name)),['迁移方案 A','迁移方案 B']);
  assert.equal(await page.locator('#design-select option').count(),3);
  const beforeRejected=await page.evaluate(()=>JSON.stringify(store));
  await choose({name:'workspace.furnish.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'furnish-workspace'}))});
  const importError=page.locator('#dlgBody [role="alert"]');await importError.waitFor();assert.match(await importError.innerText(),/这是自动保存的整个工作区文件/);assert.equal(await page.evaluate(()=>JSON.stringify(store)),beforeRejected);
  // Legacy layout files remain accepted and explicitly disclose that no named designs are included.
  const retry=page.waitForEvent('filechooser');await page.getByRole('button',{name:'重新选择文件',exact:true}).click();
  await (await retry).setFiles({name:'old-layout.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...packed.payload.current,plan:packed.payload.planId}))});
  await page.locator('#project-import-preview').waitFor();assert((await page.locator('#project-import-preview').innerText()).includes('仅包含当前布置'));await page.locator('#dlgClose').click();
  await page.locator('#moreMenu>summary').click();assert(await page.locator('#moreMenu #project-backup').isVisible());assert.equal(await page.locator('#moreMenu #recoveryPoints,#moreMenu #importJson').count(),0);
  assert.equal(await page.locator('#moreMenu #repository-recovery').count(),protocol==='http'?1:0);
  await page.locator('.file-maintenance>summary').click();await page.locator('#resetMenu').click();assert(await page.locator('#dlg').isVisible());await page.locator('#dlgClose').click();
  await stage('design');
  const manage=page.locator('#bar-manage-designs');
  await manage.click();
  await page.locator('#design-manager-tab-designs').click();
  await page.getByRole('article').filter({hasText:'迁移方案 A'}).getByRole('button',{name:'版本历史',exact:true}).click();
  assert.match(await page.locator('#dlgTitle').innerText(),/迁移方案 A · 版本历史/);
  assert(await page.locator('#recovery-create').isVisible());await page.locator('#dlgClose').click();
  await page.evaluate(()=>{hist=[{planId:PLAN.id,ts:Date.now(),n:state.furniture.length,reason:'入口验收',data:{...JSON.parse(snap()),designNote:'snapshot restored'}}];});
  const note=await page.evaluate(()=>state.designNote);await manage.click();await page.locator('#design-manager-tab-history').click();await page.locator('#design-history').click();await page.locator('[data-recovery-preview]').click();
  await page.locator('#dlgActions').getByRole('button',{name:'恢复当前布置',exact:true}).click();assert.equal(await page.evaluate(()=>state.designNote),'snapshot restored');await page.evaluate(()=>undo());assert.equal(await page.evaluate(()=>state.designNote),note);
  const viewports=[{width:1440,height:1000}];
  if(process.argv.includes('--narrow'))viewports.push({width:932,height:900},{width:390,height:844});
  for(const viewport of viewports){
   await page.setViewportSize(viewport);await page.waitForTimeout(150);
   for(const id of ['saveMenu','fileMenu','moreMenu']){
    if(id==='fileMenu')await stage('delivery');
    await page.locator('#'+id+'>summary').click();await page.waitForTimeout(50);
    const box=await page.locator('#'+id+'>.menu-pop').boundingBox();assert(box.x>=0&&box.x+box.width<=viewport.width+1&&box.y+box.height<=viewport.height+1,JSON.stringify({id,box}));
    assert.equal(await page.locator('#saveMenu[open],#fileMenu[open],#moreMenu[open]').count(),1);
    await page.screenshot({path:path.join(output,protocol+'-'+viewport.width+'-'+id+'.png')});
    await page.keyboard.press('Escape');assert.equal(await page.locator('#'+id).getAttribute('open'),null);assert(await page.locator('#'+id+'>summary').evaluate(el=>el===document.activeElement));
   }
  }
  await page.reload();await page.locator('#repository-loading').waitFor({state:'hidden'});assert(await page.locator('#saved').isVisible());if(process.argv.includes('--narrow')){await page.locator('#design-actions-menu>summary').click();assert(await page.locator('#design-actions-menu [data-design-command="manage"]').isVisible());}else assert(await page.locator('#bar-manage-designs').isVisible());
  if(protocol==='file')assert.equal(requests,0);assert.deepEqual(errors,[]);await context.close();console.log('PASS '+protocol+': stage export and project transfer, separate save and preferences, save failure/retry, downloads, recovery/undo, reset, keyboard and menu bounds');
 }}finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
