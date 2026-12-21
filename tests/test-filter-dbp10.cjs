'use strict';
const assert=require('node:assert/strict'),P=require('../src/core/product-rules.js'),
 G=require('../src/core/layout-geometry.js'),S=require('../src/core/snapping.js'),
 J=require('../src/core/project-core.js'),C=require('../src/data/catalog.js');
const type='filter_xiaoyuer_dbp10';
const base={id:'filter',type,name:'小鱼儿 DBP-10',w:183,d:183,h:345,cx:0,cy:0,rot:0,color:'#f3f3f1',mountHeight:300};
assert.equal(P.initial({type}).mountHeight,0);
const probe={type:'block',id:'test',w:1000,d:1000,h:60,cx:0,cy:0,mountHeight:300,rot:0};
for(const rot of [0,90,37])for(const flip of [false,true]){
 const f={...base,rot,flip},parts=G.bodyParts(f);
 assert.equal(parts.length,47);
 assert.equal(new Set(parts.map(p=>p.partRole)).size,47);
 const ys=parts.flatMap(p=>p.vertices.map(v=>v[1]));
 assert(Math.abs(Math.min(...ys)-300)<.01&&Math.abs(Math.max(...ys)-645)<.01);
 const box=G.bbox(G.footprints(f).flat());
 assert(Math.abs(S.directional(f,{furniture:[{...probe,h:345,cx:box[2]+600}]}).r.distance-100)<.02);
 assert(G.volumeOverlap(f,probe));
 assert(G.volumeOverlap(f,{...probe,cx:520,h:345}));
 assert(!G.volumeOverlap(f,{...probe,mountHeight:645}));
 assert(G.volumeOverlap(f,{...probe,mountHeight:644.9}));
}
const plan=require('../src/data/plans.js')[0];
const storage=require('../src/core/work-state.js').create({makeId:()=> 'fixture',colorFor:()=> '#fff',materials:C.materials});
const current={...storage.fresh(plan),furniture:[base]};
const doc={planId:plan.id,current,designs:[{name:'前置过滤器',work:current}],catalog:[]};
assert.deepEqual(J.unpack(J.pack(doc)),doc);
assert.deepEqual(storage.restore(storage.restore(current,plan),plan).furniture,current.furniture);
