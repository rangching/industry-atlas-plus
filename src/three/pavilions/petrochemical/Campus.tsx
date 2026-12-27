import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Box, Cyl, Many, Mesh, Mover, Part, Person, Pipe, Shell, Slab, Spin, geo, reduced, useMat, type MatName, type V3 } from '../../kit'
import { Cabinet, Cut, Plate, Turn, disc, tube } from '../../kit/solid'
import type { SceneDef } from '../../Stage'
import { useStage } from '../../../store'
import { Beads } from './flow'
import { ball, bx, cy, merged, rb, rod, torus, trimShadows } from './geom'
import { MELT, RESIN, usePlastic } from './resin'

/* 石化園區到成型工廠（通用示意，距離與高度壓縮，不指任何實際廠區）。
   物料由左讀到右：原油碼頭 → 分餾塔 → 裂解爐 → 聚合反應器 → 造粒 → 成型工廠。 */
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const PI = Math.PI
const M = ({ k, make, m = 'steel', shadow = true }: { k: string; make: () => THREE.BufferGeometry[]; m?: MatName; shadow?: boolean }) =>
  <Mesh g={geo('pc-' + k, () => merged(make()))} m={m} shadow={shadow} />
const lathe = (pts: [number, number][], seg = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg)
/** 圓形平台與欄杆 */
function deck(r0: number, r1: number, y: number, x = 0, z = 0): THREE.BufferGeometry[] {
  return [lathe([[r0, y - .03], [r1, y - .03], [r1, y + .03], [r0, y + .03], [r0, y - .03]]).translate(x, 0, z), torus(r1 - .02, .022, [x, y + .48, z], 'y'), torus(r1 - .02, .016, [x, y + .26, z], 'y'),
    ...range(14).map(i => { const a = i / 14 * PI * 2, px = x + Math.cos(a) * (r1 - .02), pz = z + Math.sin(a) * (r1 - .02); return rod([px, y, pz], [px, y + .49, pz], .018, 5) })]
}
function ladder(x: number, z: number, y0: number, y1: number): THREE.BufferGeometry[] {
  return [rod([x - .16, y0, z], [x - .16, y1, z], .025, 6), rod([x + .16, y0, z], [x + .16, y1, z], .025, 6), ...range(Math.floor((y1 - y0) / .25)).map(i => bx([.32, .025, .025], [x, y0 + .2 + i * .25, z]))]
}
/** 浮頂儲槽 */
const tank = (x: number, z: number, r: number, h: number) => lathe([[r, 0], [r, h], [r - .07, h], [r - .07, h - .35], [0, h - .3]], 48).translate(x, 0, z)
function tankTrim(x: number, z: number, r: number, h: number): THREE.BufferGeometry[] {
  const at = (a: number, y: number, k = .17): V3 => [x + Math.sin(a) * (r + k), y, z + Math.cos(a) * (r + k)]
  return [torus(r + .015, .035, [x, h - .02, z], 'y'), torus(r + .01, .022, [x, h * .66, z], 'y'), torus(r + .01, .022, [x, h * .33, z], 'y'),
    ...range(12).map(i => { const a = .3 + i / 11 * 1.9; return bx([.34, .05, .16], at(a, i / 11 * h + .03, .08), 0, a) }),
    rod(at(.3, .5), at(1.25, h * .5 + .5), .025), rod(at(1.25, h * .5 + .5), at(2.2, h + .5), .025)]
}

/* ---------- 原油碼頭與儲槽 ---------- */
const HULL: [number, number][] = [[-1.25, -4.2], [1.25, -4.2], [1.3, 2.6], [.75, 3.9], [0, 4.6], [-.75, 3.9], [-1.3, 2.6]]
const hull = (y0: number, y1: number, k: number) => new THREE.ExtrudeGeometry(new THREE.Shape(HULL.map(([x, z]) => new THREE.Vector2(x * k, -z * k))), { depth: y1 - y0, bevelEnabled: false }).rotateX(-PI / 2).translate(0, y0, 0)
function Terminal() {
  return <Part id="oil-terminal" explode={[-2.4, 0, 1.2]} label={[-18.6, 4.2, -.4]} view={[.16, .55, 1]} dist={17}>
    {/* 油輪 */}
    <group position={[-23.1, 0, .3]}>
      <Mesh g={geo('pc-hull', () => hull(.02, .5, .96))} m="graphite" /><Mesh g={geo('pc-hull2', () => hull(.5, 1.05, 1))} m="enamelDark" /><Mesh g={geo('pc-deck', () => hull(1.05, 1.1, .94))} m="slab" />
      <M k="bridge" m="white" make={() => [rb([1.9, .7, 1.2], [0, 1.45, -3.1], .08), rb([1.5, .55, .9], [0, 2.07, -3.15], .08), rb([2.2, .08, .5], [0, 2.38, -2.95])]} />
      <M k="windows" m="ink" make={() => [bx([1.42, .22, .02], [0, 2.14, -2.69]), ...range(5).map(i => bx([.22, .2, .02], [-.62 + i * .31, 1.5, -2.49]))]} />
      <Cyl a={[.2, .26, .8]} p={[0, 2.75, -3.45]} m="orange" />
      <M k="deckpipes" m="alu" make={() => [-.32, 0, .32].map(x => rod([x, 1.24, -2.3], [x, 1.24, 3.0], .07)).concat(range(7).map(i => bx([.95, .12, .08], [0, 1.14, -2.1 + i * .82])))} />
      <M k="hatches" m="darksteel" make={() => [-.82, .82].flatMap(x => range(5).map(i => cy(.2, .1, [x, 1.15, -1.7 + i * .95])))} />
    </group>
    {/* 碼頭棧橋與卸油臂 */}
    <M k="jetty" m="concrete" make={() => [bx([1.3, .2, 5.6], [-20.95, .42, .3]), ...[-2.2, -.6, 1.0, 2.6].flatMap(z => [cy(.12, .6, [-21.45, .12, z + .1]), cy(.12, .6, [-20.45, .12, z + .1])])]} />
    {[-.8, 1.4].map(z => <group key={z}><Cyl a={[.14, .2, 1.3]} p={[-20.9, 1.17, z]} m="darksteel" /><Pipe pts={[[-20.9, 1.7, z], [-21.3, 3.0, z], [-22.2, 2.9, z], [-22.6, 1.3, z]]} d={.08} bend={.25} m="white" /><Box a={[.24, .24, .24]} p={[-20.75, 1.9, z]} m="graphite" /></group>)}
    <Pipe pts={[[-20.9, 1.2, -.8], [-20.3, .8, -.8], [-19.6, .8, -.8], [-19.6, .8, -3.3], [-19.0, .8, -3.3]]} d={.13} m="darksteel" />
    <Pipe pts={[[-20.9, 1.0, 1.4], [-19.85, .65, 1.4], [-19.85, .65, -.8], [-19.6, .8, -.8]]} d={.1} m="darksteel" />
    {/* 防溢堤與浮頂儲槽 */}
    <M k="dike" m="concrete" make={() => [bx([4.9, .35, .14], [-17, .17, -6.3]), bx([4.9, .35, .14], [-17, .17, 2.7]), bx([.14, .35, 9.1], [-19.45, .17, -1.8]), bx([.14, .35, 9.1], [-14.55, .17, -1.8])]} />
    <M k="tanks" m="white" make={() => [tank(-17.2, -3.8, 1.85, 2.4), tank(-17.2, .5, 1.6, 2.0)]} />
    <M k="tanktrim" m="darksteel" make={() => [...tankTrim(-17.2, -3.8, 1.85, 2.4), ...tankTrim(-17.2, .5, 1.6, 2.0)]} />
    <Pipe pts={[[-15.4, .35, -3.8], [-14.9, .35, -3.8], [-14.9, .35, .5], [-15.7, .35, .5]]} d={.1} m="darksteel" />
    <Person p={[-20.8, .52, 2.5]} r={-1.4} suit="blue" helmet="yellow" /><Person p={[-15.1, 0, 2.2]} r={.6} suit="orange" helmet="white" />
    <Plate lines={['CRUDE  T-101']} a={[1.3, .32]} p={[-17.2, 1.1, 2.115]} />
  </Part>
}

