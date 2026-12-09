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
 await p.locator('#cost-notices').getByText('1 项待询价',{exact:false}).waitFor();
 await p.locator('#cost-notices').getByText('1 项计量规则待确认',{exact:false}).waitFor();
 const category=p.locator('[data-cost-section="materials"]'),all=p.locator('[data-cost-section="all"]');
 await category.click();
 assert.equal(await category.getAttribute('aria-pressed'),'true');
 assert.equal(await p.locator('#cost-name').inputValue(),'主材');
 const header=p.locator('[data-cost-group]').first();
 await header.press('Space');
 assert.equal(await header.getAttribute('aria-expanded'),'false');
 assert.equal(await p.locator('[data-cost-row="1"]').isVisible(),false);
 await p.locator('#cost-collapse').click();
 assert.equal(await p.locator('[data-cost-row="4"]').isVisible(),false);
 await p.locator('#cost-jump').selectOption({label:'未分组 · 1 项'});
 assert.equal(await p.locator('[data-cost-row="4"]').isVisible(),true);
 await p.locator('#cost-next').click();
 assert.equal(await p.locator('#cost-name').inputValue(),'L 形地柜');
 assert.equal(await p.locator('#cost-next').isDisabled(),true);
 await p.locator('#cost-prev').click();
 assert.equal(await p.locator('[data-cost-row="1"]').isVisible(),true);
 await p.locator('#cost-name').fill('保留的草稿');
 await p.locator('[data-cost-section="soft"]').click();
 assert.equal(await p.locator('#cost-name').inputValue(),'保留的草稿');
 await all.click();
 await p.locator('#cost-reset').click();
 await V.screenshot('budget-navigation');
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
 await V.screenshot('procurement');
 await p.evaluate(()=>closeDialog());
 const panelIds=await p.evaluate(()=>{
  const panels=Array.from({length:4},(_,i)=>({
   id:uid(),name:'验收开关',type:'panel_bull_g12',panelVariant:i===3?'xiaomi-2pro-3-white':'xiaomi-2pro-2-white',
   cx:500+i*100,cy:500,w:86,d:5,h:86,rot:0,color:'#f5f5f2',mountHeight:1200
  }));
  mutate(()=>state.furniture.push(...panels));
  return panels.map(panel=>panel.id);
 });
 const baseline=await call('get_procurement');
 const panelRow={section:'soft',group:'开关验收',name:'同名称开关',unit:'件',source:'manual'};
 const start=baseline.renovation.length;
 const switchBudget=[...baseline.renovation,
  {...panelRow,quantity:2,price:149,purchaseRefs:panelIds.slice(0,2).map(id=>({id}))},
  {...panelRow,quantity:1,price:null,purchaseRefs:[{id:panelIds[2]}]},
  {...panelRow,quantity:1,price:169,purchaseRefs:[{id:panelIds[3]}]},
  {name:'布帘',section:'soft',group:'窗帘与遮阳',unit:'m',source:'manual',quantity:10.8535,price:55}
 ];
 assert((await call('configure_procurement',{...args(await read()),renovation:switchBudget})).persisted);
 await p.evaluate(()=>FurnishWorkspace.open('budget'));
 const aggregate=p.locator('.cost-spec');
 assert.equal(await aggregate.count(),1,'matching names alone cannot merge different specifications');
 assert.match(await aggregate.textContent(),/已定价 2 · 待询价 1/);
 assert.match(await aggregate.textContent(),/298\.00/);
 assert.equal(await p.locator(`[data-cost-row="${start+1}"]`).isVisible(),false);
 await aggregate.locator('button').click();
 await p.locator(`[data-cost-row="${start+1}"] button`).click();
 assert.equal(await p.locator('#cost-price').inputValue(),'');
 await p.locator('#cost-price').fill('149');
 await p.locator('#cost-add').click();
 assert.match(await aggregate.textContent(),/已定价 3 · 待询价 0/);
 const repriced=await call('get_procurement');
 assert.equal(repriced.budget,baseline.budget+3*149+169+10.8535*55);
 assert.match(await p.locator(`[data-cost-row="${start+3}"]`).textContent(),/10\.8535/);
 assert((await p.evaluate(()=>quoteCSV())).includes('"10.8535","m","55"'));
 assert.equal(repriced.renovation.length,switchBudget.length);
 assert.deepEqual(repriced.renovation[start+1].purchaseRefs,[{id:panelIds[2]}]);
 await V.screenshot('panel-budget-groups');
 await p.evaluate(()=>closeDialog());
 const productIds=await p.evaluate(()=>{
  const products=Array.from({length:6},(_,i)=>({
   id:uid(),name:'验收商品',type:'custom',brand:i<3?'宜家/IKEA':'验收电器',
   model:i<2?'803.767.25':i===2?'903.767.25':'ABC-2',
   cx:500+i*400,cy:1000,w:i===1?330:i===5?400:350,d:260,h:50,rot:0,
   color:i===1?'#aabbcc':'#f5f5f2'
  }));
  mutate(()=>state.furniture.push(...products));
  return products.map(product=>product.id);
 });
 const productBudget=productIds.map((id,i)=>({
  section:i<3?'soft':'appliances',group:'商品验收',name:i<3?'验收托盘':'验收家电',
  unit:'件',source:'manual',quantity:1,price:[49.99,null,79,0,null,21][i],
  purchaseRefs:[{id}],workNote:i===1?'玄关收纳':''
 }));
 assert((await call('configure_procurement',{...args(await read()),renovation:[...repriced.renovation,...productBudget]})).persisted);
 await p.evaluate(()=>FurnishWorkspace.open('budget'));
 const tray=p.locator('.cost-spec').filter({hasText:'验收托盘'});
 const appliance=p.locator('.cost-spec').filter({hasText:'验收家电'});
 assert.equal(await tray.count(),1);
 assert.equal(await appliance.count(),1);
 assert.match(await tray.textContent(),/已定价 1 · 待询价 1.*49\.99/s);
 assert.match(await appliance.textContent(),/已定价 1 · 待询价 1.*0\.00/s);
 assert.match(await p.locator(`[data-cost-row="${switchBudget.length+5}"]`).textContent(),/已定价 1 · 待询价 0.*21\.00/s);
 await tray.locator('button').click();
 await p.locator(`[data-cost-row="${switchBudget.length+1}"] button`).click();
 assert.equal(await p.locator('#cost-workNote').inputValue(),'玄关收纳');
 assert.equal(Math.round((await call('get_procurement')).budget*100),Math.round((repriced.budget+49.99+79+21)*100));
 await V.screenshot('product-budget-groups');
 const homeAppliances=p.locator('[data-cost-section="appliances"]');
 const chart=p.locator('#cost-chart'),selection=p.locator('#cost-selection');
 await category.click();
 await homeAppliances.press('Space');
 assert.equal(await category.getAttribute('aria-pressed'),'true');
 assert.equal(await homeAppliances.getAttribute('aria-pressed'),'true');
 assert.match(await selection.textContent(),/已选 2 类.*所选合计 ¥236\.00/s);
 assert.match(await p.locator('#cost-notices').textContent(),/1 项计量规则待确认/);
 assert.equal(await p.locator('[data-cost-row="0"]').count(),0);
 await p.locator('#cost-name').fill('图表切换时保留的草稿');
 await p.locator('#cost-collapse').click();
 await p.locator('#cost-chart-toggle').click();
 assert.equal(await chart.isVisible(),true);
 assert.equal(await p.locator('#cost-browser').isVisible(),false);
 assert.match(await chart.locator('.cost-chart-total').textContent(),/¥236\.00/);
 assert.equal(await chart.locator('.cost-chart-ring svg [data-cost-chart-section]').count(),2);
 assert.deepEqual(await chart.locator('.cost-chart-legend strong').allTextContents(),['¥180.00','¥56.00']);
 assert.deepEqual(await chart.locator('.cost-chart-legend small').allTextContents(),['76.3%','23.7%']);
 assert.deepEqual(await chart.locator('.cost-chart-value strong').allTextContents(),['¥180.00','¥35.00','¥21.00','¥0.00']);
 await V.screenshot('budget-ring-and-groups');
 const ringBox=await chart.locator('.cost-chart-ring svg').boundingBox();
 await p.mouse.click(ringBox.x+ringBox.width*.91,ringBox.y+ringBox.height*.5);
 assert.equal(await chart.isVisible(),true);
 assert.equal(await p.locator('#cost-browser').isVisible(),false);
 assert.equal(await chart.locator('#cost-chart-breakdown-heading').textContent(),'主材及定制分组明细');
 assert.deepEqual(await chart.locator('.cost-chart-value strong').allTextContents(),['¥180.00','¥0.00']);
 assert.equal(await homeAppliances.getAttribute('aria-pressed'),'true');
 assert.equal(await category.getAttribute('aria-pressed'),'true');
 assert.match(await selection.textContent(),/所选合计 ¥236\.00/);
 assert.match(await chart.locator('.cost-chart-total').textContent(),/¥236\.00/);
 assert.equal(await chart.locator('.cost-chart-ring svg [data-cost-chart-section]').count(),2);
 assert.equal(await chart.locator('button[data-cost-chart-section="materials"]').getAttribute('aria-pressed'),'true');
 await chart.locator('button[data-cost-chart-section="appliances"]').press('Enter');
 assert.equal(await chart.isVisible(),true);
 assert.deepEqual(await chart.locator('.cost-chart-value strong').allTextContents(),['¥35.00','¥21.00']);
 assert.deepEqual(await chart.locator('.cost-chart-value small').allTextContents(),['14.8%','8.9%']);
 await V.screenshot('budget-ring-filtered-groups');
 await chart.locator('[data-cost-chart-group]').filter({hasText:'商品验收'}).click();
 assert.equal(await chart.isVisible(),true);
 assert.equal(await p.locator('#cost-browser').isVisible(),false);
 assert.equal(await chart.locator('#cost-chart-breakdown-heading').textContent(),'商品验收条目');
 assert.deepEqual(await chart.locator('.cost-chart-value strong').allTextContents(),['¥21.00','¥0.00']);
 assert.equal(await category.getAttribute('aria-pressed'),'true');
 assert.equal(await homeAppliances.getAttribute('aria-pressed'),'true');
 assert.match(await selection.textContent(),/所选合计 ¥236\.00/);
 assert.match(await chart.locator('.cost-chart-total').textContent(),/¥236\.00/);
 assert.equal(await chart.locator('svg [data-cost-chart-section]').count(),2);
 await V.screenshot('budget-ring-multiselect-items');
 await chart.locator('[data-cost-chart-entry]').filter({hasText:'¥21.00'}).press('Enter');
 assert.equal(await p.locator('#cost-browser').isVisible(),true);
 assert.equal(await p.locator('#cost-name').inputValue(),'图表切换时保留的草稿');
 assert.equal(await p.locator(`[data-cost-row="${switchBudget.length+5}"] button`).evaluate(button=>button===document.activeElement),true);
 await p.locator('#cost-chart-toggle').click();
 await chart.getByRole('button',{name:'返回分组'}).press('Enter');
 assert.deepEqual(await chart.locator('.cost-chart-value strong').allTextContents(),['¥35.00','¥21.00']);
 await chart.getByRole('button',{name:'清除筛选'}).press('Enter');
 assert.equal(await chart.locator('[data-cost-chart-group]').count(),4);
 await chart.locator('button[data-cost-chart-section="materials"]').click();
 await category.click();
 assert.equal(await chart.isVisible(),true);
 assert.match(await selection.textContent(),/所选合计 ¥56\.00/);
 assert.equal(await chart.getByRole('button',{name:'清除筛选'}).count(),0);
 assert.equal(await chart.locator('svg path[data-cost-chart-drill]').count(),2);
 assert.deepEqual(await chart.locator('.cost-chart-legend small').allTextContents(),['62.5%','37.5%']);
 assert.equal(await chart.getByText('¥180.00').count(),0);
 await chart.locator('button[data-cost-chart-drill]').filter({hasText:'商品验收'}).press('Enter');
 assert.equal(await chart.locator('#cost-chart-breakdown-heading').textContent(),'商品验收条目');
 assert.match(await chart.locator('.cost-chart-total').textContent(),/¥56\.00/);
 assert.deepEqual(await chart.locator('.cost-chart-value strong').allTextContents(),['¥21.00','¥0.00']);
 assert.match(await chart.locator('[data-cost-chart-entry]').filter({hasText:'¥0.00'}).textContent(),/2 件 · 1 件待询价/);
 await V.screenshot('budget-group-items');
 await chart.locator('[data-cost-chart-entry]').filter({hasText:'¥21.00'}).press('Enter');
 assert.equal(await chart.isVisible(),false);
 assert.equal(await p.locator('#cost-name').inputValue(),'图表切换时保留的草稿');
 assert.equal(await p.locator(`[data-cost-row="${switchBudget.length+5}"] button`).evaluate(button=>button===document.activeElement),true);
 await p.locator('#cost-chart-toggle').click();
 await chart.getByRole('button',{name:'返回分组'}).click();
 await chart.locator('button[data-cost-chart-group]').filter({hasText:'商品验收'}).press('Enter');
 assert.equal(await chart.locator('#cost-chart-breakdown-heading').textContent(),'商品验收条目');
 await chart.locator('[data-cost-chart-entry]').filter({hasText:'¥21.00'}).press('Enter');
 assert.equal(await p.locator('[data-cost-group]').filter({hasText:'商品验收'}).getAttribute('aria-expanded'),'true');
 await homeAppliances.click();
 assert.equal(await all.getAttribute('aria-pressed'),'true');
 assert.match(await selection.textContent(),/可多选/);
 await p.locator('[data-cost-section="base"]').click();
 await p.locator('#cost-chart-toggle').click();
 assert.equal(await chart.locator('svg [data-cost-chart-section]').count(),0);
 assert.match(await chart.locator('.cost-chart-total').textContent(),/所选合计.*¥0\.00/s);
 assert.equal(await chart.locator('button[data-cost-chart-drill]').isEnabled(),true);
 await chart.locator('button[data-cost-chart-drill]').click();
 assert.match(await chart.locator('[data-cost-chart-entry]').textContent(),/实测水电.*待实测/s);
 await all.click();
 assert.match(await chart.locator('.cost-chart-total').textContent(),/工程预算合计.*¥1,577\.93/s);
 assert.equal((await call('get_procurement')).renovation[switchBudget.length+1].workNote,'玄关收纳');
 return {passed:true,checks:['source URL parameters and unconfirmed price semantics','zero and null / clearing metadata','invalid batch atomic rejection','orders / receipt / paid / pricing / explicit removal','undo redo reload and project round trip','idempotent retry and original geometry retained','matched panel and product specifications, individual price editing, IKEA article identity, and separate variants','ring filters ranked groups without changing selected totals, and groups open budget details with draft preservation']};
};
