'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const A=require('../scripts/lib/test-artifacts.cjs');
const suite=A.createRun({prefix:'screen-sharing-',removeEntire:true});
let passed=false;
try{
 const data=Buffer.alloc(200000,65);
 function capture(mode){
  const job=A.createRun({parent:suite.dir,env:{}});
  const file=path.join(job.dir,'capture.png');
  fs.writeFileSync(file,data);
  if(mode==='pin')fs.writeFileSync(path.join(job.dir,'.keep'),'');
  return {file,state:job.finish(mode!=='fail')};
 }
 const a=capture(),b=capture();
 if(process.platform==='darwin')assert.equal(b.state.sharedScreens?.files,1,JSON.stringify(b.state));
 assert.notEqual(fs.statSync(a.file).ino,fs.statSync(b.file).ino);
 fs.writeFileSync(b.file,'changed');
 assert.deepEqual(fs.readFileSync(a.file),data);
 const c=capture();
 assert.deepEqual(fs.readFileSync(c.file),data);
 assert(!c.state.sharedScreens);
 for(const mode of ['fail','pin'])assert(!capture(mode).state.sharedScreens);
 passed=true;console.log('PASS screenshot independence, stale index, failure and pin');
}finally{suite.finish(passed);}
