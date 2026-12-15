# 楓星故事書小幫手

網址：https://bobos-storybook.github.io/

- 全部在瀏覽器裡跑，免費、不用 API。用「字的兩字組 + 拼音兩字組」模糊搜尋，所以打同音錯字（阿修雷 → 阿修蕾）也找得到。
- `data/sources.json`：要搜尋的 Google Doc 清單（文件要設成「知道連結的任何人都能檢視」）。
- `data/guide.json`：GitHub Actions 每 6 小時自動從 Google Doc 匯出文字產生，不用手改。想馬上更新：到 Actions →「更新故事書攻略資料」→ Run workflow。
- `data/faq.json`：手寫的常見問題，攻略裡只有圖片、搜不到的內容可以寫在這裡。
- `tools/test.cjs`：錯字搜尋測試，`node tools/test.cjs`。
- 網址加 `?q=問題` 可以直接帶問題，例如 `?q=阿修蕾在哪`，方便貼到群組。
- `vendor/pinyin-pro.js`：拼音函式庫 pinyin-pro（MIT 授權）。
- 自動同步：在有編輯權的 Google 帳號部署 `tools/apps-script.gs`（網頁應用程式），把網址存成 GitHub Actions Secret `BOBOS_APPS_SCRIPT_URL`（不要寫進檔案，repo 是公開的），Actions 每 30 分鐘透過它抓所有分頁。
- 圖片文字：`.github/workflows/ocr.yml` 每 3 小時用免費的 RapidOCR 辨識新圖片（同一張圖只辨識一次，用內容雜湊對應），結果在 `data/ocr.json`、`data/images.json`、`img/ocr/`，不會動到 Google Doc。
- `data/anchors.json`：每一行在 Google Doc 哪個分頁，讓答案能直接連到「該任務」的分頁。由 `tools/anchors.mjs` 從 Docs API 的 JSON 產生；攻略新增分頁後要重跑（沒對到的會連到文件開頭）。
- 到訪統計：用免費的 [GoatCounter](https://www.goatcounter.com)（站台代碼 `yenchic`），總數在 `/count/`（沒有連結、不會被搜尋引擎收錄），詳細資料在 GoatCounter 後台。
