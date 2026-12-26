'use strict';
// Archive a closed, registered browser profile as a unit. Do not split LevelDB
// files or leave a partial profile that a future browser could silently reopen.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false});
function inspect(folder,finished){
 const files=[],device=stat(path.dirname(folder)).dev;
 let bytes=0,storage=false;
 function visit(file){
  const s=stat(file);
  if(!s||s.dev!==device||path.basename(file)==='.keep'||s.isFile()&&Math.floor(s.mtimeMs)>finished||
     !(s.isDirectory()||s.isFile()&&s.nlink===1))throw Error('changed, linked or pinned profile');
  files.push([file,s.ino,s.ctimeMs,s.size]);
  if(s.isDirectory()){
   for(const name of fs.readdirSync(file).sort())visit(path.join(file,name));
  }else{
   bytes+=s.size;
   if(/^(Local Storage|IndexedDB)[/\\]/.test(path.relative(folder,file)))storage=true;
  }
 }
 visit(folder);
 return {bytes,storage,files,stamp:JSON.stringify(files)};
}
function packProfiles(dir,state,{guard,busy,root=path.resolve(__dirname,'../..')}){
 const results=[];
 if(process.platform!=='darwin'||state.status!=='passed'||state.kept!==false||state.managed!==true||
    state.removeEntire!==false||!(Date.parse(state.finished)>=Date.parse(state.started)))return results;
 const occupied=busy||(()=>require('./macos-release-cleanup.cjs').protectedPaths(root,os.homedir(),{requireRunning:false})(dir));
 for(const name of state.disposable){
  if(!/^profile(?:-[a-zA-Z0-9_-]+)?$/.test(name))continue;
  const folder=path.join(dir,name),archive=folder+'.tar.gz';
  if(!stat(folder)?.isDirectory()||stat(archive))continue;
  try{
   function check(){
    if(!guard()||fs.realpathSync(dir)!==dir||stat(path.join(dir,'.keep'))||stat(path.join(folder,'.keep')))throw Error('ownership or pin');
   }
   check();
   const finished=Date.parse(state.finished),info=inspect(folder,finished);
   if(!info.storage||info.bytes<1024*1024||info.bytes>512*1024*1024)continue;
   if(occupied())throw Error('profile in use');
   check();
   const sha256=execFileSync('/usr/bin/python3',['-I',path.join(__dirname,'test-profile-archive.py')],
    {input:JSON.stringify([folder,info.files.map(([file])=>file)]),encoding:'utf8',timeout:120000,stdio:['pipe','pipe','pipe']}).trim();
   const saved=stat(archive);
   if(!saved?.isFile()||saved.nlink!==1||createHash('sha256').update(fs.readFileSync(archive)).digest('hex')!==sha256)throw Error('archive changed');
   check();
   if(saved.size>=info.bytes){fs.unlinkSync(archive);continue;}
   if(occupied())throw Error('profile reopened');
   check();
   if(info.stamp!==inspect(folder,finished).stamp||stat(archive)?.ino!==saved.ino||stat(archive).ctimeMs!==saved.ctimeMs)throw Error('profile or archive changed');
   for(const [file,ino,ctime,size] of info.files.reverse()){
    const current=stat(file);
    if(current?.ino!==ino)throw Error('profile changed during cleanup');
    if(current.isDirectory())fs.rmdirSync(file);
    else if(current.isFile()&&current.ctimeMs===ctime&&current.size===size)fs.unlinkSync(file);
    else throw Error('profile file changed');
   }
   results.push({name,archive:path.basename(archive),sha256,bytes:info.bytes,stored:saved.size});
  }catch(e){results.push({name,skipped:e.message.slice(0,180)});}
 }
 return results;
}
module.exports={packProfiles};
