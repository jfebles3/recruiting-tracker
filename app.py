"""Recruiting tracker: local web app. Run `python app.py`, then open http://127.0.0.1:8417.
`python app.py --install` adds a desktop shortcut that opens it with one click.

Stdlib only. Data lives next to this file:
  recruit.db          everything the app knows (demo.db with --demo)
  client_secret.json  your Google OAuth desktop client (see README.md)
  token.json          Gmail sign-in (read-only scope), written after you connect
"""
import base64, datetime as dt, email.utils, hashlib, html, json, os, re, secrets, socket, sqlite3, subprocess, sys
import threading, time, urllib.parse, urllib.request, urllib.error, webbrowser
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

HERE = os.path.dirname(os.path.abspath(__file__))
DEMO = '--demo' in sys.argv  # made-up athlete and schools, for screenshots and trying the app
DB = os.path.join(HERE, 'demo.db' if DEMO else 'recruit.db')
CLIENT = os.path.join(HERE, 'client_secret.json')
TOKEN = os.path.join(HERE, 'token.json')
# Your own templates and research files live in private/ (git-ignored). A fresh clone falls back to example/.
DATA = os.path.join(HERE, 'demo' if DEMO else 'private' if os.path.isdir(os.path.join(HERE, 'private')) else 'example')
PORT = 8417
SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'
SYNC_EVERY = 300          # seconds
SYNC_DAYS = 180          # first sync looks back this far, unless Settings has a start date
FREEMAIL = {'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'aol.com'}

SCHEMA = """
create table if not exists schools(id integer primary key, name text unique, conference text, rank int, tier text,
  roster_best text, fall_best text, reason text, roster_url text, major text, sheet_status text,
  stage text default '', target_mark real, target_note text default '', waiting_on text default '', notes text default '',
  snooze_until text default '', lat real, lon real);
create table if not exists contacts(id integer primary key, school_id int, name text, email text, role text, auto int default 0);
create table if not exists messages(id text primary key, thread_id text, school_id int, direction text, from_addr text,
  from_name text, to_addrs text, subject text, snippet text, body text, ts int, is_coach int, seen int default 1);
create table if not exists logs(id integer primary key, school_id int, ts int, kind text, text text);
create table if not exists programs(id integer primary key, school_id int, use text, area text, program text,
  deadline_text text, deadline_date text, deadline_status text, deadline_details text, assessment text, source text,
  status text default '');
create table if not exists conferences(name text primary key, eighth text, slowest_prelim text, place text, points text, outlook text);
create table if not exists settings(key text primary key, value text);
"""


def db():
    c = sqlite3.connect(DB, timeout=10)
    c.row_factory = sqlite3.Row
    return c


def setting(c, key, default=None):
    r = c.execute('select value from settings where key=?', (key,)).fetchone()
    return r[0] if r else default


def set_setting(c, key, value):
    c.execute('insert or replace into settings values(?,?)', (key, str(value)))


# ---------------------------------------------------------------- adding schools

SCHOOL_COLS = {'school': 'name', 'conference': 'conference', 'team_best': 'roster_best', 'returning_best': 'fall_best',
               'program': 'major', 'notes': 'notes', 'lat': 'lat', 'lon': 'lon'}


def add_schools(c, rows):
    """rows: dicts with a 'school' key plus any SCHOOL_COLS key, and optional coach/email/role. Returns how many were new."""
    added = 0
    rank = c.execute('select coalesce(max(rank), 0) from schools').fetchone()[0]
    for r in rows:
        r = {k.strip().lower().replace(' ', '_'): str(v).strip() for k, v in r.items() if v is not None}
        if not r.get('school'):
            continue
        sid = c.execute('select id from schools where lower(name)=lower(?)', (r['school'],)).fetchone()
        if sid:
            sid = sid[0]
        else:
            rank += 1
            vals = {col: (float(r[k]) if col in ('lat', 'lon') else r[k]) for k, col in SCHOOL_COLS.items() if r.get(k)}
            vals['rank'] = rank
            cur = c.execute(f'insert into schools({", ".join(vals)}) values({", ".join("?" * len(vals))})', tuple(vals.values()))
            sid, added = cur.lastrowid, added + 1
        if (r.get('coach') or r.get('email')) and not c.execute(
                'select 1 from contacts where school_id=? and lower(email)=lower(?) and name=?', (sid, r.get('email', ''), r.get('coach', ''))).fetchone():
            c.execute('insert into contacts(school_id, name, email, role) values(?,?,?,?)',
                      (sid, r.get('coach', ''), r.get('email', ''), r.get('role', '')))
    return added


def freemail(c):
    """Shared mail domains: matching by domain there would mix up schools. Your own school's domain counts too."""
    home = (setting(c, 'home_domain') or '').lower().lstrip('@')
    return FREEMAIL | ({home} if home else set())


# ---------------------------------------------------------------- matching Gmail messages to schools

def domain_of(addr):
    host = addr.rsplit('@', 1)[-1].lower()
    return '.'.join(host.split('.')[-2:])


def strip_quoted(body):
    """Keep only the new text of an email: cut at 'On ... wrote:' and similar reply headers."""
    body = body.replace('\r\n', '\n')
    for pat in (r'\n[^\n]{0,20}On [^\n]{5,200}wrote:\s*\n', r'\n-+ ?Original Message ?-+', r'\n_{10,}\s*\nFrom:',
                r'\nFrom: [^\n]+\n(Sent|Date): '):
        m = re.search(pat, body, re.S)
        if m:
            body = body[:m.start()]
    return '\n'.join(l for l in body.split('\n') if not l.startswith('>')).strip()


def match_message(c, me, msg):
    """msg: dict(id, thread_id, from_addr, from_name, to_addrs[list], ...). Returns (school_id, is_coach) or (None, 0)."""
    out = msg['from_addr'] == me
    others = [a for a in (msg['to_addrs'] if out else [msg['from_addr']]) if a and a != me]
    known = c.execute('select school_id from messages where thread_id=? and school_id is not null limit 1',
                      (msg['thread_id'],)).fetchone()
    my_thread = out or c.execute("select 1 from messages where thread_id=? and direction='out'", (msg['thread_id'],)).fetchone()
    if known:
        sid = known[0]
    else:
        sid = None
        for a in others:
            r = c.execute('select school_id from contacts where lower(email)=?', (a,)).fetchone()
            if r:
                sid = r[0]
                break
        if sid is None:
            domains = {}
            free = freemail(c)
            for r in c.execute("select school_id, email from contacts where email like '%@%'"):
                dom = domain_of(r['email'])
                if dom not in free:
                    domains.setdefault(dom, r['school_id'])
            for a in others:
                if domain_of(a) in domains:
                    sid = domains[domain_of(a)]
                    break
    if sid is None:
        return None, 0
    is_contact = any(c.execute('select 1 from contacts where lower(email)=?', (a,)).fetchone() for a in others)
    return sid, int(bool(out or is_contact or my_thread))


def store_message(c, me, msg):
    if c.execute('select 1 from messages where id=?', (msg['id'],)).fetchone():
        return False
    sid, is_coach = match_message(c, me, msg)
    if sid is None:
        return False
    out = msg['from_addr'] == me
    if not out and is_coach and not c.execute('select 1 from contacts where lower(email)=?', (msg['from_addr'],)).fetchone():
        c.execute('insert into contacts(school_id, name, email, role, auto) values(?,?,?,?,1)',
                  (sid, msg['from_name'] or msg['from_addr'], msg['from_addr'], 'Added from a reply'))
    c.execute('insert into messages values(?,?,?,?,?,?,?,?,?,?,?,?,?)',
              (msg['id'], msg['thread_id'], sid, 'out' if out else 'in', msg['from_addr'], msg['from_name'],
               ', '.join(msg['to_addrs']), msg['subject'], msg['snippet'], strip_quoted(msg['body']), msg['ts'],
               is_coach, 1 if out or not is_coach else 0))
    return True


# ---------------------------------------------------------------- Gmail API (read-only)

class Gmail:
    def __init__(self):
        self.lock = threading.Lock()
        self.status = {'connected': os.path.exists(TOKEN) and not DEMO, 'last_sync': None, 'error': None, 'running': False, 'added': 0, 'note': ''}
        self.next_call = 0
        self.pending = {}  # oauth state -> code_verifier

    def client(self):
        with open(CLIENT) as f:
            j = json.load(f)
        return j.get('installed') or j.get('web')

    def auth_url(self):
        cl = self.client()
        state, verifier = secrets.token_urlsafe(16), secrets.token_urlsafe(48)
        self.pending[state] = verifier
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
        return 'https://accounts.google.com/o/oauth2/v2/auth?' + urllib.parse.urlencode({
            'client_id': cl['client_id'], 'redirect_uri': f'http://127.0.0.1:{PORT}/oauth/callback',
            'response_type': 'code', 'scope': SCOPE, 'access_type': 'offline', 'prompt': 'consent',
            'state': state, 'code_challenge': challenge, 'code_challenge_method': 'S256'})

    def _token_request(self, fields):
        cl = self.client()
        data = urllib.parse.urlencode({'client_id': cl['client_id'], 'client_secret': cl['client_secret'], **fields}).encode()
        with urllib.request.urlopen('https://oauth2.googleapis.com/token', data, timeout=30) as r:
            return json.load(r)

    def finish_auth(self, state, code):
        verifier = self.pending.pop(state)  # KeyError on a forged or stale state
        tok = self._token_request({'grant_type': 'authorization_code', 'code': code, 'code_verifier': verifier,
                                   'redirect_uri': f'http://127.0.0.1:{PORT}/oauth/callback'})
        tok['expires_at'] = time.time() + tok.get('expires_in', 3600) - 60
        with open(TOKEN, 'w') as f:
            json.dump(tok, f)
        self.status.update(connected=True, error=None)

    def access_token(self):
        with open(TOKEN) as f:
            tok = json.load(f)
        if time.time() > tok.get('expires_at', 0):
            new = self._token_request({'grant_type': 'refresh_token', 'refresh_token': tok['refresh_token']})
            tok.update(access_token=new['access_token'], expires_at=time.time() + new.get('expires_in', 3600) - 60)
            with open(TOKEN, 'w') as f:
                json.dump(tok, f)
        return tok['access_token']

    def api(self, path, **params):
        url = 'https://gmail.googleapis.com/gmail/v1/users/me/' + path + ('?' + urllib.parse.urlencode(params) if params else '')
        for wait in (5, 10, 20, 40, 60, 60):
            time.sleep(max(0, self.next_call - time.time()))  # pace calls: Gmail rate-limits per minute
            self.next_call = time.time() + 0.3
            req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + self.access_token()})
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    return json.load(r)
            except urllib.error.HTTPError as e:
                body = e.read().decode(errors='replace')
                if e.code == 429 or (e.code == 403 and ('Quota exceeded' in body or 'ateLimit' in body)):
                    self.status.update(error=None, note=f'Gmail asked to slow down, waiting {wait}s')
                    time.sleep(wait)
                    continue
                raise urllib.error.HTTPError(e.url, e.code, body, e.headers, None) from None
        raise RuntimeError('Gmail kept rate-limiting; will retry on the next sync')

    def list_ids(self, q):
        ids, page = [], None
        while True:
            res = self.api('messages', q=q, maxResults=500, **({'pageToken': page} if page else {}))
            ids += [m['id'] for m in res.get('messages', [])]
            page = res.get('nextPageToken')
            if not page:
                return ids

    def sync(self):
        if DEMO:  # never touch a real mailbox with demo data
            return
        if not self.lock.acquire(blocking=False):
            return
        self.status.update(running=True)
        try:
            c = db()
            me = setting(c, 'me')
            if not me:
                me = self.api('profile')['emailAddress'].lower()
                with c:
                    set_setting(c, 'me', me)
            first = setting(c, 'synced_once') != '1'
            start = setting(c, 'sync_from') or (dt.date.today() - dt.timedelta(days=SYNC_DAYS)).isoformat()
            since = f'after:{start.replace("-", "/")}' if first else 'newer_than:3d'
            free = freemail(c)
            domains = sorted({domain_of(r[0]) for r in c.execute("select email from contacts where email like '%@%'")} - free)
            addrs = sorted({r[0].lower() for r in c.execute("select email from contacts where email like '%@%'")
                            if domain_of(r[0]) in free})
            terms = domains + addrs
            ids = set()
            for i in range(0, len(terms), 15):
                chunk = ' OR '.join(terms[i:i + 15])
                ids.update(self.list_ids(f'{{from:({chunk}) to:({chunk}) cc:({chunk})}} {since} -in:draft'))
            known = {r[0] for r in c.execute('select id from messages')}
            todo, msgs = sorted(ids - known), []
            for n, i in enumerate(todo, 1):
                self.status.update(note=f'Reading email {n} of {len(todo)}')
                msgs.append(parse_gmail(self.api(f'messages/{i}', format='full')))
            added = 0
            with c:
                for m in sorted(msgs, key=lambda m: m['ts']):
                    added += store_message(c, me, m)
                if first:  # mail from before the app existed was already read in Gmail: don't flag it New
                    c.execute('update messages set seen=1')
                set_setting(c, 'synced_once', '1')
            c.close()
            self.status.update(last_sync=time.time(), error=None, added=added, connected=True)
        except urllib.error.HTTPError as e:
            detail = (e.read().decode(errors='replace') if e.fp else str(e.msg))[:300]
            self.status.update(error=f'Gmail said {e.code}: {detail}')
            if e.code in (400, 401) and 'invalid_grant' in detail:
                self.status.update(connected=False, error='Gmail sign-in expired. Click Connect Gmail again.')
        except Exception as e:  # network down etc.: keep the app running, show the error
            self.status.update(error=f'{type(e).__name__}: {e}')
        finally:
            self.status.update(running=False, note='')
            self.lock.release()

    def loop(self):
        while True:
            if os.path.exists(TOKEN) and os.path.exists(CLIENT):
                self.sync()
            time.sleep(SYNC_EVERY)


