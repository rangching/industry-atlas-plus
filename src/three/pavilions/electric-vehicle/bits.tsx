/* 電動車館自用元件：轉動同步、拆解內部抬升、實例化、齒輪與管線幾何 */
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { geo, reduced, useMat, type MatName, type V3 } from '../../kit'
import { useStage } from '../../../store'
import { BETA, angle, gearOutline, pitchR, rootR, type P2 } from './geom'

/** 共用時鐘：按「暫停動畫」時停住，所有轉動件與粒子都讀它。起點取等速段 */
export const sim = { t: 5.5 }
export function Clock() { useFrame((_, dt) => { if (!reduced) sim.t += Math.min(dt, .1) }); return null }
/** 把子樹裡靜止的網格（含實例網格）按材質合併，減少繪製次數。會動的子樹要標 userData.live（它自己內部可再包一層 Fuse）；
 *  材質跟著原網格走（高亮、淡出、剖面都照舊），點選仍冒泡到外層零件 */
export function Fuse({ children, shadow }: { children: ReactNode; shadow?: false }) {
  const g = useRef<THREE.Group>(null), made = useRef<[THREE.Mesh, THREE.Mesh][]>([])
  useLayoutEffect(() => {
    const root = g.current!; root.updateWorldMatrix(true, true)
    const back = root.matrixWorld.clone().invert(), bins = new Map<string, THREE.Mesh[]>(), hidden: THREE.Mesh[] = []
    const walk = (o: THREE.Object3D) => { for (const c of o.children) {
      if (c.userData.live) continue
      const m = c as THREE.Mesh
      // 有無 uv 分開裝：mergeGeometries 要求屬性一致（車殼沒有 uv）
      if (m.isMesh && !Array.isArray(m.material)) { const k = m.material.uuid + +m.castShadow + +!!m.geometry.attributes.uv, l = bins.get(k); if (l) l.push(m); else bins.set(k, [m]) }
      walk(c)
    } }
    walk(root)
    for (const list of bins.values()) {
      if (list.length < 2) continue
      const parts = list.flatMap(m => {
        const at = back.clone().multiply(m.matrixWorld), inst = m as THREE.InstancedMesh, one = new THREE.Matrix4()
        return Array.from({ length: inst.isInstancedMesh ? inst.count : 1 }, (_, i) => {
          const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
          for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') q.deleteAttribute(k)
          q.clearGroups()
          if (!inst.isInstancedMesh) return q.applyMatrix4(at)
          inst.getMatrixAt(i, one); return q.applyMatrix4(one.premultiply(at))
        })
      })
      const all = mergeGeometries(parts); parts.forEach(q => q.dispose()); if (!all) continue
      const mesh = new THREE.Mesh(all, list[0].material); mesh.castShadow = shadow ?? list[0].castShadow; mesh.receiveShadow = true
      root.add(mesh); made.current.push([mesh, list[0]]); list.forEach(m => { m.visible = false; hidden.push(m) })
    }
    return () => { made.current.forEach(([m]) => { root.remove(m); m.geometry.dispose() }); made.current = []; hidden.forEach(m => { m.visible = true }) }
  }, [])
  useFrame(() => { for (const [mesh, src] of made.current) mesh.material = src.material })
  return <group ref={g} userData={{ live: true }}>{children}</group>
}
/** 角度＝起始角＋轉速比×車輪轉角 */
export function Turning({ rate, phase = 0, p, children }: { rate: number; phase?: number; p?: V3; children: ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useFrame(() => { g.current!.rotation.z = phase + rate * angle(sim.t) })
  return <group ref={g} position={p} userData={{ live: true }}><Fuse>{children}</Fuse></group>
}
/** 拆解時，零件內部再分開一層（例如掀上蓋、輪子往外拉） */
export function Lift({ by, children }: { by: V3; children: ReactNode }) {
  const g = useRef<THREE.Group>(null), k = useRef(0)
  useFrame((_, dt) => { const t = useStage.getState().explode; k.current = reduced ? t : THREE.MathUtils.damp(k.current, t, 7, dt); g.current!.position.set(by[0] * k.current, by[1] * k.current, by[2] * k.current) })
  return <group ref={g} userData={{ live: true }}><Fuse>{children}</Fuse></group>
}
/** 跨零件的管線：拆解時收起，避免線頭懸空 */
export function Joined({ children }: { children: ReactNode }) { return useStage(s => s.explode < .05) ? <>{children}</> : null }

export type Item = { p: V3; r?: V3; s?: V3 }
/** 相同幾何多處擺放（含旋轉、縮放）：一次繪製 */
export function Inst({ id, make, at, m, shadow = true }: { id: string; make: () => THREE.BufferGeometry; at: Item[]; m: MatName; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    at.forEach((q, i) => { o.position.set(...q.p); o.rotation.set(...(q.r ?? [0, 0, 0])); o.scale.set(...(q.s ?? [1, 1, 1])); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix) })
    ref.current!.instanceMatrix.needsUpdate = true; ref.current!.computeBoundingSphere()
  }, [at])
  return <instancedMesh ref={ref} args={[geo(id, make), undefined, at.length]} material={useMat(m)} castShadow={shadow} receiveShadow />
}
/** 多段直線合併成一個幾何（匯流排、線束、管排） */
export function rods(paths: V3[][], r: number, seg = 8) {
  const up = new THREE.Vector3(0, 1, 0), list: THREE.BufferGeometry[] = []
  for (const p of paths) for (let i = 1; i < p.length; i++) {
    const a = new THREE.Vector3(...p[i - 1]), b = new THREE.Vector3(...p[i]), d = b.clone().sub(a), L = d.length(); if (L < 1e-4) continue
    const g = new THREE.CylinderGeometry(r, r, L + r * 1.2, seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); list.push(g)
  }
  return mergeGeometries(list)
}
const shape = (pts: P2[]) => new THREE.Shape(pts.map(p => new THREE.Vector2(...p)))
export const hole = (x: number, y: number, r: number) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); return h }
const circle = (r: number) => new THREE.Shape().absarc(0, 0, r, 0, Math.PI * 2, false)
/** 沿 z 拉伸並置中 */
export function extrude(s: THREE.Shape, d: number, steps = 1, curve = 24) { return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, steps, curveSegments: curve }).translate(0, 0, -d / 2) }
/** 斜齒輪：齒圈依螺旋角扭轉（兩輪方向相反），大齒輪做輻板、減重孔與輪轂。回傳單一幾何 */
export function helical(z: number, m: number, w: number, hand: 1 | -1, bore: number) {
  const rp = pitchR(z, m), big = z > 30, inner = big ? rootR(z, m) - 2.2 * m : bore
  const s = shape(gearOutline(z, m)); s.holes.push(hole(0, 0, inner))
  const rim = extrude(s, w, 10), pos = rim.attributes.position, k = hand * Math.tan(BETA) / rp
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), a = k * pos.getZ(i), c = Math.cos(a), sn = Math.sin(a); pos.setXY(i, x * c - y * sn, x * sn + y * c) }
  rim.computeVertexNormals()
  if (!big) return rim
  const hub = bore * 1.9, web = circle(inner + m * .3); web.holes.push(hole(0, 0, hub - .005))
  const n = 6, R = (inner + hub) / 2, r = Math.min((inner - hub) * .36, R * Math.sin(Math.PI / n) * .78)
  for (let i = 0; i < n; i++) web.holes.push(hole(R * Math.cos(i / n * Math.PI * 2), R * Math.sin(i / n * Math.PI * 2), r))
  const boss = circle(hub); boss.holes.push(hole(0, 0, bore))
  const bolts = Array.from({ length: n }, (_, i) => { const a = (i + .5) / n * Math.PI * 2; return new THREE.CylinderGeometry(m * .9, m * .9, w * .62, 6).rotateX(Math.PI / 2).translate(hub * .8 * Math.cos(a), hub * .8 * Math.sin(a), 0).toNonIndexed() })
  return mergeGeometries([rim, extrude(web, w * .36, 1, 40), extrude(boss, w * 1.25, 1, 32), ...bolts])
}
/** 直齒錐齒輪（示意）：節圓半徑 R、錐頂距背面 D、齒寬沿軸向 h；+y 指向錐頂 */
export function bevel(z: number, R: number, D: number, h: number) {
  const g = extrude(shape(gearOutline(z, 2 * R / z)), h, 4).translate(0, 0, h / 2), pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) { const k = 1 - pos.getZ(i) / D; pos.setXY(i, pos.getX(i) * k, pos.getY(i) * k) }
  g.rotateX(-Math.PI / 2); g.computeVertexNormals()
  const back = new THREE.CylinderGeometry(R * .72, R * .5, R * .22, 32).translate(0, -R * .11, 0).toNonIndexed()
  return mergeGeometries([g, back])
}
/** 平面圖為圓角矩形的厚板（展示台） */
export function roundSlab(w: number, d: number, h: number, r: number) {
  const s = new THREE.Shape(), x = w / 2, y = d / 2
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y)
  return new THREE.ExtrudeGeometry(s, { depth: h - .06, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -(h - .06) / 2).rotateX(-Math.PI / 2)
}
/** 螺旋彈簧（沿 +y，由 0 到 len） */
export function coil(r: number, len: number, turns: number, d: number) {
  const n = Math.ceil(turns * 20), pts = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, a = u * turns * Math.PI * 2; return new THREE.Vector3(r * Math.cos(a), u * len, r * Math.sin(a)) })
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, d, 8)
}
