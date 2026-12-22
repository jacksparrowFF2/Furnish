'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{randomUUID}=require('node:crypto');
const {clean}=require('../scripts/lib/macos-release-cleanup.cjs');
const job=require('../scripts/lib/test-artifacts.cjs').createRun({parent:path.resolve(__dirname,'../verification.noindex/macos-updates'),prefix:'retention-'});
let passed=false;
try{
 const root=fs.realpathSync(job.dir),home=job.discard('home'),apps=path.join(home,'Applications'),release=job.discard('release');
 const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
 git('init','-q','--template=');job.discard('.git');
 const put=(file,data)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data);};
 put(job.discard('index.html'),'source');
 git('add','index.html');
 const history=[];
 for(let i=0;i<4;i++){
  git('-c','user.name=Fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','-q','--allow-empty','-m','fixture '+i);
  history.unshift(git('rev-parse','HEAD'));
 }
 const name=c=>'Furnish-darwin-arm64-'+c.slice(0,8)+'.noindex';
 const marker=(dir,commit)=>put(path.join(dir,'Contents/Resources/build-revision.txt'),commit);
 const installed=path.join(apps,'Furnish.app');
 marker(installed,history[0]);
 const builds=history.map(commit=>{
  const dir=path.join(release,name(commit));
  marker(path.join(dir,'Furnish.app'),commit);
  put(path.join(dir,'furnish-desktop.json'),JSON.stringify({root},null,2)+'\n');
  put(path.join(dir,'桌面版使用说明.txt'),'readme');
  put(path.join(dir,'index.html'),'source');
  return dir;
 });
 const backup=commit=>{
  const dir=path.join(apps,'.furnish-'+randomUUID()+'.noindex');
  marker(path.join(dir,'previous.app'),commit);
  return dir;
 };
 const previous=backup(history[1]),old=backup(history[2]),unknown=backup('f'.repeat(40)),extra=backup(history[2]),occupied=backup(history[2]);
 put(path.join(extra,'workspace.furnish.json'),'user');
 const receipts=history.map(commit=>({commit,verified:true,build:name(commit)}));
 receipts[3].verified=false;
 const options={root,home,history,receipts,verify(){},busy:()=>dir=>dir===occupied};
 const prune=()=>clean({...options,preview:false});
 assert.equal(clean(options).filter(r=>r.action==='candidate').length,2);
 assert(fs.existsSync(old));
 assert(!clean({...options,receipts:receipts.slice(0,1),preview:false}).some(r=>r.action));
 const dir=builds[2];
 for(const file of ['.keep','projects/case.json','src/private.txt','.local/save']){
  put(path.join(dir,file),'user');
  prune();
  assert(fs.existsSync(path.join(dir,file)));
  fs.rmSync(path.join(dir,file.split('/')[0]),{recursive:true});
 }
 assert(!fs.existsSync(old));
 put(path.join(dir,'index.html'),'edited');
 prune();assert(fs.existsSync(dir));
 const archive=job.discard('.local');
 put(path.join(archive,'legacy-build-files',history[2],'index.html'),'different archive');
 prune();assert(fs.existsSync(dir));
 put(path.join(dir,'index.html'),'source');
 const link=path.join(dir,'related');
 fs.symlinkSync(installed,link,'junction');
 try{prune();assert(fs.existsSync(dir));}finally{fs.unlinkSync(link);}
 assert.throws(()=>clean({...options,preview:false,verify(){throw Error('invalid signature');}}),/invalid signature/);
 clean({...options,preview:false,verify(app){if(app===path.join(dir,'Furnish.app'))throw Error('invalid signature');}});
 assert(fs.existsSync(dir));
 let checks=0;
 clean({...options,preview:false,busy:()=>{const second=checks++>0;return file=>file===occupied||second&&file===dir;}});
 assert(fs.existsSync(dir));
 clean({...options,preview:false,verify(app){if(app===path.join(dir,'Furnish.app'))put(path.join(app,'late'),'new');}});
 assert(fs.existsSync(path.join(dir,'Furnish.app/late')));
 fs.unlinkSync(path.join(dir,'Furnish.app/late'));
 assert.equal(prune().filter(r=>r.action==='removed').length,1);
 assert(!fs.existsSync(dir));
 for(const file of [installed,previous,unknown,extra,occupied,builds[0],builds[1],builds[3]])assert(fs.existsSync(file));
 assert(!prune().some(r=>r.action));
 passed=true;
 console.log('PASS verified versions, backup ownership, pending builds, extra data, links, signature failure, busy and changed paths');
}finally{job.finish(passed);}
