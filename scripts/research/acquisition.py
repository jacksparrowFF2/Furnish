"""Shared local scheduler. No upstream work inside a database transaction."""
from contextlib import contextmanager
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import hashlib
import inspect
import json
import math
import os
from pathlib import Path
import re
import sqlite3
import time

ROOT = Path(os.environ.get('FURNISH_RESEARCH_DIR', Path(__file__).resolve().parents[2] / '.local/research.noindex'))
SCHEMA = """
CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT, key TEXT, touched REAL);
CREATE TABLE IF NOT EXISTS pauses(platform TEXT PRIMARY KEY, reason TEXT, until REAL);
CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY, platform TEXT, tool TEXT, key TEXT,
    captured REAL, expires REAL, body TEXT);
CREATE INDEX IF NOT EXISTS by_key ON records(key,id);
CREATE TABLE IF NOT EXISTS events(platform TEXT, kind TEXT, at REAL);
CREATE INDEX IF NOT EXISTS by_time ON events(platform,kind,at);
CREATE TABLE IF NOT EXISTS failures(key TEXT PRIMARY KEY, at REAL, code TEXT);
"""


@contextmanager
def database():
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(ROOT / 'library.sqlite', timeout=10)
    db.row_factory = sqlite3.Row
    try:
        db.executescript(SCHEMA)
        with db:
            db.execute('BEGIN IMMEDIATE')
            yield db
    finally:
        db.close()


def failure(code, **extra):
    return dict(ok=False, error=dict(code=code, retryable=False, **extra))


def classify(result, now):
    err = result.get('error') or {}
    code = (err.get('code') if isinstance(err, dict) else None) or result.get('error_code')
    state = result.get('state')
    status = result.get('status_code', result.get('status'))
    if code == 'XHS_EMPTY' and state == 'empty' and not err:
        return None, None
    if not (err or code or result.get('ok') is False or state in ('captcha','login_wall','login_expired','ip_risk','error')
            or str(status) in ('401','403','429')):
        return None, None
    detail = f'{code} {err} {state} {status}'
    if code == 'RATE_LIMITED' or re.search(r'\b429\b|限流|访问频繁', detail):
        delay = result.get('retry_after') or (err.get('retry_after') if isinstance(err, dict) else None)
        delay = delay or result.get('retry_after_seconds')
        headers = result.get('headers') or {}
        if isinstance(headers, dict):
            delay = delay or headers.get('Retry-After') or headers.get('retry-after')
        try:
            seconds = float(delay)
            until = now + seconds if math.isfinite(seconds) and seconds > 0 else now + 900
        except (TypeError, ValueError):
            try:
                until = max(now + 1, parsedate_to_datetime(str(delay)).timestamp())
            except (ValueError, TypeError, OverflowError):
                until = now + 900
        return 'RATE_LIMITED', until
    if code in ('ACTION_REQUIRED','AUTH_REQUIRED','COOKIE_EXPIRED','COOKIE_MISSING','FORBIDDEN') or re.search(
            r'\b40[13]\b|captcha|login_(wall|expired|required)|ip_risk|RGV587|验证码|滑块|登录过期|拒绝访问', detail, re.I):
        return 'ACTION_REQUIRED', 0
    return 'FAILED', None


def event(db, platform, kind):
    db.execute('INSERT INTO events VALUES(?,?,?)', (platform, kind, time.time()))


def present(row, source):
    body = json.loads(row['body'])
    if row['tool'].endswith('_tab'):
        body.pop('text', None)
    if 'snapshot' in body:
        body.pop('snapshot')
        body['snapshot_status'] = 'archived'
    return {**body, '_research': dict(
        id=row['id'], source=source, captured_at=datetime.fromtimestamp(
            row['captured'], timezone.utc).isoformat(), expires=row['expires'])}


def pause(db, platform, now):
    return db.execute('SELECT * FROM pauses WHERE platform=? AND (until=0 OR until>?)',
                      (platform, now)).fetchone()


def resume(platform):
    with database() as db:
        row = pause(db, platform, time.time())
        if row and row['until']:
            return failure('RATE_LIMITED', until=row['until'])
        return {'resumed': bool(db.execute('DELETE FROM pauses WHERE platform=?', (platform,)).rowcount)}


