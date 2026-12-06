/* Package a single layout with the production 3D renderer for direct offline opening. */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const P=require('../src/core/project-core.js');
const {zipArchive}=require('./zip-archive.cjs');
const projectModels=require('./project-models.cjs');
const root=path.resolve(__dirname,'..');
const template=path.join(root,'templates/interactive-demo');
const sceneFields=[
 'plan','architecture','furniture','rooms','demolished','open','ceilingHeight','ceilings',
 'furnitureDatum','scene3d','drawing','style','styleAppearance','objectLayers',
 'wallFinishes','floorFinishes','wallTiling','tileGrout'
];

function snapshot(input){
 const workspace=input?.format==='furnish-workspace'?input.workspace:null;
 const project=input?.format==='furnish-project'?P.unpack(input):null;
 const planId=workspace?.planId??project?.planId??input?.plan?.id;
 const work=workspace?.work?.[planId]??project?.current??input?.work;
 if(typeof planId!=='string'||!work||work.plan!==undefined&&work.plan!==planId||!Array.isArray(work.furniture)){
  throw Error('请选择含当前方案的 Furnish 工作区、完整项目或当前方案快照');
 }
 const design=workspace?.designs?.find(d=>d.id===workspace.activeDesigns?.[planId]);
 const title=design?.name??input.activeDesign?.name??project?.name??input.plan?.name??work.architecture?.draft?.name??planId;
 const layout=Object.fromEntries(sceneFields.filter(field=>work[field]!==undefined).map(field=>[field,work[field]]));
 layout.plan=planId;
 if(layout.architecture){
  const trimDraft=({sourceDXF,sourceGeometry,sourceLayers,...draft})=>draft;
  const {draft,phase,baseline}=layout.architecture;
  layout.architecture={draft:trimDraft(draft),phase};
  if(baseline)layout.architecture.baseline=trimDraft(baseline);
 }
 layout.furniture=work.furniture.map(({purchaseNote,purchaseStatus,price,referencePrice,priceDate,sourceUrl,...furniture})=>furniture);
 P.validateWork(layout);
 P.validatePlanWork(require('../src/data/plans.js').find(plan=>plan.id===planId),layout);
 return {title,work:layout};
}

function bundle(input){
 const scene=snapshot(input);
 const source=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const html=fs.readFileSync(path.join(template,'index.html'),'utf8');
 const offline=source.match(/<script type="importmap">[\s\S]*?<\/script>\s*<script type="module">[\s\S]*?<\/script>/)?.[0];
 if(!offline)throw Error('找不到生产三维模块');
 const project=projectModels.registered(root).find(project=>project.planId===scene.work.plan);
 const assets=project?.assets.map(asset=>asset.path)||[];
 const extraScripts=new Set(['src/ui/observation-layers.js','vendor/three-r160/smaa.offline.js']);
 const scripts=Array.from(source.matchAll(/<script src="([^"]+)"><\/script>/g),match=>match[1]).filter(file=>
  /^(src\/(core|data|render)\/)/.test(file)||extraScripts.has(file));
 const sources=[...scripts,...assets].map(file=>'<script src="'+file+'"></script>').join('\n');
 const lighting=JSON.stringify(project?.lighting?.data??null).replace(/</g,'\\u003c');
 const scope='<script>globalThis.FurnishModelAssets={hasProject:()=>'+String(!!project?.manifest)+',lightingFor:()=>'+lighting+'};</script>\n';
 const runtime=scope+sources+'\n<script src="viewer.js"></script>\n'+offline;
 const files=[
  ...scripts,...assets,
  'src/render/indoor-daylight-worker.js','styles/app.css','assets/materials/floors','LICENSE',
  'vendor/three-r160/LICENSE','vendor/three-r160/SMAA-LICENSE.txt'
 ];
 const generated=new Map([
  ['demo-data.js','const FurnishDemo = JSON.parse('+JSON.stringify(JSON.stringify(scene))+');\nglobalThis.FurnishDemo = FurnishDemo;\n'],
  ['index.html',html.replace('<!-- FURNISH_DEMO_RUNTIME -->',()=>runtime)]
 ]);
 const copies=new Map(Array.from(new Set(files),file=>[file,projectModels.projectPath(root,file)]));
 for(const file of ['viewer.js','demo.css'])copies.set(file,path.join(template,file));
 return {copies,generated};
}

function build(input,out){
 const {copies,generated}=bundle(input),target=path.resolve(out);
 fs.mkdirSync(path.dirname(target),{recursive:true});
 fs.mkdirSync(target);
 for(const [name,file] of copies)fs.cpSync(file,path.join(target,name),{recursive:true});
 for(const [name,html] of generated)fs.writeFileSync(path.join(target,name),html);
 return target;
}

function* zipEntries(name,file){
 const stat=fs.lstatSync(file);
 if(stat.isDirectory()){
  for(const entry of fs.readdirSync(file).sort()){
   if(!entry.startsWith('.'))yield* zipEntries(name+'/'+entry,path.join(file,entry));
  }
 }else if(stat.isFile())yield ['Furnish-demo/'+name,fs.readFileSync(file)];
 else throw Error('演示资产必须是普通文件或目录：'+name);
}
function buildZip(input){
 const {copies,generated}=bundle(input);
 function* entries(){
  for(const [name,file] of copies)yield* zipEntries(name,file);
  for(const [name,contents] of generated)yield ['Furnish-demo/'+name,contents];
 }
 return zipArchive(entries(),{compress:true});
}

if(require.main===module){
 try{
  const [input,out,...rest]=process.argv.slice(2);
  if(!input||!out||rest.length)throw Error('用法：node scripts/export-interactive-demo.cjs <方案文件.json> <新的输出目录>');
  console.log(build(JSON.parse(fs.readFileSync(input,'utf8')),out));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={build,buildZip,snapshot};
