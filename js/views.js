// 每個畫面長什麼樣子。這裡只把資料變成 HTML；按下去會怎樣，寫在 app.js。
import { PEAKS } from './peaks.js';
import { state, hosted, photoSrc } from './store.js';
import { decode } from './gpx.js';
import { dist } from './geo.js';
import { ACHIEVEMENTS } from './achievements.js';
import { when } from './guardlink.js';
import { planList, tripCard, planNow, badge } from './planview.js';
import { byDay, yearSummary } from './calendar.js';
import { GROUPS, defaultGear } from './gear.js';
import { scene, mini, crest } from './scene.js';
import { nameTag, meButton, canLogin } from './me.js';
import { ui, esc, fmt, km, hours, today, slash, pad, byId, odd, icon, isPhone, calm, routeGlyph, seg, bar, trio, delBtn, nav, opts, md } from './ui.js';

/* ---------- 共用的小零件 ---------- */
export const photosOf = id => [...state.photos.values()].filter(p => p.checkinId === id).sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1));
export const gearNow = () => planNow('gear') ?? defaultGear();
export const canShare = (type = 'image/png') => { try { return !hosted && isPhone() && navigator.canShare({ files: [new File([''], 'a.' + type.split('/')[1], { type })] }); } catch { return false; } };
const tops = () => [...state.checkins.values()].filter(c => byId.has(c.peakId)).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
const addPic = id => `<button type="button" class="addpic" data-act="addphoto" data-id="${esc(id)}">${icon('image-plus')}加照片</button>`;
const pics = (id, add) => { const l = photosOf(id); return l.length || add ? `<div class="thumbs">${l.map((p, i) => `<button data-act="photo" data-id="${esc(p.id)}" aria-label="放大第 ${i + 1} 張照片"><img src="${esc(photoSrc(p))}" alt="" loading="lazy"></button>`).join('')}${add ? addPic(id) : ''}</div>` : ''; };
export const shotRow = () => ui.shots.map((s, i) => `<button type="button" data-act="dropshot" data-i="${i}" aria-label="拿掉第 ${i + 1} 張照片"><img src="${s.url}" alt=""><span>拿掉</span></button>`).join('') + addPic('');

/** 每座山的代表照片：最近一次登頂的第一張 */
function covers() {
  const first = new Map(), out = new Map();
  for (const p of [...state.photos.values()].sort((a, b) => b.created - a.created)) first.set(p.checkinId, p);
  for (const c of tops().reverse()) if (first.has(c.id)) out.set(c.peakId, first.get(c.id));
  return out;
}
const face = (id, pic) => pic ? `<img class="mini" src="${esc(photoSrc(pic))}" alt="" loading="lazy">` : mini(id, ui.sum.done.has(id));
const peakRow = (p, pic, sub, right) => `<button data-peak="${p.id}">${face(p.id, pic)}<span class="nm">${p.name}<small>${sub}</small></span><span class="el"><b>${fmt(p.ele)}</b><small>${right}</small></span></button>`;
const trackRow = t => `<button data-track="${esc(t.id)}">${routeGlyph(t)}<span class="nm">${esc(t.name)}<small>${t.date ? esc(slash(t.date)) : '沒有日期'}</small></span><span class="el"><b>${km(t.stats.dist)}</b><small>公里</small></span></button>`;
const backdrop = () => crest(tops()[0]?.peakId ?? 'b1');

const ring = (v, inner) => `<span class="ring"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9"/>${v ? `<circle class="fg" cx="18" cy="18" r="15.9" pathLength="100" stroke-dasharray="${(v * 100).toFixed(1)} 200"/>` : ''}</svg><span>${inner}</span></span>`;

