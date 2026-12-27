/* 電動車館的尺寸、傳動與車速：純函式與常數（不依賴 THREE，給模型與測試共用） */
export const S = 2.3                                  // 場景比例：1 m＝2.3 單位
export const WB = 2.9 * S, TRACK = 1.6 * S            // 軸距 2.9 m、輪距 1.6 m
export const TIRE_R = .8, TIRE_W = .54                // 輪胎半徑約 35 cm、胎寬約 23 cm
export const FLOOR = .36                              // 電池包底面（離地約 16 cm）
export const FRONT_X = -WB / 2, REAR_X = WB / 2       // 車頭朝 −x，電驅在後軸
export const WC = TIRE_R                              // 輪心高
export const ROLLER_R = .22, ROLLER_DX = .5           // 後輪下的兩支滾筒
export const ROLLER_Y = WC - Math.sqrt((TIRE_R + ROLLER_R) ** 2 - ROLLER_DX ** 2)
export const EDRIVE_SCALE = 1.5                       // 電驅總成放大倍率（相對於車身比例）

/* ---------- 兩段斜齒輪減速 ---------- */
export const Z1 = 21, Z2 = 62, Z3 = 19, Z4 = 59
export const M1 = .0125, M2 = .0155                   // 模數（場景單位）
export const BETA = 22 * Math.PI / 180                // 螺旋角
export const PHI = 20 * Math.PI / 180                 // 壓力角
export const RATIO = (Z2 / Z1) * (Z4 / Z3)            // 總減速比約 9.17
export const C1 = M1 * (Z1 + Z2) / 2, C2 = M2 * (Z3 + Z4) / 2 // 兩段中心距

export type P2 = [number, number]
/** 兩圓交點（取 y 較大的那個）：距 a 為 ra、距 b 為 rb */
export function meet(a: P2, ra: number, b: P2, rb: number): P2 {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), u = (ra * ra - rb * rb + d * d) / (2 * d), h = Math.sqrt(ra * ra - u * u)
  const x = a[0] + u * dx / d, y = a[1] + u * dy / d, p: P2 = [x - h * dy / d, y + h * dx / d], q: P2 = [x + h * dy / d, y - h * dx / d]
  return p[1] > q[1] ? p : q
}
/* 三根平行軸（沿 z）在 xy 平面的位置：馬達軸、中間軸、車軸 */
export const OUT: P2 = [REAR_X, WC]
export const MOTOR: P2 = [REAR_X - .98, WC + .12]
export const IDLER: P2 = meet(MOTOR, C1, OUT, C2)

/* ---------- 車速：16 秒一個循環（加速 → 等速 → 減速回收 → 停） ---------- */
export const CYCLE = { up: 5, cruise: 4, down: 4.5, stop: 2.5 }
export const PERIOD = CYCLE.up + CYCLE.cruise + CYCLE.down + CYCLE.stop
export const OMEGA = .7                               // 車輪最高角速度 rad/s（放慢很多）
const ease = (u: number) => u * u * (3 - 2 * u), area = (u: number) => u * u * u - u * u * u * u / 2 // area＝ease 的積分
const wrap = (t: number) => ((t % PERIOD) + PERIOD) % PERIOD
/** 目前車速（0–1，1＝循環內最高速） */
export function speed(t: number) {
  const { up, cruise, down } = CYCLE; let s = wrap(t)
  if (s < up) return ease(s / up)
  if ((s -= up) < cruise) return 1
  if ((s -= cruise) < down) return 1 - ease(s / down)
  return 0
}
/** 一個循環內到 s 秒為止，驅動段與回收段各走了多少（speed 的積分） */
function legs(s: number): P2 {
  const { up, cruise, down } = CYCLE
  if (s < up) return [up * area(s / up), 0]
  if ((s -= up) < cruise) return [up / 2 + s, 0]
  const u = Math.min(1, (s - cruise) / down)
  return [up / 2 + cruise, down * (u - area(u))]
}
const FULL = legs(PERIOD - 1e-9)
/** speed 從 0 到 t 的積分（秒） */
export function travel(t: number) { const n = Math.floor(t / PERIOD), [a, b] = legs(wrap(t)); return n * (FULL[0] + FULL[1]) + a + b }
/** 能量粒子走過的量：驅動往前、回收往回 */
export function flow(t: number) { const n = Math.floor(t / PERIOD), [a, b] = legs(wrap(t)); return n * (FULL[0] - FULL[1]) + a - b }
/** 車輪轉角（rad，正值＝往車頭 −x 方向前進） */
export const angle = (t: number) => OMEGA * travel(t)
export type Mode = 'drive' | 'regen' | 'stop'
export function mode(t: number): Mode {
  if (speed(t) < .02) return 'stop'
  return speed(t + .01) < speed(t - .01) - 1e-9 ? 'regen' : 'drive'
}
/* 各轉動件相對車輪的轉速比（正負號＝方向）。外嚙合一次反向一次 */
export const RATE = { wheel: 1, diff: 1, idler: -Z4 / Z3, rotor: RATIO, roller: -TIRE_R / ROLLER_R }

