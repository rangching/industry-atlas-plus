/* 飲料廠園區（通用示意，非任何實際廠區）。後排：原料倉 → 萃取調配 → 殺菌區，旁邊是品管實驗室；
   前排：吹瓶 → 無菌充填 → 貼標裝箱棧板 → 倉儲碼頭。瓶子沿同一條輸送帶由左往右走。 */
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Box, Cyl, Many, Mover, Part, Person, Slab, Spin, reduced, type MatName, type V3 } from '../../kit'
import { Plate } from '../../kit/solid'
import type { SceneDef } from '../../Stage'
import { useStage } from '../../../store'
import { bx, cy, merged, pipeG, range, rb, rod, spun, torus } from './geom'
import { Bake, Live } from './parts'
import { clock, tick } from './motion'

const off = () => null
const Clock = () => { useFrame((_, dt) => tick(dt), -1); return null }
const Joined = ({ children }: { children: ReactNode }) => useStage(s => s.explode < .05 && !s.part) ? <>{children}</> : null
const H = 3.3
const BELT = 4.1          // 瓶子輸送帶的 z

/** 房間：剖開時拿掉屋頂與正面；合上時看得到屋頂設備。後牆有高窗、門與銘牌 */
function Room({ id, x, z, w, d, name, door = .3, roof = true }: { id: string; x: number; z: number; w: number; d: number; name: string; door?: number; roof?: boolean }) {
  const cut = useStage(s => s.cut), back = z - d / 2
  const n = Math.floor(w / 1.3), xs = range(n).map(i => x - w / 2 + w * (i + .5) / n)
  return <>
    <Bake id={'wall-' + id + cut} m="shell" make={() => { const t = .12, y = H / 2 + .06; return [bx([w, H, t], [x, y, back + t / 2]), ...[-1, 1].map(q => bx([t, H, d - t], [x + q * (w - t) / 2, y, z + t / 2])), ...(cut ? [] : [bx([w - t * 2, H, t], [x, y, z + d / 2 - t / 2]), bx([w, t, d], [x, H + .06, z])])] }} />
    {cut && <Bake id={'rim-' + id} m="cut" shadow={false} make={() => [bx([w, .014, .12], [x, H + .067, back + .06]), ...[-1, 1].flatMap(q => [bx([.12, .014, d - .12], [x + q * (w - .12) / 2, H + .067, z + .06]), bx([.12, H, .014], [x + q * (w - .12) / 2, H / 2 + .06, z + d / 2 + .007])])]} />}
    <Box a={[w - .28, .05, d - .28]} p={[x, .08, z]} m="floor" />
    <Many a={[.78, .5, .03]} at={xs.map(q => [q, 2.62, back + .135] as V3)} m="glass" />
    <Many a={[.86, .045, .05]} at={xs.flatMap(q => [2.34, 2.9].map(y => [q, y, back + .14] as V3))} m="grey" />
    <Box a={[.8, 1.6, .05]} p={[x + w * door, .9, back + .145]} m="enamel" bevel={.015} /><Box a={[.05, .2, .05]} p={[x + w * door + .28, .95, back + .19]} m="chrome" />
    <Plate lines={[name]} a={[Math.min(1.9, w * .4), .26]} p={[x - w * .24, 2.08, back + .135]} />
    <Bake id={'pil-' + id} m="grey" make={() => [-1, 1].map(s => bx([.16, H, .16], [x + s * (w / 2 - .2), H / 2 + .06, back + .22]))} />
    {!cut && roof && <group position={[x, H + .06, z]}>
      <Box a={[w * .3, .34, d * .28]} p={[-w * .22, .17, -d * .15]} m="white" bevel={.05} /><Cyl a={[.3, .3, .06]} p={[-w * .22, .37, -d * .15]} m="graphite" />
      <Box a={[w * .22, .26, d * .2]} p={[w * .2, .13, d * .1]} m="grey" bevel={.04} /><Many a={[w * .18, .02, .04]} at={range(4).map(i => [w * .2, .27, d * .04 + i * d * .04] as V3)} m="graphite" />
      <Many a={[w - .1, .03, .03]} at={range(5).map(i => [0, .015, -d / 2 + d * (i + .5) / 5] as V3)} m="grey" />
    </group>}
  </>
}
/** 同一區的人員依顏色合併：[x, y, z, 面向, 衣服, 帽子] */
type Who = [number, number, number, number, MatName, MatName?]
function Crew({ id, who }: { id: string; who: Who[] }) {
  const place = (g: THREE.BufferGeometry, [x, y, z, r]: Who) => g.rotateY(r).translate(x, y, z)
  const suits = [...new Set(who.map(w => w[4]))], hats = [...new Set(who.map(w => w[5] ?? w[4]))]
  const body = () => [cy(.17, .62, [0, 1.08, 0], 'y', 14, .2), ...[-.1, .1].map(q => cy(.08, .78, [q, .39, 0], 'y', 10, .09)), ...[-1, 1].map(q => rod([q * .2, 1.33, -.04], [q * .3, .8, .16], .056))]
  return <>
    {suits.map(m => <Bake key={m} id={id + 'suit' + m} m={m} make={() => who.filter(w => w[4] === m).flatMap(w => body().map(g => place(g, w)))} />)}
    {hats.map(m => <Bake key={m} id={id + 'hat' + m} m={m} make={() => who.filter(w => (w[5] ?? w[4]) === m).map(w => place(new THREE.SphereGeometry(.145, 16, 10).translate(0, 1.55, 0), w))} />)}
    <Bake id={id + 'visor'} m="graphite" make={() => who.map(w => place(rb([.19, .07, .05], [0, 1.56, .12], .02), w))} shadow={false} />
  </>
}
/** 棧板＋包膜好的紙箱 */
function pallets(at: V3[], tiers = 2) {
  const wood: THREE.BufferGeometry[] = [], box: THREE.BufferGeometry[] = [], tape: THREE.BufferGeometry[] = []
  for (const [x, y, z] of at) {
    for (const q of [-.3, 0, .3]) wood.push(bx([.1, .08, .72], [x + q, y + .04, z])); for (const q of range(5)) wood.push(bx([.78, .03, .12], [x, y + .095, z - .3 + q * .15]))
    for (let t = 0; t < tiers; t++) for (const a of [-.19, .19]) for (const b of [-.18, .18]) { box.push(rb([.36, .3, .34], [x + a, y + .27 + t * .31, z + b], .012)); tape.push(bx([.07, .012, .345], [x + a, y + .424 + t * .31, z + b])) }
  }
  return { wood, box, tape }
}
function Pallets({ id, at, tiers, m = 'wood' }: { id: string; at: V3[]; tiers?: number; m?: MatName }) {
  return <><Bake id={id + 'w'} m="wood" make={() => pallets(at, tiers).wood} /><Bake id={id + 'b'} m={m === 'wood' ? 'shell' : m} make={() => pallets(at, tiers).box} /><Bake id={id + 't'} m="teal" make={() => pallets(at, tiers).tape} shadow={false} /></>
}
/** 貨架：立柱、橫樑 */
const rack = (x: number, z: number, w: number, levels: number, bay = 1) => {
  const n = Math.max(1, Math.round(w / bay))
  return [...range(n + 1).flatMap(i => [-.36, .36].map(q => bx([.06, levels * .85 + .2, .06], [x - w / 2 + w * i / n, (levels * .85 + .2) / 2 + .1, z + q]))),
    ...range(levels).flatMap(l => [-.36, .36].map(q => bx([w, .07, .05], [x, .14 + l * .85, z + q])))]
}
function Forklift({ load = true }: { load?: boolean }) {
  return <group>
    <Box a={[.62, .42, .95]} p={[0, .4, -.1]} m="yellow" bevel={.1} /><Box a={[.56, .2, .3]} p={[0, .68, -.42]} m="graphite" bevel={.05} />
    <Bake id="fk-cage" m="graphite" make={() => [...[-.27, .27].flatMap(x => [rod([x, .6, .22], [x, 1.35, .14], .022), rod([x, .6, -.4], [x, 1.35, -.36], .022)]), bx([.6, .04, .58], [0, 1.37, -.11])]} />
    <Bake id="fk-mast" m="darksteel" make={() => [-.2, .2].map(x => bx([.06, 1.5, .08], [x, .82, .45]))} />
    <Bake id="fk-fork" m="darksteel" make={() => [-.18, .18].map(x => bx([.09, .04, .62], [x, .17, .78]))} />
    <Bake id="fk-wheel" m="rubber" make={() => [-.33, .33].flatMap(x => [cy(.17, .13, [x, .2, .26], 'x', 18), cy(.13, .12, [x, .16, -.42], 'x', 18)])} />
    <Person p={[0, .12, -.22]} suit="teal" helmet="yellow" />
    {load && <group position={[0, .2, .82]}><Pallets id="fk-load" at={[[0, 0, 0]]} tiers={2} /></group>}
  </group>
}

