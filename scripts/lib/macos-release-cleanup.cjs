'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {runtimeFiles}=require('../package-desktop.cjs');
const uuid='[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
const buildName=new RegExp('^Furnish-darwin-arm64-([a-f0-9]{8})(?:-(revision|'+uuid+'))?\\.noindex$');
const backupName=new RegExp('^\\.furnish-'+uuid+'\\.noindex$');
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false});
const read=file=>fs.readFileSync(file,'utf8');
const run=(cmd,args,cwd)=>execFileSync(cmd,args,{cwd,encoding:'utf8',maxBuffer:64*1024*1024});
const inside=(dir,file)=>file===dir||file.startsWith(dir+path.sep);
function requireSafe(ok,why){if(!ok)throw Error(why);}
function protectedPaths(root,home,{requireRunning=true}={}){
 const apps=path.join(home,'Applications'),target=path.join(apps,'Furnish.app');
 const config=path.join(root,'.local/desktop-executable.json'),storage=path.join(root,'.local/storage.json');
 const data=stat(storage)?JSON.parse(read(storage)):{};
 const shortcuts=fs.readdirSync(apps,{withFileTypes:true}).filter(e=>e.isSymbolicLink()&&e.name.endsWith('.app')).map(e=>path.join(apps,e.name));
 const paths=[target,...shortcuts,process.env.FURNISH_DESKTOP_EXE,stat(config)&&JSON.parse(read(config)).executable,
  data.directory,...Object.values(data.projects||{})].filter(Boolean);
 for(const file of paths.slice()){
  requireSafe(path.isAbsolute(file),'无法识别配置路径');
  if(fs.existsSync(file))paths.push(fs.realpathSync(file));
 }
 const dock=decodeURIComponent(run('/usr/bin/defaults',['read','com.apple.dock','persistent-apps']).split('\n').filter(line=>line.includes('_CFURLString"')).join('\n').replace(/%(?![0-9a-f]{2})/gi,'%25'));
 const processes=run('/bin/ps',['-axww','-o','comm=,command=']);
 const files=run('/usr/sbin/lsof',['-nP','-Fn','-u',String(process.getuid())]);
 if(requireRunning)requireSafe(processes.includes(target+'/Contents/MacOS/Electron')&&files.includes(target+'/Contents/MacOS/Electron'),'未能确认正式进程和打开文件');
 return dir=>paths.some(p=>inside(dir,p))||dock.includes(dir)||processes.includes(dir)||files.includes(dir);
}
function inventory(dir,{startup=false}={}){
 const map=new Map(),stamp=createHash('sha256');
 function visit(file,name){
  const s=fs.lstatSync(file,{bigint:true});
  requireSafe(s.dev===device,'跨卷目录');
  // macOS may attach provenance to the outer .app during first launch.
  // Keep the full release fingerprint and all child ctimes unchanged.
  if(startup&&!name)stamp.update(JSON.stringify([String(s.dev),String(s.ino),String(s.mode),String(s.mtimeNs),String(s.size)]));
  else stamp.update(JSON.stringify([name,String(s.ino),String(s.ctimeNs),String(s.size)]));
  requireSafe(s.isDirectory()||s.isFile()||s.isSymbolicLink(),'非常规文件');
  if(s.isSymbolicLink())requireSafe(inside(dir,fs.realpathSync(file)),'外部链接');
  map.set(name,s.isDirectory()?'dir':s.isFile()?'file':'link');
  if(s.isDirectory())for(const child of fs.readdirSync(file).sort())visit(path.join(file,child),path.join(name,child));
 }
 const device=fs.statSync(path.dirname(dir),{bigint:true}).dev;
 visit(dir,'');
 return {map,stamp:stamp.digest('hex')};
}
function tree(root,rev){
 const result=new Map();
 const list=run('git',['ls-tree','-rz',rev,'--','assets','src','styles','templates','examples','vendor','scripts','index.html','manifest.webmanifest','LICENSE','start-furnish.cmd','connect-codex.cmd','start-furnish.command','start-furnish-desktop.command','connect-codex.command'],root);
 for(const record of list.split('\0')){
  const match=/^100(?:644|755) blob ([0-9a-f]{40})\t(.+)$/.exec(record);
  if(match)result.set(match[2],match[1]);
 }
 return result;
}
function blob(file){
 const bytes=fs.readFileSync(file);
 return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
}
// Compare every loose file with recoverable sources, including pre-receipt builds.
// Some historical packages included concurrent changes later committed to main.
function checkLoose(dir,map,root,commit,current,reference){
 const config='furnish-desktop.json',guide='桌面版使用说明.txt';
 requireSafe(map.get(config)==='file'&&map.get('index.html')==='file'&&map.get(guide)==='file','非完整本机包');
 requireSafe(read(path.join(dir,config))===JSON.stringify({root},null,2)+'\n','工作目录配置不符');
 const text=read(path.join(reference,guide));
 requireSafe([text,text.replace('使用指定证书签名。未经公证','本包为本机 ad-hoc 签名，未经公证')].includes(read(path.join(dir,guide))),'说明文件不同');
 const original=tree(root,commit);
 const dirs=new Set();
 for(const key of [...original.keys(),...current.keys()]){
  for(let parent=path.dirname(key);parent!=='.';parent=path.dirname(parent))dirs.add(parent);
 }
 for(const [name,type] of map){
  if(!name||inside('Furnish.app',name)||name===config||name===guide)continue;
  if(type==='dir'){requireSafe(dirs.has(name),'额外目录 '+name);continue;}
  requireSafe(type==='file','非打包文件 '+name);
  const file=path.join(dir,name);
  if(['LICENSE.electron','LICENSES.chromium.html','version'].includes(name)){
   requireSafe(blob(file)===blob(path.join(reference,name)),'运行时文件不同 '+name);
   continue;
  }
  if(name.startsWith('scripts/'))requireSafe(runtimeFiles.includes(name.slice(8)),'额外脚本 '+name);
  const hash=blob(file);
  if(original.get(name)===hash||current.get(name)===hash)continue;
  // Only a separately archived, byte-identical tracked source can resolve a
  // pre-updater mismatch. Never create that archive or move user files here.
  const archived=path.join(root,'.local/legacy-build-files',commit,name);
  requireSafe(original.has(name)&&!buildName.exec(path.basename(dir))[2]&&stat(archived)?.isFile()&&
   fs.realpathSync(archived)===archived&&fs.readFileSync(file).equals(fs.readFileSync(archived)),'未知或变更文件 '+name);
 }
}
function verifyApp(app,root,commit,reference,backup){
 const files=inventory(app).map;
 for(const [name,type] of files)requireSafe(reference.get(name)===type,'应用内额外文件 '+name);
 const marker='Contents/Resources/build-revision.txt',config='Contents/Resources/app/local-root.json';
 if(files.has(marker))requireSafe(read(path.join(app,marker)).trim()===commit,'内嵌提交不符');
 if(backup||files.has(config))requireSafe(read(path.join(app,config))===JSON.stringify({root}),'内嵌工作目录不符');
 if(backup||files.has(config)){
  const signing=require('../macos-signing.cjs');
  signing.verify(app,signing.configuredFingerprint());
 }else{
  // Original ad-hoc builds predate signed local-root.json and receipts.
  run('/usr/bin/codesign',['--verify','--deep','--strict','-R','=identifier "local.furnish.desktop"',app]);
 }
}
function clean({root,home=os.homedir(),history,receipts,preview=true,busy=protectedPaths,verify=verifyApp}){
 const release=path.join(root,'release'),apps=path.join(home,'Applications');
 const results=[];
 const verified=history.filter(commit=>receipts.some(r=>r.commit===commit&&r.verified));
 if(verified.length<2||verified[0]!==history[0])return [{kept:'缺少最近两个已验收版本'}];
 const cutoff=history.indexOf(verified[1]);
 const latest=receipts.find(r=>r.commit===history[0]);
 requireSafe(buildName.exec(latest.build||'')?.[1]===history[0].slice(0,8),'无有效的本次打包目录');
 const reference=path.join(release,latest.build);
 for(const dir of [apps,release,reference,path.join(apps,'Furnish.app')])
  requireSafe(fs.realpathSync(dir)===dir,'清理基准路径出现链接');
 const installed=path.join(apps,'Furnish.app');
 requireSafe(read(path.join(installed,'Contents/Resources/build-revision.txt')).trim()===history[0],'安装版本已变化');
 const layout=inventory(installed).map;
 const prior=receipts.find(r=>r.commit===verified[1]);
 if(prior.build){
  requireSafe(buildName.exec(prior.build)?.[1]===prior.commit.slice(0,8),'上版登记路径不匹配');
  const previous=path.join(release,prior.build,'Furnish.app');
  requireSafe(fs.realpathSync(previous)===previous,'回退版本路径异常');
  verify(previous,root,prior.commit,layout,false);
 }
 const current=tree(root,history[0]);
 const active=busy(root,home);
 for(const parent of [apps,release]){
  const backup=parent===apps;
  for(const name of fs.readdirSync(parent)){
   const match=(backup?backupName:buildName).exec(name);
   if(!match)continue;
   const dir=path.join(parent,name);
   try{
    requireSafe(stat(dir)?.isDirectory()&&fs.realpathSync(dir)===dir,'非实体目录');
    requireSafe(!active(dir),'正在使用或配置引用');
    requireSafe(!stat(path.join(dir,'.keep')),'存在 .keep');
    const app=path.join(dir,backup?'previous.app':'Furnish.app');
    requireSafe(stat(app)?.isDirectory(),'没有独立应用或为快捷链接');
    const marker=path.join(app,'Contents/Resources/build-revision.txt');
    requireSafe(!stat(marker)||fs.realpathSync(marker)===marker,'版本标识路径异常');
    let commit;
    if(backup){
     requireSafe(fs.readdirSync(dir).length===1,'备份目录有其它内容');
     commit=stat(marker)?.isFile()?read(marker).trim():receipts.find(r=>r.verified&&r.legacyBackup===name)?.commit;
    }else{
     const matches=history.filter(c=>c.startsWith(match[1]));
     if(matches.length===1)commit=matches[0];
    }
    requireSafe(commit&&history.includes(commit),'无法确认版本');
    if(history.indexOf(commit)<=cutoff)continue;
    const receipt=receipts.find(r=>r.commit===commit);
    if(backup||match[2]||receipt){
     requireSafe(receipt?.verified,'未验收或验收记录缺失');
     if(!backup&&match[2]&&match[2]!=='revision')requireSafe(receipt.build===name&&stat(marker)?.isFile(),'非登记构建或缺少版本标识');
    }
    requireSafe(backup||!run('git',['ls-files','--',path.relative(root,dir)],root).trim(),'含已跟踪文件');
    const {map,stamp}=inventory(dir);
    verify(app,root,commit,layout,backup);
    if(backup&&!stat(marker)){
     requireSafe(/^[a-f0-9]{40}$/.test(receipt.legacyCDHash),'旧备份没有签名记录');
     run('/usr/bin/codesign',['--verify','--strict','-R','=cdhash H"'+receipt.legacyCDHash+'"',app]);
    }
    if(!backup){
     if(match[2]==='revision')requireSafe(fs.readdirSync(dir).length===1&&stat(marker)?.isFile(),'非单应用副本');
     else checkLoose(dir,map,root,commit,current,reference);
    }
    if(!preview){
     requireSafe(!busy(root,home)(dir),'复查时被占用');
     requireSafe(fs.realpathSync(dir)===dir&&stamp===inventory(dir).stamp,'目录内容已变化');
     fs.rmSync(dir,{recursive:true});
    }
    results.push({name,commit,action:preview?'candidate':'removed'});
   }catch(error){results.push({name,kept:error.message.split('\n')[0]});}
  }
 }
 return results;
}
module.exports={clean,protectedPaths,inventory};
