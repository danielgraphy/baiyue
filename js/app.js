import { PEAKS } from './peaks.js';
import { state, init, ready, onChange, save, remove, newId, exportAll, importAll, hosted, waiting, guardUrl, photoSrc } from './store.js';
import { parseGpx, fillElevation, analyze, findSummits, compact, encode, decode, toGpx, SURE } from './gpx.js';
import { dist } from './geo.js';
import { summarize, ACHIEVEMENTS, twDate } from './achievements.js';
import { createMap } from './map.js';
import { packPlan, when } from './guardlink.js';
import { shrink } from './photos.js';
import { byDay, yearSummary, drawPoster } from './calendar.js';
import { sceneDefs } from './scene.js';
import { ui, $, esc, fmt, km, today, slash, byId, icon, isPhone, remember, toast } from './ui.js';
import { homeView, peaksView, peakRows, peakView, trackView, logView, prepView, peekView, shotRow, photosOf, gearNow, canShare } from './views.js';

document.querySelectorAll('[data-i]').forEach(e => e.insertAdjacentHTML('afterbegin', icon(e.dataset.i)));
sceneDefs();
ui.sum = summarize(state.checkins, state.tracks);
let unlocked = null;

const map = createMap($('#map'), { onPeak: id => isPhone() ? peek({ peak: id }) : openPeak(id), onTrack: id => isPhone() ? peek({ track: id }) : openTrack(id) });
$('[data-act=online]').hidden = !map.online;
$('[data-act=locate]').hidden = hosted || !navigator.geolocation;

/* ---------- 畫面 ---------- */
const view = $('#view'), scrolls = new Map();
const VIEWS = { home: homeView, map: () => '', peaks: peaksView, log: logView, prep: prepView };
function render(back) {
  const app = $('#app'), tab = ui.tab === 'map' && !isPhone() ? 'home' : ui.tab, peak = byId.get(ui.peak), track = state.tracks.get(ui.track);
  app.dataset.tab = tab; app.classList.toggle('detail', !!(peak || track));
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  // 重畫時保留還沒送出的欄位、游標和捲動位置
  const keep = [...view.querySelectorAll('input[id],textarea[id],select[id]')].map(e => [e.id, e.value]), f = document.activeElement?.id, caret = document.activeElement?.selectionStart, top = view.scrollTop;
  const old = view.dataset.key, key = peak ? 'peak ' + ui.peak : track ? 'track ' + ui.track : [tab, tab === 'log' && ui.log, tab === 'prep' && ui.prep].join(' ');
  view.innerHTML = peak ? peakView(peak) : track ? trackView(track) : VIEWS[tab]();
  if (old === key) {
    for (const [id, v] of keep) { const e = document.getElementById(id); if (e && view.contains(e)) e.value = v; }
    const e = f && document.getElementById(f); if (e && view.contains(e)) { e.focus({ preventScroll: true }); try { e.setSelectionRange(caret, caret); } catch { /* 日期欄位沒有游標 */ } }
    view.scrollTop = top;
  } else { scrolls.set(old, top); view.scrollTop = back === true ? scrolls.get(key) ?? 0 : 0; }
  view.dataset.key = key;
  const pills = $('.pills:not(.two)'), on = pills?.querySelector('[aria-pressed=true]'); if (on) pills.scrollLeft = on.offsetLeft - (pills.clientWidth - on.offsetWidth) / 2;
  const poster = $('#poster'); if (poster) paintPoster(poster);
  const box = $('#peek'), seen = ui.peek && (ui.peek.peak || state.tracks.has(ui.peek.track)); box.hidden = !seen || tab !== 'map' || !!(peak || track); box.innerHTML = box.hidden ? '' : peekView(ui.peek);
  const cover = $('.cover'); // 手機最上面狀態列的顏色跟著頁面走
  $('meta[name=theme-color]').content = tab === 'map' && !cover ? '#c9d6d0' : cover ? cover.matches('.pic,.plain') ? '#1f3326' : cover.querySelector('.scene.on') ? '#f7eedb' : '#e4e9e2' : tab === 'home' ? '#fbf8f2' : '#263d2e';
}
const refreshMap = () => map.update({ kind: $('#app').dataset.tab === 'peaks' ? ui.kind : 'all', done: ui.sum.done, tracks: [...state.tracks.values()], activeTrack: ui.track ?? ui.peek?.track, focus: ui.peak ?? ui.peek?.peak });
function paintPoster(canvas) {
  const s = yearSummary(ui.year, state.checkins, state.tracks);
  // 每次登頂先放一張，不夠四張再用其他的補
  const sets = s.list.sort((a, b) => a.date < b.date ? -1 : 1).map(c => photosOf(c.id)), pics = [...sets.flatMap(l => l.slice(0, 1)), ...sets.flatMap(l => l.slice(1))];
  drawPoster(canvas, s, pics.map(photoSrc)).catch(console.error);
}

