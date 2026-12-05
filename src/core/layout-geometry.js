/* Browser / Node module with explicit inputs and no app state or DOM.
 * Coordinates and lengths use mm; area() returns m² and perim() returns m. */
(function(root){
'use strict';
const drawerContents=()=>root.FurnishDrawerContents||(typeof require==='function'?require('./drawer-contents.js'):null);
const area = poly => Math.abs(poly.reduce((a,p,i) => { const q = poly[(i+1)%poly.length]; return a + p[0]*q[1] - q[0]*p[1]; }, 0)) / 2 / 1e6;
const perim = poly => poly.reduce((a,p,i) => { const q = poly[(i+1)%poly.length]; return a + Math.hypot(q[0]-p[0], q[1]-p[1]); }, 0) / 1000;
const bbox = poly => { const xs = poly.map(p=>p[0]), ys = poly.map(p=>p[1]); return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]; };
function localOutline(f,context){return (root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null)).planOutline(f,undefined,context);}
function aabb(f){ if(f.kitchen&&(f.kitchen.laundry?.worktop||Object.keys(f.kitchen.laundry?.assembly||f.kitchen.assembly||{}).some(k=>/^cabinet[0-9]+$/.test(k))||(root.FurnishKitchen||require('./kitchen-core.js')).hasSideClosures(f))||localOutline(f)){const [x0,y0,x1,y1]=bbox(footprints(f).flat());return {hw:Math.max(f.cx-x0,x1-f.cx),hh:Math.max(f.cy-y0,y1-f.cy)};}const a = f.rot*Math.PI/180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return {hw:f.w/2*c + f.d/2*s, hh:f.w/2*s + f.d/2*c}; }
const inPoly = (x, y, poly) => { let c = false;
  for (let i = 0, j = poly.length-1; i < poly.length; j = i++){ const [xi,yi] = poly[i], [xj,yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj-xi)*(y-yi)/(yj-yi) + xi) c = !c; }
  return c; };
