/* 本館共用元件：合併網格、實例化動態件、會旋轉的輪子、看得到液體顏色的透明管 */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Ctx, Mesh, geo, useMat, type MatName, type V3 } from '../../kit'
import { wheel, wheelAngle } from './line'
import { clock } from './motion'
import { merged, path, range, type G } from './geom'

/** 一組同材質的小件合併成一個網格 */
export function Bake({ id, m, make, p, shadow = true }: { id: string; m: MatName; make: () => G[]; p?: V3; shadow?: boolean }) {
  return <Mesh g={geo('fb-' + id, () => merged(make()))} m={m} p={p} shadow={shadow} />
}
const o = new THREE.Object3D()
/** 每幀重算矩陣的實例群。set 回傳 false 代表這個實例本幀不畫 */
export function Live({ id, make, m, material, n, set, shadow = false }: { id: string; make: () => G; m?: MatName; material?: THREE.Material; n: number; set: (i: number, o: THREE.Object3D) => boolean | void; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null), named = useMat(m ?? 'steel')
  const run = () => {
    const im = ref.current!
    for (let i = 0; i < n; i++) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); if (set(i, o) === false) o.scale.set(0, 0, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix) }
    im.instanceMatrix.needsUpdate = true
  }
  // 動態實例不計入零件的包圍盒：藏起來的實例不會把點選後的鏡頭中心拉走
  useLayoutEffect(() => { ref.current!.boundingBox = new THREE.Box3(); run() })
  useFrame(run)
  return <instancedMesh ref={ref} args={[geo('fb-' + id, make), undefined, n]} material={material ?? named} frustumCulled={false} castShadow={shadow} receiveShadow raycast={() => null} />
}
/** 可點選的固定實例群（同形狀重複擺放） */
export function Inst({ id, make, at, m, shadow = false }: { id: string; make: () => G; at: [V3, V3?][]; m: MatName; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => { at.forEach(([p, r], i) => { o.position.set(...p); o.rotation.set(...(r ?? [0, 0, 0])); o.scale.set(1, 1, 1); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix) }); ref.current!.instanceMatrix.needsUpdate = true; ref.current!.computeBoundingSphere() }, [at])
  return <instancedMesh ref={ref} args={[geo('fb-' + id, make), undefined, at.length]} material={useMat(m)} castShadow={shadow} receiveShadow />
}
/** 跟著共同相位轉的輪子，原點在輪心 */
export function Turret({ id, children }: { id: string; children: ReactNode }) {
  const g = useRef<THREE.Group>(null), w = wheel(id)
  const run = () => { g.current!.rotation.y = -wheelAngle(w, clock.phase) }
  useLayoutEffect(run); useFrame(run)
  return <group position={[w.x, 0, w.z]}><group ref={g}>{children}</group></group>
}

/* ---------- 液體與透明材質：依零件狀態變淡 ---------- */
const cache = new Map<string, THREE.Material>()
/** 自訂材質；選到別的零件時一起變淡 */
export function useOwn(key: string, make: () => THREE.MeshPhysicalMaterial) {
  const dim = useContext(Ctx) === 'dim', k = key + dim
  let m = cache.get(k)
  if (!m) { const x = make(); if (dim) { x.transparent = true; x.opacity *= .13; x.depthWrite = false; x.emissiveIntensity *= .3 } cache.set(k, m = x) }
  return m
}
export const clearGlass = () => new THREE.MeshPhysicalMaterial({ color: '#cfe8ee', transparent: true, opacity: .13, roughness: .04, metalness: 0, depthWrite: false })
const teaMat = () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .35, emissive: '#3a1a00', emissiveIntensity: .35 })
export const RAW = '#a7a62f', HOT = '#e4501a', COOL = '#c5841f'
/** 沿管路由 colors 依序漸層的液柱 */
function teaG(pts: V3[], colors: string[], r: number, bend: number) {
  const g = new THREE.TubeGeometry(path(pts, bend) as never, Math.max(12, pts.length * 16), r, 10), n = g.attributes.position.count, uv = g.attributes.uv, col = new Float32Array(n * 3), c = colors.map(x => new THREE.Color(x)), t = new THREE.Color()
  for (let i = 0; i < n; i++) { const u = uv.getX(i) * (c.length - 1), k = Math.min(c.length - 2, Math.floor(u)); t.copy(c[k]).lerp(c[k + 1], u - k); col.set([t.r, t.g, t.b], i * 3) }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}
export type Run = { pts: V3[]; colors: string[] }
/** 一批液柱（合併成一個網格），glass>0 時外面套透明管 */
export function Tea({ id, runs, r = .045, glass = 0, bend = .15 }: { id: string; runs: Run[]; r?: number; glass?: number; bend?: number }) {
  const m = useOwn('tea', teaMat), gm = useOwn('glass', clearGlass)
  return <><mesh geometry={geo('fb-tea-' + id, () => merged(runs.map(q => teaG(q.pts, q.colors, r, bend))))} material={m} />
    {glass > 0 && <mesh geometry={geo('fb-teag-' + id, () => merged(runs.map(q => teaG(q.pts, q.colors, glass, bend))))} material={gm} renderOrder={2} />}</>
}
const flowMat = () => new THREE.MeshPhysicalMaterial({ color: '#ffe9b0', emissive: '#ffd27a', emissiveIntensity: .5, roughness: .4 })
/** 液流指示：沿管路前進的小亮點 */
export function Flow({ id, pts, gap = .34, r = .048, bend = .15, speed = .7 }: { id: string; pts: V3[]; gap?: number; r?: number; bend?: number; speed?: number }) {
  const m = useOwn('flow', flowMat)
  const { c, L, n } = useMemo(() => { const c = path(pts, bend), L = c.getLength(); return { c, L, n: Math.floor(L / gap) } }, [id])
  const v = useMemo(() => new THREE.Vector3(), [])
  return <Live id={'bead' + r} make={() => new THREE.SphereGeometry(r, 10, 6).scale(1, 1, 1)} material={m} n={n} set={(i, o) => { c.getPointAt((((i + clock.phase * speed / gap) / n) % 1 + 1) % 1, v); o.position.copy(v) }} />
}
export const around = <T,>(n: number, f: (a: number, i: number) => T) => range(n).map(i => f(i / n * Math.PI * 2, i))
export function useDispose() { useEffect(() => () => { setTimeout(() => { if (!document.querySelector('canvas')) { cache.forEach(m => m.dispose()); cache.clear() } }, 300) }, []) }
