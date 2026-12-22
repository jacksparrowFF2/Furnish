/* Editable layout exchange: millimetres, CAD +Y up, UTF-8 DXF 2007. */
(function(root){
'use strict';
function drawing(plan,work,{furniture=true,labels=true,measurements=true,dimensions=true}={}){
 const P=root.FurnishProject||require('../core/project-core.js');
 const joints=plan.floorFinish?.joints||[],layers=[['FLOOR_TILES',30],['WALLS',7],['WALL_FINISHES',30],['OPENINGS',4],['ROOMS',8],['FURNITURE',3],['LABELS',7],['MEASURES',2],['NOTES',6],['DIMENSIONS',8],['NORTH',1]];
 if(joints.some(j=>j.active==='threshold'||j.active==='strip'))layers.push(['FLOOR_TRANSITIONS',32]);
 const {poly,label,finish}=writer(layers);
 for(const w of plan.walls){const [x,y,X,Y]=w;poly([[x,y],[X,y],[X,Y],[x,Y]],'WALLS');}
 for(const s of plan.wallFinish?.solids||[])if(s.bottom===0)poly(s.poly||[[s.rect[0],s.rect[1]],[s.rect[2],s.rect[1]],[s.rect[2],s.rect[3]],[s.rect[0],s.rect[3]]],'WALL_FINISHES');
 for(const o of [...plan.doors||[],...plan.wins||[],...plan.slides||[]]){const [x,y,X,Y]=o.rect;poly([[x,y],[X,y],[X,Y],[x,Y]],'OPENINGS');}
 for(const r of (root.FurnishWallFinish||require('../core/wall-finish-core.js')).spatial(plan).rooms){for(const ring of r.rings||[r.poly])poly(ring,'ROOMS');if(labels){const at=r.poly.reduce((n,p)=>[n[0]+p[0]/r.poly.length,n[1]+p[1]/r.poly.length],[0,0]);label(at,work.rooms?.[r.id]?.name||r.name);}}
 const F=root.FurnishFloorFinish||require('../core/floor-finish-core.js'),merged=new Set();
 if(joints.some(j=>j.active==='continuous')){
  const H=root.FurnishTileTakeoff||require('../core/tile-takeoff-core.js');
  for(const j of joints.filter(j=>j.active==='continuous')){
   if(merged.has(j.roomIds[0]))continue;
   const ids=H.floorGroup(plan,j.roomIds[0]),{room,layout}=H.floorRegion(plan,ids);
   for(const tile of H.tilePieces(F.cells(room,layout),layout))for(const ring of tile.rings)poly(ring,'FLOOR_TILES');
   ids.forEach(id=>merged.add(id));
  }
 }
 for(const a of F.surfaces(plan)){
  if(a.layout&&!merged.has(a.roomId||a.id))for(const cell of F.cells(a.room,a.layout))for(const p of cell.polys)poly(p,'FLOOR_TILES');
  if(labels&&!a.roomId&&a.room.at)label(a.room.at,a.finishedZ===undefined?'地面标高待核对':`完成地面 ${a.finishedZ} mm`,'FLOOR_TILES');
 }
 for(const j of joints){
  if(j.active==='strip')for(const seam of j.seams)poly(seam,'FLOOR_TRANSITIONS',false);
  if(j.active==='threshold')for(const ring of j.thresholdRings)poly(ring,'FLOOR_TRANSITIONS');
 }
 if(furniture)for(const f of work.furniture){poly(P.polygon(f),'FURNITURE');if(labels)label([f.cx,f.cy],f.name);}
 if(measurements)for(const m of work.measures||[]){const points=[[m.a.x,m.a.y],[m.b.x,m.b.y]];poly(points,'MEASURES',false);label(points[0],Math.round(Math.hypot(m.a.x-m.b.x,m.a.y-m.b.y))+' mm','MEASURES');}
 if(labels)for(const n of work.notes||[])label([n.x,n.y],n.text,'NOTES');
 const D=root.FurnishDrawing||require('../core/drawing-core.js');
 if(dimensions)for(const d of D.dimensions(plan,work.drawing)){poly([d.a,d.b],'DIMENSIONS',false);for(let i=0;i<2;i++){const p=[d.a,d.b][i];poly([d.refs[i],p],'DIMENSIONS',false);poly([[p[0]-65,p[1]+65],[p[0]+65,p[1]-65]],'DIMENSIONS',false);}label([(d.a[0]+d.b[0])/2-(!d.h?70:0),(d.a[1]+d.b[1])/2-(d.h?70:0)],Math.round(d.value)+' mm','DIMENSIONS',d.h?0:90);}
 const north=D.settings(work.drawing).northAngle;if(north!==null){const box=D.drawingBounds(plan,work.drawing),tail=[box.x+box.w-500,box.y+600],v=D.rotate([0,-350],north),tip=[tail[0]+v[0],tail[1]+v[1]];poly([tail,tip],'NORTH',false);poly([D.rotate([-65,-230],north),[0,-350],D.rotate([65,-230],north)].map((p,i)=>i===1?tip:[tail[0]+p[0],tail[1]+p[1]]),'NORTH',false);label(tip,'N','NORTH');}
 return finish();
}
function writer(layers,dash){
 const low=[Infinity,Infinity],high=[-Infinity,-Infinity];
 const pairs=[],put=(...values)=>pairs.push(...values.map(String));
 const number=v=>{if(!Number.isFinite(v))throw Error('图纸包含无效坐标');return Number(v.toFixed(6));};
 const point=p=>[number(p[0]),number(-p[1])].map((v,i)=>{
  low[i]=Math.min(low[i],v);high[i]=Math.max(high[i],v);return v;
 });
 const text=s=>String(s).replace(/[\r\n\x00-\x1f]/g,' ').slice(0,200);
 const entityHandles=!!dash,records=[['*Model_Space','1F','20','21'],['*Paper_Space','23','24','25']];
 let nextHandle=0x100;
 const handle=()=>(nextHandle++).toString(16).toUpperCase();
 const common=(type,owner,id)=>{put(0,type);if(entityHandles)put(5,id||handle(),330,owner);};
 const beginTable=(name,id,count)=>{
  put(0,'TABLE',2,name);
  if(entityHandles)put(5,id,330,0,100,'AcDbSymbolTable');
  put(70,count);
 };
 put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1021',9,'$INSUNITS',70,4,9,'$MEASUREMENT',70,1);
 // The drawings live entirely in model space. Without TILEMODE the R2000
 // converter defaults to the empty paper layout, even with valid entities.
 put(9,'$TILEMODE',70,1);
 const boundsIndex=pairs.length;
 put(9,'$EXTMIN',10,0,20,0,30,0,9,'$EXTMAX',10,0,20,0,30,0);
 let seedIndex,viewIndex;
 if(entityHandles){put(9,'$DWGCODEPAGE',3,'ANSI_936',9,'$HANDSEED',5,'0');seedIndex=pairs.length-1;}
 put(0,'ENDSEC',0,'SECTION',2,'TABLES');
 if(entityHandles){
  beginTable('VPORT','8',1);
  common('VPORT','8','2E');
  put(100,'AcDbSymbolTableRecord',100,'AcDbViewportTableRecord',2,'*Active',70,0,10,0,20,0,11,1,21,1);
  viewIndex=pairs.length;
  put(12,0,22,0,40,0,41,1.45,16,0,26,0,36,1,17,0,27,0,37,0,0,'ENDTAB');
  beginTable('LTYPE','5',2);
  common('LTYPE','5','14');put(100,'AcDbSymbolTableRecord',100,'AcDbLinetypeTableRecord',2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0);
  common('LTYPE','5','15');put(100,'AcDbSymbolTableRecord',100,'AcDbLinetypeTableRecord',2,'HANDOFF_DASH',70,0,3,'Control link',72,65,73,2,40,3*dash,49,1.8*dash,74,0,49,-1.2*dash,74,0,0,'ENDTAB');
 }
 beginTable('LAYER','2',layers.length+Number(entityHandles));
 for(const [name,color,weight] of entityHandles?[['0',7],...layers]:layers){
  common('LAYER','2');put(100,'AcDbSymbolTableRecord',100,'AcDbLayerTableRecord',2,name,70,0,62,color,6,'CONTINUOUS');
  if(entityHandles&&weight!==undefined)put(370,weight);
 }
 put(0,'ENDTAB');
 if(entityHandles){
  beginTable('STYLE','3',3);
  for(const [id,name,font] of [['11','STANDARD','txt.shx'],['12','PL_SONG','SimSun.ttf'],['13','PL_HEI','simhei.ttf']]){
   common('STYLE','3',id);put(100,'AcDbSymbolTableRecord',100,'AcDbTextStyleTableRecord',2,name,70,0,40,0,41,1,50,0,71,0,42,2.5,3,font,4,'');
  }
  put(0,'ENDTAB');
  beginTable('BLOCK_RECORD','1',records.length);
  for(const [name,id] of records){
   common('BLOCK_RECORD','1',id);put(100,'AcDbSymbolTableRecord',100,'AcDbBlockTableRecord',2,name,70,0,280,1,281,0);
  }
  put(0,'ENDTAB');
 }
 put(0,'ENDSEC');
 if(entityHandles){
  put(0,'SECTION',2,'BLOCKS');
  for(const [name,id,start,end] of records){
   common('BLOCK',id,start);put(100,'AcDbEntity',8,'0',100,'AcDbBlockBegin',2,name,70,0,10,0,20,0,30,0,3,name,1,'');
   common('ENDBLK',id,end);put(100,'AcDbEntity',8,'0',100,'AcDbBlockEnd');
  }
  put(0,'ENDSEC');
 }
 put(0,'SECTION',2,'ENTITIES');
 function poly(points,layer,closed=true,dashed=false){
  common('LWPOLYLINE','1F');put(100,'AcDbEntity',8,layer);
  if(dashed)put(6,'HANDOFF_DASH');
  put(100,'AcDbPolyline',90,points.length,70,closed?1:0);
  if(layer==='SHEET_PANEL_LEADER'&&entityHandles)put(43,number(.25*dash));
  for(const p of points){const [x,y]=point(p);put(10,x,20,y);}
 }
 // Fill convex panel symbols with native R2000 SOLID strips. Vertex 3
 // precedes vertex 4 in the DXF record but follows it around the perimeter.
 function fill(points,layer){
  for(let i=0,j=points.length-1;i+1<j;i++,j--){
   common('SOLID','1F');put(100,'AcDbEntity',8,layer,100,'AcDbTrace');
   [points[i],points[j],points[i+1],points[j-1]].forEach((p,k)=>{
    const [x,y]=point(p);put(10+k,x,20+k,y,30+k,0);
   });
  }
 }
 function label(at,value,layer='LABELS',angle=0,size=120,center=false,font){
  const [x,y]=point(at);
  common('TEXT','1F');put(100,'AcDbEntity',8,layer,100,'AcDbText',10,x,20,y,30,0,40,number(size),1,text(value),50,angle);
  if(font)put(7,font);
  if(center)put(72,1,11,x,21,y,31,0);
  if(entityHandles)put(100,'AcDbText',73,0);
 }
 function finish(comments=[]){
  if(Number.isFinite(low[0])){
   const [x,y]=low,[X,Y]=high;
   pairs[boundsIndex+3]=x;pairs[boundsIndex+5]=y;
   pairs[boundsIndex+11]=X;pairs[boundsIndex+13]=Y;
   if(entityHandles){
    pairs[viewIndex+1]=number((x+X)/2);pairs[viewIndex+3]=number((y+Y)/2);
    pairs[viewIndex+5]=number(Math.max(1,Y-y,(X-x)/1.45)*1.13);
   }
  }
  if(entityHandles)pairs[seedIndex]=handle();
  for(const line of comments)put(999,text(line));
  put(0,'ENDSEC',0,'EOF');
  return pairs.join('\r\n')+'\r\n';
 }
 return {poly,label,fill,finish};
}
function contractor({sheets,ratio,manifest}){
 const C=root.FurnishContractorDrawings||require('../core/contractor-drawings.js');
 const layers=Object.entries(C.palette).map(([key,[,color,weight]])=>['SHEET_'+key,color,weight]);
 if(sheets[0]?.paper==='A3')ratio*=420/C.page.w;
 const {poly,label,fill,finish}=writer(layers,ratio);
 for(const [i,sheet] of sheets.entries()){
  const offset=i*C.page.pitch,model=([x,y])=>[(offset+x)*ratio,y*ratio];
  for(const e of sheet.entities){
   const layer='SHEET_'+e.layer;
   if(e.points&&e.filled)fill(e.points.map(model),layer);
   else if(e.points)poly(e.points.map(model),layer,!!e.closed,!!e.dashed);
   else{
    const dy=e.align==='center'?e.size*.35:e.align==='above'?-.6:0,angle=e.angle||0;
    const radians=angle*Math.PI/180,at=[e.at[0]-Math.sin(radians)*dy,e.at[1]+Math.cos(radians)*dy];
    const font=e.font==='song'?'PL_SONG':e.font==='hei'?'PL_HEI':undefined;
    label(model(at),e.value,layer,-angle,e.size*ratio,e.align!=='left',font);
   }
  }
 }
 return finish(manifest?[
  'FURNISH PLAN '+manifest.planId,'FURNISH CASE '+(manifest.caseId??'current'),
  'FURNISH CASE NAME '+manifest.caseName,'FURNISH SOURCE '+manifest.sourceKey,
  'FURNISH DRAWING SET '+manifest.contentKey,'FURNISH GENERATED '+manifest.generatedAt,
  ...(manifest.version?['FURNISH RELEASE '+manifest.version]:[]),
  ...manifest.sheets.map(s=>'FURNISH SHEET '+s.number+' '+s.contentKey)
 ]:[]);
}
const api={drawing,contractor};if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishDXFExport=api;
})(typeof globalThis!=='undefined'?globalThis:this);
