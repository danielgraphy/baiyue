// 計畫書：把一份登山計畫畫成幾頁 A4，再包成 PDF。全部在瀏覽器裡做，不會傳到別的地方。
import { course, schedule, clock, hm, NEEDS, paceOf, legLine, howTimed } from './plan.js';
import { dist, loadDem, heightAt } from './geo.js';
import { PEAKS } from './peaks.js';
import { GROUPS } from './gear.js';
import { sceneFile } from './scene.js';
import { when } from './guardlink.js';
import { byId, fmt, km, md, slash, today, SERIF, SANS } from './ui.js';

const W = 1240, H = 1754, M = 84, IN = W - 2 * M, Z = 1.5; // 一頁直的 A4，輸出時放大 1.5 倍，印出來才清楚
const INK = '#1d2a22', SOFT = '#4c584c', LINE = '#cfd5c8', PANEL = '#eef1e8', PINE = '#263d2e', ALERT = '#a5301c';
const serif = n => `900 ${n}px ${SERIF}`, sans = (n, w = 400) => `${w} ${n}px ${SANS}`;

/* ---------- 排版 ---------- */
const ruler = document.createElement('canvas').getContext('2d'); // 只拿來量字寬
const wide = (t, f) => { ruler.font = f; return ruler.measureText(t).width; };
/** 太長就換行：中文每個字都能斷，英文和數字整串不拆，行首不放標點，行尾不留左括號 */
function wrap(text, width, f) {
  const out = []; ruler.font = f;
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.match(/[\x21-\x7e]{1,24}|\s|[^\x00-\x7f]/gu) ?? [])
      if (line && ruler.measureText(line + w).width > width && !/[，。、；：？！）」』…]/.test(w)) { const open = /[（「『]$/.test(line) ? 1 : 0; out.push(open ? line.slice(0, -1) : line); line = (open ? line.slice(-1) : '') + w.trimStart(); } else line += w;
    out.push(line);
  }
  return out;
}
/** 先把每一頁要畫什麼記下來，最後才一起畫，頁尾才知道總共幾頁 */
class Book {
  constructor() { this.pages = []; this.next(); }
  next() { this.ops = []; this.pages.push(this.ops); this.y = 92; }
  room(h) { if (this.y + h > H - 116) this.next(); }
  draw(f) { this.ops.push(f); }
  text(t, x, y, f, color = INK, align = 'left') { this.draw(g => { g.font = f; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); }); }
  rect(x, y, w, h, color, r = 0) { this.draw(g => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }); }
  rule(y) { this.rect(M, y, IN, 1.5, LINE); }
  title(t, h = 170) { this.room(h); if (this.y > 92) this.y += 40; this.text(t, M, this.y + 32, serif(35)); this.y += 58; }
  para(t, { x = M, size = 22, weight, color = INK, lead = 1.62 } = {}) { const f = sans(size, weight), h = size * lead; for (const l of wrap(t, W - M - x, f)) { this.room(h); this.text(l, x, this.y + size, f, color); this.y += h; } }
  /** 一列「名稱　內容」。沒填就留白，印出來可以用手寫 */
  field(label, value, blank = 1) {
    const f = sans(23), rows = value ? wrap(value, IN - 190, f) : Array(blank).fill('');
    this.room(Math.min(rows.length, 6) * 36 + 24); this.rule(this.y); this.text(label, M, this.y + 38, sans(21), SOFT); let y = this.y + 38;
    for (const t of rows) { if (y > H - 126) { this.next(); y = this.y + 24; } this.text(t, M + 190, y, f); y += 36; }
    this.y = y - 14;
  }
}
const image = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

