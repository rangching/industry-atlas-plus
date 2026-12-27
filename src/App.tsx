import { Suspense, lazy, useEffect, useRef } from 'react'
import { PAVILIONS, entryOf } from './data/pavilions/registry'
import { Link, go, usePath } from './router'
import { usePrefs, useT } from './store'
import { Sheet } from './features/Company'
import { Search } from './features/Search'
import { Catch } from './features/Catch'
import Home from './features/Home'
const PavilionPage = lazy(() => import('./features/PavilionPage')), Compare = lazy(() => import('./features/Compare')), MapPage = lazy(() => import('./features/MapPage')), LearnPage = lazy(() => import('./features/LearnPage')), Worksheet = lazy(() => import('./features/Worksheet'))

export default function App() {
  const path = usePath(), { t, b, lang } = useT(), p = usePrefs(), slug = path.match(/^\/industry\/([\w-]+)$/)?.[1], ws = path.match(/^\/worksheet\/([\w-]+)$/)?.[1], e = slug || ws ? entryOf((slug ?? ws)!) : undefined
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => { if (menu.current?.matches(':popover-open')) menu.current.hidePopover() }, [path])
  useEffect(() => { const l = new URLSearchParams(location.search).get('lang'); if (l === 'en' || l === 'zh') p.setLang(l) }, []) // 分享連結可指定語言：?lang=en
  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-Hant-TW' : 'en'; document.documentElement.dataset.theme = p.theme }, [lang, p.theme])
  useEffect(() => { document.title = (e ? b(e.name) + (ws ? t('學習單', ' worksheet') : '') + ' | ' : path === '/learn' ? t('怎麼學 | ', 'Learn | ') : path === '/compare' ? t('公司比較 | ', 'Compare | ') : path === '/map' ? t('產業地圖 | ', 'Map | ') : '') + t('產業解剖館 Plus', 'Industry Atlas Plus') }, [path, lang])
  return <><a className="skip" href="#main">{t('跳到內容', 'Skip to content')}</a>
    <header className="bar"><Link to="/" className="brand">{t('產業解剖館 Plus', 'Industry Atlas Plus')}</Link>
      <select className="pav-pick" aria-label={t('選擇產業館', 'Choose a pavilion')} value={slug && e ? slug : ''} onChange={x => x.target.value && go('/industry/' + x.target.value)}><option value="" disabled>{t('產業館', 'Pavilions')}</option>{PAVILIONS.map(x => <option key={x.slug} value={x.slug} disabled={!x.ready}>{b(x.name)}{x.ready ? '' : t('（製作中）', ' (in progress)')}</option>)}</select>
      <nav aria-label={t('主選單', 'Main')}><Link to="/learn" current={path === '/learn'}>{t('怎麼學', 'Learn')}</Link><Link to="/map" current={path === '/map'}>{t('地圖', 'Map')}</Link><Link to="/compare" current={path === '/compare'}>{t('比較', 'Compare')}{p.compare.length > 0 && <span className="n">{p.compare.length}</span>}</Link></nav><Catch fallback={null}><Search /></Catch>
      <button type="button" className="ico" onClick={() => p.setLang(lang === 'zh' ? 'en' : 'zh')} aria-label={t('Switch to English', '切換為中文')}>{t('EN', '中')}</button>
      <button type="button" className="ico menu-btn" popoverTarget="menu" aria-label={t('選單', 'Menu')}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5.5h14M3 10h14M3 14.5h14" /></svg></button>
      <div id="menu" popover="auto" ref={menu} className="menu"><Link to="/">{t('首頁', 'Home')}</Link><Link to="/learn">{t('怎麼學、學習單', 'Learn and worksheets')}</Link><Link to="/map">{t('地圖', 'Map')}</Link><Link to="/compare">{t('比較與收藏', 'Compare and saved')}</Link><button type="button" onClick={() => p.setTheme(p.theme === 'dark' ? 'light' : 'dark')}>{p.theme === 'dark' ? t('切換為淺色', 'Light mode') : t('切換為深色', 'Dark mode')}</button></div>
      <button type="button" className="ico theme" onClick={() => p.setTheme(p.theme === 'dark' ? 'light' : 'dark')} aria-label={p.theme === 'dark' ? t('切換為淺色', 'Light mode') : t('切換為深色', 'Dark mode')}><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="M10 3a7 7 0 0 1 0 14z" className="f" /></svg></button></header>
    <div id="main"><Catch key={path}><Suspense fallback={<main className="page"><p className="wait">{t('載入中', 'Loading')}</p></main>}>
      {path === '/' ? <Home /> : e?.ready ? ws ? <Worksheet key={'w' + e.slug} entry={e} /> : <PavilionPage key={e.slug} entry={e} /> : path === '/learn' ? <LearnPage /> : path === '/compare' ? <Compare /> : path === '/map' ? <MapPage /> : <main className="page"><h1>{e ? t(`${e.name.zh}館還在製作`, `${e.name.en} is still being built`) : t('找不到這一頁', 'Page not found')}</h1><p><Link to="/">{t('回首頁選其他產業館', 'Back to all pavilions')}</Link></p></main>}</Suspense></Catch></div>
    <footer className="foot"><p className="row"><Link to="/">{t('首頁', 'Home')}</Link><Link to="/learn">{t('怎麼學、學習單', 'Learn and worksheets')}</Link><Link to="/map">{t('地圖', 'Map')}</Link><Link to="/compare">{t('比較與收藏', 'Compare and saved')}</Link></p><p>{t('個人製作的教育網站，與文中公司無關。3D 模型為概念示意，非原廠圖。內容不是投資建議。', 'An independent educational site, not affiliated with any company shown. Models are conceptual, not manufacturer drawings. Not investment advice.')}</p><p>{t('內容以 AI 協助整理並附來源，發現錯誤請到', 'Content was prepared with AI help and cites sources. Report errors on')} <a href="https://github.com/rangching/industry-atlas-plus/issues" target="_blank" rel="noreferrer">GitHub</a>{t(' 回報。', '.')}</p></footer><Catch fallback={null}><Sheet /></Catch></>
}
