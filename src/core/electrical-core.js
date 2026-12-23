/* Electrical planning uses ordinary furniture records and the existing history. */
(function(root){
'use strict';
const P=()=>root.FurnishProducts||require('./product-rules.js');
const panel=f=>!!f&&!f.obj&&(P().family(f,'wall-panel')||!!P().definition(f)?.trackSocket);
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;}
// Only production opening state is permitted on the reference furniture.
const poseKeys=new Set(['open','doorOpen','doorAngle','doorLeaves','doorSections','topOpen','displayOpen','displayAngle','angle','extension','progress','states','drawerOpen','drawerExtensions']);
function structure(v){return Array.isArray(v)?v.map(structure):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k])=>!poseKeys.has(k)).map(([k,v])=>[k,structure(v)])):v;}
function reference(f){const out={...f};if(f.cabinet)out.cabinet=structure(f.cabinet);if(f.kitchen)out.kitchen=structure(f.kitchen);return out;}
function assertEditable(before,after){
 const old=new Map(before.furniture.map(f=>[f.id,f])),next=new Map(after.furniture.map(f=>[f.id,f]));
 if(next.size!==after.furniture.length)throw Error('面板编号重复');
 for(const f of before.furniture){const n=next.get(f.id);if(!panel(f)&&(!n||!equal(reference(f),reference(n))))throw Error('插座布置视图中家具位置和结构只读；仅允许柜门／抽屉开合');if(panel(f)&&n&&(!panel(n)||f.groupId!==n.groupId))throw Error('请在家具布局视图中更改面板分组或类型');}
 for(const f of after.furniture)if(!old.has(f.id)&&!panel(f))throw Error('插座布置视图只能新增开关插座面板');
 if(!equal(before.furniture.filter(f=>!panel(f)).map(f=>f.id),after.furniture.filter(f=>!panel(f)).map(f=>f.id)))throw Error('插座布置视图中家具顺序只读');
 validateRoutes(after.wireRoutes);
 const rest=w=>{const out={...w};delete out.furniture;delete out.scene3d;delete out.wireRoutes;if(out.objectLayers){out.objectLayers=structuredClone(out.objectLayers);for(const f of [...before.furniture,...after.furniture].filter(panel))delete out.objectLayers.assignments?.['furniture:'+f.id];}return out;};
 if(!equal(rest(before),rest(after)))throw Error('插座布置视图中建筑、装修及其他方案资料只读');
}
// Bijective base 24. Keep I/1 and O/0 distinct on printed panel labels.
const areaLetters='ABCDEFGHJKLMNPQRSTUVWXYZ';
function areaPrefix(index){
 let prefix='';
 for(let n=index+1;n>0;n=Math.floor((n-1)/areaLetters.length)){
  prefix=areaLetters[(n-1)%areaLetters.length]+prefix;
 }
 return prefix;
}
function roomFor(rooms,x,y){
 const {inPoly}=root.FurnishGeometry||require('./layout-geometry.js');
 return rooms?.find(room=>inPoly(x,y,room.poly))||null;
}
function perimeter(poly){
 let ring=poly;
 const twiceArea=ring.reduce((area,[x,y],i)=>{
  const [nx,ny]=ring[(i+1)%ring.length];
  return area+x*ny-y*nx;
 },0);
 if(!twiceArea)return [];
 if(twiceArea<0)ring=ring.slice().reverse();
 const start=ring.reduce((first,p,i)=>p[1]<ring[first][1]||p[1]===ring[first][1]&&p[0]<ring[first][0]?i:first,0);
 const edges=[];
 let offset=0;
 for(let i=0;i<ring.length;i++){
  const a=ring[(start+i)%ring.length],b=ring[(start+i+1)%ring.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  if(!length)continue;
  edges.push({a,ux:dx/length,uy:dy/length,length,offset});
  offset+=length;
 }
 return edges;
}
function orderPanels(items,room){
 if(items.length<2)return items;
 const edges=perimeter(room?.poly||[]);
 const height=f=>P().bottomHeight(f)+(P().height(f)||0)/2;
 const compareId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
 if(!edges.length)return items.sort((a,b)=>a.cy-b.cy||a.cx-b.cx||height(a)-height(b)||compareId(a,b));
 const positions=items.map(f=>{
  const angle=(f.rot||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle),z=height(f);
  let best;
  for(const edge of edges){
   const x=f.cx-edge.a[0],y=f.cy-edge.a[1],along=Math.max(0,Math.min(edge.length,x*edge.ux+y*edge.uy));
   const depth=edge.ux*y-edge.uy*x;
   // Near a corner, prefer the run the panel faces when the distances are similar.
   const facing=edge.ux*cos+edge.uy*sin;
   const score=Math.hypot(x-along*edge.ux,y-along*edge.uy)+2*(1-facing);
   if(!best||score<best.score)best={f,edge,score,depth,at:edge.offset+along,height:z};
  }
  return best;
 }).sort((a,b)=>a.at-b.at||a.height-b.height||a.depth-b.depth||compareId(a.f,b.f));
 // Keep adjacent same-height plates together even if another level projects between them.
 const runs=[];
 for(const p of positions){
  const run=runs.findLast(({last})=>last.edge===p.edge&&p.at-last.at<=(p.f.w+last.f.w)/2+40&&
   Math.abs(p.depth-last.depth)<=40&&Math.abs(p.height-last.height)<=25);
  if(run){run.items.push(p.f);run.last=p;}
  else runs.push({last:p,items:[p.f]});
 }
 return runs.flatMap(run=>run.items);
}
function pointLocations(furniture,rooms){
 const locations=new Map(),areas=rooms??[];
 const groups=new Map(areas.map((room,i)=>[room.id,{room,prefix:areaPrefix(i),items:[]}]));
 groups.set(null,{room:null,prefix:rooms?areaPrefix(areas.length):'E',items:[]});
 for(const f of furniture){
  if(!panel(f))continue;
  const room=roomFor(areas,f.cx,f.cy);
  groups.get(room?.id??null).items.push(f);
 }
 for(const {room,prefix,items} of groups.values())orderPanels(items,room).forEach((f,i)=>{
  locations.set(f.id,{room,number:prefix+String(i+1).padStart(2,'0')});
 });
 return locations;
}
const curtainPreviewTravelMs=4000;
function curtainPreviewState(target,saved,now){
 if(typeof saved==='boolean')return {levels:[Number(saved)]};
 if(!saved){
  const products=P(),sides=products.curtainOpening.sideFields.filter(field=>products.supports(target,field));
  return {levels:(sides.length?sides:['curtainOpen']).map(field=>products.value(target,field))};
 }
 if(saved.startedAt===undefined)return saved;
 const goal=saved.direction==='open'?1:0;
 const travel=Math.max(0,now-saved.startedAt)/curtainPreviewTravelMs;
 const levels=saved.levels.map(level=>goal?Math.min(goal,level+travel):Math.max(goal,level-travel));
 return levels.every(level=>level===goal)?{levels}:{levels,direction:saved.direction,moving:true};
}
function panelActionTargets(work,rooms){
 const products=P(),furniture=Array.isArray(work)?work:work.furniture;
 const targets=furniture.flatMap(source=>{
  const kind=products.panelActionTarget(source);
  return kind?[{id:source.id,source,kind,name:source.name,cx:source.cx,cy:source.cy,room:roomFor(rooms,source.cx,source.cy),actions:products.panelTargetActions(source)}]:[];
 });
 const strips=(work.ceilings?.items||[]).filter(c=>c.kind==='profile'&&c.section?.light);
 if(!strips.length)return targets;
 const occupied=new Set(furniture.map(f=>f.id)),C=root.FurnishCeiling||require('./ceiling-core.js');
 const regions=new Map((work.ceilings.regions||[]).map(r=>[r.id,r]));
 for(const source of strips){
  const id='ceiling-light:'+source.id;
  if(occupied.has(id)||id.length>200)continue;
  const {u}=source.section.light;
  const stops=C.route(source).map(({a,b,normal})=>a.map((v,i)=>(v+b[i])/2+normal[i]*u));
  const located=stops.map(([cx,cy])=>({cx,cy,room:roomFor(rooms,cx,cy)}));
  const point=located.find(p=>p.room)||located[0];
  const room=rooms?.find(r=>r.id===source.roomId)||point.room;
  const heading=(regions.get(source.regionId)?.name||source.name||'').split(/\s*·\s*/,1)[0].trim();
  const area=heading.endsWith('吊顶')?heading.slice(0,-2):'';
  const label=heading.endsWith('灯带')?heading:(area||'')+'灯带';
  targets.push({id,source,kind:'light',name:source.name,room,cx:point.cx,cy:point.cy,label,actions:products.panelActions.lightActions});
 }
 return targets;
}
// Xiaomi 2 / 2 Pro use the rocker span from blender-model-panel-xiaomi-switch2.py.
// Other plates use equal slots across the face as a diagram approximation.
function lightKeyAnchor(source,key,spec){
 const span=['2','2pro'].includes(spec.series)?85.4:(source.w||86);
 const pitch=span/spec.gangs;
 const world=(root.FurnishKitchen||require('./kitchen-core.js')).world;
 const [cx,cy]=world(source,(key-(spec.gangs-1)/2)*pitch,(source.d||spec.depth||0)/2);
 return {cx,cy,pitch};
}
function stripLines(source){
 const C=root.FurnishCeiling||require('./ceiling-core.js');
 const {continuous,pieces}=C.lightLayout(source),u=source.section.light.u;
 if(continuous?.closed)return [C.offsetStations(source,u)];
 if(continuous?.centerline)return [continuous.centerline];
 return pieces.map(({path})=>[path.a,path.b].map(p=>p.map((v,i)=>v+path.normal[i]*u)));
}
// Land each incoming control line on the closest emitted segment.
function lightTerminal(from,target){
 let best=target,min=Infinity;
 for(const line of target.stripLines||[])for(let i=1;i<line.length;i++){
  const [x,y]=line[i-1],dx=line[i][0]-x,dy=line[i][1]-y;
  const t=Math.max(0,Math.min(1,((from.cx-x)*dx+(from.cy-y)*dy)/(dx*dx+dy*dy||1)));
  const cx=x+t*dx,cy=y+t*dy,d=(cx-from.cx)**2+(cy-from.cy)**2;
  if(d<min){min=d;best={cx,cy};}
 }
 return best;
}
function lightingControls(work,rooms,visible=()=>true){
 const lights=panelActionTargets(work,rooms).filter(t=>t.kind==='light'&&visible(t.source,t.id));
 for(const t of lights)if(t.source.section?.light)t.stripLines=stripLines(t.source);
 const byId=new Map(lights.map(t=>[t.id,t])),routes=[],smartPanels=[],supplies=[];
 const switches=new Map(work.furniture.filter(f=>P().wiredSwitch(f)&&visible(f,f.id)).map(f=>[f.id,f]));
 for(const source of work.furniture){
  if(!panel(source)||!visible(source,source.id))continue;
  const spec=P().panelSpec(source),control=spec?.control==='smart'?'smart':'conventional';
  // Show the supply type even for an unassigned panel or curtain-only switch.
  if(control==='smart')smartPanels.push(source);
  if(!source.panelActions?.length)continue;
  const reserveNeutral=control==='smart'&&spec.requiresWiring!==false;
  for(const {key,label,gestures} of P().panelKeys(source)){
   const targets=new Set();
   for(const entry of source.panelActions){
    if(entry.action==='supply'&&entry.key===key&&gestures.includes(entry.gesture)&&switches.has(source.id)&&switches.has(entry.targetId)){
     supplies.push({source,key,label,control,port:lightKeyAnchor(source,key,spec),stops:[switches.get(entry.targetId)]});
     continue;
    }
    const target=byId.get(entry.targetId);
    if(entry.key===key&&gestures.includes(entry.gesture)&&target?.actions.includes(entry.action))targets.add(target);
   }
   if(!targets.size)continue;
   // Start at the switch and visit nearby lights first, independent of action order.
   const stops=[];
   let from=source;
   while(targets.size){
    const distance=t=>Math.hypot(t.cx-from.cx,t.cy-from.cy);
    const next=[...targets].reduce((a,b)=>distance(a)<=distance(b)?a:b);
    stops.push(next);targets.delete(next);from=next;
   }
   routes.push({source,key,label,stops,control,reserveNeutral,anchor:lightKeyAnchor(source,key,spec)});
  }
 }
 return {lights,routes,smartPanels,supplies};
}
const lightingKey=r=>JSON.stringify([r.source.id,r.key]);
// Only supply links propagate. A shared lamp must not pull in another switch.
function lightingSelection({supplies,routes},focus){
 const selected=new Set();
 if(!focus)return selected;
 const downstream=new Map(),incoming=new Map(),panels=new Set([focus]),upstream=new Set();
 for(const link of supplies){
  const from=link.source.id,to=link.stops[0].id;
  if(!downstream.has(from))downstream.set(from,[]);
  downstream.get(from).push(link);
  incoming.set(to,link);
  if(focus===to)upstream.add(to);
  if(focus===lightingKey(link)){selected.add(link);panels.add(to);upstream.add(from);}
 }
 // Set iteration visits newly discovered panels once, including nested branches.
 for(const id of panels)for(const link of downstream.get(id)||[]){
  selected.add(link);
  panels.add(link.stops[0].id);
 }
 for(const route of routes){
  const direct=focus===lightingKey(route)||route.stops.some(t=>t.id===focus);
  if(direct)upstream.add(route.source.id);
  if(direct||panels.has(route.source.id))selected.add(route);
 }
 // Trace inputs separately so ancestors never expand their other keys or loads.
 for(const id of upstream){
  const parent=incoming.get(id);
  if(parent){selected.add(parent);upstream.add(parent.source.id);}
 }
 return selected;
}
// Plan in mm so zoom, rotation and export keep the same curves. Each candidate
// uses a common tangent through intermediate lamps and wall detours.
function lightCurve(nodes,bend,endBend,startReach){
 const points=[nodes[0]],parts=[`M${nodes[0].cx} ${nodes[0].cy}`];
 for(let i=1;i<nodes.length;i++){
  const a=nodes[i-1],b=nodes[i],dx=b.cx-a.cx,dy=b.cy-a.cy,length=Math.hypot(dx,dy);
  const scale=Math.min(1,3500/Math.max(1,length));
  function handle(p,sign,offset){
   const index=sign===1?i-1:i;
   if(index>0&&index<nodes.length-1){
    const prev=nodes[index-1],next=nodes[index+1];
    const before=Math.hypot(p.cx-prev.cx,p.cy-prev.cy),after=Math.hypot(next.cx-p.cx,next.cy-p.cy);
    const reach=Math.min(before,after)/3;
    // Bisect turns at wall corners even when the incoming leg is much shorter.
    const ratio=p.corner&&after?before/after:1;
    const u=p.cx-prev.cx+(next.cx-p.cx)*ratio,v=p.cy-prev.cy+(next.cy-p.cy)*ratio;
    const k=sign*reach/Math.max(1,Math.hypot(u,v));
    return [p.cx+u*k,p.cy+v*k];
   }
   const advance=sign===1?startReach:-1/3;
   return [p.cx+advance*dx-dy*offset*scale,p.cy+advance*dy+dx*offset*scale];
  }
  const [x,y]=handle(a,1,bend),[u,v]=handle(b,-1,endBend);
  parts.push(`C${x} ${y} ${u} ${v} ${b.cx} ${b.cy}`);
  const steps=Math.max(8,Math.min(40,Math.ceil(length/150)));
  for(let j=1;j<=steps;j++){
   const t=j/steps,s=1-t;
   points.push({cx:s**3*a.cx+3*s*s*t*x+3*s*t*t*u+t**3*b.cx,cy:s**3*a.cy+3*s*s*t*y+3*s*t*t*v+t**3*b.cy});
  }
 }
 return {d:parts.join(' '),points};
}
// Separating axes of a segment and a wall rectangle. Check entire chords
// between samples so even a thin partition between two samples is detected.
function hitsWall(a,b,walls){
 const dx=b.cx-a.cx,dy=b.cy-a.cy;
 return walls.some(([l,t,r,bottom])=>{
  if(Math.max(a.cx,b.cx)<=l||Math.min(a.cx,b.cx)>=r||Math.max(a.cy,b.cy)<=t||Math.min(a.cy,b.cy)>=bottom)return false;
  return Math.abs(dx*(t+bottom-2*a.cy)-dy*(l+r-2*a.cx))<=Math.abs(dx)*(bottom-t)+Math.abs(dy)*(r-l);
 });
}
// Shortest visible chain of nearby offset corners. Doorways are gaps in
// the rendered walls. Bound the search to avoid routing around whole rooms.
function wallDetour(a,b,walls,pad){
 if(!hitsWall(a,b,walls))return [];
 const distance=(p,q)=>Math.hypot(p.cx-q.cx,p.cy-q.cy);
 const limit=distance(a,b)+2200,points=[a,b];
 for(const [l,t,r,h] of walls){
  for(const cx of [l-pad,r+pad])for(const cy of [t-pad,h+pad]){
   const p={cx,cy,corner:true};
   if(distance(a,p)+distance(p,b)<limit&&!hitsWall(p,p,walls))points.push(p);
  }
 }
 const costs=points.map(()=>limit),prev=[],done=new Set();
 costs[0]=0;
 while(true){
  let i=-1;
  for(let j=0;j<points.length;j++)if(!done.has(j)&&costs[j]<(i<0?limit:costs[i]))i=j;
  if(i<0)return [];
  if(i===1)break;
  done.add(i);
  for(let j=1;j<points.length;j++){
   if(done.has(j))continue;
   const cost=costs[i]+distance(points[i],points[j]);
   if(cost<costs[j]&&!hitsWall(points[i],points[j],walls)){costs[j]=cost;prev[j]=i;}
  }
 }
 const via=[];
 for(let i=prev[1];i!==0;i=prev[i])via.push(points[i]);
 return via.reverse();
}
function lightingCurves({routes,lights,walls=[]}){
 const distance2=(a,b)=>(a.cx-b.cx)**2+(a.cy-b.cy)**2;
 const cross=(a,b,c)=>(b.cx-a.cx)*(c.cy-a.cy)-(b.cy-a.cy)*(c.cx-a.cx);
 // Near a common terminal allow the lines to converge. Else penalize actual
 // crossings more than a short close pass, and sustained overlap cumulatively.
 function conflict(p,q){
  if(p.right<q.left||q.right<p.left||p.bottom<q.top||q.bottom<p.top)return 0;
  let cost=0;
  for(let i=1;i<p.points.length;i++){
   const a=p.points[i-1],b=p.points[i];
   let nearest=160**2;
   for(let j=1;j<q.points.length;j++){
    const c=q.points[j-1],d=q.points[j];
    nearest=Math.min(nearest,distance2(b,d));
    if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0){
     cost+=distance2(b,p.points[0])<350**2&&distance2(d,q.points[0])<350**2?60:240;
    }
   }
   cost+=8*(1-nearest/160**2)**2;
  }
  return cost;
 }
 // Normal offsets at one-third and two-thirds of the chord. Mirror each
 // pair to try gentle arcs, asymmetric departures and shallow S bends.
 const shapes=[
  [.09,.09],[.04,.04],[.14,.14],[.06,.06],[.26,.26],[.43,.43],
  [.04,.16],[.16,.04],[.1,.28],[.28,.1],[.38,.04],[.04,.38],[.52,.02],[.32,.24],[.36,.16],[.32,.34],[.35,.4],
  // Turn towards a nearby opening with one broad sweep instead of a hook.
  [.44,.15,-.1],[.52,.12,-.1],[.42,.14,0],[.52,.22,0],[.38,.1,.1],[.5,.22,.1],
  [.12,-.06],[.05,-.15],[.28,-.18],[.18,-.28],[.48,-.24],[.36,-.32]
 ];
 const obstacles=[...new Set([...lights,...routes.map(r=>r.source)])];
 const choices=routes.map(({source,anchor=source,stops})=>{
  const nodes=[anchor],terminals=new Set([source,...stops]);
  for(const stop of stops)nodes.push(lightTerminal(nodes.at(-1),stop));
  const angle=(source.rot||0)*Math.PI/180;
  const avoid=obstacles.filter(p=>!terminals.has(p));
  const xs=nodes.map(p=>p.cx),ys=nodes.map(p=>p.cy);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const local=walls.filter(([l,t,r,h])=>r>=minX-2000&&l<=maxX+2000&&h>=minY-2000&&t<=maxY+2000);
  const candidates=chain=>shapes.flatMap(pair=>[1,-1].map(sign=>{
   const a=pair[0]*sign,b=pair[1]*sign,curve=lightCurve(chain,a,b,pair[2]??1/3);
   let cost=100*((Math.abs(a)-.1)**2+(Math.abs(b)-.1)**2+(a-b)**2);
   // A near-tangential departure runs over neighboring keys on the same face.
   if(anchor!==source){
    const dx=curve.points[1].cx-anchor.cx,dy=curve.points[1].cy-anchor.cy;
    const normal=Math.abs(dy*Math.cos(angle)-dx*Math.sin(angle))/Math.max(1,Math.hypot(dx,dy));
    cost+=600*Math.max(0,.45-normal)**2;
   }
   let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
   for(const point of curve.points){
    left=Math.min(left,point.cx);right=Math.max(right,point.cx);
    top=Math.min(top,point.cy);bottom=Math.max(bottom,point.cy);
    // Avoid detouring beyond both endpoints, particularly at the plan edge.
    cost+=Math.max(0,Math.max(minX-point.cx,point.cx-maxX,minY-point.cy,point.cy-maxY)-120)**2/10000;
    for(const obstacle of avoid)cost+=45*Math.max(0,1-distance2(point,obstacle)/210**2)**2;
   }
   // Accumulated turning catches hooks even when the two ends are close.
   // Penalize abrupt changes more heavily than a distributed gentle arc.
   let blocked=0,turn=0,heading;
   for(let i=1;i<curve.points.length;i++){
    const p=curve.points[i-1],q=curve.points[i],dx=q.cx-p.cx,dy=q.cy-p.cy;
    if(!dx&&!dy)continue;
    if(local.length&&hitsWall(p,q,local))blocked+=Math.hypot(dx,dy);
    const next=Math.atan2(dy,dx);
    if(heading!==undefined){
     const delta=Math.abs(next-heading),change=Math.min(delta,2*Math.PI-delta);
     turn+=change;
     cost+=220*Math.max(0,change-.35)**2;
    }
    heading=next;
   }
   cost+=65*Math.max(0,turn-1.45)**2;
   // A short wall crossing is preferable to a U-turn around a jamb.
   if(chain!==nodes)cost+=600*Math.max(0,turn-1.65)**2;
   if(blocked)cost+=410+Math.min(100,blocked*.1);
   return {...curve,cost,blocked,left:left-160,right,top:top-160,bottom};
  }));
  const options=candidates(nodes);
  if(options.every(c=>c.blocked)){
   for(const pad of [160,300,70]){
    const chain=[anchor];
    for(const stop of nodes.slice(1))chain.push(...wallDetour(chain.at(-1),stop,local,pad),stop);
    if(chain.length>nodes.length)options.push(...candidates(chain));
   }
  }
  return options;
 });
 // Route short local connections first, then reconsider them with long runs in place.
 const order=choices.map((_,i)=>i).sort((a,b)=>choices[a][0].points.length-choices[b][0].points.length);
 const selected=new Map();
 for(let pass=0;pass<3;pass++){
  let changed=false;
  for(const i of order){
   let best,lowest=Infinity;
   for(const candidate of choices[i]){
    let score=candidate.cost;
    for(const [j,other] of selected){
     if(i!==j)score+=conflict(candidate,other);
     if(score>=lowest)break;
    }
    if(score<lowest){best=candidate;lowest=score;}
   }
   if(selected.get(i)!==best)changed=true;
   selected.set(i,best);
  }
  if(!changed)break;
 }
 return routes.map((_,i)=>selected.get(i));
}
function lightingPaths(options){
 return lightingCurves(options).map(curve=>curve.d);
}
// A supply edge addresses a panel, independently of shared lighting targets.
function supplyParents(items){
 const parents=new Map(),products=P();
 if(!items.some(f=>f.panelActions?.some(a=>a.action==='supply')))return parents;
 const byId=new Map(items.map(f=>[f.id,f]));
 for(const source of items)for(const a of source.panelActions||[]){
  if(a.action!=='supply')continue;
  if(!products.wiredSwitch(source)||!products.wiredSwitch(byId.get(a.targetId)))
   throw Error('串级供电需要有线开关，请先解除上级开关的供电动作');
  if(parents.has(a.targetId))throw Error('每块开关只能有一个上级供电按键');
  parents.set(a.targetId,source.id);
 }
 const checked=new Set();
 for(const id of parents.keys()){
  const path=new Set();
  for(let at=id;parents.has(at)&&!checked.has(at);at=parents.get(at)){
   if(path.has(at))throw Error('开关供电不能形成循环');
   path.add(at);
  }
  for(const at of path)checked.add(at);
 }
 return parents;
}
function powered(id,parents,preview){
 for(let at=id;parents.has(at);at=parents.get(at))if(preview.get(at)===false)return false;
 return true;
}
// Keep requested lamp states separate from the temporary loss of upstream power.
function supplyLights(work,parents,preview,lamps){
 const lights=new Map(),ids=new Set(panelActionTargets(work).filter(t=>t.kind==='light').map(t=>t.id));
 for(const f of work.furniture)if(parents.has(f.id)){
  const on=powered(f.id,parents,preview);
  for(const a of f.panelActions||[])if(ids.has(a.targetId))
   lights.set(a.targetId,(lights.get(a.targetId)??true)&&on&&(preview.get(a.targetId)??lamps));
 }
 return lights;
}
function testPanelActions(f,key,gesture,work,preview,lamps=false,entries=f.panelActions,now=Date.now()){
 const products=P(),furniture=Array.isArray(work)?work:work.furniture;
 const byId=new Map(panelActionTargets(work).map(target=>[target.id,target]));
 const actions=entries?products.validateField(f,'panelActions',entries):[];
 const parents=supplyParents(furniture.map(item=>item.id===f.id?{...item,panelActions:actions}:item));
 if(!powered(f.id,parents,preview))return [{status:'unpowered',targetId:f.id}];
 const slot=actions.filter(entry=>entry.key===key&&entry.gesture===gesture).map(entry=>{
  const resolved=byId.get(entry.targetId),kind=resolved?.kind;
  const target=resolved?.source??furniture.find(item=>item.id===entry.targetId);
  const covering=kind==='covering'?curtainPreviewState(target,preview.get(target.id),now):null;
  return {entry,target,kind,covering,available:resolved?.actions.includes(entry.action)};
 });
 const fullyOpen=({covering})=>covering.levels.every(level=>level>=1);
 const curtains=slot.filter(({covering,entry})=>covering&&entry.action==='toggle');
 // One group command: a mixed or partly open group goes to fully open first.
 const groupOpens=curtains.length>1?!curtains.every(fullyOpen):null;
 const lightGroupTurnsOn=slot.some(({available,kind,entry})=>
  available&&kind==='light'&&entry.action==='toggle'&&!(preview.get(entry.targetId)??lamps));
 const cycle=slot.filter(({covering,entry})=>covering&&entry.action==='cycle');
 const pausedOpening=cycle.some(({covering})=>covering.direction==='open'&&covering.levels.some(level=>level>0));
 const cycleCommand=cycle.some(({covering})=>covering.moving)?'stop':
  cycle.every(fullyOpen)||pausedOpening?'close':'open';
 return slot.map(({entry,target,kind,covering,available})=>{
  if(entry.action==='supply'&&parents.get(entry.targetId)===f.id){
   const value=preview.get(entry.targetId)===false;
   preview.set(entry.targetId,value);
   return {...entry,target,status:'supply',value};
  }
  if(!available)return {...entry,target,status:'unavailable'};
  if(entry.action==='cycle'){
   const {levels,direction}=covering;
   const next=cycleCommand==='stop'?{levels,direction}:{levels,direction:cycleCommand,startedAt:now};
   preview.set(target.id,next);
   return {...entry,target,status:kind,command:cycleCommand};
  }
  const value=entry.action==='toggle'?(kind==='light'?lightGroupTurnsOn:groupOpens??!covering.levels.some(level=>level>0)):
   entry.action==='on'||entry.action==='open';
  preview.set(entry.targetId,value);
  return {...entry,target,status:kind,value};
 });
}
const leadingCode=/^([EN]\d+)(?:\s*[·・:：-]\s*|\s+|(?=[\u3400-\u9fff])|$)/i;
const numberedLabel=/^[A-Z]{1,3}\d{2,}\s*[·・:：]\s*/;
function pointName(name){
 let label=typeof name==='string'?name.trim():'';
 while(leadingCode.test(label)||numberedLabel.test(label))label=label.replace(leadingCode,'').replace(numberedLabel,'');
 return label.replace(/\s*[·・]\s*N\d+(?=\s*(?:[·・]|$))/gi,'').trim();
}
function displayName(f){return panel(f)?pointName(f.name)||P().kind(f):f?.name;}
function legacyCode(name){return typeof name==='string'?name.trim().match(leadingCode)?.[1].toUpperCase():undefined;}
function renamePoint(previous,input){
 const name=pointName(input);
 if(!name)throw Error('请输入用途／名称');
 return name;
}
function purpose(name,roomNames=[]){
 const label=pointName(name);
 const room=roomNames.filter(Boolean).sort((a,b)=>b.length-a.length).find(name=>label.startsWith(name));
 return room?label.slice(room.length).replace(/^[\s·・:：-]+/,''):label;
}
function actionTargetLabel(f,roomNames=[]){
 const products=P(),kind=products.kind(f);
 const segments=pointName(f.name).split(/\s*·\s*/);
 const parts=segments.map(part=>purpose(part,roomNames)).filter(Boolean);
 const label=parts[0]||kind;
 if(products.definition(f)?.heaterLight)return label.includes('照明')?label:label+'自带照明';
 const branded=(f.brand||'').split(/[/／]/).map(brand=>brand.trim()).some(brand=>brand&&label.startsWith(brand));
 if(products.panelActionTarget(f)==='covering'){
  if(branded)return kind;
  return /帘/.test(label)?label:label+kind;
 }
 if(kind==='平板灯'&&segments[0]==='厨房平板灯'&&roomNames.includes('厨房'))return '主灯';
 if(label==='主灯')return label;
 if(branded&&label.includes(kind))return kind;
 return !label.includes(kind)&&parts.slice(1).some(part=>part.includes(kind))?label+kind:label;
}
const noteSeparator=/([，,。；;、／\n])/;
const noteCode=/(?<![A-Z0-9])E\d+(?![A-Z0-9])/gi;
function legacyControls(panels){
 const aliases=new Map(),sources=new Map();
 for(const f of panels){
  const code=legacyCode(f.name);
  if(code?.startsWith('E'))aliases.set(code,aliases.has(code)?null:f);
 }
 for(const f of panels){
  if(!P().panelSpec(f)?.gangs)continue;
  const clauses=pointName(f.name).split(noteSeparator);
  const matches=[];
  for(const [index,clause] of clauses.entries()){
   if(!/双控|两地控制|两地联动|两处控制|米家(?:场景)?联动|无线联动/i.test(clause))continue;
   if(/不做|不与|不跟|不接|不联动|不可|取消|待定|待确认|待核/.test(clause))continue;
   const codes=[...new Set(clause.match(noteCode)?.map(v=>v.toUpperCase()))];
   if(codes.length!==1)continue;
   const [code]=codes,other=aliases.get(code);
   if(!other||other.id===f.id||!P().panelSpec(other)?.gangs)continue;
   const methods=[
    ...(/有线|物理|双控\s*[（(]\s*电路\s*[）)]/.test(clause)?['wired']:[]),
    ...(/米家|无线|双控\s*[（(]\s*智能\s*[）)]/.test(clause)?['mijia']:[])
   ];
   matches.push({index,code,targetId:other.id,methods});
  }
  if(matches.length)sources.set(f.id,{clauses,matches});
 }
 return sources;
}
function migratePointNames(furniture){
 const panels=furniture.filter(panel),legacy=legacyControls(panels);
 for(const f of panels){
  const source=legacy.get(f.id);
  let name=pointName(f.name);
  if(source){
   const {clauses,matches}=source,links=new Map((f.panelLinks||[]).map(link=>[link.targetId,new Set(link.methods)]));
   for(const {index,targetId,methods} of matches){
    if(!links.has(targetId))links.set(targetId,new Set());
    for(const method of methods)links.get(targetId).add(method);
    clauses[index]=clauses[index].replace(/([与和跟]) *E\d+(?![A-Z0-9])/gi,'$1关联开关').replace(noteCode,'').replace(/ {2,}/g,' ').replace(/([（(]) +/g,'$1');
   }
   name=clauses.join('');
   f.panelLinks=[...links].map(([targetId,methods])=>({targetId,methods:[...methods]}));
  }
  if(name!==f.name)f.name=name||P().kind(f);
 }
 return furniture;
}
function switchType(spec){
 if(!spec?.gangs)return '';
 return spec.control!=='smart'?'常规':spec.requiresWiring===false?'无线智能':'零火智能';
}
function switchGroup(spec){return spec.gangs?switchType(spec)+'开关':spec.group;}
function controlPairs(work,rooms){
 const furniture=Array.isArray(work)?work:work.furniture;
 const panels=furniture.filter(panel),locations=pointLocations(panels,rooms),links=new Map(),references=new Map();
 const switches=new Set(panels.filter(f=>P().panelSpec(f)?.gangs).map(f=>f.id));
 function link(source,target,methods){
  if(!switches.has(source)||!switches.has(target))return;
  for(const [a,b] of [[source,target],[target,source]]){
   if(!links.has(a))links.set(a,new Map());
   const peers=links.get(a);
   if(!peers.has(b))peers.set(b,new Set());
   for(const method of methods)peers.get(b).add(method);
  }
 }
 for(const f of panels)for(const relation of f.panelLinks||[])link(f.id,relation.targetId,relation.methods);
 for(const [id,{matches}] of legacyControls(panels)){
  references.set(id,new Map(matches.map(({code,targetId})=>[code,targetId])));
  for(const {targetId,methods} of matches)link(id,targetId,methods);
 }
 // Co-control follows valid lighting assignments. Never infer a wiring method
 // from the product type or persist these derived pairs as panel links.
 const shared=new Map(),byTarget=new Map();
 const lights=new Map(panelActionTargets(work).filter(t=>t.kind==='light').map(t=>[t.id,t]));
 for(const f of panels){
  if(!switches.has(f.id)||!f.panelActions?.length)continue;
  const keys=P().panelKeys(f);
  for(const a of f.panelActions){
   if(!lights.get(a.targetId)?.actions.includes(a.action)||!keys[a.key]?.gestures.includes(a.gesture))continue;
   if(!byTarget.has(a.targetId))byTarget.set(a.targetId,new Set());
   byTarget.get(a.targetId).add(f.id);
  }
 }
 for(const [target,ids] of byTarget)for(const id of ids)for(const peer of ids){
  if(id===peer)continue;
  if(!shared.has(id))shared.set(id,new Map());
  const matches=shared.get(id);
  if(!matches.has(peer))matches.set(peer,new Set());
  matches.get(peer).add(target);
  if(!links.get(id)?.has(peer))link(id,peer,[]);
 }
 return {locations,links,references,shared};
}
// Work in drawing pixels. A stack stays upright even when the plan rotates.
function overviewLabels(groups,scale){
 const orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 const crosses=(a,b,c,d)=>orient(a,b,c)*orient(a,b,d)<-1e-6&&orient(c,d,a)*orient(c,d,b)<-1e-6;
 function hits(a,b,c){
  const x=b.x-a.x,y=b.y-a.y;
  const t=Math.max(0,Math.min(1,((c.x-a.x)*x+(c.y-a.y)*y)/(x*x+y*y||1)));
  return (a.x+t*x-c.x)**2+(a.y+t*y-c.y)**2<(c.radius+1.6)**2;
 }
 // Project neighbours onto the panel face. Bias the ends of tight rows
 // outwards before placing their middle, independent of numbering or text.
 const order=groups.flatMap(g=>g.items.map((a,index)=>({a,g,index,x:a.x,y:a.y,radius:a.radius})));
 for(const p of order){
  const t=p.g.angle*Math.PI/180,u=Math.cos(t),v=Math.sin(t);
  p.signs=new Map();
  let balance=0;
  for(const q of order){
   if(q===p)continue;
   const dx=q.x-p.x,dy=q.y-p.y,along=dx*u+dy*v;
   const stack=q.g===p.g;
   const aligned=q.g.angle===p.g.angle&&Math.abs(dx*v-dy*u)<=22*scale&&Math.abs(along)>10*scale;
   const sign=aligned&&!stack?Math.sign(along):0;
   if(sign)balance+=sign*Math.max(0,14-Math.abs(along)*.35);
   if(stack)balance+=Math.sign(q.index-p.index)*v*15;
   if(sign)p.signs.set(q,sign);
  }
  p.u=u;p.v=v;p.bias=Math.max(-38,Math.min(38,-balance*.72));
 }
 // Prefer short distances within a feasible layout. Breaking stack order,
 // covering a number, crossing a leader and reversing a row cost progressively less.
 function penalty(p,b,q,c){
  let cost=0;
  if(p.g===q.g){
   if(Math.sign(q.index-p.index)*(c.y-b.y)<p.radius+q.radius+2)cost+=10000;
  }else{
   const sign=p.signs.get(q);
   if(sign&&sign*((c.x-b.x)*p.u+(c.y-b.y)*p.v)<1)cost+=500;
  }
  if(hits(p.a,b,c)||hits(q.a,c,b))cost+=2000;
  if(crosses(p.a,b,q.a,c))cost+=1000;
  return cost;
 }
 function place(p){
  const {x,y,u,v,g,index,radius,bias}=p;
  const nearby=order.filter(q=>q!==p&&Math.max(Math.abs(x-q.x),Math.abs(y-q.y))<=
   96+radius+q.radius+(q.label?Math.hypot(q.x-q.label.x,q.y-q.label.y):0));
  let best,limit=Infinity;
  function candidate(dx,dy){
   // Keep the mounting point and a short leader clear even before hover.
   if(Math.hypot(dx,dy)<radius+8)return;
   let cost=Math.hypot(dx,dy)+1.25*Math.abs(dx*u+dy*v-bias);
   if(g.items.length>1)cost+=Math.abs(dy-(index-(g.items.length-1)/2)*24);
   if(cost>=limit)return;
   const b={x:x+dx,y:y+dy,radius};
   for(const q of Math.max(Math.abs(dx),Math.abs(dy))<=64?nearby:order){
    if(q===p)continue;
    const c=q.label;
    if(g!==q.g&&(q.x-b.x)**2+(q.y-b.y)**2<(radius+2)**2)cost+=35;
    if(!c)continue;
    if(Math.abs(b.x-c.x)<radius+c.radius+4&&Math.abs(b.y-c.y)<radius+c.radius+4)return;
    cost+=penalty(p,b,q,c);
    if(cost>=limit)return;
   }
   if(cost<limit){best=b;limit=cost;}
  }
  // Refine unresolved conflicts at 1 px after the coarse 6 px search.
  if(p.label)candidate(p.label.x-x,p.label.y-y);
  for(let ring=0;!best||ring*6<Math.min(limit,66);ring++){
   for(let i=-ring;i<=ring;i++)for(let j=-ring;j<=ring;j++){
    if(Math.max(Math.abs(i),Math.abs(j))!==ring)continue;
    candidate(i*6,j*6);
   }
  }
  if(limit>400){
   const dx=best.x-x,dy=best.y-y;
   for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)candidate(dx+i,dy+j);
  }
  p.label=best;
 }
 order.sort((a,b)=>Math.abs(b.bias)-Math.abs(a.bias)||a.y-b.y||a.x-b.x);
 order.forEach(place);
 order.reverse().forEach(place);
 // A crowded row may have no free slot between neighbours. Reassigning
 // two existing slots can untangle it without changing the occupied area.
 const length=(p,b)=>Math.hypot(p.x-b.x,p.y-b.y);
 for(let pass=0;pass<4;pass++){
  let changed=false;
  for(let i=0;i<order.length;i++)for(let j=i+1;j<order.length;j++){
   const p=order[i],q=order[j],b=p.label,c=q.label;
   if(b.radius!==c.radius||length(p,c)<c.radius+8||length(q,b)<b.radius+8)continue;
   const delta=length(p,c)+length(q,b)-length(p,b)-length(q,c);
   if(Math.max(length(p,c),length(q,b))>Math.max(66,length(p,b),length(q,c)))continue;
   if(delta>=0&&!penalty(p,b,q,c))continue;
   let gain=penalty(p,b,q,c)-penalty(p,c,q,b)-delta;
   for(const r of order)if(r!==p&&r!==q){
    gain+=penalty(p,b,r,r.label)+penalty(q,c,r,r.label)-penalty(p,c,r,r.label)-penalty(q,b,r,r.label);
   }
   if(gain>.01){p.label=c;q.label=b;changed=true;}
  }
  if(!changed)break;
 }
 // Tighten placements against nearby box edges, including fractional zoom offsets.
 for(const p of order){
  const base=p.label;
  let best=base,limit=Infinity;
  const neighbours=order.filter(q=>q!==p&&length(p,q.label)<length(p,base)+70);
  function adjust(b){
   let cost=length(p,b);
   if(cost<b.radius+8||cost>Math.max(66,length(p,base)))return;
   for(const q of order){
    if(q===p)continue;
    const c=q.label;
    if(Math.abs(b.x-c.x)<b.radius+c.radius+4&&Math.abs(b.y-c.y)<b.radius+c.radius+4)return;
    cost+=penalty(p,b,q,c);
    if(cost>=limit)return;
   }
   if(cost<limit){best=b;limit=cost;}
  }
  adjust(base);
  for(const q of neighbours){
   const c=q.label,gap=c.radius+base.radius+4.01;
   for(const side of [-1,1]){
    for(const x of [base.x,p.x,c.x])adjust({x,y:c.y+side*gap,radius:p.radius});
    for(const y of [base.y,p.y,c.y])adjust({x:c.x+side*gap,y,radius:p.radius});
   }
  }
  p.label=best;
 }
 // At extreme zoom the wall itself can be shorter than one badge.
 // Keep the shorter clear leaders visible and reveal conflicts on demand.
 const visible=[];
 for(const p of order.sort((a,b)=>length(a,a.label)-length(b,b.label))){
  if(length(p,p.label)<=p.radius)continue;
  p.label.onDemand=order.some(q=>p!==q&&hits(p.a,p.label,q.label))||
   visible.some(q=>crosses(p.a,p.label,q.a,q.label));
  if(!p.label.onDemand)visible.push(p);
 }
 return new Map(order.map(p=>[p.a,p.label]));
}
function points(work,plan){
 const panels=new Map(work.furniture.filter(panel).map(f=>[f.id,f]));
 return [...pointLocations(panels.values(),plan?.rooms)].map(([id,location])=>{
  const f=panels.get(id);
  const bottom=P().bottomHeight(f),height=P().height(f);
  const m=plan?(root.FurnishDesign||require('./design-core.js')).furnitureHeightMeasurements(f,plan,work.furniture):{bottom};
  return {id,...location,name:f.name,variant:P().panelSpec(f)||{label:P().definition(f).trackSocket.label},bottom,center:bottom+height/2,finishedBottom:m.bottom,finishedCenter:m.bottom===null?null:m.bottom+height/2};
 });
}
const surfaceCache=new Map();
function mountingWalls(plan){
 const W=root.FurnishWallFinish||require('./wall-finish-core.js');
 const outline=([x,y,X,Y])=>[[x,y],[X,y],[X,Y],[x,Y]];
 return [
  ...(plan.walls||[]).map((r,i)=>({poly:outline(r),label:'墙 '+(i+1),...W.vertical(r,plan)})),
  ...(plan.wallFinish?.solids||[]).map(s=>({poly:s.poly||outline(s.rect),label:'墙面饰层',bottom:s.bottom,top:s.top}))
 ];
}
function surfaces(plan,work,f){
 const G=root.FurnishGeometry||require('./layout-geometry.js'),M=root.FurnishCabinetMotion||require('./cabinet-motion.js'),out=[];
 const floor=P().floorBase(plan,f,work.furniture),key=JSON.stringify([plan.walls,plan.wallFinish?.solids,plan.furnitureDatum,plan.floorFinish,plan.rooms,plan.markers,plan.ceilingHeight,work.furniture.filter(v=>!panel(v)),{...f,cx:0,cy:0,rot:0},floor]);
 if(surfaceCache.has(key))return surfaceCache.get(key);
 const bottom=G.bodyParts(f,plan,work.furniture).flatMap(p=>p.vertices||[]).map(v=>v[1]),range=bottom.length?{bottom:Math.min(...bottom),top:Math.max(...bottom)}:null;
 if(!range)return out;
 function edges(poly,meta,parts=[]){
  const area=poly.reduce((s,a,i)=>{const b=poly[(i+1)%poly.length];return s+a[0]*b[1]-b[0]*a[1];},0),sign=area>=0?1:-1;
  for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(length<f.w-1e-6)continue;const normal=[sign*dy/length,-sign*dx/length],mid=[(a[0]+b[0])/2+normal[0]*.1,(a[1]+b[1])/2+normal[1]*.1];
   if(parts.some(p=>G.inPoly(mid[0],mid[1],p)))continue;
   out.push({...meta,key:meta.key+':'+i,a,b,normal,length});
  }
 }
 for(const [i,wall]of mountingWalls(plan).entries()){
  if(wall.bottom<=range.bottom+1e-6&&wall.top>=range.top-1e-6)
   edges(wall.poly,{key:'wall:'+i,label:wall.label,kind:'wall'});
 }
 for(const host of work.furniture.filter(v=>floor.known&&!panel(v)&&(v.cabinet||v.kitchen)&&P().floorBase(plan,v,work.furniture).known)){
  const parts=G.bodyParts(host,plan,work.furniture).filter(p=>p.actualBoard&&p.vertical?.bottom<=range.bottom+1e-6&&p.vertical?.top>=range.top-1e-6),polys=parts.map(p=>M.section(p,range));
  parts.forEach((part,i)=>edges(polys[i],{key:'cabinet:'+host.id+':'+i,label:host.name+' · '+part.boardName,kind:'cabinet',hostId:host.id},polys));
 }
 surfaceCache.set(key,out);if(surfaceCache.size>4)surfaceCache.delete(surfaceCache.keys().next().value);return out;
}
function place(f,surface,offset){
 if(!Number.isFinite(offset)||offset<f.w/2-1e-6||offset>surface.length-f.w/2+1e-6)throw Error('面板须完整落在所选面内；中心距起点应在 '+(f.w/2)+'～'+Number((surface.length-f.w/2).toFixed(1))+' mm');
 const t=offset/surface.length,n=surface.normal;
 return {...f,cx:surface.a[0]+(surface.b[0]-surface.a[0])*t+n[0]*f.d/2,cy:surface.a[1]+(surface.b[1]-surface.a[1])*t+n[1]*f.d/2,rot:(Math.atan2(-n[0],n[1])*180/Math.PI+360)%360};
}
function nearest(f,faces,limit=Infinity,{turn=false,accept=()=>true}={}){
 const a=(f.rot||0)*Math.PI/180,n=[-Math.sin(a),Math.cos(a)];let best=null;
 for(const s of faces){
  const dx=f.cx-s.a[0],dy=f.cy-s.a[1];
  if(turn?dx*s.normal[0]+dy*s.normal[1]<-1e-6:n[0]*s.normal[0]+n[1]*s.normal[1]<.99999)continue;
  const offset=(dx*(s.b[0]-s.a[0])+dy*(s.b[1]-s.a[1]))/s.length;
  if(offset<f.w/2||offset>s.length-f.w/2)continue;
  const position=place(f,s,offset),distance=Math.hypot(position.cx-f.cx,position.cy-f.cy);
  if(distance<=limit&&(!best||distance<best.distance)&&accept(position,s))best={surface:s,offset,position,distance};
 }
 return best;
}
function snapMount(f,faces,limit,plan,furniture){
 const G=root.FurnishGeometry||require('./layout-geometry.js'),products=P(),base=products.floorBase(plan,f,furniture);
 if(!base.known)return null;
 const range=products.vertical(f),walls=mountingWalls(plan).filter(w=>w.top>range.bottom+base.z+1e-6&&w.bottom<range.top+base.z-1e-6);
 return nearest(f,faces,limit,{turn:true,accept:(next,s)=>{
  const target=products.floorBase(plan,next,furniture);
  if(!target.known||target.z!==base.z)return false;
  const outline=G.corners(next);
  if(walls.some(w=>G.polygonOverlap(outline,w.poly,1e-6)))return false;
  const host=s.hostId&&furniture.find(v=>v.id===s.hostId);
  return !host||!G.volumeOverlap(next,host,plan,furniture);
 }});
}
function replacePanel(f,candidate,variant,plan,work){
 if(!panel(f)||!panel(candidate))throw Error('请选择插座或开关面板');
 const products=P(),D=root.FurnishDesign||require('./design-core.js'),G=root.FurnishGeometry||require('./layout-geometry.js');
 const base=f.type===candidate.type?f:D.replaceFurniture(f,candidate,{anchor:'center'});
 const next=variant===undefined?{...base}:products.editPanelVariant(base,variant);
 next.name=f.name;
 next.mountHeight=products.bottomHeight(f);
 const a=(f.rot||0)*Math.PI/180,depth=(next.d-f.d)/2;
 next.cx=f.cx-Math.sin(a)*depth;next.cy=f.cy+Math.cos(a)*depth;
 products.validate(next);
 if(next.w===f.w&&next.d===f.d&&products.height(next)===products.height(f))return next;
 const mount=nearest(f,surfaces(plan,work,f),2);
 if(mount){
  const faces=surfaces(plan,work,next).filter(s=>s.kind===mount.surface.kind&&s.hostId===mount.surface.hostId);
  if(!nearest(next,faces,2))throw Error('新面板无法完整放在原安装面内');
 }
 if(work.furniture.some(peer=>peer.id!==f.id&&G.volumeOverlap(next,peer,plan,work.furniture)&&!G.volumeOverlap(f,peer,plan,work.furniture)))throw Error('新面板会与附近物体重叠');
 return next;
}
const panelSpacing=Object.freeze({gap:4,threshold:50});
const panelPose=['cx','cy','rot','w','d','h','mountHeight'];
const independentPanel=f=>!f.obj&&P().family(f,'wall-panel');
const rowTolerance=2,spacingEpsilon=1e-6;
function panelRow(f,panels,plan){
 const angle=(f.rot||0)*Math.PI/180,ux=Math.cos(angle),uy=Math.sin(angle),products=P();
 const datum=o=>products.floorBase(plan,o,panels);
 const base=datum(f),room=roomFor(plan.rooms,f.cx,f.cy);
 const level=o=>products.bottomHeight(o)+products.height(o)/2;
 const row=[{f,at:0}];
 if(!base.known)return {row,ux,uy};
 for(const peer of panels){
  if(peer===f||Math.cos(((peer.rot||0)-(f.rot||0))*Math.PI/180)<.99999)continue;
  const dx=peer.cx-f.cx,dy=peer.cy-f.cy;
  const backOffset=-dx*uy+dy*ux-(peer.d-f.d)/2;
  if(Math.abs(backOffset)>rowTolerance)continue;
  const peerRoom=roomFor(plan.rooms,peer.cx,peer.cy),peerBase=datum(peer);
  if((room&&peerRoom&&room!==peerRoom)||!peerBase.known||Math.abs(base.z+level(f)-peerBase.z-level(peer))>rowTolerance)continue;
  row.push({f:peer,at:dx*ux+dy*uy});
 }
 row.sort((a,b)=>a.at-b.at||a.f.id.localeCompare(b.f.id));
 const gap=(a,b)=>b.at-a.at-(a.f.w+b.f.w)/2;
 let first=row.findIndex(p=>p.f===f),last=first;
 while(first>0&&gap(row[first-1],row[first])<panelSpacing.threshold-spacingEpsilon)first--;
 while(last+1<row.length&&gap(row[last],row[last+1])<panelSpacing.threshold-spacingEpsilon)last++;
 return {row:row.slice(first,last+1),ux,uy};
}
function nearbyPanelCopy(f,plan,work){
 const G=root.FurnishGeometry||require('./layout-geometry.js'),Z=root.FurnishZoneGeometry||require('./zone-geometry.js');
 const D=root.FurnishDesign||require('./design-core.js');
 const products=P(),items=work.furniture,walls=mountingWalls(plan),range=products.vertical(f),rooms=plan.rooms||[];
 if(!range)return null;
 const roomAt=({cx,cy})=>rooms.find(r=>(r.polys||[r.poly]).some(p=>G.inPoly(cx,cy,p)));
 const home=roomAt(f),base=products.floorBase(plan,f,items);
 const {row,ux,uy}=panelRow(f,items.filter(panel),plan),spacing=f.w+panelSpacing.gap;
 const fits=next=>{
  const room=roomAt(next);
  if(!room||home&&room!==home)return false;
  const outline=G.corners(next),roomPolys=room.polys||[room.poly];
  if(Z.area(Z.decompose([outline,...roomPolys],p=>Z.inside(p,outline)&&!roomPolys.some(q=>Z.inside(p,q))))>1e-6)return false;
  const floor=products.floorBase(plan,next,items);
  if(walls.some(w=>(!floor.known||w.top>range.bottom+floor.z+1e-6&&w.bottom<range.top+floor.z-1e-6)&&G.polygonOverlap(outline,w.poly,1e-6)))return false;
  const vertical=D.furnitureVerticalBounds(next,plan,items);
  const clearanceOutline=G.corners({...next,w:next.w+2*panelSpacing.gap});
  return !items.some(peer=>{
   if(!panel(peer))return G.volumeOverlap(next,peer,plan,items);
   if(!G.verticalOverlap(next,peer,[vertical,D.furnitureVerticalBounds(peer,plan,items)]))return false;
   const aligned=Math.cos(((peer.rot||0)-(next.rot||0))*Math.PI/180)>.99999;
   const backOffset=-(peer.cx-next.cx)*uy+(peer.cy-next.cy)*ux-(peer.d-next.d)/2;
   return G.polygonOverlap(aligned&&Math.abs(backOffset)<=rowTolerance?clearanceOutline:outline,G.corners(peer),1e-6);
  });
 };
 const left=row[0],right=row.at(-1);
 const offsets=[spacing,-spacing,right.at+(right.f.w+f.w)/2+panelSpacing.gap,left.at-(left.f.w+f.w)/2-panelSpacing.gap];
 const shift=(along,front=0)=>({...f,cx:f.cx+along*ux-front*uy,cy:f.cy+along*uy+front*ux});
 const mount=base.known&&nearest(f,surfaces(plan,work,f),rowTolerance);
 if(mount){
  for(const offset of new Set(offsets)){
   if(Math.abs(offset)>Math.max(400,3*spacing))continue;
   const hit=nearest(shift(offset),[mount.surface],rowTolerance);
   if(!hit||!fits(hit.position))continue;
   const floor=products.floorBase(plan,hit.position,items);
   if(floor.known&&floor.z===base.z)return hit.position;
  }
 }
 // Keep the fallback local even beside a corner or a full mounting face.
 const depth=f.d+Math.max(30,Math.min(f.w/2,100));
 for(const step of [1,2,3]){
  const side=step*spacing,front=step*depth;
  for(const next of [shift(side),shift(-side),shift(0,front),shift(0,-front),shift(side,front),shift(-side,front)]){
   if(fits(next))return next;
  }
 }
 return null;
}
function normalizePanelGaps(before,work,planFor,{locked=f=>!!f.locked}={}){
 const obstacles=work.furniture.filter(panel),panels=obstacles.filter(independentPanel);
 if(panels.length<2)return;
 const old=new Map(before.furniture.map(f=>[f.id,f]));
 const edited=new Set(panels.filter(f=>!locked(f)&&panelPose.some(key=>f[key]!==old.get(f.id)?.[key])));
 if(!edited.size)return;
 const plan=planFor(),G=root.FurnishGeometry||require('./layout-geometry.js');
 let adjusted=false;
 for(const f of edited){
  const {row,ux,uy}=panelRow(f,panels,plan);
  if(row.length<2)continue;
  let at=0;
  const desired=row.map((p,i)=>i?(at+=(row[i-1].f.w+p.f.w)/2+panelSpacing.gap):0);
  const offsets=row.map((p,i)=>p.at-desired[i]);
  if(offsets.every(offset=>Math.abs(offset-offsets[0])<=spacingEpsilon))continue;
  const members=new Set(row.map(p=>p.f));
  const fixed=row.findIndex(p=>locked(p.f));
  // A stationary member anchors the row when possible. Try other anchors if
  // the resulting row would leave an installation face or meet an obstacle.
  const anchors=fixed>=0?[fixed]:row.map((_,i)=>i).sort((a,b)=>Number(edited.has(row[a].f))-Number(edited.has(row[b].f))||Math.abs(row[a].at)-Math.abs(row[b].at));
  const mounts=new Map();
  for(const anchor of anchors){
   const shifts=offsets.map(offset=>offsets[anchor]-offset);
   const moves=row.flatMap(({f:member},i)=>Math.abs(shifts[i])<=spacingEpsilon?[]:[{
    member,next:{...member,cx:member.cx+shifts[i]*ux,cy:member.cy+shifts[i]*uy}
   }]);
   const fits=moves.every(({member,next})=>{
    if(locked(member))return false;
    if(!mounts.has(member))mounts.set(member,nearest(member,surfaces(plan,work,member),rowTolerance));
    const mount=mounts.get(member);
    if(mount&&!nearest(next,[mount.surface],rowTolerance))return false;
    return !obstacles.some(peer=>!members.has(peer)&&G.volumeOverlap(next,peer,plan,work.furniture));
   });
   if(!fits)continue;
   for(const {member,next} of moves)Object.assign(member,{cx:next.cx,cy:next.cy});
   adjusted=true;
   break;
  }
 }
 return adjusted;
}
const wireKinds=Object.freeze({power:'电线',network:'网线'});
const routeLimits=Object.freeze({routes:500,points:100,xy:1000000,z:20000});
const conduitWalls=Object.freeze({16:1.3,20:1.4,25:1.5,32:1.6});
const conduitDiameters=Object.freeze(Object.keys(conduitWalls).map(Number));
const conduitDefault=20;
function conduitProfile(diameter=conduitDefault){
 if(!conduitDiameters.includes(diameter))throw Error('请选择 Ø16、20、25 或 32 mm 电工套管');
 return {diameter,wall:conduitWalls[diameter],bendRadius:3*diameter,
  stockLength:3000,sleeveLength:2*diameter,sleeveDiameter:1.2*diameter};
}
const identifier=v=>typeof v==='string'&&v.length>0&&v.length<=200&&!/[\x00-\x1f]/.test(v);
const validCoordinate=(v,limit)=>Number.isFinite(v)&&Math.abs(v)<=limit;
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
function validateRoutes(routes){
 if(routes===undefined)return;
 if(!Array.isArray(routes)||routes.length>routeLimits.routes)throw Error('布线路径列表无效，最多 500 条');
 const ids=new Set(),occupied=new Set();
 for(const route of routes){
  if(!identifier(route?.id)||ids.has(route.id)||!Object.hasOwn(wireKinds,route.kind)||typeof route.name!=='string'||!route.name.trim()||route.name.length>80)throw Error('线路编号、类别或名称无效');
  conduitProfile(route.conduitDiameter);
  ids.add(route.id);
  const pts=route.points;
  if(!Array.isArray(pts)||pts.length<2||pts.length>routeLimits.points)throw Error('每条线路须有 2–100 个路径点');
  for(const [i,p] of pts.entries()){
   if(!p||!validCoordinate(p.x,routeLimits.xy)||!validCoordinate(p.y,routeLimits.xy)||!validCoordinate(p.z,routeLimits.z))throw Error('线路坐标或标高无效');
   const end=i===0||i===pts.length-1;
   if(p.furnitureId!==undefined&&(!identifier(p.furnitureId)||(!end&&route.kind!=='network')))throw Error('仅网线可在中途关联出线孔');
   if(p.jack!==undefined){
    if(!end||!p.furnitureId||route.kind!=='network'||!Number.isInteger(p.jack)||p.jack<1||p.jack>8)throw Error('交换机网口编号无效');
    const key=JSON.stringify([p.furnitureId,p.jack]);
    if(occupied.has(key))throw Error('交换机网口重复占用');
    occupied.add(key);
   }
   if(i&&distance(pts[i-1],p)===0&&!pts[i-1].furnitureId&&!p.furnitureId)throw Error('线路相邻路径点重合');
  }
 }
}
function boxKind(f){
 return f?.type==='electrical_box_strong'?'power':f?.type==='electrical_box_weak'?'network':null;
}
function endpointKind(f){
 if(!f||f.obj)return null;
 if(boxKind(f))return boxKind(f);
 if(!panel(f))return null;
 const spec=P().panelSpec(f);
 if(spec?.requiresWiring===false)return null;
 if(P().supports(f,'networkPort')&&P().value(f,'networkPort')===true)return 'network';
 if(spec?.group==='信息类'&&/net[56]/.test(P().value(f,'panelVariant')))return 'network';
 if(spec?.requiresWiring||spec?.gangs||spec?.group==='插座类'||spec?.control==='sensor'||P().definition(f)?.trackSocket)return 'power';
 return null;
}
function endpoint(f,plan,furniture){
 const base=P().floorBase(plan,f,furniture),range=P().vertical(f);
 return {x:f.cx,y:f.cy,z:base.known&&range?base.z+(range.bottom+range.top)/2:null};
}
// Local +plan Y faces the connector row. Resolve using the same rigid body
// transformation as the product and the same finished floor as panel anchors.
function switchJack(f,jack,plan,furniture){
 const spec=f&&!f.obj&&P().definition(f)?.networkJacks;
 if(!spec||!Number.isInteger(jack)||jack<1||jack>spec.count)return null;
 const pose=root.FurnishProductPose||require('./product-pose.js');
 const p=endpoint(f,plan,furniture);
 if(p.z===null)return null;
 const x=(jack-(spec.count+1)/2)*spec.pitch*f.w/158;
 const local=[f.flip?-x:x,f.d/2,(spec.center/25-.5)*P().height(f)];
 const delta=pose.rotate(pose.multiply(f.pose3D??[0,0,0,1],pose.axis('z',f.rot||0)),local);
 const mm=n=>Math.round(n*1e6)/1e6;
 return {x:mm(p.x+delta[0]),y:mm(p.y+delta[1]),z:mm(p.z+delta[2]),furnitureId:f.id,jack};
}
// Equal trims bisect the turn in the measured plane. The 3D pass then
// handles elevation changes while keeping each plan bend within its angle.
const cornerTrim=150;
const coordinates=['x','y','z'];
const vertical=v=>v[0]===0&&v[1]===0&&v[2]!==0;
const level=v=>v[2]===0&&Math.hypot(v[0],v[1])>0;
function chamfer(points,axes){
 const path=[points[0]],source=[0],reversals=[];
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1];
  const incoming=axes.map(k=>b[k]-a[k]),outgoing=axes.map(k=>c[k]-b[k]);
  const ab=Math.hypot(...incoming),bc=Math.hypot(...outgoing);
  const dot=incoming.reduce((sum,v,k)=>sum+v*outgoing[k],0)/(ab*bc);
  if(dot<=-1+1e-8)reversals.push(i);
  // Keep a conduit at the junction where a level run meets a wall riser.
  const wallRiser=axes===coordinates&&((vertical(incoming)&&level(outgoing))||(level(incoming)&&vertical(outgoing)));
  if(b.furnitureId||wallRiser||!Number.isFinite(dot)||dot>1e-9||reversals.at(-1)===i){path.push(b);source.push(i);continue;}
  const trim=Math.min(cornerTrim,ab/3,bc/3);
  const toward=(p,len)=>Object.fromEntries(coordinates.map(k=>[k,b[k]+(p[k]-b[k])*(trim/len)]));
  path.push(toward(a,ab),toward(c,bc));
  source.push(i,i);
 }
 path.push(points.at(-1));
 source.push(points.length-1);
 return {path,source,reversals};
}
function networkPath(points){
 const plan=chamfer(points,['x','y']);
 const spatial=chamfer(plan.path,coordinates);
 return {path:spatial.path,reversals:[...new Set([...plan.reversals,...spatial.reversals.map(i=>plan.source[i])])]};
}
function updateRoutePoints(routes,updates,plan,furniture){
 const byId=new Map(furniture.map(f=>[f.id,f]));
 const changes=new Map(updates.map(u=>[u.id,u.points]));
 if(changes.size!==updates.length)throw Error('线路编号重复');
 const next=routes.map(route=>{
  if(!changes.has(route.id))return route;
  const candidate={...route,points:changes.get(route.id)};
  changes.delete(route.id);
  validateRoutes([candidate]);
  const {points,unresolved,reversals}=routeGeometry(candidate,plan,furniture,byId);
  if(unresolved||reversals.length)throw Error('请修复线路端点或折返：'+route.name);
  candidate.points=points.map((p,i)=>({...candidate.points[i],...p}));
  if(points.some((p,i)=>i&&distance(points[i-1],p)===0))throw Error('线路相邻路径点重合');
  return candidate;
 });
 if(changes.size)throw Error('线路不存在');
 validateRoutes(next);
 return next;
}
function routeGeometry(route,plan,furniture,byId=new Map(furniture.map(f=>[f.id,f]))){
 const points=route.points.map((p,i)=>{
  if(!p.furnitureId)return p;
  const f=byId.get(p.furnitureId);
  if(p.jack!==undefined)return switchJack(f,p.jack,plan,furniture)??{...p,unresolved:true};
  const through=i>0&&i<route.points.length-1;
  if(through&&(!f||!P().supports(f,'networkPort')))return {...p,unresolved:true};
  if(endpointKind(f)!==route.kind)return {...p,unresolved:true};
  const current=endpoint(f,plan,furniture);
  if(through)current.furnitureId=f.id;
  return current.z===null?{...p,x:current.x,y:current.y,unresolved:true}:current;
 });
 const unresolved=points.some(p=>p.unresolved);
 const {path,reversals}=route.kind==='network'&&points.length>2?networkPath(points):{path:points,reversals:[]};
 const length=unresolved||reversals.length?null:path.reduce((sum,p,i)=>i?sum+distance(path[i-1],p):0,0);
 return {points,path,length,unresolved,reversals};
}
const api={overviewLabels,panel,assertEditable,pointName,displayName,renamePoint,purpose,actionTargetLabel,panelActionTargets,lightingControls,lightingKey,lightingSelection,lightingPaths,lightingCurves,controlPairs,switchType,switchGroup,roomFor,pointLocations,points,migratePointNames,supplyParents,powered,supplyLights,testPanelActions,surfaces,place,nearest,snapMount,replacePanel,nearbyPanelCopy,panelRow,normalizePanelGaps,wireKinds,routeLimits,validateRoutes,updateRoutePoints,boxKind,endpointKind,endpoint,switchJack,routeGeometry,conduitDiameters,conduitDefault,conduitProfile};
root.FurnishElectrical=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
