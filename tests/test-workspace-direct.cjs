'use strict';
const assert=require('node:assert/strict');
const run=require('./test-workspace-tour.cjs');
run(async({page,click,tool,design,close,capture})=>{
 const snapshot=()=>page.evaluate(async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(snap())))));
 const before=await snapshot();
 const hit=async kind=>{
  // Find a visible, unobstructed spot on a real production object.
  await page.waitForTimeout(420);
  const pos=await page.evaluate(kind=>{
   const r=svg.getBoundingClientRect();
   if(kind==='point'){
    for(const node of svg.querySelectorAll('[data-electrical-symbol] circle')){
     const box=node.getBoundingClientRect(),x=box.x+box.width/2,y=box.y+box.height/2;
     const id=node.parentNode.dataset.fid;
     if(id&&document.elementFromPoint(x,y)===node&&!FurnishElectricalUI.physicalLocked(getF(id)))return {x,y,id};
    }
   }
   for(let y=r.top+45;y<r.bottom-80;y+=5)for(let x=r.left+45;x<r.right-45;x+=5){
    const el=document.elementFromPoint(x,y);
    if(!el||!svg.contains(el))continue;
    if(kind==='room'){
     const id=el.closest('[data-room]')?.dataset.room;
     if(id&&ROOMS.some(room=>room.id===id&&room.counted!==false))return {x,y,id};
    }else if(kind==='ceiling'){
     const id=el.closest('[data-ceiling-target]')?.dataset.ceilingTarget;
     if(id&&state.ceilings.items.some(c=>c.id===id&&c.regionId)&&!FurnishLayers.locked(state,'ceiling:'+id))return {x,y,id};
    }else{
     const id=el.closest('[data-fid]')?.dataset.fid,f=id&&getF(id);
     if(f&&!f.groupId&&!furnitureLocked(f)&&(kind==='point'?FurnishElectrical.panel(f):furnitureUsesDetailedDesign(f)))return {x,y,id};
    }
   }
  },kind);
  assert(pos,kind);console.log('hit',kind,pos);
  return pos;
 };
 const at=async kind=>{
  const {x,y,id}=await hit(kind);
  await page.mouse.click(x,y);
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>ui.sel?.id),id);
  await capture('selected-'+kind);
  if(kind==='point')return;
  const context=()=>page.evaluate(()=>({view:{...view},sel:ui.sel}));
  const prior=await context();
  await page.mouse.dblclick(x,y);
  await capture('direct-'+kind,kind==='room'?'[data-tiling-workspace]':kind==='ceiling'?'#ceiling-design':'#dlg .cabinet-design');
  if(kind==='room')assert.equal(await page.inputValue('select[data-tiling-room]'),id);
  await close();await page.waitForTimeout(250);
  assert.deepEqual(await context(),prior);
 };
 await page.setDefaultTimeout(20000);
 try{
  await page.keyboard.press('x');assert.equal(await page.evaluate(()=>ui.tool),'select');
  await design('canvas');await tool('library');
  await page.evaluate(()=>fitView());
  await at('room');await at('cabinet');
  await design('finishes');await tool('ceiling');await at('ceiling');
  await design('services');await tool('electrical');await at('point');
  await click('[data-point-position]');await click('[data-point-replace]');
  await capture('point-replacement','#electrical-replacement-kind');await close();
  page.setDefaultTimeout(120000);
  await design('materials');await capture('material-menu');
  for(const id of ['floors','walls','doors','facing','soft']){
   await tool(id);await capture(id,'#material-panel');await click('[data-material-close]');
  }
  assert.deepEqual(await snapshot(),before);
  await page.evaluate(()=>setView('2d'));
  await click('[data-project-stage="source"]');await click('[data-preparation-step="changes"]');
  await capture('preparation','#trace-canvas');
  if(await page.isVisible('#trace-confirm'))await click('#trace-confirm');
  const locked=await snapshot();
  await click('[data-trace-mode="erase"]');
  const wall=await page.evaluate(()=>{
   for(const w of state.architecture.draft.walls.filter(w=>w.kind==='n')){
    const el=document.querySelector('#trace-canvas rect[data-w="'+w.id+'"]');
    if(!el)continue;
    const r=el.getBoundingClientRect();
    for(const t of [.25,.7,.4]){
     const x=r.left+r.width*t,y=r.top+r.height*t;
     if(document.elementFromPoint(x,y)===el)return {x,y};
    }
   }
  });
  assert(wall);await page.mouse.click(wall.x,wall.y);
  await capture('demolition-preview','#trace-demolition');
  await click('#trace-demolition-cancel');await click('#trace-close');
  await click('[data-project-stage="design"]');
  assert.deepEqual(await snapshot(),locked);
  console.log('PASS direct');
 }catch(e){
  await capture('failure');console.error(await page.evaluate(()=>[ui.sel,ui.planMode,$('#dlgTitle').textContent]));throw e;
 }
}).catch(e=>{console.error(e);process.exitCode=1;});
