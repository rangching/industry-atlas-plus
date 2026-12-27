/* 上部結構：鋼骨梁柱、鋼承板樓版、接頭、挫屈束制斜撐、黏滯阻尼器、帷幕牆與屋頂設備 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useStage } from '../../../store'
import { geo, useMat, type MatName, type V3 } from '../../kit'
import { N } from './sim'
import { pose } from './pose'
import { Echo, Fade, G, H, Lift, Slide, XS, Y0, ZS, bx, cy, ext, merged, range, yf } from './util'

const INSIDE = ['tmd', 'tmd-support', 'foundation', 'diaphragm-wall'] // 選到這些零件時，梁柱變淡
const FZ = 1.1                                   // 前排構架的 z
export const BRACED = 10                         // 下面 10 層裝斜撐與阻尼器

/* ---------- 樓版：波浪鋼承板＋混凝土 ---------- */
const PITCH = .16, T = -.028, B = -.052          // 波峰、波谷（相對樓面）
function wave(x0: number, x1: number): [number, number][] {
  const p: [number, number][] = [], at = (x: number) => { const u = ((x + 1.92) % PITCH + PITCH) % PITCH; return u < .05 ? T : u < .075 ? T + (B - T) * (u - .05) / .025 : u < .135 ? B : B + (T - B) * (u - .135) / .025 }
  const xs = [x0, x1]; for (let k = Math.floor((x0 + 1.92) / PITCH) - 1; k * PITCH - 1.92 < x1; k++) for (const u of [0, .05, .075, .135]) { const x = k * PITCH - 1.92 + u; if (x > x0 && x < x1) xs.push(x) }
  for (const x of xs.sort((a, b) => a - b)) p.push([x, at(x)])
  return p
}
const concreteAt = (x0: number, x1: number, z0: number, z1: number) => ext([[x0, 0], ...wave(x0, x1), [x1, 0]], z1 - z0, (z0 + z1) / 2)
const deckAt = (x0: number, x1: number, z0: number, z1: number) => { const w = wave(x0, x1); return ext([...w, ...w.map(([x, y]) => [x, y - .008] as [number, number]).reverse()], z1 - z0, (z0 + z1) / 2) }
const PANES: [number, number, number, number][] = [[-1.92, 1.92, -1.2, 1.16]]
const HOLED: [number, number, number, number][] = [[-1.92, -.55, -1.2, 1.16], [.55, 1.92, -1.2, 1.16], [-.55, .55, -1.2, -.56]]
/* ---------- 鋼梁（H 型鋼） ---------- */
function ibeam(len: number, at: V3, along: 'x' | 'z', d = .09, w = .07) {
  const [x, y, z] = at, parts: [V3, V3][] = [[[len, .012, w], [0, d / 2 - .006, 0]], [[len, d - .024, .014], [0, 0, 0]], [[len, .012, w], [0, -d / 2 + .006, 0]]]
  return parts.map(([a, p]) => along === 'x' ? bx(a, [x + p[0], y + p[1], z + p[2]]) : bx([a[2], a[1], a[0]], [x + p[2], y + p[1], z + p[0]]))
}
function beams(hole: boolean, d: number, w: number) {
  const y = -.052 - d / 2, out: THREE.BufferGeometry[] = []
  for (let i = 0; i < 3; i++) { const x0 = XS[i], x1 = XS[i + 1]; for (const z of ZS) if (!(hole && i === 1 && z > -.5)) out.push(...ibeam(x1 - x0 - .11, [(x0 + x1) / 2, y, z], 'x', d, w)) }
  for (let j = 0; j < 2; j++) for (const x of XS) out.push(...ibeam(ZS[j + 1] - ZS[j] - .11, [x, y, (ZS[j] + ZS[j + 1]) / 2], 'z', d, w))
  /* 柱在樓層處的接合塊（梁柱交會） */
  for (const x of XS) for (const z of ZS) out.push(bx([.112, d, .112], [x, y, z]))
  return out
}
/* ---------- 梁柱接頭（前排）：橫隔板、剪力板、高強度螺栓 ---------- */
function jointPlates() {
  return XS.flatMap((x, i) => {
    const sides = [i > 0 ? -1 : 0, i < 3 ? 1 : 0].filter(Boolean)
    return [bx([.16, .014, .15], [x, -.058, FZ]), bx([.16, .014, .15], [x, -.136, FZ]), ...sides.map(s => bx([.075, .062, .009], [x + s * .092, -.097, FZ + .014]))]
  })
}
const jointBolts = () => XS.flatMap((x, i) => [i > 0 ? -1 : 0, i < 3 ? 1 : 0].filter(Boolean).flatMap(s => [-.018, 0, .018].flatMap(q => [.075, .11].map(u => cy(.0075, .02, [x + s * u, -.097 + q, FZ + .022], 'z', 6)))))
/* ---------- 柱與斜撐角隅板（每層一份，整層跟著傾斜） ---------- */
const columns = () => XS.flatMap(x => ZS.flatMap(z => [bx([.11, H, .11], [x, H / 2, z]), bx([.128, .03, .128], [x, H * .62, z])]))
export const braceEnds = (i: number, bay: 0 | 1): [number, number] => { const a = bay ? .7 : -1.7, b = bay ? 1.7 : -.7; return i % 2 ? [b, a] : [a, b] } // 下端 x、上端 x
export const NODE_LO = .03, NODE_HI = H - .17
function gussets(odd: number, bay: 0 | 1) {
  const [lo, hi] = braceEnds(odd, bay), s = Math.sign(hi - lo), cl = lo - s * .045, ch = hi + s * .045
  return [ext([[cl, 0], [cl + s * .17, 0], [cl, .13]], .018, FZ), ext([[ch, H - .148], [ch - s * .17, H - .148], [ch, H - .27]], .018, FZ)]
}

