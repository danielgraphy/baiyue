import { PEAKS } from './peaks.js';
import { state, init, opened, ready, onChange, save, remove, newId, exportAll, importAll, hosted, waiting, trouble, guardUrl, photoSrc, account, enter, leave, strays, adopt, sync } from './store.js';
import * as cloud from './cloud.js';
import { who, meet, meSheet, syncLine, canLogin } from './me.js';
import * as motion from './motion.js';
import { parseGpx, fillElevation, analyze, findSummits, compact, simplify, encode, decode, toGpx, SURE } from './gpx.js';
import { dist } from './geo.js';
import { summarize, ACHIEVEMENTS, twDate } from './achievements.js';
import { createMap } from './map.js';
import { packPlan, when } from './guardlink.js';
import { course, schedule, planText, steps, needs, blankPlan, makeRoute, placeMarks, oneWay, autoStops, restop, renight, whenAt, clock, addDays, daysTo, setTable } from './plan.js';
import { readTable } from './pace.js';
import { defaultGear } from './gear.js';
import { shrink, portrait } from './photos.js';
import { byDay, yearSummary, drawPoster } from './calendar.js';
import { sceneDefs } from './scene.js';
import { ui, $, esc, fmt, km, today, slash, byId, icon, isPhone, calm, remember, toast, md } from './ui.js';
import { homeView, peaksView, peakRows, peakView, trackView, logView, prepView, peekView, shotRow, photosOf, canShare, gearNow, rulePick } from './views.js';
import { planNow, planView, newPlanView, stopForm, where, spots, fullName } from './planview.js';

document.querySelectorAll('[data-i]').forEach(e => e.insertAdjacentHTML('afterbegin', icon(e.dataset.i)));
sceneDefs();
ui.sum = summarize(state.checkins, state.tracks);
let unlocked = null;

const map = createMap($('#map'), { onPeak: id => isPhone() ? peek({ peak: id }) : openPeak(id), onTrack: id => isPhone() ? peek({ track: id }) : openTrack(id) });
$('[data-act=online]').hidden = !map.online;
$('[data-act=locate]').hidden = hosted || !navigator.geolocation;

/* ---------- 畫面 ---------- */
const view = $('#view'), strip = $('#sync'), scrolls = new Map(); let status = '', newer = null; // 最上面那一條：連線和存檔的狀況，或是有新版本
const VIEWS = { home: homeView, map: () => '', peaks: peaksView, log: logView, prep: prepView };
/** how 是怎麼來到這一頁的：'in' 往下一層、'out' 回上一層、'tab' 換分頁（回到上次看到的地方）、'jump' 從別頁的按鈕跳過去、'seg' 換分段。
    同一頁重畫就不用給；'soft' 是資料變了順便看看，畫面如果一模一樣就不動，正在播的動畫才不會被切斷 */
let shownHtml = '';
/** 這一格改過了，和畫出來的時候不一樣 */
const typed = e => e.matches('select') ? !e.selectedOptions[0]?.defaultSelected : e.value !== e.defaultValue;
/** 有沒有哪一格填的東西沒被接受（例如把名稱清空），要重畫才會變回來 */
const strayed = () => [...view.querySelectorAll('[data-live]')].some(e => e !== document.activeElement && typed(e));
function render(how) {
  setTable(state.lists.get('walk'));
  const app = $('#app'), tab = ui.tab === 'map' && !isPhone() ? 'home' : ui.tab, peak = byId.get(ui.peak), track = state.tracks.get(ui.track), plan = ui.plan === 'new' ? 'new' : planNow(ui.plan), detail = !!(peak || track || plan);
  const old = view.dataset.key, key = peak ? 'peak ' + ui.peak : track ? 'track ' + ui.track : plan ? 'plan ' + ui.plan : [tab, tab === 'log' && ui.log, tab === 'prep' && ui.prep].join(' '), same = old === key;
  const html = peak ? peakView(peak) : track ? trackView(track) : plan === 'new' ? newPlanView() : plan ? planView(plan) : VIEWS[tab]();
  const place = () => { app.dataset.tab = tab; app.classList.toggle('detail', detail); }, top = view.scrollTop, line = status || (newer ? '網站有新版本。<button class="link" data-act="renew">換上新版</button>' : '');
  if (strip.dataset.key !== line) { const y = strip.offsetHeight; strip.dataset.key = line; strip.innerHTML = line; motion.push(view, strip.offsetHeight - y); }
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  const kept = same && how === 'soft' && html === shownHtml && !strayed(); shownHtml = html;
  if (kept) place();
  else if (same) {
    // 重畫時保留還沒送出的欄位、游標和捲動位置
    const keep = [...view.querySelectorAll('input[id],textarea[id],select[id]')].filter(e => !e.matches('[data-live]')).map(e => [e.id, e.value]), field = document.activeElement, f = field?.id, caret = field?.selectionStart;
    const filling = view.contains(field) && field.matches('input[id]:not([type=checkbox]),textarea[id],select[id]'), was = motion.look(view), waited = view.querySelector('.bone'); place();
    if (!filling || !graft(view, Object.assign(document.createElement('div'), { innerHTML: html }), field)) view.innerHTML = html;
    if (waited && !view.querySelector('.bone')) motion.appear(view);
    for (const [id, v] of keep) { const e = document.getElementById(id); if (e && e !== field && view.contains(e)) e.value = v; }
    const e = f && document.getElementById(f); if (e && e !== document.activeElement && view.contains(e)) { e.focus({ preventScroll: true }); try { e.setSelectionRange(caret, caret); } catch { /* 日期欄位沒有游標 */ } }
    view.scrollTop = top; motion.follow(view, was);
  } else {
    scrolls.set(old, top); const seg = how === 'seg' ? motion.look(view) : null, lost = view.contains(document.activeElement), map = k => isPhone() && !!k?.startsWith('map');
    motion.turn(seg || quiet ? '' : how, () => { place(); view.innerHTML = html; view.dataset.key = key; view.scrollTop = how === 'out' || how === 'tab' ? scrolls.get(key) ?? 0 : 0; }, { before: map(old), after: map(key) });
    if (lost && !map(key)) view.focus({ preventScroll: true }); // 剛才按的按鈕不見了，用鍵盤或報讀軟體的人才接得下去
    if (seg) motion.arrive($('.sheet'), motion.slideSegs(view, seg));
  }
  motion.pill($('#tabs'));
  const at = s => view.querySelector(s), cover = at('.cover'); at('.me')?.classList.toggle('busy', ui.busy);
  if (!kept) {
    const wide = at('.ruler .scroll'), pills = at('.pills:not(.two)'), on = pills?.querySelector('[aria-pressed=true]'); if (wide) wide.scrollLeft = 1e6; // 路線很多時從最高的那一頭看起
    if (on) pills.scrollLeft = on.offsetLeft - (pills.clientWidth - on.offsetWidth) / 2;
    motion.depth(view); if (cover?.matches('.wipe')) motion.fog(cover);
    if (peak && ui.fresh?.id === peak.id) motion.scramble(at('.alt'), ui.fresh.at + 400);
  }
  const poster = at('#poster'); if (poster) paintPoster(poster);
  const box = $('#peek'), seen = ui.peek && (ui.peek.peak || state.tracks.has(ui.peek.track) || planNow(ui.peek.plan)), hid = box.hidden; box.hidden = !seen || tab !== 'map' || detail; box.innerHTML = box.hidden ? '' : peekView(ui.peek); if (hid && !box.hidden) motion.rise(box);
  // 手機最上面狀態列的顏色跟著頁面走
  $('meta[name=theme-color]').content = tab === 'map' && !cover ? '#c9d6d0' : cover ? cover.matches('.pic,.plain') ? '#1f3326' : cover.querySelector('.scene.on') ? '#f7eedb' : '#e4e9e2' : tab === 'home' ? '#fbf8f2' : '#263d2e';
  if (tab === 'home' && !detail && !state.empty) { const n = ui.sum.done.size; if (shown !== null && n > shown) motion.count(at('#tops'), shown, n); shown = n; }
  settle();
}
let shown = null; // 首頁上次顯示登了幾座，回來時從那個數字數上去
view.addEventListener('scroll', () => motion.slip(view), { passive: true });
document.addEventListener('click', motion.ripple, true);
document.addEventListener('touchstart', () => {}, { passive: true }); // iPhone 要有這一行，手指按著的時候按鈕才會縮
new ResizeObserver(() => motion.pill($('#tabs'))).observe($('#tabs'));
/** 重畫時留住正在填的那一格：它和它外面的框不換，其他地方換成新的。整個換掉的話，日期選單和手機鍵盤會自己關起來 */
function graft(old, fresh, field) {
  const a = [...old.childNodes], b = [...fresh.childNodes], i = a.findIndex(n => n.contains(field)), j = b.findIndex(n => n.id === field.id || n.querySelector?.('#' + CSS.escape(field.id)));
  if (j < 0) return false;
  a.forEach((n, k) => { if (k !== i) n.remove(); }); a[i].before(...b.slice(0, j)); a[i].after(...b.slice(j + 1));
  return a[i] === field || graft(a[i], b[j], field);
}
/* 手指還按著的時候先不重畫：按鈕被換掉或往下移，放開時就不算按到了 */
let down = 0, up = 0, drawing = false, begun = false;
addEventListener('pointerdown', () => { down = performance.now(); }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { down = 0; up = performance.now(); }, true);
function draw() {
  if (!begun || drawing) return; const now = performance.now(), busy = down ? now - down < 900 : now - up < 60;
  if (busy) { drawing = true; setTimeout(() => { drawing = false; draw(); }, 70); return; }
  render('soft'); refreshMap();
}
const routeOf = p => { const c = p && course(p); return c?.map ? { pts: c.pts.filter(q => q[0] <= c.one + 1).map(q => [q[2], q[3]]), stops: p.stops.map(s => c.at(s.d)) } : null; };
const refreshMap = () => map.update({ live: known, show: !isPhone() || $('#app').matches('[data-tab=map]:not(.detail)'), wait: ui.fresh && Date.now() - ui.fresh.at < 1200 ? 500 : 0, kind: $('#app').dataset.tab === 'peaks' ? ui.kind : 'all', done: ui.sum.done, tracks: [...state.tracks.values()], activeTrack: ui.track ?? ui.peek?.track, focus: ui.peak ?? ui.peek?.peak ?? planNow(ui.plan)?.peak, plan: routeOf(planNow(ui.plan ?? ui.peek?.plan)) });
function paintPoster(canvas) {
  const s = yearSummary(ui.year, state.checkins, state.tracks);
  // 每次登頂先放一張，不夠四張再用其他的補
  const sets = s.list.sort((a, b) => a.date < b.date ? -1 : 1).map(c => photosOf(c.id)), pics = [...sets.flatMap(l => l.slice(0, 1)), ...sets.flatMap(l => l.slice(1))];
  drawPoster(canvas, s, pics.map(photoSrc)).catch(console.error);
}

