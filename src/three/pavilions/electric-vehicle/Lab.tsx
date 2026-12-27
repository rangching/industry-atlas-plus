import { useT } from '../../../store'
import { LabFrame, Readout, Slider, useLab, useNarrow } from '../../../features/LabFrame'
import { kind, solve, type Input } from './range'

const BASE: Input = { v: 100, m: 1800, cd: .25, e: 70, ac: 1 }
const VS = Array.from({ length: 61 }, (_, i) => 30 + i * 2)

export default function Lab() {
  const { t } = useT()
  const [v, setV] = useLab('v', BASE.v), [m, setM] = useLab('m', BASE.m), [cd, setCd] = useLab('cd', BASE.cd), [e, setE] = useLab('e', BASE.e), [ac, setAc] = useLab('ac', BASE.ac)
  const input = { v, m, cd, e, ac }, r = solve(input), k = kind(input), share = (r.acShare * 100).toFixed(0)
  const verdict = k === 'aux' ? t(`這個條件下，冷暖氣與電子設備用掉約 ${share}% 的電。車開得慢，同一公里花的時間久，附屬用電就吃得多。`, `Here heating, cooling and electronics take about ${share}% of the power. At low speed each kilometre takes longer, so this load adds up.`)
    : k === 'air' ? t('這個速度下，空氣阻力比滾動阻力大得多，是主要的耗電來源。風阻隨車速的平方增加，開越快續航掉越快。', 'At this speed air drag is well above rolling resistance and is the main drain. Drag grows with the square of speed, so range falls quickly as you go faster.')
      : k === 'roll' ? t('這個條件下，輪胎滾動阻力比空氣阻力大。車越重，滾動阻力越大；風阻要到更高的速度才會變成主角。', 'Here tyre rolling resistance is larger than air drag. A heavier car rolls harder, and drag only takes over at higher speed.')
        : t('空氣阻力和滾動阻力差不多大。從這個速度再往上，風阻很快就會超過滾動阻力。', 'Air drag and rolling resistance are about equal. Go a bit faster and drag soon takes the lead.')
  const narrow = useNarrow()
  const W = narrow ? 330 : 560, carW = narrow ? 150 : 210, carX = W - carW - (narrow ? 62 : 110), s = carW / 210, ground = 128
  const arrow = (narrow ? 104 : 190) / 960                    // 每牛頓的長度：最大風阻約 958 N
  const X = (kmh: number) => (narrow ? 40 : 52) + (kmh - 30) / 120 * (W - (narrow ? 54 : 70))
  const now = VS.map(x => solve({ ...input, v: x }).range), ref = VS.map(x => solve({ ...BASE, v: x }).range)
  const top = Math.ceil(Math.max(...now, ...ref) / 200) * 200, y0 = 372, y1 = 210
  const Y = (km: number) => y0 - km / top * (y0 - y1)
  const line = (list: number[]) => list.map((km, i) => `${X(VS[i]).toFixed(1)},${Y(km).toFixed(1)}`).join(' ')
  const nose = carX + 4 * s, rear = carX + 160 * s, dragL = r.fd * arrow, rollL = r.fr * arrow
  const head = (x: number, y: number) => `${x},${y} ${x - 9},${y - 6} ${x - 9},${y + 6}`
  return <LabFrame title={t('開多快，電就掉多快？', 'How fast does speed drain the battery?')}
    intro={t('電動車在平路等速行駛時，電主要花在推開空氣、讓輪胎滾動，以及冷暖氣等附屬設備。改車速、車重和風阻，看續航怎麼變。', 'At a steady speed on a flat road, an electric car spends energy pushing air aside, rolling its tyres and running extras such as heating and cooling. Change speed, weight and drag to see how range responds.')}
    controls={<>
      <Slider label={t('車速', 'Speed')} min={30} max={150} step={5} value={v} onChange={setV} show={`${v} km/h`} />
      <Slider label={t('車重', 'Vehicle mass')} min={1000} max={3000} step={50} value={m} onChange={setM} show={`${m} kg`} />
      <Slider label={t('風阻係數（越小越滑順）', 'Drag coefficient (lower is sleeker)')} min={.18} max={.4} step={.01} value={cd} onChange={setCd} show={cd.toFixed(2)} />
      <Slider label={t('可用電量', 'Usable battery energy')} min={30} max={120} step={5} value={e} onChange={setE} show={`${e} kWh`} />
      <Slider label={t('附屬用電（冷暖氣等）', 'Extra load (heating, cooling etc.)')} min={0} max={6} step={.5} value={ac} onChange={setAc} show={`${ac.toFixed(1)} kW`} />
    </>}
    readouts={<>
      <Readout label={t('估計續航', 'Estimated range')} value={r.range.toFixed(0)} unit="km" />
      <Readout label={t('每 100 公里耗電', 'Energy per 100 km')} value={r.per100.toFixed(1)} unit="kWh" />
      <Readout label={t('滾動阻力', 'Rolling resistance')} value={r.fr.toFixed(1)} unit="N" />
      <Readout label={t('空氣阻力', 'Air drag')} value={r.fd.toFixed(1)} unit="N" />
      <Readout label={t('電池輸出功率', 'Battery output power')} value={r.p.toFixed(1)} unit="kW" />
    </>}
    verdict={verdict}
    note={t('計算式：總阻力 F = 0.010 × 車重 × 9.81 + ½ × 1.2 × 風阻係數 × 2.3 × v²（v 用 m/s）；電池功率 P = F × v ÷ 0.85 + 附屬用電；每公里耗電 = P ÷ 車速；續航 = 可用電量 ÷ 每公里耗電。簡化假設：平路、等速、無風，滾動阻力係數 0.010、正面面積 2.3 平方公尺、空氣密度 1.2 kg/m³、電池到車輪效率固定 85%。沒有算加減速與煞車回收、溫度、坡度與電池老化，實際續航通常和這裡不同。', 'Formulas: total force F = 0.010 × mass × 9.81 + ½ × 1.2 × Cd × 2.3 × v² (v in m/s); battery power P = F × v ÷ 0.85 + extra load; energy per km = P ÷ speed; range = usable energy ÷ energy per km. Simplifications: flat road, steady speed, no wind; rolling coefficient 0.010, frontal area 2.3 m², air density 1.2 kg/m³ and a fixed 85% battery-to-wheel efficiency. Acceleration, regenerative braking, temperature, slopes and battery ageing are left out, so real range usually differs.')}>
    <svg viewBox={`0 0 ${W} 412`} role="img" aria-label={t(`車速 ${v} 公里，空氣阻力 ${r.fd.toFixed(0)} 牛頓、滾動阻力 ${r.fr.toFixed(0)} 牛頓，下方為續航對車速的圖`, `At ${v} km/h: air drag ${r.fd.toFixed(0)} N, rolling resistance ${r.fr.toFixed(0)} N; below, a chart of range against speed`)}>
      <text x="0" y="16" className="svg-t">{t('兩種阻力（箭頭越長力越大）', 'Two resisting forces (longer is stronger)')}</text>
      <text x={W} y="34" textAnchor="end" className="svg-t">{t('← 行進方向', '← travel')}</text>
      {/* 車的側影，車頭朝左 */}
      <g transform={`translate(${carX} ${ground}) scale(${s})`}>
        <path d="M2 -22 Q0 -38 22 -44 L58 -52 Q86 -80 118 -80 Q152 -80 180 -58 L204 -52 Q212 -48 210 -22 L192 -16 A22 22 0 0 0 148 -16 L68 -16 A22 22 0 0 0 24 -16 Z" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M68 -52 Q90 -73 114 -73 L114 -52 Z M122 -73 Q146 -72 166 -56 L122 -52 Z" fill="var(--mute)" opacity=".55" />
        {[46, 170].map(x => <g key={x}><circle cx={x} cy="-16" r="17" fill="var(--ink)" /><circle cx={x} cy="-16" r="6" fill="var(--sheet)" /></g>)}
      </g>
      <line x1="0" x2={W} y1={ground + 1} y2={ground + 1} className="svg-axis" />
      <g stroke="var(--cut)" strokeWidth="5" fill="var(--cut)">
        <line x1={nose - 6 - dragL} x2={nose - 12} y1={ground - 34 * s} y2={ground - 34 * s} /><polygon points={head(nose - 4, ground - 34 * s)} strokeWidth="0" />
        <line x1={rear + 10 * s} x2={rear + 10 * s + Math.max(2, rollL - 6)} y1={ground + 10} y2={ground + 10} /><polygon points={head(rear + 10 * s + Math.max(2, rollL - 6) + 8, ground + 10)} strokeWidth="0" />
      </g>
      <text x="0" y={ground - 34 * s - 12} className="svg-t">{t(`空氣 ${r.fd.toFixed(0)} N`, `Air ${r.fd.toFixed(0)} N`)}</text>
      <text x={rear + 10 * s} y={ground + 32} textAnchor="middle" className="svg-t">{t(`滾動 ${r.fr.toFixed(0)} N`, `Rolling ${r.fr.toFixed(0)} N`)}</text>
      <text x="0" y="190" className="svg-t">{t('續航（km）對車速', 'Range (km) against speed')}</text>
      {[0, .5, 1].map(f => <g key={f}><line x1={X(30)} x2={X(150)} y1={Y(top * f)} y2={Y(top * f)} className="svg-axis" /><text x={X(30) - 6} y={Y(top * f) + 5} textAnchor="end" className="svg-t">{top * f}</text></g>)}
      {[30, 60, 90, 120, 150].map(x => <text key={x} x={X(x)} y={y0 + 18} textAnchor={x === 150 ? 'end' : 'middle'} className="svg-t">{x}</text>)}
      <text x={W} y={y0 + 37} textAnchor="end" className="svg-t">{t('車速（km/h）', 'Speed (km/h)')}</text>
      <line x1={X(v)} x2={X(v)} y1={y1} y2={y0} className="svg-axis" strokeDasharray="4 4" />
      {/* 曲線會透露預測題的答案，作答後才出現 */}
      <g className="after">
        <polyline points={line(ref)} fill="none" stroke="var(--mute)" strokeWidth="1.5" strokeDasharray="5 4" />
        <polyline points={line(now)} className="svg-line" />
        <circle cx={X(v)} cy={Y(r.range)} r="6" fill="var(--cut)" />
        <text x={X(v) + (v > 100 ? -10 : 10)} y={Math.max(y1 + 12, Y(r.range) - 9)} textAnchor={v > 100 ? 'end' : 'start'} className="svg-t">{r.range.toFixed(0)} km</text>
        <text x={W} y="190" textAnchor="end" className="svg-t">{t('虛線＝預設值', 'dashed = defaults')}</text>
      </g>
    </svg>
  </LabFrame>
}
