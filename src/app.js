/* ======================= 多语言（中文 / English，默认中文） ======================= */
const LANG_KEY = 'huxing-lang';
const LANGS = ['zh', 'zht', 'en'];             // 简体 / 繁體（台湾用字）/ English
let LANG = (() => { try { const l = localStorage.getItem(LANG_KEY); return LANGS.includes(l) ? l : 'zh'; } catch(e) { return 'zh'; } })();
const NAMES_EN = FurnishI18n.namesEn;
const tr = (zh,en) => FurnishI18n.translate(LANG,zh,en);
const nm = text => FurnishI18n.name(LANG,text);
// 静态文案：元素上写 data-en / data-en-title，中文原文首次切换时存进 dataset
function shortcutLabel(text){
  return /Mac|iPhone|iPad/.test(globalThis.navigator?.platform||'')?
    text.replace(/\bCtrl\b[+ ]?/g,'⌘').replace(/\bShift\b\+?/g,'⇧').replace(/\bAlt\b\+?/g,'⌥'):text;
}
function applyStaticLang(){
  document.documentElement.lang = {zh:'zh-CN', zht:'zh-TW', en:'en'}[LANG];
  document.title = tr('户型装修设计', 'Floor Plan Designer');
  document.querySelectorAll('[data-en]').forEach(el => { el.dataset.zh ??= el.textContent; el.textContent = tr(el.dataset.zh, el.dataset.en); });
  document.querySelectorAll('[data-en-title]').forEach(el => { el.dataset.zhTitle ??= el.title; el.title = tr(el.dataset.zhTitle, el.dataset.enTitle); });
  document.querySelectorAll('[data-en-aria]').forEach(el => { el.dataset.zhAria ??= el.getAttribute('aria-label'); el.setAttribute('aria-label', tr(el.dataset.zhAria, el.dataset.enAria)); });
  document.querySelectorAll('[data-en-placeholder]').forEach(el => { el.dataset.zhPh ??= el.placeholder; el.placeholder = tr(el.dataset.zhPh, el.dataset.enPlaceholder); });
  for(const kbd of document.querySelectorAll('header kbd,footer kbd'))kbd.textContent=shortcutLabel(kbd.textContent);
  for(const b of document.querySelectorAll('header [title],footer [title],.canvas-rail [title]')){
    b.title=shortcutLabel(b.title);
    if(b.hasAttribute('aria-label'))b.setAttribute('aria-label',shortcutLabel(b.getAttribute('aria-label')));
  }
  document.querySelectorAll('#langSel [data-lang]').forEach(b => { const on = b.dataset.lang === LANG; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}

const PLANS = FurnishPlans;
let WALLS, WINS, DOORS, SLIDES, ROOMS, BOUNDS, PLAN;
const {materials:MATS,library:LIB,typePrices:TYPE_PRICE} = FurnishCatalogData;
// 自定义家具保存在本机（store.custom），在家具库中显示为「我的家具」分类；条目多带 [6]=高度 mm、[7]=自定义 id
const CUSTOM_CAT = '我的家具';
const browseLIB = FurnishCatalogData.browseLibrary();
const publicLIB = FurnishCatalogData.browseLibrary(globalThis.FurnishPublicCatalog);
function libAll(){
  const library=window.FurnishModelAssets?.hasProject()?browseLIB:publicLIB;
  return store.custom?.length
    ? [...library,{cat:CUSTOM_CAT,items:store.custom.map(c=>[c.cabinet?.version===2?'cabinet':c.shape==='round'?'customround':'custom',c.name,c.w,c.d,c.color,c.price,c.h,c.id])}]
    : library;
}
const typeColor = t => { for (const c of LIB) for (const i of c.items) if (i[0]===t) return i[4]; return '#d9d2c5'; };
const libItem = f => { if(['custom','customround'].includes(f.type)){const c=FurnishDesign.catalogSource(f,store.custom||[]);return c?[c.shape==='round'?'customround':'custom',c.name,c.w,c.d,c.color,c.price,c.h,c.id]:null;} return FurnishCatalogData.findItem(f.type,f.name); };
// 手动单价优先，其次为归档的对应规格，其余沿用原参考价。
const priceOf = (f,archive=FurnishProject.archivedFurniturePrice(f)) =>
  f.price ?? (archive?archive.priceFen/100:undefined) ?? (!FurnishProducts.legacyCurtain(f)?FurnishProducts.curtainFabricEstimate(f)?.amount:undefined) ?? f.referencePrice ?? (FurnishProducts.vesselSink(f)?0:libItem(f)?.[5] ?? TYPE_PRICE[f.type]) ?? 0;

let _n = 1;
const uid = () => 'f' + Date.now().toString(36) + (_n++);
// 文字标注配色：[底色, 字色]
const NOTE_COLORS = {accent:['#ef5a24','#fff'], teal:['#0e8f83','#fff'], ink:['#2a2622','#fff'], paper:['#fffaf0','#2a2622']};
const F = (type,name,cx,cy,w,d,rot=0,color) => ({id:uid(),type,name,cx,cy,w,d,rot,color:color||typeColor(type)});

/* ======================= 存储 v2：每个户型独立工作槽 + 多命名方案 ======================= */
const workRules = FurnishWork.create({
  makeId:uid, colorFor:typeColor, materials:MATS,
});
const {fresh:freshWork,restore:fixWork,restoreFurniture:sanitizeFurn}=workRules;
let STORE = 'huxing-design-v128';
let store = FurnishWorkspaceCache.load({read:key=>localStorage.getItem(key), firstPlan:PLANS[0], restore:fixWork, key:STORE});
// Preserve the actual cache before startup normalization adds defaults.
STORE='huxing-design-v'+(store.v>=3?store.v:2);
const repositoryInitialCache=JSON.parse(JSON.stringify(store));
let repositoryClient=null,repositoryBooting=true,repositoryResume;
const repositoryReady=new Promise(resolve=>repositoryResume=resolve);
// Validate and rebuild user plans; never trust serialized rendering geometry.
store.customPlans = (Array.isArray(store.customPlans) ? store.customPlans : []).filter(d => {
  try { const draft = store.work[d.id]?.architecture?.draft || d; const p = FurnishDraft.build(draft); if (p.id !== d.id || PLANS.some(q => q.id === p.id)) return false; PLANS.push(p); return true; }
  catch(e) { console.warn('Skipped invalid custom plan', e.message); return false; }
});
let customArchDraft = null, customArchPlanId = '';
function syncCustomArchitecture({replan=true}={}){
  if (!state.architecture) return;
  const draft=state.architecture.draft;
  if(PLAN.id===customArchPlanId){
    if(draft===customArchDraft)return;
    // Undo and redo clone the work, including drafts for unchanged architecture.
    if(JSON.stringify(draft)===JSON.stringify(customArchDraft)){customArchDraft=draft;return;}
  }
  const p = FurnishDraft.build(draft);
  if (p.id !== PLAN.id) throw new Error('Custom plan identity mismatch');
  Object.assign(PLAN, p); applyPlanData();
  if(ui.sel?.kind==='room'&&!ROOMS.some(r=>r.id===ui.sel.id))ui.sel=null;
  const hiddenParents=(state.architecture.draft.zones||[]).map(z=>z.parent).filter(id=>!p.rooms.some(r=>r.id===id)&&state.rooms[id]);
  state.rooms = Object.fromEntries([...hiddenParents.map(id=>[id,state.rooms[id]]),...p.rooms.map(r => [r.id, state.rooms[r.id] || {name:r.name, mat:r.mat}])]);
  customArchDraft = state.architecture.draft; customArchPlanId = PLAN.id;
  renderOpenings(); renderDims(); if(replan)window.View3D?.replan();
}
function registerCustomWork(work){
  if (!work.architecture) return;
  const p = FurnishDraft.build(work.architecture.draft);
  if (work.plan && work.plan !== p.id) throw new Error('Custom plan identity mismatch');
  work.architecture = FurnishProject.architecture({...work.architecture,draft:p.customDraft}); work.plan = p.id;
  if (!PLANS.some(q => q.id === p.id)) {
    PLANS.push(p); store.customPlans.push(p.customDraft);
  }
}

/* ======================= 主题（2D 画布调色板；外壳颜色见 CSS 变量） ======================= */
const PAL_LIGHT = {
  paper:'#f5f2ea', grid1:'#e6dfd2', grid2:'#d6ccba',
  wallB:'#26241f', wallE:'#8f897d', wallN:'#a7a195', wallLow:'#e9e3d8', wallLowLine:'#8f897d',
  sill:'#e2dacb', sillLine:'#b9b0a0', winFill:'#f7fbfd', winLine:'#4f7394',
  ink:'#3d3a34', text:'#4a443c', dim:'#7d7160', label:'#2b2824', labelSub:'#7d7366', halo:'#fbf9f4',
  demFill:'rgba(198,91,58,.12)', leaf:'#fff',
};
const PAL_DARK = {
  paper:'#121110', grid1:'#1f1c18', grid2:'#2b2722',
  wallB:'#e8e0d0', wallE:'#59534a', wallN:'#6d665b', wallLow:'#3d382f', wallLowLine:'#8f897d',
  sill:'#3d382f', sillLine:'#7a7264', winFill:'#2a3138', winLine:'#5b7d96',
  ink:'#cfc6b6', text:'#d8d0c0', dim:'#9b9183', label:'#efe8dc', labelSub:'#9b9183', halo:'#121110',
  demFill:'rgba(198,91,58,.2)', leaf:'#3a352d',
};
let PAL = PAL_LIGHT;

const PX_MM = 25.4 / 96;                       // 1 CSS px = 0.2646 mm
const COARSE = matchMedia('(pointer:coarse)').matches;   // iPad / 手机等触屏为主的设备
const TAP = COARSE ? 9 : 4;                    // 手指按下后移动超过该像素才算拖动
const narrow = () => matchMedia('(max-width:1100px)').matches;
const $ = s => document.querySelector(s);
const ico = (n, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const svg = $('#plan');


/* ======================= 状态 / 历史 / 存储 ======================= */
PLAN = PLANS.find(p => p.id === store.planId) || PLANS[0];
applyPlanData();
let state = store.work[PLAN.id] || (store.work[PLAN.id] = freshWork(PLAN));
state.open = state.open || {};   // 旧版本存档补默认字段
const ui = {tool:'select', sel:null, mA:null, mCur:null, guides:null, marq:null, ptr:null, tab:'overview',
  layers:{dims:true, labels:true, furn:true, notes:true, grid:false, bearing:false, wallSnap:true, guides:true, sceneDragSnap:true, sceneDragCollision:true, floorSteps:false, clear:true, collide:true, directions:true}, grid:10};
// 图层与编辑辅助设置跨会话记住
const UI_KEY = 'huxing-ui';
ui.planMode='furniture';
ui.ceilingMode='ghost';
try { const u = JSON.parse(localStorage.getItem(UI_KEY)) || {};
  if (['furniture','ceiling','electrical','lighting'].includes(u.planMode)) ui.planMode=u.planMode;
  if (['solid','ghost','hidden'].includes(u.ceilingMode)) ui.ceilingMode=u.ceilingMode;
  Object.keys(ui.layers).forEach(k => { if (typeof u.layers?.[k] === 'boolean') ui.layers[k] = u.layers[k]; });
  if ([1, 10, 50, 100].includes(u.grid)) ui.grid = u.grid;
  if (['overview', 'list', 'quote'].includes(u.tab)) ui.tab = u.tab;
} catch(e) {}
const saveUI = () => { try { localStorage.setItem(UI_KEY, JSON.stringify({layers:ui.layers, grid:ui.grid, tab:ui.tab, planMode:ui.planMode, ceilingMode:ui.ceilingMode})); } catch(e) {} };
let view = {x0:0, y0:0, s:.06};
const undoStack = [], redoStack = [];

// 自动保存：存储空间不足时先清掉历史快照再试；仍失败则明确提示（以前静默失败，刷新后布置会「消失」）
let saveErr = false, savedAt = store.updatedAt||0, storageWiping = false, savePending=false;
const autosave = FurnishAutosave.create({
  writeCache: json => window.FurnishStorage.writeQuick(STORE,json,{skipLarge:!!repositoryClient?.flush}),
  dropHistoryCache: () => localStorage.removeItem('huxing-history'),
  writeStore: (value,json) => {repositoryClient?.schedule(value,json);return window.FurnishStorage.writeSerialized(json,{coalesce:true});},
  isCurrent: (value, version) => !storageWiping && store === value && store.updatedAt === version,
  onChange: status => { saveErr=status.error; savePending=status.pending; savedAt=status.savedAt; syncSaved(); },
  onFailure: () => {if(!repositoryClient)toast(tr('自动保存失败，请立即导出项目文件备份。','Autosave failed; export a project file now.'));},
});
function save({defer=false,furnitureId,syncCanvas=true}={}){
  if(storageWiping)return;
  if(repositoryBooting)return;
  store.updatedAt=Math.max(Date.now(),(store.updatedAt||0)+1);
  if(syncCanvas){
    store.work[PLAN.id] = state;
    FurnishDesign.saveActiveDesign(store,PLAN.id,state,undefined,{furnitureId});
  }
  const requiredVersion=FurnishProject.formatVersion([...Object.values(store.work),...store.designs.map(d=>d.work)],store.custom);
  store.v=Math.max(store.v>=7?Math.max(9,store.v):store.v,requiredVersion,2);STORE='huxing-design-v'+store.v;
  autosave.save(store,{defer});
}
addEventListener('beforeunload',()=>autosave.flush());
addEventListener('pagehide',()=>autosave.flush());
document.addEventListener('visibilitychange',()=>{if(document.hidden)autosave.flush();});
function syncSaved(){
  const el = $('#saved'); if (!el) return;
  if(repositoryClient){
    const status=repositoryClient.status,s=savePending&&!savedAt&&['saved','ready'].includes(status.mode)?{...status,mode:'dirty'}:status,time=s.lastSavedAt?new Date(s.lastSavedAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'';
    el.textContent=s.mode==='updating'?'后台更新中 · 编辑已保留':s.mode==='dirty'?'未保存 · Ctrl+S':s.mode==='pending'?'正在保存…':s.mode==='saved'?'已保存'+(time?' '+time:' · 本地文件'):s.mode==='ready'?'等待编辑 · Ctrl+S':s.mode==='loading'?'正在读取正式文件…':s.mode==='conflict'?'保存冲突 · 查看详情':'保存失败 · Ctrl+S 重试';
    el.textContent=shortcutLabel(el.textContent);
    el.title=s.message+shortcutLabel('\nCtrl+S 立即保存；未保存修改最迟 1 分钟自动保存。');el.dataset.mode=s.mode;el.classList.toggle('dirty',s.mode==='dirty');el.classList.toggle('err',['conflict','error'].includes(s.mode));
    const note=$('#file-save-status');if(note){note.textContent=el.title;note.style.cssText='white-space:pre-line;overflow-wrap:anywhere';const heading=$('#file-save-summary');if(heading){heading.textContent=el.textContent;heading.classList.toggle('err',['conflict','error'].includes(s.mode));}}return;
  }
  const status=$('#file-save-status');if(status)status.textContent=savePending?tr('正在保存到本机…','Saving locally…'):saveErr?tr('本机保存失败，请备份项目文件','Local save failed; back up the project'):savedAt?tr('本机已自动保存；项目备份可在其他浏览器继续编辑','Saved locally; a project backup can be edited in another browser'):tr('本机自动保存已启用','Local autosave enabled');
  const heading=$('#file-save-summary');if(heading){heading.textContent=savePending?tr('正在保存…','Saving…'):saveErr?tr('本机保存失败','Local save failed'):tr('本机自动保存','Local autosave');heading.classList.toggle('err',!!saveErr);}
  el.title=state.architecture?.phase==='survey'?tr('已保存录入数据，原始结构尚未确认锁定。','Survey saved; original structure is not confirmed.'):tr('已保存当前方案；原始基线由结构确认单独保护。','Design saved; original baseline is separately protected.');
  if(savePending)el.title=tr('正在写入本地项目存储。','Writing the local project save.');else if(saveErr)el.title=tr('自动保存未完成，请导出项目文件备份。','Autosave failed; export a project backup.');
  el.classList.toggle('err', saveErr&&!savePending);
  el.innerHTML = savePending ? tr('正在保存…','Saving…') : saveErr ? ico('warn') + tr('未保存', 'Not saved')
    : !savedAt ? tr('自动保存已启用','Autosave enabled') : ico('check') + tr('已自动保存 ', 'Saved ') + new Date(savedAt).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
}
let manualSaveTask=null;
function saveNow(){
  if(repositoryBooting||storageWiping){toast(tr('保存尚未就绪，请稍候。','Saving is not ready yet.'));return Promise.resolve(false);}
  if(manualSaveTask)return manualSaveTask;
  manualSaveTask=(async()=>{
    try{
      const draftNotice=!$('#dlg').hidden?'；编辑窗口中的草稿需先应用':'';
      const cacheWrite=autosave.save(store);
      if(repositoryClient){
        if(!repositoryClient.flush)throw Error(repositoryClient.status.message);
        if(repositoryClient.status.mode==='error'&&repositoryClient.retry)await repositoryClient.retry();else await repositoryClient.flush();
        if(repositoryClient.blocked||repositoryClient.pending)throw Error(repositoryClient.status.message);
        syncSaved();toast('已保存到本地文件 '+new Date(repositoryClient.status.lastSavedAt||Date.now()).toLocaleTimeString()+draftNotice);
      }else{
        const cached=await cacheWrite;
        if(!cached.cached&&!cached.durable)throw Error('本机恢复缓存保存失败，请导出项目备份');
        syncSaved();toast(tr('已保存到本浏览器。可导出项目文件备份。','Saved in this browser. Export the project to keep a backup.'));
      }
      return true;
    }catch(e){syncSaved();toast('保存未完成：'+e.message);return false;}
    finally{manualSaveTask=null;}
  })();
  return manualSaveTask;
}

const snap = () => JSON.stringify(state);
function normalizeFurnitureEdit(work,previous,{furnitureEdit=false}={}){
  FurnishDesign.normalizeInventoryArrays(work.furniture);
  const fitted=FurnishDesign.fitGroupedBedding(work.furniture,previous.furniture,furnitureLocked);
  const onlyFinishEdit=!furnitureEdit&&finishChange({...previous},{...work});
  function finishChange(previous,work){
    // None of the finish rules remove furniture or confirmations. Compare them
    // once and preserve their key positions without cloning their payloads in every rule.
    for(const key of ['furniture','spaceIgnored']){
      if(JSON.stringify(previous[key])!==JSON.stringify(work[key]))return false;
      if(previous[key]!==undefined)previous[key]=work[key]=null;
    }
    return (globalThis.FurnishLayers?.onlyChange(previous,work)
      ||globalThis.FurnishTileEditor?.onlyChange(previous,work)
      ||globalThis.FurnishTilePresets?.onlyChange(previous,work)
      ||globalThis.FurnishTileGrout?.onlyChange(previous,work)
      ||(previous.furnitureDatum!==work.furnitureDatum&&FurnishFloorFinish.onlyChange(previous,work))
      ||((previous.wallFinishes||work.wallFinishes)&&FurnishWallFinish.onlyFinishChange(previous,work))
      ||((previous.floorFinishes||work.floorFinishes)&&FurnishFloorFinish.onlyChange(previous,work))
      ||((previous.wallTiling||work.wallTiling)&&FurnishWallTiling.onlyChange(previous,work))
      ||((previous.ceilings||work.ceilings)&&FurnishCeiling.onlyChange(previous,work)));
  }
  if(!onlyFinishEdit){
    if(work.furniture.some(f=>f.kitchen?.autoAvoid))FurnishKitchen.normalizeObstacles(work.furniture,FurnishProject.effectivePlan(PLAN,work));
    FurnishKitchen.normalize(work.furniture,previous.furniture);
    FurnishDesign.normalizeLaundryStacks(work.furniture,previous.furniture);
  }
  if(work.furniture.some(f=>Array.isArray(f.cabinet?.columns)&&f.cabinet.columns.some(col=>col?.pegboardHatch?.mode==='auto'))){
    FurnishCabinet.normalizePegboardHatches(work.furniture,FurnishProject.effectivePlan(PLAN,work),{editable:f=>!furnitureLocked(f)});
  }
  return fitted;
}
// Keep large history entries independently restorable, sharing equal serialized fields
// with the adjacent entry. No references to live objects or chains of dependent deltas.
function historyFrame(json,neighbor,data){
  if(json!==null&&json.length<1024*1024)return json;
  const fields=new Map();
  function share(value,prior){
    const text=JSON.stringify(value);
    return prior===text?prior:text;
  }
  for(const [key,value] of Object.entries(data??JSON.parse(json))){
    if(value===undefined)continue; // Omitted by the JSON workspace format.
    const prior=neighbor?.fields?.get(key);
    // An imported OBJ can be much larger than all the edited furniture combined.
    fields.set(key,key==='furniture'&&Array.isArray(value)
      ?value.map((item,i)=>share(item,Array.isArray(prior)?prior[i]:null))
      :share(value,prior));
  }
  return {fields};
}
function readFrame(frame){
  if(typeof frame==='string')return JSON.parse(frame);
  return Object.fromEntries(Array.from(frame.fields,([key,text])=>[key,Array.isArray(text)?text.map(item=>JSON.parse(item)):JSON.parse(text)]));
}
function commit(before,checkLayers=false,{sceneFirst=false,furnitureId,furnitureEdit=furnitureId!==undefined,appearanceEdit=false,preservePanelPosition=false,previous=JSON.parse(before)}={}){
  try{
    if(globalThis.FurnishElectricalUI?.active()){
      const adjusted=!preservePanelPosition&&FurnishElectrical.normalizePanelGaps(previous,state,()=>FurnishProject.effectivePlan(PLAN,state),{locked:FurnishElectricalUI.physicalLocked});
      if(adjusted)furnitureId=undefined;
    }else if(!appearanceEdit&&normalizeFurnitureEdit(state,previous,{furnitureEdit}))furnitureId=undefined;
    FurnishElectrical.supplyParents(state.furniture);
    globalThis.FurnishElectricalUI?.assertEditable(previous,state);
    if(checkLayers)FurnishLayers.assertEditable(previous,state);
  }catch(e){
    state=previous;
    store.work[PLAN.id]=state;
    renderAll();
    throw e;
  }
  undoStack.push(historyFrame(before,undoStack.at(-1),previous));
  if(undoStack.length>150)undoStack.shift();
  redoStack.length=0;
  save({defer:sceneFirst,furnitureId});
  snapshot(false,previous,'编辑前',undefined,{owned:true});
}
function mutate(fn,{sceneFirst=false,furnitureId,appearanceEdit=false,preservePanelPosition=false}={}){
  // Focused changes compare just one record. Materialize the serialized
  // undo fields once in historyFrame instead of stringifying the whole
  // scene and immediately parsing it before the edit.
  const focused=sceneFirst&&furnitureId!==undefined&&typeof structuredClone==='function';
  const before=focused?null:snap(),previous=focused?structuredClone(state):JSON.parse(before);
  try{
    fn();
    globalThis.FurnishElectricalUI?.assertEditable(previous,state);
    FurnishLayers.assertEditable(previous,state);
  }catch(e){state=previous;renderAll();throw e;}
  // A caller supplying furnitureId edits only that record before normalization.
  const unchanged=furnitureId===undefined?snap()===before
    :JSON.stringify(getF(furnitureId))===JSON.stringify(previous.furniture.find(f=>f.id===furnitureId));
  if(unchanged)return;
  commit(before,true,{sceneFirst,furnitureId,appearanceEdit,preservePanelPosition,previous});
  renderAll({sceneFirst});
}
function moveHistory(from,to,message){
  const target=readFrame(from.at(-1));
  try{globalThis.FurnishElectricalUI?.assertEditable(state,target);}catch(e){return toast(message);}
  to.push(historyFrame(snap(),to.at(-1)||from.at(-1)));
  from.pop();
  state=target;
  syncCutClipboard();validateSel();save();renderAll();
}
function undo(){
  if(globalThis.FurnishTaskNavigation?.canLeaveDraft()===false)return;
  if(!undoStack.length)return toast(tr('没有可撤销的操作', 'Nothing to undo'));
  moveHistory(undoStack,redoStack,'已到插座视图的撤销边界；家具布局受到保护');
}
function redo(){
  if(globalThis.FurnishTaskNavigation?.canLeaveDraft()===false||!redoStack.length)return;
  moveHistory(redoStack,undoStack,'此重做会修改家具布局，请先退出插座视图');
}
function validateSel(){ if(ui.sel?.kind==='furn'){const ids=globalThis.FurnishElectricalUI?.active()?selIds().filter(id=>FurnishElectrical.panel(getF(id))):furnitureSelectionIds(ui.sel);ui.sel=ids.length?{...ui.sel,id:ids.includes(ui.sel.id)?ui.sel.id:ids[0],ids}:null;}else if(ui.sel?.kind==='measure'&&!state.measures[ui.sel.id])ui.sel=null; }
const getF = id => state.furniture.find(f => f.id === id);

/* ======================= 几何工具 ======================= */
const {area,perim,bbox,aabb,inPoly,corners,obbOverlap,groupBox} = FurnishGeometry;
const fmt = (n, d=2) => n.toFixed(d);
const norm = a => ((Math.round(a) % 360) + 360) % 360;
const snapRects = (target,plan) => {if(target&&!target.obj&&FurnishProducts.definition(target)?.wallFinishOpening){const furniture=[...state.furniture.filter(f=>f.id!==target.id),target],p=FurnishWallFinish.spatial(FurnishProject.effectivePlan(PLAN,{...state,furniture})),v=FurnishDesign.furnitureVerticalBounds(target,p,furniture);return p.walls.filter(w=>!w[5]||FurnishGeometry.verticalOverlap(target,null,[v,FurnishWallFinish.vertical(w,p)])).map(w=>w.slice(0,4)).concat(p.wins.map(w=>w.rect));}if(!state.wallFinishes)return WALLS.filter((w,i)=>!state.demolished.includes('w'+i)).map(w=>w.slice(0,4)).concat(WINS.map(w=>w.rect));const p=FurnishWallFinish.spatial(plan||canvasEffectivePlan());return p.walls.map(w=>w.slice(0,4)).concat(p.wins.map(w=>w.rect));};

/* ======================= 家具几何：房间归属 / 旋转矩形碰撞 ======================= */
const roomAt = (x, y) => ROOMS.find(r => inPoly(x, y, r.poly)) || null;
const wallBox = () => { const xs = WALLS.flatMap(w => [w[0], w[2]]), ys = WALLS.flatMap(w => [w[1], w[3]]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
// 家具中心落在外墙外包盒之外 = 在户型外（通常看不到，清单里标出并可一键移回）
const isOutside = f => { const [x0,y0,x1,y1] = wallBox(); return f.cx < x0 || f.cx > x1 || f.cy < y0 || f.cy > y1; };
const furnitureRenderErrors = new Map();
function furnitureError(f){return FurnishProducts.modelError(f)||furnitureRenderErrors.get(f.id)||null;}
// This validation reads only f (bodyParts has no scene arguments here). Keep
// successful validations by value; in-place edits and restored objects recheck.
const renderableFurnitureCache=new WeakMap();
function renderableFurniture(){
 if(canvasPlanScope?.renderable)return canvasPlanScope.renderable;
 const furniture=state.furniture.filter(f=>{
  if(furnitureRenderErrors.has(f.id))return false;
  // During an actual rigid drag, finite translation/rotation/reflection cannot
  // invalidate a previously checked local model. Position-seeded builders keep
  // the full pose key; normal renders and release validate the world pose.
  const moving=typeof drag!=='undefined'&&drag?.kind==='move'&&drag.ids?.includes(f.id),local=moving&&!FurnishProducts.definition(f)?.solidModel?.positionSeed&&[f.cx,f.cy,f.rot].every(Number.isFinite);
  const input=FurnishProducts.planFurnitureInput(f),{cx,cy,rot,flip,...model}=input,key=JSON.stringify(local?['drag-local',model]:input);if(renderableFurnitureCache.get(f)===key)return true;
  if(FurnishProducts.modelError(f))return false;
  try{FurnishGeometry.bodyParts(f);renderableFurnitureCache.set(f,key);return true;}catch(e){furnitureRenderErrors.set(f.id,e.message||String(e));return false;}
 });
 if(canvasPlanScope)canvasPlanScope.renderable=furniture;
 return furniture;
}
function collisions(focusId){
 const furniture=renderableFurniture(),plan=canvasEffectivePlan(),cached=canvasPlanScope?.collisions;
 // Only share within one synchronous read-only draw. Imports, undo, saves and
 // in-place edits outside that draw always compute against the current state.
 if(cached&&cached.furniture.length===furniture.length&&furniture.every((f,i)=>f===cached.furniture[i]))
   return focusId===undefined?cached.pairs:cached.pairs.filter(pair=>pair.includes(focusId));
 if(focusId!==undefined)return FurnishGeometry.collisions(furniture,plan,focusId);
 const pairs=FurnishGeometry.collisions(furniture,plan);
 if(canvasPlanScope)canvasPlanScope.collisions={furniture,pairs};return pairs;
}

/* ======================= 颜色 / 材质图案 ======================= */
const shade = FurnishFurnitureSVG.shade;

function furnitureFallbackSVG(f,message){return `<rect x="${-f.w/2}" y="${-f.d/2}" width="${f.w}" height="${f.d}" fill="${PAL.paper}" stroke="#c65b3a" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/><path d="M${-f.w/2} ${-f.d/2}L${f.w/2} ${f.d/2}M${f.w/2} ${-f.d/2}L${-f.w/2} ${f.d/2}" stroke="#c65b3a" stroke-width="1" vector-effect="non-scaling-stroke"/><title>${esc(tr('模型异常，原数据已保留：','Model error; original data retained: ')+message)}</title>`;}
function furnSVG(type,w,d,color,f,context){
  const error=f&&furnitureError(f);if(error)return furnitureFallbackSVG(f,error);
  try{return FurnishFurnitureSVG.render(type,w,d,color,PAL,f,context);}catch(e){if(!f)throw e;const message=e.message||String(e);furnitureRenderErrors.set(f.id,message);return furnitureFallbackSVG(f,message);}
}
function catalogPlanSVG(it,f){
  const members=FurnishCatalogData.assemblyMembers(it);
  if(members.length)return members.map(({item:[type,,w,d,color],dy})=>
    `<g transform="translate(0 ${dy})">${furnSVG(type,w,d,color)}</g>`).join('');
  const [type,,w,d,color]=it,spec=FurnishKitchen.catalogSpec(it);
  if(FurnishProducts.supports({type},'curtainDrive'))return furnSVG(type,w,d,color,{type,w,d,curtainStyle:it[8],curtainOpen:0,...f});
  return furnSVG(type,w,d,color,f||(spec.sinkStyle?{type,w,d,...spec}:undefined));
}

function updateHeader(){
  const tot = ROOMS.filter(r => r.counted !== false).reduce((a,r) => a + area(r.poly), 0);
  const identity = $('#project-identity'), name = identity.querySelector('b');
  const projectName=window.FurnishRepository?.projectName();
  name.dataset.zh = projectName || PLAN.name; name.dataset.en = projectName || PLAN.en || PLAN.name;
  name.textContent = tr(name.dataset.zh, name.dataset.en);
  identity.setAttribute('aria-label',window.FurnishProjectMenu?.available()?tr(`切换项目 · ${name.textContent}`,`Switch project · ${name.textContent}`):tr(`户型库 · ${name.textContent}`,`Floor plans · ${name.textContent}`));
  const stage = state.architecture?.phase === 'survey' ? tr('原始结构录入 · 未锁定', 'Survey · unlocked') :
    state.architecture ? tr('装修设计 · 结构已锁定', 'Design · structure locked') : tr('示例布局', 'Example layout');
  const areaText = tr(`原始套内面积约 ${fmt(tot)} m² · 尺寸单位 mm${PLAN.note ? ' · ' + PLAN.note : ''}`,
    `Survey floor area ≈ ${fmt(tot)} m² · Units: mm${PLAN.noteEn ? ' · ' + PLAN.noteEn : ''}`);
  identity.title = window.FurnishProjectMenu?.available()?identity.getAttribute('aria-label'):`${name.textContent} · ${stage} · ${areaText}`;
  $('#undo').disabled = !undoStack.length; $('#redo').disabled = !redoStack.length;
  const n = selIds().length;
  $('#selInfo').innerHTML = n ? `<b>${tr(`已选 ${n} 件`, `${n} selected`)}</b>` : '';
}

/* ======================= 界面文案转义 ======================= */
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function clearLayout(){
  const n = state.furniture.length;
  if (!n) return toast(tr('当前没有布置任何家具', 'There is no furniture to clear'));
  openDialog({title:tr('清空布置','Clear layout'),body:`<p>${tr(`确定清空 ${n} 件家具／家电吗？会先保留恢复点，也可撤销。墙体、材料和测量线会保留。`,`Remove ${n} furniture/appliance items? A recovery point is saved first; you can also undo. Walls, materials and measurements are retained.`)}</p>`,actions:[{label:tr('取消','Cancel')},{label:tr('确认清空布置','Clear layout'),cls:'danger',fn:()=>{snapshot(true,state,'清空布置前');ui.sel=null;mutate(()=>state.furniture=[]);toast(tr('已清空布置','Layout cleared'),{label:tr('撤销','Undo'),fn:undo});return true;}}]});
}

/* 侧栏开合：which = 'lib' | 'panel' | null，open 不传则切换。
 * 宽屏：侧栏在布局中收起 / 展开（记住选择）；窄屏：侧栏是浮层抽屉，一次只开一个，which = null 表示全部关闭 */
const PANES = 'huxing-panes';
const panes = (() => { try { return JSON.parse(localStorage.getItem(PANES)) || {}; } catch(e) { return {}; } })();
panes.hideLib??=true;
panes.catalogCompact??=true;
function drawer(which, open){
  const els = {lib:$('aside.lib'), panel:$('aside.right')}, n = narrow();
  if (!n && which === 'lib' && ui.planMode==='lighting') return;
  if (!n && which === 'lib' && open !== false && $('.app').classList.contains('layers-shared')){
    window.FurnishObservationLayers.close();
    open = true;
  }
  const panelWasOpen=els.panel.classList.contains('open');
  if (n){
    Object.entries(els).forEach(([k, el]) => el.classList.toggle('open', k === which && (open ?? !el.classList.contains('open'))));
  } else {
    Object.values(els).forEach(el => el.classList.remove('open'));
    if (which){
      const k = which === 'lib' ? 'hideLib' : 'hidePanel';
      panes[k] = open === undefined ? !panes[k] : !open;
      try { localStorage.setItem(PANES, JSON.stringify(panes)); } catch(e) {}
    }
  }
  syncPaneBtns();
  flushSelectionPanel();
  if(n&&panelWasOpen!==els.panel.classList.contains('open')){
    const target=els.panel.classList.contains('open')?$('#panel [data-panel-scope][aria-pressed="true"]'):$('#property-peek:not([hidden]) [data-peek-scope]')||$('#tgPanel');
    target?.focus({preventScroll:true});
  }
}
function syncPaneBtns(){
  const app = $('.app'), lib = $('aside.lib'), panel = $('aside.right'), n = narrow();
  const lightingOnly = !n && ui.planMode==='lighting';
  const hideLib = lightingOnly || !!panes.hideLib || (!n && app.classList.contains('layers-shared'));
  const libOpen = n ? lib.classList.contains('open') : !hideLib;
  const panelOpen = n ? panel.classList.contains('open') : !panes.hidePanel;
  app.classList.toggle('hide-lib', hideLib);
  app.classList.toggle('hide-panel', !!panes.hidePanel);
  lib.inert = !libOpen;
  panel.inert = !panelOpen;
  $('#tgLib').classList.toggle('on', libOpen); $('#tgPanel').classList.toggle('on', panelOpen);
  $('#tgLib').setAttribute('aria-expanded',String(libOpen)); $('#tgPanel').setAttribute('aria-expanded',String(panelOpen));
  const resource=$('#resource-tool');
  if(resource){resource.disabled=lightingOnly;resource.setAttribute('aria-pressed',String(libOpen));}
  $('#tgLib').disabled = lightingOnly;
  $('#tgLib').title = lightingOnly ? tr('请切换到家具布置或电位预留使用库','Switch to furniture or electrical points to use the library') : libOpen ? tr('收起家具库 ( [ )', 'Hide library ( [ )') : tr('展开家具库 ( [ )', 'Show library ( [ )');
  $('#tgPanel').title = panelOpen ? tr('收起属性面板 ( ] )', 'Hide properties ( ] )') : tr('展开属性面板 ( ] )', 'Show properties ( ] )');
  $('#stage').classList.toggle('drawer-panel', n && panelOpen);
  $('#stage').classList.toggle('drawer-library', n && libOpen);
  const expand=$('#property-peek [aria-expanded]');if(expand)expand.setAttribute('aria-expanded',String(panelOpen));
  window.FurnishDesignUI?.syncStageAction();
}
function closeDrawers(){ if (narrow()) drawer(null); }

/* ======================= 风格方案 ======================= */
const STYLES = FurnishStylePresets;
const applyStyle = id => window.FurnishWorkflowTools.previewStyle(id);

/* ======================= 命令面板（Ctrl+K） ======================= */
let cmdItems = [], cmdSel = 0;
function cmdSource(){
  // 中英文名都参与搜索，与当前界面语言无关（中文界面下也能搜 "sofa"）
  const EN = s => NAMES_EN[s] ?? s;
  const A = (icon, zh, en, run, key = '') => ({g:tr('命令', 'Actions'), icon, zh, en, run, key});
  const items = [
    A('box', '切换 2D / 3D', 'Toggle 2D / 3D', () => setView(is3D() ? '2d' : '3d'), 'T'),
    A('grid', '打开户型库', 'Open floor plan gallery', openPlans),
    A('reset', '重置…', 'Reset…', openReset),
    A('kbd', '快捷键与操作', 'Shortcuts & controls', openHelp, '?'),
    A('plus', '新建自定义家具', 'New custom item', openCustom),
    A('fit', '适应窗口', 'Fit to window', fitView, 'F'),
    A('cursor', '全选家具', 'Select all furniture', selectAll, 'Ctrl A'),
    A('marquee', '框选工具', 'Box select tool', () => setTool('marquee'), 'B'),
    A('ruler', '测量工具', 'Measure tool', () => setTool('measure'), 'M'),
    A('note', '文字标注', 'Text note tool', () => setTool('note'), 'N'),
    A(curTheme() === 'dark' ? 'sun' : 'moon', curTheme() === 'dark' ? '切换为亮色主题' : '切换为暗色主题', curTheme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme', () => setTheme(curTheme() === 'dark' ? 'light' : 'dark')),
    A('eye', ui.layers.furn ? '隐藏家具图层' : '显示家具图层', ui.layers.furn ? 'Hide furniture layer' : 'Show furniture layer', () => setLayer('furn', !ui.layers.furn)),
    A('warn', ui.layers.collide ? '关闭碰撞检查' : '开启碰撞检查', ui.layers.collide ? 'Turn off collision check' : 'Turn on collision check', () => setLayer('collide', !ui.layers.collide)),
    A('download', '导出图片', 'Export image', exportPNG), A('download', '导出报价清单 CSV', 'Export quote CSV', exportCSV),
    A('download', '导出方案 JSON', 'Export plan JSON', () => $('#exportJson').click()), A('file', '打印平面图', 'Print plan', () => window.print()),
    A('copy', '复制分享链接', 'Copy share link', () => $('#shareLink').click()), A('full', '全屏', 'Fullscreen', toggleFullscreen, 'Shift F'),
    A('trash', '清空布置', 'Clear layout', clearLayout),
  ];
  const tools=window.FurnishTaskNavigation?.commands()||[];
  if(!tools.length)items.push(A('download', '网络分析报告', 'Network report', () => openNetworkReport()));
  items.push(...tools);
  STYLES.forEach(s => items.push({g:tr('风格', 'Styles'), icon:'palette', zh:`预览风格：${s.zh}`, en:`Preview style: ${s.en}`, run:() => applyStyle(s.id)}));
  PLANS.forEach(p => items.push({g:tr('户型', 'Plans'), icon:'home', zh:`切换户型：${p.name}`, en:`Switch plan: ${p.en}`, run:() => setPlan(p.id), key:p.id === PLAN.id ? tr('当前', 'current') : ''}));
  ROOMS.forEach(r => items.push({g:tr('房间', 'Rooms'), icon:'target', zh:`定位房间：${state.rooms[r.id].name}`, en:`Go to room: ${EN(state.rooms[r.id].name)}`,
    run:() => { select({kind:'room', id:r.id}); if (is3D()) window.View3D.flyToRoom(r.id); else zoomToBox(bbox(r.poly), 400); }, key:`${roomAreaText(canvasEffectivePlan(),r.id,true)}`}));
  libAll().forEach(c => c.items.forEach(it => items.push({g:tr('添加家具', 'Add furniture'), icon:'plus', zh:`添加：${it[1]}`, en:`Add: ${EN(it[1])}`, run:() => {
    startPlacement(it); }, key:`${it[2]}×${it[3]}`})));
  state.furniture.forEach(f => items.push({g:tr('已摆放', 'Placed'), icon:'target', zh:`定位：${f.name}`, en:`Locate: ${EN(f.name)}`, run:() => focusItem(f.id), key:`${f.w}×${f.d}`}));
  return items;
}
function openCmd(){
  closeCtx();
  if(!$('#dlg').hidden){
    // Keep editor drafts and return callbacks alive while searching.
    const search=$('#editor-strip input[type="search"]');
    if(search){search.focus();search.select();}
    else toast(tr('请先关闭当前窗口，再搜索命令','Close this window before searching commands'));
    return;
  }
  cmdSel=0;
  cmdItems = cmdSource(); $('#cmd').hidden = false;
  const inp = $('#cmdIn'); inp.value = ''; renderCmd(); inp.focus();
}
function closeCmd(){ $('#cmd').hidden = true; }
function renderCmd(){
  const q = $('#cmdIn').value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
  const hay = it => {
    const names=it.zh+' '+(it.aliases||'');
    return (names+' '+it.en+' '+FurnishI18n.toTraditional(names)).toLowerCase();
  };
  let list = cmdItems.map((it, i) => ({it, i, h:hay(it)})).filter(o => words.every(w => o.h.includes(w)));
  if (!q) list = list.filter(o => o.it.g === tr('命令', 'Actions') || o.it.g === tr('风格', 'Styles'));
  // 名称开头命中的排前面（如输入「沙发」时「添加：三人沙发」在「定位：…」之前不重要，开头匹配优先）
  list.sort((a, b) => (b.h.includes(':' + q) || b.h.includes('：' + q)) - (a.h.includes(':' + q) || a.h.includes('：' + q)) || a.i - b.i);
  list = list.slice(0, 80); cmdSel = Math.min(cmdSel, Math.max(0, list.length - 1));
  let g = '', s = '';
  list.forEach((o, n) => { if (o.it.g !== g){ g = o.it.g; s += `<div class="cmd-g">${esc(g)}</div>`; }
    s += `<button class="cmd-it ${n === cmdSel ? 'on' : ''}" data-ci="${o.i}" data-n="${n}" role="option">${ico(o.it.icon)}<span>${esc(tr(o.it.zh, o.it.en))}</span>${o.it.key ? `<kbd>${shortcutLabel(esc(o.it.key))}</kbd>` : ''}</button>`; });
  $('#cmdList').innerHTML = s || `<div class="cmd-empty">${tr('没有匹配的结果', 'No results')}</div>`;
  $('#cmdList .cmd-it.on')?.scrollIntoView({block:'nearest'});
}
function runCmd(i){ const it = cmdItems[i]; closeCmd(); if (it) it.run(); }
$('#cmdIn').addEventListener('input', () => { cmdSel = 0; renderCmd(); });
$('#cmdIn').addEventListener('keydown', e => {
  const n = $('#cmdList').querySelectorAll('.cmd-it').length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); cmdSel = (cmdSel + (e.key === 'ArrowDown' ? 1 : -1) + n) % Math.max(1, n); renderCmd(); }
  else if (e.key === 'Enter'){ e.preventDefault(); const b = $('#cmdList .cmd-it.on'); if (b) runCmd(+b.dataset.ci); }
  else if (e.key === 'Escape'){ e.preventDefault(); closeCmd(); }
});
$('#cmdList').addEventListener('click', e => { const b = e.target.closest('.cmd-it'); if (b) runCmd(+b.dataset.ci); });
$('#cmdList').addEventListener('pointermove', e => { const b = e.target.closest('.cmd-it'); if (b && +b.dataset.n !== cmdSel){ cmdSel = +b.dataset.n; $('#cmdList .cmd-it.on')?.classList.remove('on'); b.classList.add('on'); } });
$('#cmd').addEventListener('pointerdown', e => { if (e.target.id === 'cmd') closeCmd(); });
$('#cmdBtn').onclick = () => openCmd();

// 面板 / 浮动工具条 / 右键菜单共用的操作表
const ACT = {
  group:groupSel, ungroup:ungroupSel, rotR:() => rotateSel(90), rotL:() => rotateSel(-90), flip:flipSel, lock:lockSel, dup:duplicateSel, del:deleteSel,
  copy:() => copySel(false), cut:() => copySel(true), paste:() => paste(ui.ctxAt), front:() => orderSel(true), toBack:() => orderSel(false),
  resetItem:resetItemSel, zoom:zoomSel, match:matchSizeSel, selAll:selectAll,
  spaceCheck:()=>{FurnishWorkspace.open('space');$('#space-run').click();},
  al:() => alignSel('l'), ac:() => alignSel('c'), ar:() => alignSel('r'), at:() => alignSel('t'), am:() => alignSel('m'), ab:() => alignSel('b'),
  dh:() => distributeSel('h'), dv:() => distributeSel('v'),
  done:() => { select(null); closeDrawers(); }, prop:openSelectionProperties,
  rescue:() => rescueOutside(), rescueOne:() => rescueOutside(selIds()), clash:() => { const ids = [...new Set(collisions().flat())]; selectIds(ids); if (ids.length) zoomSel(); },
  clearFurn:clearLayout, reset:() => openReset(), help:() => openHelp(), csv:exportCSV, custom:() => openCustom(), fit:() => fitView(),
  roomFurn:() => { const r = ROOMS.find(r => r.id === (ui.sel?.kind === 'room' ? ui.sel.id : ui.ctxRoom)); if (r) selectIds(state.furniture.filter(f => inPoly(f.cx, f.cy, r.poly)).map(f => f.id)); },
  roomSel:() => select({kind:'room', id:ui.ctxRoom}),
  defaults:() => { mutate(() => state.furniture = freshWork(PLAN).furniture); toast(tr('已恢复推荐布置', 'Recommended layout restored'), {label:tr('撤销', 'Undo'), fn:undo}); },
  cmd:() => openCmd(), plans:() => openPlans(), addNote:() => openNoteEditor(null, ui.ctxAt),
  editNote:() => { const n = getNote(ui.sel?.id); if (n) openNoteEditor(n); }, delNote:() => { if (ui.sel?.kind === 'note') deleteNote(ui.sel.id); },
  style:el => applyStyle(el.dataset.style),
  roomReset:() => { const id = ui.sel?.kind === 'room' && ui.sel.id, r = ROOMS.find(r => r.id === id); if (r) mutate(() => state.rooms[id] = {name:r.name, mat:r.mat,use:FurnishDesign.inferUse(r)}); },
};
function runAct(el){ const a = el.dataset.act; if (ACT[a]){ ACT[a](el); return true; } return false; }
// 事件委托：面板内容每次重绘，不必逐个绑定
$('#panel').addEventListener('click', e => {
  const t = e.target;
  const scope=t.closest('[data-panel-scope]');if(scope){ui.panelScope=scope.dataset.panelScope;renderPanel();$('aside.right').scrollTop=0;$('#panel [data-panel-scope][aria-pressed="true"]')?.focus({preventScroll:true});return;}
  const tab = t.closest('[data-tab]'); if (tab){ ui.tab = tab.dataset.tab;ui.panelScope='design';saveUI();renderPanel();$('aside.right').scrollTop=0;return; }
  const lk = t.closest('[data-lockid]'); if (lk){ e.stopPropagation(); const f = getF(lk.dataset.lockid); if(f&&FurnishLayers.locked(state,'furniture:'+f.id)){toast(tr('请先在图层管理中解锁所在图层','Unlock the layer in Layer manager first'));return;} if (f) mutate(() => { if (f.locked) delete f.locked; else f.locked = true; }); return; }
  const act = t.closest('[data-act]'); if (act){ runAct(act); return; }
  const fo = t.closest('[data-focus]'); if (fo) focusItem(fo.dataset.focus);
});
$('#fab').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) runAct(b); });
$('#emptyHint').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) runAct(b); });

