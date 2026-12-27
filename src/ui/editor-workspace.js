/* A view layer for production editors. Never clone a form or its draft. */
(function(){
'use strict';
const profiles=[
 ['cabinet','.cabinet-design','家具布置','柜体搭建',[['组件','.builder-library'],['设计','.builder-workspace'],['结构','.builder-structure'],['参数','.builder-properties']]],
 ['wardrobe','#wardrobe-planner','家具布置','衣柜方案',[['需求','section:first-of-type'],['放置','.wardrobe-placement'],['假设','.wardrobe-assumptions'],['比较','[data-w-results]'],['采用','.wardrobe-ack']]],
 ['manager','.design-manager','方案管理','方案与历史',[]],
 ['preset','[data-preset-editor]','硬装与材质','铺贴预设',[['名称','[data-preset-name]'],['分项','[data-preset-variant]'],['参数','[data-preset-variant-fields]']]],
 ['bindings','.tile-preset-face','硬装与材质','预设关联',[]],
 ['preset-save','[data-preset-capture-name]','硬装与材质','保存预设',[]],
 ['tiles','[data-tiling-workspace]','硬装与材质','铺砖设计',[['表面','.tiling-targets'],['图面','.tiling-preview'],['参数','.tiling-settings'],['核对','[data-tiling-review]']]],
 ['ceiling','#ceiling-design','硬装与材质','吊顶设计',[['区域','.ceiling-region-panel'],['编辑步骤','.ceiling-stage-tabs'],['图面','.ceiling-studio-canvas'],['保存','.ceiling-studio-footer']]],
 ['section','#ceiling-editor','吊顶设计','部件截面',[['尺寸','.ceiling-controls details'],['节点','.ceiling-node-fields'],['灯带','[data-ceiling-light-controls]'],['截面','.ceiling-canvases']]],
 ['network','#net-report','水电与灯光','网络分析',[['查看方案','#net-first'],['比较方案','#net-second'],['报告','#net-pages']]],
 ['utilities','.ut-panel','水电与灯光','管线工作区',[]],
 ['solar','#sun-latitude','效果与表现','日照设置',[]],
 ['occupancy','#stay-go','入住体验','模拟入住',[]],
 ['recap','#stay-review','入住体验','入住回顾',[]],
 ['living','[data-living="review"]','校核','全屋体检',[]],
 ['living','[data-living="path"]','入住体验','生活动线与站位',[]],
 ['living','[data-living="lights"]','水电与灯光','智能排灯',[]],
 ['prices','#price-basis-rows','预算与采购','商品与材料估价',[]],
 ['specs','#material-select','预算与采购','材料规格',[]],
 ['product','#prod-select','家具布置','商品资料',[]],
 ['impact','#renovation-impact-list','硬装与材质','拆改影响',[]],
 ['budget','.purchase-workspace','预算与采购','预算与订单',[]],
 ['compare','#cmp-result','方案管理','比较方案',[]],
 ['products','#delivery-review-rows','资料核对','产品与报价',[]],
 ['checks','#space-run','校核','完整检查',[]],
 ['preview','.slide-preview','方案讲解','演示预览',[]],
 ['slides','.presentation','出图交付','方案讲解',[]],
 ['slide','.presentation-form','方案讲解','页面编辑',[]],
 ['report','.report-workspace','出图交付','成果配置',[]],
 ['records','.delivery-ledger','出图交付','交付记录',[]]
];
const button=(label,fn)=>{
 const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=label;b.onclick=fn;return b;
};
function jump(node){
 if(!node)return;
 for(let n=node;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;
 if(!node.getClientRects().length)return toast('当前步骤没有此项，请先切换相关设置');
 node.scrollIntoView({block:'nearest',inline:'nearest'});
 if(!node.matches('input,select,textarea,button,summary,a,[tabindex]'))node.tabIndex=-1;
 node.focus({preventScroll:true});
}
function filterRows(parent,selector,placeholder,anchor){
 if(!parent)return;
 const field=document.createElement('input');
 field.type='search';field.placeholder=placeholder;field.setAttribute('aria-label',placeholder);
 field.className='editor-filter';
 const apply=()=>{
  const word=field.value.trim().toLowerCase();
  for(const row of parent.querySelectorAll(selector))row.classList.toggle('editor-unmatched',!!word&&!row.textContent.toLowerCase().includes(word));
 };
 field.oninput=apply;
 (anchor||parent).prepend(field);
 const observer=new MutationObserver(()=>{if(!field.isConnected)observer.disconnect();else if(field.value)apply();});
 observer.observe(parent,{childList:true,subtree:true});
 return ()=>observer.disconnect();
}
let dispose;
function clear(){
 dispose?.();dispose=null;
 document.querySelector('#editor-strip')?.remove();
 const shell=document.querySelector('#dlg');
 if(shell){delete shell.dataset.studio;delete shell.dataset.canvasOnly;}
}
function mount(){
 if(document.querySelector("#editor-strip"))return;
 const body=$('#dlgBody'),shell=$('#dlg');
 if(!body||shell.hidden)return;
 const profile=profiles.find(([,sel])=>body.querySelector(sel));
 if(!profile)return;
 const [key,selector,category,title,sections]=profile;
 const host=body.querySelector(selector);
 shell.dataset.studio=key;
 const strip=document.createElement('nav');strip.id='editor-strip';strip.setAttribute('aria-label',title);
 const caption=document.createElement('span');caption.textContent=category;
 strip.append(caption);
 for(const [label,target] of sections){
  const section=host.querySelector(target);
  if(!section)continue;
  const link=button(label,()=>{
   shell.removeAttribute('data-canvas-only');
   if(focus){focus.setAttribute('aria-pressed','false');focus.textContent='专注图面';}
   jump(host.querySelector(target));
  });
  strip.append(link);
 }
 let focus;
 if(['tiles','cabinet','section','ceiling'].includes(key)){
  focus=button('专注图面',()=>{
   const on=shell.toggleAttribute('data-canvas-only');
   focus.setAttribute('aria-pressed',String(on));
   focus.textContent=on?'恢复面板':'专注图面';
  });
  focus.setAttribute('aria-pressed','false');strip.append(focus);
 }
 const search=document.createElement('input');search.type='search';search.placeholder='查找设置或操作';
 search.setAttribute('aria-label',search.placeholder);
 const hits=document.createElement('output');
 let index=-1;
 const matches=()=>{
  const q=search.value.trim().toLowerCase();
  if(!q)return [];
  return [...body.querySelectorAll('label,summary,button,h3,th')].filter(node=>{
   if(node.closest('[hidden],.editor-unmatched'))return false;
   return (node.innerText||node.textContent||node.getAttribute('aria-label')||'').toLowerCase().includes(q);
  });
 };
 search.oninput=()=>{index=-1;hits.textContent=search.value?matches().length+' 项':'';};
 const forward=step=>{
  const list=matches();if(!list.length)return;
  index=(index+(step<0&&index<0?0:step)+list.length)%list.length;
  if(shell.hasAttribute('data-canvas-only'))focus.click();
  const node=list[index];
  jump(node.control||node);
  hits.textContent=(index+1)+' / '+list.length;
 };
 search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();forward(e.shiftKey?-1:1);}};
 strip.append(search,hits,button('下一项',()=>forward(1)));
 // Keep navigation next to the title. Simple workspaces need no second row.
 const header=shell.querySelector('.dlg-head');
 if(shell.classList.contains('stage-workspace')||['solar','occupancy','recap','living','network','manager'].includes(key)){
  caption.remove();
  header.insertBefore(strip,shell.querySelector('#dlgClose'));
 }else header.after(strip);
 if(key==='cabinet'&&host.querySelector('.builder-card'))dispose=filterRows(host.querySelector('.builder-library'),'.builder-card','查找组件');
 if(key==='prices')dispose=filterRows(host,'article','查找材料或商品',body);
 if(key==='products')dispose=filterRows(host,'article','按产品或问题筛选',body);
 if(key==='slides')dispose=filterRows(host.querySelector('.presentation-list'),'li','查找讲解页',host.querySelector('.presentation-columns section'));
 // Only the stage controls run the editor's draft guard before replacing its workspace.
 if(shell.classList.contains('stage-workspace')&&['cabinet','tiles','ceiling','section'].includes(key)){
  const inactive=[...document.querySelectorAll('.project-bar > :not(#project-flow)')].filter(el=>!el.inert);
  inactive.forEach(el=>el.inert=true);
  const release=dispose;
  dispose=()=>{inactive.forEach(el=>el.inert=false);release?.();};
 }
}
function services(panel){
 const list=panel.querySelector('.electrical-panel');
 if(!list||list.querySelector('.editor-filter,#wiring-form,#water-error'))return;
 const selector='.water-row,.wiring-list>li,.electrical-entry';
 if(list.querySelectorAll(selector).length<2)return;
 const anchor=document.createElement('div');
 list.querySelector(selector).closest('.wiring-list,.electrical-list-groups,.water-row').before(anchor);
 filterRows(list,selector,'查找名称、规格或类型',anchor);
}
function dock(el){
 const head=el.querySelector('.lighting-head,.blender-dock-head');
 if(!head)return;
 const toggle=button('放大预览',()=>{
  const wide=el.classList.toggle('editor-expanded');toggle.textContent=wide?'还原':'放大预览';
  toggle.setAttribute('aria-pressed',String(wide));
 });
 head.insertBefore(toggle,head.lastElementChild);
}
function site(body){
 const contents=body.querySelector('article');
 if(!contents)return;
 const nav=document.createElement('nav');nav.className='site-index';
 for(const h of contents.querySelectorAll('h2,h3'))nav.append(button(h.textContent,()=>jump(h)));
 contents.before(nav);
}
window.FurnishEditorWorkspace={mount,clear,dock,site,filterRows,services};
})();