/* ---------- 分餾塔 ---------- */
const CX = -10.4, CR = 1.05, CH = 9.2
const TRAYS = range(10).map(i => 1.75 + i * .68)
const DRAWS: [number, string][] = [[6.86, 'NAPHTHA'], [5.5, 'KEROSENE'], [4.14, 'DIESEL'], [1.25, 'RESIDUE']]
/** 半圓塔板（留後半），一側缺口讓液體往下流 */
function half(r: number, th: number, side: number) {
  const pts = range(25).map(i => { const a = i / 24 * PI; return new THREE.Vector2(Math.max(-r, Math.min(r, Math.cos(a) * r)), Math.sin(a) * r) })
  const cut = pts.map(p => new THREE.Vector2(side > 0 ? Math.min(p.x, r * .62) : Math.max(p.x, -r * .62), p.y))
  return new THREE.ExtrudeGeometry(new THREE.Shape(cut), { depth: th, bevelEnabled: false }).rotateX(-PI / 2) // shape +y → -z
}
const lowC = new THREE.Color('#6a4314'), highC = new THREE.Color('#ffe9a0'), liqC = new THREE.Color('#c57f1c')
/** 塔內上升的蒸氣（下重上輕）與沿降液管往下的液體 */
function Vapor() {
  const ref = useRef<THREE.InstancedMesh>(null), m = usePlastic('#ffffff'), o = useMemo(() => new THREE.Object3D(), []), c = useMemo(() => new THREE.Color(), [])
  const N = 220, seeds = useMemo(() => { let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; return range(N).map(() => [R(), R(), R()]) }, [])
  const put = (t: number) => {
    seeds.forEach(([a, b, cc], i) => {
      if (i < 170) { const u = (a + t * .09 * (.8 + cc * .4)) % 1; o.position.set(CX + (b - .5) * 1.5 + Math.sin(t * 2 + i) * .05, 1.6 + u * (CH - 2), -.1 - cc * .65); o.scale.setScalar(.65 + u * .7); ref.current!.setColorAt(i, c.lerpColors(lowC, highC, u)) }
      else { const u = (a + t * .22) % 1, y = 8 - u * 6.4, k = Math.floor((8.2 - y) / .68); o.position.set(CX + (k % 2 ? -.76 : .76), y, -.2 - cc * .3); o.scale.setScalar(.85); ref.current!.setColorAt(i, liqC) }
      o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix)
    })
    ref.current!.instanceMatrix.needsUpdate = true; ref.current!.instanceColor!.needsUpdate = true
  }
  useLayoutEffect(() => { put(0); ref.current!.computeBoundingSphere() }, [])
  useFrame(({ clock }) => { if (!reduced) put(clock.elapsedTime) })
  return <instancedMesh ref={ref} args={[geo('vap', () => new THREE.SphereGeometry(.065, 8, 6)), m, N]} raycast={() => null} frustumCulled={false} />
}
function Column() {
  const cut = useStage(s => s.cut)
  return <Part id="distillation" explode={[-.8, 0, 2.6]} label={[CX, CH + 1.5, 0]} view={[.1, .16, 1]} dist={19}>
    <Cut at={[CX, 0, 0]} reach={2.6}>
      <Turn pts={[[CR - .1, .9], [CR, .9], [CR, CH - .3], [CR * .72, CH + .05], [0, CH + .2], [0, CH + .1], [(CR - .1) * .72, CH - .04], [CR - .1, CH - .34]]} p={[CX, 0, 0]} m="alu" seg={56} />
      <Turn pts={disc(CR - .09, .1)} p={[CX, 1.0, 0]} m="alu" />
      {[3.1, 6.2].map(y => <Turn key={y} pts={tube(CR + .07, CR, .1)} p={[CX, y, 0]} m="darksteel" />)}
    </Cut>
    <Turn pts={tube(CR + .05, CR - .3, .9)} p={[CX, .45, 0]} m="grey" /><Turn pts={tube(CR + .25, CR, .12)} p={[CX, .06, 0]} m="concrete" />
    {cut && <>
      <group position={[CX, 0, 0]}>
        <M k="trays" m="turned" make={() => TRAYS.map((y, i) => half(CR - .11, .05, i % 2 ? -1 : 1).translate(0, y, 0))} />
        <M k="trayliq" m="amberglass" shadow={false} make={() => TRAYS.map((y, i) => half(CR - .2, .08, i % 2 ? -1 : 1).translate(0, y + .05, 0))} />
        <M k="downcomer" m="darksteel" make={() => TRAYS.map((y, i) => bx([.035, .5, .5], [(i % 2 ? -1 : 1) * .62, y - .2, -.42]))} />
        <M k="sump" m="amberglass" shadow={false} make={() => [new THREE.CylinderGeometry(CR - .12, CR - .12, .45, 32, 1, false, PI / 2, PI).translate(0, 1.3, 0)]} />
      </group>
      <Vapor />
    </>}
    {/* 平台、爬梯、各段出料 */}
    <M k="coldecks" m="darksteel" make={() => [...deck(CR + .02, CR + .55, 3.45, CX, 0), ...deck(CR + .02, CR + .55, 6.3, CX, 0), ...deck(CR * .7, CR + .35, CH - .35, CX, 0)]} />
    <M k="colladder" m="grey" make={() => ladder(CX - CR - .35, .35, .05, CH - .3)} />
    {DRAWS.map(([y, n]) => <group key={n}><Cyl a={[.11, .11, .45]} axis="x" p={[CX + CR + .15, y, -.25]} m="steel" /><Cyl a={[.17, .17, .06]} axis="x" p={[CX + CR + .36, y, -.25]} m="darksteel" /><Plate lines={[n]} a={[1.0, .26]} p={[CX + CR + .95, y + .33, -.24]} /></group>)}
    <Pipe pts={[[CX, CH + .15, 0], [CX, CH + .55, 0], [CX + 1.95, CH + .55, 0], [CX + 1.95, CH - .65, 0]]} d={.13} m="steel" />
    <Plate lines={['LPG / GAS']} a={[.95, .26]} p={[CX + 1.05, CH + .9, .02]} />
    <Cyl a={[.34, .34, 1.1]} axis="x" p={[CX + 1.95, CH - .95, 0]} m="white" /><M k="drumsad" m="darksteel" make={() => [bx([.1, .5, .5], [CX + 1.55, CH - 1.4, 0]), bx([.1, .5, .5], [CX + 2.35, CH - 1.4, 0]), bx([1.3, .08, .6], [CX + 1.9, CH - 1.68, 0]), rod([CX + CR, CH - 2.4, 0], [CX + 2.4, CH - 1.7, 0], .05)]} />
    <Pipe pts={[[CX + 1.5, CH - 1.25, 0], [CX + 1.5, CH - 1.55, 0], [CX + .9, CH - 1.55, 0]]} d={.07} m="steel" />
    <Pipe pts={[[CX + CR + .3, 5.5, -.25], [CX + 2.1, 5.5, -.25], [CX + 2.1, 3.6, -3.4]]} d={.08} m="grey" />
    <Pipe pts={[[CX + CR + .3, 4.14, -.25], [CX + 1.75, 4.14, -.25], [CX + 1.75, 3.6, -3.4]]} d={.08} m="grey" />
    <Pipe pts={[[CX + CR + .3, 1.25, -.25], [CX + 1.7, 1.25, -.25], [CX + 1.7, .4, -2.6]]} d={.11} m="graphite" />
    <Pipe pts={[[CX + CR + .3, 6.86, -.25], [CX + 2.0, 6.86, .1], [-6.6, 4.8, .1], [FX - 1.7, 4.45, -.15]]} d={.1} bend={.35} m="steel" />
    {/* 原油加熱爐 */}
    <M k="heater" m="shell" make={() => [rb([1.3, 1.5, 1.4], [CX - 2.55, .85, 1.3], .12), rb([.8, .5, .9], [CX - 2.55, 1.85, 1.3], .08)]} />
    <Cyl a={[.16, .2, 2.2]} p={[CX - 2.55, 3.2, 1.3]} m="darksteel" />
    <Box a={[.55, .3, .02]} p={[CX - 2.55, .7, 2.01]} m="amber" shadow={false} />
    <Pipe pts={[[-14.9, .35, .5], [-14.9, .35, 1.3], [CX - 3.2, .6, 1.3]]} d={.11} m="darksteel" />
    <Pipe pts={[[CX - 1.9, 1.2, 1.3], [CX - 1.3, 1.6, 1.0], [CX - .7, 1.7, .5]]} d={.11} bend={.2} m="darksteel" />
    <Person p={[CX + 1.7, 0, 1.9]} r={-.7} suit="blue" helmet="white" />
  </Part>
}

