/* Build a bounded light-transport scene and read its irradiance in WebGL. */
(function(root){
'use strict';
const core=root.FurnishIndoorDaylightCore;
const {exteriorGroundColor,horizontalSkyIrradiance,directionalSkyRadiance,cloudSkyModel,groundRadiance,luminance}=root.FurnishLighting||(typeof require==='function'&&require('../core/lighting-core.js'));
const workerUrl='src/render/indoor-daylight-worker.js';
const daylightDefine='FURNISH_BAKED_DAYLIGHT';
const voileScatter=.32;
const ceilingStructure=new Set(['flat','flat-back','section','end-cap','panel','panel-backing','panel-trim']);
const skyFaceSize=32;
const hdrRadianceGain=ground=>1.65*luminance(ground);
const floorReflectionRoughness=.15;
const floorPhotoElevationSpan=Math.PI/2;
const floorSkyBandStart=Math.sin(25*Math.PI/180)**2;
const floorSkyBandEnd=Math.sin(floorPhotoElevationSpan/2)**2;
const reflectionClipOffset=.006,reflectionMapSize=640;
// Scene nodes stay on the main thread when triangle data goes to the worker.
const reflectionMotionSources=new WeakMap();
const reflectionReceiverSources=new WeakMap();
const fixedReceiverRoomGeometry=new WeakSet();
// Preintegrate the rough HDR reflection of a horizontal floor. The window
// response still limits how much of this radiance is visible in the room.
function filterFloorReflection(source,width,height){
 const columns=width/2,result=new Float32Array(columns*height*4);
 const alpha=floorReflectionRoughness**2,alpha2=alpha**2,turn=2*Math.PI,band=floorPhotoElevationSpan;
 // Sample the GGX projected slope density once for every view elevation.
 const directions=Array.from({length:48},(_,i)=>{
  const u=(i+.5)/48,phi=i*Math.PI*(3-Math.sqrt(5));
  const slope=alpha*Math.sqrt(u/(1-u)),length=Math.hypot(1,slope);
  return [Math.cos(phi)*slope/length,1/length,Math.sin(phi)*slope/length];
 });
 for(let row=0;row<height;row++){
  const elevation=(.5-(row+.5)/height)*band,up=Math.sin(elevation),horizontal=Math.cos(elevation);
  const taps=[];
  if(up>0){
   const viewMask=Math.sqrt(1+alpha2*(1/(up*up)-1));
   for(const [x,y,z] of directions){
    const halfView=up*y-horizontal*x;
    const lightUp=2*halfView*y-up;
    if(halfView<=0||lightUp<=0)continue;
    const sourceX=Math.atan2(2*halfView*z,horizontal+2*halfView*x)*width/turn+.5;
    const sourceY=Math.max(0,Math.min(height-1,(.5-Math.asin(Math.min(1,lightUp))/band)*height-.5));
    const lightMask=Math.sqrt(1+alpha2*(1/(lightUp*lightUp)-1));
    // Smith masking and the half-vector Jacobian supply the relative weight.
    const weight=2*halfView/(y*(viewMask+lightMask));
    const column=Math.floor(sourceX),low=Math.floor(sourceY);
    taps.push([column,low,Math.min(height-1,low+1),sourceX-column,sourceY-low,weight]);
   }
  }
  if(!taps.length)taps.push([0,row,row,.5,0,1]);
  const total=taps.reduce((sum,tap)=>sum+tap[5],0);
  for(const [offset,low,high,u,v,weight] of taps){
   const gain=weight/total;
   for(let col=0;col<columns;col++){
    const left=(2*col+offset+width)%width,right=(left+1)%width;
    const at=4*(col+row*columns),a=4*(left+low*width),b=4*(right+low*width),c=4*(left+high*width),d=4*(right+high*width);
    for(let channel=0;channel<3;channel++){
     const lower=source[a+channel]*(1-u)+source[b+channel]*u,upper=source[c+channel]*(1-u)+source[d+channel]*u;
     result[at+channel]+=(lower*(1-v)+upper*v)*gain;
    }
   }
  }
 }
 return result;
}
function floorPhotoSkyMean(pixels,width,height){
 const boundary=row=>Math.sin(Math.max(0,(.5-row/height)*floorPhotoElevationSpan))**2;
 let sum=0,coverage=0;
 for(let row=0;row<height;row++){
  const weight=Math.min(floorSkyBandEnd,boundary(row))-Math.max(floorSkyBandStart,boundary(row+1));
  if(weight<=0)continue;
  for(let col=0;col<width;col++){
   const at=4*(row*width+col);
   sum+=weight*luminance([pixels[at],pixels[at+1],pixels[at+2]]);
  }
  coverage+=weight*width;
 }
 return coverage?sum/coverage:0;
}
function floorSkyMean(light,sun){
 const rows=8,columns=24;
 let sum=0;
 for(let row=0;row<rows;row++){
  // Equal steps in sin²(elevation) have equal projected solid angles.
  const y=Math.sqrt(floorSkyBandStart+(row+.5)*(floorSkyBandEnd-floorSkyBandStart)/rows);
  const horizon=Math.sqrt(1-y*y);
  for(let col=0;col<columns;col++){
   const phi=2*Math.PI*(col+.5)/columns,x=horizon*Math.cos(phi),z=horizon*Math.sin(phi);
   sum+=luminance(directionalSkyRadiance(light,x,y,z,x*sun.x+y*sun.y+z*sun.z));
  }
 }
 return sum/(rows*columns);
}
function writeFloorPhoto(target,offset,pixels,width,height,groundGain,skyGain){
 for(let row=0;row<height;row++){
  const elevation=(.5-(row+.5)/height)*floorPhotoElevationSpan;
  // The horizon strip contains trees and ground as well as open sky.
  const t=Math.min(1,Math.max(0,elevation/(Math.PI/15)));
  const gain=groundGain+(skyGain-groundGain)*t*t*(3-2*t);
  for(let col=0;col<width;col++){
   const at=4*(row*width+col);
   for(let channel=0;channel<3;channel++)target[offset+at+channel]=pixels[at+channel]*gain;
  }
 }
}
function planarWindowMask(T,renderer,defaultCamera,lighting){
 const scene=new T.Scene(),view=new T.PerspectiveCamera();
 scene.background=new T.Color(0);
 const up=new T.Vector3(),direction=new T.Vector3(),look=new T.Vector3();
 const plane={value:0};
 const halfFloat=renderer.extensions?.has('EXT_color_buffer_float');
 // RGB holds reflected radiance and alpha holds transmitted window light.
 const radianceScale={value:halfFloat?1:4};
 const uniforms={furnishPlanarMask:{value:null},furnishPlanarDepth:{value:null},furnishPlanarProjection:{value:new T.Matrix4()},
  furnishPlanarDepthProjection:{value:new T.Vector2()},
  furnishPlanarFloor:{value:new T.Vector2(0,0)},furnishPlanarRadianceScale:radianceScale};
 const vertexShader=`
  attribute float pane;
  attribute vec3 reflectance;
  #ifndef REFLECTION_PANE
   attribute vec3 planarReceiver;
   varying vec3 surfaceReceiver;
  #endif
  varying float transmission;
  varying vec3 furnishIrradiancePosition, surfaceColor;
  void main(){
   transmission=pane;furnishIrradiancePosition=position;surfaceColor=reflectance;
   #ifndef REFLECTION_PANE
    surfaceReceiver=planarReceiver;
   #endif
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
  }`;
 const fragmentShader=fragmentCode+`
  uniform float plane;
  uniform float furnishPlanarRadianceScale;
  varying float transmission;
  varying vec3 surfaceColor;
  #ifndef REFLECTION_PANE
   varying vec3 surfaceReceiver;
   ${receiverUniforms}
   ${roomReceiverField}
   ${roomFixtureField}
  #endif
  void main(){
   if(furnishIrradiancePosition.y<plane)discard;
   #ifdef REFLECTION_PANE
    gl_FragColor=vec4(transmission);
   #else
    vec3 world=furnishIrradiancePosition;
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    if(dot(n,cameraPosition-world)<0.0)n=-n;
    vec2 uv=(world.xz+n.xz*0.045-furnishIrradianceBounds.xy)*furnishIrradianceBounds.zw;
    vec3 radiance=vec3(0.0);
    if(all(greaterThanEqual(uv,vec2(0.0)))&&all(lessThan(uv,vec2(1.0)))){
     float room=floor(furnishRoomData(uv).r*255.0+0.5)-1.0;
     bool useSurface=furnishReceiverAtlasActive>0.0&&surfaceReceiver.x>0.0&&gl_FrontFacing;
     float code=floor(surfaceReceiver.z*65535.0+0.5);
     bool sharedCeiling=code>=32768.0;
     float fixedRoom=(sharedCeiling?65536.0-code:code)-1.0;
     if(useSurface&&fixedRoom>=0.0)room=fixedRoom;
     if(room>=0.0){
      vec3 p=clamp((world+n*0.145-furnishIrradianceOrigin)/furnishIrradianceStep,vec3(0.0),furnishIrradianceGrid-1.0);
      vec4 localDay=useSurface?furnishReceiverInRoom(surfaceReceiver.xy,sharedCeiling?0.0:room):vec4(0.0);
      // At full blend weight the atlas replaces the fallback volume.
      vec3 e=localDay.a>=0.5?vec3(0.0):furnishDirectionalIrradiance(p,n,room);
      if(useSurface){
       vec3 weight=n*n;
       ${blendReceiverDaylight}
      }
      radiance=e*surfaceColor*0.31830988618;
     }
    }
    gl_FragColor=vec4(radiance/furnishPlanarRadianceScale,0.0);
   #endif
  }`;
 const motions=new Map(),attributes=[],materials=[],delta=new T.Matrix4();
 let target,pose,key,floor,movingLast=false,positionsChanged=false,validMotion=true,meshBytes=0,motionBytes=0,revision=0,passMs=0;
 function hide(){uniforms.furnishPlanarFloor.value.y=0;}
 function clearMeshes(releaseMaterials=false){
  for(const mesh of [...scene.children]){
   scene.remove(mesh);mesh.geometry.dispose();
  }
  if(releaseMaterials){
   for(const material of materials)material?.dispose();
   materials.length=0;
  }
  motions.clear();attributes.length=0;
  meshBytes=motionBytes=0;movingLast=positionsChanged=false;validMotion=true;
 }
 function reset(){
  hide();uniforms.furnishPlanarMask.value=uniforms.furnishPlanarDepth.value=null;
  clearMeshes(true);
  target?.dispose();target=pose=key=null;floor=null;meshBytes=revision=passMs=0;
 }
 function capture(snapshot,geometryKey){
  pose=null;key=geometryKey;hide();
  floor=snapshot.reflectionFloor;
  const hasFloor=defaultCamera?.isPerspectiveCamera&&Number.isFinite(floor)&&snapshot.geometry.length>0;
  clearMeshes(!hasFloor);
  if(!hasFloor){
   target?.dispose();target=null;uniforms.furnishPlanarMask.value=uniforms.furnishPlanarDepth.value=null;
   return;
  }
  const data=snapshot.geometry,counts=[0,0],ranges=reflectionMotionSources.get(snapshot)??[];
  const receiverRanges=reflectionReceiverSources.get(snapshot)??[];
  for(let i=0;i<data.length;i+=core.stride)counts[Number(data[i+12]>0)]+=3;
  const positions=counts.map(count=>new Float32Array(3*count));
  const panes=new Uint8Array(counts[1]),colors=new Uint8Array(3*counts[0]),write=[0,0];
  const receiverCoordinates=receiverRanges.length?new Uint16Array(3*counts[0]):null;
  let rangeIndex=0,range=ranges[0],start;
  let receiverIndex=0,receiver=receiverRanges[0];
  for(let i=0;i<data.length;i+=core.stride){
   if(i===range?.first)start=write.slice();
   const pane=data[i+12],group=Number(pane>0),at=write[group];
   if(i===receiver?.end)receiver=receiverRanges[++receiverIndex];
   if(!group&&receiver&&i>=receiver.first){
    const {coords,index,first,indexStart}=receiver;
    const base=indexStart+3*(i-first)/core.stride;
    const vertices=index?[index.getX(base),index.getX(base+1),index.getX(base+2)]:[base,base+1,base+2];
    const room=Math.floor(coords.getX(vertices[0]));
    if(vertices.every(vertex=>coords.getY(vertex)>0&&coords.getY(vertex)<1&&
     coords.getX(vertex)>room&&Math.floor(coords.getX(vertex))===room)){
     for(const [j,vertex] of vertices.entries()){
      const offset=3*(at+j);
      receiverCoordinates[offset]=Math.round((coords.getX(vertex)-room)*65535);
      receiverCoordinates[offset+1]=Math.round(coords.getY(vertex)*65535);
      // Uint16 keeps the signed chart code in two's complement.
      receiverCoordinates[offset+2]=room;
     }
    }
   }
   for(let j=0;j<9;j++)positions[group][3*at+j]=data[i+j];
   if(group)panes.fill(Math.round(255*pane),at,at+3);
   else for(let j=0;j<3;j++){
    const channel=Math.round(255*Math.max(0,Math.min(1,data[i+9+j])));
    for(let v=0;v<3;v++)colors[3*(at+v)+j]=channel;
   }
   write[group]+=3;
   if(i+core.stride===range?.end){
    const {object,root}=range;
    let source=motions.get(object);
    if(!source){
     source={root,previous:object.matrixWorld.clone(),inverse:object.matrixWorld.clone().invert(),parts:[]};
     motions.set(object,source);
    }
    for(let j=0;j<positions.length;j++){
     if(start[j]===write[j])continue;
     const offset=3*start[j],base=positions[j].slice(offset,3*write[j]);
     source.parts.push({group:j,offset,base});motionBytes+=base.byteLength;
    }
    range=ranges[++rangeIndex];
   }
  }
  for(const [group,count] of counts.entries()){
   if(!count)continue;
   const geometry=new T.BufferGeometry();
   attributes[group]=new T.BufferAttribute(positions[group],3).setUsage(T.DynamicDrawUsage);
   geometry.setAttribute('position',attributes[group]);
   const transparent=group===1;
   if(transparent)geometry.setAttribute('pane',new T.BufferAttribute(panes,1,true));
   else{
    geometry.setAttribute('reflectance',new T.BufferAttribute(colors,3,true));
    if(receiverCoordinates)geometry.setAttribute('planarReceiver',new T.BufferAttribute(receiverCoordinates,3,true));
   }
   const material=materials[group]??=new T.ShaderMaterial({uniforms:{...lighting,plane,furnishPlanarRadianceScale:radianceScale},
    defines:transparent?{REFLECTION_PANE:1}:{},vertexShader,fragmentShader,side:T.DoubleSide,
    transparent,depthWrite:!transparent,blending:transparent?T.CustomBlending:T.NoBlending,
    blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.SrcAlphaFactor,
    forceSinglePass:true,toneMapped:false});
   material.defaultAttributeValues.planarReceiver=[0,0,0];
   // All coordinates already use the same geometry snapshot as the light solve.
   const mesh=new T.Mesh(geometry,material);
   mesh.frustumCulled=false;
   scene.add(mesh);
   meshBytes+=positions[group].byteLength+(transparent?panes.byteLength:colors.byteLength+(receiverCoordinates?.byteLength??0));
  }
 }
 function updatePositions(){
  for(const [object,source] of motions){
   let ancestor=object;
   while(ancestor&&ancestor!==source.root)ancestor=ancestor.parent;
   if(!ancestor)return false;
   const {previous,inverse,parts}=source;
   object.updateWorldMatrix(true,false);
   if(previous.equals(object.matrixWorld))continue;
   previous.copy(object.matrixWorld);
   const m=delta.multiplyMatrices(previous,inverse).elements;
   for(const {group,offset,base} of parts){
    const attribute=attributes[group],dest=attribute.array;
    for(let i=0;i<base.length;i+=3){
     const x=base[i],y=base[i+1],z=base[i+2],at=offset+i;
     dest[at]=m[0]*x+m[4]*y+m[8]*z+m[12];
     dest[at+1]=m[1]*x+m[5]*y+m[9]*z+m[13];
     dest[at+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
    }
    attribute.addUpdateRange(offset,base.length);
    attribute.needsUpdate=true;
   }
   positionsChanged=true;
  }
  return true;
 }
 function update(expectedKey,moving,camera=defaultCamera){
  if(key!==expectedKey||!scene.children.length){hide();return;}
  const checkPositions=moving||movingLast;
  movingLast=moving;
  if(checkPositions&&validMotion)validMotion=updatePositions();
  if(!validMotion){hide();return;}
  camera.updateWorldMatrix(true,false);
  const world=camera.matrixWorld.elements,projection=camera.projectionMatrix.elements;
  if(world[13]<=floor+.035){hide();return;}
  if(positionsChanged||!pose||!world.every((v,i)=>v===pose[i])||!projection.every((v,i)=>v===pose[i+16])){
   const start=performance.now();
   const ratio=camera.aspect;
   if(!(ratio>0&&Number.isFinite(ratio))){hide();return;}
   const width=Math.max(1,Math.round(reflectionMapSize*Math.min(1,ratio)));
   const height=Math.max(1,Math.round(reflectionMapSize*Math.min(1,1/ratio)));
   if(!target){
    const depthTexture=new T.DepthTexture(width,height,T.UnsignedIntType);
    target=new T.WebGLRenderTarget(width,height,{format:T.RGBAFormat,type:halfFloat?T.HalfFloatType:T.UnsignedByteType,depthBuffer:true,stencilBuffer:false,
     minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,depthTexture});
    target.texture.name='Furnish planar reflection';
    uniforms.furnishPlanarMask.value=target.texture;
    uniforms.furnishPlanarDepth.value=depthTexture;
   }else target.setSize(width,height);
   plane.value=floor+reflectionClipOffset;
   view.position.set(world[12],2*plane.value-world[13],world[14]);
   view.up.set(world[4],-world[5],world[6]);
   camera.getWorldDirection(direction);direction.y=-direction.y;
   view.lookAt(look.copy(view.position).add(direction));
   view.updateMatrixWorld(true);
   view.projectionMatrix.copy(camera.projectionMatrix);
   view.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
   uniforms.furnishPlanarProjection.value.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse);
   uniforms.furnishPlanarDepthProjection.value.set(projection[10],projection[14]);
   const oldTarget=renderer.getRenderTarget(),oldFace=renderer.getActiveCubeFace(),oldLevel=renderer.getActiveMipmapLevel();
   const oldClear=renderer.autoClear,shadow=renderer.shadowMap.enabled;
   try{
    renderer.autoClear=true;renderer.shadowMap.enabled=false;
    renderer.setRenderTarget(target);
    renderer.render(scene,view);
   }finally{
    renderer.setRenderTarget(oldTarget,oldFace,oldLevel);
    renderer.autoClear=oldClear;renderer.shadowMap.enabled=shadow;
   }
   positionsChanged=false;pose=[...world,...projection];revision++;passMs=performance.now()-start;
  }
  uniforms.furnishPlanarFloor.value.set(floor,1);
 }
 function status(){
  return {active:!!uniforms.furnishPlanarFloor.value.y,revision,floor,passMs,meshBytes,motionBytes,
   width:target?.width??0,height:target?.height??0,
   textureBytes:target?Math.ceil(target.width*target.height*(4+(halfFloat?8:4)*4/3)):0};
 }
 return {uniforms,capture,update,hide,reset,status,invalidateLighting:()=>{pose=null;}};
}
// Three.js flips X when sampling a data cubemap as scene background. These
// directions follow WebGL's face and row order, with that flip reversed.
const skyFaceDirections=[(u,v)=>[-1,-v,-u],(u,v)=>[1,-v,u],(u,v)=>[-u,1,v],
 (u,v)=>[-u,-1,-v],(u,v)=>[-u,-v,1],(u,v)=>[u,-v,-1]];
const smoothUnit=value=>{const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);};
function exteriorSky(T){
 let texture,key;
 return light=>{
  if(!light){texture?.dispose();texture=key=null;return null;}
  const size=skyFaceSize;
  const next=JSON.stringify([light.direction,light.world,light.sky,light.sun,light.sunColor,light.diffuseSky,light.cloudWorld,light.skyIrradiance,light.skyAzimuth]);
  if(next===key)return texture;
  if(!texture){
   const faces=skyFaceDirections.map(()=>new T.DataTexture(new Uint16Array(size**2*4),size,size,T.RGBAFormat,T.HalfFloatType));
   texture=new T.CubeTexture(faces);
   texture.type=T.HalfFloatType;
   texture.minFilter=texture.magFilter=T.LinearFilter;
   texture.generateMipmaps=false;
  }
  const sun=new T.Vector3().fromArray(light.direction).normalize();
  const sky=light.skyIrradiance??horizontalSkyIrradiance(light);
  const ground=groundRadiance(sky,light.sunColor.map(value=>value*light.sun*Math.max(0,sun.y)));
  texture.userData.ground=ground;
  for(const [face,direction] of skyFaceDirections.entries()){
   const data=texture.image[face].image.data;
   for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    const [x,y,z]=direction(2*(col+.5)/size-1,2*(row+.5)/size-1),length=Math.hypot(x,y,z),up=y/length;
    const mix=smoothUnit((up+.028)/.056),at=4*(col+row*size);
    const upper=mix>0?directionalSkyRadiance(light,x/length,Math.max(.001,up),z/length,(x*sun.x+y*sun.y+z*sun.z)/length):ground;
    for(let channel=0;channel<3;channel++){
     const daylight=ground[channel]+mix*(upper[channel]-ground[channel]);
     data[at+channel]=T.DataUtils.toHalfFloat(daylight);
    }
    data[at+3]=0x3c00;
   }
  }
  texture.needsUpdate=true;
  key=next;
  return texture;
 };
}
const horizonShader=`
 uniform samplerCube furnishOutdoorSky;
 uniform sampler2D furnishOutdoorPhoto;
 uniform float furnishOutdoorPhotoGain;
 uniform float furnishOutdoorPhotoOffset;
 uniform float furnishOutdoorHorizon;
 uniform float furnishOutdoorDisplayHDR;
 vec3 furnishOutdoorDisplay(vec3 radiance){
  if(furnishOutdoorDisplayHDR<=0.0)return radiance;
  // Show bright exterior surfaces without changing the radiance that lights the room.
  float brightness=dot(radiance,vec3(0.2126,0.7152,0.0722));
  float excess=max(0.0,brightness-0.85);
  return radiance*(1.0-excess*excess/((1.0+excess)*max(brightness,0.0001)));
 }
 vec3 furnishOutdoorRadiance(vec3 ray){
  vec3 sky=textureCube(furnishOutdoorSky,vec3(-ray.x,ray.yz)).rgb;
  float elevation=asin(clamp(ray.y,-1.0,1.0));
  float coverage=furnishOutdoorHorizon*(1.0-smoothstep(0.20,0.38,abs(elevation)));
  vec2 uv=vec2(furnishOutdoorPhotoOffset+atan(ray.z,ray.x)/6.28318530718,0.5-elevation/0.78539816339);
  // Differentiate the underlying ray so the panorama seam does not select
  // a coarser mip level from a one-turn discontinuity in the coordinates.
  float horizontal=max(0.0001,dot(ray.xz,ray.xz));
  vec2 du=vec2(-ray.z,ray.x)/(6.28318530718*horizontal);
  float dv=-1.0/(0.78539816339*sqrt(horizontal));
  vec3 dx=dFdx(ray),dy=dFdy(ray);
  vec3 photo=textureGrad(furnishOutdoorPhoto,uv,vec2(dot(du,dx.xz),dv*dx.y),vec2(dot(du,dy.xz),dv*dy.y)).rgb*furnishOutdoorPhotoGain;
  // Keep foliage contrast before the HDR highlight shoulder. This gain
  // belongs to the visible panorama, separate from the lighting and reflections.
  if(furnishOutdoorDisplayHDR>0.0)photo*=0.70;
  vec3 displaySky=mix(furnishOutdoorDisplay(sky),sky,smoothstep(-0.028,0.0,ray.y));
  return mix(displaySky,furnishOutdoorDisplay(photo),coverage);
 }
`;
function exteriorHorizon(T,scene,notify){
 const uniforms={furnishOutdoorSky:{value:null},furnishOutdoorPhoto:{value:null},
  furnishOutdoorPhotoGain:{value:0},furnishOutdoorPhotoOffset:{value:0},furnishOutdoorHorizon:{value:0},furnishOutdoorDisplayHDR:{value:0}};
 let image,mesh,radianceLimit;
 function prepare(){
  const asset=root.FurnishWindowLandscape;
  if(image||!scene||!asset?.image||typeof Image!=='function')return;
  const source=image=new Image();
  source.onload=()=>{
   source.onload=source.onerror=null;
   if(source!==image)return;
   const photo=new T.Texture(source);
   photo.name=asset.name;
   photo.colorSpace=T.SRGBColorSpace;
   photo.flipY=false;
   photo.wrapS=T.RepeatWrapping;
   photo.needsUpdate=true;
   uniforms.furnishOutdoorPhoto.value=photo;
   uniforms.furnishOutdoorPhotoOffset.value=asset.horizonOffset;
   radianceLimit=asset.radianceLimit;
   notify();
  };
  source.onerror=()=>{source.onload=source.onerror=null;};
  source.src=asset.image.replace(/\s/g,'');
 }
 function display(light,sky){
  const visible=!!(light&&uniforms.furnishOutdoorPhoto.value);
  if(!visible){if(mesh)mesh.visible=false;return false;}
  uniforms.furnishOutdoorSky.value=sky;
  uniforms.furnishOutdoorPhotoGain.value=hdrRadianceGain(sky.userData.ground)*radianceLimit;
  uniforms.furnishOutdoorHorizon.value=light.sky;
  if(!mesh){
   const material=new T.ShaderMaterial({uniforms,side:T.BackSide,depthTest:false,depthWrite:false,
    vertexShader:`
     varying vec3 furnishSkyRay;
     void main(){
      furnishSkyRay=position;
      gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);
      gl_Position.z=gl_Position.w;
     }
    `,
    fragmentShader:horizonShader+`
     varying vec3 furnishSkyRay;
     void main(){
      gl_FragColor=vec4(furnishOutdoorRadiance(normalize(furnishSkyRay)),1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
     }
    `});
   mesh=new T.Mesh(new T.BoxGeometry(1,1,1),material);
   mesh.name='Furnish HDR horizon';
   mesh.frustumCulled=false;
   mesh.renderOrder=-1000;
   scene.add(mesh);
  }
  mesh.visible=true;
  return true;
 }
 function dispose(){
  if(image){image.onload=image.onerror=null;image=null;}
  uniforms.furnishOutdoorPhoto.value?.dispose();
  uniforms.furnishOutdoorPhoto.value=uniforms.furnishOutdoorSky.value=null;
  if(mesh){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();mesh=null;}
 }
 return {uniforms,prepare,display,dispose};
}
const contactRange=.20;
function roomContactTexture(T,field,footprints){
 const {mask,mw,mh,bounds:[minX,minZ,maxX,maxZ],origin,step,ny}=field;
 const data=mask.slice(),height=new Float32Array(mw*mh);
 const dx=(maxX-minX)/mw,dz=(maxZ-minZ)/mh;
 const contactTexel=Math.max(dx,dz),sampleX=dx/Math.sqrt(12),sampleZ=dz/Math.sqrt(12);
 for(let i=0;i<height.length;i++)height[i]=mask[i*4]?origin[1]+step[1]*(ny-1)*(mask[i*4+1]*256+mask[i*4+2])/65535:NaN;
 const texture=new T.DataTexture(data,mw,mh);
 texture.minFilter=texture.magFilter=T.LinearFilter;
 texture.needsUpdate=true;
 const marginal=(edge,blur)=>edge/Math.sqrt(edge*edge+blur*blur);
 const interval=(center,half,blur)=>.5*(marginal(half-center,blur)-marginal(-half-center,blur));
 function occlusion(u,v,width,depth,blur){
  const reach=Math.max(0,Math.abs(u)-width,Math.abs(v)-depth);
  if(reach>=contactRange)return 0;
  return (1-reach/contactRange)*interval(u,width,blur)*interval(v,depth,blur);
 }
 const entries=new Map();
 let groupPose;
 function coverage(part){
  const {x,z,width,depth,cos,sin}=part;
  const rx=Math.abs(cos)*width+Math.abs(sin)*depth+contactRange;
  const rz=Math.abs(sin)*width+Math.abs(cos)*depth+contactRange;
  return [Math.max(0,Math.floor((x-rx-minX)/dx)),Math.max(0,Math.floor((z-rz-minZ)/dz)),
   Math.min(mw-1,Math.floor((x+rx-minX)/dx)),Math.min(mh-1,Math.floor((z+rz-minZ)/dz))];
 }
 function update(group){
  group.updateWorldMatrix(true,false);
  const nextGroupPose=group.matrixWorld.elements.join(','),groupMoved=nextGroupPose!==groupPose;
  groupPose=nextGroupPose;
  const seen=new Set(),dirty=[mw,mh,-1,-1];
  const invalidate=parts=>{for(const {rect:[x,z,X,Z]} of parts){
   dirty[0]=Math.min(dirty[0],x);dirty[1]=Math.min(dirty[1],z);
   dirty[2]=Math.max(dirty[2],X);dirty[3]=Math.max(dirty[3],Z);
  }};
  if(group.visible&&group.scale.y>=.99)for(const model of group.children){
   if(!model.visible||!model.userData.fid||!model.userData.floorBase?.known)continue;
   seen.add(model);
   const pose=[...model.position.toArray(),...model.quaternion.toArray(),...model.scale.toArray(),model.userData.floorBase.z].join(',');
   const previous=entries.get(model);
   if(!groupMoved&&pose===previous?.pose)continue;
   if(previous)invalidate(previous.parts);
   const parts=footprints(model).map(part=>({...part,rect:coverage(part)}));
   entries.set(model,{pose,parts});invalidate(parts);
  }
  for(const [model,{parts}] of entries)if(!seen.has(model)){
   invalidate(parts);entries.delete(model);
  }
  // Clear the old and new footprint together, then restore any neighbors
  // that overlap it. A moving item never leaves a shadow at its old pose.
  const [a,b,A,B]=dirty;
  if(a>A||b>B)return;
  for(let row=b;row<=B;row++)for(let col=a;col<=A;col++)data[4*(col+row*mw)+3]=0;
  for(const {parts} of entries.values())for(const {x,z,y,width,depth,cos,sin,rect:[u0,v0,u1,v1]} of parts){
   const ua=cos*sampleX-sin*sampleZ,va=sin*sampleX+cos*sampleZ;
   const ub=cos*sampleX+sin*sampleZ,vb=sin*sampleX-cos*sampleZ;
   for(let row=Math.max(b,v0);row<=Math.min(B,v1);row++)for(let col=Math.max(a,u0);col<=Math.min(A,u1);col++){
    const index=col+row*mw,gap=y-height[index];
    if(!(gap>=-.012&&gap<contactRange))continue;
    const px=minX+(col+.5)*dx-x,pz=minZ+(row+.5)*dz-z;
    const u=cos*px-sin*pz,v=sin*px+cos*pz;
    const rise=Math.max(0,gap),blur=.022+rise;
    // Average a sharp shadow over the texel area so a narrow foot does not
    // change weight as it crosses the centers of the floor texture.
    const shade=blur<contactTexel?.25*(occlusion(u+ua,v+va,width,depth,blur)+occlusion(u-ua,v-va,width,depth,blur)+
     occlusion(u+ub,v+vb,width,depth,blur)+occlusion(u-ub,v-vb,width,depth,blur)):occlusion(u,v,width,depth,blur);
    const shadow=Math.round(255*(1-rise/contactRange)*shade);
    const alpha=4*index+3;
    data[alpha]=Math.max(data[alpha],shadow);
   }
  }
  texture.needsUpdate=true;
 }
 return {texture,update};
}
function supportFootprint(T,mesh,transform,depth){
 const position=mesh.geometry.attributes.position,index=mesh.geometry.index;
 const points=new Float32Array(position.count*3),point=new T.Vector3(),outline=new T.Box3();
 let bottom=Infinity;
 for(let i=0;i<position.count;i++){
  point.fromBufferAttribute(position,i).applyMatrix4(transform).toArray(points,3*i);
  bottom=Math.min(bottom,points[3*i+1]);
 }
 // Clip triangles to the lowest part of the support. A sloping leg or
 // pedestal must not project its wider upper section onto the floor.
 const cut=bottom+depth;
 for(let i=0;i<points.length;i+=3){
  if(points[i+1]<=cut)outline.expandByPoint(point.fromArray(points,i));
 }
 const count=index?.count??position.count;
 for(let i=0;i+2<count;i+=3){
  for(let edge=0;edge<3;edge++){
   const u=i+edge,v=i+(edge+1)%3;
   const a=3*(index?index.getX(u):u),b=3*(index?index.getX(v):v);
   const y=points[a+1],Y=points[b+1];
   if((y<cut)===(Y<cut))continue;
   const t=(cut-y)/(Y-y);
   point.set(points[a]+t*(points[b]-points[a]),cut,points[a+2]+t*(points[b+2]-points[a+2]));
   outline.expandByPoint(point);
  }
 }
 return outline;
}
function contactFootprints(T){
 const cached=new WeakMap(),inverse=new T.Matrix4(),matrix=new T.Matrix4(),bounds=new T.Box3(),center=new T.Vector3(),size=new T.Vector3();
 return model=>{
  model.updateWorldMatrix(false,false);
  let parts=cached.get(model);
  if(!parts){
   model.updateWorldMatrix(false,true);
   inverse.copy(model.matrixWorld).invert();
   parts=[];
   model.traverseVisible(mesh=>{
    if(!mesh.isMesh||!mesh.castShadow||mesh.isInstancedMesh||mesh.userData.modelError||[mesh.material].flat().every(
     m=>!m||m.transparent||m.transmission>0))return;
    const detail=mesh.userData;
    if(detail.door||detail.cabinetDoorSize||detail.cabinetFoldDoor||detail.cabinetPart||detail.cabinetDrawerBoard==='front')return;
    mesh.geometry.boundingBox??mesh.geometry.computeBoundingBox();
    if(!mesh.geometry.boundingBox)return;
    matrix.multiplyMatrices(inverse,mesh.matrixWorld);
    bounds.copy(mesh.geometry.boundingBox).applyMatrix4(matrix);
    if(bounds.isEmpty())return;
    bounds.getSize(size);
    if(size.x<.012||size.z<.012||size.y<.004)return;
    parts.push({mesh,local:bounds.clone(),transform:matrix.clone()});
   });
   cached.set(model,parts);
  }
  const m=model.matrixWorld.elements,axis=Math.hypot(m[0],m[2]),across=Math.hypot(m[8],m[10]);
  const upright=axis>0&&across>0&&m[5]>0&&Math.abs(m[1])+Math.abs(m[9])<.001;
  const cos=upright?m[0]/axis:1,sin=upright?-m[2]/axis:0;
  const floor=model.userData.floorBase.z/1000;
  return parts.flatMap(part=>{
   let footprint=part.local;
   bounds.copy(footprint).applyMatrix4(model.matrixWorld);
   if(bounds.max.y<floor-.025||bounds.min.y>floor+contactRange)return [];
   if(upright&&footprint.max.y-footprint.min.y>.035/m[5]){
    const depth=.035/m[5];
    if(depth!==part.depth){
     part.support=supportFootprint(T,part.mesh,part.transform,depth);
     part.depth=depth;
    }
    footprint=part.support;
    bounds.copy(footprint).applyMatrix4(model.matrixWorld);
   }
   if(bounds.min.y<floor-.025||bounds.min.y>floor+contactRange)return [];
   if(upright){footprint.getCenter(center).applyMatrix4(model.matrixWorld);footprint.getSize(size);size.x*=axis;size.z*=across;}
   else{bounds.getCenter(center);bounds.getSize(size);}
   return [{x:center.x,z:center.z,y:bounds.min.y,width:size.x*.5,depth:size.z*.5,cos,sin}];
  });
 };
}
function aperture(rect,bottom,top,wx,wz){
 const [x,z,X,Z]=rect;
 const alongX=X-x>=Z-z;
 const [near,far,start,end]=alongX?[wz(z),wz(Z),wx(x),wx(X)]:[wx(x),wx(X),wz(z),wz(Z)];
 return {axis:alongX?2:0,plane:(near+far)/2,near,far,start,end,bottom,top};
}
const maxWindowMullions=4,windowFrameTolerance=.002;
function windowFrame(opening,stiles,rails){
 if(!stiles.length&&!rails.length)return;
 const {start,end,bottom,top}=opening;
 let left=start,right=end,lower=bottom,upper=top;
 const mullions=[];
 for(const [lo,hi] of stiles.sort((a,b)=>a[0]-b[0])){
  if(lo<=left+windowFrameTolerance)left=Math.max(left,hi);
  else if(hi>=end-windowFrameTolerance)right=Math.min(right,lo);
  else if(mullions.length&&lo<=mullions.at(-1)[1])mullions.at(-1)[1]=Math.max(mullions.at(-1)[1],hi);
  else mullions.push([lo,hi]);
 }
 for(const [lo,hi] of rails){
  if(lo<=bottom+windowFrameTolerance)lower=Math.max(lower,hi);
  if(hi>=top-windowFrameTolerance)upper=Math.min(upper,lo);
 }
 if(right<=left||upper<=lower)return;
 const u=(start+end)*.5,v=(bottom+top)*.5;
 return {edges:[left-u,right-u,lower-v,upper-v],mullions:mullions
  .map(([lo,hi])=>[Math.max(lo,left),Math.min(hi,right)]).filter(([lo,hi])=>lo<hi)
  .sort((a,b)=>(b[1]-b[0])-(a[1]-a[0])).slice(0,maxWindowMullions).map(([lo,hi])=>[lo-u,hi-u])};
}
const wallReceiver=d=>!!(d.bayPlatform||d.bayHeaderPart||d.paintFaces||d.wallFinish||d.wallTiling||d.recessWall&&!d.walkOnly);
const duvetAssets=new Set(['duvet-y83b33@1','duvet-y17b02@1']);
const roomCeilingPrefix='roomCeiling:';
const ceilingReceiver=d=>d.layerObject?.startsWith(roomCeilingPrefix)||!!d.ceilingPaint||!!d.beam;
const roomFloorReceiver=d=>d.floor&&d.room!==undefined;
const floorWindowProjection=(d,material)=>!!roomFloorReceiver(d)&&(material.roughness<.23||!!material.roughnessMap||
 material.clearcoat>.03&&(material.clearcoatRoughness<.23||!!material.clearcoatRoughnessMap));
