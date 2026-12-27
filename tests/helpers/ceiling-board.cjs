'use strict';
const assert=require('node:assert/strict');
// The painted face and the unpainted back together form the closed board.
module.exports=function boardPositions(model,face){
 const {id,part}=face.userData.ceiling;
 assert.equal(part,'flat');
 const backs=model.children.filter(m=>m.userData.ceiling.id===id&&m.userData.ceiling.part==='flat-back');
 assert.equal(backs.length,1);
 return [face,backs[0]].flatMap(m=>Array.from(m.geometry.attributes.position.array));
};
