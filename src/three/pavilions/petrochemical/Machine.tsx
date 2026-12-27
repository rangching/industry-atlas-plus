import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Beam, Box, Cyl, Many, Mesh, Part, Pipe, Ring, geo, reduced, type MatName, type V3 } from '../../kit'
import { Bellows, Bolts, Cut, Plate, Turn, Whole, disc, tube } from '../../kit/solid'
import type { SceneDef } from '../../Stage'
import { useStage } from '../../../store'
import { Beads } from './flow'
import { bx, circle, cy, link, merged, rb, rect, rod, slabX, torus, trimShadows } from './geom'
import { AT, AX, AY, EY, H, L, L3, SHOT, STILL, STROKE, T, U, V, cooled, ejector, fill, plast, screwAt, theta, toggle } from './cycle'
import { MELT, Plastic, RESIN, SOFT, useCup, usePlastic } from './resin'

/* 臥式曲肘式射出成型機（通用示意，非任何廠牌圖面）。1 單位約 1 m。
   長軸沿 x：左邊鎖模側、中間模具、右邊射出側。料管內徑、壁厚、螺桿行程放大以便看清。 */
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const PL = -.25                 // 分模面
const TIP = .6                  // 螺桿射到底時尖端 x
const HX = 2.45                 // 料斗中心 x
const TBZ = .52, TBY = .46      // 拉桿位置
const PI = Math.PI

/* ---------- 唯一的時間來源 ---------- */
const sim = { t: STILL, acc: 0, n: 0 }
function Clock() {
  useFrame((_, dt) => { if (reduced) { sim.t = STILL; return } sim.acc += Math.min(dt, .1); sim.t = sim.acc % T; sim.n = Math.floor(sim.acc / T) })
  return null
}
/** 每格用目前時間更新群組 */
function Anim({ f, children, p }: { f: (o: THREE.Group, t: number) => void; children?: ReactNode; p?: V3 }) {
  const g = useRef<THREE.Group>(null)
  useLayoutEffect(() => f(g.current!, sim.t), [])
  useFrame(() => f(g.current!, sim.t))
  return <group ref={g} position={p}>{children}</group>
}
/** 合併後的靜態小件 */
const M = ({ k, make, m = 'steel', shadow = true }: { k: string; make: () => THREE.BufferGeometry[]; m?: MatName; shadow?: boolean }) =>
  <Mesh g={geo('pm-' + k, () => merged(make()))} m={m} shadow={shadow} />
const dxNow = (t: number) => toggle(theta(t)).dx
const Moving = ({ children }: { children: ReactNode }) => <Anim f={(o, t) => { o.position.x = dxNow(t) }}>{children}</Anim>
/** 跨零件的管線：拆解後收起，避免線頭懸空 */
function Joined({ children }: { children: ReactNode }) { return useStage(s => s.explode < .05) ? <>{children}</> : null }
const useCutOn = () => useStage(s => s.cut)

/* ---------- 料斗與乾燥機 ---------- */
const shell = (r0: number, r1: number, y0: number, y1: number, th = .012): [number, number][] => [[r0 - th, y0], [r0, y0], [r1, y1], [r1 - th, y1]]
function pelletGeo() { return geo('pellet', () => new THREE.CylinderGeometry(.017, .017, .03, 8)) }
function seeded(s: number) { return () => (s = (s * 16807) % 2147483647) / 2147483647 }
/** 靜止的一堆粒料：at 決定位置，回傳 false 表示重抽 */
function Grains({ n, at, color = RESIN, seed = 3 }: { n: number; at: (R: () => number) => V3 | false; color?: string; seed?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null), m = usePlastic(color)
  useLayoutEffect(() => {
    const R = seeded(seed), o = new THREE.Object3D()
    for (let i = 0; i < n; i++) { let q = at(R); while (!q) q = at(R); o.position.set(...q); o.rotation.set(R() * 6, R() * 6, R() * 6); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix) }
    ref.current!.instanceMatrix.needsUpdate = true; ref.current!.computeBoundingSphere()
  }, [])
  return <instancedMesh ref={ref} args={[pelletGeo(), m, n]} raycast={() => null} />
}
const coneR = (y: number) => y < 2.2 ? .075 + (y - 1.88) / .32 * .23 : .305
function Hopper() {
  const fall = useRef<THREE.InstancedMesh>(null), fm = usePlastic(RESIN), o = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => { // 計量時粒料從下料口落進螺桿
    const t = sim.t, on = t > AT.plast && t < AT.plastEnd
    for (let i = 0; i < 14; i++) {
      const u = ((i / 14 + t * 1.3) % 1), a = i * 2.4
      o.position.set(HX + Math.cos(a) * .035, 1.9 - u * .36, -.02 - Math.abs(Math.sin(a)) * .035); o.rotation.set(a, i, u * 6); o.scale.setScalar(on ? 1 : 0); o.updateMatrix(); fall.current!.setMatrixAt(i, o.matrix)
    }
    fall.current!.instanceMatrix.needsUpdate = true
  })
  return <Part id="hopper-dryer" explode={[0, 1.15, 0]} label={[HX, 3.52, 0]} view={[.16, .16, 1]} dist={5}>
    <Cut at={[HX, 2.3, 0]}>
      <group position={[HX, 0, 0]}>
        <Turn pts={tube(.09, .075, .18)} p={[0, 1.79, 0]} m="steel" /><Turn pts={disc(.13, .04, .09)} p={[0, 1.72, 0]} m="darksteel" /><Turn pts={disc(.125, .04, .09)} p={[0, 1.88, 0]} m="darksteel" />
        <Turn pts={shell(.087, .32, 1.88, 2.22)} m="steel" /><Turn pts={tube(.32, .308, .66)} p={[0, 2.55, 0]} m="steel" />
        {[2.22, 2.55, 2.88].map(y => <Turn key={y} pts={tube(.338, .32, .035)} p={[0, y, 0]} m="darksteel" />)}
        <Turn pts={[[0, 2.895], [.33, 2.895], [.33, 2.925], [.2, 2.96], [0, 2.965]]} m="alu" />
        {/* 頂部吸料機 */}
        <Turn pts={shell(.07, .15, 2.96, 3.08, .012)} m="steel" /><Turn pts={tube(.15, .138, .24)} p={[0, 3.2, 0]} m="steel" /><Turn pts={[[0, 3.32], [.16, 3.32], [.16, 3.35], [.09, 3.4], [0, 3.41]]} m="enamel" />
      </group>
    </Cut>
    <Bolts n={10} R={.11} size={.012} h={.02} p={[HX, 1.9, 0]} />
    <Grains n={620} seed={11} at={R => { const y = 1.9 + R() * .76, r = coneR(y) - .03, x = (R() * 2 - 1) * r, z = -R() * r; return x * x + z * z < r * r && (y < 2.6 || R() < .5) ? [HX + x, y, z + .012] : false }} />
    <instancedMesh ref={fall} args={[pelletGeo(), fm, 14]} raycast={() => null} frustumCulled={false} />
    {/* 熱風乾燥機：風車與電熱器，熱風從料斗下方進、由頂端回 */}
    <group position={[HX + .05, 0, -.9]}>
      <M k="drylegs" m="darksteel" make={() => [bx([.07, .9, .07], [-.24, 1.01, -.14]), bx([.07, .9, .07], [.24, 1.01, -.14]), bx([.07, .9, .07], [-.24, 1.01, .14]), bx([.07, .9, .07], [.24, 1.01, .14]), bx([.62, .05, .42], [0, 1.48, 0])]} />
      <Box a={[.62, .62, .4]} p={[0, 1.82, 0]} m="white" bevel={.04} />
      <Box a={[.5, .5, .02]} p={[0, 1.82, .205]} m="shell" bevel={.008} />
      <M k="dryvent" m="graphite" make={() => range(6).map(i => bx([.3, .016, .012], [-.06, 1.63 + i * .036, .218]))} shadow={false} />
      <Box a={[.13, .1, .02]} p={[.13, 1.97, .22]} m="graphite" bevel={.01} /><Box a={[.09, .06, .008]} p={[.13, 1.97, .232]} m="cyan" shadow={false} />
      <Cyl a={[.16, .16, .14]} axis="z" p={[-.08, 2.29, 0]} m="enamel" /><Turn pts={disc(.08, .08)} axis="z" p={[-.08, 2.29, .1]} m="darksteel" /><Box a={[.1, .2, .14]} p={[.08, 2.23, 0]} m="enamel" bevel={.02} />
    </group>
    <Pipe pts={[[HX - .03, 2.29, -.82], [HX - .5, 2.29, -.6], [HX - .5, 2.04, -.25], [HX - .14, 2.04, -.08]]} d={.042} bend={.14} m="alu" />
    <Pipe pts={[[HX + .12, 2.8, -.29], [HX + .48, 2.8, -.55], [HX + .48, 2.0, -.9], [HX + .35, 1.95, -.9]]} d={.042} bend={.14} m="alu" />
    {/* 吸料軟管與地面粒料桶 */}
    <Pipe pts={[[HX + .14, 3.22, 0], [HX + .55, 3.22, -.15], [HX + .8, 2.6, -.95], [HX + .8, .72, -1.1]]} d={.034} bend={.3} m="graphite" />
    <group position={[HX + .8, 0, -1.1]}><Turn pts={[[0, 0], [.27, 0], [.29, .6], [.265, .6], [.25, .03], [0, .03]]} m="grey" /><Turn pts={tube(.31, .275, .04)} p={[0, .6, 0]} m="darksteel" /><Turn pts={tube(.305, .27, .03)} p={[0, .22, 0]} m="darksteel" /></group>
    <Grains n={180} seed={29} at={R => { const x = (R() * 2 - 1) * .24, z = (R() * 2 - 1) * .24; return x * x + z * z < .06 ? [HX + .8 + x, .48 + R() * .05 + (.06 - x * x - z * z), -1.1 + z] : false }} />
  </Part>
}

