# NCKUH ENDO · App 中心

**正式網站：https://chobittso-ai.github.io/APP/**（合併到 `main` 後由 GitHub Actions 自動部署）

登入後進入的 App 入口首頁 —— 純 HTML / CSS / JavaScript，不需建置工具。
點卡片開啟各個 App，或按「分享」把連結複製給其他人使用。

## 快速開始

直接用瀏覽器打開 `index.html`，或起一個本機伺服器：

```bash
python3 -m http.server 8000
# 打開 http://localhost:8000
```

## 登入

- 帳號：`NCKUH`
- 密碼：`ENDO`

> 注意：這是前端擋一般人用的簡單驗證，帳密寫在 `app.js` 中，看得到原始碼就看得到帳密。
> 不是真正的安全機制；若要保護敏感資料，需改接後端驗證。

## 新增 App（上架規則）

**完整規則見 [`docs/ADDING_APPS.md`](docs/ADDING_APPS.md)**，重點：

1. App 放在 `apps/<代號>/index.html`，自給自足、不可用外部 CDN
2. 在 `app.js` 的 `APPS` 陣列把一格施工中佔位換成你的 App（`url` 用相對路徑 `apps/<代號>/`）
3. App 的 `index.html` 開頭加登入保護：
   `<script>if(localStorage.getItem('nckuh_endo_authed')!=='1')location.replace('../../');</script>`
4. 一個 PR 上一個 App，合併到 `main` 即上架

## 併入新工具的標準流程

之前做好的單檔 HTML 小工具，照以下步驟併入 App 中心（案例標記工具、PDF工具箱都是這樣做的）：

1. **建目錄**：工具放到 `apps/<工具名>/index.html`（英文小寫加連字號，例如 `pdf-toolbox`）。
2. **函式庫本地化**：工具若從 CDN 載入函式庫（cdnjs、unpkg 等），下載到 `apps/<工具名>/vendor/`，
   並把 `<script src>` 改成相對路徑（例如 `vendor/pdf-lib.min.js`）。
   這樣 GitHub Pages 部署後不依賴外部 CDN，也不怕 CDN 掛掉或被網路環境封鎖。
   - **若開發環境無法直連 CDN**（例如雲端環境網路政策擋 cdnjs 回 403）：改從 npm registry 抓同一份檔案——
     `npm pack <套件名>@<版本>` 下載官方套件，再從 tgz 解出 `dist/` 裡的 minified 檔（UMD 版），內容與 CDN 相同。
     例：`npm pack pdf-lib@1.17.1` → 解出 `package/dist/pdf-lib.min.js`。
3. **上架**：編輯 `app.js` 的 `APPS` 陣列，用新工具取代一個 `{ ...wipSlot }` 施工中欄位，
   `url` 填 `apps/<工具名>/index.html`。
4. **更新 README**：在下方「檔案結構」補上一行。
5. **驗證**：`python3 -m http.server 8000` 起本機伺服器，開啟工具頁確認函式庫從本地載入成功
   （console 不應出現載入失敗訊息）。

## 風格

現代深色科技感：深藍黑漸層底、玻璃擬態卡片、霓虹藍紫點綴，卡片 hover 發光。

## 檔案結構

```
index.html            登入畫面 + App 入口 + 線條圖示 + 加入主畫面教學
styles.css            Bento 儀表板樣式（淺色，跟著系統切深色）
app.js                登入驗證、App 清單與磚塊、篩選搜尋、我的最愛、分享、
                      加入主畫面、使用統計
apps/<代號>/          各個 App（每個一資料夾）
  case-marker/        案例標記工具（照片標記、裁切、組圖匯出）
  pdf-toolbox/        PDF工具箱（合併、分割、遮蔽個資、旋轉、頁面編輯、
                      PDF 加解密、浮水印、清除中繼資料與圖片轉檔，
                      圖片格式互轉與壓縮；圖片可直接用 iPhone 的 HEIC）
  endo-ppt-generator/ 牙髓病科專科 PPT 製作器（照片 ZIP 依學會範本套版產 PPT）
  live-poll/          即時投票（主持端建題開房，觀眾掃 QR 用手機作答）
  dentfigure/         DentFigure 臨床組圖（X 光片與臨床照排成期刊組圖，
                      衍生自 FigureLab，MIT。index.html 由 make-index.py
                      從 upstream/ 的釘選快照產生，中文化在 i18n-zh-TW.js、
                      行為修正在 fixes.js。詳見該資料夾 README）
  dental-trauma-guide/ 牙外傷處置指南（依 IADT 2020 三份指引整理的 26 種診斷，
                      AAE 2026 不同處並列；決策樹＋查閱雙模式（查閱可切
                      插圖卡片或整棵決策樹總覽）、醫師版／家屬版、中英文切換、
                      依受傷日自動算回診時程與病歷草稿；PWA 可離線。
                      臨床內容資料在 data/，來源與核對紀錄見該資料夾
                      CONTENT-SOURCES.md，插圖規格見 docs/handoff/）
  short-link/         縮網址（建立短網址、看點擊次數、產生 QR code；
                      資料存在自己的 Google 試算表，後端網址在 config.js）
  biostat-guide/      生物統計學習導覽（7 大分類 42 個主題：概念、公式、臨床案例、
                      常見誤用；25 題考試練習，作答紀錄只存在該瀏覽器）
s/                    縮網址的公開轉址頁（…/APP/s/?代號；刻意不加登入保護，
                      點的人不用登入）
manifest.webmanifest  PWA 設定（可加入主畫面）
sw.js                 Service Worker（首頁殼層離線快取）
docs/ADDING_APPS.md   App 上架規則
docs/STATS_SETUP.md   使用統計後端設定步驟
docs/VOTING_SETUP.md  即時投票後端設定步驟（Google 試算表 + Apps Script）
docs/SHORTLINK_SETUP.md 縮網址後端設定步驟（同上；程式碼 docs/shortlink-backend.gs）
tests/                端到端測試（`./tests/run.sh`；首頁在 home-badges、home-bento）
.github/workflows/    pages.yml 合併 main 後自動部署 GitHub Pages
                      dentfigure-upstream.yml 跑 DentFigure 釘選的上游測試
                      （以 paths 限定，只在 apps/dentfigure/ 變動時觸發）
```
