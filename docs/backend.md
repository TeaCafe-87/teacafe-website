# Cloudflare 後端接線說明

網站維持 Cloudflare Pages 的 `dist/` 靜態輸出與 `functions/` API。社群貼文、留言、讚、分享紀錄及後續可編輯內容放 D1；圖片與影片放 R2。D1 不儲存媒體二進位資料。

## 綁定與遷移

1. 在 Cloudflare Pages 專案設定中，將 D1 綁定變數命名為 `DB`。
2. 將 R2 bucket 綁定變數命名為 `GALLERY_MEDIA`。這個名稱沿用原有相冊設定，但同時儲存論壇媒體。
3. 已有資料庫：在 Cloudflare D1 Studio 的 Query 頁面依序執行尚未套用的 `migrations/0004_admin.sql`、`migrations/0005_supporters.sql`、`migrations/0006_site_copy.sql`、`migrations/0007_site_sections.sql`、`migrations/0008_community_reactions.sql`、`migrations/0009_featured_and_flags.sql`、`migrations/0010_news.sql`、`migrations/0011_forum_gallery.sql`、`migrations/0012_resident.sql`、`migrations/0014_store.sql`、`migrations/0015_minecraft_id.sql`、`migrations/0016_bridge.sql`。`0004` 會隱藏八篇舊的示範討論文，保留玩家貼文，並建立 `site_members`；`0009` 建立首頁精選牆 `featured_photos` 與功能開關 `site_features`，不動舊資料；`0010` 只替 `news_items` 增加欄位，每個資料庫執行一次。新資料庫依序執行 `0001_community.sql`、`0002_content.sql`、`0004_admin.sql` 至 `0010_news.sql`。舊的討論種子檔已移除。
4. 在 Pages 設定中提供 `DISCORD_CLIENT_ID`、`DISCORD_CLIENT_SECRET`、`DISCORD_REDIRECT_URI`、`SESSION_SECRET`，並於 Discord Developer Portal 登記回呼網址。
5. 重新部署 Pages。先開啟 `/api/community/posts?kind=forum`，確認回傳 `configured: true`；再以 Discord 登入測試投稿，管理員到 `/admin` 審核。

玩家新貼文進入 `pending`，只有管理員核准後才會公開。兩位首批管理員的 Discord ID 已加入伺服器端白名單；日後可用 Pages 環境變數 `OFFICIAL_DISCORD_IDS`（多個 ID 以逗號分隔）增加管理員。官方貼文在 `/admin` 發布，顯示在「閒聊交流」並標示為官方，直接公開。請將管理頁視為私人後台，勿分享成員資料截圖。

## 資料契約

### Wiki 與規則段落管理

在既有 D1 遷移之後執行 `migrations/0007_site_sections.sql`。此遷移只新增 `site_copy_sections`，不更動舊欄位或內容。管理員可在 `/admin` 新增、編輯、排序及軟刪除 Wiki／規則段落。公開頁面讀取 `GET /api/site-sections?page=wiki|rules`；寫入使用 `POST /api/admin/site-sections`，每次都在伺服器驗證官方 Discord 身分及同源請求。新段落儲存後，已開啟的公開頁面會在重新取得焦點時更新。

### 首頁精選牆與功能開關

在 `0008` 之後執行 `migrations/0009_featured_and_flags.sql`。管理員在 `/admin` 的「首頁精選牆」從已公開的相冊貼文挑照片（`POST /api/admin/featured`，動作 `add`／`remove`／`move`／`label`），首頁經 `GET /api/featured` 讀取；來源貼文被退回或刪除時，照片自動從牆上消失。「功能開關」（`POST /api/admin/features`）可暫停論壇、相冊、Wiki、月映茶行與首頁精選牆：公開頁面經 `GET /api/site-features` 顯示暫停說明，同時 `POST /api/community/posts` 與留言 API 會在伺服器端拒絕一般玩家寫入（官方帳號不受限）。未執行 `0009` 時一切視為開放，網站照常運作。

#### 玩家照片上傳的完整接線清單

