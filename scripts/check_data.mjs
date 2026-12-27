// 資料檢查：結構、斷鏈、雙語、來源、台股代號與簡稱、教學包與學習路徑。--links 另外檢查來源網址
import { existsSync, readFileSync, readdirSync } from 'node:fs'
const R = new URL('..', import.meta.url), J = p => JSON.parse(readFileSync(new URL(p, R)))
const tw = J('research/tw_listed.json'), only = process.argv.slice(2).filter(a => !a.startsWith('-')), bad = [], note = [], urls = new Map()
const slugs = only.length ? only : readdirSync(new URL('src/data/pavilions', R)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5))
const CN = /(信息|軟件|硬件|芯片|數據庫|網絡|視頻|質量控制|默認|智能手機|服務器|激光|納米|硅|內存|攝像|打印|屏幕|激活|優化方案|集成電路|用戶|程序|程序員|運營|項目|信號|晶體管|半導體激光)/
// 英文一律美式拼法；中文不可殘留在英文欄
const UK = /\b(fibre\w*|centre\w*|aluminium|colour\w*|analys(?:e|ed|es|ing)|programmes?|(?:kilo|centi|milli|micro|nano|square |cubic )?met(?:re)s?|lit(?:re)s?|vapour\w*|moulds?|moulding|moulded|grey|licence\w*|magneti[s]e\w*|minimis\w*|optimis\w*|organis\w*|utilis\w*|stabilis\w*|polaris\w*|ionis\w*|crystallis\w*|specialis\w*|summaris\w*|recognis\w*|labelled|modelling|travelling|tyres?|defence|favour\w*|behaviour\w*|neighbour\w*|catalogue|sulphur|draught|kerb|artefacts?|ageing|manoeuv\w*)\b/i
const ABS = /(完全|絕對|一定|永遠|所有.{0,6}都|只有.{0,8}才|毫無)/
const HYPE = /(目標價|買進|賣出|看好|看漲|受惠|強勢股|飆股|undervalued|buy rating|outperform)/i
for (const s of slugs) {
  const e = m => bad.push(`${s}：${m}`), d = J(`src/data/pavilions/${s}.json`), cs = new Map(J(`research/${s}/companies.json`).map(c => [c.id, c]))
  const used = new Set(), bi = (x, w) => { if (!x?.zh?.trim() || !x?.en?.trim()) e(`${w} 缺雙語`); else { if (/[\u4e00-\u9fff]/.test(x.en)) e(`${w} 英文欄有中文：${x.en.slice(0, 40)}`); if (UK.test(x.en)) e(`${w} 英文請用美式拼法：${x.en.match(UK)[0]}`); if (/\d ?C\b(?!-)|\d°C/.test(x.en) && /\d(°C| C\b)/.test(x.en)) note.push(`${s}：${w} 溫度寫法 ${x.en.match(/\S*\d(?:°C| C\b)/)?.[0]}`); if (CN.test(x.zh)) note.push(`${s}：${w} 用語 ${x.zh.match(CN)[0]}`); if (HYPE.test(x.zh + x.en)) e(`${w} 有投資判斷語氣：${(x.zh + x.en).match(HYPE)[0]}`); if (/[\u4e00-\u9fff][,;:?!][\u4e00-\u9fff]/.test(x.zh)) note.push(`${s}：${w} 半形標點`) } }
  const src = (a, w) => { if (!a?.length) e(`${w} 無來源`); a?.forEach(k => { used.add(k); if (!d.sources[k]) e(`${w} 來源 ${k} 不存在`) }) }
  for (const k of ['title', 'tagline', 'intro']) bi(d[k], k)
  const layers = new Set(d.layers.map(l => l.id)), segs = new Set(), placed = new Set()
  for (const l of d.layers) { bi(l.name, l.id); bi(l.summary, l.id); for (const g of l.segments) { if (segs.has(g.id)) e(`segment ${g.id} 重複`); segs.add(g.id); bi(g.name, g.id); bi(g.note, g.id); if (!g.companies.length) e(`${g.id} 沒有公司`); const ids = g.companies.map(c => c.id); if (new Set(ids).size !== ids.length) e(`${g.id} 公司重複`); for (const c of g.companies) { placed.add(c.id); if (!cs.has(c.id)) e(`公司 ${c.id} 不在清單`); bi(c.role, `${g.id}/${c.id}`); src(c.src, `${g.id}/${c.id}`) } } }
  for (const c of cs.values()) {
    if (!c.name?.zh || !c.name?.en) e(`${c.id} 名稱缺雙語`); if (!/^https?:\/\//.test(c.url)) e(`${c.id} 無官網`); if (!placed.has(c.id)) note.push(`${s}：${c.id} 未使用`)
    if (['TWSE', 'TPEX', 'ESB'].includes(c.market)) { const r = tw[c.id]; if (!r) e(`台股 ${c.id} 不在官方清單`); else { if (r[0] !== c.market) e(`${c.id} 市場應為 ${r[0]}`); if (r[1].replace(/\*|-KY|臺/g, '') !== c.name.zh.replace(/\*|-KY|臺/g, '')) e(`${c.id} 簡稱應為 ${r[1]}（現為 ${c.name.zh}）`) } }
  }
  const pid = new Set(d.parts.map(p => p.id))
  for (const p of d.parts) { for (const k of ['name', 'what', 'why']) bi(p[k], p.id); if (!layers.has(p.layer)) e(`${p.id} 產業層 ${p.layer} 不存在`); if (!p.segments.length) e(`${p.id} 無 segment`); p.segments.forEach(x => segs.has(x) || e(`${p.id} segment ${x} 不存在`)); if (!p.facts.length) e(`${p.id} 無 fact`); p.facts.forEach(f => { bi(f.label, p.id); bi(f.value, p.id); src(f.src, p.id) }) }
  for (const t of d.tour) { if (!pid.has(t.part)) e(`導覽 ${t.part} 不存在`); bi(t.text, 'tour') }
  if (d.tour.length < 6 || d.tour.length > 10) e('導覽站數不符')
  if (d.quiz.length !== 10) e(`測驗 ${d.quiz.length} 題`); d.quiz.forEach((q, i) => { bi(q.q, 'q' + i); bi(q.why, 'q' + i); if (q.options.length !== 4 || !(q.answer in q.options)) e(`q${i} 選項`); q.options.forEach(o => bi(o, 'q' + i)) })
  const longest = d.quiz.filter(q => q.options.every((o, i) => i === q.answer || o.zh.length + 3 < q.options[q.answer].zh.length)).length; if (longest > 2) note.push(`${s}：${longest} 題正解明顯最長，容易猜`)
  d.glossary.forEach(g => { bi(g.term, 'gloss'); bi(g.def, 'gloss') }); d.observe.forEach(o => { bi(o.title, 'obs'); bi(o.text, 'obs'); src(o.src, 'obs') })
  d.quiz.forEach((q, i) => { for (const l of ['zh', 'en']) { const n = q.options.map(o => l === 'zh' ? o.zh.length : o.en.split(' ').length), gap = Math.max(...n) - Math.min(...n); if (gap > (l === 'zh' ? 5 : 5)) note.push(`${s}：第 ${i + 1} 題選項長度差 ${gap}（${l}）`) } q.options.forEach((o, k) => k !== q.answer && ABS.test(o.zh) && note.push(`${s}：第 ${i + 1} 題錯誤選項有絕對語氣「${o.zh.match(ABS)[0]}」`)) })
  const terms = new Map(); d.glossary.forEach(g => { for (const x of [g.term.zh, ...(g.alias ?? [])]) { if (x.length < 2) e(`術語別名太短 ${x}`); if (terms.has(x) && terms.get(x) !== g) note.push(`${s}：術語 ${x} 重複`); terms.set(x, g) } })
  const like = d.parts.flatMap(p => p.facts).filter(f => f.like); like.forEach(f => bi(f.like, 'like')); if (like.length < 4) e(`生活換算只有 ${like.length} 筆`)
  { // 教學包
    const L = J(`src/data/learn/${s}.json`), lab = readFileSync(new URL(`src/three/pavilions/${s}/Lab.tsx`, R), 'utf8'), keys = [...lab.matchAll(/useLab(?:<[^>]*>)?\('([\w]+)'/g)].map(m => m[1])
    bi(L.life, 'life'); for (const [k, n] of [['goals', 3], ['recap', 3], ['predict', 3], ['review', 10], ['words', 5]]) if (L[k]?.length !== n) e(`教學包 ${k} 應為 ${n} 筆`)
    L.goals.forEach(x => bi(x, 'goals')); L.recap.forEach(x => bi(x, 'recap'))
    for (const p of d.parts) if (!L.plain[p.id]) e(`教學包缺 ${p.id} 入門說明`); else { bi(L.plain[p.id], 'plain/' + p.id); if (L.plain[p.id].zh.length > 95) note.push(`${s}：plain/${p.id} ${L.plain[p.id].zh.length} 字，偏長`) }
    Object.keys(L.plain).forEach(k => pid.has(k) || e(`教學包零件 ${k} 不存在`)); L.words?.forEach(w => d.glossary.some(g => g.term.zh === w) || e(`學習單的詞「${w}」不在術語表`)); L.review.forEach(k => pid.has(k) || e(`回看零件 ${k} 不存在`)); if (!(L.basic?.length >= 1 && L.basic.length <= 4)) e('教學包 basic 應為 1–4 個')
    L.predict.forEach((q, i) => { bi(q.q, 'predict'); bi(q.why, 'predict'); bi(q.change, 'predict'); bi(q.seen, 'predict seen'); q.options.forEach(o => bi(o, 'predict')); if (q.options.length !== 3 || !(q.answer in q.options)) e(`預測第 ${i + 1} 題選項`); for (const k of ['from', 'to']) if (Object.keys(q[k]).sort().join() !== [...keys].sort().join()) e(`預測第 ${i + 1} 題 ${k} 的鍵應為 ${keys}`); if (!keys.some(k => q.from[k] !== q.to[k])) e(`預測第 ${i + 1} 題前後相同`); if (!(q.expect?.[0] < q.expect?.[1])) e(`預測第 ${i + 1} 題 expect`) })
    if (!(L.myths.length >= 2 && L.discuss.length >= 2)) e('教學包 myths、discuss 至少各 2 則'); L.myths.forEach(m => { bi(m.say, 'myths'); bi(m.fact, 'myths'); src(m.src, 'myths') }); L.discuss.forEach(m => { bi(m.q, 'discuss'); bi(m.hint, 'discuss'); src(m.src, 'discuss') })
    const fig = J('src/data/figures.json')[s]; for (const v of ['machine', 'campus']) if (!fig?.[v] || !existsSync(new URL(`public/figures/${s}-${v}.webp`, R))) e(`缺靜態圖 ${v}`)
  }
  for (const [k, v] of Object.entries(d.sources)) { if (!used.has(k)) e(`來源 ${k} 未使用`); if (!/^https:\/\/|^http:\/\//.test(v.url) || !v.title || !v.publisher || !v.checked) e(`來源 ${k} 欄位不全`); if (/learninvest\.co/.test(v.url)) e(`來源 ${k} 不可用參考站`); urls.set(v.url, s) }
  const vis = new URL(`src/three/pavilions/${s}/`, R)
  try { const read = fs => fs.map(f => readFileSync(new URL(f, vis), 'utf8')).join('\n'), code = [read(readdirSync(vis).filter(f => f.endsWith('.tsx') && !['Campus.tsx', 'Lab.tsx'].includes(f))), read(['Campus.tsx'])]; /* 主機可拆成多檔 */ d.parts.forEach(p => { if (!new RegExp(`id="${p.id}"|id='${p.id}'`).test(code[p.view === 'machine' ? 0 : 1])) e(`3D 缺零件 ${p.id}（${p.view}）`) }); code.forEach(c => { for (const m of c.matchAll(/<Part id="([\w-]+)"/g)) if (!pid.has(m[1])) e(`3D 零件 ${m[1]} 沒有解說`) }) } catch { note.push(`${s}：3D 尚未完成`) }
  const tws = [...cs.values()].filter(c => ['TWSE', 'TPEX', 'ESB'].includes(c.market)).length
  console.log(`${s}：${d.layers.length} 層、${segs.size} 段、${placed.size} 家（台股 ${tws}）、${d.parts.length} 零件、${Object.keys(d.sources).length} 來源`)
}
if (!only.length) { // 跨館學習路徑
  const cache = {}, P = J('src/data/paths.json'), ids = new Set()
  for (const p of P) { if (ids.has(p.id)) bad.push(`路徑 ${p.id} 重複`); ids.add(p.id); if (!p.title?.zh || !p.title?.en || !p.question?.zh || !p.question?.en) bad.push(`路徑 ${p.id} 缺雙語`); if (new Set(p.stops.map(x => x.slug)).size < 2) bad.push(`路徑 ${p.id} 沒有跨館`); p.stops.forEach((x, i) => { const d = cache[x.slug] ??= J(`src/data/pavilions/${x.slug}.json`); if (!d.parts.some(q => q.id === x.part && q.view === x.view)) bad.push(`路徑 ${p.id} 第 ${i + 1} 站零件 ${x.slug}/${x.part} 不存在`); if (!x.text?.zh || !x.text?.en || UK.test(x.text.en) || /[\u4e00-\u9fff]/.test(x.text.en)) bad.push(`路徑 ${p.id} 第 ${i + 1} 站文字`) }) }
  console.log(`學習路徑 ${P.length} 條、${P.reduce((a, p) => a + p.stops.length, 0)} 站`)
}
if (process.argv.includes('--links')) { // --part=1/3 可分批同時跑。逾時或 5xx 最多試三次；403 等防機器人頁列為需人工確認，不當作失效
  for (const v of slugs.includes('biomedical') ? Object.values(J('src/data/biomedical/extra.json').sources) : []) urls.set(v.url, 'biomedical')
  const [k0, n0] = (process.argv.find(a => a.startsWith('--part='))?.slice(7) ?? '1/1').split('/').map(Number), list = [...urls.keys()].filter((_, x) => x % n0 === k0 - 1), dead = [], odd = {}; let i = 0
  const get = async u => { for (let n = 1; ; n++) { try { const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(6000 + n * 4000), headers: { 'user-agent': 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/140 Safari/537.36', accept: 'text/html,*/*' } }); r.body?.cancel(); if (r.status < 500 || n === 3) return String(r.status) } catch (x) { if (n === 3) return x.name === 'TimeoutError' ? '逾時' : x.cause?.code ?? x.name } } }
  await Promise.all(Array.from({ length: 16 }, async () => { while (i < list.length) { const u = list[i++], r = await get(u); if (r === '404' || r === '410') dead.push(`${urls.get(u)} ${r} ${u}`); else if (!/^[23]/.test(r)) (odd[r] ??= []).push(`${urls.get(u)} ${u}`) } }))
  if (Object.values(odd).flat().length > list.length * .3) note.push('超過三成連不上，多半是本機網路不通，這次結果不可用，請稍後重跑')
  dead.forEach(x => bad.push('失效連結 ' + x)); for (const [k, v] of Object.entries(odd)) v.forEach(x => note.push(`待人工確認 ${k} ${x}`)); console.log(`連結 ${list.length} 條，失效 ${dead.length}，待人工確認 ${Object.values(odd).flat().length}（${Object.entries(odd).map(([k, v]) => `${k}×${v.length}`).join('、')}）`)
}
note.forEach(n => console.log('注意', n)); bad.forEach(b => console.log('錯誤', b)); console.log(bad.length ? `未通過：${bad.length} 項` : '資料檢查通過'); process.exit(bad.length ? 1 : 0)
