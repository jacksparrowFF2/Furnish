'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const limit=20e6;

// One private working copy per preview. CAD may replace the inode on every save.
function drawingEditor(directory,openPath){
 let active;
 async function open(raw){
  if(typeof raw!=='string'||!raw.trim()||Buffer.byteLength(raw)>limit||raw.includes('\0'))throw Error('无效的文本 DXF 或文件超过 20 MB');
  const folder=await fs.mkdtemp(path.join(directory,'Furnish-'));
  const file=path.join(folder,'drawing.dxf');
  await fs.writeFile(file,raw,{flag:'wx',mode:0o600});
  const token=randomUUID();
  active={token,file,stamp:stamp(await fs.stat(file,{bigint:true}))};
  if(await openPath(file))throw Error('请设置默认 DXF 编辑器，或下载图纸后手动载入');
  return token;
 }
 const stamp=s=>[s.ino,s.size,s.mtimeNs,s.ctimeNs].join(':');
 async function read(token){
  const session=active;
  if(!session||token!==session.token)throw Error('编辑已结束');
  const stats=await fs.lstat(session.file,{bigint:true});
  if(!stats.isFile()||stats.size>limit)throw Error('请保存 20 MB 以内的 DXF 文件');
  const version=stamp(stats);
  if(version===session.stamp)return null;
  if(version!==session.pending){session.pending=version;return null;}
  const file=await fs.open(session.file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
  try{
   if(stamp(await file.stat({bigint:true}))!==version)return null;
   const bytes=await file.readFile();
   if(stamp(await file.stat({bigint:true}))!==version||session!==active)return null;
   session.stamp=version;
   return bytes;
  }finally{await file.close();}
 }
 return {open,read};
}
module.exports={drawingEditor};
