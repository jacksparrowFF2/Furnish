'use strict';
importScripts('../core/lighting-core.js','../core/indoor-daylight-core.js');
let scene;
onmessage=({data})=>{
 try{
  if(data.geometry)scene=FurnishIndoorDaylightCore.prepare(data.geometry);
  const started=performance.now(),job=FurnishIndoorDaylightCore.bake(scene,data.light);
  let step=job.next();
  while(!step.done)step=job.next();
  const field=step.value,ms=performance.now()-started;
  postMessage({id:data.id,field,ms},field?[field.volume.buffer]:[]);
 }catch(error){postMessage({id:data.id,error:error.message});}
};
