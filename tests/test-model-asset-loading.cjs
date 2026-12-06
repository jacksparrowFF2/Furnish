'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const loader=require('../src/io/model-assets.js');
const projects=require('../scripts/project-models.cjs');
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const stock=require('../assets/models/public-models.json');

assert.equal(stock.builtInTypes.length,52);
assert.deepEqual([...new Set(require('../src/data/public-catalog.js').flatMap(group=>group.items.map(item=>item[0])))].sort(),[...stock.builtInTypes].sort());
assert(!fs.readFileSync(require.resolve('../index.html'),'utf8').includes('projects/1601/assets/'));
const name='FurnishFixtureAsset',projectPlan='custom_fixture',filename='fixture-blender-asset.js';
const assetPath='projects/fixture/assets/runtime/'+filename;
const body='const asset={"format":1};if(typeof module)root.FurnishFixtureAsset=asset;';
const job=createRun({prefix:'model-project-'});
let passed=false;
(async()=>{
 try{
  const root=job.discard('workspace');
  const write=(file,data)=>{
   const full=path.join(root,file);
   fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,data);
  };
  write('projects/fixture/project.json',JSON.stringify({format:1,planId:projectPlan,modelManifest:'assets/runtime/manifest.json'}));
  write('projects/fixture/assets/runtime/manifest.json',JSON.stringify({format:1,assets:{[name]:filename}}));
  write(assetPath,body);
  const rows=projects.browser(root);
  assert.deepEqual(rows,[{planId:projectPlan,assets:[{name,path:assetPath}]}]);
  assert.match(fs.readFileSync(projects.offline(root),'utf8'),/FurnishOfflineModelProjects/);
  const requests=[];
  let fail=true;
  class Request {
   open(method,url,async){assert.equal(method,'GET');assert.equal(async,false);this.url=url;}
   send(){requests.push(this.url);this.status=fail?404:200;this.responseText=fail?'':body;}
  }
  const host={location:{protocol:'http:'},XMLHttpRequest:Request,fetch:async()=>({ok:true,json:async()=>rows})};
  const assets=loader.create(host);
  assets.activate('general');
  await assets.discover('general');
  assert.equal(host[name],undefined);
  await assets.activate(projectPlan);
  assert.deepEqual(requests,[]);
  assert.throws(()=>host[name],/无法读取模型资产/);
  fail=false;
  assert.equal(host[name].format,1);
  assert.equal(host[name],host[name]);
  assert.deepEqual(requests,[assetPath,assetPath]);
  await assets.activate('general');
  assert.equal(host[name],undefined);
  await assets.activate(projectPlan);
  assert.equal(host[name].format,1);
  assert.equal(requests.length,2);
  assert.throws(()=>loader.parse(body.replace('"format":1','"format":2'),name),/版本不受支持/);
  assert.throws(()=>loader.parse(body,name+'Unexpected'),/格式无效/);
  write('projects/fixture/assets/runtime/manifest.json',JSON.stringify({format:1,assets:{[name]:'../fixture-blender-asset.js'}}));
  assert.throws(()=>projects.browser(root),/Invalid or repeated runtime model/);
  const external=job.discard('外部目录/示例住宅');
  fs.mkdirSync(external,{recursive:true});
  const workspace=path.join(external,'workspace.furnish.json');
  const seed=fs.readFileSync(path.join(__dirname,'fixtures/fictional-workspace.furnish.json'),'utf8');
  const seedPlan=JSON.parse(seed).workspace.planId;
  fs.writeFileSync(path.join(external,'project.json'),JSON.stringify({format:1,planId:seedPlan}));
  fs.writeFileSync(workspace,seed);
  fs.unlinkSync(path.join(root,'projects/fixture/assets/runtime/manifest.json'));
  fs.unlinkSync(path.join(root,'projects/fixture/project.json'));
  const files=require('../scripts/workspace-files.cjs').create(root);
  files.openProject(external,files.read().revision);
  assert.equal(files.info({inspect:false}).file,workspace);
  assert.equal(files.read().workspace.planId,seedPlan);
  const detached=job.discard('暂时拔出的项目');
  fs.renameSync(external,detached);
  assert.throws(()=>files.read(),/当前不可用/);
  assert.ok(!fs.existsSync(external),'a missing project must never be replaced by an empty workspace');
  passed=true;
  console.log('PASS isolated project registration, stock catalog, no eager mesh reads, selection, deactivation, retry, caching and manifest validation');
 }finally{job.finish(passed);}
})().catch(error=>{console.error(error);process.exitCode=1;});
