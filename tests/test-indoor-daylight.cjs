'use strict';
const assert=require('node:assert/strict');
const C=require('../src/core/indoor-daylight-core.js');
const {softDaylight}=require('../src/core/lighting-core.js');

const room=(x,X)=>({poly:[[x,-1],[X,-1],[X,1],[x,1]],bottom:0,top:2.7});
const rooms=[room(-2,0),room(.10,2.1)];
const outside={axis:0,plane:-2.05,near:-2.10,far:-2,start:-.64,end:.64,bottom:.45,top:1.97};
const indoors={...outside,plane:.05,near:0,far:.1,bottom:0,top:2.1};
const bounds=[-2.1,-1.1,2.2,1.1],light={direction:[-1,1,0],sun:2.7,world:[.35,.38,.44],sky:1,sunColor:[1,.91,.78]};
function geometry({open=true,windowOpen=true,floor=.68,curtain=false,cabinet,dropped=false,insidePane,lowShelf=false,mullion=0,wallCover,furnitureCover}={}){
 const values=[];
 function box(x,y,z,X,Y,Z,color=.55,transmit=0){
  const corners=[[x,y,z],[X,y,z],[X,Y,z],[x,Y,z],[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]];
  for(const quad of [[0,1,2,3],[7,6,5,4],[0,3,7,4],[1,5,6,2],[0,4,5,1],[3,2,6,7]]){
   for(const [a,b,c] of [[0,1,2],[0,2,3]])values.push(...corners[quad[a]],...corners[quad[b]],...corners[quad[c]],color,color,color,transmit);
  }
 }
 box(-2.1,-.05,-1.1,2.2,0,1.1,floor);
 box(-2.1,2.7,-1.1,2.2,2.75,1.1);
 box(-2.1,0,-1.1,2.2,2.7,-1);
 box(-2.1,0,1,2.2,2.7,1.1);
 box(2.1,0,-1,2.2,2.7,1);
 if(windowOpen){
  box(-2.1,0,-1,-2,.45,1);
  box(-2.1,1.97,-1,-2,2.7,1);
  box(-2.1,.45,-1,-2,1.97,-.64);
  box(-2.1,.45,.64,-2,1.97,1);
  box(-2.066,.45,-.64,-2.048,1.97,.64,0,.88);
  if(mullion)box(-2.08,.45,-mullion,-2.02,1.97,mullion);
  if(curtain==='leftPane'||curtain==='rightPane'){
   const side=curtain==='leftPane'?-.68:0;
   box(-1.98,.40,side,-1.95,2.03,side+.68);
  }else if(curtain)box(-1.88,.17,-.8,-1.84,2.28,curtain==='half'?0:.8,.18);
 }else box(-2.1,0,-1,-2,2.7,1);
 if(cabinet==='at-window')box(-1.83,0,-.73,-1.56,2.33,.73,.25);
 if(cabinet==='away')box(-.83,0,.64,-.56,2.33,1,.25);
 if(lowShelf)box(-1.35,.32,-.53,-.6,.37,.53,.12);
 if(wallCover)box(...wallCover);
 if(insidePane!==undefined)box(-1.12,-.05,-1.10,-1.10,2.75,1.10,0,insidePane);
 if(open){
  box(0,0,-1,.1,2.1,-.48);
  box(0,0,.48,.1,2.1,1);
  box(0,2.1,-1,.1,2.7,1);
 }else box(0,0,-1,.1,2.7,1);
 if(dropped)box(-2.10,2.35,-1.10,0,2.4,1.10);
 for(const cover of furnitureCover??[])box(...cover);
 return new Float32Array(values);
}
function prepare(settings,receivers,window=outside){
 const triangles=geometry(settings),count=triangles.length/C.stride;
 const ceilings=settings?.dropped==='marked'?[[count-12,count]]:[];
 const furnitureTriangleStart=count-12*(settings?.furnitureCover?.length??0);
 return C.prepare({rooms,openings:[window,indoors],geometry:triangles,ceilings,furnitureTriangleStart,bounds,ground:-.055,receivers});
}
function finish(run){
 let result=run.next();
 while(!result.done)result=run.next();
 return result.value;
}
function bake(settings,bounces,source=light){return finish(C.bake(prepare(settings),source,{bounces}));}
function halfValue(bits){
 const exponent=(bits>>10)&31,fraction=bits&1023;
 return (bits&0x8000?-1:1)*(exponent?(1+fraction/1024)*2**(exponent-15):fraction*2**-24);
}
function sample(field,roomIndex,p,direction,volume=field.volume){
 const [x,y,z]=p.map((value,i)=>Math.round((value-field.origin[i])/field.step[i]));
 const at=4*(x+direction*field.nx+field.width*(z+field.depth*(y+roomIndex*field.ny)));
 return halfValue(volume[at]);
}
assert.deepEqual(C.exteriorOpenings(rooms,[outside,indoors]),[outside]);
assert.equal(C.openingInteriorSide(rooms,outside),1,'the window faces the room on its positive side');
assert.equal(C.openingInteriorSide([room(-4,-2.1)],outside),-1,'the same wall opening can face the other way');
assert.equal(C.openingInteriorSide(rooms,indoors),0,'a two-sided room opening has no exterior direction');
assert.equal(C.openingAdjacentRoom(rooms,outside,1),0,'the room next to the exterior window owns the refinement');
assert.equal(C.openingAdjacentRoom(rooms,outside,-1),-1,'the exterior side has no room floor');
const touchingRooms=[room(-2,0),room(0,2.1)];
assert.equal(C.wallSpanRoom(touchingRooms,2,0,-1.5,0),1,'the room owns the whole wall up to its actual corner');
assert.equal(C.wallSpanRoom(touchingRooms,2,0,-.1,.1),0,'a wall spanning two rooms uses dynamic room lookup');
assert.equal(C.wallSpanRoom([room(-2,-.2),room(.2,2.1)],2,0,-.5,.5),0,'a gap invalidates a constant room');
assert.equal(C.wallSpanRoom([{polys:touchingRooms.map(r=>r.poly)}],2,0,-.5,.5),1,'joined polygons can share a single room');
const seamFixture={rooms:touchingRooms,openings:[outside],geometry:new Float32Array(),bounds,ground:-.055};
{
 const wall={face:4,axis:2,uAxis:0,vAxis:1,plane:0,x:1,y:1,cols:1,rows:1,step:.12,
  surfacePoints:new Float32Array([-.002,1.25])};
 const roomCode=chart=>finish(C.bake(C.prepare({...seamFixture,receivers:{width:3,height:3,charts:[chart]}}),
  light,{bounces:1})).receiverField.data[19];
 assert.equal(roomCode(wall),0x4000,'the coarse room mask switches before the actual corner');
 assert.equal(roomCode({...wall,surfaceRooms:new Uint8Array([1])}),0x3c00,
  'the verified wall room stays valid in the atlas beside the actual corner');
}
const seamScene=C.prepare(seamFixture);
const seamDaylight=finish(C.bake(seamScene,light,{bounces:1}));
const wholeDaylight=finish(C.bake(C.prepare({...seamFixture,rooms:[room(-2,2.1)]}),light,{bounces:1}));
assert.equal(seamDaylight.samples,wholeDaylight.samples,'a planning boundary does not create or remove physical probes');
for(const [r,grid] of seamScene.grids.entries()){
 const shared=grid.sharedProbes;
 assert(shared?.some(value=>value>=0),'each side of the open seam reuses its neighbor probe');
 for(let i=0;i<shared.length;i++){
  if(shared[i]<0)continue;
  const {nx,nz,ny,width}=seamDaylight,x=i%nx,z=Math.floor(i/nx)%nz,layer=Math.floor(i/(nx*nz));
  for(let face=0;face<6;face++){
   const row=x+face*nx+z*width;
   const stitched=4*(row+width*nz*(layer+r*ny)),whole=4*(row+width*nz*layer);
   assert.deepEqual(seamDaylight.volume.subarray(stitched,stitched+4),wholeDaylight.volume.subarray(whole,whole+4),
    'both sides of the planning seam use the same axial lighting as the undivided room');
  }
 }
}
const divider=(x,transmit)=>Float32Array.from([
 x,0,-1,x,2.7,-1,x,2.7,1,.6,.6,.6,transmit,
 x,0,-1,x,2.7,1,x,0,1,.6,.6,.6,transmit
]);
{
 const input={rooms,openings:[outside,indoors],geometry:geometry(),bounds,ground:-.055};
 const baseline=C.prepare(input);
 const openingHalf=(owner,x,X)=>({owner,poly:[[x,-.45],[X,-.45],[X,.45],[x,.45]]});
 const withDoor=C.prepare({...input,floorDoorways:[openingHalf(0,-.02,.05),openingHalf(1,.05,.12)]});
 const roomAt=(x,z)=>withDoor.mask[4*(Math.floor((x-bounds[0])/(bounds[2]-bounds[0])*withDoor.mw)+
  withDoor.mw*Math.floor((z-bounds[1])/(bounds[3]-bounds[1])*withDoor.mh))];
 assert.equal(roomAt(.025,0),1,'the floor on the first half belongs to the first room');
 assert.equal(roomAt(.075,0),2,'the other half keeps its own room');
 assert.equal(roomAt(.05,.65),0,'wall space outside the door is not filled');
 assert.deepEqual(withDoor.owners,baseline.owners,'actual room probe positions stay intact');
 assert.deepEqual(withDoor.portals,baseline.portals,'an internal doorway cannot become an exterior aperture');
}
{
 const charts=[{floorRoom:0,plane:0,windowFloor:true},{floorRoom:1,plane:0}];
 const [edge]=C.floorSeams(touchingRooms,charts);
 assert.equal(edge.length,2);
 assert.deepEqual(C.floorSeams(rooms,charts),[],'a wall-width gap has no shared floor edge');
 assert.deepEqual(C.floorSeams(touchingRooms,[charts[0],{...charts[1],plane:.015}]),[],
  'a change in floor elevation has no shared receiver');
 const floor=[-2,0,-1,-2,0,1,2.1,0,1,.6,.6,.6,0,-2,0,-1,2.1,0,1,2.1,0,-1,.6,.6,.6,0];
 const cols=Math.round(edge.length/C.floorSeamStep)+1,rows=Math.round(2*C.floorSeamReach/C.floorSeamStep)+1;
 const x=1,y=1,width=cols+2,height=rows+2,receivers={width,height,charts:[],seams:[{...edge,x,y,cols,rows}]};
 const fixture={...seamFixture,receivers,floorTriangles:2};
 const solve=(values)=>finish(C.bake(C.prepare({...fixture,geometry:Float32Array.from(values)}),light,{bounces:1}));
 const field=solve(floor).receiverField;
 assert.equal(field.seams.length,1);
 const middleRow=y+(rows-1)/2;
 const center=4*(x+(cols-1)/2+middleRow*width);
 assert.equal(field.data[center+3],0x3c00,'a supported open edge receives an absolute daylight sample');
 assert(halfValue(field.data[center])>0);
 for(const transmission of [0,.64]){
  const separated=solve([...floor,...divider(0,transmission)]).receiverField;
  assert.equal(separated.seams.length,0,'walls and glazing retain independent floor lighting');
 }
 const halfWall=divider(0,0).map((value,i)=>i%13===2||i%13===5||i%13===8?(value-1)/2:value);
 const partial=solve([...floor,...halfWall]).receiverField;
 const coverageAt=z=>{
  const column=Math.round((z-edge.origin[1])*edge.direction[1]/C.floorSeamStep);
  return partial.data[4*(x+column+middleRow*width)+3];
 };
 assert.equal(coverageAt(-.5),0,'the covered half has no shared irradiance');
 assert.equal(coverageAt(.5),0x3c00,'the open half retains shared irradiance');
}
for(const transmission of [0,.64]){
 const divided=C.prepare({...seamFixture,geometry:divider(0,transmission)});
 finish(C.bake(divided,light,{bounces:1}));
 assert(divided.grids.every(grid=>!grid.sharedProbes),'a physical wall or pane separates touching room polygons');
}
const edgeProbeX=Math.min(...seamScene.grids[1].points.map(point=>point.px));
const paneAtProbe=C.prepare({...seamFixture,geometry:divider(edgeProbeX,.64)});
finish(C.bake(paneAtProbe,light,{bounces:1}));
assert(paneAtProbe.grids.every(grid=>!grid.sharedProbes),'a pane coinciding with the nearest probe also blocks the seam');
const open=bake(),walled=bake({open:false}),sealed=bake({windowOpen:false}),dark=bake({floor:.04}),closedCurtain=bake({curtain:true});
const first=bake({},1),firstDark=bake({floor:.04},1),second=bake({},2),fourth=bake({},4);
const halfCurtain=bake({curtain:'half'});
const cabinetAtWindow=bake({cabinet:'at-window'}),cabinetAway=bake({cabinet:'away'});
const at=[-1.25,.9,.19],next=[.63,.9,.19];
const towardLeft=1,down=3;
const windowSections=(field,point=at,detail=false)=>{
 const [x,y,z]=point.map((value,i)=>Math.round((value-field.origin[i])/field.step[i]));
 const start=4*(x+field.windowWidth*(z+field.depth*(y+(detail?field.height:0))));
 return [...field.windowVolume.slice(start,start+4)];
};
{
 const layers=[];
 function pane(x,y,z,top,end,transmit){
  const corners=[[x,y,z],[x,top,z],[x,top,end],[x,y,end]];
  for(const triangle of [[0,1,2],[0,2,3]])layers.push(...triangle.flatMap(i=>corners[i]),.6,.6,.6,transmit);
 }
 pane(-2.05,.1,-1,2.2,1,.75);
 pane(-2.05,.2,-2,2.3,.92,.25);
 // Off-axis geometry exercises area-based splits without blocking this window.
 for(let i=0;i<64;i++){
  const y=(i%8)*.3,z=3+(i>>3)*.22;
  pane(-3-(i%5)*.53,y,z,y+.23,z+.17,0);
 }
 const scene=C.prepare({rooms:[rooms[0]],openings:[outside],geometry:Float32Array.from(layers),bounds,ground:-.055});
 const field=finish(C.bake(scene,light,{bounces:1}));
 assert.deepEqual(windowSections(field,[-1.4,.9,.19]),Array(4).fill(Math.round(.25*255)),
  'overlapping coplanar panes retain their previous transmission after regrouping the BVH');
}
for(const [opening,top,end,visible,covered] of [
 [outside,.83,.65,[2,3],[0,1]],
 [{...outside,top:1.25},1.30,-.32,[1,3],[0,2]]
]){
 const corners=[[-2.035,.40,-.65],[-2.035,top,-.65],[-2.035,top,end],[-2.035,.40,end]];
 const geometry=Float32Array.from([[0,1,2],[0,2,3]].flatMap(([A,B,C])=>[...corners[A],...corners[B],...corners[C],0,0,0,0]));
 const fixture={rooms,openings:[opening],geometry,bounds,ground:-.055};
 const coarse=finish(C.bake(C.prepare(fixture),light,{bounces:1}));
 const resolved=finish(C.bake(C.prepare({...fixture,windowDetail:true}),light,{bounces:1}));
 assert.equal(resolved.windowHeight,2*resolved.height);
 assert.deepEqual(resolved.windowVolume.subarray(0,coarse.windowVolume.length),coarse.windowVolume,'the broad window field stays identical');
 assert.deepEqual(resolved.volume,coarse.volume,'fine window visibility leaves diffuse illumination unchanged');
 const point=[-1.65,1.07,0],detail=windowSections(resolved,point,true);
 const unobstructed=finish(C.bake(C.prepare({...fixture,geometry:new Float32Array(),windowDetail:true}),light,{bounces:1}));
 const baseline=windowSections(unobstructed,point,true);
 assert(covered.every(i=>detail[i]>baseline[i]+25),`the first quarter retains its own occlusion (${detail} vs ${baseline})`);
 assert(visible.every(i=>detail[i]===baseline[i]),'the remaining quadrants keep their visibility');
}
const windowLimit=C.prepare({rooms:[...rooms,room(2.2,4)],openings:[outside],geometry:geometry(),bounds:[-2.1,-1.1,4.1,1.1],
 ground:-.055,maxTextureSize:32,windowDetail:true});
