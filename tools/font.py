"""重做標題字型 assets/serif.woff2：從思源宋體（最粗的 900）挑出網站用到的字。

加了新的標題文字後要跑一次，不然新字會變成別的字型：
    pip install fonttools brotli
    npm install --prefix /tmp/font @fontsource/noto-serif-tc@5
    python3 tools/font.py /tmp/font/node_modules
"""
import glob, os, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from fontTools import merge, subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = os.path.join(sys.argv[1], '@fontsource/noto-serif-tc/files/noto-serif-tc-')
SKIP = ('ridges.js', 'icons.js')  # 這兩個檔案只有圖形資料

text = ''.join(open(f, encoding='utf8').read() for f in glob.glob(ROOT + '/js/*.js') + glob.glob(ROOT + '/*.html') if not f.endswith(SKIP))
left = {c for c in text if ord(c) > 0x7e}
latin = [chr(i) for i in range(0x20, 0x7f)]


def cut(src, chars, out):
    font, opt = TTFont(src), subset.Options()
    opt.layout_features, opt.hinting, opt.notdef_outline = [], False, True
    opt.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG', 'BASE', 'STAT', 'meta']
    s = subset.Subsetter(opt); s.populate(text=''.join(chars)); s.subset(font); font.flavor = None; font.save(out)


with tempfile.TemporaryDirectory() as tmp:
    jobs = [(FILES + 'latin-900-normal.woff2', latin)]
    # 前兩個檔案放常用字，剩下的分散在一百多個小檔案裡
    for src in [FILES + 'chinese-traditional-900-normal.woff2', FILES + 'extra-900-normal.woff2'] + sorted(glob.glob(FILES + 'chinese-traditional-900-normal-*.woff2')):
        have = set(map(chr, TTFont(src, lazy=True).getBestCmap())) & left
        if have: jobs.append((src, have)); left -= have
        if not left: break
    parts = [f'{tmp}/{i}.ttf' for i in range(len(jobs))]
    with ThreadPoolExecutor(4) as pool: list(pool.map(lambda j: cut(j[0][0], j[0][1], j[1]), zip(jobs, parts)))
    font = merge.Merger().merge(parts); font.flavor = 'woff2'; font.save(ROOT + '/assets/serif.woff2')
print(f"{os.path.getsize(ROOT + '/assets/serif.woff2') // 1024} KB，沒有收的字：{''.join(sorted(left)) or '無'}")