/* ---------- 原料倉與茶葉庫 ---------- */
function RawWarehouse() {
  const sacks = [-13.7, -11.9].flatMap((x, i) => [0, 1, 2].flatMap(l => range(3).map(k => [x - .52 + k * .52, .37 + l * .85, -5.9 + i * .0] as V3)))
  return <Part id="raw-warehouse" explode={[-2.6, 0, -2.4]} label={[-12, 4, -4]} view={[.12, .65, 1]} dist={13}>
    <Room id="raw" x={-11.8} z={-4} w={6.6} d={6} name="TEA & RAW MATERIAL" door={.36} />
    <Bake id="raw-rack" m="blue" make={() => [...rack(-13.7, -5.9, 1.7, 3, .85), ...rack(-11.8, -5.9, 1.7, 3, .85), ...rack(-13.7, -3.9, 1.7, 2, .85)]} />
    <Bake id="sack" m="wood" make={() => sacks.map(p => rb([.44, .5, .56], p, .14))} />
    <Bake id="sack-tie" m="enamel" make={() => sacks.map(([x, y, z]) => bx([.45, .06, .575], [x, y + .04, z]))} shadow={false} />
    <Bake id="chest" m="enamelDark" make={() => [-14.25, -13.7, -13.15].flatMap(x => [.38, 1.23].map(y => rb([.46, .48, .52], [x, y, -3.9], .04)))} />
    <Bake id="chest-label" m="white" make={() => [-14.25, -13.7, -13.15].flatMap(x => [.38, 1.23].map(y => bx([.24, .14, .01], [x, y, -3.635])))} shadow={false} />
    {/* 糖與液糖桶槽 */}
    <Bake id="sugar" m="white" make={() => range(2).flatMap(i => [spun([[0, .5], [.12, .5], [.5, 1.0], [.5, 2.3], [.3, 2.5], [0, 2.52]], [-9.3 - i * .0, 0, -5.7 + i * 1.25])])} />
    <Bake id="sugar-leg" m="steel" make={() => range(2).flatMap(i => [[-.34, -.34], [.34, -.34], [.34, .34], [-.34, .34]].map(([a, b]) => rod([-9.3 + a, .1, -5.7 + i * 1.25 + b], [-9.3 + a, 1.15, -5.7 + i * 1.25 + b], .035)))} />
    <Bake id="sugar-band" m="teal" make={() => range(2).map(i => torus(.51, .03, [-9.3, 1.7, -5.7 + i * 1.25]))} />
    <Pallets id="raw-pal" at={[[-9.4, .1, -2.3], [-10.4, .1, -2.3], [-14.1, .1, -2]]} tiers={2} m="wood" />
    <Mover path={[[-13.2, .1, -2.6], [-10.9, .1, -2.6], [-10.9, .1, -3.9], [-9.9, .1, -3.9], [-10.9, .1, -3.9], [-10.9, .1, -2.6], [-13.2, .1, -2.6]]} speed={.7}><group scale={.82}><Forklift /></group></Mover>
    <Crew id="rawwarehouse" who={[[-12.4, .1, -1.5, 2.6, 'white', 'white']]} />
  </Part>
}