/* ---------- 裂解爐 ---------- */
const FX = -3.7
const COILS = range(6).map(i => FX - 1.45 + i * .58)
/** 輻射段爐管：在爐膛裡上下來回 */
const coilPts = (x: number, z: number): V3[] => [[x - .14, 3.45, z], [x - .14, .95, z], [x + .14, .95, z], [x + .14, 3.45, z]]
function Flames({ at }: { at: V3[] }) {
  const ref = useRef<THREE.InstancedMesh>(null), m = useMat('amber'), o = useMemo(() => new THREE.Object3D(), [])
  const put = (t: number) => { at.forEach((q, i) => { const k = 1 + Math.sin(t * 11 + i * 2.1) * .18 + Math.sin(t * 17 + i) * .1; o.position.set(q[0], q[1] + .19 * k, q[2]); o.scale.set(1, k, 1); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix) }); ref.current!.instanceMatrix.needsUpdate = true }
  useLayoutEffect(() => { put(0); ref.current!.computeBoundingSphere() }, [])
  useFrame(({ clock }) => { if (!reduced) put(clock.elapsedTime) })
  return <instancedMesh ref={ref} args={[geo('flame', () => new THREE.ConeGeometry(.11, .38, 8)), m, at.length]} raycast={() => null} />
}
const BURNERS: V3[] = COILS.flatMap(x => [-.75, .2].map(z => [x, .52, z] as V3))
function Cracker() {
  return <Part id="cracker" explode={[0, 0, 3.2]} label={[FX + .9, 8.6, -.4]} view={[.18, .22, 1]} dist={16}>
    <M k="crbase" m="concrete" make={() => [bx([4.4, .25, 2.9], [FX, .12, -.3])]} />
    <Shell a={[4, 3.5, 2.4]} p={[FX, 2.0, -.3]} open={['z+']} m="shell" th={.14} />
    <M k="brick" m="wood" shadow={false} make={() => [bx([3.7, 3.2, .06], [FX, 2.0, -1.33])]} />
    <M k="ribs" m="darksteel" make={() => [-2.05, 2.05].flatMap(x => [-1.45, .85].map(z => bx([.14, 3.75, .14], [FX + x, 2.12, z]))).concat([1.1, 2.9].map(y => bx([4.2, .1, .1], [FX, y, -1.55])))} />
    {COILS.map(x => <Pipe key={x} pts={coilPts(x, -.45)} d={.065} bend={.13} m="brass" />)}
    <M k="header" m="darksteel" make={() => [rod([FX - 1.75, 3.5, -.45], [FX + 1.75, 3.5, -.45], .1)]} />
    <Flames at={BURNERS} />
    <M k="burner" m="darksteel" make={() => BURNERS.map(([x, , z]) => cy(.13, .14, [x, .46, z]))} />
    {/* 對流段與煙囪 */}
    <Shell a={[2.7, 1.35, 1.7]} p={[FX - .4, 4.45, -.4]} open={['z+']} m="alu" th={.1} />
    <M k="conv" m="steel" make={() => [4.1, 4.45, 4.8].flatMap((y, j) => range(2).map(k => rod([FX - 1.65, y, -.75 + k * .6 + (j % 2) * .15], [FX + .85, y, -.75 + k * .6 + (j % 2) * .15], .09)))} />
    <Turn pts={[[.34, 0], [.42, 0], [.34, 3.0], [.28, 3.0]]} p={[FX - .4, 5.1, -.4]} m="grey" />
    <M k="stackring" m="darksteel" make={() => [...deck(.34, .72, 7.4, FX - .4, -.4), torus(.36, .045, [FX - .4, 8.1, -.4], 'y'), torus(.43, .045, [FX - .4, 5.2, -.4], 'y')]} />
    <M k="crladder" m="grey" make={() => [...ladder(FX + 2.25, .55, .05, 3.75), bx([.7, .06, .7], [FX + 2.25, 3.78, .25])]} />
    {/* 急冷塔 */}
    <Turn pts={[[0, .2], [.5, .2], [.5, 3.9], [.36, 4.15], [0, 4.2]]} p={[FX + 3.15, 0, -.45]} m="white" />
    <M k="quench" m="darksteel" make={() => [torus(.52, .04, [FX + 3.15, 1.2, -.45], 'y'), torus(.52, .04, [FX + 3.15, 2.8, -.45], 'y'), ...deck(.5, .85, 2.0, FX + 3.15, -.45)]} />
    <Pipe pts={[[FX + 1.75, 3.5, -.45], [FX + 2.3, 3.5, -.45], [FX + 2.3, 2.9, -.45], [FX + 2.7, 2.9, -.45]]} d={.11} m="brass" />
    <Pipe pts={[[FX + 3.15, 4.15, -.45], [FX + 3.15, 4.7, -.45], [FX + 4.3, 4.7, -.45], [FX + 4.3, 3.6, -3.4]]} d={.11} m="steel" />
    <Cabinet a={[.8, 1.1, .5]} p={[FX - 2.6, 0, 1.2]} m="enamel" /><Plate lines={['CRACKING FURNACE']} a={[2.0, .24]} p={[FX, .13, 1.155]} />
    <Person p={[FX + 1.6, 0, 1.9]} r={-.4} suit="orange" helmet="yellow" />
  </Part>
}