/* ---------- 首頁 ---------- */
const greet = () => { const h = new Date().getHours(); return h < 4 ? '夜深了' : h < 11 ? '早安' : h < 18 ? '午安' : '晚安'; };
const TILES = [['peaks', 'flag', '打卡'], ['log:cal', 'calendar-days', '日曆'], ['prep:plan', 'signpost', '計畫'], ['prep:gear', 'backpack', '裝備']];
const hi = text => `<header class="hi"><p>${greet()}，</p>${nameTag()}<p>${text}</p>${meButton()}</header>`;
const tiles = () => `<div class="tiles">${TILES.map(([to, i, t]) => `<button data-go="${to}">${icon(i)}${t}</button>`).join('')}</div>`;
/** 紀錄還沒從帳號拿到：先把版面留好，大小和真的一樣，拿到的時候畫面才不會跳 */
const homeWait = () => `${hi('正在讀取你的紀錄…')}<div class="bone hero"></div>${tiles()}<div class="bone" style="height:174px"></div><p class="sr" role="status">正在讀取你的紀錄…</p>`;
const listWait = name => [`<h1>${name}</h1><p role="status">正在讀取你的紀錄…</p>`, '<div class="bone row1"></div>'.repeat(6)];
export function homeView() {
  if (state.empty) return homeWait();
  const s = ui.sum, n = s.done.size, last = tops().slice(0, 3), pic = covers();
  const next = ACHIEVEMENTS.map(a => ({ a, v: a.at(s) / a.goal })).filter(x => x.v < 1).sort((a, b) => b.v - a.v || a.a.goal - b.a.goal).slice(0, 3);
  return `${hi(n ? '今天想上哪座山？' : '第一座山，想從哪裡開始？')}
    <section class="hero">${scene(last[0]?.peakId ?? 'b1', n > 0, { top: 176, H: 340, box: '18 0 364 336', sun: 304, layers: true })}
      <h2>${n ? `已經登上<br><b id="tops">${n}</b> 座山` : '撥開雲霧<br>看見山'}</h2>
      <button class="solid" data-act="pick">上傳 GPX${icon('upload')}</button>
      ${n ? `<button class="tag" data-peak="${last[0].peakId}">上次登上${byId.get(last[0].peakId).name}${icon('chevron-right')}</button>` : ''}</section>
    ${tripCard()}${tiles()}
    ${yearCard(+today().slice(0, 4))}
    ${last.length ? `<section class="block"><h2>最近登頂</h2><ul class="list">${last.map(c => { const p = byId.get(c.peakId); return `<li>${peakRow(p, pic.get(p.id), esc(slash(c.date)), '公尺')}</li>`; }).join('')}</ul></section>` : ''}
    ${next.length ? `<section class="block"><h2>快要解鎖</h2><button class="more" data-go="log:awards">全部成就${icon('chevron-right')}</button><ul class="next">${next.map(({ a, v }) => `<li><b>${a.name}</b><span>${fmt(Math.floor(a.at(s)))} / ${fmt(a.goal)} ${a.unit}</span>${bar(v)}</li>`).join('')}</ul></section>` : ''}
    <section class="quiet"><h2>備份</h2><p>${state.mode === 'account' ? '紀錄存在你的帳號，換手機或電腦登入就看得到。也可以另外存一份。' : state.mode === 'nas' ? '紀錄存在你的 NAS，每台裝置看到的都一樣。NAS 也可能故障，建議偶爾另外存一份。' : hosted ? '紀錄會存在這個私人頁面，手機和電腦看到的一樣。也可以另外存一份。' : `紀錄只存在這台裝置的瀏覽器裡，清除瀏覽資料就會不見。${canLogin() ? '登入之後，會存到你的帳號；不登入的話，' : ''}換手機或電腦前，記得先下載備份。`}照片、裝備清單和登山計畫也會一起備份。</p>
      <div class="row"><button data-act="export">${icon('hard-drive-download')}下載備份</button><button data-act="import">${icon('archive-restore')}還原備份</button></div></section>`;
}
function yearCard(y) {
  const s = yearSummary(y, state.checkins, state.tracks), now = +today().slice(5, 7), per = Array(12).fill(0);
  for (const c of s.list) per[+c.date.slice(5, 7) - 1]++;
  return `<button class="year" data-go="log:year"><span class="t">${y} 年的山</span><span class="go">${icon('chevron-right')}</span>
    <span class="moons" aria-hidden="true">${per.map((n, i) => `<span class="${n ? 'on' : i >= now ? 'later' : ''}"><i>${n || ''}</i>${i + 1}</span>`).join('')}</span>
    <span class="s">${s.days ? `登頂 ${s.ids.length} 座，在山上 ${s.days} 天` : '今年還沒上山，雲還很厚'}</span></button>`;
}

