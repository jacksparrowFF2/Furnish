'use strict';
module.exports=async(p,V)=>{
 const assert=require('node:assert/strict'),path=require('node:path'),Mcp=require('../../scripts/furnish-mcp.cjs');
 const call=(name,args={})=>V.mode==='desktop'?Mcp.callDesktop(path.join(V.artifact(''),'workspace'),name,args):p.evaluate(({name,args})=>FurnishMcp.execute(name,args),{name,args});
 const read=()=>call('get_current_plan',{includeDetails:true});let seq=0;
 const args=c=>({planId:c.plan.id,revision:c.revision,requestId:'procurement-'+(++seq)});
 let c=await read();await call('copy_design',{...args(c),name:'MCP procurement isolated'});c=await read();
 const id=c.furniture.find(f=>!f.locked).id,before=c.work,source='https://www.xiaohongshu.com/explore/public-example?xsec_token=sample-preserve&xsec_source=pc_search';
 const input={...args(c),updates:[{ids:[id],values:{brand:'验收品牌',model:'验收型号',sourceUrl:source,priceDate:'2026-11-17',purchaseNote:'页面默认显示价199元；规格和实际成交价待核对'}}]};
 const done=await call('configure_product_info',input);assert(done.applied&&done.persisted);assert.deepEqual(await call('configure_product_info',input),done);
 let info=(await call('get_product_info',{ids:[id]})).items[0];assert.equal(info.sourceUrl,source);assert.equal(info.purchaseNote,input.updates[0].values.purchaseNote);assert.equal(info.price,before.furniture.find(f=>f.id===id).price??null,'research must not promote displayed price to confirmed price');
 for(const values of [{price:-1},{price:'199'},{sourceUrl:'javascript:alert(1)'},{priceDate:'2026-02-30'},{purchaseStatus:'paid'},{arbitrary:1}]){
  const prior=await read();await assert.rejects(async()=>call('configure_product_info',{...args(prior),updates:[{ids:[id],values}]}));assert.equal((await read()).revision,prior.revision);
 }
 c=await read();await call('configure_product_info',{...args(c),updates:[{ids:[id],values:{price:0,purchaseStatus:'confirmed'}}]});assert.equal((await call('get_product_info',{ids:[id]})).items[0].price,0);
 c=await read();await call('configure_product_info',{...args(c),updates:[{ids:[id],values:{price:null,brand:''}}]});info=(await call('get_product_info',{ids:[id]})).items[0];assert.equal(info.price,null);assert.equal(info.brand,'');
 const ledger=await call('get_procurement'),item=ledger.items.find(i=>i.kind==='furniture'&&i.target===id);
 const order={id:'mcp-order-fixture',number:'TEST-1',date:'2026-11-17',vendor:'测试商家',note:'隔离验收',shipping:0,discount:0,paid:0,lines:[{kind:item.kind,target:item.target,name:item.name,signature:item.signature,unit:item.unit,quantity:1,received:0,unitPrice:100}]};
 c=await read();await call('configure_procurement',{...args(c),orders:[order]});let s=await call('get_procurement');assert.equal(s.orders.find(o=>o.id===order.id).lines[0].received,0);
 c=await read();const bad=JSON.parse(JSON.stringify(order));bad.lines[0].received=2;await assert.rejects(async()=>call('configure_procurement',{...args(c),orders:[bad]}));assert.equal((await read()).revision,c.revision);
 order.paid=50;order.lines[0].received=1;c=await read();await call('configure_procurement',{...args(c),orders:[order],pricing:{...s.pricing,floorWaste:0,materials:{...s.pricing.materials,wood:0}}});
 s=await call('get_procurement');assert.equal(s.orders.find(o=>o.id===order.id).paid,50);assert.equal(s.items.find(i=>i.target===id).received,1);assert.equal(s.pricing.floorWaste,0);
 const renovation=[
  {name:'实测水电',section:'base',group:'水电施工',unit:'m',source:'manual',quantity:0,price:60,pending:true,reviewNote:'施工后复尺'},
  {name:'主材',section:'materials',group:'主材',unit:'件',source:'manual',quantity:2,price:90,materialNote:'含配件'},
  {name:'待询家电',section:'appliances',unit:'台',source:'manual',quantity:1,price:null,purchaseRefs:[{id}]},
  {name:'成品软装',section:'soft',unit:'套',source:'manual',quantity:1,price:0},
  {name:'L 形地柜',section:'materials',unit:'m',source:'manual',quantity:0,price:90,pending:true,pendingReason:'rule',measurementRule:'确认转角是否重复计长。'}
 ];
 const prior=await read();
 await assert.rejects(async()=>call('configure_procurement',{...args(prior),renovation:[{...renovation[0],quantity:1}]}),/待实测/);
 assert.equal((await read()).revision,prior.revision);
 const budgetArgs={...args(prior),renovation},budget=await call('configure_procurement',budgetArgs);
 assert.ok(budget.applied&&budget.persisted);
 assert.deepEqual(await call('configure_procurement',budgetArgs),budget);
 s=await call('get_procurement');
 assert.deepEqual(s.renovation,renovation);
 assert.equal(s.renovationSummary.total,180);
 assert.equal(s.budget,180);
 assert.equal(s.renovation[2].quantity,1);
 assert.equal(s.pricing.floorWaste,0);
 assert.equal(s.orders.find(o=>o.id===order.id).paid,50);
 const work=(await read()).work;await p.evaluate(()=>undo());assert.notDeepEqual((await read()).work,work);await p.evaluate(()=>redo());assert.deepEqual((await read()).work,work);
 const packed=await p.evaluate(()=>FurnishProject.unpack(FurnishProject.pack({planId:PLAN.id,current:state,designs:store.designs.filter(d=>d.planId===PLAN.id),catalog:store.custom||[]})).current);assert.deepEqual(packed.purchaseOrders,work.purchaseOrders);assert.deepEqual(packed.pricing,work.pricing);assert.deepEqual(packed.renovation,renovation);
 await p.evaluate(()=>repositoryClient.flush());await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>!repositoryBooting);s=await call('get_procurement');assert.equal(s.orders.find(o=>o.id===order.id).paid,50);assert.equal((await call('get_product_info',{ids:[id]})).items[0].sourceUrl,source);
 assert.deepEqual(s.renovation,renovation);
 c=await read();await call('configure_procurement',{...args(c),removeOrderIds:[order.id]});s=await call('get_procurement');assert(!s.orders.some(o=>o.id===order.id));assert.deepEqual(s.renovation,renovation);
 assert.equal((await read()).furniture.find(f=>f.id===id).cx,before.furniture.find(f=>f.id===id).cx);
 await p.evaluate(()=>{window.procurementOriginalFlush=repositoryClient.flush;let count=0;repositoryClient.flush=async()=>{if(++count===2)throw Error('fixture procurement save conflict');return window.procurementOriginalFlush.call(repositoryClient);};});
 c=await read();const conflictArgs={...args(c),updates:[{ids:[id],values:{purchaseNote:'Applied in isolated memory, save receipt failed'}}]},conflict=await call('configure_product_info',conflictArgs);assert(conflict.applied);assert.equal(conflict.persisted,false);assert.match(conflict.saveError,/fixture procurement save conflict/);assert.deepEqual(await call('configure_product_info',conflictArgs),conflict);
 await p.evaluate(async()=>{repositoryClient.flush=window.procurementOriginalFlush;delete window.procurementOriginalFlush;await repositoryClient.flush();});
 await p.evaluate(()=>FurnishWorkspace.open('budget'));
 await p.locator('#cost-summary').getByText('工程预算合计').waitFor();
 await p.locator('#cost-summary').getByText('1 项待询价',{exact:false}).waitFor();
 await p.locator('#cost-summary').getByText('1 项计量规则待确认',{exact:false}).waitFor();
 await p.locator('[data-cost-row="4"] button').click();
 assert.equal(await p.locator('#cost-pending-reason').inputValue(),'rule');
 assert.equal(await p.locator('#cost-measurementRule').inputValue(),renovation[4].measurementRule);
 await p.locator('#cost-add').click();
 assert.deepEqual((await call('get_procurement')).renovation[4],{...renovation[4],group:''});
 const csv=await p.evaluate(()=>quoteCSV());
 assert(csv.includes('计量规则待确认')&&csv.includes(renovation[4].measurementRule));
 await V.screenshot('measurement-rules');
 await p.locator('[data-budget-view="purchases"]').click();
 await p.locator('#purchase-search').fill((await read()).furniture.find(f=>f.id===id).name);
 const related=p.locator('#purchase-details [data-purchase-budget="2"]');
 await related.waitFor();
 await related.click();
 assert.equal(await p.locator('#cost-name').inputValue(),'待询家电');
 assert.equal(await p.locator('#cost-price').inputValue(),'');
 await p.locator('#cost-price').fill('35');
 await p.locator('#cost-add').click();
 assert.equal((await call('get_procurement')).budget,215);
 await p.locator('[data-budget-view="purchases"]').click();
 await p.locator('#purchase-details').getByText('¥35.00',{exact:true}).first().waitFor();
 await V.screenshot('procurement');return {passed:true,checks:['source URL parameters and unconfirmed price semantics','zero and null / clearing metadata','invalid batch atomic rejection','orders / receipt / paid / pricing / explicit removal','undo redo reload and project round trip','idempotent retry and original geometry retained']};
};
