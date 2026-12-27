# 第 7 批建模共用需求（主控寫給兩位建模者）
先讀：`research/BATCH-7.md`（自己館的段落＋最後「實驗的鍵與讀數」「主機設計」）、`research/BATCH-2.md` 的「3D 驗收標準」、`src/three/kit/index.tsx`、`solid.tsx`、`materials.ts`、`src/three/pavilions/semiconductor/` 的 Machine、Campus、Lab、optics、optics.test（品質與寫法範本，全讀），以及一個園區範本 `src/three/pavilions/grid-power/Campus.tsx`（讀前半即可）。參考圖 `.shots/ref-semi.png`。

## 只能寫
自己館的 `src/three/pavilions/<slug>/`：`Machine.tsx`、`Campus.tsx`、`Lab.tsx`、`<公式>.ts`、`<公式>.test.ts`，需要時可拆檔。現有的是佔位檔，整檔覆蓋。其他檔案一律不改；kit 缺元件就在自己資料夾寫。不 commit、不下載、不用 Blender 或外部模型、不開 dev server。

## 看圖（派到遠端，約 12–20 秒一輪）
- `bash scripts/remote.sh near <輸出名> <欄數> .shots/<工作>.json`，圖回到 `.shots/<輸出名>.png`，用 Read 看（已是 960 px 以內）。它會先跑型別檢查與建置，所以程式要先能通過。一次送 4 格 2 欄，不同組可以同時送 2 件。
- 工作檔格式 `[{"path":"/industry/<slug>","js":"@零件id","theme":"dark","w":1400,"h":860,"wait":2500}]`。`js`：`"@零件id"` 點零件；園區 `document.querySelectorAll('.seg-ctl button')[1].click()`（wait 3500），實驗 `[2]`；園區零件先切園區，再 `setTimeout(()=>document.querySelector('.pin[data-k=…]').click(),2000)`。合上外殼、拆解的控制在 `.ctl` 內，先看 `src/features/PavilionPage.tsx`（range 要用原生 setter＋input 事件）。實驗加 `"full":true`。
- 輸出出現 console error 或「3D 未就緒」就是壞了。
- 要量每幀繪製數：在 js 內包住 WebGL2RenderingContext.prototype 的 draw 函式計數，再 console.error 印出。

## 必守
- 每個零件一個 `<Part id="…">`，`id` 是字面字串、代號照 BATCH-7，一個不多一個不少，且 Part 要寫在 `Machine.tsx`／`Campus.tsx` 本身（檢查腳本用正規式比對）。不可點的背景物件包 `<group raycast={() => null}>`。
- 風格：明亮博物館教具。白烤漆 `white`＋淺綠機械漆 `enamel`／`enamelDark`＋真實金屬；紅色 `cut` 只給切面。不可大片彩色。不留大片空白面：門縫、把手、散熱孔、銘牌、螺栓。
- 剖面：外殼用 `Cut` 包封閉實體（`Vessel`、`Turn`、`Box`、`Frame`），附件一起包進同一個 Cut，否則剖開後懸空。剖開是預設狀態；合上時要像一台完整機器。`Turn` 的 pts 是封閉輪廓點列。`Cut` 的 at 在本地座標、a 是被切掉那一側的方向、b 是第二方向（兩者都成立才切）、reach 是外殼在該方向的最大延伸。園區用 `Shell`。
- 大量重複物件用 `Many`、InstancedMesh 或合併幾何；全場景每幀繪製 < 700，FPS ≥ 50。陣列用 `useMemo` 或模組層常數。
- 主機零件有倒角、法蘭有 `Bolts`、接頭有螺帽、線纜用 `Pipe`，每根管線與電線兩端都要接到東西；不懸空、不穿插、不共面閃爍（錯開 ≥ .004）。
- 每個 Part 給 `explode`（拆解後彼此分開、不穿過別人）、`label`（預設鏡位下標號不重疊）、`view`、`dist`（點選後零件占畫面約 60%，看得出是什麼，不被別的零件擋住）。
- 動態用 `useFrame` 並尊重 `reduced`（讀即時值）。每幀不可新建物件。
- `SceneDef`：`pos`、`target`、`radius`、`ground`、`aspect`（預設鏡位剛好放得下的寬高比）。整台要在畫面內，不被左上按鈕與底部控制列蓋到。
- 銘牌用通用英文，不用任何商標與產品名。
- 實驗：公式放獨立檔（純函式、單位寫註解），測試用 BATCH-7 的手算值；`Lab.tsx` 用 `LabFrame`、`useLab`、`Slider`、`Choice`、`Readout`、`useNarrow`（390 px 用窄版 viewBox，字至少 10.5 px），鍵、預設值、讀數順序照 BATCH-7 的表；圖要隨參數真的改變；會洩漏預測題答案的讀數加 `after`、圖中會洩漏的部分加 `className="after"`；verdict 分 3 種以上情況且極端值也說對；不可出現 NaN／Infinity；文字全部 `t('中文','English')`，標題用問句，一般人看得懂。
- 程式風格沿用範本：緊湊、少註解、中文註解。

## 流程
主機最重要（占六成時間）→ 園區 → 實驗與測試。完成前必看並修正：預設剖開、合上、拆解、深色、390 px 寬、10 個主機零件近看、園區全景與 8 個零件、實驗。拿參考圖自問細緻度有沒有落差，有就繼續做。最後跑 `npx vitest run src/three/pavilions/<slug>` 與 `npx tsc --noEmit`。
回報 ≤ 20 行：狀態、檔案、最後看過的截圖檔名、模型和 BATCH-7「主機設計」不同的地方（文字要跟著改）、仍不滿意的地方。