const rugReceiver=d=>!!d.floorContactReceiver;
function tabletopReceiver(mesh){
 const {cherryCoffeePart,foldingTablePart}=mesh.userData;
 if(cherryCoffeePart==='white-stone')return mesh.parent;
 if(foldingTablePart?.endsWith('-ivory-top')&&!mesh.parent?.userData.folded)return mesh.parent?.parent;
 return null;
}
function cabinetReceiverAxis(mesh){
 const {userData:d,geometry:g,material}=mesh;
 if(g?.type!=='BoxGeometry'||!material?.isMeshStandardMaterial||material.transparent||material.transmission>0||
    !(d.cabinetSide||d.cabinetEndPanel||d.cabinetShelf||['operationBack','counter','displayBottom','displayTop'].includes(d.cabinetSection)))return -1;
 for(let object=mesh;object;object=object.parent)if(!object.visible||object.userData.motion)return -1;
 const {width,height,depth}=g.parameters,dimensions=[width,height,depth];
 const thin=Math.min(...dimensions),axis=dimensions.indexOf(thin),sides=dimensions.filter((_,i)=>i!==axis);
 return thin<=.08&&Math.min(...sides)>=.18?axis:-1;
}
const maxTabletopContacts=24,tabletopReach=.045;
const maxRugContacts=12;
function rugContacts(T){
 const count={value:0};
 const boxes={value:Array.from({length:maxRugContacts},()=>new T.Vector4())};
 const edges={value:Array.from({length:maxRugContacts},()=>new T.Vector4())};
 const center=new T.Vector3(),size=new T.Vector3();
 let rugs=[];
 function scan(group){
  rugs=[];
  for(const model of group?.children??[]){
   // The outer layer defines the visible edge. Inner bands sit farther in.
   const mesh=model.children.find(child=>child.isMesh&&rugReceiver(child.userData));
   if(mesh&&model.userData.floorBase?.known){
    mesh.geometry.boundingBox??mesh.geometry.computeBoundingBox();
    if(mesh.geometry.boundingBox)rugs.push({model,mesh});
   }
  }
  count.value=0;
 }
 function update(group){
  let used=0;
  if(group.visible&&group.scale.y>=.99)for(const {model,mesh} of rugs){
   if(used===maxRugContacts)break;
   if(model.parent!==group||!model.visible||!mesh.visible)continue;
   mesh.updateWorldMatrix(true,false);
   const m=mesh.matrixWorld.elements,sx=Math.hypot(m[0],m[2]),sz=Math.hypot(m[8],m[10]);
   if(sx===0||sz===0||m[5]<=0||Math.abs(m[1])+Math.abs(m[9])>.001)continue;
   const box=mesh.geometry.boundingBox;
   box.getCenter(center).applyMatrix4(mesh.matrixWorld);
   box.getSize(size);
   const height=size.y*m[5],bottom=center.y-height*.5;
   if(height<=0||height>.030)continue;
   boxes.value[used].set(center.x,center.z,size.x*sx*.5,size.z*sz*.5);
   edges.value[used].set(m[0]/sx,-m[2]/sx,bottom,height);
   used++;
  }
  count.value=used;
 }
 return {scan,update,uniforms:{furnishRugCount:count,furnishRugBoxes:boxes,furnishRugEdges:edges}};
}
const rugContactShader=`
 uniform int furnishRugCount;
 uniform vec4 furnishRugBoxes[${maxRugContacts}];
 uniform vec4 furnishRugEdges[${maxRugContacts}];
 float furnishRugContact(vec3 point){
  float blocked=0.0;
  for(int i=0;i<${maxRugContacts};i++){
   if(i>=furnishRugCount)break;
   vec4 box=furnishRugBoxes[i],edge=furnishRugEdges[i];
   float gap=edge.z-point.y;
   if(gap< -0.003||gap>0.012)continue;
   vec2 delta=point.xz-box.xy;
   vec2 outside=abs(vec2(dot(delta,vec2(edge.x,-edge.y)),dot(delta,edge.yx)))-box.zw;
   if(max(outside.x,outside.y)<0.0)continue;
   float distance=length(max(outside,vec2(0.0)));
   if(distance>=0.035)continue;
   // The elevation angle to the rug edge bounds the blocked hemisphere.
   // Only add the near edge that is too fine for the receiver texture.
   float horizon=1.0-distance*inversesqrt(distance*distance+edge.w*edge.w);
   float visibleEdge=1.0-smoothstep(0.003,0.012,gap);
   blocked=max(blocked,horizon*visibleEdge*(1.0-smoothstep(0.020,0.035,distance)));
  }
  return 0.21*blocked;
 }
`;
function seatContacts(T){
 const records=new WeakMap();
 const local=new T.Matrix4(),relative=new T.Matrix4(),point=new T.Vector3();
 let active=new Set();
 function triangles(geometry,transform){
  const {position}=geometry.attributes,index=geometry.index,count=index?.count??position.count;
  const data=new Float32Array(Math.floor(count/3)*core.stride);
  for(let i=0;i+2<count;i+=3)for(let k=0;k<3;k++){
   point.fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(transform);
   point.toArray(data,i/3*core.stride+3*k);
  }
  return data;
 }
 function scan(group){
  const retained=new Set();
  group?.traverseVisible(seat=>{
   if(!seat.isMesh||seat.userData.furnishPartSource!=='armchair-berlin-v1:seat-cushion')return;
   const pillow=seat.parent?.children.find(mesh=>mesh.isMesh&&mesh.visible&&
    mesh.userData.furnishPartSource==='armchair-berlin-v1:waist-pillow');
   if(!pillow)return;
   let row=records.get(seat);
   // The siblings' relative transform is independent of scene translation,
   // rotation or mirror. Use their local matrices to avoid roundoff churn.
   if(seat.matrixAutoUpdate)seat.updateMatrix();
   if(pillow.matrixAutoUpdate)pillow.updateMatrix();
   relative.copy(seat.matrix).invert().multiply(pillow.matrix);
   if(row?.mask.value&&row.seat===seat.geometry&&row.pillow===pillow.geometry&&row.pose.equals(relative)){
    retained.add(seat);return;
   }
   if(!seat.geometry.boundingBox)seat.geometry.computeBoundingBox();
   const {min,max}=seat.geometry.boundingBox,bounds=[min.x,min.z,max.x,max.z];
   if(max.x<=min.x||max.z<=min.z)return;
   const width=Math.min(80,Math.ceil((max.x-min.x)/.012)),height=Math.min(80,Math.ceil((max.z-min.z)/.012));
   const mask=core.seatContactMask(triangles(seat.geometry,local),triangles(pillow.geometry,relative),bounds,max.y,width,height);
   if(!mask)return;
   const texture=new T.DataTexture(mask,width,height,T.RedFormat,T.UnsignedByteType);
   texture.magFilter=texture.minFilter=T.LinearFilter;
   texture.needsUpdate=true;
   row??={mask:{value:null},bounds:{value:new T.Vector4()},active:{value:0}};
   row.mask.value?.dispose();row.mask.value=texture;row.active.value=1;
   row.bounds.value.set(min.x,min.z,1/(max.x-min.x),1/(max.z-min.z));
   row.seat=seat.geometry;row.pillow=pillow.geometry;row.pose=relative.clone();
   records.set(seat,row);retained.add(seat);
  });
  for(const seat of active)if(!retained.has(seat)){
   const row=records.get(seat);
   row.mask.value.dispose();row.mask.value=null;row.active.value=0;
  }
  active=retained;
 }
 return {scan,get:mesh=>active.has(mesh)?records.get(mesh):null};
}
function tabletopContacts(T){
 const boxes={value:Array.from({length:maxTabletopContacts},()=>new T.Vector4())};
 const shapes={value:Array.from({length:maxTabletopContacts},()=>new T.Vector4())},count={value:0};
 const caster=new T.Raycaster(),bounds=new T.Box3(),localBounds=new T.Box3(),foot=new T.Box3();
 const matrix=new T.Matrix4(),inverse=new T.Matrix4(),center=new T.Vector3(),size=new T.Vector3();
 let entries=[],receivers=new WeakSet();
 const shown=(mesh,group)=>{
  for(let o=mesh;o;o=o.parent){
   if(!o.visible)return false;
   if(o===group)return true;
  }
  return false;
 };
 function scan(group){
  entries=[];receivers=new WeakSet();count.value=0;
  if(!group?.visible||group.scale.y<.99)return;
  group.updateWorldMatrix(true,true);
  const tables=[];
  group.traverseVisible(mesh=>{
   if(!mesh.isMesh)return;
   const counter=mesh.userData.kitchenSlab;
   if(!counter&&!tabletopReceiver(mesh))return;
   if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
   const box=mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
   if(!counter&&box.max.y-box.min.y>.028)return;
   tables.push({mesh,box,counter});
   // The stone profile already shades the tray against its top.
   if(!counter&&mesh.userData.cherryCoffeePart!=='white-stone')receivers.add(mesh);
  });
  if(!tables.length)return;
  caster.ray.direction.set(0,-1,0);caster.far=tabletopReach+.004;
  for(const model of group.children){
   if(!model.visible||!model.userData.fid||entries.length>=maxTabletopContacts)continue;
   bounds.setFromObject(model).getSize(size);
   if(size.y>.45||Math.min(size.x,size.z)<.012||Math.max(size.x,size.z)>.68)continue;
   bounds.getCenter(center);
   caster.ray.origin.set(center.x,bounds.min.y+.004,center.z);
   const top=tables.find(({mesh,box})=>bounds.min.y>=box.max.y-.002&&bounds.min.y<box.max.y+tabletopReach&&
    center.x>=box.min.x&&center.x<=box.max.x&&center.z>=box.min.z&&center.z<=box.max.z&&caster.intersectObject(mesh,false).length);
   if(!top)continue;
   const baseY=bounds.min.y,height=size.y,parts=[];
   const axes=model.matrixWorld.elements,sx=Math.hypot(axes[0],axes[2]),sz=Math.hypot(axes[8],axes[10]);
   const upright=sx>0&&sz>0&&axes[5]>0&&Math.abs(axes[1])+Math.abs(axes[9])<.001;
   inverse.copy(model.matrixWorld).invert();localBounds.makeEmpty();foot.makeEmpty();
   model.traverseVisible(mesh=>{
    if(!mesh.isMesh||mesh.isInstancedMesh||!mesh.castShadow||![mesh.material].flat().some(m=>m?.color&&!m.transparent&&!m.transmission))return;
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    const box=mesh.geometry.boundingBox;
    if(!box)return;
    matrix.multiplyMatrices(inverse,mesh.matrixWorld);
    localBounds.union(box.clone().applyMatrix4(matrix));
    parts.push({mesh,transform:matrix.clone()});
    if(height<.028)receivers.add(mesh);
   });
   if(!parts.length||localBounds.isEmpty())continue;
   const cos=upright?axes[0]/sx:1,sin=upright?-axes[2]/sx:0;
   const modelPose=model.matrixWorld.clone(),topPose=top.mesh.matrixWorld.clone();
   // Thin irregular surfaces have exposed fibers at their own lowest height.
   // Put the footprint just below them so they cannot shade themselves.
   const contactY=baseY-(height<.010?.0003:0);
   const addShape=(extent,blur)=>{
    if(entries.length>=maxTabletopContacts||extent.isEmpty())return;
    if(upright){extent.getCenter(center).applyMatrix4(model.matrixWorld);extent.getSize(size);size.x*=sx;size.z*=sz;}
    else{bounds.copy(extent).applyMatrix4(model.matrixWorld).getCenter(center);bounds.getSize(size);}
    if(size.x<.008||size.z<.008)return;
    entries.push({model,top:top.mesh,modelPose,topPose,box:[center.x,center.z,size.x*.5,size.z*.5],shape:[contactY,blur,cos,sin]});
    if(top.counter)receivers.add(top.mesh);
   };
   if(upright&&height>.018){
    const cutoff=localBounds.min.y+.009/axes[5];
    for(const {mesh,transform} of parts){
     const bottom=mesh.geometry.boundingBox.clone().applyMatrix4(transform).min.y;
     if(bottom<cutoff)foot.union(supportFootprint(T,mesh,transform,cutoff-bottom));
    }
    addShape(foot,.008);
   }
   addShape(localBounds,Math.min(.033,.004+height*.46));
  }
 }
 function update(group){
  let usable=0;
  if(group.visible&&group.scale.y>=.99)for(const entry of entries){
   const {model,top,modelPose,topPose,box,shape}=entry;
   if(!shown(model,group)||!shown(top,group))continue;
   model.updateWorldMatrix(true,false);top.updateWorldMatrix(true,false);
   if(!model.matrixWorld.equals(modelPose)||!top.matrixWorld.equals(topPose))continue;
   boxes.value[usable].fromArray(box);shapes.value[usable].fromArray(shape);usable++;
  }
  count.value=usable;
 }
 return {scan,update,receives:mesh=>receivers.has(mesh),uniforms:{furnishTableContactBoxes:boxes,furnishTableContactShapes:shapes,furnishTableContactCount:count}};
}
function prepareReceiverGeometry(T,groups){
 for(const group of groups)group.traverse(mesh=>{
  const d=mesh.userData,geometry=mesh.geometry;
  const anchored=rugReceiver(d)||tabletopReceiver(mesh);
  if(!mesh.isMesh||mesh.isInstancedMesh||!(wallReceiver(d)||ceilingReceiver(d)||roomFloorReceiver(d)||anchored)||
     !geometry.attributes.position||!geometry.attributes.normal||geometry.attributes.furnishReceiverUv)return;
  // r160 can retain the old bindings if the geometry was already drawn.
  geometry.dispose();
  geometry.setAttribute('furnishReceiverUv',new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
  if(anchored)geometry.setAttribute('furnishReceiverAnchor',new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*3),3));
 });
}
function receiverSurfacePoints(T,chart,faces){
 const {u,v,step,cols,rows}=chart;
 const points=new Float32Array(2*cols*rows).fill(NaN),nearest=new Float64Array(cols*rows).fill(Infinity);
 let rooms;
 const triangle=new T.Triangle(),sample=new T.Vector3(),surface=new T.Vector3();
 for(let i=0;i<faces.length;i+=7){
  const [a,b,c,d,e,f,room]=faces.slice(i,i+7);
  if(room)rooms??=new Uint8Array(cols*rows);
  triangle.a.set(a,b,0);triangle.b.set(c,d,0);triangle.c.set(e,f,0);
  const firstCol=Math.max(0,Math.ceil((Math.min(a,c,e)-u)/step-1));
  const lastCol=Math.min(cols-1,Math.floor((Math.max(a,c,e)-u)/step+1));
  const firstRow=Math.max(0,Math.ceil((Math.min(b,d,f)-v)/step-1));
  const lastRow=Math.min(rows-1,Math.floor((Math.max(b,d,f)-v)/step+1));
  for(let r=firstRow;r<=lastRow;r++)for(let c=firstCol;c<=lastCol;c++){
   const index=c+r*cols;
   if(nearest[index]===0)continue;
   sample.set(u+c*step,v+r*step,0);
   triangle.closestPointToPoint(sample,surface);
   // Bilinear interpolation reaches one cell past the surface. Fill only
   // that guard band, with a sample on the actual receiving triangle.
   if(Math.abs(sample.x-surface.x)>step+1e-7||Math.abs(sample.y-surface.y)>step+1e-7)continue;
   const distance=sample.distanceToSquared(surface);
   if(distance>=nearest[index])continue;
   nearest[index]=distance;
   points[2*index]=surface.x;points[2*index+1]=surface.y;
   if(rooms)rooms[index]=room;
  }
 }
 chart.surfacePoints=points;
 if(rooms)chart.surfaceRooms=rooms;
}
function fillRefinedWallGuards(T,chart,faces,roomLayouts){
 const {axis,face,plane,u,v,step,cols,rows,surfacePoints:points,surfaceRooms:codes}=chart;
 if(!codes)return;
 const receivingPlane=plane+(face%2?-.045:.045);
 const roomAt=x=>core.wallSpanRoom(roomLayouts,axis,receivingPlane,x-.00001,x+.00001);
 const gaps=[];
 for(let i=0;i<cols*rows;i++){
  if(codes[i]||!Number.isFinite(points[2*i])||roomAt(points[2*i]))continue;
  gaps.push({i,u:u+(i%cols)*step,v:v+Math.floor(i/cols)*step,distance:Infinity});
 }
 if(!gaps.length)return;
 const triangle=new T.Triangle(),center=new T.Vector3(),sample=new T.Vector3(),candidate=new T.Vector3();
 // An unassigned strip at a room outline can leave the lit face without
 // its own edge sample. A short guard can reuse a point inside that face.
 const maxDistance=Math.min(.09,step*.30)**2;
 for(let i=0;i<faces.length;i+=7){
  const [a,b,c,d,e,f,room]=faces.slice(i,i+7);
  if(!room)continue;
  triangle.a.set(a,b,0);triangle.b.set(c,d,0);triangle.c.set(e,f,0);triangle.getMidpoint(center);
  for(const gap of gaps){
   sample.set(gap.u,gap.v,0);
   triangle.closestPointToPoint(sample,candidate);
   // Move one millimetre inside the face so a ray does not start on the shared edge.
   const lateral=Math.abs(center.x-candidate.x);
   if(lateral>0)candidate.lerp(center,Math.min(1,.001/lateral));
   const distance=sample.distanceToSquared(candidate);
   if(distance>=gap.distance||distance>maxDistance||roomAt(candidate.x)!==room)continue;
   gap.distance=distance;
   points[2*gap.i]=candidate.x;points[2*gap.i+1]=candidate.y;
   codes[gap.i]=room;
  }
 }
}
function doorwaySeams(finish,wx,wz){
 return (finish?.joints??[]).flatMap(joint=>{
  if(!joint.thresholdAvailable||!joint.seams.length)return [];
  const plane=finish.areas[joint.roomIds[0]].finishedZ/1000;
  const spans=[];
  for(const [[x,z],[X,Z]] of joint.seams){
   const a=[wx(x),wz(z)],b=[wx(X),wz(Z)];
   const previous=spans.at(-1);
   if(previous&&Math.hypot(previous[1][0]-a[0],previous[1][1]-a[1])<1e-6)previous[1]=b;
   else spans.push([a,b]);
  }
  return spans.flatMap(([[x,z],[X,Z]])=>{
   const length=Math.hypot(X-x,Z-z);
   return length>.20?[{origin:[x,z],direction:[(X-x)/length,(Z-z)/length],length,plane}]:[];
  });
 });
}
function receiverCharts(T,groups,roomIndices,maxTextureSize,exteriorWindows,rooms,solids,doorSeams=[],doorOpenings=[]){
 prepareReceiverGeometry(T,groups);
 const charts=new Map(),positions=new Map(),surfaces=new Map(),world=new T.Vector3(),normal=new T.Vector3(),size=new T.Vector3(),bounds=new T.Box3();
 for(const group of groups)group.traverse(mesh=>{
  const d=mesh.userData,wall=wallReceiver(d),ceiling=ceilingReceiver(d),rug=rugReceiver(d),beam=!!d.beam;
  const tabletop=tabletopReceiver(mesh),panelAxis=cabinetReceiverAxis(mesh),panel=panelAxis>=0;
  const anchored=rug||!!tabletop||panel;
  const floorRoom=roomFloorReceiver(d)?roomIndices.get(d.room):undefined;
  const geometry=mesh.geometry,p=geometry?.attributes.position,n=geometry?.attributes.normal;
  if(!mesh.isMesh||mesh.isInstancedMesh||!(wall||ceiling||floorRoom!==undefined||anchored)||!p||!n)return;
  if(anchored)for(let object=mesh;object;object=object.parent)if(!object.visible)return;
  let wallAxis;
  if(d.paintFaces)wallAxis=Math.floor(d.paintFaces.faces[0]/2);
  else if(wall&&!d.wallTiling){
   if(!geometry.boundingBox)geometry.computeBoundingBox();
   const box=bounds.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld).getSize(size);
   wallAxis=box.x<box.z?0:2;
  }
  let vertices=positions.get(geometry);
  if(!vertices)positions.set(geometry,vertices=[]);
  const surfaceVertices=(!anchored&&(wall||ceiling))?new Array(p.count):null;
  // The structural ceiling already has an exact room, even where the
  // raster room mask reports an adjacent wall at its boundary.
  const ceilingRoom=d.layerObject?.startsWith(roomCeilingPrefix)?roomIndices.get(d.layerObject.slice(roomCeilingPrefix.length)):undefined;
  const wallSpans=(wall||beam)&&!anchored&&!d.wallTiling?new Map():null;
  for(let i=0;i<p.count;i++){
   normal.fromBufferAttribute(n,i);
   if(panel&&Math.abs(normal.getComponent(panelAxis))<.999)continue;
   if(panel&&(d.cabinetSection==='operationBack'&&normal.z<0||d.cabinetSection==='counter'&&normal.y<0))continue;
   normal.transformDirection(mesh.matrixWorld);
   const axisTolerance=panel ? .999999999 : .999;
   const axis=Math.abs(normal.x)>axisTolerance?0:Math.abs(normal.z)>axisTolerance?2:Math.abs(normal.y)>axisTolerance?1:-1;
   if(axis<0||!panel&&(axis===1?(normal.y>0?floorRoom===undefined&&!anchored:!ceiling):!wall&&!beam))continue;
   // A paint box can have caps with the same material as the long faces.
   const point=world.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld),plane=Math.round(point.getComponent(axis)*1000)/1000;
   const face=2*axis+Number(normal.getComponent(axis)<0);
   const endFace=axis!==1&&wallAxis!==undefined&&axis!==wallAxis;
   const reveal=endFace&&doorOpenings.find(door=>door.axis===wallAxis&&
    Math.abs(plane-(face%2?door.end:door.start))<.002&&
    point.getComponent(wallAxis)>=door.near-.002&&point.getComponent(wallAxis)<=door.far+.002);
   if(endFace&&!reveal)continue;
   const beamUnderside=beam&&face===3,beamSide=beam&&axis!==1;
   // Functional subdivisions can share a physical slab. Scope each shared
   // chart to one physical room and height, leaving actual partitions separate.
   const ceilingParent=face===3&&ceilingRoom!==undefined?rooms[ceilingRoom].ceilingParent:undefined;
   // Keep each physical beam face separate from coplanar room finishes.
   const key=beamUnderside?mesh:beamSide?'beam:'+mesh.id+':'+face+':'+plane:reveal?'jamb:'+mesh.id+':'+face:panel?'panel:'+mesh.id+':'+face:rug?mesh.parent:tabletop||
    (ceilingParent===undefined?face+':'+plane+':'+(floorRoom??''):'ceiling:'+plane+':'+ceilingParent);
   const uAxis=axis===0?2:0,vAxis=axis===1?2:1,u=point.getComponent(uAxis),v=point.getComponent(vAxis);
   let chart=charts.get(key);
   if(!chart){
    chart={face,axis,uAxis,vAxis,plane,floorRoom,rug,tabletop:!!tabletop,panel,u,v,U:u,V:v};
    if(ceilingParent!==undefined)chart.ceilingParent=ceilingParent;
    if(beamUnderside)chart.beam=true;
    if(beamSide)chart.beamSide=true;
    if(reveal)chart.revealTop=reveal.top;
    if(panel)chart.niche=d.cabinetSection==='operationBack'||d.cabinetSection==='counter';
    charts.set(key,chart);
   }
   // Evaluate above all layers sharing the plane so trim cannot occlude it.
   if(anchored)chart.plane=Math.max(chart.plane,plane);
   if(d.wallTiling)chart.tiled=true;
   chart.u=Math.min(chart.u,u);chart.U=Math.max(chart.U,u);
   chart.v=Math.min(chart.v,v);chart.V=Math.max(chart.V,v);
   const vertex={i,u,v,chart,anchor:anchored?point.toArray():null,room:ceilingRoom===undefined?0:ceilingRoom+1};
   vertices.push(vertex);
   if(surfaceVertices)surfaceVertices[i]=vertex;
   if(wallSpans&&axis!==1){
    const span=wallSpans.get(chart);
    if(span){span.low=Math.min(span.low,u);span.high=Math.max(span.high,u);}
    else wallSpans.set(chart,{low:u,high:u});
   }
  }
  if(surfaceVertices){
   const index=geometry.index,count=index?.count??p.count;
   const surfaceVertex=i=>surfaceVertices[index?index.getX(i):i];
   if(wallSpans?.size){
    // A verified room stays constant across every triangle using it.
    for(let i=0;i+2<count;i+=3){
     const a=surfaceVertex(i),b=surfaceVertex(i+1),c=surfaceVertex(i+2);
     if(a&&b&&c&&a.chart===b.chart&&a.chart===c.chart)continue;
     for(const vertex of [a,b,c])if(vertex)wallSpans.delete(vertex.chart);
    }
    for(const [chart,span] of wallSpans){
     const receiverPlane=chart.plane+(chart.face%2?-0.045:0.045);
     // Room outlines and the chart plane round to millimetres. Classify
     // the exposed interior, tolerating half a millimetre at each end.
     const inset=Math.min(.0005,(span.high-span.low)*.25);
     span.room=core.wallSpanRoom(rooms,chart.axis,receiverPlane,span.low+inset,span.high-inset);
    }
    for(const vertex of surfaceVertices)if(vertex)vertex.room=wallSpans.get(vertex.chart)?.room??vertex.room;
   }
   for(let i=0;i+2<count;i+=3){
    const a=surfaceVertex(i),b=surfaceVertex(i+1),c=surfaceVertex(i+2);
    if(!a||!b||!c||a.chart!==b.chart||a.chart!==c.chart)continue;
    if(Math.abs((b.u-a.u)*(c.v-a.v)-(c.u-a.u)*(b.v-a.v))<1e-10)continue;
    let faces=surfaces.get(a.chart);
    if(!faces)surfaces.set(a.chart,faces=[]);
    faces.push(a.u,a.v,b.u,b.v,c.u,c.v,a.room??0);
   }
  }
 });
 if(!charts.size)return null;
 const width=Math.min(256,maxTextureSize),ordered=[],tables=[],panels=[],beams=[],beamSides=[],reveals=[];
 for(const chart of charts.values())(chart.beam?beams:chart.beamSide?beamSides:chart.revealTop?reveals:chart.panel?panels:chart.tabletop?tables:ordered).push(chart);
 const area=chart=>(chart.U-chart.u)*(chart.V-chart.v);
 const refinedSpacing=new Map(),refinedSideWalls=new Set(),refinedRecessWalls=new Set();
 const floorRefinementBudget=192,sideWallRefinementBudget=192,beamSampleBudget=128,beamSideSampleBudget=256;
 const recessWallRefinementBudget=320,revealSampleBudget=896;
 function panelPriority(chart){
  const center=[0,0,0];center[chart.axis]=chart.plane;
  center[chart.uAxis]=(chart.u+chart.U)/2;center[chart.vAxis]=(chart.v+chart.V)/2;
  const distance=exteriorWindows.reduce((nearest,{axis,plane,start,end,bottom,top})=>{
   const square=(center[axis]-plane)**2+Math.max(0,start-center[axis===0?2:0],center[axis===0?2:0]-end)**2+
    Math.max(0,bottom-center[1],center[1]-top)**2;
   return Math.min(nearest,square);
  },Infinity);
  return area(chart)/(1+(Number.isFinite(distance)?distance:0));
 }
 function pack(step,ceilingStep=step,tableStep=step){
  let x=1,y=1,rowHeight=0,samples=0,panelSamples=0,floorExtra=0,sideWallExtra=0,recessWallExtra=0,beamSamples=0,beamSideSamples=0,revealSamples=0;
  for(const chart of ordered){
   const spacing=chart.beam?.12:chart.beamSide?.16:chart.revealTop?.12:chart.panel?Math.max(.16,Math.sqrt(area(chart)/42)):chart.tabletop?tableStep:chart.face===3?ceilingStep:refinedSpacing.get(chart)??step;
   const span=chart.U-chart.u,depth=chart.V-chart.v;
   const cols=Math.ceil(span/spacing)+2,rows=Math.ceil(depth/spacing)+2,cells=cols*rows;
   if(x+cols+1>width){x=1;y+=rowHeight+1;rowHeight=0;}
   Object.assign(chart,{x,y,cols,rows,step:spacing});
   rowHeight=Math.max(rowHeight,rows);x+=cols+1;samples+=cells;
   if(chart.panel)panelSamples+=cells;
   if(chart.beam)beamSamples+=cells;
   if(chart.beamSide)beamSideSamples+=cells;
   if(chart.revealTop)revealSamples+=cells;
   if(spacing<step){
    const extra=cells-(Math.ceil(span/step)+2)*(Math.ceil(depth/step)+2);
    if(chart.floorRoom!==undefined)floorExtra+=extra;
    if(refinedSideWalls.has(chart))sideWallExtra+=extra;
    if(refinedRecessWalls.has(chart))recessWallExtra+=extra;
   }
  }
  const height=y+rowHeight+1;
  return height<=width&&ordered.every(c=>c.cols<width-1)&&samples-panelSamples-floorExtra-sideWallExtra-recessWallExtra-beamSamples-beamSideSamples-revealSamples<=10240&&
   panelSamples<=768&&floorExtra<=floorRefinementBudget&&sideWallExtra<=sideWallRefinementBudget&&recessWallExtra<=recessWallRefinementBudget&&
   beamSamples<=beamSampleBudget&&beamSideSamples<=beamSideSampleBudget&&revealSamples<=revealSampleBudget?height:0;
 }
 let height=0,baseStep,ceilingStep;
 for(const step of [.24,.34,.48,.68]){
  height=pack(step);
  if(!height)continue;
  baseStep=ceilingStep=step;
  // Refine ceiling samples only when the existing atlas budget can fit
  // them without reducing the resolution of the other surfaces.
  if(step>.24&&ordered.some(c=>c.face===3)){
   const fine=Math.max(.24,step*Math.SQRT1_2),refined=pack(step,fine);
   if(refined){height=refined;ceilingStep=fine;}
   else height=pack(step);
  }
  break;
 }
 if(!height)return null;
 let tableStep=baseStep;
 if(tables.length){
  const roomCharts=ordered.length;
  ordered.push(...tables);
  tableStep=.12;
  height=pack(baseStep,ceilingStep,tableStep);
  if(!height){tableStep=.24;height=pack(baseStep,ceilingStep,tableStep);}
  if(!height){
   ordered.length=roomCharts;
   height=pack(baseStep,ceilingStep);
  }
 }
 for(const chart of panels)chart.priority=panelPriority(chart);
 for(const chart of panels.sort((a,b)=>Number(b.niche)-Number(a.niche)||b.priority-a.priority)){
  ordered.push(chart);
  const packedHeight=pack(baseStep,ceilingStep,tableStep);
  if(packedHeight)height=packedHeight;
  else ordered.pop();
 }
 // Resolve the window surround with spare atlas space. Use a separate
 // allowance for the adjoining floors so their samples keep that detail.
 if(exteriorWindows.length){
  const wallsByWindow=new Map(),floorsByWindow=new Map(),sideWallsByWindow=new Map();
  for(const opening of exteriorWindows){
   const {axis,near,far,start,end,bottom,top}=opening,side=core.openingInteriorSide(rooms,opening);
   if(!side)continue;
   const face=2*axis+Number(side<0),plane=side>0?far:near;
   const adjacent=core.openingAdjacentRoom(rooms,opening,side);
   for(const chart of ordered){
    if(chart.floorRoom===adjacent){
     const a=axis===0?chart.v:chart.u,b=axis===0?chart.V:chart.U;
     const span=Math.min(end,b)-Math.max(start,a);
     const depth=axis===0?chart.U-chart.u:chart.V-chart.v;
     if(span>0)floorsByWindow.set(chart,Math.max(floorsByWindow.get(chart)??0,span*(top-bottom)/(1+depth)));
     continue;
    }
    if(adjacent>=0&&chart.axis!==1&&chart.axis!==axis){
     const faces=surfaces.get(chart),height=Math.min(top,chart.V)-Math.max(bottom,chart.v);
     const depth=Math.max(0,chart.u-plane,plane-chart.U),across=Math.max(0,start-chart.plane,chart.plane-end);
     const positive=chart.face%2===0,facing=positive?end>chart.plane:start<chart.plane;
     if(faces&&facing&&height>0&&depth<=.60){
      const near=Math.max(chart.u,Math.min(plane,plane+.30*side));
      const far=Math.min(chart.U,Math.max(plane,plane+.30*side));
      // A continuous wall can span the balcony and the next room. Its end
      // by the window still needs detail even without a single room code.
      const room=far-near>.002?core.wallSpanRoom(rooms,chart.axis,chart.plane+(positive?.045:-.045),near+.001,far-.001):0;
      if(room===adjacent+1||faces.some((code,i)=>i%7===6&&code===adjacent+1)){
       const spanWeight=Math.min(1,(chart.U-chart.u)/2.4);
       const priority=(end-start)*height*spanWeight/(1+2*depth+across);
       sideWallsByWindow.set(chart,Math.max(sideWallsByWindow.get(chart)??0,priority));
      }
     }
    }
    const offset=(chart.plane-plane)*side;
    if(chart.face!==face||!surfaces.has(chart)||offset<-.001||offset>.04)continue;
    const width=Math.min(end,chart.U)-Math.max(start,chart.u);
    const height=Math.min(top,chart.V)-Math.max(bottom,chart.v);
    if(width>0&&height>0)wallsByWindow.set(chart,Math.max(wallsByWindow.get(chart)??0,width*height*(1+offset)));
   }
  }
  const half=Math.max(.24,baseStep/2),diagonal=Math.max(.24,baseStep*Math.SQRT1_2);
  for(const [priorities,steps] of [[wallsByWindow,[half,diagonal]],[floorsByWindow,[Math.max(.16,baseStep/3),half,diagonal]]]){
   for(const [chart] of [...priorities].sort((a,b)=>b[1]-a[1])){
    let refined=0;
    for(const spacing of new Set(steps)){
     if(spacing>=baseStep)continue;
     refinedSpacing.set(chart,spacing);
     refined=pack(baseStep,ceilingStep,tableStep);
     if(refined)break;
    }
    if(refined)height=refined;
    else if(refinedSpacing.delete(chart))height=pack(baseStep,ceilingStep,tableStep);
   }
  }
  // Resolve light gradients on perpendicular walls within the window's room.
  // Reserve these samples separately so existing floor and wall charts keep their resolution.
  const sideSpacing=Math.ceil(diagonal*100)/100;
  if(sideSpacing<baseStep)for(const [chart] of [...sideWallsByWindow].sort((a,b)=>b[1]-a[1])){
   if(refinedSpacing.has(chart))continue;
   refinedSpacing.set(chart,sideSpacing);
   refinedSideWalls.add(chart);
   const refined=pack(baseStep,ceilingStep,tableStep);
   if(refined)height=refined;
   else{
    refinedSideWalls.delete(chart);
    refinedSpacing.delete(chart);
    height=pack(baseStep,ceilingStep,tableStep);
   }
  }
 }
 // Preserve the original underside charts, then give the broad sides
 // first use of the remaining atlas cells.
 const sides=beamSides.filter(chart=>surfaces.has(chart)).sort((a,b)=>area(b)-area(a));
 for(const surface of [...beams,...sides]){
  ordered.push(surface);
  const packedHeight=pack(baseStep,ceilingStep,tableStep);
  if(packedHeight)height=packedHeight;
  else ordered.pop();
 }
 // A shallow wall recess under a solid overhang can leave a whole coarse
 // row inside furniture. Resolve the exposed wall before interpolating it.
 const overhangs=solids.filter(({exactBox,lo,hi})=>exactBox&&hi[1]-lo[1]<=.06);
 const recessOverlap=chart=>{
  const {axis,uAxis,u,U,v,V,plane,face}=chart,positive=face%2===0;
  if(axis===1||U-u>1.6||chart.beamSide||!surfaces.has(chart)||refinedSpacing.has(chart))return 0;
  let overlap=0;
  for(const {lo,hi} of overhangs){
   if(lo[1]-v<.9||V-lo[1]<.2)continue;
   const rear=positive?lo[axis]-plane:plane-hi[axis],front=positive?hi[axis]-plane:plane-lo[axis];
   if(Math.abs(rear)>.06||front<.18)continue;
   overlap=Math.max(overlap,Math.min(U,hi[uAxis])-Math.max(u,lo[uAxis]));
  }
  return overlap>=Math.max(.3,(U-u)*.5)?overlap:0;
 };
 // The finish is in front of the wall substrate and needs the samples first.
 const recesses=ordered.map(chart=>[chart,recessOverlap(chart)]).filter(([,overlap])=>overlap>0)
  .sort(([a,spanA],[b,spanB])=>Number(!!b.tiled)-Number(!!a.tiled)||spanB-spanA);
 for(const [chart] of recesses){
  refinedRecessWalls.add(chart);
  let refined=0;
  for(const spacing of [.12,.16,.24]){
   if(spacing>=baseStep)continue;
   refinedSpacing.set(chart,spacing);
   refined=pack(baseStep,ceilingStep,tableStep);
   if(refined)break;
  }
  if(refined)height=refined;
  else{
   refinedRecessWalls.delete(chart);
   refinedSpacing.delete(chart);
   height=pack(baseStep,ceilingStep,tableStep);
  }
 }
 for(const chart of reveals){
  if(!surfaces.has(chart))continue;
  ordered.push(chart);
  const packedHeight=pack(baseStep,ceilingStep,tableStep);
  if(packedHeight)height=packedHeight;
  else ordered.pop();
 }
 if(!ordered.length)return null;
 const packed=new Set(ordered);
 for(const [chart,faces] of surfaces)if(packed.has(chart)){
  receiverSurfacePoints(T,chart,faces);
  if(refinedSideWalls.has(chart))fillRefinedWallGuards(T,chart,faces,rooms);
 }
 const floors=ordered.filter(chart=>chart.floorRoom!==undefined);
 for(const chart of floors)if(refinedSpacing.has(chart))chart.windowFloor=true;
 // Keep the normal receiver charts and fit the shared floor samples in
 // the remaining atlas rows. Both floor meshes read the same texels.
 const seams=[],seamRows=Math.round(2*core.floorSeamReach/core.floorSeamStep)+1;
 let seamX=1,seamY=height;
 for(const seam of [...doorSeams,...core.floorSeams(rooms,floors)]){
  const cols=Math.ceil(seam.length/core.floorSeamStep)+1;
  if(cols>=width-1)continue;
  if(seamX+cols+1>width){seamX=1;seamY+=seamRows+1;}
  if(seamY+seamRows>=width)break;
  seams.push({...seam,x:seamX,y:seamY,cols,rows:seamRows});
  height=seamY+seamRows+1;
  seamX+=cols+1;
  if(seams.length===core.maxFloorSeams)break;
 }
 for(const [geometry,vertices] of positions){
  if(!geometry.attributes.furnishReceiverUv){
   if(!vertices.some(({chart})=>packed.has(chart)))continue;
   const count=geometry.attributes.position.count;
   geometry.dispose();
   geometry.setAttribute('furnishReceiverUv',new T.BufferAttribute(new Float32Array(count*2),2));
   geometry.setAttribute('furnishReceiverAnchor',new T.BufferAttribute(new Float32Array(count*3),3));
  }
  const {furnishReceiverUv:attribute,furnishReceiverAnchor:anchors}=geometry.attributes,uv=attribute.array;
  if(vertices.some(({room,chart})=>room&&packed.has(chart)))fixedReceiverRoomGeometry.add(geometry);
  else fixedReceiverRoomGeometry.delete(geometry);
  uv.fill(0);
  for(const {i,u,v,chart,anchor,room} of vertices){
   if(!packed.has(chart))continue;
   // The integer part stores a verified room code. The shader interpolates
   // the fractional atlas coordinate and the constant code separately.
   // A negative code keeps the volume owner while selecting the shared
   // ceiling chart's common coverage code in the surface lookup.
   uv[2*i]=(chart.x+.5+(u-chart.u)/chart.step)/width+(chart.ceilingParent===undefined?room:-room);
   // Negative V keeps movable panel charts distinct from fixed room charts
   // even when they share a material. Floors use V above one for daylight.
   const atlasV=(chart.y+.5+(v-chart.v)/chart.step)/height;
   uv[2*i+1]=chart.panel?-atlasV:chart.floorRoom!==undefined?atlasV+1:atlasV;
   if(anchor)anchors.setXYZ(i,...anchor);
  }
  attribute.needsUpdate=true;
  if(anchors)anchors.needsUpdate=true;
 }
 return {width,height,charts:ordered,seams};
}
function snapshot(T,{plan,floor,walls,furniture,wx,wz,ground,doorHeight,maxTextureSize,shown,movingParts=[],hideCeilings=false}){
 const values=[],solids=[],ceilings=[],color=new T.Color(),mapColor=new T.Color(),v=new T.Vector3(),size=new T.Vector3(),center=new T.Vector3();
 const receiverRanges=[];
 const matrix=new T.Matrix4(),instance=new T.Matrix4(),adjustment=new T.Matrix4();
 const cube=new T.BoxGeometry(1,1,1);
 const windowOpenings=plan.wins.map(w=>aperture(w.rect,w.sill,w.head??2.4,wx,wz));
 const frameBoxes=windowOpenings.map(()=>({stiles:[],rails:[]}));
 const frameBounds=new T.Box3();
 function collectFrame(mesh){
  const i=mesh.userData.bayWindowIndex,w=windowOpenings[i],{material}=mesh;
  // A fixed frame spans the nominal opening plane. Moving leaves use their
  // actual depth and pose in the existing visibility solve.
  if(!w||mesh.userData.door||mesh.geometry.type!=='BoxGeometry'||!material?.color||material.transparent||material.transmission>0)return;
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
  const {min,max}=frameBounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
  const {axis,plane,start,end,bottom,top}=w,side=axis===0?2:0;
  const tolerance=windowFrameTolerance;
  if(min.getComponent(axis)>plane+tolerance||max.getComponent(axis)<plane-tolerance)return;
  const lo=min.getComponent(side),hi=max.getComponent(side);
  if(min.y<=bottom+tolerance&&max.y>=top-tolerance&&hi-lo<.18&&hi>start&&lo<end)
   frameBoxes[i].stiles.push([Math.max(lo,start),Math.min(hi,end)]);
  if(lo<=start+tolerance&&hi>=end-tolerance&&max.y-min.y<.18&&max.y>bottom&&min.y<top)
   frameBoxes[i].rails.push([Math.max(min.y,bottom),Math.min(max.y,top)]);
 }
 function opticalMaterial(material){
  const reflection=material.userData.floorReflectance??material.userData.tileFinish?.color;
  color.set(reflection??material.color);
  // A finish can provide a finished reflectance or a linear average to apply
  // to the same tint the renderer uses for its diffuse texture.
  if(reflection==null){
   const mean=material.map?.userData?.baseColorLinearMean;
   if(mean)color.multiply(mapColor.fromArray(mean));
   color.multiplyScalar(material.userData.diffuseMapGain??1);
  }
  color.multiplyScalar(1-(material.metalness??0));
  // Treat the front face and the rear face of a thin transmissive proxy together.
  const attenuation=material.transmission|| (material.transparent?1-material.opacity:0);
  return Math.sqrt(Math.max(0,Math.min(.98,attenuation)));
 }
 function add(geometry,transform,material,receives=false,indexStart=0,indexCount=Infinity){
  const positions=geometry.getAttribute('position'),indices=geometry.index;
  if(!positions||!material?.color)return;
  const perFace=opticalMaterial(material);
  const end=Math.min(indices?.count??positions.count,indexStart+indexCount),first=values.length;
  for(let i=indexStart;i+2<end;i+=3){
   for(let j=i;j<i+3;j++){
    v.fromBufferAttribute(positions,indices?indices.getX(j):j).applyMatrix4(transform);
    values.push(v.x,v.y,v.z);
   }
   values.push(color.r,color.g,color.b,perFace);
  }
  if(receives&&!perFace&&values.length>first)receiverRanges.push({geometry,first,end:values.length,indexStart});
 }
 function recordSolid(transform,material,exactBox=false){
  if(material.transparent||material.transmission>0)return;
  const inverse=new T.Matrix4().copy(transform).invert().elements;
  const aabb=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5)).applyMatrix4(transform);
  solids.push({lo:aabb.min.toArray(),hi:aabb.max.toArray(),inverse,exactBox});
 }
 function mesh(o,proxy,receives=false){
  const g=o.geometry;
  if(!g?.attributes.position||o.userData.modelError)return;
  const materials=[o.material].flat(),candidate=materials.find(m=>m?.color);
  if(!candidate||candidate.opacity===0)return;
  if(proxy){
   if(!g.boundingBox)g.computeBoundingBox();
   g.boundingBox.getSize(size);
   const extent=[size.x,size.y,size.z].sort((a,b)=>b-a);
   if(extent[0]<.18||extent[1]<.13)return;
   if(g.attributes.position.count>64||o.isInstancedMesh){
    g.boundingBox.getCenter(center);
    size.max(v.setScalar(.009));
    adjustment.makeScale(size.x,size.y,size.z).setPosition(center);
    if(o.isInstancedMesh){
     for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,instance);
      matrix.multiplyMatrices(o.matrixWorld,instance).multiply(adjustment);
      add(cube,matrix,candidate);recordSolid(matrix,candidate);
     }
    }else{
     matrix.multiplyMatrices(o.matrixWorld,adjustment);
     add(cube,matrix,candidate);recordSolid(matrix,candidate);
    }
    return;
   }
   if(g.type==='BoxGeometry'&&materials.length===1&&extent[2]>.008){
    g.boundingBox.getCenter(center);
    adjustment.makeScale(size.x,size.y,size.z).setPosition(center);
    recordSolid(matrix.multiplyMatrices(o.matrixWorld,adjustment),candidate,true);
   }
  }
  if(materials.length===1||!g.groups.length){add(g,o.matrixWorld,candidate,receives);return;}
  // Actual wall box groups carry the paint of each individual side.
  for(const {start,count,materialIndex} of g.groups){
   add(g,o.matrixWorld,materials[materialIndex]||candidate,receives,start,count);
  }
 }
 for(const group of [floor,walls,furniture])group.updateWorldMatrix(true,true);
 let windowDetail=false;
 const reflectionFloors=new Map();
 floor.traverse(o=>{
  if(!o.isMesh||!(o.userData.floor||o.userData.doorway))return;
  const before=values.length;
  mesh(o,false);
  if(!o.visible||![o.material].flat().some(m=>m?.isMeshStandardMaterial&&floorWindowProjection(o.userData,m)))return;
  windowDetail=true;
  for(let i=before;i<values.length;i+=core.stride){
   const [x,y,z,a,b,c,d,e,f]=values.slice(i,i+9);
   if(Math.abs(b-y)+Math.abs(e-y)>1e-5)continue;
   const area=((c-z)*(d-x)-(a-x)*(f-z))*.5;
   if(area<=0)continue;
   const height=Math.round(y*1000)/1000;
   reflectionFloors.set(height,(reflectionFloors.get(height)??0)+area);
  }
 });
 const floorTriangles=values.length/core.stride;
 const motionNodes=windowDetail?new Set(shown?[...furniture.children,...movingParts]:movingParts):null;
 const motionRanges=[];
 function movingSource(mesh,root){
  if(!motionNodes)return null;
  let object=mesh;
  while(object&&object!==root&&!motionNodes.has(object))object=object.parent;
  return object!==root?object:null;
 }
 function recordMotion(object,first,root){
  if(!object||first===values.length)return;
  const current=motionRanges.at(-1);
  if(current?.object===object&&current.end===first)current.end=values.length;
  else motionRanges.push({object,first,end:values.length,root});
 }
 // Explicitly hidden suspended ceilings must leave both the occluder mesh
 // and the receiver atlas. Keep the structural roof and camera-only ghosting.
 const architecture=hideCeilings?{traverse:visit=>walls.traverse(o=>{
  if(!o.userData.ceiling?.part)visit(o);
 })}:walls;
 architecture.traverse(o=>{
  if(!o.isMesh||o.userData.walkOnly)return;
  const d=o.userData,ceiling=d.layerObject?.startsWith(roomCeilingPrefix)||ceilingStructure.has(d.ceiling?.part);
  if(Number.isInteger(d.bayWindowIndex))collectFrame(o);
  if(ceiling||d.door||d.bayWindowIndex!==undefined||d.recessWall||d.wallFinish||d.beam||o.castShadow||o.material?.transparent){
   const first=values.length;
   // Closed cove rings and ceiling cutouts need their actual openings. A box
   // proxy across a ring seals its center and can isolate a working luminaire.
   // Keep wall junctions and electrical recesses in the real surface data.
   const source=movingSource(o,walls);
   mesh(o,o.isInstancedMesh||!ceiling&&!d.recessWall&&o.geometry.attributes.position.count>320,
    windowDetail&&!source&&(wallReceiver(d)||ceilingReceiver(d)));
   if(ceiling&&values.length>first)ceilings.push([first/core.stride,values.length/core.stride]);
   recordMotion(source,first,walls);
  }
 });
 const furnitureTriangleStart=values.length/core.stride;
 if(shown)furniture.traverseVisible(o=>{
  if(!o.isMesh)return;
  const first=values.length;
  // A box over a draped duvet covers its own exposed folds in the ray solve.
  mesh(o,!duvetAssets.has(o.parent?.userData.furnishAsset));
  recordMotion(movingSource(o,furniture),first,furniture);
 });
 cube.dispose();
 const point=([x,z])=>[wx(x),wz(z)];
 const roomIndices=new Map();
 const rooms=plan.rooms.filter(r=>r.poly?.length>=3).map((r,index)=>{
  roomIndices.set(r.id,index);
  const area=plan.floorFinish?.areas?.[r.id];
  return {poly:r.poly.map(point),...(r.polys?{polys:r.polys.map(p=>p.map(point))}:{}),
   ...(r.parentRoom&&r.counted!==false?{ceilingParent:r.parentRoom}:{}),
   bottom:r.counted===false?(r.height??.45):(area?.finishedZ??area?.rawZ??0)/1000,top:r.ceilingHeight/1000||plan.ceilingHeight/1000||2.8};
 });
 const doorOpenings=[
  ...plan.doors.map(d=>aperture(d.rect,0,doorHeight,wx,wz)),
  ...plan.slides.map(s=>aperture(s.rect,0,s.v?2.4:2.1,wx,wz))
 ].filter(o=>o.top>o.bottom&&o.end>o.start);
 const openings=[
  ...windowOpenings.map((w,i)=>{
   const {stiles,rails}=frameBoxes[i],frame=windowFrame(w,stiles,rails);
   return frame?{...w,frame}:w;
  }),
  ...doorOpenings
 ].filter(o=>o.top>o.bottom&&o.end>o.start);
 const xy=rooms.flatMap(r=>r.poly);
 for(const [x,z,X,Z] of [...plan.walls,...plan.wins.map(w=>w.rect)])xy.push([wx(x),wz(z)],[wx(X),wz(Z)]);
 if(!xy.length)return null;
 const xs=xy.map(p=>p[0]),zs=xy.map(p=>p[1]),bounds=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
 const exteriorWindows=core.exteriorOpenings(rooms,openings);
 const floorDoorways=(plan.floorFinish?.doorways??[]).flatMap(({room,roomId})=>{
  const owner=roomIndices.get(roomId);
  return owner===undefined?[]:(room.polys||[room.poly]).map(poly=>({owner,poly:poly.map(point)}));
 });
 const receivers=receiverCharts(T,shown?[architecture,floor,furniture]:[architecture,floor],roomIndices,maxTextureSize,exteriorWindows,rooms,solids,
  doorwaySeams(plan.floorFinish,wx,wz),doorOpenings);
 const landscape=root.FurnishWindowLandscape;
 const groundProfile=landscape?.groundDiffuse?{...landscape.groundDiffuse,offset:landscape.horizonOffset}:undefined;
 const reflectionFloor=exteriorWindows.length?[...reflectionFloors].sort((a,b)=>b[1]-a[1])[0]?.[0]:undefined;
 const reflectionLayout=Number.isFinite(reflectionFloor)?JSON.stringify([bounds,exteriorWindows,reflectionFloor]):null;
 const result={rooms,openings,floorDoorways,geometry:new Float32Array(values),solids,ceilings,floorTriangles,furnitureTriangleStart,bounds,ground,groundProfile,maxTextureSize,receivers,windowDetail,reflectionFloor,reflectionLayout};
 if(reflectionLayout&&motionRanges.length)reflectionMotionSources.set(result,motionRanges);
 if(reflectionLayout&&receivers){
  const ranges=receiverRanges.flatMap(({geometry,first,end,indexStart})=>{
   const coords=geometry.attributes.furnishReceiverUv;
   return coords?[{first,end,indexStart,coords,index:geometry.index}]:[];
  });
  if(ranges.length)reflectionReceiverSources.set(result,ranges);
 }
 return result;
}
const vertexCode=`
 #include <project_vertex>
 vec4 furnishIrradianceVertex=vec4(transformed,1.0);
 #ifdef USE_INSTANCING
  furnishIrradianceVertex=instanceMatrix*furnishIrradianceVertex;
 #endif
 furnishIrradiancePosition=(modelMatrix*furnishIrradianceVertex).xyz;
`;
const fragmentCode=`
 varying vec3 furnishIrradiancePosition;
 uniform highp sampler3D furnishIrradiance;
 uniform highp sampler3D furnishFixtureIrradiance;
 uniform sampler2D furnishIrradianceRooms;
 uniform vec4 furnishIrradianceBounds;
 uniform vec3 furnishIrradianceOrigin, furnishIrradianceStep, furnishIrradianceGrid, furnishIrradianceSize;
 uniform vec3 furnishCutawaySky;
 uniform float furnishCutawayWeight;
 uniform float furnishCutawayRoofHeight;
 uniform float furnishIrradianceActive;
 uniform float furnishFixtureIrradianceActive;
 // Use nearest lookup for room ID and height. Alpha is filtered separately.
 vec4 furnishRoomData(vec2 uv){
  ivec2 size=textureSize(furnishIrradianceRooms,0);
  return texelFetch(furnishIrradianceRooms,min(ivec2(uv*vec2(size)),size-1),0);
 }
 #ifdef FURNISH_CUTAWAY_WALL
  float furnishCutawayWallSeam(vec2 uv,vec2 normal){
   // Look along the wall face, on its receiving side. Find the room-mask
   // boundary without blending through the wall or into the exterior.
   vec2 reach=vec2(-normal.y,normal.x)*furnishIrradianceBounds.zw*0.24;
   if(any(lessThan(uv-abs(reach),vec2(0.0)))||any(greaterThanEqual(uv+abs(reach),vec2(1.0))))return 0.0;
   float left=furnishRoomData(uv-reach).r,right=furnishRoomData(uv+reach).r;
   if(left<=0.0||right<=0.0||left==right)return 0.0;
   float lo=-1.0,hi=1.0;
   for(int i=0;i<6;i++){
    float mid=(lo+hi)*0.5;
    if(furnishRoomData(uv+reach*mid).r==left)lo=mid;
    else hi=mid;
   }
   return 1.0-smoothstep(0.12,1.0,abs((lo+hi)*0.5));
  }
 #endif
 vec3 furnishIrradianceFace(vec3 p,float face,float room){
  vec3 at=vec3(p.x+face*furnishIrradianceGrid.x,p.z,p.y+room*furnishIrradianceGrid.y);
  vec3 uv=(at+0.5)/furnishIrradianceSize;
  vec4 packedValue=texture(furnishIrradiance,uv);
  if(furnishFixtureIrradianceActive>0.0)packedValue.rgb+=texture(furnishFixtureIrradiance,uv).rgb;
  return packedValue.rgb/max(packedValue.a,0.08);
 }
 vec3 furnishDirectionalIrradiance(vec3 p,vec3 n,float room){
  vec3 face=vec3(n.x<0.0?1.0:0.0,n.y<0.0?3.0:2.0,n.z<0.0?5.0:4.0);
  vec3 weight=n*n;
  vec3 x=furnishIrradianceFace(p,face.x,room);
  vec3 y=furnishIrradianceFace(p,face.y,room);
  vec3 z=furnishIrradianceFace(p,face.z,room);
  vec3 cube=x*weight.x+y*weight.y+z*weight.z;
  vec3 magnitude=abs(n);
  float oblique=1.0-smoothstep(0.98,0.9995,max(magnitude.x,max(magnitude.y,magnitude.z)));
  if(oblique<=0.0)return cube;
  vec3 backX=furnishIrradianceFace(p,1.0-face.x,room);
  vec3 backY=furnishIrradianceFace(p,5.0-face.y,room);
  vec3 backZ=furnishIrradianceFace(p,9.0-face.z,room);
  vec3 dx=x-backX,dy=y-backY,dz=z-backZ;
  vec3 firstMoment=dx*magnitude.x+dy*magnitude.y+dz*magnitude.z;
  // Opposing cosine integrals give the first angular moment. When present,
  // the signed cross terms complete the quadratic fit for a rotated normal.
  vec3 diffuse=0.5*(cube+backX*weight.x+backY*weight.y+backZ*weight.z+firstMoment);
  if(furnishIrradianceSize.x>=9.0*furnishIrradianceGrid.x){
   vec3 xy=furnishIrradianceFace(p,6.0,room),xz=furnishIrradianceFace(p,7.0,room),yz=furnishIrradianceFace(p,8.0,room);
   vec3 fitted=diffuse+xy*n.x*n.y+xz*n.x*n.z+yz*n.y*n.z;
   return mix(cube,max(vec3(0.0),fitted),oblique);
  }
  // Six faces still permit an approximation of the directional lobe.
  vec3 directional=min(x,backX)*weight.x+min(y,backY)*weight.y+min(z,backZ)*weight.z
                   +max(vec3(0.0),firstMoment);
  const vec3 luma=vec3(0.2126,0.7152,0.0722);
  float dominance=dot(abs(dx)+abs(dy)+abs(dz),luma)/max(0.0001,dot(x+y+z+backX+backY+backZ,luma));
  return mix(cube,max(vec3(0.0),mix(diffuse,directional,clamp(dominance,0.0,1.0))),oblique);
 }
`;
const planarSlopeCount=16;
const planarSlopes=Array.from({length:planarSlopeCount},(_,i)=>{
 const u=(i+.5)/planarSlopeCount,angle=(i+.5)*Math.PI*(3-Math.sqrt(5)),radius=Math.sqrt(u/(1-u));
 return `vec2(${(radius*Math.cos(angle)).toFixed(8)},${(radius*Math.sin(angle)).toFixed(8)})`;
}).join(',');
const physicalTextureDefines=['MAP','ALPHAMAP','AOMAP','LIGHTMAP','BUMPMAP','NORMALMAP','ENVMAP','EMISSIVEMAP',
 'METALNESSMAP','ROUGHNESSMAP','SPECULARMAP','SPECULAR_COLORMAP','SPECULAR_INTENSITYMAP','CLEARCOATMAP',
 'CLEARCOAT_NORMALMAP','CLEARCOAT_ROUGHNESSMAP','SHEEN_COLORMAP','SHEEN_ROUGHNESSMAP','IRIDESCENCEMAP',
 'IRIDESCENCE_THICKNESSMAP','ANISOTROPYMAP','TRANSMISSION','TRANSMISSIONMAP','THICKNESSMAP'];
