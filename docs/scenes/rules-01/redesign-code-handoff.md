# 規則頁改版：程式交接（拿掉點燈、拓印與操作提示，改成直接顯示）

> 給負責網站程式的 Claude Code／工程師。這份文件說明規則頁（`dist/rules.html`）這次要改什麼、為什麼改、怎麼驗收。會一起交付畫圖團隊做好的石板素材（見第 5.4 節）。
>
> 更新：2026-12-05　｜　網站：teacafe.xyz/rules　｜　原始碼：`TeaCafe-87/teacafe-website`
>
> 這份文件**取代** `docs/scenes/rules-01/HANDOFF.md`（以及專案文件 `docs/rules-01-handoff.md`）裡「卷二：石燈籠彈出框」和「卷三：十二座石碑」兩節。背景影片、camera.json、日夜判斷、卷一、牌坊轉場、卷四入山帖都照舊。完成後請在那份 HANDOFF 的決策紀錄補一筆，指向這份文件。

---

## 一、一句話

規則內容不要再藏在互動後面。**卷二燈籠不用點，捲到就亮、文字直接出現；卷三不拓印，十二條規則刻在一塊大石板上，像一般網頁一樣捲過去讀；底部的操作提示整行刪掉。**

---

## 二、站長的回饋與決定（2026-12-05）

| # | 站長回饋 | 決定 |
|---|---|---|
| 1 | 底部的操作提示很醜（「點選石燈，查看機器守則」那行） | 刪掉，不另外放替代的提示 |
| 2 | 點燈籠才看到內容很好笑、不直覺 | 改成捲到卷二就直接顯示 |
| 3 | 石碑選取框大小不對；拓印多餘 | 改成「碑林全文」：一塊大石板刻著全部十二條規則 |
| 4 | 燈籠彈出的框很醜 | 拿掉框。文字直接寫在霧上，四卷共用同一套文字樣式 |

目前線上的問題（1440×900 夜晚版實測）：

- 燈籠紙框用 JS 每一格追燈籠的投影座標，燈籠在畫面邊緣時框會被切到畫面外；標題「禁止複製特性」被擠成兩行；框還蓋住燈籠本身。
- 石碑外框是 CSS 畫的圓頂長方形，熱區又放寬到 44 px，和畫裡各碑的真實形狀（平頂碑、矮碑）對不上。影片原圖只有 403 px 寬，碑本身也很糊。
- 拓印要先塗墨才看得到字。
- 底部提示只有 14 px，淺字壓在影片上，像除錯字幕。
- 另外觀察到：在 800×600 的視窗剛載入時，卷四「給新居民的話」會疊在卷一大標上面閃一下（見第七節）。

---

## 三、改完後的四卷

| 卷 | 影片停留（p） | 內容 | 互動 |
|---|---|---|---|
| 卷一 | 0.00–0.06 | 大標＋副標＋原本的 `.scene-cue`（「向下捲動」） | 無 |
| 卷二 | 0.27–0.36 | **機器守則**：一欄文字直接顯示在霧上；兩盞燈籠依捲動亮起 | 無 |
| （轉場） | 0.40–0.555 | 牌坊，不放文字 | 無 |
| 卷三 | 0.70–0.84 | **碑林全文**：石板升起，十二條規則刻在上面，**影片停住、石板用原生捲動捲過去** | 無（文字可選取、可搜尋） |
| 卷四 | 0.97–1.00 | 給新居民的話＋入山帖蓋印（照舊） | 蓋印 |

---

## 四、要刪掉的東西

先刪，再加。刪完後規則頁的 JS 應該明顯變少。

