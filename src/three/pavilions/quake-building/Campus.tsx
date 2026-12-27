/* 耐震工地與實驗園區（通用示意，不指任何實際地點、建案或機構）。1 單位約 1 m。
   後排：振動台實驗室、鋼構吊裝、帷幕與機電、地震監測中心；前排：連續壁與基樁、隔震層安裝、預鑄工廠、混凝土澆置。 */
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Box, Mover, Part, Shell, Spin, geo, reduced, useMat, type MatName, type V3 } from '../../kit'
import { useStage } from '../../../store'
import type { SceneDef } from '../../Stage'
import { G, bx, cy, ext, range } from './util'

/* ---------- 共用小件 ---------- */
/** 依時間更新群組；減少動態時停在 rest 這個有教學意義的瞬間 */
function Anim({ rest = 0, run, children, p }: { rest?: number; run: (g: THREE.Group, t: number) => void; children?: ReactNode; p?: V3 }) {
  const g = useRef<THREE.Group>(null), t = useRef(rest)
  useFrame((_, dt) => { t.current = reduced ? rest : t.current + Math.min(dt, .1); run(g.current!, t.current) })
  return <group ref={g} position={p}>{children}</group>
}
/** 一群工人：同一零件內合併成三個網格（衣服、反光背心、安全帽） */
function Crew({ id, at, suit = 'blue' }: { id: string; at: [number, number, number, number?][]; suit?: MatName }) {
  const each = (make: () => THREE.BufferGeometry[]) => () => at.flatMap(([x, y, z, r = 0]) => make().map(g => g.rotateY(r).translate(x, y, z)))
  return <>
    <G id={id + 'w1'} make={each(() => [cy(.09, .78, [-.11, .39, 0], 'y', 8), cy(.09, .78, [.11, .39, 0], 'y', 8), cy(.19, .6, [0, 1.08, 0], 'y', 10), bx([.1, .56, .1], [-.27, 1.06, .05], .14), bx([.1, .56, .1], [.27, 1.06, .05], -.14)])} m={suit} />
    <G id={id + 'w2'} make={each(() => [cy(.205, .34, [0, 1.14, 0], 'y', 10), new THREE.SphereGeometry(.13, 10, 8).translate(0, 1.52, 0)])} m="orange" />
    <G id={id + 'w3'} make={each(() => [new THREE.SphereGeometry(.165, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.57, 0), cy(.185, .03, [0, 1.58, 0], 'y', 12)])} m="yellow" />
  </>
}
const wheel = (x: number, y: number, z: number, r = .42) => [cy(r, .34, [x, y, z], 'z', 18)]
const hub = (x: number, y: number, z: number) => cy(.17, .36, [x, y, z], 'z', 10)
/** 卡車頭與大樑，車頭朝 +x；len＝車斗長 */
function Truck({ id, len = 4.2, cab = 'enamel' }: { id: string; len?: number; cab?: MatName }) {
  const xs = [-len / 2 + .4, -len / 2 + 1.45, len / 2 + .3, len / 2 + 1.35]
  return <>
    <G id={id + 'cab'} make={() => [bx([1.5, 1.25, 2], [len / 2 + 1, 1.55, 0]), bx([.3, .5, 2], [len / 2 + 1.86, 1.15, 0])]} m={cab} />
    <G id={id + 'win'} make={() => [bx([.04, .55, 1.7], [len / 2 + 1.76, 1.85, 0]), bx([.8, .5, 2.02], [len / 2 + 1.12, 1.85, 0])]} m="ink" />
    <G id={id + 'chas'} make={() => [bx([len + 3.3, .22, 1.3], [.5, .78, 0]), bx([.12, .3, 2.05], [len / 2 + 2.04, .78, 0])]} m="graphite" />
    <G id={id + 'tyre'} make={() => xs.flatMap(x => [-.95, .95].flatMap(z => wheel(x, .42, z)))} m="rubber" />
    <G id={id + 'hub'} make={() => xs.flatMap(x => [-.95, .95].map(z => hub(x, .42, z)))} m="alu" shadow={false} />
  </>
}
/** 型鋼桁架（塔吊、吊臂）：沿 +y 長 L、方形斷面 w 的格構 */
function lattice(L: number, w: number, step: number, r = .05) {
  const out: THREE.BufferGeometry[] = [], h = w / 2, n = Math.round(L / step), s = L / n
  for (const [x, z] of [[-h, -h], [h, -h], [h, h], [-h, h]]) out.push(bx([r * 2, L, r * 2], [x, L / 2, z]))
  const diag = Math.hypot(w, s), a = Math.atan2(w, s)
  for (let i = 0; i <= n; i++) for (const q of [-h, h]) { out.push(bx([w, r, r], [0, i * s, q]), bx([r, r, w], [q, i * s, 0])) }
  for (let i = 0; i < n; i++) { const d = i % 2 ? 1 : -1; for (const q of [-h, h]) out.push(bx([r, diag, r], [0, (i + .5) * s, q], a * d), new THREE.BoxGeometry(r, diag, r).rotateX(a * d).translate(q, (i + .5) * s, 0)) }
  return out
}
const hbeam = (len: number, p: V3, along: 'x' | 'y' | 'z', d = .32) => {
  const parts: [V3, V3][] = [[[len, .05, d * .8], [0, d / 2, 0]], [[len, d, .05], [0, 0, 0]], [[len, .05, d * .8], [0, -d / 2, 0]]]
  return parts.map(([a, q]) => { const g = bx(a, q); if (along === 'y') g.rotateZ(Math.PI / 2); if (along === 'z') g.rotateY(Math.PI / 2); return g.translate(...p) })
}

/* ---------- 地面：厚土層，兩個工區挖出剖面 ---------- */
const PIT_A: [number, number, number, number] = [-19.6, -10.6, 2.2, 3], PIT_B: [number, number, number, number] = [-8.9, -1.2, 2.6, 1.7] // [x0, x1, z0, 深度]
const EDGE = { x0: -23.2, x1: 21.5, z0: -13.5, z1: 11.8 }
function Land() {
  const { x0, x1, z0, z1 } = EDGE, [a0, a1, az] = PIT_A, [b0, b1, bz] = PIT_B
  const top = (): [number, number, number, number][] => [[x0, x1, z0, az], [x0, a0, az, z1], [a1, b0, az, z1], [b1, x1, az, z1], [a0, a1, az, az], [b0, b1, az, bz]]
  const blocks = (lo: number, hi: number) => () => [
    ...top().filter(([p, q, r, s]) => q - p > .01 && s - r > .01).map(([p, q, r, s]) => bx([q - p, hi - lo, s - r], [(p + q) / 2, (lo + hi) / 2, (r + s) / 2])),
    ...[PIT_A, PIT_B].flatMap(([p, q, r, deep]) => { const b = Math.min(hi, -deep); return b > lo ? [bx([q - p, b - lo, z1 - r], [(p + q) / 2, (lo + b) / 2, (r + z1) / 2])] : [] }),
  ]
  return <group raycast={() => null}>
    <G id="cpave" make={blocks(-.18, 0)} m="floor" /><G id="csoil1" make={blocks(-1.5, -.18)} m="wood" /><G id="csoil2" make={blocks(-3.4, -1.5)} m="slab" />
    <G id="crim" make={() => [PIT_A, PIT_B].flatMap(([p, q, , deep]) => [bx([.06, deep, .02], [p, -deep / 2, z1 + .01]), bx([.06, deep, .02], [q, -deep / 2, z1 + .01]), bx([q - p, .06, .02], [(p + q) / 2, -deep, z1 + .01])])} m="cut" shadow={false} />
    {/* 園區道路與標線 */}
    <G id="croad" make={() => [bx([43, .02, 2.6], [0, .011, -.6])]} m="grey" />
    <G id="clane" make={() => range(21).map(i => bx([1, .012, .1], [-20 + i * 2, .028, -.6]))} m="white" shadow={false} />
    <G id="ccurb" make={() => [-2, .8].map(z => bx([43, .12, .14], [0, .06, z]))} m="shell" />
    <G id="ctree" make={() => [-10.5, -.5, 10].map(x => cy(.12, 1.2, [x, .6, -12.4]))} m="wood" />
    <G id="cleaf" make={() => [-10.5, -.5, 10].map(x => new THREE.IcosahedronGeometry(.85, 1).translate(x, 1.8, -12.4))} m="grass" />
  </group>
}

