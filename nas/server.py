"""撥雲見山的 NAS 小伺服器：提供網頁，並把紀錄存進一個 SQLite 檔。只用 Python 內建功能。"""
import json, os, re, sqlite3, threading, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

SITE = os.environ.get('SITE_DIR', '/site')
DATA = os.environ.get('DATA_DIR', '/data')
GUARD_URL = os.environ.get('GUARD_URL', '')  # 給家人的留守頁網址（要是外面打得開的）
MAX_BODY = 20_000_000
ROUTE = re.compile(r'^/api/(checkins|tracks|photos|lists)/([a-z0-9]{1,40})$')
# 只公開網站需要的檔案，不會把 .git、nas/ 之類的送出去
PUBLIC = re.compile(r'^/(|index\.html|guard\.html|icon\.svg|manifest\.webmanifest|sw\.js|(css|js|vendor|assets)/[\w./-]+)$')

os.makedirs(DATA, exist_ok=True)
lock = threading.Lock()
db = sqlite3.connect(os.path.join(DATA, 'baiyue.db'), check_same_thread=False)
# 刪除只做記號（deleted=1），誤刪時還救得回來
db.execute('CREATE TABLE IF NOT EXISTS records (kind TEXT, id TEXT, body TEXT, updated REAL, deleted INTEGER DEFAULT 0, PRIMARY KEY (kind, id))')
db.commit()


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'}

    def reply(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store' if self.path.startswith('/api/') else 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def do_GET(self):
        path = self.path.split('?')[0]
        if path == '/api/ping':
            return self.reply(200, {'app': 'baiyue', 'guardUrl': GUARD_URL})
        if path == '/api/records':
            with lock:
                rows = db.execute("SELECT kind, body FROM records WHERE deleted = 0 AND kind != 'photos'").fetchall()
                photos = db.execute("SELECT id FROM records WHERE deleted = 0 AND kind = 'photos'").fetchall()
            # 照片很大，這裡只給編號，需要時再一張一張拿
            out = {'checkins': [], 'tracks': [], 'lists': [], 'photoIds': [r[0] for r in photos]}
            for kind, body in rows:
                out[kind].append(json.loads(body))
            return self.reply(200, out)
        m = ROUTE.match(path)
        if m and m[1] == 'photos':
            with lock:
                row = db.execute("SELECT body FROM records WHERE deleted = 0 AND kind = 'photos' AND id = ?", (m[2],)).fetchone()
            return self.reply(200, json.loads(row[0])) if row else self.reply(404, {'error': 'not found'})
        if not PUBLIC.match(path) or '..' in path or path.endswith('/') and path != '/':
            return self.send_error(404)
        super().do_GET()

    def do_HEAD(self):
        if not PUBLIC.match(self.path.split('?')[0]) or '..' in self.path:
            return self.send_error(404)
        super().do_HEAD()

    def do_PUT(self):
        m = ROUTE.match(self.path)
        size = int(self.headers.get('Content-Length') or 0)
        if not m or not 0 < size <= MAX_BODY:
            self.close_connection = True
            return self.reply(400, {'error': 'bad request'})
        try:
            data = json.loads(self.rfile.read(size))
            assert isinstance(data, dict) and data.get('id') == m[2]
        except (ValueError, AssertionError):
            return self.reply(400, {'error': 'bad record'})
        with lock, db:
            db.execute('INSERT INTO records VALUES (?, ?, ?, ?, 0) ON CONFLICT (kind, id) DO UPDATE SET body = excluded.body, updated = excluded.updated, deleted = 0',
                       (m[1], m[2], json.dumps(data, ensure_ascii=False), time.time()))
        self.reply(200, {'ok': True})

    def do_DELETE(self):
        m = ROUTE.match(self.path)
        if not m:
            return self.reply(400, {'error': 'bad request'})
        with lock, db:
            db.execute('UPDATE records SET deleted = 1, updated = ? WHERE kind = ? AND id = ?', (time.time(), m[1], m[2]))
        self.reply(200, {'ok': True})

    def log_message(self, fmt, *args):
        if str(args[1] if len(args) > 1 else '').startswith(('4', '5')):
            super().log_message(fmt, *args)


if __name__ == '__main__':
    print('撥雲見山已啟動', flush=True)
    ThreadingHTTPServer(('', int(os.environ.get('PORT', 8080))), partial(Handler, directory=SITE)).serve_forever()
