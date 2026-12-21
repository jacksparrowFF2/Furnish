'use strict';
const {execFileSync,spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
const id='local.furnish.desktop';
function configuredFingerprint(){
 const file=path.resolve(__dirname,'../.local/macos-signing.json');
 return process.env.FURNISH_MAC_SIGN_IDENTITY??(fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')).fingerprint:undefined);
}
function identity({portable,adhoc,fingerprint,run=execFileSync}={}){
 if(adhoc){
  if(!portable)throw Error('--adhoc 仅限便携包，不能安装为日常版');
  return '-';
 }
 if(fingerprint===undefined)fingerprint=configuredFingerprint();
 if(!/^[0-9a-f]{40}$/i.test(fingerprint||''))throw Error('请按 docs/MACOS.md 设置 FURNISH_MAC_SIGN_IDENTITY 为固定代码签名证书的 40 位指纹');
 const list=run('/usr/bin/security',['find-identity','-v','-p','codesigning'],{encoding:'utf8'});
 const hash=fingerprint.toUpperCase();
 if(!list.split('\n').some(line=>/^\s*\d+\) ([0-9A-F]{40})\s/i.exec(line)?.[1].toUpperCase()===hash))
  throw Error('钥匙串无有效的指定签名身份，请检查证书和私钥。已停止打包。');
 return hash;
}
function requirement(app){
 const result=spawnSync('/usr/bin/codesign',['-d','-r-',app],{encoding:'utf8'});
 const rule=/^designated => (.+)$/m.exec(result.stdout+'\n'+result.stderr)?.[1];
 if(result.status!==0||!rule||/\bcdhash\b/i.test(rule))throw Error('缺少稳定的指定要求：'+app);
 return rule;
}
function verify(app,hash,run=execFileSync){
 run('/usr/bin/codesign',['--verify','--deep','--strict',app],{stdio:'pipe'});
 if(hash==='-')return;
 const args=['--verify'];
 args.push('-R',`=identifier "${id}" and certificate leaf = H"${hash}"`);
 run('/usr/bin/codesign',[...args,app],{stdio:'pipe'});
 return requirement(app);
}
function install(source,{home=require('node:os').homedir(),root=path.resolve(__dirname,'..'),hash=identity(),check=verify,running=isRunning}={}){
 const target=path.join(home,'Applications/Furnish.app');
 const config=app=>JSON.parse(fs.readFileSync(path.join(app,'Contents/Resources/app/local-root.json'),'utf8')).root;
 if(hash==='-'||!source||fs.lstatSync(source).isSymbolicLink()||config(source)!==root)throw Error('需要当前仓库的正式本机包');
 const rule=check(source,hash);
 const old=fs.lstatSync(target,{throwIfNoEntry:false});
 if(old?.isSymbolicLink()){
  const real=fs.realpathSync(target);
  if(!real.startsWith(path.join(root,'release')+'/')||path.basename(real)!=='Furnish.app'||
     JSON.parse(fs.readFileSync(path.resolve(real,'../furnish-desktop.json'),'utf8')).root!==root)
   throw Error('无法确认旧快捷入口归属');
 }else if(old&&(config(target)!==root||check(target,hash)!==rule))throw Error('现有应用工作目录或指定要求不同，停止覆盖');
 if(running())throw Error('请保存并用 Cmd+Q 正常退出 Furnish 后再安装');
 fs.mkdirSync(path.dirname(target),{recursive:true});
 const stage=path.join(path.dirname(target),'.furnish-'+require('node:crypto').randomUUID()+'.noindex');
 fs.mkdirSync(stage,{mode:0o700});
 const copy=path.join(stage,'Furnish.app'),backup=path.join(stage,'previous.app');
 fs.cpSync(source,copy,{recursive:true,verbatimSymlinks:true});
 if(check(copy,hash)!==rule||config(copy)!==root||running())throw Error('复制校验失败或应用正在运行，未替换');
 if(old)fs.renameSync(target,backup);
 try{fs.renameSync(copy,target);}catch(error){if(old)fs.renameSync(backup,target);throw error;}
 if(old)console.log('保留旧入口：'+backup);
 else fs.rmdirSync(stage);
 return target;
}
function isRunning(){
 return execFileSync('/bin/ps',['-axo','command='],{encoding:'utf8',maxBuffer:16*1024*1024})
  .split('\n').some(line=>/^\/.*\/Furnish\.app\/Contents\/MacOS\/Electron(?:\s|$)/.test(line));
}
if(require.main===module){
 try{
  if(process.platform!=='darwin'||process.argv.length!==3)throw Error('用法：node scripts/macos-signing.cjs <本机 Furnish.app>');
  const target=install(path.resolve(process.argv[2]));
  console.log('已安装：'+target);
  execFileSync('/usr/bin/swift',[path.join(__dirname,'update-macos-dock.swift'),target],{stdio:'inherit'});
 }catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={configuredFingerprint,identity,verify,install,requirement};
