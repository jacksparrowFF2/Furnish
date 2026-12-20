'use strict';
const assert=require('node:assert/strict');
require('../src/core/design-core.js');
const fit=global.FurnishDesign.fitGroupedBedding;
for(const rot of [0,30,90,180,270])for(const flip of [false,true]){
 const f=(type,w,d,h,mountHeight)=>({type,id:type,w,d,h,mountHeight,cx:2000,cy:3000,rot,flip,groupId:'g'});
 const old=[f('bed_yeswood_y17b02',1368,2080,900,0),f('bed_mattress_y17b02',1350,2000,80,360),
  f('bed_duvet_y17b02',1510,1411,100,361),f('bed_pillow_atour_pro4',700,420,100,440)];
 const next=structuredClone(old);
 Object.assign(next[0],{w:1518,d:2180,h:1000,mountHeight:10,cx:2012});
 assert.ok(fit(next,old));
 assert.deepEqual(next.map(i=>[i.w,i.d,i.mountHeight]),[[1518,2180,10],[1500,2100,410],[1660,1511,411],[700,420,490]]);
 assert.ok(Math.abs(next[3].cx-2012-50*Math.sin(rot*Math.PI/180))<1e-7);
 assert.ok(Math.abs(next[3].cy-3000+50*Math.cos(rot*Math.PI/180))<1e-7);
 assert.equal(fit(next,old),false);
 const restored=JSON.parse(JSON.stringify(next));
 assert.equal(fit(restored,next),false);
 const direct=structuredClone(old);
 direct[1].w=1500;direct[2].w=1720;direct[1].h=160;
 fit(direct,old);assert.deepEqual([direct[2].w,direct[2].mountHeight],[1720,441]);
 for(const change of [a=>delete a[2].groupId,a=>a.push({...a[1],id:'other'}),a=>a[1].rot+=90]){
  const a=structuredClone(old);change(a);a[0].w+=150;fit(a,old);assert.equal(a[2].w,1510);
 }
}
console.log('PASS grouped bedding geometry, overrides and ambiguous sets');