/* ---------- 萃取與調配 ---------- */
const extractor = [[0, .95], [.16, .95], [.62, 1.45], [.66, 1.5], [.66, 2.35], [.52, 2.56], [0, 2.66]] as [number, number][]
function Extraction() {
  return <Part id="extraction-room" explode={[-1, 0, -3.4]} label={[-5, 4, -4]} view={[.08, .6, 1]} dist={12}>
    <Room id="ext" x={-5.3} z={-4} w={6} d={6} name="EXTRACTION & BLENDING" door={-.04} />
    <Bake id="ex-tank" m="steel" make={() => [spun(extractor, [-7.3, 0, -5.4], 28), spun(extractor, [-5.6, 0, -5.4], 28)]} />
    <Bake id="ex-band" m="darksteel" make={() => [-7.3, -5.6].flatMap(x => [torus(.67, .035, [x, 1.52, -5.4]), torus(.67, .035, [x, 2.3, -5.4]), cy(.19, .1, [x, 2.68, -5.4]), cy(.17, .12, [x, .9, -5.4])])} />
    <Bake id="ex-leg" m="steel" make={() => [-7.3, -5.6].flatMap(x => [0, 1, 2, 3].map(i => { const a = i * Math.PI / 2 + Math.PI / 4; return rod([x + Math.cos(a) * .66, .1, -5.4 + Math.sin(a) * .66], [x + Math.cos(a) * .56, 1.45, -5.4 + Math.sin(a) * .56], .045) }))} />
    <Bake id="ex-glass" m="graphite" make={() => [-7.3, -5.6].map(x => torus(.15, .03, [x, 1.9, -4.73], 'z'))} />
    <Bake id="ex-window" m="amber" make={() => [-7.3, -5.6].map(x => cy(.13, .02, [x, 1.9, -4.74], 'z', 20))} shadow={false} />
    {/* 操作平台與樓梯 */}
    <Bake id="ex-deck" m="alu" make={() => [bx([3.6, .06, .8], [-6.45, 1.3, -4.25]), ...range(6).map(i => bx([.3, .05, .7], [-4.4 + i * .2, 1.22 - i * .2, -4.25]))]} />
    <Bake id="ex-rail" m="yellow" make={() => [...range(7).map(i => rod([-8.2 + i * .59, 1.3, -3.88], [-8.2 + i * .59, 2.0, -3.88], .022)), rod([-8.22, 2.0, -3.88], [-4.64, 2.0, -3.88], .026), rod([-8.22, 1.66, -3.88], [-4.64, 1.66, -3.88], .018), rod([-4.64, 2.0, -3.88], [-3.34, .8, -3.88], .026), ...[-8.15, -6.45, -4.75].map(x => rod([x, .1, -3.95], [x, 1.3, -3.95], .04))]} />
    <Crew id="extraction" who={[[-6.6, 1.34, -4.2, Math.PI, 'white', 'white'], [-4.6, .1, -1.6, 1.9, 'white', 'white']]} />
    {/* 調配桶：攪拌器 */}
    <Bake id="blend" m="steel" make={() => [-3.5].flatMap(x => [spun([[0, .55], [.3, .55], [.75, .85], [.75, 1.95], [.6, 1.95], [.6, 1.9], [.69, 1.9], [.69, .9], [.29, .62], [0, .62]], [x, 0, -2.7], 36), ...[0, 1, 2].map(i => rod([x + Math.cos(i * 2.09) * .62, .1, -2.7 + Math.sin(i * 2.09) * .62], [x + Math.cos(i * 2.09) * .62, .86, -2.7 + Math.sin(i * 2.09) * .62], .045))])} />
    <Cyl a={[.68, .68, .05]} p={[-3.5, 1.72, -2.7]} m="brass" />
    <Bake id="blend-top" m="enamelDark" make={() => [bx([1.62, .08, .14], [-3.5, 2.02, -2.7]), cy(.17, .34, [-3.5, 2.23, -2.7])]} />
    <Spin speed={2.4} p={[-3.5, 0, -2.7]}><Cyl a={[.03, .03, 1.2]} p={[0, 1.45, 0]} m="chrome" /><Box a={[.95, .06, .09]} p={[0, 1.76, 0]} m="chrome" /></Spin>
    <Bake id="ex-filter" m="alu" make={() => [-7.6, -7.05, -6.5].flatMap(x => [cy(.17, .9, [x, .72, -2.5]), cy(.21, .06, [x, 1.19, -2.5]), cy(.05, .22, [x, .22, -2.5])])} />
    <Bake id="ex-pipe" m="copper" make={() => [pipeG([[-7.3, .86, -5.4], [-7.3, .45, -5.4], [-7.3, .45, -2.5], [-7.6, .45, -2.5]], .05, .14), pipeG([[-5.6, .86, -5.4], [-5.6, .45, -5.4], [-5.6, .45, -3.2], [-7.05, .45, -3.2], [-7.05, .45, -2.5]], .05, .14), pipeG([[-7.6, 1.2, -2.5], [-7.6, 1.45, -2.5], [-6.5, 1.45, -2.5], [-6.5, 1.2, -2.5]], .045, .08), pipeG([[-6.5, 1.45, -2.5], [-4.5, 1.45, -2.5], [-4.5, 2.3, -2.5], [-3.9, 2.3, -2.7], [-3.9, 1.9, -2.7]], .045, .14)]} />
    <Box a={[.6, 1.2, .35]} p={[-2.75, .72, -5.4]} m="white" bevel={.03} /><Box a={[.42, .28, .02]} p={[-2.75, 1.05, -5.21]} m="graphite" /><Box a={[.34, .2, .01]} p={[-2.75, 1.05, -5.195]} m="cyan" shadow={false} />
  </Part>
}