/* ---------- 換頁 ---------- */
let trail = []; // 從哪一頁點進來的，返回時照原路退回去
const clearShots = () => { ui.shots.forEach(s => URL.revokeObjectURL(s.url)); ui.shots = []; };
function openDetail(next) {
  if (ui.peak || ui.track) { if (ui.peak !== next.peak || ui.track !== next.track) trail.push({ peak: ui.peak, track: ui.track }); } else trail = [];
  if (ui.peak !== next.peak) clearShots();
  ui.peak = next.peak ?? null; ui.track = next.track ?? null; ui.confirm = null; render(); refreshMap();
}
function openPeak(id) { openDetail({ peak: id }); const p = byId.get(id); if (!isPhone()) map.flyTo(p.lat, p.lng); }
function openTrack(id) { openDetail({ track: id }); if (!isPhone()) map.fitTrack(state.tracks.get(id)); }
function peek(at) { ui.peek = at; render(); refreshMap(); }
function go(tab, sub) {
  ui.tab = tab; ui.peak = ui.track = ui.confirm = null; trail = []; clearShots();
  if (sub === 'year') ui.year = +today().slice(0, 4);
  if (sub) { ui[tab] = sub; if (tab === 'prep') remember.set('prep', sub); }
  render(); refreshMap();
}

/* ---------- 裝備清單 ---------- */
let gearBusy = 0, gearQ = Promise.resolve();
function setGear(f) { // 畫面先變；存的時候等連上，再改在最新的清單上，才不會蓋掉別台裝置加的項目
  const change = now => { const g = structuredClone(now); delete g.unsynced; f(g); return g; };
  ui.gear = change(gearNow()); gearBusy++; render();
  gearQ = gearQ.then(() => ready).then(() => save('lists', change(gearNow(null)))).catch(guardErr).finally(() => { if (!--gearBusy) ui.gear = null; render(); });
}

