/* Shared production geometry. Metres in/out; y is the bottom unless documented. */
(function(root){
'use strict';
// Stable authoring-site labels: keep existing labels when moving code; allocate new labels for new sites.
const syncIdentity=root.FurnishPartIdentity||(typeof require==='function'?require('../core/part-identity.js'):null);
const rugTextureCache=new WeakMap(),rugRepeat=.16;

function rugTextures(T){
 if(rugTextureCache.has(T))return rugTextureCache.get(T);
 const asset=root.FurnishRugPileTexture||(typeof require==='function'&&require('../data/rug-pile-texture.js'));
 if(!asset)return null;
 const {size,linearMean,pixels}=asset,bytes=atob(pixels);
 const albedo=new Uint8Array(size*size*4),normals=new Uint8Array(albedo.length);
 for(let i=0;i<size*size;i++){
  const brightness=bytes.charCodeAt(3*i),x=bytes.charCodeAt(3*i+1),y=bytes.charCodeAt(3*i+2);
  const u=x/127.5-1,v=y/127.5-1;
  const z=Math.round(127.5*(1+Math.sqrt(Math.max(0,1-u*u-v*v))));
  albedo.set([brightness,brightness,brightness,255],4*i);
  normals.set([x,y,z,255],4*i);
 }
 const texture=(data,name)=>{
  const map=new T.DataTexture(data,size,size);
  map.name=name;map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
  return map;
 };
 const map=texture(albedo,'Woven rug color'),normalMap=texture(normals,'Woven rug normal');
 map.colorSpace=T.SRGBColorSpace;
 const textures={map,normalMap,linearMean};
 rugTextureCache.set(T,textures);
 return textures;
}

function createMaterial(THREE,color,options={}){
 const props={color,...options},Physical=props.clearcoat!==undefined||props.transmission!==undefined||props.specularIntensity!==undefined;
 if(Array.isArray(props.attenuationColor)){const c=new THREE.Color();props.attenuationColor=c.setRGB?c.setRGB(...props.attenuationColor):c;}
 return new (Physical?THREE.MeshPhysicalMaterial:THREE.MeshStandardMaterial)(props);
}
// These older cloth imports predate the OBJ smoothing field. Match both the
// article and its mesh so a replacement OBJ retains its own shading.
const legacyClothMeshes=new Map([
 ['706.359.89',[37440,0x7c3730db]],
 ['002.811.37',[37440,0xf0fd14e7]],
 ['103.522.71',[171072,0x45efc3de]]
]);
function matchesObjMesh(positions,known){
 if(!known||positions.length!==known[0])return false;
 let hash=2166136261;
 for(const coordinate of positions)hash=Math.imul(hash^Math.round(coordinate*1e6),16777619);
 return (hash>>>0)===known[1];
}
function legacyCloth(obj,article){
 return obj.smooth===undefined&&matchesObjMesh(obj.positions,legacyClothMeshes.get(article));
}
const svartsenapTile=.016,svartsenapMesh=[50670,0x3d35a294],svartsenapMaterials=new WeakMap();
function svartsenapTextures(T){
 if(svartsenapMaterials.has(T))return svartsenapMaterials.get(T);
 const size=64,color=new Uint8Array(size*size*4),normal=new Uint8Array(color.length),turn=2*Math.PI/size;
 const weave=(x,y)=>{
  const u=x*turn,v=y*turn,thread=12*u+.12*Math.sin(2*v+u);
  return Math.cos(thread)*(.74+.15*Math.cos(7*v+thread/12))+
    .16*Math.cos(9*v+3*u);
 };
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=4*(y*size+x),shade=Math.min(255,Math.round(248+7*weave(x,y)+2*Math.sin(2*x*turn+7*y*turn)));
  color.set([shade,shade,shade,255],i);
  const dx=.29*(weave(x+1,y)-weave(x-1,y)),dy=.29*(weave(x,y+1)-weave(x,y-1)),n=Math.hypot(dx,dy,1);
  normal.set([Math.round(127.5*(1-dx/n)),Math.round(127.5*(1-dy/n)),Math.round(127.5*(1+1/n)),255],i);
 }
 const map=new T.DataTexture(color,size,size),normalMap=new T.DataTexture(normal,size,size);
 map.colorSpace=T.SRGBColorSpace;
 for(const texture of [map,normalMap]){
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
 }
 const maps={map,normalMap};
 svartsenapMaterials.set(T,maps);
 return maps;
}
const velvetTile=.046,velvetTextures=new WeakMap();
function sanelaTextures(T){
 if(velvetTextures.has(T))return velvetTextures.get(T);
 const size=64,span=size*size*4,grain=new Uint8Array(span),normals=new Uint8Array(span);
 // Wrap each noise band independently so fine pile minifies without stripes.
 function noise(cells,seed){
  const values=Float32Array.from({length:cells*cells},()=>{
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   return seed/4294967296-.5;
  });
  const at=(x,y)=>values[(x+cells)%cells+(y+cells)%cells*cells];
  const blend=(a,b,t)=>a+(b-a)*t*t*(3-2*t);
  return (x,y)=>{
   const u=x*cells/size,v=y*cells/size,i=Math.floor(u),j=Math.floor(v);
   return blend(blend(at(i,j),at(i+1,j),u-i),blend(at(i,j+1),at(i+1,j+1),u-i),v-j);
  };
 }
 const fine=noise(37,731),loft=noise(17,1847),nap=noise(6,9059);
 const height=(x,y)=>fine(x,y)*.78+loft(x,y)*.22;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=4*(y*size+x),shade=Math.round(248+4*height(x,y)+9*nap(x,y));
  grain.set([shade,shade,shade,255],i);
  const dx=height(x+1,y)-height(x-1,y),dy=height(x,y+1)-height(x,y-1),length=Math.hypot(dx,dy,1);
  normals.set([127.5*(1-dx/length),127.5*(1-dy/length),127.5*(1+1/length),255],i);
 }
 function texture(pixels,name){
  const map=new T.DataTexture(pixels,size,size);
  map.name=name;map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
  return map;
 }
 const map=texture(grain,'SANELA cotton velvet color'),normalMap=texture(normals,'SANELA cotton velvet normal');
 map.colorSpace=T.SRGBColorSpace;
 const finish={map,normalMap};
 velvetTextures.set(T,finish);
 return finish;
}
function objMaterial(T,geometry,color){
 const surface={color:color||'#d9d2c5',roughness:.75,side:T.DoubleSide};
 if(geometry.userData.svartsenapCotton)
  return new T.MeshStandardMaterial({...surface,...svartsenapTextures(T),roughness:.91,normalScale:new T.Vector2(.35,.35)});
 if(!geometry.userData.sanelaVelvet)return new T.MeshStandardMaterial(surface);
 // glTF stores the effective sheen color, so fold the lobe weight into it.
 const pileTint=new T.Color(surface.color).lerp(new T.Color('#efe2cc'),.28).multiplyScalar(.76);
 return new T.MeshPhysicalMaterial({...surface,...sanelaTextures(T),roughness:.87,specularIntensity:.36,
  normalScale:new T.Vector2(.26,.26),sheen:1,sheenColor:pileTint,sheenRoughness:.66});
}
function indexObj(positions){
 const vertices=new Map(),indices=[],indexed=[];
 for(let i=0;i<positions.length;i+=3){
  const x=positions[i],y=positions[i+1],z=positions[i+2],key=x+','+y+','+z;
  let index=vertices.get(key);
  if(index===undefined){
   index=indexed.length/3;vertices.set(key,index);indexed.push(x,y,z);
  }
  indices.push(index);
 }
 return {positions:indexed,indices};
}
function splitClothCreases(T,{positions,indices}){
 const n=indices.length,pointCount=positions.length/3,edgeFaces=new Map();
 const parents=Int32Array.from({length:n},(_,i)=>i),faceNormals=new Float32Array(n);
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 const next=i=>i%3===2?i-2:i+1;
 const root=i=>{
  while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}
  return i;
 };
 for(let i=0;i<n;i+=3){
  a.fromArray(positions,3*indices[i]);
  b.fromArray(positions,3*indices[i+1]).sub(a);
  c.fromArray(positions,3*indices[i+2]).sub(a);
  b.cross(c).normalize().toArray(faceNormals,i);
  for(let j=i;j<i+3;j++){
   const x=indices[j],y=indices[next(j)],key=Math.min(x,y)*pointCount+Math.max(x,y);
   const edge=edgeFaces.get(key);
   if(!edge)edgeFaces.set(key,[j]);
   else edge.push(j);
  }
 }
 const crease=Math.cos(70*Math.PI/180);
 for(const edge of edgeFaces.values()){
  if(edge.length!==2)continue;
  const [u,v]=edge,followingU=next(u),followingV=next(v);
  if(indices[u]!==indices[followingV]||indices[v]!==indices[followingU])continue;
  a.fromArray(faceNormals,u-u%3);b.fromArray(faceNormals,v-v%3);
  if(a.dot(b)<crease)continue;
  parents[root(u)]=root(followingV);
  parents[root(v)]=root(followingU);
 }
 // A point can belong to several fans at a seam or folded edge. Each fan
 // gets its own vertex, while the original triangle order and positions stay.
 const fanIndices=new Int32Array(n).fill(-1),split=[];
 const corners=indices.map((point,i)=>{
  const fan=root(i);
  if(fanIndices[fan]<0){
   fanIndices[fan]=split.length/3;
   split.push(positions[3*point],positions[3*point+1],positions[3*point+2]);
  }
  return fanIndices[fan];
 });
 return {positions:split,indices:corners};
}
function objGeometry(THREE,obj,article){
 const geometry=new THREE.BufferGeometry(),cloth=legacyCloth(obj,article);
 const placeMat=article==='505.279.62'&&matchesObjMesh(obj.positions,svartsenapMesh);
 let {positions}=obj;
 if(cloth||obj.smooth===true){
  const indexed=indexObj(positions),mesh=cloth?splitClothCreases(THREE,indexed):indexed;
  positions=mesh.positions;
  geometry.setIndex(mesh.indices);
 }
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.computeVertexNormals();
 if(cloth&&article==='706.359.89'){
  // The two wide fabric panels face ±X in this saved mesh. Project the
  // sub-millimetre pile in their plane, using the original local metres.
  const uv=new Float32Array(positions.length/3*2);
  for(let i=0,j=0;i<positions.length;i+=3){
   uv[j++]=positions[i+2]/velvetTile;
   uv[j++]=positions[i+1]/velvetTile;
  }
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geometry.userData.sanelaVelvet=true;
 }
 if(placeMat){
  const uv=new Float32Array(positions.length/3*2);
  for(let i=0,j=0;i<positions.length;i+=3){
   uv[j++]=positions[i]/svartsenapTile;
   uv[j++]=positions[i+2]/svartsenapTile;
  }
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geometry.userData.svartsenapCotton=true;
 }
 return geometry;
}
function create(THREE,RoundedBoxGeometry,mat=(color,options={})=>createMaterial(THREE,color,options)){
const rugMaterials=new WeakMap();
function applyRugPile(mesh){
  const textures=rugTextures(THREE);
  if(!textures)return;
  const original=mesh.material;
  let material=rugMaterials.get(original);
  if(!material){
    const {map,normalMap,linearMean}=textures;
    material=original.clone();
    material.map=map;material.normalMap=normalMap;
    material.normalScale.set(.64,.64);
    // Match the old tint over a full repeat, within the standard PBR range.
    material.color.multiplyScalar(1/linearMean);
    material.color.setRGB(...material.color.toArray().map(value=>Math.min(1,value)));
    material.userData.floorReflectance='#'+original.color.getHexString();
    rugMaterials.set(original,material);
  }
  mesh.material=material;
  const {position,normal,uv}=mesh.geometry.attributes;
  for(let i=0;i<uv.count;i++){
    const horizontal=normal.getY(i)!==0;
    const u=normal.getX(i)!==0?position.getZ(i):position.getX(i);
    const v=horizontal?-position.getZ(i):position.getY(i);
    uv.setXY(i,u/rugRepeat,v/rugRepeat);
  }
}
const asMat = m => typeof m === 'string' ? mat(m) : m;
const sh = o => { o.castShadow = o.receiveShadow = true; return o; };
const mesh = (geo, m) => sh(syncIdentity.produce("model-primitives:site-1",()=>new THREE.Mesh(geo, asMat(m))));
const rot = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
function box(w, h, d, m, x = 0, y = 0, z = 0){
  const o = syncIdentity.produce("model-primitives:site-2",()=>mesh(new THREE.BoxGeometry(w, h, d), m)); o.position.set(x, y + h/2, z); return o;
}
function rbox(w, h, d, m, x = 0, y = 0, z = 0, r = .04){
  const o = syncIdentity.produce("model-primitives:site-3",()=>mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w/2-.001, h/2-.001, d/2-.001)), m)); o.position.set(x, y + h/2, z); return o;
}
function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, seg = 28){
  const o = syncIdentity.produce("model-primitives:site-4",()=>mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m)); o.position.set(x, y + h/2, z); return o;
}
// 旋转体：pts = [[半径, 高度], …] 自下而上，y = 底面
function lathe(pts, m, x = 0, y = 0, z = 0, seg = 40){
  const o = syncIdentity.produce("model-primitives:site-5",()=>mesh(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-4), h)), seg), m)); o.position.set(x, y, z); return o;
}
// 两点之间的圆杆，r0 在 a 端、r1 在 b 端（收分椅腿、斜撑）
function rod(a, b, r0, m, r1 = r0, seg = 12){
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = syncIdentity.produce("model-primitives:site-6",()=>mesh(new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), seg), m));
  o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); return o;
}
// 沿曲线的圆管（水龙头、扶手、灯臂）
const tube = (pts, r, m, seg = 40) => syncIdentity.produce("model-primitives:site-7",()=>mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), seg, r, 10), m));
// 椭球（靠垫、叶片、豆袋），y = 中心
function blob(rx, ry, rz, m, x = 0, y = 0, z = 0, seg = 24){
  const o = syncIdentity.produce("model-primitives:site-8",()=>mesh(new THREE.SphereGeometry(1, seg, Math.round(seg*.7)), m)); o.scale.set(rx, ry, rz); o.position.set(x, y, z); return o;
}
// 水平圆环，y = 中心
function ring(R, r, m, x = 0, y = 0, z = 0){ const o = syncIdentity.produce("model-primitives:site-9",()=>mesh(new THREE.TorusGeometry(R, r, 10, 48), m)); o.rotation.x = Math.PI/2; o.position.set(x, y, z); return o; }
function rrect(w, d, r){
  const s = new THREE.Shape(), x = -w/2, y = -d/2; r = Math.min(r, w/2 - .001, d/2 - .001);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
// 中空圆角框（浴缸、水槽沿、椅背框）：外 w×d、壁厚 t、高 h
function shell(w, d, h, t, r, m, x = 0, y = 0, z = 0){
  const s = syncIdentity.produce("model-primitives:site-10",()=>rrect(w, d, r)); s.holes.push(syncIdentity.produce("model-primitives:site-11",()=>rrect(w - 2*t, d - 2*t, Math.max(.004, r - t))));
  const geo = new THREE.ExtrudeGeometry(s, {depth:h, bevelEnabled:false, curveSegments:10}); geo.rotateX(-Math.PI/2);
  const o = syncIdentity.produce("model-primitives:site-12",()=>mesh(geo, m)); o.position.set(x, y, z); return o;
}
const darker = (hex, k = .8) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
const lighter = (hex, k = .2) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), k).getHexString();
// 四条收分腿：inset 为距边距离，r 为腿底半径（顶部略粗）
const legs = (g, w, d, h, m, inset = .05, r = .02) => syncIdentity.each("model-primitives.js:generator-1",[[-1,-1],[1,-1],[-1,1],[1,1]],([a, b]) => g.add(syncIdentity.produce("model-primitives:site-13",()=>rod([a*(w/2-inset), 0, b*(d/2-inset)], [a*(w/2-inset), h, b*(d/2-inset)], r*.7, m, r))));
const metal = () => mat('#cfd2d4', {metalness:.9, roughness:.25});
const chrome = () => mat('#eef0f2', {metalness:1, roughness:.08});
const hwMat = () => mat('#b9b3a8', {metalness:.85, roughness:.3});
const blackMetal = () => mat('#2b2b2d', {metalness:.6, roughness:.4});
const mirror = () => mat('#dfeaee', {metalness:.55, roughness:.06});
const ceramic = (o = {}) => mat('#fbfbf9', {roughness:.12, ...o});
const fabric = c => mat(c, {roughness:.96});
const woodM = c => mat(c, {roughness:.55});
const screenMat = (glow = '#1a2636') => mat('#0b0e13', {roughness:.1, metalness:.3, emissive:glow, emissiveIntensity:.35});
// One offline, deterministic landscape per production primitive set; no project state.
let televisionMaterial;
const televisionPicture=texture=>({
  // The picture is emitted by the display. Keep its diffuse reflection
  // subdued while retaining the base texture in exports.
  color:'#303030',map:texture,emissive:'#ffffff',emissiveMap:texture,
  emissiveIntensity:.65,roughness:.65,metalness:0
});
function tvScreenMat(imageData,onUpdate){
  if(imageData&&root.document&&THREE.CanvasTexture){
    const canvas=root.document.createElement('canvas');canvas.width=1024;canvas.height=576;
    const ctx=canvas.getContext('2d');
    if(ctx){
      ctx.fillStyle='#000';ctx.fillRect(0,0,1024,576);
      const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
      // Custom textures belong to their screen, outside the global material cache.
      const {color,...finish}=televisionPicture(texture);
      const material=createMaterial(THREE,color,finish);
      material.name='Furnish TV picture';material.userData.tvImageReady=false;
      const image=new root.Image();let disposed=false;
      material.addEventListener('dispose',()=>{disposed=true;image.onload=image.onerror=null;texture.dispose();});
      image.onload=()=>{if(disposed)return;const scale=Math.min(1024/image.naturalWidth,576/image.naturalHeight),w=image.naturalWidth*scale,h=image.naturalHeight*scale;ctx.drawImage(image,(1024-w)/2,(576-h)/2,w,h);texture.needsUpdate=true;material.userData.tvImageReady=true;onUpdate?.();};
      image.onerror=()=>{if(disposed)return;ctx.drawImage(tvScreenMat().map.image,0,0);texture.needsUpdate=true;material.userData.tvImageError=true;onUpdate?.();};
      image.src=imageData;return material;
    }
  }
  if(televisionMaterial)return televisionMaterial;
  if(!root.document||!THREE.CanvasTexture)return screenMat('#1f2b3a');
  const canvas=root.document.createElement('canvas');canvas.width=1024;canvas.height=576;
  const ctx=canvas.getContext('2d');if(!ctx)return screenMat('#1f2b3a');
  const sky=ctx.createLinearGradient(0,0,0,390);
  sky.addColorStop(0,'#548caa');sky.addColorStop(.65,'#b4cdd0');sky.addColorStop(1,'#f2d7ab');
  ctx.fillStyle=sky;ctx.fillRect(0,0,1024,576);
  ctx.fillStyle='#ffe7b7';ctx.beginPath();ctx.arc(740,175,39,0,Math.PI*2);ctx.fill();
  function ridge(points,color){ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(0,576);for(const [x,y] of points)ctx.lineTo(x,y);ctx.lineTo(1024,576);ctx.closePath();ctx.fill();}
  ridge([[0,310],[100,260],[210,305],[350,180],[470,290],[580,240],[720,320],[860,230],[1024,300]],'#829fa5');
  ridge([[0,365],[160,290],[285,355],[440,300],[570,370],[760,310],[900,350],[1024,320]],'#527f86');
  const lake=ctx.createLinearGradient(0,370,0,576);lake.addColorStop(0,'#acc5c4');lake.addColorStop(1,'#497e87');
  ctx.fillStyle=lake;ctx.fillRect(0,378,1024,198);
  ctx.strokeStyle='#dfd7b4';ctx.lineWidth=2;
  for(let i=0;i<19;i++){const y=391+i*8,x=740-Math.sin(i*2.3)*18-i*3;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+20+i*6,y);ctx.stroke();}
  ridge([[0,420],[90,432],[180,470],[280,492],[400,576]],'#284e57');
  ridge([[740,576],[820,506],[930,456],[1024,441]],'#355f64');
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const {color,...finish}=televisionPicture(texture);
  televisionMaterial=mat(color,finish);
  return televisionMaterial;
}
const glowMat = (c = '#fff4dc', e = '#ffdca0', k = .5) => mat(c, {emissive:e, emissiveIntensity:k, roughness:.9, side:THREE.DoubleSide});