initializeCanvasInteractions();

/* ======================= 键盘 ======================= */
// Capture before floating editors and route tools. Restore the native edit
// buffer before blur so a delayed change cannot commit the cancelled text.
const editStart=new WeakMap();
window.addEventListener('focusin',({target})=>{
  if(target.matches?.('#panel input,#fab-editor input,#dlg input,#panel textarea') &&
     ['number','text','textarea'].includes(target.type))editStart.set(target,target.value);
},true);
window.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  if(e.isComposing||e.keyCode===229){e.stopImmediatePropagation();return;}
  const input=e.target;
  if(!editStart.has(input)||input.value===editStart.get(input)&&!input.validity.badInput)return;
  e.preventDefault();e.stopImmediatePropagation();
  input.value=editStart.get(input);
  if(input.closest('.electrical-panel,#ceiling-editor,#ceiling-design')||input.id.startsWith('kitchen-divider-'))input.dispatchEvent(new Event('input',{bubbles:true}));
  input.blur();
},true);
document.addEventListener('keydown', e => {
  if(e.defaultPrevented||e.isComposing)return;
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){
    e.preventDefault();if(e.repeat)return;
    // Commit an ordinary property input before saving; modal drafts keep their
    // own Apply/Save action and are not silently applied by a workspace save.
    if(e.target.matches('input,select,textarea')&&!e.target.closest('#dlg'))e.target.blur();
    saveNow();return;
  }
  if ($('#dlg').hidden&&($('.app').classList.contains('project-home-open')||$('#delivery-workspace:not([hidden])'))) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); $('#cmd').hidden ? openCmd() : closeCmd(); return; }
  if (!$('#cmd').hidden) return;                                                  // 命令面板自己处理按键
  if (!$('#dlg').hidden){ if (e.key === 'Escape'){closeDialog();return;}if(!$('#dlg').classList.contains('floating')||e.target.closest?.('#dlg'))return; }        // 模态窗口拦截快捷键；浮动窗口允许画布操作
  if (!$('#ctx').hidden && e.key === 'Escape'){ closeCtx(); return; }
  if (e.target.matches('input,select,textarea')) return;
  if (window.View3D?.walking()) return;
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (mod && k === 'z'){ e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k === 'y'){ e.preventDefault(); redo(); return; }
  if (mod && k === 'g'){ e.preventDefault(); e.shiftKey ? ungroupSel() : groupSel(); return; }
  if (mod && k === 'd'){ e.preventDefault(); duplicateSel(); return; }
  if (mod && k === 'a'){ e.preventDefault(); selectAll(); return; }
  if (mod && (k === 'c' || k === 'x')){ if (selIds().length){ e.preventDefault(); copySel(k === 'x'); } return; }
  if (mod && k === 'v'){ e.preventDefault(); paste(!sceneInput() && ui.ptr ? ui.ptr : null); return; }
  if (mod) return;
  if (e.key === ' '){ e.preventDefault(); if (!spaceDown){ spaceDown = true; svg.classList.add('space'); } return; }
  if (e.key === '?'){ openHelp(); return; }
  if (k === '[' || k === ']'){ drawer(k === '[' ? 'lib' : 'panel'); return; }
  if (k === 'f' && e.shiftKey){ toggleFullscreen(); return; }
  if (k === 't') setView(is3D() ? '2d' : '3d');
  else if (sceneInput() && k === 'f'){if(!e.repeat&&!e.altKey&&!e.target.isContentEditable)window.View3D?.focusSelection();return;}
  else if (sceneInput() && ['v','b','m','x','n','z','+','=','-'].includes(k)) return;
  else if (k === 'n') setTool('note');
  else if (k === 'v') setTool('select');
  else if (k === 'b') setTool('marquee');
  else if (k === 'm') setTool('measure');
  else if (k === 'f') fitView();
  else if (k === 'z') zoomSel();
  else if (k === 'r') rotateSel(e.shiftKey ? -90 : 90);
  else if (k === 'h') flipSel();
  else if (k === 'l') lockSel();
  else if (k === 'delete' || k === 'backspace'){ e.preventDefault(); deleteSel(); }
  else if (k === 'escape'){ if(drag)endDrag(true);
    else if(ui.mA){ui.mA=ui.mCur=ui.mSnap=null;renderMeasure();}
    else if(ui.tool!=='select')setTool('select');
    else if(window.FurnishWiringUI?.hasDraft()||window.FurnishWaterUI?.hasDraft()){
      toast(tr('草稿已保留，可继续取点、保存或放弃','Draft kept. Continue, save or discard.'));
    }else { if(ui.sel?.memberOf)selectIds([ui.sel.id]);else select(null); } }
  else if (k.startsWith('arrow') && selIds().length){
    e.preventDefault();if(sceneInput()&&!ui.sceneMove)return; const st = e.altKey ? 1 : e.shiftKey ? 100 : 10, items = movable(selItems()); if (!items.length) return;
    const dx = k === 'arrowleft' ? -st : k === 'arrowright' ? st : 0, dy = k === 'arrowup' ? -st : k === 'arrowdown' ? st : 0;
    mutate(() => items.forEach(f => { f.cx += dx; f.cy += dy; }));
  }
  else if (k === '+' || k === '=') zoomCenter(1.25);
  else if (k === '-') zoomCenter(.8);
});
const endSpace = () => { spaceDown = false; svg.classList.remove('space'); };
document.addEventListener('keyup', e => { if (e.key === ' ') endSpace(); });
addEventListener('blur', endSpace);

