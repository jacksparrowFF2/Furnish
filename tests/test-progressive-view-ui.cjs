process.env.FURNISH_CABINET_UI_FLOW='progressive-view-ui';
process.env.FURNISH_TEST_PROJECT||=require('node:path').join(__dirname,'fixtures/fictional-workspace.furnish.json');
require('./test-cabinet-ui.cjs');