/* ---------- 齒形 ---------- */
const inv = (a: number) => Math.tan(a) - a
export const pitchR = (z: number, m: number) => z * m / 2
export const tipR = (z: number, m: number) => pitchR(z, m) + .9 * m
export const rootR = (z: number, m: number) => pitchR(z, m) - 1.15 * m
/** 漸開線外齒輪端面輪廓（逆時針），第 0 齒中心在 +x */
export function gearOutline(z: number, m: number): P2[] {
  const rp = pitchR(z, m), rb = rp * Math.cos(PHI), ra = tipR(z, m), rf = rootR(z, m), step = Math.PI * 2 / z
  const half = (r: number) => Math.PI / (2 * z) * .95 + inv(PHI) - inv(Math.acos(Math.min(1, rb / r))) // .95＝留齒隙
  const from = Math.max(rb, rf), flank = [0, .25, .5, .75, 1].map(k => from + (ra - from) * k), out: P2[] = []
  for (let i = 0; i < z; i++) {
    const c = i * step, at = (r: number, a: number) => out.push([r * Math.cos(c + a), r * Math.sin(c + a)])
    if (rf < from) at(rf, -half(from))
    flank.forEach(r => at(r, -half(r))); [...flank].reverse().forEach(r => at(r, half(r)))
    if (rf < from) at(rf, half(from))
    at(rf, step / 2)
  }
  return out
}
const frac = (v: number) => ((v % 1) + 1) % 1
/** 齒在接觸方向 dir 上的相位（0＝齒中心對著 dir） */
export const toothAt = (dir: number, rot: number, z: number) => frac((dir - rot) * z / (Math.PI * 2))
/** 讓 B 輪的齒槽剛好對上 A 輪的齒：回傳 B 的起始角。dir＝由 A 軸指向 B 軸的方位角 */
export const meshPhase = (rotA: number, zA: number, zB: number, dir: number) => dir + Math.PI - frac(.5 - toothAt(dir, rotA, zA)) * Math.PI * 2 / zB
export const bearing = (a: P2, b: P2) => Math.atan2(b[1] - a[1], b[0] - a[0])
/* 四個齒輪的起始角：車軸大齒輪 0 → 中間軸小齒輪；中間軸大齒輪 0 → 馬達軸小齒輪 */
export const PHASE = { g4: 0, g3: meshPhase(0, Z4, Z3, bearing(OUT, IDLER)), g2: 0, g1: meshPhase(0, Z2, Z1, bearing(IDLER, MOTOR)) }

/* ---------- 電池包 ---------- */
export const PACK = { x0: -2.35, x1: 1.72, z: 1.45, y0: FLOOR, y1: .66 }
export const MODULE_X = [-1.89, -1.27, -.65, -.03, .59], MODULE_Z = [-.63, .63]