/* ---------- 山岳 ---------- */
function ridge(kind) {
  // 由北到南排開的稜線：每座山一根，登過的亮起來
  const list = PEAKS.filter(p => p.kind === kind).sort((a, b) => b.lat - a.lat), W = 400, H = 96;
  const [lo, hi] = kind === 'big' ? [2500, 3990] : [-420, 2750], y = e => H - (e - lo) / (hi - lo) * (H - 6), w = W / list.length;
  return `<figure class="ridge"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${list.map((p, i) => {
    const l = list[i - 1]?.ele ?? p.ele, r = list[i + 1]?.ele ?? p.ele, x = i * w;
    return `<path data-peak="${p.id}" class="${ui.sum.done.has(p.id) ? 'on' : ''}" d="M${x.toFixed(1)} ${H}V${y((l + p.ele) / 2).toFixed(1)}L${(x + w / 2).toFixed(1)} ${y(p.ele).toFixed(1)}L${(x + w + .2).toFixed(1)} ${y((r + p.ele) / 2).toFixed(1)}V${H}Z"><title>${p.name} ${fmt(p.ele)} 公尺</title></path>`;
  }).join('')}</svg><figcaption><span>北</span><span>南</span></figcaption></figure>`;
}
export function peaksView() {
  const n = ui.kind === 'big' ? ui.sum.big : ui.sum.small, [head, wait] = state.empty ? listWait('山岳') : [`<h1><b>${n}</b> 座登頂</h1><p>${n < 100 ? `還有 ${100 - n} 座藏在雲裡` : '全部登完了！'}</p>`];
  return `<header class="top">${seg('kind', ui.kind, { big: '百岳', small: '小百岳' }, '種類')}
      ${head}${ridge(ui.kind)}</header>
    <div class="sheet">${wait ?? `<div class="tools"><label class="find">${icon('search')}<input id="q" type="search" placeholder="搜尋山名或縣市" value="${esc(ui.q)}" aria-label="搜尋山名或縣市" autocomplete="off"></label>
      <select id="show" aria-label="篩選">${opts({ all: '全部', done: '已登頂', todo: '還沒登' }, ui.show)}</select>
      <select id="sort" aria-label="排序">${opts({ no: '依編號', ele: '由高到低', lat: '由北到南' }, ui.sort)}</select></div>
    <ul class="list" id="peaklist">${peakRows()}</ul>`}</div>`;
}
export function peakRows() {
  const q = ui.q.trim().replace(/台/g, '臺'), pic = covers();
  const list = PEAKS.filter(p => p.kind === ui.kind && (ui.show === 'all' || (ui.show === 'done') === ui.sum.done.has(p.id)) && (!q || (p.name + (p.county ?? '')).replace(/台/g, '臺').includes(q)))
    .sort((a, b) => ui.sort === 'ele' ? b.ele - a.ele : ui.sort === 'lat' ? b.lat - a.lat : a.no - b.no);
  return list.map(p => { const n = ui.sum.count[p.id]; return `<li class="${n ? 'on' : ''}">${peakRow(p, pic.get(p.id), `第 ${p.no} 號${p.county ? `，${p.county}` : ''}`, n ? (n > 1 ? `登頂 ${n} 次` : '已登頂') : '公尺')}</li>`; }).join('')
    || `<li class="empty">${ui.q ? '沒有符合的山，換個字試試。' : ui.show === 'done' ? '還沒有登頂紀錄。點一座山，或上傳 GPX 就能打卡。' : '全部登完了！'}</li>`;
}

