/* Local Apple Silicon release: build, verify, replace and read back the live desktop. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {createHash,randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const signing=require('./macos-signing.cjs');
const {build}=require('./package-desktop.cjs');
const {callDesktop}=require('./furnish-mcp.cjs');
const {desktopExecutable}=require('./launch-desktop.cjs');
const {createRun}=require('./lib/test-artifacts.cjs');
const {version}=require('../package.json');
const root=path.resolve(__dirname,'..'),release=path.join(root,'release'),images=path.join(release,'dmg');
const target=path.join(os.homedir(),'Applications/Furnish.app');
const executable=path.join(target,'Contents/MacOS/Electron');
const records=path.join(root,'.local/macos-updates');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false});
const digest=data=>createHash('sha256').update(data).digest('hex');
const sha=file=>digest(fs.readFileSync(file));
const output=(cmd,...args)=>execFileSync(cmd,args,{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024}).trim();
const git=(...args)=>output('git',...args);
function run(cmd,args,env=process.env){
 execFileSync(cmd,args,{cwd:root,env,stdio:'inherit'});
}
function write(file,value){
 const tmp=file+'.'+randomUUID();
 fs.writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
 fs.renameSync(tmp,file);
}
function checkRepo(commit){
 if(git('branch','--show-current')!=='main'||git('rev-parse','HEAD')!==commit||
    fs.realpathSync(git('rev-parse','--path-format=absolute','--git-common-dir'))!==path.join(root,'.git'))
  throw Error('请从主目录 main 运行，更新期间不要切换提交');
 const dirty=git('status','--porcelain','--untracked-files=all','--','.',':(exclude).codex-attachments/**');
 if(dirty)throw Error('工作区有未提交改动，未自动提交或清理：\n'+dirty.slice(0,800));
}
function checkIdentity(local,override){
 if(typeof local!=='string'||!/^[a-f\d]{40}$/i.test(local)||override!==undefined&&override.toUpperCase()!==local.toUpperCase())
  throw Error('本机 .local/macos-signing.json 缺少有效指纹或与环境变量冲突');
 return local.toUpperCase();
}
function snapshot(plan){
 if(plan.save?.mode!=='saved'||plan.save.pending!==false)throw Error('正式方案未保存或仍在写入，停止更新');
 const file=/^保存位置：(.+)$/m.exec(plan.save.message)?.[1];
 if(!file||!path.isAbsolute(file)||!plan.plan?.id||!Array.isArray(plan.furniture))
  throw Error('无法核对正式文件或项目');
 return {plan:plan.plan.id,design:plan.activeDesign?.id??null,file,
  furniture:plan.furniture.map(item=>item.id).sort()};
}
function compare(before,after){
 if(before&&digest(JSON.stringify(after))!==before)throw Error('正式文件、项目、活动方案或家具 ID 与更新前不一致，请核对备份');
}
function running(){
 return output('/bin/ps','-axo','pid=,comm=').split('\n').flatMap(line=>{
  const match=/^\s*(\d+)\s+(.+)$/.exec(line);
  return match?.[2]===executable?[Number(match[1])]:[];
 });
}
async function live(){
 const runtime=path.join(root,'.local/desktop-mcp/runtime.json');
 const limit=Date.now()+90000;
 let error;
 do{
  let current,pid;
  try{
   pid=read(runtime).pid;
   if(!running().includes(pid))throw Error('未连接固定入口');
   current=await callDesktop(root,'get_current_plan',{},{timeout:5000});
   if(read(runtime).pid!==pid)throw Error('实例已变化');
  }catch(e){error=e;await delay(1000);continue;}
  const state=snapshot(current);
  console.log('已保存',current.plan.name,current.activeDesign?.name,state.furniture.length+' 件',state.file);
  return {pid,state};
 }while(Date.now()<limit);
 throw Error('正式窗口未就绪，请检查文稿访问提示和 MCP：'+error.message);
}
function verifyBundle(app,hash){
 if(!stat(app)?.isDirectory()||read(path.join(app,'Contents/Resources/app/local-root.json')).root!==root)
  throw Error('正式应用必须是使用当前主目录的实体安装包：'+app);
 return signing.verify(app,hash);
}
function revision(app){
 const file=path.join(app,'Contents/Resources/build-revision.txt');
 return fs.existsSync(file)?fs.readFileSync(file,'utf8').trim():null;
}
function prepareApp(commit,hash,receipt,save){
 let app;
 if(/^Furnish-darwin-arm64-[a-f0-9-]+\.noindex$/.test(receipt.build||''))
  app=path.join(release,receipt.build,'Furnish.app');
 if(!app||!stat(app)){
  const name='Furnish-darwin-arm64-'+commit.slice(0,8)+'-'+randomUUID()+'.noindex';
  const out=path.join(release,name);
  build({out,revision:commit});
  app=path.join(out,'Furnish.app');
  run(process.execPath,['scripts/verify-desktop-startup.cjs'],{...process.env,FURNISH_DESKTOP_EXE:path.join(app,'Contents/MacOS/Electron')});
  checkRepo(commit);
  receipt.build=name;
  save();
 }
 const rule=verifyBundle(app,hash);
 if(revision(app)!==commit)throw Error('候选应用的构建提交不匹配');
 return {app,rule};
}
function prepareImage(commit,image,receipt,save){
 if(stat(image)){
  if(!stat(image).isFile()||!receipt.sha256||sha(image)!==receipt.sha256)
   throw Error('同名 DMG 无匹配验收记录，保留文件并停止：'+image);
  return;
 }
 // Only this invocation owns this temporary signed tree, including framework symlinks.
 const stage=path.join(release,'build-'+randomUUID()+'.noindex');
 fs.mkdirSync(stage,{mode:0o700});
 try{
  const out=path.join(stage,'Furnish-macos-arm64'),candidate=path.join(stage,'Furnish.dmg');
  build({out,revision:commit,portable:true,adhoc:true});
  run('/bin/bash',['scripts/package-macos-dmg.sh',out,candidate]);
  run(process.execPath,['tests/test-desktop-portable.cjs',candidate]);
  checkRepo(commit);
  receipt.sha256=sha(candidate);
  save();
  fs.linkSync(candidate,image);
 }finally{fs.rmSync(stage,{recursive:true,force:true});}
}
function validImage(entry){
 const match=/^Furnish-\d+\.\d+\.\d+-([a-f0-9]{7,40})\.dmg$/.exec(entry.image);
 return !!match&&/^[a-f0-9]{40}$/.test(entry.commit)&&entry.commit.startsWith(match[1]);
}
function expiredImages(dir,receipts,history){
 const verified=[];
 for(const entry of receipts){
  if(!entry.verified||!history.includes(entry.commit)||!validImage(entry))continue;
  const file=path.join(dir,entry.image);
  if(!stat(file)?.isFile()||sha(file)!==entry.sha256)continue;
  verified.push({file,rank:history.indexOf(entry.commit)});
 }
 return [...new Set(verified.sort((a,b)=>a.rank-b.rank).map(item=>item.file))].slice(2);
}
function prune(job){
 const {clean,protectedPaths}=require('./lib/macos-release-cleanup.cjs');
 const history=git('rev-list','--first-parent','HEAD').split('\n');
 const receipts=fs.readdirSync(records).filter(name=>/^[a-f0-9]{40}\.json$/.test(name)).map(name=>read(path.join(records,name)));
 const results=clean({root,history,receipts,preview:false});
 for(const file of expiredImages(images,receipts,history)){
  if(protectedPaths(root,os.homedir())(file)){
   results.push({name:path.basename(file),kept:'正在使用'});
   continue;
  }
  fs.unlinkSync(file);
  results.push({name:path.basename(file),action:'removed'});
 }
 for(const item of results.filter(r=>r.kept))console.warn('保留',item.name||'',item.kept);
 console.log('已清理旧构建、备份及镜像共',results.filter(r=>r.action==='removed').length,'项');
 write(path.join(job.dir,'cleanup.json'),results);
}
// Read only the short startup interval. Never store raw system logs.
function permissionEvidence(log,pid){
 const lines=log.split('\n');
 const ids=lines.filter(line=>line.includes('AUTHREQ_CTX:')&&line.includes('service=kTCCServiceSystemPolicyDocumentsFolder,'))
  .map(line=>/msgID=([\d.]+),/.exec(line)?.[1]).filter(Boolean);
 let allowed=false;
 for(const id of ids){
  const messages=lines.filter(line=>line.includes('msgID='+id+','));
  if(!messages.some(line=>line.includes('subject=local.furnish.desktop,'))||
     !messages.some(line=>line.includes('pid='+pid+',')))continue;
  if(messages.some(line=>line.includes('AUTHREQ_PROMPT')))return '检测到文稿授权提示，请人工复核';
  if(messages.some(line=>line.includes('AUTHREQ_RESULT:')&&line.includes('authValue=2,')))allowed=true;
 }
 return allowed?'文稿访问获准，匹配日志未见弹窗记录':'日志证据不足，弹窗未验证';
}
function permissions(start,pid){
 try{
  const log=output('/usr/bin/log','show','--start',start,'--style','compact','--info','--predicate','subsystem == "com.apple.TCC" AND eventMessage CONTAINS "AUTHREQ_"');
  return permissionEvidence(log,pid);
 }catch{return '无法读取启动日志，弹窗未验证';}
}
async function activate(candidate,commit,hash,receipt,save){
 const installed=!!stat(target);
 if(installed&&verifyBundle(target,hash)!==candidate.rule)throw Error('新旧签名要求不同，保留原版');
 const same=installed&&revision(target)===commit;
 if(!same){
  if(installed){
   if(!running().length)run('/usr/bin/open',[target]);
   checkRepo(commit);
   const {pid,state}=await live();
   receipt.baseline=digest(JSON.stringify(state));
   save();
   run('/usr/bin/swift',['scripts/quit-macos-desktop.swift',String(pid),target]);
   for(let i=0;i<60&&running().length;i++)await delay(500);
   if(running().length)throw Error('原实例尚未退出，请处理保存提示，未强制退出');
  }
  checkRepo(commit);
  signing.install(candidate.app,{hash});
  console.log('已安装',target);
 }
 if(verifyBundle(target,hash)!==candidate.rule||revision(target)!==commit||
    desktopExecutable(root)!==executable||desktopExecutable(root,{env:{}})!==executable)
  throw Error('正式安装、签名或日常启动配置不一致');
 const dock=['scripts/update-macos-dock.swift',target];
 run('/usr/bin/swift',dock);
 run('/usr/bin/swift',[...dock,'--verify']);
 const start=output('/bin/date','+%Y-%m-%d %H:%M:%S');
 const launch=!running().length;
 if(launch)run('/usr/bin/open',[target]);
 const {pid,state}=await live();
 compare(receipt.baseline,state);
 console.log(receipt.baseline?'已核对原项目、方案和家具 ID':'已读取当前正式项目，无待比较的升级前快照');
 delete receipt.baseline;
 receipt.permission=launch?permissions(start,pid):'同一提交已在运行，本次未重新触发文稿访问';
 console.log(receipt.permission);
}
async function update(job){
 const commit=git('rev-parse','HEAD');
 checkRepo(commit);
 const local=read(path.join(root,'.local/macos-signing.json')).fingerprint;
 const hash=signing.identity({fingerprint:checkIdentity(local,process.env.FURNISH_MAC_SIGN_IDENTITY)});
 const file=path.join(records,commit+'.json');
 const receipt=stat(file)?read(file):{commit,image:`Furnish-${version}-${git('rev-parse','--short','HEAD')}.dmg`};
 if(receipt.commit!==commit||!validImage(receipt)||!receipt.image.startsWith('Furnish-'+version+'-'))
  throw Error('本机验收记录与提交不匹配');
 const save=()=>write(file,receipt);
 process.env.FURNISH_MAC_SIGN_IDENTITY=hash;
 if(stat(target)){
  verifyBundle(target,hash);
  if(desktopExecutable(root)!==executable||desktopExecutable(root,{env:{}})!==executable)
   throw Error('请检查 FURNISH_DESKTOP_EXE 和 .local/desktop-executable.json，必须指向固定入口');
 }
 console.log('1/4 正式签名与隔离启动',commit);
 const candidate=prepareApp(commit,hash,receipt,save);
 console.log('2/4 便携 DMG 与挂载验收',receipt.image);
 prepareImage(commit,path.join(images,receipt.image),receipt,save);
 checkRepo(commit);
 console.log('3/4 正式安装、Dock 和工作区复验');
 await activate(candidate,commit,hash,receipt,save);
 if(sha(path.join(images,receipt.image))!==receipt.sha256)throw Error('验收后镜像发生变化，停止清理');
 checkRepo(commit);
 receipt.verified=new Date().toISOString();
 save();
 write(path.join(job.dir,'result.json'),receipt);
 console.log('4/4 按验收版本清理旧打包目录、应用备份与 DMG');
 prune(job);
 const {cleanVerification}=require('./lib/verification-cleanup.cjs');
 const summary=cleanVerification({root,preview:false});
 write(path.join(job.dir,'verification-cleanup.json'),summary);
 console.log('测试副本与缓存清理',summary.files,'个文件，',summary.bytes,'字节，跳过',summary.skipped.length,'批次');
 console.log('更新验收完成',target,path.join(images,receipt.image));
}
async function main(){
 if(process.platform!=='darwin'||process.arch!=='arm64'||process.argv.length!==2)
  throw Error('请在 Apple Silicon Mac 主目录运行 npm run desktop:update');
 for(const dir of [release,images,path.join(root,'.local'),records]){
  fs.mkdirSync(dir,{recursive:true});
  if(fs.realpathSync(dir)!==dir)throw Error('拒绝通过符号链接更新：'+dir);
 }
 const lock=path.join(records,'running.lock');
 if(stat(lock))throw Error('有正在运行或中断的更新，请检查进程和锁：'+lock);
 fs.writeFileSync(lock,String(process.pid),{flag:'wx'});
 let job,passed=false;
 try{
  job=createRun({parent:path.join(root,'verification.noindex/macos-updates'),prefix:'update-'});
  console.log('验收目录',job.dir);
  await update(job);
  passed=true;
 }catch(e){
  if(job)write(path.join(job.dir,'error.json'),{error:e.message});
  throw e;
 }finally{
  fs.unlinkSync(lock);
  job?.finish(passed);
 }
}
if(require.main===module)main().catch(e=>{console.error('更新停止，处理原因后重跑同一命令。',e.message);process.exitCode=1;});
module.exports={checkIdentity,snapshot,compare,expiredImages,permissionEvidence};
