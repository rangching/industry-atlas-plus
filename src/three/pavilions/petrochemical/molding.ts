/** 射出成型的教學估算：鎖模力與冷卻時間。單位寫在各函式上 */
export const PRESSURE = 35          // 模穴平均壓力 MPa
export const EJECT_T = 100          // 頂出溫度 °C（壁中心降到這個溫度就可以頂出）
export const ALPHA = .09            // 塑料熱擴散率 mm²/s
export const OTHER = 6              // 開合模、射出保壓等其他時間 秒
export const BIG_TONF = 1000        // 超過這個鎖模力（公噸力）就提醒要用很大型的機台（示意門檻）
export const CAVITIES = [1, 2, 4, 8, 16]
/** 鎖模力 kN：F＝p·A·n；A 為單穴投影面積 cm²（MPa × cm² ＝ 0.1 kN） */
export const clampKN = (area: number, cav: number, p = PRESSURE) => (p * area * cav) / 10
export const tonForce = (kn: number) => kn / 9.80665
/** 冷卻時間 秒：t＝h²/(π²α)·ln[(4/π)(Tm−Tw)/(Te−Tw)]；h 壁厚 mm。需要 Tm＞Te＞Tw */
export const coolTime = (wall: number, melt: number, mold: number) => (wall * wall) / (Math.PI ** 2 * ALPHA) * Math.log((4 / Math.PI) * (melt - mold) / (EJECT_T - mold))
export type Input = { area: number; cav: number; wall: number; melt: number; mold: number }
export function solve({ area, cav, wall, melt, mold }: Input) {
  const kn = clampKN(area, cav), tonf = tonForce(kn), cool = coolTime(wall, melt, mold), cycle = cool + OTHER
  return { kn, tonf, cool, cycle, perHour: (3600 / cycle) * cav, share: cool / cycle, big: tonf > BIG_TONF }
}