/* ---------- 帷幕牆（單元式玻璃帷幕，每層一圈） ---------- */
type Face = { len: number; n: number; at: [number, number]; ry: number }
const FACE: Record<'back' | 'left' | 'front' | 'right', Face> = {
  back: { len: 3.94, n: 8, at: [0, -1.25], ry: Math.PI }, front: { len: 3.94, n: 8, at: [0, 1.21], ry: 0 },
  left: { len: 2.42, n: 5, at: [-1.97, -.02], ry: -Math.PI / 2 }, right: { len: 2.42, n: 5, at: [1.97, -.02], ry: Math.PI / 2 },
}
function facade(k: keyof typeof FACE, what: 'glass' | 'frame' | 'band') {
  const f = FACE[k], w = f.len / f.n, xs = range(f.n + 1).map(i => -f.len / 2 + i * w)
  const local = what === 'glass' ? xs.slice(0, -1).map(x => bx([w - .02, H - .15, .012], [x + w / 2, H / 2 + .006, 0]))
    : what === 'band' ? xs.slice(0, -1).map(x => bx([w - .016, .128, .022], [x + w / 2, .006, -.004]))
      : [...xs.map(x => bx([.022, H, .045], [x, H / 2 - .06, 0])), ...[.074, H - .07].map(y => bx([f.len, .018, .034], [0, y, .004])), ...xs.slice(0, -1).map(x => bx([.05, .012, .016], [x + w / 2, H * .55, .016]))]
  return local.map(g => g.rotateY(f.ry).translate(f.at[0], 0, f.at[1]))
}
/* ---------- 重複的樓層：同一份幾何實例化；at 為樓層號。storey＝整層剪切（柱傾斜），否則整層平移 ---------- */
function Stack({ id, make, m, at, storey = false, shadow = true }: { id: string; make: () => THREE.BufferGeometry[]; m: MatName; at: number[]; storey?: boolean; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null), mat = useMat(m)
  const place = () => {
    const o = ref.current!
    at.forEach((i, k) => { const a = pose.d[i], s = storey ? (pose.d[i + 1] - a) / H : 0; o.setMatrixAt(k, mm.set(1, s, 0, a, 0, 1, 0, yf(i), 0, 0, 1, 0, 0, 0, 0, 1)) })
    o.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => { place(); ref.current!.computeBoundingSphere() }, [at])
  useFrame(place)
  return <instancedMesh key={at.length} ref={ref} args={[geo('qb-' + id, () => merged(make())), undefined, at.length]} material={mat} castShadow={shadow} receiveShadow frustumCulled={false} />
}
const STOREYS = range(N), UPPER = range(N).map(i => i + 1)
const EVEN = range(BRACED).filter(i => i % 2 === 0), ODD = range(BRACED).filter(i => i % 2 === 1)
const SIDE: (keyof typeof FACE)[] = ['back', 'left'], OPEN: (keyof typeof FACE)[] = ['front', 'right']
function Curtain({ id, faces }: { id: string; faces: (keyof typeof FACE)[] }) {
  const make = (what: 'glass' | 'frame' | 'band') => () => faces.flatMap(k => facade(k, what))
  return <><Stack id={'cg' + id} make={make('glass')} m="glass" at={STOREYS} storey shadow={false} /><Stack id={'cf' + id} make={make('frame')} m="alu" at={STOREYS} storey shadow={false} /><Stack id={'cb' + id} make={make('band')} m="anod" at={STOREYS} storey /></>
}
/** 立面：柱、角隅板、帷幕 */
function Storeys() {
  const cut = useStage(s => s.cut)
  return <>
    <Fade ids={INSIDE}><Stack id="cols" make={columns} m="enamel" at={STOREYS} storey /></Fade>
    <Echo id="brb">{[EVEN, ODD].map((at, odd) => <Stack key={odd} id={'gus0' + odd} make={() => gussets(odd, 0)} m="darksteel" at={at} storey />)}</Echo>
    <Echo id="viscous-damper">{[EVEN, ODD].map((at, odd) => <Stack key={odd} id={'gus1' + odd} make={() => gussets(odd, 1)} m="darksteel" at={at} storey />)}</Echo>
    <Echo id="curtain-wall">
      <Lift by={[-.9, 0, -1]}><Curtain id="s" faces={SIDE} /></Lift>
      {!cut && <Lift by={[.9, 0, 1]}><Curtain id="o" faces={OPEN} /></Lift>}
    </Echo>
  </>
}

