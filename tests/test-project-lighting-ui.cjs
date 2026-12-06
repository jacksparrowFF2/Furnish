'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const A=require('../scripts/lib/test-artifacts.cjs'),V=require('../scripts/lib/browser-verification.cjs');

async function check(context,url,output){
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(url);
 await page.waitForFunction(()=>!repositoryBooting);
 const camera=await page.evaluate(async()=>{
  const id='custom_lighting_fixture',corners=[[20,20],[520,20],[520,460],[20,460]];
  const walls=corners.map((a,i)=>({id:'wall-'+i,a,b:corners[(i+1)%corners.length],kind:'e',thickness:200}));
  registerCustomWork({architecture:{draft:{id,name:'普通户型灯光验收',version:1,width:540,height:480,scale:10,source:'dxf',image:'',walls,openings:[]}}});
  setPlan(id);
  if(FurnishModelAssets.hasProject())throw Error('The ordinary fixture must have no project profile');
  mutate(()=>{
   state.furniture=[{id:'floor-lamp',name:'落地灯',type:'floorlamp',w:400,d:400,h:1550,cx:2600,cy:1900,rot:0,color:'#ddd6c3'}];
   state.scene3d={...state.scene3d,night:true,lamps:true,cut:2.8};
  });
  await setView('3d');
  return View3D.automationCamera({mode:'orbit',position:{x:2600,y:3400,z:1400},target:{x:2600,y:1900,z:1100},horizontalFov:65});
 });
 await page.locator('#showMenu>summary').click();
 await page.locator('#viewport-quality-toggle').click();
 const bloom=page.locator('#viewport-bloom');
 assert(await bloom.isVisible());
 assert(await bloom.isEnabled());
 const snap=async name=>{
  await page.evaluate(()=>View3D.automationReady());
  const png=Buffer.from((await page.evaluate(()=>View3D.image())).split(',')[1],'base64');
  fs.writeFileSync(path.join(output,name+'.png'),png);
  return png;
 };
 const plain=await snap('night');
 await bloom.click();
 await page.waitForFunction(()=>document.querySelector('#viewport-bloom').getAttribute('aria-pressed')==='true');
 const glowing=await snap('night-bloom');
 assert(!plain.equals(glowing),'An ordinary production lamp must visibly change with Bloom');
 await page.locator('[data-t=lamps]').evaluate(button=>button.click());
 const switchedOff=await snap('lights-off-bloom');
 await bloom.evaluate(button=>button.click());
 assert(switchedOff.equals(await snap('lights-off')),'A switched-off lamp may not leave a glow');
 await page.locator('[data-t=night]').evaluate(button=>button.click());
 await page.waitForFunction(()=>document.querySelector('#viewport-bloom').hidden);
 assert.deepEqual(errors,[]);
 return {camera,bloomChangesFrame:true,offFramesIdentical:true,daytimeControlHidden:true};
}

(async()=>{
 const job=A.createRun({prefix:'ordinary-project-lighting-'});let browser,server,passed=false;
 try{
  const root=job.workspace('workspace',V.projectRoot,{privateProjects:false});
  server=await V.staticServer(root);
  browser=await V.loadPlaywright().chromium.launch(V.configuration().launchOptions);
  const results=[];
  for(const [mode,url] of [['http',server.baseURL],['file',pathToFileURL(path.join(root,'index.html')).href]]){
   const context=await browser.newContext({offline:mode==='file',viewport:{width:1180,height:840},deviceScaleFactor:1});
   try{
    const output=path.join(job.dir,mode);fs.mkdirSync(output);
    results.push({mode,...await check(context,url,output)});
   }finally{await context.close();}
  }
  fs.writeFileSync(path.join(job.dir,'results.json'),JSON.stringify({passed:true,results},null,2));
  console.log('PASS ordinary-project Bloom, switched-off lights and daytime control in HTTP and direct file: '+job.dir);
  passed=true;
 }finally{if(browser)await browser.close();if(server)await server.close();job.finish(passed);}
})().catch(error=>{console.error(error);process.exitCode=1;});
