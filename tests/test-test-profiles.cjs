'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const A=require('../scripts/lib/test-artifacts.cjs'),{packProfiles}=require('../scripts/lib/test-profiles.cjs');
if(process.platform!=='darwin'){console.log('SKIP macOS profile archives');process.exit(0);}
const suite=A.createRun({prefix:'profile-archive-',removeEntire:true});
let passed=false;
try{
 const data=Buffer.alloc(1200000,65);
 function make(mode){
  const job=A.createRun({parent:suite.dir,env:mode==='keep'?{FURNISH_KEEP_TEST_WORKSPACES:'1'}:{},deferCleanup:mode==='busy'||mode==='changed'});
  const profile=job.discard('profile-test'),folder=path.join(profile,'Local Storage','leveldb');
  const file=path.join(folder,'000003.log');
  fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(file,data);
  fs.mkdirSync(path.join(profile,'Cache'));
  if(mode==='pin')fs.writeFileSync(path.join(folder,'.keep'),'');
  if(mode==='exists')fs.writeFileSync(profile+'.tar.gz','existing');
  const state=job.finish(mode!=='fail');
  return {job,profile,file,state};
 }
 const {profile,state}=make('pass');
 assert(state.profileArchives?.[0].stored<data.length,JSON.stringify(state.profileArchives));
 assert(!fs.existsSync(profile));
 assert.equal(A.sha(profile+'.tar.gz'),state.profileArchives[0].sha256);
 assert.deepEqual(cp.execFileSync('/usr/bin/tar',['-xOf',profile+'.tar.gz','profile-test/Local Storage/leveldb/000003.log'],{maxBuffer:2000000}),data);
 for(const mode of ['pin','exists','fail','keep','busy','changed']){
  const a=make(mode);
  if(a.state.deferred){
   let count=0;
   const results=packProfiles(a.job.dir,a.state,{guard:()=>true,busy:()=>{
    if(mode==='busy')return true;
    if(++count===2)fs.writeFileSync(path.join(a.profile,'new'),'new');
    return false;
   }});
   assert(results[0].skipped);
  }
  assert.deepEqual(fs.readFileSync(a.file),data);
 }
 const root=suite.dir,base=path.join(root,A.verificationDirectory);
 const deferred=A.createRun({root:base,parent:path.join(base,'jobs'),env:{},deferCleanup:true});
 deferred.workspace('workspace',root,{directories:[],files:[],privateProjects:false});
 deferred.discard('workspace/src');
 const storage=path.join(deferred.discard('profile'),'IndexedDB');
 fs.mkdirSync(storage,{recursive:true});
 fs.writeFileSync(path.join(storage,'state'),data);
 deferred.finish(true);
 const clean=preview=>require('../scripts/lib/verification-cleanup.cjs').cleanVerification({root,preview,busy:()=>()=>false,env:{}});
 clean(true);assert(fs.existsSync(storage));
 assert.equal(clean(false).profileArchives[0].profiles[0].archive,'profile.tar.gz');
 assert(!fs.existsSync(storage));
 passed=true;console.log('PASS profile recovery, pin, conflict, failure, keep, busy and concurrent changes');
}finally{suite.finish(passed);}
