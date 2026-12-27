/* Classic script: declarations only; initialize once after app state and DOM exist. */
/* ======================= 视图 ======================= */
// 滚轮 / 平移 / 双指缩放每帧可能触发多次事件，合并到下一帧只刷新一次
let viewRaf = 0, lastCanvasScale, lastCanvasRotation;
let stageEl,fitViewPending=false,viewWidth=0,viewHeight=0;
const drawingRotation=()=>globalThis.FurnishDrawing?FurnishDrawing.settings(state.drawing).rotation:0;
function drawingPoint(p,inverse=false){return globalThis.FurnishDrawing?FurnishDrawing.rotate(p,(inverse?-1:1)*drawingRotation()):p;}
function drawingCenter(){const p=drawingPoint([view.x0+svg.clientWidth/2/view.s,view.y0+svg.clientHeight/2/view.s],true);return {x:p[0],y:p[1]};}
function displayBounds(comparison=false){
  const drawing=globalThis.FurnishDrawing;
  if(!drawing)return BOUNDS;
  const current=canvasEffectivePlan(),rotation=drawingRotation();
  const currentExtent=drawing.bounds(drawing.drawingBounds(current,state.drawing),rotation);
  if(!comparison)return currentExtent;
  const baseline=state.architecture?.baseline;
  const original=baseline?FurnishDraft.build(baseline):current;
  const footprints=[current,original].map(plan=>drawing.bounds(plan.bounds,rotation));
  const left=Math.min(...footprints.map(b=>b.x)),right=Math.max(...footprints.map(b=>b.x+b.w));
  const top=Math.min(...footprints.map(b=>b.y)),bottom=Math.max(...footprints.map(b=>b.y+b.h));
  // Keep both plans aligned and center their shared footprint while leaving room for dimensions.
  const x=(left+right)/2,y=(top+bottom)/2;
  const halfWidth=Math.max(x-left,x-currentExtent.x,currentExtent.x+currentExtent.w-x);
  const halfHeight=Math.max(y-top,y-currentExtent.y,currentExtent.y+currentExtent.h-y);
  return {x:x-halfWidth,y:y-halfHeight,w:2*halfWidth,h:2*halfHeight};
}
function syncDrawingTransform(){const rotation=drawingRotation();for(const g of svg.children)if(g.tagName.toLowerCase()==='g'&&g.id!=='gCompass')g.setAttribute('transform',`rotate(${rotation})`);window.FurnishDrawingUI?.syncCompass();}
function queueView(){ if (!viewRaf) viewRaf = requestAnimationFrame(() => { viewRaf = 0; applyView({navigation:true}); }); }
function applyView(options){
  return withCanvasPlan(()=>applyCanvasView(options));
}
function applyCanvasViewport({navigation=false}={}){
  if (viewRaf){ cancelAnimationFrame(viewRaf); viewRaf = 0; }
  const W = svg.clientWidth, H = svg.clientHeight;
  svg.setAttribute('viewBox', `${view.x0} ${view.y0} ${W/view.s} ${H/view.s}`);
  const rotation=drawingRotation();
  if(!navigation||lastCanvasRotation!==rotation)syncDrawingTransform();
  lastCanvasRotation=rotation;
  const ratio = 1/(view.s*PX_MM);
  lastCanvasScale=view.s;
  $('#ratio').textContent = $('#hudRatio').textContent = '1:' + Math.round(ratio);
  const nice = [100,200,500,1000,2000,5000].find(v => v*view.s >= 60) || 5000;
  $('#sbBar').style.width = nice*view.s + 'px';
  $('#sbText').textContent = nice >= 1000 ? `${nice/1000} m` : `${nice} mm`;
  // 画布点阵与平面坐标对齐（1 m 一点，过密 / 过疏时按 2 倍调整），平移缩放时一起移动
  let gs = 1000*view.s; while (gs < 16) gs *= 2; while (gs > 64) gs /= 2;
  const off = v => (((-v*view.s) % gs) + gs) % gs + 'px';
  stageEl.style.setProperty('--gs', gs + 'px'); stageEl.style.setProperty('--gx', off(view.x0)); stageEl.style.setProperty('--gy', off(view.y0));
}
function applyCanvasView({navigation=false}={}){
  const sameRotation=lastCanvasRotation===drawingRotation();
  const panOnly=navigation&&sameRotation&&lastCanvasScale===view.s;
  applyCanvasViewport({navigation});
  if(panOnly){
    if(typeof queueFabPosition==='function'&&ui.sel)queueFabPosition();
    // The SVG already translates plan-space overlays. Only the controls that
    // avoid screen-space elements need to be laid out again.
    if(ui.planMode==='lighting')FurnishElectricalUI.draw();
    if(selItems().some(f=>f.kitchen)&&!window.FurnishElectricalUI?.active())renderSel({refreshCeiling:false});
    if(svg.querySelector('[data-hob-gap] text'))refreshHobOpenings();
    window.FurnishCatalog?.afterView();
    return;
  }
  const scaleOnly=navigation&&sameRotation;
  if(scaleOnly)window.FurnishCeilingUI?.refreshLevels();
  renderSel({refreshCeiling:!scaleOnly}); renderMeasure();
  window.FurnishRoomMeasure?.afterRender();
  window.FurnishTilePresetUI?.afterView();
  window.FurnishCatalog?.afterView();
  if(globalThis.FurnishDrawing)renderDims();
  if(globalThis.FurnishDrawing)refreshFurnitureLabels();
  refreshHobOpenings();
  if(ui.sel?.kind==='wall')window.FurnishWorkflowTools?.redrawDistances();
}
function fitView({redraw=true}={}){
  const comparison=svg.closest('.app')?.hasAttribute('data-preparation-comparison');
  const inset=!comparison&&globalThis.FurnishWorkflowTools?80:0;
  const width=svg.clientWidth,H=svg.clientHeight;
  if(!width||!H){fitViewPending=true;return;}
  fitViewPending=false;
  // The resize notification may still be pending when a step explicitly fits its newly laid-out canvas.
  viewWidth=width;viewHeight=H;
  const W=Math.max(100,width-inset),b=displayBounds(comparison);
  view.s = Math.min(W/b.w, H/b.h);
  view.x0 = b.x - (W/view.s - b.w)/2-inset/view.s; view.y0 = b.y - (H/view.s - b.h)/2;
  if(redraw)applyView();else applyCanvasViewport();
}
function zoomAt(ns, mx, my){
  ns = Math.max(.012, Math.min(2, ns));
  const px = view.x0 + mx/view.s, py = view.y0 + my/view.s;
  view.s = ns; view.x0 = px - mx/ns; view.y0 = py - my/ns; queueView();
}
const zoomCenter = k => zoomAt(view.s*k, svg.clientWidth/2, svg.clientHeight/2);
const setRatio = r => zoomAt(1/(r*PX_MM), svg.clientWidth/2, svg.clientHeight/2);

function toMM(e){
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const point=pt.matrixTransform(svg.getScreenCTM().inverse()),p=drawingPoint([point.x,point.y],true);point.x=p[0];point.y=p[1];return point;
}

