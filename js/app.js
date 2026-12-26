import { PEAKS } from './peaks.js';
import { state, init, onChange, save, remove, newId, exportAll, importAll, hosted, waiting, guardUrl, photoSrc } from './store.js';
import { parseGpx, fillElevation, analyze, findSummits, compact, encode, decode, toGpx, SURE } from './gpx.js';
import { dist } from './geo.js';
import { summarize, ACHIEVEMENTS, twDate } from './achievements.js';
import { createMap } from './map.js';
import { packPlan, when } from './guardlink.js';
import { shrink } from './photos.js';
import { byDay, yearSummary, drawPoster } from './calendar.js';
import { GROUPS, defaultGear } from './gear.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = n => Math.round(n).toLocaleString('en-US');
const km = m => (m / 1000).toFixed(m < 1e5 ? 1 : 0);
const hours = s => { const m = Math.round(s / 60); return m < 60 ? `${m} 分` : `${Math.floor(m / 60)} 時 ${m % 60} 分`; };
const today = () => new Intl.DateTimeFormat('sv-SE').format(new Date());
const byId = new Map(PEAKS.map(p => [p.id, p]));
const remember = { get(k, d) { try { return JSON.parse(localStorage.getItem('baiyue.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('baiyue.' + k, JSON.stringify(v)); } catch { /* 無痕模式 */ } } };

const ui = { tab: 'map', peak: null, track: null, kind: remember.get('kind', 'big'), show: 'all', sort: 'no', q: '', confirm: null, cal: 'month', year: null, month: null, day: null, prep: remember.get('prep', 'guard'), edit: false };
const isPhone = () => matchMedia('(max-width: 820px)').matches;
let sum = summarize(state.checkins, state.tracks), unlocked = null;

const map = createMap($('#map'), { onPeak: id => openPeak(id), onTrack: id => openTrack(id) });
$('[data-act=online]').hidden = !map.online;
$('[data-act=locate]').hidden = hosted || !navigator.geolocation;

/* ---------- 畫面 ---------- */
const view = $('#view');
function render() {
  const app = $('#app');
  const tab = ui.tab === 'map' && !isPhone() ? 'peaks' : ui.tab;
  app.dataset.tab = tab; app.classList.toggle('sheet', !!(ui.peak || ui.track));
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  // 重畫時保留還沒送出的欄位、游標和捲動位置
  const keep = [...view.querySelectorAll('input[id],textarea[id],select[id]')].map(e => [e.id, e.value]), f = document.activeElement?.id, caret = document.activeElement?.selectionStart, top = view.scrollTop, key = [tab, ui.peak, ui.track, tab === 'cal' && ui.cal, tab === 'guard' && ui.prep].join();
  view.innerHTML = ui.peak ? peakView(byId.get(ui.peak)) : ui.track && state.tracks.has(ui.track) ? trackView(state.tracks.get(ui.track))
    : ({ map: () => '', peaks: peaksView, tracks: tracksView, cal: calView, awards: awardsView, guard: () => seg('prep', ui.prep, { guard: '留守計畫', gear: '裝備清單' }) + (ui.prep === 'gear' ? gearView() : guardView()) })[tab]();
  if (view.dataset.key === key) {
    for (const [id, v] of keep) { const e = document.getElementById(id); if (e && view.contains(e)) e.value = v; }
    const e = f && document.getElementById(f); if (e && view.contains(e)) { e.focus({ preventScroll: true }); try { e.setSelectionRange(caret, caret); } catch { /* 日期欄位沒有游標 */ } }
    view.scrollTop = top;
  } else view.scrollTop = 0;
  view.dataset.key = key;
  const poster = $('#poster'); if (poster) paintPoster(poster);
}
const seg = (act, on, o) => `<div class="seg" role="group">${Object.entries(o).map(([k, v]) => `<button data-act="${act}" data-v="${k}" aria-pressed="${k === on}">${v}</button>`).join('')}</div>`;
const refreshMap = () => map.update({ done: sum.done, tracks: [...state.tracks.values()], activeTrack: ui.track, focus: ui.peak });

function ridge(kind) {
  // 由北到南排開的稜線：每座山一根，登過的變成杜鵑色
  const list = PEAKS.filter(p => p.kind === kind).sort((a, b) => b.lat - a.lat), W = 400, H = 96;
  const [lo, hi] = kind === 'big' ? [2700, 3990] : [-150, 2750], y = e => H - (e - lo) / (hi - lo) * (H - 6), w = W / list.length;
  const bars = list.map((p, i) => {
    const l = list[i - 1]?.ele ?? lo, r = list[i + 1]?.ele ?? lo, x = i * w, m = Math.min;
    return `<path data-peak="${p.id}" class="${sum.done.has(p.id) ? 'on' : ''}" d="M${x.toFixed(1)} ${H}V${y(m(p.ele, (l + p.ele) / 2)).toFixed(1)}L${(x + w / 2).toFixed(1)} ${y(p.ele).toFixed(1)}L${(x + w + .15).toFixed(1)} ${y(m(p.ele, (r + p.ele) / 2)).toFixed(1)}V${H}Z"><title>${p.name} ${fmt(p.ele)} 公尺</title></path>`;
  }).join('');
  return `<figure class="ridge"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${bars}</svg><figcaption><span>北</span><span>南</span></figcaption></figure>`;
}

function peaksView() {
  const total = ui.kind === 'big' ? sum.big : sum.small;
  return `<div class="seg" role="group" aria-label="種類"><button data-act="kind" data-v="big" aria-pressed="${ui.kind === 'big'}">百岳</button><button data-act="kind" data-v="small" aria-pressed="${ui.kind === 'small'}">小百岳</button></div>
    ${ridge(ui.kind)}
    <p class="lead"><b>${total}</b> 座登頂，還有 ${100 - total} 座</p>
    <div class="tools"><input id="q" type="search" placeholder="搜尋山名或縣市" value="${esc(ui.q)}" aria-label="搜尋山名或縣市" autocomplete="off">
      <select id="show" aria-label="篩選"><option value="all">全部</option><option value="done">已登頂</option><option value="todo">還沒登</option></select>
      <select id="sort" aria-label="排序"><option value="no">依編號</option><option value="ele">由高到低</option><option value="lat">由北到南</option></select></div>
    <ul class="list" id="peaklist">${peakRows()}</ul>`;
}
function peakRows() {
  const q = ui.q.trim().replace(/台/g, '臺');
  const list = PEAKS.filter(p => p.kind === ui.kind && (ui.show === 'all' || (ui.show === 'done') === sum.done.has(p.id)) && (!q || (p.name + (p.county ?? '')).replace(/台/g, '臺').includes(q)))
    .sort((a, b) => ui.sort === 'ele' ? b.ele - a.ele : ui.sort === 'lat' ? b.lat - a.lat : a.no - b.no);
  return list.map(p => { const n = sum.count[p.id]; return `<li><button data-peak="${p.id}" class="${n ? 'on' : ''}"><span class="no">${p.no}</span><span class="nm">${p.name}${p.county ? `<small>${p.county}</small>` : ''}</span><span class="el">${fmt(p.ele)} 公尺</span><span class="st">${n ? (n > 1 ? `登頂 ${n} 次` : '已登頂') : ''}</span></button></li>`; }).join('')
    || `<li class="empty">${ui.q ? '沒有符合的山，換個字試試。' : ui.show === 'done' ? '還沒有登頂紀錄。點一座山，或上傳 GPX 就能打卡。' : '全部登完了！'}</li>`;
}

function peakView(p) {
  const recs = [...state.checkins.values()].filter(c => c.peakId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  return `<button class="back" data-act="back">返回</button>
    <div class="stone ${recs.length ? 'on' : ''}"><h2>${p.name}</h2><p>${p.kind === 'big' ? '百岳' : '小百岳'}第 ${p.no} 號</p><strong>${fmt(p.ele)}<small> 公尺</small></strong></div>
    ${p.county || p.note ? `<p>${[p.county && p.county + '。', p.note].filter(Boolean).map(esc).join('')}</p>` : ''}
    <form id="checkin" class="card"><label for="c-date">登頂日期</label><input id="c-date" type="date" required max="${today()}" value="${today()}">
      <label for="c-note">想記下的事（可不填）</label><textarea id="c-note" rows="2" maxlength="500" placeholder="天氣、同伴、心情"></textarea>
      <button type="button" data-act="addphoto" data-id="">加照片</button><div class="thumbs" id="shots">${shotRow()}</div>
      <button class="solid wide">登頂打卡</button></form>
    ${recs.length ? `<h3>登頂紀錄</h3><ul class="recs">${recs.map(c => `<li><div><b>${esc(c.date.replace(/-/g, '/'))}</b>${c.note ? `<p class="pre">${esc(c.note)}</p>` : ''}${c.trackId && state.tracks.has(c.trackId) ? `<button class="link" data-track="${esc(c.trackId)}">看這次的軌跡</button>` : ''}${thumbs(c.id)}<button class="link" data-act="addphoto" data-id="${esc(c.id)}">加照片</button></div>${delBtn('checkins', c.id)}</li>`).join('')}</ul>` : ''}
    <p class="hint">座標 ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} <a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener">在 Google 地圖開啟</a></p>`;
}
const photosOf = id => [...state.photos.values()].filter(p => p.checkinId === id).sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1));
const thumbs = id => { const l = photosOf(id); return l.length ? `<div class="thumbs">${l.map((p, i) => `<button data-act="photo" data-id="${esc(p.id)}" aria-label="放大第 ${i + 1} 張照片"><img src="${esc(photoSrc(p))}" alt="" loading="lazy"></button>`).join('')}</div>` : ''; };
let shots = []; // 打卡前先選好的照片
const shotRow = () => shots.map((s, i) => `<button type="button" data-act="dropshot" data-i="${i}" aria-label="拿掉第 ${i + 1} 張照片"><img src="${s.url}" alt=""><span>拿掉</span></button>`).join('');
const clearShots = () => { shots.forEach(s => URL.revokeObjectURL(s.url)); shots = []; };
const delBtn = (kind, id, text = '刪除') => `<button class="del" data-act="del" data-kind="${kind}" data-id="${esc(id)}">${ui.confirm === id ? '再按一次確定刪除' : text}</button>`;

function tracksView() {
  const list = [...state.tracks.values()].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.created - a.created);
  return `<button class="dropzone" data-act="pick"><b>上傳 GPX</b><span>可以一次選好幾個檔，會自動找出你登了哪些山</span></button>
    ${list.length ? `<dl class="stats"><div><dt>總距離</dt><dd>${km(sum.km * 1000)}<small> 公里</small></dd></div><div><dt>總爬升</dt><dd>${fmt(sum.up)}<small> 公尺</small></dd></div><div><dt>撥開雲海</dt><dd>${fmt(sum.area)}<small> 平方公里</small></dd></div></dl>
    <ul class="list tracks">${list.map(t => `<li><button data-track="${esc(t.id)}"><span class="nm">${esc(t.name)}<small>${t.date ? esc(t.date.replace(/-/g, '/')) : '沒有日期'}</small></span><span class="el">${km(t.stats.dist)} 公里<small>爬升 ${fmt(t.stats.up)} 公尺</small></span></button></li>`).join('')}</ul>`
    : `<p class="hint">還沒有軌跡。從健行筆記、Garmin、Strava、OruxMaps 等 App 匯出 GPX 檔，再上傳到這裡。</p>`}
    <h3>備份</h3><p class="hint">${state.mode === 'nas' ? '紀錄存在你的 NAS，每台裝置看到的都一樣。NAS 也可能故障，建議偶爾另外存一份備份檔。' : hosted ? '紀錄會存在這個私人頁面，手機和電腦看到的一樣。也可以另外存一份備份檔。' : '紀錄只存在這台裝置的瀏覽器裡，清除瀏覽資料就會不見。換手機或電腦前，記得先下載備份。'}備份檔包含照片和裝備清單。</p>
    <div class="row"><button data-act="export">下載備份</button><button data-act="import">還原備份</button></div>`;
}

function profile(segs) {
  const pts = []; let d = 0;
  for (const s of segs) s.forEach((p, i) => { if (i) d += dist(s[i - 1][0], s[i - 1][1], p[0], p[1]); if (p[2] !== null) pts.push([d, p[2]]); });
  if (pts.length < 2 || !d) return '';
  const lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1])), r = Math.max(hi - lo, 50), step = Math.max(1, Math.floor(pts.length / 500));
  const path = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map(p => `${(p[0] / d * 400).toFixed(1)} ${(104 - (p[1] - lo) / r * 96).toFixed(1)}`).join('L');
  return `<figure class="profile"><svg viewBox="0 0 400 110" preserveAspectRatio="none" role="img" aria-label="海拔變化，最低 ${fmt(lo)} 公尺，最高 ${fmt(hi)} 公尺"><path class="area" d="M0 110L${path}L400 110Z"/><path class="line" d="M${path}"/></svg><figcaption><span>最高 ${fmt(hi)} 公尺</span><span>最低 ${fmt(lo)} 公尺</span></figcaption></figure>`;
}

