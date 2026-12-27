/* 展示底座、滑軌與致動器、土層、基樁與筏式基礎、連續壁、建築下方的隔震墊 */
import { useContext, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { useStage } from '../../../store'
import { Box, Ctx, Many, Part, Person, type V3 } from '../../kit'
import { Cut, Plate, Turn, disc } from '../../kit/solid'
import { pose } from './pose'
import { Echo, Fade, G, Lift, RAFT, Shear, Slide, XS, Y0, ZS, bx, cy, merged, range, sector } from './util'

const ground = () => pose.g, base = () => pose.d[0]
const RB = (a: V3, p: V3, r = .02) => new RoundedBoxGeometry(...a, 2, r).translate(...p)

/* ---------- 固定的展示底座與推動地面的致動器 ---------- */
function Table() {
  const rod = useRef<THREE.Group>(null)
  useFrame(() => { const x = -3.14 + pose.g, len = x + 3.52; rod.current!.scale.x = len; rod.current!.position.x = -3.52 + len / 2 })
  return <group raycast={() => null}>
    <G id="table" make={() => [RB([7.66, .16, 4.96], [-.35, .08, 0], .03)]} m="white" />
    <G id="tabletrim" make={() => [bx([7.68, .03, 4.98], [-.35, .045, 0])]} m="enamelDark" />
    <G id="rails" make={() => [-1.45, 1.45].flatMap(z => [bx([6.8, .03, .2], [-.05, .175, z]), cy(.035, 6.8, [-.05, .215, z], 'x')])} m="chrome" />
    <G id="stops" make={() => [-3.4, 3.33].flatMap(x => [-1.45, 1.45].map(z => bx([.09, .14, .26], [x, .23, z])))} m="darksteel" />
    {/* 油壓致動器：固定座、缸體、活塞桿 */}
    <G id="actbase" make={() => [RB([.34, .24, .62], [-3.9, .28, 0]), cy(.13, .06, [-3.71, .39, 0], 'x', 24)]} m="enamelDark" />
    <G id="actcyl" make={() => [cy(.095, .34, [-3.6, .39, 0], 'x', 28)]} m="enamel" />
    <G id="actcap" make={() => [cy(.11, .045, [-3.46, .39, 0], 'x', 28), cy(.11, .045, [-3.7, .39, 0], 'x', 28)]} m="darksteel" />
    <G id="actbolts" make={() => range(6).map(k => cy(.014, .02, [-3.43, .39 + Math.cos(k * 1.047) * .08, Math.sin(k * 1.047) * .08], 'x', 6)).concat([-3.98, -3.82].flatMap(x => [-.24, .24].map(z => cy(.022, .03, [x, .41, z], 'y', 6))))} m="chrome" />
    <G id="acthose" make={() => [bx([.04, .2, .04], [-3.55, .55, .06]), bx([.04, .2, .04], [-3.66, .55, .06]), bx([.3, .04, .04], [-3.76, .65, .06]), bx([.04, .28, .04], [-3.9, .53, .06])]} m="graphite" />
    <group ref={rod} position={[0, .39, 0]}><Turn pts={disc(.045, 1)} axis="x" m="chrome" seg={20} /></group>
    <Plate lines={['地面搖晃平台', 'SHAKING GROUND']} a={[.86, .12]} p={[-.35, .09, 2.484]} />
  </group>
}

/* ---------- 土層：剖開時把前面的土挖掉，露出基礎 ---------- */
const SOIL = ['#8f8a7d', '#a2825c', '#b89c72', '#c4c7c2'], LAYERS = [[.46, 1.12], [1.12, 1.9], [1.9, 2.6], [2.6, Y0]]
function useSoil() {
  const dim = useContext(Ctx) === 'dim'
  const mats = useMemo(() => SOIL.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1 })), [])
  useEffect(() => () => mats.forEach(m => m.dispose()), [mats])
  useEffect(() => { mats.forEach(m => { m.transparent = dim; m.opacity = dim ? .13 : 1; m.depthWrite = !dim; m.needsUpdate = true }) }, [dim, mats])
  return mats
}
type Blk = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number]
function soilBlocks(cut: boolean): Blk[] {
  const zf = cut ? 1.4 : 2.12, zu = cut ? -.62 : 1.6
  return [[-3.02, -2.46, .46, Y0, -1.7, zf], [2.46, 3.02, .46, Y0, -1.7, zf], [-3.02, 3.02, .46, Y0, -2.14, -1.7], [-2.46, 2.46, .46, .7, -1.7, zu], [-2.25, 2.25, .7, 1.5, -1.5, zu],
    ...(cut ? [] : [[-2.46, 2.46, .46, Y0, 1.6, zf], [-2.46, 2.46, .46, .7, zu, 1.6]] as Blk[])]
}
function pebbles(blocks: Blk[], cut: boolean) {
  let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, out: V3[] = []
  for (const [x0, x1, y0, y1, , z1] of blocks) if (cut) for (let i = 0; i < (x1 - x0) * (Math.min(y1, 2.55) - y0) * 26; i++) out.push([x0 + .03 + R() * (x1 - x0 - .06), y0 + .03 + R() * (Math.min(y1, 2.55) - y0 - .06), z1 + .002])
  return out
}
function Soil() {
  const cut = useStage(s => s.cut), mats = useSoil()
  const { geos, dots } = useMemo(() => {
    const blocks = soilBlocks(cut)
    return {
      geos: LAYERS.map(([lo, hi]) => merged(blocks.flatMap(([x0, x1, y0, y1, z0, z1]) => { const a = Math.max(lo, y0), b = Math.min(hi, y1); return b > a ? [bx([x1 - x0, b - a, z1 - z0], [(x0 + x1) / 2, (a + b) / 2, (z0 + z1) / 2])] : [] }))),
      dots: pebbles(blocks, cut),
    }
  }, [cut])
  useEffect(() => () => geos.forEach(g => g.dispose()), [geos])
  return <group>
    {geos.map((g, i) => <mesh key={i} geometry={g} material={mats[i]} castShadow receiveShadow />)}
    <Many key={String(cut)} a={[.016, .016, .012]} at={dots} m="slab" shape="cyl" />
    {cut && <G id="soilrim" make={() => [[-3.02, -2.46], [2.46, 3.02]].flatMap(([a, b]) => [bx([b - a, .016, .006], [(a + b) / 2, Y0 - .008, 1.403]), bx([.012, Y0 - .46, .006], [a < 0 ? a + .006 : b - .006, (Y0 + .46) / 2, 1.403])])} m="cut" shadow={false} />}
    {/* 地面上的人與樹，給比例感 */}
    {([[-2.72, .85, .5], [2.75, -.35, -1.2], [2.72, 1.0, -.6]] as const).map(([x, z, r]) => <group key={x + '' + z} position={[x, Y0, z]} scale={.16}><Person p={[0, 0, 0]} r={r} suit="blue" helmet="yellow" /></group>)}
    <G id="trunks" make={() => [[-2.72, -1.5], [2.72, -1.5], [-2.74, -.5]].map(([x, z]) => cy(.025, .26, [x, Y0 + .13, z]))} m="wood" />
    <G id="crowns" make={() => [[-2.72, -1.5], [2.72, -1.5], [-2.74, -.5]].map(([x, z]) => new THREE.IcosahedronGeometry(.17, 1).translate(x, Y0 + .36, z))} m="grass" />
  </group>
}