/* ======================= 吸附适配 ======================= */
function snapMove(f,cx,cy,skip,disabled=false,axis,anchor,scale=view.s,{gridOnly=false,checkCollision=true}={}){
  if(gridOnly){
    const result=FurnishSnapping.move(f,cx,cy,{grid:ui.grid,wallSnap:false,guides:false,disabled,axis,anchor});
    ui.guides=result.guides;
    return result.position;
  }
  return withCanvasPlan(()=>snapCanvasMove(f,cx,cy,skip,disabled,axis,anchor,scale,checkCollision));
}
function snapCanvasMove(f,cx,cy,skip,disabled,axis,anchor,scale,checkCollision){
  const service=!f.obj&&FurnishProducts.definition(f)?.wallFinishOpening,target=service?{...f,cx,cy}:null,work=service?{...state,furniture:[...state.furniture.filter(o=>o.id!==f.id),target]}:state;
  const finishPlan=state.wallFinishes?(service?FurnishProject.effectivePlan(PLAN,work):canvasEffectivePlan()):null,vertical=finishPlan?FurnishDesign.furnitureVerticalBounds(target||f,finishPlan,work.furniture):null;
  const result=FurnishSnapping.move(f,cx,cy,{finishFaces:finishPlan?FurnishWallFinish.snapFaces(finishPlan,vertical):[],grid:ui.grid,scale,
    wallSnap:ui.layers.wallSnap,guides:ui.layers.guides,
    rects:ui.layers.wallSnap?snapRects(target):[],furniture:ui.layers.furn?state.furniture:[],skip,
    moving:skip?.size>1?state.furniture.filter(o=>skip.has(o.id)):[f],disabled,axis,anchor,checkCollision});
  ui.guides=result.guides;
  return result.position;
}
function snapCanvasPanel(f,cx,cy){
  return withCanvasPlan(()=>{
    const next={...f,cx,cy},plan=canvasEffectivePlan();
    const faces=FurnishElectrical.surfaces(plan,state,next).filter(s=>!s.hostId||FurnishObservationLayers.visible(getF(s.hostId)));
    return FurnishElectrical.snapMount(next,faces,Math.min(100,12/view.s),plan,state.furniture)?.position;
  });
}
// Keep the free-point threshold, but allow a snapped front band below 20 mm.
function keepMeasurement(a,b){
  const length=Math.hypot(b.x-a.x,b.y-a.y),start=ui.measureStartEdge,end=ui.mSnap?.edge;
  return length>=20-1e-7||!!(length>1e-7&&start&&end&&!!start.carcass!==!!end.carcass);
}
function snapPoint(p,shift){
  const scene=measurementScene();
  if(ui.layers.furn)scene.furniture=renderableFurniture().filter(f=>!globalThis.FurnishObservationLayers||FurnishObservationLayers.visible(f));
  const result=FurnishSnapping.measurePoint(p,{scale:view.s,grid:ui.grid,...scene,anchor:shift?ui.mA:null});
  ui.mSnap=result.edge?{point:result.point,edge:result.edge,kind:result.kind}:null;return result.point;
}
function measurementScene(){const plan=canvasEffectivePlan(),rects=snapRects(null,plan);return {plan,rects,solidWallCount:rects.length-WINS.length,furniture:ui.layers.furn?state.furniture:[]};}
// The origin toggle is temporary. The reference box belongs to each item.
let clearanceDatum=null,clearanceDrag=null;
function previewClearanceBox(f){
  return clearanceDrag?.owners.has(f.id)?clearanceDrag.box:f.clearanceBox;
}
function clearanceKey(){
  return JSON.stringify([PLAN.id,store.activeDesigns?.[PLAN.id],drawingRotation(),selIds()]);
}
function clearanceOptions(items){
  const datum=clearanceDatum?.key===clearanceKey()?clearanceDatum:null;
  const boxes=clearanceDrag?items.map(f=>({clearanceBox:previewClearanceBox(f)})):items;
  const boundary=FurnishSnapping.clearanceBoundary(boxes,drawingRotation()),fromCenter=FurnishSnapping.lightCenter(items)&&datum?.fromCenter!==false;
  return {boundary,fromCenter,rotation:boundary?drawingRotation():FurnishDrawing.clearanceFrame(items,drawingRotation()).rotation};
}
function changeClearanceDatum(patch,reopen=true){
  const key=clearanceKey();
  clearanceDatum={...(clearanceDatum?.key===key?clearanceDatum:{}),key,...patch};
  closeFabEditor(false);
  renderMeasure();renderSel();renderPanel();if(reopen)openFabEditor('distance');
}
function saveClearanceBox(box,items=selItems()){
  if(!items.length||items.some(furnitureLocked))return;
  mutate(()=>{
    for(const item of items){
      if(box)item.clearanceBox=box.slice();
      else delete item.clearanceBox;
    }
  });
}
function drawClearanceBox(){startClearanceGesture();}
function startClearanceGesture(handle,down){
  const original=handle&&getF(handle.dataset.boxOwner)?.clearanceBox;
  const edge=handle?Number(handle.dataset.boxEdge):null,axis=edge%2;
  const owners=selItems().filter(f=>!handle||f.clearanceBox?.join(',')===original?.join(','));
  if(!owners.length||owners.some(furnitureLocked)||handle&&!original)return;
  const limits=handle&&FurnishSnapping.clearanceLimits(owners);
  const before=handle&&snap(),origin=down&&toMM(down);
  const withinClick=e=>Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)<2;
  const resizing=handle&&{owners:new Set(owners.map(f=>f.id)),edge,box:original};
  const redraw=()=>{renderMeasure();renderSel({refreshCeiling:false});};
  closeFabEditor(false);
  const key=clearanceKey(),controller=new AbortController(),listener={capture:true,signal:controller.signal};
  const scene=measurementScene(),selected=new Set(selIds());
  scene.furniture=scene.furniture.filter(f=>!selected.has(f.id)&&FurnishObservationLayers.visible(f));
  const marker=document.createElementNS(svg.namespaceURI,'circle');
  marker.setAttribute('data-edit-overlay','boundary-snap');
  marker.setAttribute('style','fill:#008478;stroke:white;stroke-width:2;vector-effect:non-scaling-stroke;pointer-events:none');
  marker.setAttribute('visibility','hidden');
  const outline=document.createElementNS(svg.namespaceURI,'rect');
  outline.setAttribute('data-edit-overlay','boundary-preview');
  outline.setAttribute('style','fill:#00948912;stroke:#008478;stroke-dasharray:6 4;stroke-width:2;vector-effect:non-scaling-stroke;pointer-events:none');
  svg.append(outline,marker);
  const cursor=svg.style.cursor;
  svg.style.cursor=handle?handle.style.cursor:'crosshair';
  const finish=()=>{
    controller.abort();outline.remove();marker.remove();svg.style.cursor=cursor;
    if(resizing&&clearanceDrag===resizing){clearanceDrag=null;redraw();}
  };
  const point=e=>{
    const p=toMM(e);
    // Keep the original grab offset for the full transparent hit strip.
    if(handle){
      const key=axis?'y':'x';
      p[key]+=original[edge]-origin[key];
    }
    const hit=!e.altKey&&FurnishSnapping.measurePoint(p,{...scene,scale:view.s});
    const q=hit?.edge?hit.point:{x:Math.round(p.x),y:Math.round(p.y)};
    const xy=drawingPoint([q.x,q.y]);
    marker.setAttribute('visibility',hit?.edge?'visible':'hidden');
    marker.setAttribute('cx',xy[0]);marker.setAttribute('cy',xy[1]);marker.setAttribute('r',5/view.s);
    return [q.x,q.y];
  };
  let start,pointer,moved=false;
  const preview=e=>{
    if(handle){
      const box=original.slice(),position=point(e);
      box[edge]=edge<2?Math.min(limits[edge],position[axis]):Math.max(limits[edge],position[axis]);
      if(box[edge]!==position[axis])marker.setAttribute('visibility','hidden');
      if(clearanceDrag===resizing&&resizing.box[edge]===box[edge])return box;
      resizing.box=box;clearanceDrag=resizing;
      redraw();
      return box;
    }
    const [x,y]=point(e);
    const modelBox=[Math.min(start[0],x),Math.min(start[1],y),Math.max(start[0],x),Math.max(start[1],y)];
    const box=FurnishSnapping.rotateClearanceBox(modelBox,drawingRotation());
    for(const [name,value] of Object.entries({x:box[0],y:box[1],width:box[2]-box[0],height:box[3]-box[1]}))outline.setAttribute(name,value);
    return modelBox;
  };
  window.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish();}},listener);
  // Hiding the focused bubble blurs its button. Cancel only on window blur.
  window.addEventListener('blur',finish,{signal:controller.signal});
  window.addEventListener('pointerdown',e=>{
    if(pointer!==undefined||!svg.contains(e.target)||e.button!==0||key!==clearanceKey()){finish();return;}
    e.preventDefault();e.stopImmediatePropagation();
    start=point(e);pointer=e.pointerId;svg.setPointerCapture(pointer);
  },listener);
  // A canvas refresh can drop SVG capture mid-gesture. Keep tracking the
  // initiating pointer until release, cancellation or window blur.
  window.addEventListener('pointermove',e=>{
    if(pointer===undefined){if(svg.contains(e.target))point(e);return;}
    if(pointer!==e.pointerId)return;
    e.stopImmediatePropagation();
    if(!(e.buttons&1))return;
    if(key!==clearanceKey()){finish();return;}
    if(handle&&!moved&&withinClick(e))return;
    moved=true;preview(e);
  },listener);
  window.addEventListener('pointercancel',finish,listener);
  window.addEventListener('pointerup',e=>{
    if(pointer!==e.pointerId)return;
    e.stopImmediatePropagation();
    if(key!==clearanceKey()||handle&&(!moved&&withinClick(e)||snap()!==before)){finish();return;}
    const boundary=preview(e);finish();
    if(handle&&boundary[edge]===original[edge])return;
    const items=selItems().filter(f=>!handle||resizing.owners.has(f.id));
    if(!FurnishProducts.validClearanceBox(boundary)||!FurnishSnapping.directional(items,{boundary}).l){
      toast(tr('请框住选中物体的完整外沿','Enclose the entire selection'));return;
    }
    if(!handle&&!ui.layers.clear)setLayer('clear',true);
    saveClearanceBox(boundary,items);
  },listener);
  if(handle){
    pointer=down.pointerId;svg.setPointerCapture(pointer);
    return;
  }
  toast(tr('拖框包住物体，按住 Alt 暂停吸附，Esc 取消','Drag around selection. Alt bypasses snapping. Esc cancels.'));
}
let directionalMeasurementCache=null;
function directionalMeasurements(f=selItems()){
  // The effective plan tracks architectural dependencies. The clearance also
  // reads current obstacle values, including linked devices and open doors.
  // View translation/scale do not change millimetre distances.
  const members=Array.isArray(f)?f:[f],basis=clearanceOptions(members);
  // Measuring to a fixed rectangle reads only the selection and the box.
  if(basis.boundary)return FurnishSnapping.directional(members,basis);
  const plan=canvasEffectivePlan(),furnitureKey=canvasPlanScope?.clearanceFurnitureKey??JSON.stringify(state.furniture.map(FurnishProducts.planFurnitureInput));
  if(canvasPlanScope)canvasPlanScope.clearanceFurnitureKey=furnitureKey;
  const key=JSON.stringify([WALLS,WINS,members.map(FurnishProducts.planFurnitureInput),ui.layers.furn,basis]);
  if(directionalMeasurementCache?.key!==key||directionalMeasurementCache.plan!==plan||directionalMeasurementCache.furnitureKey!==furnitureKey)directionalMeasurementCache={key,plan,furnitureKey,value:FurnishSnapping.directional(members,{...measurementScene(),...basis})};
  return directionalMeasurementCache.value;
}
function editKitchenDivider(key,side='left'){
 const items=selItems();if(items.length!==1)return;const f=items[0],K=FurnishKitchen;if(furnitureLocked(f)||!f.kitchen)return;
 const h=K.dividerHandles(f).find(h=>h.key===key);if(!h)return;
 const before=snap(),planId=PLAN.id,hostId=f.id,total=h.leftWidth+h.rightWidth,modules=K.cabinetLayout(f),sides=side==='right'?['right','left']:['left','right'];let active=sides[0];
 const label=side=>{const m=modules.find(m=>m.index===h[side]);return m.index<f.kitchen.modules.length?tr(`模块 ${m.index+1} · ${K.moduleRoles(f)[m.role]}`,`Module ${m.index+1} · ${m.role}`):tr(`${K.runName(f,m.run)}末端薄柜`,'Thin end cabinet');};
 const proposal=()=>{const input=$('#kitchen-divider-'+active);if(!input.value.trim())throw Error(tr('请输入柜宽','Enter a cabinet width'));const width=FurnishQuantity.parse(input.value,{base:h[active+'Width']});if(!Number.isFinite(width))throw Error(tr('柜宽须为有效数值','Enter a valid cabinet width'));return K.resizeDivider(f,key,(width-h[active+'Width'])*(active==='left'?1:-1),{furniture:state.furniture});};
 const apply=()=>{try{if(PLAN.id!==planId||snap()!==before)throw Error(tr('方案已变化，请重新打开柜宽输入','The design changed; reopen the width editor'));const next=proposal();if(JSON.stringify(next)!==JSON.stringify(getF(hostId)))mutate(()=>Object.assign(getF(hostId),next));return true;}catch(e){$('#kitchen-divider-error').textContent=e.message;return false;}};
 openDialog({floating:true,title:tr('调整相邻柜宽','Adjust adjacent cabinet widths'),body:`<p><b>${esc(K.runName(f,h.run))}</b> · ${tr('两柜总宽','Combined width')} ${Math.round(total*1e6)/1e6} mm</p><div class="form">${sides.map(side=>`<label class="full">${esc(label(side))} · mm<input id="kitchen-divider-${side}" type="text" step="any" value="${h[side+'Width']}" inputmode="decimal" aria-describedby="kitchen-divider-help kitchen-divider-error"></label>`).join('')}</div><p id="kitchen-divider-help" class="muted">${tr('修改任意一柜，另一柜自动补差。整排总长、柜深及其他柜体尺寸和位置保持不变。','Edit either width; the other adjusts automatically. Run length, depths and all other cabinets stay fixed.')}</p><p id="kitchen-divider-error" class="project-error" role="alert"></p>`,actions:[{label:tr('取消','Cancel')},{label:tr('应用柜宽','Apply widths'),cls:'primary',fn:apply}],onOpen:()=>{for(const side of sides){const input=$('#kitchen-divider-'+side);input.oninput=()=>{active=side;const other=$('#kitchen-divider-'+(side==='left'?'right':'left'));try{const width=FurnishQuantity.parse(input.value,{base:h[side+'Width']});proposal();other.value=String(Math.round((total-width)*1e6)/1e6);$('#kitchen-divider-error').textContent='';}catch(e){$('#kitchen-divider-error').textContent=e.message;}};input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();$('#dlgActions .primary')?.click();}};}$('#kitchen-divider-'+sides[0]).select();}});
}
function editKitchenGap(key){
 const items=selItems();if(items.length!==1)return;const f=items[0];if(furnitureLocked(f))return;
 const row=FurnishSnapping.kitchenGaps(f,{furniture:state.furniture,scale:view.s}).find(r=>r.key===key);if(!row)return;
 const before=snap(),planId=PLAN.id,scale=view.s,hostId=f.id,K=FurnishKitchen,target=row.kind==='run'?'末端常规柜宽':K.outerEdge(f,f.flip?(key.endsWith('left')?'right':key.endsWith('right')?'left':key.split(':')[1]):key.split(':')[1]).kind==='depth'?'这一排柜深':'末端常规柜宽';
 const apply=()=>{try{if(PLAN.id!==planId||snap()!==before)throw Error('方案已变化，请重新打开间距输入');const input=$('#kitchen-gap-input');if(!input.value.trim())throw Error('请输入预留间距');const next=FurnishSnapping.setKitchenGap(getF(hostId),key,row.reference.id,FurnishQuantity.parse(input.value,{base:row.gap,min:0,max:20000}),{furniture:state.furniture,scale});if(JSON.stringify(next)!==JSON.stringify(getF(hostId)))mutate(()=>Object.assign(getF(hostId),next));return true;}catch(e){$('#kitchen-gap-error').textContent=e.message;return false;}};
 openDialog({floating:true,title:'厨房边界预留间距',body:`<p><b>${esc(K.runName(f,row.run))}${row.kind==='outer'?'外边':'末端边'}</b> → ${esc(row.reference.name||'参考家具')}</p><label>预留间距 mm<input id="kitchen-gap-input" type="text" min="0" max="20000" step="any" value="${Math.max(0,row.gap)}"></label><p class="muted">只调整${target}，固定对侧和内侧；中间模块宽度、其他排柜深和薄柜尺寸保持，参考家具固定。输入 0 可贴边。</p><p id="kitchen-gap-error" class="project-error" role="alert"></p>`,actions:[{label:'取消'},{label:'应用间距',cls:'primary',fn:apply}],onOpen:()=>{const input=$('#kitchen-gap-input');input.select();input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();$('#dlgActions .primary')?.click();}};}});
}
// Only drive a measured, still-valid reference. A saved free measurement
// has coordinates only and cannot supply an object identity.
function pickGapReference(){
 const ids=selIds(),owner=state,version=snap(),abort=new AbortController();
 const finish=()=>{abort.abort();syncModeHint();};
 const hint=$('#modehint');hint.textContent=tr('点选四向最近的墙、窗或家具 · Esc 取消','Pick a nearest wall, window or item · Esc cancels');hint.classList.add('show');
 const listener={capture:true,signal:abort.signal};
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish();}
 },listener);
 window.addEventListener('pointerdown',e=>{
  finish();if(!svg.contains(e.target)||e.button)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(owner!==state||version!==snap()||ids.join()!==selIds().join())return toast(tr('选择已变，请重新指定','Selection changed. Pick again.'));
  const data=e.target.closest('[data-wall],[data-win],[data-fid]')?.dataset;
  const matches=Object.entries(directionalMeasurements()).filter(([,m])=>{
   if(!data||!m)return false;
   const {kind,id}=m.entity||{};
   return kind==='furniture'?data.fid===id:kind==='wall'&&(
    data.wall==='w'+id||data.win!==undefined&&Number(data.win)+measurementScene().solidWallCount===id);
  });
  if(matches.length!==1)return toast(tr('无法唯一确定方向，请点选具体净距标注','No unique direction. Select a clearance label.'));
  const [dir]=matches[0];
  editDirectionalDistance(dir,e.target);
 },listener);
}
function editDirectionalDistance(direction,anchor=svg.querySelector(`#gSel [data-distance-edit="${direction}"]`)){
  if(ui.sel?.memberOf&&selIds().length===1&&FurnishDesign.expandGroups(state.furniture,selIds()).length>1)return toast(tr('请先按 Esc 返回整组，再调整四向净距','Select the whole group before adjusting clearances'));
  const items=selItems(),ids=items.map(f=>f.id),current=items.length&&directionalMeasurements(items)[direction];if(!current)return;
  const plan=FurnishProject.effectivePlan(PLAN,state),drawing=drawingRotation(),options={...clearanceOptions(items),visibleFurniture:ui.layers.furn};
  const refKey=m=>JSON.stringify([m?.entity.kind,m?.entity.id,m?.entity.boardKey,m?.entity.moduleKey,m?.a,m?.b]);
  const measured=refKey(current);
  try{FurnishDesign.placeSelectionAtDirectionalGap(plan,state,ids,direction,current.distance,options);}catch(e){toast(e.message);return;}
  const before=snap(),planId=PLAN.id,labels=measurementDirectionNames(items),target=measurementReferenceName(current);
  const candidate=value=>{
    if(PLAN.id!==planId||snap()!==before||refKey(directionalMeasurements()[direction])!==measured||selIds().join()!==ids.join()||drawingRotation()!==drawing||ui.layers.furn!==options.visibleFurniture)throw Error(tr('方案已变化，请关闭后重新选择距离','The design changed; close and select the distance again'));
    return FurnishDesign.placeSelectionAtDirectionalGap(plan,state,ids,direction,value,options);
  };
  function commitGap(moved){
    if(moved.some(next=>Math.hypot(next.cx-getF(next.id).cx,next.cy-getF(next.id).cy)>1e-7))mutate(()=>moved.forEach(next=>Object.assign(getF(next.id),{cx:next.cx,cy:next.cy,...(next.counterLink?{counterLink:next.counterLink}:{})})));
  }
  const name=items.length===1?nm(items[0].name):tr(`整组 ${items.length} 件`,`${items.length} selected items`),linkedSink=items.length===1&&items[0].counterLink&&FurnishProducts.definition(items[0])?.linkedSurfaceOffset;
  if(anchor?.getClientRects().length){
    document.getElementById('gap-popover')?.remove();
    const pop=document.createElement('div');pop.id='gap-popover';
    pop.innerHTML=`<b>${esc(name)} · ${esc(labels[direction])} → ${esc(target)}</b><label>mm<input type="number" id="directional-gap-input" min="0" max="20000" value="${Number(current.distance.toFixed(3))}"></label>`;
    document.body.append(pop);
    const r=anchor.getBoundingClientRect(),input=pop.querySelector('input');
    pop.style.left=Math.max(6,Math.min(innerWidth-pop.offsetWidth-6,r.left))+'px';
    pop.style.top=(r.bottom+140<innerHeight?r.bottom+6:Math.max(6,r.top-132))+'px';
    FurnishField.bind(input,{base:current.distance,candidate,commit:commitGap});
    input.addEventListener('blur',()=>pop.remove());input.focus();return;
  }
  const apply=()=>{try{
    commitGap(candidate(FurnishQuantity.parse($('#directional-gap-input').value,{base:current.distance,min:0,max:20000})));
    return true;
  }catch(e){$('#directional-gap-error').textContent=e.message;return false;}};
  openDialog({floating:true,title:options.fromCenter?tr('编辑灯心距离','Edit center distance'):tr('编辑四向净距','Edit directional clearance'),body:`<p><b>${esc(name)}</b> · ${labels[direction]} → ${esc(target)}</p><label>${options.fromCenter?tr('灯心距离 (mm)','Center distance (mm)'):tr('目标净距 (mm)','Target clearance (mm)')}<input id="directional-gap-input" type="number" min="0" max="20000" step="any" value="${Math.round(current.distance*1000)/1000}"></label><p class="muted">${options.fromCenter?tr('从灯心量起。移动后灯具需留在边界内，并避开实体。','Measured from the light center. Keep the fixture inside the boundary and clear of obstacles.'):linkedSink?tr('在关联模块及台面内调整水槽，保留关联并随橱柜移动、旋转和镜像。超出边界时不应用；保存的测量线保持原位置。','Repositions the sink within its linked module and worktop, retaining the link through cabinet movement, rotation and mirroring. Out-of-bounds edits are rejected; saved measurements stay fixed.'):tr('固定参考实体，所有选中成员沿此方向移动相同距离，保持相对位置。输入 0 可贴边；保存的测量线保持原位置。','Keeps the reference fixed and translates all selected items equally, preserving relative positions. Use 0 for contact. Saved measurements stay fixed.')}</p><p id="directional-gap-error" class="project-error" role="alert"></p>`,actions:[{label:tr('取消','Cancel')},{label:tr('应用距离','Apply distance'),cls:'primary',fn:apply}],onOpen:()=>{const input=$('#directional-gap-input');input.select();input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();$('#dlgActions .primary')?.click();}};}});
}
function saveDirectionalMeasurements(direction){
  const items=selItems();if(!items.length)return;
  const distances=directionalMeasurements(items),rows=(direction?[distances[direction]]:Object.values(distances)).filter(m=>m&&m.distance>=1).map(m=>({a:{...m.a},b:{...m.b}}));if(!rows.length)return;
  if(state.measures.length+rows.length>2000)return toast(tr('测量线最多 2000 条','Maximum 2000 measurements'));
  mutate(()=>state.measures.push(...rows));
  toast(tr('已保存固定端点测量线，移动物体后请重新测量','Fixed endpoints saved; remeasure after moving objects'));
}

