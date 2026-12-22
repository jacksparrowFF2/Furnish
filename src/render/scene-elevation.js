/* Temporary orthographic camera and screen-space dimensions. */
(function(root){
'use strict';
function create({T,OrbitControls,stage,canvas,wx,wz,tr,invalidate,change,available,selectedVisible}){
 const E=root.FurnishWallElevation,button=document.querySelector('#vElevation'),toggle=document.querySelector('#vGaps');
 const bar=document.createElement('div'),layer=document.createElement('div');
 bar.className='wall-view-bar';bar.hidden=true;layer.className='wall-view-gaps';
 bar.innerHTML=`<select aria-label="${tr('选择墙面','Wall face')}"></select><label>${tr('墙前范围','Depth')} <select data-depth><option>300</option><option>600</option><option selected>1200</option><option>2400</option></select> mm</label><button class="btn" data-fit>${tr('适应墙面','Fit wall')}</button><button class="btn" data-exit>${tr('返回透视','Perspective')}</button>`;
 stage.append(layer,bar);
 const list=bar.querySelector('select'),depth=bar.querySelector('[data-depth]');
 let face,faces,controls,span,show=true,cache,key,viewPlan,projection,z;
 const plan=()=>FurnishProject.effectivePlan(PLAN,state);
 const clear=()=>{cache=null;key=projection=null;if(layer.childElementCount)layer.replaceChildren();};
 const limit=()=>Number(depth.value);
 function world(u,z){
  const v=u*E.right(face);
  return new T.Vector3(wx(face.axis?face.position:v),z/1000,wz(face.axis?v:face.position));
 }
 function resize(){
  if(!face)return;
  const h=span/2,w=h*canvas.clientWidth/Math.max(canvas.clientHeight,1),cam=controls.object;
  Object.assign(cam,{left:-w,right:w,top:h,bottom:-h,near:10-limit()/1000,far:10.06});
  cam.updateProjectionMatrix();invalidate();
 }
 function fit(){
  face=faces[list.selectedIndex];clear();
  const height=FurnishProject.ceilingHeight(state),aspect=canvas.clientWidth/Math.max(canvas.clientHeight,1);
  span=Math.max(height/1000*1.35,(face.hi-face.lo)/1000*1.22/aspect);
  const cam=controls.object;
  controls.target.copy(world(E.right(face)*(face.lo+face.hi)/2,height/2));
  cam.position.copy(controls.target);cam.position[face.axis?'x':'z']+=face.side*10;
  cam.zoom=1;resize();controls.update();cam.updateMatrixWorld();change(true);
 }
 function exit(){
  if(!face)return;
  controls.dispose();controls=face=null;bar.hidden=true;clear();
  button.classList.remove('on');button.setAttribute('aria-pressed','false');change(false);
 }
 function enter(p){
  if(!available())return;
  faces=FurnishWallFinish.faces(plan()).filter(f=>!f.cross);
  if(!faces.length)return toast(tr('当前户型没有可用的墙面','No wall faces available'));
  viewPlan=PLAN.id;
  const f=selItems()[0],target=p||(f&&[f.cx,f.cy]);
  const initial=target&&E.nearest(faces,target)||faces.find(v=>v.roomId===ui.sel?.id)||faces[0];
  list.replaceChildren(...faces.map((v,i)=>new Option(`${v.roomName||v.roomId} · ${i+1} · ${Math.round(v.hi-v.lo)} mm`,i)));
  list.selectedIndex=faces.indexOf(initial);
  controls=new OrbitControls(new T.OrthographicCamera(),canvas);
  controls.enableRotate=false;controls.minZoom=.3;controls.maxZoom=60;
  controls.mouseButtons.LEFT=T.MOUSE.PAN;controls.touches.ONE=T.TOUCH.PAN;
  controls.addEventListener('change',()=>invalidate());
  bar.hidden=false;button.classList.add('on');button.setAttribute('aria-pressed','true');fit();
 }
 button.onclick=()=>face?exit():enter();
 list.onchange=bar.querySelector('[data-fit]').onclick=fit;
 depth.onchange=()=>{clear();resize();change(true);};
 bar.querySelector('[data-exit]').onclick=exit;
 toggle.onclick=()=>{show=!show;toggle.classList.toggle('on',show);toggle.setAttribute('aria-pressed',String(show));clear();invalidate();};
 function edit(dir,gap,ids){
  if(!face)return editDirectionalDistance(dir);
  const before=snap(),wall=face,range=limit();
  const apply=()=>{
   try{
    if(face!==wall||PLAN.id!==viewPlan||range!==limit()||snap()!==before)throw Error(tr('方案或墙面已改变，请重新测量','View changed. Measure again.'));
    if(ids.some(id=>furnitureLocked(getF(id))))throw Error(tr('选中物体已锁定','Selection locked'));
    const value=document.querySelector('#wall-gap-input').valueAsNumber;
    const moved=E.place(face,plan(),state,ids,range,dir,value);
    if(moved.length)mutate(()=>{for(const f of moved)state.furniture[state.furniture.findIndex(v=>v.id===f.id)]=f;});
    return true;
   }catch(e){document.querySelector('#wall-gap-error').textContent=e.message;return false;}
  };
  openDialog({floating:true,title:tr('编辑立面净距','Edit elevation clearance'),body:`<p>${esc(gap.name)} · ${tr('沿墙面投影量取，保持进深','Projected onto wall, depth unchanged')}</p><label>${tr('目标净距','Clearance')} (mm)<input id="wall-gap-input" type="number" min="0" max="20000" step="any" value="${+gap.distance.toFixed(3)}"></label><p id="wall-gap-error" role="alert" class="project-error"></p>`,actions:[{label:tr('取消','Cancel')},{label:tr('应用距离','Apply distance'),cls:'primary',fn:apply}],onOpen:()=>{
   const input=document.querySelector('#wall-gap-input');input.select();input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();document.querySelector('#dlgActions .primary').click();}};
  }});
 }
 const directions=()=>({l:tr('左','Left'),r:tr('右','Right'),t:tr('上','Up'),b:tr('下','Down')});
 function openDistances(){
  if(!face)return false;
  const ids=selIds(),rows=E.gaps(face,plan(),state.furniture,ids,limit());
  const locked=selItems().some(f=>furnitureLocked(f));
  const grid=Object.entries(directions()).map(([dir,label])=>{
   const g=rows[dir];
   const text=g?label+' '+(+g.distance.toFixed(1))+' mm · '+g.name:label+' —';
   return `<button class="btn" data-wall-direction="${dir}" ${!g||locked?'disabled':''}>${esc(text)}</button>`;
  }).join('');
  const panel=mountFabEditor('distance',tr('立面四向净距','Elevation clearances'),
   `<p class="measurement-basis">${tr('按墙面投影量取。上下量到相邻物体、原顶或完成地面。左右量到相邻物体或墙面边界。','Projected onto the wall. Measured to adjacent objects, wall ends, finished floor or structural ceiling.')}</p><div class="fab-distance-grid">${grid}</div>`);
  for(const b of panel.querySelectorAll('[data-wall-direction]'))b.onclick=()=>{
   const dir=b.dataset.wallDirection;closeFabEditor();edit(dir,rows[dir],ids);
  };
  panel.querySelector('button[data-wall-direction]:enabled')?.focus({preventScroll:true});
  return true;
 }
 function update(camera,hidden){
  button.disabled=!available();toggle.disabled=!available();
  const members=selItems(),ids=members.map(f=>f.id);
  if(!show||hidden||!ids.length||!ids.every(selectedVisible)){clear();return;}
  const signature=JSON.stringify([ids,face?.wallId,ui.layers.furn,face?null:clearanceOptions(members)]);
  if(key!==signature){
   key=signature;projection=null;
   const currentPlan=plan();
   z=face?0:Math.max(...members.map(f=>FurnishDesign.furnitureVerticalBounds(f,currentPlan,state.furniture)?.top??0))/1000;
   cache=face?E.gaps(face,currentPlan,state.furniture,ids,limit()):directionalMeasurements(members);
  }
  const width=canvas.clientWidth,height=canvas.clientHeight;
  const next=JSON.stringify([width,height,camera.matrixWorld.elements,camera.projectionMatrix.elements,document.documentElement.lang]);
  if(projection===next)return;
  projection=next;
  const project=p=>{
   const q=(face?world(...p):new T.Vector3(wx(p.x),z,wz(p.y))).project(camera);
   return {x:(q.x+1)*width/2,y:(1-q.y)*height/2,visible:q.z>=-1&&q.z<=1};
  };
  const labels=face?directions():measurementDirectionNames(members);
  const used=[],fragment=document.createDocumentFragment();
  for(const [dir,g] of Object.entries(cache)){
   if(!g)continue;
   const a=project(g.a),b=project(g.b);
   if(!a.visible||!b.visible||Math.max(a.x,b.x)<0||Math.min(a.x,b.x)>width||Math.max(a.y,b.y)<0||Math.min(a.y,b.y)>height)continue;
   const line=document.createElement('i'),label=document.createElement('button');
   const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
   Object.assign(line.style,{left:a.x+'px',top:a.y+'px',width:len+'px',transform:'rotate('+Math.atan2(dy,dx)+'rad)'});
   let x=(a.x+b.x)/2,y=(a.y+b.y)/2;
   if(len<100){
    const side=dir==='l'||dir==='r';
    if(side)y+=dir==='l'?-28:28;else x+=dir==='t'?56:-56;
   }
   x=Math.max(53,Math.min(width-53,x));y=Math.max(face?68:20,Math.min(height-48,y));
   for(let i=0;i<4&&used.some(p=>Math.abs(p.x-x)<104&&Math.abs(p.y-y)<30);i++)y+=y>height-80?-31:31;
   used.push({x,y});label.style.left=x+'px';label.style.top=y+'px';label.dataset.gap=dir;
   label.textContent=labels[dir]+' '+(+g.distance.toFixed(1))+' mm';
   label.title=(face?g.name:measurementReferenceName(g))+' · '+tr('点击调整净距','Edit clearance');
   label.onclick=()=>edit(dir,g,ids);fragment.append(line,label);
  }
  layer.replaceChildren(fragment);
 }
 return {get controls(){return controls;},get face(){return face;},enter,exit,resize,clear,update,openDistances,
  projectPoint(p){if(!face)return p;const q=p.clone();q[face.axis?'x':'z']=face.axis?wx(face.position):wz(face.position);return q;},
  sync(){if(face&&viewPlan!==PLAN.id)exit();clear();}};
}
root.FurnishSceneElevation={create};
})(globalThis);
