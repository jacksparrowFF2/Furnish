'use strict';
const assert=require('node:assert/strict');
const R=require('../src/io/network-report.js');
const bounds={x:0,y:0,w:10000,h:9000},plan={bounds,rooms:[],walls:[]};
const route={kind:'network',name:'<机柜>',points:[{x:0,y:0,z:0},{x:3000,y:4000,z:0}]};
function analyze(routes){
 const work={wireRoutes:routes,furniture:[]},before=JSON.stringify(work);
 const result=R.analyze(plan,work,'<测试>');
 assert.equal(JSON.stringify(work),before);
 return result;
}
const a=analyze([route,{...route,kind:'power'}]),b=analyze(Array(11).fill(route));
assert.equal(a.total,5000);
assert.equal(analyze([]).total,null);
const missing=analyze([{...route,points:[{...route.points[0],furnitureId:'gone'},route.points[1]]}]);
assert.equal(missing.total,null);
assert.match(R.sheets([missing,a],new Map(),bounds)[0],/暂不比较/);
const pages=R.sheets([a,b],new Map([[a,[[300,400],[400,450]]]]),bounds,['<script>']);
assert.equal(pages.length,6);
assert.match(pages[0],/50.00 米/);
assert.match(pages[1],/原弱电箱/);
assert.doesNotMatch(pages[3],/原弱电箱/);
assert.doesNotMatch(pages.join(''),/<测试>|<机柜>|<script>/);
console.log('network report OK');
