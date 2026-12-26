// 登山日曆和年度回顧要用的資料與圖片。
import { PEAKS } from './peaks.js';
import { decode } from './gpx.js';
import { BOXES } from './geo.js';
import { twDate } from './achievements.js';
const byId = new Map(PEAKS.map(p => [p.id, p]));
const fmt = n => Math.round(n).toLocaleString('en-US');

function daysOf(t) {
  const first = t.stats.start ? twDate(t.stats.start) : t.date; if (!first) return [];
  const last = t.stats.end ? twDate(t.stats.end) : first, out = [];
  for (let d = new Date(first + 'T00:00Z'); out.length < 60; d.setUTCDate(d.getUTCDate() + 1)) { const s = d.toISOString().slice(0, 10); if (s > last && out.length) break; out.push(s); }
  return out;
}
/** 日期 → 那天的登頂和軌跡（多天的軌跡每天都算） */
export function byDay(checkins, tracks) {
  const days = new Map(), at = d => days.get(d) ?? days.set(d, { date: d, checkins: [], tracks: [] }).get(d);
  for (const c of checkins.values()) if (byId.has(c.peakId)) at(c.date).checkins.push(c);
  for (const t of tracks.values()) for (const d of daysOf(t)) at(d).tracks.push(t);
  return new Map([...days].sort((a, b) => a[0] < b[0] ? -1 : 1));
}

export function yearSummary(year, checkins, tracks) {
  const y = String(year), all = [...checkins.values()].filter(c => byId.has(c.peakId)), list = all.filter(c => c.date.startsWith(y));
  const trs = [...tracks.values()].filter(t => (daysOf(t)[0] ?? '').startsWith(y)), ids = [...new Set(list.map(c => c.peakId))];
  const before = new Set(all.filter(c => c.date < y).map(c => c.peakId)), days = [...byDay(checkins, tracks).keys()].filter(d => d.startsWith(y));
  const total = k => trs.reduce((n, t) => n + (t.stats[k] || 0), 0);
  return { year, ids, list, tracks: trs, fresh: ids.filter(i => !before.has(i)).length, days: days.length, dist: total('dist'), up: total('up'),
    top: ids.map(i => byId.get(i)).sort((a, b) => b.ele - a.ele)[0] ?? null, longest: [...trs].sort((a, b) => b.stats.dist - a.stats.dist)[0] ?? null };
}

const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));

/** 把一年畫成一張可以分享的圖：雲海只在今年走過的地方散開 */
export async function drawPoster(canvas, s, photos) {
  const asset = f => new URL(`../assets/${f}`, import.meta.url).href, KAI = '"Kai Summit", "BiauKai", "DFKai-SB", sans-serif', SANS = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  const [relief, clouds, ...pics] = await Promise.all([load(asset('relief_main.webp')), load(asset('clouds_main.webp')), ...photos.slice(0, 4).map(load), document.fonts.load('40px "Kai Summit"', '年登山').catch(() => {})]);
  const shots = pics.filter(p => p?.naturalWidth), W = 1080, MAP = 1090, BAND = 220, PH = shots.length ? 300 : 0;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = MAP + BAND + PH;
  g.fillStyle = '#bcd3e0'; g.fillRect(0, 0, W, c.height);
  // 台灣放右邊，左上角留給年份
  const b = BOXES.main, mh = 1170, mw = mh * 1987 / 2782, mx = W - mw + 70, my = -42, n = merc(b.n), k = mh / (n - merc(b.s));
  const xy = p => [mx + (p[1] - b.w) / (b.e - b.w) * mw, my + (n - merc(p[0])) * k];
  g.save(); g.beginPath(); g.rect(0, 0, W, MAP); g.clip();
  if (relief) g.drawImage(relief, mx, my, mw, mh);
  const lines = s.tracks.flatMap(t => t.segs.map(x => decode(x).map(xy))), dots = s.ids.map(i => byId.get(i)).map(p => [xy([p.lat, p.lng]), p]).filter(([q]) => q[0] > mx && q[0] < W && q[1] > 0 && q[1] < MAP);
  const path = (h, l) => { h.beginPath(); for (const pts of l) pts.forEach((q, i) => i ? h.lineTo(q[0], q[1]) : h.moveTo(q[0], q[1])); h.stroke(); };
  if (clouds) {
    const o = document.createElement('canvas'), h = o.getContext('2d'); o.width = W; o.height = MAP;
    h.drawImage(clouds, mx, my, mw, mh); h.globalCompositeOperation = 'destination-out'; h.lineCap = h.lineJoin = 'round';
    for (const [w, a] of [[64, .25], [48, .4], [34, 1]]) { h.lineWidth = w; h.strokeStyle = `rgba(0,0,0,${a})`; path(h, lines); }
    for (const [q] of dots) { const r = h.createRadialGradient(...q, 14, ...q, 46); r.addColorStop(0, '#000'); r.addColorStop(1, 'transparent'); h.fillStyle = r; h.beginPath(); h.arc(...q, 46, 0, 7); h.fill(); }
    g.drawImage(o, 0, 0);
  }
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#12372f'; g.lineWidth = 7; path(g, lines); g.strokeStyle = '#ffc21a'; g.lineWidth = 4; path(g, lines);
  for (const [[x, y]] of dots) { g.beginPath(); g.moveTo(x, y - 15); g.lineTo(x + 13, y + 9); g.lineTo(x - 13, y + 9); g.closePath(); g.fillStyle = '#c92c6d'; g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke(); g.fill(); }
  g.restore();
  const text = (t, x, y, font, color, align = 'left') => { g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };
  text(String(s.year), 56, 190, `176px ${KAI}`, '#12372f');
  text('登頂', 62, 300, `52px ${KAI}`, '#12372f');
  g.font = `190px ${KAI}`; const wide = g.measureText(String(s.ids.length)).width;
  text(String(s.ids.length), 56, 470, g.font, '#c92c6d'); text('座', 68 + wide, 470, `60px ${KAI}`, '#12372f');
  if (s.top) { text('最高到過', 62, 572, `30px ${SANS}`, '#14241f'); text(s.top.name, 62, 632, `50px ${KAI}`, '#12372f'); text(`${fmt(s.top.ele)} 公尺`, 62, 680, `30px ${SANS}`, '#14241f'); }
  g.fillStyle = '#12372f'; g.fillRect(0, MAP, W, BAND);
  [[s.days, '天在山上'], [fmt(s.dist / 1000), '公里'], [fmt(s.up), '公尺爬升']].forEach(([v, l], i) => { const x = 56 + i * 330; text(String(v), x, MAP + 112, `82px ${KAI}`, '#fff'); text(l, x + 4, MAP + 164, `30px ${SANS}`, '#d3e4da'); });
  shots.forEach((p, i) => {
    const w = W / shots.length, z = Math.max(w / p.naturalWidth, PH / p.naturalHeight), sw = w / z, sh = PH / z;
    g.drawImage(p, (p.naturalWidth - sw) / 2, (p.naturalHeight - sh) / 2, sw, sh, Math.round(i * w), MAP + BAND, Math.ceil(w), PH);
  });
  canvas.width = c.width; canvas.height = c.height; canvas.getContext('2d').drawImage(c, 0, 0);
}
