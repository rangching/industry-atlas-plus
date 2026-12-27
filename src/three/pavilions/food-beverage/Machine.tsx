/* 無菌飲料充填線展示台（通用示意，非任何品牌機型）。瓶子由左到右：瓶胚供料 → 紅外線加熱 → 拉伸吹瓶 → 殺菌 → 沖洗 → 充填 → 旋蓋；
   後排是超高溫殺菌熱交換器與保溫冷卻管。路徑與輪子在 line.ts，所有動作由 motion.ts 的同一個相位推導。 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Box, Cyl, Many, Mesh, Part, Spin, geo, type V3 } from '../../kit'
import { Cut, Plate, Turn, Whole, disc, tube } from '../../kit/solid'
import type { SceneDef } from '../../Stage'
import { useStage } from '../../../store'
import { P, START, V, wheel } from './line'
import { CAP_AT, EX, LB, LP, MY, TAU, clamp, clock, liquidY, slot, smooth, tick } from './motion'
import { bx, circle, cy, merged, path, pipeG, range, rb, rod, slabG, spun, starPts, torus, type G } from './geom'
import { Bake, COOL, Flow, HOT, Inst, Live, RAW, Tea, Turret, useDispose, useOwn, type Run } from './parts'
import { Bottles, capG, preformG } from './bottles'

const PZ = START[1]                                  // 瓶胚進爐的直線
const BL = wheel('blow'), ST = wheel('sterilize'), RI = wheel('rinse'), FI = wheel('fill'), CA = wheel('cap')
const off = () => null
const Clock = () => { useFrame((_, dt) => tick(dt), -1); return null }
/** 跨零件的管線：拆解後收起，避免斷頭懸空 */
const Joined = ({ children }: { children: React.ReactNode }) => useStage(s => s.explode < .05) ? <>{children}</> : null
const win = (x: number, a: number, b: number, r: number) => smooth(a - r, a, x) * (1 - smooth(b, b + r, x))
/** 瓶胚的半透明材質（靜態堆料與斜軌上的瓶胚） */
const preMat = () => new THREE.MeshPhysicalMaterial({ color: '#c3e0ea', transparent: true, opacity: .62, roughness: .12, clearcoat: 1 })
const misty = () => new THREE.MeshPhysicalMaterial({ color: '#eaf7ff', transparent: true, opacity: .34, roughness: .9, depthWrite: false })
const jet = () => new THREE.MeshPhysicalMaterial({ color: '#8fd0e8', transparent: true, opacity: .45, roughness: .1, depthWrite: false })
const amberFill = () => new THREE.MeshPhysicalMaterial({ color: COOL, roughness: .2, emissive: '#3a1c00', emissiveIntensity: .5 })

/* ---------- 工作台（背景，不可點） ---------- */
const BASES: [number, number, number, number][] = [[-6.95, -4.82, -2.42, -.62], [-4.8, -2.77, -1.55, 1.08], [-2.73, 5.38, -1.3, 3.18], [5.4, 6.55, 1.2, 1.95]]
function baseParts(kind: 'body' | 'top' | 'plinth' | 'door' | 'handle' | 'vent' | 'green') {
  const out: G[] = []
  for (const [x0, x1, z0, z1] of BASES) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, n = Math.max(1, Math.round(w / .82)), dw = w / n
    if (kind === 'body') out.push(rb([w, .78, d], [cx, .47, cz], .03))
    if (kind === 'top') out.push(rb([w + .03, .045, d + .03], [cx, .878, cz], .012))
    if (kind === 'plinth') out.push(bx([w - .12, .09, d - .12], [cx, .045, cz]))
    for (let i = 0; i < n; i++) {
      const x = x0 + dw * (i + .5)
      if (kind === 'door') out.push(rb([dw - .06, .6, .024], [x, .45, z1 + .008], .01))
      if (kind === 'handle') out.push(rb([.026, .17, .035], [x + dw * .34, .56, z1 + .032], .008))
      if (kind === 'vent') range(4).forEach(k => out.push(bx([dw * .5, .013, .012], [x - dw * .08, .24 + k * .04, z1 + .022])))
    }
    if (kind === 'green') out.push(bx([w - .06, .035, .012], [cx, .8, z1 + .012]))
  }
  return out
}
function Base() {
  return <group raycast={off}>
    <Bake id="base" m="white" make={() => baseParts('body')} /><Bake id="base-door" m="white" make={() => baseParts('door')} />
    <Bake id="base-top" m="grey" make={() => baseParts('top')} /><Bake id="base-plinth" m="graphite" make={() => baseParts('plinth')} />
    <Bake id="base-handle" m="chrome" make={() => baseParts('handle')} shadow={false} /><Bake id="base-vent" m="graphite" make={() => baseParts('vent')} shadow={false} />
    <Bake id="base-green" m="enamel" make={() => baseParts('green')} shadow={false} />
    <Bake id="base-sill" m="enamel" make={() => [...[-2.75, -.72, 1.33, 3.36, 5.38].map(x => bx([.14, .05, .14], [x, .925, 3.18])), rb([8.13, .055, .07], [1.315, .93, 3.18], .015)]} shadow={false} />
    <Plate lines={['ASEPTIC FILLING LINE', 'PET  ·  TEACHING MODEL']} a={[1.5, .3]} p={[.5, .64, 3.215]} />
    <Plate lines={['ASEPTIC FILLER', '22 VALVES']} a={[.62, .24]} p={[FI.x, .6, 3.208]} />
    <Plate lines={['STRETCH BLOW']} a={[.6, .1]} p={[BL.x, .64, 1.118]} />
  </group>
}
/** 瓶胚與瓶子沿直線段靠頸環走在兩條導軌上 */
const rails = (x0: number, x1: number) => [-.063, .063].map(q => rod([x0, MY - .092, PZ + q], [x1, MY - .092, PZ + q], .011))

/* ---------- 瓶胚供料 ---------- */
const HX = -6.42, HZ = -1.98
const noise = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v) }
const PILE = range(64).map(i => { const a = noise(i, 1) * TAU, r = Math.sqrt(noise(i, 2)) * .34; return [[HX + Math.cos(a) * r, 2.16 + noise(i, 3) * .34, HZ + Math.sin(a) * r], [noise(i, 4) * 3, noise(i, 5) * 3, 1.57 + noise(i, 6)]] as [V3, V3] })
const BIN = range(34).map(i => [[-5.62 + noise(i, 7) * .36, .99 + noise(i, 8) * .14, -2.22 + noise(i, 9) * .34], [noise(i, 10) * 3, noise(i, 11) * 3, 1.57]] as [V3, V3])
const E0: V3 = [-5.66, 1.02, -2.06], E1: V3 = [-6.3, 2.62, -2.02]          // 提升輸送帶
const CH: V3[] = [[HX + .02, 1.9, HZ + .1], [-6.36, 1.78, -1.55], [-6.33, MY - .092, -1.22]]   // 整列斜軌
function PreformFeed() {
  const m = useOwn('pre', preMat)
  const chute = useMemo(() => path(CH, .2), []), v = useMemo(() => new THREE.Vector3(), [])
  const eAng = Math.atan2(E1[1] - E0[1], E1[0] - E0[0]), eLen = Math.hypot(E1[0] - E0[0], E1[1] - E0[1])
  const mid: V3 = [(E0[0] + E1[0]) / 2, (E0[1] + E1[1]) / 2, (E0[2] + E1[2]) / 2]
  return <Part id="preform-feed" explode={EX['preform-feed']} label={[HX, 2.95, HZ]} view={[-.35, .55, 1]} dist={5}>
    <Cut at={[HX, 2.2, HZ + .06]} a={[0, 0, 1]} b={[0, 1, 0]}>
      <Turn pts={[[.13, 1.86], [.2, 1.86], [.46, 2.24], [.46, 2.62], [.49, 2.62], [.49, 2.66], [.42, 2.66], [.42, 2.25], [.13, 1.9]]} p={[HX, 0, HZ]} m="alu" seg={48} />
    </Cut>
    <Bake id="hop-legs" m="steel" make={() => [...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => rod([HX + a * .34, .9, HZ + b * .34], [HX + a * .25, 2.04, HZ + b * .25], .028)), torus(.3, .022, [HX, 1.99, HZ]), torus(.4, .018, [HX, 1.35, HZ])]} />
    <Bake id="hop-feet" m="darksteel" make={() => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => cy(.06, .04, [HX + a * .34, .92, HZ + b * .34]))} />
    <Inst id="preform-c" make={() => preformG().clone().translate(0, .18, 0)} at={PILE} m="glass" />
    <Inst id="preform-c" make={() => preformG().clone().translate(0, .18, 0)} at={BIN} m="glass" />
    {/* 料箱與提升帶 */}
    <Bake id="bin" m="enamel" make={() => [bx([.56, .04, .5], [-5.45, .92, -2.06]), bx([.56, .26, .025], [-5.45, 1.05, -2.3]), bx([.025, .26, .5], [-5.18, 1.05, -2.06])]} />
    <Bake id="bin-front" m="alu" make={() => [bx([.56, .14, .025], [-5.45, .99, -1.82])]} />
    <Box a={[eLen, .05, .36]} p={mid} r={[0, 0, eAng]} m="rubber" />
    <Bake id="elev-rail" m="alu" make={() => [-.2, .2].map(q => rb([eLen + .1, .12, .035], [0, 0, q], .012).rotateZ(eAng).translate(mid[0], mid[1], mid[2]))} />
    <Bake id="elev-end" m="steel" make={() => [cy(.07, .44, E0, 'z'), cy(.07, .44, E1, 'z'), cy(.09, .14, [E1[0], E1[1], E1[2] - .3], 'z'), rod([-6.05, .9, -2.3], [-6.05, 1.98, -2.26], .025), rod([-6.05, .9, -1.82], [-6.05, 1.98, -1.84], .025)]} />
    <Live id="cleat" make={() => new THREE.BoxGeometry(.028, .05, .32)} m="enamelDark" n={12} set={(i, o) => { const u = ((i + clock.phase / .2) / 12) % 1; o.position.set(E0[0] + (E1[0] - E0[0]) * u - Math.sin(eAng) * .045, E0[1] + (E1[1] - E0[1]) * u - Math.cos(eAng) * -.045, E0[2] + (E1[2] - E0[2]) * u); o.rotation.z = eAng }} />
    {/* 斜軌上排隊下滑的瓶胚 */}
    <Bake id="chute" m="chrome" make={() => [-.063, .063].map(q => pipeG(CH.map(p => [p[0] + q, p[1], p[2]] as V3), .011, .2))} />
    <Live id="chute-pre" make={() => preformG()} material={m} n={5} set={(i, o) => { chute.getPointAt((((i / 5 + clock.phase * V * .9) % 1) + 1) % 1, v); o.position.set(v.x, v.y + .092, v.z) }} />
    {/* 整列出口箱 */}
    <Box a={[.44, .72, .42]} p={[-6.4, 1.6, PZ]} m="white" bevel={.04} />
    <Bake id="unscr" m="steel" make={() => [bx([.3, .36, .3], [-6.45, 1.07, PZ]), ...rails(-6.18, -5.95)]} />
    <Box a={[.3, .03, .012]} p={[-6.4, 1.9, PZ + .217]} m="enamel" />
    <Plate lines={['PREFORM', 'FEED']} a={[.34, .2]} p={[-6.4, 1.66, PZ + .216]} />
    <Bake id="unscr-seam" m="graphite" make={() => [bx([.38, .012, .006], [-6.4, 1.48, PZ + .212]), bx([.38, .012, .006], [-6.4, 1.3, PZ + .212]), ...range(4).map(i => bx([.2, .014, .006], [-6.44, 1.34 + i * .032, PZ + .212]))]} shadow={false} />
    <Bake id="unscr-knob" m="chrome" make={() => [rb([.022, .14, .03], [-6.24, 1.4, PZ + .228], .008), ...[[-.19, 1.92], [.19, 1.92], [-.19, 1.28], [.19, 1.28]].map(([a, y]) => cy(.012, .012, [-6.4 + a, y, PZ + .213], 'z', 6))]} shadow={false} />
  </Part>
}

