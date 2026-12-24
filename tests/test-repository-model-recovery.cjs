'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const V=require('../scripts/lib/browser-verification.cjs');
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const models=require('../scripts/project-models.cjs');
async function main(){
 const job=createRun({prefix:'model-recovery-'});
 let server,browser,passed=false;
 try{
  const root=job.workspace('workspace',V.projectRoot,{privateProjects:false,files:['index.html','manifest.webmanifest']});
  const saved=structuredClone(require('./fixtures/fictional-workspace.furnish.json').workspace);
  const {planId}=saved;
  // Register the fixture without distributing any private project assets.
  const dir=job.discard('workspace/projects/fixture');
  fs.mkdirSync(path.join(dir,'assets/runtime'),{recursive:true});
  fs.writeFileSync(path.join(dir,'project.json'),JSON.stringify({format:1,planId,modelManifest:'assets/runtime/manifest.json'}));
  fs.writeFileSync(path.join(dir,'assets/runtime/manifest.json'),JSON.stringify({format:1,assets:{}}));
  models.offline(root);
  const curtain={id:'split',name:'双开窗帘',type:'curtain_mijia_3_pro',w:2500,d:100,h:2600,cx:1800,cy:800,rot:0,color:'#fafafa',curtainLeftOpen:1,curtainRightOpen:.25};
  saved.work[planId].furniture.push(curtain);
  saved.updatedAt=Date.now()+10000;
  server=await V.staticServer(root,undefined,{localWorkspace:true});
  browser=await V.loadPlaywright().chromium.launch(V.configuration().launchOptions);
  for(const url of [pathToFileURL(path.join(root,'index.html')).href,server.baseURL]){
   const page=await browser.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url);
   await page.waitForFunction(()=>!repositoryBooting);
   await page.evaluate(async input=>{
    if(repositoryClient)input._repository={revision:repositoryClient.revision};
    await FurnishStorage.write(input);
    localStorage.removeItem(STORE);
   },saved);
   await page.reload();
   await page.waitForFunction(()=>!repositoryBooting);
   const result=await page.evaluate(()=>({
    plan:PLAN.id,registered:FurnishModelAssets.hasProject(),mode:repositoryClient?.status.mode,
    left:getF('split')?.curtainLeftOpen,right:getF('split')?.curtainRightOpen
   }));
   assert.deepEqual(result,{plan:planId,registered:true,mode:url.startsWith('file:')?undefined:'saved',left:1,right:.25});
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('PASS',new URL(url).protocol,'registered curtain cache recovery');
  }
  passed=true;
 }finally{await browser?.close();await server?.close();job.finish(passed);}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
