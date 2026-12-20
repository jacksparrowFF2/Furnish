'use strict';
const assert=require('node:assert/strict'),S=require('../src/core/snapping.js'),K=require('../src/core/kitchen-core.js'),B=require('../src/core/cabinet-builder-core.js');
const part=B.update(B.create(),{boxId:'box1'},{w:804,d:400,h:830});
const host=K.configure({id:'kitchen',type:'counter',name:'厨房',cx:4000,cy:4000,rot:0,color:'#e9e5de'},{
 version:1,shape:'straight',depth:420,baseHeight:830,thickness:20,modules:[{role:'empty',run:0,width:804}],
 assembly:{cabinet1:{w:804,d:400,h:830,x:0,y:-10,mountHeight:0,cabinet:part.cabinet}}
});
const near=(p,q)=>assert(Math.hypot(p.x-q.x,p.y-q.y)<1e-6,JSON.stringify({p,q}));
for(const rot of [0,37,90,180,270])for(const flip of [false,true]){
 const f={...host,rot,flip},at=(x,y)=>{const [u,v]=K.world(f,x,y);return {x:u,y:v};};
 const item={id:'stored',type:'custom',name:'电饼铛',w:380,d:326,h:172,mountHeight:119,cx:f.cx,cy:f.cy,rot,flip};
 const options={scale:.59,furniture:[f,item]},hit=(x,y)=>S.measurePoint(at(x,y),options);
 for(const y of [190,210]){
  near(hit(110,y+1).point,at(110,y));
  assert.equal(hit(0,y).kind,'midpoint');
  near(hit(402,y).point,at(402,y));
 }
 for(const x of [0,110,190])assert.equal(hit(x,163).edge,null,'hidden midpoint, edge and corner');
 options.scale=.4;
 near(hit(110,163).point,at(110,190));
 if(!rot)near(S.measurePoint(at(110,163),{...options,anchor:at(110,-500)}).point,at(110,190));
 options.scale=1;
 item.mountHeight=851;
 assert.equal(hit(0,163).kind,'midpoint','on top of counter');
 item.mountHeight=119;
 const pos=at(350,0);item.cx=pos.x;item.cy=pos.y;
 assert.equal(hit(350,163).edge,null);
 assert.equal(hit(480,163).kind,'edge','exposed section');
 assert.equal(hit(540,163).kind,'corner');
}
console.log('PASS visible cabinet and worktop, hidden and partially exposed items, raised item, rotation, mirror and Shift');

const svg=require('../src/render/furniture-svg.js'),M=require('../src/core/cabinet-motion.js');
assert.deepEqual(B.carcassFronts(part),[],'no separate line on an open box');
for(const thickness of [16,18]){
 const boxed=B.update(B.add(part,'door',{boxId:'box1'}).furniture,{boxId:'box1'},{thickness});
 const line=B.carcassFronts(boxed)[0],z=200-thickness;
 assert.deepEqual(line,{id:'box1',a:[-402,z],b:[402,z]});
 const markup=svg.render('cabinet',804,400,'#eeeeee',{ink:'#222'},boxed);
 assert(markup.includes('data-carcass-front="box1" x1="-402" y1="'+z+'" x2="402" y2="'+z+'"'));
 for(const rot of [0,37,180])for(const flip of [false,true]){
  const f=structuredClone(host);f.rot=rot;f.flip=flip;
  const spec=K.assemblyConfig(f).cabinet1;spec.cabinet=boxed.cabinet;spec.rot=90;
  const unit=K.laundryParts(f)[0].furniture,options={scale:.36,furniture:[f]};
  const top=M.solidParts(unit).find(p=>p.boardName==='顶板');
  for(const [x,kind] of [[-402,'corner'],[0,'midpoint'],[110,'edge'],[402,'corner']]){
   const [u,v]=K.world(unit,x,z),q={x:u,y:v},hit=S.measurePoint(q,options);
   near(hit.point,q);assert.equal(hit.kind,kind);assert(hit.edge.carcass);
   if(kind==='corner')assert(top.p.some(([a,b])=>Math.hypot(a-u,b-v)<1e-6));
  }
 }
}
console.log('PASS cabinet front SVG and snap endpoints match production boards');
