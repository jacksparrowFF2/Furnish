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
