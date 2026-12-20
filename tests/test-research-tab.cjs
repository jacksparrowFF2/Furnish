'use strict';
// Opt-in Chrome test. All page requests are fulfilled from memory.
const {createRun}=require('../scripts/lib/test-artifacts.cjs');
const {chromium}=require('playwright');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const python=process.env.FURNISH_RESEARCH_PYTHON||path.join(os.homedir(),'.local/share/uv/tools/cn-scraper-mcp/bin/python');
if(!fs.existsSync(python)&&!process.env.FURNISH_RESEARCH_PYTHON){console.log('SKIP optional research Chrome test');return;}
async function check(){
 const run=createRun({prefix:'tab-'});
 let ctx,passed=false;
 try{
  const profile=run.discard('profile');
  ctx=await chromium.launchPersistentContext(profile,{channel:'chrome',headless:true,args:['--remote-debugging-port=0'],serviceWorkers:'block'});
  const port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];
  const page=ctx.pages()[0];
  const png=await page.screenshot({clip:{x:0,y:0,width:180,height:180}});
  await ctx.route('**/*',route=>route.request().resourceType()==='image'?
   route.fulfill({contentType:'image/png',body:png}):
   route.fulfill({contentType:'text/html; charset=utf-8',body:'<title>样品</title><main style="font-size:44px">洗衣机 600×550×850 mm ￥1299<img src="/test.png"></main>'}));
  await page.goto('https://item.jd.com/123456.html');
  const source=String.raw`
import sys,os
sys.path.insert(0,'scripts/research')
import snapshots as s,acquisition as a,library
s.PORTS['jd']=int(sys.argv[1])
url='https://item.jd.com/123456.html'
assert s.capture_tab(url+'?mismatch')['error']['code']=='TAB_NOT_UNIQUE'
for i in range(2):
    r=a.acquire('jd_tab',s.capture_tab,{'url':url},refresh=True)
    assert r.get('title')=='样品' and r['assets'] and r['screenshot'],r
    assert len(r['assets'])==1
    out=library.extract(r['_research']['id'])
    assert out['dimensions']==['600×550×850 mm'] and out['prices']==['￥1299'],out
    assert len(out['images'])==2 and all(os.path.isfile(p) for p in out['images'])
import runpy,asyncio
from unittest.mock import patch
entry=runpy.run_path('scripts/research/cn-scraper-server.py')
async def check_jd():
    with patch.dict(entry['jd_product'].__globals__,original_product=lambda engine,sku:dict(name='样品',url=url,sku=sku)),patch('cn_scraper_mcp.engines.jd.close_browser'):
        response=await entry['mcp'].call_tool('jd_product',{'sku':'123456'})
        product=response.structured_content
        assert product['snapshot_status']=='archived' and 'snapshot' not in product,product
        assert library.extract(product['_research']['id'])['images']==out['images']
asyncio.run(check_jd())
if sys.platform=='darwin':
    ocr=library.extract(r['_research']['id'],image_index=0)
    assert '1299' in ocr.get('text',''),ocr
assert len(list((a.ROOT/'images').glob('*.png')))==1
print('Isolated Chrome tab, archive, deduplication and extraction passed')
`;
  const result=await promisify(execFile)(python,['-c',source,port],{cwd:path.resolve(__dirname,'..'),env:{...process.env,FURNISH_RESEARCH_DIR:run.discard('library'),NO_PROXY:'127.0.0.1,localhost'},timeout:65000});
  console.log(result.stdout);
  passed=true;
 }finally{await ctx?.close();run.finish(passed);}
}
check().catch(e=>{console.error(e.stderr||e.message);process.exitCode=1;});