const limitedWindow=finish(C.bake(windowLimit,light,{bounces:1}));
assert.equal(limitedWindow.windowHeight,limitedWindow.height,'small 3D textures keep the original visibility slices');
assert.equal(limitedWindow.width,6*limitedWindow.nx,'insufficient width falls back to the six axial slices');
assert.equal(first.width,9*first.nx,'the directional field appends three slices to the same texture');
const axialScene=prepare();
axialScene.maxTextureSize=6*axialScene.nx;
const axial=finish(C.bake(axialScene,light,{bounces:1}));
assert(first.volume.some((value,i)=>i%4<3&&Math.floor(i/4)%first.width>=axial.width&&value>0x8000),
 'the mixed angular slices retain signed half-float coefficients');
for(let row=0;row<first.depth*first.height;row++){
 const fullRow=4*row*first.width,axialRow=4*row*axial.width,count=4*axial.width;
 assert.deepEqual(first.volume.subarray(fullRow,fullRow+count),axial.volume.subarray(axialRow,axialRow+count),
  'the original six slices keep the same coordinates and irradiance');
}
assert.equal(open.windows.length,1,'the reflection field excludes internal doors');
assert(windowSections(open).every(value=>Math.abs(value/255-.88**2)<.01),'glazing transmission is retained in every open quadrant');
const [coveredLow,openLow,coveredHigh,openHigh]=windowSections(halfCurtain);
assert(openLow>100&&openHigh>100&&openLow>coveredLow+90&&openHigh>coveredHigh+90,
 'a half-drawn curtain attenuates the corresponding side of the reflection');
