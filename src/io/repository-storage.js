/* Browser file persistence; cache snapshots carry their acknowledged file revision. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishRepositoryStorage=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function create({request,writeWorkspace=(snapshot,baseRevision)=>request('/workspace','PUT',{workspace:snapshot.value,baseRevision}),fingerprint,onChange,onAcknowledge=()=>{},ensureBackend=async()=>{},delay=650,debounce=true,retryDelays=[1500,5000,15000]}){
  let loadedValidatedFile=false;
  let revision=null,pending=null,timer=null,running=null,blocked=false,retryable=false,storage=null,lastSavedAt=null,retryTimer=null,retryCount=0,uncertain=null,lastFailure='',stopped=false,status={mode:'loading',message:'正在读取本地正式文件…'};
  const publish=(mode,message)=>{status={mode,message:message+(storage?'\n保存位置：'+storage.file:'')+(lastSavedAt?'\n最后成功保存：'+new Date(lastSavedAt).toLocaleString():''),storage,lastSavedAt};onChange(status);};
  const transient=e=>!e.status||e.status>=500||[408,423,429].includes(e.status);
  function cancelRetry(){clearTimeout(retryTimer);retryTimer=null;}
  function queueRetry(error){
   if(stopped||!transient(error)||retryCount>=retryDelays.length)return;
   cancelRetry();const wait=retryDelays[retryCount++];retryTimer=setTimeout(()=>{retryTimer=null;retry(false).catch(()=>{});},wait);
  }
  // A lost response does not prove the write failed. Only accept the exact
  // attempted content, or the unchanged base; never adopt an unrelated file.
  async function reconcile(){
   if(!uncertain)return false;
   const disk=await request('/workspace','GET');
   if(disk.revision===uncertain.hash){revision=disk.revision;uncertain=null;return true;}
   if(disk.revision===uncertain.base){uncertain=null;return false;}
   throw Object.assign(Error('正式文件包含其他修改，已停止覆盖；请刷新后处理恢复副本'),{status:409});
  }
  async function archive(workspace){return request('/recoveries','POST',{workspace});}
  async function writeOnStartup(workspace,baseRevision){
   for(let i=0;;i++){
    try{return await request('/workspace','PUT',{workspace,baseRevision});}
    catch(e){
     if(e.status!==423||i>=retryDelays.length)throw e;
     await new Promise(resolve=>setTimeout(resolve,retryDelays[i]));
    }
   }
  }
  async function initialize(caches){
   loadedValidatedFile=false;
   await ensureBackend();
   const disk=await request('/workspace','GET');revision=disk.revision;storage=disk.storage||null;lastSavedAt=storage?.savedAt||null;
   const candidates=caches.filter(w=>repositoryCore().workspaceVersions.includes(w?.v)&&Object.keys(w.work||{}).length&&
    (!storage?.file||!w._repository?.file||w._repository.file===storage.file)).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
   const cache=candidates[0],seen=new Set();let cacheHash=null;
   for(const c of candidates){const hash=await fingerprint(c);if(c===cache)cacheHash=hash;if(hash!==revision&&!seen.has(hash)){await archive(c);seen.add(hash);}}
   if(!disk.workspace){if(!cache){publish('ready','本地正式文件自动保存已启用');return null;}publish('pending','正在迁移浏览器设计到本地正式文件…');const result=await writeOnStartup(cache,null);revision=result.revision;lastSavedAt=Date.now();publish('saved','设计已保存到本地正式文件');return {...cache,_repository:{revision}};}
   const action=rootDecision(disk.revision,cache?._repository?.revision,cacheHash,cache?._repository?.clean);
   if(action==='resume'){publish('pending','正在恢复尚未写入文件的编辑…');const result=await writeOnStartup(cache,revision);revision=result.revision;lastSavedAt=Date.now();publish('saved','已恢复本机编辑并保存到本地正式文件');return {...cache,_repository:{revision}};}
   loadedValidatedFile=disk.validatedWorkspace===true;
   publish('saved',action==='conflict'?'已加载本地正式文件；不同的浏览器缓存已保留，可从“本机恢复副本”载入':'已加载本地正式文件；浏览器缓存用于意外恢复');return {...disk.workspace,_repository:{revision}};
  }
  // Kept in the shared core as well; supplied lazily for browser and Node tests.
  function repositoryCore(){return typeof module==='object'&&module.exports?require('../core/repository-core.js'):FurnishRepositoryCore;}
  function rootDecision(...args){return repositoryCore().decision(...args);}
  function schedule(value,json=JSON.stringify(value)){
   const savedRevision=revision;
   // JSON is already an immutable snapshot. Materialize the object only for
   // fallback transports, recovery or explicit consumers of the save result.
   pending={json,get value(){const workspace=JSON.parse(json);workspace._repository={revision:savedRevision};return workspace;}};
   if(blocked){publish(retryable?'error':'conflict',lastFailure||'文件保存已暂停；请保留当前窗口');return;}
   const updating=running&&status.mode==='updating';
   publish(updating?'updating':running?'pending':'dirty',updating?'后台更新中；新增修改已保留':running?'正在保存本地文件；新增修改已排队':'有未保存修改；按 Ctrl+S 立即保存，自动保存等待中');
   if(timer!==null&&!debounce)return;
   clearTimeout(timer);timer=setTimeout(()=>{timer=null;flush().catch(()=>{});},delay);
  }
  async function flush(){
   clearTimeout(timer);timer=null;if(running){await running;if(pending&&!blocked)return flush();return;}
   if(!pending||blocked)return;
   let value=pending;pending=null;publish('pending','正在保存到本地正式文件…');
   running=(async()=>{try{
    await ensureBackend(message=>publish('updating',message));
    if(stopped)return;
    await reconcile();if(stopped)return;
    // Edits made while the backend was replacing itself supersede the older
    // queued snapshot. The current UI/history never needs to be reloaded.
    if(pending){value=pending;pending=null;}
    publish('pending','正在保存到本地正式文件…');const base=revision;let result;
    try{result=await writeWorkspace(value,base);}
    catch(error){
     if(!transient(error)&&error.status!==409)throw error;
     uncertain={base,hash:await fingerprint(value.value)};let committed=false;
     try{committed=await reconcile();}catch(probeError){if(probeError.status===409)throw probeError;}
     if(!committed)throw error;result={revision};
    }
    revision=result.revision;lastFailure='';retryCount=0;cancelRetry();
    const receipt={get value(){return value.value;},revision};
    if(stopped)return receipt;
    // Newer cached edits retain this acknowledged version as their base.
    lastSavedAt=Date.now();onAcknowledge(receipt);publish(pending?'pending':'saved',pending?'正在保存后续编辑…':'设计已保存到本地正式文件'+(result.warning?'；'+result.warning:''));return receipt;
   }catch(e){
    if(stopped)throw e;
    const conflict=e.status===409;
    pending=pending||value;blocked=true;retryable=!conflict;
    lastFailure=conflict?'文件保存存在冲突，已停止覆盖：'+e.message:'本地文件保存失败：'+e.message+'\n请保留当前窗口，直至正式文件保存成功。';
    if(e.code!=='BACKEND_CACHE_UNAVAILABLE')try{await archive(pending.value);}catch{/* The edit remains queued even if archiving also fails. */}
    if(!stopped)publish(conflict?'conflict':'error',lastFailure);
    queueRetry(e);throw e;
   }
   finally{running=null;}})();
   const result=await running;if(pending&&!blocked)await flush();return result;
  }
  function stop(){clearTimeout(timer);cancelRetry();stopped=true;pending=null;blocked=true;retryable=false;publish('conflict','本机缓存已清除；本地正式文件保留，刷新可重新载入');}
  async function retry(reset=true){if(stopped||blocked&&!retryable)throw Error('文件存在冲突或已停止保存，请刷新后处理恢复副本');cancelRetry();if(!pending&&!running)return;if(reset)retryCount=0;blocked=false;publish('pending','正在重试本地文件保存…');await flush();}
  return {initialize,schedule,flush,retry,archive,stop,get revision(){return revision;},get loadedValidatedFile(){return loadedValidatedFile;},get status(){return status;},get pending(){return !!pending||!!running;},get blocked(){return blocked;}};
 }
 return {create};
});
