# CLAUDE.md — App 中心開發交接說明

這個 repo 是「NCKUH ENDO · App 中心」：一個純靜態（HTML/CSS/JS，無建置工具）的
App 入口網站，正式站台部署在 **https://chobittso-ai.github.io/APP/**。
使用者（Tso KY）會陸續把單檔網頁型工具交給你併入這個 App 中心，
以下是已驗證可行的完整流程，照做即可。
**上架的完整規則（含檢查清單）另見 `docs/ADDING_APPS.md`，兩份文件互相對照。**

## 架構速覽

```
index.html      登入畫面 + App 入口（帳號 NCKUH / 密碼 ENDO，前端簡易驗證）＋線條圖示 sprite＋加入主畫面教學框
styles.css      Bento 儀表板樣式（淺色；prefers-color-scheme 自動深色，顏色全用 token）
app.js          APPS 清單（磚塊）、登入、篩選搜尋、我的最愛、分享、加入主畫面、統計
assets/         LOGO（TS 標誌；首頁用 logo-mask.png 當 CSS 遮罩）、favicon、PWA 圖示
manifest.webmanifest / sw.js   首頁 PWA（可加入主畫面、離線開得起來）
apps/<slug>/    各個 App，一個資料夾一個 App，入口一律 index.html
  vendor/       該 App 用到的第三方函式庫（本地檔案，不用 CDN）
s/              縮網址的公開轉址頁（唯一放在 apps/ 外的 App 頁面，為了讓網址短；刻意不加登入保護）
tests/          端到端測試（`./tests/run.sh` 一次跑完；首頁徽章在 home-badges、版面／最愛／加入主畫面在 home-bento）
docs/ADDING_APPS.md           App 上架規則（檢查清單版）
docs/STATS_SETUP.md           使用統計設定步驟；後端程式碼 docs/stats-backend.gs
docs/SHORTLINK_SETUP.md       縮網址後端設定步驟；後端程式碼 docs/shortlink-backend.gs
.github/workflows/pages.yml   合併到 main 自動部署 GitHub Pages
```

- 首頁卡片由 `app.js` 最上方的 `APPS` 陣列產生。佔位卡片是 `{ ...wipSlot }`
  （🚧 施工中）；真正的 App 卡片格式：
  `{ name:'工具名', desc:'一句話說明', icon:'camera', url:'apps/<slug>/index.html', added:'YYYY-MM-DD', updated:'YYYY-MM-DD' }`
  （`icon` 填 `index.html` 裡 `<symbol id="i-代號">` 的代號＝雙色調線條圖示〔線條＋`fill-opacity=".2"` 淡色填塊〕；
  填 emoji 也照樣顯示。**每個代號一個色系**：磚塊帶 `data-ic="代號"`，`styles.css` 的
  `[data-ic="camera"]{--ic:var(--teal)…}` 對應顏色〔camera 青、poll 紫、aid 珊瑚紅、pdf 藍、slides 琥珀、figure 綠、qr 玫瑰、stats 海藍〔`--ocean`〕〕，
  沒對到的用主色；新圖示要在那裡補一行。圖示裡要蓋住後方線條的實心區塊用 `style="fill:var(--ic-bg)"`。
  深色模式的主角格／造訪格／開啟圓鈕都是深色 token——**不要再反白**，使用者回報過整片亮白很刺眼、看不到其他卡片，
  `home-bento` 有量亮度擋著。
  App 自己是 PWA 就加 `pwa:true`，卡片標「可加入主畫面」、教學框會列出它）
  （**App 不一定要住在 `apps/` 底下**：`url` 可以是完整外部網址，此時必須另外
  加 `slug:'代號'`——`slugOf()` 先看 `slug` 欄位、沒有才從路徑推導；漏填會讓
  瀏覽次數不計、🆕 判斷不到。外部 App 需與本站同 origin 才共用得到登入狀態。
  首頁徽章與代號的測試在 `tests/home-badges.test.js`）
  （`added` 是**首次**上架日，最新的自動掛 🆕〔60 天內〕，**改版時不要動它**；
  `updated` 是最後改版日，改版時填今天，自動掛 🔄〔14 天內〕，🆕 優先於 🔄；
  瀏覽次數最高的自動掛 🔥）
- **首頁是 Bento 儀表板**（2026-11 改版，使用者從五個方向中選定）：瀏覽次數最高的 App
  自動放大成 2×2 主角格（統計回來前用 localStorage `nckuh_endo_hot` 記住的，再沒有就用最新上架），
  旁邊一格是造訪人次，施工中佔位合併成一格「N 個工具建置中」，**只佔一格**
  （2026-12 使用者要求；原本會拉寬補滿最後一排，只剩 1 個建置中時變成整排虛線框太空。
  最後一排因此可以沒排滿，`home-bento` 只檢查中間各排沒有空洞）。
  `group`（`GROUPS`）不再分兩排，改成磚塊上的標籤＋上方篩選「全部／手機／電腦／我的最愛」；
  `group:'mobile'` 是手機上順手好用的（PWA 一定放這），`'desktop'` 是電腦操作（預設）。
  篩選或搜尋時改成整齊排列（沒有主角格）。
- **我的最愛**：localStorage `nckuh_endo_favs`（App 代號陣列，依加入順序），只存在該瀏覽器；
  「全部」最上面一排快速開啟，下架的代號自動略過、壞掉的 JSON 當空的。
- **加入主畫面**：頂欄按鈕＋手機提示列（關掉存 `nckuh_endo_a2hs_tip_off`）→ 教學框，
  依裝置預選 iPhone／Android／電腦步驟。Android 與電腦 Chrome 有 `beforeinstallprompt`
  就給「一鍵加入」；iPhone 沒有 API 只能教步驟。LINE／FB／IG 內建瀏覽器不能加，會提醒改用
  瀏覽器開（LINE 用網址參數 `openExternalBrowser=1` 直接跳出去）。已經從桌面圖示開
  （standalone）就全部隱藏。**iPhone 的桌面 App 跟 Safari 不共用 localStorage**，
  所以第一次從桌面開要再登入、我的最愛也是分開的——教學框有寫。
