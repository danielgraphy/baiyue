// 存紀錄的地方。
// 一般網站：存在這台裝置的瀏覽器（IndexedDB），用「備份」搬到別台。
// 放在 claude.ai 當私人頁面時：存到頁面自己的資料庫，手機和電腦會同步。
const KINDS = ['checkins', 'tracks'];
export const hosted = !!window.claude?.use; // 是否在 claude.ai 裡

export const state = { checkins: new Map(), tracks: new Map(), mode: 'local' };
const listeners = new Set();
export const onChange = f => listeners.add(f);
const emit = () => listeners.forEach(f => f());

let remote = null, idb = null;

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
  if (!hosted) return onStatus(idb ? 'local' : 'error');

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

const cache = async (kind, v) => { if (idb) await req(table(kind, 'readwrite').put(v)); };

export async function save(kind, v) {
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
  emit();
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const exportAll = () => JSON.stringify({
  app: 'baiyue', version: 1, exported: new Date().toISOString(),
  checkins: [...state.checkins.values()], tracks: [...state.tracks.values()],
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
    await save(kind, v); n++;
  }
  return n;
}
