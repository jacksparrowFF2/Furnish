/* Match each soft-shadow depth comparison to the receiver plane at that texel. */
(function(root){
'use strict';
const installed=new WeakSet();
const solarRadiusTag=16,solarAngularRadius=.27*Math.PI/180;
const solarPaneLimit=24;
const solarPaneTiles=8;
const solarPaneUniforms=4*solarPaneLimit+Math.ceil(solarPaneLimit/4)+solarPaneTiles**2/4+2;
const solarTransmissionShader=`
 #ifdef FURNISH_SOLAR_TRANSMISSION
 uniform float furnishSolarPaneGap;
 uniform ivec4 furnishSolarPaneTiles[${solarPaneTiles**2/4}];
 uniform vec4 furnishSolarPaneBounds[${solarPaneLimit}];
 uniform vec4 furnishSolarPaneRows[${3*solarPaneLimit}];
 uniform vec4 furnishSolarPaneTransmission[${Math.ceil(solarPaneLimit/4)}];
 #ifdef FURNISH_VOILE_SCATTER
 uniform int furnishSolarReceiverPane;
 #endif
 int furnishSolarPaneMask(vec2 uv){
  ivec2 tile=ivec2(clamp(floor(uv*${solarPaneTiles}.0),0.0,${solarPaneTiles-1}.0));
  int index=tile.x+tile.y*${solarPaneTiles};
  return furnishSolarPaneTiles[index/4][index%4];
 }
 float furnishSolarPath(vec3 receiver,vec2 slope,int candidates){
  float limit=receiver.z-furnishSolarPaneGap;
  vec2 atSun=receiver.xy+slope*receiver.z;
  vec2 lo=min(atSun,receiver.xy),hi=max(atSun,receiver.xy);
  vec4 origin=vec4(atSun,0.0,1.0),direction=vec4(-slope,1.0,0.0);
  float transmission=1.0;
  while(candidates!=0){
   // Locate the first occupied bit. GLSL ES 3.00 has bitwise shifts,
   // but findLSB is not available in all WebGL 2 implementations.
   int bits=candidates,i=0;
   if((bits&65535)==0){bits>>=16;i+=16;}
   if((bits&255)==0){bits>>=8;i+=8;}
   if((bits&15)==0){bits>>=4;i+=4;}
   if((bits&3)==0){bits>>=2;i+=2;}
   if((bits&1)==0)i++;
   candidates&=candidates-1;
   #ifdef FURNISH_VOILE_SCATTER
    if(i==furnishSolarReceiverPane)continue;
   #endif
   vec4 bounds=furnishSolarPaneBounds[i];
   if(any(lessThan(hi,bounds.xy))||any(greaterThan(lo,bounds.zw)))continue;
   float entry=-1e8,exit=1e8;
   for(int axis=0;axis<3;axis++){
    vec4 row=furnishSolarPaneRows[3*i+axis];
    float start=dot(row,origin),delta=dot(row,direction);
    if(abs(delta)<1e-7){
     if(abs(start)>0.5){entry=1.0;exit=0.0;break;}
    }else{
     float a=(-0.5-start)/delta,b=(0.5-start)/delta;
     entry=max(entry,min(a,b));exit=min(exit,max(a,b));
    }
   }
   if(entry>=exit||exit<=0.0||entry>=limit)continue;
   float pane=furnishSolarPaneTransmission[i/4][i%4];
   if(entry>0.0)transmission*=pane;
   if(exit<limit)transmission*=pane;
  }
  return transmission;
 }
 #else
 int furnishSolarPaneMask(vec2 uv){return 0;}
 float furnishSolarPath(vec3 receiver,vec2 slope,int candidates){return 1.0;}
 #endif
`;
function solarRadius(camera){
 // PCF uses a separate negative range for indoor area fixtures. Encode the solar
 // disc scale in orthographic shadow coordinates without another light uniform.
 return -solarRadiusTag-Math.tan(solarAngularRadius)*(camera.far-camera.near)/(camera.right-camera.left);
}
const solarDisk=Array.from({length:12},(_,i)=>{
 const angle=i*2.399963229728653,radius=Math.sqrt((i+.5)/12);
 return `vec2(${(radius*Math.cos(angle)).toFixed(5)},${(radius*Math.sin(angle)).toFixed(5)})`;
}).join(',');
function install(T){
 const chunks=T.ShaderChunk;
 if(!chunks)return false;
 if(installed.has(chunks))return true;
 const source=chunks.shadowmap_pars_fragment;
 const lighting=chunks.lights_fragment_begin;
 if(typeof source!=='string'||typeof lighting!=='string')return false;
 const start=source.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
 const end=source.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )',start);
 const signature='vec4 shadowCoord ) {';
 const following='vec2 cubeToUV(';
 const directional=withPlaneSlope(lighting,'directional','vDirectionalShadowCoord[ i ]');
 const withSpot=directional&&withPlaneSlope(directional,'spot','vSpotLightCoord[ i ]','furnishShadowAt');
 if(start<0||end<0||!source.includes(signature)||!source.includes(following)||
    !withSpot)return false;
 const soft=source.slice(start,end)
  .replace(/texture2DCompare\( shadowMap, (.*?), shadowCoord.z \)/g,
   'furnishPlaneCompare( shadowMap, $1, shadowMapSize, shadowCoord.xyz, receiverSlope )')
  .replace('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;',`
   float solarDisc=0.0,solarPenumbra=0.0;
   #if __VERSION__ >= 300
   if(shadowRadius < -${solarRadiusTag}.0){
    solarDisc=-shadowRadius-${solarRadiusTag}.0;
    solarPenumbra=furnishSolarPenumbra(shadowMap,shadowMapSize,shadowCoord.xyz,receiverSlope,solarDisc,shadowBias);
    if(solarPenumbra<-1.5)return 0.0;
   }
   #endif
   if(solarDisc==0.0&&shadowRadius < -1.0){
    return furnishWideShadow(shadowMap,shadowMapSize,shadowCoord.xyz,receiverSlope,-shadowRadius);
   }
   if(solarDisc==0.0||(solarPenumbra>=0.0&&solarPenumbra<=1.5)){
   vec2 texelSize = vec2( 1.0 ) / shadowMapSize;`)
  .replace(') * ( 1.0 / 9.0 );',`) * ( 1.0 / 9.0 );
   }
   #if __VERSION__ >= 300
    if(solarDisc>0.0&&shadow>0.0)
     shadow*=furnishFilterSun(shadowMap,shadowMapSize,shadowCoord.xyz,receiverSlope,solarPenumbra,solarDisc);
   #endif`);
 chunks.shadowmap_pars_fragment=(source.slice(0,start)+soft+source.slice(end))
  .replace('float getShadow(',`
 #ifdef SHADOWMAP_TYPE_PCF_SOFT
  vec2 furnishShadowSlope(vec4 coord){
   vec3 projected=coord.xyz/coord.w;
   vec4 x=dFdx(coord),y=dFdy(coord);
   // Differentiate the homogeneous coordinate before projection to avoid
   // subtracting nearly equal depths in a perspective light's far field.
   vec3 dx=x.xyz-projected*x.w,dy=y.xyz-projected*y.w;
   float determinant=dx.x*dy.y-dx.y*dy.x;
   // A plane seen edge-on in the shadow map has no stable depth gradient.
   if(abs(determinant)<=max(1e-20,1e-5*length(dx.xy)*length(dy.xy)))return vec2(0.0);
   return vec2(dy.y*dx.z-dx.y*dy.z,dx.x*dy.z-dy.x*dx.z)/determinant;
  }
  float furnishTexelCompare(sampler2D depths,vec2 texel,vec2 size,vec3 receiver,vec2 slope){
   texel=clamp(texel,vec2(0.0),size-1.0);
   vec2 center=(texel+0.5)/size;
   return texture2DCompare(depths,center,receiver.z+dot(slope,center-receiver.xy));
  }
  float furnishPlaneCompare(sampler2D depths,vec2 uv,vec2 size,vec3 receiver,vec2 slope){
   return furnishTexelCompare(depths,floor(uv*size),size,receiver,slope);
  }
  #if __VERSION__ >= 300
  ${solarTransmissionShader}
  // Blocker search and distance-dependent filter for an orthographic solar disc.
  float furnishSolarPenumbra(sampler2D depths,vec2 size,vec3 receiver,vec2 slope,float disc,float bias){
   float scale=disc*size.x;
   float search=clamp(scale*min(receiver.z,0.14),2.0,8.0);
   vec2 at=receiver.xy*size;
   float blockers=0.0,gapSum=0.0;
   vec2 rawRange=vec2(1.0,0.0);
   float taps[9];
   for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 texel=clamp(floor(at+vec2(float(x),float(y))*(0.7071*search)),vec2(0.0),size-1.0);
    vec2 uv=(texel+0.5)/size;
    float depth=unpackRGBAToDepth(texture2D(depths,uv));
    taps[(y+1)*3+x+1]=depth;
    float rawGap=receiver.z-depth;
    rawRange=vec2(min(rawRange.x,rawGap),max(rawRange.y,rawGap));
    float planeGap=receiver.z+dot(slope,uv-receiver.xy)-depth;
    if(planeGap>0.0){blockers+=1.0;gapSum+=planeGap;}
   }
   // All taps can agree on a separate blocker even for a wide penumbra.
   // When the closest gap is much larger than the depth variation across
   // the footprint, do not extrapolate a grazing receiver above the blocker.
   // Keep the plane comparison at depth steps and near a surface's own depth.
   float texelDepth=${Math.tan(solarAngularRadius).toFixed(9)}/scale;
   float depthVariation=rawRange.y-rawRange.x;
   if(rawRange.x>0.5*texelDepth&&(scale*rawRange.y<0.5||rawRange.x>2.0*depthVariation))return -2.0;
   if(blockers==0.0)return -1.0;
   if(blockers==9.0)return -2.0;
   // At a junction, the search can sample one nearby occluder all the way
   // across its footprint. Fit that plane in light space rather than
   // extrapolating the perpendicular receiver above part of the occluder.
   vec2 lo=clamp(floor(at-0.7071*search),vec2(0.0),size-1.0);
   vec2 hi=clamp(floor(at+0.7071*search),vec2(0.0),size-1.0);
   vec2 center=floor(at);
   if(all(greaterThan(hi,lo))){
    vec2 blockerSlope=vec2(taps[5]-taps[3],taps[7]-taps[1])/(hi-lo);
    float tolerance=0.125*texelDepth;
    // The depth bias prevents a face from shading itself. Once the
    // depth gradient proves a separate face, compare its physical depth.
    float centerGap=receiver.z-bias-taps[4]-dot(blockerSlope,at-center-0.5);
    if(centerGap>0.025*texelDepth&&scale*centerGap<0.5&&
       any(greaterThan(abs(blockerSlope-slope/size),vec2(tolerance)))){
     vec2 a=blockerSlope*(lo-center),b=blockerSlope*(hi-center);
     vec4 predicted=taps[4]+vec4(a.x+a.y,b.x+a.y,a.x+b.y,b.x+b.y);
     if(all(lessThan(abs(predicted-vec4(taps[0],taps[2],taps[6],taps[8])),vec4(tolerance))))return -2.0;
    }
   }
   return min(search,scale*gapSum/blockers);
  }
  float furnishFilterSun(sampler2D depths,vec2 size,vec3 receiver,vec2 slope,float radius,float disc){
   int candidates=furnishSolarPaneMask(receiver.xy);
   bool wide=radius>1.5;
   if(!wide&&candidates==0)return 1.0;
   const vec2 disk[12]=vec2[12](${solarDisk});
   const vec2 paneProbe[5]=vec2[5](vec2(0.0),vec2(1.0,0.0),vec2(-1.0,0.0),vec2(0.0,1.0),vec2(0.0,-1.0));
   int count=wide?12:17;
   bool mixed=false;
   float center=0.0,visible=0.0;
   for(int i=0;i<count;i++){
    bool probe=!wide&&i<5;
    vec2 sampleDirection=probe?paneProbe[i]:disk[wide?i:i-5];
    float lit=wide?furnishPlaneCompare(depths,receiver.xy+sampleDirection*radius/size,size,receiver,slope):1.0;
    float pass=lit>0.0?furnishSolarPath(receiver,sampleDirection*disc,candidates):0.0;
    // A constant center and rim keep the original inexpensive path.
    // Otherwise integrate the transmission over the solar disc.
    if(probe){
     if(i==0)center=pass;
     else mixed=mixed||pass!=center;
     if(i==4&&!mixed)return center;
    }else visible+=lit*pass;
   }
   return visible/12.0;
  }
  #endif
  float furnishWideShadow(sampler2D depths,vec2 size,vec3 receiver,vec2 slope,float spread){
   // Standard soft PCF covers a three-texel box. Grow that box and blend
   // each overlapping texel by coverage so a shift across the grid is continuous.
   float width=2.0+min(spread,3.0);
   vec2 low=receiver.xy*size-0.5*width;
   vec2 first=floor(low),offset=fract(low);
   vec2 end=offset+width;
   float visible=0.0;
   // A box at most five texels wide overlaps at most six cells per axis.
   for(int y=0;y<6;y++){
    float row=float(y);
    float wy=max(0.0,min(row+1.0,end.y)-max(row,offset.y));
    for(int x=0;x<6;x++){
     float column=float(x);
     float wx=max(0.0,min(column+1.0,end.x)-max(column,offset.x));
     visible+=wx*wy*furnishTexelCompare(depths,first+vec2(column,row),size,receiver,slope);
    }
   }
   return visible/(width*width);
  }
 #endif
 float getShadow(`)
  .replace(signature,'vec4 shadowCoord, vec2 receiverSlope ) {')
  .replace(following,`
 float getShadow(sampler2D map,vec2 size,float bias,float radius,vec4 coord){
  return getShadow(map,size,bias,radius,coord,vec2(0.0));
 }
 ${following}`);
 chunks.lights_fragment_begin=spotLightLoop(withSpot);
 installed.add(chunks);
 return true;
}
function spotLightLoop(shader){
 const start=shader.indexOf('#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )');
 const end=shader.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )',start);
 if(start<0||end<0)return shader;
 const spot=shader.slice(start,end);
 const incident=spot.match(/spotLight = spotLights\[ i \];([\s\S]*?)#if \( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS \)/);
 const shadow=spot.match(/#if defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS \)([\s\S]*?)#endif\s*RE_Direct\(/);
 const direct=spot.match(/RE_Direct\( directLight,[^;]*;/);
 if(!incident||!shadow||!direct)return shader;
 const shadowPass=shadow[1].replace('directLight.color *=','furnishSpotVisibility[ i ] =');
 if(shadowPass===shadow[1])return shader;
 const loopIncident=incident[1].replace(/#if defined\(USE_SHADOWMAP\) && \(UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS\)([\s\S]*?)#else([\s\S]*?)#endif/,
  '#ifdef USE_SHADOWMAP\n if(i<NUM_SPOT_LIGHT_SHADOWS){$1}else\n #endif\n {$2}');
 if(loopIncident.includes('UNROLLED_LOOP_INDEX'))return shader;
 // The ES 3 sampler array must still use constant indices. Compute visibility
 // for the shadow-casting spots first, then reuse one BRDF loop for all spots.
 // Keep the renderer's original projected-texture indexing when maps are used.
 return shader.slice(0,start)+`
 #if __VERSION__ >= 300 && NUM_SPOT_LIGHTS >= 8 && NUM_SPOT_LIGHT_MAPS == 0 && defined( RE_Direct )
  SpotLight spotLight;
  #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
   float furnishSpotVisibility[NUM_SPOT_LIGHT_SHADOWS];
   SpotLightShadow spotLightShadow;
   #pragma unroll_loop_start
   for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
    spotLight = spotLights[ i ];
    ${incident[1]}
    ${shadowPass}
   }
   #pragma unroll_loop_end
  #endif
  for (int i=0;i<NUM_SPOT_LIGHTS;i++) {
   spotLight=spotLights[i];
   ${loopIncident}
   #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
    if(i<NUM_SPOT_LIGHT_SHADOWS)directLight.color*=furnishSpotVisibility[i];
   #endif
   ${direct[0]}
  }
 #else
 ${spot}
 #endif
 `+shader.slice(end);
}
function withPlaneSlope(shader,light,coord,edgeCoord=coord){
 const props=light+'LightShadow';
 const prefix=`directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( ${light}ShadowMap[ i ], ${props}.shadowMapSize, ${props}.shadowBias, ${props}.shadowRadius, `;
 const lookup=sample=>prefix+sample+' ) : 1.0;';
 // Area lights can clamp the lookup UV at the map edge. Compute the slope
 // from the original projected coordinate, before the light visibility branch.
 const sample=shader.includes(lookup(edgeCoord))?edgeCoord:coord;
 if(!shader.includes(lookup(sample)))return null;
 const voileSun=light==='directional'?`
 #ifdef FURNISH_VOILE_SCATTER
  // Redistribute the same diffuse response between the lit side and the
  // other side of the sheet. The incident light already includes occlusion
  // and aperture transmission from the solar shadow lookup.
  if(receiveShadow && ${props}.shadowRadius < -${solarRadiusTag}.0){
   float voileCosine=dot(geometryNormal,directLight.direction);
   reflectedLight.directDiffuse-=FURNISH_VOILE_SCATTER*voileCosine*directLight.color*BRDF_Lambert(material.diffuseColor);
  }
 #endif`:'';
 return shader.replace(lookup(sample),`
 {
 #ifdef SHADOWMAP_TYPE_PCF_SOFT
  vec2 furnishReceiverSlope=furnishShadowSlope(${coord});
 #else
  vec2 furnishReceiverSlope=vec2(0.0);
 #endif
  ${prefix}${sample}, furnishReceiverSlope ) : 1.0;
  ${voileSun}
 }`);
}
// r160 projects visible objects for the color pass before invoking shadowMap.render.
// Reveal the structural envelope only to the sun's depth pass. Geometry updates
// still refresh all lights, while solar motion reuses the existing lamp maps.
function solarPass(shadows,sun,envelope,{preview,detail,afterSun}={}){
 const render=shadows.render.bind(shadows);
 let sunDirty=true;
 shadows.render=(lights,scene,camera)=>{
  const all=shadows.needsUpdate;
  const hasSun=lights.includes(sun);
  if(hasSun&&(all||sunDirty)){
   const detailVisible=detail?.visible;
   if(detail&&preview?.())detail.visible=false;
   envelope.visible=true;
   shadows.needsUpdate=true;
   try{render([sun],scene,camera);}
   finally{
    if(detail)detail.visible=detailVisible;
    envelope.visible=false;shadows.needsUpdate=all;
   }
   afterSun?.();sunDirty=false;
  }
  if(all){
   const lamps=hasSun?lights.filter(light=>light!==sun):lights;
   if(lamps.length)render(lamps,scene,camera);
   else shadows.needsUpdate=false;
  }
 };
 return ()=>{sunDirty=true;};
}
function solarTransmission(T,{isWebGL2,maxFragmentUniforms}){
 if(!isWebGL2||!(maxFragmentUniforms>=384))return null;
 const tiles={value:new Int32Array(solarPaneTiles**2)},gap={value:0},bounds={value:new Float32Array(4*solarPaneLimit)};
 const rows={value:new Float32Array(12*solarPaneLimit)},transmission={value:new Float32Array(4*Math.ceil(solarPaneLimit/4))};
 const box=new T.Box3(),size=new T.Vector3(),center=new T.Vector3();
 const transform=new T.Matrix4(),model=new T.Matrix4(),fromShadow=new T.Matrix4(),lastShadow=new T.Matrix4();
 const incoming=new T.Vector3(),target=new T.Vector3(),fromWorld=new T.Matrix4();
 const receiverPanes=new WeakMap(),assignedReceivers=[];
 let count=0,omitted=0,revision,lastRadius,panes=[];
 function receiverPane(material){
  if(!receiverPanes.has(material))receiverPanes.set(material,{value:-1});
  return receiverPanes.get(material);
 }
 function clearReceivers(){
  for(const uniform of assignedReceivers)uniform.value=-1;
  assignedReceivers.length=0;
 }
 function unoccludedByOwnFolds(mesh){
  const slope=mesh.userData.voileSlope;
  if(!slope)return false;
  const inverse=fromWorld.copy(mesh.matrixWorld).invert().elements;
  const component=i=>inverse[i]*incoming.x+inverse[i+4]*incoming.y+inverse[i+8]*incoming.z;
  const spread=i=>Math.tan(solarAngularRadius)*Math.hypot(inverse[i],inverse[i+4],inverse[i+8]);
  // Along every ray in the solar disc, the distance from the nominal cloth
  // surface must move monotonically away from this sheet. For grazing rays,
  // another fold can be in front of the receiver, so keep the old estimate.
  return Math.abs(component(2))-spread(2)>slope[0]*(Math.abs(component(0))+spread(0))+
   slope[1]*(Math.abs(component(1))+spread(1));
 }
 function collect(mesh){
  if(!mesh.isMesh||mesh.isInstancedMesh)return;
  const part=mesh.userData.coveringPart;
  if(mesh.userData.bayWindowIndex===undefined&&part!=='sheer'&&part!=='sheer-panel'&&part!=='fabric-panel')return;
  const material=mesh.material;
  const pass=material?.transmission||(material?.transparent?1-material.opacity:0);
  if(!(pass>0))return;
  // Use the transport solver's convention of two crossings per sheet.
  panes.push({mesh,transmittance:Math.sqrt(Math.min(.98,pass)),lastWorld:new T.Matrix4(),visible:false});
 }
 function shown(mesh){
  for(let node=mesh;node;node=node.parent)if(!node.visible)return false;
  return true;
 }
 function update(sun,wallGroup,furniture,geometryRevision){
  const radius=sun.shadow.radius;
  if(radius>=-solarRadiusTag){
   if(count)tiles.value.fill(0);
   clearReceivers();
   count=omitted=0;lastRadius=undefined;
   return;
  }
  const rescan=geometryRevision===undefined||geometryRevision!==revision;
  if(rescan){
   revision=geometryRevision;panes=[];
   wallGroup?.traverse(collect);
   furniture?.traverse(collect);
  }
  let changed=rescan||lastRadius!==radius||!lastShadow.equals(sun.shadow.matrix);
  for(const pane of panes){
   const visible=shown(pane.mesh);
   if(visible!==pane.visible||visible&&(!pane.lastWorld.equals(pane.mesh.matrixWorld)||pane.material!==pane.mesh.material))changed=true;
   pane.visible=visible;
   if(visible){pane.lastWorld.copy(pane.mesh.matrixWorld);pane.material=pane.mesh.material;}
  }
  if(!changed)return;
  lastShadow.copy(sun.shadow.matrix);lastRadius=radius;
  count=omitted=0;tiles.value.fill(0);
  clearReceivers();
  sun.getWorldPosition(incoming).sub(sun.target.getWorldPosition(target)).normalize();
  gap.value=.006/(sun.shadow.camera.far-sun.shadow.camera.near);
  const entries=[];
  for(const {mesh,transmittance,visible} of panes){
   if(!visible)continue;
   const covering=mesh.userData.coveringPart;
   const geometry=mesh.geometry;
   if(!geometry.boundingBox)geometry.computeBoundingBox();
   geometry.boundingBox.getSize(size);
   geometry.boundingBox.getCenter(center);
   if(covering)size.max(box.min.setScalar(.009));
   if(Math.min(size.x,size.y,size.z)<=0)continue;
   model.makeScale(size.x,size.y,size.z).setPosition(center).premultiply(mesh.matrixWorld);
   transform.multiplyMatrices(sun.shadow.matrix,model);
   box.min.setScalar(-.5);box.max.setScalar(.5);box.applyMatrix4(transform);
   if(box.max.x<=0||box.max.y<=0||box.min.x>=1||box.min.y>=1)continue;
   const inverse=fromShadow.copy(transform).invert().elements;
   entries.push({bounds:[box.min.x,box.min.y,box.max.x,box.max.y],
    rows:[inverse[0],inverse[4],inverse[8],inverse[12],inverse[1],inverse[5],inverse[9],inverse[13],inverse[2],inverse[6],inverse[10],inverse[14]],
    area:(box.max.x-box.min.x)*(box.max.y-box.min.y),transmission:transmittance,mesh});
  }
  omitted=Math.max(0,entries.length-solarPaneLimit);
  if(omitted)entries.sort((a,b)=>b.area-a.area);
  const disc=-sun.shadow.radius-solarRadiusTag;
  const tile=value=>Math.min(solarPaneTiles-1,Math.max(0,Math.floor(value*solarPaneTiles)));
  count=Math.min(entries.length,solarPaneLimit);
  for(let i=0;i<count;i++){
   const entry=entries[i];
   bounds.value.set(entry.bounds,4*i);rows.value.set(entry.rows,12*i);transmission.value[i]=entry.transmission;
   if(unoccludedByOwnFolds(entry.mesh)){
    const receiver=receiverPane(entry.mesh.material);receiver.value=i;assignedReceivers.push(receiver);
   }
   const [x,y,X,Y]=entry.bounds;
   for(let v=tile(y-disc);v<=tile(Y+disc);v++)for(let u=tile(x-disc);u<=tile(X+disc);u++)tiles.value[u+v*solarPaneTiles]|=1<<i;
  }
 }
 return {update,receiverPane,uniforms:{furnishSolarPaneTiles:tiles,furnishSolarPaneGap:gap,furnishSolarPaneBounds:bounds,
  furnishSolarPaneRows:rows,furnishSolarPaneTransmission:transmission},
  status:()=>({panes:count,omitted})};
}
const api={install,solarPass,solarRadius,solarTransmission,solarPaneUniforms};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.FurnishRasterShadows=api;
})(typeof globalThis!=='undefined'?globalThis:this);
