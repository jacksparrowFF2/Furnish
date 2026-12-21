(function(root){
'use strict';
const supported=f=>f.type==='router_xiaomi_ra80'&&!f.obj;
function build(T,f){
 const P=root.FurnishProducts||require('../core/product-rules.js');
 const asset=root.FurnishRouterRA80Asset||(typeof require==='function'?require('../io/model-assets.js').local('router-xiaomi-ra80-blender-asset.js'):null);
 const model=root.FurnishStaticAssetModel||require('./static-asset-model.js');
 if(!asset)throw Error('未加载 RA80 路由器项目资产');
 return model.build(T,asset,{...f,h:P.height(f)},P.value(f,'mountHeight'));
}
// The sockets face the +X/-Z corner. Local coordinates are relative to the
// physical centre, in plan X, plan Y, up order used by furnish-network.
function portOffset(f,port){
 const heights={WAN:50,LAN1:69,LAN2:88,LAN3:107};
 if(!supported(f)||!Object.hasOwn(heights,port))throw Error('未知 RA80 网口');
 const k=56/Math.SQRT2/97;
 return [k*f.w,-k*f.d,(heights[port]/222-.5)*(f.h??222)];
}
const api={supported,build,portOffset};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishRouterRA80Model=api;
})(typeof globalThis!=='undefined'?globalThis:this);
