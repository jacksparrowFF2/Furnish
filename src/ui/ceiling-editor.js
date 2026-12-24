/* A separate section workspace; room changes enter the existing mutate history. */
(function(){
'use strict';
const C=FurnishCeiling,copy=v=>JSON.parse(JSON.stringify(v)),NS='http://www.w3.org/2000/svg';
const fmt=v=>String(Number(Number(v).toFixed(7))),effective=()=>FurnishWallFinish.spatial(FurnishProject.effectivePlan(PLAN,state));
let session=null;
let activePointerMenu=null;
function closePointerMenu(){activePointerMenu?.();activePointerMenu=null;}
function pointerMenu(event,items){closePointerMenu();event.preventDefault();event.stopPropagation();const menu=document.createElement('div');menu.className='ceiling-pointer-menu';menu.setAttribute('role','menu');menu.style.left=Math.max(8,Math.min(event.clientX,innerWidth-200))+'px';menu.style.top=Math.max(8,Math.min(event.clientY,innerHeight-items.length*42-16))+'px';items.forEach(item=>{const b=document.createElement('button');b.className='btn';b.setAttribute('role','menuitem');b.textContent=item.label;b.disabled=!!item.disabled;b.onclick=()=>{closePointerMenu();item.action();};menu.append(b);});document.body.append(menu);const outside=e=>{if(!menu.contains(e.target))closePointerMenu();},key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closePointerMenu();}};document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',key,true);activePointerMenu=()=>{menu.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',key,true);};menu.querySelector('button:not(:disabled)')?.focus();}
function insertSectionNode(s,key,point){try{if(s.dirty.size||s.mode==='draw')throw Error('请先更新预览或结束绘制，再操作截面');const next=copy(s.profile),v=next.section.vertices;if(v.length>=C.rules().maxVertices)throw Error('截面节点已达上限');const i=key?v.findIndex(p=>key.startsWith(p.id+':')):v.findIndex(p=>p.id===s.node),a=v[Math.max(0,i)],b=v[(Math.max(0,i)+1)%v.length],p=point?FurnishZoneGeometry.projectSegment(point,[a.u,a.d],[b.u,b.d]).point:[(a.u+b.u)/2,(a.d+b.d)/2];if(Math.hypot(p[0]-a.u,p[1]-a.d)<.001||Math.hypot(p[0]-b.u,p[1]-b.d)<.001)throw Error('请在边线中部加点');const node={id:'v_'+uid(),u:p[0],d:p[1]};v.splice(Math.max(0,i)+1,0,node);delete next.section.template;next.section.material=s.allowLight?'aluminum':'gypsum';C.section(next.section);s.profile=next;put(s);s.node=node.id;fillFields(s);render(s);}catch(e){s.error(e.message);}}

function annotateSection(svg,section){let layer=svg.querySelector('[data-section-measurements]');if(!layer){layer=document.createElementNS(NS,'g');layer.dataset.sectionMeasurements='';layer.setAttribute('pointer-events','none');svg.append(layer);}const matrix=svg.getScreenCTM(),scale=matrix?Math.hypot(matrix.a,matrix.b):1,pixel=1/Math.max(.00001,scale);layer.innerHTML=C.sectionMeasurements(section).map(m=>{const a=m.a.map((v,i)=>v+m.normal[i]*m.gap*pixel),b=m.b.map((v,i)=>v+m.normal[i]*m.gap*pixel),dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),tick=[-dy/length*3*pixel,dx/length*3*pixel],mid=a.map((v,i)=>(v+b[i])/2);return `<g data-section-dimension="${m.key}"><path d="M${m.a.join(' ')}L${a.join(' ')}L${b.join(' ')}L${m.b.join(' ')}M${a[0]-tick[0]} ${a[1]-tick[1]}l${tick[0]*2} ${tick[1]*2}M${b[0]-tick[0]} ${b[1]-tick[1]}l${tick[0]*2} ${tick[1]*2}" fill="none" stroke="#477b85" stroke-width="1" vector-effect="non-scaling-stroke"/><text x="${mid[0]}" y="${mid[1]-6*pixel}" text-anchor="middle" font-size="${12*pixel}" fill="#315c66" stroke="#faf9f4" stroke-width="${3*pixel}" paint-order="stroke">${esc(m.label)} ${Number(m.value.toFixed(2))} mm</text></g>`;}).join('');const bounds=svg.getBoundingClientRect();layer.querySelectorAll('text').forEach(text=>{const b=text.getBoundingClientRect(),dx=b.left<bounds.left+7?bounds.left+7-b.left:b.right>bounds.right-7?bounds.right-7-b.right:0,dy=b.top<bounds.top+7?bounds.top+7-b.top:b.bottom>bounds.bottom-7?bounds.bottom-7-b.bottom:0;if(dx)text.setAttribute('x',Number(text.getAttribute('x'))+dx*pixel);if(dy)text.setAttribute('y',Number(text.getAttribute('y'))+dy*pixel);});svg.querySelectorAll('[data-section-node]').forEach(el=>el.setAttribute('r',(el.dataset.sectionNode===session?.node?4:2.8)*pixel));svg.querySelectorAll('[data-section-draw-node]').forEach(el=>el.setAttribute('r',3*pixel));const direction=svg.querySelector('[data-section-light-direction]');if(direction&&section.light){const l=section.light,a=l.angle*Math.PI/180,end=[l.u+Math.cos(a)*22*pixel,l.d+Math.sin(a)*22*pixel];direction.setAttribute('d',`M${l.u} ${l.d}L${end.join(' ')}`);const dot=svg.querySelector('[data-section-light-tip]');dot.setAttribute('cx',end[0]);dot.setAttribute('cy',end[1]);dot.setAttribute('r',2*pixel);}}
function flushInput(s){clearTimeout(s.autoTimer);s.autoTimer=null;return !s.dirty.size||update(s,true);}

