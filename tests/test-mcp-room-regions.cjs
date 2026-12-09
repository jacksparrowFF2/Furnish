'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {_electron}=require('playwright'),Draft=require('../src/core/floorplan-core.js');
const {callDesktop}=require('../scripts/furnish-mcp.cjs'),{runtimeFiles}=require('../scripts/package-desktop.cjs');
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const root=path.resolve(__dirname,'..');

async function freePort(){
 const server=http.createServer();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const {port}=server.address();
 await new Promise(resolve=>server.close(resolve));
 return port;
}

async function main(){
 const job=createRun({parent:path.join(root,'verification.noindex/desktop-verification'),prefix:'mcp-room-regions-'});
 let app,passed=false;
 try{
  const work=job.workspace('workspace.noindex',root,{directories:['src','assets','vendor','styles'],files:['index.html','manifest.webmanifest']});
  for(const name of runtimeFiles)job.copy(path.join(root,'scripts',name),path.join('workspace.noindex/scripts',name));
  const imports=path.join(work,'.local/mcp-imports'),fileName='rooms.json',surveyFileName='survey.json';
  fs.mkdirSync(imports,{recursive:true});
  const draft={version:1,id:'custom_mcp_regions',name:'功能区接口验收',source:'dxf',image:'',width:2000,height:1500,scale:2,
   walls:[{id:'top',a:[0,50],b:[2000,50]},{id:'bottom',a:[0,1450],b:[2000,1450]},
    {id:'left',a:[50,100],b:[50,1400]},{id:'right',a:[1950,100],b:[1950,1400]}]
    .map(w=>({...w,thickness:200,kind:'b',caps:[0,0]})),openings:[]};
  assert.equal(Draft.build(draft).rooms[0].id,'room1');
  fs.writeFileSync(path.join(imports,fileName),JSON.stringify({kind:'furnish-survey-draft',version:1,draft}));
  fs.writeFileSync(path.join(imports,surveyFileName),JSON.stringify({
   version:1,sources:[{id:'drawing',file:fileName}],measurements:[],
   structureReview:{status:'verified',sourceIds:['drawing'],note:'隔离验收使用虚构户型'}
  }));
  const env={...process.env,FURNISH_DESKTOP_ROOT:work,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(await freePort())};
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.FURNISH_MCP_DISABLE;
  const packaged=process.env.FURNISH_ROOM_REGIONS_TEST_APP;
  app=await _electron.launch({executablePath:packaged||require('electron'),args:packaged?[]:[path.join(root,'desktop/main.cjs')],env,timeout:60000});
  const page=await app.firstWindow();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const ready=()=>page.waitForFunction(()=>typeof repositoryBooting==='boolean'&&!repositoryBooting&&!!window.FurnishMcp);
  await ready();
  const call=(name,args={})=>callDesktop(work,name,args);
  const building=()=>call('get_building');
  const read=()=>call('get_current_plan',{includeDetails:true});
  const write=(current,requestId)=>({planId:current.planId??current.plan.id,revision:current.revision,requestId});
  const edit=async(current,requestId,op)=>call('edit_room_regions',{...write(current,requestId),...op});
  const initial=await building(),source={fileName,surveyFileName},preview=await call('inspect_project_source',source);
  const imported=await call('import_project_source',{...write(initial,'import'),...source,previewKey:preview.previewKey,confirmStructure:true});
  assert(imported.persisted);
  const original=await building(),originalWork=(await read()).work;
  assert.equal(original.architecture.phase,'design');
  const roomId=original.plan.rooms[0].id;
  const parts=[{id:'area_living',name:'客厅',use:'living',mat:'wood'},{id:'area_dining',name:'餐厅',use:'dining',mat:'tile800'}];
  const split={roomId,line:[{x:200,y:1200},{x:3800,y:1200}],parts};
  await assert.rejects(edit(original,'bad-line',{split:{...split,line:[{x:300,y:1200},split.line[1]]}}));
  await assert.rejects(edit(original,'bad-operation',{split,merge:{roomIds:['x','y'],result:parts[0]}}));
  assert.equal((await building()).revision,original.revision);
  const splitResult=await edit(original,'split',{split});
  assert(splitResult.persisted);
  assert.equal(splitResult.undo.available,imported.undo.available+1);
  assert.deepEqual(await edit(original,'split',{split}),splitResult);
  await assert.rejects(edit(original,'stale',{split}),/revision/);
  const afterSplit=await building();
  assert.deepEqual(afterSplit.plan.walls,original.plan.walls);
  for(const {id,name,use,mat} of parts)assert.deepEqual(afterSplit.roomSettings[id],{name,use,mat});
  const boundary=afterSplit.roomBoundaries.find(row=>row.roomId===parts[0].id);
  const editBoundary={...boundary,vertices:boundary.vertices.map(p=>p.y===1200?{...p,y:1300}:p)};
  await assert.rejects(edit(afterSplit,'bad-boundary',{boundary:{...boundary,vertices:boundary.vertices.slice(1)}}),/顶点数量/);
  const adjusted=await edit(afterSplit,'adjust-boundary',{boundary:editBoundary});
  assert(adjusted.persisted);
  const afterMove=await building();
  assert(afterMove.roomBoundaries.every(row=>row.vertices.some(p=>p.y===1300)&&row.vertices.every(p=>p.y!==1200)));
  const undo=await call('history_action',{...write(afterMove,'undo'),action:'undo'});
  assert(undo.persisted);
  assert.deepEqual((await building()).roomBoundaries,afterSplit.roomBoundaries);
  const redo=await call('history_action',{...write(undo,'redo'),action:'redo'});
  assert(redo.persisted);
  assert.deepEqual((await building()).roomBoundaries,afterMove.roomBoundaries);
  const result={id:'area_merged',name:'客餐厅',use:'living',mat:'wood'};
  const merged=await edit(redo,'merge',{merge:{roomIds:parts.map(p=>p.id),result}});
  assert(merged.persisted);
  const beforeReload=await building(),saved=await read();
  assert.deepEqual(beforeReload.plan.rooms.map(r=>r.id),[result.id]);
  assert.deepEqual(saved.work.open,originalWork.open);
  assert.deepEqual(saved.work.demolished,originalWork.demolished);
  await page.reload();
  await ready();
  const reloaded=await building();
  assert.deepEqual(reloaded.roomBoundaries,beforeReload.roomBoundaries);
  assert.deepEqual(reloaded.roomSettings,beforeReload.roomSettings);
  assert.deepEqual(reloaded.plan.walls,original.plan.walls);
  assert.deepEqual(reloaded.architecture.baseline,original.architecture.baseline);
  assert.deepEqual(errors,[]);
  passed=true;
  console.log('PASS room region MCP geometry, shared boundary, plan preservation, replay, undo/redo and reload');
 }finally{
  try{await app?.close();}finally{job.finish(passed);}
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
