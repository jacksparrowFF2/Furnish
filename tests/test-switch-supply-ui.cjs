'use strict';
process.env.FURNISH_CABINET_UI_FLOW='switch-supply-ui';
process.env.FURNISH_TEST_PROJECT=require.resolve('./fixtures/fictional-workspace.furnish.json');
require('./test-cabinet-ui.cjs');