/* ---------- 料管、加熱圈與管內的塑料 ---------- */
const BANDS = [.74, 1.0, 1.26, 1.52, 1.78, 2.08]
/** 下料座斷面（z, y）：圓孔加上通到頂面的下料槽，封閉多邊形，剖開時看得到通道 */
const THROAT: [number, number][] = (() => {
  const w = .2, top = H + .23, bot = H - .2, r = .095, a0 = Math.asin(.06 / r)
  return [[-w, top], [-w, bot], [w, bot], [w, top], [.06, top], ...range(25).map(i => { const a = a0 + i / 24 * (PI * 2 - 2 * a0); return [Math.sin(a) * r, H + Math.cos(a) * r] as [number, number] }), [-.06, top]]
})()
/** 料管內側的熔膠：只做後半圈，顏色由下料端的黃漸變成前端的橘 */
function linerGeo() {
  const x0 = .57, x1 = 1.92, g = new THREE.LatheGeometry(range(29).map(i => new THREE.Vector2(.093, x0 + i / 28 * (x1 - x0))), 24, PI / 2, PI).rotateZ(-PI / 2)
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), hot = new THREE.Color(MELT), soft = new THREE.Color(SOFT), dark = new THREE.Color('#5a6a70')
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (x < 1.2) c.copy(hot); else if (x < 1.6) c.lerpColors(hot, soft, (x - 1.2) / .4); else c.lerpColors(soft, dark, Math.min(1, (x - 1.6) / .32)); col.set([c.r, c.g, c.b], i * 3) }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g
}
const NP = 300
/** 螺槽裡的粒料：計量時跟著螺紋往前送，越往前越小、越黃、越橘，最後併進熔膠 */
function Channel() {
  const ref = useRef<THREE.InstancedMesh>(null), m = usePlastic('#ffffff'), o = useMemo(() => new THREE.Object3D(), [])
  const seeds = useMemo(() => { const R = seeded(5); return range(NP).map(i => [(i + R()) / NP, R(), R(), R()]) }, [])
  const cols = useMemo(() => [new THREE.Color(RESIN), new THREE.Color(SOFT), new THREE.Color(MELT)], []), c = useMemo(() => new THREE.Color(), [])
  const put = () => {
    const t = sim.t, s = screwAt(t), pl = plast(t), beta = pl * PI * 10, flow = (sim.n * .447 + pl * .447) % 1, tip = TIP + s
    seeds.forEach(([u0, a, b, d], i) => {
      const u = (u0 + flow) % 1, x = HX + .05 - u * 1.55                          // u：下料口到熔膠段
      const local = x - tip, k = Math.max(0, (u - .32) / .68)                       // k：熔化程度
      const ang = ((local - .12) / .17) * PI * 2 + PI + beta + (a - .5) * 3.4
      const root = local < .8 ? .074 : local < 1.4 ? .074 - (local - .8) / .6 * .022 : .052
      const r = root + .008 + b * Math.max(0, .09 - root - .012)
      o.position.set(x + (d - .5) * .05, H + r * Math.cos(ang), r * Math.sin(ang)); o.rotation.set(a * 6 + beta, b * 6, d * 6)
      o.scale.setScalar(u > .93 || local > 2.0 ? 0 : 1.05 - .5 * k); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix)
      if (k < .5) c.lerpColors(cols[0], cols[1], Math.min(1, k * 2)); else c.lerpColors(cols[1], cols[2], (k - .5) * 2); ref.current!.setColorAt(i, c)
    })
    ref.current!.instanceMatrix.needsUpdate = true; ref.current!.instanceColor!.needsUpdate = true
  }
  useLayoutEffect(() => { put(); ref.current!.computeBoundingSphere() }, [])
  useFrame(put)
  return <instancedMesh ref={ref} args={[pelletGeo(), m, NP]} raycast={() => null} frustumCulled={false} />
}
/** 螺桿前端的儲料區：計量時變長，射出時被推空 */
function Pool() {
  const m = usePlastic(MELT, .45)
  const g = geo('pool', () => merged([new THREE.CylinderGeometry(.092, .092, 1, 24, 1, false, PI / 2, PI).rotateZ(-PI / 2), new THREE.PlaneGeometry(1, .184)]).translate(.5, 0, 0))
  return <Anim f={(o, t) => { o.scale.x = TIP + screwAt(t) - .56 + .012 }} p={[.56, H, 0]}><mesh geometry={g} material={m} raycast={() => null} /></Anim>
}
function Guard() { // 合上時的料管護罩：沖孔鈑金
  return useCutOn() ? null : <group>
    <Box a={[1.74, .025, .56]} p={[1.42, H + .33, 0]} m="white" bevel={.01} />
    {[-.28, .28].map(z => <Box key={z} a={[1.74, .56, .025]} p={[1.42, H + .06, z]} m="white" bevel={.01} />)}
    <M k="guardslots" m="graphite" shadow={false} make={() => range(17).flatMap(i => [-.02, .06, .14, .22].map(y => bx([.055, .02, .004], [.66 + i * .095, H + y, .2945])))} />
    <Box a={[.3, .03, .03]} p={[1.42, H - .14, .305]} m="chrome" bevel={.01} />
    <Plate lines={['CAUTION  HOT', 'BARREL 180–300 °C']} a={[.42, .13]} p={[1.0, H - .13, .2935]} fg="#23302f" bg="#efb91f" />
  </group>
}
function Barrel() {
  return <Part id="barrel" explode={[.2, .75, 0]} label={[1.13, H + .42, .12]} view={[-.12, .3, 1]} dist={3.3}>
    <Cut at={[1.6, H, 0]}>
      <Turn pts={tube(.17, .095, 1.74)} axis="x" p={[1.43, H, 0]} m="darksteel" />
      <Mesh g={geo('throat', () => slabX(THROAT, 2.3, 2.6))} m="enamelDark" />
      <Turn pts={tube(.17, .095, .24)} axis="x" p={[2.72, H, 0]} m="darksteel" />
      {/* 料管頭：把料管收成噴嘴口徑 */}
      <Turn pts={[[.016, .42], [.1, .42], [.125, .49], [.19, .49], [.19, .56], [.095, .56]]} axis="x" p={[0, H, 0]} m="steel" />
      {BANDS.map(x => <group key={x}><Turn pts={tube(.205, .171, .2)} axis="x" p={[x, H, 0]} m="alu" />{[-.085, .085].map(q => <Turn key={q} pts={tube(.212, .2, .018)} axis="x" p={[x + q, H, 0]} m="darksteel" />)}</group>)}
      <Box a={[.05, .05, .09]} p={[2.45, H - .22, 0]} m="graphite" />
    </Cut>
    <group position={[.525, H, 0]}><Bolts n={8} R={.152} size={.017} h={.022} p={[-.035, 0, 0]} r={[0, 0, PI / 2]} /></group>
    {/* 加熱圈端子、熱電偶與配線（收在後側） */}
    <M k="terms" m="graphite" make={() => BANDS.map(x => rb([.09, .07, .09], [x, H + .2, -.1], .012))} />
    <M k="posts" m="copper" make={() => BANDS.flatMap(x => [-.022, .022].map(q => cy(.01, .05, [x + q, H + .255, -.1], 'y', 8)))} shadow={false} />
    <M k="wires" m="graphite" make={() => BANDS.flatMap(x => [rod([x, H + .27, -.1], [x, H + .34, -.22], .011), rod([x, H + .34, -.22], [x, H + .16, -.33], .011), rod([x - .08, H + .19, -.04], [x - .08, H + .36, -.24], .006)])} />
    <Box a={[1.6, .07, .09]} p={[1.45, H + .13, -.35]} m="grey" bevel={.015} /><Box a={[.2, .22, .12]} p={[2.18, H + .12, -.37]} m="shell" bevel={.02} />
    {useCutOn() && <Whole><Plastic g={geo('liner', linerGeo)} vertex p={[0, H, 0]} /><Pool /><Channel /></Whole>}
    <Guard />
  </Part>
}

