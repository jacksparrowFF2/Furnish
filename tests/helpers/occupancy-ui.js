'use strict';
module.exports=async(p,V)=>{
 const assert=require('node:assert/strict'),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 if(V.mode!=='desktop'){
  const {workspace}=require('../fixtures/fictional-workspace.furnish.json');
  await p.evaluate(async w=>{w.updatedAt=Date.now();localStorage.setItem('huxing-design-v'+w.v,JSON.stringify(w));await FurnishStorage.write(w);},workspace);
  await p.reload();await p.waitForFunction(()=>!repositoryBooting);
 }
 p.setDefaultTimeout(12000);
 const asset=require('../../src/io/model-assets.js').local;
 await p.evaluate(([fridge,panel])=>{window.FurnishFridgeBlenderAsset=fridge;window.FurnishPanelBullG12Asset=panel;},
  [asset('fridge-blender-asset.js'),asset('panel-bull-g12-blender-asset.js')]);
 await p.evaluate(()=>{
  const entries=FurnishCatalogData.library.flatMap(c=>c.items);
  const chair=createCatalogFurniture(entries.find(it=>it[0]==='chair'),3500,1600)[0];
  const fridge=createCatalogFurniture(entries.find(it=>it[0]==='fridge_french_drawer'),1800,1300)[0];
  const B=FurnishCabinetBuilder,box={boxId:'box1'};
  let f=B.update(B.create({id:'experience-cabinet',cx:5200,cy:1300,rot:0}),box,{w:720,h:2000,d:500});
  f=B.add(f,'door',box).furniture;
  const panel={id:'switch',type:'panel_bull_g12',panelVariant:'switch1-single',name:'客厅开关',w:86,h:86,d:10,color:'#ffffff',mountHeight:1100,cx:1000,cy:3000,rot:0,
   panelActions:[{key:0,gesture:'press',targetId:'lamp',action:'toggle'}]};
  const lamp=createCatalogFurniture(entries.find(it=>it[0]==='downlight_philips_dl269'),2500,3100)[0];lamp.id='lamp';
  mutate(()=>{state.furniture=[chair,fridge,f,panel,lamp];});
 });
 const snapshot=()=>p.evaluate(()=>[snap(),undoStack.length,redoStack.length]);
 const before=await snapshot();
 await p.click('[data-project-action="design-experience"]');await p.click('[data-project-action="design-stay"]');
 await p.selectOption('#stay-plan','2');await p.click('#stay-go');
 const check=()=>assert.deepEqual(errors,[]);
 await p.waitForSelector('#stay[open]',{timeout:30000}).catch(async e=>{console.log(await p.evaluate(()=>document.body.innerText.slice(-450)),errors);throw e;});
 check();
 await p.waitForFunction(()=>document.querySelector('#stay-actions')?.textContent.includes('左门'));
 const goal=await p.locator('#stay-spot').inputValue();
 await p.selectOption('#stay-goal',goal);
 await p.waitForFunction(()=>document.querySelector('#stay-distance').textContent==='到达站位');
 await V.screenshot('fridge');
 await p.keyboard.press('e');
 assert.match(await p.innerText('#stay-message'),/左门已切换/);
 assert.deepEqual(await snapshot(),before);
 const visit=async name=>{
  const value=await p.locator('#stay-spot option').evaluateAll((opts,name)=>opts.find(o=>o.text.includes(name))?.value,name);
  assert(value);await p.selectOption('#stay-spot',value);await p.waitForTimeout(450);
 };
 await visit('开关 /');await p.keyboard.press('e');
 assert.match(await p.innerText('#stay-message'),/筒灯.*开/);await V.screenshot('switch');
 await p.click('#stay-path');assert.match(await p.innerText('#stay-message'),/候选动线/);
 await visit('就座');
 await p.click('[data-stay-action="0"]');await p.waitForSelector('#stay-up:visible');
 await V.screenshot('seated');await p.click('#stay-up');
 await visit('柜体');await V.screenshot('cabinet');
 await p.click('[data-stay-action="0"]');assert.match(await p.innerText('#stay-message'),/柜门已切换/);await p.selectOption('#stay-light','night');
 await p.click('#stay-note');await V.screenshot('night');
 await p.selectOption('#stay-goal',await p.locator('#stay-spot').inputValue());
 await p.waitForFunction(()=>document.querySelector('#stay-distance').textContent==='到达站位');
 await p.keyboard.down('s');
 await p.waitForFunction(()=>document.querySelector('#stay-distance').textContent.endsWith(' m'));
 await p.keyboard.up('s');
 await p.keyboard.press('Escape');await p.waitForSelector('#stay-review');
 assert.deepEqual(await snapshot(),before);check();await V.screenshot('summary');
 await p.click('#stay-review');await p.waitForSelector('#lr-list');
 assert.match(await p.innerText('#lr-list'),/模拟入住.*|现场复核/);check();
 await p.getByRole('button',{name:'返回入住回顾'}).click();
 await p.click('#stay-utilities');await p.waitForSelector('#ut-create');
 await p.getByRole('button',{name:'返回入住回顾'}).click();await p.waitForSelector('#stay-review');
 await p.evaluate(async()=>{closeDialog();await setView('3d');await View3D.automationReady();});
 await p.click('[data-project-action="design-experience"]');await p.click('[data-project-action="design-stay"]');await p.click('#stay-go');
 await p.waitForSelector('#stay[open]');await p.click('#stay-finish');
 await p.waitForSelector('#stay-review');assert(await p.evaluate(()=>is3D()));
 assert.deepEqual(await snapshot(),before);check();
 return ['walk','appliances','seated','cabinet','night','restore'];
};
