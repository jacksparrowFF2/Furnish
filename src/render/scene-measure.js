/* Temporary surface measurements. World coordinates are metres, readouts are mm.
 * Reads production meshes; never edits the design or its 2D measurement records. */
(function(root){
'use strict';
function create({THREE,stage,canvas,displayCamera,projectPoint,hitAt,available,navigationHeld,invalidate,tr,onStart}){
 const ns='http://www.w3.org/2000/svg',button=document.getElementById('vMeasure');
 const overlay=document.createElementNS(ns,'svg');overlay.classList.add('scene-measure-overlay');overlay.setAttribute('aria-hidden','true');stage.append(overlay);
 const panel=document.createElement('section');panel.className='scene-measure-panel';panel.hidden=true;
 panel.innerHTML=`<b>${tr('3D 测量','3D measurement')}</b><div class="actions"><button class="btn" data-vertical aria-pressed="false">${tr('垂直锁定','Lock vertical')}</button></div><output aria-live="polite"></output><small></small><div class="actions"><button class="btn" data-back>${tr('重选终点','Reselect end')}</button><button class="btn" data-clear>${tr('清除','Clear')}</button><button class="btn" data-close>${tr('退出 (Esc)','Exit (Esc)')}</button></div>`;stage.append(panel);
 let enabled=false,a=null,b=null,hover=null,down=null,vertical=false,shift=false,lockedEnd=false;
 const edges=new WeakMap();
 const fmt=v=>String(Math.round(v*1000));
 const locked=()=>b?lockedEnd:vertical||shift;
 const endpoint=p=>p&&a&&locked()?new THREE.Vector3(a.x,p.y,a.z):p;
 function status(){
  const end=endpoint(b),on=locked(),toggle=panel.querySelector('[data-vertical]');toggle.classList.toggle('on',on);toggle.setAttribute('aria-pressed',String(on));
  panel.querySelector('output').textContent=b?`${on?tr('垂直','Vertical'):tr('直线','Distance')} ${fmt(a.distanceTo(end))} mm · ${tr('水平','Horizontal')} ${fmt(Math.hypot(end.x-a.x,end.z-a.z))} mm · ${tr('高差','Height difference')} ${fmt(Math.abs(end.y-a.y))} mm`:a?on?tr('垂直锁定 · 请选择目标表面高度','Vertical locked · choose a target surface height'):tr('请选择终点','Choose the end point'):tr('请选择起点','Choose the start point');
  panel.querySelector('small').textContent=displayCamera().isOrthographicCamera?tr('立面投影尺寸，忽略进深差。点选表面，靠近边缘或顶点吸附。Shift 锁定垂直，拖动平移，滚轮缩放。结果不保存。','Wall projection ignores depth. Edges and vertices snap. Shift locks vertically. Drag to pan, scroll to zoom. Temporary only.'):on?tr('终点取目标表面高度，投影至起点正上／下方；虚线连接实际取点，不代表该竖线上存在实体。结果临时显示，不保存。','Uses the target surface height, projected above/below the start. Dashed line leads to the picked surface; the projected end may be in empty space. Not saved.'):tr('点表面，靠近顶点或边缘吸附。按住 Shift 临时垂直锁定。拖动旋转／滚轮缩放。结果临时显示，不保存；再次点选开始新测量。','Click surfaces; vertices and edges snap. Hold Shift to lock vertically. Drag to orbit / scroll to zoom. Not saved; click again for a new measurement.');
  panel.querySelector('[data-back]').disabled=!b;panel.querySelector('[data-clear]').disabled=!a;
 }
 function clear(){a=b=hover=null;down=null;status();update();}
 function set(value){
  if(value&&!available())return;
  enabled=!!value;if(enabled)onStart();else {shift=false;clear();}panel.hidden=!enabled;
  button.classList.toggle('on',enabled);button.setAttribute('aria-pressed',String(enabled));canvas.style.cursor=enabled?'crosshair':'';status();update();invalidate();
 }
 function project(p,rect){const v=p.clone().project(displayCamera());return {x:rect.left+(v.x+1)*rect.width/2,y:rect.top+(1-v.y)*rect.height/2,shown:v.z>=-1&&v.z<=1};}
 function point(e){
  const hit=hitAt(e);if(!hit)return null;
  const pos=hit.object.geometry?.attributes.position,rect=canvas.getBoundingClientRect();
  let best=hit.point.clone(),limit=10,snapped=false;
  // Only vertices on the picked face plane may attract the cursor: a back-side
  // or hidden vertex must not replace the surface the user actually pointed at.
  if(pos&&hit.face){const normal=hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
   for(let i=0;i<pos.count;i++){const v=new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(hit.object.matrixWorld);if(Math.abs(v.clone().sub(hit.point).dot(normal))>.0001)continue;const p=project(v,rect),distance=Math.hypot(p.x-e.clientX,p.y-e.clientY);if(p.shown&&distance<limit){best=v;limit=distance;snapped=true;}}
   // Feature edges exclude coplanar triangulation diagonals. Convert the
   // screen fraction back to the segment in world space under perspective.
   if(!snapped){
    const geometry=hit.object.geometry,view=displayCamera();
    if(!edges.has(geometry)){
     const wire=new THREE.EdgesGeometry(geometry,20);
     edges.set(geometry,wire.attributes.position);wire.dispose();
    }
    const lines=edges.get(geometry),v=new THREE.Vector3(),w=new THREE.Vector3();
    limit=7;
    for(let i=0;i<lines.count;i+=2){
     v.fromBufferAttribute(lines,i).applyMatrix4(hit.object.matrixWorld);
     w.fromBufferAttribute(lines,i+1).applyMatrix4(hit.object.matrixWorld);
     if(Math.abs(normal.dot(v)-normal.dot(hit.point))>.0001||Math.abs(normal.dot(w)-normal.dot(hit.point))>.0001)continue;
     const l=project(v,rect),r=project(w,rect),dx=r.x-l.x,dy=r.y-l.y;
     if(!l.shown||!r.shown||dx*dx+dy*dy<1)continue;
     const t=Math.min(1,Math.max(0,((e.clientX-l.x)*dx+(e.clientY-l.y)*dy)/(dx*dx+dy*dy)));
     const distance=Math.hypot(l.x+dx*t-e.clientX,l.y+dy*t-e.clientY);
     if(distance>=limit)continue;
     const z1=v.clone().applyMatrix4(view.matrixWorldInverse).z,z2=w.clone().applyMatrix4(view.matrixWorldInverse).z;
     best=v.clone().lerp(w,view.isOrthographicCamera?t:t*z1/((1-t)*z2+t*z1));limit=distance;snapped=true;
    }
   }
  }
  if(snapped){
   // Sample just inside the picked face: a ray exactly through a silhouette
   // vertex can miss both triangles because of floating-point edge rounding.
   const probe=best.clone().lerp(hit.point,.02),screen=project(probe,rect),check=hitAt({clientX:screen.x,clientY:screen.y});
   if(!check||check.point.distanceTo(probe)>.0001){best=hit.point.clone();snapped=false;}
  }
  return {p:projectPoint(best),snapped};
 }
 function update(){
  button.disabled=!available();
  if(enabled&&!available()){set(false);return;}
  overlay.replaceChildren();if(!enabled)return;
  const add=(tag,attrs,text)=>{const el=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))el.setAttribute(k,v);if(text)el.textContent=text;overlay.append(el);};
  const rect=canvas.getBoundingClientRect(),layer=overlay.getBoundingClientRect();
  const place=p=>{const {x,y,shown}=project(p,rect);return {x:x-layer.left,y:y-layer.top,shown};};
  const raw=b||hover?.p,end=endpoint(raw),pa=a&&place(a),pb=end&&place(end),reference=raw&&place(raw);
  if(pa?.shown&&pb?.shown){add('line',{'data-measure-main':'',x1:pa.x,y1:pa.y,x2:pb.x,y2:pb.y});const x=Math.max(60,Math.min(stage.clientWidth-60,(pa.x+pb.x)/2)),y=Math.max(22,Math.min(stage.clientHeight-12,(pa.y+pb.y)/2-12));add('text',{x,y,'text-anchor':'middle'},`${locked()?tr('垂直 ','Vertical '):''}${fmt(a.distanceTo(end))} mm`);}
  if(locked()&&pb?.shown&&reference?.shown&&raw.distanceTo(end)>.0001){add('line',{'data-measure-reference':'',x1:pb.x,y1:pb.y,x2:reference.x,y2:reference.y,'stroke-dasharray':'4 4',opacity:.65});add('circle',{cx:reference.x,cy:reference.y,r:3,opacity:.65});}
  for(const p of [pa,pb])if(p?.shown)add('circle',{cx:p.x,cy:p.y,r:5});
  if(!b&&hover?.snapped&&reference?.shown)add('rect',{x:reference.x-7,y:reference.y-7,width:14,height:14});
 }
 stage.addEventListener('pointerdown',e=>{if(enabled&&e.target===canvas){shift=e.shiftKey;down=null;if(e.isPrimary!==false&&e.button===0&&!navigationHeld()&&!e.altKey&&!e.ctrlKey&&!e.metaKey)down={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};}},true);
 stage.addEventListener('pointermove',e=>{if(!enabled||e.target!==canvas)return;shift=e.shiftKey;if(down&&down.id===e.pointerId&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>5)down.moved=true;hover=point(e);status();update();},true);
 stage.addEventListener('pointerup',e=>{
  if(!enabled||e.target!==canvas||e.button!==0)return;
  const d=down;down=null;
  // Block selection, doors and furniture movement, while OrbitControls can
  // still finish its pointer gesture on the canvas.
  if(d&&d.id===e.pointerId&&!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<=5){shift=e.shiftKey;const next=point(e);if(next){if(!a||b){a=next.p;b=null;}else if(a.distanceTo(endpoint(next.p))>.0001){lockedEnd=vertical||shift;b=next.p;}hover=next;status();update();}}
 },true);
 // OrbitControls installs pointerup dynamically on pointerdown; let it finish
 // normally. The production tap handler checks active() before editing items.
 canvas.addEventListener('dblclick',e=>{if(enabled){e.preventDefault();e.stopImmediatePropagation();}},true);
 canvas.addEventListener('pointercancel',()=>{down=null;});
 canvas.addEventListener('pointerleave',()=>{hover=null;update();});
 button.onclick=()=>set(!enabled);
 panel.querySelector('[data-close]').onclick=()=>set(false);panel.querySelector('[data-clear]').onclick=clear;
 panel.querySelector('[data-back]').onclick=()=>{b=null;hover=null;status();update();};
 panel.querySelector('[data-vertical]').onclick=()=>{vertical=!locked();lockedEnd=vertical;status();update();};
 for(const name of ['pointerdown','pointerup','dblclick','wheel'])panel.addEventListener(name,e=>e.stopPropagation());
 window.addEventListener('keydown',e=>{
  if(!available()||!document.getElementById('dlg').hidden||e.target.closest('input,select,textarea,[contenteditable="true"]')||e.ctrlKey||e.metaKey||e.altKey)return;
  const key=e.key.toLowerCase();if(enabled&&key==='shift'){shift=true;status();update();}
  else if(key==='m'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)set(!enabled);}
  else if(enabled&&['escape','v','delete','backspace'].includes(key)){e.preventDefault();e.stopImmediatePropagation();if(key==='delete'||key==='backspace'||key==='escape'&&a&&!b)clear();else set(false);}
 },true);
 window.addEventListener('keyup',e=>{if(e.key==='Shift'){shift=false;if(enabled){status();update();}}},true);
 window.addEventListener('blur',()=>{shift=false;down=null;if(enabled){status();update();}});
 return {active:()=>enabled,set,clear,update};
}
root.FurnishSceneMeasure={create};
})(globalThis);