/* ---------- 往復式螺桿與止逆環 ---------- */
const PITCH = .17, ROOT = (x: number) => x < .8 ? .074 : x < 1.4 ? .074 - (x - .8) / .6 * .022 : .052
/** 螺紋：有厚度的螺旋片，軸向沿 x */
function flightGeo(x0: number, x1: number) {
  const th = .022, ro = .091, N = Math.round((x1 - x0) / PITCH * 36), pos: number[] = []
  const pt = (i: number, r: number, side: number) => { const x = x0 + (x1 - x0) * i / N, a = (x - .12) / PITCH * PI * 2; return [x + side * th / 2, r * Math.cos(a), r * Math.sin(a)] }
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d)
  for (let i = 0; i < N; i++) {
    const ri0 = ROOT(x0 + (x1 - x0) * i / N) - .004, ri1 = ROOT(x0 + (x1 - x0) * (i + 1) / N) - .004
    quad(pt(i, ri0, -1), pt(i, ro, -1), pt(i + 1, ro, -1), pt(i + 1, ri1, -1))
    quad(pt(i, ri0, 1), pt(i + 1, ri1, 1), pt(i + 1, ro, 1), pt(i, ro, 1))
    quad(pt(i, ro, -1), pt(i, ro, 1), pt(i + 1, ro, 1), pt(i + 1, ro, -1))
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals()
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g
}
function Screw() {
  const ring = useRef<THREE.Group>(null)
  useFrame(() => { const t = sim.t; ring.current!.position.x = t > AT.plast && t < AT.plastEnd ? 0 : .028 })
  return <Part id="screw" explode={[-.1, 0, 1.25]} label={[1.72, H - .06, .1]} view={[0, .18, 1]} dist={3.4}>
    <Anim f={(o, t) => { o.position.set(TIP + screwAt(t), H, 0); o.rotation.x = plast(t) * PI * 10 }}>
      {/* 尖端、止逆環座 */}
      <Turn pts={[[0, 0], [.02, .005], [.078, .05], [.078, .065], [.048, .07], [.048, .15], [0, .15]]} axis="x" m="chrome" />
      <group ref={ring}><Turn pts={tube(.092, .064, .046)} axis="x" p={[.088, 0, 0]} m="brass" /></group>
      <Turn pts={tube(.089, .045, .022)} axis="x" p={[.163, 0, 0]} m="steel" />
      {/* 螺桿本體：前段螺槽淺（計量）、中段漸深（壓縮）、後段最深（加料） */}
      <Turn pts={[[0, .15], [.074, .15], [.074, .8], [.052, 1.4], [.052, 2.12], [.066, 2.14], [.066, 2.34], [.05, 2.36], [.05, 2.62], [0, 2.62]]} axis="x" m="turned" seg={40} />
      <Mesh g={geo('flight', () => flightGeo(.18, 2.1))} m="steel" />
      {[2.4, 2.46].map(x => <Turn key={x} pts={disc(.062, .03)} axis="x" p={[x, 0, 0]} m="darksteel" />)}
      <M k="spline" m="darksteel" make={() => range(8).map(i => new THREE.BoxGeometry(.1, .012, .014).translate(2.55, .052, 0).rotateX(i / 8 * PI * 2))} shadow={false} />
    </Anim>
  </Part>
}

