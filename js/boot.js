// 網站開不起來時，不要留一片空白。多半是剛更新，瀏覽器裡新舊檔案混在一起：全部重抓一次，還是不行就說清楚。
// 這個檔案要能自己跑，不引用別的檔案。app.js 和 guardpage.js 順利跑完會設 window.awake。
let mending = false;
addEventListener('error', async e => {
  if (window.awake || mending || !(e.message || e.target.src)) return; mending = true;
  let tried = true; try { tried = sessionStorage.getItem('baiyue.again'); sessionStorage.setItem('baiyue.again', '1'); } catch { /* 無痕模式 */ }
  if (!tried) {
    const all = [location.href, ...performance.getEntriesByType('resource').map(r => r.name)].filter(u => u.startsWith(location.origin));
    await Promise.all(all.map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
    return location.reload();
  }
  try { sessionStorage.removeItem('baiyue.again'); } catch { /* 無痕模式 */ }
  (document.getElementById('view') ?? document.getElementById('guard')).innerHTML = '<div class="stuck"><h1>網站現在打不開</h1><p>多半是剛更新，檔案還沒到齊，過幾分鐘再試就好。你的紀錄都還在。</p><button class="solid" onclick="location.reload()">再試一次</button></div>';
}, true);
