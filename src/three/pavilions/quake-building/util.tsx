/* 版面尺寸、合併幾何的小工具，以及跟著模擬移動的群組 */
import { useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useStage } from '../../../store'
import { Ctx, geo, reduced, useMat, type MatName, type V3 } from '../../kit'
import type { PartState } from '../../kit/materials'

export const range = (n: number) => Array.from({ length: n }, (_, i) => i)
/* 模型 1 單位約 6.25 m；樓層、接頭與元件刻意放大，方便看清楚 */
export const Y0 = 2.68, H = .56          // 隔震層上底板的頂面（＝地面高度）、樓層高
export const yf = (i: number) => Y0 + i * H
export const XS = [-1.8, -.6, .6, 1.8], ZS = [-1.1, 0, 1.1]
export const RAFT = 1.85                  // 筏式基礎頂面

/* ---------- 合併幾何 ---------- */
export const merged = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g))!
export const bx = (a: V3, p: V3, rz = 0, ry = 0) => new THREE.BoxGeometry(...a).rotateZ(rz).rotateY(ry).translate(...p)
export const cy = (r: number, h: number, p: V3, axis: 'x' | 'y' | 'z' = 'y', seg = 14) => { const g = new THREE.CylinderGeometry(r, r, h, seg); if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return g.translate(...p) }
export const ext = (pts: [number, number][], depth: number, z = 0) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(...q))), { depth, bevelEnabled: false }).translate(0, 0, z - depth / 2)
/** 合併好的幾何直接畫成一個網格 */
export function G({ id, make, m, p, r, shadow = true }: { id: string; make: () => THREE.BufferGeometry[]; m: MatName; p?: V3; r?: V3; shadow?: boolean }) {
  return <mesh geometry={geo('qb-' + id, () => merged(make()))} material={useMat(m)} position={p} rotation={r} castShadow={shadow} receiveShadow />
}

/* ---------- 扇形實體：隔震墊剖開四分之一時，切面保留橡膠、鋼板、鉛心本色才分得出層次 ---------- */
export function sector(ri: number, ro: number, y0: number, y1: number, open: boolean, seg = 56) {
  const from = open ? Math.PI / 2 : 0, len = open ? Math.PI * 1.5 : Math.PI * 2, n = Math.round(seg * len / (Math.PI * 2))
  const prof = [[ri, y0], [ro, y0], [ro, y1], [ri, y1]].map(([r, y]) => new THREE.Vector2(r, y))
  const out: THREE.BufferGeometry[] = [0, 1, 2, 3].map(i => new THREE.LatheGeometry([prof[i], prof[(i + 1) % 4]], n, from, len))
  if (open) for (const [a, turn] of [[0, Math.PI / 2], [Math.PI / 2, 0]]) { // 兩個切面：＋z 與 ＋x 半平面
    const g = new THREE.PlaneGeometry(ro - ri, y1 - y0).rotateY(turn).translate(Math.sin(a) * (ri + ro) / 2, (y0 + y1) / 2, Math.cos(a) * (ri + ro) / 2)
    out.push(g)
  }
  return merged(out)
}

/* ---------- 群組 ---------- */
const stateOf = (id: string) => (s: ReturnType<typeof useStage.getState>): PartState => s.part === id || s.lit.includes(id) ? 'on' : s.hover === id ? 'hover' : s.part != null || s.lit.length > 0 ? 'dim' : 'normal'
/** 建築裡的同類構件：和放大樣本一起亮起、點了也選到同一個零件（鏡頭飛到樣本） */
export function Echo({ id, children }: { id: string; children: ReactNode }) {
  const state = useStage(stateOf(id))
  const stop = (e: ThreeEvent<MouseEvent>) => { if (e.delta > 6) return; e.stopPropagation(); useStage.getState().select(id) }
  return <Ctx.Provider value={state}><group onClick={stop} onPointerOver={e => { e.stopPropagation(); useStage.setState({ hover: id }) }} onPointerOut={() => useStage.getState().hover === id && useStage.setState({ hover: null })}>{children}</group></Ctx.Provider>
}
/** 選到 ids 裡的零件時，這一群（不可點的結構）變淡，才不擋住主角 */
export function Fade({ ids, children }: { ids: string[]; children: ReactNode }) {
  const dim = useStage(s => s.part != null && ids.includes(s.part)), outer = useContext(Ctx)
  return <Ctx.Provider value={dim ? 'dim' : outer}>{children}</Ctx.Provider>
}
/** 選到同伴零件時，這一群也保持原色（阻尼球和懸吊系統要一起看，質量塊才不像浮在空中） */
export function Keep({ with: id, children }: { with: string; children: ReactNode }) {
  const on = useStage(s => s.part === id), outer = useContext(Ctx)
  return <Ctx.Provider value={on ? 'normal' : outer}>{children}</Ctx.Provider>
}
/** 跟著「拆解」滑桿移動 */
export function Lift({ by, children }: { by: V3; children: ReactNode }) {
  const g = useRef<THREE.Group>(null), k = useRef(0)
  useFrame((_, dt) => { const t = useStage.getState().explode; k.current = reduced ? t : THREE.MathUtils.damp(k.current, t, 7, dt); g.current!.position.set(by[0] * k.current, by[1] * k.current, by[2] * k.current) })
  return <group ref={g}>{children}</group>
}
/** 水平移動：x＝get() */
export function Slide({ get, p = [0, 0, 0], children }: { get: () => number; p?: V3; children: ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useFrame(() => { g.current!.position.x = p[0] + get() })
  return <group ref={g} position={p}>{children}</group>
}
/** 剪切變形：y＝y0 的面移 bottom()，y＝y0+h 的面移 top()，中間線性（柱子傾斜、橡膠墊剪切）。子物件用同一套座標 */
export function Shear({ y0, h, bottom, top, children }: { y0: number; h: number; bottom: () => number; top: () => number; children: ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useLayoutEffect(() => { g.current!.matrixAutoUpdate = false }, [])
  useFrame(() => {
    const a = bottom(), s = (top() - a) / h, o = g.current!
    o.matrix.set(1, s, 0, a - s * y0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); o.matrixWorldNeedsUpdate = true
  })
  return <group ref={g}>{children}</group>
}
