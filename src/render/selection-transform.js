/* CAD-style selection controls. The scene supplies production models and the
 * existing mutate path; previews never write furniture or persistence state. */
(function(root){
 'use strict';
 function toolbarPosition(view,bounds,size,previous){
  const gap=14,pad=6,cx=(bounds.left+bounds.right)/2,cy=(bounds.top+bounds.bottom)/2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),positions={top:{left:cx-size.width/2,top:bounds.top-gap-size.height},bottom:{left:cx-size.width/2,top:bounds.bottom+gap},left:{left:bounds.left-gap-size.width,top:cy-size.height/2},right:{left:bounds.right+gap,top:cy-size.height/2}},order=[...new Set([previous,'top','bottom','right','left'].filter(Boolean))];
  for(const side of order){const at=positions[side],left=clamp(at.left,view.left+pad,view.right-size.width-pad),top=clamp(at.top,view.top+pad,view.bottom-size.height-pad);if(left+size.width<=bounds.left-gap||left>=bounds.right+gap||top+size.height<=bounds.top-gap||top>=bounds.bottom+gap)return {left,top,side};}
  return {left:clamp(cx-size.width/2,view.left+pad,view.right-size.width-pad),top:view.top+pad,side:previous||'top'};
 }
 const ringFacing=(previous,cosine)=>previous===undefined?cosine<.18:previous?cosine<.24:cosine<.12;
 function create(A){
  const {THREE:T,stage,host,camera}=A,P=root.FurnishProducts,D=root.FurnishDesign,S=root.FurnishSnapping,R=root.FurnishProductPose,t=A.tr,svgNS='http://www.w3.org/2000/svg';
  const overlay=document.createElement('div');overlay.className='scene-transform';overlay.hidden=true;host.append(overlay);
  const svg=document.createElementNS(svgNS,'svg');svg.classList.add('scene-transform-gizmo');svg.setAttribute('viewBox','-110 -110 220 220');svg.setAttribute('aria-label',t('家具移动与旋转手柄','Furniture move and rotate handles'));overlay.append(svg);
  const make=(name,attrs={},parent=svg)=>{const node=document.createElementNS(svgNS,name);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,value);parent.append(node);return node;};
  let ids=[],axis='z',gesture=null,origin=null,screen=null,shown=false,editing=false,dockSide=null,detachedRings,depthAxis;
  const isRotation=key=>key.startsWith('rotate'),rotationAxis=key=>key==='rotate'?'z':key.slice(-1),rings={rotate:{axis:'z',a:new T.Vector3(1,0,0),b:new T.Vector3(0,0,1),radius:56},'rotate-x':{axis:'x',a:new T.Vector3(0,0,1),b:new T.Vector3(0,1,0),radius:56},'rotate-y':{axis:'y',a:new T.Vector3(0,1,0),b:new T.Vector3(1,0,0),radius:56}};
  const axes={x:new T.Vector3(1,0,0),y:new T.Vector3(0,0,1),z:new T.Vector3(0,1,0)},colors={x:'#dc5149',y:'#219869',z:'#368edb',rotate:'#d58c23'},handles={};
  for(const [key,rule]of Object.entries(rings)){const g=make('g',{'data-transform-axis':key,role:'button',tabindex:'0','aria-label':key==='rotate'?t('拖动绕竖轴旋转','Drag to rotate upright'):t('绕 '+rule.axis.toUpperCase()+' 轴旋转','Rotate about '+rule.axis.toUpperCase())});const title=make('title',{},g);title.textContent=key==='rotate'?t('绕 Z 轴旋转','Rotate about Z'):t('绕 '+rule.axis.toUpperCase()+' 轴旋转 · 安装设备受限','Rotate about '+rule.axis.toUpperCase()+' · installation restrictions apply');handles[key]={group:g,hit:make('path',{class:'transform-hit'},g),line:make('path',{class:'transform-ring',stroke:colors[rule.axis]},g),shine:make('path',{class:'transform-shine'},g),label:make('text',{fill:colors[rule.axis],display:'none'},g)};handles[key].label.textContent=rule.axis.toUpperCase();}
  const arrows=make('g');
  for(const key of ['x','y','z']){
   const label=key==='z'?t('拖动调整离地高度','Drag to adjust elevation'):t(`沿 ${key.toUpperCase()} 轴移动`,`Move along ${key.toUpperCase()}`),g=make('g',{'data-transform-axis':key,role:'button',tabindex:'0','aria-label':label},arrows);
   handles[key]={group:g,hit:make('path',{class:'transform-hit'},g),line:make('path',{class:'transform-axis',stroke:colors[key]},g),tip:make('g',{class:'transform-cone'},g),text:make('text',{fill:colors[key]},g)};handles[key].text.textContent=key.toUpperCase();handles[key].faces=Array.from({length:8},(_,i)=>make('path',{fill:colors[key],class:'transform-cone-face','data-face':i},handles[key].tip));
   const end=make('g',{class:'transform-depth',display:'none'},g);
   handles[key].end=end;
   handles[key].endTitle=make('title',{},end);
   make('circle',{r:9,fill:'#fff',stroke:colors[key],'stroke-width':2.5,'pointer-events':'all'},end);
   handles[key].dot=make('circle',{r:3.3,fill:colors[key]},end);
   handles[key].cross=make('path',{d:'M-3.5 -3.5 L3.5 3.5 M-3.5 3.5 L3.5 -3.5',stroke:colors[key],'stroke-width':2,'stroke-linecap':'round'},end);
  }
  const center=make('circle',{r:4,fill:'#fff',stroke:'#566876','stroke-width':1.5});
  const dock=document.createElement('div');dock.className='scene-transform-dock scene-transform-inline';dock.setAttribute('role','toolbar');dock.setAttribute('aria-label',t('三维物品调整','3D item adjustments'));overlay.append(dock);dock.hidden=true;
  const title=document.createElement('span');title.className='scene-transform-title';
  const controls=document.createElement('div');controls.className='scene-height-controls';
  const field=document.createElement('label'),caption=document.createElement('span'),unit=document.createElement('span'),input=document.createElement('input');input.type='number';input.step='1';field.append(caption,input,unit);
  const minus=document.createElement('button'),plus=document.createElement('button');minus.type=plus.type='button';
  const more=document.createElement('button');more.type='button';more.textContent='···';more.setAttribute('aria-label',t('显示高度详情','Show height details'));more.setAttribute('aria-expanded','false');
  controls.append(field,minus,plus,more);const status=document.createElement('small');status.className='scene-height-status';status.setAttribute('aria-live','polite');const details=document.createElement('div');details.className='scene-transform-details';details.hidden=true;dock.append(title,controls,status,details);
  const items=()=>ids.map(A.getItem).filter(Boolean),lowest=list=>Math.min(...list.map(f=>P.bottomHeight(f))),groupPivot=list=>{if(list.length===1)return [list[0].cx,list[0].cy];const b=root.FurnishGeometry.groupBox(list);return [(b[0]+b[2])/2,(b[1]+b[3])/2];};
  const ready=list=>list.length===ids.length&&list.length>0&&!list.some(f=>A.locked(f)||A.invalid(f));
  function setAxis(next){if(gesture||isRotation(next)&&next!=='rotate'&&items().some(f=>!P.supports(f,'pose3D')))return;axis=next;editing=true;dock.hidden=false;dock.dataset.axis=isRotation(next)?rotationAxis(next):next;refresh();A.invalidate();}
  function refresh(force=false){
   const list=items();if(!list.length)return;const z=axis==='z',rotate=isRotation(axis);title.textContent=list.length>1?t(`${list.length} 件整体调整`,`${list.length} items`):t('移动 / 旋转','Move / rotate');caption.textContent=rotate?'↻'+rotationAxis(axis).toUpperCase():axis.toUpperCase();unit.textContent=rotate?'°':'mm';input.setAttribute('aria-label',z?t('底部离地高度 mm','Bottom elevation mm'):rotate?(axis==='rotate'?t('绕竖轴旋转角度','Upright rotation angle'):t('绕 '+rotationAxis(axis).toUpperCase()+' 轴旋转角度','Rotate '+rotationAxis(axis).toUpperCase()+' degrees')):t(`${axis.toUpperCase()} 轴位移 mm`,`${axis.toUpperCase()} offset mm`));
   if((force||document.activeElement!==input)&&!gesture)input.value=z?Number(lowest(list).toFixed(2)):0;
   if(z){input.min='0';input.max=String(P.fields.mountHeight.max);}else{input.removeAttribute('min');input.removeAttribute('max');}
   const step=rotate?15:10;minus.textContent='−';plus.textContent='+';minus.title='−'+step+(rotate?'°':' mm');plus.title='+'+step+(rotate?'°':' mm');minus.setAttribute('aria-label',z?t('降低 10 mm','Lower 10 mm'):t(`沿当前轴减少 ${step}`,`Decrease by ${step}`));plus.setAttribute('aria-label',z?t('升高 10 mm','Raise 10 mm'):t(`沿当前轴增加 ${step}`,`Increase by ${step}`));
   if(!gesture)status.textContent=t('拖动轴箭头 · 环旋转 · Esc 取消','Drag an axis · ring rotates · Esc cancels');
   for(const [key,h]of Object.entries(handles)){h.group.classList.toggle('active',axis===key);const disabled=isRotation(key)&&key!=='rotate'&&list.some(f=>!P.supports(f,'pose3D'));h.group.classList.toggle('restricted',disabled);h.group.setAttribute('aria-disabled',String(disabled));}
   details.replaceChildren();if(list.length===1){const m=D.furnitureHeightMeasurements(list[0],A.plan(),A.furniture());for(const [name,value]of [[t('顶部距地面','Top above floor'),m.top],[t('顶部距房顶','Top to ceiling'),m.roofGap],[t('底部距地面','Bottom above floor'),m.bottom]]){const row=document.createElement('div');row.className='scene-height-row';const label=document.createElement('span'),n=document.createElement('b');label.textContent=name;n.textContent=Number.isFinite(value)?Number(value.toFixed(2))+' mm':t('待核对','Unknown');row.append(label,n);details.append(row);}}
   else details.textContent=t('整体操作保持成员间距。X/Y 旋转仅用于独立刚性物品。','Group spacing is preserved. X/Y rotations require rigid inventory items.');
  }
  const patch=(key,value,list)=>key==='z'?{dz:value-lowest(list)}:isRotation(key)?{angle:value,rotationAxis:rotationAxis(key)}:{[key==='x'?'dx':'dy']:value};
  function apply(key,value){try{const list=items();if(!ready(list))throw Error(t('请先解锁全部物品','Unlock all selected items'));if(!Number.isFinite(value))throw Error(t('请输入有效数值','Enter a valid value'));const options=patch(key,value,list);if(Math.abs(key==='z'?options.dz:value)<1e-8)return;const pivot=rotationAxis(key)!=='z'&&isRotation(key)?[...groupPivot(list),origin.y*1000]:groupPivot(list),next=D.transformFurniture(list,{...options,pivot,plan:A.plan(),furniture:A.furniture()});A.commit(next);refresh(true);}catch(error){A.error(error.message);refresh(true);}}
  input.onchange=()=>{if(!input.value.trim())return refresh(true);apply(axis,Number(input.value));};input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur();}if(e.key==='Escape'){e.preventDefault();input.value=axis==='z'?lowest(items()):0;input.blur();}};
  minus.onclick=()=>apply(axis,axis==='z'?Math.max(0,lowest(items())-10):isRotation(axis)?-15:-10);plus.onclick=()=>apply(axis,axis==='z'?Math.min(P.fields.mountHeight.max,lowest(items())+10):isRotation(axis)?15:10);
  more.onclick=()=>{details.hidden=!details.hidden;more.setAttribute('aria-expanded',String(!details.hidden));A.invalidate();};
  for(const event of ['pointerdown','click','dblclick','wheel','keydown'])dock.addEventListener(event,e=>e.stopPropagation());
  const project=p=>{const v=p.clone().project(camera),r=A.rect();return {x:r.left+(v.x+1)*r.width/2,y:r.top+(1-v.y)*r.height/2,z:v.z};};
  function start(key,e){
   if(e.button!==0||gesture||!shown)return;e.preventDefault();e.stopPropagation();if(document.activeElement===input){input.value=axis==='z'?lowest(items()):0;input.blur();}setAxis(key);
   const list=items();if(!ready(list)||!origin)return;if(isRotation(key)&&key!=='rotate'&&list.some(f=>!P.supports(f,'pose3D'))){A.error(t('此家具须保持原安装姿态，暂不支持 X/Y 倾斜','This item must retain its installation orientation'));return;}
   const original=JSON.stringify(list),planId=A.planId(),pivot=isRotation(key)&&key!=='rotate'?[...groupPivot(list),origin.y*1000]:groupPivot(list),startBottom=lowest(list),models=A.models(ids).map(model=>({model,position:model.position.clone(),quaternion:model.quaternion.clone(),scale:model.scale.clone()})),startOrigin=origin.clone(),startScreen={...screen},rect=A.rect(),oldEnabled=A.orbitEnabled(),node=handles[key].group;
   const direction=isRotation(key)?null:axes[key],end=direction&&project(startOrigin.clone().addScaledVector(direction,.001)),dx=end?(end.x-startScreen.x)*1000:0,dy=end?(end.y-startScreen.y)*1000:0,len=Math.hypot(dx,dy);
   const [vx,vy]=handles[key].dragVector||[dx,dy],norm=vx*vx+vy*vy;
   const targets=key==='z'?S.elevationTargets(list.length===1?list[0]:list,{plan:A.plan(),furniture:A.furniture()}):[],minDelta=-startBottom,maxDelta=Math.min(...list.map(f=>P.fields.mountHeight.max-P.bottomHeight(f))),caster=new T.Raycaster(),ring=isRotation(key)?rings[key]:null,normal=ring?axes[ring.axis]:new T.Vector3(0,1,0),plane=new T.Plane().setFromNormalAndCoplanarPoint(normal,startOrigin);
   const arcCenter=handles[key].arcCenter;
   const pointerAngle=ev=>{
    if(arcCenter)return Math.atan2(ev.clientY-startScreen.y-arcCenter[1],ev.clientX-startScreen.x-arcCenter[0]);
    caster.setFromCamera(new T.Vector2((ev.clientX-rect.left)/rect.width*2-1,-(ev.clientY-rect.top)/rect.height*2+1),camera);
    const hit=caster.ray.intersectPlane(plane,new T.Vector3());if(!hit)return null;
    const v=hit.sub(startOrigin);return Math.atan2(v.dot(ring.b),v.dot(ring.a));
   };
   let lastAngle=isRotation(key)?pointerAngle(e):null,turn=0,delta=0,moved=false;A.setOrbit(false);node.setPointerCapture(e.pointerId);overlay.classList.add('dragging');
   const move=ev=>{if(ev.pointerId!==e.pointerId)return;if(!moved&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<3)return;moved=true;
    let hit=null;if(isRotation(key)){const a=pointerAngle(ev);if(a===null||lastAngle===null)return;let step=a-lastAngle;while(step>Math.PI)step-=Math.PI*2;while(step<-Math.PI)step+=Math.PI*2;turn+=step;lastAngle=a;const raw=turn*180/Math.PI;delta=ev.shiftKey?Math.round(raw*10)/10:Math.round(raw/15)*15;}
    else{delta=Math.round(((ev.clientX-e.clientX)*vx+(ev.clientY-e.clientY)*vy)/norm*1000);if(key==='z'){delta=Math.max(minDelta,Math.min(maxDelta,delta));if(!ev.shiftKey){const result=S.elevation(startBottom+delta,targets,Math.min(50,12000/Math.max(1,len)));delta=result.bottom-startBottom;hit=result.hit;}}else if(!ev.shiftKey)delta=Math.round(delta/10)*10;}
    try{D.transformFurniture(list,key==='z'?{dz:delta}:isRotation(key)?{angle:delta,pivot,rotationAxis:rotationAxis(key),plan:A.plan(),furniture:A.furniture()}:{[key==='x'?'dx':'dy']:delta});}catch{return;}
    const options=key==='z'?{dz:delta}:isRotation(key)?{angle:delta,pivot,rotationAxis:rotationAxis(key),plan:A.plan(),furniture:A.furniture()}:{[key==='x'?'dx':'dy']:delta},next=D.transformFurniture(list,options),byId=new Map(next.map(f=>[f.id,f]));
    for(const row of models){const after=byId.get(row.model.userData.fid),before=list.find(f=>f.id===after.id);row.model.position.copy(row.position);row.model.quaternion.copy(row.quaternion);row.model.scale.copy(row.scale);if(before.pose3D||after.pose3D||isRotation(key)&&key!=='rotate'){row.model.updateMatrix();row.model.applyMatrix4(R.previewMatrix(T,before,after,A.plan(),A.furniture(),A.wx,A.wz));}else{row.model.position.add(new T.Vector3((after.cx-before.cx)/1000,key==='z'?delta/1000:0,(after.cy-before.cy)/1000));if(isRotation(key))row.model.rotateY(-delta*Math.PI/180);}}

    origin.copy(startOrigin);if(!isRotation(key))origin.addScaledVector(direction,delta/1000);input.value=key==='z'?Number((startBottom+delta).toFixed(2)):delta;status.textContent=hit?t('底部贴合 ','Bottom aligned: ')+hit.name:(delta>0?'+':'')+Number(delta.toFixed(2))+(isRotation(key)?'°':' mm')+' · '+t('松手应用','Release to apply');A.invalidate();
   };
   const finish=ok=>{if(!gesture)return;gesture=null;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);window.removeEventListener('blur',cancel);node.removeEventListener('lostpointercapture',cancel);document.removeEventListener('keydown',escape,true);if(node.hasPointerCapture(e.pointerId))node.releasePointerCapture(e.pointerId);models.forEach(row=>{row.model.position.copy(row.position);row.model.quaternion.copy(row.quaternion);row.model.scale.copy(row.scale);});origin.copy(startOrigin);A.setOrbit(oldEnabled);overlay.classList.remove('dragging');
    if(ok&&moved&&Math.abs(delta)>1e-8){if(A.planId()!==planId||JSON.stringify(items())!==original)A.error(t('物品已变化，请重新操作','Selection changed; try again'));else apply(key,key==='z'?startBottom+delta:delta);}refresh(true);A.invalidate();
   },up=ev=>{if(ev.pointerId===e.pointerId){move(ev);finish(true);}},cancel=()=>finish(false),escape=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();finish(false);}};
   gesture={finish};window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cancel);window.addEventListener('blur',cancel);node.addEventListener('lostpointercapture',cancel);document.addEventListener('keydown',escape,true);
  }
  for(const [key,h]of Object.entries(handles)){h.group.onpointerdown=e=>start(key,e);h.group.onclick=e=>{e.stopPropagation();setAxis(key);};h.group.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();setAxis(key);input.focus();}else if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();setAxis(key);const d=(e.key==='ArrowUp'?1:-1)*(isRotation(key)?15:10);apply(key,key==='z'?lowest(items())+d:d);}e.stopPropagation();};}
  function cancel(){gesture?.finish(false);}
  function setSelection(next){cancel();const changed=JSON.stringify(ids)!==JSON.stringify(next);ids=[...next];if(changed){axis='z';editing=false;dockSide=null;dock.hidden=true;details.hidden=true;more.setAttribute('aria-expanded','false');}refresh();A.invalidate();}
  function update(visible){
   const list=items(),models=A.models(ids);shown=visible&&stage.classList.contains('is3d')&&!stage.classList.contains('animating')&&ready(list)&&models.length===list.length&&list.every(A.visible);overlay.hidden=!shown;if(!shown){cancel();return;}
   const box=new T.Box3();models.forEach(model=>box.union(new T.Box3().setFromObject(model)));if(box.isEmpty()){overlay.hidden=true;return;}
   if(!gesture){const pivot=groupPivot(list);origin=new T.Vector3(A.wx(pivot[0]),(box.min.y+box.max.y)/2,A.wz(pivot[1]));}
   screen=project(origin);if(screen.z< -1||screen.z>1){overlay.hidden=true;cancel();return;}
   const r=stage.getBoundingClientRect();svg.style.left=screen.x-r.left+'px';svg.style.top=screen.y-r.top+'px';
   const depth=-origin.clone().applyMatrix4(camera.matrixWorldInverse).z;
   const worldPerPixel=2*depth/(camera.projectionMatrix.elements[5]*A.rect().height);
   const scale=Math.min(worldPerPixel,(depth-camera.near)/176);
   const local=p=>{const v=project(p);return [v.x-screen.x,v.y-screen.y];},n=v=>Number(v.toFixed(2));
   if(!gesture){
    const towardCamera=camera.position.clone().sub(origin).normalize();
    const alignments=Object.entries(axes).map(([key,direction])=>[key,towardCamera.dot(direction)]);
    const facing=alignments.find(([key,cosine])=>Math.abs(cosine)>(depthAxis?.key===key ? .92 : .95));
    depthAxis=facing?{key:facing[0],toward:facing[1]>0}:null;
    detachedRings=!!depthAxis||alignments.some(([,cosine])=>ringFacing(detachedRings,Math.abs(cosine)));
   }
   center.setAttribute('display',depthAxis?'none':'inline');
   // A common world-space radius joins all three quarter arcs to the same
   // positive-axis tripod. Project the cone faces, not screen-flat triangles.
   const axisTips=Object.fromEntries(Object.entries(axes).map(([key,direction])=>[key,local(origin.clone().addScaledVector(direction,scale*88))]));
   for(const key of ['x','y','z']){const h=handles[key],direction=axes[key],endOn=depthAxis?.key===key;
    h.end.setAttribute('display',endOn?'inline':'none');
    for(const part of [h.hit,h.line,h.tip])part.setAttribute('display',endOn?'none':'inline');
    if(endOn){
     const toward=depthAxis.toward;
     h.group.dataset.depthDirection=toward?'toward':'away';
     h.dot.setAttribute('display',toward?'inline':'none');
     h.cross.setAttribute('display',toward?'none':'inline');
     h.endTitle.textContent=toward?t('正轴指向你，向上拖动靠近','Positive axis points toward you. Drag up to move closer.'):t('正轴背向你，向上拖动靠近','Positive axis points away from you. Drag up to move closer.');
     h.dragVector=[0,toward?-100:100];
     const otherTips=Object.entries(axisTips).filter(([axis])=>axis!==key).map(([,p])=>p);
     const [lx,ly]=[[15,15],[-15,15],[15,-15],[-15,-15]].find(([x,y])=>otherTips.every(([px,py])=>x*px+y*py<15*Math.hypot(px,py)))||[15,15];
     h.text.setAttribute('x',lx);h.text.setAttribute('y',ly+4);
     continue;
    }
    delete h.group.dataset.depthDirection;
    h.dragVector=null;
    const [x,y]=axisTips[key];
    const len=Math.hypot(x,y)||1,ux=x/len,uy=y/len;
    const perpendicular=key==='z'?axes.x:axes.z,other=new T.Vector3().crossVectors(direction,perpendicular),base=origin.clone().addScaledVector(direction,scale*70);
    const baseScreen=local(base);
    const shaftStart=depthAxis?Math.min(12,Math.hypot(...baseScreen)) : 0;
    h.hit.setAttribute('d','M'+n(x*.68)+' '+n(y*.68)+' L'+n(x)+' '+n(y));
    h.line.setAttribute('d','M'+n(ux*shaftStart)+' '+n(uy*shaftStart)+' L'+baseScreen.map(n).join(' '));
    const rim=Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return local(base.clone().addScaledVector(perpendicular,Math.cos(a)*scale*5).addScaledVector(other,Math.sin(a)*scale*5));});
    h.faces.forEach((face,i)=>{const a=rim[i],b=rim[(i+1)%8];face.setAttribute('d','M'+n(x)+' '+n(y)+' L'+a.map(n).join(' ')+' L'+b.map(n).join(' ')+' Z');face.style.filter='brightness('+(0.7+0.35*(1+Math.cos(i*Math.PI/4-.7))/2)+')';});h.text.setAttribute('x',n(x+ux*11));h.text.setAttribute('y',n(y+uy*11+4));
   }
   let ringRow;
   if(detachedRings){
    const b=arrows.getBBox(),bounds={left:screen.x+b.x-9,right:screen.x+b.x+b.width+9,top:screen.y+b.y-9,bottom:screen.y+b.y+b.height+9};
    ringRow=toolbarPosition(r,bounds,{width:138,height:32},'bottom');
   }
   for(const [index,key] of ['rotate-x','rotate-y','rotate'].entries()){
    const ring=rings[key],h=handles[key];
    h.arcCenter=ringRow?[ringRow.left+23+index*46-screen.x,ringRow.top+25-screen.y]:null;
    const points=Array.from({length:33},(_,i)=>{
     const a=i/32*Math.PI/2;
     if(h.arcCenter)return [h.arcCenter[0]+22*Math.cos(a-3*Math.PI/4),h.arcCenter[1]+22*Math.sin(a-3*Math.PI/4)];
     return local(origin.clone().addScaledVector(ring.a,Math.cos(a)*scale*ring.radius).addScaledVector(ring.b,Math.sin(a)*scale*ring.radius));
    });
    const path=points.map((p,i)=>(i?'L':'M')+p.map(n).join(' ')).join(' ');
    for(const node of [h.hit,h.line,h.shine])node.setAttribute('d',path);
    h.label.setAttribute('display',h.arcCenter?'inline':'none');
    if(h.arcCenter){h.label.setAttribute('x',n(h.arcCenter[0]));h.label.setAttribute('y',n(h.arcCenter[1]));}
    h.group.dataset.arcDegrees='90';h.group.dataset.projection=h.arcCenter?'screen':'world';
   }
   const corners=[];for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])corners.push(project(new T.Vector3(x,y,z)));const object={left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),top:Math.min(...corners.map(p=>p.y)),bottom:Math.max(...corners.map(p=>p.y))};overlay.dataset.selectionBounds=JSON.stringify(object);
   // Pin a clear side of the whole tripod, including arrow labels and hit
   // margins. Keep that side until it cannot fit; changing axes never flips it.
   if(!editing)return;const box2=svg.getBBox(),bounds={left:screen.x+box2.x-10,right:screen.x+box2.x+box2.width+10,top:screen.y+box2.y-10,bottom:screen.y+box2.y+box2.height+10},size=dock.getBoundingClientRect(),position=toolbarPosition(r,bounds,size,dockSide);dockSide=position.side;dock.dataset.side=dockSide;dock.style.left=(position.left-r.left)+'px';dock.style.top=(position.top-r.top)+'px';

  }
  return {setSelection,cancel,update,dragging:()=>!!gesture,dispose(){cancel();overlay.remove();}};
 }
 root.FurnishSceneTransform={create,toolbarPosition,ringFacing};if(typeof module!=='undefined')module.exports=root.FurnishSceneTransform;
})(typeof globalThis==='undefined'?this:globalThis);
