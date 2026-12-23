'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process'),net=require('node:net');
const P=require('../src/core/project-core.js'),D=require('../src/core/contractor-drawings.js');
const DXF=require('../src/io/dxf-export.js'),Import=require('../src/io/dxf-import.js');
const Plans=require('../src/data/plans.js');
const names=['原始平面图','墙体拆改图','新建墙体定位图','平面布置图','家私尺寸图','给排水点位图','天花综合布置图','天花灯具定位图','天花灯具连线图','插座点位图'];
const svc={id:'service',text:'洗手盆给水',x:4000,y:4000,serviceKind:'cold',serviceHeight:0};
const panel={id:'switch',name:'走廊开关',type:'panel_bull_g12',w:86,d:10,h:86,cx:4500,cy:4300,rot:0,color:'#fff',mountHeight:1200,panelVariant:'switch1-single',
 panelActions:[{key:0,gesture:'press',action:'toggle',targetId:'lamp'}]};
const lamp={id:'lamp',name:'走廊吸顶灯',type:'surface_light',w:260,d:260,h:50,cx:5000,cy:4500,rot:0,color:'#fff',mountHeight:2500};
const socket={...panel,id:'socket',name:'厨房插座',cx:4300,cy:4000,mountHeight:500,panelVariant:'socket5-diagonal',panelActions:undefined};
function core(){
 const Draft=require('../src/core/floorplan-core.js');
 const fixture=fs.readFileSync(path.resolve(__dirname,'../examples/sample-centerlines.dxf'),'utf8');
 const baseline=Import.draft(Import.parse(fixture),{layers:['WALL_CENTER'],mmPerUnit:1,id:'custom_contractor',name:'墙体测试'});
 const draft=structuredClone(baseline);
 const oldWall=baseline.walls.at(-1),newWall=draft.walls.at(-1);
 oldWall.kind=newWall.kind='n';
 newWall.a[0]+=250/draft.scale;newWall.b[0]+=250/draft.scale;
 const workWithDraft={rooms:{},furniture:[],architecture:{phase:'design',draft,baseline}},originalPlan=Draft.build(baseline);
 const changes=D.drawingSet({base:originalPlan,plan:P.effectivePlan(originalPlan,workWithDraft),work:workWithDraft});
 assert.equal(changes.sheets[1].entities.filter(e=>e.layer==='REMOVE'&&e.closed&&e.points[0][1]<170).length,1);
 assert.match(changes.sheets[2].callouts[0].text,/墙厚.*中心线起点.*终点/);
 const survey={...workWithDraft,architecture:{phase:'survey',draft}};
 assert(D.drawingSet({base:originalPlan,plan:P.effectivePlan(originalPlan,survey),work:survey}).sheets[0].guide.includes('原始结构待确认，暂列当前轮廓。'));
 const beam={id:'b1',name:'过道梁',poly:[[320,250],[520,250],[520,350],[320,350]],review:'beam-height'};
 baseline.beams=[beam];draft.beams=[structuredClone(beam)];
 const beamSet=w=>D.drawingSet({base:originalPlan,plan:P.effectivePlan(originalPlan,w),work:w,date:'2026-12-01'});
 const unmeasured=beamSet(workWithDraft);
 assert(unmeasured.sheets[6].callouts.some(c=>c.text.includes('梁底与梁顶待实测')));
 const measured={...workWithDraft,architecture:{...workWithDraft.architecture,draft:Draft.editBeam(draft,beam.id,2100,2450)}};
 const beamChanges=D.sheetChanges(beamSet(measured).sheets,unmeasured.sheets);
 assert.deepEqual(beamChanges.filter(s=>s.status==='changed').map(s=>s.number),['PL-07']);
 assert(beamChanges[6].callouts.some(c=>c.text.includes('2100')&&c.text.includes('2450')));
 const tomorrow=D.drawingSet({base:originalPlan,plan:P.effectivePlan(originalPlan,measured),work:measured,date:'2026-12-02'});
 assert(D.sheetChanges(tomorrow.sheets,beamSet(measured).sheets).every(s=>s.status==='current'),'date does not change drawing contents');
 const evidence=D.withDelivery(tomorrow,{planId:'custom_contractor',caseId:'case-a',caseName:'交底 A',generatedAt:'2026-12-02T00:00:00.000Z',sourceKey:'p1-0123456789abcdef',version:'V1'});
 assert(evidence.sheets.every(s=>s.entities.some(e=>e.value==='D-'+evidence.manifest.contentKey.slice(3))));
 assert(D.sheetChanges(tomorrow.sheets,evidence.sheets).every(s=>s.status==='current'),'delivery metadata does not change drawing contents');
 assert.deepEqual(D.sheetChanges(tomorrow.sheets.slice(1),tomorrow.sheets).filter(s=>s.status==='removed').map(s=>s.number),['PL-01']);
 const issued=DXF.contractor(evidence);
 assert(issued.includes('999\r\nFURNISH CASE case-a\r\n'));
 assert(issued.includes('999\r\nFURNISH RELEASE V1\r\n'));
 assert(issued.includes('999\r\nFURNISH SHEET PL-07 '+evidence.sheets[6].contentKey+'\r\n'));
 assert.equal(Import.parse(issued).records.filter(e=>e.layer==='SHEET_BORDER'&&e.closed).length,evidence.sheets.length);
 const opening={id:'w1',name:'窗台复尺',wall:draft.walls[0].id,t:.2,length:900,kind:'window',side:1,entry:false,sill:900,head:2400,review:'window-height'};
 const unmeasuredWindow={...measured,architecture:{...measured.architecture,draft:{...measured.architecture.draft,openings:[opening]}}};
 const windowSet=beamSet(unmeasuredWindow);
 const measuredWindow={...unmeasuredWindow,architecture:{...unmeasuredWindow.architecture,draft:Draft.editOpening(unmeasuredWindow.architecture.draft,opening.id,{sill:1100,head:2500})}};
 const windowChanges=D.sheetChanges(beamSet(measuredWindow).sheets,windowSet.sheets);
 assert.deepEqual(windowChanges.filter(s=>s.status==='changed').map(s=>s.number),['PL-04']);
 assert(windowSet.sheets[3].callouts.some(c=>c.text.includes('模型值 · 待复尺')));
 assert(windowChanges[3].callouts.some(c=>c.text.includes('窗台 1100 / 窗顶 2500')&&!c.text.includes('待复尺')));
 for(const base of Plans){
  const work={rooms:{},furniture:[],notes:[]},plan=P.effectivePlan(base,work);
  assert.deepEqual(D.drawingSet({base,plan,work}).sheets.map(s=>s.name),names);
 }
 const base=Plans[0],work={rooms:{},furniture:[panel,lamp,socket],demolished:['w0'],notes:[svc,{id:'old',x:4000,y:4000,text:'普通标注'}],
  drawing:{rotation:90,northAngle:0}};
 const plan=P.effectivePlan(base,work),before=JSON.stringify([base,plan,work]);
 const set=D.drawingSet({base,plan,work,date:'2026-12-01'});
 assert.equal(JSON.stringify([base,plan,work]),before);
 const controlled=[1,2,3,5].map(n=>({...lamp,id:'down'+n,name:'电视侧筒灯 '+n,cx:4600+n*200}));
 const circuit={...panel,panelActions:controlled.map(light=>({...panel.panelActions[0],targetId:light.id}))};
 const electricalWork={...work,furniture:[...controlled,circuit,lamp,socket,{...socket,id:'high',name:'门边 · 示例原厂控制器预留（照明），联动兼容性待核',mountHeight:501}]};
 const specialty=D.electricalSet({base,plan,work:electricalWork});
 assert.deepEqual(specialty.sheets.map(s=>s.number),['PL-09','PL-10A','PL-10B']);
 const [lighting,low,high]=specialty.sheets.map(s=>s.entities);
 assert(!specialty.sheets.some(s=>s.entities.some(e=>e.layer==='FURN'||e.value==='走廊吸顶灯')));
 assert(lighting.some(e=>e.value?.includes('电视侧筒灯 1～3、5')));
 assert(lighting.some(e=>e.layer==='NORMAL'&&e.points?.length>5));
 const leader=lighting.find(e=>e.layer==='PANEL_LEADER'&&e.points);
 const route=lighting.find(e=>e.layer==='NORMAL'&&e.points?.length>5);
 assert.deepEqual(leader.points[0],route.points[0]);
 const length=leader.points.slice(1).reduce((sum,[x,y],i)=>sum+Math.hypot(x-leader.points[i][0],y-leader.points[i][1]),0);
 assert(length<22);
 assert(lighting.find(e=>e.value?.includes('电视侧筒灯')).size===1.55);
 assert.deepEqual(D.electricalSet({base,plan,work:electricalWork}).sheets[0].entities,lighting);
 assert(low.some(e=>e.value?.startsWith('高500  '))&&!low.some(e=>e.value?.startsWith('高501  ')));
 assert(high.some(e=>e.value?.startsWith('高501  '))&&!high.some(e=>e.value?.startsWith('高500  ')));
 for(const value of ['示例','预留原厂控制器','需确认能否联动'])assert(high.some(e=>e.value===value));
 assert(specialty.sheets.every(s=>s.paper==='A3'));
 // A lined wall moves the plate off the face, but the printed distance
 // remains parallel to the wall, from the visible end to the plate axis.
 const indexed=(rotation,items)=>D.electricalSet({base,
  plan:{...plan,walls:[[3800,3900,4500,4000,'n'],[4500,3900,5200,4000,'n']],wins:[],doors:[],slides:[]},
  work:{...work,drawing:{rotation},furniture:items}});
 const mounted={...panel,cx:4400,cy:4040,panelActions:undefined};
 for(const [rotation,side] of [[0,'左'],[90,'上'],[180,'右'],[270,'下']]){
  const book=indexed(rotation,[mounted]),es=book.sheets[0].entities;
  assert(es.some(e=>e.value?.endsWith('  '+side+'端 600')));
  const dim=es.filter(e=>e.layer==='SWITCH_DIM'&&e.points&&e.points[0][1]<179);
  assert.equal(dim.length,5);
  const [a,b]=dim[2].points,axis=rotation%180?1:0;
  assert(Math.abs(a[1-axis]-b[1-axis])<1e-7);
  assert(Math.abs((b[axis]-a[axis])*book.ratio*420/297-(rotation>=180?-600:600))<1e-5);
  assert.equal(a[axis],dim[0].points[0][axis]);
  assert(Math.abs(b[axis]-dim[1].points[0][axis])<1e-7);
  assert(es.some(e=>e.layer==='SWITCH_DIM'&&e.value==='600'));
  assert(DXF.contractor(book).includes('SHEET_SWITCH_DIM'));
 }
 // The short end of the wall and the return at a corner are parallel
 // to the witnesses. Neither witness nor span should trace a wall edge.
 for(const rotation of [0,90,180,270]){
  const book=D.electricalSet({base,
   plan:{...plan,walls:[[3800,3900,5200,4000,'n'],[3800,4000,3900,4260,'n'],[3800,3500,3900,3900,'n']],wins:[],doors:[],slides:[]},
   work:{...work,drawing:{rotation},furniture:[{...mounted,cy:4005}]}});
  const es=book.sheets[0].entities;
  assert(es.some(e=>e.layer==='SWITCH_DIM'&&e.value==='500'));
  const dims=es.filter(e=>e.layer==='SWITCH_DIM'&&e.points&&e.points[0][1]<179);
  assert.equal(dims.length,5);
  for(const {points:[a,b]} of dims.slice(0,3)){
   const i=Math.abs(a[0]-b[0])>.001?0:1,j=1-i;
   for(const {points} of es.filter(e=>e.layer==='CONTEXT'&&e.closed)){
    points.forEach((p,k)=>{
     const q=points[(k+1)%points.length];
     if(Math.abs(p[j]-q[j])>.001||Math.abs(p[j]-a[j])>1) return;
     assert(Math.min(Math.max(a[i],b[i]),Math.max(p[i],q[i]))<=
      Math.max(Math.min(a[i],b[i]),Math.min(p[i],q[i]))+1e-6,'dimension runs along wall');
    });
   }
  }
 }
 const example=indexed(0,[{...socket,cy:4005,cx:5026,mountHeight:1400,name:'洗衣 · 米家双区洗烘机 XHQB10MJ103 电源'},
  {...socket,id:'cat',cy:4005,cx:4200,mountHeight:700,name:'备用 · 随手充电，避让猫爬架'}]);
 const outlet=example.sheets.find(s=>s.number==='PL-10B').entities;
 const locations=outlet.filter(e=>e.layer==='OUTLET_DIM');
 assert.equal(locations.length,2);
 assert(locations.some(e=>e.value==='高1400  右端 174'&&e.align==='left'));
 assert(DXF.contractor(example).includes('高1400  右端 174'));
 for(const value of ['XHQB10MJ103 电源','随手充电，避让猫爬架']){
  assert(outlet.some(e=>e.layer==='OUTLET_NOTE'&&e.value===value&&locations.every(l=>l.size>e.size)));
 }
 const floating=indexed(0,[{...mounted,cy:4300}]).sheets[0].entities;
 assert(floating.some(e=>e.value?.endsWith('  横距待核')));
 assert(!floating.some(e=>e.layer==='SWITCH_DIM'&&/^\d/.test(e.value)));
 const fifteen=indexed(0,Array.from({length:15},(_,i)=>({...mounted,id:'p'+i,cx:3820+90*i})));
 assert.equal(fifteen.sheets.filter(s=>s.number.startsWith('PL-09')).length,1);
 const many=indexed(0,Array.from({length:17},(_,i)=>({...mounted,id:'p'+i,cx:3820+80*i})));
 const pages=many.sheets.filter(s=>s.number.startsWith('PL-09'));
 assert.equal(pages.length,2);
 assert.equal(pages.flatMap(s=>s.entities.filter(e=>e.layer==='PANEL_FILL')).length,17);
 assert.equal(pages.flatMap(s=>s.entities.filter(e=>e.layer==='TITLE'&&e.size===2.2)).length,17);
 assert(lighting.find(e=>e.value?.includes('电视侧筒灯')).at[0]<58);
 // A future return must not shorten the retained face, even when the
 // input plan was reconstructed from the current survey at app startup.
 const wall=id=>({id,a:[0,0],b:[10,0],kind:'n',thickness:100});
 const originalDraft={scale:1,walls:[wall('keep'),wall('removed')]};
 const altered={scale:1,walls:[wall('keep'),wall('future')],openings:[]};
 for(const phase of ['survey','design']){
  const architecture={phase,draft:altered,...(phase==='design'?{baseline:originalDraft}:{})};
  const book=D.electricalSet({base,original:phase==='survey'?originalDraft:altered,
   plan:{...plan,walls:[[3800,3900,5200,4000,'n'],[4000,4000,4100,4500,'n']],wallRefs:['keep','future'],wins:[],doors:[],slides:[]},
   work:{...work,architecture,drawing:{rotation:0},furniture:[mounted,{...socket,cx:4300,cy:4005},
    {...socket,id:'future-only',cx:4050,cy:4505,mountHeight:1100}]}});
  const [light,low,high]=book.sheets.map(s=>s.entities);
  assert(light.some(e=>e.value?.endsWith('左端 600')));
  assert(low.some(e=>e.value?.endsWith('左端 500')));
  assert(low.some(e=>e.layer==='OUTLET_MEASURE'&&e.value==='500'));
  assert(high.some(e=>e.value?.endsWith('横距待核')));
  assert.deepEqual(high.filter(e=>e.layer==='OUTLET_MEASURE'&&e.value).map(e=>e.value),['600']);
 }
 // A seam at 4500 is not a wall end. The reference is the plate axis, even
 // when the width, viewing direction or orientation changes.
 const located=(rotation,cx,extra={})=>D.electricalSet({base,
  plan:{...plan,walls:[[3800,3900,4500,4000,'n'],[4500,3900,5200,4000,'n']],wins:[],doors:[],slides:[]},
  work:{...work,drawing:{rotation},furniture:[{...socket,cx,cy:4005,...extra}]}
 }).sheets.flatMap(s=>s.entities.filter(e=>e.layer==='OUTLET_DIM').map(e=>e.value.split('  ')[1]));
 assert(located(0,4400).includes('左端 600'));
 assert(located(90,4400,{w:120}).includes('上端 600'));
 assert(located(180,4900).includes('左端 300'));
 assert(located(270,4900).includes('上端 300'));
 assert(located(0,4400,{cy:3895,rot:180}).includes('左端 600'));
 assert(located(0,4400,{cy:4400}).includes('横距待核'));
 // One common end per run, independent of number order or page rotation.
 const runOffsets=(xs,rotation=0,height=500)=>D.electricalSet({base,
  plan:{...plan,walls:[[3800,3900,4500,4000,'n'],[4500,3900,5200,4000,'n']],wins:[],doors:[],slides:[]},
  work:{...work,drawing:{rotation},furniture:xs.map((cx,i)=>({...socket,id:'run'+i,cx,cy:4005,mountHeight:Array.isArray(height)?height[i]:height}))}
 }).sheets.flatMap(s=>s.entities.filter(e=>e.layer==='OUTLET_DIM'&&e.value.includes('端')).map(e=>e.value.split('  ')[1])).sort();
 for(const [angle,side] of [[0,'左'],[90,'上'],[180,'右'],[270,'下']]){
  assert.deepEqual(runOffsets([4620,4440,4530,4350],angle),[550,640,730,820].map(v=>side+'端 '+v));
 }
 assert.deepEqual(runOffsets([4460,4550],0,1100),['右端 650','右端 740']);
 assert.deepEqual(runOffsets([4430,4566]),['右端 634','左端 630'].sort());
 assert.deepEqual(runOffsets([4430,4565]),['左端 630','左端 765']);
 // A high plate over the third low one shares the low row's end. A
 // second high plate extends the group across both sheets, regardless of order.
 for(const [angle,side] of [[0,'左'],[90,'上'],[180,'右'],[270,'下']]){
  const expected=values=>values.map(v=>side+'端 '+v).sort();
  assert.deepEqual(runOffsets([4530,4620,4440,4530,4350],angle,[1057,350,350,350,350]),
   expected([550,640,730,730,820]));
  assert.deepEqual(runOffsets([4350,4440,4530,4530,4620],angle,[350,350,350,1057,1057]),
   expected([550,640,730,730,820]));
 }
 assert.deepEqual(runOffsets([4350,4440,4530,4531],0,[350,350,350,1057]),
  ['左端 550','左端 640','左端 730','右端 669'].sort());
 // One baseline per equal-pitch run, with a tick on each plate axis.
 // Check both elevations and actual plotted lengths including rotation.
 for(const rotation of [0,90,180,270]){
  const points=[500,501].flatMap(h=>[4100,4190,4280].map(cx=>({
   ...socket,id:h+'-'+cx,cx,cy:4005,mountHeight:h
  })));
  const book=indexed(rotation,points);
  for(const sheet of book.sheets.slice(1)){
   const dims=sheet.entities.filter(e=>e.layer==='OUTLET_MEASURE');
   assert.deepEqual(dims.filter(e=>e.value).map(e=>e.value),['300+2×90']);
   const strokes=dims.filter(e=>e.points);
   assert.equal(strokes.length,9);
   const [a,b]=strokes[2].points,axis=rotation%180?1:0;
   const mm=(rotation>=180?-1:1)*book.ratio*420/297;
   assert(Math.abs((b[axis]-a[axis])*mm-480)<1e-5);
   assert.deepEqual(strokes.slice(-4).map(({points:[p,q]})=>
    Math.round(((p[axis]+q[axis])/2-a[axis])*mm)+0),[0,300,390,480]);
   const side=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
   for(const {points:[p,q]} of strokes)for(const e of sheet.entities){
    if(!['CONTEXT','PANEL_LEADER'].includes(e.layer))continue;
    const line=e.closed?[...e.points,e.points[0]]:e.points;
    for(let i=1;i<line.length;i++){
     const u=line[i-1],v=line[i];
     if(e.layer==='PANEL_LEADER')assert(!(side(p,q,u)*side(p,q,v)<-1e-7&&side(u,v,p)*side(u,v,q)<-1e-7));
     if(Math.abs(side(p,q,u))+Math.abs(side(p,q,v))>1e-6)continue;
     const j=Math.abs(q[0]-p[0])>.001?0:1;
     assert(Math.min(Math.max(p[j],q[j]),Math.max(u[j],v[j]))<=
      Math.max(Math.min(p[j],q[j]),Math.min(u[j],v[j]))+1e-6);
    }
   }
  }
  assert(DXF.contractor(book).includes('SHEET_OUTLET_MEASURE'));
 }
 assert(!indexed(0,[{...socket,cy:4500}]).sheets[1].entities.some(e=>e.layer==='OUTLET_MEASURE'));
 assert(D.palette.PANEL_LEADER[2]>=30);
 assert(low.some(e=>e.layer==='OUTLET_NOTE'&&e.size*420/297>1.5&&e.size*420/297<1.65));
 for(const rotation of [0,90,180,270]){
  const pair=D.electricalSet({base,plan,work:{...work,drawing:{rotation},
   furniture:[socket,{...socket,id:'second',cx:socket.cx+90},panel,lamp]}});
  const low=pair.sheets.find(s=>s.number==='PL-10A');
  const marks=low.entities.filter(e=>e.layer==='PANEL_FILL');
  assert.equal(marks.length,2);
  assert(pair.sheets[0].entities.some(e=>e.layer==='PANEL_FILL'&&e.filled));
  const axis=rotation%180?1:0,unit=pair.ratio*420/297;
  const extent=points=>[Math.min(...points),Math.max(...points)];
  const spans=marks.map(mark=>{
   assert(mark.filled&&mark.closed);
   const [lo,hi]=extent(mark.points.map(p=>p[axis]*unit));
   assert(Math.abs(hi-lo-86)<1e-6);
   const [near,far]=extent(mark.points.map(p=>p[1-axis]*unit));
   assert(Math.abs(far-near-43)<1e-6);
   return [lo,hi];
  }).sort((a,b)=>a[0]-b[0]);
  assert(Math.abs(spans[1][0]-spans[0][1]-4)<1e-6);
  assert(DXF.contractor(pair).includes('AcDbTrace'));
 }
 const raw=DXF.contractor(specialty).split('\r\n');
 assert.equal(raw[raw.indexOf('$TILEMODE')+2],'1');
 assert(raw.includes('*Active'));
 assert(Number(raw[raw.indexOf('$EXTMIN')+4])<0&&Number(raw[raw.indexOf('$EXTMAX')+2])>specialty.ratio*2*D.page.pitch);
 const [original,remove,,,,water,,,control,electric]=set.sheets;
 assert(original.entities.some(e=>e.layer==='WALL'&&e.closed));
 assert(remove.entities.some(e=>e.layer==='REMOVE'&&e.closed));
 const waterLabel=water.entities.find(e=>e.layer==='LEADER'&&e.value?.includes('洗手盆给水 H0'));
 assert(waterLabel&&(waterLabel.at[0]<25||waterLabel.at[0]>200));
 assert(water.entities.some(e=>e.layer==='LEADER'&&e.points?.length===3&&e.points[1][1]===e.points[2][1]));
 assert(water.entities.some(e=>e.layer==='WATER'&&e.closed));
 assert(control.entities.some(e=>e.layer==='CONTROL'&&e.dashed));
 assert(electric.schedule.some(c=>c.name.includes('厨房插座')));
 const outletDetails=set.sheets.filter(s=>s.number.startsWith('PL-10-'));
 assert(outletDetails.some(sheet=>sheet.entities.some(e=>e.value?.includes('厨房插座'))));
 const groupedPlan={...plan,rooms:[
  {id:'k',name:'厨房分区',poly:[[3800,3800],[4800,3800],[4800,4800],[3800,4800]]},
  {id:'b',name:'阳台分区',poly:[[4800,3800],[5800,3800],[5800,4800],[4800,4800]]}
 ]};
 const groupedWork={...work,furniture:[
  ...Array.from({length:42},(_,i)=>({...socket,id:'grouped-'+i,name:'台面插座 '+i,cx:3950+i*10,cy:4000})),
  {...socket,id:'balcony',cx:5000,cy:4000},{...socket,id:'outside',cx:7500,cy:9000}
 ]};
 const outletSet=D.electricalSet({base,plan:groupedPlan,work:groupedWork});
 const outletPages=outletSet.sheets.filter(s=>s.number.startsWith('PL-10A'));
 for(const page of outletSet.sheets.filter(s=>s.number.startsWith('PL-10'))){
  for(const {points} of page.entities.filter(e=>e.layer==='PANEL_LEADER')){
   const length=points.slice(1).reduce((sum,[x,y],i)=>sum+Math.hypot(x-points[i][0],y-points[i][1]),0);
   assert(length*420/297<=31.12);
  }
 }
 assert(outletPages.length>1);
 assert.equal(outletPages.flatMap(s=>s.entities.filter(e=>e.value?.startsWith('高500  '))).length,groupedWork.furniture.length-1);
 assert(outletSet.sheets.find(s=>s.number==='PL-10U')?.entities.some(e=>e.value?.startsWith('高待核  ')));
 const grouped=D.drawingSet({base,plan:groupedPlan,work:groupedWork});
 const groupedDetails=grouped.sheets.filter(s=>s.number.startsWith('PL-10-'));
 const headingText=groupedDetails.flatMap(s=>s.entities.filter(e=>e.value?.startsWith('区域 · ')).map(e=>e.value));
 assert.deepEqual(headingText,['区域 · 厨房分区','区域 · 厨房分区（续）','区域 · 阳台分区','区域 · 未归属区域']);
 const printedCodes=groupedDetails.flatMap(s=>s.entities.filter(e=>/^[A-Z]+\d+([ ]○)?$/.test(e.value)&&e.at[0]===22).map(e=>e.value.split(' ')[0]));
 assert.deepEqual(printedCodes,grouped.sheets[9].schedule.map(row=>row.code));
 for(const sheet of groupedDetails){
  const ordered=sheet.entities.filter(e=>e.value?.startsWith('区域 · ')||printedCodes.includes(e.value?.split(' ')[0])&&e.at[0]===22);
  assert(ordered[0].value.startsWith('区域 · '));
  assert(ordered.every((e,i)=>!e.value.startsWith('区域 · ')||ordered[i+1]&&!ordered[i+1].value.startsWith('区域 · ')));
 }
 assert(DXF.contractor(grouped).includes('区域 · 厨房分区（续）'));
 const pageLayout=(kitchenCount,balconyCount)=>D.drawingSet({base,plan:groupedPlan,work:{...work,furniture:[
  ...groupedWork.furniture.slice(0,kitchenCount),
  ...Array.from({length:balconyCount},(_,i)=>({...socket,id:'balcony-'+i,cx:4900+i*10,cy:4000})),
  groupedWork.furniture.at(-1)
 ]}}).sheets.filter(s=>s.number.startsWith('PL-10-')).map(s=>s.entities.flatMap(e=>{
  if(e.value?.startsWith('区域 · '))return [e.value];
  if(e.at?.[0]===22&&/^[A-Z]+\d+( ○)?$/.test(e.value))return [e.value.split(' ')[0]];
  return [];
 }));
 const relocated=pageLayout(32,4);
 assert.equal(relocated.length,2);
 assert.equal(relocated[0].length,33);
 assert.deepEqual(relocated[1],['区域 · 阳台分区','B01','B02','B03','B04','区域 · 未归属区域','C01']);
 const continued=pageLayout(2,42);
 assert.deepEqual(continued.map(page=>page[0]),['区域 · 厨房分区','区域 · 阳台分区','区域 · 阳台分区（续）']);
 assert.deepEqual(continued[0],['区域 · 厨房分区','A01','A02']);
 assert.equal(continued.flat().filter(value=>/^B\d+$/.test(value)).length,42);
 const chair={type:'chair',w:550,d:550,h:800,rot:0,color:'#fff'};
 const furnitureAt=(count,cx,name)=>Array.from({length:count},(_,i)=>({
  ...chair,id:name+i,name,cx:cx+i%7*100,cy:3900+Math.floor(i/7)*100
 }));
 const kitchenFurniture=furnitureAt(32,3900,'厨房家具'),balconyFurniture=furnitureAt(4,4900,'阳台家具');
 const outsideFurniture=furnitureAt(1,7000,'未归属家具');
 const furnitureSet=items=>D.drawingSet({base,plan:groupedPlan,work:{...work,furniture:items}});
 const furniturePages=set=>set.sheets.filter(s=>s.number.startsWith('PL-05-')).map(s=>s.entities
  .filter(e=>e.value?.startsWith('区域 · ')||e.at?.[0]===22&&/^F\d+( ○)?$/.test(e.value)).map(e=>e.value));
 // The work order is interleaved. Main-sheet numbers survive the area order of the appendix.
 const furnitureGrouped=furnitureSet([balconyFurniture[0],...kitchenFurniture,...balconyFurniture.slice(1),...outsideFurniture]);
 const furnitureDetails=furniturePages(furnitureGrouped);
 assert.equal(furnitureDetails.length,2);
 const withoutCircle=text=>text.replace(/ ○$/,'');
 assert.deepEqual(furnitureDetails[0].map(withoutCircle),['区域 · 厨房分区',...kitchenFurniture.map((_,i)=>'F'+(i+2))]);
 assert.deepEqual(furnitureDetails[1].map(withoutCircle),['区域 · 阳台分区','F1','F34','F35','F36','区域 · 未归属区域','F37']);
 const marked=new Set(furnitureGrouped.sheets[4].entities.filter(e=>e.layer==='FURN'&&/^F\d+$/.test(e.value)).map(e=>e.value));
 assert(marked.size>0);
 assert.deepEqual(new Set(furnitureDetails.flat().filter(e=>e.endsWith(' ○')).map(withoutCircle)),marked);
 const furnitureContinued=furniturePages(furnitureSet([...kitchenFurniture.slice(0,2),...furnitureAt(42,4900,'阳台家具')]));
 assert.deepEqual(furnitureContinued.map(page=>page[0]),['区域 · 厨房分区','区域 · 阳台分区','区域 · 阳台分区（续）']);
 assert.equal(furnitureContinued.flat().filter(e=>/^F\d+/.test(e)).length,44);
 const fixtureSet=(kitchenCount,balconyCount)=>{
  const points=[...furnitureAt(balconyCount,4900,'阳台点位'),...furnitureAt(kitchenCount,3900,'厨房点位')];
  const fixturePlan={...groupedPlan,markers:[{kind:'drain',name:'原有排水立管',at:[7500,9000],pipeDiameter:75}]};
  const fixtureWork={...work,
   furniture:points.map(({id,name,cx,cy})=>({...lamp,id,name,cx,cy})),
   notes:points.map(({id,name,cx,cy},i)=>({...svc,id,text:name,x:cx,y:cy,
    serviceKind:['cold','hot','drain'][i%3],serviceHeight:i%3===0?0:undefined}))
  };
  return D.drawingSet({base,plan:fixturePlan,work:fixtureWork});
 };
 const groupedFixtures=fixtureSet(32,4),longFixtures=fixtureSet(2,42);
 for(const [sheet,prefix,detailName] of [[5,'W','给排水点位明细'],[7,'L','灯具定位明细']]){
  const main=groupedFixtures.sheets[sheet],pattern=new RegExp('^'+prefix+'\\d+ ○$');
  const pages=doc=>doc.sheets.filter(s=>s.number.startsWith(main.number+'-'));
  const codes=page=>page.entities.filter(e=>e.at?.[0]===22&&pattern.test(e.value)).map(e=>withoutCircle(e.value));
  const detail=pages(groupedFixtures);
  assert.deepEqual(detail.map(s=>s.name),[detailName,detailName]);
  assert.deepEqual(codes(detail[0]),Array.from({length:32},(_,i)=>prefix+(i+5)));
  assert.deepEqual(codes(detail[1]),[1,2,3,4].map(i=>prefix+i));
  const mainCodes=main.entities.filter(e=>e.layer==='LEADER'&&e.value?.match(new RegExp('^'+prefix+'\\d+  ')))
   .map(e=>e.value.split(' ')[0]);
  assert.deepEqual(mainCodes,main.schedule.filter(row=>row.code.startsWith(prefix)).map(row=>row.code));
  const continuation=pages(longFixtures);
  assert.deepEqual(continuation.map(s=>s.entities.find(e=>e.value?.startsWith('区域 · ')).value),
   ['区域 · 厨房分区','区域 · 阳台分区','区域 · 阳台分区（续）']);
  assert.equal(new Set(continuation.flatMap(codes)).size,44);
 }
 const plumbingDetail=groupedFixtures.sheets.find(s=>s.number==='PL-06-02').entities.map(e=>e.value);
 for(const value of ['区域 · 未归属区域','R1 ○','原有排水立管 Ø75','冷水 阳台点位','热水 阳台点位','排水 阳台点位','H 0','H 待核对'])
  assert(plumbingDetail.includes(value),value);
 assert(groupedFixtures.sheets.find(s=>s.number==='PL-08-02').entities.some(e=>e.value==='H 2500'));
 const fixtureDxf=DXF.contractor(groupedFixtures);
 assert(fixtureDxf.includes('PL-06-02')&&fixtureDxf.includes('PL-08-02'));
 const switchSet=furniture=>D.drawingSet({base,plan:groupedPlan,work:{...work,furniture}});
 const switchDetails=doc=>doc.sheets.filter(s=>s.number.startsWith('PL-09-'));
 const switchPageValues=sheet=>sheet.entities.filter(e=>e.value!==undefined).map(e=>e.value);
 const panelA={...panel,id:'panel-a',name:'厨房门口开关',panelVariant:'xiaomi-2pro-3-white',
  panelActions:[{key:0,gesture:'press',action:'toggle',targetId:'lamp'},
   {key:0,gesture:'double',action:'off',targetId:'lamp-2'},{key:1,gesture:'hold',action:'on',targetId:'missing-lamp'}],
  panelLinks:[{targetId:'panel-b',methods:['wired','mijia']},{targetId:'panel-c',methods:[]}]};
 const panelB={...panel,id:'panel-b',name:'阳台开关',cx:5000,panelActions:undefined};
 const panelC={...panel,id:'panel-c',name:'未归属开关',cx:7000,panelActions:undefined};
 const otherLamp={...lamp,id:'lamp-2',name:'第二盏灯'};
 const linked=methods=>D.electricalSet({base,plan:groupedPlan,work:{...work,furniture:[lamp,otherLamp,
  {...panelA,panelLinks:[{targetId:panelB.id,methods}]},
  {...panelB,panelVariant:'xiaomi-wireless-2-white',panelActions:[{...panel.panelActions[0],key:1}]}]}}).sheets[0].entities.map(e=>e.value);
 const supplyLayout={...work,furniture:[{...panelB,panelActions:[{key:0,gesture:'press',action:'supply',targetId:panelC.id}]},panelC]};
 const supplySchedule=switchSet(supplyLayout.furniture).sheets[8].schedule;
 assert(supplySchedule[0].cells[1].includes('单键 单击 控制 '+supplySchedule[1].code+' 供电'));
 assert(D.electricalSet({base,plan:groupedPlan,work:supplyLayout}).sheets[0].entities.some(e=>e.value?.includes('控制 '+supplySchedule[1].code+' 供电')));
 const shared=linked([]);
 assert(shared.includes('无线智能')&&shared.includes('零火智能'));
 const pair=shared.findIndex(v=>v?.endsWith('右键 共控'));
 assert(pair>0&&shared[pair-1].includes(lamp.name));
 assert(!shared.some(v=>/方式待核|智能双控|有线双控/.test(v)));
 for(const [kind,mode] of [['wired','有线双控'],['mijia','智能双控']])
  assert(linked([kind]).some(v=>v?.endsWith('右键 '+mode)));
 const controls=switchSet([panelA,panelB,panelC,lamp,otherLamp,socket]);
 const switchValues=switchPageValues(switchDetails(controls)[0]);
 const switchRows=controls.sheets[8].schedule;
 assert.equal(switchRows.length,3);
 const [a,b,c]=switchRows.map(row=>row.code);
 for(const value of ['区域 · 厨房分区','区域 · 阳台分区','区域 · 未归属区域',a+' ○',b+' ○',c+' ○',
  '左键 单击 切换 L1 · 走廊吸顶灯','左键 双击 关灯 L2 · 第二盏灯','中键 长按 开灯 · 目标缺失','右键 · 未记录灯具',
  '有线双控／智能双控 '+b,'有线双控／智能双控 '+a,'关联面板 '+c,'关联面板 '+a])
  assert(switchValues.includes(value),value);
 assert(DXF.contractor(controls).includes('开关控制明细'));
 const switchesAt=(count,cx,name)=>furnitureAt(count,cx,name).map(({id,name,cx,cy})=>({...panel,id,name,cx,cy,panelActions:undefined}));
 const switchLayout=(k,b)=>switchDetails(switchSet([...switchesAt(k,3900,'厨房开关'),...switchesAt(b,4900,'阳台开关')]));
 const headings=sheet=>switchPageValues(sheet).filter(value=>value.startsWith('区域 · '));
 assert.deepEqual(switchLayout(32,4).map(headings),[['区域 · 厨房分区'],['区域 · 阳台分区']]);
 assert.deepEqual(switchLayout(2,42).map(headings),[['区域 · 厨房分区'],['区域 · 阳台分区'],['区域 · 阳台分区（续）']]);
 const manyLamps=Array.from({length:48},(_,i)=>({...lamp,id:'lamp-'+i,name:'联动灯具 '+i}));
 const manyActions={...panel,panelActions:manyLamps.map(({id})=>({key:0,gesture:'press',action:'toggle',targetId:id}))};
 const manyPages=switchDetails(switchSet([manyActions,...manyLamps]));
 assert.deepEqual(manyPages.map(headings),[['区域 · 厨房分区'],['区域 · 厨房分区（续）']]);
 assert.equal(manyPages.flatMap(switchPageValues).filter(value=>value.startsWith('单键 单击 切换 L')).length,48);
 const E=require('../src/core/electrical-core.js');
 // PL-09 membership must never remove a switch from the installation drawings.
 const allPanels={...work,furniture:[socket,lamp,panel,{...panel,id:'low-switch',cx:socket.cx,cy:socket.cy,mountHeight:500,panelActions:[]}]};
 const locationsBook=D.electricalSet({base,plan,work:allPanels});
 const points=E.points(allPanels,plan);
 for(const [number,select] of [['PL-10A',p=>Number.isFinite(p.finishedBottom)&&p.finishedBottom<=500],['PL-10B',p=>p.finishedBottom>500]]){
  const entries=locationsBook.sheets.filter(s=>s.number.startsWith(number)).flatMap(s=>s.entities);
  assert.deepEqual(entries.filter(e=>e.layer==='OUTLET_ID').map(e=>e.value).sort(),points.filter(select).map(p=>p.number).sort());
  assert(entries.some(e=>e.layer==='OUTLET_NOTE'&&e.value==='常规单开面板'));
  assert.equal(entries.filter(e=>e.layer==='PANEL_FILL').length,points.filter(select).length);
 }
 const heater={...lamp,id:'bath-heater',name:'风暖浴霸',type:'bath_heater_aopu_se2',w:300,d:600,h:112};
 const placeholder={...heater,id:'bath-placeholder',type:'bath_heater_300x600'};
 const bathSwitch={...panel,id:'bath-switch',panelVariant:'switch2-single',panelActions:[
  {key:0,gesture:'press',action:'toggle',targetId:heater.id},{key:1,gesture:'press',action:'toggle',targetId:lamp.id}
 ]};
 const bathWork={...work,furniture:[heater,placeholder,lamp,bathSwitch]};
 assert.deepEqual(E.panelActionTargets(bathWork,groupedPlan.rooms).map(row=>row.id),[heater.id,lamp.id]);
 assert.equal(E.actionTargetLabel(heater),'风暖浴霸自带照明');
 const lightTrial=E.testPanelActions(bathSwitch,0,'press',bathWork,new Map(),false).map(({targetId,status,value})=>({targetId,status,value}));
 assert.deepEqual(lightTrial,[{targetId:heater.id,status:'light',value:true}]);
 const bathSet=switchSet(bathWork.furniture);
 assert.deepEqual(bathSet.sheets[7].schedule.map(({code,name})=>[code,name]),[['L1',lamp.name],['L2','风暖浴霸 · 自带照明']]);
 const bathDetails=switchDetails(bathSet).flatMap(switchPageValues);
 for(const value of ['左键 单击 切换 L2 · 风暖浴霸 · 自带照明（联动待核对）','右键 单击 切换 L1 · 走廊吸顶灯',
  '随设备','原厂无线面板','安装点待确认','照明 L2 · 风暖浴霸 · 自带照明','换气／取暖'])
  assert(bathDetails.includes(value),value);
 assert(!bathDetails.includes('随设备 ○'));
 const baselineIssue={kind:'structure'},detail=outletDetails[0].number;
 const tagged={kind:'manual',name:`${detail.toLowerCase()}、PL-04、${detail} 复核`};
 const general={kind:'manual',name:'PL-99 复核'};
 const review=D.reviewBySheet(set.sheets,[baselineIssue,tagged,general,{kind:'manual',ignored:true},{kind:'price'},{kind:'spec'}]);
 assert.deepEqual(review.general,[general]);
 assert.deepEqual(review.bySheet.get(detail),[tagged]);
 assert.deepEqual(review.bySheet.get('PL-04'),[tagged]);
 assert.deepEqual([...review.bySheet].filter(([,items])=>items.includes(baselineIssue)).map(([number])=>number),['PL-01','PL-02','PL-03']);
 assert.equal(review.total,3);
 for(const sheet of [set.sheets[4],electric]){
  assert(!sheet.entities.some(e=>e.layer==='LEADER'));
  assert(sheet.entities.filter(e=>(e.layer==='FURN'||e.layer==='POWER')&&e.points?.length===2)
   .every(e=>Math.hypot(e.points[0][0]-e.points[1][0],e.points[0][1]-e.points[1][1])<=10));
 }
 assert.deepEqual(set.sheets.slice(0,10).map(s=>s.number),names.map((_,i)=>'PL-'+String(i+1).padStart(2,'0')));
 assert(control.entities.some(e=>e.layer==='LEADER'&&e.value?.includes('切换 L1')));
 assert(set.sheets[3].entities.some(e=>e.layer==='LEADER'&&e.value==='普通标注'));
 for(const sheet of set.sheets.slice(0,10)){
  assert(sheet.entities.some(e=>e.layer==='FRAME'&&e.value==='审定'));
  assert(sheet.entities.some(e=>e.layer==='TITLE'&&e.value===sheet.name&&e.at[1]>180));
 }
 const dxf=DXF.contractor(set);
 assert(dxf.includes('$INSUNITS\r\n70\r\n4'));
 assert(dxf.includes('HANDOFF_DASH'));
 const parsed=Import.parse(dxf);
 assert(parsed);
 const frames=parsed.records.filter(e=>e.layer==='SHEET_BORDER'&&e.closed);
 assert.equal(frames.length,set.sheets.length);
 const xs=frames.map(e=>Math.min(...e.segments.map(s=>s.a[0])));
 assert(xs.every((x,i)=>i===0||Math.abs(x-xs[i-1]-D.page.pitch*set.ratio)<1e-6));
 const wallPoints=parsed.records.filter(e=>e.layer==='SHEET_WALL'&&e.closed&&e.segments[0].a[0]<D.page.pitch*set.ratio)
  .flatMap(e=>e.segments.map(s=>s.a));
 const yExtent=Math.max(...wallPoints.map(p=>p[1]))-Math.min(...wallPoints.map(p=>p[1]));
 assert(Math.abs(yExtent-(Math.max(...base.walls.map(w=>w[2]))-Math.min(...base.walls.map(w=>w[0]))))<1e-6);
 const synthetic={...base,walls:[[0,0,700,100],[600,0,1200,100],[1200,0,1500,100],[2000,0,2400,100],
  [700,0,800,550],[400,900,700,1000]],wins:[{rect:[1500,0,2000,100]}],doors:[],slides:[]};
 const section=D.drawingSet({base:synthetic,plan:synthetic,work:{furniture:[],rooms:{}}}).sheets[0].geometry;
 const outlines=section.filter(e=>e.layer==='WALL'&&e.closed);
 assert.equal(outlines.length,3);
 const edges=outlines.flatMap(e=>e.points.map((a,i)=>[a,e.points[(i+1)%e.points.length]]));
 assert(!edges.some(([a,b])=>a[0]===b[0]&&[600,1200].includes(a[0])));
 assert(!edges.some(([a,b])=>a[1]===100&&b[1]===100&&Math.min(a[0],b[0])<800&&Math.max(a[0],b[0])>700));
 assert(edges.some(([a,b])=>a[0]===1500&&b[0]===1500));
 assert(edges.some(([a,b])=>a[0]===2000&&b[0]===2000));
 assert.equal(section.filter(e=>e.layer==='OPEN').length,3);
 const dense={...work,furniture:Array.from({length:180},(_,i)=>({...lamp,id:'dense-'+i,name:'测试家私 '+(i+1),cx:4000+(i%8)*10,cy:5000,w:650,d:450}))};
 const denseSet=D.drawingSet({base,plan:P.effectivePlan(base,dense),work:dense});
 const rows=denseSet.sheets.filter(s=>s.number.startsWith('PL-05-')).flatMap(s=>s.entities);
 for(let i=1;i<=180;i++)assert(rows.some(e=>e.value==='F'+i||e.value==='F'+i+' ○'));
 assert(!denseSet.sheets[4].entities.some(e=>e.layer==='LEADER'));
 const cabinet={id:'host',type:'cabinet',name:'展示柜',cx:4600,cy:4600,w:1200,d:650,h:1800,rot:30,flip:true};
 const stored={id:'stored',type:'custom',name:'柜内盒',cx:4600,cy:4600,w:540,d:480,h:200,rot:30,mountHeight:100};
 const onTop={...stored,id:'top',name:'柜顶物品',mountHeight:1800};
 const crossing={...stored,id:'cross',name:'部分外露物品',cx:5110,cy:4600};
 const containedWork={...work,furniture:[cabinet,stored,onTop,crossing,{...socket,cx:4600,cy:4600}]};
 const contained=D.drawingSet({base,plan:P.effectivePlan(base,containedWork),work:containedWork});
 for(const i of [3,4,5,8,9])assert.equal(contained.sheets[i].geometry.filter(e=>e.layer==='FURN').length,3);
 assert.deepEqual(contained.sheets[4].schedule.map(row=>[row.name,row.pin]),
  [['展示柜',true],['柜内盒',false],['柜顶物品',true],['部分外露物品',true]]);
 assert.equal(contained.sheets[9].schedule.length,1);
 const packed=P.pack({planId:base.id,current:work,designs:[{id:'copy',name:'交底备用方案',planId:base.id,work}],catalog:[]});
 const unpacked=P.unpack(packed),restored=unpacked.current;
 assert.deepEqual(unpacked.designs[0].work.notes,restored.notes);
 assert.equal(restored.notes[0].serviceKind,'cold');assert.equal(restored.notes[0].serviceHeight,0);
 assert.throws(()=>P.validateWork({...structuredClone(work),notes:[{...svc,serviceKind:'gas'}]}),/给排水点位/);
 assert.throws(()=>P.validateWork({...structuredClone(work),notes:[{...svc,serviceKind:undefined}]}),/给排水点位/);
 assert.throws(()=>P.validateWork({...structuredClone(work),notes:[{...svc,serviceHeight:10001}]}),/给排水点位/);
 console.log('PASS sheet order, document geometry, demolition, plumbing metadata and project round-trip, controls and DXF');
}
async function browser(){
 const root=path.resolve(__dirname,'..'),Artifacts=require('../scripts/lib/test-artifacts.cjs'),V=require('../scripts/lib/browser-verification.cjs');
 const job=Artifacts.createRun({parent:path.join(root,'verification.noindex/contractor-drawings'),prefix:'drawing-'}),run=job.dir;
 let server,chrome,passed=false;
 console.log('Verification evidence: '+run);
 try{
  const isolated=job.workspace('workspace',root,{directories:['src','styles','vendor','assets','scripts'],files:['index.html','manifest.webmanifest']});
  const official=process.env.FURNISH_TEST_PROJECT;
  if(official)job.copy(official,'workspace/projects/workspace.furnish.json',{disposable:false});
  const modes=process.argv.includes('--desktop')?['desktop']:['http','file'];
  if(modes.includes('http')){
   server=await V.staticServer(isolated);
   chrome=await V.loadPlaywright().chromium.launch(V.configuration().launchOptions);
  }
  for(const mode of modes){
   let desktop,context;
   try{
    let page;const errors=[];
    if(mode==='desktop'){
     const port=await new Promise((resolve,reject)=>{
      const probe=net.createServer().once('error',reject);
      probe.listen(0,'127.0.0.1',()=>{const {port}=probe.address();probe.close(()=>resolve(port));});
     });
     const env={...process.env,FURNISH_DESKTOP_ROOT:isolated,FURNISH_DESKTOP_PROFILE:job.discard('profile'),FURNISH_PORT:String(port)};
     delete env.ELECTRON_RUN_AS_NODE;
     const executable=process.argv.includes('--source')?{executablePath:require('electron'),args:[path.join(root,'desktop/main.cjs')]}:
      {executablePath:require('../scripts/launch-desktop.cjs').desktopExecutable(root)};
     desktop=await require('playwright')._electron.launch({...executable,env,timeout:60000});
     page=await desktop.firstWindow();page.on('pageerror',e=>errors.push(e.message));
     await desktop.evaluate(({BrowserWindow},dir)=>BrowserWindow.getAllWindows()[0].webContents.session.on('will-download',(_e,item)=>item.setSavePath(dir+'/'+item.getFilename())),run);
    }else{
     context=await chrome.newContext({viewport:{width:1440,height:960},offline:mode==='file',acceptDownloads:true});
     page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
     await page.goto(mode==='file'?pathToFileURL(path.join(isolated,'index.html')).href:server.baseURL);
    }
    try{await page.waitForFunction(()=>typeof repositoryBooting!=='undefined'&&!repositoryBooting&&!!window.FurnishContractorExport);}catch(error){throw Error(error.message+'\n'+errors.join('\n'));}
    await page.evaluate(()=>openNoteEditor(null,{x:4000,y:4000}));
    assert(await page.locator('#nX').isHidden());
    await page.locator('#nT').fill('水盆接口验收');
    await page.locator('#nKind').selectOption('hot');
    assert(await page.locator('#nX').isVisible());
    await page.locator('#nHeight').fill('0');
    await page.locator('#nX').fill('4012.5');
    await page.getByRole('button',{name:'保存',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>{const n=state.notes.find(n=>n.text==='水盆接口验收');return [n?.serviceHeight,n?.x];}),[0,4012.5]);
    await page.evaluate(()=>undo());assert.equal(await page.evaluate(()=>state.notes.some(n=>n.text==='水盆接口验收')),false);
    await page.evaluate(()=>redo());
    await page.evaluate(async()=>{if(window.FurnishRepository)await FurnishRepository.flush();else await autosave.flush();});
    await page.reload();await page.waitForFunction(()=>typeof repositoryBooting!=='undefined'&&!repositoryBooting&&!!window.FurnishContractorExport);
    assert.equal(await page.evaluate(()=>state.notes.find(n=>n.text==='水盆接口验收')?.serviceKind),'hot');
    const set=await page.evaluate(()=>FurnishContractorExport.current());
    assert.deepEqual(set.sheets.slice(0,10).map(s=>s.name),names);
    for(const [button,extension] of [['下载 DXF','dxf'],['下载打印图册','html']]){
     const stage=page.locator('[data-project-stage="delivery"]');
     if(await stage.getAttribute('aria-current')!=='step')await stage.click();
     await page.locator('#delivery-workspace #contractor-sheet-preview svg').waitFor();
     const action=page.getByRole('button',{name:button,exact:true});
     const target=path.join(run,mode+'.'+extension);
     if(desktop){
      const result=await desktop.evaluate(({BrowserWindow,app},extension)=>new Promise(resolve=>{
       const session=BrowserWindow.getAllWindows()[0].webContents.session;
       session.once('will-download',(_e,item)=>item.once('done',(_e,status)=>resolve({status,file:item.getSavePath()})));
       const window=BrowserWindow.getAllWindows()[0];window.webContents.executeJavaScript(`[...document.querySelectorAll('#delivery-workspace button')].find(b=>b.textContent.trim()===${JSON.stringify(extension==='dxf'?'下载 DXF':'下载打印图册')}).click()`);
      }),extension);
      assert.equal(result.status,'completed');fs.copyFileSync(result.file,target);
     }else{
      const download=page.waitForEvent('download');await action.click();await (await download).saveAs(target);
     }
    }
    await page.locator('#delivery-workspace #contractor-comparison').getByText(/与本机上次生成的图册一致/).waitFor();
    assert.equal(await page.locator('#dlg').isHidden(),true);
    assert.equal(await page.locator('#project-stage-actions [data-project-action="delivery-check"]').count(),0);
    assert.match(fs.readFileSync(path.join(run,mode+'.dxf'),'utf8'),/水盆接口验收 H0/);
    await page.evaluate(()=>mutate(()=>{
     state.presentation=FurnishPresentation.data(state);
     state.presentation.issues.push(
      {id:'review-pl08',text:'PL-08 灯具复核',status:'pending',assignee:'',basis:''},
      {id:'review-pl10',text:'PL-10 插座复核',status:'pending',assignee:'',basis:''}
     );
    }));
    await page.locator('[data-drawing-sheet="PL-08"]').click();
    await page.locator('#contractor-next').click();
    assert.equal(await page.locator('[data-drawing-sheet="PL-10"]').getAttribute('aria-pressed'),'true');
    await page.locator('#contractor-format').selectOption('dxf');
    await page.locator('#contractor-zoom').selectOption('175');
    assert.equal(await page.locator('#contractor-sheet-preview').evaluate(el=>el.scrollWidth>el.clientWidth),true);
    await page.locator('#contractor-page-rows [data-object-id="review-pl10"]').click();
    assert.equal(await page.locator('.app > #dlg.stage-workspace .dlg-box').getAttribute('role'),'region');
    await page.locator('#dlgClose').click();
    await page.locator('#delivery-workspace').waitFor();
    assert.equal(await page.locator('#contractor-format').inputValue(),'dxf');
    assert.equal(await page.locator('#contractor-zoom').inputValue(),'175');
    assert.equal(await page.locator('[data-drawing-sheet="PL-10"]').getAttribute('aria-pressed'),'true');
    await page.locator('#contractor-zoom').selectOption('100');
    await page.screenshot({path:path.join(run,mode+'-delivery-workspace.png'),animations:'disabled'});
    await page.locator('#contractor-page-rows [data-object-id="review-pl10"]').click();
    await page.locator('#presentation-issue-status').selectOption('confirmed');
    await page.locator('#presentation-issue-basis').fill('现场位置已复核');
    await page.getByRole('button',{name:'保存事项',exact:true}).click();
    await page.locator('#dlg').waitFor({state:'hidden'});
    assert.equal(await page.locator('[data-drawing-sheet="PL-10"]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#contractor-page-rows [data-object-id="review-pl10"]').count(),0);
    if(mode!=='desktop'){
     const print=await context.newPage();await print.goto(pathToFileURL(path.join(run,mode+'.html')).href);
     assert.equal(await print.locator('section').count(),set.sheets.length);
     assert.equal(await print.getByRole('img',{name:'PL-06 给排水点位图'}).count(),1);
     await print.locator('#PL-06').screenshot({path:path.join(run,mode+'-water.png')});
     const pdf=path.join(run,mode+'.pdf');await print.pdf({path:pdf,preferCSSPageSize:true,printBackground:true});
     if(process.env.FURNISH_VERIFY_PDFINFO){
      const info=execFileSync(process.env.FURNISH_VERIFY_PDFINFO,[pdf],{encoding:'utf8'});
      assert.match(info,new RegExp('Pages:\\s+'+set.sheets.length+'\\b'));
      assert.match(info,/Page size:\s+84[012][\d.]* x 59[456][\d.]* pts/);
     }
    }else{
     const result=await page.evaluate(async()=>{
      const current=await FurnishMcp.execute('get_current_plan',{});
      const output=[];
      for(const format of ['contractor_dxf','contractor_html']){
       output.push(await FurnishMcp.execute('export_artifact',{planId:current.plan.id,revision:current.revision,requestId:'sheets-'+format,format}));
      }
      return output.map(r=>r.artifact.mimeType);
     });
     assert.deepEqual(result,['application/dxf','text/html']);
    }
    await page.locator('#contractor-scope').selectOption('electrical');
    if(!desktop){
     const electrical=await page.evaluate(()=>{
      const api=FurnishContractorExport,book=api.current(undefined,true);
      return {html:api.html(book),count:book.sheets.length};
     });
     const joined=await context.newPage();
     await joined.setContent(electrical.html);
     const pdf=path.join(run,mode+'-electrical.pdf');
     await joined.pdf({path:pdf,preferCSSPageSize:true,printBackground:true});
     assert(electrical.html.includes('@page{size:'+420*electrical.count+'mm 297mm'));
     if(process.env.FURNISH_VERIFY_PDFINFO){
      const info=execFileSync(process.env.FURNISH_VERIFY_PDFINFO,[pdf],{encoding:'utf8'});
      assert.match(info,/Pages:\s+1\b/);
     }
     await joined.close();
    }
    await page.locator('[data-drawing-sheet="PL-10A"]').click();
    await page.locator('#contractor-single').check();
    await page.screenshot({path:path.join(run,mode+'-electrical.png')});
    if(desktop&&process.argv.includes('--dwg')){
     await page.locator('#contractor-dwg').click();
     await page.waitForFunction(()=>!document.querySelector('#contractor-dwg').disabled);
     assert.equal(await page.locator('#contractor-error').textContent(),'');
     const file=fs.readdirSync(run).find(n=>n.endsWith('PL-10A.dwg'));
     assert(file,'DWG download missing');
     assert.equal(fs.readFileSync(path.join(run,file)).toString('ascii',0,6),'AC1015');
     const drawing=JSON.parse(execFileSync('dwgread',['-O','minJSON',path.join(run,file)],{maxBuffer:32*1024*1024}));
     assert.equal(drawing.HEADER.TILEMODE,1);
     const vp=drawing.OBJECTS.find(o=>o.object==='VPORT'&&o.name==='*Active');
     assert(vp&&vp.VIEWSIZE>0);
     for(const p of [drawing.HEADER.EXTMIN,drawing.HEADER.EXTMAX]){
      assert(Math.abs(p[0]-vp.VIEWCTR[0])<vp.VIEWSIZE*vp.aspect_ratio/2);
      assert(Math.abs(p[1]-vp.VIEWCTR[1])<vp.VIEWSIZE/2);
     }
     assert(drawing.OBJECTS.some(o=>o.text_value==='低位开关插座点位图'));
    }else if(!desktop){
     const pending=page.waitForEvent('download');
     await page.locator('#contractor-download-cad').click();
     const output=await pending;
     assert(output.suggestedFilename().endsWith('PL-10A.dxf'));
     const content=fs.readFileSync(await output.path(),'utf8');
     assert(content.includes('PL-10A')&&!content.includes('PL-10B'));
    }
    await page.locator('#contractor-scope').selectOption('all');
    assert.equal(await page.locator('[data-drawing-sheet="PL-10"]').count(),1);
    assert.deepEqual(errors,[]);
    console.log('PASS '+mode+' note edit, undo/redo, save/reload and menu downloads');
   }finally{if(context)await context.close();if(desktop)await desktop.close();}
  }
  passed=true;
 }finally{if(chrome)await chrome.close();if(server)await server.close();job.finish(passed);}
}
core();
if(process.argv.includes('--browser')||process.argv.includes('--desktop'))browser().catch(error=>{console.error(error.stack);process.exitCode=1;});