const leftPane=bake({curtain:'leftPane'},1),rightPane=bake({curtain:'rightPane'},1);
for(const point of [[-1.65,1.07,0],[-.32,1.07,0]]){
 const [lowerLeft,lowerRight,upperLeft,upperRight]=windowSections(first,point);
 assert(lowerLeft>0&&upperLeft>0,'the unshaded quadrants admit daylight');
 assert.equal(lowerLeft,lowerRight,'left and right receive equal low-window light in a symmetric opening');
 assert.equal(upperLeft,upperRight,'left and right receive equal high-window light in a symmetric opening');
 assert.deepEqual(windowSections(leftPane,point),[0,lowerRight,0,upperRight],'left shade stops only the corresponding quadrants');
 assert.deepEqual(windowSections(rightPane,point),[lowerLeft,0,upperLeft,0],'right shade mirrors the left at near and far probes');
}
assert.deepEqual(windowSections(sealed),[0,0,0,0],'the reflection field is dark behind a sealed window');
assert(sample(open,0,at,towardLeft)>.1,'the daylight reaches the first room');
assert(sample(open,1,next,towardLeft)>.025,'light follows the open interior passage');
assert.equal(sample(walled,1,next,towardLeft),0,'closed wall blocks the adjacent room');
assert.equal(sample(sealed,0,at,towardLeft),0,'solid enclosure blocks sky and reflections');
assert.equal(sample(sealed,0,at,down),0,'secondary light cannot appear in a sealed enclosure');
assert(sample(first,0,at,down)>sample(firstDark,0,at,down)+.025,'light floor gives a stronger first bounce');
assert(sample(second,0,at,down)>sample(first,0,at,down)+.01,'surfaces reflect light already reflected indoors');
assert(sample(open,1,next,towardLeft)>sample(second,1,next,towardLeft)+.005,'later reflections contribute without adding window light again');
assert.equal(sealed.dayOrders,4,'a sealed dark room reaches the minimum order without adding flux');
assert(open.dayOrders>fourth.dayOrders&&open.dayOrders<=16,'reflective rooms can continue past four orders');
const deep=[1.5,.8,0];
assert(sample(open,1,deep,down)>sample(fourth,1,deep,down)*1.15,'the remaining energy reaches farther into the interior');
assert(sample(open,0,at,down)-sample(first,0,at,down)>sample(dark,0,at,down)-sample(firstDark,0,at,down),'extra reflection responds to floor reflectance');
assert(sample(open,1,next,towardLeft)>sample(first,1,next,towardLeft)+.01,'secondary light follows the open passage');
assert(sample(closedCurtain,0,at,towardLeft)<sample(open,0,at,towardLeft)*.5,'the covered aperture gives less light');
assert(sample(halfCurtain,0,at,towardLeft)>sample(closedCurtain,0,at,towardLeft)+.05&&
 sample(halfCurtain,0,at,towardLeft)<sample(open,0,at,towardLeft)-.05,'a partly covered aperture integrates the remaining window light');
assert(sample(cabinetAtWindow,0,at,towardLeft)<sample(cabinetAway,0,at,towardLeft)*.5,'moving a high cabinet into the light path blocks the aperture');
assert(open.volume instanceof Uint16Array&&open.volume.byteLength<1e6&&open.samples>50);
const lamp={...light,fixtures:{rects:[{position:[-1.2,2.6,0],u:[1,0,0],v:[0,0,1],normal:[0,-1,0],
 width:.5,height:.5,radiance:15,color:[1,.65,.3]}]}};
