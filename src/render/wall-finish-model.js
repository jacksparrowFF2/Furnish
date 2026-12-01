/* Production finish solids; plan data is mm, generated meshes are metres. */
(function(root){
'use strict';
// Stable authoring-site labels: keep existing labels when moving code; allocate new labels for new sites.
const syncIdentity=root.FurnishPartIdentity||(typeof require==='function'?require('../core/part-identity.js'):null);

// BoxGeometry material order and UV directions. Keep the original finish
// side and texture scale when a wall face is split at an overlap.
const boxFaces=[
 [2,1,-1,-1],[2,1,1,-1],[0,2,1,1],[0,2,1,-1],[0,1,1,-1],[0,1,-1,-1]
];
const coplanarTolerance=1e-6; // metres, to absorb rounding in imported CAD plans

function subtractRectangle([u,v,U,V],[a,b,A,B]){
 const left=Math.max(u,a),right=Math.min(U,A),bottom=Math.max(v,b),top=Math.min(V,B);
 if(right-left<=coplanarTolerance||top-bottom<=coplanarTolerance)return null;
 return [[u,v,left,V],[right,v,U,V],[left,v,right,bottom],[left,top,right,V]]
  .filter(([x,y,X,Y])=>X-x>coplanarTolerance&&Y-y>coplanarTolerance);
}

function resolveWallSurfaces(T,group,{ceilingCoverage=[],planOrigin=[0,0],substrate}={}){
 const walls=group.children.filter(o=>o.isMesh&&(o.userData.recessWall||o.userData.bayHeaderPart)&&!o.userData.walkOnly&&o.geometry.type==='BoxGeometry')
  .map(mesh=>{
   const {width,height,depth}=mesh.geometry.parameters;
   const center=mesh.position.toArray(),size=[width,height,depth];
   return {mesh,center,size,lo:center.map((v,i)=>v-size[i]/2),hi:center.map((v,i)=>v+size[i]/2),
    paintFaces:mesh.userData.paintFaces?.faces};
  });
 const planes=boxFaces.map(([u,v],face)=>{
  const axis=face>>1,negative=face%2;
  return walls.map(wall=>({
   at:(negative?wall.lo:wall.hi)[axis],rect:[wall.lo[u],wall.lo[v],wall.hi[u],wall.hi[v]],
   priority:Number(wall.paintFaces?.includes(face)??(axis!==1&&wall.size[u]>=wall.size[axis]))
  }));
 });
 walls.forEach(({mesh,center,size,lo,hi},wallIndex)=>{
  let changed=false;
  const hidden=planes.map(()=>[]);
  const patches=planes.map((faces,face)=>{
   const {at,rect,priority}=faces[wallIndex];
   let kept=[rect];
   for(const [i,other] of faces.entries()){
    // Prefer the wall's finishable side to a crossing end cap. Equal
    // candidates use plan order, so rendering and picking agree.
    if(other.priority<priority||other.priority===priority&&i>=wallIndex||Math.abs(other.at-at)>coplanarTolerance)continue;
    kept=kept.flatMap(piece=>{
     const remaining=subtractRectangle(piece,other.rect);
     if(!remaining)return [piece];
     changed=true;
     return remaining;
    });
    if(!kept.length)break;
   }
   if(substrate&&ceilingCoverage.length&&(face>>1)!==1&&kept.length){
    const axis=face<2?1:0,normal=1-axis,origin=planOrigin[axis],side=face%2?-1:1;
    const F=root.FurnishWallFinish||require('../core/wall-finish-core.js');
    const spans=F.concealedWallSpans(ceilingCoverage,axis,1000*at+planOrigin[normal],side,1000*rect[0]+origin,1000*rect[2]+origin);
    for(const {start,end,height} of spans){
     const clip=[(start-origin)/1000,height/1000,(end-origin)/1000,rect[3]];
     kept=kept.flatMap(piece=>{
      const remaining=subtractRectangle(piece,clip);
      if(!remaining)return [piece];
      changed=true;
      hidden[face].push([Math.max(piece[0],clip[0]),Math.max(piece[1],clip[1]),Math.min(piece[2],clip[2]),Math.min(piece[3],clip[3])]);
      return remaining;
     });
    }
   }
   return kept;
  });
  if(!changed)return;
  const hasSubstrate=hidden.some(p=>p.length);
  if(hasSubstrate){
   mesh.material=[...(Array.isArray(mesh.material)?mesh.material:Array(6).fill(mesh.material)),substrate];
   mesh.userData.wallSubstrateMaterial=mesh.material.length-1;
  }
  const position=[],normal=[],uv=[],index=[],geometry=new T.BufferGeometry();
  function append(rectangles,face,materialIndex){
   const [u,v,uDir,vDir]=boxFaces[face],axis=face>>1,sign=face%2?-1:1,start=index.length;
   const n=[0,0,0];n[axis]=sign;
   for(const [a,b,A,B] of rectangles){
    const vertex=position.length/3;
    for(const V of vDir>0?[b,B]:[B,b])for(const U of uDir>0?[a,A]:[A,a]){
     const p=[0,0,0];p[axis]=sign*size[axis]/2;p[u]=U-center[u];p[v]=V-center[v];
     position.push(...p);normal.push(...n);
     uv.push((uDir>0?U-lo[u]:hi[u]-U)/size[u],(vDir>0?hi[v]-V:V-lo[v])/size[v]);
    }
    index.push(vertex,vertex+2,vertex+1,vertex+2,vertex+3,vertex+1);
   }
   if(index.length>start)geometry.addGroup(start,index.length-start,materialIndex);
  }
  patches.forEach((rectangles,face)=>append(rectangles,face,face));
  if(hasSubstrate)hidden.forEach((rectangles,face)=>append(rectangles,face,mesh.userData.wallSubstrateMaterial));
  mesh.geometry.dispose();
  if(!index.length){mesh.removeFromParent();return;}
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  mesh.geometry=geometry;
 });
}

function build(THREE,plan,{wx=v=>v/1000,wz=v=>v/1000,top=Infinity}={}){
 const group=new THREE.Group();if(!plan.wallFinish?.solids.length)return group;
 const materials={},owners=new Set();
 for(const s of syncIdentity.records("wall-finish-model.js:generator-1",plan.wallFinish?.solids||[])){
  const layerKey=(root.FurnishLayers||(typeof require==='function'?require('../core/layers-core.js'):null))?.wallFinishKey(plan,s);
  const height=Math.min(top,s.top)-s.bottom;if(height<=0)continue;
  for(const [layer,thickness] of syncIdentity.items("wall-finish-model.js:generator-2",[["item-a",['bond',s.bondThickness]],["item-b",['tile',s.tileThickness]]])){
   if(!thickness)continue;const r=[...s.rect],n=s.normal;
   if(layer==='bond'){if(s.side===1)r[n+2]=r[n]+thickness;else r[n]=r[n+2]-thickness;}
   else if(s.side===1)r[n]+=s.bondThickness;else r[n+2]-=s.bondThickness;
   materials[layer]||=new THREE.MeshStandardMaterial(layer==='tile'?{color:'#efd3a5',roughness:.35}:{color:'#7899ac',roughness:1});
   let geometry;if(s.layers?.[layer]){const shape=new THREE.Shape(s.layers[layer].map(p=>new THREE.Vector2(wx(p[0]),-wz(p[1]))));geometry=new THREE.ExtrudeGeometry(shape,{depth:height/1000,bevelEnabled:false});geometry.rotateX(-Math.PI/2);geometry.translate(0,s.bottom/1000,0);}else geometry=new THREE.BoxGeometry((r[2]-r[0])/1000,height/1000,(r[3]-r[1])/1000);
   const mesh=syncIdentity.produce("wall-finish-model:site-1",()=>new THREE.Mesh(geometry,materials[layer]));
   if(!s.layers?.[layer])mesh.position.set(wx((r[0]+r[2])/2),(s.bottom+height/2)/1000,wz((r[1]+r[3])/2));mesh.castShadow=mesh.receiveShadow=true;
   if(!owners.has(materials[layer])){mesh.userData.wallFinishOwnMaterial=true;owners.add(materials[layer]);}
   if(layerKey)mesh.userData.layerObject=layerKey;
   const poly=s.layers?.[layer];if(poly){r[0]=Math.min(...poly.map(p=>p[0]));r[1]=Math.min(...poly.map(p=>p[1]));r[2]=Math.max(...poly.map(p=>p[0]));r[3]=Math.max(...poly.map(p=>p[1]));}
   mesh.userData.wallFinish={...(poly?{poly}:{}),wallId:s.wallId,index:s.index,layer,rect:r,bottom:s.bottom,top:s.bottom+height};group.add(mesh);
  }
 }
 return group;
}
const api={build,resolveWallSurfaces};if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishWallFinishModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
