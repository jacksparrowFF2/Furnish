/* Portable asset metadata derived from production rules and the verification inventory. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),P=require('../../src/core/product-rules.js'),C=require('../../src/data/catalog.js');
const projectPaths=require('../project-models.cjs');
const physical=f=>projectPaths.documentPath(root,f);
const {validateCapture}=require('../../src/core/mcp-core.js');
const docs={'pet-bowl':'PET-SUPPLIES.md','litter-bag':'PET-SUPPLIES.md',
 'cat-tower':'CAT-TOWER-JD-10141711472484.md',
 'fan-x231':'FAN-AIRMATE-FA18-X231.md',
 'chair-vihals':'CHAIR-IKEA-VIHALS.md',
 'chair-s05118':'CHAIR-YESWOOD-S05118.md','sofa-bed':'SOFA-BED-YESWOOD-Y107H03.md',se2:'BATH-HEATER-AOPU-SE2.md',y52y09:'BOOKCASE-YESWOOD-Y52Y09.md',fridge:'FRIDGE-BLENDER-MOTION.md',dishwasher:'DISHWASHER-BLENDER-FOLD.md',hood:'HOOD-BLENDER-MOTION.md',washer:'WASHER-BLENDER-MOTION.md','washer-tg10k60w':'WASHER-LITTLESWAN-TG10K60W.md','side-table':'SIDE-TABLE-TMALL-635382906309.md',armchair:'ARMCHAIR-YESWOOD-TMALL-1013742104698.md','armchair-berlin':'ARMCHAIR-YESWOOD-BERLIN.md','stack-stool':'STACK-STOOL-CITYLONG-370.md','corner-bookcase':'CORNER-BOOKCASE-YESWOOD-Y00Y06.md','corner-bookcase-580':'CORNER-BOOKCASE-YESWOOD-Y00Y06058.md'
};
docs['hood-03']='HOOD-FOTILE-03-JCD10TA.md';
docs['crank-hotata-y024-2m']=docs['drying-rack-hotata-y024']=docs['drying-rack-hotata-y024-2m']='DRYING-RACK-HOTATA-Y024.md';
docs['downlight-labot-ip65']='DOWNLIGHT-LABOT-IP65.md';
docs['bed-yeswood-y83b33']='BED-YESWOOD-Y83B33.md';
docs['mattress-y83b33']=docs['pillow-y83b33']=docs['duvet-y83b33']='BED-YESWOOD-Y83B33.md';
docs['bed-yeswood-y17b02']=docs['mattress-y17b02']=docs['duvet-y17b02']='BED-YESWOOD-Y17B02.md';
docs['pillow-atour-pro4']='PILLOW-ATOUR-PRO4.md';
docs['desk-dl09-max']='DESK-DL09-MAX.md';
docs['desk-lamp-mijia-pro']='DESK-LAMP-MIJIA-PRO.md';
docs['filter-xiaoyuer-dbp10']='FILTER-DBP10.md';
docs['switch-tplink-sg1008d']='SWITCH-SG1008D.md';
docs['router-xiaomi-ra80']='ROUTER-RA80.md';
docs['night-light-mijia-4']='NIGHT-LIGHT-MIJIA-4.md';
docs['acwall-midea-mxc3p']='ACWALL-MIDEA-MXC3P.md';
docs['curtain-mijia-3-motor']='CURTAIN-MIJIA-3.md';
docs['curtain-mijia-3-pro-motor']='CURTAIN-MIJIA-3-PRO.md';
docs['track-socket-bull-gb50k']='TRACK-SOCKET-BULL-GB50K.md';
docs['toshiba-d232']='OVEN-TOSHIBA-D232.md';
const balcony=new Set(['mijia-xhqb10mj103','haier-ec8fa','panasonic-ni-m150np-p']);
for(const id of balcony)docs[id]='BALCONY-APPLIANCES-24.md';
docs['panel-bull-g12']='PANEL-BULL-G12.md';docs['panel-xiaomi-switch2']='PANEL-XIAOMI-SWITCH2.md';
docs['panel-xiaomi-screen']='PANEL-XIAOMI-SCREEN.md';
docs['panel-xiaomi-wireless']='PANEL-XIAOMI-WIRELESS.md';
const supplies=require('./storage-supply-specs.json');for(const id of Object.keys(supplies))docs[id]='STORAGE-CABINET-2400.md';
const garments=require('./garment-photo-specs.json');for(const id of Object.keys(garments))docs[id]='GARMENT-PHOTO-CARDS.md';
docs['storage-bin-shallow-large']='STORAGE-BINS-LANJIAOLUO.md';
docs['storage-bin-deep-medium']='STORAGE-BINS-LANJIAOLUO.md';
docs['storage-bin-deep-large']='STORAGE-BINS-LANJIAOLUO.md';
docs['storage-bin-deeper-medium']='STORAGE-BINS-LANJIAOLUO.md';
docs['storage-bin-deeper-large']='STORAGE-BINS-LANJIAOLUO.md';
docs['storage-bin-ultradeep-medium']='STORAGE-BINS-LANJIAOLUO.md';
docs['storage-bin-ultradeep-large']='STORAGE-BINS-LANJIAOLUO.md';
docs['toolbox-jiabangshou-390']='TOOLBOX-JIABANGSHOU-390.md';
docs['trolley-ikea-raskog-large']='TROLLEY-IKEA-RASKOG-LARGE.md';
docs['cat-food-2kg']='CAT-FOOD-2KG.md';
docs['beverage-can-330']=docs['beverage-can-500']='BEVERAGE-CANS.md';
for(const id of Object.keys(require('./mijia-ceiling-light-specs.json')))docs[id]='MIJIA-CEILING-LIGHTS.md';
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(physical(f))).digest('hex');
const textHash=f=>crypto.createHash('sha256').update(fs.readFileSync(physical(f),'utf8').replace(/\r\n/g,'\n')).digest('hex');
const rel=f=>projectPaths.logicalPath(root,f);
function referenceFile(directory,entry){
 if(typeof entry.path!=='string'||!entry.path.startsWith('references/')||entry.path.includes('\\')||entry.path.split('/').some(p=>!p||p==='.'||p==='..'))throw Error('Invalid reference path');
 const file=path.resolve(directory,entry.path),boundary=path.resolve(directory)+path.sep;
 if(!file.startsWith(boundary))throw Error('Reference escapes product directory');
 if(!/^[a-f0-9]{64}$/.test(entry.sha256)||!fs.existsSync(file)||!fs.statSync(file).isFile())throw Error('Missing or invalid reference: '+entry.path);
 if(entry.normalization!==undefined&&entry.normalization!=='utf8-lf')throw Error('Unknown reference normalization');
 const raw=fs.readFileSync(file),data=entry.normalization==='utf8-lf'?Buffer.from(raw.toString('utf8').replace(/\r\n/g,'\n')):raw;
 if(data.length!==entry.bytes||crypto.createHash('sha256').update(data).digest('hex')!==entry.sha256)throw Error('Reference hash mismatch: '+entry.path);
 return file;
}
function dossiers(){
 const products=[];
 for(const entry of fs.readdirSync(physical('projects/1601/assets/models'),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
  if(!entry.isDirectory())continue;
  const directory=physical('projects/1601/assets/models/'+entry.name),file=path.join(directory,'asset.json');if(!fs.existsSync(file))continue;
  const product=JSON.parse(fs.readFileSync(file,'utf8'));
  if(product.format!==1||product.id!==entry.name||!Array.isArray(product.references)||!Array.isArray(product.types)||!Array.isArray(product.missingReferences))throw Error('Invalid product dossier: '+entry.name);
  const paths=new Set();for(const r of [...product.references,...(product.supportingFiles||[])]){referenceFile(directory,r);if(paths.has(r.path))throw Error('Duplicate reference: '+r.path);paths.add(r.path);}
  if(product.productCaptures!==undefined){
   if(!Array.isArray(product.productCaptures)||!Array.isArray(product.sourceLinks))throw Error('Invalid product captures: '+entry.name);
   for(const row of product.productCaptures){
    validateCapture(row.capture,row.sourceUrl,row.capturedOn);
    if(!product.sourceLinks.includes(row.sourceUrl)||row.image&&!product.references.some(r=>r.path===row.image))throw Error('Unlisted product capture source: '+entry.name);
   }
  }
  for(const f of [product.document,...(product.validation||[])].filter(Boolean)){
   if(path.isAbsolute(f)||f.includes('\\')||f.split('/').includes('..')||!fs.existsSync(physical(f)))throw Error('Invalid dossier link: '+f);
  }
  function inspect(dir){if(!fs.existsSync(dir))return;for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())inspect(f);else if(/\.(?:png|jpe?g|webp|avif)$/i.test(e.name)&&!paths.has(path.relative(directory,f).split(path.sep).join('/')))throw Error('Unlisted reference image: '+f);}}
  inspect(path.join(directory,'references'));
  products.push({...product,manifest:rel(file),readme:rel(path.join(directory,'README.md'))});
 }
 return products;
}
function build(){
 const profiles=require('./model-profiles.cjs').profiles(),assets=profiles.filter(p=>p.asset),models=[];
 for(const p of assets){
  const runtime=require(physical(p.asset.runtime));if(hash(p.asset.glb)!==runtime.sourceSha256)throw Error('Source mismatch: '+p.id);
  const current=new Set([p.asset.blend,p.asset.glb]),files=[];
  function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory())walk(file);else if(/\.(blend|glb)$/i.test(e.name)){const filePath=rel(file);files.push({path:filePath,role:current.has(filePath)?'published-source':e.name==='material-studio.blend'?'material-studio':'retained-other',sha256:hash(filePath),bytes:fs.statSync(file).size});}}}
  walk(supplies[p.id]?path.dirname(path.dirname(physical(p.asset.glb))):physical('projects/1601/assets/models/'+p.id));
  const modelModule=P.curtainMotor(p.fixture)?'window-covering':P.definition(p.fixture)?.solidModel?.module,constructor=modelModule?'src/render/'+modelModule+'-model.js':null;
  const author=p.id==='curtain-mijia-3-motor'?'scripts/blender-model-curtain-mijia-3-pro-motor.py':balcony.has(p.id)?'scripts/blender-model-balcony-appliance.py':['mattress-y83b33','pillow-y83b33','duvet-y83b33','mattress-y17b02','duvet-y17b02'].includes(p.id)?'scripts/blender-model-y83b33-bedding.py':p.id.startsWith('mijia-ceiling-')?'scripts/blender-model-mijia-ceiling.py':garments[p.id]?'scripts/blender-model-garment-photos.py':['beverage-can-330','beverage-can-500'].includes(p.id)?'scripts/blender-model-beverage-can-printed.py':p.id==='cat-food-2kg'?'scripts/blender-model-cat-food-2kg.py':supplies[p.id]?'scripts/blender-model-storage-supply.py':['pet-bowl','litter-bag'].includes(p.id)?'scripts/blender-model-pet-supplies.py':'scripts/blender-model-'+(p.id.startsWith('washer')?'washer':p.id==='hood-03'?'hood':p.id==='corner-bookcase-580'?'corner-bookcase':p.id==='drying-rack-hotata-y024-2m'?'drying-rack-hotata-y024':p.id)+'.py';
  models.push({profile:p.id,type:p.type,name:p.fixture.name,sizeMm:p.id==='curtain-mijia-3-motor'?[runtime.sizeMm[0],runtime.sizeMm[2],runtime.sizeMm[1]]:[p.fixture.w,p.fixture.d,p.fixture.h],parts:p.asset.parts,runtimeVersion:runtime.version,runtime:{path:p.asset.runtime,sha256:textHash(p.asset.runtime),normalization:'utf8-lf'},sourceSha256:runtime.sourceSha256,current:{blend:p.asset.blend,glb:p.asset.glb},document:'docs/'+docs[p.id],constructor:constructor&&fs.existsSync(path.join(root,constructor))?constructor:null,author:fs.existsSync(path.join(root,author))?author:null,files:files.sort((a,b)=>a.path.localeCompare(b.path))});
 }
 const catalog=C.library.flatMap(c=>c.items.map(i=>({category:c.cat,type:i[0],name:i[1],w:i[2],d:i[3],h:i[6]??P.height({type:i[0]}),module:P.definition(i[0])?.solidModel?.module||'index-inline'})));
 const parametric=profiles.filter(p=>!p.asset).map(p=>({id:p.id,type:p.type,name:p.fixture.name,module:P.definition(p.fixture)?.solidModel?.module||'index-inline'}));
 for(const m of models)for(const file of [m.current.blend,m.current.glb,m.runtime.path,m.document,m.constructor,m.author].filter(Boolean))if(!fs.existsSync(physical(file)))throw Error('Missing asset dependency: '+file);
 const products=dossiers();
 // A hosted accessory is verified through its host geometry, so its asset
 // should be indexed without inventing a standalone furniture fixture.
 for(const product of products.filter(p=>p.publishedAccessory)){
  const {blend,glb,runtime:runtimePath,constructor,author}=product.publishedAccessory;
  for(const file of [blend,glb,runtimePath,constructor,author]){
   if(typeof file!=='string'||path.isAbsolute(file)||file.includes('\\')||file.split('/').includes('..')||!fs.statSync(physical(file)).isFile())throw Error('Invalid accessory asset path: '+file);
  }
  const runtime=require(physical(runtimePath));
  if(runtime.id!==product.id||hash(glb)!==runtime.sourceSha256)throw Error('Accessory source mismatch: '+product.id);
  const [w,h,d]=runtime.sizeMm;
  models.push({profile:product.id,type:null,name:product.name,sizeMm:[w,d,h],parts:runtime.parts.map(p=>p.name),runtimeVersion:runtime.version,runtime:{path:runtimePath,sha256:textHash(runtimePath),normalization:'utf8-lf'},sourceSha256:runtime.sourceSha256,current:{blend,glb},document:product.document,constructor,author,files:[blend,glb].map(file=>({path:file,role:'published-source',sha256:hash(file),bytes:fs.statSync(physical(file)).size}))});
 }
 for(const m of models){const product=products.find(p=>p.id===m.profile);if(!product)throw Error('Missing product dossier: '+m.profile);m.dossier=product.manifest;m.references=product.references.map(r=>'projects/1601/assets/models/'+m.profile+'/'+r.path);}
 return {format:2,description:'Generated repository index; paths relative to repository root. This is metadata, not the application loading manifest.',counts:{blenderModels:models.length,parametricVerificationConfigurations:parametric.length,verificationConfigurations:profiles.length,catalogEntries:catalog.length,catalogTypes:new Set(catalog.map(i=>i.type)).size,productDossiers:products.length,referenceImages:products.reduce((n,p)=>n+p.references.length,0),missingReferences:products.reduce((n,p)=>n+p.missingReferences.length,0)},models,products,parametric,catalog};
}
module.exports={build,docs,dossiers,referenceFile};