const lit=bake({},undefined,lamp),litDark=bake({floor:0},undefined,lamp),isolated=bake({open:false},undefined,lamp);
assert.deepEqual(lit.volume,open.volume,'enabling fixtures does not re-scale daylight');
assert.equal(lit.dayOrders,open.dayOrders,'lighting families stop independently');
assert.equal(open.fixtureVolume,null,'off fixtures do not allocate a second texture');
assert(sample(lit,0,at,down,lit.fixtureVolume)>sample(litDark,0,at,down,litDark.fixtureVolume)+.02,'local light returns from the floor');
assert.equal(sample(isolated,1,next,towardLeft,isolated.fixtureVolume),0,'an opaque partition blocks fixture bounce');
const sharedScene=prepare();
const cold=finish(C.bake(sharedScene,light));
assert(cold.transportBytes>0&&cold.transportBytes<=8*1024*1024&&!cold.reusedTransport);
assert(sharedScene.reflectionTransport.paths?.count>0,'static window transmissions are retained for later illumination');
const shifted={...lamp,direction:[-.4,1,.2]},cached=finish(C.bake(sharedScene,shifted)),fresh=bake({},undefined,shifted);
assert(cached.reusedTransport&&cached.transportBytes===cold.transportBytes,'lighting changes reuse one immutable set of hits and links');
assert.deepEqual(cached.volume,fresh.volume,'cached and independent lighting solves agree');
assert.deepEqual(cached.fixtureVolume,fresh.fixtureVolume);
assert.deepEqual(cached.windowVolume,fresh.windowVolume);
const fixturesOnly=finish(C.bake(sharedScene,shifted,{fixturesOnly:true}));
assert.equal(fixturesOnly.fixturesOnly,true);
assert.equal(fixturesOnly.volume,undefined,'a fixture-only solve does not allocate a daylight texture');
assert.deepEqual(fixturesOnly.fixtureVolume,fresh.fixtureVolume);
assert.equal(fixturesOnly.fixtureOrders,fresh.fixtureOrders);
const initialFixtureRequest=finish(C.bake(prepare(),shifted,{fixturesOnly:true}));
assert.deepEqual(initialFixtureRequest,fresh,'without prepared light paths the full solve is used');
assert.deepEqual(finish(C.bake(sharedScene,light)).volume,cold.volume,'restoring the original light is deterministic');
assert.equal(walled.reusedTransport,false,'changed geometry builds its own set of paths');
const receivers={width:17,height:10,charts:[
 {face:3,axis:1,uAxis:0,vAxis:2,plane:2.7,u:-1.9,v:-.8,step:.24,x:1,y:1,cols:8,rows:8},
 {face:3,axis:1,uAxis:0,vAxis:2,plane:2.7,u:.2,v:-.8,step:.24,x:9,y:1,cols:7,rows:8}
]};
const withReceivers=prepare({},receivers),corrected=finish(C.bake(withReceivers,light));
const receiverAt=(field,x,y)=>[...field.receiverField.data.subarray(4*(x+y*receivers.width),4*(x+y*receivers.width)+4)];
assert.deepEqual(corrected.volume,open.volume,'surface lighting keeps the probe field for other receivers');
assert(corrected.receiverField.gathered>0&&withReceivers.reflectionTransport.receiverHits.length>0,'receiver rays are traced and retained with the prepared geometry');
assert(corrected.transportBytes<=8*1024*1024);
const directReceiver=finish(C.bake(withReceivers,light,{bounces:1}));
assert.equal(directReceiver.receiverField.gathered,0,'a single-order solve keeps just the surface window term');
assert.notDeepEqual(corrected.receiverField.data,directReceiver.receiverField.data,'architectural surfaces receive a distinct reflected term');
assert(receiverAt(corrected,1,3)[0]>=receiverAt(directReceiver,1,3)[0],
 'a ceiling texel crossing a room boundary keeps the window term and local probe bounce');
assert(Array.from({length:8},(_,i)=>receiverAt(corrected,1+i,3)).some(rgb=>rgb[0]>0&&rgb[0]!==0x8000),'the ceiling samples actual window light');
const sealedReceiver=finish(C.bake(prepare({open:false},receivers),light));
assert.deepEqual(receiverAt(sealedReceiver,11,3),[0,0,0,0x4000],'surface sampling does not send daylight through a closed partition');
assert(corrected.receiverField.data.every(value=>value<0x8000),'the ceiling atlas stores absolute, nonnegative daylight');
{
 const belowCeiling=(top,transmission=0)=>finish(C.bake(prepare({
  furnitureCover:[[-1.26,top-.045,-.46,-.65,top,.23,.5,transmission]]
 },receivers),light));
 const flush=belowCeiling(2.685);
 assert.deepEqual(receiverAt(flush,5,5),[0,0,0,0],
  'the hidden ceiling behind a near-flush opaque cover cannot darken adjacent atlas samples');
 const exposed=receiverAt(flush,3,5);
 assert(exposed[0]>0&&exposed[3]===0x3c00,'ceiling beside the cover retains its light and room coverage');
 for(const visible of [belowCeiling(2.60),belowCeiling(2.685,.64)]){
  assert.equal(receiverAt(visible,5,5)[3],0x3c00,'ceiling above a deeper opening or a pane keeps its own irradiance');
 }
 const soffit=finish(C.bake(prepare({wallCover:[-1.26,2.64,-.46,-.65,2.685,.23,.5,0]},receivers),light));
 assert.equal(receiverAt(soffit,5,5)[3],0x3c00,'the structural ceiling keeps its existing local occlusion');
}
{
 const atlas={width:8,height:8,charts:[{face:3,axis:1,uAxis:0,vAxis:2,plane:.2,u:-1.56,v:-.47,step:.24,x:1,y:1,cols:4,rows:5}]};
 const shelf=prepare({wallCover:[-1.82,.2,-.84,-.51,.43,.84,.3,0]},atlas);
 const sky={...light,world:[7,7.5,8],sun:0};
 const shade=field=>halfValue(field.receiverField.data[4*(4+3*atlas.width)]);
 const direct=shade(finish(C.bake(shelf,sky,{bounces:1}))),lit=shade(finish(C.bake(shelf,sky)));
 assert(direct>.06&&lit>direct+.025,'the shelf underside keeps visible window and floor light');
 assert(lit<direct+.09,'ceiling gathers reject floor bounce from probes above the opaque shelf');
}
// An opaque soffit halfway to the window leaves a known visible rectangle.
// Move its lower edge across the window head to check the integration phase.
const ceilingPoint=[-1.25,2.694,0];
const closeCeiling={width:3,height:3,charts:[{...receivers.charts[0],x:1,y:1,cols:1,rows:1,u:ceilingPoint[0],v:ceilingPoint[2]}]};
function ceilingUnderSoffit(top){
 const x=(ceilingPoint[0]+outside.plane)/2,y=(ceilingPoint[1]+top)/2;
 const a=[x,y,-1],b=[x,y,1],c=[x,2.8,1],d=[x,2.8,-1],opaqueBlack=[0,0,0,0];
 const geometry=new Float32Array(top===undefined?[]:[...a,...b,...c,...opaqueBlack,...a,...c,...d,...opaqueBlack]);
 // The analytic aperture reference assumes a uniform source below the horizon.
 const scene=C.prepare({rooms:[rooms[0]],openings:[outside],bounds,ground:-64,receivers:closeCeiling,geometry});
 return halfValue(finish(C.bake(scene,{...light,sun:0},{bounces:1})).receiverField.data[16]);
}
function visibleCeilingFlux(top){
 const distance=ceilingPoint[0]-outside.plane,du=(outside.end-outside.start)/128,dv=(top-outside.bottom)/128;
 let flux=0;
 for(let j=0;j<128;j++){
  const down=ceilingPoint[1]-(outside.bottom+(j+.5)*dv);
  for(let i=0;i<128;i++){
   const side=outside.start+(i+.5)*du;
   flux+=distance*down*du*dv/(distance**2+down**2+side**2)**2;
  }
 }
 return flux;
}
const fullPane=ceilingUnderSoffit(),fullFlux=visibleCeilingFlux(outside.top);
for(let i=0;i<13;i++){
 const top=1.7+.02*i;
 const error=Math.abs(ceilingUnderSoffit(top)/fullPane-visibleCeilingFlux(top)/fullFlux);
 assert(error<.012,`ceiling close to a partially occluded window at height ${top}: ${error}`);
}
const sharedCeiling={width:20,height:10,charts:[{...receivers.charts[0],cols:18}]};
const sharedCeilingScene=prepare({open:false},sharedCeiling);
const boundaryCeiling=finish(C.bake(sharedCeilingScene,light));
const ceilingCell=(field,x,y)=>[...field.receiverField.data.subarray(4*(x+y*sharedCeiling.width),4*(x+y*sharedCeiling.width)+4)];
assert(ceilingCell(boundaryCeiling,8,3)[0]>0);
assert.equal(ceilingCell(boundaryCeiling,8,3)[3],0x3c00,'a common ceiling height tags the lit room separately');
assert.deepEqual(ceilingCell(boundaryCeiling,10,3),[0,0,0,0x4000],'the ceiling directly across the divider stays dark');
const ceilingWithFixtures=finish(C.bake(sharedCeilingScene,lamp));
assert(ceilingWithFixtures.fixtureVolume);
assert.deepEqual(ceilingWithFixtures.receiverField,boundaryCeiling.receiverField,'ceiling daylight is independent of fixture bounce');
const raisedReceiver={...sharedCeiling,charts:[{...sharedCeiling.charts[0],face:2,plane:.6,tabletop:true}]};
const raisedScene=prepare({open:false},raisedReceiver);
const tabletopLight=finish(C.bake(raisedScene,light)),tabletopDirect=finish(C.bake(raisedScene,light,{bounces:1}));
assert.equal(ceilingCell(tabletopLight,4,3)[3],0x3c00,'tabletop light keeps the room of each sample');
assert.deepEqual(ceilingCell(tabletopLight,11,3),[0,0,0,0x4000],'a coplanar tabletop cannot borrow daylight across the room boundary');
assert.notDeepEqual(tabletopLight.receiverField.data,tabletopDirect.receiverField.data,'reflected light is evaluated at tabletop height');
const wallReceivers={width:18,height:10,charts:[
 {face:5,axis:2,uAxis:0,vAxis:1,plane:1,u:-1.9,v:.15,step:.24,x:1,y:1,cols:17,rows:8}
]};
const wallsClosed=prepare({open:false},wallReceivers);
const wallLight=finish(C.bake(wallsClosed,light)),wallWithFixtures=finish(C.bake(wallsClosed,lamp));
const wallDirect=finish(C.bake(wallsClosed,light,{bounces:1}));
const wallCell=(field,x,y)=>[...field.receiverField.data.subarray(4*(x+y*wallReceivers.width),4*(x+y*wallReceivers.width)+4)];
assert(wallCell(wallLight,4,3)[0]>wallCell(wallDirect,4,3)[0],'the wall field includes reflected daylight');
assert.equal(wallCell(wallLight,4,3)[3],0x3c00,'lit wall texel belongs to room 1');
assert.deepEqual(wallCell(wallLight,11,3),[0,0,0,0x4000],'the same wall plane in room 2 stays dark and carries its own room code');
assert(wallLight.receiverField.data.every(value=>value<0x8000),'the absolute wall field stays nonnegative');
assert.deepEqual(wallWithFixtures.receiverField,wallLight.receiverField,'the wall atlas stores daylight independently of fixtures');
const sameRoomWall={width:14,height:9,charts:[{
 face:4,axis:2,plane:-1,uAxis:0,vAxis:1,u:-1.83,U:-.63,v:.11,V:1.31,step:.24,x:1,y:1,cols:6,rows:5
}]};
const filteredWall=insidePane=>finish(C.bake(prepare({insidePane},sameRoomWall),light)).receiverField;
const besidePartition=(field,col)=>halfValue(field.data[4*(1+col+sameRoomWall.width)]);
const solidWall=filteredWall(0),glazedWall=filteredWall(.55);
assert(besidePartition(solidWall,2)>.20&&besidePartition(solidWall,3)<.003,
 'the wall beside an opaque divider stays dark even when the coarse probes include the lit side');
