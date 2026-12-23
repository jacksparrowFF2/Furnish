'use strict';
const assert=require('node:assert/strict');
const {overviewLabels}=require('../src/core/electrical-core.js');
const {rotate}=require('../src/core/drawing-core.js');

function verify(groups,scale){
 const positions=overviewLabels(groups,scale);
 const anchors=groups.flatMap(g=>g.items);
 assert.equal(positions.size,anchors.length);
 const side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 for(const a of anchors){
  const p=positions.get(a);
  for(const b of anchors){
   if(a===b)continue;
   const q=positions.get(b);
   assert(Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y))>=a.radius+b.radius+2,'overlap');
   assert(!(side(a,p,b)*side(a,p,q)<-1e-6&&side(b,q,a)*side(b,q,p)<-1e-6),'crossing');
   const x=p.x-a.x,y=p.y-a.y;
   const t=Math.max(0,Math.min(1,((q.x-a.x)*x+(q.y-a.y)*y)/(x*x+y*y||1)));
   assert(Math.hypot(a.x+t*x-q.x,a.y+t*y-q.y)>b.radius+1,'leader through number');
  }
 }
 return positions;
}
for(const angle of [0,90,180,270,37]){
 for(const scale of [.056,.1,.15]){
  const group=(offset,n=1)=>{
   const [x,y]=rotate([offset*scale,0],angle);
   return {angle,items:Array.from({length:n},()=>({x,y,radius:10}))};
  };
  const groups=[0,90,180,270].map(d=>group(d));
  const positions=verify([groups[2],groups[0],groups[3],groups[1]],scale);
  const along=groups.map(g=>{
   const a=g.items[0],p=positions.get(a);
   assert(Math.hypot(p.x-a.x,p.y-a.y)>=a.radius+8,'mounting point remains visible');
   assert(Math.hypot(p.x-a.x,p.y-a.y)<48,'short leader');
   return rotate([p.x,p.y],-angle)[0];
  });
  assert(along.every((x,i)=>!i||x>along[i-1]),'physical order');
  const stack=group(0,3),mixed=verify([stack,group(90)],scale);
  const heights=stack.items.map(a=>mixed.get(a).y);
  assert(heights[0]<heights[1]&&heights[1]<heights[2]);
 }
}
console.log('PASS electrical overview row order, short clear leaders, stacked labels and rotation');
