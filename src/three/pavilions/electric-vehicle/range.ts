/** 等速平路的續航估算。車速 km/h、車重 kg、力 N、功率 kW、電量 kWh */
export const G = 9.81          // m/s²
export const CRR = .01         // 滾動阻力係數
export const AREA = 2.3        // 正面投影面積 m²
export const RHO = 1.2         // 空氣密度 kg/m³
export const ETA = .85         // 電池到車輪的效率
export type Input = { v: number; m: number; cd: number; e: number; ac: number }
export const rolling = (m: number) => CRR * m * G
export const drag = (v: number, cd: number) => .5 * RHO * cd * AREA * (v / 3.6) ** 2
export function solve({ v, m, cd, e, ac }: Input) {
  const fr = rolling(m), fd = drag(v, cd)
  const drive = (fr + fd) * (v / 3.6) / ETA / 1000      // 克服阻力要從電池拿的功率 kW
  const p = drive + ac, per100 = p / v * 100, range = e / per100 * 100
  return { fr, fd, drive, p, per100, range, acShare: ac / p }
}
/** 一句結論的分類：附屬用電占比高、風阻為主、滾動阻力為主、兩者相當 */
export function kind({ v, m, cd, e, ac }: Input) {
  const r = solve({ v, m, cd, e, ac })
  if (r.acShare >= .25) return 'aux' as const
  if (r.fd > r.fr * 1.25) return 'air' as const
  if (r.fr > r.fd * 1.25) return 'roll' as const
  return 'both' as const
}
