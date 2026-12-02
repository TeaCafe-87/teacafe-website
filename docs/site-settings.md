# 網站設定（全站共用）

所有頁面都在 `<body>` 最上方先載入 `dist/assets/js/site-settings.js`（在 `intro-gate.js` 之前），之後的程式只透過 `window.TeaSettings` 讀寫設定，不直接碰 `localStorage`。

| 名稱 | localStorage 鍵 | 值 |
| --- | --- | --- |
| `theme` | `teacafe-theme` | `auto`／`day`／`night` |
| `musicOn` | `teacafe-music-on` | `true`／`false` |
| `musicVol` | `teacafe-music-vol` | `0`–`100` |
| `textSize` | `teacafe-text-size` | `normal`／`125`／`150`／`200` |
| `fontStyle` | `teacafe-font-style` | `normal`／`pixel` |
| `intro` | `teacafe-intro-enabled` | `true`／`false` |

- `TeaSettings.get(name)`、`set(name, value)`：`set` 會發出 `teacafe-settings`（`detail: {name, value}`），`theme` 另發 `teacafe-theme`。
- `TeaSettings.night()`：日夜的唯一規則（設定，`auto` 時台灣時間 18:00–06:00）。首頁影片、捲動場景、導覽列都用它。
- 新增設定：在 `site-settings.js` 的 `KEYS` 與 `functions/api/settings.js` 的 `SETTINGS` 各加一行。

## Cloudflare D1（預留）

- 資料表：`migrations/0010_user_settings.sql`（`user_settings`，一個 Discord 帳號一列，設定存 JSON）。
- API：`GET /api/settings`、`PUT /api/settings`（`functions/api/settings.js`），只收白名單內的鍵與值；未登入回 401，沒有綁 `DB` 或還沒跑 migration 回 503。
- 前端：登入後（`/api/auth/me` 為 authenticated）呼叫 `TeaSettings.sync()`：伺服器有資料就套用到這台瀏覽器，沒有就上傳這台的設定；之後每次修改 0.8 秒後回存。沒登入或資料庫還沒好時只用瀏覽器的副本，網站照常運作。
- 啟用：在 D1 執行 `0010_user_settings.sql` 即可，不用改程式。
