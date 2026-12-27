/* 畫面左下角的控制：三個裝置開關、放大倍率與頂樓位移。掛在 3D 畫布外層的一般網頁元素上，可用鍵盤操作 */
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { useThree } from '@react-three/fiber'
import { useT } from '../../../store'
import { useNarrow } from '../../../features/LabFrame'
import { useSim } from './pose'

const SWITCHES = [['iso', '隔震', 'Isolation'], ['damp', '阻尼', 'Dampers'], ['tmd', '阻尼球', 'Tuned mass']] as const

function Panel() {
  const { t } = useT(), s = useSim(), narrow = useNarrow()
  // 手機：橫貼底邊、壓低高度，不蓋住模型主體
  return <div role="group" aria-label={t('耐震裝置開關', 'Seismic devices')} style={{ position: 'absolute', zIndex: 3, left: narrow ? '.3rem' : '.5rem', right: narrow ? '.3rem' : undefined, bottom: narrow ? '.2rem' : '.4rem', maxWidth: narrow ? undefined : 'min(22rem, calc(100% - 1rem))', display: 'grid', gap: narrow ? '.05rem' : '.2rem', padding: narrow ? '.2rem .3rem' : '.35rem .45rem', background: 'var(--sheet)', color: 'var(--ink)', border: '1.5px solid var(--line)', borderRadius: 8, cursor: 'default', lineHeight: narrow ? 1.25 : 1.35 }}>
    <div style={{ display: 'flex', gap: '.3rem' }}>
      {SWITCHES.map(([k, zh, en]) => <button key={k} type="button" aria-pressed={s[k]} onClick={() => useSim.setState({ [k]: !s[k] })}
        style={{ flex: '1 1 auto', minHeight: 40, padding: '0 .5rem', fontWeight: 700, fontSize: '.875rem', whiteSpace: 'nowrap', borderRadius: 6, border: `1.5px solid ${s[k] ? 'var(--enamel)' : 'var(--line)'}`, background: s[k] ? 'var(--enamel)' : 'transparent', color: s[k] ? 'var(--enamel-ink)' : 'var(--ink)' }}>
        <span aria-hidden="true">{s[k] ? '● ' : '○ '}</span>{t(zh, en)}</button>)}
    </div>
    <div style={{ fontSize: narrow ? '.75rem' : '.8125rem', fontWeight: 700 }}>
      {t(`位移放大 ${s.mag} 倍`, `Motion magnified ${s.mag}×`)}{t('　', ' · ')}{s.still ? t(`頂樓最遠偏 ${s.cm} cm`, `Roof peak offset ${s.cm} cm`) : t(`頂樓擺幅 ${s.cm} cm`, `Roof sway ${s.cm} cm`)}
    </div>
    <div style={{ fontSize: narrow ? '.66rem' : '.6875rem', color: 'var(--mute)' }}>{t('教學示意，不可作為設計或安全評估依據', 'For teaching only. Not for design or safety assessment.')}</div>
  </div>
}

export function Hud() {
  const gl = useThree(s => s.gl)
  useEffect(() => {
    const host = gl.domElement.closest('.canvas'); if (!host) return
    const el = document.createElement('div'); el.dataset.hud = ''; host.appendChild(el) // 拍靜態圖時隱藏
    const root = createRoot(el); root.render(<Panel />)
    return () => { el.remove(); setTimeout(() => root.unmount()) }
  }, [gl])
  return null
}
