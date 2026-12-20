async (page,verification)=>{
 await page.setViewportSize({width:1500,height:1000});
 await page.goto(verification.baseURL);
 await page.waitForFunction(()=>!repositoryBooting);
 await page.evaluate(()=>{
  Object.assign(PLAN,{walls:[[2000,3410,4000,3560]],wins:[],doors:[],slides:[]});applyPlanData();
  state=freshWork(PLAN);state.furnitureDatum='survey';
  const top=FurnishKitchen.configure({...F('counter','地柜',3000,3000,980,420,180,'#ddd'),id:'top'},{version:1,shape:'straight',depth:400,counterDepth:420,baseHeight:830,thickness:20,modules:[{run:0,width:980,role:'hob'}],worktop:{outline:[[-490,-410],[490,-410],[490,210],[-490,210]]}});
  const hob={...F('stove_fotile_th36b','灶具',3005,3070,750,440,180,'#111'),counterElevation:850,id:'hob'};
  const wall={...F('kitchenwall','吊柜',3000,3210,980,400,180,'#eee'),id:'upper',mountHeight:1550};
  state.furniture=[top,hob,wall];FurnishDesignUI.showStage('design');ui.layers.clear=true;ui.layers.dims=true;
  renderAll();selectIds(['top']);zoomToBox([2000,2300,4000,3700],70);
 });
 const box=await page.locator('#gFurn [data-fid="hob"]').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 const hit=await page.evaluate(([x,y])=>document.elementFromPoint(x,y).closest('[data-fid]')?.dataset.fid,[x,y]);
 if(hit!=='upper')throw Error('Expected overlapping upper cabinet, got '+hit);
 await page.mouse.click(x,y);
 const result=await page.evaluate(()=>({ids:selIds(),labels:[...document.querySelectorAll('[data-distance-dir]')].map(e=>e.textContent),holes:document.querySelectorAll('[data-hob-gap]').length}));
 if(result.ids.join()!=='hob'||result.labels.length!==4||result.holes!==4)throw Error(JSON.stringify(result));
 await page.mouse.click(box.x-box.width*.08,y);
 if(await page.evaluate(()=>selIds().join())!=='upper')throw Error('Outside the hob the cabinet must remain selectable');
 return result;
}
