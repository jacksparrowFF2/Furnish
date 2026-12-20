'use strict';
const assert=require('node:assert/strict');
const K=require('../src/core/kitchen-core.js'),C=require('../src/core/cabinet-core.js'),B=require('../src/core/cabinet-builder-core.js'),A=require('../src/core/cabinet-assembly-core.js');
const M=require('../src/core/cabinet-motion.js'),S=require('../src/core/snapping.js'),SVG=require('../src/render/furniture-svg.js'),R=require('../src/core/product-rules.js'),D=require('../src/core/design-core.js'),P=require('../src/core/project-core.js');
const base={id:'base',name:'base',type:'counter',cx:5000,cy:5000,rot:0,color:'#ddd'};
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b);
const markup=f=>SVG.render(f.type,f.w,f.d,f.color,{ink:'#222'},f);
for(const shape of ['straight','L','U'])for(const flip of [false,true])for(const rot of [0,37,180]){
 const f=K.configure({...base,rot,flip},{version:1,shape,corner:'right',depth:600,counterDepth:620,baseHeight:830,thickness:20,
  modules:[{run:0,width:900,role:'hob'},{run:0,width:500,role:'door'},...(shape==='straight'?[]:[{run:1,width:1104,role:'sink'}]),...(shape==='U'?[{run:2,width:1000,role:'drawer'}]:[])]});
 const svg=markup(f);
 for(const {m,fronts,ring} of K.planModules(f)){
  assert.equal(fronts.length,1);assert(svg.includes('data-module-front="'+m.index+'"'));
  const unit=K.moduleFurniture(f,m),boards=M.solidParts(unit);
  for(const point of [fronts[0].a,fronts[0].b]){
   const [x,y]=K.world(f,...point);
   assert(boards.some(v=>v.p.some(([u,v])=>Math.hypot(x-u,y-v)<1e-5)),'carcass endpoint on production board');
  }
  for(const [a,b] of [[fronts[0].a,fronts[0].b],[ring[0],ring[1]],[ring[1],ring[2]]]){
   const [x,y]=K.world(f,...a.map((v,i)=>v*.67+b[i]*.33)),hit=S.measurePoint({x,y},{scale:.4,furniture:[f]});
   assert(hit.edge);near(hit.point.x,x);near(hit.point.y,y);
  }
 }
}
const wall=A.componentizeKitchen(K.fromWall({...C.preset('wall'),...base,type:'kitchenwall',id:'wall',mountHeight:1520}));
const m=wall.kitchen.modules[0];m.cabinetPlacement={independent:true,depth:wall.d,align:'back',mountHeight:0,offset:0};
K.validate(wall);
const low=K.configure(base,{version:1,shape:'straight',depth:600,counterDepth:620,baseHeight:830,thickness:20,modules:[{run:0,width:1200,role:'door'}]});
for(const z of [1520,1700]){
 const f=R.editBottomHeight(wall,z),boards=M.solidParts(f);
 near(R.bottomHeight(f),z);near(R.vertical(f).top,z+700);
 near(Math.min(...boards.map(b=>b.vertical.bottom)),z);near(Math.max(...boards.map(b=>b.vertical.top)),z+700);
 assert.equal(K.spatialConfig(f).wallAssemblyElevationRule,1);
 assert.deepEqual(D.planFurnitureOrder([f,low]).map(v=>v.id),['base','wall']);
 const round=P.unpack(P.pack({planId:'test',current:{furniture:[f]},designs:[],catalog:[]})).current.furniture[0];
 near(R.bottomHeight(round),z);
}
const profile=require('../src/core/cabinet-component-profiles.js').convert({...C.preset('base'),...base,type:'cabinet'});
assert.equal(profile.cabinet.boxes[0].carcass,false);
near(B.carcassFronts(profile)[0].a[1],profile.d/2-18);
profile.cabinet.boxes[0].components=profile.cabinet.boxes[0].components.filter(p=>!p.profile?.parts.some(v=>v.metadata?.cabinetTop));
assert.deepEqual(B.carcassFronts(profile),[],'missing top must not invent a continuous front');
console.log('PASS kitchen module edges, production boards, transformed runs, profile tops, elevated wall order and project roundtrip');

// Aim directly at the front with a different item's corner 8 screen px away.
const row=K.planModules(low)[0],q=row.fronts[0].a,[x,y]=K.world(low,q[0]+260,q[1]);
const nearby={...base,type:'block',id:'near',cx:x+50,cy:y+70,w:100,d:100,h:100,mountHeight:900};
const hit=S.measurePoint({x,y},{scale:.4,furniture:[low,nearby]});
near(hit.point.x,x);near(hit.point.y,y);assert.equal(hit.kind,'edge');
const own=S.measurePoint({x:x+2,y:y+20},{scale:.4,furniture:[low,nearby]});
assert.equal(own.kind,'corner');near(own.point.y,y+20);
const custom=structuredClone(low);
custom.kitchen.worktop={outline:[[-600,-310],[600,-310],[600,310],[0,310],[0,295],[-600,295]]};
assert(markup(custom).includes('M-600,-310L600,-310L600,310L0,310L0,295L-600,295Z'));
const notch=S.measurePoint({x:custom.cx-150,y:custom.cy+295},{scale:1,furniture:[custom]});
near(notch.point.y,custom.cy+295);assert(notch.edge);
console.log('PASS close parallel edges, nearby corner and custom worktop SVG');
