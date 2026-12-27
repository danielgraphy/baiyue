// Google 登入要用的 Firebase 設定。改成 null 就是關掉，登入按鈕不會出現。
// 自己另外架一份網站的人，照 README「打開 Google 登入」建立自己的 Firebase 專案，把這四個值換成自己的。
// 這幾個值本來就會公開在網頁裡，不是密碼。資料靠 firestore.rules 保護：每個人只碰得到自己的。
export const config = {
  apiKey: 'AIzaSyAdl9WRXHIGScZfUDtM4clYaR5yJ_qJQ5Q',
  authDomain: 'baiyue-78e03.firebaseapp.com',
  projectId: 'baiyue-78e03',
  appId: '1:390422077060:web:098b7088f701319fa6acd1',
};
