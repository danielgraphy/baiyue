// 各個畫面共用的小工具與畫面狀態。
import { PEAKS } from './peaks.js';
import { ICONS } from './icons.js';
import { decode } from './gpx.js';

export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const km = m => (m / 1000).toFixed(m < 1e5 ? 1 : 0);
export const hours = s => { const m = Math.round(s / 60); return m < 60 ? `${m} 分` : `${Math.floor(m / 60)} 時 ${m % 60} 分`; };
export const today = () => new Intl.DateTimeFormat('sv-SE').format(new Date());
export const slash = d => d.replace(/-/g, '/');
export const pad = n => String(n).padStart(2, '0');
export const byId = new Map(PEAKS.map(p => [p.id, p]));
/** 標題字型裡沒有「刣」和「囒」。山名有這兩個字時整個改用黑體，才不會一個名字兩種字 */
export const odd = name => /[刣囒]/.test(name);
export const SERIF = '"Peak Serif", "Noto Serif TC", "Songti TC", serif', SANS = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
export const isPhone = () => matchMedia('(max-width: 820px)').matches;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const remember = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('baiyue.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('baiyue.' + k, JSON.stringify(v)); } catch { /* 無痕模式 */ } },
};

/** 現在在看什麼。tab：home、map（手機才有）、peaks、log、prep */
export const ui = {
  tab: 'home', peak: null, track: null, peek: null, sum: null,
  kind: remember.get('kind', 'big'), show: 'all', sort: 'no', q: '',
  log: 'cal', year: null, month: null, day: null,
  prep: remember.get('prep', 'gear'), edit: false, gear: null,
  guard: { title: '', team: '', phone: '', go: '', back: '', alarm: '', plan: '', track: '', ...remember.get('guard', {}) }, pos: null,
  shots: [], photoFor: '', confirm: null, fresh: null,
};

let timer;
export function toast(msg, ms = 3600) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(timer); timer = setTimeout(() => t.classList.remove('show'), ms); }

/** 路線縮圖：把軌跡畫成一條小小的線 */
const glyphs = new Map();
export function routeGlyph(t) {
  if (!glyphs.has(t.id)) {
    const segs = t.segs.map(decode), all = segs.flat(), k = Math.cos(all[0][0] * Math.PI / 180);
    const xs = all.map(p => p[1] * k), ys = all.map(p => -p[0]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, z = 40 / Math.max(w, h, 1e-6);
    const at = p => `${(32 + (p[1] * k - x0 - w / 2) * z).toFixed(1)} ${(32 + (-p[0] - y0 - h / 2) * z).toFixed(1)}`, step = Math.max(1, Math.floor(all.length / 90));
    glyphs.set(t.id, `<svg class="glyph" viewBox="0 0 64 64" aria-hidden="true"><path d="${segs.map(s => 'M' + s.filter((_, i) => i % step === 0 || i === s.length - 1).map(at).join('L')).join('')}"/></svg>`);
  }
  return glyphs.get(t.id);
}
