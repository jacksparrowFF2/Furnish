/* A loopback download of one in-memory plan. Compression runs outside the save server's event loop. */
'use strict';
const {isMainThread,parentPort,workerData,Worker}=require('node:worker_threads');
const {buildZip}=require('./export-interactive-demo.cjs');
const route='/api/furnish/interactive-demo';
const maxBytes=128e6;

if(!isMainThread&&require.main===module){
 try{
  const input=JSON.parse(Buffer.from(workerData.buffer).toString('utf8'));
  const zip=buildZip({plan:input.plan,activeDesign:input.activeDesign,work:input.work});
  parentPort.postMessage({zip},[zip.buffer]);
 }catch(error){parentPort.postMessage({error:error.message});}
}

function create(){
 let busy=false;
 async function handle(req,res){
  if(req.url.split('?')[0]!==route)return false;
  const reply=(status,error)=>{
   res.writeHead(status,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   res.end(JSON.stringify({error}));
   return true;
  };
  const host=req.headers.host||'',origin=req.headers.origin;
  if(!/^(127\.0\.0\.1|localhost):\d+$/.test(host)||origin&&origin!=='http://'+host||req.headers['sec-fetch-site']==='cross-site'){
   return reply(403,'仅允许本机同源访问');
  }
  if(req.method!=='POST')return reply(405,'不支持的请求');
  if(req.headers['content-type']!=='application/json'||req.headers['x-furnish-request']!=='interactive-demo-v1'){
   return reply(403,'无效的演示导出请求');
  }
  if(busy)return reply(409,'正在生成交互式演示，请稍后重试');
  busy=true;
  let worker;
  const interrupt=()=>{if(worker)void worker.terminate();};
  res.once('close',interrupt);
  try{
   const tooLarge=()=>Object.assign(Error('当前方案超过 128 MB，无法生成交互式演示'),{status:413});
   if(Number(req.headers['content-length'])>maxBytes)throw tooLarge();
   let length=0;
   const chunks=[];
   // Keep the response available for a 413 even when the upload is chunked.
   for await(const chunk of req.iterator({destroyOnReturn:false})){
    length+=chunk.length;
    if(length>maxBytes)throw tooLarge();
    chunks.push(chunk);
   }
   if(res.destroyed)return true;
   const body=new Uint8Array(length);
   let offset=0;
   for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.length;}
   chunks.length=0;
   worker=new Worker(__filename,{workerData:body,transferList:[body.buffer]});
   const result=await new Promise((resolve,reject)=>{
    worker.once('message',resolve);
    worker.once('error',reject);
    worker.once('exit',()=>reject(Error('演示打包中断，请重试')));
   });
   if(res.destroyed)return true;
   if(result.error)return reply(400,result.error);
   res.writeHead(200,{'Content-Type':'application/zip','Content-Length':result.zip.byteLength,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   res.end(result.zip);
  }catch(error){
   if(!res.destroyed){
    req.resume();
    reply(error.status||500,error.message);
   }
  }finally{
   res.off('close',interrupt);
   busy=false;
  }
  return true;
 }
 return {handle};
}
module.exports={create};
