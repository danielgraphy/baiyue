// 存紀錄的地方。
// 一般網站：存在這台裝置的瀏覽器（IndexedDB），用「備份」搬到別台。
// 放在 NAS 時（nas/server.py）：先存這台裝置，再傳到 NAS；連不上就等連上再補傳。
// 放在 claude.ai 當私人頁面時：存到頁面自己的資料庫，手機和電腦會同步。
// 照片另外處理：這台裝置存 Blob；NAS 存 base64；claude.ai 放進頁面的檔案空間（assets），資料庫只記編號。
import { okPlan, okTable } from './plan.js';
const KINDS = ['checkins', 'tracks', 'photos', 'lists']; // lists 放裝備清單、登山計畫和步程表
const PLAIN = KINDS.filter(k => k !== 'photos');
export const hosted = !!window.claude?.use; // 是否在 claude.ai 裡

export const state = { checkins: new Map(), tracks: new Map(), photos: new Map(), lists: new Map(), mode: 'local' };
const listeners = new Set();
export const onChange = f => listeners.add(f);
let hush = 0; // 一次寫很多筆時，全部寫完才更新畫面
const emit = () => { if (!hush) listeners.forEach(f => f()); };

let remote = null, assets = null, idb = null, nas = null, notify = () => {};
const moment = () => { let come; const wait = new Promise(r => { come = r; }); return { wait, come }; };
const loaded = moment(); // 這台裝置的紀錄讀完了，才可以存
const settled = moment();
/** 已經拿到雲端或 NAS 的最新紀錄，或確定連不上。改、刪、還原、備份都先等它，才不會用舊資料蓋掉別台裝置的 */
export const ready = settled.wait;

