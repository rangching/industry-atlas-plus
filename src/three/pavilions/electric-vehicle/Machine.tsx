import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Box, Ctx, Cyl, Many, Mesh, Part, Pipe, geo, reduced, type MatName, type V3 } from '../../kit'
import { Bellows, Bolts, Cut, Frame, Plate, Strut, Turn, Whole, disc, tube } from '../../kit/solid'
import type { SceneDef } from '../../Stage'
import { useStage } from '../../../store'
import { Clock, Fuse, Inst, Joined, Lift, Turning, bevel, coil, extrude, helical, hole, rods, roundSlab, sim, type Item } from './bits'
import { bodyGeometry } from './body'
import { FRONT_X, IDLER, M1, M2, MODULE_X, MODULE_Z, MOTOR, OUT, PACK, PHASE, RATE, REAR_X, ROLLER_DX, ROLLER_R, ROLLER_Y, TRACK, WC, Z1, Z2, Z3, Z4, flow, mode, type P2 } from './geom'

/* 滑板底盤與電驅總成（通用示意）。車頭 −x、左側 +z，後輪驅動，停在後輪滾筒上。
   電驅總成放大約 1.5 倍、轉速放慢很多、線路簡化。 */
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const TAU = Math.PI * 2
const [MX, MY] = MOTOR, [IX, IY] = IDLER, [OX, OY] = OUT
const HZ = TRACK / 2                       // 輪胎中心面
const G1Z = .16, G2Z = .31, DZ = .52       // 兩段齒輪與差速器的 z
const polar = (r: number, a: number, z = 0): V3 => [r * Math.cos(a), r * Math.sin(a), z]
const V = (p: number[]) => new THREE.Vector3(...p)

/** 和某個零件同樣的高亮與點選（用在零件本體以外的同組物件，讓鏡頭只框住本體） */
function Same({ id, children }: { id: string; children: ReactNode }) {
  const state = useStage(s => s.part === id || s.lit.includes(id) ? 'on' : s.hover === id ? 'hover' : s.part != null || s.lit.length > 0 ? 'dim' : 'normal')
  return <Ctx.Provider value={state}><group onClick={(e: ThreeEvent<MouseEvent>) => { if (e.delta > 6) return; e.stopPropagation(); useStage.getState().select(id) }}
    onPointerOver={e => { e.stopPropagation(); useStage.setState({ hover: id }) }} onPointerOut={() => useStage.getState().hover === id && useStage.setState({ hover: null })}>{children}</group></Ctx.Provider>
}
const Rods = ({ id, paths, r, m }: { id: string; paths: () => V3[][]; r: number; m: MatName }) => <Mesh g={geo('ev-r-' + id, () => rods(paths(), r))} m={m} />
const Solid = ({ id, make, m, p, r }: { id: string; make: () => THREE.BufferGeometry; m: MatName; p?: V3; r?: V3 }) => <Mesh g={geo('ev-' + id, make)} m={m} p={p} r={r} />

/* ================= 電池包 ================= */
const CELL_AT: Item[] = [], TERM_AT: Item[] = [], BAR_AT: Item[] = [], END_AT: Item[] = [], TIE_AT: Item[] = []
for (const x of MODULE_X) for (const z of MODULE_Z) {
  for (const s of [-1, 1]) END_AT.push({ p: [x + s * .292, .545, z] })
  for (const s of [-1, 1]) TIE_AT.push({ p: [x, .53, z + s * .578] })
  for (const rz of [-.285, .285]) for (const i of range(10)) {
    const cx = x + (i - 4.5) * .056
    CELL_AT.push({ p: [cx, .538, z + rz] }); TERM_AT.push({ p: [cx, .624, z + rz - .2] }, { p: [cx, .624, z + rz + .2] })
    if (i < 9) BAR_AT.push({ p: [cx + .028, .634, z + rz + (i % 2 ? .2 : -.2)] })
  }
  BAR_AT.push({ p: [x + .252, .634, z], s: [.45, 1, 5.4] })
}
function Battery() {
  const harness = (): V3[][] => MODULE_X.flatMap((x, i) => MODULE_Z.map(z => [[x, .63, z * .22], [x, .652, z * .06 - .02 + i * .008], [1.0, .652, -.02 + i * .008], [1.18, .52, -.3]] as V3[]))
  const serp = (): V3[][] => [-1, 1].map(s => range(11).map(i => [-2.14 + Math.floor((i + 1) / 2) * .6, .448, (Math.floor(i / 2) % 2 ? .08 : 1.28) * s] as V3))
  return <Part id="battery-pack" label={[-1.3, .85, 1.45]} view={[.35, .9, .75]} dist={8.6}><Fuse>
    {/* 鋁擠托盤：底板、側樑、模組間隔板 */}
    <Box a={[4.07, .05, 2.9]} p={[-.315, PACK.y0 + .025, 0]} m="alu" bevel={.012} />
    <Frame a={[4.07, .29, 2.9]} th={.11} p={[-.315, .515, 0]} m="alu" />
    <Many a={[3.9, .012, .006]} at={[-1.452, 1.452].flatMap(z => [.45, .52, .59].map(y => [-.315, y, z] as V3))} m="grey" />
    <Many a={[.006, .012, 2.7]} at={[PACK.x0 - .002, PACK.x1 + .002].flatMap(x => [.45, .52, .59].map(y => [x, y, 0] as V3))} m="grey" />
    <Many a={[.035, .1, 2.68]} at={[-2.21, -1.58, -.96, -.34, .28, .92].map(x => [x, .46, 0] as V3)} m="alu" />
    <Many shape="cyl" a={[.035, .035, .02]} at={[-1.39, 1.39].flatMap(z => range(9).map(i => [PACK.x0 + .2 + i * .46, .665, z] as V3))} m="darksteel" />
    {/* 底部冷板與流道 */}
    <Box a={[3.16, .03, 2.66]} p={[-.65, .428, 0]} m="turned" /><Rods id="serp" paths={serp} r={.016} m="fluid" />
    {[-.42, .42].map(z => <group key={z}><Cyl a={[.05, .05, .2]} axis="x" p={[PACK.x0 - .06, .49, z]} m="alu" /><Cyl a={[.062, .062, .05]} axis="x" p={[PACK.x0 - .02, .49, z]} m="darksteel" seg={12} /></group>)}
    {/* 模組、電芯、端子與匯流排 */}
    <Lift by={[0, .55, 0]}>
      <Inst id="ev-cell" make={() => new THREE.BoxGeometry(.049, .162, .545)} at={CELL_AT} m="alu" />
      <Inst id="ev-term" make={() => new THREE.CylinderGeometry(.015, .018, .016, 8)} at={TERM_AT} m="turned" shadow={false} />
      <Inst id="ev-bus" make={() => new THREE.BoxGeometry(.07, .008, .05)} at={BAR_AT} m="copper" shadow={false} />
      <Inst id="ev-end" make={() => new THREE.BoxGeometry(.022, .19, 1.16)} at={END_AT} m="graphite" />
      <Inst id="ev-tie" make={() => new THREE.BoxGeometry(.56, .04, .012)} at={TIE_AT} m="darksteel" shadow={false} />
      <Rods id="harness" paths={harness} r={.006} m="graphite" /><Box a={[2.9, .012, .09]} p={[-.45, .645, 0]} m="graphite" />
    </Lift>
    <Lift by={[0, .7, 0]}>
      {/* 電池管理主機板 */}
      <group position={[1.28, 0, -.72]}>
        <Box a={[.56, .022, 1.0]} p={[0, .475, 0]} m="pcb" />
        <Many shape="cyl" a={[.018, .018, .06]} at={[[-.24, .44, -.45], [.24, .44, -.45], [-.24, .44, .45], [.24, .44, .45]]} m="brass" />
        <Many a={[.1, .03, .1]} at={[[-.1, .5, -.2], [.1, .5, .15], [-.08, .5, .25]]} m="ink" />
        <Many a={[.035, .02, .06]} at={range(18).map(i => [-.2 + (i % 6) * .08, .495, -.42 + Math.floor(i / 6) * .09] as V3)} m="graphite" />
        <Many a={[.07, .06, .11]} at={range(5).map(i => [-.24, .515, -.3 + i * .15] as V3)} m="white" /><Plate lines={['BMS']} a={[.2, .09]} p={[.1, .492, -.08]} r={[-Math.PI / 2, 0, 0]} />
      </group>
      {/* 高壓接線盒：接觸器、熔絲、分流器 */}
      <group position={[1.33, 0, .6]}>
        <Box a={[.6, .05, 1.1]} p={[0, .44, 0]} m="graphite" bevel={.012} /><Frame a={[.62, .08, 1.12]} th={.025} p={[0, .5, 0]} m="graphite" />
        {[-.22, .1].map(z => <group key={z} position={[-.08, 0, z]}><Turn pts={disc(.1, .12)} p={[0, .53, 0]} m="anod" seg={28} /><Turn pts={disc(.075, .03)} p={[0, .6, 0]} m="white" seg={28} />{[-.05, .05].map(x => <Cyl key={x} a={[.018, .018, .05]} p={[x, .63, 0]} m="copper" seg={8} />)}</group>)}
        <Box a={[.09, .08, .26]} p={[.17, .51, -.12]} m="white" bevel={.02} /><Many a={[.11, .09, .035]} at={[[.17, .51, -.26], [.17, .51, .02]]} m="brass" />
        <Box a={[.34, .03, .09]} p={[0, .49, .38]} m="copper" /><Box a={[.1, .05, .1]} p={[0, .51, .38]} m="graphite" bevel={.01} />
        <Rods id="jb" paths={() => [[[-.08, .635, -.22], [.17, .62, -.22], [.17, .55, -.12]], [[-.08, .635, .1], [-.08, .635, .38], [-.16, .5, .38]]]} r={.014} m="copper" />
      </group>
    </Lift>
    <Box a={[.07, .13, .34]} p={[PACK.x1 + .02, .57, -.45]} m="orange" bevel={.02} />
    {/* 上蓋：剖開時後半掀掉 */}
    <Lift by={[0, 1.25, 0]}>
      <Cut at={[-.9, .7, 0]} a={[1, 0, 0]} reach={2.8}>
        <Box a={[4.07, .03, 2.9]} p={[-.315, .688, 0]} m="enamel" /><Frame a={[4.09, .05, 2.92]} th={.03} p={[-.315, .662, 0]} m="enamel" />
        <Many a={[.09, .018, 2.5]} at={range(8).map(i => [-2.05 + i * .5, .708, 0] as V3)} m="enamel" />
        <Many shape="cyl" a={[.028, .028, .025]} at={[-1.38, 1.38].flatMap(z => range(9).map(i => [PACK.x0 + .2 + i * .46, .71, z] as V3))} m="darksteel" />
        <Plate lines={['HIGH VOLTAGE', 'BATTERY PACK']} a={[.66, .34]} p={[-1.55, .72, .35]} r={[-Math.PI / 2, 0, 0]} fg="#23302f" bg="#efb91f" />
      </Cut>
    </Lift>
  </Fuse></Part>
}

