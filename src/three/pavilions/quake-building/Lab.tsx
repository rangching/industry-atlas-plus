/* 共振與隔震：地面搖的節奏和建築自己的節奏有多接近，決定樓上放大多少。教學示意。 */
import { useEffect, useRef } from 'react'
import { Choice, LabFrame, Readout, Slider, useLab, useNarrow } from '../../../features/LabFrame'
import { useT } from '../../../store'
import { solve, transmit, type Iso } from './resonance'

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
/** 圖上的地面搖幅（像素）與樓層 */
const A = 4, N = 6, FH = 33, W = 84, CX = 165, GY = 268
const fixed = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: v < .1 ? 3 : 2, maximumFractionDigits: v < .1 ? 3 : 2 })

type Sol = ReturnType<typeof solve>
/** 左圖：地面與建築一起即時搖晃；減少動態時停在樓頂偏最遠的瞬間，和虛線原位對照 */
function Shake({ s, tg, still }: { s: Sol; tg: number; still: boolean }) {
  const ground = useRef<SVGGElement>(null), cols = useRef<(SVGPolylineElement | null)[]>([]), floors = useRef<(SVGLineElement | null)[]>([]), pads = useRef<(SVGPathElement | null)[]>([]), phase = useRef(0)
  const isoH = s.on ? 18 : 0, base = GY - isoH
  useEffect(() => {
    const draw = (ph: number) => {
      const g = A * Math.sin(ph), u = A * s.rel * Math.sin(ph - s.phase)
      // 樓層位置：先是隔震層的變形，再加上部結構（第一振型形狀）
      const x = range(N + 1).map(i => g + u * (s.share + (1 - s.share) * Math.sin(Math.PI * i / (2 * N))))
      ground.current!.setAttribute('transform', `translate(${g} 0)`)
      cols.current.forEach((el, k) => el?.setAttribute('points', x.map((dx, i) => `${CX + (k - 1) * W / 2 + dx},${base - i * FH}`).join(' ')))
      floors.current.forEach((el, i) => { el?.setAttribute('x1', String(CX - W / 2 - 4 + x[i])); el?.setAttribute('x2', String(CX + W / 2 + 4 + x[i])) })
      pads.current.forEach((el, k) => { const px = CX + (k ? 1 : -1) * 28; el?.setAttribute('d', `M${px - 13 + g} ${GY} L${px - 13 + x[0]} ${base + 2} H${px + 13 + x[0]} L${px + 13 + g} ${GY} Z`) })
    }
    if (still) { draw(Math.PI / 2 - Math.atan2(-s.rel * Math.sin(s.phase), 1 + s.rel * Math.cos(s.phase))); return }
    let id = 0, last = performance.now()
    const loop = (now: number) => { phase.current += Math.min(.1, (now - last) / 1000) * 2 * Math.PI / tg; last = now; draw(phase.current); id = requestAnimationFrame(loop) }
    draw(phase.current); id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [s.rel, s.phase, s.share, s.on, tg, still, base])
  return <g>
    {/* 虛線：沒有地震時的原位 */}
    <g style={{ fill: 'none', stroke: 'var(--mute)' }} strokeWidth="1" strokeDasharray="4 4" opacity=".75">
      <rect x={CX - W / 2} y={base - N * FH} width={W} height={N * FH} /><line x1={CX} x2={CX} y1={base - N * FH - 8} y2={GY + 26} />
    </g>
    <g ref={ground}>
      <rect x={CX - 100} y={GY} width="200" height="16" className="svg-wafer" style={{ stroke: 'var(--ink)' }} />
      {range(13).map(i => <line key={i} x1={CX - 96 + i * 16} x2={CX - 104 + i * 16} y1={GY + 16} y2={GY + 26} style={{ stroke: 'var(--mute)' }} strokeWidth="1.5" />)}
    </g>
    {s.on && [0, 1].map(k => <path key={k} ref={el => { pads.current[k] = el }} style={{ fill: 'var(--ink)' }} />)}
    {range(3).map(k => <polyline key={k} ref={el => { cols.current[k] = el }} style={{ fill: 'none', stroke: 'var(--enamel)' }} strokeWidth="4" strokeLinejoin="round" />)}
    {range(N + 1).map(i => <line key={i} ref={el => { floors.current[i] = el }} y1={base - i * FH} y2={base - i * FH} style={{ stroke: i === N ? 'var(--cut)' : 'var(--ink)' }} strokeWidth={i === N || i === 0 ? 6 : 4} strokeLinecap="round" />)}
  </g>
}

/** 右圖：週期比對放大倍率（兩軸都是對數尺度） */
function Curve({ s, x0, x1, y0, y1, hold, xLabel, peak, same, less }: { s: Sol; x0: number; x1: number; y0: number; y1: number; hold: string; xLabel: string; peak: string; same: string; less: string }) {
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  const X = (r: number) => x0 + (x1 - x0) * Math.log10(clamp(r, .1, 20) / .1) / Math.log10(200)
  const Y = (v: number) => y1 - (y1 - y0) * Math.log10(clamp(v, .02, 30) / .02) / Math.log10(1500)
  const pts = range(161).map(i => .1 * 200 ** (i / 160)).filter(r => transmit(r, s.zeta) >= .02).map(r => `${X(r).toFixed(1)},${Y(transmit(r, s.zeta)).toFixed(1)}`).join(' ') // 低於縱軸下限就不畫
  const px = X(s.r), py = Y(s.amp), left = px > (x0 + x1) / 2
  return <g>
    <line x1={x0} x2={x1} y1={y1} y2={y1} className="svg-axis" /><line x1={x0} x2={x0} y1={y0} y2={y1} className="svg-axis" />
    {[.1, 1, 10].map(v => <g key={v}><line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} className="svg-axis" strokeDasharray={v === 1 ? undefined : '3 5'} /><text x={x0 - 5} y={Y(v) + 4} textAnchor="end" className="svg-t">{v}</text></g>)}
    {[.1, .3, 1, 3, 10].map(v => <text key={v} x={X(v)} y={y1 + 17} textAnchor="middle" className="svg-t">{v}</text>)}
    <line x1={X(1)} x2={X(1)} y1={y0} y2={y1} className="svg-axis" strokeDasharray="3 5" />
    <text x={(x0 + x1) / 2} y={y1 + 38} textAnchor="middle" className="svg-t">{xLabel}</text>
    <text x={x1} y={Y(1) - 5} textAnchor="end" className="svg-t">{same}</text>
    <text x={x0 + 6} y={y1 - 8} className="svg-t">{less}</text>
    <g className="after">
      <polyline points={pts} className="svg-line" />
      <text x={X(1) + 6} y={y0 + 12} className="svg-t">{peak}</text>
      <line x1={px} x2={px} y1={py} y2={y1} style={{ stroke: 'var(--cut)' }} strokeDasharray="2 3" />
      <circle cx={px} cy={py} r="6" style={{ fill: 'var(--cut)', stroke: 'var(--sheet)' }} strokeWidth="2" />
      <text x={px + (left ? -10 : 10)} y={py - 8} textAnchor={left ? 'end' : 'start'} className="svg-t" style={{ fill: 'var(--ink)', fontWeight: 700 }}>{`${fixed(s.amp)}×`}</text>
    </g>
    <text x={(x0 + x1) / 2} y={(y0 + y1) / 2} textAnchor="middle" className="svg-t qb-hold">{hold}</text>
  </g>
}