/* ---------- 噴嘴與熱澆道 ---------- */
function Nozzle() {
  return <Part id="nozzle" explode={[0, .62, .95]} label={[.3, H - .16, .2]} view={[.28, .34, 1]} dist={1.55}>
    <Cut at={[0, H, 0]}>
      {/* 機台噴嘴：球面頂住模具的澆口套 */}
      <Turn pts={[[.012, .115], [.028, .118], [.042, .14], [.05, .2], [.064, .21], [.064, .4], [.085, .4], [.085, .43], [.014, .43]]} axis="x" p={[0, H, 0]} m="brass" />
      <Turn pts={tube(.092, .064, .15)} axis="x" p={[.3, H, 0]} m="alu" />{[.228, .372].map(x => <Turn key={x} pts={tube(.098, .09, .014)} axis="x" p={[x, H, 0]} m="darksteel" />)}
      <Box a={[.06, .045, .05]} p={[.3, H + .11, 0]} m="graphite" bevel={.008} />
      {/* 澆口套與定位環 */}
      <Turn pts={[[.022, .02], [.07, .02], [.07, .095], [.046, .095], [.046, .128], [.03, .128], [.014, .112]]} axis="x" p={[0, H, 0]} m="turned" />
      <Turn pts={tube(.097, .072, .03)} axis="x" p={[.065, H, 0]} m="steel" />
      {/* 熱澆道：外圈加熱線圈，讓流道裡的料保持熔融 */}
      <Turn pts={[[.006, -.115], [.013, -.115], [.021, -.085], [.021, .02], [.012, .02]]} axis="x" p={[0, H, 0]} m="steel" />
      <M k="coil" m="copper" make={() => range(7).map(i => torus(.029, .0065, [-.075 + i * .014, H, 0], 'x'))} />
    </Cut>
    <Whole><Plastic g={geo('sprue', () => merged([cy(.008, .06, [-.085, H, -.002], 'x', 10), cy(.0115, .5, [.195, H, -.002], 'x', 10)]))} color={MELT} glow={.55} /></Whole>
    <Joined><Pipe pts={[[.3, H + .12, 0], [.3, H + .24, -.03], [.42, H + .3, -.3], [.62, H + .2, -.36]]} d={.012} bend={.08} m="graphite" /></Joined>
  </Part>
}

/* ---------- 模具 ---------- */
const CUP: [number, number][] = [[0, .12], [.075, .12], [.092, 0], [.106, 0], [.089, .135], [0, .135]]
const cupGeo = () => geo('cup', () => merged(CUP.slice(1).map((p, i) => new THREE.LatheGeometry([new THREE.Vector2(...CUP[i]), new THREE.Vector2(...p)], 40))))
const sq = (w: number) => rect(w, w, 0, H), bore = () => circle(.2, 0, H, 40)
/** 模穴裡的杯子：填充、降溫，開模後跟著公模退開、被頂出銷推下 */
function CupInMold() {
  const m = useCup(.135, .23), ref = useRef<THREE.Mesh>(null), cut = useCutOn()
  const put = () => {
    const t = sim.t, o = ref.current!
    o.visible = t >= AT.inject && t < AT.drop
    o.position.x = PL + (t > AT.open ? dxNow(t) + ejector(t) : 0)
    m.u.uFill.value = fill(t); m.u.uHot.value = t < AT.hold ? 1 : 1 - cooled(t)
    m.clip.constant = cut ? 0 : 10
  }
  useLayoutEffect(put); useFrame(put)
  return <mesh ref={ref} geometry={cupGeo()} material={m} position={[PL, H, 0]} rotation={[0, 0, -PI / 2]} raycast={() => null} />
}
const SCREWS = (x: number, out: 1 | -1) => [-.28, .28].flatMap(y => [-.28, .28].flatMap(z => [cy(.026, .018, [x + out * .008, H + y, z], 'x', 12), cy(.011, .014, [x + out * .022, H + y, z], 'x', 6)]))
function Mold() {
  return <Part id="mold" explode={[0, 1.35, 0]} label={[PL - .02, H + .74, .02]} view={[.2, .2, 1]} dist={2.3}>
    {/* 定模（母模）：模板、模仁 */}
    <Cut at={[PL, H, 0]}>
      <Mesh g={geo('fplate', () => slabX(sq(.68), PL, .01, [bore()]))} m="steel" />
      <Mesh g={geo('fclamp', () => slabX(sq(.76), .01, .05, [bore()]))} m="darksteel" />
      <Turn pts={[[.106, 0], [.196, 0], [.196, .3], [.022, .3], [.022, .135], [.089, .135]]} axis="x" p={[PL, H, 0]} m="turned" />
    </Cut>
    <M k="fbolts" m="darksteel" shadow={false} make={() => [cy(.03, .06, [-.1, H + .37, -.2])]} />
    <Ring a={[.04, .012]} p={[-.1, H + .43, -.2]} m="darksteel" />
    <Plate lines={['MOLD 2718', 'CUP  A SIDE']} a={[.22, .09]} p={[-.11, H - .25, -.001]} r={[0, 0, 0]} />
    {/* 動模（公模）：模板、公模心、頂出空間墊塊、底板 */}
    <Moving>
      <Cut at={[PL, H, 0]}>
        <Mesh g={geo('mplate', () => slabX(sq(.68), PL - .11, PL, [bore()]))} m="steel" />
        <Turn pts={[[0, -.11], [.196, -.11], [.196, 0], [.092, 0], [.075, .12], [0, .12]]} axis="x" p={[PL, H, 0]} m="turned" />
        {[-.3, .3].map(y => <Mesh key={y} g={geo('spacer' + y, () => slabX(rect(.68, .08, 0, H + y), PL - .27, PL - .11))} m="steel" />)}
        <Mesh g={geo('mback', () => slabX(sq(.76), PL - .3, PL - .27, [circle(.035, 0, H, 16)]))} m="darksteel" />
      </Cut>
      <M k="guides" m="chrome" make={() => [-.27, .27].flatMap(y => [-.27, .27].map(z => cy(.022, .2, [PL + .07, H + y, z], 'x', 14)))} />
      <M k="eyem" m="darksteel" make={() => [cy(.03, .06, [PL - .06, H + .37, -.2]), torus(.04, .012, [PL - .06, H + .43, -.2])]} />
    </Moving>
    <CupInMold />
  </Part>
}

