---
version: alpha
name: 撥雲見山
description: 台灣百岳與小百岳紀錄網站，每個人看自己的紀錄。沒去過的山藏在霧裡，登過之後雲散開、太陽升起。
colors:
  primary: "#263D2E"
  on-primary: "#FBF8F2"
  primary-dim: "#1B2A20"
  primary-soft: "#415F4E"
  secondary: "#FCB16A"
  on-secondary: "#1B2A20"
  secondary-container: "#FDE6CB"
  on-secondary-container: "#6D3206"
  secondary-text: "#96450C"
  track: "#D9481C"
  surface: "#FBF8F2"
  on-surface: "#1D2A22"
  on-surface-soft: "#586357"
  surface-bright: "#FFFEFB"
  surface-container: "#F2EEE4"
  surface-sage: "#E4E8DC"
  desk: "#E4E1D9"
  divider: "#E3DDCF"
  outline: "#8A9386"
  sea: "#C9D6D0"
  error: "#A5301C"
  on-error: "#FFFFFF"
  error-container: "#F7E3DD"
  on-error-container: "#7D2213"
  sage-deep: "#CFD8C4"
typography:
  display:
    fontFamily: Peak Serif
    fontSize: 42px
    fontWeight: 900
    lineHeight: 1.2
  headline:
    fontFamily: Peak Serif
    fontSize: 34px
    fontWeight: 900
    lineHeight: 1.25
  title:
    fontFamily: Peak Serif
    fontSize: 23px
    fontWeight: 900
    lineHeight: 1.25
  number-hero:
    fontFamily: Peak Serif
    fontSize: 62px
    fontWeight: 900
    lineHeight: 1
  number:
    fontFamily: Peak Serif
    fontSize: 27px
    fontWeight: 900
    lineHeight: 1.3
  list-name:
    fontFamily: Noto Sans TC
    fontSize: 17px
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: Noto Sans TC
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: Noto Sans TC
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.6
  caption:
    fontFamily: Noto Sans TC
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
rounded:
  none: 0px
  sm: 14px
  md: 18px
  lg: 24px
  xl: 28px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 14px
  lg: 20px
  xl: 30px
motion:
  press:
    duration: 100ms
    timingFunction: ease-out
  hover:
    duration: 150ms
    timingFunction: linear
  tab:
    duration: 160ms
    timingFunction: linear
  leave:
    duration: 200ms
    timingFunction: cubic-bezier(.7, 0, .84, 0)
  move:
    duration: 250ms
    timingFunction: cubic-bezier(.65, 0, .35, 1)
  back:
    duration: 260ms
    timingFunction: cubic-bezier(.65, 0, .35, 1)
  dialog:
    duration: 280ms
    timingFunction: cubic-bezier(.16, 1, .3, 1)
  page:
    duration: 320ms
    timingFunction: cubic-bezier(.16, 1, .3, 1)
  ripple:
    duration: 500ms
    timingFunction: cubic-bezier(.16, 1, .3, 1)
  sunrise:
    duration: 1000ms
    timingFunction: cubic-bezier(.16, 1, .3, 1)
components:
  button:
    backgroundColor: "{colors.surface-container}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.full}"
    height: 48px
  button-solid:
    backgroundColor: "{colors.primary-dim}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.full}"
    height: 48px
  button-wide:
    backgroundColor: "{colors.primary-dim}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    height: 54px
  button-round:
    backgroundColor: "{colors.surface-bright}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.full}"
    size: 46px
  text-link:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary-soft}"
  delete-link:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.error}"
  field:
    backgroundColor: "{colors.surface-bright}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.sm}"
    height: 50px
  field-border:
    backgroundColor: "{colors.outline}"
    height: 1px
  header:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.headline}"
  sheet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.xl}"
    padding: 20px
  card:
    backgroundColor: "{colors.surface-bright}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: 20px
  card-label:
    backgroundColor: "{colors.surface-bright}"
    textColor: "{colors.on-surface-soft}"
    typography: "{typography.label}"
  stat-card:
    backgroundColor: "{colors.surface-sage}"
    textColor: "{colors.on-surface}"
    typography: "{typography.number}"
    rounded: "{rounded.lg}"
  summit-day:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.on-secondary}"
    rounded: "{rounded.sm}"
  walk-day:
    backgroundColor: "{colors.secondary-container}"
    textColor: "{colors.on-secondary-container}"
    rounded: "{rounded.sm}"
  climbed-label:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.secondary-text}"
    typography: "{typography.caption}"
  track-line:
    backgroundColor: "{colors.track}"
    height: 4px
  map-sea:
    backgroundColor: "{colors.sea}"
    textColor: "{colors.primary}"
  desktop-background:
    backgroundColor: "{colors.desk}"
    textColor: "{colors.on-surface}"
  row-divider:
    backgroundColor: "{colors.divider}"
    height: 1px
  toast:
    backgroundColor: "{colors.primary-dim}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.lg}"
  plan-route:
    backgroundColor: "{colors.primary}"
    height: 4px
  plan-warning:
    backgroundColor: "{colors.error-container}"
    textColor: "{colors.on-error-container}"
    rounded: "{rounded.md}"
  plan-next-day:
    backgroundColor: "{colors.sage-deep}"
    textColor: "{colors.on-surface}"
  guard-overdue:
    backgroundColor: "{colors.error}"
    textColor: "{colors.on-error}"
    rounded: "{rounded.lg}"
