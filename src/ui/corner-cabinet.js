/* Parametric corner controls. Both native hosts and standalone cabinets use these fields. */
(function(root){
 'use strict';
 const X=()=>root.FurnishCornerCabinet;
 function fields(f,{embedded=false}={}){
  const c=f.cabinet,r=FurnishProducts.cabinetBuilder.corner90,n=(key,label,v,min=0,max=1200)=>`<label>${label}<input data-corner-field="${key}" type="number" step="any" min="${min}" max="${max}" value="${v}"></label>`,s=(key,label,v,items)=>
   `<fieldset class="builder-options"><legend>${label}</legend><div>${items.map(([id,text])=>
    `<label><input type="radio" name="corner-${key}" data-corner-field="${key}" value="${id}" ${id===v?'checked':''}><span>${text}</span></label>`
   ).join('')}</div></fieldset>`;
  return `<h3>90° L 型转角柜 · mm</h3><p>两边外长从同一个外墙角计量；尺寸变化联动整套板件和门。</p><div class="form">${n('w','A 边外长',f.w,r.outer.min,r.outer.max)}${n('d','B 边外长',f.d,r.outer.min,r.outer.max)}${n('depthA','A 边柜深',c.depthA,r.depth.min,r.depth.max)}${n('depthB','B 边柜深',c.depthB,r.depth.min,r.depth.max)}${n('h','柜体高度',f.h,r.height.min,r.height.max)}${n('mountHeight',embedded?'距组合底':'柜底离地',f.mountHeight??0,0,20000)}${n('thickness','结构板厚',c.thickness,12,30)}${n('backThickness','背板厚',c.backThickness,0,50)}${n('plinth','底座高度',c.plinth,0,250)}</div>${s('hand','转角方向',c.hand,[['left','左回转'],['right','右回转']])}${s('panelMode','顶底板构造',c.panelMode,[['one','一体L形板'],['split','分段板＋连接片']])}${s('top','顶部承托',c.top,[['solid','完整L形顶板'],['rails','顶部横撑']])}${c.top==='rails'?n('railWidth','横撑宽 mm',c.railWidth,r.rail.min,r.rail.max):''}${s('base','底座构造',c.base,[['legs','调节脚＋可拆踢脚'],['solid','实体底座']])}<label>门面颜色<input data-corner-field="color" type="color" value="${f.color}"></label><label>柜内板件颜色<input data-corner-field="bodyColor" type="color" value="${c.bodyColor}"></label><h4 data-corner-group="clearance">连续柜腔</h4><p data-corner-clearance></p><p data-corner-levels></p><h4 data-corner-group="shelves">共享层板</h4>${s('shelfMode','层板构造',c.shelfMode,[['one','连续L形板'],['split','两段层板']])}${n('shelfSetback','层板前退 mm',c.shelfSetback,0,100)}${c.shelves.map((v,i)=>`<div class="form">${n('shelf:'+v.id,'层板'+(i+1)+'板底 mm',v.bottom,c.plinth+c.thickness+40,f.h-c.thickness-40)}<label><input type="checkbox" data-corner-removable="${v.id}" ${v.removable?'checked':''}>活动层板</label><button type="button" class="btn" data-corner-remove="${v.id}">移除此层板</button></div>`).join('')}<button type="button" class="btn" data-corner-add>增加共享层板</button><h4 data-corner-group="door">双片折叠门 · mm / °</h4><p data-corner-hardware>布局演示 · 尚未绑定厂家门铰与安装孔位</p><label><input data-corner-field="door.enabled" type="checkbox" ${c.door.enabled?'checked':''}>安装两片折叠门</label><div class="form">${n('door.gap','外沿门缝',c.door.gap,0,10)}${n('door.jointGap','轴向间隙',c.door.jointGap,0,10)}${n('door.edgeGap','前向退让',c.door.edgeGap,0,10)}${n('door.maxAngle','主门限位 °',c.door.maxAngle,1,180)}${n('door.foldAngle','折门限位 °',c.door.foldAngle,0,120)}</div>${s('door.sequence','演示路径',c.door.sequence,[['fold-first','先折后开'],['simultaneous','两轴同步演示']])}${n('door.foldShare','先折阶段比例 0–1',c.door.foldShare,.05,.95)}${n('door.progress','当前开启进度 0–1',c.door.progress,0,1)}<label><input data-corner-field="door.open" type="checkbox" role="switch" ${c.door.open?'checked':''}>打开联动门</label><p>路径及角度是布局参数；石材承托、连接件与厂家五金安装仍需加工深化。</p>`;
 }
 function bind(host,f,commit,error,showCandidate){
  function dimensions(value){
   const g=X().clearances(value),fmt=v=>Number(v.toFixed(2));
   host.querySelector('[data-corner-clearance]').textContent=`A 边前沿 ${fmt(g.openingA)} mm · B 边前沿 ${fmt(g.openingB)} mm，门片 ${fmt(g.doors.primaryWidth)} / ${fmt(g.doors.secondaryWidth)} mm`;
   host.querySelector('[data-corner-levels]').textContent='各层净高 · '+g.levels.map(v=>fmt(v.height)+' mm').join(' / ');
  }
  dimensions(f);
  FurnishCabinetBuilderUI.plinthAppearance(host,f,commit,error);
  host.append(host.querySelector('[data-cabinet-body-appearance]'),host.querySelector('[data-shared-plinth]'));
  const attempt=fn=>{try{commit(fn());}catch(e){error(e.message);}};
  for(const el of host.querySelectorAll('[data-corner-field]')){
   const key=el.dataset.cornerField;
   const candidate=value=>key.startsWith('shelf:')
    ?X().edit(f,{shelves:f.cabinet.shelves.map(s=>s.id===key.slice(6)?{...s,bottom:value}:s)})
    :X().edit(f,{[key]:value});
   if(el.type==='number')FurnishCabinetBuilderUI.bindQuantity(el,'corner.'+key,candidate,commit,value=>{showCandidate(value);dimensions(value??f);});
   else el.onchange=()=>attempt(()=>candidate(el.type==='checkbox'?el.checked:el.value));
  }
  for(const el of host.querySelectorAll('[data-corner-removable]'))el.onchange=()=>attempt(()=>X().edit(f,{shelves:f.cabinet.shelves.map(s=>s.id===el.dataset.cornerRemovable?{...s,removable:el.checked}:s)}));
  for(const el of host.querySelectorAll('[data-corner-remove]'))el.onclick=()=>{
   const editor=host.closest('.cabinet-design');
   try{commit(X().edit(f,{shelves:f.cabinet.shelves.filter(s=>s.id!==el.dataset.cornerRemove)}));FurnishCabinetBuilderUI.removed(editor,'共享层板');}
   catch(e){error(e.message);}
  };
  const add=host.querySelector('[data-corner-add]');if(add)add.onclick=()=>attempt(()=>{const g=X().clearances(f).levels.slice().sort((a,b)=>b.height-a.height)[0];if(g.height<2*FurnishProducts.cabinetBuilder.corner90.shelves.minGap+f.cabinet.thickness)throw Error('剩余净高不足以增加层板');let n=1;while(f.cabinet.shelves.some(s=>s.id==='shelf'+n))n++;const shelves=f.cabinet.shelves.concat({id:'shelf'+n,bottom:(g.bottom+g.top-f.cabinet.thickness)/2,removable:false}).sort((a,b)=>a.bottom-b.bottom);return X().edit(f,{shelves});});
 }
 function tree(host,f,choose,selected){host.innerHTML=X().derived(f).cabinet.boxes[0].components.map(p=>`<button type="button" class="btn builder-tree-component" data-corner-pick="${p.id}" aria-pressed="${p.id===selected?.componentId}">${esc(p.name??(p.kind==='shelf'?'共享层板'+(p.removable?' · 可拆卸':''):'双片联动门'))}</button>`).join('');for(const el of host.querySelectorAll('[data-corner-pick]'))el.onclick=()=>choose({boxId:'corner90',componentId:el.dataset.cornerPick});}
 function open(id,options={}){
  const original=options.original??getF(id);if(!original||furnitureLocked(original))return;const before=JSON.stringify(original),planId=PLAN.id;let draft=structuredClone(options.draft??original),dead=false,views=[],selected=null;const history=[],future=[],q=s=>document.querySelector('#corner-builder '+s),error=m=>FurnishCabinetBuilderUI.feedbackError(q(''),m);
  const initial=JSON.stringify(draft),dirty=()=>JSON.stringify(draft)!==initial;
  const guard=FurnishCabinetBuilderUI.cabinetGuard(()=>q(''),dirty);
  const record=f=>{X().validate(f);if(JSON.stringify(f)===JSON.stringify(draft))return;history.push(structuredClone(draft));future.length=0;draft=f;render();};
  function historyKey(event){
   if(event.isComposing||event.target.closest('input,textarea,select')||!(event.ctrlKey||event.metaKey))return;
   const key=event.key.toLowerCase();
   if(!['z','y'].includes(key))return;
   event.preventDefault();event.stopPropagation();
   if(event.shiftKey||key==='y')travel(future,history);
   else travel(history,future);
  }
  function travel(from,to){if(!from.length)return;to.push(structuredClone(draft));draft=from.pop();render();FurnishCabinetBuilderUI.feedbackHint(q(''),from===history?'已撤销上一步':'已重做上一步');}
  function choosePart(pick){
   selected=pick;
   for(const button of q('[data-corner-tree]').querySelectorAll('[data-corner-pick]'))
    button.setAttribute('aria-pressed',String(button.dataset.cornerPick===pick?.componentId));
   FurnishCabinetBuilderUI.refreshNavigation(q(''));
   for(const view of views)view.selectPart(pick);
  }
  function render(){
   FurnishCabinetBuilderUI.draftStatus(q(''),dirty(),false);
   q('[data-corner-toggle]').setAttribute('aria-pressed',String(!!draft.cabinet.door.open));
   q('[data-corner-toggle]').disabled=!draft.cabinet.door.enabled;
   q('[data-corner-name]').value=draft.name;
   q('[data-corner-fields]').innerHTML=fields(draft);bind(q('[data-corner-fields]'),draft,record,error,show);tree(q('[data-corner-tree]'),draft,choosePart,selected);FurnishCabinetBuilderUI.refreshNavigation(q(''));q('[data-corner-undo]').disabled=!history.length;q('[data-corner-redo]').disabled=!future.length;show(null);error('');
  }
  function show(candidate){
   const value=candidate??draft;
   q('[data-corner-size]').textContent=[value.w,value.d,value.h].map(v=>Number(v.toFixed(2))).join(' × ')+' mm';
   const poly=X().outline(value);q('[data-corner-plan]').innerHTML=`<svg viewBox='${-value.w/2-60} ${-value.d/2-60} ${value.w+120} ${value.d+120}' style='height:130px;width:100%' aria-label='L型柜体平面'><polygon points='${poly.map(p=>p.join(',')).join(' ')}' fill='${value.color}' stroke='#8a6948' stroke-width='8'/><text x='0' y='0' text-anchor='middle' font-size='64' fill='#38291e'>A ${value.w} · B ${value.d}</text></svg>`;for(const v of views){v.update(value);v.selectPart(selected);}
  }
  openDialog({beforeClose:guard.beforeClose,workspace:'design-canvas',title:'90° L型转角柜 · 参数组件',wide:true,body:`<div id="corner-builder"><aside class="builder-library"><h3>90°转角组件</h3><p>共享板件由转角参数统一生成。修改右侧外长、柜深和构造参数。</p></aside><main class="builder-workspace"><div class="builder-toolbar" role="group" aria-label="柜体画布工具">
    <strong data-corner-size></strong>
    <div class="builder-tool-group" role="group" aria-label="草稿历史"><button type="button" class="btn" data-corner-undo>撤销</button><button type="button" class="btn" data-corner-redo>重做</button></div>
    <div class="builder-tool-group" role="group" aria-label="画布视图"><button type="button" class="btn" data-corner-3d aria-pressed="false" title="切换三维检查与正视搭建">三维检查</button><button type="button" class="btn" data-corner-fit>适应画布</button><button type="button" class="btn" data-corner-toggle>开／关门</button></div>
    <div class="builder-tool-group" role="group" aria-label="清单与比较"><button type="button" class="btn" data-builder-inventory>构件清单</button><button type="button" class="btn" data-builder-compare>效果比较</button></div>
   </div><div class="builder-feedback"><span data-builder-draft role="status"></span><p data-builder-drop-status data-valid="true">按同一外墙角量取两边外长</p></div><div data-corner-plan></div><section class="cab-elevation"><h4>A边正视</h4><div data-corner-view="0" style="height:230px"></div></section><section class="cab-elevation"><h4>B边正视</h4><div data-corner-view="1" style="height:230px"></div></section><p data-corner-error role="alert"></p></main><aside class="builder-details"><section data-corner-structure><h3>整组板件</h3><div data-corner-tree></div></section><div data-corner-properties><div data-corner-fields></div><label>组件名称<input data-corner-name value="${esc(draft.name)}" maxlength="80"></label><button class="btn" data-corner-preset>立即保存为可复用组件</button></div></aside></div>`,actions:[{label:'取消'},{label:'保存柜体搭建',cls:'primary',fn:()=>{try{const name=q('[data-corner-name]');if(!name.value.trim()){FurnishCabinetBuilderUI.feedbackError(q(''),'请填写柜体名称',name);return false;}X().validate(draft);if(PLAN.id!==planId||JSON.stringify(getF(id))!==before||furnitureLocked(getF(id)))throw Error('原柜已变化，请重新打开');if(options.onSave)options.onSave(structuredClone(draft));else mutate(()=>Object.assign(getF(id),structuredClone(draft)));guard.accept();return true;}catch(e){error(e.message);return false;}}}],onClose:options.onClose,onDispose:()=>{dead=true;views.forEach(v=>v.dispose());document.querySelector("#dlg .dlg-box").classList.remove("builder-dialog","builder-fullscreen");document.querySelector("[data-cabinet-fullscreen]")?.remove();},onOpen:()=>{
   q('').addEventListener('keydown',historyKey);
   const shell=q('').closest('.dlg-box');shell.classList.add('builder-dialog','builder-fullscreen');FurnishCabinetBuilderUI.mountShell(q(''),{library:q('.builder-library'),workspace:q('.builder-workspace'),structure:q('[data-corner-structure]'),properties:q('[data-corner-properties]')});render();q('[data-corner-undo]').onclick=()=>travel(history,future);q('[data-corner-redo]').onclick=()=>travel(future,history);q('[data-corner-toggle]').onclick=()=>record(X().setOpening(draft,!draft.cabinet.door.open));q('[data-corner-name]').onchange=e=>{
    try{const name=e.target.value.trim();if(!name)throw Error('请填写柜体名称');record(X().edit(draft,{name}));}
    catch(err){FurnishCabinetBuilderUI.feedbackError(q(''),err.message,e.target);}
   };q('[data-corner-fit]').onclick=()=>views.forEach(v=>v.resetView());q('[data-corner-3d]').onclick=()=>{const button=q('[data-corner-3d]'),front=button.getAttribute('aria-pressed')==='true';button.setAttribute('aria-pressed',String(!front));for(const v of views)v.setView({front,dimensions:true});};
   FurnishCabinetBuilderUI.bindComparison(q('[data-builder-compare]'),()=>draft,()=>views[0],record,error);
   FurnishCabinetBuilderUI.bindInventory(q('[data-builder-inventory]'),()=>draft,()=>views[0],error);
   function saveCorner(_,name){
    if((store.custom||[]).length>=500)throw Error('家具库已满');
    const asset={...X().preset(draft,name),id:'c'+uid()};
    FurnishProject.validateWork({furniture:[{...asset,cx:0,cy:0,rot:0}]});
    mutate(()=>(store.custom||=[]).push(asset));buildCats();buildLib();error('');FurnishCabinetBuilderUI.feedbackHint(q(''),'已保存为整体转角组件，放弃草稿也会保留此副本。');
   }
   FurnishCabinetBuilderUI.bindReuse(q(''),{whole:'整体转角柜',immediate:true,save:saveCorner});
   q('[data-corner-preset]').onclick=()=>{try{saveCorner(null,draft.name);}catch(e){error(e.message);}};
   for(const i of [0,1])View3D.cabinetPreview(q('[data-corner-view="'+i+'"]'),draft,{cornerFace:i,cornerViewAngle:i?(draft.cabinet.hand==='left'?90:-90):0,select:choosePart,activateDoor:()=>{record(X().setOpening(draft,!draft.cabinet.door.open));return true;}}).then(v=>{if(dead){v.dispose();return;}views.push(v);v.update(draft);v.setView({front:true,dimensions:true});}).catch(e=>error(e.message));
  }});
 }
 root.FurnishCornerCabinetUI={fields,bind,tree,open};
})(typeof globalThis!=='undefined'?globalThis:this);
