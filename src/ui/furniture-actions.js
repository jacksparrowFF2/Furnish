/* Classic script: editor actions share live state, history and render helpers
 * with app.js. Declarations only; load before app.js initialization. */
/* ======================= 选择（支持多选） ======================= */
// ui.sel = {kind:'furn', id:主选中, ids:[全部选中]}；单选时 ids 可省略
const selIds = () => ui.sel?.kind === 'furn' ? (ui.sel.ids || [ui.sel.id]) : [];
const selItems = () => selIds().map(getF).filter(Boolean);
const selectedRooms = () => ui.sel?.kind==='room'?ROOMS.filter(r=>(ui.sel.roomIds||[ui.sel.id]).includes(r.id)):[];
function toggleRoom(id){const ids=selectedRooms().map(r=>r.id),next=ids.includes(id)?ids.filter(v=>v!==id):[...ids,id];select(next.length?{kind:'room',id:next[next.length-1],roomIds:next}:null);}
// Only an explicit member selection may bypass group expansion. Arrays stay atomic.
function furnitureSelectionIds(sel){
  const ids=sel.ids||[sel.id], f=ids.length===1&&getF(sel.id);
  if(sel.memberOf&&f?.groupId===sel.memberOf&&!f.inventoryArray&&ids[0]===f.id)return ids;
  return FurnishDesign.expandGroups(state.furniture,ids);
}
function editingGroupMembers(){
  const group=ui.sel?.memberOf;
  if(!group||selIds().length!==1||getF(ui.sel.id)?.groupId!==group||globalThis.FurnishElectricalUI?.active())return null;
  const members=new Set(state.furniture.filter(f=>f.groupId===group).map(f=>f.id));
  return members.size>1?members:null;
}
function selectCanvasFurniture(id){
  if(ui.sel?.memberOf&&ui.sel.memberOf===getF(id)?.groupId)selectFurnitureMember(id);
  else selectIds([id]);
}
function enterFurnitureGroup(id){
  if(!getF(id)?.groupId||globalThis.FurnishElectricalUI?.active())return false;
  selectFurnitureMember(id);
  if(ui.sel?.memberOf){
    openSelectionProperties();
    toast(tr('组内编辑 · 单击切换成员，Esc 返回整组','Editing group · Click a member or press Esc to select the group'));
  }else toast(tr('联动阵列请在整组中调整','Edit linked arrays as a unit'));
  return true;
}
function selectFurnitureMember(id){
  const f=getF(id);
  if(f?.groupId&&!f.inventoryArray&&!globalThis.FurnishElectricalUI?.active())
    select({kind:'furn',id,memberOf:f.groupId});
  else selectIds([id]);
}
function select(sel){
  if(globalThis.FurnishElectricalUI?.active())sel=FurnishElectricalUI.selection(sel);
  else if(sel?.kind==='furn')sel={...sel,ids:furnitureSelectionIds(sel)};
  if(JSON.stringify([sel?.kind,sel?.ids||sel?.id])!==JSON.stringify([ui.sel?.kind,ui.sel?.ids||ui.sel?.id]))ui.sceneMove=false;
  ui.panelScope='object';
  ui.sel=sel;
  closeCtx();
  const sceneFirst=is3D();
  withCanvasPlan(()=>{
    renderSel({drawPlan:!sceneFirst});
    if(!sceneFirst)renderMeasure();
    renderPanel({sceneFirst});
    if(!sceneFirst){
      if(globalThis.FurnishDrawing)refreshFurnitureLabels();
      refreshHobOpenings();
    }
  });
  updateHeader();
  globalThis.FurnishCurrentFurniture?.selectionChanged();
  globalThis.FurnishCatalog?.selectionChanged();
}
function selectIds(ids, primary){
  ids = [...new Set(ids)].filter(id => getF(id));
  select(ids.length ? {kind:'furn', id:ids.includes(primary) ? primary : ids[ids.length-1], ids} : null);
}
function toggleSel(id){ const ids = selIds(),members=new Set(FurnishDesign.expandGroups(state.furniture,[id])); selectIds(ids.includes(id) ? ids.filter(x => !members.has(x)) : [...ids, ...members]); }
function newFurnitureGroupId(){
 let id;do{id=uid();}while(state.furniture.some(f=>f.groupId===id));
 return id;
}
function groupSel(){
 if(globalThis.FurnishElectricalUI?.active())return toast('请在家具布局视图中更改分组');
 if(selItems().some(furnitureLocked))return toast(tr('请先解锁家具及所在图层','Unlock the items and their layers first'));
 const ids=selIds();if(ids.length<2)return toast(tr('请先选择至少 2 件家具','Select at least 2 items first'));
 const groupId=newFurnitureGroupId();
 mutate(()=>state.furniture=FurnishDesign.groupFurniture(state.furniture,ids,groupId));selectIds(ids,ui.sel?.id);
 toast(tr('已打组，单击选整组，双击编辑成员','Grouped. Click to select the group, double-click to edit a member.'));
}
function ungroupSel(){if(globalThis.FurnishElectricalUI?.active())return toast('请在家具布局视图中更改分组');if(selItems().some(furnitureLocked))return toast(tr('请先解锁家具及所在图层','Unlock the items and their layers first'));const ids=selIds();if(!selItems().some(f=>f.groupId))return;mutate(()=>state.furniture=FurnishDesign.ungroupFurniture(state.furniture,ids));selectIds(ids,ui.sel?.id);toast(tr('已解组','Ungrouped'));}
function selectAll(){ selectIds(state.furniture.map(f => f.id)); }
// 锁定的家具不参与移动 / 旋转 / 删除等操作
function movable(items){
  const blocked=new Set(items.filter(f=>furnitureLocked(f)&&f.groupId).map(f=>f.groupId));
  const n = items.filter(f => furnitureLocked(f)||blocked.has(f.groupId)).length;
  if (n) toast(tr(`${n} 件家具已锁定，未作修改（L 解锁）`, `${n} locked item(s) left unchanged (L to unlock)`));
  return items.filter(f => !furnitureLocked(f)&&!blocked.has(f.groupId));
}