/* ---------- 紅外線加熱爐 ---------- */
const OX0 = -5.94, OX1 = -4.86, OXC = (OX0 + OX1) / 2
function gearG() {
  const s = new THREE.Shape(range(20).map(i => { const r = i % 2 ? .056 : .042, a = i / 20 * TAU; return new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)) }))
  return [new THREE.ExtrudeGeometry(s, { depth: .034, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, .075, 0), cy(.028, .12, [0, .02, 0]), cy(.012, .02, [.032, .118, 0])]
}
function Oven() {
  const W = OX1 - OX0
  return <Part id="heating-oven" explode={EX['heating-oven']} label={[OXC, 2.5, PZ]} view={[.12, .38, 1]} dist={3.6}>
    <Box a={[W, 1.2, .07]} p={[OXC, 1.5, PZ - .42]} m="white" bevel={.02} />
    <Box a={[W - .06, .98, .012]} p={[OXC, 1.46, PZ - .378]} m="chrome" />
    {[OX0, OX1].map((x, i) => <group key={x}>
      <Bake id={'ov-end' + i} m="white" make={() => [bx([.07, .34, .8], [x, 1.07, PZ]), bx([.07, .22, .8], [x, 1.99, PZ]), bx([.07, .64, .26], [x, 1.56, PZ - .27])]} />
    </group>)}
    <Cut at={[OXC, 1.5, PZ + .1]} reach={1}>
      <Box a={[W + .07, 1.2, .07]} p={[OXC, 1.5, PZ + .42]} m="white" bevel={.02} />
      <Box a={[W + .07, .09, .91]} p={[OXC, 2.145, PZ]} m="white" bevel={.02} />
      {[OX0, OX1].map(x => <Box key={x} a={[.07, .64, .26]} p={[x, 1.56, PZ + .27]} m="white" />)}
      <Box a={[.66, .3, .02]} p={[OXC, 1.52, PZ + .462]} m="amberglass" />
      <Box a={[.72, .024, .02]} p={[OXC, 1.69, PZ + .465]} m="chrome" /><Box a={[.72, .024, .02]} p={[OXC, 1.35, PZ + .465]} m="chrome" />
    </Cut>
    {/* 紅外線燈管：背側一排排，另一側靠反射板 */}
    <Bake id="ir-glow" m="laser" shadow={false} make={() => [...range(6).map(k => cy(.0085, W - .1, [OXC, 1.31 + k * .065, PZ - .27], 'x', 8)), ...[-.09, .09].map(q => cy(.0085, W - .1, [OXC, 1.22, PZ + q], 'x', 8))]} />
    <Bake id="ir-tube" m="amberglass" shadow={false} make={() => [...range(6).map(k => cy(.023, W - .12, [OXC, 1.31 + k * .065, PZ - .27], 'x', 12)), ...[-.09, .09].map(q => cy(.023, W - .12, [OXC, 1.22, PZ + q], 'x', 12))]} />
    <Bake id="ir-end" m="shell" make={() => [OXC - W / 2 + .06, OXC + W / 2 - .06].flatMap(x => [...range(6).map(k => bx([.05, .045, .08], [x, 1.31 + k * .065, PZ - .28])), bx([.05, .05, .28], [x, 1.19, PZ])])} />
    <Bake id="ov-rail" m="chrome" make={() => rails(OX0, OX1)} />
    <Bake id="ov-track" m="darksteel" make={() => [bx([W, .05, .13], [OXC, MY + .205, PZ]), ...[OXC - .4, OXC, OXC + .4].map(x => bx([.04, .17, .05], [x, MY + .31, PZ]))]} />
    {/* 芯軸：插進瓶口帶著瓶胚自轉 */}
    <Live id="mandrel" make={() => merged(gearG())} m="steel" n={5} set={(i, o) => {
      const x = START[0] + clock.phase % P + i * P                 // 和瓶胚同一個相位
      if (x < OX0 + .04 || x > OX1 - .04) return false
      o.position.set(x, MY, PZ); o.rotation.y = x * 14
    }} />
    <Box a={[.52, .12, .46]} p={[OXC, 2.25, PZ - .1]} m="enamel" bevel={.03} />
    <Cyl a={[.17, .17, .05]} p={[OXC, 2.33, PZ - .1]} m="graphite" />
    <Spin speed={6} p={[OXC, 2.365, PZ - .1]}>{[0, 1, 2].map(k => <Box key={k} a={[.3, .012, .045]} r={[0, k * Math.PI / 3, 0]} m="alu" />)}</Spin>
    <Bake id="ov-grille" m="chrome" make={() => [torus(.17, .012, [OXC, 2.385, PZ - .1]), torus(.09, .007, [OXC, 2.385, PZ - .1]), bx([.34, .008, .012], [OXC, 2.39, PZ - .1]), bx([.012, .008, .34], [OXC, 2.39, PZ - .1])]} />
    <Plate lines={['IR HEATER']} a={[.46, .09]} p={[OXC, 2.0, PZ - .383]} />
    <Many a={[.02, .006, .55]} at={range(5).map(i => [OXC + .34 + i * .04, 2.192, PZ - .1] as V3)} m="graphite" />
  </Part>
}

