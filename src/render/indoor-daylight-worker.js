'use strict';
importScripts('../core/lighting-core.js','../core/indoor-daylight-core.js');
let scene;
onmessage=({data})=>{
 try{
  if(data.geometry)scene=FurnishIndoorDaylightCore.prepare(data.geometry);
  const started=performance.now(),job=FurnishIndoorDaylightCore.bake(scene,data.light,{fixturesOnly:data.fixturesOnly});
  let step=job.next();
  while(!step.done)step=job.next();
  const field=step.value,ms=performance.now()-started;
  const transfer=field?.volume?[field.volume.buffer]:[];
  if(field?.fixtureVolume)transfer.push(field.fixtureVolume.buffer);
  if(field?.windowVolume)transfer.push(field.windowVolume.buffer);
  if(field?.receiverField)transfer.push(field.receiverField.data.buffer);
  postMessage({id:data.id,field,ms},transfer);
 }catch(error){postMessage({id:data.id,error:error.message});}
};
