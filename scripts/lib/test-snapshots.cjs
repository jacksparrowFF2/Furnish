'use strict';
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const {createHash}=require('node:crypto');
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false});
const stamp=s=>s&&[s.dev,s.ino,s.size,s.ctimeMs,s.nlink].join('/');
const hash=b=>createHash('sha256').update(b).digest('hex');
const backup=/^\d{13}-[0-9a-f-]{36}\.furnish\.json$/;
const min=1024*1024,max=256*min;
// Only test workspace snapshots. Never traverse project registration or profile paths.
function compact(dir,state,{preview,guard,record=()=>{}}){
 const result={files:0,bytes:0,stored:0};
 if(!path.isAbsolute(dir)||state.status!=='passed'||state.kept!==false||state.managed!==true||
    state.removeEntire!==false||!(Date.parse(state.finished)>=Date.parse(state.started)))return result;
 const device=stat(dir).dev;
 function safe(folder){
  const s=stat(folder);
  return s?.isDirectory()&&s.dev===device&&fs.realpathSync(folder)===folder&&!stat(path.join(folder,'.keep'));
 }
 function pack(file){
  const s=stat(file);
  if(!s?.isFile()||s.nlink!==1||s.dev!==device||s.size<min||s.size>max||
     Math.floor(s.ctimeMs)>Date.parse(state.finished)||stat(file+'.zst')||stat(file+'.gz'))return;
  function check(){
   for(let p=path.dirname(file);;p=path.dirname(p)){
    if(!safe(p))throw Error('linked or pinned');
    if(p===dir)break;
   }
   if(!guard()||stamp(stat(file))!==stamp(s))throw Error('snapshot or ownership changed');
  }
  check();
  const data=fs.readFileSync(file);
  if(!/^\s*\{\s*"format"\s*:\s*"furnish-(workspace|project)"/.test(data.toString('utf8',0,256)))return;
  if(!preview){
   const modern=!!z.zstdCompressSync;
   const out=file+(modern?'.zst':'.gz');
   const packed=modern?z.zstdCompressSync(data,{params:{[z.constants.ZSTD_c_compressionLevel]:1}}):z.gzipSync(data,{level:1});
   if(packed.length>=data.length)return;
   check();
   const fd=fs.openSync(out,'wx',0o600);
   try{fs.writeFileSync(fd,packed);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   const saved=stamp(stat(out));
   const decoded=(modern?z.zstdDecompressSync:z.gunzipSync)(fs.readFileSync(out),{maxOutputLength:s.size});
   if(!decoded.equals(data))throw Error('snapshot verification failed');
   record({file:path.relative(dir,file),archive:path.basename(out),sha256:hash(data),bytes:s.size,stored:packed.length});
   check();
   if(stamp(stat(out))!==saved)throw Error('archive changed');
   fs.unlinkSync(file);
   result.stored+=packed.length;
  }
  result.files++;result.bytes+=s.size;
 }
 if(!safe(dir)||!state.disposable.includes(path.join('workspace','src')))return result;
 const work=path.join(dir,'workspace'),projects=path.join(work,'projects');
 if(!safe(work)||!safe(projects))return result;
 const backups=path.join(projects,'backups');
 if(safe(backups))for(const name of fs.readdirSync(backups))if(backup.test(name))pack(path.join(backups,name));
 pack(path.join(projects,'workspace.furnish.json'));
 for(const name of fs.readdirSync(projects)){
  if(!/^[a-z0-9_-]+$/i.test(name))continue;
  const project=path.join(projects,name),cases=path.join(project,'cases');
  if(safe(project)&&safe(cases))for(const entry of fs.readdirSync(cases)){
   const folder=path.join(cases,entry);
   if(safe(folder))pack(path.join(folder,'current.furnish.json'));
  }
 }
 return result;
}
module.exports={compact};
