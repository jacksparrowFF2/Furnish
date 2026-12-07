/* Desktop and offline acceptance of the first project workflow integration. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {_electron,chromium}=require('playwright');
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const {desktopExecutable}=require('../scripts/launch-desktop.cjs');
const root=path.resolve(__dirname,'..');
const legacy=path.join(root,'tests/fixtures/beam-heights-project.json');
function drawing(){
 const corners=[[0,0],[6400,0],[6400,4500],[0,4500]];
 const lines=corners.flatMap(([x,y],i)=>{
  const [a,b]=corners[(i+1)%corners.length];
  return [0,'LINE',8,'隔墙',10,x,20,y,11,a,21,b];
 });
 return [0,'SECTION',2,'ENTITIES',...lines,0,'ENDSEC',0,'EOF',''].join('\n');
}
async function freePort(){
 const server=http.createServer();
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const port=server.address().port;
 await new Promise(resolve=>server.close(resolve));
 return port;
}
async function stage(page,id){
 const button=page.locator(`[data-project-stage="${id}"]`);
 if(await button.getAttribute('aria-current')!=='step')await button.click();
}
const action=(page,id)=>page.locator(`[data-project-action="${id}"]`).click();
async function ready(page){
 await page.waitForFunction(()=>!repositoryBooting);
 await page.locator('#repository-loading').waitFor({state:'hidden'});
}
async function toolbar(page,job,mode){
 const layout=await page.evaluate(()=>{
  const bounds=selector=>document.querySelector(selector).getBoundingClientRect().toJSON();
  const color=selector=>getComputedStyle(document.querySelector(selector)).backgroundColor;
  return {
   frame:bounds('.workspace-toolbar'),project:bounds('.project-bar'),actions:bounds('#project-stage-actions'),edit:bounds('#designBar'),stage:bounds('#stage'),
   projectColor:color('.project-bar'),editColor:color('#designBar'),
   radii:['.workspace-toolbar','#stage','aside.lib','aside.right','.canvas-rail','#electrical-list-dock'].map(selector=>getComputedStyle(document.querySelector(selector)).borderRadius),
  };
 });
 for(const row of [layout.project,layout.actions,layout.edit]){
  assert.equal(row.left,layout.frame.left);
  assert.equal(row.right,layout.frame.right);
 }
 assert.equal(layout.project.bottom,layout.actions.top);
 assert.equal(layout.actions.bottom,layout.edit.top);
 assert.ok(layout.edit.bottom<layout.stage.top);
 assert.notEqual(layout.projectColor,layout.editColor);
 assert.deepEqual(layout.radii,Array(6).fill('8px'));
 await page.locator('#project-identity').click();
 await page.locator(mode==='desktop'?'#project-switcher-panel:not([hidden])':'#gallery').waitFor();
 await page.keyboard.press('Escape');
 await page.locator('#showMenu>summary').click();
 await page.locator('#observationLayers').click();
 await page.locator('#layer-sidebar:not([hidden])').waitFor();
 assert.equal(await page.locator('#layer-sidebar').evaluate(el=>getComputedStyle(el).borderRadius),'8px');
 assert.ok(await page.locator('#stage').evaluate(el=>el.getBoundingClientRect().height>0));
 await page.locator('#layer-sidebar-close').click();
 const electrical=page.locator('[data-plan-mode="electrical"]');
 await electrical.click();
 assert.equal(await electrical.getAttribute('aria-pressed'),'true');
 const panel=page.locator('#tgPanel');
 const wasPanelOpen=await panel.getAttribute('aria-expanded')==='true';
 if(!wasPanelOpen)await panel.click();
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-electrical-toolbar.png')});
 await page.locator('#electrical-list').click();
 await page.locator('#electrical-list-dock').waitFor();
 await page.locator('#electrical-list-close').click();
 await page.locator('[data-plan-mode="furniture"]').click();
 if(!wasPanelOpen)await panel.click();
}
async function walk(page,job,mode,copy,surveyCopy,impactCopy,download){
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('dialog',dialog=>dialog.accept());
 await ready(page);
 assert.equal(await page.locator('[data-project-stage]').count(),5);
 assert.equal(await page.locator('#projectWorkspace,#tgSpace,#planBtn').count(),0);
 assert.ok(await page.locator('#fileMenu').isHidden());
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-workflow-header.png')});
 const untouched=await page.evaluate(()=>FurnishRepositoryCore.text(store));
 await toolbar(page,job,mode);
 await stage(page,'source');
 assert.equal(await page.locator('[data-project-stage="source"] strong').innerText(),'项目');
 const importAction=page.locator('[data-project-action="source-import"]'),importFormats=page.locator('#project-import-formats');
 assert.equal(await importAction.innerText(),'导入项目文件');
 assert.equal(await importAction.getAttribute('aria-describedby'),'project-import-formats');
 assert.ok(await importFormats.isVisible());
 assert.deepEqual(await importFormats.locator('span').allTextContents(),['完整项目 .furnish.json','当前布置 .json']);
 const [newButtonBounds,importButtonBounds,libraryButtonBounds,importFormatBounds]=await Promise.all([
  page.locator('[data-project-action="source-new"]').boundingBox(),importAction.boundingBox(),
  page.locator('[data-project-action="source-library"]').boundingBox(),importFormats.boundingBox()
 ]);
 assert.equal(newButtonBounds.y,importButtonBounds.y);
 assert.equal(libraryButtonBounds.y,importButtonBounds.y);
 assert.equal(importButtonBounds.x-newButtonBounds.x-newButtonBounds.width,
  libraryButtonBounds.x-importButtonBounds.x-importButtonBounds.width);
 assert.ok(importFormatBounds.y>=importButtonBounds.y+importButtonBounds.height);
 assert.equal(await importFormats.innerText(),'完整项目 .furnish.json · 当前布置 .json');
 const [fullFormat,layoutFormat]=await Promise.all((await importFormats.locator('span').all()).map(span=>span.boundingBox()));
 assert.equal(fullFormat.y,layoutFormat.y);
 assert.equal(await page.locator('#project-home-actions .primary').innerText(),'新建项目');
 assert.equal(await page.locator('#project-home h1').count(),0);
 assert.equal(await page.locator('[data-project-action="source-directory"]').count(),0);
 if(mode==='desktop'){
  await page.locator('#project-identity').click();
  await page.locator('#project-folder-open').click();
  await page.locator('#project-directory').waitFor();
  assert.equal(await page.locator('#dlgTitle').innerText(),'打开项目文件夹');
  await page.keyboard.press('Escape');
 }
 assert.ok(await page.locator('#project-home-current').isVisible());
 for(const selector of ['#designBar','#stage','aside.right','#project-stage-actions','#project-backup'])assert.ok(await page.locator(selector).isHidden(),selector);
 assert.equal(await page.locator('[data-project-action="next-survey"],[data-project-action="source-files"]').count(),0);
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-project-home.png')});
 await page.locator('#project-home-current [data-project-resume="design"]').click();
 assert.ok(await page.locator('#stage').isVisible());
 assert.ok(await page.locator('#project-home').isHidden());
 await stage(page,'source');
 assert.equal(await page.evaluate(()=>FurnishRepositoryCore.text(store)),untouched,'navigation writes no design state');
 const library=page.locator('#project-home-library'),libraryButton=page.locator('[data-project-action="source-library"]');
 assert.ok(await library.isHidden());
 await libraryButton.click();
 assert.ok(await library.isVisible());
 assert.ok(await page.locator('#dlg').isHidden());
 assert.equal(await libraryButton.getAttribute('aria-expanded'),'true');
 assert.equal(await library.locator('#gallery-new,#gallery-import').count(),0);
 const libraryLayout=await library.evaluate(el=>{
  const bounds=selector=>$(selector).getBoundingClientRect();
  return {heading:bounds('#project-home-actions').left,current:bounds('#project-home-current').left,
   currentBottom:bounds('#project-home-current').bottom,library:el.getBoundingClientRect().left,
   libraryTop:el.getBoundingClientRect().top,firstCardBottom:bounds('#project-gallery .gentry').bottom,
   viewportBottom:bounds('#project-home').bottom};
 });
 assert.equal(libraryLayout.heading,libraryLayout.current);
 assert.equal(libraryLayout.current,libraryLayout.library);
 assert.ok(libraryLayout.libraryTop>libraryLayout.currentBottom);
 assert.ok(libraryLayout.firstCardBottom<libraryLayout.viewportBottom,'first row actions are visible without scrolling');
 assert.ok(await library.locator('.gcard').first().evaluate(el=>el.classList.contains('on')));
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-project-library.png')});
 const all=await library.locator('.gcard').count(),twoBedrooms=library.locator('[data-gf="2"]');
 await twoBedrooms.click();
 assert.equal(await twoBedrooms.getAttribute('aria-pressed'),'true');
 assert.ok(await library.locator('.gcard').count()<all);
 await page.keyboard.press('Escape');
 assert.ok(await library.isHidden());
 assert.ok(await libraryButton.evaluate(el=>el===document.activeElement));
 if(mode==='desktop')await libraryButton.click();
 else await page.locator('#project-identity').click();
 assert.ok(await library.isVisible());
 await library.locator('[data-gf="all"]').click();
 const current=library.locator('.gentry:has(.gcard.on)'),exported=path.join(job.dir,mode+'-library-export.furnish.json');
 await download(exported,()=>current.locator('[data-plan-export]').click());
 assert.equal(JSON.parse(fs.readFileSync(exported,'utf8')).payload.planId,await page.evaluate(()=>PLAN.id));
 if(mode==='desktop'){
  await current.locator('[data-plan-delete]').click();
  await current.locator('[data-delete-cancel]').click();
 }
 assert.equal(await page.evaluate(()=>FurnishRepositoryCore.text(store)),untouched,'browsing and exporting the library writes no design state');
 await current.locator('.gcard').click();
 assert.ok(await page.locator('#stage').isVisible());
 await stage(page,'source');
 await page.locator('#moreMenu>summary').click();
 await page.locator('#project-backup').click();
 assert.ok(await page.locator('#pr-export').isVisible());
 await page.keyboard.press('Escape');
 await action(page,'source-new');
 assert.ok(await page.locator('#trace-empty').isVisible());
 for(const selector of ['#project-home','.trace-navigation','.trace-sidebar','#trace-canvas'])assert.ok(await page.locator(selector).isHidden(),selector);
 const setup=await page.locator('#trace-empty').boundingBox(),header=await page.locator('.workspace-toolbar').boundingBox();
 assert.equal(setup.width,header.width,'the new project page spans the entire workspace');
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-new-project.png')});
 const imageChooser=page.waitForEvent('filechooser');
 await page.locator('#trace-setup-image').click();
 await (await imageChooser).setFiles({name:'reference.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aDioAAAAASUVORK5CYII=','base64')});
 await page.locator('#trace-canvas image').waitFor();
 assert.ok(await page.locator('.trace-sidebar').isVisible());
 assert.match(await page.locator('#trace-hint').innerText(),/已知长度/);
 await page.locator('#trace-close').click();
 await page.locator('#trace-exit-discard').click();
 assert.equal(await page.evaluate(()=>FurnishRepositoryCore.text(store)),untouched,'discarding a new project leaves current work intact');
 await action(page,'source-new');
 await page.locator('#trace-setup-cancel').click();
 assert.ok(await page.locator('[data-project-action="source-new"]').evaluate(el=>el===document.activeElement));
 await action(page,'source-new');
 await page.locator('#trace-name').fill('工作流 DXF 验收');
 const dxfChooser=page.waitForEvent('filechooser');
 await page.locator('#trace-setup-dxf').click();
 await (await dxfChooser).setFiles({name:'workflow-test.dxf',mimeType:'application/dxf',buffer:Buffer.from(drawing())});
 await page.locator('#dxf-unit').selectOption('1');
 await page.getByRole('button',{name:'导入校验后的户型',exact:true}).click();
 assert.ok(await page.locator('#trace-empty').isHidden());
 assert.ok(await page.locator('#project-stage-actions').isHidden());
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-new-project-editor.png')});
 await page.locator('#trace-finish').click();
 await page.locator('#trace-canvas').waitFor({state:'hidden'});
 assert.equal(await page.locator('[data-project-stage="survey"]').getAttribute('aria-current'),'step');
 assert.equal(await page.evaluate(()=>state.architecture.draft.source),'dxf');
 assert.equal(await page.evaluate(()=>ROOMS.filter(r=>r.counted!==false).length),1);
 assert.match(await page.locator('.project-stage-facts').innerText(),/1 个空间，其中 1 个待设用途/);
 assert.equal(await page.locator('#project-stage-actions .primary').getAttribute('data-project-action'),'survey-list');
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-survey-progress.png')});
 await action(page,'survey-rooms');
 assert.equal(await page.locator('#stage > .trace-work #trace-canvas').count(),1);
 assert.ok(await page.locator('#dlg').isHidden());
 await page.locator('#trace-canvas [data-zone-room]').first().click();
 await page.locator('aside.right #region-inline-use').selectOption('living');
 await page.locator('#region-inline-apply').click();
 await page.locator('#trace-finish').click();
 assert.equal(await page.evaluate(()=>state.architecture.phase),'survey','saving the plan does not lock the baseline');
 await stage(page,'survey');
 assert.equal(await page.locator('#project-stage-actions .primary').getAttribute('data-project-action'),'next-changes');
 await action(page,'next-changes');
 await action(page,'changes-edit');
 await page.locator('#trace-confirm').click();
 await page.locator('#trace-canvas').waitFor({state:'hidden'});
 assert.ok(await page.evaluate(()=>state.architecture.phase==='design'&&!!state.architecture.baseline));
 assert.equal(await page.locator('#project-stage-actions .primary').getAttribute('data-project-action'),'next-design');
 await action(page,'next-design');
 assert.equal(await page.locator('[data-project-action="survey-beam"]').count(),0);
 await action(page,'design-space');
 assert.ok(await page.locator('[data-space-filter]').first().isVisible());
 await stage(page,'delivery');
 assert.ok(await page.locator('#project-stage-actions #fileMenu > summary').isVisible());
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-delivery.png')});
 await action(page,'delivery-presentation');
 await page.locator('#presentation-issue-add').click();
 await page.locator('#presentation-issue-text').fill('现场复尺窗台标高');
 await page.getByRole('button',{name:'保存事项',exact:true}).click();
 await page.locator('#dlgClose').click();
 await action(page,'delivery-draw');
 assert.match(await page.locator('#contractor-general-review summary').innerText(),/全案待确认 · 1 项/);
 await page.locator('#contractor-general-review summary').click();
 assert.ok(await page.locator('#contractor-general-review').getByText('现场复尺窗台标高',{exact:true}).isVisible());
 await page.locator('#contractor-general-review [data-kind="manual"]').click();
 assert.equal(await page.locator('#presentation-issue-text').inputValue(),'现场复尺窗台标高');
 await page.getByRole('button',{name:'返回',exact:true}).click();
 await page.locator('#contractor-sheet-preview').waitFor();
 await page.locator('[data-drawing-sheet="PL-04"]').click();
 assert.equal(await page.locator('#contractor-sheet-preview svg').getAttribute('aria-label'),'PL-04 平面布置图');
 await page.locator('#contractor-release').click();
 await page.locator('#presentation-version').fill('V1 · 图册验收');
 await page.getByRole('button',{name:'记录当前版本',exact:true}).click();
 assert.match(await page.locator('.contractor-source').innerText(),/V1 · 图册验收/);
 assert.equal(await page.locator('[data-drawing-sheet="PL-04"]').getAttribute('aria-pressed'),'true');
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-drawing-preview.png')});
 const output=path.join(job.dir,mode+'-drawings.html');
 await download(output,()=>page.getByRole('button',{name:'下载打印图册',exact:true}).click());
 const html=fs.readFileSync(output,'utf8');
 assert.match(html,/工作流 DXF 验收/);
 assert.match(html,/PL-01/);
 assert.match(html,/PL-10/);
 const manifest=JSON.parse(html.match(/id="furnish-drawing-manifest">([^<]+)<\/script>/)[1]);
 assert.equal(manifest.version,'V1 · 图册验收');
 assert.equal(manifest.planId,await page.evaluate(()=>PLAN.id));
 assert.equal(manifest.caseName,'当前布置');
 assert.equal(manifest.sheets.length,10);
 assert(html.includes('D-'+manifest.contentKey.slice(3)));
 await action(page,'delivery-report');
 await page.locator('#delivery-audience').selectOption('owner');
 assert.match(await page.locator('#delivery-report-status').innerText(),/尚未生成/);
 const report=path.join(job.dir,mode+'-owner-report.html');
 await download(report,()=>page.getByRole('button',{name:'导出成果 HTML',exact:true}).click());
 assert.match(fs.readFileSync(report,'utf8'),/交付版本：V1 · 图册验收/);
 await action(page,'delivery-report');
 await page.locator('#delivery-audience').selectOption('owner');
 assert.match(await page.locator('#delivery-report-status').innerText(),/与本机上次生成一致/);
 await page.locator('#dlgClose').click();
 await page.evaluate(()=>mutate(()=>state.designNote='交付后补充说明'));
 await action(page,'delivery-report');
 await page.locator('#delivery-audience').selectOption('owner');
 assert.match(await page.locator('#delivery-report-status').innerText(),/重新生成/);
 await page.locator('#delivery-audience').selectOption('contractor');
 assert.match(await page.locator('#delivery-report-status').innerText(),/尚未生成/);
 await page.locator('#dlgClose').click();
 console.log('PASS '+mode+' DXF → survey → original structure → printable drawings');

 await stage(page,'source');
 const chooser=page.waitForEvent('filechooser');
 await action(page,'source-import');
 const projectFile=await chooser;
 assert.equal(await projectFile.element().getAttribute('accept'),'.json,.furnish');
 await projectFile.setFiles(copy);
 await page.getByRole('button',{name:'导入并打开',exact:true}).click();
 await page.locator('#dlg').waitFor({state:'hidden'});
 assert.equal(await page.locator('[data-project-stage="design"]').getAttribute('aria-current'),'step');
 await page.waitForFunction(()=>view.s>0&&Number.isFinite(view.x0)&&Number.isFinite(view.y0));
 const existing=await page.evaluate(()=>({id:PLAN.id,count:PLANS.length}));
 await stage(page,'source');
 const restoreChooser=page.waitForEvent('filechooser');
 await action(page,'source-import');
 await (await restoreChooser).setFiles(copy);
 await page.locator('#import-restore-existing').check();
 await page.getByRole('button',{name:'导入并打开',exact:true}).click();
 await page.locator('#dlg').waitFor({state:'hidden'});
 assert.deepEqual(await page.evaluate(()=>({id:PLAN.id,count:PLANS.length})),existing,'explicit restore retains the compatible project identity');
 assert.equal(await page.locator('[data-project-stage="design"]').getAttribute('aria-current'),'step','in-place restore also recomputes the stage');
 const beam=await page.evaluate(()=>state.architecture.draft.beams[0].id);
 assert.ok(await page.evaluate(id=>{
  const b=state.architecture.draft.beams.find(b=>b.id===id);
  return !('bottomHeight' in b)&&FurnishDraft.beamVertical(b,FurnishProject.ceilingHeight(state)).assumed;
 },beam),'legacy unknown beam remains unknown after opening');
 await page.locator('[data-view="3d"]').click();
 await page.waitForFunction(()=>is3D()&&!switching&&document.querySelector('#stage').classList.contains('is3d'),null,{timeout:120000});
 await page.evaluate(async()=>{
  selectIds(['side']);
  const c=await View3D.automationCamera();
  await View3D.automationCamera({mode:'orbit',position:{x:c.position.x+700,y:c.position.y-500,z:c.position.z},target:c.target,focusIds:['side']});
 });
 const camera=()=>page.evaluate(async()=>({camera:await View3D.automationCamera(),selection:ui.sel,lens:FurnishNavigation.cameraFov(),calibration:FurnishNavigation.cameraCalibration()}));
 const before=await camera();
 const layout=await page.evaluate(()=>({baseline:state.architecture.baseline,furniture:state.furniture,version:FurnishProject.formatVersion([state],store.custom)}));
 await stage(page,'survey');
 await action(page,'survey-beam');
 await page.locator('#beam-review-bottom').fill('1850');
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();
 assert.match(await page.locator('#beam-review-error').innerText(),/同时录入/);
 await page.locator('#beam-review-cancel').click();
 assert.deepEqual(await camera(),before,'discarded entry returns with original 3D context');
 await action(page,'survey-beam');
 assert.equal(await page.locator('#beam-review-bottom').inputValue(),'');
 await page.locator('#beam-review-bottom').fill('1850');
 await page.locator('#beam-review-top').fill('2200');
 assert.ok(await page.locator('#dlg').isHidden());
 assert.ok(await page.locator('aside.right .beam-inspector').isVisible());
 await page.screenshot({path:path.join(job.dir,mode+'-beam-review.png')});
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();
 await page.locator('.beam-inspector').waitFor({state:'hidden'});
 await page.waitForFunction(()=>$('#vRestoreWalls').hidden===false);
 const after=await camera();
 const checkPoint=(a,b)=>['x','y','z'].forEach(axis=>assert.ok(Math.abs(a[axis]-b[axis])<1e-6));
 checkPoint(before.camera.position,after.camera.position);
 checkPoint(before.camera.target,after.camera.target);
 for(const key of ['mode','horizontalFov','verticalFov','focusIds','temporaryFocusClipping'])assert.deepEqual(after.camera[key],before.camera[key],key);
 for(const key of ['selection','lens','calibration'])assert.deepEqual(after[key],before[key],key);
 const persisted=()=>page.evaluate(id=>FurnishDraft.beamVertical(PLAN.beams.find(b=>b.id===id),FurnishProject.ceilingHeight(state)),beam);
 assert.equal((await persisted()).bottom,1850);
 assert.deepEqual(await page.evaluate(()=>({baseline:state.architecture.baseline,furniture:state.furniture,version:FurnishProject.formatVersion([state],store.custom)})),layout);
 await page.screenshot({path:path.join(job.dir,mode+'-original-view.png')});
 await page.locator('#undo').click();assert.equal((await persisted()).assumed,true);
 await page.locator('#redo').click();assert.equal((await persisted()).bottom,1850);
 assert.equal(await page.evaluate(()=>saveNow()),true);
 await page.reload();await ready(page);
 assert.equal((await persisted()).bottom,1850);
 assert.deepEqual(errors,[]);
 console.log('PASS '+mode+' legacy project → 3D beam review → same pose and selection → undo, redo and reload');
 await walkSurvey(page,job,mode,surveyCopy);
 await walkImpact(page,job,mode,impactCopy,download);
 assert.deepEqual(errors,[]);
}
function surveyFixture(job){
 const source=JSON.parse(fs.readFileSync(legacy,'utf8'));
 const work=source.payload.current;
 work.rooms.room1.use='unassigned';
 work.architecture.draft.openings.push(
  {id:'review-window',name:'待测窗',wall:'wall1',kind:'window',t:.55,length:1200,side:1,entry:false,sill:900,head:2400,review:'window-height'},
  {id:'review-door',name:'待确认门',wall:'wall0',kind:'door',t:.5,length:900,side:1,entry:true,review:'door-gap'}
 );
 const project=require('../src/core/project-core.js');
 const copy={...project.pack(source.payload),version:source.version};
 assert.equal(project.unpack(copy).current.architecture.draft.openings.length,2);
 const file=path.join(job.dir,'legacy-survey-copy.furnish.json');
 fs.writeFileSync(file,JSON.stringify(copy));
 work.architecture.phase='design';
 work.architecture.baseline=structuredClone(work.architecture.draft);
 const locked=path.join(job.dir,'legacy-locked-survey-copy.furnish.json');
 fs.writeFileSync(locked,JSON.stringify({...project.pack(source.payload),version:source.version}));
 return {file,locked};
}
async function walkSurvey(page,job,mode,{file,locked}){
 const item=(kind,id)=>page.locator(`[data-survey-item][data-kind="${kind}"][data-object-id="${id}"]`);
 const list=async()=>{
  await stage(page,'survey');await action(page,'survey-list');
  await page.locator('aside.right #survey-review-list').waitFor({state:'visible'});
  assert.ok(await page.locator('#dlg').isHidden());
 };
 const returned=async()=>page.locator('#survey-review-list').waitFor({state:'visible'});
 const close=()=>page.locator('#survey-review-close').click();
 const load=async file=>{
  await stage(page,'source');
  const chooser=page.waitForEvent('filechooser');
  await action(page,'source-import');
  await (await chooser).setFiles(file);
  await page.getByRole('button',{name:'导入并打开',exact:true}).click();
  await page.locator('#dlg').waitFor({state:'hidden'});
 };
 await load(file);
 const version=await page.evaluate(()=>FurnishProject.formatVersion([state],store.custom));
 const before=await page.evaluate(()=>snap());
 await list();
 assert.equal(await page.locator('[data-survey-item]').count(),6);
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-survey-checklist.png')});
 await item('beam','beam-door').click();
 assert.equal(await page.locator('#beam-review-id').inputValue(),'beam-door');
 assert.equal(await page.locator('#beam-review-preview .survey-plan-highlight').count(),1);
 await page.locator('#beam-review-bottom').fill('1800');
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();
 assert.match(await page.locator('#beam-review-error').innerText(),/同时录入/);
 await page.locator('#beam-review-cancel').click();
 await returned();
 assert.equal(await page.evaluate(()=>snap()),before);
 assert.ok(await item('beam','beam-door').evaluate(el=>el===document.activeElement));
 await item('beam','beam-door').click();
 await page.locator('#beam-review-bottom').fill('1850');
 await page.locator('#beam-review-top').fill('2200');
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();
 await returned();
 assert.equal(await item('beam','beam-door').count(),0);

 await item('opening','review-window').click();
 assert.equal(await page.locator('.trace-opening-review [data-o="review-window"][stroke="#ef5a24"]').count(),1);
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-survey-opening.png')});
 await page.locator('#op-sill').fill('947');
 await page.locator('#op-cancel').click();
 await returned();
 assert.equal(await item('opening','review-window').count(),1);
 assert.equal(await page.evaluate(()=>state.architecture.draft.openings[0].sill),900);
 await item('opening','review-window').click();
 await page.locator('#op-sill').fill('947');
 await page.locator('#op-apply').click();
 await returned();
 assert.equal(await item('opening','review-window').count(),0);
 assert.equal(await page.evaluate(()=>state.architecture.draft.openings[0].sill),947);

 await item('opening','review-door').click();
 await page.locator('#op-side').selectOption('-1');
 await page.locator('#op-apply').click();
 await returned();
 assert.equal(await item('opening','review-door').count(),0);
 assert.equal(await page.evaluate(()=>state.architecture.draft.openings[1].side),-1);

 await item('room','room1').click();
 assert.equal(await page.locator('#stage [data-zone-room="room1"][stroke="#1688cc"]').count(),1);
 await page.locator('aside.right #region-inline-use').selectOption('living');
 await page.getByRole('button',{name:'返回清单',exact:true}).click();
 await returned();
 assert.equal(await item('room','room1').count(),1);
 await item('room','room1').click();
 await page.locator('#region-inline-use').selectOption('living');
 await page.locator('#region-inline-apply').click();
 await returned();
 assert.equal(await item('room','room1').count(),0);
 await page.locator('#undo').click();await returned();
 assert.equal(await item('room','room1').count(),1);
 await page.locator('#redo').click();
 assert.equal(await item('room','room1').count(),0);
 await close();
 assert.equal(await page.evaluate(()=>saveNow()),true);
 await page.reload();await ready(page);await list();
 assert.deepEqual(await page.locator('[data-survey-item]').evaluateAll(rows=>rows.map(row=>row.dataset.objectId)),['beam-drawer','beam-lift']);
 assert.equal(await page.evaluate(()=>FurnishProject.formatVersion([state],store.custom)),version);
 await close();
 await load(locked);
 await list();
 assert.match(await item('opening','review-window').innerText(),/已锁定/);
 await item('opening','review-window').click();
 assert.ok(await page.locator('#op-sill').isDisabled());
 assert.ok(await page.locator('#op-apply').isDisabled());
 assert.equal(await page.locator('.trace-opening-review [data-o="review-window"][stroke="#ef5a24"]').count(),1);
 await page.keyboard.press('Escape');
 await returned();
 assert.equal(await item('opening','review-window').count(),1);
 await close();
 console.log('PASS '+mode+' survey checklist → exact beam, opening and room → apply, cancel, undo, redo and reload');
}
function impactFixture(job){
 const dxf=require('../src/io/dxf-import.js'),P=require('../src/core/project-core.js');
 const draft=dxf.draft(dxf.parse(fs.readFileSync(path.join(root,'examples/sample-centerlines.dxf'),'utf8')),{layers:['WALL_CENTER'],mmPerUnit:1,id:'custom_impact',name:'拆改验收旧项目'});
 draft.walls.forEach((wall,i)=>wall.kind=i===4?'n':'b');
 const wall=draft.walls[4].id;
 draft.openings=[{id:'partition-door',wall,t:.5,length:900,kind:'door',name:'隔墙门',side:1,entry:false}];
 draft.beams=[{id:'survey-beam',name:'次梁',poly:[[320,250],[520,250],[520,350],[320,350]],review:'beam-height'}];
 const furniture=[
  {id:'near',name:'梁下座椅',type:'chair',color:'#ccc4b3',cx:1650,cy:1150,w:350,d:350,h:800,rot:0},
  {id:'far',name:'隔壁座椅',type:'chair',color:'#b2bda8',cx:4600,cy:3500,w:350,d:350,h:800,rot:0}
 ];
 const packed=P.pack({planId:draft.id,current:{architecture:{phase:'design',draft,baseline:structuredClone(draft)},rooms:{},furniture},designs:[],catalog:[]});
 packed.version=1;
 const file=path.join(job.dir,'legacy-impact-copy.furnish.json');
 fs.writeFileSync(file,JSON.stringify(packed));
 return {file,wall};
}
async function walkImpact(page,job,mode,{file,wall},download){
 const list=page.locator('#renovation-impact-list'),close=()=>page.locator('#dlgClose').click();
 const row=(kind,id)=>list.locator(`[data-kind="${kind}"][data-object-id="${id}"]`);
 const open=async()=>{await stage(page,'changes');await action(page,'changes-impact');await list.waitFor();};
 await stage(page,'source');
 const chooser=page.waitForEvent('filechooser');
 await action(page,'source-import');await (await chooser).setFiles(file);
 await page.getByRole('button',{name:'导入并打开',exact:true}).click();
 await page.locator('#dlg').waitFor({state:'hidden'});
 if(await page.evaluate(()=>is3D()))await page.locator('[data-view="2d"]').click();
 await page.waitForFunction(()=>!is3D()&&!switching);
 const version=await page.evaluate(()=>FurnishProject.formatVersion([state],store.custom));
 await open();assert.match(await list.innerText(),/原始基线一致/);await close();
 const sheet=number=>page.locator(`[data-drawing-sheet="${number}"]`);
 await stage(page,'delivery');await action(page,'delivery-draw');
 await sheet('PL-07').click();
 assert.match(await page.locator('#contractor-sheet-preview').innerText(),/梁底与梁顶待实测/);
 await download(path.join(job.dir,mode+'-unmeasured-beam.html'),()=>page.getByRole('button',{name:'下载打印图册',exact:true}).click());
 await page.locator('#dlg').waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>state.presentation),undefined,'drawing generation does not add a presentation to older files');
 await stage(page,'delivery');await action(page,'delivery-report');
 await page.locator('#delivery-title').fill('保留成果名称');
 await page.locator('[data-report-review="pricing"]').click();
 assert.ok(await page.locator('#delivery-review-rows [data-kind="price"]').count()>0);
 assert.equal(await page.locator('#delivery-review-rows [data-kind="spec"]').count(),0);
 await page.getByRole('button',{name:'返回方案成果',exact:true}).click();
 assert.equal(await page.locator('#delivery-title').inputValue(),'保留成果名称');
 await page.locator('[data-report-review="products"]').click();
 const reviewRows=page.locator('#delivery-review-rows');
 assert.equal(await reviewRows.locator('[data-kind="price"]').count(),0);
 const oldBrand=await page.evaluate(()=>getF('near').brand);
 await reviewRows.locator('[data-kind="spec"][data-object-id="near"]').click();
 assert.equal(await page.locator('#prod-select').inputValue(),'near');
 await page.locator('#prod-brand').fill('取消的品牌输入');
 await page.getByRole('button',{name:'返回清单',exact:true}).click();await reviewRows.waitFor();
 assert.equal(await page.evaluate(()=>getF('near').brand),oldBrand);
 await reviewRows.locator('[data-kind="spec"][data-object-id="near"]').click();
 await page.locator('#prod-brand').fill('验收品牌');
 await page.locator('#prod-model').fill('验收型号');
 await page.locator('#prod-save').click();await reviewRows.waitFor();
 assert.equal(await page.evaluate(()=>getF('near').brand),'验收品牌');
 assert.equal(await reviewRows.locator('[data-kind="spec"][data-object-id="near"]').count(),0);
 await page.getByRole('button',{name:'返回方案成果',exact:true}).click();
 await close();
 await stage(page,'delivery');await action(page,'delivery-check');
 await sheet('PL-04').click();
 assert.equal(await page.locator('#contractor-page-rows [data-object-id="survey-beam"][data-kind="structure"]').count(),0);
 await sheet('PL-07').click();
 assert.ok(Number(await sheet('PL-07').getAttribute('data-sheet-pending'))>0);
 const pageRows=page.locator('#contractor-page-rows');
 assert.equal(await page.locator('.contractor-preview [data-kind="spec"],.contractor-preview [data-kind="price"]').count(),0);
 await pageRows.locator('[data-kind="structure"][data-object-id="survey-beam"]').click();
 assert.equal(await page.locator('#beam-review-id').inputValue(),'survey-beam');
 await page.locator('#beam-review-bottom').fill('1850');
 await page.locator('#beam-review-top').fill('2200');
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();
 await pageRows.waitFor();
 assert.equal(await sheet('PL-07').getAttribute('aria-pressed'),'true');
 assert.equal(await pageRows.locator('[data-kind="structure"][data-object-id="survey-beam"]').count(),0);
 await close();
 const count=()=>page.locator('[data-project-stage="changes"] small').innerText();
 assert.match(await count(),/1 项结构变化/);
 await page.evaluate(()=>{drawer('panel',true);selectIds(['far']);});
 const context=()=>page.evaluate(()=>({selection:ui.sel,viewport:{...view}}));
 const origin=await context();
 await open();
 await page.getByRole('button',{name:'转到图页复核',exact:true}).click();
 assert.equal(await sheet('PL-07').getAttribute('aria-pressed'),'true');
 assert.equal(await sheet('PL-07').getAttribute('data-sheet-status'),'changed');
 assert.equal(await sheet('PL-04').getAttribute('data-sheet-status'),'current');
 assert.equal(await page.locator('[data-sheet-status="changed"]').count(),1);
 assert.match(await page.locator('#contractor-sheet-preview').innerText(),/梁底 1850 \/ 梁顶 2200/);
 await page.locator('#contractor-format').selectOption('dxf');
 assert.match(await page.locator('#contractor-comparison').innerText(),/尚未生成此格式/);
 await page.locator('#contractor-format').selectOption('html');
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-drawing-change.png')});
 await page.getByRole('button',{name:'返回清单',exact:true}).click();await list.waitFor();
 assert.equal(await row('beam','survey-beam').count(),1);
 assert.equal(await row('room','room1').count(),1);
 assert.equal(await row('room','room2').count(),0);
 assert.equal(await row('furniture','far').count(),0);
 await row('furniture','near').click();
 assert.equal(await page.evaluate(()=>ui.sel.id),'near');
 assert.ok(await page.locator('#fX').isVisible());
 await page.locator('#impact-return').click();await list.waitFor();
 assert.deepEqual(await context(),origin,'restore the previous 2D view and selection');
 await row('room','room1').click();
 await page.locator('#trace-canvas [data-zone-room="room1"][stroke="#1688cc"]').waitFor();
 await page.getByRole('button',{name:'返回清单',exact:true}).click();await list.waitFor();
 await close();
 await page.locator('[data-view="3d"]').click();
 await page.waitForFunction(()=>is3D()&&!switching,null,{timeout:120000});
 await page.evaluate(async()=>{
  selectIds(['near']);
  await View3D.automationCamera({mode:'orbit'});
 });
 const camera=()=>page.evaluate(async()=>({view:await View3D.automationCamera(),selection:ui.sel}));
 const origin3D=await camera();
 assert.deepEqual(origin3D.view.focusIds,[]);
 await open();await row('furniture','near').click();
 await page.waitForFunction(async()=> (await View3D.automationCamera()).focusIds.includes('near'));
 await page.locator('#impact-return').click();await list.waitFor();
 assert.deepEqual(await camera(),origin3D,'restore same-object 3D selection, camera and cutaway');
 await close();await page.locator('[data-view="2d"]').click();
 await page.waitForFunction(()=>!is3D()&&!switching);
 await page.evaluate(wall=>{select({kind:'wall',id:'w'+PLAN.wallRefs.indexOf(wall)});openSelectionProperties();},wall);
 await page.locator('#wall-thickness').fill('240');await page.locator('#wall-apply').click();
 await open();await row('wall',wall).click();
 assert.equal(await page.locator('#wp-thickness').inputValue(),'240.00');
 await page.locator('#wp-thickness').fill('220');await page.locator('#wp-apply').click();
 await page.locator('#trace-finish').click();await list.waitFor();
 assert.equal(await page.evaluate(id=>state.architecture.draft.walls.find(w=>w.id===id).thickness,wall),220);
 await row('opening','partition-door').click();
 await page.locator('.trace-opening-review #trace-properties').waitFor();
 assert.equal(await page.locator('.trace-opening-review [data-o="partition-door"][stroke="#ef5a24"]').count(),1);
 await page.locator('#op-cancel').click();await list.waitFor();await close();
 await page.evaluate(id=>FurnishWorkspace.demolish('w'+PLAN.wallRefs.indexOf(id)),wall);
 await open();
 await page.screenshot({animations:'disabled',path:path.join(job.dir,mode+'-impact-checklist.png')});
 await row('opening','partition-door').click();
 assert.ok(await page.locator('.survey-plan-highlight').isVisible());
 assert.match(await page.locator('#dlgBody').innerText(),/已移除/);
 await page.getByRole('button',{name:'返回清单',exact:true}).click();await list.waitFor();await close();
 assert.equal(await page.evaluate(()=>ROOMS.length),1);
 await page.locator('#undo').click();await open();
 assert.doesNotMatch(await row('wall',wall).innerText(),/已移除/);await close();
 await page.locator('#redo').click();assert.equal(await page.evaluate(()=>saveNow()),true);
 await page.reload();await ready(page);
 assert.equal(await page.locator('[data-project-stage="delivery"]').getAttribute('aria-current'),'step','local delivery evidence resumes the old project in delivery');
 assert.match(await page.locator('[data-project-stage="delivery"] small').innerText(),/来源有变更/);
 await open();
 assert.match(await row('wall',wall).innerText(),/已移除/);
 assert.equal(await page.evaluate(()=>FurnishProject.formatVersion([state],store.custom)),version);
 await page.getByRole('button',{name:'转到图页复核',exact:true}).click();
 assert.equal(await sheet('PL-02').getAttribute('aria-pressed'),'true');
 assert.equal(await sheet('PL-02').getAttribute('data-sheet-status'),'changed');
 assert.equal(await sheet('PL-07').getAttribute('data-sheet-status'),'changed');
 await page.getByRole('button',{name:'返回清单',exact:true}).click();await list.waitFor();
 await close();
 await page.evaluate(()=>{mutate(()=>state.furniture.push({...getF('near'),id:'review-overlap',name:'核对重叠座椅'}));drawer('panel',true);selectIds(['far']);});
 const previous=await context();
 await stage(page,'delivery');await action(page,'delivery-check');
 await sheet('PL-04').click();
 const overlap=pageRows.getByRole('button',{name:'定位问题',exact:true});
 await overlap.first().click();
 await page.getByRole('button',{name:'返回图页核对',exact:true}).click();
 await pageRows.waitFor();
 assert.deepEqual(await context(),previous,'space delivery item returns to the previous canvas selection');
 await close();await page.locator('#undo').click();
 console.log('PASS '+mode+' renovation impact → beam, room, wall, opening and furniture → return, undo and reload');
}
function projectFixture(directory,name,id){
 fs.mkdirSync(directory,{recursive:true});
 const source=fs.readFileSync(path.join(root,'tests/fixtures/fictional-workspace.furnish.json'),'utf8');
 fs.writeFileSync(path.join(directory,'project.json'),JSON.stringify({format:1,planId:id}));
 const file=path.join(directory,'workspace.furnish.json');
 fs.writeFileSync(file,source.replaceAll('custom_fixture_flat',id));
 return {name,id,file};
}
async function switchRegisteredProjects(desktop,page,job,first,second){
 const trigger=page.locator('#project-identity'),menu=page.locator('#project-switcher-panel');
 const waitForProject=async project=>{
  await page.waitForFunction(id=>typeof repositoryBooting!=='undefined'&&!repositoryBooting&&PLAN.id===id,project.id);
  await trigger.getByText(project.name,{exact:true}).waitFor();
 };
 await trigger.click();
 await menu.getByRole('button',{name:second.name,exact:true}).waitFor();
 assert.equal(await menu.getByRole('button',{name:first.name,exact:true}).count(),0);
 await menu.locator('#project-folder-open').click();
 const directory=page.locator('#project-directory');
 assert.equal(await directory.getAttribute('list'),null);
 const target=path.dirname(first.file),choose=page.locator('#project-directory-choose');
 if(await choose.count()){
  await desktop.evaluate(({dialog,BrowserWindow},target)=>{
   const window=BrowserWindow.getAllWindows()[0];
   globalThis.projectPickerCalls=[];
   dialog.showOpenDialog=async(owner,options)=>{
    projectPickerCalls.push({owned:owner===window,properties:options.properties});
    return projectPickerCalls.length===1?{canceled:true,filePaths:[]}:{canceled:false,filePaths:[target]};
   };
  },target);
  const previousPlan=await page.evaluate(()=>PLAN.id);
  await directory.fill('输入的路径');
  await choose.click();
  await page.waitForFunction(()=>document.activeElement?.id==='project-directory-choose');
  assert.equal(await directory.inputValue(),'输入的路径');
  await choose.click();
  await page.waitForFunction(path=>document.querySelector('#project-directory')?.value===path,target);
  assert.equal(await page.evaluate(()=>PLAN.id),previousPlan);
  assert.deepEqual(await desktop.evaluate(()=>projectPickerCalls),[
   {owned:true,properties:['openDirectory']},{owned:true,properties:['openDirectory']}
  ]);
  console.log('PASS desktop folder picker bridge handles cancellation and fills the chosen path before confirmation');
 }else{
  assert.ok(!process.env.FURNISH_TEST_PROJECT_PICKER,'native picker must be available in the updated package');
  await directory.fill(target);
 }
 await page.screenshot({animations:'disabled',path:path.join(job.dir,'desktop-open-project-folder.png')});
 await directory.press('Enter');
 await waitForProject(first);
 await trigger.click();
 const current=menu.locator('[aria-current="true"]');
 assert.match(await current.innerText(),new RegExp(first.name));
 assert.ok(await current.isDisabled());
 await page.screenshot({animations:'disabled',path:path.join(job.dir,'desktop-project-switcher.png')});
 await page.keyboard.press('Escape');
 assert.ok(await menu.isHidden());
 assert.ok(await trigger.evaluate(el=>el===document.activeElement));
 await page.evaluate(()=>mutate(()=>state.designNote='切换前保留的修改'));
 await trigger.click();
 await menu.getByRole('button',{name:second.name,exact:true}).click();
 await waitForProject(second);
 assert.notEqual(await page.evaluate(()=>state.designNote),'切换前保留的修改');
 const saved=JSON.parse(fs.readFileSync(first.file,'utf8')).workspace;
 assert.equal(saved.work[first.id].designNote,'切换前保留的修改');
 await trigger.click();
 assert.match(await current.innerText(),new RegExp(second.name));
 await page.keyboard.press('Escape');
 console.log('PASS desktop opens the external project folder and saves pending edits before switching');
}
async function main(){
 const job=createRun({parent:path.join(root,'verification.noindex/project-flow'),prefix:'verification-'});
 let desktop,browser,passed=false;
 try{
  const workspace=job.workspace('workspace',root,{privateProjects:false,files:['index.html','manifest.webmanifest']});
  const first=projectFixture(path.join(job.dir,'外部项目 A'),'外部项目 A','custom_switch_a');
  const second=projectFixture(path.join(workspace,'projects','项目切换-B'),'项目切换-B','custom_switch_b');
  const copy=job.copy(legacy,'legacy-input.furnish.json',{disposable:false}),surveyCopy=surveyFixture(job),impactCopy=impactFixture(job);
  const port=await freePort();
  const env={...process.env,FURNISH_DESKTOP_ROOT:workspace,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(port),FURNISH_MCP_DISABLE:'1'};
  delete env.ELECTRON_RUN_AS_NODE;
  desktop=await _electron.launch({executablePath:desktopExecutable(root),env,timeout:60000});
  const page=await desktop.firstWindow();
  await page.waitForURL(`http://127.0.0.1:${port}/`);
  await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1440,960));
  await walk(page,job,'desktop',copy,surveyCopy,impactCopy,async(file,click)=>{
   await desktop.evaluate(({BrowserWindow},destination)=>{
    globalThis.testDownload=new Promise(resolve=>BrowserWindow.getAllWindows()[0].webContents.session.once('will-download',(_event,item)=>{
     item.setSavePath(destination);item.once('done',(_event,status)=>resolve(status));
    }));
   },file);
   await click();
   assert.equal(await desktop.evaluate(()=>globalThis.testDownload),'completed');
  });
  await switchRegisteredProjects(desktop,page,job,first,second);
  await desktop.close();desktop=null;
  browser=await chromium.launch({headless:true,channel:'chrome'});
  const offline=await browser.newPage({viewport:{width:1440,height:960},offline:true});
  await offline.goto(pathToFileURL(path.join(workspace,'index.html')).href);
  await walk(offline,job,'file',copy,surveyCopy,impactCopy,async(file,click)=>{
   const pending=offline.waitForEvent('download');
   await click();await (await pending).saveAs(file);
  });
  assert.equal(fs.readFileSync(copy,'utf8'),fs.readFileSync(legacy,'utf8'));
  passed=true;
 }finally{
  if(browser)await browser.close();
  if(desktop)await desktop.close();
  job.finish(passed);
  console.log('RESULTS '+job.dir);
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
