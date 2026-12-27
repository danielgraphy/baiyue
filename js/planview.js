// 登山計畫的畫面：計畫清單、每一站的時間、倒數清單、計畫書。按下去會怎樣，寫在 app.js。
import { PEAKS } from './peaks.js';
import { state, hosted } from './store.js';
import { course, schedule, todos, clock, hm, daysTo, PACES, RESTS, NEEDS, myPace, oneWay, paceOf, paceText, restOf, legText, legLine, howTimed } from './plan.js';
import { tableNow } from './pace.js';
import { when } from './guardlink.js';
import { scene, mini } from './scene.js';
import { ui, esc, fmt, km, today, byId, icon, nav, seg, bar, trio, delBtn, opts, routeGlyph, md } from './ui.js';

/** 剛改好、還在存的版本優先 */
export const planNow = id => ui.edits.get(id) ?? state.lists.get(id);
const plans = () => [...state.lists.values()].filter(v => v.kind === 'plan').map(v => planNow(v.id)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.created - b.created);
/** 還沒走完的計畫，最近的排前面 */
export const coming = () => plans().filter(p => schedule(p).last >= today());

/** 計畫的小圖：有目標山就畫那座山，不然畫路線。還沒走的路線不用暖色 */
export const badge = p => { const k = byId.get(p.peak); return k ? mini(k.id, ui.sum.done.has(k.id)) : p.route ? routeGlyph({ id: p.id, segs: [p.route] }).replace('"glyph"', '"glyph todo"') : `<span class="glyph blank">${icon('signpost')}</span>`; };
const span = s => s.days.length > 1 ? `${s.days.length} 天 ${s.days.length - 1} 夜` : '一天走完';
const twins = new Set(PEAKS.map(k => k.name).filter((n, i, a) => a.indexOf(n) !== i));
/** 有兩座石門山、兩座大凍山，加上海拔才分得出來 */
export const fullName = k => twins.has(k.name) ? `${k.name}（${fmt(k.ele)} 公尺）` : k.name;
function row(p) {
  const s = schedule(p), n = daysTo(today(), p.date);
  return `<li><button data-plan="${esc(p.id)}">${badge(p)}<span class="nm">${esc(p.title)}<small>${md(p.date)}，${span(s)}</small></span><span class="el">${n > 0 ? `<b>${n}</b><small>天後</small>` : `<small>${s.last < today() ? '走完了' : '進行中'}</small>`}</span></button></li>`;
}

/* ---------- 首頁：下一趟 ---------- */
/** 這件事什麼時候要做 → [樣式, 文字] */
function due(t) {
  if (t.on) return ['ok', '做好了'];
  if (t.wait) return ['', '申請之後'];
  if (t.last && t.last < today()) return ['bad', '已經截止'];
  if (['go', 'safe', 'gpx'].includes(t.key)) return ['', t.by === today() ? '今天' : md(t.by, true)];
  if (t.by <= today()) return ['now', t.last ? `最晚 ${md(t.last, true)}` : '現在就做'];
  return ['', `${md(t.by, true)} 前`];
}
export function tripCard() {
  const p = coming()[0];
  if (!p) { // 剛走完：提醒把 GPX 傳上來
    const old = plans().reverse().find(p => { const n = daysTo(schedule(p).last, today()); return n > 0 && n <= 14 && !p.done?.gpx; });
    return old ? `<button class="trip" data-act="pick">${icon('upload')}<span class="nm">${esc(old.title)}走完了嗎？<small>上傳 GPX，讓雲散開</small></span>${icon('chevron-right')}</button>` : '';
  }
  const n = daysTo(today(), p.date), next = todos(p, schedule(p)).find(t => !t.on);
  return `<button class="trip" data-plan="${esc(p.id)}"><span class="days">${n > 0 ? `<b>${n}</b>天後` : n === 0 ? '今天' : '進行中'}</span><span class="nm">${esc(p.title)}<small>${next ? `${due(next)[1]}：${esc(next.name)}` : '都準備好了，路上小心！'}</small></span>${icon('chevron-right')}</button>`;
}

