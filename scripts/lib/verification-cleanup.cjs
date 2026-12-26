'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID}=require('node:crypto');
const {marker,lock,profileCaches,verificationDirectory,sha}=require('./test-artifacts.cjs');
const {projectPath}=require('../project-models.cjs');
const {protectedPaths,inventory}=require('./macos-release-cleanup.cjs');
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false});
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const stamp=s=>[s.dev,s.ino,s.size,s.ctimeMs].join('/');
const cacheFile=/^(?:index|the-real-index|data_[0-3]|f_[0-9a-f]{6}|[a-f0-9]{16}_[0-9]|journal\.baj|snapshot\.baf|cache\.(?:journal|db(?:-wal|-shm)?))$/;
const copy=/^(workspace|bundle space #)\/(src|styles|assets|vendor|templates|scripts|index\.html|projects\/[a-z0-9_-]+\/assets\/(?:models|runtime))$/i;
function check(ok,message){if(!ok)throw Error(message);}
function safe(dir){
 check(stat(dir)?.isDirectory()&&fs.realpathSync(dir)===dir&&!stat(path.join(dir,'.keep')),'linked or pinned');
}
// Older native checks forced keep for the signed app. Only individually reviewed
// tokens may opt in, and only the profiles documented by the successful run.
function legacy(dir,state){
 const permit=path.join(dir,'.furnish-reviewed-copies'),result=path.join(dir,'result.json');
 check(stat(permit)?.isFile()&&fs.readFileSync(permit,'utf8').trim()===state.token&&
  path.basename(path.dirname(dir))==='desktop-verification'&&/^native-startup-\w{6}\.noindex$/.test(path.basename(dir))&&stat(result)?.isFile(),'kept');
 const {passed,results}=read(result);
 check(passed===true&&Array.isArray(results)&&results.length>=3,'missing evidence');
 return results.map(r=>{
  check(['configured','portable','installed','shortcut'].includes(r.mode)&&r.sourceUnchanged===true&&
   r.profile===path.join(dir,'profile-'+r.mode)&&r.appPath===path.join(dir,'bundle space #/Furnish.app/Contents/Resources/app'),'unverified profile');
  return 'profile-'+r.mode;
 });
}
function candidates(dir,state,root){
 const entries=state.disposable.concat(state.kept?legacy(dir,state):[]);
 const files=new Map();
 function walk(file,source){
  const s=stat(file);
  if(!s)return;
  check(!s.isSymbolicLink()&&s.dev===stat(dir).dev,'link or mount');
  if(s.isDirectory()){
   safe(file);
   for(const name of fs.readdirSync(file))walk(path.join(file,name),source&&path.join(source,name));
   return;
  }
  if(!s.isFile()||s.nlink!==1||Math.floor(s.ctimeMs)>Date.parse(state.finished))return;
  if(source){
   if(/\.furnish\.json$|\.(?:log|txt|json|md|zip|sqlite)$/i.test(file))return;
   const ref=stat(source);
   if(!ref?.isFile()||ref.size!==s.size||fs.realpathSync(source)!==source||
      source.startsWith(path.join(root,verificationDirectory)+path.sep)||sha(source)!==sha(file))return;
  }else if(!cacheFile.test(path.basename(file)))return;
  files.set(file,{id:stamp(s),bytes:s.size,source,original:source&&stamp(stat(source))});
 }
 for(const rel of entries){
  check(typeof rel==='string'&&!rel.split('/').some(x=>!x||x==='.'||x==='..'),'invalid entry');
  const match=copy.exec(rel);
  if(!match&&!/^profile(?:-[\w-]+)?$/.test(rel))continue;
  let target=dir;
  for(const part of rel.split('/')){
   target=path.join(target,part);
   if(!stat(target))break;
   if(stat(target).isDirectory())safe(target);
   else check(target===path.join(dir,rel)&&stat(target).isFile(),'invalid parent');
  }
  if(!stat(target))continue;
  if(match)walk(target,projectPath(root,match[2]));
  else for(const cache of profileCaches)walk(path.join(target,cache));
 }
 return files;
}
// Only the four-mode acceptance can mint this receipt. Old signed apps without
// an inventory are never inferred to be disposable from their directory names.
function startupCopy(dir,state){
 if(state.kept||!state.deferred||!state.disposable.includes('bundle space #/src')||!/^native-startup-\w{6}\.noindex$/.test(path.basename(dir))||
    path.basename(path.dirname(dir))!=='desktop-verification')return null;
 const file=path.join(dir,'result.json');
 if(!stat(file)?.isFile())return null;
 const result=read(file);
 if(!result.bundleStamp)return null;
 const bundle=path.join(dir,'bundle space #','Furnish.app'),link=path.join(dir,'Applications','Furnish.app');
 if(!stat(bundle)&&!stat(link))return null;
 check(result.passed===true&&result.token===state.token&&result.results?.length===4,'unverified startup');
 for(const mode of ['installed','configured','shortcut','portable']){
  const entry=result.results.find(r=>r.mode===mode);
  check(entry?.sourceUnchanged===true&&entry.profile===path.join(dir,'profile-'+mode)&&
   entry.appPath===path.join(bundle,'Contents/Resources/app')&&stat(path.join(dir,mode+'.png'))?.isFile(),'missing startup evidence');
 }
 safe(path.dirname(link));safe(path.dirname(bundle));safe(bundle);
 check(stat(link)?.isSymbolicLink()&&fs.readlinkSync(link)===bundle,'changed test shortcut');
 const tree=inventory(bundle,{startup:true});
 check(tree.stamp===result.bundleStamp&&tree.map.get('Contents/MacOS/Electron')==='file'&&
  ![...tree.map.keys()].some(name=>path.basename(name)==='.keep'),'changed test bundle');
 return {bundle,link,stamp:tree.stamp};
}
function cleanVerification({root,preview=true,busy=protectedPaths,env=process.env,only}={}){
 const base=path.join(root,verificationDirectory);
 const report={preview,files:0,bytes:0,runs:[],skipped:[]};
 if(env.FURNISH_KEEP_TEST_WORKSPACES==='1')return {...report,disabled:true};
 function visit(dir){
  const name=path.relative(base,dir),file=path.join(dir,marker),guard=path.join(dir,lock);
  const token=randomUUID();
  let held=false;
  try{
   if(!stat(file)?.isFile()||stat(file).size>1024*1024)return;
   const before=sha(file),state=read(file);
   if(state.cleaned===true||state.removeEntire||!state.managed)return;
   if(!state.kept&&state.deferred!==true&&!state.cleanupError)return;
   check(state.version===1&&state.managed===true&&state.removeEntire===false&&state.status==='passed'&&
    typeof state.kept==='boolean'&&typeof state.token==='string'&&state.token.length===36&&
    Array.isArray(state.disposable)&&Date.parse(state.finished)>=Date.parse(state.started)&&!stat(guard),'unfinished or locked');
   safe(dir);
   const done=path.join(dir,'.furnish-pruned');
   if(stat(done))return;

   const app=startupCopy(dir,state);
   const files=candidates(dir,state,root);
   const archive=state.snapshotWorkspace===true&&state.deferred===true&&!state.kept;
   const archiveProfiles=state.deferred===true&&state.archiveProfiles===true&&!state.kept&&
    state.disposable.some(n=>/^profile(?:-[\w-]+)?$/.test(n)&&stat(path.join(dir,n))?.isDirectory());
   if(!files.size&&!archive&&!app&&!archiveProfiles)return;
   check(!busy(root,os.homedir(),{requireRunning:!(only&&app)})(dir),'in use');
   if(!preview){
    safe(dir);
    fs.writeFileSync(guard,JSON.stringify({pid:process.pid,token}),{flag:'wx'});
    held=true;
    check(sha(file)===before&&read(file).token===state.token,'ownership changed');
   }
   for(const [target,item] of files){
    for(let p=path.dirname(target);;p=path.dirname(p)){
     check(stat(p)?.isDirectory()&&!stat(path.join(p,'.keep')),'linked or pinned');
     if(p===base)break;
    }
    if(item.source)check(stamp(stat(item.source))===item.original,'source changed');
    check(stamp(stat(target))===item.id,'file changed');
    if(!preview)fs.unlinkSync(target);
    report.bytes+=item.bytes;report.files++;
   }
   if(archive){
    const guardSnapshot=()=>sha(file)===before&&(preview?!stat(guard):held&&read(guard).token===token);
    const records=[];
    const summary=require('./test-snapshots.cjs').compact(dir,state,{preview,guard:guardSnapshot,record:item=>records.push(item)});
    (report.snapshots??=[]).push({name,...summary,records});
   }
   if(app&&!preview){
    safe(base);safe(path.dirname(dir));safe(dir);
    check(read(guard).token===token&&sha(file)===before&&startupCopy(dir,state)?.stamp===app.stamp,'ownership or bundle changed');
    check(!busy(root,os.homedir(),{requireRunning:!only})(dir),'test copy is now in use');
    fs.unlinkSync(app.link);
    fs.rmSync(app.bundle,{recursive:true});
   }
   if(!preview&&archiveProfiles){
    const profiles=require('./test-profiles.cjs').packProfiles(dir,state,{
     guard:()=>held&&read(guard).token===token&&sha(file)===before,
     busy:()=>busy(root,os.homedir(),{requireRunning:!(only&&app)})(dir)
    });
    if(profiles.length)(report.profileArchives??=[]).push({name,profiles});
   }
   if(!preview)fs.writeFileSync(done,state.token,{flag:'wx'});
   report.runs.push({name,files:files.size,...(app?{bundle:app.bundle}:{})});
  }catch(e){report.skipped.push({name,reason:e.message});}
  finally{if(held&&stat(guard)?.isFile()&&read(guard).token===token)fs.unlinkSync(guard);}
 }
 try{
  safe(base);
  if(only){
   const parent=path.join(base,'desktop-verification');
   check(path.dirname(only)===parent&&/^native-startup-\w{6}\.noindex$/.test(path.basename(only)),'unexpected startup path');
   safe(parent);safe(only);visit(only);return report;
  }
  for(const group of fs.readdirSync(base,{withFileTypes:true})){
   if(!group.isDirectory())continue;
   const parent=path.join(base,group.name);
   if(stat(path.join(parent,'.keep'))||stat(path.join(parent,lock)))continue;
   if(stat(path.join(parent,marker))){visit(parent);continue;}
   for(const entry of fs.readdirSync(parent,{withFileTypes:true}))if(entry.isDirectory())visit(path.join(parent,entry.name));
  }
 }catch(e){report.skipped.push({name:'.',reason:e.message});}
 return report;
}
module.exports={cleanVerification};