照片上傳走「玩家在相冊發文 → 管理員審核 → 管理員挑進精選牆」。要讓這條路通，Cloudflare 上需要一次性完成：

1. **D1**：Workers & Pages → D1 → 建立（或沿用）`teacafe-db`，在 Pages 專案 Settings → Bindings 加入 D1 綁定，變數名稱必須是 `DB`；依上方清單執行 migrations。
2. **R2**：R2 → 建立 bucket（例如 `teacafe-gallery`），在 Pages Bindings 加入 R2 綁定，變數名稱必須是 `GALLERY_MEDIA`。bucket 不需開公開存取，媒體一律經 `/api/community/media/:id` 供應。
3. **Discord OAuth 與 Session**：環境變數 `DISCORD_CLIENT_ID`、`DISCORD_CLIENT_SECRET`、`DISCORD_REDIRECT_URI`（`https://teacafe.xyz/api/auth/callback`）、`SESSION_SECRET`（長隨機字串）。
4. **Turnstile**（建議）：`TURNSTILE_SITE_KEY`、`TURNSTILE_SECRET_KEY`，擋機器人投稿。
5. 重新部署後驗收：`/api/community/posts?kind=gallery` 回 `configured: true`；登入後在相冊發文附圖；`/admin` 待審清單出現並可核准；核准後到「首頁精選牆」加入照片；首頁重新整理出現「精選時刻」。

### 論壇與相冊（0011）

在 `0010` 之後執行 `migrations/0011_forum_gallery.sql`。它新增退回原因、縮圖與尺寸、加入時間欄位和 `community_reports`，並重建 `site_features` 以拿掉名稱限制，原有開關會照抄過去。執行前論壇與相冊會顯示「這裡還沒有開放」。

- 單篇網址是 `/forum/<id>` 與 `/gallery/<id>`；舊的 `?post=<id>` 會轉到新網址。
- 論壇分類：`general`、`help`、`guide`、`trade`、`suggestions`。舊分類不改資料，讀取時對應：`official`→`general`，`professions`／`homes`／`pets`／`pass`→`guide`，`economy`→`trade`。
- 相冊排序：`GET /api/community/posts?kind=gallery&sort=hot|monthly`，不帶 `sort` 是最新。
- 投稿時瀏覽器另傳 `thumb-N`、`width-N`、`height-N`（N 是第幾個 `media`）；沒有縮圖就用原檔。
- `DISCORD_GUILD_ID`：設定後，只有伺服器成員能發文、留言、按讚和檢舉，登入會多要求 `guilds.members.read`；沒設定時登入即可。設定後，已登入的人要重新登入一次。
- 留言限制：每 30 秒一則、每小時 20 則、不可重複、最多一個連結；前三天不可放連結。
- 三位滿三天的成員檢舉同一篇，貼文先隱藏，到 `/admin` 的「檢舉」決定。

### 居民中心（0012）

在 `0011` 之後執行 `migrations/0012_resident.sql`，它只新增 `notifications`。執行前其他功能照常，通知頁顯示「這裡還沒有開放」。

- 頁面都是 `resident.html`，網址 `/resident/<項目>` 由 `resident.js` 讀取。加一個新項目：在 `resident.js` 的 `PAGES` 加一行和一個填內容的函式，再到 `app.js` 的 `SITE_NAV` 加連結。
- 共用的畫面元件（按鈕、對話框、日期、縮圖）在 `ui.js`，論壇、相冊、居民中心一起用。
- 要通知玩家時呼叫 `functions/_lib/notify.js` 的 `notify()`。同一頁同一類的未讀通知會合併計數；存不進去時只記錄錯誤，不影響原本的動作。新的 `type` 要在 `resident.js` 的 `SAY` 加一句話。
- 通知保留 90 天，在新增通知和打開清單時清除。天數改變時要同時改 `/legal`。
- 被檢舉而暫時隱藏的貼文，作者看到的是「待審核」，不能自己重送；自己的貼文任何狀態都能刪除，圖片一併從 R2 刪掉。

### 客服中心（0013）

