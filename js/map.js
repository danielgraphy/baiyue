// 地圖：地形底圖、雲海（迷霧）、山頭標記、軌跡。
import { BOXES } from './geo.js';
import { PEAKS } from './peaks.js';
import { decode } from './gpx.js';
import { hosted } from './store.js';
import { calm } from './ui.js';
const L = window.L;
const asset = f => new URL(`../assets/${f}`, import.meta.url).href;
const boundsOf = b => L.latLngBounds([b.s, b.w], [b.n, b.e]);

// 雲海圖層：先畫雲，再沿著走過的地方把雲擦掉
const Clouds = L.Layer.extend({
  initialize() { this.holes = { lines: [], spots: [] }; this.imgs = []; this.was = null; },
  onAdd(map) {
    this.c = L.DomUtil.create('canvas', 'clouds leaflet-zoom-animated', map.getPane('clouds')); this.o = L.DomUtil.create('canvas', 'clouds leaflet-zoom-animated', map.getPane('clouds')); this.o.hidden = true;
    map.on('move resize viewreset zoomend', this.draw, this);
    map.on('zoomanim', this.anim, this);
    if (!this.imgs.length) for (const [k, b] of Object.entries(BOXES)) {
      const img = new Image(); img.onload = () => this.draw(); img.src = asset(`clouds_${k}.webp`);
      this.imgs.push({ img, b });
    }
    this.draw();
  },
  onRemove(map) {
    this.c.remove(); this.o.remove(); this.c = this.o = this.was = null;
    map.off('move resize viewreset zoomend', this.draw, this); map.off('zoomanim', this.anim, this);
  },
  anim(e) {
    const s = this._map.getZoomScale(e.zoom), o = this._map._latLngBoundsToNewLayerBounds(this.box, e.zoom, e.center).min;
    for (const c of [this.c, this.o]) L.DomUtil.setTransform(c, o, s);
  },
  /** 又走過新的地方：上面疊一層舊的雲，慢慢淡掉，看起來就是雲散開了 */
  part(was, delay) {
    if (!this.c || !this.o.animate) return; this.was = was; this.o.hidden = false; const a = this.fading = this.o.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, delay, easing: 'ease-in-out', fill: 'both' });
    a.finished.then(() => { if (this.fading !== a || !this.o) return; this.was = null; this.o.hidden = true; a.cancel(); }, () => {});
  },
  draw() {
    if (!this._map || !this.c || this._map._animatingZoom) return;
    this.paint(this.c, this.holes); if (this.was) this.paint(this.o, this.was);
  },
  paint(c, holes) {
    const m = this._map, z = m.getSize(), near = m.getZoom() > 11, r = near ? .5 : Math.min(2, devicePixelRatio || 1), g = c.getContext('2d');
    if (c.width !== Math.round(z.x * r) || c.height !== Math.round(z.y * r)) {
      c.width = Math.round(z.x * r); c.height = Math.round(z.y * r); c.style.width = z.x + 'px'; c.style.height = z.y + 'px';
    }
    this.box = m.getBounds();
    L.DomUtil.setTransform(c, m.containerPointToLayerPoint([0, 0]), 1);
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, z.x, z.y);
    g.globalCompositeOperation = 'source-over';
    for (const { img, b } of this.imgs) if (img.complete && img.naturalWidth) {
      const p = m.latLngToContainerPoint([b.n, b.w]), q = m.latLngToContainerPoint([b.s, b.e]);
      g.drawImage(img, p.x, p.y, q.x - p.x, q.y - p.y);
    }
    const kmPx = 1000 / (40075016 * Math.cos(23.7 * Math.PI / 180) / (256 * 2 ** m.getZoom()));
    const view = m.getBounds().pad(.3);
    g.globalCompositeOperation = 'destination-out'; g.lineCap = g.lineJoin = 'round';
    // 由外往內一圈一圈擦，每圈多擦一點，邊緣就會柔柔地散開。放大時圈數要多，才看不出一圈圈的痕跡
    const w = Math.max(5, 1.1 * kmPx), n = near ? 30 : 9;
    for (let i = 1, left = 1; i <= n; i++) {
      const x = 1 - i / n, rest = x * x * (3 - 2 * x), a = i === n ? 1 : 1 - rest / left; left = rest;
      g.lineWidth = w * (2 - i / n) * 2; g.strokeStyle = `rgba(0,0,0,${a.toFixed(4)})`; g.beginPath();
      for (const { pts, box } of holes.lines) if (view.intersects(box))
        pts.forEach((p, i) => { const q = m.latLngToContainerPoint(p); i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); });
      g.stroke();
    }
    const rad = Math.max(13, 3.2 * kmPx);
    for (const p of holes.spots) {
      const q = m.latLngToContainerPoint(p);
      if (q.x < -rad || q.y < -rad || q.x > z.x + rad || q.y > z.y + rad) continue;
      const s = g.createRadialGradient(q.x, q.y, rad * .45, q.x, q.y, rad);
      s.addColorStop(0, '#000'); s.addColorStop(1, 'transparent'); g.fillStyle = s;
      g.beginPath(); g.arc(q.x, q.y, rad, 0, 7); g.fill();
    }
  },
});

