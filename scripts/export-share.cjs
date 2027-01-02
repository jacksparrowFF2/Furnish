'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {zipArchive} = require('./zip-archive.cjs');
const manifest = require('./share/manifest.json');
const library = require('../src/data/public-catalog.js');
const plan = require('./share/sample-plan.json');
const stock = require('../assets/models/public-models.json');

const root = path.resolve(__dirname, '..');
const folderName = 'Furnish-Share';
const omitted = new Set(manifest.omitted);
const privateReference = /projects[\\/]1601|custom_mv37igji|area_fmv\w+|fmv62bwbp1|FurnishData|1601装修/i;
const generated = ['README.md', 'package.json', 'src/data/plans.js', 'projects/demo/project.json', 'projects/workspace.furnish.json'];

function replace(source, pattern, replacement) {
  assert.ok(pattern.test(source), 'Share projection needs review: '+pattern);
  return source.replace(pattern, replacement);
}

function html(source) {
  source = source.replace(/<script src="([^"\n]+)"><\/script>\r?\n/g, (tag, name) =>
    omitted.has(name) || privateReference.test(name) ? '' : tag);
  // Every local script and stylesheet index.html still references must ship with the share build.
  for (const [, name] of source.matchAll(/<(?:script[^>]+src|link[^>]+href)="([^"#]+)"/g)) {
    if (/^(?:data:|https?:)/.test(name) || name === 'src/data/plans.js') continue;
    assert.ok(manifest.include.includes(name), 'Share projection needs review: '+name);
  }
  // The packaged scene uses ordinary daylight. The dedicated room presets
  // from the development workspace have their own project identifiers.
  source = replace(source, /interiorDaylight=FurnishInteriorDaylight\.create\([^\n]+\);/, 'interiorDaylight=undefined;');
  source = source.replace(/interiorDaylight\.(setDisplayHDR|prepareGlass)\(/g, 'interiorDaylight?.$1(');
  source = replace(source, /FurnishInteriorDaylight\.linkedFloorWindows\(finishPlan,roomId\)/, '[]');
  source = replace(source, /^  FurnishBathHeaterModel\.installRaster\(THREE\);\r?\n/m, '');
  source = replace(source, /FurnishKitchenCountertopApplianceModel\.asset\(f\)\?\.id/, 'undefined');
  source = replace(source, /^  if\(typeof FurnishSinkModel!=='undefined'&&FurnishSinkModel\.supported\(f\)\)\{[^\n]+\r?\n/m, '');
  source = source.replaceAll(":typeof FurnishSinkModel!=='undefined'&&FurnishSinkModel.supported(f)?M(FurnishProducts.value(f,'counterElevation')):0", ':0');
  source = replace(source, /<button[^\n]+id="vBlender"[^\n]+<\/button>/, '');
  for (const name of omitted) {
    if (!name.startsWith('src/render/')) continue;
    const definition = fs.readFileSync(path.join(root, name), 'utf8').match(/\broot\.(Furnish\w+)\s*=\s*api\b/)?.[1];
    if (definition) source = source.replaceAll(definition+'.supported(', 'globalThis.'+definition+'?.supported(');
  }
  return source;
}

function dataCatalog(source) {
  source = replace(source, /\/\/ Local plan Y[\s\S]*?(?=const isAssemblyItem)/, 'const furnitureAssemblies=new Map();\n');
  source = replace(source, /const LIB = \[[\s\S]*?(?=const TYPE_PRICE)/, 'const LIB = '+JSON.stringify(library)+';\n');
  source = replace(source, /const retiredCurtains=\[[\s\S]*?(?=const findItem)/, 'const retiredCurtains=[],retiredItems=[];\n');
  return replace(source, /LIB\.find\(c=>c\.cat==='阳台柜'\)\.items\.includes\(it\)/, "LIB.find(c=>c.cat==='阳台柜')?.items.includes(it)");
}

function productRules(source) {
  source = replace(source, /const mijiaCurtainMotor=Object\.freeze\(\{[\s\S]*?const curtainMotors=Object\.freeze\(\[[^\n]+\);/,
    'const mijiaCurtainMotor=Object.freeze({}),mijiaCurtain3Motor=Object.freeze({}),curtainMotors=Object.freeze([]);');
  source = replace(source, /washer:\{\.\.\.washer\},/, "washer:{...laundry,kind:'洗衣机',laundryKind:'washer'},");
  return source;
}

function projectSource(name, bytes) {
  if (!/\.(?:html?|[cm]?js|json|css|md|txt)$/i.test(name)) return bytes;
  let source = bytes.toString('utf8');
  if (name === 'index.html') source = html(source);
  if (name === 'src/data/catalog.js') source = dataCatalog(source);
  if (name === 'src/core/product-rules.js') source = productRules(source);
  if (name === 'src/core/style-core.js') source = replace(source, /const architecturalPaint=[^\n]+;/, 'const architecturalPaint=()=>undefined;');
  if (name === 'src/render/sink-model.js') {
    source = replace(source, /^\/\* ARROW[^\n]+\*\//, '/* Common configurable sinks. Dimensions in mm. */');
    source = replace(source, /const supported=[\s\S]*?(?=function floorHole)/, 'const buildDrain=()=>null;\n');
    source = replace(source, /function build\(T,f\)\{[\s\S]*?(?=function buildNotched)/, '');
    source = replace(source, /const api=\{supported,build,buildDrain,/, 'const api={buildDrain,');
  }
  if (name === 'scripts/serve.cjs') {
    source = replace(source, /FURNISH_PORT\|\|8765/, 'FURNISH_PORT||8766');
    // Editing, workspace history and interactive export use the shared server.
    source = replace(source, /const blender=require\('\.\/blender-server\.cjs'\)\.create\(root\);/, 'const blender={busy:false,handle:async()=>false,close(){}};');
  }
  source = source.replace(/require\('\.\.\/io\/model-assets\.js'\)\.local\([^\n]+?\)/g, 'null');
  return source.replace(/\brequire\(\s*['"](\.[^'"\n]+)['"]\s*\)/g, (original, dependency) => {
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(name), dependency));
    return privateReference.test(resolved) || omitted.has(resolved) ? 'null' : original;
  });
}

function write(directory, name, data) {
  const file = path.join(directory, name);
  fs.mkdirSync(path.dirname(file), {recursive:true});
  fs.writeFileSync(file, data, {flag:'wx'});
}

function sampleWorkspace(directory) {
  const dataset = require(path.join(directory, 'src/data/catalog.js'));
  const workState = require(path.join(directory, 'src/core/work-state.js'));
  const core = require(path.join(directory, 'src/core/repository-core.js'));
  const project = require(path.join(directory, 'src/core/project-core.js'));
  const colorFor = type => dataset.library.flatMap(c => c.items).find(item => item[0] === type)?.[4] ?? '#a8b6c4';
  let id = 0;
  const work = workState.create({makeId:()=>`sample-${++id}`,colorFor,materials:dataset.materials}).fresh(plan);
  const name = '样例布置', designId = 'public-sample';
  const v = Math.max(2, project.formatVersion([work]));
  const workspace = core.validate({v,planId:plan.id,work:{[plan.id]:work},customPlans:[],designs:[
    {id:designId,planId:plan.id,name,ts:1,editable:true,work}
  ],activeDesigns:{[plan.id]:designId}});
  write(directory, 'projects/workspace.furnish.json', core.text(workspace,{validated:true}));
}

function build(output, {pages=false}={}) {
  output = path.resolve(output);
  assert.ok(pages||output.endsWith('.zip'), 'Pass a new .zip output path');
  assert.ok(!fs.lstatSync(output,{throwIfNoEntry:false}), 'Output already exists');
  assert.deepEqual(stock.files, [], 'Review new public static models before adding them to this package');
  assert.deepEqual([...new Set(library.flatMap(category=>category.items.map(item=>item[0])))].sort(), [...stock.builtInTypes].sort());
  assert.ok(new Set(manifest.include).size===manifest.include.length);
  const include = pages ? manifest.include.filter(name=>/^(?:index\.html$|manifest\.webmanifest$|LICENSE$|(?:assets|src|styles|vendor)\/)/.test(name)) : manifest.include;
  fs.mkdirSync(path.dirname(output), {recursive:true});
  const staging = fs.mkdtempSync(path.join(path.dirname(output), '.share-build-'));
  try {
    for (const name of include) {
      assert.match(name,/^(?:index\.html|manifest\.webmanifest|LICENSE|(?:assets|src|styles|vendor|scripts|templates\/interactive-demo)\/[\w./-]+)$/);
      assert.ok(!name.split('/').some(segment=>segment.startsWith('.'))&&!privateReference.test(name), name);
      const file = path.join(root, name);
      assert.equal(fs.realpathSync(file), file);
      assert.ok(fs.statSync(file).isFile());
      const content = projectSource(name, fs.readFileSync(file));
      write(staging, name, pages&&name==='index.html'
        ? replace(content, /<html lang="zh-CN">/, '<html lang="zh-CN" data-furnish-static>')
        : content);
    }
    write(staging, 'src/data/plans.js', `;(function(root){const plans=${JSON.stringify([plan],null,2)};if(typeof module==='object'&&module.exports)module.exports=plans;else root.FurnishPlans=plans;})(globalThis);\n`);
    if (!pages) {
      write(staging, 'README.md', fs.readFileSync(path.join(__dirname, 'share/README.md')));
      write(staging, 'package.json', JSON.stringify({name:'furnish-share',private:true,scripts:{start:'node scripts/serve.cjs --open'}},null,2)+'\n');
      write(staging, 'projects/demo/project.json', JSON.stringify({format:1,planId:plan.id},null,2)+'\n');
      sampleWorkspace(staging);
    }
    const entries = [...include,...(pages?['src/data/plans.js']:generated)].sort().map(name=>{
      const bytes = fs.readFileSync(path.join(staging, name));
      if (/\.(?:html?|[cm]?js|json|css|md|txt)$/i.test(name)) assert.ok(!privateReference.test(bytes.toString('utf8')), 'Private project reference in '+name);
      return [folderName+'/'+name,bytes];
    });
    if (pages) fs.renameSync(staging, output);
    else fs.writeFileSync(output, zipArchive(entries,{compress:true}), {flag:'wx'});
    return {output,files:entries.length,modelTypes:stock.builtInTypes.length};
  } finally {
    fs.rmSync(staging,{recursive:true,force:true});
  }
}

if (require.main===module) {
  try {
    const args = process.argv.slice(2);
    const pages = args[0]==='--pages';
    if (args.length!==(pages?2:1)) throw Error('Usage: node scripts/export-share.cjs <new-output.zip> | --pages <new-directory>');
    console.log(JSON.stringify(build(args.at(-1),{pages}),null,2));
  } catch(error) {
    console.error(error);
    process.exitCode=1;
  }
}
module.exports={build};
