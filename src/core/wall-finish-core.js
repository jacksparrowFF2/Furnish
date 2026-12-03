/* Wall finishes in absolute mm. Survey geometry is never edited by this module. */
(function(root){
'use strict';
const clone=v=>JSON.parse(JSON.stringify(v)),EPS=1e-6,finite=v=>typeof v==='number'&&Number.isFinite(v);
const zones=()=>root.FurnishZoneGeometry||(typeof require==='function'?require('./zone-geometry.js'):null);
const draft=()=>root.FurnishDraft||(typeof require==='function'?require('./floorplan-core.js'):null);
const rectPoly=r=>[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]];
const rules=Object.freeze({min:0,max:200}); // Input limits, not installation recommendations.
let lastDerivation=null;
function validate(input){
 if(input===undefined)return;
 if(!input||input.version!==1||Object.keys(input).some(k=>!['version','surfaces'].includes(k))||!Array.isArray(input.surfaces)||input.surfaces.length>500)throw Error('墙面饰面数据无效');
 const seen=[];
 for(const s of input.surfaces){
  if(!s||Object.keys(s).some(k=>!['wallId','side','range','cross','tileThickness','bondThickness'].includes(k))||s.cross!==undefined&&s.cross!==true||typeof s.wallId!=='string'||!s.wallId||s.wallId.length>200||![-1,1].includes(s.side)||!Array.isArray(s.range)||s.range.length!==2||!s.range.every(finite)||s.range[0]<0||s.range[1]>1||s.range[1]-s.range[0]<EPS)throw Error('饰面须绑定有效墙侧及沿墙范围');
  for(const k of ['tileThickness','bondThickness'])if(s[k]!==undefined&&(!finite(s[k])||s[k]<rules.min||s[k]>rules.max))throw Error('瓷砖／粘结层厚度须为 0–200 mm；未知请留空');
  if(seen.some(v=>v.wallId===s.wallId&&v.side===s.side&&!!v.cross===!!s.cross&&Math.min(v.range[1],s.range[1])-Math.max(v.range[0],s.range[0])>EPS))throw Error('同一墙侧的饰面范围不能重叠');
  seen.push(s);
 }
 return input;
}
function sources(plan){
 const d=plan.customDraft;
 if(d)return d.walls.map(w=>({id:w.id,axis:w.a[1]===w.b[1]?0:1,rect:draft().wallRect(w,d.scale,d.walls),indices:(plan.wallRefs||[]).flatMap((id,i)=>id===w.id?[i]:[])}));
 return (plan.walls||[]).map((rect,i)=>({id:plan.finishWallIds?.[i]||'builtin_'+i,rect,indices:[i]}));
}
function faces(plan){
 const out=[],Z=zones(),rooms=plan.physicalRooms||plan.rooms||[];
 for(const source of sources(plan)){
  const r=source.rect,along=source.axis??(r[2]-r[0]>=r[3]-r[1]?0:1),normal=1-along;
  // Imported drawings may split a wall at both window/door ends, leaving an
  // opening-only host with no plain wall segment. Its sill and head still exist.
  if(!source.indices.length&&![...(plan.wins||[]),...(plan.doors||[]),...(plan.slides||[])].some(o=>Math.abs(o.rect[normal]-r[normal])<EPS&&Math.abs(o.rect[normal+2]-r[normal+2])<EPS&&Math.min(o.rect[along+2],r[along+2])-Math.max(o.rect[along],r[along])>EPS))continue;
  for(const axis of [along,1-along]){
  const normal=1-axis,length=r[axis+2]-r[axis],cross=axis!==along;
  for(const side of [-1,1]){
   const position=r[normal+(side===1?2:0)];
   for(const room of rooms.filter(v=>v.counted!==false)){
    const intervals=[];
    for(const ring of room.rings||[room.poly])for(let i=0;i<ring.length;i++){
     const a=ring[i],b=ring[(i+1)%ring.length];if(Math.abs(a[normal]-position)>EPS||Math.abs(b[normal]-position)>EPS)continue;
     const lo=Math.max(r[axis],Math.min(a[axis],b[axis])),hi=Math.min(r[axis+2],Math.max(a[axis],b[axis]));if(hi-lo<=EPS)continue;
     const probe=[0,0];probe[axis]=(lo+hi)/2;probe[normal]=position+side*.01;
     if(!Z.inside(probe,room.poly))continue;intervals.push([lo,hi]);
    }
    intervals.sort((a,b)=>a[0]-b[0]);const merged=[];
    for(const span of intervals){const prev=merged.at(-1);if(prev&&span[0]<=prev[1]+EPS)prev[1]=Math.max(prev[1],span[1]);else merged.push([...span]);}
    for(const [lo,hi] of merged){const range=[(lo-r[axis])/length,(hi-r[axis])/length];out.push({wallId:source.id,side,range,...(cross?{cross:true}:{}),axis,normal,position,lo,hi,roomId:room.id,roomName:room.name,source});}
   }
  }
  }
 }
 return out;
}
const same=(a,b)=>a.wallId===b.wallId&&a.side===b.side&&!!a.cross===!!b.cross&&a.range.every((v,i)=>Math.abs(v-b.range[i])<EPS);
function edit(work,face,values){
 const next=clone(work);
 if(values!==null){
  validate({version:1,surfaces:[{wallId:face.wallId,side:face.side,range:face.range,...(face.cross?{cross:true}:{}),...values}]});
  const previous=next.wallFinishes?.surfaces.find(s=>same(s,face));
  if(previous&&previous.tileThickness===values.tileThickness&&previous.bondThickness===values.bondThickness)return next;
 }
 const surfaces=(next.wallFinishes?.surfaces||[]).flatMap(s=>{
  if(s.wallId!==face.wallId||s.side!==face.side||!!s.cross!==!!face.cross||Math.min(s.range[1],face.range[1])-Math.max(s.range[0],face.range[0])<=EPS)return [s];
  return [s.range[0]<face.range[0]-EPS?{...s,range:[s.range[0],face.range[0]]}:null,s.range[1]>face.range[1]+EPS?{...s,range:[face.range[1],s.range[1]]}:null].filter(Boolean);
 });
 if(values!==null)surfaces.push({wallId:face.wallId,side:face.side,range:[...face.range],...(face.cross?{cross:true}:{}),...values});
 if(surfaces.length)next.wallFinishes={version:1,surfaces};else delete next.wallFinishes;
 validate(next.wallFinishes);return next;
}
// Patch only named layers, preserving other saved layers at every range split.
function editFields(work,face,patch){
 if(!patch||Object.keys(patch).some(k=>!['tileThickness','bondThickness'].includes(k)))throw Error('墙面层厚字段无效');
 const records=(work.wallFinishes?.surfaces||[]).filter(s=>s.wallId===face.wallId&&s.side===face.side&&!!s.cross===!!face.cross&&s.range[1]>face.range[0]&&s.range[0]<face.range[1]),cuts=[...new Set([face.range[0],face.range[1],...records.flatMap(s=>s.range).filter(v=>v>face.range[0]&&v<face.range[1])])].sort((a,b)=>a-b);let next=work;
 for(let i=1;i<cuts.length;i++){const middle=(cuts[i-1]+cuts[i])/2,previous=records.find(s=>s.range[0]<=middle&&s.range[1]>=middle),values={};for(const k of ['tileThickness','bondThickness']){const v=Object.hasOwn(patch,k)?patch[k]:previous?.[k];if(v!==null&&v!==undefined)values[k]=v;}next=edit(next,{...face,range:[cuts[i-1],cuts[i]]},values);}
 return next;
}
function vertical(w,plan){return w[5]?.vertical||{bottom:0,top:w[4]==='low'?Math.min(1000,plan.ceilingHeight??2800):plan.ceilingHeight??2800};}
// Both thickness solids and tile elevations use these same opening heights.
function faceSections(plan,f,height=plan.rooms.find(r=>r.id===f.roomId)?.ceilingHeight??plan.ceilingHeight??2800){
 const out=[],r=f.source.rect,add=(segment,bottom,top)=>{if(top>bottom)out.push({segment,bottom,top});};
 for(const i of f.source.indices){const w=plan.walls[i];if(w)add(w,0,w[4]==='low'?Math.min(1000,height):height);}
 for(const [kind,list] of [['door',plan.doors||[]],['slide',plan.slides||[]],['window',plan.wins||[]]])for(const o of list){
  const q=o.rect;if(Math.abs(q[f.normal]-r[f.normal])>EPS||Math.abs(q[f.normal+2]-r[f.normal+2])>EPS)continue;
  if(kind==='window')add(q,0,Math.min(height,(o.sill??.9)*1000));
  const head=kind==='door'?2100:kind==='slide'?(o.v?2400:2100):(o.head??2.4)*1000;add(q,Math.min(height,head),height);
 }
 return out;
}
// Adjacent finish layers meet on the corner bisector, rather than exposing bond.
// Tile layers of equal thickness make a 45 degree joint even when bond differs.
function joined(input){
 const at=(s,n)=>s.rect[n+(s.side===1?0:2)],bounds=p=>[Math.min(...p.map(v=>v[0])),Math.min(...p.map(v=>v[1])),Math.max(...p.map(v=>v[0])),Math.max(...p.map(v=>v[1]))];
 const adjacent=(s,t,end)=>t!==s&&t.roomId===s.roomId&&t.normal!==s.normal&&Math.abs(at(t,t.normal)-end)<EPS&&[t.rect[s.normal],t.rect[s.normal+2]].some(v=>Math.abs(v-at(s,s.normal))<EPS);
 const out=[];
 for(const s of input){const axis=1-s.normal,neighbors=input.filter(t=>[s.rect[axis],s.rect[axis+2]].some(end=>adjacent(s,t,end))),cuts=[...new Set([s.bottom,s.top,...neighbors.flatMap(t=>[t.bottom,t.top]).filter(z=>z>s.bottom&&z<s.top)])].sort((a,b)=>a-b);
  for(let i=1;i<cuts.length;i++){
   const bottom=cuts[i-1],top=cuts[i],mid=(bottom+top)/2,ends=[s.rect[axis],s.rect[axis+2]].map(end=>neighbors.find(t=>adjacent(s,t,end)&&t.bottom<mid&&t.top>mid));
   const polygon=(inner,outer,part)=>{
    const point=(end,depth,neighbor)=>{const p=[0,0];p[s.normal]=at(s,s.normal)+s.side*depth;p[axis]=end+(neighbor?neighbor.side*(part==='tile'?(depth===inner?neighbor.bondThickness:neighbor.bondThickness+neighbor.tileThickness):depth===inner?0:neighbor.bondThickness):0);return p;};
    return [point(s.rect[axis],inner,ends[0]),point(s.rect[axis+2],inner,ends[1]),point(s.rect[axis+2],outer,ends[1]),point(s.rect[axis],outer,ends[0])];
   };
   const layers={bond:polygon(0,s.bondThickness,'bond'),tile:polygon(s.bondThickness,s.bondThickness+s.tileThickness,'tile')},poly=[layers.bond[0],layers.bond[1],layers.tile[2],layers.tile[3]];
   // Excessive thickness must not create inverted strips on a tiny return.
   const valid=Object.values(layers).every(p=>p[1][axis]>=p[0][axis]-EPS&&p[2][axis]>=p[3][axis]-EPS);
   out.push(valid?{...s,...(s.partId?{partId:s.partId+'/joined-band-'+(i-1)}:{}),rawRect:[...s.rect],rect:bounds(poly),poly,layers,bottom,top}:{...s,...(s.partId?{partId:s.partId+'/joined-band-'+(i-1)}:{}),bottom,top});
  }
 }
 return out;
}
function snapFaces(plan,vertical){
 return (plan.wallFinish?.solids||[]).filter(s=>!vertical||Math.min(vertical.top,s.top)-Math.max(vertical.bottom,s.bottom)>EPS).map(s=>{const n=s.normal,axis=1-n,poly=s.layers?.tile,position=s.rect[n+(s.side===1?2:0)],a=poly?poly[2]:[s.rect[0],s.rect[1]],b=poly?poly[3]:[s.rect[2],s.rect[3]],lo=Math.min(a[axis],b[axis]),hi=Math.max(a[axis],b[axis]);return {normal:n,side:s.side,position,lo,hi};}).filter(f=>f.hi-f.lo>EPS);
}
function tileSections(plan,face){
 return (plan.wallFinish?.solids||[]).filter(s=>s.layers&&s.wallId===face.wallId&&s.side===face.side&&s.normal===face.normal&&s.rawRect[face.axis+2]>face.lo+EPS&&s.rawRect[face.axis]<face.hi-EPS).map(s=>{const p=s.layers.tile,segment=[...face.source.rect];segment[face.axis]=Math.abs(Math.max(face.lo,s.rawRect[face.axis])-s.rawRect[face.axis])<EPS?Math.min(p[2][face.axis],p[3][face.axis]):face.lo;segment[face.axis+2]=Math.abs(Math.min(face.hi,s.rawRect[face.axis+2])-s.rawRect[face.axis+2])<EPS?Math.max(p[2][face.axis],p[3][face.axis]):face.hi;return {segment,bottom:s.bottom,top:s.top};});
}
function serviceOpeningItems(furniture){
 const R=root.FurnishProducts||require('./product-rules.js');
 return (furniture||[]).filter(f=>f&&!f.obj&&R.definition(f)?.wallFinishOpening==='rectangle');
}
// Only these furniture records affect wall-finish derivation. A linked
// opening takes its finished-floor datum from its host, including nested links.
function serviceOpeningInputs(work){
 if(!has(work)&&!work.wallTiling)return [];
 const R=root.FurnishProducts||require('./product-rules.js');
 return serviceOpeningItems(work.furniture).map(item=>{
  const chain=new Set(),inputs=[];
  for(let f=item;f&&!chain.has(f.id);f=work.furnitureDatum===R.furnitureDatum.default?R.floorHost(f,work.furniture):null){
   chain.add(f.id);inputs.push(R.planFurnitureInput(f));
  }
  return inputs;
 });
}
// A rectangular un-tiled service zone; the structural wall is never cut.
function serviceOpenings(plan,work){
 const R=root.FurnishProducts||require('./product-rules.js'),items=serviceOpeningItems(work.furniture).filter(f=>!R.modelError(f));
 if(!items.length)return [];
 const floorPlan=plan.floorFinish?plan:(root.FurnishFloorFinish||require('./floor-finish-core.js')).derive({...plan,furnitureDatum:work.furnitureDatum,furniture:work.furniture},work),G=root.FurnishGeometry||require('./layout-geometry.js');
 return items.flatMap(f=>{const base=R.floorBase(floorPlan,f,work.furniture),v=R.vertical(f),a=(f.rot||0)*Math.PI/180;if(!base.known||!v)return [];return [{id:f.id,poly:G.corners(f),front:[-Math.sin(a),Math.cos(a)],bottom:v.bottom+base.z,top:v.top+base.z}];});
}
function openingRects(face,openings){
 return openings.filter(o=>o.front[face.normal]*face.side>EPS&&Math.max(...o.poly.map(p=>p[face.normal]))>face.rect[face.normal]+EPS&&Math.min(...o.poly.map(p=>p[face.normal]))<face.rect[face.normal+2]-EPS).map(o=>({id:o.id,lo:Math.min(...o.poly.map(p=>p[1-face.normal])),hi:Math.max(...o.poly.map(p=>p[1-face.normal])),bottom:o.bottom,top:o.top}));
}
function trimServiceSolids(solids,openings){
 return solids.flatMap(s=>{let pieces=[s];const axis=1-s.normal;
  for(const cut of openingRects(s,openings).sort((a,b)=>String(a.id).localeCompare(String(b.id))))pieces=pieces.flatMap(b=>{const lo=Math.max(b.rect[axis],cut.lo),hi=Math.min(b.rect[axis+2],cut.hi),bottom=Math.max(b.bottom,cut.bottom),top=Math.min(b.top,cut.top);if(hi-lo<=EPS||top-bottom<=EPS)return [b];
   return [["before",b.rect[axis],lo,b.bottom,b.top],["after",hi,b.rect[axis+2],b.bottom,b.top],["below",lo,hi,b.bottom,bottom],["above",lo,hi,top,b.top]].filter(([,l,r,b,t])=>r-l>EPS&&t-b>EPS).map(([role,l,r,bottom,top])=>{const rect=[...b.rect];rect[axis]=l;rect[axis+2]=r;return {...b,...(b.partId?{partId:b.partId+"/service:"+JSON.stringify([cut.id,role])}:{}),rect,bottom,top};});
  });return pieces;
 });
}
function trimServiceSections(sections,face,openings,zero,dir,thickness){
 const rect=[...face.source.rect],n=face.normal;rect[n]=Math.min(face.position,face.position+face.side*Math.max(thickness,.01));rect[n+2]=Math.max(face.position,face.position+face.side*Math.max(thickness,.01));
 let pieces=sections;
 for(const cut of openingRects({...face,rect},openings)){
  const a=(cut.lo-zero)*dir,b=(cut.hi-zero)*dir,lo=Math.min(a,b),hi=Math.max(a,b);
  pieces=pieces.flatMap(([l,b,r,t])=>{const x=Math.max(l,lo),X=Math.min(r,hi),y=Math.max(b,cut.bottom),Y=Math.min(t,cut.top);if(X-x<=EPS||Y-y<=EPS)return [[l,b,r,t]];return [[l,b,x,t],[X,b,r,t],[x,b,X,y],[x,Y,X,t]].filter(([l,b,r,t])=>r-l>EPS&&t-b>EPS);});
 }return pieces;
}
function derive(plan,work){
 validate(work.wallFinishes);
 if(!has(work))return plan;
 const openings=serviceOpenings(plan,work),key=JSON.stringify([plan.walls,plan.wallRefs,plan.finishWallIds,plan.rooms,plan.physicalRooms,plan.customDraft?.walls,plan.customDraft?.scale,plan.doors,plan.wins,plan.slides,plan.ceilingHeight,work.wallFinishes,openings]);
 if(lastDerivation?.key===key)return {...plan,wallFinish:clone(lastDerivation.data)};
 const available=faces(plan),records=work.wallFinishes?.surfaces||[];let solids=[],bands=[];const pending=[],Z=zones();
 for(const [index,s] of records.entries()){
  const matches=available.filter(f=>f.wallId===s.wallId&&f.side===s.side&&!!f.cross===!!s.cross&&Math.min(f.range[1],s.range[1])-Math.max(f.range[0],s.range[0])>EPS);
  if(!matches.length){pending.push({index,wallId:s.wallId,message:'饰面原墙侧已变化或拆除，请重新关联／移除设置'});continue;}
  if(!matches.some(f=>same(f,s)))pending.push({index,wallId:s.wallId,roomIds:matches.map(f=>f.roomId),message:'饰面所在墙侧范围已变化；当前保留可关联部分，请重新应用整面墙设置'});
  if(s.tileThickness===undefined||s.bondThickness===undefined){pending.push({index,wallId:s.wallId,roomIds:matches.map(f=>f.roomId),message:'瓷砖或粘结层厚度未录入，完成面净尺寸待核对'});continue;}
  const thickness=s.tileThickness+s.bondThickness;if(thickness<=EPS)continue;
  for(const f of matches){
   const r=f.source.rect,length=r[f.axis+2]-r[f.axis],lo=Math.max(f.lo,r[f.axis]+length*s.range[0]),hi=Math.min(f.hi,r[f.axis]+length*s.range[1]),band=[0,0,0,0];
   band[f.axis]=lo;band[f.axis+2]=hi;band[f.normal]=Math.min(f.position,f.position+f.side*thickness);band[f.normal+2]=Math.max(f.position,f.position+f.side*thickness);
   bands.push({rect:band,roomId:f.roomId,index,normal:f.normal,side:f.side,tileThickness:s.tileThickness,bondThickness:s.bondThickness,bottom:0,top:plan.rooms.find(v=>v.id===f.roomId)?.ceilingHeight??plan.ceilingHeight??2800});
   const height=plan.rooms.find(v=>v.id===f.roomId)?.ceilingHeight??(plan.physicalRooms||plan.rooms).find(v=>v.id===f.roomId)?.ceilingHeight??plan.ceilingHeight??2800;
   const add=(segment,bottom,top,section)=>{
    if(Math.abs(segment[f.normal+(f.side===1?2:0)]-f.position)>EPS)return;
    const a=Math.max(lo,segment[f.axis]),b=Math.min(hi,segment[f.axis+2]);if(b-a<=EPS||top-bottom<=EPS)return;
    const rect=[...band];rect[f.axis]=a;rect[f.axis+2]=b;
    solids.push({partId:JSON.stringify([s.wallId,s.side,!!s.cross,f.roomId,s.range,section]),rect,bottom,top,roomId:f.roomId,wallId:s.wallId,side:s.side,normal:f.normal,index,tileThickness:s.tileThickness,bondThickness:s.bondThickness});
   };
   for(const [section,s]of faceSections(plan,f,height).entries())add(s.segment,s.bottom,s.top,section);
  }
 }
 solids=joined(trimServiceSolids(solids,openings));bands=joined(bands);
 const clip=rooms=>(rooms||[]).map(room=>{
  if(room.counted===false)return room;
  const xs=room.poly.map(p=>p[0]),ys=room.poly.map(p=>p[1]),box=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
  const polys=bands.filter(b=>b.rect[0]<box[2]&&b.rect[2]>box[0]&&b.rect[1]<box[3]&&b.rect[3]>box[1]).map(b=>b.poly||rectPoly(b.rect)),rings=room.rings||[room.poly];
  if(!polys.length)return room;
  // Clip the union once: corners do not double-subtract and functional splits remain zero-thickness.
  const pieces=Z.decompose([...rings,...polys],p=>Z.inside(p,room.poly)&&!polys.some(poly=>Z.inside(p,poly))),geometry=Z.outline(pieces);
  return {...room,...geometry,surveyPoly:room.poly};
 });
 const data={solids,bands,pending,rooms:clip(plan.rooms),physicalRooms:clip(plan.physicalRooms||plan.rooms),...(openings.length?{serviceOpenings:openings}:{}),signature:JSON.stringify(openings.length?[records,openings]:records)};
 lastDerivation={key,data:clone(data)};
 return {...plan,wallFinish:data};
}
function spatial(plan){
 if(plan.finishSpatial)return plan;
 const headers=(root.FurnishBayWindows||require('./bay-window-core.js')).upperWalls(plan),data=plan.wallFinish;
 if(!data&&!headers.length)return plan;
 return {...plan,finishSpatial:true,finishSurveyRooms:plan.rooms,walls:[...plan.walls,...headers.map(s=>[...s.rect,'bay-header',{vertical:{bottom:s.bottom,top:s.top},bayHeader:s.id}]),...(data?.solids||[]).map(s=>[...s.rect,'finish',{vertical:{bottom:s.bottom,top:s.top},index:s.index,normal:s.normal,side:s.side}])],rooms:data?.rooms||plan.rooms,physicalRooms:data?.physicalRooms||plan.physicalRooms};
}
// A continuous suspended board hides the original roof within its footprint
// and the wall only where the board actually meets its receiving side.
function ceilingPaintCoverage(ceilings){
 return (ceilings?.items||[]).filter(c=>c.kind==='flat'&&finite(c.height)).map(c=>({polygon:c.polygon,height:c.height}));
}
function concealedWallSpans(coverage,axis,position,side,lo,hi){
 const normal=1-axis,line=position+side*.01,spans=[];
 for(const {polygon,height} of coverage){
  const crossings=[];
  for(const [i,a] of polygon.entries()){
   const b=polygon[(i+1)%polygon.length];
   if((a[normal]>line)===(b[normal]>line))continue;
   crossings.push(a[axis]+(b[axis]-a[axis])*(line-a[normal])/(b[normal]-a[normal]));
  }
  crossings.sort((a,b)=>a-b);
  for(let i=0;i+1<crossings.length;i+=2){
   const start=Math.max(lo,crossings[i]),end=Math.min(hi,crossings[i+1]);
   if(end-start>EPS)spans.push({start,end,height});
  }
 }
 return spans;
}
function roofFinishParts(room,roofHeight,coverage){
 let painted=room.polys||[room.poly];
 const bare=[],Z=zones();
 for(const {polygon,height} of coverage){
  if(height>=roofHeight-EPS)continue;
  painted=painted.flatMap(piece=>{
   const inside=p=>Z.inside(p,piece),under=p=>Z.inside(p,polygon);
   const hidden=Z.decompose([piece,polygon],p=>inside(p)&&under(p));
   if(!hidden.length)return [piece];
   bare.push(...hidden);
   return Z.decompose([piece,polygon],p=>inside(p)&&!under(p));
  });
 }
 return {painted,bare};
}
// Rear-mounted service equipment uses the structural face as its zero datum,
// including before it reaches the wall and creates the actual finish opening.
// In plan view show the service opening's projection, including raised equipment.
// The physical layers and floor-area bands retain their actual vertical ranges.
function planSolids(plan){
 const Z=zones(),openings=plan.wallFinish?.serviceOpenings||[];
 return (plan.wallFinish?.solids||[]).filter(s=>s.bottom===0).flatMap(s=>{
  const poly=s.poly||rectPoly(s.rect),axis=1-s.normal,cuts=openingRects(s,openings).map(c=>{const r=[...s.rect];r[axis]=c.lo;r[axis+2]=c.hi;return rectPoly(r);});
  if(!cuts.length)return [s];return Z.decompose([poly,...cuts],p=>Z.inside(p,poly)&&!cuts.some(c=>Z.inside(p,c))).map(poly=>({...s,poly}));
 });
}
function measurementWallRelevant(w,f,vertical){
 const v=w[5]?.vertical;if(v&&vertical&&finite(vertical.bottom)&&finite(vertical.top)&&Math.min(v.top,vertical.top)-Math.max(v.bottom,vertical.bottom)<=EPS)return false;
 const data=w[5],R=root.FurnishProducts||require('./product-rules.js');
 if(w[4]!=='finish'||f.obj||!R.definition(f)?.wallFinishOpening||!Number.isInteger(data?.normal)||!vertical||!finite(vertical.bottom)||!finite(vertical.top))return true;
 const a=(f.rot||0)*Math.PI/180,front=[-Math.sin(a),Math.cos(a)],n=data.normal,center=n===0?f.cx:f.cy,face=w[n+(data.side===1?2:0)];
 return !(front[n]*data.side>EPS&&(center-face)*data.side>=-EPS);
}
// Floor-area bands remain conservative; furniture boundaries use actual layers
// over the furniture's complete height where a service opening exists.
const heightRoomCache=new Map();
function roomsAtHeight(plan,vertical){
 if(!plan.wallFinish?.serviceOpenings?.length||!vertical||!finite(vertical.bottom)||!finite(vertical.top))return plan.rooms;
 const Z=zones(),solids=plan.wallFinish.solids.filter(s=>Math.min(vertical.top,s.top)-Math.max(vertical.bottom,s.bottom)>EPS),rooms=plan.finishSurveyRooms||plan.rooms;
 const polys=solids.map(s=>s.poly||rectPoly(s.rect)),key=JSON.stringify([rooms,polys]);
 if(heightRoomCache.has(key)){const value=heightRoomCache.get(key);heightRoomCache.delete(key);heightRoomCache.set(key,value);return clone(value);}
 const result=rooms.map(room=>{const rings=room.rings||[room.poly];if(!polys.length)return room;const pieces=Z.decompose([...rings,...polys],p=>Z.inside(p,room.poly)&&!polys.some(poly=>Z.inside(p,poly)));return {...room,...Z.outline(pieces)};});
 heightRoomCache.set(key,clone(result));if(heightRoomCache.size>16)heightRoomCache.delete(heightRoomCache.keys().next().value);return result;
}
function onlyFinishChange(before,after){if(JSON.stringify(before.wallFinishes)===JSON.stringify(after.wallFinishes))return false;const a={...before},b={...after};delete a.wallFinishes;delete b.wallFinishes;return JSON.stringify(a)===JSON.stringify(b);}
function has(work){return !!work?.wallFinishes?.surfaces?.length;}
function remapBuiltin(work,before,after,shift){
 if(!has(work))return;
 const mapped=[];
 for(const s of work.wallFinishes.surfaces){
  const source=sources(before).find(v=>v.id===s.wallId)?.rect;if(!s.wallId.startsWith('builtin_')||!source){mapped.push(s);continue;}
  const along=source[2]-source[0]>=source[3]-source[1]?0:1,axis=s.cross?1-along:along,n=1-axis,len=source[axis+2]-source[axis],lo=source[axis]+s.range[0]*len+shift,hi=source[axis]+s.range[1]*len+shift;let found=false;
  for(const v of sources(after)){
   const r=v.rect;if(Math.abs(r[n]-source[n]-shift)>EPS||Math.abs(r[n+2]-source[n+2]-shift)>EPS)continue;
   const a=Math.max(lo,r[axis]),b=Math.min(hi,r[axis+2]);if(b-a<=EPS)continue;found=true;const next={...s,wallId:v.id,range:[(a-r[axis])/(r[axis+2]-r[axis]),(b-r[axis])/(r[axis+2]-r[axis])]};delete next.cross;if(axis!==(v.axis??(r[2]-r[0]>=r[3]-r[1]?0:1)))next.cross=true;mapped.push(next);
  }
  if(!found)mapped.push(s); // A pending binding is preferable to losing user data.
 }
 work.wallFinishes={version:1,surfaces:mapped};validate(work.wallFinishes);
}
const api={planSolids,measurementWallRelevant,serviceOpenings,serviceOpeningInputs,trimServiceSections,roomsAtHeight,joined,tileSections,snapFaces,rules,validate,sources,faces,same,edit,editFields,derive,spatial,ceilingPaintCoverage,concealedWallSpans,roofFinishParts,vertical,faceSections,onlyFinishChange,has,remapBuiltin};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishWallFinish=api;
})(typeof globalThis!=='undefined'?globalThis:this);
