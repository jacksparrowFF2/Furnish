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
 if(await button.getAttribute('aria-expanded')!=='true')await button.click();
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
   frame:bounds('.workspace-toolbar'),project:bounds('.project-bar'),edit:bounds('#designBar'),stage:bounds('#stage'),
   projectColor:color('.project-bar'),editColor:color('#designBar'),
   radii:['.workspace-toolbar','#stage','aside.lib','aside.right','.canvas-rail','#electrical-list-dock'].map(selector=>getComputedStyle(document.querySelector(selector)).borderRadius),
  };
 });
 for(const row of [layout.project,layout.edit]){
  assert.equal(row.left,layout.frame.left);
  assert.equal(row.right,layout.frame.right);
 }
 assert.equal(layout.project.bottom,layout.edit.top);
 assert.ok(layout.edit.bottom<layout.stage.top);
 assert.notEqual(layout.projectColor,layout.editColor);
 assert.deepEqual(layout.radii,Array(6).fill('8px'));
 await page.locator('#project-identity').click();
 await page.locator('#gallery').waitFor();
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
 assert.equal(await page.evaluate(()=>FurnishRepositoryCore.text(store)),untouched,'navigation writes no design state');
 await action(page,'source-library');
 await page.locator('#gallery').waitFor({state:'visible'});
 assert.equal(await page.locator('#gallery-new,#gallery-import').count(),0);
 await page.keyboard.press('Escape');
 assert.ok(await page.locator('[data-project-action="source-library"]').evaluate(el=>el===document.activeElement));
 await action(page,'source-files');
 assert.ok(await page.locator('#pr-export').isVisible());
 await page.keyboard.press('Escape');
 await action(page,'source-new');
 await page.locator('#trace-name').fill('工作流 DXF 验收');
 await page.locator('#trace-dxf-file').setInputFiles({name:'workflow-test.dxf',mimeType:'application/dxf',buffer:Buffer.from(drawing())});
 await page.locator('#dxf-unit').selectOption('1');
 await page.getByRole('button',{name:'导入校验后的户型',exact:true}).click();
 await page.locator('#trace-finish').click();
 await page.locator('.trace-overlay').waitFor({state:'hidden'});
 assert.equal(await page.locator('[data-project-stage="survey"]').getAttribute('aria-current'),'step');
 assert.equal(await page.evaluate(()=>state.architecture.draft.source),'dxf');
 assert.equal(await page.evaluate(()=>ROOMS.filter(r=>r.counted!==false).length),1);
 await action(page,'survey-rooms');
 await page.locator('[data-room-use]').first().selectOption('living');
 await page.getByRole('button',{name:'保存房间设置',exact:true}).click();
 await stage(page,'changes');
 await action(page,'changes-edit');
 await page.locator('#trace-confirm').click();
 await page.locator('#trace-finish').click();
 await page.locator('.trace-overlay').waitFor({state:'hidden'});
 assert.ok(await page.evaluate(()=>state.architecture.phase==='design'&&!!state.architecture.baseline));
 await stage(page,'design');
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
 assert.match(await page.locator('.contractor-review summary').innerText(),/自动核对.*人工待确认 1 项/);
 await page.locator('.contractor-review summary').click();
 assert.ok(await page.locator('.contractor-review').getByText('现场复尺窗台标高',{exact:true}).isVisible());
 await page.locator('.contractor-review summary').click();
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
 await (await chooser).setFiles(copy);
 await page.getByRole('button',{name:'导入并打开',exact:true}).click();
 await page.locator('#dlg').waitFor({state:'hidden'});
 assert.equal(await page.locator('[data-project-stage="design"]').getAttribute('aria-current'),'step');
 const existing=await page.evaluate(()=>({id:PLAN.id,count:PLANS.length}));
 await stage(page,'source');
 const restoreChooser=page.waitForEvent('filechooser');
 await action(page,'source-import');
 await (await restoreChooser).setFiles(copy);
 await page.locator('#import-restore-existing').check();
 await page.getByRole('button',{name:'导入并打开',exact:true}).click();
 await page.locator('#dlg').waitFor({state:'hidden'});
 assert.deepEqual(await page.evaluate(()=>({id:PLAN.id,count:PLANS.length})),existing,'explicit restore retains the compatible project identity');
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
 await page.getByRole('button',{name:'返回原机位',exact:true}).click();
 assert.deepEqual(await camera(),before,'discarded entry returns with original 3D context');
 await action(page,'survey-beam');
 assert.equal(await page.locator('#beam-review-bottom').inputValue(),'');
 await page.locator('#beam-review-bottom').fill('1850');
 await page.locator('#beam-review-top').fill('2200');
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();
 assert.match(await page.locator('#beam-review-status').innerText(),/已应用/,await page.locator('#beam-review-error').innerText());
 await page.screenshot({path:path.join(job.dir,mode+'-beam-review.png')});
 await page.getByRole('button',{name:'返回原机位',exact:true}).click();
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
  await page.locator('#survey-review-list').waitFor({state:'visible'});
 };
 const returned=async()=>page.locator('#survey-review-list').waitFor({state:'visible'});
 const close=()=>page.locator('#dlgClose').click();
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
 await page.getByRole('button',{name:'返回清单',exact:true}).click();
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
 assert.equal(await page.locator('.survey-location-preview .survey-plan-highlight').count(),1);
 assert.equal(await page.locator('[data-room-use]').count(),1);
 await page.locator('[data-room-use="room1"]').selectOption('living');
 await page.getByRole('button',{name:'返回清单',exact:true}).click();
 await returned();
 assert.equal(await item('room','room1').count(),1);
 await item('room','room1').click();
 await page.locator('[data-room-use="room1"]').selectOption('living');
 await page.getByRole('button',{name:'保存房间设置',exact:true}).click();
 await returned();
 assert.equal(await item('room','room1').count(),0);
 await close();
 await page.locator('#undo').click();await list();
 assert.equal(await item('room','room1').count(),1);
 await close();
 await page.locator('#redo').click();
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
 await stage(page,'survey');await action(page,'survey-beam');
 await page.locator('#beam-review-bottom').fill('1850');
 await page.locator('#beam-review-top').fill('2200');
 await page.getByRole('button',{name:'应用梁高',exact:true}).click();await close();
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
 await page.locator('.survey-plan-highlight').waitFor();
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
 await page.reload();await ready(page);await open();
 assert.match(await row('wall',wall).innerText(),/已移除/);
 assert.equal(await page.evaluate(()=>FurnishProject.formatVersion([state],store.custom)),version);
 await page.getByRole('button',{name:'转到图页复核',exact:true}).click();
 assert.equal(await sheet('PL-02').getAttribute('aria-pressed'),'true');
 assert.equal(await sheet('PL-02').getAttribute('data-sheet-status'),'changed');
 assert.equal(await sheet('PL-07').getAttribute('data-sheet-status'),'changed');
 await page.getByRole('button',{name:'返回清单',exact:true}).click();await list.waitFor();
 await close();
 console.log('PASS '+mode+' renovation impact → beam, room, wall, opening and furniture → return, undo and reload');
}
async function main(){
 const job=createRun({parent:path.join(root,'verification.noindex/project-flow'),prefix:'verification-'});
 let desktop,browser,passed=false;
 try{
  const workspace=job.workspace('workspace',root,{privateProjects:false,files:['index.html','manifest.webmanifest']});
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
