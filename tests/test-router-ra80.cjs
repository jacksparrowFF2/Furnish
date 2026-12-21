'use strict';
const assert=require('node:assert/strict');
const P=require('../src/core/product-rules.js'),R=require('../src/render/router-ra80-model.js');
const S=require('../src/core/furniture-solids.js');
const f={id:'ra',type:'router_xiaomi_ra80',name:'RA80',cx:1000,cy:1000,rot:45,w:97,d:97,h:222,mountHeight:350};
assert.equal(P.initial({type:f.type}).mountHeight,0);
assert.equal(P.vertical(f).top,572);
const asset=require('../src/io/model-assets.js').local('router-xiaomi-ra80-blender-asset.js');
for(const name of ['WAN','LAN1','LAN2','LAN3']){
 const [x,y,z]=R.portOffset(f,name);
 const pts=asset.parts.filter(p=>p.name.startsWith(name+' jamb')).flatMap(p=>p.positions);
 const depths=[],heights=[];
 for(let i=0;i<pts.length;i+=3){
  depths.push((pts[i]-pts[i+2])*1000/Math.SQRT2);
  heights.push(pts[i+1]*1000);
 }
 assert.ok(Math.abs(Math.max(...depths)-Math.hypot(x,y))<.01);
 assert.ok(Math.abs((Math.min(...heights)+Math.max(...heights))/2-z-111)<.01);
}
assert.throws(()=>R.portOffset(f,'LAN4'));
const parts=S.parts(f);
assert.ok(parts.length>100);
assert.equal(parts.length,asset.parts.length);
for(const flip of [true,false])for(const mountHeight of [0,350]){
 const points=S.parts({...f,mountHeight,flip}).flatMap(p=>p.vertices);
 const levels=points.map(v=>v[1]);
 assert.ok(Math.abs(Math.min(...levels)-mountHeight)<.001);
 assert.ok(Math.abs(Math.max(...levels)-mountHeight-222)<.001);
}
const {planner,hash,topology}=require('../skills/operations/furnish-network/scripts/planner.cjs');
const links=[{id:'cable',from:'ONT.LAN',to:'Router.WAN',rule:{mode:'patch',a:[1200,1000,400],b:{id:f.id,port:'WAN'}},acceptedEnds:[[[1200,1000,400],[1100,1000,400]]]}];
const profile={version:1,planId:'p1',designId:'case',links,topologyHash:hash(topology(links))};
const route={id:'cable',name:'WAN',kind:'network',points:[{x:1200,y:1000,z:400},{x:1100,y:1000,z:400}]};
const solve=planner(require('node:path').resolve(__dirname,'..'));
const end=goods=>solve({plan:{id:'p1'},activeDesign:{id:'case'},revision:'a',work:{furniture:[goods],wireRoutes:[route]}},profile).summary.rows[0].end;
assert.deepEqual(end(f),{x:1056,y:1000,z:400});
assert.deepEqual(end({...f,rot:135,mountHeight:400}),{x:1000,y:1056,z:450});
console.log('PASS RA80 mesh, ports and mounting');
