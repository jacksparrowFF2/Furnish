/* Save water paths in the site book. Draft coordinates are absolute mm. */
globalThis.FurnishWaterUI=(()=>{
 const B=FurnishSiteBook,kinds=B.waterKinds;
 let cover="screen",bypass=false,examples=true,opened=false,owner=null,draft=null,height=330,restoreHidden=false;
 const active=()=>opened&&FurnishElectricalUI.active();
 const routes=()=>(state.siteBook?.routes||[]).filter(r=>kinds.includes(r.kind));
 function current(){
  if(owner!==state){owner=null;draft=null;}
  return draft;
 }
 function refresh(panel=true){
  if(panel)renderPanel();
  for(const b of document.querySelectorAll('[data-plan-mode]'))b.setAttribute('aria-pressed',String(!active()&&b.dataset.planMode===ui.planMode));
  FurnishElectricalUI.draw();
  if(is3D())window.View3D.sync();
 }
 function leave(){
  opened=false;cover='screen';bypass=false;owner=null;draft=null;
  $('#water-toggle')?.setAttribute('aria-pressed','false');
 }
 function open(hidden){
  restoreHidden=hidden;opened=true;
  $('#water-toggle').setAttribute('aria-pressed','true');
  select(null);refresh();
 }
 function close(){
  if(current()){toast('请先保存或取消水路草稿');drawer('panel',true);return;}
  leave();refresh();
  if(restoreHidden)drawer('panel',false);
 }
 function begin(r){
  endDrag(true);owner=state;draft=structuredClone(r);
  height=r.points.at(-1)?.z??330;refresh();
 }
 function report(message){
  const issue=$('#water-error');if(issue)issue.textContent=message;else toast(message);
 }
 function commit(remove=false){
  const r=current();
  if(!r)return;
  const book=state.siteBook||{records:[],routes:[]};
  const next={...book,routes:book.routes.filter(v=>v.id!==r.id)};
  if(!remove){
   if(!r.name.trim()||!Number.isFinite(r.diameter)||r.diameter<=0||r.diameter>2000)return report('请填写名称和有效管径');
   if(r.points.length<2)return report('请至少设置两个路径点');
   next.routes.splice(book.routes.some(v=>v.id===r.id)?book.routes.findIndex(v=>v.id===r.id):next.routes.length,0,structuredClone(r));
  }
  try{B.validate(next);}catch{report('请检查坐标、管径和相邻点是否重合');return;}
  mutate(()=>{state.siteBook=next;});
  draft=null;refresh();
 }
 function append(x,y){
  if(!current()||draft.points.length>=256)return report('每条水路最多 256 个点');
  if(![x,y,height].every(Number.isFinite))return report('请填写有效坐标和标高');
  draft.points.push({x,y,z:height});refresh();
 }
 function pointer(e){
  if(!active()||e.button!==0||spaceDown)return false;
  if(current()){
   const p=toMM(e),last=draft.points.at(-1);
   let x=Math.round(p.x),y=Math.round(p.y);
   if(last&&e.shiftKey){
    if(Math.abs(x-last.x)>Math.abs(y-last.y))y=last.y;else x=last.x;
   }
   append(x,y);
  }else{
   const hit=e.target.closest('[data-water-id]');
   const r=hit&&routes().find(v=>v.id===hit.dataset.waterId);
   if(r)begin(r);
  }
  return true;
 }
 function paths(exporting=false){
  const edit=exporting?null:current();
  return [...routes().filter(v=>v.id!==edit?.id),...(edit?[edit]:[])]
   .filter(v=>v.points.every(p=>[p.x,p.y,p.z].every(Number.isFinite))&&Number.isFinite(v.diameter)&&v.diameter>0&&v.diameter<=2000)
   .map(v=>({...v,path:v.points,color:B.kinds[v.kind][1],editing:edit===v}));
 }
 function draw(g,exporting){
  const k=exporting?1/.075:1/view.s;
  g.innerHTML=paths(exporting).map(({id,name,path,color,editing,diameter})=>{
   if(!path.length)return '';
   const coords=path.map(p=>p.x+','+p.y).join(' '),a=path[0];
   return `<g data-water-id="${esc(id)}" style="cursor:pointer" stroke="${color}" fill="white">
    <polyline points="${coords}" fill="none" stroke-width="${k*(editing?5:3)}" stroke-linejoin="round"/>
    ${path.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="${4*k}" stroke-width="${2*k}"><title>${p.z} mm</title></circle>`).join('')}
    <text transform="translate(${a.x} ${a.y}) rotate(${-drawingRotation()})" y="${-9*k}" font-size="${12*k}" fill="${color}" stroke="white" stroke-width="${3*k}" paint-order="stroke">${esc(name)} Ø${diameter}</text></g>`;
  }).join('');
 }
 function panel(node){
  if(!active())return false;
  const r=current(),saved=routes();
  const content=!r?`<div class="actions">${kinds.map(k=>`<button class="btn" data-water-new="${k}" style="border-left:4px solid ${B.kinds[k][1]}">＋ ${B.kinds[k][0]}</button>`).join('')}</div>
   <p class="muted">平面点选布管，三维核对走向。标高为项目绝对高度，单位 mm。</p>
   ${saved.map((v,i)=>`<button class="btn water-row" data-water-edit="${i}" style="border-left:4px solid ${B.kinds[v.kind][1]}">${esc(v.name)} · ${B.kinds[v.kind][0]} Ø${v.diameter} · ${v.points.length} 点${v.built?' · 已施工':''}</button>`).join('')||'<p>还没有保存的水路</p>'}
   <label class="water-examples"><input type="checkbox" data-examples ${examples?'checked':''}> 显示厨下接管示意（3D）</label>
   ${examples&&state.furniture.some(FurnishSinkServices.supportsFilter)?`
    <h4>大白瓶 · 三阀预览</h4>
    <div class="tabs"><button class="tab ${bypass?'':'on'}" data-bypass="off" aria-pressed="${!bypass}">过滤供水</button>
    <button class="tab ${bypass?'on':''}" data-bypass="on" aria-pressed="${bypass}">旁路供水</button></div>
    <p>${bypass?'橙色旁路阀开，两侧阀关。供水不经过滤瓶。':'两侧阀开，橙色旁路阀关。供水经过滤瓶。'}</p>
    ${state.furniture.some(f=>FurnishSinkServices.coveredBay(f,state.furniture))?`
    <div class="tabs">${Object.entries({screen:'装板',open:'拆板',xray:'墙内透视'}).map(([k,label])=>
     `<button class="tab ${cover===k?'on':''}" data-cover="${k}" aria-pressed="${cover===k}">${label}</button>`).join('')}</div>
    <p class="muted">局部遮管板 480 × 92 × 70 mm。蓝绿墙管为假设路径，流向待核。</p>`:''}`:''}
   <p class="muted">厨下接管和阀位仅供预览，不计入已保存管线。未校验水压和流量。</p>
   <button class="btn" data-back>返回插座布置</button>`:
   `<div class="form"><label class="full">名称<input data-name maxlength="160" value="${esc(r.name)}"></label>
   <label>外径 mm<input type="number" min="0.1" max="2000" data-diameter value="${r.diameter}"></label>
   <label>新点标高 mm<input type="number" data-height value="${height}"></label></div>
   <p class="muted">点击平面加点，按 Shift 正交。也可添加坐标，修改同一位置的标高形成竖管。</p>
   <h3>路径点</h3><ol class="wiring-list">
   ${r.points.map((p,i)=>`<li><b>点 ${i+1}</b><div class="wiring-point-fields">${['x','y','z'].map(axis=>`<label>${axis==='z'?'标高':axis.toUpperCase()}<input type="number" step="any" aria-label="点 ${i+1} ${axis}" data-point="${i}" data-axis="${axis}" value="${p[axis]}"></label>`).join('')}<button class="btn" data-remove="${i}" aria-label="移除点 ${i+1}">移除</button></div></li>`).join('')}</ol>
   <p id="water-error" class="project-error" role="alert"></p>
   <div class="actions"><button class="btn" data-append>＋ 坐标</button><button class="btn" data-cancel>放弃草稿</button><button class="btn primary" data-save>保存水路</button>
   ${saved.some(v=>v.id===r.id)?'<button class="btn" data-delete>删除水路</button>':''}</div>`;
  node.innerHTML=`<section class="electrical-panel"><h3>水路 · ${r?B.kinds[r.kind][0]+'草稿 · 未应用':saved.length+' 条'}</h3>${content}</section>`;
  const q=s=>node.querySelector(s);
  if(!r){
   q('[data-back]').onclick=close;
   q('[data-examples]').onchange=e=>{examples=e.target.checked;bypass=false;refresh();};
   for(const b of node.querySelectorAll('[data-cover]'))b.onclick=()=>{cover=b.dataset.cover;refresh();};
   for(const b of node.querySelectorAll('[data-bypass]'))b.onclick=()=>{bypass=b.dataset.bypass==='on';refresh();};
   for(const b of node.querySelectorAll('[data-water-new]'))b.onclick=()=>{
    const kind=b.dataset.waterNew;
    begin({id:uid(),kind,name:B.kinds[kind][0]+' '+(saved.filter(v=>v.kind===kind).length+1),room:'',device:'',diameter:kind==='drain'?50:25,built:false,points:[]});
   };
   for(const b of node.querySelectorAll('[data-water-edit]'))b.onclick=()=>begin(saved[b.dataset.waterEdit]);
  }else{
   q('[data-name]').oninput=e=>{r.name=e.target.value;refresh(false);};
   q('[data-height]').oninput=e=>height=e.target.valueAsNumber;
   q('[data-diameter]').oninput=e=>{r.diameter=e.target.valueAsNumber;refresh(false);};
   for(const b of node.querySelectorAll('[data-point]'))b.oninput=()=>{r.points[b.dataset.point][b.dataset.axis]=b.valueAsNumber;refresh(false);};
   for(const b of node.querySelectorAll('[data-remove]'))b.onclick=()=>{r.points.splice(Number(b.dataset.remove),1);refresh();};
   q('[data-append]').onclick=()=>{const last=r.points.at(-1);append(last?.x??0,last?.y??0);};
   q('[data-save]').onclick=()=>commit();
   q('[data-cancel]').onclick=()=>{draft=null;refresh();};
   if(q('[data-delete]'))q('[data-delete]').onclick=()=>{if(confirm('删除这条水路？'))commit(true);};
  }
  return true;
 }
 return {active,cover:()=>active()?(examples?cover:null):'screen',bypass:()=>active()&&examples&&bypass,examples:()=>active()&&examples,open,close,leave,panel,draw,pointer,hasDraft:()=>!!current(),sceneOverlay:()=>({water:true,markers:[],paths:paths()})};
})();
