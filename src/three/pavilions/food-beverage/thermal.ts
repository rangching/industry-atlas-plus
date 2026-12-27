/** 加熱殺菌的教科書模型。溫度 °C、保溫時間秒、D 值與 F0 用分鐘、菌數取以 10 為底的對數 */
export const TREF = 121.1
/** 某溫度下殺掉九成菌要的時間（秒）。d121＝121.1 °C 的 D 值（分鐘），z＝讓 D 值差 10 倍的溫差（°C） */
export const dValue = (T: number, d121: number, z: number) => 60 * d121 * 10 ** ((TREF - T) / z)
/** 對數減菌值：減了幾個 10 倍 */
export const reduction = (T: number, t: number, d121: number, z: number) => t / dValue(T, d121, z)
/** 每瓶期望殘菌數的對數 */
export const survivorsLog = (T: number, t: number, n0: number, d121: number, z: number) => n0 - reduction(T, t, d121, z)
/** F0（分鐘）：換算成 121.1 °C 的等效時間，固定 z＝10 °C */
export const f0 = (T: number, t: number) => t / 60 * 10 ** ((T - TREF) / 10)
/** 風味受熱指標 C100（秒）：換算成 100 °C 的等效時間。z＝33 °C 是整體品質常用值（Wang 等 2003，引 Lund 1986） */
export const cook = (T: number, t: number, tref = 100, z = 33) => t * 10 ** ((T - tref) / z)

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const sup = (n: number) => (n < 0 ? '⁻' : '') + String(Math.abs(n)).split('').map(c => SUP[+c]).join('')
/** 由 log10 排成好讀的數字：太小或太大用 10 的次方，小到 10⁻⁹⁹ 以下只寫下限 */
export function fromLog(log: number): string {
  if (log < -99) return '< 10⁻⁹⁹'
  if (log >= -3 && log < 6) { const v = 10 ** log; return v >= 100 ? Math.round(v).toLocaleString('en-US') : String(Number(v.toPrecision(v >= 10 ? 3 : 2))) }
  let e = Math.floor(log), m = Math.round(10 ** (log - e) * 10) / 10
  if (m >= 10) { m = 1; e++ }
  return `${m.toFixed(1)} × 10${sup(e)}`
}
/** 一般量值：三位有效數字，極端值改用 10 的次方 */
export const show = (x: number) => x >= 1000 ? Math.round(x).toLocaleString('en-US') : x >= .001 ? (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x >= .1 ? x.toFixed(2) : Number(x.toPrecision(2)).toString()) : fromLog(Math.log10(x))
