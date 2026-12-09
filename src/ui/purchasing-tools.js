/* Purchase ledger, through the same current-work mutation and backup path. */
(function(){
'use strict';
const clone=value=>JSON.parse(JSON.stringify(value));
const C=FurnishPurchasing,P=FurnishProject,t=(zh,en)=>tr(zh,en),plan=()=>P.effectivePlan(PLAN,state),stats=()=>C.summary(plan(),state,MATS,priceOf),quantity=v=>Number(v.toFixed(3)).toLocaleString(),money=v=>'¥'+v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const unit=u=>t(C.units[u],{item:'items',m2:'m²',piece:'pieces',pack:'packs',lot:'lots'}[u]);
const warning=w=>t({missing:'关联项目已移除',unit:'计量单位已变化',changed:'产品或材料规格已变化'}[w.reason],{missing:'Linked item removed',unit:'Unit changed',changed:'Product or material specification changed'}[w.reason]);
function summaryHTML(s){return `<div class="purchase-totals">${[[t('工程预算合计','Project budget'),s.budget],[t('订单总额','Order amount'),s.orderedAmount],[t('累计实付','Recorded payments'),s.paid],[t('订单待付款','Order balance'),s.outstanding],[t('预算减实付','Budget less payments'),s.balance]].map(([n,v])=>`<div><small>${n}</small><strong>${money(v)}</strong></div>`).join('')}</div><p class="muted">${t('实付仅统计本地订单录入的付款，预算减实付不代表最终结余。旧采购状态不自动折算金额或数量。','Payments come only from local order records; budget less payments is not final savings. Legacy statuses do not imply quantities or payments.')}</p>`;}
function demandHTML(s){return `<div class="purchase-scroll"><table class="project-table"><thead><tr>${[t('关联项目','Linked item'),t('需求','Need'),t('已下单','Ordered'),t('已到货','Received'),t('待到货','Awaiting'),t('还需下单','To order')].map(n=>`<th>${n}</th>`).join('')}</tr></thead><tbody>${s.items.map(d=>`<tr><td>${esc(nm(d.name))}<small>${unit(d.unit)}${d.kind==='furniture'?' · '+esc(d.target.slice(-8)):''}${d.excess?' · '+t('超订','Excess')+' '+quantity(d.excess):''}</small></td>${[d.quantity,d.ordered,d.received,d.awaiting,d.remaining].map(v=>`<td>${quantity(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}
function receiptStatus(order){
 const complete=order.lines.filter(line=>line.received===line.quantity).length;
 const status=complete===order.lines.length?t('已到齐','Complete')
  :order.lines.some(line=>line.received>0)?t('部分到货','Partially received'):t('待到货','Awaiting delivery');
 const receiptUnit=order.lines[0].unit;
 if(order.lines.every(line=>line.unit===receiptUnit)){
  const ordered=order.lines.reduce((sum,line)=>sum+line.quantity,0);
  const received=order.lines.reduce((sum,line)=>sum+line.received,0);
  return {status,detail:`${quantity(received)} / ${quantity(ordered)} ${unit(receiptUnit)}`};
 }
 return {status,detail:t(`${complete}/${order.lines.length} 行到齐`,`${complete}/${order.lines.length} lines complete`)};
}
function orderRows(orders,activeId){
 if(!orders.length)return `<p class="order-empty">${t('尚未记录订单。','No orders recorded.')}</p>`;
 return `<table class="project-table purchase-table"><thead><tr>
  <th scope="col">${t('订单／商家','Order / vendor')}</th>
  <th scope="col">${t('到货进度','Delivery')}</th>
  <th scope="col" class="purchase-number">${t('订单总额','Amount')}</th>
  <th scope="col" class="purchase-number">${t('待付款','Balance')}</th>
 </tr></thead><tbody>${orders.map(order=>{
  const {status,detail}=receiptStatus(order),total=C.orderTotal(order);
  return `<tr data-ledger-order="${esc(order.id)}">
   <th scope="row"><button type="button" class="purchase-entry" aria-pressed="${order.id===activeId}">${esc(C.directOrder(order)?order.lines[0].name:order.number||order.id)}
   <small>${esc([order.vendor,order.date].filter(Boolean).join(' · ')||'—')}</small></button></th>
   <td>${status}<small>${detail}</small></td>
   <td class="purchase-number">${money(total)}</td>
   <td class="purchase-number">${money(Math.max(0,total-order.paid))}</td>
  </tr>`;
 }).join('')}</tbody></table>`;
}
function saveBudgetPurchase(index,values){
 const rows=[...(state.renovation||[])],row=rows[index];
 const activity=stats().budgetActivity[index];
 if(!row||activity.orders.length&&!activity.direct)throw Error('此条目已有订单，请在关联订单中登记付款。');
 rows[index]={...row,id:row.id||uid()};
 const orders=C.recordBudgetPurchase(state.purchaseOrders||[],rows[index],values,()=>newOrder([]));
 if(values.status==='planned'&&!row.id)return;
 mutate(()=>{state.renovation=rows;state.purchaseOrders=orders;});
}
function savePayment(id,paid,expected){
 const orders=state.purchaseOrders||[],previous=orders.find(order=>order.id===id);
 if(!previous||previous.paid!==expected.paid||C.orderTotal(previous)!==expected.total)throw Error('订单已变更，请重新选择预算条目。');
 const next=C.validate(orders.map(order=>order===previous?{...order,paid}:order));
 mutate(()=>state.purchaseOrders=next);
}
function open({views={},resume,purchaseItems}={}){
 let ledger=stats(),activeId=resume?resume.activeId:ledger.orders[0]?.id??null,tab=resume?.tab??'orders';
 const drafts=resume?.drafts??new Map();
 if(!drafts.has(activeId)&&!ledger.orders.some(order=>order.id===activeId))activeId=ledger.orders[0]?.id??null;
 if(purchaseItems?.length){
  const draft=newOrder(purchaseItems.map(newLine));
  activeId=draft.id;tab='orders';
  drafts.set(activeId,{draft});
 }
 const body=`<div class="purchase-workspace order-workspace">
  ${FurnishWorkspace.budgetNavigation('orders')}
  <div id="order-summary"></div>
  <div class="purchase-browser order-browser">
   <section class="order-directory" aria-label="${t('订单及到货进度','Orders and delivery progress')}">
    <div class="order-directory-tools">
     <div class="actions" role="group" aria-label="${t('查看采购台账','Ledger views')}">
      <button type="button" class="btn" data-ledger-view="orders" aria-pressed="true">${t('订单','Orders')}</button>
      <button type="button" class="btn" data-ledger-view="demand" aria-pressed="false">${t('需求与到货','Demand and receipts')}</button>
     </div>
     <div class="actions">
      <button type="button" class="btn" id="purchase-csv">${t('导出采购台账 CSV','Export purchase ledger CSV')}</button>
      <button type="button" class="btn primary" id="purchase-new">${t('新增订单','New order')}</button>
     </div>
    </div>
    <div id="order-directory-content" class="order-scroll" tabindex="0" role="region" aria-label="${t('采购台账明细','Ledger details')}"></div>
   </section>
   <section id="order-editor" aria-label="${t('订单详情','Order details')}"></section>
  </div>
 </div>`;
 const refresh=()=>{
  ledger=stats();
  $('#order-summary').innerHTML=summaryHTML(ledger);
  renderList();
 };
 function renderList(){
  const list=$('#order-directory-content'),scroll=list.scrollTop;
  for(const button of document.querySelectorAll('[data-ledger-view]'))button.setAttribute('aria-pressed',String(button.dataset.ledgerView===tab));
  if(tab==='orders')list.innerHTML=orderRows(ledger.orders,activeId);
  else list.innerHTML=demandHTML(ledger)+(ledger.warnings.length?`<details class="order-warnings"><summary>${t(`${ledger.warnings.length} 行历史关联需核对`,`${ledger.warnings.length} historical links to review`)}</summary><p>${t('以下历史行未抵扣当前需求，金额仍保留。','These historical lines do not fulfil current demand; amounts are retained.')}</p><ul>${ledger.warnings.map(item=>`<li>${esc(item.name)} · ${warning(item)}</li>`).join('')}</ul></details>`:'');
  list.scrollTop=scroll;
 }
 function selectOrder(id){
  activeId=id;
  let entry=drafts.get(id);
  const existing=ledger.orders.find(order=>order.id===id);
  if(entry?.original!==undefined&&entry.original!==JSON.stringify(existing)&&entry.original===JSON.stringify(entry.draft)){
   drafts.delete(id);entry=undefined;
  }
  if(!entry&&existing){
   entry={draft:clone(existing),original:JSON.stringify(existing)};
   drafts.set(id,entry);
  }
  if(existing&&C.directOrder(existing)){
   const [line]=existing.lines,index=(state.renovation||[]).findIndex(row=>row.id===line.target);
   $('#order-editor').innerHTML=`<div class="order-empty">
    <h2>${esc(index<0?line.name:state.renovation[index].name)}</h2>
    <p>${line.received?t('已到货／已完成','Received / complete'):t('已购买／已下单','Purchased / ordered')} · ${t('累计实付','Cumulative paid')} ${money(existing.paid)}</p>
    ${index<0?`<p>${t('原预算条目已移除。','The original budget item was removed.')}</p>`:`<button type="button" id="order-budget-entry" class="btn">${t('打开预算条目','Open budget item')}</button>`}
   </div>`;
   const see=$('#order-budget-entry');
   if(see)see.onclick=()=>FurnishWorkspace.open('budget',{budgetIndex:index,views:{...views,
    orders:(next,{purchaseItems}={})=>open({views:next,resume:{activeId,tab,drafts},purchaseItems})}});
  }
  else if(entry)editOrder(entry,ledger,{save,remove,reset});
  else $('#order-editor').innerHTML=`<p class="order-empty">${t('新增一张订单，登记明细、到货和付款。','Add an order to record its items, deliveries and payments.')}</p>`;
  renderList();
 }
 function reset(){
  drafts.delete(activeId);
  selectOrder(activeId===null?ledger.orders[0]?.id??null:activeId);
 }
 function savedOrders(entry){
  const orders=clone(state.purchaseOrders||[]);
  const index=orders.findIndex(order=>order.id===entry.draft.id);
  if(entry.original===undefined?index>=0:JSON.stringify(orders[index])!==entry.original)
   throw Error(t('这张订单已变更，请重新打开台账。','This order has changed. Reopen the ledger.'));
  return {orders,index};
 }
 function save(entry){
  const {draft}=entry,{orders,index}=savedOrders(entry);
  if(index<0)orders.push(draft);
  else orders[index]=draft;
  const validated=C.validate(orders);
  mutate(()=>state.purchaseOrders=validated);
  drafts.delete(activeId);
  refresh();
  selectOrder(draft.id);
  $('#order-save').focus({preventScroll:true});
  $('#order-save-status').textContent=t('订单已保存','Order saved');
 }
 function remove(entry){
  const {orders,index}=savedOrders(entry);
  orders.splice(index,1);
  mutate(()=>state.purchaseOrders=orders);
  drafts.delete(activeId);
  refresh();
  selectOrder(ledger.orders[index]?.id??ledger.orders.at(-1)?.id??null);
  toast(t('已删除订单，可撤销。','Order removed; undo available.'));
 }
 openDialog({workspace:'design-budget',title:t('工程预算与采购','Budget and procurement'),body,onOpen:()=>{
   FurnishWorkspace.bindBudgetNavigation('orders',{views,capture:()=>(nextViews,{purchaseItems}={})=>open({views:nextViews,resume:{activeId,tab,drafts},purchaseItems})});
   $('#purchase-csv').onclick=exportCSV;
   $('#purchase-new').onclick=()=>{
    if(!drafts.has(null)){
     drafts.set(null,{draft:newOrder([newLine(ledger.items[0])])});
    }
    selectOrder(null);
    $('#order-number').focus();
   };
   document.querySelectorAll('[data-ledger-view]').forEach(button=>button.onclick=()=>{
    tab=button.dataset.ledgerView;
    $('#order-directory-content').scrollTop=0;
    renderList();
   });
   $('#order-directory-content').onclick=event=>{
    const row=event.target.closest('[data-ledger-order]');
    if(!row)return;
    selectOrder(row.dataset.ledgerOrder);
    [...document.querySelectorAll('[data-ledger-order]')].find(item=>item.dataset.ledgerOrder===activeId)
     ?.querySelector('button').focus({preventScroll:true});
   };
   refresh();
   selectOrder(activeId);
   if(purchaseItems?.length)$('#order-number').focus();
  }});
}
function newOrder(lines){
 const date=new Date(),localDate=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
 return {id:uid(),number:'',date:localDate,vendor:'',note:'',shipping:0,discount:0,paid:0,lines};
}
function newLine(item){
 return item?{kind:item.kind,target:item.target,name:item.name,signature:item.signature,unit:item.unit,quantity:item.remaining||1,received:0,unitPrice:null}
  :{kind:'other',target:'',name:'',signature:'',unit:'lot',quantity:1,received:0,unitPrice:null};
}
function editOrder(entry,ledger,{save,remove,reset}){
 const {draft,original}=entry,editor=$('#order-editor');
 const fields=[['number','订单号','Order number'],['vendor','商家','Vendor'],['date','订单日期','Order date']];
 const amounts=[['shipping','运费／附加费用','Shipping / extras'],['discount','优惠金额','Discount'],['paid','累计实付','Cumulative paid']];
 const values=[['quantity','下单数量','Ordered'],['received','累计到货','Received'],['unitPrice','实际单价','Unit price']];
 const numeric=value=>Number.isFinite(value)?value:'';
 const readNumber=input=>input.value===''?null:input.valueAsNumber;
 const key=item=>item.kind+':'+item.target;
 const demands=ledger.items,byTarget=new Map(demands.map((item,index)=>[key(item),index]));
 const recordedLines=entry.recordedLines??=new Set(original===undefined?[]:draft.lines);
 const title=original===undefined?t('新增订单','New order'):draft.number||t('订单详情','Order details');
 editor.innerHTML=`<form id="order-editor-form" novalidate>
  <div class="order-scroll order-edit-fields">
   <h2>${esc(title)}</h2>
   <div class="project-grid order-field-grid">${fields.map(([id,zh,en])=>`<label>${t(zh,en)}<input id="order-${id}" ${id==='date'?'type="date"':''} maxlength="${id==='vendor'?120:80}" value="${esc(draft[id])}"></label>`).join('')}</div>
   <div class="order-section-heading"><h3>${t('订单明细与到货','Line items and deliveries')}</h3><button type="button" class="btn" id="order-add-line">${t('添加明细','Add line')}</button></div>
   <div id="order-lines"></div>
   <h3>${t('费用与付款','Charges and payment')}</h3>
   <div class="project-grid order-field-grid">${amounts.map(([id,zh,en])=>`<label>${t(zh,en)}<input id="order-${id}" type="number" min="0" step="0.01" value="${numeric(draft[id])}"></label>`).join('')}</div>
   <label class="order-note">${t('订单备注','Order notes')}<textarea id="order-note" maxlength="1000" rows="2">${esc(draft.note)}</textarea></label>
  </div>
  <div class="order-editor-footer">
   <p id="order-error" class="project-error" role="alert"></p>
   <div class="order-total-row"><p id="order-total" role="status"></p><small id="order-save-status" role="status"></small></div>
   <div class="actions">
    ${original===undefined?'':`<button type="button" class="btn danger" id="order-remove">${t('删除订单','Delete order')}</button>`}
    <button type="button" class="btn" id="order-reset">${t('取消修改','Discard changes')}</button>
    <button type="submit" class="btn primary" id="order-save">${t('保存订单','Save order')}</button>
   </div>
  </div>
 </form>`;
 function preview(){
  const total=C.orderTotal(draft),priced=draft.lines.length&&draft.lines.every(line=>Number.isFinite(line.unitPrice)&&Number.isFinite(line.quantity))
   &&Number.isFinite(draft.shipping)&&Number.isFinite(draft.discount)&&Number.isFinite(total);
  const balance=priced&&Number.isFinite(draft.paid)?money(Math.max(0,total-draft.paid)):'—';
  $('#order-total').textContent=`${t('订单总额','Order amount')} ${priced?money(total):'—'} · ${t('待付款','Balance')} ${balance}`;
 }
 function paint(){
  const lines=$('#order-lines');
  lines.innerHTML=draft.lines.map((line,index)=>{
   const linkedIndex=byTarget.get(key(line)),linked=demands[linkedIndex];
   const current=linked&&linked.signature===line.signature&&linked.unit===line.unit;
   return `<article class="purchase-line" data-order-line="${index}">
    <div class="order-line-target">
     <label>${t('关联项目','Linked item')}<select data-line-target>
      ${!current&&line.kind!=='other'?`<option value="legacy" selected>${esc(line.name)} · ${t('历史关联','Historical link')}</option>`:''}
      ${demands.map((item,i)=>`<option value="${i}" ${current&&i===linkedIndex?'selected':''}>${esc(nm(item.name))} · ${unit(item.unit)}${item.kind==='furniture'?' · '+esc(item.target.slice(-8)):''}</option>`).join('')}
      <option value="other" ${line.kind==='other'?'selected':''}>${t('其他费用／施工','Other cost / construction')}</option></select></label>
     <button type="button" class="btn danger" data-line-remove aria-label="${t(`删除第 ${index+1} 行`,`Remove line ${index+1}`)}">${t('删除','Remove')}</button>
    </div>
    ${line.kind==='other'? `<label>${t('费用名称','Cost name')}<input data-line-name maxlength="120" value="${esc(line.name)}"></label>`
     :`<p class="project-note">${t('当前参考价','Current reference')} ${linked&&linked.basis!=='missing'?money(linked.price):'—'} / ${unit(line.unit)}${current?'':' · '+t('历史行保留原关联','Original link retained')}</p>`}
    <div class="project-grid order-field-grid">${values.map(([id,zh,en])=>`<label>${t(zh,en)} (${id==='unitPrice'?t('元','CNY'):unit(line.unit)})<input data-line-${id} type="number" min="0" step="${id==='unitPrice'?'0.01':line.unit==='m2'?'any':'1'}" value="${numeric(line[id])}"></label>`).join('')}</div>
   </article>`;
  }).join('');
  for(const row of lines.querySelectorAll('[data-order-line]')){
   const index=Number(row.dataset.orderLine),line=draft.lines[index];
   row.querySelector('[data-line-target]').onchange=event=>{
    const selection=event.target.value,target=selection==='other'?null:demands[Number(selection)];
    const entered=recordedLines.has(line)||line.unitPrice!==null||line.received!==0
     ||line.quantity!==(demands[byTarget.get(key(line))]?.remaining||1);
    try{
     if(selection!=='legacy'){
      const replacement=entered?C.relink(line,target):newLine(target);
      draft.lines[index]=replacement;
      if(recordedLines.delete(line))recordedLines.add(replacement);
     }
     $('#order-error').textContent='';
    }catch(error){$('#order-error').textContent=error.message;}
    paint();
    lines.querySelectorAll('[data-line-target]')[index]?.focus({preventScroll:true});
   };
   row.querySelector('[data-line-remove]').onclick=()=>{draft.lines.splice(index,1);recordedLines.delete(line);paint();$('#order-add-line').focus({preventScroll:true});};
   for(const [id] of values)row.querySelector('[data-line-'+id+']').oninput=event=>{line[id]=readNumber(event.target);preview();};
   const name=row.querySelector('[data-line-name]');
   if(name)name.oninput=()=>{line.name=name.value.trim();};
  }
  preview();
 }
 for(const id of ['number','vendor','date','note'])$('#order-'+id).oninput=event=>{draft[id]=event.target.value.trim();};
 for(const [id] of amounts)$('#order-'+id).oninput=event=>{draft[id]=readNumber(event.target);preview();};
 $('#order-add-line').onclick=()=>{
  draft.lines.push(newLine(demands[0]));paint();
  [...editor.querySelectorAll('[data-line-target]')].at(-1)?.focus();
 };
 const error=err=>{$('#order-error').textContent=err.message;};
 const form=$('#order-editor-form');
 form.addEventListener('input',()=>{$('#order-save-status').textContent='';});
 form.onkeydown=event=>{if(event.key==='Enter'&&event.target.matches('input'))event.stopPropagation();};
 form.onsubmit=event=>{event.preventDefault();try{save(entry);}catch(err){error(err);}};
 $('#order-reset').onclick=reset;
 const removeButton=$('#order-remove');
 if(removeButton)removeButton.onclick=()=>{try{remove(entry);}catch(err){error(err);}};
 paint();
}
function exportCSV(){const s=stats(),rows=[['记录类型','订单号','商家','日期','项目','关联类型','关联编号','单位','需求／下单数量','到货数量','还需下单','实际单价','行金额','订单总额','累计实付','关联核对']];for(const d of s.items)rows.push(['需求','','','',d.name,d.kind,d.target,unit(d.unit),d.quantity,d.received,d.remaining,'','','','','']);for(const o of s.orders)o.lines.forEach((l,i)=>{const w=s.warnings.find(w=>w.orderId===o.id&&w.lineIndex===i);rows.push(['订单',o.number||o.id,o.vendor,o.date,l.name,l.kind,l.target,unit(l.unit),l.quantity,l.received,'',l.unitPrice,C.lineTotal(l),i===0?C.orderTotal(o):'',i===0?o.paid:'',w?warning(w):'']);});download(PLAN.name+'-purchase-orders.csv',new Blob([P.csv(rows)],{type:'text/csv;charset=utf-8'}));}
function reportHTML(){const s=stats();return `<h2>采购订单与到货</h2>${summaryHTML(s)}${demandHTML(s)}<table><thead><tr><th>订单号／商家</th><th>日期</th><th>总额</th><th>累计实付</th></tr></thead><tbody>${s.orders.map(o=>`<tr><td>${esc(o.number||o.id)} · ${esc(o.vendor)}</td><td>${esc(o.date)}</td><td>${money(C.orderTotal(o))}</td><td>${money(o.paid)}</td></tr>`).join('')}</tbody></table>${s.warnings.map(w=>`<p>${esc(w.name)} · ${warning(w)}</p>`).join('')}`;}
document.addEventListener('click',e=>{if(e.target.closest('[data-purchase-ledger]'))open();});
window.FurnishPurchasingUI={open,reportHTML,budgetLedger:stats,saveBudgetPurchase,savePayment};
})();
