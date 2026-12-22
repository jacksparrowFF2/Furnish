'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const A=require('../scripts/lib/test-artifacts.cjs');
const {cleanVerification}=require('../scripts/lib/verification-cleanup.cjs');
const fixture=A.createRun({prefix:'verification-cleanup-',removeEntire:true});
const root=fixture.dir,base=path.join(root,A.verificationDirectory),parent=path.join(base,'desktop-verification');
const put=(dir,name,value='copy')=>{
 const file=path.join(dir,name);
 fs.mkdirSync(path.dirname(file),{recursive:true});
 fs.writeFileSync(file,value);
 return file;
};
const clean=(options={})=>cleanVerification({root,busy:()=>()=>false,env:{},...options});
const create=(env={})=>{
 const job=A.createRun({parent,root:base,deferCleanup:true,env,prefix:'native-startup-'});
 job.discard('workspace/src');job.discard('profile-installed');
 put(job.dir,'workspace/src/app.js');
 return job;
};
let passed=false;
try{
 const source=put(root,'src/app.js'),job=create(),dir=job.dir;
 put(root,'src/edit.js');
 const retained=[source,put(dir,'workspace/src/edit.js','changed'),put(dir,'workspace/src/report.log'),
  put(dir,'workspace/projects/workspace.furnish.json'),put(dir,'workspace/projects/backups/a.furnish.json'),
  put(dir,'profile-installed/Local Storage/data_0'),put(dir,'profile-installed/IndexedDB/data_0'),
  put(dir,'profile-installed/Cache/user.json'),put(dir,'profile-other/Cache/index'),
  put(dir,'result.json'),put(dir,'installed.png'),put(dir,'bundle space #/Furnish.app/Contents/file')];
 const cache=put(dir,'profile-installed/Cache/Cache_Data/index'),copy=path.join(dir,'workspace/src/app.js');
 job.finish(true);
 const live=create(),failed=create(),keep=create({FURNISH_KEEP_TEST_WORKSPACES:'1'}),pin=create(),locked=create(),link=create(),escape=create();
 failed.finish(false);keep.finish(true);pin.finish(true);put(pin.dir,'.keep');
 locked.finish(true);put(locked.dir,A.lock);
 const symlink=path.join(link.dir,'workspace/src/link');
 fs.symlinkSync(source,symlink);link.finish(true);
 escape.finish(true);
 const file=path.join(escape.dir,A.marker);
 put(escape.dir,A.marker,JSON.stringify({...JSON.parse(fs.readFileSync(file)),disposable:['workspace/src','../src']}));
 assert.equal(clean().files,2);
 assert.equal(clean({preview:false,env:{FURNISH_KEEP_TEST_WORKSPACES:'1'}}).files,0);
 assert.equal(clean({preview:false,busy:()=>()=>true}).files,0);
 assert.equal(clean({preview:false,busy:()=>{throw Error('unavailable');}}).files,0);
 assert.ok(fs.existsSync(copy)&&fs.existsSync(cache));
 const result=clean({preview:false});
 assert.equal(result.files,2);assert.equal(result.bytes,8);
 assert.ok(!fs.existsSync(copy)&&!fs.existsSync(cache));
 for(const item of retained)assert.ok(fs.existsSync(item),item);
 for(const j of [live,failed,keep,pin,locked,link,escape])assert.ok(fs.existsSync(path.join(j.dir,'workspace/src/app.js')));
 assert.equal(clean({preview:false}).files,0);
 const old=create({FURNISH_KEEP_TEST_WORKSPACES:'1'});
 const results=['configured','installed','portable'].map(mode=>({
  mode,sourceUnchanged:true,profile:path.join(old.dir,'profile-'+mode),
  appPath:path.join(old.dir,'bundle space #/Furnish.app/Contents/Resources/app')
 }));
 put(old.dir,'result.json',JSON.stringify({passed:true,results}));
 const state=old.finish(true);
 put(old.dir,'.furnish-reviewed-copies','wrong');
 assert.equal(clean().files,0);
 if(process.platform==='darwin'){
  put(old.dir,'.furnish-reviewed-copies',state.token);
  assert.equal(clean().files,1);
  assert.equal(clean({preview:false,busy:()=>{put(old.dir,'workspace/src/app.js','modified');return ()=>false;}}).files,0);
 }
 fs.unlinkSync(symlink);live.finish(false);
 passed=true;
 console.log('PASS verification cleanup guards, evidence retention and retry');
}finally{fixture.finish(passed);}
