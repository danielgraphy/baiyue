// Google 登入要用的 Firebase 設定。null 就是還沒開，登入按鈕不會出現。
// 照 README「打開 Google 登入」做完，把 Firebase 給的那一段貼成下面這樣：
//   export const config = { apiKey: "…", authDomain: "….firebaseapp.com", projectId: "…", appId: "…" };
// 這幾個值本來就會公開在網頁裡，不是密碼。資料靠 firestore.rules 保護：每個人只碰得到自己的。
export const config = null;
