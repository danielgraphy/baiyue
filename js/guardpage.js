// 家人打開留守連結看到的頁面
import { unpackPlan, when } from './guardlink.js';
import { BOXES } from './geo.js';
import { decode } from './gpx.js';
import { crest } from './scene.js';
const root = document.getElementById('guard');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const span = ms => { const m = Math.round(Math.abs(ms) / 6e4), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60); return (d ? d + ' 天 ' : '') + (h ? h + ' 小時 ' : '') + (d ? '' : m % 60 + ' 分鐘'); };

function show(p) {
  document.title = `留守計畫｜${p.title}`;
  root.innerHTML = `
    <header class="top">${crest('b1')}<p>留守計畫</p><h1>${esc(p.title)}</h1></header>
    <div class="sheet"><div id="g-state"></div>
    <dl class="info">
      <div><dt>出發</dt><dd>${p.go ? when(p.go) : '未填'}</dd></div>
      <div><dt>預計下山</dt><dd>${when(p.back)}</dd></div>
      <div><dt>最晚回報</dt><dd>${when(p.alarm)}</dd></div>
      <div><dt>隊員</dt><dd>${esc(p.team || '未填')}</dd></div>
      ${p.phone ? `<div><dt>登山者電話</dt><dd><a href="tel:${esc(p.phone.replace(/[^\d+]/g, ''))}">${esc(p.phone)}</a></dd></div>` : ''}
      ${p.pos ? `<div><dt>最後回報位置</dt><dd>${when(p.pos[2])}<br><a href="https://www.google.com/maps?q=${+p.pos[0]},${+p.pos[1]}" rel="noreferrer">${(+p.pos[0]).toFixed(5)}, ${(+p.pos[1]).toFixed(5)}</a></dd></div>` : ''}
    </dl>
    ${p.route || p.pos ? '<div id="g-map"></div>' : ''}
    <h2>行程</h2><p class="pre">${esc(p.plan || '未填')}</p>
    <h2>超過最晚回報時間還聯絡不上</h2>
    <ol class="steps"><li>先打電話、傳訊息給登山者和同行隊員。山上常常沒有訊號，晚一點下山不一定是出事。</li>
    <li>還是聯絡不上，撥 <a href="tel:119">119</a>，說明有人登山逾時未歸。</li>
    <li>把這一頁的路線、隊員、出發時間和最後位置告訴對方。</li></ol>
    <p class="hint">這一頁不會自動更新位置。登山者有訊號時，會再傳一個新的連結給你。</p></div>`;
  const tick = () => {
    const now = Date.now(), el = document.getElementById('g-state');
    const [cls, big, sub] = p.go && now < p.go ? ['wait', '還沒出發', `${span(p.go - now)}後出發`]
      : now < p.back ? ['ok', '行程進行中', `距離預計下山還有 ${span(p.back - now)}`]
      : now < p.alarm ? ['late', '應該已經下山', `還沒收到回報的話，請先試著聯絡。距離最晚回報還有 ${span(p.alarm - now)}`]
      : ['alarm', '已超過最晚回報時間', `超過 ${span(now - p.alarm)}。如果還沒收到平安回報，請照下面步驟做`];
    el.className = 'state ' + cls; el.innerHTML = `<b>${big}</b><span>${sub}</span>`;
  };
  tick(); setInterval(tick, 30000);
  if (p.route || p.pos) {
    const L = window.L, m = L.map('g-map', { maxZoom: 16, attributionControl: true }).setView([23.7, 121], 8);
    m.attributionControl.setPrefix(false);
    for (const [k, b] of Object.entries(BOXES)) L.imageOverlay(`assets/relief_${k}.webp`, [[b.s, b.w], [b.n, b.e]]).addTo(m);
    L.tileLayer('https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}', { maxZoom: 16, attribution: '國土測繪中心電子地圖' }).addTo(m);
    const all = [];
    if (p.route) { const pts = decode(p.route).map(q => [q[0], q[1]]); all.push(...pts); L.polyline(pts, { color: '#fff', weight: 8 }).addTo(m); L.polyline(pts, { color: '#d9481c', weight: 4.5 }).addTo(m); }
    if (p.pos) { all.push([p.pos[0], p.pos[1]]); L.circleMarker([p.pos[0], p.pos[1]], { radius: 9, color: '#fff', weight: 3, fillColor: '#f58a35', fillOpacity: 1 }).addTo(m); }
    m.fitBounds(all, { padding: [30, 30], maxZoom: 14 });
  }
}
function load() {
  try { show(unpackPlan(location.hash.replace(/^#d=/, ''))); }
  catch { root.innerHTML = '<h1>打不開這個留守計畫</h1><p>連結可能沒有複製完整。請對方重新傳一次，並確認整段網址都有貼上。</p>'; }
}
addEventListener('hashchange', () => location.reload());
load();