在 `0012` 之後執行 `migrations/0013_tickets.sql`，它只新增 `tickets`、`ticket_messages`、`ticket_files`。執行前其他功能照常，客服頁顯示「這裡還沒有開放」。

- 預設關閉，到 `/admin` 的「功能開關」打開「客服中心」。關閉時玩家看得到自己的舊客服單，但不能開單或回覆；官方帳號不受限，可以先測試。打開後居民中心的選單才出現這一項；導覽列的連結一直都在。
- 玩家在 `/resident/support`，管理員在 `/admin` 的「客服單」。每人同時只能有一張未結案，由 `idx_tickets_open` 保證。只有管理員能結案和重開（在後台回覆已結案的客服單就是重開）；玩家回覆已結案的客服單會得到 `ticket_closed`，要另開新單。
- 沒有排程：打開清單、客服單或送出訊息時，`tidyTickets()` 會把管理員回覆後 7 天沒回應的結案，並刪除結案滿 30 天的附件（R2 的 `tickets/`）。天數改變時要同時改 `/legal`。
- 每則最多 9 張圖片或 1 支影片，合計 20 MiB；每小時 20 則、每天開 5 張。加入未滿 3 天的人最多先發 3 則，管理員在客服單按「同意繼續發言」後解除。
- 加密變數 `DISCORD_SUPPORT_WEBHOOK`（選填）：有新單時通知管理員頻道，只有編號、分類和後台連結。沒設定或傳送失敗都不影響開單。

### 季卡、贊助與訂單（0014）

執行 `migrations/0014_store.sql`，它只新增 `orders` 和 `order_events`。執行前 `/plans` 照常顯示，訂單頁顯示「這裡還沒有開放」。

- 現在是雛形，沒有接金流。`POST /api/resident/orders` 只接受官方帳號，而且只會產生 `is_test=1` 的測試訂單：不收款、不發放、玩家的訂單頁看不到。官方在 `/plans` 按「測試結帳」建立，在 `/admin` 的「訂單」取消。
- 季卡價格、條款版本和贊助金額上限在 `functions/_lib/orders.js`，由伺服器決定，不採用瀏覽器送來的季卡金額。
- 超商付款每筆加收 `STORE_FEE`（20 元），由伺服器加上。`orders.amount` 是含手續費的總額，後台和訂單頁會標出其中的手續費。
- 玩家名稱由買的人在結帳時輸入，和帳號綁定無關，只檢查格式，不檢查玩家是否存在。
- 每人每季只能有一筆有效的季卡訂單，由 `idx_orders_season` 限制；測試和正式分開計算。
- 超商付款的 `pay_code` 和 `pay_deadline` 已預留；過期的訂單在下次讀取或新增訂單時變成已取消。
- `order_events` 記下每次狀態變化。改 `orders.status` 時要在同一個 `batch` 新增一筆。

開放購買前要做的事：選定金流商並驗證它的伺服器通知（只有這個通知能把訂單改成已付款）；插件依玩家名稱發放（0015）；付款前確認玩家存在，並決定不同 Discord 帳號能不能替同一位玩家買同一季的季卡；在 `orders` 加一欄存手續費，之後調整費率才不會影響舊訂單的顯示；把插件的季卡獎勵顯示在 `/plans`；確定贊助金額範圍；在 `/legal` 補支持方案條款、未成年購買和金流商，並更新 `TERMS_VERSION`；改寫規則第 6 條與服務條款第 4 條的「現實金錢交易」，說明是指玩家之間的交易。

### Minecraft ID（0015）

在 `0014` 之後執行 `migrations/0015_minecraft_id.sql`，它只新增 `player_claims`。執行前其他功能照常，個人資料不顯示 Minecraft ID。

- 玩家在 `/resident/profile` 自己填 Java 版玩家名稱，網站只檢查格式，頁面標示「未驗證」。不同人可以填同一個名稱，避免有人先佔走別人的 ID。
- `player_claims` 不能拿來發放獎勵或判斷身分。驗證過的綁定只放 `player_links`，之後由橋接插件寫入；`player_links` 有資料時，頁面改顯示它，也不能再自己填。

