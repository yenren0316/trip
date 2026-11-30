# 維護規範

這個 repo 放旅行行程網頁，透過 GitHub Pages 公開。修改任何內容前請先讀完這份文件。

## 結構

每個旅行一個資料夾，命名為 `地點-YYYY-MM`（出發年月）：

```
sw.js                         所有行程共用：離線快取
kit/trip-kit.js               所有行程共用：勾選、私人欄位、「這支手機」面板
kit/make-icons.py             產生主畫面圖示
karuizawa-2026-11/
  index.html                  行程頁面本體（這一頁同時是「頁面格式」的參考實作）
  manifest.webmanifest        加到主畫面用
  icon-512.png                主畫面圖示
  apple-touch-icon.png        iPhone 主畫面圖示（180×180）
```

`guitar/` 不是行程，是「指彈筆記」：使用者的吉他練習筆記本，會陸續加入新的練習頁。它接共用小工具（勾選、筆記、離線），但不套下面的「頁面格式」；規則 1、3 照樣適用。

```
guitar/
  index.html                  封面：列出所有練習頁和進度。加新練習時在 .blocks 裡加一張 a.blk
  manifest.webmanifest        整本筆記本是一個主畫面 app
  lib/engine.js               共用引擎：樂理計算、指板圖、撥弦和伴奏、節拍器、示範、計時（用法寫在檔案開頭）
  lib/notebook.css            共用樣式
  improv-28/index.html        練習頁：C 大調即興 28 天。內容在 script 最上面的 DAYS
  songs/index.html            演奏曲：使用者自己打六線譜的工具（曲目列表、編輯、播放）
```

- **每個練習是獨立的一頁**，放在 `guitar/自己的資料夾/index.html`，載入 `../lib/notebook.css` 和 `../lib/engine.js`。練習頁只放內容和自己的切換邏輯；指板、聲音、計時不要複製過去，引擎不夠用就擴充引擎。各頁之間怎麼串接還沒定，使用者說等頁面多了再決定，不要先做。
- **所有練習頁的 kit script 都加 `data-slug="guitar"`**，整本筆記本共用一份手機資料和一份備份。所以 id 要加上這一頁自己的前綴（即興 28 天是 `imp28-`：`imp28-pass-dNN`、`imp28-note-dNN`、`imp28-rec-before`），用了就不要改。
- **換調不要複製頁面。** 引擎的音階、和弦、指型格數都是從主音算出來的（`Guitar.workbench(el, { root: 7 })` 就是 G 大調），和弦用級數寫。目前只做 C 大調，頁面上的說明文字也還是寫死 C；換調後進度要不要分開記，使用者還沒決定，要做之前先問。
- 使用者回報某一天卡住或太簡單時，改那一頁的 `DAYS`。
- **演奏曲的譜不進 repo。** `songs/` 只是打譜工具，譜由使用者自己在手機上輸入，存在 localStorage 的 `guitar:songs`（不是 kit 的資料，有自己的備份和還原）。使用者手上的譜多半是出版品，不要把任何曲子的譜寫進頁面、範例資料或 commit，也不要代為把譜的照片轉成資料；使用者要求時說明原因，請他用工具自己輸入。`guitar:songs` 的資料格式（寫在 `songs/index.html` 的 script 開頭）改了要能讀舊資料。
- 筆記本是深色主題，配色都在 `lib/notebook.css` 的 `:root`。新的練習頁不要自己另外定顏色。
- 有 `demo` 的練習，引擎會在指板下方把同一段畫成六線譜（照目前的指型算格數）。使用者自己寫的段落（某幾小節、某首歌）要顯示六線譜時，擴充引擎讓練習頁直接給音，不要在練習頁另外畫一套。

每個旅行獨立維護：改一個行程時不要動到其他行程的資料夾。`sw.js` 和 `kit/` 是共用的，改了會影響所有行程，只在真的需要時才改。

