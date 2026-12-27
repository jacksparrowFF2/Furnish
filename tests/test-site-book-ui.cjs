'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const A=require('../scripts/lib/test-artifacts.cjs'),V=require('../scripts/lib/browser-verification.cjs');

async function check(context,url,output){
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(url);
 await page.waitForFunction(()=>!repositoryBooting);
 page.setDefaultTimeout(60000);
 page.on('pageerror',e=>console.error(e.message,e.stack?.slice(0,320)));
 await page.evaluate(async()=>{await setView('3d');await View3D.automationReady();});
 const shot=name=>page.screenshot({path:path.join(output,name+'.png')});
 const click=selector=>page.locator(selector).first().click();
 await shot('toolbar');
 await require('./helpers/workspace-menu.cjs')(page)('site','experience');
 const drawing=page.waitForEvent('download');await click('.site-rooms [data-room]');await click('[data-plan]');
 assert(fs.readFileSync(await (await drawing).path(),'utf8').includes('viewBox'));
 assert.equal(await page.locator('[data-add]:visible').count(),0);
 const room=await page.inputValue('.site-dialog select');
 await click('[data-site-records]');await page.waitForSelector('[data-add=records]');
 await click('[data-site-back]');await page.waitForSelector('[data-site-records]');
 assert.equal(await page.inputValue('.site-dialog select'),room);
 await click('[data-site-records]');await page.waitForSelector('[data-add=records]');
 await page.selectOption('.site-dialog select','');
 for(const name of ['冷水支路','同路径支路']){
  await click('[data-add=routes]');
  await page.fill('.site-dialog [name=title]',name);
  await page.fill('.site-dialog [name=points]','200,200,600\n3200,200,600\n3200,2400,600');
  await click('.site-dialog form button');
 }
 assert.equal(await page.evaluate(()=>state.siteBook.routes[0].diameter),20);
 await click('[data-add=records]');await page.fill('.site-dialog [name=title]','测试记录');
 await page.setInputFiles('.site-dialog [name=file]',{name:'proof.pdf',mimeType:'application/pdf',buffer:Buffer.from('test')});
 await click('.site-dialog form button');await page.waitForSelector('[data-save="0"]');
 const download=page.waitForEvent('download');await click('[data-export]');
 assert(fs.readFileSync(await (await download).path(),'utf8').includes('dGVzdA=='));
 assert.match(await page.locator('.site-rooms').innerText(),/净 .*原始 .*减少/);
 await shot('book');
 await click('[data-view^="site/"]');await page.waitForSelector('#showcase[data-ready]');
 const route=page.locator('[aria-label="定位管线"]');
 const key=await route.inputValue();assert.match(key,/^site\//);
 await page.uncheck('[data-context]');
 await page.selectOption('[aria-label="管线类别"]','cold');
 assert.equal(await route.inputValue(),'');
 await page.waitForSelector('[data-action=save]:enabled');
 // Read the actual projected cold-water stroke, then pick it in CSS pixels.
 const canvas=page.locator('#showcase canvas');
 const point=await canvas.evaluate(c=>{
  const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  for(let i=0;i<pixels.length;i+=4){
   if(pixels[i]===22&&pixels[i+1]===119&&pixels[i+2]===208){
    const x=(i/4%c.width)*c.clientWidth/c.width,y=Math.floor(i/4/c.width)*c.clientHeight/c.height;
    if(x>300&&y>55&&x<c.clientWidth-30&&y<c.clientHeight-30)return {x,y};
   }
  }
 });
 assert.ok(point);await canvas.click({position:point});
 assert.equal(await route.inputValue(),key);
 await page.waitForSelector('[data-action=save]:enabled');
 await page.check('[data-context]');
 await page.waitForSelector('[data-action=save]:enabled');
 await canvas.click({position:point});assert.notEqual(await route.inputValue(),key);
 await canvas.click({position:point});assert.equal(await route.inputValue(),key);
 await page.waitForSelector('[data-action=save]:enabled');
 const png=page.waitForEvent('download');await click('[data-action=save]');
 const bytes=fs.readFileSync(await (await png).path());
 assert.equal(bytes.toString('ascii',1,4),'PNG');
 assert.equal(bytes.toString('base64'),await canvas.evaluate(c=>c.toDataURL().split(',')[1]));
 await shot('pipes');await page.keyboard.press('Escape');
 await page.evaluate(()=>{undo();if(state.siteBook.records.length)throw Error('undo');redo();});
 const pose=()=>page.evaluate(async()=>JSON.stringify((await View3D.captureInspectionView()).pose));
 const before=await pose();
 await require('./helpers/workspace-menu.cjs')(page)('tour','experience');await page.waitForSelector('#showcase[data-ready]');
 await page.uncheck('[data-ease]');await click('[data-next="1"]');await click('[data-star]');
 await page.waitForTimeout(450);await shot('tour');
 const gallery=page.waitForEvent('download');await page.getByText('导出收藏',{exact:true}).click();
 assert(fs.readFileSync(await (await gallery).path(),'utf8').includes('data:image/jpeg'));
 await page.keyboard.press('Escape');
 await page.waitForSelector('#showcase',{state:'detached'});assert.equal(await pose(),before);
 const saved=await page.evaluate(async()=>{await FurnishMaterialUI.open();return JSON.stringify(state);});
 await click('[data-style-preview]');await click('[data-slot=B]');
 assert(await page.evaluate(()=>FurnishMaterialUI.work()===state));
 await page.locator('[data-style-preview]').nth(1).click();
 await page.getByText('收起面板',{exact:true}).click();await shot('folded');
 await click('[data-compare]');await page.waitForSelector('.ab-frame img');
 assert.notEqual(await page.evaluate(()=>View3D.indoorDaylightStatus()?.state),'preparing');
 assert.match(await page.locator('.ab-A').innerText(),/^A · .+/);
 await click('[data-side]');await click('[data-original]');
 assert(await page.locator('.ab-original').isVisible());
 await click('[data-original]');await click('[data-side]');
 await shot('compare');await click('[data-end]');
 assert.equal(await page.evaluate(()=>JSON.stringify(state)),saved);
 await page.getByText('展开面板',{exact:true}).click();
 await click('[data-material-apply]');
 assert.notEqual(await page.evaluate(()=>JSON.stringify(state)),saved);
 assert.equal(await page.evaluate(()=>{undo();return JSON.stringify(state);}),saved);
 await page.reload();await page.waitForFunction(()=>!repositoryBooting);
 assert.equal(await page.evaluate(()=>state.siteBook.records[0].file),'proof.pdf');
 await page.evaluate(async()=>{await FurnishMaterialUI.open();});
 await click('[data-style-preview]');await click('[data-copy]');
 assert.equal(await page.getAttribute('[data-slot=B]','aria-pressed'),'true');
 await click('[data-keep]');await page.fill('.site-dialog form input','材质验证');
 await click('.site-dialog form button');
 assert.equal(await page.evaluate(()=>FurnishDesign.activeDesign(store,PLAN.id)?.name),'材质验证');
 assert.deepEqual(errors,[]);return {passed:true};
}
(async()=>{
 const job=A.createRun({prefix:'site-book-'});let browser,server,passed=false;
 try{
  const root=job.workspace('workspace',V.projectRoot,{privateProjects:false});
  server=await V.staticServer(root);
  browser=await V.loadPlaywright().chromium.launch(V.configuration().launchOptions);
  const results=[];
  for(const [mode,url] of [['http',server.baseURL],['file',pathToFileURL(path.join(root,'index.html')).href]]){
   const context=await browser.newContext({offline:mode==='file',viewport:{width:1440,height:840},deviceScaleFactor:1});
   try{
    const output=path.join(job.dir,mode);fs.mkdirSync(output);
    results.push({mode,...await check(context,url,output)});
   }finally{await context.close();}
  }
  fs.writeFileSync(path.join(job.dir,'results.json'),JSON.stringify({passed:true,results},null,2));
  console.log('PASS site book, tour and material drafts in HTTP and direct file: '+job.dir);
  passed=true;
 }finally{if(browser)await browser.close();if(server)await server.close();job.finish(passed);}
})().catch(error=>{console.error(error);process.exitCode=1;});