/* ---------- 樓層（梁、版、接頭） ---------- */
function Floors() {
  const cut = useStage(s => s.cut)
  const full = useMemo(() => range(N + 1).filter(i => i !== N - 1 && !(i === N && cut)), [cut])
  const holed = useMemo(() => cut ? [N - 1, N] : [N - 1], [cut])
  const slab = (hole: boolean, at: number[]) => { const k = hole ? 'h' : 'f', list = hole ? HOLED : PANES
    return <><Stack id={'conc' + k} make={() => list.map(q => concreteAt(...q))} m="concrete" at={at} /><Stack id={'deck' + k} make={() => list.map(q => deckAt(...q))} m="steel" at={at} shadow={false} /></> }
  return <>
    <Fade ids={INSIDE}>
      <Stack id="beam" make={() => beams(false, .09, .07)} m="enamel" at={BEAMED} />
      <Stack id="beamh" make={() => beams(true, .09, .07)} m="enamel" at={ATRIUM} />
      <Stack id="beambase" make={() => beams(false, .16, .1)} m="enamel" at={GROUNDF} />
      <Echo id="deck-slab">{slab(false, full)}{slab(true, holed)}
        {/* 開口邊緣的收邊鐵件 */}
        <Stack id="curb" make={() => [bx([.025, .06, 1.72], [-.555, -.02, .3]), bx([.025, .06, 1.72], [.555, -.02, .3]), bx([1.14, .06, .025], [0, -.02, -.565])]} m="darksteel" at={holed} />
      </Echo>
    </Fade>
    <Echo id="moment-joint"><Stack id="jplate" make={jointPlates} m="steel" at={UPPER} /><Stack id="jbolt" make={jointBolts} m="graphite" at={UPPER} shadow={false} /></Echo>
    <Slide get={() => pose.d[N]} p={[0, yf(N), 0]}><Roof /></Slide>
  </>
}
const BEAMED = range(N).map(i => i + 1).filter(i => i !== N - 1), ATRIUM = [N - 1], GROUNDF = [0]

