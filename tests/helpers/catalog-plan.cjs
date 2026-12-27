'use strict';
// Load the complete registered project catalogue containing the requested model into the test page without switching to a real
// workspace or entering the new-project preparation wizard.
module.exports=async function activateCatalog(page,assetName){
 const root=require('node:path').resolve(__dirname,'../..');
 const project=require('../../scripts/project-models.cjs').registered(root)
  .find(p=>p.assets.some(asset=>asset.name===assetName));
 if(!project)throw Error('Missing verification asset: '+assetName);
 await page.evaluate(async id=>{
  await FurnishModelAssets.discover(PLAN.id);
  await FurnishModelAssets.activate(id);
  if(!FurnishModelAssets.hasProject())throw Error('Verification catalogue not active');
 },project.planId);
 return project.planId;
};
