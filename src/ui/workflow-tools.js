/* Current-work UI adapters; mutations use the existing history/save channel. */
(function(){
'use strict';
const P=FurnishProject,W=FurnishWallDistance,t=(zh,en)=>tr(zh,en);
function installPaneResize(right=false){
 const field=right?'panelWidth':'libraryWidth',variable=right?'--panel-w':'--lib-w',sign=right?-1:1;
 const defaultWidth=right?282:248,minimum=right?282:248;
 const app=$('.app'),lib=$(right?'aside.right':'aside.lib'),handle=document.createElement('div');
 handle.id=right?'properties-resize':'library-resize';handle.tabIndex=0;handle.setAttribute('role','separator');handle.setAttribute('aria-orientation','vertical');
 handle.setAttribute('aria-label',right?t('调整属性宽度','Resize properties'):t('调整工具栏宽度','Resize tools'));handle.title=t('拖动调整宽度；方向键微调；双击恢复默认','Drag to resize; arrow keys to adjust; double-click to reset');app.append(handle);
 let drag=null;
 const pref=()=>field+'-'+($('#workspace-tools')?.dataset.section||'design-canvas');
 const preferred=()=>Number.isFinite(panes[pref()])?panes[pref()]:Number.isFinite(panes[field])?panes[field]:defaultWidth;
 addEventListener('workspace-section',()=>{finish(false);position();});
 const bounds=()=>{
  const css=getComputedStyle(app);
  const other=app.classList.contains(right?'hide-lib':'hide-panel')?0:parseFloat(css.getPropertyValue(right?'--lib-w':'--panel-w'));
  const layers=app.classList.contains('layers-open')&&!app.classList.contains('layers-overlay')?260:0;
  return {min:minimum,max:Math.max(minimum,Math.min(640,app.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)-other-layers-520))};
 };
 const set=value=>{const b=bounds(),width=Math.round(Math.max(b.min,Math.min(b.max,value)));app.style.setProperty(variable,width+'px');handle.setAttribute('aria-valuemin',b.min);handle.setAttribute('aria-valuemax',b.max);handle.setAttribute('aria-valuenow',width);return width;};
 const remember=()=>{try{localStorage.setItem(PANES,JSON.stringify(panes));}catch{}};
 const position=()=>{if(narrow())return;set(drag?drag.width:preferred());const r=lib.getBoundingClientRect();handle.style.left=((right?r.left:r.right)+sign*parseFloat(getComputedStyle(lib)[right?'marginLeft':'marginRight'])/2-6)+'px';handle.style.top=(r.top+10)+'px';handle.style.height=Math.max(0,r.height-20)+'px';};
 const finish=commit=>{if(!drag)return;const current=drag;drag=null;app.classList.remove('library-resizing');if(commit){panes[pref()]=current.width;remember();}set(preferred());if(handle.hasPointerCapture(current.id))handle.releasePointerCapture(current.id);};
 handle.onpointerdown=e=>{if(e.button!==0||narrow())return;e.preventDefault();const width=parseFloat(getComputedStyle(app).getPropertyValue(variable));drag={id:e.pointerId,x:e.clientX,start:width,width};app.classList.add('library-resizing');handle.setPointerCapture(e.pointerId);handle.focus();};
 handle.onpointermove=e=>{if(drag&&e.pointerId===drag.id)drag.width=set(drag.start+sign*(e.clientX-drag.x));};
 handle.onpointerup=()=>finish(true);handle.onpointercancel=handle.onlostpointercapture=()=>finish(false);
 handle.onkeydown=e=>{if(e.key==='Escape'&&drag){e.preventDefault();e.stopPropagation();finish(false);return;}if(narrow()||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();e.stopPropagation();const b=bounds();panes[pref()]=set(e.key==='Home'?b.min:e.key==='End'?b.max:Number(handle.getAttribute('aria-valuenow'))+sign*(e.key==='ArrowRight'?1:-1)*(e.shiftKey?50:10));remember();};
 handle.ondblclick=()=>{finish(false);panes[pref()]=defaultWidth;set(defaultWidth);remember();};
 new ResizeObserver(position).observe(lib);new MutationObserver(position).observe(app,{attributes:true,attributeFilter:['class']});
 addEventListener('resize',()=>{finish(false);position();});position();
}
let checkGeneration=0;
let checkTimer=0,checkKey='',issues=[],checking=true,checkError='',proposal=null;
const effective=()=>P.effectivePlan(PLAN,state),kindName={confirmed:['已确认价','Confirmed'],reference:['参考价','Reference'],missing:['未填写','Missing']};
function basisHTML(){
 const basis=P.priceBasis(effective(),state,MATS,priceOf);
 return `<div class="price-summary"><b>${t('商品与材料估算价格','Product and material estimate prices')}</b><div class="price-counts">${Object.entries(basis.totals).map(([k,v])=>`<span>${t(...kindName[k])} ${v.count} ${t('项','items')} · ${yen(v.amount)}</span>`).join('')}</div><p class="muted">${t('此处核对商品资料及材料估算使用的价格。工程预算合计按表内单价计算。','Review product prices and material estimates here. The project budget uses its own recorded unit prices.')}</p><div class="actions"><button class="btn" data-price-details>${t('按价格依据查看','View price basis')}</button><button class="btn" data-purchase-ledger>${t('采购订单与到货','Orders and receipts')}</button><button class="btn" data-material-specs>${t('材料采购规格','Material purchasing')}</button></div></div>`;
}
function priceDetails(onClose,filter='all'){
 const basis=P.priceBasis(effective(),state,MATS,priceOf);
 openDialog({workspace:'design-budget',onClose,title:t('商品与材料估算价格','Product and material estimate prices'),wide:true,body:`${basisHTML()}<div class="space-filters">${['all','confirmed','reference','missing'].map(k=>`<button class="btn" data-price-filter="${k}">${k==='all'?t('全部','All'):t(...kindName[k])}</button>`).join('')}</div><div id="price-basis-rows"></div>`,actions:[{label:onClose?t('返回','Back'):t('关闭','Close')}],onOpen:()=>{
  // Keep the source view when drilling into the price summary.
  $('#dlgBody [data-price-details]').remove();
  const returnToPrices=()=>{if($('#dlg').hidden)priceDetails(onClose,filter);};
  if(onClose)$('#dlgBody [data-purchase-ledger]').onclick=e=>{
   e.stopPropagation();
   closeDialog({returnToPrevious:false});
   onClose('orders');
  };
  $('#dlgBody [data-material-specs]').onclick=e=>{
   e.stopPropagation();
   materialSpecs(returnToPrices);
  };
  const show=k=>{filter=k;$('#price-basis-rows').innerHTML=basis.items.filter(v=>k==='all'||v.status===k).map((v,i)=>`<article class="space-card"><b>${esc(nm(v.name))}</b><p>${t(...kindName[v.status])}${v.status==='missing'?'':' · '+P.purchaseMoney(v.amount,2)}</p><button class="btn" data-basis-item="${basis.items.indexOf(v)}">${v.kind==='furniture'?t('定位并编辑资料','Locate and edit'):t('编辑预算参数','Edit budget')}</button></article>`).join('')||`<p>${t('没有此类项目','No items in this category')}</p>`;document.querySelectorAll('[data-price-filter]').forEach(b=>b.classList.toggle('on',b.dataset.priceFilter===k));document.querySelectorAll('[data-basis-item]').forEach(b=>b.onclick=()=>{
    const item=basis.items[+b.dataset.basisItem];
    closeDialog({returnToPrevious:false});
    if(item.kind==='furniture'){
     focusItem(item.id);
     if(item.component)drawer('panel',true);
     else FurnishWorkspace.open('products',{productId:item.id,onClose:returnToPrices});
    }else if(onClose)onClose('budget');
    else FurnishWorkspace.open('budget');
   });
  };
  document.querySelectorAll('[data-price-filter]').forEach(b=>b.onclick=()=>show(b.dataset.priceFilter));
  show(filter);
 }});
}
function materialRoomHTML(m){const p=m.procurement;return `<p>${t('采购面积余量','Purchase-area surplus')} ${m.surplusArea.toFixed(2)} m²${p.spec?` · ${t('整箱多出','Extra pieces from packs')} ${m.surplusPieces} ${t('片','pieces')}`:''}</p><details open><summary>${t('按房间核对用量','Room quantities')}</summary><table class="material-room-table"><thead><tr><th>${t('房间','Room')}</th><th>${t('净面积','Net m²')}</th><th>${t('含损耗','With waste m²')}</th><th>${t('参考片数','Pieces for review')}</th></tr></thead><tbody>${m.rooms.map(r=>`<tr><td>${esc(nm(r.name))}</td><td>${r.area.toFixed(2)}</td><td>${r.required.toFixed(2)}</td><td>${r.pieces??'—'}</td></tr>`).join('')}</tbody></table><p class="muted">${t('同材料按全屋合并取整箱数；房间片数供分区核对，不重复累加取整箱数。','Pack rounding combines the material across rooms. Room piece counts are for review, not separate pack orders.')}</p></details>`;}
function exportRoomMaterials(){const rows=[[t('材料','Material'),t('房间','Room'),t('净面积 m²','Net m²'),t('含损耗 m²','Required m²'),t('参考片数','Review pieces'),t('全屋采购箱数','Whole-home packs'),t('全屋实购面积 m²','Whole-home purchase m²'),t('全屋采购面积余量 m²','Whole-home surplus m²')]];for(const m of P.materialBreakdown(effective(),state,MATS,priceOf)){rows.push([nm(MATS[m.m].name),t('全屋合并采购','Whole-home order'),m.a.toFixed(3),m.procurement.required.toFixed(3),m.procurement.pieces??'',m.procurement.packs??'',m.procurement.purchased.toFixed(3),m.surplusArea.toFixed(3)]);for(const r of m.rooms)rows.push([nm(MATS[m.m].name),nm(r.name),r.area.toFixed(3),r.required.toFixed(3),r.pieces??'','','','']);}download(PLAN.name+'-room-materials.csv',new Blob([P.csv(rows)],{type:'text/csv;charset=utf-8'}));}
function materialSpecs(onClose){
 const drafts=new Map(),keys=['length','width','pack','waste','unit','price'];
 let active,initial;
 const values=()=>keys.map(key=>$('#material-'+key).value);
 function load(){
  const select=$('#material-select'),rates=P.pricing(state.pricing);
  active=select.value;
  const spec=rates.materialSpecs?.[active];
  initial=keys.map(key=>String(key==='price'?rates.materials[active]??'':spec?.[key]??(key==='unit'?'m2':'')));
  const fields=drafts.get(active)||initial;
  keys.forEach((key,i)=>$('#material-'+key).value=fields[i]);
  preview();
 }
 function change(){
  const fields=values();
  if(fields.every((value,i)=>value===initial[i]))drafts.delete(active);
  else drafts.set(active,fields);
  const option=$('#material-select').selectedOptions[0];
  option.textContent=nm(MATS[active].name)+(drafts.has(active)?t(' · 未应用',' · Pending'):'');
  preview();
 }
 function commit(next){
  mutate(()=>state.pricing=next);
  drafts.delete(active);
  if(!drafts.size)return true;
  const select=$('#material-select');
  select.selectedOptions[0].textContent=nm(MATS[active].name);
  select.value=drafts.keys().next().value;
  load();select.focus();
  toast(t('已应用当前材料，请核对下一份草稿','Applied. Review the next pending material.'));
  return false;
 }
 openDialog({workspace:'design-budget',onClose,title:t('材料采购规格与计价','Material purchasing and pricing'),wide:true,body:`<p>${t('面积法估算片数与整箱采购量；不包含铺排、切割和余料复用。未填写规格沿用原平方米估算。长宽单位 mm。','Area-based piece and pack estimates; no cutting or offcut optimization. Missing specs preserve square-metre estimates. Dimensions are in mm.')}</p><label>${t('材料','Material')}<select id="material-select">${Object.entries(MATS).map(([id,m])=>`<option value="${id}">${esc(nm(m.name))}</option>`).join('')}</select></label><div class="project-grid"><label>${t('单片长 mm','Piece length mm')}<input id="material-length" type="number" min="10" max="20000"></label><label>${t('单片宽 mm','Piece width mm')}<input id="material-width" type="number" min="10" max="20000"></label><label>${t('每箱片数（可留空）','Pieces per pack (optional)')}<input id="material-pack" type="number" min="1" max="10000" step="1"></label><label>${t('本材料损耗 %（留空沿用全局）','Waste % (blank inherits global)')}<input id="material-waste" type="number" min="0" max="100"></label><label>${t('计价单位','Price unit')}<select id="material-unit"><option value="m2">m²</option><option value="piece">${t('片','Piece')}</option><option value="pack">${t('箱','Pack')}</option></select></label><label>${t('对应单位单价（留空使用平方米参考价）','Unit price (blank uses reference per m²)')}<input id="material-price" type="number" min="0" max="10000000" step="0.01"></label></div><p id="material-error" role="alert"></p><div id="material-estimate" class="material-estimate" role="status"></div><button class="btn" id="material-room-csv">${t('导出已保存房间用量 CSV','Export saved room quantities CSV')}</button>`,actions:[{label:t('取消','Cancel')},{label:t('恢复此材料面积法','Restore area estimate'),fn:()=>{const next=P.pricing(state.pricing);if(next.materialSpecs)delete next.materialSpecs[active];delete next.materials[active];if(state.pricing?.paintPrice===undefined)delete next.paintPrice;return commit(next);}},{label:t('应用当前材料规格','Apply current material'),cls:'primary',fn:()=>{try{const next=read();P.estimate(effective(),{...state,pricing:next},MATS,priceOf);return commit(next);}catch(e){$('#material-error').textContent=e.message;return false;}}}],onOpen:()=>{
  $('#material-room-csv').onclick=exportRoomMaterials;
  document.querySelectorAll('#dlgBody input,#material-unit').forEach(el=>el.oninput=change);
  $('#material-select').onchange=load;load();
 }});
 function read(){const next=P.pricing(state.pricing),value=id=>{const s=$('#material-'+id).value.trim();return s===''?undefined:Number(s);},length=value('length'),width=value('width'),unit=$('#material-unit').value,price=value('price');next.materialSpecs={...next.materialSpecs};
  if(length===undefined&&width===undefined){delete next.materialSpecs[active];if(unit!=='m2')throw Error(t('按片／箱计价须填写长宽','Piece/pack pricing requires dimensions'));}
  else next.materialSpecs[active]={length,width,unit,...Object.fromEntries(['pack','waste'].map(k=>[k,value(k)]).filter(([,v])=>v!==undefined))};
  if(price===undefined){delete next.materials[active];if(unit!=='m2')throw Error(t('请填写对应片／箱单价','Enter the price per piece/pack'));}else next.materials[active]=price;
  const checked=P.pricing(next);if(state.pricing?.paintPrice===undefined)delete checked.paintPrice;return checked;
 }
 function preview(){try{const m=P.materialBreakdown(effective(),{...state,pricing:read()},MATS,priceOf).find(v=>v.m===active),p=m?.procurement;$('#material-error').textContent='';$('#material-estimate').innerHTML=p?`<p>${t('净面积','Net area')} ${m.a.toFixed(2)} m² → ${t('含损耗','With waste')} ${p.required.toFixed(2)} m²${p.pieces!==undefined?` → ${p.pieces} ${t('片','pieces')}${p.packs!==null?` → ${p.packs} ${t('箱','packs')}`:''}`:''}</p><p>${t('预计采购面积','Purchase area')} ${p.purchased.toFixed(2)} m² · ${t('金额','Cost')} ${yen(m.c)}</p>${materialRoomHTML(m)}`:`<p>${t('此材料尚未用于当前方案，保存后在使用时计算。','This material is not used yet; quantities appear when used.')}</p>`;}catch(e){$('#material-error').textContent=e.message;$('#material-estimate').innerHTML='';}}
}
const checkSignature=plan=>P.checkFingerprint({},plan,state.furniture,state.spaceThreshold||800)+JSON.stringify([state.spaceIgnored||[],state.furniture.map(f=>[f.name,FurnishProducts.modelError(f)]),plan.rooms.map(r=>r.name),(plan.doors||[]).map(d=>d.name),(plan.ceilings?.items||[]).map(c=>c.name)]);
function issueExplanation(v){const e=P.explainIssue(v);return `<small class="issue-kind">${esc(e.category)} · ${esc(e.status)}</small><details><summary>${t('如何核对','How to review')}</summary><p>${esc(e.action)}</p></details>`;}
function spaceCounts(){return {unresolved:issues.filter(v=>!v.ignored&&!v.pending).length,pending:issues.filter(v=>!v.ignored&&v.pending).length,accepted:issues.filter(v=>v.ignored).length};}
function reviewSummary(){const c=spaceCounts();return `<h3>${t('方案待办','Design review')}</h3><div class="review-counts">${[['unresolved','需处理','To review'],['pending','信息不足','Missing info'],['accepted','已核对','Accepted']].map(([id,zh,en])=>`<button class="btn" data-review-filter="${id}"><b>${checking||checkError?'—':c[id]}</b><span>${t(zh,en)}</span></button>`).join('')}</div><p class="muted small">${t('含实体重叠、开启预留和候选通道间隙，按事项计数；信息不足不代表已通过。','Counts cover solid overlaps, opening clearances and candidate gaps; missing information does not mean a pass.')}</p>`;}
function syncBadge(){
 const c=spaceCounts(),badge=$('#space-status');
 badge.innerHTML=ico('warn')+(checking?t('空间核对 · 更新中…','Space checks · Updating…'):checkError?t('空间核对待修复','Space checks need repair'):t(`空间核对 · 需处理 ${c.unresolved} · 信息不足 ${c.pending}`,`Space checks · To review ${c.unresolved} · Missing info ${c.pending}`));
 badge.title=checkError||t('查看冲突、未知信息和已核对事项','Review conflicts, missing information and reviewed findings');
 const summary=$('#panel .review-summary');if(summary)summary.innerHTML=reviewSummary();
 window.FurnishDesignUI?.renderProjectFlow();
}
function reviewPanelOpen(){return ui.tab==='space'&&(!ui.sel||ui.panelScope==='design');}
function issueCard(v){
 return `<article class="space-card ${v.ignored?'accepted':v.pending?'pending':''}"><b>${esc(nm(v.name))}</b>${issueExplanation(v)}<p>${esc(v.message)}</p><div class="actions"><button class="btn" data-space-locate="${issues.indexOf(v)}">${t('定位','Locate')}</button>${v.beamId?`<button class="btn" data-space-beam-edit="${esc(v.beamId)}">${t('核对梁高','Review beam height')}</button>`:''}<button class="btn" data-space-accept="${issues.indexOf(v)}">${v.ignored?t('恢复提示','Restore warning'):t('确认后忽略','Accept after review')}</button>${!v.ignored&&['wall','outside'].includes(v.kind)?`<button class="btn" data-space-propose="${v.id}">${t('预览整理建议','Preview relocation')}</button>`:''}</div></article>`;
}
function spacePanel(){
 const filter=ui.spaceFilter||'unresolved',rows=issues.filter(v=>filter==='all'||(v.ignored?'accepted':v.pending?'pending':'unresolved')===filter);
 const indexed=$('#workspace-tools')?.dataset.section==='design-space'&&!$('.app').classList.contains('hide-lib');
 return `<div class="tabs"><button class="tab" data-tab="overview" aria-pressed="false">${t('概览','Overview')}</button><button class="tab on" data-tab="space" aria-pressed="true">${t('空间核对','Space checks')}</button></div><section><h3>${t('空间核对','Space checks')}</h3><p class="muted">${t('候选间隙扫描不等于完整通行路径判断。高度未知单列待确认，核对记录随几何变化失效。','Candidate gaps are not route validation. Unknown heights need confirmation; geometry changes invalidate accepted checks.')}</p><div class="actions"><button class="btn" data-living-open>方案体检与排灯</button><button class="btn" data-space-full>${t('阈值与完整检查','Threshold and full check')}</button></div><div class="space-filters" role="group" aria-label="${t('按核对状态筛选','Filter by review status')}">${[['unresolved','需处理','To review'],['pending','信息不足','Missing info'],['accepted','已核对','Accepted'],['all','全部','All']].map(([id,zh,en])=>`<button class="btn" data-space-filter="${id}" aria-pressed="${filter===id}">${t(zh,en)} ${checking||checkError?'—':id==='all'?issues.length:spaceCounts()[id]}</button>`).join('')}</div><div class="space-cards">${checking?`<p role="status">${t('正在更新…','Updating…')}</p>`:checkError?`<p role="alert">${esc(checkError)}</p>`:(indexed?rows.slice(0,1):rows).map(issueCard).join('')||`<p>${t('此分类没有事项','No items in this category')}</p>`}</div></section>`;
}
function openFullSpace(){FurnishWorkspace.open('space');$('#space-run').click();}
function openSpace(){
 if(FurnishElectricalUI.active())return openFullSpace();
 if(checkError)afterRender();ui.panelScope='design';ui.tab='space';renderPanel();drawer('panel',true);
}
function propose(id){
 const source=snap(),planId=PLAN.id,plan=effective(),next=FurnishPlacementSuggestions.suggest(plan,state,id),f=getF(id);
 if(!next)return toast(t('未找到通过当前检查的候选位置；锁定、编组或关联设备请手动调整。','No checked candidate found; move locked, grouped or linked items manually.'));
 proposal=next;let g=$('#gProposal');if(!g){g=document.createElementNS(svg.namespaceURI,'g');g.id='gProposal';svg.append(g);}g.innerHTML=`<polygon points="${P.polygon({...f,...next}).map(p=>p.join(',')).join(' ')}" fill="rgba(14,143,131,.18)" stroke="#0e8f83" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
 const b=plan.bounds,preview=`<svg class="planning-preview" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">${plan.walls.map(w=>`<rect x="${w[0]}" y="${w[1]}" width="${w[2]-w[0]}" height="${w[3]-w[1]}" fill="#888"/>`).join('')}<polygon points="${P.polygon(f).map(p=>p.join(',')).join(' ')}" fill="#eec5b9"/><polygon points="${P.polygon({...f,...next}).map(p=>p.join(',')).join(' ')}" fill="#8ac6b2" stroke="#17806c" stroke-width="30"/></svg>`;
 openDialog({title:t('预览整理建议','Preview relocation'),body:`<p>${esc(f.name)} → ${esc(next.room)} · ${t('移动','Move')} ${Math.round(next.distance)} mm</p><p>${t('红色为原位置，绿色为候选位置。应用前再次核对；保留尺寸、方向和采购资料。','Red shows the original; green is the candidate. Rechecked before applying; dimensions, rotation and purchasing data remain.')}</p>${preview}`,actions:[{label:t('取消','Cancel')},{label:t('应用建议位置','Apply suggested position'),cls:'primary',fn:()=>{if(PLAN.id!==planId||snap()!==source){toast(t('方案已改变，请重新生成建议','Design changed; regenerate the proposal'));return false;}const furniture=state.furniture.map(v=>v.id===id?{...v,cx:next.cx,cy:next.cy}:v);if(P.spaceCheck(effective(),furniture,{focusId:id,scanPassages:false}).length){toast(t('候选位置检查已改变，请重新核对','Candidate check changed; review again'));return false;}mutate(()=>Object.assign(getF(id),{cx:next.cx,cy:next.cy}));return true;}}]});
}
function previewStyle(id){return globalThis.FurnishMaterialUI?.openStyle(id);}
function stylePanel(){
 const style=FurnishStyles.find(state.style);
 return `<section><h3>${t('风格与材质','Styles & materials')}</h3>${style?`<p>${esc(t(style.zh,style.en))}</p>`:''}<button type="button" class="btn" data-open-materials>${t('打开三维搭配','Open 3D workspace')}</button></section>`;
}
function surfacePanel(kind,id,title){
 const label=title||(kind==='frame'?'窗框':kind==='bay'?'飘窗台面':'地面');
 return `<section class="style-local-surface"><button type="button" class="btn" data-material-surface="${kind}" data-material-surface-id="${esc(id)}">${esc('编辑'+label+'配色')}</button></section>`;
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-open-materials],[data-material-surface]');
 if(!el)return;
 const {materialSurface:kind,materialSurfaceId:id}=el.dataset;
 if(kind)globalThis.FurnishMaterialUI?.open({kind,id});else previewStyle();
});
function afterPanel(){
 window.FurnishDesignUI?.syncStageAction();
 const p=$('#panel');
 if(['overview','quote'].includes(ui.tab)&&p.querySelector('.tabs')&&!p.querySelector('.price-summary')){
  if(ui.tab==='quote')p.querySelector('.tabs').insertAdjacentHTML('afterend',basisHTML());
  else{
   const summary=document.createElement('section');summary.className='review-summary';summary.innerHTML=reviewSummary();p.querySelector('.tabs').after(summary);
   const budget=document.createElement('details');budget.className='overview-budget';budget.innerHTML=`<summary>${t('预算与采购','Budget and purchasing')} · ${yen(P.estimate(effective(),state,MATS,priceOf).total)}</summary>${basisHTML()}`;
   const hero=p.querySelector('.hero');if(hero)budget.append(hero);summary.after(budget);
  }
 }
 if(ui.sel?.kind==='wall')wallDimensions();else $('#gWallNet')?.remove();
}
function wallDimensions(){
 $('#gWallNet')?.remove();const a=state.architecture,id=PLAN.wallRefs?.[Number(ui.sel.id.slice(1))];if(!a||!id||!ui.layers.dims||a.phase==='design'&&a.draft.walls.find(w=>w.id===id)?.kind!=='n')return;const values=W.distances(a.draft,id),g=document.createElementNS(svg.namespaceURI,'g');g.id='gWallNet';const k=1/view.s;
 g.innerHTML=values.map(v=>{const x=(v.from[0]+v.to[0])/2,y=(v.from[1]+v.to[1])/2,label=`${Math.round(v.distance)} mm`;return `<line x1="${v.from[0]}" y1="${v.from[1]}" x2="${v.to[0]}" y2="${v.to[1]}" stroke="#17806c" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/><g pointer-events="none"><rect x="${x-45*k}" y="${y-14*k}" width="${90*k}" height="${28*k}" rx="${5*k}" fill="${PAL.halo}" stroke="#17806c" vector-effect="non-scaling-stroke"/><text x="${x}" y="${y+4*k}" text-anchor="middle" font-size="${12*k}" fill="#17806c">${label}</text></g>`;}).join('');svg.append(g);
}
function netDistance(a,id,apply){
 const values=W.distances(a.draft,id);
 if(!values.length)return toast(t('未找到平行参考墙','No parallel reference wall'));
 const referenceId=values[0].referenceId;
 let result;
 openDialog({title:t('墙间净距预览','Preview net wall distance'),wide:true,body:`<p>${t('此处编辑毛坯墙间净距，会移动结构墙；完成面净距请使用家具四向净距或房间截面测量。','This edits survey-wall distance and moves the wall. Use furniture clearances or room sections for finished dimensions.')}</p><p>${t('参考墙固定，所选墙移动；连接墙端点联动，所选墙门窗跟随，连接墙门窗保留绝对位置。家具位置保持，应用后重新核对。','The reference wall stays fixed. Selected wall and its openings move; connected endpoints stretch, their openings keep absolute positions. Furniture stays in place; recheck after applying.')}</p><div class="project-grid"><label>${t('固定参考墙','Fixed reference wall')}<select id="net-reference">${values.map(v=>`<option value="${esc(v.referenceId)}" ${v.referenceId===referenceId?'selected':''}>${esc(v.referenceId)} · ${Math.round(v.distance)} mm</option>`).join('')}</select></label><label>${t('净距 mm','Net distance mm')}<input id="net-value" type="number" min="100" max="50000" step="1" value="${values.find(v=>v.referenceId===referenceId)?.distance||values[0].distance}"></label></div><p id="net-error" role="alert"></p><div id="net-preview"></div>`,actions:[{label:t('取消','Cancel')},{label:t('确认修改','Apply distance'),cls:'primary',fn:()=>{try{if(!preview())return false;apply(result.draft);return true;}catch(e){$('#net-error').textContent=e.message;return false;}}}],onOpen:()=>{$('#net-value').oninput=preview;$('#net-reference').onchange=()=>{$('#net-value').value=values.find(v=>v.referenceId===$('#net-reference').value).distance;preview();};preview();}});
 function preview(){try{const v=$('#net-value').value.trim();if(!v)throw Error(t('请输入净距','Enter a distance'));result=W.edit(a.draft,id,$('#net-reference').value,Number(v),a.phase==='design'?a.baseline:null);const nextWork={...state,architecture:{...a,draft:result.draft},rooms:P.remapRooms(ROOMS,result.after.rooms,state.rooms),open:P.remapOpenings(PLAN,result.after,state.open)},plan=P.effectivePlan(result.after,nextWork);$('#net-error').textContent='';$('#net-preview').innerHTML=planThumb(plan)+`<p>${t('联动墙段','Affected walls')} ${result.changed.length} · ${t('净面积','Net area')} ${P.quantities(result.before).net.toFixed(2)} → ${P.quantities(result.after).net.toFixed(2)} m² · ${t('修改后待核对空间事项','Space items after edit')} ${P.review(plan,nextWork).filter(v=>!v.ignored).length}</p>`;$('#net-preview svg').classList.add('planning-preview');return true;}catch(e){result=null;$('#net-error').textContent=e.message;$('#net-preview').innerHTML='';return false;}}
}
function disposeDialog(){proposal=null;$('#gProposal')?.remove();}
function exportDXF(){openDialog({title:t('导出 DXF 布局图','Export DXF layout'),body:`<p>${t('单位 mm，CAD Y轴向上。按墙轮廓、门窗洞口、房间、家具外包、标注分层。用于布局交接；不含结构构造、立面、节点或施工图审核。','Millimetres, CAD Y up. Separate wall outlines, openings, rooms, furniture envelopes and annotations. For layout exchange; no construction details or drawing certification.')}</p><p>${t('洞口以独立图层标出；家具按旋转后的占地外包绘制。','Openings are on a separate layer; furniture uses its rotated footprint envelope.')}</p>`,actions:[{label:t('取消','Cancel')},{label:t('下载 DXF','Download DXF'),cls:'primary',fn:()=>{try{download(PLAN.name.replace(/[\\/:*?"<>|]/g,'_')+'-layout.dxf',new Blob([FurnishDXFExport.drawing(effective(),state)],{type:'application/dxf;charset=utf-8'}));return true;}catch(e){toast(e.message);return false;}}}]});}
async function exportInteractiveDemo(){
 const button=$('#file-demo');
 if(button.disabled)return;
 if(repositoryBooting){toast(t('正在加载方案，请稍后导出。','Wait for the plan to load before exporting.'));return;}
 button.disabled=true;
 button.setAttribute('aria-busy','true');
 button.textContent=t('正在生成演示…','Preparing interactive demo…');
 try{
  const activeDesign=FurnishDesign.activeDesign(store,PLAN.id);
  const title=activeDesign?.name||PLAN.name;
  const name=title.replace(/[\\/:*?"<>|]/g,'_').slice(0,80).trim()+' · '+t('交互式演示','Interactive demo')+'.zip';
  const body=JSON.stringify({plan:{id:PLAN.id,name:PLAN.name},activeDesign:activeDesign?{name:title}:null,work:state});
  toast(t('正在打包当前方案…','Packing the current plan…'));
  await window.FurnishRepository?.ensureBackend?.(message=>toast(message));
  const response=await fetch('/api/furnish/interactive-demo',{
   method:'POST',cache:'no-store',signal:AbortSignal.timeout(120000),
   headers:{'Content-Type':'application/json','X-Furnish-Request':'interactive-demo-v1'},body
  });
  if(!response.ok||response.headers.get('Content-Type')!=='application/zip'){
   const failure=await response.json().catch(()=>null);
   throw Error(failure?.error||t('本地服务未能生成演示 ZIP','The local service did not produce a demo ZIP'));
  }
  download(name,await response.blob());
  toast(t('交互式演示 ZIP 已生成。','The interactive demo ZIP is ready.'));
 }catch(error){
  toast(t('演示导出失败：','Interactive demo export failed: ')+error.message);
 }finally{
  button.disabled=false;
  button.removeAttribute('aria-busy');
  button.textContent=t('导出交互式演示','Export interactive demo');
 }
}
function afterRender(){
 globalThis.FurnishMaterialUI?.afterRender();
 clearTimeout(checkTimer);const plan=effective(),key=checkSignature(plan);checking=key!==checkKey;checkError='';
 const generation=++checkGeneration;
 const gestureActive=()=>globalThis.View3D?.interacting()||(typeof drag!=='undefined'&&(drag||pinch));
 // Review steps can contain expensive geometry reads even with a slice budget.
 // Let foreground input finish before starting or resuming background work.
 const update=()=>{
  if(generation!==checkGeneration)return;
  if(gestureActive()){checkTimer=setTimeout(update,180);return;}
  const steps=P.reviewSteps(plan,state);
  const advance=()=>{
   if(generation!==checkGeneration)return;
   // Furniture gestures change live inputs before their commit/render.
   // Discard partial reads and restart once the main canvas is idle.
   if(gestureActive()){steps.return();checkTimer=setTimeout(update,180);return;}
   try{const start=performance.now();let step;do{step=steps.next();}while(!step.done&&performance.now()-start<8);
    if(!step.done){checkTimer=setTimeout(advance,0);return;}
    issues=step.value;checkKey=key;checking=false;syncBadge();if(reviewPanelOpen())renderPanel();
   }catch(e){checking=false;checkError=e.message;syncBadge();if(reviewPanelOpen())renderPanel();}
  };advance();
 };
 syncBadge();if(checking)checkTimer=setTimeout(update,180);
 $('#gWallNet')?.remove();if(ui.sel?.kind==='wall')wallDimensions();
}
function openSunSettings(){
 const drawing=FurnishDrawing.settings(state.drawing),solar=state.scene3d?.solar;
 const now=new Date(),today=[now.getFullYear(),now.getMonth()+1,now.getDate()].map(v=>String(v).padStart(2,'0')).join('-');
 openDialog({
  title:t('日照设置','Sun settings'),
  body:`<div class="project-grid">
   <label>${t('纬度（°）','Latitude (°)')}<input id="sun-latitude" type="number" min="-90" max="90" step="any" value="${solar?.latitude??''}"></label>
   <label>${t('日期','Date')}<input id="sun-date" type="date" value="${solar?.date??today}"></label>
   <label>${t('真北角度（°）','True north (°)')}<input id="sun-north" type="number" min="0" max="359.999" step="any" value="${drawing.northAngle??''}"></label>
  </div>
  <p class="muted">${t('北纬为正，南纬为负。纬度留空时使用示意日照。真北从原始图纸上方顺时针计算，留空时以图纸上方作为北方。','Use positive latitude north of the equator and negative latitude south. Leave latitude blank for illustrative sunlight. True north is measured clockwise from the original drawing top, which serves as north when left blank.')}</p>
  <p class="muted">${t('时间使用当地太阳时，12:00 为太阳过中天。','The slider uses local solar time. 12:00 is when the sun crosses the local meridian.')}</p>
  <p id="sun-settings-error" role="alert"></p>`,
  actions:[{label:t('取消','Cancel')},{label:t('应用','Apply'),cls:'primary',fn:()=>{
   try{
    const latitude=$('#sun-latitude'),north=$('#sun-north');
    if(!latitude.validity.valid||!north.validity.valid)throw Error(t('请输入有效的纬度和真北角度。','Enter a valid latitude and true north angle.'));
    const solar=FurnishDrawing.solarSettings(latitude.value===''?undefined:{latitude:latitude.valueAsNumber,date:$('#sun-date').value});
    const nextDrawing=FurnishDrawing.settings({...drawing,northAngle:north.value===''?null:north.valueAsNumber});
    const scene=FurnishDesign.sceneSettings({...state.scene3d,solar});
    mutate(()=>{
     state.scene3d=scene;
     if(nextDrawing.northAngle!==drawing.northAngle)state.drawing=nextDrawing;
    },{sceneFirst:true,appearanceEdit:true});
    return true;
   }catch(e){$('#sun-settings-error').textContent=e.message;return false;}
  }}]
 });
}
// Resolve the current action at display time. Panels replace their buttons
// whenever the selection, language or tool changes.
function iconHint(b){
 const a=b.getAttribute('aria-label'),title=b.getAttribute('title');
 const pressed=b.getAttribute('aria-pressed')==='true',expanded=b.getAttribute('aria-expanded')==='true';
 switch(b.id){
  case 'project-identity':return [a||title];
  case 'fullscreen':return [pressed?t('退出全屏','Exit fullscreen'):t('全屏','Fullscreen'),shortcutLabel('Shift+F')];
  case 'resetBtn':return [t('重置','Reset'),'',title];
  case 'bar-create-design':return [t('新建方案','New design'),'',t('在当前项目中添加一个方案。','Add a design to this project.')];
  case 'bar-manage-designs':return [t('管理方案','Manage designs'),'',t('查看和管理当前项目的方案。','Manage designs in this project.')];
  case 'undo':return [t('撤销','Undo'),shortcutLabel('Ctrl+Z'),b.disabled?t('暂无可撤销的编辑。','Nothing to undo.'):t('撤销上一步编辑。','Undo the last edit.')];
  case 'redo':return [t('重做','Redo'),shortcutLabel('Ctrl+Shift+Z'),b.disabled?t('暂无可重做的编辑。','Nothing to redo.'):t('恢复刚刚撤销的编辑。','Restore the last undone edit.')];
  case 'tgLib':return [expanded?t('收起家具库','Hide library'):t('展开家具库','Show library'),'['];
  case 'tgPanel':return [expanded?t('收起属性面板','Hide properties'):t('展开属性面板','Show properties'),']'];
  case 'tgLayers':return [expanded?t('收起图层面板','Hide layers'):t('展开图层面板','Show layers'),'',t('控制图层的显示和锁定。','Manage layer visibility and locks.')];
  case 'drawing-compass':return [t('图纸方向','Drawing orientation'),'',t('设置朝向、指北针和自动尺寸。','Set orientation, north and automatic dimensions.')];
  case 'drawing-left':return [t('图纸逆时针旋转 90°','Rotate plan left 90°')];
  case 'drawing-right':return [t('图纸顺时针旋转 90°','Rotate plan right 90°')];
  case 'zoomIn':return [t('放大图纸','Zoom in'),'+'];
  case 'zoomOut':return [t('缩小图纸','Zoom out'),'−'];
  case 'fit':return [t('适应窗口','Fit to window'),'F',t('居中显示整张平面图。','Center the entire plan.')];
  case 'hudRatio':return [t('切换比例','Change scale'),'',title];
  case 'stack-views':return [t('切换联动布局','Change split layout'),'',t('切换左右或上下排列。','Switch between side by side and stacked views.')];
  case 'dlgClose':return [t('关闭窗口','Close dialog'),'Esc'];
 }
 if(b.matches('#design-actions-menu>summary'))return [t('方案操作','Design actions'),'',t('新建或管理方案。','Create or manage designs.')];
 if(b.matches('.builder-star,.builder-fold,[data-dxf-layer-eye]'))return [a||title];
 if(b.matches('[data-catalog-details]'))return [t('查看规格','View specifications'),'',t('查看这件商品的尺寸和详细信息。','See dimensions and product details.')];
 if(b.matches('[data-favorite]'))return [pressed?t('取消收藏','Remove favorite'):t('收藏到本机','Save favorite on this device')];
 if(b.matches('[data-sw]'))return [t('更换颜色','Change color'),'',a||title||b.dataset.sw];
 if(b.matches('[data-slot]')&&b.closest('#material-panel'))return [t('切换材质方案','Switch material variant')+' '+b.dataset.slot];
 if(b.matches('[data-kitchen-divider]'))return [a,'',t('点击输入柜宽，或拖动分界线。整排总长不变。','Click to enter widths or drag the divider. The total length stays fixed.')];
 if(b.matches('[data-transform-axis]'))return [a,'',b.getAttribute('aria-disabled')==='true'?t('此家具须保持原安装姿态。','This item must retain its installation orientation.'):t('拖动手柄，或用上下方向键微调。','Drag the handle or use the up and down arrow keys.')];
 if(b.closest('.scene-transform-dock')&&b.matches('button')){
  if(b.hasAttribute('aria-expanded'))return [expanded?t('收起高度详情','Hide height details'):t('显示高度详情','Show height details')];
  if(title){
   const axis=b.closest('.scene-transform-dock').dataset.axis?.toUpperCase();
   if(axis)return [title.endsWith('°')?t('绕 '+axis+' 轴旋转','Rotate about '+axis):t('沿 '+axis+' 轴移动','Move along '+axis),title];
  }
 }
 // Avoid duplicating visible captions. A symbol or an empty SVG button
 // can use the existing localized title or accessible name.
 if(/[\p{L}\p{N}]/u.test(b.textContent))return;
 const label=title||a;
 if(!label)return;
 switch(b.dataset.act){
  case 'rotR':return [t('顺时针旋转 90°','Rotate right 90°'),'R'];
  case 'rotL':return [t('逆时针旋转 90°','Rotate left 90°')];
  case 'flip':return [t('镜像','Mirror'),'',t('左右翻转所选家具。','Flip the selection horizontally.')];
  case 'lock':return [b.querySelector('use[href="#i-lock"]')?t('解锁','Unlock'):t('锁定','Lock'),'L',t('锁定可防止误移动或删除。','Lock to prevent accidental moves or deletion.')];
  case 'dup':return [t('创建副本','Duplicate'),shortcutLabel('Ctrl+D')];
  case 'del':return [t('删除选中项','Delete selection'),'Delete'];
  case 'front':case 'toBack':return [label,'',t('改变平面图的遮挡顺序，不改变离地高度。','Change plan stacking order without changing elevation.')];
 }
 return [shortcutLabel(label)];
}
function installToolHints(rail){
 // The rail scrolls and moves between the stage and the desktop sidebar.
 // Keep its floating hint outside both clipping and stacking contexts.
 const hint=document.createElement('div');
 hint.id='canvas-tool-hint';hint.hidden=true;hint.setAttribute('role','tooltip');
 hint.innerHTML='<strong></strong><kbd></kbd><div></div>';
 document.body.append(hint);
 function content(b){
  const on=b.getAttribute('aria-pressed')==='true';
  switch(b.dataset.tool||b.dataset.mode||b.id){
   case 'select':return [t('选择与移动','Select and move'),'V',t('拖动家具，按住 Shift 点击多选。','Drag furniture to move it. Shift-click to select more items.')];
   case 'pan':return [t('平移画布','Pan'),t('空格','Space'),t('拖动画布，或按住空格键拖动。','Drag the canvas, or hold Space and drag.')];
   case 'marquee':return [t('框选','Box select'),'B',t('拖出矩形，一次选中多件家具。','Drag a rectangle to select multiple items.')];
   case 'measure':return [t('测量距离','Measure distance'),'M',t('点击两点或拖动，自动吸附墙面和家具边缘。','Click two points or drag to snap to walls and furniture edges.')];
   case 'orbit':return [t('鸟瞰','Orbit'),'',t('拖动空白处旋转视角，滚轮缩放。','Drag empty space to orbit. Scroll to zoom.')];
   case 'walk':return [t('漫游','Walk'),'',t('进入房间，从人的视角查看布局。','Explore the rooms at eye level.')];
   case 'vElevation':return [t('正交立面','Elevation'),'',t('正视所选物体附近的墙面，也可双击墙面。','Face the nearest wall or double-click a wall.')];
   case 'vMeasure':return [t('3D 测量','3D measurement'),'M',t('点击物体表面两点，测量空间距离。','Pick two points on surfaces to measure their distance.')];
   case 'vCamera':return [t('视角设置','View settings'),'',t('设置观看距离和水平视角。','Adjust viewing distance and field of view.')];
   case 'resource-tool':return [on?t('收起家具库','Hide library'):t('展开家具库','Show library'),'[',t('浏览家具，或查找已摆放的物件。','Browse furniture or find placed items.')];
   case 'clearance-tool':return [on?t('隐藏所选净距','Hide clearances'):t('显示所选净距','Show clearances'),'',t('查看所选家具与周围物体之间的距离。','Check the gaps around selected furniture.')];
   case 'fit-tool':return [t('适应窗口','Fit to window'),'F',t('缩放并居中显示整张平面图。','Zoom and center the entire plan.')];
   case 'rail-help':return [t('快捷键','Shortcuts'),'?',t('查看常用操作的键盘快捷键。','See keyboard shortcuts for common actions.')];
   default:return [t('更多工具','More tools'),'',document.body.classList.contains('m3d')?t('切换视角、查看材质或预览灯光。','Change views, inspect materials or preview lighting.'):t('在图纸上添加文字标注。','Add text notes to the plan.')];
  }
 }
 const target='button,summary,[data-transform-axis],[data-kitchen-divider]';
 let current,timer,nativeTitle,temporaryLabel,svgTitle,svgText;
 const resize=new ResizeObserver(()=>{if(current&&!current.getClientRects().length)hide();});
 function hide(){
  clearTimeout(timer);
  if(!current)return;
  resize.disconnect();
  if(svgTitle&&!svgTitle.textContent)svgTitle.textContent=svgText;
  svgTitle=null;
  if(temporaryLabel&&current.getAttribute('aria-label')===temporaryLabel)current.removeAttribute('aria-label');
  const ids=(current.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==hint.id);
  if(ids.length)current.setAttribute('aria-describedby',ids.join(' '));
  else current.removeAttribute('aria-describedby');
  if(current.getAttribute('title')===''){
   if(nativeTitle===null)current.removeAttribute('title');else current.setAttribute('title',nativeTitle);
  }
  current=null;hint.hidden=true;
  if(hint.parentNode!==document.body)document.body.append(hint);
 }
 function show(b,keyboard){
  hide();
  const inRail=rail.contains(b);
  if(b.matches('summary')&&b.parentElement.open)return;
  const data=inRail?content(b):iconHint(b);
  if(!data?.[0])return;
  current=b;
  nativeTitle=b.getAttribute('title');
  if(b.ownerSVGElement){
   svgTitle=b.querySelector(':scope > title');
   if(svgTitle){svgText=svgTitle.textContent;svgTitle.textContent='';}
  }
  temporaryLabel=nativeTitle&&!b.hasAttribute('aria-label')&&!b.hasAttribute('aria-labelledby')?data[0]:null;
  if(temporaryLabel)b.setAttribute('aria-label',temporaryLabel);
  // Suppress inherited titles on product cards as well as native duplicates.
  if(!inRail)b.setAttribute('title','');
  const display=()=>{
   const rect=b.getBoundingClientRect();
   if(!rect.width||!rect.height)return hide();
   const [label,key,detail]=data,[title,kbd,text]=hint.children;
   title.textContent=label;kbd.hidden=!key;kbd.textContent=key||'';
   text.hidden=!detail;text.textContent=detail||'';
   // A native modal is in the browser top layer, above fixed body children.
   const host=b.closest('dialog[open]')||document.fullscreenElement||document.body;
   if(hint.parentElement!==host)host.append(hint);
   hint.hidden=false;
   const side=inRail&&rail.parentElement.classList.contains('side-tools');
   const w=hint.offsetWidth,h=hint.offsetHeight;
   const x=side?rect.right+12:rect.left+(rect.width-w)/2;
   const y=side?rect.top+(rect.height-h)/2:rect.top>=h+18?rect.top-h-10:rect.bottom+10;
   hint.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px';
   hint.style.top=Math.max(8,Math.min(y,innerHeight-h-8))+'px';
   b.setAttribute('aria-describedby',[(b.getAttribute('aria-describedby')||'').trim(),hint.id].filter(Boolean).join(' '));
   resize.observe(b);
  };
  if(keyboard)display();else timer=setTimeout(display,240);
 }
 document.addEventListener('pointerover',e=>{
  if(e.pointerType==='touch'||e.buttons)return;
  const b=e.target.closest?.(target);
  if(b&&b!==current&&!b.contains(e.relatedTarget))show(b,false);
 },true);
 document.addEventListener('pointerout',e=>{
  if(current?.contains(e.target)&&!current.contains(e.relatedTarget))hide();
 },true);
 document.addEventListener('focusin',e=>{
  if(e.target.matches?.(target)&&e.target.matches(':focus-visible'))show(e.target,true);
 },true);
 document.addEventListener('focusout',e=>{if(e.target===current)hide();},true);
 for(const event of ['pointerdown','click','scroll','close','fullscreenchange'])document.addEventListener(event,hide,true);
 const buttons=rail.querySelectorAll('button,summary');
 function labels(){
  if(current&&rail.contains(current))hide();
  rail.setAttribute('aria-label',t('画布工具','Canvas tools'));
  for(const b of buttons)b.setAttribute('aria-label',content(b)[0]);
 }
 for(const b of buttons){
  // The localized tooltip replaces the delayed native title.
  b.removeAttribute('title');b.removeAttribute('data-en-title');
 }
 labels();
 const observer=new MutationObserver(labels);
 new MutationObserver(()=>{hide();labels();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 observer.observe(rail,{subtree:true,attributes:true,attributeFilter:['aria-pressed','disabled']});

 addEventListener('resize',hide);addEventListener('blur',hide);
 document.addEventListener('keydown',e=>{if(current&&e.key==='Escape'){if(!hint.hidden)e.stopPropagation();hide();}},true);
}
function initialize(){
 const localized=(element,zh,en)=>{element.dataset.zh=zh;element.dataset.en=en;element.textContent=t(zh,en);return element;};
 const rail=document.createElement('div');rail.className='canvas-rail';rail.setAttribute('aria-label',t('画布工具','Canvas tools'));rail.setAttribute('role','toolbar');$('#stage').append(rail);rail.append($('#tools'),$('#modes3d'),$('#vIso').parentElement);
 const toolMenu=document.createElement('details');toolMenu.className='rail-tool-menu';toolMenu.innerHTML=`<summary class="btn" aria-controls="canvas-tool-pop" aria-expanded="false">${ico('grid')}<span>${t('工具','Tools')}</span></summary><div id="canvas-tool-pop" class="rail-tool-pop" role="group" aria-label="${t('其他画布工具','Additional canvas tools')}" hidden></div>`;
 const toolPop=toolMenu.lastElementChild;
 [...$('#tools').children].slice(3).forEach(b=>{b.classList.add('only2d');toolPop.append(b);});
 const elevationButton=$('#vElevation'),cameraButton=$('#vCamera'),measureButton=$('#vMeasure');cameraButton.classList.add('only3d');measureButton.classList.add('only3d');toolPop.append($('#vIso').parentElement);rail.append($('#modes3d'),elevationButton,measureButton,cameraButton,toolMenu);
 document.body.append(toolPop);
 const hand=document.createElement('button');
 hand.className='btn';hand.dataset.tool='pan';
 hand.innerHTML='<svg class="i" viewBox="0 0 24 24"><path d="M7 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1q-3 0-5-3l-4-6q-1-4 4-1Z"/></svg>';
 hand.onclick=()=>setTool('pan');$('#tools').firstElementChild.after(hand);
 function tool(id,icon,action){
  const b=document.createElement('button');b.id=id;b.className='btn';b.innerHTML=ico(icon);b.onclick=action;rail.append(b);return b;
 }
 const resource=tool('resource-tool','lib',()=>drawer('lib'));
 resource.setAttribute('aria-pressed',String(!panes.hideLib));
 const clearance=tool('clearance-tool','ruler',()=>setLayer('clear',!ui.layers.clear));
 clearance.dataset.layer='clear';clearance.setAttribute('aria-pressed',String(ui.layers.clear));
 clearance.classList.add('only2d');
 clearance.innerHTML='<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 5v14M21 5v14M6 12h12m-9-3-3 3 3 3m6-6 3 3-3 3"/></svg>';
 tool('fit-tool','fit',fitView).classList.add('only2d');
 tool('rail-help','help',()=>$('#helpBtn').click());
 installToolHints(rail);
 const wide=matchMedia('screen and (min-width: 1101px)');
 function dockRail(){
  const dock=wide.matches&&!!$('#project-stage-actions[data-module]')&&!$('.app').classList.contains('canvas-inspector');
  $('.app').classList.toggle('side-tools',dock);
  const parent=dock?$('.app'):$('#stage');if(rail.parentElement!==parent)parent.append(rail);
 }
 wide.addEventListener('change',dockRail);
 new MutationObserver(dockRail).observe($('#project-stage-actions'),{attributes:true,attributeFilter:['data-module']});
 dockRail();
 // Keep the production scene actions and their view-exit handlers in one place.
 const sceneActions=document.createElement('div');sceneActions.hidden=true;
 document.body.append(sceneActions);
 for(const id of ['vMaterials','vLightingPreview','vTour','vSite','vShowcase','vBlender'])sceneActions.append($('#'+id));
 const placeTools=()=>{toolPop.hidden=!toolMenu.open;toolMenu.firstElementChild.setAttribute('aria-expanded',String(toolMenu.open));if(!toolMenu.open){if(toolPop.contains(document.activeElement))toolMenu.firstElementChild.focus({preventScroll:true});return;}const r=toolMenu.firstElementChild.getBoundingClientRect();Object.assign(toolPop.style,{left:rail.parentElement.matches(".app")?r.right+10+"px":Math.max(12,Math.min(r.right-300,innerWidth-312))+'px',bottom:Math.max(12,innerHeight-r.top+8)+'px',maxHeight:Math.max(100,r.top-20)+'px'});[...toolPop.querySelectorAll('button')].find(b=>b.getClientRects().length&&!b.disabled)?.focus({preventScroll:true});};
 toolMenu.addEventListener('toggle',placeTools);addEventListener('resize',()=>{toolMenu.open=false;});
 toolPop.addEventListener('click',e=>{if(e.target.closest('button'))toolMenu.open=false;});
 const escapeTools=e=>{if(e.key==='Escape'){e.stopPropagation();toolMenu.open=false;toolMenu.firstElementChild.focus();}};toolMenu.addEventListener('keydown',escapeTools);toolPop.addEventListener('keydown',escapeTools);
 document.addEventListener('pointerdown',e=>{if(toolMenu.open&&!toolMenu.contains(e.target)&&!toolPop.contains(e.target))toolMenu.open=false;});
 const pref=document.createElement('details');pref.id='moreMenu';pref.className='menu workspace-preferences';pref.innerHTML=`<summary class="btn">${t('更多','More')}</summary><div class="menu-pop"></div>`;$('#saveMenu').after(pref);pref.lastElementChild.append($('#langSel'),$('#themeQuick'),$('#fullscreen'),$('#more-actions'));$('#more-actions').hidden=false;$('#resetBtn').remove();
 localized(pref.firstElementChild,'更多','More');
 const light=document.createElement('div');light.className='scene-light only3d';light.setAttribute('role','group');light.setAttribute('aria-label',t('场景照明','Scene lighting'));$('#stage').append(light);
 const lightMenu=document.createElement('details');lightMenu.id='scene-light-menu';
 const lightSummary=document.createElement('summary');lightSummary.className='btn';lightSummary.append(localized(document.createElement('span'),'照明','Lighting'));
 const lightOptions=document.createElement('div');lightOptions.className='scene-light-options';
 lightOptions.append(document.querySelector('[data-t="lamps"]'),document.querySelector('[data-t="nightLights"]'),$('#sunSettings'));
 const washStatus=localized(document.createElement('output'),'灯带补光计算中…','Calculating cove lighting…');
 washStatus.id='ceiling-wash-status';washStatus.hidden=true;
 lightMenu.append(lightSummary,lightOptions);
 light.append($('#sun').closest('label'),$('#sunAltitude'),document.querySelector('[data-t="night"]'),lightMenu,washStatus);
 lightMenu.addEventListener('keydown',e=>{if(e.key==='Escape'&&lightMenu.open){e.stopPropagation();lightMenu.open=false;lightSummary.focus();}});
 document.addEventListener('pointerdown',e=>{if(lightMenu.open&&!lightMenu.contains(e.target))lightMenu.open=false;});
 $('#sunSettings').onclick=()=>{lightMenu.open=false;lightSummary.focus();openSunSettings();};
 const badge=document.createElement('button');badge.id='space-status';badge.className='btn space-status';badge.onclick=openSpace;$('#scalebar').after(badge);syncBadge();
 const designMenu=$('#design-actions-menu');
 $('#workspace-search').onclick=()=>openCmd();
 $('.design-switcher').addEventListener('click',e=>{
  const button=e.target.closest('[data-design-command]');
  if(!button||button.disabled)return;
  if(designMenu.contains(button)){designMenu.open=false;designMenu.firstElementChild.focus();}
  if(button.dataset.designCommand==='create')FurnishDesignUI.editDesign('create',undefined,true);
  else FurnishDesignUI.designs();
 });
 const menus=[pref,$('#saveMenu'),$('#fileMenu'),designMenu,$('#showMenu')];
 function positionMenus(){for(const menu of menus){if(!menu.open)continue;const anchor=menu.firstElementChild.getBoundingClientRect(),pop=menu.querySelector('.menu-pop'),width=Math.min(menu===designMenu?188:menu===pref?280:menu.id==='showMenu'?360:380,innerWidth-24),top=anchor.bottom+8;Object.assign(pop.style,{position:'fixed',width:width+'px',left:Math.max(12,Math.min(anchor.right-width,innerWidth-width-12))+'px',right:'auto',top:top+'px',maxHeight:Math.max(100,innerHeight-top-12)+'px'});}}
 for(const menu of menus){
  menu.addEventListener('toggle',()=>{if(menu.open)for(const other of menus)if(other!==menu)other.open=false;positionMenus();});
  menu.addEventListener('keydown',e=>{if(menu.open)navigateMenu(e,menu);if(e.key==='Escape'){e.preventDefault();e.stopPropagation();menu.open=false;menu.firstElementChild.focus();}});
  menu.addEventListener('click',e=>{const button=e.target.closest('button');if(menu.id!=='showMenu'&&button&&!button.closest('#langSel')&&!['themeQuick','fullscreen'].includes(button.id))menu.open=false;});
 }
 addEventListener('resize',positionMenus);
 const buttons=[
  ...(location.protocol==='file:'||document.documentElement.hasAttribute('data-furnish-static')?[]:[['file-demo','导出交互式演示','Export interactive demo',exportInteractiveDemo]]),
  ['file-network','网络分析报告','Network report',()=>openNetworkReport()],
  ['file-dxf','导出 DXF 布局图','Export DXF layout',exportDXF]
 ];
 for(const [id,zh,en,fn] of buttons){
  const button=localized(document.createElement('button'),zh,en);button.className='btn';button.id=id;
  $('#file-delivery-actions').append(button);
  button.onclick=()=>{$('#fileMenu').open=false;fn();};
 }
 for(const [selector,zh,en,kind] of [['aside.lib','家具与房间','Furniture and rooms','lib'],['aside.right','属性与方案','Properties and design','panel']]){const heading=document.createElement('div');heading.className='sidebar-heading';heading.append(localized(document.createElement('b'),zh,en));const close=document.createElement('button');close.className='btn';close.innerHTML=ico('x');close.setAttribute('aria-label',t(zh==='家具与房间'?'关闭家具库':'关闭属性面板',kind==='lib'?'Close library':'Close properties'));close.onclick=()=>drawer(kind,false);heading.append(close);$(selector).prepend(heading);}
 document.addEventListener('click',e=>{const target=e.target.closest('button');if(!target)return;if(target.matches('[data-review-filter]')){ui.spaceFilter=target.dataset.reviewFilter;openSpace();}if(target.matches('[data-price-details]'))priceDetails();if(target.matches('[data-material-specs]'))materialSpecs();if(target.matches('[data-space-filter]')){ui.spaceFilter=target.dataset.spaceFilter;renderPanel();$(`[data-space-filter="${ui.spaceFilter}"]`)?.focus({preventScroll:true});}if(target.matches('[data-living-open]'))FurnishLivingUI.open();if(target.matches('[data-space-full]'))openFullSpace();if(target.matches('[data-space-beam-edit]'))FurnishWorkspace.reviewBeam(target.dataset.spaceBeamEdit);if(target.matches('[data-space-locate]'))FurnishWorkspace.locateIssue(issues[+target.dataset.spaceLocate]);if(target.matches('[data-space-accept]')){const {ignored,...issue}=issues[+target.dataset.spaceAccept],key=P.checkFingerprint(issue,effective(),state.furniture,state.spaceThreshold||800);mutate(()=>state.spaceIgnored=ignored?(state.spaceIgnored||[]).filter(v=>v!==key):[...(state.spaceIgnored||[]).slice(-99),key]);renderPanel();}if(target.matches('[data-space-propose]'))propose(target.dataset.spacePropose);});
}
window.FurnishWorkflowTools={netDistance,clearDistances:()=>$('#gWallNet')?.remove(),redrawDistances:wallDimensions,afterPanel,afterRender,spacePanel,stylePanel,previewStyle,surfacePanel,disposeDialog,materialSpecs,priceDetails,exportDXF,openSpace,
 issueCard,reviewProgress:()=>({status:checking?'checking':checkError?'error':'ready',issues})};initialize();installPaneResize();installPaneResize(true);
})();