/* ---------- 地震模擬振動台 ---------- */
const TP = 1.3
function ScaleHouse() {
  // 台面上的縮尺房屋：每層比下一層再偏一點
  const g = useRef<(THREE.Group | null)[]>([]), t = useRef(.33)
  useFrame((_, dt) => { t.current = reduced ? .33 : t.current + Math.min(dt, .1); const s = Math.sin(t.current * Math.PI * 2 / TP - .9) * .055; g.current.forEach((o, i) => { if (o) o.position.x = s * (i + 1) * (1 + i * .12) }) })
  return <>{range(4).map(i => <group key={i} ref={o => { g.current[i] = o }} position={[0, i * .72, 0]}>
    <G id={'house-c' + i} make={() => [-.95, .95].flatMap(x => [-.75, .75].map(z => bx([.09, .66, .09], [x, .33, z])))} m="steel" />
    <G id={'house-s' + i} make={() => [bx([2.15, .09, 1.75], [0, .69, 0])]} m="white" />
    <G id={'house-w' + i} make={() => [bx([.06, .5, 1.3], [-.95, .34, 0]), bx([.5, .26, .05], [.4, .2, -.75])]} m="wood" />
    <G id={'house-a' + i} make={() => [bx([.16, .1, .16], [.7, .78, .6])]} m="orange" />
    <G id={'house-b' + i} make={() => [bx([.04, .98, .04], [0, .33, .75], 1.21), bx([.04, .98, .04], [0, .33, .75], -1.21)]} m="darksteel" />
  </group>)}</>
}
function ShakeTable() {
  const act = (p: V3, axis: 'x' | 'y', id: string) => <group position={p} rotation={axis === 'x' ? [0, 0, -Math.PI / 2] : [0, 0, 0]}>
    <G id={id + 'b'} make={() => [cy(.3, .8, [0, -.3, 0]), cy(.36, .1, [0, -.68, 0]), cy(.34, .08, [0, .1, 0])]} m="yellow" />
    <G id={id + 'r'} make={() => [cy(.15, .7, [0, .42, 0]), cy(.24, .14, [0, .72, 0])]} m="chrome" />
  </group>
  return <Part id="shake-table" p={[-15.6, 0, -7.6]} explode={[-1, 1.6, 0]} label={[0, 7.6, -1]} view={[.25, .55, 1]} dist={17}>
    <Shell a={[9.6, 6.6, 8.6]} p={[0, 3.32, 0]} open={['z+', 'y+', 'x+']} th={.16} />
    <G id="st-rf" make={() => [bx([9.2, .24, 8.2], [0, .14, 0])]} m="concrete" />
    <G id="st-wall" make={() => [bx([.8, 2.4, 3.4], [-3.9, 1.45, 0]), bx([3.4, 2.4, .8], [0, 1.45, -3.6])]} m="concrete" />
    {/* 吊車梁與天車 */}
    <G id="st-rail" make={() => [bx([9.2, .24, .2], [0, 6, -3.9]), bx([9.2, .24, .2], [0, 6, 3.3]), bx([.34, .34, 7.4], [-2.6, 6.2, -.3])]} m="yellow" />
    <G id="st-hook" make={() => [cy(.025, 1.1, [-2.6, 5.5, .6]), bx([.22, .26, .18], [-2.6, 4.85, .6])]} m="graphite" />
    {/* 四支垂直＋兩支水平致動器 */}
    {[[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]].map(([x, z], i) => <group key={i}>{act([x, .98, z], 'y', 'st-v')}</group>)}
    {[-1, 1].map(z => <group key={z}>{act([-2.75, 1.98, z], 'x', 'st-h')}</group>)}
    <Anim rest={.33} run={(g, t) => { g.position.x = Math.sin(t * Math.PI * 2 / TP) * .16 }}>
      <G id="st-table" make={() => [bx([4.2, .42, 4.2], [0, 1.95, 0])]} m="enamel" />
      <G id="st-edge" make={() => [bx([4.26, .08, 4.26], [0, 2.18, 0]), ...range(8).map(i => bx([.06, .42, .02], [-1.8 + i * .515, 1.95, 2.11]))]} m="darksteel" />
      <G id="st-bolt" make={() => range(9).flatMap(i => range(9).map(j => cy(.05, .02, [-1.84 + i * .46, 2.23, -1.84 + j * .46], 'y', 8)))} m="graphite" shadow={false} />
      <group position={[0, 2.22, 0]}><ScaleHouse /></group>
    </Anim>
    {/* 控制台 */}
    <G id="st-desk" make={() => [bx([2, .08, .8], [3.2, .95, 2.9]), bx([.08, .9, .7], [2.3, .48, 2.9]), bx([.08, .9, .7], [4.1, .48, 2.9])]} m="white" />
    <G id="st-scr" make={() => [2.7, 3.5].map(x => bx([.66, .44, .05], [x, 1.3, 2.7]))} m="ink" />
    <G id="st-lines" make={() => [2.7, 3.5].flatMap(x => range(10).map(i => bx([.05, .03 + .14 * Math.abs(Math.sin(i * 2.1 + x)), .012], [x - .27 + i * .06, 1.3, 2.73])))} m="cyan" shadow={false} />
    <G id="st-pipe" make={() => [-1.9, -1.6].flatMap(z => [bx([1.6, .12, .12], [2.9, .32, z]), bx([.12, .9, .12], [3.7, .75, z])])} m="blue" />
    <Box a={[1, 1.7, .9]} p={[3.9, 1.1, -2.9]} m="enamelDark" bevel={.06} />
    <Crew id="st-crew" at={[[3.2, .26, 3.6, Math.PI], [-3.3, .26, 3.2, 2.3]]} />
  </Part>
}

