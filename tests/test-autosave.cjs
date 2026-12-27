const assert = require('node:assert/strict');
const {create} = require('../src/io/autosave.js');
const deferred = () => { let resolve, reject; const promise = new Promise((a,b)=>{resolve=a;reject=b;}); return {promise,resolve,reject}; };
function setup(options={}){
  const statuses=[], failures=[], snapshots=[], tasks=[];
  let active={updatedAt:1,work:{name:'first'}}, cacheWrites=0, drops=0;
  const saver=create({
    now:()=>42,
    writeCache:json=>{cacheWrites++; if(options.cacheFails)throw Error('quota'); snapshots.push(JSON.parse(json));},
    dropHistoryCache:()=>{drops++; if(options.dropFails)throw Error('blocked');},
    writeStore:(value,json)=>{
      const snapshot=JSON.parse(json);
      assert.deepEqual(snapshot,value,'durable storage receives the exact cache snapshot');
      snapshots.push(snapshot);
      if(options.syncFailure)throw Error('unavailable');
      const task=deferred();tasks.push(task);return task.promise;
    },
    isCurrent:(value,version)=>value===active && version===active.updatedAt,
    onChange:status=>statuses.push(status), onFailure:error=>failures.push(error),
  });
  return {saver,statuses,failures,snapshots,tasks,get active(){return active;},set active(value){active=value;},get cacheWrites(){return cacheWrites;},get drops(){return drops;}};
}
(async()=>{
  const a=setup(); const first=a.saver.save(a.active);
  assert.deepEqual(a.statuses,[{error:false,pending:false,savedAt:42}]);
  a.active.work.name='second';a.active.updatedAt=2;const second=a.saver.save(a.active);
  assert.equal(a.snapshots[0].work.name,'first');
  a.tasks[1].resolve();assert.deepEqual(await second,{cached:true,durable:true});
  const count=a.statuses.length;a.tasks[0].reject(Error('old failure'));await first;
  assert.equal(a.statuses.length,count);assert.equal(a.failures.length,0);

  const obsolete=setup({cacheFails:true});const older=obsolete.saver.save(obsolete.active);
  obsolete.active.updatedAt=2;const newer=obsolete.saver.save(obsolete.active);
  obsolete.tasks[1].reject(Error('latest failure'));await newer;
  obsolete.tasks[0].resolve();await older;
  assert.equal(obsolete.statuses.at(-1).error,true);assert.equal(obsolete.failures.length,1);

  const b=setup({cacheFails:true});const pending=b.saver.save(b.active);
  assert.equal(b.cacheWrites,2);assert.equal(b.drops,1);
  assert.deepEqual(b.statuses[0],{error:false,pending:true,savedAt:42});
  b.tasks[0].resolve();await pending;assert.equal(b.statuses.at(-1).error,false);

  const c=setup({cacheFails:true,dropFails:true,syncFailure:true});
  assert.deepEqual(await c.saver.save(c.active),{cached:false,durable:false});
  assert.equal(c.cacheWrites,1);assert.equal(c.failures.length,1);
  assert.deepEqual(c.statuses.at(-1),{error:true,pending:false,savedAt:42});

  const d=setup({syncFailure:true});await d.saver.save(d.active);
  assert.equal(d.statuses.at(-1).error,false);assert.equal(d.failures.length,0);

  // A replaced workspace may have the same timestamp as a pending write.
  const e=setup({cacheFails:true});const replaced=e.saver.save(e.active);
  e.active={updatedAt:1,work:{name:'replacement'}};
  e.tasks[0].reject(Error('obsolete'));await replaced;
  assert.equal(e.statuses.length,1);assert.equal(e.failures.length,0);

  // Invalidation also suppresses callbacks after erase, even if erase fails.
  const f=setup({cacheFails:true});const erased=f.saver.save(f.active);
  f.saver.invalidate();f.tasks[0].reject(Error('obsolete'));await erased;
  assert.equal(f.statuses.length,1);assert.equal(f.failures.length,0);
  const retried=f.saver.save(f.active);f.tasks[1].resolve();await retried;
  assert.equal(f.statuses.at(-1).error,false);

  // Cache eviction retries once without warning when the cache succeeds.
  let writes=0,drops=0;const statuses=[];
  const retry=create({writeCache:()=>{if(++writes===1)throw Error('quota');},dropHistoryCache:()=>drops++,writeStore:()=>Promise.reject(Error('offline')),isCurrent:()=>true,onChange:s=>statuses.push(s),onFailure:()=>assert.fail('cached save should not warn'),now:()=>7});
  await retry.save({updatedAt:1});assert.equal(writes,2);assert.equal(drops,1);assert.equal(statuses.at(-1).error,false);
  // Skipping an oversized quick write must never evict an existing history.
  const skip=create({writeCache:()=>false,dropHistoryCache:()=>assert.fail('quick write was skipped'),writeStore:async()=>{},isCurrent:()=>true,onChange(){},onFailure:()=>assert.fail('IndexedDB saved the project')});
  assert.deepEqual(await skip.save({updatedAt:1}),{cached:false,durable:true});
  // Motion edits coalesce before serialization; closing/manual save flushes synchronously.
  const q=setup(),queued=q.saver.save(q.active,{defer:true});
  assert.equal(q.cacheWrites,0);assert.equal(q.statuses.at(-1).pending,true);
  q.active.updatedAt=2;q.active.work.name='latest';
  const queued2=q.saver.save(q.active,{defer:true});assert.equal(queued2,queued);
  q.saver.flush();assert.equal(q.cacheWrites,1);assert.equal(q.snapshots[0].work.name,'latest');
  q.tasks[0].resolve();assert.deepEqual(await queued,{cached:true,durable:true});
  const manual=setup(),scheduled=manual.saver.save(manual.active,{defer:true});
  const direct=manual.saver.save(manual.active);assert.equal(manual.cacheWrites,1);
  manual.tasks[0].resolve();await direct;await scheduled;assert.equal(manual.cacheWrites,1);
  const erasedQueue=setup(),discarded=erasedQueue.saver.save(erasedQueue.active,{defer:true});
  erasedQueue.saver.invalidate();await discarded;erasedQueue.saver.flush();assert.equal(erasedQueue.cacheWrites,0);
  const replacedQueue=setup(),obsoleteQueue=replacedQueue.saver.save(replacedQueue.active,{defer:true});
  replacedQueue.active={updatedAt:1};replacedQueue.saver.flush();await obsoleteQueue;assert.equal(replacedQueue.cacheWrites,0);
  // A suspended frame cannot swallow a manual save or delayed recovery.
  const frames=new Map();let sequence=0;
  global.requestAnimationFrame=fn=>{frames.set(++sequence,fn);return sequence;};
  global.cancelAnimationFrame=id=>frames.delete(id);
  try{
    const visible=setup(),job=visible.saver.save(visible.active,{defer:true});
    visible.saver.save(visible.active,{defer:true});
    assert.equal(frames.size,1);
    visible.saver.flush();assert.equal(frames.size,0);assert.equal(visible.cacheWrites,1);
    visible.tasks[0].resolve();await job;
    const suspended=setup(),pending=suspended.saver.save(suspended.active,{defer:true});
    await new Promise(r=>setTimeout(r,550));
    assert.equal(suspended.cacheWrites,1);assert.equal(frames.size,0);
    suspended.tasks[0].resolve();await pending;
  }finally{delete global.requestAnimationFrame;delete global.cancelAnimationFrame;}
  console.log('PASS autosave fallback, snapshots, obsolete callbacks and invalidation');
})().catch(error=>{console.error(error);process.exitCode=1;});
