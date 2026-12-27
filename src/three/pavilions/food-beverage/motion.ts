/* 全場景唯一的相位：瓶子、星輪、轉盤、噴嘴、閥與旋蓋頭都由它推導，因此永遠對得上 */
import { V, progress, wheel, wheelAngle } from './line'
import { reduced } from '../../kit'
import type { V3 } from '../../kit'

export const clock = { phase: .2 }
export const tick = (dt: number) => { if (!reduced) clock.phase += V * Math.min(dt, .1) }

export const TAU = Math.PI * 2
export const TOP = .9                      // 工作台面
export const Y0 = .95                      // 瓶底
export const MY = Y0 + .78                 // 瓶口（全線一致）
export const clamp = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x
export const smooth = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u) }
/** 拉伸吹瓶的成形程度 0→1（瓶胚→瓶子） */
export const grow = (s: number) => smooth(.2, .7, progress('blow', s))
export const LP = .36, LB = .78            // 瓶胚長、瓶子長
/** 充填液面 0→1 */
export const fill = (s: number) => clamp((progress('fill', s) - .1) / .76)
export const liquidY = (f: number) => MY - .775 + f * .62
/** 旋蓋輪上，走到這個進度時蓋子鎖到瓶口 */
export const CAP_AT = .45
/** 第 j 個工位目前的方位角與沿輪走過的角度（0–2π，從入口起算） */
export function slot(id: string, j: number) {
  const w = wheel(id), a = wheelAngle(w, clock.phase) + j * TAU / w.n, t = (((w.dir * (a - w.a0)) % TAU) + TAU) % TAU, arc = Math.abs(w.a1 - w.a0)
  return { w, a, t, u: t / arc, x: w.x + Math.cos(a) * w.R, z: w.z + Math.sin(a) * w.R }
}
/** 爆炸圖時各零件的位移；瓶子跟著所在工位走 */
export const EX: Record<string, V3> = {
  'preform-feed': [-1.3, .2, 0], 'heating-oven': [-.9, 1.5, 0], 'blow-mold': [-.6, 0, 1.4], 'bottle-sterilizer': [-.6, .1, 1.7], 'sterile-rinser': [0, 1.2, .1],
  'filling-carousel': [.3, 0, 2], capper: [1.7, .3, .5], 'uht-exchanger': [-1.2, .3, -1.4], 'holding-tube': [.5, .9, -1.8], 'aseptic-isolator': [0, 2.3, -.3],
}
const STATION: [number, string][] = [[0, 'preform-feed'], [.35, 'heating-oven'], [1.6, 'blow-mold'], [wheel('star1').s0 + .6, 'bottle-sterilizer'], [wheel('rinse').s0, 'sterile-rinser'], [wheel('star2').s0 + .6, 'filling-carousel'], [wheel('star3').s0 + .6, 'capper']]
export function offset(s: number, k: number, out: number[]) {
  out[0] = out[1] = out[2] = 0; if (!k) return out
  let prev = EX[STATION[0][1]]
  out[0] = prev[0]; out[1] = prev[1]; out[2] = prev[2]
  for (let i = 1; i < STATION.length; i++) {
    const u = smooth(-.3, .3, s - STATION[i][0]); if (!u) break
    const v = EX[STATION[i][1]]; for (let c = 0; c < 3; c++) out[c] += (v[c] - prev[c]) * u
    prev = v
  }
  out[0] *= k; out[1] *= k; out[2] *= k
  return out
}