/* ---------- 塔式起重機與鋼構吊裝 ---------- */
const FX = [-2.6, 0, 2.6], FZ = [-1.4, 1.4], FH = 2.1
function CraneErection() {
  const jib = useRef<THREE.Group>(null), hook = useRef<THREE.Group>(null), cable = useRef<THREE.Group>(null), t = useRef(2.4)
  useFrame((_, dt) => {
    t.current = reduced ? 2.4 : t.current + Math.min(dt, .1)
    const s = .5 - .5 * Math.cos(t.current * .42) // 0＝料堆上方，1＝安裝位置
    jib.current!.rotation.y = -.55 + s * 1.02
    const drop = 2.2 + 2.6 * Math.abs(Math.cos(t.current * .42)) ** 3
    hook.current!.position.y = 13 - drop; cable.current!.scale.y = drop; cable.current!.position.y = 13 - drop / 2
  })
  return <Part id="crane-erection" p={[-5.6, 0, -7.4]} explode={[0, 2.4, 0]} label={[-2.4, 11.4, -2.4]} view={[.3, .34, 1]} dist={28}>
    {/* 已組好的鋼骨：三層，上層還在裝 */}
    <G id="cr-col" make={() => FX.flatMap(x => FZ.flatMap(z => [...hbeam(FH * 3 + (x < 1 ? .9 : .2), [x, (FH * 3 + (x < 1 ? .9 : .2)) / 2, z], 'y', .3), bx([.6, .08, .6], [x, .04, z])]))} m="enamelDark" />
    <G id="cr-beam" make={() => range(3).flatMap(k => { const y = FH * (k + 1); return [...FZ.flatMap(z => (k < 2 ? [-1.3, 1.3] : [-1.3]).flatMap(x => hbeam(2.3, [x, y, z], 'x'))), ...FX.filter(x => k < 2 || x < 1).flatMap(x => hbeam(2.5, [x, y, 0], 'z'))] })} m="enamel" />
    <G id="cr-plate" make={() => FX.flatMap(x => FZ.flatMap(z => range(3).flatMap(k => [bx([.42, .03, .42], [x, FH * (k + 1) + .18, z]), bx([.42, .03, .42], [x, FH * (k + 1) - .18, z])])))} m="steel" />
    <G id="cr-brace" make={() => range(2).flatMap(k => [bx([.1, 3.3, .1], [-1.3, FH * k + 1.05, -1.4], k % 2 ? .9 : -.9)])} m="steel" />
    <G id="cr-deck" make={() => [bx([5.2, .08, 2.8], [0, FH + .2, 0])]} m="alu" />
    {/* 料堆 */}
    <G id="cr-stock" make={() => [0, 1, 2].flatMap(i => hbeam(3.2, [3.6, .22 + (i % 2) * .34, 3.2 + i * .42 - (i % 2) * .2], 'x'))} m="enamel" />
    <G id="cr-dunnage" make={() => [2.6, 4.6].map(x => bx([.2, .1, 1.5], [x, .05, 3.55]))} m="wood" />
    {/* 塔身、轉台、吊臂 */}
    <group position={[-3.6, 0, -2.4]}>
      <G id="cr-foot" make={() => [bx([2, .5, 2], [0, .25, 0])]} m="concrete" />
      <G id="cr-mast" make={() => lattice(12.4, .85, 1.03, .055).map(g => g.translate(0, .5, 0))} m="yellow" />
      <group ref={jib} position={[0, 0, 0]}>
        <G id="cr-turn" make={() => [cy(.7, .26, [0, 13, 0], 'y', 24), bx([1.1, .2, 1.1], [0, 13.2, 0])]} m="darksteel" />
        <G id="cr-jib" make={() => lattice(9.6, .5, .8, .04).map(g => g.rotateZ(-Math.PI / 2).translate(0, 13.55, 0))} m="yellow" />
        <G id="cr-cjib" make={() => lattice(3.4, .5, .85, .04).map(g => g.rotateZ(Math.PI / 2).translate(0, 13.55, 0))} m="yellow" />
        <G id="cr-cw" make={() => range(4).map(i => bx([.32, .9, 1], [-2.1 - i * .36, 13.1, 0]))} m="concrete" />
        <G id="cr-apex" make={() => [bx([.14, 1.7, .14], [0, 14.6, 0]), bx([8.4, .03, .03], [3.9, 14.6, 0], -.21), bx([3.3, .03, .03], [-1.5, 14.6, 0], .54)]} m="graphite" />
        <G id="cr-cab" make={() => [bx([1, .9, .8], [.4, 12.6, .75])]} m="white" />
        <G id="cr-cabwin" make={() => [bx([1.02, .42, .82], [.42, 12.72, .75])]} m="ink" />
        {/* 小車、鋼索、吊著的鋼梁 */}
        <group position={[6.4, 0, 0]}>
          <Box a={[.6, .26, .7]} p={[0, 13.16, 0]} m="darksteel" />
          <group ref={cable}><G id="cr-cable" make={() => [cy(.022, 1, [0, 0, 0], 'y', 6)]} m="graphite" /></group>
          <group ref={hook}>
            <G id="cr-hook" make={() => [bx([.34, .34, .24], [0, -.1, 0]), new THREE.TorusGeometry(.14, .045, 8, 16, Math.PI * 1.5).translate(0, -.4, 0)]} m="orange" />
            <G id="cr-sling" make={() => [bx([.025, 1.5, .025], [0, -1.08, -.55], 0).rotateY(Math.PI / 2), bx([.025, 1.2, .025], [-.36, -.98, 0], -.66), bx([.025, 1.2, .025], [.36, -.98, 0], .66)]} m="graphite" />
            <G id="cr-load" make={() => hbeam(2.3, [0, -1.6, 0], 'x')} m="enamel" />
          </group>
        </group>
      </group>
    </group>
    <Crew id="cr-crew" at={[[-1.9, FH * 2 + .18, 1.4, 0], [.7, FH * 2 + .18, -1.4, 1], [2.4, 0, 4.3, 2.6]]} />
  </Part>
}

