// 有網路時一律拿最新版；沒網路時用上次存下來的，山上也能打開。
const CACHE = 'baiyue-v3';
const CORE = ['./', 'css/app.css', 'vendor/leaflet.css', 'vendor/leaflet.js', 'vendor/three.min.js', 'js/app.js', 'js/peaks.js', 'js/geo.js', 'js/gpx.js', 'js/store.js', 'js/map.js', 'js/achievements.js', 'js/guardlink.js', 'js/replay.js', 'js/photos.js', 'js/calendar.js', 'js/gear.js',
  'assets/kai.woff2', 'assets/relief_main.webp', 'assets/clouds_main.webp', 'assets/relief_kinmen.webp', 'assets/clouds_kinmen.webp', 'assets/relief_matsu.webp', 'assets/clouds_matsu.webp', 'icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.href.startsWith(self.registration.scope + 'api/')) return; // 紀錄不走快取
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
