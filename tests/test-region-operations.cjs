'use strict';
const assert=require('node:assert/strict'),G=require('../src/core/zone-geometry.js'),C=require('../src/core/floorplan-core.js'),P=require('../src/core/project-core.js');
const d={version:1,id:'custom_regions',name:'折线拆分与合并',source:'dxf',image:'',width:2000,height:1500,scale:2,walls:[{id:'top',a:[0,50],b:[2000,50]},{id:'bottom',a:[0,1450],b:[2000,1450]},{id:'left',a:[50,100],b:[50,1400]},{id:'right',a:[1950,100],b:[1950,1400]}].map(w=>({...w,thickness:200,kind:'b',caps:[0,0]})),openings:[]};
// Auto-detected rooms support naming, editable boundaries and removing designation.
const named=C.setRegionSetting(d,'room1',{name:'客餐厅',use:'living'});
assert.equal(C.build(named).rooms[0].name,'客餐厅');assert.equal(C.build(d).rooms[0].name,'房间 1');
const editable=C.editableRegion(named,'room1','area_editable');
assert.equal(editable.id,'area_editable');assert.equal(C.build(editable.draft).rooms[0].name,'客餐厅');
const editableOutline=structuredClone(editable.draft.zones[0].poly);editableOutline.forEach(p=>{if(p[0]===1900)p[0]=1800;});
const resized=C.editZoneBoundary(editable.draft,editable.id,editableOutline);
assert.equal(C.build(resized).rooms.find(r=>r.remainder).name,'未划分空间');
assert.equal(P.quantities(C.build(resized)).net,P.quantities(C.build(d)).net);
const removed=C.removeRegion(resized,editable.id);assert.equal(removed.zones.length,0);assert.equal(C.build(removed).rooms[0].name,'未划分空间');assert.deepEqual(removed.walls,d.walls);
assert.equal(C.build(C.removeRegion(named,'room1')).rooms[0].use,'unassigned');
assert.throws(()=>C.setRegionSetting(d,'room1',{name:'',use:'living'}));
const savedRegion=P.unpack(P.pack({planId:d.id,current:{furniture:[],rooms:{},architecture:{draft:removed,phase:'survey'},open:{},demolished:[],notes:[],measures:[]},designs:[],catalog:[]}));assert.deepEqual(savedRegion.current.architecture.draft.regionSettings,removed.regionSettings);
const z={id:'area_original',parent:'room1',name:'开放空间',use:'living',poly:[[200,200],[800,200],[800,800],[200,800]]},base=C.addZone(d,z),definition={ids:['area_living','area_dining'],parts:[{name:'客厅',use:'living'},{name:'餐厅',use:'dining'}],line:[[200,500],[350,450],[550,550],[800,500]]};
const original=structuredClone(base),split=C.splitRegion(base,z.id,definition),plan=C.build(split);
assert.deepEqual(base,original);assert.equal(split.zones.length,2);assert.equal(P.quantities(plan).net,P.quantities(C.build(base)).net);assert.deepEqual(plan.walls,C.build(base).walls);
const children=definition.ids.map(id=>plan.rooms.find(r=>r.id===id));assert.ok(Math.abs(children.reduce((n,r)=>n+P.area(r.poly),0)-1.44)<1e-8);assert.ok(G.adjacent(children[0].rings,children[1].rings));assert.ok(C.adjacentRegions(split,'area_living').some(r=>r.id==='area_dining'));
const merged=C.mergeRegions(split,definition.ids,{id:'area_merged',name:'餐厅保留',use:'dining'}),mergedPlan=C.build(merged);assert.equal(merged.zones.length,1);assert.equal(P.area(mergedPlan.rooms.find(r=>r.id==='area_merged').poly),1.44);assert.equal(merged.zones[0].name,'餐厅保留');assert.equal(merged.zones[0].use,'dining');assert.equal(P.quantities(mergedPlan).net,9.36);
const settings=Object.fromEntries(C.build(base).rooms.map(r=>[r.id,{name:r.name,use:r.use||'other',mat:'wood'}])),splitSettings=P.remapRooms(C.build(base).rooms,plan.rooms,settings);assert.equal(splitSettings.area_living.name,'客厅');assert.equal(splitSettings.area_dining.use,'dining');
const mergedSettings=P.remapRooms(plan.rooms,mergedPlan.rooms,splitSettings);assert.equal(mergedSettings.area_merged.name,'餐厅保留');assert.equal(mergedSettings.area_merged.use,'dining');
const work={furniture:[],rooms:mergedSettings,architecture:{draft:merged,phase:'survey'},open:{},demolished:[],notes:[],measures:[]},loaded=P.unpack(P.pack({planId:d.id,current:work,designs:[],catalog:[]}));assert.deepEqual(loaded.current.rooms,mergedSettings);assert.deepEqual(C.build(loaded.current.architecture.draft).rooms,mergedPlan.rooms);
// Physical rooms, straight legacy siblings, and remainders with retained holes.
const roomSplit=C.splitRegion(d,'room1',{...definition,line:[[100,600],[600,700],[1300,400],[1900,600]]});assert.equal(C.build(roomSplit).rooms.length,2);assert.equal(P.quantities(C.build(roomSplit)).net,9.36);
const legacy=C.splitZone(d,{id:'zone_legacy',parent:'room1',axis:0,at:1000,parts:definition.parts}),legacyMerge=C.mergeRegions(legacy,['zone_legacy_0','zone_legacy_1'],{id:'area_legacy_merge',name:'客餐厅',use:'living'});assert.equal(legacyMerge.zoneSplits.length,0);assert.equal(P.quantities(C.build(legacyMerge)).net,9.36);
const island=C.addZone(d,{...z,id:'area_island',poly:[[800,800],[1100,800],[1100,1100],[800,1100]]}),holeSplit=C.splitRegion(island,'room1',{...definition,line:[[100,600],[700,650],[1500,550],[1900,600]]});assert.ok(holeSplit.zones.some(z=>z.rings?.length===2));assert.equal(P.quantities(C.build(holeSplit)).net,9.36);
const holeMerge=C.mergeRegions(holeSplit,definition.ids,{id:'area_hole_merge',name:'剩余开放区',use:'hall'});assert.equal(holeMerge.zones.find(z=>z.id==='area_hole_merge').rings.length,2);assert.equal(P.quantities(C.build(holeMerge)).net,9.36);
const islandPoly=structuredClone(holeMerge.zones.find(z=>z.id==='area_island').poly);islandPoly[1][0]+=50;islandPoly[2][0]+=50;const linkedHole=C.editZoneBoundary(holeMerge,'area_island',islandPoly,{edge:1});assert.equal(P.quantities(C.build(linkedHole)).net,9.36);assert.ok(linkedHole.zones.find(z=>z.id==='area_hole_merge').rings[1].some(p=>p[0]===1150));
const holeNode=C.insertZoneVertex(holeMerge,'area_island',1,.5);assert.equal(holeNode.zones.find(z=>z.id==='area_hole_merge').rings[1].length,5);assert.equal(C.deleteZoneVertex(holeNode,'area_island',2).zones.find(z=>z.id==='area_hole_merge').rings[1].length,4);
const all=C.mergeRegions(holeMerge,['area_hole_merge','area_island'],{id:'area_all',name:'整个开放空间',use:'living'});assert.equal(C.build(all).rooms.length,1);assert.equal(P.quantities(C.build(all)).net,9.36);
const holeSettings=Object.fromEntries(C.build(holeMerge).rooms.map(r=>[r.id,{name:r.name,use:r.use,mat:'wood'}])),holeWork={...work,rooms:holeSettings,architecture:{draft:holeMerge,phase:'survey'}},holeLoaded=P.unpack(P.pack({planId:d.id,current:holeWork,designs:[],catalog:[]}));assert.deepEqual(holeLoaded.current.rooms,holeSettings);assert.deepEqual(C.build(holeLoaded.current.architecture.draft).rooms,C.build(holeMerge).rooms);
assert.throws(()=>C.splitRegion(island,'room1',{...definition,line:[[100,900],[1900,900]]}),/孔洞/);
for(const line of [[[300,500],[800,500]],[[200,500],[100,1500],[800,500]],[[200,500],[600,400],[300,600],[600,600],[300,400],[800,500]],[[200,500],[800,500],[200,500]]])assert.throws(()=>C.splitRegion(base,z.id,{...definition,line}));
const notAdjacent=C.addZone(base,{...z,id:'area_far',poly:[[900,200],[1300,200],[1300,800],[900,800]]});assert.throws(()=>C.mergeRegions(notAdjacent,['area_original','area_far'],{id:'area_bad',name:'错误',use:'other'}),/共用边/);
const pointTouch=C.addZone(base,{...z,id:'area_touch',poly:[[800,800],[1200,800],[1000,1200]]});assert.throws(()=>C.mergeRegions(pointTouch,['area_original','area_touch'],{id:'area_bad',name:'错误',use:'other'}),/共用边/);
assert.throws(()=>C.splitRegion(base,z.id,{...definition,parts:[{name:'',use:'living'},definition.parts[1]]}));assert.deepEqual(base,original);
// A pre-existing interior designation is a hole in the source's usable area.
const rectSplit=C.splitPlanRectangles(island,'area_rect',{room1:{name:'开放空间',use:'unassigned'}});
const rectPlan=C.build(rectSplit.draft),rectSource=C.build(island),rectIds=rectSplit.partitions[0].ids;
assert.equal(rectSplit.rectangles.length,4);
assert.equal(rectPlan.rooms.length,5);
assert.equal(P.quantities(rectPlan).net,P.quantities(rectSource).net);
assert.deepEqual(rectPlan.walls,rectSource.walls);
assert.deepEqual(rectPlan.rooms.find(r=>r.id==='area_island'),rectSource.rooms.find(r=>r.id==='area_island'));
assert.ok(rectIds.every(id=>{
 const room=rectPlan.rooms.find(r=>r.id===id);
 return room.rings.length===1&&room.rings[0].length===4&&room.use==='unassigned'&&room.settingSource==='room1';
}));
const oldRoomSettings={room1:{name:'开放空间',use:'unassigned',mat:'wood'}};
const newRoomSettings=P.remapRooms(rectSource.rooms,rectPlan.rooms,oldRoomSettings);
assert.ok(rectIds.every(id=>newRoomSettings[id].mat==='wood'));
const rectWork={...work,rooms:newRoomSettings,architecture:{draft:rectSplit.draft,phase:'survey'}};
const restored=P.unpack(P.pack({planId:d.id,current:rectWork,designs:[],catalog:[]}));
assert.deepEqual(C.build(restored.current.architecture.draft).rooms,rectPlan.rooms);
const lShape=C.addZone(d,{...z,poly:[[200,200],[800,200],[800,500],[600,500],[600,800],[200,800]]});
const lRects=C.splitPlanRectangles(lShape,'area_l');
assert.deepEqual(lRects.partitions.map(p=>p.room.id).sort(),['area_original','room1']);
assert.equal(lRects.partitions.find(p=>p.room.id===z.id).ids.length,2);
assert.ok(lRects.partitions.find(p=>p.room.id===z.id).ids.every(id=>C.build(lRects.draft).rooms.find(room=>room.id===id).use==='living'));
const noSplit=C.splitPlanRectangles(d,'area_single');
assert.equal(noSplit.rectangles.length,0);
assert.deepEqual(noSplit.draft,d);
const slope=C.splitPlanRectangles(split,'area_sloped');
assert.ok(slope.skipped.some(r=>r.id==='area_living'&&/水平或垂直/.test(r.reason)));
assert.ok(slope.draft.zones.some(z=>z.id==='area_living'));
// A shallow ledge on each axis defeats both unadjusted sweeps.
const ledged=C.addZone(d,{...z,poly:[[200,200],[1200,200],[1200,700],[1204,700],[1204,950],[1200,950],[1200,1200],[700,1200],[700,1204],[450,1204],[450,1200],[200,1200]]});
const ledgedSplit=C.splitPlanRectangles(ledged,'area_ledged');
const mainPartition=ledgedSplit.partitions.find(p=>p.room.id===z.id);
assert.ok(mainPartition.rectangles.length>1);
assert.ok(mainPartition.rectangles.every(([x,y,X,Y])=>(X-x)*(Y-y)>=10000));
assert.equal(ledgedSplit.skipped.length,0);
assert.equal(P.quantities(C.build(ledgedSplit.draft)).net,P.quantities(C.build(ledged)).net);
// A mixed-direction cover joins the main spans that either uniform sweep divides into six.
const offsetRoom=[[0,0],[4000,0],[4000,2000],[5000,2000],[5000,0],[6000,0],[6000,5000],[4000,5000],
 [4000,3000],[2000,3000],[2000,5000],[0,5000],[0,4000],[1000,4000],[1000,3000],[0,3000]];
