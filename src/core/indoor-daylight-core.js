/* Camera-independent diffuse illumination for the interactive WebGL view. */
(function(root){
'use strict';
const {directionalSkyRadiance,skyReflectionFactor,horizontalSkyIrradiance,groundRadiance,luminance}=root.FurnishLighting||(typeof require==='function'&&require('./lighting-core.js'));
const stride=13, pi=Math.PI, epsilon=.006, halfOne=0x3c00;
const bvhLeafSize=8,bvhBins=12;
const minReflectionOrders=4,maxReflectionOrders=16;
const maxGlossyWindows=8;
const maxFloorSeams=8,floorSeamStep=.10,floorSeamReach=.40;
const maxCachedTransportBytes=8*1024*1024;
const windowPathChunkSize=16384,maxWindowPathSamples=2*1024*1024;
const firstBouncePaneAngle=.03;
const nearCeilingPaneAngle=.25;
const relativeReflectionLimit=.02,absoluteReflectionLimit=.001;
const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const add=(a,b,s)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s];
const sub=(a,b)=>add(a,b,-1);
const mul=(a,b,s=1)=>a.map((v,i)=>v*b[i]*s);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const length=Math.hypot(...a);return length?a.map(v=>v/length):[0,1,0];};
const black=[0,0,0];
function inside(point,poly){
 let result=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [x,z]=poly[i],[X,Z]=poly[j];
  if((z>point[1])!==(Z>point[1])&&point[0]<(X-x)*(point[1]-z)/(Z-z)+x)result=!result;
 }
 return result;
}
function includes(room,x,z){return (room.polys||[room.poly]).some(poly=>inside([x,z],poly));}
function floorSeams(rooms,floors){
 const edges=({poly})=>poly.flatMap((a,i)=>{
  const b=poly[(i+1)%poly.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  return length>.002?[{a,b,direction:b.map((v,j)=>(v-a[j])/length),length}]:[];
 });
 const lines=floors.map(chart=>edges(rooms[chart.floorRoom])),result=[];
 for(const [i,floor] of floors.entries())for(let j=i+1;j<floors.length;j++){
  const other=floors[j];
  if(floor.floorRoom===other.floorRoom||floor.plane!==other.plane||!(floor.windowFloor||other.windowFloor))continue;
  for(const {a,direction:[dx,dz],length} of lines[i])for(const {a:b,b:c} of lines[j]){
   const across=([x,z])=>-dz*(x-a[0])+dx*(z-a[1]);
   if(Math.abs(across(b))>.001||Math.abs(across(c))>.001)continue;
   const along=([x,z])=>dx*(x-a[0])+dz*(z-a[1]);
   const low=Math.max(0,Math.min(along(b),along(c))),high=Math.min(length,Math.max(along(b),along(c)));
   if(high-low<.20)continue;
   const center=[a[0]+dx*(low+high)/2,a[1]+dz*(low+high)/2];
   const side=(chart,sign)=>includes(rooms[chart.floorRoom],center[0]-dz*.02*sign,center[1]+dx*.02*sign);
   if(!(side(floor,1)&&side(other,-1)||side(floor,-1)&&side(other,1)))continue;
   result.push({origin:[a[0]+dx*low,a[1]+dz*low],direction:[dx,dz],length:high-low,plane:floor.plane});
  }
 }
 return result.sort((a,b)=>b.length-a.length);
}
function wallSpanRoom(rooms,axis,plane,low,high){
 if(high-low<1e-6)return 0;
 const across=axis===0?0:1,along=1-across,cuts=[low,high];
 for(const room of rooms)for(const poly of room.polys||[room.poly]){
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   const a=poly[i],b=poly[j];
   if((a[across]>plane)===(b[across]>plane))continue;
   const coordinate=a[along]+(b[along]-a[along])*(plane-a[across])/(b[across]-a[across]);
   if(coordinate>low&&coordinate<high)cuts.push(coordinate);
  }
 }
 cuts.sort((a,b)=>a-b);
 let code=0;
 for(let i=1;i<cuts.length;i++){
  if(cuts[i]-cuts[i-1]<1e-6)continue;
  const middle=(cuts[i]+cuts[i-1])/2;
  const next=1+rooms.findIndex(room=>axis===0?includes(room,plane,middle):includes(room,middle,plane));
  if(!next||code&&code!==next)return 0;
  code=next;
 }
 return code;
}
function openingAdjacentRoom(rooms,{axis,near,far,start,end},side){
 const other=axis===0?2:0,point=[0,0,0];
 const face=side>0?far:near;
 point[other]=(start+end)/2;
 for(const offset of [.025,.09,.18]){
  point[axis]=face+side*offset;
  const room=rooms.findIndex(room=>includes(room,point[0],point[2]));
  if(room>=0)return room;
 }
 return -1;
}
function openingInteriorSide(rooms,opening){
 return Number(openingAdjacentRoom(rooms,opening,1)>=0)-Number(openingAdjacentRoom(rooms,opening,-1)>=0);
}
function exteriorOpenings(rooms,openings){
 return openings.filter(opening=>openingInteriorSide(rooms,opening));
}
function triangles(values){
 const result=[];
 for(let i=0;i<values.length;i+=stride){
  const a=Array.from(values.subarray(i,i+3)),b=Array.from(values.subarray(i+3,i+6)),c=Array.from(values.subarray(i+6,i+9));
  const ab=sub(b,a),ac=sub(c,a),normal=cross(ab,ac);
  if(dot(normal,normal)<1e-16)continue;
  const surface={id:i/stride,normal:unit(normal),color:Array.from(values.subarray(i+9,i+12)),transmit:values[i+12]};
  result.push({surface,a,ab,ac,
   lo:a.map((v,k)=>Math.min(v,b[k],c[k])),hi:a.map((v,k)=>Math.max(v,b[k],c[k]))});
 }
 return result;
}
function emptyBounds(){return {lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]};}
function extendBounds({lo,hi},item){
 for(let axis=0;axis<3;axis++){
  lo[axis]=Math.min(lo[axis],item.lo[axis]);
  hi[axis]=Math.max(hi[axis],item.hi[axis]);
 }
}
function splitArea({lo,hi}){
 const x=hi[0]-lo[0],y=hi[1]-lo[1],z=hi[2]-lo[2];
 return x*y+x*z+y*z;
}
function triangleCenter(item,axis){return item.lo[axis]+item.hi[axis];}
function sortForMedian(items,{lo,hi}){
 const size=sub(hi,lo),axis=size.indexOf(Math.max(...size));
 items.sort((a,b)=>triangleCenter(a,axis)-triangleCenter(b,axis));
 return axis;
}
// Choose the two child bounds with the lowest area-weighted triangle count.
function splitByArea(items){
 let bestCost=Infinity,bestAxis=-1,bestCut=0,bestLow=0,bestScale=0;
 for(let axis=0;axis<3;axis++){
  let low=Infinity,high=-Infinity;
  for(const item of items){
   const center=triangleCenter(item,axis);
   low=Math.min(low,center);high=Math.max(high,center);
  }
  if(high-low<1e-8)continue;
  const scale=bvhBins/(high-low);
  const bins=Array.from({length:bvhBins},()=>({...emptyBounds(),count:0}));
  for(const item of items){
   const bin=bins[Math.min(bvhBins-1,Math.floor((triangleCenter(item,axis)-low)*scale))];
   bin.count++;
   extendBounds(bin,item);
  }
  const prefix=new Float64Array(bvhBins-1),left=emptyBounds(),right=emptyBounds();
  let leftCount=0,rightCount=0;
  for(let i=0;i<bvhBins-1;i++){
   if(bins[i].count){leftCount+=bins[i].count;extendBounds(left,bins[i]);}
   prefix[i]=leftCount?leftCount*splitArea(left):Infinity;
  }
  for(let i=bvhBins-1;i>0;i--){
   if(bins[i].count){rightCount+=bins[i].count;extendBounds(right,bins[i]);}
   const cost=rightCount?prefix[i-1]+rightCount*splitArea(right):Infinity;
   if(cost<bestCost){bestCost=cost;bestAxis=axis;bestCut=i;bestLow=low;bestScale=scale;}
  }
 }
 if(bestAxis<0)return null;
 const left=[],right=[];
 for(const item of items){
  const bin=Math.floor((triangleCenter(item,bestAxis)-bestLow)*bestScale);
  (bin<bestCut?left:right).push(item);
 }
 return left.length&&right.length?{axis:bestAxis,left,right}:null;
}
// Coplanar glass, frames and finish layers can have different materials.
// Keep the old median traversal's priority without storing a second BVH.
function medianTraversalOrder(items){
 const axes=[],order=new Uint32Array(items.reduce((max,item)=>Math.max(max,item.surface.id),0)+1);
 let rank=0;
 function walk(group,node){
  if(group.length<=bvhLeafSize){
   for(const item of group)order[item.surface.id]=rank++;
   return;
  }
  const extent=emptyBounds();
  for(const item of group)extendBounds(extent,item);
  axes[node]=sortForMedian(group,extent);
  const middle=group.length>>1;
  walk(group.slice(0,middle),2*node);
  walk(group.slice(middle),2*node+1);
 }
 walk(items.slice(),1);
 return {axes:Uint8Array.from(axes),order,count:items.length};
}
function precedesTiedHit({axes,order,count},a,b,direction){
 const x=order[a],y=order[b];
 let low=0,high=count,node=1;
 while(high-low>bvhLeafSize){
  const middle=low+((high-low)>>1),left=x<middle;
  if(left!==(y<middle))return left===(direction[axes[node]]>=0);
  if(left){high=middle;node*=2;}
  else{low=middle;node=2*node+1;}
 }
 return x<y;
}
function tree(items,useAreaSplits=false){
 if(!items.length)return null;
 const bounds=[],nodes=[],edges=new Float64Array(items.length*9),surfaces=[];
 const ties=useAreaSplits&&items.length>=128?medianTraversalOrder(items):null;
 // In preorder, a node stores its split axis and two child indices or the
 // negative leaf size and first triangle. Leaf coefficients are contiguous.
 function pack(group,depth){
  const id=bounds.length/6,slot=id*3;
  const extent=emptyBounds();
  for(const item of group)extendBounds(extent,item);
  bounds.push(...extent.lo,...extent.hi);
  if(group.length<=bvhLeafSize){
   nodes[slot]=-group.length;
   nodes[slot+1]=surfaces.length;
   nodes[slot+2]=0;
   for(const {a,ab,ac,surface} of group){
    const offset=surfaces.length*9;
    edges.set(a,offset);
    edges.set(ab,offset+3);
    edges.set(ac,offset+6);
    surfaces.push(surface);
   }
  }else{
   // Bound the depth for geometry with very uneven spatial distributions.
   const split=ties&&group.length>=2*bvhLeafSize&&depth<32?splitByArea(group):null;
   if(split){
    nodes[slot]=split.axis;
    nodes[slot+1]=pack(split.left,depth+1);
    nodes[slot+2]=pack(split.right,depth+1);
   }else{
    nodes[slot]=sortForMedian(group,extent);
    const middle=group.length>>1;
    nodes[slot+1]=pack(group.slice(0,middle),depth+1);
    nodes[slot+2]=pack(group.slice(middle),depth+1);
   }
  }
  return id;
 }
 pack(items,0);
 // Queries are synchronous. Reuse storage for deferred siblings.
 return {bounds:Float64Array.from(bounds),nodes:Int32Array.from(nodes),edges,surfaces,stack:[],ties};
}
function hitsBoundsWithParallelAxis(bounds,at,origin,inverse,limit){
 let near=0,far=limit;
 for(let i=0;i<3;i++){
  const lo=bounds[at+i],hi=bounds[at+3+i];
  if(!Number.isFinite(inverse[i])){
   if(origin[i]<lo-1e-6||origin[i]>hi+1e-6)return false;
   continue;
  }
  const a=(lo-origin[i])*inverse[i],b=(hi-origin[i])*inverse[i];
  near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
  if(near>far+1e-7)return false;
 }
 return true;
}
function hitsBoundsFinite(bounds,at,ox,oy,oz,ix,iy,iz,nx,ny,nz,limit){
 // The ray signs determine the near face once for the entire tree walk.
 const x0=(bounds[at+nx]-ox)*ix,x1=(bounds[at+3-nx]-ox)*ix;
 let near=Math.max(0,x0),far=Math.min(limit,x1);
 if(near>far+1e-7)return false;
 const y0=(bounds[at+ny]-oy)*iy,y1=(bounds[at+5-ny]-oy)*iy;
 near=Math.max(near,y0);far=Math.min(far,y1);
 if(near>far+1e-7)return false;
 const z0=(bounds[at+nz]-oz)*iz,z1=(bounds[at+7-nz]-oz)*iz;
 near=Math.max(near,z0);far=Math.min(far,z1);
 return near<=far+1e-7;
}
function intersect(edges,at,ox,oy,oz,dx,dy,dz,limit){
 const abx=edges[at+3],aby=edges[at+4],abz=edges[at+5];
 const acx=edges[at+6],acy=edges[at+7],acz=edges[at+8];
 const hx=dy*acz-dz*acy,hy=dz*acx-dx*acz,hz=dx*acy-dy*acx;
 const det=abx*hx+aby*hy+abz*hz;
 if(Math.abs(det)<1e-9)return Infinity;
 const sx=ox-edges[at],sy=oy-edges[at+1],sz=oz-edges[at+2],inv=1/det;
 const u=(sx*hx+sy*hy+sz*hz)*inv;
 if(u<0||u>1)return Infinity;
 const qx=sy*abz-sz*aby,qy=sz*abx-sx*abz,qz=sx*aby-sy*abx;
 const v=(dx*qx+dy*qy+dz*qz)*inv;
 if(v<0||u+v>1)return Infinity;
 const distance=(acx*qx+acy*qy+acz*qz)*inv;
 return distance>1e-5&&distance<=limit?distance:Infinity;
}
function closest(bvh,origin,direction,limit){
 if(!bvh)return null;
 const {bounds,nodes,edges,surfaces,stack,ties}=bvh;
 const ox=origin[0],oy=origin[1],oz=origin[2],dx=direction[0],dy=direction[1],dz=direction[2];
 const ix=1/dx,iy=1/dy,iz=1/dz;
 const finite=Number.isFinite(ix)&&Number.isFinite(iy)&&Number.isFinite(iz);
 const inverse=finite?null:[ix,iy,iz];
 const nx=ix<0?3:0,ny=iy<0?4:1,nz=iz<0?5:2;
 let nearest=-1,distance=limit,node=0,depth=0;
 while(node>=0){
  if(finite?hitsBoundsFinite(bounds,6*node,ox,oy,oz,ix,iy,iz,nx,ny,nz,distance):hitsBoundsWithParallelAxis(bounds,6*node,origin,inverse,distance)){
   const at=3*node,axis=nodes[at];
   if(axis<0){
    const first=nodes[at+1],end=first-axis;
    for(let i=first;i<end;i++){
     const t=intersect(edges,9*i,ox,oy,oz,dx,dy,dz,distance);
     if(t<distance){nearest=i;distance=t;}
     else if(ties&&nearest>=0&&t===distance&&precedesTiedHit(ties,surfaces[i].id,surfaces[nearest].id,direction))nearest=i;
    }
   }else{
    const forward=direction[axis]>=0;
    stack[depth++]=nodes[at+(forward?2:1)];
    node=nodes[at+(forward?1:2)];
    continue;
   }
  }
  node=depth?stack[--depth]:-1;
 }
 return nearest<0?null:{triangle:surfaces[nearest],distance};
}
function surfaceCache(bvh){
 const cells=new Map();
 return (key,point,normal,compute)=>{
  const origin=add(point,normal,epsilon),entries=cells.get(key);
  if(entries)for(const entry of entries){
   const path=sub(entry.origin,origin),distance=Math.hypot(...path);
   // Points in one spatial cell can lie across a partition or pane.
   if(distance<1e-5||!closest(bvh,origin,path.map(value=>value/distance),distance))return entry.value;
  }
  const value=compute(origin),entry={origin,value};
  if(entries)entries.push(entry);
  else cells.set(key,[entry]);
  return value;
 };
}
function trace(bvh,origin,direction,limit=120){
 let transmission=1;
 for(let pane=0;pane<10;pane++){
  const hit=closest(bvh,origin,direction,limit);
  if(!hit)return {transmission};
  const point=add(origin,direction,hit.distance),triangle=hit.triangle;
  if(!triangle.transmit)return {triangle,point,transmission};
  transmission*=triangle.transmit;
  if(transmission<.003)return {triangle,point,transmission:0};
  origin=add(point,direction,epsilon);
  limit-=hit.distance+epsilon;
  if(limit<=0)return {transmission};
 }
 return {transmission:0};
}
function samples(n){
 const result=[];
 for(let i=0;i<n;i++){
  const y=1-2*(i+.5)/n,angle=pi*(3-Math.sqrt(5))*i,r=Math.sqrt(1-y*y);
  result.push([r*Math.cos(angle),y,r*Math.sin(angle)]);
 }
 return result;
}
const bounceRays=samples(56);
// Integrating unit radiance over any cardinal hemisphere yields pi. Correct
// the finite directions so repeated diffuse transport cannot amplify it.
const bounceWeights=axes.map(axis=>pi/bounceRays.reduce((sum,direction)=>sum+Math.max(0,dot(axis,direction)),0));
// Off-diagonal terms of the second angular moment for clamped-cosine
// irradiance. Remove the finite sample set's residual for a constant field.
const crossMoments=([x,y,z])=>[x*y,x*z,y*z],crossMomentScale=15/16;
const bounceCrossWeights=bounceRays.map(crossMoments);
const meanCross=bounceCrossWeights.reduce((mean,values)=>add(mean,values,1/bounceRays.length),[0,0,0]);
const crossScale=crossMomentScale*(4*pi/bounceRays.length);
for(const weights of bounceCrossWeights)for(let i=0;i<3;i++)weights[i]=(weights[i]-meanCross[i])*crossScale;
const receiverPhaseCount=8,receiverPhaseTurn=.7548776662466927;
const receiverRays=axes.map(normal=>{
 const tangent=unit(cross(normal,Math.abs(normal[1])>.5?axes[0]:axes[2])),bitangent=cross(normal,tangent);
 const count=normal[1]?48:32;
 return Array.from({length:receiverPhaseCount},(_,phase)=>{
  const radialOffset=(phase+.5)/receiverPhaseCount,rotation=2*pi*receiverPhaseTurn*phase;
  return Array.from({length:count},(_,i)=>{
   const u=(i+radialOffset)/count,angle=pi*(3-Math.sqrt(5))*i+.333+rotation;
   const rise=Math.sqrt(1-u),radius=Math.sqrt(u);
   return normal.map((n,j)=>n*rise+radius*(tangent[j]*Math.cos(angle)+bitangent[j]*Math.sin(angle)));
  });
 });
});
function seatContactMask(receiver,blocker,bounds,receiverTop,width,height){
 const seat=tree(triangles(receiver)),pillow=tree(triangles(blocker));
 if(!seat||!pillow)return null;
 const [x0,z0,x1,z1]=bounds,data=new Uint8Array(width*height),rays=receiverRays[2][0],box=pillow.bounds;
 for(let row=0;row<height;row++)for(let col=0;col<width;col++){
  const point=[x0+(x1-x0)*(col+.5)/width,receiverTop+epsilon,z0+(z1-z0)*(row+.5)/height];
  const seatHit=closest(seat,point,axes[3],receiverTop-seat.bounds[1]+2*epsilon);
  if(!seatHit||seatHit.triangle.normal[1]<.75)continue;
  point[1]-=seatHit.distance-epsilon;
  const gap=Math.hypot(Math.max(0,box[0]-point[0],point[0]-box[3]),Math.max(0,box[2]-point[2],point[2]-box[5]));
  // Only the nearby part of the blocker belongs in this contact term.
  // The room light field already accounts for broad shadows.
  const fade=clamp((.22-gap)/.11,0,1);
  if(!fade)continue;
  let blocked=0,total=0;
  for(const ray of rays){
   const weight=Math.max(0,dot(seatHit.triangle.normal,ray))/ray[1];
   total+=weight;
   if(weight&&closest(pillow,point,ray,.35))blocked+=weight;
  }
  data[col+row*width]=Math.round(255*(blocked/total)*fade*fade*(3-2*fade));
 }
 return data;
}
const hitStride=3,probeHitStride=bounceRays.length*hitStride;
function recordHits(scene,point,rays,hits,start){
 for(let i=0;i<rays.length;i++){
  const d=rays[i],at=start+i*hitStride,hit=trace(scene.bvh,point,d);
  if(hit.triangle&&hit.transmission>0){
   const sign=dot(hit.triangle.normal,d)>0?-1:1;
   // A probe or chart texel already determines the ray origin and direction.
   hits[at]=sign*(hit.triangle.id+1);
   hits[at+1]=dot(sub(hit.point,point),d);
   hits[at+2]=hit.transmission;
  }else hits[at]=0;
 }
}
function portal({axis,plane,start,end,bottom,top,frame}){
 const other=axis===0?2:0;
 const wide=end-start>=top-bottom;
 function cells(columns,rows,left=start,right=end,lower=bottom,upper=top,staggered=false){
  const result=[];
  for(let i=0;i<columns;i++)for(let j=0;j<rows;j++){
   const u=left+(right-left)*i/columns,U=left+(right-left)*(i+1)/columns;
   const v=lower+(upper-lower)*j/rows,V=lower+(upper-lower)*(j+1)/rows;
   const point=[0,(v+V)/2,0];point[axis]=plane;point[other]=(u+U)/2;
   if(staggered){
    point[other]=u+(U-u)*(j+.5)/rows;
    point[1]=V-(V-v)*(i+.5)/columns;
   }
   const section=Number(i>=columns/2)+2*Number(j>=rows/2);
   const split=wide?start+(end-start)*(i<columns/2?.25:.75):bottom+(top-bottom)*(j<rows/2?.25:.75);
   result.push({axis,other,plane,u,U,v,V,point,section,wide,split});
  }
  return result;
 }
 // The diffuse integral and the glossy visibility atlas share these samples.
 // An even grid keeps each cell within one quadrant while the longer edge
 // gets more samples, using eight rays at distance and 24 near the opening.
 const [cols,rows,nearCols,nearRows]=wide?[4,2,6,4]:[2,4,4,6];
 const coarse=cells(cols,rows),fine=cells(nearCols,nearRows);
 // Offset neighboring rays across each pane for directly lit surfaces,
 // including surfaces that send their first reflection into the room.
 const long=clamp(Math.ceil(Math.max(end-start,top-bottom)/.34),4,8);
 const short=clamp(Math.ceil(Math.min(end-start,top-bottom)/.34),2,4);
 const [surfaceCols,surfaceRows]=wide?[long,short]:[short,long];
 let surfacePanes=[{columns:surfaceCols,left:start,right:end,lower:bottom,upper:top}];
 if(frame){
  // Integrate the clear panes for surface lighting. A thin fixed mullion
  // can fall between all of the full aperture's midpoint rays.
  const center=(start+end)/2,midHeight=(bottom+top)/2;
  const right=Math.min(end,center+frame.edges[1]);
  const lower=Math.max(bottom,midHeight+frame.edges[2]),upper=Math.min(top,midHeight+frame.edges[3]);
  let left=Math.max(start,center+frame.edges[0]);
  const panes=[];
  for(const [lo,hi] of [...frame.mullions].sort((a,b)=>a[0]-b[0])){
   const edge=Math.min(right,center+lo);
   if(edge>left)panes.push([left,edge]);
   left=Math.max(left,center+hi);
  }
  if(right>left)panes.push([left,right]);
  if(upper>lower&&panes.length){
   surfacePanes=panes.map(([left,right])=>({
    columns:Math.max(1,Math.round(surfaceCols*(right-left)/(end-start))),left,right,lower,upper
   }));
  }
 }
 const samplePanes=scale=>surfacePanes.flatMap(({columns,left,right,lower,upper})=>
  cells(scale*columns,scale*surfaceRows,left,right,lower,upper,true));
 const surfaceSamples=samplePanes(1);
 // Near a ceiling, beams and window heads can cut across a pane cell.
 // Keep the staggered pattern when sampling the same panes more densely.
 const ceilingSamples=samplePanes(2);
 return {axis,other,plane,u:start,U:end,v:bottom,V:top,frame,coarse,fine,surfaceSamples,ceilingSamples};
}
function rectangleSolidAngle(d,x,X,y,Y){
 const d2=d*d,x2=x*x,X2=X*X,y2=y*y,Y2=Y*Y;
 // Meter-scale inputs can share the squared offsets at all four corners.
 // Keep hypot's scaled evaluation for extreme custom coordinates.
 if(d2>=2**-1022&&Number.isFinite(d2+x2+X2+y2+Y2)){
  return Math.abs(Math.atan2(X*Y,d*Math.sqrt(d2+X2+Y2))-Math.atan2(x*Y,d*Math.sqrt(d2+x2+Y2))
   -Math.atan2(X*y,d*Math.sqrt(d2+X2+y2))+Math.atan2(x*y,d*Math.sqrt(d2+x2+y2)));
 }
 const corner=(u,v)=>Math.atan2(u*v,d*Math.hypot(d,u,v));
 return Math.abs(corner(X,Y)-corner(x,Y)-corner(X,y)+corner(x,y));
}
function solidAngle(sample,point){
 const {axis,other,plane,u,U,v,V}=sample,d=Math.abs(plane-point[axis]);
 return d<.012?0:rectangleSolidAngle(d,u-point[other],U-point[other],v-point[1],V-point[1]);
}
function decodeGroundProfile(profile){
 if(!profile)return null;
 const {width,height,offset,range,rgb8}=profile;
 const data=Uint8Array.from(atob(rgb8),c=>c.charCodeAt(0));
 return data.length===3*width*height?{width,height,offset,range,data}:null;
}
function connectOpenRoomProbes(scene){
 const {grids,owners,nx,ny,nz,origin,step,bvh}=scene,cells=nx*nz;
 for(const [room,grid] of grids.entries()){
  if(!grid.points.length)continue;
  for(let cell=0;cell<cells;cell++){
   const other=owners[cell],neighbor=grids[other];
   if(other===room||!neighbor?.points.length||Math.abs(neighbor.room.bottom-grid.room.bottom)>.035)continue;
   const home=grid.points[grid.nearest[cell]],guest=neighbor.points[neighbor.nearest[cell]];
   if(Math.abs(home.x-guest.x)>1||Math.abs(home.z-guest.z)>1)continue;
   const dx=guest.px-home.px,dz=guest.pz-home.pz,hops=Math.ceil(Math.hypot(dx,dz)/.02);
   // A shared layout line has no wall-width gap in the room mask. Do not
   // interpret a narrow doorway cut into separate wall faces as that line.
   let contiguous=true;
   for(let i=1;i<hops;i++){
    const t=i/hops,at=probeGrid(scene,[home.px+dx*t,0,home.pz+dz*t]);
    if(at!==grid&&at!==neighbor){contiguous=false;break;}
   }
   if(!contiguous)continue;
   for(let level=0;level<ny;level++){
    const y=probeY(grid.room,home,origin,step,level),Y=probeY(neighbor.room,guest,origin,step,level);
    if(Math.abs(Y-y)>.075)continue;
    const distance=Math.hypot(dx,Y-y,dz);
    if(distance<=epsilon)continue;
    const d=[dx/distance,(Y-y)/distance,dz/distance];
    // Include surfaces that coincide with either probe instead of treating
    // the open ends of the segment as gaps in a thin pane.
    const visibility=trace(bvh,add([home.px,y,home.pz],d,-.002),d,distance+.004);
    if(visibility.triangle||visibility.transmission<.999)continue;
    grid.sharedProbes??=new Int32Array(ny*cells).fill(-1);
    grid.sharedProbes[cell+level*cells]=neighbor.offset+level*neighbor.points.length+neighbor.nearest[cell];
   }
  }
 }
}
function prepare({rooms,openings,floorDoorways=[],geometry,solids=[],ceilings=[],floorTriangles=0,furnitureTriangleStart=Infinity,bounds,ground,groundProfile,maxTextureSize=256,receivers,windowDetail=false}){
 const [minX,minZ,maxX,maxZ]=bounds;
 const minY=Math.min(...rooms.map(r=>r.bottom)),maxY=Math.max(...rooms.map(r=>r.top));
 const maxRoomCount=Math.min(254,Math.floor(maxTextureSize/2));
 if(!rooms.length||rooms.length>maxRoomCount)return null;
 // Leave guard cells on the sides and pack six directions along X, rooms along Y.
 const ideal=.48;
 const nx=clamp(Math.ceil((maxX-minX)/ideal)+2,3,Math.floor(maxTextureSize/6));
 const nz=clamp(Math.ceil((maxZ-minZ)/ideal)+2,3,maxTextureSize);
 const ny=clamp(Math.ceil((maxY-minY)/.55)+1,2,Math.floor(maxTextureSize/rooms.length));
 const sx=(maxX-minX)/Math.max(1,nx-2),sz=(maxZ-minZ)/Math.max(1,nz-2),sy=(maxY-minY)/Math.max(1,ny-1);
 if(!(sx>0&&sz>0&&sy>0)||nx*nz*ny*rooms.length>180000)return null;
 const origin=[minX-sx/2,minY,minZ-sz/2],step=[sx,sy,sz];
 const mw=clamp(Math.ceil((maxX-minX)/.035),16,512),mh=clamp(Math.ceil((maxZ-minZ)/.035),16,512);
 const mask=new Uint8Array(mw*mh*4),fallback=rooms.map(()=>null);
 const floorCodes=rooms.map(room=>Math.round((room.bottom-minY)/(maxY-minY)*65535));
 const roomAt=(x,z)=>rooms.findIndex(r=>includes(r,x,z));
 const maskDx=(maxX-minX)/mw,maskDz=(maxZ-minZ)/mh;
 for(let z=0;z<mh;z++)for(let x=0;x<mw;x++){
  const px=minX+maskDx*(x+.5),pz=minZ+maskDz*(z+.5),r=roomAt(px,pz);
  if(r>=0){
   const offset=(x+z*mw)*4,height=floorCodes[r];
   mask[offset]=r+1;mask[offset+1]=height>>8;mask[offset+2]=height&255;
   fallback[r]??=[px,pz];
  }
 }
 // Assign the physical doorway floor to its adjoining room for shading.
 // Probe placement and apertures still use the original room polygons.
 for(const {owner,poly} of floorDoorways){
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);
  const x0=Math.max(0,Math.floor((Math.min(...xs)-minX)/maskDx)),x1=Math.min(mw-1,Math.floor((Math.max(...xs)-minX)/maskDx));
  const z0=Math.max(0,Math.floor((Math.min(...zs)-minZ)/maskDz)),z1=Math.min(mh-1,Math.floor((Math.max(...zs)-minZ)/maskDz));
  const height=floorCodes[owner];
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
   const offset=4*(x+z*mw);
   if(mask[offset]||!inside([minX+maskDx*(x+.5),minZ+maskDz*(z+.5)],poly))continue;
   mask[offset]=owner+1;mask[offset+1]=height>>8;mask[offset+2]=height&255;
  }
 }
 const owners=new Int16Array(nx*nz);
 for(let z=0;z<nz;z++)for(let x=0;x<nx;x++)owners[x+z*nx]=roomAt(origin[0]+x*sx,origin[2]+z*sz);
 let samples=0;
 const grids=rooms.map((room,r)=>{
  const points=[];
  for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
   if(owners[x+z*nx]===r)points.push({x,z,px:origin[0]+x*sx,pz:origin[2]+z*sz});
  }
  if(!points.length&&fallback[r])points.push({x:0,z:0,px:fallback[r][0],pz:fallback[r][1]});
  const nearest=new Int16Array(nx*nz).fill(-1);
  for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
   let min=Infinity;
   for(let i=0;i<points.length;i++){
    const p=points[i],distance=(p.x-x)**2+(p.z-z)**2;
    if(distance<min){min=distance;nearest[x+z*nx]=i;}
   }
  }
  const offset=samples;
  samples+=ny*points.length;
  return {room,points,nearest,roomCode:r+1,offset,sharedProbes:null};
 });
 const mesh=triangles(geometry);
 const meshById=[],byId=[];
 for(const triangle of mesh){
  const {surface}=triangle;
  meshById[surface.id]=triangle;
  byId[surface.id]=surface;
 }
 // Sample on the occupied side of dropped ceilings. The nominal room height
 // can still describe the structural slab and leave the highest probe above the panel.
 const roof=tree(ceilings.flatMap(([start,end])=>meshById.slice(start,end).filter(triangle=>triangle&&!triangle.surface.transmit)));
 if(roof)for(const {room,points} of grids)for(const point of points){
  const base=room.bottom+.07;
  const hit=closest(roof,[point.px,base,point.pz],axes[2],room.top-base+.001);
  if(hit)point.ceiling=base+hit.distance;
 }
 const portals=exteriorOpenings(rooms,openings).map(portal);
 const area=o=>(o.U-o.u)*(o.V-o.v);
 const glossyWindows=[...portals].sort((a,b)=>area(b)-area(a)).slice(0,Math.min(maxGlossyWindows,Math.floor(maxTextureSize/nx)));
 glossyWindows.forEach((opening,i)=>opening.glossIndex=i);
 const wallCovers=solids.filter(solid=>solid.exactBox);
 const scene={bvh:tree(mesh,true),byId,solids,wallCovers,furnitureTriangleStart,grids,owners,origin,step,nx,ny,nz,mask,mw,mh,bounds,ground,
  groundProfile:decodeGroundProfile(groundProfile),portals,glossyWindows,receivers,maxTextureSize,windowDetail,samples,sharedRoomProbesReady:false};
 if(receivers){
  const floor=tree(meshById.slice(0,floorTriangles).filter(triangle=>triangle&&!triangle.surface.transmit&&triangle.surface.normal[1]>.99));
  if(roof||floor)scene.receivers={...receivers,charts:receivers.charts.map(chart=>wallJunctions(scene,chart,roof,floor))};
  if(floor&&receivers.seams?.length)scene.floorSeams=openFloorSeams(scene,receivers.seams,floor);
 }
 return scene;
}
function floorSeamPoint({origin:[x,z],direction:[dx,dz],plane},along,across){
 return [x+dx*along-dz*across,plane+epsilon,z+dz*along+dx*across];
}
function openFloorSeams(scene,seams,floor){
 const supported=point=>!!closest(floor,point,axes[3],2*epsilon);
 const clear=(a,b)=>{
  const direction=unit(sub(b,a)),distance=Math.hypot(...sub(b,a));
  const path=trace(scene.bvh,a,direction,distance);
  return !path.triangle&&path.transmission===1;
 };
 return seams.flatMap(seam=>{
  const {cols,rows,length}=seam,usable=new Uint8Array(cols*rows);
  for(let c=0;c<cols;c++){
   const along=Math.min(length-.002,c*floorSeamStep+.002);
   const a=floorSeamPoint(seam,along,-.025),b=floorSeamPoint(seam,along,.025);
   if(!supported(a)||!supported(b)||!clear(add(a,axes[2],.02),add(b,axes[2],.02)))continue;
   const center=floorSeamPoint(seam,along,0);
   for(let r=0;r<rows;r++){
    const point=floorSeamPoint(seam,along,r*floorSeamStep-floorSeamReach);
    if(supported(point)&&clear(add(center,axes[2],.02),add(point,axes[2],.02)))usable[c+r*cols]=1;
   }
  }
  return usable.some(Boolean)?[{...seam,usable}]:[];
 });
}
function fixtureSamples({rects=[],spots=[]}={}){
 const cells=span=>span<.05?1:clamp(Math.ceil(span/.30),2,16);
 const panels=rects.flatMap(({position,u,v,normal,width,height,radiance,color})=>{
  const nx=cells(width),ny=cells(height),dx=width/nx,dy=height/ny,patches=[];
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)patches.push({position:add(add(position,u,dx*(x+.5)-width/2),v,dy*(y+.5)-height/2),
   normal,color,u,v,radiance,halfWidth:dx/2,halfHeight:dy/2,power:radiance*width*height});
  return patches;
 });
 return panels.concat(spots.map(({position,target,color,intensity,angle,penumbra,distance})=>({position,
  normal:unit(sub(target,position)),color,power:intensity,cutoff:Math.cos(angle),full:Math.cos(angle*(1-penumbra)),distance})));
}
function fixtureEnergy(scene,sources,p,n){
 const energy=[0,0,0];
 for(const source of sources){
  const offset=sub(source.position,p),length2=dot(offset,offset);
  if(length2<.0004||source.power<.0015*length2||dot(n,offset)<=0)continue;
  const distance=Math.sqrt(length2),direction=offset.map(value=>value/distance);
  const facing=-dot(source.normal,direction);
  let irradiance;
  if(source.cutoff!==undefined){
   if(facing<=source.cutoff||source.distance>0&&distance>=source.distance)continue;
   const fade=source.full===source.cutoff?1:clamp((facing-source.cutoff)/(source.full-source.cutoff),0,1);
   const range=source.distance>0?Math.max(0,1-(distance/source.distance)**4):1;
   irradiance=source.power*fade*fade*(3-2*fade)*range*range/length2;
  }else{
   const depth=-dot(source.normal,offset);
   if(depth<=0)continue;
   const x=dot(source.u,offset),y=dot(source.v,offset);
   irradiance=source.radiance*rectangleSolidAngle(depth,x-source.halfWidth,x+source.halfWidth,y-source.halfHeight,y+source.halfHeight);
  }
  if(irradiance<=0)continue;
  const hit=trace(scene.bvh,p,direction,distance-epsilon);
  if(!hit.triangle)emit(energy,source.color,dot(n,direction)*hit.transmission*irradiance);
 }
 return energy;
}
function windowPathCode(bvh,point,direction){
 const hit=trace(bvh,point,direction);
 return hit.triangle?0:Math.round(hit.transmission*65535);
}
function windowPathCache(cached,keep){
 const chunks=cached?.chunks??[];
 let cursor=0,closed=false;
 return {
  transmission(bvh,point,direction){
   if(closed)return windowPathCode(bvh,point,direction)/65535;
   const index=cursor++,chunk=Math.floor(index/windowPathChunkSize),offset=index%windowPathChunkSize;
   if(cached&&index<cached.count)return chunks[chunk][offset]/65535;
   const code=windowPathCode(bvh,point,direction);
   if(keep&&index<maxWindowPathSamples){
    chunks[chunk]??=new Uint16Array(windowPathChunkSize);
    chunks[chunk][offset]=code;
   }
   return code/65535;
  },
  snapshot(budget){
   if(cached&&cursor!==cached.total)throw Error('Window visibility cache lost synchronization');
   // Receiver rays may reuse the incident-light samples, but their visibility
   // comes after the ordered probe path stream and does not extend it.
   closed=true;
   if(!keep||!chunks.length)return null;
   // Direct window samples for the receiver atlas follow the volume. A
   // small budget still preserves the most frequently reused prefix.
   const chunkBytes=windowPathChunkSize*Uint16Array.BYTES_PER_ELEMENT;
   chunks.length=Math.min(chunks.length,Math.max(0,Math.floor(budget/chunkBytes)));
   return chunks.length?{chunks,count:Math.min(cursor,chunks.length*windowPathChunkSize),total:cursor,bytes:chunks.length*chunkBytes}:null;
  }
 };
}
function sampleGroundProfile({width,height,offset,range,data},direction,gain){
 // The HDR uses the same wrapped azimuth as the WebGL horizon panorama.
 const azimuth=offset+Math.atan2(direction[2],direction[0])/(2*Math.PI);
 const x=(azimuth-Math.floor(azimuth))*width-.5;
 const y=clamp(height*Math.asin(-direction[1])*2/Math.PI-.5,0,height-1);
 const col=Math.floor(x),row=Math.floor(y);
 const left=(col+width)%width,right=(left+1)%width,bottom=Math.min(row+1,height-1);
 const u=x-col,v=y-row,scale=gain*range/255;
 const a=3*(row*width+left),b=3*(row*width+right),c=3*(bottom*width+left),d=3*(bottom*width+right);
 return [0,1,2].map(i=>scale*((data[a+i]*(1-u)+data[b+i]*u)*(1-v)+(data[c+i]*(1-u)+data[d+i]*u)*v));
}
const groundSkyRays=Array.from({length:48},(_,i)=>{
 const y=Math.sqrt((i+.5)/48),r=Math.sqrt(1-y*y),angle=pi*(3-Math.sqrt(5))*i;
 return [r*Math.cos(angle),y,r*Math.sin(angle)];
});
const localGroundReach=13;
function groundSkySampler(scene,sky,fullSky){
 const spacing=.30,[minX,minZ,maxX]=scene.bounds;
 const x0=minX-spacing/2,z0=minZ-spacing/2;
 const width=Math.ceil((maxX-minX+2*localGroundReach)/spacing)+6;
 const losses=new Map();
 let weights;
 function node(col,row){
  const key=row*width+col,cached=losses.get(key);
  if(cached)return cached;
  const point=[x0+col*spacing,scene.ground+epsilon,z0+row*spacing],loss=[0,0,0];
  for(let i=0;i<groundSkyRays.length;i++){
   const hit=trace(scene.bvh,point,groundSkyRays[i]),blocked=hit.triangle?1:1-hit.transmission;
   if(blocked)for(let c=0;c<3;c++)loss[c]+=blocked*weights[i][c];
  }
  losses.set(key,loss);
  return loss;
 }
 return (point,outside)=>{
  if(!scene.bvh||outside>=localGroundReach)return fullSky;
  if(!weights){
   const incoming=groundSkyRays.map(sky),total=[0,0,0];
   for(const rgb of incoming)for(let c=0;c<3;c++)total[c]+=rgb[c];
   // Equal cosine-weighted directions preserve the calibrated unobstructed irradiance.
   weights=incoming.map(rgb=>rgb.map((value,c)=>total[c]?value*fullSky[c]/total[c]:0));
  }
  const x=(point[0]-x0)/spacing,z=(point[2]-z0)/spacing,col=Math.floor(x),row=Math.floor(z),u=x-col,v=z-row;
  const lowerLeft=node(col,row),lowerRight=node(col+1,row),upperLeft=node(col,row+1),upperRight=node(col+1,row+1);
  const fade=clamp((localGroundReach-outside)/4,0,1),gain=fade*fade*(3-2*fade);
  return fullSky.map((value,c)=>{
   const a=lowerLeft[c]*(1-u)+lowerRight[c]*u,b=upperLeft[c]*(1-u)+upperRight[c]*u;
   return Math.max(0,value-gain*(a*(1-v)+b*v));
  });
 };
}
function evaluator(scene,light,sources,windowPaths,windowDetailOffset=0,onlyFixtures=false){
 const sun=unit(light.direction);
 const sky=d=>directionalSkyRadiance(light,d[0],d[1],d[2],dot(d,sun));
 const skyAtGround=light.skyIrradiance??horizontalSkyIrradiance(light);
 const visibleGroundSky=groundSkySampler(scene,sky,skyAtGround);
 const openGround=groundRadiance(skyAtGround,light.sunColor.map(c=>c*light.sun*Math.max(0,sun[1])));
 const groundGain=luminance(openGround),[minX,minZ,maxX,maxZ]=scene.bounds;
 const sunEnergy=(p,n)=>{
  const incidence=Math.max(0,dot(n,sun));
  if(!incidence||!light.sun||sun[1]<=0)return black;
  const hit=trace(scene.bvh,add(p,n,epsilon),sun);
  return hit.triangle?black:light.sunColor.map(c=>c*light.sun*incidence*hit.transmission);
 };
 function environment(p,d,toOpening){
  if(d[1]>=0)return sky(d);
  const t=(scene.ground-p[1])/d[1];
  if(t<=toOpening)return black;
  const point=add(p,d,t);
  const outside=Math.hypot(Math.max(0,minX-point[0],point[0]-maxX),Math.max(0,minZ-point[2],point[2]-maxZ));
  let distant=0;
  if(scene.groundProfile&&light.sky>0){
   // Match the transition between the shadow-receiving ground and the
   // photographed surroundings in the viewport.
   const fade=clamp((outside-4)/(localGroundReach-4),0,1);
   distant=fade*fade*(3-2*fade)*light.sky;
  }
  if(distant>=1)return sampleGroundProfile(scene.groundProfile,d,groundGain);
  // Beyond the modeled surroundings the ground still covers the lower
  // hemisphere. The far field has an unobstructed view of the solar beam.
  const local=t>120?openGround:groundRadiance(visibleGroundSky(point,outside),sunEnergy(point,axes[2]));
  if(!distant)return local;
  const far=sampleGroundProfile(scene.groundProfile,d,groundGain);
  return local.map((value,i)=>value+(far[i]-value)*distant);
 }
 function windowCell(sample,p,n,deposit,tally){
  const d=unit(sub(sample.point,p));
  if(n&&dot(n,d)<=0)return;
  const weight=solidAngle(sample,p);
  if(weight<.00004)return;
  const side=sample.section;
  let lower=0;
  if(tally)tally[sample.section]+=weight;
  if(tally&&windowDetailOffset){
   const {wide,split,u,U,v,V}=sample;
   lower=weight*clamp(wide?(split-u)/(U-u):(split-v)/(V-v),0,1);
   tally[8+side]+=lower;
  }
  const transmission=windowPaths.transmission(scene.bvh,p,d);
  if(transmission>0){
   if(tally){
    const luminance=light.skyAzimuth?skyReflectionFactor(light.skyAzimuth,d[0],d[1],d[2]):1;
    tally[4+side]+=weight*transmission*luminance;
    if(windowDetailOffset)tally[12+side]+=lower*transmission*luminance;
   }
   const distance=(sample.plane-p[sample.axis])/d[sample.axis];
   deposit(environment(p,d,distance),d,weight*transmission);
  }
 }
 function windows(p,n,deposit,visibility,offset,minPaneAngle=Infinity,ceiling=false){
  for(const opening of scene.portals){
   if(n){
    const {axis,other,plane,u,U,v,V}=opening;
    const farSide=n[other]>=0?U:u,farHeight=n[1]>=0?V:v;
    if(n[axis]*(plane-p[axis])+n[other]*(farSide-p[other])+n[1]*(farHeight-p[1])<=0)continue;
   }
   const area=solidAngle(opening,p);
   if(area<.00004)continue;
   let samples=area>=minPaneAngle?opening.surfaceSamples:area>.28?opening.fine:opening.coarse;
   if(ceiling&&area>=nearCeilingPaneAngle)samples=opening.ceilingSamples;
   const tally=visibility&&opening.glossIndex!==undefined?new Float64Array(windowDetailOffset?16:8):null;
   for(const sample of samples){
    const horizon=p[1];
    if(horizon<=sample.v||horizon>=sample.V){
     windowCell(sample,p,n,deposit,tally);continue;
    }
    // A quadrature cell can see different light sources above and below the
    // horizon. Use each segment's solid angle rather than its shared center.
    const point=sample.point.slice();
    point[1]=(sample.v+horizon)/2;
    windowCell({...sample,V:horizon,point},p,n,deposit,tally);
    point[1]=(horizon+sample.V)/2;
    windowCell({...sample,v:horizon,point},p,n,deposit,tally);
   }
   if(tally){
    const index=offset+4*opening.glossIndex;
    for(let i=0;i<4;i++){
     visibility[index+i]=tally[i]>0?Math.round(255*tally[i+4]/tally[i]):0;
     if(windowDetailOffset){
      const low=tally[8+i],high=tally[i]-low;
      if(low>1e-7&&high>1e-7){
       const a=tally[12+i]/low,b=(tally[i+4]-tally[12+i])/high;
       visibility[windowDetailOffset+index+i]=128+Math.round(127*clamp(b-a,-1,1));
      }
     }
    }
   }
  }
 }
 const reuseSurface=surfaceCache(scene.bvh);
 function solarReflection(triangle,p,n){
  const energy=onlyFixtures?black:sunEnergy(p,n);
  return energy===black?black:mul(energy,triangle.color);
 }
 function firstBounce(triangle,p,n,fixtures=false,includeSun=true){
  const key=[triangle.id,dot(n,triangle.normal)>0?1:0,...p.map(v=>Math.floor(v/.26))].join(',');
  const cached=reuseSurface(key,p,n,origin=>{
   let day=black;
   if(!onlyFixtures){
    const energy=[0,0,0];
    // Retain the cheaper aperture integral for distant, low-solid-angle paths.
    windows(origin,n,(c,d,w)=>emit(energy,c,Math.max(0,dot(n,d))*w),null,0,firstBouncePaneAngle);
    day=mul(energy,triangle.color,1/pi);
   }
   return {day,fixture:fixtures?
    mul(fixtureEnergy(scene,sources,origin,n),triangle.color,1/pi):black};
  });
  // A cached window integral can span a solar shadow on the same triangle.
  // Evaluate the direct sun at the actual reflection point.
  const sunlight=includeSun?solarReflection(triangle,p,n):black;
  return sunlight===black?cached:{day:cached.day.map((v,i)=>v+sunlight[i]/pi),fixture:cached.fixture};
 }
 function estimate(point,direct,reflected,fixture,directMoments,dayMoments,fixtureMoments,offset,hits,hitStart,visibility,windowOffset){
  if(direct)windows(point,null,(color,direction,weight)=>{
   deposit(direct,offset,color,direction,weight);
   if(directMoments)depositCrossMoments(directMoments,offset/2,color,crossMoments(direction),weight*crossMomentScale);
  },visibility,windowOffset);
  for(let i=0;i<bounceRays.length;i++){
   const base=hitStart+i*hitStride,signed=hits[base];
   if(!signed)continue;
   const triangle=scene.byId[Math.abs(signed)-1],d=bounceRays[i],surface=add(point,d,hits[base+1]);
   const normal=signed<0?triangle.normal.map(v=>-v):triangle.normal;
   const radiance=firstBounce(triangle,surface,normal,!!fixture),transmission=hits[base+2];
   if(reflected)deposit(reflected,offset,radiance.day,d,transmission,bounceWeights);
   if(dayMoments)depositCrossMoments(dayMoments,offset/2,radiance.day,bounceCrossWeights[i],transmission);
   if(fixture)deposit(fixture,offset,radiance.fixture,d,transmission,bounceWeights);
   if(fixtureMoments)depositCrossMoments(fixtureMoments,offset/2,radiance.fixture,bounceCrossWeights[i],transmission);
  }
 }
 return {estimate,windows,firstBounce,solarReflection};
}
function emit(to,from,weight){for(let i=0;i<3;i++)to[i]+=from[i]*weight;}
function deposit(to,offset,color,direction,weight,normalization,colorOffset=0){
 for(let axis=0;axis<3;axis++){
  const value=direction[axis],face=2*axis+(value<0?1:0),base=offset+face*3;
  const projected=Math.abs(value)*weight*(normalization?.[face]??1);
  for(let channel=0;channel<3;channel++)to[base+channel]+=color[colorOffset+channel]*projected;
 }
}
function depositCrossMoments(to,offset,color,coefficients,weight,colorOffset=0){
 for(let i=0;i<3;i++){
  const projected=coefficients[i]*weight,base=offset+3*i;
  for(let channel=0;channel<3;channel++)to[base+channel]+=color[colorOffset+channel]*projected;
 }
}
function probeY(room,point,origin,step,level){
 const bottom=room.bottom+.07,top=Math.max(bottom,Math.min(room.top,point.ceiling??room.top)-.07);
 return clamp(origin[1]+level*step[1],bottom,top);
}
function probeGrid(scene,point){
 const {bounds:[minX,minZ,maxX,maxZ],grids,mask,mw,mh}=scene;
 const x=Math.floor((point[0]-minX)/(maxX-minX)*mw),z=Math.floor((point[2]-minZ)/(maxZ-minZ)*mh);
 return x>=0&&x<mw&&z>=0&&z<mh?grids[mask[4*(x+z*mw)]-1]:null;
}
function receiverGrid(scene,chart,index,point,normal){
 const code=chart.surfaceRooms?.[index];
 return code?scene.grids[code-1]:probeGrid(scene,add(point,normal,.045));
}
function wallJunctions(scene,chart,roof,floor){
 const {axis,uAxis,plane,face,step,surfacePoints}=chart;
 if(axis===1||!surfacePoints)return chart;
 const normal=axes[face],point=[0,0,0];
 point[axis]=plane;
 let positions;
 for(let i=0;i<surfacePoints.length;i+=2){
  if(!Number.isFinite(surfacePoints[i]))continue;
  point[uAxis]=surfacePoints[i];
  point[1]=surfacePoints[i+1];
  const room=receiverGrid(scene,chart,i/2,point,normal)?.room;
  if(!room)continue;
  const origin=add(point,normal,epsilon);
  let height=point[1];
  if(floor&&height>=room.bottom-step&&height<=room.bottom+epsilon){
   // The wall extends to the raw slab. The first interpolation row must
   // see the actual finished floor from above, including raised areas.
   origin[1]=room.bottom+2*epsilon;
   const hit=closest(floor,origin,axes[3],4*epsilon);
   if(hit)height=origin[1]-hit.distance+2*epsilon;
  }
  if(roof){
   const base=room.bottom+.07;
   origin[1]=base;
   const hit=closest(roof,origin,axes[2],room.top-base+.001);
   const ceiling=hit?base+hit.distance:Infinity;
   if(chart.beamSide&&point[1]>=ceiling-epsilon){
    // The hidden part of a beam side must not darken its exposed edge.
    // Use the nearest occupied point, or discard a fully covered column.
    height=ceiling-2*epsilon;
    if(height<chart.v){
     positions??=surfacePoints.slice();
     positions[i]=positions[i+1]=NaN;
     continue;
    }
   }else if(Math.abs(point[1]-ceiling)<=epsilon)height=ceiling-2*epsilon;
  }
  if(height!==point[1]){
   positions??=surfacePoints.slice();
   positions[i+1]=height;
  }
 }
 return positions?{...chart,surfacePoints:positions}:chart;
}
function gridProbe(grid,cell,layer,probes){
 const shared=grid.sharedProbes?.[cell+layer*grid.nearest.length]??-1;
 return shared>=0&&probes[shared]?shared:grid.offset+layer*grid.points.length+grid.nearest[cell];
}
function surfaceProbes(scene,probes,point,normal,sampleOffset=.055){
 const {origin,step,nx,ny,nz}=scene;
 const indoor=add(point,normal,.055);
 const grid=probeGrid(scene,indoor);
 if(!grid)return null;
 const {room,points,nearest}=grid;
 if(indoor[1]<room.bottom-.02||indoor[1]>room.top+.02||!points.length)return null;
 const deltaOffset=sampleOffset-.055;
 const fractional=indoor.map((value,axis)=>clamp((value+normal[axis]*deltaOffset-origin[axis])/step[axis],0,[nx,ny,nz][axis]-1));
 const base=fractional.map((value,axis)=>Math.min(Math.floor(value),[nx,ny,nz][axis]-2));
 const delta=sub(fractional,base),links=[],diagonal=Math.hypot(...step);
 let total=0;
 function candidate(grid,index,level,limit){
  const {offset,room,points}=grid;
  const probe=offset+level*points.length+index;
  if(!probes[probe])return null;
  const at=[points[index].px,probeY(room,points[index],origin,step,level),points[index].pz];
  const path=sub(at,point),distance=Math.hypot(...path);
  if(dot(path,normal)<epsilon||distance>limit)return null;
  return {probe,path,distance};
 }
 function link({probe,path,distance},weight){
  const direction=path.map(value=>value/distance);
  const hit=trace(scene.bvh,add(point,direction,epsilon),direction,distance-epsilon);
  if(hit.triangle||hit.transmission<=0)return false;
  // Keep the attenuation in the numerator. Normalizing it away would make
  // a glass partition transmit as much bounce as an empty opening.
  total+=weight;
  links.push(probe*18,weight*hit.transmission);
  return true;
 }
 for(let y=0;y<2;y++)for(let z=0;z<2;z++)for(let x=0;x<2;x++){
  const level=base[1]+y,cell=base[0]+x+(base[2]+z)*nx;
  const w=(x?delta[0]:1-delta[0])*(y?delta[1]:1-delta[1])*(z?delta[2]:1-delta[2]);
  if(w<1e-6)continue;
  if(grid.sharedProbes?.[cell+level*nearest.length]>=0){
   const neighbor=scene.grids[scene.owners[cell]];
   const nearby=candidate(neighbor,neighbor.nearest[cell],level,diagonal*1.25);
   if(nearby&&link(nearby,w))continue;
  }
  const nearby=candidate(grid,nearest[cell],level,diagonal*1.25);
  if(nearby)link(nearby,w);
 }
 if(total<=1e-6){
  // Cabinets and soffits can hide the entire interpolation cell. Search
  // one adjacent layer of cells, keeping the same room and ray visibility.
  const alternatives=new Map();
  for(let y=Math.max(0,base[1]-1);y<=Math.min(ny-1,base[1]+2);y++){
   for(let z=Math.max(0,base[2]-1);z<=Math.min(nz-1,base[2]+2);z++){
    for(let x=Math.max(0,base[0]-1);x<=Math.min(nx-1,base[0]+2);x++){
     const nearby=candidate(grid,nearest[x+z*nx],y,diagonal*1.5);
     if(nearby)alternatives.set(nearby.probe,nearby);
    }
   }
  }
  for(const nearby of [...alternatives.values()].sort((a,b)=>a.distance-b.distance)){
   if(link(nearby,1/(nearby.distance*nearby.distance))&&links.length>=6)break;
  }
 }
 if(total<=1e-6)return null;
 for(let i=1;i<links.length;i+=2)links[i]/=total;
 return links;
}
function* reflectionTransport(scene,probes,hits,positions){
 const reuseSurface=surfaceCache(scene.bvh),surfaces=[null],raySurfaces=new Uint32Array(hits.length/hitStride);
 let linkCount=0;
 for(let probe=0;probe<probes.length;probe++){
  if(probes[probe]){
   const origin=[positions[probe*3],positions[probe*3+1],positions[probe*3+2]];
   for(let i=0;i<bounceRays.length;i++){
    const ray=probe*bounceRays.length+i,base=ray*hitStride,signed=hits[base];
    if(!signed)continue;
    const triangle=scene.byId[Math.abs(signed)-1],point=add(origin,bounceRays[i],hits[base+1]);
    const normal=signed<0?triangle.normal.map(value=>-value):triangle.normal;
    const key=[signed,...point.map(value=>Math.round(value/.12))].join(',');
    raySurfaces[ray]=reuseSurface(key,point,normal,()=>{
     const links=surfaceProbes(scene,probes,point,normal);
     if(!links)return 0;
     const index=surfaces.length;
     surfaces.push({links,color:triangle.color,normal});
     linkCount+=links.length/2;
     return index;
    });
   }
  }
  if(probe%12===11)yield;
 }
 const count=surfaces.length;
 const offsets=new Uint32Array(count+1),linkProbes=new Uint32Array(linkCount),linkWeights=new Float32Array(linkCount);
 const normals=new Float32Array(count*3),colors=new Float32Array(count*3);
 let link=0;
 for(let i=1;i<count;i++){
  const {links,color,normal}=surfaces[i];
  for(let j=0;j<links.length;j+=2){linkProbes[link]=links[j];linkWeights[link++]=links[j+1];}
  offsets[i+1]=link;
  colors.set(color,i*3);
  normals.set(normal,i*3);
  if(i%256===0)yield;
 }
 const transport={probes,hits,raySurfaces,offsets,linkProbes,linkWeights,normals,colors};
 return {...transport,bytes:Object.values(transport).reduce((sum,array)=>sum+array.byteLength,0)};
}
function* addReflection({probes,hits,raySurfaces,offsets,linkProbes,linkWeights,normals,colors},incident,moments,reflected,reflectedMoments,radiance){
 const energy=[0,0,0];
 for(let i=1;i<offsets.length-1;i++){
  const surface=i*3;
  energy.fill(0);
  const x=normals[surface],y=normals[surface+1],z=normals[surface+2];
  const fx=x<0?3:0,fy=y<0?9:6,fz=z<0?15:12;
  const wx=x*x,wy=y*y,wz=z*z;
  const t=clamp((.9995-Math.max(Math.abs(x),Math.abs(y),Math.abs(z)))/.0195,0,1);
  if(t>0){
   const blend=t*t*(3-2*t);
   // Opposite cosine integrals recover the odd part exactly. The additional
   // mixed moments recover rotation of the broad quadratic term.
   const bx=(wx-Math.abs(x))*.5*blend,by=(wy-Math.abs(y))*.5*blend,bz=(wz-Math.abs(z))*.5*blend;
   const xy=x*y*blend,xz=x*z*blend,yz=y*z*blend;
   for(let k=offsets[i];k<offsets[i+1];k++){
    const offset=linkProbes[k],coverage=linkWeights[k];
    for(let channel=0;channel<3;channel++){
     const face=offset+channel,mixed=offset/2+channel;
     const axial=incident[face+fx]*(wx-bx)+incident[face+fy]*(wy-by)+incident[face+fz]*(wz-bz)
      +incident[face+3-fx]*bx+incident[face+15-fy]*by+incident[face+27-fz]*bz;
     energy[channel]+=(axial+moments[mixed]*xy+moments[mixed+3]*xz+moments[mixed+6]*yz)*coverage;
    }
   }
  }else{
   for(let k=offsets[i];k<offsets[i+1];k++){
    const offset=linkProbes[k],coverage=linkWeights[k];
    for(let channel=0;channel<3;channel++){
     const face=offset+channel;
     energy[channel]+=(incident[face+fx]*wx+incident[face+fy]*wy+incident[face+fz]*wz)*coverage;
    }
   }
  }
  for(let channel=0;channel<3;channel++)radiance[surface+channel]=Math.max(0,energy[channel])*colors[surface+channel]/pi;
  if(i%128===0)yield;
 }
 for(let probe=0;probe<probes.length;probe++){
  if(probes[probe])for(let i=0;i<bounceRays.length;i++){
   const ray=probe*bounceRays.length+i,surface=raySurfaces[ray];
   if(surface){
    const transmission=hits[ray*hitStride+2],colorOffset=surface*3;
    deposit(reflected,probe*18,radiance,bounceRays[i],transmission,bounceWeights,colorOffset);
    depositCrossMoments(reflectedMoments,probe*9,radiance,bounceCrossWeights[i],transmission,colorOffset);
   }
  }
  if(probe%48===47)yield;
 }
}
function enclosed(p,solids,halfExtent=.49){
 for(const {lo,hi,inverse:m} of solids){
  if(p.some((v,i)=>v<=lo[i]||v>=hi[i]))continue;
  const [x,y,z]=p;
  if(Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])<halfExtent&&
     Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])<halfExtent&&
     Math.abs(m[2]*x+m[6]*y+m[10]*z+m[14])<halfExtent)return true;
 }
 return false;
}
function halfIrradiance(value){
 if(!(value>=2**-25))return 0;
 value=Math.min(value,65504);
 const exponent=Math.max(-14,Math.floor(Math.log2(value)));
 return ((exponent+14)<<10)+Math.round(value*2**(10-exponent));
}
const signedHalf=value=>halfIrradiance(Math.abs(value))|(value<0?0x8000:0);
function probeIrradiance(scene,point,normal,grid,probes,field){
 if(!grid?.points.length)return null;
 const {origin,step,nx,ny,nz}=scene;
 const at=add(point,normal,.145).map((v,i)=>clamp((v-origin[i])/step[i],0,[nx,ny,nz][i]-1));
 const base=at.map((v,i)=>Math.min(Math.floor(v),[nx,ny,nz][i]-2)),delta=sub(at,base);
 const faces=normal.map((value,axis)=>3*(2*axis+Number(value<0))),weights=normal.map(value=>value*value);
 const flux=[0,0,0];let coverage=0;
 for(let y=0;y<2;y++)for(let z=0;z<2;z++)for(let x=0;x<2;x++){
  const probe=gridProbe(grid,base[0]+x+(base[2]+z)*nx,base[1]+y,probes);
  if(!probes[probe])continue;
  const w=(x?delta[0]:1-delta[0])*(y?delta[1]:1-delta[1])*(z?delta[2]:1-delta[2]);
  const index=probe*18;
  for(let axis=0;axis<3;axis++){
   const weight=weights[axis]*w;
   if(weight>0)for(let i=0;i<3;i++)flux[i]+=field[index+faces[axis]+i]*weight;
  }
  coverage+=w;
 }
 return coverage>0?flux.map(v=>v/Math.max(.08,coverage)):null;
}
function reflectedProbeIrradiance(scene,probes,point,normal,field){
 const links=surfaceProbes(scene,probes,point,normal,.145);
 if(!links)return black;
 const faces=normal.map((value,axis)=>3*(2*axis+Number(value<0))),weights=normal.map(value=>value*value);
 const flux=[0,0,0];
 for(let at=0;at<links.length;at+=2){
  const offset=links[at],coverage=links[at+1];
  for(let axis=0;axis<3;axis++){
   const weight=weights[axis]*coverage;
   if(weight>0)for(let i=0;i<3;i++)flux[i]+=field[offset+faces[axis]+i]*weight;
  }
 }
 return flux;
}
function receiverPoint(chart,c,r,p){
 const {uAxis,vAxis,u,v,U,V,step,panel,surfacePoints,cols}=chart;
 if(surfacePoints){
  const index=2*(c+r*cols);
  if(!Number.isFinite(surfacePoints[index]))return false;
  p[uAxis]=surfacePoints[index];p[vAxis]=surfacePoints[index+1];
 }else{
  p[uAxis]=panel?clamp(u+c*step,u+epsilon,U-epsilon):u+c*step;
  p[vAxis]=panel?clamp(v+r*step,v+epsilon,V-epsilon):v+r*step;
 }
 return true;
}
function wallBehindFurniture(scene,point,normal,axis,uAxis,step){
 const origin=add(point,normal,.001),reach=Math.min(.45,step*1.25);
 const covered=(direction,limit)=>{
  const hit=closest(scene.bvh,origin,direction,limit);
  return hit&&hit.triangle.id>=scene.furnitureTriangleStart&&!hit.triangle.transmit?hit:null;
 };
 const front=covered(normal,reach);
 if(!front||Math.abs(front.triangle.normal[axis])<=.95)return false;
 if(front.distance<Math.min(.075,step*.25))return true;
 // A backless but closed cabinet can also hide the wall. Require
 // coverage from oblique directions so the walls of open niches stay lit.
 return [1,uAxis].every(tangent=>[-1,1].every(side=>{
  const direction=normal.map(value=>value*Math.SQRT1_2);
  direction[tangent]=side*Math.SQRT1_2;
  return covered(direction,reach*Math.SQRT2);
 }));
}
function* receiverWindows(scene,probes,legacy,windows){
 if(!scene.receivers||!scene.portals.length)return null;
 const {width,height,charts}=scene.receivers,exact=new Float32Array(width*height*4),concealed=new Set();
 let rayCount=0;
 for(const chart of charts){
  const {face,axis,uAxis,plane,floorRoom,panel,step,x,y,cols,rows,ceilingParent}=chart;
  const normal=axes[face],p=[0,0,0];p[axis]=plane;
  for(let r=0;r<rows;r++){
   for(let c=0;c<cols;c++){
    if(!receiverPoint(chart,c,r,p))continue;
    if(chart.revealTop&&p[1]>=chart.revealTop)continue;
    // A wall texel physically inside a box has no exposed surface. Keep it
    // out of the atlas interpolation. A small offset tolerates chart rounding
    // while leaving air gaps and shadowed but exposed wall samples intact.
    if(!panel&&axis!==1&&scene.wallCovers.length&&enclosed(add(p,normal,.001),scene.wallCovers,.5))continue;
    if(!panel&&axis!==1&&scene.furnitureTriangleStart<scene.byId.length){
     // A coarse texel behind near-flush furniture can spread its dark
     // clearance onto the exposed wall through bilinear interpolation.
     if(wallBehindFurniture(scene,p,normal,axis,uAxis,step))continue;
    }
    const grid=receiverGrid(scene,chart,c+r*cols,p,normal);
    if(floorRoom!==undefined&&grid!==scene.grids[floorRoom])continue;
    if(!grid?.points.length||(axis===1&&!probeIrradiance(scene,p,normal,grid,probes,legacy)))continue;
    // Gather at floor level as well as on walls and ceilings. A low shelf
    // can block most of the floor hemisphere below the first volume probe.
    // Keep the volume near horizontal chart edges that straddle rooms.
    const half=step/2;
    const sameDomain=(x,z)=>{
     const other=probeGrid(scene,[x,p[1],z]);
     return other===grid||ceilingParent!==undefined&&other?.room.ceilingParent===ceilingParent&&
      Math.abs(other.room.top-grid.room.top)<.001;
    };
    const gathered=panel||axis!==1||[-half,half].every(d=>sameDomain(p[0]+d,p[2])&&sameDomain(p[0],p[2]+d));
    const start=add(p,normal,epsilon),flux=[0,0,0];
    windows(start,normal,(color,direction,w)=>emit(flux,color,Math.max(0,dot(normal,direction))*w),null,0,0,face===3);
    const i=4*(x+c+(y+r)*width);
    if(!panel&&face===3&&scene.furnitureTriangleStart<scene.byId.length){
     // A nearly flush object leaves a gap much smaller than the texel.
     // Keep geometry and light paths, but exclude its hidden ceiling sample
     // from the exposed ceiling's reflected filter and atlas interpolation.
     const cover=closest(scene.bvh,add(p,normal,.001),normal,4*epsilon)?.triangle;
     if(cover&&cover.id>=scene.furnitureTriangleStart&&!cover.transmit&&Math.abs(cover.normal[1])>.95)concealed.add(i/4);
    }
    exact.set([...flux,(ceilingParent===undefined?grid.roomCode:1)*(gathered?1:-1)],i);
    if(gathered)rayCount+=receiverRays[face][0].length;
   }
   yield;
  }
 }
 return {exact,width,height,rayCount,concealed};
}
const reflectedKernel=[1,4,6,4,1];
function* receiverLinks(scene,chart,normal,exact,width,radius){
 const {axis,plane,x,y,cols,rows}=chart;
 const span=2*radius+1,stride=span*span,center=(stride-1)/2;
 const links=new Float32Array(stride*cols*rows),a=[0,0,0],b=[0,0,0];
 a[axis]=b[axis]=plane;
 for(let r=0;r<rows;r++){
  for(let c=0;c<cols;c++){
   const room=exact[4*(x+c+(y+r)*width)+3];
   if(room<=0)continue;
   const cell=stride*(c+r*cols)+center;
   links[cell]=1;
   receiverPoint(chart,c,r,a);
   const from=add(a,normal,epsilon);
   for(let dy=0;dy<=radius;dy++)for(let dx=dy?-radius:1;dx<=radius;dx++){
    const u=c+dx,v=r+dy;
    if(u<0||u>=cols||v>=rows||exact[4*(x+u+(y+v)*width)+3]!==room)continue;
    receiverPoint(chart,u,v,b);
    const to=add(b,normal,epsilon),path=sub(to,from),distance=Math.hypot(...path);
    let transmission=1;
    if(distance>epsilon){
     // A nearby solid splits the filter even when both samples have the
     // same room code. A pane still lets their estimates mix in proportion.
     const direction=path.map(value=>value/distance),limit=distance-epsilon;
     const forward=trace(scene.bvh,from,direction,limit);
     if(forward.triangle||!forward.transmission)transmission=0;
     else{
      const reverse=trace(scene.bvh,to,direction.map(value=>-value),limit);
      transmission=reverse.triangle?0:Math.min(forward.transmission,reverse.transmission);
     }
    }
    const delta=dx+span*dy;
    links[cell+delta]=links[stride*(u+v*cols)+center-delta]=transmission;
   }
  }
  yield;
 }
 return {links,span,stride,center};
}
function* receiverIrradiance(scene,probes,legacy,total,bounced,firstBounce,solarReflection,windows,receiver,gather,cache){
 const {exact,width,height,concealed}=receiver,data=new Uint16Array(exact.length);
 const correction=gather?new Float32Array(exact.length):null;
 const nearbyGeometry=gather?new Float32Array(exact.length/4):null;
 const probeLight=gather?new Float32Array(exact.length/4):null;
 const primary=new Float32Array(exact.length);
 const reuseSurface=surfaceCache(scene.bvh),stride=Math.max(...receiverRays.map(phases=>phases[0].length))*hitStride;
 const scratch=new Float32Array(stride);
 let cursor=0,gathered=0;
 function outgoing(signed,point,checkHitVisibility,ceiling){
  const triangle=scene.byId[Math.abs(signed)-1],normal=signed<0?triangle.normal.map(v=>-v):triangle.normal;
  const grid=probeGrid(scene,add(point,normal,.045));
  const upward=normal[1]>.7,checkVisibility=checkHitVisibility&&!upward;
  const key=[signed,grid?.offset,Number(checkVisibility),...point.map(v=>Math.floor(v/.12))].join(',');
  const hit=reuseSurface(key,point,normal,()=>{
   const bouncedLight=checkVisibility?reflectedProbeIrradiance(scene,probes,point,normal,bounced):
    probeIrradiance(scene,point,normal,grid,probes,bounced)??black;
   const {day}=firstBounce(triangle,point,normal,false,false);
   const radiance=day.map((value,i)=>value*pi+bouncedLight[i]*triangle.color[i]);
   return {radiance,day,point,visibleReturn:null};
  });
  let radiance=hit.radiance;
  if(ceiling&&upward){
   // A ceiling can see a floor patch that its room probes cannot illuminate
   // through the intervening cabinetry or beams.
   if(!hit.visibleReturn){
    const incident=reflectedProbeIrradiance(scene,probes,hit.point,normal,bounced);
    hit.visibleReturn=hit.day.map((value,i)=>value*pi+incident[i]*triangle.color[i]);
   }
   radiance=hit.visibleReturn;
  }
  // Keep the solar shadow out of the receiver's smaller spatial cache too.
  const sunlight=solarReflection(triangle,point,normal);
  return sunlight===black?radiance:radiance.map((v,i)=>v+sunlight[i]);
 }
 function gatherFlux(flux,origin,rays,buffer,start,checkVisibility,ceiling=false){
  let proximity=0;
  for(let k=0;k<rays.length;k++){
   const index=start+k*hitStride,signed=buffer[index];
   if(!signed)continue;
   const distance=buffer[index+1],weight=buffer[index+2]/rays.length;
   emit(flux,outgoing(signed,add(origin,rays[k],distance),checkVisibility,ceiling),weight);
   if(checkVisibility)proximity+=weight/(1+distance/.45);
  }
  return proximity;
 }
 const {charts}=scene.receivers,firstBeamSide=charts.find(chart=>chart.beamSide);
 function* refineFloors(){
  if(!gather)return;
  for(const chart of charts){
   if(!chart.windowFloor)continue;
   const {face,axis,plane,x,y,cols,rows}=chart;
   const normal=axes[face],p=[0,0,0],phases=receiverRays[face];p[axis]=plane;
   for(let r=0;r<rows;r++){
    for(let c=0;c<cols;c++){
     const at=4*(x+c+(y+r)*width);
     if(!exact[at+3])continue;
     receiverPoint(chart,c,r,p);
     const rays=phases[(c+3*r)%receiverPhaseCount],origin=add(p,normal,epsilon),flux=[0,0,0];
     recordHits(scene,origin,rays,scratch,0);
     gatherFlux(flux,origin,rays,scratch,0,true);
     for(let i=0;i<3;i++)data[at+i]=halfIrradiance(exact[at+i]+flux[i]);
     if(exact[at+3]<0)gathered++;
    }
    yield;
   }
  }
 }
 for(const chart of charts){
  // Finish ordinary surfaces before the appended beam sides can seed
  // either of the reflected-irradiance surface caches.
  if(chart===firstBeamSide)yield* refineFloors();
  const {face,axis,plane,rug,tabletop,panel,floorRoom,x,y,cols,rows}=chart;
  const normal=axes[face],p=[0,0,0],phases=receiverRays[face];p[axis]=plane;
  const architectural=!panel&&(axis!==1||face===3);
  const storesDaylight=architectural||floorRoom!==undefined;
  const count=phases[0].length*hitStride;
  for(let r=0;r<rows;r++){
   for(let c=0;c<cols;c++){
    const at=4*(x+c+(y+r)*width);
    if(!exact[at+3])continue;
    receiverPoint(chart,c,r,p);
    const grid=receiverGrid(scene,chart,c+r*cols,p,normal);
    const window=probeIrradiance(scene,p,normal,grid,probes,legacy)??black;
    const gatherHere=gather&&exact[at+3]>0;
    const sum=storesDaylight||gatherHere?probeIrradiance(scene,p,normal,grid,probes,total)??black:null;
    // Fixed floors, walls and ceilings keep incident daylight together so interpolation
    // never subtracts a correction from a different volume neighborhood.
    for(let i=0;i<3;i++)primary[at+i]=exact[at+i]-window[i]+(storesDaylight?sum[i]:0);
    if(gatherHere){
     // Neighboring texels sample different parts of the hemisphere before
     // the same-plane filter, without increasing the rays per texel.
     const rays=phases[(c+3*r)%receiverPhaseCount];
     const flux=[0,0,0],origin=add(p,normal,epsilon);
     const keep=cursor+count<=cache.hits.length,buffer=keep?cache.hits:scratch,start=keep?cursor:0;
     if(!cache.reuse||!keep)recordHits(scene,origin,rays,buffer,start);
     cursor+=count;
     const proximity=gatherFlux(flux,origin,rays,buffer,start,architectural,architectural&&face===3);
     if(architectural){
      // Reuse the actual gather hits as a geometry guide without tracing
      // another hemisphere. Short transmitted paths distinguish recesses.
      nearbyGeometry[at/4]=proximity;
      probeLight[at/4]=luminance(sum)-luminance(window);
     }
     for(let i=0;i<3;i++)correction[at+i]=flux[i]-(sum[i]-window[i]);
     gathered++;
    }
   }
   yield;
  }
  // The existing floor filter and exposed walls can straddle an opaque
  // divider even when their atlas samples belong to the same room.
  const sharedCeiling=chart.ceilingParent!==undefined;
  const linkRadius=sharedCeiling||axis!==1&&chart.step>=.34?2:1;
  const visibility=gather&&!panel&&(face===2||axis!==1||sharedCeiling)?
   (yield* receiverLinks(scene,chart,normal,exact,width,linkRadius)):null;
  for(let r=0;r<rows;r++){
   for(let c=0;c<cols;c++){
    const at=4*(x+c+(y+r)*width),room=exact[at+3];
    if(!room||concealed.has(at/4))continue;
    const flux=[0,0,0];let coverage=0;
    const guided=architectural&&(axis!==1||c>=2&&r>=2&&c+2<cols&&r+2<rows);
    const radius=guided&&(axis===1||chart.step>=.34)?2:1;
    // Smooth only the reflected correction along the same receiving plane.
    // Keep the narrower kernel near the edge of a ceiling chart.
    if(gather&&room>0)for(let v=Math.max(0,r-radius);v<=Math.min(rows-1,r+radius);v++)for(let u=Math.max(0,c-radius);u<=Math.min(cols-1,c+radius);u++){
     const index=4*(x+u+(y+v)*width);
     if(room!==exact[index+3]||concealed.has(index/4))continue;
     const du=u-c,dv=v-r;
     const transmission=visibility?visibility.links[(c+r*cols)*visibility.stride+visibility.center+du+visibility.span*dv]:1;
     if(!transmission)continue;
     const windowEdge=Math.abs(exact[at+1]-exact[index+1]);
     const windowWeight=1+windowEdge/(.02+.15*exact[at+1]);
     const spatialWeight=radius===2?reflectedKernel[du+2]*reflectedKernel[dv+2]:(du===0?2:1)*(dv===0?2:1);
     let weight;
     if(guided){
      const difference=Math.abs(nearbyGeometry[at/4]-nearbyGeometry[index/4]);
      const geometryWeight=1+10*Math.max(0,difference-.035);
      const reflectedEdge=Math.abs(probeLight[at/4]-probeLight[index/4]);
      const reflectedWeight=1+1.5*reflectedEdge/(.03+Math.max(0,probeLight[at/4]));
      weight=transmission*spatialWeight/(windowWeight*geometryWeight*reflectedWeight);
     }else weight=transmission*spatialWeight/windowWeight;
     for(let i=0;i<3;i++)flux[i]+=correction[index+i]*weight;
     coverage+=weight;
    }
    // Keep the full local correction on walls and ceilings to reduce
    // coarse-volume light leaking into recesses.
    const blend=(architectural?1:axis===1?.65:.85)/Math.max(1,coverage);
    for(let i=0;i<3;i++){
     const value=primary[at+i]+blend*flux[i];
     const delta=storesDaylight?Math.max(0,value):value;
     data[at+i]=halfIrradiance(Math.abs(delta))|(delta<0?0x8000:0);
    }
    // A room floor has its own chart, so its alpha need only mark coverage.
    data[at+3]=architectural||rug||tabletop||panel?halfIrradiance(Math.abs(room)):halfOne;
   }
   yield;
  }
 }
 if(!firstBeamSide)yield* refineFloors();
 const seams=[];
 for(const seam of scene.floorSeams??[]){
  const {x,y,cols,rows,length,usable}=seam;
  const normal=axes[2],phases=receiverRays[2];
  for(let r=0;r<rows;r++){
   for(let c=0;c<cols;c++){
    if(!usable[c+r*cols])continue;
    const point=floorSeamPoint(seam,Math.min(length-.002,c*floorSeamStep+.002),r*floorSeamStep-floorSeamReach);
    const rays=phases[(c+3*r)%receiverPhaseCount],flux=[0,0,0];
    windows(point,normal,(color,direction,w)=>emit(flux,color,direction[1]*w),null,0,0,true);
    if(gather){
     recordHits(scene,point,rays,scratch,0);
     gatherFlux(flux,point,rays,scratch,0,true);
     gathered++;
    }
    data.set([...flux.map(halfIrradiance),halfOne],4*(x+c+(y+r)*width));
   }
   yield;
  }
  const {origin,direction,plane}=seam;
  seams.push({origin,direction,plane,length,x,y});
 }
 return {data,width,height,gathered,seams};
}
function* accumulateReflections(transport,incident,moments,total,totalMoments,minOrders,maxOrders){
 let next=transport?new Float32Array(incident.length):null;
 let nextMoments=transport?new Float32Array(moments.length):null;
 const radiance=transport?new Float32Array(transport.colors.length):null;
 for(let order=1;order<=maxOrders;order++){
  let significant=order<minOrders;
  for(let i=0;i<total.length;i++){
   const contribution=incident[i];
   total[i]+=contribution;
   if(!significant&&contribution>Math.max(absoluteReflectionLimit,total[i]*relativeReflectionLimit))significant=true;
  }
  if(totalMoments)for(let i=0;i<moments.length;i++)totalMoments[i]+=moments[i];
  if(!significant||order===maxOrders)return order;
  next.fill(0);
  nextMoments.fill(0);
  yield* addReflection(transport,incident,moments,next,nextMoments,radiance);
  [incident,next]=[next,incident];
  [moments,nextMoments]=[nextMoments,moments];
 }
}
function* bake(scene,light,{bounces,fixturesOnly=false}={}){
 if(!scene)return null;
 const minOrders=bounces??minReflectionOrders,maxOrders=bounces??maxReflectionOrders;
 const {grids,origin,step,nx,ny,nz,mask,mw,mh,bounds,glossyWindows,samples}=scene;
 // Append three signed cross terms in the existing texture. Keep probe
 // spacing and the six-direction layout on hardware without that room.
 const hasCrossMoments=9*nx<=scene.maxTextureSize;
 const faceCount=hasCrossMoments?9:6;
 const height=ny*grids.length,width=nx*faceCount,volumeSize=width*nz*height*4;
 const sources=fixtureSamples(light.fixtures);
 const cached=maxOrders>1?scene.reflectionTransport:null;
 const onlyFixtures=fixturesOnly&&!!cached&&sources.length>0;
 const volume=onlyFixtures?null:new Uint16Array(volumeSize);
 const minimumTransportBytes=samples*(1+probeHitStride*Float32Array.BYTES_PER_ELEMENT+bounceRays.length*Uint32Array.BYTES_PER_ELEMENT);
 // Static visibility is traversed in probe order, then in the order of each
 // first visit to a surface. Lighting can change radiance, but not that order.
 const windowPaths=windowPathCache(cached?.paths,maxOrders>1&&!cached&&minimumTransportBytes<=maxCachedTransportBytes);
 const probes=cached?.probes??new Uint8Array(samples),direct=volume?new Float32Array(samples*18):null,reflected=volume?new Float32Array(samples*18):null;
 const windowStride=volume?4*glossyWindows.length:0;
 const windowWidth=nx*glossyWindows.length;
 const windowBytes=windowWidth*nz*height*4;
 // Keep one sampler: the original quadrants occupy the first block, and
 // signed differences within each quadrant occupy the following slices.
 const windowDetail=windowStride&&scene.windowDetail&&windowBytes>0&&windowBytes<=2*1024*1024&&2*height<=scene.maxTextureSize;
 const windowHeight=height*(windowDetail?2:1),detailOffset=windowDetail?samples*windowStride:0;
 const visibility=windowStride?new Uint8Array(samples*windowStride+detailOffset):null;
 const windowVolume=visibility?new Uint8Array(windowWidth*nz*windowHeight*4):null;
 if(windowDetail){
  visibility.fill(128,detailOffset);
  windowVolume.fill(128,windowBytes);
 }
 const {estimate,windows:windowIrradiance,firstBounce,solarReflection}=evaluator(scene,light,sources,windowPaths,detailOffset,onlyFixtures);
 const fixture=sources.length?new Float32Array(samples*18):null;
 const useMoments=maxOrders>1||hasCrossMoments;
 const directMoments=volume&&hasCrossMoments?new Float32Array(samples*9):null;
 const dayMoments=volume&&useMoments?new Float32Array(samples*9):null;
 const fixtureMoments=fixture&&useMoments?new Float32Array(samples*9):null;
 const hits=cached?.hits??new Float32Array((maxOrders>1?samples:1)*probeHitStride);
 const positions=maxOrders>1&&!cached?new Float64Array(samples*3):null;
 for(const {room,points,offset} of grids)for(let level=0;level<ny;level++){
  for(let i=0;i<points.length;i++){
   const point=points[i],p=[point.px,probeY(room,point,origin,step,level),point.pz],probe=offset+level*points.length+i;
   if(cached?!!probes[probe]:!enclosed(p,scene.solids)){
    const hitStart=maxOrders>1?probe*probeHitStride:0;
    if(!cached){
     probes[probe]=1;
     positions?.set(p,probe*3);
     recordHits(scene,p,bounceRays,hits,hitStart);
    }
    estimate(p,direct,reflected,fixture,directMoments,dayMoments,fixtureMoments,probe*18,hits,hitStart,visibility,probe*windowStride);
   }
   if(probe%12===11)yield;
  }
 }
 if(!scene.sharedRoomProbesReady){
  connectOpenRoomProbes(scene);
  scene.sharedRoomProbesReady=true;
  yield;
 }
 // Both source families share the same visibility. The fixture field starts
 // at the first bounce since raster lights already supply direct illumination.
 const receiver=volume?yield* receiverWindows(scene,probes,direct,windowIrradiance):null;
 const legacy=receiver?direct.slice():null;
 const transport=maxOrders>1?(cached??(yield* reflectionTransport(scene,probes,hits,positions))):null;
 const retained=volume?windowPaths.snapshot(maxCachedTransportBytes-(transport?.bytes??0)):null;
 const dayOrders=volume?yield* accumulateReflections(transport,reflected,dayMoments,direct,directMoments,minOrders,maxOrders):0;
 const fixtureTotal=fixture?new Float32Array(fixture.length):null;
 const fixtureTotalMoments=fixture&&hasCrossMoments?new Float32Array(samples*9):null;
 const fixtureOrders=fixture?yield* accumulateReflections(transport,fixture,fixtureMoments,fixtureTotal,fixtureTotalMoments,minOrders,maxOrders):0;
 const transportBytes=(transport?.bytes??0)+(retained?.bytes??0),gather=!!(receiver&&transport);
 const available=Math.max(0,maxCachedTransportBytes-transportBytes);
 const receiverHits=cached?.receiverHits??(gather?new Float32Array(Math.min(receiver.rayCount*hitStride,Math.floor(available/Float32Array.BYTES_PER_ELEMENT))):null);
 // Reuse the first-order scratch buffer for the sum of indirect orders.
 if(gather)for(let i=0;i<reflected.length;i++)reflected[i]=Math.max(0,direct[i]-legacy[i]);
 const receiverField=receiver?yield* receiverIrradiance(scene,probes,legacy,direct,reflected,firstBounce,solarReflection,windowIrradiance,receiver,gather,{hits:receiverHits,reuse:!!cached}):null;
 if(transport&&!cached&&transportBytes<=maxCachedTransportBytes){
  scene.reflectionTransport={...transport,paths:retained,receiverHits,bytes:transportBytes+(receiverHits?.byteLength??0)};
 }
 // Store linear values so WebGL blends irradiance before dividing by probe coverage.
 const encoded=direct?Uint16Array.from(direct,halfIrradiance):null;
 const fixtureVolume=fixture?new Uint16Array(volumeSize):null;
 const encodedFixture=fixture?Uint16Array.from(fixtureTotal,halfIrradiance):null;
 const encodedMoments=directMoments?Uint16Array.from(directMoments,signedHalf):null;
 const encodedFixtureMoments=fixtureTotalMoments?Uint16Array.from(fixtureTotalMoments,signedHalf):null;
 for(let r=0;r<grids.length;r++){
  const grid=grids[r],{points}=grid;
  if(!points.length)continue;
  for(let level=0;level<ny;level++){
   for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
    const probe=gridProbe(grid,x+z*nx,level,probes);
    if(!probes[probe])continue;
    if(windowVolume)for(let i=0;i<glossyWindows.length;i++){
     const at=4*(x+i*nx+windowWidth*(z+nz*(level+r*ny))),index=probe*windowStride+4*i;
     for(let channel=0;channel<4;channel++){
      windowVolume[at+channel]=visibility[index+channel];
      if(windowDetail)windowVolume[windowBytes+at+channel]=visibility[detailOffset+index+channel];
     }
    }
    for(let face=0;face<faceCount;face++){
     const at=4*(x+face*nx+width*(z+nz*(level+r*ny)));
     const axial=face<6;
     const index=axial?probe*18+face*3:probe*9+(face-6)*3;
     const dayData=axial?encoded:encodedMoments;
     const fixtureData=axial?encodedFixture:encodedFixtureMoments;
     if(dayData){
      for(let channel=0;channel<3;channel++)volume[at+channel]=dayData[index+channel];
      volume[at+3]=halfOne;
     }
     if(fixtureData)for(let channel=0;channel<3;channel++)fixtureVolume[at+channel]=fixtureData[index+channel];
    }
   }
  }
 }
 if(onlyFixtures)return {fixturesOnly:true,fixtureVolume,fixtureOrders,width,depth:nz,height};
 const windows=glossyWindows.map(({axis,plane,u,U,v,V,frame})=>({axis,plane,u,U,v,V,...(frame?{frame}:{})}));
 return {volume,fixtureVolume,windowVolume,windowWidth,windowHeight,windows,receiverField,width,depth:nz,height,mask,mw,mh,bounds,origin,step,nx,ny,nz,samples,apertures:scene.portals.length,dayOrders,fixtureOrders,
  transportBytes:scene.reflectionTransport?.bytes??0,reusedTransport:!!cached};
}
const api={stride,maxGlossyWindows,maxFloorSeams,floorSeamStep,floorSeamReach,floorSeams,prepare,bake,exteriorOpenings,openingInteriorSide,openingAdjacentRoom,wallSpanRoom,seatContactMask};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishIndoorDaylightCore=api;
})(globalThis);