function planarDepthGuard(materialShader,maxTextures){
 // Seven Furnish samplers cover the volumes, room, receivers, windows,
 // frame atlas and mirror. The optional depth is the eighth. Count the
 // actual r160 light arrays and surface maps for each program variant.
 const finishTexture=Number(materialShader.includes('texture2D(furnishFinishTexture,'));
 return `
 #ifdef USE_SHADOWMAP
  #define FURNISH_PLANAR_SHADOWS (NUM_DIR_LIGHT_SHADOWS+NUM_SPOT_LIGHT_SHADOWS+NUM_POINT_LIGHT_SHADOWS)
 #else
  #define FURNISH_PLANAR_SHADOWS 0
 #endif
 #if (${8+finishTexture}+FURNISH_PLANAR_SHADOWS+NUM_SPOT_LIGHT_MAPS+2*(NUM_RECT_AREA_LIGHTS>0)+${physicalTextureDefines.map(name=>`defined(USE_${name})`).join('+')}) <= ${maxTextures}
  #define FURNISH_PLANAR_HIT_DEPTH
 #endif
 #undef FURNISH_PLANAR_SHADOWS
 `;
}
const windowFragmentCode=(grainAxis,floorProjection,depthGuard)=>`
 uniform highp sampler3D furnishWindowVisibility;
 uniform vec3 furnishWindowVisibilitySize;
 uniform int furnishGlossyWindowCount;
 uniform vec4 furnishGlossyWindows[${core.maxGlossyWindows}];
 uniform vec2 furnishGlossyWindowHalfSize[${core.maxGlossyWindows}];
 uniform vec4 furnishWindowSky;
 uniform vec3 furnishWindowSun, furnishWindowDiffuse, furnishWindowCloud, furnishWindowGround;
 // GGX has a closed-form one-dimensional slope CDF. Integrate its
 // separable approximation across both halves of the projected window.
 vec2 furnishWindowHalfIntegral(float position,float extent,float spread){
  vec3 edge=vec3(-extent,0.0,extent)-position;
  vec3 cdf=edge*inversesqrt(edge*edge+spread*spread);
  return 0.5*(cdf.yz-cdf.xy);
 }
 ${floorProjection?`
 ${depthGuard}
 uniform sampler2D furnishFloorWindowFrames;
 uniform sampler2D furnishPlanarMask;
 #ifdef FURNISH_PLANAR_HIT_DEPTH
  uniform highp sampler2D furnishPlanarDepth;
  uniform vec2 furnishPlanarDepthProjection;
 #endif
 uniform mat4 furnishPlanarProjection;
 uniform vec2 furnishPlanarFloor;
 uniform float furnishPlanarRadianceScale;
 uniform float furnishWindowSkyScale;
 uniform int furnishFloorPhotoRows;
 float furnishFloorSkyGain(vec3 ray,vec4 a,vec4 b){
  float horizontal=max(0.000001,length(ray.xz));
  return ray.y<0.0?1.0:dot(a,vec4(1.0,horizontal,ray.xz))+
   dot(b.xy,vec2(ray.x*ray.z,ray.x*ray.x-ray.z*ray.z))/horizontal;
 }
 vec2 furnishPlanarThroughput(vec3 ray,float roughness,vec4 opening,vec4 glass,vec4 lo,vec4 hi,vec2 width){
  vec3 p=furnishIrradiancePosition+vec3(0.0,${reflectionClipOffset.toFixed(3)},0.0);
  vec3 view=vec3(-ray.x,ray.y,-ray.z);
  bool acrossX=opening.w>0.5;
  float alpha=roughness*roughness,alpha2=alpha*alpha;
  float viewMask=sqrt(1.0+alpha2*(1.0/(view.y*view.y)-1.0));
  const vec2 slopes[${planarSlopeCount}]=vec2[${planarSlopeCount}](${planarSlopes});
  float sum=0.0,coverage=0.0,total=0.0;
  float mip=0.75*smoothstep(0.09,0.17,roughness);
  vec2 feather=clamp(width*0.23,vec2(0.006),vec2(0.025));
  for(int k=0;k<${planarSlopeCount};k++){
   vec3 h=normalize(vec3(alpha*slopes[k].x,1.0,alpha*slopes[k].y));
   float vh=dot(view,h);
   vec3 d=2.0*vh*h-view;
   float along=acrossX?d.x:d.z;
   if(vh<=0.0||d.y<=0.0)continue;
   float gL=sqrt(1.0+alpha2*(1.0/(d.y*d.y)-1.0));
   float f=clamp(1.0-vh,0.0,1.0),f2=f*f;
   float reflectionWeight=(0.04+0.96*f2*f2*f)*vh/(h.y*(viewMask+gL));
   total+=reflectionWeight;
   if(abs(along)<0.025)continue;
   vec3 delta=p-opening.xyz;
   float travel=-(acrossX?delta.x:delta.z)/along;
   if(travel<=0.03)continue;
   vec3 at=delta+travel*d;
   vec2 cell=vec2(acrossX?at.z:at.x,at.y);
   vec2 margin=min(cell-glass.xz,glass.yw-cell);
   vec2 pane=smoothstep(-feather,feather,margin);
   if(pane.x*pane.y<=0.0)continue;
   vec4 mullion=min(vec4(cell.x)-lo,hi-vec4(cell.x));
   float blocked=max(max(mullion.x,mullion.y),max(mullion.z,mullion.w));
   float blockage=1.0-smoothstep(-feather.x,feather.x,blocked);
   vec4 q=furnishPlanarProjection*vec4(p+0.6*travel*d,1.0);
   if(q.w<=0.0)continue;
   vec2 uv=q.xy/q.w*0.5+0.5;
   vec2 inside=min(uv,1.0-uv);
   float border=smoothstep(0.0,0.018,min(inside.x,inside.y));
   float w=reflectionWeight*pane.x*pane.y*blockage*border;
   if(w<=0.0)continue;
   sum+=w*textureLod(furnishPlanarMask,uv,mip).a;
   coverage+=w;
  }
  return vec2(sum/max(0.00001,coverage),smoothstep(0.018,0.20,coverage/max(0.00001,total)));
 }
 vec3 furnishPlanarRoomLight(vec3 ray,float roughness){
  if(roughness>=0.30)return vec3(0.0);
  vec3 p=furnishIrradiancePosition+vec3(0.0,${reflectionClipOffset.toFixed(3)},0.0);
  float distance=1.5;
  vec4 q=furnishPlanarProjection*vec4(p+distance*ray,1.0);
  if(q.w<=0.0)return vec3(0.0);
  vec2 uv=q.xy/q.w*0.5+0.5;
  float border=smoothstep(0.0,0.018,min(min(uv.x,1.0-uv.x),min(uv.y,1.0-uv.y)));
  if(border<=0.0)return vec3(0.0);
  float depth=q.w;
  #ifdef FURNISH_PLANAR_HIT_DEPTH
   float sampleDepth=textureLod(furnishPlanarDepth,uv,0.0).r;
   float along=dot(vec3(furnishPlanarProjection[0].w,furnishPlanarProjection[1].w,furnishPlanarProjection[2].w),ray);
   if(sampleDepth<1.0&&along>0.025){
    float hitDepth=furnishPlanarDepthProjection.y/(sampleDepth*2.0-1.0+furnishPlanarDepthProjection.x);
    float hitDistance=(hitDepth-depth)/along+distance;
    if(hitDistance>0.0){depth=hitDepth;distance=hitDistance;}
   }
  #endif
  vec3 projectionRow=vec3(furnishPlanarProjection[0].x,furnishPlanarProjection[1].x,furnishPlanarProjection[2].x);
  float focalPixels=0.5*float(textureSize(furnishPlanarMask,0).x)*length(projectionRow);
  float mip=log2(max(1.0,roughness*roughness*2.0*distance*focalPixels/depth));
  return textureLod(furnishPlanarMask,uv,mip).rgb*furnishPlanarRadianceScale*border*(1.0-smoothstep(0.16,0.30,roughness));
 }
 vec3 furnishFloorPhotoBilinear(vec2 uv,ivec2 size,int rowOffset,bool packed){
  vec2 at=uv*vec2(size)-0.5;
  ivec2 cell=ivec2(floor(at));
  int left=(cell.x+size.x)%size.x,right=(left+1)%size.x;
  int low=clamp(cell.y,0,size.y-1),high=clamp(cell.y+1,0,size.y-1);
  vec2 blend=fract(at);
  ivec2 a=ivec2(left,low),b=ivec2(right,low),c=ivec2(left,high),d=ivec2(right,high);
  if(packed){
   a=ivec2(a.x+(a.y%2)*size.x,a.y/2);
   b=ivec2(b.x+(b.y%2)*size.x,b.y/2);
   c=ivec2(c.x+(c.y%2)*size.x,c.y/2);
   d=ivec2(d.x+(d.y%2)*size.x,d.y/2);
  }
  ivec2 offset=ivec2(0,rowOffset);
  return mix(mix(texelFetch(furnishFloorWindowFrames,a+offset,0).rgb,texelFetch(furnishFloorWindowFrames,b+offset,0).rgb,blend.x),
             mix(texelFetch(furnishFloorWindowFrames,c+offset,0).rgb,texelFetch(furnishFloorWindowFrames,d+offset,0).rgb,blend.x),blend.y);
 }
 vec3 furnishFloorReflection(vec3 source,vec3 ray,float roughness){
  ivec2 atlas=textureSize(furnishFloorWindowFrames,0);
  int rows=furnishFloorPhotoRows;
  if(rows<=0)return source;
  float elevation=asin(clamp(ray.y,-1.0,1.0));
  float weight=(1.0-smoothstep(0.60,0.76,abs(elevation)))*(1.0-smoothstep(0.17,0.25,roughness));
  if(weight<=0.0)return source;
  vec4 a=texelFetch(furnishFloorWindowFrames,ivec2(atlas.x-2,0),0);
  vec4 b=texelFetch(furnishFloorWindowFrames,ivec2(atlas.x-1,0),0);
  vec2 uv=vec2(fract(b.z+atan(ray.z,ray.x)/6.28318530718),0.5-elevation/1.57079632679);
  float blur=0.0;
  if(atlas.y>3+rows)blur=clamp(pow(roughness/${floorReflectionRoughness.toFixed(2)},2.0),0.0,1.0)*smoothstep(0.0,0.055,elevation);
  vec3 photo=vec3(0.0);
  if(blur<1.0)photo=furnishFloorPhotoBilinear(uv,ivec2(atlas.x,rows),3,false)*(1.0-blur);
  if(blur>0.0)photo+=furnishFloorPhotoBilinear(uv,ivec2(atlas.x/2,rows),3+rows,true)*blur;
  // The stored window visibility already includes the analytic sky's
  // relative azimuth gain. Remove it when the HDR supplies that direction.
  float gain=furnishFloorSkyGain(ray,a,b);
  // The photo already contains directional color. Apply a scalar gain.
  return mix(source,photo*(b.w/max(0.1,gain)),weight);
 }
 vec2 furnishWindowOpenIntegral(float position,vec2 bounds,float spread){
  vec3 edge=vec3(bounds.x,clamp(0.0,bounds.x,bounds.y),bounds.y)-position;
  vec3 cdf=edge*inversesqrt(edge*edge+spread*spread);
  return 0.5*(cdf.yz-cdf.xy);
 }
 vec2 furnishWindowQuarterContrast(float position,float extent,float spread){
  float halfExtent=0.5*extent;
  vec2 first=furnishWindowHalfIntegral(position+halfExtent,halfExtent,spread);
  vec2 second=furnishWindowHalfIntegral(position-halfExtent,halfExtent,spread);
  return vec2((first.y-first.x)/max(0.0001,first.x+first.y),
              (second.y-second.x)/max(0.0001,second.x+second.y));
 }
 vec2 furnishWindowMullionIntegral(float position,vec4 lo,vec4 hi,float spread){
  vec4 a=lo-position,b=hi-position;
  vec4 lower=a*inversesqrt(a*a+spread*spread),upper=b*inversesqrt(b*b+spread*spread);
  float center=-position*inversesqrt(position*position+spread*spread);
  vec4 middle=clamp(vec4(center),lower,upper);
  return 0.5*vec2(dot(middle-lower,vec4(1.0)),dot(upper-middle,vec4(1.0)));
 }
 vec3 furnishWindowJointCorner(float x,vec3 y,vec3 inverseY){
  float x2=x*x;
  vec3 y2=y*y;
  vec3 inverseArea=inversesqrt(1.0+x2)*inverseY;
  // Rational fit of the projected GGX boundary flux above the independent
  // marginals. It avoids evaluating two arctangents at every glass corner.
  return 0.125*x*y*inverseArea*inverseArea/
         (0.818+inverseArea*(1.012+x2+y2-0.084*min(vec3(x2),y2)));
 }
 vec4 furnishWindowJointStrip(vec2 x,float split,vec3 y,vec3 inverseY){
  vec3 low=furnishWindowJointCorner(x.x,y,inverseY);
  vec3 middle=furnishWindowJointCorner(clamp(split,x.x,x.y),y,inverseY);
  vec3 high=furnishWindowJointCorner(x.y,y,inverseY);
  vec2 left=middle.yz-middle.xy-(low.yz-low.xy);
  vec2 right=high.yz-high.xy-(middle.yz-middle.xy);
  return vec4(left.x,right.x,left.y,right.y);
 }
 `:''}
 ${grainAxis?`
 vec2 furnishWindowGrainWidth(vec2 axis){
  float length2=dot(axis,axis);
  vec2 alongGrain=axis*axis/max(length2,0.00001);
  return mix(vec2(1.0),sqrt(mix(vec2(1.69),vec2(0.592),alongGrain)),smoothstep(0.00001,0.001,length2));
 }
 `:''}
 vec3 furnishGlossyWindowLight(vec3 p,float room,vec3 ray,float roughness${grainAxis?',vec3 grain':''}){
  if(roughness>=0.86||furnishGlossyWindowCount==0)return vec3(0.0);
  ${grainAxis?`
  // The projection depends on the wall axis, which is shared by all its windows.
  // Per-axis variances approximate wider scattering across wood fibers.
  vec2 widthX=furnishWindowGrainWidth(grain.zy*ray.x-ray.zy*grain.x);
  vec2 widthZ=furnishWindowGrainWidth(grain.xy*ray.z-ray.xy*grain.z);
  `:''}
  ${floorProjection?`
  bool foreground=furnishPlanarFloor.y>0.0&&abs(furnishIrradiancePosition.y-furnishPlanarFloor.x)<0.012&&ray.y>0.025;
  float planarWeight=foreground?1.0-smoothstep(0.16,0.215,roughness):0.0;
  `:''}
  float response=0.0;
  for(int i=0;i<${core.maxGlossyWindows};i++){
   if(i>=furnishGlossyWindowCount)break;
   vec4 opening=furnishGlossyWindows[i];
   bool acrossX=opening.w>0.5;
   float along=acrossX?ray.x:ray.z;
   float incidence=abs(along);
   if(incidence<0.025)continue;
   vec3 delta=furnishIrradiancePosition-opening.xyz;
   float travel=-(acrossX?delta.x:delta.z)/along;
   if(travel<=0.03)continue;
   vec3 at=delta+travel*ray;
   vec2 hit=vec2(acrossX?at.z:at.x,at.y),halfSize=furnishGlossyWindowHalfSize[i];
${floorProjection?`   float spread=roughness*roughness*travel;
   vec2 widths=vec2(max(0.022,spread*(1.0+0.35*(1.0-incidence))));
   if(roughness<0.23){
    // Project the narrow GGX lobe of a horizontal surface onto the wall.
    // The shaded normal still determines the center of the reflected lobe.
    float slope=ray.y/along;
    vec2 projected=max(vec2(0.022),2.0*spread*vec2(
     abs(slope)*length(ray.xz),sqrt(1.0+ray.y*ray.y*(1.0+slope*slope))));
    widths=mix(widths,projected,1.0-smoothstep(0.16,0.23,roughness));
   }
   ${grainAxis?'widths*=acrossX?widthX:widthZ;':''}
   vec2 edge=max(vec2(0.0),abs(hit)-halfSize)/widths;
