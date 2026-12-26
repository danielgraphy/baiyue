# ⛰️ 撥雲見山：我的百岳打卡網站

自己用的台灣登山紀錄網站，收錄 100 座百岳和 100 座小百岳。

## 功能

| 功能 | 說明 |
|---|---|
| 打卡 | 點一座山、選日期就完成，可以寫筆記，同一座山可以登很多次 |
| 上傳 GPX | 一次可選多個檔。自動算距離、爬升、時間，並找出登了哪些山（離山頂 100 公尺內自動勾選，100～300 公尺列出來讓你決定） |
| 雲海地圖 | 台灣一開始蓋著雲海，走過的路線和登過的山會散開 |
| 每座山的樣子 | 用真實地形算出那座山的稜線。還沒登過時藏在霧裡，打卡後雲散開、太陽升起；放了照片就換成你的照片 |
| 照片 | 每次登頂可以放多張，自動縮小成一張約 200～300 KB，並去掉拍攝地點 |
| 登山日曆 | 看哪幾天在山上，有照片的日子會直接顯示照片 |
| 年度回顧 | 一年做成一張圖，可以下載或分享 |
| 海拔尺 | 把走過的路線並排在同一把尺上，看離玉山還有多高 |
| 成就 | 50 個，用圓環看還差多少 |
| 3D 回顧 | 用真實地形沿著軌跡飛一遍 |
| 登山計畫 | 選一個 GPX（或只填山名、公里和登山口海拔），自動排出每一站幾點到、在哪裡過夜、最晚幾點要往回走，並對照日出日落 |
| 出發倒數 | 從申請入園到打包，照日期列出該做的事，也可以加自己的 |
| 計畫書 | 做成 A4 的 PDF：最晚回報時間、隊員、路線圖、時間表、撤退和備案、裝備清單 |
| 留守 | 產生連結或文字給家人，有時間表、路線、倒數和超時該怎麼辦 |
| 裝備清單 | 分成當天來回和過夜，可以自己增減 |
| 備份 | 在「首頁」最下面，下載／還原所有紀錄，包含照片、裝備清單和登山計畫 |

畫面的顏色、字型和用語規則寫在 [`DESIGN.md`](DESIGN.md)，之後請 AI 改版時，先請它讀這份檔案。

## 怎麼打開

純網頁，不用安裝套件（NAS 版另有一個小小的存檔程式 `nas/server.py`），但要透過網站伺服器開啟（直接點兩下 `index.html` 不會動）：

```bash
python3 -m http.server 8000   # 然後打開 http://localhost:8000
```

也可以直接放到 GitHub Pages、Netlify 這類免費的靜態網站空間，不需要任何建置步驟。

## 改了檔案之後

推上 GitHub 或放進 NAS 之前，要跑一次：

```bash
python3 tools/release.py
```

它把每個檔案的指紋寫進 `sw.js`。看過網站的裝置靠這份清單知道有新版，在背後整份下載好、核對過，才一次換上：剛打開、還沒碰畫面就直接換；正在用的話，最上面會出現「網站有新版本」。**忘了跑，看過網站的裝置會一直停在舊版。** 不確定有沒有漏掉，用 `python3 tools/release.py --check` 檢查。

## 裝在 Synology NAS（紀錄存在自己家）

1. 在 GitHub 按 **Code → Download ZIP**，解壓縮後把資料夾改名為 `baiyue`。
2. 用 File Station 把整個資料夾上傳到 `docker` 共用資料夾，變成 `docker/baiyue`。
   確認 `compose.yaml` 就在 `docker/baiyue` 裡面，而且有 `data` 資料夾。
3. 打開 **Container Manager → 專案 → 新增**，名稱填 `baiyue`，路徑選 `docker/baiyue`，使用現有的 `compose.yaml`，一路下一步。
4. 在家裡的瀏覽器打開 `http://NAS的IP:8765`。
5. 到「首頁」最下面用「還原備份」把舊紀錄搬進來。