/* ---------- 模具冷卻水路 ---------- */
const CZ = -.028
const CH_F: V3[][] = [1, -1].map(s => [[PL + .05, H + s * .36, CZ], [PL + .05, H + s * .15, CZ], [PL + .23, H + s * .15, CZ], [PL + .23, H + s * .36, CZ]])
const CH_M: V3[][] = [[[PL - .07, H + .36, CZ], [PL - .07, H + .032, CZ], [PL + .088, H + .032, CZ], [PL + .088, H - .032, CZ], [PL - .07, H - .032, CZ], [PL - .07, H - .36, CZ]]]
const FIT = (x: number, y: number, s: number) => [cy(.028, .05, [x, y + s * .02, CZ], 'y', 6), cy(.02, .05, [x, y + s * .065, CZ], 'y', 12)]
/** 會伸縮的軟管：兩端一固定一跟著動模板 */
function Flex({ from, to, m }: { from: V3; to: V3; m: MatName }) {
  const g = useRef<THREE.Group>(null), a = useMemo(() => new THREE.Vector3(), []), d = useMemo(() => new THREE.Vector3(), []), up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  const put = () => { a.set(from[0] + dxNow(sim.t), from[1], from[2]); d.set(...to).sub(a); const len = d.length(); g.current!.position.copy(a).addScaledVector(d, .5); g.current!.scale.y = len; g.current!.quaternion.setFromUnitVectors(up, d.divideScalar(len)) }
  useLayoutEffect(put, []); useFrame(put)
  return <group ref={g}><Cyl a={[.018, .018, 1]} m={m} seg={10} /></group>
}
function Cooling() {
  const cut = useCutOn()
  const chan = (paths: V3[][], m: MatName, k: string) => paths.map((p, i) => <Pipe key={k + i} pts={p} d={.0125} bend={.02} m={m} />)
  return <Part id="cooling-channel" explode={[0, 0, 1.25]} label={[PL + .1, H - .62, .3]} view={[.02, .1, 1]} dist={1.7}>
    <Whole>
      {chan(CH_F, 'blue', 'f')}
      <M k="fitf" m="brass" make={() => CH_F.flatMap(p => [p[0], p[3]].flatMap(q => FIT(q[0], q[1], q[1] > H ? 1 : -1)))} />
      {cut && <Beads paths={CH_F} gap={.085} m="cyan" r={.009} speed={.28} />}
      <Moving>
        {chan(CH_M, 'blue', 'm')}
        <M k="fitm" m="brass" make={() => FIT(PL - .07, H + .36, 1).concat(FIT(PL - .07, H - .36, -1))} />
        {cut && <Beads paths={CH_M} gap={.085} m="cyan" r={.009} speed={.28} />}
      </Moving>
    </Whole>
    {/* 分水器與軟管（裝在定模板上方後側） */}
    <Joined>
      <Box a={[.3, .09, .09]} p={[.2, 2.14, -.42]} m="alu" bevel={.015} /><Box a={[.06, .08, .06]} p={[.2, 2.07, -.42]} m="darksteel" />
      {[0, 1].map(i => <Pipe key={i} pts={[[PL + .05 + i * .18, H + .43, CZ], [PL + .05 + i * .18, H + .52, CZ], [.09 + i * .18, 2.14, -.26], [.09 + i * .18, 2.14, -.38]]} d={.018} bend={.07} m={i ? 'orange' : 'blue'} />)}
      <Flex from={[PL - .07, H + .44, CZ]} to={[.08, 2.16, -.44]} m="blue" />
    </Joined>
  </Part>
}

/* ---------- 曲肘鎖模 ---------- */
const DV = [U, V] as const
/** s＝1 上側、-1 下側 */
function ToggleSide({ s }: { s: 1 | -1 }) {
  const rear = useRef<THREE.Group>(null), front = useRef<THREE.Group>(null), cl = useRef<THREE.Group>(null), pins = useRef<THREE.Group>(null)
  const Y = (y: number) => s > 0 ? y : 2 * H - y
  const put = () => {
    const th = theta(sim.t), g = toggle(th)
    rear.current!.position.set(g.A[0], Y(g.A[1]), 0); rear.current!.rotation.z = s * th
    front.current!.position.set(g.B[0], Y(g.B[1]), 0); front.current!.rotation.z = -s * th
    cl.current!.position.set(g.D[0], Y(g.D[1]), 0); cl.current!.rotation.z = s * Math.atan2(g.E[1] - g.D[1], g.E[0] - g.D[0])
    const [b, c, d, e] = pins.current!.children
    b.position.set(g.B[0], Y(g.B[1]), 0); c.position.set(g.C[0], Y(g.C[1]), 0); d.position.set(g.D[0], Y(g.D[1]), 0); e.position.set(g.E[0], Y(g.E[1]), 0)
  }
  useLayoutEffect(put, []); useFrame(put)
  const rearG = geo('rear' + s, () => merged([-.262, .262].map(z => link([[0, 0, .07], [L, 0, .072], [DV[0], -s * DV[1], .058]], .05).translate(0, 0, z))))
  const frontG = geo('front', () => merged([-.212, .212].map(z => link([[0, 0, .07], [L, 0, .066]], .048).translate(0, 0, z))))
  const clG = geo('clink', () => merged([-.168, .168].map(z => link([[0, 0, .046], [L3, 0, .046]], .036).translate(0, 0, z))))
  const pin = (z: number, r = .036) => geo(`pin${z}${r}`, () => merged([cy(r, z * 2, [0, 0, 0], 'z', 20), cy(r * 1.5, .022, [0, 0, z], 'z', 20), cy(r * 1.5, .022, [0, 0, -z], 'z', 20), cy(r * .45, .02, [0, 0, z + .018], 'z', 6)]))
  return <group>
    <group ref={rear}><Mesh g={rearG} m="enamel" /></group>
    <group ref={front}><Mesh g={frontG} m="steel" /></group>
    <group ref={cl}><Mesh g={clG} m="darksteel" /></group>
    <group position={[AX, Y(H + AY), 0]}><Mesh g={pin(.33)} m="chrome" /></group>
    <group ref={pins}>{[pin(.3), pin(.325), pin(.29, .026), pin(.2, .024)].map((g, i) => <group key={i}><Mesh g={g} m="chrome" /></group>)}</group>
  </group>
}
const E0 = () => toggle(0).E[0]
function ToggleClamp() {
  const nut = useRef<THREE.Group>(null), mp = useRef<THREE.Group>(null)
  useFrame(() => { const a = (toggle(theta(sim.t)).E[0] - E0()) * 46; nut.current!.rotation.x = a; mp.current!.rotation.x = a * 1.6 })
  return <Part id="toggle-clamp" explode={[-.85, 0, 0]} label={[-1.62, 2.3, .26]} view={[-.08, .14, 1]} dist={3.3}>
    <ToggleSide s={1} /><ToggleSide s={-1} />
    {/* 十字頭與滾珠螺桿：螺桿往前推，曲肘伸直合模 */}
    <Anim f={(o, t) => { o.position.x = toggle(theta(t)).E[0] }}>
      <Box a={[.13, .15, .3]} p={[0, H, 0]} m="enamelDark" bevel={.02} />
      <Cyl a={[.09, .09, .17]} axis="x" p={[0, H, 0]} m="steel" />
      <Cyl a={[.045, .045, 1.55]} axis="x" p={[-.84, H, 0]} m="chrome" />
      <M k="thread" m="darksteel" shadow={false} make={() => range(34).map(i => torus(.046, .006, [-1.55 + i * .042, H, 0], 'x'))} />
      <Turn pts={disc(.065, .05)} axis="x" p={[-1.63, H, 0]} m="darksteel" />
      {[-.13, .13].map(z => <Box key={z} a={[.09, .06, .05]} p={[0, H, z * 1.18]} m="steel" />)}
    </Anim>
    {/* 尾板後方：螺帽皮帶輪、伺服馬達、皮帶 */}
    <group ref={nut} position={[-2.42, H, 0]}><Turn pts={tube(.19, .06, .08)} axis="x" m="darksteel" /><M k="spoke" m="steel" shadow={false} make={() => range(5).map(i => new THREE.BoxGeometry(.09, .09, .03).translate(0, .12, 0).rotateX(i / 5 * PI * 2))} /></group>
    <group ref={mp} position={[-2.42, 2.22, 0]}><Turn pts={tube(.085, .02, .08)} axis="x" m="darksteel" /><Box a={[.09, .14, .025]} m="steel" /></group>
    <M k="belt" m="rubber" make={() => [bx([.06, .012, .72], [0, 0, 0]).rotateX(PI / 2 - .135).translate(-2.42, 1.83, .143), bx([.06, .012, .72], [0, 0, 0]).rotateX(PI / 2 + .135).translate(-2.42, 1.83, -.143), torus(.09, .01, [-2.42, 2.22, 0], 'x', PI), torus(.195, .01, [-2.42, H, 0], 'x', PI).rotateX(0)]} />
    <Turn pts={[[0, 0], [.13, 0], [.13, .34], [.1, .37], [0, .37]]} axis="x" p={[-2.78 - .03, 2.22, 0]} m="graphite" />
    <Turn pts={disc(.14, .04)} axis="x" p={[-2.47, 2.22, 0]} m="alu" /><Turn pts={disc(.07, .06)} axis="x" p={[-2.84, 2.22, 0]} m="alu" />
    <Box a={[.2, .09, .22]} p={[-2.35, 2.08, 0]} m="enamelDark" bevel={.015} />
  </Part>
}