/* ======================= 编辑操作 ======================= */
function rotateSel(d){
  const items = movable(selItems()); if (!items.length) return;
  mutate(() => {
    const pivot=items.length===1?[items[0].cx,items[0].cy]:undefined;
    FurnishDesign.transformFurniture(items,{angle:d,pivot,roundPosition:items.length>1}).forEach((next,i)=>Object.assign(items[i],next));
  });
}
function deleteSel(){
  if(ui.sel?.kind==='measure'){
    const index=ui.sel.id;if(!state.measures[index])return;ui.sel=null;mutate(()=>state.measures.splice(index,1));
    toast(tr('已删除测量线','Measurement deleted'),{label:tr('撤销','Undo'),fn:undo});return;
  }
  if (ui.sel?.kind === 'note') return deleteNote(ui.sel.id);
  const all = selItems(); if (!all.length) return;
  const items = movable(all); if (!items.length) return;
  const ids = new Set(items.map(f => f.id));
  ui.sel = null; mutate(() => {state.furniture=state.furniture.filter(f=>!ids.has(f.id));if(state.objectLayers)for(const id of ids)delete state.objectLayers.assignments['furniture:'+id];});
  toast(items.length === 1 ? tr(`已删除「${nm(items[0].name)}」`, `Deleted "${nm(items[0].name)}"`) : tr(`已删除 ${items.length} 件家具`, `Deleted ${items.length} items`),
    {label:tr('撤销', 'Undo'), fn:undo});
}
function flipSel(){ const items = movable(selItems()); if (items.length) mutate(() => items.forEach(f => { if (f.flip) delete f.flip; else f.flip = true; })); }
function lockSel(){
 if(selItems().some(f=>FurnishLayers.locked(state,'furniture:'+f.id)))return toast(tr('请先在图层管理中解锁所在图层','Unlock the layer in Layer manager first'));
  const items = selItems(); if (!items.length) return;
  const lock = !items.every(f => f.locked);
  mutate(() => items.forEach(f => { if (lock) f.locked = true; else delete f.locked; }));
  toast(lock ? tr('已锁定：不会被误拖动或删除', 'Locked: protected from moves and deletes') : tr('已解锁', 'Unlocked'));
}
function orderSel(top){
 if(selItems().some(furnitureLocked))return toast(tr('请先解锁家具及所在图层','Unlock the items and their layers first'));
  const ids = new Set(selIds()); if (!ids.size) return;
  mutate(() => { const a = state.furniture.filter(f => ids.has(f.id)), b = state.furniture.filter(f => !ids.has(f.id)); state.furniture = top ? [...b, ...a] : [...a, ...b]; });
}
// 恢复库中默认尺寸与颜色（自定义家具按「我的家具」中的定义）
function resetItemSel(){
  const items=movable(selItems());if(!items.length)return;
  let values;try{values=items.map(f=>{if([2,3].includes(f.cabinet?.version)){const source=FurnishDesign.catalogSource(f,store.custom||[]);if(source?.cabinet?.version!==f.cabinet.version)return null;const value=FurnishDesign.resizeAnchorPosition(f,{...f,w:source.w,d:source.d,h:source.h,color:source.color,cabinet:structuredClone(source.cabinet)});FurnishCabinet.validate(value);return {f,value};}const it=libItem(f);return it?{f,value:{...FurnishDesign.resizeFurniture({...f,cabinet:undefined},{w:it[2],d:it[3],...(FurnishCabinet.supported(f)?{h:it[6]||FurnishCabinet.height({...f,h:undefined})}:it[6]!==undefined?{h:it[6]}:{})}),color:it[4],...(FurnishCabinet.supported(f)?{cabinet:it[9]?FurnishCabinet.preset(it[9]).cabinet:FurnishCabinet.config({...f,cabinet:undefined,w:it[2],d:it[3],h:it[6]})}:{}),...(FurnishProducts.supports(f,'curtainStyle')?{curtainStyle:it[8]||'double'}:{})}}:null;}).filter(Boolean);}catch(e){return toast(e.message);}
  if(!values.length)return toast(tr('找不到明确的原始规格，请在家具资料中手动编辑。','Original specifications unavailable; edit the product manually.'));
  mutate(()=>values.forEach(({f,value})=>{Object.assign(f,value);if(f.cabinet?.version!==2){const spec=FurnishKitchen.catalogSpec(libItem(f));if(Object.hasOwn(spec,'flip'))f.flip=spec.flip;else delete f.flip;}delete f.price;}));
  toast(tr('已恢复默认尺寸、颜色与参考价格'+(values.length<items.length?'；来源不明确的家具已跳过。':''),'Default specifications restored; unresolved sources skipped.'));
}
// 对齐 / 分布 / 等尺寸（多选）：以外包盒为准，锁定的家具作为参照不动
function alignSel(mode){
  if(selItems().some(f=>f.groupId))return toast(tr('请先解组再对齐，避免改变组内相对位置','Ungroup before aligning members'));
  const all = selItems(); if (all.length < 2) return toast(tr('请先选择至少 2 件家具', 'Select at least 2 items first'));
  const items = movable(all), [x0,y0,x1,y1] = groupBox(all);
  mutate(() => items.forEach(f => { const {hw, hh} = aabb(f);
    if (mode === 'l') f.cx = x0 + hw; if (mode === 'r') f.cx = x1 - hw; if (mode === 'c') f.cx = (x0+x1)/2;
    if (mode === 't') f.cy = y0 + hh; if (mode === 'b') f.cy = y1 - hh; if (mode === 'm') f.cy = (y0+y1)/2;
    f.cx = Math.round(f.cx); f.cy = Math.round(f.cy); }));
}
function distributeSel(axis){
  if(selItems().some(f=>f.groupId))return toast(tr('请先解组再分布，避免改变组内相对位置','Ungroup before distributing members'));
  const all = selItems(); if (all.length < 3) return toast(tr('等距分布需要至少 3 件家具', 'Distribute needs at least 3 items'));
  const h = axis === 'h', key = f => h ? f.cx - aabb(f).hw : f.cy - aabb(f).hh, size = f => h ? 2*aabb(f).hw : 2*aabb(f).hh;
  const items = [...all].sort((a, b) => key(a) - key(b)), first = items[0], last = items[items.length-1];
  const gap = (key(last) + size(last) - key(first) - items.reduce((a, f) => a + size(f), 0)) / (items.length - 1);
  if (items.some(f => furnitureLocked(f))) return toast(tr('含锁定家具，无法分布', 'Cannot distribute locked items'));
  mutate(() => { let p = key(first);
    items.forEach(f => { const s = size(f); if (h) f.cx = Math.round(p + s/2); else f.cy = Math.round(p + s/2); p += s + gap; }); });
}
function matchSizeSel(){
  const main = getF(ui.sel?.id), items = movable(selItems()).filter(f => f !== main);
  if (!main || !items.length) return;
  let values;try{values=items.map(f=>FurnishDesign.resizeFurniture(f,{w:main.w,d:main.d}));}catch(e){return toast(e.message);}
  mutate(() => items.forEach((f,i) => Object.assign(f,values[i])));
  toast(tr(`已统一为 ${main.w} × ${main.d}`, `Matched to ${main.w} × ${main.d}`));
}
// 剪贴板：复制时记录相对整组中心的位置，粘贴到指针处（或在原位置偏移）
let clip = null;
function syncCutClipboard(){if(clip?.cut&&clip.movePlan===PLAN.id)clip.cutMoved=clip.items.some(f=>getF(f.id));}
function copySel(cut, quiet){
  const chosen=new Set(selItems().map(f=>f.id)),selected=state.furniture.filter(f=>chosen.has(f.id)||f.laundryHostId&&chosen.has(f.laundryHostId)),items=cut?movable(selected):selected;if(!items.length)return;
  const [x0,y0,x1,y1] = groupBox(items);
  clip = {cx:(x0+x1)/2, cy:(y0+y1)/2, items:JSON.parse(JSON.stringify(items)),cut:!!cut,layerPlan:PLAN.id,layerIds:items.map(f=>FurnishLayers.layerId(state,'furniture:'+f.id))};
  if(cut){const ids=new Set(items.map(f=>f.id));ui.sel=null;mutate(()=>{state.furniture=state.furniture.filter(f=>!ids.has(f.id));if(state.objectLayers)for(const id of ids)delete state.objectLayers.assignments['furniture:'+id];});}else if (!quiet) toast(tr(`已复制 ${items.length} 件 · Ctrl+V 粘贴`, `Copied ${items.length} · Ctrl+V to paste`));
}
function paste(at,{preservePanelPosition=false}={}){
  if(globalThis.FurnishElectricalUI?.active()&&clip?.items.some(f=>!FurnishElectrical.panel(f)))return toast('插座布置视图只能粘贴面板');
  if (!clip) return toast(tr('剪贴板为空：先选中家具按 Ctrl+C', 'Clipboard is empty — select items and press Ctrl+C'));
  const step=(clip.pastes||0)+1,p=at||{x:clip.cx+300*step,y:clip.cy+300*step};
  let result;try{result=FurnishDesign.pasteFurniture(clip,p,BOUNDS,uid,2000-state.furniture.length,state.furniture.map(f=>f.id),state.furniture.map(f=>f.groupId).filter(Boolean));}catch(e){return toast(e.message);}
  if(preservePanelPosition&&result.adjusted)return toast(tr('附近没有合适的面板复制位置','No suitable spot nearby for the panel copy'));
  const news=result.items;
  mutate(() => {
    if(preservePanelPosition)news[0].rot=at.rot;
    state.furniture.push(...news);
    if(clip.layerPlan===PLAN.id&&clip.layerIds){state.objectLayers=FurnishLayers.copyAssignments(state,clip.items.map(f=>'furniture:'+f.id),news.map(f=>'furniture:'+f.id),{layerIds:clip.layerIds}).objectLayers;}
  },{preservePanelPosition});
  if(clip.cut)clip.cutMoved=true;if(result.moved)clip.movePlan=PLAN.id;
  if(!at)clip.pastes=step;
  selectIds(news.map(f => f.id));
  const pasted=result.moved?tr('已移动家具，保留原编号和采购进度。','Furniture moved; identity and purchase progress retained.'):tr('已添加家具副本，采购状态为待选型。','Copies added with planned purchase status.');
  if(result.oversized)toast(pasted+' '+tr('整组尺寸超出户型范围，已保留相对位置；请缩小尺寸或拆分布置。','The group exceeds plan bounds; its layout was preserved. Resize or split the group.'));
  else if(result.adjusted)toast(pasted+' '+tr('已将整组移入户型范围，保留相对位置；请核对墙体和房间边界。','Group moved within plan bounds without changing its layout; check walls and room boundaries.'));
  else toast(pasted);
}
function duplicateSel(){
  const items=selItems();
  if(!items.length)return;
  const f=items.length===1&&items[0],panel=FurnishElectrical.panel(f);
  let at;
  try{
    if(panel){
      const next=FurnishElectrical.nearbyPanelCopy(f,FurnishProject.effectivePlan(PLAN,state),state);
      if(!next)return toast(tr('附近没有合适的面板复制位置','No suitable spot nearby for the panel copy'));
      at={x:next.cx,y:next.cy,rot:next.rot};
    }
  }catch(error){return toast(error.message);}
  const keep=clip;
  try{copySel(false,true);paste(at,{preservePanelPosition:panel});}finally{clip=keep;}
}
function zoomToBox([x0,y0,x1,y1], pad = 700, height = svg.clientHeight){
  if (is3D()) return;
  if(globalThis.FurnishDrawing){const b=FurnishDrawing.bounds({x:x0,y:y0,w:x1-x0,h:y1-y0},drawingRotation());[x0,y0,x1,y1]=[b.x,b.y,b.x+b.w,b.y+b.h];}
  const W = svg.clientWidth, H = Math.max(1,Math.min(svg.clientHeight,height)), w = x1-x0+2*pad, h = y1-y0+2*pad;
  view.s = Math.max(.012, Math.min(.4, Math.min(W/w, H/h)));
  view.x0 = (x0+x1)/2 - W/2/view.s; view.y0 = (y0+y1)/2 - H/2/view.s; applyView();
}
function zoomSel(){
  const items = selItems();
  if (items.length){
    positionFab();
    const bounds=svg.getBoundingClientRect(),controls=[...document.querySelectorAll('#fab.show,.canvas-rail,.space-status')].filter(el=>el.getClientRects().length).map(el=>el.getBoundingClientRect()).filter(r=>r.right>bounds.left&&r.left<bounds.right&&r.top>bounds.top);
    const bottom=Math.min(bounds.bottom,...controls.map(r=>r.top-18));
    return zoomToBox(groupBox(items),700,bottom-bounds.top);
  }
  if (ui.sel?.kind === 'room') return zoomToBox(bbox(ROOMS.find(r => r.id === ui.sel.id).poly), 400);
  fitView();
}
function focusItem(id){
  const f = getF(id); if (!f) return;
  selectIds([id]);
  if (is3D()){ const r = roomAt(f.cx, f.cy); if (r) window.View3D.flyToRoom(r.id); }
  else zoomToBox(groupBox([f]), 1800);
}
// 把在户型外的家具移回：放到最大房间中央再推离墙体
function rescueOutside(ids){
  const lost = state.furniture.filter(f => (ids ? ids.includes(f.id) : true) && isOutside(f));
  if(lost.some(f=>f.groupId))return toast(tr('请选中整组拖回户型内；解组后可逐件移回','Drag the group back into the plan, or ungroup to rescue individual items'));
  if (!lost.length) return toast(tr('没有在户型外的家具', 'No furniture outside the plan'));
  const home = ROOMS.filter(r => r.counted !== false).sort((a, b) => area(b.poly) - area(a.poly))[0], [x0,y0,x1,y1] = bbox(home.poly);
  mutate(() => lost.forEach((f, i) => { f.cx = Math.round((x0+x1)/2 + (i % 4)*150); f.cy = Math.round((y0+y1)/2 + Math.floor(i/4)*150); pushOut(f); }));
  selectIds(lost.map(f => f.id));
  toast(tr(`已将 ${lost.length} 件家具移回「${nm(state.rooms[home.id].name)}」`, `Moved ${lost.length} item(s) back into "${nm(state.rooms[home.id].name)}"`));
}

