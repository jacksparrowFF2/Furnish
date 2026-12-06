/* Style rules share the existing room semantics without depending on the UI. */
(function(root){
'use strict';
const inNode = typeof module === 'object' && module.exports;
const presets = inNode ? require('../data/style-presets.js') : root.FurnishStylePresets;
const design = inNode ? require('./design-core.js') : root.FurnishDesign;
const products=()=>root.FurnishProducts||(inNode?require('./product-rules.js'):null);
const cabinet=()=>root.FurnishCabinet||(inNode?require('./cabinet-core.js'):null);
const copy=v=>JSON.parse(JSON.stringify(v));
const validColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
function validWallKey(key){
 try{const a=JSON.parse(key);return Array.isArray(a)&&a.length===2&&typeof a[0]==='string'&&!!a[0]&&[-1,1].includes(a[1]);}catch{return false;}
}

function find(id) { return presets.find(style => style.id === id); }
function palette(id,overrides={}){const s=find(id);if(!s)return null;const values={front:s.cabinet?.frontColor??s.soft,body:s.cabinet?.bodyColor??s.wood,soft:s.soft,wood:s.furnitureWood??s.cabinet?.bodyColor??s.wood,textile:s.textile,sheer:s.sheer??'#f4f1e9',pop:s.pop,frame:s.frame??'#5d6166',bay:s.bay??'#eee8df',floor:s.floorColor??'#dfd7c9'};for(const [k,v]of Object.entries(overrides)){if(!products().styleAppearance.palette.includes(k)||!validColor(v))throw Error('风格配色无效');values[k]=v;}return values;}
function category(f){if(!f||f.obj)return null;if(f.kitchen||cabinet()?.supported(f))return 'cabinet';const role=products().styleRole(f);return role==='frame'?'frames':products().family(f,'window-covering')?'curtains':role?'furniture':null;}
function color(f,id,overrides={}){const p=palette(id,overrides);if(!p)return f.color;const role=products().styleRole(f);return category(f)==='cabinet'?p.front:role?p[role]:f.color;}
function furniture(f,id,overrides={},bodySurface){
 const style=find(id);if(!style)return f;
 const next={...f,color:color(f,id,overrides)},C=root.FurnishCabinet||(inNode?require('./cabinet-core.js'):null);
 if(!f.obj&&(f.kitchen||C?.supported(f))){
  const key=f.kitchen?'kitchen':'cabinet',config=f[key]||(C?.config(f));
  if(config){const p=palette(id,overrides),appearance={...config.appearance,bodyColor:p.body,frontColor:p.front,bodySurface:bodySurface??style.cabinet?.bodySurface??'solid'};next.color=appearance.frontColor;next[key]={...config,...(config.version===3?{bodyColor:appearance.bodyColor}:{}),appearance};}
 }
 return next;
}
function applyCabinets(work,id,overrides={},bodySurface){if(!find(id))return null;work.furniture=work.furniture.map(f=>{const next=furniture(f,id,overrides,bodySurface);return next.cabinet?.appearance||next.kitchen?.appearance?next:f;});work.style=id;return find(id);}
function applyColors(work,id,overrides={},bodySurface){if(!find(id))return null;work.furniture=work.furniture.map(f=>furniture(f,id,overrides,bodySurface));work.style=id;return find(id);}
const tileLayers=()=>root.FurnishLayers||require('./layers-core.js');
function materialRules(){const r=products().styleAppearance;return {floorSamples:r.floorSample,wallPaint:validColor,floorTileSheens:r.tileSheen,wallTileMaterials:validWallTile,doorFinishes:validDoorFinish};}
function validWallTile(v){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length>0&&Object.keys(v).every(k=>k==='color'?validColor(v.color):k==='sheen'&&products().styleAppearance.tileSheen(v.sheen));}
function validDoorFinish(value){
 const {leaves,casings}=products().styleAppearance.interiorDoorAppearance;
 const fields={leaf:v=>typeof v==='string'&&Object.hasOwn(leaves,v),casing:v=>typeof v==='string'&&Object.hasOwn(casings,v),leafColor:validColor,casingColor:validColor};
 return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length>0&&Object.entries(value).every(([k,v])=>Object.hasOwn(fields,k)&&fields[k](v));
}
function validMaterialKey(key,id){
 if(key==='wallPaint')return validWallKey(id);
 if(key==='wallTileMaterials')return !!tileLayers().tileFace(id);
 return key!=='doorFinishes'||id.startsWith('door:')&&id.length>5;
}
function validateAppearance(value){
 if(value===undefined)return;const r=products().styleAppearance,rules=materialRules();if(!value||typeof value!=='object'||Array.isArray(value)||value.version!==1||Object.keys(value).some(k=>!['version',...Object.keys(rules),...r.surfaces.flatMap(k=>[k+'Color',k+'Overrides'])].includes(k)))throw Error('风格表面配色无效');
 for(const k of r.surfaces){if(value[k+'Color']!==undefined&&!validColor(value[k+'Color']))throw Error('风格颜色须为六位HEX');const rows=value[k+'Overrides'];if(rows!==undefined&&(!rows||typeof rows!=='object'||Array.isArray(rows)||Object.keys(rows).length>1000||Object.entries(rows).some(([id,c])=>!id||id.length>500||!validColor(c))))throw Error('局部表面配色无效');}
 for(const [key,validate] of Object.entries(rules)){
  const rows=value[key];if(rows!==undefined&&(!rows||typeof rows!=='object'||Array.isArray(rows)||Object.keys(rows).length>1000||Object.entries(rows).some(([id,value])=>!id||id.length>500||!validMaterialKey(key,id)||!validate(value))))throw Error('表面材质无效');
 }
}
function surfaceColor(work,kind,id){const a=work?.styleAppearance;const overrides=a?.[kind+'Overrides'];return overrides&&Object.hasOwn(overrides,id)?overrides[id]:a?.[kind+'Color'];}
function frameKey(plan,index){return plan.winRefs?.[index]??'window:'+index;}
function editSurface(work,kind,id,value){if(!products().styleAppearance.surfaces.includes(kind)||typeof id!=='string'||!id||value!==undefined&&!validColor(value))throw Error('表面配色无效');validateAppearance(work.styleAppearance);work.styleAppearance??={version:1};const a=work.styleAppearance,key=kind+'Overrides';if(value===undefined){if(a[key]){delete a[key][id];if(!Object.keys(a[key]).length)delete a[key];}}else Object.defineProperty(a[key]??={},id,{value,enumerable:true,configurable:true,writable:true});if(Object.keys(a).length===1)delete work.styleAppearance;}
const materialValue=(work,key,id)=>{const rows=work.styleAppearance?.[key];return rows&&Object.hasOwn(rows,id)?rows[id]:undefined;};
const architecturalPaint=plan=>root.FurnishModelAssets?.lightingFor(plan?.id)?.paint;
const doorKey=(plan,index)=>(root.FurnishDraft||require('./floorplan-core.js')).doorKey(plan,'door',index);
function doorIndex(plan,id){return (plan.doors||[]).findIndex((d,index)=>!d.entry&&doorKey(plan,index)===id);}
function doorFinish(work,id){
 const {leaves,casings}=products().styleAppearance.interiorDoorAppearance;
 const saved=materialValue(work,'doorFinishes',id),leaf=leaves[saved?.leaf??'original'];
 const casing=casings[saved?.casing&&saved.casing!=='auto'?saved.casing:leaf.casing];
 return {leaf,casing,leafColor:saved?.leafColor??leaf.color,casingColor:saved?.casingColor??saved?.leafColor??leaf.color};
}
function doorFinishValue(value){
 const fields=Object.entries(value||{}).filter(([key,v])=>v!==undefined&&!(key==='leaf'&&v==='original')&&!(key==='casing'&&v==='auto'));
 return fields.length?Object.fromEntries(fields):undefined;
}
function editDoorFinish(work,id,value){
 editMaterial(work,'doorFinishes',id,doorFinishValue(value));
}
function remapBuiltinDoors(work,before,after){
 if(!work.styleAppearance?.doorFinishes)return;
 const mapped={};
 (after.doorRefs||[]).forEach((ref,index)=>{
  const match=/^preset_door(\d+)$/.exec(ref);
  if(!match)return;
  const previous=Number(match[1]);
  const finish=materialValue(work,'doorFinishes',doorKey(before,previous));
  if(finish&&before.doors[previous]&&!after.doors[index].entry)mapped[doorKey(after,index)]=finish;
 });
 if(Object.keys(mapped).length)work.styleAppearance.doorFinishes=mapped;
 else {delete work.styleAppearance.doorFinishes;if(Object.keys(work.styleAppearance).length===1)delete work.styleAppearance;}
}
const wallTileMaterial=(work,face)=>materialValue(work,'wallTileMaterials',tileLayers().faceKey(face));
function floorTileSheen(work,id,kind){
 const rules=products().styleAppearance,sample=materialValue(work,'floorSamples',id);
 if(rules.supportsTileSheen(kind??work.rooms?.[id]?.mat,sample))return rules.tileSheen(materialValue(work,'floorTileSheens',id))?.id;
}
const wallKey=(id,side)=>JSON.stringify([id,side]);
function editMaterial(work,key,id,value){
 const rules=materialRules(),valid=Object.hasOwn(rules,key)?rules[key]:null;
 if(!valid||typeof id!=='string'||!id||id.length>500||!validMaterialKey(key,id)||value!==undefined&&!valid(value))throw Error('表面材质无效');
 const appearance=work.styleAppearance??={version:1};
 const rows={...appearance[key]};
 if(value===undefined)delete rows[id];else Object.defineProperty(rows,id,{value,enumerable:true,configurable:true,writable:true});
 if(Object.keys(rows).length)appearance[key]=rows;else delete appearance[key];
 if(Object.keys(appearance).length===1)delete work.styleAppearance;
 validateAppearance(work.styleAppearance);
}
function remapWallTiles(work,before,after,shift){
 const rows=work.styleAppearance?.wallTileMaterials;if(!rows)return;
 const L=tileLayers(),W=root.FurnishWallFinish||require('./wall-finish-core.js'),mapped={};
 for(const [key,value] of Object.entries(rows)){
  const face=L.tileFace(key),fake={wallFinishes:{version:1,surfaces:[face]}};
  W.remapBuiltin(fake,before,after,shift);
  for(const target of fake.wallFinishes.surfaces)mapped[L.faceKey(target)]=value;
 }
 work.styleAppearance.wallTileMaterials=mapped;
}
function remapWallPaint(work,before,after,shift){
 const rows=work.styleAppearance?.wallPaint;if(!rows)return;
 const W=root.FurnishWallFinish||require('./wall-finish-core.js'),mapped={};
 for(const [key,color] of Object.entries(rows)){
  const [wallId,side]=JSON.parse(key),fake={wallFinishes:{version:1,surfaces:[{wallId,side,range:[0,1]}]}};
  W.remapBuiltin(fake,before,after,shift);
  for(const face of fake.wallFinishes.surfaces)if(!face.cross)mapped[wallKey(face.wallId,face.side)]=color;
 }
 if(Object.keys(mapped).length)work.styleAppearance.wallPaint=mapped;else delete work.styleAppearance.wallPaint;
 if(Object.keys(work.styleAppearance).length===1)delete work.styleAppearance;
}
function options(value={}){const scopes=value.scopes??['cabinet'];if(!Array.isArray(scopes)||new Set(scopes).size!==scopes.length||scopes.some(k=>!products().styleAppearance.scopes.includes(k)))throw Error('风格应用范围无效');if(value.bodySurface!==undefined&&!products().cabinetAppearance.surfaces.includes(value.bodySurface))throw Error('柜身饰面无效');return {scopes:[...scopes],palette:{...(value.palette||{})},...(value.bodySurface===undefined?{}:{bodySurface:value.bodySurface})};}
function applySelected(work,rooms,id,value={}){
 if(!find(id))return null;const o=options(value),p=palette(id,o.palette);validateAppearance(work.styleAppearance);if(!o.scopes.length)return find(id);
 work.furniture=work.furniture.map(f=>o.scopes.includes(category(f))?furniture(f,id,o.palette,o.bodySurface):f);
 for(const [scope,kind]of [['frames','frame'],['bays','bay'],['floors','floor']])if(o.scopes.includes(scope)){work.styleAppearance??={version:1};work.styleAppearance[kind+'Color']=p[kind];}
 work.style=id;return find(id);
}
function preview(work,rooms,id,value){const next=copy(work);applySelected(next,rooms,id,value);return next;}
function applyFloorMaterials(work,rooms,id,custom=false){
 const style=find(id);
 if(!style)return;
 let settings=work.rooms;
 for(const room of rooms){
  const setting=settings[room.id],material=design.styleFloor(room,setting,style,custom);
  if(setting&&material&&setting.mat!==material&&!tileLayers().locked(work,'floor:'+room.id)){
   if(settings===work.rooms)settings={...settings};
   settings[room.id]={...setting,mat:material};
  }
 }
 work.rooms=settings;
}
function apply(work, rooms, id, custom = false, overrides={}, bodySurface) {
 const style=find(id);if(!style)return null;applySelected(work,rooms,id,{scopes:products().styleAppearance.scopes,palette:overrides,bodySurface});
 applyFloorMaterials(work,rooms,id,custom);return style;
}
const api={find,apply,color,furniture,applyColors,applyCabinets,palette,category,validateAppearance,surfaceColor,frameKey,editSurface,materialValue,architecturalPaint,editMaterial,doorKey,doorIndex,doorFinish,doorFinishValue,editDoorFinish,remapBuiltinDoors,floorTileSheen,wallTileMaterial,wallKey,remapWallPaint,remapWallTiles,options,applySelected,applyFloorMaterials,preview};
if(inNode)module.exports=api;else root.FurnishStyles=api;
})(typeof globalThis!=='undefined'?globalThis:this);