/* ---------- 拉桿與模板 ---------- */
const notched = (hw: number, zIn: number, half: number): [number, number][] => [[-.66, H - .59], [.66, H - .59], [.66, H - half], [zIn, H - half], [zIn, H + half], [.66, H + half], [.66, H + .59], [-.66, H + .59]].map(([z, y]) => [z * hw, y] as [number, number])
const BARS: [number, number][] = [-TBY, TBY].flatMap(y => [-TBZ, TBZ].map(z => [H + y, z] as [number, number]))
/** 模板：剖開時在前側中央開槽，露出裡面的噴嘴或頂出缸；槽口邊緣漆紅 */
function Platen({ k, x0, x1, half, zIn, hole }: { k: string; x0: number; x1: number; half: number; zIn: number; hole: number }) {
  const cut = useCutOn(), w = x1 - x0, cx = (x0 + x1) / 2
  return <group>
    <Mesh g={geo(k + cut, () => cut ? slabX(notched(1, zIn, half), x0, x1) : slabX(rect(1.32, 1.18, 0, H), x0, x1, [circle(hole, 0, H)]))} m="enamel" />
    {cut && [-half, half].map(y => <Box key={y} a={[w, .006, .66 - zIn]} p={[cx, H + y + (y > 0 ? -.001 : .001), (.66 + zIn) / 2]} m="cut" shadow={false} />)}
    {cut && <Box a={[w, half * 2, .006]} p={[cx, H, zIn + .001]} m="cut" shadow={false} />}
  </group>
}
function Ribs({ k, x }: { k: string; x: number }) { // 鑄件背面的加勁肋
  return <M k={k} m="enamel" make={() => [-.29, .29].flatMap(y => [bx([.05, .05, 1.1], [x, H + y, 0])]).concat([-.34, .34].map(z => bx([.05, .8, .05], [x, H, z])))} />
}
const bushes = (x: number, len: number) => BARS.map(([y, z]) => new THREE.LatheGeometry([[.058, -len / 2], [.092, -len / 2], [.092, len / 2], [.058, len / 2], [.058, -len / 2]].map(p => new THREE.Vector2(...p as [number, number])), 24).rotateZ(-PI / 2).translate(x, y, z))
const lugs = (x0: number, x1: number, px: number) => [1, -1].flatMap(s => [-.31, 0, .31].map(z => link([[x0, 0, .09], [x1, 0, .09], [px, 0, .075]], z ? .04 : .08).translate(0, H + s * AY, z)))
function TieBars() {
  return <Part id="tie-bar" explode={[0, 0, -1.55]} label={[-2.22, 2.12, .62]} view={[-.62, .45, 1]} dist={4.6}>
    <M k="bars" m="chrome" make={() => BARS.map(([y, z]) => cy(.055, 3.02, [-1.035, y, z], 'x', 24))} />
    <M k="nuts" m="darksteel" make={() => BARS.flatMap(([y, z]) => [-2.43, .38].flatMap(x => [cy(.098, .11, [x, y, z], 'x', 6), cy(.085, .02, [x + (x < -1 ? .065 : -.065), y, z], 'x', 24)]).concat([cy(.04, .03, [-2.56, y, z], 'x', 12), cy(.04, .03, [.49, y, z], 'x', 12)]))} />
    {/* 尾板 */}
    <Mesh g={geo('tail', () => slabX(rect(1.32, 1.18, 0, H), -2.34, -2.12, [circle(.07, 0, H)]))} m="enamel" />
    <Ribs k="ribt" x={-2.365} /><M k="bush-t" m="darksteel" make={() => bushes(-2.11, .05)} />
    <M k="lug-t" m="enamelDark" make={() => lugs(-2.12, -2.1, AX)} />
    {/* 定模板 */}
    <Platen k="fixed" x0={.05} x1={.31} half={.15} zIn={-.11} hole={.11} />
    <Ribs k="ribf" x={.335} /><M k="bush-f" m="darksteel" make={() => bushes(.33, .04)} />
    {/* 動模板 */}
    <Moving>
      <Platen k="moving" x0={-.75} x1={-.55} half={.17} zIn={-.13} hole={.04} />
      <M k="bush-m" m="brass" make={() => bushes(-.77, .07)} />
      <M k="lug-m" m="enamelDark" make={() => lugs(-.75, -.77, CXC)} />
      <M k="mshoe" m="darksteel" make={() => [-.42, .42].flatMap(z => [bx([.2, .24, .12], [-.65, .74, z]), rb([.3, .07, .17], [-.65, .645, z])])} />
    </Moving>
    <M k="feet" m="enamelDark" make={() => [-.45, .45].flatMap(z => [rb([.22, .32, .2], [-2.23, .71, z]), rb([.26, .32, .2], [.18, .71, z])])} />
    <M k="rails" m="chrome" make={() => [-.42, .42].map(z => bx([1.95, .05, .07], [-1.0, .585, z]))} />
  </Part>
}
const CXC = AX + 2 * L

/* ---------- 頂出機構 ---------- */
function Ejector() {
  return <Part id="ejector" explode={[-.2, .1, 1.95]} label={[-.98, H - .1, .3]} view={[-.04, .1, 1]} dist={1.55}>
    <Moving>
      {/* 動模板內的頂出缸 */}
      <Cut at={[-.65, H, 0]}>
        <Turn pts={[[.028, -.745], [.1, -.745], [.1, -.56], [.028, -.56], [.028, -.585], [.078, -.585], [.078, -.72], [.028, -.72]]} axis="x" p={[0, H, 0]} m="darksteel" />
      </Cut>
      <Anim f={(o, t) => { o.position.x = ejector(t) }}>
        <Cyl a={[.075, .075, .026]} axis="x" p={[-.695, H, 0]} m="brass" />
        <Cyl a={[.027, .027, .2]} axis="x" p={[-.608, H, 0]} m="chrome" />
        {/* 頂出板與頂出銷 */}
        <Cut at={[PL - .25, H, 0]}><Mesh g={geo('ejplate', () => slabX(rect(.5, .48, 0, H), PL - .265, PL - .23))} m="darksteel" /></Cut>
        <M k="pins" m="chrome" make={() => [-.099, .099].flatMap(y => [cy(.0065, .23, [PL - .115, H + y, -.004], 'x', 10), cy(.014, .012, [PL - .226, H + y, -.004], 'x', 10)])} shadow={false} />
      </Anim>
      <M k="springs" m="steel" make={() => [-.2, .2].flatMap(y => range(5).map(i => torus(.03, .0055, [PL - .215 + i * .022, H + y, -.02], 'x')))} />
      {/* 頂出伺服馬達裝在動模板背面側邊，皮帶帶動中央的螺桿缸 */}
      <Turn pts={[[0, 0], [.07, 0], [.07, .17], [.05, .2], [0, .2]]} axis="x" p={[-.95, H, -.42]} m="graphite" />
      <Turn pts={disc(.08, .025)} axis="x" p={[-.757, H, -.42]} m="alu" />
      <Turn pts={disc(.045, .03)} axis="x" p={[-.785, H, -.42]} m="darksteel" /><Turn pts={disc(.062, .03)} axis="x" p={[-.785, H, 0]} m="darksteel" />
      <M k="ejbelt" m="rubber" make={() => [rod([-.785, H + .062, 0], [-.785, H + .045, -.42], .007), rod([-.785, H - .062, 0], [-.785, H - .045, -.42], .007)]} />
    </Moving>
  </Part>
}

