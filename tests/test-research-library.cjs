'use strict';
const {spawnSync}=require('node:child_process');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const python=process.env.FURNISH_RESEARCH_PYTHON||path.join(os.homedir(),'.local/share/uv/tools/cn-scraper-mcp/bin/python');
if(!process.env.FURNISH_RESEARCH_PYTHON&&!fs.existsSync(python)){
 console.log('SKIP optional collection tests: set FURNISH_RESEARCH_PYTHON');
 return;
}
const run=createRun({prefix:'research-'});
const source=String.raw`
import asyncio, json, os, runpy, subprocess, sys, time
from unittest.mock import patch, Mock
sys.path.insert(0,'scripts/research')
import acquisition as a
worker = """
import sys,time
sys.path.insert(0,'scripts/research')
import acquisition as a
def fetch(item,limit=10):
    with open(a.ROOT/'calls','a') as f:
        print('start',item,file=f,flush=True)
        time.sleep(.55)
        print('end',item,file=f)
    return {'item':item}
print(a.acquire('jd_search',fetch,dict(item=sys.argv[1]))['_research']['source'])
"""
procs=[subprocess.Popen([sys.executable,'-c',worker,x],stdout=subprocess.PIPE,text=True)
       for x in ['one','one','two','one']]
sources=[p.communicate(timeout=12)[0].strip() for p in procs]
assert all(p.returncode==0 for p in procs) and sources.count('live')==2,sources
lines=(a.ROOT/'calls').read_text().splitlines()
assert [s.split()[0] for s in lines]==['start','end','start','end'],lines
def never(item,limit=10): raise AssertionError()
r=a.acquire('jd_search',never,dict(limit=10,item='one'))
assert r['item']=='one' and r['_research']['source']=='hit'
def challenge(): return dict(ok=False,error=dict(code='ACTION_REQUIRED'))
a.acquire('jd_product',challenge,{})
assert a.acquire('jd_search',never,dict(item='three'))['error']['code']=='ACTION_REQUIRED'
assert a.acquire('jd_search',never,dict(item='one'))['item']=='one'
assert a.resume('jd')['resumed']
a.acquire('jd_product',lambda:dict(status=429,retry_after=123),{})
assert a.status()['paused'][0]['until']>time.time()+120
assert not a.resume('jd')['ok']
with patch.dict(os.environ,FURNISH_RESEARCH_A_HOURLY='0'):
    assert a.acquire('a_test',lambda:{},{})['error']['code']=='HOURLY_BUDGET'
with a.database() as db:
    db.execute('UPDATE pauses SET until=1')
    db.execute('UPDATE records SET expires=1')
assert a.acquire('jd_search',lambda item,limit=10:dict(item='new'),dict(item='one'))['item']=='new'
date=runpy.run_path('scripts/research/capture-model-product.py')['observation_date']
assert date({'_research':{'captured_at':'2025-11-01T16:15:00+00:00'}})=='2025-11-02'
entry=runpy.run_path('scripts/research/cn-scraper-server.py')
async def check():
    m=entry['mcp']
    with patch('cn_scraper_mcp.engines.taobao.TaobaoEngine.item_detail',return_value={'title':'测试','id':'123456'}) as f:
        for kind in ['live','hit']:
            result=await m.call_tool('taobao_product',{'item_id':'123456'})
            assert result.structured_content['_research']['source']==kind,result
        async def call(name,**kwargs):
            return (await m.call_tool(name,kwargs)).structured_content
        args=dict(tool='taobao_product',arguments={'item_id':'123456'})
        assert (await call('research_capture',**args))['_research']['source']=='hit'
        assert f.call_count==1
        assert (await call('research_capture',**args,refresh=True))['_research']['source']=='live'
        assert f.call_count==2
        assert (await call('research_capture',tool='guided_login',arguments={}))['error']['code']=='UNKNOWN_READER'
        assert (await call('research_capture',tool='jd_search',arguments={'bad':'x'}))['error']['code']=='INVALID_INPUT'
        rows=(await call('research_lookup',keyword='测试',platform='taobao'))['records']
        assert len(rows)==2
        assert '测试' in (await call('research_extract',record_id=rows[0]['id']))['text']
        stats=(await call('research_status'))['statistics']['platforms']['taobao']
        assert stats['hit']==2 and stats['attempt']==2 and stats['reuse_rate']==.5,stats
    with patch.dict(entry['taobao_search'].__globals__,original_search=Mock(
            side_effect=entry['TaobaoAPIError']('RGV587'))):
        assert entry['taobao_search']()['error']['code']=='ACTION_REQUIRED'
    from cn_scraper_mcp.engines.jd import JDCaptchaError
    with patch('cn_scraper_mcp.engines.jd.JDEngine.search',side_effect=JDCaptchaError()),patch('cn_scraper_mcp.engines.jd.close_browser'):
        assert (await call('jd_search',keyword='test'))['error']['code']=='ACTION_REQUIRED'
        assert (await call('jd_product',sku='123456'))['error']['code']=='ACTION_REQUIRED'
        assert (await call('research_resume',platform='jd'))['resumed']
    assert a.classify(dict(state='ip_risk',error_code='XHS_IP_RISK'),0)==('ACTION_REQUIRED',0)
    assert a.classify(dict(error_code='JD_LOGIN_REQUIRED'),0)==('ACTION_REQUIRED',0)
    assert a.classify(dict(state='empty',error_code='XHS_EMPTY'),0)==(None,None)
    assert a.classify(dict(status=429,headers={'retry-after':'Thu, 01 Jan 1970 00:01:00 GMT'}),0)==('RATE_LIMITED',60)
    import snapshots
    url='https://www.xiaohongshu.com/explore/abc?xsec_token=123&xsec_source=search'
    assert snapshots.platform_for(url)=='xiaohongshu'
    for bad in [url.split('?')[0],url.replace('.com','.com.invalid'),'http://item.jd.com/123.html']:
        try: snapshots.platform_for(bad)
        except ValueError: pass
        else: raise AssertionError(bad)
asyncio.run(check())
print('Research scheduler checks passed')
`;
let passed=false;
try{
 const r=spawnSync(python,['-c',source],{cwd:path.resolve(__dirname,'..'),env:{...process.env,FURNISH_RESEARCH_DIR:run.discard('library')},stdio:'inherit',timeout:45000});
 if(r.error)throw r.error;
 passed=r.status===0;
 if(!passed)process.exitCode=1;
}finally{run.finish(passed);}
