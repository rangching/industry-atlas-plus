// 開發用近看拼圖（並行）：node scripts/near.mjs <輸出名> <欄數> <工作.json>，輸出到 .shots/（最長邊 960）
// 工作：[{path, js, theme, w, h, wait, full}]；js 用 "@零件id" 代表點選該零件；full＝整頁，省略則只截 3D 區
import { launch } from './browser.mjs'
import { mkdirSync, readFileSync } from 'node:fs'
const [, , out, cols, f, base = 'http://localhost:5274/industry-atlas-plus'] = process.argv, jobs = JSON.parse(readFileSync(f)), b = await launch(), im = []
mkdirSync('.shots', { recursive: true }); let n = 0
await Promise.all([0, 1, 2, 3].map(async () => { while (n < jobs.length) {
  const i = n++, j = jobs[i], w = j.w ?? 1400, h = j.h ?? 860, p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: j.theme ?? 'light' })
  p.on('console', m => m.type() === 'error' && console.log(i, m.text().slice(0, 200))); p.on('pageerror', e => console.log(i, e.message))
  await p.goto(base + (j.path ?? '/industry/semiconductor')); await p.waitForFunction(() => window.__stageReady || document.querySelector('.park canvas'), null, { timeout: 12000 }).catch(() => console.log(i, '3D 未就緒'))
  if (j.js) await p.evaluate(j.js.startsWith('@') ? `document.querySelector('.pin[data-k=${j.js.slice(1)}]').click()` : j.js); await p.waitForTimeout(j.wait ?? 2200)
  // 標籤跟著鏡頭走：位置連續 3 次不變才截圖，避免拍到鏡頭移動中（最多再等 8 秒）
  const pins = () => p.evaluate(() => [...document.querySelectorAll('.pin')].map(e => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)}` }).join())
  for (let k = 0, same = 0, last = await pins(); k < 32 && same < 3; k++) { await p.waitForTimeout(250); const v = await pins(); same = v === last ? same + 1 : 0; last = v; if (k === 31 && same < 3) console.log(i, '鏡頭未靜止，截圖可能有位移') }
  im[i] = (await p.screenshot({ type: 'jpeg', quality: 90, clip: j.full ? undefined : { x: 0, y: 60, width: w - 432, height: h - 170 } })).toString('base64'); await p.close()
} }))
const p = await b.newPage({ viewport: { width: 960, height: 600 } })
await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;background:#777">${im.map(s => `<img style="width:100%" src="data:image/jpeg;base64,${s}">`).join('')}`); await p.waitForTimeout(300)
const h = await p.evaluate(() => document.body.scrollHeight); if (h > 960) console.log('拼圖高度', h, '超過 960，下方被裁掉，請分批'); await p.setViewportSize({ width: 960, height: Math.min(h, 960) }); await p.screenshot({ path: `.shots/${out}.png` }); await b.close()
