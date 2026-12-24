const assert=require('node:assert/strict');
module.exports=async(p,V)=>{
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.evaluate(()=>{
  const B=FurnishCabinetBuilder;
  let f=B.update(B.create({id:'workbench',cx:5000,cy:4500,rot:0}),{boxId:'box1'},{w:800,h:1200,d:600});
  for(const at of [.25,.6])f=B.add(f,'shelf',{boxId:'box1',at}).furniture;
  mutate(()=>{state.furniture=[f];});
  FurnishCabinetBuilderUI.open(f.id);
 });
 const el=s=>p.locator('#cab-builder '+s);
 await el('canvas').first().waitFor();
 await el('[placeholder="查找组件"]').fill('活动层板');
 assert.equal(await el('.builder-card:visible').count(),1);
 await el('[placeholder="查找组件"]').fill('');
 await el('.builder-fold').click();
 assert.equal(await el('.builder-tree-component:visible').count(),0);
 await el('[placeholder="搜索柜箱或部件"]').fill('活动层板');
 assert.equal(await el('.builder-tree-component:visible').count(),2);
 await el('.builder-tree-component').first().click();
 await el('[placeholder="搜索柜箱或部件"]').fill('');
 await el('[data-builder-fit]').click();
 await V.screenshot('workbench');
 assert.deepEqual(errors,[]);
 return {passed:true};
};
