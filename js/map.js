// 地圖：地形底圖、雲海（迷霧）、山頭標記、軌跡。
import { BOXES } from './geo.js';
import { PEAKS } from './peaks.js';
import { decode } from './gpx.js';
import { hosted } from './store.js';
const L = window.L;
const asset = f => new URL(`../assets/${f}`, import.meta.url).href;
const boundsOf = b => L.latLngBounds([b.s, b.w], [b.n, b.e]);

// 雲海圖層：先畫雲，再沿著走過的地方把雲擦掉
const Clouds = L.Layer.extend({
  initialize() { this.holes = { lines: [], spots: [] }; this.imgs = []; },
  onAdd(map) {
    this.c = L.DomUtil.create('canvas', 'clouds leaflet-zoom-animated', map.getPane('clouds'));
    map.on('move resize viewreset zoomend', this.draw, this);
    map.on('zoomanim', this.anim, this);
    if (!this.imgs.length) for (const [k, b] of Object.entries(BOXES)) {
      const img = new Image(); img.onload = () => this.draw(); img.src = asset(`clouds_${k}.webp`);
      this.imgs.push({ img, b });
    }
    this.draw();
  },
  onRemove(map) {
    this.c.remove(); this.c = null;
    map.off('move resize viewreset zoomend', this.draw, this); map.off('zoomanim', this.anim, this);
  },
  anim(e) {
    const s = this._map.getZoomScale(e.zoom), o = this._map._latLngBoundsToNewLayerBounds(this.box, e.zoom, e.center).min;
    L.DomUtil.setTransform(this.c, o, s);
  },
  draw() {
    const m = this._map; if (!m || !this.c || m._animatingZoom) return;
    const z = m.getSize(), r = Math.min(2, devicePixelRatio || 1), c = this.c, g = c.getContext('2d');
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
    const w = Math.max(5, 1.1 * kmPx);
    for (const [f, a] of [[2, .1], [1.88, .12], [1.76, .14], [1.64, .17], [1.52, .2], [1.4, .25], [1.28, .32], [1.16, .45], [1, 1]]) {
      g.lineWidth = w * f * 2; g.strokeStyle = `rgba(0,0,0,${a})`; g.beginPath();
      for (const { pts, box } of this.holes.lines) if (view.intersects(box))
        pts.forEach((p, i) => { const q = m.latLngToContainerPoint(p); i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); });
      g.stroke();
    }
    const rad = Math.max(13, 3.2 * kmPx);
    for (const p of this.holes.spots) {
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
  L.control.attribution({ prefix: false, position: 'bottomright' }).addTo(map).addAttribution('地形 Terrain Tiles｜山岳 © OpenStreetMap');
  if (!phone) L.control.zoom({ position: 'bottomright', zoomInTitle: '放大', zoomOutTitle: '縮小' }).addTo(map);
  const home = () => map.fitBounds([[21.95, 120.05], [25.3, 121.95]], { padding: [8, 8] });
  home();
  map.createPane('clouds').style.cssText = 'z-index:350;pointer-events:none';
  const relief = L.layerGroup(Object.entries(BOXES).map(([k, b]) => L.imageOverlay(asset(`relief_${k}.webp`), boundsOf(b), { pane: 'tilePane' }))).addTo(map);

  // claude.ai 的頁面不能載入外部圖磚，所以那裡只有內建地形圖
  const online = hosted ? null : L.tileLayer('https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}', { maxZoom: 17, maxNativeZoom: 18, attribution: '國土測繪中心電子地圖' });

  const clouds = new Clouds(); clouds.addTo(map);
  const lines = L.layerGroup().addTo(map), dots = L.layerGroup().addTo(map), markers = new Map();
  const canvas = L.canvas({ padding: .3, tolerance: 8 });
  let named = false;
  const label = (m, name, permanent) => m.unbindTooltip().bindTooltip(name, { direction: 'top', offset: [0, -6], className: 'peak-tip', permanent });
  let kind = 'all', done = new Set(), focus = null, you = null;

  for (const p of PEAKS) {
    const m = L.circleMarker([p.lat, p.lng], { renderer: canvas });
    m.on('click', () => onPeak(p.id));
    label(m, p.name, false);
    markers.set(p.id, m);
  }
  function drawPeaks() {
    const z = map.getZoom(), k = Math.max(.8, Math.min(2, (z - 5) / 3));
    dots.clearLayers();
    if (named !== z >= 11) { named = z >= 11; for (const p of PEAKS) label(markers.get(p.id), p.name, named); } // 放大後直接顯示山名
    for (const p of [...PEAKS].sort((a, b) => done.has(a.id) - done.has(b.id))) {
      const on = done.has(p.id), m = markers.get(p.id);
      if (kind !== 'all' && p.kind !== kind && p.id !== focus) continue;
      m.setRadius((on ? 5.2 : p.kind === 'big' ? 3.6 : 3) * k * (p.id === focus ? 1.6 : 1));
      m.setStyle(on ? { color: '#fff', weight: 1.6, fillColor: '#c92c6d', fillOpacity: 1 }
        : { color: '#12372f', weight: p.id === focus ? 3 : 1.3, fillColor: p.kind === 'big' ? '#fff' : '#a9cdb4', fillOpacity: 1 });
      dots.addLayer(m);
    }
  }
  map.on('zoomend', drawPeaks);

  const cache = new Map();
  function drawTracks(tracks, active) {
    lines.clearLayers(); clouds.holes.lines = [];
    for (const t of tracks) {
      if (!cache.has(t.id)) cache.set(t.id, t.segs.map(s => decode(s).map(p => [p[0], p[1]])));
      const segs = cache.get(t.id);
      for (const s of segs) {
        // 擦雲不需要很細，每隔幾點取一點
        const step = Math.max(1, Math.floor(s.length / 400));
        clouds.holes.lines.push({ pts: s.filter((_, i) => i % step === 0 || i === s.length - 1), box: L.latLngBounds(s) });
      }
      const on = t.id === active;
      L.polyline(segs, { renderer: canvas, color: '#12372f', weight: on ? 8 : 5, opacity: .75, interactive: false }).addTo(lines);
      L.polyline(segs, { renderer: canvas, color: '#ffc21a', weight: on ? 5 : 2.6 }).on('click', () => onTrack(t.id)).addTo(lines);
    }
  }

  return {
    map, home, online: !!online,
    update({ done: d, tracks, activeTrack, focus: f }) {
      done = d; focus = f;
      clouds.holes.spots = PEAKS.filter(p => d.has(p.id)).map(p => [p.lat, p.lng]);
      drawTracks(tracks, activeTrack); drawPeaks(); clouds.draw();
    },
    setKind(k) { kind = k; drawPeaks(); },
    setClouds(on) { on ? clouds.addTo(map) : clouds.remove(); },
    setOnline(on) { on ? (online.addTo(map), relief.remove()) : (online.remove(), relief.addTo(map)); },
    // 手機上面板蓋住下半部，所以往上留空間
    flyTo(lat, lng, pad = 0) {
      const z = Math.max(map.getZoom(), 11.5), c = map.project([lat, lng], z).add([0, pad / 2]);
      map.setView(map.unproject(c, z), z, { animate: !matchMedia('(prefers-reduced-motion: reduce)').matches });
    },
    fitTrack(t, pad = 0) { const b = L.latLngBounds(cache.get(t.id).flat()); map.fitBounds(b, { paddingTopLeft: [30, 40], paddingBottomRight: [30, 40 + pad], maxZoom: 15 }); },
    showYou(lat, lng, acc) {
      you?.remove();
      you = L.layerGroup([L.circle([lat, lng], { radius: acc, weight: 1, color: '#1668c7', fillOpacity: .12 }), L.circleMarker([lat, lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#1668c7', fillOpacity: 1 })]).addTo(map);
    },
  };
}
