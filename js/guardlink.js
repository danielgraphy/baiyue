// 留守連結：把計畫整包寫進網址 # 後面。# 後面的內容不會傳到伺服器，只有拿到連結的人看得到。
export function packPlan(plan) {
  const bytes = new TextEncoder().encode(JSON.stringify(plan));
  let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unpackPlan(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0))));
  if (!p || typeof p.title !== 'string' || !Number.isFinite(p.back) || !Number.isFinite(p.alarm)) throw new Error('bad plan');
  return p;
}
export const when = ms => new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
