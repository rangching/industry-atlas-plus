/* 固定不動的同材質小件先合併成一個幾何，省繪製呼叫 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
type P3 = [number, number, number]
type P2 = [number, number]
export const merged = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g))
export const bx = (a: P3, p: P3, rz = 0, ry = 0): THREE.BufferGeometry => new THREE.BoxGeometry(...a).rotateZ(rz).rotateY(ry).translate(...p)
export const rb = (a: P3, p: P3, r = .02): THREE.BufferGeometry => new RoundedBoxGeometry(...a, 2, Math.min(r, ...a.map(v => v / 2.05))).translate(...p)
export const cy = (r: number, h: number, p: P3, axis: 'x' | 'y' | 'z' = 'y', seg = 20, r2 = r): THREE.BufferGeometry => {
  const g = new THREE.CylinderGeometry(r, r2, h, seg); if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return g.translate(...p)
}
export const ball = (r: number, p: P3, w = 20, h = 14): THREE.BufferGeometry => new THREE.SphereGeometry(r, w, h).translate(...p)
export const torus = (r: number, t: number, p: P3, axis: 'x' | 'y' | 'z' = 'z', arc = Math.PI * 2): THREE.BufferGeometry => {
  const g = new THREE.TorusGeometry(r, t, 8, 36, arc); if (axis === 'x') g.rotateY(Math.PI / 2); if (axis === 'y') g.rotateX(Math.PI / 2); return g.translate(...p)
}
/** 兩點間的圓桿 */
export function rod(a: P3, b: P3, r: number, seg = 8): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), L = d.length()
  const g = new THREE.CylinderGeometry(r, r, L, seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
}
/** 沿 x 拉伸的斷面：pts 為 [z, y]，holes 為同格式的孔；封閉實體，可以被剖切 */
export function slabX(pts: P2[], x0: number, x1: number, holes: P2[][] = []): THREE.BufferGeometry {
  const v = (q: P2[]) => q.map(([z, y]) => new THREE.Vector2(-z, y)), sh = new THREE.Shape(v(pts))
  for (const h of holes) sh.holes.push(new THREE.Path(v(h)))
  return new THREE.ExtrudeGeometry(sh, { depth: x1 - x0, bevelEnabled: false, curveSegments: 24 }).rotateY(Math.PI / 2).translate(x0, 0, 0)
}
export const rect = (w: number, h: number, cz = 0, cyy = 0): P2[] => [[cz - w / 2, cyy - h / 2], [cz + w / 2, cyy - h / 2], [cz + w / 2, cyy + h / 2], [cz - w / 2, cyy + h / 2]]
export const circle = (r: number, cz = 0, cyy = 0, n = 32): P2[] => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [cz + Math.cos(a) * r, cyy + Math.sin(a) * r] as P2 })
/** 幾個圓的外包絡（連桿板外形），在 xy 平面，厚度沿 z */
export function link(circles: [number, number, number][], t: number): THREE.BufferGeometry {
  const pts: P2[] = circles.flatMap(([x, y, r]) => circle(r, x, y, 20))
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: P2[]) => { const h: P2[] = []; for (const p of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p) } h.pop(); return h }
  const hull = [...half(pts), ...half([...pts].reverse())]
  return new THREE.ExtrudeGeometry(new THREE.Shape(hull.map(q => new THREE.Vector2(...q))), { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2)
}
/** 把畫面上很小的網格移出陰影運算，省繪製呼叫 */
export function trimShadows(root: THREE.Object3D, min: number) {
  root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere!.radius < min) m.castShadow = false })
}