/** 同一個地方來回都用同一個號碼，地圖和時間表才對得起來 → [每一站的號碼, 每個號碼第一次出現的那一站] */
function numbers(p, c) {
  const seen = [], near = (a, b) => c.map ? dist(...c.at(a.d), ...c.at(b.d)) < 400 : Math.abs(2 * c.one - a.d - b.d) < 400;
  const no = p.stops.map(s => { const name = s.name.replace(/^回到/, ''); let i = seen.findIndex(t => t.name === name && near(t, s)); if (i < 0) i = seen.push({ ...s, name }) - 1; seen[i].night ||= s.night; return i + 1; });
  return [no, seen];
}
function badge(g, x, y, n, dark, r = 15) {
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = dark ? PINE : '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = PINE; g.stroke();
  g.font = `700 ${n > 9 ? r * 1.06 : r * 1.25}px ${SANS}`; g.textAlign = 'center'; g.fillStyle = dark ? '#fff' : PINE; g.fillText(n, x, y + r * .44);
}
const step = (range, most, list) => list.find(v => range / v <= most) ?? list.at(-1);

/* ---------- 路線圖 ---------- */
function frame(c, w, h) { // 路線放在中間，四周留一點，算出地圖的四個邊
  const P = c.pts.filter(q => q[0] <= c.one + 1), la = P.map(q => q[2]), ln = P.map(q => q[3]), s = Math.min(...la), n = Math.max(...la), w0 = Math.min(...ln), e = Math.max(...ln);
  const mid = [(s + n) / 2, (w0 + e) / 2], kx = 111320 * Math.cos(mid[0] * Math.PI / 180), ky = 110900, m = Math.max((e - w0) * kx / (w * .8), (n - s) * ky / (h * .8), 1200 / w); // 一個像素幾公尺
  return { m, s: mid[0] - h / 2 * m / ky, n: mid[0] + h / 2 * m / ky, w: mid[1] - w / 2 * m / kx, e: mid[1] + w / 2 * m / kx, pts: P };
}
function drawMap(g, X, Y, w, h, f, places, gap) {
  const xy = (lat, lng) => [X + (lng - f.w) / (f.e - f.w) * w, Y + (f.n - lat) / (f.n - f.s) * h];
  g.save(); g.beginPath(); g.roundRect(X, Y, w, h, 24); g.clip(); g.fillStyle = PANEL; g.fillRect(X, Y, w, h);
  if (gap) { // 地形：淡淡的陰影，加上等高線
    const { nx, ny, hh } = gap, at = (i, j) => hh[j * (nx + 1) + i], cell = w / nx * f.m, cv = document.createElement('canvas'), o = cv.getContext('2d'), im = o.createImageData(cv.width = nx + 1, cv.height = ny + 1);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const e = at(i, j), dx = (at(Math.min(nx, i + 1), j) - at(Math.max(0, i - 1), j)) / (2 * cell), dy = (at(i, Math.min(ny, j + 1)) - at(i, Math.max(0, j - 1))) / (2 * cell);
      const v = .82 + (.7071 + dx * .5 + dy * .5) / Math.hypot(1, dx, dy) * .25, t = Math.min(1, e / 3600), k = (j * (nx + 1) + i) * 4; // 光從左上角來，影子淡淡的就好
      im.data.set(e <= 0 ? [203, 216, 210, 255] : [(219 + 30 * t) * v, (229 + 17 * t) * v, (208 + 30 * t) * v, 255], k);
    }
    o.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(cv, X - w / nx / 2, Y - h / ny / 2, w + w / nx, h + h / ny);
    const thin = new Path2D(), bold = new Path2D(), cut = (a, b, v) => (v - a) / (b - a);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
      for (let v = Math.max(gap.each, Math.ceil(lo / gap.each + 1e-9) * gap.each); v <= hi; v += gap.each) {
        const q = []; if (a < v !== b < v) q.push([i + cut(a, b, v), j]); if (b < v !== c < v) q.push([i + 1, j + cut(b, c, v)]); if (c < v !== d < v) q.push([i + 1 - cut(c, d, v), j + 1]); if (d < v !== a < v) q.push([i, j + 1 - cut(d, a, v)]);
        const to = v % (gap.each * 5) ? thin : bold;
        for (let n = 0; n + 1 < q.length; n += 2) { to.moveTo(X + q[n][0] / nx * w, Y + q[n][1] / ny * h); to.lineTo(X + q[n + 1][0] / nx * w, Y + q[n + 1][1] / ny * h); }
      }
    }
    g.lineCap = 'round'; g.strokeStyle = '#415f4e80'; g.lineWidth = 1.1; g.stroke(thin); g.strokeStyle = '#415f4ec0'; g.lineWidth = 2; g.stroke(bold);
  }
  const line = new Path2D(); f.pts.forEach((q, i) => { const [x, y] = xy(q[2], q[3]); i ? line.lineTo(x, y) : line.moveTo(x, y); });
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 11; g.stroke(line); g.strokeStyle = PINE; g.lineWidth = 5; g.stroke(line);
  // 名字找不會蓋到別人的位置放，真的放不下就只留號碼（時間表查得到）
  const used = [[X, Y + h - 62, 330, 62], [X + w - 70, Y, 70, 90]], hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  const free = r => r[0] > X + 8 && r[1] > Y + 8 && r[0] + r[2] < X + w - 8 && r[1] + r[3] < Y + h - 8 && !used.some(u => hit(r, u));
  const spots = places.map(s => ({ s, at: xy(...s.at) })); for (const { at: [x, y] } of spots) used.push([x - 17, y - 17, 34, 34]);
  const name = (t, x, y, f, color, off) => { g.font = f; const u = g.measureText(t).width, r = [[x + off, y - 15, u, 30], [x - off - u, y - 15, u, 30], [x - u / 2, y - off - 28, u, 30], [x - u / 2, y + off, u, 30]].find(free); if (!r) return false; used.push(r); g.textAlign = 'left'; g.lineWidth = 6; g.strokeStyle = '#fffffff2'; g.strokeText(t, r[0], r[1] + 23); g.fillStyle = color; g.fillText(t, r[0], r[1] + 23); return true; };
  for (const { s, at: [x, y] } of [...spots].reverse()) badge(g, x, y, s.no, s.night);
  for (const { s, at: [x, y] } of spots) name(s.name, x, y, sans(22, 700), INK, 22);
  for (const k of PEAKS) if (k.lat < f.n && k.lat > f.s && k.lng > f.w && k.lng < f.e && !places.some(s => dist(...s.at, k.lat, k.lng) < 250)) { const [x, y] = xy(k.lat, k.lng); if (name(k.name, x, y, sans(19), SOFT, 14)) { g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 9, y + 7); g.lineTo(x - 9, y + 7); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = SOFT; g.fill(); } }
  // 比例尺和北方
  const len = [100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter(v => v / f.m < 240).at(-1) ?? 100, L = len / f.m, bx = X + 30, by = Y + h - 26;
  g.fillStyle = '#ffffffd9'; g.beginPath(); g.roundRect(bx - 16, by - 34, L + 32 + 96, 50, 14); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.lineCap = 'butt'; g.beginPath(); g.moveTo(bx, by - 16); g.lineTo(bx, by - 6); g.lineTo(bx + L, by - 6); g.lineTo(bx + L, by - 16); g.stroke();
  g.font = sans(20, 600); g.fillStyle = INK; g.textAlign = 'left'; g.fillText(len < 1000 ? `${len} 公尺` : `${len / 1000} 公里`, bx + L + 14, by - 2);
  const nx = X + w - 42; g.fillStyle = '#ffffffd9'; g.beginPath(); g.roundRect(nx - 24, Y + 16, 48, 66, 14); g.fill(); g.fillStyle = INK; g.beginPath(); g.moveTo(nx, Y + 24); g.lineTo(nx + 10, Y + 46); g.lineTo(nx - 10, Y + 46); g.fill(); g.textAlign = 'center'; g.fillText('北', nx, Y + 70);
  g.restore();
}