for(const ring of [offsetRoom,offsetRoom.map(([x,y])=>[y,6000-x])]){
 const rectangles=G.partitionRectangles([ring],10000);
 assert.equal(rectangles.length,5);
 const areas=rectangles.map(([x,y,X,Y])=>(X-x)*(Y-y));
 assert.equal(Math.max(...areas),12e6);
 assert.equal(areas.reduce((total,area)=>total+area,0),Math.abs(G.signed(ring)));
 const pieces=rectangles.map(([x,y,X,Y])=>[[x,y],[X,y],[X,Y],[x,Y]]);
 assert.equal(G.area(G.decompose([ring,...pieces],p=>G.inside(p,ring)!==pieces.some(piece=>G.inside(p,piece)))),0);
}
assert.throws(()=>G.partitionRectangles([[[0,0],[200,0],[200,200],[201,200],[201,202],[0,202]]],10000),/小于/);
console.log('PASS polyline partitions, adjacent merges, chosen names/uses, real area conservation, holes, legacy siblings, invalid cuts/merges and portable projects');
const micro=[[[1000,2521],[3500,2521],[3500,5144.399886],[2750.000095,5252.400307],[2250.000231,5324.400578],[2250.000219,5324.400576],[1874.999701,5270.400304],[1000,5144.399886]]];const outline=G.outline(G.decompose(micro,p=>G.inside(p,micro[0])));assert.doesNotThrow(()=>G.validatePolygon(outline.rings[0]));assert.ok(Math.abs(G.area(outline.polys)-Math.abs(G.signed(outline.poly)))<.01);