/* ---------- 殺菌區 ---------- */
function UhtRoom() {
  const tubes = [1.0, 1.55, 2.1]
  return <Part id="uht-room" explode={[.6, 0, -3.8]} label={[1, 4, -4]} view={[.05, .6, 1]} dist={12}>
    <Room id="uhtr" x={.7} z={-4} w={5.6} d={6} name="UHT STERILIZING" door={.36} />
    {/* 管式殺菌機撬座 */}
    <Bake id="ur-frame" m="enamelDark" make={() => [...[-1.55, .95].flatMap(x => [-5.5, -4.7].map(z => bx([.09, 2.3, .09], [x, 1.25, z]))), bx([2.7, .1, 1.0], [-.3, .15, -5.1]), ...[-1.55, .95].map(x => bx([.07, .07, .86], [x, 2.38, -5.1]))]} />
    <Bake id="ur-shell" m="alu" make={() => tubes.map(y => cy(.22, 2.2, [-.3, y, -5.1], 'x', 24))} />
    <Bake id="ur-flange" m="steel" make={() => tubes.flatMap(y => [-1.38, -.3, .78].map(x => cy(.27, .07, [x, y, -5.1], 'x', 24)))} />
    <Bake id="ur-product" m="orange" make={() => [pipeG([[-1.4, 1.0, -5.1], [-1.82, 1.0, -5.1], [-1.82, 1.55, -5.1], [-1.4, 1.55, -5.1]], .06, .16), pipeG([[.8, 1.55, -5.1], [1.2, 1.55, -5.1], [1.2, 2.1, -5.1], [.8, 2.1, -5.1]], .06, .16), pipeG([[-1.4, 2.1, -5.1], [-1.75, 2.1, -5.1], [-1.75, 2.75, -5.1], [1.55, 2.75, -5.1], [1.55, 2.4, -5.1]], .055, .14)]} />
    <Bake id="ur-hold" m="steel" make={() => range(5).flatMap(i => { const y = 2.4 - i * .36, a = 1.55, b = 2.85; return [rod([a, y, -5.1], [b, y, -5.1], .075), ...(i < 4 ? [torus(.18, .075, [i % 2 ? a : b, y - .18, -5.1], 'z', Math.PI).translate(0, 0, 0)].map(g => { g.translate(-(i % 2 ? a : b), -(y - .18), 5.1); g.rotateZ(i % 2 ? Math.PI / 2 : -Math.PI / 2); g.translate(i % 2 ? a : b, y - .18, -5.1); return g }) : [])] })} />
    <Bake id="ur-holdpost" m="enamelDark" make={() => [1.8, 2.6].map(x => bx([.08, 2.4, .08], [x, 1.3, -5.3]))} />
    <Bake id="ur-steam" m="white" make={() => [pipeG([[3.3, .1, -5.6], [3.3, 3.0, -5.6], [-.9, 3.0, -5.6], [-.9, 3.0, -5.1], [-.9, 2.32, -5.1]], .08, .2)]} />
    <Bake id="ur-valve" m="orange" make={() => [torus(.16, .025, [3.3, 1.5, -5.38], 'z'), rod([3.3, 1.5, -5.55], [3.3, 1.5, -5.38], .025)]} />
    {/* 無菌桶 */}
    <Bake id="ur-tank" m="steel" make={() => [spun([[0, .5], [.18, .5], [.62, .9], [.62, 2.3], [.45, 2.52], [0, 2.58]], [2.55, 0, -2.9], 30), ...[0, 1, 2].map(i => rod([2.55 + Math.cos(i * 2.09 + .5) * .5, .1, -2.9 + Math.sin(i * 2.09 + .5) * .5], [2.55 + Math.cos(i * 2.09 + .5) * .5, .95, -2.9 + Math.sin(i * 2.09 + .5) * .5], .045))]} />
    <Plate lines={['ASEPTIC TANK']} a={[.66, .14]} p={[2.55, 1.65, -2.268]} />
    <Bake id="ur-pipe2" m="orange" make={() => [pipeG([[2.85, .96, -5.1], [3.15, .96, -5.1], [3.15, .96, -3.9], [2.55, 2.9, -3.9], [2.55, 2.9, -2.9], [2.55, 2.55, -2.9]], .055, .16)]} />
    {[-1.3, -.55, .2].map((x, i) => <group key={x}><Box a={[.66, 1.45, .45]} p={[x, .82, -2.4]} m="white" bevel={.03} /><Box a={[.4, .24, .02]} p={[x, 1.2, -2.165]} m="graphite" /><Box a={[.3, .15, .01]} p={[x, 1.2, -2.15]} m={i === 1 ? 'lime' : 'cyan'} shadow={false} /><Many a={[.3, .014, .012]} at={range(5).map(k => [x, .4 + k * .05, -2.17] as V3)} m="graphite" /></group>)}
    <Crew id="uhtroom" who={[[.9, .1, -1.8, Math.PI + .3, 'white', 'white']]} />
  </Part>
}