/* ---------- 聚合反應器 ---------- */
const RX = 3.3
const LEGS: V3[] = [[RX - 1.2, 0, -.6], [RX - .2, 0, -.6], [RX - .2, 0, .5], [RX - 1.2, 0, .5]]
function Reactor() {
  return <Part id="polymer-reactor" explode={[1, 0, 2.6]} label={[RX - .7, 6.6, -.05]} view={[.25, .26, 1]} dist={15}>
    <M k="rbase" m="concrete" make={() => [bx([4.6, .2, 3.0], [RX + .5, .1, 0])]} />
    {/* 環管反應器：四支立管首尾相接，粉漿在裡面循環 */}
    <Pipe pts={[[RX - 1.2, .75, -.6], [RX - 1.2, 5.8, -.6], [RX - .2, 5.8, -.6], [RX - .2, .75, -.6], [RX - .2, .75, .5], [RX - .2, 5.8, .5], [RX - 1.2, 5.8, .5], [RX - 1.2, .75, .5], [RX - 1.2, .75, -.6]]} d={.2} bend={.42} m="white" />
    <M k="jacket" m="enamel" make={() => LEGS.map(([x, , z]) => cy(.27, 3.6, [x, 3.3, z]))} />
    <M k="jring" m="darksteel" make={() => LEGS.flatMap(([x, , z]) => [1.5, 2.4, 3.3, 4.2, 5.1].map(y => torus(.28, .03, [x, y, z], 'y')))} />
    <M k="rframe" m="darksteel" make={() => [[-1.65, -1.05], [.25, -1.05], [.25, .95], [-1.65, .95]].map(([x, z]) => bx([.1, 5.4, .1], [RX + x, 2.9, z])).concat([2.0, 4.0, 5.45].flatMap(y => [bx([2.0, .08, .08], [RX - .7, y, -1.05]), bx([2.0, .08, .08], [RX - .7, y, .95]), bx([.08, .08, 2.0], [RX - 1.65, y, -.05]), bx([.08, .08, 2.0], [RX + .25, y, -.05])]))} />
    <Turn pts={disc(.24, .5)} p={[RX - .7, .75, .5]} m="teal" /><Cyl a={[.18, .18, .45]} axis="x" p={[RX - .7, .75, .9]} m="graphite" />
    {/* 攪拌槽（剖開）與觸媒槽 */}
    <Cut at={[RX + 1.55, 0, 0]} reach={1.6}>
      <Turn pts={[[0, .7], [.75, .85], [.85, 1.05], [.85, 2.75], [.62, 3.05], [0, 3.15], [0, 3.05], [.58, 2.95], [.77, 2.7], [.77, 1.1], [.68, .93], [0, .8]]} p={[RX + 1.55, 0, 0]} m="steel" />
    </Cut>
    <M k="rlegs" m="darksteel" make={() => [-.6, .6].flatMap(x => [-.5, .5].map(z => bx([.1, .95, .1], [RX + 1.55 + x, .65, z])))} />
    <Turn pts={tube(.9, .85, .1)} p={[RX + 1.55, 2.55, -.001]} m="darksteel" />
    <group position={[RX + 1.55, 0, 0]}><Cyl a={[.05, .05, 2.3]} p={[0, 2.2, 0]} m="chrome" /><Spin speed={3.2}>{[1.25, 2.0].map(y => <group key={y}><Box a={[1.1, .14, .1]} p={[0, y, 0]} m="brass" /><Box a={[.1, .14, 1.1]} p={[0, y, 0]} m="brass" /></group>)}</Spin><Turn pts={disc(.22, .4)} p={[0, 3.5, 0]} m="teal" /><Turn pts={disc(.14, .18)} p={[0, 3.22, 0]} m="darksteel" /></group>
    <Turn pts={[[0, 3.5], [.22, 3.6], [.22, 4.5], [0, 4.62]]} p={[RX + 2.5, 0, -.75]} m="blue" /><M k="catsup" m="darksteel" make={() => [bx([.08, 3.5, .08], [RX + 2.5, 1.85, -.75])]} />
    <Pipe pts={[[RX + 2.5, 3.55, -.75], [RX + 2.5, 3.3, -.75], [RX + 1.9, 3.0, -.3]]} d={.05} m="blue" />
    <Pipe pts={[[RX - .2, 1.6, .5], [RX + .4, 1.6, .5], [RX + .4, 1.9, .1], [RX + .8, 1.9, 0]]} d={.1} m="steel" />
    <Pipe pts={[[RX - 1.2, 4.9, -.6], [RX - 1.9, 4.9, -.6], [RX - 1.9, 3.6, -3.4]]} d={.11} m="steel" />
    <Pipe pts={[[RX + 1.55, .75, 0], [RX + 1.55, .45, 0], [RX + 1.55, .45, .9], [PX - 1.0, .45, .9]]} d={.09} m="white" />
    <Person p={[RX + 2.4, .2, 1.3]} r={-.9} suit="blue" helmet="white" /><Plate lines={['LOOP REACTOR']} a={[1.5, .26]} p={[RX - .7, 2.05, .99]} />
  </Part>
}

