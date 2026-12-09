/* Local order/receipt/payment records. No network or application state. */
(function(root){
'use strict';
const clone=v=>JSON.parse(JSON.stringify(v)),number=v=>typeof v==='number'&&Number.isFinite(v),fail=m=>{throw Error(m);},text=(v,max)=>typeof v==='string'&&v.length<=max;
const units={item:'件',m2:'m²',piece:'片',pack:'箱',lot:'项'};
const cents=v=>Math.round((v+Number.EPSILON)*100)/100;
const lineTotal=l=>cents(l.quantity*l.unitPrice),cash=v=>number(v)&&Math.abs(v-cents(v))<1e-6;
function orderTotal(o){return cents(o.lines.reduce((n,l)=>n+lineTotal(l),0)+o.shipping-o.discount);}
const budgetSignature='budget-entry:v1';
const directLine=line=>line.kind==='other'&&line.signature===budgetSignature;
const directOrder=order=>order.lines.length===1&&directLine(order.lines[0]);
function allocatePaid(order){
 const paid=BigInt(Math.round(order.paid*100));
 let weights=order.lines.map(line=>BigInt(Math.round(lineTotal(line)*100)));
 let total=weights.reduce((sum,value)=>sum+value,0n);
 if(total===0n){weights=weights.map(()=>1n);total=BigInt(weights.length);}
 const parts=weights.map((weight,index)=>({index,value:paid*weight/total,remainder:paid*weight%total}));
 const extra=Number(paid-parts.reduce((sum,part)=>sum+part.value,0n));
 const ranked=[...parts].sort((a,b)=>a.remainder===b.remainder?a.index-b.index:a.remainder>b.remainder?-1:1);
 for(const part of ranked.slice(0,extra))part.value++;
 return parts.map(part=>Number(part.value)/100);
}
function recordBudgetPurchase(orders,row,{status,paid},makeOrder){
 if(!row?.id||!['planned','ordered','received'].includes(status)||!cash(paid)||paid<0||paid>1e7||status==='planned'&&paid!==0)
  fail('请检查购买状态和累计实付；尚未购买的条目不能登记付款。');
 const existing=orders.find(o=>directOrder(o)&&o.lines[0].target===row.id);
 const retained=orders.filter(o=>o!==existing);
 if(status==='planned')return validate(retained);
 const order=existing||makeOrder();
 const line={kind:'other',target:row.id,name:row.name,signature:budgetSignature,unit:'lot',quantity:1,received:status==='received'?1:0,unitPrice:paid};
 const next={...order,paid,lines:[line]};
 return validate(existing?orders.map(o=>o===existing?next:o):[...orders,next]);
}
function validate(input){
 if(!Array.isArray(input)||input.length>700)fail('采购记录过多');const ids=new Set(),budgetIds=new Set();let count=0,orders=0;
 for(const o of input){
  if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!['id','number','date','vendor','note','shipping','discount','paid','lines'].includes(k))||!text(o.id,200)||!o.id||ids.has(o.id)||!text(o.number,80)||!text(o.vendor,120)||!text(o.note,1000)||!text(o.date,10))fail('采购订单编号或资料无效');ids.add(o.id);
  if(o.date&&(!/^\d{4}-\d{2}-\d{2}$/.test(o.date)||!Number.isFinite(Date.parse(o.date))||new Date(o.date).toISOString().slice(0,10)!==o.date))fail('订单日期无效');
  if(!Array.isArray(o.lines)||!o.lines.length||o.lines.length>200)fail('每单须有 1–200 行');
  for(const l of o.lines){if(!l||Object.keys(l).some(k=>!['kind','target','name','signature','unit','quantity','received','unitPrice'].includes(k))||!['furniture','curtain','material','other'].includes(l.kind)||!text(l.target,l.kind==='curtain'?2048:200)||l.kind!=='other'&&!l.target||!text(l.name,120)||!l.name.trim()||!text(l.signature,100000)||!Object.hasOwn(units,l.unit)||['furniture','curtain'].includes(l.kind)&&l.unit!=='item'||l.kind==='material'&&!['m2','piece','pack'].includes(l.unit)||l.kind==='other'&&l.unit!=='lot')fail('订单关联项目或单位无效');
   if(!number(l.quantity)||l.quantity<=0||l.quantity>1e6||!number(l.received)||l.received<0||l.received>l.quantity||l.unit!=='m2'&&(!Number.isInteger(l.quantity)||!Number.isInteger(l.received))||!cash(l.unitPrice)||l.unitPrice<0||l.unitPrice>1e7)fail('订单数量、到货量或单价无效；金额保留两位小数');
  }
  if([o.shipping,o.discount,o.paid].some(v=>!cash(v)||v<0||v>1e14)||orderTotal(o)<0||o.paid>orderTotal(o)+1e-6)fail('运费、优惠或实付金额无效；金额保留两位小数，实付不能超过订单总额');
  if(o.lines.some(directLine)){
   const line=o.lines[0];
   if(!directOrder(o)||!line.target||budgetIds.has(line.target)||budgetIds.size>=500||o.shipping||o.discount||line.quantity!==1||line.unitPrice!==o.paid)
    fail('预算采购记录无效或重复');
   budgetIds.add(line.target);
  }else if(++orders>200||(count+=o.lines.length)>2000)fail('采购订单最多 200 张、2000 行');
 }
 return clone(input);
}
function signature(value){const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;return 'v1:'+JSON.stringify(stable(value));}
function relink(line,target){
 const next=target?{kind:target.kind,target:target.target,name:target.name,signature:target.signature,unit:target.unit}:{kind:'other',target:'',name:line.name,signature:'',unit:'lot'};
 if(next.unit!==line.unit)fail('关联单位不同，请保留历史行并新增订单行，按实际订单填写新单位数量和单价');
 return {...clone(line),...next};
}
function demand(plan,work,materials,priceOf=f=>f.price??f.referencePrice??0){
 const P=root.FurnishProject||require('./project-core.js'),K=root.FurnishKitchen||require('./kitchen-core.js'),C=root.FurnishCabinet||require('./cabinet-core.js'),D=root.FurnishDesign||require('./design-core.js'),items=[];
 for(const f of work.furniture){
  const light=D.products().downlightSpec(f);
  const base={kind:'furniture',target:f.id,name:f.name+(light?` · ${light.watts}W / ${light.kelvin}K`:''),unit:'item',quantity:1,
   signature:signature({type:f.type,brand:f.brand||'',model:f.model||'',w:f.w,d:f.d,h:f.h??null,...(light?{downlight:light}:{}),cabinet:f.cabinet?(D.products().modelError(f)?f.cabinet:C.specification(f)):null,kitchen:f.kitchen?(D.products().modelError(f)?f.kitchen:K.specification(f)):null})};
  const parts=P.curtainPurchaseParts(f);
  if(!parts.length){items.push({...base,price:priceOf(f)});continue;}
  for(const {component,primary,name,model,w,d,h,price,basis} of parts){
   const part={...base,component,name:name.slice(0,120),price,basis};
   if(primary){items.push(part);continue;}
   const drive=D.products().curtainDrive(f),style=D.products().value(f,'curtainStyle');
   items.push({...part,kind:'curtain',target:JSON.stringify([f.id,component]),signature:signature({component,w,d,h,model,...(component==='track'?{style,drive}:{}),...(component==='fabric'?{style,type:f.type}:{})})});
  }
 }
 for(const m of P.materialBreakdown(plan,work,materials,priceOf))items.push({kind:'material',target:m.m,name:materials[m.m].name,unit:m.procurement.unit,quantity:m.procurement.quantity,price:m.price,signature:signature({unit:m.procurement.unit,length:m.procurement.spec?.length??null,width:m.procurement.spec?.width??null,pack:m.procurement.spec?.pack??null})});
 return items;
}
function summary(plan,work,materials,priceOf){
 const orders=validate(work.purchaseOrders||[]),items=demand(plan,work,materials,priceOf).map(d=>({...d,ordered:0,received:0})),map=new Map(items.map(d=>[d.kind+':'+d.target,d])),warnings=[];let orderedAmount=0,paid=0;
 for(const o of orders){orderedAmount+=orderTotal(o);paid+=o.paid;for(const [lineIndex,l] of o.lines.entries()){if(l.kind==='other')continue;const d=map.get(l.kind+':'+l.target);if(!d||d.unit!==l.unit||d.signature!==l.signature){warnings.push({orderId:o.id,lineIndex,name:l.name,reason:!d?'missing':d.unit!==l.unit?'unit':'changed'});continue;}d.ordered+=l.quantity;d.received+=l.received;}}
 const P=root.FurnishProject||require('./project-core.js'),rows=work.renovation||[],budget=P.estimate(plan,work,materials,priceOf).total;
 const activities=rows.map(()=>({items:[],orders:[],direct:null,paid:0,status:'planned'}));
 const refs=P.budgetLinks(rows),rowById=new Map(rows.flatMap((row,index)=>row.id?[[row.id,index]]:[])),owner=new Map();
 for(const item of items){
  if(item.kind==='material')continue;
  const id=item.kind==='curtain'?JSON.parse(item.target)[0]:item.target;
  const index=refs.get(P.budgetRefKey({id,component:item.component}));
  if(index!==undefined){owner.set(item,index);activities[index].items.push(item);}
 }
 for(const order of orders){
  if(directOrder(order)){
   const [line]=order.lines,activity=activities[rowById.get(line.target)];
   if(!activity){warnings.push({orderId:order.id,lineIndex:0,name:line.name,reason:'missing'});continue;}
   activity.direct=order;activity.paid=cents(activity.paid+order.paid);
   for(const item of activity.items){
    item.ordered=Math.max(item.ordered,item.quantity);
    if(line.received)item.received=Math.max(item.received,item.quantity);
   }
   continue;
  }
  const shares=allocatePaid(order),byRow=new Map();
  for(const [i,line] of order.lines.entries()){
   const item=map.get(line.kind+':'+line.target),index=owner.get(item);
   if(index===undefined||line.signature!==item.signature||line.unit!==item.unit)continue;
   const share=byRow.get(index)||{paid:0,count:0};
   share.paid=cents(share.paid+shares[i]);share.count++;byRow.set(index,share);
  }
  for(const [index,share] of byRow){
   const activity=activities[index];
   activity.orders.push({id:order.id,label:order.number||order.vendor,paid:order.paid,total:orderTotal(order),share:share.paid,shared:share.count!==order.lines.length});
   activity.paid=cents(activity.paid+share.paid);
  }
 }
 for(const activity of activities){
  const {items,direct}=activity;
  if(direct?.lines[0].received||items.length&&items.every(item=>item.received>=item.quantity))activity.status='received';
  else if(items.some(item=>item.received>0))activity.status='partial-receipt';
  else if(direct||items.length&&items.every(item=>item.ordered>=item.quantity))activity.status='ordered';
  else if(items.some(item=>item.ordered>0))activity.status='partial-order';
 }
 for(const d of items){d.remaining=Math.max(0,d.quantity-d.ordered);d.awaiting=Math.max(0,d.ordered-d.received);d.excess=Math.max(0,d.ordered-d.quantity);}
 return {orders,items,warnings,budgetActivity:activities,orderedAmount,paid:cents(paid),outstanding:cents(Math.max(0,orderedAmount-paid)),budget,balance:cents(budget-paid),remainingEstimate:items.reduce((n,d)=>n+d.remaining*d.price,0)};
}
const api={units,lineTotal,orderTotal,validate,signature,relink,demand,summary,recordBudgetPurchase,directOrder,allocatePaid};if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishPurchasing=api;
})(typeof globalThis!=='undefined'?globalThis:this);
