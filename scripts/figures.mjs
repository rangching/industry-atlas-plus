// 拍攝每館主機與園區的靜態圖與編號位置（學習單、無法顯示 3D 時使用）。改了 3D 或鏡位後重跑：
// npm run build && npx vite preview --port 5275，另開一窗 node scripts/figures.mjs [slug…] [--base=網址]
import { launch } from './browser.mjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const R = new URL('..', import.meta.url), args = process.argv.slice(2), base = (args.find(a => a.startsWith('--base='))?.slice(7) ?? 'http://localhost:5275/industry-atlas-plus').replace(/\/$/, '')
const reg = readFileSync(new URL('src/data/pavilions/registry.ts', R), 'utf8'), only = args.filter(a => !a.startsWith('-')), slugs = only.length ? only : [...reg.matchAll(/slug: '([\w-]+)', ready: true/g)].map(m => m[1])
const F = new URL('src/data/figures.json', R), out = JSON.parse(readFileSync(F)), b = await launch(), jobs = slugs.flatMap(s => ['machine', 'campus'].map((v, m) => [s, v, m])); let i = 0
mkdirSync(new URL('public/figures/', R), { recursive: true })
await Promise.all([0, 1, 2].map(async () => { while (i < jobs.length) {
  const [s, v, m] = jobs[i++], p = await b.newPage({ viewport: { width: 1400, height: 860 }, colorScheme: 'light', deviceScaleFactor: 1.25 }), ready = () => p.waitForFunction(() => window.__stageReady === true, null, { timeout: 20000 })
  await p.goto(`${base}/industry/${s}/`); await ready(); if (m) { await p.locator('.seg-ctl button').nth(1).click(); await p.waitForTimeout(300); await ready() } await p.waitForTimeout(1500)
  const g = await p.evaluate(() => { const c = document.querySelector('.canvas canvas').getBoundingClientRect(), pins = {}; for (const e of document.querySelectorAll('.pin')) { const r = e.querySelector('i').getBoundingClientRect(); pins[e.dataset.k] = [+(((r.x + r.width / 2 - c.x) / c.width) * 100).toFixed(1), +(((r.y + r.height / 2 - c.y) / c.height) * 100).toFixed(1)] } return { w: Math.round(c.width), h: Math.round(c.height), pins, x: c.x, y: c.y, cw: c.width, ch: c.height } })
  await p.addStyleTag({ content: '.pins,.stage-top,[data-hud]{visibility:hidden}' }); const png = (await p.screenshot({ clip: { x: g.x, y: g.y, width: g.cw, height: g.ch } })).toString('base64')
  const webp = await p.evaluate(async s => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(im.width, im.height); c.getContext('2d').drawImage(im, 0, 0); const a = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: .82 })).arrayBuffer()); let t = ''; for (const x of a) t += String.fromCharCode(x); return btoa(t) }, png)
  writeFileSync(new URL(`public/figures/${s}-${v}.webp`, R), Buffer.from(webp, 'base64')); (out[s] ??= {})[v] = { w: g.w, h: g.h, pins: g.pins }; await p.close()
} }))
writeFileSync(F, JSON.stringify(out) + '\n'); await b.close(); console.log('完成', jobs.length)
