// 成就清單。每一項的 at(s) 回傳目前進度，達到 goal 就解鎖。
import { PEAKS } from './peaks.js';
import { decode } from './gpx.js';

const tw = (ms, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', ...o }).format(ms);
export const twDate = ms => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(ms);
const byId = new Map(PEAKS.map(p => [p.id, p]));
const small = area => PEAKS.filter(p => p.area === area).map(p => p.id);
const big = (...n) => n.map(i => 'b' + i);

// 走過的格子：每格約 1 平方公里。軌跡旁 1 公里內都算撥開
const cellCache = new Map();
function trackCells(t) {
  if (!cellCache.has(t.id)) {
    const set = new Set();
    for (const seg of t.segs) {
      let last = '';
      for (const p of decode(seg)) {
        const y = Math.floor(p[0] * 100), x = Math.floor(p[1] * 100), k = y + ',' + x;
        if (k === last) continue;
        last = k; addAround(set, y, x);
      }
    }
    cellCache.set(t.id, set);
  }
  return cellCache.get(t.id);
}
const addAround = (set, y, x) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) set.add((y + j) + ',' + (x + i)); };

export function summarize(checkins, tracks) {
  const list = [...checkins.values()].filter(c => byId.has(c.peakId)), trs = [...tracks.values()];
  const count = {}, perDay = {}, months = new Set(), years = {};
  for (const c of list) {
    count[c.peakId] = (count[c.peakId] ?? 0) + 1;
    (perDay[c.date] ??= new Set()).add(c.peakId);
    months.add(c.date.slice(5, 7));
    (years[c.date.slice(0, 4)] ??= new Set()).add(c.peakId);
  }
  const done = new Set(Object.keys(count)), cells = new Set();
  for (const t of trs) for (const c of trackCells(t)) cells.add(c);
  for (const id of done) { const p = byId.get(id); addAround(cells, Math.floor(p.lat * 100), Math.floor(p.lng * 100)); }
  const sum = k => trs.reduce((n, t) => n + (t.stats[k] || 0), 0), most = k => trs.reduce((n, t) => Math.max(n, t.stats[k] || 0), 0);
  return {
    done, count, cells, tracks: trs, months,
    big: [...done].filter(i => i[0] === 'b').length, small: [...done].filter(i => i[0] === 's').length,
    bestDay: Math.max(0, ...Object.values(perDay).map(s => s.size)),
    bestYear: Math.max(0, ...Object.values(years).map(s => s.size)),
    repeat: Math.max(0, ...Object.values(count)),
    area: Math.round(cells.size * 1.11 * 1.02),
    km: sum('dist') / 1000, up: sum('up'), maxKm: most('dist') / 1000, maxUp: most('up'), maxEle: most('max'),
    maxHours: trs.reduce((n, t) => Math.max(n, t.stats.start && t.stats.end ? (t.stats.end - t.stats.start) / 36e5 : 0), 0),
    early: trs.filter(t => { const h = t.stats.start ? +tw(t.stats.start, { hour: '2-digit', hourCycle: 'h23' }) : 12; return h >= 1 && h < 5; }).length,
  };
}

const A = (group, name, desc, goal, at, unit = '座') => ({ group, name, desc, goal, at, unit });
const set = (group, name, desc, ids) => A(group, name, desc, ids.length, s => ids.filter(i => s.done.has(i)).length);