/* ======================= 指针交互 ======================= */
let drag = null, pinch = null;
let cxEl, cyEl, hoverEl;
let hoverRoom = '';
const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const touches = new Map();                     // 当前按在平面图上的手指
const svgXY = (x, y) => { const r = svg.getBoundingClientRect(); return [x - r.left, y - r.top]; };
function pinchInfo(){
  const [a, b] = [...touches.values()];
  return {d:Math.max(1, Math.hypot(b.x-a.x, b.y-a.y)), c:svgXY((a.x+b.x)/2, (a.y+b.y)/2)};
}
// 结束当前拖动：移动过的家具记入撤销栈
let lpT = 0, spaceDown = false;
let canvasPointerFrame=0,canvasPointerEvent=null;
function flushCanvasPointer(cancel=false){
  if(canvasPointerFrame)cancelAnimationFrame(canvasPointerFrame);
  canvasPointerFrame=0;
  const event=canvasPointerEvent;canvasPointerEvent=null;
  if(event&&!cancel)processCanvasPointerMove(event);
}
// Lock the direction once the first digit is typed. Keep using endDrag so
// layer checks, history and cancellation remain identical to a pointer drag.
function typeTravel(e){
 if(!drag?.moved||drag.kind!=='move'||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.target.closest?.('input,textarea,select'))return;
 if(!drag.travel&&!/^[0-9.]$/.test(e.key))return;
 if(e.key==='Escape')return;
 if(e.key==='Enter'){
  e.preventDefault();e.stopImmediatePropagation();if(drag.travel.valid)endDrag(false);return;
 }
 if(!/^[0-9.cm+*/()-]$/.test(e.key)&&e.key!=='Backspace')return;
 e.preventDefault();e.stopImmediatePropagation();
 const f=getF(drag.id),[x,y]=drag.start[drag.id],dx=f.cx-x,dy=f.cy-y,length=Math.hypot(dx,dy);
 if(!drag.travel&&!length)return;
 const step=drag.travel??={x:dx/length,y:dy/length,raw:''};
 step.raw=e.key==='Backspace'?step.raw.slice(0,-1):(step.raw+e.key).slice(0,160);
 const hint=$('#modehint');hint.classList.add('show');
 try{
  const value=FurnishQuantity.parse(step.raw,{min:0,max:20000});
  const px=x+step.x*value,py=y+step.y*value;
  if(px<BOUNDS.x||px>BOUNDS.x+BOUNDS.w||py<BOUNDS.y||py>BOUNDS.y+BOUNDS.h)throw Error('超出画布');
  for(const id of drag.ids){
   const item=getF(id);item.cx=drag.start[id][0]+step.x*value;item.cy=drag.start[id][1]+step.y*value;
  }
  ui.guides=null;renderFurn();renderFurnitureMovement();step.valid=true;
  hint.textContent=step.raw+' → '+Number(value.toFixed(3))+' mm · Enter 确认 · Esc 取消';
 }catch(error){step.valid=false;hint.textContent=step.raw+' · '+error.message+' · Esc 取消';}
}
function endDrag(cancel){
  if(drag?.travel){cancel||=!drag.travel.valid;syncModeHint();}
  flushCanvasPointer(cancel);
  clearTimeout(lpT);
  const d = drag; drag = null; svg.classList.remove('panning');
  if(typeof queueFabPosition==='function')queueFabPosition();
  syncTuckedSeatPreview();
  if (!d) return;
  if (d.kind === 'measure'){
    if (cancel){ ui.mA = ui.mCur = null; renderMeasure(); return; }
    if (d.moved && ui.mA && ui.mCur && keepMeasurement(ui.mA,ui.mCur)){
      const a = ui.mA, b = ui.mCur; ui.mA = ui.mCur = null; mutate(() => state.measures.push({a, b}));
    }
    renderMeasure(); return;                   // 没拖动：保留起点，等第二次点击
  }
  if (d.kind === 'marq'){
    const m = ui.marq; ui.marq = null;
    if (cancel || !d.moved || !m){ if (!cancel && !d.add) select(null); else renderSel(); return; }
    const x0 = Math.min(m[0].x, m[1].x), x1 = Math.max(m[0].x, m[1].x), y0 = Math.min(m[0].y, m[1].y), y1 = Math.max(m[0].y, m[1].y);
    const hit = ui.layers.furn ? state.furniture.filter(f => { if(globalThis.FurnishElectricalUI?.active()&&!FurnishElectrical.panel(f))return false;const {hw, hh} = aabb(f); return f.cx+hw > x0 && f.cx-hw < x1 && f.cy+hh > y0 && f.cy-hh < y1; }).map(f => f.id) : [];
    selectIds(d.add ? [...d.base, ...hit] : hit);
    return;
  }
  if (d.kind === 'pan'){
    if(!cancel&&!d.moved&&d.addRoom){toggleRoom(d.addRoom);return;}
    if (!cancel && !d.moved && !d.quiet && ui.tool !== 'measure') select(d.room ? {kind:'room', id:d.room} : (d.keep ? ui.sel : null));
    return;
  }
  if(d.shiftTap&&!d.moved&&!cancel){toggleSel(d.shiftTap);return;}
  if (d.kind === 'locked') return;
  if (cancel && d.before){ state=JSON.parse(d.before); store.work[PLAN.id]=state; ui.guides=null; renderAll(); return; }
  if (d.kind === 'note'){ if (d.moved){ try{commit(d.before,true);}catch(error){toast(error.message);} renderAll(); } return; }
  if(d.kind==='kitchen-divider'&&!d.moved){ui.guides=null;editKitchenDivider(d.divider);return;}
  // Keep the target alive through click/dblclick when a handle was only tapped.
  if(!d.moved&&['size','assembly-size','kitchen-run','kitchen-extension'].includes(d.kind))return;
  if((['kitchen-run','kitchen-extension','kitchen-divider','assembly-size'].includes(d.kind)||d.kind==='size'&&(d.edge||d.resizeError))&&snap()===d.before){ui.guides=null;renderAll();if(d.resizeError)toast(d.resizeError);return;}
  if (d.moved){
    if (!['kitchen-run','kitchen-extension','kitchen-divider','assembly-size'].includes(d.kind)&&!d.edge&&!(d.kind==='size'&&(FurnishProducts.slidingResizeFrame(getF(d.id))||globalThis.FurnishCabinet?.supported(getF(d.id))))&&(!d.ids || d.ids.length === 1)){   // 整组变换保留相对位置；普通单件拖完继续推离墙体
      const f = getF(d.id);
      if (f){ const ox = f.cx, oy = f.cy; pushOut(f,d.kind==='move'?d.axis:undefined); if(d.travel&&Math.hypot(f.cx-ox,f.cy-oy)>.001){
        state=JSON.parse(d.before);store.work[PLAN.id]=state;ui.guides=null;renderAll();
        return toast(tr('指定的位移与墙体冲突，已取消','Travel conflicts with a wall. Move cancelled.'));
      }
      if (Math.hypot(f.cx-ox, f.cy-oy) > 60) toast(tr('已自动避开墙体', 'Moved off the wall automatically')); }
    }
    if(d.kind==='move'&&d.ids.length===1){const f=getF(d.id);if(f&&!f.obj&&FurnishProducts.definition(f)?.ceilingPanel){try{Object.assign(f,FurnishCeiling.fitCeilingPanel(FurnishProject.effectivePlan(PLAN,state),f,state.furniture));}catch(error){toast(error.message);}}}
    try{commit(d.before,true,{sceneFirst:true,furnitureEdit:true});}catch(error){toast(error.message);return;}
    renderAll({sceneFirst:true});
    if(['size','kitchen-run','kitchen-extension','kitchen-divider','assembly-size'].includes(d.kind)&&d.resizeError)toast(d.resizeError);
  }
}
// 触屏长按：弹出与右键相同的操作菜单
function startLongPress(e){
  clearTimeout(lpT);
  const x = e.clientX, y = e.clientY, target = e.target;
  lpT = setTimeout(() => { if (drag && !drag.moved && !pinch){ drag = null; navigator.vibrate?.(12); openCtx(x, y, target); } }, 550);
}

