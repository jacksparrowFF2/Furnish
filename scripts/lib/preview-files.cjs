/* Check generated previews, while excluding archived complete verification checkouts. */
const fs=require('node:fs'),path=require('node:path');
const {fileURLToPath,pathToFileURL}=require('node:url');
// Resolve resources as the browser does, including escaped file URLs and suffixes.
function localAssetPath(reference,document){
 const url=new URL(reference,pathToFileURL(path.resolve(document)));
 return url.protocol==='file:'?fileURLToPath(url):null;
}
function writeModelPreview(root,file,html){
 const models=require('../project-models.cjs');
 const output=path.join(path.dirname(file),'model-assets');
 // Old standalone generators use logical project URLs. Place only their
 // requested runtime scripts next to the page for both HTTP and file://.
 const preview=html.replace(/src="\.\.\/\.\.\/(projects\/[\w-]+\/assets\/runtime\/([\w-]+\.js))"/g,(_match,logical,name)=>{
  const source=models.resource(root,logical);
  if(!source)throw Error('Model preview requires a registered project asset: '+logical);
  fs.mkdirSync(output,{recursive:true});
  fs.copyFileSync(source,path.join(output,name));
  return 'src="model-assets/'+name+'"';
 });
 const relative=path.relative(path.dirname(file),root);
 const prefix=path.isAbsolute(relative)?pathToFileURL(root).href:relative.split(path.sep).map(encodeURIComponent).join('/');
 fs.writeFileSync(file,preview.replace(/(src|href)="\.\.\/\.\.\/(src|vendor|assets)\//g,(_,attr,dir)=>attr+'="'+prefix+'/'+dir+'/'));
}
function previewFiles(directory){
 if(!fs.existsSync(directory))return [];
 // Test evidence may retain generated HTML after its disposable runtime was
 // archived. These batches are validated by their own run, not as assets.
 if(path.basename(directory)==='verification.noindex')return [];
 if(path.basename(path.dirname(directory))==='output'&&['playwright','desktop-verification','desktop-verification.noindex','model-pipeline'].includes(path.basename(directory)))return [];
 const checkout=['index.html','src/app.js','scripts/check.cjs'].every(name=>fs.existsSync(path.join(directory,name)));
 if(checkout)return [];
 return fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
  const file=path.join(directory,entry.name);
  return entry.isDirectory()?previewFiles(file):entry.name==='preview.html'?[file]:[];
 });
}
module.exports={previewFiles,localAssetPath,writeModelPreview};