/* ======================= 右键 / 长按菜单 ======================= */
function openCtx(x, y, target){
  const fEl = ui.layers.furn && target?.closest?.('[data-fid]'), nEl = ui.layers.notes && target?.closest?.('[data-note]');
  ui.ctxAt = toMM({clientX:x, clientY:y});
  if (nEl){
    select({kind:'note', id:nEl.dataset.note});
    const b = (act, icon, zh, en, cls = '') => `<button role="menuitem" data-act="${act}" class="${cls}">${ico(icon)}<span>${tr(zh, en)}</span></button>`;
    return showCtx(x, y, `<div class="cap">${esc(getNote(nEl.dataset.note).text)}</div>` + b('editNote', 'note', '编辑标注', 'Edit note') + '<div class="sep"></div>' + b('delNote', 'trash', '删除标注', 'Delete note', 'danger'));
  }
  ui.ctxRoom = target?.closest?.('[data-room]')?.dataset.room || roomAt(ui.ctxAt.x, ui.ctxAt.y)?.id || null;
  if (fEl && !selIds().includes(fEl.dataset.fid)) selectIds([fEl.dataset.fid]);
  const items = fEl ? selItems() : [], n = items.length, locked = n && items.every(f => furnitureLocked(f));
  const it = (act, icon, zh, en, key = '', o = {}) => `<button role="menuitem" data-act="${act}" ${o.dis ? 'disabled' : ''} class="${o.cls || ''}">${ico(icon)}<span>${tr(zh, en)}</span>${key ? `<kbd>${shortcutLabel(key)}</kbd>` : ''}</button>`;
  const sep = '<div class="sep"></div>';
  let h;
  if (n){
    h = `<div class="cap">${n > 1 ? tr(`已选 ${n} 件`, `${n} selected`) : esc(nm(items[0].name))}</div>`
      + it('copy', 'copy', '复制', 'Copy', 'Ctrl+C') + it('cut', 'cut', '剪切', 'Cut', 'Ctrl+X') + it('dup', 'copy', '创建副本', 'Duplicate', 'Ctrl+D') + sep
      + (n>1?it('group','box','打组','Group','Ctrl+G'):'') + (items.some(f=>f.groupId)?it('ungroup','box','解组','Ungroup','Ctrl+Shift+G'):'') + sep
      + it('rotR', 'rotR', '顺时针旋转 90°', 'Rotate right 90°', 'R') + it('rotL', 'rotL', '逆时针旋转 90°', 'Rotate left 90°', '⇧R')
      + it('flip', 'flip', '左右镜像', 'Mirror', 'H') + it('lock', locked ? 'unlock' : 'lock', locked ? '解锁' : '锁定', locked ? 'Unlock' : 'Lock', 'L') + sep
      + (n > 1 ? it('al', 'al', '左对齐', 'Align left') + it('at', 'at', '顶对齐', 'Align top') + it('dh', 'dh', '水平等距分布', 'Distribute horizontally') + it('match', 'size', '统一尺寸', 'Match size') + sep : '')
      + it('front', 'front', '置于顶层', 'Bring to front') + it('toBack', 'back', '置于底层', 'Send to back')
      + it('resetItem', 'reset', '恢复默认尺寸与颜色', 'Reset size & color') + it('zoom', 'target', '缩放到所选', 'Zoom to selection', 'Z')
      + sep + it('del', 'trash', '删除', 'Delete', 'Del', {cls:'danger'});
  } else {
    h = it('paste', 'paste', '粘贴到此处', 'Paste here', 'Ctrl+V', {dis:!clip}) + it('selAll', 'box', '全选家具', 'Select all furniture', 'Ctrl+A', {dis:!state.furniture.length});
    if (ui.ctxRoom) h += sep + `<div class="cap">${esc(nm(state.rooms[ui.ctxRoom].name))}</div>`
      + (FurnishBayWindows.selected(PLAN,{kind:'room',id:ui.ctxRoom})?it('roomSel','home','飘窗属性 / 台面饰材','Bay properties / platform'):it('roomSel', 'home', '房间属性 / 更换地面', 'Room properties / flooring') + it('roomFurn', 'box', '选中房间内全部家具', 'Select furniture in this room'));
    h += sep + it('addNote', 'note', '在此添加标注', 'Add a note here', 'N') + it('cmd', 'search', '命令面板', 'Command palette', 'Ctrl K')
      + it('fit', 'fit', '适应窗口', 'Fit to window', 'F') + it('reset', 'reset', '重置…', 'Reset…') + it('help', 'kbd', '快捷键', 'Shortcuts', '?');
  }
  showCtx(x, y, h);
}
let contextReturnFocus;
function showCtx(x, y, h){
  contextReturnFocus=document.activeElement===document.body?svg:document.activeElement;
  const m = $('#ctx'); m.innerHTML = h; m.hidden = false;
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  m.querySelector('button:enabled')?.focus({preventScroll:true});
}
function closeCtx(returnFocus=false){
  const menu=$('#ctx');if(!menu||menu.hidden)return;
  menu.hidden=true;
  if(returnFocus===true)(contextReturnFocus?.isConnected?contextReturnFocus:svg).focus({preventScroll:true});
  contextReturnFocus=null;
}
function navigateMenu(e,root){
  if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key)||e.target.matches('input,textarea,select'))return;
  const buttons=[...root.querySelectorAll('button:enabled')].filter(b=>b.getClientRects().length);
  if(!buttons.length)return;
  e.preventDefault();e.stopPropagation();
  const n=buttons.length,i=buttons.indexOf(e.target);
  buttons[e.key==='Home'?0:e.key==='End'?n-1:e.key==='ArrowDown'?(i+1)%n:i<=0?n-1:i-1].focus();
}
$('#ctx').addEventListener('keydown',e=>{
  if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();closeCtx(true);}
  else navigateMenu(e,$('#ctx'));
  e.stopPropagation();
});
$('#ctx').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; closeCtx(); runAct(b); });
$('#ctx').addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerdown', e => { if (!e.target.closest?.('#ctx')) closeCtx(); }, true);
addEventListener('resize', closeCtx);

