'use strict';
// Optional private integration test. All edits are made in memory on copies.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const J=require('../src/core/project-core.js');
const {planner,hash,ends}=require('../skills/operations/furnish-network/scripts/planner.cjs');
const root=path.resolve(__dirname,'..'),plan=planner(root);
const dir=require('../scripts/project-models.cjs').locations(root).find(l=>l.name==='1601')?.directory;
const files=['插座点位深化','电视柜试装 · 光猫与交换机'].map(name=>path.join(dir||'','cases',name,'current.furnish.json'));
if(!dir||!files.every(f=>fs.existsSync(f))){
 if(process.argv.includes('--required'))throw Error('缺少 1601 方案');
 console.log('SKIP 1601 私有方案不可用');return;
}
if(!process.argv.includes('--required')&&!fs.existsSync(path.join(root,'.local/furnish-network'))){
 console.log('SKIP 未配置私有网络档案');return;
}
const run=require('../scripts/lib/test-artifacts.cjs').createRun({prefix:'network-1601-'});
let passed=false;
try{
 const digest=f=>require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
 const originals=files.map(digest);
 const cases=files.map((file,i)=>{
  const project=J.unpack(JSON.parse(fs.readFileSync(run.copy(file,'case-'+i+'.json'))));
  const {id}=project.designs[0];
  const profile=JSON.parse(fs.readFileSync(path.join(root,'.local/furnish-network',id+'.json')));
  const snapshot={plan:{id:project.planId},activeDesign:{id},revision:'copy',work:project.current};
  const result=plan(snapshot,profile);
  assert.equal(result.summary.rows.length,7);
  assert.deepEqual(result.summary.updates,[]);
  return {snapshot,profile,project,result};
 });
 assert.equal(cases[0].profile.topologyHash,cases[1].profile.topologyHash);
 const report=[];
 for(const [i,{snapshot,profile,project,result}] of cases.entries()){
  const other=cases[1-i];
  const moved=structuredClone(snapshot),find=(s,id)=>s.work.furniture.find(f=>f.id===id);
  // Preserve the source equipment IDs, replacing only its physical placement.
  for(const role of ['ont','switch']){
   const f=find(moved,profile.devices[role].id);
   const target=find(other.snapshot,other.profile.devices[role].id);
   for(const k of ['type','w','d','h','cx','cy','rot','mountHeight','pose3D','flip']){
    if(k in target)f[k]=target[k];else delete f[k];
   }
  }
  const box=cases[0].snapshot.work.furniture.find(f=>f.type==='electrical_box_weak');
  if(i)moved.work.furniture.push(structuredClone(box));
  else moved.work.furniture=moved.work.furniture.filter(f=>f.id!==box.id);
  // A destination can add the physical main router to a previously
  // unmodelled WAN/LAN pair. Retain the source ONT and switch identities.
  const router=other.snapshot.work.furniture.find(f=>f.type==='router_xiaomi_ra80');
  if(!i&&router){
   moved.work.furniture.push(structuredClone(router));
   for(const link of profile.links){
    const target=other.profile.links.find(l=>l.id===link.id);
    const tv=structuredClone(target.rules.tv);
    for(const key of ['a','b'])for(const role of ['ont','switch']){
     if(tv[key].id===other.profile.devices[role].id)tv[key].id=profile.devices[role].id;
    }
    if(tv.lead)tv.lead.start.id=profile.devices.switch.id;
    link.rules.tv=tv;
   }
  }
  const changed=plan(moved,profile);
  assert.equal(changed.summary.updates.length,7);
  const ids=new Set(profile.links.map(l=>l.id));
  for(const r of changed.expected){
   const old=snapshot.work.wireRoutes.find(t=>t.id===r.id);
   const target=other.snapshot.work.wireRoutes.find(t=>t.id===r.id);
   // A simulated move preserves the original furniture ID. The actual
   // destination has a different switch instance after replacing the block.
   const expected=ids.has(r.id)?target.points.map(p=>p.jack&&p.furnitureId===other.profile.devices.switch.id
    ?{...p,furnitureId:profile.devices.switch.id}:p):old.points;
   assert.deepEqual(r,{...old,points:expected});
  }
  assert.equal(changed.summary.totalMm,other.result.summary.totalMm);
  moved.work.wireRoutes=changed.expected;
  const back=J.unpack(JSON.parse(JSON.stringify(J.pack({...project,current:moved.work}))));
  assert.deepEqual(plan({...moved,work:back.current},profile).summary.updates,[]);
  const stripped=structuredClone(snapshot);
  for(const r of stripped.work.wireRoutes)if(ids.has(r.id))r.points=[r.points[0],r.points.at(-1)];
  assert.deepEqual(plan(stripped,profile).expected,snapshot.work.wireRoutes);
  const shifted=structuredClone(snapshot);
  find(shifted,i?profile.devices.ont.id:box.id).cy-=10;
  const adjusted=plan(shifted,profile);
  assert.equal(adjusted.summary.updates.length,i?1:7);
  assert.notEqual(adjusted.summary.totalMm,result.summary.totalMm);
  if(i){
   const r=shifted.work.wireRoutes.find(t=>t.id===profile.links[0].id);
   r.points[0].x+=20;
   assert.throws(()=>plan(shifted,profile),/未登记/);
  }
  report.push({name:project.designs[0].name,graph:profile.topologyHash,mm:result.summary.totalMm,
   routes:result.summary.rows.map(r=>[r.name,r.mode,r.mm]),changed:changed.summary.updates.length,
   shifted:adjusted.summary.updates.length,points:hash(changed.expected.filter(r=>ids.has(r.id)).map(ends))});
 }
 assert.deepEqual(files.map(digest),originals);
 fs.writeFileSync(path.join(run.dir,'report.json'),JSON.stringify(report,null,2));
 console.log('1601 OK',report.map(r=>r.mm),run.dir);
 passed=true;
}finally{run.finish(passed);}
