/* The viewer owns one in-memory snapshot. Only the scene and camera are started. */
const $ = selector => document.querySelector(selector);
const tr = zh => zh;
const nm = value => value;
const esc = value => String(value).replace(/[&<>"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[char]));
const COARSE = matchMedia('(pointer:coarse)').matches;
const TAP = COARSE ? 9 : 4;
const {area,bbox} = FurnishGeometry;
const {materials:MATS} = FurnishCatalogData;
let PLAN, WALLS, WINS, DOORS, SLIDES, ROOMS, BOUNDS, state;
let spaceDown = false;
const ui = {sel:null, layers:{}, ceilingMode:'ghost'};
const getF = id => state.furniture.find(f=>f.id===id);
const furnitureRenderErrors = new Map();
const furnitureError = f => FurnishProducts.modelError(f)||furnitureRenderErrors.get(f.id);
function toast(message){
  const output=$('#demo-message');
  output.textContent=message;
  output.hidden=false;
}
function syncModelErrors(){
  if(furnitureRenderErrors.size)toast(furnitureRenderErrors.size+' 件家具模型加载失败');
}
window.closeDrawers=()=>{};
document.addEventListener('keydown',event=>{
  if(event.code==='Space'&&event.target===document.body){event.preventDefault();spaceDown=true;}
});
window.addEventListener('keyup',event=>{if(event.code==='Space')spaceDown=false;});
window.addEventListener('blur',()=>{spaceDown=false;});

document.addEventListener('DOMContentLoaded',async()=>{
  const loading=$('#view3d-loading');
  try{
    state=structuredClone(FurnishDemo.work);
    const base=FurnishPlans.find(plan=>plan.id===state.plan);
    PLAN=state.architecture?FurnishDraft.build(state.architecture.draft):structuredClone(base);
    if(!PLAN||PLAN.id!==state.plan)throw Error('找不到方案的户型');
    FurnishProject.validateWork(state);
    FurnishProject.validatePlanWork(base,state);
    state.rooms??={};
    for(const room of PLAN.rooms)state.rooms[room.id]??={name:room.name,mat:room.mat};
    applyPlanData();
    applyOpeningOverrides();
    const title=FurnishDemo.title;
    document.title=title+' · 交互式演示';
    $('#demo-title').textContent=title;
    const rooms=$('#demo-room');
    for(const room of ROOMS.filter(room=>room.counted!==false))rooms.add(new Option(state.rooms[room.id]?.name||room.name,room.id));
    $('#modes3d').hidden=!DOORS.some(door=>door.entry);
    await View3D.enter();
    $('#demo-toolbar').hidden=false;
    $('#demo-guide').hidden=false;
    loading.hidden=true;
  }catch(error){
    loading.firstElementChild.textContent='无法打开演示。'+error.message;
    console.error(error);
  }
});
