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
 if(stage()==='design'&&!switching)FurnishElectricalUI.setMode(id);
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
  ['ceiling','吊顶与剖面','Ceiling',mode('ceiling')],
  ['style','风格与材质','Materials',()=>FurnishMaterialUI.openStyle()],
  ['demolition','拆改工具','Demolition',click('[data-tool="demolish"]')],
  ['design-impact','查看拆改影响','Renovation impact',()=>FurnishDesignUI.openImpactReview()]
 ],
 'design-services':[
  ['electrical','插座与开关','Outlets & switches',mode('electrical')],
  ['points','插座清单','Outlet list',click('#electrical-list')],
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
  ['space','空间与开启核对','Space checks',()=>FurnishWorkflowTools.openSpace()],
  ['design-living','全屋体检','Living review',()=>FurnishLivingUI.open()],
  ['products','家具与产品资料','Product details',check('products')],
  ['pricing','预算与报价','Price review',check('pricing')]
 ]
};
const stage=()=>$('#project-flow [aria-current="step"]')?.dataset.projectStage;
let current='design-canvas',lastKey='',previousMode,issueList,issueFilter;
function reviewIndex(nav){
 const {status,issues}=FurnishWorkflowTools.reviewProgress();
 const filter=ui.spaceFilter||'unresolved';
 if(issueList===issues&&issueFilter===filter+status&&nav.querySelector('.issue-index'))return;
 issueList=issues;issueFilter=filter+status;
 const rows=status!=='ready'?[]:issues.map((v,index)=>({v,index})).filter(({v})=>
  filter==='all'||(v.ignored?'accepted':v.pending?'pending':'unresolved')===filter);
 nav.querySelector('.issue-index')?.remove();
 const index=document.createElement('section');index.className='issue-index';
 const labels={unresolved:tr('需处理','To review'),pending:tr('信息不足','Missing info'),accepted:tr('已核对','Reviewed'),all:tr('全部','All')};
 index.innerHTML='<h3>'+labels[filter]+' · '+(status==='ready'?rows.length:'—')+'</h3>'+rows.slice(0,100).map(({v,index})=>
  '<button class="btn" data-index-issue="'+index+'"><b>'+esc(nm(v.name))+'</b><small>'+esc(v.message)+'</small></button>').join('');
 nav.append(index);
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
 if(!design){bar.removeAttribute('data-module');return;}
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
  nav.innerHTML=groups[current].filter(([id])=>id!=='design-impact'||state.architecture?.baseline).map(row=>
   '<button class="btn" type="button" data-work-tool="'+row[0]+'" '+(row[0].startsWith('design-')?'data-project-action="'+row[0]+'"':'')+'>'+text(row)+'</button>').join('');
  const title=$('aside.lib .sidebar-heading b');
  if(title)title.textContent=text(section);
 }
 if(current==='design-space')reviewIndex(nav);
 const active=FurnishWaterUI.active()?'water':FurnishWiringUI.active()?'wiring':ui.planMode;
 for(const b of nav.querySelectorAll('[data-work-tool]')){
  if(['electrical','lighting','ceiling','water','wiring'].includes(b.dataset.workTool))b.setAttribute('aria-pressed',String(b.dataset.workTool===active));
 }
}
function ready(){
 if(stage()!=='design'||switching||window.View3D?.walking())return false;
 if(FurnishMaterialUI.dirty()||FurnishWaterUI.hasDraft()||FurnishWiringUI.hasDraft()){
  toast(tr('请先应用或取消当前草稿','Apply or cancel the current draft first'));return false;
 }
 if(!$('#dlg').hidden)closeDialog({returnToPrevious:false});
 return $('#dlg').hidden;
}
function selectSection(id){
 if(!ready())return;
 if(id==='design-budget')return FurnishWorkspace.open('budget');
 if(id==='design-compare')return FurnishWorkspace.open('compare');
 if(id!=='design-space'&&(id!=='design-services'||ui.planMode==='ceiling')&&ui.planMode!=='furniture')FurnishElectricalUI.setMode('furniture');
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
  try{await tool[3]();}catch(e){toast(e.message);}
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
  FurnishWorkspace.locateIssue(issue);
  drawer('panel',true);
 };
 sync();
});
window.FurnishTaskNavigation={sections,selectSection,sync,commands};
})();