| 項目 | 位置 |
|---|---|
| 底部操作提示 `<p class="rules-wayfinding" data-rules-hint hidden>` | `rules.html` |
| `.rules-wayfinding` 相關樣式，以及 `:has(.rules-wayfinding…) .scene-cue` 那條 | `rules-scene.css` |
| `hintEl`、`updateWayfinding()` | `rules-scene.js` |
| 兩個燈籠 `<button class="rules-lantern">`、兩個 `<dialog class="rules-lantern-panel">` | `rules.html` |
| 燈籠的開關、`placePanel()`、`placeLanterns()`、`LANTERN_BOX`、光束 `.rules-lantern-beam`、Esc／pointerdown 關閉處理 | `rules-scene.js` |
| `.rules-lantern*`、`.rules-lantern-panel*`、`.rules-lantern-beam*` 樣式，以及 `@keyframes rules-hint-lamp` | `rules-scene.css` |
| `<noscript>` 裡的 `.rules-lantern{display:none}` | `rules.html` |
| 石碑按鈕 `steleUi`、`placeSteles()`、`steleRects`、`.rules-stele-hit`、`.rules-stele-shape` | `rules-scene.js`／`.css` |
| 拓印：整支 `rules-rubbing.js` 和它的 `<script>`、`openRubbing()`、`rubbingOpen()`、CSS 的「Single-stele view: rubbing」整段 | 多處 |
| 已拓記錄 `teacafe-rules-rubbed`、`markRubbed()`、`renderTally()`、`.is-rubbed`、印章的「全碑」特殊字 | `rules-scene.js`／`.css` |
| `data-hot` 驅動的提示動畫（`rules-hint-sweep` 等） | `rules-scene.css` |

**保留**：`project()`、`frameNow()`、`requestVideoFrameCallback` 取格、camera.json 載入。即時動態層（`rules-live.js`）還需要它們來畫燈籠光暈、霧和白鶴。

印章一律蓋「已讀」。舊訪客 localStorage 裡留著的 `teacafe-rules-rubbed` 不用清，不讀就好。

---

## 五、要做的東西

### 5.1 共用的「霧上題字」樣式（卷二、卷三標題、卷四共用）

現在燈籠紙框、拓印宣紙、卷四天空字是三套不同的樣式。改成一套：

- **標題**：書法字（`--tc-brush`），桌機直書、手機橫書，字級和現有 `.scene-heading` 一致。
- **內文**：`--tc-sans`，17px（手機 15px）、行高 1.85–1.9，顏色用現有的 `--r-ink`／`--r-body`（夜晚自動換淺色）。
- **霧底**：文字區塊後面一團羽化的霧，用 `::before` 的大範圍 `radial-gradient`，顏色 `var(--r-halo)`，**沒有邊框、沒有硬邊、沒有卡片**。可以直接把現在手機版 `.rules-summit::before` 的寫法抽成共用 class，桌機也套用。
- 文字對比要達到 WCAG AA（4.5:1），白天、夜晚都要檢查。
- 已經有的 `.rule-section` class 要留著（管理後台的文字編輯靠它，見 5.5）。

### 5.2 卷二：機器守則（直接顯示）

**HTML**：兩盞燈籠的內容合成一欄。內文元素的**標籤和文字都不要改**，這樣管理後台已經存過的修改還對得上：

```html
<div class="rule-section rules-machine" id="automation" data-beat="lanterns">
  <h2 class="scene-heading">機器守則</h2>
  <div class="rule-alert"><b>本服已停止複製特性</b><span>請勿嘗試任何複製機制或漏洞。</span></div>
  <p>茶咖暖居不是完全禁止所有機器。……（原文照搬）</p>
  <ul class="avoid-grid">（原本八項照搬）</ul>
  <p class="tip">若有問題或建議，請使用 Discord 的「問題及建議回報｜support-ticket」表單。</p>
</div>
```

- 原本的兩個 `<h3>`（「禁止複製特性」「避免事項」）拿掉，換成一個 `<h2>機器守則</h2>`。
- **內容重複的問題還沒決定**：規則第 9 條已寫「本服已停止複製特性」，第 10 條已列避免清單。站長決定前，內容先照上面全部保留，不要自己刪。