function open(id,options={}){
 if(!options.onDraft){const item=state.ceilings?.items.find(c=>c.id===id);return design(undefined,item?.regionId);}
 closeFabEditor(false);const plan=effective(),items=copy(options.items||[]),saved=items.find(c=>c.id===id&&c.kind==='profile');
 if(!saved)return toast('请先选择区域中的截面部件');
 const profile=saved,s={plan,items,profile:copy(profile),entry:JSON.stringify(state.ceilings||null),planId:PLAN.id,dirty:new Set(),mode:'select',draw:[],node:profile.section.vertices[0].id,preview:null,previewRequest:0,edge:null};
 s.allowLight=(options.partRole||C.sectionRole(profile.section))==='channel';s.templateKind=profile.section.template?.kind==='upChannel'?'upChannel':'lowCove';s.templateSeed=copy(s.templateKind==='upChannel'?C.channelValues(profile.section):profile.section.template?.values||C.rules().lowCove);
 s.items[s.items.findIndex(c=>c.id===id)]=s.profile;
 openDialog({title:'吊顶 · 部件截面编辑器',wide:true,body:`<div id="ceiling-editor" class="ceiling-editor"><p class="muted">编辑当前部件截面；采用后返回区域设计，统一保存。</p><div class="ceiling-workspace"><div class="ceiling-controls">
 <details ${saved&&s.templateKind!=='upChannel'?'':'open'}><summary>${s.templateKind==='upChannel'?'铝型材':'边吊结构'}尺寸 · 自动更新</summary><div class="form">${Object.entries(s.templateKind==='upChannel'?{width:'总宽',bodyWidth:'主体外宽',opening:'槽口净宽',height:'型材高度',wall:'示意壁厚',rail:'卡边高度',wingThickness:'翼边厚',...(s.templateSeed.mountDetail?{mountProjection:'安装侧凸出（示意）',mountHeight:'H形立边高（示意）',mountBridge:'横肋距顶（示意）',mountFootHeight:'下挡边高（示意）'}:{})}:{drop:'下吊',projection:'凸出',back:'背板厚',bottom:'底板厚',front:'前挡板厚',lip:'挡边总高'}).map(([k,label])=>`<label>${label} mm<input type="number" step="${s.templateKind==='upChannel'?'0.1':'1'}" data-cove="${k}" value="${s.templateSeed[k]}"></label>`).join('')}</div><small data-ceiling-template-note>修改尺寸自动重建参数化轮廓；自绘轮廓使用节点坐标。</small></details>
 <div class="ceiling-node-fields"><b data-ceiling-node-title>节点尺寸</b><div class="form"><label>距墙 u mm<input type="number" step="1" data-ceiling="node-u"></label><label>向下 d mm<input type="number" step="1" data-ceiling="node-d"></label></div></div>
 <details open data-ceiling-light-controls ${s.allowLight?'':'hidden'}><summary>灯槽内灯带位置与朝向</summary><div class="form"><label class="full">转角衔接<select data-ceiling="light-corner-mode"><option value="segmented">分段齐切</option><option value="arc">圆弧连续绕角</option></select></label></div><button class="btn" data-ceiling-action="compact-corner">收小转角</button><label><input type="checkbox" data-ceiling="light-enabled"> 设置灯带示意</label><div class="form">${[['light-u','距墙 u mm'],['light-d','向下 d mm'],['light-angle','朝向 °'],['light-width','灯带宽 mm'],['light-thickness','灯带厚 mm'],['light-cornerSetback','分段额外退让 mm'],['light-radius','中心线半径 mm']].map(([k,label])=>`<label>${label}<input type="number" step="1" data-ceiling="${k}"></label>`).join('')}</div><small>0°朝室内，−90°向上。L形默认分段齐切；圆弧模式生成一条连续灯带，半径按中心线计算。圆弧不采用分段额外退让。修改截面保留发光坐标与半径，并重新核对槽腔。尺寸为设计示意。</small></details>
 <details open><summary>开放端收口 · 保留上口开放</summary>${['start','end'].map((k,i)=>`<label><input type="checkbox" data-ceiling="${k}-enabled"> ${i?'末端':'起端'}增加端板</label><div class="form"><label>端板厚 mm<input type="number" step="1" data-ceiling="${k}-thickness"></label><label>灯带距内侧 mm<input type="number" step="1" data-ceiling="${k}-gap"></label></div>`).join('')}<small>端板向路径内侧占厚，灯带跟随其内侧退让。宽高随槽口更新；关闭收口保留尺寸，重新开启可继续使用。</small></details>
 <div class="actions"><span class="muted">有效输入自动更新预览</span><button class="btn" data-ceiling-action="update">重新校验</button><button class="btn" data-ceiling-action="restore-input">恢复未采用输入</button></div></div>
 <div class="ceiling-canvases"><div class="actions ceiling-tools"><button class="btn on" data-ceiling-mode="select">选择／拖动节点</button><button class="btn" data-ceiling-action="insert-node">插入节点</button><button class="btn" data-ceiling-action="delete-node">删除节点</button><button class="btn" data-ceiling-action="mirror-u">左右镜像</button><button class="btn" data-ceiling-action="mirror-d">上下镜像</button><button class="btn" data-ceiling-mode="draw">绘制新轮廓</button><button class="btn" data-ceiling-action="close-contour">闭合轮廓</button><button class="btn" data-ceiling-action="cancel-draw">取消绘制</button><button class="btn" data-ceiling-mode="light" ${s.allowLight?'':'hidden'}>点选发光位置</button></div><div class="ceiling-section-host" data-ceiling-section></div><p class="muted" data-ceiling-dimensions></p><p class="muted">u向室内、d向下；点选节点可输入精确坐标。右键顶点删除，右键或双击边线加点，选点后可按Delete删除。绘制时吸附水平／垂直及1 mm网格，点起点闭合。滚轮缩放截面。</p>
 <details open><summary>三维截面预览</summary><button class="btn" data-ceiling-action="preview-3d">查看三维预览</button><label>三维范围<select data-ceiling="preview-scope"><option value="sample">当前截面 · 600 mm样段</option><option value="light">连续灯带转角近景</option><option value="start">起端收口近景</option><option value="end">末端收口近景</option><option value="room">当前截面完整组合</option></select></label><p data-ceiling-preview-status class="muted" role="status"></p><div data-ceiling-3d hidden></div></details>
 </div></div><p data-ceiling-error class="project-error" role="alert"></p><div data-ceiling-pending role="status"></div><p data-ceiling-status role="status"></p><div class="actions ceiling-bottom"><button class="btn" data-ceiling-action="cancel">取消本次编辑</button><button class="btn primary" data-ceiling-action="apply">采用截面并返回</button></div></div>`,onClose:()=>{
  dispose(s);
  if(session!==s)return;
  session=null;
  if(!s.adopted&&$('#dlg').hidden&&PLAN.id===s.planId)options.onCancel?.();
 }});
 session=s;s.host=document.querySelector('#ceiling-editor');const get=k=>s.host.querySelector(`[data-ceiling="${k}"]`),error=m=>s.host.querySelector('[data-ceiling-error]').textContent=m;
 s.get=get;s.error=error;get('preview-scope').onchange=()=>{if(!s.host.querySelector('[data-ceiling-3d]').hidden)show3D(s);};
 const mark=group=>{s.dirty.add(group);s.host.querySelector('[data-ceiling-status]').textContent='正在校验输入并自动更新…';s.host.querySelector('[data-ceiling-action="apply"]').disabled=false;clearTimeout(s.autoTimer);s.autoTimer=setTimeout(()=>{s.autoTimer=null;update(s,true);},120);};
 s.host.querySelectorAll('[data-cove]').forEach(el=>el.oninput=()=>mark('template'));
 for(const k of ['node-u','node-d'])get(k).oninput=()=>mark('node');
 for(const k of ['light-enabled','light-u','light-d','light-angle','light-width','light-thickness','light-cornerSetback','light-radius','light-corner-mode'])get(k).oninput=()=>{mark('light');if(k==='light-corner-mode')lightControls(s);};
 for(const end of ['start','end']){get(end+'-enabled').onchange=()=>{if(s.dirty.has('end-values')&&!flushInput(s)){get(end+'-enabled').checked=!get(end+'-enabled').checked;error('请先修正或恢复端板尺寸，再切换收口。');return;}endControls(s);mark('ends');};for(const k of ['thickness','gap'])get(end+'-'+k).oninput=()=>mark('end-values');}
 s.host.querySelectorAll('[data-ceiling-mode]').forEach(b=>b.onclick=()=>{if(s.autoTimer&&!flushInput(s))return;if(s.mode==='draw'&&s.draw.length)return error('请先闭合轮廓或取消绘制，再切换工具。');if(s.dirty.size)return error('请先更新预览或恢复输入，再切换绘制工具。');s.mode=b.dataset.ceilingMode;if(s.mode==='draw')s.draw=[];s.host.querySelectorAll('[data-ceiling-mode]').forEach(x=>x.classList.toggle('on',x===b));error('');renderSection(s);});
 s.host.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();update(s);}});
 s.host.querySelectorAll('[data-ceiling-action]').forEach(b=>b.onclick=()=>{try{const action=b.dataset.ceilingAction;
  if(action==='update')return update(s);
  if(action==='restore-input'){clearTimeout(s.autoTimer);s.autoTimer=null;s.dirty.clear();fillFields(s);render(s);return;}
  if(action==='cancel'){closeDialog();return;}
  if(action==='apply'){
   if(s.mode==='draw'||s.draw.length)return error('绘制轮廓尚未闭合，请先闭合或取消绘制。');
   if(s.dirty.size&&!flushInput(s))return;
   if(PLAN.id!==s.planId||JSON.stringify(state.ceilings||null)!==s.entry)return error('正式吊顶已变化，请取消并重新打开，避免覆盖其他编辑。');
   C.validate({version:1,items:s.items});s.adopted=true;closeDialog();options.onDraft(copy(s.items));return;
  }
  if(s.autoTimer&&!flushInput(s))return;
  if(s.dirty.size)return error('请先更新预览或恢复输入，再执行此操作。');
  if(action==='close-contour')return closeContour(s);
  if(action==='cancel-draw'){s.mode='select';s.draw=[];s.host.querySelectorAll('[data-ceiling-mode]').forEach(b=>b.classList.toggle('on',b.dataset.ceilingMode==='select'));renderSection(s);return;}
  if(action==='mirror-u'||action==='mirror-d'){const next=copy(s.profile);next.section=C.mirrorSection(next.section,action==='mirror-u'?'u':'d');C.edit({ceilings:{version:1,items:s.items}},next);s.profile=next;put(s);fillFields(s);render(s);return;}
  if(action==='insert-node')return insertSectionNode(s,s.editEdge);
  if(action==='delete-node'){const next=copy(s.profile);next.section.vertices=next.section.vertices.filter(v=>v.id!==s.node);delete next.section.template;next.section.material=s.allowLight?'aluminum':'gypsum';C.section(next.section);s.profile=next;put(s);s.node=next.section.vertices[0].id;fillFields(s);render(s);return;}
  if(action==='preview-3d')return show3D(s);
  if(action==='compact-corner'){if(!s.profile.path.segments||!s.profile.section.light)throw Error('请先在L形造型中启用灯带');const R=C.compactLightRadius(s.profile.section.light);get('light-corner-mode').value='arc';get('light-radius').value=String(R);s.dirty.add('light');lightControls(s);return update(s);}
 }catch(e){error(e.message);}});
 const canvasHost=s.host.querySelector('[data-ceiling-section]'),mousePoint=e=>{const svg=canvasHost.querySelector('svg'),p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());return [p.x,p.y];};canvasHost.oncontextmenu=e=>{if(s.autoTimer)flushInput(s);if(s.dirty.size||s.mode==='draw'){e.preventDefault();return s.error('请先更新预览或结束绘制，再操作截面。');}const node=e.target.closest('[data-section-node]'),edge=e.target.closest('[data-section-edge]');if(node){s.node=node.dataset.sectionNode;fillFields(s);pointerMenu(e,[{label:'删除节点',disabled:s.profile.section.vertices.length<=3,action:()=>s.host.querySelector('[data-ceiling-action="delete-node"]').click()}]);}else if(edge){const key=edge.dataset.sectionEdge,point=mousePoint(e);pointerMenu(e,[{label:'在此增加节点',action:()=>insertSectionNode(s,key,point)}]);}};canvasHost.ondblclick=e=>{const edge=e.target.closest('[data-section-edge]');if(edge){e.preventDefault();insertSectionNode(s,edge.dataset.sectionEdge,mousePoint(e));}};s.host.addEventListener('keydown',e=>{if(['Delete','Backspace'].includes(e.key)&&e.target.closest?.('.ceiling-section')){e.preventDefault();e.stopPropagation();s.host.querySelector('[data-ceiling-action="delete-node"]').click();}});
 s.sectionObserver=new ResizeObserver(()=>{const svg=canvasHost.querySelector('svg');if(svg)annotateSection(svg,s.profile.section);});s.sectionObserver.observe(canvasHost);fillFields(s);render(s);
 s.host.querySelector('[data-ceiling-action="apply"]').textContent='采用截面并返回';
}
function read(s,k){const v=s.get(k).value;if(!v.trim())throw Error('请输入完整尺寸');const n=Number(v);if(!Number.isFinite(n))throw Error('尺寸须为有限数值');return n;}
 function put(s){s.items=s.items.map(c=>c.id===s.profile.id?s.profile:c);}