let known = false; ready.then(() => { setTimeout(() => { known = true; }, 500); }); // 剛打開時讀進來的不算新走過的

/* ---------- 換頁 ---------- */
let trail = []; // 從哪一頁點進來的，返回時照原路退回去
const clearShots = () => { ui.shots.forEach(s => URL.revokeObjectURL(s.url)); ui.shots = []; };
const here = () => ({ peak: ui.peak, track: ui.track, plan: ui.plan });
function openDetail(next) {
  const to = { peak: null, track: null, plan: null, ...next }, now = here();
  if (now.peak || now.track || now.plan) { if (now.plan !== 'new' && Object.keys(to).some(k => now[k] !== to[k])) trail.push(now); } else trail = [];
  if (now.peak !== to.peak) clearShots();
  Object.assign(ui, to, { confirm: null, setup: false }); render('in'); refreshMap();
}
function openPeak(id) { openDetail({ peak: id }); const p = byId.get(id); if (!isPhone()) map.flyTo(p.lat, p.lng); }
function openTrack(id) { openDetail({ track: id }); if (!isPhone()) map.fitTrack(state.tracks.get(id)); }
function openPlan(id) { openDetail({ plan: id }); if (isPhone()) return; const p = planNow(id), r = routeOf(p), k = byId.get(p?.peak); if (r) map.fitPlan(r); else if (k) map.flyTo(k.lat, k.lng); }
function peek(at) { ui.peek = at; render(); refreshMap(); }
function go(tab, sub) {
  ui.tab = tab; ui.peak = ui.track = ui.plan = ui.confirm = null; trail = []; clearShots();
  if (sub === 'year') ui.year = +today().slice(0, 4);
  if (sub) { ui[tab] = sub; if (tab === 'prep') remember.set('prep', sub); }
  render(sub ? 'jump' : 'tab'); refreshMap();
}

/* ---------- 手機的返回鍵、瀏覽器的上一頁：一次退一層，不會一下子離開網站 ---------- */
/* 每往下一層，就在瀏覽器的歷史多放一格；自己按網站上的返回，就把那一格收掉。claude.ai 裡的返回歸 Claude 管，不碰 */
const pop = d => { d.showModal(); settle(); };
const level = () => { const app = $('#app'), on = app.classList.contains('detail'); return (app.dataset.tab !== 'home') + (on ? 1 + trail.length : 0) + (!on && !$('#peek').hidden) + !$('#replay').hidden + document.querySelectorAll('dialog[open]').length; };
let have = history.state?.n | 0, moving = 0, tick = 0, quiet = false, edge = 0, steady = false; // steady：重新整理之後，回到原來的地方了沒
function settle() { // 等這一輪都弄完再對一次，關掉對話框又馬上換頁時，才不會先收再放
  clearTimeout(tick); if (!hosted && steady) tick = setTimeout(() => {
    const want = level(); if (want === have || Date.now() - moving < 800) return;
    try { if (want > have) while (have < want) history.pushState({ n: ++have }, ''); else { moving = Date.now(); history.go(want - have); } } catch { /* 瀏覽器不給，就維持原樣 */ }
  });
}
function stepBack() {
  park(); // 用返回鍵離開時，正在打字的那一格要先存
  const d = [...document.querySelectorAll('dialog[open]')].pop();
  if (!$('#replay').hidden) closeReplay(); else if (d) d.close(); else if ($('#app').classList.contains('detail')) acts.back(); else if (!$('#peek').hidden) acts.unpeek(); else if (ui.tab !== 'home') { ui.tab = 'home'; render('tab'); refreshMap(); }
}
if (!hosted) {
  addEventListener('touchstart', e => { const x = e.touches[0].clientX; edge = x < 30 || x > innerWidth - 30 ? Date.now() : 0; }, { capture: true, passive: true });
  addEventListener('popstate', e => {
    const n = e.state?.n | 0, k = have - n; have = n;
    if (moving) moving = 0; else { quiet = e.hasUAVisualTransition || Date.now() - edge < 1500; for (let i = 0; i < k; i++) stepBack(); quiet = false; } // 從螢幕邊邊滑回來的，手機自己已經有動畫了
    settle();
  });
}
document.querySelectorAll('dialog').forEach(d => {
  d.addEventListener('close', settle);
  d.addEventListener('click', e => { if (e.target !== d || !['me', 'book'].includes(d.id) || draft !== undefined || ($('#me-name') && $('#me-name').value !== $('#me-name').defaultValue)) return; const r = d.getBoundingClientRect(); if (e.clientX && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)) d.close(); }); // 點旁邊暗暗的地方就關掉。會填很多東西的不這樣，免得不小心關掉
});