/* ---------- 一座山 ---------- */
export function peakView(p) {
  const recs = tops().filter(c => c.peakId === p.id), n = recs.length, pic = covers().get(p.id), age = ui.fresh?.id === p.id ? Date.now() - ui.fresh.at : 1e9, fresh = age < 1200;
  const form = `<form id="checkin" class="card"><h2>${n ? '再登一次' : '登頂打卡'}</h2><label for="c-date">登頂日期</label><input id="c-date" type="date" required max="${today()}" value="${today()}">
      <label for="c-note">想記下的事（可不填）</label><textarea id="c-note" rows="2" maxlength="500" placeholder="天氣、同伴、心情"></textarea>
      <div class="thumbs" id="shots">${shotRow()}</div><button class="solid wide">登頂打卡</button></form>`;
  return `<header class="cover${pic ? ' pic' : n ? '' : ' wipe'}${fresh ? ` fresh" style="--at:-${age}ms` : ''}">${pic ? `<img src="${esc(photoSrc(pic))}" alt="">` : scene(p.id, n > 0, { top: 190, H: 380 })}${fresh ? `<div class="veil${n > 1 ? ' pass' : ''}">${n > 1 ? '' : scene(p.id, false, { top: 190, H: 380 })}</div>` : ''}
      ${nav()}<h1${odd(p.name) ? ' class="own"' : ''}>${p.name}</h1><p><b class="alt">${fmt(p.ele)}</b> 公尺</p></header>
    <div class="sheet"><p class="fact">${icon(n ? 'sun' : 'cloud')}<span>${n ? `登頂 ${n} 次，上次是 ${esc(slash(recs[0].date))}` : `還沒登過，山還在雲裡${calm() ? '' : `。用${isPhone() ? '手指' : '滑鼠'}撥開看看`}`}</span></p>
    <p class="fact">${icon('flag')}<span>${p.kind === 'big' ? '百岳' : '小百岳'}第 ${p.no} 號${p.county ? `，${esc(p.county)}` : ''}</span></p>
    <p class="fact">${icon('map-pin')}<span>${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} <a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener">Google 地圖</a></span></p>
    ${p.note ? `<p class="hint">${esc(p.note)}</p>` : ''}<button class="wide" data-act="planpeak" data-id="${p.id}">${icon('signpost')}${n ? '再排一次行程' : '排去這座山的行程'}</button>${n ? '' : form}
    ${n ? `<h2>登頂紀錄</h2><ol class="line recs">${recs.map(c => `<li data-k="${esc(c.id)}"><i>${icon('check')}</i><div><b>${esc(slash(c.date))}</b>${c.note ? `<p class="pre">${esc(c.note)}</p>` : ''}${pics(c.id, true)}
      <p class="acts">${c.trackId && state.tracks.has(c.trackId) ? `<button class="link" data-track="${esc(c.trackId)}">看這次的軌跡</button>` : ''}${delBtn('checkins', c.id)}</p></div></li>`).join('')}</ol>${form}` : ''}</div>`;
}