/* ---------- 品管微生物實驗室 ---------- */
function QcLab() {
  return <Part id="qc-lab" explode={[2.6, 0, -3]} label={[6.6, 4, -4.4]} view={[.15, .7, 1]} dist={11}>
    <Room id="qc" x={6.4} z={-4.4} w={5.2} d={5.2} name="QC MICROBIOLOGY LAB" door={-.02} />
    <Bake id="qc-bench" m="white" make={() => [rb([3.1, .08, .75], [5.6, .98, -6.35], .02), ...[4.2, 5.1, 6.0, 6.95].map(x => rb([.6, .84, .66], [x, .52, -6.35], .03)), rb([2.6, .08, .9], [5.7, .98, -3.7], .02), ...[4.55, 6.85].map(x => bx([.1, .86, .8], [x, .53, -3.7]))]} />
    <Bake id="qc-drawer" m="chrome" make={() => [4.2, 5.1, 6.0, 6.95].flatMap(x => [.42, .72].map(y => bx([.24, .025, .03], [x, y, -6.0])))} shadow={false} />
    {/* 培養皿、試管架 */}
    <Bake id="qc-petri" m="amberglass" make={() => range(12).map(i => cy(.11, .035, [4.8 + (i % 6) * .27, 1.045, -3.85 + Math.floor(i / 6) * .28], 'y', 18))} shadow={false} />
    <Bake id="qc-colony" m="white" make={() => range(30).map(i => cy(.012, .012, [4.8 + (i % 6) * .27 + ((i * 7) % 5 - 2) * .022, 1.07, -3.85 + Math.floor(i / 6) % 2 * .28 + ((i * 3) % 5 - 2) * .022]))} shadow={false} />
    <Bake id="qc-rackt" m="teal" make={() => [bx([.62, .05, .2], [6.65, 1.05, -3.5]), bx([.62, .03, .2], [6.65, 1.2, -3.5])]} />
    <Bake id="qc-tube" m="glass" make={() => range(7).map(i => cy(.028, .3, [6.4 + i * .083, 1.21, -3.5]))} shadow={false} />
    {/* 顯微鏡、培養箱、超淨台 */}
    <Bake id="qc-scope" m="graphite" make={() => [rb([.28, .07, .36], [4.7, 1.06, -6.35], .02), bx([.07, .4, .09], [4.7, 1.28, -6.48]), rod([4.7, 1.46, -6.45], [4.7, 1.42, -6.3], .05), rod([4.7, 1.46, -6.36], [4.7, 1.66, -6.26], .032), bx([.18, .03, .18], [4.7, 1.24, -6.32])]} />
    <Box a={[.9, 1.7, .7]} p={[8.35, .93, -6.4]} m="white" bevel={.05} /><Box a={[.66, 1.0, .02]} p={[8.35, 1.1, -6.035]} m="amberglass" /><Many a={[.62, .02, .02]} at={range(4).map(i => [8.35, .7 + i * .24, -6.02] as V3)} m="chrome" /><Plate lines={['INCUBATOR 35 °C']} a={[.5, .09]} p={[8.35, 1.7, -6.04]} />
    <Bake id="qc-hood" m="alu" make={() => [rb([1.2, .1, .75], [8.3, .95, -4.2], .02), rb([1.2, .34, .75], [8.3, 2.05, -4.2], .04), bx([.04, .9, .75], [7.72, 1.45, -4.2]), bx([.04, .9, .75], [8.88, 1.45, -4.2]), bx([1.2, .9, .04], [8.3, 1.45, -4.56]), bx([1.1, .84, .6], [8.3, .5, -4.2])]} />
    <Box a={[1.12, .5, .015]} p={[8.3, 1.62, -3.83]} m="glass" />
    <Crew id="qclab" who={[[5.4, .1, -3.0, Math.PI, 'white', 'white'], [7.9, .1, -3.4, Math.PI - .5, 'white']]} />
  </Part>
}

/* ---------- 瓶胚與吹瓶 ---------- */
function Blowing() {
  return <Part id="blowing-room" explode={[-2.8, 0, 2.2]} label={[-12.4, 4, 3.6]} view={[.1, .75, 1]} dist={12}>
    <Room id="blw" x={-11.8} z={3.6} w={6.6} d={5.6} name="PREFORM & BLOW MOLDING" door={.02} />
    {/* 瓶胚大箱 */}
    <Bake id="bw-bin" m="wood" make={() => [[-14.3, 1.6], [-13.3, 1.6], [-14.3, 2.6]].flatMap(([x, z]) => [bx([.8, .08, .8], [x, .14, z]), ...[-.38, .38].flatMap(q => [bx([.05, .7, .8], [x + q, .52, z]), bx([.72, .7, .05], [x, .52, z + q])])])} />
    <Bake id="bw-pre" m="lens" make={() => [[-14.3, 1.6], [-13.3, 1.6], [-14.3, 2.6]].flatMap(([x, z]) => range(30).map(i => cy(.04, .2, [x - .28 + (i % 6) * .11 + (i % 2) * .02, .84 + (i % 3) * .025, z - .26 + Math.floor(i / 6) * .13], i % 2 ? 'x' : 'z', 8)))} shadow={false} />
    {/* 加熱爐與吹瓶轉輪 */}
    <Box a={[2.0, .9, .8]} p={[-12.2, .55, BELT - .05]} m="white" bevel={.06} /><Box a={[2.0, .35, .8]} p={[-12.2, 1.75, BELT - .05]} m="white" bevel={.05} />
    <Box a={[1.9, .7, .06]} p={[-12.2, 1.3, BELT - .42]} m="chrome" />
    <Bake id="bw-ir" m="laser" make={() => range(4).map(i => cy(.018, 1.85, [-12.2, 1.12 + i * .13, BELT - .36], 'x', 8))} shadow={false} />
    <Bake id="bw-wheelbase" m="enamel" make={() => [cy(.85, .9, [-10.1, .55, BELT - .75], 'y', 36)]} />
    <group position={[-10.1, 0, BELT - .75]}><Spin speed={.9}>
      <Bake id="bw-mold" m="alu" make={() => range(10).map(i => rb([.3, .55, .24], [.66, 1.3, 0], .04).rotateY(i * Math.PI / 5))} />
      <Bake id="bw-hub" m="steel" make={() => [cy(.2, 1.2, [0, 1.6, 0]), torus(.66, .04, [0, 2.15, 0]), ...range(10).map(i => rod([.66, 1.6, 0], [.66, 2.15, 0], .025).rotateY(i * Math.PI / 5)), ...range(5).map(i => rod([0, 2.15, 0], [.66, 2.15, 0], .025).rotateY(i * Math.PI * .4))]} />
    </Spin></group>
    {/* 高壓空壓機與儲氣桶 */}
    <Box a={[1.2, .9, .7]} p={[-10.3, .55, 1.4]} m="teal" bevel={.08} /><Many a={[.02, .55, .02]} at={range(9).map(i => [-10.75 + i * .11, .55, 1.76] as V3)} m="graphite" />
    <Bake id="bw-tank" m="blue" make={() => [spun([[0, .25], [.34, .35], [.38, .5], [.38, 1.8], [.34, 1.95], [0, 2.05]], [-9.2, 0, 1.4]), ...[0, 1, 2].map(i => rod([-9.2 + Math.cos(i * 2.09) * .3, .1, 1.4 + Math.sin(i * 2.09) * .3], [-9.2 + Math.cos(i * 2.09) * .3, .45, 1.4 + Math.sin(i * 2.09) * .3], .035))]} />
    <Bake id="bw-air" m="blue" make={() => [pipeG([[-10.3, 1.0, 1.4], [-10.3, 1.4, 1.4], [-9.2, 1.4, 1.4]], .05, .12), pipeG([[-9.2, 2.0, 1.4], [-9.2, 2.45, 1.4], [-10.1, 2.45, 1.4], [-10.1, 2.45, BELT - .75], [-10.1, 2.2, BELT - .75]], .05, .15)]} />
    <Crew id="blowing" who={[[-12.6, .1, 5.3, 2.9, 'blue', 'white'], [-9.2, .1, 5.5, -2.6, 'white', 'white']]} />
  </Part>
}