/* ================= 定子與馬達殼 ================= */
const SLOT = TAU / 48, LAYERS = [.306, .33, .354, .378]
function lamination() {
  const s = new THREE.Shape().absarc(0, 0, .46, 0, TAU, false), h = new THREE.Path(), w = .03
  h.moveTo(.29, 0)
  for (let i = 0; i < 48; i++) {
    const c = (i + .5) * SLOT
    for (const [r, a] of [[.29, i * SLOT], [.29, c - w], [.393, c - w], [.393, c + w], [.29, c + w]] as const) h.lineTo(r * Math.cos(a), r * Math.sin(a))
  }
  h.closePath(); s.holes.push(h); return extrude(s, .48, 1, 48)
}
const BARS: Item[] = range(48).flatMap(i => LAYERS.map(r => { const a = (i + .5) * SLOT; return { p: polar(r, a, -.38), r: [0, 0, a] as V3 } }))
/** 髮夾端部（跨 6 槽的 U 形彎）與另一端扭接焊點 */
const crowns = (): V3[][] => range(48).flatMap(i => [0, 2].map(k => { const a = (i + .5) * SLOT; return [polar(LAYERS[k], a, -.64), polar(LAYERS[k], a + .012, -.675), polar((LAYERS[k] + LAYERS[k + 1]) / 2, a + 3 * SLOT, -.75 + k * .012), polar(LAYERS[k + 1], a + 6 * SLOT - .012, -.675), polar(LAYERS[k + 1], a + 6 * SLOT, -.64)] }))
const twists = (): V3[][] => range(48).flatMap(i => LAYERS.map((r, k) => { const a = (i + .5) * SLOT; return [polar(r, a, -.11), polar(r, a, -.075), polar(r, a + (k % 2 ? -1.5 : 1.5) * SLOT, -.025)] }))
const WELDS: Item[] = range(96).map(i => ({ p: polar(i % 2 ? .318 : .366, (i >> 1) * SLOT + SLOT * (i % 2 ? 2 : 0), -.018) }))
const PHASE_X = [2.62, 2.7, 2.78].map(x => x - MX)
const LEAD_A = (i: number) => (96 + i * 9) * Math.PI / 180
const leads = (): V3[][] => PHASE_X.map((x, i) => [polar(.39, LEAD_A(i), -.73), polar(.545, LEAD_A(i), -.72 + i * .012), [x - .16, .56 - i * .008, -.71 + i * .012], [x, .57, -.71], [x, .6, -.71]])
function ringShape(ro: number, ri: number) { const s = new THREE.Shape().absarc(0, 0, ro, 0, TAU, false); s.holes.push(hole(0, 0, ri)); return s }
function Stator() {
  return <Part id="stator" explode={[-.7, 1.35, -.3]} label={[MX - .55, MY + .05, -.55]} view={[.62, .55, 1]} dist={3.3}><Fuse>
    <group position={[MX, MY, 0]}>
      <Cut at={[0, 0, 0]} a={[1, 0, 0]} b={[0, 1, 0]} reach={.7}>
        <Solid id="lam" make={lamination} m="magnetS" p={[0, 0, -.38]} />
        <Inst id="ev-lamline" make={() => extrude(ringShape(.464, .452), .004, 1, 48)} at={range(13).map(i => ({ p: [0, 0, -.596 + i * .036] as V3 }))} m="darksteel" shadow={false} />
        {/* 馬達殼與水套 */}
        <Turn pts={[[.47, -.79], [.515, -.79], [.515, .045], [.47, .045]]} axis="z" m="alu" seg={72} />
        {[-.7, -.54, -.38, -.22, -.06].map(z => <Turn key={z} pts={tube(.545, .51, .035)} axis="z" p={[0, 0, z]} m="alu" seg={72} />)}
        <Turn pts={disc(.515, .035, .17)} axis="z" p={[0, 0, -.808]} m="alu" seg={72} /><Bolts n={10} R={.475} size={.017} h={.016} p={[0, 0, -.826]} r={[-Math.PI / 2, 0, 0]} />
        <Inst id="ev-hpin" make={() => new THREE.BoxGeometry(.02, .017, .56)} at={BARS} m="copper" />
        <Rods id="crown" paths={crowns} r={.0085} m="copper" /><Rods id="twist" paths={twists} r={.0085} m="copper" />
        <Inst id="ev-weld" make={() => new THREE.SphereGeometry(.012, 8, 6)} at={WELDS} m="brass" shadow={false} />
        <Turn pts={tube(.43, .41, .016)} axis="z" p={[0, 0, -.762]} m="orange" seg={72} />
      </Cut>
      <Whole><Rods id="lead" paths={leads} r={.022} m="copper" /></Whole>
      {/* 安裝腳 */}
      {[-.36, .36].map(x => <Box key={x} a={[.16, .12, .2]} p={[x, -.43, -.4]} m="alu" bevel={.02} />)}
    </group>
  </Fuse></Part>
}