const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function openIdb(onStatus) {
  const r = indexedDB.open('baiyue', 2);
  r.onupgradeneeded = () => KINDS.forEach(k => r.result.objectStoreNames.contains(k) || r.result.createObjectStore(k, { keyPath: 'id' }));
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
const table = (kind, mode) => idb.transaction(kind, mode).objectStore(kind);

/** onStatus('loading' | 'synced' | 'local' | 'error') */
export async function init(onStatus) {
  notify = onStatus;
  try {
    idb = await openIdb(onStatus);
    for (const k of KINDS) for (const v of await req(table(k, 'readonly').getAll())) state[k].set(v.id, v);
    navigator.storage?.persist?.().catch(() => {}); // 請瀏覽器不要自動清掉
  } catch { idb = null; }
  if (!hosted) nas = ls.get('nas'); // 以前連過，就算現在離線也當成 NAS 版
  loaded.come(); emit();
  if (!hosted) {
    setTimeout(settled.come, 3000); // 訊號不好時別讓人一直等，先以這台裝置的紀錄為準
    if (await findNas()) return startNas();
    settled.come();
    return onStatus(idb ? 'local' : 'error');
  }

  onStatus('loading');
  const slow = setTimeout(() => { settled.come(); onStatus('error'); }, 15000);
  const db = await window.claude.use('db').catch(() => null);
  if (!db) { clearTimeout(slow); settled.come(); return onStatus('error'); }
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
      if (first) { remote = db; state.mode = 'synced'; clearTimeout(slow); settled.come(); onStatus('synced'); }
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
const ls = { get(k) { try { return JSON.parse(localStorage.getItem('baiyue.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('baiyue.' + k, JSON.stringify(v)); } catch { /* 無痕模式 */ } } };
let gone = ls.get('deleted') ?? []; // 還沒通知 NAS 的刪除
let absent = 0; // NAS 上有、這台還沒抓下來的照片數
export const waiting = () => gone.length + KINDS.reduce((n, k) => n + [...state[k].values()].filter(v => v.unsynced).length, 0);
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
      nas = { guardUrl: p.guardUrl };
      await Promise.all(old.map(([k, v]) => cache(k, v)));
      ls.set('nas', nas);
    }
  } catch { /* 沒有 NAS，或暫時連不上 */ }
  return nas;
}
let chain = Promise.resolve(); // 一次只做一件事，避免新舊資料互相蓋掉
let queued = null; // 已經排了一次還沒開始，就不用再排
export const sync = () => (queued ??= chain = chain.then(() => { queued = null; return syncOnce(); }));
async function syncOnce() {
  try {
    const all = await api('records'), away = new Set(gone.map(g => g.id)), write = [], wipe = [];
    // 以 NAS 上的為準，加上這台還沒傳的。這一段中間不能停下來等，不然剛好在這時候存的會被蓋掉
    for (const k of PLAIN) {
      const old = state[k], next = new Map((all[k] ?? []).filter(v => !away.has(v.id)).map(v => [v.id, v]));
      for (const v of old.values()) if (v.unsynced) next.set(v.id, v);
      const diff = [...next.values()].filter(v => old.get(v.id) !== v && JSON.stringify(old.get(v.id)) !== JSON.stringify(v)), lost = [...old.keys()].filter(id => !next.has(id));
      if (!diff.length && !lost.length) continue;
      state[k] = next; write.push(...diff.map(v => [k, v])); wipe.push(...lost.map(id => [k, id]));
    }
    // 照片存了就不會改，只要比對編號：NAS 上已刪的拿掉，少的等一下再抓
    const ids = new Set((all.photoIds ?? []).filter(id => !away.has(id)));
    for (const v of [...state.photos.values()]) if (!v.unsynced && !ids.has(v.id)) { state.photos.delete(v.id); wipe.push(['photos', v.id]); }
    absent = [...ids].filter(id => !state.photos.has(id)).length;
    settled.come();
    if (write.length || wipe.length) emit();
    await Promise.all([...write.map(([k, v]) => keep(k, v)), ...wipe.map(([k, id]) => erase(k, id).catch(() => {}))]);

    // 把這台裝置刪掉的、新增的和改過的傳過去
    for (const g of [...gone]) { await api(`${g.kind}/${g.id}`, { method: 'DELETE' }); gone = gone.filter(x => x !== g); ls.set('deleted', gone); }
    for (const k of KINDS) for (const v of [...state[k].values()]) {
      if (!v.unsynced || state[k].get(v.id) !== v) continue; // 輪到它之前又改過或刪掉了，下一輪會處理
      const { unsynced, ...clean } = v;
      await api(`${k}/${v.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(k === 'photos' ? await pack(clean) : clean) });
      if (state[k].get(v.id) === v) { state[k].set(v.id, clean); await keep(k, clean); } // 傳的途中又改過，就留著下次再傳
    }

    const need = [...ids].filter(id => !state.photos.has(id) && !gone.some(g => g.id === id));
    while (need.length) {
      await Promise.all(need.splice(0, 6).map(async id => { const v = unpack(await api('photos/' + id)); state.photos.set(id, v); absent--; await keep('photos', v); }));
      emit();
    }
    absent = 0;
    notify(waiting() ? 'pending' : 'nas');
  } catch { settled.come(); notify(waiting() ? 'pending' : 'offline'); }
}
function startNas() {
  state.mode = 'nas'; emit();
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (waiting() && !document.hidden) sync(); }, 30000);
  return sync();
}

const cache = async (kind, v) => { if (idb) await req(table(kind, 'readwrite').put(v)); };
const erase = async (kind, id) => { if (idb) await req(table(kind, 'readwrite').delete(id)); };
const keep = (kind, v) => cache(kind, v).catch(() => {}); // NAS 上已經有了，這台裝置放不下也沒關係

export async function save(kind, v) {
  await loaded.wait;
  if (nas) {
    v = { ...v, unsynced: true }; state[kind].set(v.id, v); emit(); setTimeout(() => { if (waiting()) notify('pending'); }, 1500); // 通常一下就傳好了，拖到 1.5 秒才說還在等
    const kept = idb && await cache(kind, v).then(() => true, () => false), done = sync();
    if (!kept) { await done; if (state[kind].get(v.id)?.unsynced) throw new Error('連不上 NAS，這筆還沒存好，請先不要關掉網頁'); }
    return;
  }
  if (remote) { v = await toRemote(remote, kind, v); cache(kind, v).catch(() => {}); }
  else {
    if (hosted) v = { ...v, unsynced: true };
    if (!idb) throw new Error('這個瀏覽器不允許儲存資料（可能是無痕模式）');
    await cache(kind, v);
    if (nas) return save(kind, v); // 寫到一半剛好第一次連上 NAS，也要傳過去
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
  if (nas) { gone.push({ kind, id }); ls.set('deleted', gone); }
  state[kind].delete(id);
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  emit();
  if (nas) sync();
  await erase(kind, id);
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const tidy = ({ unsynced, ...v }) => v;
/** 回傳 { text, missed, cut }：missed 是沒放進備份的照片數；cut 表示沒連上雲端，只備份到這台裝置的紀錄 */
export async function exportAll() {
  await ready; if (absent) await sync(); // NAS 上還有照片沒抓下來，先抓齊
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
    lists: v => v.id === 'gear' ? Array.isArray(v.items) : v.id === 'walk' ? okTable(v) : okPlan(v),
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