/* ---------- 拉伸吹瓶輪 ---------- */
/** 半邊模：局部 +x 朝外；中間挖出瓶身形狀的半圓腔 */
const CAVITY: [number, number, number][] = [[.95, 1.33, .129], [1.33, 1.39, .122], [1.39, 1.45, .108], [1.45, 1.51, .09], [1.51, 1.565, .074]]
const arcPts = (r: number) => range(13).map(i => { const a = Math.PI / 2 - i / 12 * Math.PI; return [r * Math.cos(a), r * Math.sin(a)] as [number, number] })
const moldHalf = () => CAVITY.map(([y0, y1, r]) => slabG([[0, -.135], [.155, -.135], [.155, .135], [0, .135], ...arcPts(r + .006)], y1 - y0, (y0 + y1) / 2))
const moldLiner = () => CAVITY.map(([y0, y1, r]) => slabG([...arcPts(r + .006).reverse(), ...arcPts(r)], y1 - y0 - .004, (y0 + y1) / 2))
const moldBack = () => [rb([.022, .42, .09], [.166, 1.25, 0], .008), cy(.022, .28, [.02, .955, 0], 'z'), ...[-.09, .09].flatMap(z => [cy(.018, .03, [.163, 1.08, z], 'x'), cy(.018, .03, [.163, 1.42, z], 'x')])]
const q0 = new THREE.Quaternion(), qa = new THREE.Quaternion(), YA = new THREE.Vector3(0, 1, 0), ZA = new THREE.Vector3(0, 0, 1)
/** side＝1 外側半模、-1 內側半模 */
function placeMold(side: 1 | -1) {
  return (j: number, o: THREE.Object3D) => {
    const s = slot('blow', j), deg = Math.atan2(Math.sin(s.a), Math.cos(s.a)) * 180 / Math.PI
    const open = Math.max(win(deg, -135, -78, 18), win(deg, -38, 132, 22))
    const tilt = -side * open * .28, out = side * (.004 + open * .085), c = Math.cos(tilt), sn = Math.sin(tilt)
    const lx = out + .95 * sn, ly = .95 * (1 - c)          // 繞底部樞軸傾開
    o.position.set(s.x + Math.cos(s.a) * lx, ly, s.z + Math.sin(s.a) * lx)
    o.quaternion.copy(q0.setFromAxisAngle(YA, -s.a)).multiply(qa.setFromAxisAngle(ZA, tilt))
    if (side < 0) o.quaternion.multiply(q0.setFromAxisAngle(YA, Math.PI))
  }
}
/** 拉伸桿下端高度 */
function rodTip(j: number) {
  const s = slot('blow', j), on = s.u <= 1 ? smooth(.08, .19, s.u) * (1 - smooth(.72, .84, s.u)) : 0
  const L = LP + (LB - LP) * smooth(.2, .7, s.u)
  return { s, y: 1.9 + (MY - L + .03 - 1.9) * on }
}
function BlowMold() {
  const R = BL.R, n = BL.n, cx = BL.x, cz = BL.z
  return <Part id="blow-mold" explode={EX['blow-mold']} label={[cx, 3.35, cz]} view={[1, .42, .3]} dist={3.9}>
    <Bake id="bl-col" m="steel" make={() => [cy(.11, 2.16, [cx, 1.98, cz], 'y', 24), cy(.22, .1, [cx, .95, cz], 'y', 32), cy(.17, .08, [cx, 3.09, cz], 'y', 32), ...range(3).map(i => rod([cx, 3.1, cz], [cx + Math.cos(i * TAU / 3 + .5) * R, 3.1, cz + Math.sin(i * TAU / 3 + .5) * R], .022))]} />
    <Bake id="bl-cam" m="darksteel" make={() => [torus(R, .032, [cx, 3.1, cz])]} />
    <Turret id="blow">
      <Bake id="bl-carrier" m="enamel" make={() => [slabG(circle(1.02, 72), .05, .922, [circle(.3, 36, 0, 0, true)])]} />
      <Bake id="bl-carrier2" m="enamelDark" make={() => [torus(1.02, .016, [0, .922, 0]), ...range(n).map(i => bx([.22, .014, .05], [R - .29, .953, 0]).rotateY(-i * TAU / n - TAU / n / 2))]} />
      <Bake id="bl-guide" m="alu" make={() => [slabG(circle(R + .065, 64), .045, 1.9, [circle(R - .065, 64, 0, 0, true)]), ...range(6).map(i => bx([R - .12, .035, .05], [(R + .02) / 2, 1.9, 0]).rotateY(-i * TAU / 6 - .26)), cy(.18, .12, [0, 1.9, 0])]} />
      <Bake id="bl-bush" m="darksteel" make={() => range(n).map(i => cy(.032, .1, [R, 1.9, 0], 'y', 12).rotateY(-i * TAU / n))} />
      <Bake id="bl-air" m="blue" make={() => [torus(.3, .04, [0, 2.3, 0]), ...range(n).map(i => pipeG([[.3, 2.3, 0], [.56, 2.5, 0], [.68, 2.24, 0], [R - .06, 2.05, 0], [R - .06, 1.93, 0]], .012, .12).rotateY(-i * TAU / n))]} />
    </Turret>
    <Live id="mold-o" make={() => merged(moldHalf())} m="alu" n={n} set={placeMold(1)} shadow />
    <Live id="mold-i" make={() => merged(moldHalf())} m="alu" n={n} set={placeMold(-1)} shadow />
    <Live id="mold-ol" make={() => merged(moldLiner())} m="anod" n={n} set={placeMold(1)} />
    <Live id="mold-il" make={() => merged(moldLiner())} m="anod" n={n} set={placeMold(-1)} />
    <Live id="mold-ob" make={() => merged(moldBack())} m="enamelDark" n={n} set={placeMold(1)} />
    <Live id="mold-ib" make={() => merged(moldBack())} m="enamelDark" n={n} set={placeMold(-1)} />
    <Live id="srod" make={() => merged([cy(.013, 1.05, [0, .525, 0]), cy(.022, .03, [0, .012, 0])])} m="chrome" n={n} set={(j, o) => { const r = rodTip(j); o.position.set(r.s.x, r.y, r.s.z) }} />
    <Live id="shead" make={() => merged([rb([.17, .09, .09], [.045, 1.06, 0], .015), cy(.035, .08, [0, 1.13, 0])])} m="anod" n={n} set={(j, o) => { const r = rodTip(j); o.position.set(r.s.x, r.y, r.s.z); o.rotation.y = -r.s.a }} />
    <Bake id="bl-rail" m="chrome" make={() => rails(OX1, BL.x - .15)} />
    <Bake id="bl-railpost" m="steel" make={() => [-4.7].flatMap(x => [rod([x, .9, PZ - .3], [x, MY - .09, PZ - .3], .022), rod([x, MY - .09, PZ - .3], [x, MY - .09, PZ - .063], .012), rod([x, MY - .09, PZ + .063], [x, MY + .09, PZ + .063], .01), rod([x, MY + .09, PZ + .063], [x, MY + .09, PZ - .3], .01), rod([x, MY - .09, PZ - .3], [x, MY + .09, PZ - .3], .022)])} />
  </Part>
}

/* ---------- 星輪（節圓上開槽，槽正好抱住瓶子） ---------- */
function Star({ id, both = true }: { id: string; both?: boolean }) {
  const w = wheel(id), R = w.R
  return <>
    <Bake id={id + '-col'} m="steel" make={() => [cy(.075, both ? .78 : .76, [w.x, both ? 1.29 : 1.28, w.z], 'y', 20), cy(.17, .06, [w.x, .93, w.z], 'y', 24)]} />
    <Turret id={id}>
      <Bake id={id + '-plate'} m="enamel" make={() => [slabG(starPts(R, R + .045, w.n, .053), .03, 1.63, range(w.n).map(i => { const a = (i + .5) * TAU / w.n; return circle(.065, 16, Math.cos(a) * R * .56, Math.sin(a) * R * .56, true) })), ...(both ? [slabG(starPts(R, R + .04, w.n, .129), .04, 1.15, range(w.n).map(i => { const a = (i + .5) * TAU / w.n; return circle(.06, 16, Math.cos(a) * R * .48, Math.sin(a) * R * .48, true) }))] : [])]} />
      <Bake id={id + '-hub'} m="chrome" make={() => [cy(.13, .05, [0, 1.665, 0], 'y', 24), ...(both ? [cy(.14, .06, [0, 1.2, 0], 'y', 24)] : []), ...range(5).map(i => cy(.014, .02, [.095 * Math.cos(i * TAU / 5), 1.7, .095 * Math.sin(i * TAU / 5)]))]} />
    </Turret>
  </>
}
/** 沖洗、殺菌、旋蓋輪的夾頸盤 */
const grip = (R: number, n: number, inner: number) => [slabG(starPts(R, R + .045, n, .072), .028, 1.585, range(n).map(i => { const a = (i + .5) * TAU / n, r = (R + inner) / 2; return circle(Math.min(.09, (R - inner) * .34), 18, Math.cos(a) * r, Math.sin(a) * r, true) }))]
/** 噴嘴的伸出程度：只有瓶子在下方時伸到節圓上，交接處縮回，不和鄰輪相撞 */
const reach = (u: number) => u <= 1 ? smooth(.02, .12, u) * (1 - smooth(.88, .98, u)) : 0

