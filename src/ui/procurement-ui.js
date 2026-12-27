/* Procurement progress uses placed furniture as the source of truth. */
(function(){
 'use strict';const P=FurnishProject;
 const dimensions=f=>f.component==='track'?`${f.w} mm`:f.component==='motor'&&f.w===null?tr('尺寸待确认','Dimensions pending'):`${f.w} × ${f.d} × ${f.h??'待录入'} mm`;
 const cash=value=>P.purchaseMoney(value,2);
 const basisLabel={reference:'参考价',confirmed:'录入价',missing:'待填写'};
 function list(){return P.procurement(P.effectivePlan(PLAN,state),state,priceOf);}
 const purchaseRefs=item=>item.ids.map(id=>({id,...(item.component?{component:item.component}:{})}));
 function budgetView(){
  const rows=state.renovation||[],links=P.budgetLinks(rows);
  return item=>{
   const refs=purchaseRefs(item),indices=refs.map(ref=>links.get(P.budgetRefKey(ref)));
   const linked=[...new Set(indices.filter(i=>i!==undefined))];
   const missing=refs.filter((_,i)=>indices[i]===undefined);
   const unitRows=linked.map(i=>rows[i]);
   const consistent=!missing.length&&unitRows.every(row=>row.source==='manual'&&!row.pending&&row.quantity===row.purchaseRefs.length&&['件','台','套','个','樘'].includes(row.unit));
   const price=consistent&&unitRows.every(row=>row.price===unitRows[0].price)?unitRows[0].price:null;
   const subtotal=consistent&&unitRows.every(row=>row.price!==null)?indices.reduce((sum,i)=>sum+rows[i].price,0):null;
   const label=!linked.length?'未列入预算':missing.length?'部分已列入':unitRows.some(row=>row.pending)?tr(...P.budgetPendingLabel(unitRows.find(row=>row.pending))):unitRows.some(row=>row.price===null)?'待询价':price===null?'见预算条目':'预算单价';
   return {linked,missing,price,subtotal,label};
  };
 }
 function exportList(){
  const budget=budgetView(),headers=['显示名称','种类','品牌','型号／产品名','宽 mm','深 mm','高 mm','数量','所在房间','预算单价','预算关联','预算小计','采购状态','价格日期','来源链接','采购备注','帘体参考价 元/m','每套帘布用量 m','轨道长度 m','褶倍率'];
  const rows=list().items.map(f=>{const price=budget(f);return [nm(f.name),f.kind,f.brand,f.model,f.w,f.d,f.h??'待录入',f.quantity,f.rooms.join('、'),price.price,price.label,price.subtotal===null?'':Number(price.subtotal.toFixed(2)),P.purchaseStates[f.status],f.priceDate,f.sourceUrl,f.note,f.fabricEstimate?.rate,f.fabricEstimate?.meters,f.fabricEstimate?.trackMeters,f.fabricEstimate?.fullness];});
  download('采购清单-'+PLAN.name+'.csv',new Blob([P.csv([headers,...rows])],{type:'text/csv;charset=utf-8'}));
 }
 function editGroup(item,returnToList){
  const back=returnToList||open;
  const shownPrice=item.basis!=='missing'&&Number.isFinite(item.price)?String(item.price):'',fields=item.component?[]:[['brand','品牌',item.brand],['model','型号／产品名',item.model],['priceDate','价格日期',item.priceDate],['sourceUrl','购买／价格来源链接',item.sourceUrl]];
  const edited=new Set();let priceEdited=false;openDialog({workspace:'design-budget',onClose:returnToList,title:tr('编辑本组采购资料','Edit group purchase details'),body:`<p><b>${esc(nm(item.name))}</b> · ${item.quantity} 件 · ${item.w===undefined||item.d===undefined?'多种尺寸':dimensions(item)}<br>${esc(item.rooms.join('、'))}</p><p class="project-note">${item.component?'按每套录入该分项单价。留空可恢复参考价或待询价。':'本组家具统一更新商品资料价格。请在「工程预算」中维护工程单价。'}</p><div class="project-grid">${fields.map(([key,label,value])=>`<label>${label}<input id="purchase-group-${key}" type="${key==='priceDate'?'date':key==='sourceUrl'?'url':'text'}" maxlength="${key==='name'?80:500}" value="${esc(value||'')}" placeholder="${value===undefined?'各件不同，留空保留':''}"></label>`).join('')}<label>单价 ¥（当前${basisLabel[item.basis]??(item.estimated===undefined?'各件不同':item.estimated?'参考价':'录入价')}）<input id="purchase-group-price" type="number" min="0" max="10000000" step="any" value="${shownPrice}"></label></div><p><label><input id="purchase-group-reference" type="checkbox">恢复本组家具的来源参考价</label></p><p id="purchase-group-error" class="project-error" role="alert"></p>`,actions:[{label:tr('返回清单','Back to list'),fn:()=>{back();return false;}},{label:tr('保存本组资料','Save group details'),cls:'primary',fn:()=>{try{
   const patch={};for(const [key,,before] of fields){const value=$('#purchase-group-'+key).value.trim();if(edited.has(key)||value!==(before||''))patch[key]=value;}
   const reference=$('#purchase-group-reference').checked,priceText=$('#purchase-group-price').value.trim();if(reference)patch.price=null;else if(priceEdited||priceText!==shownPrice){const price=Number(priceText);if(priceText&&(!Number.isFinite(price)||price<0||price>1e7))throw Error('单价须为 0–10000000 元');patch.price=priceText?price:null;}
   if(Object.keys(patch).length){const next=P.updatePurchaseGroup(state,item.ids,patch,item.component);mutate(()=>state.furniture=next.furniture);}back();toast(tr('本组采购资料已保存，可撤销。','Group details saved; undo is available.'));return false;
  }catch(e){$('#purchase-group-error').textContent=e.message;return false;}}}],onOpen:()=>{for(const [key] of fields)$('#purchase-group-'+key).oninput=()=>edited.add(key);$('#purchase-group-price').oninput=()=>priceEdited=true;$('#purchase-group-reference').onchange=e=>$('#purchase-group-price').disabled=e.target.checked;}});
 }
 function open(filter='all',{query='',sort='',selection,scroll=0,focus,position=0,views={},drafts=new Map()}={}){
  const items=list().items,budget=budgetView(),budgetRows=state.renovation||[];
  const statuses=Object.entries(P.purchaseStates);
  let selected,visible=[];
  const matches=(item,target)=>target?.component===item.component&&item.ids.includes(target?.id);
  const identity=item=>item&&{id:item.ids[0],component:item.component};
  const resume=focus=>({query,sort,drafts,selection:identity(selected),scroll:$('#purchase-results').scrollTop,focus,position:Math.max(0,visible.indexOf(selected)),views});
  function capture(focus){
   const view=resume(focus);
   return nextViews=>open(filter,{...view,views:nextViews});
  }
  const body=`<div class="purchase-workspace">
   ${FurnishWorkspace.budgetNavigation('purchases')}
   <div class="purchase-filters">
    <label for="purchase-search">${tr('搜索','Search')}<input id="purchase-search" type="search" value="${esc(query)}" placeholder="${tr('名称、品牌、型号或房间','Name, brand, model or room')}"></label>
    <label for="purchase-filter">${tr('采购状态','Purchase status')}<select id="purchase-filter"><option value="all">${tr('全部','All')}</option>${statuses.map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
    <label>排序<select id="purchase-sort"><option value="">默认顺序</option><option value="name">项目名称</option><option value="room">所在房间</option><option value="quantity">数量从多到少</option><option value="subtotal">预算小计从高到低</option></select></label>
    <span id="purchase-count" role="status"></span>
    <button type="button" class="btn" id="purchase-export">${tr('导出完整采购 CSV','Export complete purchase CSV')}</button>
   </div>
   <div class="purchase-browser">
    <div id="purchase-results" tabindex="0" role="region" aria-label="${tr('采购条目','Purchase items')}">
     <table class="project-table purchase-table"><thead><tr>
      <th scope="col">${tr('家具与规格','Item and size')}</th>
      <th scope="col">${tr('房间','Room')}</th>
      <th scope="col" class="purchase-number">${tr('数量','Qty')}</th>
      <th scope="col" class="purchase-number">${tr('预算单价／小计','Budget unit / subtotal')}</th>
      <th scope="col">${tr('状态','Status')}</th>
     </tr></thead><tbody id="purchase-rows"></tbody></table>
     <p id="purchase-empty" class="project-note" hidden>${tr('没有符合条件的条目。','No matching items.')}</p>
    </div>
    <section id="purchase-details" aria-label="${tr('采购详情','Purchase details')}"></section>
   </div>
  </div>`;
  function renderDetails(){
   const details=$('#purchase-details'),item=selected;
   if(!item){details.innerHTML=`<p class="project-note">${tr('选择一组家具查看采购详情。','Select an item to view purchase details.')}</p>`;return;}
   const linked=budget(item);
   details.innerHTML=`<h2>${esc(nm(item.name))}</h2><p>${esc(item.kind)} · ${item.quantity} 件 · ${dimensions(item)}</p>
    <dl class="purchase-specs">
     <dt>房间</dt><dd>${esc(item.rooms.join('、')||'—')}</dd>
     <dt>品牌／型号</dt><dd>${esc([item.brand,item.model].filter(Boolean).join(' ')||'未记录')}</dd>
     <dt>预算单价</dt><dd>${linked.price===null?linked.label:cash(linked.price)}</dd>
     <dt>预算小计</dt><dd>${linked.subtotal===null?'—':cash(linked.subtotal)}</dd>
     <dt>商品资料价格日期</dt><dd>${esc(item.priceDate||'未记录')}</dd>
    </dl>
    ${item.fabricEstimate?`<p class="project-note">${P.curtainFabricFormula(item.fabricEstimate)} · 帘布用量 ${item.fabricEstimate.meters} m</p>`:''}
    <div class="purchase-fields">
     <label for="purchase-status">采购状态<select id="purchase-status">${statuses.map(([id,label])=>`<option value="${id}" ${item.status===id?'selected':''}>${label}</option>`).join('')}</select></label>
     <label for="purchase-note">采购备注<textarea id="purchase-note" maxlength="500" rows="3">${esc(item.note)}</textarea></label>
    </div>
    ${item.component?`<p class="project-note">${tr('同一窗帘的分项共用采购状态和备注。','Curtain components share status and notes.')}</p>`:''}
    <p id="purchase-error" class="project-error" role="alert"></p>
    <div class="actions purchase-detail-actions">
     <button type="button" class="btn primary" id="purchase-apply">保存采购信息</button>
     ${linked.linked.map(i=>`<button type="button" class="btn" data-purchase-budget="${i}">查看预算 · ${esc(budgetRows[i].name)}</button>`).join('')}
     ${linked.missing.length?`<button type="button" class="btn" id="purchase-add-budget">${linked.linked.length?'将其余需求列入预算':'列入预算'}</button>`:''}
     <button type="button" class="btn" id="purchase-group-edit">编辑本组资料</button>
     <button type="button" class="btn" id="purchase-edit">编辑首件尺寸／模型</button>
     <button type="button" class="btn" id="purchase-locate">定位首件</button>
     ${/^https?:\/\//i.test(item.sourceUrl)?`<a class="btn" href="${esc(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">价格来源</a>`:''}
    </div>`;
   // A search can change the selected row. Restore only the same group with unchanged saved values.
   const draftKey=JSON.stringify([item.component,[...item.ids].sort(),item.status,item.note]);
   const note=$('#purchase-note'),status=$('#purchase-status'),draft=drafts.get(draftKey);
   if(draft){note.value=draft.note;status.value=draft.status;}
   const remember=()=>{
    if(note.value===(item.note||'')&&status.value===item.status)drafts.delete(draftKey);
    else drafts.set(draftKey,{note:note.value,status:status.value});
    $('#purchase-apply').textContent=drafts.has(draftKey)?tr('保存采购信息 · 未保存','Save changes · Unsaved'):tr('保存采购信息','Save purchase details');
   };
   note.oninput=status.onchange=remember;
   if(draft)remember();
   const budgetViews=()=>({...views,purchases:capture('#purchase-group-edit')});
   details.querySelectorAll('[data-purchase-budget]').forEach(button=>button.onclick=()=>FurnishWorkspace.open('budget',{budgetIndex:Number(button.dataset.purchaseBudget),views:budgetViews()}));
   const addBudget=$('#purchase-add-budget');
   if(addBudget)addBudget.onclick=()=>{
    const note=[item.basis==='missing'?'':`商品资料单价 ${cash(item.price)}，请核对后填入预算单价。`,item.sourceUrl].filter(Boolean).join(' ');
    FurnishWorkspace.open('budget',{seed:{name:nm(item.name).slice(0,80),unit:item.component?'套':'件',section:'unassigned',
     quantity:linked.missing.length,purchaseRefs:linked.missing,materialNote:[item.brand,item.model].filter(Boolean).join(' ').slice(0,1000),reviewNote:note.slice(0,1000)},views:budgetViews()});
   };
   $('#purchase-group-edit').onclick=()=>{const view=resume('#purchase-group-edit');editGroup(item,()=>open(filter,view));};
   $('#purchase-apply').onclick=()=>{
    try{
     const patch={purchaseStatus:$('#purchase-status').value,purchaseNote:$('#purchase-note').value.trim()};
     const next=P.updatePurchaseGroup(state,item.ids,patch,item.component),view=resume('#purchase-apply');
     mutate(()=>state.furniture=next.furniture);
     drafts.delete(draftKey);
     open(filter,view);
     toast(tr('采购信息已保存。','Purchase information saved.'));
    }catch(error){$('#purchase-error').textContent=error.message;}
   };
   $('#purchase-edit').onclick=()=>{
    const id=item.ids[0],view=resume('#purchase-edit');
    closeDialog();
    select({kind:'furn',id});
    if(item.component)drawer('panel',true);
    else FurnishWorkspace.open('products',{productId:id,onClose:()=>open(filter,view),workspaceAction:'design-budget'});
   };
   $('#purchase-locate').onclick=()=>{closeDialog();focusItem(item.ids[0]);};
  }
  function render(){
   const term=query.trim().toLocaleLowerCase(),results=$('#purchase-results');
   visible=items.filter(item=>(filter==='all'||item.status===filter)
    &&[item.name,nm(item.name),item.kind,item.brand,item.model,...item.rooms].join(' ').toLocaleLowerCase().includes(term));
   if(sort){
    const key=item=>sort==='room'?item.rooms.join('、'):sort==='name'?nm(item.name):sort==='quantity'?item.quantity:budget(item).subtotal;
    const keys=new Map(visible.map(item=>[item,key(item)]));
    visible.sort((a,b)=>{
     const x=keys.get(a),y=keys.get(b);
     if(x==null||y==null)return Number(x==null)-Number(y==null);
     return typeof x==='number'?y-x:x.localeCompare(y,'zh-CN',{numeric:true});
    });
   }
   selected=visible.find(item=>matches(item,selection))||visible[Math.min(position,visible.length-1)];
   selection=identity(selected);
   const count=visible.reduce((sum,item)=>sum+item.quantity,0);
   $('#purchase-count').textContent=tr(`${count} 件 · ${visible.length} 组`,`${count} items · ${visible.length} groups`);
   $('#purchase-empty').hidden=!!visible.length;
   $('#purchase-rows').innerHTML=visible.map((item,i)=>{const price=budget(item);return `<tr data-purchase-row="${i}">
    <th scope="row"><button type="button" class="purchase-entry" data-purchase-select="${i}" aria-pressed="${item===selected}">${esc(nm(item.name))}<small>${esc(item.kind)} · ${dimensions(item)}</small></button></th>
    <td>${esc(item.rooms.join('、')||'—')}</td><td class="purchase-number">${item.quantity}</td>
    <td class="purchase-number">${price.price===null?price.label:cash(price.price)}${price.subtotal===null?'':`<small>${cash(price.subtotal)}</small>`}</td>
    <td>${P.purchaseStates[item.status]}</td></tr>`;}).join('');
   results.scrollTop=scroll;
   renderDetails();
  }
  openDialog({workspace:'design-budget',title:tr('家具家电采购清单','Furniture & appliance list'),body,onOpen:()=>{
   FurnishWorkspace.bindBudgetNavigation('purchases',{views,capture:()=>capture()});
   const search=$('#purchase-search'),status=$('#purchase-filter'),rows=$('#purchase-rows');
   status.value=filter;
   $('#purchase-sort').value=sort;
   $('#purchase-sort').onchange=e=>{
    sort=e.target.value;scroll=position=0;render();
   };
   search.oninput=()=>{query=search.value;scroll=position=0;render();};
   status.onchange=()=>{filter=status.value;scroll=position=0;render();};
   $('#purchase-export').onclick=exportList;
   rows.onclick=event=>{
    const row=event.target.closest('[data-purchase-row]');
    if(!row)return;
    selected=visible[Number(row.dataset.purchaseRow)];
    selection=identity(selected);
    rows.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
    row.querySelector('[data-purchase-select]').setAttribute('aria-pressed','true');
    renderDetails();
   };
   render();
   if(focus){
    rows.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:'nearest'});
    $(focus)?.focus({preventScroll:true});
   }
  }});
 }
 function editSelection(){const ids=selIds(),furniture=state.furniture.filter(f=>ids.includes(f.id));if(!furniture.length)return toast('请先选择家具');if(furniture.some(f=>FurnishProducts.curtainDrive(f)))return open();const common=fn=>furniture.every(f=>fn(f)===fn(furniture[0]))?fn(furniture[0]):undefined,item={ids,quantity:ids.length,name:common(f=>f.name)||'选中家具',rooms:[...new Set(list().items.filter(g=>g.ids.some(id=>ids.includes(id))).flatMap(g=>g.rooms))],price:common(priceOf),estimated:common(f=>f.price===undefined)};for(const key of ['brand','model','priceDate','sourceUrl','w','d','h'])item[key]=common(f=>f[key]??(['w','d','h'].includes(key)?undefined:''));editGroup(item);}
 window.FurnishPurchases={open,exportList,list,editSelection};document.addEventListener('click',e=>{if(e.target.closest('#selection-product-details'))editSelection();});const previous=FurnishWorkspace.open;FurnishWorkspace.open=(tab,options)=>{if(tab==='purchases')return open();previous(tab,options);if(tab==='products'){$('#project-content').insertAdjacentHTML('afterbegin','<p><button class="btn" id="products-purchases">查看采购清单</button></p>');$('#products-purchases').onclick=()=>open();}};
})();
