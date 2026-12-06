/* Shared plan preparation for the editor and the exported 3D viewer. */
function applyPlanData(){
  globalThis.FurnishModelAssets?.activate?.(PLAN.id);
  ({walls:WALLS, wins:WINS, doors:DOORS, slides:SLIDES, rooms:ROOMS, bounds:BOUNDS} = PLAN);
  DOORS.forEach(d => d._base ??= {h:[...d.h], c:[...d.c], o:[...d.o],...(d.doorType?{doorType:d.doorType}:{}),...(d.hingeAngles?{hingeAngles:[...d.hingeAngles]}:{})});   // 切换户型时保留原始方向，不能把当前覆盖值当成原值
  DOORS.filter(d => d.entry).forEach(d => d.entryDirection ??= [...d._base.o]);
  SLIDES.forEach(s => {s._panels0 ??= s.panels===3?3:2;s._floorTrack0 ??= s.floorTrack??s.panels!==3;s._stackSide0 ??= s.stackSide||'left';});
  WINS.forEach(w => { w._panels0 ??= w.panels??0;w._stackSide0 ??= w.stackSide||'left';w._sill0 ??= w.sill; w._head0 ??= w.head??2.4; });ROOMS.filter(r=>r.counted===false).forEach(r=>r._height0??=r.height??.45);
}
// 门窗调整存于 state.open（可撤销/随方案保存），套用到 PLAN 数据的运行时副本上
function applyOpeningOverrides(){
  if (!state) return;                                                  // renderAll 前必然已初始化
  DOORS.forEach((d,i) => Object.assign(d,FurnishGeometry.doorOverride(d,state.open?.d?.[i])));
  SLIDES.forEach(s=>{s.panels=s._panels0||2;s.floorTrack=s._floorTrack0;s.stackSide=s._stackSide0;});
  const o = state.open;
  if (!o){FurnishBayWindows.applyWindows(PLAN);return;}
  Object.entries(o.s || {}).forEach(([i,v])=>{if(SLIDES[+i])Object.assign(SLIDES[+i],v);});
  FurnishBayWindows.applyWindows(PLAN,o.w);
}