function processCanvasPointerMove(e){
  if(drag?.travel)return;
  if (touches.has(e.pointerId)) touches.set(e.pointerId, {x:e.clientX, y:e.clientY});
  if (pinch){
    if (touches.size < 2) return;
    const {d, c} = pinchInfo(), ns = Math.max(.012, Math.min(2, pinch.s * d / pinch.d));
    view.s = ns; view.x0 = pinch.px - c[0]/ns; view.y0 = pinch.py - c[1]/ns; queueView();
    return;
  }
  if(drag?.kind==='move')drag.pointer={clientX:e.clientX,clientY:e.clientY,pointerId:e.pointerId,shiftKey:e.shiftKey,altKey:e.altKey};
  const p = toMM(e);
  ui.ptr = p;
  setText(cxEl, Math.round(p.x) + ' mm'); setText(cyEl, Math.round(p.y) + ' mm');
  if (!drag){
    const room = e.target.closest?.('[data-room]')?.dataset.room || '';
    if (room !== hoverRoom){
      hoverRoom = room;
      hoverEl.innerHTML = room ? `<b>${esc(nm(state.rooms[room].name))}</b> ${roomAreaText(canvasEffectivePlan(),room)}` : '';
    }
    if (ui.tool === 'measure'){ const q=snapPoint(p,e.shiftKey);if(ui.mA)ui.mCur=q;renderMeasure(); }
    return;
  }
  const far = Math.hypot(e.clientX-drag.sx, e.clientY-drag.sy) >= TAP;
  if (far) clearTimeout(lpT);
  if (drag.kind === 'measure'){
    if (far) drag.moved = true;
    ui.mCur = snapPoint(p, e.shiftKey); renderMeasure(); return;
  }
  if (drag.kind === 'pan'){
    if (!drag.moved && !far) return;
    drag.moved = true; svg.classList.add('panning');
    view.x0 = drag.x0 - (e.clientX-drag.sx)/view.s; view.y0 = drag.y0 - (e.clientY-drag.sy)/view.s; queueView(); return;
  }
  if (drag.kind === 'marq'){
    if (!drag.moved && !far) return;
    drag.moved = true; ui.marq = [drag.a, p]; renderSel(); return;
  }
  if (drag.kind === 'note'){
    if (!drag.moved && !far) return;
    const n = getNote(drag.id); if (!n) return;
    drag.moved = true; n.x = Math.round((p.x - drag.ox)/ui.grid)*ui.grid; n.y = Math.round((p.y - drag.oy)/ui.grid)*ui.grid;
    renderNotes(); renderSel(); return;
  }
  if (drag.kind === 'locked'){
    if(far)delete drag.shiftTap;
    if (far && !drag.warned){ drag.warned = true; toast(tr('已锁定的家具不能移动（L 或面板中解锁）', 'Locked items cannot be moved (press L or unlock in the panel)')); }
    return;
  }
  const f = getF(drag.id); if (!f) return;
  if (!drag.moved && !far) return;             // 轻点家具不应让它抖动一下
  drag.moved = true;
  if (drag.kind === 'move'){
    const start=drag.start[f.id],anchor={x:start[0],y:start[1]},x=p.x-drag.ox,y=p.y-drag.oy;
    if(!e.shiftKey)delete drag.axis;
    else if(!drag.axis)drag.axis=Math.abs(x-anchor.x)>=Math.abs(y-anchor.y)?'x':'y';
    // 以按住的那件为基准吸附，整组按同一位移移动；限制在画布范围内，防止拖丢
    const previousGuides=JSON.stringify(ui.guides);
    const initial=drag.panelRotation===undefined||f.rot===drag.panelRotation?f:{...f,rot:drag.panelRotation};
    const mount=drag.panelRotation!==undefined&&ui.layers.wallSnap&&!e.altKey&&!drag.axis?snapCanvasPanel(initial,x,y):null;
    const b = BOUNDS;
    const [sx, sy] = mount?[mount.cx,mount.cy]:snapMove(initial,x,y,new Set(drag.ids),e.altKey,drag.axis,anchor);
    if(mount)ui.guides=[];
    const rotation=mount?.rot??initial.rot;
    const dx = drag.axis==='y'?0:Math.max(b.x, Math.min(b.x + b.w, sx)) - start[0], dy = drag.axis==='x'?0:Math.max(b.y, Math.min(b.y + b.h, sy)) - start[1];
    // Snapping can hold many pointer events at the exact same pose. Only
    // redraw when the pose or guides change; release still commits once.
    if(f.rot===rotation&&drag.ids.every(id=>{const g=getF(id);return !g||g.cx===drag.start[id][0]+dx&&g.cy===drag.start[id][1]+dy;})&&previousGuides===JSON.stringify(ui.guides))return;
    // 拖动中只更新被拖家具的位姿，不重建全部家具
    f.rot=rotation;
    drag.ids.forEach(id => { const g = getF(id); if (!g) return;
      g.cx = drag.start[id][0] + dx; g.cy = drag.start[id][1] + dy;
      document.querySelector(`#gFurn [data-fid="${id}"]`)?.setAttribute('transform', furnT(g)); });
    renderFurnitureMovement(); return;
  }
  if (drag.kind === 'rot'){
    if(drag.ids){
      const raw=Math.atan2(p.y-drag.cy,p.x-drag.cx)*180/Math.PI-drag.pointerAngle;
      const angle=e.shiftKey?raw:Math.round(raw/15)*15,a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);drag.angle=angle;
      for(const id of drag.ids){const item=getF(id),o=drag.start[id],dx=o.cx-drag.cx,dy=o.cy-drag.cy;if(!item)continue;item.cx=drag.cx+dx*c-dy*s;item.cy=drag.cy+dx*s+dy*c;item.rot=norm(o.rot+angle);}
      renderFurn();
    }else{
      let a = Math.atan2(p.y-f.cy, p.x-f.cx)*180/Math.PI + 90;
      f.rot = norm(e.shiftKey ? a : Math.round(a/15)*15);
    }
  } else if(drag.kind==='kitchen-divider'){
    try{const result=FurnishSnapping.resizeKitchenDivider(drag.original,drag.divider,p,{start:drag.startPoint,grid:ui.grid,scale:view.s,wallSnap:ui.layers.wallSnap,guides:!!ui.layers.guides,rects:ui.layers.wallSnap?snapRects():[],furniture:state.furniture});Object.assign(f,result.furniture);ui.guides=result.guides;delete drag.resizeError;}catch(e){drag.resizeError=e.message;ui.guides=null;return;}
    renderFurn();
  } else if(drag.kind==='kitchen-extension'){
    try{const result=FurnishSnapping.resizeKitchenExtension(drag.original,drag.run,drag.field,p,{start:drag.startPoint,grid:ui.grid,scale:view.s,wallSnap:ui.layers.wallSnap,guides:!!ui.layers.guides,rects:ui.layers.wallSnap?snapRects():[],furniture:state.furniture});Object.assign(f,result.furniture);ui.guides=result.guides;delete drag.resizeError;}catch(e){drag.resizeError=e.message;ui.guides=null;return;}
    renderFurn();
  } else if(drag.kind==='kitchen-run'){
    try{
      const result=FurnishSnapping.resizeKitchenRun(drag.original,drag.run,p,{start:drag.startPoint,grid:ui.grid,scale:view.s,wallSnap:ui.layers.wallSnap,guides:!!ui.layers.guides,rects:ui.layers.wallSnap?snapRects():[],furniture:state.furniture});
      Object.assign(f,result.furniture);ui.guides=result.guides;delete drag.resizeError;
    }catch(e){drag.resizeError=e.message;ui.guides=null;return;}
    renderFurn();
  } else if (drag.kind === 'assembly-size'){
    try{const result=FurnishSnapping.resizeAssemblyCabinet(drag.original,drag.assemblyModule,drag.assemblyEdge,p,{start:drag.startPoint,grid:ui.grid,scale:view.s,wallSnap:ui.layers.wallSnap,guides:!!ui.layers.guides,rects:ui.layers.wallSnap?snapRects():[],furniture:state.furniture});Object.assign(f,result.furniture);ui.guides=result.guides;delete drag.resizeError;}catch(e){drag.resizeError=e.message;ui.guides=null;return;}
    renderFurn();syncFurnOrder();renderSel();return;
  } else if (drag.kind === 'size'){
    if(drag.edge){
      try{const result=FurnishSnapping.resizeKitchenOuter(drag.original,drag.edge,p,{start:drag.startPoint,grid:ui.grid,scale:view.s,wallSnap:ui.layers.wallSnap,guides:!!ui.layers.guides,rects:ui.layers.wallSnap?snapRects():[],furniture:state.furniture});Object.assign(f,result.furniture);ui.guides=result.guides;delete drag.resizeError;}catch(e){drag.resizeError=e.message;ui.guides=null;return;}
      renderFurn();syncFurnOrder();renderSel();return;
    }
    // Use pointer travel from the grab position, excluding the handle's padding.
    const o=drag.original,basis=FurnishProducts.slidingResizeFrame(o)?.proxy||o,a=basis.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const dx=p.x-drag.startPoint.x,dy=p.y-drag.startPoint.y;
    const dw=drag.axis==='d'?0:dx*c+dy*s,dd=drag.axis==='w'?0:-dx*s+dy*c;
    const sideX=drag.sideX||1,sideY=drag.sideY||1,corner={x:basis.cx+sideX*basis.w/2*c-sideY*basis.d/2*s+dw*c-dd*s,y:basis.cy+sideX*basis.w/2*s+sideY*basis.d/2*c+dw*s+dd*c};
    const result=FurnishSnapping.resize(o,corner,{axis:drag.axis,sideX,sideY,scale:view.s,wallSnap:ui.layers.wallSnap,rects:ui.layers.wallSnap?snapRects():[],guides:!!ui.layers.guides,furniture:ui.layers.furn?state.furniture:[]});
    try{const next=FurnishDesign.resizeFurniture(drag.original,{w:result.furniture.w,d:result.furniture.d},'center');Object.assign(f,next,{cx:result.furniture.cx,cy:result.furniture.cy});ui.guides=result.guides;delete drag.resizeError;}catch(e){drag.resizeError=e.message;ui.guides=null;return;}
    renderFurn();                              // 尺寸变了，图例需要重画
  }
  document.querySelector(`#gFurn [data-fid="${f.id}"]`)?.setAttribute('transform', furnT(f));
  syncFurnOrder();
  renderSel();
}

