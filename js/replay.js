// 3D 回顧：把真實地形立起來，沿著軌跡飛一遍。
import * as T from '../vendor/three.min.js';
import { loadDem, heightAt, inDem, dist } from './geo.js';
import { bounds } from './gpx.js';
import { PEAKS } from './peaks.js';
import { odd, SERIF, SANS } from './ui.js';

const STOPS = [[0, 0xb9d3a8], [400, 0x86b27f], [1200, 0x5a936a], [2000, 0x3f7a62], [2700, 0x527a66], [3100, 0x98a07c], [3400, 0xcfc5a4], [3950, 0xfaf6ea]]
  .map(([h, c]) => [h, new T.Color(c)]);
function tint(h, out) {
  let i = 1; while (i < STOPS.length - 1 && h > STOPS[i][0]) i++;
  const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i];
  return out.lerpColors(ca, cb, Math.max(0, Math.min(1, (h - a) / (b - a))));
}

/** onFrame({ dist, ele, time, t })；回傳 { play, pause, seek, speed, playing, dispose } */
export async function createReplay(host, segs, done, onFrame) {
  const b = bounds(segs), midLat = (b.s + b.n) / 2, midLng = (b.w + b.e) / 2;
  const mx = 111320 * Math.cos(midLat * Math.PI / 180), my = 110900;
  const span = Math.max((b.n - b.s) * my, (b.e - b.w) * mx, 1500), half = span * .5 + Math.max(1500, span * .35);
  const box = { s: midLat - half / my, n: midLat + half / my, w: midLng - half / mx, e: midLng + half / mx };
  await loadDem(box.s, box.w, box.n, box.e);

  const U = 100 / half; // 換算成畫面單位：地形約 200 單位寬
  const N = Math.min(300, Math.max(120, Math.round(half * 2 / 35)));
  const H = new Float32Array((N + 1) ** 2);
  let hi = 0, lo = 9e9;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const h = heightAt(box.n - (box.n - box.s) * j / N, box.w + (box.e - box.w) * i / N);
    H[j * (N + 1) + i] = h; hi = Math.max(hi, h); lo = Math.min(lo, h);
  }
  const V = Math.min(2.2, Math.max(1.15, half * 2 * .16 / Math.max(80, hi - lo))) * U; // 矮的山稍微拉高，比較看得出起伏
  const Y = h => (h - lo) * V;

  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); host.append(renderer.domElement);
  const scene = new T.Scene(); scene.background = new T.Color(0xf3e8d2); scene.fog = new T.Fog(0xf3e8d2, 150, 420);
  const sun = new T.DirectionalLight(0xfff1d6, 3.1); sun.position.set(-90, 95, -70);
  scene.add(sun, new T.HemisphereLight(0xfaf0dc, 0x40584c, 1.25));
  const cam = new T.PerspectiveCamera(42, 1, .1, 900), ctl = new T.OrbitControls(cam, renderer.domElement);
  ctl.enableDamping = true; ctl.maxPolarAngle = 1.45; ctl.minDistance = 15; ctl.maxDistance = 330;

  // 地形
  const geo = new T.BufferGeometry(), pos = new Float32Array(H.length * 3), col = new Float32Array(H.length * 3), idx = [], c = new T.Color();
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = j * (N + 1) + i;
    pos.set([i / N * 200 - 100, Y(H[k]), j / N * 200 - 100], k * 3); tint(H[k], c); col.set([c.r, c.g, c.b], k * 3);
    if (i < N && j < N) idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
  }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  scene.add(new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true })));
  // 地形四邊的側面，看起來像一塊模型
  const wall = [], base = -6, at = (i, j) => { const k = (j * (N + 1) + i) * 3; return [pos[k], pos[k + 1], pos[k + 2]]; };
  const side = f => { for (let i = 0; i < N; i++) { const p = at(...f(i)), q = at(...f(i + 1)); wall.push(...p, p[0], base, p[2], ...q, ...q, p[0], base, p[2], q[0], base, q[2]); } };
  side(i => [i, N]); side(i => [N, N - i]); side(i => [N - i, 0]); side(i => [0, i]);
  const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.BufferAttribute(new Float32Array(wall), 3));
  scene.add(new T.Mesh(wg, new T.MeshBasicMaterial({ color: 0x3a5241, side: 2 })));

  // 軌跡：貼著地形走
  const pts = []; let total = 0;
  segs.forEach(s => s.forEach((p, i) => {
    if (i) total += dist(s[i - 1][0], s[i - 1][1], p[0], p[1]);
    const g = inDem(p[0], p[1]) ? heightAt(p[0], p[1]) : p[2] ?? 0;
    pts.push({ d: total, ele: p[2] ?? g, time: p[3], v: new T.Vector3((p[1] - midLng) * mx * U, Y(g) + .7, -(p[0] - midLat) * my * U) });
  }));
  const at2 = d => {
    let a = 0, z = pts.length - 1;
    while (z - a > 1) { const m = (a + z) >> 1; pts[m].d <= d ? a = m : z = m; }
    const p = pts[a], q = pts[z], f = q.d > p.d ? Math.min(1, (d - p.d) / (q.d - p.d)) : 0;
    return { v: p.v.clone().lerp(q.v, f), ele: p.ele + (q.ele - p.ele) * f, time: p.time !== null && q.time !== null ? p.time + (q.time - p.time) * f : null };
  };
  const curve = new T.CatmullRomCurve3(Array.from({ length: 700 }, (_, i) => at2(total * i / 699).v), false, 'centripetal');
  curve.getPointAt = curve.getPoint; // 取樣點本來就等距，省去重算
  const tube = (r, color, opacity) => {
    const m = new T.Mesh(new T.TubeGeometry(curve, 1400, r, 6), new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity }));
    scene.add(m); return m;
  };
  tube(.28, 0xffffff, .55);
  const walked = tube(.55, 0xe0592a, 1), all = walked.geometry.index.count;
  const dot = new T.Mesh(new T.SphereGeometry(1.5, 20, 14), new T.MeshBasicMaterial({ color: 0xffffff })); scene.add(dot);

  // 山名
  for (const p of PEAKS) if (p.lat < box.n && p.lat > box.s && p.lng > box.w && p.lng < box.e) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), font = odd(p.name) ? `700 42px ${SANS}` : `900 42px ${SERIF}`;
    g.font = font; cv.width = g.measureText(p.name).width + 56; cv.height = 72;
    const on = done.has(p.id); g.fillStyle = on ? '#fcb16a' : '#fffdf8'; g.beginPath(); g.roundRect(0, 0, cv.width, 72, 36); g.fill();
    g.fillStyle = '#1b2a20'; g.font = font; g.textBaseline = 'middle'; g.fillText(p.name, 28, 38);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, fog: false }));
    const x = (p.lng - midLng) * mx * U, z = -(p.lat - midLat) * my * U, y = Y(heightAt(p.lat, p.lng));
    s.scale.set(cv.width / 72 * 5.4, 5.4, 1); s.position.set(x, y + 12, z);
    const pole = new T.Mesh(new T.CylinderGeometry(.13, .13, 10), new T.MeshBasicMaterial({ color: 0x1b2a20 })); pole.position.set(x, y + 5, z);
    scene.add(s, pole);
  }

  const DUR = Math.min(60, 22 + total / 1000 * 1.2);
  let t = 0, playing = true, rate = 1, last = performance.now(), auto = true, dead = false, raf = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = at2(0).v; ctl.target.copy(start);
  cam.position.set(start.x + 60, start.y + 70, start.z + 85);
  ctl.addEventListener('start', () => { auto = false; }); // 使用者自己轉鏡頭後，就不再自動繞
  const size = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 55 : 42; cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(host); size();

  function frame(now) {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (playing) { t = Math.min(1, t + dt * rate / DUR); if (t === 1) playing = false; }
    const p = at2(t * total); dot.position.copy(p.v);
    walked.geometry.setDrawRange(0, Math.floor(all * t / 36) * 36);
    const move = p.v.clone().sub(ctl.target).multiplyScalar(1 - Math.exp(-dt * 3));
    ctl.target.add(move); cam.position.add(move);
    if (auto && playing && !still) { // 慢慢繞圈
      const a = dt * .1, o = cam.position.clone().sub(ctl.target), x = o.x * Math.cos(a) - o.z * Math.sin(a);
      o.z = o.x * Math.sin(a) + o.z * Math.cos(a); o.x = x; cam.position.copy(ctl.target).add(o);
    }
    ctl.update(); renderer.render(scene, cam);
    onFrame({ t, dist: t * total, ele: p.ele, time: p.time, playing });
  }
  raf = requestAnimationFrame(frame);
  return {
    toggle() { if (t === 1) t = 0; playing = !playing; }, seek(v) { t = Math.max(0, Math.min(1, v)); }, speed(v) { rate = v; },
    dispose() {
      dead = true; cancelAnimationFrame(raf); ro.disconnect(); ctl.dispose();
      scene.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    },
  };
}
