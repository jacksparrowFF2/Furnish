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
function open({T,Controls,renderer,effects,environment,architecture,floor,furniture,items,rooms,library,tr,restore,cut}){
 const dialog=document.createElement('dialog');
 dialog.id='showcase';
 dialog.setAttribute('aria-label',tr('建筑沙盘与白模','Architectural model'));
 const options=entries=>entries.map(([key,zh,en])=>'<option value="'+key+'">'+tr(zh,en)+'</option>').join('');
 const modes=[['model','彩色沙盘','Model'],['grey','分层灰模','Clay'],['white','纯白模型','White'],['shell','建筑白模','White shell']];
 const backgrounds={mist:0xedf0f2,sand:0xf2ede5,slate:0x303840};
 dialog.innerHTML=`
  <header><strong>${tr('建筑沙盘','Scale model')}</strong>
  <div class="sc-tabs">${modes.map(([key,zh,en])=>'<button data-sc="'+key+'">'+tr(zh,en)+'</button>').join('')}</div>
  <button data-action="exit">${tr('返回实景','Back to scene')}　Esc</button></header>
  <div class="sc-frame"><canvas></canvas><div class="sc-labels"></div>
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
  if(closed)return;closed=true;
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
  bounds.expandByObject(base);
  const center=bounds.getCenter(new T.Vector3()),span=Math.max(2,bounds.getSize(new T.Vector3()).length());
  light.position.copy(center).addScaledVector(new T.Vector3(-.42,1,.32),span);
  light.target.position.copy(center);light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-span*.52,right:span*.52,top:span*.52,bottom:-span*.52,near:.05,far:span*2});
  light.shadow.camera.updateProjectionMatrix();light.shadow.normalBias=.002;light.shadow.bias=-.00004;
  baseShadow(center,span);
 }
 function updateModel(){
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
   const material=m=>finish(m,role,clip&&!wall);
   mesh.material=Array.isArray(source)?source.map(material):material(source);
  }
  base.visible=visible.has('structure');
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
  const el=document.createElement('button');el.textContent=r.name;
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
  controls.maxPolarAngle=Math.PI*.485;
  controls.addEventListener('change',()=>request(true));
  frameBounds(bounds,dir);
 }
 let inMotion=false;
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
    renderer.toneMappingExposure=.97;
    shadows.needsUpdate=dirtyShadow;
    if(!aa||!effects().draw(scene,camera,{aoEnabled:true,smaaEnabled:quality==='high'}))renderer.render(scene,camera);
    dirtyShadow=false;
    const src=renderer.domElement;
    // The main drawing buffer excludes the editor chrome. Match the
    // exported PNG aspect to the preview, even with side panels open.
    const ratio=aspect(),width=Math.min(src.width,Math.round(src.height*ratio)),height=Math.round(width/ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    ctx.drawImage(src,0,0,width,height);layout();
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
   case 'exit':close();break;
   case 'fit':frameBounds(bounds,iso());break;
   case 'top':frameBounds(bounds,new T.Vector3(0,1,.0001).normalize());break;
   case 'save':{const a=document.createElement('a');a.download='Furnish-'+mode+'.png';a.href=canvas.toDataURL();a.click();break;}
  }
 };
 try{
  model();document.body.append(dialog);dialog.showModal();observer.observe(canvas);
  lens();choose(mode);
 }catch(error){close();throw error;}
 return close;
}
const api={open,fit,placeLabel,categories};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.FurnishShowcase=api;
})(globalThis);
