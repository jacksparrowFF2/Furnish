/* Startup arbitration and recovery UI. Loaded after all ordinary UI extensions. */
(function(){
 'use strict';
 const C=FurnishRepositoryCore,clone=v=>JSON.parse(JSON.stringify(v));
 const staticSite=document.documentElement.hasAttribute('data-furnish-static');
 let repositoryFile,repositoryDirectory,activeProjectName;
 const cacheReceipt=(revision,clean)=>({revision,clean,...(repositoryFile?{file:repositoryFile}:{})});
 const openingKey='furnish-opening-workspace';
 async function request(route,method='GET',body,extraHeaders={}){
  // A save waits for /server before PUT. Heavy scene work can stall the
  // renderer long enough for a short probe to abort an otherwise healthy save.
  const timeout=method==='GET'&&(route==='/workspace'||route==='/server'||route.startsWith('/case-history/'))?60000:['PUT','POST'].includes(method)&&['/workspace','/storage','/restore'].includes(route)?120000:15000;
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),timeout);
  try{const response=await fetch('/api/furnish'+route,{method,cache:'no-store',signal:abort.signal,headers:{...(body?{'Content-Type':'application/json','X-Furnish-Request':'workspace-v1',...(repositoryFile?{'X-Furnish-Workspace':encodeURIComponent(repositoryFile)}:{})}:{}),...extraHeaders},...(body?{body:body instanceof Blob?body:JSON.stringify(body)}:{})});const value=await response.json();if(!response.ok)throw Object.assign(Error(value.error||'仓库服务不可用'),{status:response.status,...(value.code?{code:value.code}:{}),...(value.supportedWorkspaceVersions?{supportedWorkspaceVersions:value.supportedWorkspaceVersions}:{})});if(method==='GET'&&route==='/workspace'){repositoryFile??=value.storage?.file;repositoryDirectory??=value.storage?.directory;}return value;}
  catch(e){if(e.name==='AbortError')throw Object.assign(Error('本地文件请求超时（'+timeout/1000+' 秒），请保留浏览器缓存并重试'),{code:'ETIMEDOUT'});throw e;}
  finally{clearTimeout(timer);}
 }
 function writeWorkspace(snapshot,baseRevision){
  const body=new Blob(['{"workspace":',snapshot.json,',"baseRevision":',JSON.stringify(baseRevision),'}']);
  return request('/workspace','PUT',body);
 }
 // JSON records read from storage need sorting, but no stringify/parse clone before sorting.
 // Compare the entire tree, including key order and receipt, before reusing a verified cache.
 function sameRecord(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a),other=Object.keys(b);
  return keys.length===other.length&&keys.every((key,i)=>key===other[i]&&sameRecord(a[key],b[key]));
 }
 async function fingerprint(value){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(C.text(value,{validated:true})));return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');}
 async function cache(value){if(value.v>=3)STORE='huxing-design-v'+value.v;const json=JSON.stringify(value);let cached=false;try{cached=window.FurnishStorage.writeQuick(STORE,json,{skipLarge:true});}catch{/* IndexedDB remains available. */}try{await window.FurnishStorage.writeSerialized(json);return true;}catch{return cached;}}
 let backendCheck=null,backendRoot=null;
 function ensureBackend(progress=()=>{}){
  if(backendCheck)return backendCheck;
  backendCheck=(async()=>{
   let info;try{info=await request('/server');}catch(e){if([404,405].includes(e.status))return;throw e;}
   // Static fixtures and older local services retain their existing API path.
   if(info?.app!=='furnish'||info.protocol!==1)return;
   if(backendRoot!==null&&info.root!==backendRoot)throw Object.assign(Error('保存端口已被其他工作目录使用，已停止保存'),{status:409});
   backendRoot??=info.root;
   if(!Object.hasOwn(info,'updateAvailable'))return;
   const root=backendRoot,end=Date.now()+120000;let retained=false,requested='';
   while(true){
    if(info.app!=='furnish'||info.protocol!==1||info.root!==root)throw Object.assign(Error('保存端口已被其他服务占用，已停止保存'),{status:409});
    if(info.updateError||info.lastUpdateError&&requested===info.token&&!info.updating)throw Object.assign(Error(info.updateError||info.lastUpdateError),{status:503});
    if(!info.updateAvailable&&!info.updating)return;
    progress(info.updateBusy?'正在等待渲染结束后更新后台；编辑已保留':'正在自动更新后台；当前编辑与撤销记录保留');
    if(!retained){if(!await cache(store))throw Object.assign(Error('恢复缓存不可写，已暂停自动更新；请先导出项目备份'),{status:422,code:'BACKEND_CACHE_UNAVAILABLE'});retained=true;}
    if(!info.updating&&!info.updateBusy&&requested!==info.token){
     requested=info.token;try{info=await request('/server/ensure','POST',{}, {'X-Furnish-Restart':info.token});}catch(e){if(![403,503].includes(e.status))throw e;}
    }
    if(Date.now()>=end)throw Object.assign(Error('后台更新尚未完成，编辑已保留；任务结束或更新完成后可再按 Ctrl+S'),{status:503});
    await new Promise(resolve=>setTimeout(resolve,400));
    try{info=await request('/server');}catch(e){if(e.status===403)throw e;/* A short disconnect is expected while the same port is replacing itself. */}
   }
  })().finally(()=>{backendCheck=null;});
  return backendCheck;
 }
 function applyWorkspace(input,{validated=false}={}){
  // The local GET validates the exact file bytes. Legacy servers and cached edits use browser validation.
  const next=validated&&C.workspaceVersions.includes(input.v)?input:C.validate(input),drafts=(next.customPlans||[]).map(d=>FurnishDraft.build(next.work[d.id].architecture.draft));
  // Drop custom plans registered from a stale cache before applying the file list.
  for(let i=PLANS.length-1;i>=0;i--)if(PLANS[i].customDraft)PLANS.splice(i,1);
  for(const plan of drafts){const found=PLANS.find(p=>p.id===plan.id);if(found)Object.assign(found,plan);else PLANS.push(plan);}
  const target=PLANS.find(p=>p.id===next.planId);if(!target)throw Error('工作区户型不存在');
  autosave.invalidate();store=next;PLAN=target;state=fixWork(store.work[PLAN.id],PLAN);customArchDraft=null;customArchPlanId='';ui.sel=null;undoStack.length=redoStack.length=0;
  applyPlanData();savedAt=store.updatedAt||Date.now();
 }
 async function restoreWorkspace(input,options){
  // Product validation depends on the incoming plan's registered models.
  // Discovery alone can leave the startup plan active during cache recovery.
  const assets=globalThis.FurnishModelAssets;
  await assets?.discover(input.planId);
  try{
   await assets?.activate(input.planId);
   applyWorkspace(input,options);
  }finally{
   if(PLAN.id!==input.planId)await assets?.activate(PLAN.id);
  }
 }
 async function openRecoveries(){
  try{const entries=await request('/recoveries');openDialog({title:'本机恢复副本',wide:true,body:`<p>这些副本保存在本机，不随 Git 同步。载入某个户型会沿用项目导入，可撤销当前布置，并合并命名方案及家具库。</p><div id="repository-recoveries"></div>`,actions:[{label:'关闭'}]});
   const host=$('#repository-recoveries');if(!entries.length){host.textContent='暂无恢复副本。';return;}
   entries.sort((a,b)=>(b.workspace.updatedAt||0)-(a.workspace.updatedAt||0)).forEach(entry=>{const workspace=entry.workspace,section=document.createElement('section'),title=document.createElement('p');title.textContent=`${workspace.updatedAt?new Date(workspace.updatedAt).toLocaleString():'迁移副本'} · ${Object.keys(workspace.work||{}).length} 个户型`;section.append(title);const downloadButton=document.createElement('button');downloadButton.className='btn';downloadButton.textContent='下载完整工作区副本';downloadButton.onclick=()=>download('恢复工作区-'+entry.id.slice(0,12)+'.json',new Blob([C.text(workspace)],{type:'application/json'}));section.append(downloadButton);
    for(const [id,work] of Object.entries(workspace.work||{})){const button=document.createElement('button');button.className='btn';const name=work.architecture?.draft?.name||PLANS.find(p=>p.id===id)?.name||id;button.textContent=`载入 ${name}（${work.furniture?.length||0} 件）`;button.onclick=()=>{openDialog({title:'载入恢复副本',body:`<p>将载入 ${esc(name)} 的恢复布置，现有布置先保留恢复点。命名方案和家具库按项目导入规则合并。</p>`,actions:[{label:'取消'},{label:'确认载入',cls:'primary',fn:()=>{try{FurnishWorkspace.restore({planId:id,name,current:clone(work),designs:clone((workspace.designs||[]).filter(d=>d.planId===id)),catalog:clone(workspace.custom||[])});return true;}catch(e){toast(e.message);return false;}}}]});};section.append(button);}host.append(section);});
  }catch(e){toast('无法读取本机恢复副本：'+e.message);}
 }
 async function flushActive(){
  if(!repositoryClient?.flush)throw Error('文件保存尚未就绪，请重启服务后刷新');
  await autosave.flush();await repositoryClient.flush();
  if(repositoryClient.pending||repositoryClient.blocked)throw Error('当前修改尚未保存，请先处理保存状态');
 }
 let projectListRequest;
 function listProjects(){
  if(projectListRequest)return projectListRequest;
  projectListRequest=request('/projects').then(entries=>{
   const name=entries.find(project=>project.directory===repositoryDirectory)?.name;
   if(name!==activeProjectName)showProjectName(name);
   return entries;
  }).finally(()=>{projectListRequest=null;});
  return projectListRequest;
 }
 async function switchProject(directory){
  await flushActive();
  const opened=await request('/projects/open','POST',{directory,baseRevision:repositoryClient.revision});
  reopenWorkspace(opened.file);
 }
 function reopenWorkspace(file){
  repositoryClient.stop();
  try{window.sessionStorage.setItem(openingKey,file);}catch{/* The cache also carries its source file. */}
  location.reload();
 }
 const switcher=$('#project-switcher'),identity=$('#project-identity'),projectMenu=$('#project-switcher-panel');
 const folderButton=$('#project-folder-open');
 const renameButton=document.createElement('button'),libraryButton=document.createElement('button');
 for(const button of [renameButton,libraryButton]){button.type='button';button.className='btn';folderButton.before(button);}
 renameButton.id='project-rename';
 function projectMenuAvailable(){return !!window.FurnishRepository||!!state.architecture;}
 window.FurnishProjectMenu={available:projectMenuAvailable,toggle:toggleProjectMenu};
 function showProjectName(name){
  activeProjectName=name;
  updateHeader();
  window.FurnishDesignUI?.renderProjectFlow();
 }
 function renameCurrentProject(){
  const registered=activeProjectName;
  const planId=PLAN.id;
  const previous=registered||state.architecture?.draft.name;
  if(!previous)return;
  closeProjectMenu(true);
  let pending=false;
  openDialog({
   title:tr('重命名项目','Rename project'),
   body:`<label for="project-rename-name">${tr('项目名称','Project name')}</label>
    <div class="project-folder-field"><input id="project-rename-name" maxlength="80" value="${esc(previous)}"></div>
    ${registered?`<p>${tr('保存后将同时改名项目文件夹和正式工作区文件。','Saving renames both the project folder and the workspace file.')}</p>`:''}
    <p id="project-rename-error" class="project-error" role="alert"></p>`,
   beforeClose:()=>!pending,
   actions:[{label:tr('取消','Cancel')},{label:tr('保存名称','Save name'),cls:'primary',fn:()=>{
    if(pending)return false;
    const name=input.value.trim();
    if(!name){feedback.textContent=tr('请输入项目名称。','Enter a project name.');input.focus();return false;}
    if(!registered&&name===previous)return true;
    pending=true;
    feedback.textContent='';
    const buttons=[...$('#dlgActions').querySelectorAll('button')];
    buttons.forEach(button=>button.disabled=true);
    input.readOnly=true;
    (async()=>{
     try{
      if(registered){
       await ensureBackend();
       await flushActive();
       const renamed=await request('/projects/rename','POST',{name,expectedName:registered,baseRevision:repositoryClient.revision});
       if(renamed.file!==repositoryFile){
        reopenWorkspace(renamed.file);
        return;
       }
       showProjectName(renamed.name);
      }else{
       if(PLAN.id!==planId||!state.architecture)throw Error(tr('当前项目已切换，请重新打开菜单。','The project changed. Reopen the menu.'));
       mutate(()=>{state.architecture={...state.architecture,draft:{...state.architecture.draft,name}};},{appearanceEdit:true});
       buildPlanList();
       if(window.FurnishRepository)await flushActive();
       else if(!await cache(store))throw Error(tr('名称已更新，但未能写入本机缓存。','Name updated, but local storage could not save it.'));
      }
      pending=false;closeDialog();
      toast(tr('项目名称已更新','Project name updated'));
     }catch(error){
      pending=false;input.readOnly=false;
      feedback.textContent=error.message;
      buttons.forEach(button=>button.disabled=false);
      input.focus();
     }
    })();
    return false;
   }}]
  });
  const input=$('#project-rename-name'),feedback=$('#project-rename-error');
  input.select();
  input.oninput=()=>{feedback.textContent='';};
  input.addEventListener('keydown',event=>{
   if(event.key!=='Enter'||event.isComposing)return;
   event.preventDefault();
   $('#dlgActions .primary').click();
  });
 }
 renameButton.onclick=renameCurrentProject;
 libraryButton.onclick=()=>{closeProjectMenu(true);openPlans();};
 function closeProjectMenu(restoreFocus=false){
  if(projectMenu.hidden)return;
  projectMenu.hidden=true;
  identity.setAttribute('aria-expanded','false');
  if(restoreFocus)identity.focus({preventScroll:true});
 }
 function showFolderOpenError(error){
  openDialog({title:tr('未能打开项目文件夹','Could not open project folder'),body:`
   <p class="project-error" role="alert">${esc(error.message)}</p>`,actions:[
    {label:tr('关闭','Close')},
    {label:tr('重新选择文件夹','Choose another folder'),cls:'primary',fn:()=>{
     closeDialog();
     void openProject();
     return false;
    }}
   ]});
 }
 function selectProject(project,onError){
  closeProjectMenu(true);
  let pending=true;
  openDialog({title:tr('切换项目','Switch project'),body:`<p role="status">${tr('正在保存当前修改并打开','Saving changes and opening')}「${esc(project.name)}」…</p>`,beforeClose:()=>!pending});
  switchProject(project.directory).catch(error=>{
   pending=false;
   if(onError){onError(error);return;}
   openDialog({title:tr('未能切换项目','Could not switch project'),body:`<p class="project-error" role="alert">${esc(error.message)}</p>`,actions:[{label:tr('关闭','Close')}]});
  });
 }
 async function toggleProjectMenu(){
  if(!projectMenu.hidden){closeProjectMenu();return;}
  const list=$('#registered-projects'),status=$('#registered-projects-status');
  const connected=!!window.FurnishRepository;
  projectMenu.hidden=false;
  identity.setAttribute('aria-expanded','true');
  list.replaceChildren();
  renameButton.textContent=tr('重命名项目','Rename project');
  renameButton.hidden=connected||!state.architecture;
  libraryButton.textContent=tr('户型库','Floor plans');
  libraryButton.hidden=connected;
  folderButton.hidden=!connected;
  $('#project-switcher-label').textContent=connected?tr('切换项目','Switch project'):tr('项目','Project');
  status.textContent=connected?tr('正在读取已登记项目…','Loading registered projects…'):'';
  if(!connected)return;
  try{
   const entries=await listProjects();
   if(projectMenu.hidden)return;
   renameButton.hidden=!activeProjectName&&!state.architecture;
   status.textContent=entries.length?'':tr('尚无已登记项目','No registered projects yet');
   for(const project of entries){
    const current=project.directory===repositoryDirectory;
    const button=document.createElement('button');
    button.type='button';button.className='btn project-switch-option';
    const label=document.createElement('span');label.textContent=project.name;button.append(label);
    button.title=project.directory;
    if(current){
     button.setAttribute('aria-current','true');button.disabled=true;
     const badge=document.createElement('small');badge.textContent=tr('当前','Current');button.append(badge);
    }else button.onclick=()=>selectProject(project);
    list.append(button);
   }
  }catch(error){if(!projectMenu.hidden)status.textContent=error.message;}
 }
 document.addEventListener('pointerdown',e=>{if(!switcher.contains(e.target))closeProjectMenu();});
 switcher.addEventListener('focusout',e=>{if(e.relatedTarget&&!switcher.contains(e.relatedTarget))closeProjectMenu();});
 switcher.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||projectMenu.hidden)return;
  e.preventDefault();e.stopPropagation();closeProjectMenu(true);
 });
 $('#project-folder-open').onclick=()=>{closeProjectMenu(true);void openProject();};
 let choosingProjectFolder=false;
 async function openProject(){
  const picker=window.FurnishProjectFolder;
  if(picker){
   if(choosingProjectFolder)return;
   choosingProjectFolder=true;
   try{
    const directory=await picker.choose(LANG);
    if(directory)selectProject({directory,name:directory.split(/[\\/]/).filter(Boolean).at(-1)||directory},showFolderOpenError);
   }catch(error){showFolderOpenError(error);}
   finally{choosingProjectFolder=false;}
   return;
  }
  let pending=false;
  openDialog({title:tr('打开项目文件夹','Open project folder'),body:`
   <label for="project-directory">${tr('项目文件夹路径','Project folder path')}</label>
   <div class="project-folder-field">
    <input id="project-directory" type="text" placeholder="${tr('输入或粘贴完整路径','Type or paste the full path')}" aria-describedby="project-directory-help" spellcheck="false">
   </div>
   <p id="project-directory-help">${tr('已有 Furnish 项目的文件夹须包含 project.json 和正式工作区文件。打开后，修改会保存在该文件夹。','Use an existing Furnish project folder containing project.json and its workspace file. Changes are saved in that folder.')}</p>
   <p id="project-open-status" role="status" class="project-error"></p>`,
   beforeClose:()=>!pending,actions:[{label:tr('取消','Cancel')},{label:tr('登记并打开','Register and open'),cls:'primary',fn:()=>{
   if(pending)return false;
   pending=true;status.textContent='';buttons.forEach(button=>button.disabled=true);
   switchProject(directory.value.trim()).catch(error=>{pending=false;status.textContent=error.message;buttons.forEach(button=>button.disabled=false);});
   return false;
  }}]});
  const directory=$('#project-directory'),status=$('#project-open-status');
  const buttons=[...$('#dlgActions').querySelectorAll('button')];
 }
 async function openStorage(){
  if(location.protocol==='file:'){toast('直接打开 HTML 时使用浏览器缓存。请导出备份；启动本地服务后可选择正式保存位置。');return;}
  try{
   const info=await request('/storage');
   openDialog({title:'保存位置与历史备份',wide:true,body:`<p>正式文件：<strong style="overflow-wrap:anywhere">${esc(info.file)}</strong></p><p>最后成功写入：${info.savedAt?esc(new Date(info.savedAt).toLocaleString()):'尚无正式文件'}</p><p>修改位置会复制正式文件、历史备份与恢复副本，原目录保留。目标有不同项目时停止迁移。</p><label>保存文件夹（完整路径）<input id="storage-directory" style="width:100%;box-sizing:border-box" value="${esc(info.directory)}"></label><p>自动保留${esc(info.retention)}。同盘历史用于找回旧版，请另行备份到其他磁盘。</p><p id="storage-feedback" role="status"></p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="storage-move">保存到此位置</button><button class="btn" id="storage-retry">重试文件保存</button></div><h3>自动历史备份</h3><p>恢复会替换整个工作区（含全部户型和命名方案），当前正式文件会先自动备份。</p><div id="storage-backups"></div>`,actions:[{label:'关闭'}]});
   const feedback=$('#storage-feedback');
   $('#storage-retry').onclick=async()=>{try{if(!repositoryClient?.retry)throw Error('请重启本地服务后刷新');await repositoryClient.retry();feedback.textContent='正式文件保存成功。';}catch(e){feedback.textContent=e.message;}};
   $('#storage-move').onclick=async()=>{
    const button=$('#storage-move');button.disabled=true;
    try{await flushActive();await request('/storage','POST',{directory:$('#storage-directory').value,baseRevision:repositoryClient.revision});location.reload();}
    catch(e){feedback.textContent='未能确认保存位置：'+e.message+'。请刷新核对，原目录保留。';button.disabled=false;}
   };
   const entries=await request('/backups'),host=$('#storage-backups');if(!host)return;
   if(!entries.length){host.textContent='首次修改正式文件后，上一版本会自动出现在这里。';return;}
   for(const entry of entries){
    const row=document.createElement('p');row.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap';const label=document.createElement('span');label.textContent=new Date(entry.savedAt).toLocaleString()+' · '+Math.ceil(entry.bytes/1024)+' KB';row.append(label);
    const get=document.createElement('button');get.className='btn';get.textContent='下载';get.onclick=async()=>{try{const value=await request('/backups/'+entry.id);download(entry.id,new Blob([value.raw],{type:'application/json'}));}catch(e){toast(e.message);}};row.append(get);
    const restore=document.createElement('button');restore.className='btn';restore.textContent='恢复此版本';restore.onclick=()=>openDialog({title:'恢复整个工作区',body:`<p>将恢复 ${esc(new Date(entry.savedAt).toLocaleString())} 的全部户型、命名方案及家具库。当前正式文件先保留历史备份；损坏文件另存原始副本。浏览器编辑也先保存恢复副本。</p><p id="storage-restore-error" role="alert"></p>`,actions:[{label:'取消'},{label:'确认恢复',cls:'primary',fn:()=>{const buttons=Array.from($('#dlgActions').querySelectorAll('button'));buttons.forEach(b=>b.disabled=true);(async()=>{try{if(!info.damagedRevision)await flushActive();await request('/recoveries','POST',{workspace:store});const restored=await request('/restore','POST',{id:entry.id,baseRevision:info.damagedRevision||repositoryClient.revision});store._repository=cacheReceipt(restored.revision,await fingerprint(store));store.updatedAt=Math.max(Date.now(),(store.updatedAt||0)+1);if(!await cache(store))throw Error('正式文件已恢复，但浏览器无法保存恢复标记。请先清理浏览器缓存再重新打开，避免旧编辑覆盖恢复结果。');location.reload();}catch(e){$('#storage-restore-error').textContent='恢复未完成：'+e.message;buttons.forEach(b=>b.disabled=false);}})();return false;}}]});row.append(restore);host.append(row);
   }
  }catch(e){toast('无法读取保存设置：'+e.message);}
 }
 async function initialize(){
  const loading=$('#repository-loading'),status=$('#repository-loading-status'),progress=loading.querySelector('progress');
  const browserOnly=location.protocol==='file:'||staticSite;
  progress.max=browserOnly?2:4;
  function stage(value,zh,en){
   progress.value=value;
   status.textContent=tr(zh,en);
  }
  async function showDrawing(zh='正在绘制当前方案…',en='Drawing the current design…'){
   stage(Math.max(progress.value,browserOnly?1:2),zh,en);
   // Let the browser show the stage before starting synchronous geometry work.
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  stage(0,'正在启动并读取本机缓存…','Starting and reading local cache…');
  const initialWork=state;
  let saved=null,renderedWork=null;
  function renderWorkspace(){
   if(renderedWork===state)return;
   if(state===initialWork)state.furniture=sanitizeFurn(state.furniture,state);
   buildDefs();buildCats();buildLib();renderAll({replan:true,fit:true});renderDesigns();buildPlanList();
   renderedWork=state;
  }
  try{
   try{saved=await window.FurnishStorage.ready;}catch{/* Use localStorage if IndexedDB is unavailable. */}
   window.FurnishStorage.releaseInitial?.();
   if(browserOnly){
    await showDrawing();
    if(C.workspaceVersions.includes(saved?.v)&&(saved.updatedAt||0)>(store.updatedAt||0))await restoreWorkspace(saved);
    else await globalThis.FurnishModelAssets?.discover(PLAN.id);
    await globalThis.FurnishModelAssets?.ready();
    return;
   }
   stage(1,'正在读取并校验正式文件…','Reading and validating the workspace…');
   let verified;
   repositoryClient=FurnishRepositoryStorage.create({request,writeWorkspace,fingerprint:async value=>{
    const hash=await fingerprint(value);
    if(value===saved)verified=hash;
    return hash;
   },ensureBackend,delay:60000,debounce:false,onChange:()=>syncSaved(),onAcknowledge:({revision})=>{if(storageWiping)return;store._repository=cacheReceipt(revision,revision);cache(store);}});
   let opening=false;
   try{opening=!!window.sessionStorage?.getItem(openingKey);}catch{/* Storage may be blocked. */}
   const candidates=opening?[]:[repositoryInitialCache,saved,...FurnishWorkspaceCache.candidates({read:key=>localStorage.getItem(key),key:STORE})];
   const next=await repositoryClient.initialize(candidates);
   if(opening)try{window.sessionStorage.removeItem(openingKey);}catch{/* Storage may be blocked. */}
   if(!next)await globalThis.FurnishModelAssets?.discover(PLAN.id);
   await showDrawing();
   if(next){
    await restoreWorkspace(next,{validated:repositoryClient.loadedValidatedFile});
    if(store.v>=7)store.v=Math.max(store.v,9);
    renderWorkspace();
    stage(3,'正在更新本机恢复缓存…','Updating local recovery cache…');
    // initialize() already checked the cache against the disk revision, including recovery/conflict handling.
    // Reuse only an unchanged, clean IndexedDB record. Never trust a receipt by itself.
    const {_repository,updatedAt,...body}=store;
    const {_repository:receipt,updatedAt:timestamp,...cachedBody}=saved||{};
    const identical=verified&&verified===receipt?.clean&&sameRecord(body,cachedBody);
    store._repository=cacheReceipt(repositoryClient.revision,identical?verified:await fingerprint(store));
    if(!identical||timestamp!==updatedAt||!sameRecord(receipt,store._repository))await cache(store);
   }
   else{renderWorkspace();store._repository=cacheReceipt(null);repositoryClient.schedule(store);}
   window.FurnishRepository={flush:async()=>{await autosave.flush();return repositoryClient.flush();},ensureBackend,openRecoveries,openStorage,projectName:()=>activeProjectName,
    availableProjectName:(date,directory)=>request('/projects/new?'+new URLSearchParams({date,...(directory?{directory}:{})})),
    async createProject(input){
     await ensureBackend();
     await flushActive();
     const created=await request('/projects/create','POST',{...input,baseRevision:repositoryClient.revision});
     reopenWorkspace(created.file);
    },
    caseHistory:(planId,caseId,id)=>request('/case-history/'+[planId,caseId,...(id?[id]:[])].map(encodeURIComponent).join('/')),
    async saveCaseVersion(planId,caseId){
     await autosave.flush();await repositoryClient.flush();
     return request('/case-history/'+[planId,caseId].map(encodeURIComponent).join('/'),'POST',{baseRevision:repositoryClient.revision});
    }};
   listProjects().catch(()=>{});
  }catch(e){
   await showDrawing('正在打开可用的本机方案…','Opening the available local design…');
   // Do not mark a disconnected file store as saved, or overwrite any cache.
   if(C.workspaceVersions.includes(saved?.v)&&(saved.updatedAt||0)>(store.updatedAt||0))try{await restoreWorkspace(saved);}catch{/* Leave invalid data untouched for manual recovery. */}
   const message='本地正式文件未能加载，已暂停文件保存。可在“保存位置与历史备份”恢复版本，或重启 start-furnish.cmd 后刷新：'+e.message;
   repositoryClient={status:{mode:'error',message},schedule(){},get pending(){return false;},stop(){}};toast(message);
  }finally{saved=null;renderWorkspace();$('#save-now').onclick=()=>saveNow();if(!staticSite){const settings=document.createElement('button');settings.className='btn';settings.id='storage-settings';settings.textContent='保存位置与历史备份';settings.onclick=()=>{$('#fileMenu').open=false;openStorage();};$('#file-storage-actions').append(settings);}if(!browserOnly){const button=document.createElement('button');button.className='btn';button.id='repository-recovery';button.textContent='本机恢复副本';button.onclick=()=>{$('#fileMenu').open=false;openRecoveries();};$('#file-recovery-actions').append(button);}repositoryBooting=false;repositoryResume();progress.value=progress.max;loading.remove();syncSaved();renderDesignBar();

  }
 }
 let cachedUnload=null;
 window.FurnishDesktopUnload={
  async prepare(){
   if(storageWiping)return {mode:'busy',message:'正在清除本机数据，请等待操作完成。'};
   document.activeElement?.blur();
   autosave.flush();
   if(repositoryClient?.pending){
    try{await repositoryClient.flush();}catch{/* Use the repository's concrete failure message. */}
   }
   if(repositoryClient?.pending)return repositoryClient.status;
   return {mode:'ready'};
  },
  async preserve(deadline){
   if(storageWiping||repositoryBooting)return;
   autosave.flush();
   if(!repositoryClient?.pending)return {mode:'ready'};
   const workspace=store,updatedAt=store.updatedAt;
   if(await cache(workspace)&&Date.now()<deadline&&store===workspace&&store.updatedAt===updatedAt){
    cachedUnload={workspace,updatedAt,until:Date.now()+2000};
    return {mode:'ready'};
   }
  }
 };
 addEventListener('beforeunload',e=>{
  const cached=cachedUnload;cachedUnload=null;
  if(!repositoryClient?.pending)return;
  if(cached?.workspace===store&&cached.updatedAt===store.updatedAt&&Date.now()<cached.until)return;
  repositoryClient.flush().catch(()=>{});e.preventDefault();e.returnValue='';
 });
 initialize();
})();
