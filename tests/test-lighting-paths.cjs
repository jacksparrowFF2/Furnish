'use strict';
const assert=require('node:assert/strict');
const {lightingPaths}=require('../src/core/electrical-core.js');
const point=(cx,cy)=>({cx,cy});
const left=point(0,0),right=point(90,0);
const routes=[
 {source:left,stops:[point(-2300,-1050)]},
 {source:left,stops:[point(-1450,-6000)]},
 {source:left,stops:[point(-610,-400),point(-610,-1600),point(-610,-2800)]},
 {source:right,stops:[point(-2700,-5200)]},
 {source:right,stops:[point(-25,-1280)]},
 {source:right,stops:[point(-1600,-3150)]}
];
const map={routes,lights:routes.flatMap(r=>r.stops)};
const paths=lightingPaths(map);
assert.deepEqual(lightingPaths(structuredClone(map)),paths);
assert.equal(paths.length,routes.length);
assert.deepEqual(lightingPaths({lights:[],routes:[]}),[]);
const lines=paths.map((path,index)=>{
 const {source,stops}=routes[index];
 const [start,...curves]=path.slice(1).split('C').map(s=>s.trim().split(' ').map(Number));
 assert.equal(curves.length,stops.length);
 assert.deepEqual(start,[source.cx,source.cy]);
 const points=[start];
 for(const [i,[x,y,u,v,b,c]] of curves.entries()){
  assert.deepEqual([b,c],[stops[i].cx,stops[i].cy]);
  const [a,h]=points.at(-1);
  if(i){
   const prev=curves[i-1];
   assert(Math.hypot(x+prev[2]-2*a,y+prev[3]-2*h)<1e-6,'continuous tangent through each lamp');
  }
  for(let j=1;j<=80;j++){
   const t=j/80,s=1-t;
   points.push([s**3*a+3*s*s*t*x+3*s*t*t*u+t**3*b,s**3*h+3*s*s*t*y+3*s*t*t*v+t**3*c]);
  }
 }
 return points;
});
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
let count=0,away=0;
for(const [i,p] of lines.entries())for(const q of lines.slice(i+1)){
 for(let k=1;k<p.length;k++)for(let l=1;l<q.length;l++){
  const a=p[k-1],b=p[k],c=q[l-1],d=q[l];
  if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0){
   count++;
   if(Math.hypot(...b)>400)away++;
  }
 }
}
console.log({count,away});
assert(count<=5&&away<=1,'keep the open part of the entry clear');
const lamp=point(0,3000);
const one={routes:[{source:left,stops:[lamp]}],lights:[lamp]};
const [x,,u]=lightingPaths(one)[0].split('C')[1].split(' ').map(Number);
const obstacle=point(3*(x+u)/8,1500);
assert.notDeepEqual(lightingPaths(one),lightingPaths({...one,lights:[lamp,obstacle]}),'avoid unrelated lights');
