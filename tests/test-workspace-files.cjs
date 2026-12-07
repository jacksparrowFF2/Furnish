'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Files=require('../scripts/workspace-files.cjs'),C=require('../src/core/repository-core.js');
const root=path.resolve(__dirname,'../verification.noindex/workspace-files-tests');fs.mkdirSync(root,{recursive:true});
const run=fs.mkdtempSync(path.join(root,'run-')),repo=path.join(run,'repo');fs.mkdirSync(repo);
const plan=require('../src/data/plans.js')[0];let uid=0,time=Date.UTC(2026,9,1);
const W=require('../src/core/work-state.js').create({makeId:()=> 'file'+ ++uid,colorFor:()=> '#aabbcc',materials:require('../src/data/catalog.js').materials});
const work=W.fresh(plan),a={v:Math.max(2,require('../src/core/project-core.js').formatVersion([work])),planId:plan.id,work:{[plan.id]:work},designs:[],customPlans:[]};
const b=JSON.parse(JSON.stringify(a));b.work[plan.id].furniture[0].cx+=111;
const api=Files.create(repo,{now:()=>time}),first=api.write(a,null),source=api.info().file,original=fs.readFileSync(source,'utf8');
assert.equal(api.backups().length,0);
// A caller must not mutate the cached validated snapshot. External replacement
// must be checked by bytes even when file length and modification time match.
const detached=api.read();detached.workspace.work[plan.id].furniture[0].w=-1;assert.ok(api.read().workspace.work[plan.id].furniture[0].w>0);
const originalStat=fs.statSync(source),wrong=original.replace('furnish-workspace','x'.repeat('furnish-workspace'.length));assert.equal(wrong.length,original.length);fs.writeFileSync(source,wrong);fs.utimesSync(source,originalStat.atime,originalStat.mtime);assert.throws(()=>api.read());fs.writeFileSync(source,original);
const second=api.write(b,first.revision),entries=api.backups();assert.equal(entries.length,1);assert.equal(api.getBackup(entries[0].id).raw,original);
assert.deepEqual(api.write(b,second.revision),second);assert.equal(api.backups().length,1);
assert.throws(()=>api.write(a,first.revision),e=>e.status===409);assert.equal(api.backups().length,1);
const historyPath=path.join(api.info().backupDirectory,entries[0].id),estimate=api.compactBackups();
assert.equal(estimate.count,1);assert(estimate.bytesBefore>estimate.bytesAfter);
assert(fs.existsSync(historyPath));assert(!fs.existsSync(historyPath+'.gz'));
fs.writeFileSync(historyPath+'.gz',require('node:zlib').gzipSync('other bytes'));
assert.throws(()=>api.compactBackups({apply:true}),/回读不符/);assert.equal(api.getBackup(entries[0].id).raw,original);
fs.unlinkSync(historyPath+'.gz');
assert.deepEqual(api.compactBackups({apply:true}),{...estimate,apply:true});
assert(!fs.existsSync(historyPath));assert.equal(api.backups()[0].id,entries[0].id);assert.equal(api.backups()[0].compressed,true);
assert.equal(api.getBackup(entries[0].id).raw,original);assert.equal(api.compactBackups({apply:true}).count,0);
api.recover(a);const destination=path.join(run,'用户 项目 # 1601');api.setLocation(destination,second.revision);
assert.equal(fs.readFileSync(source,'utf8'),C.text(b));assert.equal(api.read().revision,second.revision);assert.equal(api.recoveries().length,1);assert.equal(api.backups().length,2);
assert.equal(Files.create(repo).info().directory,destination);assert.equal(Files.create(repo).read().revision,second.revision);
const stale=Files.create(repo),third=path.join(run,'third');api.setLocation(third,second.revision);assert.throws(()=>stale.write(a,second.revision),e=>e.status===409);assert.equal(api.recoveries().length,1);assert.ok(api.backups().length>=2);
const occupied=path.join(run,'occupied');fs.mkdirSync(occupied);fs.writeFileSync(path.join(occupied,'workspace.furnish.json'),original);
assert.throws(()=>api.setLocation(occupied,second.revision),e=>e.status===409);assert.equal(fs.readFileSync(path.join(occupied,'workspace.furnish.json'),'utf8'),original);assert.equal(api.info().directory,third);
assert.throws(()=>api.setLocation('relative',second.revision));assert.throws(()=>api.getBackup('../workspace.furnish.json'));
const restored=api.restore(entries[0].id,second.revision);assert.equal(restored.revision,first.revision);assert.ok(api.backups().some(e=>api.getBackup(e.id).raw===C.text(b)));
// A failed backup must leave primary bytes and the acknowledged revision intact.
const backupDir=path.join(third,'backups'),savedBackupDir=path.join(third,'backups-preserved');fs.renameSync(backupDir,savedBackupDir);fs.writeFileSync(backupDir,'blocked');
assert.throws(()=>api.write(b,first.revision));assert.equal(fs.readFileSync(api.info().file,'utf8'),original);fs.unlinkSync(backupDir);fs.renameSync(savedBackupDir,backupDir);
// Interrupted temp files are never treated as a project or a history version.
fs.writeFileSync(path.join(third,'.workspace-interrupted.tmp'),'partial');assert.equal(api.read().revision,first.revision);
// Corruption stops ordinary writes; explicit restore preserves every corrupt byte.
const file=api.info().file;fs.writeFileSync(file,'broken JSON\n');assert.throws(()=>api.read());assert.throws(()=>api.write(b,first.revision));
const damaged=api.info().damagedRevision;assert.ok(damaged.startsWith('damaged:'));assert.throws(()=>api.restore(entries[0].id,'damaged:wrong'),e=>e.status===409);
api.restore(entries[0].id,damaged);assert.equal(api.read().revision,first.revision);assert.equal(fs.readFileSync(path.join(third,'damaged',Files.digest('broken JSON\n')+'.json'),'utf8'),'broken JSON\n');
// Recent versions plus daily checkpoints, without pruning recoveries or unknown files.
fs.writeFileSync(path.join(third,'backups','user-file.txt'),'keep');let revision=first.revision;
for(let day=0;day<35;day++){time+=86400000;const edited=JSON.parse(JSON.stringify(a));edited.work[plan.id].furniture[0].cx+=day+1;revision=api.write(edited,revision).revision;}
for(let i=0;i<60;i++){time+=1000;const edited=JSON.parse(JSON.stringify(a));edited.work[plan.id].furniture[0].cx+=100+i;revision=api.write(edited,revision).revision;}
const kept=api.backups();assert.ok(kept.length>=78&&kept.length<=80,kept.length);assert.equal(new Set(kept.map(e=>new Date(e.savedAt).toISOString().slice(0,10))).size,30);assert.equal(api.recoveries().length,1);assert.equal(fs.readFileSync(path.join(third,'backups','user-file.txt'),'utf8'),'keep');
// Recovery after the directory moved but the active-location update did not commit.
const projectDir=path.join(run,'Original project'),newDir=path.join(run,'改名项目');
const manifest=JSON.stringify({format:1,planId:plan.id,slug:'stable-project'})+'\n';
fs.mkdirSync(projectDir);
fs.writeFileSync(path.join(projectDir,'project.json'),manifest);
fs.writeFileSync(path.join(projectDir,'workspace.furnish.json'),original);
fs.writeFileSync(path.join(projectDir,'reference.txt'),'asset');
api.openProject(projectDir,revision);
const renameRecord={previous:projectDir,next:newDir,planId:plan.id,oldFile:'workspace.furnish.json',newFile:'改名项目.furnish.json',manifest,mode:0o600};
const journal=path.join(repo,'.local','project-rename.json');
fs.writeFileSync(journal,JSON.stringify(renameRecord));
fs.renameSync(path.join(projectDir,renameRecord.oldFile),path.join(projectDir,renameRecord.newFile));
fs.writeFileSync(path.join(projectDir,'project.json'),JSON.stringify({...JSON.parse(manifest),displayName:'改名项目',workspaceFile:renameRecord.newFile}));
fs.renameSync(projectDir,newDir);
const resumed=Files.create(repo);
assert.equal(resumed.info().directory,projectDir);
assert.equal(fs.readFileSync(path.join(projectDir,'project.json'),'utf8'),manifest);
assert.equal(fs.readFileSync(resumed.info().file,'utf8'),original);
assert.ok(!fs.existsSync(journal));
assert.throws(()=>resumed.renameProject('改名项目','Original project','stale'),error=>error.status===409);
assert.throws(()=>resumed.renameProject('../invalid','Original project',first.revision),/文件夹名/);
fs.writeFileSync(path.join(projectDir,renameRecord.newFile),'existing');
assert.throws(()=>resumed.renameProject('改名项目','Original project',first.revision),/已有同名文件/);
assert.equal(fs.readFileSync(path.join(projectDir,renameRecord.newFile),'utf8'),'existing');
fs.unlinkSync(path.join(projectDir,renameRecord.newFile));
const renamed=resumed.renameProject('改名项目','Original project',first.revision);
assert.equal(renamed.file,path.join(newDir,renameRecord.newFile));
assert.ok(!fs.existsSync(projectDir));
assert.equal(fs.readFileSync(path.join(newDir,'reference.txt'),'utf8'),'asset');
assert.equal(fs.readFileSync(renamed.file,'utf8'),original);
assert.equal(JSON.parse(fs.readFileSync(path.join(newDir,'project.json'),'utf8')).slug,'stable-project');
assert.equal(Files.create(repo).info().file,renamed.file);
assert.equal(Files.create(repo).write(b,first.revision).revision,second.revision);
console.log('PASS project disk rename, collision checks, interrupted rename recovery and savings at the new path');
const projectAPI=Files.create(repo);
const seedText=fs.readFileSync(path.join(__dirname,'fixtures','fictional-workspace.furnish.json'),'utf8');
const newWork=id=>{const seed=JSON.parse(seedText.replaceAll('custom_fixture_flat',id)).workspace;return seed.work[id];};
const date='2026-12-07',taken=path.join(run,date+'-01');
fs.mkdirSync(taken);
fs.writeFileSync(path.join(taken,'keep.txt'),'keep');
assert.deepEqual(projectAPI.availableProjectName(date),{directory:run,name:date+'-02'});
assert.throws(()=>projectAPI.createProject({name:'../invalid',date,work:newWork('custom_bad_name'),baseRevision:second.revision}),/文件夹名/);
assert.throws(()=>projectAPI.createProject({name:'空户型',date,work:{architecture:{draft:{id:'custom_bad_draft'}}},baseRevision:second.revision}));
assert.ok(!fs.existsSync(path.join(run,'空户型')));
const named=projectAPI.createProject({name:'我的新项目',date,work:newWork('custom_new_project'),baseRevision:second.revision});
assert.equal(named.file,path.join(run,'我的新项目','我的新项目.furnish.json'));
const namedRevision=projectAPI.read().revision;
const suffixed=projectAPI.createProject({name:'我的新项目',date,work:newWork('custom_second_project'),baseRevision:namedRevision});
assert.equal(suffixed.name,'我的新项目-02');
const dated=projectAPI.createProject({name:'',date,work:newWork('custom_dated_project'),baseRevision:projectAPI.read().revision});
assert.equal(dated.file,path.join(run,date+'-02',date+'-02.furnish.json'));
assert.equal(projectAPI.read().workspace.work.custom_dated_project.architecture.draft.name,date+'-02');
assert.equal(fs.readFileSync(path.join(taken,'keep.txt'),'utf8'),'keep');
assert.equal(fs.readFileSync(renamed.file,'utf8'),C.text(b));
assert.equal(Files.create(repo).info().file,dated.file);
assert.ok(!fs.existsSync(path.join(path.dirname(dated.file),'.workspace.lock')));
console.log('PASS independent project creation, named and date collision handling, and previous projects preserved');
// Only the known test root is removed.
assert.ok(run.startsWith(root+path.sep));fs.rmSync(run,{recursive:true,force:true});
console.log('PASS local archive migration, exact-byte backups, conflict/backup-failure protection, restart, damaged-file restore, history retention and preserved source/recoveries');
