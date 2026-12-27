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
 if(process.argv.includes('--icons')){
  const hint=loc('#canvas-tool-hint');
  async function check(selector,match,photo){
   const b=loc(selector).first();
   await b.scrollIntoViewIfNeeded();await page.waitForTimeout(120);
   await b.hover();await hint.waitFor({state:'visible',timeout:2000});
   assert.match(await hint.innerText(),match,selector);
   assert((await b.getAttribute('aria-describedby')).includes('canvas-tool-hint'));
   const tip=await hint.boundingBox(),r=await b.boundingBox();
   assert(tip.x>=0&&tip.y>=0&&tip.x+tip.width<=1440&&tip.y+tip.height<=960,selector);
   assert(tip.y+tip.height<=r.y||tip.y>=r.y+r.height,selector);
   if(photo)await shot(photo);
   await page.mouse.move(740,90);await hint.waitFor({state:'hidden'});
  }
  await check('#project-identity',/切换项目/);
  await check('#bar-create-design',/新建方案/,'new-design');
  await check('#undo',/撤销/);await check('#redo',/重做/);
  await check('#tgPanel',/收起属性面板/);await check('#tgLayers',/展开图层面板/);
  await click('#tgLayers');await check('#layer-sidebar-close',/图层/);await click('#layer-sidebar-close');
  await check('aside.lib .sidebar-heading button',/关闭家具库/);
  await check('#lib [data-favorite]',/收藏/,'favorite');
  await check('#lib [data-catalog-details]',/查看规格/);
  for(const [id,match] of Object.entries({'drawing-compass':/图纸方向/,'drawing-left':/逆时针/,'drawing-right':/顺时针/,zoomIn:/放大图纸/,zoomOut:/缩小图纸/,fit:/适应窗口/,hudRatio:/切换比例/})){
   await check('#'+id,match,id==='fit'?'bottom-tools':null);
  }
  const action=key=>'#panel .object-tools [data-act="'+key+'"]';
  for(const [key,match] of Object.entries({rotL:/逆时针/,rotR:/顺时针/,dup:/副本/,del:/删除/,flip:/镜像/,lock:/锁定/})){
   await check(action(key),match,key==='flip'?'mirror':null);
  }
  await click(action('lock'));await check(action('lock'),/解锁/);await click(action('lock'));
  await page.evaluate(()=>{
   const sofa=getF('fixture-sofa');
   mutate(()=>{state.furniture.push(...[1,2].map(i=>({...sofa,id:'align-'+i,cy:sofa.cy+950*i})));});
   selectIds(state.furniture.map(f=>f.id));
  });
  await check('#panel [data-act="al"]',/左对齐/);
  await check('#panel [data-act="dv"]',/垂直等距/,'align');
  await click('#bar-create-design');await check('#dlgClose',/关闭窗口/,'close-dialog');await click('#dlgClose');
  await page.evaluate(()=>{select(null);setLang('en');setTheme('dark',{persist:false});});
  await check('#tgPanel',/Hide properties/,'english-tools');
  await page.mouse.move(740,90);
  await loc('#zoomOut').focus();await key('Tab');await hint.waitFor({state:'visible'});
  assert.match(await hint.innerText(),/Change scale/);await key('Escape');assert(!await hint.isVisible());
  await page.evaluate(async()=>{setLang('zh');selectIds(['fixture-sofa']);await setView('3d');await View3D.automationReady();});
  await click('#fab [data-scene-move]');
  const axis=loc('[data-transform-axis="z"]');
  const nativeTitle=await axis.locator('title').textContent();
  await key('Tab');await axis.focus();await hint.waitFor({state:'visible'});
  assert.match(await hint.innerText(),/上下方向键/);
  assert.equal(await axis.locator('title').textContent(),'');
  await key('Escape');assert.equal(await axis.locator('title').textContent(),nativeTitle);
  await axis.press('Enter');
  await check('.scene-transform-dock button',/Z 轴移动/,'axis-hint');
  await check('.scene-transform-dock button[aria-expanded]',/高度详情/);
  await loc('[data-transform-axis="rotate"]').press('Enter');
  await check('.scene-transform-dock button',/轴旋转/,'rotation-hint');
  assert.deepEqual(errors,[]);assert.equal(hash(source),before);
  console.log('PASS desktop icon tooltips');passed=true;return;
 }
 if(process.argv.includes('--rail')){
  const hint=loc('#canvas-tool-hint'),rail='.canvas-rail ';
  const hover=async(selector,title)=>{
   const b=loc(rail+selector);await b.hover();await hint.waitFor({state:'visible',timeout:1500});
   assert.equal(await hint.locator('strong').textContent(),title);
   assert.equal(await b.getAttribute('aria-describedby'),'canvas-tool-hint');
   assert.equal(await b.getAttribute('title'),null);
   const rect=await b.boundingBox(),tip=await hint.boundingBox();
   assert(tip.x>rect.x+rect.width&&tip.y>=0&&tip.y+tip.height<=960);
   assert.equal(await hint.evaluate(n=>getComputedStyle(n).pointerEvents),'none');
  };
  await hover('[data-tool=select]','选择与移动');await shot('select-hint');
  await hover('[data-tool=pan]','平移画布');
  await hover('[data-tool=marquee]','框选');await hover('[data-tool=measure]','测量距离');
  await hover('summary','更多工具');await click(rail+'summary');
  assert(!await hint.isVisible());await loc('#canvas-tool-pop').waitFor();await click(rail+'summary');
  await hover('#resource-tool','收起家具库');await click('#resource-tool');
  await hover('#fit-tool','适应窗口');await hover('#resource-tool','展开家具库');
  await hover('#clearance-tool','隐藏所选净距');await click('#clearance-tool');
  await hover('#fit-tool','适应窗口');await hover('#clearance-tool','显示所选净距');await shot('clearance-hint');
  await hover('#rail-help','快捷键');await page.mouse.move(650,450);assert(!await hint.isVisible());
  await loc('#clearance-tool').focus();await key('Tab');await hint.waitFor({state:'visible'});
  assert.equal(await hint.locator('strong').textContent(),'适应窗口');
  await key('Escape');assert(!await hint.isVisible());
  await page.evaluate(()=>{setLang('en');setTheme('dark',{persist:false});});
  await hover('[data-tool=measure]','Measure distance');await shot('dark-hint');
  await page.evaluate(async()=>{setLang('zh');await setView('3d');await View3D.automationReady();});
  await hover('[data-mode=orbit]','鸟瞰');await hover('[data-mode=walk]','漫游');
  await hover('#vElevation','正交立面');await hover('#vMeasure','3D 测量');await hover('#vCamera','视角设置');
  await shot('camera-hint');assert.deepEqual(errors,[]);assert.equal(hash(source),before);
  console.log('PASS desktop rail tooltips');passed=true;return;
 }
 if(process.argv.includes('--scale')){
  await page.evaluate(()=>{select(null);drawer('lib',false);drawer('panel',true);});
  await page.waitForTimeout(350);
  await click('#space-status');await loc('#panel [data-space-filter="all"]').waitFor();
  const offsets=await page.evaluate(()=>{
   const edge=document.querySelector('#stage').getBoundingClientRect().bottom;
   return ['#scalebar','#space-status','.drawing-rotate','#zoomHud'].map(selector=>{
    const r=document.querySelector(selector).getBoundingClientRect();
    return [edge-r.bottom,r.height,r.left,r.right];
   });
  });
  assert.deepEqual(offsets.map(r=>r[0]),[14,14,14,14]);
  assert(offsets.every(([,height,left],i)=>height===38&&(!i||left>=offsets[i-1][3]+8)));
  await shot('unselected-bottom-controls');
  const rowBox=await loc('.plan-controls').boundingBox();
  await page.screenshot({path:path.join(run,'bottom-row.png'),scale:'css',clip:{x:rowBox.x-12,y:rowBox.y-12,width:rowBox.width+24,height:rowBox.height+24}});
  assert(await page.evaluate(()=>{
   const row=document.querySelector('.plan-controls');
   const r=row.getBoundingClientRect();
   return !row.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))&&
    [...row.querySelectorAll('button')].every(b=>{
     const box=b.getBoundingClientRect();
     return b.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2));
    });
  }),'controls should accept clicks and leave the gap open to the plan');
  await page.evaluate(()=>drawer('lib',true));
  await page.evaluate(async()=>{
   drawer('panel',true);
   await setView('3d');
   await View3D.automationReady();
   select({kind:'room',id:ROOMS.find(r=>r.counted!==false&&!r.bayId).id});
  });
  const pane=loc('#library-resize');
  for(let i=0;i<3;i++)await pane.press('Shift+ArrowRight');
  for(const size of ['expanded','maximum','default']){
   if(size!=='expanded')await pane.press(size==='maximum'?'End':'Home');
   await page.waitForTimeout(350);
   const row=await page.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const stage=rect('#stage'),bar=rect('#fab'),status=rect('#space-status');
    const buttons=['#space-status','#fab [data-tiling-open]','#fab [data-act=roomFurn]','#fab [data-act=done]'];
    return {width:stage.width,height:bar.height,bottom:stage.bottom-bar.bottom,
     aligned:Math.abs(status.bottom-bar.bottom)<1&&status.right+8<=bar.left,
     stacked:status.bottom+8<=bar.top,
     reachable:buttons.every(s=>{
      const r=rect(s);
      return r.left>=stage.left&&r.right<=stage.right&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest(s);
     })};
   });
   console.log('3D room',row);await shot('room-'+size);
   assert(row.height<=46&&row.bottom===12&&row.reachable);
   assert(row.width>=620?row.aligned:row.stacked);
  }
  await click('#space-status');await loc('#panel [data-space-filter="all"]').waitFor();
  await click('#fab [data-act=done]');await loc('#fab').waitFor({state:'hidden'});
  await page.evaluate(async()=>{await setView('2d');drawer('lib',true);drawer('panel',true);selectIds(['fixture-sofa']);fitView();});

  const checkScale=async name=>{
   await page.waitForTimeout(350);
   const metrics=await page.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const stage=rect('#stage'),scale=rect('#scalebar'),bar=rect('#sbBar');
    const overlaps=['.hud','#fab.show','.space-status','#boundary-bubble'].filter(s=>{
     if(!document.querySelector(s))return false;
     const r=rect(s);
     return r.right>scale.left&&r.left<scale.right&&r.top<scale.bottom&&r.bottom>scale.top;
    });
    return {width:stage.width,height:scale.height,selected:selIds().length,overlaps,
     inside:scale.top>=stage.top&&scale.bottom<=stage.bottom&&scale.left>=stage.left&&scale.right<=stage.right,
     visible:bar.width>0&&bar.height>0&&bar.bottom<=scale.bottom&&scale.bottom-bar.bottom<14};
   });
   console.log(name,metrics);await shot(name);
   assert.ok(metrics.inside&&metrics.visible&&metrics.height<60,name+' scale must wrap its contents');
   assert.deepEqual(metrics.overlaps,[]);
   return metrics;
  };
  for(let i=0;i<3;i++)await pane.press('Shift+ArrowRight');
  const single=await checkScale('single-expanded-library');
  assert.equal(single.selected,1);assert.ok(single.width<=720);
  await pane.press('Home');
  await page.evaluate(()=>{
   const sofa=getF('fixture-sofa');
   mutate(()=>{state.furniture=Array.from({length:5},(_,i)=>({...sofa,id:'scale-'+i,groupId:'scale-group',cx:1200+i*950,cy:2200,w:800,d:800}));});
   selectIds(state.furniture.map(f=>f.id));fitView();
  });
  const wide=await checkScale('group-wide');assert.ok(wide.width>720);
  for(let i=0;i<3;i++)await pane.press('Shift+ArrowRight');
  const compact=await checkScale('group-expanded-library');
  assert.equal(compact.selected,5);assert.ok(compact.width<=720);
  for(const width of [720,721]){
   await resize(1440+width-compact.width);
   assert.equal((await checkScale('group-'+width)).width,width);
  }
  await resize(1440);
  await pane.press('End');await checkScale('group-max-library');
  await pane.press('Home');await checkScale('group-restored');
  await page.evaluate(()=>selectIds([]));await checkScale('no-selection');
  assert.deepEqual(errors,[]);assert.equal(hash(source),before);passed=true;return;
 }
 if(!process.argv.includes('--appliances')){
 const read=()=>page.evaluate(()=>({x:getF('fixture-sofa').cx,angle:getF('fixture-sofa').rot,count:state.furniture.length,history:undoStack.length,rows:[...document.querySelectorAll('#lib .item')].filter(n=>{const r=n.getBoundingClientRect();return r.height&&r.top>0&&r.bottom<=innerHeight}).length,fields:[...document.querySelectorAll('#panel input:enabled')].map(n=>n.id)}));
 assert.ok(await page.evaluate(()=>{
  const rect=id=>document.querySelector(id).getBoundingClientRect();
  const status=rect('#space-status'),fab=rect('#fab');
  return (status.bottom<=fab.top||status.top>=fab.bottom)&&rect('footer').left>=rect('.canvas-rail').right;
 }),'footer coordinates and space checks must remain unobstructed');
 const start=await read();console.log(start);assert.ok(start.rows>1);
 await click('#catalog-placed-tab');await click('[data-current-locate="fixture-sofa"]');
 assert.equal(await page.evaluate(()=>ui.sel.id),'fixture-sofa');
 assert.ok(await loc('[data-current-row="fixture-sofa"].located').isVisible());
 await click('#catalog-add-tab');await page.evaluate(()=>{fitView();renderAll()});
 const audit=()=>page.evaluate(()=>{
  const visible=selector=>[...document.querySelectorAll(selector)].filter(el=>{const r=el.getBoundingClientRect();return r.height&&r.top>=0&&r.bottom<=innerHeight;}).length;
  return {themes:visible('[data-theme-choice]'),actions:visible('#panel .object-tools [data-act]'),gaps:visible('#panel [data-distance-edit]'),floating:visible('#fab [data-act]'),slider:visible('#colour-lightness')};
 });
 console.log('AC audit',await audit());await shot('ac-selected');

 assert.equal((await read()).count,1);
 const density=await audit();
 assert.equal(density.themes,3);assert.equal(density.actions,6);assert.equal(density.gaps,4);assert.ok(density.floating<=1);
 await click('[data-theme-choice=dark]');await page.waitForFunction(()=>curTheme()==='dark');
 await click('[data-theme-choice=light]');await page.waitForFunction(()=>curTheme()==='light');
 await click('#selection-clearances');assert.equal(await loc('#gSel .gap-tag').count(),0);
 await click('#selection-clearances');assert.equal(await loc('#gSel .gap-tag').count(),4);
 assert.equal(await loc('#clearance-tool').getAttribute('aria-pressed'),'true');
 await click('#clearance-tool');assert.equal(await loc('#selection-clearances').isChecked(),false);await click('#clearance-tool');
 await page.mouse.click(...await point(1850,750),{button:'right'});
 const menuItem=()=>page.evaluate(()=>document.activeElement.dataset.act);
 assert.equal(await menuItem(),'copy');await key('ArrowDown');assert.equal(await menuItem(),'cut');
 await key('Escape');assert.ok(await loc('#ctx').isHidden());assert.equal((await read()).history,start.history);
 await click('#moreMenu>summary');await key('ArrowDown');assert.ok(await page.evaluate(()=>document.activeElement.matches('#moreMenu button')));
 await key('Escape');assert.ok(await page.evaluate(()=>document.activeElement.matches('#moreMenu>summary')));
 await click('#gSel [data-distance-edit=l]');await loc('#gap-popover input').fill('50');await key('Escape');
 await click('#panel .object-tools [data-act=rotR]');assert.equal((await read()).angle,90);await page.evaluate(()=>undo());
 await click('#panel .object-tools [data-act=lock]');assert.ok(await loc('#fW').isDisabled());
 assert.equal(await loc('#gSel .gap-tag[role=button]').count(),0);await page.evaluate(()=>undo());
 const colour=()=>page.evaluate(()=>getF('fixture-sofa').color);
 const originalColour=await colour(),level=loc('#colour-lightness');
 await page.bringToFront();
 await level.scrollIntoViewIfNeeded();await shot('ac-colour');
 const slider=await level.boundingBox();
 await page.mouse.move(slider.x+10,slider.y+slider.height/2);await page.mouse.down();
 await page.mouse.move(slider.x+40,slider.y+slider.height/2);await key('Escape');
 await page.mouse.move(slider.x+50,slider.y+slider.height/2);await page.mouse.up();
 assert.equal(await colour(),originalColour);assert.equal((await read()).history,start.history);
 await page.mouse.move(slider.x+10,slider.y+slider.height/2);await page.mouse.down();
 await page.mouse.move(slider.x+slider.width*.3,slider.y+slider.height/2,{steps:6});
 assert.equal(await colour(),originalColour);await page.mouse.up();
 assert.notEqual(await colour(),originalColour);assert.equal((await read()).history,start.history+1);
 await page.evaluate(()=>undo());assert.equal(await colour(),originalColour);
 await page.evaluate(()=>{$('aside.right').scrollTop=0;fitView()});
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
 assert.deepEqual(cancelled,start);assert.equal(after.angle,0);assert.deepEqual(routes,[[2,2,3],[2,2,3]]);
 }
 // Test real catalogue items, clearance controls, history and file recovery.
 await page.locator('#repository-loading').waitFor({state:'hidden'});
 await page.evaluate(()=>{FurnishElectricalUI.setMode('furniture');select(null);drawer('lib',true);fitView();renderAll()});
 await page.waitForTimeout(450);await shot('after-reload');
 const place=async(name,x,y)=>{
  await loc('#libSearch').fill(name);
  await loc('#lib .item').filter({has:page.getByText(name,{exact:true})}).first().locator('.catalog-item-thumb').click({timeout:3000});
  await page.waitForTimeout(400);await page.evaluate(()=>fitView());
  const target=await point(x,y);
  await page.mouse.move(...target);
  await shot('preview-'+name);await page.mouse.click(...target);assert.deepEqual(errors,[]);
 };
 await place('冰箱',4200,2700);
 for(const [id,value] of [['fab-width',950],['fab-depth',610]]){
  await click('#fab [data-fab-edit=size]');await loc('#'+id).fill(String(value));await key('Enter');
 }
 assert.deepEqual(await page.evaluate(()=>selItems().map(f=>[f.w,f.d])),[[950,610]]);
 await page.evaluate(()=>{undo();undo();undo();select(null);drawer('lib',true);});
 await place('洗衣机',900,2400);
 const washer=await page.evaluate(()=>selItems()[0]?.id);
 assert.equal(await page.evaluate(()=>selItems()[0]?.type),'washer');
 assert.equal(await page.evaluate(()=>FurnishProducts.bottomHeight(selItems()[0])),0);
 await loc('#fMountHeight').fill('10cm+25');await key('Enter');
 assert.equal(await page.evaluate(()=>FurnishProducts.bottomHeight(selItems()[0])),125);
 await page.evaluate(()=>undo());assert.equal(await page.evaluate(id=>FurnishProducts.bottomHeight(getF(id)),washer),0);
 // The sample sofa occupies the back wall. Remove it only in this isolated copy.
 await page.evaluate(()=>{mutate(()=>{state.furniture=state.furniture.filter(f=>f.id!=='fixture-sofa')});fitView()});
 await page.evaluate(id=>selectIds([id]),washer);
 const gaps=()=>page.evaluate(id=>['l','t'].map(dir=>Math.round(directionalMeasurements([getF(id)])[dir].distance)),washer);
 for(const [d,v] of [['l',50],['t',30]]){
  await click('#gSel [data-distance-edit='+d+']');await loc('#gap-popover input').fill(String(v));await key('Enter');
 }
 assert.deepEqual(await gaps(),[50,30]);await page.evaluate(()=>undo());assert.notDeepEqual(await gaps(),[50,30]);
 await page.evaluate(()=>redo());assert.deepEqual(await gaps(),[50,30]);
 await page.evaluate(async()=>{await setView('split');await View3D.automationReady()});await shot('washer');
 await page.evaluate(async()=>{await setView('2d');await FurnishRepository.flush()});await page.reload();await page.waitForFunction(()=>!repositoryBooting);
 assert.deepEqual(await gaps(),[50,30]);console.log('PASS washer 50 / 30 mm after reload');
 assert.deepEqual(errors,[]);assert.equal(hash(source),before);
 passed=true;
 }finally{try{if(desktop)await desktop.close()}finally{job.finish(passed)}}
}
main().catch(e=>{console.error(e);process.exitCode=1})
