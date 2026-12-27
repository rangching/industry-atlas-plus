/* 約 100 噸交流三相電弧爐（概念示意，非任何廠牌圖面）。1 單位約 1 m。
   +x 出鋼側、-x 渣門側、-z 後方（電極柱、變壓器、集塵）。爐體前半剖開。
   一個循環 22 秒：升電極 → 旋開爐蓋 → 料籃投料 → 蓋回起弧 → 熔化、吹氧 → 停電 → 傾爐出鋼 → 回正。 */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { M, Worker, around, bx, cy, ring } from './geom'
import { Box, Ctx, Cyl, Many, Mesh, Part, Pipe, Ring, Shell, geo, reduced, registry, useMat, type MatName, type V3 } from '../../kit'
import { Aim, Bolts, Cut, Flange, Plate, Turn, Whole, disc, tube } from '../../kit/solid'
import type { SceneDef } from '../../Stage'
import { useStage } from '../../../store'
import {
  ArcGlows, Arcs, Bath, CHARGE_Y, Electrodes, Fumes, Glows, HeatDriver, HotLining, Jets, LINING_TOP, POSTS, Scrap, ScrapHeap, Sparks, TapStream,
  latheLoop, liningGeometry, newHeat, newMelt, stepMelt, type Heat, type Melt,
} from './melt'

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const ss = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)
const { clamp, damp, lerp } = THREE.MathUtils

/* ================= 尺寸 ================= */
const FY = 4.2                                   // 爐缸內底高度
const CZ = .95                                   // 前方剖面
const RR = 6, CY = 7                             // 搖架滾圓半徑、圓心高
const TILT = 14 * Math.PI / 180
const PV: [number, number] = [-3.9, -2.6]        // 爐蓋與電極架的旋轉軸（x, z）
const SWING = 75 * Math.PI / 180
const AD = new THREE.Vector2(-PV[0], -PV[1]).normalize() // 軸指向爐心
const AN: [number, number] = [-AD.y, AD.x]       // 垂直方向：三支升降柱並排
const COLS: [number, number][] = [.82, -.82, 0].map(k => [PV[0] + AN[0] * k, PV[1] + AN[1] * k])
const ARM_H = 4.25                               // 導電臂比電極下端高多少
const HOLE4: [number, number] = [1.48, -1.48]    // 第四孔（x, z）
const DUCT_Y = 6.7                               // 集塵管中心（爐缸座標）
const LX = 4.15, LY = 1.05                       // 盛鋼桶中心、桶內底
const NOZ: [number, number] = [3.15, -.18]       // 出鋼口下緣（x, 爐缸座標 y）
const T = 22

/** 傾動：爐體繞滾圓圓心轉，圓心同時水平滾動 */
const tiltPoint = (x: number, y: number, a: number, out: THREE.Vector3) => out.set(x * Math.cos(a) + (y - CY) * Math.sin(a) + RR * a, -x * Math.sin(a) + (y - CY) * Math.cos(a) + CY, 0)

/* ================= 時間軸 ================= */
type Rig = { st: Melt; tilt: number; swing: number; roofUp: number; bx: number; by: number; open: number; bucket: boolean; car: number; heat: Heat; arms: (THREE.Object3D | null)[] }
const newRig = (): Rig => ({ st: newMelt({ heel: .22 }), tilt: 0, swing: 0, roofUp: 0, bx: 14, by: 0, open: 0, bucket: false, car: 0, heat: newHeat(), arms: [null, null, null] })
function pose(r: Rig, t: number) {
  const st = r.st
  // 電極：停電提起 → 爐蓋旋開投料 → 放下起弧
  st.lift = t < 10 ? lerp(1.2, 3, ss(0, 1.6, t)) : t < 17 ? 3 * (1 - ss(10, 11.3, t)) : 1.2 * ss(17.1, 18, t)
  r.roofUp = ss(1.5, 2.3, t) * (1 - ss(10, 10.5, t))
  r.swing = ss(2.2, 3.9, t) * (1 - ss(8.8, 10.1, t))
  // 料籃：進場、下降、開底、退場
  r.bucket = t > 2.6 && t < 8.6
  r.bx = 14 * (1 - ss(2.8, 4.6, t)) + 14 * ss(7.2, 8.5, t)
  r.by = 1.8 * (1 - ss(4.2, 4.9, t)) + 2.4 * ss(6.9, 7.5, t)
  r.open = ss(4.9, 5.5, t) * (1 - ss(7.3, 8, t))
  st.charge = t < 4 ? 1 : clamp((t - 5.1) / 2, 0, 1)
  st.melt = t < 4 ? 1 : ss(11, 17, t) * .72 + clamp((t - 11) / 6, 0, 1) * .28
  st.power = ss(10.9, 11.2, t) * (1 - ss(16.9, 17.2, t))
  st.jet = ss(13.2, 13.8, t) * (1 - ss(16.5, 16.9, t))
  // 出鋼：傾爐、鋼流、液面下降、回正
  r.tilt = TILT * ss(17.9, 19.3, t) * (1 - ss(20.8, 22, t))
  st.slope = Math.tan(r.tilt)
  st.flow = ss(18.7, 19.3, t) * (1 - ss(20.7, 21.1, t))
  const drain = ss(19, 20.9, t)
  st.level = t < 4 ? .22 : lerp(1, .22, drain)
  st.ladle = t < 4.2 ? 1.38 * (t < 3.9 ? 1 : 0) : 1.38 * ss(19.1, 20.9, t)
  r.car = 7.5 * ss(.8, 3.6, t) * (1 - ss(5.5, 8.5, t))
}
/** 導覽或點選零件時停在看得懂的姿勢 */
const POSE: Record<string, number> = { roof: 8.7, taphole: 20, 'tilt-platform': 20 }
const REST = 13.9                                // 起弧熔煉、熔池約半滿
/** 跟著爐體一起傾動的零件：標號也要跟著轉 */
const TILTED = ['shell', 'water-panel', 'roof', 'electrodes', 'mast', 'oxygen-lance', 'taphole', 'tilt-platform']
const homes = new WeakMap<THREE.Vector3, THREE.Vector3>()
function tiltPins(a: number) {
  for (const id of TILTED) {
    const q = registry.get(id)?.anchor; if (!q) continue
    let h = homes.get(q); if (!h) homes.set(q, (h = q.clone()))
    tiltPoint(h.x, h.y, a, q); q.z = h.z
  }
}
function Driver({ r }: { r: Rig }) {
  const c = useRef({ cyc: 10.2, clock: 7.3 })
  useFrame((_, dt) => {
    const { part, explode } = useStage.getState(), d = Math.min(dt, .1), k = c.current
    const hold = explode > .01 ? REST : part ? POSE[part] ?? REST : reduced ? REST : null
    k.cyc = hold ?? (k.cyc + d) % T
    k.clock = reduced ? 7.3 : k.clock + d
    pose(r, k.cyc); stepMelt(r.st, k.clock); tiltPins(r.tilt)
  })
  return <HeatDriver st={r.st} heat={r.heat} />
}

/* ================= 變換群組 ================= */
function useApply<T extends THREE.Object3D = THREE.Group>(f: (o: T) => void) {
  const ref = useRef<T>(null)
  useFrame(() => f(ref.current!))
  return ref
}
function Tilt({ r, children }: { r: Rig; children: ReactNode }) {
  const g = useApply(o => { o.position.set(RR * r.tilt, CY, 0); o.rotation.z = -r.tilt })
  return <group ref={g} position={[0, CY, 0]}><group position={[0, -CY, 0]}>{children}</group></group>
}
/** 爐蓋與電極架：繞後方立柱旋開；up 為爐蓋抬起量 */
function Swing({ r, lift = false, children }: { r: Rig; lift?: boolean; children: ReactNode }) {
  const g = useApply(o => { o.rotation.y = SWING * r.swing; o.position.y = lift ? .5 * r.roofUp : 0 })
  return <group ref={g} position={[PV[0], 0, PV[1]]}><group position={[-PV[0], 0, -PV[1]]}>{children}</group></group>
}
/** 跨零件的軟纜、鋼流：拆解後收起，避免線頭懸空 */
function Joined({ children }: { children: ReactNode }) { return useStage(s => s.explode < .03) ? <>{children}</> : null }