- **登入狀態存 `localStorage`（key：`nckuh_endo_authed`，值 `'1'`）——
  不能改用 `sessionStorage`：首頁以 `noopener` 新分頁開 App，
  `sessionStorage` 帶不過去，會把登入過的人誤擋。**
- 已上線 App：`apps/case-marker/`（案例標記工具 v1.5：IndexedDB 自動保存、
  復原、HEIC 轉檔、雙指縮放、常用標籤庫、文字方塊、調色盤、組圖、浮水印、
  乾淨版匯出、批次匯出 zip、PPTX 投影片匯出；v1.4 組圖進階版面
  〔欄數／間距／背景色／標題位置與字級〕、每格取景焦點拖曳、組圖專案
  儲存與載入〔IndexedDB projects store，DB 升到 v2〕；v1.5 圖層順序
  〔帶到最前／送到最後〕、拉平〔任意角度微調旋轉並外擴補白〕、
  Logo／簽名圖片浮水印〔設定內上傳，位置／大小／透明度可調，
  縮到長邊 400 存 localStorage〕；v1.6 PWA〔manifest.webmanifest、
  sw.js〔network-first，離線可用〕、icon-192/512、apple-touch-icon，
  可加入主畫面像 App〕；v1.7 色彩對齊〔選基準照＋在兩張照片點對應同色處，
  1 點＝von Kries 對角白平衡、2 點＝每通道線性 out=a·in+b 併修曝光，
  以 LUT 逐像素套用；幾何不變故標記座標不受影響〕；v1.8 整包備份／還原
  〔zip：backup.json＋photos/*.jpg，含標記／標題／取景／組圖專案／設定；
  還原採「附加」不覆蓋既有照片，照片 id 重新配發〕、遮蔽工具
  〔拖框套用馬賽克或模糊，弱／中／強，可連續遮多處、可復原〕、
  加入照片時以 canvas 重新編碼移除 EXIF／GPS 中繼資料；v1.9 病例分組
  〔IndexedDB cases store，DB 升到 v3；**刻意採代號制，只有 code／note，
  不設姓名與病歷號欄位**——資料全在本機，外流也無法直接識別病患；
  病例列篩選、多選指定、新照片自動歸入目前病例、刪除病例不刪照片、
  備份／還原含病例且以代號比對避免重複；組圖分頁同步有病例篩選與徽章；
  caseId 指向已刪除病例時視為「未分類」避免照片半隱形；v2.0 匯入縮圖
  〔settings.importMax 預設長邊 2560，12MP 匯入 5.5s→0.4s、體積約 1/4；
  可選原尺寸〕、儲存空間顯示與 70% 起警示、**存檔失敗一定提示且可點徽章重試**
  〔idbPut 接 onerror/onabort/oncomplete，只有確認成功才清 needSave，
  失敗會保留待存標記下次重試——先前呼叫後就清掉，失敗即永久遺失〕、
  復原快照不存 srcData〔改用 bmpToDataUrl 於復原時重建，單張省上百 MB〕、
  病例備註顯示、照片庫拖曳排序〔監聽掛 document，拖曳中不重建 DOM〕；
  v2.1 單一病例匯出〔buildArchive({caseId}) 共用備份邏輯，只收該病例的照片、
  該病例本身與「照片全屬該病例」的組圖專案；meta 帶 scope/caseCode。
  匯入沿用既有「📥 還原」——格式相同、以代號比對故不會重複建病例，
  可支援醫師標記→小編後製→回傳的接力協作〕；v2.2 新功能徽章
  〔NEW_FEATURES 清單＋NEW_SINCE 門檻；近期新增的功能按鈕掛紅色「新」，
  點過即永久消失〔localStorage cm_seen_new〕，另有可關閉的提示列列出未用過的
  新功能——因為有些按鈕平常隱藏（如匯出此病例要選定病例才出現）。
  **加新功能時記得在 NEW_FEATURES 補一筆並調整 NEW_SINCE。**〕、
  切到背景／離開頁面時立刻補寫存檔〔visibilitychange＋pagehide → flushNow；
  自動存檔原本延遲 400ms，來不及寫就切走會遺失〕；v2.3 牙齒對齊
  〔在基準照與目標照上各點**同兩個解剖標記**（例如左右犬齒尖），由兩組對應點
  解出相似變換〔旋轉＋等比縮放＋平移〕重繪目標照，再以直方圖法求「完全落在
  有效影像內的最大矩形」自動裁掉旋轉留下的白邊；可選基準照一併裁成同框，
  兩張各自都能復原。幾何改變故標記座標一併換算〔遮罩外的標記捨棄〕。
  **刻意不做全自動特徵比對**〔要載 8MB WASM、口內照可靠度低、醫師本來就
  想自己指定標記〕；只能修旋轉／大小／位置，不同角度拍攝的透視差異修不了，
  UI 有明講〕；v2.4 取景焦點換算〔**修既有 bug**：幾何一改（裁切／旋轉／拉平／
  牙齒對齊），`state.colFocus` 還停在舊座標，組圖會框到別的地方。新增
  `remapFocus(id, fn)`，四個地方都接上，落在新畫面外就取消焦點回到置中〕、
  取點放大鏡〔取點畫布在手機上只有 ~290px 寬，手指移動 1px ≈ 原圖 8.7px 又會
  擋住目標；改成「按住→拖曳微調→放開才落點」，旁邊顯示 132px 圓形放大鏡
  〔`attachPicker()` 共用，色彩對齊與牙齒對齊四個取點畫布都套用；
  取點畫布要設 `touch-action:none` 否則拖曳會捲動視窗〕〕〕。
  v2.5 標準照模板〔組圖分頁最上面選「🦷 根尖片 18 張（全口）」或「📷 口內照 5 張」，
  依牙位排版：根尖片是上排 7＋中間咬翼片 4〔中央留空〕＋下排 7，口內照是十字形。
  **跟一般組圖的差別**：一般組圖是「點選順序＝格子順序」的均勻格狀（上限 8 張、不能留空）；
  模板是「槽位」〔`TEMPLATES`：單位座標矩形，`state.colSlots[模板id]=[photo id|null…]`〕，
  可以留空、上限＝格子數。操作：點格子（藍框＝下一張要放的位置）→點照片放進去並自動跳下一個空格；
  再點已放入的照片＝拿出來；「⚡ 依照片庫順序自動填入」。
  **X 光預設「完整顯示」〔contain，不裁切〕**——一般組圖是填滿裁切，拿來排根尖片會把齒槽骨邊緣裁掉；
  口內照預設填滿。畫面左邊＝病人右側。牙位名稱預設：根尖片不顯示〔對齊使用者給的範例〕、口內照顯示。
  **不做影像辨識**——照片是依點選或照片庫順序放進去的，格子名稱只是位置標示，
  放對不對由使用者確認〔也寫在 UI 的提示裡；早先評估過：要靠 ML 模型、需要病患照片訓練驗證，
  而 repo 是公開的、照片不能離開本機；左右側認錯是臨床錯誤〕。
  **槽位資料必須跟著三條路走，漏一條還原就掉**：組圖專案存檔〔`rec.slots`，`sel` 存已放入的照片〕、
  整包備份還原〔`finish()` 要把 `pr.slots` 的照片 id 用 `idMap` 換成新的〕、刪照片〔`purgeSlots`〕。
  投影片匯出：模板模式整張組圖放同一頁。新增模板只要在 `TEMPLATES` 補一筆〕〕。
  v2.6 依學過的排列建議（實驗）〔**背景**：使用者匯出的 X 光檔案時間全相同、檔名自訂，
  所以檔名／時間路線行不通，只能看影像本身。**這不是影像辨識模型**——沒有預訓練、沒有外部資料：
  使用者按「✓ 這個排列正確」後，App 把每格照片的 24×24 灰階特徵記在 localStorage〔`cm_tplmem`，
  每格最多 6 個範例，不含照片／檔名／病例代號，**不進備份**，可一鍵清除〕；下次拿新的一組按
  「🔍 依學過的排列建議」，用皮爾森相關＋外框長寬比比對，匈牙利演算法〔`assignMax`，**不是貪婪**：
  貪婪會被搶走最佳配對〕求總分最高、每張／每格只用一次；只填還空著的格子，不動手動放的。
  **實測結論（合成資料壓力測試，在 `tests/auto-suggest.test.js`）——這決定了設計，改之前先讀**：
  ① 同一病人追蹤前後 18/18 全對、把握度 0.73~0.95；不同病人差異一大就崩——差異強度
  0.12→0.25 正確率 100%→39%，再大只剩 11~17%。② **把握度分不出對錯，只分得出「是不是同一個病人」**
  〔差異大時對的格子平均 0.51、錯的 0.47，幾乎重疊〕，所以原本「低把握度的也放、標橘色」是錯的設計，
  改成只放同病人等級的相似度〔`SUG_MIN`=0.60〕，其餘**留空**並回報沒放的最高相似度，方便用真實資料校準。
  ③ **形狀（長寬比）不能補分**：白雜訊相關性 σ≈0.042，`R_MIN`=0.15 時 200 張隨機雜訊有 3 張被放進去
  〔1.5%〕，拉到 0.20（4.8σ）才歸零。④ 左右鏡像：合成資料裡鏡像誤放很少，但真實 X 光的左右側
  幾乎只能靠上下文，**一律只是建議、要使用者確認**。
  ⚠ **以上全是合成資料；`SUG_MIN`／`SUG_OK`／`R_MIN` 都是未經真實 X 光驗證的暫定值。**
  真實準確度看畫面上的累計「保留比例」〔每次確認時記：建議幾格、使用者保留幾格〕。
  **如果使用者回報「同一病人也都放不進去」，先看訊息裡「沒放的最高只有 N%」再調 `SUG_MIN`**。
  冷啟動：第一組沒有範例可學，要手動排一次〕。
  v2.7 HEIC 匯入改用 heic-to〔原本的 heic2any 停在 2023 年的 libheif，iOS 18 的 24MP 實拍 HEIC
  會 `ERR_LIBHEIF format not supported`；與 PDF工具箱 v2.12 同一份 `vendor/heic-to.js`（全域 `HeicTo`，
  回傳單一 Blob 不是陣列）＋`heic-to.LICENSE`。**`sw.js` 的 CORE 預先快取清單是寫死檔名的**，
  換 vendor 檔一定要同步改（`addAll` 有一個 404 就整批失敗、而且被 catch 吞掉，離線就整個不能用），
  並把 `CACHE` 版本號往上調。測試 `tests/case-marker-heic.test.js` 有驗清單裡每個檔都存在〕。
  v2.8 版面改版〔使用者從五個方向的模擬圖中選定 **A＋E**。**背景**：手機上工具列一次只看得到 4／15 個鈕，
  「匯出」「復原」要橫向滑才找得到；頂部標題＋分頁＋底部上一張／版權列佔掉近一半螢幕。
  **手機（<900px）＝A**：照片庫／組圖用 Material 式底部導覽列〔`nav` 釘底〕；標記畫面改用 `.ed-bar`（返回／標題／復原／匯出）
  ＋底部分類列 `.dock`（標記／調整／遮蔽／對齊／更多），點類別才展開該類工具。
  **寬螢幕（≥900px）＝E**：頂列變左側導覽軌（`header` 直立）、工具欄全部展開成直欄、右側屬性面板 `.insp`（標記清單＋
  文字／顏色／最前／最後／刪除／完成）、底部縮圖列 `.film`；畫布上的浮動標記列 `#markerBar` 在寬螢幕隱藏（屬性面板取代）。
  **兩者共用同一份 DOM、只靠 CSS media query 切換，工具按鈕的 ID 與 class（`.tool[data-mode]`、`#btnUndo`、`#btnTeeth`…）完全沒變**，
  所以既有的 7 組案例標記測試〔走桌機路徑〕一行都不用改。圖示改用 Lucide sprite〔ISC，`lucide.LICENSE`〕。
  **踩過／要小心的**：①手機離開「標記」類別時要把 mode 改成 `select` 並取消選取、回來還原 `lastMarkMode`，
  否則在別的類別點照片會誤新增標記，浮動列也會一直擋著。②**手機的標記畫面刻意隱藏 `header` 與 `nav`**——
  在手機寬度下 `#tabLib`／`#tabGrid` 在標記畫面是不可見的（走返回箭頭或「更多→組圖」），寫測試要注意；桌機寬度不受影響。
  ③新功能徽章：工具被收進類別看不到，`syncDockBadges()` 把紅點掛在該類別上；新功能按鈕放在某個 `.tg` 裡就自動吃得到。
  ④屬性面板與縮圖列用**簽章**〔`inspSig`／`filmSig`〕比對，沒變就不重繪——`draw()` 拖曳時每一格都會呼叫，
  重建 DOM 會搶走輸入框焦點；手機寬度直接跳過不畫，視窗跨斷點時 `wideMQ` 會重置簽章。
  ⑤**既有行為**：空白處 350ms 內連點同一處＝雙擊還原縮放，會吞掉第二下〔測試連點同一點要加間隔〕。
  ⑥舊的浮動標記列按鈕在手機會被擠成直排〔「文／字」〕，已加 `nowrap`。⑦沒有「重做」——App 本來就沒有，模擬圖上的重做鍵拿掉了。
  **沒做**：方案 B（浮動工具列）、C（深色檢視器，之後可當深色模式加）、D（以標準照進度為主軸）。〕
  **多人即時協作需要後端、
  病患照片會離開裝置，屬不同風險層級，未做；要做需先確認主機、資料落點與資安審查。**
  透視校正經評估暫緩
  〔工程大、臨床用途邊際、手機拖四角體驗差〕，如日後要做再單獨一批）、
  `apps/pdf-toolbox/`（PDF工具箱 v2.6：合併、分割、編輯、轉換、密碼、寄出前整理六個分頁。
  v2.0 合併與分割；v2.1 引入 pdf.js〔legacy UMD，全域 `pdfjsLib`，延遲載入〕
  做頁面縮圖——分割分頁原本每頁只顯示 📄 佔位圖，等於閉著眼睛選分割點，一併修掉；
  新增「編輯」分頁〔遮蔽／旋轉／刪除／依範圍選取／擷取／拖曳重排／頁碼／壓縮〕與
  「轉換」分頁〔圖片轉 PDF、PDF 轉圖片〕。
  **遮蔽是真遮蔽**：用 pdf.js 把該頁畫成點陣圖 → 在 canvas 上塗掉 → 整頁當影像
  重新嵌回去，底層文字真的消失。〔若只用 pdf-lib 畫黑色矩形蓋上去，底下文字原封
  不動留在檔案裡，複製貼上或移掉矩形就看得到——政府／法院文件外洩的經典原因。〕
  預設實心塗黑而非馬賽克：馬賽克在字元集有限時（例如純數字病歷號）有被還原的風險。
  代價是有遮蔽的頁面會變成影像、文字不能再選取，所以只轉有遮蔽的那幾頁。
  遮蔽框存 0~1 相對座標，頁面一旋轉就用 `rotateRect()` 同步換算，不然位置會跑掉。
  頁碼要畫在「看起來的底部」，頁面有 /Rotate 時 PDF 座標系跟視覺方向不一樣，
  `placePageNumber()` 對 0/90/180/270 四種角度各自換算。
  **`pdf.js` 會把傳進去的 ArrayBuffer 轉移給 worker（detached）**，
  後面 pdf-lib 還要用同一份資料，所以 `openWithPdfjs()` 一定要傳 `arrayBuffer.slice(0)` 副本。
  vendor：pdf-lib 1.17.1、pdfjs-dist 3.11.174〔legacy build，pdf.min.js＋worker〕、fflate 0.8.2〔PDF 轉圖片打包 zip〕。
  v2.2 遮蔽視窗可縮放平移〔canvas 絕對定位在 `.redact-viewport` 裡，縮放只改它的
  CSS 寬高；座標一律用 `getBoundingClientRect()` 換算成 0~1，所以縮放平移不影響
  框選準確度。滾輪縮放、雙指縮放平移、框選／移動模式切換〕、遮蔽框可單獨選取
  〔點一下選取，可拖曳移動、按鈕或 Delete 刪除——先前只有「復原上一個」與
  「全部清除」，框歪一個要退掉後面全部〕、**縮圖直接畫上黑塊**〔隱私功能不能
  只掛數字徽章，匯出前要看得到自己遮了哪；遮蔽內容納入縮圖快取 key〕、
  未套用就關閉會先確認〔誤點暗色背景原本會靜靜丟掉所有框〕、
  頁面操作有真正的復原〔`pushUndo()` 存快照，上限 30 步，Ctrl+Z；
  先前只有「全部重來」，刪錯一頁得把旋轉遮蔽排序全部重做。
  **新增會改動 `editorPages` 的操作時記得在前面補 `pushUndo()`**〕、
  遮蔽頁解析度可設定〔原本寫死 200 DPI，300 DPI 的掃描件會被降級〕、
  圖片轉 PDF 補上拖曳排序〔**UI 早就寫了「可拖曳排序」但根本沒實作**〕、
  移除合併分頁沒有作用的「添加書籤」勾選框〔v2.0 就在，程式從沒讀過它〕、
  長時間工作顯示「第幾張／百分比／已產生容量」。
  端到端測試在 `tests/pdf-toolbox.test.js`〔68 項〕。最關鍵的幾項：把成品用
  pdf.js 讀回來看文字圖層，確認被遮的字真的不見、沒遮的頁文字仍在；
  「先遮蔽再旋轉」後取樣像素，確認黑塊落在旋轉後的正確位置、原位置沒殘留
  （遮蔽框、渲染、輸出三邊的座標系必須一致）；以及在放大狀態下用滑鼠實際拖框，
  驗證存下來的相對座標與滑鼠位置吻合。
  **寫測試時 `loadIntoEditor` 這類重新載入的輔助函式，要先把 `editorPages`
  清空再等**——否則「已經有 N 頁」在舊資料上就成立，會在載入完成前往下跑，
  後面設的東西被隨後完成的載入蓋掉（踩過）。
  **密碼加密沒做**——pdf-lib 沒有這個功能〔`setPassword`／`encryptWith` 都不存在〕，
  要做得換函式庫；OCR 也沒做〔tesseract.js 中文語言包 ~15MB，手機上太慢〕。
  v2.3 解除 PDF 密碼〔**pdf-lib 1.17.1 不會解密**，所以另外 vendor 一份
  `@cantoo/pdf-lib` 2.11.1（pdf-lib 的維護分支，有真正的解密實作與 `encrypt()`）
  放在 `vendor/pdf-lib-crypto.min.js`，延遲載入。做法是用正確密碼 `load()`
  再直接 `save()`——不呼叫 `encrypt()` 存出來就是沒加密的檔，
  **文字、書籤與排版完全保留**，不像轉成影像那樣會把文字弄不見。
  **它的 UMD 全域名稱同樣是 `PDFLib`，會蓋掉現有那一份**，
  所以 `loadCryptoLib()` 載入前後要把 `window.PDFLib` 備份再還原。
  分三種情況：`user`（有開啟密碼，要輸入）／`owner`（只有權限密碼，直接移除限制）／
  `none`（本來就沒密碼，按鈕停用）。
  **判斷要用 pdf.js 的 `getPermissions()`**〔回 `null` 是沒加密、回陣列是有權限限制〕，
  不能用 @cantoo 的 `isEncrypted`——那指的是「存檔時要不要加密」而非來源狀態，
  一律得到 false（踩過）。沒密碼就開會丟 `PasswordException` 則代表有開啟密碼。
  **同時修掉一個會默默產出壞檔的既有 bug**：其他分頁用
  `ignoreEncryption: true` 載入加密檔時**不會報錯**——照樣「載入成功」、頁數也對，
  但複製出來的頁面內容是加密的原始位元組，文字全空，使用者拿到一份壞掉的檔卻毫無警告。
  四個分頁改成載入前先用 `blockIfEncrypted()` 主動偵測並擋下、指路到解密分頁；
  先掃原始位元組找 `/Encrypt` 粗篩，命中才載 pdf.js 確認，正常檔案不必為此多載 1.4MB。
  v2.4 設定密碼〔同一份 @cantoo/pdf-lib：`load()` → `encrypt({userPassword, ownerPassword,
  algorithm})` → `save()`，預設 AES-256。兩個密碼設成同一組，使用者只記一個、開啟後有完整權限。
  **刻意不提供「禁止列印／複製」的權限限制**——那種限制任何工具都能一鍵拿掉
  （本工具箱的「解除密碼」就做得到，而且不用密碼），放上去只會給人不存在的安全感；
  UI 有把這個理由寫出來。有密碼確認欄位並即時比對（打錯就鎖死自己，不能等按下去才說）。
  已經有密碼的檔案會擋下來要求先解除，避免疊兩層。
  **加密需要 Web Crypto 的 `crypto.getRandomValues`**，非安全來源（http、file://）會失敗，
  錯誤訊息有特別分辨這種情況。
  「解密」分頁改名「🔐 密碼」，底下分「解除密碼／設定密碼」兩個子分頁；
  **`switchSubTab()` 原本是全域選取 `.sub-tab`，多一組子分頁就會互相關掉**，
  已改成以所在的 `.tab-content` 為範圍、面板用 `data-pane` 標示。
  端到端測試共 108 項，含加密→解密來回一趟驗證文字一字不差。
  v2.5 加密前的防呆提醒〔按鈕預設停用，要同時「密碼兩次一致」＋勾選
  「我了解忘記就打不開、已保留原始檔」才解鎖——純文字提醒放著沒人會停下來看。
  `updateEncryptButton()` 統一判斷啟用條件，密碼欄 input 與確認框 change 都呼叫它，
  加密完的 finally 也回呼它而非寫死 `disabled=false`。
  **使用者要求的「破解（不知道密碼硬開）」已婉拒並不會做**——AES-256 無從暴力破解，
  且放進全院共用工具等於幫忙繞過他人加密，涉個資與病患隱私；能做的是「知道密碼的解除」。〕
  v2.6「📤 寄出前」分頁〔兩個子分頁，同樣用 `data-pane` 範圍化的 `switchSubTab()`〕：
  ①**浮水印**——中文沒辦法用 pdf-lib 內建字型（WinAnsi）畫，改成「把文字畫在 canvas →
  嵌成半透明 PNG → 疊到每一頁」，中英文一視同仁不會亂碼〔`buildWatermarkCanvas()`，
  字級依畫布大小等比例算，所以小預覽與整頁一致〕；置中斜向／鋪滿兩種排列、
  顏色濃淡可調、即時預覽〔用 pdf.js 畫第 1 頁再疊浮水印〕；相同尺寸的頁面共用同一張嵌入圖。
  浮水印是疊圖層、不動原文字。②**清除檔案資訊**——Info 欄位（標題／作者／主旨／關鍵字／
  製作軟體／建立程式／時間）清空，**XMP 中繼資料串流要連物件一起 `context.delete(ref)`**，
  光 `catalog.delete('/Metadata')` 移除參照不夠：孤兒物件仍會被寫進檔案（pdf-lib 不回收），
  真實掃描檔的 XMP 多半壓縮過，等於「看不到但還在」（踩過，測試有驗 raw 位元組）。
  載入時先列出目前藏了哪些資訊給使用者看。兩個分頁都用 `blockIfEncrypted()` 擋加密檔。
  端到端測試共 127 項。〕
  v2.7 浮水印加「圖片」模式〔文字／圖片以 `.mode-toggle`〔`wmMode()`〕切換；
  圖片模式上傳 logo／印章／簽名〔讀成 dataURL→`Image`，存 `wmImage`〕，位置可選
  置中斜向／鋪滿／角落〔`watermarkCorner` 右下左下右上左上置中〕、大小與濃淡可調。
  `buildWatermarkCanvas()` 依 `opts.mode` 分兩路：圖片用 `drawImage`＋`globalAlpha`，
  PNG 去背保留故印章不會有白框；文字維持原本的 canvas 繪字。顏色只對文字顯示、
  大小只對圖片顯示、角落只在位置=corner 時顯示〔`updateWatermarkControls()`〕。
  嵌入與預覽都走同一個 `buildWatermarkCanvas`，所以預覽＝輸出。端到端測試共 135 項。〕
  v2.8 圖片浮水印加 12 個內建 logo〔`WM_LOGOS`，官方品牌檔，去背＋減色〔PNG8 palette〕
  最佳化後放 `assets/logos/`，12 個共約 150K〕：成大醫院院徽／橫式、成大醫學院、牙科部院徽、
  牙醫學系、口腔醫學研究所、成大公衛 6 款〔公衛品牌包只給黑白版故為黑白〕。
  點內建或上傳自己的圖都走 `setWatermarkImageFromSrc(src,name)`〔src 可為 assets 路徑或 dataURL〕。
  **去背做法**：白底 logo 用 ImageMagick 從四角 `-floodfill white -fill none` 只去除邊緣連過來的白，
  內部的白（牙齒、十字白花瓣）保留；已是 RGBA 透明底的則 floodfill 不命中、安全略過。
  SVG（公衛）轉 PNG 用 Chromium 渲染〔ImageMagick 無 SVG delegate〕。端到端測試共 141 項。〕
  v2.9 公衛 3 個字標 logo 換成官方彩色主色版〔深藍 #1e2b4c＋公衛青 #75c5ad，取自品牌包
  「主色」SVG；z 系列 4 個 SVG zip 分別是主色／單色青／單色青／反白，挑主色雙色版〕，
  檔名不變故程式與測試不動；3 個圖騰版品牌包只給黑白故維持黑白〔日後拿到彩色圖騰 SVG 再換〕。〕
  v2.10 公衛 3 個圖騰版也換成彩色〔取自 B 系列「輔助標誌」品牌包的「01 原色 Original」SVG：
  B0 單→`nckuph-sym`、B2-1 簡橫→`nckuph-sym-h`、B2-2 簡直→`nckuph-sym-v`；同為 #1e2b4c＋#75c5ad。
  Chromium 以長邊 2000 渲染再 trim、縮到長邊 500、PNG8 32 色〕，12 個內建 logo 至此全為彩色。
  v2.11 圖片轉 PDF 支援 HEIC／HEIF〔iPhone 預設格式，多數瀏覽器畫不出來：用 heic-to 1.6.5
  〔內含 libheif 1.23.5 WASM，`vendor/heic-to.js`（IIFE 版，全域 `HeicTo`）＋授權 `heic-to.LICENSE`（LGPL-3.0），
  3.2MB，第一次遇到 HEIC 才 `loadHeic()`〕轉成 JPEG 再加入，檔名改 .jpg。
  **Windows 上的 Chrome 選 .heic 時 `file.type` 是空字串**，所以 `isHeic()` 同時看副檔名；
  `accept` 也要補 `.heic,.heif`，拖放原本的 `image/` 過濾也拿掉改由 `addImagesNow()` 判斷。
  轉檔要時間，`addImages()` 用 `imgAdding` promise 串成佇列，連續加兩批不會插隊；
  壞檔逐張略過並點名，不整批失敗。測試用 820 bytes 的真 HEIC〔pillow-heif 產生，
  放在 `tests/fixtures/sample.heic`，與案例標記工具的測試共用〕驗到 PDF 輸出像素。〕
  v2.12 把 heic2any 換成 heic-to〔**不要用 heic2any**：v2.11 首版用它（案例標記工具那份），
  使用者 iOS 18 實拍的 24MP HEIC〔含 HDR gain map `tmap`、`grpl`〕直接
  `ERR_LIBHEIF format not supported`——它的 libheif 停在 2023 年。
  這種檔做不出小的合成樣本（逐一拿掉 tmap／grpl／uri／mime 仍失敗），所以測試直接釘住「載入的是 heic-to」。
  案例標記工具的 `loadHeic()` 原本也是 heic2any，已在案例標記工具 v2.7 一併換掉。〕
  v2.13「轉換」分頁加第三個子分頁「🔁 圖片轉檔」〔每張各自轉成一個檔，跟「圖片轉 PDF」合成一份不同〕：
  讀 JPG／PNG／WebP／GIF／BMP／HEIC，轉出 JPG／PNG／WebP，品質（PNG 無損故隱藏）與長邊上限〔只縮不放〕可選；
  單張直接下載、多張用 fflate 打包 zip〔store〕，同名輸出加 `_2`（`uniqueOutName`）避免 zip 互蓋。
  **WebP 編碼要先實測**（`canEncodeWebp()`）：Safari 舊版的 `toBlob('image/webp')` 會默默改給 PNG，
  副檔名 .webp 內容卻是 PNG，不支援就把選項拿掉。轉 JPG 先鋪白底，否則透明處變黑。
  HEIC 一加入就先轉成 0.95 JPEG 當中繼〔要能預覽、也不能把每張 24MP 點陣圖約 100MB 都留在記憶體〕。
  經 canvas 重新編碼所以 EXIF／GPS 不外流——測試手動在 JPEG 塞一段含 GPS 字串的 APP1，驗輸出位元組裡找不到。
  端到端測試共 174 項。
  v2.14「轉換」分頁加第四個子分頁「🗜️ 圖片壓縮」〔每張壓到「不超過 N KB」：100KB～5MB〕。
  清單處理（選檔／拖放／HEIC／卡片／移除）抽成 `makeImageList(cfg)` 與「圖片轉檔」共用
  〔`icList`／`izList`，`items` 一律原地增刪，外部參照才不會失效；`cfg.resultLine` 讓壓縮卡片多一行結果〕。
  演算法 `compressOne()`：有損格式先二分搜尋品質〔`bestUnder()`，0.4～0.92，0.92 以上檔案暴增畫質卻看不出差〕，
  品質壓到底還太大才縮尺寸〔邊長 ×√(目標/目前)×0.95，檔案大小約與像素數成正比〕，最多 10 輪。
  「自動」格式：不透明→JPG、有透明→WebP（保留透明又能降品質；不支援 WebP 才退 PNG，PNG 只能靠縮尺寸）。
  原本就低於上限的圖只接受比原檔更小的結果；壓不贏（HEIC 本來就比 JPG 省空間）照樣重新編碼去 EXIF，
  但卡片明講「原檔已低於上限」——不能默默變大。端到端測試共 195 項。
  v2.15 換成「學術米白」配色〔使用者從 5 種配色截圖中選的 C，與 PPT 製作器同一套：底 #e6e0d2、
  面板 #fbf9f3／卡片 #fffdf8、成大綠 #018C37（分頁、上傳、進度）、橘 #C9620A（主要動作按鈕）、
  說明框左線 #E67714；標頭改淺底深字＋底部 4px 綠線（用 inset box-shadow，**不加 border 以免高度改變**）。
  **只改顏色／底色／陰影，字型、字級、間距、框線粗細一律不動**——比對 697 個元素位置大小完全相同。
  顏色直接寫進原本的規則〔沒有另外附加覆寫區塊，免得之後改舊規則沒效果〕，套用後與選定預覽逐像素相同。
  同時把原本 26 處對比不足（淺藍字配白底、白字配淺紅按鈕、#999 灰字）都修到 WCAG 3:1 以上；
  檢查方法：把所有分頁與子分頁面板打開，逐一算文字色與實際底色的對比（要先關掉 transition，否則量到動畫中途）。〕
  遮蔽「套用到多頁」經評估暫緩，使用者說先不用）。
  `apps/short-link/`（縮網址 v1.0，2026-11-07 上架：建立短網址、點擊統計、QR code。
  **三個部分**：管理頁 `apps/short-link/index.html`（登入保護＋**建立金鑰**）、
  公開轉址頁 `s/index.html`（網址 `…/APP/s/?代號`，**刻意不加登入保護**——同事用手機相機掃 QR
  開的是沒登入過的瀏覽器；放根目錄是為了網址短）、後端 `docs/shortlink-backend.gs`
  （Google Apps Script＋使用者自己的**獨立**試算表，「短網址」「點擊紀錄」兩個工作表，JSONP 同統計／投票）。
  〔曾試過併進首頁統計那支程式共用試算表，使用者看過後決定**分開**、也不要變成 App 中心的做法——
  各 App 的後端維持各自獨立，不要再提議合併。〕
  後端網址只寫在 `apps/short-link/config.js` 一處（`window.SHORTLINK_ENDPOINT`），兩頁共用；
  **留空＝使用者還沒部署**，管理頁顯示設定說明、轉址頁顯示「尚未設定」。
  **建立金鑰**存在 Apps Script 指令碼屬性 `ADMIN_KEY`（`setup()` 產生、`showKey()`／`resetKey()`），
  不進 repo、也不要請使用者貼給 Claude：NCKUH/ENDO 帳密在公開原始碼裡，只靠它任何人都能拿本站網域做釣魚轉址。
  建立／修改／刪除／看清單要金鑰，轉址不用；連錯 30 次鎖 15 分鐘。
  **只放行 http/https**，後端寫入與轉址頁跳轉前各擋一次（有人直接在試算表填 `javascript:` 也不會在本站執行）。
  寫進試算表的文字一律 `'` 前綴（`asText`）：擋 `=` 開頭的公式注入、`007` 被轉成 7。
  代號不分大小寫；轉址頁吃 `?代號`、`?c=代號`，忽略 `&fbclid=` 之類追加參數與尾巴多帶的標點；
  `?代號+` 只預覽不跳轉不計次。轉址用 `location.replace`（上一頁不會又被轉一次）。
  點擊紀錄只記時間＋代號，不記點擊者。改目標網址＝已印出的 QR 跟著改；代號不能改。
  QR 用 `vendor/qrcode.js`（qrcode-generator，與即時投票同一份），一律白底黑點＋4 格靜區，
  可下載 PNG（可加標題與網址）／SVG／複製圖片。
  測試 `tests/short-link.test.js` 把**真的後端**放進 Node vm＋假試算表跑，QR 用 jsQR 解回比對〔jsqr 是測試依賴，
  `run.sh` 缺了會補裝〕。速度受限於 Apps Script（每次轉址 1～3 秒、冷啟動更久），要瞬間跳轉得換付費服務）。
  `apps/biostat-guide/`（生物統計學習導覽 v2.1，2026-12-01 上架：使用者自寫的單檔 HTML，7 分類 42 主題＋25 題練習，
  內容全在 `TOPICS`／`QUESTIONS` 兩個陣列；版權列＋版本號在 `COPY` 常數〔改版時與標題、程式註解一起改〕；無外部依賴〔原本載 Google Fonts，已拿掉改用系統字型〕。
  作答與瀏覽紀錄存 localStorage `biostat_v2_quiz`／`biostat_v2_vis`——**鍵名不要隨版本號改**，改了舊紀錄就讀不到。
  v2.1 修掉：選了主題後側欄點不動、分類第一次點不收合、搜尋英文標題分大小寫、選擇題正確率分母含計算題、
  生命表的空白被吃掉，以及詳解裡的數字錯誤〔生命表第 4 位小數、OR 信賴區間、樣本數進位等〕。
  `tests/biostat-guide.test.js` 會**從題目重算**生命表、OR 信賴區間、PPV／NPV、ANCOVA 邊際均值，改題目數字前後都要跑。
  **使用者之後若交來新版，要以 repo 裡這份為底改**，否則 v2.1 的修正會被舊檔蓋回去）。

## 併入新網頁工具的標準流程

1. **放檔案**：使用者給的單檔 HTML 原樣放到 `apps/<英文-slug>/index.html`
   （slug 用小寫英文加連字號）。若工具需要第三方函式庫，用 `npm pack <pkg>`
   抓下來放 `apps/<slug>/vendor/`，並在程式裡「首次使用才動態注入 <script>」
   延遲載入（參考 case-marker 的 `loadHeic()` / `loadFflate()`），不要用 CDN。
2. **加登入保護（必要，別漏）**：工具頁 `<head>` 最前面加這一行，
   未登入直開網址會被導回登入頁：
   ```html
   <script>if(localStorage.getItem('nckuh_endo_authed')!=='1')location.replace('../../');</script>
   ```
3. **上卡片**：在 `app.js` 的 `APPS` 陣列，把第一個 `{ ...wipSlot }` 換成
   真卡片（真 App 在前、施工中在後）；沒有佔位了就直接往前插。
4. **改 README**：檔案結構區塊補一行新 App 的說明。
5. **本機驗證**（一定要做）：
   - **既有測試先跑過**：`./tests/run.sh`（會自己起本機伺服器、第一次自動
     `npm install`）。案例標記工具的四組端到端測試在 `tests/*.test.js`，
     改完一定要全綠再送出；新功能請在 `tests/` 補一組，寫法與陷阱見
     `tests/README.md`。
   - 新 App 另外寫腳本：登入 → 點卡片 → 確認新分頁開到工具頁、標題正確，
     再對工具本身做基本操作測試並截圖。
     （Chromium 執行檔在 `/opt/pw-browsers/chromium-*/chrome-linux64/chrome`
     〔舊容器是 `chrome-linux/chrome`，`tests/env.js` 兩種都找〕，
     不要跑 `playwright install`。）
   - 順帶驗證登入保護：未登入直開工具頁網址，應被導回登入頁。
6. **提交**：在指定的 `claude/...` 工作分支 commit → push → 開 draft PR →
   轉 ready → 合併進 main。合併會自動觸發 `pages.yml` 部署，約 1 分鐘生效。
   若 PR 顯示衝突，通常是 main 又動過 `app.js`：fetch main 合併回來、
   手動解 `APPS` 陣列那段即可（原則：保留彼此的卡片）。
7. **確認部署**：用 GitHub Actions API 查 `pages.yml` 最新一次 run 是否
   `success`，並抓 main 上的檔案內容確認版本。
   **不要只查 `pages.yml`**：repo 裡還有別的 workflow（目前是
   `dentfigure-upstream.yml`），合併前要把**這次改動會觸發的每一支**都查過。
   踩過：`dentfigure-upstream.yml` 從 2026-10-26 到 2026-11-10 連紅 8 次
   （GitHub 把 `ubuntu-latest` 換成 Ubuntu 26.04，釘選的 Playwright 1.60
   裝不了相依，13 秒就掛），期間三次合併都引用「有 469 筆上游測試守著」，
   而那道防線其實一次都沒跑。它刻意與 `pages.yml` 分離（才不會擋部署），
   代價就是紅了也不會驚動任何人——所以得主動查。

## 這個環境的已知陷阱（都踩過）

- **容器代理擋 github.io**：無法從這個環境直接開正式站台（curl/WebFetch 都
  403），線上驗證以「部署 run success ＋ main 檔案內容正確」為準。
- **容器代理也擋 CDN**（cdnjs.cloudflare.com 等回 403）：函式庫改從 npm
  registry 抓（在允許清單內）——`npm pack <套件>@<版本>` 後從 tgz 解出
  `package/dist/*.min.js`（UMD 版，與 CDN 檔內容相同）放進 vendor/。
- **Playwright 點首頁卡片**要用 `card.click({ force:true })`（卡片有覆蓋層
  攔截 pointer events；Bento 版的磚塊中心是名稱／說明，不會點到 ☆ 或分享鈕）；`window.open` 帶 `noopener`，等新分頁要監聽
  context 的 `page` 事件而不是 `popup`。
- **pkill 會殺到自己**：Bash 指令字串若含被 pkill 比對的關鍵字，整個 shell
  會被殺（exit 144）。pkill 要單獨執行、且比對字串不要出現在同一條指令。
- **測試前清 IndexedDB**：頁面本身持有連線時 `indexedDB.deleteDatabase` 會
  永遠 blocked——先 `idb.close()`（case-marker 的全域連線變數叫 `idb`）
  再刪，並同時掛 `onblocked`。
- **`[hidden]` 會被自訂 class 的 display 蓋掉**（`.btn{display:inline-flex}`、
  `.new-hint{display:flex}` 都踩過兩次）：案例標記工具已加全域
  `[hidden]{display:none !important;}` 根絕；新專案要留意同一陷阱。
  驗證時要看 `getComputedStyle(el).display`，不能只看有沒有 hidden 屬性。
- **匯出預覽斷言**：`#expImg` 會殘留上一張圖，斷言尺寸前先
  `removeAttribute('src')` 再等 `naturalWidth > 0`。
- **Pages 是 workflow 部署**（Source = GitHub Actions，使用者已在網頁設定
  過一次）。Actions 的 token 不能建立 Pages 站台也不能 workflow_dispatch
  （403 Resource not accessible），要重跑部署就往 main 合一個 commit。
- **對話貼圖拿不到檔案**：使用者貼在對話裡的圖片不會落地成檔案；需要原始
  圖檔時請使用者用 GitHub 網頁「Add file → Upload files」傳進 repo。

## 慣例

- 全站介面文字用繁體中文；工具頁保留原作者的版權宣告
  （©Tso KY - All Rights Reserved），功能改版時把版本號 +0.1
  （標題、徽章、頁尾、程式註解四處同步），並把 `app.js` 中該 App 的
  `updated` 改成當天（`added` 不動）。
- 使用者偏好直接合併上線（會說「合併吧」）；夜間自主工作時先用
  Playwright 完整測過再合併，並在總結時交代測了什麼。
- **使用統計**：首頁以 JSONP 呼叫 Google Apps Script（`app.js` 最上方的
  `STATS_ENDPOINT`），計數存在使用者自己的 Google 試算表；留空即停用，
  失敗一律靜默降級不影響網站。後端程式碼與步驟見 `docs/`。
  **連不上時顯示上次的數字**（2026-12 使用者回報「看不到人次」後加的）：每次成功就把公開數字
  （造訪人次＋各 App 瀏覽次數＋時間）存 localStorage `nckuh_endo_stats`，開頁先顯示它、統計回來再換新；
  連不上就留著並在造訪格標「上次更新 月/日 時:分」，完全沒存過才拿掉造訪格。JSONP 等待上限 15 秒
  （原 8 秒，Apps Script 冷啟動常被切掉）；visit 失敗會再送一次**不帶 event 的唯讀請求**——
  不能重送 visit，前一次可能其實記到了只是回得慢，重送會重複計數。測試在 `home-bento`。
  **公開／私有分界**：首頁只顯示「造訪人次」與各 App 的「瀏覽次數」；
  不重複訪客與登入次數只在試算表後台看得到。
- 首頁（登入、卡片版型、LOGO、樣式）的調整由「首頁對話」負責，
  App 對話只動自己 `apps/<slug>/` 的檔案＋`APPS` 卡片登記，避免互踩。