/* ---------- 滑動的土槽 ---------- */
function Tray() {
  return <>
    <G id="tray" make={() => [RB([6.24, .12, 4.5], [0, .4, 0])]} m="enamel" />
    <G id="traylip" make={() => [bx([6.24, .12, .08], [0, .52, -2.21]), bx([.08, .12, 4.5], [-3.08, .52, 0]), bx([.08, .12, 4.5], [3.08, .52, 0]), bx([6.24, .03, .08], [0, .475, 2.21])]} m="enamelDark" />
    <G id="bearings" make={() => [-2.5, 0, 2.5].flatMap(x => [-1.45, 1.45].map(z => RB([.42, .11, .24], [x, .288, z])))} m="darksteel" />
    <G id="trayholes" make={() => range(9).map(i => cy(.03, .012, [-2.6 + i * .65, .4, 2.252], 'z', 16))} m="graphite" />
    <G id="trayeye" make={() => [bx([.08, .12, .2], [-3.15, .39, 0]), cy(.04, .24, [-3.16, .39, 0], 'z')]} m="darksteel" />
  </>
}

/* ---------- 基樁與筏式基礎 ---------- */
const PILES: V3[] = XS.flatMap(x => ZS.map(z => [x, 0, z] as V3))
const CUTP: V3 = [XS[3], 0, ZS[2]]
const RAFTBARS: V3[] = range(29).flatMap(i => [1.55, 1.8].map(y => [-2.1 + i * .15, y, 1.404] as V3))
const PY0 = .46, PH = 1.5 - PY0
function Foundation() {
  const cut = useStage(s => s.cut)
  return <Part id="foundation" label={[1.2, 1.7, 1.46]} view={[.22, .2, 1]} dist={7.4}>
    <G id="raft" make={() => [bx([4.48, RAFT - 1.5, 2.9], [0, (RAFT + 1.5) / 2, -.05])]} m="concrete" />
    <G id="piles" make={() => PILES.filter(p => !(p[0] === CUTP[0] && p[2] === CUTP[2])).map(([x, , z]) => cy(.135, PH, [x, PY0 + PH / 2, z], 'y', 24))} m="concrete" />
    <G id="pilerings" make={() => PILES.flatMap(([x, , z]) => [new THREE.TorusGeometry(.137, .007, 6, 24).rotateX(Math.PI / 2).translate(x, 1.47, z)])} m="slab" shadow={false} />
    {/* 剖開的一支樁：看得到鋼筋籠 */}
    <Cut at={[CUTP[0], 0, CUTP[2]]} b={[1, 0, 0]} reach={.6}><Turn pts={disc(.135, PH, 0, .002)} p={[CUTP[0], PY0 + PH / 2, CUTP[2]]} m="concrete" seg={32} /></Cut>
    <group position={[CUTP[0], 0, CUTP[2]]}>
      <G id="cagev" make={() => range(10).map(k => cy(.009, PH + .28, [Math.cos(k * .628 + .2) * .1, PY0 + (PH + .28) / 2, Math.sin(k * .628 + .2) * .1], 'y', 8))} m="darksteel" />
      <G id="cageh" make={() => range(10).map(k => new THREE.TorusGeometry(.102, .0055, 6, 28).rotateX(Math.PI / 2).translate(0, PY0 + .07 + k * .105, 0))} m="steel" shadow={false} />
    </group>
    {cut && <>
      <G id="raftrim" make={() => [...[1.508, RAFT - .008].map(y => bx([4.48, .016, .006], [0, y, 1.402])), ...[-2.232, 2.232].map(x => bx([.016, RAFT - 1.5, .006], [x, (RAFT + 1.5) / 2, 1.402]))]} m="cut" shadow={false} />
      <Many a={[.022, .022, .012]} at={RAFTBARS} m="graphite" shape="cyl" />
      <G id="raftbars" make={() => [1.585, 1.765].map(y => bx([4.38, .016, .008], [0, y, 1.404])).concat(range(15).map(i => bx([.012, .2, .006], [-2.1 + i * .3, 1.675, 1.403])))} m="darksteel" shadow={false} />
    </>}
  </Part>
}

