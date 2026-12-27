// 建置後檢查：館 × 4 寬度 × 深淺色，外加互動流程。node scripts/check_site.mjs [slug…] [--base=網址]
import { launch } from './browser.mjs'
import { predict } from './predict.mjs'
import { AsyncLocalStorage } from 'node:async_hooks'
import { readFileSync } from 'node:fs'
const J = f => JSON.parse(readFileSync(new URL('../src/data/' + f, import.meta.url)))
const args = process.argv.slice(2), base = (args.find(a => a.startsWith('--base='))?.slice(7) ?? 'http://localhost:5275/industry-atlas-plus').replace(/\/$/, '')
const ready = [...readFileSync(new URL('../src/data/pavilions/registry.ts', import.meta.url), 'utf8').matchAll(/slug: '([\w-]+)', ready: true/g)].map(m => m[1])
const slugs = args.filter(a => !a.startsWith('-')).length ? args.filter(a => !a.startsWith('-')) : ready
for (const s of slugs) if (!ready.includes(s)) { console.log(`錯誤 沒有「${s}」這個館；館名要分開傳`); process.exit(2) }
const b = await launch(), bad = [], info = [], jobs = [], T0 = Date.now(), own = new AsyncLocalStorage(), make = b.newPage.bind(b)
b.newPage = async o => { const p = await make(o); own.getStore()?.push(p); return p }
const LAYOUT = () => { // 水平溢出、控制項互相遮擋或超出畫面
  const out = []; if (document.documentElement.scrollWidth > innerWidth + 1) out.push('水平溢出 ' + document.documentElement.scrollWidth)
  for (const e of document.querySelectorAll('.bar a,.bar button,.bar select,.seg-ctl button,.ctl input,.ctl button')) { const r = e.getBoundingClientRect(); if (!r.width) continue; if (r.left < -1 || r.right > innerWidth + 1) out.push('超出畫面 ' + (e.textContent || e.className).slice(0, 12)); if (r.top >= 0 && r.bottom <= innerHeight) { const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (h && !e.contains(h) && !h.contains(e)) out.push(`被遮擋 ${(e.textContent || e.className).slice(0, 12)} ← ${h.className || h.tagName}`) } }
  return out
}
const pixels = async p => { // 畫布非空白：抽樣顏色種類
  const buf = await p.locator('.canvas canvas').screenshot(); return p.evaluate(async s => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(80, 60), x = c.getContext('2d'); x.drawImage(i, 0, 0, 80, 60); const d = x.getImageData(0, 0, 80, 60).data, t = new Set(); for (let k = 0; k < d.length; k += 4) t.add((d[k] >> 4) + ',' + (d[k + 1] >> 4) + ',' + (d[k + 2] >> 4)); return t.size }, buf.toString('base64'))
}
async function open(path, w, theme, tag, before) {
  const p = await b.newPage({ viewport: { width: w, height: w < 500 ? 844 : w < 900 ? 1024 : 800 }, colorScheme: theme }); p.setDefaultTimeout(15000); p.tag = tag; await before?.(p)
  p.on('console', m => m.type() === 'error' && bad.push(`${tag} console：${m.text().slice(0, 160)}`)); p.on('pageerror', e => bad.push(`${tag} 例外：${e.message.slice(0, 160)}`))
  const r = await p.goto(base + path, { waitUntil: 'load' }); if (r.status() !== 200) bad.push(`${tag} HTTP ${r.status()}`); return p
}
const stage = p => p.waitForFunction(() => window.__stageReady === true)
for (const s of slugs) {
  for (const w of [390, 768, 1024, 1440]) for (const th of ['light', 'dark']) jobs.push(async () => { const tag = `${s} ${w} ${th}`, p = await open(`/industry/${s}/`, w, th, tag); await stage(p); (await p.evaluate(LAYOUT)).forEach(x => bad.push(`${tag} ${x}`)); const n = await pixels(p); if (n < 8) bad.push(`${tag} 3D 畫面近乎空白（${n} 色）`); await p.close() })
  jobs.push(async () => { // 互動：逐一選零件、園區、實驗、導覽、公司卡
    const p = await open(`/industry/${s}/`, 1440, 'light', s + ' 互動'); await stage(p)
    for (const m of [0, 1]) { await p.locator('.seg-ctl button').nth(m).click(); await stage(p); const n = await p.locator('.parts button').count(); for (let i = 0; i < n; i++) { const name = await p.locator('.parts button b').nth(i).textContent(); await p.locator('.parts button').nth(i).click(); if ((await p.locator('.panel h2').first().textContent()) !== name) bad.push(`${s} 零件 ${name} 沒開啟`); if (!(await p.locator('.panel .co').count())) bad.push(`${s} 零件 ${name} 無公司`); await p.locator('.panel .link').first().click() } }
    await p.locator('.canvas canvas').click({ position: { x: 5, y: 5 } })
    await p.locator('.seg-ctl button').nth(0).click(); await stage(p); await p.waitForTimeout(900)
    const pin = p.locator('.pin').nth(1), box = await pin.boundingBox(); await p.mouse.click(box.x + 11, box.y + 11); await p.waitForTimeout(200); if (!(await p.locator('.info h2').count())) bad.push(`${s} 點 3D 標號無反應`)
    await p.locator('.panel .link').first().click(); await p.locator('.panel .btn.pri').click(); let k = 0; while (await p.locator('.tour').count()) { await p.locator('.tour .btn.pri').click(); if (++k > 12) { bad.push(`${s} 導覽無法結束`); break } }
    await p.locator('.seg-ctl button').nth(2).click(); await p.waitForSelector('.lab'); const before = await p.locator('.lab-out').textContent(); const r = p.locator('.lab input[type=range]').first(); await r.focus(); for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowRight']) { for (let i = 0; i < 8; i++) await p.keyboard.press(k); if ((await p.locator('.lab-out').textContent()) !== before) break } if ((await p.locator('.lab-out').textContent()) === before) bad.push(`${s} 實驗滑桿無作用`)
    if (/NaN|Infinity|undefined/.test(await p.locator('.lab').textContent())) bad.push(`${s} 實驗出現異常值`)
    await p.locator('.segm .co').first().click(); await p.waitForSelector('.sheet[open] h2'); await p.locator('.spots .link').first().click(); await p.waitForTimeout(600); if (await p.locator('.sheet[open]').count()) bad.push(`${s} 公司卡跳轉失敗`); await p.close()
  })
  jobs.push(async () => { // 英文介面不殘留中文：館頁、實驗、公司卡、學習單、教案（來源標題保留原文）
    const p = await open(`/industry/${s}/?lang=en`, 1440, 'light', s + ' 英文'), left = sel => p.evaluate(sel => { const o = [], w = document.createTreeWalker(document.querySelector(sel), 4); while (w.nextNode()) { const e = w.currentNode.parentElement; if (/[\u3001\u300c\u4e00-\u9fff\uff01-\uff5e]/.test(w.currentNode.data) && !e.closest('#sources,.srclist')) o.push(w.currentNode.data.slice(0, 24)) } return o }, sel)
    const say = (w, zh) => zh.length && bad.push(`${s} 英文${w}殘留中文 ${zh.length} 處：${zh.slice(0, 3).join('｜')}`)
    await p.waitForSelector('.segm'); if (await p.locator('#extra').count()) await p.waitForSelector('#extra a'); say('館頁', await left('.pav')); await p.locator('.segm .co').first().click(); await p.waitForSelector('.sheet[open] h2'); say('公司卡', await left('.sheet')); await p.keyboard.press('Escape')
    await p.locator('.seg-ctl button').nth(2).click(); await p.waitForSelector('.lab-out'); say('實驗', await left('.lab'))
    for (const q of ['', '?for=teacher']) { await p.goto(`${base}/worksheet/${s}/${q}`); await p.waitForSelector('.ws'); say('學習單', await left('.sheetpage')) } await p.close() })
  jobs.push(async () => { const p = await open(`/industry/${s}/?view=lab`, 1440, 'light', s + ' 預測'), r = await predict(p, s); bad.push(...r.bad); await p.close() })
  jobs.push(async () => { // 教育功能：名詞解釋、入門與進階、測驗回看、只練錯題、進度
    const p = await open(`/industry/${s}/`, 1440, 'light', s + ' 學習'), Q = J(`pavilions/${s}.json`), L = J(`learn/${s}.json`), name = id => Q.parts.find(x => x.id === id).name.zh; await p.waitForSelector('#quiz .opts')
    if (!(await p.locator('.pav .term:visible').count())) bad.push(`${s} 沒有可點的名詞`); else { await p.locator('.pav .term:visible').first().click(); if (!(await p.locator('.tip:popover-open').count())) bad.push(`${s} 名詞解釋沒開啟`); await p.keyboard.press('Escape') }
    await p.locator('.parts button').nth(1).click(); const easy = await p.locator('.info .say').textContent(); await p.locator('.depth button').nth(1).click(); if ((await p.locator('.info .say').textContent()) === easy) bad.push(`${s} 入門與進階說明相同`); await p.locator('.depth button').nth(0).click()
    for (let i = 0; i < 10; i++) { // 第 2、5 題故意答錯
      const h = await p.locator('#quiz h3').textContent(), q = Q.quiz.find(x => x.q.zh === h); if (!q) { bad.push(`${s} 測驗第 ${i + 1} 題對不上`); break }
      const want = i === 1 || i === 4 ? q.options[(q.answer + 1) % 4].zh : q.options[q.answer].zh; await p.locator('#quiz .opts button').filter({ has: p.getByText(want, { exact: true }) }).or(p.locator('#quiz .opts button', { hasText: want })).first().click()
      if (!(await p.locator('#quiz [data-r=yes] em').count())) bad.push(`${s} 測驗沒有文字標示正解`)
      await p.locator('#quiz .quiz-r .btn').click(); if (i < 9 && !(await p.evaluate(() => document.activeElement?.matches('#quiz h3')))) bad.push(`${s} 換題後焦點遺失`)
    }
    if ((await p.locator('#quiz .miss li').count()) !== 2) bad.push(`${s} 錯題清單數量不符`)
    await p.locator('#quiz .miss .link').first().click(); const want = name(L.review[1]); if ((await p.locator('.panel .info h2').first().textContent()) !== want) bad.push(`${s} 錯題沒回到零件 ${want}`)
    await p.waitForFunction(() => document.activeElement?.matches('.info h2'), null, { timeout: 4000 }).catch(() => bad.push(`${s} 看錯題零件後焦點遺失`)); await p.getByText('回到測驗', { exact: true }).click(); await p.waitForFunction(() => document.activeElement?.matches('#quiz h3'), null, { timeout: 4000 }).catch(() => bad.push(`${s} 回到測驗後焦點遺失`))
    await p.locator('#quiz .btn.pri').click(); if (!/共 2 題/.test(await p.locator('#quiz .small').first().textContent())) bad.push(`${s} 只練錯題無作用`)
    await p.reload(); await p.waitForSelector('.steps li'); if (!(await p.locator('.steps li').nth(3).getAttribute('data-ok'))) bad.push(`${s} 測驗進度沒有保存`); await p.close() })
  jobs.push(async () => { // 手機：導覽時同時看得到 3D 與說明；實驗圖不裁切、字看得清楚；320 不溢出
    const p = await open(`/industry/${s}/`, 390, 'light', s + ' 手機'); await stage(p); const seen = sel => p.evaluate(sel => { const r = document.querySelector(sel)?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight + 1 }, sel)
    if (!(await seen('.panel .btn.pri'))) bad.push(`${s} 手機首屏看不到開始導覽`)
    await p.locator('.panel .btn.pri').click(); await p.waitForTimeout(700); for (let i = 0; i < 2; i++) { if (!(await seen('.view')) || !(await seen('.tour .btn.pri'))) bad.push(`${s} 手機導覽第 ${i + 1} 站看不到 3D 或下一站鈕`); await p.locator('.tour .btn.pri').click(); await p.waitForTimeout(500) }
    await p.goto(`${base}/industry/${s}/?view=lab`); await p.waitForSelector('.lab-fig svg'); await p.waitForTimeout(300)
    const f = await p.evaluate(() => { const e = document.querySelector('.lab-fig'), t = [...e.querySelectorAll('svg text')].map(x => parseFloat(getComputedStyle(x).fontSize) * (x.getScreenCTM()?.a ?? 1)), r = e.getBoundingClientRect(); return { cut: e.scrollWidth - e.clientWidth, min: Math.min(...t), out: [...e.querySelectorAll('svg text')].filter(x => { const q = x.getBoundingClientRect(); return q.width && (q.left < r.left - 1 || q.right > r.right + 1) }).map(x => x.textContent.slice(0, 12)) } })
    if (f.cut > 1) bad.push(`${s} 手機實驗圖被裁 ${f.cut}px`); if (f.min < 10.5) bad.push(`${s} 手機實驗圖文字僅 ${f.min.toFixed(1)}px`); if (f.out.length) bad.push(`${s} 手機實驗圖文字超出：${f.out.slice(0, 3)}`)
    await p.setViewportSize({ width: 320, height: 640 }); await p.waitForTimeout(200); (await p.evaluate(LAYOUT)).filter(x => /溢出/.test(x)).forEach(x => bad.push(`${s} 320 ${x}`)); await p.close() })
  jobs.push(async () => { // 不支援 3D 的裝置改看圖片；學習單與教案
    const p = await open(`/industry/${s}/`, 1024, 'light', s + ' 無 3D', p => p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a) } }))
    await p.waitForSelector('.flat .fig button'); const n = await p.locator('.flat .fig > div > button').count(), m = J(`pavilions/${s}.json`).parts.filter(x => x.view === 'machine').length; if (n !== m) bad.push(`${s} 圖片標號 ${n}，應為 ${m}`); await p.locator('.flat .fig > div > button').nth(1).click(); if (!(await p.locator('.info h2').count())) bad.push(`${s} 圖片標號無反應`)
    await p.goto(`${base}/worksheet/${s}/`); await p.waitForSelector('.ws'); if (!(await p.evaluate(() => { const i = document.querySelector('.ws img'); return i?.complete ? i.naturalWidth > 0 : new Promise(r => { i.onload = () => r(true); i.onerror = () => r(false) }) }))) bad.push(`${s} 學習單沒有圖`); if ((await p.locator('.ws section').count()) !== 5) bad.push(`${s} 學習單段落不符`)
    await p.goto(`${base}/worksheet/${s}/?for=teacher`); await p.waitForSelector('.ws'); if ((await p.locator('.ws section').count()) !== 9) bad.push(`${s} 教案段落不符`); for (const l of ['zh', 'en']) { await p.goto(`${base}/worksheet/${s}/?lang=${l}`); await p.waitForSelector('.ws img'); await p.waitForTimeout(300); await p.emulateMedia({ media: 'print' }); if ((await p.evaluate(() => getComputedStyle(document.querySelector('.ws')).display)) !== 'block') bad.push(`${s} 學習單列印要用 block 排版，grid 分頁會重疊`); await p.emulateMedia({ media: null }); const n = ((await p.pdf({ format: 'A4' })).toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length; if (n !== 2) bad.push(`${s} ${l} 學習單列印 ${n} 頁，應為 2 頁`)
      for (const w of [390, 320]) { await p.setViewportSize({ width: w, height: 700 }); await p.waitForTimeout(100); const x = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (x > 1) bad.push(`${s} ${l} 學習單 ${w} 寬溢出 ${x}px`) } await p.setViewportSize({ width: 1024, height: 900 }) } await p.close() })
  jobs.push(async () => { // 走完導覽：三句重點排版完整；接著做實驗：第一題從教學包指定的起點開始，焦點在題目
    const p = await open(`/industry/${s}/`, 1440, 'light', s + ' 導覽結尾'), L = J(`learn/${s}.json`), n = J(`pavilions/${s}.json`).tour.length; await p.locator('.panel .btn.pri').first().click(); for (let i = 0; i < n; i++) await p.locator('.tour .btn.pri').click()
    await p.waitForSelector('.recap'); if (await p.evaluate(() => [...document.querySelectorAll('.recap li')].some(e => e.children.length !== 1 || e.firstElementChild.getBoundingClientRect().width < e.clientWidth * .5))) bad.push(`${s} 導覽重點排版被拆開`)
    await p.locator('.panel .btn.pri').click(); await p.waitForSelector('.guess h3'); await p.waitForFunction(() => document.activeElement?.matches('.guess h3'), null, { timeout: 4000 }).catch(() => bad.push(`${s} 進實驗後焦點沒到題目`))
    const q = L.predict[0], v = await p.locator('.lab-out dd').nth(q.watch).textContent(); if (!q.seen.zh.includes(v + ' →')) bad.push(`${s} 第 1 題起始讀數是 ${v}，應為 ${q.seen.zh}`); await p.close() })
}
jobs.push(async () => { const p = await open('/', 1440, 'light', '首頁'); await p.waitForTimeout(1500); (await p.evaluate(LAYOUT)).forEach(x => bad.push('首頁 ' + x)); await p.keyboard.press('/'); await p.keyboard.type('2330'); await p.waitForSelector('.search[open] li'); const t = await p.locator('.search li').first().textContent(); if (!t.includes('台積電')) bad.push('搜尋 2330 結果錯誤：' + t); info.push('搜尋 2330 → ' + t); await p.close() })
jobs.push(async () => { const p = await open('/', 1440, 'light', '搜尋零件'); await p.locator('.search-btn').click(); await p.keyboard.type('冷板'); await p.waitForSelector('.search[open] li'); await p.keyboard.press('Enter'); await p.waitForSelector('.info h2'); if (!/冷板/.test(await p.locator('.info h2').first().textContent())) bad.push('搜尋零件沒有開啟'); await p.close() })
for (const x of J('paths.json')) jobs.push(async () => { // 跨館路徑從頭走到尾，並記住進度
  const p = await open('/learn/', 1440, 'light', '路徑 ' + x.id); await p.locator('.paths > li').nth(J('paths.json').findIndex(y => y.id === x.id)).locator('.btn').click()
  for (const [i, q] of x.stops.entries()) { const n = J(`pavilions/${q.slug}.json`).parts.find(y => y.id === q.part).name.zh; await p.waitForFunction(([n, i]) => document.querySelector('.panel .info h2')?.textContent === n && document.querySelector('.tour .small')?.textContent.includes(`第 ${i} 站`), [n, i + 1]).catch(() => bad.push(`路徑 ${x.id} 第 ${i + 1} 站沒開啟 ${n}`)); await p.locator('.tour .btn.pri').click() }
  await p.waitForSelector('.paths'); if ((await p.locator('.paths > li').nth(J('paths.json').findIndex(y => y.id === x.id)).locator('ol li:not([data-ok])').count())) bad.push(`路徑 ${x.id} 進度沒有保存`); await p.close() })
