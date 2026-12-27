/* Property panels and note editing. Classic script declarations only;
 * read the current application state when called, including after undo/load. */
let selectionPanelFrame=0,selectionPanelTimer=0,selectionPanelPending=false;
function propertyPanelVisible(){
  return narrow()?$('aside.right').classList.contains('open'):!$('.app').classList.contains('hide-panel');
}
function flushSelectionPanel(){
  if(!selectionPanelPending||!propertyPanelVisible())return;
  selectionPanelPending=false;
  $('#panel').inert=false;
  withCanvasPlan(renderPanelDetails);
}
function renderPanel({sceneFirst=false}={}){
  FurnishField.reset();
  cancelAnimationFrame(selectionPanelFrame);
  clearTimeout(selectionPanelTimer);
  const p=$('#panel');
  selectionPanelPending=sceneFirst;
  p.inert=sceneFirst;
  globalThis.FurnishRoomMeasure?.afterRender();
  if(ui.sel?.kind!=='wall')window.FurnishWorkflowTools?.clearDistances();
  window.FurnishWorkspace?.clearOpeningPreview();
  renderFab();
  if(sceneFirst){
    renderPropertyPeek();
    window.FurnishElectricalUI?.selectionChanged();
    // Let the live scene submit the new outline before building the properties.
    selectionPanelFrame=requestAnimationFrame(()=>{
      selectionPanelTimer=setTimeout(()=>{
        flushSelectionPanel();
        if(selectionPanelPending)window.FurnishObservationLayers?.afterRender();
      },0);
    });
    return;
  }
  withCanvasPlan(renderPanelDetails);
}
function propertyObjectHeader(kind,name,{thumbnail='',meta=''}={}){
  return `<div class="property-object-header">${thumbnail}<div class="property-object-identity">${kind&&kind!==name?`<span class="property-object-kind">${esc(kind)}</span>`:''}<h2>${esc(name)}</h2>${meta}</div></div>`;
}
function propertyMetrics(rows){
  return `<dl class="property-metrics">${rows.map(([label,value,unit,key])=>`<div><dt>${esc(label)}</dt><dd><span${key?` data-area-${esc(key)}`:''}>${esc(value)}</span>${unit?` <small>${esc(unit)}</small>`:''}</dd></div>`).join('')}</dl>`;
}
function renderPanelDetails(){
  const p=$('#panel'),object=!!ui.sel&&ui.panelScope!=='design';
  const owner=object?JSON.stringify([PLAN.id,ui.planMode,ui.sel]):'';
  const sameObject=!!owner&&p.dataset.propertyOwner===owner;
  const folds=sameObject?new Map([...p.querySelectorAll('[data-property-fold]')].map(el=>[el.dataset.propertyFold,el.open])):new Map();
  // Reset before replacing the panel, so scrolling cannot force layout of
  // the new controls halfway through the same render.
  if(owner&&!sameObject)p.closest('aside').scrollTop=0;
  renderPanelContent(object);
  if(p.querySelector('[data-space-filter],.electrical-panel'))window.FurnishDesignUI?.syncStageAction();
  window.FurnishEditorWorkspace?.services(p);
  const card=p.querySelector('.furniture-property-card');
  if(card)propertyShortcuts(card);
  p.dataset.propertyOwner=owner;
  p.classList.toggle('object-properties',object);
  p.querySelectorAll('[data-property-fold]').forEach(el=>{if(folds.has(el.dataset.propertyFold))el.open=folds.get(el.dataset.propertyFold);});
  const name=!object&&ui.sel?panelSelectionName():null;
  p.insertAdjacentHTML('afterbegin',`<nav class="property-nav" aria-label="${tr('属性与方案范围','Properties scope')}"><div><button class="btn ${object?'on':''}" data-panel-scope="object" aria-pressed="${object}" ${ui.sel?'':'disabled'}>${tr('当前对象','Current object')}</button><button class="btn ${ui.panelScope==='design'?'on':''}" data-panel-scope="design" aria-pressed="${ui.panelScope==='design'}">${tr('整案','Whole design')}</button></div>${object?'':`<small>${esc(nm(PLAN.name))}${ui.sel?` · ${tr('保留选中','Selection retained')} ${esc(name)}`:''}</small>`}</nav>`);
  renderPropertyPeek();
  window.FurnishObservationLayers?.afterRender();
  window.FurnishElectricalUI?.selectionChanged();
}
function propertyShortcuts(card){
  const nav=document.createElement('nav');
  nav.className='property-jumps';
  nav.setAttribute('aria-label',tr('跳转到属性','Jump to property'));
  const targets=[
    ['[data-furniture-height-fields]','尺寸','Size'],
    ['#fX','位置','Position'],
    ['[data-model-adjustments]','配置','Settings'],
    ['.directional-measurements','净距','Clearances'],
    ['[data-property-fold="appearance"]','外观','Look'],
    ['#fP','单价','Price'],
    ['[data-property-fold="identity"]','资料','Details']
  ];
  for(const [selector,zh,en] of targets){
    const target=card.querySelector(selector)?.closest('section,details,.directional-measurements');
    if(!target||target.hidden)continue;
    const button=document.createElement('button');
    button.type='button';button.className='btn';button.textContent=tr(zh,en);
    button.onclick=()=>{
      if(target.tagName==='DETAILS')target.open=true;
      target.tabIndex=-1;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
    };
    nav.append(button);
  }
  const id=ui.sel.id;
  const rows=state.renovation||[];
  const linked=rows.flatMap((row,i)=>row.purchaseRefs?.some(ref=>ref.id===id)?[i]:[]);
  for(const i of linked){
    const button=document.createElement('button');
    button.type='button';button.className='btn';button.textContent='预算 · '+rows[i].name;
    button.onclick=()=>FurnishWorkspace.open('budget',{budgetIndex:i});
    nav.append(button);
  }
  const purchase=document.createElement('button');
  purchase.type='button';purchase.className='btn';purchase.textContent='采购';
  purchase.onclick=()=>{
    const item=FurnishPurchases.list().items.find(v=>v.ids.includes(id));
    if(!item)return toast('此对象没有采购条目');
    FurnishPurchases.open('all',{selection:{id,component:item.component}});
  };
  nav.append(purchase);
  const services=document.createElement('button');
  services.type='button';services.className='btn';services.textContent=tr('关联管线','Utilities');
  services.onclick=()=>FurnishUtilityUI.open(false,ui.sel.id);
  nav.append(services);
  card.append(nav);
  const header=card.querySelector('.property-object-header');
  const details=document.createElement('button');
  details.className='btn object-details';details.textContent=tr('详情','Details');
  details.onclick=()=>{const target=card.querySelector('[data-property-fold="identity"]');target.open=true;target.querySelector('#fName').focus();};
  header.append(details);
}
function renderPropertyPeek(){
  const f=narrow()&&selIds().length===1&&getF(ui.sel?.id);
  let peek=$('#property-peek');if(!peek){peek=document.createElement('div');peek.id='property-peek';$('#stage').append(peek);peek.onclick=e=>{const b=e.target.closest('[data-peek-scope]');if(!b)return;ui.panelScope=b.dataset.peekScope;renderPanel();drawer('panel',true);};}
  peek.hidden=!ui.sel;peek.dataset.kind=ui.sel?.kind||'';
  peek.innerHTML=`<div><b>${esc(panelSelectionName())}</b>${f?furnitureDimensionSummary(f):''}</div><button class="btn" data-peek-scope="object" aria-expanded="${$('aside.right').classList.contains('open')}" aria-controls="panel">${tr('展开属性','Expand properties')}</button>`;
}
function propertyFurnitureName(f){return globalThis.FurnishElectrical?.displayName(f)??f?.name;}
function panelSelectionName(){
 const sel=ui.sel;if(!sel)return tr('未选择对象','No selection');
 if(sel.kind==='furn')return selIds().length>1?tr(`已选 ${selIds().length} 件`,`${selIds().length} selected`):nm(propertyFurnitureName(getF(sel.id))||tr('家具','Furniture'));
 if(sel.kind==='room')return selectedRooms().length>1?tr(`已选 ${selectedRooms().length} 个区域`,`${selectedRooms().length} selected areas`):nm(state.rooms[sel.id]?.name||ROOMS.find(r=>r.id===sel.id)?.name||tr('房间','Room'));
 const bay=FurnishBayWindows.selected(PLAN,sel);if(bay)return nm(state.rooms[bay.platform.id]?.name||bay.platform.name)+' · '+tr(sel.kind==='room'?'台面':'窗体',sel.kind==='room'?'Platform':'Window');
 if(sel.kind==='note')return getNote(sel.id)?.text||tr('文字标注','Note');
 if(sel.kind==='ceiling')return state.ceilings?.regions?.find(r=>r.id===sel.regionId)?.name||state.ceilings?.items.find(c=>c.id===sel.id)?.name||tr('吊顶','Ceiling');
 const names={wall:['墙体','Wall'],door:['房门','Door'],slide:['推拉门','Sliding door'],win:['窗户','Window'],measure:['测量线','Measurement']};
 return tr(...(names[sel.kind]||['已选对象','Selected object']));
}
function renderPanelContent(object=true){
  if(object&&ui.sel?.kind==='ceiling'){
    const c=state.ceilings?.items.find(c=>c.id===ui.sel.id),r=state.ceilings?.regions?.find(r=>r.id===c?.regionId);
    if(c){const plan=canvasEffectivePlan(),items=(plan.ceilings?.items||[]).filter(v=>c.regionId?v.regionId===c.regionId:v.id===c.id),poly=r?.polygon||(c.kind==='flat'?c.polygon:FurnishCeiling.footprint(c)),m=FurnishCeiling.heightMeasurements(plan,poly,items.map(v=>v.kind==='flat'?v.height:v.height-Math.max(...FurnishCeiling.sectionPoints(v.section).map(p=>p.d)))),fmt=v=>v?Number(v.min.toFixed(1))+(v.max-v.min>.1?'～'+Number(v.max.toFixed(1)):'')+' mm':tr('待核对','Unknown'),p=$('#panel');p.innerHTML=`${propertyObjectHeader(tr('吊顶','Ceiling'),r?.name||c.name)}<section><h3>${tr('标高与面积','Elevation and area')}</h3><dl class="property-facts"><div><dt>${tr('底部距地砖完成面','Above finished floor')}</dt><dd>${fmt(m.aboveFloor)}</dd></div><div><dt>${tr('底部距房顶','Underside to roof')}</dt><dd>${fmt(m.roofGap)}</dd></div></dl><p>${r?tr('独立吊顶区域','Independent ceiling area')+' · '+Math.abs(FurnishCeiling.area(r.polygon)/1e6).toFixed(2)+' m²':tr('旧吊顶构件','Existing ceiling element')}</p><p class="muted">${tr('从底部「编辑吊顶」调整区域和构造。','Use Edit ceiling in the bottom toolbar to adjust the area and construction.')}</p></section>`;return;}
  }
  const p = $('#panel'), ids = object?selIds():[];if(window.FurnishElectricalUI?.panel(p))return;delete p.dataset.bayId;
  if (ids.length > 1){ p.innerHTML = multiPanel(selItems());bindSelectionValues(selItems()); bindDirectionalMeasurementPanel();bindInventoryArrayPanel(); const laundry=laundryGroupHost(selItems());if(laundry)bindKitchenPanel(laundry);return; }
  if (object && ui.sel?.kind === 'furn'){ const f = getF(ui.sel.id); if (f){ if(furnitureError(f)){renderBrokenFurniturePanel(f,p);return;}try{p.innerHTML = furnPanel(f)+(window.FurnishFloorFinishUI?.furniturePanel(f)||'');bindFurnPanel(f);}catch(e){furnitureRenderErrors.set(f.id,e.message||String(e));renderBrokenFurniturePanel(f,p);}return; } }
  if (object && ui.sel?.kind === 'wall' && window.FurnishWorkspace){ window.FurnishWorkspace.wallPanel(ui.sel.id,p); window.FurnishWorkflowTools?.afterPanel(); return; }
  if (object && ui.sel?.kind === 'room'){const rooms=selectedRooms();if(rooms.length===1&&window.FurnishWorkspace?.bayPanel(ui.sel,p))return;p.innerHTML=rooms.length>1?propertyObjectHeader('',panelSelectionName())+roomAreaPanel(rooms):rooms.length?roomPanel(rooms[0]):'';if(rooms.length===1)bindRoomPanel();p.querySelectorAll('[data-area-room]').forEach(b=>b.onclick=()=>toggleRoom(b.dataset.areaRoom));return; }
  if (object && (ui.sel?.kind === 'door' || ui.sel?.kind === 'slide')){ p.innerHTML = openingPanel(ui.sel); bindOpeningPanel(ui.sel); window.FurnishWorkspace?.openingGeometry(ui.sel,p); window.FurnishWallFinishUI?.opening(ui.sel,p); return; }
  if (object && ui.sel?.kind === 'win'){ if(window.FurnishWorkspace?.bayPanel(ui.sel,p)){window.FurnishWallFinishUI?.opening(ui.sel,p);return;} if(!window.FurnishWorkspace?.windowPanel(ui.sel.id,p)){p.innerHTML = winPanel(ui.sel.id); bindWinPanel(ui.sel.id);} p.insertAdjacentHTML('beforeend',window.FurnishWorkflowTools?.surfacePanel('frame',FurnishStyles.frameKey(PLAN,ui.sel.id))||''); window.FurnishWorkspace?.openingGeometry(ui.sel,p); window.FurnishWallFinishUI?.opening(ui.sel,p); return; }
  if (object && ui.sel?.kind === 'note'){ const n = getNote(ui.sel.id); if (n){ p.innerHTML = notePanel(n); return; } }
  if(object && ui.sel?.kind==='measure'&&state.measures[ui.sel.id]){
    const m=state.measures[ui.sel.id];p.innerHTML=`${propertyObjectHeader('',tr('测量线','Measurement'))}<section><h3>${tr('长度与端点','Length and endpoints')}</h3>${propertyMetrics([[tr('长度','Length'),Math.round(Math.hypot(m.b.x-m.a.x,m.b.y-m.a.y)),'mm']])}<dl class="property-facts">${[[tr('起点 X / Y','Start X / Y'),m.a],[tr('终点 X / Y','End X / Y'),m.b]].map(([label,pt])=>`<div><dt>${label}</dt><dd>${Math.round(pt.x)} / ${Math.round(pt.y)} mm</dd></div>`).join('')}</dl><p class="muted">${tr('端点固定。家具或墙体移动后，请重新测量。','Endpoints are fixed. Remeasure after moving furniture or walls.')}</p></section>`;return;
  }
  if(window.FurnishWorkflowTools&&['space','style'].includes(ui.tab)){p.innerHTML=ui.tab==='space'?FurnishWorkflowTools.spacePanel():FurnishWorkflowTools.stylePanel();return;}
  if(!ui.sel&&ui.panelScope!=='design'&&ui.tab==='overview'&&ui.planMode==='furniture'){
    p.innerHTML=`<section class="property-group"><h3>${tr('选择对象','Select an item')}</h3><p class="muted">${tr('点选画布上的家具查看尺寸、位置和净距。','Select furniture to see dimensions, position and clearances.')}</p><button class="btn" data-library>${ico('lib')}${tr('打开家具库','Open library')}</button></section>`;
    p.querySelector('[data-library]').onclick=()=>{drawer('lib',true);$('#catalog-add-tab').click();};return;
  }
  const lost = state.furniture.filter(isOutside).length, clashN = collisions().length;
  const tab = (k, icon, zh, en, n, warn) => `<button class="tab ${ui.tab === k ? 'on' : ''}" data-tab="${k}" aria-pressed="${ui.tab===k}">${ico(icon)}${tr(zh, en)}${n != null ? `<span class="n ${warn ? 'warn' : ''}">${n}</span>` : ''}</button>`;
  p.innerHTML = `<div class="tabs" role="group" aria-label="${tr('整案面板','Whole design panels')}">${tab('overview', 'chart', '概览', 'Overview')}${tab('list', 'list', '清单', 'Items', state.furniture.length, lost || clashN)}${tab('quote', 'coin', '报价', 'Quote')}</div>`
    + (ui.tab === 'list' ? listPanel() : ui.tab === 'quote' ? quotePanel() : overviewPanel());
  if (ui.tab === 'overview') bindOverview();
  window.FurnishWorkflowTools?.afterPanel();
}
function renderBrokenFurniturePanel(f,p){
 p.innerHTML=`<section><h3>${esc(nm(propertyFurnitureName(f)))}</h3><p class="project-error" role="alert">${esc(furnitureError(f))}</p><p>${tr('原方案记录已保留。画布虚线框仅表示保存的外包尺寸，空间核对待修复。','Original record retained. The dashed box shows the saved envelope; spatial checks require repair.')}</p><p>${f.w} × ${f.d} mm</p>${f.kitchen?`<p>${tr('按现有宽深修复会按每边原比例调整模块；按模块修复会重新计算总宽深。位置、旋转、镜像和其他资料保留，可撤销。','Keep envelope to scale modules proportionally, or keep modules to recalculate the envelope. Position and other details are retained; repairs can be undone.')}</p><div class="actions"><button class="btn primary" id="repair-kitchen-envelope" ${furnitureLocked(f)?'disabled':''}>${tr('按现有宽深修复模块','Keep envelope; repair modules')}</button><button class="btn" id="repair-kitchen-modules" ${furnitureLocked(f)?'disabled':''}>${tr('按模块修复总宽深','Keep modules; repair envelope')}</button></div>`:''}${furnitureLocked(f)?`<button class="btn" data-act="lock">${tr('解锁','Unlock')}</button>`:''}<button class="btn" id="broken-furniture-backup">${tr('备份当前原始方案 JSON','Back up raw plan JSON')}</button><p id="model-repair-error" role="alert"></p></section>`;
 for(const [id,keep] of [['repair-kitchen-envelope',true],['repair-kitchen-modules',false]]){const b=$('#'+id);if(b)b.onclick=()=>{try{const next=FurnishKitchen.repairDimensions(getF(f.id),keep);mutate(()=>Object.assign(getF(f.id),next));}catch(e){$('#model-repair-error').textContent=e.message;}};}
 $('#broken-furniture-backup').onclick=()=>download(PLAN.id+'-recovery.json',new Blob([JSON.stringify({plan:PLAN.id,name:PLAN.name,...state},null,2)],{type:'application/json'}));
}

// 底部浮动工具条：触屏没有键盘，常用操作都放在这里
function renderFab(){
  $('#boundary-bubble')?.remove();
  const fab = $('#fab'), ids = selIds(), f = ids.length === 1 && getF(ids[0]), r = ui.sel?.kind === 'room' && selectedRooms().length===1 && ROOMS.find(r => r.id === ui.sel.id);
  closeFabEditor(false);
  const electrical=globalThis.FurnishElectricalUI?.active();
  if(electrical&&(!FurnishElectrical.panel(f)||!FurnishObservationLayers.visible(f)||FurnishWiringUI.active()||FurnishWaterUI.active())){fab.classList.remove('show');fab.innerHTML='';return;}
  fab.removeAttribute('style');
  fab.setAttribute('role','toolbar');fab.setAttribute('aria-label',tr('选中对象快捷调整','Selection quick adjustments'));
  const moveButton=(disabled=false)=>`<button type="button" class="btn ${ui.sceneMove?'on':''}" data-scene-move aria-pressed="${!!ui.sceneMove}" ${disabled?'disabled':''}>${ui.sceneMove?tr('结束移动','Finish moving'):tr('移动','Move')}</button>`;
  if(ui.sel?.kind==='measure'&&state.measures[ui.sel.id]){fab.innerHTML=`<span class="name">${tr('测量线','Measurement')}</span><button class="btn danger" data-act="del">${tr('删除测量线','Delete measurement')}</button><button class="btn" data-act="done">${tr('完成','Done')}</button>`;fab.classList.add('show');queueFabPosition();return;}
  const ceiling=ui.sel?.kind==='ceiling'&&state.ceilings?.items.find(c=>c.id===ui.sel.id);
  if(ceiling){fab.innerHTML=`<span class="name">${esc(panelSelectionName())}</span><button class="btn primary" data-ceiling-fab aria-haspopup="dialog" ${FurnishLayers.locked(state,'ceiling:'+ceiling.id)?'disabled':''}>${tr('编辑吊顶','Edit ceiling')}</button><button class="btn" data-act="done">${tr('完成','Done')}</button>`;fab.classList.add('show');fab.querySelector('[data-ceiling-fab]').onclick=()=>FurnishCeilingUI.selectObject(ceiling.id,true);queueFabPosition();return;}
  const bay=FurnishBayWindows.selected(PLAN,ui.sel);
  if(bay){fab.innerHTML=`<span class="name">${esc(nm(state.rooms[bay.platform.id].name))}</span><button class="btn" data-bay-fab="window">${tr('窗体','Window')}</button><button class="btn" data-bay-fab="platform">${tr('台面','Platform')}</button><button class="btn" data-act="prop">${tr('飘窗属性','Bay properties')}</button><button class="btn" data-act="done">${tr('完成','Done')}</button>`;fab.classList.add('show');fab.querySelector('[data-bay-fab="window"]').onclick=()=>select({kind:'win',id:bay.windows[0].index});fab.querySelector('[data-bay-fab="platform"]').onclick=()=>select({kind:'room',id:bay.platform.id});queueFabPosition();return;}
  if (!ids.length && !r){ fab.classList.remove('show'); return; }
  const b = (act, icon, label, cls = '') => `<button class="btn ${cls}" data-act="${act}" title="${label}" aria-label="${label}">${ico(icon)}</button>`;
  const items=selItems(),hasBox=items.some(v=>v.clearanceBox),boxDisabled=items.some(furnitureLocked)?'disabled':'';
  const boxTools=is3D()?'':`<button class="btn" data-draw-boundary ${boxDisabled}>${hasBox?(items.length>1?tr('统一重画框','Redraw shared box'):tr('重画边界框','Redraw box')):tr('绘制边界框','Draw box')}</button>`+
    (hasBox?`<button class="btn" data-clear-boundary ${boxDisabled} title="${tr('删除边界框，恢复最近参照','Remove box and use nearest references')}">${items.length>1?tr('清除所选框','Clear boxes'):tr('清除框','Clear box')}</button>`:'');
  fab.innerHTML = electrical
    ? is3D()?`<div class="fab-actions">${moveButton(FurnishElectricalUI.physicalLocked(f))}</div>`:`<div class="fab-actions">
       <button class="btn" data-point-replace ${FurnishElectricalUI.physicalLocked(f)?'disabled':''}>${tr('原位替换','Replace')}</button>
       <button class="btn" data-act="dup" ${FurnishElectricalUI.physicalLocked(f)?'disabled':''}>${tr('连排复制','Copy nearby')}</button>
       <button class="btn" data-point-position>${tr('位置与高度','Position & height')}</button></div>`
    : ids.length
    ? `<div class="fab-primary"><span class="name"${f ? ` title="${esc(nm(propertyFurnitureName(f)))}"` : ''}>${f ? esc(nm(FurnishProducts.kind(f))) : tr(`已选 ${ids.length} 件`, `${ids.length} selected`)}</span>`
      + (f?`<button class="btn fab-size" data-fab-edit="size" aria-haspopup="dialog" aria-expanded="false" ${furnitureLocked(f)||furnitureError(f)||f.paperArray?'disabled':''} title="${f.paperArray?tr('通过纸品阵列参数调整整体尺寸','Adjust overall size through paper array settings'):furnitureUsesDetailedDesign(f)?tr('打开柜体详细设计','Open cabinet designer'):tr('调整占地尺寸','Edit footprint size')}"><b>${Number(FurnishProducts.dimensions(f).w.toFixed(2))} × ${Number(FurnishProducts.dimensions(f).d.toFixed(2))}${FurnishProducts.definition(f)?.wallRecess?' × '+Number(FurnishProducts.height(f).toFixed(2)):''}</b><small>mm · ${furnitureUsesDetailedDesign(f)?tr('详细设计','Design'):tr('尺寸','Size')}</small></button>`:'')
      + `<button class="btn" data-fab-edit="distance" aria-haspopup="dialog" aria-expanded="false" ${selItems().some(v=>furnitureError(v))?'disabled':''}>${tr('四向净距','Clearances')}</button></div><div class="fab-actions">`
      + (is3D()?moveButton():'')
      + b('rotL', 'rotL', tr('逆时针 90°', 'Rotate left')) + b('rotR', 'rotR', tr('顺时针 90°', 'Rotate right')) + b('flip', 'flip', tr('镜像', 'Mirror'))
      + (ids.length>1?`<button class="btn" data-act="${selItems().every(f=>f.groupId&&f.groupId===selItems()[0].groupId)?'ungroup':'group'}">${selItems().every(f=>f.groupId&&f.groupId===selItems()[0].groupId)?tr('解组','Ungroup'):tr('打组','Group')}</button>`:'')
      + b('lock', selItems().every(x => furnitureLocked(x)) ? 'lock' : 'unlock', tr('锁定 / 解锁', 'Lock / unlock')) + b('dup', 'copy', tr('复制一份', 'Duplicate')) + b('del', 'trash', tr('删除', 'Delete'), 'danger')
      + (f?`<button class="btn" data-replace-furniture ${furnitureLocked(f)?'disabled':''}>${tr('替换','Replace')}</button>`:'')
      + `<button class="btn" data-act="prop" aria-controls="panel">${tr('属性','Properties')}</button><button class="btn" data-act="done">${tr('完成','Done')}</button></div>`
    : `<div class="fab-primary"><span class="name">${esc(nm(state.rooms[r.id].name))}</span>${r.counted!==false?'<button class="btn" data-tiling-open data-tiling-room="${esc(r.id)}" aria-haspopup="dialog">铺砖</button>':''}</div><div class="fab-actions"><button class="btn" data-act="roomFurn">${tr('选中房间内家具','Select its furniture')}</button><button class="btn narrow-only" data-act="prop">${tr('地面 / 属性','Floor / Properties')}</button><button class="btn" data-act="done">${tr('完成','Done')}</button></div>`;
  fab.classList.add('show');
  if(boxTools&&items.length&&!electrical){
    const bubble=document.createElement('div');
    bubble.id='boundary-bubble';
    bubble.setAttribute('role','group');
    bubble.setAttribute('aria-label',tr('测距边界框','Clearance box'));
    bubble.innerHTML=boxTools;
    bubble.querySelector('[data-draw-boundary]').onclick=drawClearanceBox;
    bubble.querySelector('[data-clear-boundary]')?.addEventListener('click',()=>saveClearanceBox(null));
    fab.before(bubble);
  }
  if(electrical&&!is3D()){
    fab.querySelector('[data-point-replace]').onclick=()=>{openSelectionProperties();$('#electrical-form [data-electrical-replace]')?.click();};
    fab.querySelector('[data-point-position]').onclick=()=>{openSelectionProperties();$('#electrical-form [name=cx]')?.focus();};
  }
  const move=fab.querySelector('[data-scene-move]');if(move)move.onclick=()=>{ui.sceneMove=!ui.sceneMove;window.View3D?.sync();renderFab();};
  fab.querySelectorAll('[data-fab-edit]').forEach(b=>b.onclick=()=>openFabEditor(b.dataset.fabEdit));
  queueFabPosition();
}

