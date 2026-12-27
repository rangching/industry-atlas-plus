# 交接：產業解剖館 Plus（2026-12-27）

狀態：十五館全部上線。前十館（半導體、AI 伺服器、光通訊、重電電網、人形機器人、低軌衛星、無人機、量子計算、軍工國防、生技醫療）已完成一輪多視角審查、修正、複查與五項教育功能。紀錄：`research/REVIEW-1.md`。
線上：https://rangching.github.io/industry-atlas-plus/　repo：rangching/industry-atlas-plus（commit 用 noreply 信箱）

## 兩個網站的關係（使用者 2026-12-27 決定）
- **原網站**「產業解剖館」：`74.產業園區3D館`，repo `rangching/industry-atlas`，固定十館，不放第 6、7 批，也不連到本站。
- **本站**「產業解剖館 Plus」：`75.產業園區3D館Plus`，十館＋第 6、7 批五館。
- **十館內容與共用程式以原網站為準**：先改原網站，再到本資料夾 `git fetch upstream && git merge upstream/main`（`upstream` 就是原網站）。站名、網址、`atlas-plus` 儲存鍵與五館登錄若衝突，保留本站版本；合併後重跑 `build_index` 與全套檢查。
- 原網站「移除第 6、7 批」那個 commit 已用 `-s ours` 標記為合併過，不會把本站的五館刪掉。
- 第 6、7 批若修到共用程式的錯誤，獨立成小 commit，推上本站後再 `cherry-pick` 回原網站。只補錯誤修正，不帶新館內容。
- 兩站在同一個網域，瀏覽器紀錄用不同的鍵（`atlas`、`atlas-plus`），不可改成相同。

## 接下來
- 第 6 批（石化塑膠、鋼鐵、耐震建築）與第 7 批（食品飲料、電動車）五館都已上線；第 6 批三館還沒做多視角審查（前十館做過，見 `research/REVIEW-1.md`）。後續新館候選見 `research/NEXT-PAVILIONS.md`，完成清單 `research/NEW-PAVILION.md`。
- **還沒做的教育功能**（審查者提出、這輪未排入）：沿路徑的流程動畫、設計挑戰、故障情境、大事時間線、來源性質標籤、中英並列術語表。
- 會過期、要定期看的內容見下方「更新清單」。

