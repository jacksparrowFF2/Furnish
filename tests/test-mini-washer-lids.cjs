'use strict';
const {input:verificationInput}=require('../scripts/lib/verification-inputs.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),crypto=require('node:crypto');
const P=require('../src/core/product-rules.js'),G=require('../src/core/layout-geometry.js');
const J=require('../src/core/project-core.js'),D=require('../src/core/design-core.js');
const M=require('../src/render/kitchen-countertop-appliance-model.js');
const R=require('../src/core/repository-core.js');
const Cache=require('../src/io/workspace-cache.js');
const A=require(verificationInput('projects/1601/assets/runtime/mijia-xhqb10mj103-blender-asset.js'));
const source=fs.readFileSync(require.resolve(verificationInput('projects/1601/assets/models/mijia-xhqb10mj103/v2/mijia-xhqb10mj103-v2.glb')));
assert.equal(A.sourceSha256,crypto.createHash('sha256').update(source).digest('hex'));

const washer={type:'mini_washer_mijia_xhqb10mj103',id:'washer',name:'洗衣机',color:'#fff',
 w:530,d:371,h:410,mountHeight:890,cx:2000,cy:2000,rot:0};
const plan={id:'test',rooms:[{id:'r',poly:[[0,0],[4000,0],[4000,4000],[0,4000]]}],walls:[],doors:[],ceilingHeight:2700};
const lidTop=f=>G.bodyParts(f).map(p=>Math.round(p.vertical.top));
assert.equal(P.value(washer,'miniWasherLids'),'closed');
assert.equal(P.initial(washer).miniWasherLids,undefined);
assert.deepEqual(lidTop(washer),lidTop({...washer,miniWasherLids:'closed'}));
for(const [side,index] of [['left',0],['right',5]]){
 const open=lidTop({...washer,miniWasherLids:side}),closed=lidTop(washer);
 assert(open[index]>closed[index]+240);
 assert(open[index+1]>closed[index+1]+240);
 assert.deepEqual(open.filter((_,i)=>i!==index&&i!==index+1),closed.filter((_,i)=>i!==index&&i!==index+1));
}
const both={...washer,miniWasherLids:'both'};
assert.equal(Math.round(P.vertical(both).top),1553);
assert.equal(Math.round(P.vertical({...both,mountHeight:990}).top),1653);
assert.deepEqual(M.openingZones(washer),M.openingZones(both));
for(const rot of [0,37,270])for(const flip of [false,true]){
 const f={...washer,rot,flip},a=rot*Math.PI/180,offset=flip?120:-120,depth=-176;
 const obstacle={type:'block',id:'obstacle',name:'障碍',cx:f.cx+offset*Math.cos(a)-depth*Math.sin(a),
  cy:f.cy+offset*Math.sin(a)+depth*Math.cos(a),rot,w:40,d:20,h:30,mountHeight:1420};
 const issues=other=>J.spaceCheck(plan,[f,other],{focusIds:[f.id],scanPassages:false});
 assert(!G.volumeOverlap(f,obstacle));
 assert(G.volumeOverlap({...f,miniWasherLids:'left'},obstacle));
 assert(!G.volumeOverlap({...f,miniWasherLids:'right'},obstacle));
 assert(issues(obstacle).some(x=>x.section==='mini-washer:left'));
 assert(!issues({...obstacle,mountHeight:1600}).some(x=>x.section==='mini-washer:left'));
}
assert.throws(()=>P.validateField(washer,'miniWasherLids','open'));
assert.equal(D.replaceFurniture(both,{...washer,type:'block'}).miniWasherLids,undefined);
const payload={planId:'test',current:{furniture:[both]},designs:[{name:'关盖',work:{furniture:[washer]}}],catalog:[]};
const packed=J.pack(payload);
assert.equal(packed.version,123);
assert.deepEqual(J.unpack(JSON.parse(JSON.stringify(packed))),payload);
const planId=require('../src/data/plans.js')[0].id;
const workspace={v:123,planId,work:{[planId]:payload.current},designs:[],custom:[]};
const serialized=R.text(R.validate(workspace));
assert.equal(JSON.parse(serialized).version,123);
assert.equal(R.parse(JSON.parse(serialized)).work[planId].furniture[0].miniWasherLids,'both');
assert.equal(Cache.candidates({read:key=>key==='huxing-design-v123'?JSON.stringify(workspace):null})[0].work[planId].furniture[0].miniWasherLids,'both');
const makeId=()=>{throw new Error('Existing ID should be preserved');};
const fixed=D.restoreFurniture([both,{...washer,id:'legacy-washer'}],{makeId,colorFor:()=> '#fff'});
assert.deepEqual(D.restoreFurniture(fixed,{makeId,colorFor:()=> '#fff'}),fixed);
const hash=f=>J.checkFingerprint({kind:'cabinetdoor',id:f.id},plan,[f],800);
assert.notEqual(hash(washer),hash(both));
assert.equal(hash(both),hash({...both,color:'#ddd',price:900}));
console.log('PASS mini washer lid geometry, full sweep, rotation/mirroring, elevation, compatibility and saved state');
