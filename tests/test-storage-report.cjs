'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const {inventory,markdown}=require('../scripts/storage-report.cjs');

const job=createRun({prefix:'storage-report-'});
let passed=false;
try{
 const root=job.discard('checkout');
 const project=job.discard('external project');
 function write(file,data){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data);}
 write(path.join(root,'projects/workspace.furnish.json'),'legacy');
 write(path.join(root,'projects/1601/README.md'),'project inventory');
 const bedding=path.join(root,'projects/1601/assets/models/bedding/demo.blend');
 write(bedding,'project model');
 const run=path.join(root,'verification.noindex','desktop','run');
 write(path.join(run,'copy.bin'),Buffer.alloc(2048));
 write(path.join(run,'.furnish-test-lock.json'),'interrupted');
 write(path.join(project,'workspace.furnish.json'),'current project');
 write(path.join(project,'backups','one.json'),'history');
 fs.symlinkSync(project,path.join(run,'linked-project'),process.platform==='win32'?'junction':'dir');
 try{
  const local=inventory(root);
  assert.equal(local.project.file,path.join(root,'projects/workspace.furnish.json'));
  assert.equal(local.projectRoot.bytes,'legacyproject modelproject inventory'.length);
  const projectAssets=local.sections.find(section=>section.title==='仓库中的项目资产和脚本');
  assert.deepEqual(projectAssets.entries.map(entry=>entry.file),[path.join(root,'projects/1601')]);
  const workspaceFiles=local.sections.find(section=>section.title==='工作区、恢复和导出');
  assert.deepEqual(workspaceFiles.entries.map(entry=>entry.file),[local.project.file]);
  assert.equal(local.largest[0].file,run);
  assert.equal(local.largest[0].bytes,2048+'interrupted'.length);
  assert(local.largest[0].locked);
  write(path.join(run,'profile-test.tar.gz'),'archive');
  write(path.join(run,'capture.png'),'image');
  write(path.join(run,'test-data.tar.zst'),'zstd');
  const split=inventory(root).categories;
  assert.equal(split.get('浏览器完整归档'),7);
  assert.equal(split.get('截图和图片'),5);
  assert.equal(split.get('其他测试包归档'),4);
  assert.equal([...split.values()].reduce((s,v)=>s+v,0),local.largest[0].bytes+16);
  const config=path.join(root,'.local/storage.json');
  write(config,JSON.stringify({version:1,directory:project}));
  const configured=inventory(root);
  assert.equal(configured.project.file,path.join(project,'workspace.furnish.json'));
  assert.equal(configured.projectRoot.bytes,'current projecthistory'.length);
  assert.match(markdown(configured),/\| `backups` \| 7 B \|/);
  assert.match(markdown(configured),/存在，保留/);
  fs.renameSync(project,job.discard('temporarily missing'));
  assert(inventory(root).projectRoot.missing);
  assert(!fs.existsSync(project),'Reporting must not create a missing configured project directory');
  assert.equal(fs.readFileSync(path.join(root,'projects/workspace.furnish.json'),'utf8'),'legacy');
 }finally{fs.unlinkSync(path.join(run,'linked-project'));}
 passed=true;
 console.log('PASS storage inventory, external and default projects, skipped symlinks, verification locks and no writes');
}finally{job.finish(passed);}
