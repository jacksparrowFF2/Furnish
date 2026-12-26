/* Model-specific contracts; isolated shared batch workspace, never production publication. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const project=path.resolve(__dirname,'../..'),B=require('../blender-server.cjs'),registry=require('../lib/model-profiles.cjs'),Artifacts=require('../lib/test-artifacts.cjs');
const models=require('../project-models.cjs'),workspaces=require('../workspace-files.cjs');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),digest=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
function options(args){
 const plain=args.filter(a=>!a.startsWith('--resume=')),profile=plain[0],device=plain[1]||'auto',known=registry.profiles().map(p=>p.id);
 if(plain.length>2||!['auto','gpu','cpu'].includes(device)||!profile||profile!=='all'&&profile!=='--list'&&!profile.split(',').every(id=>known.includes(id))||args.filter(a=>a.startsWith('--resume=')).length>1)throw Error('Usage: node scripts/verify/verify-model-pipeline.cjs <profile|all|id,id> [auto|gpu|cpu] [--resume=<batch-directory>]; use --list for the coverage inventory');
 return {profile,device,...(args.find(a=>a.startsWith('--resume='))?{resume:args.find(a=>a.startsWith('--resume=')).slice(9)}:{})};
}
function execute(exe,args,cwd,log,env=process.env,timeout=10*60*1000){return new Promise((resolve,reject)=>{
 const stream=fs.createWriteStream(log),child=cp.spawn(exe,args,{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']});let stdout='',error;
 const timer=setTimeout(()=>{error=Error('Timed out; see '+log);child.kill();},timeout);child.stdout.on('data',b=>{stdout+=b;stream.write(b);});child.stderr.pipe(stream,{end:false});child.on('error',e=>{error=e;});child.on('close',code=>{clearTimeout(timer);stream.end();error||code!==0?reject(error||Error('Exit '+code+'; see '+log)):resolve(stdout);});
 });}
async function blenderCheck(blender,script,args,result,cwd,log){
 let failure;const child=execute(blender,['--background','--factory-startup','--disable-autoexec','--python-exit-code','1','--python',script,'--',...args],cwd,log,{...process.env,FURNISH_NODE:process.execPath}).catch(e=>{failure=e;}),deadline=Date.now()+120000;
 while(!fs.existsSync(result)){if(failure)throw failure;if(Date.now()>deadline)throw Error('Missing Blender result; see '+log);await new Promise(r=>setTimeout(r,250));}
 await child;if(failure)throw failure;const data=JSON.parse(fs.readFileSync(result));if(!data.passed)throw Error('Blender check failed: '+result);return data;
}
function fingerprint(){
 const h=crypto.createHash('sha256');
 function walk(file,relative){
  const stat=fs.lstatSync(file);
  if(stat.isDirectory()){
   for(const name of fs.readdirSync(file).sort())walk(path.join(file,name),relative+'/'+name);
  }else if(stat.isFile()&&relative!=='scripts/lib/model-profiles.cjs'){
   h.update(relative);h.update(hash(file));
  }
 }
 for(const entry of ['scripts','src','styles','tests','index.html'])walk(path.join(project,entry),entry);
 return h.digest('hex');
}
function snapshotInputs(profiles){
 const inputs=new Map();
 for(const p of models.registered(project)){
  const base='projects/'+p.name+'/';
  for(const entry of ['project.json',...(p.manifest?['assets/runtime/manifest.json']:[]),...(p.lighting?['assets/lighting.json']:[])])
   inputs.set(base+entry,path.join(p.directory,entry));
  for(const asset of p.assets)inputs.set(asset.path,models.localPath(p,asset.path));
 }
 for(const {asset} of profiles)if(asset){
  for(const file of [asset.runtime,asset.glb,asset.blend])inputs.set(file,models.projectPath(project,file));
  for(const name of asset.variantFiles||[]){
   const file=path.posix.join(path.posix.dirname(asset.glb),name);
   inputs.set(file,models.projectPath(project,file));
  }
 }
 const {file}=workspaces.create(project).info({inspect:false});
 if(fs.existsSync(file))inputs.set('formal-workspace',file);
 return Object.fromEntries([...inputs].sort(([a],[b])=>a.localeCompare(b)).map(([name,file])=>[name,hash(file)]));
}
function copyWorkspace(root,job,{resume=false}={}){
 const name=path.relative(job.dir,root),directories=['scripts','src','styles','assets','vendor','templates','tests','docs'];
 return job.workspace(name,project,{directories,missingOnly:resume});
}
async function runProfile(profile,ctx){
 const {root,batch,blender,device}=ctx,run=fs.mkdtempSync(path.join(batch,profile.id+'-')),report={passed:false,profile:profile.id,route:profile.route,fixture:profile.fixture,alternateKind:profile.alternateKind,blender,started:new Date().toISOString(),run,stages:[]};
 const save=()=>fs.writeFileSync(path.join(run,'report.json'),JSON.stringify(report,null,2));
 async function stage(name,work){const row={name,passed:false,started:new Date().toISOString()};report.stages.push(row);save();console.log(profile.id+' / '+name);try{row.result=await work();row.passed=true;return row.result;}catch(e){row.error=e.message;report.failedStage=name;throw e;}finally{row.finished=new Date().toISOString();save();}}
 function skip(name,reason){report.stages.push({name,passed:null,status:'not-applicable',reason});save();}
 const env={...process.env,FURNISH_BLENDER:blender},node=(name,args,extra={})=>execute(process.execPath,args,root,path.join(run,name+'.log'),{...env,...extra});
 try{
  if(profile.route==='blender'){
   const authored=path.join(run,'authored'),glb=path.join(authored,profile.id+'-v1.glb');
   await stage('author-preflight',async()=>JSON.parse((await node('author',['scripts/blender-asset.cjs','author-'+profile.id,authored])).trim()));
   await stage('preflight-negative',async()=>{const asset=require(path.join(root,profile.asset.runtime)),contract=path.join(run,'contract.json');fs.writeFileSync(contract,JSON.stringify({profile:profile.id,materialSlots:1,parts:(asset.authorParts||asset.parts).map(p=>({name:p.name,identity:p.identity,role:p.role||null})),motions:asset.motions||[]}));return blenderCheck(blender,path.join(root,'scripts/verify/verify-asset-contract.py'),[path.join(authored,profile.id+'-v1.blend'),contract,path.join(run,'preflight-negative.json')],path.join(run,'preflight-negative.json'),root,path.join(run,'preflight-negative.log'));});
   await stage('publish',async()=>{const result=JSON.parse((await node('publish',['scripts/blender-asset.cjs','publish-'+profile.id,glb])).trim());for(const ext of ['blend','glb'])fs.copyFileSync(path.join(authored,profile.id+'-v1.'+ext),path.join(root,profile.asset[ext]));for(const name of profile.asset.variantFiles||[])fs.copyFileSync(path.join(authored,name),path.join(path.dirname(path.join(root,profile.asset.glb)),name));return {...result,glbSha256:hash(glb),runtimeSha256:hash(path.join(root,profile.asset.runtime))};});
  }else{skip('author-preflight','Retain the existing Furnish parametric constructor; no Blender re-authoring.');skip('preflight-negative','No imported author asset; validate production geometry and its structural suites.');skip('publish','Parametric model has no offline asset publication stage.');}
  await stage('geometry-state',async()=>{await node('spatial',['tests/test-model-profile-spatial.cjs',profile.id],{FURNISH_MODEL_SPATIAL_REPORT:path.join(run,'spatial.json')});const tests=[],runtimeStamp=Object.keys(registry.assetTypes).map(id=>hash(path.join(root,'projects/1601/assets/runtime/'+id+'-blender-asset.js')));for(const name of profile.tests){const file=path.join(root,'tests/test-'+name+'.cjs'),key=digest([name,hash(file),ctx.sourceFingerprint,runtimeStamp]),cached=ctx.testCache[key];if(!cached){await node(name,[file]);ctx.testCache[key]={profile:profile.id,log:path.join(run,name+'.log')};}tests.push({name,...ctx.testCache[key],reused:!!cached});}return {passed:true,tests,spatial:JSON.parse(fs.readFileSync(path.join(run,'spatial.json')))};});
  await stage('http-file-production',async()=>{await node('browser',[path.join(project,'scripts/verify/verify-profile-browser.cjs'),root,path.join(run,'browser'),profile.id]);const r=JSON.parse(fs.readFileSync(path.join(run,'browser/production.json')));return {passed:r.passed,modes:r.modes,exports:r.exports.map(e=>({mode:e.mode,state:e.state,parts:e.geometry.parts.length,bounds:e.geometry.bounds}))};});
  await stage('blender-production-readback',()=>blenderCheck(blender,path.join(root,'scripts/verify/verify-profile-blender.py'),[run],path.join(run,'readback.json'),root,path.join(run,'readback.log')));
  const studio=await stage('studio-production-export',async()=>{await node('studio',[path.join(project,'scripts/verify/verify-model-studio.cjs'),root,path.join(run,'studio'),profile.id]);const r=JSON.parse(fs.readFileSync(path.join(run,'studio/studio.json')));return {passed:r.passed,preset:r.preset,views:r.views.map(v=>({id:v.id,state:v.state,parts:v.geometry.parts.length,position:v.position,target:v.target}))};});
  for(const view of studio.views)await stage('render-'+view.id,()=>require('./verify-model-render.cjs').render(root,path.join(run,'studio',view.id+'.glb'),path.join(run,'studio',view.id),device));
  await stage('downloaded-blend-reopen',()=>blenderCheck(blender,path.join(root,'scripts/verify/verify-profile-blender.py'),[run,'--render'],path.join(run,'reopen.json'),root,path.join(run,'reopen.log')));report.passed=true;
 }catch(e){report.error=e.message;}finally{report.finished=new Date().toISOString();save();}
 return report;
}
async function main(args=process.argv.slice(2)){
 const opt=options(args),all=registry.profiles();if(opt.profile==='--list'){console.log(JSON.stringify(all.map(p=>({id:p.id,type:p.type,name:p.fixture.name,route:p.route,tests:p.tests})),null,2));return;}
 const selected=opt.profile==='all'?all:all.filter(p=>opt.profile.split(',').includes(p.id)),blender=B.findBlender();if(!blender)throw Error('Blender not found');
 const parent=path.join(project,'verification.noindex/model-pipeline');fs.mkdirSync(parent,{recursive:true});const sourceFingerprint=fingerprint(),sourceHashes=snapshotInputs(all);let batch,summary,root,job,passed=false,blenderIdentity=null;try{if(fs.statSync(blender).size>4096)blenderIdentity=hash(blender);}catch{/* Store aliases may not expose the actual binary; such runs cannot resume. */}
 try{
 if(opt.resume){batch=path.resolve(opt.resume);if(!batch.startsWith(parent+path.sep))throw Error('Resume requires a batch inside this checkout verification.noindex/model-pipeline');summary=JSON.parse(fs.readFileSync(path.join(batch,'batch.json')));if(summary.sourceFingerprint!==sourceFingerprint||summary.device!==opt.device||!blenderIdentity||summary.blenderIdentity!==blenderIdentity||summary.blender!==blender)throw Error('Verification/app source, Blender binary or device changed; start a new batch');if(summary.workspacePruned||fs.existsSync(path.join(batch,'.furnish-resolved.json')))throw Error('Completed workspace was cleaned; start a new batch, or retain workspaces before running.');if(digest(summary.sourceHashes)!==digest(sourceHashes))throw Error('Verification input changed; start a new batch');job=Artifacts.openRun(batch,{existing:true});root=path.join(batch,'workspace');copyWorkspace(root,job,{resume:true});fs.copyFileSync(path.join(project,'scripts/lib/model-profiles.cjs'),path.join(root,'scripts/lib/model-profiles.cjs'));}
 else{job=Artifacts.createRun({parent,prefix:(opt.profile==='all'?'all':'selection')+'-'});batch=job.dir;root=path.join(batch,'workspace');summary={format:2,passed:false,device:opt.device,blender,blenderIdentity,sourceFingerprint,revision:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:project,encoding:'utf8',windowsHide:true}).trim(),started:new Date().toISOString(),results:[],testCache:{},sourceHashes};copyWorkspace(root,job);}
 const save=()=>fs.writeFileSync(path.join(batch,'batch.json'),JSON.stringify(summary,null,2));save();console.log('Batch: '+batch);
 const ctx={root,batch,blender,device:opt.device,sourceFingerprint,testCache:summary.testCache};
 for(const profile of selected){const fixtureHash=digest(profile),old=summary.results.find(p=>p.id===profile.id);if(old?.passed&&old.fixtureHash===fixtureHash){console.log('RETAIN passed '+profile.id);continue;}const report=await runProfile(profile,ctx),row={id:profile.id,type:profile.type,route:profile.route,fixtureHash,passed:report.passed,run:report.run,failedStage:report.failedStage,error:report.error};summary.results=summary.results.filter(p=>p.id!==profile.id);summary.results.push(row);summary.expected=selected.map(p=>p.id);save();}
 summary.sourceUnchanged=digest(snapshotInputs(all))===digest(sourceHashes);
 summary.expected=selected.map(p=>p.id);summary.passed=selected.every(p=>summary.results.some(r=>r.id===p.id&&r.passed&&r.fixtureHash===digest(p)))&&summary.sourceUnchanged;summary.finished=new Date().toISOString();save();console.log('Report: '+path.join(batch,'batch.json'));
 if(!summary.passed)throw Error('Some model pipelines failed; inspect batch.json and stage logs');passed=true;return summary;
 }catch(e){if(job)fs.writeFileSync(path.join(job.dir,'failure.json'),JSON.stringify({error:e.message,stack:e.stack},null,2));throw e;}finally{if(job){const cleanup=job.finish(passed);if(passed&&cleanup.cleaned){summary.workspacePruned=true;fs.writeFileSync(path.join(batch,'batch.json'),JSON.stringify(summary,null,2));require('../lib/resolved-tests.cjs').afterPass(batch);}}}
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={options,main,runProfile};
