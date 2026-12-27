/* Image tracing workspace; shares the existing app's plan, save and undo flow. */
(function () {
  'use strict';
  const copy=v=>JSON.parse(JSON.stringify(v));
  const text=(zh,en)=>tr(zh,en);


  let editing=false,switchPreparation;
  function mountInspector(content){
    const app=$('.app'),aside=$('aside.right'),previousInert=aside.inert,previousScroll=aside.scrollTop;
    if(app.classList.contains('canvas-inspector'))return;
    app.classList.add('canvas-inspector');
    aside.append(content);
    aside.inert=false;
    aside.scrollTop=0;
    return ()=>{
      content.remove();
      app.classList.remove('canvas-inspector');
      aside.inert=previousInert;aside.scrollTop=previousScroll;
    };
  }
  window.FurnishEditor={open:(forceNew,options)=>openEditor(!!forceNew,options),mountInspector,
    switchPreparationStep:step=>switchPreparation?.(step)};
  function localProjectDate(){
    const now=new Date();
    return [now.getFullYear(),now.getMonth()+1,now.getDate()].map(value=>String(value).padStart(2,'0')).join('-');
  }
  function nextProjectName(date){
    const names=new Set(PLANS.map(plan=>plan.name));
    let number=1;
    let name=date+'-01';
    while(names.has(name))name=date+'-'+String(++number).padStart(2,'0');
    return name;
  }
  function openEditor(forceNew=false,{onSaved,onClose,reviewOpening,focusWall,focusRoom,createProject=false,preparation}={}) {
    const app=$('.app'),stage=$('#stage'),designBar=$('#designBar'),returnFocus=document.activeElement;
    if(editing||app.classList.contains('canvas-inspector')||switching||window.View3D?.walking()||window.FurnishMaterialUI?.dirty())return false;
    if(reviewOpening&&!state.architecture?.draft.openings.some(o=>o.id===reviewOpening))return false;
    if(focusWall&&!state.architecture?.draft.walls.some(w=>w.id===focusWall))return false;
    if(focusRoom&&(!state.architecture||!ROOMS.some(r=>r.id===focusRoom&&r.counted!==false)))return false;
    if(!forceNew&&!state.architecture&&!window.FurnishWorkspace.copyBuiltin())return;
    let originalArch=!forceNew&&state.architecture?FurnishProject.architecture(state.architecture):null;
    const sourceWork=state,stepTitles={
      drawing:text('导入图纸','Import drawing'),changes:text('拆改方案','Structure changes'),
      survey:text('定义门窗','Define doors and windows'),height:text('层高设定','Ceiling height'),
      rooms:text('房间用途','Room uses')
    };
    let editorStep=preparation==='new'?'drawing':preparation;
    const guided=!!originalArch&&!!stepTitles[editorStep]&&!reviewOpening&&!focusRoom&&!focusWall;
    const usePreparationTools=guided||preparation==='new';
    let openingStep=guided&&editorStep==='survey';
    const roomStep=guided&&editorStep==='rooms',heightStep=guided&&editorStep==='height';
    const changesStep=guided&&editorStep==='changes';
    const newWallKind=()=>changesStep?'n':q('#trace-kind').value;
    const ceilingWork=originalArch?state:undefined;
    let original=originalArch?.draft,sourceDraft=state.architecture?.draft,selectedBeam=null;
    const sourceStore=store,sourcePlan=PLAN.id,sourceCase=FurnishDesign.activeDesign(store,PLAN.id)?.id;
    const sameWork=()=>store===sourceStore&&state===sourceWork&&PLAN.id===sourcePlan&&
      FurnishDesign.activeDesign(store,PLAN.id)?.id===sourceCase&&state.architecture?.draft===sourceDraft;
    const originalView={...view},viewCenter=[view.x0+svg.clientWidth/2/view.s,view.y0+svg.clientHeight/2/view.s];
    let rotation=original?drawingRotation():0;
    let revisingOriginal=false;let phase=originalArch?.phase||'survey',baseline=originalArch?.baseline?copy(originalArch.baseline):null;
    const projectDate=localProjectDate(),repository=createProject?window.FurnishRepository:null;
    const folderPicker=repository&&window.FurnishProjectFolder;
    let selectedDirectory,shownDirectory,locationRequest=0,choosingLocation=false;
    let defaultName=original?'':nextProjectName(projectDate);
    const newPlanId=repository?crypto.randomUUID().replaceAll('-',''):Date.now().toString(36);
    let draft=original?copy(original):{version:1,id:'custom_'+newPlanId,name:defaultName,width:1000,height:700,image:'',scale:0,walls:[],openings:[]};
    if(preparation==='new'){app.dataset.preparationEditor='source';app.dataset.preparationDraft='';}
    else if(preparation)app.dataset.preparationEditor=preparation;
    let mode=original?'select':'calibrate',anchor=null,cursor=null,box=[0,0,draft.width,draft.height],pan=null,loading=false,dirty=false;
    let zoneParent=null,areaPoints=[],areaParent=null,selectedArea=null,areaDrag=null,rectDrag=null,areaSnap=null,vertexAction=null,livePlan=null;
    let splitTarget=null,pathEndOnBoundary=false,regionFocus=null,pathDrag=null,splitOrthogonal=false,boundaryBase=null,boundaryPast=[],boundaryFuture=[];
    const zoneModes=['zone','zone-rect','zone-poly','zone-edit','zone-split-path'];
    const bayDepthRange=FurnishDraft.bayDepthRange;
    // Content keys also detect wall drawing, which mutates the draft in place.
    const planCache=new Map();
    function cachedBuild(input){
      const key=JSON.stringify({...input,image:''});
      if(planCache.has(key)){const entry=planCache.get(key);if(entry.error)throw entry.error;return entry.plan;}
      let entry;try{entry={plan:FurnishDraft.build(input)};}catch(error){entry={error};}
      planCache.set(key,entry);if(planCache.size>6)planCache.delete(planCache.keys().next().value);
      if(entry.error)throw entry.error;return entry.plan;
    }
    function previewPlan(input){
      // A saved bay may cut into the room fill. Use its measured opening for the renovation view.
      if(changesStep&&input.openings.some(o=>o.bay)){
        input={...input,openings:input.openings.map(o=>o.bay?{...o,bay:undefined}:o)};
      }
      return cachedBuild(input);
    }
    let moveFrame=null,pendingMove=null,wallSnap=null,regionMerge=null;
    function cancelMove(){if(moveFrame!==null)window.cancelAnimationFrame(moveFrame);moveFrame=null;pendingMove=null;}
    function flushMove(){const event=pendingMove;cancelMove();if(event)movePointer(event);}
    let past=[],future=[],liveKey='',liveValue='',selectedWall=null,selectedWalls=[],chainGroup='',wallDrag=null,selectedOpening=null,openingDrag=null,pendingOpening=null,demolition=null,demolitionDrag=null;
    const roomTools=roomStep?[
      {id:'room-edit-boundary',label:text('调整边界','Adjust boundary'),icon:'size',mode:'zone-edit'},
      {id:'room-split',label:text('折线拆分','Split by path'),icon:'cut',mode:'zone-split-path'},
      {id:'room-remove',label:text('删除功能区','Remove functional area'),icon:'trash'}
    ]:[];
    const template=document.createElement('template');
    template.innerHTML=`
      <div class="trace-navigation design-bar"><div class="trace-top"><h2 id="trace-title">${usePreparationTools?stepTitles[editorStep]:reviewOpening?text('核对门窗','Review opening'):text('编辑户型','Edit floor plan')}</h2><input id="trace-name" aria-label="${original?text('户型名称','Plan name'):text('项目名称','Project name')}" maxlength="80" value="${esc(original?.name??'')}" placeholder="${esc(defaultName)}"><button class="btn" id="trace-new" ${original&&!guided?'':'hidden'}>${text('新建','New')}</button><button class="btn" id="trace-close">${(reviewOpening||focusRoom)?text('返回清单','Back to checklist'):text('退出户型编辑','Exit floor plan editing')}</button></div>
      <div class="trace-toolbar trace-tools" role="group" aria-label="户型编辑工具">
        <button class="btn" data-trace-mode="select">${text('选择','Select')}</button>
        <button class="btn" data-trace-mode="opening">${text('门窗选择／拖动','Select / drag openings')}</button><button class="btn" data-trace-mode="properties">${text('墙属性','Wall properties')}</button><details class="trace-menu trace-area-tools" data-trace-group="zones"><summary class="btn">新建功能区 ▾</summary><div class="trace-menu-content"><button class="btn" data-trace-mode="zone">直线划分</button><button class="btn" data-trace-mode="zone-rect">绘制矩形</button><button class="btn" data-trace-mode="zone-poly">绘制多边形</button><small>已有区域的拆分、合并和改名，在右侧选择区域后操作。</small></div></details><button class="btn" data-trace-mode="zone-edit">调整功能区边界</button><button class="btn" data-trace-mode="wall">${text('描墙','Draw walls')}</button>
        <div class="trace-opening-tools" data-trace-group="openings">
          <button class="btn" data-trace-mode="door">${text('添加门','Add door')}</button>
          <button class="btn" data-trace-mode="window">${text('添加窗','Add window')}</button>
        </div>
        ${roomTools.map(({id,label})=>`<button type="button" class="btn" id="${id}" disabled>${label}</button>`).join('')}
        <button class="btn" data-trace-mode="erase">${text('删除','Erase')}</button><span class="trace-tool-spacer"></span><button class="btn" id="trace-undo">${text('撤销','Undo')}</button><button class="btn" id="trace-redo">${text('重做','Redo')}</button><button class="btn" id="trace-fit">${text('适应','Fit')}</button>
        <details class="trace-menu" data-trace-group="import"><summary class="btn">${text('导入与底图','Import / reference')}</summary><div class="trace-menu-content"><button class="btn primary" id="trace-dxf">${text('导入 DXF','Import DXF')}</button><input type="file" id="trace-dxf-file" accept=".dxf" hidden><button class="btn" id="trace-templates">${text('DXF 模板与规范','DXF templates & guide')}</button><button class="btn" id="trace-upload">${text('导入图片／PDF','Image / PDF reference')}</button><input type="file" id="trace-file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" hidden><button class="btn" data-trace-mode="calibrate">${text('校准图片比例','Calibrate image')}</button><label id="trace-image-setting">底图透明度 <input id="trace-opacity" type="range" min="0" max="1" step=".1" value=".65"></label><small>替换图纸将重新录入墙体；已有户型通常直接选择门窗或墙体编辑。</small></div></details>
      </div>
      </div>
      <div class="trace-work"><svg class="trace-canvas" id="trace-canvas" tabindex="0" aria-label="${text('户型编辑画布','Floor plan editing canvas')}"><g></g></svg><section class="trace-empty" id="trace-empty" aria-labelledby="trace-setup-title"><div class="trace-setup-card">
        <h1 id="trace-setup-title">${text('新建项目','New project')}</h1>
        <label id="trace-setup-name">${text('项目名称（选填）','Project name (optional)')}</label>
        <div id="trace-setup-destination">
          <div class="trace-save-location" id="trace-save-location" ${repository?'':'hidden'}>
            <div class="trace-location-actions" ${folderPicker?'':'hidden'}>
              <button type="button" class="btn" id="trace-location-choose">${text('选择保存位置','Choose project location')}</button>
              <button type="button" class="btn" id="trace-location-reset" hidden>${text('恢复默认位置','Use default location')}</button>
            </div>
            <p id="trace-setup-location" role="status" hidden></p>
            <p id="trace-location-error" class="trace-error" role="alert" hidden></p>
          </div>
        </div>
        <div class="trace-source-options">
          <div><button type="button" class="btn primary" id="trace-setup-dxf">${text('选择 DXF','Choose DXF')}</button><p>${text('从 CAD 图纸导入墙体和尺寸。','Import walls and dimensions from a CAD drawing.')}</p></div>
          <div><button type="button" class="btn" id="trace-setup-image">${text('选择图片或 PDF','Choose image or PDF')}</button><p>${text('校准比例后，沿底图描墙。','Calibrate the reference, then trace the walls.')}</p></div>
        </div>
        <p id="trace-setup-status" class="trace-status" role="status"></p>
        <div class="trace-setup-footer"><button type="button" class="btn" id="trace-setup-help">${text('DXF 模板与规范','DXF templates & guide')}</button><button type="button" class="btn" id="trace-setup-cancel">${text('取消','Cancel')}</button></div>
      </div></section>
      ${roomStep?`<section class="trace-room-action" id="trace-room-merge" hidden>
        <button type="button" class="btn primary" id="trace-room-merge-apply"></button>
        <p id="trace-room-merge-error" role="status" hidden></p>
      </section>`:''}
      ${roomStep?`<section class="trace-room-action" id="trace-boundary-preview" aria-label="${text('边界预览','Boundary preview')}" hidden>
        <div class="trace-boundary-actions">
          <button type="button" class="btn primary" id="area-boundary-apply">${text('确认边界','Confirm boundary')}</button>
          <button type="button" class="btn" id="area-boundary-cancel">${text('取消','Cancel')}</button>
        </div>
        <p id="trace-boundary-error" role="alert" hidden></p>
      </section>`:''}
      ${changesStep?`<section id="trace-demolition" class="trace-demolition" aria-label="${text('拆墙预览','Wall removal preview')}" hidden>
        <p id="trace-demolition-impact" role="status"></p>
        <div class="trace-demolition-actions">
          <button type="button" class="btn" id="trace-demolition-partial">${text('局部拆除','Remove part')}</button>
          <button type="button" class="btn" id="trace-demolition-cancel">${text('取消','Cancel')}</button>
          <button type="button" class="btn danger" id="trace-demolition-apply">${text('确认拆除','Confirm removal')}</button>
        </div>
      </section>`:''}</div>
        <section class="trace-sidebar" aria-label="户型属性与工具设置">
      ${usePreparationTools?`<section id="trace-opening-guide" class="trace-opening-guide" aria-labelledby="trace-opening-guide-title" hidden>
        <div class="trace-opening-guide-heading">
          <h3 id="trace-opening-guide-title">${text('待确认门窗','Openings to review')}</h3>
          <span id="trace-opening-count" class="trace-guide-count" role="status"></span>
        </div>
        <select id="trace-opening-pending" aria-labelledby="trace-opening-guide-title"></select>
        <button class="btn" type="button" id="trace-opening-next">${text('定位下一项','Find next opening')}</button>
        <p id="trace-opening-task"></p>
      </section>`:''}
      ${roomStep?`<section id="trace-room-guide" class="trace-opening-guide" aria-labelledby="trace-room-guide-title" hidden>
        <div class="trace-opening-guide-heading">
          <h3 id="trace-room-guide-title">${text('待设置用途','Room uses to set')}</h3>
          <span class="trace-guide-count" id="trace-room-count" role="status"></span>
        </div>
        <select id="trace-room-pending" aria-labelledby="trace-room-guide-title"></select>
        <button class="btn" type="button" id="trace-room-next"></button>
      </section>`:''}
      <div class="trace-sidebar-fields"><p class="trace-hint" id="trace-stage" role="status"></p>
      ${heightStep?`<label class="trace-project-height">${text('层高（mm）','Clear ceiling height (mm)')}<input id="project-ceiling-height" type="number" min="1000" max="10000" step="1" value="${FurnishProject.ceilingHeight(state)}"></label>`:''}
      <h3 id="trace-sidebar-title">属性</h3><p class="trace-hint" id="trace-hint"></p>
      <div class="trace-toolbar" id="trace-settings">
        <label data-trace-setting="wall">墙厚 <input id="trace-thickness" type="number" min="60" max="600" step="10" value="200"> mm</label>
        ${changesStep?'':`<label data-trace-setting="wall">墙类型 <select id="trace-kind"><option value="n">非承重</option><option value="e">外墙</option><option value="b">承重</option></select></label>`}
        <label data-trace-setting="door window bay">洞口宽 <input id="trace-length" type="number" min="300" max="6000" step="50" value="900"> mm</label>
        <label data-trace-setting="window bay">${text('窗类型','Window type')}
          <select id="trace-window-type">
            <option value="plain">${text('普通窗','Standard window')}</option>
            <option value="three-sided">${text('三面玻璃飘窗（向外新增）','Three-sided bay window (outward extension)')}</option>
            <option value="recessed">${text('正面窗飘窗（已有凹口／两侧实墙）','Front-glazed bay window (existing recess)')}</option>
          </select>
        </label>
        <label data-window-field>窗台高 <input id="trace-window-sill" type="number" min="0" max="2400" value="900"> mm</label><label data-window-field>窗高 <input id="trace-window-height" type="number" min="100" max="2800" value="1500"> mm</label><label data-window-field>窗顶高（距地面） <input id="trace-window-head" type="number" max="2800" value="2400"> mm</label><label data-bay-field>飘窗进深 <input id="trace-bay-depth" type="number" min="${bayDepthRange.min}" max="${bayDepthRange.max}" value="600"> mm</label><label data-bay-field>飘窗台高 <input id="trace-bay-height" type="number" min="100" max="1800" value="450"> mm</label><label data-bay-field>窗户高度 <input id="trace-bay-window-height" type="number" min="100" max="2800" value="1950"> mm</label><label data-bay-field>窗顶高（距地面） <input id="trace-bay-head" type="number" max="2800" value="2400"> mm</label>
        <label data-trace-setting="door">门的类型 <select id="trace-door-type"><option value="single">单扇平开门</option><option value="double">对开门</option></select></label><label data-trace-setting="door"><input id="trace-entry" type="checkbox">入户门</label><label data-trace-setting="door">向内侧 <select id="trace-side"><option value="1">下／右</option><option value="-1">上／左</option></select></label><small data-trace-setting="door">保存户型后，选中门可切换向内开／向外开。</small>
      </div>
          <p id="trace-selection-empty">点击画布上的墙体、门窗或房间</p><div id="trace-properties" class="trace-toolbar" hidden></div></div>
      <div class="trace-bottom"><div class="trace-status" id="trace-status" role="status" aria-live="polite"></div>${usePreparationTools?'<div id="trace-opening-approval" hidden></div>':''}<button class="btn" id="trace-confirm">${text('确认原始结构并锁定','Confirm original structure')}</button><button class="btn" id="trace-unlock">${text('解锁并重新核对','Unlock original for correction')}</button><button class="btn primary" id="trace-finish">${text('生成户型，开始布置','Build plan & furnish')}</button>${guided?`<button type="button" class="btn primary" id="trace-step-next" ${roomStep?'aria-describedby="trace-step-progress"':''}>${text('保存并继续','Save and continue')}</button>`:''}${usePreparationTools?'<p id="trace-step-progress" role="status"></p>':''}</div>
    </section>`;
    const [toolbar,work,inspector]=template.content.children;
    const surfaces=[toolbar,work,inspector],qa=selector=>surfaces.flatMap(el=>[...el.querySelectorAll(selector)]);
    const q=selector=>toolbar.querySelector(selector)||work.querySelector(selector)||inspector.querySelector(selector);
    const canvas=q('#trace-canvas'),drawing=canvas.firstElementChild,closeButton=q('#trace-close');
    const openingGuide=q('#trace-opening-guide'),pendingSelect=q('#trace-opening-pending'),nextOpeningButton=q('#trace-opening-next');
    const openingApproval=q('#trace-opening-approval');
    const roomGuide=q('#trace-room-guide'),roomPendingSelect=q('#trace-room-pending'),nextRoomButton=q('#trace-room-next');
    const demolitionPanel=q('#trace-demolition'),roomMergePanel=q('#trace-room-merge'),boundaryPanel=q('#trace-boundary-preview');
    const heightInput=q('#project-ceiling-height');
    let beamTopUsesDefault=false;
    const enteredHeight=()=>heightInput?.validity.valid&&heightInput.value!==''?heightInput.valueAsNumber:undefined;
    const editorCeilingHeight=()=>heightStep?enteredHeight()??FurnishProject.ceilingHeight(ceilingWork):FurnishProject.ceilingHeight(ceilingWork);
    if(usePreparationTools)closeButton.dataset.preparationExit='';
    const nameInput=q('#trace-name'),nameHome=nameInput.parentElement,setupName=q('#trace-setup-name');
    const draftName=()=>nameInput.value.trim()||defaultName;
    const choosingSource=()=>!original&&!draft.image&&draft.source!=='dxf'&&!draft.walls.length;
    const locationPath=q('#trace-setup-location');
    const locationError=q('#trace-location-error'),chooseLocation=q('#trace-location-choose'),resetLocation=q('#trace-location-reset');
    async function updateLocation(directory){
      const request=++locationRequest;
      const suggestion=await repository.availableProjectName(projectDate,directory);
      if(!work.isConnected||request!==locationRequest)return;
      nameInput.placeholder=defaultName=suggestion.name;
      shownDirectory=suggestion.directory;
      selectedDirectory=directory?suggestion.directory:undefined;
      locationPath.textContent=text('项目保存位置','Project location')+' · '+shownDirectory;
      locationPath.hidden=false;
      resetLocation.hidden=!selectedDirectory;
    }
    async function changeLocation(reset){
      if(loading||choosingLocation)return;
      choosingLocation=true;
      chooseLocation.disabled=resetLocation.disabled=true;
      locationError.hidden=true;
      try{
        const directory=reset?undefined:await folderPicker.choose(LANG,{purpose:'save',directory:shownDirectory});
        if(work.isConnected&&(reset||directory))await updateLocation(directory);
      }catch(error){
        if(work.isConnected){locationError.textContent=error.message;locationError.hidden=false;}
      }finally{
        choosingLocation=false;
        chooseLocation.disabled=resetLocation.disabled=false;
      }
    }
    if(repository?.availableProjectName)void updateLocation().catch(()=>{});
    if(folderPicker){
      chooseLocation.onclick=()=>changeLocation(false);
      resetLocation.onclick=()=>changeLocation(true);
    }
    const projectBar=$('.project-bar'),library=$('aside.lib'),footer=$('.app > footer'),electrical=$('#electrical-list-dock');
    const barControls=guided?[...projectBar.children].filter(el=>el.id!=='project-flow'):[projectBar];
    const inactive=[...barControls,library,footer,electrical].filter(el=>!el.inert);
    inactive.forEach(el=>el.inert=true);
    const reopenLayers=$('#layer-sidebar')?.hidden===false;
    if(reopenLayers)FurnishObservationLayers.close();
    const unmount=mountInspector(inspector);
    app.classList.add('editing-floorplan');
    if(reviewOpening)app.classList.add('trace-opening-review');
    if(focusRoom)app.classList.add('trace-room-review');
    designBar.after(toolbar);
    stage.append(work);
    editing=true;
    if(preparation)window.FurnishDesignUI?.renderProjectFlow();
    if(original&&!is3D()&&originalView.s>0){
      const mmPerPixel=1/originalView.s/draft.scale;
      const width=canvas.clientWidth*mmPerPixel,height=canvas.clientHeight*mmPerPixel;
      box=[viewCenter[0]/draft.scale-width/2,viewCenter[1]/draft.scale-height/2,width,height];
    }
    function setCanvasView(next,angle=rotation){
      rotation=angle;
      const [x,y,w,h]=next,b=FurnishDrawing.bounds({x,y,w,h},angle);
      box=[b.x,b.y,b.w,b.h];
    }
    const splitTool=document.createElement('button');splitTool.className='btn';splitTool.dataset.traceMode='zone-split-path';splitTool.textContent='折线拆分区域';q('[data-trace-mode="zone-edit"]').after(splitTool);splitTool.hidden=true;splitTool.style.display='none';
    const dxfUpload=q('#trace-dxf'),imageUpload=q('#trace-upload'),templateGuide=q('#trace-templates');
    const calibrate=q('[data-trace-mode="calibrate"]'),imageSetting=q('#trace-image-setting');
    let replaceDrawing,configurePreparationTools,updateRenovationTools;
    let roomDivisionMenu;
    if(usePreparationTools){
      const tools=q('.trace-tools');
      const select=q('[data-trace-mode="select"]'),draw=q('[data-trace-mode="wall"]');
      const erase=q('[data-trace-mode="erase"]'),openingMode=q('[data-trace-mode="opening"]');
      const imports=q('[data-trace-group="import"]'),openings=q('[data-trace-group="openings"]'),zones=q('[data-trace-group="zones"]');
      const addDoor=openings.querySelector('[data-trace-mode="door"]'),addWindow=openings.querySelector('[data-trace-mode="window"]');
      const history=[q('#trace-undo'),q('#trace-redo'),q('#trace-fit')];
      const toolButtons=[...tools.children].filter(el=>!el.classList.contains('trace-tool-spacer'));
      zones.querySelector('.trace-menu-content').prepend(q('[data-trace-mode="zone-edit"]'),splitTool);
      zones.querySelector('summary').textContent=text('功能区','Room zones');
      replaceDrawing=document.createElement('details');
      replaceDrawing.className='trace-menu';
      replaceDrawing.id='trace-replace-drawing';
      replaceDrawing.innerHTML=`<summary class="btn">${text('替换图纸','Replace drawing')}</summary><div class="trace-menu-content"></div>`;
      dxfUpload.before(replaceDrawing);
      replaceDrawing.lastElementChild.append(dxfUpload,imageUpload);
      dxfUpload.classList.remove('primary');
      openingMode.textContent=changesStep?text('移洞口','Move opening'):text('拖动门窗','Move opening');
      if(changesStep){
        draw.textContent=text('加墙','Add wall');
        erase.textContent=text('拆墙','Remove wall');
        q('#trace-confirm').textContent=text('确认原始结构并开始拆改','Confirm structure and start renovation');
        q('#trace-confirm').classList.add('primary');
      }

      const sideTools=document.createElement('section');
      sideTools.className='trace-side-tools';
      sideTools.setAttribute('aria-labelledby','trace-side-tools-title');
      sideTools.innerHTML=`<h3 id="trace-side-tools-title">${text('编辑工具','Editing tools')}</h3><div></div>`;
      q('.trace-sidebar-fields').append(sideTools);
      const createZones=['zone','zone-rect','zone-poly'].map(mode=>zones.querySelector(`[data-trace-mode="${mode}"]`));
      const icons=new Map([[select,'cursor'],[draw,'wall'],[erase,'trash'],[openingMode,'plan'],
        [addDoor,'panel'],[addWindow,'grid'],
        [history[0],'undo'],[history[1],'redo'],[history[2],'fit']]);
      const roomButtons=roomTools.map(({id,icon})=>{const button=q('#'+id);icons.set(button,icon);return button;});
      if(roomStep)createZones.forEach((button,i)=>icons.set(button,['cut','marquee','plan'][i]));
      for(const [button,icon] of icons){
        const label=document.createElement('span');
        label.textContent=button.textContent;
        button.innerHTML=ico(icon);
        button.append(label);
      }
      const roomSplitButton=roomButtons.find(button=>button.id==='room-split');
      if(roomStep){
        roomDivisionMenu=document.createElement('details');
        roomDivisionMenu.className='trace-menu trace-room-tool-menu';
        roomDivisionMenu.innerHTML=`<summary class="btn">${ico('cut')}<span>${text('划分区域','Divide areas')}</span></summary><div class="trace-menu-content"></div>`;
        const [straight,rectangle,polygon]=createZones;
        roomDivisionMenu.lastElementChild.append(rectangle,polygon,straight,roomSplitButton);
      }
      tools.className='trace-tools trace-canvas-tools';
      tools.setAttribute('role','group');
      tools.setAttribute('aria-label',text('画布工具','Canvas tools'));
      tools.querySelector('.trace-tool-spacer').remove();
      work.append(tools);
      configurePreparationTools=()=>{
        imports.open=editorStep==='drawing';
        const modes={drawing:[select,draw],changes:[select,draw,erase,openingMode],survey:[select,openingMode,openings,erase],height:[select],rooms:[select,roomDivisionMenu,...roomButtons.filter(button=>button!==roomSplitButton)]}[editorStep];
        const railButtons=[...modes,...history];
        const secondary=editorStep==='drawing'?toolButtons.filter(el=>!railButtons.includes(el)):[];
        sideTools.hidden=!secondary.length;
        const firstTool=editorStep==='drawing'&&imports;
        if(firstTool)secondary.unshift(...secondary.splice(secondary.indexOf(firstTool),1));
        for(const button of toolButtons){
          if(roomDivisionMenu?.contains(button))continue;
          button.hidden=!railButtons.includes(button)&&!secondary.includes(button);
          if(!railButtons.includes(button))sideTools.lastElementChild.append(button);
        }
        sideTools.lastElementChild.append(...secondary);
        tools.append(...railButtons);
      };
      configurePreparationTools();
      if(roomDivisionMenu)work.addEventListener('pointerdown',event=>{
        if(!roomDivisionMenu.contains(event.target))roomDivisionMenu.open=false;
      });
      if(changesStep){
        updateRenovationTools=()=>{
          for(const button of [draw,erase,openingMode]){
            button.disabled=phase!=='design';
            button.title=button.disabled?text('请先确认原始结构','Confirm the original structure first'):'';
          }
        };
      }
    }
    const areaHUD=document.createElement('div');areaHUD.id='area-live-hud';areaHUD.hidden=true;areaHUD.setAttribute('role','status');areaHUD.style.cssText='position:absolute;left:12px;top:12px;max-width:90%;padding:8px 12px;background:rgba(255,255,255,.94);border:1px solid #d2dbd5;border-radius:8px;color:#284139;font-size:13px;line-height:1.6;pointer-events:none;z-index:1';canvas.after(areaHUD);
    const report=(message,error=false)=>{
      for(const id of ['trace-status','trace-setup-status']){const status=q('#'+id);status.textContent=message;status.classList.toggle('trace-error',error);}
    };
    const hasBearing=()=>phase==='design'&&draft.walls.some(w=>w.kind==='b'||w.kind==='e');
    const locked=()=>report(changesStep
      ?text('承重墙和外墙仅供查看。请在导入图纸时核对原始墙体分类。','Bearing and exterior walls are read-only. Verify their classification when importing the drawing.')
      :text('承重墙已锁定：不能删除、改型或新开／删除门窗。请点击“解锁并重新核对原始结构”，修改后重新确认。','Bearing walls are locked: no deletion, reclassification or opening changes. Create a new plan to re-enter the original structure.'),true);
    const checkpoint=()=>{past.push(copy(draft));if(past.length>60)past.shift();future=[];dirty=true;};
    const setMode=(m,room=null)=>{demolition=demolitionDrag=null;if(boundaryBase)return report('请先应用或取消边界预览，再切换工具。',true);if(roomDivisionMenu)roomDivisionMenu.open=false;pathDrag=null;splitTarget=null;pathEndOnBoundary=false;vertexAction=null;areaSnap=null;areaPoints=[];areaParent=null;selectedArea=null;regionFocus=room;regionMerge=null;selectedBeam=null;rectDrag=null;pendingOpening=null;selectedOpening=null;mode=m;anchor=null;cursor=null;wallSnap=null;selectedWall=null;selectedWalls=[];render();};
    let roomLabelCache;
    function reviewMarker(kind,id,x,y,unit,action,selected){
      return `<g class="trace-review-marker" data-${kind}-review="${esc(id)}" role="button" tabindex="0"
        aria-label="${esc(action)}" aria-controls="trace-properties" aria-expanded="${selected}"
        transform="translate(${x} ${y}) rotate(${-rotation}) scale(${unit})">
        <rect x="-25" y="-12" width="50" height="24" rx="12"/>
        <text text-anchor="middle" dominant-baseline="central">${text('待确认','Review')}</text>
      </g>`;
    }
    function render(){cancelMove();closeVertexMenu();
      const committedDraft=draft;if(pendingOpening)draft=pendingOpening.next;try{
      q('#trace-settings').hidden=!['wall','door','window','bay'].includes(mode);qa('[data-trace-setting]').forEach(el=>el.hidden=!el.dataset.traceSetting.split(' ').includes(mode));
      const isDXF=draft.source==='dxf';
      calibrate.hidden=imageSetting.hidden=!draft.image||isDXF;
      templateGuide.hidden=usePreparationTools&&isDXF;
      reviewDXFButton.hidden=usePreparationTools||!isDXF||!draft.sourceDXF;
      supplementButton.disabled=!original||!isDXF;
      supplementButton.hidden=usePreparationTools&&supplementButton.disabled;
      updateRenovationTools?.();
      q('#trace-finish').disabled=!!demolition||!!pendingOpening||!!boundaryBase||mode==='zone-split-path'&&areaPoints.length>0||heightStep&&enteredHeight()===undefined;
      if(guided||openingStep){
        const block=stepBlock(committedDraft);
        q('#trace-step-progress').textContent=changesStep&&phase==='survey'?'':block;
        if(guided){
          q('#trace-step-next').disabled=!!block||q('#trace-finish').disabled;
          q('#trace-finish').classList.remove('primary');
        }else if(block&&!createProject)q('#trace-finish').disabled=true;
      }else if(usePreparationTools){
        q('#trace-step-progress').textContent='';
      }
      const canLock=!guided||preparation==='changes';
      q('#trace-confirm').hidden=!original||!!focusRoom||phase==='design'||!canLock;
      q('#trace-unlock').hidden=phase!=='design'||!canLock;
      qa('[data-window-field]').forEach(el=>el.hidden=mode!=='window');qa('[data-bay-field]').forEach(el=>el.hidden=mode!=='bay');
      const saveStatus=boundaryBase?'边界预览未应用':pendingOpening?'尺寸预览未确认':dirty?'修改未保存':'已保存';
      q('#trace-stage').textContent=roomStep?saveStatus:(phase==='design'?'结构已锁定':'原始结构 · 未锁定')+' · '+saveStatus;
      const showRoomProperties=!changesStep&&!roomStep&&mode==='select'&&!!regionFocus;
      q('#trace-properties').hidden=!selectedBeam&&!selectedWall&&!selectedOpening&&!showRoomProperties;
      q('#trace-selection-empty').hidden=!!selectedBeam||!!selectedWall||!!selectedOpening||showRoomProperties||['wall','door','window','bay','calibrate','erase'].includes(mode);
      q('#trace-sidebar-title').textContent=selectedBeam?'梁高属性':selectedWall?'墙体属性':selectedOpening?(changesStep?'洞口位置':'门窗属性'):showRoomProperties?'房间属性':['wall','door','window','bay'].includes(mode)?'新增设置':'属性与操作';
      if(roomStep)q('#trace-sidebar-title').textContent=mode==='select'?text('房间与功能区','Rooms and functional areas'):text('功能区编辑','Edit functional area');
      q('#trace-finish').textContent=roomStep?text('保存房间用途','Save room uses'):original?text('保存户型','Save floor plan'):createProject?text('保存新项目','Save new project'):text('保存新户型','Save new floor plan');
      renderOpeningGuide(committedDraft);
      canvas.setAttribute('viewBox',box.join(' '));drawing.setAttribute('transform',`rotate(${rotation})`);
      const needsSource=choosingSource();
      nameInput.hidden=roomStep;
      app.classList.toggle('trace-choosing-source',needsSource);
      q('#trace-empty').hidden=!needsSource;
      if(needsSource&&nameInput.parentElement!==setupName)setupName.append(nameInput);
      if(!needsSource&&nameInput.parentElement!==nameHome){
        q('#trace-title').after(nameInput);
        q('#trace-setup-status').textContent='';
        q('#trace-status').textContent='';
      }
      q('#trace-undo').disabled=boundaryBase?!boundaryPast.length:!past.length;q('#trace-redo').disabled=boundaryBase?!boundaryFuture.length:!future.length;
      qa('[data-trace-mode]').forEach(b=>b.classList.toggle('on',b.dataset.traceMode===(mode==='bay'?'window':mode)));
      const hints={select:text('点击墙体、门窗或房间。拖动门窗可调整洞口位置。','Select a wall, opening or room. Drag openings to move them.'),'zone-rect':'在空间内按住鼠标拖出矩形，松开后设置名称和用途；区域不能重叠或越过实际墙体。','zone-poly':'依次点击多边形顶点，点击起点或“完成多边形”闭合；支持斜边和凹多边形。Esc 取消。','zone-edit':'先选区域，再拖动橙色控制点或边中点。自动吸附墙面，Shift 可暂时关闭吸附。',zone:'先在要划分的空间内点击分界起点，再点击第二点确定水平或垂直方向；分界自动延伸到区域边缘，不添加实际墙体。可继续细分，或在下方删除分界。',opening:'点击门窗查看位置与尺寸；拖动主体沿墙移动，拖动橙色端点调整宽度。',bay:text('选择飘窗类型并设置尺寸，再点击外围墙。正面窗类型沿已有墙段向室内生成台面，保留两侧实墙；已有窗请在门窗属性中转换。进深从窗所在墙内表面量到台面前沿，台面不计使用面积。','Set width, depth and heights, then click a perimeter wall. Bay platforms are excluded from floor area.'),properties:text('点击墙体修改属性，拖动墙体对齐实际墙角（蓝圈）；拖端点可贴合另一面墙的实际表面，最短 50 mm。Shift 暂停吸附。确认原始结构后，承重墙和外墙仅可查看。','Click a wall to edit its type, thickness, position and length. Bearing/exterior walls become read-only after confirmation.'),calibrate:text('在底图上点击一条已知长度的两端，再输入实际长度（mm）。','Click both ends of a known length, then enter its actual length in mm.'),wall:text('沿墙中心线连续点击描墙，最短 50 mm；自动保持水平／垂直，吸附端点、墙角及另一面墙的实际表面。Shift 暂停吸附，右键或按 Esc 结束一段。','Click along wall centerlines; horizontal/vertical locking and endpoint snapping. Right-click or press Esc to end the chain. Close the outline, then add partitions.'),door:text('点击已有墙段放门。入户门最多一扇；开启侧可在生成后通过属性调整。','Click a wall to place a door. One entry door maximum; adjust its swing later.'),window:text('点击已有墙段放窗；门窗会自动切开墙体洞口。','Click a wall to place a window. Openings cut through the wall.'),erase:text('点击门窗或墙体删除；删除墙体也会移除其门窗。','Click an opening or wall to delete it. Deleting a wall removes its openings.')};
      const stepHint={
        survey:text('点击画布上的门窗，在右侧核对位置、尺寸或开启方向。','Pick an opening on the canvas and review its properties in the sidebar.'),
        changes:phase==='survey'?text('核对原始墙体后，点击「确认原始结构并开始拆改」。','Verify the original walls, then confirm and lock the original structure.'):null,
        height:draft.beams?.length?text('点击紫色梁，在右侧录入梁底和梁顶离地高度。','Select a purple beam to enter its bottom and top heights in the sidebar.'):text('填写从完成地面到天花板的净高。','Enter the clear height from the finished floor to the ceiling.')
      }[editorStep];
      const renovationHint=changesStep&&{
        select:text('拖动墙身移动，拖动墙端贴合。选中墙段后可按 Delete，按住 Shift 暂停吸附。','Drag a partition to move it or drag its end to join a wall. Press Delete on a selected wall. Hold Shift to suspend snapping.'),
        erase:text('点击墙段，在墙旁确认拆除或选择局部拆除。','Select a wall, then confirm removal or choose Remove part beside it.'),
        opening:text('沿所在墙拖动门洞或窗洞，也可在右侧输入距参考墙面的距离。','Drag a door or window opening along its wall, or enter its distance from the reference wall.'),
        wall:text('点击起点和终点添加非承重墙。可连续绘制，右键或按 Esc 结束。','Click the start and end to add a partition. Right-click or press Esc to end the chain.')
      }[mode];
      const toolHint=renovationHint||(openingStep&&mode==='erase'?text('点击要删除的门窗。','Select an opening to remove it.'):hints[mode]);
      q('#trace-hint').hidden=roomStep&&mode==='select'||openingStep&&!!selectedOpening;
      q('#trace-hint').textContent=reviewOpening?text('图中高亮当前洞口。','The current opening is highlighted on the plan.'):mode==='select'&&usePreparationTools&&stepHint||toolHint;
      q('#trace-selection-empty').hidden||=heightStep||changesStep||roomStep;
      q('#trace-selection-empty').textContent=openingStep?text('用画布底部工具栏添加门或窗。','Use the canvas toolbar to add a door or window.'):stepHint||text('点击画布上的墙体、门窗或房间','Select a wall, opening, or room on the canvas.');
      if(mode==='zone-split-path')q('#trace-hint').textContent=splitTarget?(pathEndOnBoundary?'连线已选好，不再继续创建点。绿色端点可拖动重选；按 Enter 或点击“完成折线拆分”设置名称和用途。Esc 保留连线并停止预览。':'在所选区域外边界点击起点，依次点击折点，再点击外边界终点；直接连接两点时只需点击起点和终点。优先吸附已有控制点；绿色点可拖动重选。折线不能跨墙、孔洞或自交。Esc 取消。'):'先点击要拆分的区域，或在下方选择“折线拆分”；再从外边界绘制折线到另一处外边界。';
      const s=draft.scale||10, stroke=box[2]/900;
      let html=draft.image?`<image href="${draft.image}" x="0" y="0" width="${draft.width}" height="${draft.height}" opacity="${q('#trace-opacity').value}"/>`:'';
      if(!heightStep)try{
        const plan=previewPlan(boundaryBase||draft);
        const rooms=plan.rooms.filter(r=>r.counted!==false&&(mode==='select'||zoneModes.includes(mode)||r.zone))
          .map(room=>{
            const areaLabel=FurnishProject.area(room.poly).toFixed(2)+' m²';
            return {...room,areaLabel,name:changesStep?areaLabel:regionSetting(room).name};
          });
        const labelKey=JSON.stringify([rotation,rooms.map(r=>[r.id,r.name])]);
        if(roomLabelCache?.plan!==plan||roomLabelCache.key!==labelKey){
          const labels=FurnishDrawing.roomLabels(rooms,[],{rotation,centered:true});
          roomLabelCache={plan,key:labelKey,anchors:new Map(labels.map(label=>[label.id,label]))};
        }
        for(const room of rooms){
          const path=(room.rings||[room.poly]).map(ring=>'M'+ring.map(p=>p.map(v=>v/s).join(',')).join('L')+'Z').join(' ');
          const selected=regionMerge?.ids.includes(room.id),focused=selected||room.id===regionFocus,edge=focused?'#1688cc':room.zone?'#139687':'none';
          html+=`<path data-zone-room="${esc(room.id)}" ${selected?'data-room-selected ':''}${room.areaId?'data-area="'+esc(room.areaId)+'"':''} d="${path}" fill-rule="evenodd" fill="${room.zone?'#a1cfba':'#dfe8ee'}" fill-opacity="${focused?'.55':'.25'}" stroke="${edge}" stroke-dasharray="${stroke*6} ${stroke*4}" stroke-width="${stroke}"/>`;
          const label=roomLabelCache.anchors.get(room.id);
          if(!label)continue;
          const [x,y]=label.at.map(v=>v/s),font=stroke*12*label.size;
          const nameLine=changesStep?'':`<text y="${-font*.55}" font-size="${font}" font-weight="600">${esc(room.name)}</text>`;
          html+=`<g data-trace-room-label="${esc(room.id)}" transform="translate(${x} ${y}) rotate(${-rotation})" pointer-events="none" text-anchor="middle" dominant-baseline="central">${nameLine}<text y="${changesStep?0:font*.55}" font-size="${font*.85}" fill="#5e584e">${room.areaLabel}</text></g>`;
        }
      }catch(error){}
      html+=draft.walls.map(w=>{const r=FurnishDraft.wallRect(w,s,draft.walls).slice(0,4).map(v=>v/s),color=w.kind==='b'?'#322e29':w.kind==='e'?'#736859':'#a17b54';return `<rect data-w="${esc(w.id)}" ${changesStep&&phase==='design'&&mode==='select'&&w.kind==='n'?`style="cursor:${wallDrag?.moved&&wallDrag.id===w.id?'grabbing':'grab'}"`: ''} x="${r[0]}" y="${r[1]}" width="${r[2]-r[0]}" height="${r[3]-r[1]}" fill="${color}" opacity=".65" stroke="${selectedWalls.includes(w.id)||selectedWall===w.id?'#ef5a24':color}" stroke-width="${stroke*2}"><title>${esc(w.id)} · ${w.kind==='b'?'承重':w.kind==='e'?'外墙':'非承重'} · ${w.thickness} mm</title></rect><line x1="${w.a[0]}" y1="${w.a[1]}" x2="${w.b[0]}" y2="${w.b[1]}" stroke="${color}" stroke-width="${stroke}" stroke-dasharray="${stroke*5} ${stroke*3}" pointer-events="none"/>`;}).join('');
      const selectBay=openingStep&&!reviewOpening&&(mode==='select'||mode==='opening');
      let selectedBay;
      if(!heightStep&&!changesStep)try{
        const preview=cachedBuild(boundaryBase||draft);
        for(const r of preview.rooms.filter(v=>v.bayId)){
          const opening=selectBay&&draft.openings.find(o=>o.id===r.bayId&&o.bay);
          if(opening&&selectedOpening===opening.id)selectedBay=r;
          html+=`<polygon data-bay="${esc(r.bayId)}" points="${r.poly.map(p=>p.map(v=>v/s).join(',')).join(' ')}" fill="#e2dacb" stroke="#267bba" stroke-width="${stroke*2}" ${opening?`data-o="${esc(opening.id)}" style="cursor:pointer"`:'pointer-events="none"'}/>`;
        }
        for(const w of preview.wins.filter(v=>v.bayId))html+=`<rect x="${w.rect[0]/s}" y="${w.rect[1]/s}" width="${(w.rect[2]-w.rect[0])/s}" height="${(w.rect[3]-w.rect[1])/s}" fill="#267bba" pointer-events="none"/>`;
      }catch(e){}
      const reviewMarkers=[];
      const pendingOpeningIds=openingStep?new Set(committedDraft.openings.filter(o=>o.review).map(o=>o.id)):null;
      const canvasTransform=(openingStep||heightStep)&&canvas.getScreenCTM();
      const markerUnit=canvasTransform?1/Math.hypot(canvasTransform.a,canvasTransform.b):stroke;
      if(demolition){
        const [x,y,right,bottom]=(demolition.preview?.removed||demolition.rect).map(v=>v/s);
        const flag=demolition.preview?'data-demolition-preview="wall"':'data-demolition-target';
        html+=`<rect ${flag} x="${x}" y="${y}" width="${right-x}" height="${bottom-y}" stroke-width="${stroke*2}" pointer-events="none"/>`;
      }
      const affectedOpenings=new Set(demolition?.preview?.affected);
      for(const o of heightStep?[]:draft.openings){const w=draft.walls.find(w=>w.id===o.wall);if(!w)continue;const h=w.a[1]===w.b[1],c=w.a.map((v,i)=>v+(w.b[i]-v)*o.t),l=o.length/s/2;
        html+=`<line data-o="${esc(o.id)}" ${affectedOpenings.has(o.id)?'data-demolition-preview="opening"':''} x1="${c[0]-(h?l:0)}" y1="${c[1]-(h?0:l)}" x2="${c[0]+(h?l:0)}" y2="${c[1]+(h?0:l)}" stroke="${o.id===reviewOpening||(openingStep||changesStep)&&o.id===selectedOpening?'#ef5a24':o.kind==='window'?'#267bba':!changesStep&&o.entry?'#e75d28':'#139687'}" stroke-width="${w.thickness/s+stroke*2}" style="cursor:${roomStep?'inherit':mode==='opening'&&(!changesStep||w.kind==='n')?(h?'ew-resize':'ns-resize'):'pointer'}"/>`;
        const openingLabel=changesStep?(o.kind==='window'?text('窗洞','Window opening'):text('门洞','Doorway'))
          :o.bay?text('飘窗','Bay window'):o.kind==='window'?text('窗','Window'):o.entry?text('入户','Entry'):text('门','Door');
        if(!roomStep)html+=`<text pointer-events="none" x="${c[0]}" y="${c[1]-stroke*8}" text-anchor="middle" font-size="${stroke*12}" fill="#343029">${openingLabel} ${o.length}</text>`;
        if(pendingOpeningIds?.has(o.id)){
          const offset=w.thickness/s/2+markerUnit*16;
          const x=h?c[0]:c[0]+(c[0]<draft.width/2?1:-1)*(offset+markerUnit*25);
          const y=h?c[1]+(c[1]<draft.height/2?1:-1)*(offset+markerUnit*8):c[1];
          const action=text(`核对${openingLabel} ${Math.round(o.length)} mm`,`Review ${openingLabel} ${Math.round(o.length)} mm`);
          reviewMarkers.push(reviewMarker('opening',o.id,x,y,markerUnit,action,selectedOpening===o.id));
        }
      }
      const chosen=draft.openings.find(o=>o.id===selectedOpening);
      for(const b of roomStep?[]:draft.beams||[]){
        const v=FurnishDraft.beamVertical(b,editorCeilingHeight());
        html+=`<polygon data-beam="${esc(b.id)}" points="${b.poly.map(p=>p.join(',')).join(' ')}" fill="#9467bd" fill-opacity="0.22" stroke="${selectedBeam===b.id?'#ef5a24':'#9467bd'}" stroke-dasharray="${stroke*8} ${stroke*5}" stroke-width="${stroke*2}" ${openingStep?'pointer-events="none"':'style="cursor:pointer"'}><title>${esc(b.name)}${usePreparationTools?'':' · 点击设置梁厚'} · ${v?`梁底离地 ${v.bottom} mm / 梁厚 ${v.top-v.bottom} mm${v.assumed?' · 默认示意待核对':''}`:'高度待核对'}</title></polygon>`;
        if(heightStep&&(!v||v.assumed)){
          const [left,top,right,bottom]=bbox(b.poly);
          const horizontal=right-left>=bottom-top;
          const x=horizontal?(left+right)/2:right+32*markerUnit;
          const y=horizontal?top-19*markerUnit:(top+bottom)/2;
          const name=b.name||text('房梁','Beam');
          reviewMarkers.push(reviewMarker('beam',b.id,x,y,markerUnit,text(`核对${name}高度`,`Review height of ${name}`),selectedBeam===b.id));
        }
      }
      // Service points are references: keep zone fills and boundaries visible through them.
      for(const m of roomStep?[]:draft.markers||[]){const color=m.kind==='gas'?'#c35b20':'#087c9c';html+=`<g data-service="${esc(m.id)}"><title>${esc(m.name)} · ${esc(m.sourceLayer||'DXF')} · 竖管占位 Ø${FurnishDraft.serviceDiameter(m)} mm，不限制功能区边界</title><circle cx="${m.at[0]}" cy="${m.at[1]}" r="${FurnishDraft.serviceDiameter(m)/2/s}" fill="${zoneModes.includes(mode)?'none':'white'}" stroke="${color}" stroke-width="${stroke*2}"/><text x="${m.at[0]+FurnishDraft.serviceDiameter(m)/2/s+stroke*3}" y="${m.at[1]}" font-size="${stroke*12}" fill="${color}">${esc(m.name)}</text></g>`;}
      if(chosen){const w=draft.walls.find(w=>w.id===chosen.wall),axis=w.a[1]===w.b[1]?0:1,c=w.a.map((v,i)=>v+(w.b[i]-v)*chosen.t);if(!changesStep&&!(phase==='design'&&w.kind!=='n'))html+=[-1,1].map(end=>{const p=[...c];p[axis]+=end*chosen.length/s/2;return `<circle data-o="${esc(chosen.id)}" data-opening-end="${end}" cx="${p[0]}" cy="${p[1]}" r="${stroke*6}" fill="#ef5a24" stroke="white" stroke-width="${stroke*2}"/>`;}).join('');}
      if(selectedBay&&!pendingOpening){
        const snap=openingDrag?.snap;
        if(snap){
          const a=snap.axis===0?[snap.from,snap.at]:[snap.at,snap.from];
          const b=snap.axis===0?[snap.to,snap.at]:[snap.at,snap.to];
          html+=`<line data-bay-depth-snap="${snap.kind}" x1="${a[0]/s}" y1="${a[1]/s}" x2="${b[0]/s}" y2="${b[1]/s}" stroke="#1688cc" stroke-width="${markerUnit*2}" stroke-dasharray="${markerUnit*5} ${markerUnit*3}" pointer-events="none"/>`;
        }
        const wall=draft.walls.find(w=>w.id===chosen.wall);
        if(phase!=='design'||wall.kind==='n')html+=bayDepthHandle(selectedBay,chosen,wall,markerUnit);
      }
      if(anchor&&cursor&&mode==='wall')html+=`<text x="${(anchor[0]+cursor[0])/2}" y="${(anchor[1]+cursor[1])/2-stroke*8}" font-size="${stroke*12}" fill="#a33">${Math.round(Math.hypot(cursor[0]-anchor[0],cursor[1]-anchor[1])*s)} mm</text>`;
      if(anchor&&cursor&&mode==='wall'&&Math.hypot(cursor[0]-anchor[0],cursor[1]-anchor[1])*s>=FurnishDraft.minWallLength){const w={id:'trace_preview',a:anchor,b:cursor,thickness:Number(q('#trace-thickness').value),kind:newWallKind()},r=FurnishDraft.wallRect(w,s,[...draft.walls,w]).map(v=>v/s);html+=`<rect x="${r[0]}" y="${r[1]}" width="${r[2]-r[0]}" height="${r[3]-r[1]}" fill="#ef5a24" fill-opacity=".2" stroke="#ef5a24" stroke-width="${stroke}" pointer-events="none"/>`;}
      if(anchor){html+=`<circle cx="${anchor[0]}" cy="${anchor[1]}" r="${stroke*5}" fill="#ef5a24"/>`;if(cursor)html+=`<line x1="${anchor[0]}" y1="${anchor[1]}" x2="${cursor[0]}" y2="${cursor[1]}" stroke="#ef5a24" stroke-width="${stroke*2}" stroke-dasharray="${stroke*6} ${stroke*4}"/>`;}
      const active=draft.walls.find(w=>w.id===selectedWall);
      if(active&&(!changesStep&&!(phase==='design'&&['b','e'].includes(active.kind))||
        changesStep&&phase==='design'&&mode==='select'&&active.kind==='n'&&selectedWalls.length===1)){
        const axis=active.a[1]===active.b[1]?0:1;
        const rect=FurnishDraft.wallRect(active,s,draft.walls),radius=changesStep?wallSnapRadius()/2:stroke*6;
        const direction=axis===0?'ew-resize':'ns-resize';
        html+=['a','b'].map(end=>{
          const point=[...active[end]];
          if(changesStep)point[axis]=rect[axis+(active[end][axis]>active[end==='a'?'b':'a'][axis]?2:0)]/s;
          return `<circle data-end="${end}" cx="${point[0]}" cy="${point[1]}" r="${radius}" fill="#ef5a24" stroke="white" stroke-width="${radius/3}" style="cursor:${direction}"><title>${text('拖动墙端','Drag wall end')}</title></circle>`;
        }).join('');
      }
      if(selectedOpening&&q('#op-reference').value&&typeof openingDimensionSVG==='function')html+=openingDimensionSVG(FurnishDraft.openingDimension(draft,selectedOpening,q('#op-reference').value),s,stroke*12);
      if(rectDrag&&cursor){const a=rectDrag.start,b=cursor;html+=`<rect x="${Math.min(a[0],b[0])}" y="${Math.min(a[1],b[1])}" width="${Math.abs(b[0]-a[0])}" height="${Math.abs(b[1]-a[1])}" fill="#139687" fill-opacity=".18" stroke="#139687" stroke-width="${stroke*2}" pointer-events="none"/>`;}
      if(mode==='zone-split-path'&&splitTarget){const r=cachedBuild(draft).rooms.find(r=>r.id===splitTarget),z=draft.zones?.find(z=>z.id===splitTarget),points=z?.poly||(r?.poly||[]).map(p=>p.map(v=>v/s));for(const [i,p]of points.entries())html+=`<circle data-split-vertex="${i}" cx="${p[0]}" cy="${p[1]}" r="${stroke*6}" fill="#1688cc" stroke="white" stroke-width="${stroke*2}"/><text x="${p[0]+stroke*8}" y="${p[1]-stroke*8}" fill="#1688cc" font-size="${stroke*12}" pointer-events="none">${i+1}</text>`;}
      if(areaPoints.length){const points=[...areaPoints,...(cursor?[cursor]:[])];html+=`<polyline points="${points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#139687" stroke-width="${stroke*2}" pointer-events="none"/>`;for(const p of areaPoints)html+=`<circle cx="${p[0]}" cy="${p[1]}" r="${stroke*4}" fill="#139687" ${mode==='zone-split-path'?'data-path-point="'+areaPoints.indexOf(p)+'"':'pointer-events="none"'}/>`;}
      if(mode==='zone-split-path'&&splitTarget){const r=cachedBuild(draft).rooms.find(r=>r.id===splitTarget);if(r)html+=`<path d="${(r.rings||[r.poly]).map(ring=>'M'+ring.map(p=>p.map(v=>v/s).join(',')).join('L')+'Z').join(' ')}" fill="none" stroke="#1688cc" stroke-width="${stroke*3}" pointer-events="none"/>`;}
      if(mode==='zone-edit'){
        for(const [index,z]of (draft.zoneSplits||[]).entries())try{const parent=cachedBuild({...draft,zoneSplits:draft.zoneSplits.slice(0,index),zones:[]}).rooms.find(r=>r.id===z.parent),axis=z.axis,along=1-axis,edge=z.at*s,values=[];
          for(let i=0;i<parent.poly.length;i++){const a=parent.poly[i],b=parent.poly[(i+1)%parent.poly.length];if(a[axis]!==b[axis]&&edge>=Math.min(a[axis],b[axis])&&edge<=Math.max(a[axis],b[axis]))values.push(a[along]+(b[along]-a[along])*(edge-a[axis])/(b[axis]-a[axis]));}
          const sorted=[...new Set(values)].sort((a,b)=>a-b);for(let i=1;i<sorted.length;i++){const p=[0,0];p[axis]=edge;p[along]=(sorted[i-1]+sorted[i])/2;if(!inPoly(p[0],p[1],parent.poly))continue;const a=[...p],b=[...p];a[along]=sorted[i-1];b[along]=sorted[i];html+=`<line data-zone-split="${esc(z.id)}" x1="${a[0]/s}" y1="${a[1]/s}" x2="${b[0]/s}" y2="${b[1]/s}" stroke="#139687" stroke-width="${stroke*4}" stroke-dasharray="${stroke*7} ${stroke*4}"/><circle data-zone-split="${esc(z.id)}" cx="${p[0]/s}" cy="${p[1]/s}" r="${stroke*5}" fill="#ef5a24"/>`;}
        }catch(e){}
        const selected=draft.zones?.find(z=>z.id===selectedArea);
        if(selected){
          const handles=[];
          for(let i=0;i<selected.poly.length;i++){
            const a=selected.poly[i],b=selected.poly[(i+1)%selected.poly.length];
            html+=`<line data-area="${esc(selected.id)}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#ef5a24" stroke-width="${stroke*4}"/>`;
            handles.push(`<circle data-area-edge="${i}" cx="${(a[0]+b[0])/2}" cy="${(a[1]+b[1])/2}" r="${stroke*5}" fill="#ef5a24" stroke="white" stroke-width="${stroke}"/><circle data-area-vertex="${i}" cx="${a[0]}" cy="${a[1]}" r="${stroke*6}" fill="#ef5a24" stroke="white" stroke-width="${stroke*2}"/>`);
          }
          html+=handles.join('');
        }
      }
      if(mode==='zone-edit'){const z=draft.zones?.find(z=>z.id===selectedArea);if(z)for(const [i,p]of z.poly.entries())html+=`<text x="${p[0]+stroke*8}" y="${p[1]-stroke*8}" font-size="${stroke*12}" fill="#b84714" stroke="white" stroke-width="${stroke*2}" paint-order="stroke" pointer-events="none">${i+1}</text>`;}
      if(mode==='zone-edit'){const z=draft.zones?.find(z=>z.id===selectedArea);if(z)for(const [i,a]of z.poly.entries()){const b=z.poly[(i+1)%z.poly.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);html+=`<text data-area-length="${i}" x="${(a[0]+b[0])/2}" y="${(a[1]+b[1])/2-stroke*10}" font-size="${stroke*15}" text-anchor="middle" fill="#b84714" stroke="white" stroke-width="${stroke*2}" paint-order="stroke" pointer-events="none">${(length*s).toFixed(1)} mm</text>`;}}
      drawing.innerHTML=html+reviewMarkers.join('');
      renderDemolition();
      renderRoomMerge();
      renderBoundaryMarker();
      const cutPoints=demolition?.range||(demolition?.first!==undefined?[demolition.first]:[]);
      cutPoints.forEach((value,index)=>{
        const [x,y]=demolitionPoint(value);
        const direction=demolition.axis===0?'ew-resize':'ns-resize';
        drawing.insertAdjacentHTML('beforeend',`<circle data-demolition-point="${index}" cx="${x}" cy="${y}" r="${wallSnapRadius()/2}" stroke-width="${wallSnapRadius()/6}" style="cursor:${direction}"/>`);
      });
      if(wallSnap)drawing.insertAdjacentHTML('beforeend',`<g data-wall-snap="${wallSnap.kind}" pointer-events="none"><circle cx="${wallSnap.point[0]}" cy="${wallSnap.point[1]}" r="${stroke*7}" fill="none" stroke="#1688cc" stroke-width="${stroke*2}"/><text x="${wallSnap.point[0]+stroke*10}" y="${wallSnap.point[1]-stroke*10}" font-size="${stroke*12}" fill="#1688cc" stroke="white" stroke-width="${stroke*2}" paint-order="stroke">${wallSnap.kind==='face'?'墙面':wallSnap.kind==='end'?'墙端':'墙角'}已吸附</text></g>`);
      if(areaSnap)drawing.insertAdjacentHTML('beforeend',`<circle cx="${areaSnap.point[0]}" cy="${areaSnap.point[1]}" r="${stroke*7}" fill="none" stroke="#1688cc" stroke-width="${stroke*2}" pointer-events="none"><title>${areaSnap.label}</title></circle>`);
      if(areaSnap?.guides)for(const guide of areaSnap.guides){const a=[...guide.from],b=[...areaSnap.point];a[guide.axis]=b[guide.axis];drawing.insertAdjacentHTML('beforeend',`<line data-alignment-guide="${guide.axis}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#1688cc" stroke-width="${stroke}" stroke-dasharray="${stroke*5} ${stroke*3}" pointer-events="none"/>`);}
      let live=liveValue;const stable=boundaryBase||draft,nextKey=JSON.stringify([stable.walls,stable.openings,stable.scale,stable.zoneSplits,stable.zones,stable.regionSettings]);
      if(!heightStep&&nextKey!==liveKey){
        try{
          livePlan=previewPlan(stable);
          const rooms=livePlan.rooms.filter(r=>r.counted!==false);
          const total=rooms.reduce((n,r)=>n+FurnishProject.area(r.poly),0).toFixed(2);
          live=roomStep?text(`${rooms.length} 个区域 · ${total} m²`,`${rooms.length} areas · ${total} m²`)
            :text(` · ${rooms.length} 个房间 · ${total} m²`,` · ${rooms.length} rooms`);
        }catch(e){livePlan=null;live=text(' · 墙线尚未闭合或门窗冲突',' · Incomplete walls or conflicting openings');}
        liveKey=nextKey;liveValue=live;
      }
      if(zoneModes.includes(mode)){
        q('#trace-properties').hidden=false;q('#trace-selection-empty').hidden=true;
        const properties=q('#trace-properties');
        const splits=boundaryBase||roomStep&&mode!=='zone'&&mode!=='zone-edit'?[]:draft.zoneSplits||[];
        properties.innerHTML=splits.map(z=>`<div><b>${esc(z.parts.map(p=>p.name).join(' / '))}</b><button class="btn" data-zone-remove="${esc(z.id)}">删除分界</button></div>`).join('')+(mode==='zone-poly'?`<button class="btn primary" id="area-complete" ${areaPoints.length<3?'disabled':''}>完成多边形</button>${roomStep?'':'<button class="btn" id="area-cancel">取消绘制</button>'}`:'');
        q('#trace-properties').querySelectorAll('[data-area-select]').forEach(b=>b.onclick=()=>selectRegionBoundary(b.dataset.areaSelect));
        if(livePlan&&!roomStep){
          const rooms=livePlan.rooms.filter(r=>r.counted!==false),active=rooms.find(r=>r.id===(splitTarget||selectedArea||regionFocus))||rooms[0];
          if(active){regionFocus=active.id;q('#trace-sidebar-title').textContent='功能区';
            q('#trace-properties').insertAdjacentHTML('beforeend',`<section class="trace-region-card"><label class="trace-region-picker">当前区域<select id="region-picker" aria-label="选择功能区">${rooms.map(r=>`<option value="${esc(r.id)}" ${r.id===active.id?'selected':''}>${esc(regionSetting(r).name)} · ${FurnishProject.area(r.poly).toFixed(2)} m²</option>`).join('')}</select></label><div class="trace-region-summary"><b>${esc(regionSetting(active).name)}</b><strong>${FurnishProject.area(active.poly).toFixed(3)} <small>m²</small></strong></div><small>在图中点击区域，或从上方切换。</small><div class="trace-region-actions"><button class="btn" data-region-name="${esc(active.id)}">名称／用途</button><button class="btn primary" data-region-boundary="${esc(active.id)}">调整边界</button><button class="btn" data-region-split="${esc(active.id)}">折线拆分</button><button class="btn" data-region-merge="${esc(active.id)}">合并相邻区域</button></div><details class="trace-region-more"><summary>更多操作</summary><p>删除划分后恢复为未划分空间，实际墙体和全屋面积保留。</p><button class="btn danger" data-region-remove="${esc(active.id)}">删除区域划分</button></details></section>`);
            q('#region-picker').onchange=()=>{if(boundaryBase){render();return report('请先应用或取消边界预览。',true);}regionFocus=q('#region-picker').value;selectedArea=null;if(mode==='zone-split-path'){splitTarget=regionFocus;areaPoints=[];pathEndOnBoundary=false;}render();};
            q('#trace-properties').querySelector('[data-region-name="'+active.id+'"]').onclick=()=>regionNameDialog(active.id);
            q('#trace-properties').querySelector('[data-region-boundary="'+active.id+'"]').onclick=()=>selectRegionBoundary(active.id);
            q('#trace-properties').querySelector('[data-region-split="'+active.id+'"]').onclick=()=>{setMode('zone-split-path');splitTarget=active.id;regionFocus=active.id;render();};
            q('#trace-properties').querySelector('[data-region-merge="'+active.id+'"]').onclick=()=>mergeRegionDialog(active.id);
            q('#trace-properties').querySelector('[data-region-remove="'+active.id+'"]').onclick=()=>{try{const next=FurnishDraft.removeRegion(draft,active.id);checkpoint();draft=next;regionFocus=null;setMode('zone-edit');}catch(e){report(e.message,true);}};
          }
        }
        if(mode==='zone-split-path') {const target=livePlan?.rooms.find(r=>r.id===splitTarget),ready=areaPoints.length>=2&&pathEndOnBoundary,step=!target?'先选择要拆分的区域':!areaPoints.length?'第 1 步：点击蓝色边界设置起点':!ready?'第 2 步：点击折点，再点击蓝色边界设置终点':'第 3 步：完成拆分并设置名称／用途';q('#trace-properties').insertAdjacentHTML('beforeend',`<label class="trace-orthogonal"><input type="checkbox" id="area-path-orthogonal" ${splitOrthogonal?'checked':''}> 直角切割（水平／垂直）</label><p id="area-path-status" role="status">${areaSnap?esc(areaSnap.label)+'<br>':''}${target?'正在拆分：'+esc(regionSetting(target).name)+' · ':''}${step}</p><button class="btn primary" id="area-path-complete" ${ready?'':'disabled'} title="${step}">${ready?'完成折线拆分':!target?'请先选择区域':!areaPoints.length?'等待边界起点':'等待边界终点'}</button><button class="btn" id="area-path-cancel">${roomStep?text('返回房间属性','Back to room properties'):'退出折线拆分'}</button>`);q('#area-path-orthogonal').onchange=()=>{splitOrthogonal=q('#area-path-orthogonal').checked;cursor=null;render();};q('#area-path-complete').onclick=completeRegionPath;q('#area-path-cancel').onclick=()=>roomStep?setMode('select',splitTarget):setMode('zone-edit');}
        if(mode==='zone-edit'&&selectedArea){
          const properties=q('#trace-properties');
          if(!roomStep){
            properties.insertAdjacentHTML('beforeend','<button class="btn primary" id="area-boundary-apply">应用边界</button><button class="btn" id="area-boundary-cancel">取消边界调整</button>');
            q('#area-boundary-apply').onclick=applyBoundaryPreview;
            q('#area-boundary-cancel').onclick=cancelBoundaryPreview;
          }
          properties.insertAdjacentHTML('beforeend','<button class="btn" id="area-precision">精确边界尺寸</button><small>共用边界联动调整，收窄后空出的面积纳入未划分空间。拖动时吸附墙面和顶点，按住 Shift 暂停吸附。坐标原点为画布左上角，单位 mm。</small>');
          q('#area-precision').onclick=areaPrecision;
        }
        if(mode==='zone-edit'&&selectedArea)q('#trace-properties').insertAdjacentHTML('beforeend',`<small id="area-vertex-hint">双击橙色边增加控制点；双击橙色控制点删除。也可右键打开就地菜单。拖动控制点形成折线，删除后连接前后两点。</small>`);
        if(mode==='zone-edit'&&livePlan){const rooms=livePlan.rooms.filter(r=>r.counted!==false),snap=areaSnap?`${areaSnap.label} · X ${(areaSnap.point[0]*s).toFixed(1)} / Y ${(areaSnap.point[1]*s).toFixed(1)} mm`:areaDrag?.shift?'吸附已暂停（Shift）':areaDrag?'未吸附':'拖动时显示吸附提示';q('#trace-properties').insertAdjacentHTML('beforeend',`<details class="trace-region-areas"><summary>全屋面积明细</summary>${rooms.map(r=>`<div data-live-area="${esc(r.id)}">${esc(regionSetting(r).name)} <b>${FurnishProject.area(r.poly).toFixed(3)}</b> m²</div>`).join('')}<div id="area-live-total">全屋合计 ${rooms.reduce((n,r)=>n+FurnishProject.area(r.poly),0).toFixed(6)} m²</div><p id="area-snap-status" role="status">${esc(snap)}</p></details>`);}
        if(boundaryBase){if(q('#region-picker'))q('#region-picker').disabled=true;q('#area-precision').disabled=true;q('#trace-properties').querySelectorAll('[data-region-name],[data-region-boundary],[data-region-split],[data-region-merge],[data-region-remove]').forEach(b=>b.disabled=true);}q('#trace-properties').querySelectorAll('[data-area-remove]').forEach(b=>b.onclick=()=>{try{const next=FurnishDraft.removeZone(draft,b.dataset.areaRemove);checkpoint();draft=next;selectedArea=null;render();}catch(e){report(e.message,true);}});
        if(q('#area-complete'))q('#area-complete').onclick=completePolygon;if(q('#area-cancel'))q('#area-cancel').onclick=()=>{areaPoints=[];cursor=null;render();};
        if(roomStep&&mode!=='zone-split-path'&&!boundaryBase){
          properties.insertAdjacentHTML('beforeend',`<button type="button" class="btn" id="trace-room-back">${text('返回房间属性','Back to room properties')}</button>`);
          q('#trace-room-back').onclick=()=>selectRoom(selectedArea||splitTarget||regionFocus);
        }
        q('#trace-properties').querySelectorAll('[data-zone-remove]').forEach(b=>{const button=document.createElement('button');button.className='btn';button.textContent='精确分界位置';button.onclick=()=>splitPrecision(b.dataset.zoneRemove);b.before(button);});
        q('#trace-properties').querySelectorAll('[data-zone-remove]').forEach(b=>b.onclick=()=>{try{const next=FurnishDraft.removeZoneSplit(draft,b.dataset.zoneRemove);checkpoint();draft=next;anchor=null;zoneParent=null;render();}catch(e){report(e.message,true);}});
      }
      if(roomStep){
        const selected=mode==='select'&&!regionMerge&&livePlan?.rooms.some(room=>room.id===regionFocus&&room.counted!==false);
        const removable=selected&&draft.zones?.some(zone=>zone.id===regionFocus);
        for(const {id,mode:toolMode} of roomTools){
          const button=q('#'+id),active=mode===toolMode;
          button.disabled=toolMode?!selected&&!active:!removable;
          if(toolMode){
            button.classList.toggle('on',active);
            button.setAttribute('aria-pressed',String(active));
          }
        }
      }
      if(roomDivisionMenu){
        roomDivisionMenu.firstElementChild.classList.toggle('on',!!roomDivisionMenu.lastElementChild.querySelector('.on'));
      }
      if((roomStep&&mode==='select')||showRoomProperties){
        const rooms=livePlan?.rooms.filter(r=>r.counted!==false),room=rooms?.find(r=>r.id===regionFocus);
        const properties=q('#trace-properties');
        if(regionMerge){
          properties.hidden=false;
          properties.innerHTML=`${roomPicker(rooms,regionFocus)}
            <small>${text(`合并后沿用「${esc(regionMerge.name)}」的名称、用途和地面材料。`,
              `The result keeps the name, use, and flooring of “${esc(regionMerge.name)}”.`)}</small>`;
          bindRoomPicker();
        }else if(room){
          const setting=regionSetting(room),list=roomStep?rooms.map(r=>[r.id,regionSetting(r).name,regionUse(r)]):null;
          const key=JSON.stringify([room.id,setting.name,setting.use,room.poly,list]);
          properties.hidden=false;
          if(properties.dataset.roomKey!==key||!q('#region-inline-use'))roomProperties(room,key,roomStep?rooms:null);
        }else if(roomStep){
          regionFocus=null;
          properties.hidden=false;
          properties.innerHTML=rooms?.length?`${roomPicker(rooms)}
            <button type="button" class="btn primary" id="room-split-rectangles">${text('自动矩形划分','Split into rectangles')}</button>`
            :text('没有可设置用途的房间。','No rooms are available to classify.');
          if(rooms?.length){
            bindRoomPicker();
            q('#room-split-rectangles').onclick=rectangleSplitDialog;
          }
        }
      }
      if(roomGuide)renderRoomGuide(livePlan?.rooms||[]);
      areaHUD.hidden=mode!=='zone-edit'||!livePlan;if(!areaHUD.hidden){const rooms=livePlan.rooms.filter(r=>r.counted!==false),changed=new Set((draft.zones||[]).filter(z=>z.id===selectedArea||areaDrag&&JSON.stringify(z.poly)!==JSON.stringify(areaDrag.before.zones?.find(o=>o.id===z.id)?.poly)).map(z=>z.id)),snap=areaSnap?.label||(areaDrag?.shift?'吸附暂停（Shift）':areaDrag?'未吸附':'墙面／顶点吸附已启用');areaHUD.innerHTML=rooms.filter(r=>changed.has(r.id)).map(r=>`${esc(regionSetting(r).name)} <b>${FurnishProject.area(r.poly).toFixed(3)} m²</b>`).join(' · ')+`<div>全屋 ${rooms.reduce((n,r)=>n+FurnishProject.area(r.poly),0).toFixed(6)} m² · ${esc(snap)}</div>`;}
      const heightSummary=text(`${draft.walls.length} 段墙 · ${draft.beams?.length||0} 根梁`,`${draft.walls.length} walls · ${draft.beams?.length||0} beams`);
      const roomSummary=livePlan?live:'';
      report(needsSource?'':heightStep?heightSummary:boundaryBase?(roomStep?'边界预览待确认 · 在画布确认或取消':'边界预览未应用 · 完成调整后点击“应用边界”'):roomStep?roomSummary:draft.scale?`${draft.walls.length} 段墙 · ${draft.openings.length} 处门窗${draft.markers?.length?' · '+draft.markers.length+' 处水气点位':''}${live}${areaDrag?' · 边界联动调整中 · '+(areaSnap?.label|| (areaDrag.shift?'吸附暂停':'未吸附')):''}`:'请先校准底图比例。');
      }finally{draft=committedDraft;}
    }
    function bayDepthHandle(room,opening,wall,unit){
      const {axis,normal,side,at}=FurnishDraft.bayDepthEdge(draft,room,wall);
      // A room can clip the platform. Use the longest segment on the visible far edge.
      let point,longest=-1;
      room.poly.forEach((a,i)=>{
        if(Math.abs(a[normal]-at)>1e-6)return;
        const b=room.poly[(i+1)%room.poly.length];
        const length=Math.abs(b[normal]-at)<1e-6?Math.abs(b[axis]-a[axis]):0;
        if(length<=longest)return;
        longest=length;
        point=length?a.map((v,j)=>(v+b[j])/2):a;
      });
      const [x,y]=point.map(v=>v/draft.scale);
      const direction=Math.abs((normal===0?Math.cos:Math.sin)(rotation*Math.PI/180))>=Math.SQRT1_2?'ew-resize':'ns-resize';
      const snapped=openingDrag?.snap;
      const label=text('拖动调整飘窗进深（Shift 暂停吸附）','Drag to adjust bay depth (Shift suspends snapping)');
      return `<g transform="translate(${x} ${y}) rotate(${-rotation}) scale(${unit})">
        <circle data-o="${esc(opening.id)}" data-bay-depth="${side}" cx="0" cy="0" r="7" fill="${snapped?'#1688cc':'#ef5a24'}" stroke="white" stroke-width="2" style="cursor:${direction}"><title>${label}</title></circle>
        <text x="11" y="0" dominant-baseline="central" font-size="12" font-weight="600" fill="#a53b13" stroke="#fff" stroke-width="3" paint-order="stroke" pointer-events="none">${text('进深','Depth')} ${Math.round(opening.bay.depth*100)/100} mm</text>
      </g>`;
    }
    function position(e){const p=canvas.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const m=drawing.getScreenCTM();if(!m)return [0,0];const v=p.matrixTransform(m.inverse());return [v.x,v.y];}
    function wallSnapRadius(){const m=canvas.getScreenCTM();return m?12/Math.hypot(m.a,m.b):box[2]/100;}
    function snapped(p,e={}){
      let v=[Math.round(Math.max(0,Math.min(draft.width,p[0]))*100)/100,Math.round(Math.max(0,Math.min(draft.height,p[1]))*100)/100];
      const fixed=wallDrag?wallDrag.before.walls.find(w=>w.id===wallDrag.id)[wallDrag.end==='a'?'b':'a']:anchor;
      const axis=wallDrag?(wallDrag.before.walls.find(w=>w.id===wallDrag.id).a[1]===wallDrag.before.walls.find(w=>w.id===wallDrag.id).b[1]?0:1):fixed?(Math.abs(v[0]-fixed[0])>=Math.abs(v[1]-fixed[1])?0:1):null;
      if(fixed&&axis!==null)v[1-axis]=fixed[1-axis];
      const raw=[...v],radius=wallSnapRadius(),endpoints=draft.walls.filter(w=>w.id!==wallDrag?.id).flatMap(w=>[w.a,w.b]);wallSnap=null;
      if(e.shiftKey)return v;
      if(!fixed){const near=endpoints.map(p=>({p,d:Math.hypot(p[0]-v[0],p[1]-v[1])})).filter(p=>p.d<=radius).sort((a,b)=>a.d-b.d)[0];if(near)return [...near.p];}
      else {
        const wall=wallDrag?{...copy(wallDrag.before.walls.find(w=>w.id===wallDrag.id)),[wallDrag.end]:v}:{id:'trace_preview',a:[...fixed],b:v,thickness:Number(q('#trace-thickness').value),kind:newWallKind()};
        if(Math.hypot(wall.b[0]-wall.a[0],wall.b[1]-wall.a[1])>1e-6){wallSnap=FurnishDraft.snapWall(wallDrag?.before||draft,wall,{radius,mode:wallDrag?.end||'b',alignFaces:changesStep});if(wallSnap)return [...wallSnap.wall[wallDrag?.end||'b']];}
      }
      for(let k=0;k<2;k++){if(fixed&&k!==axis)continue;const near=endpoints.filter(a=>Math.abs(a[k]-v[k])<=radius&&(!fixed||Math.abs(a[k]-fixed[k])*draft.scale>=FurnishDraft.minWallLength-1e-6)).sort((a,b)=>Math.abs(a[k]-v[k])-Math.abs(b[k]-v[k]))[0];if(near)v[k]=near[k];}
      if(fixed&&Math.hypot(v[0]-fixed[0],v[1]-fixed[1])*draft.scale<FurnishDraft.minWallLength)return raw;
      return v;
    }
    function nearest(p){
      return draft.walls.map(w=>{const dx=w.b[0]-w.a[0],dy=w.b[1]-w.a[1],t=Math.max(0,Math.min(1,((p[0]-w.a[0])*dx+(p[1]-w.a[1])*dy)/(dx*dx+dy*dy)));return {w,t,d:Math.hypot(p[0]-w.a[0]-dx*t,p[1]-w.a[1]-dy*t)};}).sort((a,b)=>a.d-b.d)[0];
    }
    function boundaryPoly(z,type,i,target){
      const poly=copy(z.poly),a=z.poly[i];
      if(type==='vertex'){const rect=poly.length===4&&poly.every((a,i)=>{const b=poly[(i+1)%4];return a[0]===b[0]||a[1]===b[1];});if(rect){for(const p of poly)for(const axis of [0,1])if(p[axis]===a[axis])p[axis]=target[axis];}else poly[i]=target;}
      else{const j=(i+1)%poly.length,b=z.poly[j],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=[-(b[1]-a[1])/len,(b[0]-a[0])/len],mid=a.map((v,k)=>(v+b[k])/2),distance=target.reduce((v,p,k)=>v+(p-mid[k])*n[k],0);for(const k of [i,j])poly[k]=z.poly[k].map((v,axis)=>v+n[axis]*distance);}
      return poly.map(p=>p.map(v=>Math.round(v*draft.scale*1e6)/1e6/draft.scale));
    }
    function snapBoundary(target,drag,e){
      areaSnap=null;if(e.shiftKey)return target;
      const z=drag.before.zones.find(z=>z.id===drag.id),i=drag.index,a=z.poly[i],b=z.poly[(i+1)%z.poly.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]),n=[-(b[1]-a[1])/length,(b[0]-a[0])/length],radius=8/Math.hypot(canvas.getScreenCTM().a,canvas.getScreenCTM().b),candidates=[];
      const onMoving=p=>drag.type==='vertex'?Math.hypot(p[0]-a[0],p[1]-a[1])<1e-6:Math.abs((p[0]-a[0])*n[0]+(p[1]-a[1])*n[1])<1e-6;
      const walls=drag.physical||=(cachedBuild(boundaryBase||drag.before).physicalRooms||[]).flatMap(r=>(r.rings||[r.poly]).map(poly=>poly.map(p=>p.map(v=>v/drag.before.scale))));
      const vertices=[...walls.flat(),...(drag.before.zones||[]).flatMap(o=>o.poly).filter(p=>!onMoving(p))];
      const add=(point,label)=>{const distance=Math.hypot(point[0]-target[0],point[1]-target[1]);if(distance<=radius)candidates.push({point,label,distance});};
      for(const p of vertices){if(drag.type==='vertex')add(p,'顶点吸附');else{const t=(p[0]-target[0])*n[0]+(p[1]-target[1])*n[1];add(target.map((v,k)=>v+t*n[k]),'顶点对齐');}}
      for(const poly of walls)for(let k=0;k<poly.length;k++){const p=poly[k],q=poly[(k+1)%poly.length],dx=q[0]-p[0],dy=q[1]-p[1],l2=dx*dx+dy*dy;if(drag.type==='edge'&&Math.abs(dx*n[0]+dy*n[1])>1e-5)continue;const t=Math.max(0,Math.min(1,((target[0]-p[0])*dx+(target[1]-p[1])*dy)/l2));add([p[0]+t*dx,p[1]+t*dy],'墙面吸附');}
      candidates.sort((a,b)=>(drag.type==='vertex'?Number(b.label==='顶点吸附')-Number(a.label==='顶点吸附'):0)||a.distance-b.distance);areaSnap=candidates[0]||null;
      if(drag.type==='vertex'&&areaSnap?.label!=='顶点吸附'){
        const aligned=alignPoint(areaSnap?.point||target,vertices.filter(p=>!onMoving(p)),radius);
        if(aligned.guides.length)areaSnap=aligned;
      }
      return areaSnap?areaSnap.point:target;
    }
    function alignPoint(target,vertices,radius){
      return FurnishZoneGeometry.alignPoint(target,vertices,radius);
    }
    function areaPrecision(){
      const base=copy(draft),z=base.zones.find(z=>z.id===selectedArea);if(!z)return;
      openDialog({title:'精确边界尺寸',body:`<label>调整对象 <select id="area-dimension-part">${z.poly.map((p,i)=>`<option value="edge:${i}">边 ${i+1} · 长 ${ (Math.hypot(p[0]-z.poly[(i+1)%z.poly.length][0],p[1]-z.poly[(i+1)%z.poly.length][1])*base.scale).toFixed(2)} mm</option><option value="vertex:${i}">顶点 ${i+1}</option>`).join('')}</select></label><div id="area-dimension-fields"></div><p>共用边界的相邻区域同步修改。正向偏移沿边的左法线；X 向右、Y 向下，坐标原点为画布左上角。</p><p id="area-dimension-error" class="trace-error" role="alert"></p>`,actions:[{label:'取消'},{label:'应用精确尺寸',cls:'primary',fn:()=>{try{const [type,index]=$('#area-dimension-part').value.split(':'),i=Number(index),a=z.poly[i],b=z.poly[(i+1)%z.poly.length],read=id=>{const el=$('#'+id);if(!el.value.trim()||!Number.isFinite(Number(el.value)))throw Error('请输入有效尺寸');return Number(el.value)/base.scale;};let target;if(type==='vertex')target=[read('area-dimension-x'),read('area-dimension-y')];else{const len=Math.hypot(b[0]-a[0],b[1]-a[1]),distance=read('area-dimension-offset');target=[(a[0]+b[0])/2-(b[1]-a[1])/len*distance,(a[1]+b[1])/2+(b[0]-a[0])/len*distance];}const next=FurnishDraft.editZoneBoundary(base,z.id,boundaryPoly(z,type,i,target));checkpoint();draft=next;render();return true;}catch(e){$('#area-dimension-error').textContent=e.message;return false;}}}]});
      const fields=()=>{const [type,index]=$('#area-dimension-part').value.split(':'),i=Number(index),p=z.poly[i],b=z.poly[(i+1)%z.poly.length],nx=p[1]-b[1],ny=b[0]-p[0],direction=(Math.abs(nx)>1e-6?(nx>0?'右':'左'):'')+(Math.abs(ny)>1e-6?(ny>0?'下':'上'):'');$('#area-dimension-fields').innerHTML=type==='edge'?`<label>法线偏移 mm（正值向${direction}）<input id="area-dimension-offset" type="number" step="0.1" value="0"></label><small>边 ${i+1} 连接顶点 ${i+1} 与 ${(i+1)%z.poly.length+1}。</small>`:`<label>X mm <input id="area-dimension-x" type="number" step="0.1" value="${p[0]*base.scale}"></label><label>Y mm <input id="area-dimension-y" type="number" step="0.1" value="${p[1]*base.scale}"></label>`;};$('#area-dimension-part').onchange=fields;fields();
    }
    function splitPrecision(id){
      const base=copy(draft),z=base.zoneSplits.find(z=>z.id===id);if(!z)return;
      openDialog({title:'精确分界位置',body:`<label>分界 ${z.axis?'Y':'X'} 坐标 mm <input id="split-dimension" type="number" step="0.1" value="${z.at*base.scale}"></label><p>坐标原点为画布左上角。两侧区域同步调整，名称与用途保持对应。</p><p id="split-dimension-error" class="trace-error" role="alert"></p>`,actions:[{label:'取消'},{label:'应用精确位置',cls:'primary',fn:()=>{try{const el=$('#split-dimension');if(!el.value.trim()||!Number.isFinite(Number(el.value)))throw Error('请输入有效坐标');const next=FurnishDraft.editZoneSplit(base,id,Number(el.value)/base.scale);checkpoint();draft=next;render();return true;}catch(e){$('#split-dimension-error').textContent=e.message;return false;}}}]});
    }
    var vertexMenu=null;
    function closeVertexMenu(){if(vertexMenu){vertexMenu.remove();vertexMenu=null;}}
    function cancelBoundaryPreview(){
      if(!boundaryBase)return;
      draft=boundaryBase;
      boundaryBase=null;
      boundaryPast=[];
      boundaryFuture=[];
      areaDrag=null;
      areaSnap=null;
      render();
    }
    function applyBoundaryPreview(){
      if(!boundaryBase)return true;
      if(JSON.stringify(draft)===JSON.stringify(boundaryBase)){cancelBoundaryPreview();return true;}
      try{
        const base=boundaryBase,next=FurnishDraft.applyZoneBoundaryChanges(base,draft,selectedArea);
        draft=base;checkpoint();draft=next;boundaryBase=null;boundaryPast=[];boundaryFuture=[];render();report('边界已应用。');return true;
      }catch(e){
        render();
        const message='边界尚未应用：'+e.message;
        if(boundaryPanel){
          const error=q('#trace-boundary-error');
          error.hidden=false;
          error.textContent=message;
          positionBoundaryMarker();
        }
        report(message,true);
        return false;
      }
    }
    function editVertexAt(e){
      const z=draft.zones?.find(z=>z.id===selectedArea);if(mode!=='zone-edit'||!z)return;
      const p=position(e),radius=6/Math.hypot(canvas.getScreenCTM().a,canvas.getScreenCTM().b),near=z.poly.findIndex(a=>Math.hypot(a[0]-p[0],a[1]-p[1])<=radius),vertex=e.target.dataset.areaVertex??(near>=0?String(near):undefined);
      try{let next;
        if(vertex!==undefined)next=FurnishDraft.deleteZoneVertex(draft,z.id,Number(vertex),{preview:true});
        else{const p=position(e),hits=z.poly.map((a,i)=>{const b=z.poly[(i+1)%z.poly.length],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));return {i,t,d:Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)};}).sort((a,b)=>a.d-b.d),hit=hits[0];if(hit.d>10/Math.hypot(canvas.getScreenCTM().a,canvas.getScreenCTM().b))return;next=FurnishDraft.insertZoneVertex(draft,z.id,hit.i,hit.t,{preview:true});}
        boundaryBase ||=copy(draft);
        boundaryPast.push(copy(draft));if(boundaryPast.length>60)boundaryPast.shift();boundaryFuture=[];draft=next;areaDrag=null;areaSnap=null;render();report(vertex!==undefined?'控制点已删除，前后两点已连接；可继续调整后应用。':'控制点已增加，可拖动新点形成折线，完成后应用。');
      }catch(err){const blocked=vertex!==undefined&&/超出原空间|跨越实际墙体|与其他功能区重叠/.test(err.message);report(blocked?'不能删除 '+(Number(vertex)+1)+' 号控制点：删除后会直连前后两点，这条边跨越墙体、其他房间或区域。请先移动相邻控制点。':'未应用：'+err.message,true);}finally{closeVertexMenu();}
    }
    canvas.addEventListener('dblclick',e=>{if(mode!=='zone-edit'||!selectedArea)return;e.preventDefault();editVertexAt(e);});
    function endWallChain(){
      anchor=cursor=wallSnap=null;
      render();
    }
    canvas.addEventListener('contextmenu',e=>{
      if(roomStep&&mode==='select'&&e.ctrlKey){e.preventDefault();return;}
      if(mode==='wall'&&!e.altKey){
        e.preventDefault();
        if(anchor)endWallChain();
        return;
      }
      if(mode!=='zone-edit'||!selectedArea)return;
      const vertex=e.target.dataset.areaVertex,edge=e.target.dataset.areaEdge;
      if(vertex===undefined&&edge===undefined&&e.target.dataset.area!==selectedArea)return;
      e.preventDefault();closeVertexMenu();vertexMenu=document.createElement('div');vertexMenu.className='trace-vertex-menu';vertexMenu.setAttribute('role','menu');
      vertexMenu.style.left=Math.max(8,Math.min(e.clientX,window.innerWidth-180))+'px';vertexMenu.style.top=Math.max(8,Math.min(e.clientY,window.innerHeight-60))+'px';
      const button=document.createElement('button');button.className='btn';button.setAttribute('role','menuitem');button.textContent=vertex!==undefined?'删除控制点':'增加控制点';button.onclick=()=>editVertexAt(e);vertexMenu.append(button);work.append(vertexMenu);button.focus();
    });
    function splitBoundarySnap(p){
      const r=cachedBuild(draft).rooms.find(r=>r.id===splitTarget);if(!r)return null;
      const z=draft.zones?.find(z=>z.id===splitTarget),outer=(r.rings||[r.poly]).find(poly=>FurnishZoneGeometry.signed(poly)>0),points=z?.poly||outer.map(p=>p.map(v=>v/draft.scale));
      const radius=12/Math.hypot(canvas.getScreenCTM().a,canvas.getScreenCTM().b),vertex=points.map((point,i)=>({point:[...point],i,d:Math.hypot(point[0]-p[0],point[1]-p[1])})).sort((a,b)=>a.d-b.d)[0];
      if(vertex.d<=radius)return {...vertex,label:'已吸附 '+(vertex.i+1)+' 号控制点',boundary:true};
      const edge=points.map((a,i)=>{const b=points[(i+1)%points.length],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy))),point=[a[0]+dx*t,a[1]+dy*t];return {point,d:Math.hypot(point[0]-p[0],point[1]-p[1])};}).sort((a,b)=>a.d-b.d)[0];
      return {...edge,label:'已吸附边界',boundary:edge.d<=radius};
    }
    function splitPathSnap(p,e={}){
      if(!splitOrthogonal||!areaPoints.length){const hit=splitBoundarySnap(p);if(!hit||hit.boundary||e.shiftKey)return hit;const vertices=[...(draft.zones||[]).flatMap(z=>z.poly),...areaPoints],aligned=alignPoint(p,vertices,8/Math.hypot(canvas.getScreenCTM().a,canvas.getScreenCTM().b));return aligned.guides.length?{...aligned,boundary:false}:hit;}
      const last=areaPoints.at(-1),axis=Math.abs(p[0]-last[0])>=Math.abs(p[1]-last[1])?0:1,point=[...p];point[1-axis]=last[1-axis];
      const r=cachedBuild(draft).rooms.find(r=>r.id===splitTarget),z=draft.zones?.find(z=>z.id===splitTarget),outer=(r.rings||[r.poly]).find(poly=>FurnishZoneGeometry.signed(poly)>0),points=z?.poly||outer.map(p=>p.map(v=>v/draft.scale)),fixed=1-axis,candidates=[];
      for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],delta=b[fixed]-a[fixed];if(Math.abs(delta)<1e-9){if(Math.abs(a[fixed]-point[fixed])<1e-6){const q=[...point];q[axis]=Math.max(Math.min(a[axis],b[axis]),Math.min(Math.max(a[axis],b[axis]),point[axis]));candidates.push(q);}continue;}const t=(point[fixed]-a[fixed])/delta;if(t>=0&&t<=1){const q=[...point];q[axis]=a[axis]+t*(b[axis]-a[axis]);candidates.push(q);}}
      const nearest=candidates.sort((a,b)=>Math.hypot(a[0]-point[0],a[1]-point[1])-Math.hypot(b[0]-point[0],b[1]-point[1]))[0],radius=12/Math.hypot(canvas.getScreenCTM().a,canvas.getScreenCTM().b);
      if(nearest&&Math.hypot(nearest[0]-point[0],nearest[1]-point[1])<=radius)return {point:nearest,boundary:true,label:'直角切割 · 已吸附边界'};
      return {point,boundary:false,label:'直角切割'};
    }
    function orthogonalDrag(i,next){
      const points=copy(pathDrag.before);points[i]=[...next];
      for(const axis of [0,1]){const queue=[i],seen=new Set(queue);while(queue.length){const k=queue.shift();for(const n of [k-1,k+1])if(n>=0&&n<points.length&&!seen.has(n)&&Math.abs(pathDrag.before[k][axis]-pathDrag.before[n][axis])<1e-6){seen.add(n);points[n][axis]=next[axis];queue.push(n);}}}
      const ends=pathDrag.ended?[0,points.length-1]:[0];
      for(let pass=0;pass<4;pass++)for(const k of ends){const hit=splitBoundarySnap(points[k]);if(!hit.boundary)return null;for(const axis of [0,1]){const value=hit.point[axis],queue=[k],seen=new Set(queue);while(queue.length){const n=queue.shift();points[n][axis]=value;for(const m of [n-1,n+1])if(m>=0&&m<points.length&&!seen.has(m)&&Math.abs(pathDrag.before[n][axis]-pathDrag.before[m][axis])<1e-6){seen.add(m);queue.push(m);}}}}
      for(const k of ends){const hit=splitBoundarySnap(points[k]);if(!hit.boundary||Math.hypot(hit.point[0]-points[k][0],hit.point[1]-points[k][1])>1e-6)return null;}
      if(points.some((p,k)=>points.some((q,n)=>n!==k&&Math.hypot(q[0]-p[0],q[1]-p[1])*draft.scale<.01)))return null;
      return points;
    }
    function openMarkedOpening(id){
      const opening=draft.openings.find(o=>o.id===id&&o.review);
      if(!opening||loading)return;
      focusPendingOpening(opening);
      if(selectedOpening===id){
        const field=q('#op-reference');
        (field?.disabled?q('#op-confirm-existing')||q('#op-cancel'):field)?.focus({preventScroll:true});
      }
    }
    const reviewMarkerSelector='[data-opening-review],[data-beam-review]';
    function openReviewMarker(marker){
      if(loading)return;
      if(marker.dataset.beamReview){
        beamProperties(marker.dataset.beamReview);
        q('#trace-beam-bottom')?.focus({preventScroll:true});
      }else openMarkedOpening(marker.dataset.openingReview);
    }
    canvas.addEventListener('click',e=>{
      const marker=e.target.closest(reviewMarkerSelector);
      if(marker&&!e.altKey)openReviewMarker(marker);
    });
    canvas.addEventListener('pointerdown',e=>{
      if(e.button===0&&!e.altKey&&e.target.closest(reviewMarkerSelector))return;
      closeVertexMenu();if(loading)return;if(pendingOpening){pendingOpening=null;render();} if(e.button===1||e.altKey){e.preventDefault();pan={p:FurnishDrawing.rotate(position(e),rotation),box:[...box]};canvas.setPointerCapture(e.pointerId);return;}
      // macOS can report Ctrl-click as the secondary button.
      const roomSelection=roomStep&&mode==='select';
      if((e.button!==0&&!(roomSelection&&e.button===2&&e.ctrlKey))||reviewOpening||focusRoom)return;
      e.preventDefault();canvas.focus();
      if(roomSelection){
        const id=e.target.closest('[data-zone-room]')?.dataset.zoneRoom||null;
        chooseMergeRegion(id,e);
        return;
      }
      const beamId=e.target.closest('[data-beam]')?.dataset.beam;
      if(mode==='select'&&heightStep){
        if(beamId){beamProperties(beamId);return;}
        selectedBeam=null;render();return;
      }
      if(beamId||e.target.closest('[data-service]'))return;
      if(mode==='zone-edit'){
        const vertex=e.target.dataset.areaVertex,edge=e.target.dataset.areaEdge,split=e.target.dataset.zoneSplit;
        if(vertexAction){const z=draft.zones?.find(z=>z.id===selectedArea);if(!z)return;try{let next;
          if(vertexAction==='delete'){if(vertex===undefined)return report('请点击橙色顶点。');next=FurnishDraft.deleteZoneVertex(draft,z.id,Number(vertex));}
          else{if(vertex!==undefined)return report('请点击边的内部，不能重复增加现有顶点。');const p=position(e),edges=z.poly.map((a,i)=>{const b=z.poly[(i+1)%z.poly.length],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));return {i,t,d:Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)};}).sort((a,b)=>a.d-b.d),hit=edges[0],radius=10/Math.hypot(canvas.getScreenCTM().a,canvas.getScreenCTM().b);if(hit.d>radius)return report('请点击选中区域的橙色边。');next=FurnishDraft.insertZoneVertex(draft,z.id,hit.i,hit.t);}
          checkpoint();draft=next;vertexAction=null;areaSnap=null;render();report('顶点修改已应用；共用边界、名称和用途保持对应。');
        }catch(err){report('未应用：'+err.message,true);}return;}
        if(split&&boundaryBase)return;
        if(vertex!==undefined||edge!==undefined||split){const z=split?draft.zoneSplits.find(z=>z.id===split):draft.zones.find(z=>z.id===selectedArea);if(!z)return;
          areaDrag={id:z.id,type:split?'split':vertex!==undefined?'vertex':'edge',index:Number(vertex??edge),before:copy(draft),start:position(e)};canvas.setPointerCapture(e.pointerId);return;}
        if(boundaryBase)return;
        const roomId=e.target.dataset.zoneRoom;if(roomId){selectRegionBoundary(roomId);return;}const nextArea=e.target.dataset.area||null;if(nextArea!==selectedArea){selectedArea=nextArea;regionFocus=nextArea||regionFocus;render();}return;
      }
      const openingId=e.target.dataset.o;
      if(changesStep&&mode==='erase'){
        if(phase!=='design')return;
        const point=position(e);
        const handle=e.target.dataset.demolitionPoint;
        if(demolition&&handle!==undefined){
          const index=Number(handle),value=demolition.range?.[index]??demolition.first;
          const initial=demolitionPoint(value)[demolition.axis]*draft.scale;
          demolitionDrag={before:{...demolition},index,initial,start:point[demolition.axis]};
          canvas.setPointerCapture(e.pointerId);
          return;
        }
        if(demolition?.choosing){pickDemolitionPoint(point,e.shiftKey);return;}
        const wallId=draft.openings.find(o=>o.id===openingId)?.wall||e.target.closest('[data-w]')?.dataset.w;
        const wall=draft.walls.find(w=>w.id===wallId);
        demolition=wallSnap=null;
        if(wall)startDemolition(wall,point);
        else render();
        return;
      }
      if(openingStep&&mode==='select'&&!openingId){selectedOpening=null;render();return;}
      if(changesStep&&phase==='design'&&mode==='select'&&e.target.dataset.end&&selectedWall){
        const wall=draft.walls.find(w=>w.id===selectedWall),end=e.target.dataset.end;
        if(wall?.kind!=='n')return;
        wallDrag={id:wall.id,end,start:position(e),before:copy(draft)};
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      if(mode==='select'&&!openingId){
        const wall=draft.walls.find(w=>w.id===e.target.closest('[data-w]')?.dataset.w);
        if(wall||e.target.dataset.end&&selectedWall){
          regionFocus=null;selectedOpening=null;
          if(wall){
            selectedWalls=e.shiftKey?[...new Set([...selectedWalls,wall.id])]:[wall.id];
            wallProperties(wall);
            if(!e.shiftKey&&(changesStep?phase==='design'&&wall.kind==='n':!(phase==='design'&&['b','e'].includes(wall.kind)))){wallDrag={id:wall.id,type:'move',start:position(e),before:copy(draft),client:[e.clientX,e.clientY]};canvas.setPointerCapture(e.pointerId);}
            return;
          }
        }else{
          selectedOpening=selectedWall=null;selectedWalls=[];
          regionFocus=changesStep?null:e.target.closest('[data-zone-room]')?.dataset.zoneRoom||null;
          render();return;
        }
      }
      if(mode==='opening'||mode==='select'&&openingId){
        const o=draft.openings.find(v=>v.id===openingId);
        if(!o){selectedOpening=null;render();return;}
        selectedOpening=openingId;selectedWall=null;selectedWalls=[];regionFocus=null;openingProperties();
        const w=draft.walls.find(v=>v.id===o.wall);
        if(changesStep&&(mode!=='opening'||phase!=='design'))return;
        if(phase==='design'&&w.kind!=='n'){if(!openingStep&&!changesStep)locked();return;}
        if(e.target.dataset.bay)return;
        const depthSide=Number(e.target.dataset.bayDepth)||0;
        openingDrag={id:o.id,before:copy(draft),start:position(e),end:Number(e.target.dataset.openingEnd)||0,depthSide};
        if(depthSide)openingDrag.targets=FurnishDraft.bayDepthSnapTargets(draft,cachedBuild(draft),o.id);
        canvas.setPointerCapture(e.pointerId);return;
      }
      const end=e.target.dataset.end;if(end&&selectedWall&&!changesStep){const w=draft.walls.find(w=>w.id===selectedWall);if(phase==='design'&&['b','e'].includes(w.kind))return locked();wallDrag={end,id:w.id,before:copy(draft)};canvas.setPointerCapture(e.pointerId);return;}
      if(changesStep&&mode==='wall'&&phase!=='design')return;
      if(!draft.image&&draft.source!=='dxf'&&!changesStep)return report(text('请先导入 DXF 或图片。','Import DXF or an image first.'),true);
      const p=position(e);
      if(p[0]<0||p[1]<0||p[0]>draft.width||p[1]>draft.height)return;
      if(mode==='zone-split-path'){
        if(e.target.dataset.pathPoint!==undefined){pathDrag={index:Number(e.target.dataset.pathPoint),before:copy(areaPoints),ended:pathEndOnBoundary};canvas.setPointerCapture(e.pointerId);return;}
        try{const plan=cachedBuild(draft);if(!splitTarget){const r=plan.rooms.find(r=>r.counted!==false&&inPoly(p[0]*draft.scale,p[1]*draft.scale,r.poly));if(!r)throw Error('请先选择要拆分的区域');splitTarget=r.id;render();return;}
          const hit=splitPathSnap(p,e),boundary=hit.boundary;areaSnap=boundary||hit.guides?.length?hit:null;
          if(!areaPoints.length&&!boundary)throw Error('请在蓝色外边界点击折线起点');if(pathEndOnBoundary)return report('起点和终点已选定，请点击“完成折线拆分”。');if(areaPoints.length>=100)throw Error('折线最多 100 个点');const point=hit.point&&(boundary||splitOrthogonal||hit.guides?.length)?hit.point:p;if(areaPoints.some(q=>Math.hypot(q[0]-point[0],q[1]-point[1])*draft.scale<.01))throw Error('请选另一个点，不能重复使用同一控制点');areaPoints.push([...point]);pathEndOnBoundary=boundary&&areaPoints.length>1;cursor=null;render();
        }catch(err){report('未应用：'+err.message,true);}return;
      }
      if(mode==='zone-rect'){
        try{rectDrag={start:p,parent:areaParentAt(p)};cursor=p;canvas.setPointerCapture(e.pointerId);render();}catch(e){report(e.message,true);}return;
      }
      if(mode==='zone-poly'){
        try{if(!areaPoints.length)areaParent=areaParentAt(p);
          if(areaPoints.length>=3&&Math.hypot(p[0]-areaPoints[0][0],p[1]-areaPoints[0][1])<box[2]/120){completePolygon();return;}
          if(!areaPoints.length||Math.hypot(p[0]-areaPoints.at(-1)[0],p[1]-areaPoints.at(-1)[1])>box[2]/1000){if(areaPoints.length>=100)throw Error('多边形最多 100 个顶点');areaPoints.push(p);}cursor=p;render();
        }catch(e){report(e.message,true);}return;
      }
      if(mode==='zone'){
        if(!draft.scale)return report('请先完成户型与比例。',true);
        if(!anchor){try{const room=cachedBuild({...draft,zones:[]}).rooms.find(r=>r.counted!==false&&inPoly(p[0]*draft.scale,p[1]*draft.scale,r.poly));if(!room)return report('请在要划分的房间或功能区内部点击。',true);zoneParent=room.id;anchor=p;cursor=p;render();}catch(e){report(e.message,true);}return;}
        if(Math.hypot(p[0]-anchor[0],p[1]-anchor[1])*draft.scale<100)return report('两点至少相距 100 mm。',true);
        const axis=Math.abs(p[0]-anchor[0])>=Math.abs(p[1]-anchor[1])?1:0,definition={id:'zone_'+uid(),parent:zoneParent,axis,at:Math.round(anchor[axis]*1e6)/1e6,parts:[{name:'客厅',use:'living'},{name:'餐厅',use:'dining'}]};
        anchor=null;cursor=null;
        try{const next=FurnishDraft.splitZone(draft,definition),rooms=cachedBuild(next).rooms.filter(r=>r.splitId===definition.id);zoneDialog(definition,rooms);}catch(e){render();report(e.message,true);}return;
      }
      if(mode==='calibrate'){
        if(hasBearing())return locked();
        if(draft.source==='dxf')return report(text('DXF 已按导入单位校准，无需图片校准。','DXF is calibrated using drawing units.'),true);
        if(!anchor){anchor=p;cursor=p;render();return;}
        const distance=Math.hypot(p[0]-anchor[0],p[1]-anchor[1]);if(distance<5)return report(text('请选相距更远的两点。','Choose points further apart.'),true);
        const a=[...anchor];anchor=null;
        openDialog({title:text('校准实际尺寸','Calibrate actual length'),body:`<p>${text('输入两点之间的实际长度，单位 mm。建议选择较长的已知尺寸。重新校准会更新所有墙体位置与房间面积。','Enter the actual distance in mm. Use a long known dimension. Recalibrating updates wall positions and room areas.')}</p><input id="trace-mm" type="number" min="100" max="100000" value="4000"><div id="trace-cal-error" class="trace-error" role="alert"></div>`,actions:[{label:text('取消','Cancel')},{label:text('应用比例','Apply scale'),cls:'primary',fn:()=>{const mm=Number($('#trace-mm').value),scale=mm/distance;if(!Number.isFinite(mm)||mm<100||mm>100000||Math.max(draft.width,draft.height)*scale>100000){$('#trace-cal-error').textContent=text('尺寸无效，图纸范围不能超过 100 米。','Invalid length; the image extent cannot exceed 100 m.');return false;}checkpoint();draft.scale=scale;draft.calibration={a,b:p,mm};setMode('wall');}}]});
        return;
      }
      if(!draft.scale)return report(text('请先校准比例。','Calibrate first.'),true);
      if(mode==='wall'){
        const v=snapped(p,e);if(!anchor){chainGroup='trace_chain_'+uid();anchor=v;cursor=v;render();return;}
        const length=Math.hypot(v[0]-anchor[0],v[1]-anchor[1])*draft.scale,thickness=Number(q('#trace-thickness').value);
        if(length<FurnishDraft.minWallLength-1e-6)return report(text('墙段至少 50 mm。','Walls must be at least 50 mm.'),true);
        if(!Number.isFinite(thickness)||thickness<60||thickness>600||draft.walls.length>=100)return report(text('墙厚须为 60–600 mm，最多 100 段墙。','Thickness: 60–600 mm; maximum 100 walls.'),true);
        if(phase==='design'&&newWallKind()!=='n')return report(text('装修阶段只允许新建非承重墙。','Only new partitions are allowed during design.'),true);
        try{let next=copy(draft);next.walls.push({id:'w_'+uid(),a:[...anchor],b:v,thickness,kind:newWallKind(),group:chainGroup});if(next.zones?.length)next=FurnishDraft.fitZonesToWalls(next);checkpoint();draft=next;anchor=v;cursor=v;render();}catch(error){report(error.message,true);}return;
      }
      const hit=nearest(p);if(!hit||hit.d>Math.max(box[2]/60,hit.w.thickness/draft.scale))return report(text('请点击靠近墙中心的位置。','Click near a wall centerline.'),true);
      if(mode==='properties'){
        const w=draft.walls.find(w=>w.id===e.target.closest('[data-w]')?.dataset.w)||hit.w;
        selectedWalls=e.shiftKey?[...new Set([...selectedWalls,w.id])]:[w.id];wallProperties(w);
        if(!e.shiftKey&&!changesStep&&!(phase==='design'&&['b','e'].includes(w.kind))){wallDrag={id:w.id,type:'move',start:p,before:copy(draft),client:[e.clientX,e.clientY]};canvas.setPointerCapture(e.pointerId);}return;
      }
      if(phase==='design'&&['b','e'].includes(hit.w.kind))return locked();
      if(mode==='erase'){
        const o=draft.openings.find(o=>o.id===openingId)||draft.openings.find(o=>o.wall===hit.w.id&&Math.abs(o.t-hit.t)*Math.hypot(hit.w.b[0]-hit.w.a[0],hit.w.b[1]-hit.w.a[1])*draft.scale<=o.length/2);
        if(openingStep&&!o)return;
        try{const next=o?{...draft,openings:draft.openings.filter(v=>v.id!==o.id)}:removeWall(draft,hit.w.id);checkpoint();draft=next;render();}catch(error){report(error.message,true);}return;
      }
      const length=Number(q('#trace-length').value),len=Math.hypot(hit.w.b[0]-hit.w.a[0],hit.w.b[1]-hit.w.a[1])*draft.scale,half=length/2;
      if(!Number.isFinite(length)||length<300||length>6000||hit.t*len-half<hit.w.thickness/2||(1-hit.t)*len-half<hit.w.thickness/2)return report(text('门窗宽度无效，或太靠近墙角。','Invalid opening width or too close to a wall corner.'),true);
      if(draft.openings.some(o=>o.wall===hit.w.id&&Math.abs(o.t-hit.t)*len<(o.length+length)/2))return report(text('门窗不能互相重叠。','Openings cannot overlap.'),true);
      const r=FurnishDraft.wallRect(hit.w,draft.scale,draft.walls),axis=hit.w.a[1]===hit.w.b[1]?0:1;
      const center=(hit.w.a[axis]+(hit.w.b[axis]-hit.w.a[axis])*hit.t)*draft.scale,rect=r.slice(0,4);rect[axis]=center-half;rect[axis+2]=center+half;
      if(draft.walls.some(w=>{if(w.id===hit.w.id)return false;const b=FurnishDraft.wallRect(w,draft.scale,draft.walls);return Math.min(b[2],rect[2])-Math.max(b[0],rect[0])>0&&Math.min(b[3],rect[3])-Math.max(b[1],rect[1])>0;}))return report(text('门窗不能跨越隔墙交接处，请换一个位置。','Openings cannot cross a wall junction. Choose another position.'),true);
      const entry=mode==='door'&&q('#trace-entry').checked;if(entry&&draft.openings.some(o=>o.entry))return report(text('已有入户门，请先删除或取消勾选。','An entry door already exists.'),true);
      const opening={id:'o_'+uid(),wall:hit.w.id,t:hit.t,length,kind:mode==='bay'?'window':mode,side:Number(q('#trace-side').value),entry,...(mode==='door'?{doorType:q('#trace-door-type').value}:{})};if(mode==='window'){opening.sill=Number(q('#trace-window-sill').value);const height=Number(q('#trace-window-height').value);opening.head=opening.sill+height;if(!Number.isFinite(height)||height<100||opening.sill<0||opening.head>2800)return report('窗台高须非负，窗高至少100 mm，窗顶不得超过2800 mm',true);}if(mode==='bay'){opening.bay={type:q('#trace-window-type').value,depth:Number(q('#trace-bay-depth').value),height:Number(q('#trace-bay-height').value),head:Number(q('#trace-bay-head').value)};try{const test=copy(draft);test.openings.push(opening);cachedBuild(test);}catch(e){return report(e.message,true);}}checkpoint();draft.openings.push(opening);render();
    });
    function openingsOnWall(input,id){
      return input.openings.filter(o=>o.wall===id||FurnishDraft.openingWallIds(input,o).includes(id));
    }
    function removeWall(input,id){
      const next=copy(input),removed=new Set(openingsOnWall(input,id).map(o=>o.id));
      next.walls=next.walls.filter(w=>w.id!==id);
      next.openings=next.openings.filter(o=>!removed.has(o.id));
      return next.zones?.length?FurnishDraft.fitZonesToWalls(next):next;
    }
    function demolitionPoint(value){
      const point=[...demolition.wall.a];
      const {axis,rect,wall}=demolition,s=draft.scale;
      const min=Math.min(wall.a[axis],wall.b[axis])*s,max=Math.max(wall.a[axis],wall.b[axis])*s;
      point[axis]=(value===min?rect[axis]:value===max?rect[axis+2]:value)/s;
      return point;
    }
    function demolitionValue(along,shift){
      const {value,kind}=FurnishDraft.snapWallCut(draft,demolition.wall,along,shift?0:wallSnapRadius()*draft.scale);
      wallSnap=kind?{kind,point:demolitionPoint(value)}:null;
      return value;
    }
    function updateDemolitionRange(range){
      try{
        demolition.preview=FurnishDraft.wallRemovalRange(draft,demolition.wall.id,range);
        demolition.range=range;
        demolition.choosing=false;
        demolition.error='';
      }catch(error){wallSnap=null;demolition.error=error.message;}
    }
    function pickDemolitionPoint(point,shift){
      const {axis,rect}=demolition,s=draft.scale,normal=1-axis;
      const tolerance=wallSnapRadius()*s*2/3;
      const along=point[axis]*s,across=point[normal]*s;
      if(along<rect[axis]-tolerance||along>rect[axis+2]+tolerance||
        across<rect[normal]-tolerance||across>rect[normal+2]+tolerance){
        wallSnap=null;
        demolition.error=text('请在同一墙段上取点。','Pick a point on the same wall.');
        render();
        return;
      }
      const value=demolitionValue(along,shift);
      if(demolition.first===undefined){
        demolition.first=value;
        demolition.error='';
      }else updateDemolitionRange([demolition.first,value]);
      demolition.point=demolitionPoint(value);
      render();
    }
    function dragDemolitionPoint(e){
      const {index,initial,start}=demolitionDrag;
      const delta=position(e)[demolition.axis]-start;
      if(!demolitionDrag.moved&&Math.abs(delta)<wallSnapRadius()/6)return;
      demolitionDrag.moved=true;
      const value=demolitionValue(initial+delta*draft.scale,e.shiftKey);
      if(demolition.range){
        const range=[...demolition.range];
        range[index]=value;
        updateDemolitionRange(range);
      }else{
        demolition.first=value;
        demolition.error='';
      }
      render();
    }
    function positionDemolition(){
      if(!demolition||demolitionDrag||demolitionPanel.hidden)return;
      const matrix=drawing.getScreenCTM();
      if(!matrix)return;
      if(demolitionPanel.parentElement!==work)canvas.after(demolitionPanel);
      const bounds=work.getBoundingClientRect();
      const localRect=element=>{
        const r=element.getBoundingClientRect();
        return [r.left-bounds.left,r.top-bounds.top,r.right-bounds.left,r.bottom-bounds.top];
      };
      const walls=[...drawing.querySelectorAll('rect[data-w]')];
      const selected=walls.find(el=>el.dataset.w===demolition.wall.id);
      if(!selected)return;
      const wall=localRect(selected);
      const obstacles=[...walls.filter(el=>el!==selected),...drawing.querySelectorAll('[data-beam]')].map(localRect);
      const point=new DOMPoint(...demolition.point).matrixTransform(matrix);
      const anchor=[point.x-bounds.left,point.y-bounds.top];
      const size=[demolitionPanel.offsetWidth,demolitionPanel.offsetHeight];
      const limits=[canvas.clientWidth-8,canvas.clientHeight-88];
      const margin=8,gap=12;
      const clamp=(value,axis)=>Math.max(margin,Math.min(limits[axis]-size[axis],value));
      const overlap=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))
        *Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
      let best;
      for(const axis of [0,1])for(const edge of [0,2]){
        const cross=1-axis,origin=[0,0];
        origin[axis]=clamp(edge?wall[axis+2]+gap:wall[axis]-size[axis]-gap,axis);
        const near=obstacles.filter(r=>r[axis]<origin[axis]+size[axis]&&r[axis+2]>origin[axis]);
        // Slide along this side to clear neighboring walls while staying close to the picked point.
        const offsets=[anchor[cross]-size[cross]/2,...near.flatMap(r=>[r[cross]-size[cross]-gap,r[cross+2]+gap])];
        for(const offset of offsets){
          origin[cross]=clamp(offset,cross);
          const box=[...origin,origin[0]+size[0],origin[1]+size[1]];
          if(box[2]>limits[0]||box[3]>limits[1]||overlap(box,wall)>0)continue;
          const covered=near.reduce((sum,r)=>sum+overlap(box,r),0);
          const distance=Math.hypot(...origin.map((v,i)=>v+size[i]/2-anchor[i]));
          if(!best||covered<best.covered||covered===best.covered&&distance<best.distance)best={box,covered,distance};
        }
      }
      if(!best){
        // At extreme zoom the wall may leave no usable room for a floating card.
        q('.trace-bottom').before(demolitionPanel);
        return;
      }
      demolitionPanel.style.left=best.box[0]+'px';
      demolitionPanel.style.top=best.box[1]+'px';
    }
    function renderDemolition(){
      if(!demolitionPanel)return;
      demolitionPanel.hidden=!demolition;
      if(!demolition)return;
      const {preview,range,first,error}=demolition;
      const impact=q('#trace-demolition-impact');
      impact.classList.toggle('trace-error',!!error);
      if(error)impact.textContent=error;
      else if(preview){
        const length=Math.round(preview.removed[preview.axis+2]-preview.removed[preview.axis]);
        const count=preview.affected.length;
        const scope=range?text('局部拆除','Partial removal'):text('整段拆除','Whole segment');
        impact.textContent=scope+' · '+length+' mm'+(count?text(` · 移除 ${count} 处洞口`,` · ${count} openings removed`):'');
      }else impact.textContent=first===undefined?text('在同一墙段上选取起点和终点。','Pick the start and end on the same wall.')
        :text('在同一墙段上选取终点。','Pick the end on the same wall.');
      q('#trace-demolition-partial').textContent=range||demolition.choosing?text('重选范围','Pick again'):text('局部拆除','Remove part');
      q('#trace-demolition-apply').disabled=!preview||!!error;
      positionDemolition();
    }
    function startDemolition(wall,point,quick=false){
      if(['b','e'].includes(wall.kind)){render();locked();return;}
      try{
        const preview=FurnishDraft.wallRemovalRange(draft,wall.id);
        demolition={wall,axis:preview.axis,rect:preview.rect,point,preview};
        if(quick&&!baseline.walls.some(w=>w.id===wall.id)&&!preview.affected.length)applyDemolition();
        else {
          if(quick){mode='erase';selectedWall=null;selectedWalls=[];}
          render();
        }
      }catch(error){render();report(error.message,true);}
    }
    function applyDemolition(){
      if(phase!=='design'||!demolition?.preview||demolition.error)return;
      try{
        const next=FurnishDraft.demolishWall(draft,demolition.wall.id,demolition.range,'w_'+uid());
        FurnishProject.assertStructure(baseline,next);
        checkpoint();draft=next;
        selectedWall=null;selectedWalls=[];
        cancelDemolition();
      }catch(error){demolition.error=error.message;render();}
    }
    function cancelDemolition(){
      demolition=demolitionDrag=wallSnap=null;
      render();
      canvas.focus();
    }
    const demolitionResize=demolitionPanel&&window.ResizeObserver?new ResizeObserver(positionDemolition):null;
    demolitionResize?.observe(canvas);
    if(demolitionPanel){
      q('#trace-demolition-partial').onclick=()=>{
        if(!demolition)return;
        wallSnap=null;
        Object.assign(demolition,{choosing:true,first:undefined,range:undefined,preview:null,error:''});
        render();
        canvas.focus();
      };
      q('#trace-demolition-cancel').onclick=cancelDemolition;
      q('#trace-demolition-apply').onclick=applyDemolition;
    }
    function moveBayDepth(e,o,wall){
      const {before,start,depthSide,targets}=openingDrag;
      const normal=wall.a[1]===wall.b[1]?1:0;
      const delta=(position(e)[normal]-start[normal])*before.scale*depthSide;
      if(!openingDrag.moved&&Math.abs(delta)<.5)return;
      openingDrag.moved=true;
      const raw=o.bay.depth+delta,radius=wallSnapRadius()*before.scale;
      const depth=Math.abs(delta)<.5?o.bay.depth:Math.max(bayDepthRange.min,Math.min(bayDepthRange.max,Math.round(raw)));
      const edit=value=>FurnishDraft.editOpening(before,o.id,{bay:{...o.bay,depth:value}});
      let next,snap;
      const candidates=(e.shiftKey?[]:targets.filter(t=>Math.abs(t.depth-raw)<=radius))
        .sort((a,b)=>Math.abs(a.depth-raw)-Math.abs(b.depth-raw)||a.gap-b.gap);
      for(const target of candidates){
        try{
          const candidate=edit(target.depth);
          const platform=cachedBuild(candidate).rooms.find(r=>r.bayId===o.id);
          if(Math.abs(FurnishDraft.bayDepthEdge(candidate,platform,wall).at-target.at)>1e-6)continue;
          next=candidate;snap=target;break;
        }catch(error){/* Try the next boundary when this one is obstructed. */}
      }
      try{
        if(!next&&depth===draft.openings.find(v=>v.id===o.id).bay.depth&&!openingDrag.snap&&!openingDrag.error)return;
        draft=next||edit(depth);
        openingDrag.snap=snap;
        openingDrag.error=null;
        render();
        const applied=Math.round((snap?.depth??depth)*100)/100;
        q('#op-depth').value=String(applied);
        const hint=snap&&{
          face:text('已对齐墙面','Snapped to wall face'),
          center:text('已对齐墙中心线','Snapped to wall centerline'),
          bay:text('已对齐飘窗前沿','Snapped to bay edge')
        }[snap.kind];
        report(hint||text(`飘窗进深 ${applied} mm`,`Bay depth ${applied} mm`));
      }catch(err){
        openingDrag.snap=null;
        openingDrag.error=openingError(err);
        render();
        report('未应用：'+openingDrag.error,true);
      }
    }

    function movePointer(e){
      if(demolitionDrag){dragDemolitionPoint(e);return;}
      if(pathDrag){const i=pathDrag.index,p=position(e),hit=splitBoundarySnap(p),endpoint=i===0||pathDrag.ended&&i===areaPoints.length-1;if(endpoint&&!hit.boundary)return;const next=hit.boundary?hit.point:p;if(areaPoints.some((q,k)=>k!==i&&Math.hypot(q[0]-next[0],q[1]-next[1])*draft.scale<.01))return;if(splitOrthogonal){const points=orthogonalDrag(i,next);if(!points)return;areaPoints=points;}else areaPoints[i]=[...next];areaSnap=hit.boundary?hit:null;cursor=null;render();return;}
      if(mode==='zone-split-path'&&pathEndOnBoundary){if(cursor){cursor=null;render();}return;}
      if(mode==='zone-split-path'&&splitTarget&&!pathEndOnBoundary){const p=position(e),hit=splitPathSnap(p,e);areaSnap=hit.boundary||hit.guides?.length?hit:null;cursor=areaPoints.length?(splitOrthogonal||hit.boundary||hit.guides?.length?hit.point:p):null;render();return;}

      if(areaDrag){areaDrag.shift=e.shiftKey;const before=areaDrag.before,p=position(e),delta=p.map((v,i)=>v-areaDrag.start[i]);if(!areaDrag.moved&&Math.hypot(...delta)*Math.hypot(canvas.getScreenCTM().a,canvas.getScreenCTM().b)<3)return;areaDrag.moved=true;try{
        if(areaDrag.type==='split'){const z=before.zoneSplits.find(z=>z.id===areaDrag.id);let at=z.at+delta[z.axis];if(!e.shiftKey){const radius=8/Math.hypot(canvas.getScreenCTM().a,canvas.getScreenCTM().b),points=(cachedBuild(before).physicalRooms||[]).flatMap(r=>r.poly.map(p=>p[z.axis]/before.scale)).concat((before.zones||[]).flatMap(o=>o.poly.map(p=>p[z.axis]))),near=points.filter(v=>Math.abs(v-at)<radius&&Math.abs(v-z.at)>1e-6).sort((a,b)=>Math.abs(a-at)-Math.abs(b-at))[0];if(near!==undefined)at=near;}draft=FurnishDraft.editZoneSplit(before,z.id,at);}
        else{const z=before.zones.find(z=>z.id===areaDrag.id),i=areaDrag.index,a=z.poly[i],b=z.poly[(i+1)%z.poly.length],origin=areaDrag.type==='vertex'?a:a.map((v,k)=>(v+b[k])/2),target=snapBoundary(origin.map((v,k)=>v+delta[k]),areaDrag,e);
          draft=FurnishDraft.editZoneBoundary(before,z.id,boundaryPoly(z,areaDrag.type,i,target),{preview:true});
          boundaryBase ||=copy(before);
        }areaDrag.error=null;render();
      }catch(err){areaDrag.error=err.message;areaSnap=null;render();report('未应用，显示最后有效边界：'+err.message,true);}return;}
      if(rectDrag){cursor=position(e);render();return;}if(areaPoints.length){cursor=position(e);render();return;}
      if(openingDrag){
        const {before,id,start,end,depthSide}=openingDrag;
        const o=before.openings.find(v=>v.id===id),w=before.walls.find(v=>v.id===o.wall);
        if(depthSide)return moveBayDepth(e,o,w);
        const axis=w.a[1]===w.b[1]?0:1;
        const delta=(position(e)[axis]-start[axis])*before.scale;
        const span=(w.b[axis]-w.a[axis])*before.scale;
        const values=end?{length:Math.round(o.length+delta*end),t:o.t+delta/2/span}:{t:o.t+delta/span};
        try{
          draft=changesStep?FurnishDraft.moveOpening(before,id,values.t):FurnishDraft.editOpening(before,id,values);
          openingDrag.error=null;render();
          report(changesStep?text('沿墙移动洞口','Moving opening along its wall'):'门窗拖动中 · 宽 '+Math.round(draft.openings.find(v=>v.id===id).length)+' mm');
        }catch(err){openingDrag.error=openingError(err);report('未应用：'+openingDrag.error,true);}return;
    }if(wallDrag){
      const next=copy(wallDrag.before),w=next.walls.find(w=>w.id===wallDrag.id);wallSnap=null;
      if(wallDrag.type==='move'){
        if(!wallDrag.moved&&Math.hypot(e.clientX-wallDrag.client[0],e.clientY-wallDrag.client[1])<3)return;wallDrag.moved=true;
        const p=position(e),delta=p.map((v,k)=>v-wallDrag.start[k]);for(const end of ['a','b'])w[end]=w[end].map((v,k)=>v+delta[k]);
        if(!e.shiftKey){wallSnap=FurnishDraft.snapWall(next,w,{radius:wallSnapRadius(),alignFaces:changesStep});if(wallSnap)Object.assign(w,wallSnap.wall);}
      }else if(changesStep){
        const {end,start}=wallDrag,axis=w.a[1]===w.b[1]?0:1;
        const delta=position(e)[axis]-start[axis];
        if(!wallDrag.moved&&Math.abs(delta)<wallSnapRadius()/6)return;
        wallDrag.moved=true;
        const point=[...w[end]];
        point[axis]+=delta;
        try{FurnishDraft.resizeWallEnd(next,w,end,snapped(point,e));}
        catch(error){wallSnap=null;render();report(openingError(error),true);return;}
      }else{
        const old=w[wallDrag.end],p=snapped(position(e),e);
        for(const wall of next.walls)for(const end of ['a','b'])if(wall[end][0]===old[0]&&wall[end][1]===old[1]){if(phase==='design'&&['b','e'].includes(wall.kind))return locked();wall[end]=[...p];}
      }
      try{
        FurnishDraft.validate(next);
        if(phase==='design')FurnishProject.assertStructure(baseline,next);
        draft=next.zones?.length?FurnishDraft.fitZonesToWalls(next):next;
        render();
        const length=(Math.hypot(w.a[0]-w.b[0],w.a[1]-w.b[1])*draft.scale).toFixed(2)+' mm';
        const summary=q('[data-wall-summary-length]');
        if(summary)summary.textContent=length;
        report((wallSnap?(wallSnap.kind==='face'?'墙面':'墙角')+'已吸附 · ':e.shiftKey?'吸附暂停（Shift） · ':'墙体拖动 · ')+'当前长度 '+length);
      }catch(err){wallSnap=null;render();report(err.message,true);}
      return;
    }if(pan){const p=FurnishDrawing.rotate(position(e),rotation);box[0]+=pan.p[0]-p[0];box[1]+=pan.p[1]-p[1];render();return;}if(anchor){cursor=mode==='wall'?snapped(position(e),e):position(e);render();}}
    canvas.addEventListener('pointermove',e=>{
      if(!window.requestAnimationFrame)return movePointer(e);
      if(!pathDrag&&!areaDrag&&!rectDrag&&!openingDrag&&!wallDrag&&!demolitionDrag&&!pan&&!anchor&&!areaPoints.length&&mode!=='zone-split-path')return;
      pendingMove=e;if(moveFrame===null)moveFrame=window.requestAnimationFrame(flushMove);
    });
    const endPan=e=>{if(e.type==='pointercancel')cancelMove();else flushMove();pan=null;
      if(demolitionDrag){
        const {before,index,moved}=demolitionDrag;
        demolitionDrag=null;
        wallSnap=null;
        if(e.type==='pointercancel')demolition=before;
        else if(moved){
          demolition.error='';
          demolition.point=demolitionPoint(demolition.range?.[index]??demolition.first);
        }
        render();return;
      }
      if(pathDrag){if(e.type==='pointercancel'){areaPoints=pathDrag.before;pathEndOnBoundary=pathDrag.ended;}pathDrag=null;cursor=null;render();return;}
      if(areaDrag&&areaDrag.type!=='split'){
        const {moved,before,error}=areaDrag;
        areaDrag=null;
        areaSnap=null;
        if(!moved)return;
        if(e.type==='pointercancel')draft=before;
        else if(JSON.stringify(draft)!==JSON.stringify(before)){
          boundaryPast.push(before);
          if(boundaryPast.length>60)boundaryPast.shift();
          boundaryFuture=[];
        }
        if(boundaryBase&&!boundaryPast.length&&!boundaryFuture.length&&JSON.stringify(draft)===JSON.stringify(boundaryBase))boundaryBase=null;
        render();
        if(error&&e.type!=='pointercancel')report('显示最后有效边界：'+error,true);
        return;
      }
      if(areaDrag){const before=areaDrag.before,error=areaDrag.error;if(!error&&JSON.stringify(before)===JSON.stringify(draft)){areaDrag=null;areaSnap=null;return;}areaDrag=null;areaSnap=null;if(e.type==='pointercancel'||error)draft=before;else if(JSON.stringify(before)!==JSON.stringify(draft)){past.push(before);if(past.length>60)past.shift();future=[];dirty=true;}render();if(error)report('未应用，已恢复原边界：'+error,true);return;}
      if(rectDrag){const r=rectDrag,end=position(e);rectDrag=null;cursor=null;if(e.type==='pointercancel'){render();return;}try{const a=r.start,poly=[[Math.min(a[0],end[0]),Math.min(a[1],end[1])],[Math.max(a[0],end[0]),Math.min(a[1],end[1])],[Math.max(a[0],end[0]),Math.max(a[1],end[1])],[Math.min(a[0],end[0]),Math.max(a[1],end[1])]];createArea(poly,r.parent);}catch(err){render();report(err.message,true);}return;}
      if(openingDrag){
        const {before,error,depthSide}=openingDrag;
        openingDrag=null;
        if(e.type==='pointercancel')draft=before;
        const changed=JSON.stringify(before)!==JSON.stringify(draft);
        if(changed){past.push(before);if(past.length>60)past.shift();future=[];dirty=true;}
        openingProperties();
        if(changed&&depthSide&&guided)savePreparationProgress();
        if(error&&e.type!=='pointercancel')report(depthSide&&changed?'已保留最后有效进深：'+error:'未应用：'+error,true);
      }if(wallDrag){const before=wallDrag.before;wallDrag=null;wallSnap=null;if(e.type==='pointercancel'){draft=before;}else if(JSON.stringify(before)!==JSON.stringify(draft)){past.push(before);if(past.length>60)past.shift();future=[];dirty=true;}const w=draft.walls.find(w=>w.id===selectedWall);if(w)wallProperties(w);else render();}};canvas.addEventListener('pointerup',endPan);canvas.addEventListener('pointercancel',endPan);
    canvas.addEventListener('wheel',e=>{e.preventDefault();const action=FurnishNavigation.wheel(e);if(action.kind==='pan'){box=FurnishNavigation.panBox(box,canvas,action.x,action.y);render();return;}const p=FurnishDrawing.rotate(position(e),rotation),factor=1/action.factor;if(box[2]*factor<draft.width/30||box[2]*factor>draft.width*5)return;box=[p[0]+(box[0]-p[0])*factor,p[1]+(box[1]-p[1])*factor,box[2]*factor,box[3]*factor];render();},{passive:false});
    const windowType=q('#trace-window-type');
    const windowMode=()=>windowType.value==='plain'?'window':'bay';
    windowType.onchange=()=>setMode(windowMode());
    qa('[data-trace-mode]').forEach(button=>button.onclick=()=>{
      const tool=button.dataset.traceMode;
      setMode(tool==='window'?windowMode():tool);
      if(!usePreparationTools)qa('.trace-menu').forEach(menu=>menu.open=false);
    });
    const undoDraft=()=>{if(demolition)return cancelDemolition();if(boundaryBase){if(!boundaryPast.length)return;boundaryFuture.push(copy(draft));draft=boundaryPast.pop();areaDrag=null;areaSnap=null;render();return;}if(!past.length)return;vertexAction=null;areaSnap=null;wallSnap=null;future.push(copy(draft));draft=past.pop();regionMerge=null;pendingOpening=null;anchor=null;areaPoints=[];pathEndOnBoundary=false;rectDrag=null;selectedArea=null;selectedOpening=null;selectedWall=null;selectedWalls=[];dirty=true;if(selectedBeam)beamProperties(selectedBeam);else render();if(openingStep||heightStep)savePreparationProgress();};
    const redoDraft=()=>{if(demolition)return cancelDemolition();if(boundaryBase){if(!boundaryFuture.length)return;boundaryPast.push(copy(draft));draft=boundaryFuture.pop();areaDrag=null;areaSnap=null;render();return;}if(!future.length)return;vertexAction=null;areaSnap=null;wallSnap=null;past.push(copy(draft));draft=future.pop();regionMerge=null;pendingOpening=null;anchor=null;areaPoints=[];pathEndOnBoundary=false;rectDrag=null;selectedArea=null;selectedOpening=null;selectedWall=null;dirty=true;if(selectedBeam)beamProperties(selectedBeam);else render();if(openingStep||heightStep)savePreparationProgress();};
    q('#trace-undo').onclick=undoDraft;q('#trace-redo').onclick=redoDraft;
    function fitDrawing(){let fit=[0,0,draft.width,draft.height];if(!heightStep&&!changesStep)try{const plan=cachedBuild(draft),points=plan.rooms.filter(r=>r.bayId).flatMap(r=>r.poly.map(p=>p.map(v=>v/draft.scale)));if(points.length){const x=Math.min(0,...points.map(p=>p[0]))-30,y=Math.min(0,...points.map(p=>p[1]))-30;fit=[x,y,Math.max(draft.width,...points.map(p=>p[0]))-x+30,Math.max(draft.height,...points.map(p=>p[1]))-y+30];}}catch(e){}
      setCanvasView(fit);
      if(usePreparationTools){
        const clearance=82;
        const unitsPerPixel=Math.max(box[2]/Math.max(canvas.clientWidth,1),box[3]/Math.max(canvas.clientHeight-clearance,1));
        box[3]+=clearance*unitsPerPixel;
      }
      render();
    }
    q('#trace-fit').onclick=fitDrawing;q('#trace-opacity').oninput=render;
    linkWindowHeightInputs(q('#trace-window-sill'),q('#trace-window-height'),q('#trace-window-head'));
    linkWindowHeightInputs(q('#trace-bay-height'),q('#trace-bay-window-height'),q('#trace-bay-head'));
    let cancelDxfPreview=null,dismissDxfPreview=null,readDxfPreview=null,dxfReturnStep,parkedDxfPreview;
    function key(e){if(!$('#dlg').hidden)return;e.stopImmediatePropagation();
      if(work.inert)return;
      if((e.key==='Enter'||e.key===' ')&&e.target.matches(reviewMarkerSelector)){
        e.preventDefault();
        if(!e.repeat)openReviewMarker(e.target);
        return;
      }
      if(usePreparationTools&&e.key==='Escape'){
        const menu=e.target.closest?.('details.trace-menu[open]');
        if(menu&&(inspector.contains(menu)||menu===roomDivisionMenu)){e.preventDefault();menu.open=false;menu.firstElementChild.focus();return;}
      }
      if(cancelDxfPreview){if(e.key==='Escape'){e.preventDefault();cancelDxfPreview();}return;}
      if(mode==='zone-split-path'&&pathEndOnBoundary&&areaPoints.length>=2&&!e.target.matches('input,select,textarea')){if(e.key==='Escape'){e.preventDefault();pathDrag=null;cursor=null;areaSnap=null;render();report('连线已保留，可按 Enter 或点击“完成折线拆分”确认。');return;}if(e.key==='Enter'){e.preventDefault();completeRegionPath();return;}}
      if(choosingSource()){
        if(e.key==='Escape'){e.preventDefault();cancel();}
        else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&e.shiftKey&&!e.target.matches('input,select')){e.preventDefault();redoDraft();}
        return;
      }
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(!e.repeat&&!reviewOpening)q('#trace-finish').click();return;}
      if(changesStep&&phase==='design'&&mode==='select'&&selectedWall&&!wallDrag&&
        ['Delete','Backspace'].includes(e.key)&&e.target===canvas&&
        !e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
        e.preventDefault();
        if(e.repeat||demolition||selectedWalls.length!==1)return;
        const wall=draft.walls.find(w=>w.id===selectedWall);
        if(wall)startDemolition(wall,wall.a.map((v,k)=>(v+wall.b[k])/2),true);
        return;
      }
      if(e.key==='Escape'&&regionMerge){e.preventDefault();regionMerge=null;render();canvas.focus();return;}
      if(e.key==='Escape'&&openingDrag?.depthSide){e.preventDefault();cancelMove();draft=openingDrag.before;openingDrag=null;openingProperties();return;}
      if(e.key==='Escape'&&demolition){e.preventDefault();cancelDemolition();return;}
      if(e.key==='Escape'&&(reviewOpening||focusRoom)){e.preventDefault();close();return;}
      if(e.key==='Escape'&&mode==='wall'){e.preventDefault();endWallChain();return;}
      if(e.key==='Escape'){e.preventDefault();cancelMove();wallSnap=null;if(wallDrag){draft=wallDrag.before;wallDrag=null;const w=draft.walls.find(w=>w.id===selectedWall);if(w)wallProperties(w);else render();return;}if(boundaryBase){cancelBoundaryPreview();canvas.focus();return;}pathDrag=null;closeVertexMenu();vertexAction=null;if(pendingOpening){pendingOpening=null;openingProperties();return;}if(areaDrag){draft=areaDrag.before;areaDrag=null;areaSnap=null;}rectDrag=null;areaPoints=[];pathEndOnBoundary=false;areaParent=null;anchor=null;cursor=null;if(mode==='zone-split-path')setMode('zone-edit');else render();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input,select')){e.preventDefault();e.shiftKey?redoDraft():undoDraft();}}
    document.addEventListener('keydown',key,true);
    function areaParentAt(p){const plan=cachedBuild({...draft,zones:[]}),r=plan.rooms.find(r=>r.counted!==false&&inPoly(p[0]*draft.scale,p[1]*draft.scale,r.poly));if(!r)throw Error('请在可用的空间内部开始绘制。');return r.id;}
    function regionSetting(r){const explicit=draft.regionSettings?.find(s=>s.id===r.id);if(explicit)return {name:explicit.name,use:explicit.use};const existing=original&&state.rooms[r.id];return {name:existing?.name||r.name,use:existing?.use||r.use||FurnishDesign.inferUse(r)};}
    function selectRegionBoundary(id){if(boundaryBase)return report('请先应用或取消边界预览。',true);try{const room=cachedBuild(draft).rooms.find(r=>r.id===id),result=FurnishDraft.editableRegion(draft,id,'area_'+uid(),regionSetting(room));if(result.id!==id){checkpoint();draft=result.draft;}setMode('zone-edit');selectedArea=result.id;regionFocus=result.id;render();}catch(e){report(e.message,true);}}
    function regionUse(room){return FurnishDesign.inferUse(room,regionSetting(room));}
    function selectRoom(id){
      if(boundaryBase)return report(text('请先应用或取消边界预览。','Apply or cancel the boundary preview first.'),true);
      setMode('select',id);
    }
    function chooseMergeRegion(id,event){
      if(!(event.ctrlKey||event.metaKey)){
        if(regionMerge||regionFocus!==id){regionMerge=null;regionFocus=id;render();}
        return;
      }
      if(!id)return;
      const previous=regionMerge?.ids||(regionFocus?[regionFocus]:[]);
      const ids=previous.includes(id)?previous.filter(value=>value!==id):[...previous,id];
      regionFocus=ids[0]||null;
      regionMerge=null;
      if(ids.length>1){
        const plan=cachedBuild(draft),first=plan.rooms.find(room=>room.id===ids[0]);
        const {name,use}=regionSetting(first),mergedId='area_'+uid();
        regionMerge={ids,name,mergedId,base:draft,point:position(event)};
        try{
          regionMerge.next=FurnishDraft.mergeRegions(draft,ids,{id:mergedId,name,use,mat:state.rooms[first.id]?.mat||first.mat});
        }catch(error){regionMerge.error=error.message;}
      }
      render();
    }
    function positionRoomAction(panel,anchor){
      if(panel.hidden||!anchor)return;
      const matrix=drawing.getScreenCTM();
      if(!matrix)return;
      const point=new DOMPoint(...anchor).matrixTransform(matrix),bounds=work.getBoundingClientRect();
      const maxX=work.clientWidth-panel.offsetWidth-8;
      const maxY=q('.trace-canvas-tools').getBoundingClientRect().top-bounds.top-panel.offsetHeight-8;
      const x=point.x-bounds.left,y=point.y-bounds.top;
      panel.style.left=Math.max(8,Math.min(maxX,x+12<=maxX?x+12:x-panel.offsetWidth-12))+'px';
      panel.style.top=Math.max(8,Math.min(maxY,y+12<=maxY?y+12:y-panel.offsetHeight-12))+'px';
    }
    function positionBoundaryMarker(){
      if(!boundaryPanel||boundaryPanel.hidden)return;
      const zone=draft.zones?.find(zone=>zone.id===selectedArea);
      if(!zone)return;
      const right=Math.max(...zone.poly.map(point=>point[0]));
      const ys=zone.poly.map(point=>point[1]);
      positionRoomAction(boundaryPanel,[right,(Math.min(...ys)+Math.max(...ys))/2]);
    }
    function renderBoundaryMarker(){
      if(!boundaryPanel)return;
      boundaryPanel.hidden=mode!=='zone-edit'||!selectedArea||!boundaryBase||!!areaDrag;
      q('#trace-boundary-error').hidden=true;
      positionBoundaryMarker();
    }
    function renderRoomMerge(){
      if(!roomMergePanel)return;
      roomMergePanel.hidden=!regionMerge;
      if(!regionMerge)return;
      const button=q('#trace-room-merge-apply'),error=q('#trace-room-merge-error');
      button.textContent=text(`合并 ${regionMerge.ids.length} 个区域`,`Merge ${regionMerge.ids.length} areas`);
      button.disabled=!regionMerge.next;
      error.textContent=regionMerge.error||'';
      error.hidden=!regionMerge.error;
      positionRoomAction(roomMergePanel,regionMerge.point);
    }
    const roomMergeResize=roomMergePanel&&window.ResizeObserver?new ResizeObserver(()=>{
      if(regionMerge)positionRoomAction(roomMergePanel,regionMerge.point);
      positionBoundaryMarker();
    }):null;
    roomMergeResize?.observe(work);
    if(boundaryPanel){
      q('#area-boundary-apply').onclick=()=>{if(applyBoundaryPreview())canvas.focus();};
      q('#area-boundary-cancel').onclick=()=>{cancelBoundaryPreview();canvas.focus();};
    }
    if(roomMergePanel)q('#trace-room-merge-apply').onclick=()=>{
      if(!regionMerge?.next||regionMerge.base!==draft)return;
      const {next,mergedId}=regionMerge;
      checkpoint();
      draft=next;
      selectRoom(mergedId);
      canvas.focus();
      report(text('区域已合并。','Areas merged.'));
    };
    function pendingRoomUses(rooms){
      return rooms.filter(room=>room.counted!==false&&regionUse(room)==='unassigned');
    }
    function renderRoomGuide(rooms){
      const pending=pendingRoomUses(rooms);
      roomGuide.hidden=mode!=='select'||!!regionMerge||!pending.length;
      if(roomGuide.hidden)return;
      const current=pending.some(room=>room.id===regionFocus);
      const options=`<option value="">${text('选择区域','Select an area')}</option>`+pending.map(room=>
        `<option value="${esc(room.id)}">${esc(regionSetting(room).name)} · ${FurnishProject.area(room.poly).toFixed(2)} m²</option>`).join('');
      if(roomPendingSelect.renderedHTML!==options)roomPendingSelect.innerHTML=roomPendingSelect.renderedHTML=options;
      roomPendingSelect.value=current?regionFocus:'';
      q('#trace-room-count').textContent=text(`剩余 ${pending.length} 个区域`,`${pending.length} areas remaining`);
      nextRoomButton.textContent=current&&pending.length>1?text('下一项','Next area'):text('定位区域','Find area');
    }
    function focusPendingRoom(room){
      if(!room)return;
      const label=roomLabelCache?.anchors.get(room.id);
      const matrix=drawing.getScreenCTM();
      const point=label&&matrix?new DOMPoint(...label.at.map(v=>v/draft.scale)).matrixTransform(matrix):null;
      const bounds=canvas.getBoundingClientRect(),tools=q('.trace-canvas-tools').getBoundingClientRect();
      if(!point||point.x<bounds.left+20||point.x>bounds.right-20||point.y<bounds.top+20||point.y>tools.top-20){
        const [left,top,right,bottom]=bbox(room.poly).map(v=>v/draft.scale),pad=500/draft.scale;
        setCanvasView([left-pad,top-pad,right-left+2*pad,bottom-top+2*pad]);
      }
      selectRoom(room.id);
      q('#region-inline-use')?.focus({preventScroll:true});
    }
    if(roomGuide){
      roomPendingSelect.onchange=()=>focusPendingRoom(pendingRoomUses(livePlan?.rooms||[]).find(room=>room.id===roomPendingSelect.value));
      nextRoomButton.onclick=()=>{
        const pending=pendingRoomUses(livePlan?.rooms||[]);
        const current=pending.findIndex(room=>room.id===regionFocus);
        focusPendingRoom(pending[current+1]||pending[0]);
      };
    }
    function roomPicker(rooms,selected){
      const options=rooms.map(r=>`<option value="${esc(r.id)}" ${r.id===selected?'selected':''}>${esc(regionSetting(r).name)}${regionUse(r)==='unassigned'?text('（待设置）',' (unassigned)'):''}</option>`).join('');
      return `<label>${text('当前房间／功能区','Current room or functional area')} <select id="region-picker">
        <option value="">${text('全屋','Whole floor plan')}</option>${options}</select></label>`;
    }
    function bindRoomPicker(){
      q('#region-picker').onchange=event=>{regionFocus=event.target.value||null;regionMerge=null;render();q('#region-picker')?.focus();};
    }
    if(roomStep){
      q('#room-edit-boundary').onclick=()=>{if(mode==='select')selectRegionBoundary(regionFocus);};
      q('#room-split').onclick=()=>{
        if(mode!=='select')return;
        const id=regionFocus;
        setMode('zone-split-path',id);
        splitTarget=id;
        render();
      };
      q('#room-remove').onclick=()=>{
        try{
          const room=cachedBuild(draft).rooms.find(r=>r.id===regionFocus);
          const next=FurnishDraft.removeRegion(draft,room.id);
          checkpoint();
          draft=next;
          selectRoom(room.parentArea||room.parentRoom);
        }catch(error){report(error.message,true);}
      };
    }
    function roomUseChoices(rooms){
      const options=new Map();
      for(const [use,label] of Object.entries(FurnishDesign.uses)){
        if(use!=='bay'&&use!=='unassigned')options.set(tr(...label),use);
      }
      for(const room of rooms){
        if(room.counted===false)continue;
        const {name,use}=regionSetting(room);
        if(use!=='unassigned'&&!options.has(name))options.set(name,use);
      }
      return options;
    }
    function roomUseField(id,list,value){
      return `<label>${text('用途','Use')} <input id="${id}" list="${list}" maxlength="80"
        value="${esc(value)}" placeholder="${text('选择或输入用途','Choose or enter a use')}"></label>`;
    }
    function roomUseList(id,choices){
      return `<datalist id="${id}">${[...choices.keys()].map(name=>`<option value="${esc(name)}"></option>`).join('')}</datalist>`;
    }
    function readRoomUse(value,choices){
      const name=value.trim();
      const preset=Object.entries(FurnishDesign.uses).find(([,labels])=>labels.some(label=>label.toLowerCase()===name.toLowerCase()))?.[0];
      if(!name)throw Error(text('请选择或输入房间用途。','Choose or enter a room use.'));
      return {name,use:choices.get(name)||(['unassigned','bay'].includes(preset)?'other':preset)||'other'};
    }
    function roomUseValue(setting){
      return setting.use==='unassigned'?'':setting.name;
    }
    function roomProperties(room,key,rooms){
      const setting=regionSetting(room),properties=q('#trace-properties');
      properties.hidden=false;properties.dataset.roomKey=key;
      const choices=rooms&&roomUseChoices(rooms);
      const fields=rooms
        ?roomUseField('region-inline-use','trace-room-use-options',roomUseValue(setting))+roomUseList('trace-room-use-options',choices)
        :`<label>${text('房间名称','Room name')} <input id="region-inline-name" maxlength="80" value="${esc(setting.name)}"></label>
          <label>${text('用途','Use')} <select id="region-inline-use">${regionUseOptions(setting.use)}</select></label>`;
      properties.innerHTML=`${rooms?roomPicker(rooms,room.id):''}
        ${fields}
        <small>${text('面积','Area')} ${FurnishProject.area(room.poly).toFixed(2)} m²</small>
        <button class="btn primary" id="region-inline-apply">${text('应用房间属性','Apply room properties')}</button>
        ${focusRoom?`<button class="btn" id="region-inline-back">${text('返回清单','Back to checklist')}</button>`:''}
        <p id="region-inline-error" class="trace-error" role="alert"></p>
        ${rooms?.length>1?`<small class="trace-room-merge-hint">${text('按住 Ctrl 或 ⌘ 点选相邻区域即可合并。','Ctrl- or Command-click adjacent areas to merge them.')}</small>`:''}`;
      if(rooms)bindRoomPicker();
      if(focusRoom)q('#region-inline-back').onclick=()=>close();
      q('#region-inline-apply').onclick=()=>{
        try{
          const use=q('#region-inline-use').value;
          if(focusRoom&&use==='unassigned')throw Error(text('请选择房间用途。','Choose a room use.'));
          const values=rooms
            ?(use.trim()===roomUseValue(setting)&&use.trim()?setting:readRoomUse(use,choices))
            :{name:q('#region-inline-name').value.trim(),use};
          const pending=rooms?pendingRoomUses(rooms):[];
          const current=pending.findIndex(item=>item.id===room.id);
          const next=FurnishDraft.setRegionSetting(draft,room.id,values);
          checkpoint();draft=next;
          if(focusRoom){q('#trace-finish').click();return;}
          if(current>=0){
            if(pending.length>1){
              focusPendingRoom(pending[(current+1)%pending.length]);
            }else{
              render();
              q('#trace-step-next').focus({preventScroll:true});
              report(text('全部区域用途已设置，可以保存并继续。','All area uses are set. You can save and continue.'));
            }
            return;
          }
          render();report(text('房间属性已应用，保存户型后写入当前方案。','Room properties applied. Save the floor plan to keep them.'));
        }catch(error){q('#region-inline-error').textContent=error.message;}
      };
    }
    function regionNameDialog(id){const r=cachedBuild(draft).rooms.find(r=>r.id===id),setting=regionSetting(r);openDialog({title:'区域名称与用途',body:`<label>名称 <input id="region-edit-name" maxlength="80" value="${esc(setting.name)}"></label><label>用途 <select id="region-edit-use">${regionUseOptions(setting.use)}</select></label><p id="region-edit-error" class="trace-error" role="alert"></p>`,actions:[{label:'取消'},{label:'保存名称与用途',cls:'primary',fn:()=>{try{const next=FurnishDraft.setRegionSetting(draft,id,{name:$('#region-edit-name').value.trim(),use:$('#region-edit-use').value});checkpoint();draft=next;render();return true;}catch(e){$('#region-edit-error').textContent=e.message;return false;}}}]});}
    const regionUseOptions=use=>Object.entries(FurnishDesign.uses).filter(([k])=>k!=='bay').map(([k,n])=>`<option value="${k}" ${k===use?'selected':''}>${tr(...n)}</option>`).join('');
    function rectangleSplitDialog(){
      try{
        const rooms=cachedBuild(draft).rooms.filter(r=>r.counted!==false);
        const settings=Object.fromEntries(rooms.map(room=>[room.id,regionSetting(room)]));
        const result=FurnishDraft.splitPlanRectangles(draft,'area_'+uid(),settings);
        const {partitions,rectangles,skipped}=result;
        if(!rectangles.length){
          report(skipped.length?skipped.map(({id,reason})=>settings[id].name+' · '+reason).join('；')
            :text('全屋区域已经是矩形。','All areas are already rectangular.'),!!skipped.length);
          return;
        }
        const affected=new Set(partitions.map(p=>p.room.id));
        const [left,top,right,bottom]=bbox(rooms.flatMap(room=>room.poly));
        const w=right-left,h=bottom-top,pad=Math.max(w,h)*.045;
        const unchanged=rooms.filter(room=>!affected.has(room.id)).map(room=>{
          const path=(room.rings||[room.poly]).map(ring=>'M'+ring.map(p=>p.join(',')).join('L')+'Z').join(' ');
          return `<path d="${path}" fill="#dedad1" fill-rule="evenodd" stroke="#8c8174" vector-effect="non-scaling-stroke"/>`;
        }).join('');
        const preview=rectangles.map(([x0,y0,x1,y1],i)=>
          `<rect data-rectangle-preview x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}"
            fill="${i%2?'#d6efdb':'#a9dcca'}" stroke="#16754b" vector-effect="non-scaling-stroke"/>`).join('');
        openDialog({
          title:text('全屋自动矩形划分','Split the floor plan into rectangles'),wide:true,
          body:`<p>${text(`${partitions.length} 个区域划分为 ${rectangles.length} 个矩形，绿色为本次划分。`,
            `${partitions.length} areas split into ${rectangles.length} rectangles, shown in green.`)}</p>
            <svg class="trace-rectangle-preview" role="img" aria-label="${text('全屋矩形划分预览','Floor plan rectangular partition preview')}"
              viewBox="${left-pad} ${top-pad} ${w+2*pad} ${h+2*pad}">${unchanged}${preview}</svg>
            ${skipped.length?`<p>${text('保留以下区域的原边界','Areas retaining their original boundaries')}</p><ul>${skipped.map(({id,reason})=>`<li>${esc(settings[id].name)} · ${esc(reason)}</li>`).join('')}</ul>`:''}`,
          actions:[
            {label:text('取消','Cancel')},
            {label:text('应用矩形划分','Apply rectangular split'),cls:'primary',fn:()=>{
              checkpoint();
              draft=result.draft;
              render();
            }}
          ]
        });
      }catch(error){report(error.message,true);}
    }
    function splitRoomNames(sourceId){
      const occupied=new Set(cachedBuild(draft).rooms.filter(r=>r.counted!==false&&r.id!==sourceId).map(r=>regionSetting(r).name.trim().replace(/\s+/g,'')));
      const names=[];for(let n=1;names.length<2;n++){const name='房间 '+n;if(!occupied.has(name.replace(/\s+/g,''))){names.push(name);occupied.add(name.replace(/\s+/g,''));}}return names;
    }
    function completeRegionPath(){
      if(areaPoints.length<2||!pathEndOnBoundary)return;try{const source=cachedBuild(draft).rooms.find(r=>r.id===splitTarget),setting=regionSetting(source),names=splitRoomNames(source.id),definition={line:copy(areaPoints),ids:['area_'+uid(),'area_'+uid()],parts:[1,2].map(i=>({name:names[i-1],use:setting.use,mat:state.rooms[source.id]?.mat||source.mat,materialExplicit:true}))},next=FurnishDraft.splitRegion(draft,splitTarget,definition),parts=cachedBuild(next).rooms.filter(r=>definition.ids.includes(r.id));
        const choices=roomStep&&roomUseChoices(cachedBuild(draft).rooms);
        openDialog({title:roomStep?text('拆分后的用途','Uses after splitting'):'拆分后的名称与用途',body:`<p>原区域 ${esc(setting.name)}：${FurnishProject.area(source.poly).toFixed(6)} m²。折线只划分功能，不添加墙体。</p>${definition.ids.map((id,i)=>`<fieldset><legend>区域 ${i+1} · ${FurnishProject.area(parts.find(r=>r.id===id).poly).toFixed(6)} m²</legend>${roomStep?roomUseField(`path-use-${i}`,'dialog-room-use-options',roomUseValue(setting)):`<label>名称 <input id="path-name-${i}" maxlength="80" value="${esc(definition.parts[i].name)}"></label><label>用途 <select id="path-use-${i}">${regionUseOptions(setting.use)}</select></label>`}</fieldset>`).join('')}${roomStep?roomUseList('dialog-room-use-options',choices):''}<p id="path-error" class="trace-error" role="alert"></p>`,actions:[{label:'取消',fn:()=>{areaPoints=[];pathEndOnBoundary=false;cursor=null;render();}},{label:'确认折线拆分',cls:'primary',fn:()=>{try{
          const nextParts=definition.parts.map((part,i)=>{
            const use=$('#path-use-'+i).value;
            if(!roomStep)return {name:$('#path-name-'+i).value.trim(),use};
            if(!use.trim()&&setting.use==='unassigned')return part;
            return {...part,...(use.trim()===roomUseValue(setting)?setting:readRoomUse(use,choices))};
          });
          const next=FurnishDraft.splitRegion(draft,splitTarget,{...definition,parts:nextParts});checkpoint();draft=next;areaPoints=[];cursor=null;splitTarget=null;mode='zone-edit';selectedArea=definition.ids[0];render();return true;}catch(e){$('#path-error').textContent=e.message;return false;}}}]});
      }catch(err){report('未应用：'+err.message,true);}
    }
    function mergeRegionDialog(id){
      try{const base=copy(draft),plan=cachedBuild(base),room=plan.rooms.find(r=>r.id===id),others=plan.rooms.filter(r=>r.id!==id&&r.counted!==false&&(r.parentRoom||r.id)===(room?.parentRoom||room?.id));if(!room||!FurnishDraft.adjacentRegions(base,id).length)throw Error('该区域没有可合并的共边邻区');const first=regionSetting(room),mergedId='area_'+uid();
        const setting=r=>({...regionSetting(r),mat:state.rooms[r.id]?.mat||r.mat}),selected=()=>[room,...others.filter(r=>$('#merge-region-'+r.id).checked)],definition=()=>({id:mergedId,name:$('#merge-name').value.trim(),use:$('#merge-use').value,mat:$('#merge-mat').value});
        openDialog({title:'合并相邻区域',body:`<p>当前区域：${esc(first.name)}。勾选多个区域，须通过共边连通。</p><fieldset id="merge-regions"><legend>合并区域</legend>${others.map(r=>`<label><input type="checkbox" id="merge-region-${esc(r.id)}" data-merge-region="${esc(r.id)}"> ${esc(regionSetting(r).name)} · ${FurnishProject.area(r.poly).toFixed(6)} m²</label>`).join('')}</fieldset>${['name','use','mat'].map(k=>`<label>保留${{name:'名称',use:'用途',mat:'地面材料'}[k]}来源 <select id="merge-source-${k}"></select></label>`).join('')}<label>合并后名称 <input id="merge-name" maxlength="80" value="${esc(first.name)}"></label><label>合并后用途 <select id="merge-use">${regionUseOptions(first.use)}</select></label><label>合并后地面材料 <select id="merge-mat">${Object.entries(MATS).map(([k,m])=>`<option value="${esc(k)}">${esc(nm(m.name))}</option>`).join('')}</select></label><p id="merge-area" aria-live="polite"></p><svg id="merge-preview" role="img" aria-label="合并边界预览（包含孔洞）" style="width:100%;height:230px;background:#f3f5f7"></svg><p id="merge-error" class="trace-error" role="alert"></p>`,actions:[{label:'取消'},{label:'确认合并区域',cls:'primary',fn:()=>{try{const next=FurnishDraft.mergeRegions(base,selected().map(r=>r.id),definition());checkpoint();draft=next;areaPoints=[];cursor=null;splitTarget=null;mode='zone-edit';selectedArea=mergedId;render();return true;}catch(e){$('#merge-error').textContent=e.message;return false;}}}]});
        const preview=()=>{const svg=$('#merge-preview');svg.innerHTML='';$('#merge-area').textContent='';try{const next=FurnishDraft.mergeRegions(base,selected().map(r=>r.id),definition()),merged=cachedBuild(next).rooms.find(r=>r.id===mergedId),rings=merged.rings||[merged.poly],points=rings.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,pad=Math.max(w,h)*.06;svg.setAttribute('viewBox',`${x-pad} ${y-pad} ${w+2*pad} ${h+2*pad}`);svg.innerHTML=`<path d="${rings.map(r=>'M '+r.map(p=>p.join(',')).join(' L ')+' Z').join(' ')}" fill="#99d5b9" fill-rule="evenodd" stroke="#16754b" stroke-width="${Math.max(w,h)/180}"/>`;$('#merge-area').textContent=`${selected().length} 个区域 · 合并后面积 ${FurnishProject.area(merged.poly).toFixed(6)} m² · ${rings.length-1} 个孔洞`;$('#merge-error').textContent='';}catch(e){$('#merge-error').textContent=e.message;}};
        const sources=()=>{const rows=selected();for(const k of ['name','use','mat']){const el=$('#merge-source-'+k),old=el.value;el.innerHTML=rows.map(r=>`<option value="${esc(r.id)}">${esc(setting(r).name)}</option>`).join('');el.value=rows.some(r=>r.id===old)?old:id;$('#merge-'+k).value=setting(rows.find(r=>r.id===el.value))[k];}preview();};
        for(const k of ['name','use','mat']){$('#merge-source-'+k).onchange=()=>{$('#merge-'+k).value=setting(selected().find(r=>r.id===$('#merge-source-'+k).value))[k];preview();};$('#merge-'+k).oninput=preview;}
        $('#merge-regions').querySelectorAll('input').forEach(el=>el.onchange=sources);sources();
      }catch(err){report('未应用：'+err.message,true);}
    }
    function completePolygon(){if(areaPoints.length<3)return;try{createArea(areaPoints,areaParent);areaPoints=[];cursor=null;}catch(e){report(e.message,true);}}
    function createArea(poly,parent){
      const definition={id:'area_'+uid(),parent,poly:copy(poly),name:'客厅',use:'living'},next=FurnishDraft.addZone(draft,definition),room=cachedBuild(next).rooms.find(r=>r.id===definition.id);
      const choices=roomStep&&roomUseChoices(cachedBuild(draft).rooms);
      const fields=roomStep
        ?roomUseField('area-use','dialog-room-use-options',text('客厅','Living room'))+roomUseList('dialog-room-use-options',choices)
        :`<label>名称 <input id="area-name" maxlength="80" value="客厅"></label><label>用途 <select id="area-use">${regionUseOptions('living')}</select></label>`;
      openDialog({title:roomStep?text('功能区用途','Functional area use'):'指定功能区名称与用途',body:`<p>区域面积：${FurnishProject.area(room.poly).toFixed(2)} m²。其余面积仍保留在原空间中。</p>${fields}<p id="area-error" class="trace-error" role="alert"></p>`,actions:[{label:'取消',fn:()=>{areaPoints=[];cursor=null;render();}},{label:'保存指定功能区',cls:'primary',fn:()=>{try{Object.assign(definition,roomStep?readRoomUse($('#area-use').value,choices):{name:$('#area-name').value.trim(),use:$('#area-use').value});const next=FurnishDraft.addZone(draft,definition);checkpoint();draft=next;areaPoints=[];selectedArea=definition.id;mode='zone-edit';render();return true;}catch(e){$('#area-error').textContent=e.message;return false;}}}]});
    }
    function zoneDialog(definition,rooms){
      const labels=definition.axis?['上侧区域','下侧区域']:['左侧区域','右侧区域'];
      const choices=roomStep&&roomUseChoices(cachedBuild(draft).rooms);
      openDialog({title:roomStep?text('功能区用途','Functional area uses'):text('功能区名称与用途','Functional area names & uses'),body:`<p>分界只用于功能区与面积统计；墙体、门窗和顶部房梁保持原样。</p>${rooms.map((r,i)=>`<fieldset><legend>${labels[i]} · ${FurnishProject.area(r.poly).toFixed(2)} m²</legend>${roomStep?roomUseField(`zone-use-${i}`,'dialog-room-use-options',tr(...FurnishDesign.uses[definition.parts[i].use])):`<label>名称 <input id="zone-name-${i}" maxlength="80" value="${definition.parts[i].name}"></label><label>用途 <select id="zone-use-${i}">${Object.entries(FurnishDesign.uses).filter(([k])=>k!=='bay').map(([k,n])=>`<option value="${k}" ${k===definition.parts[i].use?'selected':''}>${tr(...n)}</option>`).join('')}</select></label>`}</fieldset>`).join('')}${roomStep?roomUseList('dialog-room-use-options',choices):''}<p id="zone-error" role="alert" class="trace-error"></p>`,actions:[{label:text('取消','Cancel'),fn:()=>{render();}},{label:text('保存功能区','Save functional areas'),cls:'primary',fn:()=>{try{definition.parts=[0,1].map(i=>roomStep?readRoomUse($('#zone-use-'+i).value,choices):({name:$('#zone-name-'+i).value.trim(),use:$('#zone-use-'+i).value}));const next=FurnishDraft.splitZone(draft,definition);checkpoint();draft=next;render();return true;}catch(e){$('#zone-error').textContent=e.message;return false;}}}]});
    }
    function nextPendingOpening(){
      const index=draft.openings.findIndex(o=>o.id===selectedOpening);
      return draft.openings.slice(index+1).find(o=>o.review)||draft.openings.find(o=>o.review);
    }
    function renderOpeningGuide(input){
      if(!openingGuide)return;
      const pending=openingStep?input.openings.filter(o=>o.review):[];
      openingGuide.hidden=!pending.length;
      openingApproval.hidden=!pending.length||!pending.some(o=>o.id===selectedOpening)||!openingApproval.firstElementChild;
      q('#trace-step-progress').hidden=!!pending.length;
      if(!pending.length)return;
      const names={door:text('门','Door'),window:text('窗','Window'),slide:text('移门','Sliding door')};
      const options=[`<option value="">${text('选择一项定位','Select an opening')}</option>`];
      input.openings.forEach((o,index)=>{
        if(!o.review)return;
        const label=o.name||(o.entry?text('入户门','Entry door'):o.bay?text('飘窗','Bay window'):names[o.kind])+' '+(index+1);
        options.push(`<option value="${esc(o.id)}">${esc(label)} · ${Math.round(o.length)} mm</option>`);
      });
      const html=options.join('');
      if(pendingSelect.renderedHTML!==html)pendingSelect.innerHTML=pendingSelect.renderedHTML=html;
      const current=pending.find(o=>o.id===selectedOpening);
      pendingSelect.value=current?.id||'';
      q('#trace-opening-count').textContent=text(`剩余 ${pending.length} 项`,`${pending.length} remaining`);
      nextOpeningButton.disabled=!!current&&pending.length===1;
      nextOpeningButton.textContent=nextOpeningButton.disabled?text('已定位','Located'):current?text('定位下一项','Find next opening'):text('定位待确认项','Find pending opening');
      q('#trace-opening-task').textContent=!current?'':current.kind==='window'
        ?text('请核对洞口位置、宽度、窗台高和窗顶高。','Verify position, width, sill and head heights.')
        :text('请核对洞口位置、宽度和门扇开启方向。','Verify position, width and swing direction.');
    }
    function focusPendingOpening(opening){
      if(!opening||opening.id===selectedOpening)return;
      if(pendingOpening){renderOpeningGuide(draft);report(text('请先确认或取消当前门窗的修改。','Apply or cancel the current opening edits first.'),true);return;}
      const wall=draft.walls.find(w=>w.id===opening.wall);
      if(!wall)return;
      setMode('select');
      selectedOpening=opening.id;
      const [x,y]=wall.a.map((v,i)=>v+(wall.b[i]-v)*opening.t);
      const span=Math.max(opening.length*3/draft.scale,Math.min(draft.width,draft.height)*.65);
      setCanvasView([x-span/2,y-span/2,span,span]);
      openingProperties();
    }
    function savePreparationProgress(){
      if(!guided||!finish(false,false,{keepHistory:true}))return false;
      void window.FurnishRepository?.flush().catch(error=>{
        const message=heightStep?text('梁高进度未保存：','Could not save beam height progress: ')
          :text('门窗进度未保存：','Could not save opening progress: ');
        if(work.isConnected)report(message+error.message,true);
      });
      return true;
    }
    function finishOpeningReview(wasPending){
      if(openingStep){
        if(guided)savePreparationProgress();else openingProperties();
        const next=wasPending&&nextPendingOpening();
        if(next)focusPendingOpening(next);
      }else{
        openingProperties();
        report(text('门窗修改已确认，保存户型后同步主画布。','Changes applied. Save the floor plan to update the project.'));
      }
    }
    if(openingGuide){
      pendingSelect.onchange=()=>focusPendingOpening(draft.openings.find(o=>o.id===pendingSelect.value&&o.review));
      nextOpeningButton.onclick=()=>focusPendingOpening(nextPendingOpening());
    }
    function openingError(error){
      if(changesStep&&/^An opening overlaps/.test(error.message)){
        return text('洞口与墙角、接合处或另一洞口重叠，请调整距离。','The opening overlaps a corner, junction, or another opening. Adjust its position.');
      }
      return error.message;
    }
    function openingProperties(){
      openingApproval?.replaceChildren();
      const o=draft.openings.find(v=>v.id===selectedOpening);if(!o){selectedOpening=null;render();return;}
      const base=copy(draft),w=draft.walls.find(v=>v.id===o.wall);
      const placementOnly=changesStep;
      const readonly=phase==='design'&&w.kind!=='n'||placementOnly&&(phase!=='design'||mode!=='opening');
      const refs=FurnishDraft.openingReferences(draft,o.id),ref=refs.find(r=>r.id===o.reference)||refs[0];
      const distanceValue=distance=>placementOnly?Math.round(distance*100)/100:Math.round(distance);
      const windowFields=!placementOnly&&o.kind==='window';
      const direction=w.a[1]===w.b[1]?[text('上方','Up'),text('下方','Down')]:[text('左侧','Left'),text('右侧','Right')];
      const sideField=!placementOnly&&o.kind==='door'?`<label>${text('门扇开启方向（按图纸）','Door swing on plan')}
        <select id="op-side"><option value="-1" ${o.side===-1?'selected':''}>${direction[0]}</option><option value="1" ${o.side===1?'selected':''}>${direction[1]}</option></select>
      </label>`:'';
      const properties=q('#trace-properties');
      properties.innerHTML=`
        <fieldset class="trace-opening-fields">
          <legend>${text('洞口位置与尺寸（mm）','Opening placement (mm)')}</legend>
          <label>${text('参考墙面','Reference wall')}
            <select id="op-reference">${refs.map(r=>`<option value="${esc(r.id)}" ${r.id===ref?.id?'selected':''}>${esc(r.label)}</option>`).join('')}</select>
          </label>
          <div class="trace-opening-grid">
            <label>${text('距参考墙面','Distance to wall')}<input id="op-position" type="number" min="0" step="${placementOnly?'.01':1}" value="${distanceValue(ref?.distance||0)}"></label>
            <label>${text('洞口宽','Width')}<input id="op-width" type="number" min="300" max="6000" value="${o.length}" ${placementOnly?'readonly':''}></label>
          </div>
        </fieldset>
        ${windowFields?`
          <fieldset class="trace-opening-fields">
            <legend>${text('窗类型','Window type')}</legend>
            <select id="op-type" aria-label="${text('窗类型','Window type')}">
              <option value="plain" ${!o.bay?'selected':''}>${text('普通窗','Standard window')}</option>
              <option value="recessed" ${o.bay?.type==='recessed'?'selected':''}>${text('正面窗飘窗（已有凹口）','Front-glazed bay (existing recess)')}</option>
              <option value="three-sided" ${o.bay&&o.bay.type!=='recessed'?'selected':''}>${text('三面玻璃飘窗（向外新增）','Three-sided bay (outward extension)')}</option>
            </select>
            <label id="op-bay-depth" ${o.bay?'':'hidden'}>${text('飘窗进深（mm）','Bay depth (mm)')}
              <input id="op-depth" type="number" min="${bayDepthRange.min}" max="${bayDepthRange.max}" value="${o.bay?.depth??600}">
            </label>
            <small id="op-bay-note" ${o.bay?.type==='recessed'?'':'hidden'}>${text('从窗所在墙内表面量到台面前沿。','Measure from the inside wall face to the front edge of the sill.')}</small>
          </fieldset>
          <fieldset class="trace-opening-fields">
            <legend>${text('窗高与标高（mm）','Window elevations (mm)')}</legend>
            <div class="trace-opening-grid trace-opening-heights">
              <label>${text('窗台高','Sill')}<input id="op-sill" type="number" value="${o.bay?.height??o.sill??900}"></label>
              <label>${text('窗高','Height')}<input id="op-height" type="number" min="100" value="${(o.bay?.head??o.head??2400)-(o.bay?.height??o.sill??900)}"></label>
              <label>${text('窗顶高','Head')}<input id="op-head" type="number" max="2800" value="${o.bay?.head??o.head??2400}"></label>
            </div>
            <small>${text('窗台、窗顶均从地面量起。修改窗台高时，窗高保持不变。','Sill and head are measured from the floor. Moving the sill keeps the window height.')}</small>
          </fieldset>`:sideField}
        <small class="trace-opening-note" ${readonly?'':'hidden'}>${placementOnly&&phase!=='design'
          ?text('确认原始结构后可移动洞口。','Confirm the original structure before moving openings.')
          :placementOnly&&w.kind==='n'
          ?text('用底部的「移洞口」调整位置。','Use Move opening in the canvas toolbar to change its position.')
          :text('结构已锁定。','Structure is locked.')}</small>
        <div class="trace-opening-actions" ${placementOnly&&readonly?'hidden':''}>
          <button class="btn" id="op-cancel">${reviewOpening?text('返回清单','Back to checklist'):text('取消预览','Cancel preview')}</button>
          <button class="btn primary" id="op-apply">${reviewOpening?text('应用并返回清单','Apply and return'):openingStep&&o.review&&draft.openings.some(other=>other.id!==o.id&&other.review)?text('确认并定位下一项','Confirm and find next'):text('确认修改','Apply changes')}</button>
        </div>`;
      if(openingStep)q('.trace-sidebar-fields').scrollTop=0;
      else properties.scrollIntoView({block:'nearest'});
      properties.querySelectorAll('input,select,#op-apply').forEach(el=>el.disabled=readonly);
      if(readonly&&preparation==='survey'&&o.review){
        q('#op-apply').hidden=true;
        const confirmExisting=document.createElement('button');
        confirmExisting.type='button';confirmExisting.className='btn primary';
        confirmExisting.id='op-confirm-existing';
        confirmExisting.textContent=openingStep?text('确认现有尺寸','Confirm existing dimensions'):text('确认现有尺寸并返回','Confirm existing dimensions and return');
        confirmExisting.onclick=()=>{checkpoint();delete o.review;if(openingStep)finishOpeningReview(true);else q('#trace-finish').click();};
        q('#op-apply').before(confirmExisting);
        properties.querySelector('.trace-opening-note').textContent=text('可确认现有门窗尺寸。需要修改锁定洞口时，请回到拆改方案重新核对原始结构。','You can confirm the existing opening dimensions. To change a locked opening, revisit the original structure in Structure changes.');
      }
      const read=()=>{
        if(readonly)throw Error('原始结构已锁定');
        const ids=['op-position','op-width',...(windowFields?['op-sill','op-height','op-head',...(q('#op-type').value==='plain'?[]:['op-depth'])]:[])];
        if(ids.some(id=>q('#'+id).value.trim()===''))throw Error('请输入完整尺寸');
        const width=placementOnly?o.length:Number(q('#op-width').value);
        const values=FurnishDraft.openingPlacement(base,o.id,q('#op-reference').value,Number(q('#op-position').value),width);
        if(placementOnly){
          const next=FurnishDraft.moveOpening(base,o.id,values.t,values.reference);
          FurnishProject.assertStructure(baseline,next);
          return next;
        }
        if(windowFields){
          const height=Number(q('#op-height').value);
          if(!Number.isFinite(height)||height<100)throw Error('窗高至少100 mm');
          values.sill=Number(q('#op-sill').value);values.head=values.sill+height;
          values.bay=q('#op-type').value==='plain'?undefined:{type:q('#op-type').value,depth:Number(q('#op-depth').value),height:values.sill,head:values.head};
        }
        if(sideField)values.side=Number(q('#op-side').value);
        const next=FurnishDraft.editOpening(base,o.id,values);
        if(phase==='design')FurnishProject.assertStructure(baseline,next);
        return next;
      };
      const preview=()=>{try{pendingOpening={next:read(),before:base};render();report('尺寸预览中 · 确认修改后记录，取消可恢复。');}catch(err){pendingOpening=null;render();report('未应用：'+openingError(err),true);}};
      for(const input of properties.querySelectorAll('input'))input.oninput=preview;
      if(windowFields){
        linkWindowHeightInputs(q('#op-sill'),q('#op-height'),q('#op-head'));
        const type=q('#op-type');
        type.onchange=()=>{
          q('#op-bay-depth').hidden=type.value==='plain';
          q('#op-bay-note').hidden=type.value!=='recessed';
          preview();
        };
      }
      q('#op-reference').onchange=()=>{const ref=FurnishDraft.openingReferences(pendingOpening?.next||base,o.id).find(r=>r.id===q('#op-reference').value);if(ref)q('#op-position').value=String(distanceValue(ref.distance));preview();};
      if(sideField)q('#op-side').onchange=preview;
      q('#op-apply').onclick=()=>{
        try{
          const next=read();
          pendingOpening=null;checkpoint();draft=next;
          if(reviewOpening){q('#trace-finish').disabled=false;q('#trace-finish').click();return;}
          if(placementOnly){
            openingProperties();
            report(text('洞口位置已更新。','Opening position updated.'));
          }else finishOpeningReview(!!o.review);
        }catch(err){report('未应用：'+openingError(err),true);}
      };
      q('#op-cancel').onclick=()=>{if(reviewOpening)close();else{pendingOpening=null;openingProperties();}};
      if(openingStep&&o.review)openingApproval.append(properties.querySelector('.trace-opening-actions'));
      render();
    }
    function showWallPanel(options){
      const panel=q('#trace-properties');panel.hidden=false;panel.innerHTML='<div style="width:100%">'+options.body+'<button class="btn primary" id="wp-apply">'+text('应用墙属性','Apply wall properties')+'</button><button class="btn" id="wp-close">'+text('取消选择','Clear selection')+'</button></div>';
      const action=options.actions.find(a=>a.fn);q('#wp-apply').hidden=!action;q('#wp-apply').onclick=()=>{if(action.fn()!==false){const w=draft.walls.find(w=>w.id===selectedWall);if(w)wallProperties(w);}};
      q('#wp-close').onclick=()=>{selectedWall=null;selectedWalls=[];render();};
    }
    function wallProperties(w,details=false){selectedWall=w.id;if(!selectedWalls.includes(w.id))selectedWalls=[w.id];render();
      const length=Math.hypot(w.a[0]-w.b[0],w.a[1]-w.b[1])*draft.scale;
      if(changesStep&&!details){
        const kinds={n:text('非承重','Partition'),b:text('承重','Bearing'),e:text('外墙','Exterior'),low:text('矮墙','Low wall')};
        showWallPanel({body:`${phase==='design'&&w.kind==='n'?`<button class="btn" id="wp-details">${text('编辑非承重墙属性','Edit partition')}</button>`:''}
          <dl class="trace-wall-summary">
            <div><dt>${text('墙类型','Wall type')}</dt><dd>${kinds[w.kind]}</dd></div>
            <div><dt>${text('长度','Length')}</dt><dd data-wall-summary-length>${length.toFixed(2)} mm</dd></div>
            <div><dt>${text('墙厚','Thickness')}</dt><dd>${w.thickness} mm</dd></div>
          </dl>`,actions:[]});
        const details=q('#wp-details');
        if(details){
          details.onclick=()=>wallProperties(w,true);
          const distance=document.createElement('button');
          distance.className='btn';distance.id='wall-net-edit';
          distance.textContent=text('编辑墙间净距','Edit net wall distance');
          details.after(distance);
          distance.onclick=()=>FurnishWorkflowTools.netDistance({draft,phase,baseline},w.id,next=>{
            checkpoint();draft=next;wallProperties(draft.walls.find(item=>item.id===w.id));
          });
        }
        return;
      }
      const readOnly=phase==='design'&&['b','e'].includes(w.kind),h=w.a[1]===w.b[1];
      showWallPanel({title:text('墙体属性','Wall properties'),body:`<p>${readOnly?text('结构已锁定，只能查看。','Structure locked; read-only.'):text('坐标相对于描图画布，单位 mm。正交墙保持原方向；移动后请检查墙线闭合。','Coordinates are relative to the tracing canvas, in mm. Check junctions after moving.')}</p><label>${text('墙类型','Wall type')} <select id="wp-kind" ${readOnly?'disabled':''}>${[['n',text('非承重','Partition')],['b',text('承重','Bearing')],['e',text('外墙','Exterior')],['low',text('矮墙','Low wall')]].map(([v,n])=>`<option value="${v}" ${v===w.kind?'selected':''}>${n}</option>`).join('')}</select></label><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">${[['x',text('起点 X','Start X'),w.a[0]*draft.scale],['y',text('起点 Y','Start Y'),w.a[1]*draft.scale],['length',text('长度','Length'),length],['thickness',text('墙厚','Thickness'),w.thickness]].map(([id,n,v])=>`<label>${n} (mm) <input id="wp-${id}" type="number" ${id==='length'?'min="50" step="0.01"':''} value="${v.toFixed(2)}" ${readOnly?'disabled':''}></label>`).join('')}</div><p id="wp-error" role="alert" class="trace-error"></p>`,actions:[{label:text('关闭','Close')},...(!readOnly?[{label:text('应用墙属性','Apply wall properties'),cls:'primary',fn:()=>{try{const x=Number($('#wp-x').value)/draft.scale,y=Number($('#wp-y').value)/draft.scale,len=Number($('#wp-length').value)/draft.scale,thickness=Number($('#wp-thickness').value),kind=$('#wp-kind').value;if(phase==='design'&&kind!=='n')throw Error(text('装修阶段只能新增／调整非承重墙。','Only partitions can be changed in design mode.'));if(!Number.isFinite(len)||len*draft.scale<FurnishDraft.minWallLength-1e-6)throw Error(text('墙长至少 50 mm。','Wall length must be at least 50 mm.'));const sign=h?Math.sign(w.b[0]-w.a[0]):Math.sign(w.b[1]-w.a[1]),next=copy(draft),wall=next.walls.find(v=>v.id===w.id);Object.assign(wall,{a:[x,y],b:h?[x+len*sign,y]:[x,y+len*sign],thickness,kind});FurnishDraft.validate(next);const fitted=next.zones?.length?FurnishDraft.fitZonesToWalls(next):next;if(phase==='design')FurnishProject.assertStructure(baseline,fitted);checkpoint();draft=fitted;render();return true;}catch(e){$('#wp-error').textContent=e.message;return false;}}}]:[])]});wallBatchPanel(w);
    }
    function wallBatchPanel(w){
      const members=draft.walls.filter(v=>selectedWalls.includes(v.id)),allLocked=members.some(v=>phase==='design'&&v.kind!=='n');
      q('#trace-properties').insertAdjacentHTML('beforeend',`<div style="width:100%;border-top:1px solid var(--line);padding-top:8px"><b>已选 ${members.length} 段墙</b> · Shift+点击追加墙段 · 虚线为中心线，填充边界为实际墙面。<button class="btn" id="wp-group-select" ${w.group?'':'disabled'}>选择整组折墙</button><button class="btn" id="wp-group-create">将所选墙段编组</button><button class="btn" id="wp-group-clear" ${w.group?'':'disabled'}>取消所选编组</button><label>批量墙厚 mm <input id="wp-batch-thickness" type="number" min="60" max="600" value="${w.thickness}"></label><button class="btn" id="wp-batch-apply" ${allLocked?'disabled':''}>应用到所选墙段</button><small>${allLocked?'所选包含已锁定承重／外墙，不能批量改厚。':'改变墙厚以中心线为基准向两侧展开，位置不变，净面积同步重算。'}</small></div>`);
      q('#wp-group-select').onclick=()=>{selectedWalls=draft.walls.filter(v=>v.group===w.group).map(v=>v.id);wallProperties(w);};
      const apply=values=>{try{const next=FurnishDraft.batchWalls(draft,selectedWalls,values);if(phase==='design')FurnishProject.assertStructure(baseline,next);checkpoint();draft=next;wallProperties(draft.walls.find(v=>v.id===w.id));}catch(e){q('#wp-error').textContent=e.message;}};
      q('#wp-group-create').onclick=()=>apply({group:'wall_group_'+uid()});q('#wp-group-clear').onclick=()=>apply({group:''});q('#wp-batch-apply').onclick=()=>apply({thickness:Number(q('#wp-batch-thickness').value)});
    }
    function unlockOriginal(){
      phase='survey';baseline=null;revisingOriginal=true;past=[];future=[];dirty=true;
      setMode(changesStep?'select':'properties');
      report(changesStep
        ?text('原始结构已解锁。可返回「导入图纸」核对墙体资料。','Original structure unlocked. Return to Import drawing to review the wall data.')
        :text('原始结构已解锁，可修改墙体与门窗。修改后重新确认并保存。','Original structure unlocked. Correct the walls and openings, then confirm and save.'));
    }
    q('#trace-unlock').onclick=()=>{
      if(!preparation){
        if(confirm(text('解锁用于修正原始结构资料，会重新建立结构基线。保留当前墙体、门窗和家具，无需重新导入；保存后旧撤销历史清空。确认修改后请重新锁定。继续？','Unlock to correct the original structure and rebuild its baseline?')))unlockOriginal();
        return;
      }
      const button=q('#trace-unlock');
      if(button.dataset.confirmUnlock){
        delete button.dataset.confirmUnlock;
        button.textContent=text('解锁并重新核对','Unlock original for correction');
        unlockOriginal();
        return;
      }
      button.dataset.confirmUnlock='true';
      button.textContent=text('确认解锁','Confirm unlock');
      report(text('更正原始结构时需重新锁定基线。保存后会清空旧撤销记录。','Corrections require confirming a new original baseline. Saving clears the undo history.'));
    };
    q('#trace-confirm').onclick=()=>{if(!original||dirty)return report(text('请先保存户型，再确认原始结构。','Save the floor plan before locking the original structure.'),true);if(boundaryBase)return report('请先应用或取消边界预览。',true);if(pendingOpening)return report('请先确认或取消门窗预览。',true);try{const checked=cachedBuild(draft);if(!preparation&&!confirm(text(`确认原始结构：${checked.rooms.filter(r=>r.counted!==false).length} 个房间，净面积 ${checked.rooms.filter(r=>r.counted!==false).reduce((n,r)=>n+FurnishProject.area(r.poly),0).toFixed(2)} m²，${draft.walls.length} 段墙，${draft.openings.length} 处门窗。已核对尺寸、逐墙分类及已有门窗？确认后承重／外墙锁定；保存与确认是两个步骤。`, 'Verify dimensions, wall types and existing openings. Confirmation locks bearing/exterior walls; saving is a separate step.')))return;baseline=copy(draft);phase='design';past=[];future=[];finish(true);}catch(e){report(text('无法确认：','Cannot confirm: ')+e.message,true);}};
    function close({advance=false,target}={}){
      dismissDxfPreview?.();
      delete app.dataset.preparationEditor;
      delete app.dataset.preparationDraft;
      demolitionResize?.disconnect();
      roomMergeResize?.disconnect();
      cancelMove();planCache.clear();document.removeEventListener('keydown',key,true);
      closeButton.remove();toolbar.remove();work.remove();unmount();
      app.classList.remove('editing-floorplan','trace-opening-review','trace-room-review','trace-choosing-source');
      inactive.forEach(el=>el.inert=false);
      if(reopenLayers)FurnishObservationLayers.open();
      syncPaneBtns();editing=false;switchPreparation=undefined;
      if(!is3D())applyView();
      onClose?.({advance,target,step:editorStep});
      if(returnFocus?.getClientRects().length) returnFocus.focus({preventScroll:true});
      else if(!document.activeElement?.closest('aside.right'))$('.project-stages [aria-current="step"]')?.focus({preventScroll:true});
    }
    let exitPrompt=null;
    function requestExit(next,{switchingStep=false,resume}={}){
      cancelMove();
      if(demolition&&switchingStep)return report('请先确认或取消拆墙预览。',true);
      if(demolition){demolition=null;render();}
      if(!dirty&&!boundaryBase&&!pendingOpening&&!areaPoints.length){next();return;}
      if(exitPrompt)return;
      const prompt=exitPrompt=document.createElement('section');prompt.id='trace-exit-prompt';prompt.className='trace-exit-prompt';prompt.setAttribute('role','region');prompt.setAttribute('aria-label','退出编辑');
      prompt.innerHTML='<div><b>还有未保存的修改</b><p>继续编辑可保留当前修改；放弃后返回上次保存的布局。</p></div><button class="btn primary" id="trace-exit-continue">继续编辑</button><button class="btn danger" id="trace-exit-discard">放弃修改并退出</button>';
      q('.trace-bottom').before(prompt);
      const continueEditing=q('#trace-exit-continue'),discard=q('#trace-exit-discard');
      const removePrompt=()=>{prompt.remove();exitPrompt=null;};
      continueEditing.onclick=()=>{removePrompt();if(resume)resume();else canvas.focus();};
      discard.onclick=()=>next();
      if(switchingStep){
        prompt.setAttribute('aria-label',text('切换步骤','Switch steps'));
        discard.textContent=text('放弃修改并切换','Discard changes and switch');
        if(guided&&!boundaryBase&&!pendingOpening&&!areaPoints.length){
          const saveButton=document.createElement('button');
          saveButton.type='button';saveButton.id='trace-exit-save';saveButton.className='btn';
          saveButton.textContent=text('保存并切换','Save and switch');
          saveButton.onclick=()=>{removePrompt();if(finish(false))next();};
          discard.before(saveButton);
        }
      }
      continueEditing.focus();
    }
    function cancel(){if(loading)return;if(reviewOpening||focusRoom||choosingSource())close();else requestExit(close);}
    closeButton.onclick=q('#trace-setup-cancel').onclick=cancel;
    q('#trace-setup-dxf').onclick=()=>{if(!loading)q('#trace-dxf-file').click();};
    q('#trace-setup-image').onclick=()=>{if(!loading)q('#trace-file').click();};
    function setPreparationEditorStep(step){
      editorStep=step;
      openingStep=step==='survey';
      app.dataset.preparationEditor=step;
      q('#trace-title').textContent=stepTitles[step];
      configurePreparationTools();
      window.FurnishDesignUI?.renderProjectFlow();
    }
    function hasEditableDrawing(){
      if(!draft.scale||draft.walls.length<4)return false;
      try{return !!cachedBuild(draft).walls.length;}catch{return false;}
    }
    if(usePreparationTools)switchPreparation=step=>{
      if(loading||choosingLocation||exitPrompt||!$('#dlg').hidden||step===app.dataset.preparationEditor)return;
      const inDrawingEditor=['drawing','survey'].includes(editorStep);
      if(step==='survey'&&inDrawingEditor&&hasEditableDrawing()){
        const progress=FurnishProject.projectPreparation(PLAN,{...state,architecture:{...originalArch,draft,baseline}});
        if(!progress.required||progress.done.compare){
          const restoreDoorEditor=dxfReturnStep==='survey';
          if(readDxfPreview)parkedDxfPreview=readDxfPreview();
          dismissDxfPreview?.();
          setPreparationEditorStep('survey');
          if(restoreDoorEditor)render();
          else setMode('select');
          return;
        }
      }
      if(step==='drawing'&&inDrawingEditor){
        if(parkedDxfPreview||draft.source==='dxf'&&draft.sourceDXF){void importDXF();return;}
        setPreparationEditorStep('drawing');
        setMode(choosingSource()||!draft.scale?'calibrate':'select');
        return;
      }
      const resumePreview=!!dismissDxfPreview;
      const previousStep=dxfReturnStep;
      if(readDxfPreview)parkedDxfPreview=readDxfPreview();
      dismissDxfPreview?.();
      if(previousStep&&previousStep!==editorStep)setPreparationEditorStep(previousStep);
      render();
      requestExit(()=>close({target:step}),{switchingStep:true,resume:resumePreview?()=>void importDXF():null});
    };
    q('#trace-setup-help').onclick=()=>q('#trace-templates').click();
    q('#trace-new').onclick=()=>requestExit(()=>{close();openEditor(true);});
    q('#trace-name').oninput=()=>{dirty=true;render();};
    q('#trace-upload').onclick=()=>q('#trace-file').click();
    q('#trace-file').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';if(!file||loading)return;
      if(preparation==='new')setPreparationEditorStep('drawing');
      if(!['image/png','image/jpeg','image/webp','application/pdf'].includes(file.type)&&!file.name.toLowerCase().endsWith('.pdf')||file.size>20e6)return report(text('支持 PNG/JPG/WebP/PDF，原图最大 20MB。','PNG/JPG/WebP only; maximum source size 20 MB.'),true);
      if(hasBearing())return locked();
      if(draft.walls.length&&!confirm(text('更换底图会清除本次校准、墙体与门窗。继续？','Replacing the image clears calibration, walls and openings. Continue?')))return;
      loading=true;q('#trace-finish').disabled=true;report(text('正在读取图片…','Loading image…'));
      let pdfDocument=null,pdfTask=null,source=file;
      if(file.type==='application/pdf'||file.name.toLowerCase().endsWith('.pdf')){
        try{
          if(location.protocol==='file:')throw Error(text('PDF 导入请通过本地服务打开页面（如当前 127.0.0.1）；图片和 DXF 可直接离线打开。','Open via a local server for PDF imports; images and DXF also work from local files.'));
          const pdfjs=await import('../../vendor/pdfjs/pdf.js');pdfjs.GlobalWorkerOptions.workerSrc='./vendor/pdfjs/pdf.worker.js';
          pdfTask=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,cMapUrl:new URL('./vendor/pdfjs/cmaps/',location.href).href,cMapPacked:true,standardFontDataUrl:new URL('./vendor/pdfjs/standard_fonts/',location.href).href,wasmUrl:new URL('./vendor/pdfjs/wasm/',location.href).href});pdfDocument=await pdfTask.promise;
          let pageNumber=1;if(pdfDocument.numPages>1){const answer=prompt(text('PDF 共 '+pdfDocument.numPages+' 页，请选择户型页码：','PDF has '+pdfDocument.numPages+' pages. Select page:'),'1');if(answer===null){await pdfTask.destroy();loading=false;q('#trace-finish').disabled=false;return;}pageNumber=Number(answer);if(!Number.isInteger(pageNumber)||pageNumber<1||pageNumber>pdfDocument.numPages)throw Error('PDF 页码无效');}
          const page=await pdfDocument.getPage(pageNumber),initial=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(2,1600/Math.max(initial.width,initial.height))}),cv=document.createElement('canvas');cv.width=Math.ceil(viewport.width);cv.height=Math.ceil(viewport.height);await page.render({canvasContext:cv.getContext('2d'),viewport,background:'rgb(255,255,255)'}).promise;source=await new Promise(resolve=>cv.toBlob(resolve,'image/png'));if(!source)throw Error('PDF 页面渲染失败');await pdfTask.destroy();pdfDocument=null;
        }catch(error){await pdfTask?.destroy();loading=false;q('#trace-finish').disabled=false;return report(text('PDF 读取失败：','PDF import failed: ')+error.message,true);}
      }
      const url=URL.createObjectURL(source);
      try{
        const image=new Image();image.src=url;await image.decode();if(!work.isConnected)return;
        if(image.naturalWidth*image.naturalHeight>80000000)throw new Error('Image too large');
        const ratio=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight)),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(image.naturalWidth*ratio));cv.height=Math.max(1,Math.round(image.naturalHeight*ratio));
        const ctx=cv.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(image,0,0,cv.width,cv.height);
        let data=cv.toDataURL('image/jpeg',.8);if(data.length>1000000)data=cv.toDataURL('image/jpeg',.5);if(data.length>1000000)throw new Error('Image too large');
        dismissDxfPreview?.();
        parkedDxfPreview=undefined;
        checkpoint();Object.assign(draft,{width:cv.width,height:cv.height,image:data,source:'image',scale:0,walls:[],openings:[]});delete draft.calibration;delete draft.sourceDXF;delete draft.sourceDXFSettings;setCanvasView([0,0,draft.width,draft.height],0);setMode('calibrate');
        if(replaceDrawing){replaceDrawing.open=false;fitDrawing();}
        canvas.focus();
      }catch(err){report(text('图片读取失败，请换用较小的有效图片。','Could not load image; try a smaller valid image.'),true);}finally{URL.revokeObjectURL(url);loading=false;q('#trace-finish').disabled=false;}
    };
    q('#trace-dxf').onclick=()=>q('#trace-dxf-file').click();
    q('#trace-dxf-file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(file&&!loading)await importDXF(file);};
    q('#trace-templates').onclick=()=>{
      openDialog({title:text('DXF 模板与绘图规范','DXF templates & drawing guide'),wide:true,body:`<p>综合示例合并了多墙厚、连续折墙、普通窗和飘窗参考线，单位为毫米。导入墙层后应识别 <b>12 段墙、3 个房间，净面积 21.5912 m²</b>。承重分类仅为演示，需按自己的结构资料核对。</p><ol><li>使用二维正交中心线；支持 LINE、无弧段的 LWPOLYLINE／POLYLINE。外轮廓闭合，隔墙接到中心线，不为门窗断开墙线。弧墙、斜墙、三维实体及块 INSERT 不能直接作为墙导入。</li><li>图层后缀预填墙厚：承重 200、外墙 240、非承重 100／120 mm。可按图层调整，墙属性可逐段或批量修改，允许 60–600 mm。</li><li>中间 100 mm 折墙是一条包含 3 段的多段线；导入后选任一段，再点“选择整组折墙”。各段保留独立坐标、长度和墙厚；拐角按实际墙面连接，120 mm 支墙与它形成 T 形交接。</li><li>下侧外墙包含宽 1200、进深 600 mm 的落地外凸折形，属于真实外轮廓，计入净面积；整条外墙多段线保留编组。请勿把这种外凸轮廓当作抬高飘窗。</li><li>普通窗参考宽 1200 mm，位于 CAD 顶墙 X=1000–2200。导入后点“窗”、设宽 1200，再在顶墙 X=1600 处定位。窗台高度可在主画布窗属性调整，窗顶默认 2400 mm。</li><li>抬高飘窗参考洞宽 1600、外凸 600 mm，位于顶墙 X=3600–5200。只在完整基墙上补录 1600 mm 窗洞；外凸辅助线不自动生成实体；导入后可选“飘窗”，设洞宽1600、进深600、台高450毫米，在顶墙X=4400处录入独立窗台和三面窗，窗台不计使用面积。</li><li>蓝色 FURNISH_WINDOW_GUIDE、青色 FURNISH_BAY_GUIDE 和 FURNISH_ANNOTATION 为辅助图层，导入时不选。CAD 中可查看这些线和说明；导入预览只显示选中的墙线，不会自动生成门窗。</li></ol><p>下载和直接加载使用同一份标准 ASCII DXF。加载后仍需核对单位、图层、修复预览及房间结果。空白模板需先在 CAD 中绘墙，不能直接生成房间。</p>`,actions:[{label:text('关闭','Close')},{label:text('下载综合示例','Download complete example'),href:'templates/furnish-template-complete.dxf',download:'furnish-template-complete.dxf'},{label:text('下载空白模板','Download blank'),href:'templates/furnish-template-blank.dxf',download:'furnish-template-blank.dxf'},{label:text('直接加载综合示例并检查','Load complete example & check'),cls:'primary',fn:()=>{setTimeout(()=>importDXF(new File([FurnishTemplates.complete],'furnish-template-complete.dxf')),0);}}]});
    };
    async function supplementDXF(raw,onAppend){
      try{
        const parsed=FurnishDXF.parse(raw),layers=parsed.inventory||parsed.layers;
        let candidate=null;
        openDialog({title:'DXF 图层补导入',wide:true,body:`<p>复用首次导入的坐标与当前标定，只追加梁及水气点位。墙、门窗、功能区和家具保持现状。已导入的相同实体不会重复添加。</p><div class="project-grid">${layers.map((l,i)=>`<label>${esc(l.name)} <select data-append-layer="${i}"><option value="">不追加</option><option value="beam">房梁</option>${['drain','gas'].includes(FurnishDXF.layerRole(l.name).role)?'<option value="service">水气点位</option>':''}</select></label>`).join('')}</div><button class="btn" id="dxf-append-preview">预览追加</button><p id="dxf-append-result" role="status"></p><svg id="dxf-append-svg" style="width:100%;height:280px"></svg>`,actions:[{label:'取消'},{label:'重新选择 DXF 文件',fn:()=>{supplementFile.click();return false;}},{label:'确认追加到户型草稿',cls:'primary',fn:()=>{if(!candidate)$('#dxf-append-preview').click();if(!candidate){$('#dxf-append-result').focus();return false;}checkpoint();draft=candidate;onAppend?.();box=[0,0,draft.width,draft.height];render();return true;}}]});
        document.querySelectorAll('[data-append-layer]').forEach(s=>s.onchange=()=>{candidate=null;$('#dxf-append-result').textContent='选择已变化，请重新预览';$('#dxf-append-svg').innerHTML='';});
        $('#dxf-append-preview').onclick=()=>{
          candidate=null;
          try{
            const beamLayers=[],serviceLayers=[];
            document.querySelectorAll('[data-append-layer]').forEach(s=>{if(s.value)(s.value==='beam'?beamLayers:serviceLayers).push(layers[Number(s.dataset.appendLayer)].name);});
            if(!beamLayers.length&&!serviceLayers.length)throw Error('请先选择要追加的图层');
            candidate=FurnishDXFOutline.append(draft,parsed,{beamLayers,serviceLayers});candidate.sourceDXF=raw;
            $('#dxf-append-result').textContent=`新增 ${(candidate.beams?.length||0)-(draft.beams?.length||0)} 根梁、${(candidate.markers?.length||0)-(draft.markers?.length||0)} 处点位。确认后还需点击编辑器底部保存按钮。`;
            const svg=$('#dxf-append-svg');svg.setAttribute('viewBox',`0 0 ${draft.width} ${draft.height}`);
            svg.innerHTML=draft.walls.map(w=>`<line x1="${w.a[0]}" y1="${w.a[1]}" x2="${w.b[0]}" y2="${w.b[1]}" stroke="#888" stroke-width="${w.thickness/draft.scale}"/>`).join('')+state.furniture.map(f=>`<rect x="${(f.cx-f.w/2)/draft.scale}" y="${(f.cy-f.d/2)/draft.scale}" width="${f.w/draft.scale}" height="${f.d/draft.scale}" transform="rotate(${f.rot||0} ${f.cx/draft.scale} ${f.cy/draft.scale})" fill="#b7cedb" opacity=".6"/>`).join('')+(candidate.beams||[]).map(b=>`<polygon points="${b.poly.map(p=>p.join(',')).join(' ')}" fill="#9467bd" fill-opacity="0.22" stroke="#9467bd" stroke-width="2" vector-effect="non-scaling-stroke"/>`).join('')+(candidate.markers||[]).map(m=>`<circle cx="${m.at[0]}" cy="${m.at[1]}" r="${FurnishDraft.serviceDiameter(m)/2/draft.scale}" fill="${m.kind==='gas'?'#c35b20':'#087c9c'}"/>`).join('');
          }catch(e){candidate=null;$('#dxf-append-result').textContent=e.message;}
        };
      }catch(e){report(e.message,true);}
    }
    function serviceDialog(id){
      const m=draft.markers?.find(v=>v.id===id);if(!m)return;
      openDialog({title:'水气管道位置与直径',body:`<p>${esc(m.name)} · 坐标相对户型画布左上角，单位 mm。竖管从地面贯穿所在空间净高。</p><div class="project-grid"><label>X 坐标 mm <input id="service-x" type="number" value="${m.at[0]*draft.scale}"></label><label>Y 坐标 mm <input id="service-y" type="number" value="${m.at[1]*draft.scale}"></label><label>直径 mm <input id="service-diameter" type="number" min="10" max="2000" value="${FurnishDraft.serviceDiameter(m)}"></label></div><p id="service-error" role="alert"></p>`,actions:[{label:'取消'},{label:'确认修改',cls:'primary',fn:()=>{try{const inputs=['service-x','service-y','service-diameter'].map(id=>$('#'+id).value);if(inputs.some(v=>v.trim()===''))throw Error('请输入完整坐标与直径');const next=FurnishDraft.editService(draft,m.id,...inputs.map(Number));checkpoint();draft=next;render();return true;}catch(e){$('#service-error').textContent=e.message;return false;}}}]});
    }
    function locateNextPendingBeam(){
      if(!heightStep)return false;
      const [next]=FurnishProject.pendingBeams(draft,editorCeilingHeight());
      if(!next)return false;
      const [left,top,right,bottom]=bbox(next.poly);
      const span=Math.max((right-left)*1.6,(bottom-top)*1.6,Math.min(draft.width,draft.height)*.4);
      setCanvasView([(left+right-span)/2,(top+bottom-span)/2,span,span]);
      beamProperties(next.id);
      q('#trace-beam-bottom').focus({preventScroll:true});
      return true;
    }
    function beamProperties(id){
      const beam=draft.beams?.find(b=>b.id===id),roof=editorCeilingHeight();
      if(!beam){selectedBeam=null;render();return;}
      const v=FurnishDraft.beamVertical(beam,roof),known=v&&!v.assumed;
      selectedOpening=selectedWall=regionFocus=null;selectedWalls=[];
      selectedBeam=id;
      beamTopUsesDefault=heightStep&&!known;
      const panel=q('#trace-properties');
      panel.innerHTML=`<strong>${esc(beam.name)}</strong><label>梁底离地（mm）<input id="trace-beam-bottom" type="number" min="0" step="any" value="${known?v.bottom:''}"></label><label>梁顶离地（mm）<input id="trace-beam-top" type="number" min="1" step="any" value="${beamTopUsesDefault?roof:known?v.top:''}"></label><button type="button" class="btn primary" id="trace-beam-apply">应用梁高</button><p class="trace-error" role="alert"></p>`;
      q('#trace-beam-top').oninput=()=>{beamTopUsesDefault=false;};
      q('#trace-beam-apply').onclick=()=>{
        try{
          const height=editorCeilingHeight();
          if(heightStep&&enteredHeight()===undefined)throw Error(text('请输入有效的层高。','Enter a valid clear ceiling height.'));
          const bottom=q('#trace-beam-bottom').valueAsNumber,top=q('#trace-beam-top').valueAsNumber;
          const next=FurnishDraft.editBeam(draft,id,bottom,top);
          FurnishProject.validateBeamCeiling({...state,architecture:{draft:next}},height);
          checkpoint();draft=next;
        }catch(error){panel.querySelector('[role="alert"]').textContent=error.message;return;}
        if(heightStep&&!savePreparationProgress())return;
        if(!locateNextPendingBeam())beamProperties(id);
      };
      render();
    }
    function beamDialog(id){
      const b=draft.beams?.find(v=>v.id===id);if(!b)return;const roof=FurnishProject.ceilingHeight(state),v=FurnishDraft.beamVertical(b,roof),attached=b.ceilingThickness!==undefined||!FurnishDraft.beamVertical(b);
      openDialog({title:'房梁厚度与离地距离',body:`<p>${esc(b.name)} · ${esc(b.id)}</p><label><input id="beam-follow-roof" type="checkbox" ${attached?'checked':''}> 顶部贴房顶，跟随全屋层高 ${roof} mm</label><div class="project-grid"><label>梁厚 mm<input id="beam-thickness" type="number" min="1" max="20000" value="${v?v.top-v.bottom:FurnishDraft.beamDefaults.thickness}"></label><label>梁顶离地 mm<input id="beam-roof-top" type="number" min="1" max="20000" value="${v?.top??roof}"></label></div><p><output id="beam-bottom-distance"></output></p><p>未录入的梁默认厚度 ${FurnishDraft.beamDefaults.thickness} mm，仅为示意，需按实测调整。确认后还需保存户型。</p><p id="beam-editor-error" role="alert"></p>`,actions:[{label:'取消'},{label:'确认梁设置',cls:'primary',fn:()=>{try{const thickness=$('#beam-thickness').value.trim(),top=$('#beam-roof-top').value.trim();if(!thickness||!top)throw Error('请输入完整梁厚和梁顶高度');const next=$('#beam-follow-roof').checked?FurnishDraft.editCeilingBeam(draft,b.id,Number(thickness),roof):FurnishDraft.editBeam(draft,b.id,Number(top)-Number(thickness),Number(top));checkpoint();draft=next;render();return true;}catch(e){$('#beam-editor-error').textContent=e.message;return false;}}}]});
      const update=()=>{$('#beam-editor-error').textContent='';const follow=$('#beam-follow-roof').checked;$('#beam-roof-top').disabled=follow;if(follow)$('#beam-roof-top').value=String(roof);const thickness=Number($('#beam-thickness').value),top=Number($('#beam-roof-top').value);$('#beam-bottom-distance').textContent=Number.isFinite(thickness)&&thickness>0&&Number.isFinite(top)&&top>=thickness?`梁底面距地面 ${top-thickness} mm`:'梁厚须为正数且不超过梁顶离地高度';};
      ['beam-thickness','beam-roof-top'].forEach(id=>$('#'+id).oninput=update);$('#beam-follow-roof').onchange=update;update();
    }
    const beamButton=document.createElement('button');beamButton.className='btn';beamButton.id='trace-beams';beamButton.hidden=usePreparationTools;beamButton.textContent='房梁高度';q('#trace-dxf-file').after(beamButton);
    beamButton.onclick=()=>{openDialog({title:'编辑房梁',body:(draft.beams||[]).map(b=>{const v=FurnishDraft.beamVertical(b,FurnishProject.ceilingHeight(state));return `<button class="btn" data-edit-beam="${esc(b.id)}">${esc(b.name)} · ${esc(b.id)} · ${v?`梁底离地 ${v.bottom} mm`:'待核对'}</button>`;}).join('')||'<p>尚未导入房梁，请使用 DXF 图层补导入。</p>',actions:[{label:'关闭'}]});document.querySelectorAll('[data-edit-beam]').forEach(button=>button.onclick=()=>beamDialog(button.dataset.editBeam));};
    canvas.addEventListener('click',e=>{if(usePreparationTools||reviewOpening||focusRoom)return;const id=e.target.closest('[data-beam]')?.dataset.beam;if(id)beamDialog(id);});
    const serviceButton=document.createElement('button');serviceButton.className='btn';serviceButton.id='trace-services';serviceButton.textContent='水气管道';q('#trace-dxf-file').after(serviceButton);
    serviceButton.onclick=()=>{openDialog({title:'编辑水气管道',body:(draft.markers||[]).map(m=>`<button class="btn" data-edit-service="${esc(m.id)}">${esc(m.name)} · Ø${FurnishDraft.serviceDiameter(m)} mm</button>`).join('')||'<p>尚未导入水气点位。</p>',actions:[{label:'关闭'}]});document.querySelectorAll('[data-edit-service]').forEach(b=>b.onclick=()=>serviceDialog(b.dataset.editService));};
    canvas.addEventListener('click',e=>{if(openingStep||roomStep||reviewOpening||focusRoom)return;const id=e.target.closest('[data-service]')?.dataset.service;if(id)serviceDialog(id);});
    const supplementButton=document.createElement('button');supplementButton.className='btn';supplementButton.id='trace-dxf-supplement';supplementButton.textContent='DXF 图层补导入';q('#trace-dxf-file').after(supplementButton);
    const supplementFile=document.createElement('input');supplementFile.type='file';supplementFile.accept='.dxf';supplementFile.hidden=true;supplementFile.id='trace-dxf-supplement-file';supplementButton.after(supplementFile);
    supplementButton.onclick=()=>draft.sourceDXF?supplementDXF(draft.sourceDXF):supplementFile.click();
    supplementFile.onchange=async()=>{const f=supplementFile.files[0];supplementFile.value='';if(!f)return;if(f.size>20e6)return report('DXF 文件上限 20MB。',true);const bytes=await f.arrayBuffer();let raw=new TextDecoder('utf-8').decode(bytes);if(raw.includes('\ufffd'))raw=new TextDecoder('gb18030').decode(bytes);if(work.isConnected)await supplementDXF(raw);};
    const reviewDXFButton=document.createElement('button');
    reviewDXFButton.type='button';reviewDXFButton.className='btn';reviewDXFButton.id='trace-dxf-review';
    reviewDXFButton.textContent=text('返回 DXF 预览','Return to DXF preview');
    (usePreparationTools?q('[data-trace-group="import"]'):dxfUpload).before(reviewDXFButton);
    reviewDXFButton.onclick=()=>{if(!loading&&!boundaryBase&&!pendingOpening)void importDXF();};
    function editedSettings(settings,before,after){
      // Layer positions and entity serials can change when CAD rewrites the file.
      const fields={},segmentKinds={},outlineKinds={};
      for(const [key,value] of Object.entries(settings.fields)){
        if(key==='dxf-source-confirm')continue;
        const match=/^(dxf-(?:layer|kind|thickness|window|window-centerline|service)-)(\d+)$/.exec(key);
        if(!match){fields[key]=value;continue;}
        const list=match[1]==='dxf-service-'?'inventory':'layers';
        const name=before[list][match[2]]?.name,index=after[list].findIndex(layer=>layer.name===name);
        if(index>=0)fields[match[1]+index]=value;
      }
      if(before.unitCode!==after.unitCode)delete fields['dxf-unit'];
      const identity=r=>JSON.stringify([r.layer,r.type,r.closed,r.segments]);
      const previous=new Map();
      for(const record of before.records){
        const key=identity(record);
        previous.set(key,previous.has(key)?null:record.id);
      }
      for(const record of after.records){
        const id=previous.get(identity(record));
        if(id==null)continue;
        if(settings.outlineKinds[id])outlineKinds[record.id]=settings.outlineKinds[id];
        record.segments.forEach((_,i)=>{
          const kind=settings.segmentKinds[id+':'+i];
          if(kind)segmentKinds[record.id+':'+i]=kind;
        });
      }
      return {name:settings.name,fields,segmentKinds,outlineKinds};
    }
    async function importDXF(file,edit){
      if(cancelDxfPreview&&!file&&!edit)return;
      let previousPreview=dismissDxfPreview;
      const reopening=edit?.reopening??!file,previewOnly=reopening&&phase==='design';
      let saved=edit?.settings??(reopening?(parkedDxfPreview?.settings||draft.sourceDXFSettings):null);
      const returnStep=dxfReturnStep??editorStep,previewStage=usePreparationTools&&['drawing','survey'].includes(editorStep);
      const savedDrawing=reopening&&guided&&returnStep==='drawing';
      if(reopening&&!parkedDxfPreview&&!draft.sourceDXF)return;
      if(!reopening&&!edit){
        if(file.size>20e6)return report(text('DXF 文件上限 20MB。','DXF size limit: 20 MB.'),true);
        if(hasBearing())return locked();
        if(draft.walls.length&&!confirm(text('导入 DXF 会替换本次墙体和门窗。继续？','Import DXF and replace the current walls and openings?')))return;
      }
      const fileName=file?.name||saved?.name||`${draft.name}.dxf`;
      const defaultThickness=saved?.fields['dxf-default-thickness']??q('#trace-thickness').value;
      const defaultKind=saved?.fields['dxf-default-kind']??newWallKind();
      loading=true;q('#trace-finish').disabled=true;
      try{
        let raw=edit?.raw??parkedDxfPreview?.raw??draft.sourceDXF;
        if(file){
          const bytes=await file.arrayBuffer();
          raw=new TextDecoder('utf-8').decode(bytes);
          if(raw.includes('\ufffd'))raw=new TextDecoder('gb18030').decode(bytes);
        }
        const parsed=FurnishDXF.parse(raw);if(!work.isConnected)return;
        if(!parsed.layers.length)throw new Error(text('未找到墙线。空白模板需先在 CAD 中绘制闭合墙中心线，再导出 ASCII DXF（LINE / LWPOLYLINE / POLYLINE）上传。','No wall lines found. Draw closed wall centerlines in the blank template before exporting ASCII DXF and uploading.'));
        if(edit){
          saved=editedSettings(saved,edit.parsed,parsed);
          delete edit.parsed;
        }
        const options=[[1,'mm'],[10,'cm'],[1000,'m'],[25.4,'inch'],[304.8,'ft']];
        const roleLabel=role=>({beam:text('顶部房梁','Overhead beam'),wall:text('墙体候选','Wall candidate'),window:text('窗位参考','Window reference'),bay:text('飘窗参考','Bay reference'),door:text('门位参考','Door reference'),drain:text('下水点位','Drain point'),gas:text('燃气点位','Gas point'),reference:text('辅助参考','Reference'),unknown:text('用途待指定','Unclassified')})[role];
        const warningLabel=w=>{
          if(w.code==='overlapping-layers')return text(`「${w.layers.join('」与「')}」有 ${w.count} 对重合边。可能是同一墙轮廓的重复标注，需核对类型与几何。`,`Layers ${w.layers.join(' / ')} have ${w.count} overlapping edge pairs; verify duplicate profiles and classifications.`);
          if(w.code==='overlap-limit')return text('图纸较大，跨层重合检查达到上限；需人工核对剩余部分。','Cross-layer overlap inspection reached its limit; review remaining geometry manually.');
          if(w.code==='wall-profiles')return text(`「${w.layer}」有 ${w.count} 个疑似墙体轮廓，直接作为中心线可能把墙内部误认成房间。需转换中心线；复杂轮廓不能靠统一墙厚可靠转换。`,`Layer ${w.layer}: ${w.count} possible wall profiles; importing edges as centerlines can create false rooms. Complex profiles require manual conversion.`);
          if(w.code==='reference-as-wall')return text(`「${w.layer}」名称表示门窗或辅助参考。选为墙体不会生成门窗，需核对用途。`,`Layer ${w.layer} suggests openings/reference geometry. Selecting it as walls does not create openings.`);
          return text(`「${w.layer}」有 ${w.count} 个未转换的几何实体（圆、弧、块或填充等）。请确认其不属于需要导入的墙体。`,`Layer ${w.layer}: ${w.count} geometry entities will be omitted. Verify these are not required walls.`);
        };
        const layerIndices=new Map(parsed.layers.map((layer,index)=>[layer.name,index]));
        const records=new Map(parsed.records.map(record=>[String(record.id),record]));
        const windowLayersByName=new Set(parsed.layers.filter(layer=>FurnishDXF.layerRole(layer.name).role==='window').map(layer=>layer.name));
        const segmentKinds=new Map(Object.entries(saved?.segmentKinds||{})),outlineKinds=new Map(Object.entries(saved?.outlineKinds||{}));
        const geometryLayers=names=>names.map(name=>layerIndices.get(name)).filter(index=>index!==undefined).join(' ');
        const lineSVG=(line,color,opacity=1)=>`<line data-dxf-geometry="${geometryLayers(line.sourceLayers)}" data-dxf-parts="${line.sourceParts.join(' ')}" x1="${line.a[0]}" y1="${-line.a[1]}" x2="${line.b[0]}" y2="${-line.b[1]}" stroke="${color}" opacity="${opacity}" stroke-width="2" vector-effect="non-scaling-stroke"><title>${esc(line.sourceLayers.join(' / '))}</title></line>`;
        const segments=parsed.records.flatMap(r=>r.segments.map((s,index)=>({...s,layer:r.layer,sourceLayers:[r.layer],sourceParts:[r.id+':'+index]}))),limit=10000;
        function sourcePreview(layers,outlineMode){
          if(!segments.length)return;
          let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
          for(const s of segments)for(const p of [s.a,s.b]){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1]);}
          const pad=Math.max(x1-x0,y1-y0)*.04+1;
          const paths=segments.slice(0,limit).map(s=>{
            const role=FurnishDXF.layerRole(s.layer),part=s.sourceParts[0];
            const kind=outlineMode?outlineKinds.get(part.split(':')[0]):segmentKinds.get(part);
            const color=kind==='beam'?'#9467bd':(kind??role.kind)==='b'?'#222':['window','bay'].includes(role.role)?'#1674c4':'#a26b36';
            return lineSVG(s,color,layers.includes(s.layer)?1:.35);
          }).join('');
          dxf('#dxf-source-preview').innerHTML=`<svg role="img" aria-label="${text('DXF 原图图层预览','DXF source layers')}" viewBox="${x0-pad} ${-y1-pad} ${x1-x0+pad*2} ${y1-y0+pad*2}">${paths}</svg><small>${text('原图可解析线条：蓝色门窗参考，黑色承重候选，棕色其他；未选层淡显。预览不代表已生成墙体或门窗。','Source lines: blue window references, black bearing candidates, brown others; unselected layers faded. This is not a converted plan.')}${segments.length>limit?text(' 预览仅显示前 10000 段。',' Preview limited to 10000 segments.'):''}</small>`;
        }
        let candidate=null,repaired=null;
        const hasProfiles=FurnishDXF.inspect(parsed).layers.some(l=>l.role==='wall'&&l.profiles>0);
        const suggestOutlines=reopening?draft.importReport?.mode==='outlines':hasProfiles&&windowLayersByName.size>0;
        const friendly=error=>{
          const message=error.message;
          if(message.includes('thickness'))return text('请检查每个所选图层的墙厚（60–600 mm）；多墙厚双线转换暂不支持，请使用中心线模式。','Verify 60–600 mm layer thicknesses; mixed-thickness double lines are unsupported.');
          if(message.includes('No enclosed room'))return text('仍未找到闭合房间。请检查选中的图层；较大的门窗断口需手工补齐中心线。','No closed room found. Check layers; large door/window gaps need manual centerlines.');
          if(message.includes('diagonal')||message.includes('Diagonal'))return text('存在明显斜墙，超过轻微倾斜修复范围。请调整图层或手工修改。','Diagonal walls exceed the repair tolerance. Adjust layers or edit manually.');
          if(message.includes('Cannot safely repair'))return text('所选图层包含弧段或三维实体，当前不能可靠转换。','Selected layers contain curved or 3D entities that cannot be safely converted.')+' '+message;
          if(/3D|Non-planar/.test(message))return text('所选墙图层含非零 Z 高度或非平面实体。请在 CAD 中核对并导出 Z=0 的二维墙中心线。','Selected walls contain elevation/non-planar geometry. Export verified 2D centerlines at Z=0.');
          if(message.includes('Assign a wall type'))return text('请为已勾选的图层或其中的对象指定墙体类型。','Assign a default type to the checked layers or classify their objects individually.');
          if(message.includes('Select wall layers'))return text('请选择墙体图层。','Select wall layers.');
          if(message.includes('drawing units')||message.includes('Drawing units')||message.includes('DXF drawing units'))return text('请先确认图纸单位。','Choose drawing units first.');
          if(message.includes('Conflicting wall types'))return text('重合墙线被指定为不同墙类型。请检查原图的墙体轮廓与图层重叠；不能自动用非承重类型覆盖承重类型。','Coincident lines have conflicting wall types. Check overlapping layers and wall profiles; bearing classification cannot be silently overwritten.');
          if(message.includes('4–100'))return text('转换后需有 4–100 段墙中心线。轮廓边线可能超限，孤立承重墙也不能构成整套户型。请先整理中心线。','Conversion requires 4–100 wall centerlines. Profile edges may exceed the limit; isolated bearing walls do not form a complete plan.');
          return message;
        };
        function showImportError(error){
          const box=dxf('#dxf-error'),message=document.createElement('p');
          const missing=error.untypedLayers||[],conflict=error.overlappingWindow;
          message.setAttribute('role','alert');
          message.textContent=text('尚不能导入：','Cannot import yet: ')+(missing.length?
            text('以下图层还有未设置类型的对象。','These layers still have objects without a type.'):conflict?
              text(`窗洞 #${conflict.id} 与实墙轮廓重叠。请核对这处窗洞和墙线。`,`Window #${conflict.id} overlaps a filled wall profile. Check its outline against the wall.`):friendly(error));
          box.replaceChildren(message);
          if(conflict){
            const index=layerIndices.get(conflict.layer),button=document.createElement('button');
            button.type='button';button.className='btn';
            button.textContent=text(`定位窗洞 #${conflict.id}`,`Locate window #${conflict.id}`);
            button.onclick=()=>{
              showView(0);
              if(hiddenLayers.has(index))layerRows[index].querySelector('[data-dxf-layer-eye]').click();
              selectDxfLayer(index);
              picked={outline:true,key:String(conflict.id),indices:[index]};
              highlightGeometry();
              layerRows[index].scrollIntoView({block:'nearest'});
              propertyRows[index].scrollIntoView({block:'nearest'});
            };
            box.append(button);
          }
          if(!missing.length)return;
          const actions=document.createElement('div');
          actions.className='dxf-error-layers';
          for(const name of missing){
            const index=layerIndices.get(name);
            if(index===undefined)continue;
            const button=document.createElement('button');
            button.type='button';
            button.className='btn';
            button.textContent=name;
            button.onclick=()=>{
              selectDxfLayer(index);
              layerRows[index].scrollIntoView({block:'nearest'});
              propertyRows[index].scrollIntoView({block:'nearest'});
              propertyRows[index].querySelector('[data-dxf-kind]').focus({preventScroll:true});
            };
            actions.append(button);
          }
          if(actions.childElementCount)box.append(actions);
        }
        function previewRepair(){
          candidate=null;repaired=null;dxf('#dxf-error').textContent='';dxf('#dxf-report').textContent='';dxf('#dxf-preview').innerHTML='';
          downloadButton.disabled=importButton.disabled=true;
          try{
            const selectedLayers=[...layerPanel.querySelectorAll('[data-dxf-layer]:checked')].map(el=>parsed.layers[Number(el.dataset.dxfLayer)].name),mmPerUnit=Number(dxf('#dxf-unit').value);
            const enabled=dxf('#dxf-auto-repair').checked;
            const outlineMode=dxf('#dxf-mode').value==='outlines';
            const layers=outlineMode?selectedLayers.filter(name=>!windowLayersByName.has(name)):selectedLayers;
            sourcePreview(selectedLayers,outlineMode);
            const inspection=FurnishDXF.inspect(parsed,{layers,mmPerUnit});
            dxf('#dxf-diagnostics').textContent=inspection.warnings.map(warningLabel).join('\n');
            const needsReview=!outlineMode&&inspection.warnings.some(w=>w.code!=='wall-profiles'||!enabled||!dxf('#dxf-double').checked);
            dxf('#dxf-source-review').hidden=!needsReview;
            dxf('#dxf-gap').disabled=dxf('#dxf-angle').disabled=dxf('#dxf-double').disabled=!enabled||outlineMode;
            dxf('#dxf-auto-repair').disabled=outlineMode;
            dxf('#dxf-outline-options').hidden=!outlineMode;
            dxf('.dxf-repair-options').hidden=outlineMode;
            settings.classList.toggle('dxf-outline-mode',outlineMode);
            if(outlineMode)dxf('#dxf-diagnostics').textContent=text('轮廓模式按实际填充区域处理共享边，保留局部墙厚与端面。矩形窗位用于补齐基墙并生成窗洞。','Profile mode handles shared edges using the filled regions and retains local thickness and end faces. Rectangular window references create base walls and openings.');
            const layerThicknesses=Object.fromEntries(layers.map(l=>{const i=parsed.layers.findIndex(v=>v.name===l);return [l,Number(dxf('[data-dxf-thickness="'+i+'"]').value)];}));
            const layerKinds=Object.fromEntries(layers.map(l=>{const i=parsed.layers.findIndex(v=>v.name===l);return [l,dxf('[data-dxf-kind="'+i+'"]').value];}));
            const mapped=outlineMode?outlineKinds:segmentKinds;
            const sourceWithKinds=mapped.size?{...parsed,records:parsed.records.map(record=>{
              if(outlineMode)return mapped.has(String(record.id))?{...record,kind:mapped.get(String(record.id))}:record;
              return {...record,segments:record.segments.map((segment,index)=>{
                const kind=mapped.get(record.id+':'+index);
                return kind?{...segment,kind}:segment;
              })};
            })}:parsed;
            if(needsReview&&!dxf('#dxf-source-confirm').checked)throw new Error(text('请先核对图层诊断。墙体轮廓应先转换中心线；确认后才能继续尝试当前线条。','Review source diagnostics first. Convert wall profiles to centerlines before proceeding with these lines.'));
            if(outlineMode){
              const windowLayers=[...settings.querySelectorAll('[data-dxf-window]:checked')].map(el=>parsed.layers[Number(el.dataset.dxfWindow)].name);
              const serviceLayers=[...settings.querySelectorAll('[data-dxf-service]:checked')].map(el=>parsed.inventory[Number(el.dataset.dxfService)].name);
              dxf('#dxf-unconverted-layers').textContent=(parsed.inventory||[]).filter(l=>!parsed.layers.some(v=>v.name===l.name)).map(l=>`${l.name}: ${Object.entries(l.types).map(([k,v])=>`${k} × ${v}`).join(', ')} · ${serviceLayers.includes(l.name)?text('保留点位','points preserved'):text('未转换','omitted')}`).join('；');
              const beamLayers=layers.filter(l=>layerKinds[l]==='beam');
              const result=FurnishDXFOutline.convert(sourceWithKinds,{layers:layers.filter(l=>!beamLayers.includes(l)),beamLayers,mmPerUnit,layerKinds,windowLayers,serviceLayers,closeDoorGaps:dxf('#dxf-door-gaps').checked,windowSill:Number(dxf('#dxf-window-sill').value),windowHead:Number(dxf('#dxf-window-head').value),name:draftName()||fileName.replace(/\.dxf$/i,''),id:draft.id});
              const plan=cachedBuild(result.draft);candidate=result.draft;
              const t=candidate.sourceTransform,rectSVG=(r,color,sourceLayers,sourceParts=[])=>`<rect data-dxf-geometry="${geometryLayers(sourceLayers)}" data-dxf-parts="${sourceParts.join(' ')}" vector-effect="non-scaling-stroke" x="${r[0]}" y="${-r[3]}" width="${r[2]-r[0]}" height="${r[3]-r[1]}" fill="${color}" opacity=".75"/>`;
              dxf('#dxf-preview').innerHTML=`<svg role="img" aria-label="${text('轮廓转换与窗洞预览','Outline conversion and opening preview')}" viewBox="${t.x0-t.pad} ${-t.y1-t.pad} ${candidate.width*candidate.scale} ${candidate.height*candidate.scale}">${result.rectangles.map(v=>rectSVG(v.rect,v.opening?(v.opening.kind==='window'?'#1674c4':'#139687'):v.kind==='b'?'#222':'#a26b36',v.sourceLayers,v.sourceParts)).join('')}${candidate.beams.map(b=>{const p=b.poly.map(p=>[p[0]*candidate.scale+t.x0-t.pad,-(t.y1+t.pad-p[1]*candidate.scale)].join(',')).join(' ');return `<polygon data-dxf-geometry="${geometryLayers([b.sourceLayer])}" data-dxf-parts="${parsed.records.find(r=>r.layer===b.sourceLayer&&(r.handle||String(r.id))===b.sourceEntity)?.id??''}" points="${p}" fill="#9467bd" fill-opacity="0.22" stroke="#9467bd" stroke-dasharray="8 5" stroke-width="2" vector-effect="non-scaling-stroke"/>`;}).join('')}${candidate.markers.map(m=>{const x=m.at[0]*candidate.scale+t.x0-t.pad,y=t.y1+t.pad-m.at[1]*candidate.scale;return `<circle cx="${x}" cy="${-y}" r="${m.radius}" fill="white" stroke="${m.kind==='gas'?'#c35b20':'#087c9c'}" stroke-width="2" vector-effect="non-scaling-stroke"/>`;}).join('')}</svg>`;
              const s=result.stats;dxf('#dxf-report').textContent=text(`轮廓转换通过：${s.polygons} 个墙轮廓 → ${candidate.walls.length} 段中心线（保留实际局部墙厚）；${s.beams} 个房梁（保留投影，不参与房间分割）、${s.windows} 个窗洞、${candidate.markers.length} 处水气点位、${plan.rooms.length} 个房间，净面积 ${plan.rooms.reduce((n,r)=>n+FurnishProject.area(r.poly),0).toFixed(2)} m²。轻微倾斜最大调整 ${s.maxShift.toFixed(2)} mm。${s.doors} 个门洞由断口推导，位置和开启方向待核对；窗台／窗顶采用本次输入值，仍需核对实际高度。`,`Converted ${s.polygons} wall profiles into ${candidate.walls.length} bands with local thickness; ${s.windows} windows, ${candidate.markers.length} service points, ${plan.rooms.length} rooms. ${s.doors} inferred door gaps require review; verify entered window heights.`);
              downloadButton.disabled=true;importButton.disabled=false;return;
            }
            let source=sourceWithKinds,selected=layers;
            if(enabled){repaired=FurnishDXFRepair.repair(sourceWithKinds,{layers,mmPerUnit,thickness:Number(defaultThickness),gapTolerance:Number(dxf('#dxf-gap').value),angleTolerance:Number(dxf('#dxf-angle').value),doubleLines:dxf('#dxf-double').checked,layerKinds,layerThicknesses});source=repaired.parsed;selected=source.layers.map(l=>l.name);}
            const next=FurnishDXF.draft(source,{layers:selected,mmPerUnit:enabled?1:mmPerUnit,name:draftName()||fileName.replace(/\.dxf$/i,''),id:draft.id,thickness:Number(defaultThickness),kind:defaultKind,layerKinds,...(!enabled?{layerThicknesses}:{})});
            if(repaired){
              const s=repaired.stats;
              dxf('#dxf-report').textContent=text(`墙线 ${s.input} → ${s.output} 段；合并重复/共线 ${s.merged} 次，扶正 ${s.axisAligned} 段，吸附 ${s.snapped} 个坐标；双线配对 ${s.pairs} 组，移除封口 ${s.caps} 段。小接缝最大坐标调整 ${s.maxShift.toFixed(2)} mm（双线转换另计）。`,`Wall lines ${s.input} → ${s.output}; ${s.merged} merges, ${s.axisAligned} aligned, ${s.snapped} coordinates snapped; ${s.pairs} wall pairs, ${s.caps} caps removed. Maximum cleanup coordinate shift ${s.maxShift.toFixed(2)} mm (centerline conversion separate).`);
              const all=repaired.original.concat(repaired.lines),xs=all.flatMap(s=>[s.a[0],s.b[0]]),ys=all.flatMap(s=>[s.a[1],s.b[1]]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),pad=Math.max(x1-x0,y1-y0)*.04+1;
              const paths=(lines,color)=>lines.map(line=>lineSVG(line,color)).join('');
              dxf('#dxf-preview').innerHTML=`<svg role="img" aria-label="${text('DXF 修复前后对照','DXF repair comparison')}" viewBox="${x0-pad} ${-y1-pad} ${x1-x0+pad*2} ${y1-y0+pad*2}">${paths(repaired.original,'#aaa')}${paths(repaired.lines,'#e45e2b')}</svg><small>${text('灰色：原线 · 橙色：修复后的墙中心线。请核对户型结构和尺寸。','Grey: original; orange: repaired centerlines. Verify layout and dimensions.')}</small>`;
              if(repaired.warnings.some(w=>w.code==='ambiguous-pairs'))throw new Error(text('双线配对存在歧义，已停止导入。请缩小图层范围，或关闭双线转换并手工处理。','Ambiguous double-line pairing blocks import. Narrow the layers or edit manually.'));
              if(repaired.warnings.some(w=>w.code==='no-pairs'))dxf('#dxf-report').textContent+=' '+text('未找到可确定的双线配对，墙线保持原样。','No unambiguous wall pairs found; lines retained.');
            }
            const plan=cachedBuild(next);candidate=next;
            dxf('#dxf-report').textContent+=' '+text(`校验通过：${plan.rooms.filter(r=>r.counted!==false).length} 个闭合房间，净面积 ${plan.rooms.filter(r=>r.counted!==false).reduce((n,r)=>n+FurnishProject.area(r.poly),0).toFixed(2)} m²。下一步：导入后补录门窗并核对结构。`,`Validated: ${plan.rooms.filter(r=>r.counted!==false).length} closed rooms.`);
            downloadButton.disabled=!repaired;importButton.disabled=false;
          }catch(error){candidate=null;showImportError(error);}finally{refreshPreview();}
        }
        const typeOptions=[
          ['b',text('承重（锁定）','Bearing (locked)')],
          ['n',text('非承重（可修改）','Partition (editable)')],
          ['e',text('外墙','Exterior')],
          ['beam',text('房梁（仅轮廓模式）','Overhead beam (outline only)')]
        ];
        const kindOptions=(initial,label)=>
          [['',label],...typeOptions].map(([value,name])=>`<option value="${value}" ${value===initial?'selected':''}>${name}</option>`).join('');
        const layerList=parsed.layers.map((layer,index)=>{
          const defaults=FurnishDXF.layerDefaults(layer.name),role=FurnishDXF.layerRole(layer.name);
          const reference=['window','bay','door','reference'].includes(role.role);
          const included=!reference&&(parsed.layers.length===1||defaults.kind||role.kind);
          const eyeLabel=text('隐藏图层','Hide layer')+' '+esc(layer.name);
          return `<div class="dxf-layer" data-dxf-layer-row="${index}">
            <input type="checkbox" data-dxf-layer="${index}" aria-label="${text('导入图层','Import layer')} ${esc(layer.name)}" ${included?'checked':''}>
            <button type="button" class="dxf-layer-name" data-dxf-layer-focus="${index}" aria-pressed="false">
              <b>${esc(layer.name)}</b><small>${layer.count} ${text('段','segments')} · ${roleLabel(role.role)}</small>
            </button>
            <button type="button" class="btn dxf-layer-eye" data-dxf-layer-eye="${index}" aria-label="${eyeLabel}" title="${eyeLabel}" aria-pressed="true">
              <svg class="i" aria-hidden="true"><use href="#i-eye"/><path class="dxf-eye-slash" d="M3 3 21 21"/></svg>
            </button>
          </div>`;
        }).join('');
        const layerProperties=parsed.layers.map((layer,index)=>{
          const defaults=FurnishDXF.layerDefaults(layer.name),role=FurnishDXF.layerRole(layer.name),name=esc(layer.name);
          return `<div class="dxf-layer-properties${role.role==='window'?' dxf-window-layer':''}" data-dxf-layer-properties="${index}" hidden>
            <b>${name}</b>
            ${layer.issues.length?`<small class="dxf-field-note">${esc(layer.issues[0]==='Diagonal walls are unsupported'?text('含斜线，请核对图纸。','Contains diagonal lines. Check the drawing.'):friendly({message:layer.issues[0]}))}</small>`:''}
            <label class="dxf-field dxf-layer-kind">${text('图层默认类型','Default layer type')}
              <select data-dxf-kind="${index}" aria-label="${name} ${text('墙类型','wall type')}">${kindOptions(defaults.kind||role.kind,text('请选择类型','Choose type'))}</select>
            </label>
            <label class="dxf-field dxf-thickness">${text('墙厚（mm）','Thickness (mm)')}
              <input type="number" data-dxf-thickness="${index}" min="60" max="600" value="${esc(defaults.thickness??defaultThickness)}" aria-label="${name} ${text('墙厚 mm','thickness mm')}">
            </label>
            <p class="dxf-profile-thickness dxf-field-note">${text('墙厚由轮廓尺寸确定。','Thickness comes from the profile geometry.')}</p>
            ${role.role==='window'?`<p class="dxf-window-layer-note dxf-field-note">${text('勾选此图层可生成窗洞。眼睛控制画布显示。','Check this layer to generate windows. Use the eye to control visibility.')}</p>`:''}
          </div>`;
        }).join('');
        const windowOptions=parsed.layers.map((layer,index)=>FurnishDXF.layerRole(layer.name).role==='window'?
          `<label class="dxf-check"><input type="checkbox" data-dxf-window="${index}" checked><span>${esc(layer.name)} · ${text('自动生成窗洞','Generate windows')}</span></label>`:'').join('');
        const serviceOptions=(parsed.inventory||[]).map((layer,index)=>['drain','gas'].includes(FurnishDXF.layerRole(layer.name).role)?
          `<label class="dxf-check"><input type="checkbox" data-dxf-service="${index}" checked><span>${esc(layer.name)} · ${text('保留点位与源图层','Preserve points and source layer')}</span></label>`:'').join('');
        const settingsBody=`
          <section class="dxf-property-group">
            <h3>${text('图层属性','Layer properties')}</h3>
            <p id="dxf-layer-prompt" class="dxf-field-note">${text('选择左侧图层或画布上的线段。','Select a layer or click a line in the drawing.')}</p>
            ${layerProperties}
          </section>
          <section class="dxf-property-group">
            <h3>${text('图纸设置','Drawing settings')}</h3>
            <div class="dxf-property-grid">
              <label class="dxf-field">${text('图纸单位','Drawing units')}
                <select id="dxf-unit">${!parsed.mmPerUnit?`<option value="">${text('请选择单位','Choose units')}</option>`:''}${options.map(([v,label])=>`<option value="${v}" ${parsed.mmPerUnit===v?'selected':''}>${label}</option>`).join('')}</select>
              </label>
              <label class="dxf-field">${text('墙体表示','Wall geometry')}
                <select id="dxf-mode"><option value="centerlines" ${suggestOutlines?'':'selected'}>${text('中心线／双线','Centerlines / pairs')}</option><option value="outlines" ${suggestOutlines?'selected':''}>${text('墙体轮廓','Wall profiles')}</option></select>
              </label>
            </div>
            <p class="dxf-field-note">${parsed.mmPerUnit?text(`检测到 INSUNITS=${parsed.unitCode}。`,`Detected INSUNITS=${parsed.unitCode}.`):text('未检测到图纸单位，请手动指定。','Drawing units could not be detected. Select a unit.')}</p>
          </section>
          <div id="dxf-outline-options">
            <section class="dxf-property-group">
              <h3>${previewStage?text('门窗识别','Detect openings'):text('门窗','Openings')}</h3>
              ${windowOptions}
              <div class="dxf-property-grid" ${previewStage?'hidden':''}>
                <label class="dxf-field">${text('窗台高（mm）','Sill height (mm)')} <input id="dxf-window-sill" type="number" value="900" min="0" max="2400"></label>
                <label class="dxf-field">${text('窗顶高（mm）','Head height (mm)')} <input id="dxf-window-head" type="number" value="2400" min="1" max="2800"></label>
              </div>
              <label class="dxf-check"><input id="dxf-door-gaps" type="checkbox" checked><span>${text('从 600–1400 mm 的墙体断口推断门洞','Infer doors from 600–1400 mm gaps')}</span></label>
            </section>
            ${serviceOptions?`<section class="dxf-property-group"><h3>${text('水气点位','Service points')}</h3>${serviceOptions}</section>`:''}
          </div>
          <label id="dxf-source-review" class="dxf-check" hidden><input id="dxf-source-confirm" type="checkbox"><span>${text('我已核对：本次线条可作为墙中心线，未转换实体与参考层不属于需要导入的墙体。','I verified these lines are usable wall centerlines and omitted/reference entities are not required walls.')}</span></label>
          <details class="dxf-property-group dxf-repair-options">
            <summary>${text('中心线修复','Centerline repair')}</summary>
            <div class="dxf-detail-body">
              <label class="dxf-check"><input id="dxf-auto-repair" type="checkbox" checked><span>${text('自动修复兼容性','Automatically repair compatibility')}</span></label>
              <div class="dxf-property-grid">
                <label class="dxf-field">${text('接缝容差（mm）','Gap tolerance (mm)')} <input id="dxf-gap" type="number" min="0" max="100" value="30"></label>
                <label class="dxf-field">${text('扶正角度（°）','Alignment (°)')} <input id="dxf-angle" type="number" min="0" max="2" step=".1" value="0.5"></label>
              </div>
              <label class="dxf-check"><input id="dxf-double" type="checkbox"><span>${text('双线墙转中心线','Convert double lines to centerlines')}</span></label>
            </div>
          </details>
          <details class="dxf-property-group">
            <summary>${text('诊断与未转换实体','Diagnostics and omitted entities')}</summary>
            <div class="dxf-detail-body dxf-field-note">
              <p>${text('图层名称只提供用途建议，仍需按结构资料核对。','Verify suggested layer roles against structural documents.')}</p>
              <p id="dxf-diagnostics" role="status"></p>
              <p id="dxf-unconverted-layers">${esc((parsed.inventory||[]).filter(l=>!parsed.layers.some(v=>v.name===l.name)).map(l=>`${l.name}: ${Object.entries(l.types).map(([k,v])=>`${k} × ${v}`).join(', ')} · ${text('仅参考，未转换','reference only, omitted')}`).join('；'))}</p>
              <p>${text('未转换的其他实体','Other entities not converted')}: ${esc(Object.entries(parsed.ignored).map(([k,v])=>`${k} × ${v}`).join(', ')||'0')}</p>
            </div>
          </details>`;
        const preview=document.createElement('div'),controls=document.createElement('div'),settings=document.createElement('section'),layerPanel=document.createElement('aside');
        preview.className='dxf-canvas';
        preview.innerHTML=`<div id="dxf-source-preview" class="dxf-canvas-view"></div><div id="dxf-preview" class="dxf-canvas-view" hidden></div>
          <div id="dxf-quick-type" class="dxf-quick-type" hidden>
            <label for="dxf-quick-kind"></label>
            <select id="dxf-quick-kind"></select>
            <small></small>
          </div>`;
        layerPanel.className='dxf-layer-sidebar';
        layerPanel.setAttribute('aria-label',text('DXF 图层','DXF layers'));
        layerPanel.innerHTML=`<h2>${text('图层','Layers')}</h2>
          <p>${text('勾选导入，眼睛控制预览。','Check to import. Use the eye to control visibility.')}</p>
          <div class="opts dxf-layers">${layerList}</div>`;
        controls.className='dxf-toolbar';
        controls.innerHTML=`<h2>${text('DXF 导入预览','DXF import preview')}</h2>
          <div class="grp" role="group" aria-label="${text('预览内容','Preview content')}">
            <button type="button" class="btn chip" id="dxf-view-source" aria-pressed="true">${text('原图','Source')}</button>
            <button type="button" class="btn chip" id="dxf-view-repair" aria-pressed="false">${text('转换预览','Conversion preview')}</button>
          </div>
          <div class="grp" role="group" aria-label="${text('画布缩放','Canvas zoom')}">
            <button type="button" class="btn" id="dxf-zoom-out" aria-label="${text('缩小','Zoom out')}">−</button>
            <button type="button" class="btn" id="dxf-zoom-in" aria-label="${text('放大','Zoom in')}">+</button>
            <button type="button" class="btn" id="dxf-fit">${text('适应画布','Fit drawing')}</button>
          </div>
          ${savedDrawing&&!previewOnly?`<div class="grp">
            <button type="button" class="btn" id="dxf-replace-file">${text('更换 DXF','Replace DXF')}</button>
            <button type="button" class="btn" id="dxf-replace-image">${text('换用图片／PDF','Use image or PDF')}</button>
          </div>`:''}`;
        settings.className='trace-sidebar dxf-sidebar';
        settings.setAttribute('aria-label',text('DXF 导入设置','DXF import settings'));
        settings.innerHTML=`<header class="dxf-properties-header">
          <div class="dxf-file-row">
            <div><h2>${text('属性','Properties')}</h2>
              <p class="dxf-filename" title="${esc(fileName)}">${esc(fileName)}</p></div>
            <button type="button" class="btn" id="dxf-edit">${window.FurnishDXFEditor?text('编辑图纸','Edit drawing'):text('下载原图','Download DXF')}</button>
          </div>
          <small id="dxf-edit-status" role="status"></small>
          <div class="dxf-file-row">
            <button type="button" class="btn" id="dxf-load-edit">${text('载入修改稿','Load edited DXF')}</button>
            ${reopening&&draft.sourceTransform&&draft.sourceGeometry?.length?`<button type="button" class="btn" id="dxf-append-edit">${text('补导入图层','Add layers')}</button>`:''}
          </div>
        </header>
        <div class="trace-sidebar-fields dxf-fields">${settingsBody}</div>
        <div class="dxf-summary">
          ${previewOnly?`<p>${text('原始结构已锁定，可查看原图与转换预览。','The original structure is locked. Source and conversion previews are available.')}</p>`:''}
          ${createProject&&!original&&!reopening?`<p>${repository?text('确认导入后，将在所选位置创建项目。待确认门窗可稍后继续。','Confirm to create the project in the selected folder. Pending openings can be reviewed later.'):text('确认导入后，项目将保存到本浏览器。','Confirm to save the project in this browser.')}</p>`:''}
          <p id="dxf-report" role="status"></p>
          <div class="trace-error" id="dxf-error"></div>
        </div>
        <div class="trace-bottom">
          ${savedDrawing?`<button type="button" class="btn primary" id="dxf-continue">${text('继续层高设定','Continue to ceiling height')}</button>`:''}
          <button type="button" class="btn${savedDrawing?'':' primary'}" id="dxf-import" ${previewOnly?'hidden':''}>${reopening?text('重新导入并替换户型','Reimport and replace plan'):text('导入校验后的户型','Import validated plan')}</button>
          <button type="button" class="btn" id="dxf-download">${text('下载修复后 DXF','Download repaired DXF')}</button>
          <button type="button" class="btn" id="dxf-cancel">${savedDrawing?text('退出预览','Exit preview'):reopening?text('返回户型编辑','Return to plan editing'):text('取消','Cancel')}</button>
        </div>`;
        const dxf=selector=>settings.querySelector(selector)||layerPanel.querySelector(selector)||preview.querySelector(selector)||controls.querySelector(selector);
        const downloadButton=dxf('#dxf-download'),importButton=dxf('#dxf-import');
        const views=[dxf('#dxf-source-preview'),dxf('#dxf-preview')];
        const viewButtons=[dxf('#dxf-view-source'),dxf('#dxf-view-repair')];
        const viewState=edit?.viewState??views.map(()=>({fit:'',box:null}));
        const layerRows=[...layerPanel.querySelectorAll('[data-dxf-layer-row]')];
        const propertyRows=[...settings.querySelectorAll('[data-dxf-layer-properties]')],hiddenLayers=new Set();
        const quick=dxf('#dxf-quick-type'),quickKind=dxf('#dxf-quick-kind');
        const windowChecks=[...settings.querySelectorAll('[data-dxf-window]')].map(option=>({
          option,layer:layerRows[Number(option.dataset.dxfWindow)].querySelector('[data-dxf-layer]'),centerlineChecked:false
        }));
        let windowOutlineMode=false;
        function setWindowLayerMode(outlineMode){
          if(outlineMode===windowOutlineMode)return;
          windowOutlineMode=outlineMode;
          for(const check of windowChecks){
            if(outlineMode)check.centerlineChecked=check.layer.checked;
            check.layer.checked=outlineMode?check.option.checked:check.centerlineChecked;
          }
        }
        const fields=[...settings.querySelectorAll('input,select'),...layerPanel.querySelectorAll('[data-dxf-layer]')];
        function fieldKey(field){
          if(field.id)return field.id;
          const [key,index]=Object.entries(field.dataset)[0];
          return key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+'-'+index;
        }
        if(saved){
          for(const field of fields){
            const value=saved.fields[fieldKey(field)];
            if(typeof value==='boolean'&&field.type==='checkbox')field.checked=value;
            if(typeof value==='string'&&field.type!=='checkbox')field.value=value;
          }
        }else if(reopening){
          const units=parsed.mmPerUnit??draft.sourceUnits;
          if(options.some(([value])=>value===units))dxf('#dxf-unit').value=String(units);
          if(draft.sourceLayers?.length){
            const included=new Set(draft.sourceLayers);
            parsed.layers.forEach(({name},i)=>{
              dxf(`[data-dxf-layer="${i}"]`).checked=included.has(name);
              const option=dxf(`[data-dxf-window="${i}"]`);
              if(option)option.checked=included.has(name);
            });
            parsed.inventory.forEach(({name},i)=>{
              const option=dxf(`[data-dxf-service="${i}"]`);
              if(option)option.checked=included.has(name);
            });
          }
          parsed.layers.forEach(({name},i)=>{
            if(draft.layerKinds?.[name])dxf(`[data-dxf-kind="${i}"]`).value=draft.layerKinds[name];
            if(draft.layerThicknesses?.[name])dxf(`[data-dxf-thickness="${i}"]`).value=draft.layerThicknesses[name];
          });
          if(suggestOutlines){
            // Older outline imports kept the source identity on each converted wall band.
            const sourceDraft=baseline||draft,sourceKinds=new Map();
            const sourceKey=(layer,entity)=>JSON.stringify([layer,entity]);
            for(const wall of sourceDraft.walls){
              if(!wall.sourceLayer||windowLayersByName.has(wall.sourceLayer)||!wall.sourceEntity)continue;
              const key=sourceKey(wall.sourceLayer,wall.sourceEntity);
              if(!sourceKinds.has(key))sourceKinds.set(key,new Set());
              sourceKinds.get(key).add(wall.kind);
            }
            for(const record of parsed.records){
              const kinds=sourceKinds.get(sourceKey(record.layer,record.handle||String(record.id)));
              if(kinds?.size!==1)continue;
              const [kind]=kinds;
              if(['b','e','n'].includes(kind))outlineKinds.set(String(record.id),kind);
            }
            const windows=sourceDraft.openings.filter(opening=>opening.kind==='window'&&windowLayersByName.has(opening.sourceLayer));
            if(windows.length&&windows.every(o=>o.sill===windows[0].sill&&o.head===windows[0].head)){
              dxf('#dxf-window-sill').value=windows[0].sill;
              dxf('#dxf-window-head').value=windows[0].head;
            }
          }
        }
        setWindowLayerMode(dxf('#dxf-mode').value==='outlines');
        if(windowOutlineMode&&saved){
          for(const check of windowChecks)check.centerlineChecked=saved.fields[`dxf-window-centerline-${check.option.dataset.dxfWindow}`]===true;
        }
        let viewIndex=0,drag=null,highlightedLayers=new Set(),picked=null;
        function showProperties(index){
          propertyRows.forEach((row,i)=>row.hidden=i!==index);
          dxf('#dxf-layer-prompt').hidden=index!==undefined;
        }
        const geometryIndices=element=>element.dataset.dxfGeometry.split(' ').filter(Boolean).map(Number);
        function highlightGeometry(){
          preview.querySelectorAll('[data-dxf-geometry]').forEach(element=>{
            const indices=geometryIndices(element);
            element.classList.toggle('dxf-geometry-hidden',indices.length>0&&indices.every(index=>hiddenLayers.has(index)));
            element.classList.toggle('dxf-highlighted',indices.some(index=>highlightedLayers.has(index)));
            element.classList.toggle('dxf-picked',!!picked?.key&&partKeys(element,picked.outline).includes(picked.key));
          });
        }
        function highlightLayers(indices){
          highlightedLayers=new Set(indices);
          showProperties(indices[0]);
          layerRows.forEach((row,index)=>{
            const active=highlightedLayers.has(index);
            row.classList.toggle('dxf-layer-active',active);
            row.querySelector('[data-dxf-layer-focus]').setAttribute('aria-pressed',String(active));
          });
          highlightGeometry();
        }
        function selectDxfLayer(index){
          closeQuickType();
          highlightLayers([index]);
          if(viewIndex===1&&!views[1].querySelector(`[data-dxf-geometry~="${index}"]`))showView(0);
        }
        layerRows.forEach((row,index)=>{
          row.querySelector('[data-dxf-layer-focus]').onclick=()=>selectDxfLayer(index);
          const eye=row.querySelector('[data-dxf-layer-eye]');
          eye.onclick=()=>{
            const visible=hiddenLayers.has(index),name=parsed.layers[index].name;
            if(visible)hiddenLayers.delete(index);
            else hiddenLayers.add(index);
            const label=(visible?text('隐藏图层','Hide layer'):text('显示图层','Show layer'))+' '+name;
            eye.setAttribute('aria-pressed',String(visible));
            eye.setAttribute('aria-label',label);
            eye.title=label;
            if(picked?.indices.includes(index))closeQuickType();
            highlightGeometry();
          };
        });
        function showView(index){
          if(index!==viewIndex)closeQuickType();
          viewIndex=index;
          views.forEach((element,i)=>{
            element.hidden=i!==index;
            viewButtons[i].setAttribute('aria-pressed',String(i===index));
            viewButtons[i].classList.toggle('on',i===index);
          });
        }
        function refreshPreview(){
          views.forEach((element,index)=>{
            const svg=element.querySelector('svg'),saved=viewState[index];
            if(!svg)return;
            const fit=svg.getAttribute('viewBox');
            if(saved.fit!==fit){saved.fit=fit;saved.box=fit.split(/\s+/).map(Number);}
            svg.setAttribute('viewBox',saved.box.join(' '));
          });
          viewButtons[1].disabled=!views[1].querySelector('svg');
          showView(viewButtons[viewIndex].disabled?0:viewIndex);
          highlightGeometry();
        }
        viewButtons.forEach((button,index)=>button.onclick=()=>showView(index));
        function setPreviewBox(svg,next){
          closeQuickType();
          viewState[viewIndex].box=next;
          svg.setAttribute('viewBox',next.join(' '));
        }
        function zoomPreview(factor,event){
          const svg=views[viewIndex].querySelector('svg'),current=viewState[viewIndex];
          if(!svg)return;
          const [x,y,w,h]=current.box,fitWidth=Number(current.fit.split(/\s+/)[2]);
          const scale=Math.max(fitWidth/30,Math.min(fitWidth*5,w*factor))/w;
          const matrix=event&&svg.getScreenCTM();
          const {x:px,y:py}=matrix?new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()):{x:x+w/2,y:y+h/2};
          setPreviewBox(svg,[px+(x-px)*scale,py+(y-py)*scale,w*scale,h*scale]);
        }
        dxf('#dxf-zoom-in').onclick=()=>zoomPreview(1/1.25);
        dxf('#dxf-zoom-out').onclick=()=>zoomPreview(1.25);
        dxf('#dxf-fit').onclick=()=>{
          const svg=views[viewIndex].querySelector('svg');
          if(svg)setPreviewBox(svg,viewState[viewIndex].fit.split(/\s+/).map(Number));
        };
        preview.addEventListener('wheel',event=>{
          if(quick.contains(event.target))return;
          const svg=views[viewIndex].querySelector('svg');
          if(!svg)return;
          event.preventDefault();
          const action=FurnishNavigation.wheel(event);
          if(action.kind==='pan')setPreviewBox(svg,FurnishNavigation.panBox(viewState[viewIndex].box,svg,action.x,action.y));
          else zoomPreview(1/action.factor,event);
        },{passive:false});
        function partKeys(element,outline){
          const keys=(element.dataset.dxfParts||'').split(' ').filter(Boolean);
          return [...new Set(outline?keys.map(key=>key.split(':')[0]):keys)];
        }
        function closeQuickType(){
          if(!picked)return;
          picked=null;
          quick.hidden=true;
          highlightGeometry();
        }
        function showQuickType(hit,event,indices){
          const outline=dxf('#dxf-mode').value==='outlines',keys=partKeys(hit,outline);
          const key=keys.length===1?keys[0]:null,record=key&&records.get(key.split(':')[0]);
          const layer=record&&parsed.layers.findIndex(item=>item.name===record.layer);
          const included=record&&dxf(`[data-dxf-layer="${layer}"]`)?.checked;
          const openProfile=outline&&record?.type==='LINE';
          const windowOnly=record&&outline&&windowLayersByName.has(record.layer);
          picked={outline,key,indices};
          const label=quick.querySelector('label'),hint=quick.querySelector('small');
          const overrides=outline?outlineKinds:segmentKinds;
          label.textContent=outline?text('轮廓对象类型','Profile type'):text('线段类型','Segment type');
          quickKind.hidden=!(included&&!windowOnly&&!openProfile);
          if(!quickKind.hidden){
            quickKind.innerHTML=kindOptions(overrides.get(key)||'',text('沿用图层默认类型','Use layer default'));
            quickKind.querySelector('option[value="beam"]').hidden=!outline;
            quickKind.querySelector('option[value="beam"]').disabled=!outline;
            hint.textContent=record.layer+' · '+(outline?text('应用到整个轮廓对象','Applies to the whole profile object'):text('仅应用到这条线段','Applies to this segment only'));
          }else{
            hint.textContent=keys.length>1?text('有多个来源对象，请在原图中调整。','Multiple sources. Edit them in the source drawing.'):
              windowOnly?text('勾选此图层后生成窗洞。','Check this layer to generate window openings.'):
                openProfile?text('这条独立线是轮廓参考线。可切换到中心线模式改型。','This line is a profile reference. Switch to centerline mode to edit its type.'):
                record?text('勾选导入该图层后可调整类型。','Check this layer for import to edit its type.'):
                  text('此处没有可单独改型的来源对象。','There is no editable source object here.');
          }
          const bounds=preview.getBoundingClientRect();
          quick.hidden=false;
          quick.style.left=Math.max(6,Math.min(event.clientX-bounds.left+12,bounds.width-quick.offsetWidth-6))+'px';
          quick.style.top=Math.max(6,Math.min(event.clientY-bounds.top+12,bounds.height-quick.offsetHeight-6))+'px';
        }
        quickKind.onchange=()=>{
          if(!picked?.key)return;
          const overrides=picked.outline?outlineKinds:segmentKinds;
          if(quickKind.value)overrides.set(picked.key,quickKind.value);
          else overrides.delete(picked.key);
          previewRepair();
        };
        quick.onkeydown=event=>{
          if(event.key==='Escape'){event.stopPropagation();closeQuickType();}
        };
        function hitGeometry(event,svg,initialHit){
          if(initialHit&&svg.contains(initialHit)&&!initialHit.classList.contains('dxf-geometry-hidden'))return initialHit;
          const matrix=svg.getScreenCTM();
          if(!matrix)return null;
          const {x,y}=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
          let closest=null,distance=7/Math.hypot(matrix.a,matrix.b);
          for(const line of svg.querySelectorAll('line[data-dxf-geometry]:not(.dxf-geometry-hidden)')){
            const ax=line.x1.baseVal.value,ay=line.y1.baseVal.value;
            const dx=line.x2.baseVal.value-ax,dy=line.y2.baseVal.value-ay;
            const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)||0));
            const d=Math.hypot(x-ax-dx*t,y-ay-dy*t);
            if(d<=distance){distance=d;closest=line;}
          }
          return closest;
        }
        preview.addEventListener('pointerdown',event=>{
          if(quick.contains(event.target)||drag||event.button!==0||!views[viewIndex].querySelector('svg'))return;
          drag={pointer:event.pointerId,x:event.clientX,y:event.clientY,moved:false,hit:event.target.closest('[data-dxf-geometry]')};
          preview.setPointerCapture(event.pointerId);
        });
        preview.addEventListener('pointermove',event=>{
          if(!drag||drag.pointer!==event.pointerId)return;
          if(!drag.moved&&Math.hypot(drag.x-event.clientX,drag.y-event.clientY)<4)return;
          drag.moved=true;preview.classList.add('dragging');
          const svg=views[viewIndex].querySelector('svg');
          if(svg)setPreviewBox(svg,FurnishNavigation.panBox(viewState[viewIndex].box,svg,drag.x-event.clientX,drag.y-event.clientY));
          drag.x=event.clientX;drag.y=event.clientY;
        });
        preview.addEventListener('pointerup',event=>{
          if(!drag||drag.pointer!==event.pointerId||drag.moved)return;
          const svg=views[viewIndex].querySelector('svg'),hit=svg&&hitGeometry(event,svg,drag.hit);
          const indices=hit?geometryIndices(hit):[];
          closeQuickType();
          if(hit)showQuickType(hit,event,indices);
          highlightLayers(indices);
          layerRows[indices[0]]?.scrollIntoView({block:'nearest',inline:'nearest'});
        });
        preview.addEventListener('lostpointercapture',()=>{drag=null;preview.classList.remove('dragging');});
        const editor=window.FurnishDXFEditor,editButton=dxf('#dxf-edit'),editStatus=dxf('#dxf-edit-status');
        let token=edit?.token,timer;
        const watching=text('在 CAD 中保存此副本后，预览会自动刷新。','Save this copy in CAD to refresh automatically.');
        const manual=text('在 CAD 中编辑下载的副本，再载入修改稿。','Edit the downloaded copy in CAD, then load it here.');
        function refreshDrawing(bytes,session){
          if(!settings.isConnected||dismissDxfPreview!==removePreview)return;
          let next=new TextDecoder().decode(bytes);
          if(next.includes('\ufffd'))next=new TextDecoder('gb18030').decode(bytes);
          if(!/(?:^|[\r\n])[ \t]*0[ \t]*[\r\n]+[ \t]*EOF\s*$/i.test(next)){
            editStatus.textContent=text('DXF 未写完或格式不支持，已保留上次预览。','Incomplete or unsupported DXF. Previous preview retained.');
            return;
          }
          void importDXF(null,{raw:next,parsed,settings:previewSettings(),reopening,token:session,viewState,hidden:[...hiddenLayers].map(i=>parsed.layers[i].name)});
        }
        function watch(){
          editButton.textContent=text('下载副本','Download copy');
          let busy=false;
          timer=setInterval(async()=>{
            if(busy||loading||!settings.isConnected||!$('#dlg').hidden)return;
            busy=true;
            try{
              const bytes=await editor.read(token);
              if(bytes)refreshDrawing(bytes,token);
            }catch{
              editStatus.textContent=text('暂时读不到副本，将自动重试。另存为后请载入修改稿。','Retrying. If saved as another file, load it manually.');
            }finally{busy=false;}
          },750);
        }
        editStatus.textContent=edit?text('预览已刷新。请补导入或导入后再退出。','Preview updated. Import changes before leaving.'):editor?'':manual;
        if(token)watch();
        editButton.onclick=async()=>{
          if(!editor||token){
            download(fileName.replace(/\.dxf$/i,'')+'.dxf',new Blob([raw],{type:'application/dxf'}));
            return;
          }
          editButton.disabled=true;
          try{
            token=await editor.open(raw);
            if(!settings.isConnected)return;
            editStatus.textContent=watching;
            watch();
          }catch{
            editStatus.textContent=text('无法打开默认 CAD。','Could not open CAD. ')+manual;
            download('drawing.dxf',new Blob([raw],{type:'application/dxf'}));
          }finally{editButton.disabled=false;}
        };
        dxf('#dxf-load-edit').onclick=()=>{
          const picker=document.createElement('input');
          picker.type='file';picker.accept='.dxf';
          picker.onchange=async()=>{
            const selected=picker.files[0];
            if(!selected)return;
            if(selected.size>20e6){editStatus.textContent=text('DXF 文件上限 20MB。','DXF size limit: 20 MB.');return;}
            try{refreshDrawing(await selected.arrayBuffer());}
            catch{editStatus.textContent=text('读取失败，请重新选择文件。','Cannot read this file. Select it again.');}
          };
          picker.click();
        };
        const appendEdit=dxf('#dxf-append-edit');
        if(appendEdit)appendEdit.onclick=()=>supplementDXF(raw,()=>{
          draft.sourceDXFSettings=previewSettings();
          parkedDxfPreview=undefined;
          removePreview();
          if(previewStage)setPreparationEditorStep(returnStep);
        });
        function removePreview(){
          clearInterval(timer);
          controls.remove();preview.remove();settings.remove();layerPanel.remove();
          app.classList.remove('trace-dxf-reviewing');
          cancelDxfPreview=null;dismissDxfPreview=null;readDxfPreview=null;dxfReturnStep=undefined;
        }
        function previewSettings(){
          return {
            name:fileName.slice(0,255),
            fields:Object.fromEntries([
              ['dxf-default-thickness',defaultThickness],['dxf-default-kind',defaultKind],
              ...fields.map(field=>[fieldKey(field),field.type==='checkbox'?field.checked:field.value]),
              ...windowChecks.map(check=>[`dxf-window-centerline-${check.option.dataset.dxfWindow}`,windowOutlineMode?check.centerlineChecked:check.layer.checked])
            ]),
            segmentKinds:Object.fromEntries(segmentKinds),outlineKinds:Object.fromEntries(outlineKinds)
          };
        }
        const replaced=!!previousPreview;
        previousPreview?.();previousPreview=null;
        dismissDxfPreview=removePreview;dxfReturnStep=returnStep;
        readDxfPreview=()=>({raw,settings:previewSettings()});
        cancelDxfPreview=()=>{
          parkedDxfPreview=undefined;
          removePreview();
          if(savedDrawing){close();return;}
          if(replaced&&guided&&returnStep==='drawing'&&draft.sourceDXF){void importDXF();return;}
          if(previewStage&&editorStep!==returnStep)setPreparationEditorStep(returnStep);
          render();
          (choosingSource()?q('#trace-setup-dxf'):canvas).focus();
        };
        dxf('#dxf-cancel').onclick=cancelDxfPreview;
        if(savedDrawing)dxf('#dxf-continue').onclick=()=>{
          if(edit&&raw!==draft.sourceDXF&&!confirm(text('修改稿尚未应用。放弃预览并继续使用原户型？','Discard this preview and continue with the existing plan?')))return;
          removePreview();close({advance:true});
        };
        if(savedDrawing&&!previewOnly){
          dxf('#dxf-replace-file').onclick=()=>q('#trace-dxf-file').click();
          dxf('#dxf-replace-image').onclick=()=>q('#trace-file').click();
        }
        downloadButton.onclick=()=>{
          if(candidate&&repaired)download(fileName.replace(/\.dxf$/i,'')+'-furnish-fixed.dxf',new Blob([FurnishDXFRepair.exportDXF(repaired)],{type:'application/dxf'}));
        };
        importButton.onclick=()=>{
          if(!candidate||previewOnly)return;
          if(reopening&&!confirm(text('重新导入会替换当前墙体、门窗、梁和房间设置。继续？','Reimporting replaces the current walls, openings, beams and room settings. Continue?')))return;
          checkpoint();candidate.sourceDXF=raw;
          candidate.sourceDXFSettings=previewSettings();
          parkedDxfPreview=undefined;
          draft=candidate;phase='survey';baseline=null;
          removePreview();
          if(previewStage)setPreparationEditorStep('drawing');
          setCanvasView([0,0,draft.width,draft.height],0);setMode('select');
          if(replaceDrawing){replaceDrawing.open=false;fitDrawing();}
          if(createProject&&!original)finish(false,false);
          else canvas.focus();
        };
        function changeSettings(event){
          if(!event.target.matches('input,select'))return;
          closeQuickType();
          if(event.target.id==='dxf-mode')setWindowLayerMode(event.target.value==='outlines');
          else if(dxf('#dxf-mode').value==='outlines'){
            const check=windowChecks.find(entry=>entry.layer===event.target||entry.option===event.target);
            if(check)check.layer.checked=check.option.checked=event.target.checked;
          }
          if(event.target.id!=='dxf-source-confirm')dxf('#dxf-source-confirm').checked=false;
          previewRepair();
        }
        settings.addEventListener('change',changeSettings);
        layerPanel.addEventListener('change',changeSettings);
        if(!usePreparationTools)qa('.trace-menu').forEach(menu=>menu.open=false);
        toolbar.append(controls);work.append(preview);inspector.append(settings);
        app.insertBefore(layerPanel,$('#view-workspace'));
        if(previewStage)setPreparationEditorStep('drawing');
        app.classList.remove('trace-choosing-source');
        app.classList.add('trace-dxf-reviewing');
        previewRepair();
        if(edit){
          for(const name of edit.hidden){
            const index=layerIndices.get(name);
            if(index!==undefined)layerRows[index].querySelector('[data-dxf-layer-eye]').click();
          }
        }else viewButtons[0].focus();
      }catch(error){
        const message=text('DXF 读取失败：','DXF could not be read: ')+error.message;
        if(previousPreview&&dismissDxfPreview===previousPreview)inspector.querySelector('#dxf-error').textContent=message;
        else{cancelDxfPreview?.();report(message,true);}
      }finally{loading=false;if(!cancelDxfPreview&&work.isConnected)render();}
    };
    q('#trace-finish').onclick=()=>finish(false,!createProject&&!guided&&openingStep);
    if(heightInput)heightInput.oninput=()=>{
      const height=enteredHeight();
      if(selectedBeam&&beamTopUsesDefault&&height!==undefined)q('#trace-beam-top').value=String(height);
      dirty=true;render();
    };
    function stepBlock(input){
      if(preparation==='changes'&&phase!=='design')return text('请先确认原始结构并锁定。','Confirm and lock the original structure first.');
      let remaining=0;
      if(openingStep)remaining=input.openings.filter(o=>o.review).length;
      if(heightStep){
        if(enteredHeight()===undefined)return text('请输入 1000–10000 mm 的层高。','Enter a clear ceiling height of 1000–10000 mm.');
        const count=FurnishProject.pendingBeams(input,editorCeilingHeight()).length;
        if(count)return text(`还有 ${count} 根梁待确认高度，请点击画布上的紫色梁。`,`${count} beams need heights. Select the purple beams on the canvas.`);
      }
      if(roomStep){
        try{
          const count=pendingRoomUses(cachedBuild(input).rooms).length;
          if(count)return text(`还有 ${count} 个区域待设置用途`,`${count} areas still need a use`);
        }catch(error){return error.message;}
      }
      return remaining?text(`还有 ${remaining} 项待确认`,`${remaining} still to confirm`):'';
    }
    if(guided)q('#trace-step-next').onclick=()=>finish(false,true);
    function finish(lock,advance=false,{keepHistory=false}={}){
      if(loading||choosingLocation)return;
      if(!sameWork())return report(text('方案已变化，请退出户型编辑后重新打开。','The design changed. Reopen the floor plan editor.'),true);
      if(demolition)return report(text('请先确认或取消拆墙预览。','Confirm or cancel the wall removal preview first.'),true);
      const block=advance&&stepBlock(draft);
      if(block)return report(block,true);
      const nextHeight=heightStep?enteredHeight():undefined;
      if(heightStep&&nextHeight===undefined)return report(text('请输入有效的层高。','Enter a valid clear ceiling height.'),true);
      if(original&&!dirty&&!lock&&(!heightStep||state.ceilingHeight===nextHeight)){
        if(guided&&!advance)return true;
        close({advance});return;
      }
      if(boundaryBase)return report('请先应用或取消边界预览。',true);
      if(pendingOpening)return report('请先确认或取消门窗预览。',true);
      draft.name=draftName();
      let plan;
      try{if(phase==='design'&&baseline)FurnishProject.assertStructure(baseline,draft);if(draft.zones?.length&&original&&JSON.stringify(draft.walls)!==JSON.stringify(original.walls)){const next=FurnishDraft.fitZonesToWalls(draft);if(JSON.stringify(next.zones)!==JSON.stringify(draft.zones)){checkpoint();draft=next;}}plan=FurnishDraft.build(draft);}catch(error){report(text('无法生成：请检查校准、闭合墙线及门窗位置。详情：','Cannot build: check calibration, closed walls and opening positions. Details: ')+error.message,true);return;}
      const architecture={draft:copy(draft),phase,
        ...(originalArch?.preparationComparison!==undefined?{preparationComparison:originalArch.preparationComparison}:createProject?{preparationComparison:null}:{}),...(baseline?{baseline:copy(baseline)}:{}),...(revisingOriginal?{originalRevisions:[...(originalArch?.originalRevisions||[]),copy(originalArch.baseline||originalArch.draft)].slice(-10)}:originalArch?.originalRevisions?{originalRevisions:copy(originalArch.originalRevisions)}:{})};
      if(heightStep){
        try{FurnishProject.validateBeamCeiling({architecture},nextHeight);}
        catch(error){report(error.message,true);return;}
      }
      if(repository?.createProject){
        const finishButton=q('#trace-finish');
        loading=true;
        finishButton.disabled=true;
        surfaces.forEach(surface=>surface.inert=true);
        report(text('正在创建项目文件夹…','Creating the project folder…'));
        void repository.createProject({date:projectDate,name:nameInput.value.trim(),directory:selectedDirectory,work:{...freshWork(plan),architecture}}).catch(error=>{
          loading=false;
          surfaces.forEach(surface=>surface.inert=false);
          render();
          report(text('未能保存项目：','Could not save the project: ')+error.message,true);
        });
        return;
      }
      if(original){
        const before=snap();state.open=FurnishProject.remapOpenings(PLAN,plan,state.open);state.architecture=architecture;state.demolished=[];
        if(heightStep)state.ceilingHeight=nextHeight;
        state.rooms=FurnishProject.remapRooms(ROOMS,plan.rooms,state.rooms);
        for(const r of plan.rooms){const explicit=draft.regionSettings?.find(s=>s.id===r.id);if(explicit&&state.rooms[r.id])Object.assign(state.rooms[r.id],{name:explicit.name,use:explicit.use});}
        if(revisingOriginal||originalArch.phase==='survey'&&phase==='design'){
          // Confirmation is a history boundary: undo must never unlock the baseline.
          undoStack.length=redoStack.length=0;save();snapshot();
        }else commit(before);
        renderAll();
      }else{
        store.customPlans=store.customPlans||[];store.customPlans.push(copy(draft));PLANS.push(plan);
        store.work[plan.id]=freshWork(plan);store.work[plan.id].architecture=architecture;setPlan(plan.id);
      }
      buildPlanList();
      if(guided&&!advance){
        originalArch=state.architecture;original=originalArch.draft;sourceDraft=original;
        revisingOriginal=false;dirty=false;
        if(!keepHistory){past=[];future=[];}
        if(selectedOpening)openingProperties();
        else if(selectedBeam)beamProperties(selectedBeam);
        else render();
        report(keepHistory?'':lock?text('原始结构已确认并锁定。','Original structure confirmed and locked.'):text('户型修改已保存。','Floor plan changes saved.'));
        return true;
      }
      close({advance});
      if(!original&&!is3D())fitView();
      onSaved?.({phase,locked:!!lock,step:editorStep});
      if(lock)toast(text('原始结构已确认并锁定。','Original structure confirmed and locked.'));
    }
    if(reviewOpening){
      selectedOpening=reviewOpening;
      const o=draft.openings.find(v=>v.id===reviewOpening),wall=draft.walls.find(w=>w.id===o.wall);
      const [x,y]=wall.a.map((v,i)=>v+(wall.b[i]-v)*o.t),span=Math.max(o.length*3/draft.scale,Math.min(draft.width,draft.height)/2);
      setCanvasView([x-span/2,y-span/2,span,span]);
      openingProperties();
      (q('#trace-properties input:not(:disabled)')||q('#op-cancel')).focus();
    }else if(focusWall){
      const w=draft.walls.find(w=>w.id===focusWall);
      const center=w.a.map((v,i)=>(v+w.b[i])/2),span=Math.max(Math.hypot(w.a[0]-w.b[0],w.a[1]-w.b[1])*1.5,1500/draft.scale);
      setCanvasView([center[0]-span/2,center[1]-span/2,span,span]);
      wallProperties(w);
      q('#trace-canvas').focus();
    }else if(focusRoom){
      const room=cachedBuild(draft).rooms.find(r=>r.id===focusRoom&&r.counted!==false);
      if(room){const [x0,y0,x1,y1]=bbox(room.poly).map(v=>v/draft.scale),pad=500/draft.scale;setCanvasView([x0-pad,y0-pad,x1-x0+2*pad,y1-y0+2*pad]);regionFocus=room.id;}
      render();q('#region-inline-use')?.focus();
    }else{
      if(guided)q('#trace-fit').click();else render();
      if(guided&&editorStep==='drawing'&&draft.source==='dxf'&&draft.sourceDXF)void importDXF();
      else if(!(heightStep&&state.ceilingHeight!==undefined&&locateNextPendingBeam())){
        (heightInput||q(original?'#trace-canvas':'#trace-name')).focus();
      }
    }
    return true;
  }
})();