/* ---------- 高度圖 ---------- */
function drawProfile(g, X, Y, w, h, c, s, no) {
  const r0 = Math.max(200, c.max - c.min), t = step(r0, 5, [50, 100, 200, 500, 1000]), lo = Math.floor(c.min / t) * t, hi = Math.max(Math.ceil((c.max + r0 * .14) / t) * t, lo + 2 * t), x0 = X + 96, ww = w - 114, x = d => x0 + d / c.len * ww, y = e => Y + h - (e - lo) / (hi - lo) * h;
  const cut = [0, ...s.days.map(d => d.stops.at(-1).d)];
  g.textAlign = 'right'; g.font = sans(18); for (let v = lo; v <= hi; v += t) { g.fillStyle = LINE; g.fillRect(x0, y(v) - .75, ww, 1.5); g.fillStyle = SOFT; g.fillText(fmt(v), x0 - 26, y(v) + 6); }
  s.days.forEach((d, k) => { const a = cut[k], b = cut[k + 1], P = [[a, c.ele(a)], ...c.pts.filter(q => q[0] > a && q[0] < b), [b, c.ele(b)]]; g.beginPath(); g.moveTo(x(a), y(lo)); for (const q of P) g.lineTo(x(q[0]), y(q[1])); g.lineTo(x(b), y(lo)); g.fillStyle = k % 2 ? '#c3cfb8' : '#dbe2d2'; g.fill();
    if (s.days.length > 1 && x(b) - x(a) > 90) { g.fillStyle = INK; g.font = sans(19); g.textAlign = 'center'; g.fillText(`第 ${k + 1} 天`, (x(a) + x(b)) / 2, Y + h - 14); } });
  g.beginPath(); c.pts.forEach((q, i) => i ? g.lineTo(x(q[0]), y(q[1])) : g.moveTo(x(q[0]), y(q[1]))); g.strokeStyle = '#415f4e'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
  const kmStep = step(c.len / 1000, 9, [.5, 1, 2, 5, 10, 20]); g.font = sans(18); g.fillStyle = SOFT; g.textAlign = 'center'; for (let v = 0; x(v * 1000) < x0 + ww - 100; v += kmStep) g.fillText(v, x(v * 1000), Y + h + 28); g.textAlign = 'right'; g.fillText(`${km(c.len)} 公里`, x0 + ww, Y + h + 28);
  let last = [-1e9, 0]; s.days.flatMap((d, k) => k ? d.stops.slice(1) : d.stops).forEach(q => { const u = x(q.d); let v = Math.min(y(q.ele) - 30, u - last[0] < 32 ? last[1] - 32 : 1e9); if (v < Y - 6) v = y(q.ele) - 30; last = [u, v]; g.strokeStyle = PINE; g.lineWidth = 1.5; g.beginPath(); g.moveTo(u, y(q.ele)); g.lineTo(u, v); g.stroke(); badge(g, u, v, no[q.i], q.night, 14); });
}

