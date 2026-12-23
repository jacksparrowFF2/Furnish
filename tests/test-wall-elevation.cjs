'use strict';
const assert=require('node:assert/strict'),E=require('../src/core/wall-elevation.js'),W=require('../src/core/wall-finish-core.js');
const plan={rooms:[{id:'r',poly:[[0,0],[4000,0],[4000,4000],[0,4000]]}],walls:[[0,-100,4000,0],[0,4000,4000,4100],[-100,0,0,4000],[4000,0,4100,4000]],wins:[],ceilingHeight:2800};
const panel={id:'a',type:'panel_bull_g12',panelVariant:'socket5-diagonal',name:'插座',w:86,d:10,h:86,mountHeight:500,color:'#ffffff'};
for(const [axis,side,rot] of [[0,1,0],[0,-1,180],[1,1,270],[1,-1,90]])for(const flip of [true,false]){
 const sign=axis?-side:side;
 const at=(id,u,height,depth=5)=>{
  const v=(side>0?0:4000)+depth*side;
  return {...panel,id,flip,rot,cx:axis?v:u,cy:axis?u:v,mountHeight:height};
 };
 const furniture=[at('a',2000,500),at('b',2000+sign*90,500),at('c',2000,800,205),at('d',2000-sign*90,500,1800)];
 const face=E.panelFace(plan,[furniture[0]]);
 assert.equal(face.axis,axis);assert.equal(face.side,side);
 const gaps=E.gaps(face,plan,furniture,['a'],1200);
 assert.deepEqual([gaps.l.distance,gaps.r.distance,gaps.t.distance,gaps.b.distance],[1957,1957,2214,500]);
 assert.equal(E.gaps(face,plan,furniture,['a','b'],300).r.distance,1867);
 assert.equal(E.panelFace(plan,[furniture[2]]),null);
 for(const value of [1953,1953.01,1957.01,2000]){
  const [m]=E.place(face,plan,{furniture},['a'],1200,'r',value);
  assert.ok(Math.abs((axis?m.cy:m.cx)-(2000+sign*(1957-value)))<1e-6);assert.equal(m.flip,flip);
 }
 assert.throws(()=>E.place(face,plan,{furniture},['a'],1200,'r',1952.99),/重叠|阻挡/);
 const [raised]=E.place(face,plan,{furniture},['a'],1200,'t',2114);
 assert.equal(raised.mountHeight,600);
 assert.throws(()=>E.place(face,plan,{furniture},['a'],1200,'b',-1));
 assert.throws(()=>E.place(face,plan,{furniture:[{...furniture[0],locked:true}]},['a'],1200,'b',0));
 assert.equal(furniture[0].mountHeight,500);
 assert.equal(E.gaps(face,{...plan,floorFinish:{areas:{r:{}}}},furniture,['a'],1200).b,undefined);
}
const facade={...plan,walls:[[0,-100,500,0],[1300,-100,2000,0],[3000,-100,4000,0]],doors:[{rect:[500,-100,1300,0]}],wins:[{rect:[2000,-100,3000,0],sill:.9,head:2.4}]};
const wall={...W.faces(plan)[0],source:{rect:plan.walls[0],indices:[0,1,2]}};
const measure=(cx,mountHeight)=>E.gaps(wall,facade,[{...panel,cx,cy:5,rot:0,mountHeight}],['a'],1200);
assert.equal(measure(1500,1000).l.distance,157);
assert.equal(measure(1500,1000).r.distance,457);
assert.equal(measure(1500,814).r.distance,2457);
assert.equal(measure(1500,815).r.distance,457);
assert.equal(measure(1500,2100).l.distance,1457);
assert.equal(measure(2500,500).t.distance,314);
assert.equal(measure(2500,2500).b.distance,100);
assert.deepEqual(measure(2500,1200),{});
assert.throws(()=>E.place(wall,facade,{furniture:[{...panel,cx:2500,cy:5,rot:0}]},['a'],1200,'b',2500),/洞口/);
const near={...panel,rot:0,cx:43,cy:25},finished={...plan,wallFinish:{solids:[{wallId:'builtin_0',normal:1,side:1,rect:[0,0,4000,20],bottom:0,top:2800}]}};
assert.equal(E.panelFace(finished,[near]).wallId,'builtin_0');
// The end of the long wall and a short return form one 285 mm face.
const corner={...plan,walls:[[50,0,285,1600],[0,0,285,135]],rooms:[{id:'corner',poly:[[0,-1000],[285,-1000],[285,0],[0,0]]}]};
const plate={...panel,rot:180,cx:157,cy:-5};
const end=E.panelFace(corner,[plate]),ends=E.gaps(end,corner,[plate],['a'],1200);
assert.equal(end.parts.length,2);
assert.deepEqual([ends.l.distance,ends.r.distance],[85,114]);
assert.equal(E.panelFace(corner,[{...plate,cy:-55}]).lo,0);
assert.equal(E.panelFace(corner,[{...plate,cy:-56}]),null);
console.log('PASS wall-mounted panel directions, grouping, contact, 4 mm swept clearance, floor, jambs, sill, head and finished face');
