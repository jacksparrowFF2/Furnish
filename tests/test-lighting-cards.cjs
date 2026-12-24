'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const V=require('../scripts/lib/browser-verification.cjs'),Artifacts=require('../scripts/lib/test-artifacts.cjs');
async function main(){
 const job=Artifacts.createRun({prefix:'lighting-cards-'});
 let browser,passed=false;
 try{
  const root=job.workspace('workspace',V.projectRoot,{directories:['src','styles','vendor','assets'],files:['index.html']});
  browser=await V.loadPlaywright().chromium.launch(V.configuration().launchOptions);
  const page=await browser.newPage({offline:true,viewport:{width:1540,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(V.configuration({FURNISH_VERIFY_ROOT:root}).fileBase+'index.html');
  await page.locator('#repository-loading').waitFor({state:'hidden'});
  const before=await page.evaluate(()=>{
   const lamp={id:'lamp',type:'surface_light',name:'顶灯',w:400,d:400,h:50,cx:500,cy:600,rot:0,mountHeight:2500,color:'#fff'};
   const curtain={id:'curtain',type:'curtain_mijia_3_pro',name:'布帘',w:2400,d:100,h:2400,cx:600,cy:700,rot:0,mountHeight:0,color:'#ccc',curtainOpen:0};
   const panel={id:'switch',type:'panel_bull_g12',panelVariant:'xiaomi-2pro-3-white',name:'开关',w:86,d:5,h:86,cx:400,cy:500,rot:0,mountHeight:1057,color:'#fff'};
   panel.panelActions=[
    {key:0,gesture:'press',targetId:'lamp',action:'toggle'},
    {key:0,gesture:'double',targetId:'curtain',action:'cycle'},
    {key:1,gesture:'press',targetId:'curtain',action:'toggle'}
   ];
   state.furniture=[panel,lamp,curtain,{...panel,id:'other',cx:1500,panelActions:[panel.panelActions[2]]}];
   renderAll();
   return JSON.stringify(state);
  });
  await page.locator('#project-stage-actions [data-project-action="design-services"]').click();
  await page.locator('[data-work-tool="lighting"]').click();
  const cards=page.locator('[data-light-card]'),keys=cards.locator('.light-key-row');
  assert.equal(await cards.count(),1);
  assert.equal(await keys.count(),3);
  const mixed=await keys.first().innerText();
  for(const s of ['顶灯','单击','双击','布帘','开／停／关'])assert(mixed.includes(s),s);
  assert.match(await keys.nth(1).innerText(),/布帘/);
  assert.match(await keys.nth(2).innerText(),/未配置/);
  assert.equal(await page.locator('[data-light-route]').count(),1);
  const route=page.locator('[data-light-route]'),heading=cards.locator('[data-light-panel]');
  const opacity=()=>route.evaluate(el=>Number(getComputedStyle(el).opacity));
  await page.locator(".app").evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  await page.mouse.move(10,10);
  const initial=await opacity();
  assert(initial>0&&initial<1);
  await heading.hover();
  assert.equal(await opacity(),1);
  assert.equal(await heading.getAttribute('aria-pressed'),'false');
  assert.equal(await page.evaluate(()=>preparePlanSVG().svg.querySelector('[data-light-route]').getAttribute('opacity')),'1');
  await page.mouse.move(10,10);
  assert.equal(await opacity(),initial);
  await heading.click();
  await page.mouse.move(10,10);
  assert.equal(await opacity(),1);
  assert.equal(await page.locator('[data-light-id][data-lit]').count(),1);
  assert.equal(await cards.locator('[data-light-row]').getAttribute('aria-pressed'),'true');
  await keys.first().click();
  assert.equal(await page.evaluate(()=>JSON.stringify(state)),before);
  await page.screenshot({path:path.join(job.dir,'cards.png')});
  const ring=await page.evaluate(()=>{
   const C=FurnishCeiling,source={id:'ring',roomId:ROOMS[0].id,name:'客厅吊顶',height:2600,kind:'profile',
    section:C.sectionPreset('up')[1].section,
    path:{closed:true,join:'miter',segments:C.boundaryPaths({poly:[[1000,1000],[4000,1000],[4000,5000],[1000,5000]]}).map((leg,i)=>({...leg,id:"edge"+i}))}};
   state.ceilings={version:1,items:[source]};
   state.furniture[0].panelActions=[{key:0,gesture:'press',targetId:'ceiling-light:ring',action:'toggle'}];
   renderAll();
   const selector='path[data-light-id="ceiling-light:ring"]';
   const line=C.offsetStations(source,source.section.light.u);
   return {actual:document.querySelector(selector)?.getAttribute('d'),expected:'M'+line.map(p=>p.join(' ')).join('L')+'Z',
    exported:preparePlanSVG().svg.querySelector(selector)?.getAttribute('d')};
  });
  assert.equal(ring.actual,ring.expected);
  assert.equal(ring.exported,ring.expected);
  assert.deepEqual(errors,[]);
  passed=true;
  console.log('PASS mixed gestures, curtain-only key, unused key, panel selection and unchanged design');
 }finally{await browser?.close();job.finish(passed);}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