function corners(f){
  const a = f.rot*Math.PI/180, c = Math.cos(a), s = Math.sin(a), hw = f.w/2, hd = f.d/2;
  return [[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(([x,y]) => [f.cx + x*c - y*s, f.cy + x*s + y*c]);
}
// 分离轴定理判断两个旋转矩形是否重叠；重叠不足 5mm（刚好贴边）不算
function obbOverlap(a, b){
  if(a.kitchen||b.kitchen||localOutline(a)||localOutline(b))return footprints(a).some(A=>footprints(b).some(B=>polygonOverlap(A,B)));
  const A = corners(a), B = corners(b);
  for (const P of [A, B]) for (let i = 0; i < 2; i++){
    const nx = P[i+1][1] - P[i][1], ny = P[i][0] - P[i+1][0], L = Math.hypot(nx, ny) || 1;
    const pa = A.map(p => (p[0]*nx + p[1]*ny)/L), pb = B.map(p => (p[0]*nx + p[1]*ny)/L);
    if (Math.max(...pa) <= Math.min(...pb) + 5 || Math.max(...pb) <= Math.min(...pa) + 5) return false;
  }
  return true;
}
function footprints(f,context){if(context?.furniture)f=drawerContents()?.pose(f,context.furniture,context.plan)||f;if(context&&typeof context==='object'&&(root.FurnishProducts||require('./product-rules.js')).definition(f)?.telescopic&&!f.obj){const parts=bodyParts(f,context.plan,context.furniture),motion=root.FurnishCabinetMotion||require('./cabinet-motion.js');return [motion.section({vertices:parts.flatMap(p=>p.vertices)},null)];}const K=root.FurnishKitchen||(typeof require==='function'?require('./kitchen-core.js'):null);if(f.kitchen)return K.footprints(f);const outline=localOutline(f);if(!outline)return [corners(f)];const a=(f.rot||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return [outline.map(([x,y])=>{x*=f.flip?-1:1;return [f.cx+x*c-y*s,f.cy+x*s+y*c];})];}
// Union the chosen rooms, then subtract the union of floor-standing envelopes.
// Uses the saved room boundaries (including holes), independent of layer visibility.
function regionAreas(rooms,furniture=[]){
  const Z=root.FurnishZoneGeometry||require('./zone-geometry.js'),D=root.FurnishDesign||require('./design-core.js'),P=root.FurnishProducts||require('./product-rules.js');
  const regions=rooms.map(r=>r.rings?Z.ringPath(r.rings):r.poly),inRooms=p=>regions.some(r=>Z.inside(p,r));
  if(!regions.length)return {empty:0,occupied:0,free:0,pending:[]};
  const empty=Z.area(Z.decompose(regions,inRooms))/1e6,obstacles=[],pending=[];
  for(const f of furniture){
    const polys=footprints(f),touches=()=>Z.area(Z.decompose([...regions,...polys],p=>inRooms(p)&&polys.some(q=>Z.inside(p,q))))>1e-6;
    const standing=P.floorStanding(f,D.furnitureVerticalBounds(f));
    if(standing===null){if(touches())pending.push(f.id);continue;}
    if(standing)obstacles.push(...polys);
  }
  const occupied=obstacles.length?Z.area(Z.decompose([...regions,...obstacles],p=>inRooms(p)&&obstacles.some(q=>Z.inside(p,q))))/1e6:0;
  return {empty,occupied,free:Math.max(0,empty-occupied),pending};
}
function polygonOverlap(A,B,tolerance=5){if(A.length<3||B.length<3)return false;for(const P of [A,B])for(let i=0;i<P.length;i++){const q=P[(i+1)%P.length],nx=q[1]-P[i][1],ny=P[i][0]-q[0],L=Math.hypot(nx,ny)||1,pa=A.map(p=>(p[0]*nx+p[1]*ny)/L),pb=B.map(p=>(p[0]*nx+p[1]*ny)/L);if(Math.max(...pa)<=Math.min(...pb)+tolerance||Math.max(...pb)<=Math.min(...pa)+tolerance)return false;}return true;}
const groundedPartsCache=new WeakMap();
function bodyParts(f,plan,furniture){
  const posed=furniture?drawerContents()?.pose(f,furniture,plan)||f:f;
  const parts=relativeBodyParts(posed,furniture,plan);if(!plan)return parts;
  const base=(root.FurnishProducts||require('./product-rules.js')).floorBase(plan,f,furniture);
  // Relative production arrays are immutable cached records. Resolve the datum
  // every time, and reuse the shifted records only at the same known elevation.
  const old=groundedPartsCache.get(parts);if(old&&old.known===base.known&&old.z===base.z)return old.parts;
  const shifted=parts.map(p=>({...p,...(p.vertices&&base.known?{vertices:p.vertices.map(v=>[v[0],v[1]+base.z,v[2]])}:{}),vertical:p.vertical&&base.known?{...p.vertical,bottom:p.vertical.bottom+base.z,top:p.vertical.top+base.z}:null}));
  groundedPartsCache.set(parts,{known:base.known,z:base.z,parts:shifted});return shifted;
}
function relativeBodyParts(f,furniture,plan){
  if(f.pose3D){const R=root.FurnishProductPose||require('./product-pose.js');return R.parts(f,relativeBodyParts(R.source(f),furniture,plan));}
  const D=root.FurnishDesign||(typeof require==='function'?require('./design-core.js'):null),K=root.FurnishKitchen||(typeof require==='function'?require('./kitchen-core.js'):null),P=root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null);
  const M=root.FurnishCabinetMotion||(typeof require==='function'?require('./cabinet-motion.js'):null);
  if(M.supportsSolids(f)){
    const parts=M.solidParts(f,{furniture:furniture||[],plan});
    const sink=K.assemblyConfig(f).sink?.sinkDrain&&K.laundryParts(f).find(p=>p.key==='sink')?.furniture;
    return sink?[...parts,...sinkDrainParts(sink,true)]:parts;
  }
  if(P.sinkDrainPlacement(f)){
    const source=P.elevationSource(f),range=P.vertical({...source,sinkDrain:undefined});
    return P.elevatedParts(f,[...footprints(source).map(p=>({p,vertical:range})),...sinkDrainParts(source)]);
  }
  if(f.kitchen)return K.bodyParts(f);
  const panels=P.pipeBoxPanels(f);
  if(panels){const a=(f.rot||0)*Math.PI/180;return panels.map(b=>{const x=b.x*(f.flip?-1:1);return {p:corners({...f,w:b.w,d:b.d,cx:f.cx+x*Math.cos(a)-b.z*Math.sin(a),cy:f.cy+x*Math.sin(a)+b.z*Math.cos(a)}),vertical:{bottom:b.bottom,top:b.bottom+b.h,source:'model'}};});}
  const hood=P.hoodInstallation(f);
  if(hood){
    // The chimney shares the cabinet's height; the wider main body sits below it.
    // Reuse production dimensions rather than extending the main body's box upward.
    const bottom=P.value(f,'mountHeight'),a=(f.rot||0)*Math.PI/180;
    return [{w:f.w,d:f.d,offset:0,bottom,top:bottom+hood.bodyHeight},{w:hood.coverWidth,d:hood.coverDepth,offset:hood.coverOffset,bottom:bottom+hood.bodyHeight,top:bottom+P.height(f)}].map(part=>({p:corners({...f,w:part.w,d:part.d,cx:f.cx-Math.sin(a)*part.offset,cy:f.cy+Math.cos(a)*part.offset}),vertical:{bottom:part.bottom,top:part.top,source:'model'}}));
  }
  return footprints(f).map(p=>({p,vertical:D?.furnitureVerticalBounds(f)}));
}
let drainMeshBounds;
function sinkDrainParts(f,customInset=false){
  const P=root.FurnishProducts||require('./product-rules.js'),K=root.FurnishKitchen||require('./kitchen-core.js');
  const drain=P.sinkDrainPlacement(f,customInset);
  if(!drain)return [];
  const toWorld=(x,z)=>K.world(f,drain.x+x,drain.z+z);
  if(!drainMeshBounds){
    const asset=root.FurnishArrowAE59120BlenderAsset||require('../../projects/1601/assets/runtime/arrow-ae59120-2-blender-asset.js');
    // Use production mesh bands so the empty space between the curved hose
    // and the trap is not filled by a single full-assembly collision box.
    drainMeshBounds=asset.parts.flatMap(({name,positions})=>{
      const bands=new Map();
      for(let i=0;i<positions.length;i+=9){
        const x=[positions[i],positions[i+3],positions[i+6]],y=[positions[i+1],positions[i+4],positions[i+7]],z=[positions[i+2],positions[i+5],positions[i+8]];
        const low=Math.min(...y)*1000,high=Math.max(...y)*1000;
        for(let band=Math.floor(low/30);band<=Math.floor(high/30);band++){
          const box=bands.get(band)||[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
          box[0]=Math.min(box[0],Math.min(...x)*1000);box[3]=Math.max(box[3],Math.max(...x)*1000);
          box[1]=Math.min(box[1],Math.max(low,band*30));box[4]=Math.max(box[4],Math.min(high,(band+1)*30));
          box[2]=Math.min(box[2],Math.min(...z)*1000);box[5]=Math.max(box[5],Math.max(...z)*1000);
          bands.set(band,box);
        }
      }
      return [...bands.values()].filter(b=>b[1]<b[4]).map(box=>({name,box}));
    });
  }
  const y=drain.reference+drain.seat-P.sinkDrainModel.seat;
  const part=(name,x0,y0,z0,x1,y1,z1)=>({p:[[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>toWorld(x,z)),vertical:{bottom:y0,top:y1,source:'production-drain'},sinkDrainPart:name});
  const out=drainMeshBounds.filter(p=>drain.flange||!P.sinkDrainModel.faceParts.includes(p.name)).map(({name,box:[x0,y0,z0,x1,y1,z1]})=>part(name,x0,y+y0,z0,x1,y+y1,z1));
  const r=drain.opening*.45;
  if(drain.stub&&r>0){
    const stub=part('alignment-stub',-r,drain.reference+drain.seat,-r,r,drain.reference+drain.level,r);
    stub.p=Array.from({length:24},(_,i)=>toWorld(r*Math.cos(i*Math.PI/12),r*Math.sin(i*Math.PI/12)));
    out.push(stub);
  }
  return out;
}
const solidBoundsCache=new WeakMap();
function boundedBodies(f,plan,furniture){
  const parts=bodyParts(f,plan,furniture);
  let bounded=solidBoundsCache.get(parts);
  if(!bounded){
    const M=root.FurnishCabinetMotion||require('./cabinet-motion.js');
    bounded=parts.map(part=>({part,box:bbox(part.p||M.section(part,null))}));
    solidBoundsCache.set(parts,bounded);
  }
  return bounded;
}
function volumeOverlap(a,b,plan,furniture){
  return boundedBodiesOverlap(a,b,boundedBodies(a,plan,furniture),boundedBodies(b,plan,furniture));
}
function partsOverlap(a,b){
  return boundedBodiesOverlap(null,null,[{part:a,box:bbox(a.p)}],[{part:b,box:bbox(b.p)}]);
}
function boundedBodiesOverlap(a,b,left,right){
  const M=root.FurnishCabinetMotion||require('./cabinet-motion.js');
  // Height clipping can only shrink the full projection.
  return left.some(({part:A,box:X})=>right.some(({part:B,box:Y})=>
    X[2]>Y[0]&&Y[2]>X[0]&&X[3]>Y[1]&&Y[3]>X[1]&&verticalOverlap(a,b,[A.vertical,B.vertical])&&
    polygonOverlap(M.section(A,B.vertical),M.section(B,A.vertical),A.actualBoard||B.actualBoard?1e-6:5)));
}
// 不参与碰撞检查：地毯、墙挂 / 吊装、台面上的设备、绿植（枝叶可伸到家具上方）；椅子推进桌下也属正常
const NOCOLLIDE = new Set(['rug','pendant','acwall','wallart','mirror','tv','stove','ksink','plant']);
const SEATS = new Set(['chair','barstool','officechair','armchair']), TABLES = new Set(['table','roundtable','desk','island']);
// Shared with project review: seats may be tucked under a tabletop.
  const tuckedSeatUnder = (a,b) => SEATS.has(a.type)&&(TABLES.has(b.type)||(root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null)).family(b,'folding-table'));
  const tuckedSeatPair = (a,b) => tuckedSeatUnder(a,b)||tuckedSeatUnder(b,a);
// Unknown heights stay conservative. Both the canvas and project review use
// this rule so stacked appliances do not produce contradictory findings.
function verticalOverlap(a,b,ranges){
  const D=root.FurnishDesign||(typeof require==='function'?require('./design-core.js'):null);
  const [A,B]=ranges||[D?.furnitureVerticalBounds(a),D?.furnitureVerticalBounds(b)];
  return !(A&&B&&Math.min(A.top,B.top)-Math.max(A.bottom,B.bottom)<=1e-6);
}
const solidForCollision=f=>!NOCOLLIDE.has(f.type)&&!(root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null))?.softCoveringOnly(f)&&!(root.FurnishProducts||(typeof require==='function'?require('./product-rules.js'):null))?.definition(f)?.embedded;
function collisions(furniture,plan,focusId){
  const P=root.FurnishProducts||require('./product-rules.js');
  const L = furniture.filter(f=>solidForCollision(f)||P.sinkDrainPlacement(f)), out = [];
  const focus=focusId===undefined?-1:L.findIndex(f=>f.id===focusId);
  if(focusId!==undefined&&focus<0)return out;
  const D=root.FurnishDesign||(typeof require==='function'?require('./design-core.js'):null);
  const C=root.FurnishCabinet||(typeof require==='function'?require('./cabinet-core.js'):null);
  const M=root.FurnishCabinetMotion||require('./cabinet-motion.js');
  const box = L.map(f=>{if(!P.definition(f)?.telescopic&&!f.sinkDrain)return aabb(f);const [x0,y0,x1,y1]=bbox((f.sinkDrain?bodyParts(f,plan,furniture).filter(p=>p.sinkDrainPart).map(p=>p.p):footprints(f,{plan,furniture})).flat());return {hw:Math.max(f.cx-x0,x1-f.cx),hh:Math.max(f.cy-y0,y1-f.cy)};});
  const vertical=[],bases=[],solids=[];
  const range=i=>Object.hasOwn(vertical,i)?vertical[i]:(vertical[i]=D?.furnitureVerticalBounds(L[i],plan,furniture));
  const base=i=>bases[i]??=P.floorBase(plan,L[i],furniture);
  // All pairs in this synchronous scan read the same poses and scene.
  const solid=i=>solids[i]??=boundedBodies(L[i],plan,furniture).filter(({part})=>!L[i].sinkDrain||part.sinkDrainPart);
  const openHood=f=>P.definition(f)?.hoodMotion&&P.value(f,'hoodPanelOpen');
  const fitsBay=(a,b)=>(!P.definition(a)?.fridgeMotion&&!P.definition(b)?.fridgeMotion&&(C.fridgeFitsBay(a,b)||C.fridgeFitsBay(b,a)))||C.hoodBayFit(a,b)?.fits||C.hoodBayFit(b,a)?.fits;
  // Keep the original pair orientation and ordering for focused results.
  const count=focus<0?L.length:focus+1;
  for (let i = 0; i < count; i++){
    const first=i<focus?focus:i+1,end=i<focus?focus+1:L.length;
    for (let j = first; j < end; j++){
      const a = L[i], b = L[j];
      if (Math.abs(a.cx-b.cx) >= box[i].hw+box[j].hw || Math.abs(a.cy-b.cy) >= box[i].hh+box[j].hh) continue;   // 外包盒快速排除
      if (tuckedSeatPair(a,b)) continue;
      if(!verticalOverlap(a,b,[range(i),range(j)]))continue;
      if(C&&!openHood(a)&&!openHood(b)&&fitsBay(a,b)&&(!plan||base(i).known&&base(j).known&&Math.abs(base(i).z-base(j).z)<1e-6))continue;
      if (a.sinkDrain||b.sinkDrain||M.supportsSolids(a)||M.supportsSolids(b)||P.family(a,'pipe-box')||P.family(b,'pipe-box')?boundedBodiesOverlap(a,b,solid(i),solid(j)):obbOverlap(a,b)) out.push([a.id, b.id]);
    }
  }
  return out;
}
const groupBox = items => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  items.forEach(f => { if(localOutline(f)){const b=bbox(footprints(f).flat());x0=Math.min(x0,b[0]);y0=Math.min(y0,b[1]);x1=Math.max(x1,b[2]);y1=Math.max(y1,b[3]);return;}const {hw, hh} = aabb(f); x0 = Math.min(x0, f.cx-hw); y0 = Math.min(y0, f.cy-hh); x1 = Math.max(x1, f.cx+hw); y1 = Math.max(y1, f.cy+hh); });
  return [x0, y0, x1, y1]; };


const doorHingeAngle=d=>d.hingeAngle??d.hingeAngles?.[0]??(root.FurnishDraft||(typeof require==='function'?require('./floorplan-core.js'):null)).doorHingeRules.default;
function doorOpenVector(d){const angle=doorHingeAngle(d);if(angle===90)return [...d.o];if(angle===180)return d.c.map(v=>-v);const a=angle*Math.PI/180;return d.c.map((v,i)=>v*Math.cos(a)+d.o[i]*Math.sin(a));}
function doorLeaves(d){
  if(d.doorType!=='double')return [d];
  return [{...d,len:d.len/2,hingeAngle:d.hingeAngles?.[0]??doorHingeAngle({...d,hingeAngles:undefined})},{...d,h:d.h.map((v,i)=>v+d.c[i]*d.len),c:d.c.map(v=>-v),len:d.len/2,hingeAngle:d.hingeAngles?.[1]??doorHingeAngle({...d,hingeAngles:undefined})}];
}
function doorSwingPolygons(d){
  return doorLeaves(d).map(leaf=>{const points=[leaf.h],angle=doorHingeAngle(leaf),steps=Math.max(1,Math.ceil(angle/4.5));for(let i=0;i<=steps;i++){const a=i/steps*angle*Math.PI/180;points.push(leaf.h.map((v,k)=>v+leaf.len*(leaf.c[k]*Math.cos(a)+leaf.o[k]*Math.sin(a))));}return points;});
}
// Use the original wall face for legacy overrides that only reversed o.
function doorOverride(d,value){
  const base=d._base||d,next={...d,...base,...value};
  // Dimension-only plans also accept rectangular openings without swing vectors.
  for(const key of ['h','c','o'])if(Array.isArray(next[key]))next[key]=[...next[key]];
  next.hingeAngles=value?.hingeAngles??base.hingeAngles;if(next.hingeAngles)next.hingeAngles=[...next.hingeAngles];else if(!Object.hasOwn(d,'hingeAngles'))delete next.hingeAngles;
  const hasVectors=door=>['h','c','o'].every(key=>Array.isArray(door[key])&&door[key].length===2&&door[key].every(Number.isFinite));
  if(!hasVectors(base)||!hasVectors(next))return next;
  const normal=Math.abs(next.c[0])>.5?1:0,flipped=next.o[0]*base.o[0]+next.o[1]*base.o[1]<0;
  next.h[normal]=flipped?d.rect[normal]+d.rect[normal+2]-base.h[normal]:base.h[normal];
  next.doorType=value?.doorType??base.doorType;
  return next;
}
// Local Z puts the closed leaf inside the wall, flush with the hinge face.
// At the closed angle, THREE's local Z maps to [-c.y, c.x] in plan coordinates.
function doorLeafOffset(d, thickness=40){
  const normal=[-d.c[1],d.c[0]],center=[(d.rect[0]+d.rect[2])/2,(d.rect[1]+d.rect[3])/2];
  const inward=(center[0]-d.h[0])*normal[0]+(center[1]-d.h[1])*normal[1];
  return Math.sign(inward)*thickness/2;
}
  const api={localOutline,regionAreas,solidForCollision,area,perim,bbox,aabb,inPoly,corners,footprints,bodyParts,sinkDrainParts,partsOverlap,volumeOverlap,polygonOverlap,obbOverlap,groupBox,collisions,verticalOverlap,tuckedSeatUnder,tuckedSeatPair,doorHingeAngle,doorOpenVector,doorLeaves,doorSwingPolygons,doorOverride,doorLeafOffset};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.FurnishGeometry=api;
})(typeof globalThis!=='undefined'?globalThis:this);
