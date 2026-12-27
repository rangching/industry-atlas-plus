/* 本館共用：把同材質的小零件合併成一個網格，省 draw call */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Mesh, geo, type MatName, type V3 } from '../../kit'

export const bx = (a: V3, p: V3, ry = 0, rz = 0) => new THREE.BoxGeometry(...a).rotateZ(rz).rotateY(ry).translate(...p)
export const cy = (rad: number, h: number, p: V3, seg = 12, rx = 0, rz = 0) => new THREE.CylinderGeometry(rad, rad, h, seg).rotateX(rx).rotateZ(rz).translate(...p)
export const ring = (rad: number, t: number, y: number, seg = 72, arc = Math.PI * 2) => new THREE.TorusGeometry(rad, t, 8, seg, arc).rotateX(Math.PI / 2).translate(0, y, 0)
export const around = <G,>(n: number, f: (a: number, i: number) => G, off = 0) => Array.from({ length: n }, (_, i) => f(off + i / n * Math.PI * 2, i))
export const merged = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g))
/** k 是快取鍵（全館唯一）；名稱含 bolt、rail 等的小零件不投影 */
export function M({ k, make, m = 'steel', shadow = true }: { k: string; make: () => THREE.BufferGeometry[]; m?: MatName; shadow?: boolean }) {
  return <Mesh g={geo('steel-' + k, () => merged(make()))} m={m} shadow={shadow && !/bolt|clip|pipe|hose|roll|anchor|head|term|tie|trim|slag|rail/.test(k)} />
}
/** 合併版的工作人員（衣服、帽、面罩各 1 個網格），比例同 kit 的 Person */
export function Worker({ p, r = 0, suit = 'orange', helmet = 'white' }: { p: V3; r?: number; suit?: MatName; helmet?: MatName }) {
  const cap = (rt: number, rb: number, h: number, at: V3, rx = 0, rz = 0) => new THREE.CylinderGeometry(rt, rb, h, 10).rotateX(rx).rotateZ(rz).translate(...at)
  const body = geo('steel-worker', () => merged([cap(.17, .2, .62, [0, 1.08, 0]), cap(.08, .09, .78, [-.1, .39, 0]), cap(.08, .09, .78, [.1, .39, 0]), cap(.055, .06, .6, [-.25, 1.06, .06], -.35, -.12), cap(.055, .06, .6, [.25, 1.06, .06], -.35, .12)]))
  return <group position={p} rotation={[0, r, 0]}>
    <Mesh g={body} m={suit} />
    <Mesh g={geo('steel-worker-head', () => new THREE.SphereGeometry(.145, 16, 12).translate(0, 1.55, 0))} m={helmet} />
    <Mesh g={geo('steel-worker-visor', () => bx([.19, .07, .05], [0, 1.56, .12]))} m="graphite" shadow={false} />
  </group>
}
