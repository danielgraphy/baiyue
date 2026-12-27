// 存紀錄的地方。
// 一般網站：存在這台裝置的瀏覽器（IndexedDB），用「備份」搬到別台。
// 用 Google 登入之後（cloud.js）：先存這台裝置，再傳到自己的帳號。每個帳號在這台裝置上各有一份，不會混在一起。
// 放在 NAS 時（nas/server.py）：先存這台裝置，再傳到 NAS；連不上就等連上再補傳。
// 放在 claude.ai 當私人頁面時：存到頁面自己的資料庫，手機和電腦會同步。
// 照片另外處理：這台裝置存 Blob；NAS 存 base64；claude.ai 放進頁面的檔案空間（assets），資料庫只記編號。
import { okPlan, okTable } from './plan.js';
import * as cloud from './cloud.js';
const KINDS = ['checkins', 'tracks', 'photos', 'lists']; // lists 放裝備清單、登山計畫、步程表，還有自己取的名字和頭貼
const PLAIN = KINDS.filter(k => k !== 'photos');
export const hosted = !!window.claude?.use; // 是否在 claude.ai 裡
const ls = { get(k) { try { return JSON.parse(localStorage.getItem('baiyue.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('baiyue.' + k, JSON.stringify(v)); } catch { /* 無痕模式 */ } }, drop(k) { try { localStorage.removeItem('baiyue.' + k); } catch { /* 無痕模式 */ } } };
/** 登入的帳號 { uid, name, email, photo }，沒登入是 null。登入和登出都會重新載入網頁，所以開著的時候不會變 */
export const account = hosted ? null : ls.get('account');

export const state = { checkins: new Map(), tracks: new Map(), photos: new Map(), lists: new Map(), mode: 'local', empty: true }; // empty：還沒讀到任何紀錄，不能當成「沒有登過」
const listeners = new Set();
export const onChange = f => listeners.add(f);
let hush = 0; // 一次寫很多筆時，全部寫完才更新畫面
const emit = () => { if (!hush) listeners.forEach(f => f()); };

let remote = null, assets = null, idb = null, nas = null, notify = () => {};
let peer = null; // 先存這台、再傳過去的對象：NAS 或自己的帳號
const moment = () => { let come; const wait = new Promise(r => { come = r; }); return { wait, come }; };
const loaded = moment();
/** 這台裝置的紀錄讀完了，才可以存 */
export const opened = loaded.wait;
const settled = moment();
/** 已經拿到雲端或 NAS 的最新紀錄，或確定連不上。改、刪、還原、備份都先等它，才不會用舊資料蓋掉別台裝置的 */
export const ready = settled.wait;

const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const HOME = 'baiyue', nameOf = uid => HOME + '-' + uid; // 沒登入時用 HOME，登入後每個帳號各有自己的一個
async function openIdb(name, onStatus = () => {}) {
  const r = indexedDB.open(name, 2);
  r.onupgradeneeded = () => [...KINDS, ...(name === HOME ? [] : ['meta'])].forEach(k => r.result.objectStoreNames.contains(k) || r.result.createObjectStore(k, { keyPath: 'id' }));
  r.onblocked = () => onStatus('blocked'); // 別的分頁還開著舊版，關掉後會自己繼續
  const db = await req(r);
  db.onversionchange = () => db.close();
  return db;
}

/* ---------- 照片 ---------- */
const toData = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => no(f.error); f.readAsDataURL(blob); });
const PHOTO = /^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/]+=*)$/;
function toBlob(data) {
  const m = PHOTO.exec(data); if (!m) throw new Error('照片內容不正確');
  const s = atob(m[2]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return new Blob([a], { type: m[1] });
}
const urls = new Map();
export function photoSrc(v) {
  if (v.asset) return '/_blob/' + encodeURIComponent(v.asset);
  if (!urls.has(v.id)) urls.set(v.id, URL.createObjectURL(v.blob));
  return urls.get(v.id);
}
const pack = async ({ blob, asset, ...v }) => ({ ...v, data: await toData(blob ?? await fetch(photoSrc({ asset })).then(r => { if (!r.ok) throw new Error('照片讀不到'); return r.blob(); })) });
const unpack = ({ data, ...v }) => ({ ...v, blob: toBlob(data) });
/** 存到 claude.ai，回傳實際存進資料庫的內容 */
async function toRemote(db, kind, { unsynced, blob, ...v }) {
  if (blob) {
    const a = await assets; if (!a) throw new Error('這裡現在不能存照片，請稍後再試');
    v.asset = (await a.upload(blob)).id;
  }
  await db.doc(`${kind}/${v.id}`).set(v);
  return v;
}
const table = (kind, mode, db = idb) => db.transaction(kind, mode).objectStore(kind);

/** onStatus('loading' | 'synced' | 'local' | 'error' | 'nas' | 'account' | 'pending' | 'offline' | 'expired' | 'blocked')；另外用 'busy' 和 'idle' 說正在傳、傳完了 */
export async function init(onStatus) {
  notify = onStatus;
  try {
    idb = await openIdb(account ? nameOf(account.uid) : HOME, onStatus);
    for (const k of KINDS) for (const v of await req(table(k, 'readonly').getAll())) state[k].set(v.id, v);
    if (account) mark = await req(table('meta', 'readonly').get('mark')) ?? null;
    navigator.storage?.persist?.().catch(() => {}); // 請瀏覽器不要自動清掉
  } catch { idb = null; }
  if (account) { peer = ACCOUNT; state.mode = 'account'; state.empty = !mark; }
  else if (hosted) state.empty = !KINDS.some(k => state[k].size);
  else { state.empty = false; if (nas = ls.get('nas')) peer = NAS; } // 以前連過，就算現在離線也當成 NAS 版
  loaded.come(); emit();
  if (account) {
    if (mark) setTimeout(settled.come, 3000); // 這台裝置有上次的紀錄，不用一直等
    return startSync();
  }
  if (!hosted) {
    setTimeout(settled.come, 3000); // 訊號不好時別讓人一直等，先以這台裝置的紀錄為準
    if (await findNas()) return startSync();
    settled.come();
    return onStatus(idb ? 'local' : 'error');
  }

  onStatus('loading');
  const lost = () => { state.empty = false; settled.come(); onStatus('error'); }, slow = setTimeout(lost, 15000);
  const db = await window.claude.use('db').catch(() => null);
  if (!db) { clearTimeout(slow); return lost(); }
  assets = window.claude.use('assets').catch(() => null); // 不等它，紀錄先顯示
  const seen = new Set();
  for (const kind of KINDS) {
    db.collection(kind).onSnapshot(async snap => {
      if (snap.metadata?.fromCache) return;
      const next = new Map(snap.docs.map(d => { const v = { ...d.data() }; return [v.id, v]; }));
      // 還沒傳上去的留著，等全部連好再一起補傳
      for (const v of state[kind].values()) if (v.unsynced && !next.has(v.id)) next.set(v.id, v);
      state[kind] = next; seen.add(kind);
      const first = !remote && seen.size === KINDS.length;
      if (first) { remote = db; state.mode = 'synced'; state.empty = false; clearTimeout(slow); settled.come(); onStatus('synced'); }
      emit();
      if (first) flush();
    }, () => onStatus('error'));
  }
}
let line = Promise.resolve();
/** 把還沒上雲端的補傳上去。一輪做完才做下一輪，照片才不會傳兩次 */
const flush = () => (line = line.then(async () => {
  for (const k of KINDS) for (const v of [...state[k].values()]) {
    if (!v.unsynced || state[k].get(v.id) !== v) continue; // 輪到它之前已經傳好、改過或刪掉了
    try {
      const clean = await toRemote(remote, k, v), now = state[k].get(v.id);
      if (now === v) state[k].set(v.id, clean);
      if (now) await cache(k, clean);
    } catch { notify('error'); }
  }
}));

/* ---------- NAS ---------- */
export const guardUrl = () => nas?.guardUrl || '';

async function api(path, opt = {}) {
  const r = await fetch('api/' + path, { cache: 'no-store', signal: AbortSignal.timeout(20000), ...opt });
  if (!r.ok) throw new Error('NAS ' + r.status);
  return r.json();
}
async function findNas() {
  try {
    const p = await api('ping', { signal: AbortSignal.timeout(5000) });
    if (p.app === 'baiyue') {
      // 第一次連上：這台裝置原有的紀錄全部要上傳。先一口氣全部標好，這時候新存的才不會漏掉
      const old = nas ? [] : KINDS.flatMap(k => [...state[k].values()].map(v => [k, { ...v, unsynced: true }]));
      for (const [k, v] of old) state[k].set(v.id, v);
      nas = { guardUrl: p.guardUrl }; peer = NAS;
      await Promise.all(old.map(([k, v]) => cache(k, v)));
      ls.set('nas', nas);
    }
  } catch { /* 沒有 NAS，或暫時連不上 */ }
  return nas;
}
const NAS = {
  mode: 'nas', lanes: 1, lost: '連不上 NAS，這筆還沒存好，請先不要關掉網頁',
  all: () => api('records'),
  drop: (kind, id) => api(`${kind}/${id}`, { method: 'DELETE' }),
  put: async (kind, v) => api(`${kind}/${v.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(kind === 'photos' ? await pack(v) : v) }),
  photo: async id => unpack(await api('photos/' + id)),
};

/* ---------- 自己的帳號 ---------- */
let mark = null; // 已經對到哪個時間。from 之後有變的才要再拿；top 是看過最新的一筆，when 是什麼時候看到它的
let got = null; // 這一輪從帳號拿到的變動
let met = false; // 已經看過帳號裡有什麼
let full = false; // 這台裝置放不下了
const mine = () => cloud.open(account.uid);
const ACCOUNT = {
  mode: 'account', lanes: 6, lost: '這個瀏覽器存不下，也連不上你的帳號。這筆還沒存好，請先不要關掉網頁',
  /** 帳號那邊只給有變的，和這台已經對好的拼起來，就是完整的一份 */
  async all() {
    await mine(); got = await cloud.changes(mark?.from); met = true;
    const out = Object.fromEntries(PLAIN.map(k => [k, new Map([...state[k]].filter(([, v]) => !v.unsynced))])), ids = new Set([...state.photos.values()].filter(v => !v.unsynced).map(v => v.id));
    got.pics = new Map();
    for (const { kind, id, gone, v } of got.list) if (kind === 'photos') { if (gone) ids.delete(id); else { ids.add(id); got.pics.set(id, v); } } else if (gone) out[kind]?.delete(id); else out[kind]?.set(id, v);
    return { ...Object.fromEntries(PLAIN.map(k => [k, [...out[k].values()]])), photoIds: [...ids] };
  },
  drop: async (kind, id) => { await mine(); return cloud.drop(kind, id); },
  put: async (kind, v) => { await mine(); return cloud.put(kind, v); },
  photo: async id => { await mine(); const blob = await cloud.photo(id); return blob && { ...got.pics.get(id), blob }; },
  /** 全部對好了才記下時間，中途斷掉的話下次會重拿；這台裝置放不下的也要重拿，所以不記。
      幾乎同時存進去的，出現的順序可能和時間對不上，所以先往回多看兩分鐘；過了一分鐘再看一次都沒有新的，才從最新那筆往後看 */
  async done() {
    const now = Date.now(), top = got.top ?? mark?.top ?? null, when = !mark || String(top) !== String(mark.top) ? now : mark.when;
    const safe = top && (now - when > 60000 ? top : [top[0] - 120, 0]), from = mark?.from ?? null;
    mark = { id: 'mark', top, when, from: safe && (!from || safe[0] > from[0] || (safe[0] === from[0] && safe[1] > from[1])) ? safe : from };
    if (idb && !full) await req(table('meta', 'readwrite').put(mark)).catch(() => {});
    await tidyHome();
  },
};

/* ---------- 同步：NAS 和帳號走同樣的步驟 ---------- */
const BIN = account ? 'deleted.' + account.uid : 'deleted';
let gone = ls.get(BIN) ?? []; // 還沒通知對方的刪除
let absent = 0; // 對方有、這台還沒抓下來的照片數
export const waiting = () => gone.length + KINDS.reduce((n, k) => n + [...state[k].values()].filter(v => v.unsynced).length, 0);
let why = '';
/** 存不上去的原因，給人看的一句話 */
export const trouble = () => why;

let stopped = false; // 正在登出或刪除帳號，不要再傳了
let chain = Promise.resolve(); // 一次只做一件事，避免新舊資料互相蓋掉
let queued = null; // 已經排了一次還沒開始，就不用再排
export const sync = () => (queued ??= chain = chain.then(() => { queued = null; return syncOnce(); }));
async function syncOnce() {
  if (stopped) return;
  const slow = setTimeout(() => notify('busy'), 400); // 很快就好的不用說，拖到 0.4 秒才讓人知道正在傳
  try {
    const all = await peer.all(), away = new Set(gone.map(g => g.id)), write = [], wipe = [];
    // 以對方的為準，加上這台還沒傳的。這一段中間不能停下來等，不然剛好在這時候存的會被蓋掉
    for (const k of PLAIN) {
      const old = state[k], next = new Map((all[k] ?? []).filter(v => !away.has(v.id)).map(v => [v.id, v]));
      for (const v of old.values()) if (v.unsynced) next.set(v.id, v);
      const diff = [...next.values()].filter(v => old.get(v.id) !== v && JSON.stringify(old.get(v.id)) !== JSON.stringify(v)), lost = [...old.keys()].filter(id => !next.has(id));
      if (!diff.length && !lost.length) continue;
      state[k] = next; write.push(...diff.map(v => [k, v])); wipe.push(...lost.map(id => [k, id]));
    }
    // 照片存了就不會改，只要比對編號：對方已刪的拿掉，少的等一下再抓
    const ids = new Set((all.photoIds ?? []).filter(id => !away.has(id)));
    for (const v of [...state.photos.values()]) if (!v.unsynced && !ids.has(v.id)) { state.photos.delete(v.id); wipe.push(['photos', v.id]); }
    absent = [...ids].filter(id => !state.photos.has(id)).length;
    const first = state.empty; state.empty = false; settled.come();
    if (first || write.length || wipe.length) emit();
    await Promise.all([...write.map(([k, v]) => keep(k, v)), ...wipe.map(([k, id]) => erase(k, id).catch(() => {}))]);

    // 把這台裝置刪掉的、新增的和改過的傳過去
    for (const g of [...gone]) { await peer.drop(g.kind, g.id); gone = gone.filter(x => x !== g); ls.set(BIN, gone); }
    const todo = KINDS.flatMap(k => [...state[k].values()].filter(v => v.unsynced).map(v => [k, v])); let stop = null, bad = '';
    await Promise.all(Array.from({ length: peer.lanes }, async () => {
      for (let x; !stop && (x = todo.shift());) {
        const [k, v] = x; if (state[k].get(v.id) !== v) continue; // 輪到它之前又改過或刪掉了，下一輪會處理
        const { unsynced, ...clean } = v;
        try { await peer.put(k, clean); } catch (e) { if (e.skip) bad ||= e.message; else stop = e; continue; } // 只有這一筆有問題的話，其他的繼續傳
        if (state[k].get(v.id) === v) { state[k].set(v.id, clean); await keep(k, clean); } // 傳的途中又改過，就留著下次再傳
      }
    }));
    if (stop) throw stop;

    const need = [...ids].filter(id => !state.photos.has(id) && !gone.some(g => g.id === id));
    while (need.length) {
      await Promise.all(need.splice(0, 6).map(async id => { const v = await peer.photo(id); absent--; if (v) { state.photos.set(id, v); await keep('photos', v); } }));
      emit();
    }
    absent = 0; why = bad; await peer.done?.();
    notify(waiting() ? 'pending' : peer.mode);
  } catch (e) { why = e.say ?? ''; state.empty = false; settled.come(); notify(e.expired ? 'expired' : waiting() ? 'pending' : 'offline'); }
  finally { clearTimeout(slow); notify('idle'); }
}
function startSync() {
  state.mode = peer.mode; emit();
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (waiting() && !document.hidden) sync(); }, 30000);
  return sync();
}

/* ---------- 登入、登出 ---------- */
/** 記下登入的帳號。接著要重新載入網頁，才會換成這個帳號的紀錄 */
export const enter = who => ls.set('account', who);
/** 登出：把這台裝置上這個帳號的紀錄全部清掉，帳號裡的不動。wipe 是連帳號裡的也全部刪掉 */
export async function leave(wipe) {
  stopped = true;
  if (wipe) try { await chain; await mine(); await cloud.wipe(); } catch (e) { stopped = false; throw e; }
  else await cloud.forget();
  idb?.close(); idb = null;
  await new Promise(ok => { const r = indexedDB.deleteDatabase(nameOf(account.uid)); r.onsuccess = r.onerror = ok; setTimeout(ok, 4000); });
  for (const k of ['account', 'moving', BIN]) ls.drop(k);
}
/** 沒登入時留在這台裝置上的紀錄，還沒放進帳號的 → [[種類, 紀錄], …]。帳號裡已經有的（例如裝備清單）不算 */
export async function strays() {
  await ready; if (!account || !idb || !met) return [];
  const db = await openIdb(HOME), out = [], sent = new Set(moved().map(String));
  try { for (const k of KINDS) for (const v of await req(table(k, 'readonly', db).getAll())) if (!state[k].has(v.id) && !sent.has(k + ',' + v.id)) out.push([k, tidy(v)]); } finally { db.close(); }
  return out.some(([, v]) => v.id !== 'me') ? out : []; // 只有名字和頭貼就不用問
}
const moved = () => { const m = ls.get('moving'); return m?.uid === account.uid ? m.ids : []; }; // 已經放進帳號、還沒從原來的地方拿掉的
let adopting = false;
/** 把它們放進帳號。全部傳上去之後，才會從原來的地方拿掉 */
export async function adopt() {
  const list = await strays(), ids = moved(); adopting = true; hush++;
  try { for (const [k, v] of list) { await save(k, v); ids.push([k, v.id]); ls.set('moving', { uid: account.uid, ids }); } } finally { adopting = false; hush--; emit(); sync(); }
  return list.length;
}
async function tidyHome() {
  const ids = moved(); if (!ids.length || adopting || waiting()) return;
  try {
    const db = await openIdb(HOME);
    try { for (const [k, id] of ids) await req(table(k, 'readwrite', db).delete(id)); } finally { db.close(); }
    ls.drop('moving');
  } catch { /* 下次對完再清 */ }
}

const cache = async (kind, v) => { if (idb) await req(table(kind, 'readwrite').put(v)); };
const erase = async (kind, id) => { if (idb) await req(table(kind, 'readwrite').delete(id)); };
const keep = (kind, v) => cache(kind, v).catch(() => { full = true; }); // 對方已經有了，這台裝置放不下也沒關係

export async function save(kind, v) {
  await loaded.wait;
  if (peer) {
    if (gone.some(g => g.id === v.id)) { gone = gone.filter(g => g.id !== v.id); ls.set(BIN, gone); } // 刪掉又加回來的，不用再通知對方刪
    v = { ...v, unsynced: true }; state[kind].set(v.id, v); emit(); setTimeout(() => { if (waiting()) notify('pending'); }, 1500); // 通常一下就傳好了，拖到 1.5 秒才說還在等
    const kept = idb && await cache(kind, v).then(() => true, () => false), done = sync();
    if (!kept) { await done; if (state[kind].get(v.id)?.unsynced) throw new Error(peer.lost); }
    return;
  }
  if (remote) { v = await toRemote(remote, kind, v); cache(kind, v).catch(() => {}); }
  else {
    if (hosted) v = { ...v, unsynced: true };
    if (!idb) throw new Error('這個瀏覽器不允許儲存資料（可能是無痕模式）');
    await cache(kind, v);
    if (peer) return save(kind, v); // 寫到一半剛好第一次連上 NAS，也要傳過去
  }
  state[kind].set(v.id, v);
  emit();
  if (v.unsynced && remote) flush(); // 寫到一半剛好連上雲端，也要傳上去
}

export async function remove(kind, id) {
  await ready;
  if (state[kind].get(id)?.unsynced) await line; // 正在補傳到雲端的，先傳完再刪，不然刪了又會跑回來
  const old = state[kind].get(id);
  if (remote) {
    await remote.doc(`${kind}/${id}`).delete();
    if (old?.asset) await (await assets)?.delete(old.asset).catch(() => {});
  } else if (hosted && old && !old.unsynced) throw new Error('沒連上雲端，現在不能刪除，請稍後再試');
  if (peer) { gone.push({ kind, id }); ls.set(BIN, gone); }
  state[kind].delete(id);
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  emit();
  if (peer) sync();
  await erase(kind, id);
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const tidy = ({ unsynced, ...v }) => v;
/** 回傳 { text, missed, cut }：missed 是沒放進備份的照片數；cut 表示沒連上雲端，只備份到這台裝置的紀錄 */
export async function exportAll() {
  await ready; if (absent) await sync(); // 還有照片沒抓下來，先抓齊
  const out = { app: 'baiyue', version: 2, exported: new Date().toISOString() }; let missed = absent;
  for (const k of PLAIN) out[k] = [...state[k].values()].map(tidy);
  out.photos = [];
  for (const v of state.photos.values()) try { out.photos.push(await pack(tidy(v))); } catch { missed++; }
  return { text: JSON.stringify(out), missed, cut: hosted && !remote };
}

/** 匯入備份：已經有的紀錄會跳過，不會蓋掉 */
export async function importAll(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('這不是備份檔'); }
  if (data?.app !== 'baiyue') throw new Error('這不是撥雲見山的備份檔');
  const ok = {
    checkins: v => typeof v.peakId === 'string' && /^\d{4}-\d\d-\d\d$/.test(v.date),
    tracks: v => Array.isArray(v.segs) && v.segs.every(s => typeof s === 'string') && v.stats,
    photos: v => typeof v.checkinId === 'string' && PHOTO.test(v.data),
    lists: v => v.id === 'gear' ? Array.isArray(v.items) : v.id === 'walk' ? okTable(v) : v.id === 'me' ? typeof v.name === 'string' && v.name.length <= 40 && (!v.photo || PHOTO.test(v.photo)) : okPlan(v),
  };
  await ready; // 先知道哪些已經有了
  let n = 0; hush++;
  try {
    for (const kind of KINDS) for (const v of data[kind] ?? []) {
      if (!/^[a-z0-9]+$/.test(v?.id ?? '') || !ok[kind](v) || state[kind].has(v.id)) continue;
      await save(kind, kind === 'photos' ? unpack(tidy(v)) : tidy(v)); n++;
    }
  } finally { hush--; emit(); }
  return n;
}
