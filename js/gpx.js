// 讀 GPX、算數據、找出登頂了哪些山。
import { dist, distToSegment, loadDem, heightAt, inDem } from './geo.js';

export const SURE = 100;   // 軌跡離山頂 100 公尺內：自動勾選
export const MAYBE = 300;  // 300 公尺內：列出來讓使用者自己決定

const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

/** GPX 文字 → { name, segs: [[ [緯度, 經度, 海拔|null, 毫秒|null], … ], …], marks: [{ lat, lng, name }] 檔案裡標好的點 } */
export function parseGpx(text) {
  const doc = new DOMParser().parseFromString(text.replace(/^\uFEFF/, '').trim(), 'application/xml');
  const all = (el, tag) => [...el.getElementsByTagNameNS('*', tag)];
  if (all(doc, 'parsererror').length || !all(doc, 'gpx').length) throw new Error('這不是有效的 GPX 檔');
  const child = (el, tag) => [...el.children].find(c => c.localName === tag)?.textContent.trim();
  const read = pts => pts.map(p => {
    const t = Date.parse(child(p, 'time') ?? '');
    return [num(p.getAttribute('lat')), num(p.getAttribute('lon')), num(child(p, 'ele')), Number.isFinite(t) ? t : null];
  }).filter(p => p[0] !== null && p[1] !== null && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180);

  let segs = all(doc, 'trkseg').map(s => read(all(s, 'trkpt')));
  if (!segs.some(s => s.length > 1)) segs = all(doc, 'rte').map(r => read(all(r, 'rtept')));
  segs = segs.map(dropSpikes).filter(s => s.length > 1);
  if (!segs.length) throw new Error('檔案裡沒有軌跡點');
  const holder = all(doc, 'trk')[0] ?? all(doc, 'rte')[0];
  const meta = all(doc, 'metadata')[0];
  const marks = all(doc, 'wpt').map(w => ({ lat: num(w.getAttribute('lat')), lng: num(w.getAttribute('lon')), name: (child(w, 'name') ?? '').slice(0, 30) })).filter(w => w.name && w.lat !== null && w.lng !== null);
  return { name: (holder && child(holder, 'name')) || (meta && child(meta, 'name')) || '', segs, marks };
}

// GPS 偶爾會瞬間跳到幾百公尺外又跳回來，把那種點拿掉
function dropSpikes(s) {
  return s.filter((p, i) => {
    const a = s[i - 1], b = s[i + 1];
    if (!a || !b) return true;
    return !(dist(...a.slice(0, 2), p[0], p[1]) > 200 && dist(p[0], p[1], b[0], b[1]) > 200 && dist(a[0], a[1], b[0], b[1]) < 100);
  });
}

/** 沒有海拔的點，用地形圖補上 */
export async function fillElevation(segs) {
  const pts = segs.flat().filter(p => p[2] === null && inDem(p[0], p[1]));
  if (!pts.length) return false;
  const b = bounds([pts]);
  await loadDem(b.s, b.w, b.n, b.e);
  for (const p of pts) p[2] = Math.round(heightAt(p[0], p[1]));
  return true;
}

export function bounds(segs) {
  const b = { s: 90, w: 180, n: -90, e: -180 };
  for (const s of segs) for (const p of s) {
    if (p[0] < b.s) b.s = p[0]; if (p[0] > b.n) b.n = p[0];
    if (p[1] < b.w) b.w = p[1]; if (p[1] > b.e) b.e = p[1];
  }
  return b;
}

/** 距離、爬升、時間等數據 */
export function analyze(segs) {
  let d = 0, up = 0, down = 0, move = 0, max = null, min = null, start = null, end = null;
  for (const s of segs) {
    const eles = smooth(s.map(p => p[2]));
    let ref = null; // 高度變化累積滿 5 公尺才算，避免把 GPS 抖動算成爬升
    s.forEach((p, i) => {
      const e = eles[i];
      if (e !== null) {
        if (max === null || p[2] > max) max = p[2];
        if (min === null || p[2] < min) min = p[2];
        if (ref === null) ref = e;
        else if (e - ref >= 5) { up += e - ref; ref = e; }
        else if (ref - e >= 5) { down += ref - e; ref = e; }
      }
      if (p[3] !== null) { start = start === null ? p[3] : Math.min(start, p[3]); end = end === null ? p[3] : Math.max(end, p[3]); }
      if (i) {
        const q = s[i - 1], step = dist(q[0], q[1], p[0], p[1]);
        d += step;
        if (p[3] !== null && q[3] !== null) {
          const dt = (p[3] - q[3]) / 1000;
          if (dt > 0 && step / dt > 0.2) move += dt;
        }
      }
    });
  }
  return { dist: Math.round(d), up: Math.round(up), down: Math.round(down), max, min, start, end, move: Math.round(move) };
}

