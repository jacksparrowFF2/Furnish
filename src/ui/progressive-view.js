/* Select the render mode for the main 3D canvas. */
(function(root){'use strict';
const preferenceKey='furnish-observation-v1';
const modes=new Map([['raster-daylight','实时日光'],['smooth','流畅观察']]);
const defaultMode='raster-daylight';
let current=null,mode=defaultMode;
try{
 const saved=localStorage.getItem(preferenceKey);
 if(modes.has(saved))mode=saved;
}catch{}

function enter(){
 if(current)return;
 const host=document.querySelector('#view3d');
 if(!host)return;
 const bar=document.createElement('div');
 bar.id='progressive-controls';
 const select=document.createElement('select');
 select.id='progressive-mode';
 select.setAttribute('aria-label','三维观察画质');
 for(const [value,label] of modes)select.add(new Option(label,value));
 select.value=mode;
 const status=document.createElement('span');
 status.id='progressive-status';
 status.setAttribute('role','status');
 bar.append(select,status);
 host.append(bar);

 function refresh(){
  const light=document.querySelector('.scene-light');
  const bounds=bar.getBoundingClientRect();
  const lightBounds=light?.getClientRects().length?light.getBoundingClientRect():null;
  const overlaps=lightBounds&&bounds.left<lightBounds.right+8&&bounds.right>lightBounds.left-8;
  const top=overlaps?Math.max(12,lightBounds.bottom-host.getBoundingClientRect().top+8):12;
  if(bar.style.top!==top+'px')bar.style.top=top+'px';

  const state=mode===defaultMode?root.View3D?.indoorDaylightStatus()?.state:'off';
  let message='';
  if(state==='preparing')message='正在计算室内日光…';
  if(state==='unavailable'||state==='unsupported')message='使用流畅观察光照';
  if(status.textContent!==message)status.textContent=message;
  bar.dataset.state=mode;
 }

 select.addEventListener('change',()=>{
  if(!modes.has(select.value)){
   select.value=mode;
   return;
  }
  mode=select.value;
  try{localStorage.setItem(preferenceKey,mode);}catch{}
  root.View3D?.sync();
  refresh();
 });
 const timer=setInterval(refresh,160);
 current={bar,timer};
 refresh();
}

function exit(){
 if(!current)return;
 clearInterval(current.timer);
 current.bar.remove();
 current=null;
}
root.FurnishProgressiveView={enter,exit,mode:()=>mode};
})(globalThis);
