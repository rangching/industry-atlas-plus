/* 熔一爐廢鋼要多少電：Q = m·[cs·(Tm−T0) + Lf + cl·(T−Tm)]，E = Q／(3600·η)，通電時間 = E／P。單位：kJ/kg、kWh/t */
export const CS = .70, CL = .82, LF = 247, TM = 1530
/** 經濟部能源署 2026 年公布的 114 年度「產業電力排碳係數」，kg CO₂e/kWh */
export const EF = .466
export type Heat = { mass: number; t0: number; tap: number; eff: number; mw: number }
/** eff 以百分比輸入（50–80）；mass 噸、mw 百萬瓦 */
export function solve({ mass, t0, tap, eff, mw }: Heat) {
  const solid = CS * (TM - t0) / 3.6, melt = LF / 3.6, over = CL * (tap - TM) / 3.6 // kJ/kg ÷ 3.6 = kWh/t
  const theory = solid + melt + over, actual = theory / (eff / 100)
  const mwh = actual * mass / 1000, minutes = mwh / mw * 60
  return { solid, melt, over, theory, loss: actual - theory, actual, mwh, minutes, co2: actual * EF }
}