/* ================= 轉子與角度感測 ================= */
const MAGNETS = range(8).flatMap(p => [-1, 1].map(s => {
  const c = p * TAU / 8, a = [.176 * Math.cos(c + s * .045), .176 * Math.sin(c + s * .045)], b = [.256 * Math.cos(c + s * .29), .256 * Math.sin(c + s * .29)]
  return { pole: p, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, rz: Math.atan2(b[1] - a[1], b[0] - a[0]), len: Math.hypot(b[0] - a[0], b[1] - a[1]) }
}))
function rotorStack() {
  const s = new THREE.Shape().absarc(0, 0, .282, 0, TAU, false); s.holes.push(hole(0, 0, .085))
  for (const m of MAGNETS) {
    const c = Math.cos(m.rz), n = Math.sin(m.rz), w = m.len / 2 + .006, t = .016, h = new THREE.Path()
    ;[[-w, -t], [w, -t], [w, t], [-w, t]].forEach(([u, v], i) => h[i ? 'lineTo' : 'moveTo'](m.x + u * c - v * n, m.y + u * n + v * c)); h.closePath(); s.holes.push(h)
  }
  for (let i = 0; i < 8; i++) s.holes.push(hole(.135 * Math.cos((i + .5) * TAU / 8), .135 * Math.sin((i + .5) * TAU / 8), .025))
  return extrude(s, .48, 1, 32)
}
const magAt = (odd: number): Item[] => MAGNETS.filter(m => m.pole % 2 === odd).map(m => ({ p: [m.x, m.y, -.38], r: [0, 0, m.rz] }))
const N_AT = magAt(0), S_AT = magAt(1)
function lobes() { const s = new THREE.Shape(); for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU, r = .082 + .012 * Math.cos(4 * a); i ? s.lineTo(r * Math.cos(a), r * Math.sin(a)) : s.moveTo(r, 0) } s.holes.push(hole(0, 0, .055)); return extrude(s, .045) }
const Bearing = ({ z = 0, r = .14, bore = .07, p }: { z?: number; r?: number; bore?: number; p?: V3 }) => {
  const rb = (r - bore) * .26, mid = (r + bore) / 2, n = Math.round(mid * TAU / (rb * 2.5))
  return <group position={p ?? [0, 0, z]}><Turn pts={tube(r, r - (r - bore) * .28, .055)} axis="z" m="chrome" seg={40} /><Turn pts={tube(bore + (r - bore) * .28, bore, .055)} axis="z" m="chrome" seg={40} />
    <Inst id={`ev-ball${r}/${bore}`} make={() => new THREE.SphereGeometry(rb, 10, 8)} at={range(n).map(i => ({ p: polar(mid, i / n * TAU) }))} m="chrome" shadow={false} /></group>
}
function Rotor() {
  return <Part id="rotor" explode={[-.7, 1.35, -1.9]} label={[MX + .1, MY + .1, -1.9]} view={[.6, .5, -.85]} dist={2.7}><Fuse>
    <group position={[MX, MY, 0]}>
      <Turning rate={RATE.rotor} phase={PHASE.g1}>
        <Solid id="rotor" make={rotorStack} m="steel" p={[0, 0, -.38]} />
        <Inst id="ev-magN" make={() => new THREE.BoxGeometry(.092, .027, .492)} at={N_AT} m="teal" /><Inst id="ev-magS" make={() => new THREE.BoxGeometry(.092, .027, .492)} at={S_AT} m="anod" />
        <Turn pts={[[0, -.92], [.05, -.92], [.055, -.75], [.072, -.73], [.072, -.66], [.1, -.65], [.1, -.62], [.086, -.62], [.086, -.14], [.1, -.14], [.1, -.1], [.072, -.09], [.072, .03], [.058, .05], [.058, .235], [0, .235]]} axis="z" m="turned" seg={32} />
        <Solid id="resolver" make={lobes} m="darksteel" p={[0, 0, -.87]} />
        <Box a={[.02, .018, .46]} p={[.085, 0, -.38]} m="anod" />
      </Turning>
      <Bearing z={-.705} r={.15} bore={.072} /><Bearing z={-.005} r={.15} bore={.072} />
      {/* 旋轉變壓器（角度感測）的固定線圈 */}
      <Turn pts={tube(.142, .122, .05)} axis="z" p={[0, 0, -.87]} m="enamel" seg={48} />
      <Inst id="ev-rcoil" make={() => new THREE.BoxGeometry(.028, .024, .044)} at={range(12).map(i => ({ p: polar(.11, i / 12 * TAU, -.87), r: [0, 0, i / 12 * TAU] as V3 }))} m="copper" />
      <Box a={[.09, .05, .05]} p={[0, -.155, -.87]} m="white" bevel={.012} />
    </group>
  </Fuse></Part>
}

/* ================= 兩段減速齒輪與齒輪箱 ================= */
function hull(circles: [P2, number][]): P2[] {
  const pts = circles.flatMap(([c, r]) => range(48).map(i => [c[0] + r * Math.cos(i / 48 * TAU), c[1] + r * Math.sin(i / 48 * TAU)] as P2)).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: P2[]) => { const h: P2[] = []; for (const p of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p) } h.pop(); return h }
  return [...half(pts), ...half([...pts].reverse())]
}
const HC = (grow: number) => hull([[MOTOR, .21 + grow], [IDLER, .45 + grow], [OUT, .53 + grow]])
const toShape = (p: P2[]) => new THREE.Shape(p.map(q => new THREE.Vector2(...q)))
const plate = (holes: [P2, number][], d: number) => () => { const s = toShape(HC(0)); holes.forEach(([c, r]) => s.holes.push(hole(c[0], c[1], r))); return extrude(s, d, 1, 32) }
const wall = () => { const s = toShape(HC(0)); s.holes.push(new THREE.Path(HC(-.04).map(q => new THREE.Vector2(...q)))); return extrude(s, .68) }
const RIM = HC(-.02)
const rimBolts: Item[] = (() => {
  const out: Item[] = []; let acc = 0
  RIM.forEach((p, i) => { const q = RIM[(i + 1) % RIM.length]; acc += Math.hypot(q[0] - p[0], q[1] - p[1]); if (acc > .28) { acc = 0; out.push({ p: [q[0], q[1], .778], r: [Math.PI / 2, 0, 0] }) } })
  return out
})()
function Reduction() {
  return <Part id="reduction-gear" explode={[.2, .9, 1.5]} label={[IX - .42, IY - .2, .85]} view={[.12, .18, 1]} dist={3.3}><Fuse>
    <Solid id="gb-back" make={plate([[MOTOR, .08], [IDLER, .06], [OUT, .1]], .035)} m="alu" p={[0, 0, .068]} />
    <Cut at={[0, 0, .232]} reach={.7}>
      <Solid id="gb-wall" make={wall} m="alu" p={[0, 0, .42]} />
      <Solid id="gb-cover" make={plate([[OUT, .09]], .035)} m="alu" p={[0, 0, .76]} />
      <Inst id="ev-gbbolt" make={() => new THREE.CylinderGeometry(.02, .02, .03, 6)} at={rimBolts} m="darksteel" />
      <Rods id="gbrib" paths={() => [[[MX, MY, .785], [IX, IY, .785], [OX, OY, .785], [MX, MY, .785]]]} r={.022} m="alu" />
      {[[MX, MY, .1], [IX, IY, .15]].map(([x, y, r]) => <Turn key={x} pts={disc(r, .045)} axis="z" p={[x, y, .785]} m="alu" />)}
      <Turn pts={tube(.17, .095, .07)} axis="z" p={[OX, OY, .795]} m="alu" />
    </Cut>
    <group position={[MX, MY, G1Z]}><Turning rate={RATE.rotor} phase={PHASE.g1}><Solid id="g1" make={() => helical(Z1, M1, .11, 1, .05)} m="turned" /></Turning></group>
    <group position={[IX, IY, 0]}>
      <Turning rate={RATE.idler} phase={PHASE.g2}><group position={[0, 0, G1Z]}><Solid id="g2" make={() => helical(Z2, M1, .095, -1, .058)} m="steel" /></group></Turning>
      <Turning rate={RATE.idler} phase={PHASE.g3}>
        <group position={[0, 0, G2Z]}><Solid id="g3" make={() => helical(Z3, M2, .115, -1, .05)} m="turned" /></group>
        <Turn pts={[[0, .045], [.05, .045], [.05, .09], [.068, .09], [.068, .23], [.058, .24], [.058, .4], [.045, .41], [.045, .47], [0, .47]]} axis="z" m="turned" seg={28} />
        <Box a={[.02, .02, .04]} p={[.045, 0, .48]} m="graphite" />
      </Turning>
      <Bearing z={.105} r={.11} bore={.05} /><Bearing z={.41} r={.11} bore={.05} />
    </group>
    <group position={[OX, OY, G2Z]}><Turning rate={RATE.diff} phase={PHASE.g4}><Solid id="g4" make={() => helical(Z4, M2, .1, 1, .092)} m="steel" /></Turning></group>
  </Fuse></Part>
}

/* ================= 差速器與半軸 ================= */
const CASE: P2[] = [[.096, -.19], [.13, -.19], [.13, -.175], [.3, -.165], [.3, -.135], [.2, -.125], [.255, -.075], [.275, 0], [.255, .08], [.19, .145], [.12, .17], [.12, .22], [.085, .22], [.085, .155], [.16, .11], [.215, .045], [.232, 0], [.215, -.06], [.165, -.11], [.096, -.14]]
/** 等速萬向節外殼與防塵套；dir＝開口朝向 */
const Joint = ({ z, dir }: { z: number; dir: 1 | -1 }) => <group position={[0, 0, z]} rotation={[0, dir > 0 ? 0 : Math.PI, 0]}>
  <Turn pts={[[0, -.075], [.075, -.075], [.125, -.035], [.13, .065], [.108, .065], [.1, -.005], [0, -.02]]} axis="z" m="darksteel" seg={32} />
  <group position={[0, 0, .128]} rotation={[Math.PI / 2, 0, 0]}><Bellows r={.11} len={.13} n={4} m="rubber" /></group>
  <Turn pts={tube(.137, .118, .022)} axis="z" p={[0, 0, .05]} m="chrome" seg={32} />
