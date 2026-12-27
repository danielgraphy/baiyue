// 登山計畫的計算：一條路線 → 每一站幾點到、天黑前走不走得完、出發前哪一天該做什麼。
// 這裡只算，不碰畫面。時間都用台灣時間，「分」是從當天 00:00 算起。
import { decode, encode, SURE } from './gpx.js';
import { dist } from './geo.js';
import { PEAKS } from './peaks.js';
import { HUTS, HEADS, PARKS, OPEN, HALF } from './huts.js';
import { FORMULA, clamp, lookup, walk, pin, match, passes, readTable, tableNow, setTable as swapTable } from './pace.js';

const peakOf = id => PEAKS.find(p => p.id === id);
const num = (v, d = 0) => Number.isFinite(+v) ? +v : d;

/* ---------- 走路速度 ---------- */
// 每個人的速度用「步程的幾倍」表示：1 是照步程走，0.8 是只要八成的時間。山友說的「上河 0.8」就是這個意思。
export const PACES = [[.6, '腳程非常快'], [.7, '輕裝，走得快'], [.8, '輕裝'], [.9, ''], [1, ''], [1.1, ''], [1.25, '慢慢走'], [1.5, '帶新手或小孩']];
/** 每走 1 小時多算幾分鐘休息。步程有沒有包含休息，地圖上沒有寫，山友的說法也不一樣，所以預設多算 10 分，寧可早到 */
export const RESTS = { 0: '不另外加時間', 5: '每走 1 小時休息 5 分鐘', 10: '每走 1 小時休息 10 分鐘', 15: '每走 1 小時休息 15 分鐘' };
export const restOf = p => clamp(num(p.brk ?? 10), 0, 30);
export const paceOf = p => { const v = num(p.pace, 1); return v > 0 ? v : 1; };
/** 「照上河時間走」「上河 × 0.8」 */
export const paceText = (v, name) => v === 1 ? `照${name}時間走` : `${name} × ${v}`;

let mine = new WeakMap(); // 每條軌跡也是
/** 換一份步程表。算過的都要重算 */
export function setTable(v) { if (swapTable(v?.text ?? '')) { mine = new WeakMap(); cache = new WeakMap(); } }

function line(segs) { // → [第幾公尺, 高度, 緯度, 經度]。少數沒有高度的點，用前一點的高度
  const out = []; let d = 0, e = segs.flat().find(p => p[2] !== null)?.[2] ?? 0;
  for (const s of segs) s.forEach((p, i) => { if (i) d += dist(s[i - 1][0], s[i - 1][1], p[0], p[1]); e = p[2] ?? e; out.push([d, e, p[0], p[1]]); });
  return out;
}

/** 從自己的軌跡算出走路速度 → { v: 步程的幾倍, map: 是不是和步程表比的 }。沒有時間資料的不算，全部沒有就回傳 null */
export function myPace(tracks) {
  const list = tracks.filter(t => t.stats.move > 1800 && t.stats.dist > 1500 && t.stats.max !== null).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 30).map(t => {
    if (!mine.has(t)) { const P = line(t.segs.map(decode)), W = walk(P), { spans } = match(P, W); mine.set(t, { v: t.stats.move / 60 / pin(W, spans.map(s => [s.a, s.b, s.light])).at(-1)[1], map: spans.reduce((n, s) => n + s.b - s.a, 0) > P.at(-1)[0] * .6 }); }
    return mine.get(t);
  }).filter(r => r.v > .3 && r.v < 3), map = list.some(r => r.map), v = list.filter(r => r.map === map).map(r => r.v).sort((a, b) => a - b); // 有走過步程表上的路線，就只看那些，比較準
  return v.length ? { v: clamp(v[v.length >> 1], .5, 2), map } : null;
}

