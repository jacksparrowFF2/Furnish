/* A4 contractor sheets and an A3 electrical set derived from one plan snapshot. Model geometry stays in mm. */
(function(root){
'use strict';
const D=root.FurnishDrawing||require('./drawing-core.js'),
 P=root.FurnishProject||require('./project-core.js'),
 A=root.FurnishDraft||require('./floorplan-core.js'),
 G=root.FurnishGeometry||require('./layout-geometry.js'),
 E=root.FurnishElectrical||require('./electrical-core.js'),
 C=root.FurnishCeiling||require('./ceiling-core.js'),
 B=root.FurnishDesign||require('./design-core.js'),products=B.products(),
 Cabinet=root.FurnishCabinet||require('./cabinet-core.js'),
 Builder=root.FurnishCabinetBuilder||require('./cabinet-builder-core.js'),
 Kitchen=root.FurnishKitchen||require('./kitchen-core.js'),
 Zones=root.FurnishZoneGeometry||require('./zone-geometry.js'),
 Drawer=root.FurnishDrawerContents||require('./drawer-contents.js'),
 Presentation=root.FurnishPresentation||require('./presentation-core.js');
const page={w:297,h:210,pitch:315.92,plot:[17,11,254,181]};
const {serviceKinds}=B;
const detailLayouts={
 'PL-05':{name:'家私尺寸明细',measureHeader:'宽 × 深 × 高'},
 'PL-06':{name:'给排水点位明细',measureHeader:'接口中心离完成面高度'},
 'PL-08':{name:'灯具定位明细',measureHeader:'灯具底部标高'},
 'PL-09':{name:'开关控制明细',limits:[20,43,91,193,251],widths:[9,21,45,25],
  headers:['编号','开关','按键与受控灯具','双控关系'],guide:'灯具编号对应 PL-08。○ 表示主图内有开关编号。'},
 'PL-10':{name:'插座点位明细',measureHeader:'离完成面高度'}
};
// CAD index, print color and lineweight in hundredths of a millimetre.
const palette={
 PANEL_FILL:['#df191d',1,0], PANEL_EDGE:['#087835',100,13],
 OUTLET_NOTE:['#162c3a',7,30], OUTLET_DIM:['#174970',7,30], OUTLET_ID:['#863a15',30,35],
 OUTLET_MEASURE:['#854378',212,15], SWITCH_DIM:['#854378',212,15], PANEL_LEADER:['#365773',152,30], SMART:['#009ca6',131,30], NORMAL:['#e36d17',30,30], STRIP:['#ce8c07',42,60],
 NEUTRAL:['#28669b',154,18], RADIO:['#16734b',94,18], RULE:['#b1bfc6',253,9],
 FRAME:['#25435b',161,25], BORDER:['#858585',251,9], WALL:['#3f3f3f',252,20],
 CONTEXT:['#606060',252,13], OPEN:['#235c64',4,13], TEXT:['#262626',7,13], DIM:['#434343',252,13],
 TITLE:['#143f51',136,20], STAMP_VALUE:['#a52724',1,13], FURN:['#39665f',137,13], REMOVE:['#ac2624',1,18], ADD:['#ac2624',1,18],
 WATER:['#263638',7,13], HOT:['#263638',7,13], DRAIN:['#263638',7,13], CEILING:['#484848',252,18],
 LIGHT:['#88541c',32,18], CONTROL:['#292929',7,13], POWER:['#a36b19',30,20], LEADER:['#303030',7,13]
};
const rect=([x,y,X,Y])=>[[x,y],[X,y],[X,Y],[x,Y]];
const closed=(layer,points)=>({layer,points,closed:true});
const path=(layer,points,dashed=false)=>({layer,points,dashed});
const label=(layer,at,value,size=2.6,align='left')=>({layer,at,value:String(value),size,align});
const mark=(layer,at,shape)=>({layer,at,shape});
const middle=(a,b)=>a.map((v,i)=>(v+b[i])/2);
const mm=v=>Number.isFinite(v)?String(Math.round(v*10)/10):'待核对';
const center=f=>[f.cx,f.cy];
const scheduleArea=room=>({id:room?.id??null,name:room?.name||'未归属区域'});
function walls(plan,layer){
 const windows=[...(plan.wins||[]),...(plan.slides||[])].flatMap(o=>{
  const [x,y,X,Y]=o.rect,horizontal=X-x>=Y-y;
  return [closed('OPEN',rect(o.rect)),...[1/3,2/3].map(t=>horizontal?
   path('OPEN',[[x,y+(Y-y)*t],[X,y+(Y-y)*t]]):path('OPEN',[[x+(X-x)*t,y],[x+(X-x)*t,Y]]))];
 });
 const doors=(plan.doors||[]).flatMap(door=>door.h&&door.o&&door.c&&door.len?
  G.doorSwingPolygons(door).flatMap(([hinge,...arc])=>[path(layer,arc),path(layer,[hinge,arc.at(-1)])]):
  [closed('OPEN',rect(door.rect))]);
 // The effective plan has already cut the openings. Trace its solid wall
 // boundary so the construction segments do not print as visible joints.
 const contours=polygonSilhouette((plan.walls||[]).map(rect));
 return [...contours.map(poly=>closed(layer,poly)),...windows,...doors];
}
function dimensionGeometry(d){
 return [path('DIM',[d.a,d.b]),...d.refs.map((p,i)=>path('DIM',[p,[d.a,d.b][i]])),
  mark('DIM',d.a,'tick'),mark('DIM',d.b,'tick'),{...label('DIM',middle(d.a,d.b),mm(d.value),1.65,'above'),dimension:d}];
}
function dimensions(plan,settings,compact=false){
 const opposite={...settings,rotation:(settings.rotation+180)%360,openings:false};
 return [...D.dimensions(plan,settings),...D.dimensions(plan,opposite)].flatMap(d=>{
  if(compact){
   d.a=d.a.map((x,i)=>d.refs[0][i]+(x-d.refs[0][i])*.36);
   d.b=d.b.map((x,i)=>d.refs[1][i]+(x-d.refs[1][i])*.36);
  }
  return dimensionGeometry(d);
 });
}
// The location drawings show pieces large enough to establish a layout.
function layoutFurniture(f){
 return f.w*f.d>=250000&&Math.min(f.w,f.d)>=260;
}
const isCabinet=f=>!f.obj&&(!!f.kitchen||Cabinet.supported(f));
function cabinetVolumes(f,pieces,plan,furniture){
 const floor=products.floorBase(plan,f,furniture);
 if(!floor.known)return [];
 if(f.kitchen)return Kitchen.bodyParts(f).map(({p,vertical})=>({p,bottom:vertical.bottom+floor.z,top:vertical.top+floor.z}));
 const vertical=B.furnitureVerticalBounds(f,plan,furniture);
 if(!vertical)return [];
 if(f.cabinet?.version===2)return Builder.layout(f).map(({box,x,y,z})=>({
  p:rect([x-box.w/2,z-box.d/2,x+box.w/2,z+box.d/2]).map(([u,v])=>Kitchen.world(f,u,v)),
  bottom:vertical.bottom+y,top:vertical.bottom+y+box.h
 }));
 return pieces.map(p=>({p,bottom:vertical.bottom,top:vertical.top}));
}
function polygonSilhouette(pieces){
 if(pieces.length<2||pieces.reduce((count,p)=>count+p.length,0)>2000)return pieces;
 return Zones.outline(Zones.decompose(pieces,p=>pieces.some(r=>Zones.inside(p,r)))).rings;
}
function cabinetContents(furniture,footprints,plan,all){
 const volumes=furniture.flatMap((f,i)=>isCabinet(f)?cabinetVolumes(f,footprints[i],plan,all):[])
  .map(volume=>({...volume,bounds:G.bbox(volume.p)}));
 const hidden=new Set();
 for(const [i,f] of furniture.entries()){
  if(isCabinet(f)||f.counterLink||f.laundryHostId||!footprints[i].length)continue;
  const [x,y,X,Y]=G.bbox(footprints[i].flat());
  const candidates=volumes.filter(({bounds:[l,t,r,b]})=>x>=l-1e-6&&y>=t-1e-6&&X<=r+1e-6&&Y<=b+1e-6);
  if(candidates.length){
   const vertical=B.furnitureVerticalBounds(f,plan,all);
   if(vertical&&candidates.some(({p,bottom,top})=>vertical.bottom>=bottom-1e-6&&vertical.top<top-1e-6&&footprints[i].every(poly=>
    Zones.area(Zones.decompose([poly,p],q=>Zones.inside(q,poly)&&!Zones.inside(q,p)))<.01))){
    hidden.add(f.id);continue;
   }
  }
  if(Drawer.attachment(f,all,plan))hidden.add(f.id);
 }
 return hidden;
}
function structure(base,plan,work,settings){
 const {baseline,draft}=work.architecture||{};
 const original=baseline?A.build(baseline):work.architecture?null:base;
 const diff=baseline?P.changes(baseline,draft):{removed:[],added:[]};
 const originalWalls=walls(original||plan,'WALL'),existing=walls(original||plan,'CONTEXT');
 const removed=baseline?diff.removed.map(w=>A.wallCorners(w,baseline.scale,baseline.walls)):
  original?(work.demolished||[]).map(id=>original.walls[Number(id.slice(1))]).filter(Boolean).map(rect):[];
 const datum=original||plan,origin=datum.walls.map(w=>[w[0],w[1]]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])[0]||[datum.bounds.x,datum.bounds.y];
 const additions=diff.added.map((w,i)=>{
  const poly=A.wallCorners(w,draft.scale,draft.walls);
  const points=[w.a,w.b].map(p=>p.map((v,k)=>mm(v*draft.scale-origin[k])).join(' / '));
  return {poly,layer:'ADD',at:middle(poly[0],poly[2]),code:'N'+(i+1),
   symbol:'none',text:'墙厚 '+mm(w.thickness)+'；中心线起点 '+points[0]+'，终点 '+points[1]};
 });
 return {
  original:originalWalls.concat(original?dimensions(original,settings):[]),existing,originalKnown:!!original,
  removed:removed.flatMap((poly,i)=>[closed('REMOVE',poly),path('REMOVE',[poly[0],poly[2]]),path('REMOVE',[poly[1],poly[3]]),label('REMOVE',middle(poly[0],poly[2]),'D'+(i+1),1.7,'above')]),
  added:additions,dimensioned:dimensions(plan,settings),
  origin
 };
}
function lightSymbol(source){
 if(products.downlightSpec(source))return 'light';
 if(source.type==='pendant')return 'pendant';
 return 'ceiling-light';
}
function lights(plan,work){
 return E.panelActionTargets(work,plan.rooms).filter(t=>t.kind==='light').flatMap(target=>{
  const {id,source,cx,cy}=target,at=[cx,cy];
  if(!id.startsWith('ceiling-light:')||source.kind!=='profile'){
   const h=B.furnitureVerticalBounds(source,plan,work.furniture);
   const {heaterLight,factoryController}=products.definition(source)||{};
   const name=heaterLight&&!source.name.includes('自带照明')?source.name+' · 自带照明':source.name;
   return [{id,at,geometry:[mark('LIGHT',at,lightSymbol(source))],height:h?.bottom,name,factoryController}];
  }
  const layout=C.lightLayout(source),section=C.lightPolygon(source.section.light);
  const polys=layout.continuous?.footprints||layout.pieces.map(({path})=>C.footprint({...source,path},section.map(p=>p[0])));
  return [{id,at:polys[0]?middle(polys[0][0],polys[0][2]):at,geometry:polys.map(poly=>closed('LIGHT',poly)),
   height:source.height-Math.max(...section.map(p=>p[1])),name:source.name,roomId:source.roomId,pending:layout.pending.length>0}];
 });
}
function control(plan,work,fixtures,points){
 const byId=new Map(fixtures.map(item=>[item.id,item])),links=new Map(),
  panels=new Map(points.map(row=>[row.id,row])),switches=new Map(),
  targets=new Set(work.furniture.map(f=>f.id)),missing=new Set();
 const add=(panelId,target,point)=>{
  const from=panels.get(panelId).at,dx=point[0]-from[0],dy=point[1]-from[1];
  const arc=Array.from({length:17},(_,i)=>{
   const t=i/16,b=.6*t*(1-t);
   return [from[0]+t*dx-b*dy,from[1]+t*dy+b*dx];
  });
  links.set(JSON.stringify([panelId,target]),path('CONTROL',arc,true));
 };
 const gestures={press:'单击',double:'双击',hold:'长按'},
  actions={toggle:'切换',on:'开灯',off:'关灯',open:'打开',close:'关闭',cycle:'循环'};
 for(const panel of work.furniture.filter(f=>panels.has(f.id))){
  const keys=products.panelKeys(panel);
  if(!keys.length)continue;
  const entries=keys.map(({label})=>({label,actions:[]}));
  switches.set(panel.id,{entries,peers:[]});
  for(const action of panel.panelActions||[]){
   const key=entries[action.key];
   if(!key)continue;
   if(action.action==='supply'){
    const downstream=panels.get(action.targetId);
    if(downstream){
     add(panel.id,downstream.id,downstream.at);
     key.actions.push({command:gestures[action.gesture]+' 控制 '+downstream.number+' 供电',supply:true});
    }
    continue;
   }
   const light=byId.get(action.targetId);
   const command=gestures[action.gesture]+' '+actions[action.action];
   if(light){
    add(panel.id,light.id,light.at);
    key.actions.push({command,light});
   }else if(!targets.has(action.targetId)){
    missing.add(panel.id);
    key.actions.push({command});
   }
  }
 }
 const peers=E.controlPairs(work,plan.rooms).links,order=new Map(points.map((p,i)=>[p.id,i])),
  methods={mijia:'智能双控',wired:'有线双控'};
 for(const p of points)for(const [id,kinds] of peers.get(p.id)||[]){
  const peer=panels.get(id);
  if(order.get(id)>order.get(p.id))add(p.id,id,peer.at);
  const method=[...kinds].map(k=>methods[k]).filter(Boolean).join('／')||'关联面板';
  switches.get(p.id).peers.push(method+' '+peer.number);
 }
 return {links:[...links.values()],switches,missing};
}
function data(base,plan,work){
 const settings={...D.settings(work.drawing),dimensions:'auto',openings:true},s=structure(base,plan,work,settings),
  context=walls(plan,'CONTEXT'),dark=walls(plan,'WALL');
 const furniture=work.furniture.filter(f=>!E.panel(f)),rooms=(plan.rooms||[]).filter(r=>r.at).map(r=>label('TEXT',r.at,r.name,1.8,'above'));
 const footprints=furniture.map(f=>G.footprints(f,{plan,furniture:work.furniture}));
 const hidden=cabinetContents(furniture,footprints,plan,work.furniture);
 const outlines=furniture.map((f,i)=>{
  if(hidden.has(f.id))return [];
  const pieces=isCabinet(f)?polygonSilhouette(footprints[i]):footprints[i];
  return pieces.map(poly=>closed('FURN',poly));
 });
 const furnitureOutline=outlines.flat(),layoutOutline=furniture.flatMap((f,i)=>layoutFurniture(f)?outlines[i]:[]);
 const position=at=>'；X '+mm(at[0]-s.origin[0])+' Y '+mm(at[1]-s.origin[1]);
 const datum=mark('DIM',s.origin,'datum');
 const service=(work.notes||[]).filter(n=>Object.hasOwn(serviceKinds,n.serviceKind)).map((n,index)=>{
  const at=[Number(n.x),Number(n.y)],name=serviceKinds[n.serviceKind][0]+' '+n.text,height=mm(n.serviceHeight);
  return {layer:{cold:'WATER',hot:'HOT',drain:'DRAIN'}[n.serviceKind],at,code:'W'+(index+1),symbol:n.serviceKind,
   name,measure:'H '+height,text:name+' H'+height+position(at)};
 });
 const risers=(plan.markers||[]).filter(m=>m.kind==='drain');
 const water=risers.map((m,i)=>{
  const name=m.name+' Ø'+mm(A.serviceDiameter(m));
  return {layer:'DRAIN',at:m.at,code:'R'+(i+1),symbol:'riser',name,measure:'—',text:name+position(m.at)};
 });
 const plumbing=[...service,...water];
 const byArea=rows=>rows.map(row=>({...row,area:scheduleArea(
  plan.rooms?.find(room=>room.id===row.roomId)??E.roomFor(plan.rooms,...row.at))}));
 const furnitureById=new Map(work.furniture.map(f=>[f.id,f]));
 const fixtures=lights(plan,work),points=E.points(work,plan).map(row=>{
  const f=furnitureById.get(row.id);
  return {...row,at:center(f),angle:(f.rot||0)+settings.rotation,depth:f.d,name:E.displayName(f)};
 });
 // Append integrated heater lights after the existing lighting sequence.
 const identified=fixtures.sort((a,b)=>Number(!!a.factoryController)-Number(!!b.factoryController))
  .map((f,i)=>({...f,code:'L'+(i+1)}));
 const {links,switches,missing}=control(plan,work,identified,points);
 const ceiling=(plan.ceilings?.items||[]).flatMap((item,i)=>{
  const polys=item.kind==='flat'?[{poly:item.polygon,bottom:item.height}]:
   C.profileBands(item).flatMap(band=>band.legs.map(leg=>({poly:leg.poly,bottom:band.bottom})));
  return polys.flatMap(({poly,bottom},j)=>{
   const at=poly.reduce((sum,p)=>sum.map((v,k)=>v+p[k]/poly.length),[0,0]);
   return [closed('CEILING',poly),...(j===0?[label('CEILING',at,'C'+(i+1)+' 底 '+mm(bottom),1.7,'above')]:[])];
  });
 });
 const beamGeometry=[],beamCalls=[];
 for(const [i,beam] of (plan.beams||[]).entries()){
  const v=A.beamVertical(beam,P.ceilingHeight(plan)),[x,y,X,Y]=G.bbox(beam.poly);
  beamGeometry.push(path('CEILING',[...beam.poly,beam.poly[0]],true));
  beamCalls.push({layer:'CEILING',at:middle([x,y],[X,Y]),code:'B'+(i+1),symbol:'none',
   text:(beam.name||'梁')+' · '+(v&&!v.assumed?'梁底 '+mm(v.bottom)+' / 梁顶 '+mm(v.top):'梁底与梁顶待实测')});
 }
 const openingDraft=new Map((work.architecture?.draft.openings||[]).map(o=>[o.id,o])),seenBays=new Set();
 const windows=(plan.wins||[]).flatMap((win,i)=>{
  if(win.bayId&&seenBays.has(win.bayId))return [];
  if(win.bayId)seenBays.add(win.bayId);
  const opening=openingDraft.get(win.bayId)||openingDraft.get(plan.winRefs?.[i]);
  const [x,y,X,Y]=win.rect,at=middle([x,y],[X,Y]);
  const assumed=opening?.review==='window-height'||!opening&&work.open?.w?.[i]===undefined
   ||opening&&!opening.bay&&(opening.sill===undefined||opening.head===undefined);
  return [{layer:'OPEN',at,code:'W'+(i+1),symbol:'none',
   text:(opening?.name||(win.bayId?'飘窗':'窗'))+' · 窗台 '+mm(win.sill*1000)+' / 窗顶 '+mm(win.head*1000)+(assumed?'（模型值 · 待复尺）':'')}];
 });
 const overall=dimensions(plan,settings),clearDimensions=dimensions(plan,{...settings,dimensions:'overall',openings:false});
 const origin=s.origin;
 const north=settings.northAngle===null?null:D.rotate([0,-1],settings.northAngle+settings.rotation);
 const frame=(name,geometry,guide,callouts=[],legend=[],locate=false)=>({name,geometry:locate?[...geometry,datum]:geometry,guide,callouts,legend,locate});
 const fixtureGeometry=identified.flatMap(f=>f.geometry);
 const switchPoints=points.filter(p=>p.variant.gangs);
 const switchCalls=switchPoints.map(p=>{
  const {entries,peers}=switches.get(p.id);
  const summary=entries.flatMap(({label,actions})=>actions.filter(({light,supply})=>light||supply)
   .map(({command,light,supply})=>supply?label+' '+command:`${label} ${command} ${light.code}`));
  return {layer:'POWER',at:p.at,angle:p.angle,depth:p.depth,code:p.number,symbol:'switch',text:
   [p.name,...summary,...peers,...(missing.has(p.id)?['另有失效目标']:[])].join('；')};
 });
 const switchSchedule=switchPoints.map(p=>{
  const {entries,peers}=switches.get(p.id);
  const commands=entries.flatMap(({label,actions})=>actions.length?actions.map(({command,light,supply})=>supply?label+' '+command:light?
   `${label} ${command} ${light.code} · ${light.name}${light.factoryController?'（联动待核对）':''}`:
   `${label} ${command} · 目标缺失`):[label+' · 未记录灯具']);
  return {at:p.at,code:p.number,area:scheduleArea(p.room),cells:[p.name,commands,peers.length?peers:'—']};
 });
 for(const light of identified){
  const controller=light.factoryController;
  if(!controller)continue;
  switchSchedule.push({at:light.at,code:'随设备',area:scheduleArea(E.roomFor(plan.rooms,...light.at)),
   cells:[[controller.name,'安装点待确认'],[`照明 ${light.code} · ${light.name}`,controller.otherFunctions],'—']});
 }
 const socketSymbol=p=>p.variant.group==='信息类'?'network':p.variant.label.includes('九孔')?'socket-nine':'socket';
 const notes=(work.notes||[]).filter(n=>!n.serviceKind).map(n=>({layer:'LEADER',at:[Number(n.x),Number(n.y)],symbol:'none',text:n.text}));
 const fixtureCalls=identified.map(f=>({layer:'LIGHT',at:f.at,code:f.code,symbol:'none',
  roomId:f.roomId,name:f.name+(f.pending?' · 待核对':''),measure:'H '+mm(f.height),
  text:f.name+' H'+mm(f.height)+position(f.at)+(f.pending?' 待核对':'')}));
 const legend=(layer,items)=>items.map(([shape,title])=>({layer,shape,title}));
 return {rotation:settings.rotation,north,origin,sheets:[
  frame('原始平面图',s.original,s.originalKnown?[]:['原始结构待确认，暂列当前轮廓。']),
  frame('墙体拆改图',[...s.existing,...s.removed,...s.original.filter(e=>e.layer==='DIM')],
   s.originalKnown?(s.removed.length?[]:['当前无拆改记录。']):['原始结构待确认。'],[],legend('REMOVE',[['wall-remove','拆除墙体']])),
  frame('新建墙体定位图',[...context,...s.added.map(w=>closed('ADD',w.poly)),...s.dimensioned],
   s.added.length?[]:s.originalKnown?['当前无新增墙体记录。']:['原始结构待确认。'],s.added),
  frame('平面布置图',[...dark,...furnitureOutline,...rooms,...overall],[],[...notes,...windows]),
  {...frame('家私尺寸图',[...context,...layoutOutline,...rooms,...clearDimensions],
   ['主要家具在图内编号；详见后附 PL-05 明细。'],[],[],true),
   schedule:byArea(furniture.map((f,i)=>{
    const vertical=B.furnitureVerticalBounds(f),at=center(f);
    return {layer:'FURN',at,code:'F'+(i+1),symbol:'none',pin:layoutFurniture(f)&&!hidden.has(f.id),
     name:f.name,measure:[f.w,f.d,vertical&&vertical.top-vertical.bottom].map(mm).join(' × ')};
   }))},
  {...frame('给排水点位图',[...context,...furnitureOutline,...overall],
   ['H 为接口中心距完成地面；XY 自 O 点沿源户型轴量取。',...(plumbing.length?['点位详见 PL-06 附页。']:[])],plumbing,[],true),
   schedule:byArea(plumbing)},
  frame('天花综合布置图',[...context,...ceiling,...beamGeometry,...overall],
   ['吊顶底为模型绝对标高。',...(beamGeometry.length?['梁体虚线为投影，标高以完成地面为基准。']:[]),...(ceiling.length?[]:['当前无吊顶构件记录。'])],beamCalls),
  {...frame('天花灯具定位图',[...context,...ceiling,...fixtureGeometry,...overall],
   ['H 为灯具模型绝对底标高；XY 自 O 点沿源户型轴量取。',...(fixtureCalls.length?['点位详见 PL-08 附页。']:[])],fixtureCalls,
   legend('LIGHT',[['pendant','垂灯'],['ceiling-light','吸顶灯'],['light','筒灯'],['strip','LED 灯带']]),true),
   schedule:byArea(fixtureCalls)},
  {...frame('天花灯具连线图',[...context,...furnitureOutline,...fixtureGeometry,...links,...overall,
   ...identified.map(f=>label('LIGHT',f.at,f.code,1.7,'above'))],
   ['虚线为控制关系，实际线管及电气回路现场确认。',...(switchSchedule.length?['开关控制详见 PL-09 附页。']:[]),
    ...(missing.size?['部分开关目标缺失，待复核。']:[])],
   switchCalls,legend('POWER',[['switch','开关面板'],['control','灯控关系']])),
   schedule:switchSchedule},
  {...frame('插座点位图',[...context,...layoutOutline,...rooms,...clearDimensions],
   ['图内编号对应后附 PL-10 明细。“高”表示面板底边距完成地面的高度。'],[],
   legend('POWER',[['socket','插座及信息面板']]),true),
   schedule:points.filter(p=>!p.variant.gangs).map(p=>({layer:'POWER',at:p.at,code:p.number,
    angle:p.angle,depth:p.depth,symbol:socketSymbol(p),pin:true,name:[p.name,p.variant.label].filter((v,i,a)=>a.indexOf(v)===i).join(' · '),
    area:scheduleArea(p.room),
    measure:panelHeight(p.finishedBottom)}))}

 ]};
}
const [left,top,right,bottom]=page.plot;
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const overlaps=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
function annotationBoxes(geometry){
 return geometry.filter(e=>e.value&&['DIM','TEXT'].includes(e.layer)).map(e=>{
  const [x,y]=e.at,w=e.value.length*e.size*.48+.6;
  return e.angle?[x-e.size,y-w,x+.7,y+w]:[x-w,y-e.size-.7,x+w,y+.55];
 });
}

function makeStamp(entities,{name,number,project,design,date,scale,index}){
 const divider=259.27,right=291.34,outer=rect([3.54,3.54,293.46,206.46]);
 entities.push(closed('BORDER',outer),closed('FRAME',rect([14.14,5.66,right,204.34])),
  closed('FRAME',rect([13.79,5.30,291.70,204.70])),path('FRAME',[[divider,5.66],[divider,204.34]]),
  path('FRAME',[[divider-.4,5.66],[divider-.4,204.34]]));
 const rule=y=>entities.push(path('FRAME',[[divider,y],[right,y]]));
 const stampText=(x,y,value,size=1.60,layer='FRAME',align='left')=>entities.push({...label(layer,[x,y],value,size,align),font:'song'});
 const field=(y,cn,en,value='')=>{
  stampText(261.3,y+3.5,en,1.35);
  stampText(261.3,y+6.1,cn);
  wrap(value,14).slice(0,2).forEach((part,i)=>stampText(262.2,y+10.3+i*2.75,part,2.18,'STAMP_VALUE'));
 };
 field(5.9,'设计单位','DESIGN FIRM');
 stampText(261.3,37.3,'Furnish',1.65);
 rule(38.39);
 ['尺寸均须现场复核。','按标注尺寸施工。','MEASUREMENTS MUST','BE CHECKED ON SITE.'].forEach((v,i)=>stampText(261.3,42+i*3.0,v));
 rule(73.89);field(73.89,'项目名称','PROJECT',project);
 stampText(261.3,95,wrap(design,16)[0]||'',1.6,'STAMP_VALUE');
 rule(96.32);field(96.32,'图纸名称','TITLE',name);
 rule(112.55);field(112.55,'委托业主','CLIENT');
 rule(126.27);field(126.27,'进场日期','SITE DATE');
 ['审定','审核','校对','设计','制图','比例','日期'].forEach((cn,i)=>{
  const y=138.69+i*6.37;rule(y);
  stampText(261.3,y+2.4,['APPROVED','VERIFIED','CHECKED','DESIGNER','DRAWN','SCALE','DATE'][i],1.35);
  stampText(261.3,y+5.2,cn);
  if(i===5||i===6){
   stampText(276,y+4.5,i===5?scale:date,1.65,'STAMP_VALUE');
   if(i===6)entities.at(-1).issueDate=true;
  }
 });
 rule(183.28);
 entities.push(closed('FRAME',rect([260.97,184.99,289.64,202.63])),
  closed('FRAME',rect([261.09,185.11,289.52,202.51])),
  path('FRAME',[[262.67,194.64],[287.94,194.64]]));
 stampText(262.5,187.7,'SHEET No.',1.35);stampText(262.5,190.4,'图号');
 stampText(274.5,193.1,number,2.45,'STAMP_VALUE');
 stampText(262.5,197.3,'PROJECT No.',1.35);stampText(262.5,200,'项目编号');
 // The reference has an index strip along the binding edge.
 const strip=7.3,edge=13.79;
 entities.push(closed('FRAME',rect([strip,5.3,edge,63.9])),path('FRAME',[[10.55,5.3],[10.55,63.9]]),
  ...[15.2,29.2,44.2,59].map(y=>path('FRAME',[[strip,y],[edge,y]])),
  closed('FRAME',rect([strip,110.4,edge,204.7])),
  ...[143.8,174.7].map(y=>path('FRAME',[[strip,y],[edge,y]])));
 ['公装','商业','豪宅'].forEach((v,i)=>stampText(8.2,136.1+i*29.2,v,1.4));
 const x=219,y=193;
 entities.push(mark('TITLE',[x,y],'sheet-number'),{...label('TITLE',[x,y],index+1,2.3,'center'),font:'song'},
  {...label('TITLE',[x+3.35,y-1.15],name,2.95),font:'song'},
  path('TITLE',[[x+2.1,y],[249.2,y]]),path('TITLE',[[x+2.1,y+.75],[249.2,y+.75]]),
  {...label('TITLE',[233,y+3.55],'SCALE '+scale,1.75),font:'song'});
}
function wrap(value,width){
 const parts=[];let line='',used=0;
 for(const char of String(value??'')){
  const size=/[\u2e80-\uffff]/.test(char)?1:.58;
  if(used+size>width){parts.push(line);line='';used=0;}
  line+=char;used+=size;
 }
 if(line)parts.push(line);
 return parts;
}
// PL-10 "五孔": red semicircle against the wall, two short splayed tips,
// a tangent bar and a perpendicular stem. Local +Y faces into the room.
function panelSign(at,angle,radius,back=0){
 const p=(x,y)=>add(at,D.rotate([radius*x,radius*y-back],angle));
 const arc=Array.from({length:21},(_,i)=>{
  const t=i*Math.PI/20;
  return p(-Math.cos(t),1-Math.sin(t));
 });
 return [
  {...closed('PANEL_FILL',arc),filled:true},
  closed('PANEL_EDGE',arc),
  path('PANEL_EDGE',[p(-1,1.28),p(-.9,1)]),
  path('PANEL_EDGE',[p(.9,1),p(1,1.28)]),
  path('PANEL_EDGE',[p(-.88,0),p(.9,0)]),
  path('PANEL_EDGE',[p(0,0),p(0,-.81)])
 ];
}
function panelSigns(rows,scale){
 // Keep the entire symbol within an 86 mm span, including the splayed tips.
 // Its tangent at the wall is on the centreline used for the lateral dimension.
 return rows.flatMap(({at,angle,depth})=>panelSign(at,angle,43/scale,depth/(2*scale)));
}
function symbol(kind,[x,y]){
 const p=(dx,dy)=>[x+dx,y+dy],r=1.05,at=[x,y],line=(a,b)=>({points:[p(...a),p(...b)]});
 const circle=(radius=r,dx=0,dy=0)=>closed('',Array.from({length:24},(_,i)=>p(dx+radius*Math.cos(i*Math.PI/12),dy+radius*Math.sin(i*Math.PI/12))));
 const square=(a,b)=>closed('',rect([x-a,y-b,x+a,y+b]));
 const plus=[line([-r,0],[r,0]),line([0,-r],[0,r])];
 switch(kind){
 case 'none':return [];
 case 'datum':return [circle(.65),...plus];
 case 'tick':return [line([-.63,.63],[.63,-.63])];
 case 'sheet-number':return [circle(2)];
 case 'light':return [circle(),...plus];
 case 'pendant':return [circle(1.45),circle(.5)];
 case 'ceiling-light':return [square(1.3,1.3),circle(.58)];
 case 'strip':return [line([-2,-.34],[2,-.34]),line([-2,.34],[2,.34])];
 case 'control':return [{...line([-2.2,0],[2.2,0]),dashed:true}];
 case 'wall-remove':return [square(2.4,.9),line([-2.4,-.9],[2.4,.9]),line([-2.4,.9],[2.4,-.9])];
 case 'switch':case 'socket':return panelSign([x,y],0,1.05);
 case 'hot':return [circle(),circle(.38)];
 case 'cold':return [circle(),line([0,-.76],[0,.76])];
 case 'riser':return [circle(),square(.59,.59)];
 case 'drain':return [circle(),...plus];
 default:return [circle(),{points:[at,p(0,r)]}];
 }
}
function drawLegend(items){
 if(!items.length)return [];
 const x=17,right=57,h=4,y=198-(items.length+1)*h;
 const entities=[closed('TITLE',rect([x,y,right,198])),path('TITLE',[[x+10,y],[x+10,198]]),
  {...label('TITLE',[x+5,y+2.2],'图例',1.65,'center'),font:'song'},{...label('TITLE',[x+13,y+2.75],'名称',1.65),font:'song'}];
 for(const [i,item] of items.entries()){
  const top=y+(i+1)*h;
  entities.push(path('TITLE',[[x,top],[right,top]]),mark(item.layer,[x+5,top+2],item.shape),
   {...label('TITLE',[x+13,top+2.75],item.title,1.65),font:'song'});
 }
 return entities;
}
function placeCallouts(calls,project,geometry,preferSides){
 const occupied=annotationBoxes(geometry),out=[],size=1.68,pitch=2.35;
 const bounds=[left+1,top+1,right-1,bottom-1];
 for(const c of calls){
  const at=project(c.at),lines=wrap((c.code?c.code+'  ':'')+c.text,26);
  const w=Math.max(...lines.map(part=>[...part].reduce((n,ch)=>n+(/[⺀-￿]/.test(ch)?1:.58),0)))*size;
  const h=lines.length*pitch+1.25;
  const ranges=[5,8,13,19,26,38,54,76,100,130],side=at[0]<(left+right)/2?-1:1;
  const local=ranges.flatMap(r=>[0,-.42,.42,-.86,.86].flatMap(y=>[side,-side].map(x=>
   [at[0]+x*r-(x===-1?w:0),at[1]+y*r-h/2])));
  const sideColumns=[];
  for(let y=bounds[1];y+h<bounds[3];y+=pitch)sideColumns.push([bounds[0]+1,y],[bounds[2]-w-1,y]);
  const distance=p=>Math.abs(at[1]-(p[1]+h/2))+Math.abs(at[0]-(p[0]+w/2))*.15;
  sideColumns.sort((a,b)=>distance(a)-distance(b));
  const options=preferSides?sideColumns.concat(local):local.concat(sideColumns);
  const box=([x,y])=>[x-1,y,x+w+1,y+h];
  const placed=options.find(p=>{
   const b=box(p);
   return b[0]>=bounds[0]&&b[1]>=bounds[1]&&b[2]<=bounds[2]&&b[3]<=bounds[3]&&!occupied.some(q=>overlaps(b,q));
  });
  const q=placed||[Math.max(bounds[0],Math.min(bounds[2]-w,at[0]+3)),Math.max(bounds[1],Math.min(bounds[3]-h,at[1]))];
  occupied.push(box(q));
  const y=q[1]+h/2,attach=at[0]<q[0]+w/2?q[0]-.6:q[0]+w+.6;
  const knee=preferSides?[at[0],y]:[attach+(attach<q[0]?-2:2),y];
  const angle=Math.atan2(knee[1]-at[1],knee[0]-at[0]);
  const tip=c.symbol==='none'?at:add(at,[Math.cos(angle),Math.sin(angle)]);
  if(c.symbol!=='none'&&c.angle===undefined)out.push(mark(c.layer,at,c.symbol||'cold'));
  out.push(path('LEADER',[tip,knee,[attach,y]]));
  if(c.symbol==='none')out.push(path('LEADER',[add(tip,[1.4*Math.cos(angle-.38),1.4*Math.sin(angle-.38)]),tip,
   add(tip,[1.4*Math.cos(angle+.38),1.4*Math.sin(angle+.38)])]));
  lines.forEach((line,i)=>out.push({...label('LEADER',[q[0],q[1]+size+.45+i*pitch],line,size),font:'song',halo:true}));
 }
 return out;
}
function placePins(rows,project,geometry){
 const locations=rows.filter(row=>row.pin).map(row=>({row,at:project(row.at)})).sort((a,b)=>a.at[1]-b.at[1]||a.at[0]-b.at[0]);
 const occupied=annotationBoxes(geometry);
 for(const {row,at:[x,y]} of locations)if(row.symbol!=='none')occupied.push([x-1.25,y-1.25,x+1.25,y+1.25]);
 const offsets=[0,60,120,180,240,300].map(angle=>D.rotate([1,0],angle));
 const out=[],placed=new Set();
 for(const {row,at} of locations){
  const furniture=row.symbol==='none',size=1.8,w=row.code.length*size*.35+.65,h=1.32;
  if(!furniture&&row.angle===undefined)out.push(mark(row.layer,at,row.symbol));
  const candidates=[...(furniture?[at]:[]),...[4,6,8,10].flatMap(distance=>offsets.map(p=>add(at,p.map(v=>v*distance))))];
  const q=candidates.find(([x,y])=>{
   const box=[x-w,y-h,x+w,y+h];
   return box[0]>left&&box[1]>top&&box[2]<right&&box[3]<bottom&&!occupied.some(b=>overlaps(box,b));
  });
  if(!q)continue;
  const [x,y]=q,dx=x-at[0],dy=y-at[1],length=Math.hypot(dx,dy);
  occupied.push([x-w,y-h,x+w,y+h]);
  if(length){
   const pad=Math.min(w/(Math.abs(dx)/length||Infinity),h/(Math.abs(dy)/length||Infinity));
   const edge=Number.isFinite(pad)&&pad<length?add(q,[-dx*pad/length,-dy*pad/length]):q;
   out.push(path(row.layer,[at,edge]));
  }
  out.push({...label(row.layer,q,row.code,size,'center'),font:'hei',halo:true});
  placed.add(row.code);
 }
 return {out,placed};
}
function scheduleSheets(sheetNumber,rows,placed,metadata,index,rooms){
 const tableTop=30,usableBottom=181,font=2.06,line=3.1;
 const {name,measureHeader,limits=[20,43,166,206,251],widths=[9,55,17,19],
  headers=['编号','对象及备注',measureHeader,'定位 XY'],
  guide='标注单位 mm；XY 自 O 点沿户型原始轴量取。○ 表示主图内有编号。'}=detailLayouts[sheetNumber];
 const pages=[],groups=new Map();
 let entity,y,innerTop;
 const start=()=>{
  const number=sheetNumber+'-'+String(pages.length+1).padStart(2,'0');
  entity=[];
  makeStamp(entity,{...metadata,name,number,scale:'—',index});
  entity.push(label('TITLE',[20,14],sheetNumber+' · '+name,3.3),
   label('TEXT',[20,20],guide,2.25));
  headers.forEach((name,i)=>entity.push(label('TITLE',[limits[i]+2,28],name,2.25)));
  entity.push(path('TITLE',[[limits[0],24],[limits.at(-1),24]]),path('TITLE',[[limits[0],30],[limits.at(-1),30]]));
  y=tableTop;innerTop=24;
  pages.push({number,name,entities:entity});
 };
 const innerBorders=()=>limits.slice(1,-1).forEach(x=>entity.push(path('TITLE',[[x,innerTop],[x,y]])));
 const rowBorder=()=>entity.push(path('TITLE',[[limits[0],y],[limits.at(-1),y]]));
 const finish=()=>{
  innerBorders();
  for(const x of [limits[0],limits.at(-1)])entity.push(path('TITLE',[[x,24],[x,y]]));
 };
 const nextPage=()=>{if(entity)finish();start();};
 const fits=height=>y+height<=usableBottom+1e-9;
 const areaHeading=(area,continued)=>wrap('区域 · '+area.name+(continued?'（续）':''),94);
 const headingHeight=heading=>heading.length*line+2.1;
 const drawHeading=heading=>{
  innerBorders();
  heading.forEach((text,i)=>entity.push({...label('TITLE',[limits[0]+2,y+3.6+i*line],text,2.25),font:'hei'}));
  y+=headingHeight(heading);innerTop=y;
  rowBorder();
 };
 for(const row of rows){
  if(!groups.has(row.area.id))groups.set(row.area.id,{area:row.area,rows:[],height:0});
  const fields=[row.code+(placed.has(row.code)?' ○':''),...(row.cells??[row.name,row.measure,row.xy])]
   .map((cell,i)=>[cell].flat().flatMap(value=>String(value??'').split('\n').flatMap(text=>wrap(text,widths[i]))));
  const lines=Math.max(...fields.map(items=>items.length),1),height=lines*line+1;
  const group=groups.get(row.area.id);
  group.rows.push({fields,lines,height});
  group.height+=height;
 }
 for(const id of [...rooms.map(room=>room.id),null]){
  const group=groups.get(id);
  if(!group)continue;
  const heading=areaHeading(group.area,false);
  if(!entity||!fits(group.height+headingHeight(heading)))nextPage();
  drawHeading(heading);
  const continueArea=()=>{
   nextPage();
   drawHeading(areaHeading(group.area,true));
  };
  group.rows.forEach(({fields,lines,height},rowIndex)=>{
   if(rowIndex>0&&!fits(height)){
    continueArea();
   }
   // A single switch can have more commands than one page can hold.
   for(let offset=0;offset<lines;){
    const count=Math.min(lines-offset,Math.max(1,Math.floor((usableBottom-y-1+1e-9)/line)));
    fields.forEach((items,i)=>{
     const visible=i===0&&offset?items:items.slice(offset,offset+count);
     visible.forEach((text,j)=>entity.push({...label('TEXT',[limits[i]+2,y+2.9+j*line],text,font),font:'song'}));
    });
    y+=count*line+1;
    rowBorder();
    offset+=count;
    if(offset<lines)continueArea();
   }
  });
 }
 if(entity)finish();
 return pages;
}
function drawingSet({base,plan,work,project=base.name,design='当前布置',date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date())}){
 const source=data(base,plan,work),rotate=p=>D.rotate(p,source.rotation);
 const hull=source.sheets.flatMap(s=>[...s.geometry.flatMap(e=>e.points||[e.at]),...s.callouts.map(c=>c.at)]).map(rotate);
 const low=[Infinity,Infinity],high=[-Infinity,-Infinity];
 for(const p of hull)for(let i=0;i<2;i++){low[i]=Math.min(low[i],p[i]);high[i]=Math.max(high[i],p[i]);}
 const required=Math.max((high[0]-low[0])/(right-left-50),(high[1]-low[1])/(bottom-top-16));
 const ratio=[100,125,150,200,250,300,400,500].find(n=>n>=required)??Math.ceil(required/100)*100;
 const mid=middle(low,high),plotCenter=middle([left,top],[right,bottom]);
 const projectPoint=p=>rotate(p).map((v,i)=>plotCenter[i]+(v-mid[i])/ratio);
 const metadata={project,design,date};
 const details=[];
 const sheets=source.sheets.map((s,i)=>{
  const {name}=s,number='PL-'+String(i+1).padStart(2,'0'),entities=[];
  makeStamp(entities,{...metadata,name,number,scale:'1:'+ratio,index:i});
  for(const {dimension,...e} of s.geometry){
   if(e.points){entities.push({...e,points:e.points.map(projectPoint)});continue;}
   const at=projectPoint(e.at);
   if(dimension){
    const a=projectPoint(dimension.a),b=projectPoint(dimension.b);
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;
    e.angle=(angle+270)%180-90;
    if(Math.abs(Math.abs(e.angle)-90)<.001)e.angle=-90;
    e.font='hei';
   }
   entities.push({...e,at});
  }
  entities.push(...placeCallouts(s.callouts,projectPoint,entities,[5,8].includes(i)));
  if(s.schedule?.length){
   const rows=s.schedule.map(row=>({...row,xy:'X '+mm(row.at[0]-source.origin[0])+' Y '+mm(row.at[1]-source.origin[1])}));
   const pins=placePins(rows,projectPoint,entities);
   entities.push(...pins.out);
   for(const call of s.callouts)if(call.code)pins.placed.add(call.code);
   details.push(...scheduleSheets(number,rows,pins.placed,metadata,i,plan.rooms||[]));
  }
  if(i===8||i===9){
   const panels=(i===8?s.callouts:s.schedule).map(row=>({...row,at:projectPoint(row.at)}));
   entities.push(...panelSigns(panels,ratio));
  }
  entities.push(...drawLegend(s.legend));
  if(s.locate)entities.push(label('DIM',add(projectPoint(source.origin),[1.4,-1]),'O',1.65));
  const guide=wrap(s.guide.join(' '),84);
  guide.forEach((v,j)=>entities.push({...label('TITLE',[17,201+j*2.1],v,1.5),font:'song'}));
  if(source.north){
   const tail=[243,19],tip=add(tail,source.north.map(v=>v*6));
   entities.push(path('DIM',[tail,tip]),label('TEXT',add(tip,[0,-1.2]),'N',1.9,'above'));
  }
  return {...s,number,entities};
 });
 return {title:project+' · 施工交底图册',ratio,sheets:[...sheets,...details].map(s=>{
  const entities=s.entities.flatMap(e=>e.shape?symbol(e.shape,e.at).map(p=>({...p,layer:p.layer||e.layer})):e);
  const contentKey=Presentation.fingerprint([ratio,s.number,s.name,entities.filter(e=>!e.issueDate)]);
  return {...s,entities,contentKey};
 })};
}
// Electrical plates use the same model coordinates as the interactive lighting
// view. Layout in paper mm only after rotating the complete model.
function groupedLights(names){
 const groups=new Map(),result=[];
 for(const name of names){
  const match=name.match(/^(.*筒灯)\s*(\d+)$/);
  if(!match){result.push(name);continue;}
  if(!groups.has(match[1]))groups.set(match[1],[]);
  groups.get(match[1]).push(Number(match[2]));
 }
 for(const [base,values] of groups){
  const nums=values.sort((a,b)=>a-b),ranges=[];
  for(let i=0;i<nums.length;i++){
   const first=nums[i];
   while(nums[i+1]===nums[i]+1)i++;
   ranges.push(first===nums[i]?first:first+'～'+nums[i]);
  }
  result.push(base+' '+ranges.join('、'));
 }
 return result.join('、');
}
function switchLines(f,targets,peers,locations,furniture){
 const lines=[],keys=products.panelKeys(f);
 const gestures={press:'',double:'双击',hold:'长按'},verbs={toggle:'',on:'开启',off:'关闭'};
 // Pair individual buttons by stable light ID. Supply type does not determine wiring.
 const shared=new Map(),methods={wired:'有线双控',mijia:'智能双控'};
 for(const [id,kinds] of peers||[]){
  const peer=furniture.get(id),number=locations.get(id)?.number;
  if(!peer||!number)continue;
  const mode=[...kinds].map(k=>methods[k]).filter(Boolean).join('／')||'共控';
  const buttons=products.panelKeys(peer);
  for(const a of peer.panelActions||[]){
   const button=buttons.find(b=>b.key===a.key&&b.gestures.includes(a.gesture));
   if(!button||!targets.has(a.targetId))continue;
   if(!shared.has(a.targetId))shared.set(a.targetId,new Set());
   shared.get(a.targetId).add('与 '+number+' '+button.label+(gestures[a.gesture]||'')+' '+mode);
  }
 }
 for(const key of keys){
  const commands=new Map();
  for(const a of f.panelActions||[]){
   if(a.key!==key.key||!key.gestures.includes(a.gesture))continue;
   if(a.action==='supply'){
    lines.push(key.label+(gestures[a.gesture]||'')+' 控制 '+(locations.get(a.targetId)?.number||'待核对')+' 供电');
    continue;
   }
   const target=targets.get(a.targetId);
   if(!target)continue;
   const command=key.label+' '+(gestures[a.gesture]??a.gesture)+(verbs[a.action]??a.action);
   const related=[...(shared.get(a.targetId)||[])],group=JSON.stringify([command,related]);
   if(!commands.has(group))commands.set(group,{command,related,lights:[]});
   commands.get(group).lights.push(target);
  }
  for(const {command,lights,related} of commands.values())lines.push(command+groupedLights(lights),...related);
 }
 if(!lines.length)lines.push(keys.length?'未记录灯控关联':products.panelSpec(f).group);
 return lines;
}
function panelPurpose(p){
 const name=E.pointName(p.name),parts=name.split(/\s*·\s*/);
 // Keep explicit non-socket instructions even if the model is a placeholder.
 const purpose=parts.slice(1).join(' · ')||name||p.variant.label;
 if(/仅留(一个)?线头/.test(name))return /不装插座/.test(name)?'仅留线头，不装插座':'仅留线头';
 if(/不装插座/.test(name))return purpose;
 const [main,detail]=purpose.split(/[，；（]/);
 return main.length<=4&&detail?main+'，'+detail:main||purpose;
}
function crosses(a,b,c,d){
 const side=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 return side(a,b,c)*side(a,b,d)<-1e-7&&side(c,d,a)*side(c,d,b)<-1e-7;
}
// Balance the two registers by location. Keep each key list on one page.
function switchIndex(rows){
 const pages=[],queue=rows.slice().sort((a,b)=>a.at[0]-b.at[0]);
 while(queue.length){
  const page=[];
  for(const x of [19,214]){
   let used=0;
   const side=[];
   while(queue.length&&side.length<8&&used+queue[0].height<=150&&
    (x===214||side.length<Math.ceil((queue.length+side.length)/2))){
    const row=queue.shift();
    side.push(row);used+=row.height;
   }
   const gap=(150-used)/Math.max(7,side.length);
   let top=24;
   for(const row of side.sort((a,b)=>a.at[1]-b.at[1])){
    page.push({...row,x,top});top+=row.height+gap;
   }
  }
  if(!page.length)throw Error('开关说明过长，请精简 '+queue[0].code);
  pages.push(page);
 }
 return pages.length?pages:[[]];
}
// Adjacent axes on one face share a baseline. Coaxial stacked plates
// share a single tick. Never infer the interval from the product width.
function dimensionRuns(rows,lighting){
 const runs=[];
 for(const row of rows.slice().sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity))){
  if(!row.datum||row.distance<.05)continue;
  const run=!lighting&&runs.find(items=>{
   const last=items.at(-1),pitch=row.distance-last.distance;
   return row.group===last.group&&(pitch<1e-5||
    items.length===1||Math.abs(items[1].distance-items[0].distance-pitch)<1e-5);
  });
  if(!run)runs.push([row]);
  else if(row.distance-run.at(-1).distance>1e-5)run.push(row);
 }
 return lighting?runs:runs.sort((a,b)=>b.length-a.length);
}
// A short dimension may be only 1 mm on paper. Keep both witness lines at
// their measured positions and move the number outside the ticks instead.
function panelAnnotations(rows,backdrop,{controls=[],lamps=[],entities,text,lighting=false}={}){
 let scoreTotal=0;
 const layer=lighting?'SWITCH_DIM':'OUTLET_MEASURE';
 const left=lighting?58:18,right=lighting?213:255,bottom=lighting?177:181;
 const labels=lighting?[]:rows.map(r=>r.box);
 const leaders=lighting?[]:rows.flatMap(p=>p.knee?[[p.at,p.knee],[p.knee,p.end]]:[[p.at,p.end]]);
 const boxes=annotationBoxes(backdrop);
 const boxAt=([x,y],w,h)=>[x-w,y-h,x+w,y+h];
 rows.forEach(r=>boxes.push(boxAt(r.at,1,1)));
 lamps.forEach(p=>boxes.push(boxAt(p,1.8,1.8)));
 const segments=items=>items.flatMap(e=>{
  if(!e.points)return [];
  const pts=e.closed?[...e.points,e.points[0]]:e.points;
  return pts.slice(1).map((b,i)=>[pts[i],b]);
 });
 const walls=segments(backdrop),routes=segments(controls),placed=[];
 const hits=(lines,box)=>lines.some(([a,b])=>segmentHits(a,b,box));
 const penalty=box=>{
  if(box[0]<left||box[2]>right||box[1]<21||box[3]>bottom)return Infinity;
  if(labels.some(b=>overlaps(b,box))||hits(leaders,box)||(!lighting&&hits(walls,box)))return Infinity;
  if(boxes.some(b=>overlaps(b,box)))return Infinity;
  return (hits(walls,box)?16:0)+(hits(routes,box)?45:0)+(hits(placed,box)?(lighting?80:7000):0);
 };
 const crossings=(a,b)=>routes.some(([p,q])=>crosses(a,b,p,q))?12:0;
 const dimensionBoxes=[],spans=[];
 // Project parallel walls onto a dimension or witness. A witness may
 // start beyond a return wall, but the measured span must stay intact.
 function wallRun(a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
  if(len<1e-6)return 0;
  const along=p=>((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len;
  const across=p=>((p[1]-a[1])*dx-(p[0]-a[0])*dy)/len;
  let end=0;
  for(const [p,q] of walls){
   const gap=across(p);
   if(Math.abs(gap)>(lighting?1:.45)||Math.abs(across(q)-gap)>1e-5)continue;
   const u=along(p),v=along(q);
   if(Math.min(u,v)<len+1e-5)end=Math.max(end,Math.max(u,v));
  }
  return end;
 }
 for(const run of dimensionRuns(rows,lighting)){
  const {at,datum,foot,distance}=run.at(-1);
  const dx=foot[0]-datum[0],dy=foot[1]-datum[1],length=Math.hypot(dx,dy);
  const axis=[dx/length,dy/length],normal=[-axis[1],axis[0]];
  const point=(t,d)=>datum.map((v,i)=>v+t*axis[i]+d*normal[i]);
  const ticks=run.map(r=>r===run.at(-1)?length:length*r.distance/distance);
  const value=mm(run[0].distance)+(run.length>1?'+'+(run.length>2?(run.length-1)+'×':'')+mm(run[1].distance-run[0].distance):'');
  const w=lighting?value.length*.62+.35:value.length*.5+.25;
  let best;
  for(const sign of [-1,1])for(const gap of lighting?[4.5,6.5,9,12,15,19,23]:[2,2.6,3.2,3.8,4.5,5.2,6,7,8,9,10,11,12,13,15,18,21,24,2.3,2.9,3.5,4.1,5.6,6.5,7.5,8.5,9.5,14,16]){
   const d=sign*gap,a=point(0,d),b=point(length,d);
   if([a,b].some(([x,y])=>x<left||x>right||y<21||y>bottom))continue;
   if(wallRun(a,b)>1e-5)continue;
   let cut=0;
   const witness=(origin,t)=>{
    const tick=point(t,d),run=wallRun(origin,point(t,d+sign*.75));
    const skip=run+.85;
    if(skip+1>Math.hypot(tick[0]-origin[0],tick[1]-origin[1]))return null;
    cut+=run;
    return [add(origin,normal.map(v=>v*sign*skip)),point(t,d+sign*.75)];
   };
   const parts=[witness(datum,0),witness(at,length),[a,b]];
   for(let i=0;i<run.length-1;i++)parts.push(witness(run[i].at,ticks[i]));
   if(parts.includes(null))continue;
   for(const t of [0,...ticks])parts.push([point(t-.55,d+.55),point(t+.55,d-.55)]);
   if(labels.some(box=>hits(parts,box)))continue;
   const close=parts.some(([p,q])=>leaders.some(([u,v])=>{
    const dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy);
    const dot=r=>((r[0]-p[0])*dx+(r[1]-p[1])*dy)/len;
    const off=r=>((r[1]-p[1])*dx-(r[0]-p[0])*dy)/len;
    return Math.abs(off(u)-off(v))<.6&&Math.min(Math.abs(off(u)),Math.abs(off(v)))<.5&&
     Math.min(len,Math.max(dot(u),dot(v)))-Math.max(0,Math.min(dot(u),dot(v)))>.4;
   }));
   if(close)continue;
   const cuts=parts.reduce((n,[p,q])=>n+leaders.filter(([u,v])=>crosses(p,q,u,v)).length,0);
   const crowded=spans.some(([p,q])=>segmentHits(p,q,[
    Math.min(a[0],b[0])-3.5,Math.min(a[1],b[1])-3.5,Math.max(a[0],b[0])+3.5,Math.max(a[1],b[1])+3.5]));
   const throughWall=walls.some(([p,q])=>crosses(a,b,p,q));
   const stacked=!lighting&&spans.some(([p,q])=>
    Math.abs((p[0]-a[0])*normal[0]+(p[1]-a[1])*normal[1])<.8&&segmentHits(p,q,[
     Math.min(a[0],b[0])-.8,Math.min(a[1],b[1])-.8,Math.max(a[0],b[0])+.8,Math.max(a[1],b[1])+.8]));
   const cost=(stacked?3000:0)+cuts*100+gap+cut*.65+(throughWall?24:0)+(walls.some(([p,q])=>crosses(at,b,p,q))?4:0)+
    (crowded?180:0)+parts.slice(0,lighting?3:parts.length).reduce((n,[p,q])=>n+crossings(p,q)+
    (lamps.some(l=>segmentHits(p,q,boxAt(l,1.6,1.6)))?35:0)+
    (dimensionBoxes.some(box=>segmentHits(p,q,box))?(lighting?60:7000):0)+
    (placed.some(([u,v])=>crosses(p,q,u,v))?5:0),0);
   if(best&&cost>=best.score)continue;
   const positions=[length/2,-w-1,length+w+1];
   if(!lighting)positions.push(length*.25,length*.75,length*.1,length*.9,-w-3,length+w+3,0,length);
   for(const extra of lighting?[0]:[0,1,2,3.5,5])for(const t of positions)for(const side of [1,-1]){
    const base=1.95+Math.abs(normal[0])*(w-.9);
    const pos=point(t,d+sign*side*(base+extra)),box=boxAt(pos,w,lighting?1.4:1.1);
    if(hits(parts,box))continue;
    const score=cost+penalty(box)+(t===length/2?0:6)+(side<0?2:0)+extra*4;
    if(Number.isFinite(score)&&(!best||score<best.score))best={parts,score,pos,box};
   }
  }
  if(!best){scoreTotal+=run.length*1e5;continue;}
  scoreTotal+=best.score;
  spans.push(best.parts[2]);
  if(entities){
   for(const pair of best.parts)entities.push(path(layer,pair));
   text(best.pos,value,lighting?1.68:1.5,layer,'center');
  }
  boxes.push(best.box);dimensionBoxes.push(best.box);placed.push(...best.parts);
 }
 if(!lighting){
  return {score:scoreTotal,placed};
 }
 for(const row of rows){
  const {at,code}=row,w=code.length*.78+.6;
  let best;
  for(let r=6;r<=32;r+=1.5)for(let i=0;i<24;i++){
   const angle=Math.PI*i/12,c=Math.cos(angle),s=Math.sin(angle);
   const pos=add(at,[r*c,r*s]),box=boxAt(pos,w,1.85);
   const stop=r-Math.min(w/Math.abs(c),1.85/Math.abs(s));
   const end=add(at,[stop*c,stop*s]);
   const cost=penalty(box)+r+crossings(at,end)+(placed.some(([a,b])=>crosses(at,end,a,b))?10:0)+
    (boxes.some(b=>!overlaps(b,boxAt(at,.1,.1))&&segmentHits(at,end,b))?50:0);
   if(Number.isFinite(cost)&&(!best||cost<best.cost))best={pos,box,end,cost};
  }
  if(!best)throw Error('开关编号无可用位置 '+code);
  row.box=best.box;boxes.push(best.box);placed.push([at,best.end]);
  entities.push(path('PANEL_LEADER',[at,best.end]));
  text(best.pos,code,2.2,'TITLE','center');
 }
 return {dimensionBoxes};
}
// Rough-in can precede masonry. Start with the effective (post-demolition)
// segments and remove additions BEFORE tracing corners and collinear runs.
function roughInWalls(plan,work,original){
 const {draft,baseline=original}=work.architecture||{};
 if(!draft||!baseline||!plan.wallRefs)return {retained:plan,added:[]};
 const ids=new Set(P.changes(baseline,draft).added.map(w=>w.id));
 if(!ids.size)return {retained:plan,added:[]};
 const kept=[],added=[];
 plan.walls.forEach((wall,i)=>(ids.has(plan.wallRefs[i])?added:kept).push(wall));
 const newWindows=new Set(draft.openings.filter(o=>ids.has(o.wall)).map(o=>o.id));
 const wins=plan.wins.filter((_,i)=>!newWindows.has(plan.winRefs[i]));
 return {retained:{...plan,walls:kept,wins},added};
}
// A short return can be smaller than one CAD dash cycle. Keep the
// continuous obstacle for layout, then draw explicit gaps in every edge.
function futureWallLines(e){
 return e.points.flatMap((a,i)=>{
  const b=e.points[(i+1)%e.points.length],n=Math.max(2,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.5));
  const point=t=>a.map((v,j)=>v+(b[j]-v)*t/(n-.4));
  return Array.from({length:n},(_,k)=>path(e.layer,[point(k),point(k+.6)]));
 });
}
// Project onto the visible wall outline, never onto a construction joint.
// The measurement is along the wall (not the normal gap behind the plate).
function wallReferences(plan){
 const outlines=polygonSilhouette((plan.walls||[]).map(rect));
 const faces=[];
 function collect(poly,window){
  for(let i=0;i<poly.length;i++){
   const a=poly[i],b=poly[(i+1)%poly.length];
   if(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-5)continue;
   faces.push({a,b,window});
  }
 }
 outlines.forEach(poly=>collect(poly,false));
 for(const w of plan.wins||[])collect(rect(w.rect),true);
 return faces;
}
function lateralOptions(f,faces,rotation,plan,work){
 const theta=(f.rot||0)*Math.PI/180,n=[-Math.sin(theta),Math.cos(theta)];
 const direction=vector=>{
  const [x,y]=D.rotate(vector,rotation);
  return Math.abs(x)>Math.abs(y)?(x<0?'左':'右'):(y<0?'上':'下');
 };
 let best;
 for(const face of faces){
  const {a,b,window}=face;
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
  if(Math.abs(dx*n[0]+dy*n[1])>len*1e-5)continue;
  const u=f.cx-a[0],v=f.cy-a[1],gap=u*n[0]+v*n[1]-f.d/2,t=(u*dx+v*dy)/len;
  // Allow 2 mm mounting tolerance and up to 60 mm of lining or cabinet backing.
  if(gap< -2.001||gap>60||t< -1e-5||t>len+1e-5)continue;
  const score=Math.abs(gap)+(window ? .01 : 0);
  if(best&&best.score<=score)continue;
  const option=(sign,distance)=>({datum:sign<0?a:b,foot:[a[0]+t*dx/len,a[1]+t*dy/len],distance:Math.max(0,distance),
   label:(window?'窗':'')+direction([dx*sign,dy*sign])+'端 '});
  best={score,face,options:[option(-1,t),option(1,len-t)]};
 }
 if(best)return best;
 // For a cabinet side perpendicular to the wall, measure to the wall it
 // actually abuts, not the unrelated free end of the cabinet.
 if(work.furniture.some(v=>v.cabinet||v.kitchen)){
  const mount=E.nearest(f,E.surfaces(plan,work,f),2);
  if(mount?.surface.kind==='cabinet'){
   const {a,b,length,key}=mount.surface,options=[];
   for(const end of [a,b])for(const wall of faces){
    if(wall.window)continue;
    const dx=wall.b[0]-wall.a[0],dy=wall.b[1]-wall.a[1],len=Math.hypot(dx,dy);
    if(Math.abs(dx*n[1]-dy*n[0])>len*1e-5)continue;
    const u=end[0]-wall.a[0],v=end[1]-wall.a[1],t=(u*dx+v*dy)/len;
    if(t< -2||t>len+2||Math.abs(u*dy-v*dx)>2*len)continue;
    const score=Math.abs((wall.a[0]-f.cx)*n[1]-(wall.a[1]-f.cy)*n[0]);
    if(score<=length+2){
     const datum=[wall.a[0]+t*dx/len,wall.a[1]+t*dy/len];
     const shift=(f.cx-datum[0])*n[1]-(f.cy-datum[1])*n[0];
     const foot=[datum[0]+shift*n[1],datum[1]-shift*n[0]];
     options.push({datum,foot,distance:score,label:direction([end[0]-f.cx,end[1]-f.cy])+'墙 '});
    }
   }
   if(options.length)return {face:JSON.stringify([key,a,b]),options};
  }
 }
 return null;
}
// Join rows through vertically aligned centres before splitting by elevation.
// The two outermost centres choose the datum. Stacking extra plates on one
// axis must not bias the choice or change anyone's measured distance.
function lateralReferences(items,rotation,plan,work,retained){
 const faces=wallReferences(retained),byFace=new Map(),references=new Map(),labels=new Map();
 for(const f of items){
  const ref=lateralOptions(f,faces,rotation,plan,work);
  if(!ref)continue;
  references.set(f,ref.options);
  if(!byFace.has(ref.face))byFace.set(ref.face,[]);
  byFace.get(ref.face).push(f);
 }
 for(const group of byFace.values())for(const f of group){
  if(labels.has(f.id))continue;
  const members=new Set([f]);
  // Set iteration also visits the newly reached rows of a stepped array.
  for(const item of members){
   const {row}=E.panelRow(item,group,plan);
   for(const peer of row)members.add(peer.f);
   const axis=references.get(item)[0].distance;
   for(const peer of group){
    if(Math.cos(((peer.rot||0)-(item.rot||0))*Math.PI/180)<.99999)continue;
    if(Math.abs(references.get(peer)[0].distance-axis)<1e-6)members.add(peer);
   }
  }
  const options=[...members].map(member=>references.get(member));
  const score=i=>{
   const spans=options.map(ref=>ref[i].distance);
   return Math.min(...spans)+Math.max(...spans);
  };
  let side=0;
  for(let i=1;i<options[0].length;i++)if(score(i)<score(side)-1e-6)side=i;
  for(const member of members){
   const {label,distance,datum,foot}=references.get(member)[side];
   labels.set(member.id,{offset:label+mm(distance),datum,foot,distance,group:members});
  }
 }
 return labels;
}
function segmentHits(a,b,box){
 let start=0,end=1;
 for(let i=0;i<2;i++){
  const d=b[i]-a[i];
  if(Math.abs(d)<1e-8){if(a[i]<box[i]||a[i]>box[i+2])return false;continue;}
  const t=(box[i]-a[i])/d,s=(box[i+2]-a[i])/d;
  start=Math.max(start,Math.min(t,s));end=Math.min(end,Math.max(t,s));
 }
 return start<=end;
}
// Keep the CAD dimension continuous. At unavoidable crossings break
// only the visual connection from the note to the plate.
function outletLeader(row,dimensions){
 const points=row.knee?[row.at,row.knee,row.end]:[row.at,row.end];
 const paths=[];
 let current=[points[0]];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  const cuts=[];
  for(const [p,q] of dimensions){
   if(!crosses(a,b,p,q))continue;
   const u=q[0]-p[0],v=q[1]-p[1];
   cuts.push(((p[0]-a[0])*v-(p[1]-a[1])*u)/(dx*v-dy*u));
  }
  const point=t=>[a[0]+t*dx,a[1]+t*dy];
  const half=.42/length;
  let start=0;
  for(const t of cuts.sort((x,y)=>x-y)){
   const end=Math.max(t/2,t-half);
   if(end>start){
    current.push(point(end));paths.push(current);
   }
   start=Math.min((1+t)/2,t+half);current=[point(start)];
  }
  current.push(b);
 }
 paths.push(current);
 return paths;
}
// Search free intervals on each side at increasing distances from the point.
// Reserve the complete text block and its leader before placing another one.
function outletLabels(rows,backdrop,compact=false){
 let best,score=Infinity;
 for(const space of [1,5,5.5,6,4,8,10]){
  const result=outletPages(rows,backdrop,space,compact);
  if(!result||best&&result.length>best.length)continue;
  let cost=result.length*1e8;
  for(const page of result)cost+=panelAnnotations(page,backdrop).score;
  if(cost<score){best=result;score=cost;}
  if(!rows.some(r=>r.datum)||score<1e8+80)break;
 }
 // In crowded areas adjacent plates may need labels on opposite sides.
 // Keep the shared measurement group and the same leader length limit.
 if(!compact&&best?.length>1){
  const smaller=rows.map(r=>({...r,width:17,height:3.3+r.lines.length*2.2+Math.max(0,r.lines.length-2)*.15}));
  const alternate=outletLabels(smaller,backdrop,true);
  if(alternate.length<best.length)return alternate;
 }
 return best;
}
function outletPages(rows,backdrop,space,compact){
 // Units are normalized to the common frame. Keep a leader within 31 mm
 // on A3; crowding should cause a continuation, not a remote callout.
 const limit=22;
 const segments=p=>p.knee?[[p.at,p.knee],[p.knee,p.end]]:[[p.at,p.end]];
 const hits=(p,box)=>segments(p).some(([a,b])=>segmentHits(a,b,box));
 const conflict=(a,b)=>segments(a).some(([p,q])=>segments(b).some(([r,s])=>crosses(p,q,r,s)));
 const length=p=>segments(p).reduce((n,[a,b])=>n+Math.hypot(a[0]-b[0],a[1]-b[1]),0);
 const obstacles=annotationBoxes(backdrop);
 for(const e of backdrop)if(e.points){
  for(let i=0;i<e.points.length-(e.closed?0:1);i++){
   const a=e.points[i],b=e.points[(i+1)%e.points.length];
   obstacles.push([Math.min(a[0],b[0])-.55,Math.min(a[1],b[1])-.55,Math.max(a[0],b[0])+.55,Math.max(a[1],b[1])+.55]);
  }
 }
 const groups=[];
 for(const row of rows.slice().sort((a,b)=>a.at[1]-b.at[1]||a.at[0]-b.at[0])){
  const g=!compact&&groups.find(g=>g.items.some(p=>Math.hypot(p.at[0]-row.at[0],p.at[1]-row.at[1])<2.55&&Math.abs(p.at[0]-row.at[0])<.25)&&g.height+row.height<65);
  if(g){g.items.push(row);g.height+=row.height;}
  else groups.push({items:[row],height:row.height,width:row.width,at:row.at});
 }
 const pages=[];
 let pending=groups;
 while(pending.length){
  const fixed=obstacles.concat(pending.flatMap(g=>g.items.map(({at:[x,y]})=>[x-space,y-space,x+space,y+space])));
  const place=ordered=>{
   const placed=[],rest=[],boxes=fixed.slice();
   let total=0;
   for(const group of ordered){
    const {items,width:w,height:h}=group;
    const x=items.reduce((s,p)=>s+p.at[0],0)/items.length,y=items.reduce((s,p)=>s+p.at[1],0)/items.length;
    let best;
    for(let step=0;step<limit+h/2;step++){
     if(best&&step>best.cost+h/2)break;
     for(const dy of step?[step,-step]:[0]){
      const top=y+dy-h/2,bottom=top+h;
      if(top<21||bottom>181)continue;
      const blocks=boxes.filter(b=>b[1]<bottom&&b[3]>top);
      if(items.length===1&&Math.abs(dy)>h/2+2){
       const ey=dy>0?top:bottom;
       for(const shift of [0,-4,4,-9,9,-14,14]){
        const knee=shift?[x+shift,ey-Math.sign(dy)*2]:null;
        const end=[x+shift,ey],leader={at:items[0].at,end,knee};
        const distance=length(leader),cost=distance+2+(knee?1:0);
        if(distance>limit||best&&best.cost<=cost)continue;
        for(const fraction of [.5,.1,.9,.3,.7]){
         const left=end[0]-w*fraction,box=[left,top,left+w,bottom];
         if(left<18||left+w>255||blocks.some(b=>overlaps(b,box)))continue;
         if(placed.some(p=>hits(p,box)||hits(leader,p.box)||conflict(leader,p)))continue;
         let target=end;
         if(!shift&&(Math.abs(Math.sin(items[0].angle*Math.PI/180))<.01||
          rows.some(r=>r.datum&&Math.abs(r.datum[0]-x)<.5&&Math.abs(r.datum[1]-y)<Math.abs(dy)))){
          target=null;
          for(const delta of [2,-2,1.5,-1.5]){
           const adjusted={at:items[0].at,end:[x+delta,ey]};
           if(x+delta<left+.3||x+delta>left+w-.3||length(adjusted)>limit)continue;
           if(!placed.some(p=>hits(adjusted,p.box)||conflict(adjusted,p))){target=adjusted.end;break;}
          }
          if(!target)continue;
         }
         best={stack:[{...items[0],box,end:target,knee}],box,cost};
         break;
        }
       }
      }
      for(const side of [-1,1]){
       let edge=x+side*Math.max(2.5,Math.min(9,h*.35));
       while(edge>=18&&edge<=255&&Math.abs(edge-x)<=limit){
        const left=side<0?edge-w:edge;
        if(left<18||left+w>255)break;
        const hit=blocks.find(b=>b[0]<left+w&&b[2]>left);
        if(hit){edge=(side<0?hit[0]-.1:hit[2]+.1);continue;}
        const box=[left,top,left+w,bottom];
        const cost=Math.hypot(edge-x,dy)+Math.max(0,Math.abs(dy)+h*.4-Math.abs(edge-x)*1.35)*.72;
        if(best&&best.cost<=cost)break;
        const cut=placed.find(p=>hits(p,box));
        if(cut){edge=(side<0?Math.min(cut.at[0],cut.end[0])-.4:Math.max(cut.at[0],cut.end[0])+.4);continue;}
        let cursor=top;
        const stack=items.slice().sort((a,b)=>a.at[1]-b.at[1]||-Math.sign(dy)*side*(a.at[0]-b.at[0])).map(row=>{
         const box=[left,cursor,left+w,cursor+row.height],end=[edge,cursor+1.65];
         cursor+=row.height;
         return {...row,box,end};
        });
        if(stack.some((row,i)=>length(row)>limit||placed.some(p=>hits(row,p.box)||conflict(row,p))||
         stack.slice(0,i).some(p=>conflict(row,p))))break;
        best={stack,box,cost};break;
       }
      }
     }
    }
    if(best){placed.push(...best.stack.map(p=>({...p,cost:best.cost})));boxes.push(best.box);total+=best.cost**2*items.length;}
    else rest.push(group);
   }
   return {placed,rest,score:rest.reduce((n,g)=>n+g.items.length,0)*1e8+total};
  };
  const orders=[(a,b)=>a.at[1]-b.at[1],(a,b)=>a.at[0]-b.at[0],(a,b)=>a.height-b.height,
   (a,b)=>b.height-a.height||a.at[0]-b.at[0],(a,b)=>b.height-a.height||b.at[1]-a.at[1]];
  let best;
  for(const cmp of orders){
   const ordered=pending.slice().sort(cmp);
   for(const items of [ordered,ordered.slice().reverse()]){
    const result=place(items);
    if(!best||result.score<best.score)best=result;
   }
  }
  // Reprioritize constrained points that were crowded out of an earlier pass.
  let trial=best;
  for(let k=0;k<52&&pending.length<80;k++){
   // Deterministic tie breaking keeps repeated exports identical.
   const priority=new Set(trial.rest);
   const sorted=pending.map((g,i)=>({g,rank:(priority.has(g)?100:0)+g.height*2+Math.sin(i*373+k*71+i*k)*18}));
   trial=place(sorted.sort((a,b)=>b.rank-a.rank).map(v=>v.g));
   if(trial.score<best.score)best=trial;
   if(!best.rest.length&&best.placed.every(row=>row.cost<14))break;
  }
  if(!best.placed.length){
   const split=pending[0];
   if(split.items.length===1&&space>1)return null;
   if(split.items.length===1)throw Error('电位标注无可用位置，请检查 '+split.items[0].code);
   pending.splice(0,1,...split.items.map(row=>({...row,items:[row]})));
   continue;
  }
  pages.push(best.placed);pending=best.rest;
 }
 return pages.length?pages:[[]];
}
function outletNotes(value){
 // Keep a product code together when it fits on a fresh line.
 const lines=[];
 let line='';
 for(const token of value.match(/[A-Za-z0-9_-]+|./gu)||[]){
  if(line&&panelTextSize(line+token,1.14,17.15)<1.14){
   lines.push(line.trimEnd());line='';
  }
  if(panelTextSize(token,1.14,17.15)<1.14){
   const parts=wrap(token,10);
   line=parts.pop();lines.push(...parts);
  }else line+=line?token:token.trimStart();
 }
 if(line)lines.push(line);
 return lines;
}
function panelHeight(value){
 return Number.isFinite(value)?'高'+mm(value):'高待核';
}
// Budget for CAD font substitution. CAD TEXT height measures the capitals,
// so full-width glyphs can be wider than the nominal height.
function panelTextSize(value,size,width){
 let units=0;
 for(const ch of value)units+=ch===' ' ? .4 : ch.charCodeAt(0)<128 ? .78 : 1.4;
 return Math.min(size,Math.floor(width/units*100)/100);
}
function electricalSet({base,plan,work,original=base.customDraft||(base.scale?base:null),project=base.name,design='当前布置',date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date())}){
 const settings=D.settings(work.drawing),rotate=p=>D.rotate(p,settings.rotation);
 const {retained,added}=roughInWalls(plan,work,original);
 const future=polygonSilhouette(added.map(rect)).map(poly=>({...closed('CONTEXT',poly),dashed:true}));
 const background=[...walls({...plan,walls:retained.walls},'CONTEXT'),...future,
  ...dimensions(plan,{...settings,dimensions:'overall',openings:false},true)];
 const furniture=new Map(work.furniture.map(f=>[f.id,f]));
 const panels=E.points(work,plan),map=E.lightingControls(work,plan.rooms);
 const curves=E.lightingCurves({...map,walls:plan.walls||[]});
 const lights=new Map(map.routes.flatMap(r=>r.stops.map(t=>[t.id,t])));
 const names=new Map([...lights].map(([id,t])=>{
  const name=t.label||E.displayName(t.source).split(/\s*·\s*/)[0];
  if(t.label)return [id,t.label];
  const kind=products.definition(t.source)?.heaterLight?'照明':products.kind(t.source);
  return [id,name.includes('灯')||name.includes(kind)?name:name+kind];
 }));
 const hull=background.flatMap(e=>e.points||[e.at]).concat(panels.map(p=>center(furniture.get(p.id))),
  [...lights.values()].flatMap(t=>t.stripLines?.flat()||[center(t)]),curves.flatMap(c=>c.points.map(center)));
 const lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];
 for(const point of hull.length?hull:[[0,0]])rotate(point).forEach((v,i)=>{lo[i]=Math.min(lo[i],v);hi[i]=Math.max(hi[i],v);});
 // Lay out on the common frame, then print the electrical set on A3.
 const paperScale=420/page.w;
 const need=Math.max((hi[0]-lo[0])/158,(hi[1]-lo[1])/158)/paperScale;
 const ratio=[50,75,100,125,150,200,250,300,400,500].find(n=>n>=need)??Math.ceil(need/100)*100;
 const mid=middle(lo,hi),projectPoint=p=>rotate(p).map((x,i)=>(i?101:136)+(x-mid[i])/(ratio*paperScale));
 const backdrop=background.map(({dimension,...e})=>{
  if(e.points)return {...e,points:e.points.map(projectPoint)};
  if(dimension){
   const a=projectPoint(dimension.a),b=projectPoint(dimension.b);
   e.angle=Math.abs(b[1]-a[1])>Math.abs(b[0]-a[0])?-90:0;
  }
  return {...e,at:projectPoint(e.at)};
 });
 const sheets=[],switches=[],low=[],high=[],unknown=[];
 const offsets=lateralReferences(panels.map(p=>furniture.get(p.id)),settings.rotation,plan,work,retained);
 const {links,locations}=E.controlPairs(work,plan.rooms);
 for(const p of panels){
  const f=furniture.get(p.id),v=p.variant,code=p.number,at=projectPoint(center(f));
  const h=panelHeight(p.finishedBottom);
  const {offset='横距待核',datum,foot,distance,group}=offsets.get(f.id)||{};
  const mount={angle:(f.rot||0)+settings.rotation,depth:f.d,
   datum:datum&&projectPoint(datum),foot:foot&&projectPoint(foot),distance,group};
  if(v.gangs||v.control==='smart'){
   const layer=v.control!=='smart'?'NORMAL':v.requiresWiring===false?'RADIO':'NEUTRAL';
   const supply=E.switchType(v)||'中控屏';
   const lines=switchLines(f,names,links.get(p.id),locations,furniture).flatMap(s=>wrap(s,16));
   switches.push({...mount,at,code,h,offset,supply,layer,lines,height:6.5+lines.length*2.85});
  }
  // PL-09 describes controls. Every physical panel also needs a location.
  const keys=['','单','双','三','四'][v.gangs]||v.gangs;
  const purpose=v.gangs?E.switchType(v)+keys+'开面板':panelPurpose(p);
  const controller=purpose.match(/^(.+?)\s*原厂控制器预留$/);
  const lines=controller?[...outletNotes(controller[1]),'预留原厂控制器']:outletNotes(purpose);
  if(controller&&/联动兼容性待核/.test(p.name))lines.push('需确认能否联动');
  const bucket=!Number.isFinite(p.finishedBottom)?unknown:p.finishedBottom<=500?low:high;

  // Retain the existing clearance for leaders and dimension ticks even
  // when the smaller purpose text uses fewer lines.
  const clearance=controller?lines.length:wrap(purpose,9).length;
  bucket.push({...mount,at,code,h,offset,lines,width:18,height:3.45+Math.max(clearance,lines.length)*2.35});
 }
 function plate(number,name,rows,summary,notes){
  const lighting=number==='PL-09',controls=[],lamps=[];
  if(lighting){
   curves.forEach((curve,i)=>{
    const {source,control}=map.routes[i];
    const points=curve.points.map(p=>projectPoint(center(p)));
    // The sheet has one leader per plate, even for multi-key controls.
    points[0]=projectPoint(center(source));
    controls.push(path(control==='smart'?'SMART':'NORMAL',points));
   });
   for(const t of lights.values()){
    if(t.stripLines?.length)for(const strip of t.stripLines)controls.push(path('STRIP',strip.map(projectPoint)));
    else lamps.push(projectPoint(center(t)));
   }
  }
  const columns=lighting?switchIndex(rows):outletLabels(rows,backdrop);
  columns.forEach((column,pageIndex)=>{
   const id=pageIndex?number+'-'+String(pageIndex+1).padStart(2,'0'):number,entities=[];
   const text=(at,value,size,layer='TITLE',align='left')=>entities.push({...label(layer,at,value,size,align),halo:true,font:'hei'});
   makeStamp(entities,{name,number:id,project,design,date,scale:'1:'+ratio,index:lighting?8:9});
   text([19,15],id,2.8,'POWER');text([41,15],name,3.05);
   text([83,15],summary+'    /    '+rows.length+' 处'+(columns.length>1?'    第 '+(pageIndex+1)+' / '+columns.length+' 页':''),2.3);
   entities.push(path('TITLE',[[19,19],[254,19]]),...backdrop);
   if(settings.northAngle!==null){
    const tail=[239,13],dir=D.rotate([0,-4],settings.northAngle+settings.rotation),tip=add(tail,dir);
    const wing=a=>add(tip,D.rotate([0,1.6],settings.northAngle+settings.rotation+a));
    entities.push(path('DIM',[tail,tip,wing(-25),tip,wing(25)]));text(add(tip,[3,0]),'N',2,'DIM','center');
   }
   const ring=(p,r,layer)=>entities.push(closed(layer,Array.from({length:24},(_,j)=>add(p,[r*Math.cos(j*Math.PI/12),r*Math.sin(j*Math.PI/12)]))));
   if(lighting){
    entities.push(...controls);
    for(const p of lamps){
     ring(p,1.25,'LIGHT');
     for(const sign of [-1,1])entities.push(path('LIGHT',[add(p,[-.73,sign*.73]),add(p,[.73,-sign*.73])]));
    }
   }
   const {dimensionBoxes,placed}=panelAnnotations(column,backdrop,{controls,lamps,entities,text,lighting});
   for(const row of column){
    const {code,h,lines}=row;
    // One left-aligned text run keeps height and wall reference apart
    // even when the CAD reader substitutes a different font.
    const location=h+'  '+row.offset;
    if(lighting){
     const {x,top}=row;
     entities.push(path('RULE',[[x,top-2],[x+38,top-2]]));
     text([x,top+2],code,2.3,'TITLE');
     text([x+7,top+2],row.supply,1.6,row.layer);
     text([x+17,top+2],location,panelTextSize(location,1.65,20.5),'TITLE');
     lines.forEach((v,i)=>{
      const shared=v.startsWith('与 ');
      text([x+(shared?3:0),top+5.9+2.85*i],v,panelTextSize(v,shared?1.42:1.55,shared?34:37),shared?'PANEL_LEADER':'TITLE');
     });
    }else{
     for(const points of outletLeader(row,placed))entities.push(path('PANEL_LEADER',points));
     const [left,top,right,bottom]=row.box;
     text([left+.35,top+2.17],code,panelTextSize(code,1.54,3.9),'OUTLET_ID');
     text([left+4.55,top+2.17],location,panelTextSize(location,1.28,right-left-5.05),'OUTLET_DIM');
     lines.forEach((s,j)=>text([left+.35,top+4.51+j*2.35],s,panelTextSize(s,1.14,right-left-.85),'OUTLET_NOTE'));
     entities.push(path('RULE',[[left+.5,bottom-.45],[right-.5,bottom-.45]]));
    }
   }
   if(lighting){
    const occupied=annotationBoxes(entities).concat(dimensionBoxes,column.map(row=>row.box));
    for(const lamp of lights.values()){
     const [x,y]=projectPoint(center(lamp));
     occupied.push([x-1.4,y-1.4,x+1.4,y+1.4]);
    }
    const segments=entities.flatMap(e=>e.points?e.points.slice(1).map((b,i)=>[e.points[i],b]):[]);
    for(const t of lights.values()){
     const at=projectPoint(center(t)),n=names.get(t.id),value=n.match(/筒灯\s*(\d+)$/)?.[1]||n;
     const w=value.length===1?.8:value.length+.6;
     const offsets=[3,4.5,6,8].flatMap(d=>[[0,-d],[0,d],[w+d-2,0],[2-w-d,0],[w,-d],[-w,d],[-w,-d],[w,d]]);
     for(const d of [3,4,5,6,7,8])for(const dx of [-w/2,w/2,-w-1,w+1])offsets.push([dx,d],[dx,-d]);
     const spot=offsets.map(d=>add(at,d)).find(([x,y])=>{
      const box=[x-w,y-1.45,x+w,y+1.45];
      if(x-w<62||x+w>210||y<23||y>175||occupied.some(b=>overlaps(box,b)))return false;
      const corners=rect(box);
      if(segments.some(([a,b])=>(Math.abs(a[0]-x)<w&&Math.abs(a[1]-y)<1.45)||
       corners.some((p,i)=>crosses(a,b,p,corners[(i+1)%4]))))return false;
      occupied.push(box);return true;
     });
     if(spot)text(spot,value,1.65,'LIGHT','center');
    }
    for(const [x,layer,caption] of [[19,'SMART','智能开关控制'],[55,'NORMAL','常规开关控制'],[91,'STRIP','灯带'],[117,'PANEL_LEADER','开关编号引线'],[151,'SWITCH_DIM','参照端至面板中心（mm）']]){
     entities.push(path(layer,[[x,180],[x+8,180]]));text([x+10,180.75],caption,2.1,layer);
    }
   }
   entities.push(...panelSigns(column,ratio*paperScale));
   text([19,186],'“高”表示面板底边距完成地面的高度。横距从保留墙端或转角沿安装面量至面板中心。连排从同一端量。方向按图面，单位 mm。',2.05);
   if(added.length)text([19,195.5],'墙体虚线为新增或改建段，不作放线基准。标“横距待核”处须现场确认保留墙基准后再放线。',2.05);
   notes.forEach((s,i)=>text([19,191+i*4.5],s,2.05));
   const flat=entities.flatMap(e=>e.dashed&&e.closed&&e.layer==='CONTEXT'?futureWallLines(e):e.shape?symbol(e.shape,e.at).map(p=>({...p,layer:p.layer||e.layer})):e);
   sheets.push({number:id,name,paper:'A3',entities:flat,contentKey:Presentation.fingerprint([ratio,id,flat.filter(e=>!e.issueDate)])});
  });
 }
 plate('PL-09','天花灯具连线图',switches,lights.size+' 处受控照明    /    开关及中控',['柜侧标“下墙”时量至图中下方墙面。灯名下方列出共控按键。仅写“共控”时，方案未注明接法。曲线表示控制关系，不表示线管走向。']);
 const notes=['紫色尺寸线量至面板中心。连排标首块横距＋间隔数×中心距，同轴共用刻线。窗上端指窗洞上侧边界。占位仅作定位，安装前请现场复尺。'];
 plate('PL-10A','低位开关插座点位图',low,'高 ≤ 500 mm',notes);
 plate('PL-10B','高位开关插座点位图',high,'高 > 500 mm',notes);
 if(unknown.length)plate('PL-10U','底高待核电位图',unknown,'底高未知',notes);
 return {title:project+' · 灯控与电位',ratio,sheets};
}