function smooth(e) {
  return e.map((v, i) => {
    if (v === null) return null;
    const w = e.slice(Math.max(0, i - 2), i + 3).filter(x => x !== null).sort((a, b) => a - b);
    return w[w.length >> 1];
  });
}

/** 找出軌跡經過哪些山頂 → [{ peak, d 最近距離, at 時間|null }] */
export function findSummits(segs, peaks) {
  const b = bounds(segs), out = [];
  for (const peak of peaks) {
    let best = null;
    for (const [lat, lng] of [[peak.lat, peak.lng], ...(peak.alt ?? [])]) {
      if (lat < b.s - .004 || lat > b.n + .004 || lng < b.w - .004 || lng > b.e + .004) continue;
      for (const s of segs) for (let i = 1; i < s.length; i++) {
        const p = s[i - 1], q = s[i], r = distToSegment(lat, lng, p[0], p[1], q[0], q[1]);
        if (r.d <= MAYBE && (!best || r.d < best.d))
          best = { peak, d: r.d, at: p[3] !== null && q[3] !== null ? p[3] + (q[3] - p[3]) * r.t : null };
      }
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || a.d - b.d);
}

/** 減少點數（形狀誤差 4 公尺內），存起來才不會太大 */
export function simplify(seg, tol = 4, maxGap = 80) {
  const keep = new Uint8Array(seg.length), stack = [[0, seg.length - 1]];
  keep[0] = keep[seg.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop();
    let far = 0, k = -1;
    for (let i = a + 1; i < b; i++) {
      const r = distToSegment(seg[i][0], seg[i][1], seg[a][0], seg[a][1], seg[b][0], seg[b][1]);
      if (r.d > far) { far = r.d; k = i; }
    }
    if (far > tol) { keep[k] = 1; stack.push([a, k], [k, b]); }
  }
  const out = [seg[0]];
  for (let i = 1; i < seg.length; i++) {
    const last = out[out.length - 1];
    if (keep[i] || dist(last[0], last[1], seg[i][0], seg[i][1]) > maxGap) out.push(seg[i]);
  }
  return out;
}

export function compact(segs) {
  let tol = 4, gap = 80, out;
  do { out = segs.map(s => simplify(s, tol, gap)); tol *= 1.6; gap *= 1.6; }
  while (out.reduce((n, s) => n + s.length, 0) > 6000 && tol < 200);
  return out;
}

// 存檔格式：每段一個字串，數字只記「和前一點差多少」，很省空間
export function encode(seg) {
  let prev = [0, 0, 0, 0];
  return seg.map(p => {
    const v = [Math.round(p[0] * 1e5), Math.round(p[1] * 1e5), p[2] === null ? null : Math.round(p[2]), p[3] === null ? null : Math.round(p[3] / 1000)];
    const s = v.map((x, i) => x === null ? '' : (x - prev[i]).toString(36)).join(',');
    prev = v.map((x, i) => x ?? prev[i]);
    return s;
  }).join(';');
}

export function decode(str) {
  let prev = [0, 0, 0, 0];
  return str.split(';').map(s => {
    const v = s.split(',').map((x, i) => x === '' ? null : parseInt(x, 36) + prev[i]);
    prev = v.map((x, i) => x ?? prev[i]);
    return [v[0] / 1e5, v[1] / 1e5, v[2], v[3] === null ? null : v[3] * 1000];
  });
}

export function toGpx(name, segs) {
  const x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="撥雲見山" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${x(name)}</name>\n` +
    segs.map(s => '<trkseg>\n' + s.map(p => `<trkpt lat="${p[0]}" lon="${p[1]}">${p[2] === null ? '' : `<ele>${p[2]}</ele>`}${p[3] === null ? '' : `<time>${new Date(p[3]).toISOString()}</time>`}</trkpt>`).join('\n') + '\n</trkseg>').join('\n') +
    '\n</trk>\n</gpx>\n';
}
