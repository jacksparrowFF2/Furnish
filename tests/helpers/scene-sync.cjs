'use strict';
// Passive renderer dependencies for tests exercising the production sync cache.
module.exports=function prepareScene(ctx){
 Object.assign(ctx,{
  furnG:{},sinkServices:{build(){}},waterShown:false,bypassShown:false,coverShown:false,
  FurnishWaterUI:{active:()=>false,examples:()=>false,bypass:()=>false,cover:()=>false},
  FurnishElectricalUI:{active:()=>false},updateEffectControls(){},gtaoButton:{hidden:false},
  bloomRevision:0,interiorDaylight:null,syncElectrical(){},
  demo:false,rehearsal:false,tourActive:false,wallView:null,
  FurnishElectricalBoxModel:require('../../src/render/electrical-box-model.js'),
  materialLook:false,materialEntries:null,materialLighting:undefined,
  releaseViewportIfIdle(){},updateIndoorDaylight(){},daylightGeometryRevision:0,doors:[]
 });
};
