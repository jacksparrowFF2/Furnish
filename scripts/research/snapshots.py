"""Read an exact, already open product/note page. Never navigate or download URLs."""
import asyncio
import base64
import hashlib
import os
import re
from urllib.parse import parse_qs, urlsplit

from cn_scraper_mcp.engines.cdp import CDPClient, CDPError, get_browser_lock
from acquisition import ROOT, failure

PORTS = {'taobao': 19222, 'jd': 9247, 'xiaohongshu': 9251, 'pdd': 9255}
PAGE = r"""(() => {
  const root = document.querySelector('main,[role=main],#noteContainer') || document.body;
  const text = root?.innerText || '';
  const images = [...new Set([...root.querySelectorAll('img')].filter(
    e => e.complete && e.naturalWidth>=120 && e.naturalHeight>=120 && e.getClientRects().length
  ).map(e=>e.currentSrc).filter(s=>s.startsWith('https://')))];
  return {url:location.href, title:document.title.slice(0,500), text:text.slice(0,80000),
    truncated:text.length>80000, images:images.slice(0,40), image_count:images.length,
    challenge:/请完成验证|拖动滑块|滑块验证|请先登录|登录后查看|访问过于频繁/.test(document.body.innerText)
      || !!document.querySelector('input[type=password],#baxia-dialog-content,#nc_1_wrapper')?.getClientRects().length};
})()"""


def platform_for(url):
    u = urlsplit(url)
    if u.scheme != 'https' or u.netloc != u.hostname or len(url) > 8192:
        raise ValueError('请提供完整的 HTTPS 商品或笔记网址')
    q = parse_qs(u.query)
    if u.hostname in ('item.taobao.com','detail.tmall.com') and u.path == '/item.htm' and q.get('id',[''])[0].isdigit():
        return 'taobao'
    if u.hostname == 'item.jd.com' and re.fullmatch(r'/\d+\.html', u.path):
        return 'jd'
    if u.hostname == 'mobile.yangkeduo.com' and u.path == '/goods.html' and q.get('goods_id',[''])[0].isdigit():
        return 'pdd'
    if u.hostname == 'www.xiaohongshu.com' and re.fullmatch(r'/(explore|discovery/item)/[\w-]+', u.path) and q.get('xsec_token'):
        return 'xiaohongshu'
    raise ValueError('仅支持专用浏览器的商品或笔记详情页，小红书请保留原链接全部访问参数')


def save_image(encoded):
    if len(encoded) > 8_000_000:
        return None
    data = base64.b64decode(encoded, validate=True)
    formats = [(b'\x89PNG\r\n\x1a\n','png'), (b'\xff\xd8\xff','jpg'), (b'GIF8','gif')]
    ext = next((e for prefix,e in formats if data.startswith(prefix)), None)
    if data.startswith(b'RIFF') and data[8:12] == b'WEBP':
        ext = 'webp'
    if not ext:
        return None
    folder = ROOT / 'images'
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = folder / (hashlib.sha256(data).hexdigest() + '.' + ext)
    if not path.exists():
        from tempfile import NamedTemporaryFile
        with NamedTemporaryFile(dir=folder, delete=False) as f:
            f.write(data)
        os.replace(f.name, path)
    return path.name


async def snapshot(tab, expected):
    await tab._send("Page.enable")
    tree = (await tab._send('Page.getResourceTree'))['frameTree']
    frame = tree['frame']
    world = await tab._send('Page.createIsolatedWorld', {'frameId':frame['id']})
    async def evaluate(expression):
        response = await tab._send('Runtime.evaluate', {'expression':expression,
            'contextId':world['executionContextId'], 'returnByValue':True, 'timeout':5000})
        return response['result']['value']
    page = await evaluate(PAGE)
    if page['url'] != expected:
        return failure('TAB_CHANGED')
    if page.pop('challenge'):
        return failure('ACTION_REQUIRED')
    if not page['text'].strip():
        return failure('EMPTY_PAGE')
    available = {r['url'] for r in tree.get('resources',[]) if r['type']=='Image'
                 and 0 < r.get('contentSize',0) <= 6_000_000}
    assets = []
    total = 0
    for url in page.pop('images'):
        if url not in available:
            continue
        try:
            resource = await tab._send('Page.getResourceContent', {'frameId':frame['id'],'url':url})
            if resource.get('base64Encoded'):
                total += len(resource['content'])
                if total > 32_000_000:
                    break
                image = save_image(resource['content'])
                if image and image not in assets:
                    assets.append(image)
        except (ValueError, RuntimeError, CDPError):
            continue
    page['assets'] = assets
    shot = await tab._send('Page.captureScreenshot', {'format':'jpeg','quality':85,'captureBeyondViewport':False})
    if await evaluate('location.href') != expected:
        return failure('TAB_CHANGED')
    page['screenshot'] = save_image(shot['data'])
    return page


class ExactTab(CDPClient):
    def _find_page_target(self, url_hint=None):
        targets = [t for t in self._get_json('/json') if t.get('type')=='page' and t.get('url')==url_hint]
        if len(targets) != 1:
            raise ValueError('TAB_NOT_UNIQUE')
        return targets[0]['webSocketDebuggerUrl']


def capture_tab(url):
    port = PORTS[platform_for(url)]
    async def read():
        async with ExactTab(port, timeout=10) as tab:
            await tab.connect(url)
            return await snapshot(tab, url)
    with get_browser_lock(port):
        try:
            return asyncio.run(read())
        except ValueError:
            return failure('TAB_NOT_UNIQUE')
        except Exception:
            return failure('TAB_UNAVAILABLE')
