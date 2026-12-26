// 有網路時一律拿最新版；沒網路時用上次存下來的，山上也能打開。
const CACHE = 'baiyue-v5';
const CORE = ['./', 'css/app.css', 'vendor/leaflet.css', 'vendor/leaflet.js', 'vendor/three.min.js', 'js/app.js', 'js/peaks.js', 'js/geo.js', 'js/gpx.js', 'js/store.js', 'js/map.js', 'js/achievements.js', 'js/guardlink.js', 'js/replay.js', 'js/photos.js', 'js/calendar.js', 'js/gear.js', 'js/ui.js', 'js/views.js', 'js/scene.js', 'js/ridges.js', 'js/icons.js', 'js/plan.js', 'js/huts.js', 'js/planview.js', 'js/planbook.js',
  'assets/serif.woff2', 'assets/relief_main.webp', 'assets/clouds_main.webp', 'assets/relief_kinmen.webp', 'assets/clouds_kinmen.webp', 'assets/relief_matsu.webp', 'assets/clouds_matsu.webp', 'icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
// 舊版的快取要丟掉，不然離線時會打開舊的畫面
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('baiyue-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.href.startsWith(self.registration.scope + 'api/')) return; // 紀錄不走快取
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(async () => (await (await caches.open(CACHE)).match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