/* ======================= 对话框 ======================= */
let dialogReturnFocus=null,dialogAfterClose=null,dialogDispose=null,dialogBeforeClose=null,dialogDragCleanup=null;
const dialogAnchor=document.createComment('dialog position');
$('#dlg').before(dialogAnchor);
// Closing an editor via Escape or the title bar must not silently discard
// changed structure. Apply stays on the original validated save button.
function protectEditorDraft(changed){
 let decided=false;
 return {
  accept(){decided=true;},
  beforeClose(){
   if(decided||!changed())return true;
   const actions=$('#dlgActions');
   let prompt=actions.querySelector('[data-draft-exit]');
   if(prompt){prompt.remove();return false;}
   prompt=document.createElement('div');prompt.dataset.draftExit='';
   prompt.innerHTML='<span>草稿尚未应用</span><button class="btn" type="button">继续编辑</button><button class="btn danger" type="button">放弃草稿</button><button class="btn primary" type="button">应用</button>';
   const [stay,discard,apply]=prompt.querySelectorAll('button');
   stay.onclick=()=>{prompt.remove();$('#dlgClose').focus();};
   discard.onclick=()=>{decided=true;closeDialog();};
   apply.onclick=()=>{prompt.remove();actions.querySelector('[data-i].primary')?.click();};
   actions.prepend(prompt);stay.focus();return false;
  }
 };
}
function openDialog({title, body, actions = [], wide = false, floating = false, workspace = false, onOpen, onClose, beforeClose, onDispose}){
  // Resource teardown also runs when navigation deliberately skips the parent view.
  dialogDispose?.();dialogDispose=onDispose??null;
  if(workspace&&actions.length===1&&!actions[0].fn&&!actions[0].href&&!onClose&&actions[0].label===tr('关闭','Close'))actions=[];
  globalThis.FurnishMaterialUI?.close();
  dialogDragCleanup?.();dialogDragCleanup=null;
  window.FurnishEditorWorkspace?.clear();
  dialogBeforeClose=beforeClose??null;
  window.FurnishWorkflowTools?.disposeDialog();dialogAfterClose=onClose??null;
  if($('#dlg').hidden)dialogReturnFocus=document.activeElement;
  $('#dlgTitle').textContent = title; $('#dlgBody').innerHTML = body;
  $('#dlg .dlg-box').classList.toggle('wide', wide);
  const shell=$('#dlg'),box=shell.querySelector('.dlg-box'),head=box.querySelector('.dlg-head');
  if(workspace){
    if(shell.parentElement!==$('.app'))$('.app').append(shell);
    box.setAttribute('role','region');box.removeAttribute('aria-modal');
  }else{
    if(shell.previousSibling!==dialogAnchor)dialogAnchor.after(shell);
    box.setAttribute('role','dialog');box.setAttribute('aria-modal',String(!floating));
  }
  shell.classList.toggle('stage-workspace',workspace);
  shell.dataset.workspaceAction=typeof workspace==='string'?workspace:'';
  shell.classList.toggle('floating',floating);box.style.left='';box.style.top='';
  const A = $('#dlgActions');
  A.innerHTML = actions.map((a, i) => a.href ? `<a class="btn ${a.cls || ''}" data-i="${i}" href="${esc(a.href)}" download="${esc(a.download||'')}">${a.label}</a>` : `<button class="btn ${a.cls || ''}" data-i="${i}">${a.label}</button>`).join(''); A.hidden = !actions.length;
  let pending=false;
  A.onclick = async e => { const b = e.target.closest('[data-i]'); if (!b||pending) return; const a = actions[+b.dataset.i]; if(a.href)return;
    if(!floating){if(a.fn?.()!==false)closeDialog();return;}
    pending=true;const buttons=[...A.querySelectorAll('button')],previous=buttons.map(b=>b.disabled);buttons.forEach(b=>b.disabled=true);box.setAttribute('aria-busy','true');
    await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
    try{if(A.contains(b)&&!shell.hidden&&await a.fn?.()!==false)closeDialog();}finally{pending=false;box.removeAttribute('aria-busy');buttons.forEach((b,i)=>b.disabled=previous[i]);}
  };
  $('#dlg').hidden = false; closeCtx();
  if(floating){
    let drag=null;const down=e=>{if(e.button!==0||e.target.closest('button,input,select,textarea,a'))return;const r=box.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:r.left,top:r.top};head.setPointerCapture(e.pointerId);e.preventDefault();};
    const move=e=>{if(!drag)return;const r=box.getBoundingClientRect();box.style.left=Math.max(0,Math.min(innerWidth-r.width,drag.left+e.clientX-drag.x))+'px';box.style.top=Math.max(0,Math.min(innerHeight-r.height,drag.top+e.clientY-drag.y))+'px';};
    const resize=()=>{const r=box.getBoundingClientRect();box.style.left=Math.max(0,Math.min(innerWidth-r.width,r.left))+'px';box.style.top=Math.max(0,Math.min(innerHeight-r.height,r.top))+'px';};window.addEventListener('resize',resize);
    const up=()=>{drag=null;};head.addEventListener('pointerdown',down);head.addEventListener('pointermove',move);head.addEventListener('pointerup',up);head.addEventListener('pointercancel',up);
    dialogDragCleanup=()=>{window.removeEventListener('resize',resize);for(const [type,fn]of [['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',up]])head.removeEventListener(type,fn);};
  }
  // A return handler may restore a scroll offset or focus a specific row.
  if(workspace)$('#dlgBody').scrollTop=0;
  onOpen?.();
  window.FurnishEditorWorkspace?.mount();
  window.FurnishDesignUI?.syncStageAction();
  if(workspace){
    if(!$('#dlgBody').contains(document.activeElement)){
      const heading=$('#dlgTitle');heading.tabIndex=-1;heading.focus({preventScroll:true});
    }
    return;
  }
  const step=$('#dlgBody .cab-tabs [aria-selected="true"],#ceiling-design [data-design-stage][aria-selected="true"]');
  if(step){step.focus({preventScroll:true});$('#dlgBody').scrollTop=0;}
  else ([...$('#dlgBody').querySelectorAll('input:not([type=checkbox]):enabled')].find(input=>input.getClientRects().length) || A.querySelector('.primary') || $('#dlgClose')).focus();
}
function closeDialog({returnToPrevious=true}={}){
  if(dialogBeforeClose?.()===false)return;
  window.FurnishEditorWorkspace?.clear();
  dialogDragCleanup?.();dialogDragCleanup=null;dialogBeforeClose=null;
  const after=dialogAfterClose;dialogAfterClose=null;
  const dispose=dialogDispose;dialogDispose=null;
  window.FurnishWorkflowTools?.disposeDialog();
  const shell=$('#dlg');shell.hidden=true;
  if(shell.classList.contains('stage-workspace')){
    shell.classList.remove('stage-workspace');
    dialogAnchor.after(shell);
  }
  // A hidden action handler still owns the editor's callbacks, draft and detached preview.
  const actions=$('#dlgActions');
  actions.onclick=null;actions.replaceChildren();
  $('#dlgBody').innerHTML='';
  dispose?.();
  window.FurnishDesignUI?.syncStageAction();
  const target=dialogReturnFocus?.isConnected&&dialogReturnFocus.getClientRects().length?dialogReturnFocus:$('[data-project-stage][aria-current="step"]');
  dialogReturnFocus=null;target?.focus({preventScroll:true});
  if(after&&returnToPrevious)setTimeout(after,0);
}
$('#dlgClose').onclick = closeDialog;
$('#dlg').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeDialog();return;}if(e.key!=='Tab'||$('#dlg').matches('.floating,.stage-workspace'))return;const nodes=[...$('#dlg').querySelectorAll('button,a[href],input,select,textarea,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}e.stopPropagation();});
$('#dlg').addEventListener('pointerdown', e => { if (e.target.id === 'dlg') closeDialog(); });
$('#dlgBody').addEventListener('keydown', e => {
  if(e.key!=='Enter'||e.defaultPrevented||e.isComposing||!e.target.matches('input'))return;
  e.preventDefault();
  // Typing in a filter or a multi-field draft must not run the dialog's primary action.
  if(e.target.type==='search'||e.target.closest('[data-tiling-workspace],[data-preset-editor],.presentation-form,#net-notes')||$('#dlg').dataset.studio==='specs')return;
  $('#dlgActions .primary')?.click();
});

// 重置中心：按需恢复家具 / 房间 / 门窗 / 测量 / 视图，一步撤销
function openReset(){
  const o = (k, zh, en, szh, sen, on) => `<label class="opt"><input type="checkbox" data-r="${k}" ${on ? 'checked' : ''}><span><b>${tr(zh, en)}</b><small>${tr(szh, sen)}</small></span></label>`;
  const nOpen = Object.keys(state.open.d || {}).length + Object.keys(state.open.w || {}).length + Object.keys(state.open.s || {}).length;
  const nRoom = ROOMS.filter(r => state.rooms[r.id].name !== r.name || state.rooms[r.id].mat !== r.mat).length;
  openDialog({title:tr('重置', 'Reset'), body:`<p>${tr(`户型「${nm(PLAN.name)}」：勾选要恢复的内容。操作可用「撤销」找回。`, `Plan "${nm(PLAN.name)}": choose what to restore. You can Undo afterwards.`)}</p><div class="opts">
      ${o('furn', '家具布置', 'Furniture layout', `恢复为该户型的默认布置（当前 ${state.furniture.length} 件）`, `Restore the default layout (currently ${state.furniture.length} items)`, true)}
      ${o('rooms', '房间名称与地面材料', 'Room names & flooring', `${nRoom} 个房间有改动`, `${nRoom} room(s) changed`, nRoom > 0)}
      ${o('open', '门窗调整', 'Door & window changes', `${nOpen} 处开启方向 / 窗台高改动`, `${nOpen} swing / sill change(s)`, nOpen > 0)}
      ${o('meas', '测量线与文字标注', 'Measurements & notes', `${state.measures.length} 条测量 · ${(state.notes || []).length} 条标注`, `${state.measures.length} measure(s) · ${(state.notes || []).length} note(s)`, false)}
      ${o('view', '视图与显示设置', 'View & display settings', '适应窗口；恢复默认图层、编辑辅助与移动步长', 'Fit to window; default layers, aids and grid step', true)}
    </div>`,
    actions:[
      {label:tr('清除本机全部数据…', 'Erase all local data…'), cls:'danger left', fn:wipeAll},
      {label:tr('取消', 'Cancel')},
      {label:tr('恢复所选', 'Restore selected'), cls:'primary', fn:() => {
        const on = k => $(`#dlgBody [data-r="${k}"]`).checked, any = ['furn','rooms','open','meas'].some(on);
        if (!any && !on('view')){ toast(tr('请至少勾选一项', 'Select at least one item')); return false; }
        if (any){
          snapshot(true,state,'重置前');const before = snap(), d = freshWork(PLAN);
          if (on('furn')){ state.furniture = d.furniture; delete state.style; }
          if (on('rooms')) state.rooms = d.rooms;
          if (on('open')) state.open = {};
          if (on('meas')){ state.measures = []; state.notes = []; }
          ui.sel = null; commit(before); renderAll();
        }
        if (on('view')){
          Object.assign(ui.layers, {dims:true, labels:true, furn:true, notes:true, grid:false, bearing:false, wallSnap:true, guides:true, sceneDragSnap:true, sceneDragCollision:true, clear:true, collide:true}); ui.grid = 10;
          saveUI(); syncLayerBtns(); setTool('select'); renderDims(); renderAll(); fitView();
        }
        toast(tr('已恢复所选内容', 'Restored'), any ? {label:tr('撤销', 'Undo'), fn:undo} : null);
      }},
    ]});
}
function wipeAll(){
  // Erasing browser caches never deletes the Git-managed design file.
  const wipeNotice=repositoryClient?'本地正式文件、历史备份和本机恢复副本会保留，刷新后将重新加载正式文件。':'';
  openDialog({title:tr('清除本机全部数据','Erase local data'),body:`<p>${wipeNotice}</p><p>${tr('将清除本浏览器的户型、布置、命名方案、恢复记录和自定义家具，无法撤销。请先导出需要保留的项目。','All locally saved projects, designs, recovery points and custom furniture will be erased. Export any projects you want to keep first.')}</p><p id="wipe-error" class="project-error" role="alert"></p>`,actions:[{label:tr('取消','Cancel')},{label:tr('确认清除全部数据','Erase all data'),cls:'danger',fn:()=>{storageWiping=true;repositoryClient?.stop();autosave.invalidate();historyPersistence.invalidate();$('#dlgActions').querySelectorAll('button').forEach(b=>b.disabled=true);window.FurnishStorage.clear().then(()=>{['huxing-design-v30','huxing-design-v29','huxing-design-v28','huxing-design-v27','huxing-design-v26','huxing-design-v25','huxing-design-v24','huxing-design-v23','huxing-design-v22','huxing-design-v21','huxing-design-v20','huxing-design-v19','huxing-design-v18','huxing-design-v17','huxing-design-v16','huxing-design-v15','huxing-design-v14','huxing-design-v13','huxing-design-v12','huxing-design-v11','huxing-design-v10','huxing-design-v9','huxing-design-v8','huxing-design-v7','huxing-design-v6','huxing-design-v5','huxing-design-v4','huxing-design-v3','huxing-design-v2','huxing-design-v1','huxing-history','huxing-recent','huxing-panes',UI_KEY].forEach(k=>localStorage.removeItem(k));window.FurnishPresentationUI?.forgetExports();location.reload();}).catch(e=>{storageWiping=false;save();persistHistory();$('#wipe-error').textContent=tr('清除未完成：','Erase failed: ')+e.message;$('#dlgActions').querySelectorAll('button').forEach(b=>b.disabled=false);});return false;}}]});return false;
}

function navigationInput(id){
  const options=[['auto','自动识别','Auto'],['touchpad','触摸板','Touchpad'],['mouse','鼠标','Mouse']];
  return `<label class="navigation-input"><span data-zh="操作设备" data-en="Input device">${tr('操作设备','Input device')}</span><select id="${id}">${options.map(([value,zh,en])=>`<option value="${value}" data-zh="${zh}" data-en="${en}" ${FurnishNavigation.getMode()===value?'selected':''}>${tr(zh,en)}</option>`).join('')}</select></label>`;
}
function updateNavigationInput(e){
  FurnishNavigation.setMode(e.target.value);
  document.querySelectorAll('.navigation-input select').forEach(select=>{select.value=FurnishNavigation.getMode();});
}
function openHelp(){
  const g = (title, rows) => `<h4>${title}</h4>` + rows.map(([k, zh, en]) => `<div><span>${tr(zh, en)}</span><kbd>${shortcutLabel(k)}</kbd></div>`).join('');
  openDialog({title:tr('快捷键与操作', 'Shortcuts & Controls'), wide:true, body:`${navigationInput('navigation-input')}<p class="muted">${tr('鼠标滚轮缩放，触摸板双指滑动平移、捏合缩放。3D 鸟瞰朝指针下的表面缩放。按中键拖动可围绕指向的位置旋转，Shift+中键拖动可平移。也可拖动空白处旋转，按住空格拖动平移。操作设备可在顶部「显示」菜单切换，仅保存在本机。','Mouse wheel zooms. On a touchpad, two-finger scrolling pans and pinching zooms. In 3D orbit view, zoom follows the surface under the pointer. Middle-drag orbits around that point. Shift+middle-drag pans. You can also drag empty space to orbit or Space-drag to pan. Change the input device in the View menu. This setting is stored on this device.')}</p><div class="keys">
    ${g(tr('工具与视图', 'Tools & view'), [['V','选择 / 移动','Select / move'],['Alt','拖动家具时临时关闭吸附','Temporarily disable snapping while moving furniture'],['Shift','拖动家具时锁定水平／垂直方向','Lock horizontal/vertical movement while dragging furniture'],['B','框选','Box select'],['M','测量（Shift 水平/垂直）','Measure (Shift = straight)'],['N','文字标注','Text note'],['Ctrl+K','命令面板：搜索一切','Command palette'],
      ['T','切换 2D / 3D','Toggle 2D / 3D'],['F','2D 适应窗口 / 3D 聚焦选中','Fit 2D to window / focus 3D selection'],['Z','缩放到所选','Zoom to selection'],['+ / −','放大 / 缩小','Zoom in / out'],
      [tr('空格+拖动','Space+drag'),'平移画面（也可用中键）','Pan (or middle mouse)'],['[ / ]','收起 / 展开左右面板','Toggle side panels'],['Shift+F','全屏','Fullscreen'],['Esc','取消选择 / 退出工具','Deselect / exit tool']])}
    ${g(tr('编辑', 'Editing'), [['Ctrl+S','保存当前方案','Save current workspace'],['Ctrl+Z','撤销','Undo'],['Ctrl+Shift+Z','重做','Redo'],['Ctrl+C / X / V','复制 / 剪切 / 粘贴到指针处','Copy / cut / paste at pointer'],['Ctrl+D','创建副本','Duplicate'],['Ctrl+G / Ctrl+Shift+G','打组 / 解组','Group / ungroup'],
      ['Ctrl+A','全选家具','Select all'],['Delete','删除','Delete'],['R / Shift+R','旋转 90°','Rotate 90°'],['H','左右镜像','Mirror'],['L','锁定 / 解锁','Lock / unlock'],
      [tr('方向键','Arrows'),'微调 10mm（Shift 100mm）','Nudge 10mm (Shift 100mm)']])}
    ${g(tr('鼠标 / 触屏', 'Mouse / touch'), [[tr('Shift+点击','Shift+click'),'加入 / 移出选择','Add / remove from selection'],[tr('Shift+拖动','Shift+drag'),'在空白处框选','Box select on empty space'],
      [tr('右键 / 长按','Right-click / long-press'),'操作菜单','Action menu'],[tr('双击家具','Double-click'),'编辑组内成员、柜体结构或家具属性','Edit members, cabinet structure or properties'],[tr('拖顶部圆点','Top dot'),'旋转（Shift 任意角度）','Rotate (Shift = free)'],
      [tr('拖右侧／下方白色手柄','Right / bottom white handle'),'单独调整宽／深','Resize width / depth'],[tr('拖角落橙色方块','Orange corner square'),'同时调整宽深','Resize both'],[tr('双指','2 fingers'),'缩放 / 平移','Zoom / pan']])}
    ${g(tr('3D 漫游', '3D walk'), [['W A S D','移动','Move'],['Shift','快走','Run'],['E','开关正前方的门','Toggle door ahead'],['Esc','暂停','Pause']])}
  </div>`,onOpen:()=>{$('#dlgBody').scrollTop=0;$('#navigation-input').onchange=updateNavigationInput;}});
}

// 自定义家具：任意名称 / 尺寸 / 形状 / 高度 / 颜色 / 单价，保存到「我的家具」
function openCustom(){
  const f = (id, zh, en, attrs, full) => `<label class="${full ? 'full' : ''}">${tr(zh, en)}<input id="${id}" ${attrs}></label>`;
  openDialog({title:tr('新建自定义家具', 'New custom item'), body:`<p>${tr('保存到家具库的「我的家具」分类，可反复添加；3D 中显示为对应尺寸的方块或圆柱。', 'Saved to "My Items" in the library for reuse; shown in 3D as a box or cylinder of that size.')}</p>
    <div class="form">
      ${f('cN', '名称', 'Name', `value="${tr('定制柜', 'Custom cabinet')}" maxlength="24"`, true)}
      ${f('cW', '宽 (mm)', 'Width (mm)', 'type="number" value="1200" min="50" step="10"')}
      ${f('cD', '深 (mm)', 'Depth (mm)', 'type="number" value="450" min="50" step="10"')}
      ${f('cH', '高 (mm)', 'Height (mm)', 'type="number" value="900" min="10" step="10"')}
      <label>${tr('形状', 'Shape')}<select id="cS"><option value="rect">${tr('矩形', 'Rectangle')}</option><option value="round">${tr('圆形 / 椭圆', 'Round / oval')}</option></select></label>
      ${f('cC', '颜色', 'Color', 'type="color" value="#d9c9a8"')}
      ${f('cP', '参考单价 (¥)', 'Unit price (¥)', 'type="number" value="1500" min="0" step="50"')}
    </div>`,
    actions:[{label:tr('取消', 'Cancel')}, {label:tr('保存并添加', 'Save & add'), cls:'primary', fn:() => {
      const v = id => $('#' + id).value, n = id => Math.round(+v(id));
      const c = {id:'c' + uid(), name:v('cN').trim().slice(0,80) || tr('自定义家具', 'Custom item'), w:n('cW'), d:n('cD'), h:n('cH'), shape:v('cS'), color:v('cC'), price:Math.max(0, n('cP') || 0)};
      if (!(c.w >= 50 && c.d >= 50 && c.w <= 20000 && c.d <= 20000 && c.h > 0 && c.h <= 20000 && c.price <= 1e7)){ toast(tr('尺寸需在 50–20000 mm 之间', 'Size must be 50–20000 mm')); return false; }
      if((store.custom||[]).length>=500)return toast(tr('家具库最多 500 个自定义条目。','Up to 500 custom catalog entries.'));
      (store.custom ||= []).push(c); save();
      resetCatalogFilters();libUI.mode='add';libUI.collection='custom';buildCats();buildLib();
      const it = libAll().at(-1).items.at(-1);
      const p = ui.sel?.kind === 'room' ? (b => ({x:(b[0]+b[2])/2, y:(b[1]+b[3])/2}))(bbox(ROOMS.find(r => r.id === ui.sel.id).poly))
        : drawingCenter();
      addItem(it, p.x, p.y);
    }}]});
}

/* ======================= 家具库 ======================= */
function furnitureIdentification(product,identity=product){
  const fields=[
    [tr('类别','Category'),nm(FurnishProducts.kind(product))],
    [tr('品牌','Brand'),identity?.brand],
    [tr('型号','Model'),identity?.model],
  ];
  return `<span class="furniture-identification">${fields.filter(([,value])=>typeof value==='string'&&value.trim()).map(([label,value])=>
    `<span class="identification-field"><span>${label}</span> <span>${esc(value)}</span></span>`).join('')}</span>`;
}
function catalogDisplayName(name,model){
  const title=nm(name),suffix=model?' · '+model:'';
  return suffix&&title.endsWith(suffix)?title.slice(0,-suffix.length):title;
}
const itemCard = (it, ci, ii) => { const [t,n,w,d,,,,cid] = it, price=FurnishCatalogData.itemPrice(it), pad = Math.max(w,d)*.08, source=cid?store.custom.find(c=>c.id===cid):null;
  const fabric=FurnishCatalogData.itemFabricEstimate(it),h=FurnishCatalogData.itemHeight(it),favorite=catalogFavorites.has(FurnishCatalogData.itemKey(it)),knownPrice=Number.isFinite(price)&&(!!cid||price>0);
  const identity=source??FurnishCatalogData.itemIdentity(it);
  const title=catalogDisplayName(n,cid?null:identity?.model);
  return `<div class="item ${cid ? 'custom' : ''}${window.FurnishCatalog?.isCandidate(it)?' replacement-picked':''}" data-key="${ci}:${ii}" title="${esc(nm(n))} · ${tr('点击添加，或拖到平面图中的指定位置', 'Click to add, or drag onto the plan')}">
    <div class="catalog-card-tools"><button class="catalog-favorite" data-favorite aria-pressed="${favorite}" aria-label="${esc(tr(favorite?'取消收藏':'收藏到本机',favorite?'Remove favorite':'Save favorite on this device'))}">${ico('heart')}</button>${cid?`<button class="del" data-cdel="${cid}" title="${tr('从「我的家具」删除','Remove from My Items')}">${ico('x')}</button>`:''}</div>
    <div class="catalog-item-thumb"><svg aria-hidden="true" viewBox="${-w/2-pad} ${-d/2-pad} ${w+2*pad} ${d+2*pad}">${catalogPlanSVG(it)}</svg></div><b class="catalog-item-name">${esc(title)}</b>
    ${furnitureIdentification(t,identity)}
    ${FurnishProducts.supports({type:t},'curtainDrive')?'<small>'+tr('默认手动 · 可选电机','Manual by default · optional motor')+'</small>':''}
    <div class="catalog-item-spec"><small>${w}×${d} <span>mm</span></small><small>${tr('高','H')} ${Number.isFinite(h)?h+' mm':tr('待核对','Unknown')}</small></div>
    <div class="catalog-item-price"><span>${tr('参考','Ref.')}</span><strong>${knownPrice?(fabric?FurnishProject.purchaseMoney(fabric.rate)+'/m':FurnishProject.purchaseMoney(price)):tr('未录入','Unknown')}</strong></div><button class="catalog-details" data-catalog-details>${tr('查看规格','Details')} <span aria-hidden="true">↗</span></button></div>`; };
function syncCatalogControls(){
  const placed=libUI.mode==='placed';
  $('#catalog-placed-tab').disabled=!!window.FurnishCatalog?.active();
  for(const tab of document.querySelectorAll('#catalog-tabs [role="tab"]')){
    const selected=tab.dataset.mode===libUI.mode;
    tab.setAttribute('aria-selected',String(selected));
    tab.tabIndex=selected?0:-1;
    if(selected)$('#lib').setAttribute('aria-labelledby',tab.id);
  }
  $('#catalog-collections').setAttribute('aria-label',tr('浏览范围','Browse collection'));
  for(const id of ['catalog-filters','addCustom','catalog-density']){const control=$('#'+id);if(control)control.hidden=placed;}
  $('#catalog-collections').closest('label').hidden=placed;
  document.querySelectorAll('#catalog-collections [data-collection]').forEach(b=>{
    b.selected=b.dataset.collection===libUI.collection;
    b.textContent=tr(...({all:['产品库','Product library'],favorites:['本机收藏','Favorites'],custom:['我的家具','My items']}[b.dataset.collection]));
  });
  $('#catalog-reset').textContent=tr('清除筛选','Clear filters');
}
function buildLib(){
  syncCatalogControls();
  const panels=ui.planMode==='electrical';
  $('#lib').toggleAttribute('data-panel-library',panels);
  if(!panels&&libUI.mode==='placed'){window.FurnishCurrentFurniture?.render();return;}
  const q = libUI.q.trim().toLowerCase();
  let count=0;
  let html = !panels&&catalogUnfiltered() ? recentsHTML() : '';
  const library=libAll(),keys=new Map(library.flatMap((c,ci)=>c.items.map((it,ii)=>[it,[ci,ii]]))),preferred=window.FurnishCatalog?.preferredCategory(),preferredItems=new Set(library.find(c=>c.cat===preferred)?.items||[]);
  const sections=catalogNavigation(library).flatMap(g=>g.children.filter(c=>libUI.cat==='all'||libUI.cat===g.id||libUI.cat===c.id).map(c=>({...c,heading:tr(g.name,g.en)+' · '+tr(c.name,c.en)})));
  if(panels){
    const cards=[];
    for(const [item,[ci,ii]] of keys)if(FurnishElectrical.panel({type:item[0]}))cards.push(itemCard(item,ci,ii));
    count=cards.length;
    html='<h4 id="panel-library-title">'+tr('面板与插座','Switches & sockets')+' · '+count+'</h4><div class="lib-grid">'+cards.join('')+'</div>';
    $('#lib').setAttribute('aria-labelledby','panel-library-title');
  }else{
    sections.sort((a,b)=>Number(b.items.some(it=>preferredItems.has(it)))-Number(a.items.some(it=>preferredItems.has(it)))).forEach(c=>{
     const cards=c.items.filter(it=>FurnishCatalogData.matches(it,{query:q,maxWidth:Number($('#catalog-max-w')?.value),maxDepth:Number($('#catalog-max-d')?.value),use:libUI.use},{name:nm(it[1]),...((store.custom||[]).find(s=>s.id===it[7])||{})})).map(it=>{count++;return itemCard(it,...keys.get(it));}).join('');
     if(cards)html+=`<h4>${esc(c.heading)}</h4><div class="lib-grid">${cards}</div>`;
    });
  }
  $('#catalog-result')?.replaceChildren(document.createTextNode(tr(`${count} 个条目` ,`${count} items`)));
  $('#lib').innerHTML = (html || `<div class="hint catalog-empty"><b>${tr('没有匹配的家具', 'No matching furniture')}</b><p>${tr(libUI.collection==='favorites'?'点击条目上的爱心，收藏常用家具；收藏保存在本机。':libUI.collection==='custom'?'可用右上角“自定义”创建自己的家具，或放宽筛选条件。':'试试其他关键词，或清除分类、用途与尺寸筛选。',libUI.collection==='favorites'?'Use the heart on an item to save it on this device.':libUI.collection==='custom'?'Create an item with Custom, or clear the filters.':'Try other keywords or clear the filters.')}</p><button class="btn outline" data-catalog-reset>${tr('清除筛选','Clear filters')}</button></div>`) +
    `<div class="hint">${tr(
    '单击后在画布落位，或直接拖入。Shift 连续放置，Esc 取消。','Click then place, or drag onto the canvas. Shift repeats. Esc cancels.')} </div>`;
  document.querySelectorAll('#lib .item').forEach(el => el.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button')) return;
    libDrag = {el, id:e.pointerId, sx:e.clientX, sy:e.clientY, it:itemOf(el), ghost:null};
  }));
  for(const card of document.querySelectorAll('#lib .item')){
    card.tabIndex=0;card.setAttribute('role','button');
    card.onkeydown=e=>{if(e.target===card&&['Enter',' '].includes(e.key)){e.stopPropagation();e.preventDefault();startPlacement(itemOf(card));}};
  }
  if(window.FurnishCatalog?.active())document.querySelectorAll('#lib .item').forEach(el=>{el.tabIndex=0;el.setAttribute('role','button');el.title='选择此家具预览替换';el.onkeydown=e=>{if(e.target===el&&['Enter',' '].includes(e.key)){e.preventDefault();window.FurnishCatalog.choose(itemOf(el));}};});
  document.querySelectorAll('#lib [data-favorite]').forEach(b=>b.onclick=()=>toggleCatalogFavorite(itemOf(b.closest('.item'))));
  document.querySelectorAll('#lib [data-catalog-details]').forEach(b=>b.onclick=()=>window.FurnishCatalog?.details(itemOf(b.closest('.item'))));
  $('#lib [data-catalog-reset]')?.addEventListener('click',()=>{resetCatalogFilters();buildCats();buildLib();});
  if($('#catalog-filter-label'))$('#catalog-filter-label').textContent=catalogCategoryLabel();
  if($('#catalog-use')){const value=libUI.use;$('#catalog-use').innerHTML=`<option value="all">${tr('全部用途','All uses')}</option>`+FurnishCatalogData.uses.map(([id,zh,en])=>`<option value="${id}">${tr(zh,en)}</option>`).join('');$('#catalog-use').value=value;}
  document.querySelectorAll('#lib [data-cdel]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    openDialog({title:tr('删除家具库条目','Delete catalog item'),body:'<p>'+tr('已摆放家具会保留。可识别来源的家具也会保留原始规格与参考价格。','Placed furniture and identified original specifications are retained.')+'</p>',actions:[{label:tr('取消','Cancel')},{label:tr('删除库条目','Delete catalog item'),cls:'danger',fn:()=>{
      const c=store.custom.find(c=>c.id===b.dataset.cdel);
      const retain=work=>{for(const f of work?.furniture||[])if(FurnishDesign.catalogSource(f,store.custom)===c){f.catalogId=c.id;f.catalogSnapshot=FurnishDesign.catalogSnapshot(c);}};
      if(c){[state,...Object.values(store.work||{}),...(store.designs||[]).map(d=>d.work),...hist.map(h=>h.data)].forEach(retain);for(const stack of [undoStack,redoStack])for(let i=0;i<stack.length;i++){const work=readFrame(stack[i]);retain(work);stack[i]=historyFrame(JSON.stringify(work),stack[i-1]);}persistHistory();}store.custom=store.custom.filter(c=>c.id!==b.dataset.cdel);save();buildCats();buildLib();return true;
    }}]});
  });
}
const itemOf = el => { const [ci, ii] = el.dataset.key.split(':').map(Number); return libAll()[ci].items[ii]; };

