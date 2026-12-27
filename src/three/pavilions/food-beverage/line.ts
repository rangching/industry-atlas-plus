/* 瓶子走的路：一條線＋一串互相外切、反向旋轉的輪子。所有瓶子共用一個相位 s，因此星輪、轉盤與瓶子不會錯位。
   俯視平面 xz；每個輪子的凹槽間距（沿節圓）都等於 P，所以線速度相同、角速度＝V÷R。 */
export const P = .44                                  // 相鄰兩瓶沿路徑的距離
export const V = .55                                  // 瓶子線速度（場景單位／秒，慢動作）
export type Wheel = { id: string; n: number; R: number; x: number; z: number; dir: 1 | -1; a0: number; a1: number; s0: number; s1: number }
const R = (n: number) => n * P / (2 * Math.PI)
/** 起點直線（瓶胚進加熱爐）→ 各輪 → 出口直線。turn 是下一個輪心相對這個輪心的方位（度，0＝+x，90＝+z） */
const SPEC: [string, number, number][] = [
  ['blow', 12, 48], ['star1', 7, -38], ['sterilize', 11, 34], ['rinse', 11, -38], ['star2', 7, 40], ['fill', 22, -36], ['star3', 7, 44], ['cap', 9, 0],
]
export const START: [number, number] = [-6.3, -1.1]  // 瓶胚進爐的位置，沿 +x 前進
const BLOW_X = -3.7
export const WHEELS: Wheel[] = []
const rad = Math.PI / 180, wrap = (a: number, dir: 1 | -1) => { const t = 2 * Math.PI; return dir > 0 ? ((a % t) + t) % t : -((((-a) % t) + t) % t) }
{ // dir＝+1 表示方位角（atan2(z,x)）遞增；直線沿 +x 從輪子的 −z 側切入時為 +1
  let x = BLOW_X, z = START[1] + R(12), dir: 1 | -1 = 1, a0 = -Math.PI / 2, s = BLOW_X - START[0]
  SPEC.forEach(([id, n, turn], i) => {
    const r = R(n), last = i === SPEC.length - 1
    const out = last ? dir * -Math.PI / 2 : turn * rad   // 最後一輪在切線朝 +x 的地方離開
    const a1 = a0 + wrap(out - a0, dir), s1 = s + Math.abs(a1 - a0) * r
    WHEELS.push({ id, n, R: r, x, z, dir, a0, a1, s0: s, s1 })
    if (!last) { const d = r + R(SPEC[i + 1][1]); x += Math.cos(turn * rad) * d; z += Math.sin(turn * rad) * d }
    s = s1; a0 = turn * rad + Math.PI; dir = -dir as 1 | -1
  })
}
export const wheel = (id: string) => WHEELS.find(w => w.id === id)!
const END = WHEELS[WHEELS.length - 1]
export const EXIT = { x: END.x + Math.cos(END.a1) * END.R, z: END.z + Math.sin(END.a1) * END.R, s: END.s1 }
export const OUT_LEN = 1.7                            // 出口輸送帶長度
export const LEN = Math.floor((EXIT.s + OUT_LEN) / P) * P // 全長取 P 的整數倍，循環時不跳格
export const COUNT = Math.round(LEN / P)              // 同時在線上的瓶數
/** 路徑長 s 處的位置 */
export function at(s: number): [number, number] {
  if (s <= WHEELS[0].s0) return [START[0] + s, START[1]]
  const w = WHEELS.find(q => s <= q.s1)
  if (!w) return [EXIT.x + s - EXIT.s, EXIT.z]
  const a = w.a0 + w.dir * (s - w.s0) / w.R
  return [w.x + Math.cos(a) * w.R, w.z + Math.sin(a) * w.R]
}
/** 第 k 支瓶子在相位 φ（0–LEN）時的路徑長 */
export const bottleS = (k: number, phase: number) => (((k * P + phase) % LEN) + LEN) % LEN
/** 輪子凹槽 0 的方位角：和「剛好走到入口的那一支」對齊；凹槽 j 在 ＋ j × 2π／n */
export const wheelAngle = (w: Wheel, phase: number) => w.a0 + w.dir * (phase - w.s0) / w.R
/** 在某個輪子上走了幾成（<0 還沒到，>1 已離開） */
export const progress = (id: string, s: number) => { const w = wheel(id); return (s - w.s0) / (w.s1 - w.s0) }
