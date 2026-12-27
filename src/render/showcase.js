/* Read-only architectural model. Borrow production buffers, never their materials,
   transforms, scene graph, camera, or saved visibility flags. */
(function(root){
'use strict';
const groups={structure:['建筑结构','Architecture'],cabinet:['定制柜体','Cabinetry'],furniture:['成品家具','Furniture'],device:['家用电器','Appliances'],light:['灯具','Lights'],decor:['软装用品','Decor'],panel:['插座开关','Outlets']};
function categories(library){
 const byType=new Map();
 for(const {cat,items} of library){
  const key=({'电器':'device','灯具':'light','柜体搭建':'cabinet','厨房':'cabinet','阳台柜':'cabinet','门 · 隔断':'structure','布艺':'decor','装饰':'decor','囤货用品':'decor','衣物':'decor','生活用品':'decor','厨房锅具':'decor'})[cat];
  if(key)for(const [type] of items)byType.set(type,key);
 }
 return f=>{
  if(root.FurnishElectrical.panel(f))return 'panel';
  if(['window-lining','art-glass','pipe-box'].includes(root.FurnishProducts.definition(f)?.family))return 'structure';
  if(f.cabinet||f.kitchen)return 'cabinet';
  return byType.get(f.type)||'furniture';
 };
}
function fit(T,bounds,direction,aspect){
 const target=bounds.getCenter(new T.Vector3()),right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),direction).normalize();
 const up=new T.Vector3().crossVectors(direction,right).normalize();
 let half=0;
 for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
  const p=new T.Vector3(x,y,z).sub(target);
  half=Math.max(half,Math.abs(p.dot(right))/aspect,Math.abs(p.dot(up)));
 }
 return {target,half:Math.max(.5,half*1.09)};
}
function placeLabel(x,y,w,h,width,height,used){
 for(const [dx,dy] of [[0,0],[0,-h-5],[0,h+5],[-w*.6,0],[w*.6,0]]){
  const left=x+dx-w/2,top=y+dy-h/2;
  if(left<4||top<4||left+w>width-4||top+h>height-4)continue;
  if(used.some(r=>left<r.left+r.w+4&&left+w+4>r.left&&top<r.top+r.h+4&&top+h+4>r.top))continue;
  const rect={left,top,w,h};used.push(rect);return rect;
 }
}
// Clip in camera space before dividing by depth. Keep the same segments
// for the visible overlay, pointer picking and the exported PNG.
function projectRoute(points,camera,w,h){
 const view=points.map(p=>p.clone().applyMatrix4(camera.matrixWorldInverse));
 const screen=p=>{
  const v=p.clone().applyMatrix4(camera.projectionMatrix);
  return [(1+v.x)*w/2,(1-v.y)*h/2];
 };
 const segments=[];
 for(let i=1;i<view.length;i++){
  const a=view[i-1],b=view[i],dz=b.z-a.z;
  let lo=0,hi=1;
  if(dz===0){if(-a.z<camera.near||-a.z>camera.far)continue;}
  else{
   const near=(-camera.near-a.z)/dz,far=(-camera.far-a.z)/dz;
   lo=Math.max(0,Math.min(near,far));hi=Math.min(1,Math.max(near,far));
   if(lo>hi)continue;
  }
  segments.push([screen(a.clone().lerp(b,lo)),screen(a.clone().lerp(b,hi))]);
 }
 return {segments,ends:[view[0],view.at(-1)].map(p=>-p.z>=camera.near&&-p.z<=camera.far?screen(p):null)};
}
function routeDistance(segments,x,y){
 let best=Infinity;
 for(const [[a,b],[c,d]] of segments){
  const u=c-a,v=d-b,t=Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v||1)));
  best=Math.min(best,Math.hypot(x-a-t*u,y-b-t*v));
 }
 return best;
}
function open({visit,tourFrame,wx,wz,T,Controls,renderer,effects,environment,architecture,floor,furniture,items,rooms,library,tr,restore,cut}){
 const dialog=document.createElement('dialog');
 dialog.id='showcase';
 dialog.setAttribute('aria-label',tr('建筑沙盘与白模','Architectural model'));
 const options=entries=>entries.map(([key,zh,en])=>'<option value="'+key+'">'+tr(zh,en)+'</option>').join('');
 const modes=[['model','彩色沙盘','Model'],['grey','分层灰模','Clay'],['white','纯白模型','White'],['shell','建筑白模','White shell']];
 const backgrounds={mist:0xedf0f2,sand:0xf2ede5,slate:0x303840};
 dialog.innerHTML=`
  <header><strong>${tr('建筑沙盘','Scale model')}</strong>
  <div class="sc-tabs">${modes.map(([key,zh,en])=>'<button data-sc="'+key+'">'+tr(zh,en)+'</button>').join('')}</div>
  <div class="sc-actions"><button data-action="focus" aria-pressed="false">${tr('专注图面','Focus view')}</button>
  <button data-action="exit">${tr('返回实景','Back to scene')}　Esc</button></div></header>
  <div class="sc-frame"><canvas></canvas><span class="sc-loading" aria-hidden="true">${tr('正在准备画面…','Preparing view…')}</span><div class="sc-labels"></div>
  <div class="sc-zoom"><button data-action="fit">${tr('全屋','Fit all')}</button><button data-action="top">${tr('俯视','Top')}</button><button data-action="save">PNG ↓</button></div>
  <details><summary>${tr('分类显示','Layers')}</summary>${Object.entries(groups).map(([k,v])=>'<label><input type="checkbox" value="'+k+'" '+(['panel','light'].includes(k)?'':'checked')+'>'+tr(...v)+'</label>').join('')}</details>
  </div><footer>
  <label>${tr('投影','Projection')}<select name="lens">${options([['ortho','正交','Orthographic'],['perspective','透视','Perspective']])}</select></label>
  <label>${tr('墙体','Walls')}<select name="walls">${options([['low','低墙','Low'],['auto','自动避让','Automatic'],['full',cut===2.8?'全高':'沿用剖切',cut===2.8?'Full':'Current cut']])}</select></label>
  <label>${tr('背景','Backdrop')}<select name="bg">${options([['mist','雾灰','Mist'],['sand','暖白','Sand'],['slate','深灰','Slate']])}</select></label>
  <label>${tr('标签','Labels')}<select name="labels">${options([['none','隐藏','Off'],['name','房间名称','Rooms'],['area','名称与面积','Area'],['issues','待核对','Review']])}</select></label>
  <label>${tr('画质','Quality')}<select name="quality">${options([['balanced','均衡','Balanced'],['fast','流畅','Fast'],['high','高清','High']])}</select></label>
  </footer>`;
 const q=s=>dialog.querySelector(s),canvas=q('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 const field=name=>q('select[name="'+name+'"]').value;
 const scene=new T.Scene(),bounds=new T.Box3(),entries=[],owned=new Set(),cache=new Map();
 const own=o=>{owned.add(o);return o;};
 const light=new T.DirectionalLight(0xfff3de,2.05);
 scene.add(new T.HemisphereLight(0xfffdf9,0xc6d0de,1.66),light,light.target);
 const plane=new T.Plane(new T.Vector3(0,-1,0),.92);
 let camera,controls,frame,timer,mode='model',dirtyShadow=true,closed=false;
 function close(){
  if(closed)return;closed=true;stop();
  cancelAnimationFrame(frame);clearTimeout(timer);controls?.dispose();
  clearInterval(reviewTimer);observer.disconnect();dialog.close();dialog.remove();
  for(const resource of owned)resource.dispose();
  light.shadow.dispose();renderer.renderLists.dispose();
  restore();
 }
 const observer=new ResizeObserver(()=>{if(camera){projection();request();}});
 function finish(source,role,clip){
  const glass=source.transparent&&source.opacity<.95||source.transmission>0;
  const original=mode==='model'||mode==='shell'&&role==='item';
  const key=[original?'color':mode,role,clip,source.id].join('/');
  if(cache.has(key))return cache.get(key);
  const m=own(new T.MeshStandardMaterial());
  for(const k of ['side','transparent','opacity','alphaMap','alphaTest','depthWrite','polygonOffset','polygonOffsetUnits','polygonOffsetFactor','visible','flatShading'])m[k]=source[k];
  if(original){
   if(source.color)m.color.copy(source.color);
   for(const k of ['map','vertexColors','roughnessMap','metalnessMap','normalMap','bumpMap','bumpScale','emissiveMap','emissiveIntensity'])if(source[k]!=null)m[k]=source[k];
   if(source.normalScale)m.normalScale.copy(source.normalScale);
   if(source.emissive)m.emissive.copy(source.emissive);
   m.roughness=source.roughness??.82;m.metalness=source.metalness??0;
   // Use neutral room reflections in the model, without daylight shader hooks.
   if(role==='floor'&&source.userData.tileFinish)m.roughness=Math.max(.32,m.roughness);
   if(role==='wall'&&!glass&&!m.map&&!m.metalness)m.roughness=Math.max(.78,m.roughness);
   if(m.metalness>.1||m.roughness<.55){m.envMap=environment;m.envMapIntensity=Math.min(source.envMapIntensity??.55,m.metalness>.45?.85:.38);}
  }else{
   m.color.setHex(glass?0xc4d5d9:mode!=='grey'?0xf4f3ef:role==='floor'?0xb8bec2:role==='wall'?0xd4d9db:0xf3f0ea);
   m.roughness=.84;
   if(source.alphaTest>0&&source.map){m.map=source.map;}
   if(source.emissive?.getHex()){m.emissive.setHex(0xfff5db);m.emissiveIntensity=.14;}
  }
  if(source.transmission>0){m.transparent=true;m.opacity=.25;m.depthWrite=false;}
  if(clip){m.clippingPlanes=[plane];m.clipShadows=true;}
  cache.set(key,m);return m;
 }
 // Shadow follows the footprint, not the roof silhouette. Two blur scales
 // give the contact edge and the wider penumbra different falloffs.
 function baseShadow(center,span){
  const mask=document.createElement('canvas'),soft=document.createElement('canvas');
  const n=1024,scale=n/span;
  mask.width=mask.height=soft.width=soft.height=n;
  const c=mask.getContext('2d'),d=soft.getContext('2d');
  c.setTransform(scale,0,0,scale,n/2-center.x*scale,n/2-center.z*scale);
  c.lineWidth=2/scale;
  for(const part of base.children){
   const g=part.geometry.parameters;
   if(g.shapes){
    for(const shape of [g.shapes].flat()){
     c.beginPath();
     for(const ring of [shape,...shape.holes]){
      ring.getPoints().forEach(({x,y},i)=>c[i?'lineTo':'moveTo'](x+part.position.x,-y+part.position.z));c.closePath();
     }
     c.fill('evenodd');c.stroke();
    }
   }else c.fillRect(part.position.x-g.width/2,part.position.z-g.depth/2,g.width,g.depth);
  }
  for(const [blur,alpha,x,y] of [[15,.20,8,11],[4,.18,1,3]]){
   d.filter='blur('+blur+'px)';d.globalAlpha=alpha;d.drawImage(mask,x,y);
  }
  const texture=own(new T.CanvasTexture(soft));
  const ground=new T.Mesh(own(new T.PlaneGeometry(span,span)),own(new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false})));
  ground.rotation.x=-Math.PI/2;ground.position.set(center.x,baseY-.01,center.z);base.add(ground);
 }
 const slab=own(new T.MeshStandardMaterial({color:0xc1bdb6,roughness:.94}));
 const base=new T.Group();scene.add(base);
 // Use the same polygons as the floor (including thresholds and voids).
 function foundation(o,wall){
  const shapes=o.geometry.parameters?.shapes;
  if(!wall&&!shapes)return;
  const box=new T.Box3().setFromObject(o);
  if(wall&&box.min.y>.002)return;
  const depth=Math.max(.005,box.min.y-baseY-.001);
  const g=own(wall?new T.BoxGeometry(box.max.x-box.min.x,depth,box.max.z-box.min.z):
    new T.ExtrudeGeometry(shapes,{depth,bevelEnabled:false}).rotateX(-Math.PI/2));
  const part=new T.Mesh(g,slab);
  if(wall)part.position.set((box.min.x+box.max.x)/2,baseY+depth/2,(box.min.z+box.max.z)/2);
  else part.position.set(o.matrixWorld.elements[12],baseY,o.matrixWorld.elements[14]);
  part.castShadow=true;base.add(part);
 }
 const baseY=Math.min(0,new T.Box3().setFromObject(floor).min.y)-.17;
 function collect(group,kind,role,trim=false){
  group.updateWorldMatrix(true,true);
  const body=role==='item'?new T.Box3().setFromObject(group):null;
  const elevated=body&&kind!=='light'&&body.min.y>plane.constant?body.getCenter(new T.Vector3()):null;
  group.traverseVisible(o=>{
   if(!o.isMesh||o.userData.ceiling||o.userData.layerObject?.startsWith('roomCeiling:'))return;
   const wall=role==='wall'&&o.userData.recessWall&&o.geometry.type==='BoxGeometry';
   if(visit?.eye){
    if(role==='floor'||o.material.transparent&&o.material.opacity<.5)return;
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    const box=o.isInstancedMesh?new T.Box3().setFromObject(o):o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    bounds.union(box);
    if(box.max.y>.25&&box.min.y<2.2)entries.push({box,id:group.userData.fid,kind});
    return;
   }
   if(wall||o.userData.floor)foundation(o,wall);
   const mesh=o.isInstancedMesh?own(new T.InstancedMesh(o.geometry,slab,o.count)):new T.Mesh(o.geometry,slab);
   if(o.isInstancedMesh){mesh.instanceMatrix.copy(o.instanceMatrix);mesh.instanceColor=o.instanceColor?.clone()||null;}
   mesh.matrixAutoUpdate=false;mesh.matrix.copy(o.matrixWorld);mesh.renderOrder=o.renderOrder;
   mesh.receiveShadow=true;mesh.castShadow=o.castShadow||wall;
   scene.add(mesh);
   const box=new T.Box3().setFromObject(mesh);bounds.union(box);
   entries.push({mesh,kind,role,wall,box,elevated,trim,source:o.material,matrix:o.matrixWorld.clone()});
  });
 }
 function model(){
  collect(floor,'structure','floor');collect(architecture,'structure','wall');
  const category=categories(library),objects=new Map(items.map(f=>[f.id,f]));
  if(furniture.visible)for(const g of furniture.children){
   const f=objects.get(g.userData.fid);if(f)collect(g,category(f),'item',root.FurnishProducts.family(f,'window-covering'));
  }
  if(bounds.isEmpty())throw Error(tr('没有可展示的模型','Empty model'));
  if(visit?.eye)return;
  bounds.expandByObject(base);
  const center=bounds.getCenter(new T.Vector3()),span=Math.max(2,bounds.getSize(new T.Vector3()).length());
  light.position.copy(center).addScaledVector(new T.Vector3(-.42,1,.32),span);
  light.target.position.copy(center);light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-span*.52,right:span*.52,top:span*.52,bottom:-span*.52,near:.05,far:span*2});
  light.shadow.camera.updateProjectionMatrix();light.shadow.normalBias=.002;light.shadow.bias=-.00004;
  if(!visit?.lines)baseShadow(center,span);
 }
 function updateModel(){
  if(visit?.eye)return;
  const visible=new Set([...dialog.querySelectorAll('input:checked')].map(i=>i.value));
  const walls=field('walls'),forward=camera.position.clone().sub(controls.target).setY(0).normalize();
  const center=bounds.getCenter(new T.Vector3()),p=new T.Vector3();
  for(const {mesh,kind,role,wall,box,elevated,trim,source,matrix} of entries){
   const near=walls==='low'||walls==='auto'&&(elevated?p.copy(elevated):box.getCenter(p)).sub(center).dot(forward)>0;
   const clip=(role==='wall'||kind==='structure'||trim)&&near;
   mesh.visible=visible.has(kind)&&!(elevated&&near)&&(!clip||box.min.y<plane.constant);
   if(!mesh.visible)continue;
   if(wall){
    mesh.matrix.copy(matrix);
    if(clip&&box.max.y>plane.constant){
     const ratio=(plane.constant-box.min.y)/(box.max.y-box.min.y);
     mesh.matrix.elements[5]*=ratio;mesh.matrix.elements[13]=(box.min.y+plane.constant)/2;
    }
    mesh.matrixWorldNeedsUpdate=true;
   }
   const material=m=>{
    const out=finish(m,role,clip&&!wall);
    if(visit?.lines){
     out.opacity=opacity[role]*(m.opacity??1);out.transparent=true;out.depthWrite=false;
    }
    return out;
   };
   mesh.material=Array.isArray(source)?source.map(material):material(source);
  }
  base.visible=!visit?.lines&&visible.has('structure');
  scene.background=new T.Color(backgrounds[field('bg')]);
  dialog.style.setProperty('--sc-bg','#'+scene.background.getHexString());
  const size=Math.min(renderer.capabilities.maxTextureSize,field('quality')==='high'?4096:field('quality')==='fast'?1024:2048);
  if(light.shadow.mapSize.x!==size){
   light.shadow.map?.dispose();light.shadow.map=null;light.shadow.mapSize.setScalar(size);
  }
  dirtyShadow=true;
 }
 // The review can finish after the model opens. Refresh badges when its result changes.
 let review;
 const reviewTimer=setInterval(()=>{
  if(field('labels')!=='issues'||!camera)return;
  const next=root.FurnishWorkflowTools?.reviewProgress();
  if(review?.status!==next?.status||review?.issues!==next?.issues){review=next;layout();}
 },500);
 const labels=rooms.map(r=>{
  const el=document.createElement('button');el.textContent=r.name;el.title=r.areaDetail;
  const sub=document.createElement('small');el.append(sub);
  q('.sc-labels').append(el);
  el.onclick=()=>frameBounds(r.bounds);
  return {r,el,sub};
 });
 function layout(){
  const used=[],type=field('labels'),w=canvas.clientWidth,h=canvas.clientHeight;
  const progress=type==='issues'?root.FurnishWorkflowTools?.reviewProgress():null;
  for(const {r,el,sub} of labels){
   el.hidden=true;if(type==='none')continue;
   const p=r.anchor.clone().project(camera);
   if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1)continue;
   sub.textContent=type==='area'?r.area:type==='issues'?(progress?.status==='ready'?
     tr('待核对 ','Review ')+progress.issues.filter(i=>!i.ignored&&(r.ids.has(i.id)||r.ids.has(i.otherId))).length:
     progress?.status==='checking'?tr('核对中','Checking'):tr('未核对','Unavailable')):'';
   el.hidden=false;
   const rect=placeLabel((p.x+1)*w/2,(1-p.y)*h/2,el.offsetWidth,el.offsetHeight,w,h,used);
   if(!rect)el.hidden=true;
   else{el.style.left=rect.left+'px';el.style.top=rect.top+'px';}
  }
 }
 const aspect=()=>Math.max(1,canvas.clientWidth)/Math.max(1,canvas.clientHeight);
 let height=1;
 function projection(){
  if(camera.isOrthographicCamera)Object.assign(camera,{top:height,bottom:-height,left:-height*aspect(),right:height*aspect()});
  else camera.aspect=aspect();
  camera.updateProjectionMatrix();
 }
 function frameBounds(box=bounds,dir=camera.position.clone().sub(controls.target).normalize()){
  const {target,half}=fit(T,box,dir,aspect()),radius=box.getSize(new T.Vector3()).length()/2;
  height=half;camera.zoom=1;
  const distance=camera.isOrthographicCamera?Math.max(radius+2,10):half/Math.tan(camera.fov*Math.PI/360)+radius*.7;
  camera.position.copy(target).addScaledVector(dir,distance);controls.target.copy(target);
  projection();controls.update();request();
 }
 const iso=()=>new T.Vector3(.48,.97,1).normalize();
 function lens(){
  const dir=camera?camera.position.clone().sub(controls.target).normalize():iso();
  controls?.dispose();
  camera=field('lens')==='ortho'?new T.OrthographicCamera(-1,1,1,-1,.02,600):new T.PerspectiveCamera(38,aspect(),.03,600);
  controls=new Controls(camera,canvas);
  controls.maxDistance=500;controls.minZoom=.15;controls.maxZoom=25;controls.minDistance=.5;
  controls.maxPolarAngle=Math.PI*(visit?.eye ? .65 : .485);
  if(visit?.eye){camera.fov=67;camera.updateProjectionMatrix();}
  controls.addEventListener('change',()=>request(true));
  frameBounds(bounds,dir);
 }
 let inMotion=false,waitingSince=0;
 function request(moving=false){
  inMotion=moving;
  if(closed)return;
  clearTimeout(timer);
  if(moving)timer=setTimeout(()=>request(),140);
  q('[data-action=save]').disabled=true;
  if(frame)return;
  frame=requestAnimationFrame(()=>{
   frame=0;
   if(closed)return;
   const shadows=renderer.shadowMap,previous=shadows.needsUpdate,exposure=renderer.toneMappingExposure;
   try{
    if(field('walls')==='auto')updateModel();
    const quality=field('quality'),aa=!inMotion&&quality!=='fast';
    if(visit?.eye){
     if(!tourFrame(camera,controls.target)){
      waitingSince||=performance.now();
      if(performance.now()-waitingSince>150000)throw Error('导览光照准备超时，请重试');
      q('[role=status]').textContent='正在准备实景光照…';
      delete dialog.dataset.ready;
      timer=setTimeout(()=>request(),100);
      return;
     }
     if(waitingSince){waitingSince=0;q('[role=status]').textContent='';}
    }else{
     renderer.toneMappingExposure=.97;
     shadows.needsUpdate=dirtyShadow;
     if(!aa||!effects().draw(scene,camera,{aoEnabled:true,smaaEnabled:quality==='high'}))renderer.render(scene,camera);
     dirtyShadow=false;
    }
    const src=renderer.domElement;
    // The main drawing buffer excludes the editor chrome. Match the
    // exported PNG aspect to the preview, even with side panels open.
    const ratio=aspect(),width=Math.min(src.width,Math.round(src.height*ratio)),height=Math.round(width/ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    ctx.drawImage(src,0,0,width,height);drawRoutes?.();layout();
    dialog.dataset.ready=mode;q('[data-action=save]').disabled=false;
   }catch(error){close();console.error(error);root.alert(error.message);}
   finally{renderer.toneMappingExposure=exposure;shadows.needsUpdate=previous;}
  });
 }
 function choose(next){
  mode=next;
  for(const b of dialog.querySelectorAll('[data-sc]'))b.setAttribute('aria-pressed',String(b.dataset.sc===mode));
  updateModel();request();
 }
 // Tour and service overlays use the independent showcase camera.
 let animation,sequence,drawRoutes,opacity={wall:.16,item:.22,floor:.45};
 function stop(){
  cancelAnimationFrame(animation);clearInterval(sequence);sequence=null;animation=null;
  if(q('[data-play]'))q('[data-play]').textContent='自动播放';
 }
 // Score sight lines as well as the standing footprint. Room label
 // anchors may sit against a wall or outside a concave passage.
 function indoorPose(r){
  const candidates=visit.eye(r);
  if(!candidates.length)return null;
  // Sample the nearest opaque surface across the field of view. Count
  // projected coverage once per ray, independent of mesh subdivision.
  const ray=new T.Ray(),hit=new T.Vector3(),nearby=r.bounds.clone().expandByScalar(.12);
  const weights=new Map(items.filter(f=>r.ids.has(f.id)).map(f=>[f.id,
   /^(washer|mini_washer|table|bed_|sofa|sink|stove|vanity|toilet$|shower)/.test(f.type)?3:1]));
  const tables=items.filter(f=>r.ids.has(f.id)&&/^table(?:_|$)/.test(f.type));
  const blockers=entries.filter(e=>nearby.intersectsBox(e.box)).map(({box,id,kind})=>({
   box,weight:['device','cabinet','furniture'].includes(kind)?weights.get(id)||0:0
  }));
  const count=48,span=Math.max(1,Math.round(Math.atan(aspect()*Math.tan(camera.fov*Math.PI/360))*count/(2*Math.PI)));
  let best=null,score=-Infinity;
  for(const point of candidates){
   const p=new T.Vector3(wx(point.x),point.z/1000,wz(point.y));
   if(blockers.some(b=>b.box.distanceToPoint(p)<.14))continue;
   ray.origin.copy(p);
   const ring=Array.from({length:count},(_,i)=>{
    const a=i*2*Math.PI/count,x=Math.cos(a),z=Math.sin(a);
    let value=0,depth=0;
    for(const slope of [.24,-.08,-.38,-.72,-1.05]){
     ray.direction.set(x,slope,z).normalize();
     let d=ray.intersectBox(r.bounds,hit)?hit.distanceTo(p)+.08:6,subject=0;
     for(const b of blockers){
      if(!ray.intersectBox(b.box,hit))continue;
      const distance=hit.distanceTo(p);
      if(distance<d){d=distance;subject=b.weight;}
     }
     if(slope===-.08)depth=d;
     value+=Math.min(d,3)*.32+subject*Math.min(1,d/1.85)-Math.max(0,.8-d)*4;
    }
    return {x,z,value,depth};
   });
   for(const [i,{x,z,depth}] of ring.entries()){
    if(depth<.82)continue;
    let value=0;
    for(let j=-span;j<=span;j++)value+=ring[(i+j+count)%count].value*(1-.8*Math.abs(j)/span);
    // A low table can occupy very few eye-level samples. Prefer seeing
    // its centre and leave space around the place settings.
    for(const f of tables){
     const dx=wx(f.cx)-p.x,dz=wz(f.cy)-p.z,d=Math.hypot(dx,dz);
     if(d>.65&&depth>d-.2)value+=85*Math.pow(Math.max(0,(dx*x+dz*z)/d),6)*Math.min(1,d/1.35);
    }
    if(value>score){
     score=value;
     best={p,t:p.clone().addScaledVector(new T.Vector3(x,tables.length?-.52:-.27,z),depth*.65)};
    }
   }
  }
  return best;
 }
 function touring(){
  const bar=q('footer'),select=document.createElement('select');
  dialog.classList.add('tour');
  dialog.setAttribute('aria-label','空间导览');
  q('.sc-tabs').remove();q('details').remove();
  q('header strong').textContent='空间导览';
  q('[name=lens]').value='perspective';q('[name=walls]').value='full';
  for(const label of bar.children)label.hidden=true;
  bar.insertAdjacentHTML('beforeend','<button data-next="-1">上一间</button><button data-next="1">下一间</button><button data-play>自动播放</button><button data-star>收藏机位</button><select aria-label="收藏机位" data-stars><option value="">收藏机位</option></select><label><input type="checkbox" data-ease>平滑过渡</label><span role="status"></span>');
  select.add(new Option('全屋鸟瞰',''));select.setAttribute('aria-label','房间');
  for(const r of rooms)select.add(new Option(r.name,r.id));
  bar.querySelector('[data-next]').after(select);
  const ease=q('[data-ease]'),stars=q('[data-stars]'),status=q('[role=status]');
  ease.checked=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pose=()=>({p:camera.position.clone(),t:controls.target.clone()});
  const memory=new Map(),favorites=[];
  let current='';
  function move(to){
   cancelAnimationFrame(animation);
   const from=pose(),start=performance.now();
   function tick(){
    const u=ease.checked?Math.min(1,(performance.now()-start)/850):1,v=u*u*(3-2*u);
    camera.position.lerpVectors(from.p,to.p,v);controls.target.lerpVectors(from.t,to.t,v);
    controls.update();request(u<1);
    if(u<1)animation=requestAnimationFrame(tick);
    else animation=null;
   }
   tick();
  }
  function go(id){
   if(current&&!animation)memory.set(current,pose());
   current=id;select.value=id;stars.value='';status.textContent='';
   const r=rooms.find(r=>r.id===id);
   if(!r){cancelAnimationFrame(animation);animation=null;frameBounds(bounds,iso());return;}
   if(memory.has(id))return move(memory.get(id));
   const point=indoorPose(r);
   if(!point){cancelAnimationFrame(animation);animation=null;status.textContent='未找到净空，已切回俯视';frameBounds(r.bounds,iso());return;}
   move(point);
  }
  select.onchange=()=>{stop();go(select.value);};
  const next=step=>{if(rooms.length)go(rooms[(select.selectedIndex-1+step+rooms.length)%rooms.length].id);};
  for(const b of bar.querySelectorAll('[data-next]'))b.onclick=()=>{stop();next(+b.dataset.next);};
  q('[data-play]').onclick=e=>{
   if(sequence){stop();sequence=null;return;}
   next(1);sequence=setInterval(()=>next(1),5000);e.target.textContent='暂停';
  };
  q('[data-star]').onclick=()=>{
   const index=favorites.push({id:current,...pose()})-1;
   stars.add(new Option((select.selectedOptions[0]?.text||'视角')+' · '+(index+1),String(index)));stars.value=String(index);
   visit.favorite(favorites[index],stars.selectedOptions[0].text);
  };
  for(const f of visit.favorites){
   stars.add(new Option(f.name,String(favorites.length)));favorites.push({id:f.id,p:new T.Vector3(...f.p),t:new T.Vector3(...f.t)});
  }
  stars.onchange=()=>{stop();const f=favorites[stars.value];if(f){current=select.value=f.id;move(f);}};
  const batch=document.createElement('button');batch.textContent='导出收藏';
  stars.after(batch);
  batch.onclick=async()=>{
   if(!favorites.length){status.textContent='请先收藏机位';return;}
   stop();
   const start=pose(),html=['<!doctype html><meta charset="utf-8"><title>空间导览</title><style>body{font:18px system-ui;margin:3% auto;width:90%}img{width:100%}section{break-after:page}</style>'];
   const locked=[...dialog.querySelectorAll('select,button,input,summary')].filter(e=>!e.disabled&&e.dataset.action!=='exit');
   locked.forEach(e=>e.inert=true);controls.enabled=false;
   try{
    for(const [i,f] of favorites.entries()){
     status.textContent=(i+1)+' / '+favorites.length;
     camera.position.copy(f.p);controls.target.copy(f.t);controls.update();request();
     do{await new Promise(resolve=>requestAnimationFrame(resolve));}while(!closed&&!dialog.dataset.ready);
     if(closed)return;
     const section=document.createElement('section'),h=document.createElement('h2'),img=new Image();
     h.textContent=stars.options[i+1].text;img.src=canvas.toDataURL('image/jpeg',.92);
     section.append(h,img);html.push(section.outerHTML);
    }
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob(html,{type:'text/html'}));link.download='Furnish-空间导览.html';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
   }finally{
    if(!closed){
     locked.forEach(e=>e.inert=false);controls.enabled=true;status.textContent='';
     camera.position.copy(start.p);controls.target.copy(start.t);controls.update();request();
    }
   }
  };
  canvas.addEventListener('pointerdown',stop);canvas.addEventListener('wheel',stop);
  for(const b of dialog.querySelectorAll('.sc-zoom button:not([data-action=save])'))b.addEventListener('click',()=>{stop();current=select.value='';});
  if(visit.room)requestAnimationFrame(()=>{if(!closed)go(visit.room);});
 }
 function engineering(){
  q('header strong').textContent='管线透视';dialog.setAttribute('aria-label','管线透视');
  q('[name=walls]').value='full';
  const panel=document.createElement('div');panel.className='sc-services';
  panel.innerHTML='<strong>管线图层</strong><select aria-label="管线类别"><option value="">全部类别</option></select><select aria-label="定位管线"><option value="">全部管线</option></select><label><input type="checkbox" data-context checked> 保留其他管线</label><div role="status"></div><label>建筑 <input type="range" min="0" max="100" value="16"></label><label>家具 <input type="range" min="0" max="100" value="22"></label><small>点击管线高亮，重复点击切换重叠线。描边宽度仅作示意。</small>';
  q('.sc-frame').append(panel);
  const [kind,line]=panel.querySelectorAll('select'),info=panel.querySelector('div');
  for(const [k,[label]] of Object.entries(visit.kinds))kind.add(new Option(label,k));
  for(const [i,input] of [...panel.querySelectorAll('input[type=range]')].entries())input.oninput=()=>{
   opacity[i?'item':'wall']=+input.value/100;updateModel();request();
  };
  const context=panel.querySelector('[data-context]');
  const services=visit.lines.map(r=>{
   const color=visit.kinds[r.kind][1],group=new T.Group(),mat=own(new T.MeshBasicMaterial({color}));
   const points=r.path.map(p=>new T.Vector3(wx(p.x),p.z/1000,wz(p.y)));
   const radius=Math.max(.015,(r.diameter||0)/2000);
   for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],delta=b.clone().sub(a);
    if(!delta.length())continue;
    const tube=new T.Mesh(own(new T.CylinderGeometry(radius,radius,delta.length(),10)),mat);
    tube.position.lerpVectors(a,b,.5);tube.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());group.add(tube);
   }
   scene.add(group);
   return {r,color,group,points};
  });
  let visible=[],selected,down;
  function filter(focus=true){
   const matches=services.filter(({r})=>!kind.value||kind.value===r.kind);
   selected=matches.find(({r})=>r.key===line.value);
   context.disabled=!selected;
   visible=selected?[...matches.filter(v=>context.checked&&v!==selected),selected]:matches;
   for(const item of services)item.group.visible=selected?item===selected:matches.includes(item);
   if(focus)frameBounds(selected?new T.Box3().setFromPoints(selected.points).expandByScalar(.45):bounds,iso());
   info.textContent=selected?visit.describe(selected.r):matches.length+' 条可定位管线';
   info.style.borderLeftColor=selected?.color||'#d9d5ce';
   request();
  }
  drawRoutes=()=>{
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   ctx.save();ctx.scale(canvas.width/w,canvas.height/h);
   ctx.lineCap='round';ctx.lineJoin='round';
   for(const item of visible){
    const {segments,ends}=projectRoute(item.points,camera,w,h);
    item.segments=segments;
    const active=item===selected,weight=active?4:selected?1.6:2.5;
    ctx.globalAlpha=!selected||active?1:.36;
    ctx.beginPath();
    for(const [[x,y],[u,v]] of segments){ctx.moveTo(x,y);ctx.lineTo(u,v);}
    ctx.strokeStyle='#ffffff';ctx.lineWidth=weight+2;ctx.stroke();
    ctx.strokeStyle=item.color;ctx.lineWidth=weight;ctx.stroke();
    if(!active)continue;
    const used=[];
    ends.forEach((end,i)=>{
     if(!end)return;
     const [x,y]=end;
     if(x<0||x>w||y<0||y>h)return;
     const p=i?item.r.path.at(-1):item.r.path[0];
     const label=(i?'终':'起')+' · '+Math.round(p.z)+' mm';
     ctx.font='600 12px system-ui';
     const width=ctx.measureText(label).width+18;
     const box=placeLabel(Math.max(width/2+5,Math.min(w-width/2-5,x)),y<44?y+26:y-26,width,23,w,h,used);
     ctx.fillStyle=item.color;ctx.strokeStyle='white';ctx.lineWidth=2;
     ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fill();ctx.stroke();
     if(box){
      used.push(box);
      ctx.fillStyle='#1c2d38';ctx.beginPath();ctx.roundRect(box.left,box.top,width,23,6);ctx.fill();
      ctx.fillStyle='white';ctx.textBaseline='middle';ctx.fillText(label,box.left+9,box.top+11.5);
     }
    });
   }
   ctx.restore();
  };
  canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
  canvas.addEventListener('click',e=>{
   if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;
   const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
   const hits=services.filter(item=>visible.includes(item)&&routeDistance(item.segments||[],x,y)<=6);
   if(!hits.length)return;
   line.value=hits[(hits.indexOf(selected)+1)%hits.length].r.key;
   filter(false);
  });
  context.onchange=()=>filter(false);
  kind.onchange=()=>{
   line.length=1;
   for(const {r} of services)if(!kind.value||kind.value===r.kind)line.add(new Option(visit.kinds[r.kind][0]+' · '+r.name,r.key));
   filter();
  };
  line.onchange=()=>filter();kind.onchange();
  if(visit.key){line.value=visit.key;filter();}
 }
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 dialog.oncancel=e=>{e.preventDefault();close();};
 dialog.onchange=e=>{
  if(e.target.name==='lens')lens();
  else{updateModel();request();}
 };
 dialog.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.sc)choose(b.dataset.sc);
  switch(b.dataset.action){
   case 'focus':{
    const on=dialog.classList.toggle('sc-focus');
    b.setAttribute('aria-pressed',String(on));
    b.textContent=on?tr('恢复面板','Restore controls'):tr('专注图面','Focus view');
    break;
   }
   case 'exit':close();break;
   case 'fit':frameBounds(bounds,iso());break;
   case 'top':frameBounds(bounds,new T.Vector3(0,1,.0001).normalize());break;
   case 'save':{const a=document.createElement('a');a.download='Furnish-'+mode+'.png';a.href=canvas.toDataURL();a.click();break;}
  }
 };
 try{
  model();document.body.append(dialog);dialog.showModal();observer.observe(canvas);
  if(visit?.eye)touring();
  lens();if(visit?.lines)engineering();choose(mode);
 }catch(error){close();throw error;}
 return close;
}
const api={open,fit,placeLabel,categories,projectRoute,routeDistance};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.FurnishShowcase=api;
})(globalThis);
