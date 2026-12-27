/* Classic script, loaded after app.js. No additional persistence channel. */
globalThis.FurnishElectricalUI=(()=>{
 const height=v=>v===null?'待核对':Number(v.toFixed(1));
 const E=FurnishElectrical,NS='http://www.w3.org/2000/svg';
 const controlLabels={smart:['智能','Smart'],conventional:['常规','Conventional'],sensor:['感应','Sensor']};
 const linkLabels={wired:['双控（电路）','Two-way (wired)'],mijia:['双控（智能）','Two-way (smart)'],unknown:['双控','Two-way']};
 const gangLabels=[null,['单开','1 gang'],['双开','2 gang'],['三开','3 gang'],['四开','4 gang']];
 let adding=false,poseHost=null,relations=E.controlPairs([]);
 let contextPlan,planRoom=null,cameraRoom=null,roomScope='auto';
 const collapsed=new Set();
 function resetContext(){
  if(contextPlan===PLAN.id)return;
  contextPlan=PLAN.id;planRoom=null;cameraRoom=null;roomScope='auto';collapsed.clear();
 }
 function scopedRoom(){
  resetContext();
  const id=roomScope==='auto'?(is3D()?cameraRoom:planRoom):roomScope;
  return ROOMS.find(room=>room.id===id)||null;
 }
 function rowVisible(room){const scope=scopedRoom();return !scope||scope.id===room?.id;}
 function visibleAt(x,y){const scope=scopedRoom();return !scope||E.roomFor(ROOMS,x,y)?.id===scope.id;}
 function hiddenScenePanels(){
  const scope=scopedRoom();
  if(!scope)return null;
  return new Set([...relations.locations].filter(([,location])=>location.room?.id!==scope.id).map(([id])=>'furniture:'+id));
 }
 function updateCameraRoom(id){
  resetContext();
  if(cameraRoom===id)return false;
  cameraRoom=id;
  if(roomScope!=='auto')return false;
  refreshList();refreshInlineList();
  return true;
 }
 const lighting=()=>ui.planMode==='lighting';
 const active=()=>ui.planMode==='electrical'||lighting();
 const physicalLocked=f=>!!f&&(!!f.locked||FurnishLayers.locked(state,'furniture:'+f.id));
 const blocked=f=>lighting()||active()&&!E.panel(f);
 function assertEditable(before,after){
  if(lighting()&&JSON.stringify(before.furniture)!==JSON.stringify(after.furniture))throw Error('灯光控制图仅供查看，请切换到插座或家具视图编辑');
  if(globalThis.FurnishWaterUI?.active())return FurnishSiteBook.assertWaterEdit(before,after);
  if(active())E.assertEditable(before,after);
 }
 function setMode(mode){
  if(!['furniture','ceiling','electrical','lighting'].includes(mode))return;
  if(globalThis.FurnishWaterUI?.hasDraft()){drawer('panel',true);return toast('请先保存或取消水路草稿');}
  if(globalThis.FurnishWiringUI?.hasDraft()){drawer('panel',true);return toast('请先保存或取消布线草稿');}
  if(mode==='electrical'&&ui.planMode===mode&&!globalThis.FurnishWaterUI?.active()&&!globalThis.FurnishWiringUI?.active())return;
  lightFocus=null;previewCard=null;
  if(mode!=='electrical')setListOpen(false);
  if(active())clearActionPreview();
  endDrag(true);closeFabEditor(false);if(!$('#dlg').hidden)closeDialog();
  globalThis.FurnishWiringUI?.leave();
  globalThis.FurnishWaterUI?.leave();
  adding=false;poseHost=null;ui.sceneMove=false;ui.sel=null;ui.tool='select';ui.planMode=mode;saveUI();renderAll();applyView();
 }
 function selection(sel){
  if(lighting())return null;
  if(!active())return sel;
  resetContext();
  const point=sel?.kind==='furn'&&getF(sel.id);
  const next=sel?.kind==='room'?sel.id:point&&E.panel(point)?E.roomFor(ROOMS,point.cx,point.cy)?.id:null;
  if(next&&next!==planRoom){planRoom=next;if(!is3D()&&roomScope==='auto')refreshList();}
  if(sel?.kind!=='furn')return null;
  const ids=(sel.ids||[sel.id]).filter(id=>E.panel(getF(id))),id=ids.includes(sel.id)?sel.id:ids[0];
  if(!ids.length){poseHost=sel.id;return null;}
  poseHost=null;return {...sel,id,ids};
 }
 function geometry(){return E.surfaces(canvasEffectivePlan(),state,selItems()[0]);}
 function refreshRelations(){relations=E.controlPairs(state,ROOMS);}
 function relatedIds(){return [...(relations.links.get(ui.sel?.kind==='furn'?ui.sel.id:null)?.keys()||[])];}
 function pairedOverlay(){
  if(!active()&&!ui.layers.furn)return '';
  const markers=relatedIds().map(getF).filter(f=>f&&(!active()||visibleAt(f.cx,f.cy))&&FurnishLayers.visible(state,FurnishLayers.furnitureKey(f)));
  return markers.map(f=>`<g transform="rotate(${drawingRotation()})" pointer-events="none"><circle data-electrical-peer="${esc(f.id)}" cx="${f.cx}" cy="${f.cy}" r="${17/view.s}" fill="none" stroke="#00877e" stroke-width="3" vector-effect="non-scaling-stroke"/></g>`).join('');
 }
 let lightFocus=null,lightFilter='',previewCard=null;
 const lightStyles={
  smart:{color:'#009ca6',label:'智能开关'},
  conventional:{color:'#e36d17',label:'常规开关'}
 };
 const supplyColor='#7938b8';
 const routeId=E.lightingKey,previewMaps=new WeakMap();
 function lightMap(visibleLayers=true){
  const map=E.lightingControls(state,ROOMS,(source,id)=>!visibleLayers||
   FurnishLayers.visible(state,(source.id===id?'furniture:':'ceiling:')+source.id));
  const selected=E.lightingSelection(map,lightFocus);
  return {...map,focused:selected.size>0,highlight:r=>!selected.size||selected.has(r)};
 }
 function focusLight(id,fromList=false){
  lightFocus=id&&id!==lightFocus?id:null;
  draw();renderPanel();
  if(!fromList&&lightFocus&&propertyPanelVisible()){
   $('#panel .light-card[data-related]')?.scrollIntoView({block:'center'});
  }
 }
 let pathKey,paths;
 function lightPaths(lights,routes){
  const point=t=>[t.id,t.cx,t.cy,t.stripLines];
  const walls=WALLS.filter((w,i)=>!state.demolished.includes('w'+i));
  const key=JSON.stringify([walls,lights.map(point),routes.map(r=>[point(r.source),r.source.rot,point(r.anchor),...r.stops.map(point)])]);
  if(key!==pathKey){paths=E.lightingCurves({lights,routes,walls});pathKey=key;}
  return paths;
 }
 function routeLabel(r){
  return relations.locations.get(r.source.id)?.number+' · '+r.label;
 }
 // Preview without redrawing the SVG under the pointer or changing selection.
 function previewLighting(id){
  if(lightFocus||!lighting())return;
  const group=svg.querySelector('#gElectrical');
  const map=previewMaps.get(group);
  if(!map)return;
  const lampFocus=map.lights.some(t=>t.id===id);
  const selected=E.lightingSelection(map,id),related=new Set(),supplied=new Set();
  for(const r of selected){
   related.add(r.source.id);
   if(r.anchor)related.add(routeId(r));
   else supplied.add(r.stops[0].id);
   for(const stop of r.stops)if(!lampFocus||!r.anchor||stop.id===id)related.add(stop.id);
  }
  for(const node of group.querySelectorAll('[data-light-focus]')){
   const active=node.hasAttribute('data-supply-target')?supplied.has(node.dataset.supplyTarget):related.has(node.dataset.lightFocus);
   node.classList.toggle('light-preview',active);
   node.classList.toggle('light-muted',selected.size>0&&!active);
  }
 }
 function bindPreview(node,id,card=false){
  node.onpointerenter=e=>{
   if(e.pointerType==='touch')return;
   previewCard=card?node:null;
   previewLighting(id);
  };
  node.onpointerleave=()=>{previewCard=null;previewLighting(null);};
 }
 // Route in drawing pixels between physical terminals. The label positions
 // can change independently with zoom, rotation and neighbouring labels.
 function supplyCurve([x,y],[u,v]){
  const dx=u-x,dy=v-y,across=Math.abs(dx)>Math.abs(dy);
  const short=Math.hypot(dx,dy)<48;
  const sign=short?1:Math.sign(across?dx:dy);
  const horizontal=short?!across:across;
  const reach=short?30:Math.min(85,Math.hypot(dx,dy)*.4);
  const a=horizontal?sign*reach:0,b=horizontal?0:sign*reach;
  const end=short?1:-1;
  return {d:`M${x} ${y}C${x+a} ${y+b} ${u+a*end} ${v+b*end} ${u} ${v}`,
   arrow:`translate(${u} ${v}) rotate(${(horizontal?0:90)+(end*sign>0?180:0)}) translate(-4 0)`};
 }
 function drawLighting(g,exporting,visibleLayers,palette){
  const {lights,routes,smartPanels,supplies,focused,highlight}=lightMap(visibleLayers);
  const k=1/(exporting ? .075:view.s),rotation=-drawingRotation();
  const geometry=lightPaths(lights,routes),curvesByKey=geometry.map(c=>c.d);
  const switches=new Map(smartPanels.map(f=>[f,!focused||exporting])),connected=new Set(),lit=new Set();
  const focusAttr=id=>exporting?'':`data-light-focus="${esc(id)}" style="cursor:pointer"`;
  const lampFocus=focused&&lights.some(t=>t.id===lightFocus);
  const curves=routes.map((r,index)=>{
   const on=exporting||highlight(r),color=lightStyles[r.control].color;
   switches.set(r.source,(switches.get(r.source)||false)||on);
   for(const t of r.stops){connected.add(t);if(on&&(!lampFocus||t.id===lightFocus))lit.add(t);}
   const title=routeLabel(r)+' · '+lightStyles[r.control].label+' · '+r.stops.map(t=>nm(t.label||t.name)).join('、');
   const width=(exporting?1.65:focused&&on?2.4:1.35)*k;
   const opacity=exporting?1:focused?on?1:.12:.63;
   const hit=exporting?'':`<path ${focusAttr(routeId(r))} d="${curvesByKey[index]}" fill="none" stroke="transparent" stroke-width="${9*k}"/>`;
   const halo=on?`<path d="${curvesByKey[index]}" fill="none" stroke="${palette.paper}" stroke-width="${width+2.4*k}" pointer-events="none"/>`:'';
   return `${hit}${halo}<path data-light-route="${esc(r.source.id)}" data-key="${r.key}" ${focusAttr(routeId(r))} d="${curvesByKey[index]}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" opacity="${opacity}"><title>${esc(title)}</title></path>`;
  });
  const supplyPeers=new Map();
  for(const r of supplies){
   const target=r.stops[0];
   for(const f of [r.source,target]){
    switches.set(f,switches.get(f)||exporting||highlight(r));
    const peer=f===target?r.source:target,prior=supplyPeers.get(f);
    const distance=p=>Math.hypot(p.cx-f.cx,p.cy-f.cy);
    if(!prior||distance(peer)<distance(prior))supplyPeers.set(f,peer);
   }
  }
  const marker=(p,id,dim,content)=>`<g transform="translate(${p.cx} ${p.cy}) rotate(${rotation}) scale(${k})" opacity="${dim ? .26:1}" ${focusAttr(id)}>${content}</g>`;
  const lamps=lights.map(t=>{
   const linked=connected.has(t),color=linked?'#ad7100':'#958d80';
   if(t.stripLines?.length){
    const d=t.stripLines.map(line=>'M'+line.map(p=>p.join(' ')).join('L')+(t.source.path.closed?'Z':'')).join('');
    const active=focused&&!exporting&&lit.has(t);
    const width=Math.max(t.source.section.light.width,4*k);
    return `<g ${focusAttr(t.id)} opacity="${focused&&!exporting&&!active ? .26:1}" fill="none" stroke-linejoin="round"><title>${esc(t.label)}${linked?'':' · 未关联'}</title>
     <path d="${d}" stroke="transparent" stroke-width="${width+7*k}"/>
     <path d="${d}" stroke="${color}" stroke-width="${width}"/>
     <path d="${d}" data-light-id="${esc(t.id)}" ${active?'data-lit':''} stroke="${linked?'#ffdc76':'#fffaf4'}" stroke-width="${width-1.8*k}"/></g>`;
   }
   return marker(t,t.id,focused&&!exporting&&!lit.has(t),`<title>${esc(nm(t.label||t.name))}${linked?'':' · 未关联'}</title><circle ${focused&&!exporting&&lit.has(t)?'data-lit':''} data-light-id="${esc(t.id)}" r="6" stroke="${color}" stroke-width="1.5" fill="${linked?'#fff1bf':'#fffaf4'}"/><path d="M-3 -3L3 3M-3 3L3 -3" stroke="${color}" stroke-width="1.4"/>`);
  });
  // Reserve screen space for adjacent plates without moving their actual endpoints.
  const occupied=[],project=p=>drawingPoint([p.cx,p.cy]).map(v=>v/k);
  const linePoints=supplies.length?geometry.flatMap(c=>c.points.map(project)):[];
  const anchors=[...switches.keys(),...lights].map(p=>[...project(p),p]);
  const plates=[],pins=[];
  const hud=exporting?null:$('#zoomHud')?.getBoundingClientRect();
  const bounds=hud?.width?svg.getBoundingClientRect():null;
  const panels=[...switches].map(([f,on])=>{
   const [x,y]=project(f);
   let dx=0,dy=0;
   const keys=routes.filter(r=>r.source===f);
   const spec=FurnishProducts.panelSpec(f),smart=spec.control==='smart',wireless=spec.requiresWiring===false;
   const halfHeight=smart?18:9;
   const slots=FurnishProducts.panelKeys(f).length;
   const pitch=(keys[0]?.anchor.pitch??(slots?f.w/slots:0))/k;
   const peerPanel=supplyPeers.get(f),separated=!!peerPanel||keys.length>1||f.w/k>=20;
   if(pitch>=7&&separated){
    const width=slots*pitch;
    const seams=Array.from({length:slots-1},(_,i)=>`M${(i+1)*pitch-width/2} -5V5`).join('');
    plates.push(`<g transform="translate(${f.cx} ${f.cy}) rotate(${f.rot||0}) scale(${k})" opacity="${on?1:.26}" pointer-events="none" stroke="#a64d31"><rect x="${-width/2}" y="-5" width="${width}" height="10" rx="2" fill="#fffaf4"/><path d="${seams}" opacity=".5"/></g>`);
   }
   const back=drawingPoint(FurnishKitchen.world(f,0,-k)).map((v,i)=>v/k-[x,y][i]);
   const vertical=Math.abs(back[0])>.7;
   const offset=back.map(v=>v*(vertical?24:halfHeight+10));
   // Keep the numbers of adjacent panels on the wall side, in physical order.
   const axis=vertical?1:0,spacing=vertical?40:48;
   const peers=anchors.filter(([u,v,p])=>switches.has(p)&&p!==f&&
    Math.abs(vertical?u-x:v-y)<5&&Math.abs(vertical?v-y:u-x)<spacing);
   for(const peer of peers){
    const gap=(vertical?y:x)-peer[axis];
    offset[axis]+=Math.sign(gap)*(spacing-Math.abs(gap))/2;
   }
   // Keep a close pair in its physical order, opposite the supply arc.
   if(peerPanel){
    const [u,v]=project(peerPanel),sx=x-u,sy=y-v;
    if(Math.abs(sx)>Math.abs(sy)){
     offset[0]=Math.sign(sx)*Math.max(0,(52-Math.abs(sx))/2);
     offset[1]=-halfHeight-14;
    }else{
     offset[0]=smart?-40:-34;
     offset[1]=Math.sign(sy)*Math.max(0,(2*halfHeight+8-Math.abs(sy))/2);
    }
   }
   // Keep the panel number and its supply badge clear of the zoom controls.
   let shifted=false;
   if(bounds){
    const left=bounds.left+x-view.x0/k,top=bounds.top+y-view.y0/k;
    const [a,b]=separated||peers.length?offset:[0,0];
    if(left+a+22>hud.left&&left+a-22<hud.right&&top+b+halfHeight+2>hud.top&&top+b-halfHeight-2<hud.bottom){
     shifted=true;offset[1]=hud.bottom+halfHeight+4-top;
     offset[0]=a;
    }
   }
   // Move only the label when a control curve passes through its proposed box.
   const offsets=[offset];
   if(peerPanel&&!shifted){
    const [a,b]=offset;
    if(Math.abs(a)>=30)offsets.push([a-14,b],[a-30,b]);
    else offsets.push([a,b-16],[a,b-30]);
   }
   let fallback=null;
   for(let ring=0;ring<=switches.size;ring++){
    const options=ring?[[0,-40*ring],[-48*ring,0],[48*ring,0],[0,40*ring]]:shifted||separated||peers.length?offsets:[[0,0]];
    const available=options.filter(([a,b])=>!occupied.some(([u,v,h])=>Math.abs(x+a-u)<46&&Math.abs(y+b-v)<halfHeight+h+4)
     &&!anchors.some(([u,v,p])=>p!==f&&Math.abs(x+a-u)<28&&Math.abs(y+b-v)<halfHeight+7));
    fallback??=available[0];
    const free=available.find(([a,b])=>!peerPanel||
     !linePoints.some(([u,v])=>Math.abs(x+a-u)<(smart?24:17)&&Math.abs(y+b-v)<halfHeight+2));
    if(free||ring===1&&fallback){[dx,dy]=free||fallback;break;}
   }
   occupied.push([x+dx,y+dy,halfHeight]);
   const leader=dx||dy?`<path d="M0 0L${dx} ${dy}" stroke="#a64d31" stroke-width="1.25"/>`:'';
   const pin=leader&&!(pitch>=7&&separated)?`<rect data-panel-pin="${esc(f.id)}" transform="rotate(${(f.rot||0)-rotation})" x="-4" y="-2.5" width="8" height="5" rx="1.5" fill="#fffaf4" stroke="#a64d31" stroke-width="1.2"/>`:'';

   if(leader)pins.push(marker(f,f.id,!on,leader+pin));
   const number=relations.locations.get(f.id).number;
   const badge=smart?`<g data-${wireless?'wireless':'neutral'}-for="${esc(f.id)}" transform="translate(0 18)">
    <title>${number} · ${wireless?'无线开关，免布线':'零火供电，预留零线'}</title>
    <rect x="-22" y="-8" width="44" height="16" rx="6" fill="${wireless?'#16734b':'#28669b'}" stroke="${palette.paper}" stroke-width="1"/>
    <text text-anchor="middle" dominant-baseline="central" fill="white" font-weight="700" font-size="10">${E.switchType(spec)||'中控屏'}</text>
   </g>`:'';

   return marker(f,f.id,!on,`<title>${esc(nm(f.name))}</title><g transform="translate(${dx} ${dy-(smart?9:0)})"><rect data-light-switch="${esc(f.id)}" x="-14" y="-9" width="28" height="18" rx="5" fill="#fffaf4" stroke="#a64d31" stroke-width="1.6"/><text fill="#783a28" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="650">${number}</text>${badge}</g>`);
  });
  const ports=routes.map(r=>{
   const {anchor,source}=r,step=anchor.pitch/k;
   const radius=Math.min(3.6,step*.36);
   const color=lightStyles[r.control].color;
   return marker(anchor,routeId(r),!exporting&&!highlight(r),`<title>${esc(routeLabel(r))}</title><circle data-light-port="${esc(source.id)}" data-key="${r.key}" r="${radius}" fill="${color}" stroke="${palette.paper}" stroke-width="${Math.min(1,step*.12)}"/>`);
  });
  const arrows=supplies.map(r=>{
   const target=r.stops[0],from=relations.locations.get(r.source.id).number,to=relations.locations.get(target.id).number;
   const {d,arrow}=supplyCurve(project(r.port),project(target));
   return `<g transform="rotate(${rotation}) scale(${k})" ${focusAttr(routeId(r))} data-supply-route="${esc(r.source.id)}" data-supply-target="${esc(target.id)}"
    opacity="${exporting||highlight(r)?1:.12}" fill="none" stroke-linecap="round">
    <title>${esc(from+' → '+to+' · 串级供电 · '+r.label)}</title>
    ${exporting?'':`<path d="${d}" stroke="transparent" stroke-width="11"/>`}
    <path d="${d}" stroke="${palette.paper}" stroke-width="5"/>
    <path d="${d}" stroke="${supplyColor}" stroke-width="2.2" stroke-dasharray="5 4"/>
    <path transform="${arrow}" d="M0 0L-8 -3.5L-6 0L-8 3.5Z" fill="${supplyColor}" stroke="${palette.paper}" stroke-width="1.5" paint-order="stroke"/>
   </g>`;
  });
  g.innerHTML=[...plates,...curves,...lamps,...arrows,...pins,...ports,...panels].join('');
  if(!exporting&&!focused){
   previewMaps.set(g,{lights,routes,supplies});
   for(const node of g.querySelectorAll('g[data-light-focus]'))bindPreview(node,node.dataset.lightFocus);
   // A sidebar transition redraws the SVG without another pointerenter on the card.
   if(previewCard?.isConnected&&g.isConnected)previewLighting(previewCard.dataset.lightRow??previewCard.dataset.lightPanel);
  }
 }
 function compactTargetNames(names){
  const numbered=names.map(name=>name.match(/^(.+) (\d+)$/));
  if(names.length>1&&numbered.every(m=>m&&m[1]===numbered[0][1])){
   return numbered[0][1]+' '+numbered.map(m=>m[2]).join('、');
  }
  return names.join('、');
 }
 function lightKeyContent(key,source,targets,hasLightRoute){
  const rows=purposeRows([key],source.panelActions||[],targets,true);
  if(!rows.length)return '<span class="light-unassigned">未配置</span>';
  return rows.map(({gesture,actions})=>{
   const trigger=rows.length>1||gesture!=='press'?triggerNames[gesture]:'';
   return actions.map(({kind,action,names})=>{
    const light=kind==='light';
    const icon=kind==='supply'?'<path d="M13 2L4 14h7l-1 8 10-12h-8z"/>':light?'<use href="#i-sun"/>':kind==='covering'
     ?'<path d="M2 4h20M4 4v16h5l-2-7q4-3 4-9m9 0v16h-5l2-7q-4-3-4-9M4 13h3m10 0h3"/>':'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>';
    const hint=[trigger,action!==actionNames.toggle?action:'',light&&!hasLightRoute?'图层隐藏':''].filter(Boolean).join(' · ');
    const count=light&&names.length>1?`<small>${names.length} 盏</small>`:'';
    return `<span class="light-purpose" ${kind==='supply'?`style="color:${supplyColor}"`:''}><svg class="i" aria-hidden="true" viewBox="0 0 24 24">${icon}</svg>
     <span>${esc(compactTargetNames(names))}${hint?`<small>${esc(hint)}</small>`:''}</span>${count}</span>`;
   }).join('');
  }).join('');
 }
 function lightingPanel(p){
  previewCard=null;
  const {lights,routes,supplies,focused,highlight}=lightMap();
  const {targets}=actionCatalog(),panels=new Map();
  for(const route of [...supplies,...routes]){
   if(!panels.has(route.source.id))panels.set(route.source.id,new Map());
   const keys=panels.get(route.source.id);
   if(!keys.has(route.key))keys.set(route.key,[]);
   keys.get(route.key).push(route);
  }
  const upstream=new Map(supplies.map(r=>[r.stops[0].id,r]));
  for(const id of upstream.keys())if(!panels.has(id))panels.set(id,new Map());
  const cards=[];
  for(const [id,{number,room}] of relations.locations){
   const keys=panels.get(id);
   if(!keys)continue;
   const source=getF(id),incoming=upstream.get(id),control=FurnishProducts.panelSpec(source).control==='smart'?'smart':'conventional';
   const note=incoming?`<div style="color:${supplyColor};padding:4px 10px;font-size:12px">由 ${esc(relations.locations.get(incoming.source.id).number)} 供电</div>`:'';
   const type=E.switchType(FurnishProducts.panelSpec(source));
   const style=lightStyles[control],buttons=FurnishProducts.panelKeys(source);
   const active=focused&&([...keys.values()].some(group=>group.some(highlight))||incoming&&highlight(incoming));
   const rows=buttons.map(key=>{
    const group=keys.get(key.key)||[];
    const route=group[0];
    const body=`<span class="light-key">${esc(key.label)}</span><span class="light-uses">${lightKeyContent(key,source,targets,group.some(r=>r.anchor))}</span>`;
    if(!route)return `<div class="light-key-row">${body}</div>`;
    const title=group.flatMap(r=>r.stops.map(t=>r.port?targets.get(t.id).purposeLabel:nm(t.name))).join(' · ');
    return `<button type="button" class="light-key-row" title="${esc(title)}" data-light-row="${esc(routeId(route))}" aria-pressed="${!!focused&&group.some(highlight)}">${body}</button>`;
   }).join('');
   cards.push(`<div class="light-card" role="group" aria-label="${number} ${esc(roomName(room))}" data-light-card="${number}" data-switch-type="${type}" ${active?'data-related':''}>
    <button type="button" class="light-heading" data-light-panel="${esc(id)}" aria-pressed="${lightFocus===id}" title="${esc(nm(source.name))}">
     <i style="background:${style.color}"></i><b>${number}</b><span>${esc(roomName(room))}</span><small>${type} · ${buttons.length} 键</small>
    </button>${note}${rows}</div>`);
  }
  p.innerHTML=`<section class="electrical-panel"><h3>灯光控制</h3>
   <p>${panels.size} 个开关 · ${routes.length} 个灯控按键 · ${lights.length} 盏灯${supplies.length?' · '+supplies.length+' 条串级供电':''}</p>
   <div class="light-legend">${Object.values(lightStyles).map(({color,label})=>`<span><i style="background:${color}"></i>${label}</span>`).join('')}${supplies.length?`<span><svg width="26" height="12" aria-hidden="true"><path d="M0 6H20" stroke="${supplyColor}" stroke-width="2" stroke-dasharray="5 3"/><path d="M26 6L17 1V11Z" fill="${supplyColor}"/></svg>串级供电</span>`:''}</div>
   <p class="muted">${routes.length||supplies.length?`悬停预览，点击开关、按键或灯具锁定关联，点空白处恢复。${supplies.length?'选开关查看上级供电和全部下级灯控，选按键或灯具只看关联线路。':''}灰色灯具未关联可见开关。`:'暂无灯光控制关系。请在插座视图中选择开关，配置按键控制的灯具。'}</p>
   <div class="actions"><button class="btn" data-light-edit>前往电位预留</button></div>
   <label class="electrical-trigger">开关类型<select data-light-filter><option value="">全部开关</option>${['常规','零火智能','无线智能'].map(type=>`<option ${type===lightFilter?'selected':''}>${type}</option>`).join('')}</select></label>
   <p data-light-empty class="muted" hidden>当前列表没有这类开关</p>
   <div class="light-routes">${cards.join('')}</div></section>`;
  const filter=p.querySelector('[data-light-filter]');
  filter.onchange=()=>{
   lightFilter=filter.value;
   let shown=0;
   for(const card of p.querySelectorAll('[data-light-card]')){
    const visible=!lightFilter||card.dataset.switchType===lightFilter;
    card.style.display=visible?'':'none';
    if(visible)shown++;
   }
   p.querySelector('[data-light-empty]').hidden=!lightFilter||!!shown;
  };
  filter.onchange();
  p.querySelector('[data-light-edit]').onclick=()=>{setMode('electrical');showPoints();};
  for(const b of p.querySelectorAll('[data-light-row],[data-light-panel]')){
   const id=b.dataset.lightRow??b.dataset.lightPanel;
   bindPreview(b,id,true);
   b.onclick=()=>{
    focusLight(id,true);
    const next=[...p.querySelectorAll('[data-light-row],[data-light-panel]')].find(el=>(el.dataset.lightRow??el.dataset.lightPanel)===id);
    next?.focus({preventScroll:true});
   };
  }
 }
 // Lay out annotations in drawing pixels. Only the label moves, never the mounting point.
 function pointSymbols(rows,k,exporting,overview){
  const groups=[],occupied=[],leaders=[],symbols=[],rotation=-drawingRotation(),selected=new Set(selIds());
  for(const r of rows){
   const f=getF(r.id),[x,y]=drawingPoint([f.cx,f.cy]).map(v=>v/k);
   const radius=(overview?10:11)+Math.max(0,r.number.length-3)*3;
   const note=`底 ${height(r.finishedBottom)} / 中 ${height(r.finishedCenter)} mm`;
   const width=radius+9+Math.max(FurnishDrawing.textWidth(r.variant.label,11),FurnishDrawing.textWidth(note,10));
   // Flush faces of different products can put their centres a few mm apart.
   let group=groups.find(g=>Math.hypot(g.x-x,g.y-y)*k<=10);
   if(!group){group={x,y,angle:((f.rot||0)-rotation+360)%360,items:[],width:0,radius:0};groups.push(group);}
   group.items.push({r,f,radius,note,x,y});
   group.width=Math.max(group.width,width);
   group.radius=Math.max(group.radius,radius);
  }
  for(const group of groups)group.items.sort((a,b)=>b.r.bottom-a.r.bottom);
  const positions=overview&&E.overviewLabels(groups,1/k);
  // Reserve the whole stack together. Keep other installation points clear of its text.
  for(const group of groups.sort((a,b)=>b.items.length-a.items.length||b.width-a.width)){
   const {items,x,y,width,radius}=group,stacked=items.length>1,pitch=36,half=pitch*items.length/2;
   let best;
   if(!overview)for(const dy of [0,-36,36,-72,72]){
    for(const gap of [0,36,72,108])for(const side of [1,-1]){
     const offset=stacked||dy||gap?radius+12+gap:0;
     const cx=x+side*offset,cy=y+dy;
     const left=cx-(side===1?radius+3:width),right=cx+(side===1?width:radius+3);
     const top=cy-half,bottom=cy+half;
     let score=Math.hypot(offset,dy)+(side===1?0:1);
     if(best&&score>=best.score)continue;
     for(const b of occupied)if(left<b.right&&right>b.left&&top<b.bottom&&bottom>b.top)
      score+=b.stacked?10000:500;
     for(const a of groups)if(a!==group&&a.x>left-4&&a.x<right+4&&a.y>top-4&&a.y<bottom+4)score+=18;
     if(!best||score<best.score)best={left,right,top,bottom,cx,side,score,stacked};
    }
    if(best.score<36)break;
   }
   if(best)occupied.push(best);
   items.forEach((item,i)=>{
    const {r,f,radius,note,x,y}=item;
    const center=overview?positions.get(item):{x:best.cx,y:best.top+pitch*(i+.5)};
    const dx=center.x-x,dy=center.y-y,on=selected.has(f.id);
    const side=best?.side||1;
    const transform=`translate(${f.cx} ${f.cy}) rotate(${rotation}) scale(${k})`;
    if(Math.hypot(dx,dy)>radius){
     const deferred=center.onDemand;
     leaders.push(`<path data-panel-leader="${esc(f.id)}" ${deferred?'visibility="hidden"':''} transform="${transform}" d="M0 0L${dx} ${dy}" stroke="#a64d31" stroke-width="${overview&&on?2:1.2}" pointer-events="none"/>`);
    }
    symbols.push(`<g data-electrical-symbol="${esc(f.id)}" ${exporting?'':`data-fid="${esc(f.id)}"`} transform="${transform} translate(${dx} ${dy})" style="cursor:move">
     <title>${esc([r.number,E.pointName(r.name),r.variant.label].filter(Boolean).join(' · '))} · 底部 ${height(r.finishedBottom)} mm（完成地面）</title>
     <circle r="${radius}" fill="${on?'#a64d31':'#fffaf4'}" stroke="#a64d31" stroke-width="2"/>
     <text text-anchor="middle" dominant-baseline="central" font-size="9" font-weight="bold" fill="${on?'white':'#783a28'}" pointer-events="none">${r.number}</text>
     ${!overview?`<g data-panel-detail transform="translate(${side*(radius+5)} 0)" text-anchor="${side===1?'start':'end'}" fill="#783a28" stroke="#fffaf4" stroke-width="3" paint-order="stroke" pointer-events="none">
      <text y="-5" font-size="11">${esc(r.variant.label)}</text><text y="10" font-size="10">${note}</text>
     </g>`:''}</g>`);
   });
  }
  return leaders.join('')+symbols.join('');
 }
 // Reuse the rendered footprint, including mirrored track sockets. Paint a
 // non-interactive copy above the badges so coincident panels cannot bury it.
 function bindOverviewFocus(g,rows,status){
  const badges=new Map([...g.querySelectorAll('[data-electrical-symbol]')].map(n=>[n.dataset.electricalSymbol,n]));
  const lines=new Map([...g.querySelectorAll('[data-panel-leader]')].map(n=>[n.dataset.panelLeader,n]));
  const bodies=new Map([...svg.querySelectorAll('#gFurn > [data-fid]')].map(n=>[n.dataset.fid,n]));
  const selected=selIds().filter(id=>badges.has(id));
  const layer=document.createElementNS(NS,'g');
  layer.setAttribute('pointer-events','none');
  layer.setAttribute('data-edit-overlay','panel-focus');
  g.append(layer);
  function show(ids){
   layer.replaceChildren();
   for(const [id,badge] of badges){
    const on=ids.includes(id),dim=ids.length&&!on;
    badge.toggleAttribute('data-panel-focus',on);
    badge.setAttribute('opacity',dim?'.22':'1');
    const line=lines.get(id);
    if(line){
     line.setAttribute('opacity',dim?'.14':'1');
     if(line.hasAttribute('visibility'))line.setAttribute('visibility',on?'visible':'hidden');
     line.setAttribute('stroke-width',on?'2.4':'1.2');
     line.setAttribute('stroke',on?'#dc480b':'#a64d31');
    }
    if(!on)continue;
    const body=bodies.get(id),shape=body?.querySelector('[data-wall-panel],[data-track-socket]');
    if(!shape)continue;
    const mark=document.createElementNS(NS,'g');
    mark.setAttribute('data-panel-footprint',id);
    mark.setAttribute('transform',body.getAttribute('transform'));
    const copy=shape.cloneNode(true);
    if(getF(id).flip)copy.setAttribute('transform','scale(-1 1)');
    const halo=document.createElementNS(NS,'circle');
    halo.setAttribute('r',5/view.s);
    halo.setAttribute('fill','#ffda79');
    halo.setAttribute('stroke','#fffaf4');
    halo.setAttribute('stroke-width',1/view.s);
    mark.append(halo,copy);
    layer.append(mark);
   }
   if(status&&!adding){
    const r=ids.length===1&&rows.find(r=>r.id===ids[0]);
    const message=r?`${r.number} · ${r.variant.label}　底 ${height(r.finishedBottom)} / 中 ${height(r.finishedCenter)} mm`:'';
    if(status.textContent!==message)status.textContent=message;
   }
   g.querySelector('[data-electrical-dimension]')?.setAttribute('opacity',ids===selected?'1':'.12');
  }
  for(const [id,badge] of badges){
   badge.onpointerenter=e=>{if(!e.buttons&&e.pointerType!=='touch'&&!adding)show([id]);};
   badge.onpointerleave=()=>show(selected);
  }
  show(selected);
 }
 function draw(root=svg,{exporting=false,visibleLayers=true,palette=PAL}={}){
  const status=!exporting&&root===svg&&$('#placement-status');
  if(status){
   const message=active()&&adding&&!is3D()?tr('点击画布放置面板，按 Esc 取消','Click the plan to place the socket. Press Esc to cancel.'):'';
   if(status.textContent!==message)status.textContent=message;
  }
  let g=root.querySelector('#gElectrical');
  if(!active()){g?.remove();globalThis.FurnishWiringUI?.draw(root);return;}
  if(!g){g=document.createElementNS(NS,'g');g.id='gElectrical';root.querySelector('#gSel')?.before(g);if(!g.parentNode)root.append(g);}
  g.setAttribute('transform',`rotate(${drawingRotation()})`);
  if(globalThis.FurnishWaterUI?.active()){
   root.querySelector('#gWiring')?.remove();
   FurnishWaterUI.draw(g,exporting);
   for(const node of root.querySelectorAll('#gFurn > [data-fid]')){
    node.setAttribute('opacity','.38');node.setAttribute('pointer-events','none');
   }
   return;
  }
  if(lighting()){
   if(exporting){
    root.querySelectorAll('#gFurn,#gCeilings,#gLabels,#gNotes,#gMeasure,[data-service],[data-floor-level]').forEach(n=>n.remove());
    root.querySelector('#gRooms')?.setAttribute('opacity','.23');
   }
   drawLighting(g,exporting,visibleLayers,palette);
   return;
  }
  const scale=exporting ? .075 : view.s,k=1/scale,rows=E.points(state,canvasEffectivePlan()).filter(r=>(exporting||rowVisible(r.room))&&(!visibleLayers||FurnishLayers.visible(state,'furniture:'+r.id)));
  const overview=!exporting&&k/PX_MM>=25;
  g.innerHTML=pointSymbols(rows,k,exporting,overview);
  const chosen=selItems().length===1&&selItems()[0];
  if(chosen&&E.panel(chosen)&&(exporting||visibleAt(chosen.cx,chosen.cy))){const hit=E.nearest(chosen,E.surfaces(canvasEffectivePlan(),state,chosen),1);if(hit){const s=hit.surface,n=s.normal,a=s.a,b=[s.a[0]+(s.b[0]-s.a[0])*hit.offset/s.length,s.a[1]+(s.b[1]-s.a[1])*hit.offset/s.length],d=35*k,u=[a[0]+n[0]*d,a[1]+n[1]*d],v=[b[0]+n[0]*d,b[1]+n[1]*d],mid=[(u[0]+v[0])/2,(u[1]+v[1])/2];g.insertAdjacentHTML('afterbegin',`<g pointer-events="none" data-electrical-dimension><path d="M${a}L${u}L${v}L${b}" fill="none" stroke="#a64d31" stroke-width="1" vector-effect="non-scaling-stroke"/><text transform="translate(${mid}) rotate(${-drawingRotation()})" text-anchor="middle" font-size="${11*k}" fill="#783a28" stroke="#fffaf4" stroke-width="${3*k}" paint-order="stroke">中心距面起点 ${Number(hit.offset.toFixed(1))} mm</text></g>`);}}
  if(overview)bindOverviewFocus(g,rows,status);
  globalThis.FurnishWiringUI?.draw(root,{exporting,visibleLayers});
  for(const node of root.querySelectorAll('#gFurn > [data-fid]')){
   const f=getF(node.dataset.fid);
   const panel=E.panel(f);
   if(!panel)node.setAttribute('opacity','.28');
   node.setAttribute('pointer-events','none');
   node.toggleAttribute('data-electrical-outside',!exporting&&panel&&!visibleAt(f.cx,f.cy));
  }
 }
 function afterRender(){
  if(previewOwner&&previewOwner!==state)clearActionPreview();
  document.body.classList.toggle('electrical-mode',active());
  if($('#lib')?.hasAttribute('data-panel-library')!==(ui.planMode==='electrical'))buildLib();
  const lightingChanged=document.body.classList.contains('lighting-mode')!==lighting();
  document.body.classList.toggle('lighting-mode',lighting());
  if(lightingChanged)syncPaneBtns();
  if(sceneSwitchView)sceneSwitchView.dirty=true;
  draw();
  if(!active())for(const n of document.querySelectorAll('#gFurn > [data-fid]')){n.removeAttribute('pointer-events');n.removeAttribute('data-electrical-outside');}
  refreshList();
 }
 function pointer(e){
  if(lighting()&&e.button===0&&!spaceDown){
   const node=e.target.closest('[data-light-focus]');
   if(!node){if(lightFocus)focusLight(null);return false;}
   focusLight(node.dataset.lightFocus);
   return true;
  }
  if(globalThis.FurnishWaterUI?.active())return FurnishWaterUI.pointer(e);
  if(globalThis.FurnishWiringUI?.pointer(e))return true;
  if(!active()||!adding||e.button!==0||spaceDown)return false;
  const p=toMM(e),item=LIB.flatMap(c=>c.items).find(i=>FurnishProducts.supports({type:i[0]},'panelVariant'));if(!item)return false;
  adding=false;addItem(item,p.x,p.y);return true;
 }
 function roomName(room){
  return room?nm(state.rooms[room.id]?.name||room.name):tr('未归属房间','No room assigned');
 }
 function relatedLabel(id,sourceRoom){
  const target=relations.locations.get(id);
  return target.room?.id===sourceRoom?.id?target.number:`${roomName(target.room)} ${target.number}`;
 }
 function relatedButtons(id,room){
  const links=relations.links.get(id);
  if(!links)return '';
  return `<div class="electrical-row-links">${[...links].map(([peerId,methods])=>{
   const method=methods.has('mijia')?linkLabels.mijia:methods.has('wired')?linkLabels.wired:linkLabels.unknown;
   const label=`${tr(...method)} · ${relatedLabel(peerId,room)}`;
   return `<button type="button" class="electrical-control electrical-link-tag" data-electrical-jump="${esc(peerId)}" aria-label="${esc(tr('定位 ','Locate ')+label)}">${esc(label)} <span aria-hidden="true">↗</span></button>`;
  }).join('')}</div>`;
 }
 function listRows(rows){
  rows=rows.filter(r=>rowVisible(r.room));
  if(!rows.length&&scopedRoom())return `<p class="muted">${tr('当前区域没有插座或开关面板。','No sockets or switch plates in this area.')}</p>`;
  if(!rows.length)return `<p class="muted">${tr('当前方案没有插座或开关面板。','There are no sockets or switch plates in this design.')}</p>`;
  const groups=new Map(ROOMS.map(room=>[room.id,{room,items:[]}])),current=ui.sel?.kind==='furn'?ui.sel.id:null,peers=relatedIds();
  const {targets,parents}=actionCatalog();
  for(const r of rows){
   const f=getF(r.id),room=r.room,key=room?.id??null;
   if(!groups.has(key))groups.set(key,{room,items:[]});
   const hidden=!FurnishLayers.visible(state,FurnishLayers.furnitureKey(f));
   const keys=FurnishProducts.panelKeys(f);
   const names=keys.length?[...new Set(purposeRows(keys,f.panelActions||[],targets).flatMap(row=>row.actions.flatMap(action=>action.names)))]:[];
   if(parents.has(f.id))names.unshift('由 '+relations.locations.get(parents.get(f.id))?.number+' 供电');
   const fullPurpose=names.join(' · ');
   const label=keys.length?(names.length>3?`${names.slice(0,3).join(' · ')} 等 ${names.length} 项`:fullPurpose||'尚未配置按键用途'):
    E.purpose(nm(recordedPurpose(f)),[room&&nm(state.rooms[room.id]?.name),room&&nm(room.name)]);
   const product=FurnishProducts.definition(f),variantLabel=nm(r.variant.label),detail=nm(r.variant.listLabel||r.variant.label);
   const series=product.panelLine&&tr(...product.panelLine);
   const model=r.variant.model?detail:series;
   const type=product.trackSocket?`${tr('轨道插座','Track socket')} · ${variantLabel}`
    :r.variant.series==='screen'?tr('智能中控屏','Smart control screen')
    :r.variant.requiresWiring===false?tr('无线开关','Wireless switch')
    :r.variant.control==='smart'?tr('墙壁开关','Wall switch'):detail;
   const control=r.variant.control||product.trackSocket?.control,category=r.variant.gangs?[E.switchType(r.variant),controlLabels[control]?.[1]||'Switch']:controlLabels[control];
   const gangs=r.variant.mechanism?null:gangLabels[r.variant.gangs],amps=r.variant.ratedAmps;
   const tags=[
    category?`<span class="electrical-control" data-control="${control}">${tr(...category)}</span>`:'',
    gangs?`<span class="electrical-control">${tr(...gangs)}</span>`:'',
    amps?`<span class="electrical-control">${tr(`额定 ${amps} A`,`Rated ${amps} A`)}</span>`:''
   ].join('');
   const elevation=r.finishedBottom===null?tr('待核对','Unknown'):height(r.finishedBottom)+' mm';
   groups.get(key).items.push(`<li class="electrical-entry"><button type="button" class="btn electrical-row" data-electrical-id="${esc(r.id)}" ${current===r.id?'aria-current="true"':''} ${peers.includes(r.id)?'data-electrical-related':''}>
     <span class="electrical-row-number">${r.number}</span>
     <span class="electrical-row-description">
       <span class="electrical-row-heading"><b>${esc(type)}</b><span class="electrical-row-height"><small>${tr('底高','Bottom height')}</small> <b>${elevation}</b></span></span>
       ${label&&label!==variantLabel&&label!==type&&label!==model?`<span class="electrical-row-purpose"${fullPurpose?` title="${esc(fullPurpose)}"`:''}>${esc(label)}</span>`:''}
       ${model?`<span class="electrical-row-product">${esc(model)}</span>`:''}
       ${tags?`<span class="electrical-row-tags">${tags}</span>`:''}
       ${hidden?`<small>${tr('图层已隐藏','Layer hidden')}</small>`:''}
     </span>
    </button>${relatedButtons(r.id,room)}</li>`);
  }
  return `<div class="electrical-list-groups">${[...groups.values()].filter(group=>group.items.length).map(({room,items})=>{
   const key=room?.id??'__unassigned';
   return `<details class="electrical-list-group" data-electrical-area="${esc(key)}" ${collapsed.has(key)?'':'open'}><summary>${esc(roomName(room))} <small>${items.length}</small></summary><ul>${items.join('')}</ul></details>`;
  }).join('')}</div>`;
 }
 function scopeSelector(){
  const room=scopedRoom(),auto=roomScope==='auto'&&room;
  return `<label class="electrical-scope">${tr('显示区域','Visible area')} <select data-electrical-scope>
   <option value="auto" ${roomScope==='auto'?'selected':''}>${tr('跟随当前区域','Follow current area')}${auto?' · '+esc(roomName(room)):''}</option>
   <option value="all" ${roomScope==='all'?'selected':''}>${tr('全部区域','All areas')}</option>
   ${ROOMS.map(r=>`<option value="${esc(r.id)}" ${r.id===roomScope?'selected':''}>${esc(roomName(r))}</option>`).join('')}
  </select></label>`;
 }
 const listContent=rows=>scopeSelector()+listRows(rows);
 function locate(id){
  const f=getF(id);
  if(!E.panel(f)||switching)return;
  if(!FurnishLayers.visible(state,FurnishLayers.furnitureKey(f))){
   toast(tr('所在图层已隐藏，请先在图层管理中显示。','This layer is hidden. Show it in Layer manager first.'),{label:tr('图层管理','Layers'),fn:()=>FurnishObservationLayers.open()});
   return;
  }
  const wasAdding=adding;
  adding=false;
  const room=E.roomFor(ROOMS,f.cx,f.cy);
  collapsed.delete(room?.id??'__unassigned');
  if(roomScope!=='auto'&&roomScope!=='all')roomScope=room?.id??'all';
  closeDrawers();
  selectIds([id]);
  if(is3D()&&roomScope==='auto')cameraRoom=room?.id??null;
  refreshList();refreshInlineList();
  if(wasAdding||!is3D())afterRender();
  if(is3D())window.View3D?.focusSelection({itemId:id});
  else zoomToBox(groupBox([f]),550);
  return true;
 }
 function findRow(host,id){return [...host.querySelectorAll('[data-electrical-id]')].find(b=>b.dataset.electricalId===id);}
 function bindList(host){
  const scope=host.querySelector('[data-electrical-scope]');
  if(scope)scope.onchange=()=>{
   roomScope=scope.value;
   afterRender();refreshInlineList();
   (host.isConnected?host.querySelector('[data-electrical-scope]'):null)?.focus({preventScroll:true});
   if(is3D())window.View3D?.sync();
  };
  for(const group of host.querySelectorAll('[data-electrical-area]'))group.querySelector('summary').onclick=e=>{
   e.preventDefault();
   const area=group.dataset.electricalArea;
   const open=!group.open;
   if(open)collapsed.delete(area);else collapsed.add(area);
   for(const other of document.querySelectorAll('[data-electrical-area]'))if(other.dataset.electricalArea===area)other.open=open;
  };
  host.querySelectorAll('[data-electrical-id]').forEach(b=>b.onclick=()=>locate(b.dataset.electricalId));
  host.querySelectorAll('[data-electrical-jump]').forEach(b=>b.onclick=()=>{
   const id=b.dataset.electricalJump;
   if(!locate(id))return;
   const target=findRow(host,id);
   target?.scrollIntoView({block:'nearest',inline:'nearest'});
   target?.focus({preventScroll:true});
  });
 }
 function selectionChanged(){
  if(sceneSwitchView&&sceneSwitchSelection()?.id!==sceneSwitchView.id)positionSceneSwitch(null,null);
  if($('#electrical-list-dock').hidden)return;
  const id=ui.sel?.kind==='furn'?ui.sel.id:null;
  const peers=relatedIds();
  for(const row of $('#electrical-list-rows').querySelectorAll('[data-electrical-id]')){
   if(row.dataset.electricalId===id)row.setAttribute('aria-current','true');
   else row.removeAttribute('aria-current');
   row.toggleAttribute('data-electrical-related',peers.includes(row.dataset.electricalId));
  }
 }
 function matchPoints(){
  const query=$('#point-search').value.trim().toLowerCase();
  for(const area of document.querySelectorAll('#electrical-list-rows .electrical-list-group')){
   const whole=!query||area.querySelector('summary').textContent.toLowerCase().includes(query);
   for(const row of area.querySelectorAll('.electrical-entry'))row.classList.toggle('editor-unmatched',!whole&&!row.textContent.toLowerCase().includes(query));
   area.classList.toggle('editor-unmatched',!!query&&!area.querySelector('.electrical-entry:not(.editor-unmatched)'));
  }
 }
 function refreshList(){
  if($('#electrical-list-dock').hidden)return;
  const host=$('#electrical-list-rows'),scroll=host.scrollTop;
  const focused=host.contains(document.activeElement)?document.activeElement:null;
  const focus=focused?.closest('.electrical-entry')?.querySelector('[data-electrical-id]')?.dataset.electricalId;
  const area=focused?.closest('[data-electrical-area]')?.dataset.electricalArea;
  host.innerHTML=listContent(E.points(state,canvasEffectivePlan()));
  bindList(host);
  $('#point-search').oninput=matchPoints;matchPoints();
  host.scrollTop=scroll;
  if(focus){
   const row=findRow(host,focus);
   const link=[...(row?.parentElement.querySelectorAll('[data-electrical-jump]')||[])].find(b=>b.dataset.electricalJump===focused.dataset.electricalJump);
   (link||row)?.focus({preventScroll:true});
  }else if(focused?.matches('[data-electrical-scope]'))host.querySelector('[data-electrical-scope]')?.focus({preventScroll:true});
  else if(area)[...host.querySelectorAll('[data-electrical-area]')].find(g=>g.dataset.electricalArea===area)?.querySelector('summary').focus({preventScroll:true});
 }
 function refreshInlineList(){
  const host=$('#electrical-inline-rows');
  if(!host)return;
  host.innerHTML=listContent(E.points(state,canvasEffectivePlan()));
  bindList(host);
 }
 const triggerNames={press:'单击',double:'双击',hold:'长按'};
 const actionNames={supply:'切换供电',toggle:'切换',on:'开灯',off:'关灯',open:'打开窗帘',close:'关闭窗帘',cycle:'开／停／关循环'};
 const curtainCommands={open:'开始开帘',stop:'已暂停',close:'开始关帘'};
 let actionsDraft=null,previewOwner=null;
 const previewStates=new Map(),previewLights=new Map();
 function clearActionPreview(){
  previewOwner=null;
  previewStates.clear();
  if(!previewLights.size)return;
  previewLights.clear();
  window.View3D?.refreshSwitchLights();
 }
 function lightPreview(){return active()&&previewOwner===state&&previewLights.size?previewLights:null;}
 function draftFor(f){
  const samePanel=actionsDraft?.work===state&&actionsDraft.id===f.id;
  if(!samePanel||actionsDraft.source!==f.panelActions||actionsDraft.variant!==f.panelVariant){
   actionsDraft={work:state,id:f.id,source:f.panelActions,variant:f.panelVariant,
    methods:new Map(),key:samePanel?actionsDraft.key:0,triggers:samePanel?actionsDraft.triggers:new Map(),
    showOtherTargets:samePanel&&actionsDraft.showOtherTargets,entries:structuredClone(f.panelActions||[])};
  }
  return actionsDraft;
 }
 function actionOptions(target,action){
  const options=target?.actions??[];
  const pending=options.length&&!options.includes(action)?`<option value="${action}" selected>动作待核对</option>`:'';
  return pending+(options.length?options:[action]).map(key=>`<option value="${key}" ${key===action?'selected':''}>${actionNames[key]}</option>`).join('');
 }
 function actionEditor(f){
  if(!FurnishProducts.panelKeys(f).length)return '';
  if(is3D())return '<div class="actions"><button type="button" class="btn" data-open-scene-switch>打开按键配置</button></div>';
  return `<details class="property-fold" data-property-fold="electrical-actions" open><summary>按键配置</summary><div data-panel-actions></div></details>`;
 }
 function actionCatalog(){
  const groups=new Map([...ROOMS,null].map(room=>[room?.id??null,{room,options:[]}]));
  const targets=E.panelActionTargets(state,ROOMS)
   .sort((a,b)=>a.cy-b.cy||a.cx-b.cx||a.id.localeCompare(b.id));
  for(const target of targets){
   const {room}=target;
   const shortName=nm(target.label??E.actionTargetLabel(target.source,[room?.name,room&&state.rooms[room.id]?.name]));
   const label=target.kind==='light'?purposeTargetName(shortName,room):shortName;
   groups.get(room?.id??null).options.push({id:target.id,kind:target.kind,label,fullName:nm(target.name),actions:target.actions});
  }
  for(const {options} of groups.values()){
   const counts=new Map(),next=new Map();
   for(const {label} of options)counts.set(label,(counts.get(label)||0)+1);
   for(const option of options){
    const label=option.label;
    if(counts.get(label)<2)continue;
    let number=next.get(label)||0;
    do{option.label=`${label} ${++number}`;}while(counts.has(option.label));
    next.set(label,number);
   }
  }
  const populated=[...groups.values()].filter(group=>group.options.length);
  const byId=new Map(populated.flatMap(({room,options})=>options.map(target=>[target.id,{...target,purposeLabel:purposeTargetName(target.label,room)}])));
  const referenced=new Set(state.furniture.flatMap(f=>f.panelActions?.map(action=>action.targetId)||[]));
  for(const source of state.furniture){
   if(!referenced.has(source.id)||byId.has(source.id)||!FurnishProducts.family(source,'window-covering'))continue;
   const room=E.roomFor(ROOMS,source.cx,source.cy);
   const label=nm(E.actionTargetLabel(source,[room?.name,room&&state.rooms[room.id]?.name]));
   byId.set(source.id,{label,kind:'covering',purposeLabel:`${purposeTargetName(label,room)}（待接入）`,actions:[],pending:true});
  }
  const parents=E.supplyParents(state.furniture),switches=[];
  for(const source of state.furniture){
   if(!FurnishProducts.wiredSwitch(source))continue;
   const {number,room}=relations.locations.get(source.id)||{};
   const label=[number,room&&roomName(room),FurnishProducts.panelSpec(source).label].filter(Boolean).join(' · ');
   const option={id:source.id,kind:'supply',label,purposeLabel:'为 '+(number||source.name)+' 供电',actions:['supply']};
   byId.set(source.id,option);
   switches.push(option);
  }
  return {groups:populated,targets:byId,parents,switches};
 }
 function purposeTargetName(label,room){
  if(!room)return label;
  const area=roomName(room);
  const sharedRoom=area==='客餐厅'||room.name==='客餐厅';
  if(label.startsWith(area)||sharedRoom&&/^(客厅|餐厅)/.test(label))return label;
  return area+(/[\u3400-\u9fff]$/.test(area)&&/^[\u3400-\u9fff]/.test(label)?'':' · ')+label;
 }
 function purposeRows(keys,entries,targets,splitKinds=false){
  return keys.flatMap(({key,label,gestures})=>gestures.flatMap(gesture=>{
   const actions=new Map();
   for(const entry of entries){
    if(entry.key!==key||entry.gesture!==gesture||!entry.targetId)continue;
    const target=targets.get(entry.targetId);
    const action=entry.action==='supply'?'':target&&!target.pending&&!target.actions.includes(entry.action)
     ?'动作待核对':actionNames[entry.action];
    const kind=splitKinds?target?.kind:'';
    const group=kind+'-'+action;
    if(!actions.has(group))actions.set(group,{kind,action,names:[]});
    actions.get(group).names.push(target?.purposeLabel||'设备待核对');
   }
   if(!actions.size)return [];
   return [{key,label,gesture,actions:[...actions.values()]}];
  }));
 }
 const describeActions=row=>row.actions.map(({action,names})=>[action,names.join('、')].filter(Boolean).join(' ')).join('；');
 const switchFinish=f=>/^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(f.color)?f.color:'#f5f5f2';
 function previewActions(f,key,gesture,entries,targets){
  if(previewOwner!==state){clearActionPreview();previewOwner=state;}
  const actions=entries.filter(entry=>entry.targetId);
  const lamps=FurnishDesign.sceneSettings(state.scene3d).lamps;
  const results=E.testPanelActions(f,key,gesture,state,previewStates,lamps,actions);
  if(results[0]?.status==='unpowered')return '上级开关已断电，试按无效';
  const work={...state,furniture:state.furniture.map(item=>item.id===f.id?{...item,panelActions:actions}:item)};
  const parents=E.supplyParents(work.furniture);
  const effective=parents.size?E.supplyLights(work,parents,previewStates,lamps):new Map();
  for(const result of results)if(result.status==='light'&&!effective.has(result.targetId))effective.set(result.targetId,result.value);
  let redraw=false;
  for(const [targetId,value] of effective){
   const target=getF(targetId);
   const product=target?.type&&FurnishProducts.definition(target);
   if(!(product?.downlight||product?.panelLight||product?.heaterLight)||previewLights.get(targetId)===value)continue;
   previewLights.set(targetId,value);
   redraw=true;
  }
  if(redraw)window.View3D?.refreshSwitchLights();
  return results.map(({targetId,status,value,command})=>{
   const device=targets.get(targetId),name=device?.label||'设备';
   if(status==='supply')return name+(value?' · 已恢复供电':' · 已断电');
   const outcome=command?curtainCommands[command]:status==='unavailable'?(device?.pending?'待接入':'待核对'):status==='light'?(value?'已开灯':'已关灯'):(value?'已打开':'已关闭');
   return name+' · '+outcome;
  }).join('　');
 }
 let sceneSwitchHost=null,sceneSwitchView=null;
 function sceneSwitchSelection(){
  const ids=selIds();
  if(!active()||!is3D()||ids.length!==1||globalThis.FurnishWaterUI?.active()||FurnishWiringUI.active())return null;
  const f=getF(ids[0]);
  return FurnishProducts.panelKeys(f).length?f:null;
 }
 function hideSceneSwitch(){
  if(sceneSwitchView)sceneSwitchView.dismissed=true;
  if(sceneSwitchHost)sceneSwitchHost.hidden=true;
 }
 function openSceneSwitch(f){
  if(sceneSwitchView?.id===f.id){
   sceneSwitchView.dismissed=false;
   if(sceneSwitchView.point){
    positionSceneSwitch(f,sceneSwitchView.point);
    sceneSwitchHost?.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    return;
   }
  }
  View3D.focusSelection({itemId:f.id});
 }
 function createSceneSwitch(){
  const host=document.createElement('section');
  host.className='electrical-scene-switch';
  host.setAttribute('aria-label','场景开关操作');
  for(const event of ['pointerdown','click','dblclick','wheel'])host.addEventListener(event,e=>e.stopPropagation());
  host.addEventListener('keydown',e=>{
   e.stopPropagation();
   if(e.key==='Escape'){e.preventDefault();hideSceneSwitch();$('#view3d canvas')?.focus({preventScroll:true});}
  });
  $('#view3d').append(host);
  return host;
 }
 function placeSceneSwitch(host,{x,y,width,height,halfWidth,halfHeight}){
  const margin=10,gap=10,bounds=host.parentElement.getBoundingClientRect();
  const rail=$('.canvas-rail')?.getBoundingClientRect(),light=$('.scene-light')?.getBoundingClientRect();
  const minTop=light?.height?Math.max(margin,light.bottom-bounds.top+gap):margin;
  const maxBottom=rail?.height?Math.min(height-margin,rail.top-bounds.top-gap):height-margin;
  host.style.maxHeight=`${Math.max(0,Math.floor(maxBottom-minTop))}px`;
  const w=host.offsetWidth,h=host.offsetHeight;
  const sideGap=halfWidth+gap,verticalGap=halfHeight+gap;
  let left=x+sideGap,top=y-20;
  if(left+w>width-margin)left=x-w-sideGap;
  if(left<margin){left=x-w/2;top=y>height/2?y-h-verticalGap:y+verticalGap;}
  left=Math.max(margin,Math.min(width-w-margin,left));
  top=Math.max(minTop,Math.min(maxBottom-h,top));
  host.style.transform=`translate(${Math.round(left)}px, ${Math.round(top)}px)`;
 }
 function positionSceneSwitch(f,point){
  if(!f)sceneSwitchView=null;
  else if(sceneSwitchView?.work!==state||sceneSwitchView.id!==f.id)sceneSwitchView={work:state,id:f.id,dirty:true};
  const view=sceneSwitchView;
  if(view)view.point=point;
  if(!point||!view||view.dismissed){if(sceneSwitchHost)sceneSwitchHost.hidden=true;return;}
  const host=sceneSwitchHost??=createSceneSwitch();
  host.hidden=false;
  if(view.dirty||view.source!==f.panelActions||view.variant!==f.panelVariant){
   view.dirty=false;view.source=f.panelActions;view.variant=f.panelVariant;
   host.innerHTML=`<div class="electrical-scene-switch-header"><strong>${esc(`${point.label} · ${panelStyle(f).label}`)}</strong><button type="button" class="btn" data-scene-switch-close aria-label="收起按键浮层">×</button></div>
    <div data-panel-actions></div>`;
   host.querySelector('[data-scene-switch-close]').onclick=()=>{
     hideSceneSwitch();$('#view3d canvas')?.focus({preventScroll:true});
   };
   bindActions(host.querySelector('[data-panel-actions]'),f,physicalLocked(f),()=>{if(view.point)placeSceneSwitch(host,view.point);});
  }
  placeSceneSwitch(host,point);
 }
 function updateSwitchPurpose(f,targets){
  const purpose=$('#panel [data-switch-purpose]');
  if(purpose?.dataset.switchPurpose!==f.id)return;
  const {entries}=draftFor(f),keys=FurnishProducts.panelKeys(f);
  const rows=purposeRows(keys,entries,targets).map(row=>`<div><dt>${esc(row.label)} · ${triggerNames[row.gesture]}</dt><dd>${esc(describeActions(row))}</dd></div>`).join('');
  const pending=!!actionsDraft.methods.size||JSON.stringify(entries)!==JSON.stringify(f.panelActions||[]);
  const summary=(rows?`<dl>${rows}</dl>`:'<p class="muted">尚未配置按键用途</p>')+
   (pending?'<small class="muted">按键配置待应用</small>':'');
  if(purpose.innerHTML!==summary)purpose.innerHTML=summary;
 }
 function bindActions(host,f,locked,resized=()=>{}){
  const draft=draftFor(f),entries=draft.entries,keys=FurnishProducts.panelKeys(f),disabled=locked?'disabled':'';
  const finish=switchFinish(f),ownRoom=E.roomFor(ROOMS,f.cx,f.cy),catalog=actionCatalog();
  const local=ownRoom&&catalog.groups.find(group=>group.room===ownRoom);
  const groups=local?[local,...catalog.groups.filter(group=>group!==local)]:catalog.groups;
  const canLimit=local&&groups.length>1,targets=catalog.targets;
  const ancestors=new Set();
  for(let id=f.id;id;id=catalog.parents.get(id))ancestors.add(id);
  const supplies=FurnishProducts.wiredSwitch(f)?catalog.switches.filter(s=>!ancestors.has(s.id)&&(!catalog.parents.has(s.id)||catalog.parents.get(s.id)===f.id)):[];
  const upstream=catalog.parents.get(f.id);
  const targetOptions=(selected,action)=>{
   if(action==='supply')return '<option value="">请选择下级开关</option>'+supplies.map(s=>
    `<option value="${esc(s.id)}" ${s.id===selected?'selected':''}>${esc(s.label)}</option>`).join('');
   const target=targets.get(selected),pending=target?.pending?`${target.label}（待接入）`:selected&&!target?'设备待核对':'';
   return `<option value="">请选择设备</option>${pending?`<option value="${esc(selected)}" selected>${esc(pending)}</option>`:''}`+
    groups.map(({room,options})=>{
     const visible=!canLimit||draft.showOtherTargets||room===ownRoom?options:options.filter(option=>option.id===selected);
     return visible.length?`<optgroup label="${esc(roomName(room))}">${visible.map(({id,label,fullName})=>
      `<option value="${esc(id)}" title="${esc(fullName)}" ${id===selected?'selected':''}>${esc(label)}</option>`).join('')}</optgroup>`:'';
    }).join('');
  };
  // Method overrides apply to a pair of panels. The actual common lights
  // follow the draft, including a newly selected target before Apply.
  const peerControls=()=>{
   if(!entries.some(a=>targets.get(a.targetId)?.kind==='light'))return '';
   const furniture=state.furniture.map(item=>item.id===f.id?{...item,panelActions:entries}:item);
   const {links,locations,shared}=E.controlPairs({furniture,ceilings:state.ceilings},ROOMS);
   const rows=[];
   for(const [id,lights] of shared.get(f.id)||[]){
    const peer=getF(id),number=locations.get(id).number;
    const common=[...lights].map(target=>targets.get(target)?.label).filter(Boolean);
    const kinds=links.get(f.id).get(id);
    const selected=draft.methods.get(id)??(kinds.size===2?'both':[...kinds][0]||'');
    const options=[['','共控（不指定接法）'],['mijia','智能双控'],['wired','有线双控'],['both','有线和智能双控']];
    rows.push(`<label class="electrical-trigger"><span>${esc(number)} · ${esc(common.join('、'))}</span><select data-control-peer="${esc(peer.id)}" ${locked||physicalLocked(peer)?'disabled':''}>${options.map(([value,label])=>`<option value="${value}" ${value===selected?'selected':''}>${label}</option>`).join('')}</select></label>`);
   }
   return rows.length?'<strong>共控方式（可选）</strong><p class="muted">同一盏灯自动关联。接法按两块面板记录。</p>'+rows.join(''):'';
  };
  const report=message=>{host.querySelector('[data-action-result]').textContent=message;resized();};
  const render=()=>{
   updateSwitchPurpose(f,targets);
   const {key,gestures}=keys[draft.key]||keys[0];
   const savedTrigger=draft.triggers.get(key);
   const gesture=gestures.includes(savedTrigger)?savedTrigger:gestures[0];
   const slot=entries.map((entry,i)=>({entry,i})).filter(({entry})=>entry.key===key&&entry.gesture===gesture);
   host.innerHTML=`<strong data-action-type>${E.switchType(FurnishProducts.panelSpec(f))}开关</strong>${upstream?`<p class="muted" data-supply-parent>由 ${esc(targets.get(upstream)?.label)} 供电 · ${E.powered(f.id,catalog.parents,previewStates)?'已通电':'已断电'}</p>`:''}<div class="electrical-switch-face" role="group" aria-label="开关正面" style="--switch-face:${finish};--switch-keys:${keys.length}">
    ${keys.map(item=>`<button type="button" data-action-key="${item.key}" aria-pressed="${item.key===key}"><span>${item.label}</span></button>`).join('')}
   </div><label class="electrical-trigger">触发方式<select data-action-gesture>${gestures.map(option=>`<option value="${option}" ${option===gesture?'selected':''}>${triggerNames[option]}</option>`).join('')}</select></label>
   <div class="actions"><button class="btn" type="button" data-action-add="${key}:${gesture}" ${locked||!groups.length?'disabled':''}>添加动作</button>${supplies.length?`<button class="btn" type="button" data-action-supply="${key}:${gesture}" ${disabled}>串级供电</button>`:''}<button class="btn" type="button" data-action-test="${key}:${gesture}" ${slot.length?'':'disabled'}>试按</button></div>
   ${canLimit&&slot.some(({entry})=>entry.action!=='supply')?`<label class="electrical-device-scope"><input type="checkbox" data-action-other-rooms ${draft.showOtherTargets?'checked':''} ${disabled}>显示其他区域设备</label>`:''}
   ${slot.map(({entry,i})=>{
     return `<div class="electrical-action-row" data-action-index="${i}">
      <label>${entry.action==='supply'?'下级开关':'设备'}<select data-action-target ${disabled}>${targetOptions(entry.targetId,entry.action)}</select></label>
      <label>动作<select data-action-verb ${disabled}>${actionOptions(targets.get(entry.targetId),entry.action)}</select></label>
      <button class="btn danger" type="button" data-action-remove aria-label="移除此动作" ${disabled}>移除</button>
     </div>`;
    }).join('')}<div data-control-peers>${peerControls()}</div><p class="muted" data-action-result role="status"></p><div class="actions"><button class="btn primary" type="button" data-actions-save ${disabled}>应用按键配置</button><button class="btn" type="button" data-actions-reset>重置试按</button></div>`;
   resized();
  };
  render();
  host.onchange=e=>{
   if(e.target.matches('[data-control-peer]')){
    draft.methods.set(e.target.dataset.controlPeer,e.target.value);
    updateSwitchPurpose(f,targets);
    return;
   }
   if(e.target.matches('[data-action-other-rooms]')){
    draft.showOtherTargets=e.target.checked;
    render();host.querySelector('[data-action-other-rooms]').focus({preventScroll:true});
    return;
   }
   if(e.target.matches('[data-action-gesture]')){
    draft.triggers.set((keys[draft.key]||keys[0]).key,e.target.value);
    render();host.querySelector('[data-action-gesture]').focus({preventScroll:true});
    return;
   }
   const row=e.target.closest('[data-action-index]');
   if(!row||locked)return;
   const entry=entries[Number(row.dataset.actionIndex)];
   if(e.target.matches('[data-action-target]')){
    entry.targetId=e.target.value;
    host.querySelector('[data-control-peers]').innerHTML=peerControls();
    e.target.innerHTML=targetOptions(entry.targetId,entry.action);
    const target=targets.get(entry.targetId);
    if(entry.action!=='supply'&&!target?.actions.includes(entry.action))entry.action='toggle';
    row.querySelector('[data-action-verb]').innerHTML=actionOptions(target,entry.action);
   }else if(e.target.matches('[data-action-verb]'))entry.action=e.target.value;
   updateSwitchPurpose(f,targets);
  };
  host.onclick=e=>{
   const btn=e.target.closest('button');
   if(!btn)return;
   const {actionKey,actionAdd,actionSupply,actionTest}=btn.dataset;
   try{
    if(actionKey!==undefined){
     draft.key=Number(actionKey);
     render();host.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
     return;
    }
    if(actionTest){
     const [key,gesture]=actionTest.split(':');
     report(previewActions(f,Number(key),gesture,entries,targets));
     return;
    }
    if(btn.hasAttribute('data-actions-reset')){clearActionPreview();render();report('已重置模拟状态');return;}
    if(locked||physicalLocked(getF(f.id)))return;
    if(actionAdd||actionSupply){
     if(entries.length>=FurnishProducts.panelActions.maxActions)throw Error('已达到此面板的动作数量上限');
     const [key,gesture]=(actionAdd||actionSupply).split(':');
     entries.push({key:Number(key),gesture,targetId:'',action:actionSupply?'supply':'toggle'});
     render();
     host.querySelector(`[data-action-index="${entries.length-1}"] [data-action-target]`)?.focus();
    }else if(btn.hasAttribute('data-action-remove')){
     entries.splice(Number(btn.closest('[data-action-index]').dataset.actionIndex),1);
     render();
    }else if(btn.hasAttribute('data-actions-save')){
     const current=getF(f.id),next=entries.length?FurnishProducts.validateField(current,'panelActions',entries):undefined;
     const changes=new Map();
     function assign(source,targetId,methods){
      const links=(changes.get(source)??source.panelLinks??[]).filter(l=>l.targetId!==targetId);
      if(methods.length)links.push({targetId,methods});
      changes.set(source,links.length?FurnishProducts.validateField(source,'panelLinks',links):[]);
     }
     for(const select of host.querySelectorAll('[data-control-peer]')){
      const id=select.dataset.controlPeer;
      if(!draft.methods.has(id))continue;
      const peer=getF(id);
      if(!peer||physicalLocked(peer))throw Error('关联开关不可编辑');
      const methods=select.value==='both'?['wired','mijia']:select.value?[select.value]:[];
      assign(current,id,methods);assign(peer,f.id,methods);
     }
     mutate(()=>{
      if(next)current.panelActions=next;else delete current.panelActions;
      for(const [item,links] of changes)if(links.length)item.panelLinks=links;else delete item.panelLinks;
     },{appearanceEdit:true});
     clearActionPreview();
     toast('已应用按键配置');
    }
   }catch(error){report(error.message);}
  };
 }
 function showPoints(){
  if(ui.planMode!=='electrical'||FurnishWaterUI.active()||FurnishWiringUI.active())return;
  if(!narrow())drawer('lib',true);
  if($('#electrical-list-dock').hidden)setListOpen(true);
 }
 function setListOpen(open){
  const dock=$('#electrical-list-dock'),button=$('#electrical-list'),restoreFocus=dock.contains(document.activeElement);
  if(open)closeDrawers();
  dock.hidden=!open;
  window.FurnishTaskNavigation?.sync();
  if(!open)$('#point-search').value='';
  $('.app').classList.toggle('electrical-list-open',open);
  button.setAttribute('aria-expanded',String(open));
  const entry=$('#electrical-show-points');
  if(entry)entry.hidden=open;
  if(open){refreshList();$('#electrical-list-close').focus({preventScroll:true});}
  else if(restoreFocus)(entry?.getClientRects().length?entry:$('#project-stage-actions [data-project-action="design-services"]')||button).focus({preventScroll:true});
 }
 function panel(p){
  if(!active())return false;
  if(lighting()){lightingPanel(p);return true;}
  if(globalThis.FurnishWaterUI?.panel(p))return true;
  if(globalThis.FurnishWiringUI?.panel(p))return true;
  const f=selItems().length===1&&selItems()[0],rows=E.points(state,canvasEffectivePlan()),locked=f&&physicalLocked(f);
  const listOpen=p.querySelector('#electrical-panel-list')?.open??!f;
  p.innerHTML=`<section class="electrical-panel"><h3>${tr('电位预留','Electrical points')} <span class="muted">${rows.length} 个点位</span></h3><p class="muted">家具、墙体和柜体结构只读。开合柜门可查看柜内点位；面板可贴墙或贴柜体板面。</p><div class="actions"><button class="btn primary" id="electrical-add">${adding?'取消放置':'＋ 添加面板'}</button><button class="btn" id="electrical-show-points" aria-controls="electrical-list-dock" ${$('#electrical-list-dock').hidden?'':'hidden'}>${tr('点位清单','Point list')}</button><button class="btn" id="electrical-wiring">布线</button><button class="btn" id="electrical-exit">返回家具布局</button></div>${f?editor(f,rows.find(r=>r.id===f.id),locked):is3D()?'<p>从点位清单选择面板并定位。</p>':'<p>点选编号编辑面板，放大图纸查看类型和标高。</p>'}<details ${poseHost?'open':''}><summary>柜门／抽屉开合</summary><label>选择柜体<select id="electrical-host"><option value="">请选择</option>${state.furniture.filter(f=>(f.cabinet||f.kitchen)&&FurnishLayers.visible(state,'furniture:'+f.id)).map(f=>`<option value="${esc(f.id)}" ${poseHost===f.id?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label><div class="actions"><button class="btn" id="electrical-open">全部打开</button><button class="btn" id="electrical-close">全部关闭</button><button class="btn" id="electrical-3d">三维逐扇开合</button></div><small>仅改变开启状态；柜体尺寸、位置和结构保持。原来锁定的柜体仍受保护。</small></details><details id="electrical-panel-list" ${listOpen?'open':''}><summary>点位清单</summary><div id="electrical-inline-rows">${listContent(rows)}</div></details><p id="electrical-error" class="project-error" role="alert"></p></section>`;
  p.querySelector('#electrical-add').onclick=async()=>{
   const fromScene=is3D();
   if(fromScene){await setView('2d');if(is3D()||!active())return;}
   adding=fromScene||!adding;renderPanel();afterRender();
  };p.querySelector('#electrical-exit').onclick=()=>setMode('furniture');
  p.querySelector('#electrical-show-points').onclick=showPoints;
  p.querySelector('#electrical-wiring').onclick=()=>$('#wiring-toggle').click();
  bindList(p);
  p.querySelector('#electrical-host').onchange=e=>{poseHost=e.target.value;};
  const report=fn=>{try{fn();}catch(e){p.querySelector('#electrical-error').textContent=e.message;}};
  p.querySelector('#electrical-open').onclick=()=>report(()=>opening(true));p.querySelector('#electrical-close').onclick=()=>report(()=>opening(false));
  p.querySelector('#electrical-3d').onclick=()=>{setView('3d');if(poseHost)window.View3D?.flyToRoom(roomAt(getF(poseHost).cx,getF(poseHost).cy)?.id);};
  if(f){
   bindEditor(p,f,report);
   const actions=p.querySelector('[data-panel-actions]'),open=p.querySelector('[data-open-scene-switch]');
   if(actions)bindActions(actions,f,locked);
   if(open){updateSwitchPurpose(f,actionCatalog().targets);open.onclick=()=>openSceneSwitch(f);}
  }
  return true;
 }
 function panelStyle(f){return FurnishProducts.panelSpec(f)||FurnishProducts.definition(f).trackSocket;}
 function recordedPurpose(f){
  const style=panelStyle(f),value=E.pointName(f.name);
  const defaultNames=[style.label,style.listLabel,style.legacyLabel,style.legacyListLabel,FurnishProducts.kind(f),libItem(f)?.[1]];
  return defaultNames.includes(value)?'':value;
 }
 function replacePanel(f){
  if(physicalLocked(f))return;
  const owner=state,planId=PLAN.id,before=JSON.stringify(f),products=FurnishProducts;
  const items=LIB.flatMap(c=>c.items).filter(it=>E.panel({type:it[0]}));
  const wall=items.find(it=>products.supports({type:it[0]},'panelVariant'));
  const choices=new Map(),groups=new Map();
  const add=(id,group,label,item,variant)=>{
   choices.set(id,{item,variant});
   if(!groups.has(group))groups.set(group,[]);
   groups.get(group).push(`<option value="${esc(id)}">${esc(label)}</option>`);
  };
  if(wall)for(const [variant,style] of Object.entries(products.panelOptions)){
   if(f.type===wall[0]&&products.value(f,'panelVariant')===variant)continue;
   add(variant,E.switchGroup(style),products.panelProductLabel(style),wall,variant);
  }
  for(const item of items){
   if(f.type===item[0]||!products.definition(item[0])?.trackSocket)continue;
   add(item[0],'轨道插座',item[1],item);
  }
  const proposal=()=>{
   const current=getF(f.id),choice=choices.get($('#electrical-replacement-kind').value);
   if(state!==owner||PLAN.id!==planId||JSON.stringify(current)!==before||physicalLocked(current))throw Error('点位已变化，请重新打开原位替换');
   if(!choice)return null;
   const [candidate]=createCatalogFurniture(choice.item,0,0);
   const next=E.replacePanel(current,candidate,choice.variant,canvasEffectivePlan(),state);
   if(!recordedPurpose(current))next.name=E.renamePoint(current.name,panelStyle(next).label);
   return next;
  };
  const describe=()=>{
   const status=$('#electrical-replacement-result'),apply=$('#dlgActions .primary');
   try{
    const next=proposal();apply.disabled=!next;
    if(!next){status.textContent='';return;}
    const lost=(f.panelActions?.length||0)-(next.panelActions?.length||0);
    const changesRoute=(state.wireRoutes||[]).some(route=>route.points.some(p=>p.furnitureId===f.id)&&route.kind!==E.endpointKind(next));
    status.textContent=[`${next.w} × ${products.height(next)} mm`,lost?`${lost} 条按键动作随款式更换移除`:'',changesRoute?'原接线类别需要核对':''].filter(Boolean).join(' · ');
   }catch(error){apply.disabled=true;status.textContent=error.message;}
  };
  openDialog({title:'原位替换面板',body:`<div class="form"><label class="full">替换成<select id="electrical-replacement-kind"><option value="">选择插座或开关款式</option>${[...groups].map(([name,options])=>`<optgroup label="${esc(name)}">${options.join('')}</optgroup>`).join('')}</select></label></div><p class="muted" id="electrical-replacement-result" role="status"></p>`,
   actions:[{label:'取消'},{label:'确认替换',cls:'primary',fn:()=>{
    try{
     const next=proposal();if(!next)return false;
     mutate(()=>{state.furniture[state.furniture.findIndex(member=>member.id===f.id)]=next;},{preservePanelPosition:true});
     toast('已原位替换面板',{label:'撤销',fn:undo});
    }catch(error){$('#electrical-replacement-result').textContent=error.message;return false;}
   }}],onOpen:()=>{$('#electrical-replacement-kind').onchange=describe;describe();}});
 }
 function editor(f,r,locked){
  const dis=locked?'disabled':'',surfaces=geometry();
  const usage=FurnishProducts.panelKeys(f).length?`<section class="electrical-switch-purpose"><h3>用途</h3><div data-switch-purpose="${esc(f.id)}" aria-live="polite"></div></section>`
   :`<div class="form"><label class="full">用途<input name="purpose" maxlength="160" value="${esc(recordedPurpose(f))}" ${dis}></label></div>`;
  return `<form id="electrical-form">
    ${propertyObjectHeader('',`${r.number} · ${r.variant.label}`,{meta:locked?'<p class="property-lock">已锁定</p>':''})}
    ${furniturePriceField(f,locked)}
    <div class="form"><div class="full electrical-type-row"><div><small class="muted">${E.switchType(r.variant)||'名称（款式）'}</small><div data-electrical-style>${esc(r.variant.label)}</div></div><button type="button" class="btn outline" data-electrical-replace ${dis}>原位替换</button></div>${panelColorSelect(f,'name="panelColor"',dis)}${networkPortControl(f,dis)}</div>${usage}
    <h3>安装高度</h3>${propertyMetrics([['完成面底高',height(r.finishedBottom),r.finishedBottom===null?'':'mm'],['完成面中心高',height(r.finishedCenter),r.finishedCenter===null?'':'mm']])}
    <div class="form"><label class="full">底部离地 · 方案基准 (mm)<input name="bottom" type="number" min="0" max="20000" step="any" value="${r.bottom}" ${dis}></label></div><h3>位置与朝向</h3><div class="form"><label>中心 X (mm)<input name="cx" type="number" step="any" value="${f.cx}" ${dis}></label><label>中心 Y (mm)<input name="cy" type="number" step="any" value="${f.cy}" ${dis}></label><label>朝向 (°)<input name="rot" type="number" step="any" value="${f.rot}" ${dis}></label></div><div class="actions"><button class="btn primary" type="submit" ${dis}>应用面板属性</button></div></form>${actionEditor(f)}<details class="property-fold" data-property-fold="electrical-surface"><summary>贴墙／柜体侧面定位</summary><p class="muted">先应用高度，再选择该高度实际存在的板面。起点距离按面板中心计；放置后可继续独立调整。</p><label>安装面<select id="electrical-surface" ${dis}><option value="">请选择安装面</option>${surfaces.map((s,i)=>`<option value="${esc(s.key)}">${esc(s.label)} · 面${i+1} · ${Number(s.length.toFixed(1))} mm</option>`).join('')}</select></label><label>沿面中心距起点 mm<input id="electrical-offset" type="number" step="any" ${dis}></label><p id="electrical-surface-info" class="muted"></p><button class="btn" id="electrical-place" ${dis}>贴此面放置</button></details><div class="actions"><button class="btn" data-act="dup" ${dis}>复制面板</button><button class="btn danger" data-act="del" ${dis}>删除面板</button></div>`;
 }
 function bindEditor(p,f,report){
  const form=p.querySelector('#electrical-form');
  const price=form.querySelector('#fP'),displayedPrice=price.value;
  form.querySelector('[data-electrical-replace]').onclick=()=>replacePanel(getF(f.id));
  form.onsubmit=e=>{
   e.preventDefault();
   report(()=>{
    const current=getF(f.id);
    if(physicalLocked(current))throw Error('面板已锁定，请返回家具布局解锁');
    const data=new FormData(form);
    const number=key=>{
     const value=data.get(key);
     if(!String(value).trim()||!Number.isFinite(Number(value)))throw Error('请输入有效数值');
     return Number(value);
    };
    const next={...current};
    if(data.has('networkPort'))next.networkPort=FurnishProducts.validateField(current,'networkPort',data.get('networkPort')==='on');
    const purpose=data.get('purpose');
    if(purpose!==null){
     const input=E.pointName(purpose);
     if(input||recordedPurpose(current))next.name=E.renamePoint(current.name,input||panelStyle(next).label);
    }
    if(price.value!==displayedPrice)setFurniturePrice(next,readFurniturePrice(price));
    const color=data.get('panelColor');
    if(FurnishProducts.panelColorPresets(next).some(([hex])=>hex===color))next.color=color;
    Object.assign(next,{cx:number('cx'),cy:number('cy'),rot:norm(number('rot')),mountHeight:FurnishProducts.validateField(current,'mountHeight',number('bottom'))});
    mutate(()=>FurnishProducts.applyPanelEdit(current,next));
   });
  };
  const input=p.querySelector('#electrical-surface'),offset=p.querySelector('#electrical-offset');input.onchange=()=>{const s=geometry().find(s=>s.key===input.value);if(!s)return;offset.value=String(Number((s.length/2).toFixed(2)));p.querySelector('#electrical-surface-info').textContent=`起点 (${s.a.map(v=>Number(v.toFixed(1))).join(', ')}) → 终点 (${s.b.map(v=>Number(v.toFixed(1))).join(', ')})；中心距起点 ${f.w/2}～${Number((s.length-f.w/2).toFixed(1))} mm`;};
  p.querySelector('#electrical-place').onclick=()=>report(()=>{if(physicalLocked(getF(f.id)))throw Error('面板已锁定');const s=geometry().find(s=>s.key===input.value);if(!s)throw Error('请选择有效安装面');if(!offset.value.trim())throw Error('请输入中心距起点');const next=E.place(getF(f.id),s,Number(offset.value));mutate(()=>Object.assign(getF(f.id),next));});
 }
 function opening(open){
  const f=getF(poseHost);if(!f)throw Error('请先选择柜体');if(physicalLocked(f))throw Error('柜体已锁定，请返回家具布局解锁');
  const C=FurnishCabinet,B=FurnishCabinetBuilder;
  if(f.cabinet?.version===2){const next=B.setOpening(f,open);mutate(()=>Object.assign(getF(f.id),next),{sceneFirst:true});return;}
  if(f.cabinet?.version===3){const next=FurnishCornerCabinet.setOpening(f,open);mutate(()=>Object.assign(getF(f.id),next),{sceneFirst:true});return;}
  throw Error('此组合柜请使用三维逐扇开合');
 }
 window.addEventListener('load',()=>{
  document.querySelectorAll('[data-plan-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.planMode));
  const dock=$('#electrical-list-dock');
  $('#electrical-list').onclick=()=>setListOpen(dock.hidden);
  for(const id of ['wiring','water'])$('#'+id+'-toggle').onclick=()=>{
   const editor=id==='water'?FurnishWaterUI:FurnishWiringUI;
   if(editor.active())return editor.close();
   if(FurnishWaterUI.hasDraft()||FurnishWiringUI.hasDraft()){
    drawer('panel',true);return toast('请先保存或取消当前管线草稿');
   }
   FurnishWaterUI.leave();FurnishWiringUI.leave();
   const restoreHiddenPanel=$('#tgPanel').getAttribute('aria-expanded')!=='true';
   setListOpen(false);
   setMode('electrical');
   adding=false;
   drawer('panel',true);
   editor.open(restoreHiddenPanel);
   afterRender();
  };
  $('#electrical-list-close').onclick=()=>setListOpen(false);
  dock.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();setListOpen(false);}});
  if(!repositoryBooting){refreshRelations();afterRender();if(active())renderPanel();}
 });
 document.addEventListener('keydown',e=>{if(active()&&e.key==='Escape'&&adding){adding=false;renderPanel();afterRender();}},true);
 return {active,blocked,physicalLocked,assertEditable,setMode,showPoints,selection,selectionChanged,draw,refreshRelations,relatedIds,pairedOverlay,afterRender,pointer,panel,scopedRoom,visibleAt,updateCameraRoom,hiddenScenePanels,sceneSwitchSelection,positionSceneSwitch,lightPreview};
})();