/* ---------- 過氧化氫殺菌站 ---------- */
function Sterilizer() {
  const { x, z, R, n } = ST, mist = useOwn('mist', misty)
  const noz = (j: number) => { const s = slot('sterilize', j), k = reach(s.u), r = R - .22 * (1 - k); return { s, k, r, x: x + Math.cos(s.a) * r, z: z + Math.sin(s.a) * r, y: 1.79 + (1 - k) * .14 } }
  return <Part id="bottle-sterilizer" explode={EX['bottle-sterilizer']} label={[x, 3.0, z]} view={[.05, .5, 1]} dist={4.9}>
    <Star id="star1" both={false} />
    <Bake id="st-col" m="steel" make={() => [cy(.1, 1.45, [x, 1.62, z], 'y', 24), cy(.2, .07, [x, .93, z], 'y', 32), ...range(3).map(i => rod([x, 2.44, z], [x + Math.cos(i * TAU / 3 + 1) * .36, 2.44, z + Math.sin(i * TAU / 3 + 1) * .36], .016))]} />
    <Turret id="sterilize">
      <Bake id="st-grip" m="alu" make={() => grip(R, n, .14)} />
      <Bake id="st-hub" m="enamel" make={() => [cy(.33, .07, [0, 2.2, 0], 'y', 40), cy(.16, .09, [0, 1.6, 0], 'y', 24)]} />
      <Bake id="st-bolts" m="chrome" make={() => range(n).map(i => cy(.018, .02, [.27, 2.245, 0]).rotateY(-i * TAU / n))} />
    </Turret>
    <Live id="st-arm" make={() => new THREE.BoxGeometry(1, .045, .05).translate(.5, 0, 0)} m="alu" n={n} set={(j, o) => { const q = noz(j); o.position.set(x + Math.cos(q.s.a) * .28, 2.2, z + Math.sin(q.s.a) * .28); o.rotation.y = -q.s.a; o.scale.x = q.r - .28 }} />
    <Live id="st-noz" make={() => merged([cy(.015, .36, [0, .23, 0]), cy(.036, .06, [0, .42, 0]), cy(.03, .06, [0, .035, 0], 'y', 16, .012)])} m="chrome" n={n} set={(j, o) => { const q = noz(j); o.position.set(q.x, q.y, q.z) }} />
    <Live id="st-mist" make={() => new THREE.ConeGeometry(.075, .2, 14, 1, true).translate(0, -.1, 0)} material={mist} n={n} set={(j, o) => { const q = noz(j); if (q.k < .9) return false; o.position.set(q.x, q.y, q.z); const p = 1 + Math.sin(clock.phase * 26 + j) * .08; o.scale.set(p, p, p) }} />
    {/* 蒸發器：把過氧化氫加熱成蒸氣，經中央立柱分到各噴嘴 */}
    <Turn pts={[[0, 2.42], [.19, 2.42], [.23, 2.48], [.23, 2.86], [.19, 2.93], [0, 2.93]]} p={[x, 0, z]} m="white" />
    <Bake id="st-man" m="copper" make={() => [torus(.36, .026, [x, 2.44, z]), ...range(n).map(i => rod([x + Math.cos(i * TAU / n) * .36, 2.44, z + Math.sin(i * TAU / n) * .36], [x + Math.cos(i * TAU / n) * .3, 2.24, z + Math.sin(i * TAU / n) * .3], .009, 6))]} />
    <Bake id="st-band" m="darksteel" make={() => [torus(.232, .014, [x, 2.52, z]), torus(.232, .014, [x, 2.82, z]), cy(.06, .09, [x, 2.96, z])]} />
    <Plate lines={['H₂O₂ VAPOR']} a={[.3, .1]} p={[x, 2.68, z + .236]} />
    <Box a={[.54, .8, .3]} p={[-2.36, 1.3, -1.02]} m="white" bevel={.03} />
    <Box a={[.3, .16, .015]} p={[-2.36, 1.5, -.862]} m="graphite" /><Box a={[.2, .07, .01]} p={[-2.36, 1.51, -.852]} m="cyan" shadow={false} />
    <Plate lines={['H₂O₂ SUPPLY']} a={[.4, .09]} p={[-2.36, 1.18, -.868]} />
    <Bake id="st-pipe" m="steel" make={() => [pipeG([[-2.36, 1.7, -1.02], [-2.36, 3.02, -1.02], [x, 3.02, -1.02], [x, 3.02, z], [x, 2.96, z]], .034, .1), cy(.052, .05, [-2.36, 1.72, -1.02]), cy(.05, .05, [-2.36, 2.3, -1.02])]} />
  </Part>
}

/* ---------- 無菌水沖洗輪 ---------- */
function Rinser() {
  const { x, z, R, n } = RI, water = useOwn('jet', jet)
  const noz = (j: number) => { const s = slot('rinse', j), k = reach(s.u), dip = s.u <= 1 ? smooth(.15, .25, s.u) * (1 - smooth(.74, .86, s.u)) : 0, r = R - .22 * (1 - k); return { s, k, dip, r, x: x + Math.cos(s.a) * r, z: z + Math.sin(s.a) * r, y: 1.82 + (1 - k) * .1 - dip * .38 } }
  return <Part id="sterile-rinser" explode={EX['sterile-rinser']} label={[x, 2.95, z]} view={[.1, .55, 1]} dist={3.9}>
    <Bake id="ri-col" m="steel" make={() => [cy(.1, 1.45, [x, 1.62, z], 'y', 24), cy(.2, .07, [x, .93, z], 'y', 32), cy(.14, .16, [x, 2.43, z], 'y', 28), cy(.17, .03, [x, 2.36, z], 'y', 28), cy(.17, .03, [x, 2.5, z], 'y', 28)]} />
    {/* 排水盤 */}
    <Turn pts={[[R - .2, .9], [R + .2, .9], [R + .2, .945], [R + .175, .945], [R + .175, .915], [R - .175, .915], [R - .175, .945], [R - .2, .945]]} p={[x, 0, z]} m="steel" seg={72} />
    <Bake id="ri-drain" m="darksteel" make={() => [cy(.07, .025, [x + .12, .925, z + R]), ...range(4).map(i => bx([.13, .008, .01], [x + .12, .94, z + R - .045 + i * .03]))]} />
    <Turret id="rinse">
      <Bake id="ri-grip" m="alu" make={() => grip(R, n, .14)} />
      <Bake id="ri-hub" m="blue" make={() => [cy(.33, .07, [0, 2.25, 0], 'y', 40)]} />
      <Bake id="ri-hub2" m="enamel" make={() => [cy(.16, .09, [0, 1.6, 0], 'y', 24)]} />
      <Bake id="ri-hose" m="chrome" make={() => range(n).map(i => pipeG([[.06, 2.5, 0], [.06, 2.58, 0], [.24, 2.56, 0], [.26, 2.29, 0]], .014, .08).rotateY(-i * TAU / n))} />
    </Turret>
    <Live id="ri-arm" make={() => new THREE.BoxGeometry(1, .045, .05).translate(.5, 0, 0)} m="alu" n={n} set={(j, o) => { const q = noz(j); o.position.set(x + Math.cos(q.s.a) * .28, 2.25, z + Math.sin(q.s.a) * .28); o.rotation.y = -q.s.a; o.scale.x = q.r - .28 }} />
    <Live id="ri-sleeve" make={() => cy(.03, .16, [0, 2.2, 0])} m="darksteel" n={n} set={(j, o) => { const q = noz(j); o.position.set(q.x, 0, q.z) }} />
    <Live id="ri-lance" make={() => merged([cy(.012, .66, [0, .33, 0]), cy(.024, .045, [0, .022, 0])])} m="chrome" n={n} set={(j, o) => { const q = noz(j); o.position.set(q.x, q.y, q.z) }} />
    <Live id="ri-jet" make={() => new THREE.ConeGeometry(.095, .34, 14, 1, true).translate(0, -.17, 0)} material={water} n={n} set={(j, o) => { const q = noz(j); if (q.dip < .92) return false; o.position.set(q.x, q.y, q.z); o.rotation.y = clock.phase * 14 + j }} />
    {/* 無菌水過濾器 */}
    {[-.82, -.4].map((fx, i) => <group key={fx} position={[fx, 0, -.93]}>
      <Turn pts={[[0, 1.05], [.13, 1.1], [.15, 1.16], [.15, 1.92], [.12, 2.0], [0, 2.02]]} m="steel" />
      <Turn pts={disc(.175, .05)} p={[0, 1.2, 0]} m="darksteel" /><Turn pts={disc(.175, .05)} p={[0, 1.84, 0]} m="darksteel" />
      <Cyl a={[.03, .03, .18]} p={[0, .97, 0]} m="steel" /><Plate lines={[i ? 'STERILE H₂O' : 'WATER FILTER']} a={[.2, .07]} p={[0, 1.55, .156]} />
    </group>)}
    <Bake id="ri-pipe" m="blue" make={() => [pipeG([[-.82, 2.0, -.93], [-.82, 2.14, -.93], [-.4, 2.14, -.93], [-.4, 2.0, -.93]], .03, .06), pipeG([[-.4, 2.14, -.93], [-.4, 2.68, -.93], [x, 2.68, -.93], [x, 2.68, z], [x, 2.5, z]], .032, .1)]} />
  </Part>
}