/* ---------- 造粒與粒料倉 ---------- */
const PX = 9.5
const SILOS = [PX + .2, PX + 1.9, PX + 3.6]
const pelG = () => geo('pel', () => new THREE.CylinderGeometry(.05, .05, .09, 8))
function PelletRain({ at, fall, k = 26 }: { at: V3; fall: number; k?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null), m = usePlastic(RESIN), o = useMemo(() => new THREE.Object3D(), [])
  const put = (t: number) => { for (let i = 0; i < k; i++) { const u = (i / k + t * .9) % 1; o.position.set(at[0] + Math.sin(i * 2.4) * .09, at[1] - u * fall, at[2] + Math.cos(i * 3.1) * .09); o.rotation.set(i, t * 3, i * 2); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix) } ref.current!.instanceMatrix.needsUpdate = true }
  useLayoutEffect(() => { put(0); ref.current!.computeBoundingSphere() }, [])
  useFrame(({ clock }) => { if (!reduced) put(clock.elapsedTime) })
  return <instancedMesh ref={ref} args={[pelG(), m, k]} raycast={() => null} />
}
/** 一小堆粒料 */
function Pile({ p }: { p: V3 }) {
  const ref = useRef<THREE.InstancedMesh>(null), m = usePlastic(RESIN)
  useLayoutEffect(() => {
    let s = 9; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, o = new THREE.Object3D()
    for (let i = 0; i < 170; i++) { const r = Math.sqrt(R()) * .45, a = R() * 6.3; o.position.set(p[0] + Math.cos(a) * r, p[1] + (1 - r / .45) * .28 * R() + .03, p[2] + Math.sin(a) * r); o.rotation.set(R() * 6, R() * 6, R() * 6); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix) }
    ref.current!.instanceMatrix.needsUpdate = true; ref.current!.computeBoundingSphere()
  }, [])
  return <instancedMesh ref={ref} args={[pelG(), m, 170]} raycast={() => null} />
}
function Pelletizing() {
  return <Part id="pelletizing" explode={[2, 0, 1.8]} label={[PX + 1.9, 6.6, -2.3]} view={[.05, .4, 1]} dist={14}>
    <M k="pbase" m="concrete" make={() => [bx([5.6, .2, 5.4], [PX + 1.3, .1, -1.0])]} />
    {/* 擠壓機：馬達、齒輪箱、料筒、切粒室 */}
    <M k="exbase" m="enamelDark" make={() => [bx([4.0, .5, .7], [PX + .6, .45, .9])]} />
    <Cyl a={[.3, .3, .8]} axis="x" p={[PX - 1.0, 1.15, .9]} m="blue" /><M k="gearbox" m="enamel" make={() => [rb([.7, .8, .7], [PX - .25, 1.1, .9], .08)]} />
    <Cyl a={[.26, .26, 2.2]} axis="x" p={[PX + 1.2, 1.15, .9]} m="steel" />
    <M k="exbands" m="darksteel" make={() => range(7).map(i => cy(.31, .12, [PX + .3 + i * .3, 1.15, .9], 'x'))} />
    <Turn pts={[[.1, 0], [.34, .42], [.3, .42], [.06, 0]]} p={[PX + .75, 1.4, .9]} m="alu" />
    <Cyl a={[.34, .34, .2]} axis="x" p={[PX + 2.4, 1.15, .9]} m="brass" /><Turn pts={disc(.42, .45)} axis="x" p={[PX + 2.75, 1.15, .9]} m="alu" /><Box a={[.3, .3, .05]} p={[PX + 2.75, 1.15, 1.34]} m="glass" />
    {/* 離心乾燥機與振動篩 */}
    <Cyl a={[.42, .42, 1.7]} p={[PX + 3.75, 1.05, .9]} m="white" /><Turn pts={disc(.48, .12)} p={[PX + 3.75, 1.96, .9]} m="darksteel" />
    <Pipe pts={[[PX + 2.95, 1.15, .9], [PX + 3.35, 1.15, .9]]} d={.13} m="alu" />
    <Box a={[1.0, .14, .6]} p={[PX + 2.9, .75, -.15]} r={[0, 0, -.13]} m="teal" bevel={.03} /><M k="shaker" m="darksteel" make={() => [-.35, .35].map(x => bx([.1, .55, .4], [PX + 2.9 + x, .45, -.15]))} />
    <Pipe pts={[[PX + 3.75, 2.0, .9], [PX + 3.75, 5.6, .9], [PX + 3.75, 5.6, -2.3], [PX + .2, 5.6, -2.3], [PX + .2, 4.9, -2.3]]} d={.09} bend={.3} m="alu" />
    {/* 三座粒料倉 */}
    {SILOS.map((x, i) => <group key={x}><Turn pts={[[.14, 1.3], [.72, 2.0], [.72, 4.7], [.3, 4.95], [0, 4.98], [0, 4.9], [.26, 4.88], [.68, 4.66], [.68, 2.02], [.12, 1.34]]} p={[x, 0, -2.3]} m={i === 1 ? 'shell' : 'alu'} />
      <Pipe pts={[[x, 5.6, -2.3], [x, 4.9, -2.3]]} d={.09} m="alu" /></group>)}
    <M k="sillegs" m="darksteel" make={() => SILOS.flatMap(x => [-.5, .5].flatMap(a => [-.5, .5].map(b => bx([.09, 2.0, .09], [x + a, 1.1, -2.3 + b])))).concat([bx([4.6, .07, .07], [PX + 1.9, .9, -1.8])])} />
    <M k="silrings" m="darksteel" make={() => SILOS.flatMap(x => [torus(.74, .04, [x, 2.02, -2.3], 'y'), torus(.73, .03, [x, 3.35, -2.3], 'y'), torus(.74, .04, [x, 4.68, -2.3], 'y')])} />
    <PelletRain at={[PX + 1.9, 1.3, -2.3]} fall={.95} /><PelletRain at={[PX + 2.9, .68, .2]} fall={.45} k={12} />
    <M k="pelbin" m="teal" make={() => [bx([1.1, .05, 1.0], [PX + 1.9, .23, -2.3]), bx([1.1, .4, .05], [PX + 1.9, .43, -1.82]), bx([1.1, .4, .05], [PX + 1.9, .43, -2.78]), bx([.05, .4, 1.0], [PX + 1.37, .43, -2.3]), bx([.05, .4, 1.0], [PX + 2.43, .43, -2.3])]} />
    <Pile p={[PX + 1.9, .28, -2.3]} />
    <Plate lines={['PELLET SILOS']} a={[1.4, .3]} p={[PX + 1.9, 3.0, -1.57]} />
    <Person p={[PX - .9, .2, 1.95]} r={.5} suit="white" helmet="white" />
  </Part>
}

/* ---------- 球形槽與管廊 ---------- */
const SPH: V3[] = [[.4, 2.15, -7.4], [3.9, 2.15, -7.4], [7.4, 2.15, -7.4]]
const RACK_Z = -3.4
const BENTS = range(13).map(i => -13 + i * 2.2)
const RACK: [MatName, number, number, number][] = [['steel', 3.6, -.42, .11], ['brass', 3.6, -.12, .09], ['grey', 3.6, .2, .12], ['blue', 3.6, .48, .08], ['enamel', 3.0, -.35, .12], ['yellow', 3.0, .05, .08], ['white', 3.0, .4, .1]]
function Spheres() {
  const around = (x: number, z: number, a: number, h: number): V3 => [x + Math.cos(a) * 1.36, h, z + Math.sin(a) * 1.36]
  return <Part id="sphere-piperack" explode={[0, 0, -3]} label={[3.9, 4.9, -7.4]} view={[.15, .75, 1]} dist={20}>
    <M k="sph" m="white" make={() => SPH.map(p => ball(1.4, p, 40, 28))} />
    <M k="sphlegs" m="darksteel" make={() => SPH.flatMap(([x, y, z]) => range(8).flatMap(i => { const a = i / 8 * PI * 2; return [rod(around(x, z, a, 0), around(x, z, a, y), .08), rod(around(x, z, a, .2), around(x, z, a + PI / 4, y - .5), .025, 5), cy(.14, .08, around(x, z, a, .04))] }))} />
    <M k="sphdeck" m="grey" make={() => SPH.flatMap(([x, y, z]) => [torus(1.42, .045, [x, y, z], 'y'), ...deck(0, .45, y + 1.42, x, z), ...range(14).map(i => { const a = i / 13 * PI * .5; return bx([.3, .04, .18], [x + Math.sin(a) * 1.5, y - 1.8 + i / 13 * 3.2, z + Math.cos(a) * 1.5], 0, a) })])} />
    <M k="sphpipe" m="steel" make={() => SPH.flatMap(([x, , z]) => [rod([x, .75, z], [x, .35, z], .11), rod([x, .35, z], [x, .35, RACK_Z - .85], .11), rod([x, .35, RACK_Z - .85], [x, 3.0, RACK_Z - .85], .11), rod([x, 3.0, RACK_Z - .85], [x, 3.0, RACK_Z - .35], .11)])} />
    <Plate lines={['LPG / ETHYLENE']} a={[1.6, .34]} p={[3.9, 2.2, -5.985]} />
    {/* 管廊：門型架上排滿不同介質的管線 */}
    <M k="bents" m="darksteel" make={() => BENTS.flatMap(x => [bx([.12, 3.6, .12], [x, 1.8, RACK_Z - .65]), bx([.12, 3.6, .12], [x, 1.8, RACK_Z + .65]), bx([.12, .12, 1.45], [x, 2.84, RACK_Z]), bx([.12, .12, 1.45], [x, 3.44, RACK_Z])]).concat([bx([26.4, .1, .06], [.2, 2.84, RACK_Z - .7]), bx([26.4, .1, .06], [.2, 3.44, RACK_Z + .7])])} />
    {RACK.map(([m, y, z, d]) => <Cyl key={m} a={[d, d, 26.6]} axis="x" p={[.2, y, RACK_Z + z]} m={m} seg={12} />)}
  </Part>
}

