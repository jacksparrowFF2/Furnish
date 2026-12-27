/* One surface selection, one draft, one explicit commit for wall and floor tiles. */
(function(){
'use strict';
const FloorModel=FurnishFloorFinishModel;
const C=FurnishTileEditor,T=FurnishWallTiling,F=FurnishFloorFinish,P=FurnishProject,G=FurnishTileGrout,copy=v=>JSON.parse(JSON.stringify(v));
const Takeoff=FurnishTileTakeoff,TakeoffDrawing=FurnishTileTakeoffDrawing;
let session=null;
const S=FurnishTileParameters,I=FurnishTileInteraction,labels=Object.fromEntries(Object.entries(S.definitions).map(([k,v])=>[k,v.label])),groupNames=S.groupLabels;
const q=s=>session?.host.querySelector(s),plan=()=>P.effectivePlan(PLAN,session.work),chosen=()=>session.targets.filter(t=>session.selected.has(t.key)),dirty=()=>session&&C.signature(session.work)!==C.signature(session.base);
const floorGroup=list=>list.length>1&&list.every(t=>t.kind==='floor'),canPick=list=>list.length===1||floorGroup(list);
const name=id=>nm(session.work.rooms[id]?.name||id),options=(rows,value)=>rows.map(([id,label])=>`<option value="${esc(String(id))}" ${String(id)===String(value)?'selected':''}>${esc(label)}</option>`).join('');
function dispose(s){if(s.disposed)return;s.disposed=true;window.removeEventListener('blur',s.blur);s.preview?.dispose();if(session===s)session=null;}
function current(){if(!session||session.owner!==PLAN.id||snap()!==session.source)throw Error('项目已变化，请关闭铺砖并重新打开；草稿尚未应用');}
function error(message=''){message=message||[...session.invalid.values()][0]||'';q('[data-tiling-error]').textContent=message;session.error=message;document.querySelector('#dlgActions .primary').disabled=!!message||!dirty();}
function beforeClose(){
 if(!session)return true;if(!session.discard&&cancelGesture())return false;if(session.picking&&!session.discard){session.picking=false;error();preview();return false;}
 if(dirty()&&!session.discard){
  q('[data-tiling-close-note]').hidden=false;
  q('[data-tiling-continue]').focus();
  return false;
 }
 return true;
}
function close(){if(!session)return;session.discard=true;closeDialog();}
function open(scope={}){
 if(session?.host&&!session.host.isConnected)dispose(session);
 if(session&&!session.disposed){if(scope.face){if(dirty())return toast('请先应用或取消当前铺砖草稿');close();}else return;}
 FurnishTilePresetUI.close();closeFabEditor(false);closeDialog();
 const s={levels:scope.section==='finish',base:copy(state),work:copy(state),source:snap(),owner:PLAN.id,selected:new Set(),invalid:new Map(),roomId:scope.roomId||scope.face?.roomId||(ui.sel?.kind==='room'?ui.sel.id:null),mode:scope.view||'drawing',policy:'local',bandId:'',preview:null,loading:false,disposed:false,error:'',picking:false};session=s;
 s.targets=C.groups(s.work,P.effectivePlan(PLAN,s.work));const rooms=plan().rooms.filter(r=>r.counted!==false);if(!rooms.length){session=null;return toast('当前没有可铺砖的房间');}if(!rooms.some(r=>r.id===s.roomId))s.roomId=(scope.kind==='wall'?rooms.find(r=>T.eligible(r,s.work.rooms[r.id])):null)?.id||rooms[0].id;
 const initial=s.targets.filter(t=>(scope.all?(!scope.roomIds||scope.roomIds.includes(t.roomId)):t.roomId===s.roomId)&&(scope.surfaces?scope.surfaces.some(v=>v.face?t.kind==='wall'&&C.contains(t,v.face):t.kind==='floor'&&t.roomId===v.roomId):scope.face?t.kind==='wall'&&C.contains(t,scope.face):scope.kinds?scope.kinds.includes(t.kind):scope.kind==='wall'?t.kind==='wall':t.kind==='floor'));initial.forEach(t=>s.selected.add(t.key));s.focus=initial[0]?.key;
 openDialog({workspace:'design-finishes',title:scope.section==='finish'?'完成面与标高':scope.kind==='wall'?'墙面立面与铺砖':'地面铺砖与美缝',wide:true,beforeClose,body:`<section data-tiling-workspace><p class="muted tiling-intro">选择表面后修改参数；平面、立面和3D共用草稿。点击应用后一次保存，可一次撤销。</p><div class="tiling-columns"><section class="tiling-targets"><h3>选择表面</h3><label>房间<select data-tiling-room>${options(rooms.map(r=>[r.id,name(r.id)]),s.roomId)}</select></label><div class="actions"><button class="btn" data-tiling-select="floor">选地面</button><button class="btn" data-tiling-select="all-floors">选全部瓷砖地面</button><button class="btn" data-tiling-select="walls">选全部墙面</button><button class="btn" data-tiling-select="none">清空选择</button></div><div data-tiling-targets></div><p class="muted" data-tiling-selected></p></section><section class="tiling-preview"><div class="actions"><button class="btn" data-tiling-view="plan">图上选面</button><button class="btn on" data-tiling-view="drawing">平面／立面</button><button class="btn" data-tiling-view="3d">3D预览</button></div><p class="tiling-selection-scope" data-tiling-selection-scope role="status"></p><label>当前查看表面<select data-tiling-focus></select></label><div class="tiling-selection-legend" data-tiling-selection-legend hidden><span><i class="tiling-swatch selected"></i>其它已选表面</span><span><i class="tiling-swatch focused"></i>当前查看（已选）</span></div><label data-tiling-band-choice hidden>当前分带<select data-tiling-band-focus></select></label><p class="muted" data-tiling-band-readout hidden></p><button class="btn" data-tiling-edit-band hidden>编辑当前分带参数</button><div class="actions"><button class="btn" data-tiling-adjust>调整砖缝基准</button><button class="btn" data-tiling-export>导出预览SVG</button></div><div data-tiling-drawing></div><div data-tiling-3d hidden></div><button type="button" class="btn" data-tiling-open-materials hidden>当前表面 → 材质与美缝颜色</button><p data-tiling-preview-note class="muted" role="status"></p></section><section class="tiling-settings" data-tiling-fields></section></div><p class="project-error" role="alert" data-tiling-error></p><div class="tiling-close-note" data-tiling-close-note hidden><b>有未应用的铺砖草稿。</b><button class="btn" data-tiling-continue>继续编辑</button><button class="btn danger" data-tiling-discard>放弃草稿并关闭</button></div><details data-tiling-review><summary>完成面与起铺核对</summary><div data-tiling-review-content></div></details><p data-tiling-summary role="status"></p></section>`,actions:[{label:'取消'},{label:'应用',cls:'primary',fn:()=>{apply();return false;}},{label:'完成',fn:()=>apply()}],onDispose:()=>dispose(s)});
 s.host=document.querySelector('[data-tiling-workspace]');
 const tools=document.createElement('div');
 tools.className='tiling-delivery-tools';
 tools.innerHTML=`<details data-tiling-compare hidden><summary>比较起铺与窄边</summary>
 <div class="tiling-tool-row"><label>窄边提醒 (mm) <input type="number" min="0" max="6000" step="any" value="100" data-tiling-narrow></label><button class="btn" data-tiling-compare-run>计算候选</button></div>
 <div data-tiling-candidates></div></details>
 <details data-tiling-joints hidden><summary>门洞衔接</summary><div data-tiling-joint-list></div></details>
 <details data-tiling-takeoff><summary>排砖图与用量</summary>
 <div class="tiling-tool-row"><label>导出范围 <select data-tiling-sheet-scope><option value="selected">已选表面（含整组通铺）</option><option value="all">全部已启用墙地砖</option></select></label>
 <button class="btn" data-tiling-sheet="html">下载排砖图册</button><button class="btn" data-tiling-sheet="csv">下载用量 CSV</button></div>
 <p class="muted">从当前草稿生成。图册可离线打开并打印为 PDF。</p></details><p class="muted" data-tiling-tool-feedback role="status"></p>`;
 q('[data-tiling-preview-note]').after(tools);
 q('[data-tiling-compare-run]').onclick=compareOrigins;
 q('[data-tiling-narrow]').oninput=()=>{s.candidate=null;renderCandidates();};
 for(const btn of tools.querySelectorAll('[data-tiling-sheet]'))btn.onclick=()=>exportTakeoff(btn.dataset.tilingSheet);
 s.blur=()=>{if(session===s)cancelGesture();};window.addEventListener('blur',s.blur);
 q('[data-tiling-room]').onchange=e=>{if(s.error){e.target.value=s.roomId;return;}s.roomId=e.target.value;renderTargets();};
 q('[data-tiling-focus]').onchange=e=>{s.focus=e.target.value;s.picking=false;s.bandId='';fields();preview();};
 q('[data-tiling-band-focus]').onchange=e=>{s.bandId=e.target.value;s.handle=null;preview();};q('[data-tiling-edit-band]').onclick=()=>{const detail=q('[data-tiling-bands]');if(!detail)return;detail.open=true;syncBands();const row=[...detail.querySelectorAll('[data-band-row]')].find(r=>r.dataset.bandRow===s.bandId);if(row){row.querySelector('details').open=true;row.scrollIntoView({block:'nearest',behavior:'smooth'});}};
 q('[data-tiling-adjust]').onclick=togglePicking;
 q('[data-tiling-export]').onclick=()=>{const svg=q('[data-tiling-drawing] svg');if(svg){const exported=svg.cloneNode(true);exported.querySelectorAll('[data-tile-handle]').forEach(n=>n.remove());download('铺砖'+(dirty()?'草稿':'排版')+'.svg',new Blob([exported.outerHTML],{type:'image/svg+xml;charset=utf-8'}));}};
 s.host.querySelectorAll('[data-tiling-select]').forEach(b=>b.onclick=()=>{if(s.error)return;const value=b.dataset.tilingSelect;s.selected.clear();if(value!=='none')s.targets.filter(t=>(value==='all-floors'?F.tiled(s.work.rooms[t.roomId].mat):t.roomId===s.roomId)&&t.kind===(['floor','all-floors'].includes(value)?'floor':'wall')).forEach(t=>s.selected.add(t.key));renderTargets();selection();});
 s.host.querySelectorAll('[data-tiling-view]').forEach(b=>b.onclick=()=>{cancelGesture();s.mode=b.dataset.tilingView;if(s.mode==='plan')s.picking=false;preview();});
 q('[data-tiling-open-materials]').onclick=()=>{
  if(dirty()||s.error)return toast('请先应用或取消当前铺砖草稿');
  const target=chosen().find(t=>t.key===s.focus);if(!target)return;close();
  if(target?.kind==='floor')FurnishMaterialUI.open({kind:'floor',id:target.roomId});
  else if(target?.face&&!target.members)FurnishMaterialUI.open({kind:'wallTile',id:FurnishLayers.faceKey(target.face),face:target.face});
  else FurnishMaterialUI.openTiles(target?{ids:[target.roomId],kinds:['wall'],faces:C.members(target).map(t=>t.face)}:{});
 };
 q('[data-tiling-discard]').onclick=close;q('[data-tiling-continue]').onclick=()=>q('[data-tiling-close-note]').hidden=true;
 renderTargets();selection();if(scope.picking){s.picking=true;preview();}if(scope.section){
  const detail=q('[data-tiling-'+scope.section+']');
  if(detail){
   detail.open=true;
   requestAnimationFrame(()=>{if(detail.isConnected)detail.scrollIntoView({block:'nearest'});});
  }
 }if(scope.presetId){const select=q('[data-tiling-preset]');if(select){select.value=scope.presetId;select.dispatchEvent(new Event('change'));q('[data-tiling-presets]')?.setAttribute('open','');}}
}
function renderTargets(){
 const s=session,p=plan(); q('[data-tiling-targets]').innerHTML=s.targets.filter(t=>t.roomId===s.roomId).map(t=>{const index=s.targets.indexOf(t),v=C.read(s.work,p,t),parts=C.groupValues(s.work,p,t),enabled=parts.every(v=>v.enabled)?'已启用':parts.some(v=>v.enabled)?'部分启用':'未启用';return `<label class="tiling-target"><input type="checkbox" data-tiling-target="${index}" ${s.selected.has(t.key)?'checked':''}><span>${esc(t.label)}<small>${enabled}${v.bands?' · '+v.bands.rows.length+'带混排':''}</small></span></label>`;}).join('');
 s.host.querySelectorAll('[data-tiling-target]').forEach(el=>el.onchange=()=>{if(s.error){el.checked=!el.checked;return;}const t=s.targets[Number(el.dataset.tilingTarget)];if(el.checked)s.selected.add(t.key);else s.selected.delete(t.key);selection();});
}
function selection(){
 const list=chosen();if(!list.some(t=>t.key===session.focus))session.focus=list[0]?.key;
 q('[data-tiling-focus]').innerHTML=options(list.map(t=>[t.key,name(t.roomId)+' · '+t.label]),session.focus);q('[data-tiling-selected]').textContent=`已选 ${list.length} 个表面 · ${new Set(list.map(t=>t.roomId)).size} 个房间`;
 session.picking=false;fields();preview();
}
function fields(){
 const s=session,list=chosen(),host=q('[data-tiling-fields]');if(!list.length){host.innerHTML='<p class="muted">请在左侧选择一个或多个表面。</p>';return;}
 const p=plan(),values=list.flatMap(t=>C.groupValues(s.work,p,t)),allWall=list.every(t=>t.kind==='wall'),allFloor=list.every(t=>t.kind==='floor'),allTiled=list.every(t=>t.kind==='wall'||F.tiled(s.work.rooms[t.roomId].mat));
 function common(k){const a=values.map(v=>v[k]),same=a.every(v=>JSON.stringify(v)===JSON.stringify(a[0]));return {value:same?a[0]:undefined,mixed:!same};}
 function field(k,rows,optional=S.definitions[k].optional){const c=common(k),d=S.definitions[k],placeholder=c.mixed?'多种值':optional?'未知留空':'';return `<label>${labels[k]}${rows?`<select data-tile-field="${k}">${c.mixed||c.value===undefined?'<option value="">'+(c.mixed?'多种值':'未确定')+'</option>':''}${options(rows,c.value)}</select>`:`<input data-tile-field="${k}" type="number" step="any" ${d.min!==undefined?`min="${d.min}" max="${k==='tileThickness'&&allWall?200:d.max}"`:''} value="${c.value??''}" placeholder="${placeholder}" ${optional?'data-optional':''}>`}<small class="tiling-source" data-tile-source="${k}">${esc(sourceLabel(k))}</small></label>`;}
 const bool=[['false','关闭（保留参数）'],['true','启用']],roomRows=[['','未确定'],...p.rooms.filter(r=>r.counted!==false&&(!allFloor||!list.some(t=>t.roomId===r.id))).map(r=>[r.id,name(r.id)])];
 const links=(s.work.tilePresets?.bindings||[]).filter(b=>list.some(t=>b.roomId===t.roomId&&(t.kind==='floor'?!b.face:b.face&&C.contains(t,b.face))));
 host.innerHTML=`<h3>${s.levels?'完成面参数':'铺砖参数'}</h3>${list.length===1&&list[0].members?'<p class="muted">同一平面的连续墙段作为一面墙编辑；已有不同参数显示为多种值。统一排版将采用首段现有的规格、方向和起铺基准。</p><button class="btn" data-tiling-unify>统一整墙排版</button>':''}${values.some(v=>v.bands)?'<p class="muted">此处为整墙默认；修改字段会覆盖各带同名参数。当前分带的实际值显示在预览下方，可单独编辑分带。</p>':''}${links.length?`<label>关联参数修改方式<select data-tiling-link-policy>${options([['local','仅修改此处（按修改组解除跟随）'],['preset','更新预设及其关联表面']],s.policy)}</select></label>`:''}<div class="form">${field('enabled',bool)}</div>${allFloor?`<div class="form">${field('material',Object.entries(MATS).filter(([id])=>F.tiled(id)).map(([id,m])=>[id,nm(m.name)]).concat(allTiled?[]:[[values[0].material,'当前非瓷砖材质']]))}</div>`:''}${allTiled?`<h4>瓷砖与砖缝</h4><div class="form">${field('width')}${field('height')}${field('gap')}${allWall||!allFloor?field('angle',[['0','0°'],['90','90°']]):field('angle')}</div><details data-tiling-layout open><summary>排版与对缝</summary>${allWall?`<div class="form">${field('followFloor',[['false','独立排版'],['true','跟随地砖起铺缝']])}${field('reference',[['floor','所属完成地面以上'],['survey','毛坯绝对标高']])}${field('offset')}${field('startHeight')}</div>`:allFloor?`<div class="form">${field('originX')}${field('originY')}</div>`:'<p class="muted">同时选择墙面和地面时，可共用规格、方向和缝宽。起点请分别选择后调整。</p>'}${canPick(list)?`<button class="btn" data-tiling-pick>${floorGroup(list)?'图上统一起铺点':'图上调整砖缝基准'}</button>`:''}<p class="muted">砖缝基准控制网格位置；墙面铺贴范围及洞口由实际墙面决定。对缝只改偏移，保留实物规格。</p></details>`:'<p class="muted">此地面为非瓷砖材质。可先选择瓷砖材质，或只设置完成面标高。</p>'}
 <details data-tiling-finish><summary>厚度与标高</summary><div class="form">${field('tileThickness',null,true)}${allWall?field('bondThickness',null,true):allFloor?field('rawZ',null,true)+field('baseThickness',null,true)+field('mode',[['layers','按层厚叠加'],['level','目标完成标高'],['reference','参考房间高差']]):''}</div>${allFloor?`<div class="form">${field('targetZ',null,true)}${field('levelReference',roomRows)}${field('drop',null,true)}</div><p class="muted">家具高度基准：${s.work.furnitureDatum==='finished-floor'?'完成地面':'毛坯绝对标高'}（整案设置）。</p>`:''}<p class="muted">未知厚度留空，0为有效数值。只更新编辑过的字段。</p></details>
 ${allWall&&list.length===1?`<details data-tiling-bands><summary>墙面上下分带${values[0].bands?' · '+values[0].bands.rows.length+'带':''}</summary><div data-tiling-band-host></div></details>`:''}
 <details data-tiling-presets><summary>预设${links.length?' · 已关联 '+links.length+' 处':''}</summary><p class="muted">${links.length?links.map(b=>esc(s.work.tilePresets.items.find(p=>p.id===b.presetId)?.name||b.presetId)).filter((v,i,a)=>a.indexOf(v)===i).join('、')+'。仅修改此处将按参数组解除关联；更新预设会同步所有关联表面。':'当前选择中没有预设关联。'}</p>${allWall||allFloor?'<div data-tiling-preset-host></div>':'<p>分别选择墙面或地面后使用预设。</p>'}</details>`;
 if(s.levels){
  const finish=host.querySelector('[data-tiling-finish]');
  finish.open=true;
  host.querySelector('.form').before(finish);
  host.querySelector('[data-tiling-layout]')?.removeAttribute('open');
 }
 host.querySelector('[data-tiling-link-policy]')?.addEventListener('change',e=>s.policy=e.target.value);
 host.querySelectorAll('[data-tile-field]').forEach(el=>el.addEventListener(el.tagName==='SELECT'||el.type==='color'?'change':'input',()=>{
  try{
   const k=el.dataset.tileField;let patch={};
   if(['enabled','followFloor'].includes(k)){if(!el.value)return;patch[k]=el.value==='true';}
   else if(['mode','reference','material'].includes(k)){if(!el.value)return;patch[k]=el.value;}
   else if(k==='levelReference')patch[k]=el.value||null;
   else{if(!el.value.trim()&&!el.hasAttribute('data-optional'))throw Error('请输入有效数值，多选时未编辑的字段保持原值');patch[k]=el.value.trim()===''?null:Number(el.value);}
   change(patch,k);if(['material','followFloor'].includes(k)&&!s.error){fields();preview();}else if(k==='mode')showMode();
  }catch(e){s.invalid.set(el.dataset.tileField,e.message);error(e.message);q('[data-tiling-preview-note]').textContent='输入无效，当前画面保留上一次有效预览；不能应用。';}
 }));
 function showMode(){if(!allFloor)return;const m=host.querySelector('[data-tile-field="mode"]')?.value;for(const k of ['targetZ','levelReference','drop'])host.querySelector(`[data-tile-field="${k}"]`).closest('label').hidden=k==='targetZ'?m!=='level'&&m!=='':m!=='reference'&&m!=='';}
 showMode();const pick=host.querySelector('[data-tiling-pick]');if(pick)pick.onclick=togglePicking;
 const offset=host.querySelector('[data-tile-field="offset"]');if(offset&&values.some(v=>v.followFloor)){offset.disabled=true;offset.title='水平砖缝基准由地砖决定；选择独立排版后可修改';}
 const bands=host.querySelector('[data-tiling-bands]');if(bands)bands.ontoggle=()=>{if(bands.open&&!bands.querySelector('[data-tiling-band-host]').children.length)syncBands();};
 host.querySelector('[data-tiling-unify]')?.addEventListener('click',()=>{try{const v=C.read(s.work,plan(),list[0]);change(Object.fromEntries(['width','height','gap','angle','offset','startHeight','reference','followFloor','bands'].map(k=>[k,k==='bands'?v[k]??null:v[k]])),'unify');fields();preview();}catch(e){error(e.message);}});
 if(allWall||allFloor)presets(allWall?'wall':'floor');
}
function presets(kind){
 const host=q('[data-tiling-preset-host]'),items=[...(session.work.tilePresets?.items||[]),...FurnishTilePresets.templates()].filter(p=>p.kind===kind);
 host.innerHTML=`<label>预设<select data-tiling-preset><option value="">选择预设</option>${options(items.map(p=>[p.id,p.name]),'')}</select></label><div data-tiling-preset-options></div><button class="btn" data-tiling-library>管理预设与关联</button>`;
 host.querySelector('[data-tiling-library]').onclick=()=>{if(dirty()||session.error)return toast('请先应用或取消当前草稿，再管理预设');close();FurnishTilePresetUI.open(kind);};
 host.querySelector('[data-tiling-preset]').onchange=e=>{const p=items.find(p=>p.id===e.target.value),el=host.querySelector('[data-tiling-preset-options]');if(!p){el.innerHTML='';return;}const groups=S.supported(kind).filter(k=>k!=='grout'&&p.variants.some(v=>S.hasGroup(v,k,kind)));
  el.innerHTML=`<label>分项<select data-tiling-variant>${options(p.variants.map(v=>[v.id,v.name]),p.variants[0].id)}</select></label><div class="tiling-preset-groups">${groups.map(k=>`<label><input type="checkbox" data-tiling-preset-group="${k}" ${['spec','gap','material','bands'].includes(k)?'checked':''}>${groupNames[k]}</label>`).join('')}</div><label>使用方式<select data-tiling-preset-link><option value="keep">复制为独立参数（解除所选组跟随）</option><option value="link">改为持续关联此预设</option></select></label><button class="btn" data-tiling-preset-stage>填入草稿</button>`;
  el.querySelector('[data-tiling-preset-stage]').onclick=()=>{try{current();const selected=chosen(),mask=[...el.querySelectorAll('[data-tiling-preset-group]:checked')].map(i=>i.dataset.tilingPresetGroup),value=copy(p),link=el.querySelector('[data-tiling-preset-link]').value==='link';if(link&&value.id.startsWith('builtin_')){value.id='preset_'+Date.now().toString(36);value.name+=' · 我的预设';}if(session.error)throw Error(session.error);if(link&&selected.some(t=>t.members)&&(mask.includes('origin')||mask.includes('bands')))throw Error('整墙起点和分带请复制为独立参数；规格等其它参数仍可关联预设');let draft=FurnishTilePresets.apply(session.work,plan(),value,selected.flatMap(t=>C.members(t)).map(t=>({roomId:t.roomId,...(t.face?{face:t.face}:{}),variantId:el.querySelector('[data-tiling-variant]').value})),mask,{link}).work;if(!link)for(const t of selected.filter(t=>t.members)){const v=value.variants.find(v=>v.id===el.querySelector('[data-tiling-variant]').value),patch={};if(mask.includes('origin')&&v.layout?.offset!==undefined)patch.offset=v.layout.offset;if(mask.includes('bands')&&v.bands)patch.bands=v.bands;if(Object.keys(patch).length)draft=C.edit(draft,P.effectivePlan(PLAN,draft),[t],patch);}
  if(!link)draft=FurnishTilePresets.unsubscribe(draft,selected.flatMap(t=>C.members(t)).map(t=>({...t,groups:mask})));session.work=draft;error();fields();renderTargets();preview();}catch(e){error(e.message);}};
 };
}
function syncBands(patch){const mount=q('[data-tiling-bands][open] [data-tiling-band-host]'),list=chosen();if(!mount||list.length!==1)return;if(patch&&session.invalid.has('bands')){for(const [k,v]of Object.entries(patch))mount.querySelectorAll(`[data-band-value="${k}"]`).forEach(el=>el.value=v);return;}const v=C.read(session.work,plan(),list[0]);mount.innerHTML=FurnishWallBandsUI.form(v.bands??null,v)+'<button class="btn" data-tiling-bands-openings>按本墙洞口上下沿分带</button>';mount.querySelector('[data-tiling-bands-openings]').onclick=()=>{try{if(session.error)throw Error(session.error);change({bands:FurnishWallBandsUI.fromOpenings(C.elevation(session.work,plan(),list[0]))},'bands');syncBands();}catch(e){error(e.message);}};FurnishWallBandsUI.bind(mount.firstElementChild,()=>{try{change({bands:FurnishWallBandsUI.read(mount.firstElementChild)},'bands');}catch(e){session.invalid.set('bands',e.message);error(e.message);}});}
function change(patch,validationKey){current();session.work=C.editLinked(session.work,plan(),chosen(),patch,session.policy);if(validationKey)session.invalid.delete(validationKey);error();renderTargets();q('[data-tiling-fields]').querySelectorAll('[data-tile-source]').forEach(el=>el.textContent=sourceLabel(el.dataset.tileSource));if(validationKey!=='bands')syncBands(patch);preview();}
function sourceLabel(field){const list=chosen(),sources=list.flatMap(t=>C.members(t)).map(t=>{const b=C.binding(session.work,t);return b?.groups.includes(S.group(field,t.kind))?session.work.tilePresets.items.find(p=>p.id===b.presetId)?.name:null;}),names=[...new Set(sources.filter(Boolean))];return names.length?(sources.every(Boolean)?'跟随：':'部分跟随：')+names.join('、'):'独立参数';}
function refreshBasisFields(){const list=chosen();if(!canPick(list))return;const v=C.read(session.work,plan(),list.find(t=>t.key===session.focus)||list[0]);for(const k of ['originX','originY','offset','startHeight']){const el=q(`[data-tile-field="${k}"]`);if(el)el.value=v[k]??'';}q('[data-tiling-fields]').querySelectorAll('[data-tile-source]').forEach(el=>el.textContent=sourceLabel(el.dataset.tileSource));}
const toolStatus=message=>q('[data-tiling-tool-feedback]').textContent=message;
function activeTarget(){return chosen().find(t=>t.key===session.focus)||chosen()[0];}
function applyOrigin(work,p,ids,origin,policy){
 const targets=ids.map(id=>session.targets.find(t=>t.kind==='floor'&&t.roomId===id)).filter(Boolean);
 if(targets.length!==ids.length)throw Error('所选通铺区域已变化');
 return C.editLinked(work,p,targets,{originX:origin[0],originY:origin[1]},policy);
}
function acceptToolDraft(work,message){
 session.work=work;session.candidate=null;session.handle=null;session.picking=false;
 error();renderTargets();fields();preview();toolStatus(message);
}
function compareOrigins(){
 try{
  current();if(session.error)throw Error(session.error);
  const target=activeTarget(),input=q('[data-tiling-narrow]'),threshold=input.valueAsNumber;
  if(!input.validity.valid||!Number.isFinite(threshold))throw Error('请输入 0–6000 mm 的窄边提醒宽度');
  session.candidate={...Takeoff.candidates(plan(),target.roomId,threshold),threshold,work:session.work,roomId:target.roomId};
  session.mode='drawing';session.picking=false;preview();toolStatus('');
 }catch(e){toolStatus(e.message);}
}
function renderCandidates(target=activeTarget()){
 const s=session,host=q('[data-tiling-candidates]'),c=s.candidate;
 if(!c||c.work!==s.work||c.roomId!==target?.roomId){if(host.children.length)host.replaceChildren();return;}
 const keys=c.ids.length>1?`<p class="muted">作用于整组通铺：${esc(c.ids.map(name).join('、'))}</p>`:'';
 host.innerHTML=keys+`<div class="tiling-candidates">${c.rows.map((r,index)=>`<article><strong>${esc(r.name)}</strong>
 ${TakeoffDrawing.diagram({room:c.room,pieces:r.pieces,kind:'floor',title:r.name},{threshold:c.threshold})}
 <p>整砖 ${r.full} · 切砖 ${r.cut}<br>窄边 ${r.narrow} · 最窄 ${r.minimum===null?'—':Takeoff.round(r.minimum)+' mm'}</p>
 ${index?`<button class="btn" data-tiling-origin="${index}">采用此起铺</button>`:''}</article>`).join('')}</div>`;
 for(const btn of host.querySelectorAll('[data-tiling-origin]'))btn.onclick=()=>{
  try{
   current();if(s.error||s.work!==c.work)throw Error('参数已调整，请重新计算候选');
   const r=c.rows[Number(btn.dataset.tilingOrigin)];
   acceptToolDraft(applyOrigin(s.work,plan(),c.ids,r.layout.origin,s.policy),'已采用「'+r.name+'」作为草稿。');
  }catch(e){toolStatus(e.message);}
 };
}
function editDoorJoint(key,mode,align=false){
 try{
  current();if(session.error)throw Error(session.error);
  let work=session.work,p=plan();
  const joint=p.floorFinish?.joints.find(j=>j.key===key);
  if(align){
   if(!joint||joint.continuousReason)throw Error(joint?.continuousReason||'门洞已变化');
   const id=activeTarget().roomId,other=joint.roomIds.find(r=>r!==id);
   const ids=Takeoff.floorGroup(p,other);
   work=applyOrigin(work,p,ids,p.floorFinish.areas[id].layout.origin,'local');
   p=P.effectivePlan(PLAN,work);
  }
  acceptToolDraft(F.setDoorJoint(work,p,key,mode),'门洞衔接已填入草稿。');
 }catch(e){toolStatus(e.message);renderDoorJoints(plan(),activeTarget());}
}
function renderDoorJoints(p,target){
 const details=q('[data-tiling-joints]'),host=q('[data-tiling-joint-list]');
 const joints=target?.kind==='floor'?(p.floorFinish?.joints||[]).filter(j=>j.roomIds.includes(target.roomId)||!j.roomIds.length).filter(j=>j.mode!=='default'||j.roomIds.length>1):[];
 details.hidden=!joints.length;
 if(!joints.length)return;
 host.innerHTML=joints.map((j,i)=>{
  const label=[j.name||j.key,j.roomIds.filter(r=>r!==target.roomId).map(name).join('／')].filter(Boolean).join(' · ');
  const rows=[['default','沿用两侧地面'],...Object.entries(F.doorJointLabels)];
  const disabled={continuous:!!j.continuousReason||!j.aligned,threshold:!j.thresholdAvailable,strip:!j.stripAvailable};
  const align=j.stripAvailable&&!j.continuousReason&&!j.aligned;
  const note=j.pending||(j.mode==='strip'?'按门洞中心线标示，型材及安装高度现场确定。':j.continuousReason);
  return `<div class="tiling-joint"><label>${esc(label)}<select data-tiling-joint="${i}">${rows.map(([id,text])=>`<option value="${id}" ${id===j.mode?'selected':disabled[id]?'disabled':''}>${text}</option>`).join('')}</select></label>
  ${note?'<p class="muted">'+esc(note)+'</p>':''}${align?`<button class="btn" data-tiling-joint-align="${i}">以当前地面对齐相邻铺贴并通铺</button><small>相邻通铺组的起铺基准会一起调整，并解除受影响的起铺预设关联。</small>`:''}</div>`;
 }).join('');
 for(const el of host.querySelectorAll('[data-tiling-joint]'))el.onchange=()=>editDoorJoint(joints[Number(el.dataset.tilingJoint)].key,el.value);
 for(const el of host.querySelectorAll('[data-tiling-joint-align]'))el.onclick=()=>editDoorJoint(joints[Number(el.dataset.tilingJointAlign)].key,'continuous',true);
}
function exportTakeoff(format){
 try{
  current();if(session.error)throw Error(session.error);
  const list=q('[data-tiling-sheet-scope]').value==='all'?undefined:chosen();
  const source=Takeoff.report(plan(),session.work,list);
  if(!source.sheets.length&&!source.joints.length)throw Error('请选择已启用的铺砖表面');
  const title=PLAN.name+' · '+(dirty()?'排砖草稿':'排砖图册');
  const html=format==='html',contents=html?TakeoffDrawing.html(source,title):TakeoffDrawing.csv(source);
  download(title.replace(/[\\/:*?"<>|]/g,'_')+'.'+format,new Blob([contents],{type:(html?'text/html':'text/csv')+';charset=utf-8'}));
  toolStatus(`已导出 ${source.sheets.length} 张图对应的${html?'图册':'用量明细'}。`);
 }catch(e){toolStatus(e.message);}
}
function review(p){
 const guide=FurnishFinishGuide.inspect(p,session.work),mm=n=>Number.isFinite(n)?Number(n.toFixed(2))+' mm':'待确定';
 q('[data-tiling-review-content]').innerHTML=`<p>砖规格与起铺相位不改变实际铺贴范围。高度均以毛坯绝对标高表达；未知值保持待确定。</p><div class="tiling-review-table"><table><thead><tr><th>区域</th><th>毛坯</th><th>完成地面</th><th>墙砖竖向基准</th></tr></thead><tbody>${p.rooms.filter(r=>r.counted!==false).map(r=>{const a=p.floorFinish?.areas[r.id],wall=guide.rows.find(v=>v.id===r.id);return `<tr><th>${esc(name(r.id))}</th><td>${mm(a?.rawZ)}</td><td>${mm(a?.finishedZ)}</td><td>${wall?.enabled?(wall.wallKnown&&!Number.isFinite(wall.wallZ)?'多种基准':mm(wall.wallZ)):'未启用'}</td></tr>`;}).join('')}</tbody></table></div><p>墙砖节距不同仅能对齐起铺缝；此处参数检查不代替空间核对或现场验收。</p><label>整案家具高度基准<select data-tiling-datum>${options([['survey','毛坯绝对标高（旧方案）'],['finished-floor','完成地面（派生抬高家具）']],session.work.furnitureDatum||'survey')}</select></label><p>这项设置作用于全案，不只作用于选中表面；家具原输入高度保持。</p>`;
 q('[data-tiling-datum]').onchange=e=>{try{current();session.work.furnitureDatum=e.target.value;preview();}catch(err){error(err.message);}};
}
function pickSurface(key,additive=false){if(session.error)return;cancelGesture();const t=session.targets.find(t=>t.key===key||C.members(t).some(m=>m.key===key));if(!t)return;if(session.picking&&floorGroup(chosen())&&!additive){if(!session.selected.has(t.key))return;session.focus=t.key;session.roomId=t.roomId;session.handle=null;q('[data-tiling-room]').value=t.roomId;renderTargets();fields();preview();return;}if(!additive)session.selected.clear();if(additive&&session.selected.has(t.key))session.selected.delete(t.key);else session.selected.add(t.key);session.focus=t.key;session.roomId=t.roomId;session.bandId='';session.handle=null;q('[data-tiling-room]').value=t.roomId;renderTargets();selection();}
function bindPlan(host){host.onpointerdown=host.onpointermove=host.onpointerup=host.onpointercancel=null;host.onclick=e=>{const node=e.target.closest('[data-tile-pick]');if(node)pickSurface(node.dataset.tilePick,e.shiftKey||e.ctrlKey||e.metaKey);};host.onkeydown=e=>{const node=e.target.closest('[data-tile-pick]');if(node&&['Enter',' '].includes(e.key)){e.preventDefault();pickSurface(node.dataset.tilePick,e.shiftKey||e.ctrlKey||e.metaKey);}};}
function togglePicking(){if(!canPick(chosen()))return;if(session.error&&!session.picking)return;cancelGesture();session.picking=!session.picking;if(session.mode==='plan')session.mode='drawing';error();preview();}
function gesture(phase){if(!session)return;if(phase==='start')session.gesture=copy(session.work);else if(phase==='cancel'){if(session.gesture)session.work=session.gesture;session.gesture=null;session.handle=null;error();renderTargets();fields();preview();}else{session.gesture=null;refreshBasisFields();}}
function cancelGesture(){if(!session)return false;if(session.preview?.cancelGesture())return true;if(session.drag2d){const d=session.drag2d;session.drag2d=null;if(d.host.hasPointerCapture(d.id))d.host.releasePointerCapture(d.id);gesture('cancel');return true;}return false;}
function bindBasis(host,target,p){
 const s=session;host.onclick=null;host.onkeydown=e=>{if(e.key==='Escape'&&cancelGesture()){e.preventDefault();e.stopPropagation();return;}if(s.picking&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){try{const c=I.context(plan(),s.work,target,s.bandId),d=e.shiftKey?10:1,delta=e.key==='ArrowLeft'?[-d,0]:e.key==='ArrowRight'?[d,0]:[0,e.key==='ArrowUp'?d:-d];e.preventDefault();change(I.patch(c,delta,true),'gesture');refreshBasisFields();}catch(err){error(err.message);}}};
 if(!s.picking){host.onpointerdown=host.onpointermove=host.onpointerup=host.onpointercancel=null;return;}
 let c;try{c=I.context(p,s.work,target,s.bandId);}catch(e){error(e.message);return;}const svg=host.querySelector('svg');if(!svg)return;host.tabIndex=0;host.setAttribute('aria-label','铺砖基准调整：拖动圆环，方向键微调，Esc取消当前手势');const scale=Math.hypot(svg.getScreenCTM().a,svg.getScreenCTM().b),anchor=s.handle?.key===target.key&&s.handle.bandId===s.bandId?s.handle.point:c.anchor;
 if(anchor){const marker=document.createElementNS(svg.namespaceURI,'circle');marker.setAttribute('cx',anchor[0]);marker.setAttribute('cy',c.kind==='wall'?c.e.height-anchor[1]:anchor[1]);marker.setAttribute('r',16/scale);marker.setAttribute('fill','#fff8');marker.setAttribute('stroke','#e8590c');marker.setAttribute('stroke-width',3/scale);marker.dataset.tileHandle='';marker.setAttribute('aria-label','拖动平移砖缝基准');svg.append(marker);}
 host.onpointerdown=e=>{if(e.button!==0||s.error)return;const matrix=host.querySelector('svg').getScreenCTM(),inverse=matrix.inverse(),q=new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse),local=[q.x,c.kind==='wall'?c.e.height-q.y:q.y],project=point=>{const v=new DOMPoint(point[0],c.kind==='wall'?c.e.height-point[1]:point[1]).matrixTransform(matrix);return [v.x,v.y];};if(!I.snap(c,local,project,12))return;e.preventDefault();host.focus({preventScroll:true});gesture('start');s.drag2d={host,id:e.pointerId,c,matrix,inverse,project,start:local,anchor:anchor.slice(),x:e.clientX,y:e.clientY,moved:false,handle:!!e.target.closest('[data-tile-handle]')};host.setPointerCapture(e.pointerId);};
 host.onpointermove=e=>{const d=s.drag2d;if(!d||d.id!==e.pointerId)return;if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<3&&!d.moved)return;const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(d.inverse),local=[point.x,d.c.kind==='wall'?d.c.e.height-point.y:point.y],desired=d.anchor.map((v,i)=>v+local[i]-d.start[i]),snap=I.snap(d.c,desired,d.project,12);if(!snap)return;e.preventDefault();d.moved=true;s.handle={key:target.key,bandId:s.bandId,point:snap.point};try{change(I.patch(d.c,snap.point.map((v,i)=>v-d.anchor[i]),true),'gesture');refreshBasisFields();}catch(err){error(err.message);}};
 host.onpointerup=e=>{const d=s.drag2d;if(!d||d.id!==e.pointerId)return;if(!d.moved&&!d.handle){const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(d.inverse),snap=I.snap(d.c,[point.x,d.c.kind==='wall'?d.c.e.height-point.y:point.y],d.project,12);if(snap){try{change(I.patch(d.c,snap.point),'gesture');refreshBasisFields();}catch(err){error(err.message);}}}s.drag2d=null;if(host.hasPointerCapture(d.id))host.releasePointerCapture(d.id);gesture('end');};host.onpointercancel=()=>cancelGesture();host.onlostpointercapture=()=>{if(s.drag2d)cancelGesture();};
}
function preview(){
 const s=session;if(!s||s.disposed)return;const list=chosen(),target=list.find(t=>t.key===s.focus)||list[0];
 const before=P.effectivePlan(PLAN,s.base),currentPlan=plan(),changed=s.targets.filter(t=>JSON.stringify(C.groupValues(s.base,before,t))!==JSON.stringify(C.groupValues(s.work,currentPlan,t)));
 const jointChange=JSON.stringify(s.base.floorFinishes?.doorJoints)!==JSON.stringify(s.work.floorFinishes?.doorJoints);
 q('[data-tiling-compare]').hidden=!(target?.kind==='floor'&&currentPlan.floorFinish?.areas[target.roomId]?.layout);
 renderCandidates(target);renderDoorJoints(currentPlan,target);
 q('[data-tiling-summary]').textContent=dirty()?`草稿尚未保存 · ${changed.length} 处表面参数修改${jointChange?'，含门洞衔接修改':''}${JSON.stringify(s.base.tilePresets)!==JSON.stringify(s.work.tilePresets)?'，含预设关联修改':''} · 应用后可一次撤销。`:'当前为已保存参数；选择表面与查看预览不会修改项目。';
 if(!s.error)document.querySelector('#dlgActions .primary').disabled=!dirty();
 q('[data-tiling-selection-scope]').textContent=list.length>1?`已选 ${list.length} 个表面 · ${new Set(list.map(t=>t.roomId)).size} 个房间，参数修改作用于全部已选表面`:`已选 ${list.length} 个表面`;q('[data-tiling-selection-legend]').hidden=s.mode!=='3d';q('[data-tiling-adjust]').disabled=!canPick(list);const drawing=q('[data-tiling-drawing]'),three=q('[data-tiling-3d]');drawing.hidden=s.mode==='3d';three.hidden=s.mode!=='3d';s.host.querySelectorAll('[data-tiling-view]').forEach(b=>b.classList.toggle('on',b.dataset.tilingView===s.mode));
 q('[data-tiling-open-materials]').hidden=!target;
 if(s.mode==='plan'){for(const key of ['band-choice','band-readout','edit-band'])q('[data-tiling-'+key+']').hidden=true;q('[data-tiling-adjust]').classList.remove('on');q('[data-tiling-adjust]').textContent=floorGroup(list)?'统一起铺点':'调整砖缝基准';drawing.innerHTML=FurnishTileDrawing.plan(currentPlan,s.work,[...s.selected],s.focus);bindPlan(drawing);q('[data-tiling-preview-note]').textContent='点击地面或墙面编号选面，Shift／Ctrl点击可多选；选择不会修改铺贴。';review(currentPlan);return;}
 if(!target){drawing.innerHTML='';s.preview?.dispose();s.preview=null;three.innerHTML='';q('[data-tiling-preview-note]').textContent='选择表面后显示实际排版。';return;}
 try{
  const p=currentPlan,v=C.read(s.work,p,target),room=FurnishWallFinish.spatial(p).rooms.find(r=>r.id===target.roomId),notes=[];let elevation;
  if(target.kind==='wall'){const face=T.faces(p,s.work).find(f=>T.same(f,target.face));elevation=C.elevation(s.work,p,target);const tile=FurnishStyles.wallTileMaterial(s.work,face)?.color,grout=G.color(s.work,target.roomId,'wall',face)||G.autoColor(tile);drawing.innerHTML=FurnishTileDrawing.wall(elevation).replaceAll('#777167',grout).replaceAll('#f5eee3',tile||'#f5eee3');notes.push(...elevation.pending,...T.patterns(elevation).map(e=>e.alignmentNote).filter(Boolean));}
  else{const kind=s.work.rooms[target.roomId].mat,{color,groutColor}=FloorModel.floorOptions(s.work,target.roomId,kind),finish=p.floorFinish;
   const portals=(finish?.doorways||[]).filter(a=>a.roomId===target.roomId),joints=(finish?.joints||[]).filter(j=>j.roomIds.includes(target.roomId));
   drawing.innerHTML=FurnishTileDrawing.floor(room,v,color||'#e8e2d8',groutColor||G.autoColor(color),F.tiled(kind),{portals,joints});
   const a=finish?.areas[target.roomId];notes.push(`完成标高 ${a?.finishedZ??'待确定'} mm`);if(a?.pending)notes.push(a.pending);}
  if(!v.enabled)notes.push('排版未启用：二维仅展示参数示意，3D保持实际关闭状态');
  const bands=v.bands?.rows||[];q('[data-tiling-band-choice]').hidden=!bands.length;q('[data-tiling-band-readout]').hidden=!bands.length;q('[data-tiling-edit-band]').hidden=!bands.length;if(bands.length){if(!bands.some(r=>r.id===s.bandId))s.bandId=bands[0].id;q('[data-tiling-band-focus]').innerHTML=options(bands.map(r=>[r.id,r.name]),s.bandId);const b=T.patterns(elevation).find(p=>p.band?.id===s.bandId);q('[data-tiling-band-readout]').textContent=`${b.band.name}实际参数：${b.layout.width}×${b.layout.height} mm，缝${b.layout.gap} mm，沿墙${b.layout.offset} mm，竖向${b.layout.startHeight} mm（${b.layout.reference==='floor'?'完成地面以上':'毛坯绝对标高'}）${b.followFloor?'，跟随地砖对缝':''}`;}
  if(floorGroup(list))notes.unshift(`统一起铺点作用于全部 ${list.length} 个已选地面；在当前查看地面点选或拖动，砖规格、方向和缝宽保持各自设置。`);
  if(s.picking)notes.unshift('拖动圆环或实际表面平移网格；靠近真实边界12px吸附。Esc取消当前手势，方向键微调，Shift为10mm。');
  if(elevation)notes.push('实际铺贴：完成地面至墙顶，门窗留洞；竖向砖缝绝对基准 '+(Number.isFinite(elevation.originZ)?elevation.originZ+' mm':'待确定'));
  q('[data-tiling-adjust]').classList.toggle('on',s.picking);q('[data-tiling-adjust]').textContent=s.picking?'结束基准调整':floorGroup(list)?'统一起铺点':'调整砖缝基准';
  review(p);
  q('[data-tiling-preview-note]').textContent=notes.filter(Boolean).join('；');
  if(s.mode==='3d'){
   if(s.preview)s.preview.update(p,s.work,target,{picking:s.picking,bandId:s.bandId,selectedKeys:[...s.selected]});
   else if(!s.loading){s.loading=true;three.textContent='正在加载3D预览…';View3D.tileLayoutPreview(three,{onSelect:pickSurface,onBasis:patch=>{try{change(patch,'gesture');refreshBasisFields();}catch(e){error(e.message);}},onGesture:gesture,onError:error}).then(instance=>{s.loading=false;if(s.disposed){instance.dispose();return;}s.preview=instance;preview();}).catch(e=>{s.loading=false;if(!s.disposed)three.textContent='3D预览未加载：'+e.message;});}
  }
  if(s.mode==='drawing')bindBasis(drawing,target,p);
 }catch(e){error(e.message);}
}
function apply(){
 try{current();if(session.error)throw Error(session.error);if(!dirty())return true;P.validateWork(session.work);const next=copy(session.work),s=session;
  s.applying=true;mutate(()=>C.install(state,next));s.applying=false;s.base=copy(state);s.work=copy(state);s.source=snap();s.picking=false;s.handle=null;error();renderTargets();fields();preview();q('[data-tiling-summary]').textContent='铺砖已应用，正在沿原项目保存链路保存；可一次撤销。';toast('铺砖已应用，可一次撤销');return true;
 }catch(e){if(session)session.applying=false;error(e.message);return false;}
}
function afterRender(){
 if(!session||session.disposed||session.applying)return;if(session.owner!==PLAN.id){session.discard=true;closeDialog();return;}
 if(snap()!==session.source){if(dirty()){error('项目已变化，当前草稿不能应用；请取消后重新打开铺砖');return;}session.base=copy(state);session.work=copy(state);session.source=snap();session.targets=C.groups(state,plan());selection();renderTargets();}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-tiling-open]');if(b)open({roomId:b.dataset.tilingRoom,kind:b.dataset.tilingKind,view:is3D()?'3d':undefined});});
window.FurnishTileWorkspace={open,close,afterRender};
})();
