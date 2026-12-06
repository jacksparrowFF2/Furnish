// The current work slot remains the active canvas; every save mirrors only its selected design.
function switchDesign(id,{throwOnError=false}={}){
  if(repositoryBooting)return;
  const d=store.designs.find(d=>d.id===id&&d.planId===PLAN.id);
  if(!d||!d.editable||FurnishDesign.activeDesign(store,PLAN.id)?.id===id)return;
  if(ui.mA||typeof drag!=='undefined'&&drag)return toast(tr('请先结束当前绘制或拖动','Finish the current drawing or drag first'));
  try{
    const next=fixWork(JSON.parse(JSON.stringify(d.work)),PLAN);
    if(state.architecture)next.architecture=FurnishProject.protectOriginal(state.architecture,next.architecture);
    FurnishProject.validatePlanWork(PLAN,next);
    // Keep the outgoing design independent, then persist both works and the
    // new binding together instead of serializing the whole workspace twice.
    if(!FurnishDesign.activeDesign(store,PLAN.id))FurnishDesign.preserveCurrentDesign(store,PLAN.id,fixWork(JSON.parse(snap()),PLAN));
    FurnishDesign.saveActiveDesign(store,PLAN.id,state);
    snapshot(true,state,'切换方案前');
    (store.activeDesigns||={})[PLAN.id]=id;state=next;
    undoStack.length=redoStack.length=0;ui.sel=null;ui.mA=null;ui.mCur=null;hoverRoom='';
    renderDesignBar();
    save();renderAll({replan:true});renderHist();$('#fileMenu').open=false;
    const index=editableDesignRows().findIndex(row=>row.id===id);
    const label=designDisplayName(d.name,index);
    toast(tr(`已切换到「${label}」`,`Switched to "${label}"`));
    return true;
  }catch(e){if(throwOnError)throw e;toast(e.message);}
}
function editableDesignRows(){
  return store.designs.filter(d=>d.planId===PLAN.id&&d.editable===true);
}
function designDisplayName(name,index){
  const number=index+1;
  const savedNumber=/(^|[·・]\s*)(方案\s*|Design\s+)\d+(?=$|[\s·・:：-])/i;
  if(savedNumber.test(name))return name.replace(savedNumber,(_,prefix,tag)=>prefix+(/方案/.test(tag)?`方案${number}`:`Design ${number}`));
  return tr(`方案${number} · ${name}`,`Design ${number} · ${name}`);
}
function renderDesignBar(){
  const host=$('#design-picker');
  const active=FurnishDesign.activeDesign(store,PLAN.id),rows=editableDesignRows();
  // Preserve the native select while its popup closes (notably on macOS).
  // The active value changes independently from the list of choices.
  const key=JSON.stringify([PLAN.id,!!active,rows.map(d=>[d.id,d.name]),LANG,repositoryBooting]);
  const select=host.querySelector('#design-select');if(select)select.value=active?.id||'';
  if(host.dataset.renderKey===key)return;host.dataset.renderKey=key;
  const count=tr(`总方案数 ${rows.length}`,`Total designs ${rows.length}`);
  host.innerHTML=`<span>${count}</span><select id="design-select" aria-label="${tr('切换方案','Switch design')}" ${repositoryBooting?'disabled':''}>${!active?`<option value="">${tr('当前布置','Current layout')}</option>`:''}${rows.map((d,index)=>`<option value="${esc(d.id)}" ${d.id===active?.id?'selected':''}>${esc(designDisplayName(d.name,index))}</option>`).join('')}</select>`;
  $('#design-select').onchange=e=>{const id=e.target.value;try{if(id)switchDesign(id);}finally{renderDesignBar();}};
  document.querySelectorAll('[data-design-command]').forEach(b=>b.disabled=repositoryBooting);
}
/* Classic declarations; initialize storage and browser handlers after app state exists. */
function renderDesigns(){renderDesignBar();renderHist();}
function restoreDesignHistory(id){
  const d=store.designs.find(d=>d.id===id&&d.planId===PLAN.id&&d.editable!==true);
  if(!d)return;
  try{
    const next=fixWork(JSON.parse(JSON.stringify(d.work)),PLAN);
    if(state.architecture)next.architecture=FurnishProject.protectOriginal(state.architecture,next.architecture);
    FurnishProject.validatePlanWork(PLAN,next);
    snapshot(true,state,'恢复历史记录前');const before=snap();state=next;ui.sel=null;commit(before);renderAll();
    toast(tr('已恢复历史记录，可撤销','History restored; undo available'));
  }catch(e){toast(e.message);}
}
function snapshot(force,data=state,reason='自动快照',planId=PLAN.id,{owned=false,caseId=FurnishDesign.activeDesign(store,planId)?.id}={}){
  if(storageWiping)return;
  const now=Date.now(),scope=JSON.stringify([planId,caseId??null]);
  if(!force&&now-(lastSnapshots.get(scope)||0)<30000)return;
  lastSnapshots.set(scope,now);
  hist=FurnishProject.recoveryEntry(hist,planId,data,reason,now,{owned,caseId});
  const saved=persistHistory();
  renderHist();
  return saved;
}
function renderHist(){
  const button=$('#recoveryPoints');if(!button)return;
  button.textContent=tr('版本历史','Version history');
}

