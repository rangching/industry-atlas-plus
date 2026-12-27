import { Choice, LabFrame, Readout, Slider, useLab, useNarrow } from '../../../features/LabFrame'
import { useT } from '../../../store'
import { ALPHA, BIG_TONF, CAVITIES, EJECT_T, OTHER, PRESSURE, coolTime, solve } from './molding'

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const num = (v: number, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
const COOL = '#2b9bd3', WARM = '#f2c335', HOT = '#ff8a14'
const MOLD = { fill: 'var(--line)', stroke: 'var(--cut)', strokeWidth: 2 }, INK = { stroke: 'var(--ink)', fill: 'none' }, BOLD = { fill: 'var(--ink)', fontWeight: 700 }

export default function Lab() {
  const { t } = useT()
  const [area, setArea] = useLab('area', 150), [cav, setCav] = useLab('cav', 2), [wall, setWall] = useLab('wall', 2), [melt, setMelt] = useLab('melt', 230), [mold, setMold] = useLab('mold', 40)
  const s = solve({ area, cav, wall, melt, mold }), narrow = useNarrow()

  const share = Math.round(s.share * 100)
  const thick = wall >= 4 ? t(`壁厚偏厚：冷卻占一次循環的 ${share}%，厚的地方也容易縮水凹陷，產品設計常改用薄壁加肋。`, `Thick wall: cooling takes ${share}% of the cycle and thick spots tend to sink. Designers often use a thin wall with ribs instead.`)
    : s.share < .4 ? t(`冷卻很快，只占一次循環的 ${share}%；這時開合模、射出保壓這些固定的 ${OTHER} 秒才是主要時間。`, `Cooling is quick, only ${share}% of the cycle. Now the fixed ${OTHER} s for moving the mold, injecting and holding dominates.`)
      : t(`冷卻占一次循環的 ${share}%。想做得更快，減薄壁厚最有效；降低模溫的效果小得多。`, `Cooling takes ${share}% of the cycle. A thinner wall speeds things up the most; a colder mold helps far less.`)
  const verdict = (s.big ? t(`鎖模力超過 ${num(BIG_TONF)} 公噸力，要用很大型的射出機。實務上常減少穴數，或分給幾台較小的機台做。`, `Clamp force above ${num(BIG_TONF)} metric tons-force needs a very large machine. Shops often cut the cavity count or split the work over smaller machines. `) : '') + thick

  // 版面：寬版左右兩欄、窄版上下排
  const g = narrow ? { W: 320, H: 750, mx: 40, my: 40, px: 0, py: 312, pw: 320, cx: 0, cy: 512, cw: 320, ch: 130, bx: 0, by: 700, bw: 320 }
    : { W: 720, H: 548, mx: 62, my: 46, px: 400, py: 34, pw: 320, cx: 0, cy: 320, cw: 720, ch: 130, bx: 0, by: 506, bw: 720 }
  const w = wall * 7.5                                                   // 壁厚畫圖寬度
  const L = g.mx, T = g.my, mw = 236, mh = 190
  // 塑件中線：杯形剖面（開口朝左）
  const x0 = L + 62, x1 = L + 170, y0 = T + 45, y1 = T + 145, part = `M${x0} ${y0} H${x1} V${y1} H${x0}`
  // 投影面積：每穴一個方塊，邊長正比於面積開根號
  const cols = cav >= 8 ? 4 : cav >= 4 ? 2 : cav, rows = Math.ceil(cav / cols), side = Math.min(118 / Math.max(2, rows), 270 / Math.max(2, cols), 10 + Math.sqrt(area) * 2.4)
  const side0 = side * Math.min(1, .35 + Math.sqrt(area / 400) * .65)
  // 冷卻時間曲線：壁厚 1–6 mm
  const max = coolTime(6, melt, mold), top = Math.ceil(max / 20) * 20, plotL = g.cx + 52, plotW = g.cw - 82, base = g.cy + g.ch + 8
  const X = (h: number) => plotL + (h - 1) / 5 * plotW, Y = (v: number) => base - v / top * g.ch
  const curve = range(51).map(i => { const h = 1 + i * .1; return `${i ? 'L' : 'M'}${X(h).toFixed(1)} ${Y(coolTime(h, melt, mold)).toFixed(1)}` }).join(' ')
  const coolW = g.bw * s.share

  return <LabFrame title={t('做一個塑膠盒，要多大力、多久、一小時幾個？', 'Molding a plastic box: how much force, how long, how many an hour?')}
    intro={t('改盒子的大小、一模做幾個、壁厚和溫度，看鎖模力與冷卻時間怎麼變。', 'Change the box size, parts per shot, wall thickness and temperatures, then watch the clamp force and cooling time.')}
    controls={<>
      <Slider label={t('每個盒子的投影面積（A）', 'Projected area of one part (A)')} min={20} max={400} step={10} value={area} onChange={setArea} show={`${area} cm²`} />
      <Choice label={t('一模做幾個（穴數 n）', 'Parts per shot (cavities n)')} value={String(cav)} onChange={v => setCav(+v)} options={CAVITIES.map(n => [String(n), t(`${n} 穴`, `${n}`)])} />
      <Slider label={t('壁有多厚（h）', 'Wall thickness (h)')} min={1} max={6} step={.5} value={wall} onChange={setWall} show={`${wall} mm`} />
      <Slider label={t('熔膠溫度（Tm）', 'Melt temperature (Tm)')} min={180} max={300} step={5} value={melt} onChange={setMelt} show={`${melt} °C`} />
      <Slider label={t('模具溫度（Tw）', 'Mold temperature (Tw)')} min={15} max={80} step={5} value={mold} onChange={setMold} show={`${mold} °C`} />
    </>}
    readouts={<>
      <Readout label={t('鎖模力（F）', 'Clamp force (F)')} value={num(s.tonf)} unit={t(`公噸力（${num(s.kn)} kN）`, `metric tons-force (${num(s.kn)} kN)`)} alert={s.big} />
      <Readout label={t('冷卻時間（t）', 'Cooling time (t)')} value={num(s.cool, 1)} unit={t('秒', 's')} />
      <Readout label={t('一次循環', 'One cycle')} value={num(s.cycle, 1)} unit={t('秒', 's')} />
      <Readout label={t('每小時做幾個', 'Parts per hour')} value={num(s.perHour)} unit={t('個', 'parts')} />
    </>}
    verdict={verdict}
    note={t(`計算式：鎖模力 F = p × A × n；冷卻時間 t = h² ÷（π² α）× ln[（4 ÷ π）×（Tm − Tw）÷（Te − Tw）]；每小時產量 = 3600 ÷（t + ${OTHER}）× n。固定值：模穴平均壓力 p = ${PRESSURE} MPa、頂出溫度 Te = ${EJECT_T} °C、熱擴散率 α = ${ALPHA} mm²/s、冷卻以外的時間 ${OTHER} 秒。簡化：冷卻用一維平板熱傳的首項近似、模壁溫度固定；實際壓力、時間會隨塑料、流道長度、厚薄分布與機台而不同。「超過 ${num(BIG_TONF)} 公噸力」是示意用的提醒門檻。`, `Formulas: clamp force F = p × A × n; cooling time t = h² ÷ (π² α) × ln[(4 ÷ π) × (Tm − Tw) ÷ (Te − Tw)]; parts per hour = 3600 ÷ (t + ${OTHER}) × n. Fixed values: mean cavity pressure p = ${PRESSURE} MPa, ejection temperature Te = ${EJECT_T} °C, thermal diffusivity α = ${ALPHA} mm²/s, non-cooling time ${OTHER} s. Simplifications: first-term solution for a flat plate with a constant wall temperature; real pressure and time depend on the resin, flow length, thickness variation and machine. The ${num(BIG_TONF)} metric ton-force warning is an illustrative limit.`)}>
    <svg className="pc-mold" viewBox={`0 0 ${g.W} ${g.H}`} role="img" aria-label={t(`剖開的模具：壁厚 ${wall} mm，熔膠 ${melt} °C，模溫 ${mold} °C，${cav} 穴、每穴 ${area} cm²`, `Cut-open mold: ${wall} mm wall, melt ${melt} °C, mold ${mold} °C, ${cav} cavities of ${area} cm² each`)}>
      <style>{narrow ? '.pc-mold .svg-t{font-size:13.5px}' : '.pc-mold .svg-t{font-size:17px}'}</style>
      {/* 剖開的模具與塑件：左公模、右母模 */}
      <text x={L + mw / 2} y={T - 16} textAnchor="middle" className="svg-t" style={BOLD}>{t('模具剖面（壁中心降到頂出溫度時）', 'Mold section at ejection')}</text>
      <path d={`M${L} ${T} H${L + 62} V${y0 + w / 2} H${x1 - w / 2} V${y1 - w / 2} H${L + 62} V${T + mh} H${L} Z`} style={MOLD} />
      <path d={`M${L + 64} ${T} H${L + mw} V${T + mh} H${L + 64} V${y1 + w / 2} H${x1 + w / 2} V${y0 - w / 2} H${L + 64} Z`} style={MOLD} />
      {/* 冷卻水路 */}
      {[[L + 120, T + 14], [L + 165, T + 14], [L + 120, T + mh - 14], [L + 165, T + mh - 14], [L + 218, T + 70], [L + 218, T + 120], [L + 30, T + 70], [L + 30, T + 120]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="7.5" style={{ fill: COOL, stroke: 'var(--ink)' }} />)}
      {/* 壁內溫度：表面接近模溫，中心最熱 */}
      <path d={part} fill="none" stroke={COOL} strokeWidth={w} />
      <path d={part} fill="none" stroke={WARM} strokeWidth={w * .62} />
      <path d={part} fill="none" stroke={HOT} strokeWidth={w * .28} />
      <path d={`M${x1 - w / 2} ${T + 95 - 6} v12 M${x1 + w / 2} ${T + 95 - 6} v12 M${x1 - w / 2} ${T + 95} h${w}`} style={INK} strokeWidth="1.5" />
      <text x={x1 - w / 2 - 6} y={T + 100} textAnchor="end" className="svg-t" style={BOLD}>h = {wall} mm</text>
      {[[COOL, t(`表面 ≈ 模溫 ${mold} °C`, `Skin ≈ mold ${mold} °C`)], [HOT, t(`中心 ${EJECT_T} °C（原本 ${melt} °C）`, `Core ${EJECT_T} °C (was ${melt} °C)`)]].map(([c, l], i) => <g key={i}>
        <rect x={L} y={T + mh + 12 + i * 22} width="12" height="12" style={{ fill: c }} /><text x={L + 18} y={T + mh + 23 + i * 22} className="svg-t">{l}</text></g>)}
      {/* 分模面上的投影面積：鎖模力要壓住的就是這些面積 */}
      <text x={g.px + g.pw / 2} y={g.py} textAnchor="middle" className="svg-t" style={BOLD}>{t('從分模面看：熔膠撐開模具的面積', 'Area the melt pushes on')}</text>
      {range(cav).map(i => { const c = i % cols, r = Math.floor(i / cols), x = g.px + g.pw / 2 + (c - cols / 2) * side + (side - side0 * .9) / 2, y = g.py + 14 + r * side + (side - side0 * .9) / 2
        return <rect key={i} x={x} y={y} width={side0 * .9} height={side0 * .9} rx="4" style={{ fill: HOT, stroke: 'var(--ink)' }} strokeWidth="1.5" /> })}
      <text x={g.px + g.pw / 2} y={g.py + 40 + rows * side} textAnchor="middle" className="svg-t">{t(`${area} cm² × ${cav} 穴 × ${PRESSURE} MPa`, `${area} cm² × ${cav} × ${PRESSURE} MPa`)}</text>
      {/* 壁厚對冷卻時間（猜完才出現） */}
      <text x={g.cx + g.cw / 2} y={g.cy - 20} textAnchor="middle" className="svg-t" style={BOLD}>{t('壁厚與冷卻時間', 'Wall thickness vs cooling time')}</text>
      <line x1={plotL} x2={plotL + plotW} y1={base} y2={base} className="svg-axis" /><line x1={plotL} x2={plotL} y1={base} y2={g.cy - 4} className="svg-axis" />
      {range(6).map(i => <text key={i} x={X(i + 1)} y={base + 19} textAnchor="middle" className="svg-t">{i + 1}{i === 5 ? ' mm' : ''}</text>)}
      <text x={g.cx + g.cw / 2} y={g.cy + g.ch / 2} textAnchor="middle" className="svg-t">{t('答完預測題，曲線才會畫出來', 'The curve appears after you guess')}</text>
      <g className="after">
        <rect x={plotL + 4} y={g.cy - 4} width={plotW - 4} height={g.ch + 8} style={{ fill: 'var(--sheet)' }} />
        {[0, .5, 1].map(f => <g key={f}>{f > 0 && <line x1={plotL} x2={plotL + plotW} y1={Y(top * f)} y2={Y(top * f)} className="svg-axis" strokeDasharray="4 4" />}<text x={plotL - 6} y={Y(top * f) + 5} textAnchor="end" className="svg-t">{num(top * f)}{f === 1 ? t(' 秒', ' s') : ''}</text></g>)}
        <path d={curve} className="svg-line" />
        <line x1={X(wall)} x2={X(wall)} y1={base} y2={Y(s.cool)} style={INK} strokeDasharray="3 3" />
        <circle cx={X(wall)} cy={Y(s.cool)} r="6" style={{ fill: 'var(--cut)', stroke: 'var(--sheet)' }} strokeWidth="2" />
        <text x={X(wall) + (wall > 4.5 ? -10 : 8)} y={Y(s.cool) - 10} textAnchor={wall > 4.5 ? 'end' : 'start'} className="svg-t" style={BOLD}>{t(`${num(s.cool, 1)} 秒`, `${num(s.cool, 1)} s`)}</text>
        {/* 一次循環的時間分配 */}
        <text x={g.bx} y={g.by - 7} className="svg-t">{t(`一次循環 ${num(s.cycle, 1)} 秒`, `One cycle: ${num(s.cycle, 1)} s`)}</text>
        <rect x={g.bx} y={g.by} width={coolW} height="18" style={{ fill: COOL }} /><rect x={g.bx + coolW} y={g.by} width={g.bw - coolW} height="18" style={{ fill: 'var(--line)' }} />
        <text x={g.bx} y={g.by + 37} className="svg-t">{t(`藍：冷卻 ${share}%`, `Blue: cooling ${share}%`)}</text><text x={g.bx + g.bw} y={g.by + 37} textAnchor="end" className="svg-t">{t(`灰：其他 ${OTHER} 秒`, `Grey: other ${OTHER} s`)}</text>
      </g>
    </svg>
  </LabFrame>
}
