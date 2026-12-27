/* Navigation owns only transient UI. All actions enter the existing editors. */
(function(){
'use strict';
const sections=[
 ['design-finishes','硬装','Finishes'],
 ['design-canvas','家具布置','Furniture'],
 ['design-services','水电与灯光','Utilities & lights'],
 ['design-materials','材质','Materials'],
 ['design-experience','入住体验','Experience'],
 ['design-effects','效果与表现','Visualization'],
 ['design-budget','预算与采购','Budget & orders'],
 ['design-space','校核','Review'],
 ['design-compare','比较方案','Compare']
];
const text=([,zh,en])=>tr(zh,en);
const click=selector=>()=>$(selector)?.click();
const mode=id=>async()=>{
 if(is3D()&&['lighting','ceiling'].includes(id))await setView('2d');
 if(stage()==='design'&&!switching){
  FurnishElectricalUI.setMode(id);
  if(id==='electrical'||id==='lighting')drawer('panel',true);
  if(id==='electrical')FurnishElectricalUI.showPoints();
  sync();
 }
};
const scene=id=>async()=>{
 const work=state,section=current;
 await setView('3d');
 // Collapsing the library changes the 3D camera projection. Let the resize
 // observer consume the last layout frame before capturing the scene.
 if(id==='vLightingPreview'||id==='vBlender'){
  const layout=$('.app').getAnimations().filter(a=>a.transitionProperty==='grid-template-columns');
  if(layout.length){
   await Promise.allSettled(layout.map(a=>a.finished));
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  }
 }
 if(current===section&&is3D()&&state===work&&$('#dlg').hidden&&stage()==='design')$('#'+id)?.click();
};
const check=scope=>()=>FurnishReadiness.open({scope,workspace:'design-space'});
function cabinets(){
 const f=ui.sel?.kind==='furn'&&getF(ui.sel.id);
 if(f&&selIds().length===1&&furnitureUsesDetailedDesign(f)){
  const edit=$('[data-fab-edit="size"]');
  if(edit&&!edit.disabled){edit.click();return;}
 }
 $('#catalog-add-tab').click();
 $('#catalog-reset').click();
 const input=$('#libSearch');
 input.value='柜';input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();
}
const groups={
 'design-canvas':[
  ['library','添加家具','Add furniture',click('#catalog-add-tab')],
  ['wardrobe','衣柜问卷','Wardrobe planner',()=>FurnishWardrobePlannerUI.open()],
  ['cabinets','定制柜体','Cabinets',cabinets]
 ],
 'design-finishes':[
  ['level','完成面与标高','Floor levels',()=>FurnishFloorFinishUI.openLevels()],
  ['tile','地面铺砖与美缝','Floor tiling',()=>FurnishFloorFinishUI.openUnified()],
  ['wall','墙面立面与铺砖','Wall tiling',()=>FurnishWallTilingUI.openList()],
  ['presets','铺贴预设库','Tile presets',async()=>{if(is3D())await setView('2d');if(!is3D())FurnishTilePresetUI.open('floor');}],
  ['ceiling','查看吊顶图层','Ceiling',mode('ceiling')],
  ['ceiling-studio','吊顶设计','Ceiling studio',()=>FurnishCeilingDesign.open()],
 ],
 'design-materials':[
  ['style','整体风格','Overall style',()=>FurnishMaterialUI.openStyle()],
  ['floors','地面材质','Floor materials',()=>FurnishMaterialUI.openGroup('floor')],
  ['walls','墙面材质','Wall materials',()=>FurnishMaterialUI.openGroup('wall')],
  ['doors','室内门饰面','Door finishes',()=>FurnishMaterialUI.openGroup('door')],
  ['facing','柜体饰面','Cabinet finishes',()=>FurnishMaterialUI.openGroup('cabinet')],
  ['soft','家具软装','Furniture finishes',()=>FurnishMaterialUI.openGroup('furniture')]
 ],
 'design-services':[
  ['electrical','电位预留','Electrical points',mode('electrical')],
  ['lighting','灯光控制','Lighting controls',mode('lighting')],
  ['lights','智能排灯','Auto lighting',()=>FurnishLivingUI.open({view:'lights'})],
  ['wiring','强弱电布线','Wiring',click('#wiring-toggle')],
  ['network','网络分析报告','Network report',()=>openNetworkReport()],
  ['water','给排水','Water',click('#water-toggle')],
  ['design-utilities','水电规划与算量','Routes & quantities',()=>FurnishUtilityUI.open()]
 ],
 'design-experience':[
  ['design-stay','模拟入住','Try living here',()=>FurnishOccupancyUI.open()],
  ['path','生活动线与站位','Routes & positions',()=>FurnishLivingUI.open({view:'path'})],
  ['tour','漫游导览','Walkthrough',scene('vTour')],
  ['site','房间概览','Room overview',scene('vSite')]
 ],
 'design-effects':[
  ['model','沙盘白模','White model',scene('vShowcase')],
  ['sun','日照设置','Sunlight',scene('sunSettings')],
  ['hd','高清预览','HD preview',scene('vLightingPreview')],
  ['render','Blender 渲染','Blender',scene('vBlender')],
  ['capture','加入方案讲解','Add slide',()=>FurnishPresentationUI.addView()]
 ],
 'design-budget':[
  ['budget','工程预算','Budget',()=>FurnishWorkspace.open('budget')],
  ['purchases','家具家电采购清单','Purchases',()=>FurnishPurchases.open()],
  ['orders','订单与到货','Orders',()=>FurnishPurchasingUI.open()],
  ['prices','计价依据','Price sources',()=>FurnishWorkflowTools.priceDetails()],
  ['materials','材料规格与损耗','Material pricing',()=>FurnishWorkflowTools.materialSpecs()]
 ],
 'design-space':[
  ['design-living','全屋体检','Whole-home review',()=>FurnishLivingUI.open()],
  ['space','空间与碰撞','Space checks',()=>FurnishWorkflowTools.openSpace()],
  ['usage','使用与体验','Usability',()=>FurnishLivingUI.open({category:'usage'})],
  ['systems','水电与照明','Utility checks',()=>FurnishLivingUI.open({category:'systems'})],
  ['structure','结构与施工','Construction checks',()=>FurnishLivingUI.open({category:'structure'})],
  ['buying','产品与采购','Product checks',()=>FurnishLivingUI.open({category:'buying'})],
  ['design-impact','拆改影响复核','Renovation impact',()=>FurnishDesignUI.openImpactReview()],
  ['products','家具与产品资料核对','Product details',check('products')],
  ['pricing','预算与报价核对','Price review',check('pricing')]
 ]
};
// Groups set presentation order only. All commands, including direct search, share the same actions.
const headings={
 level:['完成面与铺贴','Finishes & tiling'],ceiling:['吊顶','Ceiling'],
 electrical:['点位与照明','Points & lighting'],wiring:['管线与网络','Utilities & network'],
 'design-stay':['入住模拟','Occupancy'],tour:['空间查看','Views'],sun:['光照与表现','Lighting & rendering'],
 'design-living':['校核中心','Review center'],space:['专项检查','Reviews'],
 'design-impact':['核对清单','Checklists'],budget:['主要工作区','Workspaces'],prices:['辅助设置','Settings']
};
function renderTools(nav){
 const rows=groups[current].filter(([id])=>id!=='design-impact'||state.architecture?.baseline);
 const list=document.createDocumentFragment();
 for(const row of rows){
  const id=row[0];
  const headingLabels=id==='products'&&!state.architecture?.baseline?headings['design-impact']:headings[id];
  if(headingLabels){
   const heading=document.createElement('h3');
   heading.textContent=tr(...headingLabels);list.append(heading);
  }
  const item=document.createElement('button');item.type='button';item.className='btn';
  item.dataset.workTool=id;item.textContent=text(row);
  if(id.startsWith('design-'))item.dataset.projectAction=id;
  if(id==='electrical')item.setAttribute('aria-controls','electrical-list-dock panel');
  list.append(item);
 }
 nav.replaceChildren(list);
}
const stage=()=>$('#project-flow [aria-current="step"]')?.dataset.projectStage;
let current='design-canvas',lastKey='',previousMode,issueList,issueFilter;
let selectedIssue;
function reviewIndex(nav){
 const {status,issues}=FurnishWorkflowTools.reviewProgress();
 const filter=ui.spaceFilter||'unresolved';
 const old=nav.querySelector('.issue-index');
 if(issueList===issues&&issueFilter===filter+status&&old){
  old.updateDetail();return;
 }
 issueList=issues;issueFilter=filter+status;
 const rows=status!=='ready'?[]:issues.flatMap((v,index)=>{
  if(filter!=='all'&&(v.ignored?'accepted':v.pending?'pending':'unresolved')!==filter)return [];
  const f=getF(v.id),room=v.kind==='passage'?ROOMS.find(r=>r.id===v.id):f&&roomAt(f.cx,f.cy);
  return [{v,index,category:FurnishProject.explainIssue(v).category,room:room?nm(state.rooms?.[room.id]?.name||room.name):'未分区'}];
 });
 const index=document.createElement('section');index.className='issue-index';
 const labels={unresolved:tr('需处理','To review'),pending:tr('信息不足','Missing info'),accepted:tr('已核对','Reviewed'),all:tr('全部','All')};
 const options=(field,title)=>'<select aria-label="'+title+'"><option value="">'+title+'</option>'+
  [...new Set(rows.map(r=>r[field]))].map(v=>'<option>'+esc(v)+'</option>').join('')+'</select>';
 index.innerHTML='<h3></h3><div class="issue-controls"><select aria-label="核对状态">'+Object.entries(labels).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('')+'</select>'+
  options('room','全部房间')+options('category','全部类别')+'</div><div class="issue-results"></div>';
 const [stateFilter,room,category]=index.querySelectorAll('select');
 stateFilter.value=filter;
 stateFilter.onchange=()=>{ui.spaceFilter=stateFilter.value;FurnishWorkflowTools.openSpace();sync();};
 const results=index.querySelector('.issue-results');
 let visible=[];
 index.updateDetail=()=>{
  const cards=$('#panel .space-cards');
  if(!cards||status!=='ready')return;
  if($('.app').classList.contains('hide-lib')){
   if(cards.dataset.issue!=='all'){
    cards.dataset.issue='all';
    cards.innerHTML=rows.map(({v})=>FurnishWorkflowTools.issueCard(v)).join('')||'<p>此分类没有事项</p>';
   }
   return;
  }
  const item=visible.find(r=>r.v===selectedIssue)||visible[0];
  if(cards.dataset.issue===String(item?.index))return;
  cards.dataset.issue=String(item?.index);
  cards.innerHTML=item?FurnishWorkflowTools.issueCard(item.v):'<p>此筛选下没有事项</p>';
 };
 const render=()=>{
  visible=rows.filter(r=>(!room.value||room.value===r.room)&&(!category.value||category.value===r.category));
  index.querySelector('h3').textContent=labels[filter]+' · '+(status==='ready'?visible.length:'—');
  const active=visible.find(r=>r.v===selectedIssue)||visible[0];
  results.innerHTML=visible.map(({v,index,room})=>
   '<button class="btn" data-index-issue="'+index+'" aria-pressed="'+(active?.v===v)+'"><b>'+esc(nm(v.name))+'</b><small>'+esc(room)+' · '+esc(v.message)+'</small></button>').join('');
  index.updateDetail();
 };
 room.onchange=category.onchange=render;
 old?.remove();nav.append(index);render();
}
let roomKey;
function roomPicker(){
 const picker=$('#workspace-room');
 const rooms=ROOMS.filter(r=>r.poly?.length).map(r=>[r.id,nm(state.rooms?.[r.id]?.name||r.name)]);
 const key=JSON.stringify(rooms);
 if(roomKey===key)return;
 roomKey=key;
 picker.replaceChildren(new Option(tr('定位房间','Locate room'),''),...rooms.map(([id,name])=>new Option(name,id)));
 picker.onchange=()=>{
  const room=ROOMS.find(r=>r.id===picker.value);picker.value='';
  if(!room||!ready())return;
  select({kind:'room',id:room.id});
  if(is3D())View3D.flyToRoom(room.id);else zoomToBox(bbox(room.poly),400);
 };
}
function syncPointList(nav){
 const dock=$('#electrical-list-dock');
 const inline=!nav.hidden&&current==='design-services'&&!dock.hidden&&!narrow()&&!$('aside.lib').inert;
 $('.app').classList.toggle('task-point-list',inline);
 const host=inline?nav.parentElement:$('#view-workspace');
 if(dock.parentElement!==host){
  if(inline)nav.after(dock);
  else host.append(dock);
 }
}
function sync(action){
 const nav=$('#workspace-tools'),index=$('#workspace-index'),bar=$('#project-stage-actions');
 if(!nav||!bar)return;
 const design=stage()==='design';
 const context=$('#workspace-context'),dialog=$('#dlg.stage-workspace:not([hidden])');
 if(design||stage()==='delivery'){
  context.querySelector('b').textContent=PLAN.name;
  context.querySelector('span').textContent=dialog?$('#dlgTitle').textContent:tr('选择图页预览，按需勾选多页下载','Select a sheet to preview or check several for export');
  const back=context.querySelector('button');
  back.textContent=dialog?tr('关闭当前工作区','Close workspace'):tr('返回设计','Back to design');
  back.onclick=()=>dialog?closeDialog():FurnishDesignUI.showStage('design');
 }
 index.hidden=!design;
 if(!design){dismiss();syncPointList(index);bar.removeAttribute('data-module');return;}
 roomPicker();
 if(previousMode!==ui.planMode){
  previousMode=ui.planMode;
  current=ui.planMode==='ceiling'?'design-finishes':ui.planMode==='furniture'?'design-canvas':'design-services';
 }
 if(action==='design-space'&&$('#dlg').hidden&&$('#panel [data-space-filter]'))current='design-space';
 if(FurnishMaterialUI.active())current='design-materials';
 const selected=action||current;
 bar.dataset.module=selected;
 for(const b of bar.querySelectorAll('[data-project-action]')){
  const on=b.dataset.projectAction===selected;
  if(groups[b.dataset.projectAction]){
   b.setAttribute('aria-controls',nav.id);
   b.setAttribute('aria-expanded',String(!nav.hidden&&b.dataset.projectAction===current));
  }
  b.classList.toggle('module-selected',on);
  b.setAttribute('aria-pressed',String(on));
 }
 const section=sections.find(s=>s[0]===current),key=text(section)+!!state.architecture?.baseline;
 if(lastKey!==key){
  lastKey=key;
  nav.dataset.section=index.dataset.section=current;
  dispatchEvent(new Event("workspace-section"));
  renderTools(nav);
 }
 const title=$('aside.lib .sidebar-heading b');
 if(title)title.textContent=current==='design-space'?tr('核对清单','Issues'):current==='design-services'&&ui.planMode==='electrical'?tr('面板库','Panel library'):tr('家具库','Furniture');
 if(current==='design-space')reviewIndex(index);
 else index.replaceChildren();
 const points=nav.querySelector('[data-work-tool="electrical"]');
 if(points)points.setAttribute('aria-expanded',String(!$('#electrical-list-dock').hidden));

 const active=FurnishWaterUI.active()?'water':FurnishWiringUI.active()?'wiring':ui.planMode;
 index.dataset.mode=active;
 syncPointList(index);
 for(const b of nav.querySelectorAll('[data-work-tool]')){
  if(['electrical','lighting','ceiling','water','wiring'].includes(b.dataset.workTool))b.setAttribute('aria-pressed',String(b.dataset.workTool===active));
 }
}
// History replaces the state object that owns the active route or material preview.
function canLeaveDraft(){
 const route=FurnishWaterUI.hasDraft()||FurnishWiringUI.hasDraft();
 if(!route&&!FurnishMaterialUI.dirty())return true;
 if(route)drawer('panel',true);
 toast(tr('请先应用或取消当前草稿','Apply or cancel the current draft first'));
 return false;
}
function ready(){
 if(stage()!=='design'||switching||window.View3D?.walking())return false;
 if(!canLeaveDraft())return false;
 if(!$('#dlg').hidden)closeDialog({returnToPrevious:false});
 return $('#dlg').hidden;
}
function trigger(id=current){
 return document.querySelector('#project-stage-actions [data-project-action="'+id+'"]');
}
function dismiss(restore=false){
 const nav=$('#workspace-tools');
 if(!nav||nav.hidden)return;
 nav.hidden=true;
 const button=trigger(nav.dataset.section);
 button?.setAttribute('aria-expanded','false');
 if(restore)button?.focus({preventScroll:true});
}
function activate(id){
 if(!ready())return false;
 if(id!=='design-finishes')window.FurnishTilePresetUI?.close();
 if(id!=='design-materials'&&FurnishMaterialUI.active())FurnishMaterialUI.close();
 if(id!=='design-services'&&!$('#electrical-list-dock').hidden)$('#electrical-list-close').click();
 const owner=ui.planMode==='ceiling'?'design-finishes':'design-services';
 if(ui.planMode!=='furniture'&&id!==owner)FurnishElectricalUI.setMode('furniture');
 if(id!=='design-space'&&ui.tab==='space'){ui.tab='overview';renderPanel();}
 current=id;
 // Keep the original 3D viewport aspect when opening and leaving a scene tool.
 const preserveViewport=id==='design-space'||['design-experience','design-effects'].includes(id)&&is3D();
 if(!preserveViewport)drawer('lib',id==='design-canvas'||id==='design-services'&&ui.planMode==='electrical');
 sync();
 return true;
}
function selectSection(id){
 const nav=$('#workspace-tools');
 const same=!nav.hidden&&nav.dataset.section===id;
 dismiss();
 if(same)return;
 if(id==='design-compare'){if(ready())FurnishWorkspace.open('compare');return;}
 if(!groups[id]||!activate(id))return;
 const anchor=trigger(id),rect=anchor.getBoundingClientRect();
 nav.hidden=false;
 anchor.setAttribute('aria-expanded','true');
 Object.assign(nav.style,{top:rect.bottom+6+'px',left:Math.max(8,Math.min(rect.left,innerWidth-nav.offsetWidth-8))+'px',maxHeight:innerHeight-rect.bottom-16+'px'});
 nav.querySelector('button')?.focus({preventScroll:true});
}
async function run(id){
 for(const [section,rows] of Object.entries(groups)){
  const tool=rows.find(row=>row[0]===id);
  if(!tool)continue;
  dismiss(true);
  if(current===section?!ready():!activate(section))return;
  if(['library','cabinets','space'].includes(id))drawer('lib',true);
  if(id!=='presets')window.FurnishTilePresetUI?.close();
  try{await tool[3]();FurnishDesignUI.syncStageAction();}catch(e){toast(e.message);}
  return;
 }
}
function commands(){
 if(stage()!=='design')return [];
 const aliases={site:'房间与竣工',budget:'预算明细',orders:'订单台账',purchases:'模型采购参考',electrical:'插座与开关 插座清单 点位清单 Outlets & switches Outlet list','design-living':'方案体检','ceiling-studio':'区域与截面编辑',space:'空间核对详情'};
 return sections.flatMap(section=>{
  const [key,zh,en]=section;
  if(key==='design-compare')return [{g:tr('设计与校核','Design & review'),icon:'grid',zh,en,aliases:'方案比较',run:()=>selectSection(key)}];
  return groups[key].filter(([id])=>id!=='design-impact'||state.architecture?.baseline)
   .map(([id,name,english])=>({g:text(section),icon:'grid',zh:name,en:english,aliases:[zh,en,aliases[id]].join(' '),run:()=>run(id)}));
 });
}
document.addEventListener('DOMContentLoaded',()=>{
 $('#designBar').addEventListener('click',e=>{
  const mode=e.target.closest('[data-plan-mode]')?.dataset.planMode;
  if(mode&&ui.planMode===mode&&stage()==='design'){
   previousMode=undefined;
   if(ui.tab==='space'){ui.tab='overview';renderPanel();}
   sync();
  }
 });
 const nav=document.createElement('nav');
 nav.id='workspace-tools';nav.setAttribute('aria-label',tr('专业工具','Workspace tools'));
 nav.hidden=true;document.body.append(nav);
 const index=document.createElement('div');index.id='workspace-index';
 $('aside.lib .sidebar-heading').after(index);
 const outside=e=>{
  if(!nav.hidden&&!nav.contains(e.target)&&!e.target.closest('#project-stage-actions [data-project-action]'))dismiss();
 };
 document.addEventListener('pointerdown',outside,true);
 document.addEventListener('focusin',outside);
 addEventListener('resize',()=>dismiss());
 document.addEventListener('keydown',e=>{
  if(nav.hidden)return;
  const buttons=[...nav.querySelectorAll('button')];
  if(e.key==='Escape'){dismiss(true);}
  else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
   const offset=e.key==='ArrowDown'?1:-1;
   buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(buttons.indexOf(e.target)+offset+buttons.length)%buttons.length].focus();
  }else return;
  e.preventDefault();e.stopPropagation();
 },true);
 nav.onclick=e=>{
  const b=e.target.closest('[data-work-tool]');
  if(b)return run(b.dataset.workTool);
 };
 index.onclick=e=>{
  const row=e.target.closest('[data-index-issue]');
  if(!row||FurnishWorkflowTools.reviewProgress().issues!==issueList)return;
  const issue=issueList[Number(row.dataset.indexIssue)];
  if(!issue||!ready())return;
  for(const button of index.querySelectorAll('[data-index-issue]'))button.setAttribute('aria-pressed',String(row===button));
  selectedIssue=issue;
  FurnishWorkspace.locateIssue(issue);
  FurnishWorkflowTools.openSpace();
  sync();
  drawer('panel',true);
 };
 sync();
});
window.FurnishTaskNavigation={sections,selectSection,sync,commands,canLeaveDraft};
})();