// 放下 / 拖完的家具若压在墙 / 窗上，沿位移最小的方向推出，刚好贴墙。
// 只在家具中心原本所在的房间内推移，推不开（如家具比房间还大）就保持原位——宁可压墙，也不能被推到墙外「消失」
function pushOut(f,axis){
  if(globalThis.FurnishElectricalUI?.active()&&FurnishElectrical.panel(f))return false;
  if(FurnishProducts.definition(f)?.wallRecess)return false;
  // Kitchen auto-avoid keeps the chosen position and fits individual bodies
  // and stone in commit(). Its L envelope includes the courtyard and flue
  // notch, so the rectangular push-out must not move the whole assembly.
  if(f.kitchen?.autoAvoid)return false;
  const ox = f.cx, oy = f.cy, home = roomAt(ox, oy);
  const okAt = (x, y) => home ? inPoly(x, y, home.poly) : !!roomAt(x, y);
  for (let n = 0; n < 6; n++){
    const {hw, hh} = aabb(f),actual=FurnishProducts.definition(f)?.telescopic?.allMoving?FurnishGeometry.bbox(FurnishGeometry.footprints(f).flat()):[f.cx-hw,f.cy-hh,f.cx+hw,f.cy+hh];
    const left=actual[0]-f.cx,top=actual[1]-f.cy,right=actual[2]-f.cx,bottom=actual[3]-f.cy;
    let worst = null, wa = 1;
    for (const r of snapRects(f)){
      const ix = Math.min(f.cx+right, r[2]) - Math.max(f.cx+left, r[0]), iy = Math.min(f.cy+bottom, r[3]) - Math.max(f.cy+top, r[1]);
      if (ix > 1 && iy > 1 && ix*iy > wa){ wa = ix*iy; worst = r; }
    }
    if (!worst) return true;
    const r = worst, best = [[r[0]-right, f.cy], [r[2]-left, f.cy], [f.cx, r[1]-bottom], [f.cx, r[3]-top]]
      .filter(([x, y]) => (axis!=='x'||y===oy)&&(axis!=='y'||x===ox)&&okAt(x, y))
      .sort((p, q) => Math.hypot(p[0]-f.cx, p[1]-f.cy) - Math.hypot(q[0]-f.cx, q[1]-f.cy))[0];
    if (!best) break;
    f.cx = axis==='y'?ox:Math.round(best[0]); f.cy = axis==='x'?oy:Math.round(best[1]);
  }
  if (Math.hypot(f.cx-ox, f.cy-oy) > Math.max(f.w, f.d)){ f.cx = ox; f.cy = oy; }   // 推得太远 = 不合理，撤回
  return false;
}
function createCatalogFurniture(it,x,y){
  const members=FurnishCatalogData.assemblyMembers(it);
  if(members.length){
   const items=members.map(({item,dy,mountHeight})=>FurnishProducts.editBottomHeight(createCatalogFurniture(item,x,y+dy)[0],mountHeight));
   return FurnishDesign.groupFurniture(items,items.map(f=>f.id),newFurnitureGroupId());
  }
  const [type,name,w,d,color,price,h]=it,f=F(type,name,x,y,w,d,0,color);
  if(FurnishKitchen.isLaundryAreaItem(it))return FurnishCabinetAssembly.createLaundryCabinet(f,uid,it[10].endsWith('left')?'left':'right');
  if(h!==undefined)f.h=h;
  Object.assign(f,FurnishDesign.products().initial(f),FurnishCatalogData.itemIdentity(it));
  if(FurnishCabinet.supported(f)&&!f.kitchen)Object.assign(f,FurnishCabinet.upgradeDesign(f));
  if(FurnishCabinet.supported(f)&&!f.kitchen&&it[9])Object.assign(f,FurnishCabinet.preset(it[9]));
  Object.assign(f,FurnishKitchen.catalogSpec(it));
  if(FurnishProducts.supports(f,'curtainStyle'))f.curtainStyle=it[8]||'double';
  if(type==='custom'||type==='customround'){f.price=price;f.h=h;}
  if(it[7]){const c=store.custom?.find(c=>c.id===it[7]);if([2,3].includes(c?.cabinet?.version)){Object.assign(f,{type:'cabinet',w:c.w,d:c.d,h:c.h,cabinet:JSON.parse(JSON.stringify(c.cabinet))});}if(c)Object.assign(f,{catalogId:c.id,catalogSnapshot:FurnishDesign.catalogSnapshot(c),brand:c.brand||'',model:c.model||'',sourceUrl:c.sourceUrl||'',priceDate:c.priceDate||'',frontClearance:c.frontClearance??600,purchaseStatus:'planned',purchaseNote:c.purchaseNote||'',...(c.obj?{obj:JSON.parse(JSON.stringify(c.obj))}:{})});}
  return [FurnishKitchen.isLaundry(f)?FurnishCabinetAssembly.editableKitchen(f):f];
}
function addItem(it, x, y){
  if(globalThis.FurnishElectricalUI?.active()&&!FurnishElectrical.panel({type:it[0]}))return toast('插座布置视图只能新增面板');
  if(it[9]==='builder'){window.FurnishCabinetBuilderUI.open(null,{position:{x,y}});return;}
  if(it[7]&&store.custom?.find(c=>c.id===it[7])?.cabinet?.reusable){window.FurnishCabinetBuilderUI.open();toast('请先放入柜箱，再从组件库拖入已保存组件');return;}
  if(window.FurnishCatalog?.active()){window.FurnishCatalog.choose(it);return;}
  if(state.furniture.length>=2000)return toast(tr('每个方案最多 2000 件家具。','Up to 2000 furniture items per design.'));
  const [,name,w,d] = it, items=createCatalogFurniture(it,Math.round(x/10)*10,Math.round(y/10)*10),f=items[0];
  if(items.length>1){
   if(state.furniture.length+items.length>2000)return toast(tr('每个方案最多 2000 件家具，无法放入完整组合。','The full set would exceed 2,000 furniture items.'));
   const laundry=FurnishKitchen.isLaundryAreaItem(it),envelope={...f,...(!laundry&&{w,d})};
   try{
    pushOut(envelope);
    const dx=envelope.cx-f.cx,dy=envelope.cy-f.cy;
    mutate(()=>state.furniture.push(...FurnishDesign.transformFurniture(items,{dx,dy})));
    selectIds(laundry?[f.id]:items.map(member=>member.id),f.id);
    pushRecent(it);
    toast(laundry?'已添加完整洗衣区：吊柜、开放格、水槽、地柜与洗衣机':tr(`已放入「${name}」共 ${items.length} 件`,`Added "${nm(name)}" · ${items.length} items`),{label:tr('撤销','Undo'),fn:undo});
   }catch(e){toast(e.message);}
   return;
  }
  pushOut(f);
  if(FurnishProducts.definition(f)?.ceilingPanel){try{Object.assign(f,FurnishCeiling.fitCeilingPanel(FurnishProject.effectivePlan(PLAN,state),f,state.furniture));}catch(error){toast(error.message);}}
  mutate(() => state.furniture.push(f));
  selectIds([f.id]);
  pushRecent(it);
  toast(tr(`已添加「${name}」${w}×${d}`, `Added "${nm(name)}" ${w}×${d}`), {label:tr('撤销', 'Undo'), fn:undo});
}
function toggleWall(id){
  if(state.architecture)return window.FurnishWorkspace.demolish(id);
  const w = WALLS[+id.slice(1)];
  if (w[4]==='b') return toast(tr('承重墙（黑色）不可拆除', 'Load-bearing walls (black) cannot be removed'));
  if (w[4]==='e') return toast(tr('外墙属于建筑外围护结构，不建议拆除', 'Exterior walls are part of the building envelope and should not be removed'));
  const on = state.demolished.includes(id);
  mutate(() => state.demolished = on ? state.demolished.filter(x => x!==id) : [...state.demolished, id]);
  toast(on ? tr('已恢复墙体', 'Wall restored') : tr(`已标记拆除 ${Math.max(w[2]-w[0], w[3]-w[1])} mm 墙体`, `Marked ${Math.max(w[2]-w[0], w[3]-w[1])} mm of wall for removal`));
}

