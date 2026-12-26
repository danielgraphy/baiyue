---
version: alpha
name: 撥雲見山
description: 自己用的台灣百岳與小百岳紀錄網站。地圖蓋著雲海，走過的地方才散開。
colors:
  primary: "#12372F"
  on-primary: "#FFFFFF"
  primary-hover: "#1C4D42"
  secondary: "#C92C6D"
  on-secondary: "#FFFFFF"
  tertiary: "#FFC21A"
  on-tertiary: "#2B2100"
  surface: "#FFFFFF"
  on-surface: "#14241F"
  on-surface-soft: "#4D625A"
  surface-container: "#EEF4EC"
  surface-selected: "#DFEADD"
  outline: "#CFDCD2"
  sea: "#BCD3E0"
  stone: "#8D2653"
  error: "#A3183F"
typography:
  display:
    fontFamily: Kai Summit
    fontSize: 40px
    fontWeight: 400
    lineHeight: 1.2
  headline:
    fontFamily: Kai Summit
    fontSize: 32px
    fontWeight: 400
    lineHeight: 1.2
  title:
    fontFamily: Kai Summit
    fontSize: 22px
    fontWeight: 400
    lineHeight: 1.2
  peak-name:
    fontFamily: Kai Summit
    fontSize: 21px
    fontWeight: 400
    lineHeight: 1.3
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
  sm: 4px
  md: 6px
  lg: 8px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 20px
  xl: 28px
motion:
  state-change:
    duration: 200ms
    timingFunction: ease
components:
  button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
    height: 44px
  button-solid:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    height: 44px
  button-solid-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
  peak-chip:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.on-secondary}"
    typography: "{typography.peak-name}"
    rounded: "{rounded.md}"
  form-card:
    backgroundColor: "{colors.surface-container}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    padding: 16px
  form-card-label:
    backgroundColor: "{colors.surface-container}"
    textColor: "{colors.on-surface-soft}"
    typography: "{typography.label}"
  tab-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
  month-selected:
    backgroundColor: "{colors.surface-selected}"
    textColor: "{colors.primary}"
  summit-stone:
    backgroundColor: "{colors.stone}"
    textColor: "{colors.on-primary}"
    typography: "{typography.display}"
  toast:
    backgroundColor: "{colors.tertiary}"
    textColor: "{colors.on-tertiary}"
    rounded: "{rounded.md}"
  delete-link:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.error}"
  map-sea:
    backgroundColor: "{colors.sea}"
    textColor: "{colors.primary}"
  list-divider:
    backgroundColor: "{colors.outline}"
    height: 1px
---

# 撥雲見山 設計規範

這份檔案給人和 AI 一起看。改畫面之前先讀它，新頁面就會和舊的長得像一家人。
實際的樣式寫在 `@css/app.css`；兩邊不一樣時，要一起改到相同。

## Overview

像攤開一張山岳地圖，不像運動 App。給一個人自己用，常在手機上、戶外強光下、手有點冷的時候操作。

**整個網站最特別的是雲海**：還沒去過的台灣蓋著雲，走過才看得見地形。新功能能用到這個想法就用，例如年度回顧的雲海只在那一年走過的地方散開。其他部分保持安靜，不要和地圖搶。

## Colors

每個顏色都對應山上的一樣東西，而且只有一個意思。

- **冷杉綠 primary**：選單、主要按鈕、標題。
- **杜鵑紅 secondary**：只代表「登頂」。數字、山頭、登過的日子。
- **布條黃 tertiary**：只代表「軌跡」和「好消息」，例如路線、成就布條、通知。
- **海藍 sea**：只用在地圖和 3D 畫面的背景。
- **石碑紅 stone**：只用在已登頂的山頂石碑。
- **錯誤紅 error**：刪除和錯誤訊息，不拿來裝飾。

目前只有淺色，因為戶外看得比較清楚。

## Typography

- **楷體 Kai Summit**：山名、標題、重要數字，像山頂石碑上的字。
- **黑體 Noto Sans TC**：其他所有文字，沒有時用系統內建的黑體。

楷體檔案只裝了網站用到的字。加了新的楷體標題，就要重做 `assets/kai.woff2`，否則新字會變成別的字型。使用者自己打的內容缺字時，會自動改用系統字型。

內文不小於 16px，任何文字都不小於 13px。

## Layout

- 電腦：左邊 420px 面板，右邊整片地圖。
- 手機（820px 以下）：選單在最下面，地圖全螢幕；點一座山，資料從下方蓋上來，地圖仍看得到。
- 面板左右留 20px。稜線圖、高度圖貼齊面板兩邊，不留空。
- 清單用細線分隔，不要每一項都包成卡片。

## Elevation & Depth

幾乎不用陰影。只有浮在地圖上的按鈕和手機的下方面板有，讓人知道它們在地圖上面。

## Shapes

按鈕和輸入框圓角 6px。山的形狀用三角形，成就用布條形，石碑用不規則的切角。不用膠囊形按鈕。

## Motion

只有通知出現和消失有動畫。地圖移動和 3D 回顧由使用者啟動。裝置設定「減少動態效果」時，畫面切換不做動畫。

## Voice & Content Strategy

- 用繁體中文，短句，像山友在說話：「玉山，登頂！」「都帶齊了，路上小心！」
- 按鈕寫會發生什麼事：「登頂打卡」「下載備份」，不寫「確定」「送出」。
- 出錯時說發生什麼、怎麼辦，不說「發生未知錯誤」。
- 單位寫中文：公尺、公里、座。
- 留守頁和安全有關，要寫清楚限制，不能讓家人以為是即時追蹤。

## Components

- **山頂石碑**：山的頁面最上方。沒登過是灰石，登過變石碑紅。
- **稜線圖**：每座山一根，由北到南排，登過變杜鵑紅。日曆的月份列用同樣的三角形。
- **成就布條**：黃色從左邊慢慢染滿，代表進度。
- **日曆格**：登頂是杜鵑紅，只有走路線是布條黃，有照片就放照片並壓暗，讓日期看得清楚。
- **照片**：清單裡是 76px 正方形縮圖，點了才放大。
- **刪除**：都要按兩次，第一次變成「再按一次確定刪除」，不跳視窗。

## Do's and Don'ts

- 要：可以按的東西至少 44px 高，戴手套也按得到。
- 要：文字和背景的對比至少 4.5:1。
- 要：顏色之外再加文字，例如「已登頂」「2 座」，不只靠顏色分辨。
- 不要：把杜鵑紅用在和登頂無關的按鈕。
- 不要：加漸層背景、玻璃效果、表情符號圖示。
- 不要：在每個標題上面加小標籤，或給沒有順序的東西編號。