/* ---------- 動作 ---------- */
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
  back() { const p = trail.pop(); clearShots(); ui.peak = p?.peak ?? null; ui.track = p?.track ?? null; ui.confirm = null; render(true); refreshMap(); },
  showmap() { ui.peek = { peak: ui.peak, track: ui.track }; ui.peak = ui.track = null; trail = []; clearShots(); ui.tab = 'map'; render(); refreshMap(); if (ui.peek.peak) { const p = byId.get(ui.peek.peak); map.flyTo(p.lat, p.lng, 110); } else map.fitTrack(state.tracks.get(ui.peek.track), 110); },
  unpeek() { ui.peek = null; render(); refreshMap(); },
  kind(b) { ui.kind = b.dataset.v; remember.set('kind', ui.kind); render(); refreshMap(); },
  log(b) { ui.log = b.dataset.v; ui.day = null; render(); },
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
  dropshot(b) { URL.revokeObjectURL(ui.shots.splice(+b.dataset.i, 1)[0].url); $('#shots').innerHTML = shotRow(); },
  photo(b) { showPhoto(b.dataset.id); },
  closePhoto() { $('#photo').close(); },
  async delphoto(b) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '再按一次確定刪除'; return; }
    b.disabled = true; b.textContent = '正在刪除…';
    try { await remove('photos', b.dataset.id); $('#photo').close(); toast('已刪除照片'); } catch (e) { b.disabled = false; b.dataset.sure = ''; b.textContent = '刪除'; guardErr(e); }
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
    ui.confirm = null; b.disabled = true; b.textContent = '正在刪除…';
    try { await ready; if (kind === 'checkins') for (const p of photosOf(id)) await remove('photos', p.id); await remove(kind, id); if (kind === 'tracks') { ui.track = null; render(); refreshMap(); } toast('已刪除'); } catch (e) { render(); guardErr(e); }
  },
  async export(b) {
    b.disabled = true;
    try { const { text, missed, cut } = await exportAll(); if (cut) toast('沒連上雲端，這份備份只有存在這台裝置的紀錄。', 8000); else if (missed) toast(`有 ${missed} 張照片讀不到，沒有放進備份。`, 8000); await download(`撥雲見山備份-${today()}.json`, text, 'application/json'); }
    catch (e) { guardErr(e); } finally { b.disabled = false; }
  },
  import() { $('#backupfile').click(); },
  gpx(b) { const t = state.tracks.get(b.dataset.id); download(safeName(t.name) + '.gpx', toGpx(t.name, t.segs.map(decode)), 'application/gpx+xml'); },
  replay(b) { openReplay(state.tracks.get(b.dataset.id)); },
  closeReplay, play() { replay?.toggle(); },
  rate(b) { const n = { 1: 2, 2: 4, 4: 1 }[parseInt(b.textContent)]; b.textContent = n + ' 倍速'; replay?.speed(n); },
  async guardpos() { readGuard(); toast('正在找你的位置…', 20000); try { const c = await position(); ui.pos = [+c.latitude.toFixed(5), +c.longitude.toFixed(5), Date.now()]; render(); toast('已加入目前位置'); } catch { toast('找不到你的位置。請確認已允許這個網站使用定位。'); } },
  cancelReview() { $('#review').close(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-peak],[data-track],[data-go],#tabs [data-tab]'); if (!b) return;
  if (b.dataset.act) acts[b.dataset.act]?.(b);
  else if (b.dataset.peak) openPeak(b.dataset.peak);
  else if (b.dataset.track) openTrack(b.dataset.track);
  else if (b.dataset.go) go(...b.dataset.go.split(':'));
  else go(b.dataset.tab);
});
view.addEventListener('input', e => {
  if (['q', 'show', 'sort'].includes(e.target.id)) { ui[e.target.id] = e.target.value; $('#peaklist').innerHTML = peakRows(); }
  if (e.target.form?.id === 'guardform') readGuard();
  if (e.target.dataset.gear) { const { dataset: { gear }, checked } = e.target; setGear(g => { const i = g.items.find(x => x.id === gear); if (i) i.on = checked; }); }
});