/* ---------- 帷幕與機電安裝 ---------- */
const BF = 1.7
function FacadeSite() {
  return <Part id="facade-mep-site" p={[4.8, 0, -7.6]} explode={[0, 1.8, 0]} label={[-2.4, 9.4, 1]} view={[.42, .3, 1]} dist={23}>
    <G id="fm-slab" make={() => range(6).map(i => bx([7, .22, 4.6], [0, .11 + i * BF, 0]))} m="concrete" />
    <G id="fm-col" make={() => [-3.2, -1.1, 1.1, 3.2].flatMap(x => [-2, 0, 2].map(z => bx([.26, BF * 5, .26], [x, BF * 2.5 + .1, z])))} m="enamelDark" />
    {/* 已掛好的帷幕：下面三層＋第四層一部分 */}
    <G id="fm-glass" make={() => range(4).flatMap(k => range(k < 3 ? 6 : 2).map(i => bx([1.1, BF - .3, .05], [-2.9 + i * 1.16, k * BF + BF / 2 + .11, 2.36])))} m="lens" shadow={false} />
    <G id="fm-mull" make={() => range(4).flatMap(k => range((k < 3 ? 6 : 2) + 1).map(i => bx([.07, BF, .12], [-3.48 + i * 1.16, k * BF + BF / 2 + .11, 2.38])))} m="alu" />
    <G id="fm-band" make={() => range(4).map(k => bx([k < 3 ? 6.96 : 2.32, .3, .08], [k < 3 ? 0 : -2.32, k * BF + .12, 2.38]))} m="anod" />
    <G id="fm-side" make={() => range(3).flatMap(k => range(4).map(i => bx([.05, BF - .3, 1.05], [-3.55, k * BF + BF / 2 + .11, -1.68 + i * 1.12])))} m="lens" shadow={false} />
    {/* 機電：風管、管路、配電盤、電梯井 */}
    <G id="fm-duct" make={() => [3, 4].flatMap(k => [bx([4.6, .34, .5], [-.3, k * BF + 1.4, -.9]), bx([.4, .3, 1.8], [1.4, k * BF + 1.4, .2])])} m="alu" />
    <G id="fm-rib" make={() => [3, 4].flatMap(k => range(7).map(i => bx([.05, .4, .56], [-2.3 + i * .66, k * BF + 1.4, -.9])))} m="darksteel" shadow={false} />
    <G id="fm-pipe1" make={() => [-.25, .05].flatMap(z => [3, 4].map(k => cy(.07, 5.6, [0, k * BF + 1.3, z], 'x', 10)))} m="blue" />
    <G id="fm-pipe2" make={() => [cy(.09, BF * 5, [2.7, BF * 2.5, -1.5]), cy(.09, BF * 5, [2.95, BF * 2.5, -1.5]), cy(.07, 5.6, [0, 3 * BF + 1.1, .4], 'x', 10)]} m="orange" />
    <G id="fm-shaft" make={() => [-.75, .75].flatMap(x => [bx([.1, BF * 5.5, .1], [x, BF * 2.75, -2.55]), bx([.1, BF * 5.5, .1], [x, BF * 2.75, -1.55])])} m="darksteel" />
    <Anim rest={3} run={(g, t) => { g.position.y = 4.2 + Math.sin(t * .45) * 3.4 }}><Box a={[1.3, 1.5, .9]} p={[0, 0, -2.05]} m="white" bevel={.06} /><Box a={[.5, 1.1, .04]} p={[0, -.1, -1.58]} m="ink" /></Anim>
    <G id="fm-panel" make={() => [3, 4].map(k => bx([.8, 1, .3], [-2.6, k * BF + .72, -1.9]))} m="enamel" />
    {/* 吊裝玻璃單元的小吊車 */}
    <G id="fm-jib" make={() => [bx([.3, 1.5, .3], [1.1, BF * 5 + .95, .6]), bx([.22, .22, 2.6], [1.1, BF * 5 + 1.6, 1.7]), bx([.8, .34, .8], [1.1, BF * 5 + .38, .4])]} m="yellow" />
    <Anim rest={4} run={(g, t) => { g.position.y = 4.2 + Math.sin(t * .5) * 2.3 }}>
      <G id="fm-unitg" make={() => [bx([1.1, 1.4, .06], [1.1, 0, 2.9])]} m="lens" shadow={false} />
      <G id="fm-unitf" make={() => [bx([1.18, .08, .1], [1.1, .72, 2.9]), bx([1.18, .08, .1], [1.1, -.72, 2.9]), bx([.08, 1.4, .1], [.55, 0, 2.9]), bx([.08, 1.4, .1], [1.65, 0, 2.9])]} m="alu" />
      <G id="fm-sucker" make={() => [bx([.6, .08, .16], [1.1, .82, 2.9]), ...[-.4, .4].map(x => cy(.012, .62, [1.1 + x / 2, 1.1, 2.9], 'y', 6))]} m="orange" />
    </Anim>
    <Anim rest={4} run={(g, t) => { const top = BF * 5 + 1.5, y = 5.6 + Math.sin(t * .5) * 2.3; g.position.y = (top + y) / 2; g.scale.y = top - y }}><G id="fm-wire" make={() => [cy(.018, 1, [1.1, 0, 2.9], 'y', 6)]} m="graphite" /></Anim>
    <Crew id="fm-crew" at={[[-.6, BF * 3 + .22, 1.6, 0], [1.7, BF * 3 + .22, 1.7, -.3], [-2, BF * 4 + .22, -.2, 1.4], [.4, BF * 5 + .22, 1.2, .2]]} />
  </Part>
}

/* ---------- 地震監測中心 ---------- */
const NT = 46
function Waves() {
  const ref = useRef<THREE.InstancedMesh>(null), t = useRef(3), m = useRef(new THREE.Matrix4())
  const place = () => {
    for (let k = 0; k < 3; k++) for (let i = 0; i < NT; i++) {
      const u = i / NT * 5 + t.current * .9 + k * 1.7, burst = Math.exp(-(((u % 5) - 2) ** 2) * 1.6), v = (Math.sin(u * 19) * .7 + Math.sin(u * 31 + k) * .3) * (.05 + burst * .25)
      m.current.makeScale(.05, Math.max(.03, Math.abs(v) * 2), .02).setPosition(-2.5 + i * .11, 3.35 - k * .72 + v * .2, -2.62); ref.current!.setMatrixAt(k * NT + i, m.current)
    }
    ref.current!.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => { place(); ref.current!.computeBoundingSphere() }, [])
  useFrame((_, dt) => { if (reduced) return; t.current += Math.min(dt, .1); place() })
  return <instancedMesh ref={ref} args={[geo('qb-unit', () => new THREE.BoxGeometry(1, 1, 1)), undefined, NT * 3]} material={useMat('cyan')} />
}
function Monitoring() {
  return <Part id="monitoring-center" p={[15.6, 0, -7.8]} explode={[1.2, 1.6, 0]} label={[0, 5.6, -1.6]} view={[.1, .5, 1]} dist={15}>
    <Shell a={[8.4, 4.4, 6.4]} p={[0, 2.22, 0]} open={['z+', 'y+']} th={.14} />
    <G id="mc-floor" make={() => [bx([8.1, .12, 6.1], [0, .08, 0])]} m="slab" />
    <G id="mc-wall" make={() => [bx([5.8, 2.5, .14], [0, 2.63, -2.78])]} m="graphite" />
    <G id="mc-seam" make={() => [-.97, .97].map(x => bx([.03, 2.4, .02], [x, 2.63, -2.7]))} m="anod" />
    <Waves />
    <G id="mc-desk" make={() => [-2, 0, 2].flatMap(x => [bx([1.6, .08, .8], [x, .95, -.6]), bx([.06, .84, .7], [x - .74, .52, -.6]), bx([.06, .84, .7], [x + .74, .52, -.6])])} m="white" />
    <G id="mc-mon" make={() => [-2, 0, 2].flatMap(x => [-.34, .34].flatMap(q => [bx([.62, .42, .05], [x + q, 1.34, -.8]), bx([.05, .18, .05], [x + q, 1.06, -.8])]))} m="ink" />
    <G id="mc-trace" make={() => [-2, 0, 2].flatMap((x, j) => [-.34, .34].flatMap(q => range(9).map(i => bx([.04, .02 + .2 * Math.abs(Math.sin(i * 1.9 + j + q * 5)) * Math.exp(-((i - 4) ** 2) / 8), .01], [x + q - .24 + i * .06, 1.34, -.77]))))} m="lime" shadow={false} />
    <G id="mc-chair" make={() => [-2, 0, 2].flatMap(x => [bx([.5, .08, .5], [x, .58, .25]), bx([.5, .6, .07], [x, .95, .5]), cy(.04, .44, [x, .34, .25])])} m="enamelDark" />
    <G id="mc-rack" make={() => [bx([.8, 2.2, .9], [3.45, 1.24, -1.9])]} m="anod" />
    <G id="mc-led" make={() => range(9).map(i => bx([.5, .03, .02], [3.45, .5 + i * .2, -1.44]))} m="lime" shadow={false} />
    {/* 戶外測站：加速度計、資料收集器、天線 */}
    <G id="mc-pad" make={() => [bx([1.7, .3, 1.7], [-2.2, .15, 4.5])]} m="concrete" />
    <G id="mc-sensor" make={() => [bx([.55, .3, .42], [-2.5, .45, 4.6]), cy(.1, .08, [-2.5, .64, 4.6])]} m="enamel" />
    <G id="mc-logger" make={() => [bx([.6, .8, .34], [-1.7, .7, 4.2]), cy(.04, 2.4, [-1.7, 1.9, 4.2])]} m="white" />
    <G id="mc-dish" make={() => [new THREE.SphereGeometry(.34, 18, 8, 0, Math.PI * 2, 0, .9).rotateX(-2.1).translate(-1.7, 3.15, 4.2)]} m="alu" />
    <G id="mc-cable" make={() => [bx([.55, .04, .04], [-2.1, .34, 4.4], 0, .45), bx([.04, .04, 1.3], [-1.7, .32, 3.55])]} m="rubber" />
    <Crew id="mc-crew" suit="teal" at={[[-2, .14, .2, Math.PI], [2, .14, .2, Math.PI], [1, .14, -1.7, .5], [-.8, 0, 4.6, -1.2]]} />
  </Part>
}

