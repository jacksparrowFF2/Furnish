/* Local primary archive, immutable history, and explicit directory migration. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os'),zlib=require('node:zlib'),{constants:bufferLimits}=require('node:buffer');
const C=require('../src/core/repository-core.js');
const P=require('../src/core/project-core.js');
const models=require('./project-models.cjs');
const digest=text=>crypto.createHash('sha256').update(text).digest('hex');
const conflict=message=>Object.assign(Error(message),{status:409});
const busy=()=>Object.assign(Error('另一个服务正在保存，请稍后重试'),{status:423});
const backupPattern=/^\d{13}-[a-f0-9-]{36}\.furnish\.json$/;
const caseVersionPattern=/^\d{13}-[a-f0-9]{64}\.json\.gz$/;
const lockHost=digest(os.hostname()).slice(0,24);
const contenderPattern=/^\.workspace-owner-([a-f0-9]{24})-([1-9]\d{0,9})-([a-f0-9-]{36})$/;
function ownerExited(name){
 const owner=contenderPattern.exec(name);
 if(!owner||owner[1]!==lockHost||Number(owner[2])>0x7fffffff)return false;
 try{process.kill(Number(owner[2]),0);return false;}
 catch(e){return e.code==='ESRCH';}
}
function unlinkIfPresent(file){try{fs.unlinkSync(file);}catch(e){if(e.code!=='ENOENT')throw e;}}
function lockWorkspace(base,fn){
 let lock=path.join(base,'.workspace.lock');
 const name='.workspace-owner-'+lockHost+'-'+process.pid+'-'+crypto.randomUUID();
 let claim=path.join(base,name);
 // Publish before inspecting other owners. Each contender can remove only its
 // own claim or those of exited processes, so only one writer can enter.
 const fd=fs.openSync(claim,'wx',0o600);
 try{
  fs.writeFileSync(fd,name);
  for(const entry of fs.readdirSync(base)){
   if(entry===name||!contenderPattern.test(entry))continue;
   if(ownerExited(entry))unlinkIfPresent(path.join(base,entry));
   else if(fs.existsSync(path.join(base,entry)))throw busy();
  }
  const old=fs.lstatSync(lock,{throwIfNoEntry:false});
  if(old){
   if(!old.isFile()||old.size>128||!ownerExited(fs.readFileSync(lock,'utf8'))){
    if(old.isFile()&&old.size===0)throw conflict('发现旧版保存锁。确认所有相关服务已停止写入后再移走该锁');
    throw busy();
   }
   // Legacy writers cannot acquire the lock until it is removed. If one wins
   // the next acquisition, linkSync fails and we leave its lock in place.
   fs.unlinkSync(lock);
  }
  let legacyFd;
  try{fs.linkSync(claim,lock);}
  catch(e){
   if(e.code==='EEXIST')throw busy();
   // Filesystems without hard links still support the original exclusive lock.
   if(!['ENOSYS','ENOTSUP','EOPNOTSUPP','EPERM'].includes(e.code))throw e;
   try{legacyFd=fs.openSync(lock,'wx');}
   catch(error){if(error.code==='EEXIST')throw busy();throw error;}
  }
  try{return fn(directory=>{lock=path.join(directory,'.workspace.lock');claim=path.join(directory,name);});}finally{
   if(legacyFd!==undefined)fs.closeSync(legacyFd);
   fs.unlinkSync(lock);
  }
 }finally{fs.closeSync(fd);fs.unlinkSync(claim);}
}
function noLink(file){if(fs.existsSync(file)&&fs.lstatSync(file).isSymbolicLink())throw Error('存档路径不能是链接：'+file);}
function atomic(file,data,{mode=0o666}={}){
 noLink(file);const temp=path.join(path.dirname(file),'.workspace-'+crypto.randomUUID()+'.tmp');
 try{const fd=fs.openSync(temp,'wx',mode);try{fs.writeFileSync(fd,data);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}noLink(file);fs.renameSync(temp,file);}
 finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
}
function create(root,{now=Date.now}={}){
 root=fs.realpathSync(root);
 const config=path.join(root,'.local','storage.json'),legacy=path.join(root,'projects'),legacyRecovery=path.join(root,'.local','furnish-recovery');
 function configured(){noLink(config);if(!fs.existsSync(config))return legacy;const value=JSON.parse(fs.readFileSync(config,'utf8'));if(value.version!==1||typeof value.directory!=='string'||!path.isAbsolute(value.directory))throw Error('本机保存位置配置无效');return path.resolve(value.directory);}
 let dir=configured(),validatedFile=null,syncedCaseRevision=null;
 function check(){if(configured()!==dir)throw conflict('保存位置已被其他服务更改，请重启服务后刷新');}
 function folder(base,child='',{mode=0o777}={}){
  fs.mkdirSync(base,{recursive:true,mode});noLink(base);const target=path.join(base,child);fs.mkdirSync(target,{recursive:true,mode});noLink(target);
  const real=fs.realpathSync(target),realBase=fs.realpathSync(base);if(real!==realBase&&!real.startsWith(realBase+path.sep))throw Error('存档路径越界');return target;
 }
 const primary=models.workspaceFile;
 const renameJournal=path.join(path.dirname(config),'project-rename.json');
 const offlineIndex=path.join(legacy,'offline-models.js');
 function refreshOfflineIndex(settings){
  if(models.regular(root,offlineIndex))models.offline(root,{config:settings,write:atomic});
 }
 function recoverProjectRename(){
  noLink(renameJournal);
  if(!fs.existsSync(renameJournal))return;
  const move=JSON.parse(fs.readFileSync(renameJournal,'utf8'));
  const {previous,next,planId,oldFile,newFile,manifest,mode}=move;
  if([previous,next,planId,oldFile,newFile,manifest].some(value=>typeof value!=='string')||
   !path.isAbsolute(previous)||path.dirname(previous)!==path.dirname(next)||
   !models.diskName(path.basename(next))||!models.diskName(oldFile)||!models.diskName(newFile)||
   !oldFile.endsWith('.furnish.json')||newFile!==path.basename(next)+'.furnish.json'||
   JSON.parse(manifest).planId!==planId||!Number.isInteger(mode))throw conflict('项目改名恢复记录无效');
  const current=configured();
  if(current!==previous&&current!==next)throw conflict('保存位置已变化，无法自动恢复中断的项目改名');
  const found=fs.lstatSync(previous,{throwIfNoEntry:false})?previous:next;
  if(!fs.lstatSync(found,{throwIfNoEntry:false})?.isDirectory())throw conflict('未找到待恢复的项目目录');
  lockWorkspace(found,relocateLock=>{
   if(!fs.existsSync(renameJournal))return;
   const project=models.describe(found);
   if(project.planId!==planId)throw conflict('待恢复的项目身份已变化');
   const settings=models.settings(root);
   if(settings.directory===next&&settings.projects?.[planId]===next&&
    project.data.workspaceFile===newFile&&models.regular(found,project.workspace)){
    unlinkIfPresent(renameJournal);
    return;
   }
   if(configured()!==previous)throw conflict('保存位置已变化，无法自动恢复中断的项目改名');
   const original=path.join(found,oldFile),renamed=path.join(found,newFile);
   if(!models.regular(found,original)){
    if(!models.regular(found,renamed)||fs.lstatSync(original,{throwIfNoEntry:false}))throw conflict('未找到可恢复的正式工作区');
    fs.renameSync(renamed,original);
   }
   atomic(project.file,manifest,{mode});
   if(found!==previous){
    if(fs.lstatSync(previous,{throwIfNoEntry:false}))throw conflict('原项目目录已被占用');
    fs.renameSync(found,previous);relocateLock(previous);
   }
   refreshOfflineIndex(settings);
   unlinkIfPresent(renameJournal);
  });
 }
 recoverProjectRename();
 dir=configured();
 function readAt(base){
  const registered=Object.values(models.settings(root).projects??{}).includes(base);
  if(registered&&(!models.regular(base,path.join(base,'project.json'))||!models.regular(base,primary(base))))throw conflict('已登记的项目目录或正式文件当前不可用，请检查原位置');
  folder(base);const file=primary(base);noLink(file);if(!fs.existsSync(file))return {revision:null,workspace:null};
  const raw=fs.readFileSync(file);
  // Cache only exact, already validated bytes. External changes (even with the
  // same mtime/size) must still pass the full production recovery validation.
  if(validatedFile?.file!==file||!validatedFile.raw.equals(raw)){
   const value=JSON.parse(raw.toString('utf8')),workspace=C.parse(value);
   validatedFile={file,raw,revision:digest(C.storedText(value)),workspace,storedVersion:value.workspace.v};
  }
  return validatedFile;
 }
 function locked(base,fn){
  return lockWorkspace(folder(base),fn);
 }
 function backup(base,raw){
  // Preserve the exact acknowledged bytes, not a reconstructed/migrated copy.
  // Callers supply the immutable raw bytes returned by readAt(), already fully
  // validated. Do not repeat all model validation just to copy those bytes.
  const target=folder(base,'backups'),id=String(now()).padStart(13,'0')+'-'+crypto.randomUUID()+'.furnish.json';
  atomic(path.join(target,id),raw);return id;
 }
 function backupFiles(base){
  const target=path.join(base,'backups'),entries=new Map();
  if(!fs.existsSync(target))return [];
  folder(base,'backups');
  for(const name of fs.readdirSync(target)){
   const compressed=name.endsWith('.gz'),id=compressed?name.slice(0,-3):name;
   if(!backupPattern.test(id))continue;
   if(!entries.has(id))entries.set(id,{id});
   entries.get(id)[compressed?'gzip':'plain']=path.join(target,name);
  }
  return [...entries.values()].sort((a,b)=>a.id<b.id?1:-1);
 }
 function backupBytes({plain,gzip}){
  const file=plain??gzip;noLink(file);
  const data=fs.readFileSync(file);
  return plain?data:zlib.gunzipSync(data,{maxOutputLength:bufferLimits.MAX_STRING_LENGTH});
 }
 function prune(base){
  const entries=backupFiles(base),daily=new Set(),protectedIds=legacyCaseBackups(base);
  for(const [index,{id,plain,gzip}] of entries.entries()){
   if(protectedIds.has(id))continue;
   const time=Number(id.slice(0,13)),day=new Date(time).toISOString().slice(0,10);
   const retainedDay=time>=now()-30*86400000&&!daily.has(day);
   if(retainedDay)daily.add(day);
   if(index<50||retainedDay)continue;
   for(const file of [plain,gzip])if(file){noLink(file);fs.unlinkSync(file);}
  }
 }
 function legacyCaseBackups(base){
  const archive=path.join(base,'case-history'),file=path.join(archive,'legacy-backups.json');
  noLink(archive);noLink(file);
  return new Set(fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[]);
 }
 function preserveLegacyCaseBackups(base,ids){
  if(ids.size)atomic(path.join(folder(base,'case-history'),'legacy-backups.json'),JSON.stringify([...ids].sort())+'\n');
 }
 function casePart(value){
  if(typeof value!=='string'||!value||value.length>200)throw Error('方案标识无效');
  return /^[\w-]+$/.test(value)?'id-'+value:'hash-'+digest(value);
 }
 function caseFolders(base,parts,{create=false}={}){
  let target=base;
  for(const name of parts){
   target=create?folder(target,name,{mode:0o700}):path.join(target,name);
   noLink(target);
  }
  return target;
 }
 function projectFolders(){
  return new Map(models.locations(root).map(({planId,directory})=>[planId,directory]));
 }
 function legacyCasePath(base,planId,caseId,options){
  return caseFolders(base,['case-history',casePart(planId),casePart(caseId)],options);
 }
 function caseFolderBasename(label){
  const clean=label.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g,' ').replace(/\s+/g,' ').replace(/^[. ]+|[. ]+$/g,'');
  const name=Array.from(clean).slice(0,45).join('').replace(/[. ]+$/g,'')||'未命名方案';
  return /^(?:id-|hash-)|^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name)?'方案 · '+name:name;
 }
 function projectCaseFolder(project,caseId,{create=false,label,align=false}={}){
  const cases=caseFolders(project,['cases'],{create}),legacy=path.join(cases,casePart(caseId));
  const entries=fs.existsSync(cases)?fs.readdirSync(cases,{withFileTypes:true}):[];
  const matches=[];
  for(const entry of entries){
   if(!entry.isDirectory())continue;
   const directory=path.join(cases,entry.name),file=path.join(directory,'.case.json');
   noLink(file);
   if(!fs.existsSync(file))continue;
   const identity=JSON.parse(fs.readFileSync(file,'utf8'));
   if(identity?.format===1&&identity.caseId===caseId)matches.push({directory,name:identity.name});
  }
  if(matches.length>1)throw conflict('有多个目录登记了同一个 case，已保留原件');
  const bound=matches[0];
  if(bound&&bound.directory!==legacy&&(!create||!label||!align||bound.name===label))return bound.directory;
  noLink(legacy);
  if(!create||!label)return legacy;
  const key=name=>name.normalize('NFC').toLowerCase();
  const source=bound?.directory??(fs.existsSync(legacy)?legacy:null);
  const sourceKey=source?key(path.basename(source)):null;
  const basename=caseFolderBasename(label);
  const occupied=new Set(entries.filter(entry=>path.join(cases,entry.name)!==source).map(entry=>key(entry.name)));
  let name=basename,index=1;
  while(occupied.has(key(name))||key(name)!==sourceKey&&fs.lstatSync(path.join(cases,name),{throwIfNoEntry:false}))name=basename+' ('+(++index)+')';
  const target=path.join(cases,name);
  if(source){
   if(!bound){
    const marker=path.join(source,'.case.json');
    if(fs.existsSync(marker))throw conflict('旧 case 目录已登记其他方案，已保留原件');
    // Bind the directory before renaming so an interrupted save can find it.
    atomic(marker,JSON.stringify({format:1,caseId})+'\n',{mode:0o600});
   }
   if(source!==target)fs.renameSync(source,target);
  }else folder(cases,name,{mode:0o700});
  atomic(path.join(target,'.case.json'),JSON.stringify({format:1,caseId,name:label})+'\n',{mode:0o600});
  return target;
 }
 function historyPath(project,planId,caseId,options){
  return project?caseFolders(projectCaseFolder(project,caseId,options),['history'],options):legacyCasePath(dir,planId,caseId,options);
 }
 function caseFiles(directory){
  return fs.existsSync(directory)?fs.readdirSync(directory).filter(name=>caseVersionPattern.test(name)).sort().reverse():[];
 }
 function caseVersions(planId,caseId){
  check();
  const project=projectFolders().get(planId);
  return [...new Set([...caseFiles(historyPath(project,planId,caseId)),...(project?caseFiles(legacyCasePath(dir,planId,caseId)):[])])]
   .sort().reverse().map(id=>({id,ts:Number(id.slice(0,13))}));
 }
 function caseVersion(planId,caseId,id){
  check();
  if(!caseVersionPattern.test(id))throw Error('方案版本编号无效');
  let file=path.join(historyPath(projectFolders().get(planId),planId,caseId),id);
  if(!fs.existsSync(file))file=path.join(legacyCasePath(dir,planId,caseId),id);
  if(!fs.existsSync(file))throw Object.assign(Error('方案版本不存在'),{status:404});
  return parseCaseVersion(backupBytes({gzip:file}),planId,caseId,id);
 }
 function parseCaseVersion(raw,planId,caseId,id){
  if(digest(raw)!==id.slice(14,-8))throw Error('方案版本校验失败');
  const record=JSON.parse(raw);
  const {format,planId:plan,caseId:design,ts,data}=record;
  if(format!==1||plan!==planId||design!==caseId||ts!==Number(id.slice(0,13))||!data||!Array.isArray(data.furniture))throw Error('方案版本损坏或归属不符');
  return record;
 }
 function caseRecord(design,ts=design.ts){
  if(!Number.isSafeInteger(ts)||ts<0||ts>9999999999999)ts=now();
  return {format:1,planId:design.planId,caseId:design.id,ts,name:design.name,data:C.canonicalWork(design.work)};
 }
 function storeCase(record,apply=true){
  const data=JSON.stringify(record),id=String(record.ts).padStart(13,'0')+'-'+digest(data)+'.json.gz';
  const label=typeof record.name==='string'&&record.name||'历史方案';
  const target=historyPath(projectFolders().get(record.planId),record.planId,record.caseId,{create:apply,label}),file=path.join(target,id);
  noLink(file);
  if(fs.existsSync(file))return {id,added:false};
  if(apply)atomic(file,zlib.gzipSync(data,{level:1}),{mode:0o600});
  return {id,added:true};
 }
 function caseProjectData(workspace,design){
  const planId=design.planId,work=design.work;
  const name=workspace.customPlans?.find(plan=>plan.id===planId)?.name??require('../src/data/plans.js').find(plan=>plan.id===planId)?.name??planId;
  const sources=new Set(work.furniture.map(furniture=>furniture.catalogId).filter(Boolean));
  const catalog=(workspace.custom||[]).filter(item=>sources.has(item.id));
  return {planId,name,current:work,designs:[design],catalog};
 }
 function writeCaseCurrent(directory,payload,{replace=true}={}){
  const file=path.join(directory,'current.furnish.json');
  noLink(file);
  const record=P.pack(C.canonicalWork(payload));
  const timestamp=payload.designs[0].ts;
  record.createdAt=new Date(Number.isSafeInteger(timestamp)&&Math.abs(timestamp)<=8.64e15?timestamp:0).toISOString();
  const data=Buffer.from(JSON.stringify(record)+'\n');
  if(fs.existsSync(file)){
   if(fs.readFileSync(file).equals(data))return file;
   if(!replace)throw conflict('目标已有不同的 case 当前文件，已保留原件');
  }
  atomic(file,data,{mode:0o600});
  return file;
 }
 function syncCaseCurrents(workspace,revision,previous){
  const projects=projectFolders();
  const known=previous?.revision===syncedCaseRevision
   ?new Map(previous.workspace?.designs.map(d=>[JSON.stringify([d.planId,d.id]),d])):new Map();
  for(const design of workspace.designs){
   const project=projects.get(design.planId);
   if(!project||design.editable!==true)continue;
   const directory=path.dirname(historyPath(project,design.planId,design.id,{create:true,label:design.name,align:true}));
   const payload=caseProjectData(workspace,design),old=known.get(JSON.stringify([design.planId,design.id]));
   if(old&&fs.existsSync(path.join(directory,'current.furnish.json'))){
    const before=caseProjectData(previous.workspace,old);
    if(before.name===payload.name&&JSON.stringify(C.canonicalWork(old))===JSON.stringify(C.canonicalWork(design))&&
       JSON.stringify(C.canonicalWork(before.catalog))===JSON.stringify(C.canonicalWork(payload.catalog)))continue;
   }
   writeCaseCurrent(directory,payload);
  }
  syncedCaseRevision=revision;
 }
 function copyLegacyCaseVersions(planId,caseId,history){
  const legacy=legacyCasePath(dir,planId,caseId);
  let copied=0;
  for(const id of caseFiles(legacy)){
   const source=path.join(legacy,id),target=path.join(history,id);
   noLink(source);noLink(target);
   const raw=fs.readFileSync(source);
   parseCaseVersion(zlib.gunzipSync(raw,{maxOutputLength:bufferLimits.MAX_STRING_LENGTH}),planId,caseId,id);
   if(!fs.existsSync(target)){atomic(target,raw,{mode:0o600});copied++;}
   else if(!fs.readFileSync(target).equals(raw))parseCaseVersion(backupBytes({gzip:target}),planId,caseId,id);
  }
  return copied;
 }
 function organizeCase(planId,caseId){
  return locked(dir,()=>{
   check();
   const project=projectFolders().get(planId);
   if(!project)throw Error('请先登记对应的 projects/<项目>/project.json');
   const {workspace}=readAt(dir),design=workspace?.designs.find(d=>d.editable===true&&d.planId===planId&&d.id===caseId);
   if(!design)throw Error('未找到此 case 的当前方案');
   const history=historyPath(project,planId,caseId,{create:true,label:design.name,align:true});
   const copied=copyLegacyCaseVersions(planId,caseId,history);
   const file=writeCaseCurrent(path.dirname(history),caseProjectData(workspace,design),{replace:false});
   return {file,history,copied,versions:caseFiles(history).length};
  });
 }
 function legacyCaseName(name,planNames){
  const numbered=/^(?:方案\s*|Design\s+)\d+(?:\s*[·・:：-]\s*(.+))?$/i;
  const [heading,...rest]=name.split(/\s*[·・]\s*/);
  const match=numbered.exec(name)??(planNames.includes(heading)?numbered.exec(rest.join(' · ')):null);
  if(!match)return name;
  let title=match[1]?.trim()||'未命名方案';
  for(let prefix=numbered.exec(title);prefix;prefix=numbered.exec(title))title=prefix[1]?.trim()||'未命名方案';
  return title;
 }
 function migrateCaseNames(planId,{apply=false}={}){
  const migrate=()=>{
   check();
   const before=readAt(dir),workspace=before.workspace;
   if(!workspace?.work[planId])throw Error('正式工作区没有此户型');
   const project=projectFolders().get(planId);
   if(!project)throw Error('请先登记对应的 projects/<项目>/project.json');
   const plan=workspace.customPlans?.find(plan=>plan.id===planId)??require('../src/data/plans.js').find(plan=>plan.id===planId);
   const planNames=[path.basename(project),plan?.name];
   const records=workspace.designs.filter(d=>d.planId===planId);
   const occupied=new Set(records.map(d=>d.name.trim()));
   const renamed=new Map();
   for(const design of records){
    if(design.editable!==true)continue;
    const base=legacyCaseName(design.name,planNames);
    if(base===design.name)continue;
    let name=base;
    for(let index=2;occupied.has(name);index++){
     const suffix=` (${index})`;
     name=base.slice(0,80-suffix.length).trimEnd()+suffix;
    }
    occupied.add(name);
    renamed.set(design,{id:design.id,from:design.name,to:name});
   }
   const result={apply,planId,renamed:[...renamed.values()]};
   if(!apply)return result;
   const designs=workspace.designs.map(d=>renamed.has(d)?{...d,name:renamed.get(d).to}:d);
   const saved=writeLocked({...workspace,designs},before,{pruneBackups:false});
   if(saved.warning)throw Error(saved.warning);
   const cases=designs.filter(d=>d.planId===planId&&d.editable===true);
   result.revision=saved.revision;
   result.cases=cases.map(d=>{
    const history=historyPath(project,planId,d.id);
    const copied=copyLegacyCaseVersions(planId,d.id,history);
    return {id:d.id,name:d.name,directory:path.dirname(history),copied,versions:caseVersions(planId,d.id).length};
   });
   return result;
  };
  return apply?locked(dir,migrate):migrate();
 }
 function archiveChangedCases(previous,next){
  const current=new Map(next.designs.filter(d=>d.editable===true).map(d=>[JSON.stringify([d.planId,d.id]),d]));
  for(const old of previous?.designs||[]){
   if(old.editable!==true)continue;
   const replacement=current.get(JSON.stringify([old.planId,old.id]));
   if(!replacement||JSON.stringify(old.work)!==JSON.stringify(replacement.work)&&
      JSON.stringify(C.canonicalWork(old.work))!==JSON.stringify(C.canonicalWork(replacement.work)))storeCase(caseRecord(old));
  }
 }
 function saveCaseVersion(planId,caseId,baseRevision){
  return locked(dir,()=>{
   check();const current=readAt(dir);
   if(baseRevision!==current.revision)throw conflict('正式文件已变化，请刷新后重试');
   const design=current.workspace?.designs.find(d=>d.editable===true&&d.id===caseId&&d.planId===planId);
   if(!design)throw Error('方案不存在，请先保存当前工作区');
   return storeCase(caseRecord(design));
  });
 }
 function migrateCaseHistory(planId,{apply=false}={}){
  const migrate=()=>{
   check();
   if(!readAt(dir).workspace?.work[planId])throw Error('正式工作区没有此户型');
   const inputs=[
    ...backupFiles(dir).map(entry=>({backupId:entry.id,label:path.basename(entry.plain??entry.gzip),read:()=>backupBytes(entry)})),
    ...recoveryFiles().map(({file})=>({label:path.basename(file),read:()=>{noLink(file);return fs.readFileSync(file);}}))
   ];
   for(const base of [dir,path.join(dir,'manual-backups')]){
    if(!fs.existsSync(base))continue;
    noLink(base);
    for(const label of fs.readdirSync(base).filter(n=>n.endsWith('.furnish.json')||n.endsWith('.furnish-workspace.json'))){
     const file=path.join(base,label);
     if(file===primary(dir))continue;
     inputs.push({label,read:()=>{noLink(file);return fs.readFileSync(file);}});
    }
   }
   const result={apply,files:inputs.length,confirmed:0,added:0,unassigned:0,protectedBackups:0,byCase:Object.create(null),skipped:[]};
   const seen=new Set(),protectedIds=legacyCaseBackups(dir);
   for(const input of inputs){
    let document;
    try{
     document=JSON.parse(input.read());
     if(!document||typeof document!=='object'||Array.isArray(document))throw Error('旧存档不是工作区或项目记录');
    }catch(error){
     if(input.backupId)protectedIds.add(input.backupId);
     result.skipped.push({file:input.label,error:error.message});continue;
    }
    const workspace=document.workspace??document.payload??document;
    const designs=(Array.isArray(workspace.designs)?workspace.designs:[]).filter(d=>
     d&&(d.planId??document.payload?.planId)===planId);
    const counts=new Map();
    for(const d of designs)counts.set(d.id,(counts.get(d.id)||0)+1);
    let hasCase=false,unassigned=false;
    for(const d of designs){
     if(d.editable!==true||typeof d.id!=='string'||!d.id||d.id.length>200||counts.get(d.id)!==1||!Array.isArray(d.work?.furniture)||!Number.isSafeInteger(d.ts)||d.ts<0||d.ts>9999999999999){result.unassigned++;unassigned=true;continue;}
     hasCase=true;
     const record=caseRecord({...d,planId}),key=digest(JSON.stringify(record));
     if(seen.has(key))continue;
     seen.add(key);result.confirmed++;
     if(storeCase(record,apply).added){result.added++;result.byCase[d.id]=(result.byCase[d.id]||0)+1;}
    }
    if(input.backupId&&(unassigned||workspace.work?.[planId]&&!hasCase))protectedIds.add(input.backupId);
   }
   result.protectedBackups=protectedIds.size;
   if(apply)preserveLegacyCaseBackups(dir,protectedIds);
   return result;
  };
  // The archive inputs and the current case identities must refer to one
  // consistent workspace when committing the migration.
  return apply?locked(dir,migrate):migrate();
 }
 function read(){check();const {revision,workspace}=readAt(dir);return {revision,workspace:workspace&&JSON.parse(JSON.stringify(workspace))};}
 function info({inspect=true}={}){check();noLink(primary(dir));let damagedRevision=null;if(inspect)try{readAt(dir);}catch(e){damagedRevision='damaged:'+digest(fs.readFileSync(primary(dir)));}return {directory:dir,file:primary(dir),savedAt:fs.existsSync(primary(dir))?fs.statSync(primary(dir)).mtimeMs:null,damagedRevision,backupDirectory:path.join(dir,'backups'),configured:dir!==legacy,retention:'最近 50 个版本，以及最近 30 天每天最后一个版本；迁移和冲突副本另行保留'};}
 function writeLocked(workspace,before,{pruneBackups=true}={}){
  const checked=C.validate(workspace);
  const data=Buffer.from(C.text(checked,{validated:true})),revision=digest(data);
  if(revision===before.revision){
   syncCaseCurrents(checked,revision,before);
   return {revision};
  }
  if(before.raw&&checked.v>=16&&before.storedVersion<checked.v)recover(JSON.parse(before.raw.toString('utf8')).workspace);
  archiveChangedCases(before.workspace,checked);
  if(before.raw)backup(dir,before.raw); // Backup failure prevents replacing the primary.
  atomic(primary(dir),data);
  const {_repository,updatedAt,...portable}=checked;
  validatedFile={file:primary(dir),raw:data,revision,workspace:portable,storedVersion:checked.v};
  const warnings=[];
  try{syncCaseCurrents(portable,revision,before);}catch(e){syncedCaseRevision=null;warnings.push('已保存工作区，case 当前文件未同步：'+e.message);}
  if(pruneBackups)try{prune(dir);}catch(e){warnings.push('历史备份清理未完成：'+e.message);}
  return {revision,...(warnings.length?{warning:warnings.join('；')}:{})};
 }
 function write(workspace,baseRevision){return locked(dir,()=>{
  check();const before=readAt(dir);if(baseRevision!==before.revision)throw conflict('正式文件已变化，请刷新后选择恢复本机编辑');
  return writeLocked(workspace,before);
 });}
 function recoveryDir(){return dir===legacy?legacyRecovery:folder(dir,'recoveries');}
 function recover(workspace){
  check();if(!workspace||!C.workspaceVersions.includes(workspace.v)||typeof workspace.work!=='object')throw Error('恢复副本无效');
  const target=folder(recoveryDir()),data=JSON.stringify(workspace,null,2)+'\n',id=digest(data),file=path.join(target,id+'.json');noLink(file);if(!fs.existsSync(file))atomic(file,data);return {id};
 }
 function recoveryFiles(){
  check();const directories=[recoveryDir(),legacyRecovery],seen=new Set(),result=[];
  for(const target of new Set(directories)){if(!fs.existsSync(target))continue;folder(target);for(const name of fs.readdirSync(target).filter(n=>/^[a-f0-9]{64}\.json$/.test(n))){if(seen.has(name))continue;const file=path.join(target,name);noLink(file);result.push({id:name.slice(0,-5),file});seen.add(name);}}
  return result;
 }
 function recoveries(){return recoveryFiles().map(entry=>({id:entry.id,workspace:JSON.parse(fs.readFileSync(entry.file,'utf8'))}));}
 function backups(){check();return backupFiles(dir).map(({id,plain,gzip})=>{const file=plain??gzip;noLink(file);return {id,savedAt:Number(id.slice(0,13)),bytes:fs.statSync(file).size,...(!plain?{compressed:true}:{})};});}
 function getBackup(id){
  check();if(typeof id!=='string'||!backupPattern.test(id))throw Error('历史版本编号无效');
  const plain=path.join(folder(dir,'backups'),id);noLink(plain);
  const raw=backupBytes(fs.existsSync(plain)?{plain}:{gzip:plain+'.gz'}).toString('utf8');
  return {workspace:C.parse(JSON.parse(raw)),raw};
 }
 function compactBackups({apply=false}={}){
  const compact=()=>{
   check();
   const result={apply,count:0,bytesBefore:0,bytesAfter:0,skipped:0};
   for(const {plain,gzip} of backupFiles(dir)){
    if(!plain)continue;
    noLink(plain);
    const before=fs.statSync(plain),original=backupBytes({plain}),file=plain+'.gz';
    noLink(file);
    const encoded=gzip?fs.readFileSync(file):zlib.gzipSync(original,{level:1});
    if(encoded.length>=original.length){result.skipped++;continue;}
    if(!zlib.gunzipSync(encoded,{maxOutputLength:original.length}).equals(original))throw Error('历史备份压缩回读不符：'+path.basename(plain));
    if(apply){
     if(!gzip)atomic(file,encoded);
     if(!backupBytes({gzip:file}).equals(original))throw Error('历史备份落盘回读不符：'+path.basename(plain));
     const current=fs.statSync(plain);
     if(before.ino!==current.ino||before.size!==current.size||before.mtimeMs!==current.mtimeMs||before.ctimeMs!==current.ctimeMs)throw conflict('备份在压缩期间变化，原文件已保留');
     if(process.platform!=='win32'){
      const fd=fs.openSync(path.dirname(file),'r');
      try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
     }
     fs.unlinkSync(plain);
    }
    result.count++;result.bytesBefore+=original.length;result.bytesAfter+=encoded.length;
   }
   return result;
  };
  return apply?locked(dir,compact):compact();
 }
 function restore(id,baseRevision){
  const {workspace}=getBackup(id);
  if(typeof baseRevision==='string'&&baseRevision.startsWith('damaged:'))return locked(dir,()=>{
   check();const file=primary(dir);noLink(file);const raw=fs.readFileSync(file);if('damaged:'+digest(raw)!==baseRevision)throw conflict('损坏文件已经变化，请重新打开历史备份');
   try{readAt(dir);throw conflict('正式文件已恢复有效，请刷新后重试');}catch(e){if(e.status===409)throw e;}
   // Corrupt bytes are retained outside the automatically pruned valid history.
   atomic(path.join(folder(dir,'damaged'),digest(raw)+'.json'),raw);
   const checked=C.validate(workspace),data=C.text(checked);
   atomic(file,data);const revision=digest(data);
   try{syncCaseCurrents(checked,revision);return {revision};}
   catch(e){syncedCaseRevision=null;return {revision,warning:'已恢复工作区，case 当前文件未同步：'+e.message};}
  });
  return write(workspace,baseRevision);
 }
 function setLocation(directory,baseRevision){
  if(typeof directory!=='string'||!directory.trim()||!path.isAbsolute(directory.trim()))throw Error('请输入完整的绝对文件夹路径');
  const next=path.resolve(directory.trim());if(next===dir){check();return info();}
  // Never silently replace an existing project in the selected directory.
  return locked(dir,()=>{check();const current=readAt(dir);if(current.revision!==baseRevision)throw conflict('正式文件已变化，请先保存并刷新');
   return locked(next,()=>{
    const destination=readAt(next);if(destination.revision&&destination.revision!==current.revision)throw conflict('目标目录已有不同的项目，请选择空目录或先另行备份处理；未覆盖任何数据');
    if(current.raw){backup(next,current.raw);if(!destination.raw)atomic(primary(next),current.raw);}
    // Keep raw migration/conflict copies available after moving again.
    const target=folder(next,'recoveries');for(const entry of recoveryFiles()){const file=path.join(target,entry.id+'.json');noLink(file);if(!fs.existsSync(file))atomic(file,fs.readFileSync(entry.file));}
    // Copy managed history without deleting either source or destination.
    if(fs.existsSync(path.join(dir,'backups'))){
     const destinationIds=new Set(backupFiles(next).map(entry=>entry.id));
     for(const {id,plain,gzip} of backupFiles(dir)){
      if(destinationIds.has(id))continue;
      const source=plain??gzip,file=path.join(folder(next,'backups'),path.basename(source));noLink(source);
      atomic(file,fs.readFileSync(source));
     }
    }
    const history=path.join(dir,'case-history');
    if(fs.existsSync(history)){
     noLink(history);
     for(const plan of fs.readdirSync(history,{withFileTypes:true}).filter(d=>d.isDirectory())){
      const sourcePlan=path.join(history,plan.name);
      for(const design of fs.readdirSync(sourcePlan,{withFileTypes:true}).filter(d=>d.isDirectory())){
       const source=path.join(sourcePlan,design.name),target=folder(folder(folder(next,'case-history'),plan.name),design.name);
       for(const id of caseFiles(source)){
        noLink(path.join(source,id));const file=path.join(target,id);noLink(file);
        if(!fs.existsSync(file))atomic(file,fs.readFileSync(path.join(source,id)));
       }
      }
     }
     preserveLegacyCaseBackups(next,new Set([...legacyCaseBackups(next),...legacyCaseBackups(dir)]));
    }
    folder(path.dirname(config));atomic(config,JSON.stringify({...models.settings(root),version:1,directory:next},null,2)+'\n');dir=next;return info({inspect:false});
   });
  });
 }
 function projectParent(projects,selectedDirectory){
  if(selectedDirectory==null){
   const registered=projects.some(project=>project.directory===dir);
   return registered?path.dirname(dir):dir;
  }
  if(typeof selectedDirectory!=='string'||!path.isAbsolute(selectedDirectory)||selectedDirectory.includes('\0'))throw Error('请选择有效的项目保存位置');
  let directory;
  try{directory=fs.realpathSync(selectedDirectory);}
  catch(error){if(error.code==='ENOENT'||error.code==='ENOTDIR')throw Error('所选保存位置已不存在，请重新选择');throw error;}
  if(!fs.statSync(directory).isDirectory())throw Error('项目保存位置必须是文件夹');
  return directory;
 }
 function projectDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||
   !Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw Error('项目日期无效');
  return value;
 }
 function* projectNames(requested,date){
  if(typeof requested!=='string')throw Error('请输入项目名称');
  const name=requested.trim();
  if(!name){date=projectDate(date);for(let i=1;;i++)yield date+'-'+String(i).padStart(2,'0');}
  if(name.length>80||!models.diskName(name))throw Error('项目名称须在 1–80 字符内，并可用作文件夹名');
  yield name;
  const numbered=/^(.+)-(\d{2,6})$/.exec(name);
  const base=numbered?.[1]??name;
  for(let i=numbered?Number(numbered[2])+1:2;;i++){
   const suffix='-'+String(i).padStart(numbered?.[2].length??2,'0');
   yield base.slice(0,80-suffix.length)+suffix;
  }
 }
 function availableProjectName(date,selectedDirectory){
  check();
  const directory=projectParent(models.locations(root),selectedDirectory);
  for(const name of projectNames('',date)){
   if(!fs.lstatSync(path.join(directory,name),{throwIfNoEntry:false}))return {directory,name};
  }
 }
 function createProject({name,date,directory,work,baseRevision}){
  const planId=work?.architecture?.draft?.id;
  if(typeof planId!=='string'||!/^custom_[a-z0-9_]+$/.test(planId))throw Error('新项目户型无效');
  return locked(dir,()=>{
   check();
   const current=readAt(dir);
   if(current.revision!==baseRevision)throw conflict('当前工作区已变化，请刷新后再新建项目');
   const settings=models.settings(root);
   const projects=models.locations(root,settings);
   if(projects.some(project=>project.planId===planId)||Object.hasOwn(current.workspace?.work||{},planId))throw conflict('项目已存在，请刷新后检查项目列表');
   const parent=projectParent(projects,directory);
   const names=projectNames(name,date);
   const workFor=nextName=>({...work,architecture:{phase:'survey',draft:{...work.architecture.draft,name:nextName}}});
   // Validate the draft before reserving a directory. A suffix affects only its name.
   const checkedName=names.next().value,chosen=workFor(checkedName);
   const workspace=C.validate({v:2,planId,work:{[planId]:chosen},designs:[],customPlans:[chosen.architecture.draft]});
   folder(path.dirname(config));
   // Reserve the final name using exclusive mkdir so an existing file or folder cannot be overwritten.
   let selected=checkedName,next=path.join(parent,selected);
   while(true){
    try{fs.mkdirSync(next,{mode:0o700});break;}
    catch(error){if(error.code!=='EEXIST')throw error;selected=names.next().value;next=path.join(parent,selected);}
   }
   const filename=selected+'.furnish.json',file=path.join(next,filename),manifest=path.join(next,'project.json');
   try{
    workspace.work[planId].architecture.draft.name=selected;
    workspace.customPlans[0].name=selected;
    atomic(file,C.text(workspace,{validated:true}),{mode:0o600});
    atomic(manifest,JSON.stringify({format:1,planId,slug:'project-'+digest(planId).slice(0,24),displayName:selected,workspaceFile:filename},null,2)+'\n',{mode:0o600});
    atomic(config,JSON.stringify({...settings,version:1,directory:next,projects:{...settings.projects,[planId]:next}},null,2)+'\n',{mode:0o600});
   }catch(error){
    try{unlinkIfPresent(manifest);unlinkIfPresent(file);fs.rmdirSync(next);}
    catch(cleanup){throw Error('未能完成新建，请检查 '+next+'：'+cleanup.message,{cause:error});}
    throw error;
   }
   dir=next;validatedFile=null;syncedCaseRevision=null;
   return {name:selected,directory:next,file};
  });
 }
 function openProject(directory,baseRevision){
  if(typeof directory!=='string'||!path.isAbsolute(directory.trim()))throw Error('请输入外部项目的完整文件夹路径');
  const project=models.describe(directory.trim()),next=project.directory;
  if(!models.regular(next,primary(next)))throw Error('项目目录中缺少正式工作区 '+path.basename(primary(next)));
  return locked(dir,()=>{
   check();
   if(readAt(dir).revision!==baseRevision)throw conflict('当前工作区已变化，请刷新后再打开项目');
   const open=()=>{
    const settings=models.settings(root);
    const updated={...settings,version:1,directory:next,projects:{...settings.projects,[project.planId]:next}};
    const selected=models.registered(root,updated).find(item=>item.planId===project.planId);
    const resources=[...selected.assets.map(asset=>asset.path),...selected.references];
    if(resources.some(file=>!models.regular(next,models.localPath(selected,file))))throw Error('项目模型或参考图清单包含缺失文件');
    const destination=models.withSettings(root,updated,()=>readAt(next));
    if(!destination.workspace?.work[project.planId])throw Error('项目登记与正式工作区的户型不一致');
    folder(path.dirname(config));atomic(config,JSON.stringify(updated,null,2)+'\n',{mode:0o600});
    dir=next;syncedCaseRevision=null;
    return info({inspect:false});
   };
   return next===dir?open():locked(next,open);
  });
 }
 function renameProject(name,expectedName,baseRevision){
  if(typeof name!=='string'||name.trim().length>80||!models.diskName(name.trim()))throw Error('请输入 1–80 个字符的项目名称，名称须可用作文件夹名');
  name=name.trim();
  return locked(dir,relocateLock=>{
   check();
   const project=models.locations(root).find(item=>item.directory===dir);
   if(!project||!models.regular(dir,project.workspace))throw conflict('当前文件夹不是已保存的登记项目');
   const current=readAt(dir);
   if(current.revision!==baseRevision)throw conflict('正式文件已变化，请刷新后再改名');
   if(project.label!==expectedName)throw conflict('项目名称已变化，请重新打开菜单后再修改');
   if(root===dir||root.startsWith(dir+path.sep))throw conflict('项目目录包含 Furnish 应用目录，不能移动');
   const previous=dir,parent=path.dirname(previous),next=path.join(parent,name),filename=name+'.furnish.json';
   const originalName=path.basename(project.workspace);
   if(next===previous&&filename===originalName&&project.label===name)return {name,directory:dir,file:project.workspace};
   function nameInUse(target,original){
    if(target===original)return false;
    const existing=fs.lstatSync(target,{throwIfNoEntry:false});
    return existing&&(existing.isSymbolicLink()||fs.realpathSync(target)!==original);
   }
   if(nameInUse(next,previous))throw conflict('已存在同名项目文件夹，请使用其他名称');
   const workspaceNext=path.join(previous,filename);
   if(nameInUse(workspaceNext,project.workspace))throw conflict('项目中已有同名文件，请使用其他名称');
   const manifest=fs.readFileSync(project.file),manifestMode=fs.statSync(project.file).mode&0o777;
   const settings=models.settings(root),updated={...settings,version:1,directory:next,projects:{...settings.projects,[project.planId]:next}};
   if(fs.lstatSync(renameJournal,{throwIfNoEntry:false}))throw conflict('上次项目改名尚待恢复，请重新启动 Furnish');
   folder(path.dirname(config));
   atomic(renameJournal,JSON.stringify({previous,next,planId:project.planId,oldFile:originalName,newFile:filename,manifest:manifest.toString('utf8'),mode:manifestMode})+'\n',{mode:0o600});
   const rollback=[];
   try{
    if(workspaceNext!==project.workspace){
     fs.renameSync(project.workspace,workspaceNext);
     rollback.push(()=>fs.renameSync(workspaceNext,project.workspace));
    }
    atomic(project.file,JSON.stringify({...project.data,slug:project.name,displayName:name,workspaceFile:filename},null,2)+'\n',{mode:manifestMode});
    rollback.push(()=>atomic(project.file,manifest,{mode:manifestMode}));
    if(next!==previous){
     fs.renameSync(previous,next);
     relocateLock(next);
     rollback.push(()=>{fs.renameSync(next,previous);relocateLock(previous);});
    }
    if(models.regular(root,offlineIndex)){
     const source=fs.readFileSync(offlineIndex);
     rollback.push(()=>atomic(offlineIndex,source));
     refreshOfflineIndex(updated);
    }
    atomic(config,JSON.stringify(updated,null,2)+'\n',{mode:0o600});
   }catch(error){
    try{while(rollback.length)rollback.pop()();unlinkIfPresent(renameJournal);}
    catch(rollbackError){throw Error('项目改名中断，无法恢复原路径。请检查 '+previous+' 和 '+next+'。'+rollbackError.message,{cause:error});}
    throw error;
   }
   dir=next;validatedFile=null;syncedCaseRevision=null;
   unlinkIfPresent(renameJournal);
   return {name,directory:dir,file:path.join(dir,filename)};
  });
 }
 return {read,write,recover,recoveries,info,backups,getBackup,restore,setLocation,availableProjectName,createProject,openProject,renameProject,compactBackups,caseVersions,caseVersion,saveCaseVersion,migrateCaseHistory,migrateCaseNames,organizeCase};
}
module.exports={create,digest};
if(require.main===module){
 try{
  const {values,positionals}=require('node:util').parseArgs({options:{apply:{type:'boolean'}},allowPositionals:true});
  const [command,root,planId,caseId]=positionals;
  if(command==='compact-backups'&&positionals.length===2){
   const workspace=create(root);
   console.log(JSON.stringify({directory:workspace.info({inspect:false}).backupDirectory,...workspace.compactBackups({apply:values.apply})},null,2));
  }else if(command==='migrate-case-history'&&positionals.length===3)
   console.log(JSON.stringify(create(root).migrateCaseHistory(planId,{apply:values.apply}),null,2));
  else if(command==='migrate-case-names'&&positionals.length===3)
   console.log(JSON.stringify(create(root).migrateCaseNames(planId,{apply:values.apply}),null,2));
  else if(command==='organize-case'&&positionals.length===4)
   console.log(JSON.stringify(create(root).organizeCase(planId,caseId),null,2));
  else throw Error('用法：node scripts/workspace-files.cjs compact-backups <工作目录> [--apply]，migrate-case-history 或 migrate-case-names <工作目录> <户型 ID> [--apply]，或 organize-case <工作目录> <户型 ID> <case ID>');
 }catch(error){console.error(error.message);process.exitCode=1;}
}
