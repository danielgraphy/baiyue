// 距離計算、地形高度圖（DEM）讀取。
// 高度圖來源：AWS Open Data「Terrain Tiles」，每格約 70 公尺，切成 1024×1024 小塊，用到才下載。
export const BOXES = {"main": {"n": 25.35023146, "w": 119.34997559, "s": 21.85002748, "e": 122.07939148, "width": 3975, "height": 5564, "chunks": ["0_0", "2_0", "3_0", "1_1", "2_1", "3_1", "0_2", "1_2", "2_2", "3_2", "0_3", "1_3", "2_3", "3_3", "1_4", "2_4", "3_4", "1_5", "2_5", "3_5"]}, "matsu": {"n": 26.28048661, "w": 119.85946655, "s": 26.10057135, "e": 120.02975464, "width": 248, "height": 292}, "kinmen": {"n": 24.54025254, "w": 118.17993164, "s": 24.3602331, "e": 118.49990845, "width": 466, "height": 288}};

const R = 6371008.8, rad = Math.PI / 180;

/** 兩點距離（公尺） */
export function dist(aLat, aLng, bLat, bLng) {
  const s1 = Math.sin((bLat - aLat) * rad / 2), s2 = Math.sin((bLng - aLng) * rad / 2);
  const h = s1 * s1 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * s2 * s2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 點 P 到線段 AB 的最短距離（公尺）與所在比例 t（0=A，1=B） */
export function distToSegment(pLat, pLng, aLat, aLng, bLat, bLng) {
  const kx = 111320 * Math.cos(pLat * rad), ky = 110900;
  const ax = (aLng - pLng) * kx, ay = (aLat - pLat) * ky;
  const dx = (bLng - aLng) * kx, dy = (bLat - aLat) * ky;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  return { d: Math.hypot(ax + dx * t, ay + dy * t), t };
}

const mercY = lat => Math.asinh(Math.tan(lat * rad));
const M = BOXES.main, SIZE = 1024;
const top = mercY(M.n), bottom = mercY(M.s);
const px = lng => (lng - M.w) / (M.e - M.w) * M.width - 0.5;
const py = lat => (top - mercY(lat)) / (top - bottom) * M.height - 0.5;
const has = new Set(M.chunks), chunks = new Map();

export const inDem = (lat, lng) => lat < M.n && lat > M.s && lng > M.w && lng < M.e;

function loadChunk(key) {
  if (!has.has(key)) return Promise.resolve();
  if (!chunks.has(key)) {
    const job = (async () => {
      const img = new Image();
      img.src = new URL(`../assets/dem/${key}.png`, import.meta.url).href;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const out = new Uint16Array(c.width * c.height);
      for (let i = 0; i < out.length; i++) out[i] = ((d[i * 4] << 8) | d[i * 4 + 1]) * 4;
      job.data = { w: c.width, out };
    })();
    job.catch(() => chunks.delete(key)); // 失敗了下次可以重試
    chunks.set(key, job);
  }
  return chunks.get(key);
}

/** 先載入某個範圍需要的高度圖，之後才能用 heightAt() */
export async function loadDem(s, w, n, e) {
  const jobs = [], c = v => Math.floor(v / SIZE);
  for (let x = c(px(w) - 2); x <= c(px(e) + 2); x++)
    for (let y = c(py(n) - 2); y <= c(py(s) + 2); y++) jobs.push(loadChunk(`${x}_${y}`));
  await Promise.all(jobs);
}

function cell(x, y) {
  const d = chunks.get(`${Math.floor(x / SIZE)}_${Math.floor(y / SIZE)}`)?.data;
  return d ? d.out[(y % SIZE) * d.w + (x % SIZE)] : 0;
}

const cubic = (a, b, c, d, t) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** 某點的地形高度（公尺），需先 loadDem */
export function heightAt(lat, lng) {
  if (!inDem(lat, lng)) return 0;
  const x = px(lng), y = py(lat), ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, r = [];
  for (let j = -1; j < 3; j++)
    r.push(cubic(cell(ix - 1, iy + j), cell(ix, iy + j), cell(ix + 1, iy + j), cell(ix + 2, iy + j), fx));
  return Math.max(0, cubic(...r, fy));
}
