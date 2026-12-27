// 走路要多久。地圖上有寫步程的路段，照步程；沒有的，用公式估。
// 這裡算的都是「步程時間」：一般背重裝的速度，不含休息。每個人的快慢和休息，在 plan.js 再加上去。
import { distToSegment } from './geo.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** P 依距離排好（第 0 欄是第幾公尺），回傳第 k 欄在 d 公尺處的值 */
export function lookup(P, d, k) {
  let a = 0, b = P.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (P[m][0] <= d) a = m; else b = m; }
  const p = P[a], q = P[b], t = q[0] > p[0] ? clamp((d - p[0]) / (q[0] - p[0]), 0, 1) : 0;
  return p[k] + (q[k] - p[k]) * t;
}

/* ---------- 公式 ---------- */
// 形狀是德國工業標準 DIN 33466：水平和上下坡各算一個時間，取大的，再加上小的一半。
// 速度調到和上河文化的步程差不多：拿 105 段常走的高山步道來比，加起來一樣，單獨一段通常差四分之一以內。
// 斷崖、箭竹、倒木這種難走的路，公式會少算很多，實際常常要兩倍以上，所以有步程就一定用步程。
const FLAT = 2400 / 60, UP = 250 / 60, DOWN = 450 / 60; // 每分鐘幾公尺
export const FORMULA = '平路每小時 2.4 公里，上坡每小時 250 公尺，下坡每小時 450 公尺';
const minutes = (len, up) => { const a = len / FLAT, b = Math.abs(up) / (up > 0 ? UP : DOWN); return Math.max(a, b) + Math.min(a, b) / 2; };

/** 照公式走這條路 → [第幾公尺, 累計幾分, 累計上升, 累計下降]。P 是 [第幾公尺, 高度, …] */
export function walk(P) {
  const L = P.at(-1)[0], n = Math.max(1, Math.round(L / 100)), raw = Array.from({ length: n + 1 }, (_, i) => lookup(P, L * i / n, 1));
  // 每 100 公尺取一點，前後 200 公尺平均，GPS 和地形圖的小抖動才不會變成爬坡；每 300 公尺算一次時間
  const ele = raw.map((_, i) => { const k = Math.min(2, i, n - i); let s = 0; for (let j = i - k; j <= i + k; j++) s += raw[j]; return s / (2 * k + 1); });
  const out = [[0, 0, 0, 0]];
  for (let i = 0; i < n; i += 3) {
    const j = Math.min(n, i + 3), z = ele[j] - ele[i], [, t, u, w] = out.at(-1);
    out.push([L * j / n, t + minutes(L * (j - i) / n, z), u + Math.max(0, z), w + Math.max(0, -z)]);
  }
  return out;
}

/** 把幾段路換成指定的分鐘數，每一段裡面的快慢照原本的比例分。spans 依序、不重疊：[從第幾公尺, 到第幾公尺, 幾分] */
export function pin(W, spans) {
  if (!spans.length) return W;
  const out = [[...W[0]]], end = W.at(-1)[0]; let t = W[0][1], k = 0, last = W[0][0];
  for (const d of [...new Set([...W.map(r => r[0]), ...spans.flat().filter((_, i) => i % 3 < 2)])].sort((a, b) => a - b)) {
    if (d <= last || d > end) continue;
    while (k < spans.length && spans[k][1] <= last) k++;
    const s = spans[k]?.[0] <= last ? spans[k] : null, part = lookup(W, d, 1) - lookup(W, last, 1), all = s && lookup(W, s[1], 1) - lookup(W, s[0], 1);
    t += !s ? part : s[2] * (all > 0 ? part / all : (d - last) / (s[1] - s[0]));
    out.push([d, t, lookup(W, d, 2), lookup(W, d, 3)]); last = d;
  }
  return out;
}