def status():
    with database() as db:
        return dict(queue=[dict(r) for r in db.execute(
            'SELECT platform,count(*) pending FROM jobs GROUP BY platform')],
            paused=[dict(r) for r in db.execute('SELECT * FROM pauses WHERE until=0 OR until>?', (time.time(),))])


def ttl(name):
    if name.endswith(('_product','_product_detail')):
        return 12 * 3600
    if name.endswith(('_note','_article','_answer')):
        return 7 * 86400
    return 6 * 3600


def acquire(name, fn, args, refresh=False):
    bound = inspect.signature(fn).bind(**args)
    bound.apply_defaults()
    platform = name.split('_')[0]
    key = hashlib.sha256(json.dumps([name, bound.arguments], sort_keys=True).encode()).hexdigest()
    started = time.time()
    deadline = time.monotonic() + 75
    ticket = None
    # The second SQLite file is only an OS-backed mutex. Process exit releases it
    # even when the worker died during a browser call. Different platforms overlap.
    guard = None
    try:
        while True:
            with database() as db:
                now = time.time()
                row = db.execute('SELECT * FROM records WHERE key=? ORDER BY id DESC LIMIT 1', (key,)).fetchone()
                if row and row['expires'] > now and (not refresh or row['captured'] >= started):
                    kind = 'merged' if row['captured'] >= started else 'hit'
                    event(db, platform, kind)
                    return present(row, kind)
                blocked = pause(db, platform, now)
                if blocked:
                    event(db, platform, 'blocked')
                    return failure(blocked['reason'], platform=platform, until=blocked['until'])
                failed = db.execute('SELECT code FROM failures WHERE key=? AND at>=?', (key, started)).fetchone()
                if failed:
                    event(db, platform, 'merged_error')
                    return failure(failed['code'])
                if time.monotonic() >= deadline:
                    return failure('QUEUE_TIMEOUT')
                db.execute('DELETE FROM jobs WHERE touched<?', (now - 30,))
                if ticket is None or not db.execute('UPDATE jobs SET touched=? WHERE id=?', (now,ticket)).rowcount:
                    ticket = db.execute('INSERT INTO jobs(platform,key,touched) VALUES(?,?,?)',
                                        (platform,key,now)).lastrowid
                first = db.execute('SELECT min(id) FROM jobs WHERE platform=?', (platform,)).fetchone()[0]
                if first == ticket:
                    if guard is None:
                        guard = sqlite3.connect(ROOT / (platform + '.lock.sqlite'), timeout=0)
                    try:
                        guard.execute('BEGIN IMMEDIATE')
                    except sqlite3.OperationalError as exc:
                        if exc.sqlite_errorcode != sqlite3.SQLITE_BUSY:
                            raise
                    else:
                        budget = int(os.environ.get('FURNISH_RESEARCH_' + platform.upper() + '_HOURLY', 60))
                        count = db.execute("SELECT count(*) FROM events WHERE platform=? AND kind='attempt' AND at>?",
                                           (platform, now - 3600)).fetchone()[0]
                        if count >= budget:
                            event(db, platform, 'budget')
                            return failure('HOURLY_BUDGET')
                        event(db, platform, 'attempt')
                        break
            time.sleep(.2)
        try:
            result = fn(**bound.arguments)
            if not isinstance(result, dict):
                result = failure('INVALID_RESPONSE')
        except Exception:
            result = failure('UPSTREAM_ERROR')
        now = time.time()
        code, until = classify(result, now)
        with database() as db:
            if code:
                event(db, platform, code)
                db.execute('INSERT OR REPLACE INTO failures VALUES(?,?,?)', (key, now, code))
                if until is not None:
                    db.execute('INSERT OR REPLACE INTO pauses VALUES(?,?,?)', (platform,code,until))
                    if isinstance(result.get('error'), dict):
                        result['error']['retryable'] = False
                return result
            event(db, platform, 'success')
            receipt = db.execute('INSERT INTO records(platform,tool,key,captured,expires,body) VALUES(?,?,?,?,?,?)',
                                 (platform,name,key,now,now+ttl(name),json.dumps(result, ensure_ascii=False)))
            return present(db.execute('SELECT * FROM records WHERE id=?', (receipt.lastrowid,)).fetchone(), 'live')
    finally:
        if guard:
            guard.close()
        if ticket is not None:
            with database() as db:
                db.execute('DELETE FROM jobs WHERE id=?', (ticket,))