/* ---------- 充填閥轉盤 ---------- */
const valveG = () => merged([spun([[0, 1.9], [.038, 1.9], [.055, 1.94], [.055, 2.1], [.04, 2.13], [.04, 2.17], [0, 2.17]], [0, 0, 0], 16), cy(.064, .03, [0, 2.0, 0], 'y', 16)])
function Filling() {
  const { x, z, R, n } = FI
  const at = (j: number) => { const s = slot('fill', j), down = s.u <= 1 ? smooth(.03, .1, s.u) * (1 - smooth(.86, .93, s.u)) : 0; return { s, down, tip: 1.86 - down * .12 } }
  const stream = useOwn('stream', amberFill)
  return <Part id="filling-carousel" explode={EX['filling-carousel']} label={[x + .75, 2.95, z + .55]} view={[.12, .55, 1]} dist={5.6}>
    <Star id="star2" />
    <Bake id="fi-col" m="steel" make={() => [cy(.19, 1.9, [x, 1.85, z], 'y', 28), cy(.34, .1, [x, .95, z], 'y', 40), cy(.25, .06, [x, 2.66, z], 'y', 32)]} />
    <Turn pts={[[0, 2.69], [.17, 2.69], [.17, 2.83], [.11, 2.86], [.11, 2.92], [0, 2.92]]} p={[x, 0, z]} m="turned" />
    <Bake id="fi-rj" m="darksteel" make={() => [torus(.172, .018, [x, 2.72, z]), torus(.172, .018, [x, 2.81, z]), cy(.085, .05, [x, 2.93, z])]} />
    <Turret id="fill">
      <Bake id="fi-deck" m="enamel" make={() => [slabG(circle(R - .15, 88), .045, .922, [circle(.36, 36, 0, 0, true)])]} />
      <Bake id="fi-ped" m="steel" make={() => range(n).flatMap(i => [cy(.115, .024, [R, .936, 0], 'y', 18), bx([.14, .02, .08], [R - .13, .933, 0])].map(g => g.rotateY(-i * TAU / n)))} />
      <Bake id="fi-grip" m="alu" make={() => [slabG(starPts(R, R + .045, n, .072), .028, 1.585, [circle(R - .2, 88, 0, 0, true)]), ...range(8).map(i => bx([R - .34, .024, .06], [(R - .02) / 2, 1.585, 0]).rotateY(-i * TAU / 8 + .1))]} />
      <Bake id="fi-spoke" m="enamelDark" make={() => [cy(.3, .12, [0, 1.585, 0]), cy(.3, .12, [0, 2.5, 0]), ...range(6).map(i => bx([.4, .05, .07], [.44, 2.5, 0]).rotateY(-i * TAU / 6))]} />
      <Bake id="fi-valve" m="turned" make={() => range(n).map(i => valveG().translate(R, 0, 0).rotateY(-i * TAU / n))} />
      <Bake id="fi-act" m="graphite" make={() => range(n).map(i => cy(.035, .05, [R, 2.195, 0], 'y', 12).rotateY(-i * TAU / n))} />
      <Bake id="fi-feed" m="steel" make={() => range(n).map(i => pipeG([[.99, 2.34, 0], [1.22, 2.34, 0], [R - .09, 2.08, 0], [R - .03, 2.08, 0]], .02, .12).rotateY(-i * TAU / n))} />
      <Bake id="fi-union" m="chrome" make={() => range(n).flatMap(i => [cy(.032, .045, [1.04, 2.34, 0], 'x', 8), cy(.03, .04, [R - .07, 2.08, 0], 'x', 8)].map(g => g.rotateY(-i * TAU / n)))} />
      <Bake id="fi-lid" m="chrome" make={() => range(12).map(i => cy(.016, .02, [1.0, 2.605, 0]).rotateY(-i * TAU / 12))} />
    </Turret>
    {/* 環形儲液槽：剖開看得到茶液 */}
    <Cut at={[x, 2.45, z + .3]}>
      <Turn pts={tube(1.02, .985, .3)} p={[x, 2.43, z]} m="steel" seg={88} /><Turn pts={tube(.66, .625, .3)} p={[x, 2.43, z]} m="steel" seg={88} />
      <Turn pts={tube(1.05, .6, .035)} p={[x, 2.578, z]} m="alu" seg={88} />
    </Cut>
    <Turn pts={tube(1.05, .6, .035)} p={[x, 2.265, z]} m="alu" seg={88} />
    <Whole><Turn pts={tube(.978, .667, .17)} p={[x, 2.37, z]} m="amberglass" seg={88} /></Whole>
    <Bake id="fi-tea" m="brass" make={() => [slabG(circle(.975, 88), .004, 2.41, [circle(.67, 88, 0, 0, true)])].map(g => g.translate(x, 0, z))} shadow={false} />
    <Live id="fi-stem" make={() => merged([cy(.017, .2, [0, .1, 0]), cy(.03, .025, [0, .012, 0], 'y', 16, .02)])} m="chrome" n={n} set={(j, o) => { const q = at(j); o.position.set(q.s.x, q.tip, q.s.z) }} />
    <Live id="fi-stream" make={() => cy(1, 1, [0, -.5, 0], 'y', 8)} material={stream} n={n} set={(j, o) => {
      const q = at(j), f = clamp((q.s.u - .1) / .76); if (q.s.u > 1 || f <= .001 || f >= .999) return false
      o.position.set(q.s.x, q.tip, q.s.z); o.scale.set(.011, q.tip - liquidY(f), .011)
    }} />
  </Part>
}

/* ---------- 瓶蓋殺菌與旋蓋 ---------- */
const PICK = CA.a0 + CA.dir * (TAU - .7)
const pickP: V3 = [CA.x + Math.cos(PICK) * CA.R, MY + .146, CA.z + Math.sin(PICK) * CA.R]
const BOWL: V3 = [4.86, 2.3, -.72]
const CHUTE: V3[] = [[BOWL[0] - .1, 2.24, BOWL[2] + .34], [4.52, 2.08, -.18], [pickP[0] + .012, pickP[1], pickP[2] - .06], pickP]
function Capper() {
  const { x, z, R, n } = CA
  const chute = useMemo(() => path(CHUTE, .12), []), v = useMemo(() => new THREE.Vector3(), [])
  const head = (j: number) => {
    const s = slot('cap', j), down = s.u <= 1 ? smooth(.16, CAP_AT, s.u) * (1 - smooth(.6, .76, s.u)) : 0
    return { s, y: MY + .006 + .14 * (1 - down), held: s.t >= TAU - .7 || s.u < CAP_AT }
  }
  const pile = useMemo(() => range(46).map(i => { const a = noise(i, 21) * TAU, r = Math.sqrt(noise(i, 22)) * .27; return [[BOWL[0] + Math.cos(a) * r, 2.21 + noise(i, 23) * .1, BOWL[2] + Math.sin(a) * r], [noise(i, 24) * 2 - 1, 0, noise(i, 25) * 2 - 1]] as [V3, V3] }), [])
  const mid = useMemo(() => chute.getPointAt(.48), [chute])
  return <Part id="capper" explode={EX.capper} label={[x + .2, 3.0, z]} view={[.3, .5, 1]} dist={4.4}>
    <Star id="star3" />
    <Bake id="ca-col" m="steel" make={() => [cy(.1, 1.75, [x, 1.77, z], 'y', 24), cy(.22, .08, [x, .94, z], 'y', 32), cy(.19, .06, [x, 2.66, z], 'y', 32)]} />
    <Turret id="cap">
      <Bake id="ca-deck" m="enamel" make={() => [slabG(circle(R - .15, 56), .045, .922)]} />
      <Bake id="ca-ped" m="steel" make={() => range(n).flatMap(i => [cy(.115, .024, [R, .936, 0], 'y', 18), bx([.14, .02, .08], [R - .13, .933, 0])].map(g => g.rotateY(-i * TAU / n)))} />
      <Bake id="ca-grip" m="alu" make={() => grip(R, n, .14)} />
      <Bake id="ca-guide" m="enamel" make={() => [slabG(circle(R + .075, 64), .06, 2.26, [circle(R - .075, 64, 0, 0, true)]), ...range(n).map(i => bx([R - .1, .035, .05], [R / 2, 2.26, 0]).rotateY(-i * TAU / n - TAU / n / 2)), cy(.16, .08, [0, 2.26, 0], 'y', 24), cy(.16, .09, [0, 1.6, 0], 'y', 24)]} />
      <Bake id="ca-top" m="darksteel" make={() => [cy(.3, .08, [0, 2.56, 0], 'y', 36), ...range(n).map(i => bx([R - .26, .03, .045], [(R + .2) / 2, 2.56, 0]).rotateY(-i * TAU / n - TAU / n / 2))]} />
    </Turret>
    {/* 旋蓋頭：夾蓋、下降、旋緊、抬起 */}
    <Live id="ca-shaft" make={() => merged([cy(.022, .62, [0, .4, 0]), cy(.045, .1, [0, .52, 0], 'y', 8)])} m="chrome" n={n} set={(j, o) => { const q = head(j); o.position.set(q.s.x, q.y + .023, q.s.z); o.rotation.y = q.s.t * 9 }} />
    <Live id="ca-chuck" make={() => merged([cy(.072, .085, [0, .048, 0], 'y', 10), cy(.085, .025, [0, .1, 0], 'y', 24)])} m="anod" n={n} set={(j, o) => { const q = head(j); o.position.set(q.s.x, q.y + .023, q.s.z); o.rotation.y = q.s.t * 9 }} />
    <Live id="ca-held" make={capG} m="white" n={n} set={(j, o) => { const q = head(j); if (!q.held) return false; o.position.set(q.s.x, q.y, q.s.z) }} />
    {/* 理蓋盤、下蓋滑道與紫外線／藥劑殺菌箱 */}
    <Bake id="ca-bowlpost" m="steel" make={() => [cy(.07, 1.24, [BOWL[0], 1.52, BOWL[2]]), cy(.19, .09, [BOWL[0], .945, BOWL[2]]), cy(.16, .1, [BOWL[0], 2.1, BOWL[2]])]} />
    <Cut at={[BOWL[0], 2.3, BOWL[2] + .08]} b={[0, 1, 0]}><Turn pts={[[0, 2.14], [.3, 2.14], [.36, 2.42], [.335, 2.42], [.28, 2.17], [0, 2.17]]} p={[BOWL[0], 0, BOWL[2]]} m="steel" /></Cut>
    <Inst id="cap-pile" make={capG} at={pile} m="white" />
    <Bake id="ca-chute" m="chrome" make={() => [-.062, .062].flatMap(q => [pipeG(CHUTE.map(p => [p[0] + q, p[1] - .026, p[2]] as V3), .01, .12)])} />
    <Live id="ca-slide" make={capG} m="white" n={6} set={(i, o) => { chute.getPointAt((((i / 6 + clock.phase * V * 1.6) % 1) + 1) % 1, v); o.position.copy(v) }} />
    <group position={[mid.x, mid.y + .02, mid.z]} rotation={[0, .25, 0]}>
      <Bake id="ca-uvbox" m="white" make={() => [bx([.04, .24, .24], [-.13, .02, 0]), bx([.3, .035, .24], [0, .155, 0]), bx([.04, .24, .24], [.13, .02, 0])]} />
      <Cyl a={[.02, .02, .22]} axis="x" p={[0, .1, 0]} m="copper" /><Many shape="cyl" a={[.007, .011, .03]} at={[-.08, -.04, 0, .04, .08].map(x => [x, .072, 0] as V3)} m="chrome" />
    </group>
    <Bake id="ca-uvpost" m="steel" make={() => [rod([4.82, .9, -.16], [4.82, mid.y + .17, -.16], .022), rod([4.82, mid.y + .17, -.16], [mid.x + .1, mid.y + .17, mid.z], .016)]} />
    <Plate lines={['CAP H₂O₂ VAPOR']} a={[.34, .07]} p={[mid.x + .03, mid.y + .24, mid.z + .09]} />
    {/* 出口輸送帶與護欄 */}
    <Bake id="ex-frame" m="alu" make={() => [bx([1.82, .09, .04], [5.62, .89, 1.405]), bx([1.82, .09, .04], [5.62, .89, 1.715])]} />
    <Bake id="ex-belt" m="graphite" make={() => [bx([1.8, .02, .25], [5.62, .925, 1.56])]} />
    <Live id="ex-slat" make={() => new THREE.BoxGeometry(.085, .01, .26)} m="darksteel" n={16} set={(i, o) => { o.position.set(4.76 + ((i * .11 + clock.phase) % 1.76), .94, 1.56) }} />
    <Bake id="ex-guide" m="chrome" make={() => [1.415, 1.705].flatMap(q => [rod([5.05, 1.2, q], [5.95, 1.2, q], .012), rod([5.05, 1.5, q], [5.95, 1.5, q], .012), ...[5.1, 5.75].map(a => rod([a, .93, q], [a, 1.5, q], .014))])} />
    <Box a={[.56, 1.06, .46]} p={[6.2, 1.46, 1.56]} m="white" bevel={.04} />
    <Box a={[.012, .86, .34]} p={[5.918, 1.38, 1.56]} m="graphite" />
    <Plate lines={['TO LABELER']} a={[.4, .09]} p={[6.2, 1.82, 1.793]} />
  </Part>
}

