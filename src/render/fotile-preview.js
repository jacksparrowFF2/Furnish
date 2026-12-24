/* Standalone preview: exactly one independent production appliance per page. */
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
const hob=document.body.dataset.appliance==='hob';
const ducted=document.body.dataset.appliance==='hood-03';
const f=ducted?{type:'rangehood_fotile_03_jcd10ta',w:900,d:355,h:515,mountHeight:0,hoodPanelOpen:false}:hob?{type:'stove_fotile_th36b',w:750,d:440,h:138,counterElevation:80}:{type:'rangehood_fotile_jcd10ta',w:900,d:350,h:520,mountHeight:0,hoodPanelOpen:false};
const scene=new THREE.Scene();scene.background=new THREE.Color('#e9e6e0');
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(devicePixelRatio);document.body.appendChild(renderer.domElement);
const camera=new THREE.PerspectiveCamera(35,innerWidth/innerHeight,.01,30),controls=new OrbitControls(camera,renderer.domElement);
scene.add(new THREE.HemisphereLight('#ffffff','#87796c',2));
for(const [x,y,z,power] of [[2,4,3,3],[-3,2,1,2]]){const light=new THREE.DirectionalLight('#ffffff',power);light.position.set(x,y,z);scene.add(light);}
// Use the same room reflection as the main viewport for the metal cover.
const options={};
if(!hob){
 const {RoomEnvironment}=await import('three/addons/environments/RoomEnvironment.js');
 const generator=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();
 try{
  const environment=generator.fromScene(room,.04);
  options.coverMaterial=(color,props)=>FurnishModelPrimitives.createMaterial(THREE,color,{...props,envMap:environment.texture});
 }finally{generator.dispose();room.dispose();}
}
let model=FurnishFotileModel.build(THREE,f,options);scene.add(model);
function view(kind){
 const target=ducted?[0,.60,0]:hob?[0,.08,0]:[0,.26,0];
 const position=ducted?(kind==='front'?[0,.72,2.55]:[1.48,1.30,2.04]):kind==='front'?(hob?[0,.55,1.2]:[0,.45,1.8]):kind==='top'?[0,1.5,.05]:(hob?[.75,.70,1.05]:[1.05,.75,1.45]);
 camera.position.set(...position);controls.target.set(...target);controls.update();
}
document.querySelector('#angle').onclick=()=>view('angle');document.querySelector('#front').onclick=()=>view('front');
const top=document.querySelector('#top');if(top)top.onclick=()=>view('top');
const panel=document.querySelector('#panel');if(panel)panel.onclick=()=>{
 f.hoodPanelOpen=!f.hoodPanelOpen;scene.remove(model);model.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
 model=FurnishFotileModel.build(THREE,f,options);scene.add(model);panel.textContent=f.hoodPanelOpen?'闭合面板':'打开面板';window.fotilePreview.model=model;
};
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.zoom=Math.min(1,camera.aspect*1.1);camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
view('angle');camera.zoom=Math.min(1,camera.aspect*1.1);camera.updateProjectionMatrix();renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
window.fotilePreview={scene,model,f,view};window.previewReady=true;