function arrangeFurnitureFields(){
  const card=document.querySelector('.furniture-property-card');
  if(!card)return;
  const fields=card.querySelector('[data-elevation-fields]');
  const selectors=['#fH,#hood-height,#sink-height,#fan-poles','#fMountHeight,#stool-bottom,#covering-bottom,#kitchen-mount,#fBottomElevation'];
  for(const selector of selectors){
    const label=card.querySelector(selector)?.closest('label');
    if(label){label.classList.remove('full');fields.append(label);}
  }
  const adjustment=card.querySelector('[data-model-adjustments]');
  const notes=card.querySelector('[data-model-notes]');
  for(const note of adjustment.querySelectorAll(':scope > p.muted, :scope > .form > p.muted')){
    if(!note.querySelector('button,input,select'))notes.append(note);
  }
  for(const form of adjustment.querySelectorAll(':scope > .form')){
    if(!form.children.length)form.remove();
  }
  if(notes.children.length===1)notes.remove();
  if(adjustment.children.length===1)adjustment.remove();
}
function furnitureUsesDetailedDesign(f){return FurnishCabinet.supported(f)||!!f.kitchen;}
function openSelectionProperties(){
  ui.panelScope='object';
  renderPanel();drawer('panel',true);
  if(!narrow())$('#panel [data-panel-scope="object"]')?.focus({preventScroll:true});
}
let fabEditor=null,fabPositionFrame=0;
function closeFabEditor(focus=true){
  if(!fabEditor)return;
  const {kind,dispose}=fabEditor;fabEditor=null;dispose();$('#fab-editor')?.remove();
  $('#stage').classList.remove('fab-editing');
  const button=$(`#fab [data-fab-edit="${kind}"]`);button?.setAttribute('aria-expanded','false');
  if(focus)button?.focus({preventScroll:true});
  queueFabPosition();
}
function mountFabEditor(kind,title,content,{allowCanvas,dispose}={}){
  const panel=document.createElement('div');
  panel.id='fab-editor';panel.setAttribute('role','dialog');panel.setAttribute('aria-labelledby','fab-editor-title');
  panel.innerHTML=`<div class="fab-editor-head"><b id="fab-editor-title">${esc(title)}</b><button class="btn" data-fab-close aria-label="${tr('关闭快捷调整','Close quick adjustments')}">${ico('x')}</button></div>`+content;
  $('#stage').append(panel);$('#stage').classList.add('fab-editing');
  const outside=e=>{if(allowCanvas?.(e)&&e.target.closest('#plan,#view3d'))return;if(!e.target.closest('#fab,#fab-editor'))closeFabEditor(false);};
  document.addEventListener('pointerdown',outside,true);
  const keydown=e=>{if(e.key==='Escape'&&!allowCanvas?.(e)){e.preventDefault();e.stopPropagation();closeFabEditor();}};
  document.addEventListener('keydown',keydown,true);
  fabEditor={kind,dispose:()=>{dispose?.();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',keydown,true);}};
  panel.querySelectorAll('[data-fab-close]').forEach(b=>b.onclick=()=>closeFabEditor());
  panel.addEventListener('keydown',e=>e.stopPropagation());
  $(`#fab [data-fab-edit="${kind}"]`)?.setAttribute('aria-expanded','true');
  queueFabPosition();return panel;
}
function openFabEditor(kind){
  if(kind==='floor'){if(fabEditor?.kind===kind)closeFabEditor();else window.FurnishFloorFinishUI?.openFloating();return;}
  if(fabEditor?.kind===kind){closeFabEditor();return;}
  closeFabEditor(false);
  const items=selItems(),f=items.length===1&&items[0];if(!items.length)return;
  if(kind==='distance'&&is3D()&&globalThis.View3D?.openWallDistances?.())return;
  if(kind==='size'){
    if(!f||furnitureLocked(f)||furnitureError(f)||f.paperArray)return;
    if(furnitureUsesDetailedDesign(f)){FurnishCabinetBuilderUI.open(f.id,{showOverallSize:true});return;}
  }
  const before=snap(),planId=PLAN.id,ids=selIds().join('\n');
  const boxSize=kind==='size'&&FurnishProducts.definition(f)?.wallRecess;
  const glass=kind==='size'&&!f.obj&&FurnishProducts.definition(f)?.glass;
  const title=kind==='size'?(boxSize?tr('调整箱体尺寸','Edit box dimensions'):tr('调整占地尺寸','Edit footprint size')):tr('四向净距定位','Position by clearance');
  const panel=mountFabEditor(kind,title,(kind==='size'?`<form id="fab-size-form"><div class="form">
    <label>${f.type==='block'?tr('长','Length'):tr('宽','Width')} (mm)<input id="fab-width" type="number" min="${FurnishProducts.footprintMinimum(f,'w')}" max="20000" step="any" value="${f.w}" required></label>
    <label>${glass?tr('玻璃厚度','Glass thickness'):f.type==='block'?tr('宽','Width'):tr('深','Depth')} (mm)<input id="fab-depth" type="number" min="${FurnishProducts.footprintMinimum(f,'d')}" max="${glass?.maxDepth??20000}" step="any" value="${f.d}" required></label>
    ${boxSize?`<label>${tr('箱体高度','Box height')} (mm)<input id="fab-height" type="number" min="10" max="20000" step="any" value="${FurnishProducts.height(f)}" required></label>`:''}
    </div><p class="muted small">${boxSize?tr('箱体宽 × 深 × 高（含面板）；深为入墙方向，箱底离地单独设置。','Box width × depth × height, including panel; depth goes into the wall. Set bottom height separately.'):tr('尺寸修改用于布局缩放。','Resizing is for layout.')} ${tr('固定基准','Fixed anchor')}：${!f.resizeAnchor&&FurnishProducts.slidingResizeFrame(f)?tr('收门端定位角','Stacking-end datum'):tr(...FurnishDesign.resizeAnchors[f.resizeAnchor||'center'])}</p><p id="fab-size-error" class="project-error" role="alert"></p><div class="actions"><button class="btn" type="button" data-fab-close>${tr('取消','Cancel')}</button><button class="btn primary" type="submit">${tr('应用尺寸','Apply size')}</button></div></form>`
    :directionalMeasurementPanel(items,'fab-distance-save',true)));
  panel.querySelectorAll('[data-fab-close]').forEach(b=>b.onclick=()=>closeFabEditor());
  // Keep the app's canvas shortcuts from firing while using this small editor.
  panel.addEventListener('keydown',e=>e.stopPropagation());
  if(kind==='size')panel.querySelector('form').onsubmit=e=>{
    e.preventDefault();try{
      if(PLAN.id!==planId||snap()!==before||selIds().join('\n')!==ids)throw Error(tr('方案已变化，请重新打开尺寸调整','Design changed; reopen size adjustment'));
      const w=panel.querySelector('#fab-width'),d=panel.querySelector('#fab-depth');
      if(!w.value.trim()||!d.value.trim())throw Error(tr('请输入有效宽度和深度','Enter a valid width and depth'));
      const h=panel.querySelector('#fab-height');
      if(h&&!h.value.trim())throw Error(tr('请输入有效高度','Enter a valid height'));
      const sizeChanged=Number(w.value)!==f.w||Number(d.value)!==f.d||h&&Number(h.value)!==FurnishProducts.height(f);
      const next=sizeChanged?FurnishDesign.resizeFurniture(getF(f.id),{w:Number(w.value),d:Number(d.value),...(h&&Number(h.value)!==FurnishProducts.height(f)?{h:Number(h.value)}:{})}):f;
      closeFabEditor(false);if(JSON.stringify(next)!==JSON.stringify(f))mutate(()=>{const target=getF(f.id);for(const key of Object.keys(target))if(!(key in next))delete target[key];Object.assign(target,next);});
      $('#fab [data-fab-edit="size"]')?.focus({preventScroll:true});
    }catch(error){panel.querySelector('#fab-size-error').textContent=error.message;}
  };
  else{
    panel.querySelector('[data-center-origin]')?.addEventListener('change',e=>changeClearanceDatum({fromCenter:e.target.checked}));
    panel.querySelectorAll('[data-distance-edit]').forEach(b=>b.onclick=()=>{const dir=b.dataset.distanceEdit;closeFabEditor();editDirectionalDistance(dir,null);});
    panel.querySelectorAll('[data-distance-save]').forEach(b=>b.onclick=()=>saveDirectionalMeasurements(b.dataset.distanceSave));
    panel.querySelector('#fab-distance-save').onclick=()=>saveDirectionalMeasurements();
  }
  $(`#fab [data-fab-edit="${kind}"]`)?.setAttribute('aria-expanded','true');
  queueFabPosition();
  const first=panel.querySelector(kind==='size'?'input':'[data-distance-edit]:not(:disabled)')||panel.querySelector('button');first.focus({preventScroll:true});if(kind==='size')first.select();
}

// Coalesce selection, pan and zoom updates before projecting the toolbar.
function queueFabPosition(){
  if(fabPositionFrame)return;
  fabPositionFrame=requestAnimationFrame(()=>{fabPositionFrame=0;positionFab();});
}
// Project only the selected footprint, excluding its measurement lines.
function positionBoundaryBubble(stage){
  const bubble=$('#boundary-bubble');
  if(!bubble)return;
  const items=selItems(),matrix=svg.getScreenCTM();
  if(!matrix||!items.length||is3D()||ui.tool!=='select'){bubble.style.visibility='hidden';return;}
  const box=FurnishSnapping.rotateClearanceBox(groupBox(items),drawingRotation());
  const a=new DOMPoint(box[0],box[1]).matrixTransform(matrix),b=new DOMPoint(box[2],box[3]).matrixTransform(matrix);
  if(b.x<stage.left||a.x>stage.right||b.y<stage.top||a.y>stage.bottom){bubble.style.visibility='hidden';return;}
  const width=bubble.offsetWidth,height=bubble.offsetHeight;
  const center=(a.x+b.x)/2;
  const left=Math.max(stage.left+8,Math.min(center-width/2,stage.right-width-8));
  let top=a.y-height-20;
  // Leave rotation handles and editable dimensions accessible.
  const obstacles=[...svg.querySelectorAll('#gSel [data-handle="rot"],#gSel [data-distance-edit]')].map(el=>el.getBoundingClientRect()).sort((u,v)=>v.bottom-u.bottom);
  for(const rect of obstacles){
    if(rect.left<left+width&&rect.right>left&&rect.bottom>top-4&&rect.top<top+height+8)top=rect.top-height-12;
  }
  const below=top<stage.top+8&&b.y+height+42<stage.bottom;
  if(below)top=b.y+38;
  bubble.classList.toggle('below',below);
  bubble.style.left=(left-stage.left)+'px';
  bubble.style.top=Math.max(8,top-stage.top)+'px';
  bubble.style.setProperty('--tip',Math.max(14,Math.min(width-14,center-left))+'px');
  bubble.style.visibility='visible';
}
function quickActionBounds(){
  if(!ui.sel||is3D()||narrow()||ui.tool!=='select')return;
  const id=CSS.escape(ui.sel.id);
  if(ui.sel.kind==='room')return svg.querySelector(`[data-room="${id}"]`)?.getBoundingClientRect();
  if(ui.sel.kind==='ceiling')return svg.querySelector(`[data-ceiling-target="${id}"]`)?.getBoundingClientRect();
  if(ui.sel.kind!=='furn'||selIds().length!==1)return;
  const f=getF(ui.sel.id);
  if(!f||!FurnishElectrical.panel(f)&&!furnitureUsesDetailedDesign(f))return;
  // Stacked points have separate clickable symbols away from the physical panel.
  const symbol=svg.querySelector(`[data-electrical-symbol="${id}"]`);
  if(symbol)return symbol.getBoundingClientRect();
  const box=FurnishSnapping.rotateClearanceBox(groupBox([f]),drawingRotation()),matrix=svg.getScreenCTM();
  if(!matrix)return;
  const a=new DOMPoint(box[0],box[1]).matrixTransform(matrix),b=new DOMPoint(box[2],box[3]).matrixTransform(matrix);
  return {left:a.x,right:b.x,top:a.y,bottom:b.y};
}
function positionFab(){
  const fab=$('#fab'),stage=$('#stage');if(!fab?.classList.contains('show'))return;
  const bounds=stage.getBoundingClientRect(),rail=$('.canvas-rail');
  positionBoundaryBubble(bounds);
  // Focus can scroll the clipped stage. Both bars share its positioning origin.
  const stageBottom=bounds.bottom-stage.scrollTop;
  const railTop=rail&&stage.contains(rail)&&getComputedStyle(rail).display!=='none'?rail.getBoundingClientRect().top:stageBottom;
  const bottom=Math.max(stage.closest('.side-tools')?58:18,stageBottom-railTop+12);
  fab.style.left='var(--room-left, 50%)';fab.style.top='auto';fab.style.bottom='var(--room-bottom, '+bottom+'px)';fab.style.transform='translateX(var(--room-offset, -50%))';
  const stackBottom=(parseFloat(getComputedStyle(fab).bottom)||bottom)+fab.offsetHeight+12;
  stage.style.setProperty('--fab-stack-bottom',stackBottom+'px');
  const editor=$('#fab-editor');
  const rect=!editor&&quickActionBounds();
  fab.removeAttribute('data-near');
  if(rect&&rect.right>bounds.left&&rect.left<bounds.right&&rect.bottom>bounds.top&&rect.top<railTop){
    const width=fab.offsetWidth,height=fab.offsetHeight;
    const left=Math.max(bounds.left+12,Math.min((rect.left+rect.right-width)/2,bounds.right-width-12));
    const avoid=[...document.querySelectorAll('#boundary-bubble,.space-status,.drawing-compass,#gSel [data-handle],#gSel [data-distance-edit],#gElectrical [data-electrical-symbol]')]
      .map(el=>el.getBoundingClientRect()).filter(r=>r.left<left+width&&r.right>left&&r.height);
    const top=[rect.bottom+22,rect.top-height-22].find(y=>y>=bounds.top+10&&y+height<railTop-10&&
      !avoid.some(r=>r.top<y+height+6&&r.bottom>y-6));
    if(top!==undefined){
      fab.dataset.near='';
      fab.style.left=left-bounds.left+width/2+'px';fab.style.bottom=stageBottom-top-height+'px';
    }
  }
  if(editor){
    const status=$('.space-status')?.getBoundingClientRect();
    const editorLeft=bounds.left+(bounds.width-editor.offsetWidth)/2;
    const editorBottom=status&&status.right+12>editorLeft?Math.max(stackBottom,stageBottom-status.top+12):stackBottom;
    editor.style.left='50%';editor.style.top='auto';editor.style.bottom=editorBottom+'px';editor.style.transform='translateX(-50%)';
    editor.style.maxHeight=Math.max(0,stage.clientHeight-editorBottom-12)+'px';
  }
}


function roomAreaPanel(rooms,extra=''){
 let result;try{result=FurnishGeometry.regionAreas(rooms,state.furniture);}catch(e){return `<section><h3>${tr('区域面积','Region area')}</h3><p role="alert">${esc(e.message)}</p></section>`;}
 return `<section data-region-areas><h3>${tr('面积与占地','Area and footprint')}${rooms.length>1?` <small>${rooms.length} ${tr('个区域','areas')}</small>`:''}</h3>${rooms.length>1?`<p class="muted">${tr('Shift 点击区域累加，再次点击移除；普通点击重新单选。也可点击下方区域移除。','Shift-click adds or removes areas; a plain click selects one. Click an area below to remove it.')}</p><div class="actions">${rooms.map(r=>`<button class="btn" data-area-room="${esc(r.id)}">${esc(nm(state.rooms[r.id]?.name||r.name))} ×</button>`).join('')}</div>`:''}${propertyMetrics([[tr('原始面积','Survey area'),fmt(result.empty),'m²','empty'],[tr('落地占地','Standing footprint'),fmt(result.occupied),'m²'],[tr('剩余面积','Remaining area'),fmt(result.free),'m²','free']])}${extra}<p class="muted">${tr('按当前区域边界计算；扣除落地家具和家电的整体占地包络，重叠只扣一次。悬挂、台上及叠放设备、地毯和窗帘不扣除；隐藏图层仍计入。剩余面积不代表可通行面积。','Uses current area boundaries and standing furniture/appliance envelopes, counting overlaps once. Suspended or hosted items, rugs and curtains are excluded; hidden layers still count. Remaining area does not guarantee passage.')}</p>${result.pending.length?`<p role="status">${tr('落地状态待核对，尚未扣除：','Floor placement unknown, not subtracted: ')}${result.pending.map(id=>esc(nm(getF(id)?.name||id))).join('、')}</p>`:''}</section>`;
}
function roomPanel(r){
  const st = state.rooms[r.id], a = area(r.poly), inside = state.furniture.filter(f => inPoly(f.cx, f.cy, r.poly));
  const mats = Object.entries(MATS).map(([k,m]) => `<button class="mat ${k===st.mat?'on':''}" data-mat="${k}"><i style="background:${m.sw}"></i><span>${nm(m.name)}<small>¥${m.price}/m²</small></span></button>`).join('');
  return propertyObjectHeader(r.zone?tr('功能区','Functional area'):tr('房间','Room'),nm(st.name))+`<section><button class="btn" id="room-site" data-room="${esc(r.id)}">房间概览</button><h3>${tr('基本设置','General settings')}</h3>
    <div class="form"><label class="full">${tr('名称','Name')}<input id="rName" maxlength="80" value="${esc(nm(st.name))}"></label><label class="full">${tr('房间用途','Room use')}<select id="rUse" ${r.counted===false?'disabled':''}>${Object.entries(FurnishDesign.uses).filter(([id])=>r.counted===false?id==='bay':id!=='bay').map(([id,n])=>`<option value="${id}" ${FurnishDesign.inferUse(r,st)===id?'selected':''}>${tr(...n)}</option>`).join('')}</select></label></div>
    ${r.counted!==false?`<div class="form"><label class="full">${state.floorFinishes?tr('天花／吊顶标高 mm（毛坯基准）','Ceiling elevation mm (survey datum)'):tr('房间净高 / 吊顶完成面 mm','Room clear height / finished ceiling mm')}<input id="rCeilingHeight" type="number" min="1000" max="10000" step="10" value="${st.ceilingHeight??''}" placeholder="${FurnishProject.ceilingHeight(state)}"></label></div><p class="muted">${tr(`${state.floorFinishes?'当前天花绝对标高':'当前有效净高'} ${FurnishProject.roomCeilingHeight(state,r)} mm；留空沿用项目层高。用于本房间天花板、热水器顶部预留与柜门上翻检查，随项目保存。`,`${state.floorFinishes?'Ceiling elevation':'Effective clear height'} ${FurnishProject.roomCeilingHeight(state,r)} mm; leave empty to inherit project height. Used for this room's ceiling, heater clearance and cabinet opening checks; saved with the project.`)}</p><button class="btn" id="room-zones">划分功能区（不加墙）</button>`:''}<p class="muted">${tr('选择“应用配色与地面材料”时按用途匹配地面；修改房间名称不会改变用途。','Applying colours and flooring uses room purpose; renaming preserves that purpose.')}</p>
    </section>
  ${roomAreaPanel([r],`<p class="property-hint">${tr('周长','Perimeter')} ${fmt((r.rings||[r.poly]).reduce((n,p)=>n+perim(p),0),1)} m</p>
    <p class="property-hint">${r.zone?tr('功能区分界不产生实际墙体；墙面工程量按原空间轮廓计算。','Functional boundaries do not create walls; wall quantities use the physical space.'):tr(`墙面面积约 ${fmt(perim(r.poly)*FurnishProject.ceilingHeight(state)/1000,1)} m²（层高 ${FurnishProject.ceilingHeight(state)/1000} m，未扣门窗）`,`Wall area ≈ ${fmt(perim(r.poly)*FurnishProject.ceilingHeight(state)/1000,1)} m² (${FurnishProject.ceilingHeight(state)/1000} m ceiling, openings not deducted)`)}</p>`)}
  ${window.FurnishWallFinishUI?.roomPanel(r)||''}
  ${window.FurnishRoomMeasure?.panel(r)||''}
  ${window.FurnishWorkflowTools?.surfacePanel(r.counted===false?'bay':'floor',r.id)||''}<section><h3>${tr('地面材料','Flooring')}</h3><div class="mats">${mats}</div>
    <div class="total"><span>${tr('材料估价','Estimated cost')}</span><b>${yen(a*(state.pricing?.materials?.[st.mat]??MATS[st.mat].price)*(1+FurnishProject.pricing(state.pricing).floorWaste/100))}</b></div></section>
  <section><h3>${tr('房间内家具','Furniture in room')} <small>${tr(`${inside.length} 件 · ${yen(inside.reduce((s,f) => s + FurnishProject.furnitureAmount(f,priceOf), 0))}`, `${inside.length} items · ${yen(inside.reduce((s,f) => s + FurnishProject.furnitureAmount(f,priceOf), 0))}`)}</small></h3>
    ${inside.map(f => `<div class="irow ${clashIds.has(f.id) ? 'clash' : ''}" data-focus="${f.id}"><span class="sw" style="background:${esc(f.color)}"></span><span class="nm">${esc(nm(propertyFurnitureName(f)))}</span><small>${Number(FurnishProducts.dimensions(f).w.toFixed(2))}×${Number(FurnishProducts.dimensions(f).d.toFixed(2))}</small></div>`).join('') || `<div class="muted">${tr('暂无','None')}</div>`}
    <div class="actions">
      <button class="btn" data-act="roomReset">${ico('reset')}${tr('恢复默认名称与地面','Reset name & floor')}</button></div></section>`;
}
function bindRoomPanel(){
  const site=$('#room-site');if(site)site.onclick=()=>FurnishSiteUI.open(site.dataset.room,true);
  globalThis.FurnishWallFinishUI?.bind();
  globalThis.FurnishFloorFinishUI?.bind();
  globalThis.FurnishRoomMeasure?.bind();
  const id = ui.sel.id;
  const zones=$('#room-zones');if(zones)zones.onclick=()=>{FurnishDesignUI.showStage('rooms');};
  $('#rName').onchange = e => mutate(() => state.rooms[id].name = e.target.value.trim() || state.rooms[id].name);
  $('#rUse').onchange = e => mutate(() => state.rooms[id].use = e.target.value);
  const ceiling=$('#rCeilingHeight');if(ceiling)ceiling.onchange=e=>{try{const value=e.target.value.trim(),height=value===''?undefined:FurnishProject.ceilingHeight({ceilingHeight:Number(value)});mutate(()=>{if(height===undefined)delete state.rooms[id].ceilingHeight;else state.rooms[id].ceilingHeight=Math.round(height);});}catch(err){toast(err.message);renderPanel();}};
  document.querySelectorAll('#panel [data-mat]').forEach(b => b.onclick = () => mutate(() => state.rooms[id].mat = b.dataset.mat));
}

function swatchName(c){
 const names=[['白','White'],['米白','Ivory'],['浅木','Light wood'],['橡木','Oak'],['胡桃','Walnut'],['雾蓝','Mist blue'],['蓝灰','Blue grey'],['淡紫','Lilac'],['鼠尾草','Sage'],['草绿','Leaf'],['暖灰','Warm grey'],['棕灰','Taupe'],['石墨','Graphite'],['炭黑','Charcoal']];
 return tr(...names[SWATCHES.indexOf(c)])+' '+c;
}
// Rescale RGB about HSL lightness. Always use the starting colour, even
// after scrubbing through black or white. Only the final hex is persisted.
function bindColourLevel(f,colour){
 const range=$('#colour-lightness'),out=range.nextElementSibling;
 const original=colour.value,channels=original.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
 const light=(Math.min(...channels)+Math.max(...channels))/2;
 const span=l=>Math.min(l,1-l),initial=Math.round(light*100);
 const thumb=$('#panel .property-object-header .fthumb svg'),body=thumb.innerHTML;
 const sample=thumb.cloneNode(true);sample.classList.add('colour-sample');sample.setAttribute('aria-hidden','true');
 colour.closest('label').prepend(sample);
 range.value=initial;out.value=initial+'%';
 let cancelled=false;
 function reset(){
  cancelled=true;range.value=initial;out.value=initial+'%';colour.value=original;sample.innerHTML=thumb.innerHTML=body;
 }
 range.oninput=()=>{
  if(cancelled){reset();return;}
  const value=Number(range.value),l=value/100;
  colour.value=value===initial?original:'#'+channels.map(c=>{
   const v=l+(c-light)*span(l)/(span(light)||1);
   return Math.round(v*255).toString(16).padStart(2,'0');
  }).join('');
  out.value=value+'%';
  const item={...f,color:colour.value};
  const shape=furnSVG(item.type,item.w,item.d,item.color,item);
  sample.innerHTML=thumb.innerHTML=item.flip?`<g transform="scale(-1 1)">${shape}</g>`:shape;
 };
 range.onpointerdown=()=>{cancelled=false;};
 range.onpointercancel=reset;
 range.onkeydown=e=>{
  if(e.key!=='Escape'){cancelled=false;return;}
  e.preventDefault();e.stopPropagation();reset();range.blur();
 };
 range.onchange=()=>{
  if(cancelled||!range.isConnected||getF(f.id)!==f||colour.value===original)return;
  const keyboard=range.matches(':focus-visible');
  mutate(()=>{f.color=colour.value;},{appearanceEdit:true});
  if(keyboard)$('#colour-lightness')?.focus({preventScroll:true});
 };
}
const SWATCHES = ['#ffffff','#efe6d8','#e2cfb4','#d6b99a','#a57c56','#c9d6df','#c3cbd6','#d8c7dc','#b7c4b0','#9dbb8c','#cfc6b8','#8a7a5e','#4a4f55','#1f1d1b'];
function furniturePriceField(f,disabled=false){
  const parts=FurnishProject.curtainPurchaseParts(f);
  if(parts.length){
   const fabric=FurnishProducts.curtainFabricEstimate(f),rule=FurnishProducts.fields.curtainFullness;
   return `<section class="property-group"><h3>${tr('窗帘分项单价（元／套）','Curtain prices (¥ per set)')}</h3><div class="form"><label>${tr('褶倍率','Pleat fullness')}
    <input id="curtain-fullness" type="number" min="${rule.min}" step="any" value="${fabric.fullness}" ${disabled?'disabled':''}>
    <small class="muted">${tr('帘布用量','Fabric required')} ${fabric.meters} m</small></label>${parts.map(part=>`<label>${esc(part.kind)}${part.basis==='reference'?' · '+tr('参考价','Reference'):''}<input data-curtain-price="${part.component}" type="number" min="0" max="10000000" step="any" value="${part.basis==='missing'?'':part.price}" placeholder="${tr('待填写','Not entered')}" ${disabled?'disabled':''}>${part.fabricEstimate?`<small class="muted">${FurnishProject.curtainFabricFormula(part.fabricEstimate)}</small>`:''}</label>`).join('')}</div></section>`;
  }
  const archive=FurnishProject.archivedFurniturePrice(f);
  const value=priceOf(f,archive),basis=FurnishProject.furniturePriceBasis(f,value);
  const status=basis==='confirmed'?tr('已确认价','Confirmed price'):basis==='reference'?tr('参考价','Reference price'):'';
  const specification=archive?.fields?.panelVariant?archive.model+' · '+archive.variant:archive?.variant;
  return `<section class="property-group" aria-labelledby="f-price-label"><div class="form property-price-field">
    <div><label id="f-price-label" for="fP">${tr('单价（元）','Unit price (¥)')}</label>${status?`<small id="f-price-basis" class="muted" data-furniture-price>${status}</small>`:''}</div>
    <input id="fP" type="number" value="${basis==='missing'?'':value}" placeholder="${tr('待填写','Not entered')}" min="0" max="10000000" step="any" ${status?'aria-describedby="f-price-basis"':''} ${disabled?'disabled':''}>
  </div>${archive?`<p class="property-hint" data-archived-price>
    ${basis==='confirmed'?`<strong>${tr('归档参考价','Archived reference price')} ¥${(archive.priceFen/100).toFixed(2)}</strong><br>`:''}
    ${esc(specification)}${archive.detail?` · ${esc(tr(archive.detail,'Standard hardware only. Fabric and custom rails are priced separately.'))}`:''}<br>
    ${esc(archive.capturedOn)} · <a href="${esc(archive.sourceUrl)}" target="_blank" rel="noopener noreferrer">${tr('归档商品页','Archived listing')}</a>
  </p>`:''}</section>`;
}
function readFurniturePrice(input){
  const text=input.value.trim(),value=Number(text);
  if(input.validity?.badInput||!Number.isFinite(value)||value<0||value>1e7){
    throw Error(tr('请输入 0–10000000 元的单价，留空恢复参考价或待填写状态','Enter a price from ¥0 to ¥10,000,000. Clear it to restore the reference price or leave it blank.'));
  }
  return text===''?undefined:Number(value.toFixed(2));
}
function setFurniturePrice(f,value){
  if(value===undefined)delete f.price;
  else f.price=value;
}
function furnitureMeasuredSize(f){
  const measurements=FurnishDesign.furnitureHeightMeasurements(f,canvasEffectivePlan(),state.furniture);
  const {vertical}=measurements,{w,d}=FurnishProducts.dimensions(f);
  const box=f.pose3D?FurnishGeometry.bbox(FurnishProducts.planOutline(f)):null;
  const h=Number.isFinite(vertical?.top)&&Number.isFinite(vertical?.bottom)?vertical.top-vertical.bottom:NaN;
  return {...measurements,w:box?box[2]-box[0]:w,d:box?box[3]-box[1]:d,h};
}
function furnitureDimensionSummary(f,{verticalOnly=false}={}){
 const measurements=furnitureMeasuredSize(f),known=Number.isFinite(measurements.h);
 const mm=v=>String(Number(v.toFixed(2))),value=v=>Number.isFinite(v)?mm(v)+' mm':tr('待核对','Unknown');
 const height=known?mm(measurements.h):'—',size=verticalOnly?`${height} mm`:`${mm(measurements.w)} × ${mm(measurements.d)} × ${height} mm`;
 return `<div class="furniture-dimensions" data-furniture-dimensions><b>${size}</b><small>${f.pose3D?(verticalOnly?tr('姿态竖向高','Posed vertical height'):tr('姿态投影宽 × 深 × 竖向高','Posed footprint width × depth × vertical height')):verticalOnly?tr('包络高','Envelope height'):f.type==='block'?tr('长 × 宽 × 高','Length × width × height'):tr('占地宽 × 深 × 包络高','Footprint width × depth × envelope height')}</small><dl><div><dt>${tr('底部距地砖完成面','Bottom above finished floor')}</dt><dd>${value(measurements.bottom)}</dd></div><div><dt>${tr('顶部距地砖完成面','Top above finished floor')}</dt><dd>${value(measurements.top)}</dd></div><div><dt>${tr('顶部距房顶','Top to room ceiling')}</dt><dd>${value(measurements.roofGap)}</dd></div></dl><small>${!known?tr('高度未知，保留待核对','Height is unknown; verification required'):tr('高度从地砖完成面计；房顶距离按所在房间天花标高，负值表示超出。','Heights use the finished floor; ceiling gap uses the room ceiling elevation. Negative values indicate an overrun.')}</small></div>`;
}
function furnitureSizePanel(f,cabinetDesign){
  const m=furnitureMeasuredSize(f);
  const fmtSize=v=>Number.isFinite(v)?Number(v.toFixed(2)):tr('待核对','Unknown');
  const lengthLabel=f.type==='block'?tr('长','Length'):f.pose3D?tr('投影宽','Projected width'):tr('宽','Width');
  const depthLabel=f.type==='block'?tr('宽','Width'):f.pose3D?tr('投影深','Projected depth'):tr('深','Depth');
  const direct=FurnishProducts.editableFootprint(f);
  const rows=[[lengthLabel,m.w],[depthLabel,m.d],[f.pose3D?tr('竖向高度','Vertical height'):tr('包络高度','Envelope height'),m.h]];
  const reference=[[tr('底部距完成地面','Bottom above finished floor'),m.bottom],[tr('顶部距完成地面','Top above finished floor'),m.top],[tr('顶部距房顶','Top to ceiling'),m.roofGap]];
  return `<section class="property-group" data-furniture-height-fields><h3>${tr('尺寸与离地','Size and elevation')}</h3>
    ${direct?`<div class="form">${['w','d'].map((key,i)=>`<label>${rows[i][0]} mm<input id="f${key.toUpperCase()}" type="number" min="${FurnishProducts.footprintMinimum(f,key)}" max="20000" value="${f[key]}" ${furnitureLocked(f)?'disabled':''}></label>`).join('')}</div>`:''}
    <div data-furniture-dimensions>${propertyMetrics((direct?rows.slice(2):rows).map(([label,v])=>[label,fmtSize(v),Number.isFinite(v)?'mm':'']))}</div>
    <div class="form" data-elevation-fields></div>
    <p class="muted property-hint">${direct?tr('固定基准 · ','Anchor · ')+tr(...FurnishDesign.resizeAnchorChoices(f)[f.resizeAnchor||'center']):cabinetDesign?tr('从底部「详细设计」调整柜体尺寸。','Use Design in the bottom toolbar to adjust cabinet dimensions.'):f.paperArray?tr('通过纸品阵列设置调整整体尺寸。','Use the paper array settings to adjust overall dimensions.'):tr('从底部「尺寸」调整宽深。','Use Size in the bottom toolbar to adjust width and depth.')}</p>
    <details class="property-fold" data-property-fold="vertical" ${m.roofGap<0?'open':''}><summary>${tr('完成面与房顶净距','Finished-floor and ceiling clearances')}${m.roofGap<0?` <span class="property-warning">${tr('超出房顶','Above ceiling')}</span>`:''}</summary><dl class="property-facts">${reference.map(([label,v])=>`<div><dt>${label}</dt><dd>${fmtSize(v)}${Number.isFinite(v)?' mm':''}</dd></div>`).join('')}</dl><p class="muted property-hint">${tr('房顶净距按所在房间天花标高计算，负值表示超出。','Ceiling clearance uses the room ceiling elevation. Negative values indicate an overrun.')}</p></details>
  </section>`;
}
function waterheaterInstallationPanel(f){
  if(f.type!=='waterheater_flat')return '';
  const checks=FurnishDesign.waterheaterClearances(FurnishProject.effectivePlan(PLAN,state),f,{furniture:state.furniture||[]}),mm=v=>String(Math.floor((v+1e-6)*10)/10),shortfall=v=>String(Math.ceil((v-1e-6)*10)/10);
  const row=(label,check,top=false)=>check.gap===null
    ? `<p class="muted">${label}：${tr(top?'未找到所在房间，请调整位置并核对至少':'未找到该方向墙体或已知高度家具，请核对至少',top?'No room found; adjust position and verify at least':'No wall or furniture with known height found in this direction; verify at least')} ${check.required} mm ${tr('预留空间','clearance')}。</p>`
    : `<p class="${check.ok===false?'project-error':'muted'}">${label}：${mm(check.gap)} mm · ${tr('要求至少','Requires at least')} ${check.required} mm${check.ok===null?' · '+tr('待核对家具高度','Verify furniture height'):check.ok?' · '+tr('满足','Met'):' · '+tr('不足','Short by')+' '+shortfall(check.required-check.gap)+' mm'}</p>`;
  const s=f.heaterSocket,lk=furnitureLocked(f)?'disabled':'';
  const socketRow=checks.socket.gap===null?`<p class="muted">${tr('机身到插座：插座位置未设置，待核对至少 300 mm；不以右侧墙体或家具距离代替。','Heater to socket: position unset; verify at least 300 mm. Side walls or furniture do not determine this distance.')}</p>`:row(tr('机身到插座净距','Heater to socket clearance'),checks.socket);
  return `<h3>${tr('热水器安装预留','Heater installation clearance')}</h3><div id="waterheater-clearance" role="status" aria-live="polite">${row(tr('顶部净距','Top clearance'),checks.top,true)}${socketRow}</div><p class="muted small">${tr(`顶部按${checks.room?esc(nm(checks.room.name))+'的房间净高':'项目层高'} ${checks.ceilingHeight??'未知'} mm 核对；插座净距为机身外包面到插座中心的最短三维直线距离，不限制插座必须在右侧，也不代表电源线走线路径长度。`,`Top checked against ${checks.room?esc(nm(checks.room.name))+' room clear height':'project ceiling height'} of ${checks.ceilingHeight??'unknown'} mm. Socket clearance is the shortest 3D distance from the body envelope to the socket centre, on any side; not the cable route length.`)}</p><div class="form"><label class="full">${tr('插座位置','Socket position')}<select id="heaterSocketMode" ${lk}><option value="unset" ${!s?'selected':''}>${tr('未定 · 待核对','Unset · unverified')}</option><option value="set" ${s?'selected':''}>${tr('已定位 · 输入坐标','Located · enter coordinates')}</option></select></label>${s?['x','y','z'].map((key,i)=>`<label class="${i===2?'full':''}">${i===2?tr('插座中心离地高度','Socket centre height'):tr('插座中心','Socket centre')+' '+key.toUpperCase()} (mm)<input type="number" id="heaterSocket${key.toUpperCase()}" value="${s[key]}" min="${i===2?0:-1000000}" max="${i===2?20000:1000000}" step="10" ${lk}></label>`).join(''):''}</div>${s?`<p class="muted small">${tr('插座坐标固定在项目中；移动或旋转热水器不会移动插座。默认坐标只是输入起点，请按实际位置修改。','Socket coordinates stay fixed when the heater moves or rotates. Initial coordinates are placeholders; enter the actual location.')}</p>`:''}<button class="btn" id="heater-ceiling-settings">${checks.room?tr('修改房间净高','Change room clear height'):tr('修改层高','Change ceiling height')}</button>`;
}
function dishwasherInstallationPanel(f,result){
 if(!FurnishDesign.products().supports(f,'dishwasherDoorOpen')||f.obj)return '';
 result=result??FurnishProject.dishwasherChecks(FurnishProject.effectivePlan(PLAN,state),f,{furniture:state.furniture});if(!result)return '';
 const row=v=>`<p data-dishwasher-check="${v.kind}" data-check-ok="${v.ok===null?'unknown':v.ok}" class="${v.ok===false?'project-error':v.ok===null?'project-note':'muted'}">${v.ok===false?tr('需处理','Action needed'):v.ok===null?tr('待核对','Pending'):tr('已建模范围','Modelled scope')} · ${esc(v.message)}</p>`,passed=result.checks.filter(v=>v.ok===true);
 return `<h3>${tr('洗碗机安装与开启核对','Dishwasher installation and opening checks')}</h3><div id="dishwasher-checks" role="status" aria-live="polite"><p class="check-counts">${tr('需处理','Action needed')} ${result.checks.filter(v=>v.ok===false).length} · ${tr('待核对','Pending')} ${result.checks.filter(v=>v.ok===null).length}</p>${result.checks.filter(v=>v.ok!==true).map(row).join('')}${passed.length?`<details><summary>${tr('已建模范围未发现问题','No issues within modelled scope')} · ${passed.length}</summary>${passed.map(row).join('')}</details>`:''}</div><details class="muted small"><summary>${tr('核对范围与依据','Scope and assumptions')}</summary><p>${tr('结果与全案空间核对共用规则。开启包络是保守预留，不代表真实连杆逐板碰撞；未知高度和台面信息保留待核对。侧面／上方安装距离不随模型缩放。水电、软管、承重及现场未建模障碍另行核对。','Uses the same rules as project space checks. The opening envelope is conservative rather than a linkage simulation. Unknown heights or worktops need review. Installation distances do not scale with the model. Connections, hoses, loads and unmodelled site obstacles need separate checks.')}</p></details>`;
}
function inventoryArrayPanel(items){
 const first=items[0],id=first?.inventoryArray?.id;if(!first||!FurnishProducts.inventoryArrayConfig(first)||(!id&&items.length!==1)||items.some(f=>f.inventoryArray?.id!==id))return '';
 const members=id?FurnishDesign.inventoryMembers(state.furniture,id):[first],a=FurnishProducts.inventoryArrayConfig(members[0]),rule=FurnishProducts.definition(first).inventoryArray,lk=members.some(f=>furnitureLocked(f))?'disabled':'';
 const numeric=[['count','总数',members.length,1,rule.maxCount],['layers','层',Math.ceil(members.length/(a.columns*a.rows)),1,rule.maxCount],['rows','排',a.rows,1,rule.maxAxis],['columns','列',a.columns,1,rule.maxAxis],['gapX','左右间距 (mm)',a.gapX,rule.minGap,rule.maxGap],['gapZ','前后间距 (mm)',a.gapZ,rule.minGap,rule.maxGap],['gapY','层间间距 (mm)',a.gapY,rule.minGap,rule.maxGap]];
 return `<section class="inventory-array-panel" data-array-owner="${esc(members[0].id)}"><h3>物品阵列</h3><div class="form">${numeric.map(([key,label,value,min,max])=>`<label>${label}<input data-inventory-array="${key}" type="number" min="${min}" max="${max}" step="${['count','layers','rows','columns'].includes(key)?1:'any'}" value="${value}" ${lk}></label>`).join('')}<label>排列方式<select data-inventory-array="pattern" ${lk}>${[['grid','整齐排列'],['stagger','隔排错位半格']].map(([v,label])=>`<option value="${v}" ${v===a.pattern?'selected':''}>${label}</option>`).join('')}</select></label><label>单件平面转向<select data-inventory-array="angle" ${lk}>${rule.angles.map(v=>`<option value="${v}" ${v===a.angle?'selected':''}>${v}°</option>`).join('')}</select></label></div><p class="muted">${members.length} 件 · ${Math.ceil(members.length/(a.columns*a.rows))} 层 × ${a.rows} 排 × ${a.columns} 列。层、排、列沿阵列自身的上下、前后、左右，整体旋转后随之转动。改排或列保留总数，改层数按满层更新总数；末层可不满。以首件为基准，按列→排→层重排本组；新增件为计划采购。${rule.minGap<0?'负间距表示外框交叠；实际椅架仍参与碰撞核对。':''}</p>${id?`<button class="btn" data-inventory-detach ${lk}>解除阵列，保持现有位置</button>`:''}</section>`;
}
function bindInventoryArrayPanel(){
 document.querySelectorAll('.inventory-array-panel').forEach(panel=>{const apply=patch=>{try{const id=panel.dataset.arrayOwner,base=getF(id)?.inventoryArray?state:FurnishDesign.applyInventoryArray(state,id,{memberIds:[id],arrayId:uid()},uid),next=FurnishDesign.applyInventoryArray(base,id,patch,uid);mutate(()=>{state.furniture=next.furniture;if(next.objectLayers)state.objectLayers=next.objectLayers;});selectIds(getF(id)?[id]:[]);}catch(error){toast(error.message);renderPanel();}};panel.querySelectorAll('[data-inventory-array]').forEach(el=>el.onchange=()=>{if(!el.value.trim()){renderPanel();return;}try{const key=el.dataset.inventoryArray,first=getF(panel.dataset.arrayOwner),members=first.inventoryArray?FurnishDesign.inventoryMembers(state.furniture,first.inventoryArray.id):[first],patch=['count','layers','rows','columns'].includes(key)?FurnishProducts.arrayQuantityEdit(members.length,FurnishProducts.inventoryArrayConfig(first),key,Number(el.value),FurnishProducts.definition(first).inventoryArray):{[key]:key==='pattern'?el.value:Number(el.value)};if(Object.keys(patch).length)apply(patch);}catch(error){toast(error.message);renderPanel();}});const detach=panel.querySelector('[data-inventory-detach]');if(detach)detach.onclick=()=>apply({detach:true});});
}
function paperArrayPanel(f,lk){
 const rule=FurnishProducts.definition(f)?.paperArray;if(!rule||f.obj)return '';
 const a=FurnishProducts.paperArrayConfig(f),layout=FurnishProducts.paperArrayLayout(f),roll=rule.kind==='roll';
 const inputs=[['count','总数',1,rule.maxCount],['layers','层',1,rule.maxCount],['rows','排',1,rule.maxAxis],['columns','列',1,rule.maxAxis],['unitW',roll?'单卷横径 (mm)':'单包宽 (mm)',rule.minUnit,rule.maxUnit],['unitD',roll?'单卷纵径 (mm)':'单包深 (mm)',rule.minUnit,rule.maxUnit],['unitH',roll?'单卷高 (mm)':'单包高 (mm)',rule.minUnit,rule.maxUnit],['gapX','左右净间距 (mm)',0,rule.maxGap],['gapZ','前后净间距 (mm)',0,rule.maxGap],['gapY','层间净间距 (mm)',0,rule.maxGap]];
 const labels={upright:roll?'竖放':'平放',turn:'平放 · 转90°','side-x':'横放 · 轴沿左右','side-z':'横放 · 轴沿前后','edge-x':'侧立 · 原高度沿左右','edge-z':'侧立 · 原高度沿前后'};
 return `<fieldset class="full"><legend>纸品阵列</legend><div class="form">${inputs.map(([key,label,min,max])=>`<label>${label}<input data-paper-array="${key}" type="number" min="${min}" max="${max}" step="${['count','layers','rows','columns'].includes(key)?1:.1}" value="${key==='layers'?layout.layers:Number(a[key].toFixed(3))}" ${lk}></label>`).join('')}<label>排列方式<select data-paper-array="pattern" ${lk}>${[['grid','整齐排列'],['stagger','隔排错位半格']].map(([v,n])=>`<option value="${v}" ${a.pattern===v?'selected':''}>${n}</option>`).join('')}</select></label><label>单件朝向<select data-paper-array="orientation" ${lk}>${rule.orientations.map(v=>`<option value="${v}" ${a.orientation===v?'selected':''}>${labels[v]}</option>`).join('')}</select></label></div><p><strong>${a.count} 件 · ${layout.layers} 层 × ${a.rows} 排 × ${a.columns} 列 · ${[layout.w,layout.d,layout.h].map(v=>Number(v.toFixed(1))).join(' × ')} mm</strong></p><p class="muted">层、排、列沿阵列自身的上下、前后、左右，整体旋转后随之转动。改排或列保留总数，改层数按满层更新总数；末层可不满。按列→排→层填充；错位不代表实物堆放稳定。整体尺寸随参数计算，整组旋转和底部离地仍可调整。${f.paperArray?'':'当前保留原排布；修改任一阵列参数后开始参数化生成。'}</p></fieldset>`;
}
function curtainDriveControls(f,lk){
 const P=FurnishProducts,drive=P.curtainDrive(f);
 if(!drive)return '';
 const electric=drive.mode==='electric',selected=P.curtainMotor(f),style=P.value(f,'curtainStyle');
 const side=P.curtainMotorSide(f),offer=selected&&FurnishProject.curtainMotorOffer(selected);
 const paths=selected?.references;
 const dimensions=paths&&globalThis.FurnishModelAssets?.reference?.(paths.dimensions),diagram=paths&&globalThis.FurnishModelAssets?.reference?.(paths.diagram);
 return `<div class="form"><label>${tr('操控方式','Control mode')}<select id="curtain-drive" ${lk}>
  <option value="manual" ${!electric?'selected':''}>${tr('手动','Manual')}</option>
  <option value="electric" ${electric?'selected':''}>${tr('电动','Electric')}</option>
 </select></label>${electric?`<label>${tr('窗帘电机','Curtain motor')}<select id="curtain-motor" ${lk}>
  <option value="pending" ${drive.motor==='pending'?'selected':''}>${tr('待选型号','Model pending')}</option>
  ${P.curtainMotors.map(motor=>`<option value="${motor.id}" ${selected===motor?'selected':''} ${motor.styles.includes(style)?'':'disabled'}>${motor===P.mijiaCurtainMotor?tr('米家 3 Pro（仅双开）','Mijia 3 Pro (double only)'):tr('米家 3','Mijia 3')}</option>`).join('')}
  <option value="other" ${drive.motor==='other'?'selected':''}>${tr('其他品牌或型号','Other brand or model')}</option>
 </select></label><label>${tr('电机安装侧','Motor installation side')}<select id="curtain-motor-side" ${lk}>
  ${!selected?`<option value="">${tr('待确认','Pending')}</option>`:''}
  <option value="left" ${side==='left'?'selected':''}>${tr('左装','Left end')}</option>
  <option value="right" ${side==='right'?'selected':''}>${tr('右装','Right end')}</option>
 </select><small class="muted">${tr('站在室内面向窗帘时的左右','Left and right as seen from inside the room')}</small></label>${drive.motor==='other'?`<label class="full">${tr('品牌及型号','Brand and model')}<input id="curtain-motor-label" maxlength="120" value="${esc(drive.label??'')}" ${lk}></label>`:''}
 ${selected?`<p class="property-hint" style="grid-column:1/-1">${tr('已建模电机','Modeled motor')} · ${[selected.size[0],selected.size[2],selected.size[1]].join(' × ')} mm · ${tr('安装净空待现场核对','Verify installation clearance on site')}.<br> ${offer?`${tr('硬件参考价','Hardware reference price')} ${'¥'+(offer.priceFen/100).toFixed(2)} · ${tr('归档商品说明','Archived listing notes')} · ${esc(offer.detail)} · <a href="${esc(offer.sourceUrl)}" target="_blank" rel="noopener noreferrer">${tr('归档商品页','Archived listing')}</a>`:''}</p>
 ${dimensions&&diagram?`<details style="grid-column:1/-1"><summary>${tr('型号尺寸图与安装示意','Model dimensions and installation illustration')}</summary>
  <img loading="lazy" src="${esc(dimensions)}" alt="${esc(selected.model)} · ${tr('电机尺寸图','Motor dimensions')}" style="display:block;max-width:100%;height:auto">
  <img loading="lazy" src="${esc(diagram)}" alt="${esc(selected.model)} · ${tr('安装示意','Installation illustration')}" style="display:block;max-width:100%;height:auto">
 </details>`:''}`:
 `<p class="property-hint" style="grid-column:1/-1">${tr('待确认 · 需核对该型号的安装图、尺寸和净空。可先选安装侧。','Pending · Check installation diagrams, dimensions and clearance for this model. You can choose a planned side now.')}</p>`}`:''}</div>`;
}
function curtainOpeningInputs(f){
 const sides=FurnishProducts.curtainOpening.sideFields;
 return ['curtainOpen',...(f.flip?[...sides].reverse():sides)];
}
function curtainOpeningControls(f,lk){
 const P=FurnishProducts;
 const input=(id,label,open)=>`<label>${label} (%)<input id="${id}" type="number" min="0" max="100" step="1" value="${open===null?'':Math.round(open*100)}" ${open===null?`placeholder="${tr('左右不同','Mixed')}"`:''} ${lk}></label>`;
 const [,left,right]=curtainOpeningInputs(f).map(key=>P.value(f,key));
 if(left===undefined)return input('covering-open',tr('收起比例','Opening'),P.value(f,'curtainOpen'));
 return input('covering-open',tr('双帘联动','Both panels'),left===right?left:null)
  +input('covering-left-open',tr('左帘开启','Left panel'),left)
  +input('covering-right-open',tr('右帘开启','Right panel'),right);
}
function networkPortControl(f,locked){
 if(!FurnishProducts.supports(f,'networkPort'))return '';
 const enabled=FurnishProducts.value(f,'networkPort');
 return `<label class="full">${tr('网络端口','Network port')}<select name="networkPort" ${locked}>
  <option value="off" ${enabled?'':'selected'}>${tr('关闭','Off')}</option>
  <option value="on" ${enabled?'selected':''}>${tr('开启 · 可关联多根网线','On · accepts multiple network cables')}</option>
 </select><small class="muted">${tr('关闭后，已关联的网线将标为待核对。','Turning off flags linked cables for review.')}</small></label>`;
}
function panelColorSelect(f,attributes,locked){
 const colors=FurnishProducts.panelColorPresets(f);
 if(!colors.length)return '';
 const color=f.color?.toLowerCase();
 return `<label class="full">${tr('G12 系列配色','G12 finish')}<select ${attributes} ${locked}><option value="">${tr('自定义颜色','Custom color')}</option>${colors.map(([hex,label])=>`<option value="${hex}" ${color===hex?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`;
}
function furnPanel(f){
  const panelSpec=FurnishProducts.family(f,'wall-panel')?FurnishProducts.panelSpec(f):null;
  const fixedPanelColor=panelSpec?.series;
  const pocketSpec=FurnishProducts.definition(f)?.pocket,telescopicSpec=FurnishProducts.definition(f)?.telescopic,movingTracks=telescopicSpec?FurnishProducts.slidingLayout(f).floorTracks.length:0;
  const cabinetDesign=furnitureUsesDetailedDesign(f);
  const installation=FurnishProducts.dishwasherInstallation(f)?FurnishProject.dishwasherChecks(canvasEffectivePlan(),f,{furniture:state.furniture}):null;
  const fridge=['fridge','fridge_french_drawer'].includes(f.type);
  const fridgeCabinets=fridge?state.furniture.filter(g=>!furnitureError(g)&&FurnishCabinet.supported(g)&&FurnishCabinet.fridgeBay(g)).sort((a,b)=>Math.hypot(a.cx-f.cx,a.cy-f.cy)-Math.hypot(b.cx-f.cx,b.cy-f.cy)):[];
  const laundry=FurnishDesign.products().family(f,'laundry');
  const robotSpec=typeof FurnishRobotVacuumModel!=='undefined'?FurnishRobotVacuumModel.specs[f.type]:null;
  const r = isOutside(f) ? null : roomAt(f.cx, f.cy), custom = f.type === 'custom' || f.type === 'customround', lk = furnitureLocked(f) ? 'disabled' : '';
  const clashWith = collisions(f.id).map(p => getF(p[0] === f.id ? p[1] : p[0])).filter(Boolean);
  const fridgeConflictDetails=clashWith.flatMap(g=>{const fit=FurnishCabinet.fridgeBayFit(f,g)||FurnishCabinet.fridgeBayFit(g,f)||FurnishCabinet.hoodBayFit(f,g)||FurnishCabinet.hoodBayFit(g,f);return fit&&!fit.fits?fit.reasons:[];});
  const btn = (act, icon, label, on) => `<button class="btn ${on ? 'on' : ''}" data-act="${act}" title="${label}" aria-label="${label}">${ico(icon)}</button>`;
  const pad = Math.max(f.w, f.d)*.1;
  const layerKey='furniture:'+f.id,layer=FurnishLayers.layer(state,layerKey),layerLocked=FurnishLayers.locked(state,layerKey);
  const thumbnail=`<div class="fthumb" aria-hidden="true"><svg viewBox="${-f.w/2-pad} ${-f.d/2-pad} ${f.w+2*pad} ${f.d+2*pad}">${f.flip ? `<g transform="scale(-1 1)">${furnSVG(f.type,f.w,f.d,f.color,f)}</g>` : furnSVG(f.type,f.w,f.d,f.color,f)}</svg></div>`;
  const meta=`<div class="property-object-meta"><button class="btn furniture-layer-link" onclick="FurnishObservationLayers.open()">${tr('图层','Layer')} · ${esc(layer.name)}</button>${lk?`<span class="property-lock">${ico('lock')}${layerLocked?tr('图层锁定','Layer locked'):tr('已锁定','Locked')}</span>`:''}</div>`;
  const kitchen=kitchenPanel(f),heater=waterheaterInstallationPanel(f),dishwasher=dishwasherInstallationPanel(f,installation);
  const motorized=FurnishProducts.value(f,'coveringMotorized');
  const liftControl=FurnishProducts.supports(f,'coveringMotorized')?`<label>${tr('升降方式','Lift control')}<select id="covering-motorized" ${lk}>
    <option value="manual" ${!motorized?'selected':''}>${tr('手动升降','Manual lift')}</option>
    <option value="motorized" ${motorized?'selected':''}>${tr('电动升降','Motorized lift')}</option>
   </select></label>`:'';
  return `<div class="furniture-property-card">
    ${propertyObjectHeader(nm(FurnishProducts.kind(f)),nm(propertyFurnitureName(f)),{thumbnail,meta})}
    <div class="object-tools" role="group" aria-label="${tr('常用操作','Common actions')}">
      ${btn('rotL','rotL',tr('逆时针旋转 90°','Rotate left 90°'))}
      ${btn('rotR','rotR',tr('顺时针旋转 90° (R)','Rotate right 90° (R)'))}
      ${btn('flip','flip',tr('镜像','Mirror'))}
      ${btn('dup','copy',tr('复制一份','Duplicate'))}
      ${btn('del','trash',tr('删除','Delete'))}
      ${btn('lock',lk?'lock':'unlock',lk?tr('解锁 (L)','Unlock (L)'):tr('锁定 (L)','Lock (L)'),!!lk)}
    </div>
    ${isOutside(f) ? `<div class="alert">${ico('warn')}<span>${tr('这件家具在户型外','This item is outside the plan')}</span><button class="btn" data-act="rescueOne">${tr('移回','Bring back')}</button></div>` : ''}
    ${clashWith.length ? `<div class="alert">${ico('warn')}<span>${tr('与以下家具重叠：','Overlaps: ')}${clashWith.map(g => esc(nm(g.name))).join('、')}</span></div>` : ''}
    ${fridgeConflictDetails.length?`<div class="alert" id="fridge-bay-conflict-details"><span>${fridgeConflictDetails.map(message=>esc(message)).join('<br>')}</span></div>`:''}
    ${furnitureSizePanel(f,cabinetDesign)}
    <section class="property-group" data-model-adjustments><h3>${FurnishProducts.family(f,'side-table')?tr('抽屉开合','Drawer operation'):tr('专属设置','Item settings')}</h3>
    ${inventoryArrayPanel([f])}
    ${paperArrayPanel(f,lk)}
    ${FurnishProducts.family(f,'stack-stool')?`<div class="form"><label>${tr('叠放数量','Stack count')}<input id="stool-count" type="number" min="${FurnishProducts.fields.stoolCount.min}" max="${FurnishProducts.fields.stoolCount.max}" step="1" value="${FurnishProducts.value(f,'stoolCount')}" ${lk}></label><label>${tr('每把叠放增高','Stacking pitch')} (mm)<input id="stool-pitch" type="number" min="${FurnishProducts.fields.stoolPitch.min}" max="${FurnishProducts.fields.stoolPitch.max}" step="1" value="${FurnishProducts.value(f,'stoolPitch')}" ${lk}></label><label class="full">${tr('整叠底部离地','Stack bottom above floor')} (mm)<input id="stool-bottom" type="number" min="${FurnishProducts.fields.mountHeight.min}" max="${FurnishProducts.fields.mountHeight.max}" step="1" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label></div><p><strong>${tr('叠放总尺寸','Stack dimensions')}：${f.w} × ${f.d} × ${FurnishProducts.stoolStack(f).height} mm</strong></p><p class="muted">${tr('单把高467 mm；默认增高70 mm为图片估算，请按实物修正。总高=单把高度+(数量−1)×增高。柜体请比较内部净宽、净深、净高，另留取放余量；本模型不验证实物叠放稳定性。','Single stool 467 mm; default 70 mm pitch is an image estimate. Adjust after measuring. Compare internal cabinet clearance and allow room for handling; stacking stability is not verified.')}</p>`:''}
    ${FurnishProducts.family(f,'window-covering')?`<div class="form">${curtainOpeningControls(f,lk)}<label>${tr('完全放下时底部离地','Bottom when fully lowered')} (mm)<input id="covering-bottom" type="number" min="0" max="20000" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label>${liftControl}${FurnishProducts.supports(f,'blindAngle')?`<label>${tr('百叶角度','Slat angle')} (°)<input id="covering-angle" type="number" min="0" max="85" value="${FurnishProducts.value(f,'blindAngle')}" ${lk}></label>`:''}${FurnishProducts.supports(f,'shadeMode')?`<label>${tr('日夜调光','Light control')}<select id="covering-mode" ${lk}><option value="day" ${FurnishProducts.value(f,'shadeMode')==='day'?'selected':''}>${tr('日间 · 条纹对齐','Day · aligned')}</option><option value="night" ${FurnishProducts.value(f,'shadeMode')==='night'?'selected':''}>${tr('夜间 · 条纹错位','Night · staggered')}</option></select></label>`:''}</div><p class="muted">${FurnishProducts.supports(f,FurnishProducts.curtainOpening.sideFields[0])?tr('0% 合拢，100% 收到两端。左右以站在室内面对窗帘为准。3D 中点击帘片可单独开关。','0% closed, 100% stacked at the ends. Left and right are as seen from inside the room. Click a panel in 3D to toggle it independently.'):tr('0%完全展开，100%收起。高度指完全展开的外包高度；升降时顶部固定，底部上移。百叶0°水平、85°近闭合，收起时自动转平。通用模型尺寸为布局假设，纱帘半透为视觉近似；遮光等级、边缝漏光及安装预留需按实物核对。','0% deployed, 100% gathered. Height is the fully deployed envelope; lifting keeps the top fixed. Slats: 0° horizontal, 85° nearly closed; flatten on lifting. Generic layout models; transparency is visual. Verify light blocking, edge gaps and installation with the actual product.')}</p>`:''}
    ${fridge&&fridgeCabinets.length?`<div class="form"><label class="full">${tr('目标餐边柜','Target sideboard')}<select id="fridge-bay-target" ${lk}>${fridgeCabinets.map(g=>`<option value="${esc(g.id)}">${esc(nm(g.name))} · ${g.w}×${g.d} mm</option>`).join('')}</select></label></div><button class="btn" id="fridge-center-bay" ${lk}>${tr('在冰箱位左右居中','Center within fridge bay')}</button><p class="muted">${tr('只沿柜体宽度方向移动冰箱，前后位置及朝向保持不变。调整柜体后可再次点击对齐。','Moves only across the cabinet width; front/back position and orientation stay unchanged. Click again after moving or resizing the cabinet.')}</p>`:''}
    ${FurnishProducts.supports(f,'curtainStyle')?`<div class="form"><label class="full">${tr('开合方式','Opening style')}<select id="curtainStyle" ${lk}><option value="single" ${FurnishProducts.curtainMotor(f)?.styles.includes('single')===false?'disabled':''} ${f.curtainStyle==='single'?'selected':''}>${tr('单开 · 向一侧收拢','Single · stack to one side')}</option><option value="double" ${f.curtainStyle!=='single'?'selected':''}>${tr('双开 · 向两侧收拢','Double · stack to both sides')}</option></select></label></div><p class="muted">${tr('3D 点击布幔开启或关闭。米家 3 单开时按电机安装侧收拢。手动单开可用镜像切换。','Click the fabric in 3D to open or close. A single Mijia 3 panel stacks at the motor end. Mirror a manual single panel to switch sides.')}</p>`:''}
    ${curtainDriveControls(f,lk)}
    ${FurnishDesign.products().supports(f,'floorTrack')?`<div class="form"><label class="full">${telescopicSpec?tr('轨道形式','Track system'):tr('下轨道','Bottom track')}<select id="fFloorTrack" ${lk}><option value="false" ${(FurnishDesign.products().value(f,'floorTrack'))===false?'selected':''}>${telescopicSpec?tr('吊轨（默认）','Hanging track (default)'):tr('无地轨 · 吊轨','No floor track')}</option><option value="true" ${(FurnishDesign.products().value(f,'floorTrack'))===true?'selected':''}>${telescopicSpec?tr('地轨 · '+movingTracks+' 条','Floor tracks · '+movingTracks):tr('有下轨道','With bottom track')}</option></select></label></div><p class="muted">${telescopicSpec?.allMoving?tr('独立门组按家具摆放；3D 点击门扇或在下方设置开合，状态同步保存。','Place as an independent door group. Click a panel in 3D or set the position below; both views save the same position.'):tr('进入 3D 点击门窗扇开关；镜像可改变叠合侧。独立门窗按家具摆放；墙体洞口请在「编辑户型」中添加门窗，再选中洞口设置扇型。','Click panels in 3D to open or close; mirror to change the stacking side. For a wall opening, add a door or window in the floor-plan editor and then select its panel style.')}</p>`:''}
    ${telescopicSpec&&!telescopicSpec.allMoving?`<p class="muted">${tr('吊轨不设贯穿地面的轨道；地轨一条对应一扇移动门，停靠扇不计入。双联动 1 条，三联动 2 条。','Hanging doors have no full-width floor rails. Floor rails match the moving leaves: one for two-panel telescopic doors, two for three-panel doors.')}</p>`:''}
    ${pocketSpec?.panels===3?`<div class="form"><label>墙袋收纳侧<select id="fSlidingStackSide" ${lk}><option value="left" ${FurnishProducts.value(f,'slidingStackSide')==='left'?'selected':''}>向左入袋</option><option value="right" ${FurnishProducts.value(f,'slidingStackSide')==='right'?'selected':''}>向右入袋</option></select></label></div>`:''}${pocketSpec?`<div class="form"><label>口袋门状态<select id="fSlidingOpen" ${lk}><option value="true" ${FurnishProducts.value(f,'slidingOpen')?'selected':''}>${pocketSpec.panels===3?'打开 · 单侧三扇入袋':'打开 · 两侧入袋'}</option><option value="false" ${!FurnishProducts.value(f,'slidingOpen')?'selected':''}>${pocketSpec.panels===3?'关闭 · 三扇实芯门':'关闭 · 实芯双门'}</option></select></label></div><p class="muted">总宽${pocketSpec.panels===3?'含单侧墙袋':'含左右墙袋'}；开口 ${Math.round(FurnishProducts.pocketLayout(f).opening)} mm，开口高 ${Math.round(FurnishProducts.pocketLayout(f).clearHeight)} mm。18mm墙袋面板、40mm门扇、300mm门头均为布局假设；不代表五金、承重或隔声性能。无贯通地轨；检修、密封与吊顶连接待深化。</p>`:''}
    ${!pocketSpec&&FurnishProducts.supports(f,'slidingStackSide')?`<div class="form"><label>${tr('收门方向','Stacking side')}<select id="fSlidingStackSide" ${lk}><option value="left" ${FurnishProducts.value(f,'slidingStackSide')==='left'?'selected':''}>${tr('向左收门','Stack left')}</option><option value="right" ${FurnishProducts.value(f,'slidingStackSide')==='right'?'selected':''}>${tr('向右收门','Stack right')}</option></select></label><label>${tr('开合效果','Door position')}<select id="fSlidingOpen" ${lk}><option value="false" ${!FurnishProducts.value(f,'slidingOpen')?'selected':''}>${tr('关闭','Closed')}</option><option value="true" ${FurnishProducts.value(f,'slidingOpen')?'selected':''}>${tr('打开','Open')}</option></select></label></div><p class="muted">${tr('单扇厚度','Panel thickness')} ${telescopicSpec.leafDepth} mm · ${tr('整组深度独立设置','Overall depth is independent')}。${tr('超白玻璃，默认吊轨；可选两条地轨。宽度为闭合洞口跨度；顶轨延伸至收门侧，需另留约一扇门宽的收门空间。左右按面对门正面理解，镜像后反转。开合设置在 2D / 3D 中同步保存。','Ultra-clear glass; hanging by default, with two optional floor rails. Width is the closed opening span. Allow about one panel width beside the opening for stacking and the extended rail. Sides face the door front and reverse when mirrored. Position is saved in both views.')}</p>`:''}
    ${FurnishProducts.supports(f,'slidingTrackOrder')?`<div class="form"><label class="full">${tr('活动扇所在侧','Leading panel side')}<select id="fSlidingTrackOrder" ${lk}>${FurnishProducts.fields.slidingTrackOrder.values.map(v=>`<option value="${v}" ${FurnishProducts.value(f,'slidingTrackOrder')===v?'selected':''}>${v==='leading-front'?tr('靠正面 · 外侧','Front · outside'):tr('靠背面 · 内侧','Back · inside')}</option>`).join('')}</select></label></div><p class="muted">${telescopicSpec?.allMoving?tr('此处设置行程较大的活动扇位于前轨还是后轨；两扇始终同向叠合。','Choose the front or back track for the leading panel; both panels always stack in the same direction.'):tr('活动扇是远离叠合侧、移动行程最大的门扇。正面随门组旋转；切换内外只调整门扇前后顺序。转角门以矩形直边搭接。','The leading panel travels furthest from the stack. Front follows the door orientation. This setting reverses the tracks; corner leaves meet with straight rectangular edges.')}</p>`:''}
    <div class="form">
      ${f.type==='shower_arrow_cream'?`<label>${tr('顶部调节段','Upper rise')} (mm)<input id="fShowerRise" type="number" min="${FurnishDesign.products().fields.showerRise.min}" max="${FurnishDesign.products().fields.showerRise.max}" value="${FurnishDesign.products().value(f,'showerRise')}" ${lk}></label><label>${tr('手持倾角','Hand shower tilt')} (°)<input id="fShowerHandAngle" type="number" min="${FurnishDesign.products().fields.showerHandAngle.min}" max="${FurnishDesign.products().fields.showerHandAngle.max}" step="1" value="${Math.round(FurnishDesign.products().value(f,'showerHandAngle')*100)/100}" ${lk}></label><p class="muted" style="grid-column:1/-1">${tr('升降仅移动上部弯管和顶喷；手持以夹座为轴旋转。倾角 0–35° 为展示范围，厂家限位未标注。高度字段为顶部调节段 400 mm 时的基准高度。','Rise moves the upper pipe and rain head; the hand shower pivots at its holder. Tilt range is for display. Height is the baseline at a 400 mm rise.')}</p>`:''}
      ${f.type==='shower_arrow_cream'?`<label class="full">${tr('混水器中心离地高度','Mixer centre above floor')} (mm)<input id="fShowerMixerHeight" type="number" min="${FurnishDesign.products().fields.showerMixerHeight.min}" max="${FurnishDesign.products().fields.showerMixerHeight.max}" step="1" value="${Math.round(FurnishDesign.showerInstallation(f).mixer*100)/100}" ${lk}></label><p class="muted" style="grid-column:1/-1">${tr('安装高度以混水器中心为基准，默认 1000 mm。顶喷升降或尺寸缩放保持混水器中心离地高度；软管最低点随模型派生。','Installation height is measured to the mixer centre, default 1000 mm. Rise and resizing retain this anchor; the lowest hose point is derived.')}</p>`:''}
      ${telescopicSpec?.allMoving?`<p class="muted full" style="grid-column:1/-1">${tr('同高门组的关闭端垂直相接、且收门方向均远离转角时，自动拼接顶轨并取消交会处固定侧框。改变位置、高度或收门方向后重新判断。','Perpendicular closing ends join without a corner post when both groups have the same rail elevation and stack away from the corner. Position, height or stacking changes recalculate the joint.')}</p>`:telescopicSpec?`<p class="muted full" style="grid-column:1/-1">${tr('同高的双／三联动门端部垂直相接时，顶轨自动拼接，交会处不设立柱，门扇向远离转角的一侧收拢。移动或改变高度后自动重新判断。','Perpendicular telescopic door ends at the same rail elevation join automatically without a corner post; panels stack away from the corner.')}</p>`:''}
      ${f.type==='tripleslidingwindow'?`<label class="full">${tr('窗台高','Sill height')} (mm)<input id="fMountHeight" type="number" min="0" max="20000" value="${FurnishDesign.products().value(f,'mountHeight')}" ${lk}></label>`:''}
      ${FurnishProducts.family(f,'folding-table')&&!f.obj?`<label class="full">${tr('桌面形态','Table shape')}<select id="folding-table-pose" ${lk}>${[['round','圆桌 · 全展开','Round · fully open'],['single','单边收起 · 扇形桌','One leaf down'],['capsule','双边收起 · 胶囊桌','Both leaves down']].map(([v,zh,en])=>`<option value="${v}" ${FurnishProducts.value(f,'foldingTablePose')===v?'selected':''}>${tr(zh,en)}</option>`).join('')}</select></label><label class="full">${tr('桌面离地高度','Tabletop height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="10" max="20000" step="1" ${lk}></label><p class="muted full" style="grid-column:1/-1;margin:0">${tr('宽／深为当前形态占地，切换时桌架位置保持。1100款收起深740；1300款图示实标1305，单边1075／双边848 mm。1200款双边793、单边996.5 mm为插值草模；1100款单边920 mm为对称推算。高度760 mm；尺寸编辑为布局缩放，价格待填写。','Width/depth describe the current shape; folding keeps the frame in place. 1100: closed depth 740. 1300: reference diameter 1305, single 1075 / closed 848 mm. 1200 uses interpolated depths 996.5 / 793; 1100 single depth 920 is inferred. Height 760 mm; resizing is for layout. Price unknown.')}</p>`:''}
      ${FurnishProducts.definition(f)?.manifold&&!f.obj?`<label>${tr('管路数量（路）','Heating circuits')}<input id="fManifoldLoops" type="number" min="${FurnishProducts.fields.manifoldLoops.min}" max="${FurnishProducts.fields.manifoldLoops.max}" step="1" value="${FurnishProducts.value(f,'manifoldLoops')}" ${lk}></label><label>${tr('上排左侧主管长度','Upper left main pipe length')} (mm)<input id="fManifoldLeft" type="number" min="${FurnishProducts.definition(f).manifold.minRun}" max="${FurnishProducts.definition(f).manifold.maxLeft}" value="${FurnishProducts.manifoldLayout(f).lengths.upper}" ${lk}></label><label>${tr('下排左侧主管长度','Lower left main pipe length')} (mm)<input id="fManifoldLower" type="number" min="${FurnishProducts.definition(f).manifold.minRun}" max="${FurnishProducts.definition(f).manifold.maxLeft}" value="${FurnishProducts.manifoldLayout(f).lengths.lower}" ${lk}></label><label>${tr('总高度','Overall height')} (mm)<input id="fH" type="number" min="${FurnishProducts.definition(f).manifold.minHeight}" max="20000" value="${FurnishProducts.height(f)}" ${lk}></label><label>${tr('最低点离地','Bottom above floor')} (mm)<input id="fMountHeight" type="number" min="0" max="20000" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label><p class="muted full" style="grid-column:1/-1">${tr('参考图近似模型；右侧分集水排宽度随路数变化（支路间距暂定 50 mm），上下排左侧主管长度可独立输入，改变路数保留两项长度。各长度从本排立管最左外沿量至黄铜排入口，允许下排长于上排。总宽按较长一排派生，直接修改总宽会按比例缩放两项长度。新建外包默认 800 × 180 × 600 mm（用户确认），5 路时上排左长 450、下排 330 mm 为内部布局假设；最低点含下垂管线。正面为阀柄侧，左右随旋转／镜像。品牌、价格、真实管径及安装预留待核对。','Photo-inspired layout model. Header width follows circuit count with an estimated 50 mm pitch; upper and lower left main lengths are independently editable and retained when changing circuit count. Each measures from its riser outer edge to the brass inlet; either row may be longer. Overall width uses the longer row; editing overall width proportionally scales both lengths. Defaults: 5 circuits, upper 600 mm, lower 330 mm, height 500 mm and depth 140 mm. All are layout estimates; bottom includes pipe tails. Front faces the valve handles; directions follow rotation/mirroring. Brand, price, pipe sizes and installation clearances are unconfirmed.')}</p>`:''}
      ${FurnishProducts.definition(f)?.wallRecess?`<label>${tr('箱底离地','Box bottom above floor')} (mm)<input id="fMountHeight" type="number" min="0" max="20000" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label><button type="button" class="btn full" id="fEmbedWall" ${lk}>${tr('嵌入最近墙面','Embed in nearest wall')}</button><p class="muted full" style="grid-column:1/-1">${tr('宽为正面横向尺寸，深为入墙方向尺寸，高为竖向尺寸，均含面板。初始尺寸与箱底离地 1200 mm 仅为示例，请按实物填写。嵌入后正面齐墙，可旋转、移动调整；三维按箱体范围裁切墙体及饰面。墙厚、结构及施工开槽须现场核对。','Width across front, depth into wall, height vertically; includes panel. Initial size and 1200 mm bottom height are examples. Embedding aligns front with nearest wall; verify structure on site.')}</p>`:''}
      ${f.type==='block'?`<label class="full">${tr('高','Height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="10" max="20000" step="1" ${lk}></label><label class="full">${tr('底部离地高度','Bottom height above floor')} (mm)<input type="number" id="fMountHeight" value="${FurnishProducts.value(f,'mountHeight')}" min="${FurnishProducts.fields.mountHeight.min}" max="${FurnishProducts.fields.mountHeight.max}" step="1" ${lk}></label><p class="muted full" style="grid-column:1/-1;margin:0">${tr('长、宽、高为块体外部尺寸；底部离地高度相对于家具地面基准，0 为落地，可设为悬空物体。','Length, width and height are the outer dimensions. Bottom height is relative to the furniture floor datum; use 0 for floor standing or a positive value for a suspended object.')}</p>`:''}
      ${f.type==='waterheater_flat'||laundry?`<label class="full">${laundry?tr('底部离地高度 Z','Bottom height above floor Z'):tr('底部离地高度','Bottom height above floor')} (mm)<input type="number" id="fMountHeight" value="${FurnishDesign.products().value(f,'mountHeight')}" min="0" max="20000" step="10" ${lk}></label><p class="muted" style="grid-column:1/-1;margin:0">${laundry?tr('Z 为地面到机身底部的距离；中心对齐叠放时，上层 Z = 下层 Z + 下层机身高度 + 上层设置的连接层高度。尺寸与离地高度随项目保存。','Z measures floor to appliance bottom. For aligned stacks, upper Z = lower Z + lower body height + the upper appliance’s connector height. Dimensions and elevation are saved with the project.'):tr('从地面到热水器最底部的距离，调整后同步到 3D 并随项目保存。','Distance from the floor to the lowest part of the heater; updates 3D and is saved with the project.')}</p>`:''}
      ${FurnishProducts.definition(f)?.washerProfile?`<p class="muted full">TG10K60W · 10kg · 595×560×850 mm。参考安装空位625×600×865 mm（开放不封闭柜），带柜门建议深605 mm；左右各15、顶部15、背部30 mm。仅展示所给安装图，不代表已自动核对全部预留。水电／软管位置待核对。</p>`:''}
      ${FurnishProducts.definition(f)?.circulator&&!f.obj?`<label>${tr('加长立柱','Extension poles')}<select id="fan-poles" ${lk}>${FurnishProducts.definition(f).circulator.presets.map((h,i)=>`<option value="${i}" ${Math.abs(FurnishProducts.height(f)-h)<.01?'selected':''}>${i} ${tr('段','sections')} · ${h} mm${i<2?' '+tr('（估算）','(estimated)'):''}</option>`).join('')}${!FurnishProducts.definition(f).circulator.presets.includes(FurnishProducts.height(f))?`<option value="custom" selected>${tr('自定义高度','Custom height')}</option>`:''}</select></label><label>${tr('底部离地高度','Bottom above floor')} (mm)<input id="fMountHeight" type="number" min="0" max="20000" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label><p class="muted full">${tr('通过增减下方立柱改变总高；机头、控制柱和底座不随高度拉伸。短档552／826 mm为图片估算，非厂家标注；底部离地可填写桌面或柜内承托面高度。','Height changes by removing lower poles; head, controls and base retain their height. Short presets 552/826 mm are photo estimates, not manufacturer dimensions. Bottom elevation can match a tabletop or support surface.')}</p>`:''}
      ${FurnishProducts.definition(f)?.feedingFrame&&!f.obj?`<label>架体高度 (mm)<input id="fH" type="number" min="450" max="1000" value="${FurnishProducts.height(f)}" ${lk}></label><label>底部离地高度 (mm)<input id="fMountHeight" type="number" min="0" max="20000" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label><label class="full">喂食器抽拉板<select id="pet-tray-state" ${lk}><option value="closed" ${!FurnishProducts.value(f,'petTrayOpen')?'selected':''}>收起 · 日常喂食</option><option value="open" ${FurnishProducts.value(f,'petTrayOpen')?'selected':''}>拉出 · 补粮清洁</option></select></label><p class="muted full">抽拉行程 ${f.d+20} mm 为布局假设；机器随板移动，右侧水碗固定。先拉出再开粮盖。型材、滑轨及连接需供应商核定承重与防倾覆，当前模型无额定载荷。</p>`:''}
      ${FurnishProducts.supports(f,'lightPreviewLevel')?`<label>${tr('预览亮度','Preview brightness')} (%)<input id="fLightPreviewLevel" type="number" min="0" max="100" value="${FurnishProducts.value(f,'lightPreviewLevel')}" ${lk}></label>`:''}
      ${FurnishProducts.supports(f,'lightKelvin')?`<label>${tr('预览色温','Preview color temperature')}<select id="fLightKelvin" ${lk}>${[2700,3000,4000].map(k=>`<option value="${k}" ${FurnishProducts.value(f,'lightKelvin')===k?'selected':''}>${k}K</option>`).join('')}</select></label><p class="muted full">${tr('床头灯带受灯光总开关控制，预览亮度0关闭。定制铝槽与光输出为方案估算，不代表厂家型材、实测照度或真实米家联动。','Bedside lighting follows the master light switch; preview brightness 0 is off. Channel geometry and output are planning estimates, not manufacturer dimensions, measured illuminance or device control.')}</p>`:''}
      ${FurnishProducts.supports(f,'bedLinensVisible')?`<label class="full">${tr('床的示意床品','Sample bedding')}<select id="bed-linens-visible" ${lk}><option value="show" ${FurnishProducts.value(f,'bedLinensVisible')?'selected':''}>${tr('显示','Show')}</option><option value="hide" ${!FurnishProducts.value(f,'bedLinensVisible')?'selected':''}>${tr('隐藏（使用独立床品）','Hide (use separate bedding)')}</option></select></label>`:''}
      ${FurnishProducts.supports(f,'deskLampVisible')?`<label class="full">${tr('书桌装饰台灯','Decorative desk lamp')}<select id="desk-lamp-visible" ${lk}><option value="show" ${FurnishProducts.value(f,'deskLampVisible')?'selected':''}>${tr('显示','Show')}</option><option value="hide" ${!FurnishProducts.value(f,'deskLampVisible')?'selected':''}>${tr('隐藏 · 另放成品台灯','Hide · separate product lamp')}</option></select></label>`:''}
      ${FurnishProducts.definition(f)?.foldingChairProfile&&!f.obj?`<label class="full">${tr('折叠椅状态','Folding chair state')}<select id="folding-chair-state" ${lk}><option value="open" ${!FurnishProducts.value(f,'foldingChairFolded')?'selected':''}>${tr('展开 · 使用','Open · use')}</option><option value="folded" ${FurnishProducts.value(f,'foldingChairFolded')?'selected':''}>${tr('折叠 · 收纳','Folded · storage')}</option></select></label><label>${tr('底部离地／承托面','Bottom / support elevation')} (mm)<input id="fMountHeight" type="number" min="0" max="20000" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label><p class="muted full">${tr('当前占用尺寸','Current occupied size')}：${Object.values(FurnishProducts.dimensions(f)).map(v=>Math.round(v*10)/10).join(' × ')} mm。${tr('仅切换端态，请在柜外展开。官网折叠标注高880、深90 mm；官方展开网格刚性折起后约896高，收纳按模型包络核对。','Endpoint switching only; unfold outside the cabinet. Published folded size: 880 high, 90 deep. The rigid official mesh is about 896 high when folded; check the model envelope for storage.')}</p>`:''}
      ${FurnishProducts.definition(f)?.sofaBedProfile&&!f.obj?`<label class="full">${tr('沙发床形态','Sofa bed state')}<select id="sofa-bed-open" ${lk}><option value="closed" ${!FurnishProducts.value(f,'sofaBedOpen')?'selected':''}>${tr('收起 · 沙发','Closed · sofa')}</option><option value="open" ${FurnishProducts.value(f,'sofaBedOpen')?'selected':''}>${tr('展开 · 床','Open · bed')}</option></select></label><p class="muted full">${tr('收起尺寸','Closed size')}：${f.w} × ${f.d} mm；${tr('当前占深','Current depth')}：${Math.round(FurnishProducts.dimensions(f).d)} mm。${tr('两级底架与三段垫面按商品图还原；展开占深为图片推算，切换仅显示端态，非连续机构动画。','Two-stage frame and three pads follow the product photos. Open depth is photo-derived; this switches endpoints without a mechanical animation.')}</p>`:''}
      ${FurnishProducts.family(f,'side-table')?`<label>上抽屉<select id="side-table-upper" ${lk}><option value="closed" ${!f.sideTableUpperOpen?'selected':''}>收起</option><option value="open" ${f.sideTableUpperOpen?'selected':''}>拉出</option></select></label><label>下抽屉<select id="side-table-lower" ${lk}><option value="closed" ${!f.sideTableLowerOpen?'selected':''}>收起</option><option value="open" ${f.sideTableLowerOpen?'selected':''}>拉出</option></select></label><p class="muted full">从左侧短边拉出；220 mm 行程为布局假设。非标尺寸保留板厚，未验证实物五金。</p>`:''}
      ${FurnishProducts.supports(f,'miniWasherLids')&&!f.obj?`<label class="full">${tr('迷你洗衣机顶盖','Mini washer lids')}<select id="mini-washer-lids" ${lk}>${[['closed',tr('两盖闭合','Both closed')],['left',tr('左盖开启','Left open')],['right',tr('右盖开启','Right open')],['both',tr('两盖开启','Both open')]].map(([key,label])=>`<option value="${key}" ${FurnishProducts.value(f,'miniWasherLids')===key?'selected':''}>${label}</option>`).join('')}</select></label><small class="muted full">${tr('开盖按背部铰轴、90°估算，实物最大开角与插头、线缆待实测。','Layout estimate uses rear hinges and 90°. Check the actual limit, plugs and cords on site.')}</small>`:''}
      ${FurnishProducts.definition(f)?.washerMotion?`<label class="full">开门方向<select id="washer-door-side" ${lk}><option value="left" ${FurnishProducts.value(f,'washerDoorSide')==='left'?'selected':''}>向左开（左铰链）</option><option value="right" ${FurnishProducts.value(f,'washerDoorSide')==='right'?'selected':''}>向右开（右铰链）</option></select></label><label class="full">圆门开启角度 (°)<input id="washer-door-angle" type="number" min="0" max="110" step="1" value="${FurnishProducts.value(f,'washerDoorAngle')}" ${lk}></label><p class="muted full">左右以面对产品正面为准，随整机旋转／镜像变化。可换向门轴与110°上限为布局假设，不代表实物支持换铰链；完整开启核对不随当前角度缩小，不能证明实物铰链或施工限位。</p>`:''}
      ${laundry?`<label class="full">${tr('连接层高度','Connector height')} (mm)<input type="number" id="fStackHeight" value="${FurnishDesign.products().value(f,'stackHeight')}" min="0" max="1000" step="1" ${lk}></label><p class="muted" style="grid-column:1/-1;margin:0">${tr('设置本设备叠放在另一台设备上方时的连接层；默认 20 mm，设为 0 可取消连接层。','Applies when this appliance is stacked above another. Defaults to 20 mm; use 0 to remove the connector.')}</p>`:''}
  ${FurnishProducts.family(f,'wall-panel')&&!f.obj?`<div class="full" data-panel-settings style="grid-column:1/-1;min-width:0"><h3>${tr('86面板种类','86 mm faceplate')}</h3><div class="form"><label class="full">${tr('面板种类','Panel variant')}<select id="fPanelVariant" ${lk}>${[...new Set(Object.values(FurnishProducts.panelOptions).map(FurnishElectrical.switchGroup))].map(group=>`<optgroup label="${group}">${Object.entries(FurnishProducts.panelOptions).filter(([,r])=>FurnishElectrical.switchGroup(r)===group).map(([key,r])=>`<option value="${key}" ${FurnishProducts.value(f,'panelVariant')===key?'selected':''}>${esc(FurnishProducts.panelProductLabel(r))}</option>`).join('')}</optgroup>`).join('')}</select></label>${panelColorSelect(f,'id="fPanelColor"',lk)}${networkPortControl(f,lk)}</div><p class="muted small">${panelSpec.series==='screen'?esc(panelSpec.label+' · '+panelSpec.model+' · 零火供电 · 86×86 mm，露墙 '+panelSpec.depth+' mm，总厚 '+panelSpec.totalDepth+' mm。屏幕静态展示，未含入墙部分。'):panelSpec.requiresWiring===false?esc(panelSpec.label+' · 86×86×'+panelSpec.depth+' mm · CR2450'):panelSpec.series?esc(panelSpec.label+'；86×86 mm，'+(panelSpec.series==='2pro'?'顶部最薄3.5 mm，1°微倾；模型最大露墙厚度约5 mm。':'露墙厚度7.9 mm。')+'不含墙内机构；指示灯为静态外观，非电气控制。') :tr('公牛G12系列配色用于外观预览；面板86×86 mm，底部离地可独立编辑。10 mm可见厚度为模型估算；不含底盒和墙内接线机构。尺寸改动仅作布局草模，控制方式为型号标识。','BULL G12 preview finishes, 86×86 mm face. Bottom elevation is independent. Exposed 10 mm depth is estimated; back box and wiring are omitted. Resizing is a layout approximation; control modes identify the product.')}</p></div>`:''}
      ${FurnishProducts.family(f,'art-glass')&&!f.obj?`<label>${tr('玻璃花纹','Glass pattern')}<select id="fArtGlassPattern" ${lk}>${Object.entries(FurnishProducts.artGlassPatterns).map(([key,r])=>`<option value="${key}" ${FurnishProducts.value(f,'artGlassPattern')===key?'selected':''}>${r.label}</option>`).join('')}</select></label><label>${tr('玻璃高度','Glass height')} (mm)<input id="fH" type="number" min="100" max="6000" value="${FurnishProducts.height(f)}" ${lk}></label><label>${tr('底部离地高度','Bottom above floor')} (mm)<input id="fMountHeight" type="number" min="0" max="20000" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label><p class="muted full" style="grid-column:1/-1">${tr('无框单片装饰玻璃；宽度和厚度在底部「尺寸」调整。默认900×2400×8 mm为可调起始值。花纹尺度按样图估算，单面光学法线近似；Blender导出内嵌透射材质和花纹。支架、安装及隐私性能未核定。','Frameless single pane; edit width and thickness in Size. Defaults are editable starting values. Estimated one-sided optical normals; embedded transmission and patterns export to Blender. Supports, installation and privacy performance are unverified.')}</p>`:''}
      ${FurnishProducts.family(f,'window-lining')&&!f.obj?`<label>${f.type==='quartz_sill'?tr('板材厚度','Slab thickness'):tr('整体外高','Overall height')} (mm)<input id="fH" type="number" min="${FurnishProducts.definition(f).windowLining.minHeight}" max="20000" step="1" value="${FurnishProducts.height(f)}" ${lk}></label><label>${tr('底部离地高度','Bottom above floor')} (mm)<input id="fMountHeight" type="number" min="0" max="20000" step="1" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label>${f.type==='window_surround'?`<label>${tr('包套形式','Surround sides')}<select id="fWindowSurroundSides" ${lk}>${FurnishProducts.fields.windowSurroundSides.values.map(s=>`<option value="${s}" ${FurnishProducts.value(f,'windowSurroundSides')===s?'selected':''}>${s==='three'?tr('三面 · 无底板','Three · no bottom'):tr('四面 · 回型','Four · full surround')}</option>`).join('')}</select></label><label>${tr('板材厚度','Board thickness')} (mm)<input id="fWindowSurroundThickness" type="number" min="${FurnishProducts.fields.windowSurroundThickness.min}" max="${FurnishProducts.fields.windowSurroundThickness.max}" step="0.1" value="${FurnishProducts.value(f,'windowSurroundThickness')}" ${lk}></label><p class="muted full" style="grid-column:1/-1">${tr('内部净宽 × 净高','Clear width × height')}：${FurnishProducts.windowLining(f).clearWidth} × ${FurnishProducts.windowLining(f).clearHeight} mm。${tr('宽、高为整体外尺寸；深度为包覆进深，板厚向内扣除。三面为左、右、顶板；四面另加底板。搭配石材时，将木套底高设为石材顶高。','Width and height are outer dimensions; depth covers the reveal. Three sides omit the bottom board. Place the surround bottom at the stone top when combining them.')}</p>`:`<p class="muted full" style="grid-column:1/-1">${tr('长宽通过底部「尺寸」中的宽／深调整，厚度独立控制。板面标高＝底部离地＋板厚；木制窗套另行添加。','Use Size in the bottom toolbar to set width/depth. Top elevation = bottom + thickness; add the wood surround separately.')} ${tr('板面离地','Top above floor')}：${FurnishProducts.value(f,'mountHeight')+FurnishProducts.height(f)} mm。</p>`}<p class="muted full" style="grid-column:1/-1">${tr('默认规格仅为可调起始值；矩形直板，无下挂、耳朵、收边线及自动施工留缝。','Defaults are editable starting values. Rectangular boards, without apron, ears, trim or automatic installation gaps.')}</p>`:''}
      ${FurnishProducts.family(f,'pipe-box')?`<label class="full">${tr('包覆结构','Enclosure structure')}<select id="fPipeBoxShape" ${lk}>${FurnishProducts.fields.pipeBoxShape.values.map(shape=>`<option value="${shape}" ${FurnishProducts.value(f,'pipeBoxShape')===shape?'selected':''}>${shape==='four'?tr('四面围合','Four sides'):shape==='three'?tr('三面 U 形','Three sides (U)'):tr('两面直角 L 形','Two perpendicular sides (L)')}</option>`).join('')}</select></label>${FurnishProducts.value(f,'pipeBoxShape')==='three'?`<label class="full">${tr('敞开面','Open side')}<select id="fPipeBoxOpenSide" ${lk}>${FurnishProducts.fields.pipeBoxOpenSide.values.map(side=>`<option value="${side}" ${FurnishProducts.value(f,'pipeBoxOpenSide')===side?'selected':''}>${({back:tr('背面敞开','Back open'),front:tr('正面敞开','Front open'),left:tr('左面敞开','Left open'),right:tr('右面敞开','Right open')})[side]}</option>`).join('')}</select></label>`:FurnishProducts.value(f,'pipeBoxShape')==='two'?`<label class="full">${tr('保留的相邻面','Retained adjacent sides')}<select id="fPipeBoxCorner" ${lk}>${FurnishProducts.fields.pipeBoxCorner.values.map(corner=>`<option value="${corner}" ${FurnishProducts.value(f,'pipeBoxCorner')===corner?'selected':''}>${({'front-left':tr('正面＋左面','Front + left'),'front-right':tr('正面＋右面','Front + right'),'back-left':tr('背面＋左面','Back + left'),'back-right':tr('背面＋右面','Back + right')})[corner]}</option>`).join('')}</select></label>`:''}<label>${tr('高度','Height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="10" max="20000" step="1" ${lk}></label><label>${tr('柜体厚度','Board thickness')} (mm)<input type="number" id="fPipeBoxThickness" value="${FurnishProducts.value(f,'pipeBoxThickness')}" min="${FurnishProducts.fields.pipeBoxThickness.min}" max="${FurnishProducts.fields.pipeBoxThickness.max}" step="0.1" ${lk}></label><label class="full">${tr('底部离地高度','Bottom height above floor')} (mm)<input type="number" id="fMountHeight" value="${FurnishProducts.value(f,'mountHeight')}" min="0" max="20000" step="1" ${lk}></label><p class="muted full" style="grid-column:1/-1;margin:0">${tr('宽、深、高均为外部尺寸，板厚向内扣除。可选四面围合、三面 U 形或两面直角 L 形，顶部、底部始终敞开，无层板和柜门。三面可选敞开面，两面可选保留的相邻面。方向随柜体旋转／镜像，左右按面对柜体正面理解。默认 400 × 300 × 2400 mm、板厚 18 mm 仅为可调起始值。','Width, depth and height are outer dimensions; thickness reduces the cavity. Choose four sides, a three-sided U, or a two-sided L. Top and bottom stay open, without shelves or doors. Select the open side or retained adjacent sides below. Directions follow rotation and mirroring; left/right are viewed facing the front. Default 400 × 300 × 2400 mm and 18 mm boards are editable starting values.')}</p>`:''}
      ${FurnishProducts.family(f,'under-sink-purifier')?`<label>${tr('机身高度','Body height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="10" max="20000" step="1" ${lk}></label><label>${tr('底部离地高度','Bottom height above floor')} (mm)<input type="number" id="fMountHeight" value="${FurnishProducts.value(f,'mountHeight')}" min="0" max="20000" step="1" ${lk}></label><p class="muted full" style="grid-column:1/-1;margin:0">${tr('主机原规格 163 × 445 × 379 mm，不含龙头与管线。底部离地默认 0，可填写柜内承托面高度；尺寸修改仅作布局缩放。接口及换芯、安装预留未知，价格待填写。','Main unit 163 × 445 × 379 mm; faucet and hoses excluded. Bottom elevation defaults to 0; enter the cabinet support height. Resizing is for layout only. Connections, filter access, installation clearances and price need confirmation.')}</p>`:''}
      ${FurnishProducts.definition(f)?.fridgeMotion&&!f.obj?FurnishProducts.definition(f).fridgeMotion.parts.map(m=>`<label>${tr({left:'左门开启角度',right:'右门开启角度',upper:'上抽屉拉出',lower:'下抽屉拉出'}[m.role],{left:'Left door angle',right:'Right door angle',upper:'Upper drawer extension',lower:'Lower drawer extension'}[m.role])} (${m.axis==='y'?'°':'%'})<input type="number" id="fridge-motion-${m.role}" min="0" max="${FurnishProducts.fields[m.key].max*(m.axis==='z'?100:1)}" step="1" value="${FurnishProducts.value(f,m.key)*(m.axis==='z'?100:1)}" ${lk}></label>`).join('')+`<p class="muted full">${tr('门轴、100°上限、抽屉350mm行程及内部结构为布局假设；开启核对始终使用完整行程，非厂家安装结论。','Hinges, 100° limit, 350 mm drawer travel and interior are layout assumptions. Checks use full travel, not the current pose.')}</p>`:''}
      ${FurnishProducts.definition(f)?.ceilingPanel&&!f.obj?`<label>${FurnishProducts.definition(f)?.panelLight?tr('灯体总厚度','Panel light thickness'):FurnishProducts.definition(f).ceilingPanel.profile==='se2'?tr('模型总高（箱体110＋面板近似2）','Model height (110 box + 2 face)'):tr('机身总高（模型假设）','Model body height')} (mm)<input id="fH" type="number" min="3" max="20000" value="${FurnishProducts.height(f)}" ${lk}></label><label>${tr('面板最低点离地','Panel bottom elevation')} (mm)<input id="fMountHeight" type="number" min="0" max="20000" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label><p class="muted full" style="grid-column:1/-1"><button type="button" class="btn" id="fitCeilingPanel" ${lk}>${tr('替换最近整块铝扣板','Replace nearest complete ceiling panel')}</button><br>${FurnishProducts.definition(f)?.panelLight?tr('厨房平板灯：300×600×35 mm，24 W，集成吊顶。整板安装自动对齐空闲完整扣板；移除后恢复扣板。窄边框3 mm、面板厚2 mm、灯色与照明强度为预览假设；图片标注PP、IP44，品牌、色温、光通量、价格及安装净空未知。缩放仅作布局。','Kitchen panel light: 300×600×35 mm, 24 W, integrated ceiling. Fits one complete empty panel. Frame, face thickness, light colour and output are visual assumptions; brand, photometry, price and service clearances are unknown.'):FurnishProducts.definition(f).ceilingPanel.profile==='se2'?tr('奥普 SE2：面罩600×300 mm，箱体高110 mm（含垫高块），集成吊顶安装空间≥130 mm（用户参数图）。模型面板厚2 mm及机身宽深为外观近似；总高112 mm为建模值。整板安装仅对齐格位和底标高，不验证130 mm安装空间、风管、承托或电气条件；价格未知。','AUPU SE2: 600×300 face, 110 mm box including spacer blocks; ceiling void ≥130 mm per supplied image. The 2 mm face and body footprint are approximations (112 mm model height). Panel fitting aligns pose only; void, duct, support and electrical conditions require review. Price unknown.'):tr('300×600 mm通用浴霸占位；整板安装自动对齐排板、方向和底标高。边缘裁切板、收边、已装筒灯或浴霸的格子不可替换。缩放、移开或改变方向／高度后重新核对，移除设备自动恢复扣板。机身总高180 mm和面板厚2 mm为模型假设，品牌、功率、价格、真实开口及安装净空待核对。','Generic 300×600 heater. Fit to one complete unoccupied panel; cropped panels and trim are excluded. Removal restores the panel. Body height 180 mm and face thickness 2 mm are model assumptions; product specifications and installation clearances are unknown.')}</p>`:''}
      ${FurnishProducts.definition(f)?.downlight?.asset&&!f.obj?`<p class="muted full">拉伯塔防水筒灯：7W / 4000K。光通量待核，预览按500 lm / 100°估算；IP65为商品标注。Ø85 × 45 mm，开孔75–80 mm，软件孔径77.5 mm为范围中值；2 mm面圈厚度为模型估算。缩放后仅作外观布局，不生成标准安装孔。</p><label class="full">筒灯最低点离地高度 (mm)<input type="number" id="fMountHeight" min="0" max="20000" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label><p class="full"><button type="button" class="btn" id="fitDownlight" ${lk}>贴合所在平顶</button></p>`:''}
      ${FurnishProducts.definition(f)?.downlight?.flux&&!f.obj?`<label>${tr('筒灯功率','Downlight power')}<select id="fDownlightWatts" ${lk}>${FurnishProducts.fields.downlightWatts.values.map(v=>`<option value="${v}" ${FurnishProducts.value(f,'downlightWatts')===v?'selected':''}>${v} W</option>`).join('')}</select></label><label>${tr('色温','Colour temperature')}<select id="fDownlightKelvin" ${lk}>${FurnishProducts.fields.downlightKelvin.values.map(v=>`<option value="${v}" ${FurnishProducts.value(f,'downlightKelvin')===v?'selected':''}>${v} K</option>`).join('')}</select></label><p class="muted full" style="grid-column:1/-1">${tr('光通量','Luminous flux')}：${FurnishProducts.downlightSpec(f).lumens} lm</p><label class="full">${tr('筒灯最低点离地高度','Downlight bottom elevation')} (mm)<input type="number" id="fMountHeight" min="0" max="20000" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label><p class="muted full" style="grid-column:1/-1"><button type="button" class="btn" id="fitDownlight" ${lk}>${tr('贴合所在平顶','Fit to flat ceiling')}</button><br>${tr('DL269：Ø85 × 45 mm，功率／色温可切换，光通量按规格自动匹配，向下发光100°。面环顶为最低点 + 2 mm；设为平顶底标高减 2 mm（采用当前家具地面基准）可派生 Ø76.5 mm 开孔。仅支持完整位于平顶内、互不重叠的标准规格。缩放仅作外观布局，不生成安装孔。价格、散热及驱动器净空待核对。','DL269: Ø85 × 45 mm, selectable power and colour temperature with matched flux, 100° downward beam. Rim top is bottom + 2 mm; align it with a modeled flat ceiling to derive a Ø76.5 mm cutout. Standard dimensions, fully contained and separate holes only. Resizing is visual; price and service clearances are unknown.')}</p>`:''}
      ${!f.obj&&FurnishProducts.definition(f)?.garden&&FurnishProducts.definition(f).garden.kind!=='rack'&&FurnishProducts.supports(f,'mountHeight')?`<label class="full">${tr('花盆底部离地高度','Pot bottom above floor')} (mm)<input id="fMountHeight" type="number" min="${FurnishProducts.fields.mountHeight.min}" max="${FurnishProducts.fields.mountHeight.max}" step="1" value="${FurnishProducts.value(f,'mountHeight')}" ${lk}></label><p class="muted full" style="grid-column:1/-1">${tr('上下移动整盆，保持植物本身尺寸。放在花架上时填写对应台面顶高；调整花架层高后需同步修改这里。','Moves the whole pot without resizing it. Match the supporting shelf top elevation, and update this value after changing the shelf height.')}</p>`:''}
      ${FurnishProducts.definition(f)?.garden?.stepped&&!f.obj?`<label>上层台面／整体高度 (mm)<input id="fH" type="number" min="1000" max="20000" value="${FurnishProducts.height(f)}" ${lk}></label>${[["rackLowerHeight","下层台面高度"],["rackUpperDepth","上层深度"],["rackPost","立柱粗细"],["rackBoard","层板厚度"],["rackSlatGap","板条间隙"]].map(([key,label])=>`<label>${label} (mm)<input id="f-${key}" type="number" min="${FurnishProducts.fields[key].min}" max="${FurnishProducts.fields[key].max}" step="1" value="${FurnishProducts.value(f,key)}" ${lk}></label>`).join('')}<p class="muted full" style="grid-column:1/-1">宽／总深通过尺寸调整；上层靠后对齐，下层深度等于总深。各参数独立保存，改外包尺寸不同比例拉伸板厚。调整台面高度后，请同步调整花盆离地高度。仅为布局设计，承重、连接和防倾倒待核实。</p>`:''}
      ${f.type==='aquarium_mijia_2pro'?`<label>${tr('高度','Height')} (mm)<input type="number" id="fH" value="${FurnishDesign.products().height(f)}" min="50" max="20000" step="1" ${lk}></label><label>${tr('底部离地高度','Bottom height above floor')} (mm)<input type="number" id="fMountHeight" value="${FurnishDesign.products().value(f,'mountHeight')}" min="0" max="20000" step="1" ${lk}></label><p class="muted" style="grid-column:1/-1;margin:0">${tr('原规格 505 × 292 × 334 mm；底部离地高度可设为承托柜台顶高，默认 0。尺寸修改仅作布局缩放。缸内水景与内部构造为外观近似；价格、承重和维护预留待核对。','Nominal size 505 × 292 × 334 mm. Set bottom elevation to the supporting surface height; default 0. Resizing is for layout only. Aquascape and internal details are approximate; price, support capacity and maintenance clearances need confirmation.')}</p>`:''}
      ${FurnishDesign.products().family(f,'countertop-dishwasher')?`<label>${tr('机身高度','Body height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="10" max="20000" step="1" ${lk}></label><label>${tr('底部离地高度','Bottom height above floor')} (mm)<input type="number" id="fMountHeight" value="${FurnishProducts.value(f,'mountHeight')}" min="0" max="20000" step="1" ${lk}></label><label class="full">${tr('折叠门','Folding door')}<select id="dishwasher-door" ${lk}><option value="closed" ${!FurnishProducts.value(f,'dishwasherDoorOpen')?'selected':''}>${tr('闭合','Closed')}</option><option value="open" ${FurnishProducts.value(f,'dishwasherDoorOpen')?'selected':''}>${tr('展开','Open')}</option></select></label><p class="muted" style="grid-column:1/-1;margin:0">${tr('原规格 550 × 350 × 598 mm，开门总深 600 mm。底部离地默认 860 mm 仅为布局初值，请填实际台面高度；尺寸修改仅作布局缩放；门片保持刚性，非等比改尺寸时开启范围按实际门长扩大。空间核对始终检查完全开启的保守包络、出气侧和上方吊柜条件；折叠连杆轨迹未模拟。','Nominal size 550 × 350 × 598 mm; open depth 600 mm. Default bottom elevation 860 mm is a layout starting point; enter the actual worktop height. Resizing is for layout only; rigid leaf length may enlarge the opening reservation. Spatial checks always use the full opening reservation and check outlet-side and overhead clearances; folding linkages are not simulated.')}</p><details class="full muted"><summary>${tr('参考图安装指引','Reference installation guidance')}</summary><p>${tr('出气口距侧面橱柜／墙壁 ≥200 mm；台面前后深度不足 600 mm 时门可能凸出。台面至吊柜底 ≥650 mm 时图示可贴墙正常开门；若机顶至吊柜不足 50 mm，图示要求机门前端比吊柜前沿向外错开 >80 mm，以便操作顶部开门键。这些条件已接入下方自动核对；出气口位置未知，按整侧机身保守预留。水电接口、后部软管及承托荷载待核对。','Steam outlet to side cabinet/wall ≥200 mm. Open doors may overhang worktops shallower than 600 mm. The reference permits wall-adjacent placement with ≥650 mm from worktop to wall cabinet bottom. If top clearance is <50 mm, the door front should project >80 mm beyond the wall cabinet front for button access. These conditions are checked below. The entire outlet side is reserved conservatively because its exact location is unknown. Connections, rear hoses and load capacity need verification.')}</p></details>`:''}
      ${FurnishProducts.family(f,'pet-cat-tree')?`<label class="full">${tr('高度','Height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="${FurnishProducts.definition(f).catTower?.minHeight||50}" max="${FurnishProducts.definition(f).catTower?.maxHeight||20000}" step="1" ${lk}></label><p class="muted small" style="grid-column:1/-1">${FurnishProducts.definition(f).catTower?tr('通天柱·套餐二；底座400×400mm，全架默认800×470mm为外观估算。高度2100–2750mm，仅顶部伸缩；层板和柱径等未标注尺寸按图估算，顶撑承载与现场安装须另行核对。','Floor-to-ceiling package two. Base 400 × 400 mm; estimated full footprint 800 × 470 mm. Height 2100–2750 mm adjusts the top only. Tier heights and post diameter are visual estimates; anchoring and load capacity need confirmation.'):tr('参考图规格 500 × 500 × 1430 mm；内部尺寸、材质与细节为外观估算，尺寸编辑仅作布局缩放。梯子一侧为正面，静态模型；品牌、价格及安装要求未知。','Reference envelope 500 × 500 × 1430 mm. Internal sizes, materials and details are visual estimates; resizing is for layout. The ladder faces front. Static model; brand, price and installation requirements unknown.')}</p>`:''}
      ${FurnishProducts.family(f,'wall-aircon')&&!f.obj?`<label class="full">${tr('机身高度','Body height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="50" max="20000" step="1" ${lk}></label><p class="muted small full">${tr('美的风尊三代 Pro KFR-35GW/MXC3P 室内机：870 × 199 × 295 mm（宽×深×高）。静态双导风板；尺寸修改仅作布局缩放。底部离地初值2200 mm为摆放起点，安装净距和接管位置待确认。','Midea Fengzun 3 Pro KFR-35GW/MXC3P indoor unit: 870 × 199 × 295 mm (W×D×H). Static double vanes; resizing is for layout only. Initial bottom height 2200 mm is a placement starting point. Installation clearances and connections are unknown.')}</p>`:''}
      ${FurnishProducts.family(f,'floor-aircon')&&!f.obj?`<label class="full">${tr('高度','Height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="50" max="20000" step="1" ${lk}></label><p class="muted small" style="grid-column:1/-1">${tr('美的酷省电 Ultra 2匹室内机，395 × 436 × 1856 mm，尺寸包含底座。静态外观；尺寸修改仅作布局缩放，安装间距与接管位置待确认。','Midea Ultra 2 HP indoor unit: 395 × 436 × 1856 mm including base. Static model; resizing is for layout. Installation clearances and connections are unknown.')}</p>`:''}
      ${FurnishProducts.family(f,'shoe-bench')&&!f.obj?`<label class="full">${tr('高度','Height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="50" max="20000" step="1" ${lk}></label><p class="muted small" style="grid-column:1/-1">${tr('换鞋凳 800 × 300 × 450 mm，浅色软包、橡木框架与双层鞋架。颜色调整木色；尺寸修改为布局缩放。','Shoe bench 800 × 300 × 450 mm, light cushion, oak frame and two shoe shelves. Color edits the wood; resizing is for layout.')}</p>`:''}
      ${FurnishProducts.family(f,'coffee-table')&&!f.obj?`<label class="full">${tr('高度','Height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="50" max="20000" step="1" ${lk}></label><p class="muted small" style="grid-column:1/-1">${tr('樱桃木茶几 1200 × 650 × 450 mm，白色岩板面、圆角板腿和静态抽屉。颜色调整木色；尺寸修改为布局缩放。','Cherry coffee table 1200 × 650 × 450 mm, white stone top, rounded side panels and static drawer. Color edits the wood; resizing is for layout.')}</p>`:''}
      ${FurnishProducts.family(f,'tea-table')&&!f.obj?`<label class="full">${tr('高度','Height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="50" max="20000" step="1" ${lk}></label><p class="muted small" style="grid-column:1/-1">${tr('柜体 800 × 400 × 720 mm；含茶具总高约 897 mm。茶壶、杯具和储物罐为静态陈设；高度输入控制柜体，整体同比例缩放。','Cabinet 800 × 400 × 720 mm; displayed height with tea ware about 897 mm. Static tea ware and storage jars. Height edits the cabinet; all parts scale together.')}</p>`:''}
      ${FurnishProducts.family(f,'tea-bar')&&!f.obj?`<label class="full">${tr('高度','Height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="50" max="20000" step="1" ${lk}></label><p class="muted small" style="grid-column:1/-1">${tr('米家智能茶吧机 Pro 立式，图示 315 × 310 × 1155 mm。上下柜门独立开启，内部杯架、水桶和约 100° 开门角为图片估算。尺寸修改仅作布局缩放；厂家操作预留待确认。','Mijia Smart Tea Bar Pro: 315 × 310 × 1155 mm. Independent doors; cup rack, bottle and 100° opening are visual estimates. Resizing is for layout only; manufacturer access clearances are unknown.')}</p>`:''}
      ${FurnishProducts.family(f,'tea-bar')&&!f.obj?FurnishProducts.definition(f).teaBar.doors.map(d=>`<label>${d.section==='upper'?tr('上层消毒柜门','Upper storage door'):tr('下层水桶柜门','Lower bottle door')}<select id="tea-bar-${d.section}-door" data-tea-bar-door="${d.key}" ${lk}><option value="closed" ${!FurnishProducts.value(f,d.key)?'selected':''}>${tr('闭合','Closed')}</option><option value="open" ${FurnishProducts.value(f,d.key)?'selected':''}>${tr('开启','Open')}</option></select></label>`).join(''):''}
      ${FurnishProducts.family(f,'pet-feeder')?`<label class="full">${tr('高度','Height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="50" max="20000" step="1" ${lk}></label><p class="muted small" style="grid-column:1/-1">${tr('米家智能宠物喂食器 2，图示 220 × 324 × 370 mm，总深包含食盆。尺寸修改仅作布局缩放；静态外观模型，价格与加粮、取盆操作预留待确认。','Mijia Smart Pet Feeder 2: reference size 220 × 324 × 370 mm, including bowl depth. Resizing is for layout only. Static visual model; price and refill/bowl access clearances need confirmation.')}</p>`:''}
      ${FurnishProducts.family(f,'pet-litter-box')?`<label class="full">${tr('高度','Height')} (mm)<input type="number" id="fH" value="${FurnishProducts.height(f)}" min="50" max="20000" step="1" ${lk}></label><p class="muted small" style="grid-column:1/-1">${tr('原规格 440 × 510 × 400 mm；尺寸修改仅作布局缩放。猫门与顶盖为静态外观近似，品牌、价格及清理预留待确认。','Nominal size 440 × 510 × 400 mm; resizing is for layout only. Cat flap and lid are static visual approximations. Brand, price and cleaning clearance need confirmation.')}</p>`:''}
      ${f.type==='waterheater_flat'?`<label class="full">${tr('机身高度','Body height')} (mm)<input type="number" id="fH" value="${FurnishDesign.products().height(f)}" min="10" max="20000" step="1" ${lk}></label>`:''}
      ${!cabinetDesign&&(custom || laundry || fridge || robotSpec || pocketSpec || FurnishProducts.family(f,'window-covering') || ['shower_arrow_cream','mirror','sofa_yeswood_cherry','curtain','slidingdoor','telescopicdoor20','doubleslidingdoor','tripleslidingdoor','tripleslidingwindow'].includes(f.type)) ? `<label>${laundry?tr('机身高度','Body height'):tr('高度','Height')} (mm)<input type="number" id="fH" value="${f.h ?? (robotSpec?robotSpec[2]:FurnishDesign.products().height(f))}" min="50" step="${robotSpec?'0.1':'10'}" ${lk}></label>` : ''}
      ${f.type==='sofa_yeswood_cherry'?`<p class="muted" style="grid-column:1/-1;margin:0">${tr('原规格 2160 × 892 × 895 mm，坐深 580 mm；尺寸修改仅作布局缩放。木框与软包为外观近似，价格待填写。','Nominal size 2160 × 892 × 895 mm, seat depth 580 mm; resizing is for layout only. Frame and upholstery are approximate; price needs entry.')}</p>`:''}
      ${robotSpec?`<p class="muted" style="grid-column:1/-1;margin:0">${tr('原规格','Nominal size')} ${robotSpec.join(' × ')} mm${tr('；尺寸修改仅作布局缩放，安装预留待核对，价格待填写。','; resizing is for layout only. Installation clearances and price need confirmation.')}</p>`:''}
      ${FurnishProducts.supports(f,'tvImage')&&!f.obj?`<div class="full" style="grid-column:1/-1"><strong>${tr('电视画面','TV picture')}</strong>${f.tvImage?`<img src="${esc(f.tvImage)}" alt="${tr('自定义电视画面','Custom TV picture')}" style="display:block;width:100%;max-height:150px;object-fit:contain;background:#000;margin:8px 0">`:''}<div class="actions"><button class="btn" type="button" id="tv-image-choose" ${lk}>${tr(f.tvImage?'更换图片':'选择图片',f.tvImage?'Change picture':'Choose picture')}</button><button class="btn" type="button" id="tv-image-reset" ${lk||!f.tvImage?'disabled':''}>${tr('恢复默认画面','Restore default')}</button></div><input id="tv-image-file" type="file" accept="image/png,image/jpeg,image/webp" hidden ${lk}><p class="muted small">${tr('PNG、JPEG、WebP，最大20 MB；按原比例显示，图片随方案保存。','PNG, JPEG, WebP, up to 20 MB. Keeps its aspect ratio and is saved with the design.')}</p></div>`:''}
    </div></section>
    ${kitchen?`<section class="property-group"><h3>${tr('关联与安装','Links and installation')}</h3>${kitchen}</section>`:''}
    <section class="property-group"><h3>${tr('位置与朝向','Position and orientation')}</h3>
      <p class="property-hint muted">${r ? esc(nm(state.rooms[r.id].name)) : isOutside(f) ? tr('户型外','Outside the plan') : tr('墙边 / 门口','Wall / doorway')} · ${tr('占地','Footprint')} ${fmt(f.kitchen?FurnishKitchen.area(f):FurnishProducts.dimensions(f).w*FurnishProducts.dimensions(f).d/1e6)} m²</p>
      <div class="form">
      <label>${tr('中心','Center')} X (mm)<input type="number" id="fX" value="${Math.round(f.cx)}" step="10" ${lk}></label>
      <label>${tr('中心','Center')} Y (mm)<input type="number" id="fY" value="${Math.round(f.cy)}" step="10" ${lk}></label>
      <label>${tr('旋转','Rotation')} (°)<input type="number" id="fR" value="${f.rot}" step="15" ${lk}></label>
      </div>
      <div class="iconrow">${btn('front', 'front', tr('置于顶层','Bring to front'))}${btn('toBack', 'back', tr('置于底层','Send to back'))}</div>
    </section>
    ${directionalMeasurementPanel([f])}
    ${!cabinetDesign&&!fixedPanelColor?`<details open class="property-group property-fold" data-property-fold="appearance"><summary>${tr('外观颜色','Colour')}</summary><div class="property-colours"><label>${tr('自定义颜色','Custom colour')}<input type="color" id="fC" value="${f.color}"></label><div class="swatches">${SWATCHES.map(c => `<button data-sw="${c}" class="${c === f.color ? 'on' : ''}" style="background:${c}" title="${swatchName(c)}" aria-label="${swatchName(c)}" aria-pressed="${c===f.color}"></button>`).join('')}</div>
      <label class="colour-level">${tr('明度','Lightness')}<input id="colour-lightness" type="range" min="0" max="100" step="1"><output for="colour-lightness"></output></label></div></details>`:''}
    ${furniturePriceField(f,!!lk)}
    ${heater||dishwasher?`<section class="property-group">${heater}${dishwasher}</section>`:''}
    ${window.FurnishDesignUI?.placementPanel(f,{shownIssues:installation?.checks||[]})||''}
    <details class="property-group property-fold" data-model-notes data-property-fold="model"><summary>${tr('模型与使用说明','Model and usage notes')}</summary></details>
    <details class="property-group property-fold" data-property-fold="identity"><summary>${tr('名称与资料','Name and details')}</summary>
      <div class="form"><label class="full">${tr('显示名称','Display name')}<input id="fName" value="${esc(nm(propertyFurnitureName(f)))}"></label>
      </div>
      <div class="actions"><button class="btn" id="full-product-details">${tr('完整家具资料','Full product details')}</button></div>
    </details>
    <div class="property-footer actions furniture-property-actions">
      <button class="btn" data-act="zoom">${ico('target')}${tr('定位','Zoom to')}</button>
      <button class="btn" data-act="resetItem">${ico('reset')}${tr('恢复默认','Reset item')}</button>
    </div></div>`;
}
function cabinetInteriorMeasurementNote(f){
 const item=Array.isArray(f)?f.length===1?f[0]:null:f;if(!item)return '';
 const result=FurnishSnapping.cabinetInterior(item,measurementScene());if(!result)return '';
 const value=dir=>result[dir]?Math.round(result[dir].distance*100)/100+' mm · '+esc(result[dir].boardName):result.pending?tr('高度待核对','Height unknown'):tr('该方向无板件','No board in this direction');
 return `<div class="measurement-basis" data-cabinet-interior><b>${tr('家具实际结构净距','Clearance to furniture structure')}</b><p>${tr('设备上方','Above device')}：<span data-interior-gap="top">${value('top')}</span> · ${tr('设备下方','Below device')}：<span data-interior-gap="bottom">${value('bottom')}</span></p><p>${result.collisions.length?esc(tr('与实际板件重叠：','Intersects boards: ')+[...new Set(result.collisions.map(v=>v.hostName+' · '+v.boardName))].join('、')):''}</p><small>${tr('按当前板件和开合计算；安装预留另核对，孔洞保守按板面。','Current board/door geometry; verify installation allowances separately. Perforations remain conservative.')}</small></div>`;
}
function directionalMeasurementPanel(f,saveAllId='directional-measure-save',compact=false){
 const members=Array.isArray(f)?f:[f],locked=members.some(v=>furnitureLocked(v)),distances=directionalMeasurements(f),labels=measurementDirectionNames(members);
 const heightNote=members.map(item=>furnitureDimensionSummary(item,{verticalOnly:true})).join(''),interiorNote=cabinetInteriorMeasurementNote(f),containedBoundary=Object.values(distances).some(m=>m?.containedBoundary),surfaceBoundary=!!interiorNote||containedBoundary||Object.values(distances).some(m=>m?.surfaceBoundary||m?.wallPriority);
 const {boundary,fromCenter}=clearanceOptions(members);
 const controls=`<div class="actions">
   ${!compact&&!boundary&&!locked&&planVisible()?`<button class="btn" data-pick-reference>${tr('在图上选参照','Pick reference')}</button>`:''}
   ${FurnishSnapping.lightCenter(members)?`<label><input type="checkbox" data-center-origin ${fromCenter?'checked':''}> ${tr('从灯心量起','From light center')}</label>`:''}
 </div>`;
 const basisNote=boundary?tr('按图纸方向量到已保存的框边。移动物体时框保持原位，框内障碍仍参与移动检查。','Drawing axes to the saved box. The box stays fixed during moves. Obstacles still block movement.'):fromCenter?tr('从灯心沿产品四向量到线上最近参照。取消勾选可查看外沿净距。','From the light center to the first reference along each product axis. Uncheck for edge clearance.'):'';
 if(compact)return `${controls}${heightNote}${interiorNote}${containedBoundary?`<p class="measurement-basis">${tr('包络内边距不代表柜内净空；实体重叠仍需核对，确认实际板件后再定位。','Enclosing distances do not confirm internal clearance; check solids before positioning.')}</p>`:''}<div class="fab-distance-grid">${Object.entries(labels).map(([dir,label])=>{const m=distances[dir],name=measurementReferenceName(m);return `<button class="btn fab-gap-choice" data-distance-row="${dir}" data-distance-edit="${dir}" ${!m||locked?'disabled':''} aria-label="${esc(`${label} ${m?Math.round(m.distance)+' mm':''} · ${name}`)}"><span>${label}<b>${m?Math.round(m.distance)+' mm':'—'}</b></span><small>${esc(name)}</small></button>`;}).join('')}</div><p class="muted small">${locked?tr('选中项含锁定家具，请先解锁。','Selection contains locked furniture; unlock first.'):basisNote||tr('单件按产品前后左右，多选按图纸方向；外沿 → 最近参照，点击数值定位，0 可贴边。','Single items use product axes; groups use drawing axes. Edge → nearest reference; click to position, 0 means contact.')}</p><div class="actions">${Object.entries(labels).map(([dir,label])=>`<button class="btn" data-distance-save="${dir}" ${!distances[dir]||distances[dir].distance<1?'disabled':''}>${label}${tr('留图',' · Keep')}</button>`).join('')}<button class="btn" id="${saveAllId}" ${Object.values(distances).some(m=>m&&m.distance>=1)?'':'disabled'}>${tr('全部留在图纸','Keep all on drawing')}</button></div><p class="muted small">${tr('留图后端点固定，不随家具移动。','Kept endpoints stay fixed when furniture moves.')}</p>`;
 return `<div class="mt directional-measurements"><h4>${members.length>1?tr('整组四向净距（2D）','Group clearance in four directions (2D)'):surfaceBoundary?tr('四向实体边界距离（2D）','Distance to entity boundaries (2D)'):tr('四向最近净距（2D）','Nearest clearance in four directions (2D)')}</h4>
 ${controls}
 <label class="clearance-switch">${tr('平面显示所选净距','Show plan clearances')}<input type="checkbox" role="switch" id="selection-clearances" ${ui.layers.clear?'checked':''}></label>
 <div class="gap-readings"> ${Object.entries(labels).map(([dir,label])=>{const m=distances[dir],name=measurementReferenceName(m),action=m?`${label} ${Math.round(m.distance)} mm · ${fromCenter?tr('灯心到','Center to'):tr('外沿到','Edge to')} ${name}`:'';return `<div class="irow" data-distance-row="${dir}"><span class="nm" title="${esc(name)}"><b>${label}</b><br><small>${m?esc(measurementReferenceShort(m)):name}</small></span>${m?`<button class="btn" data-distance-edit="${dir}" aria-label="${esc(action)}" title="${tr('输入目标净距并移动物体','Set target clearance and move item')}" ${locked?'disabled':''}>${Math.round(m.distance)} mm</button>`:'<b>—</b>'}</div>`;}).join('')}</div>
 <details class="gap-explanation" data-property-fold="gap-detail" ${containedBoundary||surfaceBoundary||members.length>1?'open':''}><summary>${tr('净距依据与留图','References and saved lines')}</summary>
 ${heightNote}${interiorNote}
 <p class="measurement-basis">${basisNote||tr('单件按产品前后左右（与方向标记一致），多选按图纸方向 · 外沿 → 最近参照','Single items use product axes matching the direction markers; groups use drawing axes · edge → nearest reference')}</p>
 ${containedBoundary?`<p class="measurement-basis">${tr('包络内边距量到包含本物体的外框，不代表柜内净空或安装合格；实体重叠仍需核对。','Enclosing distances measure to the outer boundary, without confirming internal space or installation fit. Check solid overlaps separately.')}</p>`:''}
 ${Object.entries(labels).map(([dir,label])=>{const m=distances[dir];return `<button class="btn" data-distance-save="${dir}" title="${tr('固定当前测量端点，不随家具移动','Keep fixed endpoints; does not follow furniture')}" ${!m||m.distance<1?'disabled':''}>${label} · ${tr('留图','Keep')}</button>`;}).join('')}
 <button class="btn mt" id="${saveAllId}" ${Object.values(distances).some(m=>m&&m.distance>=1)?'':'disabled'}>${tr('全部留在图纸','Keep all on drawing')}</button><p class="muted small">${tr('留图后端点固定，不随家具移动。点击距离数字可移动选中项；0 表示接触或投影重叠。','Kept endpoints stay fixed when furniture moves. Click a value to move the selection; 0 means contact or projected overlap.')}</p>
 ${Object.values(distances).some(m=>m?.surfaceBoundary||m?.wallPriority)?`<p class="measurement-basis">${tr('橙色「孔边」从开孔边量起，方向按产品左／右／前／后。','Orange cutout distances start at the opening edge, using product left/right/front/rear.')}</p>`:''}
 <details class="muted small"><summary>${tr('测量参照与规则','Measurement references and rules')}</summary><p>${tr('单件按产品方向、多选按图纸方向量到投影相交的最近家具、柜体板件或墙窗。高度明确分离的家具不参与；高度未知保守参与，普通圆形按矩形，厨房按台面轮廓。多选按整组外侧轮廓测量。数字定位保持点击时的参照，0 为贴边。','Measures along product axes for one item, drawing axes for groups, to the nearest projected furniture, board, wall or window. Known separated heights are excluded; unknown heights remain included. Curves use rectangles, kitchens use worktop outlines, and groups use their outer contours. Numeric placement fixes the selected reference; 0 means contact.')}${surfaceBoundary?tr(' 完整承托的水槽／灶具优先量到紧邻实体墙；开放方向量到所在模块边界，旧组合量到台面边界。',' Fully supported sinks/hobs use adjoining solid walls first, otherwise their module edge; legacy assemblies use worktop edges.'):''}</p></details></details></div>`;
}
function bindDirectionalMeasurementPanel(){
  document.querySelector('#panel [data-center-origin]')?.addEventListener('change',e=>{
    changeClearanceDatum({fromCenter:e.target.checked},false);
    document.querySelector('#panel [data-center-origin]')?.focus({preventScroll:true});
  });
  const toggle=$('#selection-clearances');
  if(toggle)toggle.onchange=()=>setLayer('clear',toggle.checked);
  document.querySelector('#panel [data-pick-reference]')?.addEventListener('click',pickGapReference);
  document.querySelectorAll('#panel [data-distance-edit]').forEach(b=>b.onclick=()=>editDirectionalDistance(b.dataset.distanceEdit,b));
  const distanceSave=$('#directional-measure-save');if(distanceSave)distanceSave.onclick=()=>saveDirectionalMeasurements();
  document.querySelectorAll('#panel [data-distance-save]').forEach(b=>b.onclick=()=>saveDirectionalMeasurements(b.dataset.distanceSave));
}
let tvImageRequest=0;
async function readTVImage(file,limits){
 if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error(tr('请选择 PNG、JPEG 或 WebP 图片','Choose a PNG, JPEG or WebP image'));
 if(file.size>limits.maxInputBytes)throw Error(tr('图片不能超过20 MB','Image must be under 20 MB'));
 const url=URL.createObjectURL(file),image=new Image();
 try{
  image.src=url;await image.decode();
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>limits.maxSourcePixels)throw Error(tr('图片像素过大，请先缩小图片','Image dimensions are too large; resize it first'));
  const scale=Math.min(1,limits.maxWidth/image.naturalWidth,limits.maxHeight/image.naturalHeight),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/jpeg',.88);if(data.length>limits.maxDataLength)throw Error(tr('图片压缩后仍过大，请选择较小图片','Compressed image is still too large; choose a smaller image'));return data;
 }finally{URL.revokeObjectURL(url);}
}
function bindFurnPanel(f){
  bindInventoryArrayPanel();
  bindDirectionalMeasurementPanel();
  if(typeof bindKitchenPanel==='function')bindKitchenPanel(f);
  if(f.type==='waterheater_flat')$('#heater-ceiling-settings').onclick=()=>{const room=FurnishProject.ceilingAt(FurnishProject.effectivePlan(PLAN,state),f.cx,f.cy).room;if(room){ui.sel={kind:'room',id:room.id};renderPanel();}else FurnishWorkspace.open('settings');};
  window.FurnishDesignUI?.bindPlacement(f);$('#full-product-details').onclick=()=>FurnishWorkspace.open('products');
  const upd = (fn) => mutate(() => { const g = getF(f.id); if (g) fn(g); });
  if(!document.querySelector('#fMountHeight,#stool-bottom,#covering-bottom,#kitchen-mount')){
   const fields=document.querySelector('[data-elevation-fields]');
   fields?.insertAdjacentHTML('beforeend',`<label>${tr('底部离地高度','Bottom above floor')} (mm)<input id="fBottomElevation" type="number" min="0" max="20000" step="1" value="${FurnishProducts.bottomHeight(f)}" ${furnitureLocked(f)?'disabled':''}></label>${FurnishProducts.bottomMode(f)==='surface'&&f.counterLink?`<p class="muted full">${tr('修改后解除台面跟随，保留设备并单独调整安装高度。','Changing this detaches countertop following and adjusts the device height independently.')}</p>`:''}`);
  }
  const rack=FurnishProducts.dryingRackLayout(f);
  if(rack){
   const fields=document.querySelector('[data-elevation-fields]');
   const limit=FurnishProducts.definition(f).dryingRack.maxDrop;
   fields?.insertAdjacentHTML('afterend',`<div class="form property-extra-fields"><label class="full">${tr('晾杆下降量（顶座固定）','Rack drop (ceiling seats stay fixed)')} (mm)<input id="fDryingRackDrop" type="number" min="0" max="${Math.min(limit,rack.bottom+rack.drop)}" step="1" value="${rack.drop}" ${furnitureLocked(f)?'disabled':''}></label></div>`);
  }
  for(const button of document.querySelectorAll('.object-tools [data-act]')){
    if(button.dataset.act==='lock'){button.disabled=FurnishLayers.locked(state,'furniture:'+f.id);button.setAttribute('aria-pressed',String(furnitureLocked(f)));}
    else button.disabled=furnitureLocked(f);
  }
  arrangeFurnitureFields();
  document.querySelectorAll('[data-paper-array]').forEach(el=>el.onchange=()=>{try{const current=getF(f.id);if(furnitureLocked(current))throw Error('家具已锁定，请先解锁');if(!el.value.trim())throw Error('请输入有效参数');const key=el.dataset.paperArray,value=el.tagName==='SELECT'?el.value:Number(el.value),patch=['count','layers','rows','columns'].includes(key)?FurnishProducts.arrayQuantityEdit(FurnishProducts.paperArrayConfig(current).count,FurnishProducts.paperArrayConfig(current),key,value,FurnishProducts.definition(current).paperArray):{[key]:value};if(!Object.keys(patch).length)return;const next=FurnishProducts.editPaperArray(current,patch);upd(g=>Object.assign(g,next));}catch(error){toast(error.message);renderPanel();}});
  if(f.paperArray&&$('#fH')){
   const height=$('#fH');height.disabled=true;height.title=tr('通过纸品阵列参数调整整体尺寸','Adjust overall size through paper array settings');
  }
  if(f.pose3D)for(const input of document.querySelectorAll('#fMountHeight,#fBottomElevation'))input.value=Number(FurnishProducts.bottomHeight(f).toFixed(2));
  FurnishField.furniture(f,'fBottomElevation',FurnishProducts.bottomHeight(f),FurnishProducts.editBottomHeight);

  {const input=$('#tv-image-file'),choose=$('#tv-image-choose'),reset=$('#tv-image-reset');
   if(choose)choose.onclick=()=>input.click();
   if(reset)reset.onclick=()=>{if(furnitureLocked(getF(f.id)))return;tvImageRequest++;upd(g=>delete g.tvImage);};
   if(input)input.onchange=async()=>{
    const file=input.files[0],original=getF(f.id),request=++tvImageRequest;if(!file||!original||furnitureLocked(original))return;
    choose.disabled=true;choose.textContent=tr('正在处理…','Processing…');
    try{const data=await readTVImage(file,FurnishProducts.definition(original).tvScreen);if(request!==tvImageRequest||getF(f.id)!==original)return;if(furnitureLocked(original))throw Error(tr('家具已锁定，请先解锁','Unlock the furniture first'));FurnishProducts.validateField(original,'tvImage',data);upd(g=>g.tvImage=data);}
    catch(error){toast(tr('图片未更改：','Picture unchanged: ')+error.message);}
    finally{if(choose.isConnected){choose.disabled=furnitureLocked(getF(f.id));choose.textContent=tr('选择图片','Choose picture');input.value='';}}
   };
  }
  for(const [selector,key] of [['#fPanelVariant','panelVariant'],['#fArtGlassPattern','artGlassPattern'],['#fWindowSurroundSides','windowSurroundSides'],['#fPipeBoxShape','pipeBoxShape'],['#fPipeBoxOpenSide','pipeBoxOpenSide'],['#fPipeBoxCorner','pipeBoxCorner']]){const el=$(selector);if(el)el.onchange=e=>{try{const g=getF(f.id);if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');const v=FurnishProducts.validateField(g,key,e.target.value);upd(g=>key==='panelVariant'?FurnishProducts.applyPanelEdit(g,FurnishProducts.editPanelVariant(g,v)):g[key]=v);}catch(error){toast(error.message);renderPanel();}};}
  const port=$('[data-panel-settings] select[name="networkPort"]');
  if(port)port.onchange=()=>{
   if(furnitureLocked(getF(f.id)))return;
   upd(g=>{g.networkPort=FurnishProducts.validateField(g,'networkPort',port.value==='on');});
  };
  const foldingPose=$('#folding-table-pose');if(foldingPose)foldingPose.onchange=e=>{try{const next=FurnishProducts.editFoldingTablePose(getF(f.id),e.target.value);upd(g=>Object.assign(g,next));}catch(error){toast(error.message);renderPanel();}};
  document.querySelectorAll('[data-tea-bar-door]').forEach(el=>el.onchange=e=>{if(furnitureLocked(getF(f.id)))return;upd(g=>g[el.dataset.teaBarDoor]=FurnishProducts.validateField(g,el.dataset.teaBarDoor,e.target.value==='open'));});
  for(const m of FurnishProducts.definition(f)?.fridgeMotion?.parts||[]){const input=$('#fridge-motion-'+m.role);if(input)input.onchange=e=>{const current=getF(f.id);if(furnitureLocked(current))return;try{const value=FurnishProducts.validateField(current,m.key,e.target.valueAsNumber/(m.axis==='z'?100:1));upd(g=>g[m.key]=value);}catch(error){e.target.value=FurnishProducts.value(current,m.key)*(m.axis==='z'?100:1);toast(error.message);}};}
  const dishwasherDoor=$('#dishwasher-door');if(dishwasherDoor)dishwasherDoor.onchange=e=>{if(furnitureLocked(getF(f.id)))return;upd(g=>g.dishwasherDoorOpen=FurnishProducts.validateField(g,'dishwasherDoorOpen',e.target.value==='open'));};
  const socketMode=$('#heaterSocketMode');if(f.type==='waterheater_flat'&&socketMode){socketMode.onchange=e=>{if(furnitureLocked(getF(f.id)))return;upd(g=>{if(e.target.value==='set')g.heaterSocket={x:g.cx,y:g.cy,z:FurnishDesign.products().value(g,'mountHeight')};else delete g.heaterSocket;});};for(const key of ['x','y','z']){const el=$('#heaterSocket'+key.toUpperCase());if(el)el.onchange=e=>{try{if(furnitureLocked(getF(f.id)))throw Error('家具已锁定，请先解锁');const v=Number(e.target.value);if(!e.target.value.trim()||!Number.isFinite(v)||Math.abs(v)>1000000||key==='z'&&(v<0||v>20000))throw Error('请输入有效插座坐标；离地高度须为 0–20000 mm');upd(g=>g.heaterSocket={...g.heaterSocket,[key]:Math.round(v)});}catch(error){toast(error.message);renderPanel();}};}}
  if(FurnishDesign.products().supports(f,'floorTrack'))$('#fFloorTrack').onchange=e=>{if(furnitureLocked(getF(f.id)))return;upd(g=>g.floorTrack=e.target.value==='true');};
  for(const [selector,key,parse] of [['#fSlidingStackSide','slidingStackSide',v=>v],['#fSlidingOpen','slidingOpen',v=>v==='true']]){const el=$(selector);if(el)el.onchange=e=>{if(furnitureLocked(getF(f.id)))return;const value=FurnishProducts.validateField(getF(f.id),key,parse(e.target.value));upd(g=>g[key]=value);};}
  if(FurnishProducts.supports(f,'slidingTrackOrder'))$('#fSlidingTrackOrder').onchange=e=>{if(furnitureLocked(getF(f.id)))return;const value=e.target.value;FurnishProducts.validateField(getF(f.id),'slidingTrackOrder',value);upd(g=>g.slidingTrackOrder=value);};
  const curtainStyle=$('#curtainStyle');
  if(curtainStyle)curtainStyle.onchange=()=>{
   const current=getF(f.id),value=curtainStyle.value;
   if(furnitureLocked(current))return;
   try{
    FurnishProducts.validate({...current,curtainStyle:value});
    upd(g=>g.curtainStyle=value);
   }catch(error){toast(error.message);renderPanel();}
  };
  for(const [selector,key,scale] of [['#stool-bottom','mountHeight',1],['#stool-count','stoolCount',1],['#stool-pitch','stoolPitch',1],['#covering-bottom','mountHeight',1],['#covering-angle','blindAngle',1],['#covering-mode','shadeMode',null]]){const el=$(selector);if(el)el.onchange=e=>{try{const g=getF(f.id);if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');if(scale!==null&&!e.target.value.trim())throw Error('请输入有效数字');const v=FurnishProducts.validateField(g,key,scale===null?e.target.value:Number(e.target.value)/scale);upd(g=>g[key]=v);}catch(error){toast(error.message);renderPanel();}};}
  const liftControl=$('#covering-motorized');
  if(liftControl)liftControl.onchange=()=>{
   if(furnitureLocked(getF(f.id)))return;
   mutate(()=>{
    const current=getF(f.id);
    if(liftControl.value==='motorized')current.coveringMotorized=FurnishProducts.validateField(current,'coveringMotorized',true);
    else delete current.coveringMotorized;
   },{appearanceEdit:true});
  };
  const motorSide=$('#curtain-motor-side');
  if(motorSide)motorSide.onchange=()=>{
   try{
    if(furnitureLocked(getF(f.id)))throw Error('家具已锁定，请先解锁');
    upd(g=>FurnishProducts.editCurtainMotorSide(g,motorSide.value||null));
   }catch(error){toast(error.message);renderPanel();}
  };
  for(const id of ['curtain-drive','curtain-motor','curtain-motor-label']){
   const input=$('#'+id);
   if(input)input.onchange=()=>{
    try{
     const current=getF(f.id);
     if(furnitureLocked(current))throw Error('家具已锁定，请先解锁');
     const v=input.value.trim();
     const config=id==='curtain-drive'?v==='manual'?{mode:'manual'}:{mode:'electric',motor:'pending'}:
      id==='curtain-motor'?{mode:'electric',motor:v}:{mode:'electric',motor:'other',...(v?{label:v}:{})};
     upd(g=>FurnishProducts.editCurtainDrive(g,config));
    }catch(error){toast(error.message);renderPanel();}
   };
  }
  const curtainInputIds=['covering-open','covering-left-open','covering-right-open'];
  for(const [i,key] of curtainOpeningInputs(f).entries()){
   const id=curtainInputIds[i];
   const input=$('#'+id);
   if(input)input.onchange=()=>{
    try{
     if(furnitureLocked(getF(f.id)))throw Error('家具已锁定，请先解锁');
     if(!input.value.trim())throw Error('请输入有效数字');
     upd(g=>FurnishProducts.editCurtainOpening(g,{[key]:input.valueAsNumber/100}));
    }catch(error){toast(error.message);renderPanel();}
   };
  }
  const centerFridge=$('#fridge-center-bay');if(centerFridge)centerFridge.onclick=()=>{try{const cabinet=getF($('#fridge-bay-target').value),next=FurnishCabinet.centerFridgeInBay(cabinet,getF(f.id));upd(g=>Object.assign(g,next));toast(tr('已在冰箱预留位左右居中，前后位置保持不变','Centered in fridge bay; front/back position unchanged'));}catch(error){toast(error.message);}};
  const num = (id, fn) => {
    const el=$(id);if(!el)return;
    if(FurnishProducts.family(f,'laundry')&&['#fH','#fMountHeight','#fStackHeight'].includes(id)&&el.type==='number'){
      FurnishField.furniture(f,el.id,Number(el.value),(next,v)=>{fn(next,v);return next;});
      return;
    }
    el.onchange = e => {const v=Number(e.target.value);try{if(!e.target.value.trim()||!Number.isFinite(v))throw Error('请输入有效数字');if(['#fH','#fX','#fY','#fR','#fLightPreviewLevel','#fMountHeight','#fStackHeight','#washer-door-angle','#fPipeBoxThickness','#fWindowSurroundThickness','#fShowerRise','#fShowerHandAngle','#fShowerMixerHeight'].includes(id)&&furnitureLocked(getF(f.id)))throw Error('家具已锁定，请先解锁');upd(g=>fn(g,v));}catch(error){toast(error.message);renderPanel();}}; };
  $('#fName').onchange = e => {
   const input=e.target;
   if(!globalThis.FurnishElectrical?.panel(f)){upd(g=>g.name=input.value.trim()||g.name);return;}
   try{upd(g=>g.name=FurnishElectrical.renamePoint(g.name,input.value));}catch(error){toast(error.message);}
   input.value=nm(propertyFurnitureName(getF(f.id)));
  };
  num('#fManifoldLoops',(g,v)=>{if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');Object.assign(g,FurnishProducts.editManifold(g,{loops:v}));});
  num('#fManifoldLeft',(g,v)=>{if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');Object.assign(g,FurnishProducts.editManifold(g,{leftLength:v}));});
  num('#fManifoldLower',(g,v)=>{if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');Object.assign(g,FurnishProducts.editManifold(g,{lower:v}));});
  if(FurnishProducts.editableFootprint(f))for(const key of ['w','d']){
    FurnishField.furniture(f,'f'+key.toUpperCase(),f[key],(g,v)=>FurnishDesign.resizeFurniture(g,{[key]:v}));
  }
  FurnishField.furniture(f,'fX',f.cx,(g,v)=>({...g,cx:v}));
  FurnishField.furniture(f,'fY',f.cy,(g,v)=>({...g,cy:v}));
  FurnishField.furniture(f,'fR',f.rot,(g,v)=>({...g,rot:norm(v)}),true);
  num('#curtain-fullness',(g,v)=>{
   if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');
   const rule=FurnishProducts.fields.curtainFullness;
   FurnishProducts.validateField(g,'curtainFullness',v);
   if(v===rule.default)delete g.curtainFullness;
   else g.curtainFullness=v;
  });
  document.querySelectorAll('#panel [data-curtain-price]').forEach(input=>input.onchange=()=>{
    try{
     if(furnitureLocked(getF(f.id)))throw Error('家具已锁定，请先解锁');
     const value=readFurniturePrice(input);
     upd(g=>FurnishProducts.editCurtainPrice(g,input.dataset.curtainPrice,value??null));
    }catch(error){toast(error.message);renderPanel();}
  });
  const priceField=$('#fP');if(priceField)priceField.onchange=e=>{
    try{const value=readFurniturePrice(e.target);upd(g=>setFurniturePrice(g,value));}
    catch(error){toast(error.message);renderPanel();}
  };
  const embedWall=$('#fEmbedWall');if(embedWall)embedWall.onclick=()=>{try{if(furnitureLocked(getF(f.id)))throw Error('家具已锁定，请先解锁');upd(g=>Object.assign(g,FurnishElectricalBox.embed(g,FurnishProject.effectivePlan(PLAN,state))));}catch(e){toast(e.message);}};
  num('#fDryingRackDrop',(g,v)=>{if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');Object.assign(g,FurnishProducts.editDryingRackDrop(g,v));});
  num('#fH', (g,v) => {if(g.type==='mirror'&&v<50)throw Error('穿衣镜高度须为 50–20000 mm');Object.assign(g,FurnishDesign.resizeFurniture(g,{h:g.type.startsWith('robot_p20max')?Math.round(v*10)/10:Math.round(v)}));});
  num('#fShowerMixerHeight',(g,v)=>{FurnishDesign.products().validateField(g,'showerMixerHeight',v);g.showerMixerHeight=v;delete g.mountHeight;});
  num('#fShowerRise',(g,v)=>{FurnishDesign.products().validateField(g,'showerRise',v);g.showerRise=v;});
  num('#fShowerHandAngle',(g,v)=>{FurnishDesign.products().validateField(g,'showerHandAngle',v);g.showerHandAngle=v;});
  for(const [id,key] of [['#fDownlightWatts','downlightWatts'],['#fDownlightKelvin','downlightKelvin']]){const el=$(id);if(el)el.onchange=()=>{try{if(furnitureLocked(getF(f.id)))return;const next=FurnishProducts.editDownlight(getF(f.id),key,Number(el.value));upd(g=>Object.assign(g,next));}catch(error){toast(error.message);renderPanel();}};}
  const fitPanel=$('#fitCeilingPanel');if(fitPanel)fitPanel.onclick=()=>{try{if(furnitureLocked(getF(f.id)))return;const next=FurnishCeiling.fitCeilingPanel(FurnishProject.effectivePlan(PLAN,state),getF(f.id),state.furniture);upd(g=>Object.assign(g,next));}catch(error){toast(error.message);}};
  const fitDownlight=$('#fitDownlight');if(fitDownlight)fitDownlight.onclick=()=>{try{if(furnitureLocked(getF(f.id)))return;const height=FurnishCeiling.fitDownlight(FurnishProject.effectivePlan(PLAN,state),getF(f.id),state.furniture);upd(g=>g.mountHeight=height);}catch(error){toast(error.message);}};
  {const el=$('#fan-poles');if(el)el.onchange=()=>{try{const g=getF(f.id);if(furnitureLocked(g))throw Error(tr('家具已锁定','Furniture is locked'));const h=FurnishProducts.definition(g).circulator.presets[Number(el.value)];if(!Number.isFinite(h))return;upd(g=>g.h=h);}catch(error){toast(error.message);renderPanel();}};}
  num('#fMountHeight',(g,v)=>{FurnishDesign.products().validateField(g,'mountHeight',v);g.mountHeight=Math.round(v);});
  num('#fWindowSurroundThickness',(g,v)=>{FurnishProducts.validateField(g,'windowSurroundThickness',v);g.windowSurroundThickness=v;});
  for(const key of ['rackLowerHeight','rackUpperDepth','rackPost','rackBoard','rackSlatGap'])num('#f-'+key,(g,v)=>{FurnishProducts.validateField(g,key,v);FurnishProducts.gardenLayout({...g,[key]:v});g[key]=v;});
  num('#fPipeBoxThickness',(g,v)=>{FurnishProducts.validateField(g,'pipeBoxThickness',v);g.pipeBoxThickness=v;});
  {const el=$('#pet-tray-state');if(el)el.onchange=()=>{try{const g=getF(f.id);if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');const open=FurnishProducts.validateField(g,'petTrayOpen',el.value==='open');upd(g=>g.petTrayOpen=open);}catch(error){toast(error.message);renderPanel();}};}
  num('#fLightPreviewLevel',(g,v)=>g.lightPreviewLevel=FurnishProducts.validateField(g,'lightPreviewLevel',v));
  {const el=$('#fLightKelvin');if(el)el.onchange=()=>{try{const g=getF(f.id);if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');const kelvin=FurnishProducts.validateField(g,'lightKelvin',Number(el.value));upd(g=>g.lightKelvin=kelvin);}catch(error){toast(error.message);renderPanel();}};}
  {const el=$('#bed-linens-visible');if(el)el.onchange=()=>{try{const g=getF(f.id);if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');const visible=FurnishProducts.validateField(g,'bedLinensVisible',el.value==='show');upd(g=>g.bedLinensVisible=visible);}catch(error){toast(error.message);renderPanel();}};}
  {const el=$('#desk-lamp-visible');if(el)el.onchange=()=>{try{const g=getF(f.id);if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');const visible=FurnishProducts.validateField(g,'deskLampVisible',el.value==='show');upd(g=>g.deskLampVisible=visible);}catch(error){toast(error.message);renderPanel();}};}
  {const el=$('#folding-chair-state');if(el)el.onchange=()=>{try{const g=getF(f.id);if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');const folded=FurnishProducts.validateField(g,'foldingChairFolded',el.value==='folded');upd(g=>g.foldingChairFolded=folded);}catch(error){toast(error.message);renderPanel();}};}
  {const el=$('#sofa-bed-open');if(el)el.onchange=()=>{try{const g=getF(f.id);if(furnitureLocked(g))throw Error('家具已锁定，请先解锁');const open=FurnishProducts.validateField(g,'sofaBedOpen',el.value==='open');upd(g=>g.sofaBedOpen=open);}catch(error){toast(error.message);renderPanel();}};}
  for(const role of ['upper','lower']){const el=document.querySelector('#side-table-'+role);if(el)el.onchange=()=>{if(!furnitureLocked(getF(f.id)))upd(g=>g[role==='upper'?'sideTableUpperOpen':'sideTableLowerOpen']=el.value==='open');};}
  const miniWasherLids=$('#mini-washer-lids');if(miniWasherLids)miniWasherLids.onchange=()=>{if(furnitureLocked(getF(f.id)))return;upd(g=>g.miniWasherLids=FurnishProducts.validateField(g,'miniWasherLids',miniWasherLids.value));};
  const washerSide=$('#washer-door-side');if(washerSide)washerSide.onchange=e=>{if(furnitureLocked(getF(f.id)))return;upd(g=>g.washerDoorSide=FurnishProducts.validateField(g,'washerDoorSide',e.target.value));};
  num('#washer-door-angle',(g,v)=>{FurnishProducts.validateField(g,'washerDoorAngle',v);g.washerDoorAngle=v;});
  num('#fStackHeight',(g,v)=>{FurnishDesign.products().validateField(g,'stackHeight',v);g.stackHeight=Math.round(v);});
  const color=$('#fC');if($('#colour-lightness'))bindColourLevel(f,color);if(color)color.onchange = e => upd(g => g.color = e.target.value);
  const panelColor=$('#fPanelColor');if(panelColor)panelColor.onchange=()=>{
   const fNow=getF(f.id);
   if(!furnitureLocked(fNow)&&FurnishProducts.panelColorPresets(fNow).some(([hex])=>hex===panelColor.value)){
    upd(g=>g.color=panelColor.value);
   }else renderPanel();
  };
  document.querySelectorAll('#panel [data-sw]').forEach(b => b.onclick = () => upd(g => g.color = b.dataset.sw));
  if(FurnishProducts.definition(f)?.bottomElevation.datumGap){
   const input=$('#covering-bottom')||$('#fMountHeight');if(input){input.value=FurnishProducts.bottomHeight(f);input.onchange=()=>{try{if(furnitureLocked(getF(f.id)))throw Error(tr('家具已锁定','Furniture is locked'));if(!input.value.trim())throw Error(tr('请输入有效高度','Enter a valid height'));const next=FurnishProducts.editBottomHeight(getF(f.id),Number(input.value));upd(g=>Object.assign(g,next));}catch(error){toast(error.message);renderPanel();}};}
  }

}
function bindSelectionValues(items){
 const container=$('#selection-values'),scope=container.querySelector('select'),fields=container.querySelector('.form');
 const initial=items.map(f=>JSON.stringify(f)),original=items.map(f=>structuredClone(f));
 const boxes=groupBox(items),locked=items.find(furnitureLocked);
 function render(){
  const mode=scope.value,each=mode==='each',spacing=mode==='spacing';
  fields.replaceChildren();
  const help=container.querySelector('p');
  help.textContent=locked?locked.name+' · '+tr('已锁定，请先解锁','Locked. Unlock first.'):each?
   tr('各自基准 · += 按原值分别增加','Individual anchors · += adds to each value'):
   spacing?tr('按图纸包络从左或从上排列，首件固定','Use plan bounds, fixing the leftmost or topmost item'):
   tr('固定左边或上边，按比例调整位置和对应尺寸','Keep left or top edge, scale positions and sizes along one axis');
  if(locked)return;
  const ratio=container.querySelector('input[type=checkbox]');
  ratio.closest('label').hidden=!each||!items.every(FurnishProducts.editableFootprint);
  for(const key of each?['w','d','bottom']:['w','d']){
   const bottom=key==='bottom',width=key==='w';
   const values=original.map(f=>bottom?FurnishProducts.bottomHeight(f):f[key]);
   const base=spacing?undefined:each?values.every(v=>v===values[0])?values[0]:undefined:width?boxes[2]-boxes[0]:boxes[3]-boxes[1];
   const label=document.createElement('label'),input=document.createElement('input');
   label.textContent=bottom?tr('底部离地','Bottom'):spacing?width?tr('水平','Across'):tr('竖向','Down'):width?tr('宽','Width'):tr('深','Depth');
   input.id='batch-'+key;input.value=Number.isFinite(base)?String(base):'';
   input.placeholder=spacing?'mm':tr('混合值','Mixed');label.append(input);fields.append(label);
   const blocked=items.find(f=>bottom?FurnishProducts.bottomMode(f)!==FurnishProducts.bottomMode(items[0]):!spacing&&!FurnishProducts.editableFootprint(f));
   if(blocked){
    label.title=blocked.name+' · '+tr('型号或安装基准不兼容','Incompatible item or mounting reference');
    input.disabled=true;input.value='';input.placeholder=tr('不可用','Unavailable');continue;
   }
   FurnishField.bind(input,{base,expression:true,candidate:(_,raw)=>{
    if(!items.every((f,i)=>getF(f.id)===f&&JSON.stringify(f)===initial[i]))throw Error('选择已变化');
    const next=FurnishSelectionValues.edit(original,{scope:mode,key,raw,proportional:ratio.checked,locked:f=>furnitureLocked(getF(f.id))});
    const byId=new Map(next.map(f=>[f.id,f])),work={...state,furniture:state.furniture.map(f=>byId.get(f.id)||f)};
    FurnishProject.validateWork(structuredClone(work));FurnishLayers.assertEditable(state,work);
    return next;
   },commit:next=>mutate(()=>{for(const f of next)state.furniture[state.furniture.indexOf(getF(f.id))]=f;})});
  }
 }
 scope.onchange=render;render();
}
function multiPanel(items){
  const [x0,y0,x1,y1] = groupBox(items), btn = (act, icon, label) => `<button class="btn" data-act="${act}" title="${label}" aria-label="${label}">${ico(icon)}</button>`;
  const plan=canvasEffectivePlan(),vertical=items.map(f=>FurnishDesign.furnitureVerticalBounds(f,plan,state.furniture));
  const height=vertical.every(v=>v&&Number.isFinite(v.bottom)&&Number.isFinite(v.top))?Math.round(Math.max(...vertical.map(v=>v.top))-Math.min(...vertical.map(v=>v.bottom))):tr('待核对','Unknown');
  const cost = items.reduce((a, f) => a + FurnishProject.furnitureAmount(f,priceOf), 0);
  return `${propertyObjectHeader('',panelSelectionName())}
    <section id="selection-values"><h3>${items.length} ${tr('件 · 编辑范围','items · Edit scope')} · mm</h3>
    <select aria-label="编辑范围"><option value="each">${tr('每件家具','Each item')}</option><option value="group">${tr('整组选区尺寸','Selection size')}</option><option value="spacing">${tr('仅调整间距','Spacing only')}</option></select>
    <p class="muted"></p><label><input type="checkbox"> ${tr('本次保持各自宽深比','Keep each aspect ratio')}</label><div class="form"></div></section>
    <section><h3>${tr('整体尺寸与估价','Overall size and estimate')}</h3>
    <div class="group-dimensions">${propertyMetrics([[tr('宽','Width'),Math.round(x1-x0),'mm'],[tr('深','Depth'),Math.round(y1-y0),'mm'],[tr('高度','Height'),height,typeof height==='number'?'mm':'']])}</div>
    <div class="total"><span>${tr('参考价合计','Reference total')}</span><b>${yen(cost)}</b></div></section>
    ${directionalMeasurementPanel(items)}
    ${inventoryArrayPanel(items)}${laundryGroupHost(items)?laundryControls(laundryGroupHost(items)):''}
    <section><h3>${tr('对齐与分布','Align and distribute')}</h3>
    <div class="lbl">${tr('对齐','Align')}</div>
    <div class="iconrow">${btn('al','al',tr('左对齐','Align left'))}${btn('ac','ac',tr('水平居中','Align centers horizontally'))}${btn('ar','ar',tr('右对齐','Align right'))}${btn('at','at',tr('顶对齐','Align top'))}${btn('am','am',tr('垂直居中','Align middles'))}${btn('ab','ab',tr('底对齐','Align bottom'))}</div>
    <div class="lbl">${tr('分布 · 尺寸','Distribute · size')}</div>
    <div class="iconrow">${btn('dh','dh',tr('水平等距分布','Distribute horizontally'))}${btn('dv','dv',tr('垂直等距分布','Distribute vertically'))}${btn('match','size',tr('统一为主选中项的尺寸','Match size of the primary item'))}</div>
    <div class="actions">
      <button class="btn" data-act="zoom">${ico('target')}${tr('定位','Zoom to')}</button></div></section>
  <section>${window.FurnishDesignUI?.groupPlacementPanel(items)||''}</section>
  <section><h3>${tr('选中项','Selection')}</h3>
    ${items.map(f => `<div class="irow ${f.id === ui.sel.id ? 'on' : ''}" data-focus="${f.id}"><span class="sw" style="background:${esc(f.color)}"></span><span class="nm">${furnitureLocked(f) ? ico('lock') + ' ' : ''}${esc(nm(propertyFurnitureName(f)))}</span><small>${f.w}×${f.d}</small></div>`).join('')}
    <div class="muted note">${tr('高亮项为主选中项（统一尺寸的基准）。Shift+点击可增减选择。','The highlighted item is primary (used by Match size). Shift+click to add/remove.')}</div></section>`;
}


/* ======================= 文字标注 ======================= */
const getNote = id => (state.notes || []).find(n => n.id === id);
function openNoteEditor(note, at){
  const cur = note || {text:'', color:'accent', size:1}, points = FurnishDesign;
  openDialog({title:note ? tr('编辑标注', 'Edit note') : tr('添加标注', 'Add note'), body:`
    <div class="form"><label class="full">${tr('文字（最多 40 字）', 'Text (max 40 chars)')}<input id="nT" maxlength="40" value="${esc(cur.text)}" placeholder="${tr('如：此处预留插座 / 吊顶高度 2.6m', 'e.g. outlet here / ceiling 2.6m')}"></label></div>
    <div class="form"><label>${tr('标注类型','Note type')}<select id="nKind">
    <option value="">${tr('普通标注','General note')}</option>${Object.entries(points.serviceKinds).map(([kind,names])=>`<option value="${kind}" ${cur.serviceKind===kind?'selected':''}>${tr(...names)}</option>`).join('')}</select></label>
    <div id="nPointFields" class="full" ${cur.serviceKind?'':'hidden'}><div class="form">
    <label>X (mm)<input id="nX" type="number" step="any" value="${esc(String(cur.x??Math.round(at?.x??0)))}"></label>
    <label>Y (mm)<input id="nY" type="number" step="any" value="${esc(String(cur.y??Math.round(at?.y??0)))}"></label>
    <label class="full">${tr('接口中心距完成地面 mm','Connection center above finished floor, mm')}
    <input id="nHeight" type="number" min="-2000" max="10000" step="any" value="${esc(String(cur.serviceHeight??''))}" placeholder="${tr('待核对','To verify')}"></label></div></div></div>
    <div class="lbl">${tr('颜色', 'Color')}</div><div class="chiprow" id="nC">${Object.entries(NOTE_COLORS).map(([k, [bg]]) => `<button class="btn chip ${cur.color === k ? 'on' : ''}" data-c="${k}"><i class="ndot" style="background:${bg}"></i>${tr({accent:'朱红', teal:'青绿', ink:'墨色', paper:'纸白'}[k], {accent:'Vermilion', teal:'Teal', ink:'Ink', paper:'Paper'}[k])}</button>`).join('')}</div>
    <div class="lbl">${tr('字号', 'Size')}</div><div class="chiprow" id="nS">${[[0.8, '小', 'S'], [1, '中', 'M'], [1.4, '大', 'L']].map(([v, zh, en]) => `<button class="btn chip ${cur.size === v ? 'on' : ''}" data-s="${v}">${tr(zh, en)}</button>`).join('')}</div>`,
    onOpen:() => {
      $('#nKind').onchange = () => { $('#nPointFields').hidden = !$('#nKind').value; };
      for (const g of ['#nC', '#nS']) $(g).onclick = e => {
        const b = e.target.closest('.btn'); if (!b) return;
        $(g).querySelectorAll('.btn').forEach(x => x.classList.toggle('on', x === b));
      };
    },
    actions:[...(note ? [{label:tr('删除', 'Delete'), cls:'danger left', fn:() => deleteNote(note.id)}] : []), {label:tr('取消', 'Cancel')},
      {label:tr('保存', 'Save'), cls:'primary', fn:() => {
        const text = $('#nT').value.trim(); if (!text){ toast(tr('请输入标注文字', 'Enter some text')); return false; }
        const color = $('#nC .on')?.dataset.c || 'accent', size = +($('#nS .on')?.dataset.s || 1);
        const kind = $('#nKind').value || undefined, input = $('#nHeight');
        if(kind && input.validity.badInput){toast(tr('请输入有效标高','Enter a valid elevation'));return false;}
        const height = kind && input.value.trim() ? Number(input.value) : undefined;
        try{points.validateServicePoint(kind,height);}catch(error){toast(error.message);return false;}
        const xy = ['#nX','#nY'].map(selector=>$(selector).valueAsNumber);
        if(kind && !xy.every(Number.isFinite)){toast(tr('请输入有效的 X、Y 坐标','Enter valid X and Y coordinates'));return false;}
        const apply = n => {
          Object.assign(n, {text,color,size});
          if(kind) Object.assign(n,{serviceKind:kind,x:xy[0],y:xy[1]}); else delete n.serviceKind;
          if(height!==undefined) n.serviceHeight=height; else delete n.serviceHeight;
          return n;
        };
        if (note) mutate(() => apply(getNote(note.id)));
        else { if((state.notes||[]).length>=2000){toast(tr('每个方案最多 2000 条文字标注。','Up to 2000 text notes per design.'));return false;}const n = apply({id:uid(), x:Math.round(at.x), y:Math.round(at.y)}); mutate(() => (state.notes ||= []).push(n)); select({kind:'note', id:n.id}); }
      }}]});
}
function deleteNote(id){ ui.sel = null; mutate(() => state.notes = state.notes.filter(n => n.id !== id)); toast(tr('已删除标注', 'Note deleted'), {label:tr('撤销', 'Undo'), fn:undo}); }
function notePanel(n){
  const {serviceKinds}=FurnishDesign, service=Object.hasOwn(serviceKinds,n.serviceKind)?serviceKinds[n.serviceKind]:null;
  return `${propertyObjectHeader('',service?tr(...service):tr('文字标注','Note'))}<section><h3>${tr('内容','Content')}</h3>
    <div class="notecard" style="--nb:${NOTE_COLORS[n.color][0]};--nf:${NOTE_COLORS[n.color][1]}">${esc(n.text)}</div>
    ${propertyMetrics([[tr('位置 X','Position X'),n.x,'mm'],[tr('位置 Y','Position Y'),n.y,'mm'],...(service?[[tr('接口中心距完成地面','Center above finished floor'),n.serviceHeight??tr('待核对','To verify'),'mm']]:[])])}
    <div class="actions"><button class="btn" data-act="editNote">${ico('note')}${tr('编辑', 'Edit')}</button>
      <button class="btn danger" data-act="delNote">${ico('trash')}${tr('删除', 'Delete')}</button></div></section>`;
}


/* 门窗属性：门可换开启方向 / 铰链侧（写入 state.open，随方案保存并同步 3D）；窗可调窗台高 */
function openingPanel(sel){
  const isDoor = sel.kind === 'door';
  const d = isDoor ? DOORS[sel.id] : SLIDES[sel.id];
  const [x0,y0,x1,y1] = d.rect, w = Math.max(x1-x0, y1-y0);
  const inward=isDoor?(d.entryDirection||d._base?.o||d.o):null,isInward=isDoor&&d.o[0]*inward[0]+d.o[1]*inward[1]>0;
  const kind=isDoor?(d.doorType==='double'?tr('对开门','Double door'):tr('平开门','Swing door')):tr('推拉门','Sliding door');
  return `${propertyObjectHeader(kind,d.name?nm(d.name):kind)}<section><h3>${tr('门扇与开启','Panels and opening')}</h3>
    ${propertyMetrics([[tr('洞口宽','Opening width'),Math.round(w),'mm']])}
    ${isDoor ? `<div class="form"><label class="full">${tr('门的类型','Door type')}<select id="oType"><option value="single" ${d.doorType!=='double'?'selected':''}>${tr('单扇平开门','Single swing door')}</option><option value="double" ${d.doorType==='double'?'selected':''}>${tr('对开门','Double door')}</option></select></label><label class="full">${tr('开启方向','Swing direction')}<select id="oSwing"><option value="inward" ${isInward?'selected':''}>${tr('向内开','Inward')}</option><option value="outward" ${!isInward?'selected':''}>${tr('向外开','Outward')}</option></select></label>${FurnishGeometry.doorLeaves(d).map((leaf,i)=>`<label>${d.doorType==='double'?tr('门扇','Leaf')+' '+(i+1)+' ':''}${tr('最大开启角度 °','Maximum opening angle °')}<input type="number" data-opening-angle="${i}" min="${FurnishDraft.doorHingeRules.min}" max="${FurnishDraft.doorHingeRules.max}" step="1" value="${FurnishGeometry.doorHingeAngle(leaf)}"></label>`).join('')}</div><p class="muted">${tr('最大可设180°。对开门点击任一扇联动，各自停在设置角度；门扇1为原铰链端，门扇2为对侧。','Up to 180°. Double doors move together to their individual limits; leaf 1 starts at the original hinge, leaf 2 at the opposite end.')}</p><div class="actions">
      <button class="btn" id="oFlip">${tr('换开启方向','Flip swing')}</button>
      <button class="btn" id="oHinge" ${d.doorType==='double'?'disabled':''}>${tr('换铰链侧','Swap hinge')}</button>
      <button class="btn" id="oReset">${tr('重置','Reset')}</button>
      ${!d.entry?`<button class="btn" id="oMaterial">${tr('门扇与包套样式','Door and casing styles')}</button>`:''}</div>
    <div class="muted desc">${tr('调整会同步到 3D 场景与漫游碰撞，随方案自动保存，可撤销。','Changes sync to 3D and walk collision; autosaved and undoable.')}</div>` : ''}
    ${!isDoor ? `<div class="form"><label class="full">${tr('门扇形式','Door panels')}<select id="slidePanels"><option value="2" ${d.panels!==3?'selected':''}>${tr('双扇推拉门','Two-panel sliding door')}</option><option value="3" ${d.panels===3?'selected':''}>${tr('三联动推拉门','Three-panel telescopic door')}</option></select></label><label>${tr('地轨道','Floor track')}<select id="slideFloorTrack"><option value="false" ${(d.floorTrack??d.panels!==3)===false?'selected':''}>${tr('无地轨 · 吊轨','No floor track')}</option><option value="true" ${(d.floorTrack??d.panels!==3)===true?'selected':''}>${tr('有地轨','With floor track')}</option></select></label><label>${tr('叠合侧','Stacking side')}<select id="slideStackSide"><option value="left" ${d.stackSide!=='right'?'selected':''}>${tr('左侧','Left')}</option><option value="right" ${d.stackSide==='right'?'selected':''}>${tr('右侧','Right')}</option></select></label></div><p class="muted">${tr('进入 3D，点击门扇开关；三联动门向同一侧依次叠合。','Click the door in 3D to open or close; telescopic panels stack to one side.')}</p>` : ''}
    <div class="actions"><button class="btn" id="oback">${tr('← 返回总览','← Back')}</button></div></section>`;
}
function bindOpeningPanel(sel){
  const upd = fn => mutate(() => { state.open.d = state.open.d || {}; fn(state.open.d); });
  if(sel.kind==='slide'){for(const [id,key,parse] of [['slidePanels','panels',Number],['slideFloorTrack','floorTrack',v=>v==='true'],['slideStackSide','stackSide',v=>v]])$('#'+id).onchange=e=>mutate(()=>{const d=SLIDES[sel.id];(state.open.s ||= {})[sel.id]={panels:d.panels===3?3:2,floorTrack:d.floorTrack??d.panels!==3,stackSide:d.stackSide||'left',...(state.open.s[sel.id]||{}),[key]:parse(e.target.value)};});}
  if (sel.kind === 'door'){
    const material=$('#oMaterial');if(material)material.onclick=()=>window.FurnishMaterialUI?.open({kind:'door',id:FurnishStyles.doorKey(PLAN,sel.id)});
    const snapshot=d=>({h:[...d.h],c:[...d.c],o:[...d.o],...(d.doorType?{doorType:d.doorType}:{}),...(d.hingeAngles?{hingeAngles:[...d.hingeAngles]}:{})});
    const type=$('#oType');if(type)type.onchange=e=>upd(o=>{const next={...snapshot(DOORS[sel.id]),doorType:e.target.value};if(next.hingeAngles)next.hingeAngles=Array.from({length:next.doorType==='double'?2:1},(_,i)=>next.hingeAngles[i]??FurnishDraft.doorHingeRules.default);o[sel.id]=next;});
    for(const [leaf] of FurnishGeometry.doorLeaves(DOORS[sel.id]).entries()){const input=$(`[data-opening-angle="${leaf}"]`);if(!input)continue;input.onchange=()=>{const d=DOORS[sel.id],r=FurnishDraft.doorHingeRules,value=Number(input.value);if(!input.value.trim()||!Number.isFinite(value)||value<r.min||value>r.max){toast('门扇最大开启角度须为1–180°');input.value=FurnishGeometry.doorHingeAngle(FurnishGeometry.doorLeaves(d)[leaf]);return;}upd(o=>{const next=snapshot(d);next.hingeAngles=FurnishGeometry.doorLeaves(d).map(FurnishGeometry.doorHingeAngle);next.hingeAngles[leaf]=value;FurnishDraft.validateDoorHinges(next);o[sel.id]=next;});};}

    const swing=$('#oSwing');if(swing)swing.onchange=e=>{const d=DOORS[sel.id],inward=d.entryDirection||d._base?.o||d.o,isInward=d.o[0]*inward[0]+d.o[1]*inward[1]>0;if(isInward!==(e.target.value==='inward'))$('#oFlip').onclick();};
    $('#oFlip').onclick = () => upd(o => { const d = DOORS[sel.id];
      const [x0,y0,x1,y1] = d.rect, h = [...d.h];
      // Switching inward/outward also moves the hinge to the opposite wall face.
      const normal = Math.abs(d.c[0]) > .5 ? 1 : 0;
      h[normal] = normal === 1 ? y0+y1-h[1] : x0+x1-h[0];
      o[sel.id] = {...snapshot(d),h, o:[-d.o[0], -d.o[1]]}; });
    $('#oHinge').onclick = () => upd(o => { const d = DOORS[sel.id], [x0,y0,x1,y1] = d.rect;
      const long = (x1-x0) >= (y1-y0);
      const nh = long ? [d.h[0] === x0 ? x1 : x0, d.h[1]] : [d.h[0], d.h[1] === y0 ? y1 : y0];
      o[sel.id] = {...snapshot(d),h:nh, c:[-d.c[0], -d.c[1]]}; });
    $('#oReset').onclick = () => upd(o => { delete o[sel.id]; });
  }
  $('#oback').onclick = () => select(null);
}
function winPanel(i){
 const w=WINS[i],width=Math.round(Math.max(w.rect[2]-w.rect[0],w.rect[3]-w.rect[1])),height=Math.round(((w.head??2.4)-w.sill)*1000);
 return `${propertyObjectHeader(tr('窗户','Window'),w.name?nm(w.name):tr('窗户','Window'))}<section><h3>${tr('窗扇与尺寸','Panels and dimensions')}</h3>${propertyMetrics([['窗宽',width,'mm']])}<div class="form"><label>窗扇形式<select id="wPanels"><option value="0" ${w.panels!==3?'selected':''}>普通固定窗</option><option value="3" ${w.panels===3?'selected':''}>三联动推拉窗</option></select></label><label>叠合侧<select id="wStackSide"><option value="left" ${w.stackSide!=='right'?'selected':''}>左侧</option><option value="right" ${w.stackSide==='right'?'selected':''}>右侧</option></select></label><label>窗台高 (mm)<input type="number" id="wSill" min="0" max="2400" step="1" value="${Math.round(w.sill*1000)}"></label><label>窗高 (mm)<input type="number" id="wHeight" min="100" max="2800" step="1" value="${height}"></label><label>窗顶离地 (mm)<input type="number" id="wHead" max="2800" step="1" value="${Math.round((w.head??2.4)*1000)}"></label></div><p>窗户高度 = 窗顶高 − 窗台高，两项自动联动；修改窗台高时保持窗户高度。</p><p>内置布局窗宽按预设图纸定义；导入自定义户型可编辑窗宽。</p><p id="wError" role="alert"></p><div class="actions"><button class="btn primary" id="wApply">应用尺寸</button><button class="btn" id="wReset">重置</button><button class="btn" id="wback">返回总览</button></div></section>`;
}
function linkWindowHeightInputs(sill,height,head){
    const number=input=>input.value.trim()!==''&&Number.isFinite(Number(input.value))?Number(input.value):null;
    for(const input of [sill,height,head]){const previous=input.oninput;input.oninput=()=>{
      const a=number(sill),b=number(input===head?head:height),target=input===head?height:head;
      target.value=a===null||b===null?'':String(Math.round((input===head?b-a:a+b)*1000)/1000);
      previous?.();
    };}
  }

function bindWinPanel(i){
  linkWindowHeightInputs($('#wSill'),$('#wHeight'),$('#wHead'));
 $('#wApply').onclick=()=>{const sill=Number($('#wSill').value)/1000,height=Number($('#wHeight').value)/1000;if(['wSill','wHeight','wHead'].some(id=>!$('#'+id).value.trim())||!Number.isFinite(sill)||!Number.isFinite(height)||sill<0||sill>2.4||height<.1||sill+height>2.8){$('#wError').textContent='窗高至少100 mm，窗顶不得超过2800 mm';return;}mutate(()=>{state.open.w??={};state.open.w[i]={sill,head:sill+height,panels:Number($('#wPanels').value),stackSide:$('#wStackSide').value};});};
 $('#wReset').onclick=()=>mutate(()=>{if(state.open.w)delete state.open.w[i];});$('#wback').onclick=()=>select(null);
}
