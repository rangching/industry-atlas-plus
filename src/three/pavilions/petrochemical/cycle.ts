/* 射出成型機的一個循環與曲肘鎖模幾何（純函式，單位公尺與秒）。所有零件共用同一個時間 t。
   順序：合模 → 射出 → 保壓 → 冷卻（同時螺桿旋轉後退計量）→ 開模 → 頂出。 */
export const T = 9.6
export const AT = { close: 0, closed: 1.3, inject: 1.5, hold: 2.6, plast: 4.0, plastEnd: 6.8, open: 7.0, opened: 8.2, eject: 8.25, drop: 8.7, ejected: 9.1 }
/** 停格畫面：保壓中（模具閉合、模穴填滿） */
export const STILL = 3.2
export const H = 1.45                                   // 機台軸線高
export const AX = -2.04, AY = .32, L = .6, U = .34, V = .1, L3 = .6, EY = .03
export const STROKE = .55                               // 開模行程
export const TMAX = Math.acos(1 - STROKE / (2 * L))     // 開模到底時曲肘的彎折角
export const CX0 = AX + 2 * L                           // 合模時動模板銷軸 x
export const SHOT = .2                                  // 螺桿行程
export const EJ = .12                                   // 頂出行程

const clamp = (v: number) => Math.max(0, Math.min(1, v))
const ramp = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
export const ease = (u: number) => u * u * (3 - 2 * u)

/** 上側曲肘（下側對軸線鏡射）。A 固定在尾板、C 在動模板、B 是肘節、D 在後連桿上、E 在十字頭 */
export function toggle(theta: number) {
  const c = Math.cos(theta), s = Math.sin(theta)
  const A = [AX, H + AY] as const
  const B = [AX + L * c, H + AY + L * s] as const
  const C = [AX + 2 * L * c, H + AY] as const
  const D = [AX + U * c + V * s, H + AY + U * s - V * c] as const
  const dy = D[1] - (H + EY)
  const E = [D[0] + Math.sqrt(L3 * L3 - dy * dy), H + EY] as const
  return { A, B, C, D, E, dx: C[0] - CX0 }              // dx：動模板相對合模位置的位移（≤0）
}
export function theta(t: number) {
  return TMAX * (t < AT.open ? 1 - ease(ramp(t, AT.close, AT.closed)) : ease(ramp(t, AT.open, AT.opened)))
}
/** 螺桿位置：0＝射到底（留料墊），SHOT＝後退到位 */
export function screwAt(t: number) {
  if (t < AT.inject) return SHOT
  if (t < AT.hold) return SHOT - (SHOT - .02) * ease(ramp(t, AT.inject, AT.hold))
  if (t < AT.plast) return .02 * (1 - ramp(t, AT.hold, AT.plast))
  return SHOT * ramp(t, AT.plast, AT.plastEnd)
}
/** 計量進度 0–1（螺桿旋轉） */
export const plast = (t: number) => ramp(t, AT.plast, AT.plastEnd)
/** 模穴填充 0–1：射出填到 95%，保壓補滿 */
export const fill = (t: number) => .95 * ramp(t, AT.inject, AT.hold) + .05 * ramp(t, AT.hold, AT.hold + .5)
/** 塑件降溫 0（熔融）–1（可頂出） */
export const cooled = (t: number) => ramp(t, AT.hold, AT.opened)
export const ejector = (t: number) => t < AT.drop ? EJ * ease(ramp(t, AT.eject, AT.drop - .1)) : EJ * (1 - ease(ramp(t, AT.drop, AT.ejected)))
export type Phase = 'close' | 'inject' | 'hold' | 'cool' | 'open' | 'eject'
export const phase = (t: number): Phase => t < AT.inject ? 'close' : t < AT.hold ? 'inject' : t < AT.plast ? 'hold' : t < AT.open ? 'cool' : t < AT.eject ? 'open' : 'eject'