## 第 6 批：石化塑膠、鋼鐵、耐震建築（2026-12-27）
- **石化塑膠**：已上線。62 家公司（台股 41）、18 個零件、96 個來源。射出機的時序全部在 `src/three/pavilions/petrochemical/cycle.ts`（關模、射出、冷卻、頂出），鎖模力與冷卻時間公式在 `molding.ts`，園區的樹脂與管線共用 `resin.tsx`、`flow.tsx`。會跟著零件變淡的材質要寫在 `<Part>` 裡面的元件（材質狀態來自 context），寫在外層不會變淡。
- 石化塑膠實驗的模穴壓力 35 MPa、頂出溫度 100 °C、熱擴散率 0.09 mm²/s、其他時間 6 秒是教學代表值。
- 要回頭更新（石化塑膠）：中石化己內醯胺停產狀態、GMS 集團（日精樹脂的新控股公司）、歐盟塑膠粒規章適用時程、台塑化與中油產能；其餘存疑見 `research/petrochemical/verify.md`。
- **鋼鐵**：已上線。62 家公司（台股 38）、18 個零件、88 個來源。一爐的時序與熔化畫面在 `src/three/pavilions/steel/melt.tsx`（電弧、火花、鋼液全是程式材質），用電公式在 `heat.ts`。爐體傾斜時，編號要跟著轉的零件列在 `Machine.tsx` 的 `TILTED`，新增掛在爐體上的零件要補進去。
- 鋼鐵實驗的電力排碳係數採 114 年度產業電力 0.466 kg CO₂e/kWh（2026-06-02 公告；公用售電業是 0.467），每年約年中更新，要同時改 `heat.ts` 的 `EF`、實驗說明與觀察重點。
- 要回頭更新（鋼鐵）：世界鋼鐵協會年度數字、BlueScope 收購進度、豐興官網（當天連不上，只有媒體來源）；歐盟 BREF 的操作數據多為 2004–2009 年。其餘存疑見 `research/steel/verify.md`。
- **耐震建築**：已上線。66 家公司（台股 33，剛好一半，刪任何一家台股就低於門檻）、18 個零件、106 個來源。搖晃由 `src/three/pavilions/quake-building/sim.ts` 的剪力屋架模型即時計算，地面固定 1.6 秒、3.5 公分，位移放大 10 倍顯示；隔震、阻尼、阻尼球三個開關在 `Hud.tsx`。主機拆成 `building`、`ground`、`samples`、`tmd` 四檔。
- 跨館路徑「一根鋼梁：從廢鋼堆到搖不倒的高樓」（`src/data/paths.json` 的 `scrap-to-tower`）串起鋼鐵與耐震建築，8 站。
- 首屏、場景內、實驗、導覽第一站、學習單都有「教學示意，不可作為設計或安全評估依據」，改版時要保留。
- 要回頭更新（耐震建築）：耐震設計規範（最近修正 2024-03-01）、挫屈束制斜撐技轉名單（2021 年，是否仍生產未確認）、振動台與預警數字；沒查到上市櫃的隔震墊或阻尼器製造商；`welllink.com.tw` 與 `nlma.gov.tw` 擋自動讀取，連結檢查可能誤報。其餘存疑見 `research/quake-building/verify.md`。
- 共用檔修正（要補回原網站時用 cherry-pick）：`5b4a2b8`「fix: 資料檢查可讀拆成多檔的主機，靜態圖不拍場景內的控制面板」，改 `scripts/check_data.mjs`、`scripts/figures.mjs`；原網站沒有拆檔的館，可不補。

## 第 7 批：食品飲料、電動車（2026-12-27）
- **食品飲料**：已上線。66 家公司（台股 42）、18 個零件、100 個來源。瓶子、星輪、充填轉盤、旋蓋頭全部由 `src/three/pavilions/food-beverage/line.ts` 的單一相位推導，改輪子位置或瓶位數只改該檔的 `SPEC`，測試會檢查外切、反向、不重疊與瓶子落在凹槽。
- 實驗第 5 個讀數「風味受的熱」用 C100（100 °C、z＝33 °C），來源是食品研究的一般品質指標，不是茶的實測。
- **電動車**：已上線。70 家公司（台股 49）、18 個零件、112 個來源。齒數、中心距、減速比與車速循環都在 `src/three/pavilions/electric-vehicle/geom.ts`，轉動件一律由車輪角推導。`bits.tsx` 的 `Fuse` 會把靜止網格按材質合併，新增會動的子樹要標 `userData.live`，否則會停住不動。
- 跨館學習路徑加了第 5 條「從變電所到車輪，再存回一點」（`grid-to-wheels`，重電電網 2 站、電動車 6 站），在 `src/data/paths.json`。
- 電動車實驗的電驅效率 0.85、迎風面積 2.3 m² 是本館的簡化假設，畫面有註明；Crr、Cd 有來源。
- 共用檔修正（要補回原網站時用 cherry-pick）：`scripts/build_index.mjs` 補 4721 美琪瑪的縣市（commit 標題「fix: 補美琪瑪縣市」）；原網站沒有這家公司，可不補。
- 要回頭更新（電動車）：尼得科被東京證交所列為特別注意標的（審查中）；其餘存疑見 `research/electric-vehicle/verify.md`。
- 要回頭更新（食品）：三商家購分割後更名（基準日暫定 2027-01-01）、超秦預定 2027-01-08 上市（目前標興櫃）、Tate & Lyle 併購預計 2027 年下半年完成；其餘存疑見 `research/food-beverage/verify.md`。

