'use strict';
// A clean editor closes directly. Discard only the cabinet draft if prompted.
module.exports=async page=>{
 await page.locator('#dlgActions [data-i="0"]').click();
 const discard=page.locator('.cabinet-design dialog[open] [data-draft-exit] [data-discard]');
 if(await discard.isVisible())await discard.click();
};
