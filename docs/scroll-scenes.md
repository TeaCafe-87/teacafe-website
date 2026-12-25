# 捲動場景與共用動態系統

相關檔案：`dist/assets/js/scroll-scene.js`、`dist/assets/js/scroll-motion.js`、`dist/assets/css/scroll-scene.css`、`dist/assets/js/scene-live.js`、`dist/assets/js/ink-fluid.js`、`dist/data/scenes/*.json`、`dist/assets/scenes/<id>/`（素材）、`docs/scenes/<id>/`（交接文件，不部署）、`tools/preview-static.py`。

目前只有職業指南（careers-01）使用。百科原本的三幕 3D 場景（wiki-01～03）已移除，改為翻書開場，見 `docs/scenes/wiki-book/README.md`；下文提到 wiki-01～03 的地方是引擎功能的舊例子，素材與量測工具可從 Git 歷史取回。

## 一、場景（scroll-scene.js）

一個章節 = 一份 JSON + 一段 HTML，不需修改引擎。

```html
<section class="scroll-scene" data-scroll-scene="/data/scenes/careers-01.json" style="--scene-length:560svh">
  <div class="scroll-scene-stage">
    <picture>…poster…</picture>
    <div class="scroll-scene-media"></div>
    <canvas class="scroll-scene-live" data-scene-world></canvas>
    <canvas class="scroll-scene-fluid" data-scene-fluid></canvas>
    <div class="page-title-inner scroll-scene-copy">
      <h1 data-beat="title" data-beat-role="title">…</h1>
      <p data-beat="intro" data-beat-role="body" style="--beat-in:0">…</p>
    </div>
  </div>
</section>
```

- **資料分離**：影格來源、FPS、裁切焦點、遮罩、文字出入時間（beats）在 JSON；文字在 HTML（SEO、管理後台文案編輯仍可用）；動態外觀在 CSS。
- **進度**：`progress = -section.top / (section.height - viewport)`，只讀取位置，不攔截 wheel／touch。以約 80 ms 臨界阻尼追隨，停止捲動即停在對應影格。
- **beats**：`{ id, from, to, edge }`（0–1 的場景進度）。引擎寫入 `--beat-in`、`--beat-out`，兩者都是進度的純函數，所以反向捲動會精確倒放。`data-beat-place="top"` 把該段文字放到畫面上方（例：wiki-02 雲海上方的留白）。
- **renderer**：`frames`（WebP 影格序列畫到 canvas）或 `video`（MP4 currentTime，seek 不重疊）。在 JSON 依桌機／手機設定，可用 `?renderer=video|frames` 覆寫。
- **影格編號**：每個場景的檔案從 `0001` 開始。索引 `i = round(p × (frames − 1))` 對應檔案 `i + 1`；MP4 跳到 `i / fps` 秒。
- **退回靜態**：`prefers-reduced-motion`、`html[data-motion="reduced"]`、Save-Data／2G、`navigator.deviceMemory ≤ 1`、素材錯誤 → `.is-static`：海報 + 依序排列的文字，區塊回到自然高度、不重疊。尚未啟動的後段場景在開機時就標成靜態，頁面不會跳動。無 JS 由 `<noscript>` 樣式處理。
- **停留段（dwell，選用）**：manifest `dwell: [{ at, element, media? }]`。影片停在進度 `at`，`element`（舞台之後的一般文件流區塊）以 1:1 原生捲動經過；`media` 限定在符合的媒體查詢。引擎替它設 `margin-top`、把區塊加長 D＝元素高＋一個舞台高（以 100lvh 量，手機網址列伸縮不會移動），停留段內寫 `--scene-dwell`（0–1，元素蓋住畫面的程度）與 `data-scene-dwell=<元素 id>`。`toProgress`／`toScroll` 是純函數、互為反函數；沒有 `dwell` 的場景行為不變。`scene-journey.js` 在停留段內改用原生捲動。
- **空白場景（`data-scene-blank`）**：影片還沒到位的頁面在 `<section>` 加這個屬性、manifest 的 `sources` 留空（`{}`）。捲動、文字進出、停靠點照常，背景為純白、不建立播放器。影片到位後補上 `sources`／`fps`／`frames`，拿掉屬性即可。目前：職業指南（careers-01）。
- **日夜**：預設只有白天素材，不套假夜色濾鏡，也不改寫使用者的日夜偏好。manifest 若有 `sources.night.{desktop,mobile}`（目前沒有場景使用），場景就跟首頁同一套規則（`teacafe-theme` 設定，`auto` 時台灣時間 18:00–06:00），收到 `teacafe-theme` 事件或跨過整點時在同一捲動位置換片與海報，區塊加上 `data-scene-theme`。

### 多場景串接（wiki-01 → 02 → 03）