function lightControls(s){const g=s.get,L=C.route(s.profile).length===2,arc=g('light-corner-mode').value==='arc';g('light-corner-mode').disabled=!L;g('light-radius').disabled=!L||!arc;g('light-cornerSetback').disabled=!L||arc;const scope=g('preview-scope');scope.querySelector('[value=light]').disabled=!L||!arc;if(scope.value==='light'&&(!L||!arc))scope.value='sample';}
function endControls(s){for(const end of ['start','end']){const on=s.get(end+'-enabled').checked;for(const key of ['thickness','gap'])s.get(end+'-'+key).disabled=!on;s.get('preview-scope').querySelector(`[value=${end}]`).disabled=!on;if(s.get('preview-scope').value===end&&!on)s.get('preview-scope').value='sample';}}
function fillFields(s){
 const p=s.profile,g=s.get;if(p.section.template?.kind===s.templateKind)s.templateSeed=copy(s.templateKind==='upChannel'?C.channelValues(p.section):p.section.template.values);for(const el of s.host.querySelectorAll('[data-cove]'))el.value=String(s.templateSeed[el.dataset.cove]);s.host.querySelector('[data-ceiling-template-note]').textContent=p.section.template?'修改尺寸自动重建轮廓，保留安装姿态与发光位置。':'当前为自绘轮廓；上方为原模板值，修改会重建轮廓。节点坐标编辑保留自绘几何。';const n=p.section.vertices.find(v=>v.id===s.node)||p.section.vertices[0];s.node=n.id;g('node-u').value=String(n.u);g('node-d').value=String(n.d);s.host.querySelector('[data-ceiling-node-title]').textContent='节点 '+(p.section.vertices.indexOf(n)+1)+' · 精确坐标';
 const l=p.section.light||C.rules().light;g('light-enabled').checked=!!p.section.light;for(const k of ['u','d','angle','width','thickness'])g('light-'+k).value=String(l[k]);g('light-cornerSetback').value=String(l.cornerSetback??C.rules().corner.lightSetback);g('light-corner-mode').value=l.corner?.mode||'segmented';g('light-radius').value=String(l.corner?.radius??C.rules().corner.lightRadius);lightControls(s);for(const end of ['start','end']){const e=p.ends?.[end]||{...C.rules().endCap,enabled:false};g(end+'-enabled').checked=e.enabled;g(end+'-thickness').value=String(e.thickness);g(end+'-gap').value=String(e.lightGap);}endControls(s);
}
function update(s,preserveInput=false){
 clearTimeout(s.autoTimer);s.autoTimer=null;
 const focused=preserveInput&&s.host.contains(document.activeElement)&&document.activeElement.matches('input')?document.activeElement:null,raw=focused?.value;
 try{

  if(s.dirty.has('template')&&s.dirty.has('node'))throw Error('模板尺寸和节点同时有输入，请先恢复输入，再选择一种方式修改。');
  const next=copy(s.profile);
  if(s.dirty.has('template')){const q=Object.fromEntries([...s.host.querySelectorAll('[data-cove]')].map(el=>[el.dataset.cove,el.value.trim()?Number(el.value):NaN]));const shape=s.templateKind==='upChannel'?C.upChannel({...s.templateSeed,...q}):C.lowCove(q);if(s.templateKind!=='upChannel'){shape.light=copy(next.section.light||C.rules().light);if(!next.section.light)delete shape.light;}next.section=shape;}
  if(s.dirty.has('node')){const n=next.section.vertices.find(v=>v.id===s.node);n.u=read(s,'node-u');n.d=read(s,'node-d');delete next.section.template;}
  if(s.allowLight&&!(s.dirty.has('template')&&s.templateKind==='upChannel'&&!s.dirty.has('light'))){if(s.get('light-enabled').checked)next.section.light={u:read(s,'light-u'),d:read(s,'light-d'),angle:read(s,'light-angle'),width:read(s,'light-width'),thickness:read(s,'light-thickness')};else delete next.section.light;}
  if(next.section.light&&next.path.segments){next.section.light.cornerSetback=read(s,'light-cornerSetback');const mode=s.get('light-corner-mode').value;if(mode==='arc'||s.profile.section.light?.corner)next.section.light.corner={mode,radius:read(s,'light-radius')};}
  if(s.dirty.has('ends')||s.dirty.has('end-values')){const ends={};for(const end of ['start','end'])if(s.get(end+'-enabled').checked||s.profile.ends?.[end])ends[end]={enabled:s.get(end+'-enabled').checked,thickness:read(s,end+'-thickness'),lightGap:read(s,end+'-gap')};if(Object.keys(ends).length)next.ends=ends;else delete next.ends;}
  next.section.material=s.allowLight?'aluminum':'gypsum';
  let candidate=C.edit({ceilings:{version:1,items:s.items}},next).ceilings;
  s.profile=next;s.items=candidate.items;s.dirty.clear();fillFields(s);if(focused)focused.value=raw;render(s);s.host.querySelector('[data-ceiling-status]').textContent='预览已自动更新，尚未保存到房间。';return true;
 }catch(e){s.error(e.message+'；输入未采用，保留上次有效预览。');return false;}
}
function render(s){
 s.error('');renderSection(s);const data=C.derive(s.plan,{ceilings:{version:1,items:s.items}}).ceilings;
 const lightIssues=[...C.endCaps(s.profile).pending,...C.lightIssues(s.profile.section),...C.lightLayout(s.profile).pending],lightStatus=s.host.querySelector('[data-ceiling-preview-status]');lightStatus.textContent=lightIssues.length?lightIssues.join('；'):[s.profile.section.light?.corner?.mode==='arc'?'连续灯带：转角槽腔实体检查通过':'',...C.endCaps(s.profile).plates.map(p=>`${p.end==='start'?'起端':'末端'}板厚${fmt(p.thickness)}，灯带距内侧${fmt(p.lightGap)} mm（距路径端${fmt(p.thickness+p.lightGap)} mm）`)].filter(Boolean).join('；');lightStatus.dataset.conflict=String(lightIssues.some(m=>m.includes('相交')));
 s.host.querySelector('[data-ceiling-pending]').textContent=data.pending.map(v=>`${s.items.find(c=>c.id===v.id)?.name||'吊顶'}：${v.message}`).join('；');
 s.host.querySelector('[data-ceiling-action="apply"]').textContent='采用截面并返回';
 s.host.querySelector('[data-ceiling-status]').textContent='有效预览，应用后保存。';s.host.querySelector('[data-ceiling-action="apply"]').disabled=false;if(!s.host.querySelector('[data-ceiling-3d]').hidden)show3D(s,false);
}
function renderSection(s){
 const p=s.profile.section,vertices=p.vertices,u=vertices.map(v=>v.u),d=vertices.map(v=>v.d),width=Math.max(...u)-Math.min(...u),height=Math.max(...d)-Math.min(...d),margin=Math.max(8,Math.max(width,height)*.2),box=s.zoom||[Math.min(...u)-margin,Math.min(...d)-margin,Math.max(width+2*margin,height*.9),height+2*margin],stroke=1.5;
 const polygon=vertices.map(v=>`${v.u},${v.d}`).join(' '),light=p.light,lp=light?C.lightPolygon(light):[],angle=(light?.angle||0)*Math.PI/180;
 s.host.querySelector('[data-ceiling-section]').innerHTML=`<svg class="ceiling-section" tabindex="0" role="img" aria-label="吊顶二维截面" viewBox="${box.join(' ')}"><defs><pattern id="ceiling-section-grid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#dddcd6" stroke-width=".35"/></pattern></defs><rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="url(#ceiling-section-grid)"/><path d="M0 ${box[1]}V${box[1]+box[3]}M${box[0]} 0H${box[0]+box[2]}" stroke="#888" stroke-width="1" vector-effect="non-scaling-stroke"/><polygon points="${polygon}" fill="#ddd7c9" stroke="#726b5d" stroke-width="${stroke}" vector-effect="non-scaling-stroke"/>${vertices.map((v,i)=>{const b=vertices[(i+1)%vertices.length],selected=s.edge===v.id+':'+b.id;return `<line data-section-edge="${v.id}:${b.id}" x1="${v.u}" y1="${v.d}" x2="${b.u}" y2="${b.d}" stroke="${selected?'#168c77':'transparent'}" stroke-width="${selected?4:9}" vector-effect="non-scaling-stroke"><title>边长 ${fmt(Math.hypot(b.u-v.u,b.d-v.d))} mm</title></line>`;}).join('')}${light?`<polygon points="${lp.map(p=>p.join(',')).join(' ')}" fill="#ffbd52"/><path data-section-light-direction d="M${light.u} ${light.d}l${Math.cos(angle)*22} ${Math.sin(angle)*22}" stroke="#d48313" stroke-width="2" vector-effect="non-scaling-stroke"/><circle data-section-light-tip cx="${light.u+Math.cos(angle)*22}" cy="${light.d+Math.sin(angle)*22}" r="2" fill="#d48313"/>`:''}${vertices.map((v,i)=>`<circle data-section-node="${v.id}" cx="${v.u}" cy="${v.d}" r="${s.node===v.id?3.4:2.3}" fill="${s.node===v.id?'#087f6d':'white'}" stroke="#087f6d" stroke-width="1" vector-effect="non-scaling-stroke"><title>节点${i+1}：${fmt(v.u)}, ${fmt(v.d)} mm</title></circle>`).join('')}${s.draw.length?`<polyline points="${s.draw.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#df7728" stroke-width="2" vector-effect="non-scaling-stroke"/>${s.draw.map(p=>`<circle data-section-draw-node cx="${p[0]}" cy="${p[1]}" r="2.5" fill="#df7728"/>`).join('')}`:''}</svg>`;
 s.host.querySelector('[data-ceiling-dimensions]').textContent=`当前轮廓：凸出${fmt(width)} mm，下吊${fmt(height)} mm，${vertices.length}个节点${light?`；发光位置 u=${fmt(light.u)}、d=${fmt(light.d)} mm，${fmt(light.angle)}°${light.corner?.mode==='arc'?`；连续绕角 R=${fmt(light.corner.radius)} mm`:''}`:''}`;
 const svg=s.host.querySelector('.ceiling-section');annotateSection(svg,p);const coord=e=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());return [p.x,p.y];};
 svg.onwheel=e=>{e.preventDefault();const action=FurnishNavigation.wheel(e);if(action.kind==='pan'){s.zoom=FurnishNavigation.panBox(box,svg,action.x,action.y);renderSection(s);return;}const q=coord(e),factor=1/action.factor,w=box[2]*factor;if(w<10||w>40000)return;s.zoom=[q[0]+(box[0]-q[0])*factor,q[1]+(box[1]-q[1])*factor,w,box[3]*factor];renderSection(s);};
 svg.onpointerdown=e=>{
  if(e.button!==0)return;const matrix=svg.getScreenCTM();if(!matrix)return;e.preventDefault();svg.focus({preventScroll:true});if(s.autoTimer)flushInput(s);if(s.dirty.size)return s.error('请先修正或恢复输入，再操作截面。');const hit=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()),q=[hit.x,hit.y],pixels=Math.hypot(matrix.a,matrix.b),snap=C.rules().snapPixels/pixels;
  if(s.mode==='draw'){if(s.draw.length>=3&&Math.hypot(q[0]-s.draw[0][0],q[1]-s.draw[0][1])<=snap)return closeContour(s);let at=q.map(v=>Math.max(0,Math.round(v)));const prev=s.draw.at(-1);if(prev){const dx=Math.abs(q[0]-prev[0]),dy=Math.abs(q[1]-prev[1]);if(dx<dy&&dx<snap)at[0]=prev[0];else if(dy<snap)at[1]=prev[1];}s.draw.push(at);renderSection(s);return;}
  if(s.mode==='light'){
   let at=q.slice(),best=snap;for(let i=0;i<vertices.length;i++){const a=vertices[i],b=vertices[(i+1)%vertices.length],dx=b.u-a.u,dy=b.d-a.d,L=dx*dx+dy*dy,t=Math.max(0,Math.min(1,((q[0]-a.u)*dx+(q[1]-a.d)*dy)/L)),p=[a.u+dx*t,a.d+dy*t],dist=Math.hypot(p[0]-q[0],p[1]-q[1]);if(dist<best){best=dist;at=p;}}
   s.get('light-enabled').checked=true;s.get('light-u').value=fmt(at[0]);s.get('light-d').value=fmt(at[1]);s.dirty.add('light');update(s);return;
  }
  const node=e.target.closest('[data-section-node]');if(node){s.node=node.dataset.sectionNode;fillFields(s);renderSection(s);s.host.querySelector('.ceiling-section').focus({preventScroll:true});const before=copy(s.profile),itemsBefore=copy(s.items),zoomBefore=s.zoom,start={x:e.clientX,y:e.clientY},dragInverse=matrix.inverse();let moved=false;const move=ev=>{if(!moved&&Math.hypot(ev.clientX-start.x,ev.clientY-start.y)<3)return;moved=true;s.zoom=box;const point=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(dragInverse);s.get('node-u').value=fmt(Math.max(0,ev.shiftKey?point.x:Math.round(point.x)));s.get('node-d').value=fmt(Math.max(0,ev.shiftKey?point.y:Math.round(point.y)));s.dirty.add('node');update(s,true);},cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);document.removeEventListener('keydown',key,true);s.dragCleanup=null;},up=ev=>{move(ev);cleanup();},cancel=()=>{cleanup();s.profile=before;s.items=itemsBefore;s.zoom=zoomBefore;s.dirty.clear();fillFields(s);render(s);},key=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();cancel();}};window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cancel);document.addEventListener('keydown',key,true);s.dragCleanup=cleanup;return;}
  const edge=e.target.closest('[data-section-edge]');if(edge)s.editEdge=edge.dataset.sectionEdge;if(edge)s.edge=edge.dataset.sectionEdge;
 };
}
function closeContour(s){try{if(s.mode!=='draw')throw Error('请先选择绘制新轮廓');const section={vertices:s.draw.map(([u,d])=>({id:'v_'+uid(),u,d})),...(s.profile.section.material?{material:s.profile.section.material}:{}),...(s.profile.section.diffuser?{diffuser:copy(s.profile.section.diffuser)}:{}),...(s.profile.section.light?{light:copy(s.profile.section.light)}:{})};C.section(section);s.profile.section=section;put(s);s.mode='select';s.draw=[];s.node=section.vertices[0].id;s.host.querySelectorAll('[data-ceiling-mode]').forEach(b=>b.classList.toggle('on',b.dataset.ceilingMode==='select'));fillFields(s);render(s);}catch(e){s.error(e.message+'；绘制点保留，上次有效轮廓保持。');}}
function disposePreview(s){s.previewRequest++;s.preview?.dispose();s.preview=null;if(s.host){const h=s.host.querySelector('[data-ceiling-3d]');h.replaceChildren();h.hidden=true;}}
async function show3D(s,scroll=true){const h=s.host.querySelector('[data-ceiling-3d]'),scope=s.get('preview-scope').value;try{let items=s.items.filter(c=>c.roomId===s.profile.roomId);if(scope!=='room')items=[C.sample(s.profile)];if(['start','end'].includes(scope))items=[copy(s.profile)];const data=C.resolve({version:1,items});if(s.preview?.update&&s.previewScope===scope){s.preview.update(data);if(scroll)h.scrollIntoView({block:'center'});return;}disposePreview(s);h.hidden=false;h.textContent='正在生成三维预览…';const request=s.previewRequest;h.replaceChildren();const preview=await View3D.ceilingPreview(h,data,{focusLight:scope==='light',focusEnd:['start','end'].includes(scope)?scope:null});if(request!==s.previewRequest||!h.isConnected){preview.dispose();return;}s.preview=preview;s.previewScope=scope;if(scroll)h.scrollIntoView({block:'center'});}catch(e){s.error('三维预览未能加载：'+e.message);}}

