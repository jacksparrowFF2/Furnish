const assert=require('node:assert/strict'),P=require('../src/core/project-core.js');
const plan={rooms:[{id:'r',mat:'wood',poly:[[0,0],[4000,0],[4000,3000],[0,3000]]}],walls:[],doors:[],wins:[]},mats={wood:{price:100}},work={furniture:[{id:'f',cx:1000,cy:1000,w:400,d:400,rot:0,price:199.5}],rooms:{},renovation:[{name:'人工',source:'net',quantity:1,price:20,unit:'m²'}]};
const before=JSON.stringify(work),b=P.estimate(plan,work,mats);assert(Math.abs(b.floor-1260)<1e-8);assert.equal(b.renovation,240);assert.equal(b.total,240);assert.equal(P.estimate(plan,{...work,renovation:[]},mats).total,0);assert.equal(JSON.stringify(work),before);
const next={...work,pricing:{floorWaste:0,paintWaste:0,paintPrice:30,materials:{wood:130}}},v=P.estimate(plan,next,mats);assert.equal(v.floor,1560);assert.equal(v.paintCost,v.paintArea*30);assert.equal(v.mats[0].price,130);assert.equal(P.estimate(plan,{...next,pricing:{paintPrice:0,materials:{wood:0}}},mats).floor,0);
const payload={planId:'p',current:next,designs:[{name:'默认',work}],catalog:[]};assert.deepEqual(P.unpack(P.pack(payload)),payload);for(const pricing of [[],null,{floorWaste:-1},{paintWaste:101},{paintPrice:'30'},{materials:{wood:-1}},{materials:[]}])assert.throws(()=>P.validateWork({...work,pricing}),/无效|损耗/);
assert(Math.abs(P.estimate(plan,work,mats).floor-1260)<1e-8);assert.equal(P.estimate(plan,next,mats).floor,1560);
const pending={name:'给水改造',unit:'m',source:'manual',quantity:0,price:80,section:'base',group:'水电施工',pending:true,reviewNote:'按实量结算'};
const appliance={name:'冰箱',unit:'台',source:'manual',quantity:1,price:null,section:'appliances',purchaseRefs:[{id:'f'}]};
const soft={name:'窗帘',unit:'套',source:'manual',quantity:2,price:150,section:'soft'};
const rule={...pending,name:'L 形地柜',pendingReason:'rule',measurementRule:'确认转角计量。'};
const categorized={...work,renovation:[...work.renovation,pending,appliance,soft,rule]};
assert.equal(P.budgetPendingLabel(pending)[0],'待实测');
assert.equal(P.budgetPendingLabel(rule)[0],'计量规则待确认');
assert.equal(P.estimate(plan,categorized,mats).total,540);
assert.equal(P.estimate(plan,{...work,renovation:[{...appliance,price:0}]},mats).extra[0].price,0);
assert.equal(P.budgetLinks(categorized.renovation).get(P.budgetRefKey({id:'f'})),2);
assert.throws(()=>P.estimate(plan,{...work,renovation:[appliance,appliance]},mats),/已关联/);
assert.equal(P.budgetSections.base[0],'基础装修');
assert.equal(P.estimate(plan,categorized,mats).renovation,540);
assert.deepEqual(P.unpack(P.pack({...payload,current:categorized})).current.renovation,categorized.renovation);
for(const patch of [{pending:'yes'},{quantity:1},{source:'net'},{section:'unknown'},{group:[]},{materialNote:'x'.repeat(1001)},{measurementRule:'x'.repeat(1001)},{pendingReason:'unknown'},{pending:false,pendingReason:'rule'}])
 assert.throws(()=>P.validateWork({...work,renovation:[{...pending,...patch}]}),/预算|待实测|计量规则/);
assert.equal(P.budgetQuantity({unit:'m',quantity:10.8535}),10.8535);
assert.equal(P.budgetQuantity({unit:'m²',quantity:10.8535}),10.854);
console.log('PASS shared estimate defaults, rates, zero prices, version isolation, roundtrip and invalid parameter rejection');

