'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {execFileSync,spawn} = require('node:child_process');
const {once} = require('node:events');
const {pathToFileURL} = require('node:url');
const browserTools = require('../scripts/lib/browser-verification.cjs');
const {freePort} = require('../scripts/lib/electron-diagnostics.cjs');
const {createRun} = require('../scripts/lib/test-artifacts.cjs');
const expectedModels = require('../assets/models/public-models.json').builtInTypes;
const {include} = require('../scripts/share/manifest.json');

const relativeFiles = [...include,'README.md','package.json','src/data/plans.js','projects/demo/project.json','projects/workspace.furnish.json'];
const browserErrors = [];

function auditPrivateCopies(app) {
  const root=path.resolve(__dirname,'..');
  const candidates=['projects/workspace.furnish.json'];
  const projects=require('../scripts/project-models.cjs').locations(root);
  for(const {directory} of projects) {
    for(const item of fs.readdirSync(directory,{recursive:true,withFileTypes:true})) {
      if(item.isFile())candidates.push(path.join(item.parentPath,item.name));
    }
  }
  const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const sizes=new Set(relativeFiles.map(name=>fs.statSync(path.join(app,name)).size));
  const privateHashes=new Set();
  for(const candidate of candidates) {
    const file=path.resolve(root,candidate),stat=fs.statSync(file,{throwIfNoEntry:false});
    if(stat?.isFile()&&sizes.has(stat.size))privateHashes.add(sha(file));
  }
  const approved=new Set(include);
  for(const name of relativeFiles) {
    const hash=sha(path.join(app,name)),original=path.join(root,name);
    // Standalone project deliverables also contain copies of app resources.
    const publicSource=approved.has(name)&&fs.existsSync(original)&&sha(original)===hash;
    assert.ok(!privateHashes.has(hash)||publicSource,'Project data copied into '+name);
  }
}

async function ready(page) {
  await page.waitForFunction(()=>typeof repositoryBooting==='boolean'&&!repositoryBooting);
}

function appErrors(page) {
  page.on('pageerror',error=>browserErrors.push(error.stack??error.message));
  page.on('console',message=>{if(message.type()==='error')browserErrors.push(message.text());});
  page.on('response',response=>{
    if(response.status()>=400)browserErrors.push(`${response.status()} ${response.url()}`);
  });
}

async function assertModels(page) {
  const faults=await page.evaluate(()=>state.furniture.map(f=>[f.type,furnitureError(f)]).filter(([,error])=>error));
  assert.deepEqual(faults,[],'A model fell back to an error box');
}