**位置**：
- 桌機：放在**右上的霧區**。1440×900 實測，卷二停留時右側 x≈62–97%、y≈10–50% 是空的霧和天空；左燈籠在左上（x≈26%）、右燈籠在右下（x≈71%、y≈60–78%），都不能擋到。`.avoid-grid` 維持兩欄。不同視窗寬度要實際截圖確認，必要時把 `textZones` 補一個 `juan2_machine`（桌機、手機各一份）。
- 手機（直式影片）：放在上方霧區，寬度接近全寬，`.avoid-grid` 改一欄。**375×667 放不下時，卷二也改用 5.3 的「停留段」機制**，讓文字自然捲過去，不要縮字或塞進捲動框。

**燈籠光**：
- 捲到卷二時，兩盞燈籠**依 beat 進度一起亮起**，離開時熄滅。這是唯一的「點燈」，而且不用點。
- 由 `rules-live.js` 畫（它已經用 `hotspots.lantern_l/_r` 畫光暈）。把 `draw()` 參數裡的 `active`（原本是「哪一盞被點開」）改成 `lanternGlow: 0–1`，從 `lanterns` beat 的 envelope 算。白天：暖光從 0 漸亮；夜晚：本來就亮，光暈擴大＋現有的輕微閃爍。
- 不需要任何按鈕、焦點或 aria-expanded。

### 5.3 卷三：碑林全文（石板＋影片停留段）

#### 運作方式
1. 捲到碑林（p≈0.70）：碑林出現，卷三標題寫在 `textZones.juan3_steles`（碑林上方的天空）。
2. 繼續往下捲：**影片停在碑林那一格不動**，石板從畫面底部的霧裡升上來，蓋過碑林。石板後方的畫面隨石板升起逐漸被霧淡化（模糊＋紙色／夜霧色），讓刻字好讀。
3. 石板以**原生捲動、1:1 的速度**往上捲。讀完最後一條、石板捲出畫面後，影片才從碑林繼續往山頂播（往卷四）。
4. 往回捲完全倒過來。

#### 關鍵：影片停留段（dwell）
石板很高（桌機約 900–1100 px，手機 2000 px 以上），但目前卷三停留段只分到約 1 個視窗高的捲動距離。不能靠拉長 `--scene-length` 解決，那會讓其他轉場一起變慢。

建議在 `scroll-scene.js` 加一個**可選的停留段**，其他頁面不設就完全不受影響：

```jsonc
// dist/data/scenes/rules-01.json
"dwell": { "at": 0.77, "element": "#basic" }
```

- 引擎量出 `element` 的高度（再加進出各約半個視窗）作為停留距離 D，把 section 的總捲動長度加上 D。
- `progress()`：捲到停留段之前照舊線性；停留段內 progress 固定在 `at`；之後扣掉 D 再線性。`scrollAt()` 做反函數。
- 視窗大小改變或字級改變（`--text-scale`）時重新量 D。
- `data-scene-stops="0.315,0.77,1"` 不用改：0.77 會落在停留段的開頭（石板剛要升起）。
- 其他頁（Wiki、公告的最後一站）之後也會需要「影片停住、內容一直延伸」，所以做成通用功能是值得的。

#### 石板必須是一般文件流（不要用 JS 位移）
石板和規則文字要是 section 裡的**正常文件流內容**，疊在 sticky stage 上面捲過去，不要用 `translateY` 由 JS 推動。這樣下面這些都會自然正常：

- Ctrl+F 搜尋得到規則文字、可以選取複製。
- `#rule-3` 這種網址：直接給每個 `<li>` 加 `id="rule-n"`，用瀏覽器原生錨點跳轉，不用再寫 `openFromHash()` 那套等影片的流程。
- 螢幕閱讀器、鍵盤捲動、reduced-motion／靜態模式都用同一份 HTML，不需要另外排版。

#### HTML
沿用現有 `#basic`，**`<li><b>標題</b><span>說明</span></li>` 結構和十二條文字都不要改**（管理後台與 `tests/rules-scene.mjs` 都依賴它）：

