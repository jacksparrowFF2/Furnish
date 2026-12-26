'use strict';
const fs=require('node:fs'),path=require('node:path');
const models=require('../project-models.cjs');
const checkout=path.resolve(__dirname,'../..');

// Resolve at the caller's checkout, including an isolated checkout's own registration.
function input(relative,root=checkout){
 return models.projectPath(root,relative.split(path.sep).join('/'));
}
function copyInput(source,target,name){
 if(name!=='projects/1601/assets'){
  fs.cpSync(input(name,source),path.join(target,name),{recursive:true});
  return;
 }
 // Older fixtures used to copy the entire model library, including previews.
 const project=models.registered(source).find(p=>p.name==='1601');
 if(!project?.manifest)throw Error('此验证需要登记 1601 项目的模型清单');
 const entries=['project.json','assets/runtime',...project.references.map(file=>file.slice('projects/1601/'.length))];
 if(project.lighting)entries.push('assets/lighting.json');
 for(const entry of entries){
  const dest=path.join(target,'projects',project.name,entry);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.cpSync(path.join(project.directory,entry),dest,{recursive:true,mode:fs.constants.COPYFILE_FICLONE});
 }
 models.offline(target,{config:{}});
}
module.exports={input,copyInput};