/* ---------- 路線 ---------- */
/** GPX 的點 → 存進計畫的路線（約 500 點）。格式和軌跡一樣，時間那一格改放「第幾公尺」 */
export function makeRoute(segs) {
  const P = line(segs), L = P.at(-1)[0], gap = Math.max(30, L / 500), hi = P.reduce((a, p) => p[1] > a[1] ? p : a), lo = P.reduce((a, p) => p[1] < a[1] ? p : a), out = [];
  P.forEach((p, i) => { if (!i || i === P.length - 1 || p === hi || p === lo || p[0] - out.at(-1)[0] >= gap) out.push(p); });
  return encode(out.map(([d, e, lat, lng]) => [lat, lng, e, Math.round(d) * 1000]));
}
const points = route => decode(route).map(([lat, lng, e, d]) => [d / 1000, e ?? 0, lat, lng]);
let cache = new WeakMap(); // 每份計畫只要算一次
/** 計畫 → 整條路（含回程）。pts：[第幾公尺, 高度, 緯度, 經度]；只選了山、沒有 GPX 時沒有經緯度。spans、spots 是步程表上有的路段和點 */
export function course(p) {
  if (cache.has(p)) return cache.get(p);
  let pts = null; const top = peakOf(p.peak);
  if (p.route) pts = points(p.route);
  else if (top && num(p.km) > 0) pts = [[0, num(p.base)], [num(p.km) * 1000, top.ele]];
  let c = null;
  if (pts?.length > 1 && pts.at(-1)[0] > 0) {
    const one = pts.at(-1)[0];
    if (p.round) pts = [...pts, ...pts.slice(0, -1).reverse().map(([d, ...q]) => [2 * one - d, ...q])];
    const w = walk(pts), hi = pts.reduce((a, q) => q[1] > a[1] ? q : a), e = pts.map(q => q[1]);
    c = { pts, one, len: pts.at(-1)[0], up: w.at(-1)[2], down: w.at(-1)[3], max: hi[1], min: Math.min(...e), top: hi[0], map: !!p.route, walk: w, ...(p.route ? match(pts, w, (p.round ? '來回 ' : '單程 ') + p.route) : { spans: [], spots: [] }),
      ele: d => lookup(pts, d, 1), at: d => p.route ? [lookup(pts, d, 2), lookup(pts, d, 3)] : null, climb: (a, b) => [lookup(w, b, 2) - lookup(w, a, 2), lookup(w, b, 3) - lookup(w, a, 3)] };
  }
  cache.set(p, c); return c;
}

/* ---------- 每一段的步程 ---------- */
/** 每一天從第幾站開始，最後一個是終點 */
const cuts = S => [0, ...S.map((s, i) => s.night && i && i < S.length - 1 ? i : 0).filter(Boolean), S.length - 1];
/** 第 i 站之後、第 j 站以前，最後一次回到同一個地方是第幾站。沒有就是 i */
const returnTo = (S, i, j) => { let k = i; for (let q = i + 1; q <= j; q++) if (S[q].name === S[i].name) k = q; return k; };
/** 哪幾段路背輕裝：當天來回的，全程都是；要過夜的，早上從營地出發、當天又回到同一個營地，中間那一段是 */
function lightOf(S) {
  const cut = cuts(S); if (cut.length === 2) return [[0, S.at(-1).d]];
  return cut.slice(1, -1).map((i, k) => [S[i].d, S[returnTo(S, i, cut[k + 2])].d]).filter(([a, b]) => b > a);
}
/**
 * 這份計畫的步程（還沒乘速度，不含休息）。先看自己填的，再看步程表，都沒有才用公式。light 是背輕裝的路段：[從第幾公尺, 到第幾公尺]。
 * at(d)：走到第 d 公尺累計幾分。used：用到步程表的哪幾段，和原圖核對用。
 * leg(a, b)：兩站之間 → { base 幾分, from 從哪來（own 自己填、map 步程表、guess 公式、mix 混在一起）, about 是不是切開來算的, map 其中幾分照步程表, maps 哪幾張圖 }
 */