/* ---------- 燃燒塔與冷卻水塔 ---------- */
const FLX = -18.6, FLZ = -9.4
function Flame() {
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => { if (reduced) return; const t = clock.elapsedTime; g.current!.scale.set(1 + Math.sin(t * 9) * .08, 1 + Math.sin(t * 13) * .14 + Math.sin(t * 7) * .08, 1); g.current!.rotation.z = Math.sin(t * 3) * .08 })
  return <group ref={g} position={[FLX, 10.15, FLZ]}><Turn pts={[[0, 0], [.22, .15], [.3, .45], [.14, .95], [0, 1.45]]} m="orange" seg={16} shadow={false} /><Turn pts={[[0, .05], [.15, .2], [.18, .5], [.07, .8], [0, 1.0]]} p={[0, 0, .14]} m="amber" seg={16} shadow={false} /></group>
}
const CELLS = [-15.6, -13.4, -11.2], CZ = -8.6
function Steam() {
  const ref = useRef<THREE.InstancedMesh>(null), m = useMat('glass'), o = useMemo(() => new THREE.Object3D(), [])
  const put = (t: number) => { let k = 0; for (const x of CELLS) for (let i = 0; i < 6; i++) { const u = (i / 6 + t * .16) % 1; o.position.set(x + u * u * .9 + Math.sin(i * 7) * .15, 2.85 + u * 2.4, CZ + Math.cos(i * 5) * .2); o.scale.setScalar((.25 + u * .55) * Math.min(1, (1 - u) * 4)); o.updateMatrix(); ref.current!.setMatrixAt(k++, o.matrix) } ref.current!.instanceMatrix.needsUpdate = true }
  useLayoutEffect(() => { put(.4); ref.current!.computeBoundingSphere() }, [])
  useFrame(({ clock }) => { if (!reduced) put(clock.elapsedTime) })
  return <instancedMesh ref={ref} args={[geo('steam', () => new THREE.SphereGeometry(.7, 12, 9)), m, CELLS.length * 6]} raycast={() => null} frustumCulled={false} />
}
function FlareCooling() {
  return <Part id="flare-cooling" explode={[-2, 0, -2.6]} label={[FLX + .8, 8.2, FLZ]} view={[.18, .34, 1]} dist={23}>
    <M k="flare" m="grey" make={() => [cy(.2, 10, [FLX, 5.0, FLZ], 'y', 18, .28), cy(.28, .35, [FLX, 10.0, FLZ], 'y', 18, .22)]} />
    <M k="flarest" m="darksteel" make={() => [...[[-1.3, -1.0], [1.3, -1.0], [0, 1.4]].flatMap(([x, z]) => [rod([FLX + x, 0, FLZ + z], [FLX + x * .2, 8.4, FLZ + z * .2], .06, 6), bx([.4, .2, .4], [FLX + x, .1, FLZ + z])]), ...[2, 4, 6, 8].map(y => torus(.3 + (8.4 - y) * .02, .035, [FLX, y, FLZ], 'y')), ...deck(.2, .7, 9.2, FLX, FLZ), cy(.45, 1.3, [FLX + .2, .65, FLZ + 2.3])]} />
    <Pipe pts={[[FLX + .2, 1.3, FLZ + 2.3], [FLX + .2, 1.75, FLZ + 2.3], [FLX, 1.75, FLZ + 1.4], [FLX, 1.75, FLZ + .2]]} d={.09} m="steel" />
    <Pipe pts={[[-13, 3.0, RACK_Z - .5], [FLX + .2, 3.0, RACK_Z - .5], [FLX + .2, 3.0, FLZ + 2.3], [FLX + .2, 1.3, FLZ + 2.3]]} d={.08} m="steel" />
    <Flame />
    {/* 冷卻水塔：百葉進風、頂部風扇 */}
    <M k="basin" m="concrete" make={() => [bx([7.0, .45, 2.8], [-13.4, .22, CZ])]} />
    <M k="cells" m="shell" make={() => CELLS.map(x => rb([2.05, 1.7, 2.3], [x, 1.45, CZ], .06))} />
    <M k="louvre" m="grey" make={() => CELLS.flatMap(x => range(5).map(i => bx([1.75, .07, .18], [x, .85 + i * .25, CZ + 1.18])))} />
    <M k="stacks" m="white" make={() => CELLS.map(x => lathe([[.82, 2.3], [.7, 2.75], [.63, 2.75], [.75, 2.3], [.82, 2.3]], 32).translate(x, 0, CZ))} />
    {CELLS.map(x => <Spin key={x} speed={5} p={[x, 2.55, CZ]}><Box a={[1.2, .04, .2]} m="darksteel" /><Box a={[.2, .04, 1.2]} m="darksteel" /></Spin>)}
    <Steam />
    <Pipe pts={[[-10.2, .35, CZ + .9], [-3.0, .35, CZ + .9], [-3.0, .35, -2.2], [-2.6, .35, -1.7]]} d={.14} m="blue" />
    <Person p={[-10.4, 0, -6.4]} r={.3} suit="blue" helmet="yellow" />
  </Part>
}