/* ================= 爐殼與耐火內襯 ================= */
const arc = (n: number, f: (a: number) => [number, number]) => range(n + 1).map(i => f(i / n * Math.PI / 2))
const jacketGeometry = () => latheLoop([
  [[2.935, LINING_TOP], [3.02, LINING_TOP]], [[3.02, LINING_TOP], [3.02, 1.1]], arc(16, a => [3.02 * Math.cos(a), 1.1 - 1.68 * Math.sin(a)]),
  [[0, -.58], [0, -.5]], arc(16, a => [2.935 * Math.sin(a), 1.1 - 1.6 * Math.cos(a)]), [[2.935, 1.1], [2.935, LINING_TOP]],
])
function Lamp({ r }: { r: Rig }) {
  const dim = useContext(Ctx) === 'dim'
  const l = useApply<THREE.PointLight>(o => { const a = (r.st.arc[0] + r.st.arc[1] + r.st.arc[2]) / 3; o.intensity = (dim ? .2 : 1) * (8 + 14 * ss(.2, 1, r.st.y) + 30 * a); o.position.y = r.st.y + 1.5 })
  return <pointLight ref={l} position={[0, 2.4, -.2]} color="#ff8a36" distance={6.5} decay={1.7} />
}
function ShellPart({ r }: { r: Rig }) {
  const lining = useMemo(liningGeometry, []), jacket = useMemo(jacketGeometry, [])
  useEffect(() => () => { lining.dispose(); jacket.dispose() }, [lining, jacket])
  return <Part id="shell" label={[-2.9, FY + 1.1, .9]} view={[.18, .75, 1]} dist={16}>
    <Tilt r={r}>
      <Cut at={[0, 0, CZ]}><group position={[0, FY, 0]}>
        <HotLining heat={r.heat} geometry={lining} />
        <Mesh g={jacket} m="enamel" />
        <Turn pts={tube(3.16, 2.94, .12)} p={[0, LINING_TOP + .06, 0]} m="darksteel" seg={96} />
        <M k="flangebolt" m="steel" make={() => around(56, a => cy(.035, .06, [3.09 * Math.cos(a), LINING_TOP + .14, 3.09 * Math.sin(a)], 6))} />
        <M k="ribs" m="enamel" make={() => [...around(20, a => bx([.1, 1.12, .09], [3.05 * Math.cos(a), 1.7, 3.05 * Math.sin(a)], -a + Math.PI / 2), .08), ring(3.04, .05, 1.12, 96), ring(3.04, .04, 1.86, 96)]} />
        <Bath st={r.st} />
        <Whole><Scrap st={r.st} heat={r.heat} /></Whole>
      </group></Cut>
      {/* 渣門（-x）：門框、水冷門板、提門油壓缸 */}
      <group position={[-3.03, FY + 1.66, 0]}>
        <M k="door-frame" m="darksteel" make={() => [bx([.16, .14, 1.4], [0, .52, 0]), bx([.16, .14, 1.4], [0, -.52, 0]), bx([.16, 1.1, .14], [0, 0, .66]), bx([.16, 1.1, .14], [0, 0, -.66])]} />
        <M k="door" m="graphite" make={() => [bx([.1, .9, 1.16], [-.02, 0, 0]), ...[-.28, 0, .28].map(y => cy(.04, 1.1, [-.09, y, 0], 10, Math.PI / 2))]} />
        <Cyl shadow={false} a={[.09, .09, .6]} p={[-.2, .92, 0]} m="steel" /><Cyl shadow={false} a={[.045, .045, .5]} p={[-.2, .5, 0]} m="chrome" /><Box shadow={false} a={[.3, .1, .3]} p={[-.1, 1.24, 0]} m="darksteel" />
        <Box a={[.5, .06, 1.3]} p={[-.28, -.66, 0]} r={[0, 0, .2]} m="darksteel" />
      </group>
      <Plate lines={['EAF  100 t', 'AC  3 PHASE']} a={[1, .5]} p={[0, FY + 1.5, -3.085]} r={[0, Math.PI, 0]} />
      <group position={[0, FY, 0]}><Fumes st={r.st} out={HOLE4} /><ArcGlows st={r.st} /><Lamp r={r} /></group>
    </Tilt>
  </Part>
}

/* ================= 水冷爐壁 ================= */
const WP = range(11).map(i => 2.52 + i * .142)
function Panels({ r }: { r: Rig }) {
  return <Part id="water-panel" explode={[0, 2.3, 0]} label={[-2.3, FY + 3.4, -1.9]} view={[-.22, .75, 1]} dist={14}>
    <Tilt r={r}><Cut at={[0, 0, CZ]}><group position={[0, FY, 0]}>
      {/* 管排：鋼管一圈圈疊起來，裡面走冷卻水 */}
      <M k="wp-tubes" m="steel" make={() => WP.map(y => new THREE.TorusGeometry(2.82, .068, 10, 96).rotateX(Math.PI / 2).translate(0, y, 0))} />
      <M k="wp-slag" m="darksteel" make={() => around(96, a => cy(.014, 1.44, [2.89 * Math.cos(a), 3.23, 2.89 * Math.sin(a)], 6))} shadow={false} />
      {/* 支撐籠架、分區直立集管 */}
      <Turn pts={tube(3.14, 2.86, .14)} p={[0, 2.43, 0]} m="enamelDark" seg={96} />
      <Turn pts={tube(3.14, 2.78, .16)} p={[0, 4.07, 0]} m="enamelDark" seg={96} />
      <M k="wp-posts" m="enamel" make={() => around(12, a => bx([.2, 1.5, .14], [3.01 * Math.cos(a), 3.24, 3.01 * Math.sin(a)], -a + Math.PI / 2), .13)} />
      <M k="wp-head" m="chrome" make={() => around(12, a => [-.19, .19].map(d => cy(.055, 1.44, [2.97 * Math.cos(a + d / 3), 3.24, 2.97 * Math.sin(a + d / 3)])), .13).flat()} />
      {/* 進水（下）與回水（上）環管、軟管 */}
      <Ring a={[3.3, .11]} r={[Math.PI / 2, 0, 0]} p={[0, 2.62, 0]} m="teal" seg={96} />
      <Ring a={[3.3, .11]} r={[Math.PI / 2, 0, 0]} p={[0, 3.8, 0]} m="copper" seg={96} />
      <M k="wp-hose" m="rubber" make={() => around(12, a => {
        const c = Math.cos(a + .1), s = Math.sin(a + .1), P = (rr: number, y: number) => new THREE.Vector3(rr * c, y, rr * s)
        return [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([P(2.98, 3.02), P(3.24, 2.94), P(3.3, 2.66)]), 10, .05, 8), new THREE.TubeGeometry(new THREE.CatmullRomCurve3([P(2.98, 3.46), P(3.24, 3.52), P(3.3, 3.76)]), 10, .05, 8)]
      }, .13).flat()} />
      <M k="wp-clip" m="darksteel" make={() => around(12, a => [2.62, 3.8].map(y => bx([.3, .08, .1], [3.18 * Math.cos(a), y, 3.18 * Math.sin(a)], -a)), .13).flat()} />
    </group></Cut></Tilt>
  </Part>
}

