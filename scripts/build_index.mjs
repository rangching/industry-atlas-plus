// 合併各館公司清單 → companies.json；產生「公司 → 出現位置」索引 index.json
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
const R = new URL('..', import.meta.url), J = p => JSON.parse(readFileSync(new URL(p, R)))
const tw = J('research/tw_listed.json'), all = new Map(), warn = []
const EN = { Taipei: '台北市', 'New Taipei': '新北市', Taoyuan: '桃園市', Hsinchu: '新竹市', Miaoli: '苗栗縣', Taichung: '台中市', Changhua: '彰化縣', Nantou: '南投縣', Yunlin: '雲林縣', Chiayi: '嘉義市', Tainan: '台南市', Kaohsiung: '高雄市', Pingtung: '屏東縣', Yilan: '宜蘭縣', Hualien: '花蓮縣', Taitung: '台東縣', Keelung: '基隆市', Penghu: '澎湖縣' }
// 官方清單地址被截斷，改用公司官網完整地址：精剛 https://www.s-tech.com.tw/（台南市柳營區工一路15號，2026-12-27 查證）
const FIX = { 1584: '台南市', 3023: '苗栗縣', 3708: '南投縣', 4721: '桃園市' } // 信邦（苗栗市）、上緯（南投市）的地址沒寫縣；美琪瑪的地址是英文寫法
function county(id) {
  if (FIX[id]) return FIX[id]
  const a = (tw[id]?.[2] ?? '').replace(/臺/g, '台').replace(/巿/g, '市').replace(/^北市/, '台北市'); if (!a) return null
  const zh = a.match(/(台北市|新北市|桃園市|新竹市|新竹縣|苗栗縣|台中市|彰化縣|南投縣|雲林縣|嘉義市|嘉義縣|台南市|高雄市|屏東縣|宜蘭縣|花蓮縣|台東縣|基隆市|澎湖縣|金門縣|連江縣)/); if (zh) return zh[1]
  if (/^(新竹科學|新竹科學工業)?園區|新竹科學/.test(a)) return /竹南|苗栗/.test(a) ? '苗栗縣' : '新竹市'
  if (/Hsin-?Chu/i.test(a) && /Science/i.test(a)) return "新竹市"
  if (/Hsinchu County|Zhubei|Jhubei|Hukou|Baoshan|Zhudong|Xinpu|Qionglin/i.test(a)) return '新竹縣'
  if (/Chiayi County/i.test(a)) return '嘉義縣'
  if (/Tao ?Yuan/i.test(a)) return '桃園市'
  for (const k of ['New Taipei', ...Object.keys(EN)]) if (new RegExp(k, 'i').test(a)) return EN[k]
  return null
}
const slugs = readdirSync(new URL('src/data/pavilions', R)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5))
const index = {}
for (const s of slugs) {
  for (const c of J(`research/${s}/companies.json`)) { const o = all.get(c.id); if (o && o.name.en !== c.name.en) warn.push(`${c.id} 英文名不一致：${o.name.en}／${c.name.en}`); if (!o) all.set(c.id, c) }
  const d = J(`src/data/pavilions/${s}.json`)
  for (const l of d.layers) for (const g of l.segments) for (const c of g.companies) (index[c.id] ??= []).push({ slug: s, layer: l.id, segment: g.id, layerName: l.name, segmentName: g.name, role: c.role, src: c.src.map(k => d.sources[k]).filter(Boolean).map(({ title, publisher, url, checked }) => ({ title, publisher, url, checked })) })
}
const out = [...all.values()].filter(c => index[c.id]).map(c => { const o = { ...c, ticker: c.market === 'PRIVATE' ? '' : c.ticker ?? '', county: ['TWSE', 'TPEX'].includes(c.market) ? county(c.id) : null }; if (o.county === null && ['TWSE', 'TPEX'].includes(c.market)) warn.push(`${c.id} ${c.name.zh} 無縣市：${tw[c.id]?.[2]}`); return o })
writeFileSync(new URL('src/data/companies.json', R), JSON.stringify(out)); writeFileSync(new URL('src/data/index.json', R), JSON.stringify(index))
// 來源單位英文名（英文介面用）：機構對照表 → 名稱裡的英文 → 公司英文名；都沒有就由畫面顯示網域
const ORG = { 中華電線電纜: 'China Wire & Cable', 聯合光纖通信: 'UFOC', 中央社: 'Central News Agency', '中央社／PChome 新聞': 'Central News Agency', 經濟日報: 'Economic Daily News', 工商時報: 'Commercial Times', 時報資訊: 'China Times Information', 旺得富理財網: 'Wantrich (Commercial Times)', 自由財經: 'Liberty Times Business', 鉅亨網: 'cnYES', 科技新報: 'TechNews', 數位時代: 'Business Next', 聯合新聞網: 'United Daily News', 公開資訊觀測站: 'Market Observation Post System (MOPS)', 全國法規資料庫: 'Laws and Regulations Database, Ministry of Justice', 農業部: 'Ministry of Agriculture', 交通部民用航空局: 'Civil Aviation Administration', 行政院: 'Executive Yuan', 衛生福利部食品藥物管理署: 'Taiwan Food and Drug Administration', 衛生福利部資訊處: 'Ministry of Health and Welfare', 衛生福利部: 'Ministry of Health and Welfare', 經濟部統計處: 'Department of Statistics, Ministry of Economic Affairs', 經濟部: 'Ministry of Economic Affairs', 國研院國網中心: 'National Center for High-performance Computing', 臺灣證券交易所: 'Taiwan Stock Exchange', 上海證券交易所: 'Shanghai Stock Exchange', 台灣電力公司: 'Taiwan Power Company', 中華民國對外貿易發展協會: 'TAITRA', 臺灣生技醫療器材工業同業公會: 'Taiwan Biotech and Medical Device Industry Association', 日本規格協会: 'Japanese Standards Association', 鴻海研究院: 'Hon Hai Research Institute', 電信技術中心: 'Telecom Technology Center', 中華航空: 'China Airlines', 富田電機: 'Fukuta Electric', 南亞電路板: 'Nan Ya PCB', 中國鋼鐵: 'China Steel', 第一伸銅: 'First Copper Technology', 士林電機: 'Shihlin Electric', 大園汽電共生: 'Ta-Yuan Cogeneration', 台灣汽電共生: 'Taiwan Cogeneration', 台灣晶技: 'TXC', 英特磊: 'IntelliEPI', 合勤投控: 'Unizyx Holding', 亞洲光學: 'Asia Optical', 台達: 'Delta Electronics', 台灣神隆: 'ScinoPharm Taiwan', 明基三豐: 'BenQ Medical Technology' }
const brand = u => { try { return new URL(u).hostname.split('.').filter(x => !/^(www|ir|en|tw|com|net|org)$/.test(x))[0] ?? '' } catch { return '' } } // 公司官網的主要字串，例如 honhai
const pubs = {}, short = [...all.values()].map(c => [c.name.zh.replace(/-KY|\*|（.*?）/g, ''), c.name.en, c.url]).filter(c => c[0].length > 1).sort((a, b) => b[0].length - a[0].length)
for (const f of [...slugs.map(s => `src/data/pavilions/${s}.json`), 'src/data/biomedical/extra.json']) for (const { publisher: p, url: u } of Object.values(J(f).sources)) {
  if (!/[\u4e00-\u9fff]/.test(p) || pubs[p]) continue
  const org = Object.keys(ORG).sort((a, b) => b.length - a.length).find(k => p.startsWith(k)), co = short.find(c => p.replace(/^台積公司/, '台積電').startsWith(c[0])), lat = p.replace(/（.*?）/g, '').match(/[A-Za-z][A-Za-z0-9 .&'-]{2,}/)?.[0].trim()
  const en = org ? ORG[org] : lat ?? co?.[1]; if (en) pubs[p] = en
  if (en && !org && !lat && /^[\u4e00-\u9fff]/.test(p.replace(/^台積公司/, '台積電').slice(co[0].length)) && !new URL(u).hostname.includes(brand(co[2]))) warn.push(`來源單位「${p}」的網域和 ${en} 的官網不同，請確認不是同名公司`)
}
writeFileSync(new URL('src/data/publishers.json', R), JSON.stringify(pubs))
writeFileSync(new URL('src/data/parts.json', R), JSON.stringify(slugs.flatMap(s => J(`src/data/pavilions/${s}.json`).parts.map(p => [s, p.view, p.id, p.name.zh, p.name.en])))) // 搜尋零件用
console.log(`${slugs.length} 館、${out.length} 家公司`); warn.forEach(w => console.log('注意', w))
