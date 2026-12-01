/* The editor preview and the main scene use this same production constructor. */
(function(root){
'use strict';
// Stable authoring-site labels: keep existing labels when moving code; allocate new labels for new sites.
const syncIdentity=root.FurnishPartIdentity||(typeof require==='function'?require('../core/part-identity.js'):null);
const washMasks=new WeakMap(),emitterLevels=new WeakMap();

function build(THREE,data,{wx=v=>v/1000,wz=v=>v/1000,top=Infinity,lamps=true,bodies=[],wash=true,paintColor='#f4f1e9'}={}){
 const C=root.FurnishCeiling||require('../core/ceiling-core.js'),group=new THREE.Group();group.name='ceilings';
 const surface=new THREE.MeshStandardMaterial({color:paintColor,roughness:.95,side:THREE.DoubleSide}),light=new THREE.MeshStandardMaterial({color:'#fff4d8',emissive:'#ffde9e',emissiveIntensity:lamps?1.8:0,roughness:.5});
 // A flush finished ceiling wins the depth tie with a structural beam underside.
 // Raster depth bias keeps the saved height and production vertices unchanged.
 const flatSurface=surface.clone();flatSurface.polygonOffset=true;flatSurface.polygonOffsetFactor=-1;flatSurface.polygonOffsetUnits=-1;
 const boardBack=flatSurface.clone();boardBack.color.set('#bdb4a6');boardBack.name='Unpainted gypsum board back';
 const panelSurface=flatSurface.clone();panelSurface.color.set('#f5f5f0');panelSurface.roughness=.48;panelSurface.metalness=.12;
 // At whole-home camera distances the 0.5 mm top separation can quantize
 // to one depth value. Give the panel a distinct raster priority over backing.
 panelSurface.polygonOffsetFactor=-2;panelSurface.polygonOffsetUnits=-4;
 const seamSurface=flatSurface.clone();seamSurface.color.set('#aaa99f');seamSurface.roughness=.85;
 const diffuser=new THREE.MeshStandardMaterial({color:'#f6f7ef',emissive:'#fff1d2',emissiveIntensity:lamps ? .22 : 0,roughness:.65,transparent:true,opacity:.8,side:THREE.DoubleSide}),diffuserOff=diffuser.clone();diffuserOff.emissiveIntensity=0;
 let conflictLight=null;const lightMaterial=layout=>{if(!layout.pending.some(m=>m.includes('相交')))return light;if(!conflictLight){conflictLight=light.clone();conflictLight.color.set('#e96842');conflictLight.emissive.set('#e35030');conflictLight.emissiveIntensity=lamps?1:0;}return conflictLight;};
 const shape=(p,s=new THREE.Shape())=>{p.forEach(([x,y],i)=>s[i?'lineTo':'moveTo'](x/1000,y/1000));s.closePath();return s;};
 function mesh(geometry,material,c,part){const m=syncIdentity.produce("ceiling-model:site-1",()=>new THREE.Mesh(geometry,material));m.userData.ceiling={id:c.id,part};m.userData.ceilingPaint=material===surface||material===flatSurface;m.userData.ceilingOwnMaterial=true;m.castShadow=part!=='light';m.receiveShadow=true;group.add(m);return m;}
 function splitBoardBack(geometry,inward){
  const normal=geometry.attributes.normal,finish=[],back=[];
  for(let i=0;i<normal.count;i+=3){
   const behind=normal.getY(i)>.99||inward&&normal.getX(i)*inward[0]+normal.getZ(i)*inward[1]>.99;
   (behind?back:finish).push(i,i+1,i+2);
  }
  const backing=new THREE.BufferGeometry();
  for(const [name,{array,itemSize,normalized}] of Object.entries(geometry.attributes)){
   const subset=vertices=>{
    const data=new array.constructor(vertices.length*itemSize);
    for(const [i,vertex] of vertices.entries())data.set(array.subarray(vertex*itemSize,(vertex+1)*itemSize),i*itemSize);
    return new THREE.BufferAttribute(data,itemSize,normalized);
   };
   backing.setAttribute(name,subset(back));
   geometry.setAttribute(name,subset(finish));
  }
  geometry.clearGroups();
  return backing;
 }
 function sweep(c,p,material,part){
  const L=Math.hypot(c.path.b[0]-c.path.a[0],c.path.b[1]-c.path.a[1]),t=c.path.b.map((v,i)=>(v-c.path.a[i])/L),n=c.path.normal;
  const g=new THREE.ExtrudeGeometry(shape(p.map(([u,d])=>[u,-d])),{depth:L/1000,bevelEnabled:false,steps:1});
  const matrix=new THREE.Matrix4().set(n[0],0,t[0],wx(c.path.a[0]),0,1,0,c.height/1000,n[1],0,t[1],wz(c.path.a[1]),0,0,0,1);g.applyMatrix4(matrix);
  // Inward normals can make this basis a reflection; preserve outward winding.
  if(matrix.determinant()<0){const a=g.attributes.position.array;for(const name of ['position','normal','uv']){const attr=g.attributes[name];if(!attr)continue;for(let i=0;i<a.length/3;i+=3)for(let k=0;k<attr.itemSize;k++){const j=(i+1)*attr.itemSize+k,l=(i+2)*attr.itemSize+k,tmp=attr.array[j];attr.array[j]=attr.array[l];attr.array[l]=tmp;}attr.needsUpdate=true;}}
  g.computeBoundingBox();if(g.boundingBox.min.y*1000>=top){g.dispose();return;}return syncIdentity.produce("ceiling-model:site-2",()=>mesh(g,material,c,part));
 }
 function ringSweep(c,p,rings,material,part){
  // Shared rings have no internal caps. This represents both the mitered cove
  // and a single connected straight/arc/straight light body.
  const N=p.length,positions=[],indices=[];
  for(const ring of rings)for(let i=0;i<N;i++){const q=ring[i];positions.push(wx(q[0]),(c.height-p[i][1])/1000,wz(q[1]));}
  for(let k=0;k<rings.length-1;k++)for(let i=0;i<N;i++){const j=(i+1)%N,a=k*N+i,b=k*N+j;indices.push(a,b,b+N,a,b+N,a+N);}
  const end=(rings.length-1)*N;if(!c.path.closed)for(const tri of THREE.ShapeUtils.triangulateShape(p.map(([u,d])=>new THREE.Vector2(u,d)),[])){const [a,b,d]=tri.map(i=>p[i]),cross=(b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]);if(Math.sign(cross)!==Math.sign(C.area(p)))[tri[1],tri[2]]=[tri[2],tri[1]];indices.push(tri[2],tri[1],tri[0],end+tri[0],end+tri[1],end+tri[2]);}
  let volume=0;for(let i=0;i<indices.length;i+=3){const a=indices[i]*3,b=indices[i+1]*3,d=indices[i+2]*3;volume+=positions[a]*(positions[b+1]*positions[d+2]-positions[b+2]*positions[d+1])+positions[a+1]*(positions[b+2]*positions[d]-positions[b]*positions[d+2])+positions[a+2]*(positions[b]*positions[d+1]-positions[b+1]*positions[d]);}
  if(volume<0)for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  const indexed=new THREE.BufferGeometry();indexed.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));indexed.setIndex(indices);const g=indexed.toNonIndexed();indexed.dispose();g.computeVertexNormals();g.computeBoundingBox();
  if(g.boundingBox.min.y*1000>=top){g.dispose();return;}return syncIdentity.produce("ceiling-model:site-3",()=>mesh(g,material,c,part));
 }
 // Realtime raster lighting has no emissive bounce. Sample the actual emitting
 // face, including trimmed ends and bends, with length-weighted soft lights.
 // These preview intensities are visual assumptions, not product photometry.
 function illuminate(m,c,rings){
  if(!m||!lamps||!THREE.SpotLight||!THREE.Object3D)return;
  const p=C.lightPolygon(c.section.light),face=ring=>new THREE.Vector3(wx((ring[2][0]+ring[3][0])/2),(c.height-(p[2][1]+p[3][1])/2)/1000,wz((ring[2][1]+ring[3][1])/2)),normal=ring=>new THREE.Vector3(wx(ring[2][0])-wx(ring[1][0]),-(p[2][1]-p[1][1])/1000,wz(ring[2][1])-wz(ring[1][1])).normalize(),points=rings.map(face),lengths=points.slice(1).map((v,i)=>v.distanceTo(points[i])),total=lengths.reduce((a,b)=>a+b,0);
  if(total<1e-6)return;
  // The same saved emitting face drives the independent path tracer. No camera
  // budget or raster bounce sample is part of this physical source descriptor.
  m.userData.lightingRects=points.slice(1).flatMap((b,i)=>{
   const a=points[i],width=a.distanceTo(b);if(width<1e-6)return [];
   const u=b.clone().sub(a).normalize(),n=normal(rings[i]).add(normal(rings[i+1])).normalize();n.addScaledVector(u,-n.dot(u)).normalize();
   const v=new THREE.Vector3().crossVectors(n.clone().negate(),u).normalize(),r=rings[i];
   const height=Math.hypot((r[3][0]-r[2][0])/1000,(p[3][1]-p[2][1])/1000,(r[3][1]-r[2][1])/1000);
   return [{position:a.clone().lerp(b,.5).addScaledVector(n,.0002).toArray(),u:u.toArray(),v:v.toArray(),normal:n.toArray(),width,height,color:'#ffde9e',radiance:1.8,material:m.material}];
  });
  // Keep the continuous emitting edge for the ceiling wash shader. Point
  // samples alone make scallops when the ceiling is close to a long strip.
  m.userData.ceilingWash=points.slice(1).flatMap((b,i)=>normal(rings[i]).y>.5?Array.from({length:5},(_,sample)=>{const t=(sample+.5)/5,edge=ring=>[wx(ring[2][0]*t+ring[3][0]*(1-t)),(c.height-p[2][1]*t-p[3][1]*(1-t))/1000,wz(ring[2][1]*t+ring[3][1]*(1-t))];return [edge(rings[i]),edge(rings[i+1]),sample];}):[]);
  const count=Math.min(8,Math.max(1,Math.ceil(total/1.2))),weight=total/count;
  for(let i=0;i<count;i++){
   let along=(i+.5)*weight,k=0;while(k<lengths.length-1&&along>lengths[k])along-=lengths[k++];
   const t=lengths[k]>0?along/lengths[k]:0,position=points[k].clone().lerp(points[k+1],t),direction=normal(rings[k]).lerp(normal(rings[k+1]),t).normalize();
   function spot(origin,dir,intensity,range,part){const lamp=new THREE.SpotLight('#ffde9e',(root.FurnishLighting||require('../core/lighting-core.js')).radiometric(intensity*weight),range,Math.PI*.46,1,2),target=new THREE.Object3D();lamp.position.copy(origin);target.position.copy(origin).add(dir);lamp.target=target;lamp.userData.ceilingStripLight=part;lamp.userData.areaSurrogate=true;lamp.userData.radiometricLight=true;lamp.castShadow=true;lamp.shadow.mapSize.set(512,512);lamp.shadow.camera.near=.02;lamp.shadow.bias=-.0001;lamp.shadow.normalBias=.025;m.add(lamp,target);}
   if(direction.y<=.5)spot(position.clone().addScaledVector(direction,.003),direction,12,5,'direct');
  }
 }
 for(const c of syncIdentity.records("ceiling-model.js:generator-1",data?.items||[])){
  if(c.kind==='profile'){
   // The aluminum substrate is skimmed and painted with the ceiling finish.
   const p=c.section.vertices.map(v=>[v.u,v.d]),bodyMaterial=surface;if(c.path.segments)syncIdentity.produce("ceiling-model.js:generator-call-1",()=>ringSweep(c,p,C.offsetStations(c,0).map((_,k)=>p.map(([u])=>C.offsetStations(c,u)[k])),bodyMaterial,'section'));else syncIdentity.produce("ceiling-model.js:generator-call-2",()=>sweep(c,p,bodyMaterial,'section'));
   if(c.section.diffuser){const p=c.section.diffuser.vertices.map(v=>[v.u,v.d]),material=c.section.light&&lamps?diffuser:diffuserOff;syncIdentity.produce("ceiling-model.js:generator-call-7",()=>c.path.segments?ringSweep(c,p,C.offsetStations(c,0).map((_,k)=>p.map(([u])=>C.offsetStations(c,u)[k])),material,'diffuser'):sweep(c,p,material,'diffuser'));}
   for(const plate of syncIdentity.records("ceiling-model.js:generator-2",C.endCaps(c).plates)){const m=syncIdentity.produce("ceiling-model.js:generator-call-3",()=>sweep({...c,path:plate.path},plate.section,surface,'end-cap'));if(m)m.userData.ceiling.end=plate.end;}
   if(c.section.light){const layout=C.lightLayout(c);if(layout.continuous){const material=lightMaterial(layout),m=syncIdentity.produce("ceiling-model.js:generator-call-4",()=>ringSweep(c,C.lightPolygon(c.section.light),layout.continuous.rings,material,'light'));if(m)m.userData.ceiling.mode=layout.continuous.closed?'miter-ring':'arc';}else for(const piece of syncIdentity.records("ceiling-model.js:generator-3",layout.pieces)){const before=group.children.length;syncIdentity.produce("ceiling-model.js:generator-call-5",()=>sweep({...c,path:piece.path},C.lightPolygon(c.section.light),light,'light'));if(group.children.length>before)group.children.at(-1).userData.ceiling.legId=piece.legId;}}
  }else{
   if(c.aluminum){
    if(c.height>=top)continue;
    const Z=root.FurnishZoneGeometry||require('../core/zone-geometry.js'),layout=C.aluminumLayout(c),replacements=C.panelReplacements(c,bodies),holes=C.downlightHoles(c,bodies),holePolys=holes.map(h=>Array.from({length:64},(_,i)=>[h.x+h.r*Math.cos(i*Math.PI/32),h.y+h.r*Math.sin(i*Math.PI/32)])).concat(replacements.map(s=>s.cell));
    function bounds(polygons){
     const lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];
     for(const poly of polygons)for(const [x,y]of poly){lo[0]=Math.min(lo[0],x);lo[1]=Math.min(lo[1],y);hi[0]=Math.max(hi[0],x);hi[1]=Math.max(hi[1],y);}
     return {lo,hi};
    }
    const openings=holePolys.map(poly=>({poly,...bounds([poly])}));
    const trace=(ring,path)=>shape(ring.map(([x,y])=>[x,-y]),path);
    function panelMesh(polygons,bottom,material,part,token){
     if(!polygons.length)return;
     const {lo,hi}=bounds(polygons),relevant=openings.filter(h=>lo.every((v,i)=>v<=h.hi[i]&&hi[i]>=h.lo[i])).map(h=>h.poly);
     let shapes=polygons.map(poly=>trace(poly));
     if(relevant.length||part==='panel-trim'){
      const pieces=relevant.length?Z.decompose([...polygons,...relevant],p=>polygons.some(poly=>Z.inside(p,poly))&&!relevant.some(h=>Z.inside(p,h))):polygons;
      // Extrude physical boundaries only. Sweep partitions would introduce
      // internal walls that show up as extra seams in the transparent view.
      const rings=Z.outline(pieces).rings,holes=rings.filter(r=>Z.signed(r)<0);
      shapes=rings.filter(r=>Z.signed(r)>0).map(r=>{
       const panel=trace(r);
       for(const hole of holes)if(Z.inside(hole[0],r))panel.holes.push(trace(hole,new THREE.Path()));
       return panel;
      });
     }
     if(!shapes.length)return;
     const g=new THREE.ExtrudeGeometry(shapes,{depth:(c.thickness-bottom-(part==='panel-backing'?.5:0))/1000,bevelEnabled:false});
     g.rotateX(-Math.PI/2);g.translate(wx(0),(c.height+bottom)/1000,wz(0));g.deleteAttribute('uv');
     const m=syncIdentity.produce('ceiling-aluminum:'+part,()=>mesh(g,material,c,part));m.userData.furnishStablePart='aluminum:'+token;return m;
    }
    panelMesh([c.polygon],1.2,seamSurface,'panel-backing','backing');
    panelMesh(layout.trim,0,panelSurface,'panel-trim','trim');
    for(const panel of syncIdentity.records('ceiling-aluminum:panels',layout.panels.filter(p=>!replacements.some(s=>s.id===p.id))))panelMesh(panel.polygons,.35,panelSurface,'panel',panel.id);
    continue;
   }
   const outline=shape(c.polygon.map(([x,y])=>[x,-y]));
   for(const h of C.downlightHoles(c,bodies)){const hole=new THREE.Path();hole.absellipse(h.x/1000,-h.y/1000,h.r/1000,h.r/1000,0,Math.PI*2,false,0);outline.holes.push(hole);}
   const g=new THREE.ExtrudeGeometry(outline,{depth:c.thickness/1000,bevelEnabled:false,curveSegments:32});g.rotateX(-Math.PI/2);
   g.translate(wx(0),c.height/1000,wz(0));if(c.height>=top){g.dispose();continue;}
   const backing=splitBoardBack(g);
   syncIdentity.produce("ceiling-model:site-4",()=>mesh(g,flatSurface,c,'flat'));
   syncIdentity.produce('ceiling-model:flat-backing',()=>mesh(backing,boardBack,c,'flat-back'));
   for(const edge of (data.closures||[]).filter(edge=>edge.id===c.id&&edge.bottom<top)){
    const profile=shape(edge.polygon.map(([x,y])=>[x,-y]));
    const geometry=new THREE.ExtrudeGeometry(profile,{depth:(edge.top-edge.bottom)/1000,bevelEnabled:false});
    geometry.rotateX(-Math.PI/2);geometry.translate(wx(0),edge.bottom/1000,wz(0));
    const back=splitBoardBack(geometry,edge.inward);
    const closure=syncIdentity.produce('ceiling-flat-edge',()=>mesh(geometry,flatSurface,c,'flat-edge'));
    closure.userData.furnishStablePart='flat-edge:'+edge.key;
    const lining=syncIdentity.produce('ceiling-flat-edge-backing',()=>mesh(back,boardBack,c,'flat-edge-back'));
    lining.userData.furnishStablePart='flat-edge-back:'+edge.key;
   }
  }
 }
 for(const m of group.children.filter(m=>m.userData.ceiling.part==='light')){
  const c=data.items.find(c=>c.id===m.userData.ceiling.id),layout=C.lightLayout(c);
  if(layout.continuous)illuminate(m,c,layout.continuous.rings);
  else{const piece=layout.pieces.find(p=>p.legId===m.userData.ceiling.legId),p=C.lightPolygon(c.section.light);if(piece)illuminate(m,c,[piece.path.a,piece.path.b].map(a=>p.map(([u])=>a.map((v,i)=>v+piece.path.normal[i]*u))));}
 }
 if(wash)applyWash(THREE,group);
 for(const material of [surface,flatSurface,boardBack,panelSurface,seamSurface,light,diffuser,diffuserOff,conflictLight])if(material&&!group.children.some(m=>m.material===material))material.dispose();return group;
}
function setLights(group,on){
 group.traverse(o=>{
  if(o.userData.ceilingStripLight)o.visible=o.userData.previewLightEnabled=on;
  const part=o.userData.ceiling?.part,material=o.material;
  if((part!=='light'&&part!=='diffuser')||!material)return;
  if(!emitterLevels.has(material))emitterLevels.set(material,material.emissiveIntensity);
  material.emissiveIntensity=on?emitterLevels.get(material):0;
 });
}
// Bake the continuous wash only where a ray from the emitting face reaches
// a real ceiling. Opaque production meshes, including channel walls/base, block it.
function* washSteps(T,group,{reflectPaint=false}={}){
 if(!T.Raycaster||!T.DataTexture)return;
 group.updateWorldMatrix(true,true);
 const segments=[],blockers=[],poses=new Map();
 group.traverse(o=>{
  if(o.userData.ceilingWash)segments.push(...o.userData.ceilingWash.map(s=>({a:new T.Vector3(...s[0]),b:new T.Vector3(...s[1]),sample:s[2]||0,id:o.userData.ceiling?.id,emitter:o})));
  if(!o.isMesh)return;
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
  const matrix=o.matrixWorld.clone(),bounds=o.geometry.boundingBox.clone().applyMatrix4(matrix);
  poses.set(o,{material:o.material,matrix,bounds});
  if(o.userData.ceiling?.part!=='light'&&o.userData.ceiling?.part!=='diffuser'&&!o.material?.transparent)blockers.push(o);
 });
 if(!segments.length)return;
 const ray=new T.Raycaster(),hits=[],up=new T.Vector3(0,1,0),smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
 // Observe the geometry at the start of the bake. View-only material and
 // transform overrides can change between frames while its rows are sampled.
 const probe=new T.Mesh();
 const intersects=o=>{
  const {material,matrix,bounds}=poses.get(o);
  if(!ray.ray.intersectsBox(bounds))return false;
  probe.geometry=o.geometry;probe.material=material;probe.matrixWorld.copy(matrix);
  hits.length=0;return ray.intersectObject(probe,false,hits).length>0;
 };
 const receivers=[],prepared=[];
 group.traverse(o=>{
  const roof=o.userData.layerObject?.startsWith('roomCeiling:'),part=o.userData.ceiling?.part;
  if(o.isMesh&&!o.userData.ceilingWashApplied&&(roof||part==='flat')&&!Array.isArray(o.material))receivers.push({o,roof});
 });
 for(const {o,roof} of receivers){
  yield;
  const {bounds}=poses.get(o),size=bounds.getSize(new T.Vector3()),height=bounds.min.y;
  const sources=segments.filter(({a})=>height-a.y>.002&&height-a.y<.8);if(!sources.length||size.x<.001||size.z<.001)continue;
  const width=Math.min(192,Math.max(16,Math.ceil(size.x/.04))),depth=Math.min(192,Math.max(16,Math.ceil(size.z/.04))),pixels=new Uint8Array(width*depth*4),point=new T.Vector3(),direction=new T.Vector3();let sum=0;
  const obstacles=blockers.filter(m=>m!==o);
  for(let y=0;y<depth;y++){
   yield;
   for(let x=0;x<width;x++){
    point.set(bounds.min.x+(x+.5)*size.x/width,height,bounds.min.z+(y+.5)*size.z/depth);ray.set(point.clone().addScaledVector(up,-.003),up);ray.near=0;ray.far=.006;if(!intersects(o))continue;const values=[0,0,0,0,0];
    for(const {a,b,sample}of sources){
     const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.z-a.z)*dz)/Math.max(1e-9,dx*dx+dz*dz))),source=a.clone().lerp(b,t),rise=point.y-source.y,d=Math.hypot(point.x-source.x,point.z-source.z),value=Math.exp(-d/.16)*smooth(.002,.035,rise)*(1-smooth(.5,.8,rise));
     if(value<=Math.max(values[sample],.004))continue;
     direction.copy(point).sub(source);const distance=direction.length();direction.normalize();ray.set(source.addScaledVector(direction,.0005),direction);ray.near=0;ray.far=distance-.002;
     if(!obstacles.some(intersects))values[sample]=value;
    }
    const glow=values.reduce((a,b)=>a+b,0)/5,i=(y*width+x)*4,v=Math.round(glow*255);pixels[i]=pixels[i+1]=pixels[i+2]=v;pixels[i+3]=255;sum+=glow;
   }
  }
  const energy=sum*size.x*size.z/(width*depth);
  prepared.push({o,roof,bounds,size,height,sources,width,depth,pixels,energy});
 }
 return ()=>{
 for(const {o,roof,bounds,size,height,sources,width,depth,pixels,energy} of prepared){
  o.userData.ceilingWashEnergy=energy;
  if(energy<.00001)continue;
  const texture=new T.DataTexture(pixels,width,depth,T.RGBAFormat);texture.minFilter=texture.magFilter=T.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
  const material=o.material.clone();o.material=material;o.userData.ceilingOwnMaterial=true;o.userData.ceilingWashApplied=true;material.addEventListener('dispose',()=>texture.dispose());
  const maskBounds=new T.Vector4(bounds.min.x,bounds.min.z,size.x,size.z);
  const emitters=[...new Set(sources.map(source=>source.emitter))];
  const active=()=>emitters.some(emitter=>{
   if(emitter.material?.emissiveIntensity<=0)return false;
   for(let node=emitter;node;node=node.parent)if(!node.visible)return false;
   return true;
  });
  washMasks.set(o,{texture,bounds:maskBounds,ceilingIds:new Set(sources.map(source=>source.id)),active});
  const reflected=reflectPaint&&(roof||o.userData.ceilingPaint);
  const visibleWash={value:1};
  const draw=o.onBeforeRender;
  o.onBeforeRender=function(...args){
   draw.apply(this,args);
   visibleWash.value=active()?1:0;
  };
  material.customProgramCacheKey=()=> 'ceiling-visible-wash-v3|'+reflected;
  material.onBeforeCompile=shader=>{
   shader.uniforms.furnishWashMask={value:texture};shader.uniforms.furnishWashBounds={value:maskBounds};shader.uniforms.furnishWashColor={value:new T.Color('#ffde9e')};
   shader.uniforms.furnishWashVisible=visibleWash;
   const varying='varying vec3 vFurnishWashPosition;varying vec3 vFurnishWashNormal;\n';
   shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFurnishWashPosition=(modelMatrix*vec4(transformed,1.0)).xyz;vFurnishWashNormal=normalize(mat3(modelMatrix)*normal);');
   const lightingChunk=reflected?'#include <aomap_fragment>':'#include <emissivemap_fragment>';
   shader.fragmentShader=varying+'uniform sampler2D furnishWashMask;uniform vec4 furnishWashBounds;uniform vec3 furnishWashColor;\n'+
    'uniform float furnishWashVisible;\n'+shader.fragmentShader.replace(lightingChunk,`${lightingChunk}
    vec2 washUV=(vFurnishWashPosition.xz-furnishWashBounds.xy)/furnishWashBounds.zw;
    float wash=texture2D(furnishWashMask,washUV).r*max(0.0,-vFurnishWashNormal.y*(gl_FrontFacing?1.0:-1.0));
    ${reflected?'reflectedLight.indirectDiffuse+=diffuseColor.rgb*furnishWashColor*wash*furnishWashVisible*0.1625;':
     'totalEmissiveRadiance+=furnishWashColor*wash*furnishWashVisible*0.1625;'}
   `);
  };
  // A virtual diffuse ceiling bounce is created only after direct light has
  // actually reached this receiver. It never originates below a sealed channel.
  const axis=size.x>=size.z?'x':'z',count=Math.min(4,Math.max(1,Math.ceil(size[axis]/3))),center=bounds.getCenter(new T.Vector3());
  for(let i=0;i<count;i++){
   const world=center.clone();world[axis]=bounds.min[axis]+size[axis]*(i+.5)/count;world.y=height-.015;
   ray.set(world,up);ray.near=0;ray.far=.03;if(!ray.intersectObject(o,false).length)continue;
   const lamp=new T.SpotLight('#ffde9e',(root.FurnishLighting||require('../core/lighting-core.js')).radiometric(energy*12/count),7,Math.PI*.45,1,2),target=new T.Object3D();lamp.position.copy(o.worldToLocal(world.clone()));target.position.copy(o.worldToLocal(world.clone().add(new T.Vector3(0,-1,0))));lamp.target=target;lamp.userData.ceilingStripLight='bounce';lamp.castShadow=true;lamp.shadow.mapSize.set(512,512);lamp.shadow.camera.near=.02;lamp.shadow.bias=-.0001;lamp.shadow.normalBias=.025;o.add(lamp,target);
  }
 }
 };
}
function applyWash(T,group,options){
 const steps=washSteps(T,group,options);
 let step;
 do{step=steps.next();}while(!step.done);
 step.value?.();
}