/* ================= 可旋開爐蓋 ================= */
const roofY = (rad: number) => 4.86 - (rad - 1.4) * .294
const roofGeometry = () => latheLoop([[[3.12, 4.17], [3.12, 4.37]], [[3.12, 4.37], [1.4, 4.87]], [[1.4, 4.87], [1.4, 4.68]], [[1.4, 4.68], [2.92, 4.2]], [[2.92, 4.2], [3.12, 4.17]]], 96)
/** 小爐蓋：耐火澆注料，三個電極孔呈三角排列 */
function deltaGeometry() {
  const s = new THREE.Shape(); s.absarc(0, 0, 1.42, 0, Math.PI * 2, false)
  for (const [x, z] of POSTS) { const h = new THREE.Path(); h.absarc(x, -z, .37, 0, Math.PI * 2, true); s.holes.push(h) }
  return new THREE.ExtrudeGeometry(s, { depth: .34, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2).translate(0, 4.7, 0)
}
const YOKE: [number, number][] = [[-2.62, .55], [-.55, -2.68]]
function Roof({ r }: { r: Rig }) {
  const lid = useMemo(roofGeometry, []), delta = useMemo(deltaGeometry, [])
  useEffect(() => () => { lid.dispose(); delta.dispose() }, [lid, delta])
  const post: V3 = [PV[0] + AD.x * .58, 0, PV[1] + AD.y * .58]
  return <Part id="roof" explode={[0, 4.6, 0]} label={[-1.9, FY + 5, -1.8]} view={[.3, .8, 1]} dist={19}>
    <Tilt r={r}><Cut at={[0, 0, CZ]}><Swing r={r} lift><group position={[0, FY, 0]}>
      <Mesh g={lid} m="enamel" />
      <HotLining heat={r.heat} geometry={delta} color="#c3b193" />
      <M k="roof-ribs" m="enamelDark" make={() => around(20, a => { const len = 1.66, rm = 2.24, tilt = Math.atan(.294); return new THREE.BoxGeometry(len, .1, .09).rotateZ(-tilt).translate(rm, roofY(rm) + .05, 0).rotateY(-a) }, .11)} />
      <M k="roof-pipes" m="steel" make={() => [1.75, 2.25, 2.72].map(rr => ring(rr, .06, roofY(rr) + .09, 96))} />
      <M k="roof-rim" m="darksteel" make={() => [ring(3.12, .07, 4.27, 96), ...around(48, a => cy(.032, .1, [3.05 * Math.cos(a), 4.42, 3.05 * Math.sin(a)], 6))]} />
      {/* 電極孔水冷圈 */}
      {POSTS.map(([x, z], i) => <group key={i} position={[x, 5.1, z]}><Turn pts={tube(.47, .345, .12)} m="copper" seg={40} /><Ring a={[.47, .035]} r={[Math.PI / 2, 0, 0]} m="steel" /></group>)}
      {/* 第四孔座 */}
      <group position={[HOLE4[0], roofY(2.09) + .06, HOLE4[1]]}><Turn pts={tube(.72, .5, .18)} m="darksteel" seg={48} /><Bolts n={14} R={.65} size={.03} h={.04} p={[0, .09, 0]} m="steel" /></group>
      {/* 吊架：兩支橫樑由後立柱伸到爐蓋吊耳 */}
      {YOKE.map(([x, z]) => {
        const dx = x - post[0], dz = z - post[2], len = Math.hypot(dx, dz), ry = -Math.atan2(dz, dx), yl = roofY(Math.hypot(x, z)) + .08
        return <group key={x}>
          <Box shadow={false} a={[len + .2, .2, .2]} p={[(x + post[0]) / 2, 5.02, (z + post[2]) / 2]} r={[0, ry, 0]} m="enamelDark" bevel={.03} />
          <Cyl shadow={false} a={[.035, .035, 4.95 - yl]} p={[x, (4.95 + yl) / 2, z]} m="chrome" seg={10} />
          <Ring a={[.09, .03]} p={[x, yl + .04, z]} m="darksteel" />
        </group>
      })}
    </group>
      <group position={[0, FY, 0]}>
        <Box a={[.3, 5.9, .3]} p={[post[0], 2.1, post[2]]} m="enamelDark" bevel={.04} />
        <Box shadow={false} a={[.5, .14, .5]} p={[post[0], 5.1, post[2]]} m="darksteel" bevel={.02} />
      </group>
    </Swing></Cut></Tilt>
  </Part>
}

/* ================= 電極 ================= */
function ElectrodePart({ r, electrodeHeat }: { r: Rig; electrodeHeat: Heat }) {
  const tmp = useMemo(() => new THREE.Vector3(), [])
  return <Part id="electrodes" explode={[0, 6, 0]} label={[.6, FY + 6.3, .5]} view={[.12, .28, 1]} dist={17}>
    <HeatDriver st={r.st} heat={electrodeHeat} />
    <Tilt r={r}><Swing r={r}><group position={[0, FY, 0]}><Electrodes st={r.st} heat={electrodeHeat} len={5} /></group></Swing></Tilt>
    {/* 電弧與火花只在爐體直立時出現 */}
    <group position={[0, FY, 0]}>
      <Arcs st={r.st} />
      <Sparks st={r.st} splash={out => { tiltPoint(NOZ[0], FY + NOZ[1], r.tilt, tmp); out.set(tmp.x - .02, LY + r.st.ladle - FY + .04, 0); return r.st.flow > .85 ? 1 : 0 }} />
    </group>
  </Part>
}

/* ================= 電極臂與升降柱 ================= */
function ArmUnit({ r, i }: { r: Rig; i: number }) {
  const [cx, cz] = COLS[i], [ex, ez] = POSTS[i], dx = ex - cx, dz = ez - cz, len = Math.hypot(dx, dz)
  const g = useApply(o => { o.position.y = FY + r.st.tip[i] + ARM_H })
  const dim = useContext(Ctx) === 'dim'
  return <group position={[cx, 0, cz]}>
    {/* 固定導套（裝在傾動平台上）與導輪 */}
    <Box a={[.52, 4.9, .52]} p={[0, 5.8, 0]} m="enamel" bevel={.05} />
    <M k="sleeve-trim" m="enamelDark" make={() => [bx([.66, .16, .66], [0, 3.45, 0]), bx([.6, .14, .6], [0, 6.1, 0]), bx([.66, .18, .66], [0, 8.24, 0])]} />
    <M k="guide-roll" m="darksteel" make={() => [-.3, .3].flatMap(x => [-.2, .2].map(z => cy(.1, .1, [x, 8.42, z], 14, 0, Math.PI / 2)))} />
    <group ref={g}>
      {/* 滑柱與升降油壓缸 */}
      <Box a={[.34, 4.7, .34]} p={[0, -2.45, 0]} m="steel" bevel={.03} />
      <Box shadow={false} a={[.46, .5, .46]} m="enamelDark" bevel={.04} />
      <group rotation={[0, Math.atan2(dx, dz), 0]}>
        {/* 水冷導電臂：銅包鋼，後端接軟纜 */}
        <Box shadow={false} a={[.34, .42, len + .45]} p={[0, .02, (len - .45) / 2 - .42]} m="copper" bevel={.06} />
        <M k={'arm-pipe' + i} m="chrome" make={() => [-.21, .21].flatMap(x => [cy(.035, len - .1, [x, -.1, len / 2 - .2], 8, Math.PI / 2), cy(.035, len - .1, [x, .12, len / 2 - .2], 8, Math.PI / 2)])} />
        <M k={'arm-clip' + i} m="darksteel" make={() => range(3).map(j => bx([.48, .48, .08], [0, .02, .25 + j * (len - 1) / 3]))} />
        <Box shadow={false} a={[.4, .5, .16]} p={[0, .02, .2]} m="white" bevel={.02} />
        {/* 夾持器：抱箍、夾緊缸 */}
        <group position={[0, 0, len]}><Turn pts={tube(.47, .305, .44)} m="darksteel" seg={40} /><Bolts n={8} R={.4} size={.03} h={.05} p={[0, .22, 0]} m="steel" /><Box shadow={false} a={[.3, .34, .24]} p={[0, 0, -.5]} m="darksteel" bevel={.03} /></group>
        <Cyl shadow={false} a={[.07, .07, .8]} p={[0, .34, len - .9]} r={[Math.PI / 2, 0, 0]} m="steel" /><Cyl shadow={false} a={[.035, .035, .4]} p={[0, .34, len - .42]} r={[Math.PI / 2, 0, 0]} m="chrome" />
        {/* 後端接線板 */}
        <Box shadow={false} a={[.42, .34, .1]} p={[0, 0, -.92]} m="brass" bevel={.02} />
        <M k="term-bolt" m="steel" make={() => [-.13, .13].flatMap(x => [-.09, .09].map(y => cy(.028, .05, [x, y, -.99], 6, Math.PI / 2)))} />
        <object3D ref={o => { r.arms[i] = o }} position={[0, 0, -1]} visible={!dim} />
      </group>
    </group>
  </group>
}
function Mast({ r }: { r: Rig }) {
  return <Part id="mast" explode={[-2.6, 1.8, -2.4]} label={[-4.5, 7.4, -3.4]} view={[-.38, .36, 1]} dist={17}>
    <Tilt r={r}><Swing r={r}>{[0, 1, 2].map(i => <ArmUnit key={i} r={r} i={i} />)}
      {/* 三柱共用的旋轉底座 */}
      <group position={[PV[0], 0, PV[1]]}><Turn pts={disc(1.15, .24)} p={[0, 3.47, 0]} m="darksteel" seg={48} /><Bolts n={20} R={1.02} size={.05} h={.07} p={[0, 3.59, 0]} m="steel" /></group>
    </Swing></Tilt>
  </Part>
}

/* ================= 爐用變壓器與二次導體 ================= */
const OUTS: V3[] = [[-7.55, 8.3, -3.7], [-7.55, 8.3, -3.1], [-7.55, 8.3, -2.5]]
const OUT_ORDER = [2, 0, 1] // 第 i 支導電臂接哪一個出線端（避免交叉）
function Cables({ r }: { r: Rig }) {
  const N = 28, ref = useRef<THREE.InstancedMesh>(null), m = useMat('rubber'), cap = useMat('copper')
  const caps = useRef<THREE.InstancedMesh>(null)
  const v = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Vector3(), d: new THREE.Vector3(), o: new THREE.Object3D(), up: new THREE.Vector3(0, 1, 0) }), [])
  useFrame(() => {
    const me = ref.current!, c = caps.current!
    for (let i = 0; i < 3; i++) {
      const arm = r.arms[i]; if (!arm) return
      const out = OUTS[OUT_ORDER[i]]; v.a.set(...out); arm.getWorldPosition(v.b); me.parent!.worldToLocal(v.b)
      const D = v.a.distanceTo(v.b), sag = .15 + .4 * Math.sqrt(Math.max(0, 6.4 * 6.4 - D * D))
      const at = (u: number, t: THREE.Vector3) => { t.lerpVectors(v.a, v.b, u); t.y -= sag * 4 * u * (1 - u); return t }
      for (let k = 0; k < N; k++) {
        at(k / N, v.p); at((k + 1) / N, v.q); v.d.subVectors(v.q, v.p); const l = v.d.length()
        v.o.position.addVectors(v.p, v.q).multiplyScalar(.5); v.o.quaternion.setFromUnitVectors(v.up, v.d.divideScalar(l)); v.o.scale.set(1, l * 1.12, 1); v.o.updateMatrix(); me.setMatrixAt(i * N + k, v.o.matrix)
      }
      for (let e = 0; e < 2; e++) {
        at(e ? .97 : .03, v.p); at(e ? 1 : 0, v.q); v.d.subVectors(v.q, v.p).normalize()
        v.o.position.copy(e ? v.q : v.q).addScaledVector(v.d, -.16); v.o.quaternion.setFromUnitVectors(v.up, v.d); v.o.scale.set(1, 1, 1); v.o.updateMatrix(); c.setMatrixAt(i * 2 + e, v.o.matrix)
      }
    }
    me.instanceMatrix.needsUpdate = true; c.instanceMatrix.needsUpdate = true
  })
  return <>
    <instancedMesh ref={ref} args={[geo('steel-cable', () => new THREE.CylinderGeometry(.11, .11, 1, 10)), undefined, 3 * N]} material={m} castShadow frustumCulled={false} />
    <instancedMesh ref={caps} args={[geo('steel-cablecap', () => new THREE.CylinderGeometry(.14, .14, .34, 12)), undefined, 6]} material={cap} frustumCulled={false} />
  </>
}
/** 合上時的變壓器室正面：雙開門、通風百葉、告示牌 */
function RoomFront({ p }: { p: V3 }) {
  return useStage(s => s.cut) ? null : <group position={p}>
    <M k="room-frame" m="darksteel" make={() => [bx([2.3, .1, .06], [-.6, 3.25, 0]), ...[-1.75, -.6, .55].map(x => bx([.1, 3.2, .06], [x, 1.66, 0])), bx([4.4, .16, .1], [0, 6.14, 0])]} />
    <M k="room-door" m="enamel" make={() => [-1.17, -.03].map(x => bx([1.04, 3.1, .03], [x, 1.65, 0]))} />
    <M k="room-louver" m="grey" make={() => [...range(7).flatMap(i => [bx([2.9, .08, .08], [0, 4.2 + i * .22, .01])]), ...range(5).map(i => bx([1.1, .06, .08], [1.35, .5 + i * .18, .01]))]} />
    <M k="room-handle" m="chrome" make={() => [-.72, -.48].map(x => bx([.05, .34, .08], [x, 1.6, .05]))} />
    <Plate lines={['高壓危險', 'HIGH VOLTAGE']} a={[1, .5]} p={[1.35, 2.3, .03]} />
  </group>
}
function Transformer({ r }: { r: Rig }) {
  const X = -10.1, Z = -3.1, F = 4.0
  return <Part id="furnace-transformer" explode={[-3.8, 0, 0]} label={[-10.1, 11, -2]} view={[.14, .24, 1]} dist={16}>
    {/* 基座與變壓器室（前面剖開） */}
    <Box a={[4.3, F, 4.7]} p={[X, F / 2, Z]} m="concrete" bevel={.05} />
    <M k="tx-base" m="grey" make={() => range(4).map(i => bx([.5, F - .5, .08], [X - 1.5 + i, F / 2, Z + 2.37]))} />
    <Shell a={[4.3, 6.2, 4.7]} p={[X, F + 3.1, Z]} open={['z+']} m="shell" th={.16} />
    <RoomFront p={[X, F, Z + 2.36]} />
    <group position={[X - .35, F + .16, Z]}>
      <Box a={[2.2, .2, 2]} p={[0, .1, 0]} m="darksteel" />
      <Box a={[2.1, 3, 1.8]} p={[0, 1.7, 0]} m="enamel" bevel={.09} />
      <M k="tx-fins" m="enamelDark" make={() => range(11).flatMap(i => [-1.0, 1.0].map(z => bx([.07, 2.4, .26], [-.85 + i * .17, 1.62, z])))} />
      <M k="tx-flange" m="darksteel" make={() => [bx([2.24, .1, 1.94], [0, 3.24, 0]), ...range(9).flatMap(i => [-.9, .9].map(z => cy(.03, .06, [-.96 + i * .24, 3.31, z], 6)))]} />
      <Cyl a={[.34, .34, 1.7]} p={[-.2, 4.02, -.35]} r={[0, 0, Math.PI / 2]} m="enamel" />
      {[-.6, 0, .6].map(x => <group key={x} position={[x, 3.3, .45]}><Turn pts={range(9).flatMap(i => [[.09, i * .09], [.17, i * .09 + .03], [.09, i * .09 + .07]] as [number, number][]).concat([[.09, .84], [0, .84], [0, 0]])} m="white" seg={20} /><Cyl shadow={false} a={[.035, .035, .3]} p={[0, .98, 0]} m="copper" /></group>)}
      <Plate lines={['FURNACE TRANSFORMER', '90 MVA   33 kV / 400–900 V']} a={[1.3, .5]} p={[0, 2.3, .912]} />
      <Box a={[.5, .7, .08]} p={[.6, 1.1, .93]} m="white" bevel={.02} /><Box shadow={false} a={[.03, .18, .04]} p={[.78, 1.1, .99]} m="graphite" />
    </group>
    {/* 二次側銅排：穿出右牆到軟纜接頭 */}
    {OUTS.map(([x, y, z], i) => <group key={i}>
      <Pipe pts={[[X + .7, F + 2.6 + i * .28, z], [X + 1.5 + i * .16, F + 2.6 + i * .28, z], [X + 1.5 + i * .16, y, z], [x - .1, y, z]]} d={.085} bend={.18} m="copper" />
      <Box shadow={false} a={[.1, .36, .36]} p={[X + 2.16, y, z]} m="white" bevel={.02} /><Box shadow={false} a={[.16, .26, .26]} p={[x - .1, y, z]} m="brass" bevel={.02} />
    </group>)}
    {/* 高壓進線 */}
    <Pipe pts={[[X - .95, F + 4.45, Z + .45], [X - .95, F + 5.2, Z + .45], [X - 2.5, F + 5.2, Z + .45]]} d={.05} m="copper" />
    <Joined><Cables r={r} /></Joined>
  </Part>
}

