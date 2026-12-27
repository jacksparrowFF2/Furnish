/* Pending delivery checks route to the corresponding drawing, product or pricing editor. */
(function(){
 const P=FurnishProject,C=FurnishPresentation;
 const captions={structure:'核对原始结构',room:'设置房间用途',product:'补充资料',space:'定位问题',manual:'编辑／确认'};
 function collect(plan,work){
  const automatic=P.readiness(plan,work).items,issues=work.presentation?.issues||[];
  const key=issues.some(i=>i.status==='confirmed')?C.sourceKey(plan,work):null;
  const manual=issues.filter(i=>i.status!=='confirmed'||i.reviewKey!==key).map(i=>({
   kind:'manual',action:'manual',id:i.id,name:i.text,message:i.assignee||'责任方待定'
  }));
  return [...automatic,...manual];
 }
 function rows(items){
  return items.map((item,index)=>{
   const label=item.survey?.kind==='beam'?'定位梁高':item.survey?.kind==='opening'?'定位门窗':item.kind==='price'?'确认单价':captions[item.action];
   const title=item.survey?FurnishDesignUI.surveyLabel(PLAN,state,item.survey):item.name;
   return `<article><div><b>${esc(title)}</b><p>${esc(item.message)}</p></div><button class="btn" data-readiness-action="${index}" data-kind="${item.kind}" data-object-id="${esc(item.id??'')}">${label}</button></article>`;
  }).join('');
 }
 function follow(item,done,{returnLabel='返回核对',workspace='delivery-report'}={}){
  const origin={store,work:state,plan:PLAN.id,caseId:FurnishDesign.activeDesign(store,PLAN.id)?.id};
  const back=()=>{if(store===origin.store&&state===origin.work&&PLAN.id===origin.plan&&FurnishDesign.activeDesign(store,PLAN.id)?.id===origin.caseId)done();};
  if(item.survey)return FurnishDesignUI.reviewSurveyItem(item.survey,back);
  if(item.action==='space'&&item.issue.pending&&item.issue.beamId){
   return FurnishDesignUI.reviewSurveyItem({kind:'beam',id:item.issue.beamId},back);
  }
  if(item.action==='manual'){FurnishPresentationUI.editIssue(item.id,back);return;}
  if(item.action==='structure'){
   closeDialog();FurnishDesignUI.showStage('changes');
   return;
  }
  const restore={returnLabel};
  if(item.action==='product'){
   return FurnishDesignUI.reviewDesignItem(onClose=>{
    focusItem(item.id);
    FurnishWorkspace.open('products',{productId:item.id,onClose,workspaceAction:workspace});
   },back,{...restore,inDialog:true});
  }
  return FurnishDesignUI.reviewDesignItem(()=>FurnishWorkspace.locateIssue(item.issue),back,restore);
 }
 function open({scope,onClose,resume,workspace='delivery-report'}){
  const plan=P.effectivePlan(PLAN,state);
  const items=P.readiness(plan,state,{spaceIssues:[]}).items.filter(item=>P.deliveryReviewScope(item)===scope);
  const title=scope==='pricing'?'预算与报价核对':'家具与产品资料核对';
  let returning=true;
  openDialog({workspace,title,wide:true,
   body:`<p role="status">${items.length} 项待补充</p><div id="delivery-review-rows" class="delivery-review-rows">${rows(items)||'<p>这一项已核对完成。</p>'}</div>`,
   actions:[{label:onClose?'返回方案成果':'返回校核'}],onClose:()=>{if(returning)onClose?.();},
   onOpen:()=>$('#delivery-review-rows').onclick=e=>{
    const button=e.target.closest('[data-readiness-action]');
    if(!button)return;
    returning=false;
    const index=Number(button.dataset.readinessAction),scroll=$('#dlgBody').scrollTop;
    follow(items[index],()=>open({scope,onClose,workspace,resume:{index,id:items[index].id,scroll}}),{workspace,returnLabel:onClose?'返回成果核对':'返回校核'});
   }});
  if(resume){
   const buttons=[...$('#delivery-review-rows').querySelectorAll('[data-readiness-action]')];
   $('#dlgBody').scrollTop=resume.scroll;
   (buttons.find(b=>b.dataset.objectId===resume.id)||buttons[Math.min(resume.index,buttons.length-1)]||$('#dlgActions button')).focus({preventScroll:true});
  }
 }
 window.FurnishReadiness={collect,rows,follow,open};
})();