---

# 撥雲見山 設計規範

這份檔案給人和 AI 一起看。改畫面之前先讀它，新頁面就會和舊的長得像一家人。
實際的樣式寫在 `css/app.css`；兩邊不一樣時，要一起改到相同。

## Overview

像清晨在山屋門口看日出：安靜的松綠、霧白，和一點點太陽的橘。每個人用自己的帳號、看自己的紀錄，常在手機上、戶外強光下、手有點冷的時候操作。

**整個網站只有一個主角：藏在霧裡的山。** 每座山都有自己真實的稜線（從地形資料算出來的，不是示意圖）。沒登過時蓋著霧，打卡後雲散開、太陽升起。地圖上的雲海、年度海報、清單小圖都在說同一件事。其他部分保持安靜，不要和它搶。

## Colors

最重要的一條規則：**暖色只代表「去過的地方」**。

- **朝陽橘 secondary**：登頂。地圖上的山頭、日曆上登頂的日子、已解鎖的成就、山景裡的太陽。
- **淡橘 secondary-container**：有走路線但沒登頂的日子、軌跡小圖的底。
- **柿紅 track**：走過的軌跡、海拔尺的山形。鍵盤操作時的外框也用它，因為在每種底色上都看得到。
- **松綠 primary、primary-dim**：標題區、選單、主要按鈕，還有**計畫中、還沒走的路線**（地圖和小圖上是松綠虛線，走過才變柿紅）。
- **苔綠 primary-soft**：圖示、連結、進度條、打勾。
- **霧白 surface 和三種淺底**：頁面、卡片、按鈕、數字區。
- **霧海 sea**：只用在地圖的海。
- **錯誤紅 error**：刪除、錯誤訊息，還有真的危險的提醒（天黑前走不到、申請已經截止），不拿來裝飾。

例外只有兩個，都是要人注意：留守頁的橘色代表「該下山了」、紅色代表「超過最晚回報時間」；畫面最上面連不上 NAS 或雲端的提醒用淡橘。

目前只有淺色，因為戶外看得比較清楚。

## Typography

- **宋體 Peak Serif**：頁面標題、卡片標題、山的頁面上的山名、重要數字。中文、數字和英文都是思源宋體最粗的 900，粗細才會一致。只有這一種粗細，不要用別的。
- **黑體 Noto Sans TC**：其他所有文字，沒有時用系統內建的黑體（iPhone 是蘋方）。
- **使用者自己打的字一律用黑體**，例如軌跡名稱、筆記，因為宋體檔案只裝了網站用到的字。

加了新的宋體標題，就要跑一次 `tools/font.py` 重做 `assets/serif.woff2`，否則新字會變成別的字型。「刣」和「囒」思源宋體的網頁版沒有收，刣牛湖山、貓囒山這兩個山名整個用黑體。

內文不小於 16px，任何文字都不小於 13px，只有地圖的資料來源標示例外。

## Layout