/* ================= 氧槍與碳粉噴槍 ================= */
const LANCES = [{ a: 191, color: 'teal' as MatName }, { a: 170, color: 'graphite' as MatName }].map(l => {
  const c = Math.cos(l.a * Math.PI / 180), s = Math.sin(l.a * Math.PI / 180), P = (rr: number, y: number): V3 => [rr * c, y, rr * s]
  return { ...l, c, s, P, tip: P(2.25, 2.0), back: P(4.35, 3.9), hit: P(1.25, 1.0) }
})
function Lances({ r }: { r: Rig }) {
  return <Part id="oxygen-lance" explode={[-3.2, .6, 2.4]} label={[-4.5, FY + 3.9, -.8]} view={[-.55, .6, 1]} dist={10}>
    <Tilt r={r}><group position={[0, FY, 0]}>
      {LANCES.map(l => {
        const d: V3 = [l.tip[0] - l.back[0], l.tip[1] - l.back[1], l.tip[2] - l.back[2]], len = Math.hypot(...d), ry = -Math.atan2(l.s, l.c), post = l.P(3.86, 0)
        const yAt = (rr: number) => 2 + (rr - 2.25) / 2.1 * 1.9
        return <group key={l.a}>
          <Aim p={[(l.tip[0] + l.back[0]) / 2, (l.tip[1] + l.back[1]) / 2, (l.tip[2] + l.back[2]) / 2]} dir={d}>
            <Turn pts={disc(.085, len)} m="steel" seg={20} />
            <Turn pts={tube(.11, .05, .28)} p={[0, len / 2 - .1, 0]} m="copper" seg={24} />
            <Turn pts={disc(.14, .5)} p={[0, -len / 2 + .35, 0]} m={l.color} seg={24} />
            <Flange r={.15} h={.06} p={[0, -len / 2 + .66, 0]} n={8} />
          </Aim>
          {/* 爐壁上的水冷插入口 */}
          <Aim p={l.P(3.02, yAt(3.02))} dir={d}><Turn pts={tube(.24, .1, .34)} m="darksteel" seg={32} /><Bolts n={8} R={.18} size={.025} h={.03} p={[0, -.19, 0]} m="steel" /></Aim>
          {/* 支架立在傾動平台上 */}
          <Box a={[.18, yAt(3.86) + .75, .18]} p={[post[0], (yAt(3.86) - .85) / 2 - .05, post[2]]} m="enamelDark" bevel={.02} />
          <Box shadow={false} a={[.5, .14, .36]} p={[post[0], yAt(3.86) - .14, post[2]]} r={[0, ry, 0]} m="darksteel" bevel={.02} />
          <Box a={[1.5, .12, .5]} p={[l.c * 3.4, -.8, l.s * 3.4]} r={[0, ry, 0]} m="darksteel" />
          <Pipe pts={[l.back, l.P(4.48, 3.9), l.P(4.48, 1.2), l.P(4.02, -.72)]} d={.035} bend={.3} m={l.color === 'teal' ? 'copper' : 'grey'} />
          <Pipe pts={[[l.back[0] - l.s * .16, l.back[1] - .2, l.back[2] + l.c * .16], [l.P(4.5, 3.4)[0] - l.s * .2, 3.4, l.P(4.5, 3.4)[2] + l.c * .2], [l.P(4.1, -.72)[0] - l.s * .3, -.72, l.P(4.1, -.72)[2] + l.c * .3]]} d={.028} bend={.4} m={l.color === 'teal' ? 'teal' : 'grey'} />
        </group>
      })}
      <Jets st={r.st} from={[LANCES[0].tip, LANCES[1].tip]} to={[LANCES[0].hit, LANCES[1].hit]} />
    </group></Tilt>
  </Part>
}

