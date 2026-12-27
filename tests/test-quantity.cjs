'use strict';
const assert=require('node:assert/strict'),{parse,step}=require('../src/core/quantity.js');
for(const [s,v] of Object.entries({'1800-18*2':1764,'(2400-36)/3':788,'86*3+4*2':266,'180cm':1800,'1米8':1800,'1.8m':1800,'1.8m-50mm':1750,'60cm+18mm':618,'-100':-100,'-=100':1700,'+=100':1900,'*=2':3600,'/=3':600,'0':0,'2*(3厘米+5毫米)':70}))assert.equal(parse(s,{base:1800}),v);
for(const s of ['','混合值','1米88','1/0','1800/','30°','3m*4cm','10/2m','NaN','0x10','alert(1)','1 2','2**3','*=2m','/=0','1e4','(5'])assert.throws(()=>parse(s,{base:1}));
assert.throws(()=>parse('-100',{min:0}));assert.throws(()=>parse('+=5'));
assert.equal(parse('90°',{unit:'°'}),90);
assert.equal(step('angle',{shiftKey:true}),15);assert.equal(step('gap',{}),.5);assert.equal(step('length',{altKey:true}),.1);
console.log('PASS quantities');