根目錄不放首頁或行程列表，`sw.js` 裡也不要列出有哪些行程。每個行程各自加到主畫面。

## 規則

1. **頁面上不可以有任何個人資訊。** 包含但不限於：真實姓名、電話、email、住址、生日、護照或證件號碼、訂房／訂票確認碼、會員編號、信用卡資訊、個人照片。飯店、景點等公開的聯絡方式可以放。確認碼這類資料改用私人欄位（見下方），由使用者自己在手機上填。
2. **每個行程頁都要接上共用小工具**，做法見下方「新增行程」。
3. **`data-todo` 和 `data-private` 的 id 一旦用了就不要改。** 手機上的勾選和私人欄位是用 id 對應的，改了 id 等於清掉使用者的資料。項目文字可以改。
4. 使用者說某件事已經完成（已訂、已購、已登錄），在對應的待辦項目加上 `data-done`，不要刪掉項目或把它改成純文字。

## 頁面格式

2026 年 11 月輕井澤行程結束後，使用者的回饋是：旅途中真正用到的只有逐日行程，其他分頁資訊太多。原因有兩個：每次查到的資料（營業時間、備案、價格、注意事項）都被寫進頁面，而且同一件事在總覽、住宿、交通各寫一次，改一個班次要同步改七八處。

新行程照下面的格式做，參考實作是 `karuizawa-2026-11/index.html`。其他既有行程（北海道、仙台山形）還是舊格式，不用主動回頭改；使用者要求時，照本節最後的「把既有行程改成新格式」做。

1. **行程分頁先是每天一張卡片，點一天就全頁展開。** 卡片只有日期、一句標題、當晚住哪。手機上點一天，那一天的行程蓋住整個畫面，**不保留報頭和分頁列**，上方只有關閉、日期、前後一天。旅途中打開頁面，直接進到當天那一頁；出發前和旅程結束後停在每天的卡片列表，出發前另外顯示倒數天數。
2. **行程分兩層，只有兩層。** 這個平衡試了三版才定下來：第一版備註和細節太多，第二版全部拿掉又太少。使用者要的是「一眼看完，但整趟旅程只開這一頁就能完成，不用再去別的地方查」。
   - **第一層（一眼看完）：每一項一行，四個欄位：時間、標籤、名稱、導航。** 標籤是「做什麼」（午餐、新幹線、泡湯），三個字以內；名稱是「在哪或哪一班」（川上庵、上野 → 輕井澤），十二個字以內，手機上不能折行。這一層不放任何備註。會讓行程失敗的時間限制、順路要做的事，可以用幾個字寫進名稱（「樂桃 · 01:35 截止」「東館櫃台 · 換纜車票」）。
   - **第二層（點一下，從下方滑出）：放「人在現場照著做就能完成這一項」的資訊。** 判斷標準是：這件事使用者到了現場會不會需要再去查？會，就放第二層；只有在挑選、比較階段才用得到的，不放。寫成「項目名：一行內容」的對照表，不寫段落，一項最多六七列。常用的項目名：地點／地址、怎麼去、上車／下車、車次、時間／營業、截止、費用、付款、出示、怎麼做、注意、備案。備案最多一個，注意最多兩條。這一項的預約編號用私人欄位放在最下面（同一個 id 可以同時出現在這裡和「訂位與票券」，資料會同步）。
   - 有第二層的項目，右邊有「›」提示可以點；沒有東西可補充的項目不放第二層，也不能點。