assert(besidePartition(glazedWall,3)>.1,'a transmissive pane still allows reflected light on the shaded side');
assert(wallWithFixtures.fixtureVolume);
const coverReceiver={...wallReceivers,charts:[{...wallReceivers.charts[0],u:-1.55,v:.7,step:.4,cols:1,rows:2}]};
function wallBehindBox(gap,exactBox){
 const lo=[-1.75,.9,.90-gap],hi=[-1.35,1.24,1-gap],scale=lo.map((v,i)=>1/(hi[i]-v));
 const inverse=[scale[0],0,0,0,0,scale[1],0,0,0,0,scale[2],0,
  ...lo.map((v,i)=>-(v+hi[i])*.5*scale[i]),1];
 const input={rooms,openings:[outside,indoors],geometry:geometry({wallCover:[...lo,...hi]}),
  solids:[{lo,hi,inverse,exactBox}],bounds,ground:-.055,receivers:coverReceiver};
 return finish(C.bake(C.prepare(input),light,{bounces:1}));
}
const embeddedWall=wallBehindBox(0,true),proxyWall=wallBehindBox(0,false),wallGap=wallBehindBox(.003,true);
assert.deepEqual(wallCell(embeddedWall,1,2),[0,0,0,0],'a wall texel buried inside a real box has no coverage');
assert.equal(wallCell(proxyWall,1,2)[3],0x3c00,'a bounding proxy cannot remove coverage');
assert.equal(wallCell(wallGap,1,2)[3],0x3c00,'a shadowed wall behind a clearance remains a receiver');
assert.deepEqual(wallCell(embeddedWall,1,1),wallCell(proxyWall,1,1),'the exposed texel keeps its real shadow test');
assert.deepEqual(embeddedWall.volume,proxyWall.volume,'coverage only changes wall light interpolation');
{
 const behind=furnitureCover=>finish(C.bake(prepare({furnitureCover},coverReceiver),light,{bounces:1}));
 const behindFurniture=(gap,transmit=0)=>behind([[-1.75,.9,.90-gap,-1.35,1.24,1-gap,.55,transmit]]);
 const close=behindFurniture(.035),distant=behindFurniture(.15),glass=behindFurniture(.035,.8);
 assert.deepEqual(wallCell(close,1,2),[0,0,0,0],'near-flush opaque furniture does not spread hidden wall light to exposed texels');
 assert.equal(wallCell(close,1,1)[3],0x3c00,'the exposed wall below the furniture retains coverage');
 assert.equal(wallCell(distant,1,2)[3],0x3c00,'a wider clearance retains its shadowed wall receiver');
 assert.equal(wallCell(glass,1,2)[3],0x3c00,'transmissive furniture does not hide the wall receiver');
 const shell=[
  [-1.85,.86,.70,-1.25,.88,.98],[-1.85,1.20,.70,-1.25,1.22,.98],
  [-1.85,.88,.70,-1.83,1.20,.98],[-1.27,.88,.70,-1.25,1.20,.98]
 ];
 const front=[-1.85,.86,.67,-1.25,1.22,.70];
 assert.deepEqual(wallCell(behind([...shell,front]),1,2),[0,0,0,0],'a closed backless cabinet cannot darken the exposed wall');
 assert.equal(wallCell(behind(shell),1,2)[3],0x3c00,'an open niche retains its shadowed back wall');
}
const supportChart={...wallReceivers.charts[0],cols:3,rows:1,surfacePoints:new Float32Array([-1.7,.6,NaN,NaN,-1.7,.6])};
const supportScene=prepare({open:false},{...wallReceivers,charts:[supportChart]});
const supported=finish(C.bake(supportScene,light,{bounces:1}));
assert(wallCell(supported,1,1)[0]>0,'an actual surface point receives window light');
assert.deepEqual(wallCell(supported,2,1),[0,0,0,0],'an unsupported texel does not collect light in the opening');
assert.deepEqual(wallCell(supported,3,1),wallCell(supported,1,1),'edge padding can reuse the actual surface position');
assert.deepEqual(supported.volume,wallDirect.volume,'restricting the receiving surface leaves the volume unchanged');
const junctionPoints=new Float32Array([-1.7,2.35,-1.7,2.2,NaN,NaN,.8,2.35,-1.7,2.40]);
const junctionChart={...supportChart,cols:5,surfacePoints:junctionPoints};
const junctions={...wallReceivers,charts:[junctionChart]};
const junctionScene=prepare({open:false,dropped:'marked'},junctions);
const expectedJunction=junctionPoints.slice();
expectedJunction[1]-=.012;
assert.deepEqual(junctionScene.receivers.charts[0].surfacePoints,expectedJunction,
 'only a supported wall point at the local ceiling junction approaches it from below');
