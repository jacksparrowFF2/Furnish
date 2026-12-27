/* Room semantics and precise placement shared by built-in and imported plans. */
(function(root){
 'use strict';
 const cabinet=()=>root.FurnishCabinet||require('./cabinet-core.js');
 const products=()=>root.FurnishProducts||require('./product-rules.js');
 const kitchen=()=>root.FurnishKitchen||require('./kitchen-core.js');
 const finished=plan=>(root.FurnishWallFinish||require('./wall-finish-core.js')).spatial(plan);
 // Rigid selection transforms: millimetres in the plan XY plane, Z up.
 // Free inventory tilt is capability-gated; installation semantics stay native.
 function transformFurniture(items,{dx=0,dy=0,dz=0,angle=0,pivot,roundPosition=false,rotationAxis='z',plan,furniture=items}={}){
  if(![dx,dy,dz,angle].every(Number.isFinite))throw Error('请输入有效的位移或角度');
  if(!items.length)return [];
  if(rotationAxis!=='z')return (root.FurnishProductPose||require('./product-pose.js')).transform(items,{axis:rotationAxis,angle,pivot,plan,furniture});
  if(!pivot){const G=root.FurnishGeometry||require('./layout-geometry.js'),b=G.groupBox(items);pivot=[(b[0]+b[2])/2,(b[1]+b[3])/2];}
  if(!Array.isArray(pivot)||!pivot.every(Number.isFinite))throw Error('旋转中心无效');
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),round=n=>roundPosition?Math.round(n):n;
  return items.map(f=>{const next=dz?products().editBottomHeight(f,products().bottomHeight(f)+dz):{...f},x=f.cx-pivot[0],y=f.cy-pivot[1];
   if(dx||dy||angle){next.cx=round(pivot[0]+x*c-y*s+dx);next.cy=round(pivot[1]+x*s+y*c+dy);}
   if(![next.cx,next.cy].every(v=>Number.isFinite(v)&&Math.abs(v)<=1000000))throw Error('移动位置超出有效范围');
   if(angle){next.rot=(((f.rot||0)+angle)%360+360)%360;if(f.pose3D)next.pose3D=(root.FurnishProductPose||require('./product-pose.js')).conjugateYaw(f,angle).pose3D;}
   return next;
  });
 }
 const uses={unassigned:['未分类','Unassigned'],living:['客厅','Living room'],dining:['餐厅','Dining room'],bedroom:['卧室','Bedroom'],study:['书房','Study'],kitchen:['厨房','Kitchen'],bathroom:['卫生间','Bathroom'],balcony:['阳台','Balcony'],hall:['玄关／走廊','Hall'],storage:['储物／衣帽间','Storage'],other:['其他','Other'],bay:['飘窗台','Bay platform']};
 function inferUse(room,setting){
  if(room.counted===false)return 'bay';
  if(Object.hasOwn(uses,setting?.use)&&setting.use!=='bay')return setting.use;
  if(Object.hasOwn(uses,room.use)&&room.use!=='bay')return room.use;
  const text=`${room.id} ${setting?.name||room.name||''}`.toLowerCase();
  for(const [use,re] of [['bathroom',/bath|toilet|卫生|衛生|浴/],['kitchen',/kitchen|厨|廚/],['balcony',/balcony|阳台|陽台/],['storage',/closet|storage|衣帽|储物|儲物/],['study',/study|书房|書房/],['bedroom',/master|child|kid|elder|bedroom|bed|卧|臥|寝/],['dining',/dining|餐厅|餐廳/],['living',/living|studio|客厅|客廳|起居/],['hall',/hall|玄关|玄關|走廊/]])if(re.test(text))return use;
  return 'unassigned';
 }
 function styleFloor(room,setting,style,custom){
  const use=inferUse(room,setting);
  if(['bay','bathroom','kitchen','balcony','other'].includes(use))return null;
  if(['bedroom','study','storage'].includes(use))return style.floor[1];
  if(['living','dining','hall'].includes(use)||custom&&use==='unassigned')return style.floor[0];
  return null;
 }
 function bounds(f){const a=f.rot*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a)),hw=f.w/2*c+f.d/2*s,hh=f.w/2*s+f.d/2*c;return [f.cx-hw,f.cy-hh,f.cx+hw,f.cy+hh];}
 // Calibrated nominal mixer offset; geometry tests guard it against drift.
 function showerInstallation(f){return products().showerInstallation(f);}
 const resizeAnchors={center:['中心','Center'],left:['左边','Left edge'],right:['右边','Right edge'],top:['上边','Top edge'],bottom:['下边','Bottom edge'],'local-left':['柜体左端','Cabinet left end'],'local-right':['柜体右端','Cabinet right end']};
 function resizeAnchorPosition(f,value,anchor=f.resizeAnchor||'center'){
  if(!Object.hasOwn(resizeAnchors,anchor))throw Error('尺寸调整基准无效');
  const next={...value};
  if(anchor==='local-left'||anchor==='local-right'){
   const a=(f.rot||0)*Math.PI/180,shift=(next.w-f.w)/2*(anchor==='local-left'?1:-1)*(f.flip?-1:1);
   next.cx+=shift*Math.cos(a);next.cy+=shift*Math.sin(a);
  }else{
   const before=bounds(f),after=bounds(next),edges={left:[0,0],right:[0,2],top:[1,1],bottom:[1,3]};if(edges[anchor]){const [axis,edge]=edges[anchor];next[axis?'cy':'cx']+=before[edge]-after[edge];}
  }
  return next;
 }
 function cabinetResizeAnchors(f){return Object.fromEntries(['center','local-left','local-right',...(!['center','local-left','local-right'].includes(f.resizeAnchor||'center')?[f.resizeAnchor]:[])].map(key=>[key,resizeAnchors[key]]));}
 function resizeAnchorChoices(f){return cabinet().supported(f)&&!f.kitchen?cabinetResizeAnchors(f):Object.fromEntries(Object.entries(resizeAnchors).filter(([key])=>!key.startsWith('local-')||key===f.resizeAnchor));}
 function resizeFurniture(f,values,anchor=f.resizeAnchor||'center'){
  if(f.locked)throw Error('家具已锁定，请先解锁');if(!Object.hasOwn(resizeAnchors,anchor))throw Error('尺寸调整基准无效');
  if(f.paperArray&&['w','d','h'].some(k=>values[k]!==undefined&&Math.abs(values[k]-f[k])>.001))throw Error('请通过纸品阵列的单件尺寸、数量和间距调整整体尺寸');
  const next=products().migrate(f);for(const key of ['w','d','h'])if(values[key]!==undefined){const value=values[key];if(!Number.isFinite(value)||value<(key==='h'?10:products().footprintMinimum(f,key))||value>20000)throw Error('宽深须在当前最小尺寸至 20000 mm 内，高须为 10–20000 mm');next[key]=value;}
  if(!f.resizeAnchor&&anchor==='center'&&products().slidingResizeFrame(f))return products().resizeSliding(f,{w:next.w,d:next.d,h:next.h});
  products().resizeHoodGeometry(f,next);products().resizeManifold(f,next);
  if(next.inventoryArray||products().definition(next)?.dryingRack||products().definition(next)?.manifold||products().family(next,'pipe-box')||products().family(next,'window-lining')||products().family(next,'art-glass')||products().vesselSink(next))products().validate(next);
  if(next.sinkNotch!==undefined)products().validateField(next,'sinkNotch',next.sinkNotch);
  if(next.hobCutout!==undefined)products().validateField(next,'hobCutout',next.hobCutout);
  const placed=resizeAnchorPosition(f,next,anchor);return f.kitchen?kitchen().resize(f,placed):cabinet().resize(f,placed);
 }
 function expandGroups(furniture,ids){
  const chosen=new Set(ids);let changed=true;
  while(changed){const groups=new Set(furniture.filter(f=>chosen.has(f.id)&&f.groupId).map(f=>f.groupId)),arrays=new Set(furniture.filter(f=>chosen.has(f.id)&&f.inventoryArray).map(f=>f.inventoryArray.id));changed=false;for(const f of furniture)if(!chosen.has(f.id)&&(f.groupId&&groups.has(f.groupId)||f.inventoryArray&&arrays.has(f.inventoryArray.id))){chosen.add(f.id);changed=true;}}
  return furniture.filter(f=>chosen.has(f.id)).map(f=>f.id);
 }
 function inventoryMembers(furniture,id){return furniture.filter(f=>f.inventoryArray?.id===id).sort((a,b)=>a.inventoryArray.index-b.inventoryArray.index);}
 function inventoryUnitSignature(f){return JSON.stringify([f.type,f.w,f.d,f.h,f.rot,!!f.flip,f.pose3D,f.foldingChairFolded,f.stoolCount,f.stoolPitch]);}
 function validateInventoryArrays(furniture){
  const ids=new Set(furniture.filter(f=>f.inventoryArray).map(f=>f.inventoryArray.id));
  for(const id of ids){const members=inventoryMembers(furniture,id),first=members[0],r=products().definition(first)?.inventoryArray;if(!r||members.length>r.maxCount)throw Error('物品阵列数量无效');const signature=a=>JSON.stringify(Object.keys(a).filter(k=>k!=='index').sort().map(k=>[k,a[k]])),config=signature(first.inventoryArray);for(let i=0;i<members.length;i++){const f=members[i];products().validateField(f,'inventoryArray',f.inventoryArray);if(f.type!==first.type||f.inventoryArray.index!==i||signature(f.inventoryArray)!==config)throw Error('物品阵列成员或参数不一致');}}
 }
 function inventoryPositions(first,config,count){
  const old=first.inventoryArray,turn=config.angle*Math.PI/180,basis=((first.rot||0)-(old?.angle||0))*Math.PI/180;
  // Existing w/d are local product dimensions; only the unit's array yaw permutes them.
  const {stepX:px,stepZ:pz,stepY:py}=products().inventoryArraySpacing(first,config),c=Math.cos(basis),s=Math.sin(basis),sign=first.flip?-1:1,bottom=products().bottomHeight(first);
  const rot=((basis+turn)*180/Math.PI%360+360)%360,pose=first.pose3D&&(root.FurnishProductPose||require('./product-pose.js'));
  // The lattice follows the same rigid pose as its units. Anchor the first unit's
  // production centre when a unit yaw changes its tilted envelope/bottom offset.
  const before=pose&&pose.frame(first),after=pose&&pose.frame({...first,rot});
  const points=[];for(let i=0;i<count;i++){const row=Math.floor(i/config.columns)%config.rows,col=i%config.columns,layer=Math.floor(i/(config.columns*config.rows)),x=(col+(config.pattern==='stagger'&&row%2?.5:0))*px*sign,z=row*pz,offset=[x*c-z*s,x*s+z*c,layer*py],v=pose?pose.rotate(first.pose3D,offset):offset;points.push({cx:first.cx+v[0]+(pose?before.center[0]-after.center[0]:0),cy:first.cy+v[1]+(pose?before.center[1]-after.center[1]:0),bottom:bottom+v[2]+(pose?before.center[2]-after.center[2]:0),rot});}
  // As with rigid selection rotation, keep all members above the floor together.
  if(pose){const lift=Math.max(0,-Math.min(...points.map(p=>p.bottom)));for(const p of points)p.bottom=Math.abs(p.bottom+lift)<1e-8?0:p.bottom+lift;}
  return points;
 }
 function attachInventoryArray(furniture,memberIds,config){
  if(!Array.isArray(memberIds)||!memberIds.length||new Set(memberIds).size!==memberIds.length)throw Error('请选择有效的阵列成员');
  const members=memberIds.map(id=>furniture.find(f=>f.id===id));if(members.some(f=>!f||f.locked||f.inventoryArray||f.obj))throw Error('阵列成员不存在、已锁定或已属于阵列');
  const first=members[0],rule=products().definition(first)?.inventoryArray;if(!rule||members.length>rule.maxCount||members.some(f=>inventoryUnitSignature(f)!==inventoryUnitSignature(first)))throw Error('阵列须使用相同型号、尺寸和姿态的物品');
  const recipe={...products().inventoryArrayDefaults,id:config.id,index:0,...config};products().validateField(first,'inventoryArray',recipe);
  if(furniture.some(f=>f.inventoryArray?.id===recipe.id))throw Error('阵列编号已存在');
  const points=inventoryPositions(first,recipe,members.length);for(let i=0;i<members.length;i++){const f=members[i],p=points[i];if(Math.hypot(f.cx-p.cx,f.cy-p.cy,products().bottomHeight(f)-p.bottom)>.001||Math.abs(((f.rot-p.rot+540)%360)-180)>.001)throw Error('阵列参数与现有排布不一致，未移动物品');}
  const index=new Map(memberIds.map((id,i)=>[id,i]));return furniture.map(f=>index.has(f.id)?{...f,inventoryArray:{...recipe,index:index.get(f.id)}}:f);
 }
 function editInventoryArray(furniture,id,patch,makeId){
  const members=inventoryMembers(furniture,id),first=members[0];if(!first)throw Error('物品阵列不存在');const rule=products().definition(first).inventoryArray,count=patch.count??members.length;
  if(!Number.isInteger(count)||count<1||count>rule.maxCount||members.some(f=>f.locked)||members.some(f=>inventoryUnitSignature(f)!==inventoryUnitSignature(first)))throw Error('阵列成员已锁定、单件规格不一致或数量无效');
  if(Object.keys(patch).some(k=>!['count','columns','rows','gapX','gapZ','gapY','pattern','angle'].includes(k)))throw Error('物品阵列编辑参数无效');
  const recipe={...first.inventoryArray,...patch,index:0};delete recipe.count;products().validateField(first,'inventoryArray',recipe);
  if(furniture.length-members.length+count>2000)throw Error('每个方案最多2000件家具');const points=inventoryPositions(first,recipe,count),used=new Set(furniture.map(f=>f.id)),next=[];
  for(let i=0;i<count;i++){let f=members[i]?JSON.parse(JSON.stringify(members[i])):JSON.parse(JSON.stringify(first));if(!members[i]){let fresh;do{fresh=makeId();}while(used.has(fresh));used.add(fresh);f.id=fresh;f.purchaseStatus='planned';}
   const p=points[i];f=products().editBottomHeight(f,p.bottom);Object.assign(f,{cx:p.cx,cy:p.cy,rot:p.rot,inventoryArray:{...recipe,index:i}});products().validate(f);if(Math.abs(f.cx)>1e6||Math.abs(f.cy)>1e6)throw Error('阵列超出坐标范围');next.push(f);
  }
  const replacements=new Map(next.map(f=>[f.id,f])),kept=furniture.filter(f=>f.inventoryArray?.id!==id||replacements.has(f.id)).map(f=>replacements.get(f.id)||f);kept.push(...next.slice(members.length));validateInventoryArrays(kept);return kept;
 }
 function normalizeInventoryArrays(furniture){
  const ids=new Set(furniture.filter(f=>f.inventoryArray).map(f=>f.inventoryArray.id));for(const id of ids){const members=inventoryMembers(furniture,id);members.forEach((f,index)=>{f.inventoryArray={...f.inventoryArray,index};});}return furniture;
 }
 function applyInventoryArray(work,anchorId,action,makeId){
  if(!action||typeof action!=='object'||Array.isArray(action)||Object.keys(action).some(k=>!['memberIds','arrayId','count','columns','rows','gapX','gapZ','gapY','pattern','angle','detach'].includes(k)))throw Error('物品阵列操作无效');
  const source=work.furniture.find(f=>f.id===anchorId);if(!source||!products().definition(source)?.inventoryArray||source.obj)throw Error('此物品不支持阵列');
  const members=action.memberIds?work.furniture.filter(f=>action.memberIds.includes(f.id)):source.inventoryArray?inventoryMembers(work.furniture,source.inventoryArray.id):[source],L=root.FurnishLayers||require('./layers-core.js');
  if(members.some(f=>f.locked||L.locked(work,'furniture:'+f.id)))throw Error('阵列成员或所在图层已锁定');
  let next=JSON.parse(JSON.stringify(work));
  if(action.memberIds){if(action.detach!==undefined||action.count!==undefined||!action.memberIds.includes(anchorId))throw Error('新阵列须包含当前物品，数量由成员决定');const {memberIds,arrayId,...recipe}=action;next.furniture=attachInventoryArray(next.furniture,memberIds,{...recipe,id:arrayId});}
  else if(action.detach===true){if(Object.keys(action).length!==1)throw Error('解除阵列不能附带重排参数');next.furniture=next.furniture.map(f=>{if(f.inventoryArray?.id!==source.inventoryArray?.id)return f;const n={...f};delete n.inventoryArray;return n;});}
  else {if(action.arrayId!==undefined||action.detach!==undefined)throw Error('阵列编辑参数无效');next.furniture=editInventoryArray(next.furniture,source.inventoryArray?.id,action,makeId);}
  const oldIds=new Set(work.furniture.map(f=>f.id)),newIds=new Set(next.furniture.map(f=>f.id)),added=next.furniture.filter(f=>!oldIds.has(f.id));
  const unitSource=source.inventoryArray?inventoryMembers(work.furniture,source.inventoryArray.id)[0]:source;
  next=L.copyAssignments(next,added.map(()=> 'furniture:'+unitSource.id),added.map(f=>'furniture:'+f.id));
  if(next.objectLayers)for(const f of work.furniture)if(!newIds.has(f.id))delete next.objectLayers.assignments['furniture:'+f.id];
  validateInventoryArrays(next.furniture);L.assertEditable(work,next);return next;
 }
 function groupFurniture(furniture,ids,groupId){
  products().validateField({},'groupId',groupId);
  const chosen=new Set(expandGroups(furniture,ids));if(chosen.size<2)throw Error('请先选择至少 2 件家具');
  if(furniture.some(f=>f.groupId===groupId&&!chosen.has(f.id)))throw Error('家具组编号已存在');
  return furniture.map(f=>chosen.has(f.id)?{...f,groupId}:f);
 }
 function ungroupFurniture(furniture,ids){
  const chosen=new Set(expandGroups(furniture,ids));return furniture.map(f=>{if(!chosen.has(f.id)||!f.groupId)return f;const next={...f};delete next.groupId;return next;});
 }
 function pasteFurniture(clipboard,target,planBounds,makeId,available=2000,existingIds=[],existingGroupIds=[]){
  if(!clipboard?.items?.length)throw Error('剪贴板没有家具');
  if(clipboard.items.length>available)throw Error('每个方案最多 2000 件家具，请减少粘贴数量');
  if(![clipboard.cx,clipboard.cy,target?.x,target?.y,planBounds?.x,planBounds?.y,planBounds?.w,planBounds?.h].every(Number.isFinite)||planBounds.w<=0||planBounds.h<=0)throw Error('粘贴位置或户型范围无效');
  const boxes=clipboard.items.map(bounds),box=[Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1])),Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))];
  // Clamp one common translation, never individual items, to preserve the layout.
  const shift=(want,min,max,low,size)=>{const a=low-min,b=low+size-max;return a<=b?Math.max(a,Math.min(b,want)):low+size/2-(min+max)/2;};
  const wanted=[target.x-clipboard.cx,target.y-clipboard.cy],delta=[shift(wanted[0],box[0],box[2],planBounds.x,planBounds.w),shift(wanted[1],box[1],box[3],planBounds.y,planBounds.h)];
  const used=new Set(existingIds),sourceIds=clipboard.items.map(f=>f.id),reserved=new Set(sourceIds),moved=clipboard.cut===true&&!clipboard.cutMoved&&!clipboard.items.some(f=>f.locked)&&sourceIds.every(id=>typeof id==='string'&&id&&!used.has(id))&&reserved.size===sourceIds.length;
  const items=JSON.parse(JSON.stringify(clipboard.items));items.forEach(f=>{if(!moved){let id;do{id=makeId();}while(used.has(id)||reserved.has(id));f.id=id;f.purchaseStatus='planned';delete f.locked;}used.add(f.id);f.cx+=delta[0];f.cy+=delta[1];
   if(!moved&&f.clearanceBox)f.clearanceBox=f.clearanceBox.map((v,i)=>v+delta[i%2]);
  });
  const groups=new Map(),usedGroups=new Set([...existingGroupIds,...items.map(f=>f.groupId).filter(Boolean),...items.map(f=>f.inventoryArray?.id).filter(Boolean)]);
  for(const f of items)if(f.groupId){if(!groups.has(f.groupId)){let id=f.groupId;if(!moved||existingGroupIds.includes(id)){do{id=makeId();}while(usedGroups.has(id));}usedGroups.add(id);groups.set(f.groupId,id);}f.groupId=groups.get(f.groupId);}
  const arrayIds=new Map();for(const f of items)if(f.inventoryArray){const original=f.inventoryArray.id;if(!arrayIds.has(original)){let id=original;if(!moved){do{id=makeId();}while(usedGroups.has(id)||used.has(id));}usedGroups.add(id);arrayIds.set(original,id);}f.inventoryArray={...f.inventoryArray,id:arrayIds.get(original)};}normalizeInventoryArrays(items);
  const mapping=new Map(sourceIds.map((id,i)=>[id,items[i].id]));for(const f of items)if(f.counterLink){if(mapping.has(f.counterLink.hostId))f.counterLink.hostId=mapping.get(f.counterLink.hostId);else delete f.counterLink;}for(const f of items)if(f.laundryHostId){if(mapping.has(f.laundryHostId))f.laundryHostId=mapping.get(f.laundryHostId);else delete f.laundryHostId;}kitchen().normalize(items);
  if(!moved)for(const f of items)if(f.panelActions){
   f.panelActions=f.panelActions.filter(a=>a.action!=='supply'||mapping.has(a.targetId));
   if(!f.panelActions.length)delete f.panelActions;
  }
  for(const f of items)for(const action of [...(f.panelActions||[]),...(f.panelLinks||[])])action.targetId=mapping.get(action.targetId)??action.targetId;
  return {items,moved,adjusted:delta.some((v,i)=>Math.abs(v-wanted[i])>.01),oversized:box[2]-box[0]>planBounds.w||box[3]-box[1]>planBounds.h};
 }
 function replaceFurniture(f,c,{anchor='current'}={}){
  if(!['current','center','back'].includes(anchor))throw Error('替换定位基准无效');
  c=products().coveringRetrofit(f,c);
  const base=products().replacementResizeSource(f,c);delete base.cabinet;delete base.kitchen;
  // Explicit positioning bypasses the source product's implicit resize datum.
  if(anchor!=='current')base.resizeAnchor='center';
  const next=resizeFurniture(base,{w:c.w,d:c.d,...(c.h!==undefined?{h:c.h}:{})});
  Object.assign(next,{type:c.type,name:c.name,color:c.color,brand:c.brand||'',model:c.model||'',sourceUrl:c.sourceUrl||'',priceDate:c.priceDate||'',referencePrice:c.price,frontClearance:c.frontClearance??600,purchaseStatus:'planned',purchaseNote:''});
  delete next.price;delete next.obj;delete next.catalogId;delete next.catalogSnapshot;delete next.catalogDetached;delete next.curtainStyle;if(c.h===undefined)delete next.h;
  if(c.cabinet&&cabinet().supported(next))next.cabinet=JSON.parse(JSON.stringify(c.cabinet));
  if(c.type==='curtain')next.curtainStyle=c.curtainStyle||'double';
  products().replacement(f,next,c);
  if(next.type==='counter'&&!c.obj||next.type==='kitchenwall'&&!c.obj&&(c.kitchen||!c.cabinet)){next.kitchen=c.kitchen?JSON.parse(JSON.stringify(c.kitchen)):kitchen().defaults(next);delete next.cabinet;}
  if(kitchen().isLaundry(next)&&c.flip!==undefined)next.flip=!!c.flip;
  if(c.id){next.catalogId=c.id;next.catalogSnapshot=catalogSnapshot(c);}if(c.obj)next.obj=JSON.parse(JSON.stringify(c.obj));
  if(anchor!=='current'){
   if(f.resizeAnchor===undefined)delete next.resizeAnchor;else next.resizeAnchor=f.resizeAnchor;
   next.cx=f.cx;next.cy=f.cy;
   if(anchor==='back'){const a=f.rot*Math.PI/180,delta=(next.d-f.d)/2;next.cx-=Math.sin(a)*delta;next.cy+=Math.cos(a)*delta;}
  }
  return next;
 }
 function catalogSnapshot(c){return {name:c.name,w:c.w,d:c.d,h:c.h,price:c.price,shape:c.shape==='round'?'round':'rect',color:c.color||'#bd9d78',brand:c.brand||'',model:c.model||''};}
 function applyCabinetTemplate(f,id){
  if(f.locked)throw Error('柜体已锁定，请先解锁');
  if(!cabinet().supported(f))throw Error('当前家具不支持柜体模板');
  const next={...JSON.parse(JSON.stringify(f)),...cabinet().preset(id),type:cabinet().templateType(id)};
  products().replacement(f,next,next);
  products().validate(next);return cabinet().validate(next);
 }
 function catalogSource(f,catalog){
  if(f.catalogId)return catalog.find(c=>c.id===f.catalogId)||f.catalogSnapshot||null;
  if(f.catalogSnapshot)return f.catalogSnapshot;
  if(f.catalogDetached)return null;
  const candidates=catalog.filter(c=>c.name===f.name&&(c.shape==='round'?'customround':'custom')===f.type);
  if(candidates.length===1)return candidates[0];
  const exact=candidates.filter(c=>c.w===f.w&&c.d===f.d&&(f.h===undefined||c.h===f.h)&&(!f.brand||c.brand===f.brand)&&(!f.model||c.model===f.model));
  return exact.length===1?exact[0]:null;
 }

 const serviceKinds={cold:['冷水','Cold water'],hot:['热水','Hot water'],drain:['排水','Drain']};
 function validateServicePoint(kind,height){
  if(kind===undefined&&height===undefined)return;
  if(!Object.hasOwn(serviceKinds,kind)||height!==undefined&&(!Number.isFinite(height)||height< -2000||height>10000))
   throw Error('给排水点位须选择类型；接口中心标高留空或填写 −2000～10000 mm');
 }
 function restoreNotes(list,makeId){
  const ids=new Set(),reserved=new Set(list.map(n=>n.id));
  return list.map(n=>{
   const note={...n,x:Number(n.x),y:Number(n.y),color:['accent','teal','ink','paper'].includes(n.color)?n.color:'accent',size:[.8,1,1.4].includes(n.size)?n.size:1};
   try{validateServicePoint(note.serviceKind,note.serviceHeight);}catch{
    // Recover the text of a damaged local cache note. File validation is strict.
    delete note.serviceKind;delete note.serviceHeight;
   }
   if(typeof note.id!=='string'||!note.id||ids.has(note.id)){do{note.id=makeId();}while(ids.has(note.id)||reserved.has(note.id));}
   ids.add(note.id);return note;
  });
 }
 function restoreFurniture(list,{makeId,colorFor,onUpgrade}){
  const valid=(Array.isArray(list)?list:[]).filter(f=>f&&typeof f==='object'&&[f.cx,f.cy].every(Number.isFinite)&&Number.isFinite(Number(f.w))&&Number.isFinite(Number(f.d))&&Number(f.w)>0&&Number(f.d)>0),ids=new Set(),reserved=new Set(valid.map(f=>f.id));const result=(root.FurnishFurnitureUpgrade||require('./furniture-upgrade.js')).upgradeList(valid.map(item=>{
   const f={...item,w:Number(item.w),d:Number(item.d)};if(typeof f.id!=='string'||!f.id||ids.has(f.id)){do{f.id=makeId();}while(ids.has(f.id)||reserved.has(f.id));}ids.add(f.id);
   f.type=typeof f.type==='string'?f.type:'custom';f.name=typeof f.name==='string'?f.name:'家具';f.rot=Number.isFinite(f.rot)?f.rot:0;f.color=typeof f.color==='string'&&/^#[0-9a-f]{3,8}$/i.test(f.color)?f.color:colorFor(f.type);return products().migrate(f);
  }));onUpgrade?.(result.added);return kitchen().normalize(result.furniture);
 }
 function deliveryBounds(base,boxes,padding=250){
  const valid=boxes.filter(b=>b.length===4&&b.every(Number.isFinite)&&b[2]>=b[0]&&b[3]>=b[1]);
  const x=Math.min(base.x,...valid.map(b=>b[0]-padding)),y=Math.min(base.y,...valid.map(b=>b[1]-padding)),right=Math.max(base.x+base.w,...valid.map(b=>b[2]+padding)),bottom=Math.max(base.y+base.h,...valid.map(b=>b[3]+padding));return {x,y,w:right-x,h:bottom-y};
 }
 function measurementGeometry(m,textSize=180){
  const {a,b}=m,length=Math.hypot(b.x-a.x,b.y-a.y);if(length<1)return null;
  let angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;if(angle>90)angle-=180;else if(angle<-90)angle+=180;
  return {length,angle,mx:(a.x+b.x)/2,my:(a.y+b.y)/2,nx:-(b.y-a.y)/length*textSize*.4,ny:(b.x-a.x)/length*textSize*.4,textSize};
 }
 const dirs={left:[0,1],right:[0,-1],top:[1,1],bottom:[1,-1]};
 // Recorded dimensions take priority. Legacy items use the existing model's
 function laundryStack(f,furniture){
  if(!products().family(f,'laundry'))return null;
  const bottom=products().value(f,'mountHeight'),height=products().value(f,'stackHeight');
  const lower=(furniture||[]).find(item=>item.id!==f.id&&products().family(item,'laundry')&&products().definition(item)?.laundryKind!==products().definition(f)?.laundryKind
   &&Math.abs(item.cx-f.cx)<=5&&Math.abs(item.cy-f.cy)<=5
   &&Math.abs(Math.sin(((item.rot||0)-(f.rot||0))*Math.PI/180))<1e-6
   &&bottom-(products().value(item,'mountHeight'))-(products().height(item))>=-1e-6
   &&bottom-(products().value(item,'mountHeight'))-(products().height(item))<=height+1e-6);
  return lower?{lowerId:lower.id,bottom:(products().value(lower,'mountHeight'))+(products().height(lower)),height,w:Math.min(f.w,lower.w),d:Math.min(f.d,lower.d)}:null;
 }
 // Preserve the fitted margins of a single aligned bedding set. Only edits
 // trigger fitting: opening an old project or moving the group never refits it.
 function fitGroupedBedding(furniture,before,locked=f=>f.locked){
  const groups=new Map(),P=products();
  for(const f of furniture){
   if(!f.groupId)continue;
   if(!groups.has(f.groupId))groups.set(f.groupId,[]);
   groups.get(f.groupId).push(f);
  }
  const old=new Map(before.map(f=>[f.id,f])),bottom=P.bottomHeight;
  let changed=false;
  for(const items of groups.values()){
   const beds=items.filter(f=>P.family(f,'yeswood-storage-bed'));
   const pads=items.filter(f=>P.family(f,'bed-linen')&&P.kind(f)==='床垫');
   if(beds.length!==1||pads.length!==1)continue;
   const bed=beds[0],pad=pads[0],base=old.get(bed.id),prev=old.get(pad.id);
   const aligned=f=>{
    const b=old.get(f.id);
    return b&&b.type===f.type&&b.groupId===f.groupId&&b.rot===f.rot&&f.rot===bed.rot&&!f.pose3D;
   };
   if(!aligned(bed)||!aligned(pad)||pad.obj)continue;
   const resized=(a,b)=>a.w!==b.w||a.d!==b.d||P.height(a)!==P.height(b);
   const frame=resized(bed,base)||bottom(bed)!==bottom(base);
   if(!frame&&!resized(pad,prev)&&bottom(pad)===bottom(prev))continue;
   const angle=(bed.rot||0)*Math.PI/180;
   function follow(f,host,prior,offset,depthShift=0,stretch=true){
    const b=old.get(f.id),patch={};
    if(stretch)for(const k of ['w','d']){
     if(f[k]===b[k]&&host[k]!==prior[k])patch[k]=b[k]+(host[k]-prior[k]);
    }
    if(f.cx===b.cx&&f.cy===b.cy){
     patch.cx=b.cx+(host.cx-prior.cx)-Math.sin(angle)*depthShift;
     patch.cy=b.cy+(host.cy-prior.cy)+Math.cos(angle)*depthShift;
    }
    const z=bottom(f)===bottom(b)?bottom(b)+offset:bottom(f);
    if(z===bottom(f)&&Object.keys(patch).every(k=>patch[k]===f[k]))return;
    if(locked(f))throw Error('联动床品已锁定，请先解锁或解组');
    const size=resizeFurniture(f,patch,'center');
    Object.assign(f,P.editBottomHeight(size,z),patch);
    changed=true;
   }
   if(frame){
    const support=bottom(prev)-bottom(base);
    follow(pad,bed,base,bottom(bed)-bottom(base)+support*(P.height(bed)/P.height(base)-1));
   }
   const rise=bottom(pad)+P.height(pad)-(bottom(prev)+P.height(prev));
   for(const f of items){
    if(f===pad||!aligned(f)||f.obj||!P.family(f,'bed-linen'))continue;
    // Keep the duvet's folded edge and pillows at their head-end setbacks.
    if(P.kind(f)==='被子')follow(f,pad,prev,rise);
    if(P.kind(f)==='枕头')follow(f,pad,prev,rise,(prev.d-pad.d)/2,false);
   }
  }
  return changed;
 }
 function normalizeLaundryStacks(furniture,before=[]){
  for(const f of furniture||[]){
   if(f.locked||!products().family(f,'laundry'))continue;
   const old=before.find(item=>item.id===f.id),previous=old&&laundryStack(old,before),lower=previous&&furniture.find(item=>item.id===previous.lowerId);
   // Keep an existing stack attached when its lower body height changes.
   if(lower&&(products().value(f,'mountHeight'))===(products().value(old,'mountHeight'))&&Math.abs(lower.cx-f.cx)<=5&&Math.abs(lower.cy-f.cy)<=5
    &&products().definition(lower)?.laundryKind!==products().definition(f)?.laundryKind&&products().family(lower,'laundry')&&Math.abs(Math.sin(((lower.rot||0)-(f.rot||0))*Math.PI/180))<1e-6){
    const next=(products().value(lower,'mountHeight'))+(products().height(lower))+(products().value(f,'stackHeight'));if(next<=20000)f.mountHeight=next;
   }
   const stack=laundryStack(f,furniture);if(stack&&stack.bottom+stack.height<=20000)f.mountHeight=stack.bottom+stack.height;
  }
  return furniture;
 }
 // Recorded dimensions take priority. Legacy items use the existing model's
 // nominal envelope; unfamiliar items without a height remain unverified.
 function furnitureVerticalBounds(f,plan,furniture){
  const v=relativeFurnitureVerticalBounds(f);if(!v||!plan)return v;
  const base=products().floorBase(plan,f,furniture);return base.known?{...v,bottom:v.bottom+base.z,top:v.top+base.z}:null;
 }
 // Display heights against the finished floor without changing legacy input data.
 function furnitureHeightMeasurements(f,plan,furniture=plan?.furniture||[]){
  const vertical=furnitureVerticalBounds(f,plan,furniture),floor=products().floorBase({...plan,furnitureDatum:products().furnitureDatum.default},f,furniture),roof=(root.FurnishProject||require('./project-core.js')).ceilingAt(plan,f.cx,f.cy);
  return {vertical,bottom:vertical&&floor.known?vertical.bottom-floor.z:null,top:vertical&&floor.known?vertical.top-floor.z:null,roofGap:vertical&&Number.isFinite(roof.height)?roof.height-vertical.top:null};
 }
 function relativeFurnitureVerticalBounds(f){const vertical=products().vertical(f);return vertical||products().elevatedRange(f,fallbackFurnitureVerticalBounds(f));}
 function fallbackFurnitureVerticalBounds(f){
  if(f.type==='sofa_yeswood_cherry')return {bottom:0,top:products().height(f),source:f.h===undefined?'model':'recorded'};
  if(cabinet().supported(f))return {bottom:0,top:cabinet().height(f),source:f.h===undefined?'model':'recorded'};
  if(Number.isFinite(f.h)&&f.h>0)return {bottom:0,top:f.h,source:'recorded'};
  if(f.type==='toilet')return {bottom:0,top:products().height(f),source:'model'};
  if(f.obj)return {bottom:0,top:800,source:'model'};
  const height=products().height(f);
  return height===undefined?null:{bottom:0,top:height,source:'model'};
 }
 // Stable topological order for overlapping footprints: separated height ranges
 // and tucked seats below tabletops. Whole-seat height includes the backrest,
 // so it cannot determine which surface covers the seat in a plan view.
 const orderBoundsCache=new WeakMap(),orderOverlapCache=new WeakMap();
 function orderOverlap(a,b,G){
  let pairs=orderOverlapCache.get(a.bounds);
  if(!pairs){pairs=new WeakMap();orderOverlapCache.set(a.bounds,pairs);}
  if(!pairs.has(b.bounds))pairs.set(b.bounds,G.obbOverlap({...a.f,rot:a.f.rot||0},{...b.f,rot:b.f.rot||0}));
  return pairs.get(b.bounds);
 }
 function planFurnitureOrder(furniture,plan){
  const G=root.FurnishGeometry||require('./layout-geometry.js'),layer=f=>f.type==='rug'?0:f.type==='pendant'?2:1;
  const floorKey=JSON.stringify([plan?.furnitureDatum,plan?.rooms,plan?.floorFinish]);
  const items=furniture.map((f,index)=>{
   // Reuse bounds by value. These records also identify the exact poses
   // used by the overlap test. Build the ordering graph for each draw.
   const lineage=[],seen=new Set();for(let host=f;host&&!seen.has(host.id);host=products().floorHost(host,furniture)){seen.add(host.id);lineage.push(products().planFurnitureInput(host));}
   const key=JSON.stringify(lineage);let bounds=orderBoundsCache.get(f);
   if(bounds?.key!==key||bounds.floorKey!==floorKey){const countertop=f.type==='counter'&&f.kitchen&&kitchen().hasCountertop(f)?kitchen().baseElevation(f)+f.kitchen.baseHeight+(plan?products().floorBase(plan,f,furniture).z:0):null;bounds={key,floorKey,vertical:furnitureVerticalBounds(f,plan,furniture),box:G.aabb({...f,rot:f.rot||0}),countertop};orderBoundsCache.set(f,bounds);}
   return {f,index,layer:layer(f),bounds,vertical:bounds.vertical,box:bounds.box,countertop:bounds.countertop,after:[],incoming:0};
  });
  for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
   const a=items[i],b=items[j],A=a.vertical,B=b.vertical;
   if(a.layer!==b.layer)continue;
   // Every ordering edge requires footprint overlap. Reject distant pairs
   // before inspecting tucked-seat relations and their production outlines.
   if(Math.abs(a.f.cx-b.f.cx)>=a.box.hw+b.box.hw||Math.abs(a.f.cy-b.f.cy)>=a.box.hh+b.box.hh)continue;
   const heights=A&&B&&[A.bottom,A.top,B.bottom,B.top].every(Number.isFinite);
   // A kitchen's full envelope includes its cavity. Objects below the actual
   // slab still draw underneath it even though those envelopes overlap.
   const linked=a.f.counterLink?.hostId===b.f.id&&b.countertop!==null?b:b.f.counterLink?.hostId===a.f.id&&a.countertop!==null?a:null;
   const low=linked||(heights&&A.top<=B.bottom?a:heights&&B.top<=A.bottom?b:heights&&b.countertop!==null&&A.top<=b.countertop?a:heights&&a.countertop!==null&&B.top<=a.countertop?b:G.tuckedSeatUnder(a.f,b.f)?a:G.tuckedSeatUnder(b.f,a.f)?b:null);if(!low)continue;
   if(!orderOverlap(a,b,G))continue;
   const high=low===a?b:a;low.after.push(high);high.incoming++;
  }
  const pending=items.sort((a,b)=>a.layer-b.layer||a.index-b.index),result=[];
  while(pending.length){const index=pending.findIndex(v=>v.incoming===0),item=pending.splice(index,1)[0];result.push(item.f);for(const next of item.after)next.incoming--;}
  return result;
 }
 function waterheaterClearances(plan,f,options={}){
  if(f.type!=='waterheater_flat')return null;
  plan=finished(plan);
  const P=root.FurnishProject||require('./project-core.js'),location=P.ceilingAt(plan,f.cx,f.cy),ceilingHeight=options.ceilingHeight??location.height,wallHeight=plan.ceilingHeight??2800;
  const base=products().floorBase(plan,f,options.furniture),bottom=products().value(f,'mountHeight')+base.z,height=products().height(f),angle=(f.rot||0)*Math.PI/180,sign=f.flip?-1:1;
  const right=[Math.cos(angle)*sign,Math.sin(angle)*sign],depth=[-Math.sin(angle),Math.cos(angle)],edge=f.w/2;
  const local=([x,y])=>[(x-f.cx)*right[0]+(y-f.cy)*right[1],(x-f.cx)*depth[0]+(y-f.cy)*depth[1]];
  // Clip walls to the strip beyond the physical right side; the full side
  // catches oblique walls, while a touching back wall has zero clipped area.
  const clip=(poly,axis,bound,above)=>{
   const out=[];for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],inside=p=>above?p[axis]>=bound:p[axis]<=bound,ia=inside(a),ib=inside(b);
    if(ia)out.push(a);if(ia!==ib){const t=(bound-a[axis])/(b[axis]-a[axis]);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}
   }return out;
  };
  let gap=Infinity,blocker=null;const unknown=[];
  const distance=points=>{
   let poly=points.map(local);poly=clip(clip(clip(poly,1,-f.d/2,true),1,f.d/2,false),0,edge,true);
   const area=Math.abs(poly.reduce((sum,a,i)=>{const b=poly[(i+1)%poly.length];return sum+a[0]*b[1]-a[1]*b[0];},0))/2;
   return area>1e-6?Math.max(0,Math.min(...poly.map(p=>p[0]))-edge):null;
  };
  const consider=(value,item)=>{if(value!==null&&value<gap){gap=value;blocker=item;}};
  if(options.checkRight!==false){
   for(const wall of [...(plan.walls||[]),...(plan.wins||[]).map(w=>w.rect)]){
    if(bottom>=(wall[4]==='low'?1000:wallHeight))continue;
    consider(distance([[wall[0],wall[1]],[wall[2],wall[1]],[wall[2],wall[3]],[wall[0],wall[3]]]),{kind:'wall'});
   }
   for(const item of options.furniture||plan.furniture||[]){
    if(item===f||item.id!==undefined&&item.id===f.id)continue;
    const vertical=furnitureVerticalBounds(item,plan,options.furniture);
    if(vertical&&Math.min(bottom+height,vertical.top)-Math.max(bottom,vertical.bottom)<=1e-6)continue;
    const value=distance(P.polygon({...item,rot:item.rot||0}));if(value===null)continue;
    if(!vertical){if(value<300-1e-6)unknown.push({id:item.id,name:item.name,gap:value});continue;}
    consider(value,{kind:'furniture',id:item.id,name:item.name,...vertical});
   }
  }
  const check=(gap,required)=>({gap,required,ok:gap===null?null:gap>=required-1e-6});
  const rightCheck=check(Number.isFinite(gap)?gap:null,300);if(unknown.length&&rightCheck.ok!==false)rightCheck.ok=null;
  // Socket is a fixed project position, independent of the heater's physical right.
  let socket={...check(null,300),point:null,nearest:null,local:null};
  const s=f.heaterSocket;
  if(s&&[s.x,s.y,s.z].every(Number.isFinite)){
   const a=(s.x-f.cx)*Math.cos(angle)+(s.y-f.cy)*Math.sin(angle),b=-(s.x-f.cx)*Math.sin(angle)+(s.y-f.cy)*Math.cos(angle);
   const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),x=clamp(a,-f.w/2,f.w/2),y=clamp(b,-f.d/2,f.d/2),z=clamp(s.z,bottom,bottom+height);
   socket={...check(Math.hypot(a-x,b-y,s.z-z),300),point:{...s},nearest:{x:f.cx+x*Math.cos(angle)-y*Math.sin(angle),y:f.cy+x*Math.sin(angle)+y*Math.cos(angle),z},local:{point:[a,s.z,b],nearest:[x,z,y]}};
  }
  // `right` remains geometric diagnostics for older callers, not a socket verdict.
  if(!base.known){socket.ok=null;rightCheck.ok=null;}
  return {floorBase:base,ceilingHeight,room:location.room,top:check(ceilingHeight===null||!base.known?null:ceilingHeight-bottom-height,40),socket,right:{...rightCheck,blocker,unknown}};
 }
 function wallGaps(plan,f){
  plan=finished(plan);
  const box=bounds(f),out={};
  for(const [dir,[axis,sign]] of Object.entries(dirs)){
   const other=1-axis,center=axis?f.cy:f.cx;
   for(const wall of [...plan.walls,...(plan.wins||[]).map(w=>w.rect)]){
    if(Math.min(box[other+2],wall[other+2])-Math.max(box[other],wall[other])<=.01)continue;
    const middle=(wall[axis]+wall[axis+2])/2;if(sign===1?middle>=center:middle<=center)continue;
    const edge=sign===1?wall[axis+2]:wall[axis],gap=sign===1?box[axis]-edge:edge-box[axis+2];
    if(!out[dir]||gap<out[dir].gap)out[dir]={gap,edge,axis,sign,wall:wall.slice(0,4)};
   }
  }
  return out;
 }
 function translationHull(poly,dx,dy){
  const points=[...poly,...poly.map(p=>[p[0]+dx,p[1]+dy])].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const half=points=>{const h=[];for(const p of points){while(h.length>1&&cross(h[h.length-2],h[h.length-1],p)<=0)h.pop();h.push(p);}return h.slice(0,-1);};return [...half(points),...half([...points].reverse())];
 }
 function placeAtGap(plan,f,dir,gap){
  plan=finished(plan);
  if(f.locked)throw Error('家具已锁定，请先解锁');
  if(!Number.isFinite(gap)||gap<0||gap>20000)throw Error('距墙尺寸须为 0–20000 mm');
  const target=wallGaps(plan,f)[dir];if(!target)throw Error('该方向未找到与家具边缘对应的墙面');
  const next={...f},key=target.axis?'cy':'cx';next[key]+=target.sign*(gap-target.gap);
  const P=root.FurnishProject||require('./project-core.js');
  if(plan.walls.some(w=>P.intersects(P.polygon(next),[[w[0],w[1]],[w[2],w[1]],[w[2],w[3]],[w[0],w[3]]])))throw Error('调整后家具会穿过墙体，请检查方向和尺寸');
  // The convex hull is the swept footprint for a translation without rotation.
  const swept=translationHull(P.polygon(f),next.cx-f.cx,next.cy-f.cy);
  if(!P.fitsInRooms(plan.rooms,P.polygon(next)))throw Error('调整后家具超出房间，请减小距墙尺寸');
  if(plan.walls.some(w=>{const poly=[[w[0],w[1]],[w[2],w[1]],[w[2],w[3]],[w[0],w[3]]];return !P.intersects(P.polygon(f),poly)&&P.intersects(swept,poly);}))throw Error('移动路径被墙体阻挡，请在当前房间内调整');
  return next;
 }
 // Keep the measured reference fixed; no snapping or push-out after solving.
 // Persisted object key order is not configuration. Arrays retain their order.
 function samePlacementData(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&samePlacementData(a[key],b[key]));
 }
 function placeAtDirectionalGap(plan,work,id,dir,gap,{rotation=0,visibleFurniture=true}={}){
  if(work.furniture.find(v=>v.id===id)?.groupId)throw Error('编组物体请使用整组净距定位入口，无需解组');
  return placeSelectionAtDirectionalGap(plan,work,[id],dir,gap,{rotation,visibleFurniture})[0];
 }
 function placeSelectionAtDirectionalGap(plan,work,selection,dir,gap,{rotation=0,visibleFurniture=true,boundary,fromCenter}={}){
  const surveyPlan=plan;plan=finished(plan);
  const S=root.FurnishSnapping||require('./snapping.js'),G=root.FurnishGeometry||require('./layout-geometry.js'),P=root.FurnishProject||require('./project-core.js'),K=root.FurnishKitchen||require('./kitchen-core.js');
  if(!Array.isArray(selection)||!selection.length||selection.some(id=>!work.furniture.some(f=>f.id===id)))throw Error('物体已不存在，请重新选择');
  const ids=new Set(expandGroups(work.furniture,selection)),members=work.furniture.filter(f=>ids.has(f.id)),serviceMove=members.some(f=>!f.obj&&products().definition(f)?.wallFinishOpening);
  const placementData=f=>{if(!serviceMove||!f.kitchen)return f;const kitchen={...f.kitchen};delete kitchen.obstacleFit;return {...f,kitchen};};
  if(members.some(f=>f.locked))throw Error('选中物体或组内成员已锁定，请先解锁整组');
  if(!['l','r','t','b'].includes(dir))throw Error('请选择有效方向');
  if(!Number.isFinite(gap)||gap<0||gap>20000)throw Error('目标净距须为 0–20000 mm');
  const localSink=f=>f.counterLink&&!ids.has(f.counterLink.hostId)&&products().definition(f)?.linkedSurfaceOffset;
  for(const f of members){const stack=laundryStack(f,work.furniture);if(f.counterLink&&!ids.has(f.counterLink.hostId)&&!localSink(f)||stack&&!ids.has(stack.lowerId)||work.furniture.some(v=>!ids.has(v.id)&&(v.counterLink?.hostId===f.id||laundryStack(v,work.furniture)?.lowerId===f.id)))throw Error('请将关联厨房设备或叠放设备全部选中后整体定位');}
  const rects=(plan.walls||[]).map(w=>w.slice(0,4)).concat((plan.wins||[]).map(w=>w.rect)),options={plan,rotation,boundary,fromCenter,rects,solidWallCount:(plan.walls||[]).length,furniture:visibleFurniture?work.furniture:[]},current=S.directional(members,options)[dir];
  if(!current)throw Error('该方向没有可用的参考实体');
  if(current.containedBoundary&&Math.abs(current.distance-gap)>1e-7)throw Error('当前为包络内边距，尚未确认柜内空腔；请拖动定位并核对实际板件');
  const sign=dir==='r'||dir==='b'?1:-1,a=rotation*Math.PI/180,delta=sign*(current.distance-gap),dx=(dir==='l'||dir==='r'?Math.cos(a):Math.sin(a))*delta,dy=(dir==='l'||dir==='r'?-Math.sin(a):Math.cos(a))*delta;
  let moved=members.map(f=>({...f,cx:f.cx+dx,cy:f.cy+dy}));
  if(Math.abs(dx)+Math.abs(dy)<1e-7)return moved;
  moved=moved.map(f=>localSink(f)?K.moveLinkedSink(f,work.furniture.find(h=>h.id===f.counterLink.hostId),f.cx,f.cy):f);
  const proposed=JSON.parse(JSON.stringify(work.furniture));for(const f of proposed)if(ids.has(f.id)){const next=moved.find(v=>v.id===f.id);Object.assign(f,{cx:next.cx,cy:next.cy,...(next.counterLink?{counterLink:next.counterLink}:{})});}const expected=JSON.parse(JSON.stringify(proposed));
  if(proposed.some(v=>v.kitchen?.autoAvoid))K.normalizeObstacles(proposed,surveyPlan);
  K.normalize(proposed,work.furniture);normalizeLaundryStacks(proposed,work.furniture);
  if(proposed.length!==expected.length||proposed.some((v,i)=>Math.hypot(v.cx-expected[i].cx,v.cy-expected[i].cy)>1e-6||!samePlacementData(placementData({...v,cx:expected[i].cx,cy:expected[i].cy}),placementData(expected[i]))))throw Error('此次移动会改变厨房或设备配置，请使用常规拖动后重新测量');
  const destination=serviceMove?finished(P.effectivePlan(surveyPlan,{...work,furniture:proposed})):plan,destinationRects=(destination.walls||[]).map(w=>w.slice(0,4)).concat((destination.wins||[]).map(w=>w.rect));
  const after=S.directional(moved,{...options,plan:destination,rects:destinationRects,solidWallCount:destination.walls.length,furniture:visibleFurniture?proposed:[]})[dir];
  if(!after||Math.abs(after.distance-gap)>.01||current.moduleBoundary&&after.entity.moduleKey!==current.entity.moduleKey||current.cabinetInterior&&after.entity.boardKey!==current.entity.boardKey)throw Error('移动后最近参考发生变化或存在重叠，无法达到目标净距');
  const reference=S.directional(moved,{plan,rotation,boundary,fromCenter,rects:current.entity.kind==='wall'?[rects[current.entity.id]]:[],furniture:current.entity.kind==='furniture'?[work.furniture.find(v=>v.id===current.entity.id)]:[]})[dir];
  if(!reference||Math.abs(reference.distance-gap)>.01||current.cabinetInterior&&reference.entity.boardKey!==current.entity.boardKey)throw Error('无法相对原参考实体达到目标净距，请重新选择');
  const boxOf=poly=>[Math.min(...poly.map(p=>p[0])),Math.min(...poly.map(p=>p[1])),Math.max(...poly.map(p=>p[0])),Math.max(...poly.map(p=>p[1]))],disjoint=(a,b)=>a[2]<b[0]||b[2]<a[0]||a[3]<b[1]||b[3]<a[1];
  const parts=members.flatMap(f=>G.bodyParts(f,plan,work.furniture).map(part=>({...part,owner:f,end:part.p.map(p=>[p[0]+dx,p[1]+dy]),swept:translationHull(part.p,dx,dy)}))),overlap=(a,b)=>G.polygonOverlap(a,b,1e-6),rooms=plan.physicalRooms||plan.rooms;
  for(const part of parts)part.sweepBox=boxOf(part.swept);
  const roomChecks=new Map();
  for(const part of parts){
   if(!roomChecks.has(part.owner.id)){const endVertical=furnitureVerticalBounds(moved.find(f=>f.id===part.owner.id),destination,proposed),targetRooms=serviceMove?(root.FurnishWallFinish||require('./wall-finish-core.js')).roomsAtHeight(destination,endVertical):rooms;roomChecks.set(part.owner.id,targetRooms);}
   const targetRooms=roomChecks.get(part.owner.id);
   if(!P.fitsInRooms(targetRooms,part.end)||P.fitsInRooms(targetRooms,part.p)&&!P.fitsInRooms(targetRooms,part.swept))throw Error('移动后物体超出房间，或路径穿过房间边界');
   for(const [wallIndex,r] of (serviceMove?destinationRects:rects).entries()){if(disjoint(part.sweepBox,r))continue;if(wallIndex<destination.walls.length&&part.vertical&&!G.verticalOverlap(part.owner,null,[part.vertical,(root.FurnishWallFinish||require('./wall-finish-core.js')).vertical(destination.walls[wallIndex],destination)]))continue;const poly=[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]];if(overlap(part.end,poly))throw Error('调整后物体会与墙体或窗边重叠');if(!overlap(part.p,poly)&&overlap(part.swept,poly))throw Error('移动路径被墙体或窗边阻挡');}
  }
  for(const other of work.furniture){
   if(ids.has(other.id)||!G.solidForCollision(other))continue;
   const obstacles=G.bodyParts(other,plan,work.furniture).map(part=>({...part,box:boxOf(part.p)}));
   for(const part of parts)for(const obstacle of obstacles){
    if(disjoint(part.sweepBox,obstacle.box))continue;
    const f=part.owner;if(!G.solidForCollision(f)||G.tuckedSeatPair(f,other))continue;
    if(!G.verticalOverlap(f,other,[part.vertical,obstacle.vertical]))continue;
    const M=root.FurnishCabinetMotion||require('./cabinet-motion.js'),p=M.section(part,obstacle.vertical),target=M.section(obstacle,part.vertical),end=p.map(v=>[v[0]+dx,v[1]+dy]);
    if(overlap(end,target))throw Error('调整后物体会与其他家具或柜体重叠');
    if(!overlap(p,target)&&overlap(translationHull(p,dx,dy),target))throw Error('移动路径被其他家具或柜体阻挡');
   }
  }
  return moved;
 }
 function sceneHourValid(hour,solar){return Number.isFinite(hour)&&hour>=(solar?0:7)&&hour<=(solar?24:18);}
 function validateSceneSettings(s){
  if(!s||typeof s!=='object'||Array.isArray(s)||!sceneHourValid(s.hour,s.solar)||![1.2,2.8].includes(s.cut)||['furn','labels','night'].some(k=>typeof s[k]!=='boolean')||['lamps','nightLights','wallNumbers','clearances'].some(k=>s[k]!==undefined&&typeof s[k]!=='boolean'))throw Error('三维展示设置无效');
  if(s.solar!==undefined)(root.FurnishDrawing||require('./drawing-core.js')).solarSettings(s.solar);
 }
 function patchSceneSettings(value,patch){
  const current=sceneSettings(value),next={...current,...patch};
  // Preserve the nightlight preference when first changing the legacy shared switch.
  if(next.nightLights===undefined&&next.lamps!==current.lamps)next.nightLights=current.lamps;
  return sceneSettings(next);
 }
 function sceneSettings(value){const v=value||{},solar=v.solar===undefined?undefined:(root.FurnishDrawing||require('./drawing-core.js')).solarSettings(v.solar);return {cut:[1.2,2.8].includes(v.cut)?v.cut:2.8,furn:typeof v.furn==='boolean'?v.furn:true,labels:typeof v.labels==='boolean'?v.labels:true,wallNumbers:typeof v.wallNumbers==='boolean'?v.wallNumbers:true,clearances:typeof v.clearances==='boolean'?v.clearances:true,lamps:typeof v.lamps==='boolean'?v.lamps:true,night:typeof v.night==='boolean'?v.night:false,...(typeof v.nightLights==='boolean'?{nightLights:v.nightLights}:{}),hour:Number.isFinite(v.hour)&&sceneHourValid(v.hour,solar)?v.hour:10,...(solar?{solar}:{})};}
 function manageDesign(list,planId,action,{id,name,work,note,editable,now=Date.now()}={}){
  const copy=JSON.parse(JSON.stringify(list)),current=copy.find(d=>d.id===id&&d.planId===planId),local=copy.filter(d=>d.planId===planId);
  if(!['create','rename','update','duplicate','delete'].includes(action))throw Error('未知方案操作');
  if(action!=='create'&&!current)throw Error('方案不存在，请重新打开方案管理');
  if(action==='delete')return copy.filter(d=>d!==current);
  const title=String(name??current?.name??'').trim();if(!title||title.length>80)throw Error('方案名称须为 1–80 个字符');
  if(local.some(d=>d.name.trim()===title&&(action==='create'||action==='duplicate'||d!==current)))throw Error('已有同名方案，请使用其他名称');
  if(['create','duplicate'].includes(action)&&local.length>=100)throw Error('每个户型最多 100 份命名方案');
  const P=root.FurnishProject||require('./project-core.js');
  const next=action==='rename'?current.work:P.validateWork(action==='duplicate'&&!(editable===true&&work)?current.work:work);
  if(note!==undefined){if(typeof note!=='string'||note.length>500)throw Error('方案备注最多 500 字');next.designNote=note;}
  if(['create','duplicate'].includes(action)){let fresh='d'+now.toString(36),i=0;while(copy.some(d=>d.id===fresh))fresh='d'+now.toString(36)+'_'+(++i);copy.push({id:fresh,name:title,planId,ts:now,work:next,...(editable===true?{editable:true}:{})});}
  else Object.assign(current,{name:title,ts:now,work:next,...(editable===true?{editable:true}:{})});
  return copy;
 }
 function deleteDesignRecords(workspace,planId,records,editable){
  if(!records.length)throw Error('请选择要删除的记录');
  // Use the listed records themselves so legacy entries with missing or shared IDs stay individually selectable.
  const remaining=new Set(records);
  const designs=workspace.designs.filter(d=>d.planId!==planId||(d.editable===true)!==editable||!remaining.delete(d));
  if(remaining.size)throw Error('方案列表已变化，请重新打开方案管理');
  if(!editable||!records.includes(activeDesign(workspace,planId)))return {designs};
  const activeDesigns={...workspace.activeDesigns};
  delete activeDesigns[planId];
  return {designs,activeDesigns};
 }
 // Active selection is workspace metadata; work records and project snapshots stay independent.
 function activeDesign(workspace,planId){return workspace.designs.find(d=>d.editable===true&&d.planId===planId&&d.id===workspace.activeDesigns?.[planId]);}
 function saveActiveDesign(workspace,planId,work,now=Date.now(),{furnitureId}={}){
  const d=activeDesign(workspace,planId);if(!d)return;
  // A differing record proves that the active design needs a new snapshot.
  // If the record matches, other persisted fields can still have changed.
  const furnitureChanged=furnitureId!==undefined
   &&JSON.stringify(d.work.furniture?.find(f=>f.id===furnitureId))!==JSON.stringify(work.furniture?.find(f=>f.id===furnitureId));
  // A changed item already proves the snapshot is dirty. Copy the full
  // work without encoding embedded OBJ strings twice on pointer release.
  if(furnitureChanged&&typeof structuredClone==='function'){
   d.work=structuredClone(work);d.ts=now;return;
  }
  const value=JSON.stringify(work);
  if(furnitureChanged||JSON.stringify(d.work)!==value){d.work=JSON.parse(value);d.ts=now;}
 }
 function preserveCurrentDesign(workspace,planId,work){
  if(activeDesign(workspace,planId))return;
  let name='原当前布置',i=1;while(workspace.designs.some(d=>d.planId===planId&&d.name===name))name='原当前布置 '+(++i);
  workspace.designs=manageDesign(workspace.designs,planId,'create',{name,work,editable:true});
  (workspace.activeDesigns||={})[planId]=workspace.designs.at(-1).id;
 }
 root.FurnishDesign={applyInventoryArray,inventoryMembers,attachInventoryArray,editInventoryArray,validateInventoryArrays,normalizeInventoryArrays,transformFurniture,products,showerInstallation,laundryStack,normalizeLaundryStacks,fitGroupedBedding,uses,inferUse,styleFloor,bounds,resizeAnchors,resizeAnchorPosition,cabinetResizeAnchors,resizeAnchorChoices,resizeFurniture,replaceFurniture,expandGroups,groupFurniture,ungroupFurniture,pasteFurniture,catalogSnapshot,catalogSource,serviceKinds,validateServicePoint,restoreNotes,restoreFurniture,deliveryBounds,measurementGeometry,wallGaps,furnitureVerticalBounds,furnitureHeightMeasurements,planFurnitureOrder,waterheaterClearances,placeAtGap,placeAtDirectionalGap,placeSelectionAtDirectionalGap,sceneSettings,patchSceneSettings,validateSceneSettings,manageDesign,activeDesign,saveActiveDesign,preserveCurrentDesign};
 Object.assign(root.FurnishDesign,{applyCabinetTemplate,deleteDesignRecords});
 if(typeof module!=='undefined')module.exports=root.FurnishDesign;
})(typeof window==='undefined'?globalThis:window);
