/* A3 contractor sheets derived from one plan snapshot. Model geometry stays in mm. */
(function(root){
'use strict';
const D=root.FurnishDrawing||require('./drawing-core.js'),
 P=root.FurnishProject||require('./project-core.js'),
 A=root.FurnishDraft||require('./floorplan-core.js'),
 G=root.FurnishGeometry||require('./layout-geometry.js'),
 E=root.FurnishElectrical||require('./electrical-core.js'),
 C=root.FurnishCeiling||require('./ceiling-core.js'),
 B=root.FurnishDesign||require('./design-core.js'),products=B.products();
const page={w:404,h:281,plot:[10,41,327,270]};
const {serviceKinds}=B;
const palette={
 FRAME:['#233347',7],WALL:['#39485b',7,'#e2e8ee'],CONTEXT:['#8a98a6',8],OPEN:['#627487',8],
 TEXT:['#15283d',7],DIM:['#465b70',8],FURN:['#496d70',4],REMOVE:['#a7272b',1,'#fbd9d6'],
 ADD:['#21568a',5,'#dcebf8'],WATER:['#1769a2',5],HOT:['#a7272b',1],DRAIN:['#087365',4],
 CEILING:['#806125',30],LIGHT:['#8c5900',2],CONTROL:['#754490',6],
 POWER:['#21568a',5]
};
const rect=([x,y,X,Y])=>[[x,y],[X,y],[X,Y],[x,Y]];
const closed=(layer,points)=>({layer,points,closed:true});
const path=(layer,points,dashed=false)=>({layer,points,dashed});
const label=(layer,at,value,size=2.6,align='left')=>({layer,at,value:String(value),size,align});
const mark=(layer,at,shape)=>({layer,at,shape});
const middle=(a,b)=>a.map((v,i)=>(v+b[i])/2);
const mm=v=>Number.isFinite(v)?String(Math.round(v*10)/10):'待核对';
const center=f=>[f.cx,f.cy];
function walls(plan,layer){
 return [...(plan.walls||[]).map(w=>closed(layer,rect(w))),
  ...['doors','slides','wins'].flatMap(k=>(plan[k]||[]).map(o=>closed('OPEN',rect(o.rect))))];
}
function dimensions(plan,settings){
 return D.dimensions(plan,settings).flatMap(d=>[
  path('DIM',[d.a,d.b]),...d.refs.map((p,i)=>path('DIM',[p,[d.a,d.b][i]])),
  mark('DIM',d.a,'tick'),mark('DIM',d.b,'tick'),{...label('DIM',middle(d.a,d.b),mm(d.value),2.2,'above'),dimension:d}
 ]);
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
   text:'墙厚 '+mm(w.thickness)+'；中心线起点 '+points[0]+'，终点 '+points[1]};
 });
 return {
  original:originalWalls.concat(original?dimensions(original,settings):[]),existing,originalKnown:!!original,
  removed:removed.flatMap((poly,i)=>[closed('REMOVE',poly),path('REMOVE',[poly[0],poly[2]]),path('REMOVE',[poly[1],poly[3]]),label('REMOVE',middle(poly[0],poly[2]),'D'+(i+1),2.4,'above')]),
  added:additions,dimensioned:dimensions(plan,settings),
  origin
 };
}
function lights(plan,work){
 return E.panelActionTargets(work,plan.rooms).filter(t=>t.kind==='light').flatMap(target=>{
  const {id,source,cx,cy}=target,at=[cx,cy];
  if(!id.startsWith('ceiling-light:')||source.kind!=='profile'){
   const h=B.furnitureVerticalBounds(source,plan,work.furniture);
   return [{id,at,geometry:[mark('LIGHT',at,'light')],height:h?.bottom,name:source.name}];
  }
  const layout=C.lightLayout(source),section=C.lightPolygon(source.section.light);
  const polys=layout.continuous?.footprints||layout.pieces.map(({path})=>C.footprint({...source,path},section.map(p=>p[0])));
  return [{id,at:polys[0]?middle(polys[0][0],polys[0][2]):at,geometry:polys.map(poly=>closed('LIGHT',poly)),
   height:source.height-Math.max(...section.map(p=>p[1])),name:source.name,pending:layout.pending.length>0}];
 });
}
function control(plan,work,fixtures,points){
 const byId=new Map(fixtures.map(item=>[item.id,item])),links=new Map(),
  panels=new Map(points.map(row=>[row.id,row])),descriptions=new Map(),
  targets=new Set(work.furniture.map(f=>f.id)),missing=new Set();
 const add=(panelId,target,point)=>links.set(JSON.stringify([panelId,target]),path('CONTROL',[panels.get(panelId).at,point],true));
 const describe=(id,message)=>{
  if(!descriptions.has(id))descriptions.set(id,[]);
  descriptions.get(id).push(message);
 };
 const gestures={press:'单击',double:'双击',hold:'长按'},actions={toggle:'切换',on:'开灯',off:'关灯'};
 for(const panel of work.furniture.filter(f=>panels.has(f.id))){
  const keys=products.panelKeys(panel);
  for(const action of panel.panelActions||[]){
   const light=byId.get(action.targetId);
   if(light){
    add(panel.id,light.id,light.at);
    describe(panel.id,`${keys[action.key]?.label||('键 '+(action.key+1))} ${gestures[action.gesture]} ${actions[action.action]} ${light.code}`);
   }else if(!targets.has(action.targetId))missing.add(panel.id);
  }
 }
 const peers=E.controlPairs(work.furniture,plan.rooms).links,order=new Map(points.map((p,i)=>[p.id,i])),
  methods={mijia:'智能双控',wired:'有线双控',unknown:'双控方式待核对'};
 for(const p of points)for(const [id,kinds] of peers.get(p.id)||[]){
  const peer=panels.get(id);
  if(order.get(id)>order.get(p.id))add(p.id,id,peer.at);
  describe(p.id,[...kinds].map(k=>methods[k]||methods.unknown).join('／')+' '+peer.number);
 }
 return {links:[...links.values()],descriptions,missing};
}
function data(base,plan,work){
 const settings=D.settings(work.drawing),s=structure(base,plan,work,settings),
  variant={...settings,dimensions:'overall'},context=walls(plan,'CONTEXT'),dark=walls(plan,'WALL');
 const furniture=work.furniture.filter(f=>!E.panel(f)),rooms=(plan.rooms||[]).filter(r=>r.at).map(r=>label('TEXT',r.at,r.name,2.7,'above'));
 const furnitureOutline=furniture.flatMap(f=>G.footprints(f,{plan,furniture:work.furniture}).map(poly=>closed('FURN',poly)));
 const service=(work.notes||[]).filter(n=>Object.hasOwn(serviceKinds,n.serviceKind)).map((n,index)=>({
  layer:{cold:'WATER',hot:'HOT',drain:'DRAIN'}[n.serviceKind],at:[Number(n.x),Number(n.y)],
  code:'W'+(index+1),text:serviceKinds[n.serviceKind][0]+' '+n.text+' H'+mm(n.serviceHeight)
 }));
 const risers=(plan.markers||[]).filter(m=>m.kind==='drain');
 const water=[...risers.flatMap((m,i)=>[mark('DRAIN',m.at,'riser'),label('DRAIN',m.at,'R'+(i+1)+' '+m.name,2.4,'above')])];
 const furnitureById=new Map(work.furniture.map(f=>[f.id,f]));
 const fixtures=lights(plan,work),points=E.points(work,plan).map(row=>{
  const f=furnitureById.get(row.id);
  return {...row,at:center(f),name:E.displayName(f)};
 });
 const identified=fixtures.map((f,i)=>({...f,code:'L'+(i+1)}));
 const {links,descriptions,missing}=control(plan,work,identified,points);
 const ceiling=(plan.ceilings?.items||[]).flatMap((item,i)=>{
  const polys=item.kind==='flat'?[{poly:item.polygon,bottom:item.height}]:
   C.profileBands(item).flatMap(band=>band.legs.map(leg=>({poly:leg.poly,bottom:band.bottom})));
  return polys.flatMap(({poly,bottom},j)=>{
   const at=poly.reduce((sum,p)=>sum.map((v,k)=>v+p[k]/poly.length),[0,0]);
   return [closed('CEILING',poly),...(j===0?[label('CEILING',at,'C'+(i+1)+' 底 '+mm(bottom),2.4,'above')]:[])];
  });
 });
 const overall=dimensions(plan,variant);
 const origin=s.origin;
 const originMark=mark('DIM',origin,'cross');
 const north=settings.northAngle===null?null:D.rotate([0,-1],settings.northAngle+settings.rotation);
 const frame=(name,geometry,guide,callouts=[])=>({name,geometry:[...geometry,originMark],guide,callouts});
 const fixtureGeometry=identified.flatMap(f=>f.geometry);
 const switches=points.filter(p=>p.variant.gangs);
 const pointCallout=(p,detail=true)=>({layer:'POWER',at:p.at,code:p.number,
  text:detail?[p.name,p.variant.label,'H'+mm(p.finishedBottom)].filter((v,i,a)=>a.indexOf(v)===i).join(' · '):
   [p.name,...descriptions.get(p.id)||[],...(missing.has(p.id)?['另有失效目标']:[])].join('；')});
 return {rotation:settings.rotation,north,origin,sheets:[
  frame('原始平面图',[...s.original,...(s.originalKnown?[]:rooms)],s.originalKnown?['尺寸为图示原始结构。','开工前现场复尺。']:['原始结构基线待确认。','本页暂列当前轮廓。']),
  frame('墙体拆改图',[...s.existing,...s.removed],['D / 红色交叉线：拆除或改前。',s.originalKnown?(s.removed.length?'拆除范围及条件现场确认。':'当前无拆改记录。'):'原始结构基线待确认。']),
  frame('新建墙体定位图',[...context,...s.added.map(w=>closed('ADD',w.poly)),...s.dimensioned],['N / 蓝色：新增或改后墙段。',s.added.length?'标注厚度为墙体模型值。':s.originalKnown?'当前无新增墙体记录。':'原始结构基线待确认。'],s.added),
  frame('平面布置图',[...dark,...furnitureOutline,...rooms,...overall],['家具与设备按方案位置。','墙体尺寸以现场复尺为准。']),
  frame('家私尺寸图',[...context,...furnitureOutline,...overall],['家私宽×深×高，单位 mm。','型号和安装净距另行核对。'],
   furniture.map((f,i)=>{
    const vertical=B.furnitureVerticalBounds(f);
    return {layer:'FURN',at:center(f),code:'F'+(i+1),text:f.name+' '+[f.w,f.d,vertical&&vertical.top-vertical.bottom].map(mm).join('×')};
   })),
  frame('给排水点位图',[...context,...water,...overall],['W / 冷水（蓝）、热水（红）、','排水（绿）；R / 现有排水立管。','H 为接口中心距完成地面。',service.length?'未录入的接口现场确认。':'尚未录入给排水接口。'],service),
  frame('天花综合布置图',[...context,...ceiling,...overall],['C / 吊顶构件。','图中吊顶底为模型绝对标高。',ceiling.length?'节点和收口现场核对。':'当前无吊顶构件记录。']),
  frame('天花灯具定位图',[...context,...ceiling,...fixtureGeometry,...overall],['L / 灯具或灯带。','H 为模型绝对底标高。',fixtures.length?'开孔按实际灯具及吊顶核对。':'当前无灯具记录。'],
   identified.map(f=>({layer:'LIGHT',at:f.at,code:f.code,text:f.name+' H'+mm(f.height)+(f.pending?' 待核对':'')}))),
  frame('天花灯具连线图',[...context,...fixtureGeometry,...links,
   ...identified.map(f=>label('LIGHT',f.at,f.code,2.5,'above'))],
   ['紫色虚线：开关控制或双控关系。','L / 灯具，面板用原点位编号。','实际线管及电气回路现场确认。',links.length?'未配置关系的灯具另行确认。':'当前无已配置灯具控制关系。',...(missing.size?['部分开关目标缺失，待复核。']:[])],switches.map(p=>pointCallout(p,false))),
  frame('插座点位图',[...context,...overall],['方框：插座及同类面板点位。','编号与电气视图一致。','水平按面板中心定位。','H 为面板底距完成地面。',points.some(p=>!p.variant.gangs)?'底盒、嵌入和特殊安装现场确认。':'当前无插座点位记录。'],
   points.filter(p=>!p.variant.gangs).map(p=>pointCallout(p)))
 ]};
}
const [left,top,right,bottom]=page.plot;
const add=(a,b)=>a.map((v,i)=>v+b[i]);
function makeStamp(entities,{name,number,project,design,date,scale}){
 entities.push(closed('FRAME',rect([.5,.5,page.w-.5,page.h-.5])),
  path('FRAME',[[332,.5],[332,page.h-.5]]),path('FRAME',[[.5,34],[332,34]]),
  label('TEXT',[10,14],name,6),label('TEXT',[10,25],number+'   |   '+project,3.2));
 const fields=[['项目',project],['方案',design],['图号',number],['比例',scale],['日期',date],['尺寸单位','mm']];
 fields.forEach(([heading,value],i)=>{
  const y=171+i*16;
  entities.push(path('FRAME',[[332,y-5],[page.w-.5,y-5]]),label('TEXT',[337,y],heading,2.5),
   ...wrap(value,19).slice(0,2).map((part,j)=>label('TEXT',[337,y+5+j*3.5],part,3)));
 });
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
function symbol(kind,[x,y]){
 const r=1.15,at=[x,y],plus=[[[x-r,y],[x+r,y]],[[x,y-r],[x,y+r]]];
 if(kind==='tick')return [{points:[[x-.75,y+.75],[x+.75,y-.75]]}];
 if(kind==='cross')return plus.map(points=>({points}));
 const circle=closed('',Array.from({length:20},(_,i)=>[x+r*Math.cos(i*Math.PI/10),y+r*Math.sin(i*Math.PI/10)]));
 if(kind==='light')return [circle,...plus.map(points=>({points}))];
 if(kind==='riser')return [circle,closed('',rect([x-.5,y-.5,x+.5,y+.5]))];
 if(kind==='power')return [closed('',rect([x-r,y-r,x+r,y+r]))];
 return [circle,{points:[at,[x,y+r]]}];
}
function placeCallouts(calls,project){
 const occupied=[],out=[];
 const bounds=[left+2,top+2,right-2,bottom-2];
 for(const c of calls){
  const at=project(c.at),width=c.code.length*1.65+2;
  const options=[8,13,19,26,35,46,61,78].flatMap(r=>[[-1,-1],[1,-1],[-1,1],[1,1],[0,-1],[0,1]].map(([x,y])=>[at[0]+x*r,at[1]+y*r*.45]));
  const box=([x,y])=>[x-width/2,y-2,x+width/2,y+2];
  const q=options.find(p=>{
   const [x,y,X,Y]=box(p);
   return x>=bounds[0]&&y>=bounds[1]&&X<=bounds[2]&&Y<=bounds[3]&&!occupied.some(b=>x<b[2]&&X>b[0]&&y<b[3]&&Y>b[1]);
  })||[Math.max(bounds[0]+width/2,Math.min(bounds[2]-width/2,at[0]+8)),Math.max(bounds[1]+2,Math.min(bounds[3]-2,at[1]-6))];
  occupied.push(box(q));
  out.push(mark(c.layer,at,c.layer==='POWER'?'power':'point'),path(c.layer,[at,q]),label(c.layer,q,c.code,2.6,'center'));
 }
 return out;
}
function schedules(source,sheets,metadata){
 const content=sheets.filter(s=>s.callouts.length).flatMap(sheet=>{
  const rows=sheet.callouts.flatMap(c=>{
   const [x,y]=c.at.map((v,i)=>mm(v-source.origin[i]));
   const lines=wrap(c.text,63),chunks=[];
   for(let i=0;i<lines.length;i+=12)chunks.push({lines:lines.slice(i,i+12),code:c.code+(i?'（续）':''),x,y});
   return chunks;
  });
  return [{heading:sheet.number+'  '+sheet.name},...rows];
 });
 const out=[];
 let entities,y,heading;
 const next=()=>{
  const name='点位与家具尺寸附表',number='A-'+String(out.length+1).padStart(2,'0');
  entities=[];y=55;
  makeStamp(entities,{...metadata,name,number,scale:'附表'});
  entities.push(label('TEXT',[12,41],'水平坐标相对图中 O 点，沿源户型 X/Y 轴（X 向右、Y 向下），单位 mm。',2.7),
   label('TEXT',[12,50],'编号',2.7),label('TEXT',[46,50],'X / Y（mm）',2.7),label('TEXT',[105,50],'内容',2.7),
   path('FRAME',[[12,52],[325,52]]));
  out.push({name,number,entities});
 };
 for(const row of content){
  const height=row.heading?10:Math.max(7,row.lines.length*4.2+2);
  if(!entities||y+height+(row.heading?8:0)>272){
   next();
   if(!row.heading){
    entities.push(label('TEXT',[12,y+5],heading+'（续）',3.5));y+=10;
   }
  }
  if(row.heading){heading=row.heading;entities.push(label('TEXT',[12,y+5],heading,3.5));}
  else{
   entities.push(label('TEXT',[12,y+3.6],row.code,2.8),label('TEXT',[46,y+3.6],row.x+' / '+row.y,2.6),
    ...row.lines.map((part,j)=>label('TEXT',[105,y+3.6+j*4.2],part,2.8)),
    path('CONTEXT',[[12,y+height-1],[325,y+height-1]]));
  }
  y+=height;
 }
 return out;
}
function drawingSet({base,plan,work,project=base.name,design='当前布置',date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date())}){
 const source=data(base,plan,work),rotate=p=>D.rotate(p,source.rotation);
 const hull=source.sheets.flatMap(s=>[...s.geometry.flatMap(e=>e.points||[e.at]),...s.callouts.map(c=>c.at)]).map(rotate);
 const low=[Infinity,Infinity],high=[-Infinity,-Infinity];
 for(const p of hull)for(let i=0;i<2;i++){low[i]=Math.min(low[i],p[i]);high[i]=Math.max(high[i],p[i]);}
 const required=Math.max((high[0]-low[0])/(right-left-24),(high[1]-low[1])/(bottom-top-24));
 const ratio=[20,25,30,40,50,60,75,100,125,150,200,250,300,400,500].find(n=>n>=required)??Math.ceil(required/100)*100;
 const mid=middle(low,high),plotCenter=middle([left,top],[right,bottom]);
 const projectPoint=p=>rotate(p).map((v,i)=>plotCenter[i]+(v-mid[i])/ratio);
 const metadata={project,design,date};
 const sheets=source.sheets.map((s,i)=>{
  const {name}=s,number='S-'+String(i+1).padStart(2,'0'),entities=[];
  makeStamp(entities,{...metadata,name,number,scale:'1:'+ratio});
  for(const {dimension,...e} of s.geometry){
   if(e.points){entities.push({...e,points:e.points.map(projectPoint)});continue;}
   const at=projectPoint(e.at);
   if(dimension){
    const a=projectPoint(dimension.a),b=projectPoint(dimension.b);
    if(Math.abs(a[1]-b[1])>Math.abs(a[0]-b[0])){
     const reference=projectPoint(dimension.refs[0]),side=reference[0]<at[0]-.001?1:-1 ;
     at[0]+=side*(e.size*(e.value.length*.34+.65));
     e.align='center';
    }
   }
   entities.push({...e,at});
  }
  entities.push(...placeCallouts(s.callouts,projectPoint));
  const origin=projectPoint(source.origin);
  entities.push(label('DIM',add(origin,[2,-1.5]),'O',2.5));
  const lines=[...s.guide,...(s.callouts.length?['编号及定位详见附表。']:[])].flatMap(v=>wrap(v,23));
  lines.forEach((v,j)=>entities.push(label('TEXT',[337,41+j*5],v,2.6)));
  if(source.north){
   const tail=[316,47],tip=add(tail,source.north.map(v=>v*9));
   entities.push(path('DIM',[tail,tip]),label('TEXT',add(tip,[0,-3]),'N',3,'above'));
  }
  entities.push(path('DIM',[[337,147],[357,147]]),mark('DIM',[337,147],'tick'),mark('DIM',[357,147],'tick'),
   label('TEXT',[337,153],(20*ratio)+' mm',2.6));
  return {...s,number,entities};
 });
 sheets.push(...schedules(source,sheets,metadata));
 return {title:project+' · 施工交底图册',ratio,sheets:sheets.map(s=>({...s,entities:s.entities.flatMap(e=>e.shape?symbol(e.shape,e.at).map(p=>({...p,layer:e.layer})):e)}))};
}
const api={drawingSet,page,palette};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishContractorDrawings=api;
})(typeof globalThis!=='undefined'?globalThis:this);
