# TravelApp
旅團行程與分帳。用邀請碼加入，不用註冊。

## 開啟多人同步
1. 在 https://console.firebase.google.com 建立專案，新增「網頁應用程式」。
2. Authentication → 登入方式 → 啟用「匿名」。
3. 建立 Firestore 資料庫（正式版模式），到「規則」貼上 `firestore.rules` 的內容並發布。
4. 把 `firebaseConfig` 貼到 `config.js`。

沒有設定時是單機模式，資料只存在瀏覽器。
