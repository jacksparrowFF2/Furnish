/* Shared wheel interpretation. Device hints are heuristic; users can override them. */
(function(root){
 const key='furnish-navigation-input';
 // macOS wheels can emit small pixel deltas even without scroll smoothing.
 let mode=/^Mac/.test(root.navigator?.platform||'')?'mouse':'auto';
 try{const saved=root.localStorage?.getItem(key);if(['auto','touchpad','mouse'].includes(saved))mode=saved;}catch(e){}
 function setMode(value){if(!['auto','touchpad','mouse'].includes(value))return;mode=value;try{root.localStorage?.setItem(key,value);}catch(e){}}
 function wheel(e){
  const unit=e.deltaMode===1?16:e.deltaMode===2?800:1,x=(e.deltaX||0)*unit,y=(e.deltaY||0)*unit;
  // Precision touchpads usually emit small pixel deltas or horizontal movement.
  const touchpad=mode==='touchpad'||mode==='auto'&&!e.deltaMode&&(x!==0||Math.abs(y)<50);
  return e.ctrlKey||e.metaKey||!touchpad?{kind:'zoom',factor:Math.exp(Math.max(-1,Math.min(1,-y*((e.ctrlKey||e.metaKey)? .01:.0015))))}:{kind:'pan',x,y};
 }
 function panBox(box,element,x,y){
  const m=element.getScreenCTM(),inverse=m.inverse();
  return [box[0]+inverse.a*x+inverse.c*y,box[1]+inverse.b*x+inverse.d*y,box[2],box[3]];
 }
 function orbitAround(c,pivot,dx,dy,height){
  const camera=c.object,up=camera.up;
  const step=2*Math.PI/Math.max(1,height);
  const yaw=-dx*step;
  const offset=camera.position.clone().sub(c.target),phi=offset.angleTo(up);
  const pitch=Math.max(Math.max(c.minPolarAngle,1e-6),Math.min(c.maxPolarAngle,phi-dy*step))-phi;
  const right=offset.clone().crossVectors(up,offset).normalize().applyAxisAngle(up,yaw);
  for(const point of [camera.position,c.target]){
   point.sub(pivot).applyAxisAngle(up,yaw).applyAxisAngle(right,pitch).add(pivot);
  }
  c.update();
 }
 function zoomToSurface(c,point,factor){
  const camera=c.object,forward=camera.getWorldDirection(c.target.clone());
  const depth=point.clone().sub(camera.position).dot(forward);
  if(depth<camera.near)return false;
  const min=Math.min(depth,camera.near*1.5),max=Math.max(depth,c.maxDistance);
  const next=Math.max(min,Math.min(max,depth/factor));
  if(next===depth)return true;
  camera.position.lerp(point,1-next/depth);
  c.target.copy(camera.position).addScaledVector(forward,Math.max(c.minDistance,Math.min(c.maxDistance,next)));
  return true;
 }
 // Capture before OrbitControls: keep its pointer handling, but use continuous wheel zoom/pan.
 function bindOrbit(element,getControls,{surfaceAt=()=>null,zoomToPointer=()=>false,onNavigate=()=>{}}={}){
  const handler=e=>{
   const c=getControls();if(!c?.enabled)return;e.preventDefault();e.stopImmediatePropagation();
   const action=wheel(e),camera=c.object;
   if(action.kind==='pan'?!c.enablePan:!c.enableZoom)return;
   onNavigate();
   c.update();camera.updateMatrixWorld();
   if(action.kind==='pan'){
    const height=Math.max(1,element.clientHeight),span=camera.isOrthographicCamera?(camera.top-camera.bottom)/camera.zoom:2*camera.position.distanceTo(c.target)*Math.tan(camera.fov*Math.PI/360);
    const delta=camera.position.clone().set(0,0,0),axis=camera.position.clone();
    delta.addScaledVector(axis.setFromMatrixColumn(camera.matrix,0),action.x*span/height);
    delta.addScaledVector(axis.setFromMatrixColumn(camera.matrix,1),-action.y*span/height);
    camera.position.add(delta);c.target.add(delta);
   }else{
    if(camera.isOrthographicCamera){
     const old=camera.zoom;
     camera.zoom=Math.max(c.minZoom,Math.min(c.maxZoom,old*action.factor));
     if(zoomToPointer()){
      const r=element.getBoundingClientRect();
      if(r.width&&r.height){
       const anchor=c.target.clone().project(camera);
       anchor.x=2*(e.clientX-r.left)/r.width-1;
       anchor.y=1-2*(e.clientY-r.top)/r.height;
       // The inverse still describes the old span until updateProjectionMatrix.
       const shift=anchor.unproject(camera).sub(c.target).multiplyScalar(1-old/camera.zoom);
       camera.position.add(shift);c.target.add(shift);
      }
     }
     camera.updateProjectionMatrix();
    }
    else if(action.factor!==1){
     const surface=surfaceAt(e);
     if(surface&&zoomToSurface(c,surface,action.factor)){
      c.update();c.dispatchEvent({type:'change'});return;
     }
     const offset=camera.position.clone().sub(c.target),length=offset.length();
     if(length){
      const scale=Math.max(c.minDistance,Math.min(c.maxDistance,length/action.factor))/length;
      if(scale!==1&&zoomToPointer()){
       const rect=element.getBoundingClientRect();
       if(rect.width&&rect.height){
        // Anchor to the cursor on the plane through the current orbit target.
        const anchor=c.target.clone().project(camera);
        anchor.x=2*(e.clientX-rect.left)/rect.width-1;
        anchor.y=1-2*(e.clientY-rect.top)/rect.height;
        const shift=anchor.unproject(camera).sub(c.target).multiplyScalar(1-scale);
        c.target.add(shift);
       }
      }
      camera.position.copy(c.target).addScaledVector(offset,scale);
     }
    }
   }
   c.update();c.dispatchEvent({type:'change'});
  };
  element.addEventListener('wheel',handler,{capture:true,passive:false});
  return ()=>element.removeEventListener('wheel',handler,true);
 }
 // A horizontal lens preference avoids ultrawide windows silently widening a room.
 // Cap both axes at 120 degrees; portrait views report the reduced horizontal coverage.
 const fovKey='furnish-camera-horizontal-fov';
 function lens(value){const n=Number(value);return Number.isFinite(n)&&n>=40&&n<=120?n:60;}
 function cameraFov(){try{return lens(root.localStorage?.getItem(fovKey));}catch(e){return 60;}}
 function setCameraFov(value){const n=lens(value);try{root.localStorage?.setItem(fovKey,String(n));}catch(e){}return n;}
 function projection(horizontal,aspect){
  const a=Number.isFinite(aspect)&&aspect>0?aspect:1;
  const vertical=Math.min(120,2*Math.atan(Math.tan(lens(horizontal)*Math.PI/360)/a)*180/Math.PI);
  return {vertical,horizontal:2*Math.atan(Math.tan(vertical*Math.PI/360)*a)*180/Math.PI};
 }
 const calibrationKey='furnish-camera-calibration';let calibration=null;
 // Store millimetres per device pixel: devicePixelRatio then accounts for OS scale
 // and browser zoom. Never infer a display's physical dimensions from CSS inches.
 function validCalibration(value){
  if(!value||typeof value!=='object'||typeof value.enabled!=='boolean')return null;
  const {mmPerPixel,distanceMm}=value;
  if(!Number.isFinite(mmPerPixel)||mmPerPixel<.01||mmPerPixel>5||!Number.isFinite(distanceMm)||distanceMm<100||distanceMm>5000)return null;
  if(value.orbitEnabled!==undefined&&typeof value.orbitEnabled!=='boolean')return null;
  return {enabled:value.enabled,orbitEnabled:value.orbitEnabled===true,mmPerPixel,distanceMm};
 }
 try{calibration=validCalibration(JSON.parse(root.localStorage?.getItem(calibrationKey)||'null'));}catch(e){}
 function cameraCalibration(){return calibration?{...calibration}:null;}
 function setCameraCalibration(value){
  const next=validCalibration(value);if(value!==null&&!next)throw Error('Invalid camera calibration');
  calibration=next;try{if(next)root.localStorage?.setItem(calibrationKey,JSON.stringify(next));else root.localStorage?.removeItem(calibrationKey);}catch(e){}
  return cameraCalibration();
 }
 function calibrateCamera({widthMm,pixels,distanceMm}){
  if(!Number.isFinite(widthMm)||widthMm<=0||!Number.isFinite(pixels)||pixels<=0)throw Error('Invalid display dimensions');
  const next=validCalibration({enabled:true,mmPerPixel:widthMm/pixels,distanceMm});
  if(!next)throw Error('Invalid camera calibration');return next;
 }
 // Screen.width is CSS pixels; multiplying by current DPR is an estimate of
 // output pixels at 100% page zoom, not an EDID/native-resolution query.
 function screenPixels(screenWidth,pixelRatio){
  if(![screenWidth,pixelRatio].every(n=>Number.isFinite(n)&&n>0))return null;
  const value=Math.round(screenWidth*pixelRatio);return value>=320&&value<=20000?value:null;
 }
 function calibratedProjection(value,width,height,pixelRatio=1,mode='walk'){
  const c=validCalibration(value);
  if(!(mode==='orbit'?c?.orbitEnabled:c?.enabled)||![width,height,pixelRatio].every(n=>Number.isFinite(n)&&n>0))return null;
  const widthMm=width*pixelRatio*c.mmPerPixel,heightMm=height*pixelRatio*c.mmPerPixel;
  const horizontal=2*Math.atan(widthMm/(2*c.distanceMm))*180/Math.PI,vertical=2*Math.atan(heightMm/(2*c.distanceMm))*180/Math.PI;
  // Invalid/extreme setups must not silently masquerade as an exact calibration.
  if(Math.min(horizontal,vertical)<1||Math.max(horizontal,vertical)>150)return null;
  return {horizontal,vertical,widthMm,heightMm};
 }
 const api={wheel,panBox,bindOrbit,orbitAround,setMode,getMode:()=>mode,cameraFov,setCameraFov,projection,cameraCalibration,setCameraCalibration,calibrateCamera,calibratedProjection,screenPixels};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishNavigation=api;
})(typeof globalThis!=='undefined'?globalThis:this);
