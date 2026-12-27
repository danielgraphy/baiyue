// 會動的東西都在這裡。規則寫在 DESIGN.md 的「動態」：真的有東西變了才動，一個畫面只有一個吸睛的，
// 只動位置、大小和透明度，而且隨時可以被打斷。手機或電腦開了「減少動態效果」時，全部直接出現。
import { $, calm, isPhone } from './ui.js';
/** 進來的、離開的、在畫面上移動的，各用一種快慢 */
const IN = 'cubic-bezier(.16,1,.3,1)', OUT = 'cubic-bezier(.7,0,.84,0)', MOVE = 'cubic-bezier(.65,0,.35,1)';
const run = (e, from, to, duration, easing, more) => e.animate([from, to], { duration, easing, ...more });
const shift = (x, y = 0) => ({ transform: `translate(${x}, ${y})` }), still = { transform: 'none' };

/* ---------- 換頁 ---------- */
let stop = null; // 還在換的時候又要換，就直接跳到結果
/** how：'in' 往下一層，從右邊進來；'out' 回上一層，往右邊離開；'tab' 換到旁邊的分頁，淡過去；沒給就直接換。
    swap 會把新的一頁放好。舊的一頁整個搬到旁邊陪著動完，所以不管動畫有沒有在跑，新的一頁都已經可以用了。
    map 是手機的地圖頁：那一頁沒有面板，所以動的是整個面板。before 和 after 是換之前、換之後是不是在地圖頁 */
export function turn(how, swap, { before, after } = {}) {
  stop?.();
  if (!how || calm() || document.hidden || (before && after)) return swap();
  const app = $('#app'), panel = $('#panel'), view = $('#view'), ghost = document.createElement('div'), list = [];
  if (!before) {
    const s = getComputedStyle(view), top = view.scrollTop;
    ghost.className = how === 'in' ? 'ghost' : 'ghost over'; ghost.inert = true; ghost.setAttribute('aria-hidden', 'true');
    ghost.style.cssText = `top:${view.offsetTop}px;height:${view.offsetHeight}px;padding:${s.padding};--top:${s.getPropertyValue('--top')}`;
    ghost.append(...view.childNodes); panel.append(ghost); ghost.scrollTop = top;
  }
  if (after) app.classList.add('hold'); // 面板先留著，淡完才收
  swap();
  const back = 'translateX(-24%)', far = shift('100%'), dim = { transform: back, opacity: .5 }, full = { transform: 'none', opacity: 1 }, keep = { fill: 'both' };
  if (how === 'tab' || how === 'jump') list.push(before ? run(panel, { opacity: 0 }, { opacity: 1 }, 160, 'linear') : run(after ? panel : ghost, { opacity: 1 }, { opacity: 0 }, 160, 'linear', keep));
  else if (how === 'in') { panel.classList.toggle('lift', !!before); list.push(run(before ? panel : view, far, still, 320, IN)); if (!before) list.push(run(ghost, full, dim, 320, IN, keep)); }
  else { panel.classList.toggle('lift', !!after); list.push(run(after ? panel : ghost, still, far, 260, MOVE, keep)); if (!after) list.push(run(view, dim, full, 260, MOVE)); }
  const end = stop = () => { if (stop === end) stop = null; app.classList.remove('hold'); panel.classList.remove('lift'); list.forEach(a => a.cancel()); ghost.remove(); };
  Promise.all(list.map(a => a.finished)).then(end, () => {});
}

