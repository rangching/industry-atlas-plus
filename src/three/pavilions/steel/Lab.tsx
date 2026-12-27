import { LabFrame, Readout, Slider, useLab, useNarrow } from '../../../features/LabFrame'
import { useT } from '../../../store'
import { EF, TM, solve } from './heat'

const num = (v: number, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
const mix = (a: number[], b: number[], k: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(1, Math.max(0, k)))).join(',')})`
const C = { solid: 'var(--enamel)', melt: '#e8a23a', over: '#c85a1e', loss: 'var(--mute)' }
const CUT = { fill: 'var(--cut)' }, BOLD = { fill: 'var(--ink)', fontWeight: 700 }
const QMAX = 850 // 橫軸上限（kWh/t）：所有參數組合都裝得下

export default function Lab() {
  const { t } = useT(), narrow = useNarrow()
  const [mass, setMass] = useLab('mass', 100), [t0, setT0] = useLab('t0', 25), [tap, setTap] = useLab('tap', 1620), [eff, setEff] = useLab('eff', 65), [mw, setMw] = useLab('mw', 70)
  const s = solve({ mass, t0, tap, eff, mw }), mins = num(s.minutes, s.minutes < 100 ? 1 : 0)

  const verdict = s.minutes > 90 ? t(`功率太小：這一爐要通電 ${mins} 分鐘，爐子長時間空耗熱量。大型電爐會用更大的功率縮短時間。`, `Too little power: this heat needs ${mins} minutes. Large furnaces use more power to shorten it.`)
    : s.minutes < 15 ? t(`帳面上只要 ${mins} 分鐘。實際熔化速度還受裝料方式、電弧穩定度與爐壁承受能力限制，不會只靠加大功率無限縮短。`, `On paper just ${mins} minutes. In practice charging, arc stability and the furnace walls limit how far more power can shorten it.`)
    : t0 >= 300 ? t(`預熱幫了大忙：廢鋼入爐前就是 ${num(t0)} °C，固態升溫那一段的電省下來了。預熱用的熱若來自爐子排氣，就是回收利用。`, `Preheating helps: scrap arrives at ${num(t0)} °C, so less electricity goes into heating the solid. If that heat comes from the off-gas, it is recovered.`)
    : eff <= 55 ? t(`散失偏多：投入的電只有 ${eff}% 進到鋼裡，其餘隨排氣、冷卻水與爐體散掉。`, `Large losses: only ${eff}% of the electricity ends up in the steel; the rest leaves with off-gas, cooling water and the furnace body.`)
    : tap >= 1670 ? t(`出鋼溫度偏高：比熔點高 ${tap - TM} °C。多花的電不算多，但耐火材消耗會加快。`, `Hot tap: ${tap - TM} °C above melting. The extra electricity is small, but refractory wear speeds up.`)
    : tap <= 1570 ? t(`出鋼溫度偏低：只比熔點高 ${tap - TM} °C，鋼水送到下一站途中容易降到太低。`, `Low tap temperature: only ${tap - TM} °C above melting, so the steel may cool too far on the way.`)
    : t('大部分的熱花在把固態廢鋼加熱到熔點和熔化它；熔化之後再升溫只占一小部分。', 'Most of the heat goes into bringing solid scrap to the melting point and melting it; superheating the liquid is a small share.')

  // 版面
  const g = narrow
    ? { W: 320, H: 544, top: 224, fur: 'translate(0,22) scale(.92)', th: { x: 232, top: 40, bot: 196 }, px: 34, pw: 278, py: 262, ph: 120, bar: 420, key: [468, 490, 512, 534], keyX: [0, 0, 0, 0] }
    : { W: 580, H: 470, top: 254, fur: 'translate(14,14) scale(1.22)', th: { x: 394, top: 34, bot: 224 }, px: 56, pw: 520, py: 262, ph: 118, bar: 416, key: [462, 462, 462, 462], keyX: [6, 172, 308, 444] }
  const ty = (T: number) => g.th.bot - T / 1800 * (g.th.bot - g.th.top)
  const qx = (q: number) => g.px + q / QMAX * g.pw, cy = (T: number) => g.py + g.ph - T / 1800 * g.ph
  const hot = mix([236, 112, 20], [255, 205, 84], (tap - 1560) / 140), scrap = mix([132, 140, 148], [196, 84, 40], (t0 - 25) / 775)
  const level = 134 - (14 + 46 * (mass - 30) / 220), arc = 1.2 + mw / 45
  const keys = [[t('固態升溫', 'Heat solid'), s.solid, C.solid], [t('熔化', 'Melt'), s.melt, C.melt], [t('過熱', 'Superheat'), s.over, C.over], [t('散失', 'Losses'), s.loss, C.loss]] as const
  const segs = keys.map((k, i) => ({ x: keys.slice(0, i).reduce((a, q) => a + q[1], 0), w: k[1], c: k[2] }))

  return <LabFrame title={t('熔化一爐廢鋼要多少電？', 'How much electricity melts one heat of scrap?')}
    intro={t('改變每爐噸數、廢鋼溫度、出鋼溫度、效率與功率，看要多少電、通電多久。這裡沒有算吹氧等化學熱，所以算出的用電比有吹氧的電爐多。', 'Change the heat size, scrap temperature, tap temperature, efficiency and power. Chemical heat from oxygen injection is not counted, so the result is higher than for furnaces that use it.')}
    controls={<>
      <Slider label={t('每爐噸數', 'Metric tons per heat')} min={30} max={250} step={10} value={mass} onChange={setMass} show={`${mass} t`} />
      <Slider label={t('廢鋼入爐溫度', 'Scrap temperature when charged')} min={25} max={800} step={25} value={t0} onChange={setT0} show={`${num(t0)} °C`} />
      <Slider label={t('出鋼溫度', 'Tapping temperature')} min={1560} max={1700} step={10} value={tap} onChange={setTap} show={`${num(tap)} °C`} />
      <Slider label={t('電能真正進到鋼裡的比例', 'Share of electricity reaching the steel')} min={50} max={80} step={1} value={eff} onChange={setEff} show={`${eff}%`} />
      <Slider label={t('供電功率', 'Power supplied')} min={20} max={150} step={5} value={mw} onChange={setMw} show={`${mw} MW`} />
    </>}
    readouts={<>
      <Readout label={t('熔化並升溫至少要多少熱（理論）', 'Minimum heat to melt and superheat (theory)')} value={num(s.theory)} unit="kWh/t" />
      <Readout label={t('實際每噸用電', 'Electricity actually used per metric ton')} value={num(s.actual)} unit="kWh/t" />
      <Readout label={t('這一爐通電多久', 'Power-on time for this heat')} value={mins} unit={t('分鐘', 'min')} alert={s.minutes > 90} />
      <Readout label={t('每噸用電的排碳', 'CO₂ from that electricity per metric ton')} value={num(s.co2)} unit="kg CO₂e/t" />
    </>}
    verdict={verdict}
    note={t(`計算式：Q = m ×［cs ×（Tm − T0）＋ Lf ＋ cl ×（T − Tm）］；用電 E = Q ÷（3600 × η）；通電時間 = E ÷ P。固定值：固態比熱 cs 0.70、液態比熱 cl 0.82 kJ/(kg·K)，熔化潛熱 247 kJ/kg，熔點 1,530 °C。排碳係數用經濟部能源署公布的 114 年度產業電力排碳係數 ${EF} kg CO₂e/kWh，只算電力，不含電極、造渣料與燃料。簡化：沒有算吹氧等化學熱，所以比有吹氧或預熱廢鋼的電爐高；沒有算爐內留鋼與熔渣吸收的熱；效率視為固定值；功率視為全程固定，不含裝料、出鋼等停電時間。`, `Formulas: Q = m × [cs × (Tm − T0) + Lf + cl × (T − Tm)]; E = Q ÷ (3600 × η); time = E ÷ P. Fixed: solid cs 0.70 and liquid cl 0.82 kJ/(kg·K), latent heat 247 kJ/kg, melting point 1,530 °C. The emission factor is Taiwan's 2025 industrial electricity factor, ${EF} kg CO₂e/kWh, covering electricity only. Simplifications: chemical heat from oxygen is not counted, so results run higher than furnaces that blow oxygen or preheat scrap; hot heel and slag are ignored; efficiency and power are held constant; charging and tapping downtime is excluded.`)}>
    <svg className="st-lab" viewBox={`0 0 ${g.W} ${g.top}`} role="img" aria-label={t(`${mass} 噸廢鋼從 ${t0} °C 加熱到 ${tap} °C，每噸用電 ${num(s.actual)} 度，通電 ${mins} 分鐘`, `${mass} t of scrap from ${t0} °C to ${tap} °C: ${num(s.actual)} kWh/t, ${mins} minutes`)}>
      <style>{narrow ? '.st-lab .svg-t{font-size:13px}' : '.st-lab .svg-t{font-size:16px}'}</style>
      {/* 爐體剖面 */}
      <g transform={g.fur}>
        {/* 爐殼與耐火襯（紅色＝剖面） */}
        <path d="M14 44 V106 Q14 160 110 160 Q206 160 206 106 V44 H196 V106 Q196 150 110 150 Q24 150 24 106 V44 Z" style={{ fill: 'var(--enamel)' }} />
        <path d="M24 44 V106 Q24 150 110 150 Q196 150 196 106 V44 H182 V100 Q182 134 110 134 Q38 134 38 100 V44 Z" style={CUT} />
        <clipPath id="st-hearth"><path d="M38 44 V100 Q38 134 110 134 Q182 134 182 100 V44 Z" /></clipPath>
        <g clipPath="url(#st-hearth)">
          <rect x="38" y={level} width="144" height={140 - level} fill={hot} />
          <rect x="38" y={level} width="144" height="3" fill="#fff2c4" />
        </g>
        {/* 剛投入的廢鋼：顏色隨入爐溫度 */}
        <g fill={scrap} stroke="var(--ink)" strokeWidth=".8">
          {([[52, -2, 16, 7, -18], [68, -9, 12, 9, 24], [147, -3, 20, 6, 12], [134, -10, 10, 10, -30], [163, -12, 9, 14, 8], [45, -13, 8, 12, 40]] as const).map(([x, y, w, h, r], i) => <rect key={i} x={x} y={level + y - h / 2} width={w} height={h} rx="1.5" transform={`rotate(${r} ${x + w / 2} ${level + y})`} />)}
        </g>
        {/* 爐蓋、三支電極、電弧 */}
        <path d="M14 44 L76 24 H144 L206 44 L196 46 L142 33 H78 L24 46 Z" style={{ fill: 'var(--enamel)' }} />
        {[88, 110, 132].map((x, i) => <g key={x}>
          <rect x={x - 6} y="2" width="12" height={level - 16} rx="2" fill="#3a3f45" stroke="var(--ink)" strokeWidth=".8" />
          <path d={`M${x} ${level - 15} l${i - 1.5} 5 l4 3 l-3 7`} fill="none" stroke="#7d8cff" strokeWidth={arc + 2} strokeLinecap="round" opacity=".55" />
          <path d={`M${x} ${level - 15} l${i - 1.5} 5 l4 3 l-3 7`} fill="none" stroke="#fff" strokeWidth={arc * .55} strokeLinecap="round" />
        </g>)}
      </g>
      <text x={narrow ? 101 : 148} y={narrow ? 196 : 224} textAnchor="middle" className="svg-t" style={BOLD}>{t(`鋼 ${mass} 噸　·　${mw} MW`, `${mass} t steel · ${mw} MW`)}</text>
      <text x={narrow ? 101 : 148} y={narrow ? 214 : 243} textAnchor="middle" className="svg-t">{t(`通電 ${mins} 分鐘`, `${mins} min power-on`)}</text>
      {/* 溫度計 */}
      <text x={g.th.x - 4} y={g.th.top - 14} className="svg-t">{t('溫度', 'Temperature')}</text>
      <rect x={g.th.x} y={g.th.top} width="10" height={g.th.bot - g.th.top} rx="5" style={{ fill: 'var(--line)' }} />
      <rect x={g.th.x} y={ty(tap)} width="10" height={g.th.bot - ty(tap)} rx="5" fill={hot} />
      <line x1={g.th.x - 5} x2={g.th.x + 15} y1={ty(TM)} y2={ty(TM)} stroke="var(--ink)" strokeDasharray="3 2" />
      <line x1={g.th.x - 5} x2={g.th.x + 15} y1={ty(t0)} y2={ty(t0)} stroke="var(--ink)" strokeWidth="2" />
      <text x={g.th.x + 19} y={ty(tap) - 3} className="svg-t" style={BOLD}>{narrow ? `${num(tap)}°` : t(`出鋼 ${num(tap)} °C`, `Tap ${num(tap)} °C`)}</text>
      <text x={g.th.x + 19} y={ty(TM) + 14} className="svg-t">{narrow ? t('熔點', 'Melt') : t('熔點 1,530 °C', 'Melting 1,530 °C')}</text>
      <text x={g.th.x + 19} y={ty(t0) + 2} className="svg-t">{narrow ? `${num(t0)}°` : t(`廢鋼 ${num(t0)} °C`, `Scrap ${num(t0)} °C`)}</text>
    </svg>
    {/* 熱量去向：作答後才出現（獨立一張圖，藏起來時不留空白） */}
    <svg className="st-lab after" viewBox={`0 ${g.py - 30} ${g.W} ${g.H - g.py + 30}`} role="img" aria-label={t(`每噸熱量：固態升溫 ${num(s.solid)}、熔化 ${num(s.melt)}、過熱 ${num(s.over)}、散失 ${num(s.loss)} 度`, `Per metric ton: heating solid ${num(s.solid)}, melting ${num(s.melt)}, superheat ${num(s.over)}, losses ${num(s.loss)} kWh`)}>
      <g>
        <text x="0" y={g.py - 8} className="svg-t">{t('每噸鋼的熱量去向', 'Where the energy goes, per metric ton')}</text>
        <line x1={g.px} x2={g.px + g.pw} y1={cy(0)} y2={cy(0)} className="svg-axis" />
        <line x1={g.px} x2={g.px} y1={g.py} y2={cy(0)} className="svg-axis" />
        <line x1={g.px} x2={g.px + g.pw} y1={cy(TM)} y2={cy(TM)} className="svg-axis" strokeDasharray="4 4" />
        <text x={g.px - 4} y={cy(TM) + 5} textAnchor="end" className="svg-t">{narrow ? '1530' : '1,530'}</text>
        <text x={g.px - 4} y={cy(0) + 4} textAnchor="end" className="svg-t">0 °C</text>
        <path d={`M${qx(0)} ${cy(t0)} L${qx(s.solid)} ${cy(TM)}`} fill="none" stroke={C.solid} strokeWidth="4" strokeLinecap="round" />
        <path d={`M${qx(s.solid)} ${cy(TM)} H${qx(s.solid + s.melt)}`} fill="none" stroke={C.melt} strokeWidth="4" />
        <path d={`M${qx(s.solid + s.melt)} ${cy(TM)} L${qx(s.theory)} ${cy(tap)}`} fill="none" stroke={C.over} strokeWidth="4" strokeLinecap="round" />
        <text x={qx(s.solid) + 10} y={cy(TM) + 17} className="svg-t">{t('熔化中', 'melting')}</text>
        {segs.map((q, i) => <rect key={i} x={qx(q.x)} y={g.bar} width={Math.max(0, q.w / QMAX * g.pw)} height="24" fill={q.c} opacity={i === 3 ? .45 : 1} />)}
        {segs.slice(0, 3).map((q, i) => <line key={i} x1={qx(q.x + q.w)} x2={qx(q.x + q.w)} y1={g.bar} y2={g.bar + 24} stroke="var(--sheet)" strokeWidth="1.5" />)}
        <text x={qx(0)} y={g.bar - 6} className="svg-t">0</text>
        <text x={qx(s.actual)} y={g.bar - 6} textAnchor="end" className="svg-t" style={BOLD}>{num(s.actual)} kWh/t</text>
        {keys.map(([name, v, c], i) => <g key={i}>
          <rect x={g.keyX[i]} y={g.key[i] - 11} width="12" height="12" fill={c} opacity={i === 3 ? .45 : 1} />
          <text x={g.keyX[i] + 17} y={g.key[i]} className="svg-t">{`${name} ${num(v)}`}</text>
        </g>)}
      </g>
    </svg>
  </LabFrame>
}