/* ---------- 無菌充填室 ---------- */
function Carousel({ p, R, n, m, speed }: { p: V3; R: number; n: number; m: MatName; speed: number }) {
  return <group position={p}>
    <Cyl a={[R * .85, R * .95, .75]} p={[0, .48, 0]} m="white" seg={32} /><Cyl a={[.14, .14, 1.4]} p={[0, 1.55, 0]} m="steel" />
    <Spin speed={speed}>
      <Bake id={'car' + R + n} m={m} make={() => [cy(R, .07, [0, .9, 0], 'y', 40), torus(R * .62, .11, [0, 2.0, 0])]} />
      <Bake id={'carv' + R + n} m="turned" make={() => range(n).flatMap(i => [cy(.05, .34, [R - .08, 1.72, 0], 'y', 10), rod([R * .62, 2.0, 0], [R - .08, 1.85, 0], .022)].map(g => g.rotateY(i * Math.PI * 2 / n)))} />
      <Bake id={'carb' + R + n} m={m === 'enamel' ? 'brass' : 'lens'} make={() => range(n).map(i => cy(.075, .42, [R - .08, 1.14, 0], 'y', 10).rotateY(i * Math.PI * 2 / n))} />
    </Spin>
  </group>
}
function Aseptic() {
  return <Part id="aseptic-fill" explode={[-.6, 0, 3.6]} label={[-4.2, 4.1, 3.6]} view={[.05, .7, 1]} dist={12.5}>
    <Room id="asp" x={-4.3} z={3.6} w={8} d={5.6} name="ASEPTIC FILLING ROOM" door={.4} />
    <Carousel p={[-6.6, .06, BELT - 1.0]} R={.78} n={12} m="alu" speed={-1} />
    <Carousel p={[-4.3, .06, BELT - 1.15]} R={1.05} n={18} m="enamel" speed={.72} />
    <Carousel p={[-2.0, .06, BELT - .85]} R={.62} n={9} m="alu" speed={-1.2} />
    {/* 無菌艙框架與高效濾網 */}
    <Bake id="as-frame" m="white" make={() => [...[-7.7, -5.55, -2.95, -.95].flatMap(x => [1.5, BELT + .55].map(z => bx([.08, 2.6, .08], [x, 1.4, z]))), ...[1.5, BELT + .55].map(z => bx([6.83, .09, .09], [-4.325, 2.7, z])), ...[-7.7, -.95].map(x => bx([.09, .09, BELT - .95], [x, 2.7, (1.5 + BELT + .55) / 2]))]} />
    <Box a={[6.75, 2.0, .02]} p={[-4.325, 1.65, 1.5]} m="glass" />
    <Bake id="as-hepa" m="shell" make={() => [-6.6, -4.3, -2.0].map(x => rb([1.6, .26, .9], [x, 2.9, 2.0], .04))} />
    <Bake id="as-fan" m="graphite" make={() => [-6.6, -4.3, -2.0].flatMap(x => [cy(.28, .04, [x, 3.05, 2.0]), ...range(5).map(i => bx([1.3, .02, .02], [x, 2.775, 1.65 + i * .17]))])} />
    <Bake id="as-duct" m="alu" make={() => [pipeG([[-6.6, 3.0, 1.7], [-6.6, 3.0, 1.05], [-2.0, 3.0, 1.05], [-2.0, 3.0, 1.7]], .13, .2), pipeG([[-4.3, 3.0, 1.05], [-4.3, 3.0, .9], [-4.3, .1, .9]], .13, .2)]} />
    <Crew id="aseptic" who={[[-7.3, .1, 5.5, 2.7, 'white', 'white'], [-1.2, .1, 5.4, -2.7, 'white', 'white']]} />
    <Box a={[.5, 1.3, .35]} p={[-.85, .72, 1.1]} m="white" bevel={.03} /><Box a={[.34, .22, .02]} p={[-.85, 1.15, 1.285]} m="graphite" /><Box a={[.28, .16, .01]} p={[-.85, 1.15, 1.3]} m="cyan" shadow={false} />
  </Part>
}

