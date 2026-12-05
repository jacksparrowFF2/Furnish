/* Per-board fitting preserves thickness, followed by rigid drawer translation. */
(function(root){
'use strict';

const finishTextures=new WeakMap();
function finishes(T){
 if(!T.DataTexture)return {};
 if(finishTextures.has(T))return finishTextures.get(T);
 function texture(name,width,height,shade){
  const pixels=new Uint8Array(width*height*4),turn=2*Math.PI;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const value=Math.round(shade(turn*x/width,turn*y/height));
   pixels.set([value,value,value,255],4*(x+width*y));
  }
  const map=new T.DataTexture(pixels,width,height);
  map.name=name;map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
  return map;
 }
 const wood=texture('Side table lengthwise wood grain',128,64,(u,v)=>{
  const grain=u+.23*Math.sin(v+u)+.09*Math.cos(3*v-u);
  return 248+3.7*Math.sin(7*grain)+1.9*Math.cos(13*grain+v)+1.2*Math.sin(27*grain-v);
 });
 const stone=texture('Side table warm white stone',128,64,(u,v)=>{
  const phase=2*u-v+.55*Math.sin(u+v)+.24*Math.cos(3*u-v);
  const trace=Math.pow(.5+.5*Math.cos(phase),88);
  return 255-(7+5*Math.sin(u+.5))*trace;
 });
 const maps={wood,stone};finishTextures.set(T,maps);return maps;
}

function grainAxis(name){
 if(/^(?:post|drawer-enclosure|drawer-divider)-?/.test(name))return 1;
 if(/^(?:end-rail|(?:upper|lower)-(?:front|back))/.test(name))return 2;
 return 0;
}

function surfaceUVs(T,geometry,part,board,slot){
 const {position,normal}=geometry.attributes;
 const axes=[0,1,2],along=grainAxis(part.name);
 const grain=axes.filter(axis=>axis!==along).sort((a,b)=>board.size[b]-board.size[a]);
 const uv=new Float32Array(position.count*2);
 for(let i=0;i<position.count;i++){
  const offset=i*3,at=axis=>position.array[offset+axis];
  const normalAxis=axes.reduce((a,b)=>Math.abs(normal.array[offset+a])>=Math.abs(normal.array[offset+b])?a:b);
  if(part.recolor){
   // Project each milled face separately while keeping the board's grain axis.
   const span=normalAxis===along?grain[0]:along;
   const across=axes.find(axis=>axis!==normalAxis&&axis!==span);
   uv[2*i]=at(across)/.085+slot*.137;
   uv[2*i+1]=at(span)/.64+slot*.073;
  }else{
   uv[2*i]=(at(0)+(normalAxis===0?at(1):0))/.81+.25;
   uv[2*i+1]=(at(2)+(normalAxis===2?at(1):0))/.36+.29;
  }
 }
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
}

function build(T,f,options={}){
 const C=root.FurnishSideTable||require('../core/side-table-core.js');
 const A=root.FurnishSideTableBlenderAsset||require('../../projects/1601/assets/runtime/side-table-blender-asset.js');
 const refs=new Map(C.reference().map(p=>[p.name,p])),targets=new Map(C.reference(f).map(p=>[p.name,p]));
 const maps=finishes(T),g=new T.Group(),groups={};
 for(const role of ['upper','lower']){
  const n=new T.Group();n.name='drawer-'+role;n.position.x=-C.travel(f)*C.phase(f,role)/1000;
  g.add(n);groups[role]=n;
 }
 for(const [slot,p] of A.parts.entries()){
  const r=refs.get(p.name),t=targets.get(p.name),geometry=new T.BufferGeometry();
  const positions=p.positions.map((v,i)=>{const k=i%3;return (t.center[k]+(v*1000-r.center[k])*t.size[k]/r.size[k])/1000;});
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(Array.from({length:positions.length/3},(_,i)=>i));
  geometry.computeVertexNormals();
  if(p.recolor||p.name==='stone')surfaceUVs(T,geometry,p,t,slot);
  const material=p.recolor&&options.wood?options.wood.clone():new T.MeshStandardMaterial({
   ...p.material,...(p.recolor?{color:f.color||'#bd8e5d'}:{})
  });
  if(p.recolor&&!material.map&&maps.wood)material.map=maps.wood;
  if(p.name==='stone'&&maps.stone){material.map=maps.stone;material.roughness=.42;}
  const m=new T.Mesh(geometry,material);
  m.name=p.name;m.userData.sideTablePart=p.name;m.userData.furnishStablePart=p.identity;
  m.castShadow=m.receiveShadow=true;(p.role?groups[p.role]:g).add(m);
 }
 g.userData.furnishAsset=A.id+'@'+A.version;return g;
}

const api={build};if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishSideTableModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
