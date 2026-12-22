'use strict';
const assert=require('node:assert/strict'),B=require('../src/core/site-book-core.js'),P=require('../src/core/project-core.js'),R=require('../src/core/repository-core.js');
const {plan,work}=require('./helpers/wall-finish-fixture.cjs').fixture({partition:true});
assert(P.formatVersion([work])<124);
const points=[{x:0,y:0,z:50},{x:3000,y:4000,z:50}];
work.siteBook={routes:[{name:'A',kind:'cold',built:false,id:'a',room:'',device:'',diameter:20,points}],records:[{id:'b',room:'',name:'B',date:'',type:'图纸',wall:'',point:null,route:'site/a',note:'',file:'',hash:''}]};
assert.equal(P.formatVersion([work]),124);
const payload={planId:plan.id,current:work,designs:[{name:'验收',work}],catalog:[]};
const copy=P.unpack(P.pack(payload));
assert.deepEqual(copy.current.siteBook,work.siteBook);
assert.deepEqual(copy.designs[0].work.siteBook,work.siteBook);
const w={v:124,planId:plan.id,work:{[plan.id]:work},designs:[]};
if(work.architecture)w.customPlans=[work.architecture.draft];
assert.deepEqual(R.parse(JSON.parse(R.text(w))).work[plan.id].siteBook,work.siteBook);
const [line]=B.lines(work,plan);assert.equal(line.length,5000);
assert.deepEqual(B.hits(line,[{name:'触及',lo:[100,100,60],hi:[200,200,100]},{name:'分离',lo:[100,100,61],hi:[200,200,100]}]),['触及']);
for(const change of [{diameter:-1},{kind:'__proto__'},{points:[points[0],points[0]]},{points:[points[0],{x:2,y:1,z:null}]}]){
 const bad=structuredClone(work);Object.assign(bad.siteBook.routes[0],change);assert.throws(()=>P.validateWork(bad));
}
assert.throws(()=>B.validate({...work.siteBook,records:[{...work.siteBook.records[0],file:'../a'}]}));
console.log('PASS site book');
{
 const before={furniture:[]},after={...before,siteBook:{routes:work.siteBook.routes,records:[]}};
 for(const kind of B.waterKinds){
  const next=structuredClone(after);
  next.siteBook.routes[0].kind=kind;
  B.assertWaterEdit(before,next);
  B.assertWaterEdit(next,before);
 }
 for(const kind of ['air','network','power','control']){
  const next=structuredClone(after);
  next.siteBook.routes[0].kind=kind;
  assert.throws(()=>B.assertWaterEdit(before,next));
 }
 assert.throws(()=>B.assertWaterEdit(before,{...after,siteBook:work.siteBook}));
 assert.throws(()=>B.assertWaterEdit(before,{...after,wireRoutes:[]}));
}
