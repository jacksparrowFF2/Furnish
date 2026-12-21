#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {setTimeout:wait}=require('node:timers/promises');
const {planner,topology,hash,ends}=require('./planner.cjs');

function saved(s){
 if(s.save?.pending||s.save?.mode!=='saved')throw Error('当前方案未完成保存，停止布线');
}
async function run(call,plan,profile,action,token,seconds=60){
 const read=()=>call('get_current_plan',{includeDetails:true});
 const initial=await read();
 const preview=plan(initial,profile);
 if(action==='preview')return preview.summary;
 if(!['apply','follow'].includes(action)||token!==preview.summary.preview)throw Error('预览不匹配，请重新读取方案');
 saved(initial);
 async function write({summary,expected}){
  const {planId,revision,updates}=summary;
  if(!updates.length)return {changed:0,revision};
  const requestId=randomUUID();
  try{
   const result=await call('update_wire_routes',{planId,revision,updates,requestId});
   if(!result.applied||!result.persisted||result.saved===false)throw Error('applied='+result.applied+' persisted='+result.persisted+'，未确认保存 '+(result.saveError||''));
   const after=await read();
   saved(after);
   if(after.revision!==result.revision||!equal(after.work.wireRoutes,expected)||plan(after,profile).summary.updates.length)
    throw Error('已提交，回读与预期不符');
   return {requestId,changed:updates.length,persisted:true,revision:after.revision,totalMm:summary.totalMm,rows:summary.rows};
  }catch(e){throw Error(requestId+' '+e.message+'。请回读核查，不要重复提交');}
 }
 if(action==='apply')return write(preview);
 if(preview.summary.updates.length)throw Error('跟随前必须先核对并完成当前布线');
 if(!Number.isInteger(seconds)||seconds<1||seconds>600)throw Error('跟随时长限 1–600 秒');
 profile={...profile,lastEnds:receipt(preview.summary)};
 const until=Date.now()+seconds*1000;
 let revision=initial.revision;
 while(Date.now()<until){
  await wait(1000);
  const state=await call('get_wire_routes',{});
  if(state.revision===revision)continue;
  const next=await read();
  if(next.save?.pending)continue;
  saved(next);
  if(!equal(next.work.wireRoutes,initial.work.wireRoutes)||!equal(next.work.architecture,initial.work.architecture))
   throw Error('线路或户型已编辑，停止跟随');
  const candidate=plan(next,profile);
  revision=next.revision;
  if(candidate.summary.updates.length&&Date.now()<=until)return write(candidate);
 }
 return {changed:0,timeout:true};
}
function receipt(summary){
 return Object.fromEntries(summary.rows.map(r=>[r.id,ends({points:[r.start,r.end]})]));
}
async function main(){
 const [action,file,token,seconds]=process.argv.slice(2);
 if(!file||!['graph','preview','apply','follow'].includes(action))
  throw Error('network.cjs graph|preview|apply|follow profile.json [preview] [seconds]');
 const profile=JSON.parse(fs.readFileSync(file,'utf8'));
 if(action==='graph'){
  const rows=topology(profile.links);
  return {rows,topologyHash:hash(rows)};
 }
 const root=process.cwd(),{callDesktop}=require(path.join(root,'scripts/furnish-mcp.cjs'));
 const dir=path.join(root,'.local/furnish-network'),fileName=path.join(dir,hash(profile)+'.last.json');
 if(fs.existsSync(fileName))profile.lastEnds=JSON.parse(fs.readFileSync(fileName,'utf8'));
 const result=await run((name,args)=>callDesktop(root,name,args),planner(root),profile,action,token,seconds===undefined?60:Number(seconds));
 if(result.persisted){
  try{
   fs.mkdirSync(dir,{recursive:true});
   const temp=fileName+'.'+result.requestId;
   fs.writeFileSync(temp,JSON.stringify(receipt(result)),{flag:'wx'});
   fs.renameSync(temp,fileName);
  }catch(e){result.warning='方案已保存，端点记录写入失败 '+e.message;}
 }
 return result;
}
if(require.main===module)main().then(value=>console.log(JSON.stringify(value,null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={run};
