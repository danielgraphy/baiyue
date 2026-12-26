// 存紀錄的地方。
// 一般網站：存在這台裝置的瀏覽器（IndexedDB），用「備份」搬到別台。
// 放在 NAS 時（nas/server.py）：先存這台裝置，再傳到 NAS；連不上就等連上再補傳。
// 放在 claude.ai 當私人頁面時：存到頁面自己的資料庫，手機和電腦會同步。
const KINDS = ['checkins', 'tracks'];
export const hosted = !!window.claude?.use; // 是否在 claude.ai 裡

export const state = { checkins: new Map(), tracks: new Map(), mode: 'local' };
const listeners = new Set();
export const onChange = f => listeners.add(f);
const emit = () => listeners.forEach(f => f());

let remote = null, idb = null, nas = null, notify = () => {};

const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function openIdb() {
  const r = indexedDB.open('baiyue', 1);
  r.onupgradeneeded = () => KINDS.forEach(k => r.result.createObjectStore(k, { keyPath: 'id' }));
  return req(r);
}
const table = (kind, mode) => idb.transaction(kind, mode).objectStore(kind);

/** onStatus('loading' | 'synced' | 'local' | 'error') */
export async function init(onStatus) {
  try {
    idb = await openIdb();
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
  const seen = new Set();
  for (const kind of KINDS) {
    db.collection(kind).onSnapshot(async snap => {
      if (snap.metadata?.fromCache) return;
      const next = new Map(snap.docs.map(d => { const v = { ...d.data() }; return [v.id, v]; }));
      // 之前沒連上時存在本機的，補傳上去
      const waiting = seen.has(kind) ? [] : [...state[kind].values()].filter(v => v.unsynced && !next.has(v.id));
      seen.add(kind);
      for (const v of waiting) next.set(v.id, v);
      state[kind] = next;
      if (seen.size === KINDS.length) { remote = db; state.mode = 'synced'; clearTimeout(slow); onStatus('synced'); }
      emit();
      for (const v of waiting) {
        const { unsynced, ...clean } = v;
        try { await db.doc(`${kind}/${v.id}`).set(clean); await cache(kind, clean); } catch { onStatus('error'); }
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
export const sync = () => (chain = chain.then(syncOnce, syncOnce));
async function syncOnce() {
  try {
    for (const g of [...gone]) { await api(`${g.kind}/${g.id}`, { method: 'DELETE' }); gone = gone.filter(x => x !== g); ls.set('deleted', gone); }
    for (const k of KINDS) for (const v of [...state[k].values()].filter(v => v.unsynced)) {
      const { unsynced, ...clean } = v;
      await api(`${k}/${v.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(clean) });
      if (state[k].get(v.id) === v) { state[k].set(v.id, clean); await cache(k, clean); } // 傳的途中又改過，就留著下次再傳
    }
    const all = await api('records'); let changed = false;
    for (const k of KINDS) {
      const next = new Map(all[k].filter(v => !gone.some(g => g.id === v.id)).map(v => [v.id, v]));
      for (const v of state[k].values()) if (v.unsynced) next.set(v.id, v);
      if (JSON.stringify([...next].sort()) === JSON.stringify([...state[k]].sort())) continue;
      changed = true;
      for (const id of state[k].keys()) if (!next.has(id) && idb) await req(table(k, 'readwrite').delete(id));
      for (const v of next.values()) await cache(k, v);
      state[k] = next;
    }
    if (changed) emit();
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
  if (remote) { await remote.doc(`${kind}/${v.id}`).set(v); cache(kind, v).catch(() => {}); }
  else {
    if (hosted) v = { ...v, unsynced: true };
    if (!idb) throw new Error('這個瀏覽器不允許儲存資料（可能是無痕模式）');
    await cache(kind, v);
  }
  state[kind].set(v.id, v);
  emit();
}

export async function remove(kind, id) {
  if (remote) await remote.doc(`${kind}/${id}`).delete();
  if (idb) await req(table(kind, 'readwrite').delete(id));
  state[kind].delete(id);
  if (nas) { gone.push({ kind, id }); ls.set('deleted', gone); sync(); }
  emit();
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const tidy = ({ unsynced, ...v }) => v;
export const exportAll = () => JSON.stringify({
  app: 'baiyue', version: 1, exported: new Date().toISOString(),
  checkins: [...state.checkins.values()].map(tidy), tracks: [...state.tracks.values()].map(tidy),
});

/** 匯入備份：已經有的紀錄會跳過，不會蓋掉 */
export async function importAll(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('這不是備份檔'); }
  if (data?.app !== 'baiyue') throw new Error('這不是撥雲見山的備份檔');
  const ok = {
    checkins: v => typeof v.peakId === 'string' && /^\d{4}-\d\d-\d\d$/.test(v.date),
    tracks: v => Array.isArray(v.segs) && v.segs.every(s => typeof s === 'string') && v.stats,
  };
  let n = 0;
  for (const kind of KINDS) for (const v of data[kind] ?? []) {
    if (!/^[a-z0-9]+$/.test(v?.id ?? '') || !ok[kind](v) || state[kind].has(v.id)) continue;
    await save(kind, tidy(v)); n++;
  }
  return n;
}
