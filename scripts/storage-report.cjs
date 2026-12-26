/* Read-only inventory of the checkout and its configured project storage. */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {create:openWorkspace}=require('./workspace-files.cjs');
const {desktopExecutable}=require('./launch-desktop.cjs');
const {verificationDirectory}=require('./lib/test-artifacts.cjs');

function measure(file,depth=0,visit){
 const stat=fs.lstatSync(file,{throwIfNoEntry:false});
 if(!stat)return {file,missing:true,bytes:0,children:[]};
 if(stat.isSymbolicLink())return {file,linked:true,bytes:0,children:[]};
 let bytes=stat.isFile()?stat.size:0;
 if(stat.isFile()&&visit)visit(file,bytes);
 const children=[];
 if(stat.isDirectory())for(const name of fs.readdirSync(file)){
  const child=measure(path.join(file,name),depth-1,visit);
  bytes+=child.bytes;
  if(depth>0)children.push(child);
 }
 return {file,bytes,children};
}

function inventory(root){
 root=fs.realpathSync(root);
 const project=openWorkspace(root).info({inspect:false});
 const categories=new Map(),prefix=path.join(root,verificationDirectory)+path.sep;
 const checkout=measure(root,3,(file,bytes)=>{
  if(!file.startsWith(prefix))return;
  const rel=file.slice(prefix.length).split(path.sep).join('/');
  const type=/\.(png|jpg|jpeg|webp)$/i.test(rel)?'截图和图片':
   /(^|\/)profile(-[\w-]+)?\.tar\.gz$/.test(rel)?'浏览器完整归档':
   /(^|\/)profile(-[\w-]+)?\//.test(rel)?'浏览器目录':
   /\.tar\.(gz|zst)$/.test(rel)?'其他测试包归档':
   /\.furnish\.json$/.test(rel)?'未压缩方案':
   /\.(gz|zst|zip)$/.test(rel)?'压缩快照及其他压缩文件':'其他文件';
  categories.set(type,(categories.get(type)||0)+bytes);
 });
 const entries=new Map();
 function index(entry){entries.set(entry.file,entry);entry.children.forEach(index);}
 index(checkout);
 const at=file=>entries.get(path.join(root,file))||{missing:true,children:[]};
 const projectFolders=at('projects').children.filter(entry=>
  entry.children.some(child=>child.file===path.join(entry.file,'README.md')&&!child.linked)
 ).map(entry=>path.relative(root,entry.file));
 const sections=[
  ['应用源码与离线库','应用入口仍会读取另列的运行资源',['index.html','src/app.js','src/core','src/io','src/render','src/ui','styles','vendor','desktop','assets/icons','manifest.webmanifest']],
  ['应用数据与材质','包含户型样例、家具目录和材质，分享前核对归属',['src/data','assets/materials','templates','examples']],
  ['公有模型白名单','核对清单登记的内容',['assets/models']],
  ['仓库中的项目资产和脚本','按项目保管',projectFolders],
  ['工作区、恢复和导出','按实际保存位置区分正式文件和旧快照',['projects/workspace.furnish.json','.local/furnish-recovery','.local/mcp-exports']],
  ['本机桌面包','核对安装目标及包内资源后迁移',['release','output/desktop']],
  ['开发中间数据','按批检查归属，保留恢复索引、方案和必要证据',[verificationDirectory]],
  ['回归测试与长期验收','随源码维护，无需带入桌面包',['docs/validation','tests']],
  ['可重装的开发依赖','只有开发或重新打包时需要',['node_modules']],
  ['Git 历史','开发设备通过 Git 获取',['.git']]
 ].map(([title,transfer,files])=>({title,transfer,entries:files.map(at).filter(entry=>!entry.missing)}));
 const projectRoot=project.configured?measure(project.directory,1):at('projects');
 let desktop;
 try{desktop=fs.realpathSync(desktopExecutable(root));}catch(error){desktop=error.message;}
 const groups=[...at(verificationDirectory).children].sort((a,b)=>b.bytes-a.bytes);
 const largest=groups.flatMap(group=>group.children.filter(entry=>!entry.missing&&!entry.linked))
  .sort((a,b)=>b.bytes-a.bytes).slice(0,15).map(entry=>({...entry,locked:fs.existsSync(path.join(entry.file,'.furnish-test-lock.json'))}));
 const mixed=['output','.local'].map(file=>({file,entries:at(file).children}));
 return {categories,checkout,sections,project,projectRoot,desktop,largest,groups,mixed};
}

