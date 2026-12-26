'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const A=require('../scripts/lib/test-artifacts.cjs');
const {inventory}=require('../scripts/lib/macos-release-cleanup.cjs');
const {cleanVerification}=require('../scripts/lib/verification-cleanup.cjs');
if(process.platform!=='darwin'){console.log('SKIP macOS bundle cleanup');return;}
const suite=A.createRun({removeEntire:true,prefix:'native-bundle-'}),root=suite.dir;
let passed=false;
try{
 const base=path.join(root,A.verificationDirectory);
 for(const mode of ['ok','failed','keep','edited','busy','locked','link','missing','pinned','ownership']){
  const job=A.createRun({root:base,parent:path.join(base,'desktop-verification'),prefix:'native-startup-',env:mode==='keep'?{FURNISH_KEEP_TEST_WORKSPACES:'1'}:{},deferCleanup:true});
  const dir=job.dir,bundle=path.join(dir,'bundle space #/Furnish.app'),link=path.join(dir,'Applications/Furnish.app');
  job.discard('bundle space #/src');
  fs.mkdirSync(path.join(bundle,'Contents/MacOS'),{recursive:true});fs.mkdirSync(path.dirname(link));
  fs.writeFileSync(path.join(bundle,'Contents/MacOS/Electron'),'test');
  fs.symlinkSync(bundle,link);
  const results=['installed','configured','portable','shortcut'].map(mode=>{
   fs.writeFileSync(path.join(dir,mode+'.png'),'evidence');
   return {mode,profile:path.join(dir,'profile-'+mode),sourceUnchanged:true,appPath:path.join(bundle,'Contents/Resources/app')};
  });
  const token=JSON.parse(fs.readFileSync(path.join(dir,A.marker))).token;
  fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify({passed:true,token:mode==='ownership'?'foreign':token,results,bundleStamp:inventory(bundle,{startup:true}).stamp}));
  job.finish(mode!=='failed');
  if(mode==='ok')fs.chmodSync(bundle,fs.statSync(bundle).mode&0o777);
  if(mode==='edited')fs.writeFileSync(path.join(bundle,'extra'),'changed');
  if(mode==='link'){fs.unlinkSync(link);fs.symlinkSync(root,link);}
  if(mode==='locked')fs.writeFileSync(path.join(dir,A.lock),'active');
  if(mode==='pinned')fs.writeFileSync(path.join(dir,'.keep'),'pinned');
  if(mode==='missing')fs.unlinkSync(path.join(dir,'shortcut.png'));
  const clean=preview=>cleanVerification({root,only:dir,preview,busy:()=>()=>mode==='busy',env:{}});
  clean(true);assert(fs.existsSync(bundle));
  const report=clean(false);
  assert.equal(fs.existsSync(bundle),mode!=='ok',JSON.stringify(report));
  assert.equal(!!fs.lstatSync(link,{throwIfNoEntry:false}),mode!=='ok');
  assert(fs.existsSync(path.join(dir,'result.json'))&&fs.existsSync(path.join(dir,'installed.png')));
  if(mode!=='ok')fs.unlinkSync(link);
 }
 passed=true;console.log('PASS native test bundle removal, evidence, ownership, lock and link guards');
}finally{suite.finish(passed);}
