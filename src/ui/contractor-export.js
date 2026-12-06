/* Vector print pages and downloadable CAD sheets share the same drawing set. */
(function(){
'use strict';
const C=FurnishContractorDrawings;
const P=FurnishPresentation;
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
 const m=set.manifest;
 const source=m?`<p id="drawing-source">${esc(m.planName)} · ${esc(m.caseName)} · ${esc(m.version||'当前方案快照')} · 图册号 D-${m.contentKey.slice(3)}<br>${esc(m.generatedAt)}</p>`:'';
 const manifest=m?`<script type="application/json" id="furnish-drawing-manifest">${JSON.stringify(m).replace(/</g,'\\u003c')}</script>`:'';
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
 ${source}<p>请选择 A4 横向、100% 比例并关闭页眉页脚。参照图签比例，现场以标注尺寸和复尺为准。</p><nav aria-label="图纸目录">${links}</nav></header><main>${sheets}</main>${manifest}</html>`;
}
function current(plan=FurnishProject.effectivePlan(PLAN,state)){
 const design=FurnishDesign.activeDesign(store,PLAN.id),caseName=design?.name||'当前布置';
 const sourceKey=P.documentKey(plan,state),release=state.presentation?.release;
 const generatedAt=new Date().toISOString();
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date(generatedAt));
 return C.withDelivery(C.drawingSet({base:PLAN,plan,work:state,design:caseName,date}),{
  planId:PLAN.id,planName:PLAN.name,caseId:design?.id??null,caseName,sourceKey,
  version:release?.sourceKey===sourceKey?release.label:null,generatedAt
 });
}
function open({onClose,initialSheet,initialFormat='html',reviewFirst=false,expandedReview,reviewFocus}={}){
 let plan,set;
 try{plan=FurnishProject.effectivePlan(PLAN,state);set=current(plan);}
 catch(error){toast(error.message);return false;}
 const m=set.manifest,work=snap(),origin=store,storeFile=store._repository?.file??null;
 const sameSource=()=>store===origin&&(store._repository?.file??null)===storeFile&&PLAN.id===m.planId
  &&(FurnishDesign.activeDesign(store,PLAN.id)?.id??null)===m.caseId
  &&(FurnishDesign.activeDesign(store,PLAN.id)?.name||'当前布置')===m.caseName&&snap()===work;
 const review=C.reviewBySheet(set.sheets,FurnishReadiness.collect(plan,state));
 const first=reviewFirst&&set.sheets.find(s=>review.bySheet.get(s.number).length);
 let selected=set.sheets.find(s=>s.number===initialSheet)||first||set.sheets[0],format=initialFormat,returning=true;
 let sheetItems=[];
 const generalItems=review.general;
 const refresh=()=>{
  const expandedReview={page:$('#contractor-page-review')?.open,general:$('#contractor-general-review')?.open};
  open({onClose,initialSheet:selected.number,initialFormat:format,expandedReview});return false;
 };
 function save(output){
  try{
   if(!sameSource())throw Error(tr('方案已变化，请刷新预览后再下载。','The design changed. Refresh the preview before downloading.'));
   const cad=output==='dxf',name=m.planName.replace(/[\\/:*?"<>|]/g,'_')+'-施工交底图册';
   download(name+(cad?'.dxf':'.html'),new Blob([cad?FurnishDXFExport.contractor(set):html(set)],{type:cad?'application/dxf':'text/html;charset=utf-8'}));
   if(!FurnishPresentationUI.rememberExport('contractor-'+output,m))toast(tr('图册已生成，本机无法保存本次对照记录。','The set was generated. This browser could not record it for comparison.'));
   return true;
  }catch(error){$('#contractor-error').textContent=error.message;return false;}
 }
 function render(){
  const previous=FurnishPresentationUI.lastExport('contractor-'+format);
  const changes=C.sheetChanges(m.sheets,previous?.sheets),removed=changes.filter(s=>s.status==='removed');
  const newCount=changes.filter(s=>s.status==='new').length,changed=changes.filter(s=>s.status==='changed').length;
  const stateText={new:tr('新增','New'),changed:tr('需重出','Reissue'),current:tr('一致','Current')};
  $('#contractor-comparison').textContent=previous
   ? (changed||newCount||removed.length
    ?tr(`${changed} 页需重出 · ${newCount} 页新增 · ${removed.length} 页已移除`,`${changed} to reissue · ${newCount} new · ${removed.length} removed`)
    :tr('与本机上次生成的图册一致','Matches the last set generated on this device'))+' · '+new Date(previous.generatedAt).toLocaleString()
   :tr('本机尚未生成此格式','This format has not been generated on this device');
  $('#contractor-sheet-list').innerHTML=changes.filter(s=>s.status!=='removed').map(s=>{
   const pending=review.bySheet.get(s.number).length;
   return `<button type="button" class="btn" data-drawing-sheet="${s.number}" data-sheet-status="${previous?s.status:'untracked'}" data-sheet-pending="${pending}" aria-pressed="${s.number===selected.number}"><span>${esc(s.number+' '+s.name)}</span><span class="contractor-sheet-meta">${pending?`<small class="sheet-pending">${tr(`${pending} 待确认`,`${pending} to review`)}</small>`:''}${previous?`<small>${stateText[s.status]}</small>`:''}</span></button>`;
  }).join('');
  sheetItems=review.bySheet.get(selected.number);
  $('#contractor-page-title').textContent=tr(`本页待确认 · ${sheetItems.length} 项`,`This sheet · ${sheetItems.length} to review`);
  $('#contractor-page-rows').innerHTML=FurnishReadiness.rows(sheetItems)||`<p class="project-note">${tr('当前没有关联到本图页的待确认项。','There are no open items linked to this sheet.')}</p>`;
  $('#contractor-removed').textContent=removed.length?tr('已移除图页 ','Removed sheets ')+removed.map(s=>s.number+' '+s.name).join('、'):'';
  $('#contractor-sheet-preview').innerHTML=svg(selected);
 }
 const releaseLabel=m.version||tr('当前方案快照','Current design snapshot');
 const obsolete=state.presentation?.release&&!m.version?tr('记录版本后已有变更','Changed since the recorded release'):'';
 openDialog({title:tr('施工交底图册','Contractor drawings'),wide:true,onClose:()=>{if(returning)onClose?.();},
  body:`<div class="contractor-preview">
   <div class="contractor-source"><p><strong>${esc(m.planName)} · ${esc(m.caseName)}</strong><br>${esc(releaseLabel)} · D-${m.contentKey.slice(3)}${obsolete?' · '+obsolete:''}</p>
   <button type="button" class="btn" id="contractor-release">${tr('记录交付版本','Record release')}</button></div>
   <p class="project-note contractor-review-total" role="status">${tr(`施工图待确认 ${review.total} 项 · 按图页或全案查看`,`${review.total} open drawing checks · review by sheet or project`)}</p>
   ${generalItems.length?`<details class="contractor-review" id="contractor-general-review"><summary>${tr(`全案待确认 · ${generalItems.length} 项`,`Project-wide · ${generalItems.length} to review`)}</summary><div id="contractor-general-rows" class="delivery-review-rows">${FurnishReadiness.rows(generalItems)}</div></details>`:''}
   <div class="contractor-compare"><label>${tr('对照本机上次生成','Compare with the last generated set')} <select id="contractor-format"><option value="html">${tr('打印图册','Printable set')}</option><option value="dxf">CAD</option></select></label><p id="contractor-comparison" role="status"></p></div>
   <div class="contractor-sheets"><nav id="contractor-sheet-list" aria-label="${tr('选择图页','Select a sheet')}"></nav><div class="contractor-sheet-content">
   <details class="contractor-review" id="contractor-page-review"><summary id="contractor-page-title"></summary><div id="contractor-page-rows" class="delivery-review-rows"></div></details>
   <div id="contractor-sheet-preview"></div></div></div>
   <p id="contractor-removed" class="project-note"></p><p id="contractor-error" class="project-error" role="alert"></p>
  </div>`,
  actions:[{label:onClose?tr('返回清单','Back to checklist'):tr('关闭','Close')},{label:tr('刷新预览','Refresh preview'),fn:refresh},{label:tr('下载 CAD 图册','Download CAD set'),fn:()=>save('dxf')},{label:tr('下载打印图册','Download printable set'),cls:'primary',fn:()=>save('html')}],
  onOpen:()=>{
   $('#contractor-format').value=format;
   $('#contractor-format').onchange=e=>{format=e.target.value;render();};
   $('#contractor-sheet-list').onclick=e=>{
    const option=e.target.closest('[data-drawing-sheet]');
    if(!option)return;
    selected=set.sheets.find(s=>s.number===option.dataset.drawingSheet);
    render();$('#contractor-sheet-list [aria-pressed="true"]').focus({preventScroll:true});
   };
   function bindReview(id,items){
    const container=$('#'+id);
    if(!container)return;
    container.onclick=e=>{
     const button=e.target.closest('[data-readiness-action]');
     if(!button)return;
     if(!sameSource()){refresh();return;}
     const item=items()[Number(button.dataset.readinessAction)];
     const expandedReview={page:$('#contractor-page-review').open,general:$('#contractor-general-review')?.open};
     const reviewFocus={id:button.dataset.objectId,kind:button.dataset.kind,container:id};
     returning=false;
     FurnishReadiness.follow(item,()=>open({onClose,initialSheet:selected.number,initialFormat:format,expandedReview,reviewFocus}),{returnLabel:'返回图页核对'});
    };
   }
   bindReview('contractor-page-rows',()=>sheetItems);
   bindReview('contractor-general-rows',()=>generalItems);
   $('#contractor-page-review').open=expandedReview?.page??!!(reviewFirst&&first);
   const general=$('#contractor-general-review');
   if(general)general.open=expandedReview?.general??(reviewFirst&&!first);
   $('#contractor-release').onclick=()=>{if(sameSource())FurnishPresentationUI.release(refresh);else refresh();};
   render();
  }
 });
 if(reviewFocus){
  const region=$('#'+reviewFocus.container);
  const row=[...region?.querySelectorAll('[data-readiness-action]')||[]].find(button=>button.dataset.objectId===reviewFocus.id&&button.dataset.kind===reviewFocus.kind);
  (row||region?.previousElementSibling||$('#contractor-sheet-list [aria-pressed="true"]'))?.focus({preventScroll:true});
 }
 return true;
}
window.FurnishContractorExport={html,current,open};
})();
