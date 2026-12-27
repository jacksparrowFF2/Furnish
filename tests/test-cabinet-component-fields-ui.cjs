'use strict';
process.env.FURNISH_TEST_PROJECT??=require('node:path').join(__dirname,'fixtures/fictional-workspace.furnish.json');
process.env.FURNISH_CABINET_UI_FLOW='cabinet-component-fields-ui';
require('./test-cabinet-ui.cjs');