</group>
const Shaft = ({ from, to, r = .055 }: { from: number; to: number; r?: number }) => <Cyl a={[r, r, Math.abs(to - from)]} axis="z" p={[0, 0, (from + to) / 2]} m="turned" seg={20} />
function Differential() {
  return <Part id="differential" explode={[1.5, .15, 0]} label={[OX + .45, OY - .3, .75]} view={[.55, .5, .7]} dist={3.2}><Fuse>
    <group position={[OX, OY, DZ]}>
      <Cut at={[0, 0, 0]} a={[.45, .7, .55]} reach={.45}>
        <Turning rate={RATE.diff}>
          <Turn pts={CASE} axis="z" m="darksteel" seg={64} />
          <Bolts n={10} R={.255} size={.02} h={.025} p={[0, 0, -.135]} r={[Math.PI / 2, 0, 0]} />
          {[-1, 1].map(s => <Turn key={s} pts={disc(.062, .03)} p={[0, s * .272, 0]} m="turned" />)}
        </Turning>
      </Cut>
      <Whole><Turning rate={RATE.diff}>
        {/* 銷軸、行星錐齒輪、側齒輪：直線行駛時整組和殼體一起轉 */}
        <Cyl a={[.027, .027, .52]} m="chrome" seg={16} />
        <Solid id="pinion" make={() => bevel(10, .081, .13, .052)} m="brass" p={[0, .13, 0]} r={[Math.PI, 0, 0]} /><Solid id="pinion" make={() => bevel(10, .081, .13, .052)} m="brass" p={[0, -.13, 0]} />
        <group rotation={[0, 0, Math.PI / 16]}><Solid id="side" make={() => bevel(16, .13, .081, .032)} m="steel" p={[0, 0, .081]} r={[-Math.PI / 2, 0, 0]} /><Solid id="side" make={() => bevel(16, .13, .081, .032)} m="steel" p={[0, 0, -.081]} r={[Math.PI / 2, 0, 0]} /></group>
      </Turning></Whole>
    </group>
    <Bearing r={.15} bore={.095} p={[OX, OY, DZ + .2]} />
    <group position={[OX, OY, 0]}><Turning rate={RATE.diff}>
      <Shaft from={DZ + .09} to={.93} /><Joint z={.93} dir={1} /><Shaft from={1.0} to={1.18} r={.048} /><Joint z={1.25} dir={-1} /><Shaft from={1.3} to={1.46} r={.065} />
      <Shaft from={DZ - .09} to={-.18} /><Joint z={-.18} dir={-1} /><Shaft from={-.25} to={-1.18} r={.048} /><Joint z={-1.25} dir={1} /><Shaft from={-1.3} to={-1.46} r={.065} />
    </Turning></group>
  </Fuse></Part>
}

/* ================= 逆變器 ================= */
const PINS: V3[] = range(12).flatMap(i => range(8).map(j => [1.95 + i * .072 + (j % 2) * .02, 1.55, -.68 + j * .093] as V3))
const MODZ = [-.64, -.4, -.16]
function Inverter() {
  return <Part id="inverter" explode={[-.5, 2.75, -.2]} label={[1.98, 2.5, -.8]} view={[.45, .75, .85]} dist={3.1}><Fuse>
    {/* 針狀水冷板：前緣開放看得到針柱 */}
    <Box a={[1.0, .028, .88]} p={[2.35, 1.514, -.41]} m="alu" bevel={.008} /><Box a={[1.0, .028, .84]} p={[2.35, 1.586, -.43]} m="alu" bevel={.006} />
    <Many shape="cyl" a={[.011, .011, .046]} at={PINS} m="turned" /><Box a={[1.0, .05, .04]} p={[2.35, 1.55, -.83]} m="alu" />
    {[-.2, .2].map(x => <Box key={x} a={[.14, .15, .3]} p={[MX + x, 1.43, -.45]} m="alu" bevel={.02} />)}
    {[-.72, -.1].map(z => <group key={z}><Cyl a={[.035, .035, .12]} axis="x" p={[1.82, 1.55, z]} m="alu" /><Cyl a={[.048, .048, .035]} axis="x" p={[1.85, 1.55, z]} m="darksteel" seg={12} /></group>)}
    <Cut at={[0, 0, -.22]} reach={.3}>
      <Frame a={[1.0, .35, .88]} th={.035} p={[2.35, 1.775, -.41]} m="alu" />
      <Many a={[.9, .016, .012]} at={[1.68, 1.74, 1.8, 1.86].map(y => [2.35, y, -.853] as V3)} m="grey" />
    </Cut>
    <Lift by={[0, .75, 0]}><Cut at={[0, 0, -.66]} reach={.75}>
      <Box a={[1.02, .04, .9]} p={[2.35, 1.97, -.41]} m="enamel" bevel={.012} /><Many a={[.85, .02, .03]} at={range(7).map(i => [2.35, 1.998, -.76 + i * .12] as V3)} m="enamel" />
      <Many shape="cyl" a={[.02, .02, .02]} at={[[1.89, 2, -.81], [2.81, 2, -.81], [1.89, 2, -.01], [2.81, 2, -.01]]} m="darksteel" />
    </Cut></Lift>
    {/* 直流母線薄膜電容 */}
    <Box a={[.22, .24, .68]} p={[2.01, 1.72, -.4]} m="graphite" bevel={.035} />
    {MODZ.map(z => <group key={z}><Box a={[.09, .016, .045]} p={[2.15, 1.645, z - .035]} m="copper" /><Box a={[.09, .016, .045]} p={[2.15, 1.645, z + .035]} m="copper" /></group>)}
    <Plate lines={['DC LINK', 'FILM CAP']} a={[.19, .14]} p={[2.01, 1.845, -.16]} r={[-Math.PI / 2, 0, 0]} />
    {/* 三組碳化矽功率模組 */}
    {MODZ.map(z => <group key={z} position={[2.37, 0, z]}>
      <Box a={[.36, .022, .2]} p={[0, 1.611, 0]} m="copper" bevel={.006} /><Frame a={[.34, .04, .19]} th={.028} p={[0, 1.642, 0]} m="graphite" /><Box a={[.28, .006, .13]} p={[0, 1.625, 0]} m="white" />
      <Many a={[.036, .008, .036]} at={[-.07, 0, .07].flatMap(x => [[x, 1.632, -.03], [x, 1.632, .03]] as V3[])} m="ink" />
      <Many a={[.05, .012, .03]} at={[[-.11, 1.634, -.03], [-.11, 1.634, .03], [.11, 1.634, 0]]} m="gold" />
    </group>)}
    <Lift by={[0, .42, 0]}>
      <Box a={[.44, .016, .46]} p={[2.34, 1.765, -.55]} m="pcb" />
      <Many shape="cyl" a={[.012, .012, .15]} at={[[2.15, 1.68, -.75], [2.53, 1.68, -.75], [2.15, 1.68, -.35], [2.53, 1.68, -.35]]} m="brass" />
      <Many a={[.07, .028, .07]} at={[[2.24, 1.787, -.67], [2.42, 1.787, -.55], [2.25, 1.787, -.43]]} m="ink" />
      <Many a={[.028, .03, .045]} at={range(12).map(i => [2.18 + (i % 4) * .1, 1.788, -.73 + Math.floor(i / 4) * .17] as V3)} m="graphite" />
      <Box a={[.05, .045, .2]} p={[2.52, 1.796, -.56]} m="white" bevel={.01} />
    </Lift>
    {/* 三相交流銅排往下接定子 */}
    <Rods id="ac" paths={() => MODZ.map((z, i) => { const x = 2.62 + i * .08; return [[2.5, 1.65, z], [x, 1.65, z], [x, 1.65, -.71], [x, 1.49, -.71]] })} r={.02} m="copper" />
    {[0, 1, 2].map(i => <Box key={i} a={[.05, .07, .08]} p={[2.62 + i * .08, 1.56, -.71]} m="graphite" bevel={.012} />)}
    {/* 高壓直流接頭 */}
    {[-.52, -.38].map(z => <group key={z}><Cyl a={[.062, .062, .1]} axis="x" p={[1.83, 1.73, z]} m="orange" /><Cyl a={[.075, .075, .03]} axis="x" p={[1.865, 1.73, z]} m="graphite" seg={12} /></group>)}
    <Plate lines={['SiC INVERTER']} a={[.5, .09]} p={[2.35, 1.77, -.857]} r={[0, Math.PI, 0]} />
  </Fuse></Part>
}