def parse_gmail(m):
    hdr = {h['name'].lower(): h['value'] for h in m['payload'].get('headers', [])}
    name, addr = email.utils.parseaddr(hdr.get('from', ''))
    to = [a.lower() for _, a in email.utils.getaddresses([hdr.get('to', ''), hdr.get('cc', '')]) if a]

    def text(p):
        mime, data = p.get('mimeType', ''), p.get('body', {}).get('data')
        if mime == 'text/plain' and data:
            return base64.urlsafe_b64decode(data + '==').decode('utf-8', 'replace')
        for sub in p.get('parts', []):
            t = text(sub)
            if t:
                return t
        if mime == 'text/html' and data:
            h = base64.urlsafe_b64decode(data + '==').decode('utf-8', 'replace')
            h = re.sub(r'(?is)<(script|style).*?</\1>', '', h)
            h = re.sub(r'(?i)<br\s*/?>|</p>|</div>', '\n', h)
            return html.unescape(re.sub(r'<[^>]+>', '', h))
        return ''

    return {'id': m['id'], 'thread_id': m['threadId'], 'from_addr': addr.lower(), 'from_name': name,
            'to_addrs': to, 'subject': hdr.get('subject', ''), 'snippet': html.unescape(m.get('snippet', '')),
            'body': text(m['payload']), 'ts': int(m['internalDate'])}