/* ---------- 連續壁開挖與基樁 ---------- */
function Excavation() {
  const [a0, a1, az, deep] = PIT_A, w = a1 - a0, cx = (a0 + a1) / 2, z1 = EDGE.z1
  const grab = useRef<THREE.Group>(null), rope = useRef<THREE.Group>(null), jawL = useRef<THREE.Group>(null), jawR = useRef<THREE.Group>(null), t = useRef(2)
  useFrame((_, dt) => {
    t.current = reduced ? 2 : t.current + Math.min(dt, .1)
    const u = .5 - .5 * Math.cos(t.current * .8), y = 3.4 - u * 3.9, open = Math.sin(t.current * .8) > 0 ? .5 : .05
    grab.current!.position.y = y; const L = 6.2 - y - 1.3; rope.current!.scale.y = L; rope.current!.position.y = 6.2 - L / 2
    jawL.current!.rotation.z = -open; jawR.current!.rotation.z = open
  })
  return <Part id="excavation" explode={[-1.4, 0, 1.2]} label={[cx + 1.6, 3, az + 1.4]} view={[.22, .62, 1]} dist={21}>
    {/* 三面連續壁（單元分段）與導溝 */}
    <G id="ex-wall" make={() => [bx([.4, deep, z1 - az - .4], [a0 + .2, -deep / 2, (z1 + az + .4) / 2]), bx([.4, deep, z1 - az - .4], [a1 - .2, -deep / 2, (z1 + az + .4) / 2]), bx([w, deep, .4], [cx, -deep / 2, az + .2])]} m="concrete" />
    <G id="ex-joint" make={() => [...range(4).flatMap(i => [a0 + .41, a1 - .41].map(x => bx([.02, deep - .1, .05], [x, -deep / 2, az + 1.8 + i * 1.8]))), ...range(4).map(i => bx([.05, deep - .1, .02], [a0 + 1.8 + i * 1.8, -deep / 2, az + .41]))]} m="graphite" shadow={false} />
    <G id="ex-cutface" make={() => [a0 + .2, a1 - .2].map(x => bx([.4, deep, .02], [x, -deep / 2, z1 + .012]))} m="cut" shadow={false} />
    <G id="ex-bars" make={() => [a0 + .2, a1 - .2].flatMap(x => [...[-.11, .11].map(q => bx([.04, deep - .2, .02], [x + q, -deep / 2, z1 + .03])), ...range(7).map(i => bx([.3, .03, .02], [x, -.3 - i * .4, z1 + .03]))])} m="steel" shadow={false} />
    <G id="ex-guide" make={() => [a0 - .1, a0 + .55, a1 - .55, a1 + .1].map(x => bx([.2, .24, z1 - az], [x, .12, (z1 + az) / 2]))} m="shell" />
    {/* 水平支撐與中間柱 */}
    <G id="ex-strut" make={() => [4.6, 7.4, 10.2].flatMap(z => hbeam(w - .8, [cx, -.75, z], 'x', .36)).concat(hbeam(z1 - az - .5, [a0 + .62, -.75, (z1 + az) / 2], 'z', .3), hbeam(z1 - az - .5, [a1 - .62, -.75, (z1 + az) / 2], 'z', .3))} m="orange" />
    <G id="ex-post" make={() => [4.6, 7.4, 10.2].flatMap(z => hbeam(deep - .5, [cx + .9, -(deep + .5) / 2 - .2, z], 'y', .26))} m="darksteel" />
    {/* 坑底：基樁頭（露出主筋）與挖土機 */}
    <G id="ex-pile" make={() => [-2.9, -1.2].flatMap(x => [5.6, 8.6].map(z => cy(.45, .7, [cx + x, -deep + .35, z], 'y', 20)))} m="concrete" />
    <G id="ex-pilebar" make={() => [-2.9, -1.2].flatMap(x => [5.6, 8.6].flatMap(z => range(10).map(k => cy(.025, .6, [cx + x + Math.cos(k * .628) * .32, -deep + .95, z + Math.sin(k * .628) * .32], 'y', 6))))} m="darksteel" />
    <group position={[cx + 2.6, -deep, 8.4]} rotation={[0, -.5, 0]}>
      <G id="ex-track" make={() => [-.65, .65].map(z => bx([2.3, .42, .42], [0, .22, z]))} m="rubber" />
      <G id="ex-body" make={() => [bx([1.7, .7, 1.4], [-.2, .82, 0]), bx([.7, .8, .65], [.15, 1.45, -.34]), bx([.2, 1.6, .22], [1.05, 1.5, .3], -.6), bx([.16, 1.5, .18], [1.85, 1.45, .3], .55)]} m="yellow" />
      <G id="ex-bucket" make={() => [ext([[1.95, .75], [2.65, .75], [2.55, .3], [2.1, .35]], .6, .3)]} m="darksteel" />
    </group>
    {/* 抓斗機：在導溝裡挖連續壁的溝槽 */}
    {/* 下一個壁體單元：導溝內灌滿穩定液，抓斗垂直挖下去 */}
    <G id="gm-guide" make={() => [-.55, .55].map(q => bx([.18, .24, 3.6], [a0 - 1.5 + q, .12, 6.2])).concat([-1.89, 1.89].map(q => bx([1.28, .24, .18], [a0 - 1.5, .12, 6.2 + q])))} m="shell" />
    <G id="gm-slurry" make={() => [bx([.92, .03, 3.6], [a0 - 1.5, .03, 6.2])]} m="wood" />
    <group position={[a0 - 2.35, 0, 6.2]}>
      <G id="gm-track" make={() => [-.9, .9].map(z => bx([1.2, .5, .5], [-.35, .26, z]))} m="rubber" />
      <G id="gm-body" make={() => [bx([1.1, 1, 1.6], [-.5, 1.05, 0]), bx([.6, .8, .7], [-.15, 1.9, .4])]} m="enamel" />
      <G id="gm-mast" make={() => [bx([.22, 5.4, .22], [-.55, 3.9, -.4]), bx([1.55, .18, .2], [.12, 6.45, -.2], -.08), bx([.1, 3, .1], [-.85, 2.9, -.4], -.22), bx([.3, .3, .3], [.85, 6.36, -.05])]} m="yellow" />
    </group>
    <group position={[a0 - 1.5, 0, 6.2]}>
      <group ref={rope}><G id="gm-rope" make={() => [cy(.022, 1, [-.12, 0, 0], 'y', 6), cy(.022, 1, [.12, 0, 0], 'y', 6)]} m="graphite" /></group>
      <group ref={grab}>
        <G id="gm-frame" make={() => [bx([.36, 1.15, .7], [0, .78, 0]), bx([.3, .12, .8], [0, 1.4, 0])]} m="darksteel" />
        <group ref={jawL} position={[0, .25, 0]}><G id="gm-jawl" make={() => [ext([[0, 0], [-.3, -.1], [-.24, -.55], [-.02, -.65]], .7)]} m="steel" /></group>
        <group ref={jawR} position={[0, .25, 0]}><G id="gm-jawr" make={() => [ext([[0, 0], [.02, -.65], [.24, -.55], [.3, -.1]], .7)]} m="steel" /></group>
      </group>
    </group>
    {/* 基樁鑽機與等著放下的鋼筋籠 */}
    <group position={[a1 + .85, 0, 4.4]}>
      <G id="rig-track" make={() => [-.55, .55].map(x => bx([.4, .4, 1.9], [x, .2, 0]))} m="rubber" />
      <G id="rig-body" make={() => [bx([1.3, .8, 1.2], [0, .82, -.4]), bx([.24, 4.6, .24], [0, 3.1, .65]), bx([.34, .5, .4], [0, 4.6, .9])]} m="yellow" />
      <Spin speed={3} p={[0, 0, 1.05]}><G id="rig-auger" make={() => [cy(.07, 4, [0, 2.4, 0]), ...range(18).map(i => new THREE.CylinderGeometry(.34, .34, .04, 16, 1, false, 0, Math.PI * 1.6).rotateY(i * 1.4).translate(0, .5 + i * .17, 0))]} m="steel" /></Spin>
    </group>
    <group position={[a0 + 1.6, .5, az - .9]} rotation={[0, 0, Math.PI / 2]}>
      <G id="cage-v" make={() => range(10).map(k => cy(.03, 3.4, [Math.cos(k * .628) * .4, -1.3, Math.sin(k * .628) * .4], 'y', 6))} m="darksteel" />
      <G id="cage-h" make={() => range(9).map(i => new THREE.TorusGeometry(.42, .022, 6, 24).rotateX(Math.PI / 2).translate(0, -2.9 + i * .4, 0))} m="steel" />
    </group>
    <Crew id="ex-crew" at={[[a0 - .6, 0, 9.2, 1.4], [a1 + .5, 0, 7.6, -1.5], [cx - .4, -deep, 7, .6], [a0 + 2.2, 0, az - .9, 0]]} />
  </Part>
}

