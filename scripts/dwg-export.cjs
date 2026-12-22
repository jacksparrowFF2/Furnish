'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const execFile=require('node:util').promisify(require('node:child_process').execFile);
const DXF=require('../src/io/dxf-export.js');
const {palette}=require('../src/core/contractor-drawings.js');

// Only accept drawing primitives. No renderer-controlled paths, commands or
// imported files reach the native converter.
async function exportDwg(directory,{sheets,ratio}){
 const valid=p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<10000);
 if(!Number.isFinite(ratio)||ratio<1||!Array.isArray(sheets)||!sheets.length||
  !sheets.every(s=>Array.isArray(s.entities)&&s.entities.every(e=>Object.hasOwn(palette,e.layer)&&
   (e.points?Array.isArray(e.points)&&e.points.length>=2&&e.points.every(valid):
    valid(e.at)&&typeof e.value==='string'&&Number.isFinite(e.size)&&e.size>0))))throw Error('无效的图册数据');
 const raw=DXF.contractor({sheets,ratio});
 if(Buffer.byteLength(raw)>50e6)throw Error('图册超过 50 MB，请分图下载');
 const candidates=[process.env.FURNISH_DXF2DWG,'/opt/homebrew/bin/dxf2dwg','/usr/local/bin/dxf2dwg','/usr/bin/dxf2dwg'];
 let tool;
 for(const file of candidates){
  if(!file||!path.isAbsolute(file))continue;
  try{await fs.access(file,fs.constants.X_OK);tool=file;break;}catch{}
 }
 if(!tool)throw Error('未找到 LibreDWG dxf2dwg。请下载 DXF，或设置 FURNISH_DXF2DWG 为转换程序的绝对路径。');
 const folder=await fs.mkdtemp(path.join(directory,'Furnish-DWG-'));
 try{
  const input=path.join(folder,'drawing.dxf'),output=path.join(folder,'drawing.dwg');
  await fs.writeFile(input,raw,{flag:'wx',mode:0o600});
  await execFile(tool,['--as','r2000','-o',output,input],{cwd:folder,timeout:60000,windowsHide:true});
  const bytes=await fs.readFile(output);
  if(bytes.length<512||bytes.toString('ascii',0,6)!=='AC1015')throw Error('DWG 文件头无效');
  return bytes;
 }finally{await fs.rm(folder,{recursive:true,force:true});}
}
module.exports={exportDwg};