/* ---------- 屋頂 ---------- */
function Roof() {
  const rail = () => [bx([3.84, .12, .05], [0, .06, -1.17]), bx([.05, .12, 2.34], [-1.89, .06, -.02]), bx([.05, .12, 2.34], [1.89, .06, -.02]), bx([1.34, .12, .05], [-1.22, .06, 1.13]), bx([1.34, .12, .05], [1.22, .06, 1.13])]
  return <Fade ids={INSIDE}>
    <G id="parapet" make={rail} m="shell" /><G id="coping" make={() => rail().map(g => g.scale(1.004, .2, 1.004).translate(0, .115, 0))} m="darksteel" />
    {/* 電梯機房 */}
    <G id="penthouse" make={() => [bx([.86, .36, .62], [-1.3, .18, -.72])]} m="white" /><G id="phdetail" make={() => [bx([.9, .035, .66], [-1.3, .377, -.72]), bx([.2, .27, .012], [-1.52, .14, -.404]), ...range(6).map(k => bx([.3, .012, .014], [-1.12, .1 + k * .04, -.404]))]} m="grey" />
    <G id="phknob" make={() => [cy(.012, .02, [-1.455, .15, -.392], 'z', 8)]} m="chrome" />
    {/* 空調冷卻機組與風扇口 */}
    <G id="hvac" make={() => [1.0, 1.55].map(x => bx([.44, .2, .5], [x, .14, -.72]))} m="shell" />
    <G id="hvacfan" make={() => [1.0, 1.55].flatMap(x => [cy(.15, .045, [x, .262, -.72]), ...range(4).map(k => bx([.3, .008, .018], [x, .29, -.72], 0, k * .785)), ...range(5).map(k => bx([.36, .01, .006], [x, .08 + k * .03, -.466]))])} m="graphite" />
    <G id="hvacfoot" make={() => [.82, 1.18, 1.37, 1.73].map(x => bx([.06, .05, .54], [x, .025, -.72]))} m="darksteel" />
    {/* 擦窗吊臂與避雷針 */}
    <G id="bmu" make={() => [bx([.22, .09, .18], [1.45, .085, .55]), cy(.025, .26, [1.45, .25, .55]), bx([.62, .035, .045], [1.68, .39, .55]), cy(.006, .16, [1.97, .3, .55])]} m="yellow" />
    <G id="bmuwheel" make={() => [...[1.37, 1.53].flatMap(x => [.45, .65].map(z => cy(.035, .025, [x, .035, z], 'z', 10))), bx([.08, .06, .08], [1.97, .21, .55])]} m="graphite" />
    <G id="rod" make={() => [cy(.008, .55, [-1.3, .66, -.72]), cy(.03, .04, [-1.3, .41, -.72])]} m="chrome" />
  </Fade>
}

