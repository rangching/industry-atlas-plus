/* 本館用的幾何小工具：固定不動的小件依材質合併，省繪製呼叫 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { V3 } from '../../kit'

export type G = THREE.BufferGeometry
export const merged = (list: G[]) => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g))
export const range = (n: number) => Array.from({ length: n }, (_, i) => i)
export const bx = (a: V3, p: V3, ry = 0, rz = 0, rx = 0) => new THREE.BoxGeometry(...a).rotateX(rx).rotateZ(rz).rotateY(ry).translate(...p)
export const rb = (a: V3, p: V3, b = .02) => new RoundedBoxGeometry(a[0], a[1], a[2], 2, Math.min(b, ...a.map(v => v / 2.05))).translate(...p)
export const cy = (r: number, h: number, p: V3, axis: 'x' | 'y' | 'z' = 'y', seg = 16, r2 = r) => { const g = new THREE.CylinderGeometry(r, r2, h, seg); if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return g.translate(...p) }
export const torus = (r: number, t: number, p: V3, axis: 'x' | 'y' | 'z' = 'y', arc = Math.PI * 2) => { const g = new THREE.TorusGeometry(r, t, 8, 40, arc); if (axis === 'y') g.rotateX(-Math.PI / 2); if (axis === 'x') g.rotateY(Math.PI / 2); return g.translate(...p) }
/** 兩點間的圓桿 */
export function rod(a: V3, b: V3, r: number, seg = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
}
/** 圓角轉彎的管路中心線 */
export function path(pts: V3[], bend = .15) {
  const v = pts.map(q => new THREE.Vector3(...q)), p = new THREE.CurvePath<THREE.Vector3>()
  let prev = v[0]
  for (let i = 1; i < v.length - 1; i++) {
    const inn = v[i].clone().sub(v[i - 1]), out = v[i + 1].clone().sub(v[i]), k = Math.min(bend, inn.length() / 2, out.length() / 2)
    const a = v[i].clone().addScaledVector(inn.normalize(), -k), b = v[i].clone().addScaledVector(out.normalize(), k)
    p.add(new THREE.LineCurve3(prev, a)); p.add(new THREE.QuadraticBezierCurve3(a, v[i], b)); prev = b
  }
  p.add(new THREE.LineCurve3(prev, v[v.length - 1]))
  return p
}
export const pipeG = (pts: V3[], r: number, bend = .15) => new THREE.TubeGeometry(path(pts, bend) as never, Math.max(8, pts.length * 14), r, 10)
/** 旋轉體（沿 +y），輪廓為 [半徑, 高] */
export const spun = (pts: [number, number][], p: V3 = [0, 0, 0], seg = 24) => mergeGeometries(pts.slice(1).map((q, i) => new THREE.LatheGeometry([new THREE.Vector2(...pts[i]), new THREE.Vector2(...q)], seg))).translate(...p)
/** 水平板：輪廓為 [x, z] 點列，厚度沿 y，中心在 y */
export function slabG(pts: [number, number][], th: number, y: number, holes: [number, number][][] = []) {
  const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))
  for (const h of holes) sh.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))))
  return new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -th / 2).rotateX(-Math.PI / 2).translate(0, y, 0)
}
export const circle = (r: number, n = 48, cx = 0, cz = 0, cw = false): [number, number][] => range(n).map(i => { const a = (cw ? -i : i) / n * Math.PI * 2; return [cx + r * Math.cos(a), cz + r * Math.sin(a)] })
/** 星輪／夾瓶盤：節圓 R 上開 n 個半圓槽（槽半徑 g），外徑 ro；槽 0 在 +x */
export function starPts(R: number, ro: number, n: number, g: number): [number, number][] {
  const out: [number, number][] = [], d = Math.acos((ro * ro - R * R - g * g) / (2 * R * g)), psi = Math.atan2(g * Math.sin(d), R + g * Math.cos(d)), step = Math.PI * 2 / n
  for (let j = 0; j < n; j++) {
    const f = j * step
    for (let k = 0; k <= 12; k++) { const b = f - d - (Math.PI * 2 - 2 * d) * k / 12; out.push([R * Math.cos(f) + g * Math.cos(b), R * Math.sin(f) + g * Math.sin(b)]) }
    for (let k = 1; k < 6; k++) { const a = f + psi + (step - 2 * psi) * k / 6; out.push([ro * Math.cos(a), ro * Math.sin(a)]) }
  }
  return out
}