function pacing(p, c, light = lightOf(p.stops)) {
  const thin = s => light.some(([a, b]) => Math.min(b, s.b) - Math.max(a, s.a) > (s.b - s.a) / 2), own = [], tab = c.spans.map(s => [s.a, s.b, thin(s) ? s.light : s.min]);
  for (const s of p.stops.filter(s => s.walk && s.d - s.walk[0] > 30 && s.walk[1] > 0).map(s => [s.walk[0], s.d, s.walk[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1])) if (s[0] >= (own.at(-1)?.[1] ?? 0) - 1) own.push(s);
  const W = pin(pin(c.walk, tab), own), at = d => lookup(W, d, 1), ends = [...own, ...tab].flatMap(s => s.slice(0, 2)), inside = (d, l, r = 1) => l.some(([a, b]) => d > a + r && d < b - r);
  const kinds = W.slice(1).map((r, i) => { const m = (r[0] + W[i][0]) / 2; return inside(m, own) ? 'own' : inside(m, tab) ? 'map' : 'guess'; });
  // 站和表上的點差幾十公尺，就當作同一個地方，數字才會和地圖上一樣
  const snap = d => ends.reduce((b, e) => Math.abs(e - d) < Math.abs(b - d) ? e : b, ends.some(e => Math.abs(e - d) < 150) ? Infinity : d);
  return { at, used: c.spans.flatMap(s => s.legs.map(l => ({ ...l, min: thin(s) ? l.light : l.min, pack: l.min === l.light ? '' : thin(s) ? '輕裝' : '重裝' }))), leg(a, b) {
    let A = snap(a), B = snap(b); if (B - A < 30) [A, B] = [a, b];
    const part = { own: 0, map: 0, guess: 0 }; kinds.forEach((k, i) => { const x = Math.max(A, W[i][0]), y = Math.min(B, W[i + 1][0]); if (y > x) part[k] += at(y) - at(x); });
    const base = part.own + part.map + part.guess, from = ['own', 'map', 'guess'].find(k => part[k] >= base * .97) ?? (part.guess > base * .9 ? 'guess' : 'mix');
    return { base: Math.round(base), from, about: [A, B].some(d => inside(d, from === 'own' ? own : tab, 150)), map: Math.round(part.map), maps: c.spans.filter(s => Math.min(B, s.b) - Math.max(A, s.a) > 1 && part.map > 0 && from !== 'guess').flatMap(s => s.legs.map(l => l.map)) };
  } };
}
/** 這一段的步程怎麼寫：「上河 70 分」「估 40 分」 */
export function legText(l, short) {
  const n = tableNow()?.name;
  return l.from === 'own' ? `步程${l.about ? '約' : ''} ${l.base} 分` : l.from === 'map' ? `${n}${l.about ? '約' : ''} ${l.base} 分` : l.from === 'guess' ? `估 ${l.base} 分` : `約 ${l.base} 分${l.map && !short ? `（${l.map} 分照${n}）` : ''}`;
}
/** 這一段要走多久，寫成一句：「上河 70 分 × 0.8，走 56 分，連休息 1 時 5 分」。short 是計畫書用的，短一點 */
export function legLine(l, p, short) {
  const v = paceOf(p), rest = restOf(p) > 0;
  return [legText(l, short) + (v === 1 ? '' : ` × ${v}`), v !== 1 && !(short && rest) && `走 ${hm(l.walk)}`, rest && `連休息 ${hm(l.min)}`].filter(Boolean).join('，');
}
/** 時間是怎麼算出來的，寫給人看。畫面和計畫書都用這一段 */
export function howTimed(p, s) {
  const T = tableNow(), legs = s.days.flatMap(d => d.stops.slice(1).map(t => t.leg)), has = (...f) => legs.some(l => f.includes(l.from)), map = s.maps.length > 0, sheets = s.maps.filter(Boolean).join('、'), rest = restOf(p);
  return (map ? `標「${T.name}」的時間出自${T.source || T.name}${sheets && `（${sheets}）`}。${s.used.some(l => l.pack) ? `有分重裝和輕裝的，${s.heavy ? '背著大背包用重裝，從營地來回用輕裝' : '用輕裝'}。` : ''}` : '') + (has('own') ? '標「步程」的是自己填的。' : '')
    + (has('guess', 'mix') ? `${map || has('own') ? '其他的' : '時間'}是估的：${FORMULA}。遇到斷崖、箭竹或倒木，常常要兩倍以上。${p.route ? '' : '沒有 GPX，所以當作一路平均往上爬。'}` : '')
    + (rest ? `每走 1 小時，再加 ${rest} 分鐘休息。` : '沒有另外加休息的時間。');
}

/* ---------- 路上經過哪些點 ---------- */
/** GPX 裡標好的點在路線的第幾公尺 → [[第幾公尺, 名字], …] */
export const placeMarks = (route, marks) => { const pts = points(route); return marks.map(m => { const h = passes(pts, m, 150)[0]; return h && [Math.round(h[0]), m.name]; }).filter(Boolean).sort((a, b) => a[0] - b[0]).slice(0, 60); };
/** 只有去程的 GPX：離起點很遠就結束，而且停在山上（山頂、最高點，或比起點高很多），不是別的登山口。這種多半走原路回來 */
export function oneWay(route) {
  const P = points(route), a = P[0], z = P.at(-1); if (dist(a[2], a[3], z[2], z[3]) < 300 || nearest(HEADS, z, 350)) return false;
  return !!nearest(PEAKS, z, 300) || Math.max(...P.map(q => q[1])) - z[1] < 60 || z[1] - a[1] > 300;
}
const close = (list, p, r) => list.map(h => [dist(h.lat, h.lng, p[2], p[3]), h]).filter(x => x[0] < r).sort((a, b) => a[0] - b[0])[0]?.[1], nearest = (...a) => close(...a)?.name;
const USEFUL = /登山口|山莊|山屋|營地|避難|小屋|水源|岔路|鞍部|觀景|涼亭|瀑布|[池峰山]$/;

/** 自動找出要停的點。marks 是 GPX 裡標好的點：[第幾公尺, 名字] */
export function autoStops(p) {
  const c = course(p), L = c.len, found = [], top = peakOf(p.peak);
  const add = (d, name, rest, kind, peak) => { if (d > 150 && d < L - 150 && !found.some(f => Math.abs(f.d - d) < (f.name === name ? 700 : 200))) found.push({ d: Math.round(d), name, rest, kind, ...(peak && { peak }) }); };
  if (c.map) {
    const go = c.pts.filter(q => q[0] <= c.one + .5), back = p.round ? d => 2 * c.one - d : null;
    for (const k of PEAKS) { const best = [[k.lat, k.lng], ...(k.alt ?? [])].flatMap(([lat, lng]) => passes(go, { lat, lng }, SURE)).sort((a, b) => a[1] - b[1])[0]; if (best) add(best[0], k.name, 20, 'peak', k.id); }
    for (const h of HUTS) for (const [d] of passes(go, h, 150)) { add(d, h.name, 10, 'hut'); if (back) add(back(d), h.name, 10, 'hut'); }
    for (const [d, name] of (p.marks ?? []).filter(m => USEFUL.test(m[1])).slice(0, 10)) add(d, name, 0, 'mark');
    if (p.round) { const q = go.at(-1), k = close(PEAKS, q, 300); add(c.one, k?.name ?? nearest(HUTS, q, 150) ?? '折返點', 20, 'peak', k?.id); }
  } else if (p.round) add(c.one, top.name, 20, 'peak', top.id);
  // 起點和終點的名字：先看附近有沒有登山口，再看山頂和山屋
  const name = q => c.map ? nearest(HEADS, q, 350) ?? nearest(PEAKS, q, 300) ?? nearest(HUTS, q, 150) ?? nearest((tableNow()?.places ?? []).filter(t => t.lat), q, 200) : '', a = name(c.pts[0]) || '登山口';
  const loop = p.round || (c.map && dist(c.pts[0][2], c.pts[0][3], c.pts.at(-1)[2], c.pts.at(-1)[3]) < 300), z = loop ? `回到${a}` : (c.map ? name(c.pts.at(-1)) : top.name) || '終點';
  const end = c.map ? !loop && close(PEAKS, c.pts.at(-1), 300) : !p.round && top;
  return nights([{ d: 0, name: a, rest: 0 }, ...found.sort((x, y) => x.d - y.d), { d: Math.round(L), name: z, rest: 0, ...(end && end.name === z && { peak: end.id }) }], p, c);
}
const BED = /(營地|山屋|山莊|小屋)(（.*）)?$/;
/**
 * 10 小時內走不完，就在路上的山屋或營地過夜。步程表上的營地也可以挑（pick），沒挑中的就不列出來。每一種睡法都算一個分數，選最低的：
 * 多睡一晚加 150 分；一天超過 8 小時，超過幾分就加幾分；超過 10 小時，再加五倍。不到 1 小時的路，不用為它多睡一晚。
 */
function nights(list, p, c) {
  const auto = list.filter(s => !s.pick), more = c.spots.filter(([d, n]) => BED.test(n) && !auto.some(s => Math.abs(s.d - d) < 300)).map(([d, name]) => ({ d, name, rest: 10, kind: 'hut', pick: true }));
  const S = [...auto, ...more].sort((a, b) => a.d - b.d), last = S.length - 1, k0 = paceOf(p) * (1 + restOf(p) / 60), thin = pacing({ stops: S }, c, [[0, c.len]]), thick = pacing({ stops: S }, c, []);
  const go = (way, i, j) => way.at(S[j].d) - way.at(S[i].d), span = (i, j, k = i && returnTo(S, i, j)) => { let t = (go(thin, i, k) + go(thick, k, j)) * k0; for (let q = i + 1; q < j; q++) t += S[q].pick ? 0 : S[q].rest; return t; };
  if (span(0, last, last) <= 600) return auto;
  const beds = S.map((s, j) => j).filter(j => j === last || (S[j].kind === 'hut' && span(0, j) >= 60 && span(j, last) >= 60)), best = [[0]];
  for (const j of beds) for (const i of [0, ...beds]) {
    if (i >= j) break; const t = span(i, j); if (i && t < 60) continue;
    const v = best[i][0] + (i && 150) + t * t / 5000 + Math.max(0, t - 480) + Math.max(0, t - 600) * 5; // t² 那一項讓每天差不多長
    if (!(best[j]?.[0] <= v)) best[j] = [v, i];
  }
  for (let j = last; (j = best[j][1]);) S[j].night = true;
  return S.filter(s => !s.pick || s.night);
}
/** 走路速度或步程表換了，過夜的地方跟著重新挑。自己改過山屋那幾站，或床位已經申請了，就不動。回傳有沒有變 */
export function renight(p) {
  const c = course(p); if (!c || p.done?.apply || p.stops.some(s => s.own && (s.night || s.kind === 'hut'))) return false;
  const was = p.stops, now = nights(structuredClone(was).map(s => { delete s.night; return s; }), p, c), A = was.filter(s => s.night).map(s => s.d), B = now.filter(s => s.night).map(s => s.d); if (A.join() === B.join()) return false;
  const k = A.findIndex((d, i) => d !== B[i]); p.stops = now; p.starts = p.starts.slice(0, 1 + (k < 0 ? A.length : k)); return true;
}
/** 換了路線的走法（要不要原路回來）：自動的點重找，自己加的點和改過的休息時間留著 */
export function restop(p, old) {
  const L = course(p).len, own = (old ?? []).filter(s => s.own && s.d < L - 100).map(({ walk, ...s }) => p.route && walk ? { ...s, walk } : s), auto = autoStops(p).filter(s => !own.some(o => Math.abs(o.d - s.d) < 100));
  return [...auto, ...own].sort((a, b) => a.d - b.d);
}

/* ---------- 太陽 ---------- */
/** 日出日落（分），誤差約 1、2 分鐘。公式出自美國海洋暨大氣總署的太陽計算表 */
export function sun(date, lat = 23.7, lng = 121) {
  const r = Math.PI / 180, T = (Date.parse(date + 'T04:00Z') / 864e5 + 2440587.5 - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * .0003032)) % 360, M = 357.52911 + T * (35999.05029 - .0001537 * T), e = .016708634 - T * (.000042037 + .0000001267 * T);
  const C = Math.sin(M * r) * (1.914602 - T * (.004817 + .000014 * T)) + Math.sin(2 * M * r) * (.019993 - .000101 * T) + Math.sin(3 * M * r) * .000289, om = 125.04 - 1934.136 * T;
  const lam = L0 + C - .00569 - .00478 * Math.sin(om * r), eps = 23 + (26 + (21.448 - T * (46.815 + T * (.00059 - T * .001813))) / 60) / 60 + .00256 * Math.cos(om * r), dec = Math.asin(Math.sin(eps * r) * Math.sin(lam * r)), y = Math.tan(eps * r / 2) ** 2;
  const eq = 4 / r * (y * Math.sin(2 * L0 * r) - 2 * e * Math.sin(M * r) + 4 * e * y * Math.sin(M * r) * Math.cos(2 * L0 * r) - .5 * y * y * Math.sin(4 * L0 * r) - 1.25 * e * e * Math.sin(2 * M * r));
  const ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(dec)) - Math.tan(lat * r) * Math.tan(dec)) / r, noon = 720 - 4 * lng - eq + 480;
  return { rise: Math.round(noon - 4 * ha), set: Math.round(noon + 4 * ha) };
}

