'use strict';
const assert=require('node:assert/strict');
const {lightingPaths,lightingControls}=require('../src/core/electrical-core.js');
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
  sampleSegment(points,curves[i],80);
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
console.log('Lighting paths: sampled crossings',{count,away});
assert(count<=5&&away<=1,'keep the open part of the entry clear');
const lamp=point(0,3000);
const one={routes:[{source:left,stops:[lamp]}],lights:[lamp]};
const [x,,u]=lightingPaths(one)[0].split('C')[1].split(' ').map(Number);
const obstacle=point(3*(x+u)/8,1500);
assert.notDeepEqual(lightingPaths(one),lightingPaths({...one,lights:[lamp,obstacle]}),'avoid unrelated lights');

// Adjacent three-key plates face into the entry. Keep the model's key order
// even when a key is unassigned, the panel is mirrored, or the view rotates.
{
 const panel={type:'panel_bull_g12',panelVariant:'xiaomi-2pro-3-white',w:86,d:5,rot:180,
  panelActions:[0,1,2].map(key=>({key,gesture:'press',action:'toggle',targetId:'light'}))};
 const a={...panel,...left,id:'a'},b={...panel,...right,id:'b'};
 const light={...point(500,-2000),id:'light',type:'surface_light'};
 const map=lightingControls({furniture:[a,b,light]},[]);
 const paths=lightingPaths(map);
 assert.equal(new Set(paths.map(path=>path.split('C')[0])).size,6);
 for(const [i,{source,key,anchor}] of map.routes.entries()){
  assert(Math.abs(anchor.cx-source.cx-(1-key)*85.4/3)<1e-6);
  assert(Math.abs(anchor.cy+2.5)<1e-6);
  assert(paths[i].startsWith(`M${anchor.cx} ${anchor.cy} C`));
 }
 const side={...a,rot:90,flip:true,panelActions:[panel.panelActions[0]]};
 const [{anchor}]=lightingControls({furniture:[side,light]},[]).routes;
 assert(Math.abs(anchor.cx+2.5)<1e-6&&Math.abs(anchor.cy-85.4/3)<1e-6);
}

// H08 faces away from the corridor. Its right key must round the jamb,
// pass through the opening, then continue to any other lights in order.
const jamb=[[3706,4392,3939,5420],[3706,5290,5576,5420],[3703,5420,3939,5566],[3703,6486,5683,6621]];
const anchor=point(3696,5291.5),corridor=point(5350,5953);
function hallway(walls,lights=[corridor]){
 return lightingPaths({walls,lights,routes:[{source:{cx:3701,cy:5270,rot:90},anchor,stops:lights}]})[0];
}
function sampleSegment(samples,[x,y,u,v,b,c],steps){
 const [a,h]=samples.at(-1);
 for(let j=1;j<=steps;j++){
  const t=j/steps,s=1-t;
  samples.push([s**3*a+3*s*s*t*x+3*s*t*t*u+t**3*b,s**3*h+3*s*s*t*y+3*s*t*t*v+t**3*c]);
 }
}
function sampleRoute(path){
 const [start,...segments]=path.slice(1).split('C').map(s=>s.trim().split(' ').map(Number));
 const samples=[start];
 for(const segment of segments)sampleSegment(samples,segment,500);
 return samples;
}
const throughWall=([x,y])=>jamb.some(([l,t,r,b])=>x>l&&x<r&&y>t&&y<b);
assert(sampleRoute(hallway([])).some(throughWall));
for(const lamps of [[corridor],[corridor,point(6100,5953)]]){
 const path=hallway(jamb,lamps);
 assert.equal(path.split('C').length-1,lamps.length,'one sweeping arc to the corridor without extra corner bends');
 const samples=sampleRoute(path);
 assert.deepEqual(samples[0],[anchor.cx,anchor.cy]);
 assert(!samples.some(throughWall));
 assert(samples.some(([x,y])=>x>3706&&x<3939&&y>5566&&y<6486));
 assert.deepEqual(samples.filter(([x,y])=>lamps.some(l=>x===l.cx&&y===l.cy)),lamps.map(l=>[l.cx,l.cy]));
}
assert.equal(hallway([[0,0,10,10]]),hallway([]));
assert.deepEqual(sampleRoute(hallway([[4000,0,4005,12000]])).at(-1),[5350,5953]);

// A switch opposite the fixtures should not double back to reach a side door.
const bath=[point(-800,1050),point(-120,900)],panel=point(0,-5);
const bathPaths=lightingPaths({lights:bath,walls:[[-2000,0,180,135]],
 routes:bath.map(stop=>({source:panel,stops:[stop]}))});
for(const path of bathPaths){
 const samples=sampleRoute(path);
 assert(samples.every(([,y],i)=>!i||y>=samples[i-1][1]),'no reversal around the door');
}

// Supply edges never enter the lamp path planner, including shared keys.
{
 const base={type:'panel_bull_g12',panelVariant:'switch1-single',w:86,d:10,rot:180};
 const action=(targetId,action='supply')=>({key:0,gesture:'press',action,targetId});
 const a={...base,...left,id:'a',panelActions:[action('b'),action('c'),action('lamp','toggle')]};
 const b={...base,...right,id:'b',panelActions:[action('d')]};
 const c={...base,...point(20,30),id:'c'},d={...base,...point(0,175),id:'d'};
 const lamp={...point(0,1000),type:'surface_light',id:'lamp'};
 const read=hidden=>lightingControls({furniture:[a,b,c,d,lamp]},[],(_,id)=>id!==hidden);
 const edges=m=>m.supplies.map(r=>[r.source.id,r.key,r.stops[0].id]);
 assert.deepEqual(edges(read()),[['a',0,'b'],['a',0,'c'],['b',0,'d']]);
 assert.deepEqual(edges(read('b')),[['a',0,'c']]);
 assert.deepEqual(edges(read('a')),[['b',0,'d']]);
 assert.deepEqual(read().routes.map(r=>r.stops.map(s=>s.id)),[['lamp']]);
 assert.equal(read('lamp').routes.length,0);
 assert.equal(read('lamp').supplies.length,3);
}

// Traverse visible power edges only. Selecting a shared lamp keeps its direct controls.
{
 const {lightingSelection,lightingKey}=require('../src/core/electrical-core.js');
 const link=(id,key,target)=>({source:{id},key,stops:[{id:target}]});
 const ab=link('a',0,'b'),bc=link('b',0,'c'),ad=link('a',1,'d');
 const main=link('b',1,'heater'),shower=link('c',0,'shower'),other=link('d',0,'other'),peer=link('peer',0,'heater');
 const map={supplies:[bc,ab,ad],routes:[main,shower,other,peer]};
 const check=(focus,...expected)=>assert.deepEqual(lightingSelection(map,focus),new Set(expected));
 check('a',ab,bc,ad,main,shower,other);
 check(lightingKey(ab),ab,bc,main,shower);
 check('b',ab,bc,main,shower);
 check('c',ab,bc,shower);
 check(lightingKey(main),main,ab);
 check(lightingKey(bc),bc,shower,ab);
 check(lightingKey(shower),shower,bc,ab);
 check('shower',shower,bc,ab);
 check('heater',main,peer,ab);
 const peerFeed=link('d',1,'peer');
 map.supplies.push(peerFeed);
 check('heater',main,peer,peerFeed,ad,ab);
 check('shower',shower,bc,ab);
 map.supplies.pop();
 check(null);
 map.supplies=[ab,ad];
 check('c',shower);
 check('shower',shower);
 check(lightingKey(shower),shower);
 check('a',ab,ad,main,other);
}