/* ---------- 成型工廠 ---------- */
const SX = 18.3
const cupG = () => geo('minicup', () => lathe([[0, -.09], [.085, -.09], [.11, .09], [.095, .09], [.072, -.07], [0, -.07]], 18))
/** 縮小版射出機：鎖模側週期開合，做好的杯子掉到下面 */
function Mini({ p, phase }: { p: V3; phase: number }) {
  const mv = useRef<THREE.Group>(null), cup = useRef<THREE.Mesh>(null), m = usePlastic(RESIN)
  useFrame(({ clock }) => {
    const u = reduced ? .5 : (clock.elapsedTime / 4 + phase) % 1, open = u < .15 ? 1 - u / .15 : u > .72 ? Math.min(1, (u - .72) / .14) : 0
    mv.current!.position.x = -open * .22; cup.current!.visible = u > .86; cup.current!.position.y = .82 - Math.min(1, (u - .86) / .1) * .25
  })
  return <group position={p}>
    <M k="mini-base" m="white" make={() => [rb([2.9, .45, .8], [0, .25, 0], .05)]} />
    <M k="mini-green" m="enamel" make={() => [rb([.14, .7, .7], [-1.3, .82, 0]), rb([.14, .7, .7], [-.22, .82, 0]), rb([.45, .55, .6], [1.2, .76, 0], .06)]} />
    <M k="mini-bars" m="chrome" make={() => [.57, 1.07].flatMap(y => [-.26, .26].map(z => rod([-1.34, y, z], [-.16, y, z], .03)))} />
    <group ref={mv}><M k="mini-mov" m="steel" make={() => [rb([.13, .66, .66], [-.57, .82, 0]), rb([.14, .36, .36], [-.44, .82, 0]), rod([-1.2, .82, 0], [-.63, .82, 0], .07)]} /></group>
    <M k="mini-mold" m="steel" make={() => [rb([.14, .36, .36], [-.3, .82, 0])]} />
    <M k="mini-barrel" m="darksteel" make={() => [rod([-.15, .82, 0], [1.0, .82, 0], .1), ...range(4).map(i => cy(.13, .12, [.08 + i * .24, .82, 0], 'x'))]} />
    <M k="mini-hop" m="alu" make={() => [lathe([[.06, 0], [.24, .28], [.24, .62], [0, .66]], 24).translate(.82, .9, 0)]} />
    <Box a={[.3, .34, .05]} p={[1.18, 1.3, .32]} m="white" bevel={.02} /><Box a={[.22, .2, .012]} p={[1.18, 1.33, .352]} m="ink" />
    <mesh ref={cup} geometry={cupG()} material={m} position={[-.45, .82, 0]} raycast={() => null} />
  </group>
}
const CUPBELT: V3[] = [[SX - 2.9, .62, .55], [SX + 2.6, .62, .55]]
const STACK: V3[] = range(48).map(i => [SX + 2.6 + (i % 4) * .24, .36 + Math.floor(i / 16) * .2, 1.6 + (Math.floor(i / 4) % 4) * .24])
/** 輸送帶上與堆好的杯子（在零件內部讀材質，才會跟著變淡） */
function ShopCups() {
  const cupM = usePlastic(RESIN), stacks = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => { const o = new THREE.Object3D(); STACK.forEach((q, i) => { o.position.set(...q); o.updateMatrix(); stacks.current!.setMatrixAt(i, o.matrix) }); stacks.current!.instanceMatrix.needsUpdate = true; stacks.current!.computeBoundingSphere() }, [])
  return <>
    {range(7).map(i => <Mover key={i} path={CUPBELT} speed={.5} offset={i / 7} face={false}><mesh geometry={cupG()} material={cupM} raycast={() => null} /></Mover>)}
    <instancedMesh ref={stacks} args={[cupG(), cupM, STACK.length]} castShadow raycast={() => null} />
  </>
}
function Shop() {
  return <Part id="molding-shop" explode={[3, 0, 1]} label={[SX, 4.9, -2.6]} view={[-.12, .55, 1]} dist={17}>
    <Slab a={[8.2, .16, 7.6]} p={[SX, .08, -.6]} grid={.8} />
    <Shell a={[8.2, 3.7, 7.6]} p={[SX, 2.0, -.6]} open={['y+', 'z+']} m="white" th={.14} />
    {/* 後牆天車：吊模具用 */}
    <M k="rails" m="darksteel" make={() => [-3.75, 3.95].map(x => bx([.1, .14, 3.4], [SX + x, 3.3, -2.45]))} />
    <Box a={[7.8, .22, .24]} p={[SX + .1, 3.48, -3.6]} m="yellow" bevel={.03} /><Box a={[.3, .22, .3]} p={[SX + 1.5, 3.28, -3.6]} m="graphite" bevel={.04} />
    <M k="shopwin" m="lens" shadow={false} make={() => range(5).map(i => bx([1.0, .7, .02], [SX - 3 + i * 1.5, 2.5, -4.25]))} />
    <group position={[0, .16, 0]}><Mini p={[SX - 1.9, 0, -2.6]} phase={0} /><Mini p={[SX + 1.5, 0, -2.6]} phase={.33} /><Mini p={[SX - 1.2, 0, -.7]} phase={.66} /></group>
    <Cyl a={[.55, .55, 1.6]} p={[SX + 3.3, 2.0, -3.3]} m="alu" /><Turn pts={[[.1, 0], [.55, .45], [.5, .45], [.06, 0]]} p={[SX + 3.3, .75, -3.3]} m="alu" />
    <M k="shopsilo" m="darksteel" make={() => [-.4, .4].flatMap(a => [-.4, .4].map(b => bx([.07, 1.4, .07], [SX + 3.3 + a, .85, -3.3 + b])))} />
    <Pipe pts={[[SX + 3.3, 2.85, -3.3], [SX + 3.3, 3.2, -3.3], [SX - 1.08, 3.2, -3.3], [SX - 1.08, 3.2, -2.6], [SX - 1.08, 1.75, -2.6]]} d={.05} bend={.2} m="alu" />
    <M k="cupbelt" m="rubber" make={() => [bx([5.7, .06, .4], [SX - .15, .5, .55])]} />
    <M k="cupframe" m="alu" make={() => [-.22, .22].map(z => bx([5.8, .12, .05], [SX - .15, .46, .55 + z])).concat(range(5).map(i => bx([.08, .3, .4], [SX - 2.8 + i * 1.33, .28, .55])))} />
    <ShopCups />
    <M k="pallets" m="wood" make={() => [bx([1.15, .1, 1.1], [SX + 2.96, .21, 1.96]), bx([1.1, .1, 1.1], [SX + 1.0, .21, 2.1])]} />
    <M k="boxes" m="wood" make={() => range(4).map(i => rb([.46, .34, .42], [SX + .75 + (i % 2) * .5, .43, 1.85 + Math.floor(i / 2) * .48], .02)).concat([rb([.46, .34, .42], [SX + 1.0, .78, 2.1], .02)])} />
    <Person p={[SX - 2.6, .16, 1.55]} r={PI - .3} suit="teal" /><Person p={[SX + .2, .16, -1.5]} r={-.4} suit="white" />
    <Cabinet a={[.7, 1.2, .5]} p={[SX - 3.5, .16, -3.7]} m="enamel" />
    <Plate lines={['MOLDING SHOP']} a={[2.4, .42]} p={[SX, 3.2, -4.24]} />
  </Part>
}

/* ---------- 地面、海、道路、車輛（不可點） ---------- */
function Truck({ tankBody }: { tankBody?: boolean }) { // 車頭朝 +z
  return <group>
    <Box a={[.95, .12, 2.6]} p={[0, .42, 0]} m="graphite" /><Box a={[.95, .85, .7]} p={[0, .9, 1.0]} m="enamel" bevel={.12} /><Box a={[.82, .32, .03]} p={[0, 1.05, 1.36]} m="ink" />
    {tankBody ? <><Cyl a={[.52, .52, 1.6]} axis="z" p={[0, 1.02, -.4]} m="white" /><Cyl a={[.56, .56, .08]} axis="z" p={[0, 1.02, -.4]} m="blue" /></> : <><Box a={[1.0, .9, 1.7]} p={[0, .95, -.4]} m="white" bevel={.05} /><Box a={[1.02, .12, 1.72]} p={[0, .95, -.4]} m="blue" /></>}
    <M k="wheels" m="rubber" make={() => [-.5, .5].flatMap(x => [-.95, -.45, .95].map(z => cy(.22, .18, [x, .24, z], 'x', 16)))} />
  </group>
}
const ROAD: V3[] = [[-12, .02, 4.9], [23, .02, 4.9], [23, .02, 6.3], [-12, .02, 6.3], [-12, .02, 4.9]]
function Ground() {
  return <group raycast={() => null}>
    <Box a={[44, .4, 20]} p={[2.2, -.21, -1.5]} m="slab" />
    <Box a={[5.9, .34, 20]} p={[-22.75, -.25, -1.5]} m="water" />
    <Box a={[.3, .46, 20]} p={[-19.75, -.18, -1.5]} m="concrete" />
    <Box a={[37, .03, 2.8]} p={[5.5, .0, 5.6]} m="graphite" />
    <Many a={[.7, .012, .07]} at={range(22).map(i => [-11 + i * 1.6, .025, 5.6] as V3)} m="yellow" />
    <Many a={[1.6, .012, .12]} at={range(8).map(i => [-24.6 + (i % 3) * 1.4, -.07, -9 + i * 2.1] as V3)} m="shell" />
    {[[-13, 8], [-8, 8], [-3, 8], [13.5, -8], [16.5, -7], [20, -8.5], [23, -6], [11.6, -9.5]].map(([x, z]) => <group key={x} position={[x, 0, z]}><Cyl a={[.07, .09, .5]} p={[0, .25, 0]} m="wood" seg={8} /><Turn pts={[[0, 0], [.55, .1], [.42, .55], [0, 1.3]]} p={[0, .45, 0]} m="grass" seg={12} /></group>)}
    <Box a={[10, .025, 4]} p={[17.5, .0, -8]} m="grass" />
    <Mover path={ROAD} speed={2.2} offset={.3}><Truck /></Mover>
    <Mover path={ROAD} speed={2.2} offset={.78}><Truck tankBody /></Mover>
  </group>
}

