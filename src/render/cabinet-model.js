/* Shared Three.js cabinet construction. box uses bottom-based vertical coordinates. */
(function(root){
// Stable authoring-site labels: keep existing labels when moving code; allocate new labels for new sites.
const syncIdentity=root.FurnishPartIdentity||(typeof require==='function'?require('../core/part-identity.js'):null);

 // All recipes use these production components, including the numeric board
 // recorder. Caller-owned sites keep exported part identities stable.
 function createComponents({THREE,C,f,c,box,options={},bodyColor,roundedBookcase,bookcase,frame=C.carcassFrame(f,c)}){
  const w=frame.width/1000,d=frame.depth/1000,t=frame.thickness/1000,split=frame.split===null?null:frame.split/1000,splitPairs=[];
  const add=(parent,W,H,D,x,y,z,shade=bodyColor)=>{
   if(split!==null&&H>2*t&&(W<=t+1e-8||D<=t+1e-8||Math.abs(z-D/2+d/2)<1e-8)&&y<split-1e-8&&y+H>split+1e-8){
    const outerSide=W<=t+1e-8&&Math.abs(Math.abs(x)-(w-t)/2)<1e-8,lowerTop=outerSide?split:split-t,upperBottom=outerSide?split:split+t;
    const lower=syncIdentity.produce('cabinet-stacked:lower',()=>box(W,lowerTop-y,D,shade,x,y,z)),upper=syncIdentity.produce('cabinet-stacked:upper',()=>box(W,y+H-upperBottom,D,shade,x,upperBottom,z));parent.add(lower,upper);splitPairs.push([lower,upper]);return lower;
   }
   const mesh=syncIdentity.produce("cabinet-model:site-1",()=>box(W,H,D,shade,x,y,z));
   // Same production board envelope feeds the numeric recorder. The render-only
   // edge easing remains inside that envelope; radius is a visual estimate.
   if(roundedBookcase&&mesh.geometry?.attributes){const r=Math.min(bookcase.edgeRadius/1000,W/4,H/4,D/4),s=new THREE.Shape();s.moveTo(-W/2+r,-H/2+r);s.lineTo(W/2-r,-H/2+r);s.lineTo(W/2-r,H/2-r);s.lineTo(-W/2+r,H/2-r);s.closePath();const geometry=new THREE.ExtrudeGeometry(s,{depth:D-2*r,bevelEnabled:true,bevelThickness:r,bevelSize:r,bevelSegments:3,steps:1});geometry.translate(0,0,-D/2+r);mesh.geometry.dispose();mesh.geometry=geometry;}
   if(roundedBookcase)mesh.userData.furnishBoardSize=[W,H,D];
   parent.add(mesh);return mesh;};
  const rearPanel=(parent,W,H,X,Y,site,metadata={},shade=bodyColor,kind='solid',rear)=>{
   const part=C.backPanelPart(f,{w:W*1000,h:H*1000,x:X*1000,bottom:Y*1000,kind,rear},c);if(!part)return;
   if(options.backCuts?.length){
    const cuts=options.backCuts.filter(v=>v.right>part.x-part.w/2+1e-6&&v.left<part.x+part.w/2-1e-6),levels=[part.bottom,...cuts.flatMap(v=>[v.bottom,v.top]).filter(y=>y>part.bottom+1e-6&&y<part.bottom+part.h-1e-6),part.bottom+part.h].sort((a,b)=>a-b);
    let first;for(let i=1;i<levels.length;i++){const lo=levels[i-1],hi=levels[i];if(hi-lo<1e-6||cuts.some(v=>v.remove&&(hi+lo)/2>v.bottom&&(hi+lo)/2<v.top))continue;const mesh=syncIdentity.produce(site+':band:'+i,()=>add(parent,part.w/1000,(hi-lo)/1000,part.d/1000,part.x/1000,lo/1000,part.z/1000,shade));Object.assign(mesh.userData,metadata,{cabinetBack:{kind,thickness:part.d}});first??=mesh;}return first;
   }
   const mesh=syncIdentity.produce(site,()=>add(parent,part.w/1000,part.h/1000,part.d/1000,part.x/1000,part.bottom/1000,part.z/1000,shade));Object.assign(mesh.userData,metadata,{cabinetBack:{kind,thickness:part.d}});return mesh;
  };
  const shelfFrame=(column,section='storage',shelf)=>shelf===undefined?C.depthLayout(f,column,c,section):C.shelfDepthLayout(f,column,shelf,c,section);
  const shelf=(parent,column,index,site,{width,x}={})=>{
   const part=C.shelfPart(f,column,index,c);if(width!==undefined)part.w=width*1000;if(x!==undefined)part.x=x*1000;if(options.shelfShape)Object.assign(part,options.shelfShape(column,index));
   const mesh=syncIdentity.produce(site,()=>add(parent,part.w/1000,part.h/1000,part.d/1000,part.x/1000,part.bottom/1000,part.z/1000));mesh.userData.cabinetShelf={column,shelf:index};return mesh;
  };
  const drawerFrame=depth=>{const v=C.drawerDepthLayout(f,depth*1000,c);return {depth:v.depth/1000,center:v.center/1000,rearCenter:v.rearCenter/1000};};
  const door=({pose,column,section,leaf,angle,site,color,glass=false,opacity=.32,roughness,faceSection=false})=>{
   const node=new THREE.Group();node.position.set(...pose.pivot.map(v=>v/1000));node.rotation[pose.axis]=angle?pose.sign*angle*Math.PI/180:0;
   node.userData.motion={kind:'cabinetdoor',column,section,leaf,axis:pose.axis,angle:pose.sign*C.maxDoorAngle(c,c.columns[column],section,leaf)*Math.PI/180};
   const face=syncIdentity.produce(site,()=>add(node,pose.width/1000,pose.height/1000,t,pose.localX/1000,pose.localBottom/1000,0,color));
   face.userData.cabinetDoorSize={width:pose.width,height:pose.height,leaf,section};if(faceSection)face.userData.cabinetSection=section;
   if(glass||options.doors==='ghost'){face.material=face.material.clone();Object.assign(face.material,{transparent:true,opacity:options.doors==='ghost'?.15:opacity,depthWrite:false});if(roughness!==undefined)face.material.roughness=roughness;face.userData.cabinetOwnMaterial=true;}
   return node;
  };
  const mountDoor=(parent,node,pose,part)=>{
   node.children.forEach(o=>o.position.z+=pose.localZ/1000);
   node.traverse(o=>{o.userData.cabinetPart={...part};if(options.doors==='ghost')o.userData.cabinetIgnorePick=true;});parent.add(node);return node;
  };
  const drawer=({column,depth,state,travel=depth*.7})=>{
   const node=new THREE.Group();node.position.z=state.open?travel*(state.extension??1):0;
   node.userData.motion={kind:'cabinetdrawer',column,section:'storage',axis:'z',travel,closedZ:0};return node;
  };
  const mountDrawer=(parent,node,part)=>{node.traverse(o=>o.userData.cabinetPart={...part});parent.add(node);return node;};
  const drawerBox=(node,{width,x,bottom,height,depth,sites,sideScope})=>{
   const parts=C.drawerBoxParts(f,{width:width*1000,x:x*1000,bottom:bottom*1000,height:height*1000,depth:depth*1000},c);
   const emit=part=>syncIdentity.produce(sites[part.role],()=>add(node,part.w/1000,part.h/1000,part.d/1000,part.x/1000,part.bottom/1000,part.z/1000)).userData.cabinetDrawerBoard=part.role;
   emit(parts[0]);
   for(const side of syncIdentity.items(sideScope,[['item-a',-1],['item-b',1]]))emit(parts.find(part=>part.role==='side'&&part.side===side));
   emit(parts.at(-1));
  };
  const handle=(parent,{kind='bar',site,x,y,z,vertical=false,width,barHeight=.15,depth=.025})=>{
   if(kind==='none')return;const knob=kind==='knob';
   const mesh=syncIdentity.produce(site,()=>add(parent,knob?.025:vertical?.012:width,knob?.025:vertical?barHeight:.012,knob?.025:depth,x,y,z,'#71685d'));
   mesh.userData.cabinetHardware=true;if(knob){mesh.geometry.dispose();mesh.geometry=new THREE.SphereGeometry(.0125,12,8);}return mesh;
  };
  const slidingTop=({parent,column,left,right,bayWidth,capHeight,base=0,state,cableGap=0,faceColor=bodyColor,faceInset=0,fullOverlay=true,faceLeft=left,faceRight=right})=>{
   const r=C.drawerMotionRules(),W=right-left-.002,H=capHeight,inner=H-base-2*t,node=new THREE.Group();node.position.set((left+right)/2,H-t,d/2+(state.open?d*r.travel*(state.extension??1):0));node.userData.motion={kind:'cabinetdrawer',column,section:'storage',axis:'z',travel:d*r.travel,closedZ:d/2};
   const rear=-d+cableGap,notch=Math.min(.12,W*.35),cut=cableGap?Math.min(.015,d*.05):0,shape=new THREE.Shape();shape.moveTo(-W/2,0);shape.lineTo(W/2,0);shape.lineTo(W/2,rear);shape.lineTo(notch/2+.015,rear);shape.lineTo(notch/2,rear+cut);shape.lineTo(-notch/2,rear+cut);shape.lineTo(-notch/2-.015,rear);shape.lineTo(-W/2,rear);shape.closePath();
   const face=syncIdentity.produce('cabinet-model:site-61',()=>add(node,W,t,d,0,0,-d/2));face.geometry.dispose();face.geometry=new THREE.ExtrudeGeometry(shape,{depth:t,bevelEnabled:false});face.geometry.rotateX(Math.PI/2);face.position.set(0,t,0);
   syncIdentity.produce('cabinet-model:site-62',()=>add(node,fullOverlay?faceRight-faceLeft-.002:bayWidth-.004,fullOverlay?H-t-base-faceInset-.002:inner,t,fullOverlay?(faceLeft+faceRight-left-right)/2:0,fullOverlay?base+faceInset+.001-(H-t):-inner,-t/2,faceColor)).userData.cabinetDrawerBoard='front';
   const depth=d-3*t,center=-d/2+t/2;
   for(const side of syncIdentity.items('cabinet-model.js:generator-35',[['item-a',-1],['item-b',1]]))syncIdentity.produce('cabinet-model:site-64',()=>add(node,t,Math.max(r.sideTop/1000,inner-r.sideTop/1000),depth,side*(bayWidth/2-t),-inner+r.sideLift/1000,center)).userData.cabinetDrawerBoard='side';
   node.traverse(o=>o.userData.cabinetPart={column,lid:true});parent.add(node);return node;
  };
  const complete=()=>{for(const [lower,upper]of splitPairs){const {furnishPartToken,furnishPartSource,furnishPartOrdinal,...metadata}=lower.userData;Object.assign(upper.userData,metadata);}};
  return {frame,board:add,rearPanel,shelf,shelfFrame,drawerFrame,door,mountDoor,drawer,mountDrawer,drawerBox,handle,slidingTop,complete};
 }

 function buildRaw(THREE,f,box,options={}){
  const Corner=root.FurnishCornerCabinet||(typeof require==='function'?require('../core/corner-cabinet-core.js'):null);if(Corner?.is(f))return buildRaw(THREE,Corner.derived(f),box,options);
  if(f.cabinet?.version===2){
   const B=root.FurnishCabinetBuilder||require('../core/cabinet-builder-core.js'),g=new THREE.Group();
   for(const p of B.derived(f)){
    const child=buildRaw(THREE,p.furniture,box,{...options,outlines:false,furniture:[],...B.shellOptions(p),skipPlinth:p.box.components.some(c=>c.kind==='plinth'&&c.support==='legs'),openBottomBase:p.box.components.some(c=>c.kind==='plinth'&&c.support==='legs')?B.baseHeight(p.box):undefined,sideCuts:[...(options.sideCuts??[]),...B.shellOptions(p).sideCuts],shelfShape:(i,j)=>B.shelfShape(p.box,p.maps[i].shelves[j]),drawerHandle:i=>p.maps[i].drawers?.handle});child.position.set(p.x/1000,p.y/1000,p.z/1000);
    const ds=p.box.components.filter(v=>v.kind==='divider').sort((a,b)=>a.at-b.at);
    child.traverse(o=>{const data=o.userData;if(!data)return;const part=data.cabinetPart,shelf=data.cabinetShelf,divider=data.cabinetDivider,local=part?.column??shelf?.column??divider?.column??data.cabinetBay?.column??0,map=p.maps[local];
     const component=shelf?map?.shelves[shelf.shelf]:part?part.drawer!==undefined?map?.drawers:map?.door:divider?ds[divider.divider]:data.cabinetTopClosure?p.box.components.find(v=>v.kind==='topClosure'):data.cabinetSection==='plinth'?p.box.components.find(v=>v.kind==='plinth'):null;
     if(data.motion?.kind==='cabinetdoor'&&component)data.sideHinges=component.hingeCount??(root.FurnishProducts||require('../core/product-rules.js')).cabinetBuilder.sideHinge.defaultCount;
     data.cabinetBuilder={boxId:p.box.id,...(component?{componentId:component.id,kind:component.kind}:{kind:'box'})};
     if(o.isMesh&&data.furnishPartToken){const scopes=JSON.parse(data.furnishPartToken).map(v=>v.replace(/column:(\d+)/g,(_,i)=>'bay:'+p.maps[Number(i)]?.bay).replace(/shelf:(\d+)/g,(_,i)=>'shelf:'+map?.shelves[Number(i)]?.id));data.furnishPartToken=JSON.stringify(['builder:'+p.box.id,'component:'+(component?.id??'shell'),...scopes]);}
     for(const [key,value]of Object.entries(data))if(value&&typeof value==='object'&&Number.isInteger(value.column))data[key]={...value,column:value.column+p.column};
     if(part?.drawer!==undefined&&component?.kind==='drawers')data.cabinetPart.componentId=component.id;
    });
    if(p.box.carcass===false||p.box.components.some(c=>c.profile)){const prune=n=>{n.children=n.children.filter(o=>{const id=o.userData?.cabinetBuilder?.componentId;return !o.isMesh||!(p.box.carcass===false&&!id||p.box.components.some(c=>c.id===id&&c.profile));});n.children.forEach(prune);};prune(child);}
    g.add(child);
    for(const part of B.trimParts(f).filter(v=>v.boxId===p.box.id)){const node=syncIdentity.produce('cabinet-builder:trim:'+part.boxId+':'+part.componentId,()=>box(part.w/1000,part.h/1000,part.d/1000,f.color,part.x/1000,part.bottom/1000,part.z/1000));node.userData.cabinetBuilder={boxId:part.boxId,componentId:part.componentId,kind:'trim'};node.userData.cabinetSideClosure=part.side;g.add(node);}
   }
   for(const part of B.detailParts(f)){
    const node=syncIdentity.produce(part.legacyIdentity?'board:'+part.boxId+':'+part.componentId:'builder-detail:'+part.boxId+':'+part.componentId+':'+part.role,()=>box(part.w/1000,part.h/1000,part.d/1000,part.color??f.color,part.x/1000,part.bottom/1000,part.z/1000));
    if(part.poly){const shape=new THREE.Shape();part.poly.forEach(([x,z],i)=>shape[i?'lineTo':'moveTo'](x/1000,z/1000));shape.closePath();node.geometry.dispose();node.geometry=new THREE.ExtrudeGeometry(shape,{depth:part.h/1000,bevelEnabled:false});node.geometry.rotateX(Math.PI/2);node.position.y=(part.bottom+part.h)/1000;}
    node.userData.cabinetBuilder={boxId:part.boxId,componentId:part.componentId,kind:part.kind};node.userData.cabinetServicePart=part.role;if(part.hardware)node.userData.cabinetOwnMaterial=true;g.add(node);
   }
   for(const part of B.foldParts(f)){if(options.doors==='hidden')continue;const shape=new THREE.Shape();part.poly.forEach(([x,z],i)=>shape[i?'lineTo':'moveTo'](x/1000,z/1000));shape.closePath();const node=syncIdentity.produce('cabinet-builder:fold:'+part.boxId+':'+part.componentId+':'+part.role,()=>box(.001,(part.top-part.bottom)/1000,.001,part.color,0,part.bottom/1000,0));node.geometry.dispose();node.geometry=new THREE.ExtrudeGeometry(shape,{depth:(part.top-part.bottom)/1000,bevelEnabled:false});node.geometry.rotateX(Math.PI/2);node.position.set(0,part.top/1000,0);node.userData.cabinetBuilder={boxId:part.boxId,componentId:part.componentId,kind:'foldDoor'};node.userData.cabinetPart={column:part.column,componentId:part.componentId,section:'foldDoor',leaf:part.leaf};node.userData.cabinetFoldDoor=true;node.userData.cabinetDoorSize={column:part.column,section:'foldDoor',leaf:part.leaf,width:part.role==='primary'?B.selection(f,node.userData.cabinetBuilder).component.primaryWidth:B.selection(f,node.userData.cabinetBuilder).component.secondaryWidth,height:part.top-part.bottom};if(options.doors==='ghost'){node.material=node.material.clone();node.material.transparent=true;node.material.opacity=.15;node.userData.cabinetIgnorePick=true;}g.add(node);}
   for(const part of B.railParts(f)){const node=syncIdentity.produce('cabinet-builder:rail:'+part.boxId+':'+part.componentId,()=>box(part.w/1000,part.h/1000,part.d/1000,'#b9bec1',part.x/1000,part.bottom/1000,part.z/1000));node.userData.cabinetBuilder={boxId:part.boxId,componentId:part.componentId,kind:'rail'};node.userData.cabinetHangingRod={componentId:part.componentId};g.add(node);}
   for(const part of B.zoneParts(f)){const node=syncIdentity.produce('cabinet-builder:zone:'+part.boxId+':'+part.componentId+':'+part.role,()=>box(part.w/1000,part.h/1000,part.d/1000,part.role==='light'?'#ffe4ab':(root.FurnishCabinet||require('../core/cabinet-core.js')).palette.body,part.x/1000,part.bottom/1000,part.z/1000));node.userData.cabinetBuilder={boxId:part.boxId,componentId:part.componentId,kind:part.kind,...(['lower','upper'].includes(part.role)?{board:part.role}:{})};node.userData.cabinetSection=part.role;if(part.role==='light'){node.material=node.material.clone();node.material.emissive=new THREE.Color('#ffe4ab');node.material.emissiveIntensity=.6;node.userData.cabinetOwnMaterial=true;}g.add(node);}
   for(const v of B.linearParts(f))syncIdentity.produce('cabinet-builder:linear:'+v.b.id+':'+v.p.id,()=>{
    const {row,p,b,bay,span,column,bottom}=v,group=new THREE.Group(),C=root.FurnishCabinet||require('../core/cabinet-core.js'),components=createComponents({THREE,C,f:row.furniture,c:row.furniture.cabinet,box,options,bodyColor:C.palette.body}),t=b.thickness/1000;
    group.position.set(row.x/1000,row.y/1000,row.z/1000);
    if(p.kind==='slidingTop')components.slidingTop({parent:group,column,left:span.left/1000,right:span.right/1000,bayWidth:bay.width/1000,capHeight:B.bodyHeight(b)/1000,base:B.baseHeight(b)/1000,state:p,cableGap:p.cableGap/1000,faceColor:B.drawerColor(f,p)});
    else{
     const width=(bay.width-(p.lanes-1)*b.thickness)/p.lanes,faceWidth=(span.right-span.left)/p.lanes,bodyHeight=p.height-p.boxTopInset;
     for(let lane=1;lane<p.lanes;lane++)syncIdentity.produce('cabinet-builder:drawer-divider:'+lane,()=>components.board(group,t,bodyHeight/1000,(b.d-b.thickness-b.backThickness)/1000,(bay.center+(lane-p.lanes/2)*(width+b.thickness))/1000,bottom/1000,(b.backThickness-b.thickness)/2000));
     for(let lane=0;lane<p.lanes;lane++)syncIdentity.produce('lane:'+lane,()=>{const x=(bay.center+(lane-(p.lanes-1)/2)*(width+b.thickness))/1000,frontX=(span.left+faceWidth*(lane+.5))/1000,node=components.drawer({column,depth:b.d/1000,state:B.drawerStates(p)[lane],travel:B.linearTravel(b,p)/1000});
      syncIdentity.produce('cabinet-builder:drawer-front',()=>components.board(node,(faceWidth-2)/1000,(p.height+p.frontTopOffset-p.frontBottomOffset-2)/1000,t,frontX,(bottom+p.frontBottomOffset+1)/1000,b.d/2000-t/2,B.drawerColor(f,p))).userData.cabinetDrawerBoard='front';
      components.drawerBox(node,{width:width/1000,x,bottom:bottom/1000,height:bodyHeight/1000,depth:b.d/1000,sites:{bottom:'cabinet-builder:drawer-bottom',side:'cabinet-builder:drawer-side',back:'cabinet-builder:drawer-back'},sideScope:'cabinet-builder:drawer-sides'});
      components.handle(node,{kind:p.handle,site:'cabinet-builder:drawer-handle',x:frontX,y:(bottom+(p.height+p.frontTopOffset+p.frontBottomOffset)/2)/1000,z:b.d/2000+.012,width:Math.min(.14,width*.0004)});components.mountDrawer(group,node,{column,drawer:0,lane,componentId:p.id});});
     if(p.innerTray){const q=p.innerTray,phase=p.open?(p.extension??1):0,innerPhase=q.open?Math.min(phase,q.extension):0,node=components.drawer({column,depth:b.d/1000,state:{open:innerPhase>0,extension:innerPhase},travel:B.linearTravel(b,p)/1000}),level=bottom+p.height-q.topInset-q.height;
      syncIdentity.produce('inner-tray',()=>{
       const R=(root.FurnishProducts||require('../core/product-rules.js')),r=R.cabinetService.innerTray,depth=C.drawerDepthLayout(row.furniture,b.d,row.furniture.cabinet),floor={x:bay.center,z:depth.center},W=bay.width-2*R.cabinetDrawerBox.sideClearance,D=depth.depth,t=r.wall;
       syncIdentity.produce('floor',()=>components.board(node,W/1000,t/1000,D/1000,floor.x/1000,level/1000,floor.z/1000,'#d4d2ca')).userData.cabinetInnerTrayFloor=true;
       for(const side of [-1,1])syncIdentity.produce('side:'+side,()=>components.board(node,t/1000,(q.height-t)/1000,D/1000,(floor.x+side*(W-t)/2)/1000,(level+t)/1000,floor.z/1000,'#d4d2ca'));
       for(const end of [-1,1])syncIdentity.produce('end:'+end,()=>components.board(node,(W-2*t)/1000,(q.height-t)/1000,t/1000,floor.x/1000,(level+t)/1000,(floor.z+end*(D-t)/2)/1000,'#d4d2ca'));
       for(let i=1;i<r.cells;i++)syncIdentity.produce('cutlery-divider:'+i,()=>components.board(node,r.divider/1000,Math.min(30,q.height-t)/1000,(D-2*t)/1000,(floor.x-W/2+W*i/r.cells)/1000,(level+t)/1000,floor.z/1000,'#d4d2ca'));
       node.userData.motion.section='innerTray';components.mountDrawer(group,node,{column,drawer:0,lane:0,componentId:p.id,innerTray:true,section:'innerTray'});
      });
     }
    }
    group.traverse(o=>{o.userData.cabinetBuilder={boxId:b.id,componentId:p.id,kind:p.kind,...(o.userData.cabinetPart?.innerTray?{innerTray:true}:{})};if(o.userData.cabinetPart)o.userData.cabinetPart={...o.userData.cabinetPart,componentId:p.id};if(o.userData.motion)o.userData.motion={...o.userData.motion,componentId:p.id};});g.add(group);return group;
   });
   for(const part of B.fronts(f).filter(part=>!B.selection(f,{boxId:part.boxId,componentId:part.componentId}).component?.profile)){
    const front=new THREE.Group();front.position.set(part.x/1000,part.y/1000,part.z/1000);
    if(options.doors!=='hidden'){
     const C=root.FurnishCabinet||require('../core/cabinet-core.js'),f=part.furniture,c=f.cabinet,col=c.columns[0],span=C.frontSpan(f,0,c),count=C.frontLeafCount(f,0,c),components=createComponents({THREE,C,f,c,box,options,bodyColor:f.color}),vertical=!C.verticalDoor(col.door);
     for(let leaf=0;leaf<count;leaf++)syncIdentity.produce('cabinet-builder:segment:'+part.boxId+':'+part.componentId+':'+part.section+':'+(part.leaves[leaf].id??leaf),()=>{
      const pose=C.doorPose(col.door,span.left,span.right,0,f.h,f.d/2-c.thickness/2,leaf,count,undefined,undefined,undefined,undefined,c.thickness),node=components.door({pose,column:0,section:'storage',leaf,angle:C.doorLeafAngle(c,col,leaf),site:'cabinet-builder:segment-face',color:C.frontColor(f,0,c),glass:col.finish==='glass',roughness:.15});
      components.handle(node,{kind:col.handle,site:'cabinet-builder:segment-handle',x:pose.localX/1000+(vertical?(pose.right?-1:1)*((pose.width+2)/2000-.04):0),y:pose.localBottom/1000+(vertical?f.h/2000:col.door==='up'?.04:pose.height/1000-.04),z:.025,vertical,...(part.kind==='multiDoor'?{barHeight:Math.min(.15,pose.height/1000*.6)}:{}),width:Math.min(.14,(f.w-2*c.thickness)/1000*.4)});
      components.mountDoor(front,node,pose,{column:0,leaf,section:part.section,...(part.leaves[leaf].id?{leafId:part.leaves[leaf].id}:{})});return node;
     });
    }
    front.traverse(o=>{const data=o.userData;if(!data)return;
     if(data.motion?.kind==='cabinetdoor')data.sideHinges=B.selection(f,part).component.hingeCount??(root.FurnishProducts||require('../core/product-rules.js')).cabinetBuilder.sideHinge.defaultCount;
     data.cabinetBuilder={boxId:part.boxId,componentId:part.componentId,kind:part.kind,...(data.cabinetPart?.leafId?{leafId:data.cabinetPart.leafId,segmentId:part.section}:{})};if(data.cabinetPart)data.cabinetPart={...data.cabinetPart,column:part.column,section:part.section,componentId:part.componentId};if(data.motion)data.motion={...data.motion,column:part.column,section:part.section};if(data.cabinetDoorSize)data.cabinetDoorSize={...data.cabinetDoorSize,section:part.section};if(o.isMesh&&data.furnishPartToken)data.furnishPartToken=JSON.stringify(['builder:'+part.boxId,'component:'+part.componentId,'section:'+part.section,...JSON.parse(data.furnishPartToken)]);});g.add(front);
   }
   const ProfileModel=root.FurnishCabinetProfileModel||(typeof require==='function'?require('./cabinet-profile-model.js'):null);if(f.cabinet.boxes.some(b=>b.components.some(p=>p.profile)))g.add(ProfileModel.build(THREE,f,box,{options}));
   g.traverse(o=>{const pick=o.userData?.cabinetBuilder;if(!o.isMesh||!pick?.componentId||o.userData.cabinetDrawerBoard!=='front'||!o.material?.clone||!o.material.color?.set)return;const p=B.selection(f,pick).component;if(B.drawerAppearance(p)&&(p.color!==undefined||p.finish!==undefined)){o.material=o.material.clone();o.material.color.set(B.drawerColor(f,p));o.userData.cabinetOwnMaterial=true;}});
   g.traverse(o=>{const pick=o.userData?.cabinetBuilder;if(!o.isMesh||!pick?.componentId||o.userData.cabinetServicePart?.match(/^(leg|clip)-/))return;const p=B.selection(f,pick).component;if(B.isPlinth(p)&&p.color&&o.material?.clone&&o.material.color?.set){o.material=o.material.clone();o.material.color?.set?.(p.color);o.userData.cabinetOwnMaterial=true;}});
   g.traverse(o=>{const pick=o.userData?.cabinetBuilder;if(!o.isMesh||!B.shelfRemovable(f,pick))return;o.userData.cabinetRemovable=true;o.userData.cabinetIgnoreCollision=B.shelfCollisionIgnored(f,pick);o.material=o.material.clone();Object.assign(o.material,{transparent:true,opacity:(root.FurnishProducts||require('../core/product-rules.js')).cabinetBuilder.horizontal.ghostOpacity,depthWrite:false});if(options.removableHints)o.material.color.set('#7c3aed');o.userData.cabinetOwnMaterial=true;o.castShadow=false;});
   // Finish once after every component has been assembled. Otherwise only the
   // native carcass shelves get contours and the other boards blend into their
   // neighbours. Keep the same structural contours in preview and normal scenes;
   // handles and light strips retain their own appearance. Explicit false is
   // used by the numeric board recorder and requests plain geometry.
   if(options.outlines!==false)g.traverse(o=>{
    if(!o.isMesh)return;
    const data=o.userData,accessory=data.cabinetPart&&!data.cabinetDoorSize&&!data.cabinetDrawerBoard&&!data.cabinetPart.lid;
    if(accessory||data.cabinetSection==='light'||data.cabinetSmoothSide)return;
    const hint=options.removableHints&&data.cabinetRemovable,dashed=hint&&data.cabinetIgnoreCollision,Material=dashed?THREE.LineDashedMaterial:THREE.LineBasicMaterial;
    const edge=new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry),new Material({color:hint?0x7c3aed:0x493b2d,transparent:true,opacity:hint?1:data.cabinetRemovable ? .2 : data.cabinetIgnorePick ? .15 : .65,...(dashed?{dashSize:.025,gapSize:.015}:{})}));if(dashed)edge.computeLineDistances();
    edge.userData.cabinetOwnMaterial=true;edge.userData.cabinetOutline=true;edge.raycast=()=>{};o.add(edge);
   });
   return g;
  }

  if(f.laundryFloorOpen)options={...options,floorOpen:true};
  const C=root.FurnishCabinet||(typeof require==='function'?require('../core/cabinet-core.js'):null),c=C.config(f),frame=C.carcassFrame(f,c),h=frame.height/1000,w=frame.width/1000,d=frame.depth/1000,t=frame.thickness/1000,p=frame.plinth/1000,g=new THREE.Group(),color=f.color||C.palette.front;
  if(c.tiers){
   for(const part of C.tierParts(f)){
    const child=syncIdentity.produce('cabinet-tier:'+part.key,()=>buildRaw(THREE,part.furniture,box,{...options,furniture:[],sideCuts:[]}));child.position.set(part.x/1000,part.bottom/1000,part.z/1000);
    child.traverse(o=>{if(o.userData.cabinetPart)o.userData.cabinetPart={...o.userData.cabinetPart,tier:part.key};o.userData.cabinetTier=part.key;});g.add(child);
   }
   const panels=C.endPanels(c);for(const side of ['left','right'])if(panels[side]){const size=panels[side]/1000,node=syncIdentity.produce('cabinet-tier:end-panel:'+side,()=>box(size,h,d,color,(side==='left'?-1:1)*(w-size)/2,0,0));node.userData.cabinetEndPanel=side;g.add(node);}
   for(const part of C.sideClosureParts(f,c)){const node=syncIdentity.produce('cabinet-tier:closure:'+part.tier+':'+part.side,()=>box(part.w/1000,part.h/1000,part.d/1000,color,part.x/1000,part.bottom/1000,part.z/1000));node.userData.cabinetSideClosure=part.side;g.add(node);}
   return g;
  }
  const assembly=C.pegboardParts(f,c),hasUpper=assembly?.upper!==false,hasLower=assembly?.lower!==false;
  const bookcase=(root.FurnishProducts||(typeof require==='function'?require('../core/product-rules.js'):null))?.definition('bookshelf_yeswood_y52y09')?.bookcase,roundedBookcase=!!bookcase&&c.template===bookcase.template;
  const entryStyle=C.doorOverlay(f,c)!=='inset',faceInset=C.frontInset(f,c)/1000,wood=roundedBookcase?color:C.palette.body,bodyColor=wood,shared=C.sharedSides(f,options.furniture||[]),bodyDepth=frame.bodyDepth/1000,bodyZ=frame.bodyCenter/1000;
  const components=createComponents({THREE,C,f,c,box,options,bodyColor,roundedBookcase,bookcase,frame}),{board:add,rearPanel,shelfFrame,drawerFrame}=components;
  const closure=C.topClosure(c),panels=C.endPanels(c),composition=C.assemblyLayout(f,c);
  if(!options.skipSideClosures)for(const part of C.sideClosureParts(f,c)){
   const shade=C.sideClosureColor(f,part.column,c);
   const strip=syncIdentity.produce('cabinet-side-closure:'+part.side+':'+part.index,()=>add(g,part.w/1000,part.h/1000,part.d/1000,part.x/1000,part.bottom/1000,part.z/1000,shade));
   strip.userData.cabinetSideClosure=part.side;strip.userData.cabinetBay={column:part.column};
  }
  if(closure.height&&!options.skipTopClosure){
   for(const part of C.topClosureParts(f,c)){
    const column=part.column;
    const face=c.columns[column],shade=face.doorColor||(face.finish==='wood'?wood:color);
    const strip=syncIdentity.produce('cabinet-top-closure:'+part.kind+':'+column,()=>add(g,part.w/1000,part.h/1000,part.d/1000,part.x/1000,part.bottom/1000,part.z/1000,shade));
    strip.userData.cabinetTopClosure=true;strip.userData.cabinetClosureKind=part.kind;strip.userData.cabinetBay={column};
   }
  }
  if(c.boxConstruction==='independent'||C.hasLocalPlinth(c)){
   for(const part of C.boxParts(f,composition)){
    const child=syncIdentity.produce('cabinet-independent:box:'+part.column,()=>buildRaw(THREE,part.furniture,box,{...options,plinthProfile:part.plinthProfile,furniture:[],sideCuts:[],skipTopClosure:true,skipSideClosures:true}));
    child.position.x=part.center/1000;
    child.traverse(o=>{for(const [key,value] of Object.entries(o.userData))if(value&&typeof value==='object'&&Number.isInteger(value.column))o.userData[key]={...value,column:part.column+value.column,...(Number.isInteger(value.divider)?{divider:part.column+value.divider}:{})};if(o.userData.cabinetSide==='left'&&part.column>0)o.userData.cabinetDivider={divider:part.column-1,column:part.column-1};if(o.userData.cabinetSide==='right'&&part.column+part.count<c.columns.length)o.userData.cabinetDivider={divider:part.column+part.count-1,column:part.column+part.count-1};});
    g.add(child);
   }
   for(const side of ['left','right'])if(panels[side]){
    const thickness=panels[side]/1000,sign=side==='left'?-1:1;
    const panel=syncIdentity.produce('cabinet-independent:end-panel:'+side,()=>add(g,thickness,C.height(f)/1000,d,sign*(w-thickness)/2,0,0,C.frontColor(f,side==='left'?0:c.columns.length-1,c)));
    panel.userData.cabinetEndPanel=side;panel.userData.cabinetBay={column:side==='left'?0:c.columns.length-1};
   }
   return g;
  }
  const nominalBays=composition.compartments.map(part=>part.clear),faceSpan=i=>{const span=C.frontSpan(f,i,c);return {left:span.left/1000,right:span.right/1000};};
  const cuts=options.sideCuts||C.sideOpenings(f,options.furniture||[]);
  const finishes=C.joinedSideFinishes(f,options.furniture||[]);
  if(c.sideboard){
   const s=c.sideboard,bays=C.layout(f),base=s.baseHeight/1000,ct=s.counterThickness/1000,niche=base+ct,display=niche+s.nicheHeight/1000,upper=display+s.displayHeight/1000,ld=s.lowerDepth/1000,ud=s.upperDepth/1000,back=-d/2;
   const rearOf=section=>c.sideboard.placements?(root.FurnishCabinetAssembly||require('../core/cabinet-assembly-core.js')).sideboardPart(f,section,c).rear/1000:back;
   const storage=bays.filter((_,i)=>!c.columns[i].fridgeBay),left=storage[0].left/1000-t,right=(storage.at(-1).left+storage.at(-1).width)/1000+t,W=right-left,X=(left+right)/2;
   const backLeft=left+(c.columns[0].fridgeBay?t:0),backRight=right-(c.columns.at(-1).fridgeBay?t:0);
   // Continuous counter and open working space: no vertical partitions in the niche.
   for(const [y,H,D,section] of syncIdentity.items("cabinet-model.js:generator-1",[["item-a",[p,t,ld,'bottom']],["item-b",[base-t,t,ld,'baseTop']],["item-c",[base,ct,ld,'counter']],["item-d",[display,t,ud,'displayBottom']],["item-e",[upper,t,ud,'displayTop']],["item-f",[h-t,t,ud,'top']]])){
    // Structural boards stop at the same front plane as the sides. Only the
    // worktop spans the full nominal depth; doors occupy the front panel band.
    const boardDepth=section==='counter'?D:D-t;
    // The shared refrigerator-side panel already occupies the end of the upper top.
    const top=section==='top',board=syncIdentity.produce("cabinet-model:site-2",()=>add(g,top?backRight-backLeft:W,H,boardDepth,top?(backLeft+backRight)/2:X,y,rearOf(['displayBottom','displayTop','top'].includes(section)?'upper':'lower')+boardDepth/2));board.userData.cabinetSection=section;
    const control=C.structuralBoards(f).find(b=>b.section===section);if(control)board.userData.cabinetInspect={kind:'structure',column:control.column,section};
   }
   if(p)syncIdentity.produce("cabinet-model:site-3",()=>add(g,W,p,ld-.025,X,0,rearOf('lower')+(ld-.025)/2));
   rearPanel(g,backRight-backLeft,s.nicheHeight/1000,(backLeft+backRight)/2,niche,'cabinet-model:site-4',{cabinetSection:'operationBack'},bodyColor,'solid',rearOf('lower')*1000);
   for(const [y,D] of syncIdentity.items("cabinet-model.js:generator-2",[["item-a",[display,ud]],["item-b",[upper,ud]]])){
    const led=syncIdentity.produce("cabinet-model:site-5",()=>add(g,W-2*t,.004,.012,X,y+.008,rearOf('upper')+D-t-.014,'#ffe4ab'));led.material=led.material.clone();led.material.emissive=new THREE.Color('#ffe4ab');led.material.emissiveIntensity=.7;led.userData.cabinetOwnMaterial=true;led.userData.cabinetSection='led';
   }
   const door=(col,i,bottom,top,D,section,glass=false,span)=>{
    const kind=glass?C.displayDoor(col):col.door;if(kind==='none'||options.doors==='hidden')return;
    if(!glass&&c.topClosure&&Math.abs(top-h)<1e-8)top=C.topDoorLimit(f,c)/1000+faceInset;
    const nominal=span||bays[i],adjusted=!glass&&c.doorOverlay!==undefined?C.frontSpan(f,i,c):null,bay=adjusted?{left:adjusted.left,width:adjusted.right-adjusted.left}:nominal,count=kind==='double'?2:1,cw=bay.width/1000,leaf=cw/count;
    if(!glass&&c.doorOverlay!==undefined){bottom+=faceInset;top-=faceInset;}
    for(let j of syncIdentity.range("cabinet-model.js:generator-3",0,count,1,false)){
     const pose=C.doorPose(kind,bay.left,bay.left+bay.width,bottom*1000,top*1000,(rearOf(section)+D-t/2)*1000,j,count,C.doorPairing(col),C.doorSingleHinge(col,kind),glass?undefined:col.doorLayout,undefined,c.thickness),local=pose.localX/1000,localBottom=pose.localBottom/1000;
     const pivot=components.door({pose,column:i,section,leaf:j,angle:glass?C.displayAngle(c,col,j):C.doorAngle(c,col,section,j),site:'cabinet-model:site-6',color:glass?'#b3c5c8':col.doorColor||(col.finish==='wood'?wood:color),glass:glass||col.finish==='glass',opacity:.28,roughness:.12,faceSection:true});
     if(glass){for(const y of syncIdentity.items("cabinet-model.js:generator-4",[["item-a",localBottom],["item-b",localBottom+pose.height/1000-.018]]))syncIdentity.produce("cabinet-model:site-7",()=>add(pivot,leaf-.002,.018,t+.002,local,y,0,'#333738'));for(const sign of syncIdentity.items("cabinet-model.js:generator-5",[["item-a",-1],["item-b",1]]))syncIdentity.produce("cabinet-model:site-8",()=>add(pivot,.018,pose.height/1000,t+.002,local+sign*(leaf/2-.01),localBottom,0,'#333738'));}
     else if(col.handle!=='none'){const vertical=!C.verticalDoor(kind);components.handle(pivot,{kind:col.handle,site:'cabinet-model:site-9',vertical,width:.12,barHeight:.12,depth:.018,x:vertical?local+(pose.right?-1:1)*(leaf/2-.04):local,y:localBottom+(vertical?(top-bottom)/2:kind==='up'?.04:pose.height/1000-.04),z:.012});}
     components.mountDoor(g,pivot,pose,{column:i,section,leaf:j});
    }
   };
   syncIdentity.each("cabinet-model.js:generator-6",bays,(bay,i)=>{
    const col=c.columns[i],cw=bay.width/1000,x=bay.center/1000,drawerY=base-col.drawers.reduce((n,d)=>n+d.height,0)/1000;
    if(col.fridgeBay){
     const fh=s.fridgeHeight/1000,fd=(s.fridgeDepth??f.d)/1000,fz=rearOf('fridge')+fd/2;
     // Floor and rear remain clear for a separately placed refrigerator.
     // Keep the refrigerator surround, but reserve the upper door's thickness
     // above its floor. Full-depth upper boards otherwise intersect closed doors.
     const upperBase=fh+t,upperDepth=fd-t,upperZ=rearOf('fridge')+upperDepth/2;
     for(const sign of syncIdentity.items("cabinet-model.js:generator-7",[["item-a",-1],["item-b",1]])){
      syncIdentity.produce("cabinet-model:site-10",()=>add(g,t,upperBase,fd,x+sign*(cw/2+t/2),0,fz));
      const side=syncIdentity.produce('cabinet-fridge-upper:side',()=>add(g,t,h-upperBase,upperDepth,x+sign*(cw/2+t/2),upperBase,upperZ));side.userData.cabinetBay={column:i};
     }
     const ceiling=syncIdentity.produce("cabinet-model:site-11",()=>add(g,cw,t,fd,x,fh,fz));ceiling.userData.cabinetSection='fridgeCeiling';ceiling.userData.cabinetInspect={kind:'structure',column:i,section:'fridgeCeiling'};syncIdentity.produce("cabinet-model:site-12",()=>add(g,cw,t,upperDepth,x,h-t,upperZ));
     rearPanel(g,cw,h-fh-2*t,x,fh+t,'cabinet-model:site-13',{cabinetBay:{column:i}},bodyColor,'solid',rearOf('fridge')*1000);syncIdentity.produce("cabinet-model.js:generator-call-1",()=>door(col,i,fh+t,h,fd,'fridgeUpper'));
    }else{
     for(const [bottom,top,D] of syncIdentity.items("cabinet-model.js:generator-8",[["item-a",[p+t,base-t,ld]],["item-b",[display+t,upper,ud]],["item-c",[upper+t,h-t,ud]]])){
      if(bottom!==display+t)rearPanel(g,cw,top-bottom,x,bottom,'cabinet-model:site-14',{cabinetBay:{column:i}},bodyColor,'solid',rearOf(bottom===p+t?'lower':'upper')*1000);
      for(const sign of syncIdentity.items("cabinet-model.js:generator-9",[["item-a",-1],["item-b",1]])){
       const neighbor=i+(sign<0?-1:1);if(sign>0&&neighbor<bays.length&&!c.columns[neighbor].fridgeBay)continue;
       if(neighbor>=0&&neighbor<bays.length&&c.columns[neighbor].fridgeBay)continue;
       if(bottom===display+t&&neighbor>=0&&neighbor<bays.length&&C.sideboardDisplayGroups(f).some(group=>group.columns.includes(i)&&group.columns.includes(neighbor)))continue;
       const mesh=syncIdentity.produce("cabinet-model:site-15",()=>add(g,t,top-bottom,D-t,x+sign*(cw/2+t/2),bottom,rearOf(bottom===p+t?'lower':'upper')+(D-t)/2));if(neighbor>=0&&neighbor<bays.length)mesh.userData.cabinetDivider={divider:i-1,column:i-1};else mesh.userData.cabinetSide=sign<0?'left':'right';
      }
     }
     if(col.drawers.length){
      syncIdentity.produce("cabinet-model:site-16",()=>add(g,cw,t,shelfFrame(i,'lower').shelfDepth/1000,x,drawerY-t,shelfFrame(i,'lower').shelfCenter/1000)).userData.cabinetSection='drawerSeparator';
      syncIdentity.produce("cabinet-model:site-17",()=>add(g,cw,.012,.008,x,drawerY-.012,rearOf('lower')+ld-t+.004,'#71685d')).userData.cabinetSection='drawerGrip';
      const dh=col.drawers[0].height/1000,lanes=C.drawerCount(col),span=faceSpan(i);
      for(let lane of syncIdentity.range("cabinet-model.js:generator-10",1,lanes,1,false))syncIdentity.produce("cabinet-model:site-18",()=>add(g,t,dh-t,shelfFrame(i,'lower').shelfDepth/1000,x+(lane-lanes/2)*(cw+t)/lanes,drawerY,shelfFrame(i,'lower').shelfCenter/1000)).userData.cabinetDrawerDivider=true;
      for(let lane of syncIdentity.range("cabinet-model.js:generator-11",0,lanes,1,false)){
       const laneW=(cw-(lanes-1)*t)/lanes,laneX=x+(lane-(lanes-1)/2)*(laneW+t),faceW=(span.right-span.left)/lanes,faceX=span.left+faceW*(lane+.5),state=C.drawerState(col.drawers[0],lane),node=components.drawer({column:i,depth:ld,state}),faceColor=col.doorColor||(col.finish==='wood'?wood:color),bodyH=dh-t;
       syncIdentity.produce("cabinet-model:site-19",()=>add(node,faceW-.002,bodyH-.002,t,faceX,drawerY+.001,rearOf('lower')+ld-t/2,faceColor)).userData.cabinetDrawerBoard='front';
       components.drawerBox(node,{width:laneW,x:laneX,bottom:drawerY,height:bodyH,depth:ld,sites:{bottom:'cabinet-model:site-20',side:'cabinet-model:site-21',back:'cabinet-model:site-22'},sideScope:'cabinet-model.js:generator-12'});
       if(col.handle!=='none')components.handle(node,{kind:col.handle,site:'cabinet-model:site-23',width:Math.min(.14,faceW*.4),depth:.018,x:faceX,y:drawerY+bodyH*.7,z:rearOf('lower')+ld-.009});
       components.mountDrawer(g,node,{column:i,drawer:0,lane});
      }
     }
     syncIdentity.produce("cabinet-model.js:generator-call-2",()=>door(col,i,p,drawerY-(col.drawers.length?.012:0),ld,'lower'));syncIdentity.produce("cabinet-model.js:generator-call-3",()=>door(col,i,upper,h,ud,'upper'));
    }
    syncIdentity.each("cabinet-model.js:generator-13",col.shelves,(y,j)=>components.shelf(g,i,j,'cabinet-model:site-24',{width:cw,x}),(item,slot)=>item?.partId||"shelf:"+slot);
   },(_,column)=>"column:"+column);
   for(const group of syncIdentity.records("cabinet-model.js:generator-14",C.sideboardDisplayGroups(f))){rearPanel(g,group.width/1000,upper-display-t,(group.left+group.width/2)/1000,display+t,'cabinet-model:site-25',{cabinetBay:{column:group.column}},bodyColor,'solid',rearOf('upper')*1000);syncIdentity.produce("cabinet-model.js:generator-call-4",()=>door(c.columns[group.column],group.column,display,upper,ud,'display',true,group));}
   if(options.outlines)g.traverse(o=>{if(o.isMesh){const edge=new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry),new THREE.LineBasicMaterial({color:0x493b2d,transparent:true,opacity:.9}));edge.userData.cabinetOwnMaterial=true;o.add(edge);}});
   return g;
  }
  // Split only the affected rectangle, retaining boards around a partial-depth hole.
  const sideBoard=(side,W,H,D,x,y,z,shade=bodyColor)=>{
   if(assembly?.[side]===false)return [];
   const joint=shared.find(v=>v.side===side);if(joint&&!joint.owner)return [];
   // Keep a wood rear edge inside each opening so adjacent backboards meet.
   // Removing the entire depth exposed a white slit between two cabinet backs.
   const relevant=cuts.filter(cut=>cut.side===side).map(cut=>({...cut,back:cut.back+c.thickness,bottom:cut.bottom-(joint?.owner?c.thickness:0),top:cut.top+(joint?.owner?c.thickness:0)})),ys=[y,y+H],zs=[z-D/2,z+D/2];
   const sideFinishes=finishes.filter(v=>v.side===side);for(const finish of sideFinishes)for(const value of [finish.bottom/1000,finish.top/1000])if(value>y&&value<y+H)ys.push(value);
   for(const cut of relevant){for(const value of [cut.bottom/1000,cut.top/1000])if(value>y&&value<y+H)ys.push(value);for(const value of [cut.back/1000,cut.front/1000])if(value>z-D/2&&value<z+D/2)zs.push(value);}
   ys.sort((a,b)=>a-b);zs.sort((a,b)=>a-b);const parts=[];
   for(let i of syncIdentity.range("cabinet-model.js:generator-15",0,ys.length-1,1,false))for(let j of syncIdentity.range("cabinet-model.js:generator-16",0,zs.length-1,1,false)){const cy=(ys[i]+ys[i+1])/2,cz=(zs[j]+zs[j+1])/2;if(ys[i+1]-ys[i]<1e-8||zs[j+1]-zs[j]<1e-8||relevant.some(v=>cy>=v.bottom/1000&&cy<=v.top/1000&&cz>=v.back/1000&&cz<=v.front/1000))continue;const rearEdge=relevant.some(v=>cy>=v.bottom/1000&&cy<=v.top/1000&&cz<v.back/1000&&cz>=(v.back-c.thickness)/1000),joinedWood=sideFinishes.some(v=>cy>=v.bottom/1000&&cy<=v.top/1000),mesh=syncIdentity.produce("cabinet-model:site-26",()=>add(g,W,ys[i+1]-ys[i],zs[j+1]-zs[j],x,ys[i],cz,rearEdge||joinedWood?wood:shade));mesh.userData.cabinetSide=side;if(joint)mesh.userData.cabinetSharedSide=true;if(rearEdge)mesh.userData.cabinetNicheRearEdge=true;parts.push(mesh);}return parts;
  };
  if(c.entry){
   const e=c.entry,shoe=p+e.shoeHeight/1000,lower=shoe+e.lowerHeight/1000,upper=lower+e.nicheHeight/1000,bays=C.layout(f);
   for(const joint of shared){const bay=bays[joint.side==='left'?0:bays.length-1];bay.width+=c.thickness;if(joint.side==='left')bay.left-=c.thickness;bay.center=bay.left+bay.width/2;}
   const interiorLeft=-w/2+(shared.some(v=>v.side==='left')?0:t),interiorRight=w/2-(shared.some(v=>v.side==='right')?0:t),interiorWidth=interiorRight-interiorLeft,interiorX=(interiorRight+interiorLeft)/2;
   // Zero-plinth shoe bays open directly onto the finished floor.
   const shoeBase=p?p+t:0;
   if(p){syncIdentity.produce("cabinet-model:site-27",()=>add(g,w,p,d-(options.plinthProfile?.inset??40)/1000,0,0,-(options.plinthProfile?.inset??40)/2000,wood));syncIdentity.produce("cabinet-model:site-28",()=>add(g,w,t,bodyDepth,0,p,bodyZ));}syncIdentity.produce("cabinet-model:site-29",()=>add(g,w,t,bodyDepth,0,h-t,bodyZ));
   for(const [side,sign] of syncIdentity.items("cabinet-model.js:generator-17",[["item-a",['left',-1]],["item-b",['right',1]]]))syncIdentity.produce("cabinet-model.js:generator-call-5",()=>sideBoard(side,t,h-t-shoeBase,bodyDepth,sign*(w/2-t/2),shoeBase,bodyZ));
   const extra=side=>Math.max(0,...finishes.filter(v=>v.side===side).map(v=>v.gap))/1000,edge=side=>{const common=shared.some(v=>v.side===side),open=e.openSide===side||e.openSide==='both';return open?t+extra(side)+(common?t:0):common?t:0;},leftEdge=edge('left'),rightEdge=edge('right');
   for(const level of syncIdentity.items("cabinet-model.js:generator-18",[["item-a",p+e.shoeHeight/2000],["item-b",shoe],["item-c",lower],["item-d",upper+t]].filter(([key])=>key!=="item-a"||C.entryShoeShelf(c)))){const niche=level===lower||level===upper+t,counter=level===lower;const shelf=syncIdentity.produce("cabinet-model:site-30",()=>add(g,niche?w-2*t+leftEdge+rightEdge:interiorWidth,t,shelfFrame(0,counter?'niche':level===upper+t?'upper':'lower').shelfDepth/1000,niche?(rightEdge-leftEdge)/2:interiorX,level-t,shelfFrame(0,counter?'niche':level===upper+t?'upper':'lower').shelfCenter/1000,wood));if(niche)shelf.userData.cabinetNicheSurface=counter?'counter':'ceiling';const section=level===shoe?'entryLowerBase':counter?'entryCounter':level===upper+t?'entryUpperBase':null;if(section)shelf.userData.cabinetInspect={kind:'structure',column:0,section};}
   rearPanel(g,interiorWidth,e.nicheHeight/1000,interiorX,lower,'cabinet-model:site-31',{},wood);
   rearPanel(g,interiorWidth,shoe-shoeBase,interiorX,shoeBase,'cabinet-model:site-32',{},wood);
   const led=syncIdentity.produce("cabinet-model:site-33",()=>add(g,w-2*t,.004,.012,0,upper-.01,d/2-t-.012,'#ffe4ab'));led.material=led.material.clone();led.material.emissive=new THREE.Color('#ffe4ab');led.material.emissiveIntensity=.6;led.userData.cabinetOwnMaterial=true;
   syncIdentity.each("cabinet-model.js:generator-19",c.columns,(col,i)=>{
    const bay=bays[i],cw=bay.width/1000,x=bay.center/1000,drawerY=lower-col.drawers.reduce((n,v)=>n+v.height,0)/1000,faceColor=col.doorColor||(col.finish==='wood'?wood:color==='#d5c4bb'?'#f3f1ec':color),span=faceSpan(i),faceW=span.right-span.left,faceX=(span.left+span.right)/2;
    const handle=(parent,X,Y,Z,vertical=false)=>components.handle(parent,{kind:col.handle||'bar',site:'cabinet-model:site-34',x:X,y:Y,z:Z,vertical,width:Math.min(.14,faceW*.4)});
    for(const [bottom,top] of syncIdentity.items("cabinet-model.js:generator-20",[["item-a",[shoe,lower-t]],["item-b",[upper+t,h-t]]]))rearPanel(g,cw,top-bottom,x,bottom,'cabinet-model:site-35',{cabinetBay:{column:i}});
    if(i)for(const [bottom,top] of syncIdentity.items("cabinet-model.js:generator-21",[["item-a",[shoe,lower-t]],["item-b",[upper+t,h-t]]]))syncIdentity.produce("cabinet-model:site-36",()=>add(g,t,top-bottom,shelfFrame(i,'lower').shelfDepth/1000,bay.left/1000-t/2,bottom,shelfFrame(i,'lower').shelfCenter/1000)).userData.cabinetDivider={divider:i-1,column:i-1};
    syncIdentity.each("cabinet-model.js:generator-22",col.shelves,(y,j)=>components.shelf(g,i,j,'cabinet-model:site-37',{width:cw,x}),(item,slot)=>item?.partId||"shelf:"+slot);
    let y=drawerY;const lanes=C.drawerCount(col);for(let lane of syncIdentity.range("cabinet-model.js:generator-23",1,lanes,1,false))if(col.drawers.length)syncIdentity.produce("cabinet-model:site-38",()=>add(g,t,lower-drawerY-t,shelfFrame(i,'lower').shelfDepth/1000,x+(lane-lanes/2)*(cw+t)/lanes,drawerY,shelfFrame(i,'lower').shelfCenter/1000)).userData.cabinetDrawerDivider=true;syncIdentity.each("cabinet-model.js:generator-24",col.drawers,(drawer,j)=>{const dh=drawer.height/1000;for(let lane of syncIdentity.range("cabinet-model.js:generator-25",0,lanes,1,false)){const cw=(bay.width/1000-(lanes-1)*t)/lanes,x=bay.center/1000+(lane-(lanes-1)/2)*(cw+t),faceW=(span.right-span.left)/lanes,faceX=span.left+faceW*(lane+.5),state=C.drawerState(drawer,lane),bodyH=dh-(j===col.drawers.length-1?t:0),node=components.drawer({column:i,depth:d,state});
     syncIdentity.produce("cabinet-model:site-39",()=>add(node,faceW-.002,bodyH-.002,t,faceX,y+.001,d/2-t/2,faceColor)).userData.cabinetDrawerBoard='front';
     components.drawerBox(node,{width:cw,x,bottom:y,height:bodyH,depth:d,sites:{bottom:'cabinet-model:site-40',side:'cabinet-model:site-41',back:'cabinet-model:site-42'},sideScope:'cabinet-model.js:generator-26'});
     syncIdentity.produce("cabinet-model.js:generator-call-6",()=>handle(node,faceX,y+bodyH*.7,d/2+.012));components.mountDrawer(g,node,{column:i,drawer:j,lane});}y+=dh;},(item,slot)=>item?.partId||"drawer:"+slot);
    if(col.door==='none'||options.doors==='hidden')return;
    for(const [bottom,top,section] of syncIdentity.items("cabinet-model.js:generator-27",[["item-a",[C.entryLowerDoorBounds(f,i,c).bottom/1000,C.entryLowerDoorBounds(f,i,c).top/1000,'lower']],["item-b",[upper+faceInset,C.topDoorLimit(f,c)/1000,'upper']]])){
     const count=col.door==='double'?2:1,leaf=faceW/count;
     for(let j of syncIdentity.range("cabinet-model.js:generator-28",0,count,1,false)){const pose=C.doorPose(col.door,span.left*1000,span.right*1000,bottom*1000,top*1000,(d/2-t/2)*1000,j,count,C.doorPairing(col),C.doorSingleHinge(col,col.door),col.doorLayout,undefined,c.thickness),pivot=components.door({pose,column:i,section,leaf:j,angle:C.doorAngle(c,col,section,j),site:'cabinet-model:site-43',color:faceColor,glass:col.finish==='glass',faceSection:true});
      const local=pose.localX/1000,vertical=!C.verticalDoor(col.door);syncIdentity.produce("cabinet-model.js:generator-call-7",()=>handle(pivot,vertical?local+(pose.right?-1:1)*(leaf/2-.04):local,pose.localBottom/1000+(vertical?(top-bottom)*.5:col.door==='up'?.04:pose.height/1000-.04),.025,vertical));
      components.mountDoor(g,pivot,pose,{column:i,section,leaf:j});
     }
    }
   },(item,slot)=>item?.partId||"column:"+slot);
   if(options.outlines)g.traverse(o=>{if(o.isMesh){const edge=new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry),new THREE.LineBasicMaterial({color:0x493b2d,transparent:true,opacity:.9}));edge.userData.cabinetOwnMaterial=true;o.add(edge);}});return g;
  }
  if(hasLower&&!options.floorOpen&&!options.skipPlinth){const part=C.plinthPart(f,c,options.plinthProfile);if(part)syncIdentity.produce('cabinet-model:site-44',()=>add(g,part.w/1000,part.h/1000,part.d/1000,part.x/1000,part.bottom/1000,part.z/1000,wood)).userData.cabinetSection='plinth';}
  const movable=col=>col.top==='drawer';
  if(c.hoodBayHeight!==undefined){const bays=C.layout(f),bay=bays[1];for(const i of syncIdentity.items("cabinet-model.js:generator-29",[["item-a",0],["item-b",2]])){const left=i===0?-w/2:(bay.left+bay.width)/1000,right=i===2?w/2:bay.left/1000;syncIdentity.produce("cabinet-model:site-45",()=>add(g,right-left,t,bodyDepth,(left+right)/2,p,bodyZ)).userData.cabinetSection='hoodSideBottom';}if(C.hoodBayCeiling(f,c))syncIdentity.produce("cabinet-model:site-46",()=>add(g,bay.width/1000,t,bodyDepth,bay.center/1000,c.hoodBayHeight/1000,bodyZ)).userData.cabinetSection='hoodCeiling';}
  else if(hasLower&&!options.floorOpen){
   for(const part of C.bottomParts(f,c))syncIdentity.produce(part.site,()=>add(g,part.w/1000,part.h/1000,part.d/1000,part.x/1000,part.bottom/1000,part.z/1000)).userData.cabinetSection='bottom';
  }if(hasUpper&&!options.skipTop&&!c.columns.some(movable))syncIdentity.produce("cabinet-model:site-48",()=>add(g,w,t,bodyDepth,0,h-t,bodyZ)).userData.cabinetTop=true;
  const bays=C.layout(f),inner=h-p-2*t;
  syncIdentity.each("cabinet-model.js:generator-30",bays,(bay,i)=>{
   if(!movable(c.columns[i])){
    const col=c.columns[i],cw=bay.width/1000,x=bay.center/1000,base=p+t;
    if(!col.pegboard){const start=c.hoodBayHeight!==undefined&&i===1?c.hoodBayHeight/1000+t:col.bottomPanel===false?(options.openBottomBase??0)/1000:base;rearPanel(g,cw,h-t-start,x,start,'cabinet-model:site-49',{cabinetBay:{column:i}});}
    else{
     const bottom=col.drawers.reduce((n,v)=>n+v.height,0)/1000,top=col.doorBottom/1000-t,H=top-bottom,wood='#bc936b';
     if(hasLower&&bottom>0)rearPanel(g,cw,bottom,x,base,'cabinet-model:site-50',{},wood,'surround');
     if(hasUpper)rearPanel(g,cw,inner-top,x,base+top,'cabinet-model:site-51',{},wood,'surround');
     const grid=C.pegboardHoles(f,i,c),radius=grid.diameter/2000,panelThickness=C.backThickness(c,'pegboard')/1000,hatches=C.pegboardHatches(f,i,c);
     const holes=[];for(let a=0;a<grid.columns;a++)for(let b=0;b<grid.rows;b++)holes.push([-cw/2+(grid.marginX+grid.pitchX*a)/1000,(grid.marginY+grid.pitchY*b)/1000]);
     function panel(parent,rect,originX=0,originY=0,moving=false,openings=[]){
      const [left,right,bottom,top]=rect;if(right-left<1e-8||top-bottom<1e-8||panelThickness<=0)return;
      const shape=new THREE.Shape();shape.moveTo(left-originX,bottom-originY);shape.lineTo(right-originX,bottom-originY);shape.lineTo(right-originX,top-originY);shape.lineTo(left-originX,top-originY);shape.closePath();
      for(const opening of openings){const [l,r,b,t]=opening,hole=new THREE.Path();hole.moveTo(l,b);hole.lineTo(l,t);hole.lineTo(r,t);hole.lineTo(r,b);hole.closePath();shape.holes.push(hole);}
      for(const [hx,hy] of holes)if(hx-radius>left&&hx+radius<right&&hy-radius>bottom&&hy+radius<top&&openings.every(opening=>hx+radius<opening[0]||hx-radius>opening[1]||hy+radius<opening[2]||hy-radius>opening[3])){const hole=new THREE.Path();hole.absarc(hx-originX,hy-originY,radius,0,Math.PI*2,true);shape.holes.push(hole);}
      const mesh=syncIdentity.produce("cabinet-model:site-52",()=>add(parent,right-left,top-bottom,panelThickness,0,0,0,wood));mesh.geometry.dispose();mesh.geometry=new THREE.ExtrudeGeometry(shape,{depth:panelThickness,bevelEnabled:false,curveSegments:8});mesh.position.set(moving?0:x,moving?0:base+col.drawers.reduce((n,v)=>n+v.height,0)/1000,moving?-panelThickness:-d/2+t);mesh.userData.cabinetBay={column:i};mesh.userData.cabinetPegboard=true;mesh.userData.cabinetBack={kind:'pegboard',thickness:panelThickness*1000};
      if(moving){mesh.userData.cabinetPart={column:i,section:'pegboardHatch'};if(options.doors==='ghost'){mesh.material=mesh.material.clone();mesh.material.transparent=true;mesh.material.opacity=.15;mesh.userData.cabinetOwnMaterial=true;}}
     }
     if(!hatches.length)syncIdentity.produce("cabinet-model.js:generator-call-8",()=>panel(g,[-cw/2,cw/2,0,H]));
     else{
      const openings=hatches.map(h=>{const left=h.left/1000-x,bottom=h.bottom/1000-(base+col.drawers.reduce((n,v)=>n+v.height,0)/1000);return [left,left+h.w/1000,bottom,bottom+h.h/1000];});
      syncIdentity.produce("cabinet-model.js:generator-call-9",()=>panel(g,[-cw/2,cw/2,0,H],0,0,false,openings));
      if(options.doors!=='hidden')for(const hatch of syncIdentity.records('cabinet-model:pegboard-hatches',hatches,(h)=>'leaf:'+h.leaf)){
       const [left,right,bottom,top]=openings[hatch.leaf],gap=hatch.gap/1000,hinge=hatch.hinge==='left'?left+gap:right-gap,sign=hatch.hinge==='left'?-1:1,pivot=new THREE.Group();
       pivot.position.set(x+hinge,base+col.drawers.reduce((n,v)=>n+v.height,0)/1000+bottom+gap,-d/2+t+panelThickness);pivot.rotation.y=hatch.open?sign*hatch.angle*Math.PI/180:0;
       const part={column:i,section:'pegboardHatch',leaf:hatch.leaf};pivot.userData.motion={kind:'cabinetdoor',...part,axis:'y',angle:sign*hatch.angle*Math.PI/180};pivot.userData.cabinetPart=part;
       syncIdentity.produce("cabinet-model.js:generator-call-10",()=>panel(pivot,[left+gap,right-gap,bottom+gap,top-gap],hinge,bottom+gap,true));pivot.children.forEach(n=>{if(n.userData.cabinetPart)n.userData.cabinetPart=part;});g.add(pivot);
      }
     }
     if(!entryStyle)for(const side of syncIdentity.items("cabinet-model.js:generator-31",[["item-a",-1],["item-b",1]])){const outer=side<0&&i===0||side>0&&i===bays.length-1;if(outer)syncIdentity.produce("cabinet-model.js:generator-call-11",()=>sideBoard(side<0?'left':'right',.006,H,d-t,x+side*(cw/2-.003),base+bottom,t/2,wood));else syncIdentity.produce("cabinet-model:site-53",()=>add(g,.006,H,d-t,x+side*(cw/2-.003),base+bottom,t/2,wood));}
     if(hasLower)syncIdentity.produce("cabinet-model:site-54",()=>add(g,cw,t,d-t,x,base+bottom-(entryStyle?t:0),t/2,wood));
     if(hasUpper)syncIdentity.produce("cabinet-model:site-55",()=>add(g,cw,.006,shelfFrame(i,'upper').shelfDepth/1000,x,base+top-.006,shelfFrame(i,'upper').shelfCenter/1000,wood));
     if(assembly?.displayShelves!==false)for(const level of syncIdentity.items("cabinet-model.js:generator-32",[["item-a",.68],["item-b",.8]]))syncIdentity.produce("cabinet-model:site-56",()=>add(g,cw*.72,.015,Math.min(.12,d-3*t),x-cw*.1,base+bottom+H*level,-d/2+t+.06,wood)).userData.cabinetAccessory='displayShelf';
     if(assembly?.hooks!==false)for(const offset of syncIdentity.items("cabinet-model.js:generator-33",[["item-a",-.28],["item-b",0],["item-c",.28]])){syncIdentity.produce("cabinet-model:site-57",()=>add(g,.012,.06,.012,x+cw*offset,base+bottom+H*.48,-d/2+t+.018,'#806647')).userData.cabinetAccessory='hook';syncIdentity.produce("cabinet-model:site-58",()=>add(g,.012,.012,.045,x+cw*offset,base+bottom+H*.48,-d/2+t+.035,'#806647')).userData.cabinetAccessory='hook';}
     if(assembly?.light!==false){const led=syncIdentity.produce("cabinet-model:site-59",()=>add(g,cw-.025,.004,.012,x,base+top-.01,d/2-t-.012,'#ffe4ab'));led.userData.cabinetAccessory='light';led.material=led.material.clone();led.material.emissive=new THREE.Color('#ffe4ab');led.material.emissiveIntensity=.6;led.userData.cabinetOwnMaterial=true;
     }
    }
   }
   const sideBase=c.columns[i].bottomPanel===false||i>0&&c.columns[i-1].bottomPanel===false?(options.openBottomBase??0)/1000:p+(options.floorOpen?0:t);
   if(!i)syncIdentity.produce("cabinet-model.js:generator-call-12",()=>sideBoard('left',t,h-t-sideBase,bodyDepth,bay.left/1000-t/2,sideBase,bodyZ));else syncIdentity.produce("cabinet-model:site-60",()=>add(g,t,h-t-sideBase,bodyDepth,bay.left/1000-t/2,sideBase,bodyZ)).userData.cabinetDivider={divider:i-1,column:i-1};
  },(_,column)=>"column:"+column);
  {const sideBase=c.columns.at(-1).bottomPanel===false?(options.openBottomBase??0)/1000:p+(options.floorOpen?0:t);syncIdentity.produce("cabinet-model.js:generator-call-13",()=>sideBoard('right',t,h-t-sideBase,bodyDepth,w/2-t/2,sideBase,bodyZ));}
  syncIdentity.each("cabinet-model.js:generator-34",c.columns,(col,i)=>{
   const cw=bays[i].width/1000,x=bays[i].center/1000,base=p+t;
   const handle=col.handle||'bar',faceColor=C.frontColor(f,i,c);
   if(c.columns.some(movable)){
    const left=(i===0?-w/2:(bays[i].left-c.thickness/2)/1000),right=(i===bays.length-1?w/2:(bays[i].left+bays[i].width+c.thickness/2)/1000),W=right-left-.002;
    if(col.top==='drawer'){components.slidingTop({parent:g,column:i,left,right,bayWidth:cw,capHeight:h,base:p,faceInset,fullOverlay:entryStyle,faceLeft:faceSpan(i).left,faceRight:faceSpan(i).right,state:{open:col.topOpen},cableGap:(col.cableGap||0)/1000,faceColor});}else syncIdentity.produce("cabinet-model:site-66",()=>add(g,W,t,d,(left+right)/2,h-t,0));
   }
   const handleMesh=(parent,X,Y,Z,vertical=false,kind=handle)=>components.handle(parent,{kind,site:'cabinet-model:site-67',x:X,y:Y,z:Z,vertical,width:Math.min(.14,cw*.4)});
   if(hasUpper)syncIdentity.each("cabinet-model.js:generator-36",col.shelves,(y,j)=>{if(c.stackedBoxes&&j===col.shelves.length-1)return;components.shelf(g,i,j,'cabinet-model:site-68',{width:cw,x});},(item,slot)=>item?.partId||"shelf:"+slot);
   if(c.stackedBoxes&&i===0){
    const bottom=base+col.shelves.at(-1)/1000;
    const lower=syncIdentity.produce('cabinet-stacked:lower-top',()=>add(g,w-2*t,t,bodyDepth,0,bottom,bodyZ));lower.userData.cabinetShelf={column:0,shelf:col.shelves.length-1};lower.userData.cabinetStackedShelf={column:0,count:c.columns.length,shelves:c.columns.map(col=>col.shelves.length-1)};
    const upper=syncIdentity.produce('cabinet-stacked:upper-bottom',()=>add(g,w-2*t,t,bodyDepth,0,bottom+t,bodyZ));upper.userData.cabinetStackedBottom={column:0};upper.userData.cabinetBay={column:0};
   }
   const hanging=C.hangingLayout(f,i,c);
   if(hanging)syncIdentity.each('wardrobe-hanging:rods',hanging.rods,(r,j)=>{
    const rod=syncIdentity.produce('wardrobe-hanging:rod',()=>add(g,r.w/1000,r.size/1000,r.size/1000,r.x/1000,(r.y-r.size/2)/1000,r.z/1000,'#b9bec1'));
    rod.userData.cabinetHangingRod={column:i,rod:j};rod.userData.cabinetBay={column:i};
   },(_,slot)=>'rod:'+slot);
   let y=base;const drawerGeometry=drawerFrame(d),lanes=C.drawerCount(col),drawerHeight=col.drawers.reduce((sum,v)=>sum+v.height,0)/1000;for(let lane of syncIdentity.range("cabinet-model.js:generator-37",1,lanes,1,false))if(hasLower&&drawerHeight)syncIdentity.produce("cabinet-model:site-69",()=>add(g,t,drawerHeight,shelfFrame(i,'drawers').shelfDepth/1000,x+(lane-lanes/2)*(cw+t)/lanes,base,shelfFrame(i,'drawers').shelfCenter/1000)).userData.cabinetDrawerDivider=true;
   if(hasLower)syncIdentity.each("cabinet-model.js:generator-38",col.drawers,(drawer,j)=>{
    const dh=drawer.height/1000;for(let lane of syncIdentity.range("cabinet-model.js:generator-39",0,lanes,1,false)){const cw=(bays[i].width/1000-(lanes-1)*t)/lanes,x=bays[i].center/1000+(lane-(lanes-1)/2)*(cw+t),state=C.drawerState(drawer,lane),node=components.drawer({column:i,depth:d,state});
    const fullSpan=faceSpan(i),span={left:fullSpan.left+(fullSpan.right-fullSpan.left)*lane/lanes,right:fullSpan.left+(fullSpan.right-fullSpan.left)*(lane+1)/lanes},frontBottom=entryStyle&&j===0?p+(c.template==='tv-floor'?faceInset:0):y,bodyDh=dh-(entryStyle&&j===col.drawers.length-1?t:0);
    if(col.drawerStyle==='dish-basket'){
     // Two exterior fronts; the third runner carries a recessed cutlery tray.
     const hidden=j===2,top=j===1?C.frontHeight(f,c)/1000-faceInset:y+dh;
     if(!hidden){syncIdentity.produce("cabinet-model:site-70",()=>add(node,span.right-span.left-.002,top-frontBottom-.002,t,(span.left+span.right)/2,frontBottom+.001,d/2-t/2,faceColor)).userData.cabinetDrawerBoard='front';syncIdentity.produce("cabinet-model.js:generator-call-14",()=>handleMesh(node,x,frontBottom+(top-frontBottom)*.7,d/2+.012));}
     const width=cw-.024,inset=Math.min(.016,(drawerGeometry.depth)*.3),depth=drawerGeometry.depth-inset,center=drawerGeometry.center-inset/2,rear=center-depth/2,front=center+depth/2,railH=Math.min(dh-.03,hidden?.055:.15),metal='#b8bdc1';
     const bar=(W,H,D,X,Y,Z,part)=>{const mesh=syncIdentity.produce("cabinet-model:site-71",()=>add(node,W,H,D,X,Y,Z,metal));mesh.userData.cabinetBasketPart=part;mesh.material=mesh.material.clone();mesh.material.metalness=.65;mesh.material.roughness=.28;mesh.userData.cabinetOwnMaterial=true;return mesh;};
     syncIdentity.produce("cabinet-model.js:generator-call-15",()=>bar(width,.005,depth,x,y+.012,center,'tray'));
     for(const side of syncIdentity.items("cabinet-model.js:generator-40",[["item-a",-1],["item-b",1]])){syncIdentity.produce("cabinet-model.js:generator-call-16",()=>bar(.006,railH,depth,x+side*width/2,y+.017,center,'side'));syncIdentity.produce("cabinet-model.js:generator-call-17",()=>bar(.009,.012,depth,x+side*(width/2+.004),y+.023,center,'runner'));}
     for(const Z of syncIdentity.items("cabinet-model.js:generator-41",[["item-a",rear],["item-b",front]]))syncIdentity.produce("cabinet-model.js:generator-call-18",()=>bar(width,.008,.005,x,y+.017+railH-.008,Z,'rim'));
     if(hidden){for(let divider of syncIdentity.range("cabinet-model.js:generator-42",1,4,1,false))syncIdentity.produce("cabinet-model.js:generator-call-19",()=>bar(.004,railH*.65,depth,x-width/2+width*divider/4,y+.017,center,'cutlery-divider'));syncIdentity.produce("cabinet-model.js:generator-call-20",()=>bar(width,railH*.65,.005,x,y+.017,front,'inner-front'));}
     else {const count=Math.min(20,Math.max(4,Math.round(width/.055)));for(let rack of syncIdentity.range("cabinet-model.js:generator-43",1,count,1,false)){const X=x-width/2+width*rack/count;syncIdentity.produce("cabinet-model.js:generator-call-21",()=>bar(.004,.004,depth,X,y+.018,center,'rack'));if(j===0)syncIdentity.produce("cabinet-model.js:generator-call-22",()=>bar(.004,railH*.65,.004,X,y+.019,rear+.012,'plate-divider'));}}
     components.mountDrawer(g,node,{column:i,drawer:j,lane});continue;
    }
    const frontTop=c.template==='tv-floor'&&j===col.drawers.length-1?h-t:C.kitchenOverlay(f,c)&&col.door==='none'&&j===col.drawers.length-1?C.frontHeight(f,c)/1000-faceInset:y+bodyDh;
    syncIdentity.produce("cabinet-model:site-72",()=>add(node,entryStyle?span.right-span.left-.002:cw-.004,entryStyle?frontTop-frontBottom-.002:dh-.004,t,entryStyle?(span.left+span.right)/2:x,entryStyle?frontBottom+.001:y,d/2-t/2,faceColor)).userData.cabinetDrawerBoard='front';
    components.drawerBox(node,{width:cw,x,bottom:y,height:bodyDh,depth:d,sites:{bottom:'cabinet-model:site-73',side:'cabinet-model:site-74',back:'cabinet-model:site-75'},sideScope:'cabinet-model.js:generator-44'});
    syncIdentity.produce("cabinet-model.js:generator-call-23",()=>handleMesh(node,x,y+dh*.7,d/2+.012,false,options.drawerHandle?.(i)));
    components.mountDrawer(g,node,{column:i,drawer:j,lane});}y+=dh;
   },(item,slot)=>item?.partId||"drawer:"+slot);
   if(col.doorBottom!==undefined)y=base+col.doorBottom/1000;
   const door=C.frontDoor(f,i,c);if(door==='none'||options.doors==='hidden')return;
   const span=faceSpan(i),doorBottom=y-t+faceInset,doorTop=C.topDoorLimit(f,c)/1000,count=C.frontLeafCount(f,i,c);
   const bands=hanging?hanging.bands.map(b=>({...b,bottom:b.bottom/1000,top:b.top/1000})):[{section:'storage',bottom:doorBottom,top:doorTop}];
   const buildBand=band=>{
   for(let j of syncIdentity.range("cabinet-model.js:generator-45",0,count,1,false)){
    const front=d/2-(entryStyle||c.doorOverlay!==undefined||col.doorBottom!==undefined?t/2:0),pose=C.doorPose(door,span.left*1000,span.right*1000,band.bottom*1000,band.top*1000,front*1000,j,count,C.doorPairing(col),C.doorSingleHinge(col,door),col.doorLayout,col.doorRatios,c.thickness),pivot=components.door({pose,column:i,section:band.section,leaf:j,angle:hanging?C.doorAngle(c,col,band.section,j):C.doorLeafAngle(c,col,j),site:'cabinet-model:site-76',color:faceColor,glass:col.finish==='glass',roughness:.15});
    const local=pose.localX/1000,vertical=!C.verticalDoor(door);
    syncIdentity.produce("cabinet-model.js:generator-call-24",()=>handleMesh(pivot,vertical?local+(pose.right?-1:1)*((pose.width+2)/2000-.04):local,pose.localBottom/1000+(vertical?(band.top-band.bottom)*.5:door==='up'?.04:pose.height/1000-.04),.025,vertical));
    components.mountDoor(g,pivot,pose,{column:i,leaf:j,...(hanging?{section:band.section}:{})});
   }
   };if(hanging)syncIdentity.each('wardrobe-hanging:front-bands',bands,buildBand,band=>band.section);else buildBand(bands[0]);
  },(item,slot)=>item?.partId||"column:"+slot);
  if(roundedBookcase&&options.blenderAssets!==false){const loader=root.FurnishBookcaseAssetModel||(typeof require==='function'?require('./bookcase-asset-model.js'):null);if(loader)loader.apply(THREE,g);}
  components.complete();
  if(options.outlines)g.traverse(o=>{if(o.isMesh){const edges=new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry),new THREE.LineBasicMaterial({color:0x493b2d,transparent:true,opacity:.9}));edges.userData.cabinetOwnMaterial=true;o.add(edges);}});
  const placement=C.pegboardPlacement(f,c);if(placement?.offset)for(const child of g.children)child.position.y+=placement.offset/1000;
  return g;
 }
 const veneerImages=new Map(),veneerTextureLoads=new WeakMap(),veneerPool=new WeakMap();
 function veneerMaps(T,materialId){
  const sources=root.FurnishWoodVeneerTextures?.[materialId];
  if(typeof Image==='undefined'||!sources)return {};
  const mean=(root.FurnishProducts||require('../core/product-rules.js')).cabinetAppearance.veneer(materialId)?.baseColorLinearMean;
  return Object.fromEntries(Object.entries(sources).map(([role,source])=>{
   let load=veneerImages.get(source);
   if(!load){
    const image=new Image();
    load={image,done:false,error:null};
    load.promise=new Promise(resolve=>{
     image.onload=()=>{load.done=true;resolve();root.dispatchEvent(new Event('furnish-veneer-ready'));};
     image.onerror=()=>{load.error=Error('木饰面贴图无法加载：'+materialId);load.done=true;resolve();};
    });
    veneerImages.set(source,load);
    image.src=source;
   }
   const texture=new T.Texture(load.image);
   texture.name=materialId+'-'+role;
   texture.wrapS=texture.wrapT=T.RepeatWrapping;
   texture.colorSpace=role==='baseColor'?T.SRGBColorSpace:T.NoColorSpace;
   if(role==='baseColor'&&mean)texture.userData.baseColorLinearMean=mean;
   texture.anisotropy=4;
   let disposed=false;
   texture.addEventListener('dispose',()=>{disposed=true;});
   if(load.done&&!load.error)texture.needsUpdate=true;
   else load.promise.then(()=>{if(!disposed&&!load.error)texture.needsUpdate=true;});
   veneerTextureLoads.set(texture,load);
   return [role,texture];
  }));
 }
 function acquireVeneer(T,id){
  let pool=veneerPool.get(T);
  if(!pool){pool=new Map();veneerPool.set(T,pool);}
  let entry=pool.get(id);
  if(!entry){entry={maps:veneerMaps(T,id),users:0};pool.set(id,entry);}
  entry.users++;
  return {maps:entry.maps,release(){
   if(--entry.users>0)return;
   pool.delete(id);
   for(const texture of Object.values(entry.maps))texture.dispose();
  }};
 }
 function pendingVeneers(group){
  const loads=new Set();
  group.traverse(o=>{
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    for(const map of [m?.map,m?.normalMap,m?.roughnessMap]){
     const load=veneerTextureLoads.get(map);
     if(load?.error)throw load.error;
     if(load&&!load.done)loads.add(load);
    }
   }
  });
  if(loads.size)return Promise.all([...loads].map(load=>load.promise)).then(()=>{
   for(const load of loads)if(load.error)throw load.error;
  });
 }

 // Project along the longest in-plane axis of each face at physical scale.
 function projectSurfaceUV(T,g,veneer){
    const a=g.attributes.position,n=g.attributes.normal;g.computeBoundingBox();const size=g.boundingBox.getSize(new T.Vector3()).toArray(),uv=new Float32Array(a.count*2);
    const scale=veneer?.sampleWidthMm/1000;
    for(let i=0;i<a.count;i++){
     const normal=[Math.abs(n.getX(i)),Math.abs(n.getY(i)),Math.abs(n.getZ(i))];
     const face=normal.indexOf(Math.max(...normal));
     const axes=[0,1,2].filter(k=>k!==face).sort((a,b)=>size[a]-size[b]);
     const point=[a.getX(i),a.getY(i),a.getZ(i)];
     const cross=point[axes[0]],grain=point[axes[1]];
     if(veneer){
      uv[i*2]=(veneer.grainAxis==='v'?cross:grain)/scale;
      uv[i*2+1]=(veneer.grainAxis==='v'?grain:cross)/scale;
     }else{
      uv[i*2]=cross/.6;
      uv[i*2+1]=grain/1.8;
     }}
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
 }

 function applyWoodVeneer(T,meshes,surface,color){
  const veneer=(root.FurnishProducts||require('../core/product-rules.js')).cabinetAppearance.veneer(surface);
  if(!T.Texture||!veneer||!meshes.length)return;
  const texture=acquireVeneer(T,veneer.materialId),{maps}=texture;
  if(!maps.baseColor){texture.release();return;}
  let remaining=meshes.length;
  for(const {material,geometry} of meshes){
   material.color.set(color);
   material.map=maps.baseColor;
   material.normalMap=maps.normalGL;
   material.roughnessMap=maps.roughness;
   material.normalScale.setScalar(.25);
   material.roughness=maps.roughness?1:.55;
   projectSurfaceUV(T,geometry,veneer);
   function release(){
    material.removeEventListener('dispose',release);
    if(--remaining===0)texture.release();
   }
   material.addEventListener('dispose',release);
  }
 }

 // Physical-scale, deterministic veneer approximation. No remote image dependency.
 // Textures are owned by each model, shared by its boards, released with materials.
 function applyAppearance(T,model,f,appearance=f.cabinet?.appearance){
  const B=root.FurnishCabinetBuilder||(typeof require==='function'?require('../core/cabinet-builder-core.js'):null),C=root.FurnishCabinet||(typeof require==='function'?require('../core/cabinet-core.js'):null);
  const materials=new Map(),veneerTextures=new Map();let texture,owners=0;
  const walnut=()=>{
   if(texture)return texture;const w=256,h=512,bytes=new Uint8Array(w*h*4);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=y/h,warp=u+.013*Math.sin(v*Math.PI*2)+.009*Math.sin(v*Math.PI*6+u*8),grain=Math.sin(warp*Math.PI*86+Math.sin(warp*37)*2),fine=Math.sin(warp*Math.PI*374+Math.sin(v*Math.PI*4)*.7),cathedral=Math.sin((u+.05*Math.cos(v*Math.PI*2))*Math.PI*18),k=.9+.045*grain+.018*fine+.065*cathedral,i=(y*w+x)*4;
    bytes[i]=Math.round(246*k);bytes[i+1]=Math.round(237*k);bytes[i+2]=Math.round(222*k);bytes[i+3]=255;
   }
   if(typeof document!=='undefined'){const cv=document.createElement('canvas');cv.width=w;cv.height=h;cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(bytes),w,h),0,0);texture=new T.CanvasTexture(cv);}else texture=new T.DataTexture(bytes,w,h);
   texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;return texture;
  };
  model.traverse(o=>{
   if(!o.isMesh||!o.geometry?.attributes?.position||Array.isArray(o.material))return;
   const d=o.userData,m=o.material,pick=d.cabinetBuilder,b=f.cabinet?.boxes?.find(b=>b.id===pick?.boxId),p=b?.components.find(p=>p.id===pick?.componentId);
   // Hardware, glass, lights and stone retain their physical material.
   if(d.cabinetHardware||d.cabinetHangingRod||d.cabinetAccessory||d.cabinetPart&&!d.cabinetPart.lid&&!d.cabinetDoorSize&&!d.cabinetDrawerBoard&&!d.cabinetFoldDoor||d.cabinetServicePart?.match(/^(leg|clip)-/ )||p?.kind==='rail'||m.metalness>.25||m.transparent&&m.opacity<.5||m.emissiveIntensity>0&&m.emissive?.getHex()>0||d.kitchenSlab)return;
   const cfg=d.cabinetTier==='upper'?f.cabinet?.tiers?.upper:f.cabinet,theme=cfg?.appearance??appearance;
   const plinth=!!B?.isPlinth(p)||d.cabinetSection==='plinth',role=plinth?(theme?.plinth??appearance?.plinth):undefined,bodyTheme=theme?.bodySurface!==undefined;
   const col=cfg?.columns?.[d.cabinetPart?.column??d.cabinetShelf?.column??0],front=!!d.cabinetDoorSize||d.cabinetDrawerBoard==='front'||d.cabinetFoldDoor;
   const frontOnly=(root.FurnishProducts||require('../core/product-rules.js')).cabinetAppearance.frontKinds.includes(p?.kind),visual=front||!frontOnly?p:undefined;
   const local=front?(p?.kind==='multiDoor'?p.segments.find(s=>s.id===d.cabinetPart?.section):p):visual;
   const override=local?.surface??visual?.surface??(!front?b?.surface:undefined),explicit=local?.color??visual?.color??(!front?b?.color:undefined)??(front?col?.doorColor:undefined);
   if(!bodyTheme&&!role&&override===undefined&&(explicit===undefined||front||B?.isPlinth(p)||p?.kind==='board'))return;
   const originalWood=front&&(local?.finish??col?.finish)==='wood';
   const drawerStyle=d.cabinetDrawerBoard==='front'&&B?.drawerAppearance(p)&&(p.surface!==undefined||p.finish!==undefined)?B.drawerFaceStyle(f,p,theme):undefined;
   const surface=drawerStyle?.surface??override??role?.surface??(front&&!originalWood?'solid':theme?.bodySurface??'solid');
   const veneer=(root.FurnishProducts||require('../core/product-rules.js')).cabinetAppearance.veneer(surface);
   const color=drawerStyle?.color??explicit??role?.color??(veneer?veneer.baseColorTintSrgb??'#ffffff':undefined)??(surface==='walnut'?(f.cabinet?.version===3?f.cabinet.bodyColor:theme?.bodyColor)??'#765239':(front&&!originalWood?f.color??theme?.frontColor:f.cabinet?.version===3?f.cabinet.bodyColor:theme?.bodyColor))??m.color?.getStyle();
   const key=JSON.stringify([surface,color,m.transparent,m.opacity]),old=m;
   if(!materials.has(key)){
    const material=old.clone();
    material.color.set(color);
    material.metalness=0;
    if(veneer&&!veneerTextures.has(veneer.materialId))veneerTextures.set(veneer.materialId,acquireVeneer(T,veneer.materialId));
    const maps=veneerTextures.get(veneer?.materialId)?.maps;
    material.map=maps?.baseColor??(surface==='walnut'?walnut():null);
    if(maps?.normalGL){
     material.normalMap=maps.normalGL;
     material.normalScale.setScalar(.3);
     material.roughnessMap=maps.roughness;
    }
    material.roughness=maps?.roughness?1:surface==='walnut'?.57:.65;
    material.userData={...material.userData,cabinetSurface:surface};
    owners++;
    let released=false;
    material.addEventListener('dispose',()=>{
     if(released)return;
     released=true;
     if(--owners===0){
      texture?.dispose();
      for(const entry of veneerTextures.values())entry.release();
     }
    });
    materials.set(key,material);
   }
   o.material=materials.get(key);if(d.cabinetOwnMaterial)old.dispose();d.cabinetOwnMaterial=true;d.cabinetSurface=surface;
   if(surface==='walnut'||veneer){
    const g=o.geometry.clone();
    projectSurfaceUV(T,g,veneer);o.geometry.dispose();o.geometry=g;
   }
  });return model;
 }

 function build(THREE,f,box,options={}){
  const model=syncIdentity.produce("cabinet-model.js:generator-call-25",()=>buildRaw(THREE,f,box,options));
  // Capture the actual exterior front before service cuts replace its geometry.
  model.traverse(o=>{if(o.userData.cabinetDrawerBoard!=='front')return;const p=o.geometry.parameters;o.userData.cabinetDrawerSize={width:p.width*1000,height:p.height*1000};});
  applyAppearance(THREE,model,f,options.appearance||f.cabinet?.appearance?{...options.appearance,...f.cabinet?.appearance}:undefined);
  return cutServices(THREE,model,f,{...options,cabinetOnly:f.type==='vanity'});
 }
 function cutServices(THREE,g,f,options={}){
  const services=root.FurnishServices;
  const pipes=services&&options.plan?services.pipes(options.plan).map(p=>{const z=(root.FurnishProducts||require('../core/product-rules.js')).floorBase(options.plan,f,options.furniture).z;return {...p,vertical:{bottom:p.vertical.bottom-z,top:p.vertical.top-z}};}).filter(p=>services.bodyHit(f,p,0)):[];
  if(!pipes.length)return g;
  // Cut in the closed pose once. The resulting holes travel with moving parts.
  const transforms=[];
  g.traverse(o=>{if(o.isGroup&&o.userData.cabinetPart){transforms.push([o,o.position.clone(),o.rotation.clone()]);o.rotation.set(0,0,0);if(o.userData.motion?.axis==='z')o.position.z=o.userData.motion.closedZ;}});
  g.updateMatrixWorld(true);
  for(const pipe of pipes){
   const local=services.local(f,pipe,{cabinetOnly:!!options.cabinetOnly}),height=(local.vertical.top-local.vertical.bottom)/1000;
   const cutter=new THREE.CylinderGeometry(pipe.radius/1000/Math.cos(Math.PI/64),pipe.radius/1000/Math.cos(Math.PI/64),height,64);cutter.translate(local.at[0]/1000,local.vertical.bottom/1000+height/2,local.at[1]/1000);
   const cutterBox=new THREE.Box3().setFromBufferAttribute(cutter.attributes.position);
   g.traverse(o=>{if(!o.isMesh||o.userData.cabinetFoldDoor)return;const bounds=new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(o.matrixWorld);if(!bounds.intersectsBox(cutterBox))return;
    const geometry=root.FurnishSolidCut.subtract(THREE,o.geometry,o.matrixWorld,cutter);o.geometry.dispose();o.geometry=geometry;o.userData.serviceCuts=[...(o.userData.serviceCuts||[]),pipe.id];
    for(const edge of [...o.children])if(edge.isLineSegments){o.remove(edge);edge.geometry.dispose();edge.geometry=new THREE.EdgesGeometry(geometry);o.add(edge);}
   });cutter.dispose();
  }
  for(const [o,position,rotation]of transforms){o.position.copy(position);o.rotation.copy(rotation);}g.updateMatrixWorld(true);g.userData.serviceCuts=pipes.map(p=>p.id);return g;
 }
 root.FurnishCabinetModel={build,applyAppearance,applyWoodVeneer,projectSurfaceUV,pendingVeneers,cutServices,buildRaw,createComponents};
 if(typeof module!=='undefined')module.exports=root.FurnishCabinetModel;
})(typeof globalThis!=='undefined'?globalThis:this);
