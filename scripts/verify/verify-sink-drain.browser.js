async(page,verification)=>{
 const results=[];
 for(const mode of verification.desktop?['desktop']:['http','file']){
  const context=verification.desktop?null:await page.context().browser().newContext({viewport:{width:1500,height:1000},offline:mode==='file'});
  const p=context?await context.newPage():page,errors=[],check=(ok,msg)=>{if(!ok)throw Error(mode+': '+msg);};
  p.on('pageerror',e=>errors.push(e.message));
  const output=name=>verification.output('playwright/sink-drain/'+mode+'-'+name);
  try{
   await p.goto((mode==='file'?verification.fileBase:verification.baseURL)+'index.html');
   await p.waitForFunction(()=>!repositoryBooting);
   await p.evaluate(()=>{
    Object.assign(PLAN,{walls:[],wins:[],doors:[],slides:[]});
    applyPlanData();state=freshWork(PLAN);
    state.furniture=[{...F('ksink','自动对位验收水槽',3000,3000,680,450,0,'#ddd'),id:'drain-sink',sinkBowlHeight:210,counterElevation:962}];
    undoStack.length=0;redoStack.length=0;renderAll();selectIds(['drain-sink']);zoomToBox([2150,2450,3850,3550],70);
   });
   const current=()=>p.evaluate(()=>structuredClone(getF('drain-sink')));
   await p.locator('#sink-drain').check();
   check((await current()).sinkDrain==='arrow-ae59120-2','checkbox persists through normal edit');
   check(await p.locator('[data-sink-drain]').count()>0,'2D outlet indicator');
   await p.evaluate(()=>undo());
   check(!(await current()).sinkDrain,'undo removes accessory');
   await p.evaluate(()=>redo());
   check((await current()).sinkDrain==='arrow-ae59120-2','redo restores accessory');
   await p.locator('#custom-sinkStyle').selectOption('vessel');
   check((await current()).sinkStyle==='vessel'&&!!(await current()).sinkDrain,'style switch carries accessory');
   check((await p.locator('label:has(#sink-drain)').textContent()).includes('对位示意'),'different opening is explained');
   await p.evaluate(()=>mutate(()=>{const f=getF('drain-sink');f.rot=38;f.flip=true;}));
   if(verification.desktop)await p.evaluate(()=>FurnishRepository.flush());
   else await verification.waitForCache(p);
   const saved=await current();
   await p.reload();await p.waitForFunction(()=>!repositoryBooting);
   check(JSON.stringify(await current())===JSON.stringify(saved),'refresh restores style and attachment');
   await p.getByRole('button',{name:'3D 场景',exact:true}).click();
   await p.locator('#view3d canvas').waitFor({state:'visible'});
   await p.waitForFunction(()=>is3D()&&!switching);
   await p.evaluate(()=>View3D.automationReady());
   const download=verification.writeArtifact?null:p.waitForEvent('download');
   const {metadata,base64}=await p.evaluate(async direct=>{
    const {buffer}=await View3D.blenderScene(),length=new DataView(buffer).getUint32(12,true);
    const gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
    const metadata=gltf.nodes.filter(n=>n.extras?.furnishPartKey?.includes('arrow-ae59120-2-v1:')).map(n=>({key:n.extras.furnishPartKey,owner:n.extras.furnishId,material:gltf.materials[gltf.meshes[n.mesh].primitives[0].material]}));
    if(direct){
     const bytes=new Uint8Array(buffer),chunks=[];
     for(let i=0;i<bytes.length;i+=16384)chunks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
     return {metadata,base64:btoa(chunks.join(''))};
    }
    const link=document.createElement('a');link.download='sink-drain.glb';link.href=URL.createObjectURL(new Blob([buffer]));link.click();
    return {metadata};
   },!!verification.writeArtifact);
   if(download)await (await download).saveAs(output('vessel.glb'));
   else verification.writeArtifact(output('vessel.glb'),base64);
   const expected=await p.evaluate(()=>FurnishArrowAE59120BlenderAsset.parts.length-FurnishProducts.sinkDrainModel.faceParts.length+1);
   check(metadata.length===expected&&metadata.every(n=>n.owner==='drain-sink'),'GLB contains all uniquely owned production accessory parts');
   check(metadata.find(n=>n.key.endsWith('trap-cup'))?.material.alphaMode==='BLEND','cup alpha reaches GLB');
   check(metadata.some(n=>n.key.endsWith('alignment-stub'))&&!metadata.some(n=>n.key.endsWith('top-flange')),'vessel retains a narrower visible stub');
   check(!errors.length,errors.join(', '));
   results.push({mode,passed:true,undoRedo:true,styleSwitch:true,refresh:true,exportedParts:metadata.length});
  }catch(error){await p.screenshot({path:output('failure.png')});throw error;}finally{await context?.close();}
 }
 return results;
}
