// 存紀錄的地方。
// 一般網站：存在這台裝置的瀏覽器（IndexedDB），用「備份」搬到別台。
// 放在 NAS 時（nas/server.py）：先存這台裝置，再傳到 NAS；連不上就等連上再補傳。
// 放在 claude.ai 當私人頁面時：存到頁面自己的資料庫，手機和電腦會同步。
// 照片另外處理：這台裝置存 Blob；NAS 存 base64；claude.ai 放進頁面的檔案空間（assets），資料庫只記編號。
const KINDS = ['checkins', 'tracks', 'photos', 'lists'];
const PLAIN = KINDS.filter(k => k !== 'photos');
export const hosted = !!window.claude?.use; // 是否在 claude.ai 裡

export const state = { checkins: new Map(), tracks: new Map(), photos: new Map(), lists: new Map(), mode: 'local' };
const listeners = new Set();
export const onChange = f => listeners.add(f);
let hush = 0; // 一次寫很多筆時，全部寫完才更新畫面
const emit = () => { if (!hush) listeners.forEach(f => f()); };

let remote = null, assets = null, idb = null, nas = null, notify = () => {};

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
  try {
    idb = await openIdb(onStatus);
    for (const k of KINDS) for (const v of await req(table(k, 'readonly').getAll())) state[k].set(v.id, v);
    navigator.storage?.persist?.().catch(() => {}); // 請瀏覽器不要自動清掉
  } catch { idb = null; }
  emit();
  if (!hosted) {
    notify = onStatus;
    if (await findNas()) return startNas();
    return onStatus(idb ? 'local' : 'error');
  }

  onStatus('loading');
  const slow = setTimeout(() => onStatus('error'), 15000);
  const db = await window.claude.use('db').catch(() => null);
  if (!db) { clearTimeout(slow); return onStatus('error'); }
  assets = window.claude.use('assets').catch(() => null); // 不等它，紀錄先顯示
  const seen = new Set();
  for (const kind of KINDS) {
    db.collection(kind).onSnapshot(async snap => {
      if (snap.metadata?.fromCache) return;
      const next = new Map(snap.docs.map(d => { const v = { ...d.data() }; return [v.id, v]; }));
      // 還沒傳上去的留著，等全部連好再一起補傳
      for (const v of state[kind].values()) if (v.unsynced && !next.has(v.id)) next.set(v.id, v);
      state[kind] = next; seen.add(kind);
      const ready = !remote && seen.size === KINDS.length;
      if (ready) { remote = db; state.mode = 'synced'; clearTimeout(slow); onStatus('synced'); }
      emit();
      if (ready) for (const k of KINDS) for (const v of [...state[k].values()].filter(v => v.unsynced)) {
        try { const clean = await toRemote(db, k, v); if (state[k].get(v.id) === v) state[k].set(v.id, clean); await cache(k, clean); } catch { onStatus('error'); }
      }
    }, () => onStatus('error'));
  }
}