function size(bytes){
 if(bytes<1024)return bytes+' B';
 const units=['KiB','MiB','GiB','TiB'];
 let unit=0;
 for(bytes/=1024;bytes>=1024&&unit<units.length-1;bytes/=1024)unit++;
 return bytes.toFixed(1)+' '+units[unit];
}
function label(entry){return entry.linked?'链接（未展开）':size(entry.bytes);}
function markdown(report){
 const {checkout,sections,project,projectRoot,desktop,largest,groups,mixed}=report;
 const base=checkout.file;
 const sorted=entries=>[...entries].sort((a,b)=>b.bytes-a.bytes);
 const cell=text=>String(text).replace(/[\r\n]/g,' ').replaceAll('|','\\|').replaceAll('`','\\`');
 const line=(entry,root)=>`| \`${cell(root?path.relative(root,entry.file):entry.file)}\` | ${label(entry)} |`;
 const table=['| 路径 | 文件大小合计 |','| --- | ---: |'];
 const primary=projectRoot.children.find(entry=>entry.file===project.file);
 return [
  '# Furnish 本机存储清单','',
  `- 仓库 \`${cell(base)}\`，合计 ${label(checkout)}。`,
  `- 本机桌面启动目标 \`${cell(desktop)}\`。`,
  `- 配置的正式工作区 \`${cell(project.file)}\`，${primary?label(primary):'文件未找到'}。`,
  '', '按普通文件的逻辑大小合计，跳过符号链接目标。硬链接、文件系统克隆、稀疏文件和压缩可能使实际占用或可释放空间低于本表。分类与目录明细有重叠。',
  '', '## 换设备时的取舍','',
  '| 类别 | 文件大小合计 | 迁移方式 | 路径（仓库相对位置） |','| --- | ---: | --- | --- |',
  ...sections.map(({title,transfer,entries})=>`| ${title} | ${size(entries.reduce((sum,entry)=>sum+entry.bytes,0))} | ${transfer} | ${entries.map(entry=>'`'+cell(path.relative(base,entry.file))+'`').join('、')} |`),
  '', '## 正式项目存储','',
  `目录 \`${cell(project.directory)}\`，${projectRoot.missing?'目录未找到':label(projectRoot)}。历史备份、恢复副本和手工资料随该目录盘点。`,
  '', ...table,...sorted(projectRoot.children).map(entry=>line(entry,project.directory)),
  '', '## 仓库一级目录','',...table,...sorted(checkout.children).map(entry=>line(entry,base)),
  '', '## 开发中间数据分类','', '按路径和扩展名分类，包含失败或锁定的批次。APFS 共享副本按每个文件计入，不能据此判断可删除量。','',
  '| 内容 | 逻辑大小 |','| --- | ---: |',
  ...[...report.categories].sort((a,b)=>b[1]-a[1]).map(([kind,bytes])=>'| '+kind+' | '+size(bytes)+' |'),
  '', '## 验证分组','',...table,...groups.map(entry=>line(entry,base)),
  '', '## 验证目录中最大的二级条目','',
  '| 目录或文件 | 文件大小合计 | 批次锁 |','| --- | ---: | --- |',
  ...largest.map(entry=>`${line(entry,base)} ${entry.locked?'存在，保留':'无锁标记，仍需核对内容'} |`),
  '', '如需整理，优先复核验证批次中的源码副本、测试包及图形缓存。保留隔离方案、浏览器持久存储和必要证据。锁标记可能来自运行中或中断的批次。',
  '', '## 混合目录明细','',
  '`output/` 还可能有独立预览或项目交付，`.local/` 同时有运行配置和恢复资料。按内容识别这两个目录中的其余条目。','',
  ...table,...mixed.flatMap(({entries})=>sorted(entries).map(entry=>line(entry,base))),''
 ].join('\n');
}

if(require.main===module){
 try{process.stdout.write(markdown(inventory(process.argv[2]||path.resolve(__dirname,'..'))));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={inventory,markdown};