/* ---------- 連續壁 ---------- */
const WY0 = .7, WY1 = Y0 - .06
function Walls() {
  const cut = useStage(s => s.cut), h = WY1 - WY0, my = (WY0 + WY1) / 2
  return <Part id="diaphragm-wall" explode={[0, 1.05, 0]} label={[-2.36, Y0 + .05, -.2]} view={[.5, .72, 1]} dist={7.6}>
    <G id="walls" make={() => [bx([.2, h, 3.1], [-2.35, my, -.15]), bx([.2, h, 3.1], [2.35, my, -.15]), bx([4.5, h, .2], [0, my, -1.6])]} m="concrete" />
    <G id="guide" make={() => [bx([.26, .06, 3.1], [-2.35, Y0 - .03, -.15]), bx([.26, .06, 3.1], [2.35, Y0 - .03, -.15]), bx([4.46, .06, .26], [0, Y0 - .03, -1.6])]} m="shell" />
    {/* 單元接縫與模板繫件孔 */}
    <G id="wjoint" make={() => [...range(3).flatMap(i => [-2.247, 2.247].map(x => bx([.006, h - .06, .018], [x, my, -.9 + i * .78]))), ...range(5).map(i => bx([.018, h - .06, .006], [-1.5 + i * .75, my, -1.497]))]} m="graphite" shadow={false} />
    <G id="wties" make={() => range(12).flatMap(i => [1.98, 2.28].flatMap(y => [-2.246, 2.246].map(x => cy(.018, .006, [x, y, -1.3 + i * .22], 'x', 10)))).concat(range(20).flatMap(i => [1.98, 2.28].map(y => cy(.018, .006, [-2.1 + i * .22, y, -1.496], 'z', 10))))} m="slab" shadow={false} />
    {cut ? <>
      <G id="wcut" make={() => [-2.35, 2.35].flatMap(x => [...[-.093, .093].map(q => bx([.014, h, .006], [x + q, my, 1.402])), ...[WY0 + .007, WY1 - .007].map(y => bx([.2, .014, .006], [x, y, 1.402]))])} m="cut" shadow={false} />
      <G id="wcutbar" make={() => [-2.35, 2.35].flatMap(x => [...[-.062, .062].map(q => bx([.016, h - .08, .006], [x + q, my, 1.406])), ...range(11).map(k => bx([.15, .01, .006], [x, WY0 + .08 + k * .165, 1.406]))])} m="darksteel" shadow={false} />
      {/* 左壁內側鑿開一塊，露出鋼筋籠 */}
      <Box a={[.006, .6, .92]} p={[-2.247, 2.2, .72]} m="slab" shadow={false} />
      <G id="wcagerim" make={() => [...[1.893, 2.507].map(y => bx([.008, .016, .94], [-2.244, y, .72])), ...[.257, 1.183].map(z => bx([.008, .6, .016], [-2.244, 2.2, z]))]} m="cut" shadow={false} />
      <G id="wcage" make={() => [...range(8).map(k => cy(.011, .66, [-2.234, 2.2, .31 + k * .118], 'y', 8)), ...range(6).map(k => cy(.008, .98, [-2.222, 1.95 + k * .1, .72], 'z', 8))]} m="steel" shadow={false} />
    </> : <><G id="wfront" make={() => [bx([4.9, h, .2], [0, my, 1.5])]} m="concrete" /><G id="wfguide" make={() => [bx([4.96, .06, .26], [0, Y0 - .03, 1.5])]} m="shell" /></>}
  </Part>
}