/* ---------- NAS ---------- */
const ls = { get(k) { try { return JSON.parse(localStorage.getItem('baiyue.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('baiyue.' + k, JSON.stringify(v)); } catch { /* 無痕模式 */ } } };
let gone = ls.get('deleted') ?? []; // 還沒通知 NAS 的刪除
export const waiting = () => gone.length + KINDS.reduce((n, k) => n + [...state[k].values()].filter(v => v.unsynced).length, 0);
export const guardUrl = () => nas?.guardUrl || '';

async function api(path, opt = {}) {
  const r = await fetch('api/' + path, { cache: 'no-store', signal: AbortSignal.timeout(20000), ...opt });
  if (!r.ok) throw new Error('NAS ' + r.status);
  return r.json();
}
async function findNas() {
  nas = ls.get('nas'); // 以前連過，就算現在離線也當成 NAS 版
  try {
    const p = await api('ping', { signal: AbortSignal.timeout(5000) });
    if (p.app === 'baiyue') {
      // 第一次連上：這台裝置原有的紀錄全部要上傳
      if (!nas) for (const k of KINDS) for (const v of [...state[k].values()]) { const w = { ...v, unsynced: true }; state[k].set(v.id, w); await cache(k, w); }
      nas = { guardUrl: p.guardUrl }; ls.set('nas', nas);
    }
  } catch { /* 沒有 NAS，或暫時連不上 */ }
  return nas;
}
let chain = Promise.resolve(); // 一次只做一件事，避免新舊資料互相蓋掉
let queued = null; // 已經排了一次還沒開始，就不用再排
export const sync = () => (queued ??= chain = chain.then(() => { queued = null; return syncOnce(); }));
async function syncOnce() {
  try {
    for (const g of [...gone]) { await api(`${g.kind}/${g.id}`, { method: 'DELETE' }); gone = gone.filter(x => x !== g); ls.set('deleted', gone); }
    for (const k of KINDS) for (const v of [...state[k].values()].filter(v => v.unsynced)) {
      const { unsynced, ...clean } = v;
      await api(`${k}/${v.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(k === 'photos' ? await pack(clean) : clean) });
      if (state[k].get(v.id) === v) { state[k].set(v.id, clean); await cache(k, clean); } // 傳的途中又改過，就留著下次再傳
    }
    const all = await api('records'); let changed = false;
    for (const k of PLAIN) {
      const next = new Map((all[k] ?? []).filter(v => !gone.some(g => g.id === v.id)).map(v => [v.id, v]));
      for (const v of state[k].values()) if (v.unsynced) next.set(v.id, v);
      if (JSON.stringify([...next].sort()) === JSON.stringify([...state[k]].sort())) continue;
      changed = true;
      for (const id of state[k].keys()) if (!next.has(id) && idb) await req(table(k, 'readwrite').delete(id));
      for (const v of next.values()) await cache(k, v);
      state[k] = next;
    }
    // 照片存了就不會改，只要比對編號：少的抓下來，NAS 上已刪的拿掉
    const ids = new Set((all.photoIds ?? []).filter(id => !gone.some(g => g.id === id)));
    for (const v of [...state.photos.values()]) if (!v.unsynced && !ids.has(v.id)) { state.photos.delete(v.id); if (idb) await req(table('photos', 'readwrite').delete(v.id)); changed = true; }
    if (changed) emit();
    const need = [...ids].filter(id => !state.photos.has(id));
    while (need.length) {
      await Promise.all(need.splice(0, 6).map(async id => { const v = unpack(await api('photos/' + id)); state.photos.set(id, v); await cache('photos', v); }));
      emit();
    }
    notify(waiting() ? 'pending' : 'nas');
  } catch { notify(waiting() ? 'pending' : 'offline'); }
}
function startNas() {
  state.mode = 'nas'; emit();
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (waiting() && !document.hidden) sync(); }, 30000);
  return sync();
}

const cache = async (kind, v) => { if (idb) await req(table(kind, 'readwrite').put(v)); };

export async function save(kind, v) {
  if (nas) {
    v = { ...v, unsynced: true };
    await cache(kind, v); state[kind].set(v.id, v); emit(); notify('pending');
    const done = sync();
    if (!idb) { await done; if (state[kind].get(v.id)?.unsynced) throw new Error('連不上 NAS，這筆還沒存好，請先不要關掉網頁'); }
    return;
  }
  if (remote) { v = await toRemote(remote, kind, v); cache(kind, v).catch(() => {}); }
  else {
    if (hosted) v = { ...v, unsynced: true };
    if (!idb) throw new Error('這個瀏覽器不允許儲存資料（可能是無痕模式）');
    await cache(kind, v);
  }
  state[kind].set(v.id, v);
  emit();
}

export async function remove(kind, id) {
  const old = state[kind].get(id);
  if (remote) {
    await remote.doc(`${kind}/${id}`).delete();
    if (old?.asset) await (await assets)?.delete(old.asset).catch(() => {});
  }
  if (idb) await req(table(kind, 'readwrite').delete(id));
  state[kind].delete(id);
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  if (nas) { gone.push({ kind, id }); ls.set('deleted', gone); sync(); }
  emit();
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const tidy = ({ unsynced, ...v }) => v;
/** 回傳 { text, missed }，missed 是讀不到、沒放進備份的照片數 */
export async function exportAll() {
  const out = { app: 'baiyue', version: 2, exported: new Date().toISOString() }; let missed = 0;
  for (const k of PLAIN) out[k] = [...state[k].values()].map(tidy);
  out.photos = [];
  for (const v of state.photos.values()) try { out.photos.push(await pack(tidy(v))); } catch { missed++; }
  return { text: JSON.stringify(out), missed };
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
    lists: v => v.id === 'gear' && Array.isArray(v.items),
  };
  let n = 0; hush++;
  try {
    for (const kind of KINDS) for (const v of data[kind] ?? []) {
      if (!/^[a-z0-9]+$/.test(v?.id ?? '') || !ok[kind](v) || state[kind].has(v.id)) continue;
      await save(kind, kind === 'photos' ? unpack(tidy(v)) : tidy(v)); n++;
    }
  } finally { hush--; emit(); }
  return n;
}
