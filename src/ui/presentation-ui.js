/* Design explanations reuse mutate, project persistence and production views. */
(function(){
 'use strict';
 const C=FurnishPresentation,clone=v=>JSON.parse(JSON.stringify(v));
 const plan=()=>FurnishProject.effectivePlan(PLAN,state),current=()=>C.data(state);
 const trackingKey='furnish-delivery-receipts-v1';
 const exportScope=()=>C.fingerprint([store._repository?.file??null,PLAN.id,FurnishDesign.activeDesign(store,PLAN.id)?.id??null]);
 const historyKey=trackingKey+'-history';
 function exportRecords(storageKey=trackingKey){
  try{
   const list=JSON.parse(localStorage.getItem(storageKey)||'[]');
   return Array.isArray(list)?list.filter(r=>r&&typeof r.scope==='string'&&typeof r.format==='string'&&Number.isFinite(Date.parse(r.generatedAt))
    &&/^p1-[a-f0-9]{16}$/.test(r.sourceKey)&&Array.isArray(r.sheets)
    &&r.sheets.every(s=>s&&typeof s.number==='string'&&typeof s.name==='string'&&/^p1-[a-f0-9]{16}$/.test(s.contentKey))):[];
  }catch{return [];}
 }
 function lastExport(format){
  const scope=exportScope();
  return exportRecords().find(r=>r.scope===scope&&r.format===format);
 }
 let progressCache,receiptRevision=0;
 function deliveryProgress(){
  const scope=exportScope();
  if(progressCache?.work===state&&progressCache.scope===scope&&progressCache.revision===store.updatedAt&&progressCache.receiptRevision===receiptRevision)return progressCache.value;
  const receipts=exportRecords().filter(r=>r.scope===scope);
  const presentation=state.presentation,manual= presentation?.issues||[];
  const saved=presentation?.release;
  let source,key;
  if(receipts.length||saved||manual.some(i=>i.status==='confirmed')){
   const effective=plan();
   source=C.sourceKey(effective,state);
   if(receipts.length||saved)key=C.documentKey(effective,state,source);
  }
  const changed=receipts.filter(r=>r.sourceKey!==key);
  const value={
   generated:receipts.length,changed:changed.length,
   changedDrawings:changed.some(r=>r.format.startsWith('contractor-')),
   manualPending:manual.filter(i=>i.status!=='confirmed'||i.reviewKey!==source).length,
   release:saved?{label:saved.label,status:saved.sourceKey===key?'recorded':'changed'}:null
  };
  progressCache={work:state,scope,revision:store.updatedAt,receiptRevision,value};
  return value;
 }
 function refreshProgress(){
  receiptRevision++;
  window.FurnishDesignUI?.renderProjectFlow();
 }
 addEventListener('storage',e=>{if(e.key===trackingKey||e.key===null)refreshProgress();});
 function rememberExport(format,{version,sourceKey,generatedAt,sheets=[]}){
  const scope=exportScope(),last=lastExport(format),previous=exportRecords().filter(r=>r.scope!==scope||r.format!==format);
  try{
   localStorage.setItem(trackingKey,JSON.stringify([{scope,format,version,sourceKey,generatedAt,sheets},...previous].slice(0,60)));
   receiptRevision++;
   if(last)try{localStorage.setItem(historyKey,JSON.stringify([last,...exportRecords(historyKey)].slice(0,60)));}catch{toast('本机存储不足，只保留最新回执');}
  }catch{return false;}
  window.FurnishDesignUI?.renderProjectFlow();
  return true;
 }
 let editorToken=0;
 function apply(fn){const next=current();fn(next);C.validate(next);mutate(()=>state.presentation=next);}
 const error=e=>{const target=$('#presentation-error');if(target)target.textContent=e.message;else toast(e.message);};
 function summary(){const p=current(),r=p.release;return `${r?esc(r.label)+' · ':''}${esc(C.releaseState(plan(),state))}`;}
 function records(){
  const doc=current(),progress=deliveryProgress(),key=C.documentKey(plan(),state),scope=exportScope();
  const receipts=exportRecords().filter(r=>r.scope===scope);
  const history=[...receipts,...exportRecords(historyKey).filter(r=>r.scope===scope)].sort((a,b)=>Date.parse(b.generatedAt)-Date.parse(a.generatedAt));
  const labels={'report-owner':'用户讲解版','report-contractor':'装修公司交底版','report-both':'完整方案'};
  function name(format){
   if(Object.hasOwn(labels,format))return labels[format];
   if(!format.startsWith('contractor-'))return format;
   return (format.startsWith('contractor-electrical-')?'灯控与电位':'施工全册')+' · '+format.split('-').pop().toUpperCase();
  }
  const stale=doc.pages.filter(page=>C.pageState(page,plan(),state).stale).length;
  openDialog({workspace:'delivery-records',title:'交付记录',wide:true,body:`<div class="delivery-ledger">
   <section><h3>当前交付版本</h3><strong>${summary()}</strong>
   <p>${doc.release?esc(new Date(doc.release.createdAt).toLocaleString()):'还没有记录版本'}</p>
   <button class="btn primary" id="record-version">记录交付版本</button></section>
   <section><h3>交付前复核</h3>
   <button class="btn" id="record-pages">讲解图待更新 ${stale} · 人工待确认 ${progress.manualPending}</button>
   <button class="btn" id="record-drawings">查看图页差异</button></section>
   <section><h3>本机最近生成 · ${receipts.length} 种成果</h3>
   <p>本机另保留最近 60 条历史回执，按项目与方案区分。生成记录不代表文件已发送。</p>
   ${receipts.length?`<table><thead><tr><th>成果</th><th>生成时间</th><th>版本</th><th>来源</th><th>图页复核</th></tr></thead><tbody>${history.map((r,i)=>`<tr><td>${esc(name(r.format))}</td><td>${esc(new Date(r.generatedAt).toLocaleString())}</td><td>${esc(String(r.version||'方案快照'))}</td><td>${r.sourceKey===key?'一致':'有变更'}</td><td>${r.sheets.length?`<button class="btn" data-receipt="${i}">对比当前 · ${r.sheets.length} 页</button>`:'—'}</td></tr>`).join('')}</tbody></table>`:'<p>暂无完整生成记录</p>'}</section></div>`,
   actions:[{label:'返回图册'}],onOpen:()=>{
    for(const b of document.querySelectorAll('[data-receipt]'))b.onclick=()=>{
     const r=history[b.dataset.receipt];
     const set=FurnishContractorExport.current(plan(),r.format.startsWith('contractor-electrical-'));
     const changes=FurnishContractorDrawings.sheetChanges(set.manifest.sheets,r.sheets);
     const labels={new:'新增',changed:'变更',removed:'移除'};
     const result=document.createElement('p');
     result.textContent=changes.filter(v=>labels[v.status]).map(v=>labels[v.status]+' '+v.number+' '+v.name).join('、')||'图页一致';
     b.parentElement.replaceChildren(result);
    };
    $('#record-version').onclick=()=>release(records);
    $('#record-pages').onclick=open;
    $('#record-drawings').onclick=()=>{closeDialog();$('#contractor-format')?.focus();};
   }});
 }
 // Escape and the title-bar close button follow the same return path as Back.
 function backToSlides(){
  const work=state,planId=PLAN.id;
  return ()=>{if($('#dlg').hidden&&state===work&&PLAN.id===planId)open();};
 }
 function preview(index=0,audience='both'){
  const p=current(),effective=plan(),pages=p.pages.filter(v=>audience==='both'||[audience,'both'].includes(v.audience));
  const page=pages[index],image=page?.capture&&!C.pageState(page,effective,state).stale?page.capture.image:null;
  openDialog({workspace:'delivery-presentation',onClose:backToSlides(),title:p.title||PLAN.name,body:`<div class="slide-preview">
    <select aria-label="阅读对象" id="slide-audience">${Object.entries(C.audiences).map(([id,label])=>`<option value="${id}" ${id===audience?'selected':''}>${esc(label)}</option>`).join('')}</select>
    <h2>${page?(index+1)+' / '+pages.length+'　'+esc(page.title):'没有适用的讲解页'}</h2>
    ${page?`<div>${image?`<img alt="${esc(page.title)}" src="${esc(image)}">`:'<p>未采集图片或图片待更新</p>'}
    <section>${Object.entries(C.fields).filter(([field])=>page[field]&&(audience!=='owner'||field!=='instruction')).map(([field,label])=>`<h3>${esc(label)}</h3><p>${esc(page[field])}</p>`).join('')}</section></div>`:''}</div>`,
   actions:[{label:'返回编辑',fn:()=>{open();return false;}}],
   onOpen:()=>{
    const screen=document.createElement('button');
    screen.className='btn';screen.textContent='全屏切换';
    screen.onclick=()=>toggleFullscreen();$('#dlgActions').append(screen);
    $('#slide-audience').onchange=e=>preview(0,e.target.value);
    for(const [step,label] of [[-1,'上一页'],[1,'下一页']]){
     const b=document.createElement('button');b.className='btn';b.textContent=label;b.disabled=!pages[index+step];
     b.onclick=()=>preview(index+step,audience);$('#dlgActions').append(b);
    }
   }});
 }
 function addView(){
  if(current().pages.length>=C.limits.pages)return toast('讲解页已达上限');
  editPage(undefined,false);$('#presentation-capture').click();
 }
 async function refreshPages(pages,button){
  const work=state,scope=exportScope(),key=C.documentKey(plan(),state),sourceKey=C.sourceKey(plan(),state);
  const results=new Map(),was3D=is3D(),dialog=document.createElement('dialog');
  dialog.className='slide-progress';dialog.oncancel=e=>e.preventDefault();
  document.body.append(dialog);dialog.showModal();
  try{
   try{
    for(const page of pages){
     dialog.textContent='按原视角更新 '+(results.size+1)+' / '+pages.length+'　'+page.title;
     if(!button.isConnected||state!==work||scope!==exportScope())throw Error('已退出讲解或切换方案');
     if(C.pageState(page,plan(),state).missing.length)throw Error(page.title+' 的关联对象已删除，请先修正关联');
     if(page.capture.kind==='2d')results.set(page.id,await capture('2d'));
     else{
      if(!is3D()){
       if(ui.planMode==='lighting'||ui.mA)throw Error('请先结束排灯或测量');
       await setView('3d');
      }
      const raw=await View3D.captureSlide(page.capture);
      if(!raw)throw Error('无法采集三维图');
      results.set(page.id,{...page.capture,image:await bitmap(raw),createdAt:new Date().toISOString(),sourceKey});
     }
    }
   }finally{if(!was3D&&is3D())await setView('2d');}
   if(!button.isConnected||work!==state||scope!==exportScope()||key!==C.documentKey(plan(),state))throw Error('讲解或方案已变更');
   apply(v=>{for(const page of v.pages)if(results.has(page.id))page.capture=results.get(page.id);});
   open();
  }catch(e){if(button.isConnected)error(Error('未更新图片 · '+e.message));}
  finally{dialog.close();dialog.remove();}
 }
 function mountPages(p,effective){
  const columns=$('.presentation-columns'),stage=document.createElement('section');
  stage.className='presentation-stage';
  columns.firstElementChild.after(stage);
  const stale=p.pages.filter(page=>C.pageState(page,effective,state).stale);
  const update=document.createElement('button');
  update.className='btn';update.id='refresh-slides';update.textContent='更新过期图片 · '+stale.length;
  update.disabled=!stale.length;update.onclick=()=>refreshPages(stale,update);
  $('#presentation-preview-show').after(update);
  stage.textContent='新增讲解页后，在此核对图片与说明。';
  p.pages.forEach((page,i)=>{
   const item=columns.querySelectorAll('ol li')[i],pick=document.createElement('button');
   pick.className='btn slide-pick';pick.textContent=(i+1)+'　'+page.title;
   item.querySelector('strong').replaceWith(pick);
   pick.onclick=()=>{
    for(const b of columns.querySelectorAll('.slide-pick'))b.setAttribute('aria-pressed',String(b===pick));
    stage.innerHTML=`<h3>${esc(page.title)}</h3>${page.capture?`<img alt="${esc(page.title)}" src="${esc(page.capture.image)}">`:'<p>未采集图片</p>'}
     ${Object.entries(C.fields).filter(([k])=>page[k]).map(([k,label])=>`<h4>${esc(label)}</h4><p>${esc(page[k])}</p>`).join('')}`;
    if(C.pageState(page,effective,state).stale){
     const one=document.createElement('button');one.className='btn';one.textContent='旧图 · 按原视角更新此页';
     one.onclick=()=>refreshPages([page],one);stage.querySelector('img').before(one);
    }
   };
   if(!i)pick.click();
  });
 }
 function open(){
  const p=current(),effective=plan();
  openDialog({workspace:'delivery-presentation',title:'方案讲解与视角',wide:true,body:`<div class="presentation"><p class="project-note">按“需求 → 做法 → 依据 → 取舍”组织讲解。三维视角在主画布调整后采集；平面图采集完整成果图。方案变更后旧图会标记待更新。</p><h3>${esc(p.title||PLAN.name+' · 设计讲解')}</h3><p class="presentation-copy">${esc(p.overview||'尚未填写设计目标。')}</p><p>${summary()}</p><div class="presentation-actions"><button class="btn" id="presentation-preview-show">演示预览</button><button class="btn" id="presentation-overview">编辑标题与目标</button><button class="btn" id="presentation-release">记录交付版本</button><button class="btn" id="presentation-export">导出交付成果</button></div><div class="presentation-columns"><section><h3>讲解页 <small>${p.pages.length} / ${C.limits.pages}</small></h3><button class="btn primary" id="presentation-add" ${p.pages.length>=C.limits.pages?'disabled':''}>新增讲解页</button><ol class="presentation-list">${p.pages.map((page,i)=>{const s=C.pageState(page,effective,state);return `<li><strong>${esc(page.title)}</strong><p>${esc(C.audiences[page.audience])} · ${page.capture?s.stale?'图片待更新':'已采集 '+page.capture.kind.toUpperCase():'未采集图片'}${s.missing.length?' · '+esc(s.missing.join('；')):''}</p><div class="presentation-actions"><button class="btn" data-page-edit="${esc(page.id)}">编辑／采图</button>${page.capture?.kind==='3d'?`<button class="btn" data-page-view="${esc(page.id)}">回到视角</button>`:''}<button class="btn" data-page-up="${esc(page.id)}" ${i===0?'disabled':''}>上移</button><button class="btn" data-page-down="${esc(page.id)}" ${i===p.pages.length-1?'disabled':''}>下移</button><button class="btn" data-page-delete="${esc(page.id)}">删除</button></div></li>`;}).join('')||'<li>每页说明一个设计重点，可关联房间和家具。</li>'}</ol></section><section><h3>待确认事项</h3><button class="btn" id="presentation-issue-add" ${p.issues.length>=C.limits.issues?'disabled':''}>新增待确认事项</button><ul class="presentation-list">${p.issues.map(i=>`<li><strong>${esc(i.text)}</strong><p>${esc(C.issueState(i,effective,state))} · ${esc(i.assignee||'责任方待定')}</p><div class="presentation-actions"><button class="btn" data-issue-edit="${esc(i.id)}">编辑／确认</button><button class="btn" data-issue-delete="${esc(i.id)}">删除</button></div></li>`).join('')||'<li>尚未记录人工待确认事项；自动空间核对另见成果报告。</li>'}</ul></section></div><p id="presentation-error" class="project-error" role="alert"></p></div>`,actions:[{label:'关闭'}],onOpen:()=>{
   mountPages(p,effective);
   $('#presentation-preview-show').onclick=()=>preview();
   $('#presentation-overview').onclick=overview;$('#presentation-release').onclick=release;$('#presentation-export').onclick=()=>FurnishDesignUI.delivery();$('#presentation-add').onclick=()=>editPage();$('#presentation-issue-add').onclick=()=>editIssue();
   for(const b of document.querySelectorAll('[data-page-edit]'))b.onclick=()=>editPage(b.dataset.pageEdit);
   for(const b of document.querySelectorAll('[data-page-view]'))b.onclick=async()=>{try{const page=current().pages.find(p=>p.id===b.dataset.pageView);closeDialog();await recall(page);}catch(e){error(e);}};
   for(const [attr,field] of [['page','pages'],['issue','issues']])for(const b of document.querySelectorAll(`[data-${attr}-delete]`))b.onclick=()=>{try{apply(v=>v[field]=v[field].filter(p=>p.id!==b.getAttribute(`data-${attr}-delete`)));open();}catch(e){error(e);}};
   for(const direction of ['up','down'])for(const b of document.querySelectorAll(`[data-page-${direction}]`))b.onclick=()=>{try{apply(v=>{const i=v.pages.findIndex(p=>p.id===b.getAttribute(`data-page-${direction}`)),j=i+(direction==='up'?-1:1);if(i<0||j<0||j>=v.pages.length)return;[v.pages[i],v.pages[j]]=[v.pages[j],v.pages[i]];});open();}catch(e){error(e);}};
   for(const b of document.querySelectorAll('[data-issue-edit]'))b.onclick=()=>editIssue(b.dataset.issueEdit);
  }});
 }
 function overview(){const p=current();openDialog({workspace:'delivery-presentation',onClose:backToSlides(),title:'设计目标与标题',body:`<div class="presentation-form"><label>讲解标题<input id="presentation-title" maxlength="100" value="${esc(p.title)}"></label><label>居住需求与整体设计目标<textarea id="presentation-overview-text" maxlength="3000" rows="7">${esc(p.overview)}</textarea></label></div><p id="presentation-error" class="project-error" role="alert"></p>`,actions:[{label:'返回',fn:()=>{open();return false;}},{label:'保存',cls:'primary',fn:()=>{try{apply(v=>{v.title=$('#presentation-title').value;v.overview=$('#presentation-overview-text').value;});open();}catch(e){error(e);}return false;}}]});}
 const drawingWorkspace=()=>$('#dlg.stage-workspace:not([hidden])')?.dataset.workspaceAction||'delivery-draw';
 function release(onReturn){
  const p=current(),returnTo=typeof onReturn==='function'?onReturn:open;
  const source=state,caseId=FurnishDesign.activeDesign(store,PLAN.id)?.id,sourceKey=C.documentKey(plan(),state);
  openDialog({workspace:onReturn?drawingWorkspace():'delivery-presentation',title:'记录交付版本',body:`<p>记录当前方案及讲解内容。导出时可识别此版本。后续编辑会提示版本内容已变更。</p><label>版本名称<input id="presentation-version" maxlength="80" placeholder="例如：V1 · 初步确认" value="${esc(p.release?.label||'')}"></label><p id="presentation-error" class="project-error" role="alert"></p>`,
   actions:[{label:'返回',fn:()=>{returnTo();return false;}},{label:'记录当前版本',cls:'primary',fn:()=>{
    try{
     if(state!==source||caseId!==FurnishDesign.activeDesign(store,PLAN.id)?.id||sourceKey!==C.documentKey(plan(),state))throw Error('方案已变化，请返回后重新记录版本。');
     const label=$('#presentation-version').value.trim();
     apply(v=>{v.release={label,createdAt:new Date().toISOString(),sourceKey};});
     returnTo();
    }catch(e){error(e);}
    return false;
   }}]});
 }
 async function bitmap(source){const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('无法读取当前画布图像'));image.src=source;});const canvas=document.createElement('canvas'),ratio=Math.min(1,1280/image.width,960/image.height);canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);for(const quality of [.86,.72,.55]){const result=canvas.toDataURL('image/jpeg',quality);if(result.length<=C.limits.image)return result;}throw Error('当前图片过大，请缩小视口后重新采集');}
 async function capture(kind=sceneInput()?'3d':'2d'){
  const activePlan=PLAN.id,work=state,sourceKey=C.sourceKey(plan(),state),scene=clone(FurnishDesign.sceneSettings(state.scene3d));let image,camera;
  if(kind==='3d'){await View3D.automationReady();const c=await View3D.automationCamera();if(!c)throw Error('三维视角尚未就绪');camera={mode:c.mode,position:c.position,target:c.target,horizontalFov:c.horizontalFov,focusIds:c.focusIds};image=View3D.image();if(!image)throw Error('请结束临时预览后重新采集');}
  else {const prepared=preparePlanSVG({light:true,visibleLayers:false}),s=prepared.svg,size=FurnishDrawing.rasterSize(prepared.bounds);s.setAttribute('width',size.width);s.setAttribute('height',size.height);image='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(s));}
  image=await bitmap(image);
  if(PLAN.id!==activePlan||state!==work||sourceKey!==C.sourceKey(plan(),state)||JSON.stringify(scene)!==JSON.stringify(FurnishDesign.sceneSettings(state.scene3d)))throw Error('采集期间方案发生变化，请重新采集');
  return {kind,image,sourceKey,createdAt:new Date().toISOString(),...(camera?{camera,scene}:{} )};
 }
 async function recall(page){
  const c=page?.capture;if(c?.kind!=='3d')throw Error('本页没有保存三维视角');const activePlan=PLAN.id;
  if(c.camera.focusIds?.some(id=>!getF(id)))throw Error('取景对象已删除，请重新采集视角');
  if($('#delivery-workspace:not([hidden])'))FurnishDesignUI.showStage('design');
  await setView('3d');if(PLAN.id!==activePlan)throw Error('方案已切换，请重新选择讲解页');
  if(JSON.stringify(FurnishDesign.sceneSettings(state.scene3d))!==JSON.stringify(c.scene))mutate(()=>state.scene3d=clone(c.scene));
  await View3D.automationCamera(c.camera);toast('已恢复讲解视角；窗口比例变化时画面范围可能不同');
 }
 function editPage(id,fromSlides=true){
  const existing=current().pages.find(p=>p.id===id),draft=clone(existing||C.page(uid())),effective=plan(),token=++editorToken;let busy=false;
  const roomOptions=[['','全屋／未关联'],...(effective.rooms||[]).map(r=>[r.id,state.rooms[r.id]?.name||r.name])];if(draft.roomId&&!roomOptions.some(r=>r[0]===draft.roomId))roomOptions.push([draft.roomId,'已删除房间：'+draft.roomId]);
  openDialog({workspace:fromSlides?'delivery-presentation':'design-experience',onClose:fromSlides?backToSlides():undefined,title:existing?'编辑讲解页':'新增讲解页',wide:true,body:`<div class="presentation-form"><label>标题<input id="presentation-page-title" maxlength="100" value="${esc(draft.title)}"></label><div class="project-grid"><label>阅读对象<select id="presentation-audience">${Object.entries(C.audiences).map(([key,name])=>`<option value="${key}" ${draft.audience===key?'selected':''}>${name}</option>`).join('')}</select></label><label>关联房间<select id="presentation-room">${roomOptions.map(([key,name])=>`<option value="${esc(key)}" ${draft.roomId===key?'selected':''}>${esc(name)}</option>`).join('')}</select></label></div><fieldset><legend>关联家具（使用方案内稳定编号）</legend><div class="presentation-references">${state.furniture.map(f=>`<label><input type="checkbox" data-presentation-furniture="${esc(f.id)}" ${draft.furnitureIds.includes(f.id)?'checked':''}> ${esc(f.name)} <small>${esc(f.id)}</small></label>`).join('')||'暂无家具'}${draft.furnitureIds.filter(id=>!getF(id)).map(id=>`<label><input type="checkbox" data-presentation-furniture="${esc(id)}" checked> 已删除家具：${esc(id)}</label>`).join('')}</div></fieldset>${Object.entries(C.fields).map(([key,name])=>`<label>${name}<textarea id="presentation-${key}" maxlength="3000" rows="3">${esc(draft[key])}</textarea></label>`).join('')}<div class="presentation-actions"><button class="btn" id="presentation-capture">采集当前${is3D()?'三维视角':'平面图'}</button><button class="btn" id="presentation-remove-image">移除图片</button></div><p class="muted">采集主画布的正式模型，不包含本编辑面板。视角请先在主画布调整；图片保存时压缩，最多 24 页、总计 6 MB。</p><div id="presentation-preview"></div></div><p id="presentation-error" class="project-error" role="alert"></p>`,actions:[{label:'返回',fn:()=>{++editorToken;open();return false;}},{label:'保存讲解页',cls:'primary',fn:()=>{
   if(busy){error(Error('图片仍在采集中，请稍候'));return false;}
   try{draft.title=$('#presentation-page-title').value.trim();draft.audience=$('#presentation-audience').value;draft.roomId=$('#presentation-room').value;draft.furnitureIds=[...document.querySelectorAll('[data-presentation-furniture]:checked')].map(b=>b.dataset.presentationFurniture);for(const key of Object.keys(C.fields))draft[key]=$('#presentation-'+key).value;apply(v=>{const i=v.pages.findIndex(p=>p.id===draft.id);if(i<0)v.pages.push(draft);else v.pages[i]=draft;});++editorToken;open();}catch(e){error(e);}return false;
  }}],onOpen:()=>{
   const preview=()=>{const stale=C.pageState(draft,plan(),state).stale;$('#presentation-preview').innerHTML=draft.capture?`<p>${stale?'方案已变更，图片待更新':'已采集'} · ${esc(new Date(draft.capture.createdAt).toLocaleString())}</p><img class="presentation-preview" src="${draft.capture.image}" alt="讲解页图片预览">`:'<p class="muted">尚未采集图片，可先保存文字。</p>';};preview();
   $('#presentation-remove-image').onclick=()=>{delete draft.capture;preview();};
   $('#presentation-capture').onclick=async()=>{if(busy)return;busy=true;const button=$('#presentation-capture');button.disabled=true;button.textContent='正在采集…';try{const captured=await capture();if(token!==editorToken||!document.contains(button))return;draft.capture=captured;preview();}catch(e){if(token===editorToken&&document.contains(button))error(e);}finally{busy=false;if(document.contains(button)){button.disabled=false;button.textContent='重新采集当前画布';}}};
  }});
 }
 function editIssue(id,onReturn){const returnTo=onReturn||open,i=current().issues.find(i=>i.id===id)||{id:uid(),text:'',assignee:'',basis:'',status:'pending'};openDialog({workspace:onReturn?drawingWorkspace():'delivery-presentation',title:'交付待确认事项',onClose:onReturn,body:`<div class="presentation-form"><label>事项<textarea id="presentation-issue-text" maxlength="2000" rows="3">${esc(i.text)}</textarea></label><label>责任方<input id="presentation-assignee" maxlength="200" value="${esc(i.assignee)}" placeholder="用户／装修公司／厂家／设计师"></label><label>依据／确认结论<textarea id="presentation-issue-basis" maxlength="2000" rows="3">${esc(i.basis)}</textarea></label><label>状态<select id="presentation-issue-status"><option value="pending">待确认</option><option value="confirmed" ${i.status==='confirmed'?'selected':''}>确认当前方案</option></select></label><p class="muted">选择确认须填写依据；方案数据变化后需重新确认，不代替自动空间核对。</p></div><p id="presentation-error" class="project-error" role="alert"></p>`,actions:[{label:'返回',fn:()=>{returnTo();return false;}},{label:'保存事项',cls:'primary',fn:()=>{try{const status=$('#presentation-issue-status').value,next={id:i.id,text:$('#presentation-issue-text').value.trim(),assignee:$('#presentation-assignee').value,basis:$('#presentation-issue-basis').value,status,...(status==='confirmed'?{reviewKey:C.sourceKey(plan(),state)}:{})};apply(v=>{const index=v.issues.findIndex(i=>i.id===next.id);if(index<0)v.issues.push(next);else v.issues[index]=next;});returnTo();}catch(e){error(e);}return false;}}]});}
 function reportSection(audience='both'){
  const p=current(),effective=plan(),stamp=new Date().toISOString(),key=C.documentKey(effective,state),design=FurnishDesign.activeDesign(store,PLAN.id),text=s=>esc(s).replace(/\n/g,'<br>');
  const pages=p.pages.filter(page=>audience==='both'||page.audience==='both'||page.audience===audience);
  return `<section class="presentation-report"><h2>${esc(p.title||'设计思路与交付说明')}</h2><p>${text(p.overview||'尚未填写整体设计目标。')}</p><p class="note">阅读对象：${esc(C.audiences[audience]||C.audiences.both)} · 交付版本：${esc(p.release?.sourceKey===key?p.release.label:'当前方案快照')} · ${esc(C.releaseState(effective,state))}<br>版本记录时间：${esc(p.release?.createdAt||'未记录')}<br>导出时间：${stamp} · 内容校验标识：${key}<br>项目：${esc(PLAN.name)}（${esc(PLAN.id)}） · 方案：${esc(design?.name||'当前布置')}${design?'（'+esc(design.id)+'）':''}<br>尺寸单位 mm；本成果用于方案说明与设计交底，施工尺寸和节点由相应责任方复核。</p>${pages.map((page,index)=>{
   const s=C.pageState(page,effective,state),room=effective.rooms?.find(r=>r.id===page.roomId),refs=page.furnitureIds.map(id=>{const f=getF(id);return f?f.name+' ['+id+']':'已删除对象 ['+id+']';});
   return `<article class="presentation-page"><h2>${index+1}. ${esc(page.title)}</h2><p class="note">讲解页编号：${esc(page.id)}${room?' · 房间：'+esc(state.rooms[room.id]?.name||room.name):''}${refs.length?'<br>关联家具：'+esc(refs.join('、')):''}</p>${s.missing.length?'<p class="presentation-warning">'+esc(s.missing.join('；'))+'</p>':''}${page.capture?(s.stale?'<p class="presentation-warning">方案已变更，本页图片待重新采集；旧图未作为当前方案展示。</p>':`<figure><img src="${page.capture.image}" alt="${esc(page.title)}"><figcaption>${page.capture.kind==='3d'?'三维示意':'平面布置'} · 采集时间 ${esc(page.capture.createdAt)}；以尺寸标注及确认资料为准。</figcaption></figure>`):'<p class="note">本页尚未采集图片。</p>'}${Object.entries(C.fields).filter(([field])=>audience!=='owner'||field!=='instruction').filter(([field])=>page[field]).map(([field,label])=>`<h3>${label}</h3><p>${text(page[field])}</p>`).join('')}</article>`;
  }).join('')}<h2>人工待确认事项</h2>${p.issues.length?`<table><thead><tr><th>编号／事项</th><th>责任方</th><th>状态</th><th>依据／结论</th></tr></thead><tbody>${p.issues.map(i=>`<tr><td>${esc(i.id)}<br>${text(i.text)}</td><td>${esc(i.assignee||'待定')}</td><td>${esc(C.issueState(i,effective,state))}</td><td>${text(i.basis||'尚未记录')}</td></tr>`).join('')}</tbody></table>`:'<p>尚未记录人工事项；不表示全部施工条件已经确认。</p>'}</section>`;
 }
 window.FurnishPresentationUI={open,records,addView,release,editIssue,capture,recall,reportSection,lastExport,rememberExport,deliveryProgress,forgetExports:()=>{localStorage.removeItem(trackingKey);localStorage.removeItem(historyKey);refreshProgress();}};
})();
