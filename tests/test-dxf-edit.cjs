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
function outlineDrawing(withBeam=false){
 const rectangles=[
  ['隔墙',[0,0,200,4000]],['隔墙',[5800,0,6000,4000]],['隔墙',[200,0,5800,200]],
  ['隔墙',[200,3800,1500,4000]],['隔墙',[2700,3800,5800,4000]],['窗户',[1500,3800,2700,4000]]
 ];
 if(withBeam)rectangles.unshift(['房梁',[900,2300,3300,2550]]);
 const entities=rectangles.flatMap(([layer,[x0,y0,x1,y1]])=>[
  0,'LWPOLYLINE',8,layer,70,1,10,x0,20,y0,10,x1,20,y0,10,x1,20,y1,10,x0,20,y1
 ]);
 return [0,'SECTION',2,'ENTITIES',...entities,0,'ENDSEC',0,'EOF',''].join('\n');
}
async function freePort(){
 const server=http.createServer();
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const port=server.address().port;
 await new Promise(resolve=>server.close(resolve));
 return port;
}
async function check(page,job,desktop){
 page.setDefaultTimeout(8000);
 page.on('pageerror',e=>console.error(e));
 await page.waitForFunction(()=>!repositoryBooting);
 await page.locator('[data-project-stage="source"]').click();
 await page.locator('[data-project-action="source-new"]').click();
 await page.locator('#trace-name').fill('DXF 编辑验收');
 async function load(selector,source){
  const picker=page.waitForEvent('filechooser');
  await page.locator(selector).click();
  await (await picker).setFiles({name:'test.dxf',mimeType:'application/dxf',buffer:Buffer.from(source)});
 }
 await load('#trace-setup-dxf',outlineDrawing());
 await page.locator('#dxf-unit').selectOption('1');
 await page.locator('#dxf-mode').selectOption('outlines');
 await page.locator('#dxf-import').click();
 await page.locator('#project-ceiling-height').waitFor();
 await page.locator('[data-preparation-step="drawing"]').click();
 const draft=()=>page.evaluate(()=>state.architecture.draft);
 const before=await draft();
 const lines=page.locator('#dxf-source-preview line');
 await lines.first().waitFor({state:'attached'});
 assert.equal(await lines.count(),24);
 if(desktop){
  await desktop.evaluate(({shell})=>{shell.openPath=async file=>{globalThis.drawingPath=file;return '';};});
  await page.locator('#dxf-edit').click();
  await page.getByText(/在 CAD 中保存此副本/).waitFor();
  const file=await desktop.evaluate(()=>globalThis.drawingPath);
  assert.equal(fs.readFileSync(file,'utf8'),outlineDrawing());
  fs.writeFileSync(file,'0\nSECTION');
  await page.getByText(/DXF 未写完/).waitFor();
  assert.equal(await lines.count(),24);
  fs.writeFileSync(file+'.new',outlineDrawing(true));
  fs.renameSync(file+'.new',file);
 }else await load('#dxf-load-edit',outlineDrawing(true));
 await page.getByText(/预览已刷新/).waitFor();
 assert.equal(await lines.count(),28);
 assert.equal(await page.locator('#dxf-unit').inputValue(),'1');
 assert.deepEqual(await draft(),before);
 await page.screenshot({path:path.join(job.dir,desktop?'desktop.png':'offline.png')});
 await page.locator('#dxf-append-edit').click();
 await page.locator('label').filter({hasText:/^房梁/}).locator('[data-append-layer]').selectOption('beam');
 await page.locator('#dxf-append-preview').click();
 assert.match(await page.locator('#dxf-append-result').innerText(),/新增 1 根梁/);
 await page.getByText('确认追加到户型草稿',{exact:true}).click();
 await page.locator('#trace-undo').click();
 assert.ok(await page.locator('#trace-redo').isEnabled());
 await page.locator('#trace-redo').click();
 await page.locator('#trace-finish').click();
 const after=await draft();
 assert.equal(after.beams.length,1);
 assert.equal(after.sourceDXF,outlineDrawing(true));
 assert.deepEqual(after.walls,before.walls);
 assert.deepEqual(after.openings,before.openings);
 if(desktop)await page.evaluate(()=>window.FurnishRepository.flush());
 await page.reload();
 await page.waitForFunction(()=>!repositoryBooting);
 assert.equal((await draft()).sourceDXF,after.sourceDXF);
 assert.deepEqual((await draft()).beams,after.beams);
 console.log('PASS',desktop?'desktop':'offline');
}
async function main(){
 const job=createRun({parent:path.join(root,'verification.noindex/dxf-edit'),prefix:'run-'});
 let desktop,browser,passed=false;
 console.log(job.dir);
 try{
  const workspace=job.workspace('workspace',root,{privateProjects:false,files:['index.html','manifest.webmanifest']});
  const port=await freePort();
  const env={...process.env,FURNISH_DESKTOP_ROOT:workspace,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(port),FURNISH_MCP_DISABLE:'1'};
  delete env.ELECTRON_RUN_AS_NODE;
  desktop=await _electron.launch({executablePath:desktopExecutable(root),env,timeout:60000});
  const page=await desktop.firstWindow();
  await page.waitForURL('http://127.0.0.1:'+port+'/');
  await desktop.evaluate(({BrowserWindow,app},folder)=>{
   BrowserWindow.getAllWindows()[0].setContentSize(1440,960);
   app.setPath('temp',folder);
  },job.dir);
  await check(page,job,desktop);
  await desktop.close();desktop=null;
  browser=await chromium.launch({headless:true,channel:'chrome'});
  const offline=await browser.newPage({viewport:{width:1440,height:960},offline:true});
  await offline.goto(pathToFileURL(path.join(workspace,'index.html')).href);
  await check(offline,job);
  passed=true;
 }finally{
  await browser?.close();await desktop?.close();job.finish(passed);
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