const HIST_KEY='huxing-history';
const lastSnapshots=new Map();
let hist=[],historySaveErr=false,historyPersistence,shareCodec,shareLoader;
function persistHistory(){return historyPersistence.persist(hist);}
function prepareSharedWork(work,id){
  if(work.plan&&work.plan!==id)throw Error('Shared plan identity mismatch');
  const plan=PLANS.find(p=>p.id===id)||(work.architecture?FurnishDraft.build(work.architecture.draft):null);
  if(!plan||plan.id!==id)throw Error('Unknown shared plan');
  return {plan,work:workRules.prepareShared(work,plan,store.work[id]?.architecture)};
}
function applySharedWork({plan,work}){
  const before=PLAN.id===plan.id?snap():null;
  snapshot(true,state,'加载分享前');
  if(PLAN.id!==plan.id&&store.work[plan.id])snapshot(true,store.work[plan.id],'加载分享前',plan.id);
  registerCustomWork(work);
  PLAN=PLANS.find(p=>p.id===plan.id);applyPlanData();store.planId=plan.id;
  if(store.activeDesigns)delete store.activeDesigns[plan.id];
  state=work;store.work[plan.id]=state;save();
  if(before)commit(before);else undoStack.length=redoStack.length=0;
  ui.sel=null;
  buildDefs();buildLib();renderOpenings();renderDims();fitView();renderAll();buildPlanList();renderDesigns();
  window.View3D?.replan();
  history.replaceState(null,'',location.pathname+location.search);
  toast(tr('已载入分享的方案','Shared design loaded'));
}
function initializeHistorySharing(){
  hist=FurnishRecoveryStorage.readCache(()=>localStorage.getItem(HIST_KEY));
  historyPersistence=FurnishRecoveryStorage.create({
    writeCache:json=>localStorage.setItem(HIST_KEY,json),writeStore:(entries,json)=>window.FurnishStorage.writeHistory(entries,json),
    isCurrent:entries=>!storageWiping&&hist===entries,onChange:error=>historySaveErr=error,
  });
  window.FurnishStorage?.historyReady.then(saved=>{
    if(storageWiping)return;hist=FurnishRecoveryStorage.merge(hist,saved);renderHist();
  }).catch(()=>{});
  shareCodec=FurnishShare.create();
  shareLoader=FurnishShare.createLoader({decode:shareCodec.decode,prepare:prepareSharedWork,apply:applySharedWork,
    onError:()=>toast(tr('分享链接无效','Invalid share link'))});
  $('#shareLink').onclick=async()=>{
    if(state.architecture||FurnishWallFinish.has(state)||FurnishFloorFinish.has(state)||FurnishWallTiling.has(state)||state.ceilings)return toast(tr('自定义户型或含墙面饰面、吊顶的方案请导出项目 JSON 分享','Export a project JSON to share custom plans or wall finishes'));
    const id=PLAN.id,json=JSON.stringify(state);
    const v=await shareCodec.encode(json),url=location.href.split('#')[0]+'#p='+id+'&v='+v;
    try{await navigator.clipboard.writeText(url);toast(tr('分享链接已复制，发给客户打开即可还原','Share link copied'));}
    catch(e){prompt(tr('复制分享链接：','Copy share link:'),url);}
    $('#fileMenu').open=false;snapshot(true,JSON.parse(json),'分享方案',id);
  };
  addEventListener('hashchange',()=>repositoryReady.then(()=>shareLoader.load(location.hash)));
  repositoryReady.then(()=>shareLoader.load(location.hash));
}
