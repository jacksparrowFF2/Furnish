(function(root){
'use strict';
const supported=f=>f.type==='filter_xiaoyuer_dbp10'&&!f.obj;
function build(T,f){
 const P=root.FurnishProducts||require('../core/product-rules.js');
 const asset=root.FurnishDBP10Asset||(typeof require==='function'?require('../io/model-assets.js').local('filter-xiaoyuer-dbp10-blender-asset.js'):null);
 const model=root.FurnishStaticAssetModel||require('./static-asset-model.js');
 if(!asset)throw Error('未加载 小鱼儿 DBP-10 过滤器项目资产');
 return model.build(T,asset,{...f,h:P.height(f)},P.value(f,'mountHeight'));
}
const api={supported,build};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishDBP10Model=api;
})(typeof globalThis!=='undefined'?globalThis:this);