function trackView(t) {
  const s = t.stats, segs = t.segs.map(decode), tops = [...state.checkins.values()].filter(c => c.trackId === t.id && byId.has(c.peakId));
  return `<button class="back" data-act="back">返回</button><h2 class="title">${esc(t.name)}</h2><p class="hint">${s.start ? `${when(s.start)} 出發` : t.date ? esc(t.date.replace(/-/g, '/')) : '這個 GPX 沒有時間資料'}</p>
    <button class="solid wide" data-act="replay" data-id="${esc(t.id)}">播放 3D 回顧</button>
    <dl class="stats"><div><dt>距離</dt><dd>${km(s.dist)}<small> 公里</small></dd></div><div><dt>爬升</dt><dd>${fmt(s.up)}<small> 公尺</small></dd></div><div><dt>下降</dt><dd>${fmt(s.down)}<small> 公尺</small></dd></div>
      ${s.start && s.end > s.start ? `<div><dt>全程時間</dt><dd class="t">${hours((s.end - s.start) / 1000)}</dd></div><div><dt>行走時間</dt><dd class="t">${hours(s.move)}</dd></div>` : ''}</dl>
    ${profile(segs)}${t.filled ? '<p class="hint">原檔沒有海拔，這裡的高度是用地形圖推算的。</p>' : ''}
    ${tops.length ? `<h3>這次登頂</h3><ul class="chips">${tops.map(c => `<li><button data-peak="${c.peakId}">${byId.get(c.peakId).name}</button></li>`).join('')}</ul>` : ''}
    <form id="rename" class="card"><label for="t-name">名稱</label><div class="row"><input id="t-name" value="${esc(t.name)}" maxlength="80" required><button>改名</button></div></form>
    <div class="row"><button data-act="gpx" data-id="${esc(t.id)}">下載 GPX</button>${delBtn('tracks', t.id, '刪除軌跡')}</div>
    <p class="hint">刪除軌跡不會刪掉登頂紀錄。</p>`;
}