/* ---------- 照片 ---------- */
function showPhoto(id) {
  const p = state.photos.get(id), c = p && state.checkins.get(p.checkinId); if (!c) return;
  const all = photosOf(c.id), i = all.indexOf(p), to = (k, i, t) => k ? `<button class="round" data-act="photo" data-id="${esc(k.id)}" aria-label="${t}">${icon(i)}</button>` : '', dlg = $('#photo');
  dlg.innerHTML = `<button class="round" data-act="closePhoto" aria-label="關閉">${icon('x')}</button><img src="${esc(photoSrc(p))}" alt="${esc(byId.get(c.peakId).name)}的照片">
    <div class="row"><p><b>${byId.get(c.peakId).name}</b>${esc(slash(c.date))}</p>${to(all[i - 1], 'chevron-left', '上一張')}${to(all[i + 1], 'chevron-right', '下一張')}<button class="del" data-act="delphoto" data-id="${esc(id)}">刪除</button></div>`;
  if (!dlg.open) dlg.showModal();
}
const addPhoto = (checkinId, { blob, w, h }) => save('photos', { id: newId(), checkinId, w, h, blob, created: Date.now() });
$('#photofile').addEventListener('change', async e => {
  const files = [...e.target.files], to = ui.photoFor, peak = ui.peak; e.target.value = ''; if (!files.length) return;
  toast('正在縮小照片…', 60000); let n = 0, bad = null;
  for (const f of files) try {
    const s = await shrink(f);
    if (to) { await addPhoto(to, s); n++; }
    else if (ui.peak === peak) { ui.shots.push({ ...s, url: URL.createObjectURL(s.blob) }); n++; const box = $('#shots'); if (box) box.innerHTML = shotRow(); }
  } catch (err) { bad = err; }
  if (bad) guardErr(bad); else toast(to ? `加了 ${n} 張照片` : `選了 ${n} 張，按「登頂打卡」一起存`);
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, btn = e.submitter;
  if (f.id === 'checkin') {
    const p = byId.get(ui.peak), date = $('#c-date').value, note = $('#c-note').value.trim();
    if ([...state.checkins.values()].some(c => c.peakId === p.id && c.date === date)) return toast(ui.shots.length ? '這一天已經打過卡了，照片請加在下面的紀錄裡。' : '這一天已經打過卡了');
    btn.disabled = true; ui.fresh = { id: p.id, at: Date.now() }; // 雲散開、太陽升起的動畫從這一刻開始算
    try { $('#c-note').value = ''; const id = newId(); await save('checkins', { id, peakId: p.id, date, note, created: Date.now() }); const mine = ui.shots; ui.shots = []; for (const s of mine) { await addPhoto(id, s); URL.revokeObjectURL(s.url); } render(); view.scrollTop = 0; if (!celebrate()) toast(`${p.name}，登頂！`); }
    catch (err) { $('#c-note').value = note; guardErr(err); } finally { btn.disabled = false; }
  }
  if (f.id === 'rename') try { const id = ui.track, name = $('#t-name').value.trim() || '未命名'; await ready; const t = state.tracks.get(id); if (!t) throw new Error('這條軌跡已經刪掉了'); await save('tracks', { ...t, name }); toast('已改名'); } catch (err) { guardErr(err); }
  if (f.classList.contains('addgear')) { const box = f.querySelector('input'), name = box.value.trim(); box.value = ''; if (name) { const item = { id: newId(), g: +f.dataset.g, name, on: false }; setGear(g => g.items.push({ ...item })); } }
  if (f.id === 'guardform') sendGuard(btn.dataset.v);
  if (f.id === 'reviewform') saveReview(btn);
});

/* ---------- 留守 ---------- */
function readGuard() { for (const k in ui.guard) { const el = document.getElementById('g-' + k); if (el) ui.guard[k] = el.value; } remember.set('guard', ui.guard); }
async function sendGuard(type) {
  readGuard();
  const g = ui.guard, ms = s => s ? new Date(s).getTime() : null, goAt = ms(g.go), back = ms(g.back), alarm = ms(g.alarm), err = $('#g-err');
  err.textContent = goAt && goAt >= back ? '預計下山要晚於出發時間。' : alarm < back ? '最晚回報不能早於預計下山。' : '';
  if (err.textContent) return;
  let msg = `【留守計畫】${g.title}\n出發：${goAt ? when(goAt) : '未填'}\n預計下山：${when(back)}\n最晚回報：${when(alarm)}\n隊員：${g.team || '未填'}\n電話：${g.phone || '未填'}\n行程：${g.plan || '未填'}`;
  if (ui.pos && !hosted) msg += `\n${when(ui.pos[2])} 的位置：${ui.pos[0]}, ${ui.pos[1]}`;
  msg += '\n\n超過最晚回報時間還聯絡不上我，請撥 119，並提供以上資料。';
  if (type === 'link') {
    const plan = { title: g.title, team: g.team, phone: g.phone, go: goAt, back, alarm, plan: g.plan }, t = state.tracks.get(g.track);
    if (ui.pos) plan.pos = ui.pos;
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
  await ready; // 要先知道哪些上傳過、哪幾天打過卡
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
  toast('正在還原備份…', 120000);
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
    await document.fonts.load('44px "Peak Serif"', '山').catch(() => {});
    if (box.hidden) return;
    const r = await createReplay($('#stage'), t.segs.map(decode), ui.sum.done, f => {
      $('#r-ele').innerHTML = `<b>${fmt(f.ele)}</b> 公尺`; $('#r-dist').textContent = `${km(f.dist)} 公里`; $('#r-time').textContent = f.time ? when(f.time) : '';
      if (document.activeElement !== $('#r-seek') || f.playing) $('#r-seek').value = f.t * 1000;
      const b = $('[data-act=play]'), t = f.playing ? '暫停' : f.t === 1 ? '重播' : '播放'; if (b.getAttribute('aria-label') !== t) { b.setAttribute('aria-label', t); b.innerHTML = icon(f.playing ? 'pause' : 'play'); }
    });
    if (box.hidden) r.dispose(); else replay = r;
  } catch (e) { console.error(e); $('#r-ele').textContent = '這台裝置無法顯示 3D 畫面，或地形下載失敗。請檢查網路後再試一次。'; }
}
function closeReplay() { replay?.dispose(); replay = null; $('#stage').innerHTML = ''; $('#replay').hidden = true; $('#app').inert = false; replayBack?.focus?.(); }
$('#r-seek').addEventListener('input', e => replay?.seek(e.target.value / 1000));
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#replay').hidden) closeReplay(); else if (!document.querySelector('dialog[open]') && (ui.peak || ui.track)) acts.back(); } });