/* ---------- 步程表 ---------- */
// 地圖上寫好的時間，例如上河文化的「步程示意圖」。那些數字有著作權，只能自己用，所以程式裡沒有，要由使用者匯入一個文字檔（格式寫在 README）。
const TIME = /^(\d{1,4})(?:\((\d{1,4})\))?\/(\d{1,4})(?:\((\d{1,4})\))?$/, HEAD = { 名稱: 'name', 來源: 'source', 網址: 'link' };
/** 文字 → { name, source, link, places: [{ name, lat, lng }], out: 每個點可以走到哪, count }。看不懂就丟出錯誤，說是第幾行 */
export function readTable(text) {
  const T = { name: '步程表', source: '', link: '', places: [], out: [], count: 0 }, id = new Map(); let map = '';
  const at = n => { if (!id.has(n)) { id.set(n, T.places.length); T.places.push({ name: n }); T.out.push([]); } return id.get(n); };
  text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, i) => {
    const s = raw.trim(), bad = () => { throw new Error(`步程表第 ${i + 1} 行看不懂：${s.slice(0, 20)}`); }; let m;
    if (!s || s[0] === '#') return;
    if (s[0] === '@') { map = s.slice(1).trim().slice(0, 40); return; }
    if ((m = /^(名稱|來源|網址)[：:]\s*(.+)$/.exec(s))) { if (m[1] !== '網址' || /^https:\/\/[^\s"'<>]+$/.test(m[2])) T[HEAD[m[1]]] = m[2].slice(0, m[1] === '名稱' ? 12 : 200); return; }
    if ((m = /^(\S{1,30})\s*=\s*(\d{2}\.\d+)\s*[,，]\s*(\d{3}\.\d+)$/.exec(s))) { Object.assign(T.places[at(m[1])], { lat: +m[2], lng: +m[3] }); return; }
    const w = s.split(/\s+/); if (w.length < 3 || w.length % 2 === 0 || w.some(x => x.length > 30)) bad();
    for (let k = 1; k < w.length; k += 2) {
      const t = TIME.exec(w[k]); if (!t) bad();
      const a = at(w[k - 1]), b = at(w[k + 1]), [, go, go2 = go, back, back2 = back] = t; if (a === b) bad();
      T.out[a].push({ to: b, min: +go, light: +go2, map }); T.out[b].push({ to: a, min: +back, light: +back2, map }); T.count++;
    }
  });
  if (!T.count) throw new Error('這個檔案裡沒有步程');
  return T;
}
let table = null, now = '', found = new Map();
/** 換成這份步程表（文字），沒有就給空字串。回傳有沒有換 */
export function setTable(text) {
  if (text === now) return false;
  now = text; found = new Map(); try { table = text ? readTable(text) : null; } catch { table = null; }
  return true;
}
export const tableNow = () => table;

/** 每一次走到某個點 r 公尺以內 → [第幾公尺, 離多遠]。去程和回程各算一次 */
export function passes(pts, { lat, lng }, r) {
  const out = []; let last = -1e9;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], h = distToSegment(lat, lng, p[2], p[3], q[2], q[3]); if (h.d > r) continue;
    const d = p[0] + (q[0] - p[0]) * h.t, now = out.at(-1);
    if (now && d - last < 700) { if (h.d < now[1]) { now[0] = d; now[1] = h.d; } } else out.push([d, h.d]);
    last = d;
  }
  return out;
}

/** 從一個點照步程表走，到其他點最少要幾分鐘。只走 open 裡的點。legs 是一路上的每一段：{ from, to, min, light, map } */
function reach(from, open) {
  const best = new Map([[from, { min: 0, light: 0, legs: [] }]]), todo = new Set([from]);
  while (todo.size) {
    let a = null; for (const k of todo) if (a === null || best.get(k).min < best.get(a).min) a = k;
    todo.delete(a); const q = best.get(a); if (q.min > 1500) break;
    for (const { to, min, light, map } of table.out[a]) if (open.has(to) && !(best.get(to)?.min <= q.min + min)) { best.set(to, { min: q.min + min, light: q.light + light, legs: [...q.legs, { from: table.places[a].name, to: table.places[to].name, min, light, map }] }); todo.add(to); }
  }
  return best;
}
/**
 * 路線 P 依序經過步程表的哪些點 → { spans: [{ a, b 第幾公尺, min, light, legs 表上的哪幾段 }], spots: [[第幾公尺, 名字], …] }。W 是照公式走的時間。
 * 一條路線旁邊常有好幾個點，有的沒真的走到（在旁邊的山頭），有的步程表寫得比較細。
 * 所以把每種接法都算一個分數：和公式差越多、跳過越多點、留越多空白就越差，最後選最好的那一種。
 */
