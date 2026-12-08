/* Planar functional regions, including sloping edges and unassigned holes.
 * Exact vertical decomposition, no raster sampling or external dependencies. */
(function(root){
 'use strict';
 const EPS=1e-7,round=v=>Math.round(v*1e6)/1e6,fail=m=>{throw Error(m);};
 const signed=p=>p.reduce((n,a,i)=>{const b=p[(i+1)%p.length];return n+a[0]*b[1]-b[0]*a[1];},0)/2;
 const inside=(p,poly)=>{let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const on=(p,a,b)=>Math.abs(cross(a,b,p))<EPS&&p[0]>=Math.min(a[0],b[0])-EPS&&p[0]<=Math.max(a[0],b[0])+EPS&&p[1]>=Math.min(a[1],b[1])-EPS&&p[1]<=Math.max(a[1],b[1])+EPS;
 const segments=polys=>polys.flatMap(p=>p.map((a,i)=>[a,p[(i+1)%p.length]]).filter(([a,b])=>Math.hypot(a[0]-b[0],a[1]-b[1])>EPS));
 function alignPoint(target,vertices,radius){
  const point=[...target],guides=[];
  for(const axis of [0,1]){const near=vertices.map(p=>({p,d:Math.abs(p[axis]-target[axis])})).filter(v=>v.d<=radius).sort((a,b)=>a.d-b.d)[0];if(near){point[axis]=near.p[axis];guides.push({axis,from:near.p});}}
  return {point,guides,label:guides.length===2?'水平／垂直对齐':guides[0]?.axis===0?'垂直对齐':'水平对齐'};
 }
 function projectSegment(point,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy,t=l2>EPS*EPS?Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/l2)):0;return {point:[a[0]+t*dx,a[1]+t*dy],t};}
 function snapBoundaryPoint(target,{vertices=[],polygons=[],radius=0,anchor=null,orthogonal=false,snap=true}={}){
  const point=[...target],fixed=orthogonal&&anchor?(Math.abs(point[0]-anchor[0])>=Math.abs(point[1]-anchor[1])?1:0):null;
  if(fixed!==null)point[fixed]=anchor[fixed];
  const free=[0,1].filter(axis=>axis!==fixed),guides=fixed===null?[]:[{axis:fixed,from:[...anchor]}],label=fixed===0?'垂直约束':'水平约束';
  if(!snap)return {point,guides,label:fixed===null?'自由移动':label};
  const points=[...vertices,...polygons.flat()],distance=p=>Math.hypot(p[0]-point[0],p[1]-point[1]),compatible=p=>fixed===null||Math.abs(p[fixed]-point[fixed])<1e-6;
  const near=points.filter(compatible).map(p=>({point:[...p],distance:distance(p)})).filter(p=>p.distance<=radius).sort((a,b)=>a.distance-b.distance)[0];
  if(near)return {...near,guides,label:'顶点吸附',kind:'vertex'};
  const edges=[];
  for(const [a,b]of segments(polygons)){let q;if(fixed===null)q=projectSegment(point,a,b).point;else{const delta=b[fixed]-a[fixed],axis=1-fixed;if(Math.abs(delta)<EPS){if(Math.abs(a[fixed]-point[fixed])>1e-6)continue;q=[...point];q[axis]=Math.max(Math.min(a[axis],b[axis]),Math.min(Math.max(a[axis],b[axis]),point[axis]));}else{const t=(point[fixed]-a[fixed])/delta;if(t<0||t>1)continue;q=[...point];q[axis]=a[axis]+t*(b[axis]-a[axis]);}}const d=distance(q);if(d<=radius)edges.push({point:q,distance:d,edge:[a,b]});}
  edges.sort((a,b)=>a.distance-b.distance);if(edges.length)return {...edges[0],guides,label:'边界吸附',kind:'edge'};
  const aligned=alignPoint(point,points,radius);for(const axis of free){const guide=aligned.guides.find(g=>g.axis===axis);if(guide){point[axis]=aligned.point[axis];guides.push(guide);}}
  return {point,guides,label:guides.length===2?'水平／垂直对齐':guides.length?(guides[0].axis===0?'垂直对齐':'水平对齐'):'未吸附',kind:guides.length?'alignment':null};
 }
 function moveOrthogonalVertex(poly,index,target,{closed=true}={}){
  const result=poly.map(p=>[...p]);result[index]=[...target];
  for(const axis of [0,1]){const queue=[index],seen=new Set(queue);while(queue.length){const k=queue.shift();for(let n of [k-1,k+1]){if(closed)n=(n+poly.length)%poly.length;if(n<0||n>=poly.length||seen.has(n)||Math.abs(poly[k][axis]-poly[n][axis])>=1e-6)continue;seen.add(n);result[n][axis]=target[axis];queue.push(n);}}}
  return result;
 }
 function moveBoundaryEdge(poly,index,target,{polygons=[],radius=0,gapRadius=radius,snap=true}={}){
  const a=poly[index],b=poly[(index+1)%poly.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(length<EPS)fail('边线长度无效');
  const t=[dx/length,dy/length],n=[-t[1],t[0]],mid=a.map((v,k)=>(v+b[k])/2);let offset=target.reduce((sum,v,k)=>sum+(v-mid[k])*n[k],0),hit=null;
  const moving=new Set([index,(index+1)%poly.length]),queue=[...moving];while(queue.length){const k=queue.shift();for(const j of [(k+poly.length-1)%poly.length,(k+1)%poly.length])if(!moving.has(j)&&Math.abs((poly[j][0]-a[0])*n[0]+(poly[j][1]-a[1])*n[1])<1e-6){moving.add(j);queue.push(j);}}
  const along=p=>(p[0]-a[0])*t[0]+(p[1]-a[1])*t[1];
  if(snap)for(const [p,q]of segments(polygons)){
   const L=Math.hypot(q[0]-p[0],q[1]-p[1]),rn=[-(q[1]-p[1])/L,(q[0]-p[0])/L],dot=n[0]*rn[0]+n[1]*rn[1],angle=Math.abs((q[0]-p[0])*n[0]+(q[1]-p[1])*n[1])/L;
   // Small imported skew may be corrected only within the pointer's snap band.
   if(angle>Math.max(1e-6,Math.min(.02,2*radius/length)))continue;
   const overlap=Math.min(length,Math.max(along(p),along(q)))-Math.max(0,Math.min(along(p),along(q))),gap=Math.max(0,-overlap);if(gap>gapRadius+EPS)continue;
   const offsets=new Map([...moving].map(i=>[i,((p[0]-poly[i][0])*rn[0]+(p[1]-poly[i][1])*rn[1])/dot])),distance=Math.max(...[...offsets.values()].map(v=>Math.abs(v-offset)));
   if(distance<=radius+EPS&&(!hit||distance<hit.distance-EPS||Math.abs(distance-hit.distance)<=EPS&&gap<hit.gap))hit={distance,gap,offsets,reference:[p,q],separated:overlap<=EPS};
  }
  if(hit)offset=((hit.offsets.get(index)||0)+(hit.offsets.get((index+1)%poly.length)||0))/2;
  const polygon=poly.map((p,i)=>moving.has(i)?p.map((v,k)=>v+n[k]*(hit?hit.offsets.get(i):offset)):[...p]),point=polygon[index].map((v,k)=>(v+polygon[(index+1)%poly.length][k])/2),axis=Math.abs(dx)<EPS?0:Math.abs(dy)<EPS?1:null;
  return {polygon,point,offset,edge:[polygon[index],polygon[(index+1)%poly.length]],reference:hit?.reference,separated:!!hit?.separated,guides:hit&&axis!==null?[{axis,from:point}]:[],kind:hit?'edge':null,label:hit?(hit.separated?'边线对齐吸附':'边界吸附'):'边线平行移动'};
 }
 function boundaryEdgeMeasurements(poly,index,references){
  const a=poly[index],b=poly[(index+1)%poly.length];if(!a||!b)return [];const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(length<EPS)return [];
  const sign=signed(poly)>=0?1:-1,t=[dx/length,dy/length],normal=[t[1]*sign,-t[0]*sign],along=p=>(p[0]-a[0])*t[0]+(p[1]-a[1])*t[1],result=[];
  for(const ref of references){const ring=ref.polygon,orientation=ref.orientation??(signed(ring)>=0?1:-1);for(let i=0;i<ring.length;i++){const p=ring[i],q=ring[(i+1)%ring.length],x=q[0]-p[0],y=q[1]-p[1],L=Math.hypot(x,y);if(L<EPS||Math.abs(x*normal[0]+y*normal[1])/L>1e-6||(y*orientation*normal[0]-x*orientation*normal[1])/L<1-1e-6)continue;
   const lo=Math.max(0,Math.min(along(p),along(q))),hi=Math.min(length,Math.max(along(p),along(q)));if(hi-lo<=EPS)continue;
   const signedGap=(p[0]-a[0])*normal[0]+(p[1]-a[1])*normal[1],gap=Math.abs(signedGap)<1e-6?0:signedGap,from=a.map((v,k)=>v+t[k]*(lo+hi)/2),to=from.map((v,k)=>v+normal[k]*gap);
   result.push({id:ref.id+':'+i,label:ref.label+' · 边 '+(i+1),roomId:ref.roomId,gap,normal,from,to,edge:[a,b],reference:[p,q]});
  }}return result.sort((a,b)=>Math.abs(a.gap)-Math.abs(b.gap)||a.id.localeCompare(b.id));
 }
 function setBoundaryEdgeDistance(poly,index,references,referenceId,distance){
  if(!Number.isFinite(distance)||distance<0)fail('退让尺寸须为非负毫米数值');const m=boundaryEdgeMeasurements(poly,index,references).find(m=>m.id===referenceId);if(!m)fail('参考房间边界已变化，请重新选择');
  const a=poly[index],b=poly[(index+1)%poly.length],target=a.map((v,k)=>(v+b[k])/2+m.normal[k]*(m.gap-distance)),next=moveBoundaryEdge(poly,index,target,{snap:false}).polygon,actual=boundaryEdgeMeasurements(next,index,references).find(m=>m.id===referenceId);if(!actual||Math.abs(actual.gap-distance)>1e-5)fail('退让后边线越过区域，请减小尺寸');return next;
 }
 function intersection(a,b,c,d){const dx=b[0]-a[0],dy=b[1]-a[1],ex=d[0]-c[0],ey=d[1]-c[1],det=dx*ey-dy*ex;if(Math.abs(det)<EPS)return null;
  const t=((c[0]-a[0])*ey-(c[1]-a[1])*ex)/det,u=((c[0]-a[0])*dy-(c[1]-a[1])*dx)/det;
  return t>=-EPS&&t<=1+EPS&&u>=-EPS&&u<=1+EPS?[a[0]+t*dx,a[1]+t*dy]:null;
 }
 function validatePolygon(poly){
  if(!Array.isArray(poly)||poly.length<3||poly.length>100||poly.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>typeof v!=='number'||!Number.isFinite(v))))fail('多边形须包含 3–100 个有效顶点');
  const edges=segments([poly]);if(edges.length!==poly.length)fail('多边形顶点不能重复');
  for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){
   const [a,b]=edges[i],[c,d]=edges[j],adjacent=j===i+1||i===0&&j===edges.length-1;
   if(adjacent){const shared=j===i+1?b:a,other=j===i+1?d:c,prev=j===i+1?a:b;if(on(other,prev,shared)||on(prev,shared,other))fail('多边形边不能折返重叠');continue;}
   if(intersection(a,b,c,d)||on(a,c,d)||on(b,c,d)||on(c,a,b)||on(d,a,b))fail('多边形不能自交或自接触');
  }
  if(Math.abs(signed(poly))<1e-4)fail('多边形面积太小');return poly;
 }
 function decompose(polys,predicate){
  const edges=segments(polys);if(edges.length>2000)fail('功能区轮廓过于复杂，请减少顶点');
  const cuts=polys.flatMap(p=>p.map(v=>v[0]));
  for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){const p=intersection(...edges[i],...edges[j]);if(p)cuts.push(p[0]);}
  const xs=cuts.sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>EPS),pieces=[];
  for(let i=1;i<xs.length;i++){
   const lo=xs[i-1],hi=xs[i],mx=(lo+hi)/2;if(hi-lo<EPS)continue;
   const value=(s,x)=>s[0][1]+(x-s[0][0])*(s[1][1]-s[0][1])/(s[1][0]-s[0][0]);
   const lines=edges.filter(([a,b])=>mx>Math.min(a[0],b[0])&&mx<Math.max(a[0],b[0])).map(s=>({s,y:value(s,mx)})).sort((a,b)=>a.y-b.y).filter((v,i,a)=>!i||v.y-a[i-1].y>EPS);
   let start=null;
   for(let j=1;j<lines.length;j++){
    const occupied=predicate([mx,(lines[j-1].y+lines[j].y)/2]);
    if(occupied&&!start)start=lines[j-1];
    if(start&&(!occupied||j===lines.length-1)){
     const end=occupied?lines[j]:lines[j-1];
     const poly=[[lo,value(start.s,lo)],[hi,value(start.s,hi)],[hi,value(end.s,hi)],[lo,value(end.s,lo)]].map(p=>p.map(round)).filter((p,k,a)=>k===0||Math.hypot(p[0]-a[k-1][0],p[1]-a[k-1][1])>EPS);
     if(poly.length>2&&Math.abs(signed(poly))>EPS)pieces.push(poly);start=null;
    }
   }
  }
  if(pieces.length>10000)fail('功能区拆分过于复杂');return pieces;
 }
 const rectArea=([left,top,right,bottom])=>(right-left)*(bottom-top);
 // Extend a small ledge into a rectangle across its entire shared side.
 // The donor is trimmed along the new rectangle's sides, preserving the exact union.
 function absorbSmallRectangles(rectangles,minArea){
  const valid=rect=>rectArea(rect)>=minArea-EPS;
  while(true){
   let choice;
   for(let i=0;i<rectangles.length&&!choice;i++){
    const small=rectangles[i];
    if(valid(small))continue;
    rectangles.forEach((donor,j)=>{
     for(const edge of [0,1,2,3]){
      const opposite=(edge+2)%4,across=1-edge%2;
      if(i===j||small[edge]!==donor[opposite]||small[across]<donor[across]||small[across+2]>donor[across+2])continue;
      const grown=small.slice(),before=donor.slice(),after=donor.slice();
      grown[edge]=donor[edge];before[across+2]=small[across];after[across]=small[across+2];
      const pieces=[grown,...[before,after].filter(rect=>rectArea(rect)>EPS)];
      if(!pieces.every(valid))continue;
      if(!choice||pieces.length<choice.pieces.length)choice={i,j,pieces};
     }
    });
   }
   if(!choice)return rectangles;
   const {i,j,pieces}=choice;
   rectangles=rectangles.filter((_,index)=>index!==i&&index!==j).concat(pieces);
  }
 }
 // Search alternative cuts through wall-face coordinates, including mixed directions.
 // Cells are used only to index exact coverage. Every candidate is one real rectangle.
 function improveRectangleCover(rings,minArea,fallback){
  const points=rings.flat(),cuts=axis=>[...new Set(points.map(p=>round(p[axis])))].sort((a,b)=>a-b);
  const xs=cuts(0),ys=cuts(1),width=xs.length-1,height=ys.length-1;
  if(width>20||height>20||width*height>256||fallback?.length<=2)return fallback;

  const cells=[],cover=[];
  let full=0n,area=0;
  const grid=ys.slice(0,-1).map((y,j)=>xs.slice(0,-1).map((x,i)=>{
   const point=[(x+xs[i+1])/2,(y+ys[j+1])/2];
   if(!rings.reduce((hit,ring)=>hit!==inside(point,ring),false))return null;
   const cell={index:cells.length,bit:1n<<BigInt(cells.length)};
   cells.push(cell);cover.push([]);full|=cell.bit;
   area+=(xs[i+1]-x)*(ys[j+1]-y);
   return cell;
  }));
  if(!full)return fallback;
  const narrow=Math.sqrt(minArea),score=rect=>{
   const short=Math.min(rect[2]-rect[0],rect[3]-rect[1]);
   // For equal counts, avoid slivers first, then favor concentrating area into larger rectangles.
   return rectArea(rect)**2-(short<narrow?area**2:0);
  };
  let candidateCount=0;
  for(let top=0;top<height;top++){
   const occupied=Array(width).fill(true);
   for(let bottom=top;bottom<height;bottom++){
    for(let x=0;x<width;x++)occupied[x]&&=!!grid[bottom][x];
    for(let left=0;left<width;left++)for(let right=left;right<width&&occupied[right];right++){
     const rect=[xs[left],ys[top],xs[right+1],ys[bottom+1]];
     if(rectArea(rect)<minArea-EPS)continue;
     if(++candidateCount>4096)return fallback;
     const members=[];
     for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)members.push(grid[y][x]);
     const candidate={rect,score:score(rect),mask:members.reduce((mask,cell)=>mask|cell.bit,0n)};
     for(const cell of members)cover[cell.index].push(candidate);
    }
   }
  }
  for(const list of cover)list.sort((a,b)=>b.score-a.score);
  const order=cells.sort((a,b)=>cover[a.index].length-cover[b.index].length);
  const compatible=cover.map(list=>list.reduce((mask,part)=>mask|part.mask,0n));
  const visited=new Map(),parts=[];
  const visitLimit=12000;
  let visits=0,best=fallback,bestCount=best?.length??50,bestScore=best?.reduce((total,rect)=>total+score(rect),0)??-Infinity;
  function search(remaining,quality){
   if(visits++>=visitLimit)return;
   if(!remaining){
    if(parts.length<bestCount||parts.length===bestCount&&quality>bestScore){
     best=parts.map(part=>part.rect);bestCount=parts.length;bestScore=quality;
    }
    return;
   }
   if(parts.length>=bestCount)return;
   const prior=visited.get(remaining);
   if(prior&&(prior.count<parts.length||prior.count===parts.length&&prior.quality>=quality))return;
   visited.set(remaining,{count:parts.length,quality});
   // Cells that no single candidate can cover together each need their own rectangle.
   let unmatched=remaining,minimum=parts.length;
   for(const {bit,index} of order){
    if(!(unmatched&bit))continue;
    if(++minimum>bestCount)return;
    unmatched&=~compatible[index];
   }
   let choices;
   for(const {bit,index} of order){
    if(!(remaining&bit))continue;
    const available=cover[index].filter(part=>(remaining&part.mask)===part.mask);
    if(!available.length)return;
    if(!choices||available.length<choices.length)choices=available;
    if(choices.length===1)break;
   }
   for(const part of choices){
    if(visits>=visitLimit)break;
    parts.push(part);search(remaining^part.mask,quality+part.score);parts.pop();
   }
  }
  search(full,0);
  return best;
 }

 // Merge identical spans across consecutive slabs. Compare both sweep directions.
 function partitionRectangles(rings,minArea){
  if(segments(rings).some(([a,b])=>Math.abs(a[0]-b[0])>EPS&&Math.abs(a[1]-b[1])>EPS))
   fail('自动矩形划分需要水平或垂直的区域边界');
  const transpose=([x,y])=>[y,x];
  const scan=swap=>{
   const path=ringPath(swap?rings.map(ring=>ring.map(transpose)):rings);
   const rectangles=[],lastBySpan=new Map();
   for(const piece of decompose([path],p=>inside(p,path))){
    const [left,top]=piece[0],[right,bottom]=piece[2];
    const key=top+','+bottom,last=lastBySpan.get(key);
    if(last&&last.right===left)last.right=right;
    else{
     const rect={left,top,right,bottom};
     rectangles.push(rect);
     lastBySpan.set(key,rect);
    }
   }
   return rectangles.map(({left,top,right,bottom})=>swap?[top,left,bottom,right]:[left,top,right,bottom]);
  };
  const candidates=[scan(false),scan(true)].map(rects=>absorbSmallRectangles(rects,minArea))
   .filter(rects=>rects.every(rect=>rectArea(rect)>=minArea-EPS));
  const fallback=candidates.sort((a,b)=>a.length-b.length)[0];
  const result=improveRectangleCover(rings,minArea,fallback);
  if(!result)fail('划分后有矩形小于 0.01 m²，请先调整区域边界');
  return result.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
 }
 function outline(pieces){
  const key=p=>p.map(round).join(','),vertical=new Map(),edges=new Map();
  for(const poly of pieces)for(const p of poly){const x=String(round(p[0])),set=vertical.get(x)||new Set();set.add(round(p[1]));vertical.set(x,set);}
  const add=(a,b)=>{if(key(a)===key(b))return;const forward=key(a)+'>'+key(b),back=key(b)+'>'+key(a);if(edges.has(back))edges.delete(back);else edges.set(forward,[a,b]);};
  for(const [a,b]of segments(pieces)){
   if(Math.abs(a[0]-b[0])<EPS){const cuts=[...vertical.get(String(round(a[0])))].filter(y=>y>=Math.min(a[1],b[1])-EPS&&y<=Math.max(a[1],b[1])+EPS).sort((x,y)=>a[1]<b[1]?x-y:y-x);for(let i=1;i<cuts.length;i++)add([a[0],cuts[i-1]],[b[0],cuts[i]]);}
   else add(a,b);
  }
  const outgoing=new Map();for(const [id,e]of edges){const k=key(e[0]),list=outgoing.get(k)||[];list.push({id,e});outgoing.set(k,list);}
  const rings=[];
  while(edges.size){const first=edges.values().next().value,ring=[first[0]];let e=first,steps=0;
   do{edges.delete(key(e[0])+'>'+key(e[1]));ring.push(e[1]);if(key(e[1])===key(ring[0]))break;
    const candidates=(outgoing.get(key(e[1]))||[]).filter(v=>edges.has(v.id)),angle=Math.atan2(e[1][1]-e[0][1],e[1][0]-e[0][0]);
    const turn=v=>(Math.atan2(v.e[1][1]-v.e[0][1],v.e[1][0]-v.e[0][0])-angle+Math.PI*2)%(Math.PI*2);
    candidates.sort((a,b)=>turn(a)-turn(b));if(!candidates.length||++steps>50000)fail('功能区边界无法闭合');e=candidates[0].e;
   }while(true);
   ring.pop();
   // Intersecting rounded sloping edges can leave a microscopic reverse step.
   // Remove only adjacent near-duplicates whose local area is negligible.
   let simplified=true;while(simplified&&ring.length>3){simplified=false;for(let i=0;i<ring.length;i++){const a=ring[(i+ring.length-1)%ring.length],p=ring[i],b=ring[(i+1)%ring.length];if(Math.hypot(p[0]-a[0],p[1]-a[1])<1e-4&&Math.abs(cross(a,p,b))/2<.001){ring.splice(i,1);simplified=true;break;}}}
   const clean=ring.filter((p,i)=>Math.abs(cross(ring[(i+ring.length-1)%ring.length],p,ring[(i+1)%ring.length]))>EPS);
   // Very narrow slabs can place two near-collinear vertices at a corner.
   // Removing both simultaneously must never change the boundary's area.
   const boundary=clean.length>2&&Math.abs(signed(clean)-signed(ring))<1e-4?clean:ring;if(boundary.length>2)rings.push(boundary);
  }
  if(!rings.length)return {poly:[],rings:[],polys:[],at:null};
  // Opposite bridge traversals cancel: legacy point/area queries retain holes
  // and disconnected islands. Renderers use rings; 3D uses convex pieces.
  const root=rings[0][0],poly=[...rings[0],root];for(const ring of rings.slice(1))poly.push(...ring,ring[0],root);
  const largest=pieces.reduce((a,b)=>Math.abs(signed(a))>=Math.abs(signed(b))?a:b),at=largest.reduce((a,p)=>[a[0]+p[0]/largest.length,a[1]+p[1]/largest.length],[0,0]);
  return {poly,rings,polys:pieces,at};
 }
 const area=pieces=>pieces.reduce((n,p)=>n+Math.abs(signed(p)),0);
 function ringPath(rings){if(!rings.length)return [];const start=rings[0][0],poly=[...rings[0],start];for(const ring of rings.slice(1))poly.push(...ring,ring[0],start);return poly;}
 function* sharedBoundary(A,B){
  const other=segments(B);
  for(const [a,b] of segments(A)){
   const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
   const project=p=>((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length;
   for(const [c,d] of other){
    if(Math.abs(cross(a,b,c))/length>=1e-5||Math.abs(cross(a,b,d))/length>=1e-5)continue;
    const cAt=project(c),dAt=project(d);
    const start=Math.max(0,Math.min(cAt,dAt)),end=Math.min(length,Math.max(cAt,dAt));
    if(end-start>1e-5)yield [start,end].map(v=>[a[0]+dx*v/length,a[1]+dy*v/length]);
   }
  }
 }
 function adjacent(A,B){return !sharedBoundary(A,B).next().done;}
 function splitRegion(rings,line){
  if(!Array.isArray(line)||line.length<2||line.length>100||line.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v))))fail('折线须包含 2–100 个有效点');
  const outer=rings.filter(r=>signed(r)>0);if(outer.length!==1)fail('请先选择一个连续区域再用折线拆分');
  const poly=outer[0],project=p=>{let best=null;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy))),q=[a[0]+dx*t,a[1]+dy*t],distance=Math.hypot(q[0]-p[0],q[1]-p[1]);if(!best||distance<best.distance)best={edge:i,t,point:q,distance};}return best;};
  const first=project(line[0]),last=project(line.at(-1));if(first.distance>1e-5||last.distance>1e-5)fail('折线起点和终点必须在所选区域的外边界上');
  const cut=line.map(p=>[...p]);cut[0]=first.point;cut[cut.length-1]=last.point;if(Math.hypot(cut[0][0]-cut.at(-1)[0],cut[0][1]-cut.at(-1)[1])<1e-5)fail('折线起点和终点不能相同');
  const original=ringPath(rings);for(let i=1;i<cut.length;i++){if(Math.hypot(cut[i][0]-cut[i-1][0],cut[i][1]-cut[i-1][1])<1e-5)fail('折线顶点不能重复');if(!inside(cut[i].map((v,k)=>(v+cut[i-1][k])/2),original))fail('折线必须在区域内部，不能跨越孔洞或实际墙体');for(const hole of rings.filter(r=>signed(r)<0))for(const [a,b]of segments([hole]))if(intersection(cut[i-1],cut[i],a,b)||on(a,cut[i-1],cut[i])||on(b,cut[i-1],cut[i]))fail('折线不能跨越区域孔洞');}
  const boundary=[];for(let i=0;i<poly.length;i++){const points=[{t:0,point:poly[i]},...[first,last].filter(p=>p.edge===i)];points.sort((a,b)=>a.t-b.t);for(const p of points)if(!boundary.length||Math.hypot(p.point[0]-boundary.at(-1)[0],p.point[1]-boundary.at(-1)[1])>1e-5)boundary.push(p.point);}
  if(Math.hypot(boundary[0][0]-boundary.at(-1)[0],boundary[0][1]-boundary.at(-1)[1])<1e-5)boundary.pop();
  const index=p=>boundary.findIndex(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<1e-5),start=index(cut[0]),end=index(cut.at(-1)),walk=(a,b)=>{const path=[boundary[a]];for(let i=(a+1)%boundary.length;i!==b;i=(i+1)%boundary.length)path.push(boundary[i]);path.push(boundary[b]);return path;};
  const sides=[walk(start,end).concat(cut.slice(1,-1).reverse()),walk(end,start).concat(cut.slice(1,-1))];sides.forEach(validatePolygon);
  const result=sides.map(side=>outline(decompose([...rings,side],p=>inside(p,original)&&inside(p,side))));
  if(result.some(g=>g.rings.filter(r=>signed(r)>0).length!==1))fail('折线须拆成两个连续区域，请调整路径');
  const combined=result.flatMap(g=>g.polys),difference=area(decompose([...rings,...combined],p=>inside(p,original)!==combined.some(poly=>inside(p,poly))));if(difference>.01||Math.abs(area(combined)-Math.abs(signed(original)))>.1)fail('折线拆分面积校验失败');
  return result;
 }
 const api={boundaryEdgeMeasurements,setBoundaryEdgeDistance,moveBoundaryEdge,alignPoint,projectSegment,snapBoundaryPoint,moveOrthogonalVertex,inside,signed,validatePolygon,decompose,partitionRectangles,outline,area,ringPath,sharedBoundary,adjacent,splitRegion};root.FurnishZoneGeometry=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