`:`   float spread=max(0.022,roughness*roughness*travel*(1.0+0.35*(1.0-incidence)));
   ${grainAxis?'vec2 widths=spread*(acrossX?widthX:widthZ);':''}
   vec2 edge=max(vec2(0.0),abs(hit)-halfSize)/${grainAxis?'widths':'spread'};
`}   if(any(greaterThan(edge,vec2(5.0))))continue;
   vec3 coord=vec3(p.x+float(i)*furnishIrradianceGrid.x,p.z,p.y+room*furnishIrradianceGrid.y);
   vec4 visibility=texture(furnishWindowVisibility,(coord+0.5)/furnishWindowVisibilitySize);
   ${floorProjection?`
   if(roughness<0.24&&furnishWindowVisibilitySize.z>furnishIrradianceSize.z){
    coord.z+=furnishIrradianceSize.z;
    vec4 encoded=texture(furnishWindowVisibility,(coord+0.5)/furnishWindowVisibilitySize);
    vec4 differences=(encoded*255.0-128.0)/254.0;
    bool wide=halfSize.x>=halfSize.y;
    vec2 split=wide?furnishWindowQuarterContrast(hit.x,halfSize.x,widths.x):
                    furnishWindowQuarterContrast(hit.y,halfSize.y,widths.y);
    vec4 contrast=wide?vec4(split,split):vec4(split.x,split.x,split.y,split.y);
    visibility=clamp(visibility+differences*contrast*(1.0-smoothstep(0.16,0.24,roughness)),0.0,1.0);
   }
   `:''}
   vec2 x=furnishWindowHalfIntegral(hit.x,halfSize.x,${floorProjection||grainAxis?'widths.x':'spread'});
   vec2 y=furnishWindowHalfIntegral(hit.y,halfSize.y,${floorProjection||grainAxis?'widths.y':'spread'});
   ${floorProjection?`
   vec4 joint=vec4(0.0);
   if(roughness<0.25){
    vec4 frame=texelFetch(furnishFloorWindowFrames,ivec2(i,0),0);
    vec4 lo=texelFetch(furnishFloorWindowFrames,ivec2(i,1),0),hi=texelFetch(furnishFloorWindowFrames,ivec2(i,2),0);
    if(frame.x<frame.y){
     float frameWeight=1.0-smoothstep(0.17,0.25,roughness);
     vec2 glass=furnishWindowOpenIntegral(hit.x,frame.xy,widths.x);
     x=mix(x,max(vec2(0.0),glass-furnishWindowMullionIntegral(hit.x,lo,hi,widths.x)),frameWeight);
     y=mix(y,furnishWindowOpenIntegral(hit.y,frame.zw,widths.y),frameWeight);
     float jointWeight=1.0-smoothstep(0.16,0.20,roughness);
     if(jointWeight>0.0){
      vec3 vertical=(vec3(frame.z,clamp(0.0,frame.z,frame.w),frame.w)-hit.y)/widths.y;
      vec3 inverseY=inversesqrt(1.0+vertical*vertical);
      float split=-hit.x/widths.x;
      joint=furnishWindowJointStrip((frame.xy-hit.x)/widths.x,split,vertical,inverseY);
      for(int j=0;j<${maxWindowMullions};j++){
       if(lo[j]<hi[j])joint-=furnishWindowJointStrip((vec2(lo[j],hi[j])-hit.x)/widths.x,split,vertical,inverseY);
      }
      joint*=jointWeight;
     }
    }
    if(planarWeight>0.0){
     if(frame.x>=frame.y)frame=vec4(-halfSize.x,halfSize.x,-halfSize.y,halfSize.y);
     // Empty mullion lanes are excluded from the soft window mask.
     vec4 valid=vec4(lessThan(lo,hi));
     lo=mix(vec4(10000.0),lo,valid);
     hi=mix(vec4(-10000.0),hi,valid);
     vec2 throughput=furnishPlanarThroughput(ray,roughness,opening,frame,lo,hi,widths);
     if(throughput.y>0.0){
      float gain=1.0;
      if(furnishFloorPhotoRows>0){
       int last=textureSize(furnishFloorWindowFrames,0).x-1;
       gain=furnishFloorSkyGain(ray,texelFetch(furnishFloorWindowFrames,ivec2(last-1,0),0),
        texelFetch(furnishFloorWindowFrames,ivec2(last,0),0));
      }
      visibility=mix(visibility,vec4(throughput.x*gain/furnishWindowSkyScale),planarWeight*throughput.y);
     }
    }
   }
   `:''}
   response+=dot(visibility,${floorProjection?'max(vec4(0.0),vec4(x*y.x,x*y.y)+joint)':'vec4(x*y.x,x*y.y)'})
            *(1.0-smoothstep(4.0,5.0,max(edge.x,edge.y)));
  }
  float alignment=dot(ray,furnishWindowSun);
  float sunward=max(0.0,alignment),sunward2=sunward*sunward;
  float skyGain=mix(1.0,1.95-0.70*sqrt(max(0.0,ray.y))+0.30*sunward2*sunward2,furnishWindowSky.a);
  vec3 sky=furnishWindowSky.rgb*skyGain+furnishWindowDiffuse;
  if(furnishWindowCloud.g>0.0){
   float angle=acos(clamp(alignment,-1.0,1.0));
   float gradation=1.0-exp(${cloudSkyModel.gradation.toFixed(2)}/max(0.001,ray.y));
   float scattering=1.0+${cloudSkyModel.circumsolar.toFixed(1)}*(exp(${cloudSkyModel.scattering.toFixed(1)}*angle)-${Math.exp(cloudSkyModel.scattering*Math.PI/2).toFixed(9)})+
    ${cloudSkyModel.backscatter.toFixed(2)}*alignment*alignment;
   sky+=furnishWindowCloud*gradation*scattering;
  }
  float horizonSpread=max(0.015,roughness*roughness);
  vec3 source=mix(furnishWindowGround,sky,
   smoothstep(-horizonSpread,horizonSpread,ray.y));
  ${floorProjection?'if(response>0.0)source=furnishFloorReflection(source,ray,roughness);':''}
  vec3 result=source*min(1.0,response)*(1.0-smoothstep(0.65,0.86,roughness));
  ${floorProjection?'if(foreground)result+=furnishPlanarRoomLight(ray,roughness);':''}
  return result;
 }
`;
const receiverVarying='varying vec2 furnishReceiverAtlasUv;\n';
const receiverUvAssignment='furnishReceiverAtlasUv=furnishReceiverUv;';
const receiverUniforms='uniform sampler2D furnishReceiverAtlas;\nuniform float furnishReceiverAtlasActive;\n';
const indirectDiffuse=`
    // The observation camera can see through the roof, while the daylight
    // solve still treats it as opaque. Use a limited diffuse sky contribution
    // on the surfaces exposed by that view, before the contact terms.
    if(furnishCutawayWeight>0.0){
     vec3 sky=furnishCutawaySky*(0.055*(0.28+0.72*clamp(worldNormal.y,0.0,1.0)));
     vec3 luma=vec3(0.2126,0.7152,0.0722);
     float reach=max(0.001,2.0*dot(sky,luma));
     e+=sky*(furnishCutawayWeight*(1.0-smoothstep(0.0,reach,dot(e,luma))));
     #ifdef FURNISH_CUTAWAY_CEILING
      // The visible backs of ceiling panels face the observation opening.
      // Interior probes in the closed ceiling cavity do not describe them.
      float topWeight=furnishCutawayWeight*smoothstep(0.65,0.95,worldNormal.y);
      float backLight=mix(0.078*dot(furnishCutawaySky,luma),dot(e,luma),0.12);
      e=mix(e,vec3(backLight),topWeight);
     #endif
    }
    // Soft diffuse fill in deep recesses, fading out in bright rooms.
    float fill=0.16*(1.0-furnishCutawayWeight)/(1.0+dot(e,vec3(0.333)));
    reflectedLight.indirectDiffuse=(e+vec3(fill))*BRDF_Lambert(material.diffuseColor);`;
