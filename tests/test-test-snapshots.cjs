'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const A=require('../scripts/lib/test-artifacts.cjs');
const {cleanVerification}=require('../scripts/lib/verification-cleanup.cjs');
const suite=A.createRun({prefix:'snapshot-contract-',removeEntire:true});
let passed=false;
try{
 const root=suite.dir,base=path.join(root,A.verificationDirectory),parent=path.join(base,'jobs');
 const value=Buffer.from(JSON.stringify({format:'furnish-workspace',data:'x'.repeat(1100000)}));
 const ext=z.zstdCompressSync?'.zst':'.gz';
 function verify(file){
  assert(!fs.existsSync(file));
  assert.deepEqual((z.zstdDecompressSync||z.gunzipSync)(fs.readFileSync(file+ext)),value);
 }
 function make(options={}){
  const job=A.createRun({root:base,parent,env:{},...options});
  const work=job.workspace('workspace',root,{directories:[],files:[],privateProjects:false});
  job.discard(path.join('workspace','src'));
  function put(name,data=value){
   const file=path.join(work,'projects',name);
   fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data);return file;
  }
  return {job,put,file:put('workspace.furnish.json')};
 }
 const {job,put,file}=make();
 const backup=put('backups/1798128247080-aa437cde-328b-46e7-945b-54de011fd2e4.furnish.json');
 const current=put('1601/cases/客厅/current.furnish.json');
 const untouched=['backups/private.furnish.json','report.json','1601/cases/pinned/current.furnish.json','1601/cases/exists/current.furnish.json'].map(n=>put(n));
 put('1601/cases/pinned/.keep','');put('1601/cases/exists/current.furnish.json'+ext,'prior');
 const state=job.finish(true);
 assert.equal(state.snapshots.summary.files,3);
 for(const f of [file,current,backup])verify(f);
 for(const f of untouched)assert.deepEqual(fs.readFileSync(f),value);
 for(const mode of ['failed','keep','pin','foreign']){
  const a=make({env:mode==='keep'?{FURNISH_KEEP_TEST_WORKSPACES:'1'}:{}});
  if(mode==='pin')a.put('.keep','');
  if(mode==='foreign')fs.writeFileSync(a.file,Buffer.alloc(value.length));
  a.job.finish(mode!=='failed');assert(fs.existsSync(a.file));
 }
 const changed=make({deferCleanup:true});
 const meta=changed.job.finish(true);
 const {compact}=require('../scripts/lib/test-snapshots.cjs');
 assert.throws(()=>compact(changed.job.dir,meta,{preview:false,guard:()=>true,
  record:()=>fs.writeFileSync(changed.file,'edited')}),/changed/);
 assert.equal(fs.readFileSync(changed.file,'utf8'),'edited');
 fs.writeFileSync(path.join(changed.job.dir,'.keep'),'');
 const d=make({deferCleanup:true});d.job.finish(true);
 const clean=(preview,busy=false)=>cleanVerification({root,preview,env:{},busy:()=>()=>busy});
 assert.equal(clean(true).snapshots[0].files,1);assert(fs.existsSync(d.file));
 clean(false,true);assert(fs.existsSync(d.file));
 assert.equal(clean(false).snapshots[0].records.length,1);verify(d.file);
 assert.equal(clean(false).snapshots,undefined);
 passed=true;console.log('PASS lossless snapshot compression, retention, deferred cleanup and retry');
}finally{suite.finish(passed);}
