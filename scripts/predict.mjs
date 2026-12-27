// 逐題執行「先猜再驗證」：真的開頁面、調參數、比較前後讀數是否落在教學包的 expect 範圍
// node scripts/predict.mjs <slug…> [--base=網址]（預設是開發伺服器 5375）；--write 把中英文讀數寫回教學包的 seen（教案解答用）
import { launch } from './browser.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
/** 由讀數文字取出數值：千分位、10 的次方、萬／億、K/M 都換算 */
export const num = s => { const x = s.replace(/,/g, '').replace(/−/g, '-'), m = x.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/i); if (!m) return NaN; const p = x.match(/10([⁻⁺]?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/), rest = x.slice(m.index + m[0].length); let v = +m[0]; if (p) { const e = [...p[2]].reduce((a, c) => a * 10 + SUP.indexOf(c), 0) * (p[1] === '⁻' ? -1 : 1); v = /^\s*[×x]/.test(rest) ? v * 10 ** e : 10 ** e } if (/^\s*萬/.test(rest)) v *= 1e4; if (/^\s*億/.test(rest)) v *= 1e8; return v }
/** p 已在 ?view=lab；回傳每題結果、讀數與錯誤 */
export async function predict(p, slug) {
  const pack = JSON.parse(readFileSync(new URL(`../src/data/learn/${slug}.json`, import.meta.url))), bad = [], out = [], seen = [], lang = await p.evaluate(() => document.documentElement.lang.startsWith('en') ? 'en' : 'zh')
  await p.waitForSelector('.lab .guess', { timeout: 15000 })
  for (const [i, q] of pack.predict.entries()) {
    await p.waitForSelector(`.guess[data-i="${i}"]`)
    await p.locator('.guess .opts button').nth(q.answer).click(); await p.locator('.guess .btn.pri').click(); await p.waitForSelector('.guess-v')
    const v = await p.locator('.guess-v b').allTextContents(), n = await p.locator('.guess-v span').nth(1).textContent(), [a, z] = v.map(num), r = z / a
    const ok = Number.isFinite(r) && r >= q.expect[0] && r <= q.expect[1]
    out.push(`${slug} 第 ${i + 1} 題 ${n}：${v[0]} → ${v[1]}，比值 ${Number.isFinite(r) ? r.toPrecision(3) : '取不到'}，範圍 ${q.expect.join('–')} ${ok ? '通過' : '不符'}`); if (!ok) bad.push(out.at(-1))
    seen.push(`${n}${lang === 'en' ? ': ' : '：'}${v[0]} → ${v[1]}`); if (!process.argv.includes('--write') && q.seen?.[lang] !== seen.at(-1)) bad.push(`${slug} 第 ${i + 1} 題教案讀數是「${q.seen?.[lang]}」，實際「${seen.at(-1)}」（用 --write 更新）`)
    if (/NaN|Infinity|undefined/.test(await p.locator('.lab').textContent())) bad.push(`${slug} 第 ${i + 1} 題出現異常值`)
    await p.locator('.guess-r .btn').click()
  }
  return { bad, out, seen }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), base = (args.find(a => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:5375/industry-atlas-plus').replace(/\/$/, ''), b = await launch(); let bad = 0
  const later = []
  await Promise.all(args.filter(a => !a.startsWith('-')).map(async s => {
    const got = {}
    for (const lang of ['zh', 'en']) for (let n = 0; n < 3; n++) { // 開發伺服器可能因別人存檔而重載，最多試三次
      const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.setDefaultTimeout(8000)
      try { await p.goto(`${base}/industry/${s}/?view=lab&lang=${lang}`, { waitUntil: 'load' }); const r = await predict(p, s); if (r.bad.length && n < 1) { await p.close(); continue } if (lang === 'zh') r.out.forEach(x => console.log(x)); r.bad.forEach(x => console.log('未通過', x)); bad += r.bad.length; got[lang] = r.seen; await p.close(); break } catch (e) { await p.close(); if (n === 2) { bad++; console.log(`${s} 無法執行：${e.message.split('\n').slice(0, 3).join(' ')}`) } }
    }
    if (args.includes('--write') && got.zh && got.en) later.push(() => { const f = new URL(`../src/data/learn/${s}.json`, import.meta.url), t = readFileSync(f, 'utf8'), d = JSON.parse(t); d.predict.forEach((q, i) => { q.seen = { zh: got.zh[i], en: got.en[i] } }); writeFileSync(f, JSON.stringify(d, null, 1) + (t.endsWith('\n') ? '\n' : '')) })
  })); later.forEach(f => f()) // 全部跑完才寫檔，免得開發伺服器重載打斷其他館
  await b.close(); console.log(bad ? `未通過 ${bad} 項` : '預測題全部通過'); process.exit(bad ? 1 : 0)
}