async function openServer(workspace, log) {
  const port=await freePort();
  const origin=`http://127.0.0.1:${port}`;
  const server=spawn(process.execPath,['scripts/serve.cjs'],{
    cwd:workspace,env:{...process.env,FURNISH_PORT:String(port)},stdio:['ignore',log,log]
  });
  try {
    for(let attempt=0;attempt<60;attempt++) {
      try {
        if((await fetch(origin+'/api/furnish/storage')).ok)return {server,origin};
      } catch {/* wait for listen */}
      if(server.exitCode!==null)throw Error('Packaged server did not start');
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    throw Error('Packaged server timed out');
  } catch(error) {
    if(server.exitCode===null)server.kill();
    throw error;
  }
}

async function testEditor(browser,origin,job) {
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  appErrors(page);
  await page.goto(origin);
  await ready(page);
  const initial=await page.evaluate(()=>({
    plan:PLAN.id,caseId:store.activeDesigns[PLAN.id],status:repositoryClient.status.mode,
    modelTypes:[...new Set(libAll().flatMap(group=>group.items.map(item=>item[0])))].sort(),
    id:state.furniture.find(f=>f.type==='sofa').id
  }));
  assert.equal(initial.plan,'public_demo_flat');
  assert.equal(initial.status,'saved');
  assert.deepEqual(initial.modelTypes,[...expectedModels].sort());

  const casePath='/api/furnish/case-history/'+initial.plan+'/'+initial.caseId;
  assert.deepEqual(await (await fetch(origin+casePath)).json(),[]);
  await page.locator('#bar-manage-designs').click();
  await page.locator('[data-design-action="history"]').click();
  await page.locator('#recovery-create').click();
  await page.locator('[data-recovery-preview]').first().waitFor();
  const baseline=await (await fetch(origin+casePath)).json();
  assert.equal(baseline.length,1);
  await page.locator('#dlgClose').click();

  const sofa=page.locator('#gFurn [data-fid="'+initial.id+'"]');
  await sofa.click();
  if(!await page.locator('#fX').isVisible())await page.locator('#tgPanel').click();
  const x=page.locator('#fX'),shiftedX=Number(await x.inputValue())+240;
  await x.fill(String(shiftedX));
  await x.press('Tab');
  const identity=page.locator('[data-property-fold="identity"]');
  if(!await identity.evaluate(el=>el.open))await identity.locator('summary').click();
  await page.locator('#fName').fill('2D 编辑验收');
  await page.locator('#fName').press('Tab');
  assert.equal(await page.evaluate(id=>getF(id).name,initial.id),'2D 编辑验收');
  await page.screenshot({path:path.join(job.dir,'2d.png')});

  await page.locator('[data-view="3d"]').click();
  await page.waitForFunction(()=>is3D()&&!switching);
  await page.evaluate(async id=>{
    closeDrawers();
    await View3D.automationCamera({focusIds:[id],horizontalFov:60});
    selectIds([id]);
  },initial.id);
  const move=page.locator('#fab [data-scene-move]');
  await assertModels(page);
  if(await move.getAttribute('aria-pressed')!=='true')await move.click();
  try {
    const axis=page.locator('[data-transform-axis="z"]');
    await axis.waitFor({state:'visible'});
    await axis.press('Enter');
    const height=page.locator('.scene-transform input[type="number"]');
    await height.fill('120');
    await height.press('Enter');
  } catch(error) {
    await page.screenshot({path:path.join(job.dir,'3d-before-edit.png')});
    browserErrors.push(JSON.stringify(await page.evaluate(()=>({
      lang:document.documentElement.lang,selection:ui.sel,move:ui.sceneMove,
      stage:document.querySelector('#stage')?.className,
      transform:document.querySelector('.scene-transform')?.outerHTML.slice(0,450)
    }))));
    throw error;
  }
  assert.equal(await page.evaluate(id=>FurnishProducts.bottomHeight(getF(id)),initial.id),120);
  await page.screenshot({path:path.join(job.dir,'3d.png')});

  await page.keyboard.press('ControlOrMeta+s');
  await page.evaluate(()=>FurnishRepository.flush());
  const afterEdit=await (await fetch(origin+'/api/furnish/workspace')).json();
  const saved=afterEdit.workspace.work[initial.plan].furniture.find(f=>f.id===initial.id);
  assert.equal(saved.name,'2D 编辑验收');
  assert.equal(saved.cx,shiftedX);
  assert.equal(saved.mountHeight,120);
  await page.reload();
  await ready(page);
  assert.equal(await page.evaluate(id=>getF(id).mountHeight,initial.id),120);

  const versions=await (await fetch(origin+casePath)).json();
  const index=await page.evaluate(({versions,planId,caseId,id})=>[
    ...hist.filter(h=>h.planId===planId&&h.caseId===caseId).map(h=>({ts:h.ts})),...versions
  ].sort((a,b)=>b.ts-a.ts).findIndex(v=>v.id===id),{versions,planId:initial.plan,caseId:initial.caseId,id:baseline[0].id});
  assert.ok(index>=0);
  await page.locator('#bar-manage-designs').click();
  await page.locator('[data-design-action="history"]').click();
  await page.locator('[data-recovery-preview="'+index+'"]').click();
  await page.getByRole('button',{name:'恢复此方案',exact:true}).click();
  await page.evaluate(()=>FurnishRepository.flush());
  await page.reload();
  await ready(page);
  assert.equal(await page.evaluate(id=>getF(id).name,initial.id),'演示沙发');
  assert.equal(await page.evaluate(id=>FurnishProducts.bottomHeight(getF(id)),initial.id),0);
  const restored=await (await fetch(origin+'/api/furnish/workspace')).json();
  assert.equal(restored.workspace.activeDesigns[initial.plan],initial.caseId);
  const reverted=restored.workspace.work[initial.plan].furniture.find(f=>f.id===initial.id);
  assert.equal(reverted.name,'演示沙发');
  assert.equal(reverted.cx,shiftedX-240);
  assert.equal(reverted.mountHeight??0,0);
  assert.ok((await fetch(origin+'/api/furnish/backups').then(r=>r.json())).length);
  await context.close();
  return ['opened fictional workspace','edited in 2D','edited height with the 3D control','saved into the workspace and reloaded','restored an earlier case version'];
}

async function testOffline(browser,workspace) {
  const context=await browser.newContext({offline:true,viewport:{width:1440,height:1000}});
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  appErrors(page);
  await page.goto(pathToFileURL(path.join(workspace,'index.html')).href);
  await ready(page);
  await page.locator('#gFurn [data-fid]').first().waitFor();
  await page.locator('[data-view="3d"]').click();
  await page.waitForFunction(()=>is3D()&&!switching);
  await page.evaluate(async()=>{
    const items=new Map(LIB.flatMap(group=>group.items).map(item=>[item[0],item]));
    state.furniture=[...items].map(([type,it],index)=>({
      ...FurnishProducts.initial({type,w:it[2],d:it[3]}),id:`public-${index}`,type,name:it[1],w:it[2],d:it[3],
      color:it[4],cx:550+(index%8)*850,cy:500+Math.floor(index/8)*580,rot:0
    }));
    await View3D.automationReady();
  });
  await assertModels(page);
  assert.ok(await page.evaluate(async()=>(await View3D.blenderScene()).buffer?.byteLength));
  await context.close();
  return 'opened directly offline and rendered all 52 public model types';
}

async function main() {
  const job=createRun({prefix:'share-package-'});
  let browser, server, passed=false;
  const log=fs.openSync(path.join(job.dir,'server.log'),'w');
  console.log('Share package evidence: '+job.dir);
  try {
    // The standard regression runner audits a fresh archive without needing a
    // browser. Passing a release ZIP also exercises the editor it ships.
    const release=process.argv[2];
    const zip=release?path.resolve(release):require('../scripts/export-share.cjs').build(job.discard('Furnish-Share.zip')).output;
    const windows=process.platform==='win32';
    const entries=execFileSync(windows?'tar.exe':'unzip',windows?['-tf',zip]:['-Z1',zip],{encoding:'utf8'}).trim().split(/\r?\n/);
    assert.deepEqual(entries.sort(),relativeFiles.map(file=>'Furnish-Share/'+file).sort());
    assert.ok(!entries.some(file=>/\.(?:blend\d*|glb|gltf|obj)$|(?:^|\/)\.git(?:\/|$)|projects\/1601/i.test(file)));
    const workspace=job.discard('clean');
    fs.mkdirSync(workspace,{recursive:true});
    execFileSync(windows?'tar.exe':'unzip',windows?['-xf',zip,'-C',workspace]:['-q',zip,'-d',workspace]);
    const app=path.join(workspace,'Furnish-Share');
    for(const file of relativeFiles.filter(file=>/\.(?:html?|[cm]?js|json|md|css)$/i.test(file))){
      assert.doesNotMatch(fs.readFileSync(path.join(app,file),'utf8'),/custom_mv37igji|projects[\\/]1601|area_fmv\w+|FurnishData|1601装修/i,file);
    }
    auditPrivateCopies(app);
    const checks=['verified archive whitelist and checked project file contents'];
    if(release) {
      const launched=await openServer(app,log);
      server=launched.server;
      assert.equal((await fetch(launched.origin+'/projects/workspace.furnish.json')).status,403);
      browser=await browserTools.loadPlaywright().chromium.launch(browserTools.configuration().launchOptions);
      checks.push(...await testEditor(browser,launched.origin,job),await testOffline(browser,app));
    }
    assert.deepEqual(browserErrors,[]);
    const sha256=createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
    fs.writeFileSync(path.join(job.dir,'results.json'),JSON.stringify({checks,sha256,entries:entries.length,modelTypes:expectedModels.length,errors:browserErrors},null,2)+'\n');
    console.log('PASS '+checks.join(', '));
    passed=true;
  } catch(error) {
    fs.writeFileSync(path.join(job.dir,'failure.json'),JSON.stringify({error:error.stack,errors:browserErrors},null,2));
    throw error;
  } finally {
    if(browser)await browser.close();
    if(server&&server.exitCode===null){const exited=once(server,'exit');server.kill();await exited;}
    fs.closeSync(log);
    job.finish(passed);
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