Cowork 的三幕是一段連續鏡頭：前一幕第 300 格＝下一幕第 1 格（camera_path.json 數值相同，已驗證）。
- **無縫交接**：後一個區塊以 `margin-top: -100lvh` 與前一個重疊一個舞台高，所以前一個舞台「解除固定」的那一刻，後一個剛好「開始固定」。引擎在固定中的區塊加上 `data-scene-pinned`，CSS 讓它疊在上面。交界兩邊畫的是同一張圖，就算旗標比合成器捲動晚一幀也看不出來。實測：交界前後 3 px，最上層分別是第 299 格與第 0 格；整段 900 格掃描沒有任何一步往回跳。
- **一次只有一幕是完整的**：固定中的場景（active）載入全部 300 格，從目前位置附近開始（先每 4 格，再補齊）。其他場景只保留粗略組（第 1、最後一格、每 32 格，約 11 張，包含交界那一格）。離開固定 1.5 秒後才釋放，停在交界附近不會反覆重載。原因：兩幕各 300 張解碼影格超出 Chrome 的影像解碼快取，畫面上那一幕會在繪製時重新解碼（桌機 p95 10 → 20 ms）。
- **遠處休眠**：區塊離視窗超過 1.5 個畫面高就釋放 renderer、影格、解碼器、即時層與流體（海報保留）；1 個畫面內才啟動（JSON、素材），中間有遲滯。手機一次最多 2–3 個 `<video>`。

### 新增一個場景
1. Cowork 交付影格／MP4／遮罩到 `dist/assets/scenes/<id>/`，交接文件放 `docs/scenes/<id>/`（內含本機路徑，不要放在 `dist/`）。
2. 需要即時世界層時，另備 `dist/data/scenes/<id>.camera.json`。
3. 新增 `dist/data/scenes/<id>.json`（fps、frames、sources、beats、live、camera）。
4. 在頁面放 HTML 區塊；接續上一幕時直接放在前一個 `</section>` 後面。

## 二、共用標題／內文動態（scroll-motion.js）

- 在區域加上 `data-reveal-scope`：其中 `h2` 視為標題，`h3`、`p`、卡片格、FAQ、提示框視為內文；也可標記 `data-reveal="title|body"`。
- 標題：沿用 motion.css 的 kinetic 語言（由左往右的筆刷 clip 揭示＋64px 平移，`--tc-ease`），由捲動位置驅動，可精確倒放；底線同步展開。
- 內文：較晚開始、位移較小、不做逐字動畫。
- 場景內的搜尋框 `<form data-scene-search="#wiki-search">`：送出時把字串交給頁面原有的 Wiki 搜尋欄（觸發它既有的過濾）並捲到該欄位。

## 三、即時世界層（scene-live.js）

預算圖只負責「鏡頭」，會自己動的東西畫在即時層。v2 素材的瀑布、湖面、霧紋理都是靜止的，流動感全部來自這一層。
- **兩種時間**：Scroll Time（畫面上的影格 → Blender 攝影機）決定投影；World Time（`performance.now()`）推動魚、水、霧、燈火。停止捲動只有鏡頭停；往上捲水不會倒流。
- **投影**：`<id>.camera.json`（每格位置＋XYZ euler、28mm／36mm），與 Blender 相同的投影，再套與影格相同的 cover／focus 裁切。重新產生的 wiki-01 與舊版最大差 0.0005（舊版四捨五入），瀑布投影與 camera_analysis.json 一致。
- **遮罩（Cowork masks-*）**：R＝看得到的湖面／河面，G＝看得到的瀑布幕面。只載入畫面上那一格的遮罩（一次一張、捲動中最多約每秒 9 張、停下立刻補上），以 createImageBitmap 在主執行緒外縮小，只讀回很小的點陣。`masks_coverage` 為 0 的格完全不載。
  - 水面層（反光＋錦鯉）乘上 R：岸、石、樹前的魚與反光被擋住。
  - 瀑布水絲乘上 G × 影格亮度（G 含兩側淡出的邊）；亮度只在鏡頭停下時讀取，捲動中只用 G。
- **錦鯉**：只在 wiki-01 開頭俯視湖面（第 1–70 格）。12 條 3D 外形各自漫遊、轉向、保持距離。
- **瀑布**：亮的水絲與藍灰的間隙一起沿幕面往下流，加上底部水霧與泡沫光暈。wiki-01 後段與 wiki-02 前段（桌機約 1–30 格）。
- **燈火（wiki-03）**：用 `lanterns_visible`（每格看得到哪幾盞）與 `lanterns_world` 投影；光暈慢呼吸＋快速閃爍＋偶爾暗一下；進洞後（第 130–170 格漸強）燈旁有微塵往上飄。
- **霧**：沿河道的低空霧帶，wiki-01 全段、wiki-02 前 40 格。
- **各幕開關**：manifest `live`：`koi`、`water`、`waterfall`、`mist {frames}`、`lanterns {glowM, dark}`。
- **圖層**：桌機直接畫進影格 canvas（影格→世界）；手機畫在 video 上方的獨立 canvas（第二張全畫面 canvas 疊在變動的 canvas 上，桌機每幀多約 6 ms）。