3. **頁面只放已決定的事。** 候選比較、評價、推薦理由、查到的背景資料都在對話裡回答使用者，兩層都不放。使用者還沒決定的事，不要先寫成行程。
4. **只列要去做的事**：移動、吃、玩、住。走路轉乘、回房間換衣服這類不用提醒的步驟不列。一天控制在一個手機畫面左右（大約十到十五項）。
5. **同一件事只寫一個地方。** 分頁固定三個，不要另外開「總覽」「住宿」「交通」這類會重複內容的分頁：
   - **行程**：逐日時間軸。班次、時間、地點寫在這裡。
   - **訂位與票券**：航班、車票、住宿、活動、餐廳預約，每筆一張卡片：名稱、狀態、一兩行日期時間，加上私人欄位。私人欄位都放這裡。取消的預約不留卡片。
   - **清單**：行李、採買、待辦（`data-todo`），每項一行、不加說明，最後放私人備註和「這支手機」面板。
6. **要走過去的項目加導航按鈕**，連到 Google 地圖搜尋：`https://www.google.com/maps/search/?api=1&query=…`。查詢字串用當地語言的店名或站名，容易找錯的再加上地址。搭車的項目導航到上車的地方；人已經在現場的項目（在飯店吃早餐、在機場換票）不用加。
7. **旅途中，當天已經過去的項目自動變淡**，下一項標出來並捲到畫面上。最近開始的那一項可能還在進行，不變淡。旅程結束後都不變淡。除了出發前的倒數天數，不顯示任何說明文字。
8. **使用者回報實際發生的事，就把行程改成實際的版本**：刪掉沒去的，時間改成實際的，不保留「原本計畫」。
9. **每個切換都要有過渡動畫**，不能直接閃過去：切換分頁、打開和關閉一天、切換前後一天、打開和關閉第二層。長度約 0.3 秒，淡入加一點位移。系統設定「減少動態效果」時只留淡入淡出，不位移。動畫不能加在蓋版元素（`.dayv`、`.sheet`）的外層：外層有 `transform` 時，`position:fixed` 會改成對著那一層定位，蓋不住報頭。
10. **手機和電腦是兩種版面，但內容只有一份。** 不要另外做一個電腦版的檔案，否則同一件事又要改兩個地方。同一份 HTML，用 `@media (min-width:900px)` 和少量 JS 切換：
    - **手機**：每天的卡片 → 一天全頁展開 → 第二層從下方滑出。
    - **電腦**：三欄並排，左欄是每天的卡片（選到的反白），中欄是當天行程，右欄常駐顯示點到的那一項的第二層。不蓋版、不滑出，也不用返回鍵。換一天時右欄自動顯示下一項（旅途中）或第一項。
    - 「訂位與票券」和「清單」在電腦上排成三欄，**每一欄都從一個小標題開始，三欄頂端要對齊**。做法是把內容包成 `<div class="cols">` 裡的三個 `<div class="col">`，自己決定哪幾組放哪一欄，讓三欄長度接近；手機上照原本的順序往下排。不要用 CSS 多欄（`columns`）自動分配：卡片會被切到下一欄的最上面，三欄頂端就會高低不一。

行程分頁的寫法（樣式和「現在」的判斷邏輯直接從參考實作複製）：

```html
<!-- 每天的卡片 -->
<button class="dcard" type="button" data-day="1"><span class="dc-top"><b>Day 1</b><span>11/23（一）</span><em class="dc-today">今天</em></span><span class="dc-ttl">抵達輕井澤 · 星野區泡湯</span><span class="dc-stay">宿 APA 輕井澤站前</span><span class="cv" aria-hidden="true"></span></button>

<!-- 一天的行程（放在 #dayv 裡）。data-label 和 data-stay 會顯示在那一頁的上方 -->
<section class="day" data-day="1" data-date="2026-11-23" data-label="Day 1 · 11/23（一）" data-stay="APA 輕井澤站前">
  <ol class="its">
    <!-- 有第二層：第一層用 button.row（結尾放 .cv 箭頭），第二層寫在 template.dt 裡 -->
    <li class="it" data-t="09:38">
      <button class="row" type="button"><span class="t">09:38</span><span class="k k-move">新幹線</span><span class="h">上野 → 輕井澤</span><span class="cv" aria-hidden="true"></span></button>
      <a class="go" href="https://www.google.com/maps/search/?api=1&amp;query=JR+%E4%B8%8A%E9%87%8E%E9%A7%85" target="_blank" rel="noopener" aria-label="導航到 JR 上野駅">（圖示）</a>
      <template class="dt">
        <dl class="facts">
          <div><dt>車次</dt><dd>はくたか 557</dd></div>
          <div><dt>時間</dt><dd>09:38 → 10:32</dd></div>
          <div><dt>上車</dt><dd>JR 上野站新幹線月台（地下）</dd></div>
        </dl>
        <div data-private="klook-shinkansen" data-label="Klook 訂單編號（新幹線）"></div>
      </template>
    </li>
    <!-- 沒有第二層：用 div.row，不放箭頭；不用導航：不放 a.go -->
    <li class="it" data-t="22:30"><div class="row"><span class="t">22:30</span><span class="k k-eat">宵夜</span><span class="h">一蘭拉麵</span></div></li>
  </ol>
</section>
```

