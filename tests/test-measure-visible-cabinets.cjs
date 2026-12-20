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