/* ================= 偏心底出鋼口 ================= */
function Gate({ r }: { r: Rig }) { // 滑板閘門：出鋼時推到一側
  const g = useApply(o => { o.position.z = .62 * ss(0, .25, r.st.flow) })
  return <><group ref={g}><Box shadow={false} a={[.6, .09, .54]} p={[NOZ[0], NOZ[1] - .04, 0]} m="darksteel" bevel={.02} /><Cyl shadow={false} a={[.035, .035, .5]} p={[NOZ[0], NOZ[1] - .04, .48]} r={[Math.PI / 2, 0, 0]} m="chrome" /></group>
    <Cyl shadow={false} a={[.09, .09, .5]} p={[NOZ[0], NOZ[1] - .04, .95]} r={[Math.PI / 2, 0, 0]} m="steel" /></>
}
function Ladle({ r }: { r: Rig }) {
  const lining = useMemo(() => latheLoop([[[0, 0], [.92, 0]], [[.92, 0], [1.142, 2]], [[1.142, 2], [1.24, 2]], [[1.24, 2], [1.03, -.12]], [[1.03, -.12], [0, -.12]], [[0, -.12], [0, 0]]], 56), [])
  const shell = useMemo(() => latheLoop([[[1.24, 2], [1.31, 2]], [[1.31, 2], [1.09, -.2]], [[1.09, -.2], [0, -.2]], [[0, -.2], [0, -.12]], [[0, -.12], [1.03, -.12]], [[1.03, -.12], [1.24, 2]]], 56), [])
  const heat = useMemo(newHeat, [])
  useEffect(() => () => { lining.dispose(); shell.dispose() }, [lining, shell])
  const car = useApply(o => { o.position.x = r.car })
  return <group ref={car}>
    <group position={[LX, LY, 0]}>
      <HeatDriver st={r.st} heat={heat} ladle />
      <Cut at={[0, 0, .45]} reach={1.6}>
        <HotLining heat={heat} geometry={lining} color="#9d968b" />
        <Mesh g={shell} m="enamelDark" />
        <Turn pts={tube(1.38, 1.25, .1)} p={[0, 1.98, 0]} m="darksteel" seg={56} />
        <M k="ladle-bands" m="darksteel" make={() => [ring(1.23, .05, 1.3, 64), ring(1.14, .045, .4, 64)]} />
        <Bath st={r.st} kind="ladle" spot={[-.3, 0]} />
      </Cut>
      {[-1, 1].map(s => <Cyl key={s} a={[.12, .12, .34]} axis="x" p={[s * 1.37, 1.3, 0]} m="steel" />)}
    </group>
    {/* 台車：車架、托架、車輪 */}
    <group position={[LX, 0, 0]}>
      <M k="car-frame" m="yellow" make={() => [bx([3.5, .18, .2], [0, .66, 1.18]), bx([3.5, .18, .2], [0, .66, -1.18]), bx([.2, .18, 2.2], [1.65, .66, 0]), bx([.2, .18, 2.2], [-1.65, .66, 0]), ...[-1.55, 1.55].flatMap(x => [bx([.24, 1.62, .5], [x, 1.52, 0]), bx([.42, .14, .56], [x, 2.28, 0])])]} />
      <Turn pts={tube(1.0, .84, .36)} p={[0, .71, 0]} m="graphite" seg={40} />
      <M k="car-beam" m="graphite" make={() => [bx([3.1, .14, .3], [0, .57, 0])]} />
      <M k="car-wheel" m="darksteel" make={() => [-1.3, 1.3].flatMap(x => [-1, 1].flatMap(z => [cy(.27, .14, [x, .47, z], 24, Math.PI / 2), cy(.32, .03, [x, .47, z - .09 * z], 24, Math.PI / 2), cy(.07, .4, [x, .47, z], 10, Math.PI / 2)]))} />
    </group>
  </group>
}
function Rails() {
  return <>
    <M k="car-rail" m="darksteel" make={() => [-1, 1].flatMap(z => [bx([12, .06, .2], [7, .03, z]), bx([12, .1, .06], [7, .11, z]), bx([12, .05, .12], [7, .18, z])])} />
    <M k="car-tie" m="concrete" make={() => range(16).map(i => bx([.24, .04, 2.5], [1.3 + i * .76, .02, 0]))} />
  </>
}
function Taphole({ r }: { r: Rig }) {
  const from = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => { tiltPoint(NOZ[0], FY + NOZ[1], r.tilt, from) })
  const land = useMemo<V3>(() => [LX - .3, LY, 0], [])
  return <Part id="taphole" explode={[3.6, 0, .8]} label={[3.7, FY + 1.3, .9]} view={[.55, .16, 1]} dist={13}>
    <Tilt r={r}><group position={[0, FY, 0]}>
      {/* 爐底向出鋼側凸出的鼻部 */}
      <Box a={[1.05, 1.0, 1.34]} p={[3.08, .72, 0]} m="enamel" bevel={.2} />
      <Box a={[.82, .1, 1.1]} p={[3.12, 1.26, 0]} m="darksteel" bevel={.02} />
      <M k="ebt-bolt" m="steel" make={() => range(5).flatMap(i => [-.48, .48].map(z => cy(.03, .06, [2.8 + i * .17, 1.34, z], 6)))} />
      <Cyl shadow={false} a={[.2, .2, .08]} p={[3.15, 1.35, 0]} m="enamelDark" /><Ring a={[.1, .02]} arc={Math.PI} p={[3.15, 1.39, 0]} m="chrome" />
      {[-.685, .685].map(z => <Box key={z} a={[.6, .5, .03]} p={[3.12, .72, z]} m="enamelDark" bevel={.01} />)}
      <Turn pts={tube(.3, .12, .4)} p={[NOZ[0], .14, 0]} m="darksteel" seg={40} /><Turn pts={tube(.38, .12, .08)} p={[NOZ[0], .24, 0]} m="steel" seg={40} />
      <Bolts n={10} R={.33} size={.03} h={.05} p={[NOZ[0], .17, 0]} m="steel" />
      <Gate r={r} />
    </group></Tilt>
    <Ladle r={r} />
    <Joined>
      <TapStream st={r.st} from={from} to={land} floorY={LY} />
      <Glows update={list => {
        const st = r.st, head = st.flow > .85 ? 1 : 0
        const a = list[0]; a.p.copy(from).y -= .1; a.r = .6; a.color.setRGB(1, .55, .15); a.k = .7 * st.flow; a.cover = .22 * st.flow
        const b = list[1]; b.p.set(land[0], LY + st.ladle + .14, 0); b.r = .8 + (reduced ? 0 : Math.sin(st.t * 23) * .05); b.color.setRGB(1.3, .8, .3); b.k = .85 * head; b.cover = .28 * head
        const c = list[2]; c.p.set(LX, LY + st.ladle + .5, 0); c.r = 1.7; c.flat = .7; c.color.setRGB(1, .36, .05); c.k = .2 * head; c.cover = .12 * head
      }} />
    </Joined>
  </Part>
}