- 手機（820px 以下）：一次一頁，選單在最下面，有首頁、地圖、山岳、紀錄、行前五個。在地圖點一座山，先跳出小卡片，再點才進到山的頁面，地圖不會突然不見。
- 電腦：左邊是 440px 的手機版面，右邊整片地圖，兩塊都是圓角卡片，四周留 18px。
- 頁面左右留 20px，螢幕窄於 370px 時留 16px。
- 一頁裝不下、又常常來回看的內容（例如一份計畫的時間、倒數、計畫書），用紙上的分段按鈕切換，按鈕捲下去也留在上面。
- 內頁都是同一個骨架：上面是深綠標題區或山景，下面一張霧白的紙疊上來 28px。
- 清單直接排在紙上，靠留白分開，不要每一項都包成卡片。

## Elevation & Depth

陰影很淡，只給三種東西：白色卡片、浮在地圖上的按鈕、底部選單。深綠和淺綠的色塊不加陰影，靠顏色就分得開。

## Shapes

- 按鈕是膠囊形；卡片裡佔滿整行的主要按鈕圓角 18px。
- 大圖和紙 28px、卡片 24px、小圖和縮圖 18px、輸入框和日期格 14px。越小的東西圓角越小。
- 圖示一律用 Lucide 的線條圖示，線寬 1.8。只有登入按鈕上的 G 例外，那是 Google 規定的樣子。

## Motion

**真的有東西變了才動。** 動態只用來回答三個問題：「按到了嗎？」「我在哪一頁？」「剛才發生什麼事？」回答不了的就拿掉。

- 主角還是山：**打卡成功的那一刻，雲散開、顏色回來、太陽升起**，1 秒，碰一下就跳過。成就通知等它演完才出來。一個畫面最多一個吸睛的。
- 往下一層從右邊進來，返回往右邊離開。從下面升上來的，就往下收。平行的頁面（首頁、山岳、紀錄）淡過去就好。離開比進來快。
- 平常的操作 100 到 320 毫秒。超過 500 毫秒的只有這幾個：日出、海拔數字、地圖的雲散開、剛上傳的高度圖，都只在有新紀錄時出現一次。
- 不讓人等動畫播完才能按下一步。播到一半又按了別的，就直接跳到結果。
- 自己一直動的只有兩個，都代表「還在忙」：讀取中的灰色版面、頭貼外面的光圈。做完就停，而且不會同時出現。
- 只動位置、大小和透明度，不動高度和寬度，舊手機才不會卡。只有收合的說明例外。
- 滑鼠移上去才有的反應，手機看不到，所以不放重要的資訊。
- 裝置設定「減少動態效果」時，全部直接出現，內容一樣不少。
- 沒有用任何動態套件。會動的寫在 `js/motion.js`，打開關掉和一直循環的寫在 `css/app.css`。

| 哪裡 | 什麼時候 | 怎麼動 | 毫秒 |
|---|---|---|---|
| 按鈕 | 按下去 | 縮一點點；深色按鈕和卡片從手指碰到的地方散開水波 | 100、500 |
| 主選單、分段按鈕 | 換一格 | 底色滑過去，內容從那一邊進來 | 250、220 |
| 換分頁 | 點主選單 | 淡過去 | 160 |
| 下一層、返回 | 點一座山、一條軌跡、一份計畫 | 從右邊進來、往右邊離開 | 320、260 |
| 對話框 | 打開、關掉 | 手機從下面升上來、往下收；電腦浮上來 | 280、200 |
| 照片 | 點縮圖、換一張 | 從縮圖的位置長大；左右滑進來 | 280、200 |
| 清單 | 加一筆、刪一筆、收起一塊 | 其他的滑過去補上 | 250 |
| 打勾、進度條 | 勾一樣 | 勾勾彈一下、進度往前跑、計畫封面的霧散一點 | 180、300、500 |
| 一座山 | 打卡成功 | 雲散開、太陽升起；海拔數字亂跳再停 | 1000、600 |
| 還沒登的山 | 手指或滑鼠滑過 | 霧被撥開，過一下再合起來 | 跟著手指 |
| 首頁大圖 | 往下捲 | 遠的山慢、近的山快，手機幅度減半 | 跟著捲動 |
| 地圖 | 有新走過的地方 | 那裡的雲慢慢散開。手機上等到打開地圖才散 | 900 |
| 高度圖 | 剛上傳 GPX | 從起點走到終點 | 800 |

## Voice & Content Strategy