- 紀錄在 `docker/baiyue/data`，請用 Hyper Backup 備份這個資料夾。
- **沒有密碼**，同一個網路裡的人都能打開。不要在路由器開放 8765 埠，要在外面用請裝 Tailscale。
- 定位、離線開啟需要 `https` 網址。Tailscale 的 `tailscale serve` 可以提供。
- 更新：用新的檔案蓋掉舊的，**不要動 `data` 資料夾**，再到 Container Manager 重新啟動專案。

## 要知道的事

- **除了 NAS 版，紀錄存在瀏覽器裡**，不會傳到伺服器。清除瀏覽資料就會不見，換裝置前請先到「首頁」最下面下載備份。
  放在 claude.ai 當私人頁面時，則是存在該頁面的資料庫，各裝置會同步。
- **留守不是即時追蹤。** 資料寫在網址 `#` 後面，更新位置要重新傳連結。拿到連結的人都看得到內容。
- **排出來的時間是估的。** 算法是德國工業標準 DIN 33466：平路每小時 3.5 公里、上坡每小時 300 公尺、下坡每小時 500 公尺，每走 1 小時休息 10 分鐘。背很重、下雨、路況差都會更慢，也可以改成慢慢走或照自己以前的速度。
- 山屋和登山口是社群資料，可能正在整修、關閉或改名，自動選的過夜點要先到官網確認。每座百岳要不要入園、入山證是 2026 年 12 月查的，合歡北峰和西峰的入山證各處說法不一；規定和期限都以官網公告為準。要交給國家公園的計畫書請用官網的格式，這裡做的是給自己、隊友和留守人看的。
- 上傳的軌跡會精簡後儲存（形狀誤差約 4 公尺），原始 GPX 請自己留著。
- 離線時可以打開網站，但沒看過的 3D 地形區塊需要網路。
- 山岳座標是社群資料，只適合做紀錄，**不要拿來導航**。

## 檔案

- `js/peaks.js` 山岳資料、`js/gpx.js` GPX 解析與登頂判斷、`js/achievements.js` 成就清單
- `js/map.js` 地圖與雲海、`js/replay.js` 3D、`js/calendar.js` 日曆與年度海報、`js/store.js` 儲存
- `js/views.js` 每個畫面的內容、`js/app.js` 按下去會發生什麼事、`css/app.css` 樣式
- `js/ridges.js` 200 座山的稜線（從地形資料算好的）、`js/scene.js` 把稜線畫成山景
- `js/plan.js` 登山計畫的計算、`js/planview.js` 計畫的畫面、`js/planbook.js` PDF 計畫書、`js/huts.js` 山屋和登山口
- `guard.html` 家人看的留守頁

`assets/serif.woff2`（標題和數字）只包含網站用到的字；新增的字若不在裡面，會自動改用系統字型。加了新標題就跑一次 `tools/font.py` 重做，用法寫在檔案開頭。

## 資料來源與授權

- 山岳座標：© [OpenStreetMap](https://www.openstreetmap.org/copyright) 貢獻者（ODbL），清單參考
  [martinschneider/baiyue](https://github.com/martinschneider/baiyue)（CC BY-NC-SA 4.0，非商業使用）與
  [begin0808/ClimbSmart](https://github.com/begin0808/ClimbSmart)（MIT）。
- 山屋、營地和登山口（`js/huts.js`）：© OpenStreetMap 貢獻者（ODbL），少數來自 [Overture Maps](https://overturemaps.org/) 的 Places（CDLA-Permissive-2.0）。
- 地形：[Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/)；街道圖：內政部國土測繪中心。
- 日出日落：美國海洋暨大氣總署（NOAA）的太陽公式。
- 字型：思源宋體 Noto Serif TC（SIL OFL）；圖示：Lucide（ISC）；程式庫：Leaflet、three.js。授權檔在 `vendor/`。