GMAIL = Gmail()


# ---------------------------------------------------------------- HTTP

def state():
    c = db()
    rows = lambda q, *a: [dict(r) for r in c.execute(q, a)]
    out = {'schools': rows('select * from schools order by rank'),
           'contacts': rows('select * from contacts order by auto, id'),
           'messages': rows('select * from messages order by ts'),
           'logs': rows('select * from logs order by ts'),
           'programs': rows('select * from programs order by school_id, case use when "Preferred" then 0 else 1 end, id'),
           'conferences': rows('select * from conferences'),
           'settings': {r['key']: r['value'] for r in c.execute('select * from settings')},
           'gmail': {**GMAIL.status, 'has_client': os.path.exists(CLIENT)}, 'demo': DEMO}
    c.close()
    return out


SCHOOL_FIELDS = {'stage', 'target_mark', 'target_note', 'waiting_on', 'notes', 'snooze_until', 'conference', 'roster_best', 'fall_best',
                 'major', 'lat', 'lon'}
SETTING_KEYS = {'name', 'event', 'pr', 'term', 'home_school', 'home_domain', 'home_lat', 'home_lon', 'subject', 'cadence_days', 'sync_from'}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body=b'', ctype='application/json', headers=()):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Cache-Control', 'no-store')
        for k, v in headers:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def json(self, obj, code=200):
        self.send(code, json.dumps(obj).encode())

    def host_ok(self):
        # blocks DNS-rebinding: only answer requests addressed to this machine
        return self.headers.get('Host', '') in (f'127.0.0.1:{PORT}', f'localhost:{PORT}')

    def do_GET(self):
        if not self.host_ok():
            return self.send(403)
        u = urllib.parse.urlparse(self.path)
        static = {'/': ('index.html', 'text/html'), '/static/app.css': ('static/app.css', 'text/css'), '/static/icon.svg': ('static/icon.svg', 'image/svg+xml'),
                  '/static/app.js': ('static/app.js', 'text/javascript'), '/templates.js': (os.path.join(DATA, 'templates.js'), 'text/javascript'),
                  '/deadlines.json': (os.path.join(DATA, 'deadlines.json'), 'application/json'),
                  '/results.json': (os.path.join(DATA, 'results.json'), 'application/json')}
        if u.path in static:
            name, ctype = static[u.path]
            with open(os.path.join(HERE, name), 'rb') as f:
                return self.send(200, f.read(), ctype + '; charset=utf-8')
        if u.path == '/api/state':
            return self.json(state())
        if u.path == '/oauth/start':
            if DEMO:
                return self.send(400, b'Gmail is off in demo mode', 'text/plain')
            if not os.path.exists(CLIENT):
                return self.send(400, b'client_secret.json missing: see README.md', 'text/plain')
            return self.send(302, headers=[('Location', GMAIL.auth_url())])
        if u.path == '/oauth/callback':
            q = dict(urllib.parse.parse_qsl(u.query))
            try:
                GMAIL.finish_auth(q.get('state', ''), q['code'])
            except Exception as e:
                return self.send(400, f'Gmail connect failed: {q.get("error") or e}'.encode(), 'text/plain')
            threading.Thread(target=GMAIL.sync, daemon=True).start()
            return self.send(302, headers=[('Location', '/#settings')])
        self.send(404)

    def do_POST(self):
        # custom header forces a CORS preflight, so other websites cannot post here
        if not self.host_ok() or self.headers.get('X-App') != '1':
            return self.send(403)
        n = int(self.headers.get('Content-Length') or 0)
        body = json.loads(self.rfile.read(n) or b'{}')
        parts = self.path.strip('/').split('/')[1:]  # drop 'api'
        if parts == ['quit']:  # Settings → Stop the app (there is no console window to close)
            self.json({'ok': True})
            threading.Thread(target=lambda: (time.sleep(.3), os._exit(0)), daemon=True).start()
            return
        c = db()
        try:
            with c:
                if parts[0] == 'schools':
                    return self.json({'added': add_schools(c, body['rows'])})
                elif parts[0] == 'school' and parts[2:] == ['delete']:
                    sid = int(parts[1])
                    for t in ('contacts', 'messages', 'logs', 'programs'):
                        c.execute(f'delete from {t} where school_id=?', (sid,))
                    c.execute('delete from schools where id=?', (sid,))
                elif parts[0] == 'school':
                    for k, v in body.items():
                        if k in SCHOOL_FIELDS:
                            c.execute(f'update schools set {k}=? where id=?', (v, int(parts[1])))
                elif parts[0] == 'seen':
                    c.execute('update messages set seen=1 where school_id=?', (int(parts[1]),))
                elif parts[0] == 'contact' and len(parts) == 1:
                    c.execute('insert into contacts(school_id, name, email, role) values(?,?,?,?)',
                              (int(body['school_id']), body.get('name', ''), body.get('email', '').strip(), body.get('role', '')))
                elif parts[0] == 'contact' and parts[2] == 'delete':
                    c.execute('delete from contacts where id=?', (int(parts[1]),))
                elif parts[0] == 'log' and len(parts) == 1:
                    ts = body.get('ts') or int(time.time() * 1000)
                    c.execute('insert into logs(school_id, ts, kind, text) values(?,?,?,?)',
                              (int(body['school_id']), int(ts), body.get('kind', 'note'), body['text']))
                    if body.get('kind') in ('call', 'text', 'visit'):
                        c.execute("update schools set stage='Talking' where id=? and stage in ('', 'Emailed', 'Replied')",
                                  (int(body['school_id']),))
                elif parts[0] == 'log' and parts[2] == 'delete':
                    c.execute('delete from logs where id=?', (int(parts[1]),))
                elif parts[0] == 'program' and len(parts) == 1:
                    c.execute('insert into programs(school_id, use, program, deadline_date, deadline_text, source) values(?,?,?,?,?,?)',
                              (int(body['school_id']), 'Preferred' if body.get('preferred') else '', body['program'],
                               body.get('deadline_date', ''), body.get('deadline_date', ''), body.get('source', '')))
                elif parts[0] == 'program' and parts[2:] == ['delete']:
                    c.execute('delete from programs where id=?', (int(parts[1]),))
                elif parts[0] == 'program':
                    c.execute('update programs set status=? where id=?', (body.get('status', ''), int(parts[1])))
                elif parts[0] == 'settings':
                    for k in SETTING_KEYS & body.keys():
                        set_setting(c, k, body[k])
                elif parts[0] == 'sync':
                    threading.Thread(target=GMAIL.sync, daemon=True).start()
                else:
                    return self.send(404)
        except (KeyError, ValueError, IndexError) as e:
            return self.json({'error': str(e)}, 400)
        finally:
            c.close()
        self.json({'ok': True})


