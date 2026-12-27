/* Guided design workflow, wall clearances and portable presentation reports. */
(function(){
 'use strict';
 const D=FurnishDesign,P=FurnishProject,clone=v=>JSON.parse(JSON.stringify(v));
 const sides={left:['左侧','Left'],right:['右侧','Right'],top:['上侧','Top'],bottom:['下侧','Bottom']};
 const useName=id=>tr(...D.uses[id]);
 function caseDesign(planId,caseId){return store.designs.find(d=>d.editable===true&&d.planId===planId&&d.id===caseId);}
 function recovery(caseId=D.activeDesign(store,PLAN.id)?.id){
  const planId=PLAN.id,design=caseId&&caseDesign(planId,caseId),active=D.activeDesign(store,planId);
  if(caseId&&!design)return toast(tr('方案不存在','Design not found'));
  const entries=hist.filter(h=>h.planId===planId&&(h.caseId??null)===(caseId??null));
  const title=design?.name??tr('户型旧历史','Unassigned plan history');
  openDialog({title:title+' · '+tr('版本历史','Version history'),wide:true,body:`
   <p>${design?tr('恢复只会替换此方案的布置。','Restoring replaces the layout of this design only.'):tr('这些旧快照没有方案归属，可以预览或导出。','These snapshots have no design association. Preview or export them.')}</p>
   ${historySaveErr?`<p class="project-error">${tr('最近的快照尚未写入本机存储。','The latest snapshot could not be saved locally.')}</p>`:''}
   <div class="actions">${design||!active?`<button class="btn primary" id="recovery-create">${tr('保留当前版本','Keep current version')}</button>`:''}${design&&hist.some(h=>h.planId===planId&&!h.caseId)?`<button class="btn" id="recovery-unassigned">${tr('查看户型旧快照','View unassigned snapshots')}</button>`:''}</div>
   <p id="recovery-message" class="project-error" role="alert"></p>
   <div id="recovery-versions" style="display:grid;gap:10px;margin-top:14px"></div>`,
   actions:[{label:tr('关闭','Close')}],onOpen:()=>{
    const host=$('#recovery-versions'),status=$('#recovery-message'),create=$('#recovery-create'),legacy=$('#recovery-unassigned');
    function draw(disk=[]){
     if(!host.isConnected)return;
     const rows=[...entries.map(h=>({ts:h.ts,reason:h.reason,entry:h})),...disk.map(v=>({...v,reason:tr('正式保存版本','Saved version')}))].sort((a,b)=>b.ts-a.ts);
     host.innerHTML=rows.map((h,index)=>`<button class="btn" data-recovery-preview="${index}" style="text-align:left;white-space:normal">${esc(new Date(h.ts).toLocaleString())} · ${esc(h.reason||'历史快照')}</button>`).join('')||`<p>${tr('暂无版本','No versions yet')}</p>`;
     host.querySelectorAll('button').forEach(button=>button.onclick=async()=>{
      const row=rows[Number(button.dataset.recoveryPreview)];button.disabled=true;
      try{
       const h=row.entry??await window.FurnishRepository.caseHistory(planId,caseId,row.id);
       if(host.isConnected)previewRecovery(h);
      }catch(error){if(host.isConnected)status.textContent=error.message;}
      finally{button.disabled=false;}
     });
    }
    draw();
    if(design&&window.FurnishRepository?.caseHistory){
     window.FurnishRepository.caseHistory(planId,caseId).then(draw,error=>{if(host.isConnected)status.textContent=error.message;});
    }
    if(legacy)legacy.onclick=()=>recovery(null);
    if(create)create.onclick=async()=>{
     create.disabled=true;
     try{
      const target=caseId&&caseDesign(planId,caseId);
      if(PLAN.id!==planId||caseId&&!target)throw Error(tr('方案已变化，请重新打开版本历史。','The design changed. Reopen version history.'));
      const current=!target||D.activeDesign(store,planId)?.id===caseId?state:target.work;
      if(target&&window.FurnishRepository?.saveCaseVersion)await window.FurnishRepository.saveCaseVersion(planId,caseId);
      else {
       await snapshot(true,current,'手动保留',planId,{caseId:caseId??null});
       if(historySaveErr)throw Error(tr('本机快照保存失败','The local snapshot could not be saved'));
      }
      if(host.isConnected)recovery(caseId);
     }catch(error){if(host.isConnected)status.textContent=error.message;}
     finally{create.disabled=false;}
    };
   }});
 }
 function previewRecovery(value){
  const active=D.activeDesign(store,PLAN.id);
  const h=typeof value==='number'?hist.find(h=>h.ts===value&&h.planId===PLAN.id&&h.caseId===active?.id):value;
  if(!h||h.planId!==PLAN.id)return;
  const design=h.caseId&&caseDesign(h.planId,h.caseId);
  if(h.caseId&&!design)return toast(tr('方案不存在','Design not found'));
  const current=design&&design.id!==active?.id?design.work:state;
  let next,plan;
  try{
   next=fixWork(P.validateWork(h.data),PLAN);
   if(current.architecture)next.architecture=P.protectOriginal(current.architecture,next.architecture);
   P.validatePlanWork(PLAN,next);plan=P.effectivePlan(PLAN,next);
  }catch(error){return toast(error.message);}
  const furniture=next.furniture.map(f=>`<polygon points="${P.polygon(f).map(p=>p.join(',')).join(' ')}" fill="${/^#[0-9a-f]{3,8}$/i.test(f.color)?f.color:'#d3bd9b'}" stroke="#685c4f" stroke-width="15"/>`).join('');
  const preview=planThumb(plan).replace('</svg>',furniture+'</svg>').replace('<svg ','<svg class="project-thumb" ');
  const actions=[{label:tr('取消','Cancel')},{label:tr('导出此版本','Export version'),fn:()=>{
   try{
    if(PLAN.id!==h.planId)throw Error(tr('户型已变化','Floor plan changed'));
    const packed=P.pack({planId:h.planId,name:PLAN.name,current:clone(next),designs:[],catalog:clone(store.custom||[])});
    P.previewPlan(P.unpack(packed),PLANS);
    download('恢复点-'+h.ts+'.furnish.json',new Blob([JSON.stringify(packed,null,2)],{type:'application/json'}));
   }catch(error){$('#recovery-error').textContent=error.message;}
   return false;
  }}];
  if(design||!active)actions.push({label:design?tr('恢复此方案','Restore this design'):tr('恢复当前布置','Restore current layout'),cls:'primary',fn:()=>{
   try{
    if(PLAN.id!==h.planId||repositoryBooting||storageWiping)throw Error(tr('户型已变化','Floor plan changed'));
    const target=h.caseId&&caseDesign(h.planId,h.caseId),selected=D.activeDesign(store,h.planId);
    if(h.caseId&&!target||!h.caseId&&selected)throw Error(tr('方案已变化，请重新打开版本历史。','The design changed. Reopen version history.'));
    const onCanvas=!target||target.id===selected?.id,previous=onCanvas?state:target.work,restored=clone(next);
    if(previous.architecture)restored.architecture=P.protectOriginal(previous.architecture,restored.architecture);
    P.validatePlanWork(PLAN,restored);
    snapshot(true,previous,'恢复版本前',h.planId,{caseId:h.caseId??null});
    if(onCanvas){const before=snap();state=restored;ui.sel=null;commit(before);renderAll({replan:true});}
    else {
     store.designs=store.designs.map(d=>d===target?{...d,ts:Date.now(),work:restored}:d);
     save({syncCanvas:false});renderDesigns();
    }
    toast(tr('已恢复此版本','Version restored'));
    return true;
   }catch(error){$('#recovery-error').textContent=error.message;return false;}
  }});
  openDialog({title:tr('预览历史版本','Preview version'),wide:true,body:`<p>${esc(new Date(h.ts).toLocaleString())} · ${esc(h.reason||'历史版本')}</p><p>${current.furniture.length} → ${next.furniture.length} ${tr('件家具','items')}</p>${preview}<p id="recovery-error" class="project-error" role="alert"></p>`,actions});
 }
 function saveDesignAction(action,options){
  const old=store.designs.find(d=>d.id===options.id&&d.planId===PLAN.id);
  const source={designs:store.designs,activeDesigns:{...store.activeDesigns}};
  if(action==='create'&&options.editable===true)D.preserveCurrentDesign(source,PLAN.id,fixWork(clone(state),PLAN));
  const next=D.manageDesign(source.designs,PLAN.id,action,options);
  if(old&&['update','delete'].includes(action))snapshot(true,old.work,(action==='update'?'更新记录前：':'删除记录前：')+old.name,PLAN.id,{caseId:old.editable===true?old.id:null});
  const active=D.activeDesign(store,PLAN.id);
  if(action==='create'&&options.editable===true){snapshot(true,state,'新建设计方案前');save();}
  store.designs=next;
  if(action==='create'&&options.editable===true){(store.activeDesigns||={})[PLAN.id]=next.at(-1).id;state=clone(next.at(-1).work);undoStack.length=redoStack.length=0;}
  if(active?.id===options.id){
   if(action==='delete')delete store.activeDesigns[PLAN.id];
   else if(action==='rename'&&options.note!==undefined)mutate(()=>state.designNote=options.note);
  }
  save();renderAll();renderDesigns();toast(tr('方案与历史已保存','Designs and history saved'));
 }

 function editDesign(action,id,editable=false){if(action==='duplicate')editable=true;const d=store.designs.find(d=>d.id===id&&d.planId===PLAN.id);if(action!=='create'&&!d)return;
  const local=store.designs.filter(d=>d.planId===PLAN.id);
  const taken=name=>local.some(d=>d.name.trim()===name);
  let name=d?.name;
  if(action==='create'&&editable){
   const base=tr('新方案','New design');
   name=base;
   for(let suffix=2;taken(name);suffix++)name=`${base} (${suffix})`;
  }else if(action==='create'){
   const prefix=tr('历史记录','History');
   let number=local.filter(d=>d.editable!==true).length+1;
   do{name=`${prefix} ${number++}`;}while(taken(name));
  }
  if(action==='duplicate'){const base=name.slice(0,65);let n=1;do{name=base+' · 副本 '+n++;}while(taken(name));}
  const labels={create:editable?['新建设计方案','New design']:['保存历史记录','Save history record'],rename:['编辑名称与备注','Edit name & notes'],update:['用当前布置更新方案','Update with current work'],duplicate:['复制为设计方案','Copy as design'],delete:['删除命名方案','Delete design']};
  openDialog({title:tr(...labels[action]),body:action==='delete'?`<p>${tr('删除','Delete')}「${esc(d.name)}」？${tr('当前画布布置会保留，备份文件中的方案不受影响。','The current canvas and exported backups are retained.')}</p>`:`${action==='update'?`<p class="project-note">${tr('将覆盖此方案的墙体、家具、材料、预算和三维展示设置。当前画布不会改变。','Replace this saved design with the current walls, furniture, materials, costs and 3D settings.')}</p>`:''}<div class="project-grid"><label>${tr('方案名称','Name')}<input id="design-name" maxlength="80" value="${esc(name)}"></label><label>${tr('备注','Notes')}<textarea id="design-note" maxlength="500" rows="3">${esc((action==='create'||action==='update'?state:d.work).designNote||'')}</textarea></label></div><p id="design-error" class="project-error" role="alert"></p>`,actions:[{label:tr('取消','Cancel')},{label:action==='delete'?tr('确认删除','Delete'):tr('保存','Save'),cls:action==='delete'?'danger':'primary',fn:()=>{try{saveDesignAction(action,{id,editable,name:$('#design-name')?.value,work:editable?fixWork(clone(action==='duplicate'?d.work:state),PLAN):clone(state),note:$('#design-note')?.value});return true;}catch(e){const target=$('#design-error');if(target)target.textContent=e.message;else toast(e.message);return false;}}}]});
 }
 const designTabs=['designs','history'];
 let designManagerTab='designs';
 function confirmDesignDeletion(planId,tab,records,scrollTop){
  const editable=tab==='designs';
  const count=records.length;
  const scope=editable?tr(`${count} 个设计方案`,`${count} designs`):tr(`${count} 条历史记录`,`${count} history records`);
  openDialog({title:editable?tr('批量删除设计方案','Delete designs'):tr('批量删除历史记录','Delete history records'),body:`
   <p>${tr(`将删除以下 ${scope}。删除后无法通过撤销恢复。`,`Delete the following ${scope}? This action cannot be undone.`)}</p>
   ${records.includes(D.activeDesign(store,planId))?`<p>${tr('所选包含当前方案。确认后，当前画布将作为「当前布置」保留。','The selection includes the active design. The canvas will be kept as the current layout.')}</p>`:''}
   <ul class="design-manager-removals">${records.map(d=>`<li>${esc(d.name)}</li>`).join('')}</ul>
   <p id="design-manager-error" class="project-error" role="alert"></p>`,actions:[
   {label:tr('取消','Cancel'),fn:()=>{
    designs({tab,selection:records,scrollTop});
    $('#design-manager-panel-'+tab+' [data-delete-selected]')?.focus();
    return false;
   }},
   {label:tr('确认删除','Confirm deletion'),cls:'danger',fn:()=>{
    try{
     if(PLAN.id!==planId||repositoryBooting||storageWiping)throw Error(tr('方案列表已变化，请重新打开方案管理。','The design list changed. Reopen designs and history.'));
     Object.assign(store,D.deleteDesignRecords(store,planId,records,editable));
    }catch(e){$('#design-manager-error').textContent=e.message;return false;}
    save();renderDesigns();designs({tab,scrollTop});
    toast(tr(`已删除 ${scope}`,`Deleted ${scope}`));
    return false;
   }}]});
  $('#dlgBody').scrollTop=0;
 }

 function designs({tab=designManagerTab,selection=[],scrollTop=0}={}){
  const planId=PLAN.id,rows=store.designs.filter(d=>d.planId===planId);
  const entries={designs:editableDesignRows(),history:rows.filter(d=>d.editable!==true)};
  const names={designs:tr('设计方案','Designs'),history:tr('户型旧历史','Unassigned history')};
  const group=(key)=>entries[key].map((d,index)=>{
   const editable=key==='designs';
   const title=`<label class="design-manager-check"><input type="checkbox" data-design-select-index="${index}" ${selection.includes(d)?'checked':''}>${editable?`<span class="design-number">${designNumber(index)}</span>`:''}<b>${esc(d.name)}</b></label>`;
   const actions=editable?[['load','切换','Switch'],['history','版本历史','Version history'],['rename','名称／备注','Name / notes'],['duplicate','复制为新方案','Copy as design'],['delete','删除','Delete']]:[['load','恢复到当前方案','Restore into current'],['duplicate','复制为设计方案','Copy as design'],['rename','名称／备注','Name / notes'],['delete','删除','Delete']];
   return `<article class="design-record">${title}<p>${d.work.furniture.length} ${tr('件家具','items')} · ${esc(new Date(d.ts).toLocaleString())}<br>${esc(d.work.designNote||'')}</p><div class="actions">${actions.map(([action,zh,en])=>`<button class="btn" data-design-action="${action}" data-design-id="${esc(d.id)}">${tr(zh,en)}</button>`).join('')}</div></article>`;
  }).join('')||`<p>${tr('暂无记录','No records')}</p>`;
  const deleteLabels={designs:tr('删除所选方案','Delete selected designs'),history:tr('删除所选历史','Delete selected history')};
  const tabMarkup=key=>`<button class="btn ${key===tab?'on':''}" id="design-manager-tab-${key}" role="tab" aria-selected="${key===tab}" aria-controls="design-manager-panel-${key}" tabindex="${key===tab?0:-1}">${names[key]}</button>`;
  const panelMarkup=key=>{
   const editable=key==='designs';
   const create=editable?`<button class="btn primary" id="design-create">${tr('新建设计方案','New design')}</button>`:`<button class="btn" id="design-history">${tr('查看版本历史','View version history')}</button>`;
   return `<section class="design-manager-panel" id="design-manager-panel-${key}" role="tabpanel" aria-labelledby="design-manager-tab-${key}" ${key!==tab?'hidden':''}>
    <div class="actions design-manager-tools">${create}${entries[key].length?`
     <label class="design-manager-check"><input type="checkbox" data-select-all>${editable?tr('全选设计方案','Select all designs'):tr('全选历史记录','Select all history records')}</label>
     <button class="btn danger" data-delete-selected disabled>${deleteLabels[key]}</button>`:''}</div>
    <div class="design-manager-list">${group(key)}</div>
   </section>`;
  };
  openDialog({title:tr('方案与历史管理','Designs and history'),wide:true,body:`<div class="design-manager">
   <div class="actions design-manager-tabs" role="tablist" aria-label="${tr('方案与历史','Designs and history')}">${designTabs.map(tabMarkup).join('')}</div>
   ${designTabs.map(panelMarkup).join('')}
  </div>`,actions:[{label:tr('关闭','Close')}],onOpen:()=>{
   $('#design-create').onclick=()=>editDesign('create',undefined,true);$('#design-history').onclick=()=>recovery();
   document.querySelectorAll('#dlgBody [data-design-action]').forEach(b=>b.onclick=()=>{const id=b.dataset.designId,d=rows.find(d=>d.id===id);if(b.dataset.designAction==='load'){closeDialog();if(d?.editable===true)switchDesign(id);else restoreDesignHistory(id);}else if(b.dataset.designAction==='history')recovery(id);else editDesign(b.dataset.designAction,id);});
   const tabs=designTabs.map(key=>$('#design-manager-tab-'+key));
   const panels=designTabs.map(key=>$('#design-manager-panel-'+key));
   const activate=index=>{
    designManagerTab=designTabs[index];
    tabs.forEach((button,i)=>{
     const selected=i===index;
     button.tabIndex=selected?0:-1;
     button.setAttribute('aria-selected',String(selected));
     button.classList.toggle('on',selected);
     panels[i].hidden=!selected;
    });
    tabs[index].focus({preventScroll:true});
   };
   tabs.forEach((button,index)=>{
    button.onclick=()=>activate(index);
    button.onkeydown=e=>{
     if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
     e.preventDefault();e.stopPropagation();
     activate(e.key==='Home'?0:e.key==='End'?tabs.length-1:1-index);
    };
   });
   panels.forEach((panel,i)=>{
    const key=designTabs[i],all=panel.querySelector('[data-select-all]');
    if(!all)return;
    const list=panel.querySelector('.design-manager-list'),remove=panel.querySelector('[data-delete-selected]');
    const checks=[...list.querySelectorAll('[data-design-select-index]')];
    const selected=()=>checks.filter(input=>input.checked);
    const updateSelection=()=>{
     const count=selected().length;
     all.checked=count===checks.length;
     all.indeterminate=count>0&&!all.checked;
     remove.disabled=count===0;
     remove.textContent=count?`${deleteLabels[key]} (${count})`:deleteLabels[key];
    };
    all.onchange=()=>{checks.forEach(input=>input.checked=all.checked);updateSelection();};
    checks.forEach(input=>input.onchange=updateSelection);
    remove.onclick=()=>{
     const records=selected().map(input=>entries[key][Number(input.dataset.designSelectIndex)]);
     if(records.length)confirmDesignDeletion(planId,key,records,list.scrollTop);
    };
    updateSelection();
   });
  }});
  designManagerTab=tab;
  $('#design-manager-tab-'+tab).focus({preventScroll:true});
  $('#design-manager-panel-'+tab+' .design-manager-list').scrollTop=scrollTop;
 }

 function placementPanel(f,{shownIssues=[]}={}){const plan=P.effectivePlan(PLAN,state),gaps=D.wallGaps(plan,f),issues=P.spaceCheck(plan,state.furniture,{focusId:f.id,scanPassages:false}).filter(v=>!shownIssues.some(shown=>shown.id===v.id&&shown.kind===v.kind&&shown.message===v.message));
  return `<section class="property-group"><h3>${tr('尺寸调整基准','Resize anchor')}</h3><div class="form"><label class="full">${tr('固定位置','Fixed position')}<select id="resizeAnchor" ${furnitureLocked(f)?'disabled':''}>${Object.entries(D.resizeAnchorChoices(f)).map(([id,label])=>`<option value="${id}" ${id===(f.resizeAnchor||'center')?'selected':''}>${tr(...label)}</option>`).join('')}</select></label></div><p class="muted">${FurnishCabinet.supported(f)&&!f.kitchen?tr('柜体左／右端随旋转和镜像；旧左／右／上下基准仍按原图外包框。拖动尺寸手柄时固定手柄对侧。','Cabinet ends follow rotation and mirroring. Legacy edges use plan bounds. Dragging fixes the opposite edge.'):tr('改宽／深时保持所选占地边缘位置；旋转家具以平面外包框为准。','Resizing preserves the selected footprint edge; rotated items use their plan bounds.')}</p></section><section class="property-group"><h3>${shownIssues.length?tr('其他布置检查','Other placement checks'):tr('布置检查','Placement check')}</h3><div id="fit-feedback" role="status">${issues.length?issues.map(v=>`<p class="${v.pending?'project-note':'project-error'}">${esc(v.message)}${v.kind==='overlap'?' · '+esc(v.name):''}</p>`).join(''):`<p class="muted">${shownIssues.length?tr('其余占地与开启检查未发现问题；安装结果见上方。','No other footprint or opening issues; installation results are shown above.'):tr('本轮占地与开启空间检查未发现问题。','No footprint or opening-space issues found.')}</p>`}</div><button class="btn" id="fit-check">${tr('打开全案空间检查','Check entire design')}</button><details class="wall-distance-panel property-fold" data-property-fold="wall-distance"><summary>${tr('精准距墙 · 墙面／窗边','Wall clearance · walls / windows')}</summary><p class="measurement-basis">${tr('占地外沿 → 墙面／窗边 · 按原户型 X/Y 方向；图纸旋转不改变此处方向','Footprint edge → wall/window · original plan X/Y axes, unchanged by drawing rotation')}</p><p class="muted">${tr('从家具旋转后的外边缘量至对应墙面；输入 0 可贴墙。','Measured from the rotated footprint edge to the wall. Enter 0 to touch the wall.')}</p><div class="form">${Object.entries(sides).map(([id,label])=>`<label>${tr('原图','Plan')} ${tr(...label)} mm<input type="number" data-wall-gap="${id}" aria-label="${tr(...label)}距墙 mm" value="${gaps[id]?Math.round(gaps[id].gap):''}" placeholder="${tr('无对应墙面','No wall')}" min="0" max="20000" step="1" ${furnitureLocked(f)||!gaps[id]?'disabled':''}></label>`).join('')}</div><p id="placement-error" class="project-error" role="alert"></p></details></section>`;
 }
 function groupPlacementPanel(items){
  const issues=P.spaceCheck(P.effectivePlan(PLAN,state),state.furniture,{focusIds:items.map(f=>f.id),scanPassages:false,maxIssues:7}),locked=items.filter(f=>furnitureLocked(f)).length;
  return `<button class="btn" id="selection-product-details">编辑选中家具采购资料</button><h3>${tr('整组布置检查','Group placement check')}</h3><div id="group-fit-feedback" role="status">${issues.length?issues.slice(0,6).map(v=>`<p class="${v.pending?'project-note':'project-error'}">${esc(v.name)} · ${esc(v.message)}</p>`).join('')+(issues.length>6?`<p class="muted">${tr('还有其他问题，请打开全案检查。','More issues found; open the full check.')}</p>`:''):`<p class="muted">${tr('选中项本轮占地与开启空间检查未发现问题。','No footprint or opening-space issues found for the selected items.')}</p>`}</div><button class="btn" data-act="spaceCheck">${tr('打开全案空间检查','Check entire design')}</button><p class="muted note">${tr('统一尺寸和恢复默认尺寸沿用每件家具的尺寸调整基准。','Match size and reset size preserve each item’s resize anchor.')}${locked?' '+tr(`${locked} 件已锁定，几何调整将跳过。`,`${locked} locked items will be skipped for geometry changes.`):''}</p>`;
 }
 function clearPlacementGuide(){$('#gPlacement')?.remove();}
 function placementGuide(f,dir){
  clearPlacementGuide();const gap=D.wallGaps(P.effectivePlan(PLAN,state),f)[dir];if(!gap)return;const box=D.bounds(f),axis=gap.axis,other=1-axis,across=(Math.max(box[other],gap.wall[other])+Math.min(box[other+2],gap.wall[other+2]))/2;
  const start=[0,0],end=[0,0];start[other]=end[other]=across;start[axis]=gap.edge;end[axis]=box[gap.sign===1?axis:axis+2];
  const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id='gPlacement';g.setAttribute('pointer-events','none');const size=13/view.s;
  g.innerHTML=`<line x1="${gap.wall[0]}" y1="${gap.wall[1]}" x2="${axis?gap.wall[2]:gap.wall[0]}" y2="${axis?gap.wall[1]:gap.wall[3]}" stroke="#ef5a24" stroke-width="3" vector-effect="non-scaling-stroke"/><line x1="${start[0]}" y1="${start[1]}" x2="${end[0]}" y2="${end[1]}" stroke="#ef5a24" stroke-width="2" vector-effect="non-scaling-stroke"/><text x="${(start[0]+end[0])/2}" y="${(start[1]+end[1])/2-size*.6}" font-size="${size}" text-anchor="middle" fill="#d64d19" stroke="${PAL.paper}" stroke-width="${size*.25}" paint-order="stroke">${Math.round(gap.gap)} mm</text>`;
  // Highlight the same wall face used by the numeric clearance.
  const wallLine=g.firstElementChild;if(axis===0){wallLine.setAttribute('x1',gap.edge);wallLine.setAttribute('x2',gap.edge);}else{wallLine.setAttribute('y1',gap.edge);wallLine.setAttribute('y2',gap.edge);}svg.append(g);
 }
 function bindPlacement(f){$('#resizeAnchor').onchange=e=>mutate(()=>getF(f.id).resizeAnchor=e.target.value);$('#fit-check').onclick=()=>{FurnishWorkspace.open('space');$('#space-run').click();};for(const id of ['fH','fX','fY','fR']){const field=$('#'+id);if(field)field.disabled=!!furnitureLocked(f);}document.querySelectorAll('#panel [data-wall-gap]').forEach(input=>{input.onfocus=()=>placementGuide(getF(f.id),input.dataset.wallGap);input.onblur=clearPlacementGuide;input.onchange=()=>{try{if(!input.value.trim())throw Error('请输入距墙尺寸');const next=D.placeAtGap(P.effectivePlan(PLAN,state),getF(f.id),input.dataset.wallGap,Number(input.value));mutate(()=>Object.assign(getF(f.id),{cx:next.cx,cy:next.cy}));}catch(e){$('#placement-error').textContent=e.message;}};});}
 function options(room,setting){const use=D.inferUse(room,setting);return Object.entries(D.uses).filter(([id])=>room.counted===false?id==='bay':id!=='bay').map(([id,n])=>`<option value="${id}" ${id===use?'selected':''}>${tr(...n)}</option>`).join('');}
 const deliveryTools=$('#fileMenu'),deliveryToolsHome=$('#delivery-tools-home');
 const flow=$('#project-flow'),stageActions=$('#project-stage-actions'),projectHome=$('#project-home');
 const homeActions=$('#project-home-actions'),currentProject=$('#project-home-current'),homeLibrary=$('#project-home-library'),projectIdentity=$('#project-identity');
 const preparationSteps=[
  ['source',tr('新建项目','New project')],['drawing',tr('导入图纸','Import drawing')],
  ['height',tr('层高设定','Ceiling height')],['changes',tr('拆改方案','Structure changes')],
  ['compare',tr('拆改对比','Compare changes')],['survey',tr('定义门窗','Define doors and windows')],
  ['rooms',tr('房间用途','Room uses')]
 ];
 const preparationLabels=Object.fromEntries(preparationSteps);
 const reviewKinds={survey:'opening',rooms:'room'};
 const app=$('.app');
 function syncStageAction(){
  const stage=flow.querySelector('[aria-current="step"]')?.dataset.projectStage;
  const workspace=$('#dlg.stage-workspace:not([hidden])');
  const action=workspace?workspace.dataset.workspaceAction
   :stage==='delivery'&&$('#delivery-workspace:not([hidden])')?'delivery-draw'
   :stage==='design'&&!$('aside.right').inert&&$('#panel [data-space-filter]')?'design-space':null;
  window.FurnishTaskNavigation?.sync(action);
  for(const button of stageActions.querySelectorAll('[data-project-action]')){
   if(button.dataset.projectAction===action)button.setAttribute('aria-current','page');
   else button.removeAttribute('aria-current');
  }
 }
 let flowPlan='',flowCase,flowStore,activeStage='',surveyPanel,preparationPanel,queuedPanel,reviewEditing=false;
 function resumeProjectFlow(){
  preparationPanel?.close();surveyPanel?.close();
  activeStage='';renderProjectFlow();
 }
 function showStage(stage){
  if(switching||window.View3D?.walking()||window.FurnishTaskNavigation?.canLeaveDraft()===false)return;
  const progress=P.projectPreparation(PLAN,state);
  const preparing=Object.hasOwn(preparationLabels,stage);
  if(reviewEditing||preparing&&!preparationStepAvailable(stage,progress))return;
  if(app.classList.contains('editing-floorplan')){
   if(!preparing&&!progress.ready){
    toast(tr('请先完成「'+preparationLabels[progress.next]+'」','Complete '+preparationLabels[progress.next]+' first'));
    return;
   }
   FurnishEditor.switchPreparationStep(stage);
   return;
  }
  if($('#dlg.stage-workspace:not([hidden])'))closeDialog({returnToPrevious:false});
  if(!$('#dlg').hidden)return;
  if(!preparing&&!progress.ready)toast(tr('请先完成「'+preparationLabels[progress.next]+'」','Complete '+preparationLabels[progress.next]+' first'));
  preparationPanel?.close();surveyPanel?.close();
  activeStage=(stage==='design'||stage==='delivery')&&!progress.ready?progress.next:stage;
  renderProjectFlow();
 }
 function preparationStepAvailable(step,progress){
  if(step==='source')return true;
  if(app.hasAttribute('data-preparation-draft'))return step==='drawing';
  if(step==='survey'&&progress.required&&!progress.done.compare)return false;
  return progress.done.drawing;
 }
 function preparationNext(step){
  const progress=P.projectPreparation(PLAN,state),index=preparationSteps.findIndex(([id])=>id===step);
  return !progress.ready&&progress.next&&preparationSteps.findIndex(([id])=>id===progress.next)<=index
   ?progress.next:preparationSteps[index+1]?.[0]||'design';
 }
 function usePreparationCanvas(){
  if(is3D())$('[data-view="2d"]').click();
  if(ui.planMode!=='furniture')FurnishElectricalUI.setMode('furniture');
  if($('#layer-sidebar')?.hidden===false)FurnishObservationLayers.close();
  if(ui.tool!=='select')setTool('select');
 }
 function preparationOverlay(){
  const layer=document.createElementNS(svg.namespaceURI,'g');
  layer.id='gPreparation';
  layer.setAttribute('transform',`rotate(${drawingRotation()})`);
  $('#gOpen').after(layer);
  return layer;
 }
 async function openPreparationEditor(step){
  if(is3D())await setView('2d');
  if(app.dataset.preparationStep!==step||app.classList.contains('canvas-inspector'))return;
  usePreparationCanvas();
  FurnishEditor.open(false,{preparation:step,onClose:({advance,target,step:editedStep})=>{
   if(target==='survey'&&!preparationStepAvailable(target,P.projectPreparation(PLAN,state)))target='compare';
   showStage(target||(advance?preparationNext(editedStep):'source'));
  }});
 }
 function openPreparationPanel(step){
  if(state.architecture&&['drawing','height','changes','survey','rooms'].includes(step))return void openPreparationEditor(step);
  usePreparationCanvas();
  if(reviewKinds[step]){
   openSurveyReview(undefined,step);
   fitView();
   return;
  }
  const host=document.createElement('section');
  host.className='survey-inspector preparation-inspector';
  host.innerHTML=`<header><h3>${preparationLabels[step]}</h3></header><div data-preparation-content></div><p class="project-error" role="alert"></p><div class="preparation-panel-actions"></div>`;
  const unmount=FurnishEditor.mountInspector(host);
  if(!unmount)return;
  app.classList.add('survey-reviewing');
  const content=host.querySelector('[data-preparation-content]'),actions=host.querySelector('.preparation-panel-actions');
  const button=(label,activate,primary=false)=>{
   const el=document.createElement('button');
   el.type='button';el.className='btn'+(primary?' primary':'');el.textContent=label;el.onclick=activate;actions.append(el);
   return el;
  };
  const layer=step==='compare'?preparationOverlay():null;
  const close=()=>{preparationPanel=null;layer?.remove();app.removeAttribute('data-preparation-comparison');app.classList.remove('survey-reviewing');unmount();syncPaneBtns();};
  const edit=()=>{close();FurnishEditor.open(false,{preparation:step,onClose:renderProjectFlow,
   onSaved:({phase,locked})=>{if(step==='changes'&&phase==='design'&&!locked)showStage('compare');}});};
  const next=()=>showStage(preparationNext(step));
  let refresh=()=>{};
  preparationPanel={step,close,refresh:()=>refresh()};
  if(step==='drawing'){
   content.innerHTML=`<p>${tr('图纸已载入。可以在画布编辑墙线、校准比例或核对图层。','The drawing is loaded. Edit walls, calibrate the scale or review layers on the canvas.')}</p>`;
   if(state.architecture)button(tr('编辑图纸','Edit drawing'),edit);
   button(tr('继续层高设定','Continue to ceiling height'),next,true);
  }else if(step==='height'){
   content.innerHTML=`<form class="project-grid"><label>${tr('层高（mm）','Clear ceiling height (mm)')}<input required type="number" min="1000" max="10000" step="1" value="${P.ceilingHeight(state)}"></label></form><p>${tr('填写从完成地面到天花板的净高。','Enter the clear height from the finished floor to the ceiling.')}</p>`;
   const form=content.querySelector('form');
   const save=button(tr('保存层高并继续','Save height and continue'),()=>form.requestSubmit(),true);
   save.id='project-ceiling-save';
   form.querySelector('input').id='project-ceiling-height';
   form.onsubmit=e=>{
    e.preventDefault();
    try{
     const height=P.ceilingHeight({ceilingHeight:form.querySelector('input').valueAsNumber});
     P.validateBeamCeiling(state,height);
     mutate(()=>state.ceilingHeight=Math.round(height));
     next();
    }catch(error){host.querySelector('[role="alert"]').textContent=error.message;}
   };
  }else if(step==='changes'){
   content.innerHTML=`<p>${esc(state.architecture?.baseline
    ?tr('在画布选择墙段，编辑拆除和新建方案。无需拆改时可直接进入对比。','Select walls on the canvas to edit the proposed changes. Continue to comparison if no work is needed.')
    :tr('先在画布核对原始墙体并锁定承重墙和外墙，再进行拆改。','Verify the original plan and lock bearing and exterior walls before editing changes.'))}</p>`;
   button(state.architecture?.baseline?tr('在画布编辑拆改','Edit changes on canvas'):tr('核对原始结构','Review original structure'),edit,!state.architecture?.baseline);
   if(state.architecture?.baseline)button(tr('继续拆改对比','Compare changes'),next,true);
  }else{
   content.innerHTML=`<div class="preparation-compare-modes" role="group" aria-label="${tr('对比视图','Comparison views')}">${[['original',tr('原始','Original')],['current',tr('当前','Current')],['overlay',tr('叠加','Overlay')]].map(([mode,label])=>`<button type="button" class="btn" data-compare-view="${mode}">${label}</button>`).join('')}</div><p data-compare-count role="status"></p><p class="project-note">${tr('叠加视图用红色虚线标出原有或拆除墙段，绿色标出新增或改动后的墙段。','The overlay shows previous or removed wall segments in dashed red and new or changed segments in green.')}</p>`;
   let mode='overlay',originalStructure,originalDrawing='';
   const confirm=button(tr('确认对比并继续','Confirm comparison and continue'),()=>{
    const {comparison,required}=P.projectPreparation(PLAN,state);
    if(required&&comparison)mutate(()=>state.architecture.preparationComparison=comparison);
    next();
   },true);
   refresh=()=>{
    const a=state.architecture;
    const changes=a?.baseline?P.changes(a.baseline,a.draft):{removed:[],added:[]};
    confirm.disabled=!!a&&!a.baseline;
    app.dataset.preparationComparison=mode;
    if(a?.baseline&&mode==='original'&&originalStructure!==a.baseline){
     originalStructure=a.baseline;
     const base=FurnishDraft.build(a.baseline);
     const rect=([x,y,right,bottom],kind)=>`<rect class="${kind}" x="${x}" y="${y}" width="${right-x}" height="${bottom-y}" />`;
     originalDrawing=base.walls.map(w=>rect(w,'preparation-original-wall')).join('')+
      [...base.doors,...base.slides,...base.wins].map(o=>rect(o.rect,'preparation-original-opening')).join('');
    }
    layer.innerHTML=a?.baseline&&mode==='original'?originalDrawing:'';
    content.querySelector('[data-compare-count]').textContent=a&&!a.baseline
     ?tr('请先在「拆改方案」确认原始结构。','Confirm the original structure in Structure changes first.')
     :changes.removed.length||changes.added.length
     ?tr(`原位置变更 ${changes.removed.length} 段 · 新位置变更 ${changes.added.length} 段`,`${changes.removed.length} previous segments · ${changes.added.length} new segments`)
     :tr('墙体与原始结构一致。','The walls match the original structure.');
    content.querySelectorAll('[data-compare-view]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.compareView===mode)));
   };
   content.onclick=e=>{const target=e.target.closest('[data-compare-view]');if(target){mode=target.dataset.compareView;refresh();}};
   refresh();
  }
  syncPaneBtns();
  fitView();
 }
 async function reviewSurveyItem(item,done,preparation){
  const source={store,work:state,planId:PLAN.id,caseId:D.activeDesign(store,PLAN.id)?.id};
  const isCurrent=()=>store===source.store&&state===source.work&&PLAN.id===source.planId&&D.activeDesign(store,PLAN.id)?.id===source.caseId;
  const viewport={...view};
  let scene;
  const back=()=>{
   if(!isCurrent()||!$('#dlg').hidden)return;
   if(scene&&is3D())View3D.restoreInspectionView(scene);
   else if(!is3D()){Object.assign(view,viewport);applyView();}
   done();
  };
  closeDialog();
  if(item.kind==='beam'){if(!await FurnishWorkspace.reviewBeam(item.id,{onClose:back}))back();}
  else if(item.kind==='opening'){
   if(is3D())scene=await View3D.captureInspectionView();
   if(!isCurrent()||!$('#dlg').hidden)return;
   if(!FurnishEditor.open(false,{reviewOpening:item.id,onClose:back,preparation}))back();
  }
  else {
   if(is3D())scene=await View3D.captureInspectionView();
   if(!isCurrent()||!$('#dlg').hidden)return;
   const opened=state.architecture?FurnishEditor.open(false,{focusRoom:item.id,onClose:back,preparation}):editSurveyRoom(item.id,back);
   if(!opened)back();
  }
 }
 function surveyLabel(plan,work,item){
  if(item.kind==='room')return nm(item.name);
  const draft=work.architecture?.draft,opening=draft?.openings.find(o=>o.id===item.id);
  if(opening?.name)return nm(opening.name);
  const wall=opening&&draft.walls.find(w=>w.id===opening.wall),beam=item.kind==='beam'&&plan.beams?.find(b=>b.id===item.id);
  const at=wall?wall.a.map((v,i)=>(v+(wall.b[i]-v)*opening.t)*draft.scale):beam?beam.poly.reduce((sum,p)=>sum.map((v,i)=>v+p[i]/beam.poly.length),[0,0]):null;
  const kind=beam?tr('梁','Beam'):opening?.bay?tr('飘窗','Bay window'):opening?.kind==='window'?tr('窗','Window'):tr('门','Door');
  const peers=beam?draft.beams:opening?draft.openings.filter(o=>o.kind===opening.kind&&!!o.bay===!!opening.bay):[];
  const number=peers.findIndex(o=>o.id===item.id)+1;
  if(!at)return nm(item.name);
  let room=null,distance=wall?wall.thickness/2+(opening.bay?.depth||0)+450:450;
  for(const r of plan.rooms){
   if(r.counted===false)continue;
   if(inPoly(...at,r.poly)){room=r;break;}
   for(const ring of r.rings||[r.poly])for(const [i,p] of ring.entries()){
    const {point}=FurnishZoneGeometry.projectSegment(at,p,ring[(i+1)%ring.length]);
    const next=Math.hypot(at[0]-point[0],at[1]-point[1]);
    if(next<distance){distance=next;room=r;}
   }
  }
  return [room&&nm(work.rooms?.[room.id]?.name||room.name),kind,number||null].filter(Boolean).join(' ');
 }
 function surveyDetail(item){
  if(item.kind==='beam')return tr('模型示意 · 待录入实测梁底和梁顶','Model estimate · record measured heights');
  if(item.kind==='room')return tr('待设房间用途','Room use unassigned');
  const note=item.reason==='window-height'?tr('导入候选 · 待复尺窗台和窗顶','Imported candidate · verify sill and head'):tr('断口推导 · 待确认洞口和开启方向','Inferred from a gap · verify opening and swing');
  return item.locked?note+' · '+tr('已锁定','Locked'):note;
 }
 function openSurveyReview(resume,step){
  if(surveyPanel){surveyPanel.element.querySelector('h3').focus({preventScroll:true});return;}
  const source={store,planId:PLAN.id,caseId:D.activeDesign(store,PLAN.id)?.id};
  const isCurrent=()=>store===source.store&&PLAN.id===source.planId&&D.activeDesign(store,PLAN.id)?.id===source.caseId;
  const originFocus=document.activeElement,element=document.createElement('section'),app=$('.app');
  element.className='survey-inspector';
  element.setAttribute('aria-labelledby','survey-review-title');
  element.innerHTML=`<header><h3 id="survey-review-title" tabindex="-1">${step?preparationLabels[step]:tr('现状复核','Survey review')}</h3><button class="btn" id="survey-review-close" ${step?'hidden':''}>${tr('关闭复核','Close review')}</button></header><div id="survey-review-list"></div>`;
  const unmount=FurnishEditor.mountInspector(element);
  if(!unmount)return;
  const aside=element.parentElement;
  app.classList.add('survey-reviewing');
  const list=element.querySelector('#survey-review-list');
  const groups=[['beam',tr('梁高','Beam heights')],['opening',tr('门窗','Doors and windows')],['room',tr('房间用途','Room uses')]];
  let items=[],lastHTML='';
  function canvasItem(e){
   const id=e.target.closest('[data-room]')?.dataset.room;
   return items.findIndex(i=>i.id===id);
  }
  const pointerDown=e=>{if(e.button===0&&!spaceDown&&canvasItem(e)>=0)e.stopImmediatePropagation();};
  const canvasClick=e=>{if(!spaceDown)choose(canvasItem(e));};
  if(step==='rooms'){
   svg.addEventListener('pointerdown',pointerDown,true);
   svg.addEventListener('click',canvasClick);
  }

  const close=(focus=false)=>{
   if(surveyPanel?.element!==element)return;
   surveyPanel=null;svg.removeEventListener('pointerdown',pointerDown,true);svg.removeEventListener('click',canvasClick);unmount();app.classList.remove('survey-reviewing');syncPaneBtns();
   if(focus)(originFocus?.isConnected&&originFocus.getClientRects().length?originFocus:$('[data-project-stage="survey"]'))?.focus({preventScroll:true});
  };
  const keyOf=row=>row&&JSON.stringify([row.dataset.kind,row.dataset.objectId]);
  function refresh(){
   if(!isCurrent()){close();return;}
   const pending=P.surveyReview(PLAN,state);
   items=pending;
   if(step){
    const kind=reviewKinds[step],draft=state.architecture?.draft;
    const records=(kind==='opening'?draft?.openings:PLAN.rooms.filter(r=>r.counted!==false))||[];
    const pendingById=new Map(pending.filter(i=>i.kind===kind).map(i=>[i.id,i]));
    items=records.map(({id,name})=>pendingById.get(id)||{id,name:name||id,kind,confirmed:true});
   }
   const beams=state.architecture?.draft.beams||[],roof=beams.filter(b=>b.ceilingThickness!==undefined).length,measured=beams.filter(b=>b.bottomHeight!==undefined&&b.topHeight!==undefined).length;
   const remaining=items.filter(item=>!item.confirmed).length;
   const html=`<p class="survey-count" role="status">${remaining?tr(`${remaining} 项待确认`,`${remaining} to review`):tr('当前事项已处理','No open review items')}</p>
    ${beams.length&&!step?`<p class="project-note">${tr(`梁高 · ${measured} 根已录标高 · ${roof} 根按贴顶厚度换算`,`Beams · ${measured} recorded heights · ${roof} derived from the ceiling`)}</p>`:''}
    ${groups.map(([kind,title])=>{
     const group=items.filter(item=>item.kind===kind);
     if(!group.length)return '';
     return `<section class="survey-review-group"><h4>${title} <small>${group.length}</small></h4><ul>${group.map(item=>`<li><button type="button" class="btn survey-review-item" data-survey-item="${items.indexOf(item)}" data-kind="${kind}" data-object-id="${esc(item.id)}"><strong>${esc(surveyLabel(PLAN,state,item))}</strong><small>${esc(item.confirmed?tr('已确认','Confirmed'):surveyDetail(item))}</small></button></li>`).join('')}</ul></section>`;
    }).join('')}
    ${step?`<div class="preparation-panel-actions"><button type="button" class="btn primary" data-preparation-continue ${remaining?'disabled':''}>${step==='rooms'?tr('进入设计与校核','Enter design and review'):tr('继续下一步','Continue')}</button></div>`:''}`;
   if(html===lastHTML)return;
   const focused=list.contains(document.activeElement)?keyOf(document.activeElement):null,scroll=aside.scrollTop;
   list.innerHTML=lastHTML=html;aside.scrollTop=scroll;
   if(focused)([...list.querySelectorAll('[data-survey-item]')].find(row=>keyOf(row)===focused)||element.querySelector('h3')).focus({preventScroll:true});
  }
  surveyPanel={element,refresh,close,step};
  element.querySelector('#survey-review-close').onclick=()=>close(true);
  element.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}};
  function choose(index){
   const item=items[index];
   if(!item||!isCurrent())return;
   const row=list.querySelector(`[data-survey-item="${index}"]`),position={key:keyOf(row),index,scroll:aside.scrollTop};
   const work=state;
   if(step)reviewEditing=true;
   close();
   void reviewSurveyItem(item,()=>{
    reviewEditing=false;
    if(isCurrent()&&state===work)openSurveyReview(position,step);
    renderProjectFlow();
   },step).catch(error=>{reviewEditing=false;toast(error.message);renderProjectFlow();});
  }
  list.onclick=e=>{
   if(e.target.closest('[data-preparation-continue]'))return showStage(preparationNext(step));
   const row=e.target.closest('[data-survey-item]');
   if(row)choose(Number(row.dataset.surveyItem));
  };
  refresh();
  const rows=[...list.querySelectorAll('[data-survey-item]')];
  if(resume)aside.scrollTop=resume.scroll;
  (resume&&(rows.find(row=>keyOf(row)===resume.key)||rows[Math.min(resume.index,rows.length-1)])||element.querySelector('h3')).focus({preventScroll:true});
 }
 function editSurveyRoom(id,onClose){
  const r=ROOMS.find(r=>r.id===id&&r.counted!==false);
  if(!r)return false;
  const setting=state.rooms[id],work=state,planId=PLAN.id,selection=clone(ui.sel),scope=ui.panelScope;
  const content=document.createElement('section');
  content.className='survey-inspector survey-room-inspector';
  content.setAttribute('aria-labelledby','survey-room-title');
  content.innerHTML=`<header><h3 id="survey-room-title">${esc(nm(setting.name||r.name))}</h3></header><form class="project-grid">
   <label>${tr('房间名称','Room name')}<input maxlength="80" value="${esc(setting.name||r.name)}"></label>
   <label>${tr('用途','Use')}<select>${options(r,setting)}</select></label>
   <p class="project-error" role="alert"></p><div class="actions"><button class="btn primary" type="submit">${tr('应用房间属性','Apply room properties')}</button>
    <button class="btn" id="survey-room-back" type="button">${tr('返回清单','Back to checklist')}</button></div></form>`;
  const unmount=FurnishEditor.mountInspector(content);
  if(!unmount)return false;
  const app=$('.app'),form=content.querySelector('form');
  app.classList.add('survey-reviewing');
  select({kind:'room',id});
  if(is3D())View3D.focusSelection();else zoomToBox(bbox(r.poly),500);
  function close(){
   unmount();app.classList.remove('survey-reviewing');syncPaneBtns();
   if(state===work&&PLAN.id===planId){select(selection);ui.panelScope=scope;renderPanel();}
   onClose();
  }
  form.onsubmit=e=>{
   e.preventDefault();
   const use=form.querySelector('select').value,name=form.querySelector('input').value.trim()||setting.name;
   try{
    if(state!==work||PLAN.id!==planId)throw Error(tr('方案已变化，请重新打开。','The design changed. Reopen the review.'));
    if(use==='unassigned')throw Error(tr('请选择房间用途。','Choose a room use.'));
    mutate(()=>Object.assign(state.rooms[id],{name,use}));close();
   }catch(error){form.querySelector('[role="alert"]').textContent=error.message;}
  };
  content.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}};
  content.querySelector('#survey-room-back').onclick=close;
  form.querySelector('select').focus({preventScroll:true});
  return true;
 }
 const impactReturn=document.createElement('button');
 impactReturn.className='btn';
 impactReturn.id='impact-return';
 impactReturn.hidden=true;
 $('#stage').append(impactReturn);
 let returnFromImpact=null;
 impactReturn.onclick=()=>returnFromImpact?.back();
 async function reviewDesignItem(locate,done,{inDialog=false,returnLabel=tr('返回拆改影响清单','Back to impact checklist')}={}){
  const source={store,work:state,plan:PLAN.id,caseId:D.activeDesign(store,PLAN.id)?.id};
  const isCurrent=()=>store===source.store&&state===source.work&&PLAN.id===source.plan&&D.activeDesign(store,PLAN.id)?.id===source.caseId;
  if(!$('#dlg').hidden)closeDialog();
  const viewport={...view},width=viewWidth,height=viewHeight,scene=is3D()?await View3D.captureInspectionView():null;
  if(!isCurrent()||!$('#dlg').hidden)return;
  if(is3D()&&(!scene||scene.mode!=='orbit')){
   done();toast(tr('请先退出漫游并等机位稳定。','Leave walking mode and wait for the camera to settle.'));return;
  }
  const mode=ui.planMode,selection=clone(ui.sel),panelScope=ui.panelScope,panelOpen=$('#tgPanel').getAttribute('aria-expanded')==='true';
  if(mode!=='furniture')FurnishElectricalUI.setMode('furniture');
  const back=()=>{
   impactReturn.hidden=true;returnFromImpact=null;
   if(!isCurrent()||!$('#dlg').hidden)return;
   if(mode!==ui.planMode)FurnishElectricalUI.setMode(mode);
   select(selection);validateSel();ui.panelScope=panelScope;renderPanel();drawer('panel',panelOpen);
   if(scene&&is3D())View3D.restoreInspectionView(scene);
   else if(!is3D()){
    // Restore the saved center even when locating temporarily exposed an extra toolbar row.
    Object.assign(view,viewport);
    view.x0-=(viewWidth-width)/2/view.s;
    view.y0-=(viewHeight-height)/2/view.s;
    applyView();
   }
   done();
  };
  locate(back);
  if(inDialog)return;
  if(ui.sel)openSelectionProperties();
  returnFromImpact={isCurrent,back};
  impactReturn.textContent=returnLabel;
  impactReturn.hidden=false;
 }
 function openImpactReview(resume){
  const source={store,work:state,plan:PLAN.id,caseId:D.activeDesign(store,PLAN.id)?.id};
  const isCurrent=()=>store===source.store&&state===source.work&&PLAN.id===source.plan&&D.activeDesign(store,PLAN.id)?.id===source.caseId;
  const {hasBaseline,items}=P.renovationImpact(PLAN,state);
  const groups=[['wall',tr('墙体','Walls')],['opening',tr('门窗','Openings')],['beam',tr('梁体','Beams')],['room',tr('空间','Rooms')],['furniture',tr('家具与设备','Furniture and equipment')]];
  function label(item){
   if(item.kind==='wall')return tr('墙段 ','Wall ')+item.id.replace('builtin_','#');
   if(item.name)return nm(item.name);
   return (item.openingKind==='window'?tr('窗','Window'):item.openingKind==='slide'?tr('推拉门','Sliding door'):tr('门','Door'))+' · '+item.id;
  }
  function detail(item){
   const changes={added:tr('新增','Added'),removed:tr('已移除 · 查看原位置','Removed · View original location'),changed:tr('与原始结构有差异','Differs from original')};
   if(item.kind==='beam'&&item.change==='changed'){
    const height=v=>v&&!v.assumed?`${v.bottom}–${v.top} mm`:tr('梁高待实测','Height unmeasured');
    return height(item.beforeHeight)+' → '+height(item.afterHeight);
   }
   if(item.change)return changes[item.change];
   if(item.reason==='boundary')return tr('空间边界有变化','Room boundary changed');
   if(item.reason==='nearby')return tr('范围内或相邻处有结构变化','A nearby structure changed');
   return item.reason==='room'?tr('所在空间边界有变化','Room boundary changed'):tr('占地与变化范围接近','Footprint near a change');
  }
  const empty=hasBaseline?tr('当前结构与原始基线一致。','The current structure matches the original.'):tr('请先确认原始结构，再查看拆改影响。','Confirm the original structure to review changes.');
  openDialog({workspace:'design-space',title:tr('拆改影响复核','Review renovation impact'),wide:true,
   body:`<div id="renovation-impact-list">${items.length?`<p class="project-note">${tr('按原始结构与当前方案的差异列出。家具按平面影响范围筛选，具体净距和碰撞可在空间核对中检查。','Compared with the original structure. Furniture is screened by plan area. Use Space checks for clearances and collisions.')}</p>${groups.map(([kind,title])=>{
    const rows=items.filter(item=>item.kind===kind);
    return rows.length?`<section class="survey-review-group"><h3>${title} <small>${rows.length}</small></h3><ul>${rows.map(item=>`<li><button type="button" class="btn survey-review-item" data-impact-item="${items.indexOf(item)}" data-kind="${kind}" data-object-id="${esc(item.id)}"><strong>${esc(label(item))}</strong><small>${detail(item)}</small></button></li>`).join('')}</ul></section>`:'';
   }).join('')}`:`<p class="project-note">${empty}</p>`}</div>`,
   actions:[{label:tr('关闭','Close')},...(items.length?[{label:tr('转到图页复核','Review drawing sheets'),fn:()=>{
    const initialSheet=items.some(i=>i.kind==='wall')?'PL-02':items.some(i=>i.kind==='opening')?'PL-04':items.some(i=>i.kind==='beam')?'PL-07':'PL-04';
    FurnishContractorExport.open({initialSheet,onClose:()=>{if(isCurrent()&&$('#dlg').hidden)openImpactReview();}});
    return false;
   }}]:[])],
   onOpen:()=>$('#renovation-impact-list').addEventListener('click',async e=>{
    const row=e.target.closest('[data-impact-item]');
    if(!row)return;
    if(!isCurrent()){closeDialog();return;}
    const index=Number(row.dataset.impactItem),item=items[index];
    const resume={kind:item.kind,id:item.id,index,scroll:$('#dlgBody').scrollTop};
    const back=()=>{if(isCurrent()&&$('#dlg').hidden)openImpactReview(resume);};
    closeDialog();
    if(item.change==='removed'||item.kind==='wall'||item.kind==='beam'&&!state.architecture){
     const preview=planThumb(PLAN,item.poly);
     openDialog({workspace:'design-space',title:label(item),body:`<p>${detail(item)}</p><div class="survey-location-preview" role="img" aria-label="${tr('平面图中高亮的位置','Highlighted location on the plan')}">${preview}</div>`,
      actions:[{label:tr('返回清单','Back to checklist')}],onClose:back});
     return;
    }
    if(item.kind==='beam'&&state.architecture){if(!await FurnishWorkspace.reviewBeam(item.id,{onClose:back}))back();return;}
    if(item.kind==='room'){
     if(state.architecture)reviewSurveyItem(item,back);
     else if(!roomUses({roomId:item.id,onClose:back}))back();
     return;
    }
    if(item.draftId){
     const viewport={...view},scene=is3D()?await View3D.captureInspectionView():null;
     if(!isCurrent()||!$('#dlg').hidden)return;
     if(is3D()&&!scene){back();toast(tr('请先暂停漫游并等机位稳定。','Pause walking and wait for the camera to settle.'));return;}
     const restoreView=()=>{if(scene&&is3D())View3D.restoreInspectionView(scene);else if(!is3D()){Object.assign(view,viewport);applyView();}};
     const options={reviewOpening:item.draftId};
     if(!FurnishEditor.open(false,{...options,onClose:()=>{if(isCurrent())restoreView();back();}}))back();
     return;
    }
    reviewDesignItem(()=>{
     if(item.kind==='furniture')selectIds([item.id]);
     else select({kind:item.openingKind==='window'?'win':item.openingKind,id:item.index});
     if(is3D())View3D.focusSelection(item.kind==='furniture'?{itemId:item.id}:{});
     else if(item.kind==='furniture')zoomSel();
     else zoomToBox(bbox(item.poly),500);
    },back);
   })
  });
  if(resume){
   const rows=[...$('#renovation-impact-list').querySelectorAll('[data-impact-item]')];
   $('#dlgBody').scrollTop=resume.scroll;
   (rows.find(row=>row.dataset.kind===resume.kind&&row.dataset.objectId===resume.id)||rows[Math.min(resume.index,rows.length-1)]||$('#dlgActions button')).focus();
  }
 }
 function renderProjectFlow(){
  surveyPanel?.refresh();preparationPanel?.refresh();
  if(returnFromImpact&&!returnFromImpact.isCurrent()){returnFromImpact=null;impactReturn.hidden=true;}
  const planId=PLAN.id,caseId=D.activeDesign(store,planId)?.id;
  if(flowPlan!==planId||flowCase!==caseId||flowStore!==store){
   if($('#dlg.stage-workspace:not([hidden])'))closeDialog({returnToPrevious:false});
   preparationPanel?.close();surveyPanel?.close();
   flowPlan=planId;flowCase=caseId;flowStore=store;
   activeStage='';
  }
  const progress=P.workflowProgress(PLAN,state,{
   space:window.FurnishWorkflowTools?.reviewProgress(),
   delivery:window.FurnishPresentationUI?.deliveryProgress()
  });
  const preparation=P.projectPreparation(PLAN,state);
  const editorStep=app.dataset.preparationEditor;
  if(!preparation.ready&&['design','delivery'].includes(activeStage))activeStage=preparation.next;
  const currentStage=editorStep||activeStage||(preparation.ready&&progress.resume==='delivery'?'delivery':preparation.ready?'design':preparation.next);
  const preparing=Object.hasOwn(preparationLabels,currentStage);
  const {source,design,delivery}=progress;
  if(preparing&&currentStage!=='source'&&!editorStep&&!reviewEditing&&!repositoryBooting&&
     preparationPanel?.step!==currentStage&&surveyPanel?.step!==currentStage&&queuedPanel!==currentStage){
   queuedPanel=currentStage;
   requestAnimationFrame(()=>{
    if(queuedPanel!==currentStage)return;
    queuedPanel=null;
    if(app.dataset.preparationStep===currentStage&&!app.classList.contains('canvas-inspector')&&!reviewEditing)openPreparationPanel(currentStage);
   });
  }
  if(preparing)app.dataset.preparationStep=currentStage;
  else app.removeAttribute('data-preparation-step');
  const sourceLabel={
   dxf:tr('DXF 户型','DXF plan'),image:tr('图片描图','Image tracing'),editable:tr('可编辑户型','Editable plan'),
   builtin:tr('内置户型','Built-in plan'),missing:tr('等待导入','Waiting for a plan')
  }[source.kind];
  const designStatus={
   checking:tr('空间核对更新中','Updating space checks'),error:tr('空间核对需重试','Restart space checks'),
   ready:tr(`${design.pending} 项待核对 · ${design.accepted} 项已有核对记录`,`${design.pending} open · ${design.accepted} previously accepted`)
  }[design.status];
  const deliveryStatus=delivery.changed||delivery.release?.status==='changed'
   ?tr('交付来源有变更','Delivery source changed'):delivery.release?.status==='recorded'
    ?tr(`已记录 ${delivery.release.label}`,`Recorded: ${delivery.release.label}`):delivery.generated
     ?tr(`本机已生成 ${delivery.generated} 种成果`,`${delivery.generated} outputs generated locally`):tr('待预览并生成','Preview and generate');
  const stages=[
   ['source',tr('项目前置','Project preparation'),preparation.ready?sourceLabel:preparationLabels[preparation.next]],
   ['design',tr('设计与校核','Design & review'),designStatus,design.pending||''],
   ['delivery',tr('出图交付','Deliver drawings'),deliveryStatus,delivery.changed||'']
  ];
  const facts={
   design:[tr(`${design.furniture} 件家具及设备 · ${design.ceiling} 个吊顶构件`,`${design.furniture} furniture and equipment items · ${design.ceiling} ceiling components`),designStatus],
   delivery:[deliveryStatus]
  };
  const next={
   source:'source-new',
   design:'design-canvas',
   delivery:'delivery-draw'
  }[currentStage];
  const actions={
   source:[['source-new',tr('新建项目','New project')],['source-import',tr('导入项目文件','Import project file')],['source-library',tr('户型库','Floor plans')]],
   design:FurnishTaskNavigation.sections.map(([id,zh,en])=>[id,tr(zh,en)]),
   delivery:[['delivery-draw',tr('施工交底图册','Contractor drawings')],['delivery-utilities',tr('水电交底','Utility sheets')],['delivery-presentation',tr('方案讲解与视角','Presentation and views')],['delivery-report',tr('方案成果','Design report')],['delivery-site',tr('竣工资料','As-built records')],['delivery-records',tr('交付记录','Delivery records')]]
  };
  const stagesHTML=`<nav class="project-stages" aria-label="${tr('项目流程','Project workflow')}">${stages.map(([id,label,status,badge])=>`<button type="button" class="btn" data-project-stage="${id}" aria-current="${id===(preparing?'source':currentStage)?'step':'false'}" aria-controls="${id==='source'?'project-home':'project-stage-actions'}" title="${esc(status)}" aria-disabled="${id!=='source'&&!preparation.ready}" ${repositoryBooting?'disabled':''}><strong>${label}</strong>${badge?`<span class="project-stage-badge" aria-hidden="true">${badge}</span>`:''}<small>${esc(status)}</small></button>`).join('')}</nav>`;
  const actionButton=([id,label,disabled])=>`<button type="button" class="btn${id===next&&currentStage==='source'?' primary':''}" data-project-action="${id}" ${id==='source-library'?'aria-controls="project-home-library"':''} ${disabled||repositoryBooting?'disabled':''}>${label}</button>`;
  const atHome=currentStage==='source'&&!editorStep;
  const blockedIndex=preparationSteps.findIndex(([id])=>id===preparation.next);
  const actionsHTML=preparing?`<nav class="preparation-steps" aria-label="${tr('项目前置步骤','Preparation steps')}">${preparationSteps.map(([id,label],index)=>{
   const done=app.hasAttribute('data-preparation-draft')?index<preparationSteps.findIndex(([key])=>key===editorStep)
    :preparation.done[id]&&(blockedIndex===-1||index<blockedIndex);
   const locked=reviewEditing||repositoryBooting||!preparationStepAvailable(id,preparation);
   const prerequisite=id==='survey'&&preparation.required&&!preparation.done.compare
    ?` title="${esc(tr('先确认拆改对比，再定义门窗。','Confirm the structure comparison before defining openings.'))}"`:'';
   return `<button type="button" class="btn" data-preparation-step="${id}" aria-current="${id===currentStage?'step':'false'}"${prerequisite} ${locked?'disabled':''}><span aria-hidden="true">${done?'✓':index+1}</span>${label}</button>`;
  }).join('')}</nav>`:`
    ${actions[currentStage].map(actionButton).join('')}
    <p class="project-stage-facts">${esc(facts[currentStage].join(' · '))}</p>`;
  const resumeStage=preparation.ready?'design':preparation.next;
  const resumeLabel=preparationLabels[resumeStage]||tr('设计与校核','Design & review');
  projectHome.hidden=!atHome;
  stageActions.hidden=false;
  app.classList.toggle('project-home-open',atHome);
  if(atHome){
   const homeHTML=actions.source.map(actionButton).join('');
   if(homeActions.renderedHTML!==homeHTML){
    const action=homeActions.contains(document.activeElement)&&document.activeElement.dataset.projectAction;
    homeActions.innerHTML=homeActions.renderedHTML=homeHTML;
    homeActions.querySelector('[data-project-action="source-library"]').setAttribute('aria-expanded',String(!homeLibrary.hidden));
    if(action)homeActions.querySelector(`[data-project-action="${action}"]`)?.focus({preventScroll:true});
   }
   const projectHTML=source.kind==='missing'?'':`<div class="project-current-info"><small>${tr('当前项目','Current project')}</small><div class="project-current-name"><h2>${esc(window.FurnishRepository?.projectName()||PLAN.name)}</h2><span>${esc(sourceLabel)}</span></div></div>
     ${resumeStage==='source'?'':`<button type="button" class="btn outline" data-project-resume="${resumeStage}">${tr('继续'+resumeLabel,'Continue to '+resumeLabel)}</button>`}`;
   if(currentProject.renderedHTML!==projectHTML){
    const focused=currentProject.contains(document.activeElement);
    currentProject.innerHTML=currentProject.renderedHTML=projectHTML;
    currentProject.hidden=!projectHTML;
    if(focused)(currentProject.querySelector('button')||homeActions.querySelector('button'))?.focus({preventScroll:true});
   }
  }else setProjectLibrary(false);
  const projectMenu=window.FurnishProjectMenu?.available();
  if(projectMenu||atHome){
   projectIdentity.removeAttribute('aria-haspopup');
   const target=projectMenu?$('#project-switcher-panel'):homeLibrary;
   projectIdentity.setAttribute('aria-controls',target.id);
   projectIdentity.setAttribute('aria-expanded',String(!target.hidden));
  }else{
   projectIdentity.removeAttribute('aria-controls');
   projectIdentity.removeAttribute('aria-expanded');
   projectIdentity.setAttribute('aria-haspopup','dialog');
  }
  const focus=document.activeElement;
  if(flow.renderedHTML!==stagesHTML){
   const stageKey=flow.contains(focus)&&focus.dataset.projectStage;
   flow.innerHTML=flow.renderedHTML=stagesHTML;
   if(stageKey)flow.querySelector(`[data-project-stage="${stageKey}"]`)?.focus({preventScroll:true});
  }
  const editorExit=editorStep&&editorStep!=='source'&&$('#trace-close[data-preparation-exit]');
  if(stageActions.renderedHTML!==actionsHTML){
   const actionKey=stageActions.contains(focus)&&focus.dataset.projectAction;
   const stepKey=stageActions.contains(focus)&&focus.dataset.preparationStep;
   if(currentStage!=='delivery')deliveryTools.open=false;
   stageActions.innerHTML=stageActions.renderedHTML=actionsHTML;
   if(editorExit){
    stageActions.append(editorExit);
    if(focus===editorExit)editorExit.focus({preventScroll:true});
   }
   (currentStage==='delivery'?stageActions:deliveryToolsHome).append(deliveryTools);
   if(stepKey)(stageActions.querySelector(`[data-preparation-step="${stepKey}"]:not(:disabled)`)||stageActions.querySelector('[aria-current="step"]'))?.focus({preventScroll:true});
   if(actionKey)(stageActions.querySelector(`[data-project-action="${actionKey}"]:not(:disabled)`)||flow.querySelector('[aria-current="step"]'))?.focus({preventScroll:true});
   if(deliveryTools.contains(focus)&&deliveryTools.open)focus.focus({preventScroll:true});
  }else if(editorExit&&editorExit.parentElement!==stageActions)stageActions.append(editorExit);
  window.FurnishContractorExport?.syncWorkspace(currentStage==='delivery'&&!repositoryBooting);
  syncStageAction();
 }
 flow.addEventListener('click',e=>{
  const stage=e.target.closest('[data-project-stage]')?.dataset.projectStage;
  if(!stage)return;
  if(stage==='source'&&(switching||window.View3D?.walking()||window.FurnishMaterialUI?.dirty()))return;
  showStage(stage);
 });
 $('#project-backup').onclick=()=>{
  const menu=$('#moreMenu');
  menu.open=false;menu.firstElementChild.focus({preventScroll:true});
  FurnishWorkspace.open('backup');
 };
 stageActions.addEventListener('click',handleStageAction);
 projectHome.addEventListener('click',handleStageAction);
 projectHome.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||homeLibrary.hidden||!$('#dlg').hidden||!e.target.closest('#project-home-library,[data-project-action="source-library"]'))return;
  e.preventDefault();e.stopPropagation();
  setProjectLibrary(false);
  homeActions.querySelector('[data-project-action="source-library"]').focus({preventScroll:true});
 });
 function handleStageAction(e){
  const step=e.target.closest('button[data-preparation-step]')?.dataset.preparationStep;
  if(step){showStage(step);return;}
  const resume=e.target.closest('[data-project-resume]')?.dataset.projectResume;
  const action=e.target.closest('[data-project-action]')?.dataset.projectAction;
  if(resume||action?.startsWith('next-')){showStage(resume||action.slice(5));flow.querySelector('[aria-current="step"]')?.focus({preventScroll:true});return;}
  if(!action)return;
  if(action.startsWith('design-'))return FurnishTaskNavigation.selectSection(action);
  if($('#dlg.stage-workspace:not([hidden])'))closeDialog({returnToPrevious:false});
  if(!$('#dlg').hidden)return;
  ({
   'source-new':()=>FurnishEditor.open(true,{createProject:true,preparation:'new',
    onClose:({target})=>target?showStage(target):renderProjectFlow(),onSaved:({step})=>showStage(preparationNext(step))}),
   'source-import':()=>FurnishWorkspace.importProject({onRestored:resumeProjectFlow}),
   'source-library':()=>setProjectLibrary(homeLibrary.hidden),
   'delivery-utilities':()=>FurnishUtilityUI.open(true),
   'delivery-site':()=>FurnishSiteUI.open(),
   'delivery-records':()=>FurnishPresentationUI.records(),
   'delivery-draw':()=>$('#delivery-workspace:not([hidden]) [data-drawing-sheet][aria-pressed="true"]')?.focus(),
   'delivery-presentation':()=>FurnishPresentationUI.open(),'delivery-report':delivery
  })[action]();
 }
 function roomUses({roomId,onClose}={}){
  const rooms=roomId===undefined?ROOMS:ROOMS.filter(room=>room.id===roomId&&room.counted!==false);
  if(roomId!==undefined&&!rooms.length)return false;
  const sourceWork=state;
  const room=roomId===undefined?null:rooms[0];
  const preview=room?`<div class="survey-location-preview" role="img" aria-label="${tr('平面图中高亮的房间','Selected room highlighted on the plan')}">${planThumb(PLAN,room.poly)}</div>`:'';
  const note=room?'':`<p>${tr('用途与名称独立保存；应用配色与地面材料时按用途匹配。厨房、卫生间、阳台和飘窗台保留各自材料。','Room use is saved separately from the name and guides the colours-and-flooring action. Wet rooms, balconies and bay platforms retain their materials.')}</p>`;
  openDialog({title:tr('房间用途与名称','Room uses & names'),wide:!room,body:`${preview}${note}<div class="room-use-list">${rooms.map((r,index)=>`<div class="project-grid" style="margin:12px 0"><label>${tr('名称','Name')}<input data-room-name="${esc(r.id)}" id="survey-room-name-${index}" maxlength="80" value="${esc(state.rooms[r.id].name)}"></label><label>${tr('用途','Use')}<select data-room-use="${esc(r.id)}" id="survey-room-use-${index}" ${r.counted===false?'disabled':''}>${options(r,state.rooms[r.id])}</select></label><span>${area(r.poly).toFixed(2)} m²${r.counted===false?' · 不计入套内面积':''}</span></div>`).join('')}</div><p id="survey-room-error" class="project-error" role="alert"></p>`,
   actions:[{label:onClose?tr('返回清单','Back to checklist'):tr('取消','Cancel')},{label:tr('保存房间设置','Save room settings'),cls:'primary',fn:()=>{
    if(state!==sourceWork){$('#survey-room-error').textContent=tr('方案已变化，请重新打开房间设置。','The design changed. Reopen the room settings.');return false;}
    const values=rooms.map((r,index)=>({id:r.id,name:$('#survey-room-name-'+index).value.trim()||state.rooms[r.id].name,use:$('#survey-room-use-'+index).value}));
    if(room&&values[0].use==='unassigned'){$('#survey-room-error').textContent=tr('请选择房间用途。','Choose a room use.');return false;}
    try{mutate(()=>values.forEach(v=>Object.assign(state.rooms[v.id],{name:v.name,use:v.use})));return true;}
    catch(e){$('#survey-room-error').textContent=e.message;return false;}
   }}],onClose});
  if(room)$('#survey-room-use-0').focus();
  return true;
 }
 function floorplanSVG(options={}){return new XMLSerializer().serializeToString(preparePlanSVG({...options,light:true,visibleLayers:false,id:'report-plan'}).svg);}
 function reportHTML(title,note,include3D,drawingOptions,reportOptions={}){
  const plan=P.effectivePlan(PLAN,state),stats=FurnishWorkspace.summary(state),q=P.quantities(plan,state.architecture),payload=P.pack({planId:PLAN.id,name:PLAN.name,current:clone(state),designs:clone(store.designs.filter(d=>d.planId===PLAN.id)),catalog:clone(store.custom||[])});P.previewPlan(P.unpack(payload),PLANS);
  const image=include3D?window.View3D?.image():null,table=(headers,rows)=>`<table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const rooms=ROOMS.map(r=>[state.rooms[r.id].name,useName(D.inferUse(r,state.rooms[r.id])),area(r.poly).toFixed(2)+(r.counted===false?' *':''),nm(MATS[state.rooms[r.id].mat].name)]),purchase=P.procurement(plan,state,priceOf),items=purchase.items.map(f=>[nm(f.name),f.kind,f.brand,f.model,[f.w,f.d,f.h].filter(v=>v!==null).join(' × ')||'待录入',f.quantity,P.purchaseStates[f.status],f.basis==='missing'?'待填写':P.purchaseMoney(f.price,2)+(f.estimated?'（参考）':''),f.basis==='missing'?'—':P.purchaseMoney(f.total,2)]);
  const sourcing=purchase.items.map(f=>[nm(f.name),f.rooms.join('、'),f.priceDate||'未记录',f.sourceUrl||'未记录',f.note]);
  const budgetRows=P.extraCosts(state.renovation||[],q).items;
  const costs=budgetRows.map(r=>[tr(...P.budgetSections[r.section||'unassigned'])+(r.group?' · '+r.group:''),r.name,
   r.pending?tr(...P.budgetPendingLabel(r)):P.budgetQuantity(r)+' '+r.unit,r.price===null?'待询价':P.purchaseMoney(r.price,2),r.pending||r.price===null?'—':P.purchaseMoney(r.total,2),
   r.measurementRule||'', [r.materialNote,r.workNote,r.reviewNote].filter(Boolean).join('；')]);
  const openings=P.openingSchedule(plan,state).map(o=>[o.name,o.type,o.width,o.height,o.sill,o.depth??'—']);
  const readiness=P.readiness(plan,state).items,scope=P.deliveryReviewScope;
  const findings=readiness.filter(v=>scope(v)==='drawing').map(v=>[v.name,v.message,v.ignored?'已核对并忽略':'待核对']);
  const pendingProducts=readiness.filter(v=>scope(v)==='products').map(v=>[v.name,v.message]);
  const pendingPrices=readiness.filter(v=>scope(v)==='pricing').map(v=>[v.name,v.message]);
  const reviewSection=`<h2>交付前核对记录</h2><p class="note">候选间隙阈值 ${state.spaceThreshold||800} mm。此记录按导出时的几何生成；候选狭窄间隙不代表完整通行路径判断。</p>${findings.length?table(['对象','事项','状态'],findings):'<p>本轮自动检查未发现待核对事项。</p>'}`;
  const materialRows=stats.mats.map(r=>{const p=r.procurement;return [nm(MATS[r.m].name),r.a.toFixed(2),p.required.toFixed(2),p.spec?`${p.spec.length} × ${p.spec.width} mm`: '未知，面积法',p.pieces??'—',p.packs??'—',p.purchased.toFixed(2),p.unit==='piece'?'片':p.unit==='pack'?'箱':'m²',yen(r.price),yen(r.c)];});
  const roomMaterialRows=P.materialBreakdown(plan,state,MATS,priceOf).flatMap(m=>[[nm(MATS[m.m].name),'全屋合并采购',m.a.toFixed(2),m.procurement.required.toFixed(2),m.procurement.pieces??'—',m.surplusArea.toFixed(2)],...m.rooms.map(r=>[nm(MATS[m.m].name),nm(r.name),r.area.toFixed(2),r.required.toFixed(2),r.pieces??'—','—'])]);
  const prices=P.priceBasis(plan,state,MATS,priceOf);const purchasingSection=`<h2>材料采购估算</h2>${table(['材料','净面积 m²','含损耗 m²','单片规格','所需片数','整箱数','实购面积 m²','计价单位','单价','金额'],materialRows)}<p class="note">面积法估算，不包含铺排、裁切和余料复用。未知规格保持平方米估算；整箱采购按实际采购数量计价。</p><h2>房间材料用量</h2>${table(['材料','房间／合并采购','净面积 m²','含损耗 m²','参考片数','采购面积余量 m²'],roomMaterialRows)}<p class="note">同材料按全屋合并取整箱数；房间片数供分区核对，不按房间重复累加整箱。</p><h2>商品与材料估算价格</h2>${table(['依据','项目数','金额'],[['已确认单价',prices.totals.confirmed.count,yen(prices.totals.confirmed.amount)],['参考价',prices.totals.reference.count,yen(prices.totals.reference.amount)],['未填写',prices.totals.missing.count,yen(prices.totals.missing.amount)]])}`;
  const embedded=JSON.stringify(payload).replace(/</g,String.fromCharCode(92)+'u003c');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>body{font:15px/1.7 system-ui,sans-serif;color:#302923;background:#f6f2eb;margin:0}main{max-width:1050px;margin:auto;padding:28px;background:white}h1,h2{line-height:1.3}h2{margin-top:32px}small,p.note{color:#766c60}button{padding:10px 16px;border:1px solid #ddd0bf;border-radius:8px;background:#fff7ed;cursor:pointer;margin-right:8px}svg,img{max-width:100%;height:auto}svg{background:#fffaf4}table{width:100%;border-collapse:collapse;overflow-wrap:anywhere}th,td{padding:9px;text-align:left;border-bottom:1px solid #e9e2d8}th{background:#f6f2eb}.presentation-page{margin:32px 0;padding-top:12px;border-top:1px solid #ddd}.presentation-page p{overflow-wrap:anywhere}.presentation-warning{padding:12px;background:#fff2da;color:#754200}figure{margin:16px 0}figcaption{font-size:12px;color:#766c60}.total{font-size:22px;font-weight:700;color:#dd551e}.actions{margin:20px 0}@media print{body{background:white}main{padding:0}.actions{display:none}h2{break-after:avoid}tr,img{break-inside:avoid}.presentation-page{break-before:page}.presentation-page figure{break-inside:avoid}.presentation-page img{max-height:110mm;width:auto;display:block;margin:auto}.presentation-page h3{break-after:avoid}svg{max-height:650px}}</style><main><h1>${esc(title)}</h1><p>${esc(PLAN.name)} · 套内使用面积 ${q.net.toFixed(2)} m² · 尺寸单位 mm</p><p class="note">${esc(note).replace(/\n/g,'<br>')}</p><div class="actions"><button onclick="window.print()">打印／另存为 PDF</button><button id="project-download">下载可编辑项目</button><button id="drawing-download">下载平面 SVG</button></div>${window.FurnishPresentationUI?.reportSection(reportOptions.audience||'both')||''}<h2>平面布置</h2>${floorplanSVG(drawingOptions)}${image?`<h2>三维效果</h2><img src="${image}" alt="当前三维视角">`:''}<h2>房间与材料</h2>${table(['房间','用途','面积 m²','地面材料'],rooms)}<p class="note">* 飘窗台单独统计，不计入套内使用面积。</p><h2>门窗尺寸清单</h2>${table(['名称','类型','洞口宽／三面宽 mm','净高 mm','窗台高 mm','外凸进深 mm'],openings)}<p class="note">自定义飘窗宽为原墙洞口宽，内置三面飘窗列出各面图纸宽度。门高按当前模型预设估算，窗高采用已编辑尺寸。</p><h2>家具清单</h2>${table(['显示名称','种类','品牌','型号／产品名','尺寸 mm','数量','采购状态','商品资料价','商品资料小计'],items)}${pendingProducts.length?`<h3>待补产品资料</h3>${table(['对象','需补资料'],pendingProducts)}`:''}<h2>采购资料</h2>${table(['名称','所在房间','价格日期','来源链接','采购备注'],sourcing)}<p class="note">采购清单用于选型和进度记录。预算金额以工程预算明细为准。</p>${reviewSection}${purchasingSection}${window.FurnishPurchasingUI?.reportHTML()||''}<h2>材料估算参数</h2>${table(['材料','对应单位单价','损耗率'],[...stats.mats.map(r=>[nm(MATS[r.m].name),yen(r.price),r.procurement.waste+'%']),['乳胶漆',yen(stats.settings.paintPrice),stats.settings.paintWaste+'%']])}${pendingPrices.length?`<h3>待确认单价</h3>${table(['对象','价格状态'],pendingPrices)}`:''}<h2>预算汇总</h2>${table(['项目','金额'],Object.entries(P.budgetSections).map(([id,label])=>[tr(...label),P.purchaseMoney(budgetRows.reduce((sum,row)=>sum+((row.section||'unassigned')===id?row.total:0),0),2)]))}<p class="total">合计 ${P.purchaseMoney(stats.total,2)}</p>${costs.length?`<h2>装修工程明细</h2>${table(['分类与分组','项目','工程量','单价','金额','计量规则','备注'],costs)}`:''}<p class="note">工程预算按表内工程量和单价汇总。项目文件可在 Furnish 户型库加载并继续编辑。</p><script type="application/json" id="project-data">${embedded}</script><script>document.getElementById('drawing-download').onclick=()=>{const source=new XMLSerializer().serializeToString(document.getElementById('report-plan')),blob=new Blob([source],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='floorplan.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};document.getElementById('project-download').onclick=()=>{const blob=new Blob([document.getElementById('project-data').textContent],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='design.furnish.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};<\/script></main></html>`;
 }
 function delivery(draft={}){
  const {counts}=P.readiness(P.effectivePlan(PLAN,state),state,{surveyItems:[],spaceIssues:[]});
  const ready=!!window.View3D?.image(),presentation=FurnishPresentation;
  const documentKey=()=>presentation.documentKey(P.effectivePlan(PLAN,state),state);
  const audience=()=>$('#delivery-audience').value;
  const drawingOptions=()=>({
   dimensions:$('#delivery-dims').checked,
   measurements:$('#delivery-measures').checked,
   notes:$('#delivery-notes').checked
  });
  function updateStatus(){
   const last=FurnishPresentationUI.lastExport('report-'+audience());
   const status=!last?tr('本机尚未生成此阅读版本。','This audience version has not been generated on this device.')
    :last.sourceKey===documentKey()?tr('方案内容与本机上次生成一致。','Design content matches the last report generated here.')
    :tr('方案内容已有变更，重新生成此版本。','Design content has changed. Generate a new report for this audience.');
   const plan=P.effectivePlan(PLAN,state),doc=presentation.data(state);
   const pages=doc.pages.filter(p=>audience()==='both'||p.audience==='both'||p.audience===audience());
   const stale=pages.filter(page=>presentation.pageState(page,plan,state).stale).length;
   $('#delivery-report-status').textContent=status+tr(` 讲解 ${pages.length} 页 · ${stale} 张图片待更新`,` ${pages.length} slides · ${stale} stale images`);
  }
  openDialog({workspace:'delivery-report',title:tr('导出方案成果','Export design report'),wide:true,body:`<div class="report-workspace"><section class="report-plan" aria-labelledby="delivery-preview-title"><h2 id="delivery-preview-title">${tr('平面图预览','Plan preview')}</h2><div id="delivery-preview"></div></section><section class="report-settings" aria-label="${tr('导出设置','Export settings')}"><p>${tr('导出可离线打开的 HTML，包含平面布置、房间材料、家具清单、完整预算及可编辑项目。打开后可打印为 PDF。','Export an offline HTML report with plan, materials, items, costs and an editable project; print it to PDF.')}</p><div class="project-nav"><button class="btn" data-report-review="products">家具与产品资料 · ${counts.spec} 项</button><button class="btn" data-report-review="pricing">预算与报价 · ${counts.price} 项</button><button class="btn" id="delivery-presentation">编辑方案讲解</button></div><label>阅读对象<select id="delivery-audience"><option value="both">完整交付（用户与装修公司）</option><option value="owner">用户讲解版</option><option value="contractor">装修公司交底版</option></select></label><p id="delivery-report-status" role="status"></p><p class="project-note">阅读对象仅筛选讲解页。所有版本都包含清单、预算、核对记录和可编辑项目。过期图片将从报告中省略。</p><div class="project-grid"><label>${tr('成果名称','Report title')}<input id="delivery-title" maxlength="100" value="${esc(PLAN.name+' · 装修方案')}"></label><label>${tr('方案说明','Design notes')}<textarea id="delivery-note" maxlength="1000" rows="4">${esc(state.designNote||'')}</textarea></label></div><div class="chiprow" style="margin:14px 0"><label class="btn"><input type="checkbox" id="delivery-dims" checked> ${tr('包含图纸尺寸链','Include dimension chains')}</label><label class="btn"><input type="checkbox" id="delivery-measures" checked> ${tr('包含已保存测量线','Include saved measurements')}</label><label class="btn"><input type="checkbox" id="delivery-notes" checked> ${tr('包含文字标注','Include notes')}</label></div><p><label><input type="checkbox" id="delivery-3d" ${ready?'checked':'disabled'}> ${tr('附上当前三维视角','Include current 3D view')}</label></p>${ready?'':`<p class="project-note">${tr('在「设计与校核」调整三维视角，再回到这里附上效果图。','Choose a 3D view in Design & review before including an image.')}</p>`}<p id="delivery-error" class="project-error" role="alert"></p></section></div>`,actions:[{label:tr('取消','Cancel')},{label:tr('导出成果 HTML','Export HTML'),cls:'primary',fn:()=>{try{const title=$('#delivery-title').value.trim()||PLAN.name;const sourceKey=documentKey(),html=reportHTML(title,$('#delivery-note').value,$('#delivery-3d').checked,drawingOptions(),{audience:audience()});download(title.replace(/[\\/:*?"<>|]/g,'_')+'.html',new Blob([html],{type:'text/html;charset=utf-8'}));
    const release=state.presentation?.release;
    if(!FurnishPresentationUI.rememberExport('report-'+audience(),{sourceKey,version:release?.sourceKey===sourceKey?release.label:null,generatedAt:new Date().toISOString()}))toast(tr('成果已生成，本机无法保存本次对照记录。','The report was generated. This browser could not record it for comparison.'));
    updateStatus();
    return false;}catch(e){$('#delivery-error').textContent=e.message;return false;}}}],onOpen:()=>{
    $('#delivery-presentation').onclick=()=>FurnishPresentationUI.open();
    const fields=['audience','title','note','dims','measures','notes','3d'].map(id=>[id,$('#delivery-'+id)]);
    for(const [id,field] of fields){
     if(!Object.hasOwn(draft,id))continue;
     if(field.type==='checkbox')field.checked=draft[id];else field.value=draft[id];
    }
    $('#dlgBody').querySelectorAll('[data-report-review]').forEach(button=>button.onclick=()=>{
     const draft=Object.fromEntries(fields.map(([id,field])=>[id,field.type==='checkbox'?field.checked:field.value]));
     FurnishReadiness.open({scope:button.dataset.reportReview,onClose:()=>delivery(draft)});
    });
    const image=document.createElement('img');
    image.alt=tr('将随方案成果导出的平面图','Floor plan included in the design report');
    $('#delivery-preview').append(image);
    const preview=()=>image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(floorplanSVG(drawingOptions()));
    for(const id of ['dims','measures','notes'])$('#delivery-'+id).onchange=preview;
    $('#delivery-audience').onchange=updateStatus;
    preview();updateStatus();
   }});
 }
 window.FurnishDesignUI={openImpactReview,syncStageAction,renderProjectFlow,resumeProjectFlow,showStage,openSurveyReview,surveyLabel,reviewSurveyItem,reviewDesignItem,renameDesign:(id,name)=>saveDesignAction('rename',{id,name}),createDesign:(name,note,candidate=state)=>saveDesignAction('create',{name,note,editable:true,work:fixWork(clone(candidate),PLAN)}),roomUses,placementPanel,groupPlacementPanel,bindPlacement,clearPlacementGuide,delivery,reportHTML,floorplanSVG,designs,editDesign,recovery,previewRecovery};
 renderProjectFlow();
 const originalOpen=FurnishWorkspace.open;FurnishWorkspace.open=(tab,options)=>{originalOpen(tab,options);if(tab==='compare'){$('#project-content').insertAdjacentHTML('afterbegin',`<p><button class="btn" id="cmp-manage">${tr('管理方案与历史','Manage designs and history')}</button></p>`);$('#cmp-manage').onclick=designs;}};
 $('#vSelection').onclick=()=>window.View3D?.focusSelection();
})();