### 遊戲資訊與伺服器插件（0016）

執行 `migrations/0016_bridge.sql`，它只新增 `player_stats` 和 `bridge_requests`。插件第一次同步成功之前，`/resident/game` 顯示「這裡還沒有開放」，選單也沒有這一項。還沒做的部分和要向插件確認的事在 `docs/bridge-plan.md`。

插件主動連到 `POST /api/bridge/sync`，建議每 30 秒一次，沒有變化也送空的 `players`，「最後同步」才會更新。完整範例是 `tools/fake-bridge.mjs`，它只准連本機。

- 加密變數 `BRIDGE_SECRET`：用長隨機字串，Cloudflare 和插件設定檔填同一個。沒設定時一律回 503。
- 標頭 `X-Bridge-Time` 是 Unix 秒數，`X-Bridge-Signature` 是對「秒數 + 句點 + 請求內容」做 HMAC-SHA256 的 64 個小寫十六進位字元。時間差超過 5 分鐘或重複的請求都拒絕；回 503 時可以原封不動重送。
- 內容是 `{"players":[{"uuid","beans","playtime_minutes","pass":{"season","level","xp","xp_needed"}}]}`，一次最多 200 人、256 KB。`xp` 是本級已有的經驗，`xp_needed` 是升級所需，滿級填 0。不知道的數字整個不送；每次送出會取代該玩家之前的全部數字。任何一筆格式不對，整個請求都不存，回 400 和第幾筆。
- 只保存 `player_links` 裡已驗證帳號的玩家。

### 發文驗證、留言刪除與表情回應

在 `0007` 之後執行 `migrations/0008_community_reactions.sql`。這只新增 `community_reactions`，不更動舊貼文或留言。作者或官方管理員可刪除留言；表情回應每位登入者對每篇貼文、每種表情各可切換一次。

發文前的人類驗證使用 Cloudflare Turnstile。到 Cloudflare Dashboard 建立 Turnstile widget，把 `teacafe.xyz` 與 `teacafe-website.pages.dev` 加入允許網域；在 Pages 的正式與預覽環境分別設定公開文字變數 `TURNSTILE_SITE_KEY` 和加密變數 `TURNSTILE_SECRET_KEY`，再重新部署。兩者都設定後，發文表單才顯示驗證，`POST /api/community/posts` 也會向 Cloudflare Siteverify 驗證一次性 token。未設定時舊發文流程照常運作，不能視為已啟用人類驗證。這裡採用 Cloudflare 的實際人類驗證，而不是只有六個輸入格、可被自動填入的展示型驗證碼。