/* ---------- 每一天的時間表 ---------- */
function dayTable(b, d, k, s, no, p) {
  const n = d.stops.length, more = k < s.days.length - 1, notes = [...(d.turn ? [[`最晚 ${clock(d.turn.at)} 要離開${d.turn.name}，才能在天黑前 1 小時走到。`, { weight: 700 }]] : []), ...d.warn.map(([t, m]) => [m, { color: t === 'late' ? ALERT : INK }])];
  b.room(Math.min(110 + n * 66 + notes.length * 36, 1000)); // 表格和下面的提醒盡量放在同一頁
  b.text(s.days.length > 1 ? `第 ${k + 1} 天` : md(d.date), M, b.y + 30, serif(29)); b.text(`${s.days.length > 1 ? `${md(d.date)}，` : ''}${clock(d.sun.rise)} 日出，${clock(d.sun.set)} 日落`, W - M, b.y + 28, sans(21), SOFT, 'right'); b.y += 50;
  const cols = [M, M + 104, M + 484, M + 586, W - M]; ['時間', '地點', '海拔', '停留'].forEach((t, i) => b.text(t, cols[i] + (i === 1 ? 44 : 0), b.y + 24, sans(18), SOFT)); b.text('走到下一站', cols[4], b.y + 24, sans(18), SOFT, 'right'); b.y += 36;
  d.stops.forEach((t, i) => {
    const f = sans(23, 700), rows = wrap(t.name, 320, f), leg = d.stops[i + 1]?.leg, h = Math.max(rows.length * 30 + 22, leg ? 70 : 0); b.room(h); b.rule(b.y); const y = b.y + 36, num = no[t.i], dark = !!t.night;
    b.text(clock(t.arrive), cols[0], y, serif(25)); b.draw(g => badge(g, cols[1] + 15, y - 9, num, dark, 14)); rows.forEach((r, j) => b.text(r, cols[1] + 44, y + j * 30, f));
    b.text(fmt(t.ele), cols[2], y, sans(21)); b.text(i === n - 1 && more ? '過夜' : t.rest ? hm(t.rest) : '', cols[3], y, sans(21));
    if (leg) { // 兩行：路怎麼走、要走多久。太長就縮小一點
      const up = Math.round(leg.up / 10) * 10, down = Math.round(leg.down / 10) * 10, put = (t, y, size, color) => b.text(t, cols[4], y, sans(Math.min(size, Math.floor(size * 380 / wide(t, sans(size))))), color, 'right');
      put(`${km(leg.len)} 公里，${[up >= 20 && `升 ${fmt(up)}`, down >= 20 && `降 ${fmt(down)}`].filter(Boolean).join('、') || '平路'}`, y - 4, 20, INK);
      put(legLine(leg, p, true), y + 22, 19, SOFT);
    }
    b.y += h;
  });
  b.rule(b.y); b.y += 12;
  for (const [t, o] of notes) b.para(t, o);
  b.y += 34;
}