```html
<div class="rule-section rules-tablet" id="basic" data-beat="steles">
  <h2 class="scene-heading">規則</h2>      <!-- 寫在碑額空白帶裡 -->
  <ol class="rule-list">
    <li id="rule-1"><b>友善相處</b><span>……</span></li>
    …（共十二條）
  </ol>
</div>
```

#### 刻字樣式
- 編號：CSS counter，`counter(rule, trad-chinese-formal)` 顯示「壹、貳、參…拾貳」，不要寫進 HTML。
- 標題：書法字，約 26–30px；說明：`--tc-sans` 17px（手機 15px）、行高 1.85。
- **凹刻效果**：字色比石面深（約 `#3a4048`），上緣一道淡暗邊、下緣一道淡亮邊，例如 `text-shadow: 0 1px 0 rgba(255,255,255,.4), 0 -1px 0 rgba(0,0,0,.22)`。實際數值依石板素材調整，對比要達 4.5:1。
- 版面：桌機兩欄（1–6 左、7–12 右，`columns: 2` 或 grid），石板寬 `min(1040px, 88vw)`、置中；手機一欄，石板寬約 `calc(100vw - 24px)`。
- 碑額：`<h2>` 對準素材的碑額空白帶（畫圖團隊會附上碑額在 top 圖裡的 px 位置）。
- emoji：規則原文的 emoji 若之後加回，只放在標題旁、小一號，不要放進直書。
- 第 9 條的 report-ticket 文字，若有檢舉表單網址就做成連結（之前的交接已提過）。

#### 石板與碑林的連動
**不做**「滑鼠移到某條規則，背景對應的碑亮起」。石板升起時會蓋住碑林，看不到亮起的碑，做了也沒有意義。一碑一條改成只是意象：卷三標題旁可以加一句副標說明（例如「十二座碑，十二條守則」，文字請站長確認）。

### 5.4 石板素材（畫圖團隊交付）

畫圖交接見 `docs/rules-tablet-art-handoff.md`。會收到：

| 檔案 | 用途 |
|---|---|
| `rules-tablet-top.png` | 碑首（含碑額空白帶），寬 2400 px，四周透明 |
| `rules-tablet-mid.png` | 碑身中段，寬 2400 px，**上下無縫**，要用 repeat-y |
| `rules-tablet-base.png` | 碑身最下段＋碑座，寬 2400 px |
| `rules-tablet-full.png`、`rules-tablet-preview.png` | 對照用，不上線 |
| 碑額位置說明 | 例如「top 圖 y=260–420、x=700–1700」 |

處理：
- 轉成 WebP（保留透明），放在 `dist/assets/scenes/rules-01/tablet/`，命名 `rules-tablet-{top,mid,base}.webp`。另外輸出約 1200 px 寬的版本給手機（`srcset` 或 media query 擇一）。
- 組裝：top 和 base 保持原比例（`background-size: 100% auto`），只有 mid 重複。**top／base 透明的圓角處不能透出 mid 的材質**：用 `::before`（top）、`::after`（base）加中間一層 mid 背景，或 9-slice `border-image`，擇一。mid 絕對不要拉伸。
- 文字的上下內距要讓第一條、最後一條不壓到碑首、碑座。
- 黑夜：先用 CSS 調成月光石色（`filter: brightness() saturate()` 加一層藍色 multiply），刻字依然要達 4.5:1。站長覺得不自然時，畫圖團隊才會補 `rules-tablet-night-*.png`，屆時換圖即可。
- 素材還沒到之前：先用 CSS 漸層做一塊暫代的灰石色石板，把版面、停留段、刻字對比做完。素材到了再換。

### 5.5 管理後台與資料

- `site-copy-core.js` 的 rules 選擇器：`.rule-section h2/h3/p`、`.rule-list b/span`、`.avoid-grid li`、`.rule-alert b/span`。key 是「標籤＋原文」的雜湊。
  - 內文元素的標籤和文字不變 → 已存的修改照常套用。
  - 拿掉的兩個 `<h3>` → 它們舊的修改會失效（不會報錯）。新的 `<h2>機器守則</h2>` 會自動出現在編輯器裡。