/* ---------- 改裝備清單和計畫 ---------- */
const busy = {}; let writes = Promise.resolve();
function edit(id, latest, f) { // 畫面先變；存的時候等連上，再改在最新的那份上，才不會蓋掉別台裝置改的
  const change = now => { const v = structuredClone(now); delete v.unsynced; f(v); return v; }, now = ui.edits.get(id) ?? latest(); if (!now) return;
  ui.edits.set(id, change(now)); busy[id] = (busy[id] ?? 0) + 1; setTimeout(draw); // 等游標真的移到下一格再重畫，下一格才不會被換掉
  writes = writes.then(() => ready).then(() => { const v = latest(); return v && save('lists', change(v)); }).catch(guardErr).finally(() => { if (!--busy[id]) ui.edits.delete(id); draw(); });
}
const setGear = f => edit('gear', () => state.lists.get('gear') ?? defaultGear(), f);
const setPlan = (f, id = ui.plan) => edit(id, () => state.lists.get(id), f);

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
  back() { park(); const p = trail.pop(); clearShots(); Object.assign(ui, { peak: null, track: null, plan: null, confirm: null, setup: false, proof: false }, p); render('out'); refreshMap(); },
  showmap() { const at = ui.peek = here(); ui.peak = ui.track = ui.plan = null; trail = []; clearShots(); ui.tab = 'map'; render('out'); refreshMap(); if (at.peak) { const p = byId.get(at.peak); map.flyTo(p.lat, p.lng, 110); } else if (at.track) map.fitTrack(state.tracks.get(at.track), 110); else map.fitPlan(routeOf(planNow(at.plan)), 110); },
  unpeek() { ui.peek = null; render(); refreshMap(); },
  kind(b) { ui.kind = b.dataset.v; remember.set('kind', ui.kind); render(); refreshMap(); },
  log(b) { ui.log = b.dataset.v; ui.day = null; render('seg'); },
  year(b) { ui.year += +b.dataset.v; ui.day = null; const m = [...byDay(state.checkins, state.tracks).keys()].filter(d => +d.slice(0, 4) === ui.year).pop(); if (m) ui.month = +m.slice(5, 7); render(); motion.arrive($('.sheet'), +b.dataset.v); },
  month(b) { const way = Math.sign(+b.dataset.v - ui.month); ui.month = +b.dataset.v; ui.day = null; render(); motion.arrive($('.sheet'), way); },
  rule(b) { pickRule(b); },
  day(b) { ui.day = ui.day === b.dataset.v ? null : b.dataset.v; render(); },
  poster() {
    $('#poster').toBlob(async blob => {
      const name = `撥雲見山-${ui.year}.png`;
      if (!blob) return toast('圖片做不出來，請再試一次。');
      if (canShare()) try { return await navigator.share({ files: [new File([blob], name, { type: 'image/png' })] }); } catch (e) { if (e.name === 'AbortError') return; }
      download(name, blob, 'image/png');
    }, 'image/png');
  },
  prep(b) { ui.prep = b.dataset.v; remember.set('prep', ui.prep); render('seg'); },
  night(b) { setGear(g => { g.night = b.dataset.v === '1'; }); },
  uncheck() { setGear(g => g.items.forEach(i => { i.on = false; })); },
  ungear(b) { setGear(g => { g.items = g.items.filter(i => i.id !== b.dataset.id); }); },
  edit() { ui.edit = !ui.edit; render(); },
  addphoto(b) { ui.photoFor = b.dataset.id; $('#photofile').click(); },
  dropshot(b) { URL.revokeObjectURL(ui.shots.splice(+b.dataset.i, 1)[0].url); $('#shots').innerHTML = shotRow(); },
  photo(b) { showPhoto(b.dataset.id, b); },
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
    try { await ready; if (kind === 'checkins') for (const p of photosOf(id)) await remove('photos', p.id); await remove(kind, id); if (kind === 'tracks' || kind === 'lists') { ui.track = ui.plan = null; render(); refreshMap(); } if (id === 'walk') resleepAll(); toast('已刪除'); } catch (e) { render(); guardErr(e); }
  },
  async export(b) {
    b.disabled = true;
    try { const { text, missed, cut } = await exportAll(); if (cut) toast('沒連上雲端，這份備份只有存在這台裝置的紀錄。', 8000); else if (missed) toast(`有 ${missed} 張照片讀不到，沒有放進備份。`, 8000); await download(`撥雲見山備份-${today()}.json`, text, 'application/json'); }
    catch (e) { guardErr(e); } finally { b.disabled = false; }
  },
  import() { $('#backupfile').click(); },
  renew() { newer?.postMessage('renew'); },
  gpx(b) { const t = state.tracks.get(b.dataset.id); download(safeName(t.name) + '.gpx', toGpx(t.name, t.segs.map(decode)), 'application/gpx+xml'); },
  replay(b) { openReplay(state.tracks.get(b.dataset.id)); },
  closeReplay, play() { replay?.toggle(); },
  rate(b) { const n = { 1: 2, 2: 4, 4: 1 }[parseInt(b.textContent)]; b.textContent = n + ' 倍速'; replay?.speed(n); },
  async guardpos() { toast('正在找你的位置…', 20000); try { const c = await position(); ui.pos = [+c.latitude.toFixed(5), +c.longitude.toFixed(5), Date.now()]; render(); toast('已加入目前位置'); } catch { toast('找不到你的位置。請確認已允許這個網站使用定位。'); } },
  cancelReview() { $('#review').close(); },
  newplan() { ui.aim = null; openDetail({ plan: 'new' }); },
  planpeak(b) { ui.aim = b.dataset.id; openDetail({ plan: 'new' }); view.scrollTop = $('#bypeak').offsetTop + $('.sheet').offsetTop - 90; },
  planpick() { $('#planfile').click(); },
  walkpick() { $('#walkfile').click(); },
  walkget() { download('步程表.txt', state.lists.get('walk').text, 'text/plain'); },
  plantrack(b) { startFromTrack(b.dataset.id); },
  planfree() { const g = remember.get('guard', {}), day = /^20\d\d-/.test(g.go ?? '') && g.go > today() ? g.go : ''; startPlan({ title: g.title || '新的行程', ...(day ? { date: day.slice(0, 10), starts: [day.slice(11, 16)], back: g.back || '' } : {}), text: g.plan ?? '' }); },
  part(b) { ui.part = b.dataset.v; render(); view.scrollTop = Math.min(view.scrollTop, $('.sheet').offsetTop); },
  setup() { ui.setup = !ui.setup; render(); },
  stop(b) { $('#stop').innerHTML = stopForm(planNow(ui.plan), b.dataset.v === undefined ? null : +b.dataset.v); pop($('#stop')); },
  closestop() { $('#stop').close(); },
  dropstop() { const i = +$('#stopform').dataset.i; $('#stop').close(); setPlan(p => { const [s] = p.stops.splice(i, 1); if (s?.night) resetStarts(p, s.d); }); },
  need(b) { const k = b.dataset.v, on = b.getAttribute('aria-pressed') !== 'true'; setPlan(p => { p.need = { ...p.need, [k]: on }; }); },
  todo(b) { const v = b.dataset.v; if (v === 'pick') acts.pick(); else if (v === 'book') acts.part({ dataset: { v } }); else go(...v.split(':')); },
  droptodo(b) { const id = b.dataset.v; setPlan(p => { p.extra = p.extra.filter(x => x.id !== id); }); },
  send(b) { sendGuard(b.dataset.v); },
  book() { openBook(); },
  closebook() { $('#book').close(); },
  bookfile() { download(book.name, book.pdf, 'application/pdf'); },
  me() { openMe(); },
  closeme() { $('#me').close(); },
  pickface() { $('#facefile').click(); },
  dropface() { draft = ''; paintMe(); },
  login, logout, wipe, adopt: takeIn,
  async bookshare() { try { await navigator.share({ files: [new File([book.pdf], book.name, { type: 'application/pdf' })] }); } catch (e) { if (e.name !== 'AbortError') toast('沒有分享成功，請改用下載。'); } },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-peak],[data-track],[data-plan],[data-go],#tabs [data-tab]'); if (!b) return;
  if (b.dataset.act) acts[b.dataset.act]?.(b);
  else if (b.dataset.peak) openPeak(b.dataset.peak);
  else if (b.dataset.track) openTrack(b.dataset.track);
  else if (b.dataset.plan) openPlan(b.dataset.plan);
  else if (b.dataset.go) go(...b.dataset.go.split(':'));
  else if (b.dataset.tab === $('#app').dataset.tab && !$('#app').classList.contains('detail')) view.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); // 再按一次現在這一頁，就回到最上面
  else go(b.dataset.tab);
});
view.addEventListener('input', e => {
  if (['q', 'show', 'sort'].includes(e.target.id)) { ui[e.target.id] = e.target.value; $('#peaklist').innerHTML = peakRows(); }
  if (e.target.dataset.todo) { const { dataset: { todo }, checked } = e.target; setPlan(p => { (p.done ??= {})[todo] = checked; }); }
  if (e.target.dataset.gear) { const { dataset: { gear }, checked } = e.target; setGear(g => { const i = g.items.find(x => x.id === gear); if (i) i.on = checked; }); }
});