def install():
    """Desktop (and Start menu) shortcut that starts the app with no console window and opens it."""
    name, app = 'Recruiting Tracker', os.path.join(HERE, 'app.py')
    if sys.platform == 'win32':
        pyw = os.path.join(os.path.dirname(sys.executable), 'pythonw.exe')
        q = lambda s: s.replace("'", "''")  # PowerShell single-quoted string
        ps = (f"$s = New-Object -ComObject WScript.Shell; foreach ($d in @($s.SpecialFolders('Desktop'), $s.SpecialFolders('Programs'))) {{ "
              f"$l = $s.CreateShortcut((Join-Path $d '{name}.lnk')); $l.TargetPath = '{q(pyw if os.path.exists(pyw) else sys.executable)}'; "
              f"$l.Arguments = '\"{q(app)}\"'; $l.WorkingDirectory = '{q(HERE)}'; $l.IconLocation = '{q(os.path.join(HERE, 'static', 'icon.ico'))}'; "
              f"$l.Description = 'Open the recruiting tracker'; $l.Save(); $d }}")
        where = subprocess.run(['powershell', '-NoProfile', '-Command', ps], check=True, capture_output=True, text=True).stdout.splitlines()
    elif sys.platform == 'darwin':
        where = [os.path.expanduser(f'~/Desktop/{name}.command')]
        with open(where[0], 'w') as f:
            f.write(f'#!/bin/sh\ncd "{HERE}" && nohup "{sys.executable}" app.py >/dev/null 2>&1 &\n')
        os.chmod(where[0], 0o755)
    else:
        where = [os.path.expanduser('~/.local/share/applications/recruiting-tracker.desktop')]
        os.makedirs(os.path.dirname(where[0]), exist_ok=True)
        with open(where[0], 'w') as f:
            f.write(f'[Desktop Entry]\nType=Application\nName={name}\nExec="{sys.executable}" "{app}"\nIcon={HERE}/static/icon.svg\nTerminal=false\n')
    print('Shortcut added:', *where, sep='\n  ')


def main():
    if '--install' in sys.argv:
        return install()
    url = f'http://127.0.0.1:{PORT}/'
    try:  # already running (a second click on the shortcut): just open it
        socket.create_connection(('127.0.0.1', PORT), timeout=.5).close()
        if '--no-browser' not in sys.argv:
            webbrowser.open(url)
        return
    except OSError:
        pass
    if sys.stdout is None:  # pythonw (the shortcut) has no console: keep output in app.log
        sys.stdout = sys.stderr = open(os.path.join(HERE, 'app.log'), 'a', buffering=1, encoding='utf-8')
    c = db()
    c.executescript(SCHEMA)
    try:
        c.execute('alter table schools add column lat real')  # databases made before the map took coordinates
        c.execute('alter table schools add column lon real')
    except sqlite3.OperationalError:
        pass
    if DEMO and not c.execute('select 1 from schools').fetchone():
        import demo
        with c:
            demo.seed(c)
    c.close()
    if not DEMO:
        threading.Thread(target=GMAIL.loop, daemon=True).start()
    print(f'Recruiting tracker running at {url}  (Ctrl+C to stop)')
    if '--no-browser' not in sys.argv:
        webbrowser.open(url)
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()


if __name__ == '__main__':
    main()
