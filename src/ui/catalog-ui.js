/* Search specifications and preview a catalog replacement before committing. */
(function(){
 const P=FurnishProject,D=FurnishDesign;
 const source=it=>({...FurnishCatalogData.itemIdentity(it),...((store.custom||[]).find(c=>c.id===it[7])||{}),...FurnishKitchen.catalogSpec(it),type:it[0],name:it[1],w:it[2],d:it[3],color:it[4],price:it[5]??undefined,h:it[6],...(it[9]?{cabinet:FurnishCabinet.preset(it[9]).cabinet}:{}),...(FurnishProducts.supports({type:it[0]},'curtainStyle')?{curtainStyle:it[8]||'double'}:{})});
 function matches(it,q,w,d){return FurnishCatalogData.matches(it,{query:q,maxWidth:w,maxDepth:d},{...source(it),name:nm(it[1])});}
 const density=document.createElement('button');density.id='catalog-density';density.className='btn';
 const syncDensity=()=>{const compact=panes.catalogCompact===true;$('#lib').classList.toggle('catalog-compact',compact);density.textContent=tr(compact?'卡片视图':'紧凑列表',compact?'Card view':'Compact list');density.setAttribute('aria-pressed',String(compact));};
 density.onclick=()=>{panes.catalogCompact=!panes.catalogCompact;try{localStorage.setItem(PANES,JSON.stringify(panes));}catch{}syncDensity();};$('#catalog-result').parentElement.append(density);syncDensity();
 for(const id of ['catalog-max-w','catalog-max-d'])$('#'+id).oninput=buildLib;
 $('#catalog-use').onchange=e=>{libUI.use=e.target.value;buildLib();};
 $('#catalog-reset').onclick=()=>{resetCatalogFilters();if(libUI.mode==='placed')window.FurnishCurrentFurniture?.reset();buildCats();buildLib();};
 $('#catalog-collections').onchange=e=>{
  if(libUI.collection===e.target.value)return;
  resetCatalogFilters({keepSearch:true});libUI.collection=e.target.value;buildCats();buildLib();
 };
 const tabs=[...document.querySelectorAll('#catalog-tabs [role="tab"]')];
 function activateTab(tab){
  if(tab.disabled)return;
  if(libUI.mode!==tab.dataset.mode){
   libUI.mode=tab.dataset.mode;
   if(libUI.mode==='placed')window.FurnishCurrentFurniture?.reset();
   buildLib();$('aside.lib').scrollTop=0;
  }
  tab.focus({preventScroll:true});
 }
 tabs.forEach((tab,index)=>{
  tab.onclick=()=>activateTab(tab);
  tab.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();e.stopPropagation();
   activateTab(tabs[e.key==='Home'?0:e.key==='End'?tabs.length-1:1-index]);
  };
 });
 function details(it){
  const replacementSession=session,c=source(it),h=FurnishCatalogData.itemHeight(it),uses=FurnishCatalogData.itemUses(it).map(id=>{const u=FurnishCatalogData.uses.find(u=>u[0]===id);return tr(u[1],u[2]);}),isArea=FurnishKitchen.isLaundryAreaItem(it),isLaundry=!!c.kitchen?.laundry;
  const row=(label,value)=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`;
  const fabric=FurnishCatalogData.itemFabricEstimate(it),accessory=FurnishCatalogData.isAccessory(it),offer=accessory?P.curtainMotorOffer():null,amount=FurnishCatalogData.itemPrice(it);
  const price=Number.isFinite(amount)&&(it[7]||amount>0)?(accessory?'¥'+amount.toFixed(2):P.purchaseMoney(amount)):tr('未录入','Not recorded');
  const dimensions=`${c.w} × ${c.d} × ${Number.isFinite(h)?h:tr('未录入','Unknown')} mm`;
  const members=FurnishCatalogData.assemblyMembers(it);
  const memberDetails=members.length?`<ul>${members.map(({item})=>`<li>${esc(nm(item[1]))}</li>`).join('')}</ul><p class="hint">${tr('一次放入整套。可整组移动，点「解组」后可逐件调整位置、尺寸和离地高度。','Place the full set at once. Move it as a group, or choose Ungroup to edit each item’s position, size, and elevation.')}</p>`:'';
  const body=`<div class="catalog-spec-preview"><svg viewBox="${-c.w*.6} ${-c.d*.6} ${c.w*1.2} ${c.d*1.2}">${catalogPlanSVG(it,c)}</svg></div>
    <dl class="catalog-spec">${row(tr('类别','Category'),nm(FurnishProducts.kind(c)))}${c.brand?row(tr('品牌','Brand'),c.brand):''}${c.model?row(tr('型号','Model'),c.model):''}${row(tr('初始宽 × 深 × 高','Initial width × depth × height'),dimensions)}${fabric?row(tr('帘体参考价','Fabric estimate'),P.curtainFabricFormula(fabric)+' = '+P.purchaseMoney(fabric.amount,2)):row(tr('参考单价','Reference price'),price)}${uses.length?row(tr('用途','Uses'),uses.join(' · ')):''}${row(tr('条目来源','Source'),it[7]?tr('我的家具','My items'):tr('内置产品库','Built-in library'))}</dl>
    ${memberDetails||`<p class="hint">${tr(isArea?'包含地柜、吊柜、开放格、水槽及独立洗衣机。默认洗衣机居左，可在柜体设计中选择居左或居右。':isLaundry?'仅包含地柜与设备空位，不含水槽、洗衣机及吊柜。默认洗衣机空位居左，可在柜体设计中选择居左或居右。':'此处显示初始参数尺寸，柜体高度为柜身高。安装标高、整体包络和开启预留请查看添加后的属性。',isArea?'Includes base and upper cabinets, open storage, a sink and a separate washer. Washer starts on the left; choose either side in the cabinet designer.':isLaundry?'Base cabinet and appliance bay only; sink, washer and upper cabinets are separate. The bay starts on the left; choose either side in the cabinet designer.':'These are initial parameter dimensions; cabinet height refers to its body. See the placed item’s Properties for mounting elevation, overall bounds and opening clearances.')}</p>`}`;
  if(accessory){
   openDialog({title:c.name,body:`<dl class="catalog-spec">${row(tr('类别','Category'),FurnishProducts.kind(c))}${row(tr('型号','Model'),c.model)}${row(tr('宽 × 深 × 高','Width × depth × height'),dimensions)}${row(tr('硬件参考价','Hardware reference price'),price)}</dl>
    <p>${tr('先放置布帘或纱帘并设为双开，再在「专属设置」中选电动和这款电机。预算将电机和轨道作为一套计价，帘布另计。','Place a cloth or sheer curtain, set it to double opening, then select this motor in Item settings. The budget treats motor and track as one set and prices fabric separately.')}</p>
    ${offer?`<p>${esc(offer.variant)} · ${esc(offer.detail)} · ${esc(offer.capturedOn)} · <a href="${esc(offer.sourceUrl)}" target="_blank" rel="noopener noreferrer">${tr('归档商品页','Archived listing')}</a></p>`:''}`,actions:[{label:tr('关闭','Close')}]});
   return;
  }
  openDialog({title:catalogDisplayName(c.name,it[7]?null:c.model),body,actions:[{label:tr('关闭','Close')},{label:active()?tr('预览替换','Preview replacement'):tr('添加到方案','Add to plan'),cls:'primary',fn:()=>{
   if(replacementSession&&session!==replacementSession){toast('替换已结束，请关闭规格窗口重新选择');return false;}
   let p=drawingCenter();if(ui.sel?.kind==='room'){const room=ROOMS.find(r=>r.id===ui.sel.id);if(room){const b=bbox(room.poly);p={x:(b[0]+b[2])/2,y:(b[1]+b[3])/2};}}
   addItem(it,p.x,p.y);closeDrawers();
  }}]});
 }
 let session=null,startToken=0;
 const active=()=>!!session;
 function clearOverlay(){
  $('#gReplacement')?.remove();
  document.querySelectorAll('[data-replacement-original]').forEach(el=>el.removeAttribute('data-replacement-original'));
 }
 function valid(){return session&&session.planId===PLAN.id&&session.before===snap()&&selIds().length===1&&selIds()[0]===session.id&&getF(session.id)&&!furnitureLocked(getF(session.id));}
 function cancel(){
  startToken++;
  if(!session)return;
  session=null;clearOverlay();window.View3D?.sync();$('#stage').classList.remove('replacing');$('#replacement-banner')?.remove();$('#replacement-panel')?.remove();buildLib();
 }
 function selectionChanged(){if(session&&!valid())cancel();}
 function positionPreview(){
  const panel=$('#replacement-panel'),f=session&&getF(session.id);if(!panel||!f)return;
  panel.style.left='';panel.style.right='12px';panel.style.top='64px';panel.style.bottom='';
  if(is3D()){
   const at=window.View3D?.furnitureScreenPoint(f),stage=$('#stage').getBoundingClientRect();
   if(at&&!narrow()&&at.x>stage.left+stage.width/2){panel.style.left='12px';panel.style.right='auto';}
   return;
  }
  const point=svg.createSVGPoint();point.x=f.cx;point.y=f.cy;
  const matrix=$('#gFurn').getScreenCTM();if(!matrix)return;
  const at=point.matrixTransform(matrix),stage=$('#stage').getBoundingClientRect();
  if(narrow()){
   if(at.y<stage.top+stage.height/2){panel.style.top='auto';panel.style.bottom='120px';}
  }else if(at.x>stage.left+stage.width/2){panel.style.left='12px';panel.style.right='auto';}
 }
 function prepare(){
  if(!valid())throw Error('方案或选择已改变，请重新开始替换');
  if(!session.candidate)throw Error('请先从家具库选择候选家具');
  const previous=JSON.parse(session.before),work=JSON.parse(session.before),index=work.furniture.findIndex(f=>f.id===session.id);
  work.furniture[index]=D.replaceFurniture(work.furniture[index],session.candidate,{anchor:session.anchor});
  normalizeFurnitureEdit(work,previous);
  FurnishLayers.assertEditable(previous,work);P.validateWork(work);
  return work;
 }
 function overlay(next,work){
  clearOverlay();const f=getF(session.id),g=document.createElementNS(svg.namespaceURI,'g');
  g.id='gReplacement';g.setAttribute('data-edit-overlay','replacement');g.setAttribute('pointer-events','none');g.setAttribute('transform',`rotate(${drawingRotation()})`);
  const outline=v=>`<g transform="${furnT(v)}"><rect x="${-v.w/2}" y="${-v.d/2}" width="${v.w}" height="${v.d}" fill="none" stroke="#e16b32" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/></g>`;
  const body=furnSVG(next.type,next.w,next.d,next.color,next,{furniture:work.furniture,plan:P.effectivePlan(PLAN,work)});
  g.innerHTML=`<g transform="${furnT(next)}" opacity=".85"><g transform="scale(${next.flip?-1:1} 1)">${body}</g><rect x="${-next.w/2}" y="${-next.d/2}" width="${next.w}" height="${next.d}" fill="none" stroke="#25877b" stroke-width="2" vector-effect="non-scaling-stroke"/></g>${outline(f)}`;
  svg.append(g);document.querySelectorAll('#gFurn [data-fid]').forEach(el=>{if(el.dataset.fid===f.id)el.setAttribute('data-replacement-original','true');});
 }
 function productCard(f,label,kind){
  const pad=Math.max(f.w,f.d)*.12;
  return `<${kind==='candidate'?'button type="button" data-replacement-picker title="点击更换家具"':'div'} class="replacement-product ${kind}"><span class="replacement-product-label">${label}</span><div class="replacement-thumb"><svg aria-hidden="true" viewBox="${-f.w/2-pad} ${-f.d/2-pad} ${f.w+pad*2} ${f.d+pad*2}">${furnSVG(f.type,f.w,f.d,f.color,f)}</svg></div><b title="${esc(nm(f.name))}">${esc(nm(f.name))}</b></${kind==='candidate'?'button':'div'}>`;
 }
 function syncCandidateCards(){document.querySelectorAll('#lib .item').forEach(el=>el.classList.toggle('replacement-picked',!!session?.itemKey&&FurnishCatalogData.itemKey(itemOf(el))===session.itemKey));}
 function closePicker(){
  $('#replacement-picker').hidden=true;$('#replacement-panel').classList.remove('is-picking');$('#replacement-pick').textContent=session.candidate?'换一款':'选择家具';preview();
 }
 function openPicker(){
  if(!session||!valid())return;
  if($('#replacement-panel').classList.contains('is-collapsed'))togglePanel();
  const host=$('#replacement-picker'),items=libAll().flatMap(c=>c.items).filter(it=>!FurnishCatalogData.isAssemblyItem(it)&&!FurnishCatalogData.isAccessory(it));
  const kinds=[...new Set(items.map(it=>FurnishProducts.kind(it[0])))];
  const kind=session.pickerKind??FurnishProducts.kind(getF(session.id));
  host.hidden=false;$('#replacement-panel').classList.add('is-picking');$('#replacement-pick').textContent='返回对比';$('#replacement-apply').disabled=true;
  host.innerHTML=`<div class="replacement-picker-head"><b>选择新家具</b><button type="button" class="btn" data-picker-close aria-label="收起选品">${ico('x')}</button></div><label>家具种类<select id="replacement-kind"><option value="all">全部种类</option>${kinds.map(k=>`<option value="${esc(k)}">${esc(nm(k))}</option>`).join('')}</select></label><input id="replacement-query" type="search" placeholder="搜索名称、品牌或型号" aria-label="搜索替换家具"><div id="replacement-picker-count" role="status"></div><div id="replacement-picker-results"></div><button type="button" class="btn" id="replacement-full-library">打开完整家具库 ↗</button>`;
  $('#replacement-kind').value=kinds.includes(kind)?kind:'all';$('#replacement-query').value=session.pickerQuery||'';
  const render=()=>{
   session.pickerKind=$('#replacement-kind').value;session.pickerQuery=$('#replacement-query').value;
   const rows=items.filter(it=>(session.pickerKind==='all'||FurnishProducts.kind(it[0])===session.pickerKind)&&matches(it,session.pickerQuery,0,0));
   $('#replacement-picker-count').textContent=`${rows.length} 款可选家具`;
   $('#replacement-picker-results').innerHTML=rows.map((it,i)=>`<button type="button" data-picker-item="${i}" class="replacement-picker-item ${FurnishCatalogData.itemKey(it)===session.itemKey?'picked':''}"><svg aria-hidden="true" viewBox="${-it[2]*.6} ${-it[3]*.6} ${it[2]*1.2} ${it[3]*1.2}">${furnSVG(it[0],it[2],it[3],it[4],source(it))}</svg><span><b>${esc(nm(it[1]))}</b><small>${it[2]} × ${it[3]} mm · ${esc(nm(FurnishProducts.kind(it[0])))}</small></span><span aria-hidden="true">${FurnishCatalogData.itemKey(it)===session.itemKey?'✓':'＋'}</span></button>`).join('')||'<p class="replacement-empty-copy">没有匹配家具，试试其他种类或关键词。</p>';
   host.querySelectorAll('[data-picker-item]').forEach(b=>b.onclick=()=>choose(rows[+b.dataset.pickerItem]));
  };
  $('#replacement-kind').onchange=render;$('#replacement-query').oninput=render;host.querySelector('[data-picker-close]').onclick=closePicker;
  $('#replacement-full-library').onclick=()=>{closePicker();drawer('lib',true);};
  render();host.scrollIntoView({block:'nearest'});$('#replacement-query').focus({preventScroll:true});closeDrawers();
 }
 function anchorHelp(){
  const f=getF(session.id),text={current:'沿用原家具的尺寸基准：'+(!f.resizeAnchor&&FurnishProducts.slidingResizeFrame(f)?'收门端定位角':tr(...D.resizeAnchors[f.resizeAnchor||'center']))+'。',center:'固定中心点，尺寸向两侧展开。',back:'固定背面中点，随原朝向定位。'};
  $('#replacement-anchor-help').textContent=text[session.anchor];
 }
 function togglePanel(){
  const panel=$('#replacement-panel'),collapsed=panel.classList.toggle('is-collapsed');
  panel.querySelector('.replacement-body').hidden=collapsed;panel.querySelector('.replacement-footer').hidden=collapsed;
  const button=$('#replacement-collapse');button.setAttribute('aria-expanded',String(!collapsed));button.setAttribute('aria-label',collapsed?'展开预览面板':'收起预览面板');button.title=collapsed?'展开预览面板':'收起预览面板';button.textContent=collapsed?'＋':'−';
 }
 function anchorOptions(){
  return [['current','沿用原基准','<path d="M7 9h18v14H7z" stroke-dasharray="3 2"/><path d="M10 12h18v14H10z"/>'],['center','中心固定','<rect x="7" y="8" width="18" height="17" rx="2"/><path d="M16 5v23M4 16h24" stroke-dasharray="2 2"/><circle cx="16" cy="16" r="2" fill="currentColor"/>'],['back','背面固定','<rect x="7" y="8" width="18" height="17" rx="2"/><path d="M4 8h24" stroke-width="3"/><circle cx="16" cy="8" r="2" fill="currentColor"/>']].map(([value,label,shape])=>`<label><input type="radio" name="replacement-anchor" value="${value}" ${value==='current'?'checked':''}><span><svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.3">${shape}</svg><b>${label}</b></span></label>`).join('');
 }
 function preview(){
  if(!session)return;clearOverlay();session.preview=null;session.work=null;
  const info=$('#replacement-info'),apply=$('#replacement-apply'),specsOpen=info.querySelector('.replacement-specs')?.open??!narrow();apply.disabled=true;
  if(!session.candidate){info.innerHTML=`<div class="replacement-pair">${productCard(getF(session.id),'原家具','original')}<button type="button" data-replacement-picker class="replacement-product replacement-empty" title="选择新家具"><span class="replacement-product-label">新家具</span><span class="replacement-empty-icon">＋</span><b>选择新家具</b></button></div><p class="replacement-empty-copy">点击上方卡片，按家具种类查找替换款式。</p>`;return;}
  try{
   const work=prepare(),next=work.furniture.find(f=>f.id===session.id),f=getF(session.id);
   const issues=P.spaceCheck(P.effectivePlan(PLAN,work),work.furniture,{focusId:f.id,scanPassages:false});
   const affected=work.furniture.filter(v=>v.id!==f.id&&JSON.stringify(v)!==JSON.stringify(state.furniture.find(o=>o.id===v.id))).length;
   const detached=['counterLink','laundryHostId'].some(k=>f[k]&&!next[k]);
   const curtainParts=P.curtainPurchaseParts(next),oldCurtainParts=P.curtainPurchaseParts(f);
   const oldPrice=P.furnitureAmount(f,priceOf),price=curtainParts.length?P.furnitureAmount(next,priceOf):session.candidate.price;
   const known=Number.isFinite(price)&&(price>0||session.candidate.id);
   const oldKnown=oldCurtainParts.length?oldCurtainParts.some(part=>part.basis!=='missing'):P.furniturePriceBasis(f,oldPrice)!=='missing';
   const delta=known&&oldKnown?price-oldPrice:null;
   const format=v=>Number.isFinite(v)?Number(v.toFixed(2)):'未知';
   const rows=[['宽',f.w,next.w],['深',f.d,next.d],['高',FurnishProducts.height(f),FurnishProducts.height(next)]];
   info.innerHTML=`<div class="replacement-pair">${productCard(f,'原家具','original')}${productCard(next,'新家具','candidate')}</div><details class="replacement-specs" ${specsOpen?'open':''}><summary>尺寸与参考价</summary><table class="replacement-dimensions"><caption>尺寸对比 <span>mm</span></caption><thead><tr><th scope="col">尺寸</th><th scope="col">原家具</th><th scope="col">增减</th><th scope="col">新家具</th></tr></thead><tbody>${rows.map(([label,old,value])=>`<tr><th scope="row">${label}</th><td>${format(old)}</td><td class="replacement-delta">${Number.isFinite(old)&&Number.isFinite(value)?(value===old?'—':(value>old?'+':'')+format(value-old)):'未知'}</td><td class="${old!==value?'replacement-changed':''}">${format(value)}</td></tr>`).join('')}</tbody></table><div class="replacement-price"><span>新参考价<strong>${known?P.purchaseMoney(price):'未录入'}</strong></span>${delta!==null?`<span class="replacement-price-delta">${delta===0?'价格不变':(delta>0?'+':'')+P.purchaseMoney(delta)}</span>`:''}</div></details><div class="replacement-checks">${affected?`<p class="replacement-notice">关联规则将同步调整 ${affected} 件家具，一并撤销。</p>`:''}${detached?'<p class="replacement-notice">原安装关联将解除，请重新核对位置。</p>':''}${issues.length?`<details open><summary>有 ${issues.length} 项需要留意</summary>${issues.map(v=>`<p class="${v.pending?'project-note':'project-error'}">${esc(v.message)}</p>`).join('')}</details>`:'<div class="replacement-check-ok"><span aria-hidden="true">✓</span>本次空间检查未发现问题</div>'}</div>`;
   overlay(next,work);session.preview=next;session.work=work;window.View3D?.sync();positionPreview();apply.disabled=!$('#replacement-picker').hidden;
  }catch(e){window.View3D?.sync();info.textContent=e.message;}
 }
 function choose(it){
  if(!session||FurnishCatalogData.isAccessory(it))return;
  if(!valid()){cancel();return toast('方案或选择已改变，请重新开始替换');}
  if(FurnishCatalogData.isAssemblyItem(it))return toast(tr('该组合包含多件家具，请选择单件产品替换','This set contains multiple items. Choose one item for replacement.'));
  $('#replacement-picker').hidden=true;$('#replacement-panel').classList.remove('is-picking');session.candidate=source(it);session.itemKey=FurnishCatalogData.itemKey(it);syncCandidateCards();if($('#replacement-panel').classList.contains('is-collapsed'))togglePanel();$('#replacement-subtitle').textContent=nm(session.candidate.name);$('#replacement-pick').textContent='换一款';preview();closeDrawers();
  if(!is3D()&&narrow()&&session?.preview){
   zoomToBox(groupBox([getF(session.id),session.preview]),1000);
   const p=drawingPoint([session.preview.cx,session.preview.cy]);
   view.x0=p[0]-svg.clientWidth/2/view.s;view.y0=p[1]-svg.clientHeight*.23/view.s;applyView();
  }
 }
 function apply(){
  try{
   const work=prepare(),before=session.before;
   mutate(()=>{if(snap()!==before)throw Error('方案已改变，请重新预览');state.furniture=work.furniture;});
   cancel();toast('已替换家具，可一次撤销恢复',{label:tr('撤销','Undo'),fn:undo});
  }catch(e){if($('#replacement-info'))$('#replacement-info').textContent=e.message;else toast(e.message);}
 }
 function afterRender(){if(!session)return;if(!valid())return cancel();preview();}
 async function replacement(){
  if(selItems().length!==1)return toast('请选择单件家具进行替换');
  const f=selItems()[0];if(furnitureLocked(f))return toast('请先解锁家具及所在图层');
  cancel();const token=startToken;closeFabEditor(false);
  if(token!==startToken||selItems().length!==1||selIds()[0]!==f.id||getF(f.id)!==f)return;
  session={id:f.id,planId:PLAN.id,before:snap(),candidate:null,anchor:'current'};$('#stage').classList.add('replacing');
  resetCatalogFilters();libUI.mode='add';libUI.collection='all';
  buildCats();buildLib();
  $('#libTools').insertAdjacentHTML('afterbegin',`<div id="replacement-banner" role="status"><span class="replacement-mode-dot" aria-hidden="true"></span><div><small>替换模式</small><b title="${esc(nm(f.name))}">${esc(nm(f.name))}</b></div><button class="btn" data-replacement-cancel aria-label="退出替换" title="退出替换">${ico('x')}</button></div>`);
  $('#stage').insertAdjacentHTML('beforeend',`<section id="replacement-panel" aria-label="家具替换预览"><div class="replacement-head"><span class="replacement-head-icon" aria-hidden="true">↔</span><div><h3>替换家具</h3><span id="replacement-subtitle">先预览，再决定</span></div><button class="btn" id="replacement-collapse" aria-expanded="true" aria-controls="replacement-content replacement-footer" aria-label="收起预览面板" title="收起预览面板">−</button><button class="btn" data-replacement-cancel aria-label="关闭替换预览" title="关闭替换预览">${ico('x')}</button></div><div class="replacement-body" id="replacement-content"><div id="replacement-info" role="status" aria-live="polite"></div><div id="replacement-picker" hidden></div><fieldset id="replacement-anchor"><legend>定位基准</legend><div class="replacement-anchor-options">${anchorOptions()}</div><p id="replacement-anchor-help"></p></fieldset><div class="replacement-legend"><span><i class="replacement-old-line"></i>原占地</span><span><i class="replacement-new-line"></i>新家具</span></div><details class="replacement-explainer"><summary>替换后会保留什么？</summary><p>保留编号、朝向与分组；使用新品规格、配色和采购资料，采购状态重置为计划购买。背面基准随旋转变化，不自动贴墙或缩放新品。</p></details></div><div class="replacement-footer" id="replacement-footer"><button class="btn" id="replacement-pick">选择家具</button><button class="btn primary" id="replacement-apply" disabled>确认替换<span aria-hidden="true"> →</span></button><small>确认后可一次撤销恢复</small></div></section>`);
  $('#replacement-anchor').onchange=e=>{if(e.target.name!=='replacement-anchor')return;session.anchor=e.target.value;anchorHelp();preview();};
  $('#replacement-collapse').onclick=togglePanel;anchorHelp();
  $('#replacement-pick').onclick=()=>$('#replacement-picker').hidden?openPicker():closePicker();$('#replacement-apply').onclick=apply;
  preview();drawer('lib',true);
 }
 window.FurnishCatalog={matches,replacement,details,active,previewWork:()=>session?.work&&valid()?session.work:null,isCandidate:it=>!!session?.itemKey&&FurnishCatalogData.itemKey(it)===session.itemKey,choose,afterRender,afterView:positionPreview,selectionChanged,cancel,preferredCategory:()=>session?libAll().find(c=>c.items.some(it=>it[0]===getF(session.id)?.type))?.cat:null};
 document.addEventListener('click',e=>{if(e.target.closest('[data-replace-furniture]'))replacement();if(e.target.closest('[data-replacement-cancel]'))cancel();if(e.target.closest('[data-replacement-picker]'))openPicker();});
 addEventListener('keydown',e=>{if(session&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(!$('#replacement-picker').hidden)closePicker();else cancel();}},true);
})();