function initializeCanvasInteractions(){
document.addEventListener('keydown',typeTravel,true);
  stageEl=$('#stage');cxEl=$('#cx');cyEl=$('#cy');hoverEl=$('#hover');
svg.addEventListener('keydown',e=>{const target=e.target.closest('[data-kitchen-gap],[data-distance-edit],[data-kitchen-divider],[data-kitchen-divider-width]');if(ui.tool==='select'&&target&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();if(target.dataset.kitchenDividerWidth)editKitchenDivider(target.dataset.kitchenDividerKey,target.dataset.kitchenDividerWidth);else if(target.dataset.kitchenDivider)editKitchenDivider(target.dataset.kitchenDivider);else if(target.dataset.kitchenGap)editKitchenGap(target.dataset.kitchenGap);else editDirectionalDistance(target.dataset.distanceEdit);}});
// Use painted SVG hits so hidden hobs and empty corners cannot steal a click.
function planFurnitureHit(target,e){
  const id=target?.closest('[data-fid]')?.dataset.fid,top=id&&getF(id);
  if(!top||ui.tool!=='select'||!(top.type==='counter'||FurnishKitchen.isWall(top)||FurnishProducts.hoodInstallation(top)))return id;
  for(const node of document.elementsFromPoint(e.clientX,e.clientY)){
    const hit=node.closest('#gFurn > [data-fid]')?.dataset.fid,f=hit&&getF(hit);
    if(f&&!f.obj&&FurnishProducts.definition(f)?.hobCutout)return hit;
  }
  return id;
}
svg.addEventListener('pointerdown', e => {
  if (e.button === 2) return;
  const edge=e.target.closest('[data-box-edge]');
  if(edge&&ui.tool==='select'&&e.button===0&&!spaceDown&&!drag&&!pinch&&ui.planMode!=='lighting'){
    e.preventDefault();closeCtx();startClearanceGesture(edge,e);return;
  }
  closeCtx(); closeDrawers(); document.querySelectorAll('details.menu').forEach(m => m.open = false);
  if (e.pointerType !== 'mouse'){
    touches.set(e.pointerId, {x:e.clientX, y:e.clientY});
    svg.setPointerCapture(e.pointerId);
    if (touches.size >= 2){                    // 第二根手指落下：取消单指操作，进入双指缩放 / 平移
      clearTimeout(lpT);
      flushCanvasPointer(); // Decide commit/cancel using the latest single-touch move.
      endDrag(drag?.kind === 'measure' || drag?.kind === 'pan' || drag?.kind === 'marq' || drag?.kind==='kitchen-divider'&&!drag.moved);
      const {d, c} = pinchInfo();
      pinch = {d, c, s:view.s, px:view.x0 + c[0]/view.s, py:view.y0 + c[1]/view.s};
      return;
    }
  }
  if (pinch) return;
  if(globalThis.FurnishElectricalUI?.pointer(e))return;
  const p = toMM(e), t = e.target, base = {sx:e.clientX, sy:e.clientY, moved:false};
  // 中键或按住空格：任何工具下都直接平移画面
  if (e.button === 1 || spaceDown || ui.tool==='pan' || ui.planMode==='lighting'){ e.preventDefault(); drag = {kind:'pan', ...base, x0:view.x0, y0:view.y0, quiet:true}; svg.setPointerCapture(e.pointerId); return; }
  const dividerWidth=t.closest('[data-kitchen-divider-width]');if(dividerWidth&&ui.tool==='select'&&e.button===0){e.preventDefault();editKitchenDivider(dividerWidth.dataset.kitchenDividerKey,dividerWidth.dataset.kitchenDividerWidth);return;}
  const kitchenGap=t.closest('[data-kitchen-gap]');if(kitchenGap&&ui.tool==='select'&&e.button===0){e.preventDefault();editKitchenGap(kitchenGap.dataset.kitchenGap);return;}
  const distanceEdit=t.closest('[data-distance-edit]');
  if(distanceEdit&&ui.tool==='select'&&e.button===0){e.preventDefault();editDirectionalDistance(distanceEdit.dataset.distanceEdit);return;}
  if (ui.tool === 'measure'){
    const q = snapPoint(p, e.shiftKey);
    if (!ui.mA){ ui.measureStartEdge=ui.mSnap?.edge; ui.mA = q; ui.mCur = q; drag = {kind:'measure', ...base}; svg.setPointerCapture(e.pointerId); }
    else { const a = ui.mA; ui.mA = null; ui.mCur = null; if (keepMeasurement(a,q)) mutate(() => state.measures.push({a, b:q})); }
    renderMeasure(); return;
  }
  if (ui.tool === 'note'){                     // 标注工具：点已有标注编辑，点空白处新建
    const ne = t.closest('[data-note]');
    if (ne){ select({kind:'note', id:ne.dataset.note}); openNoteEditor(getNote(ne.dataset.note)); }
    else openNoteEditor(null, p);
    return;
  }
  const h = t.closest('[data-handle]'), fEl = ui.layers.furn && t.closest('[data-fid]'), picking = ui.tool === 'select' || ui.tool === 'marquee';
  const nEl = ui.layers.notes && t.closest('[data-note]'),mEl=t.closest('[data-measure]');
  if (picking && mEl){select({kind:'measure',id:Number(mEl.dataset.measure)});return;}
  if(h?.dataset.handle==='rot'&&selIds().length>1){
    const items=selItems(),[x0,y0,x1,y1]=groupBox(items),cx=(x0+x1)/2,cy=(y0+y1)/2;
    drag={kind:items.some(furnitureLocked)?'locked':'rot',ids:items.map(f=>f.id),id:items[0].id,cx,cy,radius:(y1-y0)/2+(COARSE?40:26)/view.s,pointerAngle:Math.atan2(p.y-cy,p.x-cx)*180/Math.PI,start:Object.fromEntries(items.map(f=>[f.id,{cx:f.cx,cy:f.cy,rot:f.rot}])),...base,before:snap()};
  } else if (h && selIds().length === 1){
    if(h.dataset.handle==='kitchen-divider')h.focus?.({preventScroll:true});
    const f=getF(selIds()[0]);
    drag = {kind:furnitureLocked(f)?'locked':h.dataset.handle, axis:h.dataset.axis||'both', sideX:Number(h.dataset.resizeX)||1,sideY:Number(h.dataset.resizeY)||1, edge:h.dataset.kitchenEdge, assemblyModule:h.dataset.assemblyModule,assemblyEdge:h.dataset.assemblyEdge,run:Number(h.dataset.kitchenRun), field:h.dataset.kitchenExtension, divider:h.dataset.kitchenDivider, startPoint:{x:p.x,y:p.y}, id:f.id, original:{...f}, ...base, before:snap()};
  } else if (picking && nEl){
    const n = getNote(nEl.dataset.note); select({kind:'note', id:n.id});
    drag = {kind:'note', id:n.id, ...base, ox:p.x-n.x, oy:p.y-n.y, before:snap()};
  } else if (picking && fEl){
    const id = planFurnitureHit(t,e);
    if (e.metaKey || e.ctrlKey || e.shiftKey&&!selIds().includes(id)){ toggleSel(id); return; }
    if (!selIds().includes(id)) selectCanvasFurniture(id); else if (ui.sel.id !== id) selectIds(selIds(), id);
    const items = selItems(), f = getF(id);
    drag = items.some(g => furnitureLocked(g)) ? {kind:'locked', ...base}
      : {kind:'move', id, ids:items.map(g => g.id), start:Object.fromEntries(items.map(g => [g.id, [g.cx, g.cy]])), ...base, ox:p.x-f.cx, oy:p.y-f.cy, before:snap()};
    if(drag.kind==='move'&&items.length===1&&globalThis.FurnishElectricalUI?.active()&&FurnishElectrical.panel(f))drag.panelRotation=f.rot;
    if(e.shiftKey)drag.shiftTap=id; // Shift-click still toggles; a drag locks an axis.
    if (e.pointerType !== 'mouse') startLongPress(e);
  } else if (ui.tool === 'select' && t.closest('[data-door],[data-slide],[data-win]')){
    const de = t.closest('[data-door]'), se = t.closest('[data-slide]'), we = t.closest('[data-win]');
    select(de ? {kind:'door', id:+de.dataset.door} : se ? {kind:'slide', id:+se.dataset.slide} : {kind:'win', id:+we.dataset.win});
    drag = {kind:'pan', ...base, x0:view.x0, y0:view.y0, keep:true};   // 选中后仍可直接拖动画布
  } else if (ui.tool === 'select' && t.closest('[data-wall]')){
    const id=t.closest('[data-wall]').dataset.wall,ref=PLAN.wallRefs?.[Number(id.slice(1))];const wallIds=ref?(e.shiftKey&&ui.sel?.kind==='wall'?[...new Set([...(ui.sel.wallIds||[]),ref])]:[ref]):[];select({kind:'wall',id,wallIds}); return;
  } else if(ui.tool==='select'&&e.shiftKey&&t.closest('[data-room]')){
    drag={kind:'pan',...base,x0:view.x0,y0:view.y0,addRoom:t.closest('[data-room]').dataset.room};
  } else if (ui.tool === 'marquee' || (ui.tool === 'select' && e.shiftKey && e.pointerType === 'mouse')){
    drag = {kind:'marq', ...base, a:p, add:e.shiftKey, base:selIds()};
  } else {
    const room = t.closest('[data-room]');
    drag = {kind:'pan', ...base, x0:view.x0, y0:view.y0, room:room && room.dataset.room};
    if (e.pointerType !== 'mouse') startLongPress(e);
  }
  svg.setPointerCapture(e.pointerId);
});

svg.addEventListener('pointermove', e => {
  if(drag&&['move','rot','size','kitchen-run','kitchen-extension','kitchen-divider','note'].includes(drag.kind)&&!pinch){
    canvasPointerEvent=e;
    if(!canvasPointerFrame)canvasPointerFrame=requestAnimationFrame(()=>flushCanvasPointer());
    return;
  }
  processCanvasPointerMove(e);
});
function onPointerEnd(e){
  touches.delete(e.pointerId);
  if (pinch){ if (touches.size < 2) pinch = null; return; }   // 双指结束后，剩下的手指不再触发操作
  // A release can carry a newer position than the last pointermove.
  if(e.type==='pointerup'&&drag?.kind==='measure')processCanvasPointerMove(e);
  if(e.type==='pointerup'&&drag?.kind==='move'&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)){
    const last=drag.pointer;
    flushCanvasPointer(true);
    if(!last||e.clientX!==last.clientX||e.clientY!==last.clientY||e.shiftKey!==last.shiftKey||e.altKey!==last.altKey)processCanvasPointerMove(e);
  }
  endDrag(e.type === 'pointercancel');
}
svg.addEventListener('pointerup', onPointerEnd);
svg.addEventListener('pointercancel', onPointerEnd);
svg.addEventListener('pointerleave', () => { if (!drag) ui.ptr = null; });
// Recompute at the last raw pointer position when a movement modifier changes.
for(const type of ['keydown','keyup'])document.addEventListener(type,e=>{
  if(!['Alt','Shift'].includes(e.key)||drag?.kind!=='move'||pinch)return;
  const pointer=canvasPointerEvent||drag.pointer;if(!pointer)return;
  e.preventDefault();
  const at={clientX:pointer.clientX,clientY:pointer.clientY,pointerId:pointer.pointerId,shiftKey:e.key==='Shift'?type==='keydown':e.shiftKey,altKey:e.key==='Alt'?type==='keydown':e.altKey,target:svg};
  flushCanvasPointer(true);processCanvasPointerMove(at);
});
// 阻止 iPad Safari 把双指手势当成整页缩放
['gesturestart','gesturechange','gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault()));

svg.addEventListener('wheel', e => {
  e.preventDefault();
  if(drag||pinch)return;
  const action=FurnishNavigation.wheel(e);
  if(action.kind==='pan'){view.x0+=action.x/view.s;view.y0+=action.y/view.s;queueView();return;}
  const r = svg.getBoundingClientRect();
  zoomAt(view.s*action.factor, e.clientX-r.left, e.clientY-r.top);
}, {passive:false});
svg.addEventListener('dblclick', e => {
  const ne = e.target.closest('[data-note]');
  if (ui.tool === 'select' && ne) openNoteEditor(getNote(ne.dataset.note));
  else if (ui.tool === 'select'){
    // Pointer capture sends the double-click to the SVG root.
    const target=e.target===svg?document.elementFromPoint(e.clientX,e.clientY):e.target;
    // The first click may put a resize handle under the second click.
    const handle=target?.closest('[data-handle]');
    const selected=handle&&selIds().length===1&&getF(ui.sel.id);
    const id=selected&&furnitureUsesDetailedDesign(selected)?selected.id:planFurnitureHit(target,e);
    if(FurnishElectricalUI.active()||$('.app').classList.contains('canvas-inspector'))return;
    if(id){
      if(enterFurnitureGroup(id))return;
      if(furnitureUsesDetailedDesign(getF(id))){
        if(selIds().length===1&&ui.sel.id===id)$('#fab [data-fab-edit="size"]')?.click();
        return;
      }
      if(selIds().length!==1||ui.sel.id!==id)return;
      drawer('panel',true);
      const field=$('#fX');
      field?.scrollIntoView({block:'nearest'});
      if(furnitureLocked(getF(id)))toast(tr('已锁定，请先解锁再调整位置','Locked. Unlock to move.'));
      else field?.focus({preventScroll:true});
      return;
    }
    const room=target?.closest('[data-room]')?.dataset.room;
    if(room&&ui.sel?.kind==='room'&&ui.sel.id===room&&selectedRooms().length===1&&ROOMS.some(r=>r.id===room&&r.counted!==false)){
      FurnishTileWorkspace.open({kind:'floor',roomId:room});
    }
  }
});
svg.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (ui.tool === 'measure'){ ui.mA = null; renderMeasure(); return; }
  if (drag?.moved) return;
  openCtx(e.clientX, e.clientY, e.target);
});
}