/* ---------- 成就通知 ---------- */
function celebrate() {
  const now = new Set(ACHIEVEMENTS.filter(a => a.at(ui.sum) >= a.goal).map(a => a.name)), fresh = unlocked ? [...now].filter(n => !unlocked.has(n)) : [];
  unlocked = now;
  if (fresh.length) toast(`解鎖成就：${fresh.slice(0, 3).join('、')}${fresh.length > 3 ? ` 等 ${fresh.length} 個` : ''}`, 6000);
  return fresh.length;
}

onChange(() => {
  ui.sum = summarize(state.checkins, state.tracks);
  render(); refreshMap();
});
init(s => {
  $('#sync').textContent = { nas: '', offline: '現在連不上 NAS，顯示的是上次的紀錄', pending: `還有 ${waiting()} 筆等著傳到 NAS`, loading: '正在讀取紀錄…', blocked: '請先關掉其他開著這個網站的分頁', synced: '', local: '', error: hosted ? '沒連上雲端，新紀錄先存在這台裝置' : '這個瀏覽器不能存紀錄' }[s];
  if (s !== 'loading' && s !== 'blocked' && (hosted || unlocked === null)) celebrate(); // 記下開啟時已有的成就
});
render(); refreshMap();

/* ---------- 放在 claude.ai 時，換上新版會重新載入頁面：記住正在看的地方和打到一半的字 ---------- */
const hot = window.claude?.hot, KEEP = ['tab', 'peak', 'track', 'kind', 'show', 'sort', 'q', 'log', 'year', 'month', 'day', 'prep'];
let again = 0; // 沒有人操作卻一直重新載入時，就不再還原，免得卡住
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { again = 0; }, true);
hot?.snapshot?.(() => ({ n: again + 1, at: Object.fromEntries(KEEP.map(k => [k, ui[k]])), top: view.scrollTop,
  text: [...view.querySelectorAll('input[id]:not([type=checkbox]),textarea[id],select[id]')].map(e => [e.id, e.value]) }));
hot?.ready?.(d => {
  again = d?.n | 0; if (!d?.at || again > 8) return;
  for (const k of KEEP) if (k in d.at) ui[k] = d.at[k];
  render(); refreshMap();
  for (const [id, v] of d.text ?? []) { const e = document.getElementById(id); if (e && view.contains(e)) e.value = v; }
  view.scrollTop = d.top ?? 0;
});
matchMedia('(max-width: 820px)').addEventListener('change', () => { render(); map.map.invalidateSize(); });
if (!hosted && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
