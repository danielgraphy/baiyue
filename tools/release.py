"""推上 GitHub 或放進 NAS 之前跑一次：把每個檔案的指紋寫進 sw.js。

看過網站的裝置靠這份清單知道有新版。忘了跑，它們就會一直停在舊版。
    python3 tools/release.py            寫進 sw.js
    python3 tools/release.py --check    只檢查有沒有漏掉
"""
import glob, hashlib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = ['guard.html', 'icon.svg', 'css/*.css', 'js/*.js', 'vendor/*.js', 'vendor/*.css', 'assets/*.woff2', 'assets/*.webp']


def mark(name):
    with open(os.path.join(ROOT, name), 'rb') as f: return hashlib.sha256(f.read()).hexdigest()[:12]


names = sorted(os.path.relpath(p, ROOT).replace(os.sep, '/') for g in FILES for p in glob.glob(os.path.join(ROOT, g)))
marks = {'./': mark('index.html'), **{n: mark(n) for n in names}}
path = os.path.join(ROOT, 'sw.js')
with open(path, encoding='utf8', newline='') as f: old = f.read()
new, n = re.subn(r'const FILES = \{.*?\};', lambda _: 'const FILES = ' + json.dumps(marks, indent=2) + ';', old, count=1, flags=re.S)
if n != 1: sys.exit('sw.js 裡找不到 FILES 清單')
if '--check' in sys.argv:
    sys.exit('有檔案改過但還沒寫進 sw.js，請跑 python3 tools/release.py' if new != old else print(f'清單是最新的（{len(marks)} 個檔案）'))
with open(path, 'w', encoding='utf8', newline='') as f: f.write(new)
print(f'{len(marks)} 個檔案的指紋已寫進 sw.js' + ('（沒有變化）' if new == old else ''))
