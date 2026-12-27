'use strict';
// Fictional workspaces have no private catalog. Load only the production
// assets used by this test, both on the current page and after reload.
module.exports=async function installAssets(page,...names){
 const root=require('node:path').resolve(__dirname,'../..');
 const entries=require('../../scripts/project-models.cjs').registered(root).flatMap(p=>p.assets);
 const data={};
 for(const name of names){
  const entry=entries.find(asset=>asset.name===name);
  if(!entry)throw Error('Missing registered test asset '+name);
  data[name]=require('../../src/io/model-assets.js').local(require('node:path').basename(entry.path));
 }
 const install=assets=>{Object.assign(window,assets);};
 await page.addInitScript(install,data);
 await page.evaluate(install,data);
};
