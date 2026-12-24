'use strict';
// Reopen the stage menu after each choice, just as a user would.
module.exports=page=>async (id,section)=>{
 const tool=page.locator('[data-work-tool="'+id+'"]');
 if(!await tool.isVisible()){
  const stage=section?'design-'+section:await page.locator('#workspace-tools').getAttribute('data-section');
  await page.locator('#project-stage-actions [data-project-action="'+stage+'"]').click();
 }
 await tool.click();
 await page.locator('#workspace-tools').waitFor({state:'hidden'});
};