/* ---------- 射出與螺桿驅動 ---------- */
function Drive() {
  const move = (o: THREE.Group, t: number) => { o.position.x = screwAt(t) }
  const pulley = (k: string, r: number) => <group><Turn pts={tube(r, .018, .06)} axis="x" m="darksteel" seg={32} /><M k={k} m="steel" shadow={false} make={() => range(4).map(i => new THREE.BoxGeometry(.07, r * .55, .025).translate(0, r * .55, 0).rotateX(i / 4 * PI * 2))} /></group>
  const servo = (len: number) => <><Turn pts={[[0, 0], [.13, 0], [.13, len], [.1, len + .03], [0, len + .03]]} axis="x" m="graphite" /><Turn pts={disc(.142, .035)} axis="x" p={[-.015, 0, 0]} m="alu" /><M k={'sfin' + len} m="anod" make={() => range(5).map(i => torus(.132, .008, [.05 + i * .05, 0, 0], 'x'))} /><Box a={[.09, .07, .09]} p={[len * .7, .15, 0]} m="alu" bevel={.012} /></>
  return <Part id="drive-unit" explode={[.45, .85, 0]} label={[3.62, 2.34, 0]} view={[.42, .36, 1]} dist={4.5}>
    {/* 前座（固定料管）、滾珠螺桿、後板 */}
    <Mesh g={geo('dfront', () => slabX(rect(.84, .98, 0, H), 2.82, 3.0, [circle(.085, 0, H)]))} m="enamel" />
    <Mesh g={geo('drear', () => slabX(rect(.84, .98, 0, H), 3.96, 4.08))} m="enamel" />
    <Bolts n={8} R={.23} size={.02} h={.02} p={[2.82, H, 0]} r={[0, 0, PI / 2]} />
    <M k="bscrew" m="chrome" make={() => [-.31, .31].map(z => cy(.04, 1.17, [3.57, H, z], 'x', 18))} />
    <M k="bthread" m="darksteel" shadow={false} make={() => [-.31, .31].flatMap(z => range(27).map(i => torus(.041, .0055, [3.02 + i * .035, H, z], 'x')))} />
    <M k="guidebar" m="steel" make={() => [-.34, .34].flatMap(y => [-.32, .32].map(z => cy(.028, 1.0, [3.48, H + y, z], 'x', 14)))} />
    {/* 移動推板：帶著螺桿前後移動，上面的馬達讓螺桿旋轉 */}
    <Anim f={move}>
      <Mesh g={geo('dpush', () => slabX(rect(.8, .9, 0, H), 3.13, 3.27, [circle(.06, 0, H)]))} m="steel" />
      <M k="bnut" m="brass" make={() => [-.31, .31].flatMap(z => [cy(.085, .1, [3.32, H, z], 'x', 20), cy(.1, .025, [3.28, H, z], 'x', 20)])} />
      <Turn pts={tube(.1, .055, .07)} axis="x" p={[3.11, H, 0]} m="darksteel" />
      <Anim f={(o, t) => { o.rotation.x = plast(t) * PI * 10 }} p={[3.33, H, 0]}>{pulley('pscrew', .16)}</Anim>
      <group position={[2.99, 2.06, 0]}>{servo(.3)}</group>
      <Box a={[.13, .16, .26]} p={[3.21, 1.96, 0]} m="enamelDark" bevel={.015} />
      <Anim f={(o, t) => { o.rotation.x = plast(t) * PI * 20 }} p={[3.33, 2.06, 0]}>{pulley('pmot', .08)}</Anim>
      <M k="pbelt" m="rubber" make={() => [-1, 1].map(s => rod([3.33, H + .02, s * .162], [3.33, 2.06, s * .082], .009)).concat([torus(.082, .009, [3.33, 2.06, 0], 'x', PI), torus(.162, .009, [3.33, H, 0], 'x', PI).translate(0, -H, 0).rotateX(PI).translate(0, H, 0)])} />
    </Anim>
    {/* 射出伺服馬達與後端皮帶 */}
    <group position={[3.54, 2.11, 0]}>{servo(.38)}</group><Box a={[.14, .14, .26]} p={[4.02, 1.99, 0]} m="enamelDark" bevel={.015} />
    <Anim f={(o, t) => { o.rotation.x = (SHOT - screwAt(t)) * 70 }} p={[4.14, 2.11, 0]}>{pulley('imot', .085)}</Anim>
    {[-.31, .31].map(z => <Anim key={z} f={(o, t) => { o.rotation.x = (SHOT - screwAt(t)) * 44 }} p={[4.14, H, z]}>{pulley('iscr', .135)}</Anim>)}
    <M k="ibelt" m="rubber" make={() => [-1, 1].flatMap(s => [rod([4.14, 2.11, s * .086], [4.14, H + .02, s * .446], .011), rod([4.14, H - .135, s * .31], [4.14, H - .135, 0], .011)]).concat([torus(.088, .011, [4.14, 2.11, 0], 'x', PI)])} />
    {/* 滑座與噴嘴接觸拉桿 */}
    <M k="saddle" m="enamelDark" make={() => [rb([1.42, .12, .86], [3.47, .71, 0]), rb([.2, .2, .7], [2.91, .87, 0]), rb([.14, .2, .7], [4.02, .87, 0])]} />
    <M k="srail" m="chrome" make={() => [-.36, .36].map(z => bx([2.6, .05, .07], [2.95, .585, z]))} />
    <M k="sshoe" m="darksteel" make={() => [2.95, 3.95].flatMap(x => [-.36, .36].map(z => rb([.22, .08, .15], [x, .63, z])))} />
    <Joined><M k="touch" m="chrome" make={() => [-.3, .3].map(z => cy(.026, 2.5, [1.57, 1.08, z], 'x', 14))} /><M k="touchc" m="darksteel" make={() => [-.3, .3].flatMap(z => [cy(.055, .42, [2.6, 1.08, z], 'x', 18), cy(.045, .08, [.36, 1.08, z], 'x', 6)])} /></Joined>
    <Plate lines={['SERVO INJECTION', 'SCREW Ø 45']} a={[.5, .18]} p={[3.55, .715, .435]} />
  </Part>
}

