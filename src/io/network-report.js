// Read-only snapshots. Fiber is a report annotation, never a copper route.
(function(root){
'use strict';
const E=root.FurnishElectrical||require('../core/electrical-core.js');
const ink='#16364a',blue='#155dc2',orange='#ba4805',green='#006f60';
const escape=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const metres=n=>Number.isFinite(n)?(n/1000).toFixed(2)+' 米':'待核';
function analyze(plan,work,title){
 const byId=new Map(work.furniture.map(f=>[f.id,f]));
 const panels=new Map(E.points(work,plan).map(p=>[p.id,p]));
 const marks=new Map();
 const rows=(work.wireRoutes||[]).filter(r=>r.kind==='network').map((r,i)=>{
  const g=E.routeGeometry(r,plan,work.furniture,byId);
  const labels=[];
  r.points.forEach((pt,k)=>{
   const id=pt.furnitureId,f=byId.get(id),panel=panels.get(id);
   if(!id){
    if(!k||k===r.points.length-1)labels.push('自由端');
    return;
   }
   const label=panel?.number||(pt.jack!=null?'交换机':f?.type==='electrical_box_weak'?'弱电箱':f?.name||'待核');
   labels.push(label+(pt.jack!=null?' '+pt.jack+' 口':''));
   if(f)marks.set(id,{x:f.cx,y:f.cy,label});
  });
  return {name:r.name||'网线 '+(i+1),labels,length:g.length,path:g.path};
 });
 for(const f of work.furniture){
  const label=f.type.startsWith('router_')?'路由器':f.type.startsWith('switch_tplink_')?'交换机':null;
  if(label)marks.set(f.id,{x:f.cx,y:f.cy,label});
 }
 const total=rows.length&&rows.every(r=>Number.isFinite(r.length))?rows.reduce((s,r)=>s+r.length,0):null;
 return {title,plan,rows,total,marks:[...marks.values()]};
}
const box=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
function text(x,y,value,size=26,color=ink,width=960){
 const s=String(value),len=Array.from(s).reduce((n,c)=>n+(c.charCodeAt(0)<128 ? .61 : 1),0)*size;
 return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" ${len>width?'textLength="'+width+'" lengthAdjust="spacingAndGlyphs"':''}>${escape(s)}</text>`;
}
function line(points,color,width,dash=''){
 return '<polyline points="'+points.map(p=>p.join(',')).join(' ')+'" stroke="'+color+'" stroke-width="'+width+'" stroke-linejoin="round" fill="none" stroke-dasharray="'+dash+'"/>';
}
function mapSheet(data,fiber,bounds){
 const {plan,rows,marks}=data;
 const scale=Math.min(884/bounds.w,796/bounds.h);
 const X=x=>500+(x-bounds.x-bounds.w/2)*scale,Y=y=>557+(y-bounds.y-bounds.h/2)*scale;
 let s=box(36,134,928,850,'#f3f6f6');
 for(const room of plan.rooms||[]){
  if(room.poly)s+='<polygon fill="#e0eee8" points="'+room.poly.map(([x,y])=>X(x)+','+Y(y)).join(' ')+'"/>';
 }
 for(const [x,y,u,v] of plan.walls||[])s+=box(X(x),Y(y),(u-x)*scale,(v-y)*scale,'#82949d');
 for(const room of plan.rooms||[])if(room.at)s+=text(X(room.at[0])-24,Y(room.at[1]),room.name,23,'#516874',115);
 for(const r of rows)s+=line(r.path.map(p=>[X(p.x),Y(p.y)]),r.length===null?'#925679':blue,3);
 if(fiber.length)s+=line(fiber,orange,7,'13 8');
 const used=(plan.rooms||[]).filter(r=>r.at).map(r=>({a:X(r.at[0])-24,b:Y(r.at[1])-24,w:Math.min(115,r.name.length*24)}));
 let count=0;
 function pin(x,y,label,color){
  const w=Math.min(184,24+label.length*23);
  let a,b;
  for(let i=0;i<40;i++){
   a=Math.max(42,Math.min(955-w,x+((x<500)!==!!(i%2)?19:-19-w)));
   b=y-19+(i%4<2?1:-1)*Math.floor((i+2)/4)*43;
   if(b>=136&&b<=943&&!used.some(r=>a<r.a+r.w&&a+w>r.a&&Math.abs(b-r.b)<41))break;
  }
  if(b>=136&&b<=943&&count<36){
   count++;used.push({a,b,w});
   s+=line([[x,y],[a+w/2,b+19]],color,2)+box(a,b,w,38,color)+text(a+9,b+27,label,23,'white',w-18);
  }
  s+='<circle cx="'+x+'" cy="'+y+'" r="7" fill="'+color+'" stroke="white" stroke-width="2"/>';
 }
 if(fiber.length)pin(...fiber[0],'原弱电箱',orange);
 if(fiber.length>1)pin(...fiber.at(-1),'光猫',orange);
 for(const m of marks)pin(X(m.x),Y(m.y),m.label,blue);
 s+=text(45,1031,'蓝实线  网线及关联点位',26,blue)+text(520,1031,fiber.length>1?'橙虚线  光纤拟走向':'光纤走向待标注',26,orange);
 s+=text(45,1100,rows.length+' 条网线　合计 '+metres(data.total),35,green);
 if(data.total===null)s+=text(45,1150,rows.length?'紫线需复核端点或折返，暂不比较总长。':'本方案没有网线记录，不能按零米比较。',26,'#925679');
 else s+=text(45,1150,'按三维路径统计，含已画的跳线和备用线，不含光纤及施工余量。',24);
 return s+text(45,1230,'现场确认',30,green)+text(45,1280,'□ 光纤可换线　　□ 插座常供电　　□ 合盖散热　　□ 检修不夹线')+
  text(45,1340,'示意图仅供沟通。密集点位请结合接线表和现场尺寸核对。',23);
}
function sheets(items,paths,bounds,notes=[]){
 const pages=[];
 const add=(title,body)=>pages.push([title,body]);
 if(items.length===2){
  const [a,b]=items,valid=a.total!==null&&b.total!==null;
  let body='';
  items.forEach((d,i)=>{
   const y=160+i*230;
   body+=box(42,y,916,205,'#e4f1ed')+text(68,y+64,d.title,32,ink,850)+text(68,y+146,d.rows.length+' 条网线　'+metres(d.total),44,green);
  });
  const diff=valid?Math.round(Math.abs(a.total-b.total)):null;
  body+=text(46,700,!valid?'线路不完整，暂不比较总长':!diff?'两个方案的网线总长相同':(a.total<b.total?'第一项':'第二项')+'少用约 '+metres(diff)+' 网线',36,blue);
  body+=text(46,764,'请核对两边的用途和终点。少画一根线也会缩短总长。',26);
  ['布线　光纤从哪里引入？备用线能否到达需要的位置？','供电　关掉影音设备后，光猫和路由器还能供电吗？','散热　关门运行后，柜内温度符合设备要求吗？','检修　插上适配器后能关门吗？换线时需要拆柜吗？','扩展　还有空网口、插位和放新设备的空间吗？'].forEach((v,i)=>body+=text(46,945+i*88,v,28));
  notes.forEach((v,i)=>{if(v)body+=text(46,822+i*48,v,26,green,915);});
  add('网络布线对比',body);
 }
 for(const d of items){
  add(d.title,mapSheet(d,paths.get(d)||[],bounds));
  for(let k=0;k<d.rows.length;k+=10){
   let s=text(45,170,'网线名称及连接点（按绘制顺序）',27,green)+text(811,170,'路径长度',26,green);
   d.rows.slice(k,k+10).forEach((r,j)=>{
    const y=200+j*110;
    s+=box(42,y,918,102,j%2?'#f6f8f8':'#e8f1ee')+text(60,y+39,r.name,27,ink,725)+text(806,y+39,metres(r.length),25,blue,144)+text(60,y+80,r.labels.join(' — '),24,green,876);
   });
   add(d.title+' · 接线表',s+text(45,1350,'自由端表示未绑定设备的线端。施工时请两端贴号、逐根测通。',24));
  }
 }
 return pages.map(([title,body],i)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1414" width="2000" height="2828" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-weight="600">${box(0,0,1000,1414,'white')+text(44,83,title,39,ink,780)+text(853,81,(i+1)+' / '+pages.length,26,green,125)+body}</svg>`);
}
const api={analyze,sheets};
if(typeof module==='object'&&module.exports)module.exports=api;
root.FurnishNetworkReport=api;
})(globalThis);

function openNetworkReport(){
 const active=FurnishDesign.activeDesign(store,PLAN.id);
 const choices=editableDesignRows().map((d,i)=>({title:'方案 '+(i+1)+' · '+d.name,work:d.id===active?.id?state:d.work}));
 if(!active)choices.unshift({title:'当前布置',work:state});
 // Keep annotations in one coordinate system when switching comparisons.
 const bounds={...PLAN.bounds};
 for(const {work} of choices){
  if(!work.architecture)continue;
  const b=FurnishProject.effectivePlan(PLAN,work).bounds;
  const x=Math.min(bounds.x,b.x),y=Math.min(bounds.y,b.y);
  bounds.w=Math.max(bounds.x+bounds.w,b.x+b.w)-x;
  bounds.h=Math.max(bounds.y+bounds.h,b.y+b.h)-y;
  bounds.x=x;bounds.y=y;
 }
 const initial=choices.findIndex(d=>d.work===state);
 const options=choices.map((d,i)=>`<option value="${i}">${esc(d.title)}</option>`).join('');
 const paths=new Map(),cache=new Map();
 function get(i){
  const d=choices[i];
  if(!cache.has(i))cache.set(i,FurnishNetworkReport.analyze(FurnishProject.effectivePlan(PLAN,d.work),d.work,d.title));
  return cache.get(i);
 }
 openDialog({wide:true,title:'网络分析报告 · '+PLAN.name,body:`
  <div id="net-report">
   <label>查看 <select id="net-first">${options}</select></label>
   <label>对比 <select id="net-second"><option value="">不对比</option>${options}</select></label>
   <div id="net-notes" hidden>
    <p>补充到对比首页（可选，关闭后清除）</p>
    <input style="width:100%" maxlength="42" aria-label="建议" placeholder="建议选哪个方案？主要原因是什么？">
    <input style="width:100%" maxlength="42" aria-label="待确认" placeholder="哪些条件需要现场确认？">
   </div>
   <p>在每张户型图上依次点原弱电箱、转弯处和光猫。标注仅用于本次报告，关闭后清除。</p>
   <div id="net-pages"></div>
  </div>`,actions:[{label:'关闭'},{label:'导出可打印报告 HTML',cls:'primary',fn:()=>{
   const doc='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>网络分析报告 · '+esc(PLAN.name)+'</title><style>@page{size:A4;margin:0}body{margin:auto;max-width:900px;background:#eee}svg{display:block;width:100%;height:auto;break-after:page}svg:last-child{break-after:auto}button{padding:12px;font-size:18px}@media print{button{display:none}svg{width:209mm}}</style><button onclick="window.print()">打印或另存为 PDF</button>'+pages.join('')+'</html>';
   download('网络分析报告.html',new Blob([doc],{type:'text/html;charset=utf-8'}));return false;
  }}]});
 let pages=[];
 const first=$('#net-first'),second=$('#net-second'),host=$('#net-pages');
 first.value=String(initial);
 function render(){
  const items=[get(first.value)];
  if(second.value===first.value)second.value='';
  if(second.value)items.push(get(second.value));
  const maps=new Map();
  let n=items.length-1;
  for(const d of items){maps.set(n,d);n+=1+Math.ceil(d.rows.length/10);}
  const notes=$('#net-notes');
  notes.hidden=items.length!==2;
  pages=FurnishNetworkReport.sheets(items,paths,bounds,notes.hidden?[]:Array.from(notes.querySelectorAll('input'),i=>i.value));
  host.innerHTML=pages.map((svg,i)=>`<div style="margin:14px auto;max-width:680px">
   <button class="btn" data-png="${i}">第 ${i+1} 页 · 高清 PNG</button>
   ${maps.has(i)?'<button class="btn" data-back="'+i+'">撤回光纤点</button>':''}
   <div style="margin-top:8px">${svg}</div></div>`).join('');
  host.querySelectorAll('svg').forEach((svg,i)=>{
   svg.style.cssText='display:block;width:100%;height:auto';
   const d=maps.get(i);
   if(!d)return;
   svg.style.cursor='crosshair';
   const path=paths.get(d)||[];
   svg.onclick=e=>{
    const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    if(x<36||x>964||y<134||y>984)return;
    path.push([x,y]);paths.set(d,path);render();
   };
   host.querySelector('[data-back="'+i+'"]').onclick=()=>{path.pop();render();};
  });
 }
 first.onchange=second.onchange=()=>{
  for(const field of $('#net-notes').querySelectorAll('input'))field.value='';
  render();
 };
 $('#net-notes').oninput=render;
 host.onclick=async e=>{
  const i=e.target.dataset.png;
  if(i===undefined)return;
  const url=URL.createObjectURL(new Blob([pages[i]],{type:'image/svg+xml'}));
  try{
   const img=new Image();img.src=url;await img.decode();
   const canvas=document.createElement('canvas');canvas.width=2000;canvas.height=2828;
   canvas.getContext('2d').drawImage(img,0,0);
   canvas.toBlob(blob=>blob?download('网络报告-'+(+i+1)+'.png',blob):toast('图片导出失败'));
  }catch{toast('图片导出失败');}finally{URL.revokeObjectURL(url);}
 };
 render();
}
