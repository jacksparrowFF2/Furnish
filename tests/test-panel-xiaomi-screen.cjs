'use strict';
const assert=require('node:assert/strict');
const P=require('../src/core/product-rules.js'),E=require('../src/core/electrical-core.js'),
 G=require('../src/core/layout-geometry.js'),
 J=require('../src/core/project-core.js'),
 W=require('../src/core/work-state.js'),S=require('../src/core/snapping.js'),
 A=require('../src/io/model-assets.js').local('panel-xiaomi-screen-blender-asset.js');
const base={id:'panel',type:'panel_bull_g12',name:'86面板',cx:0,cy:0,rot:0,w:86,d:10,h:86,color:'#f5f5f2',mountHeight:647};
const previous=P.editPanelVariant(base,'xiaomi-2pro-3-white');
const screen=P.editPanelVariant({...previous,panelActions:[{key:0,gesture:'press',targetId:'lamp',action:'toggle'}],panelLinks:[{targetId:'other',methods:[]}]},'xiaomi-screen-white');
assert.equal(screen.d,12.4);
assert.equal(screen.mountHeight,647);
assert.equal(screen.panelActions,undefined);
assert.equal(screen.panelLinks,undefined);
assert.equal(E.endpointKind(screen),'power');
assert.equal(P.panelSpec(screen).requiresWiring,true);
const map=E.lightingControls({furniture:[screen]},[]);
assert.deepEqual(map.routes,[]);
assert.deepEqual(map.smartPanels,[screen]);
assert.equal(P.editPanelVariant(screen,'socket5-diagonal').d,10);
const near=(a,b)=>assert(Math.abs(a-b)<.025);
assert.equal(A.parts.length,29);
const probe={id:'probe',type:'block',cx:0,cy:0,rot:0,w:100,d:1000,h:86,mountHeight:647};
for(const rot of [0,37,90])for(const flip of [false,true]){
 const f={...screen,rot,flip};
 const solids=G.bodyParts(f),bbox=G.bbox(G.footprints(f).flat());
 assert.equal(solids.length,29);
 assert(solids.every(p=>p.partRole.startsWith('panel-xiaomi-screen-v1:')));
 near(S.directional(f,{furniture:[{...probe,cx:bbox[2]+150}]}).r.distance,100);
 assert(S.directional(f,{furniture:[{...probe,w:1000}]}).r.containedBoundary);
 assert(G.volumeOverlap(f,{...probe,w:1000}));
 assert(!G.volumeOverlap(f,{...probe,w:1000,mountHeight:733}));
 assert(G.volumeOverlap(f,{...probe,w:1000,mountHeight:732.9}));
}
const plan=require('../src/data/plans.js')[0],catalog=require('../src/data/catalog.js');
const storage=W.create({makeId:()=> 'fixture',colorFor:()=> '#fff',materials:catalog.materials});
const current={...storage.fresh(plan),furniture:[screen]};
const payload={planId:plan.id,current,designs:[{name:'中控屏',work:current}],catalog:[]};
assert.deepEqual(J.unpack(J.pack(payload)),payload);
assert.deepEqual(storage.restore(storage.restore(current,plan),plan).furniture,current.furniture);