/* ---------- 建築下方的鉛心橡膠隔震墊 ---------- */
export const ISO = { y0: 2.0, h: .345, r: .21 }
const CUT_AT: V3 = [XS[3], 0, ZS[2]]
const others = () => XS.flatMap(x => ZS.map(z => [x, z])).filter(([x, z]) => !(x === CUT_AT[0] && z === CUT_AT[2]))
const RH = .045, SH = .015
const rubberY = range(6).map(i => ISO.y0 + i * (RH + SH)), steelY = range(5).map(i => ISO.y0 + i * (RH + SH) + RH)
function Isolators() {
  const cut = useStage(s => s.cut)
  const plate = (y: number) => XS.flatMap(x => ZS.flatMap(z => [RB([.48, .03, .48], [x, y, z], .006), ...[-1, 1].flatMap(a => [-1, 1].map(b => cy(.018, .02, [x + a * .2, y + (y < 2.1 ? .022 : -.022), z + b * .2], 'y', 6)))]))
  const one = (open: boolean) => <>
    {/* 橡膠層外包覆、鋼板層、中央鉛心 */}
    <G id={'isr1' + open} make={() => [...rubberY.map(y => sector(.065, ISO.r, y, y + RH, open)), ...steelY.map(y => sector(ISO.r - .02, ISO.r, y, y + SH, open))]} m="rubber" />
    <G id={'iss1' + open} make={() => steelY.map(y => sector(.065, ISO.r - .02, y, y + SH, open))} m="steel" />
    <G id={'isl1' + open} make={() => [sector(0, .065, ISO.y0, ISO.y0 + ISO.h, open, 32)]} m="magnetS" />
    {open && <G id="isrim" make={() => [[0, 1], [1, 0]].flatMap(([x, z]) => [bx([.008, ISO.h, .008], [x * ISO.r, ISO.y0 + ISO.h / 2, z * ISO.r]), ...[ISO.y0 + .004, ISO.y0 + ISO.h - .004].map(y => bx([x ? ISO.r : .008, .008, z ? ISO.r : .008], [x * ISO.r / 2, y, z * ISO.r / 2]))])} m="cut" shadow={false} />}
  </>
  return <Echo id="isolator">
    <Lift by={[0, .62, 0]}>
      <Shear y0={ISO.y0} h={ISO.h} bottom={ground} top={base}>
        <G id="isor" make={() => others().flatMap(([x, z]) => rubberY.map(y => cy(ISO.r, RH, [x, y + RH / 2, z], 'y', 28)))} m="rubber" />
        <G id="isos" make={() => others().flatMap(([x, z]) => steelY.map(y => cy(ISO.r - .012, SH, [x, y + SH / 2, z], 'y', 28)))} m="steel" />
      </Shear>
      {/* 右前角這一顆剖開四分之一 */}
      <Shear y0={ISO.y0} h={ISO.h} bottom={ground} top={base}><group position={[CUT_AT[0], 0, CUT_AT[2]]}>{one(cut)}</group></Shear>
      <Slide get={ground}><G id="isopl0" make={() => plate(ISO.y0 - .015)} m="darksteel" /></Slide>
      <Slide get={base}><G id="isopl1" make={() => plate(ISO.y0 + ISO.h + .015)} m="darksteel" /></Slide>
    </Lift>
  </Echo>
}