/* ================= 車載充電器與直流轉換、充電口 ================= */
const HV_PORT = (): V3[][] => [[[1.66, 1.02, .9], [1.9, 1.3, .92], [2.2, 1.66, .94], [3.5, 1.66, .94], [4.5, 1.66, 1.2], [4.71, 1.66, 1.86]], [[1.66, .94, .72], [1.95, 1.2, .8], [2.25, 1.58, .82], [3.5, 1.58, .82], [4.6, 1.56, 1.14], [4.79, 1.6, 1.86]]]
function Charger() {
  return <Part id="obc-dcdc" explode={[-.5, 2.1, 1.0]} label={[1.3, 1.45, 1.05]} view={[.25, .75, .9]} dist={6.4}><Fuse>
    {/* 橫樑架在托盤側樑上 */}
    <Box a={[.16, .06, 2.86]} p={[1.37, .76, 0]} m="alu" bevel={.015} /><Many a={[.2, .08, .1]} at={[[1.37, .7, 1.39], [1.37, .7, -1.39]]} m="alu" /><Many a={[.1, .08, .14]} at={[[1.37, .82, .35], [1.37, .82, 1.15]]} m="alu" />
    <Box a={[.7, .06, 1.1]} p={[1.37, .88, .76]} m="alu" bevel={.015} /><Many a={[.66, .03, .024]} at={range(10).map(i => [1.37, .84, .32 + i * .098] as V3)} m="alu" />
    <Cut at={[0, 0, .72]} reach={.6}><Frame a={[.7, .24, 1.1]} th={.03} p={[1.37, 1.02, .76]} m="enamel" /></Cut>
    <Lift by={[0, .7, 0]}><Cut at={[0, 0, .3]} reach={1.1}><Box a={[.72, .035, 1.12]} p={[1.37, 1.158, .76]} m="enamel" bevel={.01} /><Plate lines={['OBC / DC-DC']} a={[.4, .1]} p={[1.37, 1.177, .5]} r={[-Math.PI / 2, 0, 0]} /></Cut></Lift>
    <Lift by={[0, .3, 0]}>
      <Box a={[.62, .012, 1.02]} p={[1.37, .92, .76]} m="pcb" />
      {/* 高頻變壓器：鐵氧體磁芯與銅繞組 */}
      <group position={[1.34, .926, 1.0]}><Box a={[.28, .035, .24]} p={[0, .018, 0]} m="graphite" bevel={.008} /><Box a={[.28, .035, .24]} p={[0, .15, 0]} m="graphite" bevel={.008} />{[-.12, .12].map(x => <Box key={x} a={[.04, .1, .24]} p={[x, .085, 0]} m="graphite" />)}<Turn pts={tube(.085, .04, .095)} p={[0, .085, 0]} m="copper" seg={28} /></group>
      {[.68, .48].map((z, i) => <group key={z} position={[1.2 + i * .06, .97, z]}><Turn pts={tube(.085, .042, .07)} m="copper" seg={28} /><Turn pts={tube(.09, .05, .03)} m="graphite" seg={28} /></group>)}
      {[.34, .48, .62, .76].map(z => <group key={z}><Cyl a={[.055, .055, .14]} p={[1.52, .996, z]} m="blue" seg={20} /><Cyl a={[.048, .048, .012]} p={[1.52, 1.07, z]} m="chrome" seg={20} /></group>)}
      <Many a={[.06, .07, .08]} at={range(5).map(i => [1.1, .96, .34 + i * .11] as V3)} m="graphite" /><Many a={[.1, .025, .1]} at={[[1.35, .94, .34], [1.15, .94, 1.18], [1.5, .94, 1.18]]} m="ink" />
    </Lift>
    <Cyl a={[.05, .05, .09]} axis="x" p={[1.74, .94, .72]} m="orange" /><Cyl a={[.05, .05, .09]} axis="x" p={[1.74, 1.02, .9]} m="orange" />
    <Rods id="obcjb" paths={() => [[[1.55, .56, .9], [1.66, .66, 1.26], [1.66, .96, 1.26]]]} r={.03} m="orange" />
    {/* 充電口：上方交流、下方兩支大直流端子 */}
    <Strut from={[4.18, .58, 1.18]} to={[4.73, 1.42, 1.86]} d={.045} m="enamelDark" />
    <group position={[4.75, 1.66, 1.98]}>
      <Box a={[.46, .66, .1]} p={[0, -.02, -.06]} m="white" bevel={.045} /><Turn pts={disc(.19, .1)} axis="z" p={[0, .12, .03]} m="graphite" /><Box a={[.32, .22, .1]} p={[0, -.19, .03]} m="graphite" bevel={.09} />
      <Turn pts={tube(.19, .165, .04)} axis="z" p={[0, .12, .09]} m="grey" />
      {[[-.075, .17], [.075, .17], [-.09, .08], [0, .1], [.09, .08]].map(([x, y]) => <Turn key={x + '/' + y} pts={tube(.034, .016, .04)} axis="z" p={[x, y, .085]} m="brass" seg={16} />)}
      {[-.075, .075].map(x => <Turn key={x} pts={tube(.062, .03, .045)} axis="z" p={[x, -.19, .085]} m="copper" seg={20} />)}
    </group>
    <Rods id="port" paths={HV_PORT} r={.032} m="orange" />
    <Many a={[.06, .1, .1]} at={[[2.9, 1.62, .88], [3.9, 1.62, 1.04]]} m="graphite" />
  </Fuse></Part>
}

