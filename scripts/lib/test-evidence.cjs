'use strict';
// A bounded hint index per test group. Stale or concurrently replaced hints
// can only cost a missed clone. Neither evidence nor restoration depends on it.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const stat=f=>fs.lstatSync(f,{throwIfNoEntry:false});
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const stamp=s=>s&&[s.dev,s.ino,s.size,s.ctimeMs,s.nlink].join('/');
function shareScreens(dir,guard){
 const group=path.dirname(dir),index=path.join(group,'.furnish-screen-index.json');
 const result={files:0,bytes:0};
 const safe=()=>guard()&&fs.realpathSync(dir)===dir&&![dir,group].some(d=>stat(path.join(d,'.keep')));
 if(process.platform!=='darwin'||!safe())return result;
 const names=fs.readdirSync(dir).filter(n=>n.endsWith('.png'));
 if(!names.length)return result;
 const previous=stat(index);
 if(previous&&(!previous.isFile()||previous.nlink!==1||previous.size>2048*1024))return result;
 const hints=new Map(previous?JSON.parse(fs.readFileSync(index,'utf8')):[]);
 for(const name of names){
  const file=path.join(dir,name),s=stat(file);
  if(!s?.isFile()||s.nlink!==1||s.size<100000||s.size>64*1024*1024)continue;
  const key=hash(file),hint=hints.get(key);
  hints.delete(key);hints.set(key,[path.basename(dir),name]);
  if(!Array.isArray(hint)||hint.length!==2||!hint.every(n=>typeof n==='string'&&n&&path.basename(n)===n&&n!=='.'&&n!=='..')||!hint[1].endsWith('.png'))continue;
  const source=path.join(group,...hint),ref=stat(source);
  if(!ref?.isFile()||ref.size!==s.size||ref.mode!==s.mode||ref.uid!==s.uid||ref.gid!==s.gid||
     ref.ino===s.ino||fs.realpathSync(source)!==source)continue;
  const tmp=path.join(dir,'.clone-'+crypto.randomUUID());
  try{
   require('node:child_process').execFileSync('/bin/cp',['-c','-n',source,tmp]);
   fs.chmodSync(tmp,s.mode&0o777);
   fs.utimesSync(tmp,s.atime,s.mtime);
   if(hash(tmp)!==key||!safe()||stamp(stat(file))!==stamp(s))continue;
   fs.renameSync(tmp,file);
   result.files++;result.bytes+=s.size;
  }finally{if(stat(tmp))fs.unlinkSync(tmp);}
 }
 if(safe()&&stamp(stat(index))===stamp(previous)){
  const tmp=index+'.'+crypto.randomUUID();
  fs.writeFileSync(tmp,JSON.stringify([...hints].slice(-2048)),{flag:'wx',mode:0o600});
  fs.renameSync(tmp,index);
 }
 return result;
}
module.exports={shareScreens};