export default function Lab() {
  const { t } = useT()
  const [mass, setMass] = useLab('mass', 5000), [stiff, setStiff] = useLab('stiff', 2), [damp, setDamp] = useLab('damp', 5), [tg, setTg] = useLab('tg', 1), [iso, setIso] = useLab<Iso>('iso', 'off'), [kiso, setKiso] = useLab('kiso', 8)
  const narrow = useNarrow(), still = useNarrow('(prefers-reduced-motion: reduce)')
  const s = solve({ mass, stiff, damp, tg, iso, kiso })
  const amp = fixed(s.amp), T = s.period.toFixed(2), rel = fixed(s.rel), pctOf = s.amp < .1 ? (s.amp * 100).toFixed(1) : (s.amp * 100).toFixed(0)

  const band = s.r < .7 ? 'slow' : s.r <= 1.3 ? 'peak' : s.r <= Math.SQRT2 ? 'edge' : 'fast'
  const verdict = !s.on
    ? band === 'peak' ? t(`共振：地面搖一次 ${tg.toFixed(1)} 秒，建築自己搖一次 ${T} 秒，兩個節奏很接近，樓上加速度放大到地面的 ${amp} 倍。${damp >= 12 ? '阻尼比較高，已經壓低不少，但仍然放大。' : '阻尼越小，放大越嚴重。'}`, `Resonance: the ground swings once every ${tg.toFixed(1)} s and the building once every ${T} s. The two rhythms are close, so floor acceleration grows to ${amp}× the ground. ${damp >= 12 ? 'High damping has cut it a lot, but it is still amplified.' : 'The less damping, the worse it gets.'}`)
      : band === 'slow' ? s.r < .3 ? t(`建築比地面搖得快很多，幾乎整棟跟著地面一起動：樓上約是地面的 ${amp} 倍，樓層相對地面的變形很小。`, `The building is much quicker than the ground, so it simply rides along: floors see about ${amp}× the ground, with very little deformation.`)
        : t(`還沒到共振，但已經在放大：樓上是地面的 ${amp} 倍。地面週期再短一些、接近 ${T} 秒，就會放大更多。`, `Not at resonance yet, but already amplified: floors see ${amp}× the ground. If the ground period gets closer to ${T} s, it grows further.`)
        : band === 'edge' ? t(`剛離開共振區：樓上仍是地面的 ${amp} 倍。週期比超過 √2（約 1.41）之後，才會比地面小。`, `Just past resonance: floors still see ${amp}× the ground. Only beyond a period ratio of √2 (about 1.41) do they move less than the ground.`)
          : t(`建築的節奏比地面慢很多，樓上加速度只有地面的 ${pctOf}%；但樓層相對地面的位移仍有地面位移的 ${rel} 倍。`, `The building is much slower than the ground, so floor acceleration is only ${pctOf}% of the ground’s, though it still moves ${rel}× the ground displacement relative to the base.`)
    : band === 'peak' ? t(`隔震後自己搖一次要 ${T} 秒，剛好和這種長週期搖晃接近：放大到 ${amp} 倍，隔震層的變形是地面位移的 ${fixed(s.isoRel!)} 倍。隔震不是萬能，要看地震和場址。`, `With isolation the building takes ${T} s per swing, close to this long-period shaking: ${amp}× amplification, and the isolation layer deforms ${fixed(s.isoRel!)}× the ground displacement. Isolation is not a cure-all; the earthquake and the site matter.`)
      : band === 'slow' ? t(`地面搖得很慢，比隔震建築自己的節奏還慢，建築幾乎跟著地面走（${amp} 倍），隔震在這裡幫不上什麼忙。`, `The ground swings even more slowly than the isolated building, which just follows it (${amp}×). Isolation does little here.`)
        : band === 'edge' ? t(`隔震後的週期還不夠長：樓上仍有地面的 ${amp} 倍。週期比要超過 √2 才開始比地面小。`, `The isolated period is not long enough yet: floors still see ${amp}× the ground. The ratio must exceed √2 before they move less than the ground.`)
          : t(`隔震把建築的週期拉長到 ${T} 秒，避開地面的節奏：樓上加速度只剩地面的 ${pctOf}%。代價是隔震層要能承受地面位移 ${fixed(s.isoRel!)} 倍的變形，周圍要留空隙。`, `Isolation stretches the period to ${T} s, away from the ground’s rhythm: floor acceleration drops to ${pctOf}% of the ground’s. The price is that the isolation layer must deform ${fixed(s.isoRel!)}× the ground displacement, so a gap is needed all around.`)

  // 版面：寬畫面左右並排，手機上下排
  const v = narrow ? { W: 320, H: 660, left: 'translate(-5,0)', plot: { x0: 34, x1: 308, y0: 408, y1: 608 }, head: [8, 386] } : { W: 720, H: 362, left: undefined, plot: { x0: 398, x1: 712, y0: 40, y1: 300 }, head: [366, 18] }
  const bar = (y: number, w: number, label: string, text: string, fill: string) => <g>
    <text x="4" y={y + 9} className="svg-t">{label}</text>
    <rect x={narrow ? 96 : 92} y={y} width={w} height="10" style={{ fill }} />
    <text x={(narrow ? 96 : 92) + w + 6} y={y + 9} className="svg-t" style={{ fill: 'var(--ink)', fontWeight: 700 }}>{text}</text>
  </g>

  return <LabFrame title={t('共振與隔震：樓上為什麼晃得比地面大？', 'Resonance and isolation: why can floors shake more than the ground?')}
    intro={t('改變建築的重量、軟硬和阻尼，再改地面搖的快慢，看樓上放大幾倍；也可以在底下加裝隔震層。教學示意，不可作為設計或安全評估依據。', 'Change the building’s mass, stiffness and damping, and how fast the ground swings, to see how much the floors amplify it. You can also add an isolation layer. For teaching only; not for design or safety assessment.')}
    controls={<>
      <Slider label={t('建築有多重（質量）', 'How heavy the building is (mass)')} min={1000} max={20000} step={500} value={mass} onChange={setMass} show={`${mass.toLocaleString('en-US')} t`} />
      <Slider label={t('側向有多硬（勁度）', 'How stiff it is sideways')} min={.5} max={10} step={.5} value={stiff} onChange={setStiff} show={`${stiff.toFixed(1)}×10⁸ N/m`} />
      <Slider label={t('結構阻尼比（吸收晃動的能力）', 'Structural damping ratio (how fast sway dies out)')} min={2} max={20} step={1} value={damp} onChange={setDamp} show={`${damp}%`} />
      <Slider label={t('地面搖一次多久（週期）', 'Time for one ground swing (period)')} min={.3} max={6} step={.1} value={tg} onChange={n => setTg(Math.round(n * 10) / 10)} show={t(`${tg.toFixed(1)} 秒`, `${tg.toFixed(1)} s`)} />
      <Choice label={t('隔震層', 'Isolation layer')} value={iso} onChange={x => setIso(x as Iso)} options={[['off', t('不裝（底部固定）', 'None (fixed base)')], ['on', t('加裝隔震層', 'Add isolators')]]} />
      <fieldset disabled={iso === 'off'} style={{ border: 0, margin: 0, padding: 0, minWidth: 0, opacity: iso === 'off' ? .5 : 1 }}>
        <Slider label={t('隔震層有多硬（勁度）', 'How stiff the isolation layer is')} min={4} max={40} step={1} value={kiso} onChange={setKiso} show={iso === 'off' ? t('未裝隔震層', 'Not installed') : `${kiso}×10⁶ N/m`} />
      </fieldset>
    </>}
    readouts={<>
      <Readout label={t('建築自己搖一次多久（自然週期 T）', 'Time for one swing of the building (natural period T)')} value={T} unit={t('秒', 's')} />
      <Readout label={t('樓上加速度是地面的幾倍', 'Floor acceleration compared with the ground')} value={amp} unit={t('倍', '×')} alert={s.amp >= 2} />
      <Readout label={t('樓頂相對地面的位移是地面位移的幾倍', 'Roof movement relative to the ground, compared with ground movement')} value={rel} unit={t('倍', '×')} />
      <Readout label={t('其中隔震層分到多少倍', 'Of which taken by the isolation layer')} value={s.isoRel === null ? '—' : fixed(s.isoRel)} unit={s.isoRel === null ? undefined : t('倍', '×')} />
    </>}
    verdict={verdict}
    note={t('計算式：T = 2π√(m ÷ k)；r = T ÷ 地面週期；樓上加速度倍率 = √(1+(2ζr)²) ÷ √((1−r²)²+(2ζr)²)；相對位移倍率 = r² ÷ √((1−r²)²+(2ζr)²)。加隔震層時把隔震層和結構當成串聯彈簧（1/k總 = 1/k + 1/k隔震），隔震層分到的相對位移比例 = k ÷ (k + k隔震)，等效阻尼比多加 10 個百分點（代表隔震墊和鉛心吸收的能量，示意值），上限 30%。簡化：把整棟樓當成一個質量加一支彈簧，地面做固定週期的正弦搖晃並持續到穩定；真實地震含有許多週期、時間有限，建築有多個振型，材料超過彈性後行為也會改變。圖中地面搖幅固定，只看相對比例。教學示意，不可作為設計或安全評估依據。', 'Formulas: T = 2π√(m ÷ k); r = T ÷ ground period; floor acceleration ratio = √(1+(2ζr)²) ÷ √((1−r²)²+(2ζr)²); relative displacement ratio = r² ÷ √((1−r²)²+(2ζr)²). With isolation the layer and the structure act as springs in series (1/k_total = 1/k + 1/k_iso), the layer takes k ÷ (k + k_iso) of the relative movement, and the damping ratio gains 10 points (an illustrative value for energy taken by the bearings and lead cores), capped at 30%. Simplifications: the whole building is one mass on one spring, and the ground swings as a sine wave of one period until the motion settles. Real earthquakes mix many periods and are short, buildings have several mode shapes, and materials behave differently beyond the elastic range. Ground motion is drawn at a fixed size, so only the proportions matter. For teaching only; not for design or safety assessment.')}>
    <svg className="qb-lab" viewBox={`0 0 ${v.W} ${v.H}`} role="img" aria-label={t(`建築週期 ${T} 秒，地面週期 ${tg.toFixed(1)} 秒，${s.on ? '有' : '沒有'}隔震層，樓上加速度是地面的 ${amp} 倍`, `Building period ${T} s, ground period ${tg.toFixed(1)} s, ${s.on ? 'with' : 'without'} isolation: floor acceleration ${amp}× the ground`)}>
      <style>{`.qb-lab .svg-t{font-size:${narrow ? 12 : 14}px}.qb-hold{display:none}.lab[data-hold] .qb-hold{display:inline}`}</style>
      <g transform={v.left}>
        <text x="8" y="18" className="svg-t" style={{ fill: 'var(--ink)', fontWeight: 700 }}>{still ? t('樓頂偏最遠的瞬間（虛線＝原位）', 'Roof at its farthest (dashed: at rest)') : t('地面與建築（虛線＝原位）', 'Ground and building (dashed: at rest)')}</text>
        <Shake s={s} tg={tg} still={still} />
        {bar(312, 2 * A, t('地面搖幅', 'Ground'), '1×', 'var(--mute)')}
        {bar(334, 2 * A * s.amp, t('樓頂搖幅', 'Roof'), `${amp}×`, 'var(--cut)')}
      </g>
      <text x={v.head[0]} y={v.head[1]} className="svg-t" style={{ fill: 'var(--ink)', fontWeight: 700 }}>{t('樓上加速度是地面的幾倍', 'Floor ÷ ground acceleration')}</text>
      <Curve s={s} {...v.plot} hold={t('先猜答案，再看曲線', 'Guess first, then see the curve')} xLabel={t('週期比：建築週期 ÷ 地面週期', 'Period ratio: building ÷ ground')} peak={t('共振', 'Resonance')} same={t('和地面一樣', 'Same as ground')} less={t('比地面小', 'Less than ground')} />
    </svg>
  </LabFrame>
}