/* ---------- 貼標裝箱棧板 ---------- */
function Packing() {
  const arm = useRef<THREE.Group>(null), fore = useRef<THREE.Group>(null)
  useFrame(() => { if (reduced) return; const t = clock.phase * 2.6; arm.current!.rotation.y = -.35 + Math.sin(t) * 1.15; fore.current!.position.y = -.12 - .2 * (1 - Math.cos(t * 2)) })
  return <Part id="packing-line" explode={[1.6, 0, 3.4]} label={[3.6, 4, 3.6]} view={[.05, .75, 1]} dist={13}>
    <Room id="pak" x={4.3} z={3.6} w={8.4} d={5.6} name="LABELING & PACKING" door={-.12} />
    {/* 貼標機 */}
    <Box a={[1.3, .8, .7]} p={[1.6, .5, BELT - .75]} m="white" bevel={.05} /><Plate lines={['LABELER']} a={[.6, .12]} p={[1.6, .7, BELT - .395]} />
    <Spin speed={2.2} p={[1.6, 0, BELT - .42]}><Bake id="lab-drum" m="steel" make={() => [cy(.26, .5, [0, 1.3, 0], 'y', 24), ...range(6).map(i => bx([.05, .4, .03], [.26, 1.3, 0]).rotateY(i * Math.PI / 3))]} /></Spin>
    <Bake id="lab-reel" m="teal" make={() => [cy(.3, .07, [1.05, 1.25, BELT - .8], 'y', 24), cy(.22, .07, [2.15, 1.25, BELT - .8], 'y', 24)]} />
    <Bake id="lab-reelpost" m="darksteel" make={() => [1.05, 2.15].map(x => cy(.03, .4, [x, 1.08, BELT - .8]))} />
    {/* 裝箱機：瓶子進去、紙箱出來 */}
    <Box a={[1.5, .7, .95]} p={[4.05, 1.95, BELT]} m="enamel" bevel={.08} />
    <Bake id="pk-legs" m="white" make={() => [3.38, 4.72].flatMap(x => [-.44, .44].map(q => bx([.12, 1.55, .08], [x, .83, BELT + q])))} />
    <Box a={[.8, .26, .012]} p={[4.05, 2.0, BELT + .482]} m="amberglass" /><Plate lines={['CASE PACKER']} a={[.7, .12]} p={[4.05, 1.68, BELT + .485]} />
    <Bake id="pk-blank" m="wood" make={() => range(6).map(i => bx([.6, .035, .5], [4.05, 2.34 + i * .042, BELT]))} />
    {/* 紙箱輸送帶 */}
    <Bake id="pk-belt" m="graphite" make={() => [bx([2.7, .08, .5], [6.0, .9, BELT])]} />
    <Bake id="pk-beltleg" m="steel" make={() => [4.9, 5.8, 6.7, 7.2].flatMap(x => [-.2, .2].map(q => bx([.06, .8, .06], [x, .48, BELT + q])))} />
    <Live id="carton" make={() => merged([rb([.34, .32, .42], [0, .16, 0], .015)])} m="shell" n={6} set={(i, o) => { o.position.set(4.7 + ((i * .44 + clock.phase * .9) % 2.64), .95, BELT) }} shadow />
    <Live id="carton-tape" make={() => merged([bx([.08, .012, .424], [0, .325, 0]), bx([.345, .09, .012], [0, .16, .212])])} m="teal" n={6} set={(i, o) => { o.position.set(4.7 + ((i * .44 + clock.phase * .9) % 2.64), .95, BELT) }} />
    {/* 棧板堆疊手臂 */}
    <group position={[7.4, 0, BELT - 1.05]}>
      <Cyl a={[.32, .4, .7]} p={[0, .45, 0]} m="yellow" /><Cyl a={[.11, .11, 1.3]} p={[0, 1.4, 0]} m="steel" />
      <group ref={arm} position={[0, 2.05, 0]}><Box a={[1.15, .14, .18]} p={[.45, 0, 0]} m="yellow" bevel={.05} /><Cyl a={[.16, .16, .24]} m="graphite" />
        <group ref={fore} position={[.95, -.12, 0]}><Cyl a={[.05, .05, .7]} p={[0, -.2, 0]} m="steel" /><Box a={[.42, .07, .46]} p={[0, -.56, 0]} m="graphite" /><Box a={[.34, .28, .4]} p={[0, -.74, 0]} m="shell" bevel={.02} /></group></group>
    </group>
    <Pallets id="pk-pal" at={[[7.9, .1, BELT + .95], [6.9, .1, 1.7]]} tiers={3} />
    <Pallets id="pk-pal2" at={[[5.9, .1, 1.7]]} tiers={1} />
    <Crew id="packing" who={[[2.7, .1, 5.4, 3, 'blue', 'white'], [5.7, .1, 2.9, .4, 'blue', 'yellow']]} />
  </Part>
}

/* ---------- 倉儲與配送碼頭 ---------- */
function Truck({ p }: { p: V3 }) { // 車頭朝 +x，車尾（貨門）朝 −x
  return <group position={p}>
    <Box a={[2.7, 1.45, 1.25]} p={[-.35, 1.42, 0]} m="white" bevel={.05} />
    <Bake id="tk-rib" m="grey" make={() => range(8).flatMap(i => [-.636, .636].map(q => bx([.03, 1.3, .02], [-1.55 + i * .34, 1.42, q])))} shadow={false} />
    <Bake id="tk-door" m="graphite" make={() => [bx([.02, 1.3, .02], [-1.71, 1.42, 0]), bx([.02, .02, 1.1], [-1.71, 1.0, 0])]} shadow={false} />
    <Bake id="tk-frame" m="graphite" make={() => [bx([3.9, .14, .8], [.2, .62, 0])]} />
    <Box a={[.86, 1.05, 1.22]} p={[1.6, 1.22, 0]} m="teal" bevel={.18} /><Box a={[.02, .42, 1.0]} p={[2.035, 1.42, 0]} m="ink" /><Box a={[.45, .38, 1.235]} p={[1.72, 1.45, 0]} m="ink" />
    <Bake id="tk-wheel" m="rubber" make={() => [-1.3, -.7, 1.65].flatMap(x => [-.58, .58].map(q => cy(.34, .24, [x, .4, q], 'z', 24)))} />
    <Bake id="tk-rim" m="chrome" make={() => [-1.3, -.7, 1.65].flatMap(x => [-.71, .71].map(q => cy(.15, .02, [x, .4, q], 'z', 16)))} shadow={false} />
    <Bake id="tk-lamp" m="warm" make={() => [-.4, .4].map(q => bx([.02, .09, .18], [2.04, .9, q]))} shadow={false} />
  </group>
}
function Dock() {
  const truck = useRef<THREE.Group>(null)
  useFrame(() => { // 一台卡車離開碼頭再倒車回來
    const t = (clock.phase * .5) % (Math.PI * 2), k = Math.max(0, -Math.cos(t)); truck.current!.position.x = k * k * 2.6
  })
  return <Part id="distribution-dock" explode={[3.6, 0, 1]} label={[12.3, 4.4, -1]} view={[.25, .7, 1]} dist={15}>
    <Room id="dock" x={12.4} z={-1.2} w={6.6} d={6.4} name="WAREHOUSE & DOCK" door={.36} />
    <Bake id="dk-rack" m="orange" make={() => [...rack(10.9, -3.7, 2.4, 3, 1.2), ...rack(13.9, -3.7, 2.4, 3, 1.2)]} />
    <Pallets id="dk-st0" at={[10.3, 11.5, 13.3, 14.5].map(x => [x, .12, -3.7] as V3)} tiers={2} />
    <Pallets id="dk-st1" at={[10.3, 11.5, 13.3, 14.5].map(x => [x, .99, -3.7] as V3)} tiers={2} />
    <Pallets id="dk-st2" at={[10.3, 11.5, 13.3].map(x => [x, 1.84, -3.7] as V3)} tiers={2} />
    <Mover path={[[10.2, .1, -2.2], [13.6, .1, -2.2], [13.6, .1, .2], [10.2, .1, .2], [10.2, .1, -2.2]]} speed={.85}><group scale={.85}><Forklift /></group></Mover>
    <Pallets id="dk-wait" at={[[10, .12, 1.3], [11, .12, 1.3]]} tiers={2} />
    <Crew id="dock" who={[[12.6, .1, 1.3, .5, 'teal', 'yellow']]} />
    {/* 裝卸月台、門廊與卡車 */}
    <Bake id="dk-platform" m="concrete" make={() => [bx([6.6, .42, 1.6], [12.4, .21, 2.8])]} />
    <Bake id="dk-bumper" m="rubber" make={() => [10.4, 11.3, 13.4, 14.3].map(x => bx([.16, .3, .1], [x, .3, 3.64]))} />
    <Bake id="dk-edge" m="yellow" make={() => [bx([6.6, .06, .1], [12.4, .43, 3.56])]} />
    <group position={[10.85, 0, 5.7]} rotation={[0, -Math.PI / 2, 0]}><Truck p={[0, 0, 0]} /></group>
    <group position={[13.85, 0, 5.7]} rotation={[0, -Math.PI / 2, 0]}><group ref={truck}><Truck p={[0, 0, 0]} /></group></group>
  </Part>
}