/* ================= 傾動搖架與油壓缸 ================= */
function rockerGeometry(thick: number, web: boolean) {
  const x = 3.2, a = Math.asin(x / RR), n = 40, pts: THREE.Vector2[] = []
  const at = (ang: number, rr: number) => new THREE.Vector2(rr * Math.sin(ang), CY - rr * Math.cos(ang))
  for (let i = 0; i <= n; i++) pts.push(at(-a + 2 * a * i / n, RR - (web ? .14 : 0)))
  if (web) pts.push(new THREE.Vector2(x, 3.05), new THREE.Vector2(-x, 3.05))
  else for (let i = n; i >= 0; i--) pts.push(at(-a + 2 * a * i / n, RR - .14))
  const s = new THREE.Shape(pts)
  if (web) for (const [hx, hy, hr] of [[0, 2.02, .52], [-1.4, 2.23, .4], [1.4, 2.23, .4]] as const) { const h = new THREE.Path(); h.absarc(hx, hy, hr, 0, Math.PI * 2, true); s.holes.push(h) }
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2)
}
const ZR = 2.3
/** 兩點之間的油壓缸：缸筒固定長，活塞桿隨傾角伸縮 */
function Hydraulic({ r, base, top }: { r: Rig; base: V3; top: [number, number, number] }) {
  const barrel = useRef<THREE.Group>(null), rod = useRef<THREE.Group>(null)
  const v = useMemo(() => ({ a: new THREE.Vector3(...base), b: new THREE.Vector3(), d: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), [])
  useFrame(() => {
    tiltPoint(top[0], top[1], r.tilt, v.b); v.b.z = top[2]; v.d.subVectors(v.b, v.a).normalize()
    barrel.current!.position.copy(v.a); rod.current!.position.copy(v.b)
    barrel.current!.quaternion.setFromUnitVectors(v.up, v.d); rod.current!.quaternion.copy(barrel.current!.quaternion)
  })
  return <>
    <group ref={barrel}><Cyl a={[.2, .2, 1.8]} p={[0, .9, 0]} m="enamelDark" /><Cyl shadow={false} a={[.25, .25, .14]} p={[0, 1.78, 0]} m="darksteel" /><Cyl shadow={false} a={[.14, .14, .4]} r={[Math.PI / 2, 0, 0]} m="darksteel" /></group>
    <group ref={rod}><Cyl a={[.11, .11, 1.9]} p={[0, -.95, 0]} m="chrome" /><Cyl shadow={false} a={[.13, .13, .4]} r={[Math.PI / 2, 0, 0]} m="darksteel" /></group>
    <Box shadow={false} a={[.6, .16, .6]} p={[base[0], base[1] - .1, base[2]]} m="darksteel" bevel={.02} />
  </>
}
function Platform({ r }: { r: Rig }) {
  const web = useMemo(() => rockerGeometry(.34, true), []), foot = useMemo(() => rockerGeometry(.66, false), [])
  useEffect(() => () => { web.dispose(); foot.dispose() }, [web, foot])
  return <Part id="tilt-platform" explode={[0, 0, 4.2]} label={[-2.2, 2.4, 2.8]} view={[.1, .14, 1]} dist={16}>
    {/* 基座與軌道（固定） */}
    {[-ZR, ZR].map(z => <group key={z}>
      <Box a={[10.4, .84, .9]} p={[.7, .42, z]} m="concrete" bevel={.05} />
      <Box a={[10.2, .16, .72]} p={[.7, .92, z]} m="darksteel" bevel={.02} />
      <M k={'anchor' + z} m="steel" make={() => range(12).flatMap(i => [-.3, .3].map(q => cy(.035, .08, [-4.1 + i * .87, 1.02, q], 6))).map(g => g.translate(0, 0, z))} />
    </group>)}
    <Tilt r={r}>
      {[-ZR, ZR].map(z => <group key={z} position={[0, 0, z]}>
        <Mesh g={web} m="enamel" /><Mesh g={foot} m="darksteel" />
        <Box a={[7.3, .34, .6]} p={[-.25, 3.18, 0]} m="enamel" bevel={.04} />
        <M k={'girder-bolt' + z} m="steel" make={() => range(26).map(i => cy(.035, .06, [-3.7 + i * .28, 3.18, z > 0 ? .31 : -.31], 6, Math.PI / 2))} />
        <M k="stiff" m="enamelDark" make={() => [-2.6, -.72, .72, 2.6].map(x => bx([.09, x * x > 4 ? .42 : .62, .46], [x, x * x > 4 ? 2.78 : 2.68, 0]))} />
      </group>)}
      {/* 橫樑、爐體鞍座、電極架底座樑 */}
      <M k="cross" m="enamel" make={() => [bx([.36, .3, 4.1], [-3, 3.2, 0]), bx([.36, .3, 4.1], [-1.4, 3.2, 0]), bx([.36, .3, 4.1], [1.15, 3.2, 0]), bx([2.6, .3, .4], [-3.9, 3.2, -2.55]), bx([.4, .3, 1.3], [-4.6, 3.2, -2.3]), bx([1.4, .3, .4], [-4.3, 3.2, -1.6])]} />
      <Turn pts={tube(2.02, 1.74, .66)} p={[0, 3.68, 0]} m="enamelDark" seg={72} />
      <M k="saddle" m="darksteel" make={() => around(12, a => bx([.5, .16, .3], [1.9 * Math.cos(a), 3.96, 1.9 * Math.sin(a)], -a))} />
      <Plate lines={['TILT CRADLE', 'TAPPING 14°  SLAGGING']} a={[1.3, .36]} p={[-1.1, 3.18, ZR + .312]} />
    </Tilt>
    {[-1.75, 1.75].map(z => <Hydraulic key={z} r={r} base={[-2.7, .2, z]} top={[-2.9, 3.0, z]} />)}
  </Part>
}

/* ================= 集塵彎管 ================= */
const E0: V3 = [HOLE4[0], roofY(2.09) + .1, HOLE4[1]]
const elbowPath = () => {
  const p = new THREE.CurvePath<THREE.Vector3>(), V = (y: number, z: number) => new THREE.Vector3(HOLE4[0], y, z)
  p.add(new THREE.LineCurve3(V(E0[1], HOLE4[1]), V(DUCT_Y - .9, HOLE4[1])))
  p.add(new THREE.QuadraticBezierCurve3(V(DUCT_Y - .9, HOLE4[1]), V(DUCT_Y, HOLE4[1]), V(DUCT_Y, HOLE4[1] - .9)))
  p.add(new THREE.LineCurve3(V(DUCT_Y, HOLE4[1] - .9), V(DUCT_Y, -3.4)))
  return p
}
/** 管壁上一圈圈的冷卻水管 */
function coils(path: THREE.Curve<THREE.Vector3>, rad: number, step: number) {
  const n = Math.floor(path.getLength() / step), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1)
  return range(n).map(i => { const u = (i + .5) / n, g = new THREE.TorusGeometry(rad, .05, 6, 36); g.applyQuaternion(q.setFromUnitVectors(z, path.getTangentAt(u))); const at = path.getPointAt(u); return g.translate(at.x, at.y, at.z) })
}
function Elbow({ r }: { r: Rig }) {
  const DX = HOLE4[0], Y = FY + DUCT_Y
  return <Part id="fume-elbow" explode={[2.8, 3.6, -2.2]} label={[1.9, Y + 1, -3]} view={[.8, .5, .75]} dist={13}>
    <Tilt r={r}><Swing r={r} lift><group position={[0, FY, 0]}>
      <M k="elbow" m="darksteel" make={() => [new THREE.TubeGeometry(elbowPath() as never, 48, .55, 28)]} />
      <M k="elbow-coil" m="steel" make={() => coils(elbowPath(), .57, .19)} />
      <Flange r={.74} ri={.56} h={.1} p={[DX, E0[1] + .06, HOLE4[1]]} n={16} />
      <Flange r={.74} ri={.56} h={.1} axis="z" p={[DX, DUCT_Y, -3.4]} n={16} m="darksteel" />
      <Cyl shadow={false} a={[.54, .54, .02]} axis="z" p={[DX, DUCT_Y, -3.32]} m="graphite" />
      <M k="elbow-water" m="teal" make={() => [-.62, .62].map(s => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[DX + s, E0[1] + .2, HOLE4[1] + .25], [DX + s, DUCT_Y - .5, HOLE4[1] + .1], [DX + s, DUCT_Y + .1, HOLE4[1] - .7], [DX + s, DUCT_Y + .1, -3.3]].map(p => new THREE.Vector3(...p as V3))), 30, .06, 8))} />
    </group></Swing></Tilt>
    {/* 固定風管：和彎管之間留一道可吸入空氣的間隙 */}
    <group position={[DX, Y, 0]}>
      <Flange r={.92} ri={.68} h={.12} axis="z" p={[0, 0, -3.82]} n={20} m="darksteel" />
      <Turn pts={tube(.72, .66, 3.4)} axis="z" p={[0, 0, -5.55]} m="darksteel" seg={40} />
      <M k="duct-ring" m="steel" make={() => range(5).map(i => new THREE.TorusGeometry(.74, .06, 8, 40).translate(0, 0, -4.2 - i * .72))} />
      <Cyl a={[.66, .66, .02]} axis="z" p={[0, 0, -4.1]} m="graphite" />
    </group>
  </Part>
}

