'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),z=require('node:zlib');
const A=require('../scripts/lib/test-artifacts.cjs');
const {input,copyInput}=require('../scripts/lib/verification-inputs.cjs');
const {authorDirectory,previewDirectory,readInput}=require('../scripts/lib/project-artifacts.cjs');
const {writeModelPreview,localAssetPath}=require('../scripts/lib/preview-files.cjs');
const job=A.createRun({prefix:'project-artifacts-',removeEntire:true});
const root=path.join(job.dir,'checkout'),project=path.join(job.dir,'中文 项目 #'),other=path.join(job.dir,'other');
function put(dir,name,data){
 const file=path.join(dir,name);
 fs.mkdirSync(path.dirname(file),{recursive:true});
 fs.writeFileSync(file,typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data));return file;
}
let passed=false;
try{
 put(root,'.local/storage.json',{projects:{plan:project,second:other}});
 put(project,'project.json',{format:1,slug:'1601',planId:'plan',modelManifest:'assets/runtime/manifest.json'});
 put(other,'project.json',{format:1,slug:'other',planId:'second'});
 put(project,'assets/runtime/manifest.json',{format:1,assets:{FurnishDemo:'demo-blender-asset.js'}});
 const resource=put(project,'assets/runtime/demo-blender-asset.js','// fixture');
 put(project,'assets/models/private.blend','private');
 assert.equal(input('projects/1601/assets/runtime/demo-blender-asset.js',root),resource);
 const isolated=path.join(job.dir,'isolated');
 copyInput(root,isolated,'projects/1601/assets');
 assert(!fs.existsSync(path.join(isolated,'projects/1601/assets/models/private.blend')));
 assert.equal(previewDirectory(isolated,'demo'),path.join(isolated,'output/demo'));
 const dest=previewDirectory(root,'demo');
 assert.equal(dest,path.join(project,'assets/previews/generated/demo'));
 const html=path.join(dest,'preview.html'),js=put(root,'src/demo.js','// script');
 writeModelPreview(root,html,'<script src="../../src/demo.js"></script><script src="../../projects/1601/assets/runtime/demo-blender-asset.js"></script>');
 const links=[...fs.readFileSync(html,'utf8').matchAll(/src="([^"]+)"/g)].map(m=>localAssetPath(m[1],html));
 assert.deepEqual(links,[js,path.join(dest,'model-assets/demo-blender-asset.js')]);
 const draft=authorDirectory(root,'demo','other');
 assert(draft.startsWith(other+path.sep));assert.notEqual(draft,authorDirectory(root,'demo','other'));
 assert.throws(()=>authorDirectory(root,'../x'));assert.throws(()=>authorDirectory(root,'demo','missing'));
 const source='verification.noindex/test/scene.glb',data=Buffer.from('verified scene');
 const destName='archives/validation/scenes-20261227/test/scene.glb'+(z.zstdCompressSync?'.zst':'');
 put(project,destName,z.zstdCompressSync?z.zstdCompressSync(data):data);
 const row={source,dest:destName,size:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')};
 const index='archives/model-work-20261227/index.json',file=path.join(root,source);
 put(project,index,[row]);assert.deepEqual(readInput(root,file),data);
 put(project,index,[row,row]);assert.throws(()=>readInput(root,file),/ambiguous/);
 put(project,index,[{...row,sha256:'invalid'}]);assert.throws(()=>readInput(root,file),/integrity/);
 put(project,index,[{...row,dest:'../sibling'}]);assert.throws(()=>readInput(root,file),/Unsafe/);
 put(root,source,'new');assert.equal(readInput(root,file).toString(),'new');
 passed=true;console.log('PASS external project paths, scoped previews, isolated inputs and verified archive lookup');
}finally{job.finish(passed);}
