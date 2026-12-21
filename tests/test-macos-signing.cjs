'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {identity,install,verify}=require('../scripts/macos-signing.cjs');
const job=require('../scripts/lib/test-artifacts.cjs').createRun({parent:path.resolve(__dirname,'../verification.noindex/desktop-verification'),prefix:'signing-'});
let passed=false;
try{
 const hash='A'.repeat(40);
 assert.throws(()=>identity({fingerprint:''}),/指纹/);
 assert.throws(()=>identity({adhoc:true}),/仅限/);
 assert.equal(identity({adhoc:true,portable:true}),'-');
 assert.throws(()=>identity({fingerprint:hash,run:()=> '0 valid identities found'}),/无有效/);
 assert.equal(identity({fingerprint:hash.toLowerCase(),run:()=> '  1) '+hash+' "Test"'}),hash);
 const home=path.join(job.dir,'home'),root=path.join(home,'repo');
 job.discard('home');
 const target=path.join(home,'Applications/Furnish.app'),legacy=path.join(root,'release/old.noindex/Furnish.app');
 fs.mkdirSync(legacy,{recursive:true});
 fs.writeFileSync(path.resolve(legacy,'../furnish-desktop.json'),JSON.stringify({root}));
 fs.mkdirSync(path.dirname(target));fs.symlinkSync(legacy,target);
 const check=app=>fs.readFileSync(path.join(app,'rule'),'utf8');
 const opts={home,root,hash,check,running:()=>false};
 const source=path.join(home,'new.noindex/Furnish.app');
 fs.mkdirSync(path.join(source,'Contents/Resources/app'),{recursive:true});
 fs.writeFileSync(path.join(source,'Contents/Resources/app/local-root.json'),JSON.stringify({root}));
 fs.writeFileSync(path.join(source,'rule'),'stable');
 assert.throws(()=>install(source,{...opts,running:()=>true}),/退出/);
 assert.equal(fs.realpathSync(target),fs.realpathSync(legacy));
 for(const version of ['first','second']){
  fs.writeFileSync(path.join(source,'version'),version);
  assert.equal(install(source,opts),target);
  assert(!fs.lstatSync(target).isSymbolicLink());
  assert.equal(fs.readFileSync(path.join(target,'version'),'utf8'),version);
 }
 const select=require('../scripts/launch-desktop.cjs').desktopExecutable;
 assert.equal(select(root,{home,env:{},platform:'darwin'}),path.join(target,'Contents/MacOS/Electron'));
 fs.writeFileSync(path.join(source,'rule'),'changed');
 assert.throws(()=>install(source,opts),/指定要求不同/);
 assert.equal(check(target),'stable');
 assert(fs.existsSync(legacy));
 assert.throws(()=>verify(source,hash,(_,args)=>{
  if(args.includes('-R')){
   assert(args.includes('=identifier "local.furnish.desktop" and certificate leaf = H"'+hash+'"'));
   throw Error('mismatch');
  }
 }),/mismatch/);
 // Remove only the test shortcut before generic cleanup.
 for(const dir of fs.readdirSync(path.dirname(target))){
  const backup=path.join(path.dirname(target),dir,'previous.app');
  if(fs.lstatSync(backup,{throwIfNoEntry:false})?.isSymbolicLink())fs.unlinkSync(backup);
 }
 passed=true;console.log('PASS simulated identity, migration, fixed-path updates, process guard and requirement mismatch');
}finally{job.finish(passed);}