/* ---------- 一條軌跡 ---------- */
function profile(segs, fresh) {
  const pts = []; let d = 0;
  for (const s of segs) s.forEach((p, i) => { if (i) d += dist(s[i - 1][0], s[i - 1][1], p[0], p[1]); if (p[2] !== null) pts.push([d, p[2]]); });
  if (pts.length < 2 || !d) return '';
  const lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1])), r = Math.max(hi - lo, 50), step = Math.max(1, Math.floor(pts.length / 500)), top = pts.find(p => p[1] === hi);
  const path = pts.filter((q, i) => i % step === 0 || i === pts.length - 1 || q === top).map(p => `${(p[0] / d * 400).toFixed(1)} ${(104 - (p[1] - lo) / r * 92).toFixed(1)}`).join('L');
  return `<figure class="card profile${fresh ? ' draw' : ''}"><figcaption><h2>高度變化</h2><span>${fmt(lo)} 到 ${fmt(hi)} 公尺</span></figcaption><div><svg viewBox="0 0 400 110" preserveAspectRatio="none" role="img" aria-label="海拔變化，最低 ${fmt(lo)} 公尺，最高 ${fmt(hi)} 公尺"><path class="area" d="M0 110L${path}L400 110Z"/><path class="edge" d="M${path}"/></svg><i style="left:${(top[0] / d * 100).toFixed(1)}%;top:${((104 - (hi - lo) / r * 92) / 110 * 100).toFixed(1)}%"></i></div></figure>`;
}
export function trackView(t) {
  const s = t.stats, segs = t.segs.map(decode), got = tops().filter(c => c.trackId === t.id), best = got.map(c => byId.get(c.peakId)).sort((a, b) => b.ele - a.ele)[0], pic = got.flatMap(c => photosOf(c.id))[0];
  return `<header class="cover${pic ? ' pic' : best ? '' : ' plain'}">${pic ? `<img src="${esc(photoSrc(pic))}" alt="">` : best ? scene(best.id, true, { top: 190, H: 380 }) : routeGlyph(t)}
      ${nav()}<h1 class="own">${esc(t.name)}</h1><p>${s.start ? `${when(s.start)} 出發` : t.date ? esc(slash(t.date)) : '這個 GPX 沒有時間資料'}</p></header>
    <div class="sheet">${trio([['距離', km(s.dist), '公里'], ['爬升', fmt(s.up), '公尺'], ['下降', fmt(s.down), '公尺']])}
    ${s.start && s.end > s.start ? `<p class="fact">${icon('clock')}<span>全程 ${hours((s.end - s.start) / 1000)}，其中走路 ${hours(s.move)}</span></p>` : ''}
    <button class="solid wide" data-act="replay" data-id="${esc(t.id)}">${icon('play')}播放 3D 回顧</button>
    ${profile(segs, ui.fresh?.id === t.id && Date.now() - ui.fresh.at < 1500)}${t.filled ? '<p class="hint">原檔沒有海拔，這裡的高度是用地形圖推算的。</p>' : ''}
    ${got.length ? `<h2>這次登頂</h2><ul class="list">${got.map(c => { const p = byId.get(c.peakId); return `<li>${peakRow(p, photosOf(c.id)[0], esc(slash(c.date)), '公尺')}</li>`; }).join('')}</ul>` : ''}
    <form id="rename" class="card"><label for="t-name">名稱</label><div class="row"><input id="t-name" value="${esc(t.name)}" maxlength="80" required><button>改名</button></div></form>
    <div class="row"><button data-act="plantrack" data-id="${esc(t.id)}">${icon('signpost')}再走一次，排行程</button><button data-act="gpx" data-id="${esc(t.id)}">${icon('download')}下載 GPX</button>${delBtn('tracks', t.id, '刪除軌跡')}</div>
    <p class="hint">刪除軌跡不會刪掉登頂紀錄。</p></div>`;
}

