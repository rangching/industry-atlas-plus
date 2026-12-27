# 多批同時進行的規則（2026-12-27）

| 批 | 館 | 位置 | dev／preview 埠 |
|---|---|---|---|
| 2 | ai-server、optical、grid-power | 主資料夾，main | 5274／5275 |
| 3 | humanoid-robot、leo-satellite、drone | 自己的 worktree 與分支 | 5284／5285 |
| 4 | quantum、defense | 自己的 worktree 與分支 | 5294／5295 |
| 5 | biomedical | 自己的 worktree 與分支 | 5264／5265 |
| 6 | petrochemical、steel、quake-building | 自己的 worktree 與分支 | 5304／5305 |
| 7 | food-beverage、electric-vehicle | 自己的 worktree 與分支 | 5314／5315 |

第 2–5 批已全部上線；目前進行中的是第 6、7 批，兩批都要讀 `NEW-PAVILION.md`。

**第 6、7 批只上「產業解剖館 Plus」（2026-12-27 使用者決定）**：推到 `rangching/industry-atlas-plus` 的 main，不可推到原網站 `rangching/industry-atlas`。兩批的 worktree 仍在 `74.產業園區3D館` 底下，那裡的遠端名稱是 `plus`，所以本檔與 `NEW-PAVILION.md` 寫的 `origin/main` 一律讀成 `plus/main`，推送用 `git push plus HEAD:main`。

- **埠**：不改 `vite.config.ts`，用參數：`npm run dev -- --port 5284`、`npm run preview -- --port 5285`；檢查腳本用 `--base=http://localhost:5285/industry-atlas-plus`；`near.mjs`、`shot.mjs` 的最後一個參數是網址。只停自己啟動的伺服器。
- **只寫自己的檔案**：`src/data/pavilions/<slug>.json`、`research/<slug>/`、`src/three/pavilions/<slug>/`、`src/data/learn/<slug>.json`、`public/figures/` 中自己館的圖，以及兩個 registry 中自己館的那一行。
- **共用引擎**（`src/three/kit/`、`Stage.tsx`、`Post.tsx`、`style.css`、`features/`、`scripts/`、`SPEC.md`）預設不改。真的有錯要修時，獨立成一個小 commit 先推上 main，並在回報中寫明；新元件放自己館的資料夾。
- **產生檔**：`src/data/companies.json`、`src/data/index.json` 由 `scripts/build_index.mjs` 產生。衝突時不手動合併，rebase 後重跑。同一家公司的英文名以 main 上已有的為準。
- **上線**：本批檢查全過 → `git fetch` → rebase 到 `origin/main` → 重跑 `build_index` → 重跑全部檢查 → 推到 main。被拒絕就重來一次，**不可 force push**，也不可動別批的內容。`HANDOFF.md` 只改自己那批的段落。
- 部署設定為新推送會取消進行中的舊部署，因此看到自己的部署被取消時，改看最新那次；最後對線上版跑 `check_site`。
- FPS 要在沒有其他重度工作時單獨量；偏低時先確認是不是別批正在截圖或建置，再判斷。

## 三台 Mac 分工（使用者 2026-12-27 指定 M4＋M5＋M6 協作）

| 主機 | 工作 | 同時件數 |
|---|---|---|
| M5 | 近看截圖、全套檢查（優先） | 3 |
| M4 | 同上（M5 滿了就用） | 1 |
| M6 | 寫程式、研究代理、dev server、git 與推送；兩台都連不上時才在本機跑檢查 | 1 |

- 截圖：`bash scripts/remote.sh near <輸出名> <欄數> .shots/<工作>.json`，圖會拉回 `.shots/<輸出名>.png`。
- 全套檢查（單元測試、型別、資料、建置、`check_site`）：`bash scripts/remote.sh check [slug…]`，離開碼 0 才算通過。
- 腳本會同步目前資料夾（含未提交的修改）、自動挑空槽、排隊，連不上就換下一台，最後回 M6。三批共用同一組槽位，不必自己協調；可以同時送出好幾件。
- `HOSTS=m5` 可限定主機，`HOSTS=` 只跑本機。不用開 dev server，也不會用到各批的埠。
- `check:data --links`、`git`、部署後對線上網址的 `check_site` 仍在 M6 跑。
