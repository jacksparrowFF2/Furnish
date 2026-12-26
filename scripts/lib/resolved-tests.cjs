'use strict';
// A later pass authorizes only the original, registered inputs. Reports,
// authored files, captured failures and edits are never inferred disposable.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID}=require('node:crypto');
const A=require('./test-artifacts.cjs');
const stat=p=>fs.lstatSync(p,{throwIfNoEntry:false});
const receipt='.furnish-resolved.json';
const groups={'project-flow':/^verification-[\w-]{6}(\.noindex)?$/,'model-pipeline':/^(selection|all)-[\w-]{6}(\.noindex)?$/,playwright:/^verification-[\w-]{6}(\.noindex)?$/};
function check(value){if(!value)throw Error('Insufficient or changed test evidence');}
function safe(dir){
 check(stat(dir)?.isDirectory()&&fs.realpathSync(dir)===dir&&!stat(path.join(dir,'.keep')));
}
function read(dir,name){
 const f=path.join(dir,name),s=stat(f);
 check(s?.isFile()&&s.nlink===1&&s.size<16*1024*1024);
 return JSON.parse(fs.readFileSync(f));
}
function state(dir,status){
 safe(dir);
 const s=read(dir,A.marker);
 check(s.version===1&&s.managed===true&&s.kept===false&&s.removeEntire===false&&s.cleaned===true&&
  s.status===status&&typeof s.token==='string'&&s.token.length===36&&Date.parse(s.finished)>=Date.parse(s.started));
 return s;
}
function stageReport(dir,r){
 const folder=path.join(dir,path.basename(r.run));
 check(path.dirname(folder)===dir&&path.basename(folder).startsWith(r.id+'-'));
 safe(folder);
 const report=read(folder,'report.json');
 check(report.profile===r.id&&report.route===r.route&&report.passed===r.passed);
 return report.stages;
}
const capture=/^(desktop|file)-[a-z0-9-]+\.png$/;
function flowRecord(dir,script){
 const input=path.join(dir,'legacy-input.furnish.json');
 check(stat(input)?.isFile());
 const screens={};
 for(const name of fs.readdirSync(dir)){
  const file=path.join(dir,name);
  if(capture.test(name)&&stat(file)?.isFile())screens[name]=A.sha(file);
 }
 fs.writeFileSync(path.join(dir,'workflow-captures.json'),JSON.stringify({
  scenario:A.sha(script),fixture:A.sha(input),screens
 }),{flag:'wx'});
}
function proof(group,old,next){
 if(group==='project-flow'){
  const records=[old,next].map(dir=>{
   const record=read(dir,'workflow-captures.json'),input=path.join(dir,'legacy-input.furnish.json');
   check(stat(input)?.isFile()&&A.sha(input)===record.fixture);
   return record;
  });
  const [a,b]=records;
  check(/^[a-f0-9]{64}$/.test(a.scenario)&&a.scenario===b.scenario&&a.fixture===b.fixture);
  const matches=Object.keys(a.screens).filter(n=>capture.test(n)&&a.screens[n]===b.screens[n]&&
   stat(path.join(next,n))?.isFile()&&A.sha(path.join(next,n))===a.screens[n]);
  check(matches.length);
  return matches;
 }
 if(group==='playwright'){
  const a=read(old,'failure.json'),b=read(next,'results.json');
  check(a.selected.length>0&&b.notRun.length===0&&b.selected.length===b.results.length&&
   b.results.every((r,i)=>r.status==='PASS'&&r.name===b.selected[i])&&a.selected.every(n=>b.selected.includes(n)));
  check(a.results.some(r=>r.status==='FAIL'&&a.selected.includes(r.name))||
   /^(Preview preparation failed:|listen EPERM:)/.test(a.error)&&stat(path.join(next,'previews.log'))?.isFile());
  return a.selected;
 }
 const a=read(old,'batch.json'),b=read(next,'batch.json');
 check(a.format===2&&b.format===2&&a.passed===false&&b.passed===true&&b.sourceUnchanged===true&&
  a.device&&a.device===b.device&&a.blenderIdentity&&a.blenderIdentity===b.blenderIdentity&&
  a.expected.length>0&&a.expected.length===a.results.length&&a.expected.every(id=>a.results.some(r=>r.id===id))&&
  b.expected.length===b.results.length&&b.results.every(r=>r.passed===true&&b.expected.includes(r.id)));
 const failures=a.results.filter(r=>r.passed===false);
 check(failures.length>0&&a.sourceUnchanged===true);
 for(const r of a.results){
  const k=b.results.find(x=>x.id===r.id&&x.route===r.route&&x.type===r.type&&x.fixtureHash===r.fixtureHash);
  check(k&&/^[a-f0-9]{64}$/.test(r.fixtureHash));
  if(!r.passed){
   check(r.failedStage&&stageReport(old,r).some(t=>t.name===r.failedStage&&t.passed===false));
   check(stageReport(next,k).some(t=>t.name===r.failedStage&&t.passed===true));
  }
 }
 return failures.map(r=>r.id+'/'+r.failedStage);
}
function inputs(dir,group,s,evidence){
 const items=[];
 const flow=group==='project-flow';
 const candidates=flow?read(dir,'workflow-captures.json').screens:s.generated||{};
 for(const [name,hash] of Object.entries(candidates)){
  const rel=name.split(path.sep).join('/');
  if(flow?!evidence.includes(name):group==='model-pipeline'?!/^workspace\/docs\/.+\.(png|jpg|jpeg|webp|md|pdf)$/i.test(rel):
     !/^workspace 迁移 #\/output\/[\w-]+\/preview\.html$/.test(rel))continue;
  if(rel.split('/').some(n=>!n||n==='.'||n==='..'||n==='.keep'))continue;
  const file=path.join(dir,rel),st=stat(file);
  if(!st?.isFile()||st.nlink!==1||st.dev!==stat(dir).dev||st.size>128*1024*1024)continue;
  for(let p=path.dirname(file);p!==dir;p=path.dirname(p))safe(p);
  if(A.sha(file)===hash)items.push({name,hash,bytes:st.size,ino:st.ino,ctime:st.ctimeMs});
 }
 return items;
}
function resolve(next,{root=path.resolve(__dirname,'../..'),apply=false,busy,only}={}){
 const parent=path.dirname(next),group=path.basename(parent),base=path.join(root,A.verificationDirectory);
 const results=[];
 if(process.env.FURNISH_KEEP_TEST_WORKSPACES==='1'||!Object.hasOwn(groups,group)||parent!==path.join(base,group)||!groups[group].test(path.basename(next)))return results;
 safe(base);safe(parent);
 const pass=state(next,'passed');
 const occupied=busy||(()=>require('./macos-release-cleanup.cjs').protectedPaths(root,os.homedir(),{requireRunning:false}));
 for(const name of only||fs.readdirSync(parent)){
  if(!groups[group].test(name))continue;
  const dir=path.join(parent,name),lock=path.join(dir,A.lock),out=path.join(dir,receipt);
  if(dir===next||stat(out)||stat(lock)||stat(path.join(next,A.lock)))continue;
  const token=randomUUID();let held=false;
  try{
   if(group==='project-flow'&&!stat(path.join(dir,'workflow-captures.json')))continue;
   const failed=state(dir,'failed');
   if(Date.parse(failed.finished)>=Date.parse(pass.started))continue;
   const evidence=proof(group,dir,next);
   if(apply){
    if(group==='project-flow'){
     const refs=require('node:child_process').spawnSync('git',['grep','-l','-F',name,'--','.'],{cwd:root});
     if(refs.status!==1||fs.readdirSync(dir).some(n=>n.endsWith('.md')))continue;
    }
    if(occupied()(dir))continue;
    fs.writeFileSync(lock,JSON.stringify({pid:process.pid,token}),{flag:'wx'});held=true;
   }
   const files=inputs(dir,group,failed,evidence);
   if(!files.length)continue;
   const summary={name,success:path.basename(next),failedToken:failed.token,passedToken:pass.token,evidence,
    count:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0)};
   if(apply){
    safe(base);safe(parent);
    check(!occupied()(dir)&&!stat(path.join(next,A.lock))&&read(dir,A.lock).token===token&&
     JSON.stringify(state(dir,'failed'))===JSON.stringify(failed)&&state(next,'passed').token===pass.token&&
     JSON.stringify(proof(group,dir,next))===JSON.stringify(evidence));
    for(const item of files){
     const f=path.join(dir,item.name),s=stat(f);
     for(let p=path.dirname(f);p!==dir;p=path.dirname(p))safe(p);
     check(!stat(path.join(dir,'.keep'))&&s?.isFile()&&s.nlink===1&&s.ino===item.ino&&s.ctimeMs===item.ctime);
     fs.unlinkSync(f);
    }
    fs.writeFileSync(out,JSON.stringify({...summary,files:files.map(f=>f.name)},null,2),{flag:'wx'});
   }
   results.push(summary);
  }catch(e){if(held)results.push({name,skipped:e.message});}
  finally{if(held&&stat(lock)?.isFile()&&read(dir,A.lock).token===token)fs.unlinkSync(lock);}
 }
 return results;
}
function afterPass(dir){
 try{
  const items=resolve(dir,{apply:true});
  if(items.length)console.log('Resolved test copies',JSON.stringify(items));
 }catch(e){console.warn('Retained previous tests:',e.message);}
}
module.exports={resolve,afterPass,flowRecord};