export function match(P, W, key) {
  if (!table) return { spans: [], spots: [] };
  if (key && found.has(key)) return found.get(key);
  let s = 90, n = -90, w = 180, e = -180; for (const q of P) { s = Math.min(s, q[2]); n = Math.max(n, q[2]); w = Math.min(w, q[3]); e = Math.max(e, q[3]); }
  const hits = [], open = new Set(); // open：可以經過的點，在路線旁邊，或是不知道在哪（只用來把前後接起來）
  table.places.forEach((k, i) => {
    if (k.lat === undefined) return open.add(i);
    if (k.lat < s - .004 || k.lat > n + .004 || k.lng < w - .004 || k.lng > e + .004 || !passes(P, k, 400).length) return;
    open.add(i); for (const [d, m] of passes(P, k, 150)) hits.push({ d, m, i });
  });
  hits.sort((a, b) => a.d - b.d);
  const L = P.at(-1)[0], cost = hits.map(h => h.d / 1000 * 3), way = [];
  hits.forEach((h, i) => {
    const go = (j, c, by) => { if (cost[i] + c < cost[j]) { cost[j] = cost[i] + c; way[j] = { i, by }; } }, far = reach(h.i, open), near = new Map(); let miss = 0, next = false;
    for (let j = i + 1; j < hits.length && j < i + 15; j++) {
      const k = hits[j]; if (k.i === h.i && k.m < h.m + 40) break; // 又回到出發的點，就要從那一次算起
      const r = k.i !== h.i && !(near.get(k.i) < k.m + 40) && far.get(k.i), f = lookup(W, k.d, 1) - lookup(W, h.d, 1); // 前面已經走到過這個點，時間就只到那一次
      if (r && r.min > f * .42 - 5 && r.min < f * (r.legs.length > 1 ? 6 : 12) + 20) { go(j, .2 + Math.abs(Math.log((r.min + 5) / (f + 5))) + miss + Math.max(0, k.m - 60) / 100, r); next ||= j === i + 1; }
      near.set(k.i, Math.min(k.m, near.get(k.i) ?? 1e9)); miss += Math.max(0, 3 - k.m / 30); // 越靠近路線的點，越可能真的走到了，不能隨便跳過
    }
    if (hits[i + 1]) { const gap = hits[i + 1].d - h.d; go(i + 1, gap / 1000 * 3 + (next || gap > 300 ? 4 : 0), null); } // 這一小段用公式估
  });
  const spans = [], spots = []; let j = hits.reduce((b, h, i) => b < 0 || cost[i] + (L - h.d) / 1000 * 3 < cost[b] + (L - hits[b].d) / 1000 * 3 ? i : b, -1);
  while (j >= 0) {
    const { i, by } = way[j] ?? { i: -1 }; if (by) spans.unshift({ a: hits[i].d, b: hits[j].d, ...by });
    if (by || spans[0]?.a === hits[j].d) spots.unshift([Math.round(hits[j].d), table.places[hits[j].i].name]);
    j = i;
  }
  // 兩個點幾乎在同一個地方時，把時間併到前一段（沒有就併到後一段）
  for (let i = spans.length - 1; i >= 0; i--) {
    const q = spans[i], o = spans[i - 1], z = spans[i + 1]; if (q.b - q.a >= 30) continue;
    if (o?.b === q.a) Object.assign(o, { b: q.b, min: o.min + q.min, light: o.light + q.light, legs: [...o.legs, ...q.legs] });
    else if (z?.a === q.b) Object.assign(z, { a: q.a, min: q.min + z.min, light: q.light + z.light, legs: [...q.legs, ...z.legs] });
    spans.splice(i, 1);
  }
  const out = { spans, spots }; if (key) { if (found.size > 60) found.clear(); found.set(key, out); }
  return out;
}
