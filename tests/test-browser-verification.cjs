'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm'),crypto=require('node:crypto');
const V=require('../scripts/lib/browser-verification.cjs'),R=require('../scripts/verify-browser.cjs'),{createRequire}=require('node:module');
(async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'furnish-browser-config-'));
 try{
  const root=path.join(temp,'中文 # clone'),config=V.configuration({FURNISH_VERIFY_ROOT:root,FURNISH_VERIFY_URL:'http://127.0.0.1:19223/'});
  assert(config.fileBase.includes('%23'));assert(config.fileBase.includes('%20'));assert.equal(require('node:url').fileURLToPath(config.fileBase),root+path.sep);
  assert.equal(config.baseURL,'http://127.0.0.1:19223/');assert.equal(config.launchOptions.headless,true);
  assert.equal(path.normalize(config.output('playwright/evidence.png')),path.join(root,'verification.noindex','playwright','evidence.png'));
  assert.throws(()=>config.output('../outside.png'));assert.throws(()=>V.configuration({FURNISH_VERIFY_URL:'https://example.com/'}));assert.throws(()=>V.configuration({FURNISH_VERIFY_URL:'http://127.0.0.1:9000/index.html'}));
  assert.deepEqual(V.configuration({FURNISH_BROWSER_CHANNEL:'msedge',FURNISH_VERIFY_HEADED:'1'}).launchOptions,{headless:false,channel:'msedge'});
  assert.deepEqual(R.plan(['purchase-relink','drawing']),['workflow-reimport','room-net','purchase-orders','purchase-relink','drawing']);assert.throws(()=>R.plan(['does-not-exist']));assert(R.failed([{status:'FAIL'}]));assert(!R.failed([{status:'PASS'}]));
  for(const name of ['floor-origin','wall-origin-3d','tile-presets','ceilings','ceiling-corners','cabinet-doors','cabinet-dimensions','kitchen-u','laundry-cabinet'])assert.throws(()=>R.plan([name]),/Unknown browser case/,'retired editor command is removed');
  assert.equal(R.plan(Object.keys(require('../scripts/verify/verify-cabinet-current.browser.cjs').flows)).length,4,'current editors retain explicit acceptance flows');
  const entry=fs.readFileSync(path.join(V.projectRoot,'index.html'),'utf8');assert(entry.includes('src/ui/cabinet-form-controls.js'));assert(!entry.includes('src/ui/cabinet-editor.js'));assert(!/Furnish(?:Cabinet|Kitchen)Editor/.test(entry),'scene interactions call the current builder directly');
  for(const file of Object.values(require('../scripts/verify/verify-cabinet-current.browser.cjs').flows).flat())assert.equal(typeof require('./helpers/'+file+'.js'),'function');
  await assert.rejects(R.main(['--worker','portable-smoke']),/isolated copy/);
  assert.throws(()=>V.isolatedRoot(),/isolated browser workspace/);
  const priorRoot=process.env.FURNISH_VERIFY_ROOT;try{process.env.FURNISH_VERIFY_ROOT=root;assert.equal(V.isolatedRoot(),path.resolve(root));process.env.FURNISH_VERIFY_ROOT=V.projectRoot;assert.throws(()=>V.isolatedRoot(),/isolated browser workspace/);}finally{if(priorRoot===undefined)delete process.env.FURNISH_VERIFY_ROOT;else process.env.FURNISH_VERIFY_ROOT=priorRoot;}
  for(const file of R.cases().values()){
   assert(file.startsWith('verify/'),'Acceptance implementation belongs in scripts/verify: '+file);
   const source=fs.readFileSync(path.join(V.projectRoot,'scripts',file),'utf8');assert(!/[CD]:[\\/]|http:\/\/(?:127\.0\.0\.1|localhost):\d+|npm-cache|Program Files/.test(source),file+' contains machine-specific configuration');
   if(file.endsWith('.browser.js')){const run=new vm.Script('('+source+'\n)').runInNewContext();assert.equal(typeof run,'function');assert.equal(run.length,2,file+' must accept page and verification');}
   else{const resolve=createRequire(path.join(V.projectRoot,'scripts',file));for(const [,target]of source.matchAll(/require\('([^']+)'\)/g))assert.doesNotThrow(()=>resolve.resolve(target),file+' cannot resolve '+target);}
  }
  const previousBinary=process.env.FURNISH_BROWSER_PATH;try{process.env.FURNISH_BROWSER_PATH=path.join(temp,'absent-browser.exe');await assert.rejects(R.main(['portable-smoke']),/Browser executable missing/);}finally{if(previousBinary===undefined)delete process.env.FURNISH_BROWSER_PATH;else process.env.FURNISH_BROWSER_PATH=previousBinary;}
  const fixtures=require('../scripts/lib/verification-inputs.cjs').input('projects/1601/archives/browser-fixtures');assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(fixtures,'1601-source.dxf'))).digest('hex'),JSON.parse(fs.readFileSync(path.join(fixtures,'shared-boundaries-validation.json'))).sha256);
  const P=require('../src/core/project-core.js');for(const name of fs.readdirSync(fixtures).filter(n=>n.endsWith('.furnish.json')))P.unpack(JSON.parse(fs.readFileSync(path.join(fixtures,name))));
  fs.mkdirSync(root,{recursive:true});fs.copyFileSync(path.join(V.projectRoot,'index.html'),path.join(root,'index.html'));
  for(const name of ['manifold','manifold-kitchen','downlight','telescopic']){
   const actual=path.join(V.projectRoot,'output',name,'preview.html'),before=fs.existsSync(actual)?fs.readFileSync(actual):null;
   require('node:child_process').execFileSync(process.execPath,[path.join(V.projectRoot,'scripts/preview-'+name+'.cjs')],{env:{...process.env,FURNISH_VERIFY_ROOT:root},stdio:'pipe'});
   assert(fs.existsSync(path.join(root,'output',name,'preview.html')),'focused preview belongs to isolated workspace');
   if(before)assert.deepEqual(fs.readFileSync(actual),before,'verification must not overwrite user preview');else assert(!fs.existsSync(actual));
  }
  fs.mkdirSync(path.join(root,'templates/previews'),{recursive:true});
  for(const name of ['waterheater-flat','sideboard']){
   const destination=name==='sideboard'?'output/sideboard/preview.html':'output/waterheater-flat-preview.html',actual=path.join(V.projectRoot,destination),before=fs.existsSync(actual)?fs.readFileSync(actual):null;
   fs.copyFileSync(path.join(V.projectRoot,'templates/previews',name+'.html'),path.join(root,'templates/previews',name+'.html'));
   require('node:child_process').execFileSync(process.execPath,[path.join(V.projectRoot,'scripts/preview-'+name+'.cjs')],{env:{...process.env,FURNISH_VERIFY_ROOT:root},stdio:'pipe'});
   const html=fs.readFileSync(path.join(root,destination),'utf8');assert(html.indexOf('src/core/part-identity.js')<html.indexOf('src/render/'),'shared identity is available before production constructors');
   if(before)assert.deepEqual(fs.readFileSync(actual),before,'template preview must stay isolated');else assert(!fs.existsSync(actual));
  }
  fs.writeFileSync(path.join(root,'index.html'),'<h1>isolated clone</h1>');const secret=path.join(temp,'secret.txt');fs.writeFileSync(secret,'outside');
  const server=await V.staticServer(root);try{
   const home=await fetch(server.baseURL);assert.equal(home.status,200);assert.match(await home.text(),/isolated clone/);
   assert.equal((await fetch(server.baseURL+'api/furnish/workspace',{method:'PUT',body:'{}'})).status,405);
   assert.equal((await fetch(server.baseURL+'%2e%2e%2fsecret.txt')).status,403);
   assert(!fs.existsSync(path.join(root,'projects/workspace.furnish.json')));
  }finally{await server.close();}
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
 console.log('PASS portable browser configuration, cases, fixture integrity, dependency ordering and static service isolation');
})().catch(e=>{console.error(e);process.exitCode=1;});
