'use strict';
const assert=require('node:assert/strict'),S=require('../src/core/snapping.js'),D=require('../src/core/design-core.js');
const light={id:'light',name:'fixture',type:'surface_light',w:200,d:200,h:50,mountHeight:2400,cx:0,cy:0,rot:0};
const walls=[[-1000,-1000,-900,1000],[900,-1000,1000,1000],[-900,-1000,900,-900],[-900,900,900,1000]];
const plan={id:'test',walls,wins:[],rooms:[{id:'room',at:[0,0],poly:[[-900,-900],[900,-900],[900,900],[-900,900]]}]};
const boundary=[-500,-500,500,500],work={furniture:[light],rooms:{}};
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
for(const rotation of [0,90,180,270])for(const flip of [false,true]){
 const f={...light,flip,rot:rotation},opts={rotation,rects:[...walls,[200,40,250,150]]};
 const m=S.directional(f,opts);
 for(const v of Object.values(m)){near(v.distance,900);assert.deepEqual(v.a,{x:0,y:0});}
 const dir=['r','b','l','t'][rotation/90];
 near(S.directional(f,{...opts,fromCenter:false})[dir].distance,100);
 near(S.directional(f,{rotation,boundary})[dir].distance,500);
 near(S.directional(f,{rotation,boundary,fromCenter:false})[dir].distance,400);
}
const move=(gap,options,w=work)=>D.placeSelectionAtDirectionalGap(plan,w,['light'],'r',gap,options)[0];
near(move(800,{}).cx,100);near(move(700,{fromCenter:false}).cx,100);
near(move(100,{boundary}).cx,400);assert.throws(()=>move(99.99,{boundary}));
assert.throws(()=>move(100,{boundary},{...work,furniture:[light,{...light,id:'other',cx:300}]}),/重叠|阻挡/);
assert.equal(S.directional(light,{boundary:[0,0,10,10]}).l,null);
const group=S.directional([light,{...light,id:'two',cx:200}],{boundary});
near(group.r.distance,200);near(group.l.distance,400);
console.log('PASS center rays, edges, drawn rectangle, groups and placement blockers');
const P=require('../src/core/project-core.js');
const item={...light,clearanceBox:[-500,-400,700,800]};
const current={furniture:[item]},project={planId:'test',current,designs:[{name:'box',work:current}],catalog:[]};
const restored=P.unpack(P.pack(project));
for(const w of [restored.current,restored.designs[0].work]){
 const items=D.restoreFurniture(w.furniture,{makeId:()=>1,colorFor:()=>'#eeeeee'});
 assert.deepEqual(items[0].clearanceBox,item.clearanceBox);
 assert.deepEqual(S.clearanceBoundary(items,90),[-800,-500,400,700]);
 assert.deepEqual(S.clearanceBoundary(items,270),[-400,-700,800,500]);
}
for(const invalid of [[1,2,1,4],[1,2,3],null,[0,'1',2,3],[0,0,4,1e9]]){
 const bad=structuredClone(project);bad.current.furniture[0].clearanceBox=invalid;
 assert.throws(()=>P.unpack(P.pack(bad)),/边界框/);
}
const copy=D.pasteFurniture({items:[item],cx:0,cy:0},{x:100,y:200},{x:-1000,y:-1000,w:2000,h:2000},()=>'copy').items[0];
assert.deepEqual(copy.clearanceBox,[-400,-200,800,1000]);
assert.deepEqual(D.replaceFurniture(item,{type:'block',name:'new',color:'#eeeeee',w:150,d:150,h:100}).clearanceBox,item.clearanceBox);
assert.equal(P.checkFingerprint({},plan,[item],800),P.checkFingerprint({},plan,[light],800));
console.log('PASS persisted boxes, validation, replacement, copy, rotated drawings and spatial confirmations');

for(const flip of [true,false]){
 const items=[{...light,rot:37,flip},{...light,id:'second',cx:350,cy:220,flip}];
 const limits=S.clearanceLimits(items);
 for(const rotation of [0,90,180,270]){
  const boundary=S.rotateClearanceBox(limits,rotation);
  for(const gap of Object.values(S.directional(items,{boundary,rotation})))near(gap.distance,0);
 }
}
