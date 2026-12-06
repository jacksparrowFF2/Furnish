/* Delivery review uses the same object editors and navigation as the earlier stages. */
(function(){
 const P=FurnishProject,C=FurnishPresentation;
 const labels={structure:'原始结构',room:'房间用途',spec:'家具规格',price:'确认价格',space:'空间核对',manual:'人工待确认'};
 const captions={structure:'核对原始结构',room:'设置房间用途',product:'补充家具资料',space:'定位问题',manual:'编辑／确认'};
 function open({onClose,resume}={}){
  const source={store,work:state,plan:PLAN.id,caseId:FurnishDesign.activeDesign(store,PLAN.id)?.id};
  const isCurrent=()=>store===source.store&&state===source.work&&PLAN.id===source.plan&&FurnishDesign.activeDesign(store,PLAN.id)?.id===source.caseId;
  const effective=P.effectivePlan(PLAN,state),result=P.readiness(effective,state);
  const document=state.presentation,issueKey=document?.issues.some(i=>i.status==='confirmed')?C.sourceKey(effective,state):null;
  const manual=(document?.issues||[]).filter(i=>i.status!=='confirmed'||i.reviewKey!==issueKey);
  const items=[...manual.map(i=>({kind:'manual',action:'manual',id:i.id,name:i.text,message:i.assignee||'责任方待定'})),...result.items];
  const counts={...result.counts,manual:manual.length};
  let returnToPreview=true;
  function follow(item,index){
   if(!isCurrent()){returnToPreview=false;closeDialog();return;}
   returnToPreview=false;
   const back=()=>{if(isCurrent()&&$('#dlg').hidden)open({onClose,resume:{index,kind:item.kind,id:item.id,scroll}});};
   const scroll=$('#dlgBody').scrollTop;
   if(item.survey){FurnishDesignUI.reviewSurveyItem(item.survey,back);return;}
   if(item.action==='space'&&item.issue.pending&&item.issue.beamId){
    FurnishDesignUI.reviewSurveyItem({kind:'beam',id:item.issue.beamId},back);
    return;
   }
   if(item.action==='manual'){FurnishPresentationUI.editIssue(item.id,()=>{if(isCurrent())open({onClose});});return;}
   if(item.action==='structure'){
    closeDialog();if(!FurnishEditor.open(false,{onClose:back}))back();
    return;
   }
   const restore={returnLabel:'返回交付前核对'};
   if(item.action==='product'){
    FurnishDesignUI.reviewDesignItem(onClose=>{
     focusItem(item.id);
     FurnishWorkspace.open('products',{productId:item.id,onClose});
    },back,{...restore,inDialog:true});
   }else FurnishDesignUI.reviewDesignItem(()=>FurnishWorkspace.locateIssue(item.issue),back,restore);
  }
  openDialog({title:'交付前核对',wide:true,
   body:`<p>待核对 ${result.pending+manual.length} 项 · 已核对并忽略 ${result.reviewed} 项</p><div class="project-nav">${Object.entries(counts).filter(([,n])=>n).map(([k,n])=>`<span class="tag">${labels[k]} ${n}</span>`).join('')}</div>
    <div id="delivery-review-rows" class="delivery-review-rows">${items.map((v,i)=>{
     const label= v.survey?.kind==='beam'?'定位梁高':v.survey?.kind==='opening'?'定位门窗':captions[v.action];
     return `<article><b>${esc(v.name||labels[v.kind])}</b><p>${esc(v.message)} · ${v.ignored?'已核对并忽略':'待核对'}</p><button class="btn" data-readiness-action="${i}" data-kind="${v.kind}" data-object-id="${esc(v.id??'')}">${label}</button></article>`;
    }).join('')||'<p>当前没有待核对事项。</p>'}</div>`,
   actions:[{label:onClose?'返回图册':'关闭'},{label:'打开空间检查',fn:()=>{FurnishWorkspace.open('space',{onClose:()=>{if(isCurrent())open({onClose});}});return false;}},{label:'继续导出成果',cls:'primary',fn:()=>{FurnishDesignUI.delivery();return false;}}],
   onClose:()=>{if(returnToPreview&&isCurrent())onClose?.();},
   onOpen:()=>$('#delivery-review-rows').onclick=e=>{
    const button=e.target.closest('[data-readiness-action]');
    if(button)follow(items[+button.dataset.readinessAction],+button.dataset.readinessAction);
   }});
  if(resume){
   const buttons=[...$('#delivery-review-rows').querySelectorAll('[data-readiness-action]')];
   $('#dlgBody').scrollTop=resume.scroll;
   (buttons.find(b=>b.dataset.kind===resume.kind&&b.dataset.objectId===String(resume.id??''))||buttons[Math.min(resume.index,buttons.length-1)]||$('#dlgActions button')).focus({preventScroll:true});
  }
 }
 window.FurnishReadiness={open};
 document.addEventListener('click',e=>{if(e.target.closest('[data-readiness-open]'))open();});
})();
