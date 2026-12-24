'use strict';
const assert=require('node:assert/strict');

module.exports=async(page,V)=>{
 const preferenceKey='furnish-observation-v1';
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const picker=page.locator('#progressive-mode');
 const nextView=view=>page.evaluate(view=>setView(view),view);

 await nextView('3d');
 await picker.waitFor();
 assert.deepEqual(await picker.locator('option').evaluateAll(options=>options.map(({value,text})=>[value,text])),[
  ['raster-daylight','实时日光'],['smooth','流畅观察']
 ]);
 assert.equal(await picker.inputValue(),'raster-daylight');
 await V.screenshot('daylight');

 await picker.selectOption('smooth');
 assert.equal(await page.locator('#progressive-controls').getAttribute('data-state'),'smooth');
 assert.equal(await page.locator('#progressive-status').textContent(),'');
 await V.screenshot('smooth');
 await nextView('2d');
 assert.equal(await picker.count(),0);
 await page.reload();
 await page.locator('#repository-loading').waitFor({state:'hidden'});
 await nextView('3d');
 await picker.waitFor();
 assert.equal(await picker.inputValue(),'smooth');
 await nextView('2d');

 for(const legacy of ['auto','detail']){
  await page.evaluate(({key,legacy})=>localStorage.setItem(key,legacy),{key:preferenceKey,legacy});
  await page.reload();
  await page.locator('#repository-loading').waitFor({state:'hidden'});
  await nextView('3d');
  await picker.waitFor();
  assert.equal(await picker.inputValue(),'raster-daylight');
  assert.equal(await page.locator('#view3d iframe,#progressive-image,#progressive-retry').count(),0);
  await nextView('2d');
 }

 await nextView('3d');
 await picker.selectOption('smooth');
 await picker.selectOption('raster-daylight');
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),preferenceKey),'raster-daylight');
 assert.equal(await page.locator('#progressive-controls').getAttribute('data-state'),'raster-daylight');
 await page.locator('[data-project-action="design-experience"]').click();
 assert(await page.locator('[data-work-tool="hd"]').isVisible());
 await page.keyboard.press('Escape');
 assert.deepEqual(errors,[]);
 return ['Two main-canvas modes, live switching and stored preferences','Legacy progressive preferences open real-time daylight','Independent HD preview remains available'];
};
