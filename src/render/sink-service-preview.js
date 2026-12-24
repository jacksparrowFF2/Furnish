/* View-only service geometry. Coordinates below are local mm. No furniture,
 * selection, shadow, BOM or export nodes are added to the production models. */
(function(root){
'use strict';
function supportsFilter(f){
 return f.type==='filter_xiaoyuer_dbp10'&&!f.obj&&!f.pose3D&&f.w===183&&f.d===183&&(f.h??345)===345;
}
// Match the saved installation geometry in cabinet coordinates, including rotated runs.
function coveredBay(f,items){
 if(!supportsFilter(f)||!Number.isFinite(f.cx)||!Number.isFinite(f.cy))return null;
 const K=root.FurnishKitchen;
 for(const host of items){
  if(!host.kitchen?.modules?.some(m=>m.role==='sink'&&m.structure?.cabinet?.boxes?.length===1))continue;
  for(const m of K.cabinetLayout(host)){
   if(m.role!=='sink'||m.structure?.cabinet?.boxes?.length!==1)continue;
   const part=K.moduleFurniture(host,m),b=part.cabinet.boxes[0];
   if(b.backThickness!==0||((part.rot||0)-(f.rot||0))%360!==0)continue;
   const [x,z]=root.FurnishServices.local(part,{at:[f.cx,f.cy]}).at;
   const gap=z+part.d/2-f.d/2;
   const bottom=(part.mountHeight||0)+(b.components.find(c=>c.kind==='plinth'&&!c.removed)?.height||0)+b.thickness;
   if(Math.abs(gap-72)<.01&&Math.abs(x)+240<=part.w/2-b.thickness&&
      f.mountHeight>=bottom&&f.mountHeight+345<=(part.mountHeight||0)+part.h)return {bottom};
  }
 }
 return null;
}
function create(T){
 const group=new T.Object3D(),followers=[];
 group.name='Sink service preview';
 function follow(anchor,update){
  const layer=new T.Group();
  layer.matrixAutoUpdate=false;
  group.add(layer);
  followers.push({anchor,layer,update});
  return layer;
 }
 function mesh(layer,shape,color,name){
  const mat=new T.MeshStandardMaterial({color,roughness:.36,metalness:color===steel ? .48 : 0});
  const node=new T.Mesh(shape,mat);
  node.name=name;
  node.raycast=()=>{};
  layer.add(node);
  return node;
 }
 const steel=0xb1bac2,white=0xe8eeef,axis=new T.Vector3(0,1,0);
 const point=v=>new T.Vector3(...v).multiplyScalar(.001);
 function box(layer,name,size,at,color=steel){
  const node=mesh(layer,new T.BoxGeometry(...size.map(v=>v/1000)),color,name);
  node.position.copy(point(at));return node;
 }
 function span(node,a,b){
  node.position.lerpVectors(a,b,.5);
  node.scale.y=a.distanceTo(b);
  node.quaternion.setFromUnitVectors(axis,b.clone().sub(a).normalize());
 }
 function rod(layer,name,a,b,d,color=steel){
  const node=mesh(layer,new T.CylinderGeometry(d/2000,d/2000,1,24),color,name);
  span(node,point(a),point(b));return node;
 }
 // Port directions point out of the fitting. The quarter circle is
 // tangent to both sockets, including on the return towards the wall.
 function elbow(layer,at,u,v,threaded=false){
  const end=(dir,d)=>dir.map((n,i)=>at[i]+n*d);
  const curve=new T.Curve();
  curve.getPoint=t=>{
   const a=t*Math.PI/2;
   return point(at.map((n,i)=>n+19*(u[i]*(1-Math.sin(a))+v[i]*(1-Math.cos(a)))));
  };
  const brass=0xb69458;
  mesh(layer,new T.TubeGeometry(curve,16,.016,24,false),threaded?brass:white,threaded?'Threaded elbow':'PPR elbow');
  for(const dir of [u,v]){
   if(threaded&&dir===u){
    rod(layer,'Threaded nipple',end(dir,18),end(dir,26.5),30,brass);
    continue;
   }
   rod(layer,'Socket',end(dir,18),end(dir,31.5),34,white);
   rod(layer,'Socket lip',end(dir,28),end(dir,30),35,white);
  }
 }
 function filter(model,f,pipes,bypass,bay,mode){
  const layer=follow(model);
  // Asset socket axis. Trial dn25 layout, see WATER-AND-HINGES.md.
  const h=(f.mountHeight??0)+273,z=6.32,low=h-185,mid=(low+h)/2;
  const wall=bay?-163.5:-91.5,rear=bay?wall+40:-57.5,top=h+106;
  if(bay)box(layer,'Stand-off',[96,102,72],[0,h+21,wall+36],0xc2c5c0);
  for(const sign of [-1,1]){
   // Try a threaded elbow with a vertical union only where the full
   // branch hits a riser and the compact assembly fits laterally.
   const compact=!bay&&pipes.some(pipe=>{
    const [dx,dz]=root.FurnishServices.local(f,pipe).at;
    return sign*dx-pipe.radius>118+31&&sign*dx-pipe.radius<231&&
      sign*dx+pipe.radius>180&&dz+pipe.radius>-91.5&&dz-pipe.radius<z+58;
   });
   const x=sign*(compact?118:205),c=bay?0x40515a:sign===1?0x1689c3:0x16977e;
   if(!compact){
    const across=(name,a,b,d,color)=>rod(layer,name,[sign*a,h,z],[sign*b,h,z],d,color);
    across('Union',91.5,131.5,42,white);
    const nut=mesh(layer,new T.CylinderGeometry(.025,.025,.019,6),steel,'Nut');
    nut.rotation.z=Math.PI/2;
    nut.position.copy(point([sign*109,h,z]));
    across('Flow mark',121,125,44,c);
    across('Adapter',131,151,34,white);
    across('Main',150,187,25,white);
   }
   elbow(layer,[x,h,z],[-sign,0,0],[0,-1,0],compact);
   elbow(layer,[x,low,z],[0,1,0],[0,0,-1]);
   rod(layer,'Wall connection',[x,low,z-18],[x,low,wall],25,white);
   rod(layer,'Escutcheon',[x,low,wall+4.5],[x,low,wall],52,white);
   rod(layer,'Riser',[x,mid+48,z],[x,mid+74,z],25,white);
   rod(layer,'Riser',[x,mid-48,z],[x,mid-74,z],25,white);
   valve(layer,[x,mid,z],c,!bypass,false,compact);

   if(bay){
    rod(layer,'Bypass tee',[x,low,rear-29],[x,low,rear+29],35,white);
    rod(layer,'Tee branch',[x,low,rear],[x-sign*30,low,rear],35,white);
    rod(layer,'Bypass',[x-sign*29,low,rear],[124+sign*48,low,rear],25,white);
    continue;
   }
   // Branch off the wall stub upstream of each isolation valve. The
   // crossover goes behind the unions and above the hanger, never below
   // the removable cup. Compact elbows already sit on the return axis.
   const branch=sign*(compact?118:128);
   rod(layer,'Bypass tee',[x,low,rear-29],[x,low,rear+29],35,white);
   if(!compact){
    rod(layer,'Tee branch',[x,low,rear],[x-sign*30,low,rear],35,white);
    rod(layer,'Bypass offset',[x-sign*29,low,rear],[branch+sign*18,low,rear],25,white);
    elbow(layer,[branch,low,rear],[sign,0,0],[0,1,0]);
   }else{
    rod(layer,'Tee branch',[x,low,rear],[x,low+30,rear],35,white);
   }
   rod(layer,'Bypass riser',[branch,low+18,rear],[branch,top-18,rear],25,white);
   elbow(layer,[branch,top,rear],[0,-1,0],[-sign,0,0]);
   rod(layer,'Bypass header',[branch-sign*18,top,rear],[sign*48,top,rear],25,white);
  }
  if(bay){
   valve(layer,[124,low,rear],0xc8832d,bypass,true,false);
   cover(layer,wall,low,bay.bottom,mode);
   return;
  }
  valve(layer,[0,top,rear],0xe28922,bypass,true,false);
 }
 function cover(layer,wall,low,bottom,mode){
   if(mode==='screen'){
    const face=wall+70,ivory=0xf2f1e9;
    for(const s of [-1,1]){
     const shape=new T.Shape();shape.moveTo(-240,1);
     for(const [a,r] of [[-205,16],[124,12],[205,16]]){
      shape.lineTo(a-r,1);shape.absarc(a,1,r,Math.PI,0,true);
     }
     shape.lineTo(240,1);shape.lineTo(240,42);shape.quadraticCurveTo(240,46,236,46);
     shape.lineTo(-236,46);shape.quadraticCurveTo(-240,46,-240,42);shape.closePath();
     const skin=mesh(layer,new T.ExtrudeGeometry(shape,{depth:2,bevelEnabled:false,curveSegments:24}),ivory,'Cover');
     skin.scale.set(.001,s*.001,.001);skin.position.copy(point([0,low,face-2]));
     box(layer,'Cover',[476,2,67],[0,low+s*45,wall+34.5],ivory);
     for(const x of [-239,239]){
      box(layer,'Cover',[2,43,67],[x,low+s*22.5,wall+34.5],ivory);
      const u=x*.954;
      rod(layer,'Cover',[u,low+s*32,face],[u,low+s*32,face+1],7,steel);
     }
    }
   }
   if(mode==='xray'){
    const depth=wall-62;
    for(const s of [-1,1]){
     const x=s*205, end=s*151,c=s===1?0x00ab92:0x087bd9;
     const path=new T.CurvePath();
     let a=point([x,low,wall]);
     for(const b of [[x,low,depth],[end,low,depth],[end,bottom,depth]].map(point)){
      path.add(new T.LineCurve3(a,b));a=b;
     }
     function trace(o,i){
      o.material.dispose();o.material=new T.MeshBasicMaterial({color:c,transparent:true,opacity:.84,depthTest:false,depthWrite:false});o.renderOrder=1000+i;
     }
     trace(mesh(layer,new T.TubeGeometry(path,180,.0125,18,false),c,'Wall run'),0);
     for(const v of [[x,low,depth],[end,low,depth],[x,low,wall]]){
      const joint=mesh(layer,new T.SphereGeometry(.015,24,16),c,'Wall elbow');joint.position.copy(point(v));trace(joint,1)
     }
    }
   }
 }
 function valve(layer,at,color,open,horizontal,compact){
  const mount=new T.Group();
  layer.add(mount);
  mount.position.copy(point(at));
  if(horizontal)mount.rotation.z=-Math.PI/2;
  const stem=(name,a,b,d,c)=>rod(mount,name,[0,0,a],[0,0,b],d,c);
  for(const side of [-1,1]){
   const end=(name,a,b,d,c)=>rod(mount,name,[0,side*a,0],[0,side*b,0],d,c);
   end('Valve socket',31,49,36,white);
   end(compact?'Vertical union':'Valve collar',21,33,47,steel);
  }
  rod(mount,horizontal?'Bypass valve':'Valve',[0,-22,0],[0,22,0],42);
  stem('Valve stem',0,50,18);
  stem('Lever hub',44,58,24,color);
  const lever=new T.Group(),reach=horizontal?16:22;
  mount.add(lever);
  if(!open)lever.rotation.z=Math.PI/2;
  box(lever,horizontal?'Bypass handle':'Valve handle',[18,reach*2,12],[0,0,51],color);
  for(const dy of [-reach,reach])
   rod(lever,'Lever tip',[0,dy,45],[0,dy,57],18,color);
 }
 function purifier(model){
  // Only show the connection allowance. No guessed tap or waste endpoints.
  const layer=follow(model);
  for(const [x,y,c] of [[-38,117,0x188aca],[0,85,0xf8fafb],[38,53,0x727e89]]){
   rod(layer,'Rear connector',[x,y,-222.5],[x,y,-247.5],17,white);
   const path=new T.CurvePath(),a=point([x,y,-247.5]),b=point([x+30,y,-277.5]);
   path.add(new T.QuadraticBezierCurve3(a,point([x,y,-277.5]),b));
   path.add(new T.LineCurve3(b,point([105,y,-277.5])));
   mesh(layer,new T.TubeGeometry(path,32,.004,10,false),c,'Service tube stub');
  }
 }
 const rule=(root.FurnishProducts||require('../core/product-rules.js')).cabinetBuilder.sideHinge;
 function hinge(pivot,face,count){
  const {height,width}=face.userData.cabinetDoorSize;
  const sign=Math.sign(face.position.x),t=-2*face.position.z*1000;
  if(!count||!sign||height<rule.minHeight||width<rule.minWidth||t<rule.minThickness-1e-6||t>rule.maxThickness+1e-6)return;
  // Fixed shoe follows the carcass. Cup follows the live door pivot, including
  // animation. Link is a variable-length illustration, not four-bar kinematics.
  const links=[],fixed=follow(pivot.parent,()=>{
   pivot.updateWorldMatrix(true,false);
   for(const {arm,a,b} of links)span(arm,a,b.clone().applyMatrix4(pivot.matrix));
  }),leaf=follow(pivot);
  const origin=pivot.position.clone().multiplyScalar(1000);
  for(let i=0;i<count;i++){
   const y=rule.inset+i*(height-2*rule.inset)/(count-1);
   const x=sign*(t-1),cx=sign*22;
   const base=(u,v,w)=>[origin.x+x+sign*u,origin.y+y+v,origin.z-t+w];
   box(fixed,'Mounting plate',[5,48,45],base(2.5,0,-37)).userData.hingeFixed=true;
   box(fixed,'Soft close body',[17,18,59],base(13,0,-32),0x929ba3).userData.hingeFixed=true;
   for(const dy of [-16,16])rod(fixed,'Plate screw',base(5,dy,-37),base(7,dy,-37),7);
   rod(leaf,'35 mm cup',[cx,y,-t-3],[cx,y,-t+12.8],35);
   box(leaf,'Cup flange',[23,56,3],[cx,y,-t-1.5]);
   for(const dy of [-23,23])rod(leaf,'Cup screw',[cx,y+dy,-t-5],[cx,y+dy,-t-3],6,0x515a60);
   const a=point(base(14,0,-17)),b=point([cx,y,-t-6]);
   const arm=box(fixed,'Hinge link',[15,1000,12],[0,0,0]);
   links.push({arm,a,b});
  }
 }
 function collect(model,f,pipes,bypass,bay,mode){
  if(f.obj||f.pose3D)return;
  if(supportsFilter(f)&&model.userData.furnishAsset)filter(model,f,pipes,bypass,bay,mode);
  if(f.type==='water_purifier_mijia_1200g'&&f.w===163&&f.d===445&&(f.h??379)===379&&model.userData.waterPurifier)purifier(model);
 }
 function hinges(model,f){
  if(!f.kitchen&&f.cabinet?.version!==2)return;
  model.traverse(node=>{
   const {motion,sideHinges}=node.userData;
   if(motion?.kind!=='cabinetdoor'||motion.axis!=='y'||motion.section==='pegboardHatch')return;
   const face=node.children.find(o=>o.userData.cabinetDoorSize);
   if(face)hinge(node,face,sideHinges??(f.kitchen?rule.defaultCount:0));
  });
 }
 function cabinet(model,f){
  clear();hinges(model,f);update();
 }
 function update(){
  for(const {anchor,layer,update} of followers){
   let shown=true;
   for(let o=anchor;o;o=o.parent)if(!o.visible){shown=false;break;}
   layer.visible=shown;
   if(!shown)continue;
   anchor.updateWorldMatrix(true,false);
   layer.matrix.copy(anchor.matrixWorld);layer.matrixWorldNeedsUpdate=true;
   update?.();
  }
 }
 function clear(){
  followers.length=0;
  group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  group.clear();
 }
 function build(models,furniture,water=true,pipes=[],bypass=false,mode=null){
  clear();
  const items=new Map(furniture.map(f=>[f.id,f]));
  for(const model of models.children){
   const f=items.get(model.userData.fid);
   if(!f)continue;
   hinges(model,f);
   const bay=coveredBay(f,furniture);
   if(water||(bay&&mode==='screen'))collect(model,f,pipes,bypass,bay,mode||'screen');
  }
  update();
 }
 return {group,build,update,clear,cabinet};
}
const api={create,supportsFilter,coveredBay};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.FurnishSinkServices=api;
})(globalThis);
