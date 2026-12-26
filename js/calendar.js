// 登山日曆和年度回顧要用的資料與圖片。
import { decode } from './gpx.js';
import { BOXES } from './geo.js';
import { twDate } from './achievements.js';
import { sceneFile } from './scene.js';
import { byId, fmt, odd, SERIF, SANS } from './ui.js';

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

/** 把一年畫成一張可以分享的圖：雲海只在今年走過的地方散開，下面是今年最高那座山的稜線 */
export async function drawPoster(canvas, s, photos) {
  const asset = f => new URL(`../assets/${f}`, import.meta.url).href;
  const W = 1080, MAP = 1060, LAND = 560, view = s.top && URL.createObjectURL(sceneFile(s.top.id, { w: W, h: LAND, top: 122, H: 270, box: '0 34 400 207' }));
  const [relief, clouds, land, ...pics] = await Promise.all([load(asset('relief_main.webp')), load(asset('clouds_main.webp')), view ? load(view) : null, ...photos.slice(0, 4).map(load), document.fonts.load(`900 40px ${SERIF}`, '年登頂2').catch(() => {})]);
  if (view) URL.revokeObjectURL(view);
  const shots = pics.filter(p => p?.naturalWidth), PH = shots.length ? 300 : 0;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = MAP + LAND - 56 + PH;
  const sky = g.createLinearGradient(0, 0, 0, MAP); sky.addColorStop(0, '#f4f2ea'); sky.addColorStop(.35, '#dce3da'); sky.addColorStop(1, '#bfcec6'); g.fillStyle = sky; g.fillRect(0, 0, W, c.height);
  // 台灣放右邊，左上角留給年份
  const b = BOXES.main, mh = 994, mw = mh * 1987 / 2782, mx = W - mw + 16, my = 8, n = merc(b.n), k = mh / (n - merc(b.s));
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
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 8; path(g, lines); g.strokeStyle = '#d9481c'; g.lineWidth = 4.5; path(g, lines);
  for (const [[x, y]] of dots) { g.beginPath(); g.arc(x, y, 10, 0, 7); g.fillStyle = '#f58a35'; g.strokeStyle = '#fff'; g.lineWidth = 7; g.stroke(); g.fill(); }
  g.restore();
  const text = (t, x, y, font, color, align = 'left') => { g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };
  text(String(s.year), 58, 196, `900 176px ${SERIF}`, '#1b2a20');
  text('登頂', 64, 326, `900 48px ${SERIF}`, '#1b2a20');
  g.font = `900 210px ${SERIF}`; const wide = g.measureText(String(s.ids.length)).width;
  text(String(s.ids.length), 58, 512, g.font, '#1b2a20'); text('座', 74 + wide, 512, `900 52px ${SERIF}`, '#1b2a20');
  [[s.days, '天在山上'], [fmt(s.dist / 1000), '公里'], [fmt(s.up), '公尺爬升']].filter(([v]) => String(v) !== '0').forEach(([v, l], i) => { const y = 648 + i * 128; text(String(v), 62, y, `900 70px ${SERIF}`, '#1b2a20'); text(l, 64, y + 44, `500 34px ${SANS}`, '#38503f'); });
  // 今年最高的山
  const top = MAP - 56; g.save(); g.beginPath(); g.roundRect(0, top, W, c.height - top + 80, 72); g.clip(); g.fillStyle = '#263d2e'; g.fillRect(0, top, W, c.height - top);
  if (land) g.drawImage(land, 0, top, W, LAND);
  if (s.top) { text(s.top.name, 60, top + 104, odd(s.top.name) ? `700 62px ${SANS}` : `900 62px ${SERIF}`, '#1b2a20'); text(`${s.year} 年最高的山，${fmt(s.top.ele)} 公尺`, 62, top + 158, `500 34px ${SANS}`, '#33402f'); }
  shots.forEach((p, i) => {
    const w = W / shots.length, z = Math.max(w / p.naturalWidth, PH / p.naturalHeight), sw = w / z, sh = PH / z;
    g.drawImage(p, (p.naturalWidth - sw) / 2, (p.naturalHeight - sh) / 2, sw, sh, Math.round(i * w), top + LAND, Math.ceil(w), PH);
  });
  g.restore();
  canvas.width = c.width; canvas.height = c.height; canvas.getContext('2d').drawImage(c, 0, 0);
}