assert.equal(junctionPoints[1],Math.fround(2.35),'scene preparation leaves the input receiver cache untouched');
const explicitJunction=prepare({open:false,dropped:'marked'},
 {...junctions,charts:[{...junctionChart,surfacePoints:expectedJunction}]});
const junctionLight=finish(C.bake(junctionScene,light)),explicitLight=finish(C.bake(explicitJunction,light));
assert.deepEqual(junctionLight.receiverField,explicitLight.receiverField,'window and reflected rays use the same corrected origin');
assert(wallCell(junctionLight,1,1)[0]>0,'the underside junction retains bounced daylight');
assert.deepEqual(finish(C.bake(junctionScene,shifted)).receiverField,finish(C.bake(explicitJunction,shifted)).receiverField);
const floorCorners=[[-2,.06,0],[-2,.06,1],[-.9,.06,1],[-.9,.06,0]];
const finishedFloor=Float32Array.from([[0,1,2],[0,2,3]].flatMap(tri=>[...tri.flatMap(i=>floorCorners[i]),.68,.68,.68,0]));
const floorInput=new Float32Array([-1.7,0,-1.7,.06,-1.7,.10,-.4,0,-1.7,-.25]);
const floorSupport={...supportChart,cols:5,surfacePoints:floorInput};
const rawScene={
 rooms:[{...rooms[0],bottom:.06},rooms[1]],openings:[outside,indoors],bounds,ground:-.055,
 geometry:Float32Array.from([...finishedFloor,...geometry({open:false})]),floorTriangles:2,
 receivers:{...wallReceivers,charts:[floorSupport]}
};
const floorJunction=C.prepare(rawScene),floorExpected=floorInput.slice();
floorExpected[1]=floorExpected[3]=finishedFloor[1]+.012;
assert.deepEqual(floorJunction.receivers.charts[0].surfacePoints,floorExpected,
 'the lower wall samples above the finished floor only where an actual floor polygon covers the wall side');
assert.equal(floorInput[1],0,'preparation retains the raw slab samples for the caller');
const wallFloorBaked=finish(C.bake(floorJunction,light));
const wallFloorExplicit=finish(C.bake(C.prepare({...rawScene,floorTriangles:0,
 receivers:{...rawScene.receivers,charts:[{...floorSupport,surfacePoints:floorExpected}]}}),light));
assert.deepEqual(wallFloorBaked.receiverField,wallFloorExplicit.receiverField);
assert.deepEqual(wallFloorBaked.volume,wallFloorExplicit.volume);
const partitionReceivers={width:38,height:16,charts:[
 {...wallReceivers.charts[0],u:-1.8,v:.12,step:.12,cols:32,rows:14}
]};
const partition={openings:[outside],geometry:geometry({open:false}),bounds,ground:-.055,receivers:partitionReceivers};
const partitionWall=rooms=>finish(C.bake(C.prepare({...partition,rooms}),light,{bounces:4})).receiverField.data;
const dividedWall=partitionWall(rooms),undividedWall=partitionWall([room(-2,2.1)]);
let partitionDifference=0;
for(let row=1;row<=14;row++){
 // This wall strip is 360 mm from the partition on its illuminated side.
 const pixel=4*(13+row*partitionReceivers.width);
 assert(halfValue(dividedWall[pixel])>.1);
 partitionDifference+=Math.abs(halfValue(dividedWall[pixel])-halfValue(undividedWall[pixel]));
}
assert(partitionDifference/14<.012,
 'the wall beside an opaque partition is nearly independent of how the underlying room polygon is split');
const shiftedReceiver=finish(C.bake(withReceivers,shifted)),freshReceiver=finish(C.bake(prepare({},receivers),shifted));
assert(shiftedReceiver.reusedTransport);
assert.deepEqual(shiftedReceiver.receiverField,freshReceiver.receiverField,'cached wall and ceiling visibility agrees with a fresh solve');
const receiverTransport=withReceivers.reflectionTransport;
const receiverHits=receiverTransport.receiverHits.slice(0,Math.floor(receiverTransport.receiverHits.length/2));
withReceivers.reflectionTransport={...receiverTransport,receiverHits};
const overflowReceiver=finish(C.bake(withReceivers,shifted));
assert.deepEqual(overflowReceiver.receiverField,freshReceiver.receiverField,'receiver directions agree for rays traced outside the cache');
const floorReceivers={width:14,height:11,charts:[
 {face:2,axis:1,uAxis:0,vAxis:2,plane:0,floorRoom:0,u:-1.88,v:-.84,step:.24,x:1,y:1,cols:11,rows:8}
]};
const floorScene=prepare({},floorReceivers),floorWindow=finish(C.bake(floorScene,light));
const floorDirect=finish(C.bake(prepare({},floorReceivers),light,{bounces:1}));
const floorBehindWall=finish(C.bake(prepare({windowOpen:false},floorReceivers),light));
const floorUnderFurniture=finish(C.bake(prepare({cabinet:'at-window'},floorReceivers),light));
const floorTexel=(field,x,y)=>[...field.receiverField.data.subarray(4*(x+y*floorReceivers.width),4*(x+y*floorReceivers.width)+4)];
const acrossPartition={...floorReceivers.charts[0],u:-1.24,v:-.2,cols:2,rows:1};
function nearPartition(cols,insidePane){
 const atlas={...floorReceivers,charts:[{...acrossPartition,cols}]};
 return finish(C.bake(prepare({insidePane},atlas),light));
}
const solidPair=nearPartition(2,0),solidSingle=nearPartition(1,0);
assert.deepEqual(solidPair.volume,solidSingle.volume);
assert.deepEqual(floorTexel(solidPair,1,1),floorTexel(solidSingle,1,1),
 'a solid between two floor samples blocks interpolation even within the same room');
assert(floorTexel(solidPair,2,1)[3]>0,'the sample on the far side still belongs to the same floor');
const panePair=nearPartition(2,.64),paneSingle=nearPartition(1,.64);
assert.notDeepEqual(floorTexel(panePair,1,1),floorTexel(paneSingle,1,1),
 'a transmitting partition allows some mixing between the two floor samples');