/* ---------- 超高溫殺菌熱交換器 ---------- */
const UX = -4.22, UZ = -2.88, SY = [1.45, 2.75], SL = 1.96
const HEX: [number, number][] = [[0, 0], [.17, 0], [-.17, 0], [.085, .148], [-.085, .148], [.085, -.148], [-.085, -.148]]
const bundle: Run[] = SY.flatMap((y, i) => HEX.map(([dz, dy]) => ({ pts: [[UX - SL / 2, y + dy, UZ + dz], [UX + SL / 2, y + dy, UZ + dz]] as V3[], colors: i ? [HOT, '#d9731c', '#c98a24'] : [RAW, '#b39a2a', '#c98a24'] })))
const uLinks: Run[] = [
  { pts: [[-5.82, .34, UZ], [-5.55, .34, UZ], [-5.55, 1.45, UZ], [-5.34, 1.45, UZ]], colors: [RAW, RAW] },
  { pts: [[-3.1, 1.45, UZ], [-2.94, 1.45, UZ], [-2.94, 2.75, UZ], [-3.1, 2.75, UZ]], colors: ['#c98a24', '#c98a24'] },
]
function Uht() {
  return <Part id="uht-exchanger" explode={EX['uht-exchanger']} label={[UX - .3, 3.75, UZ]} view={[.15, .28, 1]} dist={6}>
    <Bake id="uht-frame" m="enamelDark" make={() => [...[-5.42, -3.02].flatMap(x => [-3.3, -2.44].map(z => bx([.08, 3.3, .08], [x, 1.73, z]))), ...[1.0, 2.1, 3.4].flatMap(y => [bx([2.48, .06, .06], [UX, y, -2.44]), bx([2.48, .06, .06], [UX, y, -3.3]), bx([.06, .06, .86], [-5.42, y, -2.87]), bx([.06, .06, .86], [-3.02, y, -2.87])]), bx([2.7, .08, 1.05], [UX, .1, -2.87])]} />
    <Bake id="uht-feet" m="darksteel" make={() => [-5.42, -3.02].flatMap(x => [-3.3, -2.44].map(z => cy(.085, .06, [x, .03, z])))} />
    {SY.map(y => <group key={y}>
      <Cut at={[UX, y, UZ + .03]} reach={1.2}>
        <Turn pts={tube(.36, .325, SL)} axis="x" p={[UX, y, UZ]} m="alu" />
        {[-SL / 2 + .03, SL / 2 - .03].map(d => <Turn key={d} pts={tube(.43, .325, .06)} axis="x" p={[UX + d, y, UZ]} m="steel" />)}
        {[-.33, .33].map(d => <Turn key={d} pts={tube(.375, .36, .035)} axis="x" p={[UX + d, y, UZ]} m="steel" />)}
        {[-1, 1].map(s => <Turn key={s} pts={[[.27, 0], [.31, 0], [.29, .11], [.2, .19], [.06, .235], [.06, .2], [.18, .16], [.26, .09]]} axis="x" r={[0, 0, -s * Math.PI / 2]} p={[UX + s * SL / 2, y, UZ]} m="steel" />)}
      </Cut>
      {[-SL / 2 + .03, SL / 2 - .03].map(d => <Turn key={d} pts={disc(.325, .03)} axis="x" p={[UX + d, y, UZ]} m="darksteel" />)}
      <Bake id={'uht-baffle' + y} m="steel" make={() => [-.55, 0, .55].map((d, i) => bx([.018, .25, .5], [UX + d, y + (i % 2 ? -.18 : .18), UZ - .05]))} />
      <Bake id={'uht-saddle' + y} m="enamel" make={() => [-.7, .7].flatMap(d => [bx([.16, .08, .66], [UX + d, y - .38, UZ]), bx([.1, .06, .88], [UX + d, y - .42, UZ])])} />
      <Bake id={'uht-bolts' + y} m="chrome" make={() => [-SL / 2 + .03, SL / 2 - .03].flatMap(d => range(14).map(i => { const a = i / 14 * TAU; return cy(.018, .09, [UX + d, y + Math.cos(a) * .395, UZ - Math.abs(Math.sin(a)) * .395], 'x', 6) }))} />
    </group>)}
    <Tea id="bundle" runs={bundle} r={.05} />
    <Tea id="uht-links" runs={uLinks} r={.045} glass={.075} />
    <Flow id="uht-f0" pts={uLinks[0].pts} r={.05} /><Flow id="uht-f1" pts={uLinks[1].pts} r={.05} />
    <Flow id="uht-t0" pts={[[UX - SL / 2, SY[0], UZ + .225], [UX + SL / 2, SY[0], UZ + .225]]} r={.028} gap={.4} />
    <Flow id="uht-t1" pts={[[UX + SL / 2, SY[1], UZ + .225], [UX - SL / 2, SY[1], UZ + .225]]} r={.028} gap={.4} />
    <Bake id="uht-nozzle" m="steel" make={() => SY.flatMap(y => [-5.34, -3.1].map(px => cy(.085, .12, [px, y, UZ], 'x')))} />
    {/* 蒸氣入口、手輪閥與冷凝水出口 */}
    <Bake id="uht-steam" m="white" make={() => [pipeG([[-3.62, 3.1, UZ], [-3.62, 3.3, UZ], [-3.62, 3.3, -3.42], [-3.62, .12, -3.42]], .06, .12), pipeG([[-4.8, 2.4, UZ], [-4.8, 2.24, UZ], [-4.8, 2.24, -3.42], [-4.8, .12, -3.42]], .042, .1)]} />
    <Bake id="uht-valve" m="steel" make={() => [cy(.095, .14, [-3.62, 2.2, -3.42]), cy(.02, .16, [-3.62, 2.2, -3.3], 'z'), cy(.09, .05, [-3.62, 3.14, UZ]), cy(.07, .05, [-4.8, 2.37, UZ])]} />
    <Bake id="uht-wheel" m="orange" make={() => [torus(.11, .016, [-3.62, 2.2, -3.21], 'z'), bx([.21, .016, .016], [-3.62, 2.2, -3.21]), bx([.016, .21, .016], [-3.62, 2.2, -3.21])]} />
    {/* 平衡桶與送料泵 */}
    <Turn pts={[[0, .5], [.08, .5], [.31, .74], [.31, 1.5], [.33, 1.5], [.33, 1.55], [0, 1.62]]} p={[-6.02, 0, -3.02]} m="steel" />
    <Bake id="bal-legs" m="steel" make={() => [...[0, 1, 2].map(i => rod([-6.02 + Math.cos(i * TAU / 3) * .26, 0, -3.02 + Math.sin(i * TAU / 3) * .26], [-6.02 + Math.cos(i * TAU / 3) * .24, .8, -3.02 + Math.sin(i * TAU / 3) * .24], .025)), pipeG([[-6.02, .5, -3.02], [-6.02, .34, -3.02], [-5.93, .34, UZ]], .045, .08)]} />
    <Turn pts={disc(.16, .12)} axis="z" p={[-5.82, .34, UZ]} m="turned" />
    <Cyl a={[.12, .12, .34]} axis="z" p={[-5.82, .34, UZ - .25]} m="enamel" />
    <Bake id="pump" m="graphite" make={() => [...range(5).map(i => torus(.124, .009, [-5.82, .34, UZ - .14 - i * .055], 'z')), bx([.28, .2, .5], [-5.82, .1, UZ - .15])]} />
    <Box a={[.66, .72, .3]} p={[-3.55, .5, -2.62]} m="white" bevel={.03} /><Box a={[.34, .22, .012]} p={[-3.55, .62, -2.464]} m="graphite" /><Box a={[.28, .16, .01]} p={[-3.55, .62, -2.455]} m="cyan" shadow={false} />
    <Plate lines={['UHT HEAT EXCHANGER']} a={[.9, .11]} p={[UX - .2, 1.0, -2.405]} />
  </Part>
}

