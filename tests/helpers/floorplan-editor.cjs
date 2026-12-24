// DOM subset for the production editor's toolbar, SVG drawing and inspector.
const nodes=new Map();
const key=name=>name.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
const controls=selector=>surfaces.flatMap(el=>el.querySelectorAll(selector));
let surfaces=[];
class ClassList extends Set{
 contains(k){return this.has(k);}
 remove(...names){for(const k of names)this.delete(k);}
 toggle(k,on=!this.has(k)){if(on)this.add(k);else this.delete(k);return on;}
}
class Template{
 set innerHTML(html){
  surfaces=html.split(/(?=<div class="trace-work">|<section class="trace-sidebar")/).map(part=>{
   const el=new Element();el.innerHTML=part;return el;
  });
  if(surfaces.length!==3)throw Error('Unexpected editor template');
  this.content={children:surfaces};
  const canvas=$('#trace-canvas');
  canvas.firstElementChild=new Element();
 }
}
class Element{
 constructor(){this.dataset={};this.style={};this.classList=new ClassList();this.events={};this.value='';this.hidden=false;this.children=[];this.clientWidth=1200;this.clientHeight=800;this.offsetWidth=160;this.offsetHeight=60;}
 set innerHTML(html){
  this.htmlWrites=(this.htmlWrites||0)+1;
  this.html=html;
  this.children=[];
  for(const [tag,type] of html.matchAll(/<(\w+)[^>]*>/g)){
   const n=new Element();
   n.tagName=type;
   n.parentElement=this;
   n.disabled=/\bdisabled\b/.test(tag);
   for(const [,name,value] of tag.matchAll(/data-([\w-]+)="([^"]*)"/g))n.dataset[key(name)]=value;
   const id=tag.match(/\bid="([^"]+)"/)?.[1];
   if(id){
    n.value=tag.match(/\bvalue="([^"]*)"/)?.[1]||'';
    nodes.set('#'+id,n);
   }
   this.children.push(n);
  }
  for(const [,id,options] of html.matchAll(/<select[^>]+id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)){
   nodes.get('#'+id).value=options.match(/value="([^"]+)"/)?.[1]||'';
  }
 }
 get innerHTML(){return this.html||'';}
 insertAdjacentHTML(_,html){const old=this.children,previous=this.html||'';this.innerHTML=html;this.children=[...old,...this.children];this.html=previous+html;}
 querySelector(s){
  if(s.startsWith('[data-'))return this.querySelectorAll(s)[0];
  return $(s);
 }
 querySelectorAll(s){
  if(s.includes(','))return s.split(',').flatMap(k=>this.querySelectorAll(k));
  if(s[0]==='#')return this.children.filter(el=>el===nodes.get(s));
  if(s[0]!=='[')return this.children.filter(el=>el.tagName===s);
  const attr=s.match(/^\[data-([\w-]+)(?:="([^"]+)")?\]$/);
  if(!attr)return [];
  const name=key(attr[1]);
  return this.children.filter(n=>name in n.dataset&&(attr[2]===undefined||n.dataset[name]===attr[2]));
 }
 addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
 setAttribute(k,v){this[k]=String(v);}
 replaceChildren(...nodes){this.children=nodes;}
 getBoundingClientRect(){return {left:0,top:0,width:1200,height:800,right:1200,bottom:800};}
 append(...nodes){this.children.push(...nodes);}
 after(el){this.parentElement?.append(el);} before(){} scrollIntoView(){} focus(){} remove(){this.removed=true;} setPointerCapture(){}
 getScreenCTM(){return {a:1,b:0,inverse(){return {};}};}
 createSVGPoint(){return {x:0,y:0,matrixTransform(){return {x:this.x,y:this.y};}};}
}
const $=s=>{if(!nodes.has(s))nodes.set(s,new Element());return nodes.get(s);};$('#dlg').hidden=true;
const documentEvents={};
const document={createElement:tag=>tag==='template'?new Template():new Element(),querySelector:s=>nodes.get(s)||null,addEventListener(k,fn){(documentEvents[k]??=[]).push(fn);},removeEventListener(){},body:new Element()};

$('#layer-sidebar').hidden=true;
const globals={DOMPoint:class{constructor(x,y){this.x=x;this.y=y;} matrixTransform(){return this;}},document,$,window:{},switching:false,view:{x0:0,y0:0,s:1},svg:{clientWidth:1200,clientHeight:800},
 drawingRotation:()=>0,is3D:()=>false,syncPaneBtns(){},applyView(){},
 FurnishDrawing:require('../../src/core/drawing-core.js'),FurnishDesign:require('../../src/core/design-core.js')};
module.exports={globals,controls,documentEvents,$};
