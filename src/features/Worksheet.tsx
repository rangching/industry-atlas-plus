import type { ReactNode } from 'react'
import type { LearnPack, Pavilion } from '../data/schema'
import type { PavilionEntry } from '../data/pavilions/registry'
import { pubName, useAsync, useAtlas } from '../data/useData'
import { Link, go, useQuery } from '../router'
import { useT } from '../store'
import { Figure } from './Figure'

const URL_ = 'rangching.github.io/industry-atlas-plus'
/** 固定順序的打散，學生版與教師版每次都一樣 */
const mix = <T,>(a: T[]) => a.map((x, i) => [((i + 1) * 7919) % 101, x] as const).sort((p, q) => p[0] - q[0]).map(x => x[1])
export default function Worksheet({ entry }: { entry: PavilionEntry }) {
  const { t, b } = useT(), d = useAsync('pav-' + entry.slug, () => entry.load!().then(m => m.default)), pack = useAsync('learn-' + entry.slug, () => entry.learn!().then(m => m.default)), teacher = new URLSearchParams(useQuery()).get('for') === 'teacher'
  if (!d || !pack) return <main className="page"><p className="wait">{t('載入中', 'Loading')}</p></main>
  const at = '/worksheet/' + entry.slug
  return <main className="page sheetpage">
    <div className="row noprint"><div className="seg-ctl" role="group" aria-label={t('版本', 'Version')}><button type="button" aria-pressed={!teacher} onClick={() => go(at)}>{t('學生學習單', 'Student worksheet')}</button><button type="button" aria-pressed={teacher} onClick={() => go(at, '?for=teacher')}>{t('教案與解答', 'Lesson plan and answers')}</button></div>
      <button type="button" className="btn pri" onClick={() => print()}>{t('列印或存成 PDF', 'Print or save as PDF')}</button><Link to={'/industry/' + entry.slug}>{t(`回${entry.name.zh}館`, `Back to ${entry.name.en}`)}</Link></div>
    {teacher ? <Plan d={d} pack={pack} entry={entry} /> : <Student d={d} pack={pack} />}
    <p className="small">{URL_}/industry/{d.slug}　{t('學習單不收集任何資料。3D 圖為概念示意，內容不是投資建議。', 'This worksheet collects no data. Pictures are conceptual. Not investment advice.')}{entry.notice && b(entry.notice)}</p>
  </main>
}
const Lines = ({ n }: { n: number }) => <div className="lines" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} />)}</div>
const Sec = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => <section><h2>{n}. {title}</h2>{children}</section>
/** 「用自己的話解釋」的 5 個詞；學生版與教師版相同 */
const wordsOf = (d: Pavilion, pack: LearnPack) => pack.words.flatMap(w => d.glossary.find(g => g.term.zh === w) ?? [])
function Student({ d, pack }: { d: Pavilion; pack: LearnPack }) {
  const { t, b, lang } = useT(), parts = d.parts.filter(p => p.view === 'machine')
  const words = wordsOf(d, pack)
  return <article className="ws"><header><h1>{t(`${d.title.zh}學習單`, `${d.title.en}: worksheet`)}</h1><p className="who">{t('班級', 'Class')}<i />{t('座號', 'No.')}<i />{t('姓名', 'Name')}<i /></p></header>
    <p><b>{t('看完要做得到這三件事：', 'By the end you should be able to:')}</b></p><ul className="dots">{pack.goals.map((g, i) => <li key={i}>{b(g)}</li>)}</ul>
    <Sec n={1} title={t('看圖填名稱', 'Name the parts')}><Figure slug={d.slug} view="machine" parts={parts} print /><p className="bank"><b>{t('詞庫：', 'Word bank: ')}</b>{mix(parts).map(p => b(p.name)).join(t('、', ', '))}</p><ol className="blanks">{parts.map((p, i) => <li key={p.id}>{i + 1}<i /></li>)}</ol><p>{t('選一個零件，用一句話說明它為什麼不能少：', 'Pick one part and say in one sentence why the machine cannot do without it:')}</p><Lines n={2} /></Sec>
    <Sec n={2} title={t('先猜，再用實驗驗證', 'Guess, then check with the experiment')}><table className="tbl"><thead><tr><th>{t('問題', 'Question')}</th><th>{t('我猜', 'My guess')}</th><th>{t('實驗結果', 'Result')}</th></tr></thead><tbody>{pack.predict.map((p, i) => <tr key={i}><td>{b(p.q)}<ul className="choices">{p.options.map((o, k) => <li key={k}>□ {b(o)}</li>)}</ul><small>{t('實驗這樣調：', 'Change this: ')}{b(p.change)}</small></td><td /><td /></tr>)}</tbody></table><p>{t('哪一題和你猜的差最多？原因是什麼？', 'Which result surprised you most? Why did it happen?')}</p><Lines n={2} /></Sec>
    <Sec n={3} title={t('用自己的話解釋', 'Explain in your own words')}><ol className="blanks wide">{words.map((g, i) => <li key={i}><b>{b(g.term)}</b><i /></li>)}</ol></Sec>
    <Sec n={4} title={t('想一想', 'Think about it')}><ol className="qs">{pack.discuss.slice(0, 2).map((x, i) => <li key={i}>{b(x.q)}<Lines n={lang === 'en' ? 2 : 3} /></li>)}</ol></Sec>
    <Sec n={5} title={t('離開前寫一句', 'Before you leave')}><p>{t('今天最意外的一件事，以及還想知道的一件事：', 'One thing that surprised you, and one thing you still want to know:')}</p><Lines n={2} /></Sec></article>
}
function Plan({ d, pack, entry }: { d: Pavilion; pack: LearnPack; entry: PavilionEntry }) {
  const { t, b, lang } = useT(), atlas = useAtlas(), words = wordsOf(d, pack), parts = d.parts.filter(p => p.view === 'machine'), src = [...new Set([...pack.myths, ...pack.discuss].flatMap(x => x.src))].map(k => d.sources[k]).filter(Boolean), N = (k: string) => b(d.parts.find(p => p.id === k)?.name ?? { zh: '', en: '' })
  const flow: [string, string, string][] = [
    ['0–5', t('引起動機', 'Hook'), t(`唸出這句話，請學生說說自己的經驗：「${b(pack.life)}」發下學習單，先讀三個目標。`, `Read this aloud and ask for students’ own experience: “${b(pack.life)}” Hand out the worksheet and read the three goals.`)],
    ['5–17', t('一起拆開機器', 'Open the machine'), t(`投影「${b(entry.machine)}」模型，點學習步驟第 1 項「跟著導覽走一圈」，走完 ${d.tour.length} 站。每站停一下，請學生先猜功能再看說明；同時完成第 1 大題。${pack.after ? b(pack.after) : ''}`, `Project the “${b(entry.machine)}” view, choose step 1, “Take the guided tour”, and walk all ${d.tour.length} stops. Pause at each one: students guess what the part does before you show the text. Fill in section 1. ${pack.after ? b(pack.after) : ''}`)],
    ['17–30', t('先猜再驗證', 'Guess and check'), t(`切到「${b(entry.lab)}」。每題先讓全班舉手表決並寫下理由，再按「做實驗看結果」。猜錯的題最值得討論。`, `Switch to “${b(entry.lab)}”. For each question, take a vote and have students write a reason before you run it. Wrong guesses are the best ones to discuss.`)],
    ['30–40', t('討論', 'Discussion'), t('先用 3 分鐘寫第 3 大題：在頁面上點虛底線的詞看解釋，再用自己的話寫。接著兩人一組選一題「想一想」，用零件或實驗結果當證據，再請 2–3 組分享。', 'Spend 3 minutes on section 3: tap a dotted term on the page, then rewrite it in your own words. Then, in pairs, choose one “Think about it” question, use a part or a result as evidence, and hear from two or three pairs.')],
    ['40–45', t('確認理解', 'Exit check'), t('請學生寫第 5 大題；時間夠就用測驗前 5 題全班搶答。沒寫完的第 3 大題、沒討論到的「想一想」和其餘測驗題當回家作業。', 'Students write section 5. If time allows, do the first five quiz questions together. Set any unfinished section 3 terms, the other “Think about it” question and the rest of the quiz as homework.')],
  ]
  return <article className="ws"><header><h1>{t(`${d.title.zh}教案與解答`, `${d.title.en}: lesson plan and answers`)}</h1><p>{t('一節 45 分鐘。需要一台可上網的電腦與投影機；學生有平板或手機更好。國中建議用「入門」說明；高中以上可切到「進階」，並請學生查證一筆來源。', 'One 45-minute period. You need one online computer and a projector; student devices help. Use the Simple level for younger students. Older students can switch to In depth and verify one source.')}</p></header>
    <Sec n={1} title={t('學習目標', 'Learning goals')}><ul className="dots">{pack.goals.map((g, i) => <li key={i}>{b(g)}</li>)}</ul></Sec>
    <Sec n={2} title={t('課堂流程', 'Lesson flow')}><table className="tbl"><tbody>{flow.map(f => <tr key={f[0]}><th scope="row">{f[0]} {t('分', 'min')}</th><td><b>{f[1]}</b><br />{f[2]}</td></tr>)}</tbody></table></Sec>
    <Sec n={3} title={t('看圖填名稱：解答', 'Name the parts: answers')}><Figure slug={d.slug} view="machine" parts={parts} print /><ol className="ans">{parts.map((p, i) => <li key={p.id}><b>{i + 1}. {b(p.name)}</b>{t('：', ': ')}{b(pack.plain[p.id])}</li>)}</ol></Sec>
    <Sec n={4} title={t('先猜再驗證：解答', 'Guess and check: answers')}><ol className="qs">{pack.predict.map((p, i) => <li key={i}>{b(p.q)}<br /><b>{t('答：', 'Answer: ')}{b(p.options[p.answer])}</b><br />{b(p.change)}{t('：', ': ')}{b(p.seen)}<br />{b(p.why)}</li>)}</ol></Sec>
    <Sec n={5} title={t('用自己的話解釋：參考答案', 'Explain in your own words: sample answers')}><ul className="qs">{words.map((g, i) => <li key={i}><b>{b(g.term)}</b>{t('：', ': ')}{b(g.def)}</li>)}</ul></Sec>
    <Sec n={6} title={t('想一想：參考方向', 'Think about it: pointers')}><ol className="qs">{pack.discuss.map((x, i) => <li key={i}><b>{b(x.q)}</b><br />{b(x.hint)}</li>)}</ol></Sec>
    <Sec n={7} title={t('學生常有的誤解', 'Common mix-ups')}><ul className="qs">{pack.myths.map((m, i) => <li key={i}><b>{t('「', '“')}{b(m.say)}{t('」', '” ')}</b><br />{b(m.fact)}</li>)}</ul></Sec>
    <Sec n={8} title={t('測驗解答', 'Quiz key')}><ol className="qs">{d.quiz.map((q, i) => <li key={i}>{b(q.q)}<br /><b>{b(q.options[q.answer])}</b>{t('。', '. ')}{b(q.why)} <small>{t('相關零件：', 'Part: ')}{N(pack.review[i])}</small></li>)}</ol></Sec>
    <Sec n={9} title={t('資料來源', 'Sources')}><ul className="srclist">{src.map((s, i) => <li key={i}>{pubName(s, lang, atlas)}{t('，', ', ')}{s.title}{t('，', ', ')}<a href={s.url} target="_blank" rel="noreferrer">{s.url}</a></li>)}</ul><p className="small">{t('其他說明的來源列在該館頁面底部。', 'Sources for everything else are listed at the foot of the pavilion page.')}</p></Sec></article>
}
