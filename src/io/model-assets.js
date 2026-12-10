/* Project assets share one catalog across HTTP, direct opening, and Node.
 * HTTP loads only the JSON payload on first use. Direct opening uses local
 * classic scripts because the browser blocks file-to-file XMLHttpRequest. */
(function(root){
 'use strict';

 function parse(source,name){
  const start=/\bconst (asset|a|prices)=(?=\{)/.exec(source);
  const end=source.lastIndexOf('if(typeof module');
  if(!start||end<start.index||!source.slice(end).includes('.'+name+'='+start[1]+';')){
   throw Error('模型资产格式无效：'+name);
  }
  const asset=JSON.parse(source.slice(start.index+start[0].length,end).replace(/;\s*$/,'').trim());
  if(name!=='FurnishArchivedProductPrices'&&asset.format!==1)throw Error('模型资产版本不受支持：'+name);
  return asset;
 }

 function create(window){
  const offline=window.location.protocol==='file:',loaded=new Map();
  let registry=new Map(),planId,manifest,active=[],pending=Promise.resolve(),discovery;

  function script(path){
   return new Promise((resolve,reject)=>{
    const tag=window.document.createElement('script');
    tag.src=path;
    tag.onload=()=>{tag.remove();resolve();};
    tag.onerror=()=>{tag.remove();reject(Error('无法读取模型资产：'+path));};
    window.document.head.append(tag);
   });
  }
  function readRegistry(rows){
   const result=new Map();
   for(const {planId,assets,references=[],referencesOffline={},lighting,lightingOffline} of rows){
    if(typeof planId!=='string'||result.has(planId)||!Array.isArray(assets)||assets.some(({name,path})=>
     !/^Furnish\w+$/.test(name)||!/^projects\/[a-z0-9_-]+\/assets\/runtime\/(?:[a-z0-9-]+-blender-asset|archived-product-prices)\.js$/i.test(path)))throw Error('项目模型清单无效');
    if(!Array.isArray(references)||references.some(path=>!/^projects\/[a-z0-9_-]+\/assets\/models\/[a-z0-9-]+\/references\/[a-z0-9-]+\.(?:jpg|png)$/i.test(path)))throw Error('项目参考图清单无效');
    result.set(planId,{assets,references,referencesOffline,lighting,lightingOffline});
   }
   return result;
  }
  function discover(selected){
   if(window.document?.documentElement?.hasAttribute('data-furnish-static'))return pending;
   if(!discovery){
    discovery=(async()=>{
     if(offline){try{await script('projects/offline-models.js');}catch{return;}}
     const rows=offline?window.FurnishOfflineModelProjects:
      await window.fetch('/api/furnish/project-models',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
     registry=readRegistry(rows||[]);
     await activate(planId??selected);
    })();
   }
   return discovery;
  }
  function value({name,path}){
   if(loaded.has(path))return loaded.get(path);
   const request=new window.XMLHttpRequest();
   request.open('GET',path,false);
   request.send();
   if(request.status!==200)throw Error('无法读取模型资产：'+path);
   const model=parse(request.responseText,name);
   loaded.set(path,model);
   return model;
  }
  function expose(entries){
   active.forEach(({name})=>delete window[name]);
   active=entries;
   for(const row of entries)Object.defineProperty(window,row.name,{configurable:true,get:()=>offline?loaded.get(row.path):value(row)});
  }
  function activate(next){
   const project=registry.get(next),entries=project?.assets??[];
   if(next===planId&&manifest===project)return pending;
   planId=next;manifest=project;
   if(!offline){expose(entries||[]);return pending;}
   pending=pending.then(async()=>{
    if(planId!==next)return;
    expose([]);
    if(project?.lightingOffline?.startsWith('file:')&&!project.lighting){
     try{await script(project.lightingOffline);project.lighting=window.FurnishOfflineLighting;}
     catch(error){console.warn(error.message);}
     finally{delete window.FurnishOfflineLighting;}
    }
    await Promise.all((entries||[]).filter(row=>!loaded.has(row.path)).map(async({name,path,url})=>{
     try{await script(url?.startsWith('file:')?url:path);loaded.set(path,window[name]);}
     catch(error){console.warn(error.message);}
     finally{delete window[name];}
    }));
    if(planId===next)expose(entries||[]);
   });
   return pending;
  }
  function reference(name){
   const file=manifest?.references.find(file=>file.split('/').slice(2).join('/')===name);
   return offline&&manifest?.referencesOffline[file]?.startsWith('file:')?manifest.referencesOffline[file]:file;
  }
  return {discover,activate,reference,lightingFor:id=>registry.get(id??planId)?.lighting,hasProject:()=>!!manifest,ready:()=>pending};
 }

 if(typeof module==='object'&&module.exports)module.exports={
  parse,create,local:file=>require('../../scripts/project-models.cjs').readLocal(require('node:path').resolve(__dirname,'../..'),file)
 };
 else root.FurnishModelAssets=create(root);
})(globalThis);