/* ================= 熱管理迴路（車頭） ================= */
function Fan({ z }: { z: number }) {
  return <group position={[-4.74, .93, z]}><Turn pts={tube(.42, .385, .09)} axis="x" m="graphite" />
    <Inst id="ev-blade" make={() => new THREE.BoxGeometry(.012, .3, .13).rotateY(.45).translate(0, .22, 0)} at={range(7).map(i => ({ p: [0, 0, 0] as V3, r: [i / 7 * TAU, 0, 0] as V3 }))} m="anod" />
    <Turn pts={disc(.1, .09)} axis="x" m="graphite" /><Box a={[.02, .035, .8]} p={[.06, 0, 0]} m="graphite" /><Box a={[.02, .8, .035]} p={[.06, 0, 0]} m="graphite" /></group>
}
function Thermal() {
  return <>
    <Part id="thermal-loop" explode={[-1.7, .7, 0]} label={[-4.55, 1.85, .2]} view={[.7, .75, .55]} dist={5.2}><Fuse>
      {/* 散熱器與冷凝器 */}
      <Frame a={[.13, .07, 2.42]} th={.04} p={[-4.95, .49, 0]} m="graphite" /><Frame a={[.13, .07, 2.42]} th={.04} p={[-4.95, 1.37, 0]} m="graphite" />
      <Many a={[.09, .82, .007]} at={range(58).map(i => [-4.95, .93, -1.14 + i * .04] as V3)} m="alu" /><Many a={[.1, .02, 2.34]} at={range(7).map(i => [-4.95, .58 + i * .117, 0] as V3)} m="turned" />
      {[-1.24, 1.24].map(z => <group key={z}><Box a={[.17, .98, .13]} p={[-4.95, .93, z]} m="graphite" bevel={.05} /><Box a={[.2, .1, .1]} p={[-4.8, .44, z * .82]} m="enamelDark" /></group>)}
      <Many a={[.025, .016, 2.2]} at={range(12).map(i => [-5.06, .62 + i * .056, 0] as V3)} m="alu" />{[-1.12, 1.12].map(z => <Cyl key={z} a={[.035, .035, .72]} p={[-5.06, .93, z]} m="alu" />)}
      <Fan z={-.56} /><Fan z={.56} />
      {/* 熱泵：壓縮機、板式熱交換器、閥島 */}
      <group position={[-4.28, .73, -.68]}><Turn pts={disc(.2, .46)} axis="z" m="alu" /><Turn pts={disc(.23, .09)} axis="z" p={[0, 0, .24]} m="darksteel" /><Turn pts={disc(.17, .12)} axis="z" p={[0, 0, -.27]} m="graphite" /><Bolts n={8} R={.19} size={.016} p={[0, 0, .285]} r={[Math.PI / 2, 0, 0]} /><Many a={[.12, .08, .06]} at={[[0, -.21, .15], [0, -.21, -.15]]} m="darksteel" />{[-.08, .1].map(z => <Cyl key={z} a={[.04, .04, .09]} p={[0, .22, z]} m="copper" />)}</group>
      <group position={[-4.28, .92, .62]}><Box a={[.3, .46, .05]} p={[0, 0, -.2]} m="darksteel" bevel={.015} /><Many a={[.28, .44, .016]} at={range(11).map(i => [0, 0, -.155 + i * .028] as V3)} m="turned" /><Box a={[.3, .46, .05]} p={[0, 0, .17]} m="darksteel" bevel={.015} /><Many shape="cyl" a={[.035, .035, .1]} at={[[-.07, .28, -.1], [.07, .28, .08]]} m="copper" /></group>
      <group position={[-4.3, 1.2, -.02]}><Box a={[.24, .2, .56]} m="anod" bevel={.03} /><Many shape="cyl" a={[.055, .055, .08]} at={[[0, .13, -.18], [0, .13, 0], [0, .13, .18]]} m="white" /><Many a={[.02, .02, .06]} at={[[.13, 0, -.18], [.13, 0, 0], [.13, 0, .18]]} m="brass" /></group>
      {/* 膨脹水壺 */}
      <group position={[-4.28, 1.55, .62]}><Turn pts={[[0, -.19], [.17, -.19], [.2, -.13], [.2, .1], [.15, .18], [.06, .2], [.06, .25], [0, .25]]} m="glass" /><Cyl a={[.18, .18, .2]} p={[0, -.08, 0]} m="fluid" shadow={false} /><Cyl a={[.075, .075, .06]} p={[0, .27, 0]} m="graphite" seg={14} /></group>
      <Box a={[.3, .05, .3]} p={[-4.28, 1.33, .62]} m="enamelDark" />
      {/* 熱泵模組托架 */}
      <Box a={[.4, .05, 1.96]} p={[-4.28, .46, 0]} m="enamelDark" /><Many a={[.06, .86, .06]} at={[[-4.28, .9, -.3], [-4.28, .9, .28]]} m="enamelDark" />
      <Many a={[.5, .06, .08]} at={[[-4.1, .5, .9], [-4.1, .5, -.9]]} m="enamelDark" />
      {/* 兩顆電子水泵 */}
      {[-.42, .42].map(z => <group key={z} position={[-2.76, .75, z]}><Turn pts={disc(.11, .26)} axis="x" m="graphite" /><Turn pts={disc(.155, .11)} axis="x" p={[-.17, 0, 0]} m="alu" /><Bolts n={6} R={.13} size={.015} p={[-.225, 0, 0]} r={[0, 0, Math.PI / 2]} /><Cyl a={[.042, .042, .14]} p={[-.17, .15, 0]} m="alu" /><Box a={[.14, .09, .18]} p={[0, -.12, 0]} m="enamelDark" /></group>)}
      {/* 冷卻水管（黑色軟管）與冷媒管 */}
      <Pipe pts={[[-4.88, .55, 1.2], [-4.6, .55, 1.2], [-4.6, .55, .42], [-3.2, .55, .42], [-3.02, .75, .42], [-2.9, .75, .42]]} d={.042} m="graphite" />
      <Pipe pts={[[-4.88, 1.3, -1.2], [-4.6, 1.3, -1.2], [-4.6, 1.3, -.2], [-4.4, 1.22, -.2]]} d={.042} m="graphite" />
      <Pipe pts={[[-2.93, .95, .42], [-2.93, 1.1, .42], [-4.15, 1.1, .42], [-4.3, 1.2, .26]]} d={.04} m="graphite" />
      <Pipe pts={[[-2.93, .95, -.42], [-2.93, 1.15, -.42], [-4.1, 1.15, -.2], [-4.2, 1.2, -.18]]} d={.04} m="graphite" />
      <Pipe pts={[[-4.28, 1.3, .14], [-4.28, 1.42, .3], [-4.28, 1.4, .5]]} d={.028} m="graphite" />
      <Pipe pts={[[-4.28, .98, -.78], [-4.28, 1.02, -.95], [-5.06, 1.02, -1.0]]} d={.022} m="alu" /><Pipe pts={[[-4.28, .98, -.6], [-4.28, 1.02, -.42], [-4.35, 1.3, .2], [-4.35, 1.3, .52], [-4.28, 1.2, .52]]} d={.022} m="alu" />
      <Pipe pts={[[-4.21, 1.2, .7], [-4.45, 1.22, .9], [-4.6, .6, .9], [-5.06, .6, .9]]} d={.018} m="copper" />
      {[-.42, .42].map(z => <Pipe key={z} pts={[[-2.66, .75, z], [-2.55, .75, z], [-2.55, .49, z], [-2.42, .49, z]]} d={.042} bend={.08} m="graphite" />)}
    </Fuse></Part>
    <Joined><Same id="thermal-loop">
      {/* 沿車身兩側到後方電驅的水管 */}
      <Pipe pts={[[-2.76, .85, .42], [-2.62, 1.0, .6], [-2.55, .6, 1.51], [1.76, .6, 1.51], [1.76, 1.55, .9], [1.76, 1.55, -.1], [1.83, 1.55, -.1]]} d={.032} bend={.16} m="graphite" />
      <Pipe pts={[[-2.76, .85, -.42], [-2.62, 1.0, -.6], [-2.55, .6, -1.51], [1.76, .6, -1.51], [1.76, 1.55, -1.1], [1.76, 1.55, -.72], [1.83, 1.55, -.72]]} d={.032} bend={.16} m="graphite" />
      <Many a={[.06, .08, .06]} at={[-1.6, -.4, .8].flatMap(x => [[x, .6, 1.48], [x, .6, -1.48]] as V3[])} m="darksteel" />
    </Same></Joined>
  </>
}

