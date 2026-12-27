(function(){
'use strict';
const L=FurnishLiving,G=FurnishGeometry,O=FurnishOccupancy;
const mm=(key,label,val,lo,hi)=>`<label>${label}<input id="stay-${key}" required type="number" value="${val}" min="${lo}" max="${hi}"></label>`;
const option=(value,name)=>`<option value="${value}">${esc(name)}</option>`;
const modes=[['day','白天'],['evening','晚间开灯'],['night','起夜夜灯']];
const modeList=modes.map(([id,title])=>option(id,title)).join('');
function positions(plan,s){
 const points=s.review.points.filter(p=>p.kind!=='扫地机').map(p=>({...p}));
 for(const f of s.work.furniture)if(O.sitting(f)==='坐下'){
  const [x,y]=L.local(f,0,f.d/2+s.person.width/2+30);
  points.push({id:f.id,name:f.name,kind:'就座',x,y});
 }
 for(const r of plan.rooms.filter(r=>r.counted!==false)){
  const [x,y,X,Y]=G.bbox(r.poly);
  const grid=[.5,.3,.7,.15,.85];
  find:for(const a of grid)for(const b of grid){
   const p={x:x+(X-x)*a,y:y+(Y-y)*b};
   if(G.inPoly(p.x,p.y,r.poly)&&!s.blocked(p)){
    points.push({...p,roomId:r.id,name:r.name||r.id,kind:'房间'});break find;
   }
  }
 }
 return points.map(p=>{
  const room=plan.rooms.find(r=>G.inPoly(p.x,p.y,r.poly)),f=s.item(p.id);
  // Handles can project beyond the nominal front. Search outwards only for self-obstruction.
  if(f&&p.kind==='柜体'&&s.blocked(p)?.id===f.id){
   for(let gap=40;gap<=s.person.reach-s.person.width/2;gap+=20){
    const [x,y]=L.local(f,0,f.d/2+s.person.width/2+gap);
    if(!s.blocked({x,y})){p.x=x;p.y=y;break;}
   }
  }
  const label=(room&&p.kind!=='房间'?room.name+' · ':'')+p.kind+' / '+p.name;
  let target;
  if(f){
   const h=FurnishDesign.furnitureVerticalBounds(f,plan,s.work.furniture);
   // Avoid the vertical gap between paired doors.
   const [x,y]=L.local(f,p.kind==='柜体'?-Math.min(100,f.w/4):0,0);
   target={x,y,z:h?(h.top+h.bottom)/2:s.person.bottom+900};
  }else if(p.kind==='入户'||p.kind==='房门'){
   const d=plan.doors.find((_,i)=>(plan.doorRefs?.[i]||String(i))===p.id);
   if(d)target={x:d.h[0]+d.c[0]*d.len/2,y:d.h[1]+d.c[1]*d.len/2,z:s.person.bottom+1050};
  }
  return {...p,label,target,blocked:!!s.blocked(p)};
 });
}
function open(preset={}){
 if(!window.View3D||View3D.walking())return toast('请先退出普通漫游，再进入模拟入住。');
 if(FurnishWaterUI.hasDraft()||FurnishWiringUI.hasDraft()||FurnishMaterialUI.active())return toast('请先完成当前管线或材质编辑。');
 if(ui.planMode!=='furniture')return toast('请先切换到家具视图。');
 const plan=FurnishProject.effectivePlan(PLAN,state),source=snap(),owner=PLAN.id;
 const levels=Object.values(plan.floorFinish?.areas||{}).map(a=>a.finishedZ).filter(Number.isFinite);
 const person={...L.profiles.person,eye:1580,bottom:levels.length?Math.max(...levels):0,...preset};
 const q=id=>$('#stay-'+id);
 openDialog({title:'模拟入住',wide:true,body:`<div class="living-review">
  <p>临时体验当前方案。开关、门扇和家具动作只在本次体验中生效。结束后可查看遇到的通行与操作问题。</p>
  <div class="lr-fields">${mm('height','身高 mm',person.height,500,2400)}${mm('eye','站立视高 mm',person.eye,300,2400)}${mm('width','通行宽度 mm',person.width,200,1200)}${mm('reach','平面触及 mm',person.reach,200,1500)}${mm('bottom','地面标高 mm',person.bottom,-2000,2000)}</div>
  <div class="lr-fields"><label>生活场景<select id="stay-plan">${['自由体验','回家','做饭','洗衣','起夜','就寝'].map((name,i)=>option(i,name)).join('')}</select></label>
   <label>环境<select id="stay-mode">${modeList}</select></label>
   <button class="btn primary" id="stay-go">进入体验</button></div>
  <div class="lr-summary">WASD 或方向键移动，拖动画面环顾，准星对准设备按 E 操作。可切换站位和光照，Esc 结束。</div>
  <p class="muted">采用统一地面标高和圆形人体包络，坐卧视高为估算。水电关联只供核对，不代表设备实际可用。</p><p role="alert" class="project-error" id="stay-error"></p></div>`,
  actions:[{label:'取消'}],onOpen:()=>{
   q('plan').onchange=()=>q('mode').value=['day','evening','day','day','night','evening'][q('plan').selectedIndex];
   q('go').onclick=async()=>{
    for(const key of Object.keys(person)){
     if(!q(key).reportValidity())return;
     person[key]=q(key).valueAsNumber;
    }
    if(person.eye>person.height){q('error').textContent='视高不能超过身高。';return;}
    const mode=q('mode').value,task=q('plan').selectedIndex,was3D=is3D();
    if(source!==snap()||owner!==PLAN.id)return q('error').textContent='方案已改变，请重新打开。';
    closeDialog();
    let driver;
    try{
     if(!was3D)await setView('3d');
     await View3D.automationReady();
     if(owner!==PLAN.id||source!==snap())throw Error('方案已改变，请重新进入。');
     const s=O.create(plan,state,person);s.scene(mode);
     driver=View3D.beginOccupancy(s);
     const spots=positions(plan,s);
     const initial=['房间','入户','取物','入户','起夜','起夜'][task],goal=['','开关','做饭','洗衣','如厕','开关'][task];
     const start=spots.find(p=>!p.blocked&&p.kind===initial)||spots.find(p=>!p.blocked);
     if(!start)throw Error('未找到可用站位，请在全屋体检中核对地面标高和通行宽度。');
     experience({s,plan,driver,spots,start,goal,mode,was3D,owner,source,initial});
    }catch(e){
     driver?.stop();if(!was3D&&is3D())await setView('2d');
     toast(e.message);
    }
   };
  }});
}
function experience({s,plan,driver,spots,start,goal,mode,was3D,owner,source,initial}){
 const shell=document.createElement('dialog'),q=id=>shell.querySelector('#stay-'+id);
 const options=spots.map((p,i)=>option(i,(p.blocked?'待核 · ':'')+p.label)).join('');
 shell.id='stay';shell.innerHTML=`<div id="stay-camera" tabindex="0" aria-label="入住视角，拖动环顾"></div>
  <div class="stay-tools"><b>模拟入住</b><select id="stay-spot" aria-label="切换站位">${options}</select>
   <select id="stay-light" aria-label="时间与照明">${modeList}</select><button id="stay-finish">结束体验</button></div>
  <div class="stay-goal"><select id="stay-goal" aria-label="目的地"><option value="">选择目的地</option>${options}</select>
   <button id="stay-path">核对动线</button><span id="stay-distance"></span></div>
  <i class="stay-cross"></i>
  <div class="stay-bottom"><div id="stay-message" role="status"></div>
   <div id="stay-target"></div><div id="stay-actions"></div>
   <div class="stay-footer"><span>WASD 移动　拖动环顾　E 操作</span><button id="stay-up" hidden>起身</button>
    <button id="stay-note">记录问题</button><span id="stay-count"></span></div></div>`;
 s.enter(start);
 document.body.append(shell);
 const pressed=new Set(),abort=new AbortController(),signal=abort.signal;
 let current=start,frame,drag,done=false,prior='',last=0,aimTime=0,notified=0;
 function say(message){
  q('message').textContent=message;notified=performance.now();
  q('count').textContent=s.issues.length+' 项记录';
 }
 function fit(){
  const r=driver.bounds();
  Object.assign(shell.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
 }
 function teleport(p){
  try{
   s.enter(p);current=p;driver.position(p.target||{x:p.x,y:p.y+1000});prior='';
   q('up').hidden=true;q('camera').focus();
   say(p.label);
  }catch(e){q('spot').value=String(spots.indexOf(current));say(e.message);}
 }
 function target(){
  const hit=driver.aim(),f=s.item(hit?.id);
  const actions=hit?.index>=0||hit?.slide>=0?[{label:'开关门',door:true}]:s.actions(f,hit?.part);
  if(f&&O.sitting(f)){
   // A ray through an open seat may hit the backrest far beyond its front edge.
   const a=(f.rot||0)*Math.PI/180,c=Math.cos(a),t=Math.sin(a);
   const x=(s.seat||s.position).x-f.cx,y=(s.seat||s.position).y-f.cy;
   hit.distance=Math.round(Math.hypot(Math.max(0,Math.abs(x*c+y*t)-f.w/2),Math.max(0,Math.abs(y*c-x*t)-f.d/2)));
  }
  const can=hit&&hit.distance<=s.person.reach&&hit.z<=s.person.height+s.person.reach*.45;
  return {hit,f,actions,can};
 }
 function look(){
  const {hit,f,actions,can}=target();
  const name=f?.name||(hit?.index>=0?plan.doors[hit.index]?.name||'房门':hit?.slide>=0?'推拉门':'');
  const key=JSON.stringify([name,hit?.id,actions,can,Math.round((hit?.distance||0)/20)]);
  if(prior===key)return;
  prior=key;
  const connection=f?s.connection(f.id):'';
  q('target').textContent=name?`${name} · 水平 ${hit.distance} mm${!can?' · 超出触及范围':''}${connection?'　'+connection:''}`:'将准星对准门、开关或家具';
  q('actions').innerHTML=actions.map((a,i)=>`<button data-stay-action="${i}" ${can?'':'disabled'}>${esc(a.label)}</button>`).join('');
 }
 function act(i){
  try{
   const {hit,f,actions,can}=target(),action=actions[i];
   if(!action)return say('当前部件没有可用的操作');
   if(!can)return say(s.record('超出触及范围 · '+(f?.name||'门扇'),f?.id));
   if(action.door){
    if(s.seat)return say('请先起身再操作门扇。');
    driver.door(hit);say('已切换门扇');
   }else{
    if(s.seat&&!action.gesture)return say('请先起身。');
    say(s.act(f.id,action));driver.refresh();
    if(s.seat){
     const [x,y]=L.local(f,0,f.d/2+1400);
     driver.position({x,y,z:s.person.bottom+s.seat.eye});q('up').hidden=false;
    }
   }
   prior='';look();
  }catch(e){say(e.message);}
 }
 function travel(time){
  if(done)return;
  const dt=Math.min(.05,(time-last)/1000);last=time;
  if(time-aimTime>130){
   if(owner!==PLAN.id||!is3D()){finish();return;}
   aimTime=time;look();
   const goal=q('goal').value!==''&&spots[+q('goal').value];
   if(goal){
    const dx=goal.x-s.position.x,dy=goal.y-s.position.y,len=Math.hypot(dx,dy);
    const a=Math.atan2(dy,dx)-driver.heading();
    q('distance').textContent=len<200?'到达站位':('↑↗→↘↓↙←↖'[(Math.round(a*4/Math.PI)%8+8)%8]+' '+(len/1000).toFixed(1)+' m');
   }else q('distance').textContent='';
   if(time-notified>5200)q('message').textContent='';
  }
  const axis=(a,b)=>Number(pressed.has(a)||pressed.has(b));
  const forward=axis('KeyW','ArrowUp')-axis('KeyS','ArrowDown'),right=axis('KeyD','ArrowRight')-axis('KeyA','ArrowLeft');
  if((forward||right)&&!s.seat){
   const a=driver.heading(),step=dt*1300/Math.hypot(forward,right);
   const dx=(forward*Math.cos(a)-right*Math.sin(a))*step,dy=(forward*Math.sin(a)+right*Math.cos(a))*step;
   const p=s.position;
   if(driver.hitsLeaf(p.x+dx,p.y+dy))say(s.record('门扇挡住通行，请调整门扇或绕行。'));
   else{
    const moved=s.move(dx,dy);
    if(moved===true)driver.position();else if(moved)say(moved);
   }
  }
  frame=requestAnimationFrame(travel);
 }
 async function finish(){
  if(done)return;
  done=true;cancelAnimationFrame(frame);abort.abort();shell.close();shell.remove();
  driver.stop();
  if(!was3D&&is3D())await setView('2d');
  recap();
 }
 function recap(){
  if(owner!==PLAN.id||source!==snap())return toast('方案已变更，请重新体验。');
  const pending=s.space().pending.length+s.space().unmodeled.length;
  openDialog({title:'入住回顾',wide:true,actions:[{label:'关闭'}],body:`<div class="living-review">
   <div class="lr-summary">本次记录 ${s.issues.length} 项 · 全屋体检 ${s.review.rows.length} 项 · 水电点位待核 ${s.utilities.missing.length} 项</div>
   <p>体验动作已还原。高度未知或未完整建模 ${pending} 项，通行结果需结合现场复核。关闭后不保存本次记录。</p>
   <div class="actions"><button id="stay-review" class="btn">全屋体检</button><button id="stay-utilities" class="btn">水电规划与算量</button>
    <button id="stay-repeat" class="btn primary">再次体验</button></div>
   ${s.issues.map((r,i)=>`<div class="lr-row"><div>${esc(r.message)}<small>站位 X / Y　${r.at?.map(Math.round).join(' / ')} mm</small></div>
    <button class="btn" data-stay-find="${i}">定位</button></div>`).join('')}</div>`,onOpen:()=>{
    $('#stay-review').onclick=()=>FurnishLivingUI.open({findings:s.issues,profile:s.person,back:recap});$('#stay-utilities').onclick=()=>FurnishUtilityUI.open(false,undefined,recap);
    $('#stay-repeat').onclick=()=>open(s.person);
    for(const b of document.querySelectorAll('[data-stay-find]'))b.onclick=async()=>{
     const issue=s.issues[b.dataset.stayFind];closeDialog();
     if(is3D())await setView('2d');
     const [x,y]=issue.at;
     if(!getF(issue.id))zoomToBox([x-500,y-500,x+500,y+500],400);
     FurnishWorkspace.locateIssue(issue);
    };
   }});
 }
 shell.oncancel=e=>{e.preventDefault();finish();};
 q('finish').onclick=finish;
 q('spot').value=String(spots.indexOf(start));q('spot').onchange=()=>teleport(spots[+q('spot').value]);
 q('light').value=mode;q('light').onchange=()=>{s.scene(q('light').value);driver.refresh();say('已切换照明并重置按键试用状态。');};
 q('goal').selectedIndex=1+spots.findIndex(p=>p.kind===goal&&!p.blocked);
 q('path').onclick=()=>{
  const p=q('goal').value!==''&&spots[+q('goal').value];
  if(!p)return say('请选择目的地。');
  try{
   const r=s.path(p);
   if(r.path.length&&!r.bottleneck)say('已到达目的地。');
   else if(r.path.length)say('候选动线 '+(r.length/1000).toFixed(2)+' m · 瓶颈 '+Math.round(r.bottleneck.width)+' mm · 待核 '+(r.pending.length+r.unmodeled.length)+' 项');
   else say(s.record('未找到通往 '+p.label+' 的动线，请核对开门状态与站位。',p.id));
  }catch(e){say(e.message);}
 };
 q('actions').onclick=e=>{const b=e.target.closest('button');if(b)act(+b.dataset.stayAction);};
 q('note').onclick=()=>{
  const {f}=target();
  say(s.record('现场复核 · '+(f?.name||'当前站位')+' · '+[s.position.x,s.position.y].map(Math.round).join(', '),f?.id));
 };
 q('up').onclick=()=>{s.seat=null;driver.position();q('up').hidden=true;say('已回到原站位。');};
 shell.onkeydown=e=>{
  e.stopPropagation();
  if(e.code==='Escape'){e.preventDefault();finish();return;}
  if(e.target.matches('select')&&e.code.startsWith('Arrow'))return;
  if(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
   e.preventDefault();pressed.add(e.code);
  }
  if(e.code==='KeyE'&&!e.repeat){e.preventDefault();act(0);}
 };
 shell.onkeyup=e=>{e.stopPropagation();pressed.delete(e.code);};
 const surface=q('camera');
 surface.onpointerdown=e=>{drag=[e.clientX,e.clientY];surface.setPointerCapture(e.pointerId);surface.focus();};
 surface.onpointermove=e=>{
  if(!drag)return;
  driver.look(drag[0]-e.clientX,drag[1]-e.clientY);drag=[e.clientX,e.clientY];
 };
 surface.onlostpointercapture=()=>{drag=null;};
 window.addEventListener('blur',()=>pressed.clear(),{signal});
 window.addEventListener('resize',fit,{signal});
 const observer=new ResizeObserver(fit);observer.observe($('#stage'));
 signal.addEventListener('abort',()=>observer.disconnect());
 fit();shell.showModal();surface.focus();teleport(start);
 if(start.kind!==initial)say('场景起点不可用，已从 '+start.label+' 开始。');
 frame=requestAnimationFrame(travel);
}
window.FurnishOccupancyUI={open};
})();
