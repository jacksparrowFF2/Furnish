'use strict';
// Real Electron and the production workspace API, with an isolated copy of the file.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),http=require('node:http');
const {parseArgs}=require('node:util');
const {once}=require('node:events');
const {createConnection}=require('node:net');
const {_electron}=require('playwright');
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const {runtimeFiles}=require('../scripts/package-desktop.cjs');
const root=path.resolve(__dirname,'..');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
async function freePort(){
 const server=http.createServer();
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const port=server.address().port;
 await new Promise(resolve=>server.close(resolve));return port;
}
async function main(){
 const {positionals:[executable],values}=parseArgs({options:{'save-only':{type:'boolean'}},allowPositionals:true});
 const source=path.resolve(process.env.FURNISH_TEST_PROJECT||path.join(root,'tests/fixtures/fictional-workspace.furnish.json')),before=hash(source);
 const job=createRun({parent:path.join(root,'verification.noindex/desktop-verification'),prefix:'unload-'});
 const profile=job.discard('profile'),report={checks:[],dialogs:[]};
 let desktop,passed=false,held;
 const stalled=[];
 async function holdRequest(port,route,headers){
  const socket=createConnection({host:'127.0.0.1',port});stalled.push(socket);
  await once(socket,'connect');
  const closed=once(socket,'close');socket.resume();
  await new Promise((resolve,reject)=>socket.write(`${route} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nContent-Type: application/json\r\nContent-Length: 100\r\n${headers}\r\n{`,error=>error?reject(error):resolve()));
  return {closed};
 }
 try{
  const workspace=job.workspace('workspace',root,{directories:['src','styles','vendor','assets','projects/1601/assets/runtime'],files:['index.html']});
  const disk=job.copy(source,'workspace/projects/workspace.furnish.json',{disposable:false});
  for(const file of runtimeFiles)job.copy(path.join(root,'scripts',file),'workspace/scripts/'+file);
  const port=await freePort(),url='http://127.0.0.1:'+port;
  const env={...process.env,FURNISH_DESKTOP_ROOT:workspace,FURNISH_DESKTOP_PROFILE:profile,FURNISH_PORT:String(port),FURNISH_MCP_DISABLE:values['save-only']?'1':'0'};
  delete env.ELECTRON_RUN_AS_NODE;
  desktop=await _electron.launch({executablePath:executable||require('electron'),args:executable?[]:[path.join(root,'desktop/main.cjs')],env});
  const ready=async page=>page.waitForFunction(()=>!!window.FurnishRepository&&!repositoryBooting,null,{timeout:90000});
  let page=await desktop.firstWindow();await ready(page);
  if(!executable&&process.platform==='darwin'&&env.FURNISH_VERIFY_HEADED!=='1'){
   const flags=await desktop.evaluate(({app,BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0];
    const sample=()=>[win.isVisible(),win.isFocused(),win.isFocusable()];
    const initial=sample();app.emit('activate');app.emit('second-instance');
    return [initial,sample()];
   });
   assert.deepEqual(flags,[[false,false,false],[false,false,false]]);
   await page.screenshot({path:path.join(job.dir,'background.png'),timeout:15000});
   const next=desktop.waitForEvent('window',{timeout:10000});
   await page.evaluate(()=>{window.open('about:blank','_blank');});
   const popup=await next;
   await popup.setContent('<input aria-label="background input">');
   await popup.locator('input').click({timeout:5000});
   await popup.keyboard.type('Furnish');
   assert.equal(await popup.locator('input').inputValue(),'Furnish');
   const windows=await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().map(w=>[w.isVisible(),w.isFocused(),w.isFocusable()]));
   assert.deepEqual(windows,[[false,false,false],[false,false,false]]);
   await popup.close();
   report.checks.push('hidden macOS main and popup, activation, second launch, screenshot and keyboard input');
  }
  await desktop.evaluate(({dialog})=>{
   globalThis.testDialogs=[];globalThis.testChoice=0;
   dialog.showMessageBox=async(_win,options)=>{
    testDialogs.push(options);
    return {response:options.buttons.length>1?testChoice:0};
   };
  });
  const optionalChoice=response=>desktop.evaluate((_electron,n)=>{globalThis.testChoice=n;},response);
  const dialogs=()=>desktop.evaluate(()=>globalThis.testDialogs);
  async function waitForDialogs(count){
   const until=Date.now()+10000;
   while(Date.now()<until){
    const observed=await dialogs();
    if(observed.length>=count)return observed;
    await new Promise(resolve=>setTimeout(resolve,25));
   }
   throw Error('Expected '+count+' dialogs');
  }
  const setColor=(target,color)=>target.evaluate(c=>{
   const f=state.furniture.find(f=>!f.locked);
   if(!f)throw Error('No editable furniture in fixture');
   mutate(()=>{f.color=c;});
   return f.id;
  },color);
  const diskColor=id=>{
   const data=JSON.parse(fs.readFileSync(disk,'utf8')).workspace;
   return data.work[data.planId].furniture.find(f=>f.id===id).color;
  };
  const liveColor=(target,id)=>target.evaluate(id=>state.furniture.find(f=>f.id===id).color,id);
  const windowAction=action=>desktop.evaluate(({BrowserWindow,app,Menu},action)=>{
   const window=BrowserWindow.getAllWindows()[0];
   if(action==='close')window.close();
   else if(action==='quit')app.quit();
   else Menu.getApplicationMenu().items.find(item=>item.label==='视图').submenu.items[0].click(null,window);
  },action);
  const enter=deferred();held=deferred();
  if(!values['save-only'])await page.route('**/api/furnish/workspace',async route=>{
   if(route.request().method()!=='PUT')return route.continue();
   enter.resolve();await held.promise;await route.continue();
  });
  const edited=await setColor(page,'#538a72');
  await page.screenshot({path:path.join(job.dir,'before-refresh.png')});
  const measured=Date.now();
  await Promise.all([page.waitForNavigation({timeout:45000}), (async()=>{
   await windowAction('refresh');
   if(values['save-only'])return;
   await enter.promise;
   assert.notEqual(diskColor(edited),'#538a72');assert.equal((await dialogs()).length,0);
   held.resolve();
  })()]);
  report.saveAndReloadMs=Date.now()-measured;
  await ready(page);
  await page.unrouteAll({behavior:'wait'});
  assert.equal(await liveColor(page,edited),'#538a72');assert.equal(diskColor(edited),'#538a72');assert.equal((await dialogs()).length,0);
  await page.screenshot({path:path.join(job.dir,'after-refresh.png')});
  report.checks.push('Refresh waits for an in-flight write, reloads automatically and shows no modal');
  if(values['save-only']){passed=true;return;}

  // Change the official file through the real API while the desktop keeps its old revision.
  const current=await (await fetch(url+'/api/furnish/workspace')).json();
  current.workspace.work[current.workspace.planId].furniture.find(f=>f.id===edited).color='#a96853';
  const external=await fetch(url+'/api/furnish/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-Furnish-Request':'workspace-v1'},body:JSON.stringify({workspace:current.workspace,baseRevision:current.revision})});
  assert.equal(external.status,200,await external.text());
  await setColor(page,'#792f7a');
  await windowAction('close');
  await page.waitForFunction(()=>repositoryClient.status.mode==='conflict');
  report.dialogs=await waitForDialogs(1);
  assert.match(report.dialogs[0].message,/保存冲突/);
  assert.match(report.dialogs[0].detail,/正式文件包含其他修改/);
  assert.equal(await liveColor(page,edited),'#792f7a');assert.equal(diskColor(edited),'#a96853');
  await page.evaluate(()=>{
   window.originalRecoveryWrite=FurnishStorage.writeSerialized;
   window.originalQuickWrite=FurnishStorage.writeQuick;
   FurnishStorage.writeSerialized=async()=>{throw Error('test: storage unavailable');};
   FurnishStorage.writeQuick=()=>false;
  });
  await optionalChoice(1);await windowAction('refresh');
  report.dialogs=await waitForDialogs(3);
  assert.match(report.dialogs[2].message,/无法确认最新编辑/);
  assert.equal(await liveColor(page,edited),'#792f7a');
  await page.evaluate(()=>{
   FurnishStorage.writeSerialized=window.originalRecoveryWrite;
   FurnishStorage.writeQuick=window.originalQuickWrite;
  });
  const afterConflict=page.waitForNavigation();await windowAction('refresh');await afterConflict;await ready(page);
  assert.equal(await liveColor(page,edited),'#a96853');assert.equal(diskColor(edited),'#a96853');
  const recoveries=await (await fetch(url+'/api/furnish/recoveries')).json();
  assert.ok(recoveries.some(({workspace})=>workspace.work[workspace.planId].furniture.find(f=>f.id===edited)?.color==='#792f7a'));
  report.checks.push('Conflict is specific, cancel keeps edits, failed cache write keeps window open, verified cache refresh preserves the draft and never overwrites the newer file');

  await setColor(page,'#427a86');
  if(process.platform==='darwin'){
   const closed=page.waitForEvent('close');
   await windowAction('close');await closed;
   assert.equal(diskColor(edited),'#427a86');
   await desktop.evaluate(({app})=>app.emit('activate'));
   page=await desktop.firstWindow();await ready(page);
   assert.equal(await liveColor(page,edited),'#427a86');await setColor(page,'#596097');
  }
  report.dialogs=await dialogs();assert.equal(report.dialogs.length,4);
  const runtimeFile=path.join(workspace,'.local/desktop-mcp/runtime.json');
  const mcp=JSON.parse(fs.readFileSync(runtimeFile,'utf8'));
  const bridgeRequest=await holdRequest(mcp.port,'POST /command',`Authorization: Bearer ${mcp.token}\r\n`);
  const backendRequest=await holdRequest(port,'POST /api/furnish/recoveries','X-Furnish-Request: workspace-v1\r\n');
  const quitStarted=Date.now();
  const [[exitCode]]=await Promise.all([once(desktop.process(),'exit',{signal:AbortSignal.timeout(8000)}),windowAction('quit')]);
  assert.equal(exitCode,0);desktop=null;
  report.quitMs=Date.now()-quitStarted;
  await Promise.all([bridgeRequest.closed,backendRequest.closed]);
  assert.equal(fs.existsSync(runtimeFile),false);
  await assert.rejects(fetch(url+'/api/furnish/server'));
  assert.equal(diskColor(edited),process.platform==='darwin'?'#596097':'#427a86');
  report.checks.push('Native close/quit wait for remaining changes before unloading');
  report.checks.push('Open MCP and owned backend requests release their sockets and do not hold Electron open');
  passed=true;
 }finally{
  for(const socket of stalled)socket.destroy();
  held?.resolve();
  if(desktop){
   if(passed)await desktop.close();
   else if(desktop.process().exitCode===null&&desktop.process().signalCode===null){
    const exited=new Promise(resolve=>desktop.process().once('exit',resolve));
    desktop.process().kill();await exited;
   }
  }
  report.passed=passed&&hash(source)===before;
  fs.writeFileSync(path.join(job.dir,'result.json'),JSON.stringify(report,null,2)+'\n');
  job.finish(report.passed);assert.equal(hash(source),before);
  console.log('Desktop unload evidence: '+job.dir);
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
