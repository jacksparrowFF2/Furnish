/* Workspace for structure/design differences, comparison, costs, assets and products. */
// Read-only annotation data. Unknown height remains a footprint, never an inferred solid.
function spaceIssueVolumes(plan,furniture,item,passage=800){
 const P=FurnishProject,rows=[],f=furniture.find(f=>f.id===item.id),add=(poly,vertical)=>{if(poly?.length)rows.push({poly,ranges:vertical?[[vertical.bottom,vertical.top]]:[]});};
 for(const id of [item.id,item.otherId]){const body=furniture.find(f=>f.id===id);if(body){try{for(const part of FurnishGeometry.bodyParts(body,plan,furniture))add(part.p,part.vertical);}catch{add(P.polygon(body));}}}
 if(f&&item.kind==='front'){const c=f.frontClearance??600,a=(f.rot||0)*Math.PI/180;add(P.polygon({...f,cx:f.cx-Math.sin(a)*(f.d/2+c/2),cy:f.cy+Math.cos(a)*(f.d/2+c/2),d:c}));}
 if(f&&['cabinetdoor','cabinetdrawer','cabinetpassage'].includes(item.kind)){
  const zones=FurnishProducts.family(f,'side-table')?FurnishSideTable.openingZones(f):FurnishProducts.definition(f)?.washerMotion?FurnishWasherMotion.openingZones(f):FurnishProducts.definition(f)?.hoodMotion?FurnishHoodMotion.openingZones(f):f.kitchen?FurnishKitchen.openingZones(f,{passage}):FurnishProducts.definition(f)?.fridgeMotion?FurnishFridge.openingZones(f):FurnishCabinet.openingZones(f,{passage});
  for(const zone of zones)if(zone.kind===item.kind&&zone.column===item.column&&(!item.section||(zone.section||'storage')===item.section))rows.push({poly:zone.poly,ranges:FurnishCabinet.shiftOpening(zone,FurnishProducts.floorBase(plan,f,furniture).z).ranges});
 }
 if(f&&['dishwasher-opening','dishwasher-side'].includes(item.kind)){const result=P.dishwasherChecks(plan,f,{furniture});if(result)add(result.zones[item.kind==='dishwasher-side'?'vent':'opening']);}
 if(item.beamId){const beam=plan.beams?.find(b=>b.id===item.beamId);if(beam){const v=FurnishDraft.beamVertical(beam,P.ceilingHeight(plan));add(beam.poly,v?.assumed?null:v);}}
 for(const id of item.markerIds||[item.markerId]){const pipe=FurnishServices.pipes(plan).find(p=>p.id===id);if(pipe)add(pipe.poly,pipe.vertical);}
 const door=plan.doors?.[item.doorIndex];if(door)for(const poly of FurnishGeometry.doorSwingPolygons(door))add(poly);
 if(!rows.length&&item.at){const [x,y]=item.at;add([[x-100,y-100],[x+100,y-100],[x+100,y+100],[x-100,y+100]]);}
 return rows;
}
(function(){
 'use strict';
 const P=FurnishProject,clone=v=>JSON.parse(JSON.stringify(v)),t=(zh,en)=>tr(zh,en);

 function currentArchitecture(){return state.architecture?P.architecture(state.architecture):null;}
 let openingPreview=null,spaceRevision=0;
 function clearOpeningPreview(redraw=true){if(!openingPreview)return;openingPreview=null;if(redraw){renderWalls();renderRooms();renderOpenings();renderSel();}}
 function positionFields(d,o,prefix){const refs=FurnishDraft.openingReferences(d,o.id),ref=refs.find(r=>r.id===o.reference)||refs[0];return `<label class="full">参考墙面<select id="${prefix}-reference">${refs.map(r=>`<option value="${esc(r.id)}" ${r.id===ref?.id?'selected':''}>${esc(r.label)}</option>`).join('')}</select></label><small class="full muted">绿色标记显示参考墙面与净距。</small>${field(prefix+'-position','距参考墙 (mm)',Math.round(ref?.distance||0),'number','min="0" step="1"')}`;}
 function bindOpeningInputs(a,o,prefix,ids,extra=()=>({}),locked=false){
  const inputIds=[prefix+'-position',prefix+'-width',...ids],error=$('#'+prefix+'-error'),reference=$('#'+prefix+'-reference');
  const read=()=>{if(locked)throw Error('原始结构已锁定，请先解锁核对');if(inputIds.some(id=>$('#'+id).value.trim()===''))throw Error('请输入完整尺寸');const values=FurnishDraft.openingPlacement(a.draft,o.id,reference.value,Number($('#'+prefix+'-position').value),Number($('#'+prefix+'-width').value));return FurnishDraft.editOpening(a.draft,o.id,{...values,...extra()});};
  const preview=()=>{try{const next=read();if(a.phase==='design')P.assertStructure(a.baseline,next);const plan=FurnishDraft.build(next),open=P.remapOpenings(PLAN,plan,state.open,{windowId:o.id});const effective=P.effectivePlan(plan,{...state,architecture:{...a,draft:next},open});openingPreview={draft:next,plan:effective,planId:PLAN.id};renderArchitecturePreview(effective,FurnishDraft.openingDimension(next,o.id,reference.value));error.textContent='预览中，点击确认修改后保存。';return next;}catch(e){clearOpeningPreview();error.textContent=e.message;return null;}};
  inputIds.forEach(id=>$('#'+id).oninput=preview);
  reference.onchange=()=>{const current=openingPreview?.draft||a.draft,ref=FurnishDraft.openingReferences(current,o.id).find(r=>r.id===reference.value);if(ref)$('#'+prefix+'-position').value=String(Math.round(ref.distance));preview();};
  $('#'+prefix+'-apply').onclick=()=>{try{const next=read();clearOpeningPreview();applyDraft(next,o.id);}catch(e){error.textContent=e.message;}};
  $('#'+prefix+'-cancel').onclick=()=>{clearOpeningPreview();renderPanel();};
  if(typeof renderArchitecturePreview==='function'){const effective=P.effectivePlan(PLAN,state);openingPreview={draft:a.draft,plan:effective,planId:PLAN.id};renderArchitecturePreview(effective,FurnishDraft.openingDimension(a.draft,o.id,reference.value));}
 }
 function copyBuiltin(selection){
  if(state.architecture)return false;
  try{const source=P.effectivePlan(PLAN,state),{draft,shift}=FurnishDraft.fromPlan(source,'custom_'+uid()),plan=FurnishDraft.build(draft),work=clone(state);
   work.plan=plan.id;work.architecture={draft,phase:'survey'};work.demolished=[];work.open={d:{},w:{}};work.spaceIgnored=[];
   FurnishLayers.remapBuiltin(work,source,plan,shift);
   FurnishStyles.remapWallPaint(work,source,plan,shift);
   FurnishStyles.remapWallTiles(work,source,plan,shift);
   if(work.wallFinishes)FurnishWallFinish.remapBuiltin(work,source,plan,shift);
   if(work.wallTiling)FurnishWallTiling.remapBuiltin(work,source,plan,shift);
   FurnishTileGrout.remapBuiltin(work,source,plan,shift);
   if(work.tilePresets)FurnishTilePresets.remapBuiltin(work,source,plan,shift);
   if(work.ceilings)FurnishCeiling.shift(work,shift);
   FurnishFloorFinish.remapBuiltinDoorJoints(work,source,plan);
   FurnishStyles.remapBuiltinDoors(work,source,plan);
   if(work.floorFinishes)for(const s of Object.values(work.floorFinishes.areas))if(s.layout)s.layout.origin=s.layout.origin.map((v,i)=>v+shift);
   for(const r of work.siteBook?.records||[])if(r.point){r.point.x+=shift;r.point.y+=shift;}
   for(const route of [...(work.wireRoutes||[]),...(work.siteBook?.routes||[])])for(const p of route.points){p.x+=shift;p.y+=shift;}
   work.furniture.forEach(f=>{f.cx+=shift;f.cy+=shift;});(work.notes||[]).forEach(n=>{n.x+=shift;n.y+=shift;});(work.measures||[]).forEach(m=>{for(const p of [m.a,m.b]){p.x+=shift;p.y+=shift;}});
   store.customPlans=store.customPlans||[];store.customPlans.push(draft);PLANS.push(plan);store.work[plan.id]=work;setPlan(plan.id);
   if(selection){const kind=selection.kind==='win'?'window':selection.kind,refs=selection.kind==='win'?plan.winRefs:selection.kind==='slide'?plan.slideRefs:plan.doorRefs,index=refs.indexOf('preset_'+kind+selection.id);if(index>=0)select({...selection,id:index});}
   toast('已创建独立编辑副本，内置示例保留在户型库。');return true;
  }catch(e){toast('无法创建副本：'+e.message);return false;}
 }
 function openingGeometry(sel,panel){
  const a=currentArchitecture(),refs=sel.kind==='win'?PLAN.winRefs:sel.kind==='slide'?PLAN.slideRefs:PLAN.doorRefs,o=a?.draft.openings.find(v=>v.id===refs?.[sel.id]);
  if(!a){panel.insertAdjacentHTML('beforeend','<section><p>移动门窗或调整洞口宽度前，创建独立副本。内置示例可随时从户型库恢复。</p><button class="btn primary" id="opening-copy">创建副本并编辑门窗</button></section>');$('#opening-copy').onclick=()=>copyBuiltin(sel);return;}
  if(!o||o.bay||sel.kind==='win')return;
  const w=a.draft.walls.find(v=>v.id===o.wall),locked=a.phase==='design'&&w.kind!=='n';
  panel.insertAdjacentHTML('beforeend',`<section><h3>位置与洞口</h3><div class="project-grid">${positionFields(a.draft,o,'opening')}${field('opening-width','洞口宽 (mm)',o.length,'number','min="300" max="6000" step="1"')}</div><div class="actions"><button class="btn primary" id="opening-apply">确认修改</button><button class="btn" id="opening-cancel">取消预览</button><button class="btn" id="opening-editor">编辑户型／拖动门窗</button></div><p id="opening-error" role="alert"></p>${locked?'<p>原始结构已锁定，请在编辑户型中解锁并重新核对。</p>':''}</section>`);
  ['#opening-position','#opening-width','#opening-reference','#opening-apply'].forEach(s=>$(s).disabled=locked);
  bindOpeningInputs(a,o,'opening',[],undefined,locked);
  $('#opening-editor').onclick=()=>$('#tracePlan').click();
 }
 function applyDraft(draft,windowId){const a=currentArchitecture();if(a.phase==='design')P.assertStructure(a.baseline,draft);const plan=FurnishDraft.build(draft),settings=P.remapRooms(ROOMS,plan.rooms,state.rooms);mutate(()=>{state.architecture={...a,draft};state.rooms=settings;state.demolished=[];state.open=P.remapOpenings(PLAN,plan,state.open,{windowId});});}
 function demolish(id){try{const a=currentArchitecture();if(a.phase!=='design')return toast(t('请先录入并确认原始结构，再开始拆改。','Confirm the original structure before demolition.'));const wall=a.draft.walls.find(w=>w.id===PLAN.wallRefs?.[Number(id.slice(1))]);if(!wall)return;if(wall.kind!=='n')return toast(t('承重墙和外墙已锁定，不可拆改。','Bearing and exterior walls are locked.'));const next=clone(a.draft);next.walls=next.walls.filter(w=>w.id!==wall.id);next.openings=next.openings.filter(o=>o.wall!==wall.id);applyDraft(next);toast(t('已拆除整段非承重墙，房间和面积已重新计算；可撤销恢复。','Partition removed; rooms and area recalculated. Undo to restore.'));}catch(e){toast(t('拆改未应用：','Demolition not applied: ')+e.message);}}
 svg.addEventListener('pointerdown',e=>{const el=e.target.closest('[data-restore-wall]');if(!el||ui.tool!=='demolish')return;e.preventDefault();e.stopImmediatePropagation();try{const a=currentArchitecture(),w=a.baseline.walls.find(w=>w.id===el.dataset.restoreWall),next=clone(a.draft);if(next.walls.some(v=>v.id===w.id))throw Error(t('墙体已被移动，请在墙属性中恢复位置。','Moved wall: restore its position in wall properties.'));next.walls.push(clone(w));next.openings.push(...clone(a.baseline.openings.filter(o=>o.wall===w.id)));applyDraft(next);}catch(err){toast(err.message);}},true);
 function afterRender(){spaceRevision++;let g=$('#gRenovation');if(!g){g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id='gRenovation';$('#gWalls').after(g);}g.innerHTML='';if(!state.architecture?.baseline)return;const a=state.architecture,c=P.changes(a.baseline,a.draft);g.style.pointerEvents=ui.tool==='demolish'?'all':'none';g.innerHTML+=c.removed.map(w=>{const r=FurnishDraft.wallRect(w,a.baseline.scale);return `<rect data-restore-wall="${esc(w.id)}" x="${r[0]}" y="${r[1]}" width="${r[2]-r[0]}" height="${r[3]-r[1]}" fill="rgba(210,70,50,.12)" stroke="#c64a36" stroke-width="1.5" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"><title>${t('拆除墙体：拆改工具下点击可恢复','Removed wall: click with demolition tool to restore')}</title></rect>`;}).join('')+c.added.map(w=>{const r=FurnishDraft.wallRect(w,a.draft.scale);return `<rect x="${r[0]}" y="${r[1]}" width="${r[2]-r[0]}" height="${r[3]-r[1]}" fill="none" stroke="#17806c" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/>`;}).join('');}
 function planFor(work){return P.effectivePlan(PLAN,work);}
 function summary(work){const b=P.estimate(planFor(work),work,MATS,priceOf);return {...b,rooms:b.counted.length,paint:b.paintArea,extra:b.renovation};}
 const nav=[['settings','层高设置','Ceiling height'],['structure','原始结构／拆改','Structure / changes'],['compare','方案比较','Compare'],['backup','项目备份','Backup'],['space','空间核对','Space checks'],['budget','工程预算与采购','Budget and procurement'],['products','品牌家具／模型','Products / models']];
 function open(tab='structure',options={}){
  const [,zh,en]=nav.find(([id])=>id===tab);
  openDialog({workspace:({compare:'design-compare',space:'design-space',budget:'design-budget',products:options.workspaceAction||true})[tab]||false,title:t(zh,en),wide:true,body:'<div id="project-content"></div><p id="project-error" class="project-error" role="alert"></p>',actions:[{label:options.onClose?t('返回清单','Back to checklist'):t('关闭','Close')}],
   onClose:options.onClose,onOpen:()=>{try{({settings,structure,compare,backup,space,budget:costs,products})[tab](options);}catch(e){error(e);}}});
 }
 const content=html=>$('#project-content').innerHTML=html,error=e=>$('#project-error').textContent=e.message;
 const field=(id,name,value,type='text',more='')=>`<label>${name}<input id="${id}" type="${type}" value="${esc(value??'')}" ${more}></label>`;
 function beamFields(beam,bottomId,topId){
  const vertical=FurnishDraft.beamVertical(beam,P.ceilingHeight(state));
  const mm='min="0" max="20000" step="1"';
  return `<div class="project-grid">${field(bottomId,t('梁底离地 mm','Beam underside above floor (mm)'),vertical?.assumed?undefined:vertical?.bottom,'number',mm)}${field(topId,t('梁顶离地 mm','Beam top above floor (mm)'),vertical?.assumed?undefined:vertical?.top,'number',mm)}</div>`;
 }
 function applyBeamHeight(id,bottomId,topId){
  const value=id=>{const input=$('#'+id);if(!input.validity.valid)throw Error(t('请输入有效的毫米值。','Enter a valid value in millimeters.'));return input.value===''?undefined:input.valueAsNumber;};
  const current=currentArchitecture();
  if(!current?.draft.beams?.some(beam=>beam.id===id))throw Error(t('房梁已不存在。','This beam is no longer available.'));
  applyDraft(FurnishDraft.editBeam(current.draft,id,value(bottomId),value(topId)));
 }
 let beamReviewPending=false;
 async function reviewBeam(beamId,{onClose}={}){
  const app=$('.app');
  if(beamReviewPending||app.classList.contains('canvas-inspector'))return false;
  const beams=currentArchitecture()?.draft.beams||[];
  if(!beams.length){toast(t('当前户型没有梁投影。可在户型编辑中补导入梁图层。','There are no beam footprints. Add the beam layer in the floor plan editor.'));return false;}
  if(window.FurnishMaterialUI?.dirty()){toast(t('请先应用或取消材质预览。','Apply or cancel the material preview first.'));return false;}
  const origin={store,work:state,planId:PLAN.id,caseId:FurnishDesign.activeDesign(store,PLAN.id)?.id,
   selection:clone(ui.sel),sceneMove:ui.sceneMove,scope:ui.panelScope,viewport:{...view},focus:document.activeElement};
  const sameWork=()=>store===origin.store&&state===origin.work&&PLAN.id===origin.planId&&FurnishDesign.activeDesign(store,PLAN.id)?.id===origin.caseId;
  let scene;
  if(is3D()){
   beamReviewPending=true;
   try{scene=await View3D.captureInspectionView();}
   finally{beamReviewPending=false;}
   if(!sameWork()||!is3D()||!$('#dlg').hidden)return false;
   if(!scene){toast(t('请先暂停漫游或等待机位稳定，再核对梁高。','Pause walking or wait for the camera to settle before reviewing beam heights.'));return false;}
  }
  const unknown=beam=>{const v=FurnishDraft.beamVertical(beam,P.ceilingHeight(state));return !v||v.assumed;};
  let id=beamId??(beams.find(unknown)||beams[0]).id,expected,level;
  if(!beams.some(b=>b.id===id)){toast(t('房梁已不存在。','This beam is no longer available.'));return false;}
  const content=document.createElement('section');
  content.className='beam-inspector';content.setAttribute('aria-labelledby','beam-inspector-title');
  content.innerHTML=`<h3 id="beam-inspector-title">${t('房梁高度核对','Review beam heights')}</h3>
   <label>${t('定位房梁','Locate beam')} <select id="beam-review-id">${beams.map(b=>`<option value="${esc(b.id)}">${esc(b.name||b.id)} · ${esc(b.id)}</option>`).join('')}</select></label>
   <div id="beam-review-preview" role="img" aria-label="${t('平面图中高亮的房梁投影','Selected beam footprint highlighted on the plan')}"></div>
   <p class="muted">${t('标高以完成地面为基准。两项同时留空可记为待实测。','Heights are measured from the finished floor. Leave both fields blank if unknown.')}</p>
   <form id="beam-review-form"><div id="beam-review-fields"></div><p id="beam-review-status" role="status"></p><p id="beam-review-error" class="project-error" role="alert"></p>
   <div class="actions"><button class="btn primary" type="submit">${t('应用梁高','Apply beam height')}</button><button class="btn" type="button" id="beam-review-cancel">${onClose?t('返回清单','Back to checklist'):t('取消','Cancel')}</button></div></form>`;
  const unmount=FurnishEditor.mountInspector(content);
  if(!unmount)return false;
  app.classList.add('beam-reviewing');
  const inactive=[$('.project-bar'),$('#designBar'),$('aside.lib'),$('.app > footer')].filter(el=>!el.inert);
  inactive.forEach(el=>el.inert=true);
  ui.sceneMove=false;
  const selector=$('#beam-review-id');selector.value=id;
  let marker=null;
  function show(){
   const plan=planFor(state),beam=currentArchitecture().draft.beams.find(b=>b.id===id);
   const projection=plan.beams?.find(b=>b.id===id),vertical=FurnishDraft.beamVertical(beam,P.ceilingHeight(state));
   expected=JSON.stringify(beam);level=P.ceilingHeight(state);
   $('#beam-review-preview').innerHTML=planThumb(plan,projection?.poly);
   $('#beam-review-fields').innerHTML=beamFields(beam,'beam-review-bottom','beam-review-top');
   $('#beam-review-status').textContent=unknown(beam)?t('梁高待实测','Height needs measurement'):beam.ceilingThickness!==undefined?t('标高按贴顶梁厚换算','Heights derived from the ceiling and beam thickness'):t('已录入梁高','Height recorded');
   $('#beam-review-error').textContent='';
   marker?.remove();marker=null;
   if(scene&&projection)View3D.highlightIssue({beamId:id,pending:unknown(beam)},[{poly:projection.poly,ranges:vertical?[[vertical.bottom,vertical.top]]:[]}],{review:true});
   else if(projection){
    const ns='http://www.w3.org/2000/svg';
    marker=document.createElementNS(ns,'g');marker.setAttribute('id','beam-review-location');
    marker.setAttribute('transform',`rotate(${drawingRotation()})`);
    marker.innerHTML=`<polygon points="${projection.poly.map(p=>p.join(',')).join(' ')}" fill="rgba(223,79,20,.18)" stroke="#ce4e18" stroke-width="3" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
    $('#plan').append(marker);zoomToBox(bbox(projection.poly),750);
   }
  }
  function key(e){
   if(!$('#dlg').hidden||e.key==='Tab')return;
   e.stopImmediatePropagation();
   if(e.key==='Escape'){e.preventDefault();close();}
  }
  function close(){
   document.removeEventListener('keydown',key,true);
   marker?.remove();unmount();app.classList.remove('beam-reviewing');
   inactive.forEach(el=>el.inert=false);syncPaneBtns();
   if(sameWork()){
    if(JSON.stringify(ui.sel)!==JSON.stringify(origin.selection))select(origin.selection);
    ui.sceneMove=origin.sceneMove;ui.panelScope=origin.scope;renderPanel({sceneFirst:is3D()});
    if(scene&&is3D())View3D.restoreInspectionView(scene);
    else if(!is3D()){Object.assign(view,origin.viewport);applyView();}
   }

   const focus=origin.focus instanceof HTMLElement&&origin.focus.getClientRects().length?origin.focus:$('.project-stages [aria-current="step"]');
   focus?.focus({preventScroll:true});
   onClose?.();
  }
  selector.onchange=()=>{
   if(!sameWork()){ $('#beam-review-error').textContent=t('方案已改变，请关闭后重新核对。','The design changed. Reopen the review.');return;}
   id=selector.value;show();
  };
  $('#beam-review-form').onsubmit=e=>{
   e.preventDefault();
   try{
    if(!sameWork()||level!==P.ceilingHeight(state)||JSON.stringify(currentArchitecture()?.draft.beams?.find(b=>b.id===id))!==expected)throw Error(t('方案或梁数据已变化，请关闭后重新核对。','The design or beam changed. Reopen the review.'));
    applyBeamHeight(id,'beam-review-bottom','beam-review-top');
   }catch(error){$('#beam-review-error').textContent=error.message;return;}
   close();toast(t('梁高已应用，可撤销。','Beam height applied. Undo is available.'));
  };
  $('#beam-review-cancel').onclick=close;
  document.addEventListener('keydown',key,true);
  show();$('#beam-review-bottom').focus({preventScroll:true});
  return true;
 }
 function settings(){
  content(`<h3>${t('当前方案层高','Current design ceiling height')}</h3><div class="project-grid">${field('project-ceiling-height',t('层高 mm','Ceiling height mm'),P.ceilingHeight(state),'number','min="1000" max="10000" step="10"')}</div><p>${t('从地面到天花板的净高度；用于三维墙体／天花板、热水器顶部预留和墙面预算。随项目和命名方案保存，可撤销。未设置的旧项目默认 2800 mm。卫生间、厨房等有吊顶的房间，可点击平面图中的房间，在属性面板单独设置净高；留空沿用此值。','Clear height from floor to ceiling, used by 3D walls/ceilings, heater top clearance and wall estimates. Saved with projects and designs; undoable. Older projects default to 2800 mm. Select a room on the plan to set its clear height in Properties; leave empty to inherit this value.')}</p><button class="btn primary" id="project-ceiling-save">${t('应用层高','Apply ceiling height')}</button>`);
  $('#project-ceiling-save').onclick=()=>{try{const value=$('#project-ceiling-height').value.trim();if(!value)throw Error(t('请输入层高','Enter a ceiling height'));const height=P.ceilingHeight({ceilingHeight:Number(value)});P.validateBeamCeiling(state,height);mutate(()=>state.ceilingHeight=Math.round(height));closeDialog();toast(t('层高已更新，可撤销。','Ceiling height updated; undoable.'));}catch(e){error(e);}};
 }
 function structure(){const a=currentArchitecture();if(!a){content(`<p>${t('当前为内置示例户型。编辑时将自动创建独立副本，保留当前布置与内置原图。','Import your DXF or image to work with an editable original structure.')}</p><button class="btn primary" id="pr-edit">${t('创建副本并编辑','Import your floor plan')}</button>`);$('#pr-edit').onclick=()=>{closeDialog();$('#tracePlan').click();};return;}
  const current=FurnishDraft.build(a.draft),base=a.baseline?FurnishDraft.build(a.baseline):current,c=a.baseline?P.changes(a.baseline,a.draft):{removed:[],added:[]},q=P.quantities(current,a);
  content(`<p><b>${a.phase==='survey'?t('阶段 1：原始结构录入（未锁定）','Stage 1: original survey (unlocked)'):t('阶段 2：装修设计（结构已锁定）','Stage 2: design (structure locked)')}</b></p><p>${t('先补录已有门窗、核对每段墙的类型与尺寸，再确认原始结构。装修阶段修改非承重墙；红色虚线为拆除，绿色为新增／移动。','Record existing openings and verify wall types before confirmation. Red = removed; green = added/moved.')}</p><div class="project-grid"><div><h4>${t('原始户型','Original')}</h4>${planThumb(base)}</div><div><h4>${t('当前方案','Current design')}</h4>${planThumb(current)}</div></div><p>${t(`当前 ${q.rooms} 个房间，净面积 ${q.net.toFixed(2)} m²；拆除 ${q.removed.toFixed(2)} m，新建 ${q.added.toFixed(2)} m。`,`Current: ${q.rooms} rooms, ${q.net.toFixed(2)} m²; removed ${q.removed.toFixed(2)} m, added ${q.added.toFixed(2)} m.`)}</p><p>${t('主界面拆改工具会移除完整中心线墙段并重算房间；红色拆除墙上再次点击可恢复。','Demolition removes a complete wall segment and recalculates rooms; click the red removed wall to restore.')}</p><button class="btn primary" id="pr-edit">${t('录入／编辑墙体与已有门窗','Edit walls and existing openings')}</button><button class="btn" id="pr-copy-survey">${t('复制原始户型重新核对','Copy original for a new survey')}</button><button class="btn" id="pr-diff">${t('下载拆改对比 SVG','Download change drawing SVG')}</button>`);
  if(a.draft.beams?.length){
   $('#project-content').insertAdjacentHTML('beforeend',`<section><h3>房梁离地高度</h3><p>梁底／梁顶均为距完成地面的高度（mm），不随图纸比例缩放。两项都留空表示待核对；已录入的梁参与三维开启检查。修改可撤销，锁定阶段也可补录实测高度。</p>${a.draft.beams.map((b,i)=>`<fieldset data-beam-form="${esc(b.id)}"><legend>${esc(b.name||b.id)} · ${esc(b.id)}</legend>${beamFields(b,'beam-bottom-'+i,'beam-top-'+i)}<button class="btn primary" data-beam-apply="${i}">确认梁高度</button><button class="btn" data-beam-cancel="${i}">取消输入</button><p data-beam-status>${FurnishDraft.beamVertical(b,P.ceilingHeight(state))&&!FurnishDraft.beamVertical(b,P.ceilingHeight(state)).assumed?'已录入，参与三维检查':'高度待核对，三维使用默认示意'}</p></fieldset>`).join('')}</section>`);
   document.querySelectorAll('[data-beam-apply]').forEach(button=>button.onclick=()=>{const i=+button.dataset.beamApply;try{applyBeamHeight(a.draft.beams[i].id,'beam-bottom-'+i,'beam-top-'+i);open('structure');}catch(e){error(e);}});
   document.querySelectorAll('[data-beam-cancel]').forEach(button=>button.onclick=()=>open('structure'));
  }
  document.querySelectorAll('#project-content svg').forEach(s=>s.classList.add('project-thumb'));$('#pr-edit').onclick=()=>{closeDialog();$('#tracePlan').click();};$('#pr-copy-survey').onclick=()=>{const draft=clone(a.baseline||a.draft);draft.id='custom_'+uid();draft.name=draft.name.slice(0,65)+t(' · 重新核对',' · New survey');const plan=FurnishDraft.build(draft);store.customPlans.push(draft);PLANS.push(plan);store.work[plan.id]=freshWork(plan);store.work[plan.id].architecture={draft,phase:'survey'};closeDialog();setPlan(plan.id);$('#tracePlan').click();};$('#pr-diff').onclick=()=>{const b=current.bounds,wall=(w,d,color,dashed)=>{const r=FurnishDraft.wallRect(w,d.scale,d.walls);return `<rect x="${r[0]}" y="${r[1]}" width="${r[2]-r[0]}" height="${r[3]-r[1]}" fill="${color}" ${dashed?'stroke="#c64a36" stroke-dasharray="80 50" stroke-width="20"':''}/>`;};const drawing=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><title>${esc(a.draft.name)} · 红：拆除；绿：新建；灰：保留 · 单位 mm</title>${a.draft.walls.map(w=>wall(w,a.draft,'#aaa',false)).join('')}${c.removed.map(w=>wall(w,a.baseline,'#f4d4cf',true)).join('')}${c.added.map(w=>wall(w,a.draft,'#168269',false)).join('')}</svg>`;download('拆改对比.svg',new Blob([drawing],{type:'image/svg+xml'}));};
 }
 function compare(){const designs=store.designs.filter(d=>d.planId===PLAN.id&&d.editable===true),choices=[{id:'current',name:t('当前工作方案','Current work'),work:state},...designs];content(`<p>${t('比较同一原始户型的布局、净面积、拆改量和完整预算。保存方案会保留独立墙体、家具与工程费用。','Compare layout, area, wall changes and total costs; each saved design has independent geometry and costs.')}</p><div class="project-grid">${['a','b'].map((id,i)=>`<label>${t('方案','Design')} ${id.toUpperCase()}<select id="cmp-${id}">${choices.map((d,j)=>`<option value="${esc(d.id)}" ${j===Math.min(i,choices.length-1)?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label>`).join('')}</div><div id="cmp-result"></div><div class="project-grid" style="margin-top:15px">${field('cmp-name',t('保存当前方案名称','Save current design name'),'方案 '+(designs.length+1))}${field('cmp-note',t('方案备注（随方案备份）','Design notes (included in backup)'),state.designNote||'','text','maxlength="500"')}<button class="btn primary" id="cmp-save">${t('保存当前方案','Save current design')}</button></div>`);
  const show=()=>{const pair=['a','b'].map(id=>choices.find(d=>d.id===$('#cmp-'+id).value)),stats=pair.map(d=>summary(d.work)),keys=[['rooms','房间数'],['net','净面积 m²'],['removed','拆墙 m'],['added','新建墙 m'],['total','工程预算合计 ¥']];$('#cmp-result').innerHTML=`<div class="project-grid">${pair.map(d=>`<div><h4>${esc(d.name)}</h4>${planThumb(planFor(d.work))}<p>${d.work.furniture.length} ${t('件家具','items')} · ${esc(d.work.designNote||t('无备注','No notes'))}</p></div>`).join('')}</div><table class="project-table"><thead><tr><th>${t('指标','Metric')}</th><th>A</th><th>B</th><th>B − A</th></tr></thead><tbody>${keys.map(([k,n])=>`<tr><td>${n}</td><td>${(k==='total'?Math.round(stats[0][k]).toLocaleString():stats[0][k].toFixed(2))}</td><td>${(k==='total'?Math.round(stats[1][k]).toLocaleString():stats[1][k].toFixed(2))}</td><td style="font-weight:700;color:${Math.abs(stats[1][k]-stats[0][k])>.005?'var(--accent)':'inherit'}">${(k==='total'?Math.round(stats[1][k]-stats[0][k]).toLocaleString():(stats[1][k]-stats[0][k]).toFixed(2))}</td></tr>`).join('')}</tbody></table>`;const addFurniture=(s,d)=>{const b=planFor(d.work).bounds;s.classList.add('project-thumb');if(d.work.architecture?.baseline){const a=d.work.architecture,c=P.changes(a.baseline,a.draft);s.innerHTML+=[...c.removed.map(w=>({w,d:a.baseline,color:'#c64a36',dash:'80 50'})),...c.added.map(w=>({w,d:a.draft,color:'#17806c',dash:''}))].map(({w,d,color,dash})=>{const r=FurnishDraft.wallRect(w,d.scale,d.walls);return `<rect x="${r[0]}" y="${r[1]}" width="${r[2]-r[0]}" height="${r[3]-r[1]}" fill="none" stroke="${color}" stroke-width="25" stroke-dasharray="${dash}"/>`;}).join('');}s.innerHTML+=d.work.furniture.map(f=>`<polygon points="${P.polygon(f).map(p=>p.join(',')).join(' ')}" fill="${/^#[0-9a-f]{3,8}$/i.test(f.color)?f.color:'#cda'}" stroke="#685c4f" stroke-width="15"/>`).join('');};const drawings=[...document.querySelectorAll('#cmp-result svg')];drawings.forEach((s,i)=>addFurniture(s,pair[i]));
      const boxes=drawings.map(s=>s.getAttribute('viewBox').split(' ').map(Number)),left=Math.min(...boxes.map(b=>b[0])),top=Math.min(...boxes.map(b=>b[1])),right=Math.max(...boxes.map(b=>b[0]+b[2])),bottom=Math.max(...boxes.map(b=>b[1]+b[3]));let view=[left,top,right-left,bottom-top];const sync=()=>drawings.forEach(s=>s.setAttribute('viewBox',view.join(' ')));sync();
      drawings.forEach(s=>{s.style.touchAction='none';s.setAttribute('aria-hidden','false');s.setAttribute('aria-label','方案对比：触摸板双指同步平移、捏合同步缩放；鼠标滚轮缩放，拖动平移，双击复位');s.onwheel=e=>{e.preventDefault();const action=FurnishNavigation.wheel(e);if(action.kind==='pan'){view=FurnishNavigation.panBox(view,s,action.x,action.y);sync();return;}const factor=1/action.factor;if(view[2]*factor<100||view[2]*factor>200000)return;view=[view[0]+view[2]*(1-factor)/2,view[1]+view[3]*(1-factor)/2,view[2]*factor,view[3]*factor];sync();};let drag=null;s.onpointerdown=e=>{drag=[e.clientX,e.clientY,...view];s.setPointerCapture(e.pointerId);};s.onpointermove=e=>{if(!drag)return;const r=s.getBoundingClientRect(),scale=Math.max(view[2]/r.width,view[3]/r.height);view=[drag[2]-(e.clientX-drag[0])*scale,drag[3]-(e.clientY-drag[1])*scale,drag[4],drag[5]];sync();};s.onpointerup=s.onpointercancel=()=>drag=null;s.ondblclick=()=>{view=[left,top,right-left,bottom-top];sync();};});
      $('#cmp-result').insertAdjacentHTML('afterbegin','<p class="project-note">触摸板双指平移／捏合缩放 · 鼠标滚轮缩放 · 拖动平移 · 双击复位。承重：黑色／点线；外墙：灰色／长虚线；非承重：棕色／实线；拆除：红色虚线；新增／移动：绿色轮廓。</p>');};$('#cmp-a').onchange=$('#cmp-b').onchange=show;show();$('#cmp-save').onclick=()=>{const name=$('#cmp-name').value.trim();if(designs.length>=100)return error(Error('每个户型最多 100 份命名方案'));if(!name||name.length>80)return error(Error(t('名称须为 1–80 个字符','Name must be 1–80 characters')));try{const note=$('#cmp-note').value.trim().slice(0,500);FurnishDesignUI.createDesign(name,note);open('compare');}catch(e){error(e);}};
 }
 function backup(){
  const designs=store.designs.filter(d=>d.planId===PLAN.id),named=designs.filter(d=>d.editable===true).length;
  content(`<p id="file-project-scope">${t(`导出「${esc(PLAN.name)}」的当前布置、${named} 个设计方案、${designs.length-named} 条历史记录、家具库及附件。`,`Export the current layout of “${esc(PLAN.name)}”, ${named} designs, ${designs.length-named} history entries, furniture library and attachments.`)}</p><button class="btn primary" id="pr-export">${t('导出完整项目','Export full project')}</button><h4>${t('附加原始图纸／报价文件','Attach source drawings / quotes')}</h4><p class="project-note">${t('每个附件上限 2 MB，最多 5 个。附件保存在本机并随项目导出。','Up to five attachments, 2 MB each. Attachments are stored locally and included in the project export.')}</p><button class="btn" id="pr-attach">${t('添加源文件附件','Attach source file')}</button><input id="pr-asset" type="file" hidden><div id="pr-assets"></div>`);
  const list=()=>{$('#pr-assets').innerHTML=(state.assets||[]).map((a,i)=>`<p>${esc(a.name)} <button class="btn" data-asset-download="${i}">${t('下载','Download')}</button><button class="btn" data-asset-delete="${i}">${t('移除','Remove')}</button></p>`).join('');document.querySelectorAll('[data-asset-download]').forEach(b=>b.onclick=()=>{const a=state.assets[+b.dataset.assetDownload],bytes=Uint8Array.from(atob(a.data),c=>c.charCodeAt(0));download(a.name,new Blob([bytes],{type:'application/octet-stream'}));});document.querySelectorAll('[data-asset-delete]').forEach(b=>b.onclick=()=>{mutate(()=>state.assets.splice(+b.dataset.assetDelete,1));list();});};list();
  $('#pr-export').onclick=()=>exportPlan(PLAN.id);
  $('#pr-attach').onclick=()=>$('#pr-asset').click();$('#pr-asset').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>2e6||(state.assets||[]).length>=5)throw Error('附件最多 5 个，每个上限 2 MB');const bytes=new Uint8Array(await file.arrayBuffer());let data='';for(let i=0;i<bytes.length;i+=0x8000)data+=String.fromCharCode(...bytes.subarray(i,i+0x8000));mutate(()=>{(state.assets||=[]).push({name:file.name.slice(0,150),data:btoa(data)});});list();}catch(err){error(err);}finally{e.target.value='';}};
 }
 function projectPreview(payload){
  const plan=P.previewPlan(payload,PLANS),work=payload.current,q=P.quantities(plan,work.architecture),outside=work.furniture.filter(f=>!P.fitsInRooms(plan.rooms,P.polygon(f))).length;
  const furniture=work.furniture.map(f=>`<polygon data-preview-furniture="${esc(f.id)}" points="${P.polygon(f).map(p=>p.join(',')).join(' ')}" fill="${/^#[0-9a-f]{3,8}$/i.test(f.color)?f.color:'#bd9d78'}" stroke="#685c4f" stroke-width="15" opacity=".75"/>`).join(''),windows=(plan.wins||[]).map(w=>`<rect x="${w.rect[0]}" y="${w.rect[1]}" width="${w.rect[2]-w.rect[0]}" height="${w.rect[3]-w.rect[1]}" fill="#dcecf8" stroke="#4f7394" stroke-width="15"/>`).join('');
  return `<div id="project-import-preview" data-preview-plan="${esc(plan.id)}"><p>${esc(payload.name||plan.name)} · ${q.rooms} 个房间 · 净面积 <b id="import-preview-area">${q.net.toFixed(2)}</b> m²</p>${planThumb(plan).replace('<svg ','<svg class="project-thumb" ').replace('</svg>',furniture+windows+'</svg>')}<p>${work.furniture.length} 件家具 · ${payload.designs.filter(d=>d.editable===true).length} 份设计方案 · ${payload.designs.filter(d=>d.editable!==true).length} 份历史记录 · ${(work.assets||[]).length} 个附件 · ${(work.measures||[]).length} 条测量 · ${(work.notes||[]).length} 条标注</p><p>${work.architecture?(work.architecture.phase==='design'?'原始结构已锁定':'原始结构未锁定'):'内置户型方案'}；按文件中的布置、门窗和拆改生成预览。</p>${outside?`<p class="project-note" id="import-position-note">${outside} 件家具占地未完全位于房间范围内，载入后保留原位置。缩略图以墙体范围为主；载入后可定位检查，或主动点击“移回”。</p>`:''}${payload.designs.length?`<details id="import-design-list"><summary>查看文件中的全部方案与历史记录</summary><ul>${payload.designs.map(d=>`<li>${esc(d.name)}${d.editable===true?'':'（历史记录）'}</li>`).join('')}</ul></details>`:'<p class="project-note">此文件没有命名方案或历史记录，仅包含当前布置。若需迁移全部方案，请在旧电脑选择“导出完整项目”。</p>'}<details><summary>查看门窗尺寸</summary><table class="project-table"><thead><tr><th>名称</th><th>宽 mm</th><th>高 mm</th><th>窗台高 mm</th></tr></thead><tbody>${P.openingSchedule(plan,work).map(o=>`<tr><td>${esc(o.name)}</td><td>${esc(o.width)}</td><td>${o.height}</td><td>${o.sill}</td></tr>`).join('')}</tbody></table></details></div>`;
 }
 function restore(input){input=P.unpack(P.pack(input));P.previewPlan(input,PLANS);const merged=P.mergeCatalog(store.custom||[],input,()=> 'c'+uid());let payload=merged.payload,id=payload.planId;
  if(payload.current.architecture){const existing=store.work[id]?.architecture;if(existing?.baseline&&JSON.stringify(existing.baseline)!==JSON.stringify(payload.current.architecture.baseline)){id='custom_'+uid();payload=P.copyProject(payload,id);}payload.current.plan=id;}
  const work=P.validateWork(payload.current),target=work.architecture?FurnishDraft.build(work.architecture.draft):PLANS.find(p=>p.id===id);if(!target)throw Error('项目引用了不存在的内置户型');const fixed=fixWork(work,target),incoming=payload.designs.map(d=>({id:'d'+uid(),name:d.name,planId:id,ts:d.ts||Date.now(),...(d.editable===true?{editable:true}:{}),work:fixWork(P.validateWork(d.work),target)})),designs=P.mergeDesigns(store.designs,incoming,id);
  snapshot(true,state,'加载项目前');if(PLAN.id!==id&&store.work[id])snapshot(true,store.work[id],'加载项目前',id);registerCustomWork(fixed);
  if(PLAN.id!==id)setPlan(id);save();if(store.activeDesigns)delete store.activeDesigns[id];const before=snap();state=fixed;store.designs=designs;store.custom=merged.catalog;ui.sel=null;commit(before);renderAll();buildCats();buildLib();renderDesigns();buildPlanList();
 }
 function highlightIssue(item){
  $('#gSpaceFocus')?.remove();const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id='gSpaceFocus';g.setAttribute('pointer-events','none');
  const volumes=spaceIssueVolumes(planFor(state),state.furniture,item,state.spaceThreshold||800),polygons=volumes.map(v=>v.poly);
  window.View3D?.highlightIssue(item,volumes);
  g.innerHTML=polygons.map(p=>`<polygon points="${p.map(v=>v.join(',')).join(' ')}" fill="rgba(228,94,43,.15)" stroke="#e45e2b" stroke-width="3" vector-effect="non-scaling-stroke"/>`).join('')+(item.at?`<circle cx="${item.at[0]}" cy="${item.at[1]}" r="100" fill="none" stroke="#e45e2b" stroke-width="3" vector-effect="non-scaling-stroke"/>`:'')+`<title>${esc(item.message)}</title>`;svg.append(g);setTimeout(()=>g.remove(),8000);
 }
 function space(){
  content(`<form class="project-space-controls"><label for="space-passage">${t('通道间隙阈值（mm）','Gap threshold (mm)')}<input id="space-passage" type="number" min="300" max="2000" step="any" required value="${state.spaceThreshold||800}"></label><button class="btn primary" id="space-run" type="submit">${t('检查当前方案','Check current design')}</button></form>
  <p class="project-note">${t('按此阈值提示局部狭窄处。完整动线需要现场复核。定位会高亮相关家具、门扇或间隙。','The threshold flags local pinch points. Verify the complete route on site. Locate highlights the relevant furniture, door or gap.')}</p>
  <p id="space-check-status" role="status"></p><div id="space-results"></div>`);
  const form=$('.project-space-controls'),input=$('#space-passage'),run=$('#space-run'),status=$('#space-check-status'),results=$('#space-results');
  const views=[['unresolved','需处理','To review'],['pending','信息不足','Missing info'],['accepted','已核对','Reviewed'],['all','全部','All']];
  const category=issue=>issue.ignored?'accepted':issue.pending?'pending':'unresolved';
  let filter='unresolved',issues=[],checkedRevision,sourceWork,request=0,restoreFocus=false;
  const stale=()=>sourceWork!==state||checkedRevision!==spaceRevision;
  function render(focus){
   const counts={unresolved:0,pending:0,accepted:0,all:issues.length};
   for(const issue of issues)counts[category(issue)]++;
   const rows=issues.map((v,i)=>({v,i})).filter(({v})=>filter==='all'||category(v)===filter);
   results.innerHTML=`<div class="project-space-filters" role="group" aria-label="${t('按核对状态筛选','Filter by review status')}">${views.map(([id,zh,en])=>`<button class="btn ${filter===id?'on':''}" data-project-space-filter="${id}" aria-pressed="${filter===id}">${t(zh,en)} · ${counts[id]}</button>`).join('')}</div>
   ${rows.length?`<table class="project-table project-space-table"><thead><tr><th scope="col">${t('对象','Object')}</th><th scope="col">${t('问题','Finding')}</th><th scope="col">${t('操作','Actions')}</th></tr></thead><tbody>${rows.map(({v,i})=>`<tr><th scope="row">${esc(nm(v.name))}</th><td><small>${t(...views.find(([id])=>id===category(v)).slice(1))}</small>${esc(v.message)}</td><td><div class="project-space-actions"><button class="btn" data-space-focus="${i}">${t('定位','Locate')}</button><button class="btn" data-space-ignore="${i}">${v.ignored?t('恢复提示','Restore warning'):t('确认后忽略','Mark reviewed')}</button></div></td></tr>`).join('')}</tbody></table>`:`<p class="muted">${t('此分类没有事项。','No findings in this category.')}</p>`}`;
   if(focus)results.querySelector(`[data-project-space-filter="${filter}"]`).focus({preventScroll:true});
  }
  function reset(message=''){
   request++;run.disabled=false;results.removeAttribute('aria-busy');results.replaceChildren();status.textContent=message;
  }
  const changed=()=>reset(t('方案或阈值已有变化，请重新检查。','The design or threshold changed. Run the check again.'));
  input.oninput=changed;
  form.onsubmit=e=>{
   e.preventDefault();
   if(run.disabled||!form.reportValidity())return;
   const threshold=input.valueAsNumber,work=state,revision=spaceRevision;
   const token=++request;
   run.disabled=true;results.replaceChildren();results.setAttribute('aria-busy','true');
   status.textContent=t('正在核对当前方案…','Checking the current design…');
   error({message:''});
   let steps;
   function advance(){
    if(token!==request||!form.isConnected){steps?.return();return;}
    if(work!==state||revision!==spaceRevision){steps?.return();changed();return;}
    try{
     steps??=P.reviewSteps(planFor(work),{...work,spaceThreshold:threshold});
     const start=performance.now();let step;
     do{step=steps.next();}while(!step.done&&performance.now()-start<8);
     if(!step.done){setTimeout(advance,0);return;}
     if(threshold!==(state.spaceThreshold||800))mutate(()=>state.spaceThreshold=threshold);
     issues=step.value;sourceWork=state;checkedRevision=spaceRevision;
     reset(t(`检查完成 · ${issues.length} 项`,`Check complete · ${issues.length} findings`));
     render(restoreFocus);restoreFocus=false;
    }catch(err){restoreFocus=false;reset(t('空间核对未完成。','Space check did not finish.'));error(err);}
   }
   requestAnimationFrame(()=>setTimeout(advance,0));
  };
  results.onclick=e=>{
   const button=e.target.closest('button');if(!button)return;
   if(stale()){changed();return;}
   if(button.dataset.projectSpaceFilter){filter=button.dataset.projectSpaceFilter;render(true);return;}
   const index=Number(button.dataset.spaceIgnore??button.dataset.spaceFocus);
   const item=issues[index];if(!item)return;
   if(button.hasAttribute('data-space-focus')){locateIssue(item);return;}
   const {ignored,...issue}=item,records=state.spaceIgnored||[];
   try{
    const key=P.checkFingerprint(issue,planFor(state),state.furniture,state.spaceThreshold||800);
    mutate(()=>state.spaceIgnored=ignored?records.filter(v=>v!==key):[...records.slice(-99),key]);
    // Apply the whole retained list, including any record evicted by its limit.
    restoreFocus=true;run.click();
   }catch(err){error(err);}
  };
 }
 function budgetNavigation(active){
  return `<div class="actions budget-navigation" role="group" aria-label="${t('预算与采购视图','Budget and procurement views')}">
   <button type="button" class="btn" data-budget-view="budget" aria-pressed="${active==='budget'}">${t('预算明细','Budget items')}</button>
   <button type="button" class="btn" data-budget-view="orders" aria-pressed="${active==='orders'}">${t('订单台账','Order ledger')}</button>
   <button type="button" class="btn" data-budget-view="purchases" aria-pressed="${active==='purchases'}">${t('模型采购参考','Model purchase reference')}</button>
   <button type="button" class="btn" data-price-details>${t('计价依据','Price sources')}</button>
   <button type="button" class="btn" data-material-specs>${t('材料规格与损耗','Material pricing')}</button></div>`;
 }
 function bindBudgetNavigation(active,{views={},capture}={}){
  const workspace=$('#dlgBody .budget-navigation').closest('.purchase-workspace');
  workspace.addEventListener('click',e=>{
   const button=e.target.closest('[data-price-details],[data-material-specs]');
   if(!button)return;
   e.stopPropagation();
   const back=capture?.();
   const resume=(view=active)=>{
    if(!$('#dlg').hidden)return;
    if(view===active)back?.(views);
    else switchView(view,back);
   };
   if(button.hasAttribute('data-price-details'))FurnishWorkflowTools.priceDetails(resume);
   else FurnishWorkflowTools.materialSpecs(resume);
  });
  const selector='#dlgBody .budget-navigation [data-budget-view]';
  document.querySelectorAll(selector).forEach(button=>button.onclick=()=>switchView(button.dataset.budgetView));
  function switchView(view,back){
   if(view===active)return;
   const nextViews={...views};
   if(capture)nextViews[active]=back||capture();
   const openView=nextViews[view]||({
    budget:views=>open('budget',{views}),
    purchases:views=>FurnishPurchases.open('all',{views}),
    orders:views=>FurnishPurchasingUI.open({views})
   })[view];
   openView(nextViews);
   $(`#dlgBody .budget-navigation [data-budget-view="${view}"]`)?.focus({preventScroll:true});
  }
 }
 function costs(options={}){
  const sectionLabels=Object.fromEntries(Object.entries(P.budgetSections).map(([id,label])=>[id,t(...label)]));
  const suggestions={base:['水电施工','泥瓦施工','木工施工','油工施工','安装','其他'],materials:['主材','定制'],appliances:['厨房电器','清洁与洗护','暖通与热水','影音与智能'],soft:['成品家具','窗帘与遮阳','床垫与床品','灯具','陈设与收纳'],unassigned:[]};
  const sources={manual:'手填工程量',net:'当前净面积',paint:'墙面涂刷面积',removed:'拆墙长度',added:'新建墙长度'};
  const notes=[['measurementRule','计量规则'],['materialNote','材料备注'],['workNote','工艺／安装备注'],['reviewNote','疑问与修改意见']];
  const money=amount=>P.purchaseMoney(amount,2);
  const quantities=()=>P.quantities(planFor(state),state.architecture);
  let editing=-1,insertAfter=-1,origin,manualQuantity='',purchaseRefs,openedDraft;
  const selectedSections=new Set(),collapsed=new Set(),expandedSpecs=new Set();
  const shownSpecs=new Map();
  let shownGroups=[],shownEntries=[],chartSection=null,chartGroupId=null,ledger,renderedBudget,inlineNote;
  const purchaseStatus={planned:'未购买',ordered:'已下单',received:'已到货／完工','partial-receipt':'部分到货','partial-order':'部分下单'};
  const categoryOf=row=>row.section||'unassigned';
  const draftEdited=()=>FurnishPurchasing.signature(openedDraft)!==FurnishPurchasing.signature(read());
  content(`<div class="purchase-workspace cost-workspace">
   ${budgetNavigation('budget')}
   <div id="cost-summary" class="purchase-overview"></div>
   <div class="cost-summary-footer">
    <p id="cost-notices" class="project-note"></p>
    <div id="cost-selection" role="status"></div>
   </div>
   <div class="cost-tools">
    <div class="actions" id="cost-group-tools">
     <select id="cost-jump" class="cost-group-jump" aria-label="跳转预算分组"></select>
     <button type="button" class="btn" id="cost-collapse">折叠全部</button>
    </div>
    <div class="actions"><button type="button" class="btn" id="cost-chart-toggle" aria-pressed="false" aria-controls="cost-chart">预算图表</button><button type="button" class="btn" id="cost-parameters" aria-pressed="false">材料用量估算</button><button type="button" class="btn" id="cost-export">导出完整报价 CSV</button><button type="button" class="btn primary" id="cost-new">新增条目</button></div>
   </div>
   <div class="purchase-browser cost-browser" id="cost-browser">
    <div id="purchase-results" tabindex="0" role="region" aria-label="工程预算明细"><table class="project-table purchase-table">
     <colgroup><col class="cost-text-column" span="2"><col class="cost-value-column" span="5"><col class="cost-text-column"></colgroup>
     <thead><tr><th scope="col">项目</th><th scope="col">工艺／安装</th><th scope="col" class="cost-unit">单位</th><th scope="col" class="purchase-number">工程量</th><th scope="col" class="purchase-number">单价</th><th scope="col" class="purchase-number">预算</th><th scope="col" class="purchase-number">累计实付</th><th scope="col">备注</th></tr></thead><tbody id="cost-rows"></tbody>
    </table></div>
    <form id="cost-editor" novalidate>
      <div class="cost-editor-heading">
       <div><h2 id="cost-heading"></h2><p id="cost-location" class="project-note" hidden></p><div id="cost-locations" class="actions" hidden></div></div>
       <div class="actions" id="cost-item-nav" role="group" aria-label="预算条目导航">
        <button type="button" class="btn" id="cost-prev" aria-label="上一项预算条目">上一项</button>
        <button type="button" class="btn" id="cost-next" aria-label="下一项预算条目">下一项</button>
       </div>
      </div>
     <div class="cost-fields">
      <section class="cost-editor-section" aria-labelledby="cost-pricing-heading">
       <h3 id="cost-pricing-heading">项目与计价</h3>
       ${field('cost-name','项目名称','','text','maxlength="80"')}
       <div class="cost-editor-meta">
        <label>分类<select id="cost-section">${Object.entries(sectionLabels).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
        ${field('cost-group','分组','','text','maxlength="40" list="cost-groups"')}<datalist id="cost-groups"></datalist>
       </div>
       <div class="cost-editor-meta">
        <label>工程量来源<select id="cost-source">${Object.entries(sources).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
        <label id="cost-quantity-hint" hidden>工程量待定原因<select id="cost-pending-reason">
         <option value="site">待实测</option><option value="rule">计量规则待确认</option>
        </select></label>
       </div>
       <div class="cost-editor-pricing">
        ${field('cost-quantity','工程量',1,'number','min="0" step="any"')}
        ${field('cost-unit','单位','项','text','maxlength="12" list="cost-units"')}<datalist id="cost-units">${['项','m','m²','根','樘','套','个','件'].map(unit=>`<option value="${unit}">`).join('')}</datalist>
        ${field('cost-price','单价（元）','','number','min="0" step="any" placeholder="待询价"')}
        <div class="cost-editor-subtotal"><span>预算小计</span><output id="cost-preview">—</output></div>
       </div>
      </section>
      <section id="cost-purchase" aria-label="购买与实付" hidden></section>
      <section class="cost-editor-section" aria-labelledby="cost-notes-heading">
       <h3 id="cost-notes-heading">计量与备注</h3>
       ${notes.map(([key,label])=>`<label>${label}<textarea id="cost-${key}" maxlength="1000" rows="2"></textarea></label>`).join('')}
      </section>
     </div>
     <div class="cost-editor-actions">
      <p id="cost-error" class="project-error" role="alert"></p>
      <div class="cost-editor-controls">
       <div class="actions">
       <button type="button" class="btn danger" id="cost-delete">删除</button>
       <button type="button" class="btn" id="cost-copy">复制</button>
       </div>
       <div class="actions">
       <button type="button" class="btn" id="cost-reset">取消修改</button>
       <button type="submit" class="btn" id="cost-add-next">保存并新增</button>
       <button type="submit" class="btn primary" id="cost-add">保存条目</button>
       </div>
      </div>
     </div>
    </form>
   </div>
   <section id="cost-chart" aria-labelledby="cost-chart-heading" hidden></section>
   <section id="cost-settings" aria-label="材料用量估算" hidden></section>
  </div>`);
  const input=key=>$('#cost-'+key);
  const form=input('editor');
  bindBudgetNavigation('budget',{views:options.views,capture:()=>{
   const values=Object.fromEntries([...form.querySelectorAll('.cost-editor-section :is(input,textarea,select)[id]')].map(el=>[el.id,el.value]));
   const resume={values,editing,insertAfter,manualQuantity,origin,purchaseRefs,openedDraft,sections:[...selectedSections],
    scroll:form.querySelector('.cost-fields').scrollTop,view:!input('settings').hidden?'settings':!input('chart').hidden?'chart':'details'};
   return views=>open('budget',{views,resume});
  }});
  const inScope=section=>!selectedSections.size||selectedSections.has(section);
  function read(){
   const source=input('source').value,qty=input('quantity'),price=input('price');
   const pending=source==='manual'&&!qty.value&&!qty.validity.badInput;
   const row={name:input('name').value.trim(),unit:input('unit').value.trim(),source,
    quantity:source==='manual'?(pending?0:qty.valueAsNumber):Number(manualQuantity||0),price:!price.value&&!price.validity.badInput?null:price.valueAsNumber,
    section:input('section').value,group:input('group').value.trim()};
   if(pending){
    row.pending=true;
    if(input('pending-reason').value==='rule')row.pendingReason='rule';
   }
   if(purchaseRefs)row.purchaseRefs=purchaseRefs;
   const id=state.renovation?.[editing]?.id;
   if(id)row.id=id;
   for(const [key] of notes){const value=input(key).value.trim();if(value)row[key]=value;}
   return row;
  }
  function updateQuantity(){
   const source=input('source').value,automatic=source!=='manual';
   input('quantity').disabled=automatic;
   input('quantity-hint').hidden=automatic||!!input('quantity').value||input('quantity').validity.badInput;
   if(automatic){
    const q=quantities();
    input('quantity').value=q[source]??0;
   }
   const qty=input('quantity').valueAsNumber,price=input('price').valueAsNumber;
   input('preview').textContent=Number.isFinite(qty)&&Number.isFinite(price)?money(qty*price):'—';
  }
  function updateGroups(){
   const groupSuggestions=new Set([...suggestions[input('section').value],...(state.renovation||[]).filter(row=>(row.section||'unassigned')===input('section').value).map(row=>row.group).filter(Boolean)]);
   input('groups').innerHTML=[...groupSuggestions].map(name=>`<option value="${esc(name)}"></option>`).join('');
  }
  function edit(index,seed={},after=-1,revealSpec=false){
   editing=index;insertAfter=after;
   const rows=state.renovation||[],row=rows[index];
   origin=JSON.stringify(rows);
   const defaults={name:'',unit:'项',source:'manual',quantity:1,price:'',section:selectedSections.values().next().value||'base',group:''};
   const draft=row?{...row,section:row.section||'unassigned'}:{...defaults,...seed};
   purchaseRefs=draft.purchaseRefs;
   const targets=[...new Set((purchaseRefs||[]).map(ref=>ref.id))].filter(id=>getF(id));
   const locations=input('locations');
   locations.hidden=!targets.length;
   locations.replaceChildren();
   if(targets.length){
    const picker=document.createElement('select');picker.setAttribute('aria-label','关联家具');
    targets.forEach((id,i)=>{const f=getF(id),room=roomAt(f.cx,f.cy);picker.add(new Option((i+1)+' · '+nm(f.name)+' · '+nm(state.rooms?.[room?.id]?.name||room?.name||'未分区'),id));});
    const locate=document.createElement('button');locate.type='button';locate.className='btn';locate.textContent='定位家具';
    locate.onclick=()=>{
     if(draftEdited()||inlineNote?.isConnected)return toast('请先保存或取消预算修改');
     if(!getF(picker.value))return toast('家具已不存在');
     closeDialog();focusItem(picker.value);
    };
    locations.append(picker,locate);
   }
   input('heading').textContent=row?'编辑预算条目':'新增预算条目';
   for(const key of [...Object.keys(defaults),...notes.map(([key])=>key)])input(key).value=draft[key]??defaults[key]??'';
   if(draft.pending)input('quantity').value='';
   input('pending-reason').value=draft.pendingReason||'site';
   manualQuantity=input('quantity').value;
   input('delete').hidden=input('copy').hidden=!row;
   input('error').textContent='';
   form.querySelector('.cost-fields').scrollTop=0;
   updateGroups();updateQuantity();
   openedDraft=read();
   render(revealSpec?index:-1);
   renderPurchase();
  }
  function renderPurchase(message='',paidOrder){
   const panel=input('purchase');
   const activity=ledger.budgetActivity[editing];
   panel.hidden=!activity;
   if(panel.hidden)return;
   const {items,orders,direct,paid,status}=activity;
   const remaining=direct?[]:items.filter(item=>item.remaining>0);
   const ordered=items.filter(item=>item.ordered>=item.quantity).length,received=items.filter(item=>item.received>=item.quantity).length;
   const progress=orders.length&&items.length?` · 已下单 ${ordered}/${items.length} · 已到货 ${received}/${items.length}`:'';
   const editable=!orders.length||direct;
   const directStatus=direct?(direct.lines[0].received?'received':'ordered'):'planned';
   panel.innerHTML=`<div class="cost-purchase-head">
    <h3>购买与实付</h3>
    ${orders.length?`<span class="project-note">${purchaseStatus[status]}${progress} · 累计实付 ${money(paid)}</span>`:items.length?`<span class="project-note">关联 ${items.length} 项采购需求</span>`:''}
   </div>
   ${editable?`<div class="cost-actual-fields"><fieldset class="cost-purchase-status" aria-describedby="cost-purchase-status-help">
    <legend>购买状态</legend>
    <div>${['planned','ordered','received'].map(key=>`<label><input type="radio" name="cost-purchase-state" value="${key}" ${key===directStatus?'checked':''}>${purchaseStatus[key]}</label>`).join('')}</div>
   </fieldset>
   <div class="cost-payment-fields">
    <label>${orders.length?'直接登记实付':'累计实付'}（元）<input id="cost-actual-paid" type="number" min="0" max="10000000" step="0.01" value="${direct?.paid??''}" placeholder="0.00"></label>
    <button type="button" class="btn" id="cost-save-actual">保存购买记录</button>
   </div></div>
   <p id="cost-purchase-status-help" class="project-note">货物收齐或施工结束后标记完工，实付金额单独登记。</p>`:''}
   ${remaining.length?`<button type="button" class="btn cost-order-link" data-cost-buy>${remaining.length>200?'按订单登记前 200 项':'按订单登记'}</button>`:''}
   ${orders.map((order,i)=>`<details class="cost-payment" ${order.id===paidOrder?'open':''}>
    <summary>${esc(order.label||'关联订单')} · ${order.shared?`本条分摊 ${money(order.share)} · 整单`:''}已付 ${money(order.paid)} / ${money(order.total)} · ${order.paid>=order.total?'已付清':'待付 '+money(order.total-order.paid)}</summary>
    <div class="cost-payment-fields">
     <label>订单累计实付（元）<input type="number" min="0" max="${order.total}" step="0.01" value="${order.paid}"></label>
     <button type="button" class="btn" data-cost-save-payment="${i}">保存付款</button>
    </div>
    ${order.shared?'<p class="project-note">按订单各行金额比例分摊累计实付。</p>':''}
   </details>`).join('')}
   <p class="project-note" role="status" data-cost-payment-message>${message}</p>`;
   const notify=text=>{panel.querySelector('[data-cost-payment-message]').textContent=text;};
   const actual=input('actual-paid'),saveActual=input('save-actual');
   if(saveActual){
    saveActual.onclick=()=>{
     try{
      if(draftEdited()||origin!==JSON.stringify(state.renovation||[]))throw Error('请先保存或取消预算条目的修改。');
      if(!actual.validity.valid)throw Error('请输入有效的累计实付，金额保留两位小数。');
      const status=panel.querySelector('input[name="cost-purchase-state"]:checked').value;
      FurnishPurchasingUI.saveBudgetPurchase(editing,{status,paid:actual.value?actual.valueAsNumber:0});
      edit(editing,undefined,-1,true);
      notify('购买记录已保存。');
      input('save-actual')?.focus({preventScroll:true});
     }catch(error){notify(error.message);}
    };
    actual.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();saveActual.click();}};
   }
   const buy=panel.querySelector('[data-cost-buy]');
   if(buy)buy.onclick=()=>{
    if(draftEdited()){toast('请先保存或取消预算条目的修改。');return;}
    const index=editing,views={...options.views,budget:views=>open('budget',{views,budgetIndex:index})};
    const purchaseItems=remaining.slice(0,200);
    if(views.orders)views.orders(views,{purchaseItems});
    else FurnishPurchasingUI.open({views,purchaseItems});
   };
   panel.querySelectorAll('[data-cost-save-payment]').forEach(button=>{
    const order=orders[Number(button.dataset.costSavePayment)],amount=button.parentElement.querySelector('input');
    button.onclick=()=>{
     try{
      if(!amount.value||!amount.validity.valid)throw Error('请输入有效的累计实付，金额不能超过订单总额。');
      FurnishPurchasingUI.savePayment(order.id,amount.valueAsNumber,order);
      render();
      renderPurchase('付款已登记。',order.id);
      panel.querySelector(`[data-cost-save-payment="${button.dataset.costSavePayment}"]`)?.closest('details')?.querySelector('summary').focus();
     }catch(error){notify(error.message);}
    };
    amount.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();button.click();}};
   });
  }
  function productSpecKey(row,furniture){
   if(row.pending||row.source!=='manual'||!row.purchaseRefs?.length||row.purchaseRefs.length!==row.quantity)return null;
   const products=FurnishProducts;
   const keys=row.purchaseRefs.map(ref=>{
    const item=furniture.get(ref.id);
    if(ref.component||!item)return null;
    if(products.family(item,'wall-panel'))return JSON.stringify(['panel',products.value(item,'panelVariant')]);
    if(!['soft','appliances'].includes(row.section)||item.cabinet||item.kitchen)return null;
    const brand=item.brand?.trim().toLowerCase(),model=item.model?.trim().toLowerCase();
    if(!brand||!model)return null;
    // IKEA article numbers identify the exact variant even when imported mesh bounds differ.
    if(/(^|[ /])ikea($|[ /])/.test(brand)&&/^\d{3}\.\d{3}\.\d{2}$/.test(model))return JSON.stringify(['ikea',model]);
    return JSON.stringify([item.type,brand,model,item.w,item.d,products.height(item),item.color?.toLowerCase(),products.downlightSpec(item)]);
   });
   return keys[0]&&keys.every(key=>key===keys[0])?JSON.stringify([row.unit,keys[0]]):null;
  }
  function displayItems(group,furniture){
   const list=[],bySpec=new Map();
   for(const item of group.items){
    const key=productSpecKey(item.row,furniture);
    if(!key){list.push({items:[item]});continue;}
    if(!bySpec.has(key)){
     const spec={id:JSON.stringify([group.id,key]),items:[]};
     bySpec.set(key,spec);
     list.push(spec);
    }
    bySpec.get(key).items.push(item);
   }
   return list;
  }
  function noteButton(row,key){
   const label=notes.find(([field])=>field===key)[1];
   return `<button type="button" class="cost-note" data-cost-note="${key}" aria-label="${label}：${esc(row[key]||'未填写')}" aria-description="按回车编辑"><span>${esc(row[key]||'—')}</span></button>`;
  }
  function detailRow({row,index},open,label=row.name){
   const quantity=P.budgetQuantity(row);
   const activity=ledger.budgetActivity[index];
   const priceCounts=label===row.name&&!row.pending&&row.purchaseRefs?.length&&['soft','appliances'].includes(row.section)
    ?(row.price===null?`已定价 0 · 待询价 ${quantity}`:`已定价 ${quantity} · 待询价 0`):'';
   return `<tr data-cost-row="${index}" ${open?'':'hidden'}><th scope="row">
     <button type="button" class="purchase-entry${label===row.name?'':' cost-price-detail'}" aria-pressed="${editing===index}">${esc(label)}</button>
     ${noteButton(row,'materialNote')}</th>
     <td>${noteButton(row,'workNote')}</td><td class="cost-unit"><span>${esc(row.unit||'—')}</span></td><td class="purchase-number">${row.pending?t(...P.budgetPendingLabel(row)):quantity}${priceCounts?`<small>${priceCounts}</small>`:''}</td>
     <td class="purchase-number">${row.price===null?'待询价':money(row.price)}</td><td class="purchase-number">${row.pending||row.price===null?'—':money(row.total)}</td>
     <td class="purchase-number">${actualCell([activity])}</td><td>${noteButton(row,'reviewNote')}</td></tr>`;
  }
  function actualCell(activities){
   const total=activities.reduce((sum,activity)=>sum+activity.paid,0);
   const statuses=new Set(activities.map(activity=>activity.status));
   const recorded=activities.some(activity=>activity.direct||activity.orders.length);
   const label=statuses.size===1?purchaseStatus[activities[0].status]:'进度不一';
   return `${recorded?money(total):'—'}<small>${label}</small>`;
  }
  function specRows(spec,open,revealIndex){
   if(spec.items.length===1)return detailRow(spec.items[0],open);
   const first=spec.items[0],priced=spec.items.filter(({row})=>row.price!==null),prices=new Set(priced.map(({row})=>row.price));
   shownSpecs.set(first.index,spec);
   if(spec.items.some(({index})=>index===revealIndex))expandedSpecs.add(spec.id);
   const expanded=expandedSpecs.has(spec.id);
   const totalQuantity=spec.items.reduce((n,{row})=>n+row.quantity,0),pricedQuantity=priced.reduce((n,{row})=>n+row.quantity,0);
   const total=priced.reduce((n,{row})=>n+row.total,0);
   const countText=`已定价 ${pricedQuantity} · 待询价 ${totalQuantity-pricedQuantity}`;
   const price=prices.size===1?money([...prices][0]):prices.size?'多个单价':'待询价';
   return `<tr class="cost-spec" ${open?'':'hidden'}><th scope="row">
     <button type="button" class="cost-group-toggle" data-cost-spec="${first.index}" aria-expanded="${expanded}">
      <span class="cost-group-chevron" aria-hidden="true"></span><span>${esc(first.row.name)}</span>
     </button></th>
    <td></td><td class="cost-unit"><span>${esc(first.row.unit||'—')}</span></td><td class="purchase-number">${totalQuantity}<small>${countText}</small></td>
    <td class="purchase-number">${price}</td><td class="purchase-number">${priced.length?money(total):'—'}</td>
    <td class="purchase-number">${actualCell(spec.items.map(({index})=>ledger.budgetActivity[index]))}</td><td></td></tr>
    ${spec.items.map(item=>detailRow(item,open&&expanded,item.row.price===null?'待询价明细':'已定价明细')).join('')}`;
  }
  function render(revealIndex=-1){
   renderedBudget=JSON.stringify(state.renovation||[]);
   ledger=FurnishPurchasingUI.budgetLedger();
   const estimate=P.extraCosts(state.renovation||[],quantities()),rows=estimate.items,bySection=new Map();
   const furniture=new Map(state.furniture.map(item=>[item.id,item]));
   for(const key of Object.keys(sectionLabels))bySection.set(key,new Map());
   for(const [index,row] of rows.entries()){
    const group=row.group||'未分组',groups=bySection.get(categoryOf(row));
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push({row,index});
   }
   const groups=[...bySection].flatMap(([key,entries])=>[...entries].map(([label,items])=>({
    id:JSON.stringify([key,label]),category:key,label,items,total:items.reduce((sum,{row})=>sum+row.total,0)
   })));
   shownGroups=groups.filter(group=>inScope(group.category));
   const visibleSpecs=shownGroups.map(group=>displayItems(group,furniture));
   shownEntries=visibleSpecs.flatMap(specs=>specs.flatMap(spec=>spec.items));
   shownSpecs.clear();
   const summary=Object.entries(sectionLabels).map(([key,label])=>{
    const sections=groups.filter(group=>group.category===key);
    return {key,label,count:sections.reduce((sum,group)=>sum+group.items.length,0),total:sections.reduce((sum,group)=>sum+group.total,0)};
   }).filter(({key,count})=>key!=='unassigned'||count||selectedSections.has(key));
   const scoped=rows.filter(row=>inScope(categoryOf(row)));
   const scopedTotal=selectedSections.size?scoped.reduce((sum,row)=>sum+row.total,0):estimate.total;
   const pending=scoped.filter(row=>row.pending&&!row.pendingReason).length,rule=scoped.filter(row=>row.pendingReason==='rule').length,unpriced=scoped.filter(row=>row.price===null).length;
   const notices=[pending&&`${pending} 项待实测`,rule&&`${rule} 项计量规则待确认`,unpriced&&`${unpriced} 项待询价`].filter(Boolean);
   input('summary').innerHTML=`<div class="cost-summary-grid" role="group" aria-label="按预算分类查看，可多选">
    ${[...summary,{key:'all',label:'工程预算合计',count:rows.length,total:estimate.total}].map(({key,label,count,total})=>
     `<button type="button" class="cost-summary-card" data-cost-section="${key}" aria-pressed="${key==='all'?!selectedSections.size:selectedSections.has(key)}" aria-controls="purchase-results cost-chart">
      <span>${label}</span><strong>${money(total)}</strong><small>${key==='all'?'全部 · ':''}${count} 项</small>
     </button>`).join('')}
    </div>`;
   input('notices').textContent=`合计按表内工程量和单价计算${notices.length?` · ${notices.join(' · ')}`:''}。`;
   const scopedPaid=rows.reduce((sum,row,index)=>inScope(categoryOf(row))?sum+ledger.budgetActivity[index].paid:sum,0);
   input('selection').innerHTML=selectedSections.size
    ?`<span>已选 ${selectedSections.size} 类 · ${scoped.length} 项</span><strong>所选合计 ${money(scopedTotal)}</strong><strong>所选实付 ${money(scopedPaid)}</strong>`
    :`<span>可多选分类</span><strong>条目累计实付 ${money(scopedPaid)}</strong>${ledger.paid-scopedPaid>=0.005?`<span>未归入预算条目的实付 ${money(ledger.paid-scopedPaid)}</span>`:''}`;
   input('jump').disabled=!shownGroups.length;
   const label=group=>selectedSections.size===1?group.label:sectionLabels[group.category]+' · '+group.label;
   if(!input('chart').hidden)renderChart(scopedTotal,summary.filter(item=>inScope(item.key)),visibleSpecs);
   input('jump').innerHTML='<option value="">跳转分组…</option>'+shownGroups.map((group,i)=>`<option value="${i}">${esc(label(group))} · ${group.items.length} 项</option>`).join('');
   const expanded=shownGroups.some(group=>!collapsed.has(group.id));
   input('collapse').disabled=!shownGroups.length;
   input('collapse').textContent=expanded?'折叠全部':'展开全部';
   input('rows').innerHTML=shownGroups.map((group,i)=>{
    const open=!collapsed.has(group.id);
    return `<tr class="cost-group" data-cost-group-heading="${i}"><th scope="row" colspan="5">
      <button type="button" class="cost-group-toggle" data-cost-group="${i}" aria-expanded="${open}">
       <span class="cost-group-chevron" aria-hidden="true"></span><span>${esc(label(group))}</span><small>${group.items.length} 项</small>
      </button></th><td class="purchase-number">${money(group.total)}</td><td class="purchase-number">${money(group.items.reduce((sum,{index})=>sum+ledger.budgetActivity[index].paid,0))}</td><td></td></tr>
     ${visibleSpecs[i].map(spec=>specRows(spec,open,revealIndex)).join('')}`;
   }).join('')||'<tr><td colspan="8">当前分类还没有预算条目。</td></tr>';
   const selected=state.renovation?.[editing],pos=shownEntries.findIndex(entry=>entry.index===editing);
   const location=input('location');
   location.hidden=!selected;
   location.textContent=selected?`${sectionLabels[categoryOf(selected)]} · ${selected.group||'未分组'}${pos<0?'':` · 第 ${pos+1}／${shownEntries.length} 项`}`:'';
   input('item-nav').hidden=!selected;
   input('prev').disabled=pos<1;
   input('next').disabled=pos<0||pos>=shownEntries.length-1;
  }
  function chartItems(specs){
   return specs.map(({items})=>{
    const first=items[0].row,priced=items.filter(({row})=>row.price!==null&&!row.pending);
    const subtotal=priced.reduce((sum,{row})=>sum+row.total,0);
    const quantity=items.reduce((sum,{row})=>sum+row.quantity,0);
    const unpriced=items.filter(({row})=>row.price===null).reduce((sum,{row})=>sum+row.quantity,0);
    const detail=first.pending?t(...P.budgetPendingLabel(first)):
     [`${P.budgetQuantity({...first,quantity})} ${first.unit}`.trim(),unpriced&&priced.length?`${P.budgetQuantity({...first,quantity:unpriced})} ${first.unit}待询价`:null].filter(Boolean).join(' · ');
    const status=priced.length?'':first.pending?t(...P.budgetPendingLabel(first)):'待询价';
    return {label:first.name,total:subtotal,detail,status,target:`data-cost-chart-entry="${(priced[0]||items[0]).index}"`};
   }).sort((a,b)=>b.total-a.total);
  }
  function renderChart(total,sections,specs){
   const share=amount=>total?Math.min(100,100*amount/total):0;
   const single=selectedSections.size===1;
   if(chartSection&&!sections.some(({key,count})=>key===chartSection&&count))chartSection=null;
   const groups=shownGroups.map((group,index)=>({...group,index}))
    .filter(group=>single||!chartSection||group.category===chartSection).sort((a,b)=>b.total-a.total);
   const focused=groups.find(group=>group.id===chartGroupId);
   if(!focused)chartGroupId=null;
   const groupColors=['#73538c','#267e78','#bd592d','#416f9f','#957126','#a84e70','#5e7540','#78655e','#5469a6','#9a6440'];
   const groupStyle=group=>`style="--budget-chart-color:${groupColors[group.index%groupColors.length]}"`;
   const parts=single?groups.map(group=>({
    ...group,active:group===focused,target:`data-cost-chart-drill="${group.index}" ${groupStyle(group)}`
   })):sections.map(section=>({
    ...section,active:section.key===chartSection,target:`data-cost-chart-section="${section.key}"`
   }));
   const entries=focused?chartItems(specs[focused.index]).map(item=>({
    ...item,target:`${item.target} data-cost-category="${focused.category}"`,color:single?groupStyle(focused):''
   })):groups.map(group=>({
    ...group,detail:`${sectionLabels[group.category]} · ${group.items.length} 项`,
    target:`data-cost-chart-group="${group.index}" data-cost-category="${group.category}"`,color:single?groupStyle(group):''
   }));
   let angle=-Math.PI/2;
   const point=angle=>`${100+82*Math.cos(angle)} ${100+82*Math.sin(angle)}`;
   const pricedParts=parts.filter(({total})=>total>0);
   const sectors=pricedParts.map(({target,active,total:amount})=>{
    const sweep=2*Math.PI*share(amount)/100,start=angle;angle+=sweep;
    const attrs=`${target}${active?' class="is-active"':''}`;
    if(pricedParts.length===1||sweep>=2*Math.PI)return `<circle ${attrs} cx="100" cy="100" r="82"/>`;
    return `<path ${attrs} d="M ${point(start)} A 82 82 0 ${sweep>Math.PI?1:0} 1 ${point(angle)}"/>`;
   }).join('');
   input('chart').innerHTML=`<div class="cost-chart-layout">
    <section class="cost-chart-overview" aria-labelledby="cost-chart-heading">
     <h2 id="cost-chart-heading">${single?sections[0].label+'分组构成':'分类总览'}</h2>
     <div class="cost-chart-ring">
      <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
       <circle class="cost-chart-ring-track" cx="100" cy="100" r="82"/>
       ${sectors}
      </svg>
      <div class="cost-chart-total"><span>${selectedSections.size?'所选合计':'工程预算合计'}</span><strong>${money(total)}</strong></div>
     </div>
     <ul class="cost-chart-legend" aria-label="${single?'按分组查看预算条目':'按分类筛选分组图表'}">
      ${parts.map(({target,active,label,count,total:amount})=>`<li><button type="button" ${target} aria-pressed="${active}" aria-controls="cost-chart-breakdown" ${count===0?'disabled':''}>
       <span class="cost-chart-swatch" aria-hidden="true"></span><span>${esc(label)}</span><strong>${money(amount)}</strong><small>${share(amount).toFixed(1)}%</small>
      </button></li>`).join('')}
     </ul>
    </section>
    <section id="cost-chart-breakdown" class="cost-chart-breakdown" aria-labelledby="cost-chart-breakdown-heading">
     <header class="cost-chart-header">
      <div><h2 id="cost-chart-breakdown-heading" tabindex="-1">${focused?esc(focused.label)+'条目':!single&&chartSection?sectionLabels[chartSection]+'分组明细':'分组明细'}</h2>
      <p class="project-note">${focused?'点击条目可定位到预算表':single?'点击环形图分组查看具体条目':chartSection?'占当前预算范围的比例 · 点击分组查看条目':'按金额排序 · 点击分类可筛选分组'}</p></div>
      ${focused?'<button type="button" class="btn" data-cost-chart-back>返回分组</button>':!single&&chartSection?'<button type="button" class="btn" data-cost-chart-clear>清除筛选</button>':''}
     </header>
     ${entries.length?`<ul class="cost-chart-bars">${entries.map(entry=>`
     <li><button type="button" class="cost-chart-row" ${entry.target} ${entry.color}>
      <span class="cost-chart-label">${esc(entry.label)}${entry.detail===entry.status?'':`<small>${esc(entry.detail)}</small>`}</span>
      <span class="cost-chart-track" aria-hidden="true"><span style="width:${share(entry.total)}%"></span></span>
      <span class="cost-chart-value"><strong>${entry.status||money(entry.total)}</strong>${entry.status?'':`<small>${share(entry.total).toFixed(1)}%</small>`}</span>
     </button></li>`).join('')}</ul>`:'<p class="cost-chart-empty project-note">当前分类还没有预算条目。</p>'}
    </section>
   </div>`;
  }
  function showInList(row,alignTop=false){
   if(!row)return;
   const scroller=$('#purchase-results');
   const bounds=scroller.getBoundingClientRect(),item=row.getBoundingClientRect();
   const top=bounds.top+scroller.clientTop+scroller.querySelector('thead').getBoundingClientRect().height;
   if(alignTop||item.top<top)scroller.scrollTop+=item.top-top;
   else if(item.bottom>bounds.bottom)scroller.scrollTop+=item.bottom-bounds.bottom;
  }
  function focusEntry(index,focusRow=false,preserveDraft=false){
   const group=shownGroups.find(group=>group.items.some(item=>item.index===index));
   if(group)collapsed.delete(group.id);
   if(preserveDraft&&draftEdited())render(index);
   else edit(index,undefined,-1,true);
   const row=input('rows').querySelector(`[data-cost-row="${index}"]`);
   showInList(row);
   if(focusRow)row?.querySelector('button').focus({preventScroll:true});
  }
  function commit(rows,base=origin){
   if(base!==JSON.stringify(state.renovation||[]))throw Error('预算条目已变更，请重新选择后再保存。');
   P.extraCosts(rows,quantities());mutate(()=>state.renovation=rows);
  }
  function editNote(button){
   if(inlineNote?.isConnected){inlineNote.querySelector('textarea').focus();return;}
   const baseline=renderedBudget,rows=[...(state.renovation||[])];
   if(baseline!==JSON.stringify(rows)){render();toast('预算条目已变更，请重新打开备注。');return;}
   const index=Number(button.closest('[data-cost-row]').dataset.costRow),key=button.dataset.costNote;
   const label=notes.find(([field])=>field===key)[1];
   const editor=document.createElement('div');
   editor.className='cost-inline-note';
   editor.innerHTML=`<textarea aria-label="${label}" maxlength="1000" rows="3"></textarea>
    <div class="actions"><button class="btn primary" type="button">保存</button><button class="btn" type="button">取消</button></div>
    <p class="project-error" role="alert" hidden></p>`;
   const field=editor.querySelector('textarea'),[save,cancel]=editor.querySelectorAll('button');
   const useRightDraft=editing===index&&origin===baseline;
   field.value=useRightDraft?input(key).value:rows[index][key]||'';
   const initial=field.value;
   inlineNote=editor;
   button.hidden=true;
   button.after(editor);
   field.focus();
   field.select();
   cancel.onclick=()=>{editor.remove();button.hidden=false;button.focus({preventScroll:true});};
   save.onclick=()=>{
    try{
     if(baseline!==JSON.stringify(state.renovation||[]))throw Error('预算条目已变更，请取消后重新编辑。');
     const value=field.value.trim();
     if(value!==(rows[index][key]||'')){
      rows[index]={...rows[index]};
      if(value)rows[index][key]=value;else delete rows[index][key];
      commit(rows,baseline);
     }
     if(origin===baseline){
      origin=JSON.stringify(rows);
      if(editing===index){
       if(input(key).value===initial)input(key).value=value;
       if(value)openedDraft[key]=value;else delete openedDraft[key];
      }
     }
     render(index);
     input('rows').querySelector(`[data-cost-row="${index}"] [data-cost-note="${key}"]`)?.focus({preventScroll:true});
     toast('备注已保存。');
    }catch(error){
     const message=editor.querySelector('[role="alert"]');
     message.textContent=error.message;message.hidden=false;
    }
   };
   editor.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();cancel.click();}
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.target===field){e.preventDefault();save.click();}
   };
  }
  form.onkeydown=e=>{
   if(e.key==='Enter'&&e.target.matches('input')){
    e.preventDefault();e.stopPropagation();
    if(e.target.type!=='radio')form.requestSubmit(input('add'));
   }
  };
  form.onsubmit=e=>{
   e.preventDefault();
   try{
    const row=read(),rows=[...(state.renovation||[])];
    const index=editing>=0?editing:insertAfter>=0?insertAfter+1:rows.length;
    if(editing<0)rows.splice(index,0,row);else rows[index]=row;
    commit(rows);
    if(selectedSections.size)selectedSections.add(row.section);
    if(e.submitter===input('add-next')){
     edit(-1,{section:row.section,group:row.group});input('name').focus();
    }else {
     const group=JSON.stringify([categoryOf(row),row.group||'未分组']);
     collapsed.delete(group);
     edit(index);
     showInList(input('rows').querySelector(`[data-cost-row="${index}"]`));
     input('add').focus({preventScroll:true});
    }
    toast('预算条目已保存。');
   }catch(err){input('error').textContent=err.message;}
  };
  form.oninput=updateQuantity;
  input('quantity').oninput=()=>{manualQuantity=input('quantity').value;};
  input('section').onchange=updateGroups;
  input('source').onchange=()=>{
   const source=input('source').value;
   if(source!=='manual')input('unit').value=['net','paint'].includes(source)?'m²':'m';
   else input('quantity').value=manualQuantity;
   updateQuantity();
  };
  input('summary').onclick=e=>{
   const button=e.target.closest('[data-cost-section]');
   if(!button)return;
   const next=button.dataset.costSection;
   if(next==='all')selectedSections.clear();
   else if(selectedSections.has(next))selectedSections.delete(next);
   else selectedSections.add(next);
   if(!input('settings').hidden)showView('details');
   $('#purchase-results').scrollTop=0;
   input('chart').scrollTop=0;
   const current=state.renovation?.[editing];
   const first=(state.renovation||[]).findIndex(row=>inScope(categoryOf(row)));
   if(current&&!inScope(categoryOf(current))&&!draftEdited()){
    const row=state.renovation[first];
    if(row)collapsed.delete(JSON.stringify([categoryOf(row),row.group||'未分组']));
    edit(first);
   }else render();
   input('summary').querySelector(`[data-cost-section="${next}"]`)?.focus({preventScroll:true});
  };
  input('jump').onchange=e=>{
   if(e.target.value==='')return;
   const i=Number(e.target.value);
   collapsed.delete(shownGroups[i].id);
   render();
   showInList(input('rows').querySelector(`[data-cost-group-heading="${i}"]`),true);
  };
  input('chart').onclick=e=>{
   const target=e.target.closest('[data-cost-chart-section],[data-cost-chart-group],[data-cost-chart-clear],[data-cost-chart-drill],[data-cost-chart-back],[data-cost-chart-entry]');
   if(!target||target.disabled)return;
   const {costChartSection,costChartGroup,costChartDrill,costChartBack,costChartEntry}=target.dataset;
   if(costChartEntry!==undefined){
    showView('details');
    focusEntry(Number(costChartEntry),true,true);
    return;
   }
   if(costChartDrill!==undefined||costChartGroup!==undefined||costChartBack!==undefined){
    const index=costChartBack!==undefined?shownGroups.findIndex(group=>group.id===chartGroupId):Number(costChartDrill??costChartGroup);
    const group=shownGroups[index];
    chartGroupId=group&&group.id!==chartGroupId?group.id:null;
    render();
    const selector=costChartDrill!==undefined?`button[data-cost-chart-drill="${index}"]`:
     chartGroupId?'#cost-chart-breakdown-heading':`button[data-cost-chart-group="${index}"]`;
    input('chart').querySelector(selector)?.focus();
    return;
   }
   const focusSection=costChartSection||chartSection;
   chartSection=costChartSection&&costChartSection!==chartSection?costChartSection:null;
   chartGroupId=null;
   render();
   input('chart').querySelector(`button[data-cost-chart-section="${focusSection}"]`)?.focus({preventScroll:true});
  };
  input('collapse').onclick=()=>{
   const collapse=shownGroups.some(group=>!collapsed.has(group.id));
   for(const group of shownGroups){
    if(collapse)collapsed.add(group.id);else collapsed.delete(group.id);
   }
   render();
  };
  input('rows').onclick=e=>{
   if(e.target.closest('.cost-inline-note'))return;
   const note=e.target.closest('[data-cost-note]');
   if(note){if(e.detail===0)editNote(note);return;}
   const toggle=e.target.closest('[data-cost-group]')||e.target.closest('[data-cost-group-heading]')?.querySelector('[data-cost-group]');
   if(toggle){
    const i=Number(toggle.dataset.costGroup),group=shownGroups[i];
    if(collapsed.has(group.id))collapsed.delete(group.id);else collapsed.add(group.id);
    render();
    const next=input('rows').querySelector(`[data-cost-group="${i}"]`);
    showInList(next.closest('tr'));
    next.focus({preventScroll:true});
    return;
   }
   const specToggle=e.target.closest('[data-cost-spec]');
   if(specToggle){
    const first=Number(specToggle.dataset.costSpec),spec=shownSpecs.get(first);
    if(expandedSpecs.has(spec.id))expandedSpecs.delete(spec.id);else expandedSpecs.add(spec.id);
    render();
    const next=input('rows').querySelector(`[data-cost-spec="${first}"]`);
    showInList(next.closest('tr'));
    next.focus({preventScroll:true});
    return;
   }
   const row=e.target.closest('[data-cost-row]');
   if(row)focusEntry(Number(row.dataset.costRow),true);
  };
  input('rows').ondblclick=e=>{
   const note=e.target.closest('[data-cost-note]');
   if(note)editNote(note);
  };
  function moveEntry(direction){
   const pos=shownEntries.findIndex(entry=>entry.index===editing),target=shownEntries[pos+direction];
   if(pos<0||!target)return;
   focusEntry(target.index);
   if(input(direction<0?'prev':'next').disabled)input('name').focus({preventScroll:true});
  }
  input('prev').onclick=()=>moveEntry(-1);
  input('next').onclick=()=>moveEntry(1);
  input('new').onclick=()=>{edit(-1);input('name').focus();};
  input('reset').onclick=()=>edit(editing);
  input('copy').onclick=()=>{
   const row=state.renovation[editing];edit(-1,{...row,id:undefined,purchaseRefs:undefined,section:row.section||'unassigned',name:(row.name+'（副本）').slice(0,80)},editing);input('name').select();input('name').focus();
  };
  input('delete').onclick=()=>{
   try{
    const {direct,orders}=ledger.budgetActivity[editing],rows=[...state.renovation];
    rows.splice(editing,1);commit(rows);edit(-1);input('new').focus();
    toast(direct||orders.length?'预算条目已删除，付款记录仍保存在台账中。可撤销。':'预算条目已删除，可撤销。');
   }
   catch(err){input('error').textContent=err.message;}
  };
  function showView(view){
   const details=view==='details',chart=view==='chart',settings=view==='settings';
   input('settings').hidden=!settings;input('chart').hidden=!chart;
   input('browser').hidden=input('group-tools').hidden=input('new').hidden=!details;
   input('chart-toggle').setAttribute('aria-pressed',String(chart));
   input('parameters').setAttribute('aria-pressed',String(settings));
  }
  input('chart-toggle').onclick=()=>{showView(input('chart').hidden?'chart':'details');render();};
  input('parameters').onclick=()=>showView(input('settings').hidden?'settings':'details');
  input('export').onclick=exportCSV;
  budgetSettings(render);
  const saved=options.resume;
  if(saved&&saved.origin===JSON.stringify(state.renovation||[])){
   for(const section of saved.sections)selectedSections.add(section);
   edit(saved.editing,{purchaseRefs:saved.purchaseRefs},saved.insertAfter);
   for(const [id,value] of Object.entries(saved.values))$('#'+id).value=value;
   openedDraft=saved.openedDraft;
   manualQuantity=saved.manualQuantity;
   updateGroups();updateQuantity();showView(saved.view);
   form.querySelector('.cost-fields').scrollTop=saved.scroll;
   if(saved.editing>=0)showInList(input('rows').querySelector('[data-cost-row]:has([aria-pressed="true"])'));
   return;
  }
  const first=state.renovation?.length?0:-1;
  edit(options.seed?-1:(options.budgetIndex??first),options.seed,-1,options.budgetIndex!==undefined);
  if(options.seed)input('section').focus();
  else if(options.budgetIndex!==undefined)showInList(input('rows').querySelector('[data-cost-row]:has([aria-pressed="true"])'));
 }
 function budgetSettings(refresh){
  const rates=P.pricing(state.pricing);$('#cost-settings').innerHTML=`<h4>材料用量估算</h4><button class="btn" data-material-specs>材料采购规格与片／箱计价</button><p class="project-note">这些参数用于估算材料用量及采购金额。工程预算合计使用明细表内单价。留空材料单价使用默认参考价。</p><div class="project-grid">${field('rate-floor-waste','地面损耗 %',rates.floorWaste,'number','min="0" max="100"')}${field('rate-paint-waste','乳胶漆损耗 %',rates.paintWaste,'number','min="0" max="100"')}${field('rate-paint','乳胶漆单价 ¥/m²',rates.paintPrice,'number','min="0"')}${Object.entries(MATS).map(([id,m])=>field('rate-mat-'+id,nm(m.name)+' ¥/'+(rates.materialSpecs?.[id]?.unit==='piece'?'片':rates.materialSpecs?.[id]?.unit==='pack'?'箱':'m²'),rates.materials[id]??'','number','min="0" placeholder="'+Math.round(m.price)+'"')).join('')}</div><p><button class="btn primary" id="rate-save">应用估算参数</button><button class="btn" id="rate-reset">恢复默认估算参数</button></p>`;
  $('#rate-save').onclick=()=>{try{const number=id=>{if(!$('#'+id).value.trim())throw Error('损耗率和乳胶漆单价不可留空');return Number($('#'+id).value);},next=P.pricing({...(state.pricing?.materialSpecs?{materialSpecs:state.pricing.materialSpecs}:{}),floorWaste:number('rate-floor-waste'),paintWaste:number('rate-paint-waste'),paintPrice:number('rate-paint'),materials:Object.fromEntries(Object.keys(MATS).filter(id=>$('#rate-mat-'+id).value.trim()).map(id=>[id,Number($('#rate-mat-'+id).value)]))});mutate(()=>state.pricing=next);refresh();toast('估算参数已应用。');}catch(e){error(e);}};$('#rate-reset').onclick=()=>{mutate(()=>delete state.pricing);budgetSettings(refresh);refresh();};
 }
 function products({productId,onClose}={}){const selected=(productId&&getF(productId))||selItems()[0],list=state.furniture;content(`<p>${t('为实际家具记录品牌、型号／产品名、尺寸、单价、价格日期和购买链接。正面使用空间沿家具本地“下方”展开，可旋转家具以对准柜门方向。OBJ 模型按录入宽／高／深缩放，暂不导入贴图材质。','Record brand, model, dimensions, price/date and purchase URL. Front clearance follows local +Y; rotate to match opening direction. OBJ meshes scale to your dimensions; textures/material files are not imported.')}</p><label>${t('编辑已摆放家具','Edit placed item')} <select id="prod-select"><option value="">${t('新建品牌家具','New product')}</option>${list.map(f=>`<option value="${esc(f.id)}" ${f.id===selected?.id?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label><p class="project-note">显示名称用于区分摆放位置或用途；品牌与型号单独记录，型号未知时留空。</p><div id="prod-form"></div>`);
  let obj=null;
  const form=()=>{const f=list.find(f=>f.id===$('#prod-select').value)||{name:'品牌家具',w:1000,d:600,h:800,price:0,frontClearance:600};let priceEdited=false;obj=f.obj||null;$('#prod-form').innerHTML=`<p>种类：${esc(nm(FurnishProducts.kind(f.id?f:'custom')))}</p><div class="project-grid" style="margin-top:15px">${[['name','显示名称',f.name],['brand','品牌',f.brand],['model','型号／产品名',f.model],['sourceUrl','购买／价格来源链接',f.sourceUrl],['priceDate','价格日期',f.priceDate]].map(([id,n,v])=>field('prod-'+id,n,v,id==='priceDate'?'date':'text')).join('')}${[['w','宽 mm',f.w],['d','深 mm',f.d],['h','高 mm',f.h??(f.id?'':800)],['price','单价 ¥',Math.round(priceOf(f))],['frontClearance','正面使用空间 mm',f.frontClearance??600]].map(([id,n,v])=>field('prod-'+id,n,v,'number','min="0"')).join('')}</div><p id="prod-mesh-status">${obj?t('已附带本地 OBJ 网格','Local OBJ mesh attached'):t('使用默认几何模型','Default geometry model')}</p><input id="prod-obj-file" type="file" accept=".obj" hidden><button class="btn" id="prod-obj">${t('导入 OBJ 模型','Import OBJ mesh')}</button><button class="btn" id="prod-clear-obj">${t('移除外部模型','Remove external mesh')}</button><button class="btn primary" id="prod-save">${t('保存家具资料','Save product')}</button><p class="project-note">${t('新家具也会加入“我的家具”库。来源链接仅记录，不自动抓取价格。','New products are added to My Items. URLs are references; prices are not fetched.')}</p>${/^https?:\/\//i.test(f.sourceUrl||'')?`<a href="${esc(f.sourceUrl)}" target="_blank" rel="noopener noreferrer">${t('打开购买／价格来源','Open product source')}</a>`:''}`;
   $('#prod-form').insertAdjacentHTML('afterbegin',`<div class="project-grid"><label>采购状态<select id="prod-purchaseStatus">${Object.entries(P.purchaseStates).map(([id,name])=>`<option value="${id}" ${id===(f.purchaseStatus||'planned')?'selected':''}>${esc(name)}</option>`).join('')}</select></label><label>采购备注<textarea id="prod-purchaseNote" maxlength="500" rows="3">${esc(f.purchaseNote||'')}</textarea></label></div>`);
   $('#prod-price').oninput=()=>priceEdited=true;for(const key of ['w','d','h'])$('#prod-'+key).disabled=!!furnitureLocked(f);
   if(f.id){const checks=P.spaceCheck(planFor(state),state.furniture,{focusId:f.id,scanPassages:false});$('#prod-form').insertAdjacentHTML('beforeend',`<p class="project-note">${furnitureLocked(f)?t('家具已锁定，解锁后可改尺寸。','Unlock the item to resize it.'):t('改尺寸沿用家具属性中的尺寸调整基准。','Resizing uses the anchor chosen in item properties.')}</p><div role="status">${checks.map(v=>`<p class="${v.pending?'project-note':'project-error'}">${esc(v.message)}</p>`).join('')}</div>`);}
   $('#prod-obj').onclick=()=>$('#prod-obj-file').click();$('#prod-clear-obj').onclick=()=>{obj=null;$('#prod-mesh-status').textContent=t('已移除外部模型','External mesh removed');};$('#prod-obj-file').onchange=async e=>{try{const file=e.target.files[0];if(file.size>2e6)throw Error('OBJ 上限 2 MB');obj=P.parseOBJ(await file.text());$('#prod-mesh-status').textContent=file.name+' · '+obj.positions.length/9+' 三角面';}catch(err){error(err);}};
   $('#prod-save').onclick=()=>{try{const values=Object.fromEntries(['name','brand','model','sourceUrl','priceDate'].map(k=>[k,$('#prod-'+k).value.trim()]));values.purchaseStatus=$('#prod-purchaseStatus').value;values.purchaseNote=$('#prod-purchaseNote').value.trim();for(const k of ['w','d','h','price','frontClearance']){if(k==='h'&&f.id&&!$('#prod-'+k).value.trim())continue;if(!$('#prod-'+k).value.trim())throw Error('请填写尺寸、价格和使用空间');values[k]=Number($('#prod-'+k).value);}if(!values.name||values.name.length>80||['brand','model','sourceUrl'].some(k=>values[k].length>500)||values.sourceUrl&&!/^https?:\/\//i.test(values.sourceUrl)||![values.w,values.d,values.price,values.frontClearance,...(values.h===undefined?[]:[values.h])].every(Number.isFinite)||values.w<FurnishProducts.catalogMinimum(f,'w')||values.d<FurnishProducts.catalogMinimum(f,'d')||values.w>20000||values.d>20000||values.h<=0||values.h>20000||values.price<0||values.price>1e7||values.frontClearance<0||values.frontClearance>3000)throw Error('请检查名称、尺寸、价格、使用空间和 http(s) 链接');
    if(f.id){if(!priceEdited){delete values.price;if(values.name!==f.name&&f.price===undefined&&!['custom','customround'].includes(f.type))values.referencePrice=priceOf(f,null);}P.validateWork({furniture:[{...f,...values}]});mutate(()=>{const target=getF(f.id);if(furnitureLocked(target)){for(const k of ['w','d','h']){if(target[k]===undefined)delete values[k];else values[k]=target[k];}}const changed=['w','d','h'].some(k=>values[k]!==undefined&&target[k]!==values[k]),resized=changed?FurnishDesign.resizeFurniture(target,values):target;Object.assign(target,resized,values);if(obj)target.obj=clone(obj);else delete target.obj;});}else{if((store.custom||[]).length>=500||state.furniture.length>=2000)throw Error('家具库最多 500 条，每个方案最多 2000 件家具');const c={...values,id:'c'+uid(),shape:'rect',color:'#bd9d78',...(obj?{obj:clone(obj)}:{})};const center=ROOMS[0]?.at||[(PLAN.bounds.x+PLAN.bounds.w/2),(PLAN.bounds.y+PLAN.bounds.h/2)];const fresh=F('custom',c.name,center[0],center[1],c.w,c.d,0,c.color);Object.assign(fresh,values,{catalogId:c.id,catalogSnapshot:FurnishDesign.catalogSnapshot(c),...(obj?{obj:clone(obj)}:{})});mutate(()=>{(store.custom||=[]).push(c);state.furniture.push(fresh);});buildCats();buildLib();}toast(t('家具资料已保存','Product saved'));if(onClose)closeDialog();else FurnishWorkspace.open('products');}catch(err){error(err);}};
  };$('#prod-select').onchange=form;form();
 }
 function wallPanel(id,panel){
  const a=currentArchitecture(),index=Number(id.slice(1)),rect=PLAN.walls[index];if(!rect){ui.sel=null;renderPanel();return;}
  const w=a?.draft.walls.find(w=>w.id===PLAN.wallRefs?.[index]),readonly=!w||a.phase==='design'&&w.kind!=='n',kind=w?.kind||rect[4];
  const wallType=({b:'承重墙',e:'外墙',n:'非承重墙',low:'矮墙'})[kind]||'墙体';
  const status=readonly?(w?'原始结构已锁定':'内置户型 · 尺寸只读'):'';
  panel.innerHTML=`${propertyObjectHeader('墙体',wallType,{meta:status?`<p class="property-lock">${status}</p>`:''})}<section><h3>位置与尺寸</h3>${w?`<div class="project-grid">${field('wall-x','起点 X (mm)',w.a[0]*a.draft.scale,'number') }${field('wall-y','起点 Y (mm)',w.a[1]*a.draft.scale,'number')}${field('wall-length','中心线长度 (mm)',Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1])*a.draft.scale,'number')}${field('wall-thickness','墙厚 (mm)',w.thickness,'number')}<label class="full">墙类型<select id="wall-kind">${[['n','非承重'],['b','承重'],['e','外墙'],['low','矮墙']].map(([k,n])=>`<option value="${k}" ${k===w.kind?'selected':''}>${n}</option>`).join('')}</select></label></div>` : propertyMetrics([['X 向外包',Math.round(rect[2]-rect[0]),'mm'],['Y 向外包',Math.round(rect[3]-rect[1]),'mm']])+`<p class="muted">左上角 X / Y · ${rect.slice(0,2).map(Math.round).join(' / ')} mm</p>`}<div class="actions">${w?'<button class="btn primary" id="wall-apply">应用墙属性</button>':''}<button class="btn" id="wall-editor">打开描图编辑器</button></div><p id="wall-error" class="project-error" role="alert"></p></section>`;
  panel.querySelectorAll('input,select,#wall-apply').forEach(el=>el.disabled=readonly);
  $('#wall-editor').onclick=()=>$('#tracePlan').click();
  if(w)$('#wall-apply').onclick=()=>{try{const next=clone(a.draft),wall=next.walls.find(v=>v.id===w.id),scale=next.scale,x=Number($('#wall-x').value)/scale,y=Number($('#wall-y').value)/scale,length=Number($('#wall-length').value)/scale,h=w.a[1]===w.b[1],sign=Math.sign(w.b[h?0:1]-w.a[h?0:1]),kind=$('#wall-kind').value;if(a.phase==='design'&&kind!=='n')throw Error('装修阶段只能调整非承重墙');Object.assign(wall,{a:[x,y],b:h?[x+length*sign,y]:[x,y+length*sign],thickness:Number($('#wall-thickness').value),kind});applyDraft(next);}catch(err){$('#wall-error').textContent='未应用：'+err.message;}};
  if(w){const ids=ui.sel.wallIds?.length?ui.sel.wallIds:[w.id],members=a.draft.walls.filter(v=>ids.includes(v.id)),locked=members.some(v=>a.phase==='design'&&v.kind!=='n');panel.insertAdjacentHTML('beforeend',`<section><h3>编组与批量墙厚 <small>已选 ${members.length} 段</small></h3><div class="actions"><button class="btn" id="wall-group-select" ${w.group?'':'disabled'}>选择整组折墙</button><button class="btn" id="wall-group-create">将所选墙段编组</button><button class="btn" id="wall-group-clear">取消所选编组</button></div><div class="form property-extra-fields">${field('wall-batch-thickness','批量墙厚 mm',w.thickness,'number','min="60" max="600"')}<button class="btn primary" id="wall-batch-apply" ${locked?'disabled':''}>应用到所选墙段</button></div><p class="muted">${locked?'所选包含锁定结构，不能批量改厚。':'墙厚以中心线向两侧展开，修改后净面积自动重算。'}</p></section>`);
    $('#wall-group-select').onclick=()=>select({...ui.sel,wallIds:a.draft.walls.filter(v=>v.group===w.group).map(v=>v.id)});
    const apply=values=>{try{applyDraft(FurnishDraft.batchWalls(a.draft,ids,values));}catch(e){$('#wall-error').textContent=e.message;}};$('#wall-group-create').onclick=()=>apply({group:'wall_group_'+uid()});$('#wall-group-clear').onclick=()=>apply({group:''});$('#wall-batch-apply').onclick=()=>apply({thickness:Number($('#wall-batch-thickness').value)});
  }
  window.FurnishWallFinishUI?.panel(id,panel);
 }

 function bayPanel(selection,panel){
  const bay=FurnishBayWindows.selected(PLAN,selection);if(!bay)return false;
  const {platform,windows,opening}=bay,index=windows[0].index,win=WINS[index],settings=state.rooms[platform.id],layerLocked=FurnishLayers.locked(state,'floor:'+platform.id),geometryLocked=FurnishBayWindows.geometryLocked(state,PLAN,bay.id);
  if(opening)bayGeometryPanel(bay,panel,geometryLocked);
  else {
   panel.innerHTML=`<section data-bay-dimensions><h3>飘窗整体尺寸</h3><p>保留原图台体轮廓；三面窗高度同步修改。位置与轮廓可创建副本后在户型编辑器调整。</p><div class="project-grid">${field('bay-height','台面高 (mm)',Math.round(win.sill*1000),'number','min="0" max="2400"')}${field('bay-window-height','窗高 (mm)',Math.round((win.head-win.sill)*1000),'number','min="100"')}${field('bay-head','窗顶离地 (mm)',Math.round(win.head*1000),'number','max="2800"')}</div><p>台面与窗体下沿齐平；修改台面高度时保持窗高。</p><div class="actions"><button class="btn primary" id="bay-apply">确认修改</button><button class="btn" id="bay-reset">重置尺寸</button><button class="btn" id="bay-copy">${state.architecture?'编辑户型轮廓':'创建副本并编辑轮廓'}</button></div><p id="bay-error" role="alert"></p></section>`;
   linkWindowHeightInputs($('#bay-height'),$('#bay-window-height'),$('#bay-head'));
   panel.querySelectorAll('input,#bay-apply,#bay-reset').forEach(el=>el.disabled=geometryLocked);
   $('#bay-apply').onclick=()=>{try{if(geometryLocked)throw Error('飘窗结构或台面图层已锁定');if(['bay-height','bay-window-height','bay-head'].some(id=>!$('#'+id).value.trim()))throw Error('请输入完整尺寸');const sill=Number($('#bay-height').value),head=Number($('#bay-head').value);mutate(()=>FurnishBayWindows.setHeights(state,PLAN,bay.id,sill,head));}catch(e){$('#bay-error').textContent=e.message;}};
   $('#bay-reset').onclick=()=>{if(!geometryLocked)mutate(()=>windows.forEach(v=>{if(state.open.w)delete state.open.w[v.index];}));};
   $('#bay-copy').onclick=()=>state.architecture?$('#tracePlan').click():copyBuiltin({kind:'win',id:index});
  }
  panel.insertAdjacentHTML('beforeend',`<section data-bay-window-settings><h3>窗体设置</h3><div class="project-grid"><label>窗面<select id="bay-face">${windows.map((v,i)=>`<option value="${v.index}">${v.window.bayPart==='front'?'正面窗':v.window.bayPart==='left'?'左侧窗':v.window.bayPart==='right'?'右侧窗':'窗面 '+(i+1)}</option>`).join('')}</select></label><label>窗扇形式<select id="bay-panels"><option value="0">普通固定窗</option><option value="3">三联动推拉窗</option></select></label><label>叠合侧<select id="bay-stack-side"><option value="left">左侧</option><option value="right">右侧</option></select></label></div><button class="btn" id="bay-window-apply">保存当前窗面</button><p id="bay-window-error" role="alert"></p></section>`);
  const face=$('#bay-face');if(selection.kind==='win')face.value=String(selection.id);
  const showFace=()=>{const w=WINS[Number(face.value)];$('#bay-panels').value=String(w.panels??0);$('#bay-stack-side').value=w.stackSide||'left';};showFace();face.onchange=showFace;
  for(const id of ['bay-panels','bay-stack-side','bay-window-apply'])$('#'+id).disabled=geometryLocked;
  $('#bay-window-apply').onclick=()=>{try{if(geometryLocked)throw Error('飘窗已锁定');const i=Number(face.value),w=WINS[i],panels=Number($('#bay-panels').value),stackSide=$('#bay-stack-side').value;mutate(()=>{state.open.w??={};state.open.w[i]={sill:w.sill,head:w.head,panels,stackSide};});}catch(e){$('#bay-window-error').textContent=e.message;}};
  panel.insertAdjacentHTML('beforeend',(window.FurnishWorkflowTools?.surfacePanel('bay',platform.id)||'')+`<details class="style-bay-frames"><summary>各窗面独立配色</summary>${windows.map(v=>window.FurnishWorkflowTools?.surfacePanel('frame',FurnishStyles.frameKey(PLAN,v.index),({front:'正面窗框',left:'左侧窗框',right:'右侧窗框'}[v.window.bayPart]||'窗框'))||'').join('')}</details>`);
  panel.dataset.bayId=bay.id;
  panel.insertAdjacentHTML('afterbegin',`<div data-bay-assembly>${propertyObjectHeader('飘窗',nm(settings.name),{meta:`<p class="property-hint">${bay.type==='recessed'?'正面窗／两侧实墙':'三面玻璃'} · 已选${selection.kind==='room'?'台面':'窗体'}${geometryLocked?' · 结构锁定':''}</p>`})}</div>`);
  panel.insertAdjacentHTML('beforeend',`<section data-bay-surface><h3>台面饰材</h3><p>台面面积 ${area(platform.poly).toFixed(2)} m² · 不计入套内使用面积</p><div class="form"><label class="full">飘窗名称<input id="bay-name" maxlength="80" value="${esc(settings.name)}"></label><label class="full">台面材料<select id="bay-material">${Object.entries(MATS).map(([id,m])=>`<option value="${id}" ${id===settings.mat?'selected':''}>${esc(nm(m.name))}</option>`).join('')}</select></label></div><button class="btn primary" id="bay-surface-apply">保存台面设置</button><p id="bay-surface-error" role="alert"></p></section>`);
  for(const id of ['bay-name','bay-material','bay-surface-apply'])$('#'+id).disabled=layerLocked;
  $('#bay-surface-apply').onclick=()=>{try{if(layerLocked)throw Error('台面所在图层已锁定');const name=$('#bay-name').value.trim(),mat=$('#bay-material').value;if(!name||!MATS[mat])throw Error('请填写飘窗名称与有效材料');mutate(()=>Object.assign(state.rooms[platform.id],{name,mat,use:'bay'}));}catch(e){$('#bay-surface-error').textContent=e.message;}};
  if(layerLocked)panel.querySelectorAll('input,select,#bay-apply,#bay-remove,#bay-reset').forEach(el=>el.disabled=true);
  return true;
 }
 function bayGeometryPanel({opening:o},panel,locked){
  const a=currentArchitecture();
  panel.innerHTML=`<section><h3>飘窗位置与尺寸</h3><div class="project-grid"><label class="full">飘窗类型<select id="bay-type"><option value="three-sided" ${o.bay.type!=='recessed'?'selected':''}>三面玻璃飘窗（向外新增）</option><option value="recessed" ${o.bay.type==='recessed'?'selected':''}>正面窗飘窗（已有凹口／两侧实墙）</option></select></label>${positionFields(a.draft,o,'bay')}${field('bay-width','洞口宽 (mm)',o.length,'number','min="300" max="6000"')}${field('bay-depth','进深 (mm)',o.bay.depth,'number','min="200" max="2000"')}${field('bay-height','台面高 (mm)',o.bay.height,'number','min="100" max="1800"')}${field('bay-window-height','窗高 (mm)',o.bay.head-o.bay.height,'number','min="100" max="2800"')}${field('bay-head','窗顶离地 (mm)',o.bay.head,'number','max="2800"')}</div><p>窗体下沿与台面齐平；窗高 = 窗顶高 − 台面高度。修改台面高度保持窗高，窗顶高同步更新。</p><div class="actions"><button class="btn primary" id="bay-apply">确认修改</button><button class="btn" id="bay-cancel">取消预览</button><button class="btn" id="bay-remove">${o.bay.type==='recessed'?'恢复普通窗':'删除飘窗'}</button><button class="btn" id="bay-back">返回总览</button></div><p id="bay-error" role="alert"></p><p>${locked?'原始外围墙已锁定，请在编辑户型中解锁核对。':'窗台不计使用面积。正面窗类型保留现有窗位与墙体，进深从墙内表面向室内量；台面宽度按所在墙段内轮廓裁切。'}</p></section>`;
  panel.querySelectorAll('input,select,#bay-apply,#bay-remove').forEach(v=>v.disabled=locked);
  bindOpeningInputs(a,o,'bay',['bay-depth','bay-height','bay-window-height','bay-head'],()=>({bay:{type:$('#bay-type').value,depth:Number($('#bay-depth').value),height:Number($('#bay-height').value),head:Number($('#bay-head').value)}}),locked);
  linkWindowHeightInputs($('#bay-height'),$('#bay-window-height'),$('#bay-head'));
  $('#bay-type').onchange=()=>$('#bay-depth').dispatchEvent(new Event('input'));
  $('#bay-remove').onclick=()=>{try{clearOpeningPreview();const next=clone(a.draft);if(o.bay.type==='recessed'){const target=next.openings.find(v=>v.id===o.id);target.sill=o.bay.height;target.head=o.bay.head;delete target.bay;}else next.openings=next.openings.filter(v=>v.id!==o.id);applyDraft(next,o.id);select(null);}catch(e){$('#bay-error').textContent=e.message;}};$('#bay-back').onclick=()=>select(null);return true;
 }
 function windowPanel(index,panel){
  const a=currentArchitecture(),o=a?.draft.openings.find(v=>v.id===PLAN.winRefs?.[index]);if(!o||o.bay)return false;
  const win=PLAN.wins[index],wall=a.draft.walls.find(v=>v.id===o.wall),locked=a.phase==='design'&&wall.kind!=='n';
  panel.innerHTML=`${propertyObjectHeader('窗户',win.name?nm(win.name):'窗户',{meta:locked?'<p class="property-lock">原始结构已锁定</p>':''})}<section><h3>位置与尺寸</h3><div class="project-grid">${positionFields(a.draft,o,'window')}${field('window-width','窗宽 (mm)',Number(o.length.toFixed(2)),'number','min="300" max="6000" step="1"')}${field('window-height','窗高 (mm)',Math.round((win.head-win.sill)*1000),'number','min="100" max="2800" step="1"')}${field('window-sill','窗台高 (mm)',Math.round(win.sill*1000),'number','min="0" max="2400" step="1"')}${field('window-head','窗顶离地 (mm)',Math.round(win.head*1000),'number','max="2800" step="1"')}</div><div class="actions"><button class="btn primary" id="window-apply">确认修改</button><button class="btn" id="window-cancel">取消预览</button><button class="btn" id="window-to-bay">转为正面窗飘窗</button><button class="btn" id="window-edit">编辑户型</button><button class="btn" id="window-back">返回总览</button></div><p id="window-error" role="alert"></p>${locked?'<p>原始结构已锁定，请在编辑户型中解锁并重新核对。</p>':''}</section>`;
  panel.querySelectorAll('input,select,#window-apply,#window-to-bay').forEach(el=>el.disabled=locked);
  bindOpeningInputs(a,o,'window',['window-height','window-sill','window-head'],()=>{const sill=Number($('#window-sill').value),height=Number($('#window-height').value);if(!Number.isFinite(height)||height<100)throw Error('窗高至少100 mm');return {sill,head:sill+height};},locked);
  linkWindowHeightInputs($('#window-sill'),$('#window-height'),$('#window-head'));
  $('#window-to-bay').onclick=()=>{try{clearOpeningPreview();const next=FurnishDraft.editOpening(a.draft,o.id,{bay:{type:'recessed',depth:600,height:Math.max(100,Math.min(1800,Math.round(win.sill*1000))),head:Math.round(win.head*1000)}});applyDraft(next,o.id);select({kind:'win',id:PLAN.winRefs.indexOf(o.id+':front')});toast('已转为正面窗飘窗，请按实测调整进深和台高；可撤销。');}catch(e){$('#window-error').textContent=e.message;}};
  $('#window-edit').onclick=()=>{clearOpeningPreview();$('#tracePlan').click();};$('#window-back').onclick=()=>select(null);return true;
 }
 function exportPlan(id){try{const plan=PLANS.find(p=>p.id===id);if(!plan)throw Error('户型不存在');const work=id===PLAN.id?state:store.work[id]||freshWork(plan),packed=P.pack({planId:id,name:plan.name,current:clone(work),designs:clone(store.designs.filter(d=>d.planId===id)),catalog:clone(store.custom||[])});P.previewPlan(P.unpack(packed),PLANS);const blob=new Blob([JSON.stringify(packed,null,2)],{type:'application/json'});if(blob.size>30e6)throw Error('项目文件超过30 MB');download((plan.name+'-完整项目').replace(/[\\/:*?"<>|]/g,'_')+'.furnish.json',blob);}catch(e){toast(e.message);}}
 function independentProject(payload,{newDraft=false}={}){
  return payload.current.architecture&&(newDraft||PLANS.some(p=>p.id===payload.planId))?P.copyProject(payload,'custom_'+uid()):payload;
 }
 let projectPickerPending=false;
 function importProject({onRestored}={}){
  const preview=contents=>{
   const original=P.unpack(JSON.parse(contents)),payload=independentProject(original);
   const saved=store.work[original.planId];
   const canReplace=payload!==original&&saved&&(!saved.architecture?.baseline||JSON.stringify(saved.architecture.baseline)===JSON.stringify(original.current.architecture.baseline));
   const text=payload.current.architecture?'将作为独立自定义户型加入户型库。':'这是内置户型方案，将恢复该户型的布置与门窗设置。';
   const replacement=canReplace?`<label><input id="import-restore-existing" type="checkbox"> 恢复到现有户型「${esc(PLANS.find(p=>p.id===original.planId).name)}」</label><p class="project-note">勾选后替换该户型的当前布置，命名方案和家具库将合并。</p>`:'';
   openDialog({title:'导入项目文件 · 核对方案数量',wide:true,body:`${projectPreview(payload)}<p id="import-restore-note">${text}</p>${replacement}<p id="gallery-import-error" class="project-error"></p>`,actions:[{label:'取消'},{label:'导入并打开',cls:'primary',fn:()=>{
    try{restore($('#import-restore-existing')?.checked?original:payload);onRestored?.();return true;}
    catch(e){$('#gallery-import-error').textContent=e.message;return false;}
   }}]});
   if(canReplace)$('#import-restore-existing').onchange=e=>{$('#import-restore-note').hidden=e.target.checked;};
  };
  const showError=error=>openDialog({
   title:t('未能导入项目','Could not import project'),
   body:`<p class="project-error" role="alert">${esc(error.message)}</p>`,
   actions:[{label:t('关闭','Close')},{label:t('重新选择文件','Choose another file'),cls:'primary',fn:()=>{
    closeDialog();
    importProject({onRestored});
    return false;
   }}]
  });
  if(window.FurnishProjectFile){
   if(projectPickerPending)return;
   projectPickerPending=true;
   window.FurnishProjectFile.choose(LANG).then(contents=>{
    if(contents!==null)preview(contents);
   }).catch(showError).finally(()=>{projectPickerPending=false;});
   return;
  }
  const input=document.createElement('input');
  input.type='file';input.accept='.json,.furnish';input.hidden=true;input.id='gallery-project-file';
  document.body.append(input);
  input.oncancel=()=>input.remove();
  input.onchange=async()=>{
   try{
    const file=input.files[0];
    if(!file)return;
    if(file.size>30e6)throw Error('文件上限30 MB');
    preview(await file.text());
   }catch(error){showError(error);}
   finally{input.remove();}
  };
  input.click();
 }
 function locateIssue(item){closeDialog();if(item.doorIndex!==undefined){select({kind:'door',id:item.doorIndex});zoomToBox(DOORS[item.doorIndex].rect,500);}else if(item.kind==='passage'){select({kind:'room',id:item.id});zoomToBox(bbox(ROOMS.find(r=>r.id===item.id).poly),300);}else focusItem(item.id);highlightIssue(item);if($('#stage').classList.contains('is3d')){View3D.focusSelection();closeDrawers();}toast(item.message);}
 window.FurnishWorkspace={applyDraft,reviewBeam,openingPreviewPlan:()=>openingPreview?.planId===PLAN.id?openingPreview.plan:null,clearOpeningPreview,copyBuiltin,openingGeometry,locateIssue,open,budgetNavigation,bindBudgetNavigation,demolish,afterRender,summary,restore,restoreIndependent:(payload,options)=>restore(independentProject(payload,options)),wallPanel,bayPanel,windowPanel,exportPlan,importProject};afterRender();
 // repository-workspace.js arbitrates both caches and the file before restoring.
})();
