/* Imported YESWOOD single lounge chair. Dimensions in mm, geometry in metres. */
(function(root){
'use strict';
const products=()=>root.FurnishProducts||require('../core/product-rules.js');
const supported=f=>!!products().definition(f)?.armchairProfile&&!f.obj;
const berlinWeaves=new WeakMap(),berlinWeaveTile=.008;
const berlinRailGrains=new WeakMap();
function berlinWeave(T){
 if(berlinWeaves.has(T))return berlinWeaves.get(T);
 const size=64,normals=new Uint8Array(size*size*4),colors=new Uint8Array(normals.length),period=2*Math.PI/size;
 // Crossed yarns with a longer variation in thickness. All frequencies
 // repeat over the tile, including the samples across its outer edge.
 const height=(x,y)=>{
  const u=x*period,v=y*period;
  return Math.cos(8*u+.24*Math.sin(2*v))*(.72+.20*Math.cos(v))+
    Math.cos(8*v+.19*Math.sin(2*u))*(.60+.18*Math.sin(u));
 };
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const dx=.35*(height(x+1,y)-height(x-1,y)),dy=.35*(height(x,y+1)-height(x,y-1));
  const n=Math.hypot(dx,dy,1),at=4*(y*size+x);
  const yarn=Math.round(255-23*Math.max(0,-height(x,y)));
  normals.set([Math.round(127.5*(1-dx/n)),Math.round(127.5*(1-dy/n)),Math.round(127.5*(1+1/n)),255],at);
  colors.set([yarn,yarn,yarn,255],at);
 }
 const normal=new T.DataTexture(normals,size,size),color=new T.DataTexture(colors,size,size);
 color.colorSpace=T.SRGBColorSpace;
 for(const texture of [normal,color]){
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.needsUpdate=true;
 }
 const maps={normal,color};
 berlinWeaves.set(T,maps);
 return maps;
}
function berlinFabricUV(positions){
 const uv=new Float32Array(positions.length/3*2);
 // The imported triangles already have independent vertices. Project each
 // triangle onto its facing fabric plane, keeping the existing smooth
 // surface normals and the same millimetre scale on the top and side panels.
 for(let i=0;i<positions.length;i+=9){
  const x=positions[i+3]-positions[i],y=positions[i+4]-positions[i+1],z=positions[i+5]-positions[i+2];
  const u=positions[i+6]-positions[i],v=positions[i+7]-positions[i+1],w=positions[i+8]-positions[i+2];
  const normal=[y*w-z*v,z*u-x*w,x*v-y*u],facing=normal.map(Math.abs);
  const axis=facing.indexOf(Math.max(...facing));
  const first=(axis+1)%3,second=(axis+2)%3,sign=normal[axis]<0?-1:1;
  for(let j=0;j<3;j++){
   const vertex=i+3*j,at=2*(i/3+j);
   uv[at]=sign*positions[vertex+first]/berlinWeaveTile;
   uv[at+1]=positions[vertex+second]/berlinWeaveTile;
  }
 }
 return uv;
}
function berlinFrontRailUV(geometry){
 geometry.computeBoundingBox();
 const {min,max}=geometry.boundingBox;
 const centerY=(min.y+max.y)/2,centerZ=(min.z+max.z)/2;
 const radiusY=(max.y-min.y)/2,radiusZ=(max.z-min.z)/2;
 const positions=geometry.attributes.position.array,uv=new Float32Array(positions.length/3*2);
 // Unwrap around the rounded Y/Z section, with the join on the back.
 // An integer number of repeats lets adjacent triangles cross the join.
 const repeats=Math.max(1,Math.round(4*(radiusY+radiusZ)*16));
 for(let i=0;i<positions.length;i+=9){
  let start;
  for(let j=0;j<3;j++){
   const vertex=i+3*j,at=2*(i/3+j);
   const y=(positions[vertex+1]-centerY)/radiusY,z=(positions[vertex+2]-centerZ)/radiusZ;
   const turn=Math.atan2(y,z)/(2*Math.PI);
   if(j===0)start=turn;
   uv[at]=repeats*(turn-Math.round(turn-start));
   uv[at+1]=positions[vertex]*1.5;
  }
 }
 return uv;
}
function build(T,f){
 const P=products(),profile=P.definition(f).armchairProfile,A=profile==='s05118'?(root.FurnishS05118BlenderAsset||require('../../projects/1601/assets/runtime/chair-s05118-blender-asset.js')):profile==='berlin'?(root.FurnishBerlinArmchairBlenderAsset||require('../../projects/1601/assets/runtime/armchair-berlin-blender-asset.js')):(root.FurnishArmchairBlenderAsset||require('../../projects/1601/assets/runtime/armchair-blender-asset.js')),M=root.FurnishStaticAssetModel||require('./static-asset-model.js');
 const g=M.build(T,A,{...f,h:P.height(f)},0);
 // Same small, offline procedural maps in the application and production preview.
 if(T.DataTexture&&g.children[0]?.material){
  function texture(size,pixel){const data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,v=pixel(x,y);data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;}const t=new T.DataTexture(data,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true;return t;}
  const grain=texture(128,(x,y)=>Math.round(230+12*Math.sin(x*.38+2*Math.sin(y*.055))+5*Math.sin(x*1.5+Math.sin(y*.11))));grain.colorSpace=T.SRGBColorSpace;
  const weave=profile==='berlin'?berlinWeave(T):texture(64,(x,y)=>Math.round(127+38*Math.sin(x*Math.PI/2)*Math.sin(y*Math.PI/2)+15*Math.sin(x*13+y*19)));
  // S05118's continuous hoop needs grain along the bend. A longest-axis planar
  // map puts crosswise stripes on its rear rail and side arms.
  const hoop=profile==='s05118'?new T.CatmullRomCurve3([[.282,.265],[.289,.225],[.296,.16],[.300,.04],[.293,-.11],[.260,-.215],[.16,-.272],[0,-.290],[-.16,-.272],[-.260,-.215],[-.293,-.11],[-.300,.04],[-.296,.16],[-.289,.225],[-.282,.265]].map(([x,z])=>new T.Vector3(x,0,z)),false,'catmullrom',.5).getPoints(224):null;
  const lengths=hoop?[0]:null;if(hoop)for(let i=1;i<hoop.length;i++)lengths[i]=lengths[i-1]+hoop[i].distanceTo(hoop[i-1]);
  function hoopUV(x,z){let distance=Infinity,result;for(let i=1;i<hoop.length;i++){const a=hoop[i-1],b=hoop[i],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz),t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(l*l))),px=x-a.x-t*dx,pz=z-a.z-t*dz,d=px*px+pz*pz;if(d<distance){distance=d;result=[(px*-dz+pz*dx)/l*18,(lengths[i-1]+t*l)*1.5];}}return result;}
  for(const m of g.children){const part=A.parts.find(p=>p.name===m.name),a=m.geometry.attributes.position.array,uv=[],back=m.name.startsWith('back-')||m.name.startsWith('waist-');
   if(profile==='berlin'&&m.name.startsWith('straight-arm-'))m.material.roughness=.64;
   if(profile==='berlin'&&m.name==='seat-front-rail'){
    if(!berlinRailGrains.has(T)){
     const filtered=texture(128,(x,y)=>{
      const across=x*Math.PI/64,along=y*Math.PI/64;
      const bands=8*across+1.4*Math.sin(2*across+.35*Math.sin(along))+.5*Math.sin(along);
      const fibers=21*across+.8*Math.sin(3*across+along);
      return Math.round(234+4*Math.sin(3*across+.32*Math.cos(along))+5*Math.sin(bands)-7*(.5+.5*Math.cos(fibers))**5);
     });
     filtered.colorSpace=T.SRGBColorSpace;
     filtered.magFilter=T.LinearFilter;filtered.minFilter=T.LinearMipmapLinearFilter;
     filtered.generateMipmaps=true;filtered.needsUpdate=true;
     berlinRailGrains.set(T,filtered);
    }
    m.geometry.setAttribute('uv',new T.Float32BufferAttribute(berlinFrontRailUV(m.geometry),2));
    m.material.map=berlinRailGrains.get(T);
    continue;
   }
   if(profile==='berlin'&&!part.recolor&&!m.name.includes('seam')){
    m.geometry.setAttribute('uv',new T.Float32BufferAttribute(berlinFabricUV(a),2));
    m.material.map=weave.color;m.material.normalMap=weave.normal;m.material.normalScale.set(.32,.32);
    continue;
   }
   const ranges=[0,1,2].map(k=>{const v=Array.from(a).filter((_,i)=>i%3===k);return Math.max(...v)-Math.min(...v);}),long=ranges.indexOf(Math.max(...ranges)),cross=long===0?2:0;
   for(let i=0;i<a.length;i+=3){if(hoop&&m.name==='wraparound-arm')uv.push(...hoopUV(a[i]*660/f.w,a[i+2]*660/f.d));else uv.push(part.recolor?a[i+cross]*4:a[i]*65,part.recolor?a[i+long]*1.5:a[i+(back?1:2)]*65);}
   m.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   if(part.recolor)m.material.map=grain;else if(profile!=='s05118'&&!m.name.includes('seam')){m.material.bumpMap=weave;m.material.bumpScale=.00045;}
  }
 }
 return g;
}
const api={supported,build};if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishArmchairModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
