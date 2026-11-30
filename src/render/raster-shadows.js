/* Match each soft-shadow depth comparison to the receiver plane at that texel. */
(function(root){
'use strict';
const installed=new WeakSet();
const solarRadiusTag=16,solarAngularRadius=.27*Math.PI/180;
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
   #if __VERSION__ >= 300
   if(shadowRadius < -${solarRadiusTag}.0){
    float penumbra=furnishSolarPenumbra(shadowMap,shadowMapSize,shadowCoord.xyz,receiverSlope,-shadowRadius-${solarRadiusTag}.0);
    if(penumbra<0.0)return penumbra<-1.5?0.0:1.0;
    if(penumbra>1.5)return furnishFilterSun(shadowMap,shadowMapSize,shadowCoord.xyz,receiverSlope,penumbra);
   }else
   #endif
   if(shadowRadius < -1.0){
    return furnishWideShadow(shadowMap,shadowMapSize,shadowCoord.xyz,receiverSlope,-shadowRadius);
   }
   vec2 texelSize = vec2( 1.0 ) / shadowMapSize;`);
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
  // Blocker search and distance-dependent filter for an orthographic solar disc.
  float furnishSolarPenumbra(sampler2D depths,vec2 size,vec3 receiver,vec2 slope,float disc){
   float scale=disc*size.x;
   float search=clamp(scale*min(receiver.z,0.14),2.0,8.0);
   vec2 at=receiver.xy*size;
   float blockers=0.0,gapSum=0.0;
   vec2 rawRange=vec2(1.0,0.0);
   for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 texel=clamp(floor(at+vec2(float(x),float(y))*(0.7071*search)),vec2(0.0),size-1.0);
    vec2 uv=(texel+0.5)/size;
    float depth=unpackRGBAToDepth(texture2D(depths,uv));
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
   return min(search,scale*gapSum/blockers);
  }
  float furnishFilterSun(sampler2D depths,vec2 size,vec3 receiver,vec2 slope,float radius){
   const vec2 disk[12]=vec2[12](${solarDisk});
   float visible=0.0;
   for(int i=0;i<12;i++)visible+=furnishPlaneCompare(depths,receiver.xy+disk[i]*radius/size,size,receiver,slope);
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
 return shader.replace(lookup(sample),`
 {
 #ifdef SHADOWMAP_TYPE_PCF_SOFT
  vec2 furnishReceiverSlope=furnishShadowSlope(${coord});
 #else
  vec2 furnishReceiverSlope=vec2(0.0);
 #endif
  ${prefix}${sample}, furnishReceiverSlope ) : 1.0;
 }`);
}
// r160 projects visible objects for the color pass before invoking shadowMap.render.
// Reveal the structural envelope only to the sun's depth pass. Geometry updates
// still refresh all lights, while solar motion reuses the existing lamp maps.
function solarPass(shadows,sun,envelope,{preview,detail}={}){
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
   try{render([sun],scene,camera);sunDirty=false;}
   finally{
    if(detail)detail.visible=detailVisible;
    envelope.visible=false;shadows.needsUpdate=all;
   }
  }
  if(all){
   const lamps=hasSun?lights.filter(light=>light!==sun):lights;
   if(lamps.length)render(lamps,scene,camera);
   else shadows.needsUpdate=false;
  }
 };
 return ()=>{sunDirty=true;};
}
const api={install,solarPass,solarRadius};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.FurnishRasterShadows=api;
})(typeof globalThis!=='undefined'?globalThis:this);