/* ================= 懸吊與副車架 ================= */
function Spring({ from, to, r = .13, turns = 6 }: { from: V3; to: V3; r?: number; turns?: number }) {
  const { q, len } = useMemo(() => { const d = V(to).sub(V(from)); return { len: d.length(), q: new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), d.normalize()) } }, [from.join(), to.join()])
  return <group position={from} quaternion={q}>
    <Mesh g={geo(`ev-spring${r}/${len.toFixed(3)}/${turns}`, () => coil(r, len * .68, turns, .022).translate(0, len * .26, 0))} m="enamel" />
    <Cyl a={[.062, .062, len * .55]} p={[0, len * .275, 0]} m="graphite" /><Cyl a={[.032, .032, len * .5]} p={[0, len * .75, 0]} m="chrome" />
    <Turn pts={disc(r * 1.12, .03)} p={[0, len * .25, 0]} m="darksteel" seg={28} /><Turn pts={disc(r * 1.12, .04)} p={[0, len * .95, 0]} m="darksteel" seg={28} /><Turn pts={disc(.07, .08)} p={[0, len, 0]} m="alu" seg={20} />
  </group>
}
const Arm = ({ a, b, c, d = .038 }: { a: V3; b: V3; c?: V3; d?: number }) => <><Strut from={a} to={b} d={d} m="alu" />{c && <Strut from={c} to={b} d={d} m="alu" />}</>
/** 一側的前後輪轉向節與連桿；s＝+1 左側、−1 右側 */
function Corner({ s }: { s: 1 | -1 }) {
  const P = (x: number, y: number, z: number): V3 => [x, y, z * s], f = FRONT_X, r = REAR_X
  const knuckle = (x: number) => <>
    <Turn pts={tube(.17, .085, .16)} axis="z" p={P(x, WC, 1.47)} m="alu" /><Turn pts={disc(.082, .26)} axis="z" p={P(x, WC, 1.56)} m="darksteel" />
    <Box a={[.1, .36, .08]} p={P(x, WC + .3, 1.43)} m="alu" bevel={.025} /><Box a={[.11, .28, .08]} p={P(x, WC - .24, 1.43)} m="alu" bevel={.025} />
  </>
  return <>
    {knuckle(f)}
    {/* 前：雙叉臂 */}
    <Arm a={P(f - .42, .55, .92)} b={P(f, .46, 1.43)} c={P(f + .46, .55, .92)} d={.045} />
    <Arm a={P(f - .3, 1.24, 1.02)} b={P(f, 1.3, 1.43)} c={P(f + .32, 1.24, 1.02)} />
    <Spring from={P(f + .02, .52, 1.24)} to={P(f + .02, 1.96, 1.08)} />
    {[-.3, .32].map(x => <group key={x}><Strut from={P(f + x, .55, .95)} to={P(f + x, 1.24, 1.02)} d={.05} m="enamelDark" /><Strut from={P(f + x, 1.24, 1.02)} to={P(f + .02, 1.96, 1.08)} d={.04} m="enamelDark" /></group>)}
    <Strut from={P(-3.72, .92, .78)} to={P(f - .2, .84, 1.43)} d={.028} m="steel" /><Box a={[.24, .07, .08]} p={P(f - .11, .84, 1.43)} m="alu" />
    <Turn pts={[[.035, -.09], [.085, -.09], [.075, -.05], [.09, -.02], [.07, .02], [.08, .05], [.045, .09], [.035, .09]]} axis="z" p={P(-3.72, .92, .82)} r={[s * Math.PI / 2, 0, 0]} m="rubber" seg={24} />
    {knuckle(r)}
    {/* 後：多連桿 */}
    <Arm a={P(r - .2, .55, 1.17)} b={P(r + .05, .46, 1.43)} c={P(r + .46, .55, 1.17)} d={.052} />
    <Arm a={P(r + .12, 1.22, 1.08)} b={P(r, 1.3, 1.43)} /><Strut from={P(r + .12, .58, 1.15)} to={P(r + .12, 1.22, 1.08)} d={.05} m="enamelDark" />
    <Arm a={P(r + .7, .76, 1.17)} b={P(r + .08, .84, 1.43)} d={.03} /><Strut from={P(r + .7, .58, 1.15)} to={P(r + .7, .76, 1.17)} d={.045} m="enamelDark" />
    <Arm a={P(r - .9, .58, 1.42)} b={P(r - .06, .66, 1.43)} d={.045} /><Strut from={P(r - .9, .55, 1.16)} to={P(r - .9, .58, 1.42)} d={.05} m="enamelDark" />
    <Spring from={P(r + .4, .55, 1.26)} to={P(r + .4, 1.52, 1.17)} r={.14} turns={5} />
    <Spring from={P(r + .62, .6, 1.3)} to={P(r + .68, 1.74, 1.14)} r={.085} turns={8} />
    <Strut from={P(r + .78, .58, 1.15)} to={P(r + .68, 1.74, 1.14)} d={.045} m="enamelDark" /><Strut from={P(r + .4, 1.52, 1.17)} to={P(r + .72, 1.52, 1.15)} d={.04} m="enamelDark" />
  </>
}
function Suspension() {
  return <Part id="suspension" label={[FRONT_X + .1, 2.2, -1.1]} view={[.15, 1, .75]} dist={13}><Fuse>
    {/* 前副車架與轉向機 */}
    <Many a={[1.55, .12, .13]} at={[[-3.35, .53, .92], [-3.35, .53, -.92]]} m="enamelDark" shadow />
    <Box a={[.13, .1, 1.98]} p={[-3.74, .52, 0]} m="enamelDark" bevel={.025} /><Box a={[.16, .1, 1.98]} p={[-2.76, .52, 0]} m="enamelDark" bevel={.025} />
    <Cyl a={[.055, .055, 1.55]} axis="z" p={[-3.72, .92, 0]} m="steel" /><Cyl a={[.1, .1, .7]} axis="z" p={[-3.72, .92, 0]} m="alu" /><Cyl a={[.11, .11, .26]} axis="x" p={[-3.56, .98, .26]} m="graphite" />
    {[-.3, .3].map(z => <Box key={z} a={[.1, .36, .09]} p={[-3.73, .72, z]} m="alu" bevel={.02} />)}<Strut from={[-3.7, .95, .6]} to={[-3.2, 1.3, .68]} d={.035} m="turned" />
    {/* 後副車架：兩側縱樑、前後橫樑、電驅吊耳 */}
    {[-1.16, 1.16].map(z => <Box key={z} a={[2.5, .13, .14]} p={[2.98, .52, z]} m="enamelDark" bevel={.03} />)}
    <Box a={[.11, .11, 2.34]} p={[1.79, .52, 0]} m="enamelDark" bevel={.025} /><Box a={[.14, .11, 2.34]} p={[4.16, .52, 0]} m="enamelDark" bevel={.025} />
    <Strut from={[1.82, .56, -1.0]} to={[2.02, .72, -.74]} d={.05} m="enamelDark" /><Strut from={[1.82, .56, .8]} to={[2.22, .8, .55]} d={.05} m="enamelDark" />
    <Strut from={[4.14, .56, -.5]} to={[3.78, .56, -.02]} d={.05} m="enamelDark" /><Strut from={[4.14, .56, .5]} to={[3.82, .6, .5]} d={.05} m="enamelDark" />
    <Lift by={[0, 0, .75]}><Corner s={1} /></Lift><Lift by={[0, 0, -.75]}><Corner s={-1} /></Lift>
  </Fuse></Part>
}