const receiverCorrection=`vec3 correction=texture2D(furnishReceiverAtlas,furnishReceiverAtlasUv).rgb;
     e=max(vec3(0.0),e+correction);`;
const useReceiver='furnishReceiverAtlasActive>0.0&&furnishReceiverAtlasUv.x>0.0';
const receiverDiffuse=`
    if(${useReceiver}){
     ${receiverCorrection}
    }
    ${indirectDiffuse}
`;
const roomReceiverField=`
 vec4 furnishReceiverInRoom(vec2 uv,float room){
  vec2 at=uv*vec2(textureSize(furnishReceiverAtlas,0))-0.5;
  ivec2 texel=ivec2(floor(at));
  vec2 fraction=fract(at);
  vec4 a=texelFetch(furnishReceiverAtlas,texel,0);
  vec4 b=texelFetch(furnishReceiverAtlas,texel+ivec2(1,0),0);
  vec4 c=texelFetch(furnishReceiverAtlas,texel+ivec2(0,1),0);
  vec4 d=texelFetch(furnishReceiverAtlas,texel+ivec2(1,1),0);
  vec4 weight=vec4(1.0-fraction.x,fraction.x,1.0-fraction.x,fraction.x)*
              vec4(1.0-fraction.y,1.0-fraction.y,fraction.y,fraction.y);
  // Adjacent chart samples must belong to the same receiving domain.
  weight*=vec4(equal(vec4(a.a,b.a,c.a,d.a),vec4(room+1.0)));
  return vec4(a.rgb*weight.x+b.rgb*weight.y+c.rgb*weight.z+d.rgb*weight.w,dot(weight,vec4(1.0)));
 }
`;
const roomFixtureField=`
 vec3 furnishReceiverFixtureFace(vec3 p,float face,float room,float projected){
  if(projected==0.0)return vec3(0.0);
  vec3 at=vec3(p.x+face*furnishIrradianceGrid.x,p.z,p.y+room*furnishIrradianceGrid.y);
  vec3 uv=(at+0.5)/furnishIrradianceSize;
  float weight=max(texture(furnishIrradiance,uv).a,0.08);
  return texture(furnishFixtureIrradiance,uv).rgb*(projected/weight);
 }
`;
const receiverDaylight=(softenWall=false)=>`
      float coverage=smoothstep(0.05,0.5,localDay.a);
      vec3 localE=localDay.rgb/max(0.001,localDay.a);
      if(furnishFixtureIrradianceActive>0.0&&coverage>0.0){
       localE+=furnishReceiverFixtureFace(p,n.x>=0.0?0.0:1.0,room,weight.x)
              +furnishReceiverFixtureFace(p,n.y>=0.0?2.0:3.0,room,weight.y)
              +furnishReceiverFixtureFace(p,n.z>=0.0?4.0:5.0,room,weight.z);
      }
      ${softenWall?`
      // Preserve local wall detail, but soften the darkening from the closed
      // room when the observation opening admits sky above the wall.
      vec3 luma=vec3(0.2126,0.7152,0.0722);
      if(furnishCutawayWeight>0.0&&abs(worldNormal.y)<0.5&&dot(localE,luma)<dot(e,luma)){
       coverage*=1.0-0.47*furnishCutawayWeight;
      }
      `:''}
      e=mix(e,localE,coverage);
`;
const blendReceiverDaylight=receiverDaylight();
const absoluteReceiverCorrection=(wall,ceiling)=>`
     if(furnishReceiverAtlasUv.y>0.0&&(${wall&&ceiling?'worldNormal.y<0.5':wall?'abs(worldNormal.y)<0.5':'worldNormal.y< -0.5'})){
      vec4 localDay=furnishReceiverInRoom(furnishReceiverAtlasUv,surfaceRoom);${receiverDaylight(wall)}     }else{
      ${receiverCorrection}
     }
`;
const floorReceiverDaylight=`if(${useReceiver}&&furnishReceiverAtlasUv.y>1.0){
      vec2 floorUv=vec2(furnishReceiverAtlasUv.x,furnishReceiverAtlasUv.y-1.0);
      vec4 localDay=texture2D(furnishReceiverAtlas,floorUv);${blendReceiverDaylight}     }else `;
