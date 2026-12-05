/* Shared production models for built-in countertop items and matching legacy OBJ placements. */
(function(root){
'use strict';
const products=root.FurnishProducts||require('../core/product-rules.js');
const byModel=new Map(Object.values(products.types).filter(r=>r.countertop).map(r=>[r.identity.model,r.countertop]));
const profile=f=>!f.obj&&products.definition(f)?.countertop;
const load=p=>root[p.assetGlobal]||(typeof require==='function'?require('../../projects/1601/assets/runtime/'+p.asset+'-blender-asset.js'):null);
function asset(f){
 const builtIn=profile(f);
 if(builtIn)return load(builtIn);
 if(f.type!=='custom'||!f.obj?.positions?.length)return null;
 const legacy=byModel.get(f.model),source=legacy&&load(legacy);
 return source&&source.product.brand===f.brand&&source.product.sourceUrl===f.sourceUrl?source:null;
}
const supported=f=>!!(profile(f)||asset(f));
function lidGeometry(f){
 const rule=profile(f).lids,h=products.height(f)/410,d=f.d/371,w=f.w/530;
 return {angle:rule.angle*Math.PI/180,hinge:[rule.hinge[0]*h,rule.hinge[1]*d],
  height:rule.height.map(v=>v*h),depth:rule.depth.map(v=>v*d),span:rule.span.map(v=>v*w)};
}
function openingZones(f){
 const {angle,hinge:[y,z],height,depth,span}=lidGeometry(f);
 const cabinet=root.FurnishCabinet||require('../core/cabinet-core.js');
 const base=products.value(f,'mountHeight'),steps=Math.ceil(angle/(Math.PI/90));
 const radius=Math.max(...height.flatMap(h=>depth.map(d=>Math.hypot(h-y,d-z))));
 const pad=radius*(1/Math.cos(angle/steps/2)-1)+1e-6;
 const profile=[];
 for(let i=0;i<=steps;i++){
  const t=angle*i/steps,c=Math.cos(t),s=Math.sin(t);
  for(const h of height)for(const d of depth){
   const dz=z+(d-z)*c-(h-y)*s,dy=base+y+(h-y)*c+(d-z)*s;
   for(const p of [-pad,pad])for(const q of [-pad,pad])profile.push([dz+p,dy+q]);
  }
 }
 const section=cabinet.convexHull(profile);
 const back=Math.min(...section.map(p=>p[0])),front=Math.max(...section.map(p=>p[0]));
 const bottom=Math.min(...section.map(p=>p[1])),top=Math.max(...section.map(p=>p[1]));
 return [[-span[1],-span[0]],span].map(([left,right],column)=>cabinet.placeOpening({
  kind:'cabinetdoor',column,section:column?'mini-washer:right':'mini-washer:left',
  poly:[[left,back],[right,back],[right,front],[left,front]],
  ranges:[[bottom,top]],sweep:{left,right,profile:section}
 },f));
}
function poseLids(f,model){
 const state=products.value(f,'miniWasherLids');
 if(state==='closed')return;
 const {angle,hinge:[y,z]}=lidGeometry(f),base=products.value(f,'mountHeight');
 const c=Math.cos(angle),s=Math.sin(angle);
 for(const side of ['left','right']){
  if(state!==side&&state!=='both')continue;
  for(const mesh of model.children){
   if(!mesh.name.toLowerCase().startsWith(side+' lid'))continue;
   mesh.rotation.x=-angle;
   mesh.position.set(0,(base+y*(1-c)-z*s)/1000,(z*(1-c)+y*s)/1000);
  }
 }
}
function build(T,f,{material}={}){
 const builtIn=profile(f),source=asset(f);
 if(!source)throw Error('厨电或锅具模型未加载：'+f.type);
 const primitives=root.FurnishModelPrimitives||require('./model-primitives.js');
 const staticModel=root.FurnishStaticAssetModel||require('./static-asset-model.js');
 const cookware=(builtIn||byModel.get(f.model))?.cookware;
 const createMaterial=material?(_T,color,finish)=>{
  if(!cookware)return material(color,finish);
  const surface=material(color,{...finish,name:'Cookware finish'});
  surface.userData.cookwareFinish=true;
  return surface;
 }:primitives.createMaterial;
 const model=staticModel.build(T,source,{...f,h:builtIn?products.height(f):f.h||800},builtIn?products.value(f,'mountHeight'):0,createMaterial);
 if(builtIn?.lids)poseLids(f,model);
 if(!builtIn?.reverse)return model;
 const group=new T.Group();
 group.userData.furnishAsset=model.userData.furnishAsset;
 model.rotation.y=Math.PI;
 group.add(model);
 return group;
}
const api={asset,supported,build,openingZones};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.FurnishKitchenCountertopApplianceModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