function setTool(t){
  ui.tool = t; ui.mA = null; ui.mCur = null; ui.mSnap=null;
  svg.setAttribute('class', 'tool-' + t);
  document.querySelectorAll('#tools .btn,.rail-tool-pop [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  syncModeHint();
  renderMeasure();
  renderSel();
}
function syncModeHint(){
  const hints = {select:'',
    marquee:COARSE ? tr('拖出矩形框选多件家具 · 点家具可直接拖动 · 点「选择」退出', 'Drag a box to select several items · drag an item to move it · tap "Select" to exit')
      : tr('拖出矩形框选家具 · Shift 追加 · 拖动已选家具可整组移动 · Esc 退出', 'Drag a box to select · Shift adds · drag a selected item to move the group · Esc exits'),
    measure:COARSE ? tr('拖动或点两点 · 自动吸附墙面／家具边界 · 切回选择，点测量线可删除', 'Drag or tap two points · snaps to walls and furniture · switch to Select and tap a measurement to delete')
      : tr('点两点或拖动 · 自动吸附墙面／家具边界 · Shift 水平/垂直 · V 选择测量线后 Delete 删除', 'Click twice or drag · snaps to walls and furniture · Shift locks axes · V then select a measurement and Delete'),
    note:tr('点击平面图任意位置添加文字标注 · 点已有标注可编辑 · 选择工具下可拖动', 'Click anywhere on the plan to add a note · click a note to edit it · drag notes with the Select tool'),
    demolish:tr('点击灰色非承重墙标记拆除，再次点击恢复 · 黑色承重墙不可拆', 'Click a grey non-bearing wall to remove it, click again to restore · black bearing walls cannot be removed')};
  const h = $('#modehint'); h.textContent = hints[ui.tool]; h.classList.toggle('show', !!hints[ui.tool]);
}
