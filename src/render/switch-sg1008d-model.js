(function(root){
'use strict';
const supported=f=>f.type==='switch_tplink_sg1008d'&&!f.obj;
function build(T,f){
 const P=root.FurnishProducts||require('../core/product-rules.js');
 const asset=root.FurnishSG1008DAsset||(typeof require==='function'?require('../io/model-assets.js').local('switch-tplink-sg1008d-blender-asset.js'):null);
 const model=root.FurnishStaticAssetModel||require('./static-asset-model.js');
 if(!asset)throw Error('未加载 TL-SG1008D 交换机项目资产');
 return model.build(T,asset,{...f,h:P.height(f)},P.value(f,'mountHeight'));
}
const api={supported,build};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishSG1008DModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
