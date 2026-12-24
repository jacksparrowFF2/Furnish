/* Navigation owns only transient UI. All actions enter the existing editors. */
(function(){
'use strict';
const sections=[
 ['design-canvas','家具布置','Furniture'],
 ['design-finishes','硬装与材质','Finishes'],
 ['design-services','水电与灯光','Utilities & lights'],
 ['design-experience','入住体验','Experience'],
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
  sync();
 }
};
const scene=id=>async()=>{
 const work=state;
 await setView('3d');
 if(is3D()&&state===work&&$('#dlg').hidden&&stage()==='design')$('#'+id)?.click();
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
  ['wardrobe','衣柜问卷','Wardrobe planner',()=>FurnishWardrobePlannerUI.open()],
  ['cabinets','定制柜体','Cabinets',cabinets]
 ],
 'design-finishes':[
  ['level','完成面与标高','Floor levels',()=>FurnishFloorFinishUI.openLevels()],
  ['tile','地面铺砖与美缝','Floor tiling',()=>FurnishFloorFinishUI.openUnified()],
  ['wall','墙面立面与铺砖','Wall tiling',()=>FurnishWallTilingUI.openList()],
  ['presets','铺贴预设库','Tile presets',async()=>{if(is3D())await setView('2d');if(!is3D())FurnishTilePresetUI.open('floor');}],
  ['ceiling','查看吊顶图层','Ceiling',mode('ceiling')],
  ['ceiling-studio','区域与截面编辑','Ceiling studio',()=>FurnishCeilingDesign.open()],
  ['style','风格与材质','Materials',()=>FurnishMaterialUI.openStyle()],
  ['demolition','拆改工具','Demolition',click('[data-tool="demolish"]')],
  ['design-impact','查看拆改影响','Renovation impact',()=>FurnishDesignUI.openImpactReview()]
 ],
 'design-services':[
  ['electrical','插座与开关','Outlets & switches',mode('electrical')],
  ['points','插座清单','Outlet list',()=>{
   if(!FurnishElectricalUI.active()||ui.planMode==='lighting'||FurnishWiringUI.active()||FurnishWaterUI.active())FurnishElectricalUI.setMode('electrical');
   $('#electrical-list').click();sync();
  }],
  ['lighting','灯光控制','Lighting controls',mode('lighting')],
  ['lights','智能排灯','Auto lighting',()=>FurnishLivingUI.open({tab:2})],
  ['wiring','强弱电布线','Wiring',click('#wiring-toggle')],
  ['network','网络分析报告','Network report',()=>openNetworkReport()],
  ['water','给排水','Water',click('#water-toggle')],
  ['design-utilities','水电规划与算量','Routes & quantities',()=>FurnishUtilityUI.open()]
 ],
 'design-experience':[
  ['design-stay','模拟入住','Try living here',()=>FurnishOccupancyUI.open()],
  ['path','生活动线与站位','Routes & positions',()=>FurnishLivingUI.open({tab:1})],
  ['tour','漫游导览','Walkthrough',scene('vTour')],
  ['site','房间与竣工','Rooms & as-built',scene('vSite')],
  ['model','沙盘白模','White model',scene('vShowcase')],
  ['sun','日照设置','Sunlight',scene('sunSettings')],
  ['hd','高清预览','HD preview',scene('vLightingPreview')],
  ['render','Blender 渲染','Blender',scene('vBlender')],
  ['capture','加入方案讲解','Add slide',()=>FurnishPresentationUI.addView()]
 ],
 'design-budget':[
  ['budget','预算明细','Budget',()=>FurnishWorkspace.open('budget')],
  ['orders','订单台账','Orders',()=>FurnishPurchasingUI.open()],
  ['purchases','模型采购参考','Purchases',()=>FurnishPurchases.open()],
  ['prices','计价依据','Price sources',()=>FurnishWorkflowTools.priceDetails()],
  ['materials','材料规格与损耗','Material pricing',()=>FurnishWorkflowTools.materialSpecs()]
 ],
 'design-space':[
  ['space','空间核对详情','Space checks',()=>FurnishWorkflowTools.openSpace()],
  ['design-living','全屋体检','Living review',()=>FurnishLivingUI.open()],
  ['products','家具与产品资料','Product details',check('products')],
  ['pricing','预算与报价','Price review',check('pricing')]
 ]
};
// Groups set presentation order only. All commands, including direct search, share the same actions.
const headings={
 level:['完成面与铺贴','Finishes & tiling'],ceiling:['吊顶','Ceiling'],style:['材质与结构','Materials & structure'],
 electrical:['点位与照明','Points & lighting'],wiring:['管线与网络','Utilities & network'],
 'design-stay':['入住模拟','Occupancy'],tour:['空间查看','Views'],sun:['光照与表现','Lighting & rendering'],
 'design-living':['专项检查','Reviews']
};
function renderTools(nav){
 const rows=groups[current].filter(([id])=>id!=='design-impact'||state.architecture?.baseline);
 const list=document.createDocumentFragment();
 for(const row of rows){
  const id=row[0];
  if(headings[id]){
   const heading=document.createElement('h3');
   heading.textContent=tr(...headings[id]);list.append(heading);
  }
  const item=document.createElement('button');item.type='button';item.className='btn';
  item.dataset.workTool=id;item.textContent=text(row);
  if(id.startsWith('design-'))item.dataset.projectAction=id;
  if(id==='points')item.setAttribute('aria-controls','electrical-list-dock');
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
 const nav=$('#workspace-tools'),bar=$('#project-stage-actions');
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
 nav.hidden=!design;
 if(!design){syncPointList(nav);bar.removeAttribute('data-module');return;}
 roomPicker();
 if(previousMode!==ui.planMode){
  previousMode=ui.planMode;
  current=ui.planMode==='ceiling'?'design-finishes':ui.planMode==='furniture'?'design-canvas':'design-services';
 }
 if(action==='design-space'&&$('#dlg').hidden&&$('#panel [data-space-filter]'))current='design-space';
 const selected=action||current;
 bar.dataset.module=selected;
 for(const b of bar.querySelectorAll('[data-project-action]')){
  const on=b.dataset.projectAction===selected;
  b.classList.toggle('module-selected',on);
  b.setAttribute('aria-pressed',String(on));
 }
 const section=sections.find(s=>s[0]===current),key=text(section)+!!state.architecture?.baseline;
 if(lastKey!==key){
  lastKey=key;
  nav.dataset.section=current;
  dispatchEvent(new Event("workspace-section"));
  renderTools(nav);
  const title=$('aside.lib .sidebar-heading b');
  if(title)title.textContent=text(section);
 }
 if(current==='design-space')reviewIndex(nav);
 const points=nav.querySelector('[data-work-tool="points"]');
 if(points)points.setAttribute('aria-expanded',String(!$('#electrical-list-dock').hidden));
 nav.querySelector('[data-work-tool="space"]')?.toggleAttribute('hidden',!!$('#panel .space-cards')&&!$('aside.right').inert);
 const active=FurnishWaterUI.active()?'water':FurnishWiringUI.active()?'wiring':ui.planMode;
 nav.dataset.mode=active;
 syncPointList(nav);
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
function selectSection(id){
 if(!ready())return;
 if(id!=='design-finishes')window.FurnishTilePresetUI?.close();
 if(id==='design-budget')return FurnishWorkspace.open('budget');
 if(id==='design-compare')return FurnishWorkspace.open('compare');
 if(id!=='design-services'&&!$('#electrical-list-dock').hidden)$('#electrical-list-close').click();
 if((id!=='design-services'||ui.planMode==='ceiling')&&ui.planMode!=='furniture')FurnishElectricalUI.setMode('furniture');
 if(id!=='design-space'&&ui.tab==='space'){ui.tab='overview';renderPanel();}
 current=id;
 drawer('lib',true);
 $('aside.lib').scrollTop=0;
 if(id==='design-space')FurnishWorkflowTools.openSpace();
 sync();
}
async function run(id){
 for(const [section,rows] of Object.entries(groups)){
  const tool=rows.find(row=>row[0]===id);
  if(!tool)continue;
  if(current!==section&&section!=='design-budget')selectSection(section);
  if(!ready())return;
  if(id!=='presets')window.FurnishTilePresetUI?.close();
  try{await tool[3]();FurnishDesignUI.syncStageAction();}catch(e){toast(e.message);}
  return;
 }
}
function commands(){
 if(stage()!=='design')return [];
 return Object.values(groups).flat().filter(([id])=>id!=='design-impact'||state.architecture?.baseline)
  .map(([id,zh,en])=>({g:tr('工作区','Workspace'),icon:'grid',zh,en,run:()=>run(id)}));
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
 $('aside.lib .sidebar-heading').after(nav);
 nav.onclick=e=>{
  const b=e.target.closest('[data-work-tool]');
  if(b)return run(b.dataset.workTool);
  const row=e.target.closest('[data-index-issue]');
  if(!row||FurnishWorkflowTools.reviewProgress().issues!==issueList)return;
  const issue=issueList[Number(row.dataset.indexIssue)];
  if(!issue||!ready())return;
  for(const button of nav.querySelectorAll('[data-index-issue]'))button.setAttribute('aria-pressed',String(row===button));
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