/** 固定的排氣立管與支架（背景） */
function Stack() {
  const DX = HOLE4[0], Y = FY + DUCT_Y
  return <group>
    <Turn pts={disc(.95, 1.7)} p={[DX, Y, -7.7]} m="enamel" seg={40} />
    <Flange r={1.02} h={.12} p={[DX, Y + .9, -7.7]} n={20} m="darksteel" />
    <Turn pts={tube(.66, .6, Y - 1.5)} p={[DX, (Y - .85) / 2 + .4, -7.7]} m="darksteel" seg={32} />
    <M k="stack-ring" m="steel" make={() => range(7).map(i => ring(.68, .06, 1.4 + i * 1.3, 40).translate(DX, 0, -7.7))} />
    <M k="duct-legs" m="enamelDark" make={() => [...[-1, 1].flatMap(s => [bx([.2, Y - .6, .2], [DX + s * .95, (Y - .6) / 2, -5.4])]), bx([2.1, .2, .24], [DX, Y - .72, -5.4]), ...range(4).map(i => bx([2.05, .08, .08], [DX, 1.5 + i * 2.2, -5.4], 0, i % 2 ? .55 : -.55)), bx([1.7, .3, 1.7], [DX, .15, -7.7])]} />
  </group>
}

/* ================= 料籃、天車、操作平台（背景，不可點） ================= */
function Clam({ r, s }: { r: Rig; s: 1 | -1 }) { // 蛤殼底：兩半各繞側邊鉸鏈打開
  const g = useApply(o => { o.rotation.z = -s * 1.35 * r.open })
  const half = geo('steel-clam' + s, () => new THREE.CylinderGeometry(1.86, 1.62, .16, 32, 1, false, s > 0 ? 0 : Math.PI, Math.PI))
  return <group ref={g} position={[s * 1.86, 0, 0]}><group position={[-s * 1.86, 0, 0]}><Mesh g={half} m="darksteel" />
    <Box shadow={false} a={[.14, .3, .4]} p={[s * 1.8, .05, 0]} m="yellow" /></group></group>
}
function Bucket({ r }: { r: Rig }) {
  const g = useApply(o => { o.visible = r.bucket; o.position.set(r.bx, FY + CHARGE_Y + .15 + r.by, 0) })
  const load = useApply(o => { const c = r.st.charge; o.visible = r.st.melt < .5 ? c < .9 : true; o.scale.setScalar(r.st.melt < .5 ? 1 - .9 * c : 1) })
  const rope = useApply(o => { const y = FY + CHARGE_Y + .15 + r.by + 4.1; o.visible = r.bucket; o.position.set(r.bx, (y + 17.2) / 2, 0); o.scale.y = Math.max(.01, 17.2 - y) })
  const trolley = useApply(o => { o.visible = r.bucket; o.position.x = r.bx })
  return <>
    <group ref={g}>
      <Turn pts={tube(1.9, 1.8, 2.5)} p={[0, 1.33, 0]} m="enamelDark" seg={48} />
      <M k="bk-ribs" m="darksteel" make={() => [ring(1.92, .07, .16, 56), ring(1.92, .07, 2.56, 56), ring(1.91, .045, 1.35, 56), ...around(14, a => bx([.1, 2.4, .08], [1.91 * Math.cos(a), 1.36, 1.91 * Math.sin(a)], -a + Math.PI / 2))]} />
      <Clam r={r} s={1} /><Clam r={r} s={-1} />
      <group ref={load} position={[0, .1, 0]}><ScrapHeap r={1.85} h={2.7} /></group>
      {/* 吊耳與吊樑 */}
      {[-1, 1].map(s => <group key={s}><Cyl shadow={false} a={[.16, .16, .3]} axis="x" p={[s * 2.0, 2.2, 0]} m="steel" /><Box a={[.12, 1.95, .24]} p={[s * 2.14, 3.02, 0]} m="yellow" bevel={.03} /></group>)}
      <Box a={[4.5, .3, .34]} p={[0, 4.06, 0]} m="yellow" bevel={.05} />
    </group>
    <group ref={rope}>{[-.3, .3].map(x => <Cyl key={x} a={[.04, .04, 1]} p={[x, 0, 0]} m="graphite" seg={8} />)}</group>
    <group ref={trolley} position={[11.5, 0, 0]}><Box a={[1.5, .5, 1.5]} p={[0, 17.45, 0]} m="yellow" bevel={.06} /><Cyl a={[.3, .3, 1.1]} axis="x" p={[0, 17.3, 0]} m="darksteel" /></group>
  </>
}
function Crane({ r }: { r: Rig }) { // 只在吊料籃時出現，平常不擋畫面上緣
  const g = useApply(o => { o.visible = r.bucket })
  return <group ref={g}>
    {[-.62, .62].map(z => <Box key={z} a={[40, .5, .22]} p={[1.5, 17.95, z]} m="yellow" bevel={.04} />)}
    {[-18, 21].map(x => <group key={x}><Box a={[.4, 17.7, .4]} p={[x, 8.85, 0]} m="grey" bevel={.03} /><Box a={[.5, .34, 1.7]} p={[x, 17.54, 0]} m="darksteel" /><Box a={[1.1, .14, 1.1]} p={[x, .07, 0]} m="darksteel" /></group>)}
  </group>
}
function Deck() {
  const Y = 3.3
  return <group>
    <Box a={[10.6, .14, 1.9]} p={[-.3, Y, -6]} m="darksteel" bevel={.02} />
    <M k="deck-legs" m="enamelDark" make={() => [-5.4, -2.8, -.2, 2.8, 4.8].flatMap(x => [-5.2, -6.8].map(z => bx([.16, Y, .16], [x, Y / 2, z])))} />
    <M k="rail" m="yellow" make={() => [-5.1, -6.9].flatMap(z => [bx([10.6, .06, .06], [-.3, Y + 1.1, z]), bx([10.6, .04, .04], [-.3, Y + .6, z]), ...range(12).map(i => bx([.05, 1.06, .05], [-5.55 + i * .955, Y + .57, z]))])} shadow={false} />
    {/* 爬梯 */}
    <M k="stair" m="darksteel" make={() => [...range(12).map(i => bx([.34, .06, 1], [5.2 + (11 - i) * .3, .26 * (i + 1), -6])), ...[-6.55, -5.45].map(z => bx([4.6, .14, .08], [6.85, 1.66, z], 0, -.713))]} />
    <M k="stair-rail" m="yellow" make={() => [-6.55, -5.45].flatMap(z => [bx([4.6, .05, .05], [6.85, 2.66, z], 0, -.713), ...range(4).map(i => bx([.05, 1, .05], [5.4 + i, 3.44 - .26 - i * .866, z]))])} shadow={false} />
    <Worker p={[-2.2, Y + .07, -5.9]} r={.4} suit="orange" helmet="white" /><Worker p={[3.6, Y + .07, -5.7]} r={-.5} suit="blue" helmet="yellow" />
    <Worker p={[7.6, 0, 2.6]} r={-1.9} suit="orange" helmet="white" />
    {/* 控制盤 */}
    <Box a={[1.4, 1.1, .6]} p={[-4.3, Y + .62, -6.4]} m="white" bevel={.04} /><Box a={[1.1, .4, .02]} p={[-4.3, Y + .85, -6.09]} m="graphite" /><Box shadow={false} a={[.3, .12, .02]} p={[-4.6, Y + .4, -6.09]} m="teal" />
  </group>
}

function Scene() {
  const r = useMemo(newRig, []), eh = useMemo(newHeat, [])
  useLayoutEffect(() => { pose(r, reduced ? REST : 10.2); stepMelt(r.st, 7.3) }, [r])
  return <>
    <Driver r={r} />
    <group raycast={() => null}><Rails /><Deck /><Crane r={r} /><Stack /><Bucket r={r} /></group>
    <ShellPart r={r} />
    <Panels r={r} />
    <Roof r={r} />
    <ElectrodePart r={r} electrodeHeat={eh} />
    <Mast r={r} />
    <Transformer r={r} />
    <Lances r={r} />
    <Taphole r={r} />
    <Platform r={r} />
    <Elbow r={r} />
  </>
}
const def: SceneDef = { Scene, pos: [5, 17.5, 26.5], target: [-1.3, 5.9, -1.2], radius: 16, ground: 0, aspect: 1.3 }
export default def
