// 用 Google 登入，把紀錄存進每個人自己的帳號。資料庫是 Firebase 的 Firestore，誰能看、誰能改寫在 firestore.rules。
// 一筆紀錄是一份文件 users/帳號/records/種類_編號：body 是整筆內容，at 是伺服器的時間，所以每次只要拿「上次之後有變的」。
// 刪掉的紀錄留一張字條（gone），別台裝置才知道要跟著刪。照片的檔案另外放在 users/帳號/photos/編號。
import { config } from './cloudconfig.js';
let fb, auth, db, uid = null, opening = null, tries = 0;

/* ---------- 說得懂的錯誤 ---------- */
const SAY = {
  'auth/popup-blocked': '瀏覽器擋住了 Google 的視窗。請允許這個網站開新視窗，再按一次',
  'auth/network-request-failed': '連不上 Google，請檢查網路後再試一次',
  'auth/internal-error': '打不開 Google 的登入視窗，可能是網路不穩，或被擋廣告的工具擋住了。請再試一次',
  'auth/web-storage-unsupported': '這個瀏覽器不讓網站記住登入（可能是無痕模式）',
  'auth/unauthorized-domain': '這個網址還沒加進 Firebase 的「授權網域」',
  'auth/operation-not-allowed': 'Firebase 還沒打開 Google 登入',
  'auth/configuration-not-found': 'Firebase 還沒打開 Google 登入',
  'permission-denied': '資料庫不讓這個帳號存取，請檢查 Firestore 的規則',
  'not-found': 'Firebase 裡還沒建立 Firestore 資料庫',
  'resource-exhausted': '今天的免費額度用完了，明天會自己補傳',
};
/** 自己關掉視窗，不算錯 */
const HUSH = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];
const lapsed = c => c === 'unauthenticated' || (c === 'permission-denied' && !auth?.currentUser) || /user-(token-expired|disabled|not-found)|invalid-user-token/.test(c);
const plain = e => Object.assign(new Error(e?.code ?? e?.message ?? '連不上'), { code: e?.code, hush: HUSH.includes(e?.code), expired: lapsed(e?.code), say: SAY[e?.code] ?? (/api-key/.test(e?.code) ? 'Firebase 的設定有錯，請檢查 cloudconfig.js' : '') });
/** 網路不好時不要一直等 */
const soon = (p, ms = 20000) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no({ code: 'timeout' }), ms); })]).catch(e => { throw plain(e); }).finally(() => clearTimeout(t)); };

/* ---------- 登入 ---------- */
/** 載入 Firebase。給 who 的話，會確認現在登入的就是這個人。
    沒給就是準備登入：連 Google 視窗要用的也先載好，按下按鈕才能馬上跳出來，不會被手機擋掉 */
export async function open(who) {
  opening ??= (async () => {
    if (!config) throw { code: 'no-config' };
    fb = await import('../vendor/firebase.js' + (tries++ ? '?' + tries : '')); fb.setLogLevel('silent'); // 連不上時我們自己會說
    const app = fb.initializeApp(config), at = { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence] }; if (!who) at.popupRedirectResolver = fb.browserPopupRedirectResolver;
    auth = fb.initializeAuth(app, at); auth.languageCode = 'zh-TW'; db = fb.initializeFirestore(app, {});
    await auth.authStateReady();
  })();
  try { await soon(opening, 30000); } catch (e) { if (!auth) opening = null; throw e; } // 沒網路載不到，下次再試
  uid = auth.currentUser?.uid ?? null;
  if (who && uid !== who) throw Object.assign(new Error('要重新登入'), { expired: true });
}
/** 一定要在按下按鈕的當下呼叫。回傳 { uid, name, email, photo } */
export async function signIn() {
  const google = new fb.GoogleAuthProvider(); google.setCustomParameters({ prompt: 'select_account' });
  try {
    const r = await fb.signInWithPopup(auth, google, fb.browserPopupRedirectResolver), p = fb.getAdditionalUserInfo(r)?.profile ?? {};
    return { uid: r.user.uid, name: p.given_name || r.user.displayName || '', email: r.user.email ?? '', photo: r.user.photoURL ?? '' };
  } catch (e) { throw plain(e); }
}
/** 登出。沒網路、Firebase 載不到的時候，自己把它留在這台裝置上的登入資料刪掉 */
export async function forget() {
  try { await soon(open(), 6000); await fb.signOut(auth); }
  catch { indexedDB.deleteDatabase('firebaseLocalStorageDb'); for (const k of Object.keys(localStorage)) if (k.startsWith('firebase:')) localStorage.removeItem(k); }
}

