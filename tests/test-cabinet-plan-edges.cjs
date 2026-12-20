'use strict';
const assert=require('node:assert/strict');
const B=require('../src/core/cabinet-builder-core'),C=require('../src/core/cabinet-core'),K=require('../src/core/kitchen-core');
const S=require('../src/core/snapping'),M=require('../src/core/cabinet-motion'),SVG=require('../src/render/furniture-svg');
const base={id:'unit',type:'cabinet',cx:4000,cy:4000,rot:0,color:'#dddddd'};
const markup=f=>SVG.render(f.type,f.w,f.d,f.color,{ink:'#222'},f);
function check(host,part,x,y,carcass=false){
 const [u,v]=K.world(part,x,y);
 const hit=S.measurePoint({x:u,y:v},{scale:.6,furniture:[host]});
 assert(hit.edge&&Math.hypot(hit.point.x-u,hit.point.y-v)<1e-6,JSON.stringify({x,y,hit}));
 if(carcass)assert(hit.edge.carcass);
}
const unit=B.add(B.create(base),'door',{boxId:'box1'}).furniture;
const stepped=B.addBox(unit,{target:'box1',gap:120,params:{...B.box(),d:300}}).furniture;
for(const rot of [0,37,90,270])for(const flip of [false,true]){
 const f={...stepped,rot,flip},rows=B.layout(f);
 for(const {box,x,z} of rows)check(f,f,x,z+box.d/2);
 const [x,y]=K.world(f,rows[0].right+60,f.d/2);
 assert.equal(S.measurePoint({x,y},{scale:1,furniture:[f]}).edge,null,'gap is not a cabinet edge');
 const side={...base,...C.preset('sideboard-fridge'),rot,flip};
 const boards=M.solidParts(side).map(p=>p.p.map(q=>K.local(side,...q)));
 const {sections,lines}=C.planSections(side);
 assert.equal(new Set(lines.map(l=>l.a[1])).size,3);
 for(const {id,a,b} of lines){
  assert(markup(side).includes('data-carcass-front="'+id+'"'));
  assert(boards.some(poly=>Math.abs(Math.max(...poly.map(q=>q[1]))-a[1])<1e-5));
  check(side,side,(a[0]+b[0])/2,a[1],true);
 }
 const lower=sections.find(p=>p.id.startsWith('lower')).ring;
 const [u,v]=K.world(side,(lower[0][0]+lower[1][0])/2,side.d/2);
 assert.equal(S.measurePoint({x:u,y:v},{scale:1,furniture:[side]}).edge,null,'empty space ahead of lower doors');
 let i=0;
 const [host]=K.createLaundryCabinet({...base,type:'counter',rot,flip},()=> 'id'+(++i));
 const upper=K.laundryParts(host).find(p=>p.key==='upper').furniture;
 assert(markup(host).includes('data-laundry-overhead="upper"'));
 check(host,upper,0,upper.d/2);
 for(const {a,b} of C.planSections(upper).lines)check(host,upper,(a[0]+b[0])/2,a[1],true);
}
const at={x:unit.cx+90,y:unit.cy+unit.d/2-18};
for(const offset of [4,14]){
 const item={...base,id:'item',type:'block',w:100,d:100,h:100,cx:at.x+50,cy:at.y-offset-50};
 const hit=S.measurePoint(at,{scale:.135,furniture:[unit,item]});
 assert.deepEqual(hit.point,at);assert(hit.edge.carcass);
}
console.log('PASS separate boxes and gaps, sideboard board planes, mirrored overhead storage and close features');

const platform=require('../src/core/cabinet-component-profiles').convert({...base,...C.preset('base')});
const top=platform.cabinet.boxes[0].components.find(p=>p.profile?.parts.some(v=>v.metadata?.cabinetTop));
assert.deepEqual(B.planExtensions(platform),[]);
top.z+=80;
const edge=top.z+top.d/2;
assert.equal(B.planExtensions(platform)[0][2][1],edge);
assert(markup(platform).includes('data-board-extension="true"'));
check(platform,platform,0,edge);
top.removed=true;
assert.deepEqual(B.planExtensions(platform),[]);
console.log('PASS projecting and removed profile boards');
