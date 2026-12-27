// Explicit units carry dimension 1. Bare literals acquire the field unit
// on addition, or act as scalars in products. Never evaluate user code.
(function(root){
 'use strict';
 function parse(source,{base,unit='mm',min=-Infinity,max=Infinity}={}){
  const fail=()=>{throw Error('请输入完整且单位匹配的算式');};
  if(typeof source!=='string'||source.length>160)fail();
  let s=source.trim().toLowerCase().replace(/(\d+)米(\d)(?![\d.毫米厘米])/g,'$1.$2m');
  const rel=s.match(/^([+*/-])=/)?.[1];
  if(rel){if(!Number.isFinite(base))fail();s=s.slice(2);}
  let i=0;
  function take(re){
   while(/\s/.test(s.charAt(i)))i++;
   const token=s.slice(i).match(re)?.[0];if(token)i+=token.length;return token;
  }
  function atom(){
   const sign=take(/^[+-]/)==='-'?-1:1;
   if(take(/^\(/)){const q=sum();if(!take(/^\)/))fail();q.v*=sign;return q;}
   const n=take(/^(?:\d+(?:\.\d+)?|\.\d+)/);if(!n)fail();
   const u=take(/^(?:mm|cm|m|毫米|厘米|米|°|%)/);
   const scale=unit==='mm'?{mm:1,cm:10,m:1000,毫米:1,厘米:10,米:1000}[u]:u===unit?1:null;
   if(u&&!scale)fail();
   return {v:sign*Number(n)*(scale||1),dim:!!u};
  }
  function product(){
   const a=atom();let op;
   while((op=take(/^[*/]/))){
    const b=atom();if(b.dim&&(a.dim||op==='/'))fail();
    if(op==='/'&&!b.v)throw Error('除数不能为零');
    a.v=op==='*'?a.v*b.v:a.v/b.v;a.dim||=b.dim;
   }return a;
  }
  function sum(){
   const a=product();let op;
   while((op=take(/^[+-]/))){const b=product();a.v+=op==='+'?b.v:-b.v;a.dim||=b.dim;}return a;
  }
  const {v,dim}=sum();if(i!==s.length||dim&&(rel==='*'||rel==='/'))fail();
  const value=rel==='+'?base+v:rel==='-'?base-v:rel==='*'?base*v:rel==='/'?base/v:v;
  if(!Number.isFinite(value))fail();
  if(value<min||value>max)throw Error('允许范围 '+min+' – '+max+' '+unit);
  return value;
 }
 const step=(kind,e)=> ( {ratio:[.01,.1,.001],count:[1,1,1],rotation:[1,15,1],angle:[1,15,.1],board:[1,5,.1],gap:[.5,1,.1]}[kind]||[1,10,.1] )[e.altKey?2:e.shiftKey?1:0];
 const api={parse,step};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.FurnishQuantity=api;
})(globalThis);
