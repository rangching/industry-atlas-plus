# 產業解剖館 Plus Industry Atlas Plus

拆開機器看懂產業鏈：可以旋轉、拆解、走進去的 3D 產業館，每家公司的定位都附來源。
線上版：https://rangching.github.io/industry-atlas-plus/

本站是[產業解剖館](https://github.com/rangching/industry-atlas)的擴充版：原本十館，加上製作中的石化塑膠、鋼鐵、耐震建築、食品飲料與電動車。

## 給一般讀者和老師

- **入門／進階**：零件說明預設是白話加生活比喻，切到「進階」看完整說明、數據與來源。
- **名詞就地解釋**：有虛底線的詞點一下就有解釋。
- **先猜再驗證**：每館實驗先選答案，再由頁面調參數、比較前後讀數。
- **錯題回到零件**：測驗答完列出錯題對應的 3D 零件，可只練錯題。四個學習步驟的進度只存在瀏覽器。
- **跨館學習路徑**：「怎麼學」頁有 4 條路徑，每條 8 站，從一個生活問題走過兩三個產業館。
- **學習單與教案**：`/worksheet/<館>/` 可列印（A4 兩頁），`?for=teacher` 是 45 分鐘教案與解答。
- 分享連結可指定語言與檢視：`?lang=en`、`?view=lab`、`?view=campus`。

個人製作的教育網站，與文中公司無關。3D 模型為概念示意，非原廠圖。內容不是投資建議。內容以 AI 協助整理並附來源。

## 開發

```bash
npm install
npm run dev          # http://localhost:5274/industry-atlas-plus/
npm test             # 行情解析、實驗公式
npm run check:data   # 資料結構、斷鏈、台股代號、教學包、學習路徑；加 -- --links 檢查來源網址（可再加 --part=1/3 分批）
npm run build && npx vite preview
npm run check:site   # 版面、互動、教育功能、英文介面、FPS（需先開 preview；可加館名只跑幾館）
node scripts/predict.mjs <館>   # 逐題執行「先猜再驗證」
node scripts/figures.mjs <館>   # 改了 3D 或鏡位後重拍靜態圖（學習單與無 3D 裝置使用）
npm run quotes       # 更新台股收盤
```

## 新增一館

1. 依 `research/SPEC.md` 寫 `src/data/pavilions/<slug>.json` 與 `research/<slug>/companies.json`。
2. 用 `src/three/kit` 的零件寫 `src/three/pavilions/<slug>/Machine.tsx`、`Campus.tsx`、`Lab.tsx`；`<Part id>` 必須等於資料檔 `parts[].id`。
3. 在 `src/three/pavilions/registry.ts` 與 `src/data/pavilions/registry.ts` 登錄，`ready` 改成 `true`。
4. 依 `research/LEARN.md` 寫教學包 `src/data/learn/<slug>.json`，並在 `src/data/pavilions/registry.ts` 填 `ask` 與 `learn`。
5. `node scripts/build_index.mjs && npm run check:data`，建置後跑 `node scripts/figures.mjs <slug>` 拍靜態圖。

## 資料來源

- 行情：臺灣證券交易所 OpenAPI、證券櫃檯買賣中心 OpenAPI，由 GitHub Actions 每個交易日更新。
- 縣市界：內政部國土測繪中心，經 `taiwan-atlas`（MIT）。
- 產業與公司定位：各館「來源」段落逐條列出。

## 授權標示

`src/three/kit/studio.ts` 與 `solid.tsx` 的攝影棚環境光、加工紋理、剖面著色器與旋轉體作法，改寫自 machine skill 的 lab-kit（MIT License，Copyright (c) 2026 Air Supply Technologies Inc.）。完整條款見 `LICENSES/machine-lab-kit.txt`。
