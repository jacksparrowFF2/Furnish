/* The candidate editor owns only a preview. Commit through the main undo stack. */
(function(){
'use strict';
const U=FurnishUtilities,B=FurnishSiteBook,G=FurnishGeometry;
const title=k=>B.kinds[k][0],metres=n=>n==null?'待核':(n/1000).toFixed(3)+' m';
const opts=rows=>rows.map(([key,text])=>`<option value="${esc(String(key))}">${esc(text)}</option>`).join('');
const input=(id,caption,value='',type='number')=>`<label>${caption}<input id="ut-${id}" type="${type}" value="${esc(String(value))}" ${type==='number'?'step="any"':'maxlength="80"'} required></label>`;
const systemOptions=keys=>opts(keys.map(k=>[k,title(k)]));
function diagram(plan,lines){
 const roomPolys=plan.rooms.map(r=>r.poly);
 const [x,y,X,Y]=G.bbox([...roomPolys.flat(),...lines.flatMap(l=>[l.extent.lo,l.extent.hi])]);
 const pad=Math.max(X-x,Y-y)*.05;
 const poly=(p,fill)=>`<polygon points="${p.join(' ')}" fill="${fill}" stroke="#a1afab" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
 return `<svg class="ut-map" role="img" aria-label="管线平面投影" viewBox="${x-pad} ${y-pad} ${X-x+pad*2} ${Y-y+pad*2}">
  ${roomPolys.map(r=>poly(r,'white')).join('')}
  ${plan.walls.map(([a,b,c,d])=>poly([[a,b],[a,d],[c,d],[c,b]],'#c3cfcc')).join('')}
  ${lines.map(l=>{
   if(l.length==null)return '';
   const color=B.kinds[l.kind][1];
   return `<g><title>${esc(l.name)}</title><polyline points="${l.path.map(p=>[p.x,p.y]).join(' ')}" fill="none" stroke="${color}" stroke-width="3" vector-effect="non-scaling-stroke" ${l.built?'stroke-dasharray="5 3"':''}/>
    ${[l.path[0],l.path.at(-1)].map((p,i)=>`<circle cx="${p.x}" cy="${p.y}" r="${pad*.24}" stroke="${color}" fill="${i?color:'white'}" stroke-width="2" vector-effect="non-scaling-stroke"/>`).join('')}</g>`;
  }).join('')}</svg>`;
}
function open(delivery=false,deviceId,back,resume={}){
 const device=deviceId&&getF(deviceId);
 if(FurnishWiringUI.hasDraft()||FurnishWaterUI.hasDraft())return toast('请先保存或取消当前管线草稿。');
 const plan=FurnishProject.effectivePlan(PLAN,state),before=snap(),owner=PLAN.id;
 const q=id=>$('#ut-'+id),value=id=>q(id).value;
 let boxes,review,ports=[],shown=[],rates=new Map(resume.rates),choices=[];
 const tabs=delivery?[[2,'算量与交底'],[1,'回路与核对']]:[[0,'生成路径'],[1,'回路与核对'],[2,'工程算量']];
 const endpoint=(key,text)=>`<div class="lr-fields"><label>${text}<select id="ut-${key}"></select></label>${['x','y','z'].map(k=>input(key+k,k==='z'?'绝对 Z':k.toUpperCase())).join('')}</div>`;
 openDialog({workspace:delivery?'delivery-utilities':'design-services',title:delivery?'水电交底':'水电规划与算量',wide:true,actions:back?[{label:resume.label||'返回入住回顾',fn:()=>{back();return false;}}]:[],body:`<div class="living-review ut-panel">
  <div class="actions">${tabs.map(([i,t])=>`<button class="btn" id="ut-tab${i}">${t}</button>`).join('')}</div>
  <div role="alert" id="ut-error" class="project-error"></div>
  ${delivery?'':`<section id="ut-create">
   <div class="lr-fields"><label>系统<select id="ut-kind">${systemOptions(U.kinds)}</select></label>
   ${input('name','回路或管段名称','','text')}${input('level','走线标高 mm',2400)}${input('diameter','外径 mm',20)}</div>
   ${endpoint('a','起点')}${endpoint('b','终点')}
   <p id="ut-tip" class="muted"></p>
   <div class="actions"><button id="ut-preview" class="btn primary">比较走法</button><span class="muted">仅预览，所有尺寸为 mm</span></div>
   <div id="ut-preview-body"></div>
  </section>`}
  <div id="ut-saved" hidden>
   <div class="lr-fields"><label>系统<select id="ut-system"><option value="">全部系统</option>${systemOptions(Object.keys(B.kinds))}</select></label>
    <label>回路或管段<select id="ut-group"></select></label>
    <label>状态<select id="ut-status"><option value="">设计和竣工</option><option value="0">设计</option><option value="1">竣工实测</option></select></label>
    <button class="btn" id="ut-view">三维透视</button></div>
   ${device?`<label><input type="checkbox" id="ut-device" checked> 仅显示端点关联「${esc(device.name)}」的管线</label>`:''}
   <label id="ut-find">查找管线或设备<input id="ut-query" type="search" placeholder="在当前回路中筛选"></label>
   <div id="ut-summary" class="lr-summary"></div>
   <div id="ut-report"></div><div id="ut-bill"></div>
  </div></div>`,onOpen:install});
 function guarded(fn){
  return ()=>{
   try{
    q('error').textContent='';
    if(PLAN.id!==owner||snap()!==before)throw Error('方案已变更，请重新打开。');
    fn();
   }catch(err){if(q('error'))q('error').textContent=err.message;else toast(err.message);}
  };
 }
 function install(){
  tabs.forEach(([i])=>q('tab'+i).onclick=guarded(()=>{
   tabs.forEach(([j])=>{q('tab'+j).classList.toggle('primary',i===j);q('tab'+j).setAttribute('aria-pressed',String(i===j));});
   if(!delivery)q('create').hidden=i!==0;
   q('saved').hidden=i===0;q('report').hidden=i!==1;q('bill').hidden=i!==2;
   q('find').hidden=i!==1;
   if(i){
    if(!review){review=U.inspect(plan,state,boxes??=U.obstacles(plan,state));groups();}
    render();
   }
  }));
  q('query').oninput=guarded(render);
  if(!delivery){
   q('kind').onchange=guarded(setSystem);
   q('create').oninput=e=>{if(!e.target.closest('#ut-preview-body')){choices=[];showEndpoints();}};
   q('preview').onclick=guarded(preview);
   q('kind').onchange();
  }
  q('system').onchange=guarded(()=>{groups();render();});
  for(const id of ['group','status'])q(id).onchange=guarded(render);
  q('view').onclick=guarded(()=>view(shown));
  if(device)q('device').onchange=guarded(render);
  q('tab'+(resume.tab??(delivery?2:device?1:0))).click();
  if(resume.tab){
   const line=review.rows.find(r=>r.key===resume.key);
   q('system').value=resume.system||'';groups();
   const group=resume.group&&line?JSON.stringify([line.kind,line.name]):resume.group;
   q('group').value=group||'';q('status').value=resume.status||'';
   q('query').value=resume.query||'';
   render();
   if(line&&resume.query&&!shown.includes(line)){q('query').value='';render();}
   const row=q('report').querySelectorAll('article')[shown.indexOf(line)];
   if(resume.scroll!==undefined)$('#dlgBody').scrollTop=resume.scroll;
   if(row){
    row.classList.add('ut-current');
    const target=row.querySelector('[data-ut-design],[data-ut-bends],[data-ut-name]')||row.querySelector('button');
    target?.focus({preventScroll:true});
    row.scrollIntoView({block:'nearest'});
   }
  }
 }
 function transfer(toDelivery,line){
  const context={tab:toDelivery?2:1,system:value('system'),group:value('group'),status:value('status'),rates:[...rates]};
  const work=state,plan=PLAN.id,qDevice=device&&q('device').checked;
  const go=(deliveryMode,options,returnTo)=>{
   if(state!==work||PLAN.id!==plan)return toast('方案已切换，请重新打开管线。');
   closeDialog({returnToPrevious:false});
   FurnishDesignUI.showStage(deliveryMode?'delivery':'design');
   if(!deliveryMode&&FurnishElectricalUI.active())FurnishElectricalUI.setMode('furniture');
   open(deliveryMode,device&&qDevice?device.id:undefined,returnTo,options);
  };
  if(toDelivery)return go(true,context);
  const origin={...context,query:value('query'),key:line.key,scroll:$('#dlgBody').scrollTop};
  go(false,{...context,system:line.kind,key:line.key,label:'返回水电交底'},()=>go(true,origin));
 }
 function setSystem(){
  const kind=value('kind'),wire=kind==='network'||kind==='power',control=kind==='control';
  ports=U.terminals(plan,state,kind);
  q('name').value=title(kind)+' '+(U.lines(plan,state).filter(l=>l.kind===kind).length+1);
  q('level').value=kind==='drain'?'':2400;
  q('diameter').value=wire?20:'';
  q('tip').textContent=wire?'箱体和面板随设备更新。外径可填 16、20、25、32。手填端点为固定坐标。':'路径按坐标保存，设备移动后需复测。'+(control?'优先匹配有线开关动作，控制关系不代表实际接线。':'设备中心仅供定位，请按实际接口修正。排水路径不自动设计坡度。');
  function fill(key){
   const p=ports[value(key)];
   for(const k of ['x','y','z']){
    const field=q(key+k);field.value=p?.[k]??'';
    field.readOnly=!!(wire&&p?.furnitureId);
   }
  }
  for(const key of ['a','b']){
   const choices=ports.map((p,i)=>[i,p]).filter(([,p])=>!control||(key==='a'?!p.light:p.light));
   const select=q(key);
   select.innerHTML=opts([['','手填坐标'],...choices.map(([i,p])=>[i,p.label+' · '+Math.round(p.x)+', '+Math.round(p.y)+(wire&&p.z==null?' · 高度待核':'')])]);
   const index=control?1:key==='a'?1:2;
   select.selectedIndex=choices.length>=index?index:0;
   select.onchange=()=>{fill(key);showEndpoints();};fill(key);
  }
  q('a').onchange=()=>{
   fill('a');
   if(control){
    const i=ports.findIndex(p=>p.light&&ports[value('a')]?.targets?.includes(p.device));
    q('b').value=i<0?'':String(i);fill('b');
   }
   showEndpoints();
  };
  if(control)q('a').onchange();else showEndpoints();
 }
 function showEndpoints(){
  const points=['a','b'].map(k=>({x:q(k+'x').valueAsNumber,y:q(k+'y').valueAsNumber}));
  const frame=q('preview-body');
  frame.innerHTML='<h3>端点位置</h3>'+diagram(plan,[])+'<p class="muted">A 起点 · B 终点　点击“比较走法”查看路径及待核项。</p>';
  const map=frame.querySelector('svg'),size=map.viewBox.baseVal.width/40;
  points.forEach(({x,y},i)=>{
   if(!Number.isFinite(x)||!Number.isFinite(y))return;
   map.insertAdjacentHTML('beforeend',`<g transform="translate(${x},${y})"><circle r="${size}" fill="${i?'#266662':'#ac471c'}"/><text fill="white" text-anchor="middle" y="${size*.35}" font-size="${size}">${i?'B':'A'}</text></g>`);
  });
 }
 function preview(){
  for(const field of q('create').querySelectorAll('input'))if(!field.reportValidity())return;
  const read=key=>({...ports[value(key)],...Object.fromEntries(['x','y','z'].map(k=>[k,q(key+k).valueAsNumber]))});
  choices=U.candidates(plan,state,{id:uid(),kind:value('kind'),name:value('name'),start:read('a'),end:read('b'),
   level:Number(value('level')),diameter:Number(value('diameter'))},boxes??=U.obstacles(plan,state));
  q('preview-body').innerHTML=`<div class="lr-fields"><label>优先列出待核项少、路径短的走法<select id="ut-option">${opts(choices.map((v,i)=>[i,v.title+' · '+metres(v.line.length)+' · 待核 '+v.issues.length]))}</select></label>
    <button class="btn primary" id="ut-apply">加入设计</button></div><div id="ut-sketch"></div>`;
  q('option').onchange=()=>{
   const {line,issues}=choices[value('option')];
   q('sketch').innerHTML=diagram(plan,[line])+details({...line,issues});
  };
  q('option').onchange();
  q('apply').onclick=guarded(()=>{
   if(FurnishElectricalUI.active())throw Error('请先切回家具视图，避免覆盖正在编辑的点位。');
   const {route}=choices[value('option')],patch=U.append(state,route);
   mutate(()=>Object.assign(state,patch));closeDialog();toast('已加入设计 · '+route.name);
  });
 }
 function view(rows){
  const keys=rows.filter(r=>r.length!=null).map(r=>r.key);
  if(!keys.length)throw Error('没有可透视的有效路径。');
  closeDialog();FurnishSiteUI.showLines(keys);
 }
 function groups(){
  const seen=new Map();
  for(const l of review.rows)if(!value('system')||value('system')===l.kind)seen.set(JSON.stringify([l.kind,l.name]),title(l.kind)+' · '+l.name);
  q('group').innerHTML=opts([['','全部回路'],...seen]);
 }
 function details(l){
  const m=U.measure(l);
  const refs=[l.fromId||l.matchedSwitch,l.toId].map(id=>id?(getF(id)?.name||'失联设备'):'固定坐标');
  return `<div class="ut-detail">${esc(refs.join(' → '))} · ${l.diameter?'Ø '+l.diameter:'管径待核'} · ${m?'水平 '+metres(m.horizontal)+' / 竖向 '+metres(m.vertical)+' / 实长 '+metres(m.total):'未计长度'}
   ${l.comparison?`<p>与同名设计比较，最大端点偏差 ${Math.round(l.comparison.delta)} mm，长度差 ${metres(l.comparison.length)}</p>`:''}
   <p class="ut-warn">${esc(l.issues.join('；')||'本次未发现交叠，施工条件仍需复核。')}</p>
   ${m?`<details><summary>路径点 · XYZ（mm）</summary>${l.path.map(p=>[p.x,p.y,p.z].map(n=>+n.toFixed(2)).join(' , ')).join('<br>')}</details>`:''}</div>`;
 }
 function render(){
  const kind=value('system'),group=value('group'),status=value('status');
  shown=review.rows.filter(l=>(!device||!q('device').checked||[l.fromId,l.toId,l.matchedSwitch].includes(device.id))&&(!kind||kind===l.kind)&&(!group||group===JSON.stringify([l.kind,l.name]))&&(!status||Number(status)===Number(l.built)));
  const term=q('find').hidden?'':value('query').trim().toLowerCase();
  if(term)shown=shown.filter(l=>[l.name,title(l.kind),...[l.fromId,l.toId,l.matchedSwitch].map(id=>id&&getF(id)?.name)].join(' ').toLowerCase().includes(term));
  const missing=review.missing.filter(m=>!kind||m.kind===kind);
  q('summary').textContent='当前 '+shown.length+' 条 · '+shown.filter(l=>l.issues.length).length+' 条待核 · 所选系统 '+missing.length+' 个点位待核';
  if(!q('bill').hidden)return bill();
  q('report').innerHTML=`<div id="ut-edit"></div><p class="muted">同系统同名记录归为一组。箱体连通按已绑定的强弱电端点追踪。仅检查几何交叠，墙、梁和板件按包围盒预警，共端及洞口需人工辨别。</p>
   ${shown.length?diagram(plan,shown):''}
   <details ${!shown.length?'open':''}><summary>系统点位待核 · ${missing.length}</summary>
   ${missing.map(m=>`<p>${esc(m.name)} · ${m.reason}</p>`).join('')}</details>
   ${shown.map((l,i)=>`<article class="lr-row"><div><b style="color:${B.kinds[l.kind][1]}">${title(l.kind)} · ${esc(l.name)}</b>　${l.built?'竣工实测':'设计'}${details(l)}</div>
   <button class="btn" data-ut-single="${i}" ${l.length==null?'disabled':''}>透视</button>
   ${delivery&&(U.canReroute(l)||!l.built)?`<button class="btn" data-ut-design="${i}">前往设计修改</button>`:''}
   ${!delivery&&U.canReroute(l)?`<button class="btn" data-ut-bends="${i}">改线</button>`:''}
   ${!delivery&&!l.built?`<button class="btn" data-ut-name="${i}">改组</button>`:''}</article>`).join('')}`;
  for(const b of q('report').querySelectorAll('[data-ut-single]'))b.onclick=guarded(()=>view([shown[b.dataset.utSingle]]));
  if(delivery){
   for(const b of q('report').querySelectorAll('[data-ut-design]'))b.onclick=guarded(()=>transfer(false,shown[b.dataset.utDesign]));
   return;
  }
  for(const b of q('report').querySelectorAll('[data-ut-name],[data-ut-bends]'))b.onclick=guarded(()=>{
   if(FurnishElectricalUI.active())throw Error('请先切回家具视图。');
   const rename=b.hasAttribute('data-ut-name'),l=shown[b.dataset.utName??b.dataset.utBends],host=q('edit');
   host.innerHTML=`<b>${esc(l.name)}</b><div class="lr-fields">${rename?input('new-name','同系统同名合并显示',l.name,'text'):input('new-height','重新走线标高 mm',l.path[1].z)}
    <button class="btn" id="ut-change">${rename?'保存名称':'预览改线'}</button><button class="btn" id="ut-cancel">取消</button></div><div id="ut-changes"></div>`;
   q('cancel').onclick=()=>host.replaceChildren();
   host.scrollIntoView({block:'nearest'});
   if(!rename)q('new-height').oninput=()=>q('changes').replaceChildren();
   q('change').onclick=guarded(()=>{
    if(rename){
     const name=value('new-name').trim();
     if(!name||name.length>80)throw Error('请填写 1–80 字名称');
     const routes=l.key.startsWith('wire/')?state.wireRoutes:state.siteBook.routes;
     mutate(()=>{routes.find(r=>r.id===l.id).name=name;});closeDialog();if(resume.key&&back)back();toast('已更新回路名称');return;
    }
    if(!q('new-height').reportValidity())return;
    const options=U.reroute(plan,state,l,Number(value('new-height')),boxes);
    q('changes').innerHTML=`<div class="lr-fields"><label>原长度 ${metres(l.length)}<select id="ut-bend">${opts(options.map((v,i)=>[i,v.title+' · '+metres(v.line.length)+' · 待核 '+v.issues.length]))}</select></label>
     <button class="btn primary" id="ut-replace">替换中间折点</button></div><div id="ut-redraw"></div>`;
    q('bend').onchange=()=>{
     const v=options[value('bend')];q('redraw').innerHTML=diagram(plan,[v.line])+details({...v.line,issues:v.issues});
    };
    q('bend').onchange();
    q('replace').onclick=guarded(()=>{
     const patch=U.replacePath(state,l,options[value('bend')].route);
     mutate(()=>Object.assign(state,patch));closeDialog();if(resume.key&&back)back();toast('已调整管线折点');
    });
   });
  });
 }
 function bill(){
  const sums=U.quantities(shown);
  const actions=delivery?`<button class="btn primary" id="ut-print">打印图册 / PDF</button><button class="btn" id="ut-dxf">下载 DXF</button><button class="btn" id="ut-csv">下载清单 CSV</button>`:'<button class="btn primary" id="ut-deliver">前往水电交底</button>';
  q('bill').innerHTML=`<div class="actions">${actions}</div>
   <p class="muted">按当前筛选出图，每条路径单独定位。设计和竣工分列，管线按中心线实长估价，未计损耗、线芯数及辅件。单价仅本次使用。</p>
   <table><thead><tr>${['系统 / 外径','状态','计入 / 待核','水平 m','竖向 m','实长 m','元 / m','小计 元'].map(s=>'<th>'+s+'</th>').join('')}</tr></thead><tbody>
   ${sums.map((s,i)=>`<tr><td>${title(s.kind)} Ø${s.diameter||'?'}</td><td>${s.built?'竣工':'设计'}</td><td>${s.count} / ${s.unknown}</td>
   ${[s.horizontal,s.vertical,s.total].map(n=>'<td>'+(n/1000).toFixed(3)+'</td>').join('')}
   <td><input type="number" aria-label="${title(s.kind)}每米单价" min="0" step="any" id="ut-rate${i}" value="${rates.get(s.key)??''}"></td><td id="ut-cost${i}"></td></tr>`).join('')}</tbody></table>
   <p id="ut-total" class="lr-summary"></p>`;
  function price(){
   const totals=[0,0];
   sums.forEach((s,i)=>{
    const field=q('rate'+i),rate=field.validity.valid?field.valueAsNumber:NaN;
    rates.set(s.key,Number.isFinite(rate)?rate:null);
    s.amount=Number.isFinite(rate)&&s.count?(s.total*rate/1000).toFixed(2):'待核';
    q('cost'+i).textContent=s.amount;
    totals[Number(s.built)]+=Number(s.amount)||0;
   });
   q('total').textContent='已计价部分　设计 ¥'+totals[0].toFixed(2)+'　竣工 ¥'+totals[1].toFixed(2)+'　未计价 '+sums.filter(s=>s.amount==='待核').length+' 组';
  }
  q('bill').oninput=price;price();
  if(!delivery){
   q('deliver').onclick=guarded(()=>transfer(true));
   return;
  }
  for(const type of ['print','dxf','csv'])q(type).onclick=guarded(()=>{
   if(!shown.length)throw Error('当前筛选没有可导出的管线。');
   const project=PLAN.name,design=FurnishDesign.activeDesign(store,PLAN.id)?.name||'当前方案';
   const date=new Intl.DateTimeFormat('en-CA').format(new Date());
   const name='水电交底-'+(device&&q('device').checked?'选中设备-':'')+(value('system')?title(value('system')):'全系统')+'-'+date;
   if(type==='csv'){
    const rows=[['系统','外径 mm','状态','计入','待核','水平 mm','竖向 mm','实长 mm','元/m','金额 元'],
     ...sums.map(s=>[title(s.kind),s.diameter||'未知',s.built?'竣工':'设计',s.count,s.unknown,...[s.horizontal,s.vertical,s.total].map(n=>n.toFixed(2)),rates.get(s.key)??'未知',s.amount])];
    return download(name+'.csv',new Blob(['\ufeff'+rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
   }
   const set=FurnishContractorDrawings.utilitySet({plan,rows:shown,project,design,date});
   if(type==='dxf')download(name+'.dxf',new Blob([FurnishDXFExport.contractor(set)],{type:'application/dxf'}));
   else download(name+'.html',new Blob([FurnishContractorExport.html(set)],{type:'text/html;charset=utf-8'}));
  });
 }
}
window.FurnishUtilityUI={open};
})();