// 家具库拖放：用 pointer 事件实现（iPad 上 HTML5 拖放不可靠）。
// 列表设置了 touch-action:pan-y，竖向滑动交给浏览器滚动（会触发 pointercancel），横向拖动才开始拖放。
let pendingPlacement=null;
function cancelPlacement(){
  if(!pendingPlacement)return;
  pendingPlacement.ghost.remove();pendingPlacement=null;syncModeHint();
}
function startPlacement(it){
  if(window.FurnishCatalog?.active())return FurnishCatalog.choose(it);
  cancelPlacement();setTool('select');closeFabEditor(false);
  const ghost=document.createElement('div');ghost.id='ghost';ghost.hidden=true;
  ghost.innerHTML=`<svg viewBox="${-it[2]/2} ${-it[3]/2} ${it[2]} ${it[3]}">${catalogPlanSVG(it)}</svg>`;
  document.body.append(ghost);
  pendingPlacement={it,ghost,owner:state,mode:ui.planMode};
  $('#tool-status').textContent=tr('待放置','Placing');
  drawer('lib',false);
  const hint=$('#modehint');hint.textContent=nm(it[1])+tr(' · 点击画布放置 · Shift 连续 · Esc 取消',' · Click to place · Shift repeats · Esc cancels');hint.classList.add('show');
}
function placementPoint(e){
  const {owner,mode}=pendingPlacement;
  if(owner!==state||mode!==ui.planMode||ui.tool!=='select'||!$('#dlg').hidden){cancelPlacement();return;}
  return dropPoint(e.clientX,e.clientY);
}
window.addEventListener('pointermove',e=>{
  if(!pendingPlacement)return;
  const {it,ghost}=pendingPlacement,point=placementPoint(e);
  ghost.hidden=!point;if(!point)return;
  const scale=point.s||.05;
  Object.assign(ghost.style,{width:it[2]*scale+'px',height:it[3]*scale+'px',left:e.clientX+'px',top:e.clientY+'px',opacity:'.6'});
},true);
window.addEventListener('pointerdown',e=>{
  if(!pendingPlacement)return;
  if(e.button!==0||!e.target.closest?.('#plan,#view3d canvas')){cancelPlacement();return;}
  e.preventDefault();e.stopImmediatePropagation();
  if(placementPoint(e))pendingPlacement.pointer=e.pointerId;
},true);
window.addEventListener('pointerup',e=>{
  if(!pendingPlacement||pendingPlacement.pointer!==e.pointerId)return;
  e.preventDefault();e.stopImmediatePropagation();
  const {it}=pendingPlacement,p=placementPoint(e);cancelPlacement();
  if(p){addItem(it,p.x,p.y);if(e.shiftKey&&$('#dlg').hidden)startPlacement(it);}
},true);
window.addEventListener('pointercancel',cancelPlacement);
window.addEventListener('blur',cancelPlacement);
window.addEventListener('keydown',e=>{
  if(!pendingPlacement||e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancelPlacement();}
  else if(!['Shift','Alt','Control','Meta'].includes(e.key))cancelPlacement();
},true);
let libDrag = null;
// 屏幕坐标 → 户型坐标（mm）。2D 取平面图坐标，3D 取射线与地面的交点；s = 该处每 mm 的屏幕像素数
function dropPoint(x, y){
  const r = $('#stage').getBoundingClientRect();
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
  if (!document.elementFromPoint(x,y)?.closest('#plan,#view3d canvas'))return null;
  if (is3D()&&document.elementFromPoint(x,y)?.closest('#view3d')) return window.View3D?.groundAt(x, y) || null;
  const canvas=svg.getBoundingClientRect();if(x<canvas.left||x>canvas.right||y<canvas.top||y>canvas.bottom)return null;
  const p = toMM({clientX:x, clientY:y}); return {x:p.x, y:p.y, s:view.s};
}
addEventListener('pointermove', e => {
  if (!libDrag || e.pointerId !== libDrag.id) return;
  if(window.FurnishCatalog?.active())return;
  const {it} = libDrag;
  if (!libDrag.ghost){
    if (Math.hypot(e.clientX-libDrag.sx, e.clientY-libDrag.sy) < TAP) return;
    const g = libDrag.ghost = document.createElement('div'); g.id = 'ghost';
    g.innerHTML = `<svg viewBox="${-it[2]/2} ${-it[3]/2} ${it[2]} ${it[3]}">${catalogPlanSVG(it)}</svg>`;
    document.body.appendChild(g); libDrag.el.classList.add('dragging');
  }
  // 幽灵图按落点处的比例显示真实大小（3D 中近大远小）
  const g = libDrag.ghost, s = Math.max(dropPoint(e.clientX, e.clientY)?.s || (is3D() ? .05 : view.s), .02);
  Object.assign(g.style, {width:Math.max(28, it[2]*s)+'px', height:Math.max(20, it[3]*s)+'px', left:e.clientX+'px', top:e.clientY+'px'});
  const lib = $('aside.lib');
  if (narrow() && lib.classList.contains('open') && e.clientX > lib.getBoundingClientRect().right) drawer(null);   // 拖出抽屉后自动收起
});
function endLibDrag(e, ok){
  if (!libDrag || e.pointerId !== libDrag.id) return;
  const d = libDrag; libDrag = null;
  d.el.classList.remove('dragging');
  if(window.FurnishCatalog?.active()){d.ghost?.remove();if(ok&&Math.hypot(e.clientX-d.sx,e.clientY-d.sy)<TAP)window.FurnishCatalog.choose(d.it);return;}
  if (d.ghost){
    d.ghost.remove();
    if (!ok) return;
    const p = dropPoint(e.clientX, e.clientY);
    if (p) addItem(d.it, p.x, p.y);
    else if (is3D() && e.clientX > $('#stage').getBoundingClientRect().left) toast(tr('请拖到地面上', 'Drop it on the floor'));
    return;
  }
  if (!ok) return;
  startPlacement(d.it);
}
addEventListener('pointerup', e => endLibDrag(e, true));
addEventListener('pointercancel', e => endLibDrag(e, false));

