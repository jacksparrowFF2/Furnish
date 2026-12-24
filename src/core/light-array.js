/* Compare centred downlight grids without mutating the active design. */
(function(root){
'use strict';
const G=root.FurnishGeometry||require('./layout-geometry.js'),P=root.FurnishProducts||require('./product-rules.js'),
 Project=root.FurnishProject||require('./project-core.js'),C=root.FurnishCeiling||require('./ceiling-core.js'),
 D=root.FurnishDesign||require('./design-core.js');
function axis(lo,hi,count,gap,pitch){
 if(hi-lo<gap*2)return [];
 const step=pitch||((hi-lo-2*gap)/Math.max(1,count-1));
 if(step*(count-1)>hi-lo-2*gap+.001||count>1&&step<100)return [];
 return Array.from({length:count},(_,i)=>Math.round((lo+hi+(2*i-count+1)*step)/2));
}
function estimate(samples,fixtures,plane){
 const lamps=fixtures.map(f=>{
  const spec=P.downlightSpec(f),cos=Math.cos(spec.beam*Math.PI/360);
  return {x:f.cx,y:f.cy,h:(f.z-plane)/1000,cos,cd:(spec.lumens??spec.previewLumens)/(2*Math.PI*(1-cos))};
 });
 const values=samples.map(([x,y])=>lamps.reduce((sum,l)=>{
  const d=Math.hypot((x-l.x)/1000,(y-l.y)/1000,l.h);
  return l.h>0&&l.h/d>=l.cos?sum+l.cd*l.h/d**3:sum;
 },0));
 const mean=values.reduce((a,b)=>a+b,0)/values.length;
 return {mean,uniformity:mean?Math.min(...values)/mean:0,values};
}
function compare(plan,work,room,config,create){
 const {cols,rows,gap,dx,dy,plane,mount,target}=config;
 if(![cols,rows,gap,dx,dy,plane,mount,target].every(Number.isInteger)||cols<1||rows<1||cols>8||rows>8||cols*rows>36||
  gap<50||dx<0||dy<0||plane<0||mount<=plane||mount>20000||target<1)throw Error('请核对整数参数，每轴最多 8 盏、共 36 盏，灯底须高于工作面。');
 const [x,y,X,Y]=G.bbox(room.poly),samples=[],existing=work.furniture;
 for(let i=0;i<16;i++)for(let j=0;j<16;j++){
  const a=x+(i+.5)*(X-x)/16,b=y+(j+.5)*(Y-y)/16;
  if(G.inPoly(a,b,room.poly))samples.push([a,b]);
 }
 if(!samples.length)throw Error('房间过小或轮廓过窄，无法取样');
 const flat=plan.ceilings?.items?.some(c=>c.kind==='flat'&&samples.some(([a,b])=>G.inPoly(a,b,c.polygon)));
 const prior=existing.filter(f=>P.downlightSpec(f)&&G.inPoly(f.cx,f.cy,room.poly)).map(f=>({...f,z:D.furnitureVerticalBounds(f,plan,existing)?.bottom})).filter(f=>Number.isFinite(f.z));
 const variants=[['指定阵列',cols,rows,gap],['向内收拢',cols,rows,gap+150],
  ['调整数量',cols,rows*cols+cols<=36&&rows<8?rows+1:Math.max(1,rows-1),gap]];
 const seen=new Set(),result=[];
 for(const [name,n,m,margin] of variants){
  const xs=axis(x,X,n,margin,dx),ys=axis(y,Y,m,margin,dy),key=JSON.stringify([xs,ys]);
  if(seen.has(key)||!xs.length||!ys.length)continue;
  seen.add(key);
  const proposed=[],rejected=[],fixtures=[];
  for(const cx of xs)for(const cy of ys){
   const f=create(cx,cy);
   if(!G.corners(f).every(([a,b])=>G.inPoly(a,b,room.poly))){rejected.push({cx,cy,reason:'超出房间'});continue;}
   if(flat){
    try{f.mountHeight=C.fitDownlight(plan,f,existing);}
    catch(e){rejected.push({cx,cy,reason:e.message});continue;}
   }else f.mountHeight=mount;
   const bounds=D.furnitureVerticalBounds(f,plan,existing);
   if(!bounds||bounds.bottom<=plane||bounds.top>(room.ceilingHeight??plan.ceilingHeight)){
    rejected.push({cx,cy,reason:'高度未知、低于工作面或超出层高'});continue;
   }
   proposed.push(f);
   fixtures.push({...f,z:bounds.bottom});
  }
  const ids=new Set(proposed.map(f=>f.id)),blocked=new Map();
  if(ids.size){
   const furniture=existing.concat(proposed);
   for(const issue of Project.spaceCheck({...plan,furniture},furniture,{focusIds:[...ids],scanPassages:false}))
    for(const id of [issue.id,issue.otherId])if(ids.has(id))blocked.set(id,issue.message);
  }
  for(const f of proposed)if(blocked.has(f.id))rejected.push({cx:f.cx,cy:f.cy,reason:blocked.get(f.id)});
  const items=proposed.filter(f=>!blocked.has(f.id));
  const stats=estimate(samples,prior.concat(fixtures.filter(f=>!blocked.has(f.id))),plane);
  const score=Math.abs(stats.mean-target)/target+.5*(1-stats.uniformity)+rejected.length/(n*m);
  result.push({name,items,rejected,flat,prior:prior.length,samples,...stats,score,watts:items.reduce((sum,f)=>sum+P.downlightSpec(f).watts,0)});
 }
 if(!result.length)throw Error('当前间距或离墙距离放不下阵列，请减少数量或缩小间距。');
 return result.sort((a,b)=>Number(!a.items.length)-Number(!b.items.length)||a.score-b.score);
}
const api={compare,estimate};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishLightArray=api;
})(globalThis);