function reviewBySheet(sheets,items){
 const bySheet=new Map(sheets.map(s=>[s.number,[]])),general=[];
 const layoutKinds=new Set(['outside','wall','overlap','door','swingwall','swings','passage','front','model','dishwasher-opening','dishwasher-side','dishwasher-overhead','dishwasher-support','dishwasher-spec']);
 const cabinetKinds=new Set(['cabinetdoor','cabinetdrawer','drawerfront','cabinet-sweep']);
 function numbers(item){
  if(item.kind==='manual')return [...(item.name||'').matchAll(/\bPL-\d{2}[ABU]?(?:-\d{2})?\b/gi)].map(match=>match[0].toUpperCase());
  if(item.kind==='structure'&&!item.survey)return ['PL-01','PL-02','PL-03'];
  if(item.survey?.kind==='beam'||item.issue?.beamId||item.issue?.kind==='ceiling')return ['PL-07'];
  if(item.survey?.kind==='opening'||item.kind==='room')return ['PL-04'];
  if(item.issue?.markerId||item.issue?.markerIds?.length||item.issue?.kind==='pipe')return ['PL-06'];
  if(cabinetKinds.has(item.issue?.kind))return ['PL-05'];
  if(layoutKinds.has(item.issue?.kind))return ['PL-04'];
  return [];
 }
 let total=0;
 for(const item of items){
  if(item.ignored||P.deliveryReviewScope(item)!=='drawing')continue;
  total++;
  const matches=[...new Set(numbers(item).flatMap(n=>{
   if(bySheet.has(n))return [n];
   return n==='PL-10'?sheets.filter(s=>s.number.startsWith(n)).map(s=>s.number):[];
  }))];
  if(!matches.length)general.push(item);
  else for(const number of matches)bySheet.get(number).push(item);
 }
 return {bySheet,general,total};
}
function sheetChanges(sheets,previous=[]){
 const before=new Map(previous.map(s=>[s.number,s]));
 const changes=sheets.map(s=>({...s,status:!before.has(s.number)?'new':before.get(s.number).contentKey!==s.contentKey?'changed':'current'}));
 const after=new Set(sheets.map(s=>s.number));
 return [...changes,...previous.filter(s=>!after.has(s.number)).map(s=>({...s,status:'removed'}))];
}
function withDelivery(set,source){
 const sheets=set.sheets.map(({number,name,contentKey})=>({number,name,contentKey}));
 const manifest={...source,sheets,contentKey:Presentation.fingerprint([source.planId,source.caseId,sheets])};
 const code='D-'+manifest.contentKey.slice(3);
 return {...set,manifest,sheets:set.sheets.map(s=>({...s,entities:[
  ...s.entities,{...label('STAMP_VALUE',[262.5,202.1],code,1.48),font:'song'}
 ]}))};
}
// Supplement only. Keep PL-01 through PL-10 and their issue keys unchanged.
function utilitySet({plan,rows,project,design,date}){
 const B=root.FurnishSiteBook||require('./site-book-core.js'),sheets=[];
 if(!rows.length)throw Error('当前筛选没有管线');
 const bounds=G.bbox([...plan.rooms.flatMap(r=>r.poly),...rows.flatMap(r=>{const [x,y,X,Y]=G.bbox(r.path.map(p=>[p.x,p.y]));return [[x,y],[X,Y]];})]);
 const [x,y,X,Y]=bounds,ratio=Math.max(10,Math.ceil(Math.max((X-x)/142,(Y-y)/145)/5)*5);
 const projectPoint=([u,v])=>[94+(u-(X+x)/2)/ratio,101+(v-(Y+y)/2)/ratio];
 for(const r of rows){
  const name=B.kinds[r.kind][0]+' · '+(r.built?'竣工记录':'设计复核');
  const layer={power:'POWER',network:'SMART',control:'CONTROL',cold:'WATER',hot:'HOT',drain:'DRAIN'}[r.kind]||'OPEN';
  const issues=r.issues||[],note=issues.length?'待核 '+issues.length+' 项 · '+issues.join(' / '):'现场复核接口、结构、净距与施工条件';
  const lines=wrap(note,80);
  const table=r.path.map((p,i)=>[String(i+1),...['x','y','z'].map(k=>mm(p[k]))]);
  const pages=Math.max(1,Math.ceil(table.length/21),Math.ceil(lines.length/3));
  for(let j=0;j<pages;j++){
   const number='ME-'+String(sheets.length+1).padStart(2,'0'),entities=[];
   makeStamp(entities,{name,number,project,design,date,scale:'1:'+ratio,index:sheets.length});
   const text=(a,b,v,size=2.5,l='TEXT')=>entities.push(label(l,[a,b],v,size));
   text(20,15,name,3.6,'TITLE');
   text(20,21,r.name,Math.min(3,210/Math.max(1,r.name.length)),'TITLE');
   const device=id=>id?(plan.furniture?.find(f=>f.id===id)?.name||'设备待核'):'坐标点';
   const link=device(r.fromId||r.matchedSwitch)+' → '+device(r.toId);
   text(20,26,wrap(link,66)[0],2.15);
   for(const wall of plan.walls)entities.push(closed('WALL',rect(wall).map(projectPoint)));
   for(const room of plan.rooms)entities.push(closed('RULE',room.poly.map(projectPoint)));
   const points=r.path.map(p=>projectPoint([p.x,p.y]));
   if(r.length!=null){
    entities.push(path(layer,points));
    const used=[];
    points.forEach(([a,b],i)=>{
     entities.push(closed(layer,rect([a-.7,b-.7,a+.7,b+.7])));
     if(!used.some(([u,v])=>Math.abs(u-a)<7&&Math.abs(v-b)<4)){
      text(a+1,b-1,String(i+1),2.2,layer);used.push([a,b]);
     }
    });
   }else text(30,96,'端点或转弯待核，暂不绘制线路',3,'REMOVE');
   text(176,31,'绝对坐标 mm · '+(j+1)+' / '+pages,2.8,'TITLE');
   const body=r.length==null?[]:table.slice(j*21,j*21+21);
   [['点','X','Y','Z'],...body].forEach((cells,i)=>{
    const v=39+i*6;entities.push(path('RULE',[[175,v+1.5],[253,v+1.5]]));
    cells.forEach((value,k)=>text([176,185,208,231][k],v,value,2.25));
   });
   text(20,181,(r.diameter?'Ø '+r.diameter+' mm':'管径未知')+'   /   '+(r.length==null?'长度待核':(r.length/1000).toFixed(3)+' m')+'   /   同一平面位置的变高点详见右表。仅供复核。');
   lines.slice(j*3,j*3+3).forEach((str,i)=>text(20,187+i*5,str,2.25,issues.length?'REMOVE':'TEXT'));
   sheets.push({name,number,entities:entities.flatMap(e=>e.shape?symbol(e.shape,e.at).map(p=>({...p,layer:p.layer||e.layer})):e)});
  }
 }
 return {title:project+' · 水电交底附图',ratio,sheets};
}
const api={utilitySet,drawingSet,electricalSet,reviewBySheet,sheetChanges,withDelivery,page,palette};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishContractorDrawings=api;
})(typeof globalThis!=='undefined'?globalThis:this);
