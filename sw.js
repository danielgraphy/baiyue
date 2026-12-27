// 讓網站沒有網路也打得開，並且把新版「整份」換上。
// 新版的檔案全部下載好、指紋都對了才會換；少一個、或拿到的還是舊檔，就先用原來的，下次打開再試。這樣畫面不會一半新、一半舊。
// 下面這份清單是 tools/release.py 寫的（檔名和內容的指紋）。改過任何檔案，推上去之前都要跑一次，不然看過網站的裝置拿不到新版。
const FILES = {
  "./": "d3310faed623",
  "assets/clouds_kinmen.webp": "ca76e8f84228",
  "assets/clouds_main.webp": "3dbe724cd90a",
  "assets/clouds_matsu.webp": "4abe3e7bfc3b",
  "assets/relief_kinmen.webp": "087f0cefbd1b",
  "assets/relief_main.webp": "6f3e391827ea",
  "assets/relief_matsu.webp": "21f0495e52b3",
  "assets/serif.woff2": "2fa8e5a310a3",
  "css/app.css": "4e89a0a30be7",
  "guard.html": "03f274e44154",
  "icon.svg": "478f169cc5d6",
  "js/achievements.js": "83d1fb998083",
  "js/app.js": "fbab8f889604",
  "js/boot.js": "795da1f76b21",
  "js/calendar.js": "0d4f0edc22f8",
  "js/cloud.js": "06dd3a043ba9",
  "js/cloudconfig.js": "d7bf18255018",
  "js/gear.js": "430283c66838",
  "js/geo.js": "68c2471136ab",
  "js/gpx.js": "06064ea54b0e",
  "js/guardlink.js": "4017ccd946da",
  "js/guardpage.js": "f79a2802cbb2",
  "js/huts.js": "6457dcc47886",
  "js/icons.js": "146347cd8e6c",
  "js/map.js": "c4783cc84877",
  "js/me.js": "59cdea27a263",
  "js/motion.js": "19c8be3eb9ac",
  "js/pace.js": "77002fa2adf7",
  "js/peaks.js": "576eab0bb94a",
  "js/photos.js": "ef27a58d244f",
  "js/plan.js": "b4f167b6e137",
  "js/planbook.js": "8e82bb427f9d",
  "js/planview.js": "eb41ec617097",
  "js/replay.js": "2c0215621080",
  "js/ridges.js": "fc8151f2e981",
  "js/scene.js": "747f00acc6c9",
  "js/store.js": "2af268c76089",
  "js/ui.js": "41a31bb2a877",
  "js/views.js": "d3bb822a8e14",
  "vendor/firebase.js": "708d62f2524b",
  "vendor/leaflet.css": "a78371028241",
  "vendor/leaflet.js": "dc71f8a6880b",
  "vendor/three.min.js": "5842238d941f"
};
const STORE = 'baiyue-files', EXTRA = 'baiyue-extra'; // 清單上的檔案；看過才存的 3D 地形和圖示
const at = f => new URL(`${f}?v=${FILES[f]}`, self.registration.scope).href;
const legacy = async () => (await caches.keys()).some(k => /^baiyue-v\d/.test(k)); // 2026 年底以前的做法會混到舊檔，遇到就直接換掉
const print = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join('');

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(STORE);
  await Promise.all(Object.keys(FILES).map(async f => {
    if (await c.match(at(f))) return; // 這個檔案沒改過，不用再下載
    const r = await fetch(at(f), { cache: 'no-cache' }), b = await r.arrayBuffer();
    if (!r.ok || await print(b) !== FILES[f]) throw new Error('還不是新版：' + f);
    await c.put(at(f), new Response(b, { headers: { 'Content-Type': r.headers.get('Content-Type') ?? '' } }));
  }));
  if (await legacy()) self.skipWaiting();
})()));
self.addEventListener('message', e => { if (e.data === 'renew') self.skipWaiting(); }); // 平常等頁面說可以了才換
self.addEventListener('activate', e => e.waitUntil((async () => {
  const first = await legacy();
  for (const k of await caches.keys()) if (k.startsWith('baiyue-') && k !== STORE && k !== EXTRA) await caches.delete(k);
  const c = await caches.open(STORE), now = new Set(Object.keys(FILES).map(at));
  for (const r of await c.keys()) if (!now.has(r.url)) await c.delete(r);
  await self.clients.claim();
  // 開著的舊網頁不會自己換，幫它重新載入一次。不能等它做完，它要等這裡先做完
  if (first) for (const w of await self.clients.matchAll({ type: 'window' })) if (!w.url.includes('guard.html')) w.navigate(w.url).catch(() => {});
})()));

self.addEventListener('fetch', e => {
  const q = e.request, home = self.registration.scope; if (q.method !== 'GET' || !q.url.startsWith(home)) return;
  const f = q.url.slice(home.length).split(/[?#]/)[0]; if (f.startsWith('api/')) return; // 紀錄直接找 NAS
  const name = f === '' || f === 'index.html' ? './' : f;
  e.respondWith(Object.hasOwn(FILES, name) ? caches.open(STORE).then(c => c.match(at(name))).then(r => r ?? fetch(q)) : extra(q, f));
});
async function extra(q, f) {
  const c = await caches.open(EXTRA), old = await c.match(q, { ignoreSearch: true });
  if (old && f.startsWith('assets/dem/')) return old; // 地形不會變，看過一次就不用再下載
  try {
    const r = await fetch(q); if (r.ok) c.put(q, r.clone()).catch(() => {});
    return r;
  } catch { return old ?? Response.error(); }
}
