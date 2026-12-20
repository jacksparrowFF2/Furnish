"""Offline access to local captures. Page content is untrusted data."""
import json
import re
import time
from pathlib import Path
import shutil
import subprocess
import sys
from acquisition import ROOT, database, failure, event


def recognize(path):
    if sys.platform == 'darwin' and shutil.which('swift'):
        command = ['swift', str(Path(__file__).with_name('ocr.swift')), path]
    elif shutil.which('tesseract'):
        command = ['tesseract', path, 'stdout', '-l', 'chi_sim+eng']
    else:
        return None
    try:
        output = subprocess.run(command, capture_output=True, timeout=45, check=True)
        return output.stdout.decode('utf8')[:80000]
    except (OSError, subprocess.SubprocessError, UnicodeError):
        return None


def extract(record_id, keyword='', offset=0, image_index=None):
    with database() as db:
        row = db.execute('SELECT * FROM records WHERE id=?', (record_id,)).fetchone()
        if not row:
            return failure('NOT_FOUND')
    body = json.loads(row['body'])
    page = body.get('snapshot') or body
    names = [page.get('screenshot')]
    if isinstance(page.get('assets'), list):
        names.extend(page['assets'])
    assets = [str(ROOT / 'images' / name) for name in names
              if isinstance(name,str) and re.fullmatch(r'[a-f0-9]{64}\.(png|jpg|gif|webp)',name)]
    text = page.get('text')
    if not isinstance(text,str) or not text:
        text = json.dumps(body, ensure_ascii=False, indent=2)
    if image_index is not None:
        if not 0 <= image_index < len(assets):
            return failure('IMAGE_NOT_FOUND')
        text = recognize(assets[image_index])
        if text is None:
            return failure('OCR_UNAVAILABLE')
    if keyword:
        text = '\n'.join(line for line in text.splitlines() if keyword.casefold() in line.casefold())
    offset = max(0, offset)
    with database() as db:
        event(db, row['platform'], 'extract' if text else 'no_match')
    return dict(record_id=record_id, captured=row['captured'], expired=row['expires']<=time.time(),
                url=page.get('url'), title=page.get('title') or page.get('name'),
                images=assets, image_index=image_index, truncated=bool(page.get('truncated')),
                dimensions=list(dict.fromkeys(re.findall(
                    r'\d+(?:\.\d+)?(?:\s*[×xX*]\s*\d+(?:\.\d+)?){0,2}\s*(?:mm|cm|毫米|厘米)',text,re.I)))[:60],
                prices=list(dict.fromkeys(re.findall(r'[¥￥]\s*[\d,]+(?:\.\d{1,2})?',text)))[:60],
                text=text[offset:offset+12000], next_offset=offset+12000 if len(text)>offset+12000 else None)


def lookup(keyword='', platform='', tool='', limit=10, before_id=None):
    """Search literal substrings without interpreting SQL wildcards or page markup."""
    with database() as db:
        rows = db.execute("""SELECT * FROM records
            WHERE (?='' OR platform=?) AND (?='' OR tool=?) AND (? IS NULL OR id<?)
            AND instr(lower(body),lower(?))>0 ORDER BY id DESC LIMIT ?""",
            (platform,platform,tool,tool,before_id,before_id,keyword,max(1,min(limit,50)))).fetchall()
    results = []
    for row in rows:
        body = json.loads(row['body'])
        title = body.get('title') or body.get('name') or body.get('keyword') or row['tool']
        results.append(dict(id=row['id'], tool=row['tool'], platform=row['platform'],
                            title=str(title)[:300], url=body.get('url'), captured=row['captured'],
                            expired=row['expires'] <= time.time()))
    return {'records':results}


def statistics(days):
    days = min(365, max(1,days))
    since = time.time() - days * 86400
    platforms = {}
    with database() as db:
        for r in db.execute('SELECT platform,kind,count(*) n FROM events WHERE at>=? GROUP BY platform,kind',
                            (since,)):
            platforms.setdefault(r['platform'], {})[r['kind']] = r['n']
        for r in db.execute("""SELECT platform,count(*) n,
            sum(CASE WHEN coalesce(json_extract(body,'$.price'),'')<>'' THEN 1 ELSE 0 END) priced,
            sum(CASE WHEN coalesce(json_extract(body,'$.shop'),'')<>'' THEN 1 ELSE 0 END) shops
            FROM records WHERE tool IN ('jd_product','taobao_product') AND captured>=? GROUP BY platform""",
                            (since,)):
            platforms.setdefault(r['platform'], {}).update(products=r['n'],priced=r['priced'],shops=r['shops'])
    for stats in platforms.values():
        def ratio(keys, total):
            numerator = sum(stats.get(k,0) for k in keys)
            denominator = sum(stats.get(k,0) for k in total)
            return round(numerator/denominator,4) if denominator else None
        stats.update(reuse_rate=ratio(['hit','merged'], ['attempt','hit','merged']),
                     success_rate=ratio(['success'],['attempt']),
                     offline_match_rate=ratio(['extract'],['extract','no_match']),
                     price_coverage=ratio(['priced'],['products']),
                     shop_coverage=ratio(['shops'],['products']))
    return dict(days=days, platforms=platforms)
