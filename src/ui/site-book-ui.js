(function(){
'use strict';
const B=FurnishSiteBook,P=FurnishProject,files=new Map(),stars=new Map();
const planNow=()=>P.effectivePlan(PLAN,state);
const nameOf=r=>nm(state.rooms[r.id]?.name||r.name);
const xyz=p=>[p.x,p.y,p.z].join(', ');
function parsePoint(s){
 const a=s.trim().split(/[\s,，]+/).map(Number);
 if(a.length!==3||a.some(v=>!Number.isFinite(v)))throw Error('每行请填 X, Y, 离地高度，单位 mm');
 return {x:a[0],y:a[1],z:a[2]};
}
function dialog(title){
 const d=document.createElement('dialog');d.className='site-dialog';
 d.innerHTML=`<div class="site-row"><strong>${title}</strong><button class="btn" data-exit>关闭　Esc</button></div><div class="site-body"></div>`;
 d.querySelector('[data-exit]').onclick=()=>d.close();
 d.addEventListener('keydown',e=>e.stopPropagation());
 d.onclose=()=>d.remove();document.body.append(d);d.showModal();
 return d;
}
function options(rows,value){
 return rows.map(([id,label])=>`<option value="${esc(id)}" ${value===id?'selected':''}>${esc(label)}</option>`).join('');
}
function summary(l){
 const refs=[l.device,...l.points.map(p=>p.furnitureId)].filter(Boolean);
 return [B.kinds[l.kind][0],l.built?'竣工实测':'设计',l.diameter?'Ø'+l.diameter+' mm':'管径未知',l.length==null?'端点或转弯待核对':(l.length/1000).toFixed(2)+' m',...new Set(refs.map(id=>getF(id)?.name||'失联 '+id))].join(' · ');
}
function describe(l){return summary(l)+'\n'+l.points.map(xyz).join('\n');}
async function visit(room,key,keys){
 try{
  if(FurnishMaterialUI.active())throw Error('请先关闭风格与材质');
  if(!is3D())await setView('3d');
  await View3D.automationReady();
  const plan=planNow();
  if(key!==undefined){
   const lines=B.lines(state,plan).filter(l=>l.length!=null&&l.path.length>1&&(!keys||keys.includes(l.key)));
   View3D.visit({lines,key,kinds:B.kinds,describe});return;
  }
  const boxes=B.obstacles(plan,state),storage='furnish.tour.'+FurnishPresentation.fingerprint([store._repository?.file??null,PLAN.id,FurnishDesign.activeDesign(store,PLAN.id)?.id]);
  if(!stars.has(storage)){
   let list=[];
   try{list=JSON.parse(localStorage.getItem(storage)||'[]').filter(f=>[f.p,f.t].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite))&&typeof f.name==='string').slice(-40);}catch{}
   stars.set(storage,list);
  }
  const favorites=stars.get(storage);
  View3D.visit({room,favorites,favorite(view,name){
   favorites.push({name,id:view.id,p:view.p.toArray(),t:view.t.toArray()});
   if(favorites.length>40)favorites.shift();
   try{localStorage.setItem(storage,JSON.stringify(favorites));}catch{toast('收藏仅保留到本次关闭');}
  },eye(r){
   const [x0,y0,x1,y1]=bbox(r.poly),z=Math.min(1520,P.roomCeilingHeight(state,r)-250);
   const candidates=[];if(z<950)return candidates;
   for(const u of [.2,.8,.35,.65,.5,.1,.9])for(const v of [.8,.2,.65,.35,.5,.1,.9]){
    const x=x0+(x1-x0)*u,y=y0+(y1-y0)*v,p={x,y,z};
    if(![-220,220].every(i=>[-220,220].every(j=>inPoly(x+i,y+j,r.poly))))continue;
    if(!boxes.some(b=>B.crosses({...p,z:300},p,b.lo,b.hi,210)))candidates.push(p);
   }
   return candidates;
  }});
 }catch(e){toast(e.message);}
}
async function hash(file){
 if(file.size>64*1024*1024)throw Error('单个附件请控制在 64 MiB 内');
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(v=>v.toString(16).padStart(2,'0')).join('');
}
function data(file){
 return new Promise((resolve,reject)=>{
  const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(file);
 });
}
function save(blob,name){
 const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
function editor(room,record,old,refresh){
 const base=state,book=state.siteBook||{routes:[],records:[]},r=old||{room},d=dialog(record?'竣工资料':'管线坐标'),lines=B.lines(state,planNow());
 const rooms=[['','全屋'],...ROOMS.map(a=>[a.id,nameOf(a)])];
 const reference=(rows,id)=>options([['','未关联'],...(id&&!rows.some(a=>a[0]===id)?[[id,'失联 · '+id]]:[]),...rows],id);
 d.querySelector('.site-body').innerHTML=`<form>
 <label>名称<input required name="title" maxlength="160" value="${esc(r.name||'')}"></label>
 <label>房间<select name="room">${options(rooms,r.room)}</select></label>
 ${record?`<label>类型<select name="type">${options(B.types.map(x=>[x,x]),r.type)}</select></label>
 <label>日期<input type="date" name="date" value="${esc(r.date||'')}"></label>
 <label>墙面 / 部位<input name="wall" maxlength="160" value="${esc(r.wall||'')}"></label>
 <label>管线<select name="route">${reference(lines.map(l=>[l.key,l.name]),r.route)}</select></label>
 <label>坐标 mm<input name="point" placeholder="X,Y,离地高度" value="${r.point?xyz(r.point):''}"></label>
 <label>现场记录<textarea name="note" maxlength="4000">${esc(r.note||'')}</textarea></label>
 <label>附件<input type="file" name="file" accept="image/*,.pdf,.dwg,.dxf"></label>
 <small>${esc(r.file||'')} 仅保存文件名与 SHA-256。重启后需重新关联原件。</small>`:
 `<label>类型<select name="kind">${options(Object.entries(B.kinds).map(([k,[title]])=>[k,title]),r.kind||'cold')}</select></label>
 <label>状态<select name="built">${options([['0','设计'],['1','竣工实测']],r.built?'1':'0')}</select></label>
 <label>管径 mm<input type="number" name="diameter" min="0.1" max="2000" step="any" required value="${r.diameter??20}"></label>
 <label>关联设备<select name="device">${reference(state.furniture.map(f=>[f.id,f.name+' · '+f.id]),r.device)}</select></label>
 <label>折点 mm<textarea name="points" required rows="6" placeholder="每行 X,Y,离地高度">${r.points?.map(xyz).join('\n')||''}</textarea></label>
 <small>平面原始坐标，至少两行。设备为记录关联，折点不随设备移动。</small>`}
 <output role="alert"></output><button class="btn primary">保存</button></form>`;
 const form=d.querySelector('form');
 form.onsubmit=async e=>{
  e.preventDefault();const a=Object.fromEntries(new FormData(form)),list=record?'records':'routes',button=form.querySelector('button');
  button.disabled=true;
  try{
   const row={id:r.id||crypto.randomUUID(),name:a.title.trim(),room:a.room};
   if(record){
    const digest=a.file.name?await hash(a.file):r.hash||'';
    if(a.file.name)files.set(digest,a.file);
    Object.assign(row,{type:a.type,date:a.date,wall:a.wall,route:a.route,note:a.note,point:a.point.trim()?parsePoint(a.point):null,file:a.file.name||r.file||'',hash:digest});
   }else Object.assign(row,{kind:a.kind,built:a.built==='1',device:a.device,diameter:Number(a.diameter),points:a.points.trim().split(/\n/).map(parsePoint)});
   if(!d.open)return;
   if(state!==base||(state.siteBook&&state.siteBook!==book))throw Error('方案已改变，请重新打开');
   const next={...book,[list]:old?book[list].map(x=>x.id===row.id?row:x):[...book[list],row]};
   B.validate(next);mutate(()=>state.siteBook=next);d.close();refresh();
  }catch(e){form.querySelector('output').textContent=e.message;}finally{button.disabled=false;}
 };
}
function drawing(room){
 const {svg}=preparePlanSVG({light:true,visibleLayers:false});
 if(room){
  const [x,y,u,v]=bbox(room.poly.map(point=>FurnishDrawing.rotate(point,drawingRotation())));
  const w=u-x+800,h=v-y+800;
  svg.setAttribute('viewBox',[x-400,y-400,w,h].join(' '));svg.setAttribute('height',Math.round(1200*h/w));
  svg.querySelector('#gCompass')?.remove();
 }
 return new XMLSerializer().serializeToString(svg);
}
function open(room='',overview=false,fromOverview=false){
 if(FurnishMaterialUI.active()||FurnishElectricalUI.active()){toast('请先结束材质或插座编辑');return;}
 const d=dialog(overview?'房间概览':'竣工资料'),body=d.querySelector('.site-body');
 function render(){
  const book=state.siteBook||{routes:[],records:[]},plan=planNow(),roomList=ROOMS.filter(r=>!room||room===r.id),r=roomList[0];
  const category=FurnishShowcase.categories(LIB),titles={cabinet:'柜体',device:'家电',structure:'结构',decor:'软装',panel:'插座开关',light:'灯具',furniture:'家具'};
  const items=state.furniture.filter(f=>!room||inPoly(f.cx,f.cy,r.poly)),ids=new Set(items.map(f=>f.id));
  const progress=FurnishWorkflowTools.reviewProgress(),issues=(progress.issues||[]).filter(i=>!i.ignored&&(!room||ids.has(i.id)||ids.has(i.otherId)));
  const all=B.lines(state,plan),lines=all.filter(l=>!room||l.room===room||l.path.some(p=>inPoly(p.x,p.y,r.poly)));
  const records=book.records.filter(a=>!room||a.room===room),boxes=lines.length?B.obstacles(plan,state):[];
  const title=room?nameOf(r):'全屋',amount=f=>P.furnitureAmount(f,priceOf);
  const rows=roomList.map(a=>`<button data-room="${esc(a.id)}">${esc(nameOf(a))}　${roomAreaText(plan,a.id)} · 标高 ${P.roomCeilingHeight(state,a)} mm · ${esc(nm(MATS[state.rooms[a.id]?.mat||a.mat]?.name||'未定'))}</button>`).join('');
  const actions=(list,i)=>`<button data-edit="${list}" data-i="${i}">编辑</button><button data-remove="${list}" data-i="${i}">删除</button>`;
  body.innerHTML=`<div class="site-row"><select aria-label="查看房间">${options([['','全屋'],...ROOMS.map(a=>[a.id,nameOf(a)])],room)}</select>
   <button data-visit>空间导览</button><button data-plan>平面图 ↓</button><button data-view="">管线透视</button><button data-add="routes">＋ 管线</button><button data-add="records">＋ 资料</button>
   <button data-link>关联原件</button><input type="file" multiple hidden><button data-export>导出交接册</button></div>
   <output role="status"></output><article><h2>${esc(title)}</h2><small>净面积按完成面计算，减少量用原始面积减去净面积。各项分别四舍五入到 0.01 m²。</small><div class="site-rooms">${rows}</div>
   ${overview?'':`<h3>管线 · ${lines.length}</h3>
   <small>折点 X, Y, 离地高度（mm）。包围盒交叠仅供现场复核，含端点、洞口及未知高度投影。原有电路请到布线工具编辑。</small>
   ${lines.map((l,i)=>`<section><b style="color:${B.kinds[l.kind][1]}">${esc(l.name||l.id)}</b>　${esc(summary(l))}
    ${l.length!=null?`<button data-view="${esc(l.key)}">透视定位</button>`:''}
    ${l.key.startsWith('site/')?actions('routes',i):''}
    <p>${esc(l.points.map(p=>Number.isFinite(p.z)?xyz(p):'高度待确认').join(' → '))}</p>
    <small>交叠候选　${esc(B.hits(l,boxes).join('、')||'—')}</small></section>`).join('')}
   <h3>现场资料 · ${records.length}</h3>
   ${records.map((a,i)=>`<section><b>${esc(a.name)}</b> · ${esc([a.type,a.date,ROOMS.find(r=>r.id===a.room)?.name||a.room,a.wall,a.point&&xyz(a.point),a.route&&(all.find(l=>l.key===a.route)?.name||'失联 '+a.route)].filter(Boolean).join(' · '))} ${actions('records',i)}
    <p>${esc(a.note)}</p><div data-file="${i}">${esc(a.file)} ${a.file?files.has(a.hash)?`<button data-save="${i}">下载原件</button>`:'（待关联）':''}</div></section>`).join('')}
   `}<h3>空间待核对 · ${progress.status==='ready'?issues.length:'计算中，请刷新'}</h3><button data-refresh>刷新清单</button>
   ${issues.map(i=>`<button data-id="${esc(ids.has(i.id)?i.id:i.otherId||'')}">${esc(i.message)}</button>`).join('')}
   <h3>家具与设备 · ${items.length} 件　参考合计 ¥${items.reduce((a,f)=>a+amount(f),0).toFixed(2)}</h3>
   <small>按中心点归属，含参考价，未定价不计。独立功能区可能重叠。</small>
   ${items.map(f=>`<section><button data-id="${esc(f.id)}">${esc(f.name||f.type)}</button>　${titles[category(f)]} · ${P.purchaseStates[f.purchaseStatus||'planned']} · ${amount(f)?'¥'+amount(f).toFixed(2):'未计价'}　${esc(f.model||'')}</section>`).join('')}</article>`;
  if(overview){
   for(const button of body.querySelectorAll('[data-add],[data-edit],[data-remove],[data-link],[data-export]'))button.hidden=true;
   const link=document.createElement('button');link.dataset.siteRecords='';link.textContent='查看竣工资料';
   link.onclick=()=>{d.close();FurnishDesignUI.showStage('delivery');open(room,false,true);};
   body.querySelector('.site-row').append(link);
  }else if(fromOverview){
   const back=document.createElement('button');back.textContent='返回房间概览';back.dataset.siteBack='';
   back.onclick=()=>{d.close();FurnishDesignUI.showStage('design');open(room,true);};
   body.querySelector('.site-row').append(back);
  }
  window.FurnishEditorWorkspace?.site(body);
  const q=s=>body.querySelector(s),msg=s=>q('output').textContent=s;
  q('select').onchange=e=>{room=e.target.value;render();};
  q('[data-link]').onclick=()=>q('input').click();
  q('input').onchange=async e=>{
   try{
    let n=0;for(const f of e.target.files){const h=await hash(f);if(records.some(r=>r.hash===h)){files.set(h,f);n++;}}
    render();msg('已核对 '+n+' 个原件');
   }catch(e){msg(e.message);}
  };
  body.onclick=async e=>{
   const b=e.target.closest('button');if(!b)return;
   const a=b.dataset,list=a.edit||a.remove,old=list==='records'?records[a.i]:lines[a.i];
   try{
    if(a.room!==undefined){room=a.room;render();d.scrollTop=0;}
    if(a.refresh!==undefined)render();
    if(a.view!==undefined||a.visit!==undefined){d.close();if(!overview)FurnishDesignUI.showStage('design');visit(room,a.view);}
    if(a.id){d.close();if(!overview)FurnishDesignUI.showStage('design');selectIds([a.id]);if(is3D())View3D.focusSelection();}
    if(a.plan!==undefined)save(new Blob([drawing(room?r:null)],{type:'image/svg+xml'}),title+'平面图.svg');
    if(a.save!==undefined){const r=records[a.save];save(files.get(r.hash),r.file);}
    if(a.add||a.edit)editor(room,(a.add||a.edit)==='records',a.edit?old:null,render);
    if(a.remove&&confirm('删除记录「'+old.name+'」？原文件不受影响。')){
     mutate(()=>state.siteBook={...book,[list]:book[list].filter(x=>x.id!==old.id)});render();
    }
    if(a.export!==undefined){
     const article=q('article').cloneNode(true);
     article.querySelectorAll('button').forEach(el=>{
      const entry=document.createElement(el.dataset.room?'p':'span');
      if(el.dataset.id!==undefined||el.dataset.room)entry.textContent=el.textContent;
      el.replaceWith(entry);
     });
     const diagram=document.createElement('img');
     diagram.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(drawing(room?r:null));
     article.querySelector('h2').after(diagram);
     for(const page of state.presentation?.pages||[]){
      if(!page.capture||room&&page.roomId!==room)continue;
      const stale=FurnishPresentation.pageState(page,plan,state).stale;
      const title=document.createElement('h3');title.textContent=page.title+(stale?' · 讲解截图待更新':'');
      const image=new Image();image.src=page.capture.image;article.append(title,image);
     }
     const missing=records.filter(r=>r.file&&!files.has(r.hash));
     if(missing.length&&!confirm(missing.length+' 个原件未关联，仍导出索引？'))return;
     let bytes=0;
     for(const el of article.querySelectorAll('[data-file]')){
      const r=records[el.dataset.file],f=files.get(r.hash);if(!f)continue;
      if((bytes+=f.size)>128*1024*1024)throw Error('原件超过 128 MiB，请按房间导出');
      const url=await data(f),link=document.createElement('a');
      link.href='data:application/octet-stream;base64,'+url.split(',')[1];link.download=r.file;link.textContent=' 下载原件';el.append(link);
      if(/^image\/(png|jpeg|webp)$/.test(f.type)){const img=document.createElement('img');img.src=url;el.append(img);}
     }
     const html='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><title>Furnish 交接册</title><style>body{max-width:920px;margin:auto;font:16px/1.7 system-ui;color:#343735}section{padding:10px;border-bottom:1px solid #ddd;break-inside:avoid}img{display:block;max-width:100%}p{white-space:pre-wrap}</style>'+article.outerHTML;
     save(new Blob([html],{type:'text/html'}),title+'-交接册.html');
    }
   }catch(e){msg(e.message);}
  };
 }
 render();
}
$('#vTour').onclick=()=>visit('');
$('#vSite').onclick=()=>open('',true);
window.FurnishSiteUI={open,showLines:keys=>visit('',keys.length===1?keys[0]:'',keys)};
})();