/* ---------- 一顆料的旅程：同一顆醒目的粒子串起整個園區 ---------- */
type Form = 'crude' | 'naphtha' | 'ethylene' | 'polymer' | 'pellet' | 'cup'
const LEG: [Form, V3[]][] = [
  ['crude', [[-23.1, 1.6, -.8], [-22.2, 2.95, -.8], [-21.3, 3.05, -.8], [-20.9, 1.75, -.8], [-20.3, .95, -.8], [-19.6, .95, -.8], [-19.6, .95, -3.3], [-17.2, 2.7, -3.8], [-15.4, .5, -3.8], [-14.9, .5, -3.8], [-14.9, .5, 1.3], [CX - 2.55, .9, 2.15], [CX - 1.3, 1.75, 1.05], [CX - .5, 1.8, .15]]],
  ['naphtha', [[CX - .5, 1.8, .15], [CX + .15, 3.2, .1], [CX - .2, 4.8, .1], [CX + .2, 6.86, .1], [CX + 1.35, 6.86, -.2], [CX + 2.0, 6.95, .15], [-6.6, 4.9, .15], [FX - 1.7, 4.55, -.1], [FX - 1.59, 3.6, -.3]]],
  ['ethylene', [[FX - 1.59, 3.6, -.35], ...coilPts(COILS[0], -.35), ...coilPts(COILS[2], -.35), ...coilPts(COILS[4], -.35), [FX + 2.3, 3.6, -.35], [FX + 2.55, 2.95, .15], [FX + 3.15, 4.4, .1], [FX + 4.3, 4.85, -.45], [FX + 4.3, 3.8, -3.4], [RX - 1.9, 3.8, -3.4], [RX - 1.9, 4.9, -.6], [RX - 1.2, 4.9, -.6]]],
  ['polymer', [[RX - 1.2, 4.9, -.4], [RX - 1.2, 6.05, -.6], [RX - .2, 6.05, -.6], [RX - .2, .75, -.4], [RX - .2, .75, .75], [RX - .2, 6.05, .75], [RX - 1.2, 6.05, .75], [RX - 1.2, 1.6, .75], [RX - .2, 1.85, .75], [RX + .5, 2.0, .7], [RX + 1.55, 2.0, .9], [RX + 1.55, .65, 1.1], [PX - 1.2, .65, 1.2], [PX + .75, 2.3, 1.0], [PX + .75, 1.5, 1.1]]],
  ['pellet', [[PX + .75, 1.55, 1.25], [PX + 2.75, 1.35, 1.45], [PX + 3.75, 2.4, 1.35], [PX + 3.75, 5.85, .9], [PX + 3.75, 5.85, -2.3], [PX + 1.9, 5.85, -2.3], [PX + 1.9, 1.2, -1.45], [PX + 3.2, .9, 1.4], [PX + 3.8, 1.3, 4.9], [SX - 3.6, 1.6, 4.9], [SX - 3.4, 3.4, -2.6], [SX - 1.08, 3.4, -2.6], [SX - 1.08, 1.7, -2.2]]],
  ['cup', [[SX - 1.6, 1.1, -2.1], [SX - 2.35, .9, .55], [SX + 2.5, .9, .55], [SX + 2.95, 1.3, 1.95]]],
]
const SPEED = 4.2, HOLD = 1.6
const COLOR: Record<Form, string> = { crude: '#3a240c', naphtha: '#f5c451', ethylene: '#48d6e0', polymer: '#f4f6f2', pellet: RESIN, cup: RESIN }
function Journey() {
  const root = useRef<THREE.Group>(null), body = useRef<THREE.Mesh>(null), cup = useRef<THREE.Mesh>(null), halo = useRef<THREE.Group>(null)
  const path = useMemo(() => {
    const pts: { p: THREE.Vector3; d: number; f: Form }[] = []; let d = 0
    for (const [f, leg] of LEG) for (const q of leg) { const p = new THREE.Vector3(...q); if (pts.length) d += p.distanceTo(pts[pts.length - 1].p); pts.push({ p, d, f }) }
    return { pts, total: d }
  }, [])
  const m = useMemo(() => new THREE.MeshStandardMaterial({ roughness: .35 }), []), ring = useMemo(() => new THREE.MeshBasicMaterial({ color: MELT, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide }), [])
  useLayoutEffect(() => () => { m.dispose(); ring.dispose() }, [m, ring])
  const show = useStage(s => !s.part && s.explode < .05)
  const put = (t: number, cam: THREE.Camera) => {
    const run = path.total / SPEED, u = reduced ? run * .8 : t % (run + HOLD), d = Math.min(path.total, u * SPEED), { pts } = path
    let i = 1; while (i < pts.length - 1 && pts[i].d < d) i++
    const a = pts[i - 1], b = pts[i]
    root.current!.position.lerpVectors(a.p, b.p, (d - a.d) / (b.d - a.d || 1))
    const f = b.f
    body.current!.visible = f !== 'cup'; cup.current!.visible = f === 'cup'
    if (f === 'pellet') { body.current!.scale.set(.85, 1.3, .85); body.current!.rotation.set(0, 0, PI / 2) } else { body.current!.scale.setScalar(f === 'ethylene' ? 1 + Math.sin(t * 9) * .12 : 1); body.current!.rotation.set(0, 0, 0) }
    m.color.set(COLOR[f]); m.emissive.set(COLOR[f]); m.emissiveIntensity = f === 'crude' ? 0 : .3
    halo.current!.quaternion.copy(cam.quaternion); halo.current!.scale.setScalar(1 + (reduced ? 0 : Math.sin(t * 4) * .1))
  }
  useFrame(({ clock, camera }) => put(clock.elapsedTime, camera))
  return <group ref={root} visible={show}>
    <mesh ref={body} geometry={geo('hero', () => new THREE.SphereGeometry(.42, 24, 16))} material={m} raycast={() => null} />
    <mesh ref={cup} geometry={geo('herocup', () => lathe([[0, -.36], [.32, -.36], [.45, .36], [.38, .36], [.27, -.27], [0, -.27]], 24))} material={m} raycast={() => null} />
    <group ref={halo}><mesh geometry={geo('halo', () => new THREE.RingGeometry(.68, .86, 40))} material={ring} renderOrder={20} raycast={() => null} /></group>
  </group>
}
/** 各段管線裡的小珠，顏色對應當下的形態 */
const BEADS: [MatName, V3[][]][] = [['orange', [LEG[0][1].slice(3)]], ['amber', [LEG[1][1].slice(3)]], ['cyan', [LEG[2][1]]], ['white', [LEG[3][1]]], ['blue', [LEG[4][1].slice(1, 7), LEG[4][1].slice(8)]]]
function Flow() {
  const show = useStage(s => !s.part && s.explode < .05)
  return show && <group raycast={() => null}>{BEADS.map(([m, p]) => <Beads key={m} paths={p} gap={1.15} m={m} r={.08} speed={1.6} />)}</group>
}
function Scene() {
  const root = useRef<THREE.Group>(null)
  useLayoutEffect(() => trimShadows(root.current!, .7), [])
  return <group ref={root}><Ground /><Terminal /><Column /><Cracker /><Reactor /><Pelletizing /><Spheres /><FlareCooling /><Shop /><Flow /><Journey /></group>
}
const def: SceneDef = { Scene, pos: [5.4, 29.5, 38], target: [-.4, .4, -2.2], aspect: 1.92, radius: 26, ground: -.42 }
export default def