/* ---------- 紀錄：日曆、軌跡、回顧、成就 ---------- */
export function logView() {
  const [head, body] = state.empty ? listWait('紀錄') : ({ cal: calView, tracks: tracksView, year: yearView, awards: awardsView })[ui.log]();
  return `<header class="top">${backdrop()}${seg('log', ui.log, { cal: '日曆', tracks: '軌跡', year: '回顧', awards: '成就' }, '紀錄')}${head}</header><div class="sheet">${body}</div>`;
}
const yearNav = () => `<div class="yearnav"><button class="round" data-act="year" data-v="-1" aria-label="前一年">${icon('chevron-left')}</button><h1>${ui.year}</h1><button class="round" data-act="year" data-v="1" aria-label="後一年"${ui.year >= +today().slice(0, 4) ? ' disabled' : ''}>${icon('chevron-right')}</button></div>`;
function calView() {
  const days = byDay(state.checkins, state.tracks), last = [...days.keys()].pop() ?? today();
  ui.year ??= +last.slice(0, 4); ui.month ??= +last.slice(5, 7);
  const y = ui.year, m = ui.month, ym = `${y}-${pad(m)}`, per = Array.from({ length: 12 }, (_, i) => [...days.keys()].filter(d => d.startsWith(`${y}-${pad(i + 1)}`)).length);
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), len = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Array.from({ length: len }, (_, i) => {
    const d = `${ym}-${pad(i + 1)}`, r = days.get(d), t = d === today() ? ' today' : ''; if (!r) return `<span class="day${t}">${i + 1}</span>`;
    const n = r.checkins.length, pic = r.checkins.flatMap(c => photosOf(c.id))[0];
    return `<button class="day ${n ? 'top' : 'walk'}${pic ? ' pic' : ''}${t}" data-act="day" data-v="${d}" aria-pressed="${ui.day === d}" aria-label="${m} 月 ${i + 1} 日，${n ? `登頂 ${n} 座` : '有走路線'}">${pic ? `<img src="${esc(photoSrc(pic))}" alt="">` : ''}<b>${i + 1}</b>${n ? `<small>${n} 座</small>` : ''}</button>`;
  }).join('');
  const show = [...days.values()].filter(d => ui.day ? d.date === ui.day : d.date.startsWith(ym)).reverse();
  return [`${yearNav()}<div class="pills" role="group" aria-label="月份">${per.map((n, i) => `<button data-act="month" data-v="${i + 1}" aria-pressed="${m === i + 1}" aria-label="${i + 1} 月，${n} 天"><small>${i + 1} 月</small>${n ? `<b>${n}</b>` : '<b class="none">0</b>'}</button>`).join('')}</div>`,
    `<div class="card"><h2>${m} 月</h2><div class="grid">${[...'日一二三四五六'].map(w => `<span class="wk">${w}</span>`).join('')}${'<span></span>'.repeat(lead)}${cells}</div>
      <p class="key"><i></i>登頂<i class="walk"></i>只有走路線</p></div>
    ${show.length ? `<ol class="line recs">${show.map(d => `<li><i>${icon(d.checkins.length ? 'mountain' : 'route')}</i><div><b>${slash(d.date)}</b>
      ${d.checkins.map(c => `<button class="link" data-peak="${c.peakId}">${byId.get(c.peakId).name}</button>${c.note ? `<p class="pre">${esc(c.note)}</p>` : ''}${pics(c.id)}`).join('')}
      ${d.tracks.map(t => `<button class="link trk" data-track="${esc(t.id)}">${icon('route')}${esc(t.name)}</button>`).join('')}</div></li>`).join('')}</ol>` : '<p class="empty">這個月沒有登山紀錄。</p>'}`];
}
function yearView() {
  ui.year ??= +today().slice(0, 4);
  const y = ui.year, s = yearSummary(y, state.checkins, state.tracks), p = yearSummary(y - 1, state.checkins, state.tracks), diff = s.ids.length - p.ids.length;
  return [`${yearNav()}<p class="mid">${s.days ? `登頂 ${s.ids.length} 座，在山上 ${s.days} 天` : '這一年還在雲裡'}</p>`, s.days ? `<canvas id="poster" role="img" aria-label="${y} 年度回顧：登頂 ${s.ids.length} 座，${s.days} 天在山上，${km(s.dist)} 公里，爬升 ${fmt(s.up)} 公尺"></canvas>
    <button class="solid wide" data-act="poster">${icon(canShare() ? 'share-2' : 'download')}${canShare() ? '分享圖片' : '下載圖片'}</button>
    <dl class="facts"><div><dt>第一次登上的山</dt><dd>${s.fresh} 座</dd></div>
      ${p.days ? `<div><dt>和 ${y - 1} 年比</dt><dd>${diff ? `${diff > 0 ? '多' : '少'} ${Math.abs(diff)} 座` : '一樣多'}</dd></div>` : ''}
      ${s.top ? `<div><dt>最高的山</dt><dd><button class="link" data-peak="${s.top.id}">${s.top.name}</button></dd></div>` : ''}
      ${s.longest ? `<div><dt>最長的路線</dt><dd><button class="link" data-track="${esc(s.longest.id)}">${esc(s.longest.name)}</button>${km(s.longest.stats.dist)} 公里</dd></div>` : ''}</dl>`
    : `<p class="empty">${y} 年還沒有登山紀錄。按上面的箭頭看其他年份。</p>`];
}
/* 海拔尺：每條路線一個山形，並排在同一把尺上，寬度是距離，從矮排到高 */
const shapes = new Map(), YUSHAN = 3952, SKY = 4400;
/** 軌跡 → 等距的 60 個高度 */
function shape(t) {
  if (!shapes.has(t.id)) {
    const pts = []; let d = 0;
    for (const s of t.segs.map(decode)) s.forEach((p, i) => { if (i) d += dist(s[i - 1][0], s[i - 1][1], p[0], p[1]); if (p[2] !== null) pts.push([d, p[2]]); });
    let j = 0; const at = x => { while (j < pts.length - 2 && pts[j + 1][0] < x) j++; const [a, b] = [pts[j], pts[j + 1] ?? pts[j]], k = b[0] > a[0] ? Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))) : 0; return a[1] + (b[1] - a[1]) * k; };
    shapes.set(t.id, pts.length > 1 ? Array.from({ length: 60 }, (_, i) => at(d * i / 59)) : null);
  }
  return shapes.get(t.id);
}
export const rulePick = t => `<p><b>${esc(t.name)}</b><small>最高 ${fmt(t.stats.max)} 公尺，走了 ${km(t.stats.dist)} 公里</small></p><button data-track="${esc(t.id)}">看軌跡</button>`;
function ruler(list) {
  const L = list.filter(t => t.stats.max !== null && shape(t)).sort((a, b) => a.stats.max - b.stats.max); if (!L.length) return '';
  const all = L.reduce((n, t) => n + Math.max(t.stats.dist, 2000), 0), hi = L.at(-1).stats.max, on = L.find(t => t.id === ui.rule) ?? L.at(-1), y = e => ((1 - e / SKY) * 100).toFixed(1); let x = 0;
  const cols = L.map(t => { const w = Math.max(t.stats.dist, 2000) / all * 100, r = { t, x, w }; x += w; return r; });
  return `<figure class="card ruler"><figcaption><h2>海拔尺</h2><p>${ui.sum.done.has('b1') ? '你已經站上玉山，沒有更高的了' : `最高走到 ${fmt(hi)} 公尺${hi < YUSHAN ? `，離玉山山頂還有 ${fmt(YUSHAN - hi)} 公尺` : ''}`}</p></figcaption>
    <div class="plot"><span class="axis" aria-hidden="true">${[0, 1000, 2000, 3000].map(v => `<i style="top:${y(v)}%">${fmt(v)}</i>`).join('')}</span><div class="scroll"><div class="in" style="min-width:${L.length * 16}px">
      ${[0, 1000, 2000, 3000].map(v => `<i class="tick" style="top:${y(v)}%"></i>`).join('')}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${cols.map(({ t, x, w }) => { const s = shape(t), n = Math.min(60, Math.max(8, Math.round(w * 4))), p = Array.from({ length: n }, (_, i) => { const k = Math.round(i * 59 / (n - 1)); return [k, s[k]]; }), hiAt = s.indexOf(Math.max(...s)); if (!p.some(q => q[0] === hiAt)) p.push([hiAt, s[hiAt]]); const line = p.sort((a, b) => a[0] - b[0]).map(q => `${(x + w * (.04 + .92 * q[0] / 59)).toFixed(2)} ${y(q[1])}`).join('L'); return `<g data-id="${esc(t.id)}" class="${t === on ? 'on' : ''}"><path class="area" d="M${(x + w * .04).toFixed(2)} 100L${line}L${(x + w * .96).toFixed(2)} 100Z"/><path class="edge" d="M${line}"/></g>`; }).join('')}</svg>
      <i class="yushan" style="top:${y(YUSHAN)}%"><span>玉山 ${fmt(YUSHAN)}</span></i>
      ${cols.map(({ t, x, w }) => `<button data-act="rule" data-v="${esc(t.id)}" aria-pressed="${t === on}" aria-label="${esc(t.name)}，最高 ${fmt(t.stats.max)} 公尺" style="left:${x.toFixed(2)}%;width:${w.toFixed(2)}%"></button>`).join('')}</div></div></div>
    <div class="rulepick" id="rulepick" aria-live="polite">${rulePick(on)}</div></figure>`;
}
function tracksView() {
  const list = [...state.tracks.values()].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.created - a.created), s = ui.sum;
  return [`<h1>${list.length ? `<b>${list.length}</b> 條軌跡` : '還沒有軌跡'}</h1><p>${list.length ? '走過的地方，雲都散開了' : '上傳 GPX，讓走過的地方雲開霧散'}</p>`,
    `${list.length ? trio([['總距離', km(s.km * 1000), '公里'], ['總爬升', fmt(s.up), '公尺'], ['撥開雲海', fmt(s.area), '平方公里']]) : ''}
    <button class="dropzone" data-act="pick">${icon('upload')}<b>上傳 GPX</b><span>可以一次選好幾個檔，會自動找出你登了哪些山</span></button>
    ${ruler(list)}${list.length ? `<ul class="list tracks">${list.map(t => `<li>${trackRow(t)}</li>`).join('')}</ul>` : '<p class="hint">從健行筆記、Garmin、Strava、OruxMaps 等 App 匯出 GPX 檔，再上傳到這裡。</p>'}`];
}
function awardsView() {
  const all = ACHIEVEMENTS.map(a => ({ a, v: Math.min(a.at(ui.sum), a.goal) })), got = all.filter(x => x.v >= x.a.goal).length;
  return [`<div class="got">${ring(got / all.length, `<b>${Math.floor(got / all.length * 100)}%</b>`)}<div><h1>${got ? `${got} 個成就` : '還沒有成就'}</h1><p>全部 ${all.length} 個，還有 ${all.length - got} 個</p></div></div>`,
    [...new Set(ACHIEVEMENTS.map(a => a.group))].map(g => `<h2>${g}</h2><ul class="awards">${all.filter(x => x.a.group === g).map(({ a, v }) => {
      const on = v >= a.goal; return `<li class="${on ? 'on' : ''}">${ring(v / a.goal, on ? icon('check') : `${Math.floor(v / a.goal * 100)}%`)}<div><b>${a.name}</b><p>${a.desc}</p></div><span>${on ? '已解鎖' : `${fmt(Math.floor(v))} / ${fmt(a.goal)}`}</span></li>`;
    }).join('')}</ul>`).join('')];
}

