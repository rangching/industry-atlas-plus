# food-beverage 查證紀錄（查閱日 2026-12-27）

## 查了什麼

- `layers.json`、`learn.json`、`pack.json` 引用的來源網址全部抓取並逐條比對。
- D(T)、對數減菌、殘菌數、F0、三題預測題、保溫管長度與生活換算重新計算。
- 10 題測驗的答案逐題檢查。
- 台股 42 家的代號、市場、簡稱對 `research/tw_listed.json`，全部相符；公司清單和其他館沒有重複。
- 零件說明對照 `BATCH-7.md` 的「主機設計」與 3D 程式。

## 改了什麼

以下修改寫在合併後的 `src/data/pavilions/food-beverage.json` 與 `src/data/learn/food-beverage.json`。`layers.json`、`learn.json`、`pack.json` 保留研究原稿，重新合併時要重套。`companies.json` 查無需要修改處。

### 來源

| 來源 | 原因 | 改用 |
|---|---|---|
| a14 臺鹽首頁 | 只有關鍵字中繼資料，佐證不足 | 官網「事業版圖」頁 |
| a25 Kikkoman 首頁 | 頁面沒有「釀造」的內容 | 官網 Soy Sauce Business 頁 |
| a28 科技新報轉載 | 標題帶投資語氣，非一手資料 | 聯華食品「旗下品牌」頁，另加 a74「鮮食事業部」頁 |
| a75（新增） | 佐證美廉社分割 | 三商家購的債權人公告 |

### 公司 role

- 臺鹽：改為食鹽、鹽品與包裝飲用水。
- 味王：現行販售品項沒有味精，改為醬油、王子麵、調理包與調味料。
- 聯華食：刪「代工」字樣，改為供應超商鮮食。
- 宏亞、統一：修英文；統一刪去 well-known。
- 三商家購：加註通路已決議分割予子公司。

### 零件與導覽

- 加熱爐：原寫燈管在兩側，模型是一側燈管，改為不指定方位。
- 吹瓶模：補「實機吹脹時模具合著」；生活換算改為最高速時約 1.4 秒。
- 過氧化氫殺菌站：刪程式用語「相位」；AseptBloc 原寫「只用一種殺菌劑」超出來源（該句指吹瓶模組的元件），已改寫；「兩滴」改為「不到兩滴」。
- 熱交換器（含入門說明）：模型有蒸氣入口，傳熱介質改為「蒸氣或熱水」。
- 導覽第 3 站：改清楚「下一座沖洗輪沖掉藥劑」。
- 零件的產業層與段落：熱交換器、保溫管、殺菌區改到 `process-equipment`；旋蓋改到 `machinery`（`blow-fill`、`bottle-cap`）；原料倉改到 `agri-oil`（`farm-tea`、`sweetener-additive`）；貼標裝箱改為 `label`、`contract-filling`；吹瓶區加 `blow-fill`。

### 合併

- `learn.json` 的 `lab` 欄位不在 SPEC 格式內，合併時不帶入。

## 刪了什麼

沒有刪掉任何公司或整筆說法；刪掉的只有上面列出的詞句。

## 仍存疑

- 以下網址用 curl 回 403 或連不上，改用 WebFetch 確認內容：Tetra Pak（a47、a56、b4）、旭源（a49）、聯華食品（a28、a74）。`check:links` 可能列為待人工確認。
- Tate & Lyle：Ingredion 的現金收購案已於 2026-07-28 經股東通過，預計 2027 年下半年完成；目前仍掛牌，之後要更新。
- 三商家購：分割基準日暫定 2027-01-01，公司擬更名為眾聯投資控股（代號不變）。官方清單更新後要改簡稱與 role。
- 宏全的無菌產線數官網前後不一，資料中不寫線數。
- 產能、熱回收率、藥劑殘留、連續生產時間等是廠商公布值，未經第三方驗證。
- Sidel 總部所在國（FR）只以搜尋摘要確認。

## 待他人處理

- `predict[].seen` 空白（由 `scripts/predict.mjs` 寫入）。
- 缺靜態圖 `public/figures/food-beverage-{machine,campus}.webp` 與 `figures.json` 紀錄。
- `Lab.tsx` 滑桿英文 `Sterilising temperature` 是英式拼法，應改 `Sterilizing`。
- `thermal.ts` 的風味受熱指標（z＝33 °C，來源 b5）沒有接到實驗讀數；術語表與討論題仍有提到。