// 拉手：y 为拉手中心，z 为门板正面
function pull(g, len, vert, x, y, z){
  const m = hwMat(), o = new THREE.Group();
  o.add(vert ? syncIdentity.produce("model-primitives:site-14",()=>box(.01, len, .01, m, 0, -len/2, .028)) : syncIdentity.produce("model-primitives:site-15",()=>box(len, .01, .01, m, 0, -.005, .028)));
  syncIdentity.each("model-primitives.js:generator-2",[-1, 1],s => o.add(vert ? syncIdentity.produce("model-primitives:site-16",()=>box(.008, .008, .028, m, 0, s*(len/2 - .015) - .004, .014)) : syncIdentity.produce("model-primitives:site-17",()=>box(.008, .008, .028, m, s*(len/2 - .015), -.004, .014))));
  o.position.set(x, y, z); g.add(o);
}
function knob(g, x, y, z){ const k = syncIdentity.produce("model-primitives:site-18",()=>cyl(.011, .014, .02, hwMat(), x, y - .01, z + .01, 16)); k.rotation.x = Math.PI/2; g.add(k, syncIdentity.produce("model-primitives:site-19",()=>blob(.014, .014, .008, hwMat(), x, y, z + .022, 12))); }
// 柜门 / 抽屉面板：x0..x0+w、y0..y0+h 区域内 nx 列 × ny 行，正面朝 +z（z = 柜体正面）
// hd：'bar' 金属拉手 | 'knob' 圆钮 | 'edge' 顶部隐形拉槽 | 'none'；hy：门拉手中心高度（null = 面板中部）
function fronts(g, x0, y0, w, h, z, nx, ny, m, hd = 'bar', hy = null){
  const gap = .005, pw = w/nx, ph = h/ny, fz = z + .018;
  g.add(syncIdentity.produce("model-primitives:site-20",()=>box(w, h, .002, '#2a2724', x0 + w/2, y0, z + .001)));                     // 缝隙里透出的暗色
  for(let i of syncIdentity.range("model-primitives.js:generator-3",0,nx,1,false))for(let j of syncIdentity.range("model-primitives.js:generator-4",0,ny,1,false)){
    const cx = x0 + pw*(i + .5), yb = y0 + ph*j, drawer = ph < .4 && pw >= ph;
    g.add(syncIdentity.produce("model-primitives:site-21",()=>rbox(pw - gap, ph - gap, .018, m, cx, yb + gap/2, z + .009, .003)));
    if (hd === 'none') continue;
    if (hd === 'edge'){ g.add(syncIdentity.produce("model-primitives:site-22",()=>box(pw - .05, .01, .006, '#3c3a37', cx, yb + ph - gap - .018, fz))); continue; }
    if (drawer){ hd === 'knob' ? syncIdentity.produce("model-primitives:site-23",()=>knob(g, cx, yb + ph/2, fz)) : syncIdentity.produce("model-primitives:site-24",()=>pull(g, Math.min(.3, pw*.45), false, cx, yb + ph/2, fz)); continue; }
    const len = Math.min(.45, ph*.35), hx = nx === 1 ? cx + pw/2 - .045 : (i % 2 ? cx - pw/2 + .04 : cx + pw/2 - .04);
    const y = Math.min(yb + ph - .05 - len/2, Math.max(yb + .05 + len/2, hy ?? yb + ph/2));
    hd === 'knob' ? syncIdentity.produce("model-primitives:site-25",()=>knob(g, hx, y, fz)) : syncIdentity.produce("model-primitives:site-26",()=>pull(g, len, true, hx, y, fz));
  }
}
const vasePts = (r, h) => [[0, 0], [r*.65, 0], [r, h*.32], [r*.92, h*.62], [r*.42, h*.86], [r*.5, h]];
function vase(g, x, y, z, r, h, c, R, flowers = true){
  g.add(syncIdentity.produce("model-primitives:site-27",()=>lathe(vasePts(r, h), mat(c, {roughness:.35, side:THREE.DoubleSide}), x, y, z, 32)));
  if (!flowers) return;
  const cols = ['#f3e6d8', '#e8b4a0', '#f6d27a', '#ffffff'];
  for(let k of syncIdentity.range("model-primitives.js:generator-5",0,5,1,false)){
    const a = k*1.26 + R()*.4, s = .03 + R()*.05, top = [x + Math.cos(a)*s, y + h + .12 + R()*.14, z + Math.sin(a)*s];
    g.add(syncIdentity.produce("model-primitives:site-28",()=>rod([x, y + h*.6, z], top, .003, '#6f8f4a', .003, 6)), syncIdentity.produce("model-primitives:site-29",()=>blob(.022, .018, .022, cols[k % 4], ...top, 12)));
  }
}
function tableLamp(g, x, y, z, s = 1){
  g.add(syncIdentity.produce("model-primitives:site-30",()=>lathe([[0, 0], [.06*s, 0], [.075*s, .05*s], [.08*s, .12*s], [.055*s, .2*s], [.018*s, .25*s], [.012*s, .3*s]], ceramic({roughness:.3}), x, y, z, 32)));
  g.add(syncIdentity.produce("model-primitives:site-31",()=>lathe([[.13*s, 0], [.1*s, .18*s]], glowMat('#f6ecd9', '#ffdca0', .35), x, y + .26*s, z, 40)), syncIdentity.produce("model-primitives:site-32",()=>blob(.03*s, .03*s, .03*s, glowMat('#fff', '#ffe2b0', 1), x, y + .31*s, z, 12)));
}
const plate = (g, r, x, y, z) => g.add(syncIdentity.produce("model-primitives:site-33",()=>lathe([[0, 0], [r*.6, 0], [r*.72, .008], [r, .02]], ceramic({side:THREE.DoubleSide}), x, y, z, 32)));
return {mat,asMat,sh,mesh,rot,box,rbox,cyl,lathe,rod,tube,blob,ring,rrect,shell,darker,lighter,legs,metal,chrome,hwMat,blackMetal,mirror,ceramic,fabric,woodM,screenMat,tvScreenMat,glowMat,pull,knob,fronts,vasePts,vase,tableLamp,plate,applyRugPile};
}
const api={create,objGeometry,objMaterial,createMaterial};if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishModelPrimitives=api;
})(typeof globalThis!=='undefined'?globalThis:this);