/* ---------- 照片 ---------- */
function showPhoto(id, from) {
  const p = state.photos.get(id), c = p && state.checkins.get(p.checkinId); if (!c) return;
  const all = photosOf(c.id), i = all.indexOf(p), dlg = $('#photo'), was = dlg.open ? all.findIndex(x => x.id === dlg.dataset.id) : -1, to = (k, i, t) => k ? `<button class="round" data-act="photo" data-id="${esc(k.id)}" aria-label="${t}">${icon(i)}</button>` : ''; dlg.dataset.id = id;
  dlg.innerHTML = `<button class="round" data-act="closePhoto" aria-label="關閉">${icon('x')}</button><img src="${esc(photoSrc(p))}" alt="${esc(byId.get(c.peakId).name)}的照片">
    <div class="row"><p><b>${byId.get(c.peakId).name}</b>${esc(slash(c.date))}</p>${to(all[i - 1], 'chevron-left', '上一張')}${to(all[i + 1], 'chevron-right', '下一張')}<button class="del" data-act="delphoto" data-id="${esc(id)}">刪除</button></div>`;
  const box = !dlg.open && from?.getBoundingClientRect(); if (!dlg.open) pop(dlg);
  motion.grow(dlg.querySelector('img'), box, was < 0 ? 0 : Math.sign(i - was));
}
{ // 手指左右滑，換上一張、下一張
  let x = null; const dlg = $('#photo');
  dlg.addEventListener('pointerdown', e => { x = e.target.matches('img') ? e.clientX : null; });
  dlg.addEventListener('pointerup', e => { const d = x === null ? 0 : e.clientX - x; x = null; if (Math.abs(d) > 45) dlg.querySelector(`[aria-label=${d > 0 ? '上一張' : '下一張'}]`)?.click(); });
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
    btn.disabled = true;
    try {
      $('#c-note').value = ''; const id = newId(), mine = ui.shots; ui.fresh = { id: p.id, at: Date.now() }; // 雲散開、太陽升起的動畫從這一刻開始算
      await save('checkins', { id, peakId: p.id, date, note, created: Date.now() }); ui.shots = []; for (const s of mine) { await addPhoto(id, s); URL.revokeObjectURL(s.url); }
      render(); view.scrollTop = 0; await settled(); if (!celebrate()) toast(`${p.name}，登頂！`);
    } catch (err) { $('#c-note').value = note; guardErr(err); } finally { btn.disabled = false; }
  }
  if (f.id === 'rename') try { const id = ui.track, name = $('#t-name').value.trim() || '未命名'; await ready; const t = state.tracks.get(id); if (!t) throw new Error('這條軌跡已經刪掉了'); await save('tracks', { ...t, name }); toast('已改名'); } catch (err) { guardErr(err); }
  if (f.classList.contains('addgear')) { const box = f.querySelector('input'), name = box.value.trim(); box.value = ''; if (name) { const item = { id: newId(), g: +f.dataset.g, name, on: false }; setGear(g => g.items.push({ ...item })); } }
  if (f.id === 'bypeak') startFromPeak();
  if (f.id === 'bytrack') startFromTrack($('#n-track').value);
  if (f.id === 'stopform') saveStop(f);
  if (f.id === 'addtodo') { const id = 'my' + newId(), name = $('#x-name').value.trim(), by = $('#x-by').value; if (name && by) { $('#x-name').value = ''; setPlan(p => (p.extra ??= []).push({ id, name, by })); } }
  if (f.id === 'reviewform') saveReview(btn);
  if (f.id === 'meform') {
    const name = $('#me-name').value.trim(), pic = draft, { from } = who(); $('#me').close(); toast('存好了');
    edit('me', () => state.lists.get('me') ?? { id: 'me', kind: 'me', name: '', photo: '', created: Date.now() }, m => { m.name = name === from.name ? '' : name; if (pic !== undefined) m.photo = pic; }); // 和帳號一樣的名字不用另外記，帳號改了才會跟著變
  }
});