/* ---------- 保溫管與冷卻段 ---------- */
const HY = [3.35, 3.05, 2.75, 2.45, 2.15, 1.85], HA = -2.52, HB = -1.18
const serp: V3[] = [[-2.72, 3.35, UZ], ...HY.flatMap((y, i) => { const a: V3 = [i % 2 ? HB : HA, y, UZ], b: V3 = [i % 2 ? HA : HB, y, UZ]; return i === 0 ? [b] : [a, b] }), [-2.66, 1.85, UZ], [-2.66, 1.27, UZ], [-2.45, 1.27, UZ]]
const hold: Run = { pts: serp, colors: [HOT, HOT] }
const cool: Run = { pts: [[-2.45, 1.27, UZ], [-1.0, 1.27, UZ]], colors: [HOT, '#d5761e', COOL] }
const over: Run = { pts: [[-5.34, 2.75, UZ], [-5.55, 2.75, UZ], [-5.55, 3.72, UZ], [-2.72, 3.72, UZ], [-2.72, 3.35, UZ]], colors: [HOT, HOT] }
const toFill: Run = { pts: [[-1.0, 1.27, UZ], [1.3, 1.27, UZ], [1.3, 2.99, UZ], [1.3, 2.99, .2], [FI.x, 2.99, FI.z], [FI.x, 2.92, FI.z]], colors: [COOL, COOL] }
function Holding() {
  return <Part id="holding-tube" explode={EX['holding-tube']} label={[-1.5, 3.75, UZ]} view={[.2, .25, 1]} dist={6.2}>
    <Bake id="hd-frame" m="enamelDark" make={() => [...[-2.25, -1.45].flatMap(x => [bx([.08, 3.5, .08], [x, 1.75, UZ - .2]), bx([.3, .05, .4], [x, .03, UZ - .16])]), bx([1.1, .06, .06], [-1.85, 3.52, UZ - .2])]} />
    <Bake id="hd-clamp" m="steel" make={() => [-2.25, -1.45].flatMap(x => HY.flatMap(y => [torus(.088, .014, [x, y, UZ], 'x'), bx([.035, .035, .14], [x, y, UZ - .12])]))} />
    <Tea id="hold" runs={[hold]} r={.045} glass={.075} />
    <Flow id="hd-f" pts={serp} speed={.55} r={.05} />
    <Bake id="hd-joint" m="chrome" make={() => HY.slice(0, -1).flatMap((_, i) => { const x = i % 2 ? HA + .17 : HB - .17; return [HY[i], HY[i + 1]].map(y => cy(.092, .035, [x, y, UZ], 'x', 14)) })} />
    {/* 冷卻段：套管裡通冷卻水 */}
    <Cut at={[-1.75, 1.27, UZ + .02]} reach={.6}>
      <Turn pts={tube(.19, .16, 1.12)} axis="x" p={[-1.75, 1.27, UZ]} m="alu" />
      {[-.55, .55].map(d => <Turn key={d} pts={tube(.235, .085, .05)} axis="x" p={[-1.75 + d, 1.27, UZ]} m="steel" />)}
    </Cut>
    <Tea id="cool" runs={[cool]} r={.05} glass={.078} />
    <Flow id="hd-c" pts={cool.pts} r={.055} speed={.55} />
    <Bake id="hd-water" m="blue" make={() => [pipeG([[-1.32, 1.1, UZ], [-1.32, .7, UZ], [-1.32, .7, -3.4], [-1.32, 0, -3.4]], .05, .12), pipeG([[-2.18, 1.44, UZ], [-2.18, 1.6, UZ - .08], [-2.0, 1.6, -3.4], [-2.0, 0, -3.4]], .05, .1), ...[[-1.32, 1.09], [-2.18, 1.45]].map(([x, y]) => cy(.075, .05, [x, y, UZ]))]} />
    <Bake id="hd-leg" m="steel" make={() => [-2.2, -1.3].map(x => rod([x, 0, UZ], [x, 1.08, UZ], .03))} />
    <Box a={[.22, .18, .12]} p={[-2.72, 1.56, UZ + .1]} m="white" bevel={.025} /><Box a={[.13, .08, .008]} p={[-2.72, 1.57, UZ + .164]} m="cyan" shadow={false} />
    <Plate lines={['HOLDING TUBE', 'COOLER']} a={[.54, .2]} p={[-1.85, .88, UZ + .12]} />
  </Part>
}

/** 熱交換器 → 保溫管 → 充填轉盤的產品管（跨零件，不可點） */
function Lines() {
  return <group raycast={off}>
    <Joined>
      <Tea id="over" runs={[over]} r={.045} glass={.075} /><Flow id="hd-o" pts={over.pts} r={.05} />
      <Tea id="tofill" runs={[toFill]} r={.042} glass={.07} /><Flow id="hd-t" pts={toFill.pts} r={.048} />
      <Bake id="hd-hang" m="steel" make={() => [rod([1.3, 3.02, -.9], [1.3, 3.2, -.9], .012), torus(.078, .012, [1.3, 2.99, -.9], 'z'), rod([1.3, 0, UZ - .12], [1.3, 2.6, UZ - .12], .03), bx([.05, .05, .14], [1.3, 2.6, UZ - .06])]} />
    </Joined>
  </group>
}

