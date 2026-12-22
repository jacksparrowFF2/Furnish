'use strict';
const assert=require('node:assert/strict'),E=require('../src/core/wall-elevation.js');
const plan={rooms:[{id:'r',poly:[[0,0],[4000,0],[4000,4000],[0,4000]]}],walls:[],wins:[],ceilingHeight:2800};
const panel={id:'a',type:'panel_bull_g12',panelVariant:'socket5-diagonal',name:'插座',w:86,d:10,h:86,mountHeight:500,color:'#ffffff'};
for(const [axis,side,rot] of [[0,1,0],[0,-1,180],[1,1,270],[1,-1,90]])for(const flip of [true,false]){
 const face={lo:0,hi:4000,axis,normal:1-axis,side,position:side>0?0:4000};
 const at=(id,u,height,depth=5)=>{
  const v=face.position+depth*side;
  return {...panel,id,flip,rot,cx:axis?v:u,cy:axis?u:v,mountHeight:height};
 };
 const sign=axis?-side:side;
 const furniture=[at('a',2000,500),at('b',2000+sign*90,500),at('c',2000,800,205),at('d',2000-sign*90,500,1800)];
 const gaps=E.gaps(face,plan,furniture,['a'],1200);
 assert.deepEqual([gaps.l.distance,gaps.r.distance,gaps.t.distance,gaps.b.distance],[1957,4,214,500]);
 for(const value of [0,3.99,4.01,40]){
  const [m]=E.place(face,plan,{furniture},['a'],1200,'r',value);
  assert.equal(axis?m.cy:m.cx,2000+sign*(4-value));assert.equal(m.flip,flip);
 }
 const [raised]=E.place(face,plan,{furniture},['a'],1200,'t',114);
 assert.equal(raised.mountHeight,600);
 assert.throws(()=>E.place(face,plan,{furniture},['a'],1200,'b',-1));
 assert.throws(()=>E.place(face,plan,{furniture:[{...furniture[0],locked:true}]},['a'],1200,'b',0));
 assert.equal(furniture[0].mountHeight,500);
 assert.equal(E.gaps(face,{...plan,floorFinish:{areas:{r:{}}}},furniture,['a'],1200).b,undefined);
}
console.log('PASS four wall faces, mirrored 86 mm panels, 4 mm gap, exact contact, depth, height, unknown floor, lock');