jobs.push(async () => { // 程式區塊抓不到時要有說明，不可整頁空白
  const p = await b.newPage(); p.setDefaultTimeout(15000); await p.route(/\/Lab(-[\w-]+)?\.(js|tsx)/, r => r.abort()); await p.goto(`${base}/industry/${slugs[0]}/?view=lab`); await p.waitForSelector('.broken').catch(() => bad.push('載入失敗時沒有說明')); if (!(await p.locator('#quiz').count())) bad.push('載入失敗時整頁消失'); await p.close() })
for (const [n, re, at] of [['公司資料', /\/(companies|publishers|parts)(-[\w-]+)?\.js(on)?/, '.bar'], ['館頁程式', /\/PavilionPage(-[\w-]+)?\.(js|tsx)/, '.broken'], ['3D 舞台', /\/Stage(-[\w-]+)?\.(js|tsx)/, '.flat img'], ['主程式', /\/(main\.tsx|assets\/index-[\w-]+\.js)/, '.broken']]) jobs.push(async () => {
  const p = await b.newPage(); p.setDefaultTimeout(15000); await p.route(re, r => r.abort()); await p.goto(`${base}/industry/${slugs[0]}/`); await p.waitForSelector(at).catch(() => bad.push(`${n}載入失敗時整頁空白`)); await p.close() })