const floorSeamDaylight=`
 uniform int furnishFloorSeamCount;
 uniform vec4 furnishFloorSeams[${core.maxFloorSeams}];
 uniform vec4 furnishFloorSeamAtlas[${core.maxFloorSeams}];
 vec4 furnishFloorSeamDaylight(vec3 point){
  for(int i=0;i<${core.maxFloorSeams};i++){
   if(i>=furnishFloorSeamCount)break;
   vec4 seam=furnishFloorSeams[i],atlas=furnishFloorSeamAtlas[i];
   if(abs(point.y-seam.z)>0.0015)continue;
   vec2 delta=point.xz-seam.xy;
   vec2 p=vec2(dot(delta,atlas.xy),dot(delta,vec2(-atlas.y,atlas.x)));
   if(p.x<0.0||p.x>seam.w||abs(p.y)>=${core.floorSeamReach.toFixed(2)})continue;
   vec2 uv=(atlas.zw+vec2(p.x,p.y+${core.floorSeamReach.toFixed(2)})/${core.floorSeamStep.toFixed(2)})/
    vec2(textureSize(furnishReceiverAtlas,0));
   vec4 localDay=texture2D(furnishReceiverAtlas,uv);
   float edge=smoothstep(0.0,0.075,min(p.x,seam.w-p.x))*
    (1.0-smoothstep(0.22,${core.floorSeamReach.toFixed(2)},abs(p.y)));
   if(localDay.a>0.0)return localDay*edge;
  }
  return vec4(0.0);
 }
`;
const anchoredReceiverCorrection=`
     if((furnishReceiverAtlasUv.y<0.0||worldNormal.y>0.7)&&distance(furnishIrradiancePosition,furnishReceiverBakedPosition)<0.003){
      vec4 localDay=furnishReceiverInRoom(vec2(furnishReceiverAtlasUv.x,abs(furnishReceiverAtlasUv.y)),room);
      float coverage=smoothstep(0.05,0.5,localDay.a);
      e=max(vec3(0.0),e+localDay.rgb*(coverage/max(0.001,localDay.a)));
     }
`;
const tabletopContactShader=`
 uniform vec4 furnishTableContactBoxes[${maxTabletopContacts}];
 uniform vec4 furnishTableContactShapes[${maxTabletopContacts}];
 uniform int furnishTableContactCount;
 float furnishTableContact(vec3 point){
  float occluded=0.0;
  for(int i=0;i<${maxTabletopContacts};i++){
   if(i>=furnishTableContactCount)break;
   vec4 box=furnishTableContactBoxes[i],shape=furnishTableContactShapes[i];
   float gap=shape.x-point.y;
   if(gap< -0.00014||gap>=${tabletopReach})continue;
   vec2 offset=point.xz-box.xy;
   vec2 at=vec2(dot(offset,vec2(shape.z,-shape.w)),dot(offset,shape.wz));
   vec2 edge=abs(at)-box.zw;
   float reach=max(edge.x,edge.y);
   if(reach>=0.072)continue;
   float blur=shape.y+max(0.0,gap);
   vec2 low=-box.zw-at,high=box.zw-at;
   vec2 coverage=0.5*(high*inversesqrt(high*high+blur*blur)-low*inversesqrt(low*low+blur*blur));
   float nearFade=smoothstep(-0.00014,-0.00004,gap)*(1.0-smoothstep(0.025,0.072,reach))*(1.0-smoothstep(0.012,${tabletopReach},gap));
   occluded=max(occluded,coverage.x*coverage.y*nearFade);
  }
  return occluded;
 }
`;
const indirectCode=(glossy,contact,grainAxis,woodCoat,sheen,sheer,roomReflection)=>`
 ${grainAxis?`
 vec3 furnishGrain=vec3(0.0);
 #ifdef USE_MAP
  {
   vec2 uvDx=dFdx(vMapUv),uvDy=dFdy(vMapUv);
   vec3 grainDirection=${grainAxis==='u'?
    'dFdx(furnishIrradiancePosition)*uvDy.y-dFdy(furnishIrradiancePosition)*uvDx.y':
    'dFdy(furnishIrradiancePosition)*uvDx.x-dFdx(furnishIrradiancePosition)*uvDy.x'};
   furnishGrain=grainDirection*inversesqrt(max(1e-20,dot(grainDirection,grainDirection)));
  }
 #endif
 `:''}
 if(furnishIrradianceActive>0.0){
  vec3 worldNormal=normalize((vec4(geometryNormal,0.0)*viewMatrix).xyz);
  #ifdef FURNISH_CUTAWAY_WALL
   bool cutawayInteriorWall=false;
  #endif
  vec3 receiver=furnishIrradiancePosition+worldNormal*0.045;
  vec2 uv=(receiver.xz-furnishIrradianceBounds.xy)*furnishIrradianceBounds.zw;
  if(all(greaterThanEqual(uv,vec2(0.0)))&&all(lessThan(uv,vec2(1.0)))){
   vec4 furnishRoomCell=furnishRoomData(uv);
   float room=floor(furnishRoomCell.r*255.0+0.5)-1.0;
   float surfaceRoom=room;
   if(room>=0.0){
    #ifdef FURNISH_CUTAWAY_WALL
     cutawayInteriorWall=true;
    #endif
    vec3 p=clamp((receiver+worldNormal*0.10-furnishIrradianceOrigin)/furnishIrradianceStep,vec3(0.0),furnishIrradianceGrid-1.0);
    vec3 n=normalize((vec4(normal,0.0)*viewMatrix).xyz);
    vec3 weight=n*n;
    vec3 e=furnishDirectionalIrradiance(p,n,room);
    ${sheer?`
    // The covered part of a voile sheet scatters some light through its
    // fibers. The transparent part continues to show the backdrop directly.
    vec3 clothBehind=furnishIrradiancePosition-worldNormal*0.14;
    vec2 clothUV=(clothBehind.xz-furnishIrradianceBounds.xy)*furnishIrradianceBounds.zw;
    vec3 clothProbe=p;
    if(all(greaterThanEqual(clothUV,vec2(0.0)))&&all(lessThan(clothUV,vec2(1.0)))&&
       floor(furnishRoomData(clothUV).r*255.0+0.5)-1.0==room){
     clothProbe=clamp((clothBehind-furnishIrradianceOrigin)/furnishIrradianceStep,vec3(0.0),furnishIrradianceGrid-1.0);
    }
    vec3 clothReturn=furnishDirectionalIrradiance(clothProbe,-n,room);
    e=mix(e,clothReturn,${voileScatter});
    `:''}
    ${indirectDiffuse}
    ${sheen?`
    #ifdef USE_SHEEN
     sheenSpecularIndirect=e*material.sheenColor*IBLSheenBRDF(geometryNormal,geometryViewDir,material.sheenRoughness);
    #endif
    `:''}
    ${glossy?`
    vec3 reflectedRay=normalize((vec4(reflect(-geometryViewDir,normal),0.0)*viewMatrix).xyz);
    vec3 reflectance=max(vec3(0.0),EnvironmentBRDF(normal,geometryViewDir,material.specularColor,material.specularF90,material.roughness));
    ${roomReflection?`
    // Approximate broad reflections of room surfaces from their solved light.
    reflectedLight.indirectSpecular=furnishDirectionalIrradiance(p,reflectedRay,room)*RECIPROCAL_PI*reflectance;
    `:''}
    reflectedLight.indirectSpecular+=furnishGlossyWindowLight(p,room,reflectedRay,material.roughness${grainAxis?',furnishGrain':''})
      *reflectance;
    #ifdef USE_CLEARCOAT
     if(material.clearcoat>0.0){
      ${woodCoat?`
      vec3 coatNormal=normalize(mix(clearcoatNormal,normal,0.28));
      float coatRoughness=clamp(material.clearcoatRoughness+0.12*(roughnessFactor-0.5),0.09,0.86);
      `:''}
      vec3 coatRay=normalize((vec4(reflect(-geometryViewDir,${woodCoat?'coatNormal':'clearcoatNormal'}),0.0)*viewMatrix).xyz);
      vec3 coatReflectance=max(vec3(0.0),EnvironmentBRDF(${woodCoat?'coatNormal':'clearcoatNormal'},geometryViewDir,material.clearcoatF0,material.clearcoatF90,${woodCoat?'coatRoughness':'material.clearcoatRoughness'}));
      ${roomReflection?`
      clearcoatSpecularIndirect=furnishDirectionalIrradiance(p,coatRay,room)*RECIPROCAL_PI*coatReflectance;
      `:''}
      clearcoatSpecularIndirect+=furnishGlossyWindowLight(p,room,coatRay,${woodCoat?'coatRoughness':'material.clearcoatRoughness'}${grainAxis?',vec3(0.0)':''})
       *coatReflectance;
     }
    #endif
    `:''}
    ${contact?`
    float floorY=furnishIrradianceOrigin.y+dot(furnishRoomCell.gb,vec2(65280.0,255.0))
     *furnishIrradianceStep.y*(furnishIrradianceGrid.y-1.0)/65535.0;
    if(worldNormal.y>0.7&&abs(furnishIrradiancePosition.y-floorY)<0.020){
     float localOcclusion=texture2D(furnishIrradianceRooms,uv).a;
     reflectedLight.indirectDiffuse*=1.0-0.56*localOcclusion;
     reflectedLight.indirectSpecular*=1.0-0.46*localOcclusion;
     #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect*=1.0-0.46*localOcclusion;
     #endif
    }
    `:''}
   }
  }
  #if defined(FURNISH_CUTAWAY_CEILING) || defined(FURNISH_CUTAWAY_WALL)
   if(furnishCutawayWeight>0.0){
    // In the roof opening a continuous vertical return sees the same sky
    // even where the enclosed-room probe changes across a plan boundary.
    float sideWeight=1.0-smoothstep(0.05,0.45,abs(worldNormal.y));
    #if defined(FURNISH_CUTAWAY_WALL) && !defined(FURNISH_CUTAWAY_CEILING)
     if(!cutawayInteriorWall)sideWeight=0.0;
     else{
      sideWeight*=1.0-smoothstep(0.10,0.32,furnishCutawayRoofHeight-furnishIrradiancePosition.y);
      if(sideWeight>0.0)sideWeight*=furnishCutawayWallSeam(uv,worldNormal.xz);
     }
    #endif
    // The open sky contributes less on a vertical face than on the top.
    float incident=0.047*dot(furnishCutawaySky,vec3(0.2126,0.7152,0.0722));
    vec3 openSky=incident*BRDF_Lambert(material.diffuseColor);
    reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,openSky,furnishCutawayWeight*sideWeight);
   }
  #endif
 }
 #include <aomap_fragment>
`;
function create(T,renderer,{invalidate,onChange,compileScene,compileCamera,withCompileLights,linearDisplay,interacting,materialForMesh=mesh=>mesh.material}){
 const solar=root.FurnishRasterShadows?.solarTransmission(T,renderer.capabilities);
 const patched=new WeakMap();
 const groundMaterials=new WeakSet();
 const groundSky={value:new T.Vector3()},groundActive={value:0},groundBackdropActive={value:0};
 const groundBounds={value:new T.Vector4()};
 const footprints=contactFootprints(T);
 const rugs=rugContacts(T);
 const tabletop=tabletopContacts(T);
 const seats=seatContacts(T);
 const skyBackdrop=exteriorSky(T);
 const horizonBackdrop=exteriorHorizon(T,compileScene,onChange);
 let floorReflectionPixels,filteredFloorPixels,floorPhotoSky;
 function background(light){
  const sceneSky=skyBackdrop(light);
  if(light)horizonBackdrop.prepare();
  else if(!next)horizonBackdrop.dispose();
  const hasHorizon=horizonBackdrop.display(light,sceneSky);
  groundBackdropActive.value=hasHorizon?1:0;
  return hasHorizon?null:sceneSky;
 }
 const uniform={
  ...tabletop.uniforms,...rugs.uniforms,
  furnishCutawaySky:groundSky,furnishCutawayWeight:{value:0},furnishCutawayRoofHeight:{value:0},
  furnishIrradiance:{value:null},furnishIrradianceRooms:{value:null},furnishIrradianceActive:{value:0},
  furnishReceiverAtlas:{value:null},furnishReceiverAtlasActive:{value:0},
  furnishFloorSeamCount:{value:0},
  furnishFloorSeams:{value:Array.from({length:core.maxFloorSeams},()=>new T.Vector4())},
  furnishFloorSeamAtlas:{value:Array.from({length:core.maxFloorSeams},()=>new T.Vector4())},
  furnishFixtureIrradiance:{value:null},furnishFixtureIrradianceActive:{value:0},
  furnishWindowVisibility:{value:null},furnishWindowVisibilitySize:{value:new T.Vector3()},
  furnishGlossyWindowCount:{value:0},
  furnishGlossyWindows:{value:Array.from({length:core.maxGlossyWindows},()=>new T.Vector4())},
  furnishGlossyWindowHalfSize:{value:Array.from({length:core.maxGlossyWindows},()=>new T.Vector2())},
  furnishFloorWindowFrames:{value:null},furnishFloorPhotoRows:{value:0},
  furnishWindowSky:{value:new T.Vector4()},furnishWindowSun:{value:new T.Vector3()},
  furnishWindowSkyScale:{value:1},
  furnishWindowDiffuse:{value:new T.Vector3()},furnishWindowCloud:{value:new T.Vector3()},furnishWindowGround:{value:new T.Vector3()},
  furnishIrradianceBounds:{value:new T.Vector4()},furnishIrradianceOrigin:{value:new T.Vector3()},
  furnishIrradianceStep:{value:new T.Vector3()},furnishIrradianceGrid:{value:new T.Vector3()},furnishIrradianceSize:{value:new T.Vector3()}
 };
 const reflection=planarWindowMask(T,renderer,compileCamera,uniform);
 Object.assign(uniform,reflection.uniforms);
 const maxTextureSize=renderer.capabilities.isWebGL2?renderer.getContext().getParameter(renderer.getContext().MAX_3D_TEXTURE_SIZE):0;
 let worker=null,local=false,localScene=null,geometryKey,geometryLayout,next,flight,sequence=0,timer=0,shaderTimer=0;
 let status={state:maxTextureSize>=16?'off':'unsupported'},texture,fixtureTexture,windowTexture,fixtureKey,roomContact,receiverAtlas,receiverKey,windowLayout;
 let readyDaylightKey;
 function exteriorGround(material,light){
  groundActive.value=light?1:0;
  if(!light)return;
  groundSky.value.fromArray(light.skyIrradiance);
  material.color.fromArray(exteriorGroundColor);
  if(groundMaterials.has(material))return;
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'|daylight-ground-horizon';
  material.onBeforeCompile=function(shader,activeRenderer){
   compile.call(this,shader,activeRenderer);
   if(activeRenderer!==renderer)return;
   shader.uniforms.furnishGroundSky=groundSky;
   shader.uniforms.furnishGroundActive=groundActive;
   Object.assign(shader.uniforms,horizonBackdrop.uniforms);
   shader.uniforms.furnishGroundBackdropActive=groundBackdropActive;
   shader.uniforms.furnishGroundBounds=groundBounds;
   const varying='varying vec3 furnishGroundPosition;\n';
   shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    furnishGroundPosition=(modelMatrix*vec4(transformed,1.0)).xyz;
   `);
   shader.fragmentShader=varying+horizonShader+`
    uniform vec3 furnishGroundSky;
    uniform float furnishGroundActive, furnishGroundBackdropActive;
    uniform vec4 furnishGroundBounds;
   `+shader.fragmentShader.replace('#include <aomap_fragment>',`
     if(furnishGroundActive>0.0)reflectedLight.indirectDiffuse=furnishGroundSky*BRDF_Lambert(material.diffuseColor);
     #include <aomap_fragment>
    `).replace('#include <opaque_fragment>',`
     if(furnishGroundActive>0.0)outgoingLight=furnishOutdoorDisplay(outgoingLight);
     if(furnishGroundBackdropActive>0.0){
      vec2 point=furnishGroundPosition.xz;
      vec2 outside=max(vec2(0.0),max(furnishGroundBounds.xy-point,point-furnishGroundBounds.zw));
      float blend=smoothstep(4.0,13.0,length(outside));
      if(blend>0.0){
       vec3 ray=normalize(furnishGroundPosition-cameraPosition);
       outgoingLight=mix(outgoingLight,furnishOutdoorRadiance(ray),blend);
      }
     }
     #include <opaque_fragment>
    `);
  };
  groundMaterials.add(material);
  material.needsUpdate=true;
 }
 function woodGrain(material){
  if(!material.map)return;
  const {cabinetSurface,floorGrainAxis}=material.userData;
  if(floorGrainAxis)return floorGrainAxis;
  if(cabinetSurface==='walnut')return 'v';
  return root.FurnishProducts?.cabinetAppearance.veneer(cabinetSurface)?.grainAxis;
 }
 const sheerCurtain=(mesh,material)=>material.transparent&&
  (mesh.userData.coveringPart==='sheer-panel'||mesh.userData.coveringPart==='fabric-panel');
 const daylightPrograms=new WeakSet();
 const usesDaylightProgram=material=>daylightPrograms.has(material)||!!material.defines?.[daylightDefine];
 function setDaylightProgram(material,enabled){
  if(usesDaylightProgram(material)===enabled)return;
  if(enabled){
   daylightPrograms.add(material);
   if(material.onBeforeCompile.furnishRoomDaylight)(material.defines??={})[daylightDefine]=1;
  }else{
   daylightPrograms.delete(material);
   if(material.defines)delete material.defines[daylightDefine];
  }
  material.needsUpdate=true;
 }
 let activeMaterials=new Set();
 function replaceActiveMaterials(materials){
  for(const material of activeMaterials)if(!materials.has(material))setDaylightProgram(material,false);
  activeMaterials=materials;
 }
 function applyMaterials(groups,staging=false){
  const materials=new Set();
  for(const group of groups)group.traverse(o=>{
   if(!o.isMesh)return;
   // Floors and thin decorative receivers can receive contacts. Respect
   // production castShadow on rugs so they do not occlude themselves.
   const rugContact=!!(o.userData.floor||o.userData.doorway);
   const contact=rugContact||rugReceiver(o.userData);
   const receiver=!!o.geometry.attributes.furnishReceiverUv;
   const wall=receiver&&(wallReceiver(o.userData)||!!o.userData.beam);
   const fixedReceiverRoom=receiver&&fixedReceiverRoomGeometry.has(o.geometry);
   const ceiling=receiver&&ceilingReceiver(o.userData);
   const ceilingPart=o.userData.ceiling?.part;
   const ceilingBack=ceilingStructure.has(ceilingPart)||ceilingPart==='flat-edge'||ceilingPart==='flat-edge-back'||o.userData.furnishPartSource==='bath-heater:light-housing';
   const floorReceiver=receiver&&roomFloorReceiver(o.userData);
   const anchored=receiver&&!!o.geometry.attributes.furnishReceiverAnchor;
   const tabletopContact=tabletop.receives(o);
   const seatContact=seats.get(o);
   // A ceiling may be displayed as transparent while the daylight solve runs.
   // Bind the solid material so it is ready when the camera moves below it.
   for(const [slot,material] of [materialForMesh(o)].flat().entries()){
    if(!material?.isMeshStandardMaterial)continue;
    // Only the geometry group above the suspended board uses the exposed
    // cavity lighting. Painted faces on the same wall still use room light.
    const cutawayCeiling=ceilingBack||slot===o.userData.wallSubstrateMaterial;
    const sheer=sheerCurtain(o,material);
    if(material.transparent&&!sheer)continue;
    materials.add(material);
    setDaylightProgram(material,true);
    const floor=floorWindowProjection(o.userData,material);
    const previous=patched.get(material);
    if(previous){
     if(seatContact&&previous.seatContact!==seatContact){
      previous.seatContact=seatContact;material.needsUpdate=true;
     }
     if(contact&&!previous.contact||rugContact&&!previous.rugContact||receiver&&!previous.receiver||floor&&!previous.floor||tabletopContact&&!previous.tabletopContact||
        wall&&!previous.wall||fixedReceiverRoom&&!previous.fixedReceiverRoom||ceiling&&!previous.ceiling||cutawayCeiling&&!previous.cutawayCeiling||floorReceiver&&!previous.floorReceiver||anchored&&!previous.anchored){
      previous.contact||=contact;previous.rugContact||=rugContact;previous.receiver||=receiver;previous.floor||=floor;
      previous.wall||=wall;previous.ceiling||=ceiling;previous.floorReceiver||=floorReceiver;
      previous.fixedReceiverRoom||=fixedReceiverRoom;previous.cutawayCeiling||=cutawayCeiling;
      previous.anchored||=anchored;previous.tabletopContact||=tabletopContact;material.needsUpdate=true;
     }
     continue;
    }
    const state={contact,rugContact,receiver,floor,wall,fixedReceiverRoom,ceiling,cutawayCeiling,floorReceiver,anchored,tabletopContact,seatContact};
    const glossy=material.roughness<.75||!!material.roughnessMap||material.clearcoat>.03||!!material.clearcoatMap;
    const grainAxis=glossy?woodGrain(material):undefined;
    const woodCoat=!!(grainAxis&&material.userData.floorGrainAxis&&material.normalMap&&material.roughnessMap);
    const panel=o.userData.fotilePart;
    const roomReflection=glossy&&(o.userData.vanityBasin||panel==='sloped-glass'||panel==='fixed-lower-glass'||panel==='glass-panel'||
     !!material.envMap&&material.userData.cookwareFinish===true);
    const sheen=material.sheen>0;
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey(),beforeRender=material.onBeforeRender;
    material.defaultAttributeValues={...material.defaultAttributeValues,furnishReceiverUv:[0,0]};
    material.onBeforeRender=function(activeRenderer,...args){
     if(activeRenderer===renderer)setDaylightProgram(this,uniform.furnishIrradianceActive.value>0);
     beforeRender.call(this,activeRenderer,...args);
    };
    material.customProgramCacheKey=function(){
     if(!usesDaylightProgram(this))return key;
     return key+'|indoor-irradiance-v7|'+state.contact+'|'+glossy+
     (state.wall?'|daylight-wall-room-field':state.receiver?'|daylight-wall-window-v1':'')+(state.anchored?'|daylight-anchored-room-field':'')+
     (state.fixedReceiverRoom?'|daylight-fixed-receiver-room':'')+
     (state.ceiling?'|daylight-ceiling-room-field':'')+
     (state.cutawayCeiling?'|daylight-cutaway-ceiling':'')+
     (state.floorReceiver?'|daylight-floor-field-v2':'')+
     (state.tabletopContact?'|daylight-tabletop-contact':'')+(state.rugContact?'|daylight-rug-edge':'')+
     (state.seatContact?'|daylight-seat-contact':'')+
     (glossy?'|window-cloud-sky':'')+(glossy&&state.floor?'|window-floor-projection-v5':'')+(roomReflection?'|room-surface-reflection':'')+
     (grainAxis?'|wood-window-v1|'+grainAxis+'|'+woodCoat:'')+(sheen?'|fabric-sheen-v1':'')+(sheer?'|sheer-daylight-v3':'');
    };
    material.onBeforeCompile=function(shader,activeRenderer){
     compile.call(this,shader,activeRenderer);
     if(activeRenderer!==renderer)return;
     // r160 shares a material's uniform table across its cached programs.
     Object.assign(shader.uniforms,uniform);
     if(!usesDaylightProgram(this))return;
     if(sheer)shader.fragmentShader='#define FURNISH_VOILE_SCATTER '+voileScatter+'\n'+shader.fragmentShader;
     if(solar){
      Object.assign(shader.uniforms,solar.uniforms);
      if(sheer)shader.uniforms.furnishSolarReceiverPane=solar.receiverPane(this);
      shader.fragmentShader='#define FURNISH_SOLAR_TRANSMISSION\n'+shader.fragmentShader;
     }
     if(!shader.vertexShader.includes('varying vec3 furnishIrradiancePosition;')){
      shader.vertexShader='varying vec3 furnishIrradiancePosition;\n'+shader.vertexShader.replace('#include <project_vertex>',vertexCode);
      const depthGuard=state.floor?planarDepthGuard(shader.fragmentShader,renderer.capabilities.maxTextures??16):'';
      shader.fragmentShader=fragmentCode+(glossy?windowFragmentCode(grainAxis,state.floor,depthGuard):'')+
       shader.fragmentShader.replace('#include <opaque_fragment>',`
        // Apply the same shoulder before both direct ACES output and HDR
        // resolve. Leave the outdoor backdrop and overhead cutaway alone.
        if(furnishIrradianceActive>0.0){
         float peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
         float gain=(0.78+0.85/(1.0+max(peak,0.0)*6.0))/(1.0+0.44*max(peak-0.55,0.0));
         outgoingLight*=mix(vec3(0.94,1.0,1.12)*gain,vec3(1.0),furnishCutawayWeight);
        }
        #include <opaque_fragment>
       `).replace('#include <aomap_fragment>',indirectCode(glossy,state.contact,grainAxis,woodCoat,sheen,sheer,roomReflection));
     }
     // Room finishes may wrap an already patched base material after an
     // edit or undo. Add the surface term even when that base supplied GI.
     if(state.receiver&&!shader.vertexShader.includes(receiverVarying)){
      shader.vertexShader='attribute vec2 furnishReceiverUv;\n'+receiverVarying+shader.vertexShader.replace('#include <project_vertex>',
       '#include <project_vertex>\n'+receiverUvAssignment);
      shader.fragmentShader=receiverVarying+receiverUniforms+shader.fragmentShader.replace(indirectDiffuse,receiverDiffuse);
     }
     const volumeAnchor='vec3 furnishIrradianceFace(';
     if((state.wall||state.ceiling||state.anchored)&&!shader.fragmentShader.includes('vec4 furnishReceiverInRoom(')){
      shader.fragmentShader=shader.fragmentShader.replace(volumeAnchor,roomReceiverField+volumeAnchor);
     }
     if((state.wall||state.ceiling||state.floorReceiver)&&!shader.fragmentShader.includes('vec3 furnishReceiverFixtureFace(')){
      shader.fragmentShader=shader.fragmentShader.replace(volumeAnchor,roomFixtureField+volumeAnchor);
     }
     if((state.wall||state.ceiling)&&!shader.fragmentShader.includes('vec4 localDay=furnishReceiverInRoom(furnishReceiverAtlasUv,surfaceRoom);')){
      shader.fragmentShader=shader.fragmentShader.replace(receiverCorrection,absoluteReceiverCorrection(state.wall,state.ceiling));
     }
     if(state.floorReceiver&&!shader.fragmentShader.includes('vec2 floorUv=')){
      shader.fragmentShader=shader.fragmentShader
       .replace(`if(${useReceiver}){`,floorReceiverDaylight+`if(${useReceiver}){`)
       .replace(receiverUniforms,receiverUniforms+floorSeamDaylight)
       .replace(indirectDiffuse,`if(${useReceiver}&&furnishReceiverAtlasUv.y>1.0){
        vec4 localDay=furnishFloorSeamDaylight(furnishIrradiancePosition);
        ${blendReceiverDaylight}
       }
       ${indirectDiffuse}`);
     }
     const bakedPosition='varying vec3 furnishReceiverBakedPosition;\n';
     if(state.anchored&&!shader.vertexShader.includes(bakedPosition)){
      material.defaultAttributeValues.furnishReceiverAnchor=[1e6,1e6,1e6];
      shader.vertexShader='attribute vec3 furnishReceiverAnchor;\n'+bakedPosition+shader.vertexShader.replace(
       receiverUvAssignment,receiverUvAssignment+'\nfurnishReceiverBakedPosition=furnishReceiverAnchor;');
      shader.fragmentShader=bakedPosition+shader.fragmentShader.replace(receiverCorrection,anchoredReceiverCorrection);
     }
     if(state.fixedReceiverRoom&&!shader.vertexShader.includes('varying float furnishFixedReceiverRoom;')){
      const varying='varying float furnishFixedReceiverRoom;\n';
      shader.vertexShader=varying+shader.vertexShader.replace(receiverUvAssignment,
       'furnishReceiverAtlasUv=vec2(fract(furnishReceiverUv.x),furnishReceiverUv.y);\nfurnishFixedReceiverRoom=floor(furnishReceiverUv.x);');
      const roomLookup='float room=floor(furnishRoomCell.r*255.0+0.5)-1.0;';
      shader.fragmentShader=varying+shader.fragmentShader.replace(roomLookup+'\n   float surfaceRoom=room;',roomLookup+`
       float fixedCode=floor(furnishFixedReceiverRoom+0.5);
       if(furnishReceiverAtlasActive>0.0&&fixedCode!=0.0)room=abs(fixedCode)-1.0;
       float surfaceRoom=fixedCode<0.0?0.0:room;`);
     }
     if(state.rugContact&&!shader.fragmentShader.includes('float furnishRugContact(')){
      shader.fragmentShader=rugContactShader+shader.fragmentShader.replace('#include <aomap_fragment>',`
       if(furnishIrradianceActive>0.0&&dot(geometryNormal,viewMatrix[1].xyz)>0.82){
        reflectedLight.indirectDiffuse*=1.0-furnishRugContact(furnishIrradiancePosition);
       }
       #include <aomap_fragment>
      `);
     }
     if(state.tabletopContact&&!shader.fragmentShader.includes('float furnishTableContact(')){
      shader.fragmentShader=tabletopContactShader+shader.fragmentShader.replace('#include <aomap_fragment>',`
       if(furnishIrradianceActive>0.0&&dot(geometryNormal,viewMatrix[1].xyz)>0.82){
        float occlusion=furnishTableContact(furnishIrradiancePosition);
        reflectedLight.indirectDiffuse*=1.0-0.48*occlusion;
        reflectedLight.indirectSpecular*=1.0-0.36*occlusion;
        #ifdef USE_CLEARCOAT
         clearcoatSpecularIndirect*=1.0-0.36*occlusion;
        #endif
       }
       #include <aomap_fragment>
      `);
     }
     if(state.seatContact&&!shader.vertexShader.includes('varying vec3 furnishSeatPosition;')){
      const varying='varying vec3 furnishSeatPosition;\n';
      shader.uniforms.furnishSeatContact=state.seatContact.mask;
      shader.uniforms.furnishSeatBounds=state.seatContact.bounds;
      shader.uniforms.furnishSeatActive=state.seatContact.active;
      shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',
       'furnishSeatPosition=vec3(position.xz,normal.y);\n#include <project_vertex>');
      shader.fragmentShader=varying+`uniform sampler2D furnishSeatContact;
       uniform vec4 furnishSeatBounds;
       uniform float furnishSeatActive;
      `+shader.fragmentShader.replace('#include <aomap_fragment>',`
       if(furnishSeatActive>0.0&&furnishSeatPosition.z>0.75){
        vec2 seatUv=(furnishSeatPosition.xy-furnishSeatBounds.xy)*furnishSeatBounds.zw;
        reflectedLight.indirectDiffuse*=1.0-texture2D(furnishSeatContact,seatUv).r;
       }
       #include <aomap_fragment>
      `);
     }
     if(state.cutawayCeiling)shader.fragmentShader='#define FURNISH_CUTAWAY_CEILING\n'+shader.fragmentShader;
     else if(state.wall)shader.fragmentShader='#define FURNISH_CUTAWAY_WALL\n'+shader.fragmentShader;
    };
    if(compile.furnishRoomDaylight)material.onBeforeCompile.furnishRoomDaylight=true;
    patched.set(material,state);
    material.needsUpdate=true;
   }
  });
  if(!staging)replaceActiveMaterials(materials);
  return materials;
 }
 const stagedPrograms=new WeakSet();
 function shaderView(){
  compileCamera.updateWorldMatrix(true,false);
  return compileCamera.matrixWorld.elements.join(',')+'|'+compileCamera.projectionMatrix.elements.join(',');
 }
 function warmMaterialShaders(job,fixtureBounce){
  if(texture||!compileScene||!compileCamera||!withCompileLights||!renderer.extensions.has('KHR_parallel_shader_compile'))return;
  clearTimeout(shaderTimer);
  const staged=new T.Group(),meshes=[];
  job.shaderView=shaderView();
  const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(compileCamera.projectionMatrix,compileCamera.matrixWorldInverse));
  // compile() visits this list without drawing or moving the production meshes.
  compileScene.traverseVisible(o=>{
   if(o.isMesh&&o.layers.test(compileCamera.layers)&&(!o.frustumCulled||frustum.intersectsObject(o)))meshes.push(o);
  });
  staged.traverse=visit=>meshes.forEach(visit);
  const materials=applyMaterials(job.groups,true);
  const existingPrograms=new Set(renderer.info.programs);
  try{
   withCompileLights(fixtureBounce,()=>{
    const hdr=linearDisplay?.();
    if(!hdr)renderer.compile(staged,compileCamera,compileScene);
    // With transmissive glass, r160 also shades the opaque scene in linear
    // color into a separate target. Queue those program variants as well.
    if(!hdr&&!meshes.some(mesh=>[mesh.material].flat().some(m=>m?.visible&&m.transmission>0)))return;
    const target=new T.WebGLRenderTarget(1,1),previous=renderer.getRenderTarget();
    const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    try{
     renderer.setRenderTarget(target);
     renderer.compile(staged,compileCamera,compileScene);
    }finally{
     renderer.setRenderTarget(previous,face,level);
     target.dispose();
    }
   });
   job.shaderFixtureBounce=fixtureBounce;
   // r160 may build multiple programs for each material. Keep ones that
   // have not initialized their uniforms, including cached unvisited sides.
   job.programs=renderer.info.programs.filter(program=>{
    if(!existingPrograms.has(program))stagedPrograms.add(program);
    return stagedPrograms.has(program);
   });
  }catch{
   // Rendering still works if the optional precompile is unavailable.
  }finally{
   for(const material of materials)setDaylightProgram(material,false);
  }
  if(job.programs?.length)shaderTimer=setTimeout(()=>prepareNextProgram(job),0);
 }
 function prepareNextProgram(job){
  if(next!==job)return;
  if(interacting?.()){
   shaderTimer=setTimeout(()=>prepareNextProgram(job),20);
   return;
  }
  const pending=job.programs;
  if(renderer.getContext().isContextLost?.())pending.length=0;
  let prepared=0;
  const until=performance.now()+4;
  for(let i=0;i<pending.length;){
   const program=pending[i];
   if(program.program&&!program.isReady()){i++;continue;}
   pending.splice(i,1);
   if(program.program){
    // On some drivers completion still leaves work in the first uniform
    // lookup. Give the viewport a turn between slow program initializations.
    try{program.getUniforms();}catch{
     // If the optional initialization fails, let the renderer use its normal diagnostics.
     pending.length=0;
     break;
    }
   }
   stagedPrograms.delete(program);
   prepared++;
   if(performance.now()>=until)break;
  }
  if(pending.length)shaderTimer=setTimeout(()=>prepareNextProgram(job),prepared?0:20);
  else if(job.field)finishPreparedJob(job);
 }
 function finishPreparedJob(job){
  if(next!==job)return;
  if(!texture&&interacting?.()){
   shaderTimer=setTimeout(()=>finishPreparedJob(job),20);
   return;
  }
  if(!texture&&job.shaderView&&job.shaderView!==shaderView()){
   warmMaterialShaders(job,!!job.field.fixtureVolume);
   if(job.programs?.length)return;
  }
  const {field,ms}=job;
  job.field=job.programs=null;
  install(field,job,ms);
 }
 function clearFixtureTexture(){
  uniform.furnishFixtureIrradianceActive.value=0;
  uniform.furnishFixtureIrradiance.value=null;
  fixtureTexture?.dispose();fixtureTexture=fixtureKey=null;
 }
 function clearTextures(){
  readyDaylightKey=null;
  uniform.furnishIrradianceActive.value=0;
  uniform.furnishReceiverAtlasActive.value=0;
  uniform.furnishReceiverAtlas.value=null;
  uniform.furnishFloorSeamCount.value=0;
  receiverAtlas?.dispose();receiverAtlas=receiverKey=null;
  clearFixtureTexture();
  texture?.dispose();windowTexture?.dispose();texture=windowTexture=null;
  roomContact?.texture.dispose();roomContact=null;
  uniform.furnishIrradiance.value=uniform.furnishIrradianceRooms.value=null;
  uniform.furnishWindowVisibility.value=null;
  reflection.hide();windowLayout=null;
  uniform.furnishFloorWindowFrames.value?.dispose();uniform.furnishFloorWindowFrames.value=null;
  uniform.furnishGlossyWindowCount.value=0;
 }
 function volumeTexture(data,field){
  const map=new T.Data3DTexture(data,field.width,field.depth,field.height);
  map.format=T.RGBAFormat;
  map.type=T.HalfFloatType;
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
 }
 function installWindowField(field,light){
  if(!field.windowVolume)return;
  const windowHeight=field.windowHeight??field.height;
  windowTexture=new T.Data3DTexture(field.windowVolume,field.windowWidth,field.depth,windowHeight);
  windowTexture.format=T.RGBAFormat;
  windowTexture.minFilter=windowTexture.magFilter=T.LinearFilter;
  windowTexture.needsUpdate=true;
  uniform.furnishWindowVisibility.value=windowTexture;
  uniform.furnishWindowVisibilitySize.value.set(field.windowWidth,field.depth,windowHeight);
  uniform.furnishGlossyWindowCount.value=field.windows.length;
  const landscape=root.FurnishWindowLandscape,reflection=landscape?.floorReflection;
  if(reflection&&!floorReflectionPixels){
   const data=Uint8Array.from(atob(reflection.rgb16),character=>character.charCodeAt(0));
   const half=new DataView(data.buffer),count=reflection.width*reflection.height;
   floorReflectionPixels=new Float32Array(count*4);
   for(let i=0;i<count;i++)for(let channel=0;channel<3;channel++){
    floorReflectionPixels[4*i+channel]=T.DataUtils.fromHalfFloat(half.getUint16(6*i+2*channel,true));
   }
   floorPhotoSky=floorPhotoSkyMean(floorReflectionPixels,reflection.width,reflection.height);
   if(reflection.width%2===0&&reflection.height%2===0)filteredFloorPixels=filterFloorReflection(floorReflectionPixels,reflection.width,reflection.height);
  }
  const photoRows=reflection?.height??0,frameWidth=reflection?.width??field.windows.length;
  const frameHeight=3+photoRows+(filteredFloorPixels?photoRows/2:0);
  const sun=new T.Vector3().fromArray(light.direction).normalize(),sky=light.skyIrradiance??horizontalSkyIrradiance(light);
  const ground=groundRadiance(sky,light.sunColor.map(value=>value*light.sun*Math.max(0,sun.y)));
  const reflectionScale=light.skyAzimuth?.glossyScale??1;
  uniform.furnishWindowSkyScale.value=reflectionScale;
  // The first rows contain the opening, mullions and sky calibration. The
  // lower rows carry HDR radiance without consuming another texture unit.
  const frames=new Float32Array(frameWidth*frameHeight*4);
  if(reflection){
   const gain=light.skyAzimuth?.glossy??[1,0,0,0,0,0];
   const groundGain=hdrRadianceGain(ground);
   // Match the photographed sky to the diffuse sky used by the room.
   // Direct sun still illuminates the ground and the scenery at the horizon.
   const skyGain=floorPhotoSky>0?floorSkyMean(light,sun)/floorPhotoSky:groundGain;
   frames.set([gain[0],gain[1],gain[2],gain[3],gain[4],gain[5],landscape.horizonOffset,reflectionScale],4*(frameWidth-2));
   writeFloorPhoto(frames,frameWidth*3*4,floorReflectionPixels,frameWidth,photoRows,groundGain,skyGain);
   if(filteredFloorPixels)writeFloorPhoto(frames,frameWidth*(3+photoRows)*4,filteredFloorPixels,frameWidth/2,photoRows,groundGain,skyGain);
  }
  for(const [i,{axis,plane,u,U,v,V,frame}] of field.windows.entries()){
   const side=(u+U)/2,y=(v+V)/2;
   uniform.furnishGlossyWindows.value[i].set(axis===0?plane:side,y,axis===0?side:plane,axis===0?1:0);
   uniform.furnishGlossyWindowHalfSize.value[i].set((U-u)/2,(V-v)/2);
   if(frame){
    frames.set(frame.edges,4*i);
    for(const [j,[lo,hi]] of frame.mullions.entries()){
     frames[4*(i+frameWidth)+j]=lo;
     frames[4*(i+2*frameWidth)+j]=hi;
    }
   }
  }
  const frameTexture=new T.DataTexture(frames,frameWidth,frameHeight,T.RGBAFormat,T.FloatType);
  frameTexture.needsUpdate=true;
  uniform.furnishFloorWindowFrames.value=frameTexture;
  uniform.furnishFloorPhotoRows.value=photoRows;
  uniform.furnishWindowSun.value.copy(sun);
  uniform.furnishWindowSky.value.set(...light.world.map(value=>value*reflectionScale),light.sky);
  uniform.furnishWindowDiffuse.value.fromArray(light.sunColor).multiplyScalar((light.diffuseSky??0)*reflectionScale);
  uniform.furnishWindowCloud.value.fromArray(light.cloudWorld??[0,0,0]).multiplyScalar(reflectionScale);
  uniform.furnishWindowGround.value.fromArray(ground).multiplyScalar(reflectionScale);
 }
 function installFixtureTexture(field,job){
  if(field.fixtureVolume){
   fixtureTexture=volumeTexture(field.fixtureVolume,field);
   fixtureKey=job.fixtureKey;
   uniform.furnishFixtureIrradiance.value=fixtureTexture;
   uniform.furnishFixtureIrradianceActive.value=1;
  }
 }
 function install(field,job,ms){
  if(field.fixturesOnly){
   clearFixtureTexture();
   installFixtureTexture(field,job);
   applyMaterials(job.groups);
   reflection.invalidateLighting();
   const daylight=job.daylightStatus,fixtureBytes=field.fixtureVolume.byteLength;
   status={...daylight,generation:job.id,ms,millisecondsToReady:performance.now()-job.started,
    bytes:daylight.bytes-daylight.fixtureBytes+fixtureBytes,fixtureBytes,fixtureOrders:field.fixtureOrders,reusedDaylight:true,reusedTransport:true};
   job.daylightStatus=null;
   onChange();invalidate();
   return;
  }
  clearTextures();
  readyDaylightKey=job.daylightKey;
  texture=volumeTexture(field.volume,field);
  installFixtureTexture(field,job);
  roomContact=roomContactTexture(T,field,footprints);
  uniform.furnishIrradiance.value=texture;
  uniform.furnishIrradianceRooms.value=roomContact.texture;
  const [x,z,X,Z]=field.bounds;
  groundBounds.value.set(x,z,X,Z);
  uniform.furnishIrradianceBounds.value.set(x,z,1/(X-x),1/(Z-z));
  uniform.furnishIrradianceOrigin.value.fromArray(field.origin);
  uniform.furnishIrradianceStep.value.fromArray(field.step);
  uniform.furnishIrradianceGrid.value.set(field.nx,field.ny,field.nz);
  uniform.furnishIrradianceSize.value.set(field.width,field.depth,field.height);
  if(field.receiverField){
   const {data,width,height,seams=[]}=field.receiverField;
   receiverAtlas=new T.DataTexture(data,width,height,T.RGBAFormat,T.HalfFloatType);
   receiverAtlas.minFilter=receiverAtlas.magFilter=T.LinearFilter;
   receiverAtlas.needsUpdate=true;
   receiverKey=job.geometryKey;
   uniform.furnishReceiverAtlas.value=receiverAtlas;
   uniform.furnishReceiverAtlasActive.value=1;
   uniform.furnishFloorSeamCount.value=seams.length;
   for(const [i,{origin,direction,plane,length,x,y}] of seams.entries()){
    uniform.furnishFloorSeams.value[i].set(...origin,plane,length);
    uniform.furnishFloorSeamAtlas.value[i].set(...direction,x+.5,y+.5);
   }
  }
  installWindowField(field,job.light);
  if(field.windowVolume)windowLayout=job.reflectionLayout;
  applyMaterials(job.groups);
  uniform.furnishIrradianceActive.value=1;
  reflection.invalidateLighting();
  const fixtureBytes=field.fixtureVolume?.byteLength??0,windowBytes=field.windowVolume?.byteLength??0,receiverBytes=field.receiverField?.data.byteLength??0;
  const frameBytes=uniform.furnishFloorWindowFrames.value?.image.data.byteLength??0;
  status={state:'ready',generation:job.id,ms,samples:field.samples,apertures:field.apertures,bytes:field.volume.byteLength+field.mask.byteLength+fixtureBytes+windowBytes+frameBytes+receiverBytes,fixtureBytes,windowBytes,frameBytes,contactBytes:0,receiverBytes,receiverSamples:field.receiverField?.gathered??0,transportBytes:field.transportBytes,reusedTransport:field.reusedTransport,triangles:job.triangles,millisecondsToReady:performance.now()-job.started,worker:!local,dayOrders:field.dayOrders,fixtureOrders:field.fixtureOrders};
  onChange();invalidate();
 }
 function receive({id,field,ms,error}){
  const job=flight;
  if(!job||job.id!==id)return;
  flight=null;
  if(next?.id===id){
   if(field){
    if(job.shaderFixtureBounce!==!!field.fixtureVolume)warmMaterialShaders(job,!!field.fixtureVolume);
    job.field=field;job.ms=ms;
    if(!job.programs?.length)finishPreparedJob(job);
   }
   else{
    if(job.daylightStatus){
     // The full solve can still recover if the optional fixture update fails.
     job.daylightStatus=null;
     enqueue();
     return;
    }
    clearTimeout(shaderTimer);
    job.programs=null;
    replaceActiveMaterials(new Set());
    reflection.reset();clearTextures();status={state:'unavailable',...(error?{error}:{})};
    onChange();invalidate();
   }
  }else if(next)enqueue();
 }
 function runLocal(data){
  const started=performance.now();
  try{
   if(data.geometry)localScene=core.prepare(data.geometry);
   const bake=core.bake(localScene,data.light,{fixturesOnly:data.fixturesOnly});
   function batch(){
    if(flight?.id!==data.id)return;
    try{
     const until=performance.now()+5;
     let result=bake.next();
     while(!result.done&&performance.now()<until)result=bake.next();
     if(result.done)receive({id:data.id,field:result.value,ms:performance.now()-started});
     else setTimeout(batch,0);
    }catch(error){receive({id:data.id,error:error.message});}
   }
   batch();
  }catch(error){receive({id:data.id,error:error.message});}
 }
 function useWorker(){
  if(local||worker)return;
  if(location.protocol==='file:'||typeof Worker!=='function'){local=true;return;}
  try{
   const activeWorker=new Worker(workerUrl);
   worker=activeWorker;
   activeWorker.onmessage=e=>{if(worker===activeWorker)receive(e.data);};
   activeWorker.onerror=()=>{
    if(worker!==activeWorker)return;
    const failed=flight;activeWorker.terminate();worker=null;local=true;geometryKey=null;flight=null;
    if(failed&&next)enqueue();
   };
  }catch{local=true;}
 }
 function enqueue(){
  clearTimeout(timer);
  if(!next||flight)return;
  timer=setTimeout(()=>{
   if(!next||flight)return;
   const job=next;
   try{
    const geometry=geometryKey!==job.geometryKey?job.readGeometry(maxTextureSize):undefined;
    if(geometry===null){status={state:'unavailable'};return;}
    if(geometry){
     geometryKey=job.geometryKey;job.triangles=geometry.geometry.length/core.stride;
     geometryLayout=geometry.reflectionLayout;
     reflection.capture(geometry,geometryKey);
     if(windowTexture&&windowLayout===geometryLayout)invalidate();
    }
    job.reflectionLayout=geometryLayout;
    useWorker();
    const data={id:job.id,geometry,light:job.light,fixturesOnly:!!job.daylightStatus&&!geometry};
    flight=job;
    if(!local)worker.postMessage(data,geometry?[geometry.geometry.buffer]:[]);
    warmMaterialShaders(job,!!(job.light.fixtures?.rects?.length||job.light.fixtures?.spots?.length));
    if(local)runLocal(data);
   }catch(error){
    flight=job;receive({id:job.id,error:error.message});
   }
  },90);
 }
 function request(job){
  if(!maxTextureSize||next?.key===job.key)return;
  clearTimeout(shaderTimer);
  const sameDaylight=texture&&status.state==='ready'&&job.daylightKey&&job.daylightKey===readyDaylightKey;
  // Fixture light is stored separately. With the same daylight and geometry,
  // turning it off only removes that layer; the existing window light stays valid.
  if(fixtureTexture&&sameDaylight&&!job.fixtureKey){
   next={...job,id:++sequence,started:performance.now()};
   clearFixtureTexture();
   reflection.invalidateLighting();
   status={...status,generation:next.id,ms:0,millisecondsToReady:performance.now()-next.started,
    bytes:status.bytes-status.fixtureBytes,fixtureBytes:0,fixtureOrders:0,reusedDaylight:true};
   onChange();invalidate();
   return;
  }
  if(job.geometryKey!==next?.geometryKey){
   reflection.hide();
   prepareReceiverGeometry(T,job.groups);
   rugs.scan(job.groups.at(-1));
   tabletop.scan(job.groups.at(-1));
   seats.scan(job.groups.at(-1));
  }
  const fixtureActive=fixtureTexture&&fixtureKey===job.fixtureKey?1:0;
  if(uniform.furnishFixtureIrradianceActive.value!==fixtureActive)reflection.invalidateLighting();
  uniform.furnishFixtureIrradianceActive.value=fixtureActive;
  uniform.furnishReceiverAtlasActive.value=receiverAtlas&&receiverKey===job.geometryKey?1:0;
  const daylightStatus=sameDaylight&&job.fixtureKey&&!fixtureTexture?status:null;
  next={...job,id:++sequence,started:performance.now(),daylightStatus};
  status={state:'preparing'};
  horizonBackdrop.prepare();
  if(texture)applyMaterials(job.groups);
  enqueue();
 }
 function reset(){
  if(!next&&!texture&&!flight)return;
  const wasActive=!!texture;
  if(wasActive)replaceActiveMaterials(new Set());
  clearTimeout(timer);clearTimeout(shaderTimer);next=flight=null;geometryKey=geometryLayout=localScene=null;
  worker?.terminate();worker=null;
  horizonBackdrop.dispose();
  floorReflectionPixels=filteredFloorPixels=null;
  rugs.scan(null);
  tabletop.scan(null);
  seats.scan(null);
  reflection.reset();
  clearTextures();status={state:maxTextureSize?'off':'unsupported'};
  if(wasActive)onChange();
 }
 return {request,reset,background,exteriorGround,updateSolar:(sun,walls,furniture,revision)=>solar?.update(sun,walls,furniture,revision),
  refreshMaterials:groups=>{if(texture)applyMaterials(groups);},
  lightCapabilities:()=>{
   const caps=renderer.capabilities;
   const solarUniforms=solar?root.FurnishRasterShadows.solarPaneUniforms:0;
   return {...caps,maxFragmentUniforms:caps.maxFragmentUniforms-solarUniforms-(2*maxRugContacts+4)};
  },
  setCutawayView:(weight,roofHeight)=>{
   uniform.furnishCutawayWeight.value=weight;
   uniform.furnishCutawayRoofHeight.value=roofHeight;
  },
  setDisplayHDR:active=>{horizonBackdrop.uniforms.furnishOutdoorDisplayHDR.value=active?1:0;},updateContacts:group=>{
  roomContact?.update(group);
  if(texture){rugs.update(group);tabletop.update(group);}
 },updateReflection:(moving,camera)=>{
  if(windowTexture&&windowLayout===geometryLayout)reflection.update(next?.geometryKey,moving,camera);
  else reflection.hide();
 },
  active:()=>uniform.furnishIrradianceActive.value>0,fixturesActive:()=>uniform.furnishFixtureIrradianceActive.value>0,
  status:()=>({...status,reflection:reflection.status(),solar:solar?.status()})};
}
root.FurnishIndoorDaylight={create,snapshot};
})(globalThis);