/* ======================= 杂项 ======================= */
// 提示条；act = {label, fn} 时带一个操作按钮（如「撤销」），显示更久
let toastT;
function toast(msg, act){
  const t = $('#toast'); t.textContent = msg; t.classList.toggle('act', !!act);
  if (act){ const b = document.createElement('button'); b.textContent = act.label; b.onclick = () => { t.classList.remove('show', 'act'); act.fn(); }; t.appendChild(b); }
  t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show', 'act'), act ? 5000 : 1800);
}

/* ======================= 户型切换 ======================= */
function setPlan(id){
  const p = PLANS.find(q => q.id === id);
  if (!p || p.id === PLAN.id) return;
  save();
  PLAN = p; applyPlanData();
  store.planId = p.id;
  state = store.work[p.id] || (store.work[p.id] = freshWork(p));
  state.open = state.open || {}; state.furniture = sanitizeFurn(state.furniture, p);
  undoStack.length = 0; redoStack.length = 0; ui.sel = null; ui.mA = null; ui.mCur = null; hoverRoom = '';
  save();
  buildDefs(); buildLib(); renderOpenings(); renderDims(); fitView(); renderAll(); buildPlanList(); renderDesigns();
  window.View3D?.replan();
  if(location.protocol==='file:'&&p.customDraft&&window.FurnishModelAssets){
    Promise.resolve(window.FurnishModelAssets.discover(p.id)).then(()=>window.FurnishModelAssets.ready()).then(()=>{
      if(PLAN.id!==p.id)return;
      furnitureRenderErrors.clear();renderAll({replan:true});
    }).catch(error=>toast(error.message));
  }
  toast(tr(`已切换到「${nm(p.name)}」`, `Switched to "${nm(p.name)}"`));
}
function planThumb(p,highlight){
  let xs = [], ys = [];
  p.walls.forEach(w => { xs.push(w[0], w[2]); ys.push(w[1], w[3]); });
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = 140;
  const rooms = p.rooms.filter(r => r.counted !== false)
    .map(r => `<polygon points="${r.poly.map(q => q.join(',')).join(' ')}" fill="#cbbFa8" opacity=".5"/>`).join('');
  const walls = p.walls.map(w =>
    `<rect x="${w[0]}" y="${w[1]}" width="${w[2]-w[0]}" height="${w[3]-w[1]}" fill="${w[4]==='b' ? '#2b2824' : w[4]==='e' ? '#57514a' : '#9b9285'}" stroke="#eee" stroke-width="15" stroke-dasharray="${w[4]==='b'?'30 20':w[4]==='e'?'100 30':''}"/>`).join('');
  const finishes=(p.wallFinish?.solids||[]).filter(s=>s.bottom===0).map(({rect:r})=>`<rect x="${r[0]}" y="${r[1]}" width="${r[2]-r[0]}" height="${r[3]-r[1]}" fill="#d5c2a2"/>`).join('');
  return `<svg viewBox="${x0-pad} ${y0-pad} ${x1-x0+2*pad} ${y1-y0+2*pad}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${rooms}${walls}${finishes}${highlight?`<polygon class="survey-plan-highlight" points="${highlight.map(point=>point.join(',')).join(' ')}"/>`:''}</svg>`;
}
function buildPlanList(){
  renderGallery();
}
// 户型库：按居室筛选的卡片画廊（户型多了以后下拉菜单不好找）
const CN_NUM = {一:1, 两:2, 二:2, 三:3, 四:4, 五:5};
const bedsOf = p => p.customDraft?p.rooms.filter(r=>FurnishDesign.inferUse(r,(p.id===PLAN.id?state:store.work[p.id])?.rooms?.[r.id])==='bedroom').length:/开间/.test(p.name)?0:CN_NUM[(p.name.match(/([一两二三四五])室/)||[])[1]]??(/三居/.test(p.name)?3:1);
const bathsOf = p => p.customDraft?p.rooms.filter(r=>FurnishDesign.inferUse(r,(p.id===PLAN.id?state:store.work[p.id])?.rooms?.[r.id])==='bathroom').length:CN_NUM[(p.name.match(/([一两二三])卫/)||[])[1]]??1;
const netOf = p => p.rooms.filter(r => r.counted !== false).reduce((a, r) => a + area(r.poly), 0);
let galleryF = 'all';
function openProjectIdentity(){
  if(window.FurnishProjectMenu?.available())FurnishProjectMenu.toggle();
  else openPlans();
}
function openPlans(){
  if($('.app').classList.contains('project-home-open')){setProjectLibrary($('#project-home-library').hidden);return;}
  openDialog({title:tr('户型库', 'Floor Plans'),wide:true,body:'<div id="gallery"></div>',onOpen:renderGallery});
}
function setProjectLibrary(open){
  const library=$('#project-home-library');
  if(library.hidden===!open)return;
  library.hidden=!open;
  $('[data-project-action="source-library"]')?.setAttribute('aria-expanded',String(open));
  if(!window.FurnishProjectMenu?.available())$('#project-identity').setAttribute('aria-expanded',String(open));
  if(open)renderGallery($('#project-gallery'));
}
function renderGallery(el=$('#gallery')||$('#project-home-library:not([hidden]) #project-gallery')){
  if(!el)return;
  const inDialog=el.id==='gallery';
  const F = [['all', '全部', 'All'], ['1', '开间 · 一居', 'Studio · 1BR'], ['2', '两居', '2BR'], ['3', '三居', '3BR'], ['4', '四居及以上', '4BR+']];
  const ok = p => galleryF === 'all' || (galleryF === '1' ? bedsOf(p) <= 1 : galleryF === '4' ? bedsOf(p) >= 4 : bedsOf(p) === +galleryF);
  const sortArea=p=>!inDialog&&p.id===PLAN.id?-1:netOf(p);
  const list=PLANS.filter(ok).sort((a,b)=>sortArea(a)-sortArea(b));
  const filters=`<div class="chiprow gfil">${F.map(([k, zh, en]) => `<button class="btn chip ${galleryF === k ? 'on' : ''}" data-gf="${k}" aria-pressed="${galleryF===k}">${tr(zh, en)} <small>${PLANS.filter(p => k === 'all' || (k === '1' ? bedsOf(p) <= 1 : k === '4' ? bedsOf(p) >= 4 : bedsOf(p) === +k)).length}</small></button>`).join('')}</div>`;
  const heading=inDialog?filters:`<header class="project-library-header"><h2 id="project-home-library-title">${tr('户型库','Floor plans')}</h2>${filters}</header>`;
  el.innerHTML=`${heading}
    <div class="ggrid">${list.map(p => { const n = store.work[p.id]?.furniture?.length, on = p.id === PLAN.id;
      const placement=n==null?tr('默认布置','Default layout'):tr(`已布置 ${n} 件`,`${n} items placed`);
      const status=inDialog&&n!=null?tr(' · 自动保存',' · autosaved'):'';
      return `<article class="gentry"><button class="gcard ${on ? 'on' : ''}" data-plan="${p.id}">
        <div class="gthumb">${planThumb(p)}${on ? `<i class="gcur">${tr('当前', 'Current')}</i>` : ''}</div>
        <b>${esc(nm(p.name))}</b>
        <div class="gtags"><span>${bedsOf(p) ? tr(`${bedsOf(p)} 室`, `${bedsOf(p)} BR`) : tr('开间', 'Studio')}</span><span>${tr(`${bathsOf(p)} 卫`, `${bathsOf(p)} BA`)}</span><span>${netOf(p).toFixed(1)} m²</span></div>
        <small>${placement}${status}</small></button><div class="actions"><button class="btn" data-plan-export="${p.id}">导出</button>${p.id.startsWith('custom_')?`<button class="btn" data-plan-delete="${p.id}">删除</button>`:''}</div></article>`; }).join('')}</div>`;
  el.querySelectorAll('[data-gf]').forEach(b => b.onclick = () => {
    galleryF=b.dataset.gf;
    renderGallery(el);
    el.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  });
  el.querySelectorAll('[data-plan-export]').forEach(b=>b.onclick=()=>window.FurnishWorkspace.exportPlan(b.dataset.planExport));
  el.querySelectorAll('[data-plan-delete]').forEach(b=>b.onclick=()=>confirmLibraryDelete(b.dataset.planDelete,b));
  el.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => {
    if(inDialog)closeDialog();
    setPlan(b.dataset.plan);
    if(!inDialog){
      FurnishDesignUI.resumeProjectFlow();
      $('.project-stages [aria-current="step"]')?.focus({preventScroll:true});
    }
  });
}
function confirmLibraryDelete(id,button){
 const p=PLANS.find(p=>p.id===id);if(!p||!id.startsWith('custom_'))return;
 document.querySelectorAll('.gallery-delete-confirm').forEach(el=>{const actions=el.parentElement.querySelector('.actions');actions.hidden=false;actions.style.display='';el.parentElement.querySelector('.gcard').disabled=false;el.remove();});
 const card=button.closest('.gentry'),actions=button.parentElement,open=card.querySelector('.gcard');actions.hidden=true;actions.style.display='none';open.disabled=true;
 const panel=document.createElement('div');panel.className='gallery-delete-confirm';panel.setAttribute('role','group');panel.setAttribute('aria-label','确认删除户型');
 const designs=store.designs.filter(d=>d.planId===id).length;
 panel.innerHTML=`<h4>删除「${esc(p.name)}」？</h4><p>将移除此户型及其布置${designs?`、${designs} 份命名方案`:''}和历史快照。其他户型不受影响。导出文件可用于重新加载。</p><div class="actions"><button class="btn" data-delete-cancel>取消</button><button class="btn" data-delete-backup>导出备份</button><button class="btn danger" data-delete-confirm>确认删除</button></div>`;card.append(panel);
 const cancel=()=>{panel.remove();actions.hidden=false;actions.style.display='';open.disabled=false;button.focus({preventScroll:true});};
 panel.querySelector('[data-delete-cancel]').onclick=cancel;panel.querySelector('[data-delete-backup]').onclick=()=>window.FurnishWorkspace.exportPlan(id);panel.querySelector('[data-delete-confirm]').onclick=()=>deleteLibraryPlan(id);
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel();}});panel.querySelector('[data-delete-cancel]').focus({preventScroll:true});panel.scrollIntoView({block:'nearest'});
}
function deleteLibraryPlan(id){
 const p=PLANS.find(p=>p.id===id);if(!p||!id.startsWith('custom_'))return;
 if(PLAN.id===id)setPlan(PLANS.find(p=>p.id!==id).id);
 PLANS.splice(PLANS.findIndex(p=>p.id===id),1);store.customPlans=store.customPlans.filter(p=>p.id!==id);delete store.work[id];if(store.activeDesigns)delete store.activeDesigns[id];store.designs=store.designs.filter(d=>d.planId!==id);hist=hist.filter(h=>h.planId!==id);persistHistory();save();buildPlanList();renderDesigns();
}

