// Compute every candidate against the original selection. No partial writes.
(function(root){
 'use strict';
 const P=root.FurnishProducts||require('./product-rules.js');
 const G=root.FurnishGeometry||require('./layout-geometry.js');
 const D=root.FurnishDesign||require('./design-core.js');
 const Q=root.FurnishQuantity||require('./quantity.js');
 const describe=f=>f.name+' ('+f.id+')';
 function edit(items,{scope='each',key,raw,proportional=false,locked=f=>f.locked}){
  if(items.length<2||!['w','d','bottom'].includes(key))throw Error('请选择多件家具及修改范围');
  for(const f of items){
   if(locked(f))throw Error(describe(f)+' 已锁定');
   if(f.counterLink||f.laundryHostId||f.inventoryArray||f.paperArray||f.groupId)throw Error(describe(f)+' 有组合或宿主约束');
  }
  const box=G.groupBox(items),i=key==='w'?0:1,position=i?'cy':'cx',extent=box[i+2]-box[i];
  if(scope==='spacing'){
   if(key==='bottom')throw Error('请选择平面方向');
   const gap=Q.parse(raw,{min:0,max:20000});
   const sorted=items.map(f=>({f,b:G.groupBox([f])})).sort((a,b)=>a.b[i]-b.b[i]);
   let start=sorted[0].b[i];
   const moved=new Map();
   for(const {f,b} of sorted){
    moved.set(f,{...f,[position]:f[position]+start-b[i]});
    start+=b[i+2]-b[i]+gap;
   }
   return items.map(f=>moved.get(f));
  }
  if(scope==='group'){
   if(key==='bottom'||!extent)throw Error('选区尺寸不可调整');
   const ratio=Q.parse(raw,{base:extent,min:1,max:20000})/extent;
   const result=items.map(f=>{
    if(!P.editableFootprint(f)||f.rot%360||f.flip)throw Error(describe(f)+' 固定型号、旋转或镜像，无法按选区缩放');
    const next=D.resizeFurniture(f,{[key]:f[key]*ratio},'center');
    next[position]=box[i]+(f[position]-box[i])*ratio;
    return next;
   });
   const actual=G.groupBox(result);
   if(Math.abs(actual[i]-box[i])>.001||Math.abs(actual[i+2]-box[i]-extent*ratio)>.001)throw Error('无法保持固定边和目标尺寸');
   return result;
  }
  if(scope!=='each')throw Error('未知编辑范围');
  return items.map(f=>{
   try{
    if(key==='bottom'){
     if(P.bottomMode(f)!==P.bottomMode(items[0]))throw Error('离地基准不同');
     return P.editBottomHeight(f,Q.parse(raw,{base:P.bottomHeight(f),min:0,max:P.fields.mountHeight.max}));
    }
    if(!P.editableFootprint(f))throw Error('请按型号单独调整尺寸');
    const value=Q.parse(raw,{base:f[key],min:P.footprintMinimum(f,key),max:20000});
    const other=i?'w':'d';
    return D.resizeFurniture(f,{[key]:value,...(proportional?{[other]:f[other]*value/f[key]}:{})});
   }catch(e){throw Error(describe(f)+' · '+e.message);}
  });
 }
 if(typeof module==='object'&&module.exports)module.exports={edit};else root.FurnishSelectionValues={edit};
})(globalThis);