/* ---------- 同一頁重畫：變的地方接著動，其他不動 ---------- */
const items = root => [...root.querySelectorAll('[data-k], .sheet > *'), ...(root.querySelector('.sheet') ?? root).parentElement === root ? [root.querySelector('.sheet')] : root.children];
function places(root) {
  const at = new Map(), seen = {}, tops = new Map(), topOf = e => { if (!tops.has(e)) tops.set(e, e.getBoundingClientRect().top); return tops.get(e); };
  for (const e of new Set(items(root))) {
    if (!e || e.dataset.k === undefined && e.matches('.sr')) continue;
    const box = e.parentElement === root ? root : e.parentElement, name = e.dataset.k ?? e.tagName + e.id + e.className + (e.tagName === 'H2' ? e.textContent : ''), n = seen[name] = (seen[name] ?? 0) + 1;
    at.set(name + '/' + n, { e, y: topOf(e) - topOf(box) + (box === root ? root.scrollTop : 0) }); // 和外面那一層比，才不會大的在動、裡面的又再動一次
  }
  return at;
}
/** 重畫之前，記下現在的樣子 */
export function look(root) {
  if (calm()) return null;
  return { at: places(root), fogs: [...root.querySelectorAll('.cover .scene:not(.on) ellipse')].map(e => +e.getAttribute('opacity')), bars: [...root.querySelectorAll('.bar i')].map(i => i.style.getPropertyValue('--v')), segs: segs(root), ticks: new Set([...root.querySelectorAll('input[type=checkbox][id]')].filter(i => i.checked !== i.defaultChecked).map(i => i.id)) };
}
const segs = root => new Map([...root.querySelectorAll('.seg')].map(s => [s.getAttribute('aria-label'), +s.style.getPropertyValue('--k')]));
/** 重畫之後，從剛才的樣子接著動 */
export function follow(root, was) {
  if (!was) return;
  const now = places(root), had = [...was.at.values()].some(o => o.e.dataset.k !== undefined), fresh = []; let moved = false, room = 0;
  for (const [k, { e, y }] of now) {
    const old = was.at.get(k), d = old && Math.min(old.y - y, 240); // 從下面補上來的，最多從 240 的地方開始，不然收起一大塊的時候會空白一下
    if (!old) fresh.push(e); else if (Math.abs(d) > 1) { run(e, shift(0, d + 'px'), still, 250, MOVE); moved = true; if (d < 0) room = 120; }
  }
  // 新的東西：清單裡的直接落下來；整塊的等下面的讓開了再出現，才不會疊在一起
  for (const e of fresh.slice(0, 8)) if (e.dataset.k !== undefined) { if (had) run(e, { transform: 'translateY(-8px)', opacity: 0 }, { transform: 'none', opacity: 1 }, 200, IN); } else if (moved) run(e, { opacity: 0 }, { opacity: 1 }, 150, 'linear', { delay: room, fill: 'backwards' });
  [...root.querySelectorAll('.bar i')].forEach((i, n) => { const v = i.style.getPropertyValue('--v'), o = was.bars[n]; if (o !== undefined && o !== v) run(i, { transform: `translateX(${(o - 1) * 100}%)` }, { transform: `translateX(${(v - 1) * 100}%)` }, 300, IN); });
  [...root.querySelectorAll('.cover .scene:not(.on) ellipse')].forEach((e, n) => { const v = +e.getAttribute('opacity'), o = was.fogs[n]; if (o !== undefined && Math.abs(o - v) > .001) run(e, { opacity: o }, { opacity: v }, 500, 'linear'); }); // 出發前的事做好一樣，霧就散一點
  for (const id of was.ticks) { const t = document.getElementById(id); if (t) run(t, { transform: 'scale(.8)' }, still, 180, IN); }
  slideSegs(root, was);
}
/** 分段按鈕：底色滑到新的那一格。回傳往右（1）還是往左（-1），沒變是 0 */
export function slideSegs(root, was) {
  let way = 0; if (!was) return way;
  for (const s of root.querySelectorAll('.seg')) {
    const k = +s.style.getPropertyValue('--k'), o = was.segs.get(s.getAttribute('aria-label')); if (o === undefined || o === k) continue; way = Math.sign(k - o);
    run(s.querySelector('i'), shift(o * 100 + '%'), shift(k * 100 + '%'), 250, MOVE);
    for (const [b, c] of [[s.querySelectorAll('button')[k], o], [s.querySelectorAll('button')[o], k]]) run(b, { color: getComputedStyle(s.querySelectorAll('button')[c]).color }, { color: getComputedStyle(b).color }, 200, 'linear');
  }
  return way;
}
/** 換了一批內容：紙不動，上面的東西從那個方向淡進來一點點 */
export const arrive = (sheet, way) => { if (sheet && way && !calm()) for (const e of [...sheet.children].slice(0, 12)) run(e, { transform: `translateX(${way * 20}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }, 220, IN); };
/** 讀好了：從灰色的版面淡成真的內容 */
export const appear = e => { if (!calm()) run(e, { opacity: .3 }, { opacity: 1 }, 200, 'linear'); };
/** 從下面浮上來的小卡片 */
export const rise = e => { if (!calm()) run(e, { transform: 'translateY(20px)', opacity: 0 }, { transform: 'none', opacity: 1 }, 220, IN); };
/** 最上面那一條出現或收起來，下面的內容跟著滑，不要跳一下 */
export function push(e, dy) { if (dy && !calm()) run(e, shift(0, -dy + 'px'), still, 200, MOVE); }

/* ---------- 主選單：深色的底滑到現在這一頁 ---------- */
export function pill(tabs) {
  const b = tabs.querySelector('[aria-current=page]'), r = b?.getBoundingClientRect(); if (!r?.width) return;
  const i = b.querySelector('.i').getBoundingClientRect(), k = b.offsetWidth / r.width; // 按鈕可能還縮著，換算回原來的大小
  tabs.querySelector('i').style.transform = `translate(${(b.offsetLeft + (i.left - r.left) * k).toFixed(1)}px, ${(b.offsetTop + (i.top - r.top) * k).toFixed(1)}px)`; if (!tabs.classList.contains('ready')) requestAnimationFrame(() => requestAnimationFrame(() => tabs.classList.add('ready'))); // 第一次直接就位，不用滑
}

/* ---------- 按下去的水波：從手指碰到的地方散開 ---------- */
const WET = 'button.solid, .btn, .tiles button, .trip, .year, .dropzone';
export function ripple(e) {
  const b = e.target.closest?.(WET); if (!b || b.disabled || calm()) return;
  const r = b.getBoundingClientRect(), [x, y] = e.detail ? [e.clientX - r.left, e.clientY - r.top] : [r.width / 2, r.height / 2], d = 2 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)), dot = document.createElement('i'); // 用鍵盤按的從中間開始
  dot.className = 'rip'; dot.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px`; b.append(dot);
  run(dot, { transform: 'scale(0)', opacity: .24 }, { transform: 'scale(1)', opacity: 0 }, 500, IN).finished.finally(() => dot.remove());
}

/* ---------- 遠近：往下捲的時候，遠的山動得慢，近的山動得快 ---------- */
let deep = [];
export function depth(root) { deep = calm() ? [] : [...root.querySelectorAll('[data-deep]')].map(e => [e, +e.dataset.deep * (isPhone() ? .5 : 1)]); slip(root); }
let due = false;
export function slip(root) {
  if (due || !deep.length) return; due = true;
  requestAnimationFrame(() => { due = false; const d = Math.min(root.scrollTop, 500); for (const [e, k] of deep) e.style.transform = d ? `translate3d(0, ${(d * k).toFixed(1)}px, 0)` : ''; });
}

/* ---------- 撥開雲霧：還沒登的山，手指或滑鼠撥過的地方霧會散開，過一會兒再合起來 ---------- */
const PUFFS = [[.18, .5, .5, .17, .9], [.85, .56, .52, .16, 1], [.45, .69, .62, .15, 1], [.28, .82, .6, .12, .92], [.92, .88, .46, .12, .85]]; // 左右、上下、多寬、多高、多濃
export function fog(cover) {
  const svg = cover?.querySelector('.scene:not(.on)'); if (!svg || calm()) return;
  const W = 200, H = Math.round(W * cover.clientHeight / cover.clientWidth) || 170, R = 38, LAST = 2800; // 霧本來就糊糊的，畫小張再放大就好，手機才不會累
  const sheet = (w, h, draw) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); draw(g); return c; };
  const blob = (g, stops) => { const s = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [o, a] of stops) s.addColorStop(o, `rgba(255,255,255,${a})`); g.fillStyle = s; g.fillRect(-1, -1, 2, 2); };
  const full = sheet(W, H, g => { for (const [x, y, w, h, a] of PUFFS) { g.save(); g.translate(x * W, y * H); g.scale(w * W, h * H); blob(g, [[0, a], [.45, .72 * a], [1, 0]]); g.restore(); } });
  const dab = sheet(2 * R, 2 * R, g => { g.translate(R, R); g.scale(R, R); blob(g, [[0, .7], [.5, .45], [1, 0]]); }); // 手指一次撥開的大小
  const c = sheet(W, H, g => g.drawImage(full, 0, 0)), g = c.getContext('2d'); c.className = 'fog'; svg.after(c); svg.classList.add('bare'); // 山景裡原本畫的霧先收起來，換成這一張撥得動的
  let spots = [], last = null, on = false;
  const paint = now => { // 每次都從整片霧重新畫起，再把撥過的地方挖掉。越早撥的，合起來得越多
    if (!c.isConnected) return; spots = spots.filter(s => now - s.t < LAST).slice(-120);
    g.globalAlpha = 1; g.globalCompositeOperation = 'copy'; g.drawImage(full, 0, 0); g.globalCompositeOperation = 'destination-out';
    for (const s of spots) { const k = Math.min(1, 1 - (now - s.t - 500) / (LAST - 500)); g.globalAlpha = k * k * (3 - 2 * k); g.drawImage(dab, s.x - R, s.y - R); }
    on = spots.length > 0; if (on) requestAnimationFrame(paint);
  };
  const wipe = e => {
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H, [px, py] = last && e.type !== 'pointerdown' ? last : [x - 7, y], far = Math.hypot(x - px, y - py), n = Math.min(40, Math.floor(far / 7)); if (!n) return;
    for (let i = 1; i <= n; i++) spots.push({ x: px + (x - px) * i / n, y: py + (y - py) * i / n, t: performance.now() });
    last = [x, y]; if (!on) { on = true; requestAnimationFrame(paint); }
  };
  for (const t of ['pointerdown', 'pointermove']) cover.addEventListener(t, wipe);
  for (const t of ['pointerleave', 'pointercancel']) cover.addEventListener(t, () => { last = null; });
}