/* ---------- 機座、輸送帶、安全門、控制面板（不可點） ---------- */
const DOORS = [-2.45, -1.55, -.65, .25, 1.15, 2.05, 2.95, 3.85]
function Bed() {
  return <group>
    <M k="bed" m="white" make={() => [rb([7.42, .4, 1.34], [.75, .33, 0], .035)]} />
    <M k="trim" m="enamel" make={() => [rb([7.46, .06, 1.42], [.75, .53, 0], .012)]} />
    <M k="plinth" m="graphite" make={() => [bx([7.3, .05, 1.24], [.75, .11, 0])]} />
    <M k="doors" m="shell" make={() => DOORS.flatMap(x => [rb([.82, .31, .022], [x, .32, .672], .008), rb([.82, .31, .022], [x, .32, -.672], .008)])} />
    <M k="handles" m="chrome" make={() => DOORS.map(x => rb([.14, .024, .03], [x + .26, .41, .695], .008))} />
    <M k="vents" m="graphite" shadow={false} make={() => DOORS.filter((_, i) => i % 3 === 2).flatMap(x => range(5).map(i => bx([.34, .014, .006], [x - .12, .23 + i * .035, .686])))} />
    <M k="pads" m="darksteel" make={() => [-2.75, -1.5, -.2, 1.1, 2.4, 3.6, 4.3].flatMap(x => [-.55, .55].flatMap(z => [cy(.1, .035, [x, .018, z]), cy(.035, .08, [x, .065, z], 'y', 8)]))} />
    <Plate lines={['INJECTION MOLDING', 'CLAMP 150 t  TOGGLE']} a={[.66, .18]} p={[-2.42, .3, .685]} />
  </group>
}
/** 落下的成品與輸送帶 */
function Product() {
  const m = useCup(.135, .23), ref = useRef<THREE.Group>(null)
  const put = () => {
    const t = sim.t, age = (t - AT.drop + T) % T, o = ref.current!
    const x = PL - STROKE + .12, y1 = .746
    if (age < .45) { const u = age / .45; o.position.set(x, H + (y1 - H) * u * u, 0); o.rotation.set(0, 0, Math.sin(u * PI) * .5) }
    else { o.position.set(x, y1, (age - .45) * .2); o.rotation.set((age - .45) * 0, 0, 0) }
    o.visible = (age < .45 || o.position.z < 1.55) && (t < AT.inject || t >= AT.drop || age > .45)
  }
  useLayoutEffect(put, []); useFrame(put)
  return <group ref={ref} raycast={() => null}><mesh geometry={cupGeo()} material={m} rotation={[0, 0, -PI / 2]} castShadow raycast={() => null} /></group>
}
function Conveyor() {
  const x = -.61, done = usePlastic(RESIN)
  return <group>
    <M k="belt-top" m="rubber" make={() => [bx([.3, .03, 1.86], [x, .625, .6])]} />
    <M k="belt-frame" m="alu" make={() => [-.175, .175].map(q => rb([.035, .09, 1.92], [x + q, .625, .6], .008)).concat([cy(.038, .34, [x, .6, 1.54], 'x'), cy(.038, .34, [x, .6, -.33], 'x')])} />
    <M k="belt-legs" m="darksteel" make={() => [-.15, .15].flatMap(q => [bx([.04, .58, .04], [x + q, .3, 1.45]), bx([.09, .025, .09], [x + q, .015, 1.45])])} />
    <group position={[x, 0, 1.86]}>
      <M k="bin" m="teal" make={() => [bx([.52, .03, .48], [0, .03, 0]), bx([.52, .34, .025], [0, .2, -.23]), bx([.52, .34, .025], [0, .2, .23]), bx([.025, .34, .48], [-.248, .2, 0]), bx([.025, .34, .48], [.248, .2, 0])]} />
      {[[-.11, .11, -.08, .4], [.1, .14, .06, 1.9], [-.06, .24, .09, -.7], [.09, .27, -.09, 2.6], [-.12, .3, -.02, 1.2]].map(([px, py, pz, r], i) => <mesh key={i} geometry={cupGeo()} material={done} position={[px, py, pz]} rotation={[r, 0, r * .6]} raycast={() => null} />)}
    </group>
  </group>
}
function Gate() { // 安全門：合上外殼時關著，剖開時收掉（背面那片保留）
  const cut = useCutOn()
  const frame = (z: number) => <group>
    <M k={'gf' + z} m="white" make={() => [bx([2.72, .06, .05], [-1.02, 2.5, z]), bx([2.72, .06, .05], [-1.02, .6, z]), ...[-2.38, -1.02, .34].map(x => bx([.06, 1.9, .05], [x, 1.55, z]))]} />
  </group>
  return <group>
    {!cut && <>{frame(.74)}{[-1.7, -.34].map(x => <Box key={x} a={[1.3, 1.84, .014]} p={[x, 1.55, .74]} m="glass" shadow={false} />)}
      <M k="gh" m="graphite" make={() => [rb([.04, .36, .05], [-1.1, 1.55, .78]), rb([.04, .36, .05], [-.94, 1.55, .78])]} />
      <Plate lines={['SAFETY GATE', 'KEEP CLOSED']} a={[.4, .13]} p={[-.55, .78, .77]} fg="#23302f" bg="#efb91f" />
      <M k="gtop" m="white" make={() => [bx([2.72, .03, 1.5], [-1.02, 2.545, 0])]} /></>}
    {!cut && <Box a={[2.68, 1.84, .012]} p={[-1.02, 1.55, -.74]} m="glass" shadow={false} />}
    {!cut && frame(-.74)}
  </group>
}
function Panel() {
  return <group position={[4.3, 0, .93]} rotation={[0, -.28, 0]}>
    <M k="post" m="darksteel" make={() => [cy(.035, .92, [0, 1.0, -.08]), bx([.14, .1, .3], [0, .52, -.17]), bx([.09, .09, .14], [0, 1.45, -.06])]} />
    <Box a={[.56, .66, .11]} p={[0, 1.66, 0]} m="white" bevel={.035} />
    <Box a={[.48, .34, .02]} p={[0, 1.77, .056]} m="graphite" bevel={.008} />
    <Plate lines={['CYCLE  CLAMP › INJECT', 'HOLD › COOL › EJECT', 'MELT 230 °C  MOLD 40 °C']} a={[.43, .29]} p={[0, 1.77, .0675]} fg="#bff2ee" bg="#123038" />
    <M k="btns" m="grey" make={() => [-.17, -.07, .03].flatMap(x => [1.47, 1.54].map(y => cy(.026, .02, [x, y, .062], 'z', 14)))} />
    <Cyl a={[.04, .045, .045]} axis="z" p={[.16, 1.5, .075]} m="yellow" /><Cyl a={[.028, .028, .05]} axis="z" p={[.16, 1.5, .09]} m="orange" />
    <Cyl a={[.018, .018, .22]} p={[.22, 2.1, -.02]} m="darksteel" seg={8} />{(['lime', 'amber', 'grey'] as const).map((m, i) => <Cyl key={i} a={[.035, .035, .055]} p={[.22, 2.21 + i * .058, -.02]} m={m} seg={14} />)}
  </group>
}
function Scene() {
  const root = useRef<THREE.Group>(null)
  useLayoutEffect(() => trimShadows(root.current!, .16), [])
  return <group ref={root}>
    <Clock />
    <group raycast={() => null}><Bed /><Conveyor /><Gate /><Panel /><Product /></group>
    <Hopper /><Screw /><Barrel /><Nozzle /><Mold /><Cooling /><ToggleClamp /><TieBars /><Ejector /><Drive />
  </group>
}
const def: SceneDef = { Scene, pos: [1.85, 3.3, 8.6], target: [.66, 1.5, 0], aspect: 1.75, radius: 5.4, ground: 0 }
export default def