function awardsView() {
  const got = ACHIEVEMENTS.filter(a => a.at(sum) >= a.goal).length, groups = [...new Set(ACHIEVEMENTS.map(a => a.group))];
  return `<p class="lead"><b>${got}</b> 條登山布條，共 ${ACHIEVEMENTS.length} 條</p>` + groups.map(g => `<h3>${g}</h3><ul class="ribbons">${ACHIEVEMENTS.filter(a => a.group === g).map(a => {
    const v = Math.min(a.at(sum), a.goal), on = v >= a.goal;
    return `<li class="${on ? 'on' : ''}"><div class="rb"><i style="width:${v / a.goal * 100}%"></i><b>${a.name}</b></div><p>${a.desc}</p><span>${on ? '已解鎖' : `${fmt(Math.floor(v))} / ${fmt(a.goal)} ${a.unit}`}</span></li>`;
  }).join('')}</ul>`).join('');
}

/* ---------- 日曆與年度回顧 ---------- */
const slash = d => d.replace(/-/g, '/'), pad = n => String(n).padStart(2, '0');
function calView() {
  const days = byDay(state.checkins, state.tracks), last = [...days.keys()].pop() ?? today();
  ui.year ??= +last.slice(0, 4); ui.month ??= +last.slice(5, 7);
  const y = ui.year, inYear = [...days.values()].filter(d => +d.date.slice(0, 4) === y), per = Array.from({ length: 12 }, (_, i) => inYear.filter(d => +d.date.slice(5, 7) === i + 1).length);
  const head = `${seg('cal', ui.cal, { month: '登山日曆', year: '年度回顧' })}
    <div class="yearnav"><button data-act="year" data-v="-1" aria-label="前一年">‹</button><h2>${y}</h2><button data-act="year" data-v="1" aria-label="後一年" ${y >= +today().slice(0, 4) ? 'disabled' : ''}>›</button></div>`;
  return head + (ui.cal === 'year' ? yearView(y) : monthView(y, ui.month, days, per));
}
function monthView(y, m, days, per) {
  const ym = `${y}-${pad(m)}`, lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), len = new Date(Date.UTC(y, m, 0)).getUTCDate(), hi = Math.max(1, ...per);
  const cells = Array.from({ length: len }, (_, i) => {
    const d = `${ym}-${pad(i + 1)}`, r = days.get(d), t = d === today() ? ' today' : ''; if (!r) return `<span class="day${t}">${i + 1}</span>`;
    const n = r.checkins.length, pic = r.checkins.flatMap(c => photosOf(c.id))[0];
    return `<button class="day ${n ? 'top' : 'walk'}${t}" data-act="day" data-v="${d}" aria-pressed="${ui.day === d}" aria-label="${m} 月 ${i + 1} 日，${n ? `登頂 ${n} 座` : '有走路線'}">${pic ? `<img src="${esc(photoSrc(pic))}" alt="">` : ''}<b>${i + 1}</b>${n ? `<i>${n} 座</i>` : ''}</button>`;
  }).join('');
  const show = [...days.values()].filter(d => ui.day ? d.date === ui.day : d.date.startsWith(ym)).reverse();
  return `<div class="months" role="group" aria-label="月份">${per.map((n, i) => `<button data-act="month" data-v="${i + 1}" aria-pressed="${m === i + 1}" aria-label="${i + 1} 月，${n} 天"><i style="height:${n ? 8 + n / hi * 40 : 2}px"></i>${i + 1}</button>`).join('')}</div>
    <h3>${m} 月</h3><div class="grid">${[...'日一二三四五六'].map(w => `<span class="wk">${w}</span>`).join('')}${'<span></span>'.repeat(lead)}${cells}</div>
    ${show.length ? `<ul class="recs">${show.map(d => `<li><div><b>${slash(d.date)}</b>
      ${d.checkins.length ? `<ul class="chips">${d.checkins.map(c => `<li><button data-peak="${c.peakId}">${byId.get(c.peakId).name}</button></li>`).join('')}</ul>` : ''}
      ${d.checkins.map(c => (c.note ? `<p class="pre">${esc(c.note)}</p>` : '') + thumbs(c.id)).join('')}
      ${d.tracks.map(t => `<button class="link" data-track="${esc(t.id)}">${esc(t.name)}</button>`).join('')}</div></li>`).join('')}</ul>`
    : `<p class="empty">這個月沒有登山紀錄。</p>`}`;
}
function yearView(y) {
  const s = yearSummary(y, state.checkins, state.tracks), p = yearSummary(y - 1, state.checkins, state.tracks), diff = s.ids.length - p.ids.length;
  if (!s.days) return `<p class="empty">${y} 年還沒有登山紀錄。</p>`;
  return `<canvas id="poster" role="img" aria-label="${y} 年度回顧：登頂 ${s.ids.length} 座，${s.days} 天在山上，${km(s.dist)} 公里，爬升 ${fmt(s.up)} 公尺"></canvas>
    <div class="row"><button class="solid" data-act="poster">${canShare() ? '分享圖片' : '下載圖片'}</button></div>
    <dl class="facts"><div><dt>第一次登上的山</dt><dd>${s.fresh} 座</dd></div>
      ${p.days ? `<div><dt>和 ${y - 1} 年比</dt><dd>${diff ? `${diff > 0 ? '多' : '少'} ${Math.abs(diff)} 座` : '一樣多'}</dd></div>` : ''}
      ${s.top ? `<div><dt>最高的山</dt><dd><button class="link" data-peak="${s.top.id}">${s.top.name}</button></dd></div>` : ''}
      ${s.longest ? `<div><dt>最長的路線</dt><dd><button class="link" data-track="${esc(s.longest.id)}">${esc(s.longest.name)}</button>，${km(s.longest.stats.dist)} 公里</dd></div>` : ''}</dl>`;
}
const canShare = () => { try { return !hosted && isPhone() && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] }); } catch { return false; } };
function paintPoster(canvas) {
  const s = yearSummary(ui.year, state.checkins, state.tracks);
  // 每次登頂先放一張，不夠四張再用其他的補
  const sets = s.list.sort((a, b) => a.date < b.date ? -1 : 1).map(c => photosOf(c.id)), pics = [...sets.flatMap(l => l.slice(0, 1)), ...sets.flatMap(l => l.slice(1))];
  drawPoster(canvas, s, pics.map(photoSrc)).catch(console.error);
}

