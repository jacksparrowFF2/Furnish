'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const models=require('../project-models.cjs');
function folder(project,parts){
 let dir=project.directory;
 for(const part of parts){
  if(!models.diskName(part))throw Error('Invalid project artifact folder');
  dir=path.join(dir,part);
  if(!fs.lstatSync(dir,{throwIfNoEntry:false}))fs.mkdirSync(dir);
  if(!fs.lstatSync(dir).isDirectory()||fs.realpathSync(dir)!==dir)throw Error('Linked project artifact folder');
 }
 return dir;
}
function authorDirectory(root,profile,slug='1601'){
 if(!/^[a-z0-9][a-z0-9-]*$/.test(profile))throw Error('Invalid model profile');
 const project=models.locations(root).find(item=>item.name===slug);
 if(!project)throw Error('请先登记模型所属项目 '+slug);
 return fs.mkdtempSync(path.join(folder(project,['archives','model-work',profile]),'draft-'));
}
function previewDirectory(root,name){
 const project=models.registered(root).find(item=>item.name==='1601'&&item.manifest);
 // A copied verification checkout has its own project and local static server.
 if(!project||project.directory.startsWith(root+path.sep)||process.env.FURNISH_VERIFY_ROOT)return path.join(root,'output',name);
 return folder(project,['assets','previews','generated',name]);
}
function archivedInput(root,file){
 const source=path.relative(root,path.resolve(root,file)).split(path.sep).join('/');
 if(!/^(verification\.noindex|output)\//.test(source))throw Error('Expected a verification or preview path');
 const hits=[];
 for(const project of models.locations(root)){
  const dir=path.join(project.directory,'archives');
  if(!fs.existsSync(dir)||fs.realpathSync(dir)!==dir)continue;
  for(const name of fs.readdirSync(dir).filter(x=>/^model-work-\d{8}$/.test(x))){
   const index=path.join(dir,name,'index.json');
   if(!fs.existsSync(index)||fs.realpathSync(index)!==index)continue;
   for(const entry of JSON.parse(fs.readFileSync(index,'utf8')))if(entry.source===source){
    if(!/^(archives\/(model-work-|validation\/scenes-)|assets\/previews\/local-)\d{8}\//.test(entry.dest)||
       entry.dest.split(/[\\/]/).some(part=>part==='..'||!part)||!Number.isSafeInteger(entry.size)||entry.size<1)
     throw Error('Unsafe archive record');
    const target=path.resolve(project.directory,entry.dest);
    if(!target.startsWith(project.directory+path.sep)||fs.realpathSync(target)!==target||!fs.statSync(target).isFile())throw Error('Unsafe archive path');
    hits.push({...entry,target});
   }
  }
 }
 if(hits.length!==1)throw Error('Missing or ambiguous project archive: '+source);
 const entry=hits[0],raw=fs.readFileSync(entry.target);
 const data=entry.target.endsWith('.zst')?zlib.zstdDecompressSync(raw,{maxOutputLength:entry.size}):raw;
 if(data.length!==entry.size||crypto.createHash('sha256').update(data).digest('hex')!==entry.sha256)throw Error('Project archive integrity mismatch: '+source);
 return data;
}
function readInput(root,file){
 file=path.resolve(root,file);
 return fs.existsSync(file)?fs.readFileSync(file):archivedInput(root,file);
}
module.exports={authorDirectory,previewDirectory,readInput,archivedInput};
if(require.main===module){
 const root=path.resolve(__dirname,'../..'),[action,file]=process.argv.slice(2);
 if(action==='project')process.stdout.write(models.projectPath(root,'projects/'+file+'/'));
 else if(action==='read')process.stdout.write(readInput(root,file));
 else throw Error('Expected project or read');
}