/** 等太陽升起來、高度圖走完再說話，才不會兩邊搶著看。碰一下畫面就跳過 */
const settled = () => new Promise(ok => {
  const done = () => { clearTimeout(t); removeEventListener('pointerdown', jump, true); ok(); }, jump = () => { ui.fresh.at = 0; motion.skip(view); done(); }, t = setTimeout(done, calm() ? 0 : Math.max(0, ui.fresh.at + 1150 - Date.now()));
  addEventListener('pointerdown', jump, true);
});

/* ---------- 名字、頭貼、登入 ---------- */
let draft, left = 0; // 選好還沒存的頭貼；沒登入時留在這台裝置上、還沒放進帳號的筆數
function paintMe() { const typed = $('#me-name')?.value; $('#me').innerHTML = meSheet({ draft, left }); if (typed !== undefined) $('#me-name').value = typed; }
function openMe() {
  const dlg = $('#me'); draft = undefined; dlg.innerHTML = ''; paintMe(); if (!dlg.open) pop(dlg);
  if (canLogin() && (!account || ui.expired)) cloud.open().catch(() => {}); // 先載好，按下按鈕才能馬上跳出 Google 的視窗
  if (account) strays().then(l => { left = l.length; if (left && dlg.open && draft === undefined) paintMe(); }).catch(() => {});
}
$('#facefile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { draft = await portrait(f); paintMe(); } catch (err) { guardErr(err); }
});
const BACK = 'baiyue.back'; let ours = false; // ours：是網站自己要重新載入的，不是使用者按重新整理
/** 記住現在看到哪裡，重新載入之後才回得來 */
const mark = more => { try { sessionStorage.setItem(BACK, JSON.stringify({ ...(was && !steady && !touched ? was : snap()), ours, ...more })); } catch { /* 無痕模式 */ } };
/** 重新載入網頁，再回到同一個地方。more：hello 是剛登入，say 是要說的話 */
async function reload(more) { park(); await writes; ours = true; mark(more); location.reload(); }
async function login(b) {
  const say = t => { const e = $('#me-err'); if (e) e.textContent = t; }; say(''); b.disabled = true;
  try {
    await cloud.open(); const me = await cloud.signIn();
    // 頭貼抓下來存著，沒網路時也看得到
    if (me.photo) try { const r = await fetch(me.photo.replace(/=s\d+(-c)?$/, '=s256-c'), { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6000) }); if (r.ok) me.photo = await portrait(await r.blob()); } catch { /* 抓不到就用原本的網址 */ }
    enter(me); await reload({ hello: true });
  } catch (e) { b.disabled = false; if (!e.hush) say((e.say || '登入沒有成功，請再試一次') + '。'); }
}
/** 剛登入：打招呼。這台裝置上有沒登入時存的紀錄，就問要不要放進來 */
async function welcome() { toast(`登入好了，${who().name || '山友'}`); if ((await strays().catch(() => [])).length) openMe(); }
async function logout(b) {
  b.disabled = true;
  if (waiting() && b.dataset.sure !== '1') { // 先試著存完
    b.textContent = '正在存到帳號…'; await writes; await Promise.race([sync(), new Promise(ok => setTimeout(ok, 8000))]);
    if (waiting()) { b.disabled = false; b.dataset.sure = '1'; b.classList.add('del'); b.textContent = `還有 ${waiting()} 筆沒存到，登出就會不見。再按一次登出`; return; }
  }
  b.textContent = '正在登出…'; await writes; await leave(); reload({ at: {}, top: 0, text: [], say: '已經登出，紀錄都在你的帳號裡' });
}
async function wipe(b) {
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '再按一次，紀錄全部刪除'; return; }
  b.disabled = true; b.textContent = '正在刪除…';
  try { await writes; await leave(true); reload({ at: {}, top: 0, text: [], say: '帳號和裡面的紀錄都刪掉了' }); } catch (e) { b.disabled = false; b.dataset.sure = ''; b.textContent = '刪除帳號和裡面的紀錄'; toast(e.say || '沒有刪成功，請檢查網路後再試一次。', 6000); }
}
async function takeIn(b) {
  b.disabled = true; b.textContent = '正在放進你的帳號…';
  try { const n = await adopt(); left = 0; celebrate(); toast(`${n} 筆紀錄放進你的帳號了`); } catch (e) { guardErr(e); }
  if ($('#me').open) paintMe();
}
if (!hosted) addEventListener('storage', e => { // 在別的分頁登入或登出了，這一頁也要換
  if (e.key === 'baiyue.account' && (JSON.parse(e.newValue ?? 'null')?.uid ?? null) !== (account?.uid ?? null)) location.reload();
});

/* ---------- 登山計畫 ---------- */
/** 預設的出發日：至少 n 天後的星期六 */
const soon = n => { const d = addDays(today(), n); return addDays(d, (6 - new Date(d + 'T00:00Z').getUTCDay() + 7) % 7); };
async function startPlan(more) {
  const old = [...state.lists.values()].filter(v => v.kind === 'plan').sort((a, b) => b.created - a.created)[0] ?? remember.get('guard', {}); // 隊員和電話先帶上次填的
  const p = blankPlan('plan' + newId(), soon(7), { team: old.team ?? '', phone: old.phone ?? '', keeper: old.keeper ?? '', ...more });
  if (course(p)) {
    p.stops = autoStops(p);
    const tops = p.stops.map(s => byId.get(s.peak)).filter(Boolean).sort((a, b) => b.ele - a.ele);
    p.peak ||= tops[0]?.id ?? '';
    const n = p.need = needs(p); if (!more.date) p.date = soon(n.park || n.hut ? 35 : n.police ? 14 : 7); // 要先申請的，留時間給它
  }
  try { await save('lists', p); ui.part = 'time'; openPlan(p.id); if (ui.plan === p.id) { ui.setup = true; render(); } } catch (e) { guardErr(e); }
}
function startFromRoute(title, segs, marks = []) {
  const route = makeRoute(segs);
  return startPlan({ title: title.slice(0, 60), route, marks: placeMarks(route, marks), round: oneWay(route), flat: !segs.some(s => s.some(p => p[2] !== null)) });
}
const startFromTrack = id => { const t = state.tracks.get(id); if (t) return startFromRoute(t.name, t.segs.map(decode)); };
function startFromPeak() {
  const tw = s => s.replace(/台/g, '臺').replace(/\s/g, ''), name = tw($('#n-peak').value), base = +$('#n-base').value, hits = [k => tw(fullName(k)) === name, k => tw(k.name) === name, k => name.length > 1 && tw(k.name).includes(name)].map(f => PEAKS.filter(f)).find(l => l.length) ?? [], k = hits.length === 1 ? hits[0] : null;
  $('#n-err').textContent = !k ? (hits.length ? `有 ${hits.length} 座山符合：${hits.slice(0, 5).map(fullName).join('、')}。請從清單裡選一座。` : '找不到這座山。請從清單裡選，只有百岳和小百岳。') : base >= k.ele ? `${k.name}高 ${fmt(k.ele)} 公尺，登山口要比它低。` : '';
  if (k && base < k.ele) return startPlan({ title: k.name, peak: k.id, km: +$('#n-km').value, base, round: true });
}
$('#planfile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  toast('正在排時間…', 60000);
  try {
    if (f.size > 60e6) throw new Error('檔案太大（上限 60 MB）');
    const { name, segs, marks } = parseGpx(await f.text()); try { await fillElevation(segs); } catch { /* 沒網路就不補海拔，畫面上會說明 */ }
    await startFromRoute(name || f.name.replace(/\.gpx$/i, ''), segs, marks); toast('排好了，先確認出發日期');
  } catch (err) { toast(/[\u4e00-\u9fff]/.test(err.message) ? err.message : '這個檔案讀不出來', 6000); }
});