/* ---------- 行前：登山計畫、裝備 ---------- */
export function prepView() {
  const gear = ui.prep === 'gear' && !state.empty, [head, body] = state.empty ? listWait('行前') : gear ? [] : planList();
  return `<header class="top">${backdrop()}${seg('prep', ui.prep, { plan: '登山計畫', gear: '裝備清單' }, '行前')}
      ${gear ? `<h1>帶齊了<br>再出發</h1><div class="pills two" role="group" aria-label="行程">${[['0', 'sun', '當天來回'], ['1', 'tent', '過夜']].map(([v, i, t]) => `<button data-act="night" data-v="${v}" aria-pressed="${gearNow().night === (v === '1')}">${icon(i)}${t}</button>`).join('')}</div>` : head}</header>
    <div class="sheet">${gear ? gearView() : body}</div>`;
}
function gearView() {
  const g = gearNow(), use = g.items.filter(i => i.g === 0 || g.night), on = use.filter(i => i.on).length, v = use.length ? on / use.length : 0;
  return `<div class="card plan"><h2>${on === use.length && on ? '都帶齊了，路上小心！' : '出發前檢查'}</h2><p class="lead"><b>${on}</b> / ${use.length} 樣準備好了</p><div>${bar(v)}<span>${Math.round(v * 100)}%</span></div></div>
    ${GROUPS.slice(0, g.night ? 2 : 1).map((n, k) => `${g.night ? `<h2>${n}</h2>` : ''}<ul class="line gear">${use.filter(i => i.g === k).map(i => `<li data-k="${esc(i.id)}"><label class="check"><input type="checkbox" id="k-${esc(i.id)}" data-gear="${esc(i.id)}" ${i.on ? 'checked' : ''}><span>${esc(i.name)}</span></label>${ui.edit ? `<button class="del" data-act="ungear" data-id="${esc(i.id)}" aria-label="移除 ${esc(i.name)}">移除</button>` : ''}</li>`).join('')}</ul>
      <form class="addgear" data-g="${k}"><input id="add-${k}" maxlength="40" required placeholder="加一樣裝備" aria-label="加到「${n}」"><button class="round" aria-label="加入">${icon('plus')}</button></form>`).join('')}
    <div class="row"><button data-act="uncheck">全部取消勾選</button><button data-act="edit" aria-pressed="${ui.edit}">${ui.edit ? '完成' : '移除項目'}</button></div>`;
}
/* ---------- 手機地圖上點到東西時的小卡片 ---------- */
export function peekView({ peak, track, plan }) {
  const p = byId.get(peak), t = state.tracks.get(track), l = planNow(plan), n = ui.sum.count[peak];
  return (p ? peakRow(p, covers().get(p.id), n ? `登頂 ${n} 次` : '還沒登過', '公尺') : t ? trackRow(t) : l ? `<button data-plan="${esc(l.id)}">${badge(l)}<span class="nm">${esc(l.title)}<small>${md(l.date)} 出發</small></span></button>` : '') + `<button class="round" data-act="unpeek" aria-label="關閉">${icon('x')}</button>`;
}