const mullion=.045,frame={edges:[-.64,.64,-.76,.76],mullions:[[-mullion,mullion]]};
const mullionControl=finish(C.bake(prepare({mullion},floorReceivers),light,{bounces:1}));
const mullionScene=prepare({mullion},floorReceivers,{...outside,frame});
const framedFloor=finish(C.bake(mullionScene,light,{bounces:1}));
assert.deepEqual(mullionControl.windowVolume,framedFloor.windowVolume,'pane quadrature leaves the glossy visibility field intact');
assert.notDeepEqual(mullionControl.volume,framedFloor.volume,'window frames also partition samples of light reflected off room surfaces');
const floorAtMullion=field=>halfValue(floorTexel(field,4,5)[0]);
assert(floorAtMullion(floorDirect)-Math.max(floorAtMullion(mullionControl),floorAtMullion(framedFloor))>.007,
 'a thin mullion reduces the floor window correction with or without separate pane bounds');
{
 const screen=[[-2.04,.44,-.055],[-2.04,1.98,-.055],[-2.04,1.98,.055],[-2.04,.44,.055]];
 const strip=Float32Array.from([[0,1,2],[0,2,3]].flatMap(([a,b,c])=>[...screen[a],...screen[b],...screen[c],0,0,0,0]));
 const wall={width:3,height:3,charts:[{face:1,axis:0,uAxis:2,vAxis:1,plane:-.65,u:.13,v:.43,step:.1,x:1,y:1,cols:1,rows:1}]};
 const sky={...light,direction:[0,1,0],sun:0};
 function irradiance(geometry){
  const scene=C.prepare({rooms:[rooms[0]],openings:[outside],geometry,bounds,ground:-.055,receivers:wall});
  const field=finish(C.bake(scene,sky,{bounces:1}));
  return halfValue(field.receiverField.data[16]);
 }
 const clear=irradiance(new Float32Array()),occluded=irradiance(strip);
 // Dense integration over the full aperture gives a 9.6% loss at this point.
 assert(Math.abs((clear-occluded)/clear-.096)<.03,'staggered surface rays resolve a screen between the old aligned columns');
}
assert.deepEqual(floorWindow.volume,open.volume,'the floor aperture solve preserves the original probe field');
assert(floorWindow.receiverField.data.every(value=>value<0x8000),'room floors store nonnegative daylight, including texels near room edges');
assert.deepEqual(finish(C.bake(floorScene,lamp)).receiverField,floorWindow.receiverField,
 'the room floor atlas stores daylight independently of the fixture volume');
assert.equal(floorDirect.receiverField.gathered,0,'a single order samples the actual window penumbra');
assert(floorWindow.receiverField.gathered>0&&floorScene.reflectionTransport.receiverHits.length>0,
 'the floor solves local reflected light and retains its paths with the room geometry');
assert(floorTexel(floorWindow,3,4)[0]&0x7fff,'the actual floor height changes the window term');
assert.notDeepEqual(floorTexel(floorUnderFurniture,3,4),floorTexel(floorWindow,3,4),'solid furniture changes the window correction on the floor behind it');
const floorBeneathShelf=finish(C.bake(prepare({lowShelf:true},floorReceivers),light));
const shelfDirect=finish(C.bake(prepare({lowShelf:true},floorReceivers),light,{bounces:1}));
const bounceCorrection=(indirect,direct)=>halfValue(floorTexel(indirect,5,5)[0])-halfValue(floorTexel(direct,5,5)[0]);
assert(bounceCorrection(floorBeneathShelf,shelfDirect)<bounceCorrection(floorWindow,floorDirect)-.006,
 'a low shelf locally occludes diffuse reflections and not just direct window light');
assert.deepEqual(floorTexel(floorBehindWall,3,4),[0,0,0,0x3c00],'a covered window gives the floor no direct light');
assert.deepEqual(floorTexel(floorWindow,10,4),[0,0,0,0],'a floor chart cannot sample an adjacent room');
const floorCached=finish(C.bake(floorScene,shifted)),floorFresh=finish(C.bake(prepare({},floorReceivers),shifted));
assert(floorCached.reusedTransport);
assert.deepEqual(floorCached.receiverField,floorFresh.receiverField,'floor reflection paths retained across sun edits agree with a fresh solve');
const fineFloor={...floorReceivers.charts[0],v:-.96,step:.16,cols:11,rows:10};
const adjacentChart={...fineFloor,y:12,u:-1.02,v:-.6,cols:3,rows:4};
const floorCharts={...floorReceivers,height:17,charts:[fineFloor,adjacentChart]};
const windowFloorReceivers={...floorCharts,charts:[{...fineFloor,windowFloor:true},adjacentChart]};
const windowFloorScene=prepare({},windowFloorReceivers);
const localFloor=finish(C.bake(windowFloorScene,light));
const localFloorLit=finish(C.bake(windowFloorScene,lamp));
assert(localFloorLit.fixtureVolume);
assert.deepEqual(localFloorLit.volume,localFloor.volume,'the daylight volume can stay resident when only fixtures switch off');
assert.deepEqual(localFloorLit.windowVolume,localFloor.windowVolume,'the fixture layer does not change window visibility');
assert.deepEqual(localFloorLit.receiverField,localFloor.receiverField,'the receiver atlas excludes the separate fixture layer');
const edgeFallback=finish(C.bake(prepare({},floorCharts),light));
assert.equal(localFloor.receiverField.gathered-edgeFallback.receiverField.gathered,fineFloor.cols,
 'a refined window floor gathers its own edge row without borrowing a probe from behind the wall');
assert.deepEqual(localFloor.volume,edgeFallback.volume,'local floor gathering leaves the room probe field intact');
const adjacentRow=adjacentChart.y*floorCharts.width*4;
assert.deepEqual(localFloor.receiverField.data.slice(adjacentRow),edgeFallback.receiverField.data.slice(adjacentRow),
 'local refinement cannot change the cached reflection samples of another chart');
const localShelf=finish(C.bake(prepare({lowShelf:true},windowFloorReceivers),light));
const localDirect=finish(C.bake(prepare({},windowFloorReceivers),light,{bounces:1}));
const localShelfDirect=finish(C.bake(prepare({lowShelf:true},windowFloorReceivers),light,{bounces:1}));
const floorBounce=(lit,direct)=>halfValue(floorTexel(lit,7,7)[0])-halfValue(floorTexel(direct,7,7)[0]);
assert(floorBounce(localShelf,localShelfDirect)<floorBounce(localFloor,localDirect)*.5,
 'the low shelf occludes real indirect paths on the refined floor');
assert.deepEqual(finish(C.bake(windowFloorScene,shifted)).receiverField,
 finish(C.bake(prepare({},windowFloorReceivers),shifted)).receiverField,'refined floor hits survive cached relighting');