- 一天的外框（`#dayv`）、第二層的外框（`#sheet`）和開關邏輯整段從參考實作複製。打開第二層時會把 `template.dt` 的內容複製進去，有導航的項目底下會出現一顆大的「導航」按鈕。手機上關閉第二層：按 ✕、點背景、往下滑、按返回鍵；返回鍵先關第二層，再關那一天。
- 第二層同一個項目名底下要分幾行寫，後面幾列的 `<dt>` 留空。

- `data-t` 是 24 小時制的時間，用來判斷這一項過了沒；畫面上顯示的時間寫整齊的「09:38」，不加「~」，不確定時間才寫「晚上」「之後」。項目照時間先後排。
- 發生在當天日期之前的項目（例如前一晚出發去機場）加 `data-o="-1"`。
- 標籤顏色：`k-move` 移動、`k-eat` 吃、`k-see` 逛和玩、`k-ski` 這趟的主題活動、`k-stay` 住宿和其他。
- 想看旅途中的樣子，網址加上 `?now=2026-11-25T14:00`（目的地時間）。

### 做新行程，或把既有行程改成新格式

1. 複製 `karuizawa-2026-11/index.html` 當骨架。`<style>` 和最後的 `<script>` 整段照用，不要重寫；只換 `:root` 的配色、`<title>`、報頭文字、`theme-color` 和 `apple-mobile-web-app-title`。目的地不在日本的話，把 script 裡 `nowKey()` 的 `timeZone: 'Asia/Tokyo'` 換成當地時區。
2. 換掉三塊內容：每天的卡片（`.dcard`）、每天的行程（`#dv-body` 裡的 `section.day`）、「訂位與票券」和「清單」兩個分頁（各自的 `.cols > .col`）。寫法照上面的範例和規則 1–10。
3. 改既有行程時，**原本用過的 `data-todo` 和 `data-private` id 一個都不能少、不能改名**（規則 3）。先把舊頁面的 id 全部列出來，改完再比對一次。舊頁面裡的候選、比較、背景說明不搬過來；使用者到現場用得到的才放進第二層。
4. 舊頁面想先留著對照，就把新的存成同一個資料夾的 `v2.html`，script 標籤加 `data-slug`（見「共用小工具的寫法」），使用者確認後再取代 `index.html`。
5. 交出去之前實際開起來檢查：手機寬度（390px）每一項都是一行、沒有橫向捲動；點一天有全頁展開、點一項有第二層、返回鍵先關第二層再關那一天；電腦寬度（1280px）是三欄而且頂端對齊；用 `?now=` 看旅途中的樣子；頁面上沒有任何確認碼或個資。

## 新增行程

`<head>` 裡、`<title>` 後面加上（短名放主畫面圖示下方，4 個字以內）：

```html
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="theme-color" content="（報頭最上方的顏色）">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="（短名）">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
```

`</body>` 前面、頁面自己的 script 之後加上：

```html
<script src="../kit/trip-kit.js" defer></script>
```

