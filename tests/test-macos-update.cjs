'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {checkIdentity,snapshot,compare,expiredImages,permissionEvidence}=require('../scripts/update-macos.cjs');
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const job=createRun({parent:path.resolve(__dirname,'../verification.noindex/macos-updates'),prefix:'guards-'});
let passed=false;
try{
 const hash='a'.repeat(40);
 assert.equal(checkIdentity(hash,hash.toUpperCase()),hash.toUpperCase());
 for(const pair of [[undefined,hash],[hash,'-'],[hash,'b'.repeat(40)]])assert.throws(()=>checkIdentity(...pair));
 const plan={save:{mode:'saved',pending:false,message:'已保存\n保存位置：/test space/1601.json\n最后成功保存：今天'},
  plan:{id:'1601'},activeDesign:{id:'03'},furniture:[{id:'2'},{id:'1'}]};
 for(const change of [{pending:true},{mode:'cache'},{message:''}])
  assert.throws(()=>snapshot({...plan,save:{...plan.save,...change}}));
 const sha=value=>createHash('sha256').update(value).digest('hex');
 const baseline=sha(JSON.stringify(snapshot(plan)));
 compare(baseline,snapshot({...plan,revision:'another session',furniture:plan.furniture.toReversed()}));
 for(const change of [{plan:{id:'other'}},{activeDesign:{id:'04'}},{furniture:[{id:'3'}]},
  {save:{...plan.save,message:'保存位置：/other.json'}}])
  assert.throws(()=>compare(baseline,snapshot({...plan,...change})));
 const ctx='AUTHREQ_CTX: msgID=170.12, service=kTCCServiceSystemPolicyDocumentsFolder,\n';
 const log=ctx+'AUTHREQ_ATTRIBUTION: msgID=170.12, pid=314,\nAUTHREQ_SUBJECT: msgID=170.12, subject=local.furnish.desktop,\nAUTHREQ_RESULT: msgID=170.12, authValue=2,';
 assert.match(permissionEvidence(log,314),/获准/);
 assert.match(permissionEvidence(log,315),/未验证/);
 assert.match(permissionEvidence(log+'\nAUTHREQ_PROMPT: msgID=170.12,',314),/人工复核/);
 const dir=job.discard('images');
 fs.mkdirSync(dir);
 const history='abcdef'.split('').map(c=>c.repeat(40));
 const receipts=history.map(commit=>{
  const image='Furnish-1.0.0-'+commit.slice(0,8)+'.dmg';
  fs.writeFileSync(path.join(dir,image),commit);
  return {commit,image,verified:true,sha256:sha(commit)};
 });
 receipts[3].verified=false;
 receipts[4].sha256='wrong';
 receipts[5].image='../'+receipts[5].image;
 assert.deepEqual(expiredImages(dir,receipts.toReversed(),history),[path.join(dir,receipts[2].image)]);
 assert.deepEqual(expiredImages(dir,receipts,history.slice(1)),[]);
 passed=true;
 console.log('PASS identity, saved state, restoration, TCC evidence and verified DMG retention');
}finally{job.finish(passed);}
