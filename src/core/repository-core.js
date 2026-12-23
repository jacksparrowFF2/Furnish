/* Portable workspace validation and stable serialization, shared by browser/Node. */
(function(root,factory){
 'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishRepositoryCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
 'use strict';
 const clone=v=>JSON.parse(JSON.stringify(v));
 const workspaceVersions=Object.freeze([2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128]);
 function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;}
 function portable(input){const w=clone(input);delete w._repository;delete w.updatedAt;return canonical(w);}
 const works=input=>[...Object.values(input.work||{}),...(input.designs||[]).map(d=>d.work)];
 const version=input=>(root.FurnishProject||require('./project-core.js')).formatVersion(works(input),input.custom);
 function text(input,{validated=false}={}){
  // Validation already owns JSON data. Sorting it directly avoids an extra
  // full serialization and parse of workspaces with large attachments.
  const {_repository,updatedAt,...workspace}=input;
  return JSON.stringify({format:'furnish-workspace',version:version(input),workspace:validated?canonical(workspace):portable(input)},null,2)+'\n';
 }
 // A read revision belongs to the recorded file, not to a newer program's
 // recalculated minimum format. Otherwise a code-only upgrade looks external.
 // This record comes directly from JSON.parse. Canonicalization already copies it.
 const storedText=record=>{
  const {_repository,updatedAt,...workspace}=record.workspace;
  return JSON.stringify({format:record.format,version:record.version,workspace:canonical(workspace)},null,2)+'\n';
 };
 function validate(input){const P=root.FurnishProject||require('./project-core.js');return P.withDraftCache?P.withDraftCache(()=>validateRaw(input)):validateRaw(input);}
 function validateRaw(input){
  const w=clone(input),P=root.FurnishProject||require('./project-core.js'),plans=root.FurnishPlans||require('../data/plans.js');
  if(w&&Number.isInteger(w.v)&&!workspaceVersions.includes(w.v))throw Object.assign(Error('当前保存核心不支持工作区 v'+w.v+'（最高支持 v'+Math.max(...workspaceVersions)+'）；请更新并重新启动本地保存服务，保留当前窗口和恢复缓存，不要清除数据'),{code:'WORKSPACE_VERSION_UNSUPPORTED',status:422,supportedWorkspaceVersions:[...workspaceVersions]});
  if(!w||!workspaceVersions.includes(w.v)||!w.work||typeof w.work!=='object'||Array.isArray(w.work)||typeof w.planId!=='string'||!Array.isArray(w.designs)||Object.keys(w.work).length>200||w.designs.length>20000)throw Error('工作区结构无效');
  const drafts=w.customPlans||[],ids=new Set();if(!Array.isArray(drafts)||drafts.length>200)throw Error('自定义户型列表无效');
  for(const d of drafts){if(!d||typeof d.id!=='string'||ids.has(d.id)||plans.some(p=>p.id===d.id&&!p.customDraft))throw Error('自定义户型编号无效或重复');ids.add(d.id);}
  for(const [id,work] of Object.entries(w.work)){
   if(!/^[a-zA-Z0-9_-]{1,200}$/.test(id))throw Error('工作区户型编号无效');
   const designs=w.designs.filter(d=>d.planId===id),payload={planId:id,current:work,designs,catalog:w.custom||[]};
   const checked=P.validateWorkspacePayload(payload,{owned:true});
   // Each preview validates its current work. Passing all named designs again
   // for every preview made startup validation quadratic in history length.
   const validate=work=>P.validatePlanWork(P.previewPlan({...checked,current:work,designs:[]},plans),work);
   validate(checked.current);for(const d of checked.designs)validate(d.work);
   if(work.architecture&&!ids.has(id))throw Error('自定义户型未登记');
   w.work[id]=checked.current;let i=0;w.designs=w.designs.map(d=>d.planId===id?checked.designs[i++]:d);
  }
  if(!Object.hasOwn(w.work,w.planId)||w.designs.some(d=>!d||!Object.hasOwn(w.work,d.planId))||drafts.some(d=>!w.work[d.id]?.architecture))throw Error('工作区引用了缺失的户型');
  if(w.activeDesigns!==undefined){
   if(!w.activeDesigns||typeof w.activeDesigns!=='object'||Array.isArray(w.activeDesigns)||Object.keys(w.activeDesigns).length>200)throw Error('当前方案索引无效');
   for(const [id,designId] of Object.entries(w.activeDesigns))if(typeof designId!=='string'||!w.designs.some(d=>d.planId===id&&d.id===designId&&d.editable===true))throw Error('当前方案引用无效');
  }
  if(w.customPlans)w.customPlans=drafts.map(d=>P.architecture({draft:d,phase:'survey'}).draft);const required=version(w);if(required>=16)w.v=Math.max(w.v,required);
  return w;
 }
 function parse(value){if(value?.format!=='furnish-workspace'||!(value.version===1||workspaceVersions.includes(value.version)))throw Error('不支持的工作区文件版本');return validate(value.workspace);}
 function decision(revision,cacheRevision,cacheFingerprint,cleanFingerprint=cacheRevision){
  if(!revision)return 'migrate';if(cacheFingerprint===revision)return 'file';
  if(cleanFingerprint&&cacheFingerprint===cleanFingerprint)return 'file';
  if(cacheRevision===revision)return 'resume';return 'conflict';
 }
 return {workspaceVersions,portable,text,storedText,validate,parse,decision,canonicalWork:canonical};
});
