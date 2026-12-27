import { useT } from '../../../store'
import { LabFrame, useLab, useNarrow, Readout, Slider } from '../../../features/LabFrame'
import { cook, dValue, f0, fromLog, reduction, show, survivorsLog } from './thermal'

export default function Lab() {
  const { t } = useT(), slim = useNarrow()
  const [temp, setTemp] = useLab('temp', 135), [time, setTime] = useLab('time', 4), [n0, setN0] = useLab('n0', 3), [d, setD] = useLab('d', .2), [z, setZ] = useLab('z', 10)
  const D = dValue(temp, d, z), lr = reduction(temp, time, d, z), left = survivorsLog(temp, time, n0, d, z), F = f0(temp, time)
  const big = (x: number) => x > 1000 ? Math.round(x).toLocaleString('en-US') : show(x)

  const bottles = Number(Math.max(1, 10 ** Math.min(9, -left)).toPrecision(2)).toLocaleString('en-US')
  const verdict = left > 0 ? t(`不夠：照這樣加熱，每瓶平均還剩 ${fromLog(left)} 隻。把溫度調高或保溫久一點，再看右邊的線有沒有掉到「一隻」以下。`, `Not enough: with this heating, each bottle still holds ${fromLog(left)} organisms on average. Raise the temperature or hold longer, and watch whether the line on the right drops below “one”.`)
    : left > -3 ? t(`平均每瓶不到一隻了，可是還不夠：大約每 ${bottles} 瓶就可能有 1 瓶還有菌，大量生產時一定會碰到。`, `Less than one organism per bottle on average, but still not enough: about 1 bottle in ${bottles} may hold a survivor, which mass production is sure to hit.`)
      : left > -9 ? t(`餘裕大多了：大約 ${bottles} 瓶裡才期望有 1 瓶還有菌。`, `A much wider margin: you would expect about one survivor in ${bottles} bottles.`)
        : t('以這個模型計算，殘菌已經少到幾乎碰不到；再加熱只會讓飲料多受熱，對滅菌幫助有限。', 'In this model survivors are now vanishingly rare. More heating mostly adds heat to the drink and helps little with sterility.')

  /* 左圖：升溫 → 保溫 → 冷卻（示意，升降溫時間不依比例；保溫段寬度隨秒數加大） */
  const W = slim ? 310 : 300, H = slim ? 210 : 230, L = 34, B = 34, T = 26
  const ty = (c: number) => H - B - (H - B - T) * c / 160
  const hw = 24 + (W - L - 150) * Math.sqrt(time / 120), x0 = L + (W - L - 112 - hw) / 2, x1 = x0 + 56, x2 = x1 + hw, x3 = x2 + 56
  const curve = `${x0},${ty(20)} ${x1},${ty(temp)} ${x2},${ty(temp)} ${x3},${ty(25)}`
  /* 右圖：保溫期間菌數的對數直線下降 */
  const YT = 6, YB = -8, ly = (v: number) => T + (H - B - T) * (YT - v) / (YT - YB), X0 = 40, X1 = W - 14
  const end = Math.max(YB, left), ex = left >= YB ? X1 : X0 + (X1 - X0) * (n0 - YB) / lr, zero = lr > n0 ? X0 + (X1 - X0) * n0 / lr : null

  return <LabFrame title={t('加熱多熱、多久，才算夠？', 'How hot, and for how long, is enough?')}
    intro={t('不加防腐劑的茶能在常溫放得住，靠的是把菌用熱殺掉，再裝進無菌的瓶子。調溫度和保溫時間，看菌數掉到哪裡。', 'Tea without preservatives keeps at room temperature because heat kills the microbes and the drink is then filled into sterile bottles. Change the temperature and holding time and see how far the count falls.')}
    controls={<>
      <Slider label={t('殺菌溫度', 'Sterilizing temperature')} min={115} max={150} step={1} value={temp} onChange={setTemp} show={`${temp} °C`} />
      <Slider label={t('在這個溫度停多久（保溫秒數）', 'How long it stays at that temperature (holding time)')} min={1} max={120} step={1} value={time} onChange={setTime} show={t(`${time} 秒`, `${time} s`)} />
      <Slider label={t('加熱前每瓶有多少菌', 'Organisms per bottle before heating')} min={0} max={6} step={.5} value={n0} onChange={setN0} show={t(`${fromLog(n0)} 隻`, `${fromLog(n0)}`)} />
      <Slider label={t('這種菌多耐熱（121.1 °C 下的 D 值）', 'How heat-resistant the organism is (D value at 121.1 °C)')} min={.05} max={.5} step={.05} value={d} onChange={setD} show={t(`${d.toFixed(2)} 分`, `${d.toFixed(2)} min`)} />
      <Slider label={t('這種菌對溫度多敏感（z 值）', 'How sensitive it is to temperature (z value)')} min={7} max={13} step={.5} value={z} onChange={setZ} show={`${z.toFixed(1)} °C`} />
    </>}
    readouts={<>
      <Readout label={t('菌數減了幾個 10 倍（對數減菌值）', 'How many tenfold drops (log reduction)')} value={big(lr)} />
      <Readout label={t('每瓶平均還剩幾隻（期望殘菌數）', 'Organisms left per bottle (expected survivors)')} value={fromLog(left)} unit={t('隻', '')} alert={left > 0} />
      <Readout label={t('相當於 121.1 °C 加熱幾分鐘（F0，固定 z＝10 °C）', 'Equivalent minutes at 121.1 °C (F0, fixed z = 10 °C)')} value={big(F)} unit={t('分', 'min')} />
      <Readout label={t('這個溫度下殺掉九成要幾秒（D 值）', 'Seconds to kill 90% at this temperature (D value)')} value={show(D)} unit={t('秒', 's')} />
      <Readout label={t('風味受的熱（C100，相當於 100 °C 煮幾秒）', 'Heat on flavor (C100, equivalent seconds at 100 °C)')} value={big(cook(temp, time))} unit={t('秒', 's')} />
    </>}
    verdict={verdict}
    note={t('計算式：D(T) = D121 × 10^((121.1 − T) ÷ z)；對數減菌值 = 保溫時間 ÷ D(T)；log₁₀ 殘菌數 = log₁₀ 初始菌數 − 對數減菌值；F0 = 時間（分）× 10^((T − 121.1) ÷ 10)。F0 固定用 z＝10 °C，和上面可調的 z 是分開的兩件事。風味受的熱 C100 = 時間 × 10^((T − 100) ÷ 33)，z＝33 °C 是食品研究常用的整體品質指標，不是針對茶量出來的數值。假設：菌的死亡符合對數直線、整瓶溫度均勻，只算保溫段，不計升溫與冷卻的殺菌量，也不考慮之後的再污染。期望殘菌數小於 1 代表「平均好幾瓶才有一隻」。教學用，不可當成食品加工或家庭保存的依據。', 'Formulas: D(T) = D121 × 10^((121.1 − T) / z); log reduction = holding time / D(T); log₁₀ survivors = log₁₀ initial count − log reduction; F0 = time (min) × 10^((T − 121.1) / 10). F0 always uses z = 10 °C and is separate from the adjustable z above. Heat on flavor: C100 = time × 10^((T − 100) / 33); z = 33 °C is a common overall-quality value in food research, not one measured on tea. Assumptions: death follows a log-linear law, the whole liquid is at one temperature, only the holding stage counts (heating and cooling are ignored), and later recontamination is not considered. Expected survivors below 1 means one organism in several bottles. For teaching only: do not use it for food processing or home preserving.')}>
    <div style={{ display: 'flex', flexDirection: slim ? 'column' : 'row', gap: slim ? 10 : 16 }}>
      <svg style={{ flex: 1, minWidth: 0 }} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(`溫度與時間：升到 ${temp} °C，停 ${time} 秒，再冷卻`, `Temperature over time: heated to ${temp} °C, held ${time} s, then cooled`)}>
        <text x="0" y="14" className="svg-t">{t('飲料的溫度 °C', 'Drink temperature °C')}</text>
        {[0, 50, 100, 150].map(c => <g key={c}><line x1={L} x2={W} y1={ty(c)} y2={ty(c)} className="svg-axis" /><text x={L - 5} y={ty(c) + 5} textAnchor="end" className="svg-t">{c}</text></g>)}
        <rect x={x1} y={ty(temp)} width={hw} height={ty(0) - ty(temp)} className="svg-fill" />
        <line x1={L} x2={W} y1={ty(121.1)} y2={ty(121.1)} stroke="var(--enamel)" strokeWidth="1.5" strokeDasharray="4 3" /><text x={W} y={ty(121.1) + 15} textAnchor="end" className="svg-t">121.1</text>
        <polyline points={curve} className="svg-line" />
        <text x={(x1 + x2) / 2} y={ty(temp) - 6} textAnchor="middle" className="svg-t" style={{ fontWeight: 700 }}>{temp} °C</text>
        <text x={(x0 + x1) / 2} y={H - B + 17} textAnchor="middle" className="svg-t">{t('升溫', 'Heat')}</text>
        <text x={(x1 + x2) / 2} y={H - B + 17} textAnchor="middle" className="svg-t" style={{ fontWeight: 700 }}>{t('保溫', 'Hold')}</text>
        <text x={(x2 + x3) / 2} y={H - B + 17} textAnchor="middle" className="svg-t">{t('冷卻', 'Cool')}</text>
        <text x={(x1 + x2) / 2} y={H - 1} textAnchor="middle" className="svg-t">{t(`${time} 秒`, `${time} s`)}</text>
      </svg>
      <svg style={{ flex: 1, minWidth: 0 }} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(`保溫期間每瓶菌數由 ${fromLog(n0)} 降到 ${fromLog(left)}`, `Count per bottle falls from ${fromLog(n0)} to ${fromLog(left)} during holding`)}>
        <text x="0" y="14" className="svg-t">{t('每瓶的菌數（10 的次方）', 'Count per bottle (power of 10)')}</text>
        <rect x={X0} y={ly(0)} width={X1 - X0} height={ly(YB) - ly(0)} fill="var(--enamel)" opacity=".13" />
        {[6, 4, 2, 0, -2, -4, -6, -8].map(v => <g key={v}><line x1={X0} x2={X1} y1={ly(v)} y2={ly(v)} className="svg-axis" /><text x={X0 - 5} y={ly(v) + 5} textAnchor="end" className="svg-t">{v}</text></g>)}
        <line x1={X0} x2={X1} y1={ly(0)} y2={ly(0)} stroke="var(--enamel)" strokeWidth="2" />
        <text x={X0 + 6} y={ly(YB) - 7} className="svg-t">{t('0 以下：每瓶不到一隻', 'Below 0: under one per bottle')}</text>
        <line x1={X0} y1={ly(n0)} x2={ex} y2={ly(end)} className="svg-line" />
        <circle cx={X0} cy={ly(n0)} r="4" fill="var(--cut)" />
        {left >= YB ? <circle cx={ex} cy={ly(end)} r="4" fill="var(--cut)" /> : <path d={`M${ex} ${ly(YB) + 7}l-5 -9h10z`} fill="var(--cut)" />}
        {zero != null && zero < X1 - 4 && <line x1={zero} x2={zero} y1={ly(0) - 7} y2={ly(0) + 7} stroke="var(--cut)" strokeWidth="2" />}
        <text x={X0} y={H - B + 17} className="svg-t">0</text>
        <text x={(X0 + X1) / 2} y={H - B + 17} textAnchor="middle" className="svg-t">{t('保溫經過的時間', 'Time held')}</text>
        <text x={X1} y={H - B + 17} textAnchor="end" className="svg-t">{t(`${time} 秒`, `${time} s`)}</text>
      </svg>
    </div>
  </LabFrame>
}