- 不碰後端、D1、API。

---

## 六、測試（`tests/rules-scene.mjs`）

以下斷言跟著舊設計，要換掉，不能直接刪掉了事：

| 舊斷言 | 換成 |
|---|---|
| `layer === 'B' && p >= STELE_P[0]` | 刪除（不再有石碑熱點） |
| `teacafe-rules-rubbed` | 斷言 `rules-scene.js` **不含** `teacafe-rules-rubbed` |
| `rules-rubbing.js` 的 `showModal`、`#rule-${index + 1}`、`ArrowLeft` 等 | 斷言 `rules.html` 不載入 `rules-rubbing.js`、不含 `<dialog`；`#basic .rule-list` 有 12 個 `<li id="rule-1…12">` |
| `.rules-scene.is-static .rules-lantern-panel { position: static…` | 斷言 `#automation` 不在 `<dialog>` 裡、不含 `rules-lantern` |
| `<p class="rules-wayfinding" data-rules-hint hidden>` | 斷言 `rules.html` **不含** `rules-wayfinding`、`data-rules-hint` |
| `[data-hot~="lanterns"] .rules-lantern:not`、`[data-hot~="steles"] .rules-steles li:not(.is-rubbed` | 刪除 |

保留：十二條規則與附錄一致、印章 localStorage 不送後端、`try { return localStorage.getItem(key); } catch`、「no chapter buttons」（這次也**不加**卷次導覽按鈕）。

新增：
- `rules-01.json` 有 `dwell`，`scroll-scene.js` 沒有 `dwell` 的場景行為不變（progress 與 scrollAt 互為反函數的小測試）。
- 石板素材三張 WebP 存在。

CI（`.github/workflows/`）已經會跑這支測試。

---

## 七、順便修

- **載入閃現**：在 800×600 的視窗剛打開 `/rules` 時，卷四「給新居民的話」和印章會疊在卷一大標上，短暫可見後才消失。請查是不是 beat 的初始 `--beat-in` 在 `scroll-scene.js` 接手前沒有預設成隱藏。
- 書法字子集：新用到的字（「機器守則」、壹到拾貳的大寫數字若用書法字）要補進 TeaCafe Shufa 子集。

---

## 八、驗收

1. 320／375／430／768／1024／1280／1440 px 寬，白天與夜晚各截一次卷二、卷三開頭、卷三中段、卷三結尾、卷四。
2. 卷二：不用點就看得到全部機器守則；文字不壓到兩盞燈籠、不超出畫面、沒有硬邊框；燈籠隨捲動亮起與熄滅。
3. 卷三：石板捲動時影片完全不動；石板速度和一般捲動一樣（1:1）；讀完才繼續往卷四；往回捲正確倒轉。手機上十二條都讀得完，沒有內層捲動框。
4. 石板接縫看不出來；碑首、碑座不變形；刻字對比白天、夜晚都達 4.5:1。
5. Ctrl+F 找得到規則文字；`/rules#rule-8` 直接跳到第 8 條。
6. 畫面上沒有任何「點選…」的操作提示；卷一的「向下捲動」提示照舊。
7. reduced-motion、Save-Data、影片載入失敗、沒有 JS 時，所有內容依序可讀。
8. 管理後台改規則文字後，前台石板上的字跟著變。
9. `node tests/rules-scene.mjs` 與其他既有測試通過；Console 沒有錯誤。
10. 其他使用 `scroll-scene.js` 的頁面（Wiki 等）捲動行為不變。

---

## 九、待站長決定（不影響開工）

- 卷二「機器守則」和規則第 9、10 條內容重複，要不要刪減。在決定前，全部保留。
- 卷三標題旁的副標文字。
- 違規處理流程（提醒 → 警告 → 停權）的實際文字，之前的交接說要放在卷四印章下方，目前還沒有文字。
