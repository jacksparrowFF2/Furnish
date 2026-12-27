/* Component-first cabinet authoring, using the existing draft/mutate/catalog save paths. */
(function(root){
 'use strict';
 // Pane sizes are a local viewing preference, independent of cabinet history.
 function resizablePanes(host,library,workspace,details){
  const key='huxing-cabinet-panes-v1';let preferred={};try{preferred=JSON.parse(localStorage.getItem(key))||{};}catch{}
  const bars=[];let resizeObserver;
  const layout=()=>{if(!host.isConnected){resizeObserver?.disconnect();return;}const width=host.clientWidth;if(document.documentElement.clientWidth<=760)return;const budget=width-24,detailMin=300,libraryMin=120,previewMin=240;
   const l=Math.max(libraryMin,Math.min(Number(preferred.library)|| (width<=1200?160:220),budget-detailMin-previewMin)),d=Math.max(detailMin,Math.min(Number(preferred.details)||Math.min(650,Math.max(500,width*.34)),budget-l-previewMin));
   host.style.setProperty('--builder-library-width',l+'px');host.style.setProperty('--builder-details-width',d+'px');bars.forEach((bar,i)=>{bar.setAttribute('aria-valuenow',String(Math.round(i?d:l)));bar.setAttribute('aria-valuemin',String(i?detailMin:libraryMin));bar.setAttribute('aria-valuemax',String(Math.round(budget-(i?l:d)-previewMin)));});
  };
  const persist=()=>{try{localStorage.setItem(key,JSON.stringify(preferred));}catch{}};
  for(const [i,name]of ['组件库宽度','结构与属性区宽度'].entries()){
   const bar=document.createElement('div');bar.className='builder-pane-resizer';bar.tabIndex=0;bar.setAttribute('role','separator');bar.setAttribute('aria-orientation','vertical');bar.setAttribute('aria-label',name);bar.title='拖动调整'+name+'；方向键微调，双击恢复默认';bar.dataset.builderResize=i?'details':'library';bars.push(bar);host.insertBefore(bar,i?details:workspace);
   const set=value=>{preferred[i?'details':'library']=value;layout();};
   bar.onpointerdown=e=>{if(e.button!==0||document.documentElement.clientWidth<=760)return;e.preventDefault();bar.setPointerCapture(e.pointerId);const start=e.clientX,size=(i?details:library).getBoundingClientRect().width,old={...preferred};bar.dataset.dragging='true';
    const move=event=>{set(size+(event.clientX-start)*(i?-1:1));preferred[i?'details':'library']=Number(bar.getAttribute('aria-valuenow'));};
    const finish=event=>{if(event.type==='pointercancel')preferred=old;bar.removeEventListener('pointermove',move);bar.removeEventListener('pointerup',finish);bar.removeEventListener('pointercancel',finish);bar.removeEventListener('lostpointercapture',finish);delete bar.dataset.dragging;layout();persist();};bar.addEventListener('pointermove',move);bar.addEventListener('pointerup',finish);bar.addEventListener('pointercancel',finish);bar.addEventListener('lostpointercapture',finish);
   };
   bar.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home'].includes(e.key)){e.preventDefault();if(e.key==='Home')delete preferred[i?'details':'library'];else set(Number(bar.getAttribute('aria-valuenow'))+(e.key==='ArrowRight'?1:-1)*(i?-1:1)*(e.shiftKey?1:10));layout();preferred[i?'details':'library']=Number(bar.getAttribute('aria-valuenow'));persist();}};
   bar.ondblclick=()=>{preferred={};layout();persist();};
  }
  resizeObserver=new ResizeObserver(layout);resizeObserver.observe(host);layout();
 }
 function prioritizeInspector(properties){
  const inspector=properties.querySelector('[data-builder-inspector],[data-assembly-inspector]');if(!inspector)return;const overall=document.createElement('details'),summary=document.createElement('summary');overall.className='builder-overall';summary.textContent='整组设置';overall.append(summary);
  for(const node of [...properties.childNodes]){if(node===inspector)break;if(node.nodeType===1&&node.tagName==='H3')node.remove();else overall.append(node);}
  const size=overall.querySelector('.builder-overall-size');
  if(size)summary.after(size);
  properties.insertBefore(inspector,properties.firstChild);inspector.after(overall);
 }
 function focusInspector(host,key){const properties=host.closest('.builder-properties');if(properties&&properties.dataset.selection!==key){properties.dataset.selection=key;properties.scrollTop=0;}}
 function disclosures(host){const counts={};return {selection:host.querySelector('.builder-properties')?.dataset.selection,rows:[...host.querySelectorAll('details')].map(el=>{const text=el.firstElementChild?.textContent??'',key=text+':'+(counts[text]=(counts[text]??0)+1);return {key,open:el.open,inspector:!!el.closest('[data-builder-inspector],[data-assembly-inspector]')};})};}
 function restoreDisclosures(host,state){const counts={},current=host.querySelector('.builder-properties')?.dataset.selection;for(const el of host.querySelectorAll('details')){const text=el.firstElementChild?.textContent??'',key=text+':'+(counts[text]=(counts[text]??0)+1),old=state.rows.find(r=>r.key===key);if(old&&(!old.inspector||state.selection===current))el.open=old.open;}}
 function panelButton(label,action){
  const button=document.createElement('button');
  button.type='button';button.className='btn';button.textContent=label;button.onclick=action;
  return button;
 }
 function panelSearch(panel,label,list,selector,refresh){
  const input=document.createElement('input'),count=document.createElement('small'),title=panel.querySelector('h3');
  input.type='search';input.placeholder=label;input.setAttribute('aria-label',label);
  input.className='builder-search';
  count.setAttribute('role','status');title.append(count);title.after(input);
  input.oninput=()=>{list.scrollTop=0;refresh();};
  input.onkeydown=e=>{
   if(e.isComposing)return;
   if(e.key==='Escape'){e.stopPropagation();e.preventDefault();input.value='';input.oninput();}
   if(e.key==='ArrowDown'||e.key==='Enter'){
    e.preventDefault();
    const first=[...list.querySelectorAll(selector)].find(node=>node.getClientRects().length);
    first?.focus();
   }
  };
  return {input,count};
 }
 function libraryFilter(library){
  const list=library.querySelector('[data-builder-library]');
  if(!list)return;
  const key='huxing-cabinet-library-v1';
  const filter=document.createElement('select'),empty=document.createElement('small');
  filter.className='builder-search';filter.setAttribute('aria-label','组件分类');
  const groups=new Map([
   ['柜箱与板件',['box','board','divider','shelf','panel','openZone','deviceBay']],
   ['柜门与抽屉',['door','splitDoor','multiDoor','foldDoor','drawerModule','slidingTop','drawers']],
   ['五金与收口',['rail','plinth','topClosure','trim','worktop']],
   ['我的组件',['saved']]
  ]);
  for(const title of ['全部组件','收藏','最近使用',...groups.keys()])filter.add(new Option(title,title));
  const {input,count:total}=panelSearch(library,'查找组件',list,'.builder-card',refresh);
  input.classList.add('editor-filter');
  const reset=panelButton('清除筛选',()=>{filter.selectedIndex=0;input.value='';input.oninput();input.focus();});
  input.after(filter);
  empty.hidden=true;empty.append('没有匹配的组件',reset);list.before(empty);
  let stars=new Set(),recent=[];
  try{
   const data=JSON.parse(localStorage.getItem(key));
   if(Array.isArray(data?.stars))stars=new Set(data.stars);
   if(Array.isArray(data?.recent))recent=data.recent.slice(0,8);
  }catch{}
  function save(){try{localStorage.setItem(key,JSON.stringify({stars:[...stars],recent}));}catch{}}
  function refresh(){
   const mode=filter.value,term=input.value.trim().toLowerCase();
   let count=0;
   for(const card of list.querySelectorAll('.builder-card')){
    const kind=card.dataset.cardKind??card.dataset.assemblyComponent??'worktop';
    const id=card.dataset.catalogId||kind;
    if(!card.parentElement.classList.contains('builder-card-row')){
     const wrapper=document.createElement('div');wrapper.className='builder-card-row';
     card.before(wrapper);wrapper.append(card);
    }
    const row=card.parentElement;
    const visible=card.textContent.toLowerCase().includes(term)&&(mode==='全部组件'||(mode==='收藏'?stars.has(id):mode==='最近使用'?recent.includes(id):groups.get(mode)?.includes(kind)));
    row.hidden=!visible;if(visible)count++;
    row.style.order=mode==='最近使用'?String(recent.indexOf(id)):'';
    let star=row.querySelector('.builder-star');
    if(!star){
     star=document.createElement('button');star.type='button';star.className='builder-star';
     star.onclick=e=>{e.preventDefault();e.stopPropagation();if(stars.has(id))stars.delete(id);else stars.add(id);save();refresh();};
     row.append(star);
     const remember=()=>{recent=[id,...recent.filter(v=>v!==id)].slice(0,8);save();};
     card.addEventListener('click',remember,true);card.addEventListener('dragstart',remember,true);
    }
    star.title=stars.has(id)?'取消收藏':'收藏';
    star.setAttribute('aria-label',star.title+card.querySelector('b').textContent);
    star.setAttribute('aria-pressed',String(stars.has(id)));star.textContent=stars.has(id)?'★':'☆';
   }
   list.classList.toggle('builder-recent',mode==='最近使用');
   empty.hidden=count>0;
   if(!count)empty.firstChild.textContent=(!term&&{
    '收藏':'还没有收藏。点击组件旁的星标即可收藏。',
    '最近使用':'还没有使用记录。点击或拖动组件后会显示在这里。',
    '我的组件':'还没有可复用组件。可在参数栏选择「保存复用」。'
   }[mode])||'没有匹配的组件。试试其他关键词或分类。';
   total.textContent=count+' 项';
  }
  filter.onchange=input.oninput;list.addEventListener('library-refresh',refresh);
  return refresh;
 }
 function parameterLinks(properties,library){
  const pane=document.createElement('div'),links=document.createElement('nav');
  pane.className='builder-parameter-pane';links.setAttribute('aria-label','参数定位');
  properties.replaceWith(pane);pane.append(links,properties);
  function jump(target){
   if(!target)return;
   if(target.tagName==='DETAILS')target.open=true;
   const heading=target.querySelector('summary,h3,h4,input')??target;
   if(!heading.matches('summary,input'))heading.tabIndex=-1;
   heading.focus({preventScroll:true});
   properties.scrollTop+=target.getBoundingClientRect().top-properties.getBoundingClientRect().top-10;
  }
  const current=panelButton('当前参数',()=>{properties.scrollTop=0;properties.focus({preventScroll:true});});
  properties.tabIndex=-1;properties.setAttribute('aria-label','柜体参数');
  links.append(current);
  const overall=properties.querySelector('.builder-overall');
  if(overall)links.append(panelButton('整组设置',()=>jump(overall)));
  else{
   // Standalone corners are generated from shared parts, so link to their defining groups.
   for(const [id,name]of Object.entries({clearance:'连续柜腔',shelves:'共享层板',door:'双片折叠门'}))
    library.append(panelButton(name,()=>jump(properties.querySelector('[data-corner-group="'+id+'"]'))));
  }
  const reuse=panelButton('保存复用',null);
  reuse.dataset.builderReuse='';reuse.setAttribute('aria-haspopup','dialog');links.append(reuse);
  return current;
 }
 function navigation(host,library,structure,properties){
  libraryFilter(library);
  const current=parameterLinks(properties,library);
  const folded=new Set(),list=structure.querySelector('[data-builder-tree],[data-corner-tree]');
  const choices='[data-builder-pick],[data-assembly-pick],[data-corner-pick]';
  let lastPick='';
  const tree=panelSearch(structure,'搜索柜箱或部件',list,choices,refresh);
  const locate=panelButton('定位',()=>{
   tree.input.value='';lastPick='';refresh();
   selected()?.focus();
  });
  locate.title='清除搜索并定位当前部件';structure.querySelector('h3').append(locate);
  function selected(){
   return list.querySelector('[data-builder-pick][aria-pressed=true],[data-corner-pick][aria-pressed=true]')??
    list.querySelector('[data-assembly-pick][aria-pressed=true]');
  }
  function refresh(){
   const term=tree.input.value.trim().toLowerCase(),active=selected();
   let focus;
   const matches=node=>node.textContent.toLowerCase().includes(term);
   const parent=item=>item.closest('[data-assembly-component-tree]')?.previousElementSibling;
   for(const item of list.querySelectorAll('.assembly-node,[data-corner-pick]')){
    item.hidden=!matches(item);
    const header=parent(item);
    if(!item.hidden&&header?.matches('.assembly-node'))header.hidden=false;
   }
   if(!active)lastPick='';
   else if(!active.hasAttribute('data-builder-pick')){
    const key=JSON.stringify([active.closest('[data-assembly-component-tree]')?.dataset.assemblyComponentTree,active.dataset.assemblyPick,active.dataset.cornerPick]);
    if(lastPick!==key){focus=active;lastPick=key;}
   }
   for(const title of structure.querySelectorAll('.builder-tree-box')){
    const section=title.parentElement,owner=section.closest('[data-assembly-component-tree]');
    const key=JSON.stringify([owner?.dataset.assemblyComponentTree,title.dataset.builderPick]);
    const identity=active&&key+active.dataset.builderPick;
    if(active&&section.contains(active)&&lastPick!==identity){lastPick=identity;folded.delete(key);focus=active;}
    const parts=[...section.querySelectorAll('[data-builder-pick]')].slice(1);
    const all=matches(title),closed=!term&&folded.has(key);
    section.hidden=!all&&!parts.some(matches);
    if(!section.hidden&&parent(title)?.matches('.assembly-node'))parent(title).hidden=false;
    for(const item of parts)item.hidden=closed||(!all&&!matches(item));
    if(!parts.length)continue;
    let toggle=section.querySelector('.builder-fold');
    if(!toggle){
     toggle=document.createElement('button');toggle.type='button';toggle.className='builder-fold';
     toggle.onclick=()=>{if(folded.has(key))folded.delete(key);else folded.add(key);refresh();};
     title.before(toggle);
    }
    toggle.disabled=!!term;toggle.textContent=closed?'▸':'▾';
    toggle.setAttribute('aria-expanded',String(!closed));
    toggle.setAttribute('aria-label',(closed?'展开':'收起')+title.textContent);
   }
   locate.disabled=!active;
   const name=active?.querySelector('strong')?.textContent??active?.firstChild?.textContent;
   current.textContent=name||'当前参数';current.title=name?'返回当前参数 · '+name:'返回当前参数';
   current.setAttribute('aria-label',current.title);
   const visible=[...list.querySelectorAll(choices)].filter(el=>!el.closest('[hidden]'));
   tree.count.textContent=visible.length?visible.length+' 项':term?'无匹配':'0 项';
   if(focus&&!focus.closest('[hidden]'))focus.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  list.addEventListener('keydown',e=>{
   if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
   const button=e.target.closest(choices);if(!button)return;
   const rows=[...list.querySelectorAll(choices)].filter(node=>node.getClientRects().length);
   const index=rows.indexOf(button);
   const next={ArrowUp:index-1,ArrowDown:index+1,Home:0,End:rows.length-1}[e.key];
   if(next!==undefined){e.preventDefault();e.stopPropagation();rows[next]?.focus();}
   if(e.key==='Enter'||e.key===' '){
    e.preventDefault();e.stopPropagation();button.click();
    if(!button.isConnected)selected()?.focus();
   }
  });
  host.addEventListener('keydown',e=>{
   if(e.target.closest('[data-builder-pick]')){
    const copy=(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='d';
    if(copy||e.key==='Delete'&&e.target.closest('[aria-pressed=true]')){
     e.preventDefault();const item=e.target.closest('[data-builder-pick]');
     if(item.getAttribute('aria-pressed')!=='true')item.click();
     host.querySelector(copy?'[data-builder-copy]':'[data-builder-remove]')?.click();
    }
   }
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='f'){
    e.preventDefault();const input=e.shiftKey?library.querySelector('.editor-filter')??tree.input:tree.input;input.focus();input.select();
   }
  });
  host.addEventListener('builder-refresh',refresh);
 }
 function refreshNavigation(node){node.closest('.cabinet-design')?.dispatchEvent(new Event('builder-refresh'));}
 // A committed change can rebuild the inspector before the event bubbles here.
 function restoreChoiceFocus(event){
  const old=event.target;
  if(old.isConnected||!old.matches('select,input[type=checkbox],input[type=radio]')||
     ![document.body,event.currentTarget.closest('dialog')].includes(document.activeElement))return;
  const keys=old.getAttributeNames().filter(name=>name.startsWith('data-'));
  if(!keys.length)return;
  const matches=[...event.currentTarget.querySelectorAll(old.localName)].filter(el=>
   keys.every(name=>el.getAttribute(name)===old.getAttribute(name))&&
   (old.type!=='radio'||el.value===old.value)&&
   ['data-door-segment','data-door-leaf','data-builder-drawer-row'].every(attr=>{
    const owner=node=>node.closest('['+attr+']')?.getAttribute(attr);
    return owner(old)===owner(el);
   }));
  if(matches.length!==1||matches[0].disabled)return;
  const next=matches[0];
  for(let group=next.closest('details');group;group=group.parentElement.closest('details'))group.open=true;
  next.focus({preventScroll:true});
  next.scrollIntoView({block:'nearest'});
 }
 function mountShell(host,{library,workspace,structure,properties}){host.classList.add('cabinet-design');host.addEventListener('change',restoreChoiceFocus);library.classList.add('builder-library');workspace.classList.add('builder-workspace');structure.classList.add('builder-structure');properties.classList.add('builder-properties');const details=document.createElement('aside');details.className='builder-details';details.append(structure,properties);host.replaceChildren(library,workspace,details);prioritizeInspector(properties);navigation(host,library,structure,properties);mountFeedback(host);resizablePanes(host,library,workspace,details);const shell=host.closest('.dlg-box'),header=shell.querySelector('.dlg-head');shell.querySelector('[data-cabinet-fullscreen]')?.remove();const button=document.createElement('button');button.className='btn cab-fullscreen-toggle';button.dataset.cabinetFullscreen='';button.dataset.builderFullscreen='';button.setAttribute('aria-pressed','true');button.textContent='退出全屏';button.onclick=()=>{const full=shell.classList.toggle('builder-fullscreen');button.textContent=full?'退出全屏':'全屏设计';button.setAttribute('aria-pressed',String(full));};header.insertBefore(button,header.lastElementChild);}
 function libraryItems(custom=[]){const B=FurnishCabinetBuilder,copy=structuredClone;return [...B.palette.map(p=>({...p,payload:['door','splitDoor'].includes(p.kind)?{kind:'multiDoor',params:B.doorComponent(p.kind==='door'?1:2)}:{kind:p.kind}})),...custom.filter(c=>[2,3].includes(c.cabinet?.version)).map(c=>({kind:'saved',catalogId:c.id,name:c.name,icon:'▦',payload:c.cabinet.version===3?{kind:'corner90',params:copy(c)}:c.cabinet.reusable?{kind:c.cabinet.reusable.kind,params:copy(c.cabinet.reusable.params)}:{kind:'assembly',params:copy(c.cabinet)}}))];}
 function placement({getArmed,setArmed,getPreview,candidate,accept,status,describe}){
  let proposal=null,bound,marked;
  function sync(){
   const armed=getArmed();
   if(bound)bound.dataset.builderPlacing=String(!!armed);
   if(marked&&marked.payload!==armed){marked.button.setAttribute('aria-pressed','false');marked=null;}
  }
  function armCard(button,payload){
   setArmed(payload);sync();marked={button,payload};button.setAttribute('aria-pressed','true');
  }
  const clear=()=>{sync();proposal=null;getPreview()?.ghost(null);};
  function hover(event){if(!getArmed()||!getPreview())return;event.preventDefault();clear();try{const point=getPreview().projectPoint(event.clientX,event.clientY);if(!point)throw Error('请在正视柜体区域安装');proposal=candidate(getArmed(),point);getPreview().ghost(proposal.preview?.furniture??proposal.furniture,proposal.selected,proposal.preview);status(describe(proposal));}catch(e){status(e.message,false);}}
  function install(event){if(!getArmed())return;hover(event);if(proposal){const value=proposal;accept(value);setArmed(null);clear();status('组件已安装，可选中调整尺寸和细节');}}
  function bind(host){bound=host;sync();host.ondragover=hover;host.ondragleave=e=>{if(!host.contains(e.relatedTarget))clear();};host.ondrop=e=>{e.preventDefault();try{const payload=e.dataTransfer.getData('application/x-furnish-component');if(payload)setArmed(JSON.parse(payload));install(e);}catch(err){clear();status(err.message,false);}};host.addEventListener('click',e=>{if(getArmed()&&!e.target.closest('.builder-empty')){e.preventDefault();e.stopPropagation();install(e);}},true);}
  return {hover,install,clear,bind,sync,armCard};
 }
 function previewDoors({armed,front,mode,component}){return armed?'hidden':mode==='auto'?(front&&!['door','splitDoor','multiDoor','foldDoor'].includes(component?.kind)?'hidden':'normal'):mode;}
 function closedDraft(draft){
  if(draft.kitchen)return FurnishCabinetAssembly.setOpening(draft,false);
  if(draft.cabinet?.version===2)return draft.cabinet.boxes.length?FurnishCabinetBuilder.setOpening(draft,false):draft;
  if(draft.cabinet?.version===3)return draft.cabinet.door.enabled?FurnishCornerCabinet.setOpening(draft,false):draft;
  return FurnishCabinetAssembly.setOpening(draft,false);
 }
 function cabinetDialog(button,title,markup,variant='builder-review'){
  const dialog=document.createElement('dialog');
  dialog.className='builder-inventory '+variant;
  dialog.setAttribute('aria-labelledby','builder-dialog-title');
  dialog.innerHTML=`<div class="builder-inventory-heading"><h3 id="builder-dialog-title">${title}</h3>
   <button type="button" class="btn" autofocus>关闭</button></div>${markup}`;
  dialog.querySelector('.builder-inventory-heading button').onclick=()=>dialog.close();
  const actions=dialog.querySelector('.builder-inventory-actions');
  if(actions)actions.insertBefore(panelButton('取消',()=>dialog.close()),actions.querySelector('.primary'));
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('close',()=>{dialog.remove();if(button.isConnected)button.focus({preventScroll:true});},{once:true});
  button.closest('.cabinet-design').append(dialog);
  dialog.showModal();
  return dialog;
 }
 function bindReuse(host,{whole,selected,save,immediate=false}){
  const button=host.querySelector('[data-builder-reuse]');
  button.onclick=()=>{
   const pick=selected?.(),source=host.querySelector('[data-builder-preset-name],[data-corner-name]');
   const canSelect=!!pick&&!!host.querySelector('[data-builder-save-part]');
   const name=host.querySelector('.builder-parameter-pane nav button').textContent;
   const dialog=cabinetDialog(button,'保存复用',`
    <div class="builder-reuse-form">
     <fieldset class="builder-options"><legend>保存范围</legend><div>
      ${canSelect?'<label><input type="radio" name="reuse-scope" value="part" checked><span>当前选中</span></label>':''}
      <label><input type="radio" name="reuse-scope" value="whole" ${canSelect?'':'checked'}><span>${whole}</span></label>
     </div></fieldset>
     <p data-reuse-target></p>
     <label>组件名称<input type="text" data-reuse-name maxlength="80" autocomplete="off" required></label>
     <p class="cab-hint" id="builder-reuse-note">${immediate?'立即保存到家具库。退出柜体编辑时仍会保留这个副本。':'加入后可在本次搭建中使用。点击「保存柜体搭建」后写入家具库，放弃草稿会一并放弃这些组件。'}</p>
     <p data-review-error role="alert"></p>
    </div>
    <div class="builder-inventory-actions"><button type="button" class="btn primary" data-reuse-apply>${immediate?'保存到家具库':'加入待保存组件'}</button></div>`,'builder-reuse-dialog');
   const field=dialog.querySelector('[data-reuse-name]'),apply=dialog.querySelector('[data-reuse-apply]');
   const part=()=>dialog.querySelector('input:checked').value==='part';
   const module=host.querySelector('[data-assembly-pick][aria-pressed=true]');
   const target=()=>dialog.querySelector('[data-reuse-target]').textContent=part()?name:
    module?.querySelector('strong')?.textContent??module?.textContent??host.querySelector('[data-builder-name],[data-native-name],[data-corner-name]').value;
   field.value=source.value;field.setAttribute('aria-describedby','builder-reuse-note');
   const error=dialog.querySelector('[data-review-error]');
   dialog.onchange=target;target();
   field.oninput=()=>{error.textContent='';field.removeAttribute('aria-invalid');};
   field.onblur=e=>{
    if(field.value.trim()&&field.hasAttribute('aria-invalid'))field.oninput();
    // Escape restores the application edit buffer and blurs the field first.
    if(!e.relatedTarget&&dialog.open)dialog.querySelector('.builder-inventory-heading button').focus();
   };
   field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();apply.click();}};
   apply.onclick=()=>{
    const value=field.value.trim();
    if(!value){field.setAttribute('aria-invalid','true');field.focus();error.textContent='请输入组件名称';return;}
    try{save(part()?pick:null,value);if(!immediate)source.value=value;dialog.close();}
    catch(e){error.textContent=e.message;}
   };
   field.focus();field.select();
  };
 }
 function reviewRenderer(dialog){
  const grid=dialog.querySelector('.builder-review-grid'),apply=dialog.querySelector('.primary');
  const failure=dialog.querySelector('[data-review-error]'),status=document.createElement('p');
  status.setAttribute('role','status');grid.before(status);
  const canvases=[...grid.querySelectorAll('canvas')];
  let revision=0;
  return async render=>{
   const version=++revision,isCurrent=()=>version===revision&&dialog.open;
   apply.disabled=true;grid.setAttribute('aria-busy','true');failure.textContent='';status.textContent='正在生成预览…';
   try{
    await render(canvases,isCurrent);
    if(!isCurrent())return;
    grid.hidden=false;apply.disabled=false;
   }catch(e){if(isCurrent())failure.textContent=e.message;}
   finally{if(isCurrent()){status.textContent='';grid.removeAttribute('aria-busy');}}
  };
 }
 const reviewCard=label=>`<figure><canvas role="img" aria-label="${label}"></canvas><figcaption>${label}</figcaption></figure>`;
 function bindComparison(button,getDraft,getPreview,record,error){
  button.onclick=()=>{
   try{
    const preview=getPreview(),draft=getDraft();
    if(draft.cabinet?.version===2&&!draft.cabinet.boxes.length)throw Error('请先添加柜箱或选择用途搭配');
    if(!preview)throw Error('请等待柜体模型加载完成');
    const closed=closedDraft(draft);
    const styles=FurnishStylePresets;
    const dialog=cabinetDialog(button,'同机位效果比较',`
     <div class="builder-review-controls"><label>机位 <select data-review-view><option value="angle">斜视</option><option value="front">正视</option></select></label>
     <label>对照配色 <select data-review-style>${styles.map(s=>`<option value="${esc(s.id)}">${esc(s.zh)}</option>`).join('')}</select></label></div>
     <div class="builder-review-grid">${['当前配色 · 合上','当前配色 · 隐藏门板','对照配色 · 合上'].map(reviewCard).join('')}</div>
     <p class="cab-hint">内部视图隐藏门板，抽面保留。应用配色只作用于当前柜体草稿，局部颜色覆盖仍优先。</p>
     <p data-review-error role="alert"></p>
     <div class="builder-inventory-actions"><button type="button" class="btn primary" data-review-apply>应用配色到草稿</button></div>`);
    const view=dialog.querySelector('[data-review-view]'),style=dialog.querySelector('[data-review-style]'),apply=dialog.querySelector('[data-review-apply]');
    const failure=dialog.querySelector('[data-review-error]'),render=reviewRenderer(dialog);
    const draw=()=>render((canvases,isCurrent)=>{
     const values=[closed,closed,FurnishStyles.furniture(closed,style.value)];
     const caption=style.selectedOptions[0].textContent+' · 合上';
     canvases[2].nextElementSibling.textContent=caption;canvases[2].setAttribute('aria-label',caption);
     return preview.compare(values.map((value,i)=>({value,canvas:canvases[i],doors:i===1?'hidden':'normal'})),view.value==='front',isCurrent);
    });
    apply.onclick=()=>{try{record(FurnishStyles.furniture(draft,style.value));dialog.close();}catch(e){failure.textContent=e.message;}};
    view.onchange=style.onchange=draw;
    draw();
   }catch(e){error(e.message);}
  };
 }
 function bindStarters(button,getDraft,getPreview,adopt){
  button.onclick=()=>{
   const B=FurnishCabinetBuilder,adding=!!getDraft().cabinet.boxes.length;
   const dialog=cabinetDialog(button,'按用途选搭配',`
    <div class="builder-review-controls"><label>储物用途 <select data-starter-choice>${B.starters.map(item=>`<option value="${item.id}">${item.name}</option>`).join('')}</select></label>
    <output data-starter-dimensions></output></div><p data-starter-description></p>
    <div class="builder-review-grid builder-review-pair">${['闭门外观','内部布置'].map(reviewCard).join('')}</div>
    <p class="cab-hint">${adding?'选择后在画布上点击拼接位置，原柜箱保留。':'采用后加入当前草稿，尺寸仍可调整。'}请按现场尺寸和实际物品核对。</p>
    <p data-review-error role="alert"></p>
    <div class="builder-inventory-actions"><button type="button" class="btn primary" data-starter-apply>${adding?'选中并定位拼接':'用此搭配开始'}</button></div>`);
   const choice=dialog.querySelector('[data-starter-choice]'),failure=dialog.querySelector('[data-review-error]');
   const apply=dialog.querySelector('[data-starter-apply]'),render=reviewRenderer(dialog);
   let sample;
   const draw=()=>render(async(canvases,isCurrent)=>{
    const value=B.starter(choice.value);
    dialog.querySelector('[data-starter-dimensions]').textContent=`${value.w} 宽 × ${value.d} 深 × ${value.h} 高 mm`;
    dialog.querySelector('[data-starter-description]').textContent=B.starters.find(item=>item.id===choice.value).description;
    const preview=getPreview();
    if(!preview)throw Error('模型尚未加载完成，请稍后重新打开搭配。');
    await preview.compare(canvases.map((canvas,i)=>({value,canvas,doors:i?'hidden':'normal',standalone:true})),true,isCurrent);
    if(isCurrent())sample=value;
   });
   choice.onchange=draw;
   apply.onclick=()=>{try{if(sample){adopt(sample);dialog.close();}}catch(e){failure.textContent=e.message;}};
   draw();
  };
 }
 function clearanceReport(draft){
  const B=FurnishCabinetBuilder;
  const modules=draft.kitchen?FurnishCabinetAssembly.modules(draft):[{label:'整组',furniture:draft}];
  const rows=[],headers=['模块','柜箱','隔间','从下往上','净宽 mm','净高 mm','净深 mm','边界'];
  const mm=n=>+n.toFixed(2);
  for(const {label,furniture:f} of modules){
   if(f?.cabinet?.version!==2)continue;
   const boxes=f.cabinet.boxes;
   for(const row of B.measurements(f)){
    const index=boxes.findIndex(b=>b.id===row.boxId);
    for(const [i,space] of row.spaces.entries()){
     const depths=[...new Set(space.depths.map(v=>mm(v.depth)))];
     const flags=[row.bottomOpen&&i===0?'底部开放':'',row.topOpen&&i===row.spaces.length-1?'顶部开放':'',
      row.sideOpen?'侧面开放':'',space.depths.some(v=>v.openBack)?'无背板区段':''].filter(Boolean);
     rows.push([label,index+1,row.index+1,i+1,mm(row.width),mm(space.height),depths.join(' / '),flags.join('、')]);
    }
   }
  }
  return {headers,rows,note:'仅列组件柜箱，柜箱序号从各模块内的 1 开始。闭合状态按实际板件量取，开放边界取名义范围。净深分段时列出各段值，五金、开孔和安装余量需另核对。'};
 }
 function bindInventory(button,getDraft,getPreview,error){
  button.onclick=()=>{
   try{
    const preview=getPreview();
    if(!preview)throw Error('请等待柜体模型加载完成');
    const draft=getDraft(),rows=preview.inventory(closedDraft(draft)),headers=['柜箱／模块','构件','宽 mm','高 mm','深 mm','预览饰面','组件 ID','备注'];
    const warnings=rows.filter(row=>row[7]?.includes('铰链示意')).length;
    const note='按当前草稿的三维模型列出构件，尺寸为构件局部包络。预览颜色用于核对搭配。仅筛查已建模侧铰链固定座、缓冲器与层板的闭合包络，接触不计。未标记不代表五金净空已确认。异形件、开孔、切分网格与未建模五金需另核对；下单和开料使用厂家确认的清单。';
    const dialog=cabinetDialog(button,'构件清单',`
     <div class="builder-report-controls">
      <div class="builder-report-choices" role="group" aria-label="清单类型"></div>
      <input type="search" aria-label="筛选清单" placeholder="搜索构件、尺寸或备注">
      <label hidden><input type="checkbox" data-inventory-risk>仅看铰链复核项</label>
     </div>
     <div data-inventory-content></div>
     <div class="builder-inventory-actions"><output aria-live="polite"></output><button type="button" class="btn primary">导出完整 CSV</button></div>`,'builder-report');
    const content=dialog.querySelector('[data-inventory-content]'),save=dialog.querySelector('.primary');
    const search=dialog.querySelector('[type=search]'),risk=dialog.querySelector('[data-inventory-risk]');
    const choices=dialog.querySelector('.builder-report-choices'),count=dialog.querySelector('output');
    const gaps=clearanceReport(draft);
    const reports=[{name:'构件清单',rows,headers,note},{name:'隔间净尺寸',...gaps}];
    function show(index){
     const report=reports[index];content.dataset.report=index?'clearance':'parts';
     choices.querySelectorAll('button').forEach((tab,i)=>tab.setAttribute('aria-pressed',String(i===index)));
     risk.parentElement.hidden=!!index||!warnings;risk.checked=false;search.value='';
     search.placeholder=index?'搜索模块、隔间或尺寸':'搜索构件、尺寸或备注';
     content.innerHTML=`<p>${esc(draft.name)} · ${report.rows.length} 条模型记录</p>
      ${!index&&warnings?`<p class="project-error" data-hinge-warning>有 ${warnings} 条层板记录需复核铰链位置，详见备注。</p>`:''}
      <details class="builder-report-note"><summary>${index?'隔间尺寸的测量范围':'按草稿模型核对，开料请以厂家清单为准'}</summary><p class="cab-hint">${report.note}</p></details>
      ${report.rows.length?`<div class="builder-inventory-table" tabindex="0" role="region" aria-label="${report.name}"><table><thead><tr>${report.headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>
      ${report.rows.map(row=>`<tr ${!index&&row[7]?.includes('铰链示意')?'class="builder-hinge-risk"':''}>${row.map((value,i)=>`<td>${!index&&i===5&&/^#[a-f0-9]{6}$/i.test(value)?`<span class="builder-swatch" style="background:${value}" aria-hidden="true"></span>`:''}${esc(String(value))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p>添加柜箱或构件后即可核对尺寸。</p>'}`;
     const records=[...content.querySelectorAll('tbody tr')];
     const terms=report.rows.map(row=>row.join(' ').toLowerCase());
     function filter(){
      const term=search.value.trim().toLowerCase();
      let shown=0;
      records.forEach((tr,i)=>{
       tr.hidden=(risk.checked&&!tr.classList.contains('builder-hinge-risk'))||!terms[i].includes(term);
       if(!tr.hidden)shown++;
      });
      count.textContent=shown?'显示 '+shown+' / '+records.length+' 条':records.length?'无匹配记录':'暂无记录';
      const table=content.querySelector('.builder-inventory-table');if(table)table.scrollTop=0;
     }
     search.oninput=risk.onchange=filter;filter();
     save.disabled=!report.rows.length;
     save.onclick=()=>download(draft.name.replace(/[\\/:*?"<>|]/g,'_')+'-'+report.name+'.csv',
      new Blob([FurnishProject.csv([['柜体',draft.name],['说明',report.note],[],report.headers,...report.rows])],{type:'text/csv;charset=utf-8'}));
    }
    if(gaps.rows.length)reports.forEach((report,i)=>{
     const tab=panelButton(report.name,()=>show(i));
     if(i)tab.dataset.inventorySwitch='';
     choices.append(tab);
    });
    else choices.hidden=true;
    show(0);
   }catch(e){error(e.message);}
  };
 }
 // Candidate creation uses the same model operations for live preview and commit.
 // Keep the inspector input (and its validation, preview and undo binding) in place
 // in the DOM. A manual popover lifts only its label above the scrollable panels.
 function editCanvasDimension(host,pick,field,anchor){
  const input=host.querySelector(field==='segmentBoundary'
   ?'[data-door-segment="'+CSS.escape(pick.segmentId)+'"] [data-door-field=top]'
   :'[data-builder-value="'+CSS.escape(field)+'"]');
  if(!input||input.disabled)return;
  const label=input.closest('label.quantity-label');
  for(let group=input.closest('details');group;group=group.parentElement.closest('details'))group.open=true;
  if(anchor&&label?.showPopover){
   const canvas=host.querySelector('[data-builder-preview]').getBoundingClientRect();
   const mirror=document.createElement('div');
   mirror.className='builder-measure-reference';mirror.setAttribute('aria-hidden','true');
   const name=label.firstChild.textContent;
   const reflect=()=>{mirror.textContent=name+'  '+input.value;};
   reflect();label.before(mirror);
   label.setAttribute('popover','manual');label.classList.add('builder-inline-measure');
   const width=Math.min(252,canvas.width-16);
   const left=Math.max(canvas.left+8,Math.min(canvas.right-width-8,anchor.x-width/2));
   const top=Math.max(canvas.top+8,Math.min(canvas.bottom-90,anchor.y+(anchor.y+112<canvas.bottom?20:-92)));
   label.style.setProperty('--measure-x',left+'px');label.style.setProperty('--measure-y',top+'px');
   label.style.setProperty('--measure-width',width+'px');
   label.showPopover();
   input.addEventListener('input',reflect);
   input.addEventListener('blur',()=>{
    input.removeEventListener('input',reflect);
    mirror.remove();label.removeAttribute('popover');label.classList.remove('builder-inline-measure');
    for(const key of ['x','y','width'])label.style.removeProperty('--measure-'+key);
   },{once:true,capture:true});
  }else input.scrollIntoView({block:'nearest'});
  input.focus({preventScroll:true});input.select();
 }
 function bindQuantity(input,key,candidate,commit,showCandidate,options={}){
  if(input.disabled)return;
  const badge=input.closest('.cabinet-design').querySelector('[data-builder-draft]');
  const field=key.split('.').pop();
  const angle=/angle$/i.test(field),ratio=['foldShare','progress','extension','tray_extension'].includes(field);
  const kind=angle?'angle':ratio?'ratio':['lanes','vent_rows','vent_columns'].includes(field)?'count':/gap$/i.test(field)&&!['lowerGap','upperGap'].includes(field)?'gap':/thickness$/i.test(field)?'board':'length';
  const unit=angle?'°':ratio||kind==='count'?'':'mm';
  if(!input.id)input.id='builder-'+key;
  const base=input.value===''?undefined:Number(input.dataset.rawValue??input.value);
  if(!input.title)input.title=kind!=='count'&&Number.isFinite(base)
   ?'拖动标签或用 ↑ ↓ 调整，Shift 加速，Alt 精调。Enter 确认，Esc 恢复'
   :'输入数值后按 Enter 确认，Esc 恢复';
  let previewing=false;
  FurnishField.bind(input,{
   base,scope:'.cabinet-design .builder-properties',
   unit,kind,candidate,commit,
   onInvalid:message=>{
    const title=input.closest('label')?.firstChild?.textContent?.trim()||'尺寸';
    feedbackError(input.closest('.cabinet-design'),title+'未应用，已恢复原值。'+message,input);
   },
   show:next=>{showCandidate(next);previewing=true;badge.textContent='参数预览中';},
   restore:()=>{
    if(!previewing)return;
    previewing=false;
    showCandidate(null);
    badge.textContent=draftLabel(badge.hasAttribute('data-dirty'));
   },
   ...options
  });
 }
 function mountFeedback(host){
  const bar=host.querySelector('.builder-feedback'),hint=bar.querySelector('[data-builder-drop-status]');
  const alert=host.querySelector('[data-builder-error],[data-assembly-error],[data-corner-error]');
  const undo=panelButton('撤销删除',()=>host.querySelector('[data-builder-undo],[data-corner-undo]').click());
  const dismiss=panelButton('关闭提示',()=>feedbackError(host,''));
  const locate=panelButton('返回字段',()=>{
   const field=host.querySelector('[data-feedback-field]');
   if(!field)return;
   for(let d=field.closest('details');d;d=d.parentElement.closest('details'))d.open=true;
   field.scrollIntoView({block:'nearest'});field.focus({preventScroll:true});
  });
  undo.hidden=locate.hidden=true;undo.dataset.undoRemoval='';locate.dataset.feedbackLocate='';
  dismiss.dataset.feedbackDismiss='';alert.tabIndex=-1;
  hint.setAttribute('role','status');bar.append(undo,alert,locate,dismiss);
  // A pointer click can blur an invalid quantity before the save action runs.
  host.closest('.dlg-box').querySelector('#dlgActions .primary').addEventListener('click',e=>{
   const field=host.querySelector('.quantity[data-feedback-field]:not([data-restored-seen])');
   if(!field)return;
   e.stopPropagation();
   locate.click();
   field.dataset.restoredSeen='';
  });
  host.addEventListener('input',e=>{
   if(e.target.matches('[data-feedback-field]'))feedbackError(host,'');
  });
 }
 function feedbackError(host,message,field){
  if(!host)return;
  const alert=host.querySelector('[data-builder-error],[data-assembly-error],[data-corner-error]');
  host.querySelector('[data-feedback-field]')?.removeAttribute('data-feedback-field');
  const locate=host.querySelector('[data-feedback-locate]');
  if(locate)locate.hidden=!field;
  if(field){field.dataset.feedbackField='';delete field.dataset.restoredSeen;}
  alert.textContent=message;
 }
 function feedbackHint(host,message,valid=true,removal=false){
  if(!host)return;
  const hint=host.querySelector('[data-builder-drop-status]');
  if(hint.textContent!==message)hint.textContent=message;
  hint.dataset.valid=String(valid);
  host.querySelector('[data-undo-removal]').hidden=!removal;
 }
 function removed(host,label){
  feedbackHint(host,'已从草稿移除'+label,true,true);
 }
 function emptyCanvas(host){
  const surface=host.querySelector('[data-builder-preview]');
  if(!surface||surface.querySelector('.builder-empty'))return;
  const empty=document.createElement('section');
  empty.className='builder-empty';
  empty.innerHTML='<h3>开始搭建柜体</h3><p>先放入柜箱，再添加层板、隔板或门组。</p>';
  const add=panelButton('添加空柜箱',()=>host.querySelector('[data-card-kind=box]').click());
  add.classList.add('primary');
  empty.append(add,panelButton('选择用途搭配',()=>host.querySelector('[data-builder-starters]').click()));
  empty.addEventListener('pointerdown',e=>e.stopPropagation());
  surface.append(empty);
 }
 function cabinetGuard(getHost,changed,pending=()=>0){
  let accepted=false;
  return {
   accept(){accepted=true;},
   beforeClose(){
    const host=getHost();
    if(accepted||!host)return true;
    const opened=host.querySelector('dialog[open]');
    if(opened){opened.close();return false;}
    const name=host.querySelector('[data-builder-name],[data-native-name],[data-corner-name]');
    if(!changed()&&name.value.trim())return true;
    const trigger=document.activeElement;
    const count=pending(),invalid=!name.value.trim()||host.hasAttribute('data-empty-cabinet');
    const dialog=cabinetDialog(host,'退出柜体编辑？',`
     <div class="builder-exit-copy"><p>「${esc(name.value.trim()||'未命名柜体')}」还有未应用的修改。</p>
      <p class="cab-hint">放弃后将丢失本次修改${count?'和 '+count+' 个待保存组件':''}。原方案保持不变。</p>
      ${invalid?'<p data-review-error role="alert">'+(!name.value.trim()?'请先填写柜体名称。':'请先添加柜箱。')+'</p>':''}
     </div>
     <div data-draft-exit class="builder-exit-actions">
      <button type="button" class="btn" data-stay>继续编辑</button>
      <button type="button" class="btn" data-discard>放弃草稿</button>
      <button type="button" class="btn primary" data-apply ${invalid?'disabled':''}>保存柜体搭建</button>
     </div>`,'builder-exit-dialog');
    const stay=dialog.querySelector('[data-stay]');
    dialog.querySelector('[data-discard]').onclick=()=>{accepted=true;dialog.close('discard');closeDialog();};
    dialog.querySelector('[data-apply]').onclick=()=>{
     dialog.close('apply');
     document.querySelector('#dlgActions [data-i].primary').click();
     if(host.isConnected)host.querySelector('.builder-feedback [role=alert]:not(:empty)')?.focus();
    };
    dialog.addEventListener('close',()=>{
     if(!dialog.returnValue&&trigger?.isConnected)trigger.focus({preventScroll:true});
    },{once:true});
    stay.onclick=()=>dialog.close();stay.focus();
    return false;
   }
  };
 }
 function draftLabel(dirty){return dirty?'草稿待应用':'草稿未修改';}
 function draftStatus(host,dirty,empty){
  const badge=host.querySelector('[data-builder-draft]');
  badge.textContent=draftLabel(dirty);
  badge.toggleAttribute('data-dirty',dirty);
  host.toggleAttribute('data-empty-cabinet',empty);
  if(!host.querySelector('[data-builder-placing=true]'))
   feedbackHint(host,host.id==='corner-builder'?'按同一外墙角量取两边外长':empty?'可从组件库拖入柜箱，也可选择用途搭配。':'选择柜箱或部件调整参数，拖入组件可预览安装位置。');
 }
 function workspaceTools(){return `<div class="builder-toolbar" role="group" aria-label="柜体画布工具"><span data-builder-size></span><div class="builder-tool-group" role="group" aria-label="草稿历史"><button type="button" class="btn" data-builder-undo>撤销</button><button type="button" class="btn" data-builder-redo>重做</button></div><div class="builder-tool-group" role="group" aria-label="画布视图"><button type="button" class="btn" data-builder-view aria-pressed="false" title="切换三维检查与正视搭建">三维检查</button><button type="button" class="btn" data-builder-dual disabled aria-pressed="false" title="正视编辑与三维选件联动">双视图</button><button type="button" class="btn" data-builder-fit title="恢复默认机位和缩放">适应画布</button></div><div class="builder-tool-group" role="group" aria-label="清单与比较"><button type="button" class="btn" data-builder-inventory>构件清单</button><button type="button" class="btn" data-builder-compare>效果比较</button></div></div><section class="builder-equalize" aria-label="均分尺寸"><div class="builder-equalize-actions"><b>均分</b><button type="button" class="btn" data-builder-equal-bays>左右分格</button><button type="button" class="btn" data-builder-equal-boxes>柜箱等宽</button><button type="button" class="btn" data-builder-equal>活动层板</button><button type="button" class="btn" data-builder-equal-fixed>固定层板</button><label>柜箱范围<select data-builder-equal-scope><option value="row">当前横排</option><option value="all">整组柜箱</option><option value="selected">指定柜箱</option></select></label></div><div data-builder-equal-selection hidden></div><p data-builder-equal-context></p></section><details class="builder-display"><summary>显示与编辑选项</summary><div class="builder-display-controls">${cabinetViewTools('builder',{expand:false})}<label>门板显示<select data-builder-doors><option value="auto">自动</option><option value="normal">正常显示</option><option value="hidden">隐藏门板</option><option value="ghost">半透明门板</option></select></label><label><input data-builder-dimensions type="checkbox" role="switch" checked>尺寸标注</label><label><input data-builder-snap type="checkbox" role="switch" checked>吸附</label><button type="button" class="btn" data-builder-open-all>全部打开</button><button type="button" class="btn" data-builder-close-all>全部关闭</button><button type="button" class="btn" data-builder-space>草稿空间核对</button></div><p data-builder-space-result role="status"></p></details>`;}
 function surfaceOptions(value){
  return FurnishProducts.cabinetAppearance.options.map(({id,name})=>
   `<option value="${id}" ${value===id?'selected':''}>${esc(name)}</option>`).join('');
 }
 function bodyAppearance(host,f,record,error){
  let node=host.querySelector('[data-cabinet-body-appearance]');
  if(!node){node=document.createElement('fieldset');node.dataset.cabinetBodyAppearance='';const summary=host.querySelector(':scope > summary');if(summary)(host.querySelector(':scope > .builder-overall-size')??summary).after(node);else host.prepend(node);}
  const rule=FurnishProducts.cabinetAppearance,value=(f.kitchen??f.cabinet)?.appearance?.bodySurface;
  node.innerHTML=`<legend>整组柜身</legend><label>饰面<select data-cabinet-body-surface>
   ${value===undefined?'<option value="" selected disabled>原饰面</option>':''}
   ${surfaceOptions(value)}</select></label><p>适用于柜身和开放格。单独设置的部件优先。</p>`;
  node.querySelector('select').onchange=e=>{try{record(rule.withBodySurface(f,e.target.value));}catch(e){error(e.message);}};
 }
 function plinthAppearance(host,f,record,error){
  host=host.querySelector(':scope > .builder-overall')??host;
  bodyAppearance(host,f,record,error);
  let node=host.querySelector('[data-shared-plinth]');if(!node){node=document.createElement('fieldset');node.dataset.sharedPlinth='';host.append(node);}const rule=FurnishProducts.cabinetAppearance,value=(f.kitchen??f.cabinet)?.appearance?.plinth;
  node.innerHTML=`<legend>整组踢脚外观</legend><label><input type="checkbox" data-plinth-unified ${value?'checked':''}>统一各段踢脚</label><label>颜色<input type="color" data-plinth-color value="${value?.color??'#303438'}" ${value?'':'disabled'}></label><label>饰面<select data-plinth-surface ${value?'':'disabled'}>${surfaceOptions(value?.surface??'solid')}</select></label><p>统一时替换各段踢脚的单独外观；柜门、柜身与支撑位置保持。</p>`;
  for(const input of node.querySelectorAll('input,select'))input.onchange=()=>{try{record(rule.withPlinth(f,node.querySelector('[data-plinth-unified]').checked?{color:node.querySelector('[data-plinth-color]').value,surface:node.querySelector('[data-plinth-surface]').value}:undefined));}catch(e){error(e.message);}};
 }
 function groupTools(host,draft,pick,record,error,showCandidate){
  const B=FurnishCabinetBuilder,{box,component}=B.selection(draft,pick);
  if(!component||pick.board)return;
  const anchor=host.querySelector('h3');
  function panel(title,markup){
   const node=document.createElement('details');
   node.className='builder-group';
   node.innerHTML='<summary>'+title+'</summary>'+markup;
   anchor.after(node);
   return node;
  }
  if(FurnishProducts.cabinetAppearance.componentKinds.includes(component.kind)){
   const targets=draft.cabinet.boxes.flatMap((b,index)=>b.components.filter(c=>c.kind===component.kind)
    .map((c,i)=>({boxId:b.id,componentId:c.id,label:'柜箱 '+(index+1)+' · '+(B.palette.find(v=>v.kind===c.kind)?.name??c.kind)+' '+(i+1)})));
   if(targets.length>1){
    const node=panel('批量编辑同类部件',targets.map((t,i)=>
     `<label><input type="checkbox" data-target="${i}" ${t.boxId===box.id&&t.componentId===component.id?'checked':''}>${esc(t.label)}</label>`).join('')+
     `<button class="btn" type="button" data-batch-all>全选</button>
      <label>修改项目<select data-batch-field><option value="color">颜色</option>${['shelf','panel'].includes(component.kind)?'<option value="depth">实体深度 mm</option><option value="front">前沿退让 mm</option>':''}</select></label>
      <label data-batch-value></label>
      <button class="btn" type="button" data-batch-apply>应用到勾选项</button>`);
    const inputs=[...node.querySelectorAll('[data-target]')],field=node.querySelector('select');
    let value;
    const checked=()=>inputs.filter(el=>el.checked).map(el=>targets[el.dataset.target]);
    const current=target=>{
     const info=B.shelfInfo(draft,target);
     return field.value==='depth'?info.depth:info.insets.front;
    };
    function calculate(){
     const list=checked();
     if(!list.length||!value.value.trim())throw Error('请勾选部件并填写数值');
     let next=draft;
     for(const target of list){
      try{
       if(field.value==='color')next=B.update(next,target,{color:value.value});
       else{
        const amount=FurnishQuantity.parse(value.value,{base:current(target)});
        next=B.editBoardShape(next,target,{[field.value]:amount});
       }
      }catch(e){throw Error(target.label+' · '+e.message);}
     }
     return next;
    }
    function resetValue(){
     const label=document.createElement('label');
     label.dataset.batchValue='';
     node.querySelector('[data-batch-value]').replaceWith(label);
     value=document.createElement('input');
     value.setAttribute('aria-label','批量设置值');
     if(field.value==='color'){
      label.textContent='颜色';value.type='color';value.value=component.color??draft.color??'#f3f1ec';
      label.append(value);return;
     }
     const values=checked().map(current),same=values.every(v=>v===values[0]);
     label.textContent=field.value==='depth'?'实体深度 mm':'前沿退让 mm';
     value.value=same&&values.length?values[0]:'';
     value.placeholder=values.length?'混合值，可输入 +=5':'请勾选部件';
     label.append(value);
     bindQuantity(value,'batch.'+field.value,calculate,null,showCandidate,{
      staged:true,scope:'[data-batch-value]',expression:!same
     });
    }
    node.querySelector('[data-batch-all]').onclick=()=>{
     const on=inputs.some(el=>!el.checked);for(const el of inputs)el.checked=on;
     if(field.value!=='color')resetValue();
    };
    for(const el of inputs)el.onchange=()=>{if(field.value!=='color')resetValue();};
    field.onchange=resetValue;resetValue();
    node.querySelector('[data-batch-apply]').onclick=()=>{try{record(calculate());}catch(e){error(e.message);}};
   }
  }
  if(component.kind!=='shelf')return;
  const run=B.shelfRun(draft,pick);
  if(run.length<2)return;
  const node=panel('锁定净高并均分余量',`<p>从下往上，填写要固定的净高，留空自动均分。仅本次调整生效。</p>
   <label>柜箱外高 mm<input type="number" data-run-height value="${box.h}"></label>`+
   run.map((g,i)=>`<label>第 ${i+1} 格 · 现高 ${+g.height.toFixed(2)} mm<input type="number" data-run-gap step="any" placeholder="自动"></label>`).join('')+
   '<output aria-live="polite"></output><button class="btn" type="button" data-run-apply>应用分配</button>');
  const output=node.querySelector('output'),apply=node.querySelector('[data-run-apply]');
  function calculate(){
   const locks=gaps.map((el,i)=>el.value.trim()?FurnishQuantity.parse(el.value,{base:run[i].height}):null);
   return B.distributeShelves(draft,pick,FurnishQuantity.parse(height.value,{base:box.h}),locks);
  }
  const height=node.querySelector('[data-run-height]'),gaps=[...node.querySelectorAll('[data-run-gap]')];
  const staged={staged:true,scope:'.builder-group:has([data-run-apply])'};
  bindQuantity(height,'run.height',calculate,null,showCandidate,staged);
  gaps.forEach((input,i)=>bindQuantity(input,'run.'+i,calculate,null,showCandidate,{
   ...staged,base:run[i].height,parse:(raw,options)=>raw.trim()?FurnishQuantity.parse(raw,options):null,
   format:n=>n===null?'自动均分':String(n)
  }));
  node.oninput=()=>{
   try{
    const result=B.shelfRun(calculate(),pick);
    output.textContent='调整后净高（从下往上） '+result.map(g=>+g.height.toFixed(2)).join(' / ')+' mm';
    output.classList.remove('project-error');
   }catch(e){output.textContent=e.message;output.classList.add('project-error');}
  };
  apply.onclick=()=>{try{record(calculate());}catch(e){error(e.message);}};

 }
 function componentInspector({showCandidate,host,draft,selected,record,error,choose,arm,savePreset,preview,setFront,status,disabledBoxFields={},selectionKey=JSON.stringify(selected)}){
  const B=FurnishCabinetBuilder,copy=structuredClone,nameOf=kind=>B.palette.find(p=>p.kind===kind)?.name??kind;
  const number=(key,label,value,min=0,max=6000)=>`<label>${label}<input data-builder-value="${key}" type="number" step="any" min="${min}" max="${max}" data-raw-value="${value}" value="${Number(value.toFixed(3))}"></label>`;
  const select=(key,label,value,items)=>`<label>${label}<select data-builder-value="${key}">${items.map(([v,text])=>`<option value="${v}" ${v===value?'selected':''}>${text}</option>`).join('')}</select></label>`;
  // These readouts describe the same candidate as the canvas. Never replace the
  // user's expression or use the rounded display values as inputs to another edit.
  function closedMeasure(value){
   const rows=FurnishCabinetMotion.boards(value,{includeStatic:true}).filter(v=>{
    const meta=v.metadata.cabinetBuilder;
    return meta?.boxId===selected.boxId&&meta.componentId===selected.componentId&&(!selected.board||v.metadata.cabinetSection===selected.board);
   });
   if(!rows.length)return '';
   const points=rows.flatMap(v=>v.poly),fmt=v=>Number(v.toFixed(2));
   const span=axis=>Math.max(...points.map(p=>p[axis]))-Math.min(...points.map(p=>p[axis]));
   const h=Math.max(...rows.map(v=>v.top))-Math.min(...rows.map(v=>v.bottom));
   return `闭合实体：宽 ${fmt(span(0))} × 深 ${fmt(span(1))} × 高 ${fmt(h)} mm`;
  }
  function componentMeasures(value){
   const {box:b,component:p}=B.selection(value,selected),fmt=n=>Number(n.toFixed(2));
   if(!p)return {};
   if(B.horizontalSelection(value,selected)){
    const v=B.shelfInfo(value,selected);
    return {
     summary:`下方净高 ${fmt(v.lower.height)} · 上方净高 ${fmt(v.upper.height)} mm`,
     size:`实体宽 ${fmt(v.width)} × 深 ${fmt(v.depth)} × 厚 ${fmt(v.thickness)} mm；宽度随所属隔间，板厚随柜箱。`,
     fields:{shelfPosition:v.position,lowerGap:v.lower.height,upperGap:v.upper.height,front:v.insets.front,
      back:v.insets.back,boardDepth:v.depth,boardWidth:v.width,edgeGap:v.shape.edgeGap},shelf:v
    };
   }
   if(p.kind==='divider'){
    const v=B.dividerInfo(value,selected);
    return {summary:`左净宽 ${fmt(v.left)} + 板厚 ${fmt(b.thickness)} + 右净宽 ${fmt(v.right)} mm`,
     fields:{leftNet:v.left,rightNet:v.right,dividerX:v.position},divider:v};
   }
   if(p.kind==='rail'){
    const width=B.bays(b).find(v=>v.id===p.bay).width,railLength=width-2*p.endGap;
    return {summary:`净宽 ${fmt(width)} − 两端各 ${fmt(p.endGap)} = 杆长 ${fmt(railLength)} mm`,fields:{railLength,endGap:p.endGap}};
   }
   if(p.kind==='topClosure')return {summary:`箱体 ${fmt(B.bodyHeight(b))} + 顶封板 ${fmt(p.height)} = 完成高 ${fmt(b.h)} mm`};
   if(p.kind==='plinth')return {summary:`底座高 ${fmt(p.height)} · 前沿内退 ${fmt(p.inset)} mm`};
   if(p.kind==='trim')return {summary:`收口宽 ${fmt(p.size)} mm · 整组外包 ${[value.w,value.d,value.h].map(fmt).join(' × ')} mm`};
   if(p.kind==='openZone'){
    const zoneFrom=p.from*B.bodyHeight(b),zoneTo=p.to*B.bodyHeight(b);
    return {summary:`净底 ${fmt(zoneFrom)} · 净顶 ${fmt(zoneTo)} mm`,fields:{zoneFrom,zoneTo,zoneHeight:zoneTo-zoneFrom}};
   }
   return {};
  }
  function renderInspector(){const {box:b,component:p}=B.selection(draft,selected),inner=b?B.innerHeight(b):0,limits=b?B.boxLimits(b):{},horizontal=B.horizontalSelection(draft,selected);let html='';
   const measures=componentMeasures(draft);
   const rows=b?B.measurements(draft).filter(v=>v.boxId===b.id&&(!p?.bay||v.bay===p.bay)):[];
   const widths=rows.flatMap(row=>row.doorWidths.filter(d=>!p||d.componentId===p.id).map(d=>{
    const door=b.components.find(c=>c.id===d.componentId),index=b.components.filter(c=>c.kind===door.kind).indexOf(door)+1;
    const segment=door.segments?.findIndex(s=>s.id===d.section);
    const label=door.kind==='splitDoor'?(d.section==='lower'?'下段':'上段'):segment>=0?'第 '+(segment+1)+' 段':'';
    return `<p>${p?'':nameOf(door.kind)+' '+index+' · '}${label} <strong>门板宽 ${Number(d.width.toFixed(2))} mm</strong>${d.count>1?' × '+d.count+' 扇':''}</p>`;
   })).join('');
   if(!b){html='<h3>整组柜体</h3><p>选中柜箱或部件后，可在这里调整尺寸、结构和外观。</p>';}
   else if(!p){html=`<h3>柜箱尺寸 · mm</h3><div class="form builder-box-fields">${number('w','外宽',b.w,limits.w.min,limits.w.max)}${number('d','总深',b.d,limits.d.min,limits.d.max)}${number('h','外高',b.h,200,3200)}${number('thickness','板厚',b.thickness,12,30)}${number('backThickness','背板厚（0 无背板）',b.backThickness,0,50)}</div><label><input type="checkbox" data-builder-value="bottom" ${b.bottom?'checked':''}>保留箱体底板</label><p>外宽和外高按柜箱外沿量取。调整外尺寸时内部组件随净空适配，板厚保持。</p>${widths}${b.attach?`<h4>柜箱连接</h4>${select('attachTarget','连接柜箱',b.attach.boxId,draft.cabinet.boxes.filter(p=>p.id!==b.id).map(p=>[p.id,'柜箱 '+(draft.cabinet.boxes.indexOf(p)+1)]))}${select('attachSide','拼接位置',b.attach.side,[['left','左侧'],['right','右侧'],['top','上方'],['bottom','下方']])}${number('attachGap','拼接间距 mm',b.attach.gap??0,0,300)}${select('attachAlign','前后对齐基准',b.attach.align??'back',[['back','背板外沿'],['front','前面板外沿'],['center','柜体中心'],['custom','自定义背沿偏移']])}${number('attachOffset','基准偏移 mm（正值向前）',b.attach.offset??0,-1200,1200)}`:'<p>此箱为组合起点。</p>'}<p>净宽：${B.bays(b).map(b=>Number(b.width.toFixed(2))).join(' / ')} mm</p>`;}
   else{html=`<h3>${horizontal?'层板':esc(B.isPlinth(p)?'踢脚':p.name??nameOf(p.kind))}</h3>${widths}`;
    if(measures.summary)html+='<p data-component-measures>'+measures.summary+'</p>';
    const bool=(key,label,value)=>`<label><input data-builder-value="${key}" type="checkbox" ${value?'checked':''}>${label}</label>`;
    if(horizontal){const gap=measures.shelf;html+='<p data-builder-board-role>结构用途：'+horizontal.label+'</p>'+bool('removable','可拆卸（需要时可取下）',B.shelfRemovable(draft,selected))+(B.shelfRemovable(draft,selected)?bool('ignoreCollision','不参与碰撞检测（模拟取下）',B.shelfCollisionIgnored(draft,selected)):'')+'<p class="builder-removable-legend">紫色轮廓表示可拆卸，虚线表示不参与碰撞；橙色轮廓表示当前选中。尺寸标注仍按原安装位置。</p>'+number('shelfPosition','板底距当前柜箱底 mm',gap.position,gap.min,gap.max)+number('lowerGap','下方净高 mm',gap.lower.height,gap.lower.min,gap.lower.max)+number('upperGap','上方净高 mm',gap.upper.height,gap.upper.min,gap.upper.max)+'<p class="builder-field-caption">距柜箱外沿 · mm</p><div class="form">'+number('front','前沿退让',gap.insets.front,gap.insets.minFront,b.d-gap.insets.back-1)+number('back','后沿退让',gap.insets.back,gap.insets.minBack,b.d-gap.insets.front-1)+'</div>'+number('boardDepth','层板实体深 mm',gap.depth,1,b.d-gap.insets.minFront-gap.insets.back)+number('boardWidth','层板实体宽 mm',gap.width,Math.max(1,gap.maxWidth-2*FurnishProducts.cabinetBuilder.horizontal.maxEdgeGap),gap.maxWidth)+number('edgeGap','两侧各留缝 mm',gap.shape.edgeGap,0,FurnishProducts.cabinetBuilder.horizontal.maxEdgeGap)+bool('extendLeft','左端延伸一个板厚',gap.shape.extendLeft)+bool('extendRight','右端延伸一个板厚',gap.shape.extendRight)+bool('face','覆盖门面宽度',gap.shape.face)+'<p data-builder-board-size>'+measures.size+'</p>';if(selected.board)html+='<button type="button" class="btn" data-builder-zone-parent>编辑所属开放区</button>';}
    if(p.kind==='board')html+=`<label>板件名称<input data-builder-value="name" value="${esc(p.name)}"></label>`+['w','h','d','x','y','z'].map((k,i)=>number(k,['实体宽 mm','实体高 mm','实体深 mm','中心左右 mm','中心距柜底 mm','中心前后 mm'][i],p[k],i<3?1:-6000,6000)).join('');if(p.kind==='deviceBay')html+=number('height','设备预留净高 mm',p.height,100,b.h)+number('depth','设备预留净深 mm',p.depth,150,1200)+number('rear','设备位后沿 mm',p.rear,-1200,1200);if(p.profile)html+='<p>保留原板件形状；修改门型、把手、抽屉列数或层板形状时按所选乐高组件重新构造。</p>';if(p.kind==='divider'){
     const v=measures.divider;
     html+=number('leftNet','左侧隔间净宽 mm',v.left,v.left+v.min-v.position,v.left+v.max-v.position)
      +number('rightNet','右侧隔间净宽 mm',v.right,v.right+v.position-v.max,v.right+v.position-v.min)
      +number('dividerX','隔板中心距左内侧 mm',v.position,v.min,v.max);
    }
    if(p.bay!==undefined)html+=select('bay','所属隔间',p.bay,B.bays(b).map((v,i)=>[v.id,'隔间 '+(i+1)+' · 净宽 '+Number(v.width.toFixed(1))]));
    if(['door','splitDoor','multiDoor'].includes(p.kind)){
     const rule=FurnishProducts.cabinetBuilder.sideHinge;
     html+=select('hingeCount','侧开门铰链 · 每扇',p.hingeCount??rule.defaultCount,rule.counts.map(n=>[n,n?n+' 只 · 35 mm 杯铰':'不显示']))+'<small>示意联动 · 门高 ≥320、宽 ≥100、厚 15–24 mm。孔位和承重待复核。</small>';
    }
    if(['door','splitDoor'].includes(p.kind))html+=select('mode','门组开向',p.mode,[['left','左铰链'],['right','右铰链'],['double','左右对开'],['up','上翻'],['down','下翻']])+select('handle','把手',p.handle,[['bar','长条'],['knob','圆钮'],['none','无把手']])+select('finish','饰面',p.finish,[['solid','素色'],['wood','木色'],['glass','玻璃']])+number('maxAngle','最大开启角 °',p.maxAngle,1,180)+`<label>门板颜色<input data-builder-value="color" type="color" value="${p.color??draft.color??FurnishCabinet.palette.front}"></label>`;
    if(p.kind==='door')html+=number('angle','当前开启角 °',p.open?p.angle??p.maxAngle:0,0,p.maxAngle);
    if(p.kind==='splitDoor'){const parts=B.fronts(draft).filter(v=>v.componentId===p.id),low=parts.find(v=>v.section==='lower'),total=parts.reduce((n,v)=>n+v.furniture.h,0);html+=number('splitLevel','门缝中心距柜底 mm',low.y-B.layout(draft).find(v=>v.box.id===b.id).y+low.furniture.h,60,b.h-60)+`<p>上下两段独立开合，分界两侧各留1mm边缝；当前门段总范围 ${Number(total.toFixed(2))} mm。</p>`;for(const [section,label]of [['lower','下段'],['upper','上段']])html+=number(section+'Angle',label+'开启角 °',p[section].open?p[section].angle??p.maxAngle:0,0,p.maxAngle)+`<button type="button" class="btn" data-builder-section="${section}">${p[section].open?'关闭':'打开'}${label}门</button>`;}
    if(p.kind==='topClosure')html+=number('height','顶封板高 mm',p.height,0,300)+number('doorGap','门顶距完成顶 mm',p.doorGap,0,50)+`<p>封板在全盖门后，门顶保留退让；0沿用1mm边缝。</p>`;
    if(p.kind==='rail')html+=number('level','杆心距底板基准 mm',p.at*inner,B.componentEditInfo(draft,selected).min,B.componentEditInfo(draft,selected).max)+number('railLength','挂衣杆实体长 mm',B.bays(b).find(v=>v.id===p.bay).width-2*p.endGap,B.componentSizeInfo(draft,selected,'railLength').min,B.componentSizeInfo(draft,selected,'railLength').max)+number('depth','杆心距柜背外沿 mm',p.depth,b.backThickness+p.size/2,B.frontDepth(b)-p.size/2)+number('size','方杆截面 mm',p.size,16,40)+number('endGap','端部间距 mm',p.endGap,0,50)+'<p>拖动挂衣杆可上下定位，杆长、前后位置及截面可在此调整。实际实体参与净空碰撞；衣架与衣物预留、五金承重需另行核对。</p>';
    if(p.kind==='foldDoor')html+=select('side','主门伸出方向',p.side,[['right','局部右侧'],['left','局部左侧']])+number('x','主轴左右 mm（柜箱中心基准）',p.x,-6000,6000)+number('z','主轴前后 mm（柜箱中心基准）',p.z,-6000,6000)+number('bottom','门底距柜箱底 mm',p.bottom,0,b.h-60)+number('height','门片实体高 mm',p.height,60,b.h-p.bottom)+number('primaryWidth','主门片实体宽 mm',p.primaryWidth,60,1200)+number('secondaryWidth','副门片实体宽 mm',p.secondaryWidth,60,1200)+number('jointGap','门间接缝 mm',p.jointGap,0,30)+number('edgeGap','副片前向偏移 mm',p.edgeGap,0,30)+number('maxAngle','主门全开限位 °',p.maxAngle,1,180)+number('foldAngle','副门折叠限位 °',p.foldAngle,0,120)+select('sequence','双轴运动路径',p.sequence,[['fold-first','先折副门，再开主门'],['simultaneous','两轴同步（比较方案）']])+number('foldShare','先折阶段占行程比例',p.foldShare,.05,.95)+number('progress','开启进度 0–1',p.progress,0,1)+bool('open','启用当前开启进度',p.open)+`<label>门面颜色<input data-builder-value="color" type="color" value="${p.color??draft.color??'#e9e5de'}"></label><p>门边双轴为可编辑布局路径；实际铰链偏置、孔位及机构约束须按厂家复核。空间核对始终检查完整行程。</p>`;
    if(p.kind==='multiDoor'){const row=B.derived(draft).find(v=>v.box.id===b.id),range=B.frontRange(row,row.maps.find(v=>v.bay===p.bay),p);html+=number('rangeBottom','门组原下缘距柜底 mm（整体移动）',range.bottom+(p.drop??0),0,b.h)+number('rangeTop','门组上缘距柜底 mm',range.top,0,b.h)+number('rangeHeight','门组覆盖高 mm（含下延）',range.top-range.bottom,B.componentSizeInfo(draft,selected,'rangeHeight').min,B.componentSizeInfo(draft,selected,'rangeHeight').max)+number('drop','门板向下延伸 mm',p.drop??0,0,300)+multiDoorFields(b,p)+'<p>在“选择编辑”模式拖动门面可移动整组；拖动门缝标注可调整分段。开合模式仍可单击门扇。</p>';}

    if(p.kind==='openZone'&&!horizontal)html+=number('zoneFrom','开放区净底距柜底 mm（整体移动）',p.from*B.bodyHeight(b),0,B.bodyHeight(b))+number('zoneTo','开放区净顶距柜底 mm',p.to*B.bodyHeight(b),0,B.bodyHeight(b))+number('zoneHeight','开放区净高 mm',(p.to-p.from)*B.bodyHeight(b),B.componentSizeInfo(draft,selected,'zoneHeight').min,B.componentSizeInfo(draft,selected,'zoneHeight').max)+select('side','侧开口',p.side,[['none','无'],['left','左侧'],['right','右侧'],['both','两侧']])+number('rearLip','侧开口保留后沿 mm',p.rearLip,0,b.d)+bool('back','保留背板',p.back)+bool('lower','下边界结构板',p.lower)+bool('upper','上边界结构板',p.upper)+number('lowerFront','下板前沿退让 mm',p.lowerFront,0,b.d)+number('upperFront','上板前沿退让 mm',p.upperFront,0,b.d)+bool('extendSides','边界板延伸至侧开口外沿',p.extendSides)+bool('backAtPanels','背板连续穿过边界板高度',p.backAtPanels)+bool('light','顶部灯条实体',p.light)+'<p>拖动空腔可整区移动，净高调整上边界；点选边界层板可单独编辑。净空仍按实际板件判定。</p>';

    if(p.kind==='drawers')html+=select('handle','把手',p.handle??'bar',[['bar','长条'],['knob','圆钮'],['none','无把手']]);
    if(p.kind==='drawerModule'){const v=B.drawerInfo(draft,selected);html+=number('drawerBottom','抽盒底基准距柜底 mm',v.position,v.min,v.max)+number('height','抽屉层高 mm',p.height,60,600)+number('lanes','并列抽屉数',p.lanes,1,8)+number('boxTopInset','抽盒上沿退让 mm',p.boxTopInset,0,p.height-40)+number('frontBottomOffset','抽面下边相对偏移 mm',p.frontBottomOffset,-300,300)+number('frontTopOffset','抽面上边相对偏移 mm',p.frontTopOffset,-300,300)+select('handle','把手',p.handle,[['bar','长条'],['knob','圆钮'],['none','无把手']])+`<p>拖动抽屉上下定位；方向键10 mm，Shift精调1 mm。可调 ${Number(v.min.toFixed(2))}–${Number(v.max.toFixed(2))} mm，保留原抽出状态。</p>`;}
    if(p.kind==='slidingTop')html+=number('cableGap','上盖后方藏线空隙 mm',p.cableGap,0,150)+'<p>上盖、前板和左右侧板一起抽出，底部和后侧敞开；抽出行程为柜深的70%。添加时移除固定顶板，并保留其他隔间顶板。</p>';
    if(p.kind==='slidingTop')html+=number('extension','抽出比例 0–1',p.extension??1,0,1);
    if(['door','splitDoor'].includes(p.kind))html+='<button type="button" class="btn" data-builder-convert-door>转为多段门／逐扇编辑</button>';
    if(p.kind==='drawers')html+=`<label>各层名义层高 mm（从下到上）<input data-builder-value="heights" value="${p.heights.join(', ')}"></label>`;
    if(['drawers','drawerModule'].includes(p.kind))html+=drawerOpeningFields(p);
    if(['door','foldDoor','drawers','drawerModule','slidingTop'].includes(p.kind))html+=`<button type="button" class="btn" data-builder-motion>${(['drawers','drawerModule'].includes(p.kind)?B.drawerStates(p).every(v=>v.open):p.open)?'关闭':'打开'}${nameOf(p.kind)}</button>`;
    if(B.isPlinth(p))html+=`<label>踢脚颜色<input data-builder-value="color" type="color" value="${B.plinthColor(draft,p)}"></label><button type="button" class="btn" data-builder-reset-plinth-color ${p.color===undefined?'disabled':''}>恢复默认颜色</button>`;
    if(p.kind==='plinth')html+=number('height','踢脚高 / 地脚高 mm',p.height,0,250)+number('inset','前沿内退 mm',p.inset,0,300)+select('support','底座构造',p.support??'solid',[['solid','原实心底座'],['legs','调节脚＋卡扣踢脚板']])+(p.support==='legs'?bool('feet','保留支撑地脚',p.feet!==false)+bool('removed','拆下踢脚板（保留地脚）',!!p.removed)+'<p>踢脚板向外拆取；地脚与卡扣为布局示意，连接及承重另行深化。</p>':'');
    if(p.kind==='board'&&!p.profile){html+=bool('removable','可拆卸挡板',!!p.removable)+(p.removable?bool('removed','模拟拆下挡板',!!p.removed):'')+bool('ventEnabled','开贯通透气孔（板面宽×高）',!!p.vent);if(p.vent)html+='<div class="form">'+[['columns','孔列数'],['rows','孔行数'],['slotWidth','单孔宽 mm'],['slotHeight','单孔高 mm'],['gapX','横向孔间距 mm'],['gapY','竖向孔间距 mm']].map(([k,label])=>number('vent_'+k,label,p.vent[k],1,1000)).join('')+'</div><p>孔为真实贯通开口；孔数与面积不代表已满足灶具进风要求。</p>';}
    if(p.kind==='drawerModule'&&!p.profile){html+=number('travelMm','完全伸出行程 mm',B.linearTravel(b,p),1,b.d)+bool('removed','模拟整抽拆下检修',!!p.removed)+bool('trayEnabled','上方增加筷勺内抽（共用外抽面）',!!p.innerTray);if(p.innerTray)html+=number('tray_height','内抽总高 mm',p.innerTray.height,30,120)+number('tray_topInset','内抽顶距分区顶 mm',p.innerTray.topInset,0,p.height)+bool('tray_open','拉出筷勺内抽',p.innerTray.open)+number('tray_extension','内抽伸出比例 0–1',p.innerTray.extension,0,1)+'<p>先打开外抽，再拉内抽；内抽行程受外抽面限制。实际滑轨、承重及拆卸扣件待选五金。</p>';}

    if(p.kind==='trim')html+=select('side','收口位置',p.side,[['left','左侧'],['right','右侧'],['top','顶部']])+number('size','收口宽 mm',p.size,1,100);
   }
   if(b){html+='<details class="builder-clearances"'+(p?'':' open')+'><summary>隔间净尺寸与柜箱分格</summary><p>闭合口径，按实际板件量取；开放边界按柜箱名义范围显示，不代表额外封板。</p>'+rows.map(v=>`<section><b>隔间 ${v.index+1} · 净宽 ${Number(v.width.toFixed(2))} mm</b>${v.spaces.map(g=>`<div data-builder-clearance>净高 ${Number(g.height.toFixed(2))} mm · 净深 ${[...new Set(g.depths.map(d=>Number(d.depth.toFixed(2))))].join(' / ')} mm</div>`).join('')}${v.bottomOpen?'<small>下部无底板，按柜底基准</small>':''}${v.topOpen?'<small>上部开放，按箱高基准</small>':''}${v.sideOpen?'<small>含侧开口，净宽为结构跨度</small>':''}</section>`).join('');const bay=p?.bay??selected?.bay??rows[0]?.bay;if(bay){const v=rows.find(v=>v.bay===bay);if(v)html+=number('bayNetWidth','当前隔间净宽 mm',v.width,100,3000);}html+='</details>';}
   if(b&&!p)html+=`<label><input data-builder-value="top" type="checkbox" ${b.top!==false?'checked':''}>保留固定顶板</label>`;
   if(p)html+='<p class="builder-measure">'+closedMeasure(draft)+'</p>';
   if(p&&B.drawerAppearance(p))html+=drawerAppearanceFields(p);
   else if(p&&FurnishProducts.cabinetAppearance.componentKinds.includes(p.kind))html+=appearanceFields(p);
   if(b&&!p)html+=appearanceFields(b);
   focusInspector(host,selectionKey);host.innerHTML=html+(b?'<div class="builder-selection-actions"><button type="button" class="btn" data-builder-copy>复制后放置</button><button type="button" class="btn" data-builder-remove>删除选中</button><button type="button" class="btn" data-builder-save-part>保存选中为组件</button></div>':'');
   if(p)groupTools(host,draft,selected,record,error,previewComponent);
   const resetDrawer=host.querySelector('[data-builder-reset-drawer-appearance]');if(resetDrawer)resetDrawer.onclick=()=>{try{record(B.update(draft,selected,{color:undefined,finish:undefined,surface:undefined}));}catch(e){error(e.message);}};
   host.querySelector('[data-builder-drawer-surface]')?.addEventListener('change',e=>{try{const value=e.target.value;record(B.update(draft,selected,{surface:value==='body-wood'?undefined:value||undefined,finish:value==='body-wood'?'wood':undefined}));}catch(e){error(e.message);}});
   const all=host.querySelector('[data-builder-drawer-all-extension]');
   if(all){
    if(!all.value)all.placeholder='混合值';
    bindQuantity(all,'drawer.all',value=>B.update(draft,selected,{open:value>0,extension:value/100}),next=>record(next),showCandidate,{unit:'%'});
   }
   const resetColor=host.querySelector('[data-builder-reset-plinth-color]');if(resetColor)resetColor.onclick=()=>{try{record(B.update(draft,selected,{color:undefined}));}catch(e){error(e.message);}};
   if(b?.carcass===false&&!p)for(const field of ['bottom','top'])disabledBoxFields[field]='原框架已保留为独立板件，请在结构树选择对应板件编辑尺寸或删除；新增柜箱使用标准框架设置。';if(!p)for(const [field,reason]of Object.entries(disabledBoxFields)){const input=host.querySelector('[data-builder-value="'+field+'"]');if(input){input.disabled=true;input.title=reason;if(b?.carcass===false&&['thickness','backThickness','bottom','top'].includes(field)){const hint=document.createElement('small');hint.className='muted';hint.textContent=reason;input.closest('label')?.appendChild(hint);}}}
   host.querySelectorAll('[data-builder-value]').forEach(input=>input.onchange=()=>{try{const values={};host.querySelectorAll('[data-builder-value]').forEach(el=>{const changed=el.type==='checkbox'?el.checked!==el.defaultChecked:el.tagName==='SELECT'?el.value!==el.querySelector('option[selected]')?.value:el.value!==el.defaultValue;if(changed&&!el.classList.contains('quantity')){if(el.type==='number'&&!el.value.trim())throw Error('请填写有效数值');values[el.dataset.builderValue]=el.type==='checkbox'?el.checked:el.type==='number'||el.dataset.builderValue==='hingeCount'?Number(el.value):el.value;}});record(componentChange(values));}catch(e){error(e.message);}});
   function componentChange(values){
    if(p?.kind==='door'&&values.angle!==undefined)values.open=values.angle>0;
    let special=null;for(const key of ['railLength','zoneHeight','rangeHeight',...(p?.kind==='rail'?['depth','size','endGap']:[])])if(values[key]!==undefined){special=B.editComponentSize(special??draft,selected,key,values[key]);delete values[key];}const descriptor=B.componentEditInfo(special??draft,{...selected,boundary:false});if(descriptor&&values[descriptor.field]!==undefined&&!horizontal){special=B.adjustComponent(special??draft,selected,values[descriptor.field]);delete values[descriptor.field];}if(values.bayNetWidth!==undefined){special=B.resizeBay(draft,selected,p?.bay??selected?.bay??'left',values.bayNetWidth);delete values.bayNetWidth;}if(horizontal){if(values.ignoreCollision!==undefined){special=B.setShelfCollisionIgnored(special??draft,selected,values.ignoreCollision);delete values.ignoreCollision;}if(values.removable!==undefined){special=B.markShelfRemovable(special??draft,selected,values.removable);delete values.removable;}for(const side of ['lower','upper'])if(values[side+'Gap']!==undefined){special=B.editShelfClearance(draft,selected,side,values[side+'Gap']);delete values[side+'Gap'];}if(values.shelfPosition!==undefined){special=B.moveShelf(draft,selected,values.shelfPosition);delete values.shelfPosition;}const shape={};for(const [key,target]of [['front','front'],['back','back'],['boardDepth','depth'],['boardWidth','width'],...FurnishProducts.cabinetBuilder.horizontal.shapeKeys.map(k=>[k,k])])if(values[key]!==undefined){shape[target]=values[key];delete values[key];}if(Object.keys(shape).length)special=B.editBoardShape(special??draft,selected,shape);}if(p?.kind==='divider'){const info=B.dividerInfo(draft,selected);for(const [key,sign,old]of [['leftNet',1,info.left],['rightNet',-1,info.right]])if(values[key]!==undefined){special=B.moveDivider(draft,selected,info.position+(values[key]-old)*sign);delete values[key];}}if(p){if(values.zoneTo!==undefined){const source=special??draft,cp=B.selection(source,selected).component;special=B.editComponentSize(source,selected,'zoneHeight',values.zoneTo-cp.from*B.bodyHeight(b));delete values.zoneTo;}if(values.rangeTop!==undefined){const source=special??draft,cp=B.selection(source,selected).component,row=B.derived(source).find(v=>v.box.id===b.id),range=B.frontRange(row,row.maps.find(v=>v.bay===cp.bay),cp);special=B.editComponentSize(source,selected,'rangeHeight',values.rangeTop-range.bottom);delete values.rangeTop;}if(values.maxAngle!==undefined&&p.angle>values.maxAngle)values.angle=values.maxAngle;if(p.kind==='splitDoor'){const parts=B.fronts(draft).filter(v=>v.componentId===p.id),start=parts[0].y-B.layout(draft).find(v=>v.box.id===b.id).y,total=parts.reduce((n,v)=>n+v.furniture.h,0);if(values.splitLevel!==undefined){values.split=(values.splitLevel-start)/total;delete values.splitLevel;}for(const section of ['lower','upper']){const key=section+'Angle';if(values[key]!==undefined){values[section]={open:values[key]>0,angle:values[key]};delete values[key];}else if(values.maxAngle!==undefined&&p[section].angle>values.maxAngle)values[section]={...p[section],angle:values.maxAngle};}}}const target=values.attachTarget,side=values.attachSide,gap=values.attachGap,align=values.attachAlign,offset=values.attachOffset;delete values.attachTarget;delete values.attachSide;delete values.attachGap;delete values.attachAlign;delete values.attachOffset;let next=B.update(special??draft,selected,p?B.serviceChanges(p,values):values);if(b.attach&&(target!==undefined||side!==undefined||gap!==undefined||align!==undefined||offset!==undefined))next=B.connect(next,b.id,target??b.attach.boxId,side??b.attach.side,gap??b.attach.gap??0,{align:align??b.attach.align??'back',offset:offset??b.attach.offset??0});return next;
   }
   function previewComponent(next,key){
    showCandidate(next);
    const body=host.querySelector('.builder-measure');
    if(body)body.textContent=closedMeasure(next??draft);
    const summary=host.querySelector('[data-component-measures]');
    if(!summary)return;
    const readings=next?componentMeasures(next):measures;
    summary.textContent=readings.summary;
    if(readings.size)host.querySelector('[data-builder-board-size]').textContent=readings.size;
    for(const [name,amount] of Object.entries(readings.fields??{})){
     if(name===key)continue;
     const input=host.querySelector('[data-builder-value="'+name+'"]');
     if(input&&Number.isFinite(amount))input.value=Number(amount.toFixed(3));
    }
   }
   if(b&&!p)for(const input of host.querySelectorAll('.builder-box-fields input:enabled')){
    const key=input.dataset.builderValue;
    bindQuantity(input,'box-'+key,value=>B.update(draft,selected,{[key]:value}),next=>record(next),showCandidate,{base:b[key],scope:'.builder-box-fields'});
   }
   if(b){
    for(const input of host.querySelectorAll('input[type=number][data-builder-value]')){
     const key=input.dataset.builderValue;
     const options=p?.kind==='trim'&&key==='size'?{kind:'gap'}:{};
     bindQuantity(input,'part.'+key,value=>componentChange({[key]:value}),next=>record(next),next=>previewComponent(next,key),options);
    }
    const list=host.querySelector('[data-builder-value=heights]');
    if(list)bindQuantity(list,'drawer.heights',heights=>B.update(draft,selected,{heights}),next=>record(next),showCandidate,{
     base:undefined,parse:raw=>raw.split(/[,，]/).map((v,i)=>FurnishQuantity.parse(v,{base:p.heights[i]})),
     format:values=>values.join(' / ')
    });
   }
   host.querySelector('[data-builder-remove]')?.addEventListener('click',()=>{try{const label=host.closest('.cabinet-design').querySelector('.builder-parameter-pane nav button').textContent;
    const editor=host.closest('.cabinet-design'),next=B.remove(draft,selected);record(next,next.cabinet.boxes[0]?{boxId:next.cabinet.boxes[0].id}:null);removed(editor,label);}catch(e){error(e.message);}});
   host.querySelector('[data-builder-copy]')?.addEventListener('click',()=>{arm(p?{kind:selected.board?'panel':p.kind,params:selected.board?B.boardParams(draft,selected):copy(p)}:{kind:'box',params:copy(b)});setFront();status('复制已准备，点击或拖到新的安装位置');});
   host.querySelector('[data-builder-save-part]')?.addEventListener('click',()=>savePreset(selected));
   for(const input of host.querySelectorAll('[data-builder-drawer-height]')){
    const i=Number(input.dataset.builderDrawerHeight);
    bindQuantity(input,'drawer.'+i+'.height',value=>{
     const heights=p.heights.slice();heights[i]=value;
     return B.update(draft,selected,{heights});
    },next=>record(next),showCandidate);
   }
   for(const input of host.querySelectorAll('[data-builder-drawer-extension]')){
    const i=Number(input.dataset.builderDrawerExtension);
    bindQuantity(input,'drawer.'+i+'.percent',value=>B.updateDrawer(draft,selected,i,value),next=>record(next),showCandidate,{unit:'%'});
   }
   host.querySelectorAll('[data-builder-drawer-toggle]').forEach(button=>button.onclick=()=>{try{const i=Number(button.dataset.builderDrawerToggle);record(B.updateDrawer(draft,selected,i,B.drawerStates(p)[i].open?0:100));}catch(e){error(e.message);}});
   host.querySelector('[data-builder-motion]')?.addEventListener('click',()=>{try{const open=!(['drawers','drawerModule'].includes(p.kind)?B.drawerStates(p).every(v=>v.open):p.open);record(B.update(draft,selected,p.kind==='foldDoor'?{open,progress:open?1:0}:p.kind==='door'?{open,angle:open?p.maxAngle:0}:{open,extension:open?1:0}));preview?.setView({doors:'normal'});}catch(e){error(e.message);}});
   host.querySelectorAll('[data-builder-section]').forEach(button=>button.onclick=()=>{try{const section=button.dataset.builderSection;record(B.update(draft,selected,{[section]:{open:!p[section].open,angle:p.maxAngle}}));preview?.setView({doors:'normal'});}catch(e){error(e.message);}});
   host.querySelector('[data-builder-convert-door]')?.addEventListener('click',()=>{try{record(B.convertDoor(draft,selected));}catch(e){error(e.message);}});
host.querySelector('[data-component-surface]')?.addEventListener('change',e=>{try{record(B.update(draft,selected,{surface:e.target.value||undefined}));}catch(e){error(e.message);}});
   host.querySelector('[data-component-color]')?.addEventListener('change',e=>{try{record(B.update(draft,selected,{color:e.target.value}));}catch(e){error(e.message);}});
   host.querySelector('[data-component-appearance-reset]')?.addEventListener('click',()=>{try{record(B.update(draft,selected,{surface:undefined,color:undefined}));}catch(e){error(e.message);}});
   host.querySelector('[data-builder-zone-parent]')?.addEventListener('click',()=>choose({boxId:b.id,componentId:p.id}));bindMultiDoor(host,b,p);
  }
  function drawerAppearanceFields(p){
   const surface=p.surface??(p.finish==='wood'?'body-wood':'');
   return `<fieldset><legend>抽面外观</legend><label>抽面饰面<select data-builder-drawer-surface><option value="" ${surface===''?'selected':''}>默认抽面</option><option value="body-wood" ${surface==='body-wood'?'selected':''}>跟随柜身（木色）</option>${surfaceOptions(surface)}</select></label><label>抽面颜色<input data-builder-value="color" type="color" value="${B.drawerFaceStyle(draft,p).color}"></label><button type="button" class="btn" data-builder-reset-drawer-appearance ${p.color===undefined&&p.finish===undefined&&p.surface===undefined?'disabled':''}>恢复抽面默认外观</button></fieldset>`;
  }
  function drawerOpeningFields(p){
   const states=B.drawerStates(p),percent=states.map(v=>v.open?v.extension*100:0),format=v=>Number(v.toFixed(3));
   const all=percent.length>1?`<label>统一抽出 %<input data-builder-drawer-all-extension type="number" min="0" max="100" step="any" data-raw-value="${percent[0]}" value="${percent.every(v=>v===percent[0])?format(percent[0]):''}"></label>`:'';
   const group=p.kind==='drawers',limits=FurnishProducts.cabinetBuilder.drawers;
   return all+states.map((v,i)=>{
    const name=states.length===1?'':`第 ${i+1} ${group?'层':'列'}`;
    const height=group?`<label>${name}名义高度 mm<input data-builder-drawer-height="${i}" type="number" min="${limits.minHeight}" max="${limits.maxHeight}" step="any" value="${p.heights[i]}"></label>`:'';
    return `<section data-builder-drawer-row="${i}">${height}<label>${name}抽出 %<input data-builder-drawer-extension="${i}" type="number" min="0" max="100" step="any" data-raw-value="${percent[i]}" value="${format(percent[i])}"></label>${states.length>1?`<button type="button" class="btn" data-builder-drawer-toggle="${i}">${v.open?'关闭':'打开'}${name}</button>`:''}</section>`;
   }).join('');
  }
  function appearanceFields(p){return `<fieldset><legend>部件外观（优先于整组饰面）</legend><label>饰面<select data-component-surface><option value="" ${p.surface===undefined?'selected':''}>跟随整组／原饰面</option>${surfaceOptions(p.surface)}</select></label><label>部件颜色<input type="color" data-component-color value="${p.color??(p.surface==='walnut'?'#765239':(FurnishProducts.cabinetAppearance.frontKinds.includes(p.kind)?draft.cabinet.appearance?.frontColor??draft.color:draft.cabinet.appearance?.bodyColor)??'#bc936b')}"></label><button type="button" class="btn" data-component-appearance-reset>恢复风格默认</button></fieldset>`;}
  function multiDoorFields(b,p){
   const row=B.derived(draft).find(v=>v.box.id===b.id),map=row.maps.find(v=>v.bay===p.bay),range=B.frontRange(row,map,p),parts=B.fronts(draft).filter(v=>v.componentId===p.id),field=(key,label,value,min,max,attrs='')=>`<label>${label}<input data-door-field="${key}" data-raw-value="${value}" type="number" step="any" min="${min}" max="${max}" value="${Number(value.toFixed(3))}" ${attrs}></label>`,options=(key,label,value,values)=>`<label>${label}<select data-door-field="${key}">${values.map(([v,label])=>`<option value="${v}" ${v===value?'selected':''}>${label}</option>`).join('')}</select></label>`;
   return '<p>从下向上分段。末段填满门组顶部；调整分界不增加内部板件。</p><div class="actions"><button type="button" class="btn" data-door-all="open">打开全部门扇</button><button type="button" class="btn" data-door-all="close">关闭全部门扇</button></div>'+p.segments.map((segment,i)=>`<fieldset data-door-segment="${segment.id}"><legend>第 ${i+1} 段 · 净面板高 ${Number((parts[i].furniture.h-2).toFixed(2))} mm</legend>${field('top','本段顶缝距柜底 mm',range.bottom+(range.top-range.bottom)*segment.top,range.bottom,range.top,i===p.segments.length-1?'disabled':'')}${options('mode','本段开向',segment.mode,[['left','左铰链'],['right','右铰链'],['double','左右对开'],['up','上翻'],['down','下翻']])}${field('maxAngle','默认最大开角 °',segment.maxAngle,1,180)}${options('handle','把手',segment.handle,[['bar','长条'],['knob','圆钮'],['none','无把手']])}${options('finish','饰面',segment.finish,[['solid','素色'],['wood','木色'],['glass','玻璃']])}<label>门色<input data-door-field="color" type="color" value="${segment.color??draft.color??FurnishCabinet.palette.front}"></label>${segment.leaves.map((leaf,j)=>{const limit=leaf.maxAngle??segment.maxAngle;return `<section data-door-leaf="${leaf.id}"><h4>${segment.leaves.length===2?j===0?'左扇':'右扇':'门扇'}</h4><label>开启角 °<input data-leaf-field="angle" type="number" min="0" max="${limit}" step="any" value="${leaf.open?leaf.angle??limit:0}"></label><label><input data-leaf-inherit type="checkbox" ${leaf.maxAngle===undefined?'checked':''}>跟随本段最大角</label><label>本扇最大角 °<input data-leaf-field="maxAngle" type="number" min="1" max="180" step="any" value="${limit}" ${leaf.maxAngle===undefined?'disabled':''}></label><button type="button" class="btn" data-leaf-toggle>${leaf.open?'关闭':'打开'}本扇</button></section>`;}).join('')}<div class="actions"><button type="button" class="btn" data-door-split ${p.segments.length>=FurnishProducts.cabinetBuilder.multiDoor.maxSegments?'disabled':''}>拆为两段</button><button type="button" class="btn" data-door-merge ${p.segments.length===1?'disabled':''}>移除此段</button></div><p>移除后由相邻段填满，其他门段与门扇身份保留。</p></fieldset>`).join('');
  }
  function bindMultiDoor(host,b,p){if(p?.kind!=='multiDoor')return;
   const apply=fn=>{try{record(fn());preview?.setView({doors:'normal'});}catch(e){error(e.message);}};
   const save=next=>apply(()=>next);
   for(const input of host.querySelectorAll('[data-door-field],[data-leaf-field]')){
    const segment=input.closest('[data-door-segment]').dataset.doorSegment;
    const leaf=input.closest('[data-door-leaf]')?.dataset.doorLeaf;
    const key=input.dataset.doorField??input.dataset.leafField;
    const candidate=value=>{
     if(leaf)return B.updateLeaf(draft,selected,segment,leaf,key==='angle'?{open:value>0,angle:value}:{maxAngle:value});
     if(key==='top'){
      const row=B.derived(draft).find(v=>v.box.id===b.id),range=B.frontRange(row,row.maps.find(v=>v.bay===p.bay),p);
      value=(value-range.bottom)/(range.top-range.bottom);
     }
     return B.updateSegment(draft,selected,segment,{[key]:value});
    };
    if(input.type==='number')bindQuantity(input,['door',segment,leaf,key].join('.'),candidate,save,showCandidate);
    else input.onchange=()=>apply(()=>candidate(input.value));
   }
   host.querySelectorAll('[data-leaf-inherit]').forEach(input=>input.onchange=()=>apply(()=>{const segment=input.closest('[data-door-segment]').dataset.doorSegment,leaf=input.closest('[data-door-leaf]').dataset.doorLeaf;return B.updateLeaf(draft,selected,segment,leaf,{maxAngle:input.checked?undefined:p.segments.find(s=>s.id===segment).maxAngle});}));
   host.querySelectorAll('[data-leaf-toggle]').forEach(button=>button.onclick=()=>apply(()=>{const segmentId=button.closest('[data-door-segment]').dataset.doorSegment,leafId=button.closest('[data-door-leaf]').dataset.doorLeaf,segment=p.segments.find(s=>s.id===segmentId),leaf=segment.leaves.find(l=>l.id===leafId);return B.updateLeaf(draft,selected,segmentId,leafId,{open:!leaf.open,angle:leaf.open?0:leaf.maxAngle??segment.maxAngle});}));
   host.querySelectorAll('[data-door-split],[data-door-merge]').forEach(button=>button.onclick=()=>apply(()=>B[button.hasAttribute('data-door-split')?'splitSegment':'removeSegment'](draft,selected,button.closest('[data-door-segment]').dataset.doorSegment)));
   host.querySelectorAll('[data-door-all]').forEach(button=>button.onclick=()=>apply(()=>B.setDoorOpening(draft,selected,button.dataset.doorAll==='open')));
  }
  renderInspector();
 }
 function componentTree({host,draft,selected,choose,onMove,canMove,onDragEnd,boxOffset=0}){const B=FurnishCabinetBuilder,nameOf=kind=>B.palette.find(p=>p.kind===kind)?.name??kind;
  function renderTree(){const button=(pick,label,cls='')=>`<button type="button" draggable="${!!onMove&&(canMove?.(pick)??true)}" class="${cls}" data-builder-pick='${esc(JSON.stringify(pick))}' aria-pressed="${selected?.boxId===pick.boxId&&selected?.componentId===pick.componentId&&selected?.board===pick.board}">${label}</button>`;
   host.innerHTML=draft.cabinet.boxes.map((b,i)=>'<section>'+button({boxId:b.id},'柜箱 '+(boxOffset+i+1)+' · '+[b.w,b.d,b.h].map(n=>Number(n.toFixed(2))).join(' × ')+' mm','builder-tree-box')+b.components.map(p=>{const index=b.components.filter(v=>v.kind===p.kind).findIndex(v=>v.id===p.id)+1;return button({boxId:b.id,componentId:p.id},(p.kind==='board'?esc(p.name):p.kind==='panel'?'层板（固定）':nameOf(p.kind))+' '+index,'builder-tree-component')+(p.kind==='openZone'?['lower','upper'].filter(k=>p[k]).map(board=>button({boxId:b.id,componentId:p.id,board},(board==='lower'?'层板 · 开放区下边界':'层板 · 开放区上边界'),'builder-tree-board')).join(''):'');}).join('')+'</section>').join('')||'<p class="muted">从左侧拖入第一个空柜箱。</p>';
   host.querySelectorAll('[data-builder-pick]').forEach(button=>{const pick=JSON.parse(button.dataset.builderPick);if(B.shelfRemovable(draft,pick)){const badge=document.createElement('span');badge.className='builder-removable-badge';badge.textContent=B.shelfCollisionIgnored(draft,pick)?'可拆卸 · 不碰撞':'可拆卸';button.appendChild(badge);button.dataset.builderRemovable='true';}button.onclick=()=>choose(pick);if(onMove&&(canMove?.(pick)??true))button.ondragstart=e=>onMove(pick,e);button.ondragend=()=>onDragEnd?.();});}
  renderTree();
 }
 function open(id,options={}){
  const source=options.original??(id?getF(id):null);if(root.FurnishCornerCabinet.is(options.draft??source))return root.FurnishCornerCabinetUI.open(id,options);if(source&&source.cabinet?.version!==2&&options.draft?.cabinet?.version!==2){if(!source.kitchen)try{return open(id,{...options,draft:FurnishCabinetBuilder.upgrade(source)});}catch(e){toast(e.message);return;}return root.FurnishCabinetBuilderNativeAdapter.open(id,options);}
  const B=FurnishCabinetBuilder,original=options.original??(id?getF(id):null);if(original&&furnitureLocked(original))return toast('柜体已锁定，请先解锁');
  const before=original?JSON.stringify(original):null,planId=PLAN.id,center=options.position?[options.position.x,options.position.y]:ROOMS[0]?.at??[PLAN.bounds.x+PLAN.bounds.w/2,PLAN.bounds.y+PLAN.bounds.h/2];
  let draft=options.draft?structuredClone(options.draft):original?structuredClone(original):B.empty({id:uid(),cx:center[0],cy:center[1],rot:0}),selected=draft.cabinet.boxes[0]?{boxId:draft.cabinet.boxes[0].id}:null,preview,armed=null,proposal=null,front=true,dead=false,shell,fullButton,gesture=null;const view={dimensions:true,dimensionScope:'current',snap:true,interaction:'open'},doorMode={value:'auto'};
  let equalScope='row';const equalBoxIds=new Set();
  const equalOptions=()=>({scope:equalScope,boxIds:[...equalBoxIds].filter(id=>draft.cabinet.boxes.some(b=>b.id===id))});
  const history=[],future=[],pending=[],copy=v=>structuredClone(v),nameOf=kind=>B.palette.find(p=>p.kind===kind)?.name??kind;
  const q=s=>document.querySelector('#cab-builder '+s),error=message=>feedbackError(q(''),message);
  function record(value,pick=selected){q('[data-builder-space-result]')?.replaceChildren();B.validate(value,{draft:true});if(JSON.stringify(value)===JSON.stringify(draft)&&JSON.stringify(pick)===JSON.stringify(selected))return;history.push({draft:copy(draft),selected:copy(selected)});if(history.length>100)history.shift();future.length=0;draft=value;selected=pick;render();}
  function choose(pick){error('');selected=pick;renderInspector();renderTree();renderEqualize();syncView();preview?.selectPart(selected);if(pick?.leafId)q('[data-door-leaf="'+pick.leafId+'"]')?.scrollIntoView({block:'nearest'});}
  function library(){const host=q('[data-builder-library]'),items=libraryItems((store.custom||[]).concat(pending)).filter(p=>p.payload.kind!=='corner90');host.innerHTML=items.map((p,i)=>`<button type="button" class="builder-card" aria-pressed="false" draggable="true" data-builder-card="${i}" data-card-kind="${p.kind}" data-catalog-id="${esc(p.catalogId??'')}" title="拖入柜箱，或选中后点击安装位置"><span aria-hidden="true">${p.icon}</span><b>${esc(p.name)}</b>${p.kind==='saved'?'<small>我的组件</small>':''}</button>`).join('');host.dispatchEvent(new Event('library-refresh'));host.querySelectorAll('[data-builder-card]').forEach(button=>{const payload=items[Number(button.dataset.builderCard)].payload;button.onclick=()=>{if(!draft.cabinet.boxes.length&&payload.kind==='box'){const r=B.addBox(draft,{params:payload.params});record(r.furniture,r.selected);armed=null;placing.clear();}else{placing.armCard(button,copy(payload));setFront();status('已选 '+button.querySelector('b').textContent+'，点击柜腔或拖入安装');}};button.ondragend=()=>{armed=null;placing.clear();syncView();};button.ondragstart=e=>{placing.armCard(button,copy(payload));setFront();e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-furnish-component',JSON.stringify(payload));};});}
  function renderTree(){componentTree({host:q('[data-builder-tree]'),draft,selected,choose,onDragEnd:()=>{armed=null;placing.clear();syncView();},onMove:(pick,e)=>{armed={move:pick};setFront();e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-furnish-component',JSON.stringify(armed));}});refreshNavigation(q(''));}
  function syncView(){const part=selected&&B.selection(draft,selected).component,doors=previewDoors({armed,front,mode:doorMode.value,component:part});preview?.setView({...view,front,doors});}
  function adjust(pick,value,phase,options={}){try{if(phase==='start'){gesture={draft:copy(draft),selected:copy(selected)};return draft;}if(phase==='cancel'){if(gesture)draft=gesture.draft;gesture=null;render();return draft;}if(phase==='end'){if(gesture&&JSON.stringify(gesture.draft)!==JSON.stringify(draft)){history.push(gesture);if(history.length>100)history.shift();future.length=0;}gesture=null;render();return draft;}const source=gesture?.draft??draft,next=B.adjustComponent(source,pick,value,options);if(phase==='single')record(next,pick);else{draft=next;selected=pick;render();}return draft;}catch(e){error(e.message);return false;}}
  function editDimension(pick,field,anchor){choose(pick);editCanvasDimension(q(''),pick,field,anchor);}
  function displaySize(value){
   const dimensions=[value.w,value.d,value.h].map(n=>Number(n.toFixed(2))).join(' × ');
   q('[data-builder-size]').textContent=`整组 ${dimensions} mm · ${value.cabinet.boxes.length} 个柜箱`;
  }
  function showCandidate(next){
   preview?.update(next??draft);
   displaySize(next??draft);
  }
  function renderInspector(){componentInspector({showCandidate,host:q('[data-builder-inspector]'),draft,selected,record,error,choose,arm:value=>armed=value,savePreset,preview,setFront,status});}
  function renderEqualize(){
   const host=q('[data-builder-equal-selection]');host.hidden=equalScope!=='selected';host.innerHTML=draft.cabinet.boxes.map((b,i)=>`<label><input type="checkbox" data-builder-equal-box="${esc(b.id)}" ${equalBoxIds.has(b.id)?'checked':''}>柜箱 ${i+1} · ${Number(b.w.toFixed(2))} mm</label>`).join('');host.querySelectorAll('[data-builder-equal-box]').forEach(el=>el.onchange=()=>{if(el.checked)equalBoxIds.add(el.dataset.builderEqualBox);else equalBoxIds.delete(el.dataset.builderEqualBox);renderEqualize();});
   const info=B.equalizeInfo(draft,selected,equalOptions()),set=(selector,enabled,title)=>{const button=q(selector);button.disabled=!enabled;button.title=title;};
   set('[data-builder-equal-bays]',info?.bays>1,info?.bays>1?'保持柜箱外宽，左右隔间按净宽均分':'先添加竖隔板形成左右分格');
   set('[data-builder-equal-boxes]',info?.boxes.length>1,info?.boxes.length>1?'仅均分范围内柜箱的现有外宽总和（不含收口），其他柜箱宽度保持，保留板厚、深高、拼缝及收口，按连接关系重排':'当前范围不足两个柜箱；请选择范围或至少勾选两个柜箱');
   set('[data-builder-equal]',info?.adjustable>0,'在其他结构划定的可用区域中均分当前隔间活动层板');
   set('[data-builder-equal-fixed]',info?.fixed>0,'均分当前隔间固定层板及开放区边界，保留活动层板和其他组件');
   q('[data-builder-equal-context]').textContent=info?`柜箱 ${draft.cabinet.boxes.findIndex(v=>v.id===info.boxId)+1} · 隔间 ${info.index+1}（活动 ${info.adjustable}／固定 ${info.fixed}）\n柜箱均分范围 ${info.boxes.length} 箱 → 外宽各 ${Number(info.width.toFixed(2))} mm；整组外宽 ${Number(draft.w.toFixed(2))} → ${Number(info.previewWidth.toFixed(2))} mm`:'先选择柜箱或隔间，再选择均分类型。';
  }
  function equalize(kind){armed=null;placing.clear();proposal=null;preview?.ghost(null);preview?.cancelDrag?.();try{const next=kind==='bays'?B.equalBays(draft,selected):kind==='boxes'?B.equalBoxWidths(draft,selected,equalOptions()):B.equalLayers(draft,selected,kind);if(JSON.stringify(next)===JSON.stringify(draft)){error('');status('当前尺寸已经均分');return;}record(next);status('均分已预览，可撤销；保存柜体后应用到方案');}catch(e){error(e.message);}}
  function render(){
   draftStatus(q(''),changed(),!draft.cabinet.boxes.length);
   const folds=disclosures(q(''));
   plinthAppearance(q('.builder-properties'),draft,record,error);
   for(const key of ['w','d','h']){
    const input=q('[data-builder-overall="'+key+'"]');
    input.value=Number(draft[key].toFixed(3));
    input.disabled=!draft.cabinet.boxes.length;
    bindQuantity(input,'overall.'+key,value=>FurnishDesign.resizeFurniture(draft,{[key]:value}),next=>record(next),showCandidate,{base:draft[key],scope:'.builder-overall-size'});
   }
   q('[data-builder-overall-summary]').textContent='整组尺寸与固定端 · '+[draft.w,draft.d,draft.h].map(v=>Number(v.toFixed(2))).join(' × ')+' mm';q('[data-builder-anchor]').value=draft.resizeAnchor||'center';q('[data-builder-name]').value=draft.name;q('[data-builder-bottom]').value=draft.mountHeight??0;
   bindQuantity(q('[data-builder-bottom]'),'overall.bottom',mountHeight=>{
    const next={...draft,mountHeight};
    B.validate(next,{draft:true});
    if(next.cabinet.boxes.length)FurnishProject.validateWork({furniture:[next]});
    return next;
   },next=>record(next),showCandidate);
   q('[data-builder-color]').value=draft.color;renderTree();renderInspector();renderEqualize();preview?.update(draft);syncView();preview?.selectPart(selected);displaySize(draft);q('[data-builder-undo]').disabled=!history.length;q('[data-builder-redo]').disabled=!future.length;restoreDisclosures(q(''),folds);error('');}
  function queuePreset(pick,name){
   const asset=B.preset(draft,pick,name);asset.id='c'+uid();B.validate(asset);
   if((store.custom||[]).length+pending.length>=500)throw Error('家具库最多500条');
   pending.push(asset);draftStatus(q(''),true,false);library();
   status('已加入「'+name+'」 · 待保存 '+pending.length+' 项，保存柜体后可跨柜复用');
  }
  function savePreset(pick){try{queuePreset(pick,q('[data-builder-preset-name]').value.trim());}catch(e){error(e.message);}}
  function status(text,valid=true){feedbackHint(q(''),text,valid);}
  function setFront(){front=true;placing.sync();syncView();q('[data-builder-view]').setAttribute('aria-pressed',String(!front));}
  function candidate(payload,point){if(payload.move)return B.move(draft,payload.move,point);if(payload.kind==='assembly')return B.insert(draft,payload.params,point);return B.drop(draft,payload.kind,point,payload.params);}
  const placing=placement({getArmed:()=>armed,setArmed:value=>armed=value,getPreview:()=>preview,candidate,accept:r=>{record(r.furniture,r.selected);syncView();},status,describe:r=>{const target=B.selection(r.furniture,r.selected);return `可安装：${target.component?nameOf(target.component.kind):'柜箱'} · 柜箱 ${r.furniture.cabinet.boxes.findIndex(b=>b.id===r.selected.boxId)+1}`;}});
  function switchHistory(from,to){if(!from.length)return;to.push({draft:copy(draft),selected:copy(selected)});const value=from.pop();draft=value.draft;selected=value.selected;render();status(from===history?'已撤销上一步':'已重做上一步');}
  function key(event){if(!q('')||event.isComposing||event.target.closest?.('.builder-inventory,input.quantity,input.builder-search'))return;if(event.key==='Escape'&&armed){event.preventDefault();event.stopImmediatePropagation();armed=null;placing.clear();syncView();status('已取消放置');return;}if(event.key==='Escape'&&preview?.cancelDrag?.()){event.preventDefault();event.stopImmediatePropagation();return;}if(event.target.matches('input,select,textarea')){if(event.key==='Enter'){event.preventDefault();event.stopPropagation();event.target.dispatchEvent(new Event('change',{bubbles:true}));}return;}if(event.target.tagName==='CANVAS'&&event.key==='Delete'){event.preventDefault();event.stopPropagation();q('[data-builder-remove]')?.click();return;}if(event.target.tagName==='CANVAS'&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='d'){event.preventDefault();event.stopPropagation();q('[data-builder-copy]')?.click();return;}if((event.ctrlKey||event.metaKey)&&['z','y'].includes(event.key.toLowerCase())){event.preventDefault();event.stopPropagation();event.key.toLowerCase()==='y'||event.shiftKey?switchHistory(future,history):switchHistory(history,future);}}
  const entryDraft=JSON.stringify(draft);
  const changed=()=>pending.length>0||JSON.stringify(draft)!==entryDraft;
  const guard=cabinetGuard(()=>q(''),changed,()=>pending.length);
  openDialog({beforeClose:guard.beforeClose,workspace:'design-canvas',title:'乐高式柜体搭建',wide:true,onClose:options.onClose,onDispose:()=>{dead=true;shell?.classList.remove('builder-dialog','builder-fullscreen');fullButton?.remove();preview?.dispose();document.removeEventListener('keydown',key,true);},body:`<div id="cab-builder"><aside class="builder-library"><h3>组件库</h3><p>拖入安装，或选中组件后点击位置。</p><button type="button" class="btn builder-starter-button" data-builder-starters>按用途选搭配</button><div data-builder-library></div></aside><main class="builder-workspace">${workspaceTools()}<div data-builder-preview></div><div class="builder-feedback"><span data-builder-draft role="status"></span><p data-builder-drop-status role="status"></p></div><p data-builder-error role="alert" class="project-error"></p></main><aside class="builder-details"><section class="builder-structure"><h3>柜体结构</h3><div data-builder-tree></div></section><div class="builder-properties"><h3>整组设置</h3><label>名称<input data-builder-name value="${esc(draft.name)}" maxlength="80"></label><label>柜底离地 mm<input data-builder-bottom type="number" min="0" max="20000" value="${draft.mountHeight??0}"></label><label>柜体默认颜色<input data-builder-color type="color" value="${draft.color}"></label><details class="builder-overall-size"><summary data-builder-overall-summary>整组尺寸与固定端</summary><div class="form"><label>整组宽 mm<input data-builder-overall="w" type="number" min="150" max="6000" step="any"></label><label>整组深 mm<input data-builder-overall="d" type="number" min="50" max="1200" step="any"></label><label>整组高 mm<input data-builder-overall="h" type="number" min="200" max="3200" step="any"></label></div><label>数值改尺寸时固定<select data-builder-anchor>${Object.entries(FurnishDesign.resizeAnchorChoices(draft)).map(([key,label])=>'<option value="'+key+'">'+tr(...label)+'</option>').join('')}</select></label><p>按原柜箱比例调整整组，板厚、踢脚、顶封板及拼缝保持；单箱尺寸在结构列表中选择柜箱编辑。</p></details><div data-builder-inspector></div><section class="builder-reuse"><h3>保存复用</h3><label>组件／整组名称<input data-builder-preset-name value="我的柜体组件" maxlength="80"></label><button type="button" class="btn" data-builder-save-all>保存整组到组件库</button><p>组件随本次柜体保存进入家具库，可跨柜体拖用，也随项目导出。</p></section></div></aside></div>`,actions:[{label:'取消'},{label:'保存柜体搭建',cls:'primary',fn:()=>{try{const name=q('[data-builder-name]');if(!name.value.trim()){feedbackError(q(''),'请填写柜体名称',name);return false;}
    draft={...draft,name:name.value.trim(),mountHeight:Number(q('[data-builder-bottom]').value)};B.validate(draft);if(PLAN.id!==planId)throw Error('当前方案已变化，请重新打开');if(original&&!options.original){const current=getF(id);if(!current||JSON.stringify(current)!==before||furnitureLocked(current))throw Error('柜体已变化，请重新打开');}FurnishProject.validateWork({furniture:[draft]});if(options.onSave)options.onSave(copy(draft),copy(pending));else mutate(()=>{if(original)Object.assign(getF(id),copy(draft));else{if(state.furniture.length>=2000)throw Error('方案家具数量已满');state.furniture.push(copy(draft));}(store.custom||=[]).push(...pending);});if(pending.length&&!options.onSave){save();buildCats();buildLib();}guard.accept();return true;}catch(e){error(e.message);return false;}}}],onOpen:()=>{
   const root=q('');mountShell(root,{library:root.querySelector('.builder-library'),workspace:root.querySelector('.builder-workspace'),structure:root.querySelector('.builder-structure'),properties:root.querySelector('.builder-properties')});library();shell=root.closest('.dlg-box');shell?.classList.add('builder-dialog','builder-fullscreen');fullButton=root.closest('.dlg-box').querySelector('[data-cabinet-fullscreen]');render();
   if(options.showOverallSize){const size=q('.builder-overall-size');size.closest('.builder-overall').open=true;size.open=true;size.querySelector('summary').scrollIntoView({block:'nearest'});}
   document.addEventListener('keydown',key,true);q('[data-builder-undo]').onclick=()=>switchHistory(history,future);q('[data-builder-redo]').onclick=()=>switchHistory(future,history);q('[data-builder-save-all]').onclick=()=>savePreset(null);for(const [selector,kind]of [['[data-builder-equal-bays]','bays'],['[data-builder-equal-boxes]','boxes'],['[data-builder-equal]','adjustable'],['[data-builder-equal-fixed]','fixed']])q(selector).onclick=()=>equalize(kind);q('[data-builder-equal-scope]').onchange=e=>{equalScope=e.target.value;renderEqualize();};
   q('[data-builder-anchor]').onchange=e=>{try{record({...draft,resizeAnchor:e.target.value});}catch(err){error(err.message);}};
   for(const [selector,key]of [['[data-builder-name]','name'],['[data-builder-color]','color']])q(selector).onchange=e=>{try{const value=key==='name'?e.target.value.trim():e.target.value;if(key==='name'&&(!value||value.length>80))return feedbackError(q(''),'请填写柜体名称',e.target);const next={...draft,[key]:value};B.validate(next,{draft:true});if(next.cabinet.boxes.length)FurnishProject.validateWork({furniture:[next]});record(next);}catch(err){error(err.message);}};
   q('[data-builder-fit]').onclick=()=>preview?.resetView();q('[data-builder-view]').onclick=()=>{front=!front;syncView();q('[data-builder-view]').setAttribute('aria-pressed',String(!front));};
   q('#builder-interaction').value=view.interaction;q('#builder-interaction').onchange=e=>{view.interaction=e.target.value;syncView();};q('#builder-dimension-mode').onchange=e=>{view.dimensionScope=e.target.value;syncView();};q('[data-builder-doors]').onchange=e=>{doorMode.value=e.target.value;syncView();};for(const key of ['dimensions','snap'])q('[data-builder-'+key+']').onchange=e=>{view[key]=e.target.checked;syncView();};for(const open of [true,false])q(open?'[data-builder-open-all]':'[data-builder-close-all]').onclick=()=>{try{record(B.setOpening(draft,open));}catch(e){error(e.message);}};q('[data-builder-space]').onclick=()=>{try{const furniture=state.furniture.filter(v=>v.id!==draft.id).concat(copy(draft)),issues=FurnishProject.spaceCheck(FurnishProject.effectivePlan(PLAN,state),furniture,{focusIds:[draft.id],passage:state.spaceThreshold||800});q('[data-builder-space-result]').textContent=issues.length?issues.map(v=>v.message).join('；'):'当前算法未发现问题；未知信息仍需核对。';}catch(e){error(e.message);}};
   bindReuse(q(''),{whole:'整组柜体',selected:()=>selected,save:queuePreset});
   bindInventory(q('[data-builder-inventory]'),()=>draft,()=>preview,error);
   bindComparison(q('[data-builder-compare]'),()=>draft,()=>preview,record,error);
   bindStarters(q('[data-builder-starters]'),()=>draft,()=>preview,sample=>{
    placing.clear();
    if(!draft.cabinet.boxes.length){
     armed=null;
     const next={...draft,name:original?draft.name:sample.name,w:sample.w,d:sample.d,h:sample.h,cabinet:sample.cabinet};
     record(next,{boxId:next.cabinet.boxes[0].id});
     status('搭配已加入草稿，可调整尺寸和组件');
    }else{
     armed={kind:'assembly',params:sample.cabinet};setFront();
     status('已选 '+sample.name+'，点击预览确定拼接位置');
    }
   });
   const host=q('[data-builder-preview]');placing.bind(host);
   View3D.cabinetPreview(host,draft,{select:pick=>{if(!armed)choose(pick);},isPlacing:()=>!!armed,adjust,editDimension,activateDoor:part=>{if(armed)return false;try{const {state,limit}=B.motionState(draft,part);record(B.motion(draft,part,state.open?0:limit));return true;}catch(e){error(e.message);return false;}}}).then(p=>{if(dead||!host.isConnected){p.dispose();return;}preview=p;emptyCanvas(q(''));syncView();p.selectPart(selected);}).catch(e=>error(e.message));
  }});
 }
 function upgrade(id){try{const original=getF(id),draft=FurnishCabinetBuilder.upgrade(original,{referencePrice:priceOf(original)});open(id,{draft});}catch(e){toast(e.message);}}
 function toggleScene(id,part){
  const f=getF(id);
  if(!f||(globalThis.FurnishElectricalUI?.active()?FurnishElectricalUI.physicalLocked(f):furnitureLocked(f)))return;
  try{
   const next=FurnishCabinetMotion.togglePart(f,part);
   mutate(()=>Object.assign(f,next),{sceneFirst:true,furnitureId:id});
  }catch(e){toast(e.message);}
 }
 root.FurnishCabinetBuilderUI={cabinetGuard,feedbackError,feedbackHint,removed,bindReuse,editCanvasDimension,bindQuantity,draftStatus,refreshNavigation,open,upgrade,toggleScene,mountShell,focusInspector,disclosures,restoreDisclosures,libraryItems,placement,componentInspector,componentTree,workspaceTools,previewDoors,plinthAppearance,bindInventory,bindComparison};
})(typeof globalThis!=='undefined'?globalThis:this);
