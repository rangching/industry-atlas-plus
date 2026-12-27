/* 耐震高樓的剪力屋架模型（教學示意，不可作為設計或安全評估依據）。
   自由度：0＝隔震層上方的底板，1..12＝各樓板，13＝阻尼球（調諧質量阻尼器）。
   位移都是「相對地面」，單位公尺；樓層質量取 1，勁度與阻尼係數都除以樓層質量。
   阻尼球鎖住時算在頂樓的質量裡（頂樓仍是 1）；放開時頂樓剩 1−MT，球另外擺動。 */
export const N = 12, DOF = N + 2, TMD = N + 1
export const T1 = 1.6                       // 固定基礎時的第一模態週期 s（示意）
export const TG = T1                        // 地面搖一次的時間 s：刻意打在共振上
export const D = .035                       // 地面位移振幅 m
const W1 = 2 * Math.PI / T1, WG = 2 * Math.PI / TG
/** 每層勁度：均勻剪力屋架第一模態 ω₁＝2√k·sin(π／2(2N+1)) */
export const K = (W1 / (2 * Math.sin(Math.PI / (2 * (2 * N + 1))))) ** 2
export const ZETA = .05                     // 結構本身的阻尼比
export const ZETA_D = .15                   // 裝上阻尼器與斜撐後另外增加的阻尼比
const C0 = 2 * ZETA * K / W1, CD = 2 * ZETA_D * K / W1
export const T_ISO = 3.8, ZETA_ISO = .15    // 隔震後的週期與隔震層阻尼比
const KI = (N + 1) * (2 * Math.PI / T_ISO) ** 2, CI = 2 * ZETA_ISO * Math.sqrt(KI * (N + 1))
export const MT = .4                        // 阻尼球質量（樓層質量的倍數，約為第一模態質量的 6%）
const WT = W1 / 1.06, KT = MT * WT * WT, CT = 2 * .14 * MT * WT

export type Config = { iso: boolean; damp: boolean; tmd: boolean }
export type State = { t: number; x: Float64Array; v: Float64Array; f: Float64Array; iso: boolean; damp: boolean; tmd: boolean; win: number; cur: number; prev: number }
export const makeState = (): State => ({ t: 0, x: new Float64Array(DOF), v: new Float64Array(DOF), f: new Float64Array(DOF), iso: false, damp: false, tmd: false, win: 0, cur: 0, prev: 0 })

/** 起步的第一個週期把振幅漸漸加上去，避免一開始就猛拉一下 */
const ramp = (t: number) => Math.min(1, t / TG)
export const groundAt = (t: number) => D * ramp(t) * Math.sin(WG * t)
const accelAt = (t: number) => -D * ramp(t) * WG * WG * Math.sin(WG * t)

/** 切換裝置：鎖住隔震層時整棟平移回原位，層間位移不跳動 */
export function configure(s: State, c: Config) {
  if (s.iso && !c.iso) { const x = s.x[0], v = s.v[0]; for (let i = 0; i < DOF; i++) { s.x[i] -= x; s.v[i] -= v } }
  if (s.tmd !== c.tmd) { s.x[TMD] = s.x[N]; s.v[TMD] = s.v[N] }
  s.iso = c.iso; s.damp = c.damp; s.tmd = c.tmd
}

/** 前進一小步（半隱式歐拉法）；dt 要小於約 0.003 s 才穩定 */
export function step(s: State, dt: number) {
  const { x, v, f } = s, c = C0 + (s.damp ? CD : 0), ag = accelAt(s.t)
  f.fill(0)
  for (let j = 1; j <= N; j++) { const q = K * (x[j] - x[j - 1]) + c * (v[j] - v[j - 1]); f[j] -= q; f[j - 1] += q }
  if (s.iso) f[0] -= KI * x[0] + CI * v[0]
  if (s.tmd) { const q = KT * (x[TMD] - x[N]) + CT * (v[TMD] - v[N]); f[TMD] -= q; f[N] += q }
  for (let i = s.iso ? 0 : 1; i <= N; i++) { const m = i === N && s.tmd ? 1 - MT : 1; v[i] += (f[i] / m - ag) * dt; x[i] += v[i] * dt }
  if (s.tmd) { v[TMD] += (f[TMD] / MT - ag) * dt; x[TMD] += v[TMD] * dt } else { x[TMD] = x[N]; v[TMD] = v[N] }
  if (!s.iso) { x[0] = 0; v[0] = 0 }
  s.t += dt
}

export const DT = 1 / 600
/** 前進 sec 秒，順便記下每個週期內頂樓位移的最大值 */
export function advance(s: State, sec: number) {
  for (let left = sec; left > 1e-9; left -= DT) {
    step(s, Math.min(DT, left))
    s.cur = Math.max(s.cur, Math.abs(s.x[N])); s.win += Math.min(DT, left)
    if (s.win >= TG) { s.win = 0; s.prev = s.cur; s.cur = 0 }
  }
}
/** 最近一次擺動的頂樓最大位移 m */
export const topPeak = (s: State) => Math.max(s.prev, s.cur)

export type Result = { top: number; drift: number; iso: number; pose: Float64Array }
/** 跑到穩定後量一個週期：頂樓位移、上部樓層最大層間位移、隔震層位移；pose 是頂樓擺到最遠那一瞬間的樣子 */
export function steady(c: Config, settle = 40): Result {
  const s = makeState(); configure(s, c); advance(s, settle)
  let top = 0, drift = 0, iso = 0
  const pose = new Float64Array(DOF)
  for (let t = 0; t < TG; t += DT) {
    step(s, DT)
    if (s.x[N] > top) { top = s.x[N]; pose.set(s.x) }
    for (let j = 1; j <= N; j++) drift = Math.max(drift, Math.abs(s.x[j] - s.x[j - 1]))
    iso = Math.max(iso, Math.abs(s.x[0]))
  }
  return { top, drift, iso, pose }
}