/* ---------- 裝備清單 ---------- */
let gear = null, gearBusy = 0, gearQ = Promise.resolve();
const gearNow = () => gearBusy ? gear : state.lists.get('gear') ?? defaultGear();
function setGear(f) { // 連續勾選時依序存，畫面以最新的為準
  gear = structuredClone(gearNow()); delete gear.unsynced; f(gear); gearBusy++; render();
  gearQ = gearQ.then(() => save('lists', gear)).catch(guardErr).finally(() => { gearBusy--; render(); });
}
function gearView() {
  const g = gearNow(), use = g.items.filter(i => i.g === 0 || g.night), on = use.filter(i => i.on).length;
  return `<div class="gearhead"><p class="lead"><b>${on}</b> / ${use.length} 樣準備好了</p>${seg('night', g.night ? '1' : '0', { 0: '當天來回', 1: '過夜' })}</div>
    ${on === use.length && on ? '<p class="ready">都帶齊了，路上小心！</p>' : ''}
    ${GROUPS.slice(0, g.night ? 2 : 1).map((n, k) => `<h3>${n}</h3><ul class="gear">${use.filter(i => i.g === k).map(i => `<li><label class="check"><input type="checkbox" id="k-${esc(i.id)}" data-gear="${esc(i.id)}" ${i.on ? 'checked' : ''}><span>${esc(i.name)}</span></label>${ui.edit ? `<button class="del" data-act="ungear" data-id="${esc(i.id)}" aria-label="移除 ${esc(i.name)}">移除</button>` : ''}</li>`).join('')}</ul>
      <form class="row addgear" data-g="${k}"><input id="add-${k}" maxlength="40" required placeholder="加一樣裝備" aria-label="加到「${n}」"><button>加入</button></form>`).join('')}
    <div class="row"><button data-act="uncheck">全部取消勾選</button><button data-act="edit" aria-pressed="${ui.edit}">${ui.edit ? '完成' : '移除項目'}</button></div>`;
}

