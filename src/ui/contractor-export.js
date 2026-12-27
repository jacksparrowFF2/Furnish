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
   if(e.filled)return `<polygon points="${e.points.map(p=>p.map(n).join(',')).join(' ')}" fill="${color}"/>`;
   const tag=e.closed?'polygon':'polyline',points=e.points.map(p=>p.map(n).join(',')).join(' ');
   return `<${tag} points="${points}" stroke="${color}" stroke-width="${weight/100}" fill="none"${e.dashed?' stroke-dasharray="2.1 1.1"':''}/>`;
  }
  const center=e.align!=='left',x=n(e.at[0]),y=n(e.at[1]+(e.align==='center'?e.size*.35:e.align==='above'?-.6:0));
  const font=e.font==='song'?'song':e.font==='hei'?'hei':'';
  return `<text x="${x}" y="${y}" text-anchor="${center?'middle':'start'}" font-size="${e.size}" fill="${color}" class="${font}"${e.layer.startsWith('OUTLET_')?' font-weight="600"':''}${e.angle?` transform="rotate(${e.angle} ${x} ${n(e.at[1])})"`:''}${e.halo?' stroke="white" stroke-width=".48" paint-order="stroke" stroke-linejoin="round"':''}>${esc(e.value)}</text>`;
 }).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(sheet.number+' '+sheet.name)}">${shapes}</svg>`;
}
function html(set){
 const large=set.sheets[0]?.paper==='A3',paper=large?'A3':'A4',w=large?420:297,h=large?297:210;
 // Electrical exports keep the nominal scale of every A3 panel on
 // one continuous sheet. Single-page downloads and the A4 book stay paged.
 const joined=large&&set.sheets.length>1;
 const layout=joined?(w*set.sheets.length)+'mm '+h+'mm':paper+' landscape';
 const printSize=joined?(w*set.sheets.length)+' × '+h+' mm':paper+' 横向';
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
 .song{font-family:SimSun,NSimSun,"Songti SC","Noto Serif CJK SC",serif}.hei{white-space:pre;font-family:SimHei,"Heiti SC","Noto Sans CJK SC",sans-serif}
 @page{size:${layout};margin:0}
 @media print{body{background:white}header{display:none}section{box-shadow:none;padding:0;margin:0;max-width:none;width:${w}mm;height:${h-.5}mm;break-inside:avoid}${joined?'main{display:flex}section{flex:none}':'section+section{break-before:page}'}svg{width:${w}mm;height:${h}mm;overflow:visible}}
 </style>
 <header><h1>${esc(set.title)}</h1><button type="button" onclick="window.print()">打印或另存为 PDF</button>
 ${source}<p>请选择 ${printSize}、100% 比例并关闭页眉页脚。参照图签比例，现场以标注尺寸和复尺为准。</p><nav aria-label="图纸目录">${links}</nav></header><main>${sheets}</main>${manifest}</html>`;
}
function current(plan=FurnishProject.effectivePlan(PLAN,state),electrical=false){
 const design=FurnishDesign.activeDesign(store,PLAN.id),caseName=design?.name||'当前布置';
 const sourceKey=P.documentKey(plan,state),release=state.presentation?.release;
 const generatedAt=new Date().toISOString();
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date(generatedAt));
 return C.withDelivery((electrical?C.electricalSet:C.drawingSet)({base:PLAN,plan,work:state,design:caseName,date,
  original:store.customPlans?.find(d=>d.id===PLAN.id)}),{
  planId:PLAN.id,planName:PLAN.name,caseId:design?.id??null,caseName,sourceKey,
  version:release?.sourceKey===sourceKey?release.label:null,generatedAt
 });
}
const workspace=document.createElement('main');
workspace.id='delivery-workspace';
workspace.hidden=true;
$('#view-workspace').before(workspace);
let workspaceView;

function open({onClose,initialSheet,initialFormat,zoom='100',expandedReview,reviewFocus,thumbnails=false,picks=[],singlePage=false,electrical=false,inline=false}={}){
 let plan,set;
 try{plan=FurnishProject.effectivePlan(PLAN,state);set=current(plan,electrical);}
 catch(error){
  if(inline){
   workspaceView=null;
   workspace.innerHTML=`<p class="project-error" role="alert">${esc(error.message)}</p><button type="button" class="btn" id="contractor-refresh">${tr('重试预览','Retry preview')}</button>`;
   workspace.querySelector('button').onclick=()=>open({inline:true,electrical});
  }else toast(error.message);
  return false;
 }
 const picked=new Set(picks.filter(number=>set.sheets.some(s=>s.number===number)));
 const outputPages=single=>single?[selected]:picked.size?set.sheets.filter(s=>picked.has(s.number)):set.sheets;
 const m=set.manifest,work=snap(),origin=store,storeFile=store._repository?.file??null;
 const sameProject=()=>store===origin&&(store._repository?.file??null)===storeFile&&PLAN.id===m.planId
  &&(FurnishDesign.activeDesign(store,PLAN.id)?.id??null)===m.caseId;
 const sameSource=()=>sameProject()&&(FurnishDesign.activeDesign(store,PLAN.id)?.name||'当前布置')===m.caseName&&snap()===work;
 const review=C.reviewBySheet(set.sheets,FurnishReadiness.collect(plan,state));
 const first=set.sheets.find(s=>review.bySheet.get(s.number).length);
 const receipt=output=>(electrical?'contractor-electrical-':'contractor-')+output;
 const desktopDwg=typeof window.FurnishDXFEditor?.exportDwg==='function';
 const lastPrint=FurnishPresentationUI.lastExport(receipt('html'));
 let format=initialFormat||(!lastPrint&&FurnishPresentationUI.lastExport(receipt('dxf'))?'dxf':'html');
 const last=FurnishPresentationUI.lastExport(receipt(format));
 const firstChanged=last&&C.sheetChanges(m.sheets,last.sheets).find(s=>s.status==='changed'||s.status==='new');
 let selected=set.sheets.find(s=>s.number===initialSheet)||(inline&&first)
  ||(inline&&firstChanged&&set.sheets.find(s=>s.number===firstChanged.number))||set.sheets[0],returning=true;
 let sheetItems=[],suspended=false,comparisonKey;
 const generalItems=review.general;
 const root=inline?workspace:$('#dlgBody'),find=selector=>root.querySelector(selector);
 const view={sameProject,update:()=>{
  if(suspended)return;
  if(!sameSource())refresh();
  else if(comparisonKey!==receiptKey())render();
 }};
 function options(){
  return {onClose,inline,electrical,initialSheet:selected.number,initialFormat:format,zoom,thumbnails,picks:[...picked],singlePage:!!find('#contractor-single')?.checked,
   expandedReview:{general:find('#contractor-general-review')?.open,page:find('#contractor-page-review')?.open}};
 }
 function refresh(){
  open(options());
  return false;
 }
 function exportName(){
  return m.planName.replace(/[\\/:*?"<>|]/g,'_')+(electrical?'-灯控与电位':'-施工交底图册');
 }
 async function saveDwg(single){
  const button=find('#contractor-dwg');
  if(button.disabled)return;
  const sheet=selected,pages=outputPages(single),partial=single||!!picked.size;
  button.disabled=true;
  find('#contractor-error').textContent='';
  try{
   if(!sameSource())throw Error('方案已变化，请刷新预览');
   const sheets=pages.map(({entities,paper})=>({entities,paper}));
   const bytes=await window.FurnishDXFEditor.exportDwg({sheets,ratio:set.ratio});
   if(!button.isConnected)return;
   if(!sameSource())throw Error('方案已变化，请重新导出');
   download(exportName()+(single?'-'+sheet.number:partial?'-选页':'')+'.dwg',new Blob([bytes],{type:'application/acad'}));
   if(!partial)record('dwg',{...m,generatedAt:new Date().toISOString()});
  }catch(error){if(button.isConnected)find('#contractor-error').textContent=error.message;}
  finally{button.disabled=false;}
 }
 function save(output,single=false){
  try{
   if(!sameSource())throw Error(tr('方案已变化，请刷新预览后再下载。','The design changed. Refresh the preview before downloading.'));
   const cad=output==='dxf',name=exportName()+(single?'-'+selected.number:picked.size?'-选页':'');
   const manifest={...m,generatedAt:new Date().toISOString()},outputSet={...set,manifest};
   if(single||picked.size){
    outputSet.sheets=outputPages(single);
    manifest.sheets=m.sheets.filter(s=>outputSet.sheets.some(page=>page.number===s.number));
   }
   download(name+(cad?'.dxf':'.html'),new Blob([cad?FurnishDXFExport.contractor(outputSet):html(outputSet)],{type:cad?'application/dxf':'text/html;charset=utf-8'}));
   if(!single&&!picked.size)record(output,manifest);
   return true;
  }catch(error){find('#contractor-error').textContent=error.message;return false;}
 }
 function record(output,manifest){
   if(!FurnishPresentationUI.rememberExport(receipt(output),manifest))toast(tr('图册已生成，本机无法保存本次对照记录。','The set was generated. This browser could not record it for comparison.'));
   if(inline){
    format=output;
    find('#contractor-format').value=format;
    find('#contractor-error').textContent='';
    render();
   }
 }
 function receiptKey(){return JSON.stringify(FurnishPresentationUI.lastExport(receipt(format)));}
 function nextPending(){
  const index=set.sheets.indexOf(selected);
  return [...set.sheets.slice(index+1),...set.sheets.slice(0,index)].find(s=>review.bySheet.get(s.number).length);
 }
 function showSheet(sheet){
  selected=sheet;render();
  find('#contractor-sheet-preview').scrollTo(0,0);
  const button=find('#contractor-sheet-list [aria-pressed="true"]');
  button.scrollIntoView({block:'nearest'});
  button.focus({preventScroll:true});
 }
 function render(){
  const previous=FurnishPresentationUI.lastExport(receipt(format));
  comparisonKey=JSON.stringify(previous);
  const changes=C.sheetChanges(m.sheets,previous?.sheets),removed=changes.filter(s=>s.status==='removed');
  const newCount=changes.filter(s=>s.status==='new').length,changed=changes.filter(s=>s.status==='changed').length;
  const stateText={new:tr('新增','New'),changed:tr('需重出','Reissue'),current:tr('一致','Current')};
  find('#contractor-comparison').textContent=previous
   ? (changed||newCount||removed.length
    ?tr(`${changed} 页需重出 · ${newCount} 页新增 · ${removed.length} 页已移除`,`${changed} to reissue · ${newCount} new · ${removed.length} removed`)
    :tr('与本机上次生成的图册一致','Matches the last set generated on this device'))+' · '+new Date(previous.generatedAt).toLocaleString()
   :tr('本机尚未生成此格式','This format has not been generated on this device');
  const list=find('#contractor-sheet-list');
  const focused=list.contains(document.activeElement)&&document.activeElement.dataset.drawingSheet;
  list.innerHTML=changes.filter(s=>s.status!=='removed').map(s=>{
   const pending=review.bySheet.get(s.number).length;
   return `<button type="button" class="btn" data-drawing-sheet="${s.number}" data-sheet-status="${previous?s.status:'untracked'}" data-sheet-pending="${pending}" aria-pressed="${s.number===selected.number}"><span>${esc(s.number+' '+s.name)}</span><span class="contractor-sheet-meta">${pending?`<small class="sheet-pending">${tr(`${pending} 待确认`,`${pending} to review`)}</small>`:''}${previous?`<small>${stateText[s.status]}</small>`:''}</span></button>`;
  }).join('');
  if(inline){
   for(const button of list.querySelectorAll('[data-drawing-sheet]')){
    const number=button.dataset.drawingSheet;
    if(thumbnails){
     const thumb=document.createElement('img');thumb.alt='';thumb.loading='lazy';
     thumb.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg(set.sheets.find(s=>s.number===number)));
     button.prepend(thumb);
    }
    const row=document.createElement('div');row.className='sheet-choice';
    const check=document.createElement('input');check.type='checkbox';check.checked=picked.has(number);
    check.setAttribute('aria-label','选择图页 '+number);
    check.onchange=()=>{if(check.checked)picked.add(number);else picked.delete(number);updateRange();};
    button.before(row);row.append(check,button);
   }
   const changedSheets=changes.filter(s=>s.status==='new'||s.status==='changed');
   const reissue=find('#contractor-reissue');
   reissue.hidden=!previous||!changedSheets.length;
   reissue.onclick=()=>{
    find('#contractor-single').checked=false;
    picked.clear();
    for(const sheet of changedSheets)picked.add(sheet.number);
    render();
   };
   updateRange();
  }
  if(focused)list.querySelector(`[data-drawing-sheet="${focused}"]`)?.focus({preventScroll:true});
  sheetItems=review.bySheet.get(selected.number);
  find('#contractor-page-title').textContent=tr(`本页待确认 · ${sheetItems.length} 项`,`This sheet · ${sheetItems.length} to review`);
  find('#contractor-page-rows').innerHTML=FurnishReadiness.rows(sheetItems)||`<p class="project-note">${tr('本页没有待确认事项。','There are no open items on this sheet.')}</p>`;
  find('#contractor-removed').textContent=removed.length?tr('已移除图页 ','Removed sheets ')+removed.map(s=>s.number+' '+s.name).join('、'):'';
  find('#contractor-sheet-preview').innerHTML=svg(selected);
  if(inline){
   find('#contractor-current-sheet').textContent=selected.number+' '+selected.name;
   find('#contractor-next').hidden=!nextPending();
  }
 }
 const releaseLabel=m.version||tr('当前方案快照','Current design snapshot');
 const obsolete=state.presentation?.release&&!m.version?tr('记录版本后已有变更','Changed since the recorded release'):'';
 const body=`<div class="contractor-preview">
  <div class="contractor-source"><div>${inline?`<h1 id="contractor-heading">${tr('施工交底图册','Contractor drawings')}</h1>`:''}<p><strong>${esc(m.planName)} · ${esc(m.caseName)}</strong><br>${esc(releaseLabel)} · D-${m.contentKey.slice(3)}${obsolete?' · '+obsolete:''}</p></div>
   <div class="contractor-output">
   ${desktopDwg?`<button type="button" class="btn" id="contractor-dwg">${tr('下载 DWG','Download DWG')}</button>`:''}
   <button type="button" class="btn" id="contractor-release">${tr('记录交付版本','Record release')}</button>
   ${inline?`<button type="button" class="btn" id="contractor-download-cad">${tr('下载 DXF','Download DXF')}</button>
   <button type="button" class="btn primary" id="contractor-download-print">${tr('下载打印图册','Download printable set')}</button>`:''}</div></div>
  <div class="contractor-compare">
   <label>${tr('出图范围','Drawing set')} <select id="contractor-scope"><option value="all">${tr('施工交底全册','Full set')}</option><option value="electrical">${tr('灯控与电位','Lighting and outlets')}</option></select></label>
   ${inline?`<button type="button" class="btn" id="contractor-thumbs" aria-pressed="${thumbnails}">缩略图</button>
   <button type="button" class="btn" id="contractor-reissue" hidden>选择新增及变更页</button>
   <strong id="contractor-range" aria-live="polite"></strong><button type="button" class="btn" id="contractor-clear">清除选页</button>
   <label><input type="checkbox" id="contractor-single"> ${tr('仅下载当前页','Current sheet only')}</label>`:''}
   <label>${tr('对照本机上次生成','Compare with the last generated set')} <select id="contractor-format"><option value="html">${tr('打印图册','Printable set')}</option><option value="dxf">DXF</option>${desktopDwg?'<option value="dwg">DWG</option>':''}</select></label><p id="contractor-comparison" role="status"></p></div>
  <p id="contractor-error" class="project-error" role="alert"></p>
  <div class="contractor-sheets">
   <nav id="contractor-sheet-list" aria-label="${tr('选择图页','Select a sheet')}"></nav>
   <div class="contractor-sheet-content">
    ${inline?`<div class="contractor-sheet-toolbar"><h2 id="contractor-current-sheet"></h2><label>${tr('缩放','Zoom')} <select id="contractor-zoom"><option value="100">${tr('适应宽度','Fit width')}</option><option value="175">175%</option></select></label></div>`:''}
    <div id="contractor-sheet-preview"${inline?' tabindex="0" aria-labelledby="contractor-current-sheet" role="region"':''}></div><p id="contractor-removed" class="project-note"></p>
   </div>
   <aside class="contractor-checks" aria-label="${tr('图页核对','Drawing review')}">
    <p class="project-note contractor-review-total">${tr(`施工图待确认 ${review.total} 项`,`${review.total} open drawing checks`)}</p>
    <details class="contractor-review" id="contractor-page-review"><summary id="contractor-page-title"></summary><div id="contractor-page-rows" class="delivery-review-rows"></div></details>
    ${inline?`<button type="button" class="btn" id="contractor-next">${tr('下一张待确认图页','Next sheet to review')}</button>`:''}
    ${generalItems.length?`<details class="contractor-review" id="contractor-general-review"><summary>${tr(`全案待确认 · ${generalItems.length} 项`,`Project-wide · ${generalItems.length} to review`)}</summary><div id="contractor-general-rows" class="delivery-review-rows">${FurnishReadiness.rows(generalItems)}</div></details>`:''}
   </aside>
  </div>
 </div>`;
 function updateRange(){
  const single=find('#contractor-single').checked;
  for(const input of root.querySelectorAll('.sheet-choice input'))input.disabled=single;
  find('#contractor-range').textContent=single?'仅当前页':picked.size?'已选 '+picked.size+' 页':'全部 '+set.sheets.length+' 页';
  find('#contractor-clear').hidden=!picked.size||single;
 }
 function bind(){
  const scope=find('#contractor-scope'),single=()=>!!find('#contractor-single')?.checked;
  scope.value=electrical?'electrical':'all';
  scope.onchange=()=>open({onClose,inline,zoom,electrical:scope.value==='electrical'});
  if(desktopDwg)find('#contractor-dwg').onclick=()=>saveDwg(single());
  find('#contractor-format').value=format;
  find('#contractor-format').onchange=e=>{format=e.target.value;render();};
  find('#contractor-sheet-list').onclick=e=>{
   const option=e.target.closest('[data-drawing-sheet]');
   if(option)showSheet(set.sheets.find(s=>s.number===option.dataset.drawingSheet));
  };
  function bindReview(id,items){
   const container=find('#'+id);
   if(!container)return;
   container.onclick=async e=>{
    const button=e.target.closest('[data-readiness-action]');
    if(!button)return;
    if(!sameSource()){refresh();return;}
   const item=items()[Number(button.dataset.readinessAction)];
    const resumeOptions={...options(),reviewFocus:{id:button.dataset.objectId,kind:button.dataset.kind,container:id}};
    let issueEditor;
    const resume=()=>{
     if(!sameProject()||inline&&workspaceView!==view&&!(issueEditor?.isConnected&&workspaceView?.sameProject()))return;
     if(issueEditor?.isConnected)closeDialog();
     if(inline)workspace.hidden=false;
     open(resumeOptions);
    };
    returning=false;
    if(inline&&item.action!=='manual'){suspended=true;workspace.hidden=true;}
    try{
     const reviewTask=FurnishReadiness.follow(item,resume,{workspace:onClose?'design-space':'delivery-draw',returnLabel:'返回图页核对'});
     if(inline&&item.action==='manual')issueEditor=$('#presentation-issue-text');
     await reviewTask;
    }
    catch(error){resume();toast(error.message);}
   };
  }
  bindReview('contractor-page-rows',()=>sheetItems);
  bindReview('contractor-general-rows',()=>generalItems);
  find('#contractor-page-review').open=expandedReview?.page??inline;
  const general=find('#contractor-general-review');
  if(general)general.open=expandedReview?.general??(inline&&!first);
  find('#contractor-release').onclick=()=>{
   if(!sameSource()){refresh();return;}
   const resume=options();
   FurnishPresentationUI.release(inline?()=>{
    closeDialog();
    if(workspaceView?.sameProject())open({...resume,reviewFocus:{control:'#contractor-release'}});
   }:refresh);
  };
  if(inline){
   find('#contractor-single').checked=singlePage;
   find('#contractor-single').onchange=updateRange;
   find('#contractor-clear').onclick=()=>{picked.clear();render();};
   find('#contractor-thumbs').onclick=e=>{thumbnails=!thumbnails;e.currentTarget.setAttribute('aria-pressed',String(thumbnails));render();};
   const preview=find('#contractor-sheet-preview'),control=find('#contractor-zoom');
   control.value=preview.dataset.zoom=zoom;
   control.onchange=()=>{zoom=preview.dataset.zoom=control.value;preview.scrollTo(0,0);};
   find('#contractor-download-cad').onclick=()=>save('dxf',single());
   find('#contractor-download-print').onclick=()=>save('html',single());
   find('#contractor-next').onclick=()=>showSheet(nextPending());
  }
  render();
  if(inline)find('#contractor-sheet-list [aria-pressed="true"]').scrollIntoView({block:'nearest'});
 }
 if(inline){
  workspaceView=view;
  workspace.setAttribute('aria-labelledby','contractor-heading');
  workspace.innerHTML=body;
  bind();
 }else openDialog({workspace:onClose?'design-space':'delivery-draw',title:tr('施工交底图册','Contractor drawings'),wide:true,onClose:()=>{if(returning)onClose?.();},body,
  actions:[{label:onClose?tr('返回清单','Back to checklist'):tr('关闭','Close')},{label:tr('刷新预览','Refresh preview'),fn:refresh},{label:tr('下载 DXF','Download DXF'),fn:()=>save('dxf')},{label:tr('下载打印图册','Download printable set'),cls:'primary',fn:()=>save('html')}],onOpen:bind});
 if(reviewFocus){
  const region=find('#'+reviewFocus.container);
  const row=[...region?.querySelectorAll('[data-readiness-action]')||[]].find(button=>button.dataset.objectId===reviewFocus.id&&button.dataset.kind===reviewFocus.kind);
  (reviewFocus.control&&find(reviewFocus.control)||row||region?.previousElementSibling||find('#contractor-sheet-list [aria-pressed="true"]'))?.focus({preventScroll:true});
 }
 return true;
}
function syncWorkspace(active){
 if(!active){
  workspace.hidden=true;
  if(workspace.firstChild)workspace.replaceChildren();
  workspaceView=null;
  return;
 }
 if(workspaceView?.sameProject()){workspaceView.update();return;}
 workspace.hidden=false;
 open({inline:true});
}
window.FurnishContractorExport={html,current,open,syncWorkspace};
document.addEventListener('DOMContentLoaded',()=>window.FurnishDesignUI?.renderProjectFlow(),{once:true});
})();
