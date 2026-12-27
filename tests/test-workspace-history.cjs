'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {betweenFunctions}=require('./helpers/production-source.cjs');
const source=fs.readFileSync(require.resolve('../src/app.js'),'utf8');
const context=vm.createContext({
 state:{furniture:[],name:'初始'},undoStack:[],redoStack:[],save(){},snapshot(){},renderAll(){},
 syncCutClipboard(){},validateSel(){},toast(){},FurnishElectrical:require('../src/core/electrical-core.js')
});
vm.runInContext('const snap=()=>JSON.stringify(state);'+betweenFunctions(source,'historyFrame','validateSel'),context);
const initial=JSON.stringify(context.state),expected=[initial];
function edit(fn){
 const before=JSON.stringify(context.state);
 fn(context.state);
 context.commit(before,false,{appearanceEdit:true});
 expected.push(JSON.stringify(context.state));
}
edit(s=>{s.furniture.push({id:'one',obj:'v 1 2 3\n'.repeat(135000)},{id:'two',name:'柜体'});s.spaceIgnored={note:'确认 🌻'};});
edit(s=>{s.furniture[1].name='柜体 B';});
edit(s=>{s.furniture.reverse();delete s.spaceIgnored;});
edit(s=>{s.furniture.shift();s.extra={a:[false,null,2],b:'\\n'};});
edit(s=>{s.furniture=[];});
assert.equal(typeof context.undoStack[0],'string');
assert(context.undoStack[1].fields);
const copy=context.readFrame(context.undoStack[1]);
copy.furniture[0].obj='mutated';
assert.equal(JSON.stringify(context.readFrame(context.undoStack[1])),expected[1]);
context.FurnishElectricalUI={assertEditable(){throw Error('blocked');}};
context.undo();assert.equal(context.undoStack.length,expected.length-1);assert.equal(context.redoStack.length,0);
delete context.FurnishElectricalUI;
for(let i=expected.length-2;i>=0;i--){context.undo();assert.equal(JSON.stringify(context.state),expected[i]);}
for(let i=1;i<expected.length;i++){context.redo();assert.equal(JSON.stringify(context.state),expected[i]);}
context.undo();edit(s=>{s.changed=true;});assert.equal(context.redoStack.length,0);
// Removing older entries must not break newer frames that share their payloads.
for(let i=0;i<152;i++){
 const before=JSON.stringify(context.state);
 context.state.edit=i;
 context.commit(before,false,{appearanceEdit:true});
}
assert.equal(context.undoStack.length,150);
for(let i=0;i<150;i++)context.undo();
assert.equal(context.state.edit,1);
console.log('PASS independent large/small history, exact undo/redo, reordering, protected edits and branches');

Object.assign(context,{structuredClone,FurnishLayers:{assertEditable(){}},getF:id=>context.state.furniture.find(f=>f.id===id)});
context.state={optional:undefined,furniture:[{id:'sofa',cx:5},{id:'other',obj:'v 1 2 3\n'.repeat(140000)}]};
const beforeMove=JSON.stringify(context.state);
context.mutate(()=>{context.getF('sofa').cx=15;},{sceneFirst:true,furnitureId:'sofa',appearanceEdit:true});
const afterMove=JSON.stringify(context.state);
assert.notEqual(afterMove,beforeMove);
context.undo();assert.equal(JSON.stringify(context.state),beforeMove);
context.redo();assert.equal(JSON.stringify(context.state),afterMove);