export const ACHIEVEMENTS = [
  A('百岳', '第一座百岳', '登上任何一座百岳', 1, s => s.big),
  A('百岳', '十岳', '登上 10 座百岳', 10, s => s.big),
  A('百岳', '四分之一', '登上 25 座百岳', 25, s => s.big),
  A('百岳', '半百', '登上 50 座百岳', 50, s => s.big),
  A('百岳', '四分之三', '登上 75 座百岳', 75, s => s.big),
  A('百岳', '百岳完登', '100 座全部登上', 100, s => s.big),
  A('小百岳', '郊山起步', '登上任何一座小百岳', 1, s => s.small),
  A('小百岳', '週末常客', '登上 10 座小百岳', 10, s => s.small),
  A('小百岳', '半百小岳', '登上 50 座小百岳', 50, s => s.small),
  A('小百岳', '小百岳完登', '100 座全部登上', 100, s => s.small),
  set('小百岳', '北部走透透', '北部小百岳全數完登', small('北部')),
  set('小百岳', '中部走透透', '中部小百岳全數完登', small('中部')),
  set('小百岳', '南部走透透', '南部小百岳全數完登', small('南部')),
  set('小百岳', '東部走透透', '東部小百岳全數完登', small('東部')),
  set('小百岳', '跳島登山', '蘭嶼、馬祖、金門、澎湖四座離島小百岳', small('離島')),
  A('小百岳', '大小通吃', '百岳和小百岳各登上 10 座', 20, s => Math.min(10, s.big) + Math.min(10, s.small)),
  set('名山', '台灣之巔', '登上玉山主峰', big(1)),
  set('名山', '雪山圈谷', '登上雪山主峰', big(2)),
  set('名山', '五岳', '玉山、雪山、秀姑巒山、南湖大山、北大武山', big(1, 2, 6, 8, 90)),
  set('名山', '三尖', '中央尖山、大霸尖山、達芬尖山', big(10, 28, 74)),
  set('名山', '南北兩端', '最北的百岳伊澤山，和最南的北大武山', big(53, 90)),
  set('路線', '合歡群峰', '主峰、東峰、北峰、西峰、石門山', big(37, 35, 34, 82, 70)),
  set('路線', '武陵四秀', '品田山、池有山、桃山、喀拉業山', big(24, 52, 49, 84)),
  set('路線', '玉山群峰', '主峰、東峰、北峰、南峰、東小南山、西峰、前峰、南玉山', big(1, 3, 4, 5, 9, 25, 69, 38)),
  set('路線', '大霸群峰', '大霸尖山、小霸尖山、伊澤山、加利山', big(28, 36, 53, 86)),
  set('路線', '北一段', '南湖群峰、審馬陣山、巴巴山、馬比杉山與中央尖山', big(8, 10, 14, 22, 29, 32, 73, 83)),
  set('路線', '北二段', '鈴鳴山、閂山、甘薯峰、無明山', big(61, 80, 81, 31)),
  set('路線', '奇萊連峰', '北峰、主山、南峰、南華山', big(16, 20, 41, 76)),
  set('路線', '干卓萬群峰', '干卓萬山、卓社大山、牧山、火山', big(55, 40, 68, 63)),
  set('路線', '南橫三星', '塔關山、關山嶺山、庫哈諾辛山', big(72, 77, 85)),
  set('路線', '嘉明湖畔', '向陽山、三叉山', big(17, 27)),
  A('足跡', '第一條軌跡', '上傳一個 GPX', 1, s => s.tracks.length, '條'),
  A('足跡', '軌跡收藏家', '上傳 20 個 GPX', 20, s => s.tracks.length, '條'),
  A('足跡', '百里行', '累積走 100 公里', 100, s => s.km, '公里'),
  A('足跡', '環島一圈', '累積走 1,000 公里', 1000, s => s.km, '公里'),
  A('足跡', '長日將盡', '單次走 20 公里', 20, s => s.maxKm, '公里'),
  A('足跡', '腿力測驗', '單次爬升 1,500 公尺', 1500, s => s.maxUp, '公尺'),
  A('足跡', '從海平面到聖母峰', '累積爬升 8,849 公尺', 8849, s => s.up, '公尺'),
  A('足跡', '爬進太空', '累積爬升 100,000 公尺', 100000, s => s.up, '公尺'),
  A('足跡', '三千俱樂部', '軌跡最高點超過 3,000 公尺', 3000, s => s.maxEle, '公尺'),
  A('足跡', '山裡過夜', '單條軌跡橫跨 24 小時以上', 24, s => s.maxHours, '小時'),
  A('足跡', '摸黑出發', '凌晨 1 點到 5 點之間出發', 1, s => s.early, '次'),
  A('雲海', '撥開一角', '撥開 100 平方公里雲海', 100, s => s.area, '平方公里'),
  A('雲海', '雲開見日', '撥開 500 平方公里雲海', 500, s => s.area, '平方公里'),
  A('雲海', '晴空萬里', '撥開 2,000 平方公里雲海', 2000, s => s.area, '平方公里'),
  A('習慣', '一日三峰', '同一天登上 3 座', 3, s => s.bestDay),
  A('習慣', '一日五峰', '同一天登上 5 座', 5, s => s.bestDay),
  A('習慣', '老朋友', '同一座山登上 3 次', 3, s => s.repeat, '次'),
  A('習慣', '月月登山', '12 個月份都有登頂紀錄', 12, s => s.months.size, '個月'),
  A('習慣', '豐收年', '一年內登上 12 座不同的山', 12, s => s.bestYear),
];