| 資料 | API | D1 表／來源 | 用途 |
| --- | --- | --- | --- |
| 伺服器線上狀態、玩家數、版本 | `GET /api/server/status` | 外部狀態服務，短暫快取 | 首頁即時資訊 |
| Discord 身分 | `GET /api/auth/me` 與 OAuth 路由 | HMAC 簽章 cookie | 發文、留言、按讚 |
| 網站成員 | `GET /api/admin/members`、`GET /api/admin/posts` | `site_members`、`player_links`、`community_posts` | 管理員查看 Discord 身分、登入時間、Minecraft 名稱與文章 |
| 相冊／論壇貼文 | `GET/POST /api/community/posts` | `community_posts`、`community_media` | `kind=gallery` 或 `kind=forum`；每頁 20 篇，`next_cursor` 分頁；`id` 取單篇已公開貼文（分享連結用） |
| 審核 | `GET/POST /api/community/moderation` | `community_posts.status` | 管理員查看待審投稿、核准或退回；退回必須帶 `reason`（200 字內） |
| 檢舉 | `GET/POST /api/community/reports` | `community_reports` | 登入者送 `{postId, reason}`，每人每篇一次、每天最多 10 次；管理員 `GET` 清單，用 `{postId, decision: restore\|hide, reason}` 結案 |
| 媒體 | `GET /api/community/media/:id` | D1 索引、R2 物件 | 圖片、影片串流與 Range 請求；`?thumb=1` 取 960px 縮圖或影片封面 |
| 留言 | `GET/POST/DELETE /api/community/comments` | `community_comments` | 每篇貼文留言；刪除限作者與官方 |
| 個人資料 | `GET/POST /api/resident/profile` | `site_members`、`player_links`、`player_claims` | 只回傳本人的資料；沒有的欄位是 null。`POST {minecraft_name}` 存自己填的 Minecraft ID，空字串是移除 |
| 我的內容 | `GET/POST/DELETE /api/resident/posts` | `community_posts`、`community_media` | `status=pending\|published\|rejected` 篩選；`POST {id, title, body}` 重送已退回的貼文；`DELETE {id}` 刪除自己的貼文 |
| 通知 | `GET/POST /api/resident/notifications` | `notifications` | `POST {id}` 或 `{all: true}` 標成已讀；未讀數由 `/api/auth/me` 的 `unread` 回傳 |
| 客服單（玩家） | `GET/POST /api/resident/support` | `tickets`、`ticket_messages` | 只有本人的客服單；`id` 取單張和訊息；`POST` 用表單：`category, title, body, media` 開單，`ticket, body, media` 回覆未結案的客服單 |
| 客服附件 | `GET /api/resident/support/:file` | `ticket_files`、R2 `tickets/` | 限本人和官方帳號，不快取 |
| 客服單（後台） | `GET/POST /api/admin/tickets` | 同上 | 限官方帳號；`status` 篩選，`POST` 另有 `ticket, approve` |
| 季卡與贊助 | `GET /api/plans` | `pass_seasons` | 公開；回傳價格和進行中的季節，官方帳號另有 `tester`；含超商手續費 |
| 訂單 | `GET/POST /api/resident/orders`、`GET/POST /api/admin/orders` | `orders`、`order_events` | 玩家只看得到自己的正式訂單；`POST` 目前限官方建立測試訂單；後台 `POST {id}` 取消測試訂單 |
| 遊戲資訊 | `GET /api/resident/game` | `player_stats`、`player_links` | 只回傳本人的資料；插件還沒連接時 `configured: false` |
| 伺服器插件 | `POST /api/bridge/sync` | `player_stats`、`bridge_requests` | 以 `BRIDGE_SECRET` 簽章驗證，不需要登入 |
| 讚 | `POST /api/community/likes` | `community_likes` | 使用者每篇最多一個讚 |
| 表情 | `GET/POST /api/community/reactions` | `community_reactions` | 每篇貼文的表情計數與本人反應 |
| 分享 | `POST /api/community/shares` | `community_shares` | 記錄成功分享或複製連結 |
| 公告 | `GET /api/news`、`GET /api/news?id=` | `news_items`（`0010_news.sql`） | 六種分類；每頁 10 則，`next_cursor` 分頁，`category` 篩選；`id` 取單篇與前後則；`/news/<id>` 是單篇頁；發布時間設在未來就是排程；後台勾「同步到 Discord」會用加密變數 `DISCORD_NEWS_WEBHOOK` 推送標題、摘要和連結 |
| 公告圖片 | `POST /api/admin/news-media`、`GET /api/news/media/:name` | R2 `GALLERY_MEDIA` 的 `news/` | 限官方帳號上傳，每張 5 MiB 內；內文以單獨一行 `![說明](檔名)` 放圖 |
| Wiki 補充條目 | `GET /api/wiki/entries` | `wiki_entries` | Wiki 顯示已發布的補充條目 |
| 百科單一條目 | `GET /wiki/<id>` | 無，讀 `dist/wiki.html` | 同一份百科，換上該條目的標題與說明；`<id>` 是 `h2`、`h3` 的 id，新增條目要寫 id 並加進 `sitemap.xml` |
| 單篇公告、貼文、作品 | `GET /news/<id>`、`/forum/<id>`、`/gallery/<id>` | 無，讀 D1 的已公開內容 | 同一份列表頁，換上該篇的標題、開頭文字與第一張圖，給連結預覽和搜尋引擎用（`functions/_lib/head.js`）；找不到時回 404，資料庫連不上時照原樣送出 |
| 通行證摘要 | `GET /api/pass/summary` | `pass_seasons` | 顯示當季名稱、等級、經驗需求 |
| Minecraft 帳號關聯 | 尚無公開 API | `player_links` | 預留 Discord 與 Minecraft UUID 關聯；不能只憑網頁登入建立驗證關係 |
| 感謝支持名單 | `GET /api/supporters`、`GET/POST/DELETE /api/admin/supporters` | `supporters` | 官方手動新增已同意公開的支持者；網站只公開名稱、日期與備註 |
| 月映茶行行情 | `GET /api/market` | `stock.teacafe.xyz/api/market` | 官網同網域代理即時唯讀行情 |