/* ================= 煞車與輪胎 ================= */
const TIRE: P2[] = [[.53, -.21], [.6, -.255], [.71, -.27], [.77, -.245], [.8, -.19], [.8, -.115], [.778, -.11], [.778, -.09], [.8, -.085], [.8, -.015], [.778, -.01], [.778, .01], [.8, .015], [.8, .085], [.778, .09], [.778, .11], [.8, .115], [.8, .19], [.77, .245], [.71, .27], [.6, .255], [.53, .21], [.56, .17], [.72, .2], [.75, 0], [.72, -.2], [.56, -.17]]
function spoke() {
  const s = new THREE.Shape([[.11, -.075], [.3, -.052], [.52, -.1], [.52, .1], [.3, .052], [.11, .075]].map(p => new THREE.Vector2(...p as P2)))
  return new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 }).translate(0, 0, -.025)
}
function caliper() {
  const s = new THREE.Shape().absarc(0, 0, .5, -.62, .62, false); s.absarc(0, 0, .28, .62, -.62, true)
  return new THREE.ExtrudeGeometry(s, { depth: .17, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -.085)
}
const VANES: P2[] = range(28).map(i => [i / 28 * TAU, 0])
function Wheel({ x, side, spin }: { x: number; side: 1 | -1; spin: boolean }) {
  const z = (v: number) => v * side, shell = <>
    {/* 胎、鋼圈、五幅與輪胎螺帽；左前輪切開四分之一，看得到裡面的碟盤與卡鉗 */}
    <Turn pts={TIRE} axis="z" m="rubber" seg={72} />
    <Turn pts={[[.5, -.215], [.545, -.215], [.545, -.19], [.525, -.17], [.525, .17], [.545, .19], [.545, .215], [.5, .215], [.485, .1], [.485, -.1]]} axis="z" m="alu" seg={64} />
    <Turn pts={tube(.555, .515, .025)} axis="z" p={[0, 0, z(.215)]} m="chrome" seg={64} />
    <Inst id="ev-spoke" make={spoke} at={range(5).map(i => ({ p: [0, 0, z(.15)] as V3, r: [0, 0, i * TAU / 5 + Math.PI / 2] as V3 }))} m="alu" />
    <Turn pts={disc(.155, .08)} axis="z" p={[0, 0, z(.15)]} m="alu" /><Turn pts={disc(.07, .04)} axis="z" p={[0, 0, z(.21)]} m="graphite" seg={24} />
    <Inst id="ev-lug" make={() => new THREE.CylinderGeometry(.022, .022, .04, 6).rotateX(Math.PI / 2)} at={range(5).map(i => ({ p: polar(.112, i * TAU / 5 + Math.PI / 2 + Math.PI / 5, z(.2)) }))} m="chrome" />
  </>, inner = <>
    {spin || side < 0 ? shell : <Cut at={[0, 0, 0]} a={[1, 0, 0]} b={[0, 1, 0]} reach={1}>{shell}</Cut>}
    {/* 通風碟盤：兩片摩擦盤夾著散熱葉片 */}
    <Turn pts={tube(.47, .22, .032)} axis="z" p={[0, 0, z(-.075)]} m="steel" seg={64} /><Turn pts={tube(.47, .22, .032)} axis="z" p={[0, 0, z(-.145)]} m="steel" seg={64} />
    <Inst id="ev-vane" make={() => new THREE.BoxGeometry(.2, .018, .042)} at={VANES.map(([a]) => ({ p: polar(.34, a, z(-.11)), r: [0, 0, a + .35] as V3 }))} m="darksteel" shadow={false} />
    <Turn pts={tube(.23, .08, .03)} axis="z" p={[0, 0, z(-.045)]} m="darksteel" /><Turn pts={tube(.17, .08, .17)} axis="z" p={[0, 0, z(.03)]} m="darksteel" />
  </>
  return <group position={[x, WC, side * HZ]}>
    {spin ? <Turning rate={RATE.wheel}>{inner}</Turning> : inner}
    <group rotation={[0, 0, x < 0 ? .2 : Math.PI - .2]}><Mesh g={geo('ev-caliper', caliper)} p={[0, 0, z(-.11)]} m="enamel" /><Many shape="cyl" a={[.028, .028, .03]} at={[[.43, .13, z(-.215)], [.43, -.13, z(-.215)]]} m="chrome" /></group>
  </group>
}
const WheelAt = ({ x, side }: { x: number; side: 1 | -1 }) => <Lift by={[0, 0, side * 1.6]}><Wheel x={x} side={side} spin={x > 0} /></Lift>
function Wheels() {
  return <>
    <Part id="brake-wheel" label={[FRONT_X, 1.72, HZ + .25]} view={[.5, .34, 1]} dist={3.7}><WheelAt x={FRONT_X} side={1} /></Part>
    <Same id="brake-wheel"><WheelAt x={FRONT_X} side={-1} /><WheelAt x={REAR_X} side={1} /><WheelAt x={REAR_X} side={-1} /></Same>
  </>
}

/* ================= 展示台、滾筒與前輪支撐（不可點） ================= */
function Roller({ x, z }: { x: number; z: number }) {
  return <group position={[x, ROLLER_Y, z]}><Turning rate={RATE.roller}>
    <Turn pts={disc(ROLLER_R, .76)} axis="z" m="turned" seg={40} />
    <Inst id="ev-knurl" make={() => new THREE.BoxGeometry(.012, .018, .66)} at={range(20).map(i => { const a = i / 20 * TAU; return { p: polar(ROLLER_R - .004, a), r: [0, 0, a + Math.PI / 2] as V3 } })} m="darksteel" shadow={false} />
    <Turn pts={disc(.07, .92)} axis="z" m="chrome" seg={20} /><Box a={[.06, .2, .012]} p={[0, 0, .386]} m="graphite" /><Box a={[.06, .2, .012]} p={[0, 0, -.386]} m="graphite" />
  </Turning></group>
}
function Stand() {
  return <Fuse>
    <Mesh g={geo('ev-base', () => roundSlab(11.5, 5.2, .22, .7))} p={[.05, -.11, 0]} m="shell" />
    <Mesh g={geo('ev-base2', () => roundSlab(11.62, 5.32, .08, .74))} p={[.05, -.19, 0]} m="enamelDark" />
    {[-1, 1].map(s => <group key={s}>
      {/* 後輪滾筒 */}
      <Box a={[1.8, .012, 1.12]} p={[REAR_X, .006, s * HZ]} m="graphite" />
      <Frame a={[1.84, .07, 1.16]} th={.07} p={[REAR_X, .035, s * HZ]} m="enamel" />
      {[-1, 1].map(d => <group key={d}><Roller x={REAR_X + d * ROLLER_DX} z={s * HZ} />{[-.47, .47].map(o => <Box key={o} a={[.2, .11, .09]} p={[REAR_X + d * ROLLER_DX, .065, s * HZ + o]} m="enamelDark" bevel={.02} />)}</group>)}
      {/* 前輪支撐座與輪擋 */}
      <Box a={[1.7, .014, 1.0]} p={[FRONT_X, -.004, s * HZ]} m="enamel" />
      {[-1, 1].map(d => <Mesh key={d} g={geo('ev-chock' + d, () => extrude(new THREE.Shape([[.42, 0], [.78, 0], [.78, .2], [.64, .2]].map(([x, y]) => new THREE.Vector2(x * d, y))), .66))} p={[FRONT_X, 0, s * HZ]} m="enamelDark" />)}
    </group>)}
    <Plate lines={['EV ROLLING CHASSIS']} a={[1.5, .14]} p={[0, -.085, 2.645]} />
  </Fuse>
}

/* ================= 能量流 ================= */
const FLOWS: { pts: V3[]; r: number }[] = [
  { r: .042, pts: [[-1.9, .665, .63], [.62, .665, .63], [1.22, .66, .5], [1.6, .63, .2], [1.6, .6, -.45], [1.8, .6, -.45], [1.8, 1.73, -.45], [1.86, 1.73, -.45]] },
  { r: .036, pts: [[-1.9, .665, -.63], [.62, .665, -.63], [1.22, .66, -.3], [1.6, .63, .0], [1.6, .6, -.45]] },
  ...MODZ.map((z, i) => { const x = 2.62 + i * .08, a = LEAD_A(i); return { r: .026, pts: [[1.86, 1.73, -.45], [2.12, 1.67, z], [x, 1.68, z], [x, 1.68, -.71], [x, MY + .57, -.71], [x - .16, MY + .565, -.7], [MX + .545 * Math.cos(a), MY + .545 * Math.sin(a), -.71], [MX + .39 * Math.cos(a), MY + .39 * Math.sin(a), -.73]] as V3[] } })
]
const HV_MAIN = (): V3[][] => [-.52, -.38].map(z => [[1.55, .56, .1], [1.6, .6, z], [1.8, .6, z], [1.8, 1.73, z], [1.84, 1.73, z]] as V3[])
const SPACING = .24, PACE = 1.5
const DRIVE = new THREE.Color('#ff7a14'), REGEN = new THREE.Color('#27d35c')
function Energy() {
  const paths = useMemo(() => FLOWS.map(f => { const p = f.pts.map(V), cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + p[i].distanceTo(p[i - 1])); return { p, cum, len: cum[cum.length - 1], r: f.r, n: Math.ceil(cum[cum.length - 1] / SPACING) } }), [])
  const count = paths.reduce((s, p) => s + p.n, 0), ref = useRef<THREE.InstancedMesh>(null)
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: DRIVE, toneMapped: false }), []), ball = useMemo(() => new THREE.SphereGeometry(1, 8, 6), []), o = useMemo(() => new THREE.Object3D(), [])
  useEffect(() => () => { mat.dispose(); ball.dispose() }, [mat, ball])
  useLayoutEffect(() => { ref.current!.frustumCulled = false }, [])
  useFrame(() => {
    const m = ref.current!, state = mode(sim.t), { explode, part } = useStage.getState()
    m.visible = state !== 'stop' && explode < .05 && (!part || part === 'inverter' || part === 'battery-pack')
    if (!m.visible) return
    mat.color.copy(state === 'regen' ? REGEN : DRIVE)
    const shift = (((flow(sim.t) * PACE) % SPACING) + SPACING) % SPACING; let k = 0
    for (const path of paths) for (let i = 0; i < path.n; i++, k++) {
      const d = i * SPACING + shift; let j = 1; while (j < path.cum.length - 1 && path.cum[j] < d) j++
      o.position.lerpVectors(path.p[j - 1], path.p[j], Math.min(1, (d - path.cum[j - 1]) / (path.cum[j] - path.cum[j - 1] || 1)))
      o.scale.setScalar(d > path.len ? 0 : path.r * (part ? .7 : 1)); o.updateMatrix(); m.setMatrixAt(k, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[ball, mat, count]} raycast={() => null} />
}

/* ================= 車殼：合上時罩住底盤，剖開時掀起淡出 ================= */
function Body() {
  const g = useMemo(bodyGeometry, []), ref = useRef<THREE.Group>(null), k = useRef(useStage.getState().cut ? 1 : 0), fade = useRef(1)
  const mats = useMemo(() => ({
    paint: new THREE.MeshPhysicalMaterial({ color: '#eef0ec', roughness: .34, clearcoat: .8, clearcoatRoughness: .14, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#1b2a32', metalness: .35, roughness: .06, clearcoat: 1, side: THREE.DoubleSide }),
    trim: new THREE.MeshPhysicalMaterial({ color: '#2b3336', roughness: .55 }),
    lamp: new THREE.MeshPhysicalMaterial({ color: '#f4f7f4', emissive: '#dfe8e4', emissiveIntensity: .5, roughness: .2 }),
    tail: new THREE.MeshPhysicalMaterial({ color: '#7d211c', roughness: .2, clearcoat: 1 }),
  }), [])
  useEffect(() => () => { Object.values(mats).forEach(m => m.dispose()); Object.values(g).forEach(x => x.dispose()) }, [g, mats])
  useFrame((_, dt) => {
    const { cut, part, explode } = useStage.getState(), t = cut ? 1 : 0, f = part ? .1 : 1
    k.current = reduced ? t : THREE.MathUtils.damp(k.current, t, 4, dt); fade.current = reduced ? f : THREE.MathUtils.damp(fade.current, f, 6, dt)
    const op = Math.max(0, (1 - k.current * 1.04) * fade.current * (1 - explode * .86))
    ref.current!.visible = op > .02; ref.current!.position.y = Math.max(k.current * 2.4, explode * 4.2)
    ref.current!.children.forEach(c => { c.castShadow = op > .6 })
    Object.values(mats).forEach(m => { const tr = op < .995; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true } m.opacity = op; m.depthWrite = op > .55 })
  })
  return <group ref={ref}>{(Object.keys(mats) as (keyof typeof mats)[]).map(n => <mesh key={n} geometry={g[n]} material={mats[n]} castShadow receiveShadow raycast={() => null} />)}</group>
}

/** 跨零件的高壓線（橘色）；拆解時收起 */
function Cables() {
  return <Joined><Same id="inverter"><Rods id="hvmain" paths={HV_MAIN} r={.03} m="orange" /></Same></Joined>
}
function Scene() {
  return <group>
    <Clock /><group raycast={() => null}><Stand /><Body /></group>
    <Battery /><Stator /><Rotor /><Reduction /><Differential /><Inverter /><Charger /><Thermal /><Suspension /><Wheels />
    <Cables /><Energy />
  </group>
}
const def: SceneDef = { Scene, pos: [8.7, 9.7, 10], target: [.3, .6, 0], aspect: 1.5, radius: 9, ground: -.235 }
export default def
