/* JCD10TA layout approximation. mm, +Z front; photographed opening angle is assumed. */
(function(root){'use strict';
const P=()=>root.FurnishProducts||require('./product-rules.js'),angle=Math.atan2(270,345),length=Math.hypot(270,345),pivot=[0,345,171],rotate=(v,a)=>[v[0],v[1]*Math.cos(a)-v[2]*Math.sin(a),v[1]*Math.sin(a)+v[2]*Math.cos(a)];
function reference(){const parts=[],add=(name,localSize,localCenter,material='black',role=null,rotation=0,shape='box')=>{let points=[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>rotate([x*localSize[0]/2,y*localSize[1]/2,z*localSize[2]/2],rotation).map((n,k)=>n+localCenter[k]))));if(shape==='ring')points=Array.from({length:40},(_,i)=>Array.from({length:8},(_,j)=>{const a=i*Math.PI/20,b=j*Math.PI/4;return rotate([(10+Math.cos(b))*Math.cos(a),(10+Math.cos(b))*Math.sin(a),Math.sin(b)],rotation).map((n,k)=>n+localCenter[k]);})).flat();const low=[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))),high=[0,1,2].map(k=>Math.max(...points.map(p=>p[k])));parts.push({name,label:name,localSize,localCenter,rotation,shape,role,material,size:low.map((n,k)=>high[k]-n),center:low.map((n,k)=>(n+high[k])/2)});};
 for(const s of [-1,1])add(s<0?'left-side':'right-side',[8,345,350],[s*446,172.5,0],'black',null,0,'wedge');
 add('rear-housing',[864,345,24],[0,172.5,-163]);add('housing-top',[900,18,322],[0,336,-14]);
 add('intake-filter',[850,length-40,6],[0,172.5,29],'iron',null,angle);
 add('fixed-lower-glass',[884,length*.27-14,6],[0,49,270*49/345-92],'glass',null,angle);
 const panel=(name,size,center,material='glass',shape='box')=>add(name,size,rotate(center,angle).map((n,k)=>n+pivot[k]),material,'panel',angle,shape);
 panel('sloped-glass',[884,length*.71,6],[0,-length*.71/2-8,3]);
 for(let i=0;i<9;i++){const y=92+i*24;add('filter-slat-'+i,[790,3,6],[0,y,270*y/345-110],'black',null,angle);}
 add('oil-trough',[900,24,100],[0,12,-125],'iron');add('chimney-cover',[480,175,310],[0,432.5,-20],'steel');add('intake-slot',[800,6,20],[0,29,-78],'iron');
 for(const x of [-401,401])add('lamp-'+x,[55,3,18],[x,41.5,-61],'lamp');
 panel('control-ring',[22,22,2],[0,-200,7],'gold','ring');for(const x of [-64,-40,40,64])panel('control-mark-'+x,[4,6,1],[x,-200,7],'gold');panel('brand-mark',[35,6,1],[-385,-58,7],'gold');return parts;
}
function modernReference() {
 const part = (name, size, center, material='black', extra={}) => ({
  name, label:name, localSize:size, localCenter:center, size, center, material,
  role:null, rotation:0, shape:'box', ...extra
 });
 const f = nominal03();
 const {bodyHeight:h,coverHeight,coverWidth,coverDepth,coverOffset,duct} = P().hoodInstallation(f);
 const baseDepth = f.d;
 const back = -baseDepth/2;
 const front = baseDepth/2;
 const pivot = [0,h,front-5];
 const toe = back+94;
 const slope = Math.atan2(pivot[2]-toe,h);
 const span = Math.hypot(pivot[2]-toe,h);
 const band = (name,size,center,material,role=null,shape='box') => {
  const pos = rotate(center,slope).map((n,i)=>n+pivot[i]);
  const a = Math.abs(Math.cos(slope)), b = Math.abs(Math.sin(slope));
  const torusExtent = direction => 2*Math.max(...Array.from({length:8},(_,i)=>(10+Math.cos(i*Math.PI/4))*direction[0]+Math.sin(i*Math.PI/4)*direction[1]));
  const bounds = shape==='ring' ? [22,torusExtent([a,b]),torusExtent([b,a])]
   : [size[0],size[1]*a+size[2]*b,size[1]*b+size[2]*a];
  return part(name,size,pos,material,{size:bounds,rotation:slope,role,shape});
 };
 const movingLength = span*.61;
 const parts = [
  ...[-1,1].map(sign=>part(sign<0?'left-side':'right-side',[6,h,baseDepth],[sign*447,h/2,0],'black',{shape:'wedge',toe:toe-3,topFront:front})),
  part('rear-housing',[888,h,22],[0,h/2,back+11]),
  part('housing-top',[888,12,baseDepth-15],[0,h-6,back+(baseDepth-15)/2]),
  part('oil-trough',[900,20,100],[0,10,back+50],'iron'),
  band('intake-filter',[864,span-40,6],[0,-span/2,-12],'iron'),
  band('fixed-lower-glass',[890,span*.32,5],[0,-span*.80,-3],'glass'),
  band('sloped-glass',[890,movingLength,5],[0,-movingLength/2-4,-3],'glass','panel'),
  band('control-ring',[22,22,2],[0,-movingLength*.56,1],'gold','panel','ring'),
  ...[-64,-40,40,64].map(x=>band('control-mark-'+x,[4,6,1],[x,-movingLength*.56,1],'gold','panel')),
  band('brand-mark',[27,4,1],[-403,-24,1],'gold','panel'),
  ...[-401,401].map(x=>band('lamp-'+x,[58,17,3],[x,-movingLength*.46,-9],'lamp')),
 ];
 const fanY = h+coverHeight/2;
 const edge = coverWidth/2;
 const depthEdge = coverDepth/2;
 const panel = (name,size,center)=>part(name,size,center,'black',{section:'fan'});
 parts.push(
  panel('fan-left',[2,coverHeight,coverDepth],[-edge+1,fanY,coverOffset]),
  panel('fan-right',[2,coverHeight,coverDepth],[edge-1,fanY,coverOffset]),
  panel('fan-front',[coverWidth-4,coverHeight,2],[0,fanY,coverOffset+depthEdge-1]),
  panel('fan-rear',[coverWidth-4,coverHeight,2],[0,fanY,coverOffset-depthEdge+1])
 );
 const connectorDepth=26, ductStart=f.h;
 const tube=(name,diameter,height,start,material,shape)=>part(name,[diameter,height,diameter],
   [duct.offsetX,start+height/2,duct.z],material,{shape,section:'duct'});
 parts.push(
  tube('outlet-collar',duct.collarDiameter,connectorDepth,ductStart-connectorDepth,'iron','tube'),
  tube('exhaust-duct',duct.diameter,duct.length,ductStart,'steel','corrugated')
 );
 return {parts,pivot,angle:slope,span};
}
function nominal03(){return {type:'rangehood_fotile_03_jcd10ta',w:900,d:355,h:515};}
let modernBlueprint;
function blueprint(f){
 if(P().definition(f)?.hoodShape?.duct)return modernBlueprint??=modernReference();
 return {parts:reference(),pivot,angle,span:length};
}
function spec(f){
 const modern=f&&P().definition(f)?.hoodShape?.duct;
 const b=blueprint(f);
 return {size:modern?[900,1215,355]:[900,520,350],parts:b.parts,
  motions:[{role:'panel',axis:'x',pivot:b.pivot,parent:null}]};
}
function pose(f,t=P().value(f,'hoodPanelOpen')?1:0){
 if(!(t>=0&&t<=1))throw Error('上翻面板姿态超出范围');
 const h=P().hoodInstallation(f),shape=P().definition(f).hoodShape,b=blueprint(f);
 const s=[f.w/shape.width,h.bodyHeight/shape.bodyHeight,f.d/shape.depth];
 const travel=Math.sin(b.angle)*b.span*s[2], rise=Math.cos(b.angle)*b.span*s[1];
 const closed=Math.atan2(travel,rise);
 return {spec:h,scale:s,sourcePivot:b.pivot,sourceAngle:b.angle,pivot:b.pivot.map((n,i)=>n*s[i]),
  angle:t===1?-.18:t===0?closed:closed+(-.18-closed)*t,closed,
  panelScale:[s[0],Math.hypot(travel,rise)/b.span,Math.min(s[1],s[2])]};
}
function partScale(f,part,rig){
 if(part.role==='panel')return rig.panelScale;
 if(part.section==='duct')return [1,1,1];
 if(part.name==='chimney-cover'||part.section==='fan'){
  const rule=P().definition(f),shape=rule.hoodShape;
  return [rig.spec.coverWidth/shape.coverWidth,rig.spec.coverHeight/(rule.height-shape.bodyHeight),rig.spec.coverDepth/shape.coverDepth];
 }
 return rig.scale;
}
function fit(f,part,v,rig=pose(f)){
 const scale=partScale(f,part,rig);
 if(part.role==='panel')return rotate(v.map((n,k)=>n-rig.sourcePivot[k]),-rig.sourceAngle).map((n,k)=>n*scale[k]);
 if(part.section==='duct'){
  const rule=P().definition(f),shape=rule.hoodShape;
  return [v[0],v[1]+P().height(f)-rule.height,v[2]+rig.spec.duct.z-(shape.duct.fromWall-shape.depth/2)];
 }
 if(part.name==='chimney-cover'||part.section==='fan'){
  const shape=P().definition(f).hoodShape;
  return [(v[0])*scale[0],(v[1]-shape.bodyHeight)*scale[1]+rig.spec.bodyHeight,
   (v[2]-(shape.coverDepth-shape.depth)/2)*scale[2]+rig.spec.coverOffset];
 }
 return v.map((n,k)=>n*scale[k]);
}
function vertices(f,part,t){
 const p=pose(f,t);
 return [-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>{
  const v=rotate([x*part.localSize[0]/2,y*part.localSize[1]/2,z*part.localSize[2]/2],part.rotation).map((n,k)=>n+part.localCenter[k]);
  const fitted=fit(f,part,v,p);
  return part.role==='panel'?rotate(fitted,p.angle).map((n,k)=>n+p.pivot[k]):fitted;
 })));
}
function hull(ps){ps=ps.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),half=arr=>{const out=[];for(const p of arr){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=1e-8)out.pop();out.push(p);}return out;};return half(ps).slice(0,-1).concat(half(ps.reverse()).slice(0,-1));}
function outline(f){return hull(blueprint(f).parts.flatMap(p=>vertices(f,p).map(v=>[v[0],v[2]])));}
function bounds(f){const ys=blueprint(f).parts.flatMap(p=>vertices(f,p).map(v=>v[1]));return {bottom:Math.min(...ys),top:Math.max(...ys)};}
function openingZones(f){const pose0=pose(f,0),parts=blueprint(f).parts.filter(p=>p.role==='panel'),steps=Math.ceil(Math.abs(pose0.closed+.18)*180/Math.PI/2),points=[];for(let i=0;i<=steps;i++)for(const p of parts)points.push(...vertices(f,p,i/steps));const radius=Math.max(...parts.flatMap(p=>vertices(f,p,0).map(v=>Math.hypot(v[1]-pose0.pivot[1],v[2]-pose0.pivot[2])))),pad=radius*(1/Math.cos(Math.abs(pose0.closed+.18)/steps/2)-1)+1e-6,profile=hull(points.flatMap(v=>[[-pad,-pad],[-pad,pad],[pad,-pad],[pad,pad]].map(([z,y])=>[v[2]+z,v[1]+y]))).map(([z,y])=>[z,y+P().value(f,'mountHeight')]),left=Math.min(...points.map(v=>v[0])),right=Math.max(...points.map(v=>v[0])),back=Math.min(...profile.map(v=>v[0])),front=Math.max(...profile.map(v=>v[0])),a=(f.rot||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),poly=[[left,back],[right,back],[right,front],[left,front]].map(([x,z])=>{x*=f.flip?-1:1;return [(f.cx||0)+x*c-z*s,(f.cy||0)+x*s+z*c];});return [{kind:'cabinetdoor',column:0,section:'hood:panel',poly,ranges:[[Math.min(...profile.map(v=>v[1])),Math.max(...profile.map(v=>v[1]))]],sweep:{cx:f.cx||0,cy:f.cy||0,rot:f.rot||0,flip:!!f.flip,left,right,profile}}];}
const api={reference,blueprint,spec,pose,fit,partScale,vertices,outline,bounds,openingZones,hull,rotate,angle,pivot};if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishHoodMotion=api;
})(typeof globalThis!=='undefined'?globalThis:this);