/* 步程表：先看懂了才存，看不懂就說是哪一行 */
$('#walkfile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    if (f.size > 3e5) throw new Error('這個檔案太大，應該不是步程表');
    const text = await f.text(); if (text.includes('\uFFFD')) throw new Error('有些字讀不出來，請把檔案另存成 UTF-8 再匯入');
    const { name, count } = readTable(text); await save('lists', { id: 'walk', kind: 'walk', text, created: Date.now() }); resleepAll(); toast(`匯入了${name}的 ${count} 段步程，時間都重新排好了`, 5000);
  } catch (err) { guardErr(err); }
});

/* 改計畫的欄位。離開欄位才存，打字的時候不會一直跳 */
const NUM = ['km', 'base', 'pace', 'brk', 'wait'];
view.addEventListener('toggle', e => { if (e.target.matches('.proof')) ui.proof = e.target.open; }, true); // 重畫時保持打開
view.addEventListener('change', e => {
  const { id, type, checked, value } = e.target; if (!id.startsWith('p-') || !planNow(ui.plan)) return;
  const k = id.slice(2), v = type === 'checkbox' ? checked : NUM.includes(k) ? +value : value.trim();
  if (k === 'date' && !(/^20\d\d-\d\d-\d\d$/.test(v)) || (NUM.includes(k) && !(v > 0 || (['base', 'brk'].includes(k) && v === 0 && value)))) return; // 日期還沒填完整
  if (k.startsWith('go-')) return setPlan(p => { p.starts[+k.slice(3)] = v; });
  if (k === 'start') return setPlan(p => { p.starts[0] = v; });
  let sleeps = null;
  setPlan(p => {
    if (k === 'date' && p.back) p.back = addDays(p.back.slice(0, 10), daysTo(p.date, v)) + p.back.slice(10); // 自己填的下山時間跟著移
    if (k === 'title' && !v) return;
    p[k] = v;
    if (k === 'round' || k === 'km') resleep(p, () => { p.stops = restop(p, p.stops); p.starts = p.starts.slice(0, 1); });
    if (k === 'pace' || k === 'brk') resleep(p, () => { if (renight(p)) sleeps = p.stops.filter(s => s.night).length; });
  });
  if (sleeps !== null) toast(`過夜的地方重新挑過了，現在是${sleeps ? ` ${sleeps + 1} 天 ${sleeps} 夜` : '當天來回'}`, 4000);
});
/* 切到別的 App 或離開網站前，先把打到一半的存起來 */
const park = () => { if (view.contains(document.activeElement)) document.activeElement.blur(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) park(); }); addEventListener('pagehide', park);

/** 過夜的地方會變的時候：要不要申請山屋也跟著變，除非自己改過 */
function resleep(p, f) { const was = needs(p); f(); const now = needs(p); for (const k in now) if (p.need?.[k] === was[k]) p.need[k] = now[k]; }
/** 換了步程表，還沒出發的計畫都重新挑過夜的地方 */
function resleepAll() {
  setTable(state.lists.get('walk'));
  for (const v of state.lists.values()) if (v.kind === 'plan' && v.date >= today() && renight(structuredClone(v))) setPlan(p => resleep(p, () => renight(p)), v.id);
}