貼文 `POST` 使用 `multipart/form-data`：`kind`、`category`、`title`、`body` 與重複的 `media` 欄位。媒體類型限 JPG、PNG、WebP、GIF、MP4、WebM；**每篇最多 30 個檔案、合計最多 20 MiB**，前後端均驗證。相冊至少需一個媒體檔。由於 Pages Function 會解析 multipart，請勿將上限調高到接近 Worker 的記憶體上限；較大影片應改用 R2 直傳流程。

論壇與相冊的 `GET /api/community/posts` 支援 `q` 搜尋標題／內文，以及包含時間和貼文 ID 的 `cursor` 分頁。分享連結不需要登入；寫入分享計數需要 Discord 登入，同一使用者對同一貼文每 24 小時最多記錄一次。

管理員可在 `/admin` 編輯公告、Wiki 補充條目與通行證季節。`GET/POST /api/admin/content` 僅接受官方 Discord 身分，POST 需同源請求；草稿不會出現在公開 API。Minecraft 狀態預設查詢 `teacafe.xyz`，需要改址時可設定 Pages 環境變數 `MINECRAFT_SERVER_ADDRESS`。

論壇與相冊不再顯示示範貼文。新投稿待審期間，只有投稿者與管理員能讀取其媒體；公開 Feed、按讚、留言與分享只針對已核准貼文。`site_members` 從這次部署後的 Discord 登入開始記錄；舊貼文作者可由遷移補入，但更早只瀏覽網站、沒有發文的訪客無法回溯。舊版 `gallery_posts`／`gallery_comments` 若已有正式資料，須另行做資料遷移後再切換新 API。

## Discord 回呼與自訂網域

Discord Developer Portal 中的 Redirect URI 與 Pages 正式環境變數 `DISCORD_REDIRECT_URI` 必須逐字相同，建議都設為 `https://teacafe.xyz/api/auth/callback`。`teacafe-website.pages.dev` 登入時會先切至正式網域，再產生 state cookie。取消授權會回原頁顯示提示；state 過期或交換失敗也會回原頁，且不建立登入 session。

若自訂網域出現 502，但 `pages.dev` 正常，請在 Cloudflare 的 Pages 專案確認 `teacafe.xyz` 已列在 Custom domains；檢查 DNS、Redirect Rules、Page Rules、Worker Routes，尤其不要用其他 origin 覆蓋 `/api/auth/callback`。Pages 的 D1/R2 綁定與 Discord secrets 應同時設定在 Production 環境，改完後重新部署。Chrome 若顯示「危險網站」，先在 Google Search Console 的 Security issues／Safe Browsing Site Status 查原因並修復，切勿要求玩家略過警告；這與 OAuth state 錯誤是兩件事。

## 公開內容與安全

上傳的伺服器封存檔只作 Wiki 依據，不會放入網站或 Git 儲存庫。該封存檔包含日誌、使用者資料、資料庫及可能的連線資訊。`wiki_entries` 與 `news_items` 只應放可公開文字；API 僅傳回 `status='published'`。玩家提供的文字以純文字節點呈現，避免 HTML 注入；媒體拒絕 SVG、HTML 等格式。上線前應將 Discord、R2、D1 綁定及正式網域分別在正式與預覽環境核對。
