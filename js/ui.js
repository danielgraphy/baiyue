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
/** 2027-01-15 → 1/15（五）；short 是 1/15 */
export const md = (d, short) => new Intl.DateTimeFormat('zh-TW', { timeZone: 'UTC', month: 'numeric', day: 'numeric', ...(short ? {} : { weekday: 'short' }) }).format(Date.parse(d + 'T00:00Z'));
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

/** 現在在看什麼。tab：home、map（手機才有）、peaks、log、prep；plan 是計畫的編號，'new' 是正在開新的 */
export const ui = {
  tab: 'home', peak: null, track: null, plan: null, peek: null, sum: null,
  kind: remember.get('kind', 'big'), show: 'all', sort: 'no', q: '',
  log: 'cal', year: null, month: null, day: null,
  prep: remember.get('prep', 'plan') === 'gear' ? 'gear' : 'plan', edit: false,
  part: 'time', rule: null, setup: false, pos: null, // 計畫頁：看哪一段、有沒有打開設定、留守用的目前位置
  edits: new Map(), // 剛改好、還在存的清單和計畫
  shots: [], photoFor: '', confirm: null, fresh: null,
  busy: false, expired: false, // 正在和帳號或 NAS 對資料；登入過期了
};

let timer;
export function toast(msg, ms = 3600) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(timer); timer = setTimeout(() => t.classList.remove('show'), ms); }

/* ---------- 每個畫面都會用到的小零件 ---------- */
/** 分段按鈕。<i> 是現在這一格的底色，換格的時候會滑過去（motion.js） */
export const seg = (act, on, o, label) => `<div class="seg" role="group" aria-label="${label}" style="--n:${Object.keys(o).length};--k:${Object.keys(o).indexOf(on)}"><i></i>${Object.entries(o).map(([k, v]) => `<button data-act="${act}" data-v="${k}" aria-pressed="${k === on}">${v}</button>`).join('')}</div>`;
export const bar = v => `<span class="bar"><i style="--v:${v.toFixed(3)}"></i></span>`;
export const trio = l => `<dl class="trio">${l.map(([t, v, u]) => `<div><dt>${t}</dt><dd>${v}</dd><dd class="u">${u}</dd></div>`).join('')}</dl>`;
export const delBtn = (kind, id, text = '刪除') => `<button class="del" data-act="del" data-kind="${kind}" data-id="${esc(id)}">${ui.confirm === id ? '再按一次確定刪除' : text}</button>`;
export const nav = (map = true) => `<div class="nav"><button class="round" data-act="back" aria-label="返回">${icon('arrow-left')}</button>${map ? `<button class="round phone" data-act="showmap" aria-label="在地圖上看">${icon('map')}</button>` : ''}</div>`;
export const opts = (o, on) => (Array.isArray(o) ? o : Object.entries(o)).map(([k, v]) => `<option value="${k}"${String(k) === String(on) ? ' selected' : ''}>${v}</option>`).join('');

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