/* 加一站、改一站 */
/** 過夜的地方變了，那天之後自己填的出發時間就對不上了，改回自動 */
const resetStarts = (p, d) => { p.starts = p.starts.slice(0, 1 + p.stops.filter(s => s.night && s.d < d).length); };
function saveStop(f) {
  const i = f.dataset.i === '' ? null : +f.dataset.i, val = id => f.querySelector('#s-' + id), s = { name: val('name').value.trim() }, w = val('walk'), min = Math.round(+w?.value) || 0; if (!s.name) return;
  if (val('d')) Object.assign(s, { d: +val('d').value, rest: +val('rest').value, night: val('night').checked });
  $('#stop').close();
  setPlan(p => {
    const L = p.stops.at(-1).d; if (s.d !== undefined) s.d = Math.min(Math.max(s.d, 50), L - 50);
    const old = i === null ? null : p.stops[i]; if (i !== null && !old) return;
    const now = old ? { ...old, ...s, own: i > 0 && i < p.stops.length - 1 } : { ...s, own: true, kind: s.night ? 'hut' : 'mark' };
    if (old) p.stops[i] = now; else p.stops.push(now);
    p.stops.sort((a, b) => a.d - b.d);
    if (old && old.d !== now.d) for (const t of p.stops) if (t.walk?.[0] === old.d) t.walk = [now.d, t.walk[1]]; // 這一站挪了位置，下一站填的步程還是從這裡算起
    const prev = p.stops[p.stops.indexOf(now) - 1];
    if (w && prev) { if (min > 0) now.walk = [prev.d, min]; else if (w.dataset.had || now.d !== old?.d) delete now.walk; } // 清空就是改回自動
    if (s.d !== undefined && (!!old?.night !== s.night || (s.night && old.d !== s.d))) resetStarts(p, Math.min(old?.d ?? s.d, s.d));
  });
}
$('#stop').addEventListener('input', e => {
  const p = planNow(ui.plan), put = d => { $('#s-d').value = d; $('#s-at').textContent = where(p, d); };
  if (e.target.id === 's-d') $('#s-at').textContent = where(p, +e.target.value);
  if (e.target.id === 's-name' && $('#stopform').dataset.i === '') { // 新加的一站，選了路線上有的名字，就直接移到那裡
    const all = spots(p).filter(m => m[1] === e.target.value.trim()), hit = all.find(m => !p.stops.some(t => Math.abs(t.d - m[0]) < 100)) ?? all[0]; if (hit) put(hit[0]);
  }
});
/* 手指或滑鼠在高度圖上移動：顯示那裡是第幾公里、多高、幾點走到 */
function scrub(e) {
  const box = e.target.closest?.('[data-scrub] > div'), p = box && planNow(ui.plan); if (!p) return;
  const r = box.getBoundingClientRect(), c = course(p), v = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), t = whenAt(schedule(p), v * c.len), u = box.querySelector('u');
  u.hidden = false; u.style.left = `${v * 100}%`; $('#scrub').textContent = `${(v * c.len / 1000).toFixed(1)} 公里，${fmt(c.ele(v * c.len))} 公尺，${p.stops.some(s => s.night) ? `第 ${t.day + 1} 天 ` : ''}${clock(t.min)}`;
}
for (const t of ['pointerdown', 'pointermove']) view.addEventListener(t, scrub);
/* 海拔尺：點一條路線，或按著左右滑 */
function pickRule(b) {
  const id = b.dataset.v, t = state.tracks.get(id); if (!t || ui.rule === id && b.getAttribute('aria-pressed') === 'true') return; ui.rule = id;
  for (const e of b.parentElement.querySelectorAll('[data-act=rule]')) e.setAttribute('aria-pressed', e === b);
  for (const g of b.parentElement.querySelectorAll('svg g')) g.classList.toggle('on', g.dataset.id === id);
  $('#rulepick').innerHTML = rulePick(t);
}
view.addEventListener('pointermove', e => { if (!e.buttons || !e.target.closest?.('.ruler .in')) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-act=rule]'); if (b) pickRule(b); });

/* 傳給留守人 */
async function sendGuard(type) {
  const p = planNow(ui.plan), s = schedule(p), c = course(p), text = c ? planText(p, s, md) : p.text;
  if (s.back <= s.go) return toast('下山時間要比出發晚，請先到「時間」改好。', 6000);
  let msg = `【留守計畫】${p.title}\n出發：${when(s.go)}\n預計下山：${when(s.back)}\n最晚回報：${when(s.alarm)}\n隊員：${p.team || '未填'}\n電話：${p.phone || '未填'}\n交通：${p.car || '未填'}\n行程：${c ? '\n' : ''}${text || '未填'}`;
  if (p.exit) msg += `\n撤退和備案：${p.exit}`;
  if (ui.pos && !hosted) msg += `\n${when(ui.pos[2])} 的位置：${ui.pos[0]}, ${ui.pos[1]}`;
  msg += '\n\n超過最晚回報時間還聯絡不上我，請撥 119，並提供以上資料。';
  if (type === 'link') {
    const plan = { title: p.title, team: p.team, phone: p.phone, go: s.go, back: s.back, alarm: s.alarm, plan: c ? '' : p.text, car: p.car || undefined, exit: p.exit || undefined };
    if (ui.pos) plan.pos = ui.pos;
    if (c) plan.steps = steps(s);
    if (c?.map) { // 連結不能太長，路線縮到 70 點以內，形狀盡量不變
      const pts = c.pts.filter(q => q[0] <= c.one + 1).map(q => [q[2], q[3], null, null]); let tol = 8, few;
      do few = simplify(pts, tol *= 1.5, 1e9); while (few.length > 70);
      plan.route = encode(few);
    }
    msg = (guardUrl() || new URL('guard.html', location.href).href.split('#')[0]) + '#d=' + packPlan(plan);
  }
  const ok = await copy(msg); toast(ok ? '已複製，貼到 LINE 就能傳給家人' : '請長按下面的內容自行複製');
  if (ok && !p.done?.guard) setPlan(p => { (p.done ??= {}).guard = true; }, p.id);
}

/* 計畫書 */
let book = null;
async function openBook() {
  const p = planNow(ui.plan), dlg = $('#book'), shell = (body, foot = '') => { dlg.innerHTML = `<header><h2>計畫書</h2><button class="round" data-act="closebook" aria-label="關閉">${icon('x')}</button></header>${body}${foot}`; };
  shell('<div class="pages"><div class="bone a4"></div></div><p role="status">正在排版…</p>'); pop(dlg);
  try {
    const { makeBook } = await import('./planbook.js'), made = await makeBook(p, { gear: gearNow().items, climbs: climbs(p) }); if (!dlg.open) return;
    book = { ...made, name: safeName(`${p.title} 登山計畫書`) + '.pdf', urls: made.pages.map(b => URL.createObjectURL(b)) };
    const share = canShare('application/pdf');
    shell(`<div class="pages">${book.urls.map((u, i) => `<img src="${u}" alt="第 ${i + 1} 頁" width="1240" height="1754">`).join('')}</div>`,
      `<div class="row">${share ? `<button class="solid" data-act="bookshare">${icon('share-2')}分享 PDF</button>` : ''}<button class="${share ? '' : 'solid'}" data-act="bookfile">${icon('download')}下載 PDF</button></div>`);
  } catch (e) { console.error(e); shell('<p class="error" role="alert">計畫書做不出來。請檢查網路，關掉再試一次。</p>'); }
}
$('#book').addEventListener('close', () => { const old = book; book = null; setTimeout(() => { old?.urls.forEach(u => URL.revokeObjectURL(u)); if (!$('#book').open) $('#book').innerHTML = ''; }, 300); }); // 等它收完再清掉
/** 從打卡紀錄整理出登山經驗，放在計畫書最後 */
function climbs(p) {
  const s = ui.sum, all = [...state.checkins.values()].filter(c => byId.has(c.peakId)).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created), top = [...s.done].map(i => byId.get(i)).sort((a, b) => b.ele - a.ele)[0];
  const last = all.filter((c, i) => all.findIndex(x => x.peakId === c.peakId) === i).slice(0, 5).map(c => `${byId.get(c.peakId).name}（${slash(c.date)}）`).join('、');
  return { done: s.done.has(p.peak), text: top ? `登過 ${[s.big && `${s.big} 座百岳`, s.small && `${s.small} 座小百岳`].filter(Boolean).join('、')}，最高的是${top.name}，${fmt(top.ele)} 公尺。\n最近登上：${last}。` : '' };
}

/* ---------- GPX 上傳 ---------- */
let pending = [];
async function readFiles(files) {
  const list = [...files]; if (!list.length) return;
  const dlg = $('#review'); dlg.innerHTML = '<p role="status">正在讀取，找你登了哪些山…</p>'; if (!dlg.open) pop(dlg);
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
      ${p.tops.length ? `<p class="q">登頂打卡</p>${p.tops.map((t, j) => `<label class="check found" style="--i:${Math.min(j, 8)}"><input type="checkbox" id="r-top-${i}-${j}" ${t.d <= SURE ? 'checked' : ''}><span><b>${t.peak.name}</b><small>${t.d <= SURE ? '有到山頂' : `離山頂 ${fmt(t.d)} 公尺，有上去再勾`}${t.at ? `，${when(t.at)}` : ''}</small></span></label>`).join('')}` : '<p class="hint">這條路線沒有經過百岳或小百岳山頂。</p>'}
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
      for (const l of state.lists.values()) if (l.kind === 'plan' && !l.done?.gpx && date >= l.date && date <= addDays(schedule(l).last, 1)) setPlan(v => { (v.done ??= {}).gpx = true; }, l.id); // 計畫裡的「上傳 GPX」順便打勾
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
    if (lastId) { ui.fresh = { id: lastId, at: Date.now() }; openTrack(lastId); await settled(); if (!celebrate()) toast(`存好 ${n} 條軌跡，登頂 ${tops} 座`); } else toast('沒有新增軌跡');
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
  const box = $('#replay'); box.hidden = false; replayBack = document.activeElement; $('#app').inert = true; settle();
  $('#replay-top h2').textContent = t.name; $('#r-ele').textContent = '正在搭建地形…'; $('#r-dist').textContent = $('#r-time').textContent = ''; $('[data-act=rate]').textContent = '1 倍速';
  $('[data-act=closeReplay]').focus();
  try {
    const { createReplay } = await import('./replay.js');
    await document.fonts.load('900 44px "Peak Serif"', '山').catch(() => {});
    if (box.hidden) return;
    const r = await createReplay($('#stage'), t.segs.map(decode), ui.sum.done, f => {
      $('#r-ele').innerHTML = `<b>${fmt(f.ele)}</b> 公尺`; $('#r-dist').textContent = `${km(f.dist)} 公里`; $('#r-time').textContent = f.time ? when(f.time) : '';
      if (document.activeElement !== $('#r-seek') || f.playing) $('#r-seek').value = f.t * 1000;
      const b = $('[data-act=play]'), t = f.playing ? '暫停' : f.t === 1 ? '重播' : '播放'; if (b.getAttribute('aria-label') !== t) { b.setAttribute('aria-label', t); b.innerHTML = icon(f.playing ? 'pause' : 'play'); }
    });
    if (box.hidden) r.dispose(); else replay = r;
  } catch (e) { console.error(e); $('#r-ele').textContent = '這台裝置無法顯示 3D 畫面，或地形下載失敗。請檢查網路後再試一次。'; }
}
function closeReplay() { replay?.dispose(); replay = null; $('#stage').innerHTML = ''; $('#replay').hidden = true; $('#app').inert = false; replayBack?.focus?.(); settle(); }
$('#r-seek').addEventListener('input', e => replay?.seek(e.target.value / 1000));
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#replay').hidden) closeReplay(); else if (!document.querySelector('dialog[open]') && (ui.peak || ui.track || ui.plan)) acts.back(); } });