頁面用 Google Fonts 的話，stylesheet 和 `fonts.googleapis.com` 的 preconnect 都要加 `crossorigin`（參考輕井澤頁）。沒加的話瀏覽器不會讓 kit 知道載入了哪些字型檔，第一次打開時字型可能存不到手機，離線就變成系統字型。

`black-translucent` 會讓頁面延伸到 iPhone 狀態列底下，所以頁面必須處理安全區域：viewport 要有 `viewport-fit=cover`，報頭頂端留 `env(safe-area-inset-top)` 的空間，置頂的導覽列在主畫面模式下改停在狀態列下方，並在狀態列底下補一條深色（參考輕井澤頁的 `@media (display-mode: standalone)`）。頁面若沒有處理安全區域，就不要加這一行 meta。

`manifest.webmanifest` 照現有行程的格式寫，`name`、`short_name`、`background_color`、`theme_color` 換成這趟的。圖示用腳本產生（需要 Pillow 和中文字型），配色取自報頭：

```
python3 kit/make-icons.py 資料夾名稱 字 --bg "#色1,#色2" [--fg "#字色"] [--accent "#線色"] [--lines "#紋路色"] [--serif]
```

## 共用小工具的寫法

勾選清單（整行都可以點）：

```html
<ul class="kit-list">
  <li data-todo="pack-gloves">手套</li>
  <li data-todo="qr-klook" data-done>Klook 截圖</li>   <!-- data-done：頁面預設為已完成 -->
</ul>
```

整張卡片當成一個待辦（勾選框放進標題）：

```html
<div class="note" data-todo="tsubasa-seats">
  <h4 data-todo-head>山形新幹線指定席</h4>
  <p>…</p>
</div>
```

私人欄位，放在每筆預訂旁邊（住宿卡片、航班、車票、雪具預約）。內容只存在使用者的手機，不會出現在 repo：

```html
<div data-private="lodge-apa-ueno" data-label="Agoda 訂單編號"></div>
<div data-private="notes" data-label="私人備註" data-multiline data-placeholder="保單號碼、緊急聯絡電話…"></div>
```

「這支手機」面板（離線狀態、加到主畫面說明、備份還原），新格式放在「清單」分頁最後，舊格式放在總覽頁最後：

```html
<div data-kit-panel></div>
```

手機上的資料是照資料夾名稱存的。同一趟行程有第二個頁面時（例如 `v2.html`），在 script 標籤加上 `data-slug`，兩個頁面就共用同一份勾選和私人欄位：

```html
<script src="../kit/trip-kit.js" data-slug="karuizawa-2026-11" defer></script>
```

配色在頁面的 `:root` 設定，對應到這個行程自己的色票：

```css
--kit-accent  勾選完成的顏色
--kit-ink / --kit-ink-2 / --kit-muted   文字三層
--kit-line / --kit-line-soft / --kit-line-strong   線條與框線
--kit-card    按鈕與輸入框底色
--kit-ink-solid   主要按鈕底色
--kit-warn    離線狀態圓點
--kit-radius  面板圓角
```

小工具的樣式選擇器都很單純（例如 `.kit-check`、`li[data-todo]`），頁面需要調整時寫更具體的選擇器覆蓋即可，例如 `.note li[data-todo]{font-size:12.5px}`。

## 離線快取

`sw.js` 對行程頁採「網路優先」：有網路就拿最新版並存一份，網路 3.5 秒沒回應或斷線就用手機裡的版本。所以改完頁面推上去，使用者下次有網路打開時就會更新，不需要額外動作。每個檔案（頁面、`kit/`、`guitar/lib/` 的樣式和程式）每次都會跟伺服器確認有沒有新版，同一個分頁重新整理就看得到，不用開新分頁，也不用在網址後面加版本號。

改了 `sw.js` 的快取邏輯，要把檔案開頭的 `VERSION` 加一。
