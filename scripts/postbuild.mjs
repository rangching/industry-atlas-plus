// 為每個路由輸出實體 HTML，直接開網址與分享預覽都正常
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const D = new URL('../dist/', import.meta.url), html = readFileSync(new URL('index.html', D), 'utf8')
const reg = readFileSync(new URL('../src/data/pavilions/registry.ts', import.meta.url), 'utf8')
const items = [...reg.matchAll(/slug: '([\w-]+)', ready: (true|false), name: b\('([^']+)'/g)].filter(m => m[2] === 'true')
const SITE = 'https://rangching.github.io/industry-atlas-plus/'
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const page = (p, title, desc) => { const u = new URL(p, D); mkdirSync(u, { recursive: true }); writeFileSync(new URL('index.html', u), html.replace(/<title>.*?<\/title>/, `<title>${esc(title)}</title>`).replace(/(name="description" content=")[^"]*/, `$1${esc(desc)}`).replace(/(og:title" content=")[^"]*/, `$1${esc(title)}`).replace(/(og:description" content=")[^"]*/, `$1${esc(desc)}`).replace('</head>', `<link rel="canonical" href="${SITE}${p}"></head>`)) }
for (const [, slug, , name] of items) { const d = JSON.parse(readFileSync(new URL(`../src/data/pavilions/${slug}.json`, import.meta.url))); page(`industry/${slug}/`, `${name}產業館 | 產業解剖館 Plus`, d.tagline.zh); page(`worksheet/${slug}/`, `${name}學習單與教案 | 產業解剖館 Plus`, `可列印的${name}學習單、45 分鐘教案與解答。`) }
page('learn/', '怎麼學 | 產業解剖館 Plus', `跨館學習路徑、學習進度，以及 ${items.length} 館可列印的學習單與教案。`)
page('map/', '產業地圖 | 產業解剖館 Plus', '台灣上市櫃公司總公司所在縣市。'); page('compare/', '公司比較 | 產業解剖館 Plus', '最多四家公司並排比較。')
writeFileSync(new URL('404.html', D), html); writeFileSync(new URL('.nojekyll', D), '')
writeFileSync(new URL('sitemap.xml', D), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', 'learn/', 'map/', 'compare/', ...items.flatMap(m => [`industry/${m[1]}/`, `worksheet/${m[1]}/`])].map(p => `<url><loc>${SITE}${p}</loc></url>`).join('')}</urlset>`)
console.log('輸出', items.length, '館頁面')