## 內容放在哪裡
- 館內容：`src/data/pavilions/<slug>.json`（唯一定稿）。`research/<slug>/` 裡的 `layers.json`、`learn.json`、`a.json`、`b.json`、`c.json` 都是研究原稿，**不可再合併回去**；生技館的 `merge.py` 也不要再跑。
- 公司名稱、市場別、網址：`research/<slug>/companies.json`，改完跑 `node scripts/build_index.mjs`，會重新產生 `companies.json`、`index.json`（公司索引）、`publishers.json`（來源單位英文名）、`parts.json`（零件搜尋）。這四個檔不要手改。縣市由公開資料推得，抓不到的寫在腳本的 `FIX`。
- 教學包：`src/data/learn/<slug>.json`，格式與寫法見 `research/LEARN.md`；跨館基本詞在 `src/data/learn/common.ts`；跨館路徑在 `src/data/paths.json`。
- 靜態圖：`public/figures/`，改了 3D、零件或鏡位後要重跑 `node scripts/figures.mjs <slug>`（學習單與無 3D 裝置會用到）。
- 生技館加深內容：`src/data/biomedical/extra.json`（不可搬進 `src/data/pavilions/`，會被當成一個館）與 `src/features/biomedical/`。

## 教育功能怎麼運作
- **入門／進階**（`src/features/Rich.tsx`、store 的 `depth`）：入門讀教學包的 `plain`；術語表的 `term`、`alias` 會在內文自動加虛底線。
- **先猜再驗證**（`Predict.tsx`、`LabFrame.tsx`）：實驗參數用 `useLab(鍵, 預設值)`，教學包的 `from`、`to` 用同樣的鍵；`node scripts/predict.mjs <slug>` 會實際執行並比對 `expect`。**改了 Lab 的公式、鍵名、讀數名稱或格式，就用 `--write` 重跑**，教案解答的前後讀數（`seen`）才會同步；自動檢查會核對。會洩漏答案的讀數或圖加 `after`，作答後才出現。
- **測驗**（`Learn.tsx`）：選項每次重排；教學包 `review` 是每題導回的零件 id。
- **進度**：只存在瀏覽器的 localStorage（`atlas`），不收集任何資料。
- **學習單與教案**（`Worksheet.tsx`）：內容由教學包與館資料組成，不另外寫稿；學習單列印要維持 A4 兩頁（教案 4–5 頁）。列印時 `.ws` 必須是 block 排版，改成 grid 會讓第 2 頁文字重疊。
- **焦點**：按鈕按完會消失或換頁面區塊時，用 `router.tsx` 的 `focusAt(選擇器)` 把鍵盤焦點移到新內容（實驗、測驗、回看零件都靠它）。
- 任何程式區塊載入失敗時由 `Catch.tsx` 顯示說明；新增 `lazy()` 時外面要包 `Catch`。

## 更新清單
- 2027 年 1 月起：經緯航太併入翔譽科技（合併基準日 2026-12-31），確認後改公司名稱（無人機館）。
- 116 年度國防預算是送審數字，三讀後更新（軍工館）；美國超視距飛行規則 Part 108 刊登後更新（無人機館）。
- 邁威爾併購 Lumentum 預計 2028 年上半年完成；西門子能源改名 Omterra 進行中。
- 再生醫療法施行細則、藥事法第 27-2、27-3、96-1 條施行日待公告；生技產值是公會網站轉引《2026 生技產業白皮書》；研發中產品寫有資料日期。
- 台積電月營收、SEMI、WSTS、出口管制、GB200 NVL72 與 OCP／JEDEC 標準版本。
- 只有媒體、搜尋摘要或政府研析佐證的公司定位，列在各館 `verify.md` 的「仍存疑」。

