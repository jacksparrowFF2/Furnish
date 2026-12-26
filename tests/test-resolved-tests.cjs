'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const A=require('../scripts/lib/test-artifacts.cjs'),{resolve}=require('../scripts/lib/resolved-tests.cjs');
const suite=A.createRun({prefix:'resolved-tests-',removeEntire:true,env:{}});
let passed=false;
try{
 const root=suite.dir,base=path.join(root,A.verificationDirectory);
 function write(f,value){fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify(value));}
 for(const browser of [false,true]){
  const parent=path.join(base,browser?'playwright':'model-pipeline');
  function make(ok){
   const job=A.createRun({parent,root:base,prefix:browser?'verification-':'selection-',env:{}});
   const file=path.join(job.dir,browser?'workspace 迁移 #/output/demo/preview.html':'workspace/docs/validation/old.png');
   const changed=path.join(job.dir,browser?'workspace 迁移 #/output/edited/preview.html':'workspace/docs/edited.md');
   write(file,'copy');write(changed,'copy');job.generated(path.dirname(path.dirname(file)));write(changed,'edited');
   const report=path.join(job.dir,browser?(ok?'results.json':'failure.json'):'batch.json');
   const run=path.join(job.dir,'demo-abcdef');
   const result={id:'demo',type:'chair',route:'blender',fixtureHash:'a'.repeat(64),run,passed:ok,failedStage:'publish'};
   const batch=browser?{selected:['demo'],results:[{name:'demo',status:ok?'PASS':'FAIL'}],notRun:[]}:
    {format:2,device:'cpu',blenderIdentity:'same',sourceUnchanged:true,passed:ok,expected:['demo'],results:[result]};
   write(report,batch);
   const stage=path.join(run,'report.json');
   write(stage,{profile:'demo',route:'blender',passed:ok,stages:[{name:'publish',passed:ok}]});
   const state=job.finish(ok);
   if(!ok)write(path.join(job.dir,A.marker),{...state,started:'2020-01-01',finished:'2020-01-02'});
   return {dir:job.dir,file,changed,report,batch,stage};
  }
  const a=make(false),b=make(true);
  const clean=(apply=false,busy=false)=>resolve(b.dir,{root,apply,busy:()=>()=>busy});
  assert.equal(clean()[0].count,1);assert(fs.existsSync(a.file));
  assert(!clean(true,true).length);
  write(b.report,browser?{...b.batch,notRun:['demo']}:{...b.batch,device:'gpu'});
  assert(!clean(true).length);write(b.report,b.batch);
  for(const name of [A.lock,'.keep']){
   const f=path.join(a.dir,name);write(f,'pin');assert(!clean(true).length);fs.unlinkSync(f);
  }
  if(!browser){
   const text=fs.readFileSync(b.stage);write(b.stage,{profile:'demo',route:'blender',passed:true,stages:[]});
   assert(!clean(true).length);fs.writeFileSync(b.stage,text);
  }
  assert.equal(clean(true)[0].count,1);assert(!fs.existsSync(a.file));
  assert(fs.existsSync(a.changed)&&fs.existsSync(a.report)&&fs.existsSync(a.stage));
  assert(!clean(true).length);
 }
 const parent=path.join(base,'project-flow');
 function flow(ok){
  const job=A.createRun({parent,root:base,prefix:'verification-',env:{}});
  const file=path.join(job.dir,'desktop-view.png'),unique=path.join(job.dir,'file-changed.png');
  write(path.join(job.dir,'legacy-input.furnish.json'),'same fixture');
  write(file,'same capture');write(unique,ok);
  require('../scripts/lib/resolved-tests.cjs').flowRecord(job.dir,__filename);
  const state=job.finish(ok);
  if(!ok)write(path.join(job.dir,A.marker),{...state,started:'2020-01-01',finished:'2020-01-02'});
  return {dir:job.dir,file,unique};
 }
 const first=flow(false),later=flow(true);
 const cleanFlow=()=>resolve(later.dir,{root,apply:true,busy:()=>()=>false});
 write(later.file,'modified');
 assert(!cleanFlow().length);
 write(later.file,'same capture');
 assert.equal(cleanFlow()[0].count,1);
 assert(!fs.existsSync(first.file)&&fs.existsSync(first.unique)&&fs.existsSync(later.file));
 passed=true;console.log('PASS resolved stage, browser coverage, pin, lock, changed inputs and replay');
}finally{suite.finish(passed);}
