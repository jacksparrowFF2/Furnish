/* Live desktop operations. No file writes, alternate state, or alternate undo stack. */
(function(){
 'use strict';
 const clone=v=>JSON.parse(JSON.stringify(v)),core=FurnishMcpCore,receipts=new Map(),session=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
 let queue=Promise.resolve();
 const writes=new Set(core.tools.filter(t=>t.annotations.readOnlyHint===false).map(t=>t.name));
 function catalog(){return libAll().flatMap(c=>c.items.map(it=>({catalogKey:JSON.stringify([it[0],it[1],it[7]||null,it[9]||null,it[10]||null]),category:c.cat,it})));}
 function parameters(id,f=getF(id)){if(!f)throw Error('家具不存在：'+id);const def=FurnishProducts.definition(f),productFields=new Set(def?.fields||[]);for(const key of ['mountHeight','panelActions','panelLinks','networkPort'])if(FurnishProducts.supports(f,key))productFields.add(key);const fields={...Object.fromEntries(Object.entries(core.commonParameters).map(([k,rule])=>[k,{...rule,value:f[k]??null}])),...Object.fromEntries([...productFields].map(k=>[k,{...FurnishProducts.fields[k],value:f[k]??null,default:def?.defaults?.[k]??null}]))};if(def?.inventoryArray&&!f.obj){fields.inventoryArray.readOnly=true;fields.arrayEdit={value:null,limits:def.inventoryArray,description:'阵列动作：新建{memberIds:[现有ID按顺序],arrayId:新ID,columns,rows,gapX,gapZ,gapY,pattern,angle}，须与原位置完全一致且不移动；已在阵列中时可编辑count/columns/rows/gapX/gapZ/gapY/pattern/angle，或{detach:true}。动作不持久化。'};}fields.replacementCatalogKey={type:'string',minLength:1,maxLength:2000,value:null,description:'使用list_catalog的catalogKey替换为单件模型，保持ID和中心；只写动作，不持久化此键'};if(FurnishCabinet.supported(f)&&!f.kitchen)fields.cabinet={value:f.cabinet??null,description:'完整 cabinet 结构替换，沿柜体核心校验'};if(FurnishCabinet.supported(f)&&!f.kitchen&&!FurnishCabinetBuilder.is(f))fields.cabinetUpgrade={type:'boolean',value:null,description:'true 显式升级支持的普通柜为组件柜，保留ID/位置/尺寸/参考价；不支持的结构拒绝。动作不持久化，不能与cabinet或替换动作混用。'};if(FurnishProducts.supports(f,FurnishProducts.curtainOpening.sideFields[0])){
  fields.curtainOpen.description='双帘联动比例（0 合拢，1 收起）；写入时清除旧的单侧覆盖。';
  for(const key of FurnishProducts.curtainOpening.sideFields){
   fields[key].default=FurnishProducts.value(f,'curtainOpen');
   fields[key].effective=FurnishProducts.value(f,key);
   fields[key].description='模型未镜像时面对窗帘的该侧；镜像时随帘片翻转。null 恢复双帘联动比例。';
  }
 }if(FurnishProducts.supports(f,'paperArray'))Object.assign(fields.paperArray,{value:FurnishProducts.paperArrayConfig(f),limits:def.paperArray,description:'完整阵列对象；单件尺寸和间距为mm。编辑自动计算w/d/h；null恢复原单层排列，保留单件尺寸。'});return {id,type:f.type,parameters:clone(fields),furniture:clone(f),semantics:'null 删除可选覆盖；嵌套对象整体替换。使用 update_furniture 调整位置和机身尺寸。'};}
 function visualReady(){ready();if(typeof drag!=='undefined'&&drag||ui.mA||!$('#dlg').hidden||globalThis.FurnishCatalog?.active()||globalThis.FurnishMaterialUI?.dirty()||globalThis.FurnishMaterialUI?.lighting())throw Error('请先结束拖动、绘制、模态编辑或临时预览');}
 function assertFurnitureEditable(f){
  if(FurnishElectricalUI.blocked(f))throw Error('插座工作模式下此家具只读，请先通过 set_work_mode 切换到 furniture：'+f.id);
  if(furnitureLocked(f))throw Error('家具或所在图层已锁定：'+f.id);
 }
 function cabinetModules(f){return f.kitchen?FurnishCabinetAssembly.modules(f).map(r=>({moduleId:r.id,label:r.label,editable:!!r.furniture&&FurnishCabinetBuilder.is(r.furniture),furniture:r.furniture})): [{moduleId:'body',label:f.name,editable:FurnishCabinetBuilder.is(f),furniture:f}];}
 async function camera(){const r=$('#stage').getBoundingClientRect();return {view:is3D()?'3d':'2d',camera:is3D()?await window.View3D.automationCamera():null,planView:clone(view),viewport:{x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)}};}
 function applyWork(work){FurnishElectrical.migratePointNames(work.furniture);FurnishProject.validateWork(work);const preview=clone(work);normalizeFurnitureEdit(preview,state);FurnishLayers.assertEditable(state,preview);FurnishProject.validateWork(preview);FurnishProject.validatePlanWork(PLAN,preview);mutate(()=>{state.furniture=work.furniture;if(work.objectLayers)state.objectLayers=work.objectLayers;else delete state.objectLayers;});}
 function editRoomDraft(draft,{split,merge,boundary}){
  const draftPoints=points=>points.map(({x,y})=>[x/draft.scale,y/draft.scale]);
  const regionValues=({id,name,use,mat})=>{
   if(mat!==undefined&&!Object.hasOwn(MATS,mat))throw Error('地面材料不存在');
   return {id,name:name.trim(),use,...(mat===undefined?{}:{mat,materialExplicit:true})};
  };
  if(split){
   const parts=split.parts.map(regionValues);
   return FurnishDraft.splitRegion(draft,split.roomId,{line:draftPoints(split.line),ids:parts.map(p=>p.id),parts});
  }
  if(merge)return FurnishDraft.mergeRegions(draft,merge.roomIds,regionValues(merge.result));
  return FurnishDraft.editZoneBoundary(draft,boundary.roomId,draftPoints(boundary.vertices));
 }
 function ceilings(){
  const plan=FurnishProject.effectivePlan(PLAN,state),data=clone(state.ceilings||{version:1,items:[]});
  return {ceilings:data,measurements:(data.regions||[]).map(r=>({id:r.id,...FurnishCeiling.heightMeasurements(plan,r.polygon,FurnishCeiling.regionItems(r).map(c=>c.kind==='flat'?c.height:c.height-Math.max(...FurnishCeiling.sectionPoints(c.section).map(v=>v.d))))})),sectionPresets:{plain:FurnishCeiling.sectionPreset('plain'),up:FurnishCeiling.sectionPreset('upMount')},heightSemantics:'region.height及构件标高为模型绝对mm；measurements为完成面派生读数，不直接回写height'};
 }
 function packProject(){return FurnishProject.pack({planId:PLAN.id,name:PLAN.name,current:clone(state),designs:clone(store.designs.filter(d=>d.planId===PLAN.id)),catalog:clone(store.custom||[])});}
 async function exportArtifact(args){
  visualReady();const start=revisionSource(),format=args.format;let content,mimeType,encoding='utf8';
  if(format==='project'){const packed=packProject();FurnishProject.previewPlan(FurnishProject.unpack(packed),PLANS);content=JSON.stringify(packed,null,2);mimeType='application/json';}
  else if(format==='quote_csv'){content=quoteCSV();mimeType='text/csv';}
  else if(format==='report_html'){content=FurnishDesignUI.reportHTML(PLAN.name+' · 装修方案',state.designNote||'',false,{dimensions:true,measurements:true,notes:true});mimeType='text/html';}
  else if(format==='plan_dxf'){content=FurnishDXFExport.drawing(FurnishProject.effectivePlan(PLAN,state),state);mimeType='application/dxf';}
  else if(format==='contractor_dxf'||format==='contractor_html'){
   const set=FurnishContractorExport.current();
   const cad=format==='contractor_dxf';
   content=cad?FurnishDXFExport.contractor(set):FurnishContractorExport.html(set);
   mimeType=cad?'application/dxf':'text/html';
  }
  else if(format==='handoff_html'){
   const version=await revision(start);
   if(start!==revisionSource())throw Error('导出期间方案发生变化，请重新读取后重试');
   content=FurnishHandoff.drawingSet({plan:FurnishProject.effectivePlan(PLAN,state),work:state,title:PLAN.name+' · 施工交底',revision:version,
    roomIds:args.roomIds,cabinetIds:args.cabinetIds,project:packProject()});mimeType='text/html';
  }
  else if(format==='scene_glb'){if(!is3D())throw Error('请先使用set_camera切换到3D，再导出生产GLB');await View3D.automationReady();const scene=await View3D.blenderScene({includeCeilings:args.includeCeilings===true,expandInstances:true});const bytes=new Uint8Array(scene.buffer);let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));content=btoa(text);encoding='base64';mimeType='model/gltf-binary';}
  else {if(is3D())throw Error('请先使用set_camera切回2D，再导出平面图');const prepared=preparePlanSVG({light:true,visibleLayers:false});let svg=prepared.svg;if(format==='plan_svg'){content=new XMLSerializer().serializeToString(svg);mimeType='image/svg+xml';}else{const size=FurnishDrawing.rasterSize(prepared.bounds);svg.setAttribute('width',size.width);svg.setAttribute('height',size.height);const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('平面图栅格化失败'));image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));});const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;canvas.getContext('2d').drawImage(image,0,0);content=canvas.toDataURL('image/png').split(',')[1];mimeType='image/png';encoding='base64';}}
  if(start!==revisionSource())throw Error('导出期间方案发生变化，请重新读取后重试');return {exported:true,revision:await revision(start),artifact:{format,mimeType,encoding,content,planId:args.planId}};
 }
 function applyCeilings(args){
  let next=clone(state);const regions=args.regions||[],removed=args.removeIds||[];
  for(const id of [...regions.map(r=>r.id),...removed]){const before=state.ceilings?.regions?.find(r=>r.id===id),after=regions.find(r=>r.id===id),parts=(state.ceilings?.items||[]).filter(c=>c.regionId===id);if(before&&after&&FurnishCeiling.sameValue(before,after))continue;if(parts.some(c=>FurnishLayers.locked(state,'ceiling:'+c.id))||!parts.length&&FurnishLayers.list(state).some(l=>l.id==='0'&&l.locked))throw Error('吊顶区域或默认图层已锁定：'+id);}
  for(const id of removed)next=FurnishCeiling.removeRegion(next,id);
  for(const region of regions)next=FurnishCeiling.setRegion(next,region);
  const remaining=new Set((next.ceilings?.items||[]).map(c=>'ceiling:'+c.id));
  if(next.objectLayers)for(const c of state.ceilings?.items||[])if(!remaining.has('ceiling:'+c.id))delete next.objectLayers.assignments['ceiling:'+c.id];
  FurnishLayers.assertEditable(state,next);FurnishProject.validateWork(next);FurnishProject.validatePlanWork(PLAN,next);
  mutate(()=>{if(next.ceilings)state.ceilings=next.ceilings;else delete state.ceilings;if(next.objectLayers)state.objectLayers=next.objectLayers;});
 }
 function ready(writing=false){
  if(repositoryBooting||storageWiping)throw Error('Furnish 尚未就绪');
  if(writing&&(typeof drag!=='undefined'&&drag||ui.mA||!$('#dlg').hidden))throw Error('请先完成当前拖动、绘制或编辑窗口');
  if(writing&&(!repositoryClient?.flush||repositoryClient.blocked||['error','conflict','loading'].includes(repositoryClient.status.mode)))throw Error('正式文件保存尚未就绪或存在冲突，请先处理保存状态');
 }
 function applyPanelVariant(f,value){
  FurnishProducts.applyPanelEdit(f,FurnishProducts.editPanelVariant(f,value??FurnishProducts.definition(f)?.defaults?.panelVariant));
  if(value===null)delete f.panelVariant;
 }
 const revisionSource=()=>JSON.stringify([session,store.updatedAt||null,PLAN.id,store.activeDesigns?.[PLAN.id]||null,state,store.designs.map(d=>[d.id,d.name,d.ts])]);
 async function revision(source=revisionSource()){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source))),v=>v.toString(16).padStart(2,'0')).join('');}
 async function inspectSource(args,staged){
  const result=FurnishProjectIntake.inspect(args,staged);
  if(result.payload)result.public.previewKey=await revision(JSON.stringify([args.fileName,result.public.sourceSha256,
   args.surveyFileName,result.public.evidenceSha256,FurnishMaterialSchedule.canonical(args.options)]));
  return result;
 }
 async function assertRevision(args){const source=revisionSource();if(args.planId!==PLAN.id||args.revision!==await revision(source)||source!==revisionSource())throw Error('当前方案已变化，请重新读取 revision');}
 function saving(){return {mode:repositoryClient?.status.mode||'cache',message:repositoryClient?.status.message||'',pending:!!repositoryClient?.pending};}
 function electricalRead(plan){
  const E=FurnishElectrical,relations=E.controlPairs(state,plan.rooms),parents=E.supplyParents(state.furniture);
  const point=id=>({id,number:relations.locations.get(id)?.number});
  return E.points(state,plan).map(row=>({
   id:row.id,number:row.number,name:E.displayName(getF(row.id)),
   roomId:row.room?.id??null,roomName:row.room?state.rooms?.[row.room.id]?.name||row.room.name:null,
   variant:row.variant.label,bottom:row.bottom,center:row.center,
   finishedBottom:row.finishedBottom,finishedCenter:row.finishedCenter,
   ...(parents.has(row.id)?{suppliedBy:point(parents.get(row.id))}:{}),
   ...(parents.size?{supplies:(getF(row.id).panelActions||[]).filter(a=>a.action==='supply').map(a=>({...point(a.targetId),key:a.key,gesture:a.gesture}))}:{}),
   related:[...(relations.links.get(row.id)||[])].map(([id,methods])=>({
    id,number:relations.locations.get(id).number,methods:[...methods]
   }))
  }));
 }
 async function read(includeDetails=false){
  ready();const p=FurnishProject.effectivePlan(PLAN,state),active=FurnishDesign.activeDesign(store,PLAN.id);
  const source=revisionSource(),result={plan:{id:PLAN.id,name:PLAN.name,bounds:clone(p.bounds),rooms:clone(p.rooms||[]),walls:clone(p.walls||[]),doors:clone(p.doors||[]),windows:clone(p.wins||[])},coordinates:{unit:'mm',position:'cx/cy 为户型模型坐标中的家具中心',dimensions:'w/d 为局部宽深；h 为机身高度，缺失高度保持未知；旋转与镜像按现有模型解释',rotationUnit:'degree'},activeDesign:active?{id:active.id,name:active.name}:null,workMode:ui.planMode,designs:store.designs.filter(d=>d.planId===PLAN.id&&d.editable).map(d=>({id:d.id,name:d.name})),furniture:clone(state.furniture),electricalPoints:electricalRead(p),save:saving(),mcp:{version:core.capabilityVersion,tools:core.tools.map(t=>t.name)},undo:{available:undoStack.length,redoAvailable:redoStack.length},...(includeDetails?{work:clone(state)}:{})};result.revision=await revision(source);return result;
 }
 function space(args){const passage=state.spaceThreshold||800,plan=FurnishProject.effectivePlan(PLAN,state),options={passage,...(args.focusIds?{focusIds:args.focusIds}:{}),scanPassages:true};if(args.focusIds?.some(id=>!getF(id)))throw Error('空间核对包含不存在的家具');const issues=FurnishProject.spaceCheck(plan,state.furniture,options).map(issue=>({...issue,confirmed:(state.spaceIgnored||[]).includes(FurnishProject.checkFingerprint(issue,plan,state.furniture,passage))}));return {passage,issues:clone(issues),count:issues.length,pending:issues.filter(i=>i.pending).length,limit:'按现有空间算法输出；未知信息不代表通过，未自动确认或移动家具。'};}
 async function execute(name,args,staged){
  core.validate(name,args);ready(writes.has(name)&&name!=='set_work_mode');
  if(['get_product_dossier','archive_product_reference','get_connection_status'].includes(name))throw Error('产品档案及连接检查须通过本机stdio入口调用，不在网页里直接执行');
  if(name==='get_current_plan')return read(args.includeDetails);
  if(name==='inspect_project_source'){const result=await inspectSource(args,staged);return result.public||result;}
  if(name==='check_route'){
   const source=revisionSource(),result=FurnishRoute.check(FurnishProject.effectivePlan(PLAN,state),state.furniture,args);
   return {...result,revision:await revision(source)};
  }
  if(name==='get_material_surfaces'){
   visualReady();if(!is3D())throw Error('请先使用 set_camera 切换到 3D');
   const source=revisionSource();await View3D.automationReady();
   if(source!==revisionSource())throw Error('模型准备期间方案发生变化，请重新读取');
   return {revision:await revision(source),surfaces:FurnishMaterialUI.automationSurfaces(),
    schemes:FurnishStylePresets.map(({id,zh,en})=>({id,name:tr(zh,en)})),doorStyles:FurnishProducts.styleAppearance.interiorDoorAppearance,
    procurement:FurnishMaterialSchedule.report(FurnishProject.effectivePlan(PLAN,state),state)};
  }
  if(name==='get_building'){
   const source=revisionSource(),draft=state.architecture?.draft;
   const roomBoundaries=(draft?.zones||[]).map(({id,poly})=>({roomId:id,vertices:poly.map(([x,y])=>({x:x*draft.scale,y:y*draft.scale}))}));
   const result={planId:PLAN.id,architecture:state.architecture?clone(state.architecture):null,floorFinishes:state.floorFinishes?clone(state.floorFinishes):null,wallFinishes:state.wallFinishes?clone(state.wallFinishes):null,wallTiling:state.wallTiling?clone(state.wallTiling):null,surveyEvidence:FurnishProjectIntake.readEvidence(state),roomSettings:clone(state.rooms),roomUses:FurnishDesign.uses,materials:Object.fromEntries(Object.entries(MATS).map(([id,material])=>[id,nm(material.name)])),plan:FurnishProject.effectivePlan(PLAN,state),roomBoundaries,unit:'mm',limit:'draft坐标仍沿其scale，梁上下标高为绝对mm；已确认承重基线不可改写。'};
   return {revision:await revision(source),...result};
  }
  if(name==='compare_designs'){const selected=args.designIds.map(id=>{const d=store.designs.find(d=>d.id===id&&d.planId===PLAN.id&&d.editable);if(!d)throw Error('只能比较当前户型已有的可编辑方案');const work=store.activeDesigns?.[PLAN.id]===id?clone(state):clone(d.work);FurnishProject.validateWork(work);return {id,name:d.name,work};}),[a,b]=selected,m1=new Map(a.work.furniture.map(f=>[f.id,f])),m2=new Map(b.work.furniture.map(f=>[f.id,f]));return {revision:await revision(),designs:selected.map(d=>({id:d.id,name:d.name,furnitureCount:d.work.furniture.length,budget:FurnishProject.estimate(FurnishProject.effectivePlan(PLAN,d.work),d.work,MATS,priceOf).total,procurement:FurnishPurchasing.summary(FurnishProject.effectivePlan(PLAN,d.work),d.work,MATS,priceOf).orderedAmount})),added:b.work.furniture.filter(f=>!m1.has(f.id)),removed:a.work.furniture.filter(f=>!m2.has(f.id)),changed:a.work.furniture.filter(f=>m2.has(f.id)&&JSON.stringify(f)!==JSON.stringify(m2.get(f.id))).map(f=>({id:f.id,before:f,after:m2.get(f.id)})),changedWorkFields:[...new Set([...Object.keys(a.work),...Object.keys(b.work)])].filter(k=>k!=='furniture'&&JSON.stringify(a.work[k])!==JSON.stringify(b.work[k]))};}
  if(name==='get_cabinet_components'){const f=getF(args.id);if(!f)throw Error('家具不存在');return {revision:await revision(),id:f.id,modules:cabinetModules(f).map(r=>({moduleId:r.moduleId,label:r.label,editable:r.editable,...(r.editable?{dimensions:{w:r.furniture.w,d:r.furniture.d,h:r.furniture.h},boxes:clone(r.furniture.cabinet.boxes)}:{})})),unit:'mm',limit:'编辑仅用于明确列出的v2组件；旧结构通过原升级或完整配置接口处理。'};}
  if(name==='measure_clearances'){const f=getF(args.id);if(!f)throw Error('家具不存在');if(args.targetIds?.some(id=>id===f.id||!getF(id))||args.targetIds&&new Set(args.targetIds).size!==args.targetIds.length)throw Error('目标家具不存在、重复或为自身');const plan=FurnishProject.effectivePlan(PLAN,state),furniture=args.targetIds?[f,...args.targetIds.map(getF)]:state.furniture;return {revision:await revision(),unit:'mm',directions:FurnishSnapping.directional(f,{plan,furniture,rotation:args.rotation??0,boundary:FurnishSnapping.clearanceBoundary([f],args.rotation??0),...(FurnishSnapping.lightCenter([f])?{rects:snapRects(null,plan),solidWallCount:FurnishWallFinish.spatial(plan).walls.length}:{})}),interior:FurnishSnapping.cabinetInterior(f,{plan,furniture}),issues:space({focusIds:[f.id]}),limit:'directional沿给定rotation坐标系；吸顶灯从灯心量起；有测距框且方向与框边平行时量到框边，其余情况按最近参照。containedBoundary是包络内边距，不证明柜内净空；未知高度保持未知。'};}
  if(name==='get_product_info'){const source=revisionSource();return {revision:await revision(source),items:args.ids.map(id=>{const f=getF(id);if(!f)throw Error('家具不存在：'+id);return {id,name:f.name,brand:f.brand??null,model:f.model??null,sourceUrl:f.sourceUrl??null,priceDate:f.priceDate??null,price:f.price??null,referencePrice:f.referencePrice??null,effectivePrice:priceOf(f),priceBasis:FurnishProject.furniturePriceBasis(f,priceOf(f)),purchaseStatus:f.purchaseStatus||'planned',purchaseNote:f.purchaseNote??'',dimensions:{w:f.w,d:f.d,h:f.h??null,unit:'mm'}};}),limit:'尺寸为当前模型记录；来源或备注不自动证明厂家尺寸，页面显示价不自动确认为单价。'};}
  if(name==='get_procurement'){
   const source=revisionSource(),plan=FurnishProject.effectivePlan(PLAN,state);
   const renovation=clone(state.renovation||[]);
   const renovationSummary=FurnishProject.extraCosts(renovation,FurnishProject.quantities(plan,state.architecture));
   const {budgetActivity,...ledger}=FurnishPurchasing.summary(plan,state,MATS,priceOf);
   return {revision:await revision(source),pricing:clone(state.pricing||{}),renovation,renovationSummary,
    ...ledger,budgetActivity:budgetActivity.map(({status,paid,direct,orders})=>({status,paid,directOrderId:direct?.id??null,orders})),
    priceBasis:FurnishProject.priceBasis(plan,state,MATS,priceOf),
    surfaceSelections:FurnishMaterialSchedule.report(plan,state),save:saving()};
  }
  if(name==='get_wire_routes'){
   const source=revisionSource(),plan=canvasEffectivePlan(),byId=new Map(state.furniture.map(f=>[f.id,f]));
   const routes=(state.wireRoutes||[]).map(route=>({...clone(route),geometry:FurnishElectrical.routeGeometry(route,plan,state.furniture,byId)}));
   return {revision:await revision(source),routes};
  }
  if(name==='get_ceilings'){const source=revisionSource();return {revision:await revision(source),...ceilings()};}
  if(name==='list_catalog')return {items:catalog().filter(c=>!args.query||[...c.it,c.category,FurnishProducts.kind(c.it[0])].join(' ').toLowerCase().includes(args.query.toLowerCase())).map(({it,...c})=>({...c,type:it[0],name:it[1],w:it[2],d:it[3],h:FurnishCatalogData.itemHeight(it)??null,kind:FurnishProducts.kind(it[0]),assembly:FurnishCatalogData.isAssemblyItem(it)}))};
  if(name==='get_furniture_parameters'){const source=revisionSource(),result=parameters(args.id);return {revision:await revision(source),...result};}
  if(name==='get_presentation'){
   const source=revisionSource(),plan=FurnishProject.effectivePlan(PLAN,state),presentation=FurnishPresentation.data(state),captures=[];
   for(const page of presentation.pages)if(page.capture){const {image,...metadata}=page.capture;captures.push({pageId:page.id,...metadata,...FurnishPresentation.pageState(page,plan,state)});delete page.capture;}
   return {revision:await revision(source),presentation,captures,sourceKey:FurnishPresentation.sourceKey(plan,state),releaseState:FurnishPresentation.releaseState(plan,state),limit:'pages中省略capture保留已有图片，null显式移除；采图使用capturePageId。已确认事项须有明确依据及当前sourceKey作为reviewKey；不自动确认。'};
  }
  if(name==='get_camera')return {revision:await revision(),...await camera()};
  if(name==='take_screenshot'){visualReady();if(is3D())await window.View3D.automationReady();const source=revisionSource();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));if(source!==revisionSource())throw Error('截图期间方案变化，请重试');return {revision:await revision(source),...await camera(),save:saving(),screenshotTarget:args.target||'viewport'};}
  if(name==='check_space'){const source=revisionSource(),result=space(args);return {revision:await revision(source),...result,save:saving()};}
  await assertRevision(args);
  if(name==='export_artifact')return exportArtifact(args);
  if(['configure_presentation','configure_product_info','configure_procurement','configure_cabinet_components','configure_building','edit_room_regions','rename_design','history_action','import_project_source','configure_material_surfaces'].includes(name))visualReady();
  if(name==='set_work_mode'){
   visualReady();
   if(switching)throw Error('请等待2D／3D视图切换结束');
   const modeChanged=ui.planMode!==args.mode;
   if(modeChanged&&args.mode==='ceiling'&&is3D())throw Error('请先使用 set_camera 切回2D，再进入吊顶工作模式');
   if(modeChanged)FurnishElectricalUI.setMode(args.mode);
   return {workMode:ui.planMode,modeChanged,undoable:false,revision:await revision()};
  }
  if(name==='set_camera'){visualReady();if(args.focusIds?.some(id=>!getF(id)))throw Error('取景家具不存在');if(args.roomId&&!ROOMS.some(r=>r.id===args.roomId))throw Error('取景房间不存在');await setView(args.view);await assertRevision(args);if((is3D()?'3d':'2d')!==args.view)throw Error('视图切换失败');if(is3D())await window.View3D.automationCamera(args);return {viewChanged:true,undoable:false,revision:await revision(),...await camera()};}
  if(name==='switch_design')visualReady();
  await autosave.flush();await repositoryClient.flush();ready(true);
  await assertRevision(args);ready(true);
  let addedIds,designChanged,structureLocked;
  if(['add_furniture','add_furniture_batch'].includes(name)&&FurnishLayers.list(state).some(l=>l.id==='0'&&l.locked))throw Error('默认图层已锁定，请先解锁');
  if(name==='import_project_source'){
   const candidate=await inspectSource(args,staged);
   if(!candidate.payload||candidate.public.previewKey!==args.previewKey)throw Error('源文件或转换选项已变化，请重新预检');
   if(!candidate.payload.current.architecture&&!args.replaceBuiltin)throw Error('内置户型导入会恢复该户型布置，请明确提供 replaceBuiltin');
   await assertRevision(args);visualReady();FurnishProjectIntake.restore(candidate,args.confirmStructure);
  }
  else if(name==='configure_material_surfaces'){
   if(!is3D())throw Error('请先使用 set_camera 切换到 3D');
   if(!args.edits&&!args.scheme&&!args.selections)throw Error('请提供配色、表面修改或材料选型');
   await View3D.automationReady();await assertRevision(args);visualReady();
   FurnishMaterialUI.configureSurfaces(args);
  }
  else if(name==='switch_design'){
   visualReady();
   const target=store.designs.find(d=>d.id===args.designId&&d.planId===PLAN.id&&d.editable===true);
   if(!target)throw Error('目标须为当前户型已有的可编辑方案，请从 get_current_plan.designs 读取 designId');
   FurnishProject.validateWork(target.work);
   designChanged=FurnishDesign.activeDesign(store,PLAN.id)?.id!==args.designId;
   if(designChanged&&!switchDesign(args.designId,{throwOnError:true}))throw Error('方案切换未完成，请重新读取当前状态');
  }
  else if(name==='configure_presentation'){
   if(args.presentation===undefined&&!args.capturePageId&&!args.releaseLabel)throw Error('没有指定讲解修改、采图或版本动作');
   const previous=FurnishPresentation.data(state),next=args.presentation===undefined?previous:clone(args.presentation);
   if(args.presentation!==undefined){
    if(!Array.isArray(next.pages))throw Error('讲解页须为数组');
    for(const page of next.pages){if(!page||typeof page!=='object')throw Error('讲解页无效');if(page.capture===null)delete page.capture;else if(page.capture!==undefined)throw Error('不能通过讲解内容注入图片，请使用capturePageId');else{const captured=previous.pages.find(p=>p.id===page.id)?.capture;if(captured)page.capture=clone(captured);}}
    // A release records this application's content, rather than caller-supplied fingerprints.
    if(next.release!==undefined&&FurnishPresentation.fingerprint(next.release)!==FurnishPresentation.fingerprint(previous.release))throw Error('请使用releaseLabel记录版本');
    if(previous.release)next.release=clone(previous.release);
   }
   FurnishPresentation.validate(next);
   if(args.capturePageId){const page=next.pages.find(p=>p.id===args.capturePageId);if(!page)throw Error('采图讲解页不存在');page.capture=await FurnishPresentationUI.capture();await assertRevision(args);}
   if(args.releaseLabel)next.release={label:args.releaseLabel,createdAt:new Date().toISOString(),sourceKey:FurnishPresentation.documentKey(FurnishProject.effectivePlan(PLAN,state),{...state,presentation:next})};
   FurnishPresentation.validate(next);mutate(()=>state.presentation=next);
  }
  else if(name==='copy_design')FurnishDesignUI.createDesign(args.name);
  else if(name==='rename_design'){const target=store.designs.find(d=>d.id===args.designId&&d.planId===PLAN.id&&d.editable);if(!target)throw Error('目标须为当前户型已有可编辑方案');FurnishDesignUI.renameDesign(args.designId,args.name);}
  else if(name==='history_action'){if(!(args.action==='undo'?undoStack:redoStack).length)throw Error('当前没有可用的撤销／重做记录');if(args.action==='undo')undo();else redo();}
  else if(name==='configure_building'||name==='edit_room_regions'){
   const work=clone(state),keys=[],roomEdit=name==='edit_room_regions';let rooms=ROOMS;
   if(args.draft||roomEdit){
    if(!work.architecture)throw Error('请先通过原界面创建可编辑户型副本，不自动改写内置图纸');
    const previous=work.architecture.draft,draft=roomEdit?editRoomDraft(previous,args):clone(args.draft);
    if(!roomEdit)FurnishDraft.validate(draft);
    if(draft.id!==previous.id)throw Error('建筑户型ID不能改变');
    if(work.architecture.phase==='design')FurnishProject.assertStructure(work.architecture.baseline,draft);
    const plan=FurnishDraft.build(draft);
    rooms=plan.rooms;work.architecture={...work.architecture,draft};
    work.rooms=FurnishProject.remapRooms(ROOMS,rooms,state.rooms);
    keys.push('architecture','rooms');
    if(roomEdit){
     const previousSettings=new Map((previous.regionSettings||[]).map(setting=>[setting.id,setting]));
     for(const room of rooms)if(state.rooms[room.id])work.rooms[room.id]=clone(state.rooms[room.id]);
     for(const setting of draft.regionSettings||[]){
      const before=previousSettings.get(setting.id);
      if(work.rooms[setting.id]&&(before?.name!==setting.name||before?.use!==setting.use))
       Object.assign(work.rooms[setting.id],{name:setting.name,use:setting.use});
     }
    }else{
     work.demolished=[];work.open=FurnishProject.remapOpenings(PLAN,plan,state.open);
     keys.push('demolished','open');
    }
   }
   const updated=new Set();
   for(const {id,...patch} of args.roomUpdates||[]){
    const room=rooms.find(room=>room.id===id),settings=work.rooms[id];
    if(!room||!settings||updated.has(id)||!Object.keys(patch).length)throw Error('房间不存在、重复或未提供修改');
    if(patch.use!==undefined&&(!Object.hasOwn(FurnishDesign.uses,patch.use)||(room.counted===false)!==(patch.use==='bay')))throw Error('房间用途无效');
    if(patch.mat!==undefined&&!Object.hasOwn(MATS,patch.mat))throw Error('地面材料不存在');
    if(patch.ceilingHeight!==undefined&&room.counted===false)throw Error('飘窗台不支持独立房间标高');
    Object.assign(settings,patch);
    if(patch.ceilingHeight===null)delete settings.ceilingHeight;
    updated.add(id);
   }
   if(updated.size)keys.push('rooms');
   for(const key of ['floorFinishes','wallFinishes','wallTiling'])if(Object.hasOwn(args,key)){if(args[key]===null)delete work[key];else work[key]=clone(args[key]);keys.push(key);}
   if(args.surveyFileName){if(staged?.error)throw Error(staged.error);FurnishProjectIntake.attach(work,args.surveyFileName,staged?.evidence);keys.push('assets');}
   if(args.confirmStructure===true){
    if(work.architecture?.phase!=='survey'||FurnishProjectIntake.readEvidence(work)?.structureReview?.status!=='verified')
     throw Error('原始结构锁定需要测绘阶段的可编辑户型和已核对的结构来源');
    work.architecture=FurnishProject.architecture({...work.architecture,phase:'design',baseline:work.architecture.draft});
    keys.push('architecture');structureLocked=true;
   }
   if(!keys.length)throw Error('没有指定建筑、饰面、量房证据或结构确认变更');
   FurnishLayers.assertEditable(state,work);FurnishProject.validateWork(work);FurnishProject.validatePlanWork(PLAN,work);mutate(()=>{for(const key of keys){if(work[key]===undefined)delete state[key];else state[key]=work[key];}});
   if(structureLocked){undoStack.length=redoStack.length=0;snapshot(true,state,'锁定原始结构');renderAll();}
  }
  else if(name==='configure_cabinet_components'){
   const work=clone(state);for(const edit of args.edits){const index=work.furniture.findIndex(f=>f.id===edit.id),f=work.furniture[index];if(!f)throw Error('家具不存在');assertFurnitureEditable(getF(f.id));const row=cabinetModules(f).find(r=>r.moduleId===edit.moduleId);if(!row?.editable)throw Error('模块不存在或并非可编辑v2组件');const selected=FurnishCabinetBuilder.selection(row.furniture,edit.selection);if(!selected.box||edit.selection.componentId&&!selected.component)throw Error('柜箱或组件身份已变化');const next=edit.position!==undefined?FurnishCabinetBuilder.adjustComponent(row.furniture,edit.selection,edit.position):FurnishCabinetBuilder.update(row.furniture,edit.selection,edit.changes);work.furniture[index]=f.kitchen?FurnishCabinetAssembly.setPart(f,edit.moduleId,next):next;}applyWork(work);
  }
  else if(name==='configure_product_info'){
   let work=clone(state);for(const update of args.updates){for(const id of update.ids){if(!getF(id))throw Error('家具不存在：'+id);assertFurnitureEditable(getF(id));}work=FurnishProject.updatePurchaseGroup(work,update.ids,update.values);}applyWork(work);
  }else if(name==='configure_procurement'){
   const work=clone(state),orders=clone(work.purchaseOrders||[]),removed=new Set(args.removeOrderIds||[]);for(const id of removed)if(!orders.some(o=>o.id===id))throw Error('订单不存在：'+id);
   for(const order of args.orders||[]){const i=orders.findIndex(o=>o.id===order.id);if(i<0)orders.push(clone(order));else orders[i]=clone(order);}
   if(args.orders?.length||removed.size)work.purchaseOrders=FurnishPurchasing.validate(orders.filter(o=>!removed.has(o.id)));
   const keys=[];
   if(args.orders?.length||removed.size)keys.push('purchaseOrders');
   for(const key of ['pricing','renovation'])if(args[key]!==undefined){work[key]=clone(args[key]);keys.push(key);}
   FurnishProject.validateWork(work);FurnishProject.validatePlanWork(PLAN,work);
   mutate(()=>{for(const key of keys)state[key]=work[key];});
  }
  else if(name==='update_wire_routes'){
   visualReady();
   if(globalThis.FurnishWaterUI?.hasDraft())throw Error('请先完成当前水路草稿');
   if(FurnishWiringUI.hasDraft())throw Error('请先完成当前布线草稿');
   const next=FurnishElectrical.updateRoutePoints(state.wireRoutes||[],args.updates,canvasEffectivePlan(),state.furniture);
   mutate(()=>{state.wireRoutes=next;});
  }
  else if(name==='configure_ceilings')applyCeilings(args);
  else if(name==='configure_scene'){
   const scene3d=FurnishDesign.patchSceneSettings(state.scene3d,args.settings);FurnishProject.validateWork({...state,scene3d});mutate(()=>{state.scene3d=scene3d;});
  }else if(name==='remove_furniture'){
   for(const id of args.ids){const f=getF(id);if(!f)throw Error('家具不存在：'+id);assertFurnitureEditable(f);}
   const ids=new Set(args.ids),work=clone(state);work.furniture=work.furniture.filter(f=>!ids.has(f.id));if(work.objectLayers)for(const id of ids)delete work.objectLayers.assignments['furniture:'+id];applyWork(work);ui.sel=null;
  }
  else if(name==='add_furniture_batch'){
   const work=clone(state),entries=catalog();addedIds=[];
   for(const item of args.items){const entry=entries.find(c=>c.catalogKey===item.catalogKey);if(!entry||FurnishCatalogData.isAssemblyItem(entry.it))throw Error('批量新增须使用有效的单件家具库条目');const created=createCatalogFurniture(entry.it,item.cx,item.cy);if(created.length!==1)throw Error('批量新增不支持关联组合');let f=created[0];
    const {panelVariant,...params}=item.parameters||{};
    if(panelVariant!==undefined)applyPanelVariant(f,panelVariant);
    const sizes=Object.fromEntries(['w','d','h'].filter(k=>Object.hasOwn(item,k)).map(k=>[k,item[k]]));if(Object.keys(sizes).length)f=FurnishDesign.resizeFurniture(f,sizes);if(item.rot!==undefined)f.rot=((item.rot%360)+360)%360;
    for(const [key,value]of Object.entries(params)){if(Object.hasOwn(core.commonParameters,key)){if(value===null)throw Error('批量新建通用参数须显式填写');core.validateCommonParameter(key,value);}else{if(!FurnishProducts.supports(f,key)||['inventoryArray','paperArray'].includes(key))throw Error('批量新增不支持此参数或结构动作：'+key);if(value!==null)FurnishProducts.validateField(f,key,value);}if(value===null)delete f[key];else f[key]=clone(value);}
    FurnishProducts.validate(f);work.furniture.push(f);addedIds.push(f.id);
   }applyWork(work);
  }else if(name==='add_furniture'){
   const entry=catalog().find(c=>c.catalogKey===args.catalogKey);if(!entry)throw Error('家具库条目已变化或不存在，请重新查询');
   const items=createCatalogFurniture(entry.it,args.cx,args.cy),work=clone(state);work.furniture.push(...items);applyWork(work);addedIds=items.map(f=>f.id);
  }else if(name==='configure_furniture'){
   let work=clone(state);
   for(const update of args.updates){let f=work.furniture.find(f=>f.id===update.id);if(!f)throw Error('家具不存在：'+update.id);assertFurnitureEditable(getF(f.id));if(Object.hasOwn(update.parameters,'replacementCatalogKey')){const entry=catalog().find(c=>c.catalogKey===update.parameters.replacementCatalogKey);if(!entry||FurnishCatalogData.isAssemblyItem(entry.it))throw Error('替换须使用有效的单件家具库条目');if(f.kitchen?.laundry||f.laundryHostId)throw Error('关联洗衣组合须通过原组合编辑器替换');const items=createCatalogFurniture(entry.it,f.cx,f.cy);if(items.length!==1)throw Error('组合模型不支持单件替换');const candidate={...items[0]};if(entry.it[7])candidate.id=entry.it[7];else delete candidate.id;const index=work.furniture.indexOf(f);f=FurnishDesign.replaceFurniture(f,candidate,{anchor:'center'});work.furniture[index]=f;}let allowed=parameters(f.id,f).parameters;if(Object.hasOwn(update.parameters,'cabinetUpgrade')){if(!allowed.cabinetUpgrade||update.parameters.cabinetUpgrade!==true||['cabinet','replacementCatalogKey'].some(k=>Object.hasOwn(update.parameters,k)))throw Error('柜体升级须为true，且不能与结构替换混用');const index=work.furniture.indexOf(f);f=FurnishCabinetBuilder.upgrade(f,{referencePrice:priceOf(f)});work.furniture[index]=f;}FurnishProducts.editCurtainOpening(f,update.parameters);
   const {panelVariant,...params}=update.parameters;
   if(panelVariant!==undefined){applyPanelVariant(f,panelVariant);allowed=parameters(f.id,f).parameters;}
   for(const [key,value]of Object.entries(params)){if(['replacementCatalogKey','cabinetUpgrade','curtainOpen',...FurnishProducts.curtainOpening.sideFields].includes(key))continue;if(key==='arrayEdit'){if(!Object.hasOwn(allowed,key))throw Error('此物品不支持物品阵列');work=FurnishDesign.applyInventoryArray(work,f.id,value,uid);f=work.furniture.find(item=>item.id===f.id);continue;}if(key==='inventoryArray')throw Error('阵列参数请通过arrayEdit操作');if(!Object.hasOwn(allowed,key))throw Error('不支持的产品参数：'+key);if(Object.hasOwn(core.commonParameters,key)&&value!==null)core.validateCommonParameter(key,value);if(value===null&&['name','color'].includes(key))throw Error('名称与颜色须显式填写');if(key==='paperArray'&&value===null){const next=FurnishProducts.clearPaperArray(f);delete f.paperArray;Object.assign(f,next);}else if(key==='paperArray'&&value!==null){FurnishProducts.validateField(f,key,value);Object.assign(f,FurnishProducts.editPaperArray(f,clone(value)));}else if(value===null)delete f[key];else f[key]=clone(value);}}
   applyWork(work);
  }else{
   const candidates=args.updates.map(update=>{
    const f=getF(update.id);if(!f)throw Error('家具不存在：'+update.id);assertFurnitureEditable(f);
    const sizes=Object.fromEntries(['w','d','h'].filter(k=>Object.hasOwn(update,k)).map(k=>[k,update[k]]));
    const next=Object.keys(sizes).length?FurnishDesign.resizeFurniture(f,sizes):clone(f);
    for(const k of ['cx','cy','rot'])if(Object.hasOwn(update,k))next[k]=k==='rot'?((update[k]%360)+360)%360:update[k];
    FurnishProducts.validate(next);return next;
   });
   const preview=clone(state);for(const next of candidates)Object.assign(preview.furniture.find(f=>f.id===next.id),next);normalizeFurnitureEdit(preview,state);FurnishLayers.assertEditable(state,preview);FurnishProject.validateWork(preview);FurnishProject.validatePlanWork(PLAN,preview);
   mutate(()=>{for(const next of candidates)Object.assign(getF(next.id),next);});
  }
  let saveError=null;try{await autosave.flush();await repositoryClient.flush();}catch(e){saveError=e.message;}
  const result={applied:name==='switch_design'?designChanged:true,persisted:!saveError&&!repositoryClient.blocked&&repositoryClient.status.mode==='saved',...(saveError?{saveError}:{}),...(addedIds?{addedIds}:{}),...(structureLocked||['copy_design','switch_design','rename_design'].includes(name)?{undoable:false}:{}),...(name==='switch_design'?{designChanged}:{}),...await read()};
  toast(name==='copy_design'?'MCP 已复制当前方案':name==='switch_design'?(designChanged?'MCP 已切换方案':'MCP 当前已是目标方案'):'MCP 已应用调整，可使用撤销');return result;
 }
 window.FurnishMcp=Object.freeze({execute(name,args={},staged=null){
  try{core.validate(name,args);}catch(e){return Promise.reject(e);}
  const key=args.requestId,signature=JSON.stringify([name,args]);
  if(key&&receipts.has(key)){const old=receipts.get(key);return old.signature===signature?old.promise:Promise.reject(Error('requestId 已用于不同请求'));}
  const promise=queue.catch(()=>{}).then(()=>execute(name,args,staged));queue=promise;
  if(key){receipts.set(key,{signature,promise});if(receipts.size>200)receipts.delete(receipts.keys().next().value);}
  return promise;
 }});
})();