## 品質基準
- 3D 以 `src/three/pavilions/semiconductor/` 為範本；零件 id 先定好再同時給研究者與建模者。
- 剖開的邊緣一律漆紅，這是全站視覺母題。主機用 `kit/solid.tsx` 的 `Cut`（真實剖面，包住的必須是封閉實體，螺栓等附件也要一起包進去，否則會懸空）；園區沿用 `Shell`。
- 使用者指定（2026-12-27）：明亮博物館教具風格、主機加細、園區維持現在的程度、使用 machine 技能的做法（真實材質、實體剖面、逐件近看）。
- 主機配色：白烤漆＋淺綠機械漆（`enamel`）＋真實金屬，紅色只給切面與主要按鈕。零件用 `Turn`、`Flange`、`Bolts`、`Vessel`、`Cabinet`、`Turbo`、`Plate` 組成，不留大片空白面，合上外殼時也要有門縫與把手。
- 每個 `SceneDef` 要給 `ground`（地板高度）與 `aspect`（預設鏡位剛好放得下的長寬比）。
- 解說欄順序：一段說明 → 數據 → 「為什麼重要」收合 → 供應公司先列 4 家。
- 實驗公式放獨立檔並寫手算值測試（見 `optics.ts`、`optics.test.ts`）。
- 顏色：台股紅漲綠跌。不使用公司商標。
- 每館完成後跑 README 的檢查；開發截圖用 `scripts/near.mjs`（零件近看）與 `scripts/shot.mjs`（整頁）。

## 檢查與上線
- 全套檢查：`bash scripts/remote.sh check <slug…>`，十館分成 3＋3＋2＋2 同時送，約一分鐘（zsh 不會拆開變數，館名要直接寫，不要用 `$g`）。要看每組耗時加 `TRACE=1`。規則見 `research/PARALLEL.md`。
- 來源連結：`npm run check:data -- --links --part=1/3`（三份同時跑）。只有 404／410 算失效；403 是網站擋自動讀取、逾時會重試三次，兩者只列出供人工確認。
- 公式與實驗結論各有手算測試；新功能的檢查在 `scripts/check_site.mjs`。
- 上線：fetch → rebase `origin/main` → 重跑 `build_index` → 全套檢查 → 推本站 main（不可 force push）→ 部署後 `node scripts/check_site.mjs --base=https://rangching.github.io/industry-atlas-plus`。

## 已知事項
- **待確認（12/28 週一 18:30 後）**：行情排程第一次自動執行。手動觸發成功，但當時行情沒有變動，所以「自動提交＋重新部署」這段還沒實際跑過。查 `gh run list -w quotes.yml` 與 github-actions[bot] 的 commit。
- **來源連結**：2026-12-27 分四批查完 1,042 條，失效（404／410）0 條；114 條自動讀取失敗，待人工確認：約 74 條是當天對外網路不穩造成的逾時，33 條是網站擋自動讀取（403），其餘是憑證或連線協定問題（如 `eirgenix.com`、`unimicron.com`）。同一天 15:18 網路正常時全部重查，只剩 56 條待確認，再用瀏覽器開其中 21 條都正常。這輪新增的 23 個來源另外逐條確認，19 條正常，SEC 兩條、Intel 一條、Nature 一條擋自動讀取。
- 光通訊實驗常數的來源在 `research/optical/learn.json` 的 `lab`。
- 伊頓、嘉吉、邁威爾官網擋自動讀取，只由搜尋摘要確認，下次更新時人工開一次。
- 3D 作法補充：機櫃用 `Corner`（右後角剖開）加薄板盒 `hb`，外殼才會是細紅邊；新館公司要先跑 `build_index`，否則頁面讀不到公司會整頁出錯。
- 走勢圖從 2026-12-24 開始累積，滿 20 個交易日才顯示。
- 開發伺服器首次載入可能因 Vite 重新整理而短暫停在載入畫面，正式建置沒有這個情況。
- `all_status.py gate` 算的是影片集數與渲染主機，網站工作不佔主機，不受它限制；週額度關卡照舊。
- 研究 Workflow 範本：`~/.claude/projects/-Users-wuruiqingm6-Documents------74-----3D-/a7cef2e0-08f2-41fd-8f08-cfca230012ea/workflows/scripts/research-semiconductor-wf_28a09e6b-636.js`
