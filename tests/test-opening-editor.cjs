// Execute the real editor's pointer handlers against a small DOM fixture.
// Geometry and persistence use production modules, including rejected drags.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../src/core/floorplan-core.js'),P=require('../src/core/project-core.js'),plans=require('../src/data/plans.js');
const {globals,$}=require('./helpers/floorplan-editor.cjs');
const d=C.fromPlan(plans.find(p=>p.id==='p10'),'custom_drag').draft,plan=C.build(d);let commits=0;
const context=require('./helpers/layer-context.cjs').createContext({...globals,FurnishDraft:C,FurnishProject:P,tr:s=>s,esc:s=>s,PLAN:plan,ROOMS:plan.rooms,state:{architecture:{draft:d,phase:'survey'},rooms:{},furniture:[],open:{}},store:{designs:[],work:{},customPlans:[]},PLANS:[plan],uid:()=> 'test',undoStack:[],redoStack:[],snap:()=>'',commit(){commits++;},renderAll(){},fitView(){},buildPlanList(){},toast(){},save(){},snapshot(){},confirm:()=>true});
vm.runInContext(fs.readFileSync(require.resolve('../src/ui/floorplan-editor.js'),'utf8'),context);
context.window.FurnishEditor.open();
const canvas=$('#trace-canvas'),event=(type,x,y,dataset={})=>{for(const fn of canvas.events[type]||[])fn({type,button:0,clientX:x,clientY:y,pointerId:1,target:{closest:()=>null,dataset},preventDefault(){}});};
const id='preset_window0',o=d.openings.find(o=>o.id===id),w=d.walls.find(w=>w.id===o.wall),x=w.a[0]+(w.b[0]-w.a[0])*o.t,y=w.a[1];
const gap=Math.round(C.openingReferences(d,id)[0].distance);event('pointerdown',x,y,{o:id});assert.equal($('#op-width').value,'1700');
event('pointermove',x+20,y);event('pointerup',x+20,y);assert.equal(Number($('#op-position').value),gap-200);assert.equal($('#trace-undo').disabled,false);
$('#trace-undo').onclick();event('pointerdown',x,y,{o:id});assert.equal(Number($('#op-position').value),gap);
event('pointermove',x+20,y);event('pointercancel',x+20,y);assert.equal(Number($('#op-position').value),gap);
event('pointerdown',x-85,y,{o:id,openingEnd:'-1'});event('pointermove',x-75,y);event('pointerup',x-75,y);assert.equal($('#op-width').value,'1600');
event('pointerdown',x,y,{o:id});event('pointermove',x+1000,y);event('pointerup',x+1000,y);assert.equal($('#op-width').value,'1600');assert.match($('#trace-status').textContent,/未应用/);
$('#op-width').value='1500';$('#op-width').oninput();assert.equal($('#trace-finish').disabled,true);assert.match($('#trace-status').textContent,/预览/);assert.equal(context.state.architecture.draft.openings.find(o=>o.id===id).length,1700);$('#op-cancel').onclick();assert.equal($('#op-width').value,'1600');$('#op-width').value='1500';$('#op-width').oninput();$('#op-apply').onclick();assert.equal($('#op-width').value,'1500');$('#trace-finish').onclick();assert.equal(context.state.architecture.draft.openings.find(o=>o.id===id).length,1500);assert.equal(commits,1);assert.equal(d.openings.find(o=>o.id===id).length,1700);
console.log('PASS opening move, one-step undo, pointer cancellation, endpoint resize, rejected collision, numeric attributes and saving the existing opening');
