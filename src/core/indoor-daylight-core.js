/* Camera-independent diffuse illumination for the interactive WebGL view. */
(function(root){
'use strict';
const {skyGain,exteriorGroundColor}=root.FurnishLighting||(typeof require==='function'&&require('./lighting-core.js'));
const stride=13, energyScale=8, pi=Math.PI, epsilon=.006;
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
function exteriorOpenings(rooms,openings){
 return openings.filter(({axis,plane,near,far,start,end})=>{
  const other=axis===0?2:0;
  const point=[0,0,0];
  point[other]=(start+end)/2;
  const interior=face=>[.025,.09,.18].some(offset=>{
   point[axis]=plane+(face===near?near-plane-offset:far-plane+offset);
   return rooms.some(room=>includes(room,point[0],point[2]));
  });
  return interior(near)!==interior(far);
 });
}
function triangles(values){
 const result=[];
 for(let i=0;i<values.length;i+=stride){
  const a=Array.from(values.subarray(i,i+3)),b=Array.from(values.subarray(i+3,i+6)),c=Array.from(values.subarray(i+6,i+9));
  const ab=sub(b,a),ac=sub(c,a),normal=cross(ab,ac);
  if(dot(normal,normal)<1e-16)continue;
  result.push({id:i/stride,a,ab,ac,normal:unit(normal),color:Array.from(values.subarray(i+9,i+12)),transmit:values[i+12],
   lo:a.map((v,k)=>Math.min(v,b[k],c[k])),hi:a.map((v,k)=>Math.max(v,b[k],c[k]))});
 }
 return result;
}
function tree(items){
 if(!items.length)return null;
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const item of items)for(let axis=0;axis<3;axis++){
  lo[axis]=Math.min(lo[axis],item.lo[axis]);hi[axis]=Math.max(hi[axis],item.hi[axis]);
 }
 if(items.length<=8)return {lo,hi,items};
 const size=sub(hi,lo),axis=size.indexOf(Math.max(...size));
 items.sort((a,b)=>(a.lo[axis]+a.hi[axis])-(b.lo[axis]+b.hi[axis]));
 const middle=items.length>>1;
 return {lo,hi,axis,left:tree(items.slice(0,middle)),right:tree(items.slice(middle))};
}
function hitsBounds(node,origin,inverse,limit){
 let near=0,far=limit;
 for(let i=0;i<3;i++){
  if(!Number.isFinite(inverse[i])){
   if(origin[i]<node.lo[i]-1e-6||origin[i]>node.hi[i]+1e-6)return false;
   continue;
  }
  const a=(node.lo[i]-origin[i])*inverse[i],b=(node.hi[i]-origin[i])*inverse[i];
  near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
  if(near>far+1e-7)return false;
 }
 return true;
}
function intersect(t,o,d,limit){
 const hx=d[1]*t.ac[2]-d[2]*t.ac[1],hy=d[2]*t.ac[0]-d[0]*t.ac[2],hz=d[0]*t.ac[1]-d[1]*t.ac[0];
 const det=t.ab[0]*hx+t.ab[1]*hy+t.ab[2]*hz;
 if(Math.abs(det)<1e-9)return limit;
 const sx=o[0]-t.a[0],sy=o[1]-t.a[1],sz=o[2]-t.a[2],inv=1/det;
 const u=(sx*hx+sy*hy+sz*hz)*inv;
 if(u<0||u>1)return limit;
 const qx=sy*t.ab[2]-sz*t.ab[1],qy=sz*t.ab[0]-sx*t.ab[2],qz=sx*t.ab[1]-sy*t.ab[0];
 const v=(d[0]*qx+d[1]*qy+d[2]*qz)*inv;
 if(v<0||u+v>1)return limit;
 const distance=(t.ac[0]*qx+t.ac[1]*qy+t.ac[2]*qz)*inv;
 return distance>1e-5&&distance<limit?distance:limit;
}
function closest(bvh,origin,direction,limit){
 const inverse=direction.map(d=>1/d),stack=[bvh];
 let triangle, distance=limit;
 while(stack.length){
  const node=stack.pop();
  if(!node||!hitsBounds(node,origin,inverse,distance))continue;
  if(node.items){
   for(const item of node.items){
    const t=intersect(item,origin,direction,distance);
    if(t<distance){triangle=item;distance=t;}
   }
  }else if(direction[node.axis]>=0)stack.push(node.right,node.left);
  else stack.push(node.left,node.right);
 }
 return triangle?{triangle,distance}:null;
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
const bounceRays=samples(32), skyRays=samples(48);
function portalSamples(openings){
 return openings.flatMap(({axis,plane,start,end,bottom,top})=>{
  const result=[],other=axis===0?2:0;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
   const u=start+(end-start)*i/3,U=start+(end-start)*(i+1)/3;
   const v=bottom+(top-bottom)*j/3,V=bottom+(top-bottom)*(j+1)/3;
   const point=[0,(v+V)/2,0];point[axis]=plane;point[other]=(u+U)/2;
   result.push({axis,other,plane,u,U,v,V,point});
  }
  return result;
 });
}
function solidAngle(sample,point){
 const {axis,other,plane,u,U,v,V}=sample,d=Math.abs(plane-point[axis]);
 if(d<.012)return 0;
 const corner=(x,y)=>Math.atan2(x*y,d*Math.hypot(d,x,y));
 const x=u-point[other],X=U-point[other],y=v-point[1],Y=V-point[1];
 return Math.abs(corner(X,Y)-corner(x,Y)-corner(X,y)+corner(x,y));
}
function prepare({rooms,openings,geometry,solids=[],bounds,ground,maxTextureSize=256}){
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
 const roomAt=(x,z)=>rooms.findIndex(r=>includes(r,x,z));
 for(let z=0;z<mh;z++)for(let x=0;x<mw;x++){
  const px=minX+(maxX-minX)*(x+.5)/mw,pz=minZ+(maxZ-minZ)*(z+.5)/mh,r=roomAt(px,pz);
  if(r>=0){mask[(x+z*mw)*4]=r+1;fallback[r]??=[px,pz];}
 }
 const owners=new Int16Array(nx*nz);
 for(let z=0;z<nz;z++)for(let x=0;x<nx;x++)owners[x+z*nx]=roomAt(origin[0]+x*sx,origin[2]+z*sz);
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
  return {room,points,nearest};
 });
 return {bvh:tree(triangles(geometry)),solids,grids,origin,step,nx,ny,nz,mask,mw,mh,bounds,ground,
  portals:portalSamples(exteriorOpenings(rooms,openings))};
}
function evaluator(scene,light){
 const sun=unit(light.direction),rgb=light.world,amount=light.sky;
 const sky=d=>rgb.map(v=>v*skyGain(d[1],dot(d,sun),amount));
 const skyAtGround=[0,0,0];
 const sunEnergy=(p,n)=>{
  const incidence=Math.max(0,dot(n,sun));
  if(!incidence||!light.sun||sun[1]<=0)return black;
  const hit=trace(scene.bvh,add(p,n,epsilon),sun);
  return hit.triangle?black:light.sunColor.map(c=>c*light.sun*incidence*hit.transmission);
 };
 for(const d of skyRays)if(d[1]>0)emit(skyAtGround,sky(d),d[1]*4*pi/skyRays.length);
 function environment(p,d){
  if(d[1]>=0)return sky(d);
  const t=(scene.ground-p[1])/d[1];
  if(t<=0||t>80)return sky(d);
  const onGround=add(p,d,t),[x,,z]=onGround,[a,b,A,B]=scene.bounds;
  if(x>a&&x<A&&z>b&&z<B)return sky(d);
  const solar=sunEnergy(onGround,axes[2]);
  return exteriorGroundColor.map((color,i)=>color*(skyAtGround[i]+solar[i])/pi);
 }
 function windows(p,n,deposit){
  for(const sample of scene.portals){
   const d=unit(sub(sample.point,p));
   if(n&&dot(n,d)<=0)continue;
   const weight=solidAngle(sample,p);
   if(weight<.00004)continue;
   const hit=trace(scene.bvh,p,d);
   if(!hit.triangle&&hit.transmission>0)deposit(environment(p,d),d,weight*hit.transmission);
  }
 }
 const surfaces=new Map();
 function firstBounce(triangle,p,arriving){
  const n=dot(triangle.normal,arriving)>0?triangle.normal.map(v=>-v):triangle.normal;
  const key=[triangle.id,dot(n,triangle.normal)>0?1:0,...p.map(v=>Math.floor(v/.26))].join(',');
  if(surfaces.has(key))return surfaces.get(key);
  const energy=[...sunEnergy(p,n)];
  windows(add(p,n,epsilon),n,(c,d,w)=>emit(energy,c,Math.max(0,dot(n,d))*w));
  const radiance=mul(energy,triangle.color,1/pi);
  surfaces.set(key,radiance);
  return radiance;
 }
 return point=>{
  const colors=axes.map(()=>[0,0,0]);
  const deposit=(color,d,weight)=>{
   for(let i=0;i<6;i++)emit(colors[i],color,Math.max(0,dot(axes[i],d))*weight);
  };
  windows(point,null,deposit);
  for(const d of bounceRays){
   const hit=trace(scene.bvh,point,d);
   if(hit.triangle&&hit.transmission>0){
    deposit(firstBounce(hit.triangle,hit.point,d),d,4*pi/bounceRays.length*hit.transmission);
   }
  }
  return colors;
 };
}
function emit(to,from,weight){for(let i=0;i<3;i++)to[i]+=from[i]*weight;}
function enclosed(p,solids){
 for(const {lo,hi,inverse:m} of solids){
  if(p.some((v,i)=>v<=lo[i]||v>=hi[i]))continue;
  const [x,y,z]=p;
  if(Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])<.49&&Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])<.49&&Math.abs(m[2]*x+m[6]*y+m[10]*z+m[14])<.49)return true;
 }
 return false;
}
function* bake(scene,light){
 if(!scene)return null;
 const {grids,origin,step,nx,ny,nz,mask,mw,mh,bounds}=scene;
 const height=ny*grids.length,width=nx*6,volume=new Uint8Array(width*nz*height*4);
 const estimate=evaluator(scene,light);
 let samples=0;
 for(let r=0;r<grids.length;r++){
  const {room,points,nearest}=grids[r];
  if(!points.length)continue;
  for(let level=0;level<ny;level++){
   const y=clamp(origin[1]+level*step[1],room.bottom+.07,room.top-.07);
   const colors=[];
   for(const point of points){
    const p=[point.px,y,point.pz];
    colors.push(enclosed(p,scene.solids)?null:estimate(p));
    if(++samples%12===0)yield;
   }
   for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
    const color=colors[nearest[x+z*nx]];
    if(!color)continue;
    for(let face=0;face<6;face++){
     const at=4*(x+face*nx+width*(z+nz*(level+r*ny)));
     for(let channel=0;channel<3;channel++)volume[at+channel]=Math.round(255*Math.sqrt(clamp(color[face][channel]/energyScale,0,1)));
     volume[at+3]=255;
    }
   }
  }
 }
 return {volume,width,depth:nz,height,mask,mw,mh,bounds,origin,step,nx,ny,nz,samples,apertures:scene.portals.length/9};
}
const api={stride,energyScale,prepare,bake,exteriorOpenings};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishIndoorDaylightCore=api;
})(globalThis);
