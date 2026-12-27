// 我是誰：首頁的名字和頭貼，還有點開頭貼之後的那張紙（登入、改名字、登出）。按下去會怎樣，寫在 app.js。
import { config } from './cloudconfig.js';
import { state, hosted, account, waiting, trouble } from './store.js';
import { planNow } from './planview.js';
import { ui, esc, icon, fmt } from './ui.js';

/** 這裡能不能用 Google 登入。claude.ai 裡本來就登入了；NAS 版的紀錄存在自己家，不用登入 */
export const canLogin = () => !!config && !hosted && isSecureContext && state.mode !== 'nas';
const ua = navigator.userAgent, LINE = /\bLine\//i.test(ua);
/** 在 LINE、FB 這些 App 裡面打開的網頁，Google 不給登入 */
const boxed = LINE || /FBAN|FBAV|Instagram|MicroMessenger|; wv\)/.test(ua);

/** 放在 claude.ai 時，正在看的人。名字和頭貼跟著 Claude 帳號，只拿來顯示，不存進資料庫 */
let viewer = null;
export async function meet(then) {
  if (!hosted) return;
  try { const m = await (await window.claude.use('user'))?.me(); if (m?.name) { viewer = { name: m.name, photo: m.avatarUrl }; then(); } } catch { /* 讀不到就用自己填的 */ }
}
/** 自己改過的名字和頭貼優先，再來是登入的帳號。from 是帳號原本的，mine 是自己改過的 */
export function who() {
  const mine = planNow('me') ?? {}, from = account ?? viewer ?? {};
  return { name: mine.name || from.name || '', photo: mine.photo || from.photo || '', mine, from };
}
const avatar = (px, photo = who().photo) => `<img class="face" src="${esc(photo || 'icon.svg')}" alt="" width="${px}" height="${px}" referrerpolicy="no-referrer">`;
/** 名字當標題：英文和數字用宋體；其他字宋體檔案裡不一定有，整個用黑體。太長就縮小 */
export function nameTag(tag = 'h1', more = '') {
  const name = who().name; if (!name) return `<${tag}${more}>山友</${tag}>`;
  const wide = [...name].reduce((n, c) => n + (c.codePointAt(0) < 0x2e80 ? .6 : 1), 0);
  return `<${tag}${more} class="name${/^[\x20-\x7e]+$/.test(name) ? '' : ' own'}" style="--w:${Math.max(wide, 3).toFixed(1)}">${esc(name)}</${tag}>`;
}
export function meButton() {
  const out = canLogin() && !account;
  return `<button class="me${ui.busy ? ' busy' : ''}" data-act="me" aria-label="${out ? '登入，或改名字和頭貼' : '我的名字和頭貼'}">${avatar(58)}<i class="orbit"></i>${out ? '<span>登入</span>' : ''}</button>`;
}

/* ---------- 點開頭貼之後的紙 ---------- */
const G = '<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
/** 用 Google 登入的按鈕。在 LINE 裡面時，改成請手機的瀏覽器打開 */
const login = again => `${boxed
  ? `<p class="warn">${icon('triangle-alert')}<span>${LINE ? 'LINE 裡面不能用 Google 登入，要用手機的瀏覽器打開。' : '這個 App 裡面不能用 Google 登入。請從右上角的選單，改用瀏覽器打開。'}</span></p>${LINE ? `<a class="btn" href="${esc(location.origin + location.pathname)}?openExternalBrowser=1">用瀏覽器打開</a>` : ''}`
  : `<button type="button" class="google" data-act="login">${G}<span>${again ? '用 Google 重新登入' : '使用 Google 帳戶登入'}</span></button>`}
  <p class="error" id="me-err" role="alert"></p>${navigator.standalone ? '<p class="hint">從主畫面打開時，如果 Google 的視窗沒有反應，請改用 Safari 打開這個網站登入。</p>' : ''}`;

/** 紀錄存好了沒 */
export function syncLine() {
  const n = waiting(), t = trouble();
  if (ui.expired) return `<p class="warn">${icon('triangle-alert')}<span>登入過期了。重新登入之前，新的紀錄先存在這台裝置。</span></p>${login(true)}`;
  return n ? `<p class="fact">${icon('cloud')}<span>還有 ${fmt(n)} 筆等著存到你的帳號。${t ? esc(t) + '。' : navigator.onLine ? '' : '有網路時會自己傳。'}</span></p>`
    : `<p class="fact">${icon('check')}<span>紀錄都存到你的帳號了。換手機或電腦，登入就看得到。</span></p>`;
}
const leftCard = n => n ? `<div class="quiet"><h2>這台裝置上還有 ${fmt(n)} 筆紀錄</h2><p>是沒登入的時候存的。放進你的帳號，換手機也看得到。</p><button type="button" class="solid" data-act="adopt">放進我的帳號</button></div>` : '';
const head = inner => `<header>${inner}<button type="button" class="round" data-act="closeme" aria-label="關閉">${icon('x')}</button></header>`;

/** draft 是選好還沒存的頭貼（空字串是拿掉），left 是沒登入時留在這台裝置上的筆數 */
export function meSheet({ draft, left = 0 } = {}) {
  const w = who(), photo = draft === undefined ? w.photo : draft || w.from.photo, out = canLogin() && !account;
  const form = `<form id="meform"><div class="id">${avatar(76, photo)}<div class="row"><button type="button" data-act="pickface">${icon('image-plus')}${photo ? '換頭貼' : '放頭貼'}</button>${(draft ?? w.mine.photo) ? '<button type="button" class="del" data-act="dropface">拿掉</button>' : ''}</div></div>
      <label for="me-name">名字</label><input id="me-name" maxlength="30" autocomplete="nickname" placeholder="${esc(w.from.name || '大家怎麼叫你')}" value="${esc(w.name)}">
      <p class="hint">${account ? '只會改這個網站上的，不會動到你的 Google 帳戶。' : hosted ? '一開始是你 Claude 帳號的名字和頭貼。在這裡改，只有這個網站會變。' : state.mode === 'nas' ? '會存在你的 NAS，每台裝置看到的都一樣。' : '會存在這台裝置。'}</p>
      <button class="wide${out ? '' : ' solid'}">存好</button></form>`;
  const fold = title => `<details class="card proof"${draft === undefined ? '' : ' open'}><summary>${title}</summary>${form}</details>`;
  if (account) return `${head(`<div class="id">${avatar(76, w.photo)}<div>${nameTag('h2', ' id="me-title"')}<p>${esc(account.email)}</p></div></div>`)}
    <div id="me-sync">${syncLine()}</div>${leftCard(left)}${fold('改名字和頭貼')}
    <div class="row"><button type="button" data-act="logout">${icon('log-out')}登出</button><button type="button" class="del" data-act="wipe">刪除帳號和裡面的紀錄</button></div>`;
  if (out) return `${head('<h2 id="me-title">登入，紀錄跟著你走</h2>')}<p>打卡、軌跡、照片和計畫會存到你的帳號，換手機或電腦都看得到。不登入也能用，紀錄只存在這台裝置。</p>${login()}
    <p class="hint">網站會拿到你的名字、頭貼和電子郵件，拿不到密碼。紀錄放在 Google 的 Firebase 資料庫，別的使用者看不到；管理這個網站的人在後台看得到。</p>${fold('不登入，只改名字和頭貼')}`;
  return head('<h2 id="me-title">名字和頭貼</h2>') + form;
}
