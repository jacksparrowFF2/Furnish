const assert=require('node:assert/strict'),C=require('../src/core/floorplan-core.js'),plans=require('../src/data/plans.js');
const d=C.fromPlan(plans.find(p=>p.id==='p10'),'custom_reference').draft;
for(const id of ['preset_window0','preset_window2','preset_window3','preset_door1']){
 const o=d.openings.find(v=>v.id===id),refs=C.openingReferences(d,id);assert.ok(refs.length>=2);assert.equal(refs[0].distance,Math.min(...refs.map(r=>r.distance)));
 for(const ref of refs){
  // Re-entering the current face-to-jamb clearance must preserve the center.
  const values=C.openingPlacement(d,id,ref.id,ref.distance,o.length);assert.ok(Math.abs(values.t-o.t)<1e-10);
  const next=C.editOpening(d,id,C.openingPlacement(d,id,ref.id,ref.distance,o.length-100));
  const same=C.openingReferences(next,id).find(r=>r.id===ref.id);assert.ok(Math.abs(same.distance-ref.distance)<1e-6);assert.equal(next.openings.find(v=>v.id===id).reference,ref.id);
  assert.ok(C.openingDimension(next,id,ref.id).wall);
 }
 const reversed=JSON.parse(JSON.stringify(d)),wall=reversed.walls.find(v=>v.id===o.wall),r=reversed.openings.find(v=>v.id===id);[wall.a,wall.b]=[wall.b,wall.a];r.t=1-r.t;
 for(const ref of C.openingReferences(reversed,id)){const p=C.openingPlacement(reversed,id,ref.id,ref.distance,r.length);assert.ok(Math.abs(p.t-r.t)<1e-10);}
}
const second=d.openings.find(v=>v.id==='preset_window2'),w=d.walls.find(v=>v.id===second.wall),center=(w.a[0]+(w.b[0]-w.a[0])*second.t)*d.scale;
const nearest=C.openingReferences(d,second.id)[0];assert.ok(Math.abs(nearest.distance-(center-second.length/2-nearest.face))<1e-6);assert.equal(nearest.side,'low');assert.ok(nearest.distance<second.t*Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1])*d.scale);
assert.throws(()=>C.openingPlacement(d,second.id,nearest.id,-1,900),/净距/);assert.throws(()=>C.openingPlacement(d,second.id,'missing',10,900),/参考墙/);
console.log('PASS nearest inner wall face, jamb clearance, explicit references, width changes anchored to clearance, horizontal/vertical/reversed walls and saved reference');

const band=(id,a,b)=>({id,a,b,kind:'n',thickness:200,caps:[0,0]});
const split={
 version:1,id:'custom_split',name:'DXF opening bands',source:'dxf',image:'',scale:2,width:3400,height:2400,
 walls:[
  band('left',[100,100],[900,100]),band('gap',[900,100],[1300,100]),band('right',[1300,100],[3100,100]),
  band('west',[100,100],[100,2100]),band('east',[3100,100],[3100,2100]),band('south',[100,2100],[3100,2100])
 ],
 openings:[
  {id:'door',wall:'gap',kind:'door',t:.5,length:800,entry:false,side:1,review:'door-gap'},
  {id:'window',wall:'right',kind:'window',t:2/3,length:900,entry:false,side:1,sill:920,head:2100}
 ]
};
const rightFace=C.openingReferences(split,'door').find(ref=>ref.id==='east:high');
assert.ok(rightFace);
const desiredDistance=rightFace.distance+100;
const desired=C.openingPlacement(split,'door',rightFace.id,desiredDistance,800);
const across=C.moveOpening(split,'door',desired.t,desired.reference);
const door=across.openings[0];
assert.deepEqual(across.walls,split.walls);
assert.equal(door.review,'door-gap');
assert.deepEqual(C.openingWallIds(across,door),['gap','left']);
assert.ok(Math.abs(C.openingReferences(across,'door').find(ref=>ref.id===rightFace.id).distance-desiredDistance)<1e-6);
assert.deepEqual(C.build(JSON.parse(JSON.stringify(across))).doors[0].rect,[1700,100,2500,300]);
const rehosted=C.moveOpening(split,'door',-.375);
assert.equal(rehosted.openings[0].wall,'left');
assert.deepEqual(C.openingWallIds(rehosted,rehosted.openings[0]),['left','gap']);
const windowMove=C.moveOpening(split,'window',.6);
assert.deepEqual(windowMove.openings[1],{...split.openings[1],t:.6,reference:undefined});
assert.throws(()=>C.moveOpening(split,'door',4),/overlaps/);
assert.throws(()=>C.moveOpening(split,'door',3.5),/overlaps/);
const mismatch=JSON.parse(JSON.stringify(split));
mismatch.walls[0].thickness=220;
assert.throws(()=>C.moveOpening(mismatch,'door',desired.t),/overlaps/);
console.log('PASS DXF doorway spans matching wall bands and survives restore, window heights are retained, and wall junctions and existing openings still block moves');

const structure=structuredClone(split);
structure.walls.push(band('partition',[1500,2100],[1500,100]));
const openingAt=(id,y)=>({id,wall:'partition',kind:'door',t:(4200-y)/4000,length:400,entry:false,side:1});
structure.openings.push(openingAt('retained-low',900),openingAt('cut-through',2100),openingAt('retained-high',3200));
const beforeCut=C.build(structure);
const cut=[2400,2000];
const preview=C.wallRemovalRange(structure,'partition',cut);
assert.deepEqual(preview.removed,[2900,2000,3100,2400]);
assert.deepEqual(preview.affected,['cut-through']);
const afterCut=C.demolishWall(structure,'partition',cut,'partition-upper');
assert.deepEqual(afterCut.walls.filter(w=>w.id.startsWith('partition')).map(w=>[w.a,w.b,w.caps]),[
 [[1500,1000],[1500,100],[0,0]],[[1500,2100],[1500,1200],[0,0]]
]);
const restoredCut=C.build(JSON.parse(JSON.stringify(afterCut)));
for(const id of ['retained-low','retained-high']){
 assert.deepEqual(restoredCut.doors[restoredCut.doorRefs.indexOf(id)].rect,beforeCut.doors[beforeCut.doorRefs.indexOf(id)].rect);
}
assert.ok(!restoredCut.doorRefs.includes('cut-through'));
assert.ok(C.build(structure).doorRefs.includes('cut-through'));
assert.throws(()=>C.wallRemovalRange(structure,'partition',[500,510]),/拆除长度/);
assert.throws(()=>C.wallRemovalRange(structure,'partition',[220,520]),/保留的墙段/);
assert.throws(()=>C.demolishWall({...structure,walls:structure.walls.map(w=>w.id==='partition'?{...w,kind:'b'}:w)},'partition',cut),/承重/);
const fromEnd=C.demolishWall(structure,'partition',[200,650]);
assert.deepEqual(fromEnd.walls.find(w=>w.id==='partition').b,[1500,325]);
assert.deepEqual(C.wallRemovalRange(across,'left',[1600,1750]).affected,['door']);
assert.ok(!C.demolishWall(across,'left',[1600,1750],'left-tail').openings.some(o=>o.id==='door'));
console.log('PASS partial wall removal splits or trims existing walls, removes intersecting openings and preserves other openings through restore');