/* ---------- 場地、輸送帶、跨區管線 ---------- */
function Site() {
  return <group raycast={off}>
    <Slab a={[33.4, .12, 17]} p={[.6, -.06, .9]} m="concrete" />
    <Box a={[33.4, .012, 2.6]} p={[.6, .006, 8.1]} m="slab" /><Many a={[1, .008, .08]} at={range(14).map(i => [-14.5 + i * 2.3, .016, 8.3] as V3)} m="white" />
    <Many a={[.09, .008, 2]} at={[9.3, 12.4, 15.4].map(x => [x, .016, 5.9] as V3)} m="yellow" />
    <Many a={[.5, .5, .5]} at={range(9).map(i => [-15.6, .25, -6.4 + i * 1.6] as V3)} m="grass" shadow />
  </group>
}
/** 一條貫穿吹瓶 → 充填 → 裝箱的瓶子輸送帶：充填前是空瓶，之後是茶色滿瓶 */
const B0 = -13.1, B1 = 3.5, STEP = .3, NB = Math.round((B1 - B0) / STEP), FILLX = -4.3, CAPX = -2
const bx0 = (i: number) => B0 + ((i * STEP + clock.phase * .9) % (NB * STEP))
const bottle = () => spun([[0, 0], [.085, .01], [.09, .05], [.09, .27], [.06, .34], [.032, .37], [.032, .42], [0, .42]], [0, 0, 0], 12)
function Conveyor() {
  return <group raycast={off}>
    <Bake id="cv-belt" m="graphite" make={() => [bx([NB * STEP + .2, .06, .26], [(B0 + B1) / 2, .93, BELT])]} />
    <Bake id="cv-rail" m="chrome" make={() => [-.15, .15].map(q => rod([B0, 1.14, BELT + q], [B1, 1.14, BELT + q], .014))} />
    <Bake id="cv-leg" m="steel" make={() => range(18).flatMap(i => [-.13, .13].map(q => bx([.045, .84, .045], [B0 + .2 + i * .95, .5, BELT + q])))} />
    <Live id="cb-empty" make={bottle} m="lens" n={NB} set={(i, o) => { const x = bx0(i); o.position.set(x, .96, BELT); return x < FILLX }} />
    <Live id="cb-full" make={bottle} m="brass" n={NB} set={(i, o) => { const x = bx0(i); o.position.set(x, .96, BELT); return x >= FILLX }} shadow />
    <Live id="cb-cap" make={() => cy(.036, .045, [0, .435, 0])} m="white" n={NB} set={(i, o) => { const x = bx0(i); o.position.set(x, .96, BELT); return x >= CAPX }} />
  </group>
}
function Lines() {
  return <Joined><group raycast={off}>
    <Bake id="ln-product" m="orange" make={() => [pipeG([[-3.5, 1.9, -2.7], [-3.5, 3.55, -2.7], [-2.2, 3.55, -2.7], [-2.2, 3.55, -5.1], [-1.75, 2.75, -5.1]], .06, .16), pipeG([[2.55, 2.55, -2.9], [2.55, 3.55, -2.9], [2.55, 3.55, -.2], [-4.3, 3.55, -.2], [-4.3, 3.55, 2.95], [-4.3, 2.1, 2.95]], .06, .2)]} />
    <Bake id="ln-support" m="steel" make={() => [[-2.2, -.2], [2.55, -.2], [.2, -.2]].map(([x, z]) => rod([x, 0, z], [x, 3.5, z], .05))} />
  </group></Joined>
}
const Scene = () => <group><Clock /><Site /><RawWarehouse /><Extraction /><UhtRoom /><QcLab /><Blowing /><Aseptic /><Packing /><Dock /><Conveyor /><Lines /></group>
const def: SceneDef = { Scene, pos: [3.2, 25, 32], target: [.6, .4, 1], radius: 19, ground: -.125, aspect: 1.7 }
export default def