function dispose(s){clearTimeout(s.autoTimer);s.sectionObserver?.disconnect();closePointerMenu();s.dragCleanup?.();disposePreview(s);}
function selectObject(id,edit=false){const c=state.ceilings?.items.find(c=>c.id===id);if(!c||!FurnishLayers.visible(state,'ceiling:'+id))return false;select({kind:'ceiling',id:c.id,regionId:c.regionId,layerObject:'ceiling:'+c.id});if(edit){if(FurnishLayers.locked(state,'ceiling:'+id)){toast('请先解锁此吊顶');return false;}open(id);}return true;}
// View preferences stay outside the project and its undo/save transactions.
const displayOpacity=new WeakMap();
function planOpacity(node,value){
 if(!displayOpacity.has(node))displayOpacity.set(node,node.getAttribute('opacity'));
 const next=value??displayOpacity.get(node);if(next===null)node.removeAttribute('opacity');else node.setAttribute('opacity',next);
}
function planMode(){return ['ceiling','electrical','lighting'].includes(ui.planMode)?ui.planMode:'furniture';}
function ceilingPoints(c){return (c.kind==='profile'?C.footprint(c):c.polygon).map(p=>p.join(',')).join(' ');}
function selectionChanged(){
 applyMode();refreshLevels();
 let overlay=document.querySelector('#gCeilingSelection');
 if(!overlay){overlay=document.createElementNS(NS,'g');overlay.id='gCeilingSelection';overlay.dataset.editOverlay='ceiling-selection';overlay.setAttribute('pointer-events','none');document.querySelector('#plan')?.append(overlay);}
 overlay.setAttribute('transform',`rotate(${drawingRotation()})`);
 const selected=ui.sel?.kind==='ceiling'&&state.ceilings?.items.find(c=>c.id===ui.sel.id);
 const items=selected&&FurnishLayers.visible(state,'ceiling:'+selected.id)?(FurnishProject.effectivePlan(PLAN,state).ceilings?.items||[]).filter(c=>(selected.regionId?c.regionId===selected.regionId:c.id===selected.id)&&FurnishLayers.visible(state,'ceiling:'+c.id)):[];
 overlay.innerHTML=items.map(c=>`<polygon points="${ceilingPoints(c)}" fill="none" stroke="${PAL.halo}" stroke-width="6" vector-effect="non-scaling-stroke"/><polygon data-ceiling-highlight="${esc(c.id)}" points="${ceilingPoints(c)}" fill="none" stroke="${ACC}" stroke-width="3" vector-effect="non-scaling-stroke"/>`).join('');
}
function applyMode(){
 const mode=planMode(),ceiling=mode==='ceiling';
 document.querySelectorAll('[data-plan-mode]').forEach(b=>b.setAttribute('aria-pressed',String(!globalThis.FurnishWaterUI?.active()&&b.dataset.planMode===mode)));
 const note=document.querySelector('#plan-display-note');
 note.textContent=globalThis.FurnishWaterUI?.active()?tr('水路标高使用项目绝对高度。','Water elevations are absolute project heights.'):mode==='lighting'
  ?tr('每条曲线代表一个按键的灯光控制关系。','Each curve shows the lights controlled by one button.')
  :mode==='electrical'
  ?tr('家具底图只读。点位高度从完成地面计。','Furniture is read-only. Socket heights are measured from the finished floor.')
  :ceiling?tr('吊顶高度从地砖完成面计；另列底部到房顶的距离','Ceiling heights use finished floors; underside-to-roof distance is listed separately')
   :tr('虚线为头顶吊顶投影 · 高度从地砖完成面计','Dashed lines: overhead ceiling · heights use finished floors');
 // Explicit SVG attributes survive PNG/SVG export without external CSS.
 for(const node of document.querySelectorAll('#gFurn > [data-fid]')){
  const f=getF(node.dataset.fid),spec=FurnishProducts.definition(f);
  planOpacity(node,ceiling&&!spec?.downlight&&!spec?.ceilingPanel&&f?.type!=='pendant'?'.25':null);
 }
 for(const node of document.querySelectorAll('#gRooms [data-room],#gRooms [data-floor-level]')){
  planOpacity(node,ceiling?(node.hasAttribute('data-floor-level')?'0':'.12'):null);
 }
}
function levelLabels(items,visibleOnly=true,scale=view.s){
 const groups=new Map();for(const c of items){if(visibleOnly&&!FurnishLayers.visible(state,'ceiling:'+c.id))continue;const key=c.regionId||c.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(c);}
 return [...groups.values()].map(list=>{
  const first=list[0],region=state.ceilings?.regions?.find(r=>r.id===first.regionId),poly=region?.polygon||(first.kind==='flat'?first.polygon:C.footprint(first)),display=poly.map(p=>drawingPoint(p)),xs=display.map(p=>p[0]),ys=display.map(p=>p[1]),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const levels=list.map(c=>c.kind==='flat'?c.height:c.height-Math.max(...C.sectionPoints(c.section).map(v=>v.d))),heights=C.heightMeasurements(FurnishProject.effectivePlan(PLAN,state),poly,levels),format=r=>r?Number(r.min.toFixed(1))+(r.max-r.min>.1?'～'+Number(r.max.toFixed(1)):'')+' mm':tr('待核对','Unknown'),text=tr('底部距地砖 ','Above finished floor ')+format(heights.aboveFloor),roofText=tr('底部距房顶 ','Underside to roof ')+format(heights.roofGap),name=region?.name||first.name;
  const font=Math.min(Math.max(120,10/Math.max(scale,.001)),Math.max(100,(right-left-100)/Math.max(name.length,text.length,roofText.length)/.65)),margin=font*1.5;
  // Place labels inside the projected region, with readable horizontal text even
  // after drawing rotation. Concave regions use an interior candidate search.
  const candidates=[[(left+right)/2,top+margin],...[[.25,.2],[.75,.2],[.5,.35],[.5,.65],[.25,.75],[.75,.75]].map(([x,y])=>[left+(right-left)*x,top+(bottom-top)*y])];
  const at=candidates.find(p=>C.inside(p,display)&&C.inside([p[0],p[1]+font*2.5],display))||display[0],world=drawingPoint(at,true);
  return `<g data-ceiling-level="${esc(first.regionId||first.id)}" pointer-events="none" transform="translate(${world.join(' ')}) rotate(${-drawingRotation()})"><title>${esc(name)} · ${tr('吊顶','Ceiling ')}${esc(text)} · ${esc(roofText)}</title><text text-anchor="middle" font-size="${font}" fill="#317580" stroke="${PAL.halo}" stroke-width="${font*.3}" paint-order="stroke">${esc(name)}</text><text y="${font*1.25}" text-anchor="middle" font-size="${font}" fill="#317580" stroke="${PAL.halo}" stroke-width="${font*.3}" paint-order="stroke">${esc(text)}</text><text y="${font*2.5}" text-anchor="middle" font-size="${font}" fill="#317580" stroke="${PAL.halo}" stroke-width="${font*.3}" paint-order="stroke">${esc(roofText)}</text></g>`;
 }).join('');
}
let labelViewKey='';
function refreshLevels(){
 const key=JSON.stringify([planMode(),view.s,drawingRotation()]);if(key===labelViewKey)return;labelViewKey=key;
 const g=document.querySelector('#gCeilings');if(!g)return;g.querySelectorAll('[data-ceiling-level]').forEach(n=>n.remove());
 if(planMode()==='ceiling')g.insertAdjacentHTML('beforeend',levelLabels(FurnishProject.effectivePlan(PLAN,state).ceilings?.items||[]));
}
function prepareExport(root,{visibleLayers=true}={}){
 root.querySelectorAll('[data-ceiling-target],#gCeilingSelection').forEach(n=>n.remove());
 root.querySelectorAll('[data-ceiling-level]').forEach(n=>n.remove());
 if(!visibleLayers)root.querySelectorAll('[data-ceiling-panels]').forEach(n=>n.style.removeProperty('display'));
 if(planMode()==='ceiling')root.querySelector('#gCeilings')?.insertAdjacentHTML('beforeend',levelLabels(FurnishProject.effectivePlan(PLAN,state).ceilings?.items||[],visibleLayers,.06));
}
function aluminumPlanSVG(c,bodies,style){
 const layout=C.aluminumLayout(c),slots=C.panelReplacements(c,bodies),holes=C.downlightHoles(c,bodies);
 const replaced=new Set(slots.map(s=>s.id)),path=ring=>'M'+ring.map(p=>p.join(' ')).join('L')+'Z';
 const outline=`fill="none" stroke="${PAL.winLine}" vector-effect="non-scaling-stroke"`;
 const panels=layout.panels.filter(p=>!replaced.has(p.id)).flatMap(p=>p.polygons).map(path).join('');
 const inner=c.aluminum.trim?path(layout.inner):'';
 const clipId=esc('ceiling-panel-holes-'+c.id);
 const clip=holes.length?`<clipPath id="${clipId}"><path clip-rule="evenodd" d="${path(c.polygon)}${holes.map(({x,y,r})=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0Z`).join('')}"/></clipPath>`:'';
 return `<g data-ceiling-panels="${esc(c.id)}" style="${style}" pointer-events="none">
 ${clip}<g ${clip?`clip-path="url(#${clipId})"`:''}>
 <path data-ceiling-panel-edges d="${panels}" ${outline} stroke-width="1.1"/>
 ${inner?`<path d="${inner}" ${outline} stroke-width="1.25"/>`:''}
 </g>
 ${slots.map(s=>`<path data-ceiling-panel-device="${esc(s.fid)}" d="${path(s.cell)}" ${outline} stroke-width="1.4"/>`).join('')}
 ${holes.map(({id,x,y,r})=>`<circle data-ceiling-panel-hole="${esc(id)}" cx="${x}" cy="${y}" r="${r}" ${outline} stroke-width="1.1"/>`).join('')}
 </g>`;
}
function afterRender(){
 let g=document.querySelector('#gCeilings');if(!g){g=document.createElementNS(NS,'g');g.id='gCeilings';}
 const ceiling=planMode()==='ceiling';if(ceiling)document.querySelector('#gLabels')?.before(g);else document.querySelector('#gRooms')?.after(g);
 g.setAttribute('transform',`rotate(${drawingRotation()})`);
 const plan=FurnishProject.effectivePlan(PLAN,state),items=plan.ceilings?.items||[];
 const bodies=ceiling&&items.some(c=>c.aluminum)?state.furniture.filter(f=>{
  const spec=FurnishProducts.definition(f);return !f.obj&&(spec?.downlight||spec?.ceilingPanel);
 }).map(f=>({f,vertical:FurnishDesign.furnitureVerticalBounds(f,plan,state.furniture)})):[];
 labelViewKey=JSON.stringify([planMode(),view.s,drawingRotation()]);
 g.innerHTML=items.map(c=>{
  const points=ceilingPoints(c),style=FurnishLayers.visible(state,'ceiling:'+c.id)?'':'display:none',aluminum=ceiling&&c.aluminum;
  const stroke=aluminum?PAL.winLine:ceiling?(c.kind==='profile'?'#a9732c':'#317580'):'#64868b';
  const dash=aluminum?'':`stroke-dasharray="${ceiling?'8 3 2 3':'6 4'}"`;
  return `<g><polygon data-ceiling-id="${esc(c.id)}" style="${style}" points="${points}" fill="${ceiling?(c.kind==='profile'?'#d7b580':'#a9d5dd'):'none'}" fill-opacity=".08" stroke="${stroke}" ${dash} stroke-width="${aluminum?'2.15':ceiling?'1.7':'1'}" vector-effect="non-scaling-stroke" pointer-events="none"><title>${esc(c.name)} · ${tr('吊顶投影','Overhead ceiling')}</title></polygon>
  ${aluminum?aluminumPlanSVG(c,bodies,style):''}
  <polygon data-ceiling-target="${esc(c.id)}" style="${style};cursor:pointer" points="${points}" fill="none" stroke="transparent" stroke-width="10" vector-effect="non-scaling-stroke" pointer-events="stroke"><title>${esc(c.name)} · 单击选中，双击编辑</title></polygon></g>`;
 }).join('')+(ceiling?levelLabels(items):'');
 selectionChanged();
 let down=null;const id=e=>e.target.closest('[data-ceiling-target]')?.dataset.ceilingTarget;g.onpointerdown=e=>{if(ui.tool==='select'&&e.button===0&&!spaceDown&&id(e)){e.stopPropagation();down=[e.clientX,e.clientY];}};g.onclick=e=>{const target=id(e);if(ui.tool==='select'&&target&&down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<6){e.stopPropagation();selectObject(target);}down=null;};g.ondblclick=e=>{const target=id(e);if(ui.tool==='select'&&target){e.preventDefault();e.stopPropagation();selectObject(target,true);}};

}
function design(previous,selectionId){return FurnishCeilingDesign.open({selectionId:selectionId||(ui.sel?.kind==='ceiling'?ui.sel.regionId:undefined)});}
window.addEventListener('load',()=>{afterRender();const rail=document.querySelector('.rail-tool-pop .rail-finishes');if(!rail)return;const b=document.createElement('button');b.className='btn';b.id='ceiling-open';b.innerHTML=ico('ceiling')+`<span data-zh="吊顶" data-en="Ceiling">${tr('吊顶','Ceiling')}</span>`;b.onclick=()=>design();rail.append(b);});
window.FurnishCeilingUI={selectObject,annotateSection,open,design,afterRender,selectionChanged,refreshLevels,prepareExport,pointerMenu,closePointerMenu};
})();