/* ---------- 行前 → 登山計畫 ---------- */
export function planList() {
  const all = plans(), now = coming(), old = all.filter(p => !now.includes(p)).reverse(), p = now[0], n = p && daysTo(today(), p.date);
  return [p ? `<h1>${n > 0 ? `還有 <b>${n}</b> 天` : n === 0 ? '今天出發' : '還在山上'}</h1><p>${esc(p.title)}</p>` : '<h1>排好時間<br>再上山</h1>',
    (all.length ? `<ul class="list plans">${now.map(row).join('')}</ul><button class="wide solid" data-act="newplan">${icon('plus')}排新的行程</button>${old.length ? `<h2>走過的計畫</h2><ul class="list plans">${old.map(row).join('')}</ul>` : ''}`
      : `<p>選一條路線，就會算出每一站幾點到、天黑前走不走得完，列出出發前要做的事，再做成一份計畫書，也可以傳給家人。</p>${starters()}`) + tableCard()];
}
/** 步程表：地圖上寫好的時間 */
function tableCard() {
  const T = tableNow();
  return `<div class="quiet" id="walktable"><h2>${T ? `照${esc(T.name)}時間排` : '照地圖上的時間排'}</h2>${T
    ? `<p>這份步程表有 ${fmt(T.count)} 段。路線經過的，就用它的時間；沒寫到的，才用公式估。</p><div class="row"><button data-act="walkpick">換一份</button><button data-act="walkget">下載來改</button>${delBtn('lists', 'walk', '移除')}</div>`
    : `<p>有步程表的話，每一段會照地圖上寫的時間排，例如上河文化的步程。那些數字有著作權，網站裡不能附，要自己匯入。沒有的話，時間用公式估。</p><div class="row"><button data-act="walkpick">匯入步程表</button></div>`}</div>`;
}
/** 開始排行程的幾種方法 */
function starters() {
  const tracks = [...state.tracks.values()].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return `<button class="dropzone" data-act="planpick">${icon('upload')}<b>用 GPX 排時間</b><span>算得最準，也會認出路上的山屋和山頂</span></button>
    <form id="bypeak" class="card"><h2>沒有 GPX</h2><label for="n-peak">要登哪座山</label><input id="n-peak" list="peaknames" required autocomplete="off" placeholder="打山名，例如 合歡北峰" value="${byId.has(ui.aim) ? fullName(byId.get(ui.aim)) : ''}"><datalist id="peaknames">${PEAKS.map(p => `<option value="${fullName(p)}">`).join('')}</datalist>
      <div class="two"><div><label for="n-km">單程幾公里</label><input id="n-km" type="number" inputmode="decimal" min="0.1" max="60" step="0.1" required></div><div><label for="n-base">登山口海拔幾公尺</label><input id="n-base" type="number" inputmode="numeric" min="0" max="3900" step="1" required></div></div>
      <p class="hint">健行筆記或登山口的告示牌查得到。</p><p class="error" id="n-err" role="alert"></p><button class="wide">排時間</button></form>
    ${tracks.length ? `<form id="bytrack" class="card"><h2>再走一次走過的路</h2><label for="n-track">軌跡</label><select id="n-track">${tracks.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select><button class="wide">排時間</button></form>` : ''}
    <div class="quiet"><h2>只想留話給家人</h2><p>不算路線，自己填出發和下山的時間，一樣能傳給留守人。</p><div class="row"><button data-act="planfree">自己填時間</button></div></div>`;
}
export const newPlanView = () => `<header class="top slim">${nav(false)}<h1>排新的行程</h1></header><div class="sheet">${starters()}</div>`;

/* ---------- 一份計畫 ---------- */
export function planView(p) {
  const s = schedule(p), c = course(p), k = byId.get(p.peak), n = daysTo(today(), p.date), list = todos(p, s).filter(t => t.by < p.date), done = k && ui.sum.done.has(k.id);
  // 還沒登過的山藏在霧裡；出發前的事每做好一樣，霧就散一點
  const fog = list.length ? 1 - .75 * list.filter(t => t.on).length / list.length : 1;
  return `<header class="cover${k ? '' : ' plain'}">${k ? scene(k.id, done, { top: 190, H: 380, fog }) : p.route ? routeGlyph({ id: p.id, segs: [p.route] }) : ''}${nav(!!c?.map)}
      <h1 class="own">${esc(p.title)}</h1><p>${n > 1 ? `<b>${n}</b> 天後出發` : n === 1 ? '明天出發' : n === 0 ? '今天出發' : s.last >= today() ? '行程進行中' : `${md(p.date)} 走過了`}</p></header>
    <div class="sheet">${seg('part', ui.part, { time: '時間', todo: '倒數', book: '計畫書' }, '計畫')}${({ time: timePart, todo: todoPart, book: bookPart })[ui.part](p, s, c)}</div>`;
}

/* 時間 */
const live = 'data-live'; // 這種欄位的內容跟著計畫走，重畫時不用保留舊的
function setup(p, c, name) {
  const list = PACES.map(o => [...o]), mine = c && myPace([...state.tracks.values()]), own = mine && Math.round(mine.v * 100) / 100, pace = paceOf(p), at = v => list.find(o => o[0] === v) ?? list[list.push([v, '']) - 1];
  at(pace); if (own) at(own)[1] = '我以前的速度'; list.sort((a, b) => a[0] - b[0]);
  return `<div class="card" id="setup"><label for="p-title">名稱</label><input id="p-title" ${live} maxlength="60" value="${esc(p.title)}">
    <label for="p-date">出發日期</label><input id="p-date" ${live} type="date" value="${esc(p.date)}">
    ${c ? `<label for="p-pace">走路速度</label><select id="p-pace" ${live}>${opts(list.map(([v, t]) => [v, paceText(v, name) + (t && `，${t}`)]), pace)}</select>
    <label for="p-brk">路上休息</label><select id="p-brk" ${live}>${opts(RESTS, restOf(p))}</select>
    ${p.route ? '' : `<div class="two"><div><label for="p-km">單程幾公里</label><input id="p-km" ${live} type="number" inputmode="decimal" min="0.1" max="60" step="0.1" value="${+p.km}"></div><div><label for="p-base">登山口海拔幾公尺</label><input id="p-base" ${live} type="number" inputmode="numeric" min="0" max="3900" value="${+p.base}"></div></div>`}
    <label class="check"><input id="p-round" type="checkbox" ${p.round ? 'checked' : ''}><span>走原路回來</span></label>` : `
    <div class="two"><div><label for="p-start">幾點出發</label><input id="p-start" ${live} type="time" value="${esc(p.starts[0] || '07:00')}"></div><div><label for="p-back">什麼時候下山</label><input id="p-back" ${live} type="datetime-local" value="${esc(p.back || `${p.date}T17:00`)}"></div></div>
    <label for="p-text">行程和住宿點</label><textarea id="p-text" ${live} rows="4" maxlength="800" placeholder="第一天：登山口到三六九山莊">${esc(p.text)}</textarea>`}
    ${c ? '<button class="wide" data-act="setup">完成</button>' : ''}</div>`;
}
const slope = l => { const u = Math.round(l.up / 10) * 10, d = Math.round(l.down / 10) * 10, t = [u >= 20 && `上升 ${fmt(u)}`, d >= 20 && `下降 ${fmt(d)}`].filter(Boolean); return t.length ? `${t.join('、')} 公尺` : '大致是平路'; };
function timePart(p, s, c) {
  if (!c) return `${setup(p, c)}${s.back <= s.go ? `<p class="warn bad">${icon('triangle-alert')}<span>下山時間要比出發晚，請改一下。</span></p>` : ''}<div class="row">${delBtn('lists', p.id, '刪除計畫')}</div>`;
  const T = tableNow(), name = s.maps.length ? esc(T.name) : '步程';
  return `${ui.setup ? setup(p, c, name) : `<div class="gist"><p>${md(p.date)}出發，${span(s)}<br>${paceText(paceOf(p), name)}${p.round ? '，走原路回來' : ''}</p><button data-act="setup">${icon('pencil')}修改</button></div>`}
    ${trio([['距離', km(c.len), '公里'], ['爬升', fmt(c.up), '公尺'], ['最高', fmt(s.max), '公尺']])}
    ${!p.round && c.map && oneWay(p.route) ? `<p class="warn bad">${icon('triangle-alert')}<span>這條路線停在山上，還沒算下山的時間。要走原路回來，請按「修改」，勾選「走原路回來」。</span></p>` : ''}
    ${chart(p, s, c)}
    ${s.days.map((d, k) => day(d, k, s.days.length, p)).join('')}
    <button class="wide" data-act="stop">${icon('plus')}加一站</button>
    ${p.flat ? `<p class="warn bad">${icon('triangle-alert')}<span>這個 GPX 沒有海拔，時間只照距離算，遇到上坡會慢很多。</span></p>` : ''}
    <p class="hint">${esc(howTimed(p, s))}下雨或路不好走時會更慢，記得多留時間。</p>
    ${T ? '' : '<button class="link" data-act="walkpick">匯入步程表，照地圖上的時間排</button>'}${s.maps.length ? proof(s, T) : ''}
    <div class="row">${delBtn('lists', p.id, '刪除計畫')}</div>`;
}
/** 用到步程表的每一段，列出來和原圖對 */
const proof = (s, T) => `<details class="card proof"${ui.proof ? ' open' : ''}><summary>核對${esc(T.name)}的每一段</summary><ul>${s.used.map(l => `<li><span>${esc(l.from)}到${esc(l.to)}${l.pack && `，${l.pack}`}</span><b>${l.min} 分</b></li>`).join('')}</ul>${T.link ? `<a href="${esc(T.link)}" target="_blank" rel="noopener">看原圖</a>` : ''}</details>`;
/** 高度圖：每天深淺不同，圓點是停的地方。手指在上面滑，會顯示幾點走到那裡 */
function chart(p, s, c) {
  const lo = Math.floor(c.min / 100) * 100, r = Math.max(c.max - lo, 300), x = d => +(d / c.len * 400).toFixed(1), y = e => +(104 - (e - lo) / r * 90).toFixed(1), step = c.len / 200;
  const cut = [0, ...s.days.map(d => d.stops.at(-1).d)], path = (a, b) => { const o = [`${x(a)} ${y(c.ele(a))}`]; for (const q of c.pts) if (q[0] > a && q[0] < b && (q[0] - path.last > step || q[0] === c.top)) { o.push(`${x(q[0])} ${y(q[1])}`); path.last = q[0]; } o.push(`${x(b)} ${y(c.ele(b))}`); return o.join('L'); };
  path.last = 0; const lines = s.days.map((d, k) => path(cut[k], cut[k + 1]));
  return `<figure class="card profile" data-scrub><figcaption><h2>高度變化</h2><span id="scrub">${fmt(c.min)} 到 ${fmt(c.max)} 公尺</span></figcaption>
    <div><svg viewBox="0 0 400 110" preserveAspectRatio="none" role="img" aria-label="最低 ${fmt(c.min)} 公尺，最高 ${fmt(c.max)} 公尺，全長 ${km(c.len)} 公里">${lines.map((l, k) => `<path class="area${k % 2 ? ' alt' : ''}" d="M${x(cut[k])} 110L${l}L${x(cut[k + 1])} 110Z"/>`).join('')}<path class="edge" d="M${lines.join('L')}"/></svg>
    ${p.stops.slice(1, -1).map(t => `<i class="${t.night ? 'night' : ''}" style="left:${(t.d / c.len * 100).toFixed(1)}%;top:${(y(c.ele(t.d)) / 110 * 100).toFixed(1)}%"></i>`).join('')}<u hidden></u></div>
    ${s.days.length > 1 ? `<p class="spans">${s.days.map((d, k) => `<span style="flex:${Math.round(cut[k + 1] - cut[k])}">第 ${k + 1} 天</span>`).join('')}</p>` : ''}</figure>`;
}
function day(d, k, n, p) {
  const last = d.stops.length - 1;
  return `<section class="day1"><header><h2>${n > 1 ? `第 ${k + 1} 天` : '每一站的時間'}</h2><label for="p-go-${k}">幾點出發<input id="p-go-${k}" ${live} type="time" value="${clock(d.start)}"></label></header>
    <p class="hint">${md(d.date)}，${clock(d.sun.rise)} 日出，${clock(d.sun.set)} 日落${d.auto ? '。出發時間是照日落自動排的' : ''}</p>
    ${d.warn.map(([t, m]) => `<p class="warn${t === 'late' ? ' bad' : ''}">${icon(t === 'dark' ? 'moon' : 'triangle-alert')}<span>${m}</span></p>`).join('')}
    <ol class="line stops">${d.stops.map((t, i) => { const leg = d.stops[i + 1]?.leg, night = i === last && k < n - 1; return `<li data-k="${esc(t.name)}${k}"><time>${clock(t.arrive)}</time><i>${icon(night ? 'tent' : i === 0 ? 'signpost' : t.kind === 'peak' ? 'mountain' : i === last ? 'flag' : t.kind === 'hut' ? 'house' : 'map-pin')}</i>
      <div><button data-act="stop" data-v="${t.i}"><b>${esc(t.name)}</b><small>${fmt(t.ele)} 公尺${night ? '，過夜' : t.rest ? `，停 ${hm(t.rest)}` : ''}</small></button>${leg ? `<p>走 ${km(leg.len)} 公里，${slope(leg)}<br>${esc(legLine(leg, p))}</p>` : ''}</div></li>`; }).join('')}</ol>
    ${d.turn ? `<p class="fact">${icon('clock')}<span>最晚 ${clock(d.turn.at)} 要離開${esc(d.turn.name)}，才能在天黑前 1 小時走到。</span></p>` : ''}
    ${k === 0 && n > 1 ? `<p class="fact">${icon('tent')}<span>過夜的地方是照路線選的，可能在整修或客滿，申請前先到官網確認。想換地方，就點那一站，勾「在這裡過夜」。</span></p>` : ''}</section>`;
}
/** 加一站、改一站的對話框。i 是第幾站，null 是新加的 */
export function stopForm(p, i) {
  const c = course(p), S = p.stops, end = i === 0 || i === S.length - 1, prev = S[i - 1], leg = prev && schedule(p).days.flatMap(d => d.stops.slice(1)).find(t => t.i === i)?.leg, own = prev && S[i].walk && Math.abs(S[i].walk[0] - prev.d) < 1 ? S[i].walk[1] : '';
  let gap = 0; S.forEach((s, j) => { if (j && s.d - S[j - 1].d > S[gap + 1].d - S[gap].d) gap = j - 1; });
  const s = i === null ? { d: Math.round((S[gap].d + S[gap + 1].d) / 2), name: '', rest: 10 } : S[i], x = d => (d / c.len * 400).toFixed(1), lo = Math.floor(c.min / 100) * 100, r = Math.max(c.max - lo, 300), y = e => (64 - (e - lo) / r * 56).toFixed(1), every = Math.max(1, Math.floor(c.pts.length / 200));
  return `<form id="stopform" data-i="${i ?? ''}"><h2 id="stop-title"${i === null ? '' : ' tabindex="-1" autofocus'}>${i === null ? '加一站' : '改這一站'}</h2>
    <label for="s-name">名稱</label><input id="s-name" required maxlength="30" autocomplete="off" list="marks" value="${esc(s.name)}" placeholder="例如 水源地、午餐"><datalist id="marks">${[...new Set(spots(p).map(m => m[1]))].map(m => `<option value="${esc(m)}">`).join('')}</datalist>
    ${end ? '' : `<label for="s-d">在路線的哪裡</label><div class="slide"><svg viewBox="0 0 400 66" preserveAspectRatio="none" aria-hidden="true"><path d="M0 66L${c.pts.filter((q, j) => j % every === 0 || q[0] === c.top || j === c.pts.length - 1).map(q => `${x(q[0])} ${y(q[1])}`).join('L')}L400 66Z"/></svg><input id="s-d" type="range" min="0" max="${Math.round(c.len)}" step="10" value="${s.d}" aria-describedby="s-at"></div><p id="s-at">${where(p, s.d)}</p>
    <label for="s-rest">停多久</label><select id="s-rest">${[...new Set([0, 5, 10, 15, 20, 30, 40, 60, 90, 120, s.rest])].sort((a, b) => a - b).map(m => `<option value="${m}"${m === s.rest ? ' selected' : ''}>${m ? hm(m) : '不停'}</option>`).join('')}</select>
    <label class="check"><input id="s-night" type="checkbox" ${s.night ? 'checked' : ''}><span>在這裡過夜<small>隔天從這裡出發</small></span></label>`}
    ${i === 0 ? '' : `<label for="s-walk">從上一站走到這裡，步程幾分鐘</label><input id="s-walk" type="number" inputmode="numeric" min="1" max="1440" step="1" value="${own}" data-had="${own}" placeholder="自動" aria-describedby="s-walk-hint"><p class="hint" id="s-walk-hint">空著就自動算${leg && !own ? `，現在是${esc(legText(leg))}` : ''}。地圖上寫幾分，就填幾分，速度和休息會另外算。</p>`}
    <div class="row">${i === null || end ? '' : '<button type="button" class="del" data-act="dropstop">拿掉這一站</button>'}<button type="button" data-act="closestop">取消</button><button class="solid">${i === null ? '加進行程' : '存好'}</button></div></form>`;
}
/** 路線上叫得出名字的點：GPX 裡標好的，加上步程表有的 → [[第幾公尺, 名字], …] */
export const spots = p => [...p.marks ?? [], ...course(p)?.spots ?? []];
export const where = (p, d) => { const c = course(p); return `第 ${(d / 1000).toFixed(1)} 公里，海拔 ${fmt(c.ele(d))} 公尺`; };

/* 倒數 */
function todoPart(p, s) {
  const all = todos(p, s), L = all.filter(t => t.by < p.date), on = L.filter(t => t.on).length, v = L.length ? on / L.length : 0;
  const li = t => { const [cls, text] = due(t), id = 't-' + esc(t.key); return `<li data-k="${esc(t.key)}"><label class="check" for="${id}"><input type="checkbox" id="${id}" data-todo="${esc(t.key)}" ${t.on ? 'checked' : ''}><span>${esc(t.name)}</span></label><span class="by ${cls}">${text}</span>${t.on ? '' : `${t.hint ? `<p>${t.hint}</p>` : ''}${t.link ? `<a href="${t.link[1]}" target="_blank" rel="noopener">${t.link[0]}</a>` : ''}${t.act ? `<button class="link" data-act="todo" data-v="${t.act[1]}">${t.act[0]}</button>` : ''}`}${t.own ? `<button class="del" data-act="droptodo" data-v="${esc(t.key)}">移除</button>` : ''}</li>`; };
  const foggy = byId.has(p.peak) && !ui.sum.done.has(p.peak); // 登過的山已經沒有霧了
  return `<div class="card plan"><h2>${v === 1 ? '都準備好了，路上小心！' : '出發前要做的事'}</h2><p class="lead"><b>${on}</b> / ${L.length} 樣做好了${foggy && v < 1 ? '，每做好一樣，霧就散一點' : ''}</p><div>${bar(v)}<span>${Math.round(v * 100)}%</span></div></div>
    <h2>這趟要申請什麼？</h2><div class="picks">${Object.entries(NEEDS).map(([k, t]) => `<button data-act="need" data-v="${k}" aria-pressed="${!!p.need?.[k]}">${p.need?.[k] ? icon('check') : ''}${t}</button>`).join('')}</div><p class="hint">不確定的話，先到<a href="https://hike.taiwan.gov.tw/" target="_blank" rel="noopener">臺灣登山申請整合資訊網</a>查這條路線。</p>
    <ul class="line gear todo">${L.map(li).join('')}</ul>
    <form id="addtodo"><label for="x-name">加一件自己的事</label><div class="addgear"><input id="x-name" maxlength="40" required placeholder="例如 借冰爪"><input id="x-by" type="date" required max="${esc(p.date)}" value="${today() < p.date ? today() : p.date}" aria-label="哪一天以前要做好"><button class="round" aria-label="加入">${icon('plus')}</button></div></form>
    <h2>出發那天和之後</h2><ul class="line gear todo">${all.filter(t => t.by >= p.date).map(li).join('')}</ul>`;
}

/* 計畫書和留守 */
function bookPart(p, s) {
  const more = (p.need?.park ? '申請入園時，要填國家公園自己的表格，可以照這份抄過去。' : '') + (p.route ? '' : '用 GPX 排的行程，計畫書裡才會有路線圖。');
  const area = (id, label, hint, rows = 2) => `<label for="p-${id}">${label}</label><textarea id="p-${id}" ${live} rows="${rows}" maxlength="800" placeholder="${hint}">${esc(p[id])}</textarea>`;
  return `<div class="card" id="crew"><h2>誰去、誰留守</h2>${area('team', '隊員（一行寫一個人）', '王小明 0912-345-678，緊急聯絡人 王媽媽 0922-345-678', 3)}
      <label for="p-phone">你的電話</label><input id="p-phone" ${live} type="tel" maxlength="30" value="${esc(p.phone)}">
      <label for="p-keeper">留守人</label><input id="p-keeper" ${live} maxlength="60" placeholder="名字和電話" value="${esc(p.keeper)}">
      ${area('car', '怎麼去', '自己開車，車牌 ABC-1234，停在登山口')}
      ${area('exit', '撤退和備案', '天氣變差就從七卡山莊走原路下山')}
      ${area('note', '其他', '糧食、對講機頻道、要特別注意的事')}
      <label for="p-wait">下山時間過後多久沒消息，就請留守人求救</label><select id="p-wait" ${live}>${opts({ 1: '1 小時', 2: '2 小時', 3: '3 小時', 4: '4 小時', 6: '6 小時', 12: '12 小時' }, p.wait)}</select></div>
    <h2>計畫書</h2><p>A4 大小的 PDF，有時間表、${p.route ? '路線圖、' : ''}裝備清單和緊急聯絡方式。可以印出來帶著，也可以傳給隊友。</p>
    <button class="solid wide" data-act="book">${icon('file-text')}做成計畫書</button>
    ${more ? `<p class="hint">${more}</p>` : ''}
    <h2>傳給留守人</h2><p>預計 ${when(s.back)} 下山。到了 ${when(s.alarm)} 還沒有你的消息，留守人就會照步驟求救。</p>
    ${hosted ? '' : `<button class="solid wide" data-act="send" data-v="link">${icon('link')}複製留守連結</button>`}<button class="wide${hosted ? ' solid' : ''}" data-act="send" data-v="text">${icon('message-square')}複製留守訊息</button>
    ${!hosted && navigator.geolocation ? `<button class="wide" data-act="guardpos">${icon('map-pin')}${ui.pos ? `已加入 ${when(ui.pos[2])} 的位置，再按更新` : '加入我現在的位置'}</button>` : ''}
    <textarea id="g-out" readonly hidden rows="6" aria-label="留守內容"></textarea>
    <div class="quiet"><p>這不是即時追蹤，位置不會自己更新。${hosted ? '' : '山上有訊號時，按「加入我現在的位置」再傳一次新連結，家人就能看到最新位置。連結裡有電話和行程，只傳給信任的人。'}</p><p>遇到緊急狀況，請直接撥 119 或 112。</p></div>`;
}
