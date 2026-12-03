/* ZIP records shared by the Blender add-on and offline demo downloads. */
'use strict';
const {crc32,deflateRawSync}=require('node:zlib');
const maxSize=0xffffffff;

function fileCrc(data){
 if(crc32)return crc32(data);
 let crc=maxSize;
 for(const byte of data){
  crc^=byte;
  for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 return (crc^maxSize)>>>0;
}

function zipArchive(entries,{compress=false}={}){
 const files=[],directory=[];
 let offset=0,directorySize=0,count=0;
 for(const [filename,source] of entries){
  const name=Buffer.from(filename),data=Buffer.isBuffer(source)?source:Buffer.from(source);
  const compressed=compress?deflateRawSync(data):data;
  const payload=compressed.length<data.length?compressed:data;
  const method=payload===data?0:8;
  const crc=fileCrc(data);
  const local=Buffer.alloc(30),central=Buffer.alloc(46);
  if(++count>=0xffff||name.length>0xffff||data.length>=maxSize||
     offset+local.length+name.length+payload.length>=maxSize)throw Error('导出文件超过 ZIP 容量');
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20,4);
  local.writeUInt16LE(0x800,6); // UTF-8 paths
  local.writeUInt16LE(method,8);
  local.writeUInt16LE(0x21,12); // 1980-01-01, independent of file modification time
  local.writeUInt32LE(crc,14);
  local.writeUInt32LE(payload.length,18);
  local.writeUInt32LE(data.length,22);
  local.writeUInt16LE(name.length,26);
  central.writeUInt32LE(0x02014b50);
  central.writeUInt16LE(20,4);
  local.copy(central,6,4,30);
  central.writeUInt32LE(offset,42);
  files.push(local,name,payload);
  directory.push(central,name);
  offset+=local.length+name.length+payload.length;
  directorySize+=central.length+name.length;
 }
 const end=Buffer.alloc(22);
 if(offset+directorySize+end.length>=maxSize)throw Error('导出文件超过 ZIP 容量');
 end.writeUInt32LE(0x06054b50);
 end.writeUInt16LE(count,8);
 end.writeUInt16LE(count,10);
 end.writeUInt32LE(directorySize,12);
 end.writeUInt32LE(offset,16);
 return Buffer.concat([...files,...directory,end],offset+directorySize+end.length);
}

module.exports={zipArchive};