function preview({THREE,OrbitControls,host,data,focusLight=false,focusEnd=null,focusAssembly=false,bodies=[]}){
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.8;host.append(renderer.domElement);
 const scene=new THREE.Scene();scene.background=new THREE.Color('#e8e7e2');scene.add(new THREE.HemisphereLight(0xffffff,0x6b6861,2.5));const sun=new THREE.DirectionalLight(0xffffff,3);sun.position.set(2,5,3);scene.add(sun);const underside=new THREE.DirectionalLight(0xffffff,2);underside.position.set(-2,-5,1);scene.add(underside);underside.visible=data.items.some(c=>c.aluminum);
 function makeGroup(value){const group=syncIdentity.produce("ceiling-model.js:generator-call-6",()=>build(THREE,value,{bodies})),outline=new THREE.LineBasicMaterial({color:'#81796b',transparent:true,opacity:.55});for(const mesh of group.children.slice())if(mesh.userData.ceiling.part!=='light'&&!mesh.userData.ceiling.part.startsWith('panel'))group.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry,30),outline));if(!group.children.some(o=>o.material===outline))outline.dispose();
  const core=root.FurnishCeiling||(typeof require==='function'?require('../core/ceiling-core.js'):null),P=root.FurnishProducts||(typeof require==='function'?require('../core/product-rules.js'):null),ids=new Set(value.items.flatMap(c=>[...core.downlightHoles(c,bodies).map(h=>h.id),...core.panelReplacements(c,bodies).map(s=>s.fid)])),seen=new Set();
  for(const {f,vertical}of bodies){if(!ids.has(f.id)||seen.has(f.id)||!vertical)continue;seen.add(f.id);const builder=P.definition(f)?.ceilingPanel?root.FurnishBathHeaterModel:root.FurnishDownlightModel;if(!builder)continue;const model=builder.build(THREE,f);model.position.set(f.cx/1000,(vertical.bottom-P.value(f,'mountHeight'))/1000,f.cy/1000);model.rotation.y=-(f.rot||0)*Math.PI/180;model.scale.x=f.flip?-1:1;group.add(model);}
  return group;}
 function release(group){const materials=new Set();group.traverse(o=>{o.shadow?.dispose();o.geometry?.dispose();if(o.material)materials.add(o.material);});materials.forEach(m=>m.dispose());}
 let group=makeGroup(data);scene.add(group);
 const C=root.FurnishCeiling||require('../core/ceiling-core.js'),profile=data.items.find(c=>c.kind==='profile'),arc=focusLight&&profile&&C.lightLayout(profile).continuous,plate=focusEnd&&profile&&C.endCaps(profile).plates.find(p=>p.end===focusEnd);
 let endBox=null,endDirection=null;if(plate){const legs=C.route(profile),index=focusEnd==='start'?0:legs.length-1,leg=legs[index],L=Math.hypot(leg.b[0]-leg.a[0],leg.b[1]-leg.a[1]),t=C.tangent(leg),travel=Math.min(L,Math.max(80,plate.thickness+plate.lightGap+40)),points=[];for(const [u,d] of plate.section)for(const s of [0,travel]){const q=C.pointAt(profile,u,focusEnd==='start'?s:L-s,index);points.push(new THREE.Vector3(q[0]/1000,(profile.height-d)/1000,q[1]/1000));}endBox=new THREE.Box3().setFromPoints(points).expandByScalar(.025);endDirection=t.map((v,i)=>v*(focusEnd==='start'?1:-1)+leg.normal[i]*.8);}
 function framingBox(value,group){if(focusAssembly){const source=value.items.find(c=>c.kind==='profile'&&c.section.template?.kind==='upChannel');if(source){const pointsUD=C.sectionPoints(source.section),us=pointsUD.map(v=>v.u),ds=pointsUD.map(v=>v.d),leg=C.route(source)[0],L=Math.hypot(leg.b[0]-leg.a[0],leg.b[1]-leg.a[1]),points=[];for(const u of [Math.min(...us)-20,Math.max(...us)+90])for(const along of [L/2-Math.min(75,L/4),L/2+Math.min(75,L/4)])for(const d of [Math.min(...ds)-15,Math.max(...ds)+35]){const p=C.pointAt(source,u,along);points.push(new THREE.Vector3(p[0]/1000,(source.height-d)/1000,p[1]/1000));}return new THREE.Box3().setFromPoints(points);}}return new THREE.Box3().setFromObject(group);}
 const box=endBox||(arc?new THREE.Box3().setFromPoints(arc.rings.slice(1,-1).flatMap(ring=>ring.map((q,i)=>new THREE.Vector3(q[0]/1000,(profile.height-C.lightPolygon(profile.section.light)[i][1])/1000,q[1]/1000)))).expandByScalar(.03):framingBox(data,group)),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
 const camera=new THREE.PerspectiveCamera(40,1,.03,100);const leg=profile&&C.route(profile)[0],n=leg?.normal||[0,1],t=leg?C.tangent(leg):[1,0];
 const aspect=Math.max(.1,host.clientWidth/Math.max(180,host.clientHeight)),halfFov=Math.atan(Math.tan(Math.PI/9)*Math.min(1,aspect)),distance=Math.max(size.length()/2,.1)/Math.sin(halfFov)*1.15;
 const direction=endDirection||(profile?.path.segments&&!profile.path.closed?C.route(profile).reduce((sum,p)=>sum.map((v,i)=>v+p.normal[i]),[0,0]):n.map((v,i)=>v*1.1+t[i]*.85));
 camera.position.copy(center).add(new THREE.Vector3(direction[0],data.items.some(c=>c.aluminum)?-1.8:arc||plate?1.4:.65,direction[1]).normalize().multiplyScalar(distance));camera.lookAt(center);const controls=new OrbitControls(camera,renderer.domElement);controls.target.copy(center);controls.enableDamping=false;controls.update();
 const unbindNavigation=root.FurnishNavigation?.bindOrbit(renderer.domElement,()=>controls)||(()=>{});
 const draw=()=>renderer.render(scene,camera),resize=()=>{const w=host.clientWidth,h=Math.max(180,host.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();draw();},observer=new ResizeObserver(resize);observer.observe(host);controls.addEventListener('change',draw);resize();
 return {update(value){const oldBox=framingBox(data,group),oldCenter=oldBox.getCenter(new THREE.Vector3()),next=makeGroup(value),box=framingBox(value,next),center=box.getCenter(new THREE.Vector3()),delta=center.clone().sub(oldCenter),oldSize=oldBox.getSize(new THREE.Vector3()).length(),newSize=box.getSize(new THREE.Vector3()).length();scene.remove(group);release(group);group=next;data=value;underside.visible=data.items.some(c=>c.aluminum);scene.add(group);camera.position.add(delta);controls.target.add(delta);if(newSize>oldSize*1.35&&oldSize>0)camera.position.sub(controls.target).multiplyScalar(newSize/oldSize).add(controls.target);controls.update();draw();},dispose(){unbindNavigation();observer.disconnect();controls.dispose();release(group);renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}};
}
// View-only overrides. Restore before layers/clipping/export inspect the scene;
// neither production geometry nor saved materials are changed by this mode.
function createDisplay(THREE){
 const overrides=new Map(),materials=new Map(),outlines=new Map(),states=new Map(),position=new THREE.Vector3(),bounds=new THREE.Box3();
 function restore(){for(const [m,s]of overrides){m.material=s.material;m.visible=s.visible;m.castShadow=s.castShadow;m.renderOrder=s.renderOrder;}overrides.clear();for(const line of outlines.values())line.visible=false;}
 function clear(){restore();for(const m of materials.values())m.dispose();materials.clear();for(const line of outlines.values()){line.removeFromParent();line.geometry.dispose();line.material.dispose();}outlines.clear();states.clear();}
 function viewState(m,mode,progressive){
  const part=m.userData.ceiling?.part,roof=progressive&&m.userData.layerObject?.startsWith('roomCeiling:');if(!m.isMesh||!part&&!roof)return null;
  if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();bounds.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
  // Raster camera rays cull the structural roof from above, but path-traced
  // shadow rays still hit it. Exclude it only in the observation cutaway;
  // below the roof and in physical exports it remains an opaque light blocker.
  if(roof)return mode!=='solid'&&position.y>bounds.max.y?'hidden':'solid';
  const luminous=part==='light'||part==='diffuser',above=mode==='ghost'&&position.y>bounds.max.y,hidden=mode==='hidden'||above&&part==='panel-backing';
  return hidden?'hidden':above&&!luminous?'ghost':'solid';
 }
 function progressiveKey(group,camera,mode='solid'){
  camera.getWorldPosition(position);group.updateWorldMatrix(true,true);const mask=[];
  group.traverse(m=>{const s=viewState(m,mode,true);if(s)mask.push(s==='solid'?0:s==='ghost'?1:2);});return mask.join('');
 }
 function update(group,camera,mode='solid',{progressive=false}={}){
  restore();camera.getWorldPosition(position);group.updateWorldMatrix(true,true);let changed=false;
  group.traverse(m=>{
   const part=m.userData.ceiling?.part,next=viewState(m,mode,progressive);if(!next)return;
   if(states.get(m)!==next){states.set(m,next);changed=true;}
   if(next==='solid')return;
   overrides.set(m,{material:m.material,visible:m.visible,castShadow:m.castShadow,renderOrder:m.renderOrder});
   if(next==='hidden'){m.visible=false;return;}
   const source=m.material;
   let material=materials.get(source);
   if(!material){
    material=source.clone();material.transparent=true;material.opacity=.25;material.depthWrite=false;
    material.side=THREE.FrontSide;material.clippingPlanes=source.clippingPlanes;
    if(source.defines)material.defines={...source.defines};
    material.onBeforeCompile=source.onBeforeCompile;material.onBeforeRender=source.onBeforeRender;material.customProgramCacheKey=source.customProgramCacheKey;
    materials.set(source,material);
   }
   m.material=material;m.castShadow=false;m.renderOrder=1;
   if(part==='panel'||part==='panel-trim'){
    let line=outlines.get(m);if(!line){
     const edges=new THREE.EdgesGeometry(m.geometry),a=edges.attributes.position.array,vertices=[];m.geometry.computeBoundingBox();const top=m.geometry.boundingBox.max.y;
     for(let i=0;i<a.length;i+=6)if(Math.abs(a[i+1]-top)<1e-5&&Math.abs(a[i+4]-top)<1e-5)vertices.push(...a.slice(i,i+6));edges.dispose();
     const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));line=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:'#81796b',transparent:true,opacity:.45,depthWrite:false}));line.renderOrder=2;line.userData.ceilingViewHelper=true;m.add(line);outlines.set(m,line);
    }line.material.clippingPlanes=material.clippingPlanes;line.visible=true;
   }
  });return changed;
 }
 const sourceMaterial=mesh=>overrides.get(mesh)?.material??mesh.material;
 return {restore,clear,update,progressiveKey,sourceMaterial};
}
const api={build,preview,applyWash,washSteps,setLights,createDisplay,washMask:mesh=>washMasks.get(mesh)};if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishCeilingModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
