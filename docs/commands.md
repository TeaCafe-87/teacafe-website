# 指令指南 `/wiki/commands`

頁面 `dist/wiki/commands.html`，資料 `dist/data/commands.json`。改資料後，把 `commands.js` 和 `commands.html` 裡的 `commands.json?v=` 加一號。

- `categories`：`id`、`name`，依顯示順序排列。沒有指令的分類不會顯示。
- `commands`：
  - 必填：`id`（網址錨點，公開後不要改）、`command`、`category`、`summary`（用途）。
  - 選填：`who`（誰可以用）、`args`、`examples`、`cost`、`cooldown`、`aliases`、`shortcut`、`note`、`keywords`（只用於搜尋）、`wiki`（`title`、`href`）。`args`、`examples`、`aliases` 可以是文字或文字陣列。
  - 沒有依據的欄位不要填，頁面不會顯示它。
- 檔案是公開的，不要放管理員專用的指令。

目前 11 條指令都出自百科全書 `dist/wiki.html` 的內文。