/* ======================= 主题 ======================= */
const THEME_KEY = 'huxing-theme';
function curTheme(){ return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'; }
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
let themePreference='system';
try{const saved=localStorage.getItem(THEME_KEY);if(['light','dark'].includes(saved))themePreference=saved;}catch{}
systemTheme.addEventListener('change',()=>{if(themePreference==='system'&&!printTheme)setTheme('system',{persist:false});});
for(const button of document.querySelectorAll('[data-theme-choice]')){
  button.onclick=()=>setTheme(button.dataset.themeChoice);
  // Theme changes are view operations. Keep the pending field and its preview.
  button.onmousedown=e=>e.preventDefault();
}
$('#themeSystem').onclick=()=>setTheme('system');
function setTheme(preference,{redraw=true,persist=true}={}){
  const t=preference==='system'?(systemTheme.matches?'dark':'light'):preference;
  if(persist){themePreference=preference;try{localStorage.setItem(THEME_KEY,preference);}catch{}}
  for(const button of document.querySelectorAll('[data-theme-choice]'))button.setAttribute('aria-pressed',String(themePreference===button.dataset.themeChoice));
  $('#themeSystem').setAttribute('aria-pressed',String(themePreference==='system'));
  document.documentElement.dataset.theme = t;

  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = t === 'dark' ? '#0c0b09' : '#1b1916';
  PAL = t === 'dark' ? PAL_DARK : PAL_LIGHT;
  const b = $('#themeBtn'), q = $('#themeQuick'), next = t === 'dark' ? tr('亮色', 'Light') : tr('暗色', 'Dark');
  b.innerHTML = ico(t === 'dark' ? 'sun' : 'moon') + next; b.classList.toggle('on', t === 'dark');
  q.innerHTML = ico(t === 'dark' ? 'sun' : 'moon'); q.title = tr(`切换为${next}主题`, `Switch to ${next.toLowerCase()} theme`);
  if(redraw){buildDefs();withCanvasPlan(()=>{renderGrid();renderRooms();renderFurn();renderWalls();renderLabels();renderDims();renderMeasure();renderNotes();renderSel();});window.View3D?.retheme();}
}
$('#themeBtn').onclick = $('#themeQuick').onclick = () => setTheme(curTheme() === 'dark' ? 'light' : 'dark');

initializeHistorySharing();

/* ======================= 打印 ======================= */
let printTheme = null;
addEventListener('beforeprint', () => {
  printTheme = curTheme();
  if (printTheme === 'dark') setTheme('light',{persist:false});           // 打印输出固定用浅色
  if(is3D())applyView();
  const b = PLAN.bounds;
  svg.setAttribute('viewBox', `${b.x} ${b.y} ${b.w} ${b.h}`);
  // 打印抬头：方案名 + 面积表
  const tot = ROOMS.filter(r => r.counted !== false).reduce((a,r) => a + area(r.poly), 0);
  $('#printHead').innerHTML = `<h2>${esc(nm(PLAN.name))} · ${tr('装修方案','Design')}</h2>
    <div class="sub">${new Date().toLocaleString()} · ${tr('原始套内面积','Survey area')} ≈ ${fmt(tot)} m² · ${tr('家具','Items')} ${state.furniture.length}${tr(' 件','')}</div>
    <table>${ROOMS.map(r => `<tr><td style="padding-right:16px">${esc(nm(state.rooms[r.id].name))}${r.counted === false ? ' *' : ''}</td><td style="text-align:right">${roomAreaText(canvasEffectivePlan(),r.id)}</td></tr>`).join('')}</table>`;
});
addEventListener('afterprint', () => { printTheme=null;setTheme(themePreference,{persist:false}); applyView(); });
$('#printPlan').onclick = () => window.print();

/* ======================= 家具库：搜索 / 分类 / 最近使用 ======================= */
const libUI = {q:'',cat:'all',use:'all',mode:'add',collection:'all'};
const CATALOG_FAVORITES_KEY='huxing-catalog-favorites';
let catalogFavorites=(()=>{try{const rows=JSON.parse(localStorage.getItem(CATALOG_FAVORITES_KEY));return new Set(Array.isArray(rows)?rows.filter(v=>typeof v==='string').slice(0,1000).map(FurnishCatalogData.restoreFavoriteKey):[]);}catch{return new Set();}})();
function toggleCatalogFavorite(it){
 const key=FurnishCatalogData.itemKey(it),next=new Set(catalogFavorites);if(next.has(key))next.delete(key);else next.add(key);
 try{localStorage.setItem(CATALOG_FAVORITES_KEY,JSON.stringify([...next]));}catch{toast(tr('收藏保存失败，请检查浏览器存储空间。','Could not save favorites. Check browser storage.'));return;}
 catalogFavorites=next;buildCats();buildLib();
}
function catalogUnfiltered(){return libUI.mode==='add'&&libUI.collection==='all'&&libUI.cat==='all'&&libUI.use==='all'&&!libUI.q.trim()&&!$('#catalog-max-w')?.value&&!$('#catalog-max-d')?.value;}
function resetCatalogFilters({keepSearch=false}={}){
  libUI.cat='all';libUI.use='all';
  if(!keepSearch){libUI.q='';$('#libSearch').value='';}
  for(const id of ['catalog-max-w','catalog-max-d'])$('#'+id).value='';
}
const RECENT_KEY = 'huxing-recent';
const recentKey = n => typeof n==='string'?'legacy:'+n:n.catalogId?'catalog:'+n.catalogId:n.type+':'+n.name;
const findItem = n => { const matches=[];libAll().forEach((c,ci)=>c.items.forEach((it,ii)=>{if(typeof n==='string'?it[1]===n:n.catalogId?it[7]===n.catalogId:it[0]===n.type&&it[1]===n.name)matches.push([ci,ii]);}));return matches.length===1?matches[0]:null; };
let recents = (() => {
 try{
  const rows=JSON.parse(localStorage.getItem(RECENT_KEY));
  if(!Array.isArray(rows))return [];
  const result=[],seen=new Set();
  for(const row of rows){
   if(!row||typeof row!=='string'&&typeof row!=='object')continue;
   const entry=FurnishCatalogData.restoreRecentEntry(row),key=recentKey(entry);
   if(seen.has(key)||!findItem(entry))continue;
   seen.add(key);result.push(entry);
   if(result.length===8)break;
  }
  return result;
 }catch{return [];}
})();
function recentsHTML(){
  const L=libAll(),cards=recents.map(findItem).filter(Boolean).map(([ci,ii])=>itemCard(L[ci].items[ii],ci,ii)).join('');
  return cards?'<div id="recentSec"><h4>'+tr('最近使用','Recent')+'</h4><div class="lib-grid">'+cards+'</div></div>':'';
}
function pushRecent(it){
  const entry={type:it[0],name:it[1],...(it[7]?{catalogId:it[7]}:{})};
  recents=[entry,...recents.filter(n=>recentKey(n)!==recentKey(entry))].slice(0,8);
  try{localStorage.setItem(RECENT_KEY,JSON.stringify(recents));}catch(e){}
  if(catalogUnfiltered())buildLib();
}
function catalogNavigation(source=libAll()){
 const library=source.map(c=>({...c,items:c.items.filter(it=>libUI.collection==='custom'?!!it[7]:libUI.collection==='favorites'?catalogFavorites.has(FurnishCatalogData.itemKey(it)):true)}));
 return FurnishCatalogData.navigation(library);
}
function catalogCategoryLabel(){
 const labels=[];
 for(const g of catalogNavigation()){if(g.id===libUI.cat)labels.push(tr(g.name,g.en));else for(const c of g.children)if(c.id===libUI.cat)labels.push(tr(g.name,g.en)+' / '+tr(c.name,c.en));}
 if(libUI.use!=='all'){const use=FurnishCatalogData.uses.find(u=>u[0]===libUI.use);if(use)labels.push(tr(use[1],use[2]));}
 const w=$('#catalog-max-w')?.value,d=$('#catalog-max-d')?.value;
 if(w)labels.push(tr('宽 ≤ ','W ≤ ')+w+' mm');if(d)labels.push(tr('深 ≤ ','D ≤ ')+d+' mm');
 return labels.length?tr('筛选 · ','Filter · ')+labels.join(' · '):tr('筛选 · 分类 / 用途 / 尺寸','Filter · category / use / size');
}
function buildCats(){
 const groups=catalogNavigation(),ids=['all',...groups.flatMap(g=>[g.id,...g.children.map(c=>c.id)])];
 if(!ids.includes(libUI.cat))libUI.cat='all';
 const count=g=>g.children.reduce((n,c)=>n+c.items.length,0),owner=groups.find(g=>g.id===libUI.cat||g.children.some(c=>c.id===libUI.cat));
 const button=(id,label,n,active=libUI.cat===id)=>`<button type="button" class="btn ${active?'on':''}" aria-pressed="${active}" data-cat="${id}"><span>${esc(label)}</span><small>${n}</small></button>`;
 $('#libCats').innerHTML=button('all',tr('全部分类','All categories'),groups.reduce((n,g)=>n+count(g),0))+`<div class="catalog-parent-grid">${groups.map(g=>button(g.id,tr(g.name,g.en),count(g),g===owner)).join('')}</div>`+(owner&&owner.children.length>1?`<div class="catalog-child-group"><div>${esc(tr(owner.name,owner.en))}</div>${button(owner.id,tr('全部','All')+' · '+tr(owner.name,owner.en),count(owner))}<div class="catalog-child-grid">${owner.children.map(c=>button(c.id,tr(c.name,c.en),c.items.length)).join('')}</div></div>`:'');
 document.querySelectorAll('#libCats [data-cat]').forEach(b=>b.onclick=()=>{libUI.cat=b.dataset.cat;buildCats();buildLib();if(narrow()&&b.dataset.cat.includes('/'))$('#catalog-filters').open=false;});
}


/* ======================= 2D / 3D 切换 ======================= */
let viewMode = '2d', switching = false;
const is3D = () => viewMode !== '2d';
// Both viewports use the same selection and workspace. Only navigation is local.
let firstSplit=true,splitRatio=.5,stacked=false,viewportInput='plan',splitDrag=null;
const splitView=()=>viewMode==='split';
const planVisible=()=>viewMode!=='3d';
const sceneInput=()=>is3D()&&(!splitView()||viewportInput==='scene');
const separator=$('#view-divider');
function splitLayout(ratio=splitRatio){
  splitRatio=Math.min(.75,Math.max(.25,ratio));
  $('#stage').style.setProperty('--split',splitRatio*100+'%');
  separator.setAttribute('aria-valuenow',Math.round(splitRatio*100));
  separator.setAttribute('aria-orientation',stacked?'horizontal':'vertical');
  document.body.classList.toggle('stacked',stacked);
  document.body.classList.toggle('linked',splitView());
  for(const b of document.querySelectorAll('#viewSeg [data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===viewMode));
}
$('#stack-views').onclick=()=>{stacked=!stacked;splitLayout();};
separator.ondblclick=()=>splitLayout(.5);
separator.onpointerdown=e=>{
 if(e.button||splitDrag)return;
 separator.focus();separator.setPointerCapture(e.pointerId);
 splitDrag={id:e.pointerId,ratio:splitRatio,rect:$('#stage').getBoundingClientRect()};
};
separator.onpointermove=e=>{
 if(splitDrag?.id!==e.pointerId)return;
 const r=splitDrag.rect;
 splitLayout(stacked?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width);
};
separator.onpointerup=()=>splitDrag=null;
separator.onlostpointercapture=separator.onpointercancel=()=>{if(splitDrag)splitLayout(splitDrag.ratio);splitDrag=null;};
separator.onkeydown=e=>{
 if(e.key==='Escape'&&splitDrag)separator.onpointercancel();
 else if(e.key==='Home'||e.key==='Enter')splitLayout(.5);
 else if(e.key.startsWith('Arrow'))splitLayout(splitRatio+(['ArrowLeft','ArrowUp'].includes(e.key)?-.01:.01));
 else return;
 e.stopPropagation();e.preventDefault();
};
for(const type of ['pointerdown','focusin','wheel'])window.addEventListener(type,e=>{
 if(!splitView())return;
 if(e.target.closest?.('#view3d,#modes3d,#vMeasure,#vCamera,#vElevation'))viewportInput='scene';
 else if(e.target.closest?.('#plan,#tools,#zoomHud'))viewportInput='plan';
},{capture:true,passive:true});

const TIPS = () => COARSE
  ? {'2d':tr('点或拖动家具库添加 · 单指拖动平移 · 双指缩放 · 选中家具后底部工具条可旋转 / 复制 / 删除', 'Tap or drag from the library · 1 finger pans · pinch zooms · bottom bar rotates / duplicates / deletes'),
     '3d':tr('单指旋转 · 双指缩放 / 平移 · 点家具或地面编辑 · 点门开关', '1 finger orbits · 2 fingers zoom / pan · tap furniture or floor to edit · tap doors to open')}
  : {'2d':tr('拖动家具到平面图 · 触摸板双指平移／捏合缩放 · 鼠标滚轮缩放 · ? 操作设置', 'Drag furniture onto the plan · touchpad scroll pans / pinch zooms · mouse wheel zooms · ? controls'),
     '3d':tr('3D 场景与平面方案实时同步 · 右侧面板修改会立即生效 · T 返回 2D', '3D stays in sync with the plan · panel edits apply instantly · T for 2D')};
async function setView(m){
  if (m === viewMode || switching) return;
  if(m==='2d'&&window.FurnishMaterialUI?.dirty()&&!FurnishMaterialUI.requestClose())return;
  closeFabEditor(false);
  if (!window.View3D) return toast(tr('当前浏览器不支持 3D 场景', '3D is not supported in this browser'));
  switching = true; document.body.classList.add('busy');
  try {
    if (m !== '2d'){
      const entering=!is3D();
      if(!entering){
        viewMode=m;viewportInput=m==='split'?'plan':'scene';splitLayout();
        applyView();renderPanel();return;
      }
      if(ui.planMode==='lighting')FurnishElectricalUI.setMode('furniture');
      const indicator=$('#view3d-loading');
      const showLoading=()=>{indicator.hidden=false;};
      const slow=setTimeout(showLoading,150);
      try{
        await window.FurnishModelAssets?.discover(PLAN.id);
        await window.FurnishModelAssets?.ready();
        await window.View3D.load();
        viewMode=m;viewportInput=m==='split'?'plan':'scene';splitLayout();
        if(ui.tool!=='select')setTool('select');
        ui.mA=null;
        document.body.classList.add('m3d');
        await window.View3D.enter(showLoading);
      }finally{clearTimeout(slow);indicator.hidden=true;}
    } else { window.FurnishMaterialUI?.close();viewMode = m; splitLayout();document.body.classList.remove('m3d'); await window.View3D.exit(); applyView(); flushSelectionPanel(); }

  } catch(e) {
    console.error(e);
    viewMode = '2d'; splitLayout();document.body.classList.remove('m3d');
    toast(tr('3D 引擎加载失败', 'Failed to load the 3D engine'));
  } finally {
    splitLayout();
    if(splitView()&&firstSplit){firstSplit=false;fitView();}
    $('#tip').textContent=splitView()?tr('点选任一视口 · 拖动分隔线 · 双击等分','Select in either view · Drag divider · Double-click to reset'):TIPS()[viewMode];
    switching = false; document.body.classList.remove('busy');renderFab();
    if(window.FurnishElectricalUI?.active()){renderPanel();FurnishElectricalUI.afterRender();}
    window.FurnishCatalog?.afterRender();window.FurnishCatalog?.afterView();
  }
}
document.querySelectorAll('.menu-pop .btn').forEach(b => b.addEventListener('click', () => {
  if (b.closest('#viewport-advanced-quality')) return;
  const menu = b.closest('details.menu');
  if (menu) menu.open = false; // Some controls are later moved into the canvas toolbar.
}));
const qualityToggle=$('#viewport-quality-toggle'),qualityEffects=$('#viewport-quality-effects');
function setAdvancedQualityOpen(open){
  qualityEffects.hidden=!open;
  qualityToggle.setAttribute('aria-expanded',String(open));
}
qualityToggle.onclick=()=>setAdvancedQualityOpen(qualityEffects.hidden);
$('#showMenu').addEventListener('toggle',e=>{
  if(!e.currentTarget.open)setAdvancedQualityOpen(false);
});
document.querySelectorAll('#viewSeg .btn').forEach(b => b.onclick = () => setView(b.dataset.view));
['pointerenter', 'pointerdown', 'focusin'].forEach(t => $('#viewSeg').addEventListener(t, () => window.View3D?.load().catch(() => {}), {once:true}));

document.querySelectorAll('#tools .btn').forEach(b => b.onclick = () => setTool(b.dataset.tool));
function setLayer(k, v){
  ui.layers[k] = v; saveUI(); syncLayerBtns();
  if (k === 'dims') $('#gDims').setAttribute('display', ui.layers.dims ? 'inline' : 'none');
  else if (k === 'clear' || k === 'directions') renderSel();
  else if (k === 'floorSteps') window.View3D?.refreshFloorStepLabels();
  else if (!['wallSnap','guides','sceneDragSnap','sceneDragCollision'].includes(k)) renderAll();
}
function syncLayerBtns(){
  const toggle=$('#selection-clearances');if(toggle)toggle.checked=ui.layers.clear;
  document.querySelectorAll('[data-layer]').forEach(b => {
    const on=!!ui.layers[b.dataset.layer];
    b.classList.toggle('on',on);
    if(b.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',String(on));
  });
  document.querySelectorAll('[data-grid]').forEach(b => b.classList.toggle('on', +b.dataset.grid === ui.grid));
}
document.querySelectorAll('[data-layer]').forEach(b => b.onclick = () => setLayer(b.dataset.layer, !ui.layers[b.dataset.layer]));
document.querySelectorAll('[data-grid]').forEach(b => b.onclick = () => { ui.grid = +b.dataset.grid; saveUI(); syncLayerBtns(); });
$('#furnHidden').onclick = () => setLayer('furn', true);
$('#resetBtn').onclick = $('#resetMenu').onclick = () => openReset();
$('#view-navigation').innerHTML=navigationInput('view-navigation-input');
$('#view-navigation-input').onchange=updateNavigationInput;
$('#helpBtn').onclick = () => openHelp();
$('#addCustom').onclick = () => openCustom();
$('#exportCsv').onclick = exportCSV;
$('#zoomIn').onclick = () => zoomCenter(1.25);
$('#zoomOut').onclick = () => zoomCenter(.8);
// 点比例在常用出图比例间循环（取比当前更小的下一档，到头回到最大）
$('#hudRatio').onclick = () => { const cur = 1/(view.s*PX_MM), steps = [50, 60, 100, 200]; setRatio(steps.find(r => r > cur + 1) || steps[0]); };
$('#fit').onclick = fitView;
$('#s60').onclick = () => { setRatio(60); toast(tr('已按 1:60 显示（与原始户型图同比例）', 'Showing at 1:60 (same scale as the original plan)')); };
$('#s100').onclick = () => setRatio(100);
$('#undo').onclick = undo; $('#redo').onclick = redo;
$('#clearAll').onclick = clearLayout;

/* 全屏：标准 API + Safari（iPad）的 webkit 前缀版本 */
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
function toggleFullscreen(){
  const de = document.documentElement;
  if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else {
    const req = de.requestFullscreen || de.webkitRequestFullscreen;
    if (!req) return toast(tr('当前浏览器不支持网页全屏，可在 Safari 中「添加到主屏幕」后以全屏方式打开', 'Fullscreen is not supported here — in Safari, use "Add to Home Screen" to open it fullscreen'));
    Promise.resolve(req.call(de)).catch(() => toast(tr('无法进入全屏', 'Could not enter fullscreen')));
  }
}
function syncFullscreen(){
  const on = !!fsEl(), b = $('#fullscreen');
  b.title = (on ? tr('退出全屏', 'Exit fullscreen') : tr('全屏', 'Fullscreen')) + ' (Shift+F)';
  b.setAttribute('aria-pressed', on);
}
$('#fullscreen').onclick = toggleFullscreen;
['fullscreenchange', 'webkitfullscreenchange'].forEach(t => document.addEventListener(t, syncFullscreen));
// 已从主屏幕以独立 App 方式打开时本就是全屏，隐藏按钮
if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) $('#fullscreen').hidden = true;
$('#tgLib').onclick = () => drawer('lib');
$('#tgPanel').onclick = () => drawer('panel');
// 菜单在顶栏偏左（如户型菜单、折行后的文件菜单）时改为左对齐，避免弹出层超出屏幕
document.querySelectorAll('details.menu').forEach(m => m.addEventListener('toggle', () => {
  if (!m.open) return;
  const pop = m.querySelector('.menu-pop'); pop.classList.remove('pop-left');
  if (pop.getBoundingClientRect().left < 8) pop.classList.add('pop-left');
}));
// 触屏上点菜单以外的地方收起下拉菜单
document.addEventListener('pointerdown', e => { document.querySelectorAll('details.menu').forEach(m => { if (m.open && !m.contains(e.target)) m.open = false; }); });
matchMedia('(max-width:1100px)').addEventListener('change', () => {
  drawer(null);
  renderPropertyPeek();
});
drawer(null);                                  // 恢复上次的面板收起状态
$('#exportPng').onclick = exportPNG;
$('#exportJson').onclick = () => download(tr('户型装修方案', 'floor-plan-design') + '-' + PLAN.id + '.json',
  new Blob([JSON.stringify({plan:PLAN.id, name:PLAN.name, ...state}, null, 2)], {type:'application/json'}));
$('#fileIn').onchange = e => {
  const file = e.target.files[0]; if (!file) return;
  file.text().then(txt => {
    try {
      if (file.size > 30e6) throw 'size';
      const s = JSON.parse(txt);
      if(s.architecture&&s.plan&&s.plan!==s.architecture.draft?.id)throw Error('方案户型编号与原始结构不一致');
      const lockedOriginal=store.work[s.architecture?.draft?.id||s.plan]?.architecture;if(lockedOriginal?.phase==='design')s.architecture=FurnishProject.protectOriginal(lockedOriginal,s.architecture);
      if (!Array.isArray(s.furniture) || s.furniture.length > 2000) throw 0;
      const meshItems=s.furniture.filter(f=>f?.obj);if(meshItems.length)FurnishProject.validateWork({furniture:meshItems.map(f=>({...f,id:f.id||uid(),rot:typeof f.rot==='number'?f.rot:0}))});
      FurnishProject.validateWork({...s,furniture:[]});
      const target=s.architecture?FurnishDraft.build(s.architecture.draft):s.plan?PLANS.find(p=>p.id===s.plan):PLAN;if(!target)throw Error('文件引用了不存在的户型');
      const total=s.furniture.length,prepared=fixWork(s,target);if(total&&!prepared.furniture.length)throw Error('文件没有可加载的有效家具');
      const checked=FurnishProject.validateWork(prepared);FurnishProject.validatePlanWork(target,checked);
      snapshot(true,state,'导入布置前');registerCustomWork(checked);if(target.id!==PLAN.id)setPlan(target.id);
      const b=snap();state=checked;ui.sel=null;commit(b);renderAll();
      const skipped = total - state.furniture.length;
      toast(tr(`方案已导入：${state.furniture.length} 件家具`, `Imported ${state.furniture.length} items`)
        + (skipped ? tr(`，跳过 ${skipped} 条无效数据`, `, skipped ${skipped} invalid`) : ''), {label:tr('撤销', 'Undo'), fn:undo});
    }
    catch(err){ toast(err === 'size' ? tr('文件过大（上限 30MB）', 'File too large (max 30MB)') : tr('无法加载：', 'Cannot load: ')+(err?.message||tr('文件格式不正确','Invalid file format'))); }
  });
  e.target.value = '';
};
$('#libSearch').addEventListener('input', e => { libUI.q = e.target.value; if(libUI.mode==='placed')window.FurnishCurrentFurniture?.filterChanged();else buildLib(); });
// 横竖屏切换、表头换行等都会改变画布尺寸；尺寸从 0 恢复（如首次布局）时重新适应窗口
// 其余尺寸变化（收起 / 展开面板等）保持画面中心不动
new ResizeObserver(() => {
  const w=svg.clientWidth,h=svg.clientHeight;
  if(!w||!h)return;
  if(repositoryBooting){viewWidth=w;viewHeight=h;return;}
  if(!viewWidth||fitViewPending){fitView();return;}
  if(w===viewWidth&&h===viewHeight)return;
  view.x0-=(w-viewWidth)/2/view.s;view.y0-=(h-viewHeight)/2/view.s;
  viewWidth=w;viewHeight=h;
  if(!planVisible()){
    applyCanvasViewport();
    window.FurnishCatalog?.afterView();
  }else applyView();
}).observe(svg);

function setLang(l){
  LANG = l; try { localStorage.setItem(LANG_KEY, l); } catch(e) {}
  applyStaticLang(); syncFullscreen(); syncModeHint(); syncPaneBtns();
  buildCats(); buildLib(); buildPlanList(); renderDesigns(); renderOpenings(); renderAll(); syncSaved();
  setTheme(themePreference,{persist:false});
  $('#tip').textContent = TIPS()[viewMode]||tr('拖动分隔线 · 双击等分','Drag divider · Double-click to reset');
  window.View3D?.relang();
}

$('#langSel').onclick = e => { const l = e.target.closest('[data-lang]')?.dataset.lang; if (l && l !== LANG) setLang(l); };

splitLayout();applyStaticLang(); syncFullscreen();
setTheme(themePreference,{redraw:false,persist:false});
syncLayerBtns();
$('#tip').textContent = TIPS()['2d'];
