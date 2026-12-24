'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),net=require('node:net');
const {createHash}=require('node:crypto'),{_electron}=require('playwright');
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const {runtimeFiles}=require('../scripts/package-desktop.cjs');
const {desktopExecutable}=require('../scripts/launch-desktop.cjs');
const root=path.resolve(__dirname,'..');
const source=process.env.FURNISH_TEST_PROJECT||require.resolve('./fixtures/fictional-workspace.furnish.json');
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function main(){
 const original=hash(source),job=createRun({prefix:'electrical-snap-2d-'});
 let desktop,passed=false;
 try{
  const work=job.workspace('workspace',root,{directories:['src','styles','vendor','assets'],files:['index.html','manifest.webmanifest']});
  job.copy(source,'workspace/projects/workspace.furnish.json',{disposable:false});
  for(const file of runtimeFiles)job.copy(path.join(root,'scripts',file),path.join('workspace/scripts',file));
  const server=net.createServer();
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const {port}=server.address();
  await new Promise(resolve=>server.close(resolve));
  const env={...process.env,FURNISH_DESKTOP_ROOT:work,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(port),FURNISH_MCP_DISABLE:'1'};
  delete env.ELECTRON_RUN_AS_NODE;
  desktop=await _electron.launch({executablePath:desktopExecutable(root),env,timeout:60000});
  const page=await desktop.firstWindow(),errors=[];
  page.setDefaultTimeout(15000);
  page.on('pageerror',error=>errors.push(error.message));
  await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1440,960));
  await page.waitForURL(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(()=>!repositoryBooting);
  const asset=require('../src/io/model-assets.js').local('panel-bull-g12-blender-asset.js');
  const install=data=>{window.FurnishPanelBullG12Asset=data;};
  await page.addInitScript(install,asset);
  await page.evaluate(install,asset);
  const fixture=await page.evaluate(async()=>{
   if(is3D())await setView('2d');
   FurnishElectricalUI.setMode('furniture');
   const room=ROOMS.find(r=>r.at&&r.poly.length&&r.counted!==false);
   const [cx,cy]=room.at;
   const cabinet={id:uid(),name:'吸附测试柜体',color:'#c0b090',type:'cabinet',cx,cy,w:600,d:380,h:1600,rot:37,flip:true,mountHeight:0,
    cabinet:{version:2,boxes:[{id:'box1',w:600,d:380,h:1600,thickness:18,backThickness:18,bottom:true,components:[]}]}};
   const panel={id:uid(),name:'吸附测试插座',color:'#ffffff',type:'panel_bull_g12',cx,cy,w:86,d:10,h:86,rot:0,mountHeight:1000,panelVariant:'socket5-diagonal'};
   mutate(()=>state.furniture.push(cabinet,panel));
   FurnishElectricalUI.setMode('electrical');
   const scope=document.querySelector('#electrical-panel-list [data-electrical-scope]');
   scope.value='all';scope.dispatchEvent(new Event('change'));
   ui.layers.wallSnap=true;
   return {panel:panel.id,cabinet:cabinet.id};
  });
  const marker=page.locator(`[data-electrical-symbol="${fixture.panel}"] circle`);
  const pose=()=>page.evaluate(id=>{const {cx,cy,rot,mountHeight}=getF(id);return {cx,cy,rot,mountHeight};},fixture.panel);
  async function dragToSurface(kind,modifiers=false){
   const target=await page.evaluate(({fixture,kind})=>{
    const panel=getF(fixture.panel),plan=canvasEffectivePlan(),E=FurnishElectrical;
    const faces=E.surfaces(plan,state,panel);
    for(const surface of faces.filter(s=>kind==='wall'?s.kind==='wall':s.hostId===fixture.cabinet&&s.label.includes('侧板'))){
     const desired=E.place(panel,surface,surface.length/2),[nx,ny]=surface.normal;
     const raw={...desired,cx:desired.cx+nx*18,cy:desired.cy+ny*18};
     const from={...desired,cx:desired.cx+nx*260,cy:desired.cy+ny*260,rot:(desired.rot+90)%360};
     if(E.snapMount(raw,faces,50,plan,state.furniture)?.surface.key!==surface.key||!E.roomFor(ROOMS,from.cx,from.cy))continue;
     mutate(()=>Object.assign(panel,from));
     const [x,y]=drawingPoint([desired.cx,desired.cy]);
     view.s=.35;view.x0=x-svg.clientWidth/2/view.s;view.y0=y-svg.clientHeight/2/view.s;
     applyView();
     const toScreen=value=>{const [x,y]=drawingPoint([value.cx,value.cy]),p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return [p.x,p.y];};
     const {cx,cy,rot,mountHeight}=desired;
     return {desired:{cx,cy,rot,mountHeight},pointer:toScreen(raw)};
    }
    throw Error('No suitable surface for '+kind);
   },{fixture,kind});
   const start=await pose(),box=await marker.boundingBox();
   assert(box,'panel marker must be visible');
   await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   await page.mouse.down();
   await page.mouse.move(...target.pointer,{steps:6});
   const waitAngle=rot=>page.waitForFunction(({id,rot})=>Math.abs(getF(id).rot-rot)<1e-6,{id:fixture.panel,rot});
   await waitAngle(target.desired.rot);
   if(modifiers){
    await page.keyboard.down('Alt');await waitAngle(start.rot);
    await page.keyboard.up('Alt');await waitAngle(target.desired.rot);
    await page.keyboard.down('Shift');await waitAngle(start.rot);
    await page.keyboard.up('Shift');await waitAngle(target.desired.rot);
    await page.locator('#stage').screenshot({path:path.join(job.dir,'cabinet-snap.png')});
    await page.locator('#plan').dispatchEvent('pointercancel');
    await page.mouse.up();
    assert.deepEqual(await pose(),start);
    return;
   }
   await page.mouse.up();
   const actual=await pose();
   assert(Math.hypot(actual.cx-target.desired.cx,actual.cy-target.desired.cy)<4,'back face must attach to the chosen surface');
   assert.equal(actual.rot,target.desired.rot);
   assert.equal(actual.mountHeight,start.mountHeight);
   await page.evaluate(()=>undo());assert.deepEqual(await pose(),start);
   await page.evaluate(()=>redo());assert.deepEqual(await pose(),actual);
  }
  await dragToSurface('wall');
  await dragToSurface('cabinet',true);
  await dragToSurface('cabinet');
  const saved=await pose();
  const ids=await page.evaluate(id=>{
   const base=getF(id),low={...base,id:uid(),mountHeight:220},middle={...base,id:uid(),mountHeight:400,cx:base.cx+5};
   mutate(()=>state.furniture.push(low,middle));
   return [id,middle.id,low.id];
  },fixture.panel);
  for(const rotation of [0,90,180,270]){
   const boxes=await page.evaluate(({ids,rotation})=>{
    state.drawing={...state.drawing,rotation};
    const {cx,cy}=getF(ids[0]),[x,y]=drawingPoint([cx,cy]);
    view.s=1/(PX_MM*(rotation%180?25:24));
    view.x0=x-svg.clientWidth/2/view.s;view.y0=y-svg.clientHeight/2/view.s;
    applyView();
    const read=root=>ids.map(id=>{
     const node=root.querySelector('[data-electrical-symbol="'+id+'"]');
     const {top,bottom}=node.getBoundingClientRect();
     return {top,bottom,detail:!!node.querySelector('[data-panel-detail]')};
    });
    const copy=preparePlanSVG().svg;
    copy.style.cssText='position:fixed;top:0;left:0;visibility:hidden';
    document.body.append(copy);
    try{return [read(svg),read(copy)];}finally{copy.remove();}
   },{ids,rotation});
   assert(boxes[0].every(b=>b.detail===(rotation%180===0)));
   assert(boxes[1].every(b=>b.detail),'export retains all descriptions');
   for(const group of boxes){
    assert(group.every(b=>b.bottom>b.top));
    assert(group[0].bottom<group[1].top&&group[1].bottom<group[2].top,'high to low, no overlap');
   }
   for(const id of ids){
    await page.locator('[data-electrical-symbol="'+id+'"] circle').click();
    assert.deepEqual(await page.evaluate(()=>selIds()),[id]);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    assert.equal(await page.evaluate(ids=>{
     const bar=document.querySelector('#fab.show').getBoundingClientRect();
     return ids.some(key=>{
      const box=document.querySelector('[data-electrical-symbol="'+key+'"] circle').getBoundingClientRect();
      return box.left<bar.right&&box.right>bar.left&&box.top<bar.bottom&&box.bottom>bar.top;
     });
    },ids),false,'point actions leave stacked symbols clickable');
    const status=await page.locator('#placement-status').textContent();
    if(rotation%180)assert(status.includes(await page.locator('[data-electrical-symbol="'+id+'"] text').first().textContent())&&status.includes('mm'));
    else assert.equal(status,'');
   }
   if(rotation===0)await page.locator('#stage').screenshot({path:path.join(job.dir,'stacked-symbols.png')});
   if(rotation%180){
    const focus=async id=>{
     await page.locator('[data-panel-footprint="'+id+'"]').waitFor({state:'attached'});
     const marks=await page.evaluate(()=>[...document.querySelectorAll('[data-electrical-symbol]')].map(b=>{
      const id=b.dataset.electricalSymbol,line=document.querySelector('[data-panel-leader="'+id+'"]');
      return [id,b.hasAttribute('data-panel-focus'),Number(b.getAttribute('opacity')),Number(line.getAttribute('opacity')),line.getAttribute('visibility')];
     }));
     for(const [key,on,opacity,stroke,visibility] of marks){
      assert.equal(on,key===id);
      if(on){assert.equal(opacity,1);assert.equal(stroke,1);assert.notEqual(visibility,'hidden');}
      else assert(opacity<.4&&stroke<.4);
     }
     assert(await page.evaluate(id=>{
      const shape=document.querySelector('[data-panel-footprint]');
      const body=document.querySelector('#gFurn > [data-fid="'+id+'"]');
      return shape.getAttribute('transform')===body.getAttribute('transform')&&!!shape.querySelector('[data-wall-panel]');
     },id));
    };
    await focus(ids[2]);
    await page.locator('[data-electrical-symbol="'+ids[0]+'"] circle').hover();
    await focus(ids[0]);
    assert.deepEqual(await page.evaluate(()=>selIds()),[ids[2]]);
    assert.equal(await page.evaluate(()=>preparePlanSVG().svg.querySelectorAll('[data-panel-focus],[data-panel-footprint]').length),0);
    await page.mouse.move(5,5);
    await focus(ids[2]);
   }else assert.equal(await page.locator('[data-panel-footprint],[data-panel-focus]').count(),0);
   assert.deepEqual(await pose(),saved);
  }
  await page.evaluate(()=>FurnishRepository.flush());
  await page.reload();
  await page.waitForFunction(()=>!repositoryBooting);
  assert.deepEqual(await pose(),saved);
  assert.deepEqual(errors,[]);
  passed=true;
  console.log('PASS stacked labels, selection, rotated SVG, desktop 2D wall and cabinet snapping, modifier bypass, cancel, undo, redo and saved rotation. Evidence: '+job.dir);
 }finally{
  try{await desktop?.close();}finally{job.finish(passed);assert.equal(hash(source),original);}
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