/* ---------- 隔震層安裝 ---------- */
const ISOP: [number, number][] = [[-6.85, 4.6], [-5, 4.6], [-3.1, 4.6], [-6.85, 7], [-5, 7], [-3.1, 7], [-5, 9.4], [-3.1, 9.4]]
const bearing = (x: number, y: number, z: number) => ({
  plate: [bx([1.02, .08, 1.02], [x, y + .04, z]), bx([1.02, .08, 1.02], [x, y + .52, z])],
  body: [cy(.42, .4, [x, y + .28, z], 'y', 24)],
  bands: range(4).map(i => cy(.428, .025, [x, y + .15 + i * .085, z], 'y', 24)),
})
function IsolationInstall() {
  const [b0, b1, bz, deep] = PIT_B, cx = (b0 + b1) / 2, z1 = EDGE.z1, floor = -deep + .5, seat = floor + .7
  const load = useRef<THREE.Group>(null), rope = useRef<THREE.Group>(null), t = useRef(2.2)
  useFrame((_, dt) => {
    t.current = reduced ? 2.2 : t.current + Math.min(dt, .1)
    const u = Math.min(1, Math.max(0, .5 - .72 * Math.cos(t.current * .55))), y = seat + 2.8 * (1 - u)
    load.current!.position.y = y; const L = 5.92 - y - 1.3; rope.current!.scale.y = L; rope.current!.position.y = 5.92 - L / 2
  })
  return <Part id="isolation-install" explode={[0, 1.6, 1.4]} label={[b0 + .4, 2.6, bz + .4]} view={[.16, .68, 1]} dist={16}>
    <G id="is-raft" make={() => [bx([b1 - b0, .5, z1 - bz], [cx, -deep + .25, (z1 + bz) / 2])]} m="concrete" />
    <G id="is-wall" make={() => [bx([.3, deep, z1 - bz], [b0 + .15, -deep / 2, (z1 + bz) / 2]), bx([.3, deep, z1 - bz], [b1 - .15, -deep / 2, (z1 + bz) / 2]), bx([b1 - b0, deep, .3], [cx, -deep / 2, bz + .15])]} m="shell" />
    <G id="is-raftbar" make={() => [-deep + .12, -deep + .38].flatMap(y => range(20).map(i => bx([.06, .06, .02], [b0 + .4 + i * .36, y, z1 + .012])))} m="darksteel" shadow={false} />
    <G id="is-ped" make={() => [...ISOP, [-6.85, 9.4] as [number, number]].map(([x, z]) => bx([1.15, .7, 1.15], [x, floor + .35, z]))} m="concrete" />
    <G id="is-plate" make={() => ISOP.flatMap(([x, z]) => bearing(x, seat, z).plate)} m="darksteel" />
    <G id="is-body" make={() => ISOP.flatMap(([x, z]) => bearing(x, seat, z).body)} m="rubber" />
    <G id="is-band" make={() => ISOP.flatMap(([x, z]) => bearing(x, seat, z).bands)} m="graphite" shadow={false} />
    <G id="is-anchor" make={() => [...ISOP.flatMap(([x, z]) => [-.4, .4].flatMap(a => [-.4, .4].map(b => cy(.05, .06, [x + a, seat + .59, z + b], 'y', 6)))), ...[-.4, .4].flatMap(a => [-.4, .4].map(b => cy(.04, .34, [-6.85 + a, seat + .1, 9.4 + b], 'y', 8)))]} m="chrome" />
    {/* 吊放中的隔震墊 */}
    <group position={[-6.85, 0, 9.4]}>
      <group ref={load}>
        <G id="is-lplate" make={() => bearing(0, 0, 0).plate} m="darksteel" /><G id="is-lbody" make={() => bearing(0, 0, 0).body} m="rubber" /><G id="is-lband" make={() => bearing(0, 0, 0).bands} m="graphite" />
        <G id="is-sling" make={() => [-.4, .4].flatMap(a => [bx([.022, .86, .022], [a / 2, .94, a / 2], 0).rotateY(0), bx([.022, .86, .022], [a / 2, .94, -a / 2])])} m="orange" />
        <G id="is-eye" make={() => [new THREE.TorusGeometry(.12, .035, 8, 16).translate(0, 1.34, 0)]} m="orange" />
      </group>
      <group ref={rope}><G id="is-rope" make={() => [cy(.025, 1, [0, 0, 0], 'y', 6)]} m="graphite" /></group>
    </group>
    {/* 地面上的移動式起重機 */}
    <group position={[b1 + .3, 0, 9.4]}>
      <group position={[1.1, 0, -1.7]} rotation={[0, Math.PI / 2, 0]}><Truck id="is-truck" len={2.4} cab="yellow" /></group>
      <G id="is-boom" make={() => [bx([7.6, .3, .34], [-2.7, 4, -.1], -.55, .07), bx([.8, .9, 1], [.7, 1.45, 0])]} m="yellow" />
      <G id="is-head" make={() => [cy(.14, .42, [-5.95, 5.95, .12], 'z')]} m="darksteel" />
    </group>
    <Crew id="is-crew" at={[[-5.9, floor, 10.3, 1.9], [-4, floor, 10, -1.6], [-4.2, floor, 5.8, .4], [b1 + .5, 0, 7.4, -1.2]]} />
  </Part>
}

