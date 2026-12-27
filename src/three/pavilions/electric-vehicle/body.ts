/* 通用四門車殼：用幾條控制曲線放樣，不帶任何品牌特徵。座標同主機（車頭 −x，單位＝場景單位） */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FRONT_X, REAR_X, WC, type P2 } from './geom'

/** 控制點之間用三次曲線平滑內插 */
const curve = (p: P2[]) => (x: number) => {
  if (x <= p[0][0]) return p[0][1]; const n = p.length; if (x >= p[n - 1][0]) return p[n - 1][1]
  let i = 1; while (p[i][0] < x) i++
  const [x0, y0] = p[i - 1], [x1, y1] = p[i], h = x1 - x0, u = (x - x0) / h
  const slope = (k: number) => k === 0 || k === n - 1 ? (p[Math.min(n - 1, k + 1)][1] - p[Math.max(0, k - 1)][1]) / (p[Math.min(n - 1, k + 1)][0] - p[Math.max(0, k - 1)][0]) : (p[k + 1][1] - p[k - 1][1]) / (p[k + 1][0] - p[k - 1][0])
  const m0 = slope(i - 1) * h, m1 = slope(i) * h, u2 = u * u, u3 = u2 * u
  return y0 * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + y1 * (3 * u2 - 2 * u3) + m1 * (u3 - u2)
}
export const BX0 = -5.22, BX1 = 5.38
const W = curve([[BX0, 1.42], [-5.05, 1.8], [-4.55, 2.03], [-3.3, 2.16], [-1.4, 2.13], [1.6, 2.15], [3.3, 2.18], [4.55, 2.06], [5.2, 1.84], [BX1, 1.55]])
const BASE = curve([[BX0, .78], [-4.95, .56], [-4.3, .5], [4.4, .56], [5.0, .68], [BX1, .92]])
const BELT = curve([[BX0, 1.34], [-5.02, 1.6], [-4.4, 1.83], [-3.3, 2.02], [-2.3, 2.16], [0, 2.2], [2.5, 2.27], [4.2, 2.36], [5.15, 2.28], [BX1, 1.98]])
export const GX0 = -2.35, GX1 = 4.35
const ROOF = curve([[GX0, 2.19], [-1.5, 2.85], [-.7, 3.34], [.4, 3.52], [1.6, 3.46], [2.7, 3.2], [3.55, 2.82], [GX1, 2.4]])
const ARCH = .99
export const sill = (x: number) => { let y = BASE(x); for (const c of [FRONT_X, REAR_X]) { const d = x - c; if (Math.abs(d) < ARCH) y = Math.max(y, WC + Math.sqrt(ARCH * ARCH - d * d)) } return y }
/** 下車身半剖面（z≥0）：底緣 → 側面 → 肩線 → 車蓋中線 */
function lower(x: number): P2[] {
  const w = W(x), y0 = sill(x), y1 = Math.max(BELT(x), y0 + .14), h = y1 - y0
  return [[w - .2, y0], [w - .03, y0 + Math.min(.1, h * .2)], [w, y0 + h * .45], [w - .03, y0 + h * .8], [w - .11, y1 - .025], [w - .24, y1 + .02], [(w - .24) * .6, y1 + .07], [0, y1 + .09]]
}
/** 座艙半剖面：腰線 → 側窗 → 車頂邊 → 車頂中線 */
function cabin(x: number): P2[] {
  const w = W(x), yb = BELT(x), yr = Math.max(ROOF(x), yb + .02), b = w - .2, t = b - .46 * Math.min(1, (yr - yb) / 1.1)
  const at = (k: number, j: number): P2 => [b + (t - b) * k, yb + (yr - yb) * j]
  return [at(0, 0), at(.06, .08), at(.82, .86), at(1, .95), [t - .2, yr + .02], [t * .55, yr + .06], [0, yr + .07]]
}
type Pick = (x: number, k: number) => boolean
/** 把一串剖面放樣成左右兩側曲面；keep 挑出要做的格子（分出玻璃與烤漆） */
function loft(xs: number[], sec: (x: number) => P2[], keep: Pick) {
  const rows = xs.map(sec), n = rows[0].length, out: THREE.BufferGeometry[] = []
  for (const side of [1, -1]) {
    const pos: number[] = [], idx: number[] = []
    xs.forEach((x, i) => rows[i].forEach(([z, y]) => pos.push(x, y, side * z)))
    for (let i = 0; i < xs.length - 1; i++) for (let k = 0; k < n - 1; k++) {
      if (!keep((xs[i] + xs[i + 1]) / 2, k)) continue
      const a = i * n + k, b = a + n, c = b + 1, d = a + 1
      if (side > 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); out.push(g)
  }
  return mergeGeometries(out)
}
/** 車頭車尾端面 */
function end(x: number, dir: -1 | 1) {
  const half = lower(x), ring: P2[] = [...half, ...half.slice(0, -1).reverse().map(([z, y]) => [-z, y] as P2)]
  const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length, pos = [x + dir * .05, cy, 0], idx: number[] = []
  ring.forEach(([z, y]) => pos.push(x, y, z))
  ring.forEach((_, i) => { const a = 1 + i, b = 1 + (i + 1) % ring.length; if (dir > 0) idx.push(0, a, b); else idx.push(0, b, a) })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
}
const span = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n)
const tube = (pts: THREE.Vector3[], r: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(8, pts.length * 3), r, 6).toNonIndexed()
/** 側面上高度 y 處的半寬 */
function side(x: number, y: number) {
  const p = lower(x); for (let i = 1; i < 6; i++) if (y <= p[i][1]) { const [z0, y0] = p[i - 1], [z1, y1] = p[i]; return z0 + (z1 - z0) * Math.max(0, (y - y0) / (y1 - y0 || 1)) }
  return p[5][0]
}
export function bodyGeometry() {
  const xs = span(BX0, BX1, 150), gx = span(GX0, GX1, 90)
  const glassAt: Pick = (x, k) => k === 1 ? x > -1.85 && x < 3.55 && Math.abs(x - .52) > .09 && Math.abs(x - 2.45) > .07 : k >= 3 && (x < -.72 || x > 2.15)
  const paint = mergeGeometries([loft(xs, lower, () => true), end(BX0, -1), end(BX1, 1), loft(gx, cabin, (x, k) => !glassAt(x, k))])
  const glass = loft(gx, cabin, glassAt)
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), trim: THREE.BufferGeometry[] = [], lamp: THREE.BufferGeometry[] = [], tail: THREE.BufferGeometry[] = []
  for (const s of [1, -1]) {
    for (const c of [FRONT_X, REAR_X]) trim.push(tube(span(-.95, .95, 24).map(d => { const x = c + d, y = sill(x) + .03; return V(x, y, s * (side(x, y) + .005)) }), .045))
    trim.push(tube(span(FRONT_X + 1.02, REAR_X - 1.02, 16).map(x => V(x, sill(x) + .09, s * (side(x, sill(x) + .09) + .004))), .05))
    for (const x of [-2.05, .52, 2.3]) trim.push(tube(span(0, 1, 10).map(k => { const y = sill(x) + .16 + (BELT(x) - sill(x) - .3) * k; return V(x, y, s * (side(x, y) + .004)) }), .011))
    for (const x of [.14, 1.95]) trim.push(new THREE.BoxGeometry(.3, .06, .05).translate(x, BELT(x) - .3, s * (side(x, BELT(x) - .3) + .012)).toNonIndexed())
  }
  const across = (x: number, y: number, dx: number) => { const w = side(x, y); return span(-1, 1, 20).map(k => V(x + dx * (1 - k * k), y, k * w * .92)) }
  lamp.push(tube(across(BX0 + .09, 1.26, -.15), .045)); tail.push(tube(across(BX1 - .08, 1.86, .14), .05))
  const mirror = [1, -1].map(s => new THREE.SphereGeometry(.17, 16, 12).scale(.8, .7, 1.5).translate(-1.75, BELT(-1.75) + .17, s * (W(-1.75) + .12)).toNonIndexed())
  const uvless = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(g => { const t = g.index ? g.toNonIndexed() : g; t.deleteAttribute('uv'); return t }))
  return { paint: uvless([paint, ...mirror]), glass, trim: uvless(trim), lamp: uvless(lamp), tail: uvless(tail) }
}
