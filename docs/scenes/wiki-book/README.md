# 百科全書：翻書開場與閱讀頁

相關檔案：`dist/wiki.html`、`dist/assets/js/wiki-opening.js`（開場）、`dist/assets/js/wiki-reader.js`（目錄、搜尋、網址）、`dist/assets/css/wiki-reader.css`、`dist/assets/scenes/wiki-book/`（素材）、`tools/wiki-book/build.py`（產生素材）、`tests/wiki-reader.mjs`。

## 流程

1. 桌上放著一本闔上的書。第一次捲動、點擊、方向鍵，或三秒沒有動作就開始。
2. 書打開，先翻一頁，再加速連翻，停在書的中間（`flip.mp4`）。
3. 影片在 5.8 秒接到放大：畫面和真正的閱讀頁跟著同一組四個角移動，從書頁的位置放大到整個視窗，文字在途中浮現。
4. 放大結束後就是一般的 HTML 頁面。左頁是目錄，右頁是內文；900px 以下，或字級 150% 以上而畫面不夠寬時，改成單頁。

直接看內容的情況：按「略過動畫」、播放中再點一下、網址帶 `#條目`、減少動態效果、省流量模式、影片 2.5 秒沒有進展或播不出來。沒有 JavaScript 時開場保持隱藏。

黑夜版沿用同一支影片，疊上燈光色調；放大時書頁由燈光下的紙色轉為全站的夜色。

## 閱讀頁

- 內文只有一份，寫在 `wiki.html`。`h2[id]` 是一章，後面的 `h3` 是條目；新增章節時同時在 `.wiki-toc` 加一行。
- 一次顯示一章。`#章`、`#條目`、`#search` 都是可以分享的網址，上一頁／下一頁會回到原本的捲動位置。
- 搜尋即時讀取頁面，因此包含管理後台改過的文字、自訂段落與 `/api/wiki/entries` 的補充條目。快捷鍵：`/`、Ctrl／⌘ K。
- 條目圖片：在條目內放 `<figure class="wiki-figure"><img src alt width height><figcaption>…</figcaption></figure>`，多張放進 `<div class="wiki-gallery">`。會延遲載入、點擊放大（`data-full` 可指定大圖），載入失敗時顯示 alt 文字。

## 重新產生素材

```
python3 tools/wiki-book/build.py <第二版素材資料夾>
```

來源是使用者定案的 `wiki-backgrounds-v2.zip`（1920×1080 翻書影片與首尾圖），不放進 Git。程式會補上約 50 格，把停下時彎曲的書頁攤平，再輸出 `closed.webp`、`flip.mp4`、`paper.webp`。更換構圖時，要同步修改 `wiki-opening.js` 開頭的四角座標（`BOOK`、`RIGHT`、`LABEL`）。
