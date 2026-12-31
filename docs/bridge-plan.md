# 遊戲資訊與橋接：動工設計（還沒開始寫程式）

依據藍圖「規格：遊戲資訊和橋接插件」。這份是做法，完成後併入 `docs/backend.md` 並刪除本檔。

## 開放方式
- `site-features.js` 加 `game`，預設關閉，和客服中心一樣由 `/admin` 打開。關閉、沒有 `BRIDGE_SECRET` 或還沒執行 0016 時，`/resident/game` 顯示「這裡還沒有開放」，也不放進選單。官方帳號可在關閉時測試。
- `app.js` 的 `SITE_NAV` 等插件接上才加連結。
- `functions/_middleware.js` 的全站密碼會擋住插件，要放行 `/api/bridge/sync`（它有自己的簽章），並在 `tests/site-gate.mjs` 加測試。

## 0016_bridge.sql（只新增表）
- `link_requests`：以 discord_id 為主鍵，記查詢時間、插件回報的 UUID 和名稱、回報時間、解除時間。
- `player_stats`：以 minecraft_uuid 為主鍵，數值放一個 JSON 欄位，插件欄位改變時不用再改資料庫。
- `bridge_requests`：以簽章為主鍵，擋重複請求；刪除 10 分鐘前的，但保留最新一筆當「最後同步時間」。

## POST /api/bridge/sync
- 標頭帶時間和簽章，HMAC-SHA256 簽「時間.內容」。簽章只收 64 個小寫十六進位字元，否則改大小寫就能重送。時間差超過 5 分鐘拒絕，沒有密鑰回 503。
- 記錄簽章和寫入資料放同一個 `batch`，失敗會一起取消，插件可以重送。
- 格式不對整筆回 400，不要默默丟掉。多筆資料用 `json_each` 一次寫入，避免 D1 的查詢次數上限。
- 收：`links`、`players`、`season`、`results`。季節寫進現有的 `pass_seasons`。只保存已綁定玩家的資料。
- 回：2 分鐘內要查詢的 Discord 編號，以及要發放的季卡訂單（已付款、非測試）。交出訂單時改成發放中，收到結果改成已完成或發放失敗，同時寫 `order_events` 並通知玩家。

## 綁定
- 0015 已讓玩家在個人資料自己填 Minecraft ID（`player_claims`，未驗證）。綁定完成寫入 `player_links` 時，同時刪除該玩家的 `player_claims`。
- 玩家在遊戲內綁定，回網站按尋找；插件回報後，本人按「確認是我」才寫入 `player_links`。確認時伺服器再核對 UUID，回報超過 15 分鐘要重找。
- 解除時刪除該玩家的遊戲資料，3 天內不能再綁。插件回報的綁定和網站不同時，也視為解除。
- 步驟只做在 `/resident/game`；個人資料未綁定時放連結，已綁定時放解除按鈕。

## 頁面
- `resident.js` 的 `PAGES` 加 `game`，讀取沿用 `load()`（背景圖靠 `aria-busy` 淡出淡入）。
- 顯示咖豆、通行證等級和進度、遊玩時數、最後同步時間；沒有的欄位不顯示。通行證數字要帶季節編號，換季後不顯示舊等級。

## 同一個 PR 要一起做
`tools/fake-bridge.mjs`（假插件，只准連本機）、`tests/bridge.mjs` 並加進 `check.yml`、`/legal` 隱私權政策、`docs/backend.md`、檔案的 `?v=`。合併前先請負責 Cloudflare 的討論串執行 0016。

## 插件送來時要確認
1. 綁定由 DiscordSRV 還是 TeaVerify 負責、指令是什麼、能不能用 Discord 編號查到 UUID。
2. 咖豆（TeaBeanBank）、通行證（TeaPass）、遊玩時數從哪裡讀，離線玩家讀不讀得到。
3. 通行證經驗是本級的還是累計的，每級所需經驗是否固定，季節有沒有編號和結束日。
4. 怎麼替玩家開通付費獎勵，離線時能不能開通，怎麼避免重複。
5. 獎勵和指令清單的格式；確認後才決定怎麼存，第一版不收。