/* ---------- 每一天的時間 ---------- */
export const addDays = (date, n) => new Date(Date.parse(date + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const daysTo = (from, to) => Math.round((Date.parse(to + 'T00:00Z') - Date.parse(from + 'T00:00Z')) / 864e5);
const midnight = date => Date.parse(date + 'T00:00+08:00');
export const clock = m => { const t = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const mins = s => /^\d\d:\d\d/.test(s ?? '') ? +s.slice(0, 2) * 60 + +s.slice(3, 5) : null;
const up5 = m => Math.ceil(m / 5 - 1e-6) * 5;
export const hm = m => { const t = Math.round(m); return t < 60 ? `${t} 分` : `${Math.floor(t / 60)} 時${t % 60 ? ` ${t % 60} 分` : ''}`; };

/**
 * 排出整趟的時間。回傳 { days, go, back, alarm, last, max, maps, used }；go、back、alarm 是毫秒，last 是最後一天的日期，max 是最高海拔，maps 是用了哪幾張步程圖，used 是圖上的哪幾段。
 * 每天：{ date, start, auto 是不是自動排的出發時間, end, walk, sun, stops, warn, turn 最晚離開最高點的時間 }
 * 每一站的 leg 是從上一站走過來：{ min 含休息幾分, walk 照自己的速度走幾分, len, up, down，其他的見 pacing }
 */
export function schedule(p) {
  const c = course(p), pace = paceOf(p), more = 1 + restOf(p) / 60, wait = num(p.wait, 3) * 36e5;
  if (!c) { // 沒有路線：出發和下山時間都是自己填的
    const go = midnight(p.date) + (mins(p.starts?.[0]) ?? 420) * 6e4, back = Date.parse((p.back || `${p.date}T17:00`).slice(0, 16) + ':00+08:00'), last = (p.back || p.date).slice(0, 10);
    return { days: [], go, back, alarm: back + wait, last };
  }
  const S = p.stops, way = pacing(p, c), cut = cuts(S), days = [];
  for (let k = 0; k + 1 < cut.length; k++) {
    const list = S.slice(cut[k], cut[k + 1] + 1), date = addDays(p.date, k), [lat, lng] = c.at(list[0].d) ?? [peakOf(p.peak).lat, peakOf(p.peak).lng], day = sun(date, lat, lng);
    const legs = list.slice(1).map((s, i) => { const a = list[i].d, [up, down] = c.climb(a, s.d), l = way.leg(a, s.d); return { ...l, walk: Math.round(l.base * pace), min: l.base * pace * more, len: s.d - a, up, down }; });
    const rests = list.map((s, i) => i && i < list.length - 1 ? num(s.rest) : 0), total = legs.reduce((n, l) => n + l.min, 0) + rests.reduce((a, b) => a + b, 0);
    // 自動排的出發時間：天黑前一個半小時要到，最早 3 點、最晚 7 點出門
    const own = mins(p.starts?.[k]), start = own ?? clamp(Math.floor((day.set - 90 - total) / 30) * 30, 180, 420); let t = start, go = start;
    // 到達時間進位到 5 分，但是用沒進位的繼續往下算，站很多時才不會越加越多
    const stops = list.map((s, i) => { const leg = legs[i - 1] ? { ...legs[i - 1] } : null; if (leg) t += leg.min; const arrive = i ? Math.max(go, start + up5(t - start)) : start; if (leg) leg.min = arrive - go; t += rests[i]; go = arrive + rests[i]; return { ...s, i: cut[k] + i, ele: peakOf(s.peak)?.ele ?? c.ele(s.d), leg, arrive, leave: go, rest: rests[i] }; });
    const end = stops.at(-1).arrive, walk = stops.reduce((n, l) => n + (l.leg?.min ?? 0), 0), warn = [];
    if (start < day.rise - 20) warn.push(['dark', '天還沒亮就出發，記得戴頭燈。']);
    if (end > day.set) warn.push(['late', `照這樣走，${end < 1440 ? `${clock(end)} 才會到，那時天已經黑了。` : `隔天 ${clock(end)} 才會到。`}${start > 360 ? '早一點出發，或' : ''}在路上多過一夜比較安全。`]);
    else if (end > day.set - 60) warn.push(['near', '到的時候離天黑不到 1 小時，路上不要耽擱。']);
    if (walk > 600) warn.push(['long', `這一天要走 ${hm(walk)}，很累，考慮多排一天。`]);
    // 今天的最高點如果在半路，算出最晚什麼時候要離開它，才能在天黑前 1 小時走到
    const hi = stops.reduce((a, s) => s.ele > a.ele ? s : a), rest = end - hi.leave, turn = hi.i > stops[0].i && hi.i < stops.at(-1).i ? Math.floor((day.set - 60 - rest) / 10) * 10 : null;
    days.push({ date, start, auto: own === null, end, walk, sun: day, stops, warn, turn: turn !== null && turn >= hi.arrive ? { name: hi.name, at: turn } : null });
  }
  for (let k = 1; k < days.length; k++) if (days[k - 1].end >= days[k].start + 1440) days[k].warn.unshift(['late', '前一天還沒走到，這一天就要出發了。請多排一天，或換近一點的地方過夜。']);
  const D = days.at(-1), go = midnight(p.date) + days[0].start * 6e4, back = midnight(D.date) + D.end * 6e4;
  return { days, at: way.at, used: way.used, heavy: cut.length > 2, maps: [...new Set(days.flatMap(d => d.stops.flatMap(t => t.leg?.maps ?? [])))], go, back, alarm: Math.ceil((back + wait) / 6e5) * 6e5, last: addDays(D.date, Math.floor(D.end / 1440)), max: Math.max(c.max, ...days.flatMap(d => d.stops.map(s => s.ele))) }; // 山頂用官方的高度，GPX 量的常常差幾十公尺
}

/* ---------- 出發前要做的事 ---------- */
export const NEEDS = { park: '入園', police: '入山證', hut: '山屋或營地' };
const onWay = p => [...new Set([p.peak, ...p.stops.map(s => s.peak)])].filter(Boolean);
/** 路上經過哪幾座國家公園（要申請入園的才算） */
const parksOf = p => Object.keys(PARKS).filter(n => onWay(p).some(i => PARKS[n].includes(i) && !OPEN.includes(i) && !HALF.includes(i)));
/** 新計畫預設要申請什麼。小百岳大多不用，所以只看百岳；每個人都可以自己改 */
export const needs = p => ({ park: parksOf(p).length > 0, police: onWay(p).some(i => peakOf(i)?.kind === 'big' && !OPEN.includes(i)), hut: p.stops.some(s => s.night) });
/** 倒數清單，依日期排。by 是建議完成的日期，last 是最後期限，wait 是要等前一件做完 */
export function todos(p, s) {
  const n = p.need ?? {}, T = k => addDays(p.date, -k), nights = s.last > p.date, L = [], parks = parksOf(p), big = onWay(p).filter(i => peakOf(i)?.kind === 'big' && !OPEN.includes(i));
  const add = (key, by, name, hint, more = {}) => L.push({ key, by, name, hint, ...more });
  if (n.park || n.hut) {
    add('apply', T(60), n.park && n.hut ? '申請入園和床位' : n.park ? '申請入園' : '申請山屋或營地', n.park ? `${parks.length ? `這條路線在${parks.join('和')}，` : '國家公園'}多半從出發前 2 個月開放申請，5 天前截止。${n.hut ? '先看山屋有沒有開放，熱門的要抽籤。' : ''}規定以官網公告為準。` : '先看山屋有沒有開放，熱門的要很早申請，有的要抽籤，規定以官網公告為準。', { last: n.park ? T(5) : null, link: ['臺灣登山申請整合資訊網', 'https://hike.taiwan.gov.tw/'] });
    add('result', T(30), '確認申請有沒有過', '沒抽到就排候補，或是換日期、換路線。過了再訂車票。', { wait: !p.done?.apply });
  }
  if (n.police) add('police', T(14), '辦入山證', big.length && big.every(i => HALF.includes(i)) ? '合歡北峰和西峰要不要辦，各處說法不一，先到警政署網站查清楚。要辦的話，出發前 3 天截止。' : '網路上就能辦，出發前 3 天截止；遇到連假會更早截止。', { last: T(3), link: ['警政署入山申請', 'https://nv2.npa.gov.tw/NM107-604Client/'] });
  add('check', T(14), '檢查裝備', '缺的先買或借。新鞋子先穿出去走幾次。', { act: ['看裝備清單', 'prep:gear'] });
  add('ride', T(7), nights ? '訂好交通和住宿' : '安排交通', '想好怎麼到登山口、怎麼回家。開車的話，記得帶走車上的貴重物品。');
  add('sky', T(3), '看天氣預報', '有颱風、大雨或下雪就改期，山一直都在。', { link: ['氣象署登山預報', 'https://www.cwa.gov.tw/V8/C/L/Mountain/Mountain.html'] });
  add('guard', T(1), '把計畫傳給留守人', '讓家人知道你走哪條路、什麼時候該回來。', { act: ['去傳給留守人', 'book'] });
  add('pack', T(1), '打包', '手機和頭燈充飽電，下載離線地圖，證件和許可印出來。');
  add('go', p.date, '出發時說一聲', '從登山口傳訊息給留守人，附一張登山口的照片。');
  add('safe', s.last, '下山馬上報平安', '留守人在等你的消息，晚說會讓人白擔心。');
  add('gpx', addDays(s.last, 1), '上傳 GPX 打卡', '雲會散開，太陽會升起。', { act: ['上傳 GPX', 'pick'] });
  for (const x of p.extra ?? []) add(x.id, x.by, x.name, '', { own: true });
  return L.map((x, i) => ({ ...x, i, on: !!p.done?.[x.key] })).sort((a, b) => a.by < b.by ? -1 : a.by > b.by ? 1 : a.i - b.i);
}

/** 走到第 d 公尺是第幾天、幾點 */
export function whenAt(s, d) {
  for (const [k, t] of s.days.entries()) for (let i = 1; i < t.stops.length; i++) { const a = t.stops[i - 1], b = t.stops[i]; if (d <= b.d + 1) { const v = b.d > a.d ? clamp((s.at(d) - s.at(a.d)) / Math.max(1e-6, s.at(b.d) - s.at(a.d)), 0, 1) : 0; return { day: k, min: a.leave + (b.arrive - a.leave) * v }; } }
  return { day: s.days.length - 1, min: s.days.at(-1).end };
}
/** 給留守頁用的時間表：[站名, 幾點到, 幾點離開, 是不是過夜]，時間是出發後第幾分鐘 */
export function steps(s) {
  const zero = s.days[0].start, out = [];
  s.days.forEach((d, k) => d.stops.forEach((t, i) => {
    if (k && !i) return; // 每天的第一站就是前一天過夜的地方
    const next = i === d.stops.length - 1 && s.days[k + 1], at = Math.max(t.arrive + k * 1440 - zero, out.at(-1)?.[2] ?? 0);
    out.push([t.name, at, Math.max(at, (next ? next.start + 1440 : t.leave) + k * 1440 - zero), next ? 1 : 0]);
  }));
  return out;
}

/** 給人看的行程文字，放在留守訊息裡 */
export const planText = (p, s, day) => s.days.map((d, k) => [`${s.days.length > 1 ? `第 ${k + 1} 天 ` : ''}${day(d.date)}`, ...d.stops.map((t, i) => i ? `${clock(t.arrive)} ${t.name}${i === d.stops.length - 1 && k < s.days.length - 1 ? '，過夜' : ''}` : `${clock(d.start)} 從${t.name}出發`)].join('\n')).join('\n');

/** 新計畫的底稿 */
export const blankPlan = (id, date, more) => ({ id, kind: 'plan', created: Date.now(), title: '', date, starts: [], pace: 1, brk: 10, round: false, peak: '', route: '', marks: [], stops: [], back: '', text: '', wait: 3, need: {}, done: {}, extra: [], team: '', phone: '', keeper: '', car: '', exit: '', note: '', ...more });
/** 備份檔裡的計畫能不能用 */
export const okPlan = v => v.kind === 'plan' && typeof v.title === 'string' && /^\d{4}-\d\d-\d\d$/.test(v.date) && typeof (v.route ?? '') === 'string' && Array.isArray(v.stops) && v.stops.every(s => s && Number.isFinite(s.d) && typeof s.name === 'string' && (!s.walk || (Array.isArray(s.walk) && s.walk.every(Number.isFinite)))) && Array.isArray(v.starts);
/** 備份檔裡的步程表能不能用 */
export const okTable = v => { try { return v.kind === 'walk' && typeof v.text === 'string' && v.text.length < 3e5 && readTable(v.text).count > 0; } catch { return false; } };
