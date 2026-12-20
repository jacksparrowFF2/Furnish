/* DL09: rigid feet, nested sleeves and translated desktop assembly. */
(function(root){
'use strict';
const P=()=>root.FurnishProducts||require('../core/product-rules.js');
const supported=f=>!!P().definition(f)?.liftDesk&&!f.obj;
function build(T,f){
 const asset=root.FurnishDL09MaxAsset||(typeof require==='function'?require('../io/model-assets.js').local('desk-dl09-max-blender-asset.js'):null);
 const [w,h,d]=asset.sizeMm,dy=P().height(f)-h,dx=(f.w-w)/2,dz=(f.d-d)/2;
 const model=root.FurnishStaticAssetModel||require('./static-asset-model.js');
 const group=model.build(T,asset,{...f,w,h,d},P().value(f,'mountHeight'));
 for(const part of group.children){
  const name=part.name,side=name.startsWith('left-')?-1:name.startsWith('right-')?1:0;
  const member=side?name.slice(name.indexOf('-')+1):name;
  if(member==='top'){
   part.scale.x=f.w/w;
   part.scale.z=f.d/d;
  }else if(side)part.position.x=side*dx/1000;
  else if(name==='bridge')part.scale.x=(520+2*dx)/520;
  else if(name!=='control-box'){
   part.position.x=dx/1000;
   part.position.z=dz/1000;
  }
  const fixed=/^(foot|pad-[ab]|lower|collar|bolt-[ab]|flange)$/.test(member);
  const middle=member==='middle'||member==='guide';
  part.position.y+=(fixed?0:middle?dy/2:dy)/1000;
 }
 return group;
}
const api={supported,build};
if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishLiftDeskModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
