'use strict';

const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');

const projectName=/^[a-z0-9][a-z0-9_-]*$/i;
const assetName=/^Furnish\w+$/;
const assetFile=/^(?:[a-z0-9-]+-blender-asset|archived-product-prices)\.js$/;
const referenceFile=/^assets\/models\/[a-z0-9-]+\/references\/[a-z0-9-]+\.(?:jpg|png)$/;

const configPath=root=>path.join(root,'.local','storage.json');
const validationSettings=new Map();
function settings(root){
 const file=configPath(root);
 if(!fs.existsSync(file))return {};
 if(!regular(root,file))throw Error('无效的本机保存配置');
 return JSON.parse(fs.readFileSync(file,'utf8'));
}
function withSettings(root,config,run){
 const previous=validationSettings.get(root);
 validationSettings.set(root,config);
 try{return run();}finally{if(previous)validationSettings.set(root,previous);else validationSettings.delete(root);}
}
const diskName=value=>typeof value==='string'&&value.length>0&&!/[<>:"/\\|?*\u0000-\u001f\u007f]/.test(value)&&
 !/^[.]|[ .]$|^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:[.]|$)/i.test(value);
function workspaceFile(directory){
 const manifest=path.join(directory,'project.json');
 return fs.existsSync(manifest)?describe(directory).workspace:path.join(directory,'workspace.furnish.json');
}
function describe(directory){
 const real=fs.realpathSync(directory),folderName=path.basename(real),file=path.join(real,'project.json');
 if(!regular(real,file))throw Error('请选择含 project.json 的项目目录');
 const data=JSON.parse(fs.readFileSync(file,'utf8'));
 if(data.format!==1||typeof data.planId!=='string'||!data.planId||data.slug!==undefined&&
  (typeof data.slug!=='string'||!projectName.test(data.slug)))throw Error('无效的项目登记文件：'+folderName);
 const name=data.slug??(projectName.test(folderName)?folderName:'project-'+createHash('sha256').update(data.planId).digest('hex').slice(0,16));
 const workspaceName=data.workspaceFile??'workspace.furnish.json';
 if(!diskName(workspaceName)||!workspaceName.endsWith('.furnish.json'))throw Error('无效的项目工作区文件名：'+folderName);
 const label=typeof data.displayName==='string'&&data.displayName.trim()||folderName;
 return {name,label,planId:data.planId,directory:real,file,data,workspace:path.join(real,workspaceName)};
}
function locations(root,config=settings(root)){
 const projects=path.join(root,'projects');
 const plans=new Map();
 if(fs.existsSync(projects)){
  if(fs.lstatSync(projects).isSymbolicLink())throw Error('Linked project directory');
  for(const entry of fs.readdirSync(projects,{withFileTypes:true})){
   const directory=path.join(projects,entry.name);
   if(!entry.isDirectory()||entry.name.startsWith('.')||!fs.existsSync(path.join(directory,'project.json')))continue;
   const project=describe(directory);
   if(plans.has(project.planId))throw Error('重复登记的户型：'+project.name);
   plans.set(project.planId,project);
  }
 }
 for(const [planId,directory] of Object.entries(config.projects??{})){
  if(typeof directory!=='string'||!path.isAbsolute(directory))throw Error('无效的外部项目目录');
  if(!fs.existsSync(directory))continue;
  const project=describe(directory);
  if(project.planId!==planId)throw Error('外部项目身份已改变：'+project.name);
  plans.set(planId,project);
 }
 const result=[...plans.values()];
 if(new Set(result.map(project=>project.name.toLowerCase())).size!==result.length)throw Error('项目目录名称重复');
 return result;
}
function registered(root,config){
 return locations(root,config).map(project=>{
  const {name,directory,data}=project;
  const {modelManifest,lightingConfig}=data;
  const lighting=lightingConfig!==undefined?readLighting(directory,lightingConfig):null;
  if(modelManifest===undefined)return {...project,assets:[],references:[],lighting};
  if(modelManifest!=='assets/runtime/manifest.json')throw Error('Invalid model manifest path: '+name);
  const manifest=path.join(directory,modelManifest);
  if(!regular(directory,manifest))throw Error('Missing or linked model manifest: '+name);
  const model=JSON.parse(fs.readFileSync(manifest,'utf8'));
  if(model.format!==1||!model.assets||typeof model.assets!=='object'||Array.isArray(model.assets))throw Error('Invalid model manifest: '+name);
  const names=new Set();
  const assets=Object.entries(model.assets).map(([global,filename])=>{
   if(!assetName.test(global)||typeof filename!=='string'||!assetFile.test(filename)||names.has(filename))throw Error('Invalid or repeated runtime model: '+name);
   names.add(filename);
   return {name:global,path:`projects/${name}/assets/runtime/${filename}`};
  });
  const references=model.references??[];
  if(!Array.isArray(references)||references.some(file=>typeof file!=='string'||!referenceFile.test(file)))throw Error('Invalid model reference: '+name);
  return {...project,assets,references:references.map(file=>`projects/${name}/${file}`),manifest,lighting};
 });
}

