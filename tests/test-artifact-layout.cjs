'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(dir,entry.name)):[path.join(dir,entry.name)]);
const projectPaths=require('../scripts/project-models.cjs');
const project=projectPaths.projectPath(root,'projects/1601/'),models=path.join(project,'assets/models'),installed=fs.existsSync(models);
const inventory=path.join(project,'archives/repository-private-files.json');
const moved=fs.existsSync(inventory)?JSON.parse(fs.readFileSync(inventory,'utf8')):[];
function archived(file){
 const relative=path.relative(root,file).split(path.sep).join('/');
 const entry=moved.find(({source})=>relative===source||relative.startsWith(source+'/'));
 return projectPaths.projectPath(root,entry?entry.archive+relative.slice(entry.source.length):relative);
}
const docs=[...walk(path.join(root,'docs')),...walk(path.join(root,'skills')),...(installed?walk(models):[]),path.join(root,'README.md')].filter(file=>file.endsWith('.md'));
let links=0;
for(const file of docs)for(const [,raw] of fs.readFileSync(file,'utf8').matchAll(/\[[^\]]*\]\(([^)]+)\)/g)){
 const target=decodeURIComponent(raw.split('#')[0].replace(/^<|>$/g,''));if(!target||/^[a-z][a-z0-9+.-]*:/i.test(target))continue;
 const resolved=path.resolve(path.dirname(file),target);
 for(const directory of ['output','verification.noindex'])assert.ok(!resolved.startsWith(path.join(root,directory)+path.sep),'Tracked documentation must not link to local artifacts: '+path.relative(root,file)+' → '+target);
 if(!installed&&resolved.startsWith(project+path.sep))continue;
 assert.ok(fs.existsSync(resolved)||fs.existsSync(archived(resolved)),'Broken documentation link: '+path.relative(root,file)+' → '+target);links++;
}
const archive=JSON.parse(fs.readFileSync(path.join(root,'docs/validation/output-cleanup-20261016.json'),'utf8'));
const references=installed?require(path.join(models,'index.json')).products.flatMap(p=>p.references.map(r=>({directory:path.join(models,p.id),reference:r}))):[];
for(const record of installed?[...archive.preserved,...archive.previewTemplates]:[]){
 const target=path.resolve(root,record.retained);assert.ok(target.startsWith(root+path.sep));
 if(!fs.existsSync(target)&&!fs.existsSync(archived(target))){
  const successors=references.filter(r=>r.reference.legacyPaths?.includes(record.retained));assert.equal(successors.length,1,'Missing or ambiguous archived source: '+record.retained);
  require('../scripts/lib/model-asset-index.cjs').referenceFile(successors[0].directory,successors[0].reference);
 }
}
const report=path.join(root,'docs/validation/ui-audit-20261016/report.html');
for(const [,target] of fs.readFileSync(report,'utf8').matchAll(/(?:href|src)="([^"]+)"/g)){
 if(/^(?:#|https?:|data:)/.test(target))continue;
 assert.ok(fs.existsSync(path.resolve(path.dirname(report),target)),'Broken UI audit asset: '+target);
}
console.log('PASS '+links+' documentation links, archived references/skills/evidence and standalone UI audit assets');
