'use strict';

const fs=require('node:fs');
const path=require('node:path');

const projectName=/^[a-z0-9][a-z0-9_-]*$/i;
const assetName=/^Furnish\w+$/;
const assetFile=/^(?:[a-z0-9-]+-blender-asset|archived-product-prices)\.js$/;
const referenceFile=/^assets\/models\/[a-z0-9-]+\/references\/[a-z0-9-]+\.(?:jpg|png)$/;

function registered(root){
 const projects=path.join(root,'projects');
 if(!fs.existsSync(projects))return [];
 if(fs.lstatSync(projects).isSymbolicLink())throw Error('Linked project directory');
 const result=[],plans=new Set();
 for(const entry of fs.readdirSync(projects,{withFileTypes:true})){
  if(!entry.isDirectory()||!projectName.test(entry.name))continue;
  const dir=path.join(projects,entry.name),file=path.join(dir,'project.json');
  if(!fs.existsSync(file))continue;
  if(!regular(dir,file))throw Error('Invalid project registration: '+entry.name);
  const {format,planId,modelManifest}=JSON.parse(fs.readFileSync(file,'utf8'));
  if(format!==1||typeof planId!=='string'||!planId||plans.has(planId))throw Error('Invalid or repeated project: '+entry.name);
  plans.add(planId);
  if(modelManifest===undefined)continue;
  if(modelManifest!=='assets/runtime/manifest.json')throw Error('Invalid model manifest path: '+entry.name);
  const manifest=path.join(dir,modelManifest);
  if(!regular(dir,manifest))throw Error('Missing or linked model manifest: '+entry.name);
  const model=JSON.parse(fs.readFileSync(manifest,'utf8'));
  if(model.format!==1||!model.assets||typeof model.assets!=='object'||Array.isArray(model.assets))throw Error('Invalid model manifest: '+entry.name);
  const names=new Set();
  const assets=Object.entries(model.assets).map(([name,filename])=>{
   if(!assetName.test(name)||typeof filename!=='string'||!assetFile.test(filename)||names.has(filename))throw Error('Invalid or repeated runtime model: '+entry.name);
   names.add(filename);
   return {name,path:`projects/${entry.name}/assets/runtime/${filename}`};
  });
  const references=model.references??[];
  if(!Array.isArray(references)||references.some(file=>typeof file!=='string'||!referenceFile.test(file)))throw Error('Invalid model reference: '+entry.name);
  result.push({planId,name:entry.name,assets,references:references.map(file=>`projects/${entry.name}/${file}`),manifest,file});
 }
 return result;
}

function regular(root,file){
 const relative=path.relative(root,file);
 if(!relative||path.isAbsolute(relative)||relative==='..'||relative.startsWith('..'+path.sep))return false;
 let current=root;
 for(const segment of relative.split(path.sep)){
  current=path.join(current,segment);
  const stat=fs.lstatSync(current,{throwIfNoEntry:false});
  if(!stat||stat.isSymbolicLink())return false;
  if(current===file)return stat.isFile();
  if(!stat.isDirectory())return false;
 }
 return false;
}

const browser=root=>registered(root).map(({planId,assets,references})=>({planId,assets,...(references.length?{references}:{})}));

function offline(root){
 const data=browser(root),file=path.join(root,'projects/offline-models.js');
 if(!data.length)return null;
 const source='globalThis.FurnishOfflineModelProjects = '+JSON.stringify(data,null,2)+';\n';
 fs.writeFileSync(file,source);
 return file;
}

function readLocal(root,filename){
 const matches=registered(root).flatMap(({assets})=>assets).filter(asset=>path.posix.basename(asset.path)===filename);
 if(matches.length!==1)return null;
 const file=path.join(root,matches[0].path);
 return regular(root,file)?require(file):null;
}

if(require.main===module){
 const file=offline(path.resolve(__dirname,'..'));
 if(file)console.log(file);
}

module.exports={registered,browser,offline,regular,readLocal};
