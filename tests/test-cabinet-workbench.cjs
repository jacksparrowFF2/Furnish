'use strict';
const assert=require('node:assert/strict');
const B=require('../src/core/cabinet-builder-core.js');
const min=require('../src/core/product-rules.js').cabinetBuilder.editing.minGap;
const box={boxId:'box1'};
for(const flip of [true,false])for(const rot of [0,37,90]){
 let f=B.update(B.create({id:'workbench',cx:5000,cy:4500,rot,flip,mountHeight:120}),box,{w:800,h:2036,d:600,thickness:18});
 for(const at of [.25,.5,.75])f=B.add(f,'shelf',{...box,at}).furniture;
 const pick={...box,componentId:f.cabinet.boxes[0].components[1].id};
 const gaps=v=>B.shelfRun(v,pick).map(g=>+g.height.toFixed(4));
 const before=structuredClone(f);
 const result=B.distributeShelves(f,pick,2036,[350,400,null,null]);
 assert.deepEqual(gaps(result),[350,400,598,598]);
 assert.deepEqual(gaps(B.distributeShelves(f,pick,2236,[350,400,null,null])),[350,400,698,698]);
 assert.equal(result.mountHeight,120);
 assert.equal(gaps(B.distributeShelves(f,pick,2036,[min,null,null,null]))[0],min);
 assert.throws(()=>B.distributeShelves(f,pick,2036,[min-.1,null,null,null]));
 assert.throws(()=>B.distributeShelves(f,pick,2036,[100,100,100,100]));
 assert.throws(()=>B.distributeShelves({...f,locked:true},pick,2036,[100,null,null,null]));
 assert.deepEqual(f,before);
 const divided=B.add(f,'panel',{...box,at:.65}).furniture;
 const upper=B.measurements(divided)[0].spaces.at(-1);
 const changed=B.distributeShelves(divided,pick,2036,[300,null,null]);
 assert.equal(B.measurements(changed)[0].spaces.at(-1).height,upper.height);
}
console.log('PASS cabinet shelf distribution, fixed boundaries, min gap, transforms and immutable failures');
