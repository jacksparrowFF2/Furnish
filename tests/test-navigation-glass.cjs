'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
const glass={visible:true,transmission:.72},opaque={visible:true},clipped={...glass,clippingPlanes:[{}]};
const slots=[glass,opaque,clipped],single={isMesh:true,material:glass},multi={isMesh:true,material:slots};
const ctx=vm.createContext({
 scene:{traverseVisible(fn){[single,multi].forEach(fn);}},
 THREE:{MeshBasicMaterial:class{constructor(props){Object.assign(this,props);}}},
 opt:{mode:'orbit'},camera:{},orbit:{target:{}},materialLook:false,anim:null,fly:null,
 daylightGesture:()=>false,prepareRasterScene(){},drawPreparedScene(){return single.material;}
});
vm.runInContext(html.slice(html.indexOf('let navigationGlass'),html.indexOf('function renderScene(onlySun'))+
 html.slice(html.indexOf('function drawRasterScene('),html.indexOf('function drawPreparedScene(')),ctx);
assert.throws(()=>ctx.withNavigationGlass(()=>{
 assert.equal(single.material.transparent,true);
 assert.equal(multi.material[0],single.material);
 assert.equal(multi.material[1],opaque);
 assert.equal(multi.material[2],clipped);
 throw Error('draw failed');
}),/draw failed/);
assert.equal(single.material,glass);
assert.equal(multi.material,slots);
const draw=(live=true)=>ctx.drawRasterScene(false,live);
assert.equal(draw(),glass);
for(const start of ['wheelSettle=1','fly={}','daylightGesture=()=>true']){
 vm.runInContext(start,ctx);
 assert.notEqual(draw(),glass);
 assert.equal(draw(false),glass,'capture retains glass');
 ctx.materialLook=true;assert.equal(draw(),glass);ctx.materialLook=false;
 vm.runInContext('wheelSettle=0;fly=null;daylightGesture=()=>false',ctx);
 assert.equal(draw(),glass);
}
console.log('PASS navigation glass, settled frame, capture, clipping, material preview and error restoration');
