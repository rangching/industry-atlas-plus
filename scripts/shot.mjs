// 開發用截圖總覽：node scripts/shot.mjs <工作檔.json> <輸出名>
// 工作：[{path,w,h,theme?,js?}]；同一個瀏覽器分 4 頁並行，最後拼成一張縮圖總覽
import { launch } from './browser.mjs'
import { readFileSync } from 'node:fs'
const [, , file, out, base = 'http://localhost:5274/industry-atlas-plus'] = process.argv
const jobs = JSON.parse(readFileSync(file)), b = await launch(), shots = []
let i = 0
await Promise.all(Array.from({ length: 4 }, async () => {
  while (i < jobs.length) {
    const n = i++, j = jobs[n], p = await b.newPage({ viewport: { width: j.w, height: j.h }, colorScheme: j.theme ?? 'light' }), errs = []
    p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', e => errs.push(e.message))
    await p.goto(base + j.path, { waitUntil: 'load' }); await p.waitForFunction(() => document.querySelector('main') && !document.querySelector('.wait') && (window.__stageReady || !document.querySelector('.view')), null, { timeout: 15000 }).catch(() => errs.push('3D 未就緒')); await p.waitForTimeout(700)
    if (j.js) { await p.evaluate(j.js); await p.waitForTimeout(j.wait ?? 1800) }
    shots[n] = (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64'); if (errs.length) console.log(n, j.path, errs.slice(0, 3)); await p.close()
  }
}))
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
await p.setContent(`<body style="margin:0;background:#777;display:flex;flex-wrap:wrap;gap:6px">${shots.map((s, n) => `<img style="${jobs[n].w > jobs[n].h ? 'width:717px' : 'height:560px'}" src="data:image/jpeg;base64,${s}">`).join('')}`)
await p.waitForTimeout(300); await p.screenshot({ path: `.shots/${out}.png`, fullPage: true }); await b.close(); console.log('完成', shots.length)
