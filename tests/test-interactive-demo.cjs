const assert=require('node:assert/strict');
const {snapshot}=require('../scripts/export-interactive-demo.cjs');
const {planId,current}=require('./fixtures/cabinet-opening-3d-project.json').payload;
const work={...structuredClone(current),designNote:'private note',spaceIgnored:['previous check']};
Object.assign(work.furniture[0],{price:200,purchaseStatus:'purchased',purchaseNote:'private order',sourceUrl:'https://example.com/product'});
const workspace={format:'furnish-workspace',workspace:{
 planId,work:{[planId]:work},activeDesigns:{[planId]:'active'},
 designs:[{id:'active',name:'当前方案'},{id:'previous',name:'历史方案',work:{furniture:[]}}]
}};
const scene=snapshot(workspace);
assert.equal(scene.title,'当前方案');
assert.equal(scene.work.plan,planId);
assert.equal(scene.work.furniture.length,work.furniture.length);
assert.deepEqual(scene.work.furniture[0].cabinet,work.furniture[0].cabinet);
assert.equal(scene.work.furniture[0].price,undefined);
assert.equal(scene.work.furniture[0].purchaseNote,undefined);
assert.equal(scene.work.furniture[0].sourceUrl,undefined);
assert.equal(scene.work.designNote,undefined);
assert.equal(scene.work.spaceIgnored,undefined);
assert.equal(work.furniture[0].price,200);
const oldProject=require('./fixtures/cabinet-opening-3d-project.json');
assert.equal(current.plan,undefined);
assert.equal(snapshot(oldProject).work.plan,planId);
assert.throws(()=>snapshot({...oldProject,checksum:'00000000'}),/完整性校验失败/);
assert.throws(()=>snapshot({plan:{id:planId},work:{...work,plan:'other'}}),/当前方案/);
console.log('PASS interactive demo current layout, render state, excluded records and older project input');