/* ---------- 無菌艙與高效濾網 ---------- */
const IX0 = -2.75, IX1 = 5.38, IZ0 = -1.32, IZ1 = 3.18, IY = 3.16, IZC = -.46
const PX = [IX0, -.72, 1.33, 3.36, IX1]
function pleats(x0: number, x1: number, z0: number, z1: number) {
  const n = Math.round((x1 - x0) / .1), top: THREE.Vector2[] = [], bot: THREE.Vector2[] = []
  for (let i = 0; i <= n * 2; i++) { const x = x0 + (x1 - x0) * i / (n * 2), y = i % 2 ? IY + .25 : IY + .065; top.push(new THREE.Vector2(x, y + .022)); bot.push(new THREE.Vector2(x, y - .022)) }
  return new THREE.ExtrudeGeometry(new THREE.Shape([...bot, ...top.reverse()]), { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0)
}
const pane = () => new THREE.MeshPhysicalMaterial({ color: '#bfe0e8', transparent: true, opacity: .07, roughness: .03, depthWrite: false, side: THREE.DoubleSide })
const gloveMat = () => new THREE.MeshPhysicalMaterial({ color: '#e9eeea', roughness: .6, transparent: true, opacity: .9 })
function Isolator() {
  const cut = useStage(s => s.cut), glass = useOwn('pane', pane), glove = useOwn('glove', gloveMat)
  const zf = cut ? IZC : IZ1                                   // 頂部剖開時只留後段
  const sheet = (id: string, make: () => G[]) => <mesh geometry={geo('fb-pane-' + id, () => merged(make()))} material={glass} raycast={off} renderOrder={4} />
  const ports = (z: number, dir: 1 | -1, xs: number[], id: string) => <>
    <Bake id={'glove-ring' + id} m="graphite" make={() => xs.map(x => torus(.15, .028, [x, 2.14, z], 'z'))} shadow={false} />
    <Bake id={'glove-flange' + id} m="steel" make={() => xs.flatMap(x => [torus(.185, .012, [x, 2.14, z], 'z'), ...range(8).map(i => cy(.012, .025, [x + Math.cos(i / 8 * TAU) * .185, 2.14 + Math.sin(i / 8 * TAU) * .185, z + dir * .012], 'z', 6))])} shadow={false} />
    <mesh geometry={geo('fb-glove' + id, () => merged(xs.flatMap(x => [rod([x, 2.14, z], [x + .02, 2.02, z + dir * .24], .085, 12), rod([x + .02, 2.02, z + dir * .24], [x + .04, 1.96, z + dir * .34], .05, 10), ...[-.035, 0, .035].map(q => rod([x + .04 + q, 1.96, z + dir * .34], [x + .045 + q * 1.3, 1.91, z + dir * .43], .016, 6))])))} material={glove} raycast={off} />
  </>
  return <Part id="aseptic-isolator" explode={EX['aseptic-isolator']} label={[IX1 - .9, 4.15, -.85]} view={[.28, .42, 1]} dist={13}>
    {/* 後排框柱、橫樑與中腰框 */}
    <Bake id="iso-back" m="white" make={() => [...PX.map(x => rb([.09, IY - .9, .09], [x, (IY + .9) / 2, IZ0], .02)), rb([IX1 - IX0 + .09, .09, .09], [(IX0 + IX1) / 2, IY, IZ0], .02), rb([IX1 - IX0, .06, .07], [(IX0 + IX1) / 2, .94, IZ0], .015), rb([IX1 - IX0, .05, .06], [(IX0 + IX1) / 2, 1.78, IZ0], .012)]} />
    <Bake id="iso-foot" m="enamel" make={() => PX.map(x => bx([.14, .05, .14], [x, .925, IZ0]))} shadow={false} />
    {sheet('back', () => range(4).map(i => bx([PX[i + 1] - PX[i] - .09, IY - .98, .012], [(PX[i] + PX[i + 1]) / 2, (IY + .98) / 2, IZ0])))}
    {ports(IZ0 + .01, 1, [.36, 2.0, 2.92], 'b')}
    {/* 左右側牆：留星輪與出瓶口 */}
    {([[IX0, .08, 1.36], [IX1, 1.36, 1.77]] as const).map(([x, a, b], i) => <group key={x}>
      <Bake id={'iso-side' + i} m="white" make={() => [rb([.09, IY - .9, .09], [x, (IY + .9) / 2, IZ1], .02), rb([.06, 1.02, .06], [x, 1.43, a - .03], .015), rb([.06, 1.02, .06], [x, 1.43, b + .03], .015), rb([.065, .065, b - a + .12], [x, 1.95, (a + b) / 2], .015)]} />
      <Bake id={'iso-slot' + i} m="steel" make={() => [bx([.03, .03, b - a], [x, 1.905, (a + b) / 2]), bx([.03, .97, .025], [x, 1.41, a + .01]), bx([.03, .97, .025], [x, 1.41, b - .01])]} shadow={false} />
      {sheet('side' + i, () => [bx([.012, IY - .98, a - IZ0 - .1], [x, (IY + .98) / 2, (IZ0 + a) / 2]), bx([.012, IY - .98, IZ1 - b - .1], [x, (IY + .98) / 2, (IZ1 + b) / 2]), bx([.012, IY - 2.02, b - a], [x, (IY + 1.98) / 2, (a + b) / 2])])}
    </group>)}
    <Bake id={'iso-rail' + zf} m="white" make={() => [IX0, IX1].map(x => rb([.09, .09, zf - IZ0], [x, IY, (IZ0 + zf) / 2], .02))} />
    {!cut && <>
      <Bake id="iso-front" m="white" make={() => [...PX.slice(1, -1).map(x => rb([.09, IY - .9, .09], [x, (IY + .9) / 2, IZ1], .02)), rb([IX1 - IX0 + .09, .09, .09], [(IX0 + IX1) / 2, IY, IZ1], .02), rb([IX1 - IX0, .05, .06], [(IX0 + IX1) / 2, 1.78, IZ1], .012)]} />
      <Bake id="iso-handle" m="chrome" make={() => PX.slice(0, -1).map((x, i) => rb([.03, .34, .05], [x + (PX[i + 1] - x) * .86, 2.2, IZ1 + .04], .01))} shadow={false} />
      <Bake id="iso-hinge" m="darksteel" make={() => PX.slice(0, -1).flatMap(x => [1.25, 2.75].map(y => cy(.022, .12, [x + .06, y, IZ1 + .04])))} shadow={false} />
      {sheet('front', () => range(4).map(i => bx([PX[i + 1] - PX[i] - .09, IY - .98, .012], [(PX[i] + PX[i + 1]) / 2, (IY + .98) / 2, IZ1])))}
      {ports(IZ1 - .01, -1, [-1.75, .3, 2.35, 4.37], 'f')}
      <Box a={[IX1 - IX0 + .06, .3, IZ1 - IZC]} p={[(IX0 + IX1) / 2, IY + .19, (IZC + IZ1) / 2]} m="shell" bevel={.03} />
      <Many a={[IX1 - IX0 - .2, .008, .02]} at={[.5, 1.4, 2.3].map(z => [(IX0 + IX1) / 2, IY + .345, z] as V3)} m="grey" />
      <Many a={[.02, .008, IZ1 - IZC - .2]} at={PX.slice(1, -1).map(x => [x, IY + .345, (IZC + IZ1) / 2] as V3)} m="grey" />
    </>}
    {/* 高效濾網：框、皺褶濾材、均流網板 */}
    <Bake id="hepa-media" m="white" make={() => PX.slice(0, -1).map((x, i) => pleats(x + .06, PX[i + 1] - .06, IZ0 + .05, IZC - .012))} />
    <Bake id="hepa-frame" m="enamel" make={() => [...PX.map(x => bx([.08, .27, IZC - IZ0], [x, IY + .17, (IZ0 + IZC) / 2])), bx([IX1 - IX0 + .08, .27, .05], [(IX0 + IX1) / 2, IY + .17, IZ0])]} />
    <Bake id="hepa-top" m="white" make={() => [bx([IX1 - IX0 + .08, .04, IZC - IZ0 + .04], [(IX0 + IX1) / 2, IY + .325, (IZ0 + IZC) / 2])]} />
    <Bake id="hepa-mesh" m="chrome" make={() => [...range(6).map(i => bx([IX1 - IX0, .008, .008], [(IX0 + IX1) / 2, IY + .022, IZ0 + .1 + i * .145])), ...range(40).map(i => bx([.008, .008, IZC - IZ0], [IX0 + .1 + i * .202, IY + .024, (IZ0 + IZC) / 2]))]} shadow={false} />
    {cut && <Bake id="hepa-cut" m="cut" shadow={false} make={() => [bx([IX1 - IX0 + .08, .03, .012], [(IX0 + IX1) / 2, IY + .33, IZC + .026]), bx([IX1 - IX0 + .08, .024, .012], [(IX0 + IX1) / 2, IY + .012, IZC + .006]), ...PX.map(x => bx([.08, .27, .012], [x, IY + .17, IZC + .006]))]} />}
    <Box a={[IX1 - IX0 - .4, .03, .08]} p={[(IX0 + IX1) / 2, IY - .06, IZ0 + .1]} m="warm" shadow={false} />
    {/* 風機箱 */}
    {[-1.5, 1.36, 4.2].map((x, i) => <group key={x} position={[x, IY + .345, (IZ0 + IZC) / 2]}>
      <Box a={[1.5, .36, .74]} p={[0, .18, 0]} m="white" bevel={.05} />
      <Many a={[.5, .016, .012]} at={range(6).map(k => [-.4, .08 + k * .042, .376] as V3)} m="graphite" />
      <Cyl a={[.29, .29, .035]} p={[.34, .37, 0]} m="graphite" />
      <Spin speed={7} p={[.34, .4, 0]}>{[0, 1, 2].map(k => <Box key={k} a={[.5, .012, .07]} r={[0, k * Math.PI / 3, 0]} m="alu" />)}<Cyl a={[.06, .06, .035]} m="steel" /></Spin>
      <Bake id="ffu-grille" m="chrome" make={() => [torus(.29, .014, [.34, .43, 0]), torus(.18, .008, [.34, .43, 0]), bx([.58, .008, .014], [.34, .435, 0]), bx([.014, .008, .58], [.34, .435, 0])]} shadow={false} />
      <Plate lines={[`HEPA FAN ${i + 1}`]} a={[.42, .1]} p={[.3, .22, .376]} />
    </group>)}
  </Part>
}


function Scene() {
  useDispose()
  return <group><Clock /><Base /><PreformFeed /><Oven /><BlowMold /><Sterilizer /><Rinser /><Filling /><Capper /><Uht /><Holding /><Lines /><Isolator /><Bottles /></group>
}
const def: SceneDef = { Scene, pos: [-2.1, 9, 13.4], target: [-.05, 1.55, .25], radius: 9, ground: 0, aspect: 1.68 }
export default def