/* ---------- 紀錄 ---------- */
const records = () => fb.collection(db, 'users', uid, 'records'), record = (kind, id) => fb.doc(db, 'users', uid, 'records', `${kind}_${id}`), file = id => fb.doc(db, 'users', uid, 'photos', id);
const BODY = 900000, FILE = 1000000, PAGE = 100, skip = m => Object.assign(new Error(m), { skip: true }); // 一份文件最多 1 MB，規則裡也寫了同樣的上限
/** 這個時間之後有變的紀錄。from 和 top 都是 [秒, 奈秒]，沒有 from 就是全部 */
export async function changes(from) {
  const list = []; let top = null, last = null;
  do {
    const parts = [fb.orderBy('at'), ...(from ? [fb.where('at', '>', new fb.Timestamp(...from))] : []), ...(last ? [fb.startAfter(last)] : []), fb.limit(PAGE)];
    const { docs } = await soon(fb.getDocs(fb.query(records(), ...parts)), 60000);
    for (const d of docs) {
      const { at, gone, body } = d.data(), i = d.id.indexOf('_'); top = [at.seconds, at.nanoseconds];
      try { list.push({ kind: d.id.slice(0, i), id: d.id.slice(i + 1), gone, v: gone ? null : JSON.parse(body) }); } catch { /* 內容壞掉的跳過，不要卡住其他的 */ }
    }
    last = docs.length === PAGE ? docs.at(-1) : null;
  } while (last);
  return { list, top };
}
export async function put(kind, v) {
  if (kind === 'photos') {
    const { blob, ...rest } = v; if (blob.size > FILE) throw skip('有一張照片太大，存不進帳號');
    await soon(fb.setDoc(file(v.id), { type: blob.type, data: fb.Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer())) }), 60000); v = rest; // 檔案先到，別台裝置看到紀錄時才拿得到
  }
  const body = JSON.stringify(v); if (new Blob([body]).size > BODY) throw skip('有一筆紀錄太大，存不進帳號');
  await soon(fb.setDoc(record(kind, v.id), { at: fb.serverTimestamp(), gone: false, body }));
}
export async function drop(kind, id) {
  await soon(fb.setDoc(record(kind, id), { at: fb.serverTimestamp(), gone: true, body: '' }));
  if (kind === 'photos') await soon(fb.deleteDoc(file(id)));
}
/** 照片檔案。已經被刪掉就回傳 null */
export async function photo(id) { const d = (await soon(fb.getDoc(file(id)), 60000)).data(); return d ? new Blob([d.data.toUint8Array()], { type: d.type }) : null; }
/** 把帳號裡的東西全部刪掉，連登入資料一起 */
export async function wipe() {
  const clear = async (all, n, also = () => []) => {
    for (let docs; (docs = (await soon(fb.getDocs(fb.query(all, fb.limit(n))))).docs).length;) { const b = fb.writeBatch(db); docs.forEach(d => [d.ref, ...also(d.id)].forEach(r => b.delete(r))); await soon(b.commit()); }
  };
  await clear(records(), 200, id => id.startsWith('photos_') ? [file(id.slice(7))] : []); // 照片照編號刪，不用先下載
  await clear(fb.collection(db, 'users', uid, 'photos'), 20); // 傳到一半斷掉、沒有紀錄的照片
  await fb.deleteUser(auth.currentUser).catch(() => fb.signOut(auth)); // 登入太久的帳號不給刪登入資料，至少先登出
}