/* ---------- 數字 ---------- */
/** 數字先亂跳再停在答案，由左到右停。from 是什麼時候開始的，重畫之後才能接著跳。每個字的寬度固定，旁邊的字不會抖 */
let rest = null; // 還在跳的數字，要馬上停時叫它
export function scramble(e, from, ms = 600) {
  const text = e?.textContent, end = from + ms; if (!e || calm() || Date.now() >= end) return;
  const node = e.firstChild, range = document.createRange(), wide = [...text].map((_, i) => { range.setStart(node, i); range.setEnd(node, i + 1); return range.getBoundingClientRect().width; });
  const real = Object.assign(document.createElement('span'), { className: 'sr', textContent: text }), show = document.createElement('span'); show.setAttribute('aria-hidden', 'true'); // 報讀軟體只會聽到真的數字
  show.append(...[...text].map((ch, i) => { const s = document.createElement('span'); s.textContent = ch; s.style.cssText = `display:inline-block;width:${wide[i]}px;text-align:center`; return s; })); e.replaceChildren(real, show);
  let on = true; rest = () => { on = false; e.textContent = text; };
  const step = () => {
    if (!e.isConnected || !on) return; const k = (Date.now() - from) / ms; if (k >= 1) return rest();
    [...show.children].forEach((s, i) => { if (/\d/.test(text[i])) s.textContent = k > (i + 1) / text.length ? text[i] : Math.random() * 10 | 0; }); setTimeout(step, 45);
  };
  step();
}
/** 從舊的數字數到新的 */
export function count(e, a, b, ms = 500) {
  if (!e || a === b || calm()) return; const t0 = performance.now();
  const step = t => { if (!e.isConnected) return; const k = Math.min(1, (t - t0) / ms); e.textContent = Math.round(a + (b - a) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
  e.textContent = a; requestAnimationFrame(step);
}

/* ---------- 其他 ---------- */
/** 照片從縮圖的位置放大。換上一張、下一張時從旁邊滑進來 */
export function grow(img, from, way) {
  if (calm()) return;
  if (way) return run(img, { transform: `translateX(${way * 40}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }, 200, IN);
  const r = img.getBoundingClientRect(); if (!from || !r.width) return;
  run(img, { transform: `translate(${from.left + from.width / 2 - r.left - r.width / 2}px, ${from.top + from.height / 2 - r.top - r.height / 2}px) scale(${from.width / r.width})`, opacity: .3 }, { transform: 'none', opacity: 1 }, 280, IN);
}
/** 馬上播完，不想看的人碰一下就跳過 */
export function skip(root) { rest?.(); root?.getAnimations({ subtree: true }).forEach(a => { if (a.effect.getComputedTiming().iterations !== Infinity) a.finish(); }); }