/** 做成計畫書 → { pages: 每頁一張 JPEG, pdf }。gear 是裝備清單，climbs 是登山經驗的文字 */
export async function makeBook(p, { gear, climbs }) {
  const s = schedule(p), c = course(p), k = byId.get(p.peak), over = s.last > p.date, b = new Book(), box = c?.map ? frame(c, IN, 880) : null; let land = null, sky = null;
  await Promise.all([document.fonts.load(serif(40), '山1').catch(() => {}),
    k && (async () => { const u = URL.createObjectURL(sceneFile(k.id, { w: W, h: 440, top: 74, H: 180, box: '0 0 400 142' }, !!climbs.done)); sky = await image(u); URL.revokeObjectURL(u); })(),
    box && loadDem(box.s, box.w, box.n, box.e).then(() => {
      const nx = Math.min(260, Math.max(90, Math.round(IN * box.m / 32))), ny = Math.round(nx * 880 / IN), hh = new Float32Array((nx + 1) * (ny + 1)); let lo = 9e9, hi = 0;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const e = hh[j * (nx + 1) + i] = heightAt(box.n - (box.n - box.s) * j / ny, box.w + (box.e - box.w) * i / nx); lo = Math.min(lo, e); hi = Math.max(hi, e); }
      land = { nx, ny, hh, each: step(hi - lo, 22, [10, 20, 50, 100, 200]) };
    }).catch(() => {})]); // 沒網路就不畫地形，只畫路線

  /* 第 1 頁：什麼時候、誰、多久沒消息要求救 */
  const days = `${md(p.date)}${over ? `到 ${md(s.last)}，${s.days.length || 1 + (Date.parse(s.last) - Date.parse(p.date)) / 864e5} 天` : '，一天走完'}`, dark = !sky, tone = dark ? '#fbf8f2' : INK;
  b.draw(g => { if (sky) g.drawImage(sky, 0, 0, W, 440); else { g.fillStyle = PINE; g.fillRect(0, 0, W, 300); } g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, sky ? 392 : 252, W, 120, 52); g.fill(); });
  const big = wide(p.title, sans(50, 700)) > IN ? 38 : 50; wrap(p.title, IN, sans(big, 700)).slice(0, 2).forEach((t, i) => b.text(t, M, 124 + i * (big + 8), sans(big, 700), tone)); b.text(`登山計畫書，${days}`, M, wide(p.title, sans(big, 700)) > IN ? 216 : 172, sans(25), tone);
  b.y = sky ? 436 : 300;
  if (c) { [['距離', km(c.len), '公里'], ['爬升', fmt(c.up), '公尺'], ['下降', fmt(c.down), '公尺'], ['最高', fmt(s.max), '公尺']].forEach(([t, v, u], i) => { const x = M + i * IN / 4; b.text(t, x, b.y + 22, sans(20), SOFT); b.text(v, x, b.y + 72, serif(46)); const w = wide(v, serif(46)); b.text(u, x + w + 10, b.y + 70, sans(20), SOFT); }); b.y += 108; }
  const y0 = b.y; b.rect(M, y0, IN, 196, PINE, 28);
  b.text('最晚回報時間', M + 36, y0 + 52, sans(22), '#dbe3d8'); b.text(when(s.alarm), M + 36, y0 + 118, serif(47), '#fff'); b.text(`${when(s.back)} 預計下山`, M + 36, y0 + 162, sans(22), '#dbe3d8');
  wrap('過了最晚回報時間還聯絡不上，請打 119，說明有人登山逾時未歸，再把這份計畫書交給對方。', 420, sans(23)).forEach((t, i) => b.text(t, W - M - 456, y0 + 58 + i * 37, sans(23), '#fff'));
  b.y += 220;
  b.field('出發', `${when(s.go)}${c ? `，從${p.stops[0].name}` : ''}`); b.field('隊員', p.team, 3); b.field('登山者電話', p.phone); b.field('留守人', p.keeper); b.field('交通', p.car);
  const done = p.done ?? {}, state = { park: done.result ? '已通過' : done.apply ? '申請了，等結果' : '還沒申請', police: done.police ? '辦好了' : '還沒辦' }; state.hut = state.park;
  const need = Object.keys(NEEDS).filter(n => p.need?.[n]); if (need.length) b.field('申請', need.map(n => `${NEEDS[n]}：${state[n]}`).join('\n'));
  if (!c) b.field('行程', p.text, 5);
  b.field('緊急求救', '119。手機沒訊號時改打 112，會借用其他電信公司的訊號，聽到語音後按 9 轉 119。\n說出座標、海拔、人數和傷勢，留在原地保持手機有電。'); b.rule(b.y);

  /* 路線圖和高度 */
  if (c) {
    const [no, seen] = numbers(p, c);
    if (c.map) { // 沒有 GPX 就不知道路怎麼走，不畫圖
      const places = seen.map((q, i) => ({ ...q, no: i + 1, at: c.at(q.d) })); b.next(); b.title('路線圖'); const y = b.y; b.draw(g => drawMap(g, M, y, IN, 880, box, places, land)); b.y += 896;
      b.para(`號碼和時間表一樣，深色的是過夜的地方。${land ? `等高線每 ${land.each} 公尺一條，粗線每 ${land.each * 5} 公尺。` : '這次沒有下載到地形。'}這張圖用來對照行程，走路時請看離線地圖。地形：Terrain Tiles。`, { size: 18, color: SOFT });
      b.title('高度變化', 480); const top = b.y + 26; b.draw(g => drawProfile(g, M, top, IN, 296, c, s, no));
    }
    b.next(); b.title('時間表');
    b.para(`${howTimed(p, s)}${paceOf(p) === 1 ? '' : `走路時間都乘上 ${paceOf(p)}。`}`, { size: 19, color: SOFT }); b.y += 22;
    s.days.forEach((d, i) => dayTable(b, d, i, s, no, p));
  }

  /* 撤退、裝備、經驗 */
  b.title('撤退和備案', 260); if (p.exit) b.para(p.exit); else for (let i = 0; i < 3; i++) { b.y += 52; b.rule(b.y); }
  if (p.note) { b.title('其他'); b.para(p.note); }
  const items = gear.filter(i => i.g === 0 || over);
  b.title('裝備清單', Math.min(1200, 150 + GROUPS.reduce((n, _, g) => { const l = items.filter(i => i.g === g).length; return n + (l && Math.ceil(l / 3) * 42 + 56); }, 0)));
  GROUPS.slice(0, over ? 2 : 1).forEach((name, n) => {
    const list = items.filter(i => i.g === n), rows = Math.ceil(list.length / 3), w = IN / 3; if (!list.length) return;
    if (over) { b.room(100); b.text(name, M, b.y + 24, sans(22, 700)); b.y += 40; }
    for (let r = 0; r < rows; r++) { b.room(42); for (let q = 0; q < 3; q++) { const i = list[q * rows + r], x = M + q * w, y = b.y; if (!i) continue; const f = sans(22); let t = i.name; while (wide(t, f) > w - 62) t = t.slice(0, -1); if (t !== i.name) t = t.slice(0, -1) + '…';
      b.draw(g => { g.beginPath(); g.roundRect(x + 1, y + 6, 24, 24, 7); g.strokeStyle = SOFT; g.lineWidth = 2; if (i.on) { g.fillStyle = PINE; g.fill(); g.strokeStyle = PINE; } g.stroke(); if (i.on) { g.beginPath(); g.moveTo(x + 7, y + 18); g.lineTo(x + 11.5, y + 23); g.lineTo(x + 20, y + 13); g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; g.stroke(); } }); b.text(t, x + 40, y + 26, f); } b.y += 42; }
    b.y += 16;
  });
  if (climbs.text) { b.title('登山經驗'); b.para(climbs.text); }

  /* 一頁一頁畫出來 */
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), pages = [], n = b.pages.length;
  for (const [i, ops] of b.pages.entries()) {
    cv.width = W * Z; cv.height = H * Z; g.setTransform(Z, 0, 0, Z, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    for (const f of ops) { g.save(); f(g); g.restore(); }
    g.font = sans(18); g.fillStyle = SOFT; g.textAlign = 'left'; g.fillText(`撥雲見山，${slash(today())} 製作`, M, H - 56); g.textAlign = 'right'; g.fillText(`第 ${i + 1} 頁，共 ${n} 頁`, W - M, H - 56);
    pages.push(await new Promise((ok, no) => cv.toBlob(x => x ? ok(x) : no(new Error('計畫書做不出來，請再試一次')), 'image/jpeg', .9)));
  }
  cv.width = cv.height = 0; // 手機的圖片記憶體有限，用完馬上還
  return { pages, pdf: await toPdf(pages, `${p.title} 登山計畫書`) };
}