/* ---------- 斜撐與阻尼器：兩端各接在上下樓層，長度隨層間位移改變 ---------- */
type Kit = { m: MatName; make: () => THREE.BufferGeometry[] }
const eye = () => [cy(.026, .05, [0, 0, 0], 'z', 14), cy(.011, .07, [0, 0, 0], 'z', 8)]
const BRB: { end: Kit[]; mid: Kit[] } = {
  end: [{ m: 'steel', make: () => [bx([.046, .25, .012], [0, .145, 0]), bx([.012, .25, .046], [0, .145, 0]), ...eye()] }, { m: 'graphite', make: () => [.06, .095].flatMap(y => [cy(.008, .06, [-.012, y, 0], 'z', 6), cy(.008, .06, [.012, y, 0], 'z', 6)]) }],
  mid: [{ m: 'white', make: () => [bx([.078, .66, .078], [0, 0, 0])] }, { m: 'enamelDark', make: () => [-.32, 0, .32].map(y => bx([.094, .028, .094], [0, y, 0])) }],
}
const DAMP: { lo: Kit[]; hi: Kit[] } = {
  lo: [{ m: 'turned', make: () => [cy(.042, .5, [0, .35, 0])] }, { m: 'enamelDark', make: () => [cy(.052, .05, [0, .12, 0]), cy(.052, .05, [0, .58, 0])] }, { m: 'steel', make: () => [...eye(), cy(.018, .09, [0, .055, 0])] }],
  hi: [{ m: 'chrome', make: () => [cy(.019, .54, [0, .34, 0])] }, { m: 'steel', make: () => [...eye(), cy(.028, .07, [0, .055, 0])] }],
}
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vd = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), mm = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1)
/** 每組：從下端（lo）、上端（hi）、中點（mid）三種定位方式擺放零件，全部用實例化一次畫完 */
function Inst({ id, kit, anchor, bay }: { id: string; kit: Kit; anchor: 'lo' | 'hi' | 'mid' | 'both'; bay: 0 | 1 }) {
  const ref = useRef<THREE.InstancedMesh>(null), count = BRACED * (anchor === 'both' ? 2 : 1), mat = useMat(kit.m)
  const g = geo('qb-' + id, () => merged(kit.make()))
  const place = () => {
    const o = ref.current!
    for (let i = 0; i < BRACED; i++) {
      const [lo, hi] = braceEnds(i, bay); va.set(lo + pose.d[i], yf(i) + NODE_LO, FZ); vb.set(hi + pose.d[i + 1], yf(i) + NODE_HI, FZ); vd.subVectors(vb, va).normalize()
      const set = (k: number, at: THREE.Vector3, sign: number) => { q.setFromUnitVectors(UP, sign > 0 ? vd : vd.clone().negate()); o.setMatrixAt(k, mm.compose(at, q, one)) }
      if (anchor === 'mid') set(i, va.add(vb).multiplyScalar(.5), 1)
      else if (anchor === 'lo') set(i, va, 1)
      else if (anchor === 'hi') set(i, vb, -1)
      else { set(i * 2, va, 1); set(i * 2 + 1, vb, -1) }
    }
    o.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => { place(); ref.current!.computeBoundingSphere() }, [])
  useFrame(place)
  return <instancedMesh ref={ref} args={[g, undefined, count]} material={mat} castShadow receiveShadow frustumCulled={false} />
}
function Links() {
  return <><Echo id="brb"><Lift by={[0, 0, .9]}>
    {BRB.end.map((k, i) => <Inst key={i} id={'brbe' + i} kit={k} anchor="both" bay={0} />)}
    {BRB.mid.map((k, i) => <Inst key={'m' + i} id={'brbm' + i} kit={k} anchor="mid" bay={0} />)}
  </Lift></Echo><Echo id="viscous-damper"><Lift by={[0, 0, .9]}>
    {DAMP.lo.map((k, i) => <Inst key={i} id={'dl' + i} kit={k} anchor="lo" bay={1} />)}
    {DAMP.hi.map((k, i) => <Inst key={'h' + i} id={'dh' + i} kit={k} anchor="hi" bay={1} />)}
  </Lift></Echo></>
}

export function Frame() {
  return <group>
    <Storeys />
    <Floors />
    <Links />
  </group>
}
export const TOP = Y0 + N * H