export function createMap(el, { onPeak, onTrack }) {
  const phone = matchMedia('(max-width: 820px)').matches;
  const map = L.map(el, { zoomControl: false, minZoom: 6, maxZoom: hosted ? 14.5 : 17, zoomSnap: .25, maxBounds: [[19.5, 115.5], [28, 125]], attributionControl: false });
  L.control.attribution({ prefix: false, position: phone ? 'bottomleft' : 'bottomright' }).addTo(map).addAttribution('地形 Terrain Tiles｜山岳 © OpenStreetMap');
  if (!phone) L.control.zoom({ position: 'bottomright', zoomInTitle: '放大', zoomOutTitle: '縮小' }).addTo(map);
  const home = () => map.fitBounds([[21.95, 120.05], [25.3, 121.95]], phone ? { paddingTopLeft: [8, 64], paddingBottomRight: [8, 32] } : { padding: [18, 18] });
  home();
  map.createPane('clouds').style.cssText = 'z-index:350;pointer-events:none';
  const relief = L.layerGroup(Object.entries(BOXES).map(([k, b]) => L.imageOverlay(asset(`relief_${k}.webp`), boundsOf(b), { pane: 'tilePane' }))).addTo(map);

  // claude.ai 的頁面不能載入外部圖磚，所以那裡只有內建地形圖
  const online = hosted ? null : L.tileLayer('https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}', { maxZoom: 17, maxNativeZoom: 18, attribution: '國土測繪中心電子地圖' });

  const clouds = new Clouds(); clouds.addTo(map);
  const lines = L.layerGroup().addTo(map), routes = L.layerGroup().addTo(map), dots = L.layerGroup().addTo(map), markers = new Map();
  const canvas = L.canvas({ padding: .3, tolerance: 8 });
  const named = new Set();
  const label = (m, name, permanent) => m.unbindTooltip().bindTooltip(name, { direction: 'top', offset: [0, -6], className: 'peak-tip', permanent });
  let kind = 'all', done = new Set(), focus = null, you = null;
  let open = new Set(); // 地圖上已經撥開雲的山和軌跡

  for (const p of PEAKS) {
    const m = L.circleMarker([p.lat, p.lng], { renderer: canvas });
    m.on('click', () => onPeak(p.id));
    label(m, p.name, false);
    markers.set(p.id, m);
  }
  // 放大後直接顯示山名。擠在一起時只留重要的：正在看的、登過的、比較高的
  function drawNames(z, list) {
    const boxes = [], rank = p => (p.id === focus) * 1e6 + done.has(p.id) * 1e5 + p.ele;
    if (z >= 10.5) for (const p of [...list].sort((a, b) => rank(b) - rank(a))) {
      const q = map.project([p.lat, p.lng], z), w = p.name.length * 14 + 30;
      if (boxes.every(b => Math.abs(b.x - q.x) > (b.w + w) / 2 || Math.abs(b.y - q.y) > 32)) boxes.push({ x: q.x, y: q.y, w, id: p.id });
    }
    const want = new Set(boxes.map(b => b.id));
    for (const p of PEAKS) if (want.has(p.id) !== named.has(p.id)) { label(markers.get(p.id), p.name, want.has(p.id)); want.has(p.id) ? named.add(p.id) : named.delete(p.id); }
  }
  function drawPeaks() {
    const z = map.getZoom(), k = Math.max(.8, Math.min(2, (z - 5) / 3)), list = PEAKS.filter(p => kind === 'all' || p.kind === kind || p.id === focus);
    dots.clearLayers(); drawNames(z, list);
    for (const p of list.sort((a, b) => done.has(a.id) - done.has(b.id))) {
      const on = done.has(p.id), m = markers.get(p.id);
      m.setRadius((on ? 5.4 : p.kind === 'big' ? 3.6 : 3) * k * (p.id === focus ? 1.6 : 1));
      m.setStyle(on ? { color: p.id === focus ? '#1b2a20' : '#fff', weight: p.id === focus ? 3 : 2, fillColor: '#f58a35', fillOpacity: 1 }
        : { color: '#263d2e', weight: p.id === focus ? 3 : 1.3, fillColor: p.kind === 'big' ? '#fff' : '#bcd0bb', fillOpacity: 1 });
      dots.addLayer(m);
    }
  }
  map.on('zoomend', drawPeaks);
  // 一次放大很多級的時候，圓點會先被撐得很大再縮回來。先淡掉，到了再出現
  map.on('zoomanim', e => { el.classList.toggle('far', Math.abs(e.zoom - map.getZoom()) > 1.2); }); map.on('zoomend', () => el.classList.remove('far'));

  // 還沒走的計畫路線：松綠虛線。暖色留給走過的地方
  function drawPlan(p) {
    routes.clearLayers(); if (!p) return;
    L.polyline(p.pts, { renderer: canvas, color: '#fff', weight: 8, opacity: .92, interactive: false }).addTo(routes);
    L.polyline(p.pts, { renderer: canvas, color: '#263d2e', weight: 4, dashArray: '1 8', interactive: false }).addTo(routes);
    for (const q of p.stops) L.circleMarker(q, { renderer: canvas, radius: 5, color: '#263d2e', weight: 2.5, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(routes);
  }
  const cache = new Map();
  function drawTracks(tracks, active, holes) {
    lines.clearLayers();
    for (const t of tracks) {
      if (!cache.has(t.id)) cache.set(t.id, t.segs.map(s => decode(s).map(p => [p[0], p[1]])));
      const segs = cache.get(t.id);
      for (const s of segs) {
        // 擦雲不需要很細，每隔幾點取一點
        const step = Math.max(1, Math.floor(s.length / 400));
        holes.lines.push({ pts: s.filter((_, i) => i % step === 0 || i === s.length - 1), box: L.latLngBounds(s) });
      }
      const on = t.id === active;
      L.polyline(segs, { renderer: canvas, color: '#fff', weight: on ? 8.5 : 5.5, opacity: .9, interactive: false }).addTo(lines);
      L.polyline(segs, { renderer: canvas, color: '#d9481c', weight: on ? 5 : 3 }).on('click', () => onTrack(t.id)).addTo(lines);
    }
  }

  return {
    map, home, online: !!online,
    /** live：紀錄都讀好了，之後多出來的才算新走過的；show：現在看不看得到地圖，看不到就先不撥開，等看到了雲再散；wait：先等主角（日出）動完 */
    update({ kind: n, done: d, tracks, activeTrack, focus: f, plan, live, show, wait }) {
      kind = n; done = d; focus = f;
      const holes = { lines: [], spots: PEAKS.filter(p => d.has(p.id)).map(p => [p.lat, p.lng]) }, been = new Set([...d, ...tracks.map(t => t.id)]);
      drawTracks(tracks, activeTrack, holes); drawPlan(plan); drawPeaks();
      const more = live && [...been].some(k => !open.has(k)); if (more && !show) return clouds.draw();
      if (more && !calm()) clouds.part(clouds.holes, wait);
      open = been; clouds.holes = holes; clouds.draw();
    },
    setClouds(on) { on ? clouds.addTo(map) : clouds.remove(); },
    setOnline(on) { on ? (online.addTo(map), relief.remove()) : (online.remove(), relief.addTo(map)); },
    // 手機上面板蓋住下半部，所以往上留空間
    flyTo(lat, lng, pad = 0) {
      const z = Math.max(map.getZoom(), 11.5), c = map.project([lat, lng], z).add([0, pad / 2]);
      map.setView(map.unproject(c, z), z, { animate: !matchMedia('(prefers-reduced-motion: reduce)').matches });
    },
    fitTrack(t, pad = 0) { const b = L.latLngBounds(cache.get(t.id).flat()); map.fitBounds(b, { paddingTopLeft: [30, 40], paddingBottomRight: [30, 40 + pad], maxZoom: 13.25 }); },
    fitPlan(p, pad = 0) { if (p) map.fitBounds(L.latLngBounds(p.pts), { paddingTopLeft: [30, 40], paddingBottomRight: [30, 40 + pad], maxZoom: 13.25 }); },
    showYou(lat, lng, acc) {
      you?.remove();
      you = L.layerGroup([L.circle([lat, lng], { radius: acc, weight: 1, color: '#2467c9', fillOpacity: .12 }), L.circleMarker([lat, lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#2467c9', fillOpacity: 1 })]).addTo(map);
    },
  };
}
