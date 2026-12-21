async(page,V)=>{
 const results=[];
 for(const mode of ['http','file']){
  const ctx=await page.context().browser().newContext({viewport:{width:1480,height:1000},offline:mode==='file'}),p=await ctx.newPage();
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const check=(v,m)=>{if(!v)throw Error(mode+': '+m);};
  try{
   await p.goto((mode==='file'?V.fileBase:V.baseURL)+'index.html');await p.waitForFunction(()=>!repositoryBooting);
   await p.evaluate(()=>{
    const wall=PLAN.walls.find(w=>w[2]-w[0]>1400&&w[3]-w[1]>=120);
    const box=FurnishElectricalBox.embed({id:'weak',name:'弱电箱',type:'electrical_box_weak',w:430,d:120,h:330,mountHeight:1200,cx:(wall[0]+wall[2])/2,cy:wall[3],rot:0,color:'#ddd'},FurnishProject.effectivePlan(PLAN,state));
    mutate(()=>{state.furnitureDatum='survey';state.furniture=[box,{...box,id:'device',type:'block',name:'测试设备',w:200,d:70,h:100,mountHeight:1300,color:'#137da2'}];});
    selectIds(['weak']);
    const build=FurnishElectricalBoxModel.build;
    FurnishElectricalBoxModel.build=(...args)=>window.testBox=build(...args);
   });
   await V.waitForCache(p);
   await p.getByRole('button',{name:'3D 场景',exact:true}).click();await p.waitForFunction(()=>is3D()&&!switching&&window.testBox);
   await V.clickCanvasTool(p,'#vSelection');await p.waitForTimeout(850);
   const before=await p.evaluate(()=>snap());
   const checkToolbar=async()=>{
    check(await p.locator('#fab [data-scene-move]').isVisible(),'move action remains');
    check(!await p.locator('#fab [data-box-inspect]').count()&&!/打开箱门|关闭箱门/.test(await p.locator('#fab').innerText()),'no separate cover button');
   };
   const end=open=>p.waitForFunction(open=>{
    const leaf=window.testBox.children.find(c=>c.children.some(m=>m.userData.weakBoxDoor));
    return leaf&&leaf.rotation.y===(open?-Math.PI/2:0);
   },open,{timeout:6000});
   await end(false);await checkToolbar();
   const canvas=await p.locator('#view3d canvas').first().boundingBox();
   const click=(x,y)=>p.mouse.click(canvas.x+canvas.width*x,canvas.y+canvas.height*y);
   await click(.5,.59);
   await end(true);
   await checkToolbar();
   await p.screenshot({path:V.output('playwright/weak-box/'+mode+'.png')});
   await click(.13,.58);
   await end(false);await checkToolbar();
   await click(.5,.59);
   await end(true);
   await click(.5,.59);
   check(await p.evaluate(()=>selIds()[0]==='device'),'click through opening');
   await end(true);
   await click(.13,.58);await end(false);
   check(await p.evaluate(()=>snap())===before,'restore without editing');
   await click(.5,.59);await end(true);
   await p.reload();await p.waitForFunction(()=>!repositoryBooting);
   check(await p.evaluate(()=>getF('device')?.mountHeight===1300&&!FurnishElectricalBoxModel.inspecting(getF('weak'))),'refresh');
   check(!errors.length,errors.join(';'));results.push({mode,passed:true});
  }finally{await ctx.close();}
 }
 return results;
}
