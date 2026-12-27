// A preview belongs to the focused field. It is never part of the workspace.
const FurnishField=(()=>{
 let current;
 function clear(){
  document.querySelector('#quantity-preview')?.remove();
  document.querySelector('#scene-quantity-preview')?.remove();
 }
 function preview(items){
  clear();
  const overlay=document.createElementNS('http://www.w3.org/2000/svg','g');
  overlay.setAttribute('transform',`rotate(${drawingRotation()})`);
  overlay.id='quantity-preview';overlay.dataset.editOverlay='true';
  overlay.setAttribute('pointer-events','none');
  overlay.innerHTML=items.map(f=>`<g transform="${furnT(f)}"><rect x="${-f.w/2}" y="${-f.d/2}" width="${f.w}" height="${f.d}" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke" fill="var(--accent)" fill-opacity=".18"/></g>`).join('');
  $('#gSel').after(overlay);
  if(!is3D())return;
  const host=$('#view3d'),rect=host.getBoundingClientRect();
  const projection=document.createElementNS('http://www.w3.org/2000/svg','svg');
  projection.id='scene-quantity-preview';
  for(const f of items){
   const rot=f.rot*Math.PI/180,z=FurnishProducts.bottomHeight(f);
   const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy])=>{
    const x=sx*f.w/2,y=sy*f.d/2;
    return View3D.furnitureScreenPoint({...f,cx:f.cx+x*Math.cos(rot)-y*Math.sin(rot),cy:f.cy+x*Math.sin(rot)+y*Math.cos(rot)},z);
   });
   if(points.every(Boolean)){
    const polygon=document.createElementNS(projection.namespaceURI,'polygon');
    polygon.setAttribute('points',points.map(p=>[p.x-rect.left,p.y-rect.top].join(',')).join(' '));projection.append(polygon);
   }
  }
  host.append(projection);
 }
 function bind(input,{base,unit='mm',kind='length',expression=false,candidate,commit,show=preview,format=String,restore,onInvalid,scope="#panel",parse=FurnishQuantity.parse,staged=false}){
  if(!input||input.disabled)return;
  const label=input.closest('label');
  let original=input.value;
  if(current?.input===input){
   current.stop(false);
   input.value=original;
  }
  input.removeAttribute('aria-invalid');
  const options={base,unit,min:input.min===''?-Infinity:Number(input.min),max:input.max===''?Infinity:Number(input.max)};
  input.type='text';input.autocomplete='off';input.spellcheck=false;
  input.classList.add('quantity');label?.classList.add('quantity-label');
  // Persistent fields (e.g. overall dimensions) are rebound after undo or resize.
  label?.querySelector(':scope > [data-quantity-status]')?.remove();
  const status=document.createElement('small');status.dataset.quantityStatus='';status.setAttribute('role','status');status.hidden=true;input.after(status);
  let timer,gesture,active=false,composing=false;
  const message=(text='',invalid=false)=>{
   status.textContent=text;status.hidden=!text;input.setAttribute('aria-invalid',String(invalid));
  };
  const read=()=>expression&&base===undefined&&/^[+*/-]=/.test(input.value.trim())?input.value:parse(input.value,options);
  function update(){
   if(!active||composing||!input.isConnected)return;
   try{const value=read(),items=candidate(value,input.value);show(items);message('→ '+format(value)+' '+unit);}
   catch(e){message(e.message,true);}
  }
  function stop(save){
   if(!active)return;
   clearTimeout(timer);active=false;gesture=null;current=null;clear();message();
   if(input.isConnected)restore?.();
   // Multi-field operations keep their inputs until the explicit Apply action.
   if(staged){
    if(!save){input.value=original;input.dispatchEvent(new Event('input',{bubbles:true}));}
    return;
   }
   const raw=input.value;input.value=original;
   if(!save||raw===original||!input.isConnected)return;
   try{
    const value=expression&&base===undefined?raw:parse(raw,options);
    if(value!==base||base==null||expression)commit(candidate(value,raw),value);
   }catch(e){if(onInvalid)onInvalid(e.message);else toast(e.message);}
  }
  input.onchange=null;
  input.onfocus=()=>{if(staged)original=input.value;active=true;current={input,stop};input.select();};
  if(document.activeElement===input)input.onfocus();
  input.onblur=()=>stop(!composing&&!gesture);
  input.onmousedown=e=>{if(document.activeElement!==input){e.preventDefault();input.focus();}};
  input.ondblclick=()=>input.select();
  input.oncompositionstart=()=>composing=true;
  input.oncompositionend=()=>{composing=false;input.oninput();};
  input.oninput=()=>{clearTimeout(timer);if(!composing)timer=setTimeout(update,200);};
  function adjust(number){
   input.value=String(Number(number.toFixed(8)));
   if(staged){
    input.dispatchEvent(new Event('input',{bubbles:true}));
    clearTimeout(timer);
   }
   update();
  }
  input.onkeydown=e=>{
   if(composing||e.isComposing)return;
   if(['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();
    try{
     const value=read()??base;
     if(Number.isFinite(value))adjust(value+(e.key==='ArrowUp'?1:-1)*FurnishQuantity.step(kind,e));
    }catch{update();}
   }
   if(e.key==='Enter'||e.key==='Tab'){
    const fields=[...document.querySelectorAll(scope+' .quantity:enabled')].filter(el=>el.getClientRects().length);
    const next=fields[fields.indexOf(input)+(e.shiftKey?-1:1)];
    if(e.key==='Tab'&&(!fields.includes(input)||!next)){
     if(!staged&&input.value!==original){update();if(input.getAttribute('aria-invalid')==='true'){e.preventDefault();e.stopPropagation();}}
     return;
    }
    e.preventDefault();e.stopPropagation();
    if(!staged&&input.value!==original){update();if(input.getAttribute('aria-invalid')==='true')return;}
    input.blur();
    if(e.key==='Tab'&&next.id)document.getElementById(next.id)?.focus();
   }
  };
  if(!label||!Number.isFinite(base))return;
  label.onpointerdown=e=>{
   if(e.target!==label||e.button!==0)return;
   e.preventDefault();input.focus();let start=base;
   if(staged&&input.value)try{const v=read();if(Number.isFinite(v))start=v;}catch{}
   gesture={x:e.clientX,id:e.pointerId,start};label.setPointerCapture(e.pointerId);
  };
  label.onpointermove=e=>{
   if(gesture?.id!==e.pointerId)return;
   adjust(gesture.start+Math.round((e.clientX-gesture.x)/2)*FurnishQuantity.step(kind,e));
  };
  label.onpointerup=e=>{if(gesture?.id===e.pointerId){gesture=null;input.blur();}};
  label.onlostpointercapture=label.onpointercancel=()=>{if(gesture){stop(false);input.blur();}};
 }
 window.addEventListener('keydown',e=>{
  if(!current||e.key!=='Escape'||e.isComposing)return;
  e.preventDefault();e.stopImmediatePropagation();const {input,stop}=current;stop(false);input.blur();
 },true);
 function furniture(f,id,base,change,angle=false){
  bind(document.querySelector('#'+id),{base,kind:angle?'rotation':'length',unit:angle?'°':'mm',
   candidate:value=>{
    if(getF(f.id)!==f||furnitureLocked(f))throw Error('对象已更改或锁定');
    return [change(structuredClone(f),value)];
   },
   commit:([next])=>mutate(()=>{state.furniture[state.furniture.indexOf(f)]=next;})
  });
 }
 return {bind,furniture,reset:()=>{if(current?.input.closest('#panel'))current.stop(false);}};
})();