/** 把每一頁的 JPEG 包成 PDF（A4，每頁一張滿版的圖） */
export async function toPdf(pages, title) {
  const enc = new TextEncoder(), parts = [], at = []; let n = 0;
  const put = x => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); n += u.length; };
  const obj = (i, head, data) => { at[i] = n; put(`${i} 0 obj\n${head}\n`); if (data) { put('stream\n'); put(data); put('\nendstream\n'); } put('endobj\n'); };
  const draw = enc.encode('q 595.28 0 0 841.89 0 0 cm /P Do Q'), hex = [...'\uFEFF' + title].flatMap(ch => ch.length > 1 ? [ch.charCodeAt(0), ch.charCodeAt(1)] : [ch.charCodeAt(0)]).map(v => v.toString(16).padStart(4, '0')).join('');
  put('%PDF-1.4\n%山\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R /Lang (zh-TW) >>'); obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`);
  obj(3, `<< /Title <${hex}> >>`); obj(4, `<< /Length ${draw.length} >>`, draw);
  for (const [i, p] of pages.entries()) {
    const jpg = new Uint8Array(await p.arrayBuffer());
    obj(5 + i * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /P ${6 + i * 2} 0 R >> >> /Contents 4 0 R >>`);
    obj(6 + i * 2, `<< /Type /XObject /Subtype /Image /Width ${W * Z} /Height ${H * Z} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
  }
  const start = n; put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${at.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