/* ---------- 成就通知 ---------- */
function celebrate() {
  const now = new Set(ACHIEVEMENTS.filter(a => a.at(ui.sum) >= a.goal).map(a => a.name)), fresh = unlocked ? [...now].filter(n => !unlocked.has(n)) : [];
  unlocked = now;
  if (fresh.length) toast(`解鎖成就：${fresh.slice(0, 3).join('、')}${fresh.length > 3 ? ` 等 ${fresh.length} 個` : ''}`, 6000);
  return fresh.length;
}

onChange(() => {
  ui.sum = summarize(state.checkins, state.tracks);
  draw();
});
const LINES = { // 最上面那一條要說什麼。沒寫的就是一切正常，不用說
  loading: () => '正在讀取紀錄…', blocked: () => '請先關掉其他開著這個網站的分頁', error: () => hosted ? '沒連上雲端，新紀錄先存在這台裝置' : '這個瀏覽器不能存紀錄',
  offline: () => account ? trouble() || '現在連不上，顯示的是上次的紀錄' : '現在連不上 NAS，顯示的是上次的紀錄',
  pending: () => account ? `還有 ${waiting()} 筆等著存到你的帳號${trouble() && '。' + trouble()}` : `還有 ${waiting()} 筆等著傳到 NAS`,
  expired: () => '登入過期了，新紀錄先存在這台裝置。<button class="link" data-act="me">重新登入</button>',
};
init(s => {
  if (s === 'busy' || s === 'idle') { ui.busy = s === 'busy'; $('.me')?.classList.toggle('busy', ui.busy); }
  else { ui.expired = s === 'expired'; status = LINES[s]?.() ?? ''; draw(); }
  const now = $('#me-sync'); if (now && s !== 'busy') now.innerHTML = syncLine();
  if (!['loading', 'blocked', 'busy', 'idle'].includes(s) && (hosted || unlocked === null)) celebrate(); // 記下開啟時已有的成就
});
meet(draw);
/* 剛打開：這台裝置的紀錄讀好了才畫，不然會先閃一下「還沒登過山」。讀太久就先放灰色的版面 */
const begin = () => { if (begun) return; begun = true; render(); refreshMap(); };
setTimeout(begin, 300);

/* ---------- 換上新版會重新載入頁面：記住正在看的地方和打到一半的字 ---------- */
const hot = window.claude?.hot, KEEP = ['tab', 'peak', 'track', 'plan', 'part', 'setup', 'kind', 'show', 'sort', 'q', 'log', 'year', 'month', 'day', 'prep'];
let again = 0; // 沒有人操作卻一直重新載入時，就不再還原，免得卡住
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { again = 0; }, true);
const snap = () => ({ n: again + 1, at: Object.fromEntries(KEEP.map(k => [k, ui[k]])), top: view.scrollTop, trail,
  text: [...view.querySelectorAll('input[id]:not([type=checkbox]),textarea[id],select[id]')].filter(typed).map(e => [e.id, e.value]) });
function restore(d) {
  again = d?.n | 0; if (!d?.at || again > 8) return;
  for (const k of KEEP) if (k in d.at) ui[k] = d.at[k];
  trail = ui.peak || ui.track || ui.plan ? d.trail ?? [] : []; render(); refreshMap();
  for (const [id, v] of d.text ?? []) {
    const e = document.getElementById(id); if (!e || !view.contains(e) || e.value === v) continue;
    e.value = v; if (e.matches('[data-live]')) e.dispatchEvent(new Event('change', { bubbles: true })); // 計畫的欄位沒有「儲存」可以按，打到一半的直接存起來
  }
  view.scrollTop = d.top ?? 0;
}
hot?.snapshot?.(snap); hot?.ready?.(restore);
/* 重新整理、換新版、登入、登出：回到原來的地方。重新打網址進來的，就從首頁開始 */
let was = null; try { was = JSON.parse(sessionStorage.getItem(BACK)); sessionStorage.removeItem(BACK); } catch { /* 無痕模式 */ }
if (was && !was.ours && !['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type)) was = null;
let touched = false; for (const t of ['pointerdown', 'keydown', 'wheel', 'popstate']) addEventListener(t, () => { touched = true; }, { capture: true, once: true, passive: true });
const resume = () => { begin(); if (steady) return; if (was && !touched) restore(was); steady = true; settle(); }; // 已經在按別的了，就不把人拉回去
opened.then(() => { if (state.empty) begin(); else resume(); }); // 紀錄就在這台裝置上的，不用等連線
ready.then(() => { resume(); if (was?.hello) welcome(); if (was?.say) toast(was.say, 5000); });
if (!hosted) addEventListener('pagehide', () => { if (!ours) mark(); });
matchMedia('(max-width: 820px)').addEventListener('change', () => { render(); map.map.invalidateSize(); });
/* ---------- 換新版：sw.js 在背後把新版整份下載好才通知。剛打開、還沒碰畫面就直接換；已經在用就先問 ---------- */
if (!hosted && 'serviceWorker' in navigator && location.protocol === 'https:') {
  const sw = navigator.serviceWorker;
  let had = !!sw.controller; // 第一次來的時候，背景程式裝好也會通知，那次不用重新載入
  sw.addEventListener('controllerchange', () => {
    if (!had) { had = true; return; }
    ours = true; mark(); location.reload();
  });
  sw.register('sw.js').then(reg => {
    const offer = () => { if (!reg.waiting || !sw.controller) return; newer = reg.waiting; if (!touched) acts.renew(); else draw(); };
    const watch = () => reg.installing?.addEventListener('statechange', offer);
    offer(); watch(); reg.addEventListener('updatefound', watch);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
window.awake = true; try { sessionStorage.removeItem('baiyue.again'); } catch { /* 無痕模式 */ } // 給 boot.js 看：順利打開了