/* ---------- 支墩與隔震溝蓋板 ---------- */
function Pedestals() {
  return <>
    <Slide get={ground}><G id="ped0" make={() => XS.flatMap(x => ZS.map(z => RB([.5, ISO.y0 - .03 - RAFT, .5], [x, (RAFT + ISO.y0 - .03) / 2, z])))} m="concrete" /></Slide>
    <Lift by={[0, 1.3, 0]}><Slide get={base}>
      <G id="ped1" make={() => XS.flatMap(x => ZS.map(z => RB([.34, Y0 - .2 - (ISO.y0 + ISO.h + .03), .34], [x, (Y0 - .2 + ISO.y0 + ISO.h + .03) / 2, z], .012)))} m="shell" />
      {/* 隔震溝蓋板：固定在建築這一側，在壁頂上滑動 */}
      <G id="moat" make={() => [bx([.5, .012, 2.36], [-2.16, Y0 + .007, -.02]), bx([.5, .012, 2.36], [2.16, Y0 + .007, -.02]), bx([4.82, .012, .42], [0, Y0 + .007, -1.41])]} m="alu" />
      <G id="moatbar" make={() => range(10).flatMap(i => [-2.16, 2.16].map(x => bx([.42, .004, .02], [x, Y0 + .015, -1.05 + i * .23])))} m="darksteel" shadow={false} />
    </Slide></Lift>
  </>
}

export function Ground() {
  const cut = useStage(s => s.cut)
  return <group>
    <Table />
    <Slide get={ground}>
      <Fade ids={cut ? [] : ['foundation', 'diaphragm-wall', 'isolator']}><Tray /><Soil /></Fade>
      <Foundation /><Walls />
    </Slide>
    <Pedestals />
    <Isolators />
  </group>
}