- 用繁體中文，短句，像山友在說話：「玉山主峰，登頂！」「都帶齊了，路上小心！」
- 按鈕寫會發生什麼事：「登頂打卡」「下載備份」，不寫「確定」「送出」。
- 空白的頁面要告訴人下一步做什麼，不只說「沒有資料」。
- 出錯時說發生什麼、怎麼辦，不說「發生未知錯誤」。
- 單位寫中文：公尺、公里、座。
- 留守頁和安全有關，要寫清楚限制，不能讓家人以為是即時追蹤。

## Components

- **山景**：用在首頁大圖、山的頁面、年度海報。四層稜線由遠到近變深，中間夾霧。那座山有照片時，改放最近一次登頂的第一張照片，並把上半部壓暗，讓白字看得清楚。
- **名字和頭貼**：首頁最上面寫「午安，」和正在用的那個人自己的名字，右上角是他的頭貼。不知道名字時寫「山友」，頭貼放網站的山。名字是使用者自己的字，中文用黑體。
- **Google 登入按鈕**：照 Google 的規定，白底、灰框、彩色的 G，不改成松綠。旁邊要寫清楚會拿到什麼資料、存在哪裡、誰看得到。
- **讀取中的版面**：灰色的塊和真的內容一樣位置、一樣大，讀到了才不會跳。0.3 秒內會好的不用放。
- **山的小圖**：清單左邊的 56px 方圖，同一條稜線的縮小版。灰霧色是還沒登，暖橘是登過了。
- **稜線圖**：山岳頁上方，每座山一根，由北到南排，登過的變橘色。
- **圓環**：成就的進度。解鎖後整個填滿橘色並打勾。
- **直線時間軸**：登頂紀錄、日曆紀錄、裝備清單，用圓形打勾串成一條線。
- **日曆格**：登頂是朝陽橘，只有走路線是淡橘，有照片就放照片並壓暗。
- **地圖山名**：放大後才出現，擠在一起時只留正在看的、登過的、比較高的，不互相疊到。
- **登山計畫的封面**：那座山的稜線。還沒登過就藏在霧裡，出發前的事每做好一樣，霧就散一點；太陽要等登頂才出來。
- **時間表**：左邊是宋體的時間，中間一條直線，右邊是地點。每一段路寫兩行：先寫公里和上升下降，再寫步程從哪裡來（地圖名、「估」或自己填的「步程」）和連休息要走多久。
- **核對清單**：收起來的一張卡片，打開後一行一段，左邊是從哪裡到哪裡，右邊是幾分，最下面連到原圖。
- **倒數清單**：右邊寫「12/28 前」「今天」「現在就做」「已經截止」，不只靠顏色。
- **高度圖**：計畫用松綠和鼠尾草綠，每天深淺不同；走過的軌跡才用橘點。手指在上面滑會顯示那裡幾點走到。
- **海拔尺**：每條路線一個山形，並排在 0 到 4,400 公尺的同一把尺上，寬度是距離，從矮排到高，虛線是玉山。一次只標出選到的那一條。
- **計畫書**：白底的 A4，不用橘色（山景除外），黑白印也看得清楚。同一天的時間表和提醒盡量放在同一頁，沒填的欄位留白給人手寫。
- **留守頁**：最上面先說現在的狀況，再來是時間、電話、地圖、照計畫該走到哪裡，最後是找不到人時的步驟。電話按下去就能撥。
- **刪除**：都要按兩次，第一次變成「再按一次確定刪除」，不跳視窗。

## Do's and Don'ts

- 要：可以按的東西至少 44px 高，戴手套也按得到。
- 要：文字和背景的對比至少 4.5:1。
- 要：顏色之外再加文字，例如「已登頂」「2 座」，不只靠顏色分辨。
- 要：估出來的數字要說是估的，並寫清楚怎麼算。
- 要：從別人的地圖抄來的數字要寫出處，並讓人一段一段對原圖。
- 要：山景用那座山真實的稜線。沒有資料時不要自己畫一座假的。
- 要：重新整理、換分頁再回來，都停在原來看的地方。手機的返回鍵一次退一層。
- 不要：在程式或文字裡寫死任何人的名字。每個人看到的都是自己的。
- 不要：把橘色用在和「去過」無關的按鈕或標籤。
- 不要：把宋體用在內文、按鈕和表單。
- 不要：加玻璃效果、表情符號圖示，或在標題上面加小標籤。
- 不要：在同一頁放第二個會自己動的東西。