for (const x of ['/map/', '/compare/', '/', '/learn/']) jobs.push(async () => { const p = await open(x, 390, 'light', x); await p.waitForTimeout(900); for (const l of ['中', '英']) { (await p.evaluate(LAYOUT)).forEach(y => bad.push(`${x} ${l} ${y}`)); await p.locator('.ico').first().click(); await p.waitForTimeout(200) } await p.close() })
// 主機忙碌造成的逾時會在最後單獨重跑一次；再失敗才算錯
const again = [], why = e => e.message.split('\n').slice(0, 3).join(' '), slow = []; let i = 0
const run = f => own.run([], async () => { const t = Date.now(); try { await f() } finally { slow.push([Date.now() - t, own.getStore()[0]?.tag]); if (process.env.TRACE) console.log(((Date.now() - T0) / 1000).toFixed(1), slow.at(-1).join(' ')); for (const p of own.getStore()) await p.close().catch(() => {}) } }) // 逾時的頁面也要關掉，否則會在背景一直算 3D，拖慢後面每一組
await Promise.all(Array.from({ length: 6 }, async () => { while (i < jobs.length) { const f = jobs[i++]; try { await run(f) } catch (e) { if (/Timeout/.test(e.message)) again.push(f); else bad.push('流程中斷：' + why(e)) } } }))
for (const f of again) try { await run(f) } catch (e) { bad.push(`流程中斷（${slow.at(-1)[1]}）：` + why(e)) }
if (again.length) info.push(`逾時重跑 ${again.length} 組；最慢 ${slow.sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => `${x[1]} ${(x[0] / 1000).toFixed(0)} 秒`).join('、')}`)
{ // 效能單獨量，避免並行干擾；headless 受 60 Hz 上限
  for (const s of slugs) await run(async () => { const p = await open(`/industry/${s}/`, 1440, 'light', s + ' 效能'); await stage(p); const f = []; for (const m of [0, 1]) { await p.locator('.seg-ctl button').nth(m).click(); await stage(p); await p.waitForTimeout(500); f.push(await p.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const g = () => { n++; performance.now() - t > 1500 ? r(Math.round(n / 1.5)) : requestAnimationFrame(g) }; g() }))) } if (Math.min(...f) < 50) bad.push(`${s} FPS ${f}`); info.push(`${s} FPS 主機／園區 ${f.join('／')}`) }).catch(e => bad.push(`${s} 效能：` + why(e)))
}
await b.close(); info.forEach(x => console.log(x)); bad.forEach(x => console.log('錯誤', x)); console.log(`${jobs.length} 組，${((Date.now() - T0) / 1000).toFixed(0)} 秒：${bad.length ? '未通過 ' + bad.length + ' 項' : '全部通過'}`); process.exit(bad.length ? 1 : 0)