/* ---------- 預鑄工廠 ---------- */
function Precast() {
  return <Part id="precast-plant" p={[4.9, 0, 6]} explode={[0, 2, 1]} label={[-3.6, 5.6, -2.6]} view={[.18, .62, 1]} dist={16}>
    <Shell a={[9.6, 4.6, 7]} p={[0, 2.32, -.3]} open={['z+', 'y+', 'x+']} th={.14} />
    <G id="pc-col" make={() => [-4.5, 0, 4.5].flatMap(x => hbeam(4.6, [x, 2.3, -3.5], 'y', .3))} m="darksteel" />
    <G id="pc-run" make={() => [-3.45, 2.85].flatMap(z => [bx([9.4, .22, .18], [0, 4.1, z])])} m="yellow" />
    <G id="pc-floor" make={() => [bx([9.3, .08, 6.7], [0, .06, -.3])]} m="slab" />
    {/* 模台：一座綁鋼筋、一座剛澆好 */}
    <G id="pc-bed" make={() => [-.9, 1.3].flatMap(z => [bx([5, .16, 1.3], [-1.3, .8, z]), ...[-3.5, -1.3, .9].flatMap(x => [bx([.14, .68, 1.1], [x, .39, z])])])} m="darksteel" />
    <G id="pc-mold" make={() => [-.9, 1.3].flatMap(z => [-.42, .42].map(q => bx([4.6, .42, .06], [-1.3, 1.09, z + q])))} m="steel" />
    <G id="pc-cagev" make={() => [-.2, 0, .2].flatMap(q => [1, 1.22].map(y => cy(.022, 4.8, [-1.3, y, -.9 + q], 'x', 6)))} m="graphite" />
    <G id="pc-cageh" make={() => range(17).flatMap(i => [bx([.03, .26, .03], [-3.4 + i * .26, 1.11, -1.12]), bx([.03, .26, .03], [-3.4 + i * .26, 1.11, -.68]), bx([.03, .03, .47], [-3.4 + i * .26, 1.24, -.9])])} m="darksteel" />
    <G id="pc-wet" make={() => [bx([4.5, .34, .76], [-1.3, 1.05, 1.3])]} m="concrete" />
    {/* 蒸氣養護室與鍋爐管路 */}
    <G id="pc-cure" make={() => [bx([2.4, 1.5, 2.3], [3.2, .83, -1.9])]} m="white" />
    <G id="pc-curedoor" make={() => [-.55, .55].map(q => bx([.95, 1.2, .06], [3.2 + q, .72, -.73]))} m="alu" />
    <G id="pc-curedet" make={() => [-.55, .55].flatMap(q => [bx([.05, .3, .06], [3.2 + q - Math.sign(q) * .34, .72, -.68]), ...range(3).map(i => bx([.9, .03, .02], [3.2 + q, .3 + i * .42, -.69]))])} m="graphite" />
    <G id="pc-steam" make={() => [cy(.3, 1.3, [3.9, 2.2, -2.7]), cy(.09, 1.6, [3.1, 2.6, -2.7], 'x', 10), cy(.09, 1.1, [2.3, 2.1, -2.7]), cy(.07, .4, [3.9, 3, -2.7])]} m="orange" />
    {/* 成品堆置：梁與柱（預留接合鋼筋） */}
    <G id="pc-stock" make={() => [0, 1].flatMap(k => [0, .66].map(q => bx([3, .5, .5], [2.6, .45 + k * .66, 1.6 + q]))) } m="concrete" />
    <G id="pc-dun" make={() => [1.5, 3.7].flatMap(x => [.15, .78].map(y => bx([.16, .1, 1.3], [x, y - .03, 1.93])))} m="wood" />
    <G id="pc-dowel" make={() => [0, 1].flatMap(k => [0, .66].flatMap(q => [-.14, .14].flatMap(a => [1.02, 4.18].map(x => cy(.022, .34, [x + .001, .45 + k * .66 + a, 1.6 + q], 'x', 6)))))} m="darksteel" shadow={false} />
    {/* 天車吊著一根預鑄梁來回 */}
    <Anim rest={1.6} run={(g, t) => { g.position.x = Math.sin(t * .35) * 2.6 }}>
      <G id="pc-bridge" make={() => [bx([.34, .36, 6.4], [0, 4.4, -.3]), bx([.5, .3, .5], [0, 4.14, .4])]} m="yellow" />
      <G id="pc-rope" make={() => [bx([.025, 1.42, .025], [-.45, 3.33, .4], -.585), bx([.025, 1.42, .025], [.45, 3.33, .4], .585), cy(.02, .1, [0, 4, .4])]} m="graphite" />
      <G id="pc-load" make={() => [bx([2.4, .42, .42], [0, 2.55, .4])]} m="concrete" />
    </Anim>
    <Crew id="pc-crew" at={[[-4.2, .1, .2, 1.2], [-.6, .1, 2.5, Math.PI], [1.2, .1, -.3, -1.4], [3, .1, .3, 2.8]]} />
  </Part>
}

