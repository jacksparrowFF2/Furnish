/* Runtime light contract. Values are RGB radiometric equivalents, not LED efficacy. */
(function(root){
'use strict';
const PHOTOMETRIC=683,VERSION=1;
const radiometric=cd=>cd/PHOTOMETRIC,photometric=value=>value*PHOTOMETRIC;
const exteriorGroundColor=Object.freeze([.40,.38,.35]);
const referenceDaylightLux=10000;
// CIE general sky 9 (clouds partly obscure the sun). The absolute
// horizontal diffuse illuminance is a separate preview reference.
const cloudSkyModel=Object.freeze({gradation:-.55,scattering:-1.5,circumsolar:2,backscatter:.15});
const referenceCloudLux=16000;
const photopic=[.2126,.7152,.0722];
const luminance=rgb=>photopic.reduce((sum,weight,i)=>sum+weight*rgb[i],0);
const illuminance=rgb=>photometric(luminance(rgb));
const skyDirections=Array.from({length:24},(_,i)=>{
 const y=1-2*(i+.5)/48,angle=Math.PI*(3-Math.sqrt(5))*i,r=Math.sqrt(1-y*y);
 return [r*Math.cos(angle),y,r*Math.sin(angle)];
});
const unitSun=direction=>{const length=Math.hypot(...direction);return length?direction.map(v=>v/length):[0,0,0];};
function skyGain(up,towardSun,daylight){
 const sky=up>0?1.95-.70*Math.sqrt(up)+.30*Math.max(0,towardSun)**4:0;
 return 1+daylight*(sky-1);
}
function cloudSkyGain(up,towardSun){
 const {gradation,scattering,circumsolar,backscatter}=cloudSkyModel;
 const angle=Math.acos(Math.max(-1,Math.min(1,towardSun)));
 return (1-Math.exp(gradation/Math.max(.001,up)))*
  (1+circumsolar*(Math.exp(scattering*angle)-Math.exp(scattering*Math.PI/2))+backscatter*towardSun*towardSun);
}
function skyRadiance({world,sky,sunColor,diffuseSky=0,cloudWorld},up,towardSun){
 const gain=skyGain(up,towardSun,sky),scatter=up>0?diffuseSky:0;
 const cloud=cloudWorld&&up>=0?cloudSkyGain(up,towardSun):0;
 return world.map((value,i)=>value*gain+sunColor[i]*scatter+(cloudWorld?.[i]??0)*cloud);
}
function skyAzimuthBasis(x,z){
 const radial=Math.sqrt(x*x+z*z),inverse=1/Math.max(1e-6,radial);
 // The relative azimuth terms fade continuously toward the zenith.
 return [radial,x,z,x*z*inverse,(x*x-z*z)*inverse];
}
function skyAzimuthWeight(coefficients,basis,channel){
 let factor=1;
 for(let i=0;i<basis.length;i++)factor+=coefficients[i][channel]*basis[i];
 return factor;
}
function directionalSkyRadiance(light,x,up,z,towardSun){
 const color=skyRadiance(light,up,towardSun),profile=light.skyAzimuth;
 if(!profile||up<0)return color;
 const basis=skyAzimuthBasis(x,z);
 return color.map((value,i)=>value*profile.balance[i]*skyAzimuthWeight(profile.coefficients,basis,i));
}
function skyReflectionFactor(profile,x,up,z){
 if(up<0)return 1/profile.glossyScale;
 const basis=skyAzimuthBasis(x,z),{glossy,glossyScale}=profile;
 let factor=glossy[0];
 for(let i=0;i<basis.length;i++)factor+=basis[i]*glossy[i+1];
 return factor/glossyScale;
}
let azimuthQuadrature;
function calibratedSkyAzimuth(light,coefficients,amount){
 azimuthQuadrature??=Array.from({length:24*48},(_,i)=>{
  const y=(Math.floor(i/48)+.5)/24,r=Math.sqrt(1-y*y),angle=(i%48+.5)*Math.PI/24;
  const x=r*Math.cos(angle),z=r*Math.sin(angle);
  return {x,y,z,basis:skyAzimuthBasis(x,z)};
 });
 const scaled=coefficients.map(rgb=>rgb.map(value=>amount*value));
 const reference=[0,0,0],adjusted=[0,0,0],sun=unitSun(light.direction);
 for(const {x,y,z,basis} of azimuthQuadrature){
  const incoming=skyRadiance(light,y,x*sun[0]+y*sun[1]+z*sun[2]);
  for(let i=0;i<3;i++){
   const energy=incoming[i]*y;
   reference[i]+=energy;
   adjusted[i]+=energy*skyAzimuthWeight(scaled,basis,i);
  }
 }
 const balance=reference.map((value,i)=>adjusted[i]>0?value/adjusted[i]:1);
 // The existing window texture stores one byte of throughput per quadrant.
 // Reserve enough headroom for any brighter direction before quantization.
 const photometricWeights=photopic.map((value,i)=>value*balance[i]);
 const luma=rgb=>rgb.reduce((value,c,i)=>value+c*photometricWeights[i],0);
 const terms=scaled.map(luma),base=luma([1,1,1]);
 const glossyScale=Math.max(1,terms.reduce((bound,value)=>bound+Math.abs(value),base));
 return {coefficients:scaled,balance,glossy:[base,...terms],glossyScale};
}
function groundRadiance(skyIrradiance,sunIrradiance){
 return exteriorGroundColor.map((value,i)=>value*(skyIrradiance[i]+sunIrradiance[i])/Math.PI);
}
function panel(candela,width,height){if(!(width>0&&height>0&&candela>=0))throw Error('Invalid luminous face');return radiometric(candela)/(width*height);}
function environment(night,hour=12,solarDaylight){
 const daylight=solarDaylight??Math.max(0,Math.sin(Math.PI*(hour-6)/12));
 return night?{exposure:10,ambient:.015,reflection:.015,sun:solarDaylight===undefined?radiometric(.05):0,background:'#1c2130',world:[.015,.015,.015]}:
  {exposure:1.05,ambient:1.1,reflection:1,sun:1.4+daylight*1.6,background:'#f5f2ea',world:[.35,.38,.44]};
}
function solarEnvironment(altitude,forcedNight=false){
 const dusk=environment(true,12,0);
 if(forcedNight||altitude<=-6)return {sky:0,environment:dusk};
 const day=environment(false,12,Math.sin(altitude*Math.PI/180));
 if(altitude>=6)return {sky:1,environment:day};
 const smooth=x=>x*x*(3-2*x),sky=smooth((altitude+6)/12);
 const mix=(a,b)=>a+(b-a)*sky;
 const exposure=Math.exp(mix(Math.log(dusk.exposure),Math.log(day.exposure)));
 // Interpolate exposed brightness so increasing exposure cannot brighten dusk.
 const radiance=(a,b)=>mix(a*dusk.exposure,b*day.exposure)/exposure;
 const background='#'+[1,3,5].map(i=>Math.round(mix(parseInt(dusk.background.slice(i,i+2),16),parseInt(day.background.slice(i,i+2),16))).toString(16).padStart(2,'0')).join('');
 return {sky,environment:{
  background,exposure,ambient:radiance(dusk.ambient,day.ambient),reflection:radiance(dusk.reflection,day.reflection),
  sun:altitude<=0?0:day.sun*day.exposure/exposure*smooth(altitude/6),
  world:day.world.map((v,i)=>radiance(dusk.world[i],v))
 }};
}
function softDaylight(sun,direction,sky){
 const up=Math.max(0,unitSun(direction)[1]);
 // Redistribute part of the existing horizontal beam budget over an
 // isotropic upper hemisphere. Its cosine-weighted integral is pi.
 const scattered=up>0?.70*sky*sun:0;
 return {sun:sun-scattered,diffuseSky:scattered*up/Math.PI};
}
function horizontalSkyIrradiance(light){
 const {direction,world,sky,sunColor,diffuseSky=0,cloudWorld}=light;
 const [x,y,z]=unitSun(direction);
 let gain=0;
 for(const [u,v,w] of skyDirections)gain+=skyGain(v,u*x+v*y+w*z,sky)*v;
 gain*=4*Math.PI/48;
 const cloud=cloudWorld?horizontalCloudGain(direction):0;
 return world.map((color,i)=>color*gain+sunColor[i]*diffuseSky*Math.PI+(cloudWorld?.[i]??0)*cloud);
}
function horizontalCloudGain(direction){
 // Integrate around the solar meridian so turning the plan cannot change
 // the horizontal normalization of the analytic sky.
 const up=unitSun(direction)[1],horizontal=Math.sqrt(Math.max(0,1-up*up));
 const rows=24,columns=48;
 let gain=0;
 for(let row=0;row<rows;row++){
  const y=(row+.5)/rows,r=Math.sqrt(1-y*y);
  for(let col=0;col<columns;col++)gain+=y*cloudSkyGain(y,y*up+r*horizontal*Math.cos(2*Math.PI*col/columns));
 }
 return gain*2*Math.PI/(rows*columns);
}
function calibratedDaylight(environment,direction,sky,sunColor){
 const source={direction,world:environment.world,sky,...softDaylight(environment.sun,direction,sky),sunColor};
 const incident=horizontalSkyIrradiance(source),up=Math.max(0,unitSun(direction)[1]);
 const horizontalLux=illuminance(incident.map((value,i)=>value+source.sun*up*sunColor[i]));
 // Fade both daytime references in as the sun rises.
 const t=Math.min(1,up/Math.SQRT1_2),amount=t*t*(3-2*t)*sky;
 const scale=horizontalLux>0?1+(referenceDaylightLux/horizontalLux-1)*amount:1;
 const legacy=scale*(1-amount),landscape=root.FurnishWindowLandscape,skyLux=illuminance(incident);
 const measuredSky=landscape?.skyColor,measuredLux=measuredSky?illuminance(measuredSky):0;
 // The HDR supplies the color of the open sky. The softened solar beam
 // retains its own color and its share of the original diffuse illuminance.
 const beamScatter=source.diffuseSky*Math.PI;
 const measuredScale=measuredLux>0?(skyLux-beamScatter*illuminance(sunColor))/measuredLux:0;
 const cloudColor=measuredLux>0?measuredSky.map((value,i)=>value*measuredScale+sunColor[i]*beamScatter):incident;
 const cloudLevel=skyLux>0?amount*referenceCloudLux/skyLux:0;
 const cloudIrradiance=cloudColor.map(value=>value*cloudLevel);
 const cloudGain=cloudLevel?horizontalCloudGain(direction):0;
 const cloudWorld=cloudGain?cloudIrradiance.map(value=>value/cloudGain):undefined;
 // The HDR sets the energy of the beam. Its angle and tint come from the project sun.
 const sunRatio=landscape?.sunNormalToDiffuseHorizontal,solarColorLux=illuminance(sunColor);
 const legacySun=source.sun*scale;
 const sun=Number.isFinite(sunRatio)&&sunRatio>0&&solarColorLux>0
  ?legacySun*(1-amount)+amount*sunRatio*referenceCloudLux/solarColorLux:legacySun;
 const light={...source,world:source.world.map(color=>color*legacy),sun,
  diffuseSky:source.diffuseSky*legacy,cloudWorld,skyIrradiance:incident.map((color,i)=>color*legacy+cloudIrradiance[i])};
 const azimuth=landscape?.skyAzimuth;
 if(azimuth&&amount>0)light.skyAzimuth=calibratedSkyAzimuth(light,azimuth,amount);
 return light;
}
const isPreviewLight=o=>!!(o.userData.downlightLight||o.userData.ceilingPanelLight||o.userData.pathLight||o.userData.ceilingStripLight||o.userData.floorLampLight);
const contourColors=new WeakMap();
// Unlit construction lines need the ambient attenuation that lit boards receive.
// Apply only to the main scene; editor previews keep their original structure lines.
function cabinetContours(group,lighting){
 const scale=Math.min(1,Math.max(0,lighting.ambient/environment(false).ambient));
 group.traverse(o=>{
  if(!o.userData.cabinetOutline)return;
  const m=o.material;if(!m?.color)return;
  if(!contourColors.has(m))contourColors.set(m,m.color.clone());
  m.color.copy(contourColors.get(m)).multiplyScalar(scale);
 });
}
const isFill=o=>!!(o.userData.ceilingPanelBounce||o.userData.ceilingStripLight==='bounce');
function requested(o){if(o.userData.previewLightEnabled===false)return false;for(let p=o.parent;p;p=p.parent)if(!p.visible)return false;return true;}
// One primary sample per fixture, then its remaining direct samples, then virtual fill.
function prioritize(candidates){
 const ordered=[];
 for(const fill of [false,true]){
  const owners=new Map();for(const c of candidates.filter(c=>isFill(c.o)===fill).sort((a,b)=>a.distance-b.distance)){const list=owners.get(c.owner)||[];list.push(c);owners.set(c.owner,list);}
  const max=Math.max(0,...[...owners.values()].map(a=>a.length));for(let i=0;i<max;i++)for(const list of owners.values())if(list[i])ordered.push(list[i]);
 }
 return ordered;
}
// Local emitting rectangles are authored by the production model, then transformed
// at the same mm→m boundary as the model (including floor datum, rotation and mirror).
function collect(T,groups){
 const rects=[],spots=[];
 for(const group of groups){group.updateWorldMatrix(true,true);group.traverse(o=>{
  let shown=true;for(let p=o;p;p=p.parent)if(!p.visible)shown=false;
  if(shown)for(const r of o.userData.lightingRects||[]){
   const emitter=r.emitterName?o.getObjectByName(r.emitterName):null;
   if(r.enabled===false||r.emitterName&&(!emitter||!requested(emitter)||!emitter.visible)||
      (emitter?.material??r.material)?.emissiveIntensity===0)continue;
   const center=new T.Vector3().fromArray(r.position).applyMatrix4(o.matrixWorld),u=new T.Vector3().fromArray(r.u).transformDirection(o.matrixWorld),n=new T.Vector3().fromArray(r.normal).applyMatrix3(new T.Matrix3().getNormalMatrix(o.matrixWorld)).normalize(),v=new T.Vector3().crossVectors(n.clone().negate(),u).normalize();
   const size=axis=>new T.Vector3().fromArray(axis).applyMatrix3(new T.Matrix3().setFromMatrix4(o.matrixWorld)).length();
   const color=new T.Color(r.color),owner=(()=>{for(let p=o;p;p=p.parent)if(p.userData.fid)return p.userData.fid;return null;})();
   rects.push({name:r.name||'Luminous face',owner,layer:o.userData.ceiling?'ceiling:'+o.userData.ceiling.id:null,position:center.toArray(),u:u.toArray(),v:v.toArray(),normal:n.toArray(),width:r.width*size(r.u),height:r.height*size(r.v),radiance:r.radiance,color:color.toArray()});
  }
  if(o.isSpotLight&&isPreviewLight(o)&&!isFill(o)&&!o.userData.areaSurrogate&&o.intensity>0&&requested(o)){
   o.target.updateWorldMatrix(true,false);spots.push({position:o.getWorldPosition(new T.Vector3()).toArray(),target:o.target.getWorldPosition(new T.Vector3()).toArray(),color:o.color.toArray(),intensity:o.intensity,angle:o.angle,penumbra:o.penumbra,distance:o.distance});
  }
 });}
 return {version:VERSION,unit:'RGB radiometric equivalent; photometric / 683',rects,spots};
}
const api={VERSION,PHOTOMETRIC,radiometric,photometric,luminance,panel,environment,solarEnvironment,softDaylight,calibratedDaylight,horizontalSkyIrradiance,skyGain,skyRadiance,directionalSkyRadiance,skyReflectionFactor,cloudSkyModel,groundRadiance,exteriorGroundColor,cabinetContours,isPreviewLight,isFill,requested,prioritize,collect};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishLighting=api;
})(typeof globalThis!=='undefined'?globalThis:this);