修掉一個舊錯誤：水絲的淡入淡出寫成 `sin(π·min(1,…))`，在幕面中段為 0，所以之前水絲只在頂端與底部出現。改為 `sin(π/2·…)` 後，停止捲動 0.5 秒，瀑布區域約 3% 的像素有可見變化（之前約 0%）。

## 四、水墨流體游標（ink-fluid.js）

首頁、規則頁同一份滑鼠煙霧，做法與參數寫在檔案開頭。可吃 `<video>` 或完整畫面的 `<canvas>`；`destroy()` 立即釋放 GPU。只在 `(hover: hover) and (pointer: fine)` 啟用，每個場景各自掛載，只有固定中的舞台接受攪動。

## 五、分段導覽與快速導覽（journey-nav.js / scene-journey.js）

**共用分段滾動（journey-nav.js）**：首頁原本的滾輪、觸控、方向鍵、Page Up／Down、Space、Home／End 分段與 Topbar 收合，抽成 `TeaJourneyNav({ stops, page?, paused?, heroY?, pinTopbar? })`。首頁（home-journey.js）與場景頁都呼叫它，動畫曲線、時長、慣性判斷、Topbar 行為完全同一份。
- 一次明確的滾動意圖＝滑到下一個停靠點；滑行途中再滾，會延續到下一站，不會停在半路。觸控板的遞減慣性不算新的意圖，一次滑動不會跳過好幾站。
- 停靠點只是捲動位置，影格與文字 beats 本來就由捲動位置決定，所以滑行過程中鏡頭與文字完全同步。
- 文字欄位、`<dialog>`、`paused()` 為真時（例如開著閱覽介面）不攔截，維持原生捲動。減少動態效果：滑行改為瞬間跳到該站（首頁）；場景頁直接不攔截。
- Topbar：頁面頂端顯示；開始往下探索後收合；往上滾短暫顯示約 2.6 秒；滑鼠移到畫面最上緣、鍵盤焦點進入、`更多` 選單或設定／登入對話框開著、`pinTopbar()` 為真時都保持顯示。手機（粗指標）沿用既有 CSS，一直顯示。

**場景停靠點（scene-journey.js）**：每一幕在 HTML 宣告 `data-scene-stops="0.4,0.73"`（該幕進度），加上頁首與頁尾就是全部停靠點。直式影片的構圖不同時，另寫 `data-scene-stops-portrait`。七大頁面之後的場景只需要寫這個屬性。
- 頁面自己記住捲動位置（`history.scrollRestoration = 'manual'`，存在各歷史紀錄的 state），避免瀏覽器的還原和「關閉閱覽介面回到原位」互相打架。重新整理會回到原本的場景位置。

**飛行（`TeaSceneJourney.fly`）**：`fly({ from: { scene, p }, to: { scene, p }, duration, veilAtEnd })`。
- 鏡頭還在起點很前面（超過 1.6 個畫面）：水墨遮罩淡入 → 跳到起點 → 等該格影格可畫（`Scene.readyAt`，最多 3 秒，超時就放棄飛行、直接開介面）→ 遮罩淡出、開始飛。已經接近或超過起點：從目前位置接著飛，時間按剩餘距離縮短。
- 飛行中路徑上的場景保持完整影格組（`Scene.keepFull`），結束後照常釋放。
- Esc 可中止。減少動態效果、靜態場景時直接回傳 false，由呼叫端立即開介面。
- 引擎另外修正：畫影格時永遠不逆著移動方向退回（取「畫面上那格」與「目標格」之間最新已載入的一格）。之前快速移動時會先畫到目標之後的粗略格、再退回較近的格，造成可見的回補。

## 六、水墨流體與錦鯉
- 流體是首頁同一份 ink-fluid.js、同一組參數。場景頁另外處理：鏡頭在移動時不產生煙，並在開始移動時呼叫 `reset()`，讓已有的煙在 0.5 秒內淡掉。文字層在煙之上，不受影響。
- 錦鯉（scene-live.js）重畫：鈍圓頭、胸鰭後最寬、細尾柄的外形；身體整條隨行進波擺動、轉彎時彎曲；半透明分叉尾鰭與圓形胸鰭；紅白／烏鯉的斑紋裁切在身體內；背線增加立體感；依深度混入水色並降低不透明度；湖底一層很淡的影子。數量、位置、游動邏輯與素材不變。

## 七、已知限制

- 沒有實體 iPhone／Android、沒有 Safari 測試。
- `/api/*` 在純靜態伺服器不可用；需要 Cloudflare Pages 本機環境（wrangler）才能驗證。

## 八、規則頁

規則頁不再是捲動場景，改用和室屏風（rules-02），說明見 `docs/scenes/rules-02/README.md`。舊版 rules-01 的交接文件和影片工具仍留在 `docs/scenes/rules-01/`、`tools/rules-video/`。