/* ---------- 混凝土澆置：預拌車餵料、泵送車送到樓版上 ---------- */
const DROPS = 14, TIP: V3 = [-1.55, 4.3, -.55]
function Pour() {
  const ref = useRef<THREE.InstancedMesh>(null), t = useRef(0), m = useRef(new THREE.Matrix4())
  const place = () => { for (let i = 0; i < DROPS; i++) { const u = (i / DROPS + t.current * 1.3) % 1; m.current.makeScale(.09, .14, .09).setPosition(TIP[0] + Math.sin(i * 7) * .03, TIP[1] - u * u * 1.6, TIP[2]); ref.current!.setMatrixAt(i, m.current) } ref.current!.instanceMatrix.needsUpdate = true }
  useLayoutEffect(() => { place(); ref.current!.computeBoundingSphere() }, [])
  useFrame((_, dt) => { if (reduced) return; t.current += Math.min(dt, .1); place() })
  return <instancedMesh ref={ref} args={[geo('qb-drop', () => new THREE.SphereGeometry(1, 8, 6)), undefined, DROPS]} material={useMat('concrete')} />
}
const boomSeg = (a: V3, b: V3, w: number) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); return new THREE.BoxGeometry(w, L, w).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2) }
const BOOM: V3[] = [[3, 2.3, 4.3], [2.9, 6.3, 3.4], [.4, 6.7, 1.2], [-1.55, 4.9, -.55]]
function ConcretePour() {
  return <Part id="concrete-pour" p={[15.6, 0, 6]} explode={[1.4, 1.6, 1]} label={[-1.4, 5.9, -.6]} view={[.3, .56, 1]} dist={19}>
    {/* 一層鋼骨與鋼承板：左半已澆，右半還露著鋼筋網 */}
    <G id="cp-col" make={() => [-3.8, -1.2, 1.4].flatMap(x => [-3, .4].flatMap(z => hbeam(2.1, [x, 1.05, z], 'y', .26)))} m="enamelDark" />
    <G id="cp-beam" make={() => [...[-3, -1.3, .4].flatMap(z => hbeam(5.4, [-1.2, 2.16, z], 'x', .26)), ...[-3.8, -1.2, 1.4].flatMap(x => hbeam(3.5, [x, 2.16, -1.3], 'z', .26))]} m="enamel" />
    <G id="cp-deck" make={() => [ext(range(27).flatMap(i => [[-3.9 + i * .2, 2.34], [-3.8 + i * .2, 2.34], [-3.76 + i * .2, 2.4], [-3.72 + i * .2, 2.4]] as [number, number][]).concat([[1.5, 2.34], [1.5, 2.31], [-3.9, 2.31]]), 3.6, -1.3)]} m="alu" />
    <G id="cp-wet" make={() => [bx([2.9, .2, 3.6], [-2.45, 2.5, -1.3])]} m="concrete" />
    <G id="cp-mesh" make={() => [...range(12).map(i => cy(.018, 2.5, [.23, 2.55, -3 + i * .31], 'x', 6)), ...range(9).map(i => cy(.018, 3.6, [-.9 + i * .3, 2.58, -1.3], 'z', 6))]} m="darksteel" />
    <G id="cp-edge" make={() => [bx([5.45, .24, .04], [-1.2, 2.45, .52]), bx([5.45, .24, .04], [-1.2, 2.45, -3.12]), bx([.04, .24, 3.66], [-3.92, 2.45, -1.3]), bx([.04, .24, 3.66], [1.52, 2.45, -1.3])]} m="steel" />
    {/* 泵送車與折疊臂 */}
    <group position={[2.6, 0, 4.3]}><Truck id="cp-pump" len={3} cab="white" />
      <G id="cp-pumpbox" make={() => [bx([1.6, .8, 1.8], [-.6, 1.3, 0]), cy(.3, .6, [.4, 1.95, 0]), bx([1, .5, 1.2], [-2, 1.05, 0])]} m="enamel" />
      <G id="cp-legs" make={() => [-1.7, 1.5].flatMap(x => [-1.2, 1.2].flatMap(z => [bx([.16, .14, .6], [x, .8, z * .75]), bx([.14, .7, .14], [x, .42, z]), bx([.5, .08, .5], [x, .04, z])]))} m="yellow" />
    </group>
    <G id="cp-boom" make={() => BOOM.slice(1).map((p, i) => boomSeg(BOOM[i], p, .26 - i * .05))} m="orange" />
    <G id="cp-joint" make={() => BOOM.map(p => cy(.19, .4, p, 'z', 14))} m="darksteel" />
    <G id="cp-hose" make={() => [boomSeg(BOOM[3], TIP, .12)]} m="rubber" />
    <Pour />
    {/* 預拌車：滾筒持續轉動 */}
    <group position={[-2.82, 0, 4.3]} rotation={[0, Math.PI, 0]}><Truck id="cp-mixer" len={3} />
      <group position={[-.35, 1.95, 0]} rotation={[0, 0, .14]}>
        <Spin axis="x" speed={1.1}>
          <G id="cp-drum" make={() => [new THREE.CylinderGeometry(.95, .62, 1.2, 24, 1).rotateZ(Math.PI / 2).translate(-.6, 0, 0), new THREE.CylinderGeometry(.55, .95, 1.4, 24, 1).rotateZ(Math.PI / 2).translate(.7, 0, 0)]} m="white" />
          <G id="cp-stripe" make={() => range(3).flatMap(i => range(10).map(k => bx([.3, .05, .16], [-.8 + k * .2, .96 - Math.abs(k - 4) * .025, 0], 0).rotateX(i * 2.09 + k * .28)))} m="teal" />
        </Spin>
        <G id="cp-chute" make={() => [new THREE.CylinderGeometry(.34, .2, .4, 16, 1, true).rotateZ(Math.PI / 2).translate(-1.4, 0, 0)]} m="darksteel" />
      </group>
      <G id="cp-mount" make={() => [bx([.16, .8, .9], [-1.5, 1.3, 0]), bx([.3, 1, 1], [1.05, 1.4, 0])]} m="darksteel" />
    </group>
    <Crew id="cp-crew" at={[[-2.2, 2.6, -.6, 1.4], [-3.1, 2.6, -2.1, .6], [.5, 2.4, -2.2, -1], [3.9, 0, 2.4, -1.6]]} />
  </Part>
}

/* ---------- 道路上的車 ---------- */
const LOOP: V3[] = [[-20, 0, .05], [20, 0, .05]], BACK: V3[] = [[20, 0, -1.3], [-20, 0, -1.3]]
function Traffic() {
  const show = useStage(s => !s.part)
  return show ? <group raycast={() => null}>
    <Mover path={LOOP} speed={2.2} offset={.3} face={false}><group scale={.7}><Truck id="tr-a" /><G id="tr-load" make={() => [-.55, .55].map(z => bx([4, .5, .5], [-.1, 1.15, z]))} m="concrete" /></group></Mover>
    <Mover path={BACK} speed={1.8} offset={.55} face={false}><group scale={[-.7, .7, .7]}><Truck id="tr-b" cab="white" /><G id="tr-steel" make={() => [-.5, 0, .5].flatMap(z => hbeam(4, [-.1, 1.1, z], 'x'))} m="enamel" /></group></Mover>
  </group> : null
}

const Scene = () => <group><Land /><ShakeTable /><CraneErection /><FacadeSite /><Monitoring /><Excavation /><IsolationInstall /><Precast /><ConcretePour /><Traffic /></group>
const def: SceneDef = { Scene, pos: [12.5, 34, 52], target: [-1, .8, -.8], radius: 30, ground: -3.42, aspect: 1.5 }
export default def