const F = { title: '', team: '', phone: '', go: '', back: '', alarm: '', plan: '', track: '' };
let guardForm = { ...F, ...remember.get('guard', {}) }, guardPos = null;
function guardView() {
  const g = guardForm, dt = (id, label) => `<div><label for="g-${id}">${label}</label><input id="g-${id}" type="datetime-local" value="${esc(g[id])}" ${id === 'go' ? '' : 'required'}></div>`;
  return `<p>上山前填好，傳給留在家的人。${hosted ? '他們會收到一段完整的文字，知道你去哪裡、何時該回來、超時怎麼辦。' : '他們不用裝 App，點連結就能看到路線、倒數時間和超時該怎麼做。'}</p>
    <form id="guardform" class="card">
      <label for="g-title">路線</label><input id="g-title" required maxlength="60" placeholder="例如 雪山主東峰" value="${esc(g.title)}">
      <label for="g-team">隊員</label><input id="g-team" maxlength="120" placeholder="姓名、人數" value="${esc(g.team)}">
      <label for="g-phone">你的電話</label><input id="g-phone" type="tel" maxlength="30" value="${esc(g.phone)}">
      <div class="two">${dt('go', '出發')}${dt('back', '預計下山')}</div>${dt('alarm', '最晚回報（超過就請家人處理）')}
      <label for="g-plan">行程與住宿點</label><textarea id="g-plan" rows="4" maxlength="800" placeholder="第一天：登山口到三六九山莊">${esc(g.plan)}</textarea>
      ${hosted ? '' : `<label for="g-track">附上路線（選一條你上傳過的軌跡）</label><select id="g-track"><option value="">不附</option>${[...state.tracks.values()].map(t => `<option value="${esc(t.id)}" ${t.id === g.track ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
      ${navigator.geolocation ? `<button type="button" data-act="guardpos">${guardPos ? `已加入 ${when(guardPos[2])} 的位置，再按更新` : '加入我現在的位置'}</button>` : ''}`}
      <p class="error" id="g-err" role="alert"></p>
      <div class="row">${hosted ? '' : '<button class="solid" data-v="link">複製留守連結</button>'}<button data-v="text" class="${hosted ? 'solid' : ''}">複製留守訊息</button></div>
    </form><textarea id="g-out" readonly hidden rows="6" aria-label="留守內容"></textarea>
    <p class="hint">這不是即時追蹤，位置不會自己更新。${hosted ? '' : '山上有訊號時，按「加入我現在的位置」再傳一次新連結，家人就能看到最新位置。連結裡包含你填的電話和行程，只傳給信任的人。'}遇到緊急狀況請直接撥 119 或 112。</p>`;
}

/* ---------- 動作 ---------- */
function openPeak(id) { if (ui.peak !== id) clearShots(); ui.peak = id; ui.track = null; ui.confirm = null; render(); refreshMap(); const p = byId.get(id); map.flyTo(p.lat, p.lng, isPhone() ? innerHeight * .5 : 0); }
function openTrack(id) { ui.track = id; ui.peak = null; ui.confirm = null; if (!isPhone() || ui.tab !== 'map') ui.tab = 'tracks'; render(); refreshMap(); map.fitTrack(state.tracks.get(id), isPhone() ? innerHeight * .5 : 0); }
function go(tab) { ui.tab = tab; ui.peak = ui.track = ui.confirm = null; render(); refreshMap(); }

let toastT;
function toast(msg, ms = 3600) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
const guardErr = e => toast(e?.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '沒有存成功，請檢查網路後再試一次。', 6000);

async function download(name, text, type) {
  if (hosted) {
    const d = await window.claude.use('downloads').catch(() => null);
    if (!d) return toast('這裡不能下載檔案，請改用瀏覽器開啟這個頁面。');
    try { await d.save({ filename: name, data: new Blob([text], { type }) }); } catch { toast('沒有下載。'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function copy(text) {
  const out = $('#g-out'); out.hidden = false; out.value = text;
  try { await navigator.clipboard.writeText(text); return true; } catch { out.focus(); out.select(); return false; }
}
const safeName = s => s.replace(/[\\/:*?"<>|\n]/g, '_').slice(0, 60) || 'track';
const position = () => new Promise((ok, no) => navigator.geolocation.getCurrentPosition(p => ok(p.coords), no, { enableHighAccuracy: true, timeout: 20000 }));

const acts = {
  back() { ui.peak = ui.track = ui.confirm = null; render(); refreshMap(); },
  kind(b) { ui.kind = b.dataset.v; remember.set('kind', ui.kind); render(); map.setKind(ui.kind); },
  cal(b) { ui.cal = b.dataset.v; render(); },
  year(b) { ui.year += +b.dataset.v; ui.day = null; const m = [...byDay(state.checkins, state.tracks).keys()].filter(d => +d.slice(0, 4) === ui.year).pop(); if (m) ui.month = +m.slice(5, 7); render(); },
  month(b) { ui.month = +b.dataset.v; ui.day = null; render(); },
  day(b) { ui.day = ui.day === b.dataset.v ? null : b.dataset.v; render(); },
  poster() {
    $('#poster').toBlob(async blob => {
      const name = `撥雲見山-${ui.year}.png`;
      if (!blob) return toast('圖片做不出來，請再試一次。');
      if (canShare()) try { return await navigator.share({ files: [new File([blob], name, { type: 'image/png' })] }); } catch (e) { if (e.name === 'AbortError') return; }
      download(name, blob, 'image/png');
    }, 'image/png');
  },
  prep(b) { ui.prep = b.dataset.v; remember.set('prep', ui.prep); render(); },
  night(b) { setGear(g => { g.night = b.dataset.v === '1'; }); },
  uncheck() { setGear(g => g.items.forEach(i => { i.on = false; })); },
  ungear(b) { setGear(g => { g.items = g.items.filter(i => i.id !== b.dataset.id); }); },
  edit() { ui.edit = !ui.edit; render(); },
  addphoto(b) { ui.photoFor = b.dataset.id; $('#photofile').click(); },
  dropshot(b) { URL.revokeObjectURL(shots.splice(+b.dataset.i, 1)[0].url); $('#shots').innerHTML = shotRow(); },
  photo(b) { showPhoto(b.dataset.id); },
  closePhoto() { $('#photo').close(); },
  async delphoto(b) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '再按一次確定刪除'; return; }
    try { await remove('photos', b.dataset.id); $('#photo').close(); toast('已刪除照片'); } catch (e) { guardErr(e); }
  },
  pick() { $('#gpxfile').click(); },
  clouds(b) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); map.setClouds(on); },
  online(b) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); map.setOnline(on); },
  home() { map.home(); },
  async locate() {
    toast('正在找你的位置…', 20000);
    try {
      const c = await position(); map.showYou(c.latitude, c.longitude, c.accuracy);
      const near = PEAKS.map(p => [dist(c.latitude, c.longitude, p.lat, p.lng), p]).sort((a, b) => a[0] - b[0])[0];
      if (near[0] < 250) { toast(`你在${near[1].name}山頂附近，可以打卡了！`); openPeak(near[1].id); }
      else { map.flyTo(c.latitude, c.longitude); toast(`最近的是${near[1].name}，直線距離 ${km(near[0])} 公里`); }
    } catch { toast('找不到你的位置。請確認已允許這個網站使用定位。'); }
  },
  async del(b) {
    const { kind, id } = b.dataset;
    if (ui.confirm !== id) { ui.confirm = id; b.textContent = '再按一次確定刪除'; return; }
    ui.confirm = null;
    try { if (kind === 'checkins') for (const p of photosOf(id)) await remove('photos', p.id); await remove(kind, id); if (kind === 'tracks') { ui.track = null; render(); refreshMap(); } toast('已刪除'); } catch (e) { guardErr(e); }
  },
  async export(b) {
    b.disabled = true;
    try { const { text, missed } = await exportAll(); if (missed) toast(`有 ${missed} 張照片讀不到，沒有放進備份。`, 8000); await download(`撥雲見山備份-${today()}.json`, text, 'application/json'); }
    catch (e) { guardErr(e); } finally { b.disabled = false; }
  },
  import() { $('#backupfile').click(); },
  gpx(b) { const t = state.tracks.get(b.dataset.id); download(safeName(t.name) + '.gpx', toGpx(t.name, t.segs.map(decode)), 'application/gpx+xml'); },
  replay(b) { openReplay(state.tracks.get(b.dataset.id)); },
  closeReplay, play() { replay?.toggle(); },
  rate(b) { const n = { 1: 2, 2: 4, 4: 1 }[parseInt(b.textContent)]; b.textContent = n + ' 倍速'; replay?.speed(n); },
  async guardpos() { readGuard(); toast('正在找你的位置…', 20000); try { const c = await position(); guardPos = [+c.latitude.toFixed(5), +c.longitude.toFixed(5), Date.now()]; render(); toast('已加入目前位置'); } catch { toast('找不到你的位置。請確認已允許這個網站使用定位。'); } },
  cancelReview() { $('#review').close(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-peak],[data-track],#tabs [data-tab]'); if (!b) return;
  if (b.dataset.act) acts[b.dataset.act]?.(b);
  else if (b.dataset.peak) openPeak(b.dataset.peak);
  else if (b.dataset.track) openTrack(b.dataset.track);
  else go(b.dataset.tab);
});
view.addEventListener('input', e => {
  if (['q', 'show', 'sort'].includes(e.target.id)) { ui[e.target.id] = e.target.value; $('#peaklist').innerHTML = peakRows(); }
  if (e.target.form?.id === 'guardform') readGuard();
  if (e.target.dataset.gear) setGear(g => { const i = g.items.find(x => x.id === e.target.dataset.gear); if (i) i.on = e.target.checked; });
});

/* ---------- 照片 ---------- */
function showPhoto(id) {
  const p = state.photos.get(id), c = p && state.checkins.get(p.checkinId); if (!c) return;
  const all = photosOf(c.id), i = all.indexOf(p), to = (k, t) => k && all.length > 1 ? `<button data-act="photo" data-id="${esc(k.id)}">${t}</button>` : '', dlg = $('#photo');
  dlg.innerHTML = `<img src="${esc(photoSrc(p))}" alt="${esc(byId.get(c.peakId).name)}的照片"><p><b>${byId.get(c.peakId).name}</b> ${esc(slash(c.date))}</p>
    <div class="row">${to(all[i - 1], '上一張')}${to(all[i + 1], '下一張')}<button class="del" data-act="delphoto" data-id="${esc(id)}">刪除</button><button class="solid" data-act="closePhoto">關閉</button></div>`;
  if (!dlg.open) dlg.showModal();
}
const addPhoto = (checkinId, { blob, w, h }) => save('photos', { id: newId(), checkinId, w, h, blob, created: Date.now() });
$('#photofile').addEventListener('change', async e => {
  const files = [...e.target.files], to = ui.photoFor, peak = ui.peak; e.target.value = ''; if (!files.length) return;
  toast('正在縮小照片…', 60000); let n = 0, bad = null;
  for (const f of files) try {
    const s = await shrink(f);
    if (to) { await addPhoto(to, s); n++; }
    else if (ui.peak === peak) { shots.push({ ...s, url: URL.createObjectURL(s.blob) }); n++; const box = $('#shots'); if (box) box.innerHTML = shotRow(); }
  } catch (err) { bad = err; }
  if (bad) guardErr(bad); else toast(to ? `加了 ${n} 張照片` : `選了 ${n} 張，按「登頂打卡」一起存`);
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, btn = e.submitter;
  if (f.id === 'checkin') {
    const p = byId.get(ui.peak), date = $('#c-date').value, note = $('#c-note').value.trim();
    if ([...state.checkins.values()].some(c => c.peakId === p.id && c.date === date)) return toast(shots.length ? '這一天已經打過卡了，照片請加在下面的紀錄裡。' : '這一天已經打過卡了');
    btn.disabled = true;
    try { $('#c-note').value = ''; const id = newId(); await save('checkins', { id, peakId: p.id, date, note, created: Date.now() }); const mine = shots; shots = []; for (const s of mine) { await addPhoto(id, s); URL.revokeObjectURL(s.url); } render(); if (!celebrate()) toast(`${p.name}，登頂！`); }
    catch (err) { $('#c-note').value = note; guardErr(err); } finally { btn.disabled = false; }
  }
  if (f.id === 'rename') try { await save('tracks', { ...state.tracks.get(ui.track), name: $('#t-name').value.trim() || '未命名' }); toast('已改名'); } catch (err) { guardErr(err); }
  if (f.classList.contains('addgear')) { const box = f.querySelector('input'), name = box.value.trim(); box.value = ''; if (name) setGear(g => g.items.push({ id: newId(), g: +f.dataset.g, name, on: false })); }
  if (f.id === 'guardform') sendGuard(btn.dataset.v);
  if (f.id === 'reviewform') saveReview(btn);
});

/* ---------- 留守 ---------- */
function readGuard() { for (const k in F) { const el = document.getElementById('g-' + k); if (el) guardForm[k] = el.value; } remember.set('guard', guardForm); }
async function sendGuard(type) {
  readGuard();
  const g = guardForm, ms = s => s ? new Date(s).getTime() : null, goAt = ms(g.go), back = ms(g.back), alarm = ms(g.alarm), err = $('#g-err');
  err.textContent = goAt && goAt >= back ? '預計下山要晚於出發時間。' : alarm < back ? '最晚回報不能早於預計下山。' : '';
  if (err.textContent) return;
  let msg = `【留守計畫】${g.title}\n出發：${goAt ? when(goAt) : '未填'}\n預計下山：${when(back)}\n最晚回報：${when(alarm)}\n隊員：${g.team || '未填'}\n電話：${g.phone || '未填'}\n行程：${g.plan || '未填'}`;
  if (guardPos && !hosted) msg += `\n${when(guardPos[2])} 的位置：${guardPos[0]}, ${guardPos[1]}`;
  msg += '\n\n超過最晚回報時間還聯絡不上我，請撥 119，並提供以上資料。';
  if (type === 'link') {
    const plan = { title: g.title, team: g.team, phone: g.phone, go: goAt, back, alarm, plan: g.plan }, t = state.tracks.get(g.track);
    if (guardPos) plan.pos = guardPos;
    if (t) { // 連結不能太長，路線縮到約 120 點
      const pts = t.segs.flatMap(decode).map(p => [p[0], p[1], null, null]), n = Math.ceil(pts.length / 120);
      plan.route = encode(pts.filter((_, i) => i % n === 0 || i === pts.length - 1));
    }
    msg = (guardUrl() || new URL('guard.html', location.href).href.split('#')[0]) + '#d=' + packPlan(plan);
  }
  toast(await copy(msg) ? '已複製，貼到 LINE 就能傳給家人' : '請長按下面的內容自行複製');
}

/* ---------- GPX 上傳 ---------- */
let pending = [];
async function readFiles(files) {
  const list = [...files]; if (!list.length) return;
  const dlg = $('#review'); dlg.innerHTML = '<p>正在讀取…</p>'; if (!dlg.open) dlg.showModal();
  pending = []; const errors = [];
  for (const f of list) try {
    if (f.size > 60e6) throw new Error('檔案太大（上限 60 MB）');
    const { name, segs } = parseGpx(await f.text());
    let filled = false; try { filled = await fillElevation(segs); } catch { /* 沒網路就不補海拔 */ }
    const stats = analyze(segs), tops = findSummits(segs, PEAKS), date = stats.start ? twDate(stats.start) : null;
    const same = t => stats.start ? t.stats.start === stats.start && Math.abs(t.stats.dist - stats.dist) < 50 : !t.stats.start && t.stats.dist === stats.dist && t.stats.up === stats.up;
    pending.push({ name: (name || f.name.replace(/\.gpx$/i, '')).slice(0, 80), segs, stats, tops, date, filled, dup: [...state.tracks.values(), ...pending].some(same) });
  } catch (e) { errors.push(`${f.name}：${/[\u4e00-\u9fff]/.test(e.message) ? e.message : '讀不出內容'}`); }
  dlg.innerHTML = `<form id="reviewform"><h2 id="review-title">${pending.length ? '確認後存檔' : '沒有可以存的軌跡'}</h2>
    ${errors.length ? `<ul class="error">${errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
    ${pending.map((p, i) => `<fieldset><legend class="sr">軌跡 ${i + 1}</legend>
      ${p.dup ? `<label class="check"><input type="checkbox" id="r-use-${i}"><span>這條軌跡已經上傳過了，仍要再存一次</span></label>` : ''}
      <label for="r-name-${i}">名稱</label><input id="r-name-${i}" value="${esc(p.name)}" maxlength="80">
      <p class="hint">${km(p.stats.dist)} 公里，爬升 ${fmt(p.stats.up)} 公尺${p.stats.max !== null ? `，最高 ${fmt(p.stats.max)} 公尺` : ''}</p>
      ${p.date ? '' : `<label for="r-date-${i}">這個檔案沒有日期，是哪一天走的？</label><input type="date" id="r-date-${i}" max="${today()}" value="${today()}">`}
      ${p.tops.length ? `<p class="q">登頂打卡</p>${p.tops.map((t, j) => `<label class="check"><input type="checkbox" id="r-top-${i}-${j}" ${t.d <= SURE ? 'checked' : ''}><span><b>${t.peak.name}</b><small>${t.d <= SURE ? '有到山頂' : `離山頂 ${fmt(t.d)} 公尺，有上去再勾`}${t.at ? `，${when(t.at)}` : ''}</small></span></label>`).join('')}` : '<p class="hint">這條路線沒有經過百岳或小百岳山頂。</p>'}
    </fieldset>`).join('')}
    <div class="row"><button type="button" data-act="cancelReview">${pending.length ? '取消' : '關閉'}</button>${pending.length ? '<button class="solid">存檔並打卡</button>' : ''}</div></form>`;
}
async function saveReview(btn) {
  btn.disabled = true; let n = 0, tops = 0, lastId = null;
  try {
    for (const [i, p] of pending.entries()) {
      if (p.saved || (p.dup && !$(`#r-use-${i}`).checked)) continue;
      const date = p.date ?? ($(`#r-date-${i}`).value || today()), id = newId();
      await save('tracks', { id, name: $(`#r-name-${i}`).value.trim() || '未命名', date, created: Date.now(), stats: p.stats, filled: p.filled, segs: compact(p.segs).map(encode) });
      p.saved = true; lastId = id; n++;
      for (const [j, t] of p.tops.entries()) {
        const day = t.at ? twDate(t.at) : date;
        if (!$(`#r-top-${i}-${j}`).checked) continue;
        const old = [...state.checkins.values()].find(c => c.peakId === t.peak.id && c.date === day);
        // 那天已經手動打過卡：不重複打，只把軌跡連過去
        if (old) { if (!old.trackId) await save('checkins', { ...old, trackId: id }); continue; }
        await save('checkins', { id: newId(), peakId: t.peak.id, date: day, note: '', trackId: id, created: Date.now() }); tops++;
      }
    }
    $('#review').close(); pending = [];
    if (lastId) { openTrack(lastId); if (!celebrate()) toast(`存好 ${n} 條軌跡，登頂 ${tops} 座`); } else toast('沒有新增軌跡');
  } catch (e) { btn.disabled = false; guardErr(e); }
}
$('#gpxfile').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; readFiles(f); });
$('#backupfile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const n = await importAll(await f.text()); celebrate(); toast(n ? `還原了 ${n} 筆紀錄` : '備份裡的紀錄這裡都已經有了'); } catch (err) { guardErr(err); }
});
let dragN = 0; const files = e => [...(e.dataTransfer?.types ?? [])].includes('Files');
addEventListener('dragenter', e => { if (files(e)) { dragN++; $('#drop').hidden = false; } });
addEventListener('dragleave', e => { if (files(e) && --dragN <= 0) { dragN = 0; $('#drop').hidden = true; } });
addEventListener('dragover', e => { if (files(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); dragN = 0; $('#drop').hidden = true; readFiles(e.dataTransfer.files); });

/* ---------- 3D 回顧 ---------- */
let replay = null, replayBack = null;
async function openReplay(t) {
  const box = $('#replay'); box.hidden = false; replayBack = document.activeElement; $('#app').inert = true;
  $('#replay-top h2').textContent = t.name; $('#r-ele').textContent = '正在搭建地形…'; $('#r-dist').textContent = $('#r-time').textContent = ''; $('[data-act=rate]').textContent = '1 倍速';
  $('[data-act=closeReplay]').focus();
  try {
    const { createReplay } = await import('./replay.js');
    await document.fonts.load('44px "Kai Summit"', '山').catch(() => {});
    if (box.hidden) return;
    const r = await createReplay($('#stage'), t.segs.map(decode), sum.done, f => {
      $('#r-ele').textContent = `${fmt(f.ele)} 公尺`; $('#r-dist').textContent = `${km(f.dist)} 公里`; $('#r-time').textContent = f.time ? when(f.time) : '';
      if (document.activeElement !== $('#r-seek') || f.playing) $('#r-seek').value = f.t * 1000;
      $('[data-act=play]').textContent = f.playing ? '暫停' : f.t === 1 ? '重播' : '播放';
    });
    if (box.hidden) r.dispose(); else replay = r;
  } catch (e) { console.error(e); $('#r-ele').textContent = '這台裝置無法顯示 3D 畫面，或地形下載失敗。請檢查網路後再試一次。'; }
}
function closeReplay() { replay?.dispose(); replay = null; $('#stage').innerHTML = ''; $('#replay').hidden = true; $('#app').inert = false; replayBack?.focus?.(); }
$('#r-seek').addEventListener('input', e => replay?.seek(e.target.value / 1000));
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#replay').hidden) closeReplay(); else if (!document.querySelector('dialog[open]') && (ui.peak || ui.track)) acts.back(); } });

/* ---------- 成就通知 ---------- */
function celebrate() {
  const now = new Set(ACHIEVEMENTS.filter(a => a.at(sum) >= a.goal).map(a => a.name)), fresh = unlocked ? [...now].filter(n => !unlocked.has(n)) : [];
  unlocked = now;
  if (fresh.length) toast(`解鎖成就：${fresh.slice(0, 3).join('、')}${fresh.length > 3 ? ` 等 ${fresh.length} 個` : ''}`, 6000);
  return fresh.length;
}

onChange(() => {
  sum = summarize(state.checkins, state.tracks);
  render(); refreshMap();
});
init(s => {
  $('#sync').textContent = { nas: '', offline: '現在連不上 NAS，顯示的是上次的紀錄', pending: `還有 ${waiting()} 筆等著傳到 NAS`, loading: '正在讀取紀錄…', blocked: '請先關掉其他開著這個網站的分頁', synced: '', local: '', error: hosted ? '沒連上雲端，新紀錄先存在這台裝置' : '這個瀏覽器不能存紀錄' }[s];
  if (s !== 'loading' && s !== 'blocked' && (hosted || unlocked === null)) celebrate(); // 記下開啟時已有的成就
});
map.setKind(ui.kind); render(); refreshMap();
matchMedia('(max-width: 820px)').addEventListener('change', () => { render(); map.map.invalidateSize(); });
if (!hosted && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