function readLighting(directory,relative){
 const file=path.join(directory,'assets/lighting.json');
 if(relative!=='assets/lighting.json'||!regular(directory,file)||fs.statSync(file).size>65536)throw Error('无效的项目光照配置路径');
 const data=JSON.parse(fs.readFileSync(file,'utf8'));
 const id=value=>typeof value==='string'&&/^[-\w:.]{1,120}$/.test(value);
 const ids=value=>Array.isArray(value)&&value.length<=64&&value.every(id);
 const {daylight,bloom}=data;
 if(data.format!==1||data.satinFloor!==undefined&&!ids(data.satinFloor)||
  data.paint!==undefined&&(typeof data.paint!=='string'||!/^#[\da-f]{6}$/i.test(data.paint))||
  daylight!==undefined&&(!daylight||![daylight.livingRooms,daylight.finishRooms,daylight.bedrooms,daylight.bays,daylight.throwPillowIds].every(ids)||
  daylight.livingRooms.length!==3||daylight.throwPillowIds.length!==2||
  ![daylight.entryRoom,daylight.kitchenRoom,daylight.sideboardId,daylight.counterApplianceId,daylight.coffeeTableId,daylight.coffeeTrayId].every(id)||
  !Number.isFinite(daylight.entryFalloff)||daylight.entryFalloff<=0||daylight.entryFalloff>10000||
  !Array.isArray(daylight.apertures)||daylight.apertures.length>7||daylight.apertures.some(row=>!Array.isArray(row)||row.length!==3||!id(row[0])||!id(row[1])||!ids(row[2])))||
  bloom!==undefined&&(!bloom||bloom.ceiling!==undefined&&!id(bloom.ceiling)||bloom.sideboard!==undefined&&!id(bloom.sideboard)||
   bloom.fixtures!==undefined&&!ids(bloom.fixtures)))throw Error('无效的项目光照配置');
 // Version 1 files can still contain the old per-project capability switches.
 delete data.viewportEffects;
 delete data.reflectPaint;
 return {file,data};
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

const localPath=(project,resource)=>path.join(project.directory,...resource.split('/').slice(2));
function projectPath(root,relative){
 const match=/^projects\/([^/]+)\/(.*)$/.exec(relative);
 if(!match)return path.resolve(root,relative);
 const project=locations(root).find(item=>item.name===match[1]);
 return project?path.resolve(project.directory,match[2]):path.resolve(root,relative);
}
function logicalPath(root,file){
 const target=path.resolve(file);
 const project=locations(root).find(item=>target.startsWith(item.directory+path.sep));
 return (project?'projects/'+project.name+'/'+path.relative(project.directory,target):path.relative(root,target)).split(path.sep).join('/');
}
function documentPath(root,relative){
 const direct=projectPath(root,relative);
 if(fs.existsSync(direct)||!relative.startsWith('docs/'))return direct;
 for(const project of locations(root)){
  const index=path.join(project.directory,'archives/repository-private-files.json');
  if(!regular(project.directory,index))continue;
  const prefix='projects/'+project.name+'/';
  const match=JSON.parse(fs.readFileSync(index,'utf8')).find(item=>relative===item.source||relative.startsWith(item.source+'/'));
  if(match?.archive.startsWith(prefix))return projectPath(root,match.archive+relative.slice(match.source.length));
 }
 return direct;
}
const browser=root=>registered(root).filter(p=>p.manifest||p.lighting).map(({planId,assets,references,lighting})=>({planId,assets,...(references.length?{references}:{}),...(lighting?{lighting:lighting.data}:{})}));

function resource(root,request){
 const name=request.split('/')[1];
 const project=registered(root).find(p=>p.name===name);
 if(!project||!project.references.includes(request)&&!project.assets.some(asset=>asset.path===request))return null;
 const file=localPath(project,request);
 return regular(project.directory,file)?file:null;
}

function offline(root,{config,write=fs.writeFileSync}={}){
 const data=registered(root,config).filter(p=>p.manifest||p.lighting).map(project=>{
  const fileUrl=resource=>pathToFileURL(localPath(project,resource)).href;
  const entry={planId:project.planId,assets:project.assets.map(asset=>({...asset,url:fileUrl(asset.path)})),
   references:project.references,referencesOffline:Object.fromEntries(project.references.map(resource=>[resource,fileUrl(resource)]))};
  if(project.lighting){
   const script=path.join(project.directory,'assets/lighting.offline.js');
   write(script,'globalThis.FurnishOfflineLighting = '+JSON.stringify(project.lighting.data)+';\n');
   entry.lightingOffline=pathToFileURL(script).href;
  }
  return entry;
 }),file=path.join(root,'projects/offline-models.js');
 if(!data.length)return null;
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const source='globalThis.FurnishOfflineModelProjects = '+JSON.stringify(data,null,2)+';\n';
 write(file,source);
 return file;
}

function readLocal(root,filename){
 const config=validationSettings.get(root)??settings(root);
 const matches=registered(root,config).flatMap(project=>project.assets.filter(asset=>path.posix.basename(asset.path)===filename)
  .map(asset=>({project,file:localPath(project,asset.path)})));
 const match=matches.find(({project})=>project.directory===config.directory)??(matches.length===1?matches[0]:null);
 if(!match)return null;
 const {file,project}=match;
 return regular(project.directory,file)?require(file):null;
}

if(require.main===module){
 const file=offline(path.resolve(__dirname,'..'));
 if(file)console.log(file);
}

module.exports={diskName,workspaceFile,settings,withSettings,configPath,describe,locations,registered,browser,offline,regular,readLocal,localPath,projectPath,logicalPath,documentPath,resource};
