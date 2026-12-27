// 把每座山真實的稜線畫成山景。還沒登的藏在雲霧裡，登過的雲散開、太陽出來。
import { RIDGES } from './ridges.js';
const A = Array.from({ length: 92 }, (_, i) => String.fromCharCode(i + 35)).filter(c => !"'\\`".includes(c)).join(''), V = Object.fromEntries([...A].map((c, i) => [c, i])), N = A.length;
const cache = new Map();
/** 四層稜線，每層是從左到右的高度（山頂 = 0，往下為正，單位是寬 400 的畫布像素） */
export function ridge(id) {
  if (!cache.has(id)) {
    const s = RIDGES[id]; let i = 0; const two = () => V[s[i++]] * N + V[s[i++]];
    cache.set(id, [49, 73, 49, 49].map(n => { const lo = two() - 200, rg = two(); return Array.from({ length: n }, () => lo + V[s[i++]] / (N - 1) * rg); }));
  }
  return cache.get(id);
}
const f1 = n => +n.toFixed(1);
const area = (ys, top, H, step = 1) => { const w = 400 / (ys.length - 1); let d = `M0 ${H}`; for (let i = 0; i < ys.length; i += step) d += `L${f1(i * w)} ${f1(ys[i] + top)}`; return d + `V${H}Z`; };

const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const sunX = main => avg(main.slice(12, 28)) > avg(main.slice(45, 61)) ? 118 : 282; // 太陽放在稜線比較低的那一側
const sunY = (far, main, x) => Math.min(main[Math.round(x / 400 * 72)], far[Math.round(x / 400 * 48)]);

/** 清單用的小圖 */
const minis = new Map();
export function mini(id, on) {
  const k = id + on;
  if (!minis.has(k)) {
    const [far, main, mid] = ridge(id), x = sunX(main) < 200 ? 142 : 258;
    minis.set(k, `<svg class="mini${on ? ' on' : ''}" viewBox="75 -62 250 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${on ? `<circle cx="${x}" cy="${f1(Math.max(-34, sunY(far, main, x) - 10))}" r="24"/>` : ''}<path class="l1" d="${area(far, 0, 250, 3)}"/><path class="l2" d="${area(main, 0, 250, 2)}"/><path class="l3" d="${area(mid, 22, 250, 3)}"/></svg>`);
  }
  return minis.get(k);
}
/** 深綠色標題後面若隱若現的稜線 */
export function crest(id) {
  const [far, main] = ridge(id);
  return `<svg class="crest" viewBox="0 0 400 150" preserveAspectRatio="none" aria-hidden="true"><path d="${area(far, 14, 150)}"/><path d="${area(main, 30, 150)}"/></svg>`;
}

/** 大圖。top：山頂離上緣多遠；H：畫布高；box：要露出哪一塊；sun：指定太陽的左右位置；fog：還沒登的山，霧有多濃（0 到 1）；
    layers：分成遠、中、近三張疊起來，捲動時才能各動各的 */
export function scene(id, on, { top = 120, H = 340, box = `0 0 400 ${H}`, sun, fog = 1, layers } = {}) {
  const [far, main, mid, near] = ridge(id), x = sun ?? sunX(main), sy = f1(sunY(far, main, x) + top - 8), s = on ? 'on' : 'off';
  const puff = (cx, cy, rx, ry, o) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#puff)" opacity="${o}"/>`;
  const svg = (inner, more = '') => `<svg class="scene${on ? ' on' : ''}" viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"${more}>${inner}</svg>`, sky = layers ? 120 : 0; // 天空多畫一段，往下移的時候上面才不會空掉
  const back = `<rect y="${-sky}" width="400" height="${H + sky}" fill="url(#sky-${s})"/>
    ${on ? `<g class="sunup"><circle cx="${x}" cy="${sy}" r="92" fill="url(#glow)"/><circle cx="${x}" cy="${sy}" r="25" fill="url(#sun)"/></g>` : ''}`;
  const hills = `<path fill="url(#a1-${s})" d="${area(far, top, H)}"/><path fill="url(#a2-${s})" d="${area(main, top, H)}"/>
    ${on ? puff(90, top + 92, 170, 20, .5) + puff(330, top + 76, 130, 15, .45) : puff(70, top + 20, 190, 40, .85 * fog) + puff(330, top + 46, 200, 38, .95 * fog) + puff(170, top + 88, 240, 36, .95 * fog)}`;
  const front = `<path fill="url(#a3-${s})" d="${area(mid, top, H)}"/>
    ${on ? puff(300, top + 140, 180, 18, .32) : puff(110, top + 132, 230, 30, .85 * fog) + puff(360, top + 150, 180, 28, .8 * fog)}
    <path fill="url(#a4-${s})" d="${area(near, top, H)}"/>`;
  return layers ? svg(back, ' data-deep=".3"') + svg(hills, ' data-deep=".16"') + svg(front) : svg(back + hills + front);
}
const grad = (id, stops, extra = 'x2="0" y2="1"') => `<linearGradient id="${id}" ${extra}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
const DEFS = [
  grad('sky-on', [[0, '#f7eedb'], [.42, '#f9e0bb'], [.7, '#fbeed9']]), grad('sky-off', [[0, '#e4e9e2'], [.6, '#f4f4ee']]),
  grad('a1-on', [[0, '#a7b69d'], [.6, '#d3d5b8']]), grad('a1-off', [[0, '#cfd8cf'], [.6, '#e6eae2']]),
  grad('a2-on', [[0, '#5d7d63'], [.75, '#a3b390']]), grad('a2-off', [[0, '#a5b5a8'], [.75, '#d5dcd2']]),
  grad('a3-on', [[0, '#3f5f49'], [.9, '#6d8a69']]), grad('a3-off', [[0, '#7f9486'], [.9, '#aebcaf']]),
  grad('a4-on', [[0, '#2a4433'], [.8, '#1d3125']]), grad('a4-off', [[0, '#4c6354'], [.8, '#34493c']]),
  grad('sun', [[0, '#fdc57b'], [1, '#f3934a']]),
  '<radialGradient id="glow"><stop stop-color="#ffc27a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd9a4" stop-opacity="0"/></radialGradient>',
  '<radialGradient id="puff"><stop stop-color="#fff"/><stop offset=".45" stop-color="#fff" stop-opacity=".72"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>',
].join('');
/** 所有山景共用的漸層，頁面載入時放一次 */
export function sceneDefs() {
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${DEFS}</defs></svg>`);
}
/** 獨立的圖檔，用來畫進年度海報和計畫書 */
export const sceneFile = (id, opt, on = true) => new Blob([scene(id, on, opt).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${opt.w}" height="${opt.h}" `).replace('>', `><defs>${DEFS}</defs>`)], { type: 'image/svg+xml' });
