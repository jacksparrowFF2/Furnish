/* Offline asset publication, isolated background Blender; no web execution endpoint. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const projectPaths=require('./project-models.cjs');
const root=path.resolve(__dirname,'..'),supplies=require('./lib/storage-supply-specs.json');
const ceilingLights=require('./lib/mijia-ceiling-light-specs.json');
const countertopAssets=require('./lib/kitchen-countertop-assets.json');
async function main(args=process.argv.slice(2)){
 const author=/^author-([a-z0-9-]+)$/.exec(args[0]||'');
 if(author&&(!args[1]||args[1].startsWith('--project='))){
  if(!Object.hasOwn(require('./lib/model-profiles.cjs').assetTypes,author[1]))throw Error('Unknown author profile');
  const slug=args[1]?.slice('--project='.length);
  args=[args[0],require('./lib/project-artifacts.cjs').authorDirectory(root,author[1],slug)];
 }
 if(/^(author|publish)-panel-xiaomi-switch2$/.test(args[0]||''))return require('./panel-xiaomi-switch2.cjs').main([args[0].split('-')[0],args[1]]);
 if(/^(author|publish)-panel-bull-g12$/.test(args[0]||''))return require('./panel-bull-g12.cjs').main([args[0].split('-')[0],args[1]]);
 const garment=/^(author|publish)-(garment-short-down|garment-long-down|garment-autumn-jacket)$/.exec(args[0]||'');
 if(garment){
  const [,operation,profile]=garment,input=path.resolve(args[1]||''),blender=require('./blender-server.cjs').findBlender();
  if(!args[1]||!blender)throw Error('Garment input and installed Blender required');
  const script=operation==='author'?'blender-model-garment-photos.py':'publish-garment-photos.py';
  const argv=operation==='author'?[profile,input]:[profile,input,projectPaths.projectPath(root,'projects/1601/assets/runtime/'+profile+'-blender-asset.js')];
  const child=cp.spawnSync(blender,['--background','--factory-startup','--disable-autoexec','--python-exit-code','1','--python',path.join(__dirname,script),'--',...argv],{cwd:root,env:{...process.env,FURNISH_NODE:process.execPath},windowsHide:true,encoding:'utf8',timeout:180000,maxBuffer:5*1024*1024});
  if(child.error||child.status!==0)throw child.error||Error('Garment '+operation+' failed: '+child.stdout+'\n'+child.stderr);
  const result=path.join(operation==='author'?input:path.dirname(input),operation+'.json');
  console.log(JSON.stringify(JSON.parse(fs.readFileSync(result,'utf8'))));return;
 }
 const balconyProfile=/^(author|publish)-(mijia-xhqb10mj103|haier-ec8fa|panasonic-ni-m150np-p)$/.exec(args[0]||'');
 const shortRack='drying-rack-hotata-y024-2m';
 const [command,input]=args,match=balconyProfile||/^(author|publish)-(se2|y52y09|fridge|dishwasher|hood(?:-03)?|washer|washer-tg10k60w|side-table|armchair|armchair-berlin|stack-stool|corner-bookcase|sofa-bed|chair-s05118|chair-vihals|pet-bowl|litter-bag|fan-x231|cat-tower|corner-bookcase-580|storage-toolbox|medicine-box|toilet-paper-pack|tissue-pack|heartlink-roll-layer|heartlink-tissue-layer|wet-wipes-pack|cat-food-2kg|freeze-dry-bucket-6l|beverage-can-330|beverage-can-500|toolbox-shimoyama-9l|toolbox-jiabangshou-390|storage-bin-shallow-large|storage-bin-deep-medium|storage-bin-deep-large|storage-bin-deeper-medium|storage-bin-deeper-large|storage-bin-ultradeep-medium|storage-bin-ultradeep-large|trolley-ikea-raskog-large|bed-yeswood-y83b33|mattress-y83b33|pillow-y83b33|pillow-atour-pro4|duvet-y83b33|bed-yeswood-y17b02|mattress-y17b02|duvet-y17b02|desk-dl09-max|desk-lamp-mijia-pro|filter-xiaoyuer-dbp10|switch-tplink-sg1008d|router-xiaomi-ra80|night-light-mijia-4|acwall-midea-mxc3p|downlight-labot-ip65|track-socket-bull-gb50k|panel-xiaomi-wireless|panel-xiaomi-screen|curtain-mijia-3(?:-pro)?-motor|drying-rack-hotata-y024(?:-2m)?|crank-hotata-y024-2m|mijia-ceiling-(?:l90|l60|d40|d30|d20)|toshiba-d232)$/.exec(command||'');
 if(!match||!input)throw Error('Usage: node scripts/blender-asset.cjs author-<se2|y52y09|fridge|dishwasher|hood|washer|washer-tg10k60w|side-table|armchair|armchair-berlin|stack-stool|corner-bookcase|sofa-bed|chair-s05118|chair-vihals|pet-bowl|litter-bag|fan-x231|cat-tower|corner-bookcase-580|bed-yeswood-y83b33|pillow-atour-pro4|bed-yeswood-y17b02|mattress-y17b02|duvet-y17b02|toshiba-d232> <new-directory> | publish-<se2|y52y09|fridge|dishwasher|hood|washer|washer-tg10k60w|side-table|armchair|armchair-berlin|stack-stool|corner-bookcase|sofa-bed|chair-s05118|chair-vihals|pet-bowl|litter-bag|fan-x231|cat-tower|corner-bookcase-580|bed-yeswood-y83b33|pillow-atour-pro4|bed-yeswood-y17b02|mattress-y17b02|duvet-y17b02|toshiba-d232> <model.glb>');
 const [,operation,profile]=match,source=path.resolve(input),output=projectPaths.projectPath(root,'projects/1601/assets/runtime/'+profile+'-blender-asset.js');
 const curtainMotor=profile.startsWith('curtain-mijia-3');
 const bedding=['mattress-y83b33','pillow-y83b33','duvet-y83b33','mattress-y17b02','duvet-y17b02'].includes(profile);
 if(operation==='author'&&[profile+'-v1.blend',profile+'-v1.glb'].some(name=>fs.existsSync(path.join(source,name))))throw Error('Use a new output directory to preserve existing Blender edits');
 if(operation==='publish'&&(!fs.statSync(source).isFile()||path.extname(source).toLowerCase()!=='.glb'))throw Error('Expected a static '+profile+' GLB');
 const blender=require('./blender-server.cjs').findBlender();if(!blender)throw Error('Blender not found; set FURNISH_BLENDER to the installed executable or Store launcher');
 const artifacts=require('./lib/test-artifacts.cjs');
 const run=artifacts.createRun({parent:path.join(root,artifacts.verificationDirectory,'asset-jobs'),prefix:profile+'-'});
 let passed=false;
 try{
 const job=run.dir,result=path.join(job,'result.json'),log=fs.createWriteStream(path.join(job,'blender.log'));
 const spec=path.join(job,'spec.json');if(profile==='fridge'){const C=require('../src/core/fridge-core.js'),P=require('../src/core/product-rules.js'),f={type:'fridge_french_drawer',w:833,d:595,h:1910};fs.writeFileSync(spec,JSON.stringify({parts:C.reference(),motions:C.motions(f),size:P.definition(f).fridgeMotion.size}));}
 if(profile==='dishwasher')fs.writeFileSync(spec,JSON.stringify(require('../src/core/dishwasher-fold-core.js').spec()));
 const hood=profile==='hood'||profile==='hood-03';
 if(hood)fs.writeFileSync(spec,JSON.stringify(require('../src/core/hood-motion-core.js').spec(profile==='hood-03'?{type:'rangehood_fotile_03_jcd10ta'}:undefined)));
 if(profile.startsWith('washer'))fs.writeFileSync(spec,JSON.stringify(require('../src/core/washer-motion-core.js').spec(profile==='washer'?undefined:{type:'washer_littleswan_tg10k60w'})));
 if(profile==='corner-bookcase'||profile==='corner-bookcase-580')fs.writeFileSync(spec,JSON.stringify(require('../src/core/corner-bookcase-core.js').spec(profile==='corner-bookcase-580'?'580':undefined)));
 if(profile==='side-table')fs.writeFileSync(spec,JSON.stringify(require('../src/core/side-table-core.js').spec()));
 if(profile==='sofa-bed')fs.writeFileSync(spec,JSON.stringify(require('../src/core/sofa-bed-core.js').spec()));
 if(profile==='chair-vihals')fs.writeFileSync(spec,JSON.stringify(require('../src/core/folding-chair-core.js').spec()));
 const contract=path.join(job,'preflight-contract.json');
 if(operation==='author'){
  const namedParts=ceilingLights[profile]?.parts||countertopAssets[profile]?.parts;
  const asset=namedParts?{parts:namedParts.map(name=>({name,identity:profile+'-v1:'+name})),motions:[]}:['mattress-y83b33','pillow-y83b33','duvet-y83b33','pillow-atour-pro4','bed-yeswood-y83b33','bed-yeswood-y17b02','mattress-y17b02','duvet-y17b02','desk-dl09-max','desk-lamp-mijia-pro','filter-xiaoyuer-dbp10','switch-tplink-sg1008d','router-xiaomi-ra80','night-light-mijia-4','acwall-midea-mxc3p','downlight-labot-ip65','track-socket-bull-gb50k','panel-xiaomi-wireless','panel-xiaomi-screen','curtain-mijia-3-motor','curtain-mijia-3-pro-motor','drying-rack-hotata-y024',shortRack,'crank-hotata-y024-2m'].includes(profile)?{parts:require('./lib/'+profile+'-spec.json').parts.map(name=>({name,identity:profile+'-v1:'+name})),motions:[]}:supplies[profile]?{parts:supplies[profile].parts.map(name=>({name,identity:profile+'-v1:'+name})),motions:[]}:profile==='chair-vihals'?JSON.parse(fs.readFileSync(spec)):['pet-bowl','litter-bag','chair-s05118','fan-x231','cat-tower'].includes(profile)?{parts:require('./lib/'+profile+'-contract.json').parts,motions:[]}:profile==='hood-03'?(()=>{const s=JSON.parse(fs.readFileSync(spec));return {...s,parts:s.parts.map(p=>({...p,identity:profile+'-v1:'+p.name}))};})():profile==='sofa-bed'?JSON.parse(fs.readFileSync(spec)):profile==='corner-bookcase-580'?(()=>{const s=JSON.parse(fs.readFileSync(spec));return {parts:s.parts.map(p=>({...p,identity:s.prefix+p.name})),motions:[]};})():require(projectPaths.projectPath(root,'projects/1601/assets/runtime/'+profile+'-blender-asset.js'));
  fs.writeFileSync(contract,JSON.stringify({profile,materialSlots:1,parts:asset.parts.map(p=>({name:p.name,identity:p.identity,role:p.role||null})),motions:asset.motions||[]}));
 }
 const script=operation==='author'&&balconyProfile?'blender-model-balcony-appliance.py':operation==='author'&&bedding?'blender-model-y83b33-bedding.py':operation==='author'&&curtainMotor?'blender-model-curtain-mijia-3-pro-motor.py':operation==='author'&&profile===shortRack?'blender-model-drying-rack-hotata-y024.py':operation==='author'&&ceilingLights[profile]?'blender-model-mijia-ceiling.py':['beverage-can-330','beverage-can-500'].includes(profile)?(operation==='author'?'blender-model-beverage-can-printed.py':'publish-beverage-can-printed.py'):profile==='cat-food-2kg'?(operation==='author'?'blender-model-cat-food-2kg.py':'publish-cat-food-2kg.py'):operation==='author'&&supplies[profile]?'blender-model-storage-supply.py':operation==='author'&&['pet-bowl','litter-bag'].includes(profile)?'blender-model-pet-supplies.py':operation==='author'?'blender-model-'+(profile.startsWith('washer')?'washer':hood?'hood':profile==='corner-bookcase-580'?'corner-bookcase':profile)+'.py':profile==='chair-vihals'?'publish-chair-vihals.py':'publish-blender-asset.py';
 const child=cp.spawn(blender,['--background','--factory-startup','--disable-autoexec','--python-exit-code','1','--python',path.join(__dirname,script),'--',source,...(operation==='author'&&(balconyProfile||bedding||curtainMotor||hood||profile===shortRack||ceilingLights[profile]||supplies[profile]||['pet-bowl','litter-bag'].includes(profile))?['--profile',profile]:[]),...(operation==='publish'?[output,'--profile',profile]:[]),...(['chair-vihals','sofa-bed','fridge','dishwasher','hood','hood-03','washer','washer-tg10k60w','side-table','corner-bookcase','corner-bookcase-580'].includes(profile)?['--spec',spec]:[]),...(operation==='author'?['--preflight-contract',contract]:[]),'--result',result],{cwd:root,env:{...process.env,FURNISH_NODE:process.execPath},windowsHide:true,stdio:['ignore','pipe','pipe']});
 let error;child.on('error',e=>error=e);child.on('exit',code=>{if(code)error=Error('Blender exited with '+code+'; inspect '+job);});child.stdout.pipe(log,{end:false});child.stderr.pipe(log,{end:false});
 // Store launchers exit before Blender; only a unique Python result confirms completion.
 try{
  const deadline=Date.now()+120000;
  while(!fs.existsSync(result)){if(error)throw error;if(Date.now()>deadline)throw Error('Blender timed out; inspect '+job);await new Promise(resolve=>setTimeout(resolve,250));}
  const outcome=JSON.parse(fs.readFileSync(result,'utf8'));if(!outcome.passed)throw Error(outcome.error+' (log: '+job+')');
  if(operation==='author'){
   outcome.preflight=JSON.parse(fs.readFileSync(path.join(job,'preflight-result.json'),'utf8'));if(!outcome.preflight.passed)throw Error('Author preflight did not complete');
  }
  if(operation==='publish'){
   delete require.cache[output];const asset=require(output),hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(source)).digest('hex');if(asset.sourceSha256!==hash)throw Error('Published asset does not match input GLB');
  }
  console.log(JSON.stringify({command,input:source,output:operation==='publish'?output:source,...outcome}));
  passed=true;
 }finally{child.stdout.unpipe(log);child.stderr.unpipe(log);log.end();}
 }finally{run.finish(passed);}
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={main};
