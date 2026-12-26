/* Portable entry point for the existing browser acceptance cases. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process');
const V=require('./lib/browser-verification.cjs'),Artifacts=require('./lib/test-artifacts.cjs');
const standalone=['beam-roof','cut-board-motion','dining-plan-order','dxf-supplement','furniture-recovery','multi-region-merge','pipe-collisions','recessed-bay','manifold','manifold-kitchen','downlight','manifold-wall-finish','manifold-zero-gap','manifold-floating-distance','telescopic-corners','telescopic-floor-tracks','telescopic20','telescopic20-corners'];
const dependencies={'drawing':['workflow-reimport'],'drawing-readability':['workflow-reimport'],'room-net':['workflow-reimport'],'purchase-orders':['room-net'],'purchase-relink':['purchase-orders'],'furniture-labels':['purchase-orders']};
function cases(){const entries=fs.readdirSync(path.join(__dirname,'verify')).filter(n=>/^verify-.*\.browser\.js$/.test(n)).map(file=>[file.slice(7,-11),'verify/'+file]),current=Object.keys(require('./verify/verify-cabinet-current.browser.cjs').flows).map(name=>[name,'verify/verify-cabinet-current.browser.cjs']);return new Map([...entries,...standalone.map(n=>[n,'verify/verify-'+n+'.cjs']),...current]);}
function plan(names,registry=cases()){
 const result=[],seen=new Set(),visiting=new Set();function add(name){if(!registry.has(name))throw Error('Unknown browser case: '+name+' (use --list)');if(visiting.has(name))throw Error('Cyclic browser dependency: '+name);if(seen.has(name))return;visiting.add(name);for(const dep of dependencies[name]||[])add(dep);visiting.delete(name);seen.add(name);result.push(name);}for(const name of names)add(name);return result;
}
function failed(value){return !!value&&typeof value==='object'&&(value.status==='FAIL'||value.passed===false||Object.values(value).some(v=>v&&typeof v==='object'&&failed(v)));}
async function worker(name){
 if(!process.env.FURNISH_VERIFY_ROOT||path.resolve(process.env.FURNISH_VERIFY_ROOT)===V.projectRoot)throw Error('Run browser cases through scripts/verify-browser.cjs; --worker requires an isolated copy.');
 const config={...V.configuration(),caseName:name},file=cases().get(name);if(!file)throw Error('Unknown browser case '+name);
 if(file.endsWith('.cjs')&&!file.endsWith('.browser.cjs')){require(path.join(__dirname,file));return;}
 const browser=await V.launch();try{
  const page=await browser.newPage();if(name==='tank-preview')await page.goto(config.baseURL+'output/robot-p20max/preview.html');
  const verify=file.endsWith('.browser.cjs')?require(path.join(__dirname,file)):new Function('return ('+fs.readFileSync(path.join(__dirname,file),'utf8')+'\n);')();
  const result=await verify(page,config);if(failed(result))throw Error(JSON.stringify(result));console.log(JSON.stringify({case:name,status:'PASS',result}));
 }catch(error){
  let i=0;for(const context of browser.contexts())for(const p of context.pages())if(p.url()!=='about:blank'&&!p.isClosed())try{const target=config.output('playwright/failures/'+name+'-'+(++i));await p.screenshot({path:target+'.png'});fs.writeFileSync(target+'.json',JSON.stringify(await p.evaluate(()=>({url:location.href,text:document.body.innerText,selection:typeof selIds==='function'?selIds():[],furniture:typeof state!=='undefined'?state.furniture:[]})),null,2));}catch{/* Preserve the original error. */}
  throw error;
 }finally{await browser.close();}
}
function child(args,options={}){
 return new Promise((resolve,reject)=>{const env=options.env||process.env,p=spawn(process.execPath,args,{cwd:env.FURNISH_VERIFY_ROOT||V.projectRoot,env,stdio:['ignore','pipe','pipe'],windowsHide:true});let output='',timedOut=false;const timer=setTimeout(()=>{timedOut=true;if(process.platform==='win32'&&p.pid)spawnSync('taskkill',['/PID',String(p.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});p.kill();},Number(process.env.FURNISH_VERIFY_TIMEOUT||900000));
  for(const stream of [p.stdout,p.stderr])stream.on('data',data=>{output+=data;});p.on('error',e=>{clearTimeout(timer);reject(e);});p.on('close',code=>{clearTimeout(timer);resolve({code:timedOut?124:code,output:output+(timedOut?'\nBrowser case timed out\n':'')});});
 });
}
async function main(args=process.argv.slice(2)){
 const registry=cases();if(args[0]==='--worker'){await worker(args[1]);return;}
 if(args.includes('--list')){for(const name of registry.keys())console.log(name);return;}
 if(args.includes('--help')){console.log('node scripts/verify-browser.cjs [case ... | --all | --list] [--keep-going]\nDefault: portable-smoke (HTTP and offline file://). --keep-going collects all failures and still exits nonzero. Optional environment: FURNISH_VERIFY_URL (bind a dedicated loopback origin), FURNISH_BROWSER_CHANNEL, FURNISH_BROWSER_PATH, FURNISH_VERIFY_HEADED=1, FURNISH_VERIFY_TIMEOUT (ms).');return;}
 const keepGoing=args.includes('--keep-going'),names=args.filter(arg=>arg!=='--keep-going');
 const selected=plan(names.includes('--all')?[...registry.keys()]:names.length?names:['portable-smoke']);
 // Validate dependency installation and URL before copying or starting work.
 const engine=V.loadPlaywright(),config=V.configuration();if(!config.launchOptions.channel){const executable=config.launchOptions.executablePath||engine.chromium.executablePath();if(!fs.existsSync(executable))throw Error('Browser executable missing: '+executable+'. Install the matching Playwright browser or configure PLAYWRIGHT_BROWSERS_PATH / FURNISH_BROWSER_PATH before running acceptance.');}
 const output=path.join(V.projectRoot,'verification.noindex/playwright');fs.mkdirSync(output,{recursive:true});
 const job=Artifacts.createRun({parent:output,prefix:'verification-'}),run=job.dir;
 let server,passed=false;const results=[];
 try{
 const privateCases=new Set(['manifold-floating-distance','beam-roof','cut-board-motion','dxf-supplement','multi-region-merge','pipe-collisions','short-wall-area-3d','short-wall-zones','current-bays','tv-floor-overlay','sink-link-current',...Object.keys(require('./verify/verify-cabinet-current.browser.cjs').flows)]);
 const needsFixtures=selected.some(name=>privateCases.has(name));
 const needsPrivate=needsFixtures||selected.some(name=>['fotile','fotile-previews','dishwasher','model-entry'].includes(name));
 const privateDir=require('./project-models.cjs').projectPath(V.projectRoot,'projects/1601/archives');
 const root=job.workspace('workspace 迁移 #',V.projectRoot,{privateProjects:needsPrivate});
 job.copy(path.join(V.projectRoot,'tests/fixtures'),'workspace 迁移 #/tests/fixtures');
 const fixtureDir=path.join(root,'tests/fixtures/browser');
 if(needsFixtures){
  const legacy=path.join(privateDir,'legacy-root-workspace.furnish.json');
  if(!fs.existsSync(legacy))throw Error('此批次使用 1601 验收资料。请在本地安装归档，或选择通用用例。');
  fs.cpSync(path.join(privateDir,'browser-fixtures'),fixtureDir,{recursive:true});
  if(selected.includes('manifold-floating-distance'))job.copy(legacy,'workspace 迁移 #/projects/1601/archives/legacy-root-workspace.furnish.json');
  if(selected.includes('current-bays'))fs.copyFileSync(legacy,path.join(fixtureDir,'current-bay-workspace.json'));
  if(selected.includes('tv-floor-overlay'))fs.copyFileSync(legacy,path.join(fixtureDir,'tv-floor-workspace.json'));
  if(selected.includes('sink-link-current')||selected.some(name=>Object.hasOwn(require('./verify/verify-cabinet-current.browser.cjs').flows,name)))fs.copyFileSync(legacy,path.join(root,'projects/workspace.furnish.json'));
 }
 fs.mkdirSync(path.join(root,'verification.noindex/playwright/workflow-tools'),{recursive:true});fs.copyFileSync(path.join(fixtureDir,'reimport-input.furnish.json'),path.join(root,'verification.noindex/playwright/workflow-tools/reimport-input.furnish.json'));
 fs.cpSync(fixtureDir,path.join(root,'verification.noindex/playwright/real-drawing'),{recursive:true});
 if(selected.some(name=>name!=='weak-box')){
  const prepared=await child([path.join(root,'scripts/generate-previews.cjs'),...(needsPrivate?[]:['--public-only'])]);fs.writeFileSync(path.join(run,'previews.log'),prepared.output);if(prepared.code!==0)throw Error('Preview preparation failed: '+prepared.output);
 }
 job.generated(path.join(root,'output'));
 job.generated(path.join(root,'verification.noindex'));
 server=await V.staticServer(root,process.env.FURNISH_VERIFY_URL);const env={...process.env,FURNISH_VERIFY_ROOT:root,FURNISH_VERIFY_URL:server.baseURL};
 console.log('Isolated browser verification: '+run+'\nStatic service: '+server.baseURL);
 try{for(const name of selected){console.log('RUN '+name);const started=Date.now(),result=await child([__filename,'--worker',name],{env});fs.writeFileSync(path.join(run,name+'.log'),result.output);results.push({name,status:result.code===0?'PASS':'FAIL',seconds:Math.round((Date.now()-started)/100)/10,log:name+'.log'});fs.writeFileSync(path.join(run,'results.json'),JSON.stringify({selected,results,notRun:selected.slice(results.length)},null,2));console.log(results.at(-1).status+' '+name);if(result.code!==0){console.error(result.output.slice(-6000));if(!keepGoing)break;}}}
 finally{await server.close();fs.writeFileSync(path.join(run,'results.json'),JSON.stringify({selected,results,notRun:selected.slice(results.length)},null,2));console.log('Results: '+path.join(run,'results.json'));}
 if(results.length!==selected.length||results.some(r=>r.status==='FAIL'))throw Error('Browser verification failed; inspect the case log.');
 passed=true;
 }catch(e){fs.writeFileSync(path.join(run,'failure.json'),JSON.stringify({error:e.message,stack:e.stack,selected,results},null,2));throw e;}finally{const cleanup=job.finish(passed);if(passed&&cleanup.cleaned)require('./lib/resolved-tests.cjs').afterPass(job.dir);}
}
if(require.main===module)main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
module.exports={main,cases,plan,failed};
