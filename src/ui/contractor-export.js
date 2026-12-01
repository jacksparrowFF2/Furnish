/* Vector print pages and downloadable CAD sheets share the same drawing set. */
(function(){
'use strict';
const C=FurnishContractorDrawings;
const n=v=>Number(v.toFixed(4));
function svg(sheet){
 const {w,h}=C.page;
 const shapes=sheet.entities.map(e=>{
  const [color,,weight]=C.palette[e.layer];
  if(e.points){
   const tag=e.closed?'polygon':'polyline',points=e.points.map(p=>p.map(n).join(',')).join(' ');
   return `<${tag} points="${points}" stroke="${color}" stroke-width="${weight/100}" fill="none"${e.dashed?' stroke-dasharray="2.1 1.1"':''}/>`;
  }
  const center=e.align!=='left',x=n(e.at[0]),y=n(e.at[1]+(e.align==='center'?e.size*.35:e.align==='above'?-.6:0));
  const font=e.font==='song'?'song':e.font==='hei'?'hei':'';
  return `<text x="${x}" y="${y}" text-anchor="${center?'middle':'start'}" font-size="${e.size}" fill="${color}" class="${font}"${e.angle?` transform="rotate(${e.angle} ${x} ${n(e.at[1])})"`:''}${e.halo?' stroke="white" stroke-width=".48" paint-order="stroke" stroke-linejoin="round"':''}>${esc(e.value)}</text>`;
 }).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(sheet.number+' '+sheet.name)}">${shapes}</svg>`;
}
function html(set){
 const sheets=set.sheets.map(s=>`<section id="${s.number}" aria-label="${esc(s.number+' '+s.name)}">${svg(s)}</section>`).join('');
 const links=set.sheets.map(s=>`<a href="#${s.number}">${esc(s.number+' '+s.name)}</a>`).join('');
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(set.title)}</title>
 <style>
 *{box-sizing:border-box}body{margin:0;background:#edf1f4;color:#17283a;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
 header{max-width:1240px;margin:auto;padding:24px 24px 2px}h1{font-size:25px;margin:0 0 12px}p{margin:8px 0 12px}
 nav{display:flex;flex-wrap:wrap;gap:8px 16px}a{color:#174e7b}button{font:inherit;padding:6px 12px;cursor:pointer}
 section{max-width:1200px;margin:20px auto;background:white;padding:12px;box-shadow:0 2px 12px #17283a22;scroll-margin:12px}svg{display:block;width:100%;height:auto}
 .song{font-family:SimSun,NSimSun,"Songti SC","Noto Serif CJK SC",serif}.hei{font-family:SimHei,"Heiti SC","Noto Sans CJK SC",sans-serif}
 @page{size:A4 landscape;margin:0}
 @media print{body{background:white}header{display:none}section{box-shadow:none;padding:0;margin:0;max-width:none;width:297mm;height:209.5mm;break-inside:avoid}section+section{break-before:page}svg{width:297mm;height:210mm;overflow:visible}}
 </style>
 <header><h1>${esc(set.title)}</h1><button type="button" onclick="window.print()">打印或另存为 PDF</button>
 <p>请选择 A4 横向、100% 比例并关闭页眉页脚。参照图签比例，现场以标注尺寸和复尺为准。</p><nav aria-label="图纸目录">${links}</nav></header><main>${sheets}</main></html>`;
}
function current(){
 const plan=FurnishProject.effectivePlan(PLAN,state);
 return C.drawingSet({base:PLAN,plan,work:state,design:FurnishDesign.activeDesign(store,PLAN.id)?.name});
}
function open(){
 function save(cad){
  try{
   const set=current(),name=PLAN.name.replace(/[\\/:*?"<>|]/g,'_')+'-施工交底图册';
   download(name+(cad?'.dxf':'.html'),new Blob([cad?FurnishDXFExport.contractor(set):html(set)],{type:cad?'application/dxf':'text/html;charset=utf-8'}));
   return true;
  }catch(error){toast(error.message);return false;}
 }
 openDialog({title:tr('导出施工交底图册','Export contractor drawings'),body:`<p>${tr('按参考 DWG 生成十张专业主图，家私与插座明细随后附页。DXF 在模型空间从左到右排图；打开 HTML 可按 A4 横向打印或另存 PDF。','Exports ten reference-style plan sheets followed by furniture and outlet schedules. The DXF is arranged left to right in model space. Open the HTML to print or save an A4 landscape PDF.')}</p><p>${tr('给排水接口可通过「文字标注」添加；灯具连线图读取已保存的按键控制和双控关系。','Add plumbing connections through Text notes. The lighting control sheet uses saved button actions and two-way control links.')}</p>`,
  actions:[{label:tr('取消','Cancel')},{label:tr('下载 CAD 图册','Download CAD set'),fn:()=>save(true)},{label:tr('下载打印图册','Download printable set'),cls:'primary',fn:()=>save(false)}]});
}
window.FurnishContractorExport={html,current,open};
})();
