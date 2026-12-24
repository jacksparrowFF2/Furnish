(function(){
'use strict';
const L=FurnishLiving,G=FurnishGeometry;
const number=(id,label,value,min,max)=>`<label>${label}<input id="lr-${id}" type="number" min="${min}" max="${max}" value="${value}" required></label>`;
const options=names=>names.map((name,i)=>`<option value="${i}">${esc(name)}</option>`).join('');
function map(polys,content,cls=''){
 const [x,y,X,Y]=G.bbox(polys.flat()),pad=Math.max(X-x,Y-y)*.04;
 return `<svg class="${cls}" viewBox="${x-pad} ${y-pad} ${X-x+2*pad} ${Y-y+2*pad}">${polys.map(p=>`<polygon points="${p.join(' ')}" fill="white" stroke="#708680" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join('')}${content}</svg>`;
}
function open({findings=[],profile={},tab=0}={}){
 const plan=FurnishProject.effectivePlan(PLAN,state),rooms=plan.rooms.filter(r=>r.counted!==false),before=snap(),planId=PLAN.id;
 const catalog=FurnishCatalogData.library.flatMap(c=>c.items).filter(it=>FurnishProducts.definition(it[0])?.downlight);
 const q=id=>$('#lr-'+id),value=id=>Number(q(id).value);
 let report,person,results;
 const floors=Object.values(plan.floorFinish?.areas||{}).map(r=>r.finishedZ).filter(Number.isFinite);
 const bottom=profile.bottom??(floors.length?Math.max(...floors):0);
 const tabs=['全屋体检','生活动线','智能排灯'];
 openDialog({title:'方案体检与排灯',wide:true,actions:[{label:'关闭'}],body:`<div class="living-review">
  <div class="actions">${tabs.map((title,i)=>`<button class="btn" id="lr-tab${i}">${title}</button>`).join('')}</div>
  <div id="lr-profile" class="lr-fields">${number('width','通行宽度 mm',profile.width??550,200,1200)}${number('height','身高 mm',profile.height??1700,500,2400)}${number('reach','平面触及 mm',profile.reach??650,200,1500)}${number('bottom','通行底标高 mm',bottom,-2000,2000)}<button class="btn" id="lr-refresh">重新体检</button></div>
  <div id="lr-error" role="alert" class="project-error"></div>
  <div id="lr-0"></div>
  <div id="lr-1" hidden></div>
  <div id="lr-2" hidden>
   <div class="lr-fields"><label>房间<select id="lr-room">${options(rooms.map(r=>r.name||r.id))}</select></label><label>筒灯<select id="lr-type">${options(catalog.map(it=>it[1]))}</select></label>
   ${number('cols','每行数量',3,1,8)}${number('rows','行数',2,1,8)}${number('gap','最小边距 mm',600,50,10000)}
   ${number('dx','横距 · 0 均分',0,0,20000)}${number('dy','纵距 · 0 均分',0,0,20000)}
   ${number('mount','无平顶灯底 mm',2500,100,20000)}${number('plane','工作面标高 mm',750,0,20000)}${number('target','目标均值 lx',150,1,5000)}
   <button class="btn primary" id="lr-generate">比较阵列</button></div>
   <p class="muted">按房间外框居中，间距单位 mm。自动匹配平顶，排除冲突点。保留原灯和按键，新增灯需另行关联。仅估算本房间筒灯直射光，不含遮挡、反射与日光。无标称光通量时使用预览值。绿点为新灯，红叉为排除点，黄色深浅表示相对目标的照度。</p>
   <div id="lr-results" class="lr-options"></div></div></div>`,onOpen:install});
 function safe(fn){
  return ()=>{
   try{
    q('error').textContent='';
    if(PLAN.id!==planId||before!==snap())throw Error('方案已改变，请关闭后重新打开。');
    fn();
   }catch(e){if(q('error'))q('error').textContent=e.message;else toast(e.message);}
  };
 }
 function install(){
  tabs.forEach((_,i)=>q('tab'+i).onclick=()=>{
   tabs.forEach((_,j)=>{q(j).hidden=i!==j;q('tab'+j).classList.toggle('primary',i===j);q('tab'+j).setAttribute('aria-pressed',String(i===j));});
   q('profile').hidden=i===2;q('error').textContent='';
   if(i!==2&&!report)q('refresh').click();
  });
  q('refresh').onclick=safe(refresh);
  q('profile').oninput=()=>{report=null;q(0).textContent=q(1).textContent='参数已变更，请重新体检。';};
  function previewRoom(){
   const room=rooms[value('room')];
   results=null;
   q('results').innerHTML=room?'<article class="lr-card"><b>'+esc(room.name||room.id)+' · 房间轮廓</b>'+map([room.poly],'')+'</article>':'';
  }
  q(2).oninput=previewRoom;
  previewRoom();
  q('generate').onclick=safe(generate);
  q('tab'+tab).click();
 }
 function refresh(){
  for(const field of q('profile').querySelectorAll('input'))if(!field.reportValidity())return;
  person={width:value('width'),height:value('height'),reach:value('reach'),bottom:value('bottom')};
  report=L.review(plan,state,person);
  const rows=report.rows.concat(FurnishProject.review(plan,state).filter(v=>!v.ignored).map(v=>({...v,level:v.pending?'待确认':v.kind==='passage'?'风险':'冲突',group:'空间'})));
  rows.unshift(...findings.map(r=>({...r,level:'待确认',group:'模拟入住',name:getF(r.id)?.name||'体验站位'})));
  const levels=['冲突','风险','待确认'];
  rows.sort((a,b)=>levels.indexOf(a.level)-levels.indexOf(b.level));
  const groups=['全部类别',...new Set(rows.map(r=>r.group))];
  const locations=rows.map(r=>{
   if(r.group==='模拟入住'&&r.at)return {room:rooms.find(v=>G.inPoly(...r.at,v.poly)),label:'体验站位 '+r.at.map(Math.round).join(' / ')+' mm'};
   const f=getF(r.id),room=f?rooms.find(v=>G.inPoly(f.cx,f.cy,v.poly)):rooms.find(v=>v.id===r.id);
   return {room,label:[room?.name,f&&('X '+Math.round(f.cx)+' / Y '+Math.round(f.cy))].filter(Boolean).join(' · ')};
  });
  q(0).innerHTML=`<div class="lr-summary">${levels.map(k=>k+' '+rows.filter(r=>r.level===k).length).join('　 · 　')}　 / 　${report.points.length} 个操作点</div>
  <div class="lr-fields"><select aria-label="房间筛选" id="lr-area">${options(['全部房间',...rooms.map(r=>r.name||r.id)])}</select><select aria-label="类别" id="lr-filter">${options(groups)}</select><select aria-label="等级" id="lr-level">${options(['全部等级',...levels])}</select></div>
  <p class="muted">空间项沿用未确认的空间核对结果。站位按统一绝对底标高 ${person.bottom} mm、门扇打开、家具正面及开启范围估算。人体参数仅用于本次预演。高度待核 ${report.pending.length} 项，未完整建模 ${report.unmodeled.length} 项。</p><div id="lr-list"></div>`;
  function filter(){
   const area=rooms[value('area')-1],group=groups[value('filter')],level=levels[value('level')-1];
   q('list').innerHTML=rows.map((r,i)=>{
    if(area&&locations[i].room!==area||value('filter')&&group!==r.group||level&&level!==r.level)return '';
    return `<div class="lr-row"><span class="lr-tag" data-level="${r.level}">${r.level}</span><div><b>${r.group} · ${esc(r.name||r.id||'建筑')}</b> <span class="muted">${esc(locations[i].label)}</span><small>${esc(r.message)}</small></div>${r.at||getF(r.id)||r.doorIndex!==undefined||r.kind==='passage'?`<button class="btn" data-locate="${i}">定位</button>`:''}</div>`;
   }).join('')||'当前筛选没有事项';
  }
  q('list').onclick=safeLocate;
  function safeLocate(e){const b=e.target.closest('[data-locate]');if(b)safe(()=>{
   const issue=rows[b.dataset.locate];
   if(issue.group==='模拟入住'&&issue.at&&!getF(issue.id)){
    const [x,y]=issue.at;
    zoomToBox([x-500,y-500,x+500,y+500],400);
   }
   FurnishWorkspace.locateIssue(issue);
  })();}
  q('area').onchange=q('filter').onchange=q('level').onchange=filter;filter();
  routes();
 }
 function routes(){
  const points=report.points,labels=options(points.map(p=>(rooms.find(r=>r.id===p.roomId)?.name||'')+' · '+p.kind+' / '+p.name));
  const scenes=L.scenarios(points);
  q(1).innerHTML=`<div class="lr-fields"><label>场景<select id="lr-scene">${options(scenes.map(s=>s.name))}</select></label>
   <label>起点<select id="lr-from">${labels}</select></label><label>终点<select id="lr-to">${labels}</select></label>
   <button class="btn primary" id="lr-run">检查动线</button><button class="btn" id="lr-all">检查全部场景</button></div>
   <p class="muted">按场景预选首个匹配点，可另选起终点。门扇按打开状态，家具沿用当前姿态。扫地机按直径 360、高 100 mm 圆包络预演。未模拟跨坎及转身。</p><div id="lr-path"></div>`;
  function previewEndpoints(){
   const markers=['from','to'].map((id,i)=>{
    const point=points[q(id).selectedIndex];
    return point?`<circle cx="${point.x}" cy="${point.y}" r="150" fill="${i?'#d57725':'#097b71'}"/>`:'';
   });
   q('path').innerHTML='<p class="muted">'+(markers.every(Boolean)?'绿色起点，橙色终点。点击「检查动线」查看通行结果。':'没有匹配的操作点，请手动选择。')+'</p>'+map(plan.rooms.map(r=>r.poly),markers.join(''),'lr-map');
  }
  q('scene').onchange=()=>{
   const {from,to}=scenes[value('scene')];
   q('from').selectedIndex=points.indexOf(from);
   q('to').selectedIndex=points.indexOf(to);
   previewEndpoints();
  };
  q('scene').onchange();
  for(const id of ['from','to'])q(id).onchange=previewEndpoints;
  q('all').onclick=safe(()=>{
   q('path').innerHTML=scenes.map(({name,from,to,robot},i)=>{
    if(!from||!to)return `<div class="lr-row">${name} · 缺少匹配操作点，请手动选择。</div>`;
    const r=L.route(plan,state,from,to,robot?L.profiles.robot:person);
    const status=r.path.length?(r.unmodeled.length||r.pending.length?'路径待复核':'找到候选路径'):'未找到路径';
    return `<div class="lr-row"><div><b>${name} · ${status}</b><small>${esc(from.name)} → ${esc(to.name)}</small></div><button class="btn" data-scene-index="${i}">查看路径</button></div>`;
   }).join('');
   for(const b of q('path').querySelectorAll('button'))b.onclick=()=>{
    q('scene').selectedIndex=Number(b.dataset.sceneIndex);q('scene').onchange();q('run').click();
   };
  });
  q('run').onclick=safe(()=>{
   const a=points[q('from').selectedIndex],b=points[q('to').selectedIndex];
   if(!a||!b||a===b)throw Error('请选择两个不同的操作点。');
   const result=L.route(plan,state,a,b,scenes[value('scene')].robot?L.profiles.robot:person);
   const {path,length,bottleneck,endpoints,unmodeled,pending}=result;
   const label=path.length?`找到候选路径 · ${(length/1000).toFixed(2)} m · 最窄圆包络 ${Math.round(bottleneck.width)} mm`:
    '未找到路径 · '+(!endpoints[0]?'起点受阻 ': '')+(!endpoints[1]?'终点受阻':'')+' 请复核站位与障碍物。';
   const shapes=state.furniture.flatMap(f=>G.footprints(f)).map(p=>`<polygon points="${p.join(' ')}" fill="#9cb1ac" opacity=".32"/>`).join('');
   q('path').innerHTML=`<div class="lr-summary">${label} · 待核高度 ${pending.length} · 未建模 ${unmodeled.length}</div>`+
    map(plan.rooms.map(r=>r.poly),shapes+`<polyline points="${path.join(' ')}" stroke="#08796d" stroke-width="60" fill="none"/><circle cx="${a.x}" cy="${a.y}" r="120" fill="#097b71"/><circle cx="${b.x}" cy="${b.y}" r="120" fill="#d57725"/>`,'lr-map')+
    '<p class="muted">绿色起点，橙色终点。灰色为家具平面投影，通行按实体高度核对。'+esc(result.limit)+'</p>';
  });
 }
 function generate(){
  const room=rooms[value('room')],it=catalog[value('type')];
  if(!room||!it)throw Error('请先选择有效的房间与灯具。');
  for(const field of q(2).querySelectorAll('input'))if(!field.reportValidity())return;
  const config=Object.fromEntries(['cols','rows','gap','dx','dy','mount','plane','target'].map(k=>[k,value(k)]));
  results=FurnishLightArray.compare(plan,state,room,config,(x,y)=>createCatalogFurniture(it,x,y)[0]);
  q('results').innerHTML=results.map((r,i)=>{
   const dots=r.samples.map(([x,y],j)=>`<circle cx="${x}" cy="${y}" r="75" fill="#eab432" opacity="${Math.min(.9,r.values[j]/config.target*.55)}"/>`).join('');
   const lamps=r.items.map(f=>`<circle cx="${f.cx}" cy="${f.cy}" r="85" fill="#11695f"/>`).join('');
   const conflicts=r.rejected.map(f=>`<path d="M${f.cx-75} ${f.cy-75}l150 150m0 -150l-150 150" stroke="#b44332" stroke-width="32"/>`).join('');
   return `<article class="lr-card"><b>${i===0&&r.items.length?'推荐 · ':''}${r.name}</b>${map([room.poly],dots+lamps+conflicts)}
    新增 ${r.items.length} 盏 · ${r.watts} W<br>均值 ${Math.round(r.mean)} lx · 最低 / 平均 ${r.uniformity.toFixed(2)}
    <p class="muted">含已有筒灯 ${r.prior} 盏 · ${r.flat?'匹配平顶':'未匹配平顶，开孔待核'}</p>
    ${r.rejected.length?`<details><summary>排除 ${r.rejected.length} 处</summary>${r.rejected.map(f=>`<div>${f.cx}, ${f.cy} · ${esc(f.reason)}</div>`).join('')}</details>`:''}
    <button class="btn primary" data-apply-lamps="${i}" ${r.items.length?'':'disabled'}>应用 ${r.items.length} 盏</button></article>`;
  }).join('');
  for(const b of q('results').querySelectorAll('button'))b.onclick=safe(()=>{
   const {items}=results[b.dataset.applyLamps];
   if(!items.length||items.length+state.furniture.length>2000)throw Error('请检查新增数量与方案家具上限。');
   mutate(()=>state.furniture.push(...items));
   closeDialog();selectIds(items.map(f=>f.id));toast('已新增 '+items.length+' 盏筒灯，请核实安装与开关关联。');
  });
 }
}
window.FurnishLivingUI={open};
})();
