'use strict';
module.exports=async(p,V)=>{
 const assert=require('node:assert/strict'),fs=require('node:fs'),errors=[];
 assert.equal(V.mode,'desktop');p.on('pageerror',e=>errors.push(e.stack||e.message));
 const call=(name,args={})=>p.evaluate(({name,args})=>FurnishMcp.execute(name,args),{name,args});let c=await call('get_current_plan');
 await call('configure_scene',{planId:c.plan.id,revision:c.revision,requestId:'ceiling-view-'+Date.now(),settings:{night:true,lamps:true,cut:2.8,labels:false,wallNumbers:false,clearances:false}});
 await p.setViewportSize({width:1450,height:960});await p.evaluate(()=>closeDrawers());await p.evaluate(()=>setView('3d'));await p.evaluate(()=>View3D.automationReady());
 const above={mode:'orbit',horizontalFov:65,position:{x:10500,y:7300,z:5000},target:{x:8000,y:9100,z:400}},inside={mode:'orbit',horizontalFov:70,position:{x:8410,y:6270,z:1660},target:{x:8410,y:3400,z:1880}};
 const camera=pose=>p.evaluate(pose=>View3D.automationCamera(pose),pose),mode=m=>p.evaluate(m=>document.querySelector('[data-ceiling-display="'+m+'"]').click(),m);
 await p.evaluate(()=>{
  window.inspectCeilingSnapshot=async data=>{
   const header=new DataView(data.buffer),length=header.getUint32(12,true),gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(data.buffer,20,length))),ceilings=[];window.lastCeilingJson=gltf;
   for(const node of gltf.nodes||[]){const key=node.extras?.layerObject||'';if(node.mesh!==undefined&&(key.startsWith('roomCeiling:')||key.startsWith('ceiling:')))ceilings.push({key,materials:gltf.meshes[node.mesh].primitives.map(pr=>gltf.materials[pr.material])});}
   const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
   // Image encoders finish asynchronously, so identical exports can pack their
   // bufferViews in different orders. Compare each referenced payload by bytes,
   // preserving material/geometry data rather than hashing container offsets.
   const binaryStart=20+length+8,views=await Promise.all((gltf.bufferViews||[]).map(async v=>({hash:await hash(new Uint8Array(data.buffer,binaryStart+(v.byteOffset||0),v.byteLength)),byteLength:v.byteLength,...(v.byteStride?{byteStride:v.byteStride}:{}),...(v.target?{target:v.target}:{})})));
   const normalize=o=>Array.isArray(o)?o.map(normalize):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).map(([k,v])=>[k,k==='bufferView'?views[v]:normalize(v)])):o;
   const semantic=normalize(Object.fromEntries(Object.entries(gltf).filter(([k])=>!['buffers','bufferViews'].includes(k))));window.lastCeilingSemantic=semantic;
   return {hash:await hash(new TextEncoder().encode(JSON.stringify(semantic))),containerHash:await hash(data.buffer),meshes:data.meshCount,roofs:ceilings.filter(o=>o.key.startsWith('roomCeiling:')).length,ceilings:ceilings.filter(o=>o.key.startsWith('ceiling:')).length,blends:ceilings.filter(o=>o.materials.some(m=>m.alphaMode==='BLEND')).length,materials:ceilings,rects:data.lighting.rects.length,spots:data.lighting.spots.length};
  };
 });
 const snapshot=kind=>p.evaluate(async kind=>inspectCeilingSnapshot(await View3D[kind]()),kind);
 await camera(above);
 const formal=[];for(const m of ['solid','ghost','hidden']){await mode(m);formal.push(await snapshot('highQualityScene'));fs.writeFileSync(V.artifact('formal-'+m+'.json'),JSON.stringify(await p.evaluate(()=>lastCeilingSemantic)));}
 assert.equal(new Set(formal.map(s=>s.hash)).size,1,'formal GLB is identical across observation modes, including opaque roofs/materials');assert(formal[0].roofs>0&&formal[0].ceilings>0);assert.equal(formal[0].blends,formal[1].blends);
 const observed={};for(const m of ['solid','ghost','hidden']){await mode(m);observed[m]=await snapshot('progressiveScene');}
 assert.equal(observed.solid.hash,formal[0].hash,'solid observation remains physical');assert.equal(observed.ghost.roofs,0,'above-roof ghost removes the camera cutaway blocker');assert(observed.ghost.blends>observed.solid.blends);assert(observed.ghost.ceilings<observed.solid.ceilings,'ghost excludes panel backing');assert.equal(observed.hidden.roofs,0);assert.equal(observed.hidden.ceilings,0,'hidden excludes luminous ceiling faces too');assert(observed.hidden.rects<observed.solid.rects,'hidden ceiling emission is absent from observation');
 await mode('ghost');await V.screenshot('above-ghost');
 await camera(inside);await V.screenshot('inside-ghost');
 const indoorFormal=await snapshot('highQualityScene'),indoorGhost=await snapshot('progressiveScene');assert.equal(indoorGhost.hash,indoorFormal.hash,'inside ghost keeps exact physical geometry/materials/lighting');
 await mode('hidden');const indoorHidden=await snapshot('progressiveScene');assert.equal(indoorHidden.ceilings,0);assert.equal(indoorHidden.roofs,indoorFormal.roofs,'inside keeps the structural ceiling');await mode('solid');assert.equal((await snapshot('highQualityScene')).hash,indoorFormal.hash,'formal occlusion remains physical after hidden/ghost cycles');
 assert.deepEqual(errors,[]);const summary={formal:formal.map(({materials,...s})=>s),observed:Object.fromEntries(Object.entries(observed).map(([m,{materials,...s}])=>[m,s])),indoor:{formal:indoorFormal.hash,ghost:indoorGhost.hash,hiddenRoofs:indoorHidden.roofs}};
 fs.writeFileSync(V.artifact('ceiling-result.json'),JSON.stringify(summary,null,2));return {passed:true,...summary};
};
