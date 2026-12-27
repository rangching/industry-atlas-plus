/* 共振與隔震實驗的計算（教學示意，不可作為設計或安全評估依據）。
   單一自由度＋簡諧地面搖晃；隔震層與上部結構串聯成一個等效彈簧。 */
export type Iso = 'off' | 'on'
export type Params = { mass: number; stiff: number; damp: number; tg: number; iso: Iso; kiso: number }
/** 隔震墊與鉛心多吸收的能量（示意值），與阻尼比上限 */
export const ISO_EXTRA = .1, ZETA_CAP = .3

/** 絕對加速度（或位移）放大倍率；r＝結構週期÷地面週期 */
export const transmit = (r: number, z: number) => Math.hypot(1, 2 * z * r) / Math.hypot(1 - r * r, 2 * z * r)
/** 相對地面的位移 ÷ 地面位移 */
export const relative = (r: number, z: number) => r * r / Math.hypot(1 - r * r, 2 * z * r)

export function solve(p: Params) {
  const on = p.iso === 'on', m = p.mass * 1000, k = p.stiff * 1e8, kb = p.kiso * 1e6
  const total = on ? 1 / (1 / k + 1 / kb) : k
  const period = 2 * Math.PI * Math.sqrt(m / total), r = period / p.tg
  const zeta = Math.min(ZETA_CAP, p.damp / 100 + (on ? ISO_EXTRA : 0))
  const amp = transmit(r, zeta), rel = relative(r, zeta)
  /** 相對位移中由隔震層承擔的比例（串聯彈簧：勁度小的變形多） */
  const share = on ? k / (k + kb) : 0
  return { on, period, r, zeta, amp, rel, share, isoRel: on ? share * rel : null, phase: Math.atan2(2 * zeta * r, 1 - r * r) }
}