const rugReceivers={...floorReceivers,charts:[{...floorReceivers.charts[0],plane:.016,floorRoom:undefined,rug:true}]};
const rugScene=prepare({lowShelf:true},rugReceivers),rugWindow=finish(C.bake(rugScene,light));
assert(rugWindow.receiverField.gathered>0,'the rug top gathers local reflected daylight');
assert.equal(floorTexel(rugWindow,4,4)[3],0x3c00,'the rug texture stores the source room');
assert.equal(floorTexel(rugWindow,10,4)[3],0x4000,'a rug spanning two rooms marks the other part separately');
const rugCached=finish(C.bake(rugScene,shifted));
assert(rugCached.reusedTransport);
assert.deepEqual(rugCached.receiverField,finish(C.bake(prepare({lowShelf:true},rugReceivers),shifted)).receiverField);
const glassScene=prepare({insidePane:.74}),glazed=finish(C.bake(glassScene,light)),partitioned=bake({insidePane:0});
const {offsets,linkWeights}=glassScene.reflectionTransport;
const partiallyVisible=offsets.subarray(0,-1).some((start,i)=>{
 const end=offsets[i+1];
 let weight=0;
 for(let k=start;k<end;k++)weight+=linkWeights[k];
 return weight>.01&&weight<.99;
});
assert(partiallyVisible,'transmissive probe links retain optical attenuation after normalization');
const opaqueFirst=bake({insidePane:0},1);
assert(sample(opaqueFirst,0,[-.40,.90,.19],towardLeft)<.001,
 'the first-bounce surface cache does not reuse light across an opaque divider');
{
 // Read downward from just above the continuous floor at the shadow of
 // the window sill. Both sides of the shadow share a reflection-cache cell.
 const plane=.039,points=[-1.77,-1.58,-1.43],width=5;
 const receivers={width,height:points.length+2,charts:points.map((u,i)=>({
  face:3,axis:1,uAxis:0,vAxis:2,plane,x:1,y:1+i,cols:1,rows:1,step:.014,u,v:.31
 }))};
 const solarOnly={...light,world:[0,0,0],sky:0,skyIrradiance:[0,0,0],sun:10};
 const field=finish(C.bake(prepare({},receivers),solarOnly,{bounces:2})).receiverField;
 const [dark,edge,lit]=points.map((_,i)=>halfValue(field.data[4*(1+(i+1)*width)]));
 const height=plane-.006,distance=-2+outside.bottom-.006-points[1];
 const visible=.5*(1-distance/Math.hypot(distance,height));
 const expected=dark+visible*(lit-dark);
 assert(Math.abs(edge-expected)<.08,'the first solar bounce resolves the sill shadow within a cache cell');
}
assert(sample(glazed,0,[-.40,.90,.19],towardLeft)>.015&&sample(partitioned,0,[-.40,.90,.19],towardLeft)<.001,
 'glass transmits diffuse light into the same room and an opaque pane blocks it');
const absorption=bake({floor:0,open:false,windowOpen:false},1,{...lamp,fixtures:{spots:[{position:[-1.2,2.6,0],
 target:[-1.2,0,0],color:[1,1,1],intensity:2,angle:.1,penumbra:.2,distance:0}]}});
assert(absorption.fixtureVolume.every(value=>value===0),'the field does not include direct fixture light');
const high=[-1.25,2.69,.19],voidAbove=bake({dropped:'unmarked',open:false},4),belowPanel=bake({dropped:'marked',open:false},4);
assert(sample(voidAbove,0,high,down)<.005,'a probe in the ceiling void is nearly black');
assert(sample(belowPanel,0,high,down)>.025,'the ceiling receives light from the occupied side');
const softSource={...light,...softDaylight(light.sun,light.direction,light.sky)};
const softOpen=bake({},undefined,softSource),softSealed=bake({windowOpen:false},undefined,softSource);
assert(sample(softOpen,0,at,towardLeft)>sample(open,0,at,towardLeft)*1.1,'the broader source reaches the room through its own aperture');
assert.equal(sample(softSealed,0,at,towardLeft),0,'diffusing the beam does not light a sealed room');
const horizonGeometry={rooms:[rooms[0]],openings:[{...outside,bottom:1.058,top:1.074}],
 geometry:new Float32Array(),bounds,ground:-.055};
const windowGround=(geometry,source=light)=>finish(C.bake(C.prepare(geometry),source,{bounces:1}));
const horizonField=windowGround(horizonGeometry),belowHorizon=[-.30,1.08,.19];
assert(sample(horizonField,0,belowHorizon,towardLeft)>.0005,
 'a nearly horizontal ray below the horizon still sees sunlit ground outside the aperture');
const red=[255,0,0],blue=[0,0,255];
const groundProfile={width:4,height:1,offset:0,range:2,
 rgb8:Buffer.from([...blue,...red,...red,...blue]).toString('base64')};
const measuredGeometry={...horizonGeometry,groundProfile};
const measuredGround=windowGround(measuredGeometry);
const rotatedGround=windowGround({...horizonGeometry,groundProfile:{...groundProfile,offset:.5}});
assert(sample(measuredGround,0,belowHorizon,towardLeft)>sample(rotatedGround,0,belowHorizon,towardLeft)+.001,
 'the HDR ground direction and color reach the interior through the window');
assert.deepEqual(measuredGround.windowVolume,horizonField.windowVolume,
 'ground radiance does not change the window transmission texture');
const noOpening=windowGround({...measuredGeometry,openings:[]});
assert.equal(sample(noOpening,0,belowHorizon,towardLeft),0,'the outdoor profile only lights visible openings');
const nearbyGroundGeometry={...horizonGeometry,rooms:[{...rooms[0],bottom:.24}],openings:[{...outside,bottom:.08,top:.12}]};
const nearbyGround=windowGround(nearbyGroundGeometry);
assert(sample(nearbyGround,0,[-.30,.24,.19],towardLeft)>.0005);
assert.deepEqual(windowGround({...nearbyGroundGeometry,groundProfile}).volume,nearbyGround.volume,
 'nearby ground continues to use scene illumination regardless of the HDR profile');
{
 const source={...light,sun:0};
 const shade=transmit=>Float32Array.from([
  -8,.8,-4,-2.22,.8,-4,-2.22,.8,4,0,0,0,transmit,
  -8,.8,-4,-2.22,.8,4,-8,.8,4,0,0,0,transmit
 ]);
 const scene={...horizonGeometry,openings:[{...outside,bottom:.24,top:.28}]};
 const outsideReturn=geometry=>sample(windowGround({...scene,geometry},source),0,[-.90,.54,.19],towardLeft);
 const clear=outsideReturn(scene.geometry),underGlass=outsideReturn(shade(.5)),underShade=outsideReturn(shade(0));
 assert(clear>.005&&underShade<.7*clear&&underGlass>underShade&&underGlass<.9*clear,
  'nearby ground receives less sky light beneath a solid or translucent overhang outside the window rays');
}
const noProfileAtDusk=windowGround(horizonGeometry,{...light,sky:0});
assert.deepEqual(windowGround(measuredGeometry,{...light,sky:0}).volume,noProfileAtDusk.volume,
 'a faded-out daytime HDR keeps the analytic dusk ground');
{
 const plane=(x,z,X,Z,y)=>Float32Array.from([
  x,y,z,x,y,Z,X,y,Z,0,0,0,0,
  x,y,z,X,y,Z,X,y,z,0,0,0,0
 ]);
 const seat=plane(-.3,-.3,.3,.4,.46),pillow=plane(-.19,-.15,.19,-.04,.54);
 const mask=C.seatContactMask(seat,pillow,[-.3,-.3,.3,.4],.46,60,70);
 const at=(x,z)=>mask[Math.round((x+.3)*100-.5)+60*Math.round((z+.3)*100-.5)];
 assert(at(0,-.10)>70&&at(0,-.10)>at(0,.02)&&at(0,.02)>at(0,.13),
  'a nearby physical blocker shades the upholstery and tapers away from the contact');
 assert.equal(at(0,.31),0,'the near contact leaves the far seat unshaded');
 assert.equal(C.seatContactMask(seat,new Float32Array(),[-.3,-.3,.3,.4],.46,60,70),null);
}
const stepped=C.prepare({rooms:[{...rooms[0],bottom:-.035},{...rooms[1],bottom:.045}],
 openings:[],geometry:new Float32Array(),bounds,ground:-.08});
for(const [id,expected] of [[1,-.035],[2,.045]]){
 const index=stepped.mask.findIndex((value,i)=>i%4===0&&value===id);
 assert(index>=0);
 const code=stepped.mask[index+1]*256+stepped.mask[index+2];
 const height=stepped.origin[1]+stepped.step[1]*(stepped.ny-1)*code/65535;
 assert(Math.abs(height-expected)<.00005,'contact receivers retain their individual finished floor levels');
}
console.log('PASS openings and occlusion, adaptive diffuse and fixture bounce, ceiling probe placement and distant ground light');
