/* 煉鋼廠園區（概念示意，非任何廠區配置）。流向呈 S 形：
   廢鋼場 → 電爐 → 精煉 → 連鑄（後排，向右）→ 熱軋（中排，向左）→ 冷軋鍍鋅（前排，向右）→ 出貨。左後方是高爐與轉爐對照。 */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Box, Ctx, Cyl, Mesh, Mover, Part, Pipe, Ring, Shell, Slab, Spin, geo, reduced, useMat, type MatName, type V3 } from '../../kit'
import { useStage } from '../../../store'
import { Cut, Turn, disc, tube } from '../../kit/solid'
import type { SceneDef } from '../../Stage'
import { M, Worker, around, bx, cy, merged, ring } from './geom'
import { Glows, ScrapHeap, latheLoop } from './melt'

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const { lerp, clamp, smoothstep } = THREE.MathUtils
const ss = (a: number, b: number, x: number) => smoothstep(x, a, b)

/* ================= 熱鋼的顏色：亮黃 → 橘 → 暗紅 → 鋼灰 ================= */
const STOPS: [number, number, number, number][] = [[0, .2, .215, .235], [.3, .3, .11, .1], [.52, .75, .06, .012], [.76, 1, .2, .015], [1, 1.05, .5, .07]]
const C = new THREE.Color()
function heatColor(t: number, out = C) {
  let i = 1; while (i < STOPS.length - 1 && t > STOPS[i][0]) i++
  const a = STOPS[i - 1], b = STOPS[i], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1)
  return out.setRGB(lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k))
}
/** 紅色比藍色多出越多就越自發光 */
function hotMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: .25, roughness: .6 })
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float hk = clamp((diffuseColor.r - diffuseColor.b) * 1.8, 0., 1.);\n totalEmissiveRadiance += diffuseColor.rgb * hk * 1.15;\n diffuseColor.rgb *= 1. - .9 * hk;') }
  m.customProgramCacheKey = () => 'steel-hot'
  return m
}
function useHotMat() {
  const dim = useContext(Ctx) === 'dim', hot = useMemo(hotMaterial, []), ghost = useMat('steel')
  useEffect(() => () => hot.dispose(), [hot])
  return dim ? ghost : hot
}
type Item = (i: number, o: THREE.Object3D) => number // 回傳熱度 0..1
/** 一批會動、帶溫度色的方塊（或圓柱、圓環） */
function Hot({ n, g, at, still = false }: { n: number; g: THREE.BufferGeometry; at: (t: number) => Item; still?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null), m = useHotMat(), clock = useRef(6.5), o = useMemo(() => new THREE.Object3D(), [])
  const draw = () => {
    const me = ref.current!, f = at(clock.current)
    for (let i = 0; i < n; i++) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); const h = f(i, o); o.updateMatrix(); me.setMatrixAt(i, o.matrix); me.setColorAt(i, heatColor(h)) }
    me.instanceMatrix.needsUpdate = true; me.instanceColor!.needsUpdate = true
  }
  useLayoutEffect(() => { draw(); ref.current!.computeBoundingSphere() }, [])
  useFrame((_, dt) => { if (reduced || still) return; clock.current += Math.min(dt, .1); draw() })
  return <instancedMesh ref={ref} args={[g, undefined, n]} material={m} castShadow frustumCulled={false} />
}
const unit = () => geo('steel-unitbox', () => new THREE.BoxGeometry(1, 1, 1))
/** 固定位置的熱件 */
const HotBox = ({ a, p, heat }: { a: V3; p: V3; heat: number }) => <Hot n={1} g={unit()} still at={() => (_, o) => { o.position.set(...p); o.scale.set(...a); return heat }} />

/** 柔光：[x, y, z, 半徑, 強度] */
function Glow({ at }: { at: [number, number, number, number, number][] }) {
  const t = useRef(0)
  useFrame((_, dt) => { if (!reduced) t.current += Math.min(dt, .1) })
  return <Glows update={list => list.forEach((o, i) => {
    const q = at[i]; if (!q) { o.k = 0; o.cover = 0; return }
    const f = 1 + .1 * Math.sin(t.current * (9 + i * 3.7) + i)
    o.p.set(q[0], q[1], q[2]); o.r = q[3]; o.color.setRGB(1.25, .48, .08); o.k = q[4] * f * .85; o.cover = q[4] * .26
  })} />
}

/* ================= 共用小物 ================= */
/** 兩支軌道 */
function Rail({ k, from, to, z, w = .9 }: { k: string; from: number; to: number; z: number; w?: number }) {
  const L = to - from, x = (from + to) / 2
  return <><M k={k + 'rail'} m="darksteel" make={() => [-w / 2, w / 2].map(d => bx([L, .1, .1], [x, .09, z + d]))} />
    <M k={k + 'tie'} m="concrete" make={() => range(Math.round(L / .6)).map(i => bx([.16, .04, w + .4], [from + .3 + i * .6, .02, z]))} /></>
}
/** 橋式天車 */
function Gantry({ k, x, z, w, d, h }: { k: string; x: number; z: number; w: number; d: number; h: number }) {
  return <><M k={k + 'col'} m="grey" make={() => [-w / 2, w / 2].flatMap(a => [-d / 2, d / 2].map(b => bx([.22, h, .22], [x + a, h / 2, z + b])))} />
    <M k={k + 'beam'} m="yellow" make={() => [-d / 2, d / 2].map(b => bx([w + .5, .3, .2], [x, h + .15, z + b]))} /></>
}
/** 鋼捲（軸向 z）：外圈、層紋合併成一個網格 */
const coilG = () => geo('steel-coil', () => merged([latheLoop([[[.22, -.4], [.62, -.4]], [[.62, -.4], [.62, .4]], [[.62, .4], [.22, .4]], [[.22, .4], [.22, -.4]]], 32).rotateX(Math.PI / 2),
  ...[.36, .5].flatMap(r => [-.41, .41].map(z => new THREE.TorusGeometry(r, .014, 6, 32).translate(0, 0, z))), new THREE.CylinderGeometry(.64, .64, .1, 32, 1, true).rotateX(Math.PI / 2)]))
function Coil({ p, r = 0, m = 'steel', s = 1 }: { p: V3; r?: number; m?: MatName; s?: number }) {
  return <Mesh g={coilG()} m={m} p={p} r={[0, r, 0]} s={s} />
}
function Truck({ p, r = 0 }: { p: V3; r?: number }) {
  return <group position={p} rotation={[0, r, 0]}>
    <Box a={[1.1, 1.1, 1.3]} p={[1.9, .98, 0]} m="teal" bevel={.18} /><Box shadow={false} a={[.05, .42, 1.1]} p={[2.45, 1.22, 0]} m="graphite" />
    <M k="truck-bed" m="darksteel" make={() => [bx([3.2, .16, 1.34], [-.35, .66, 0]), bx([4.2, .14, .7], [.2, .5, 0]), bx([.12, .5, 1.34], [1.22, .96, 0])]} />
    <M k="truck-wheel-roll" m="rubber" make={() => [1.9, -.7, -1.55].flatMap(x => [-.6, .6].map(z => cy(.34, .24, [x, .34, z], 20, Math.PI / 2)))} />
    <Coil p={[-1.25, 1.3, 0]} s={.9} /><Coil p={[.3, 1.3, 0]} s={.9} />
  </group>
}

/* ================= 1 廢鋼場：磁盤吊車、料籃 ================= */
function MagnetCrane() { // 磁盤從料堆吸起廢鋼，移到料籃放下
  const bridge = useRef<THREE.Group>(null), hook = useRef<THREE.Group>(null), rope = useRef<THREE.Mesh>(null), load = useRef<THREE.Group>(null), t = useRef(2.2), m = useMat('graphite')
  useFrame((_, dt) => {
    if (!reduced) t.current += Math.min(dt, .1)
    const u = t.current % 9, x = lerp(-18.2, -13, ss(1.8, 3.8, u) * (1 - ss(6, 8.2, u)))
    const y = 4 - 2.1 * (ss(0, .8, u) * (1 - ss(1, 1.8, u))) - 1.3 * (ss(3.9, 4.6, u) * (1 - ss(5.2, 5.9, u)))
    bridge.current!.position.x = x; hook.current!.position.y = y; rope.current!.position.y = (5.4 + y) / 2; rope.current!.scale.y = 5.4 - y; load.current!.visible = u > .9 && u < 4.7
  })
  return <group ref={bridge} position={[-15, 0, 1]}>
    <Box a={[.5, .36, 6.8]} p={[0, 5.55, 0]} m="yellow" bevel={.04} /><Box shadow={false} a={[.8, .4, .8]} p={[0, 5.3, 0]} m="darksteel" bevel={.04} />
    <mesh ref={rope} geometry={geo('steel-rope', () => new THREE.CylinderGeometry(.04, .04, 1, 6))} material={m} />
    <group ref={hook}><Turn pts={disc(.72, .3)} m="darksteel" seg={32} /><Ring a={[.6, .05]} r={[Math.PI / 2, 0, 0]} p={[0, .16, 0]} m="orange" /><Cyl shadow={false} a={[.12, .22, .26]} p={[0, .27, 0]} m="steel" />
      <group ref={load} position={[0, -.55, 0]}><ScrapHeap r={.75} h={.4} seed={41} /></group></group>
  </group>
}
function ScrapYard() {
  return <Part id="scrap-yard" explode={[-1.5, 1.2, 0]} label={[-18, 3.4, 1.5]} view={[.2, .62, 1]} dist={16}>
    <Slab a={[10.6, .08, 7.4]} p={[-16, .04, 1]} m="concrete" />
    <M k="yard-wall" m="concrete" make={() => [bx([10.6, 1.3, .25], [-16, .65, -2.7]), bx([.25, 1.3, 7.4], [-21.3, .65, 1]), bx([.18, .9, 4], [-17.6, .45, -.6])]} />
    <M k="yard-post" m="yellow" make={() => range(9).map(i => bx([.1, 1.5, .1], [-21 + i * 1.25, .75, -2.5]))} />
    <group position={[-19.4, .08, -.6]}><ScrapHeap r={2} h={1.5} seed={7} /></group>
    <group position={[-19.2, .08, 2.6]}><ScrapHeap r={2.1} h={1.2} seed={19} /></group>
    <group position={[-15.4, .08, -1]}><ScrapHeap r={2} h={1.1} seed={29} /></group>
    {/* 壓塊 */}
    <M k="bales" m="darksteel" make={() => range(9).map(i => bx([.7, .5, .7], [-16.7 + (i % 3) * .8, .34 + Math.floor(i / 6) * .5, 2.5 + (Math.floor(i / 3) % 2) * .8], (i * .37) % .3))} />
    {/* 裝料籃 */}
    <group position={[-12.8, 0, 1]}><Turn pts={tube(1.15, 1.05, 1.5)} p={[0, .83, 0]} m="enamel" seg={32} /><Ring a={[1.16, .06]} r={[Math.PI / 2, 0, 0]} p={[0, 1.55, 0]} m="darksteel" /><Ring a={[1.16, .06]} r={[Math.PI / 2, 0, 0]} p={[0, .2, 0]} m="darksteel" /><group position={[0, .1, 0]}><ScrapHeap r={1.15} h={1.3} seed={3} /></group></group>
    <Gantry k="yard" x={-16} z={1} w={9.6} d={6.6} h={5.5} />
    <MagnetCrane />
    <Worker p={[-12.2, .08, 3.6]} r={-.8} suit="orange" helmet="white" />
  </Part>
}

/* ================= 2 高爐與轉爐（對照路線） ================= */
const BF: [number, number] = [-17.5, -8.4]
const bfProfile: [number, number][] = [[2, .5], [2, 2.3], [2.45, 3.7], [2.45, 4.6], [1.45, 9.2], [1.45, 10]]
const bfR = (y: number) => { let i = 1; while (i < bfProfile.length - 1 && y > bfProfile[i][1]) i++; const [r0, y0] = bfProfile[i - 1], [r1, y1] = bfProfile[i]; return lerp(r0, r1, clamp((y - y0) / (y1 - y0), 0, 1)) }
const bfWall = (o: number, i: number) => latheLoop([...bfProfile.slice(1).map((p, k) => [[bfProfile[k][0] + o, bfProfile[k][1]], [p[0] + o, p[1]]] as [number, number][]),
  [[1.45 + o, 10], [1.45 + i, 10]], ...bfProfile.slice(1).map((p, k) => [[p[0] + i, p[1]], [bfProfile[k][0] + i, bfProfile[k][1]]] as [number, number][]).reverse(), [[2 + i, .5], [2 + o, .5]]], 40)
/** 爐料層：只填後半圓，剖開時看得到焦炭與礦石一層層交替 */
function burden(kind: number) {
  const list: THREE.BufferGeometry[] = []
  for (let k = kind, y = 2.7 + kind * .5; y < 9.3; k += 2, y += 1) {
    const s = new THREE.Shape(); s.absarc(0, 0, bfR(y + .25) - .18, 0, Math.PI, false)
    list.push(new THREE.ExtrudeGeometry(s, { depth: .5, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2).translate(0, y, 0))
  }
  return list
}
function Converter() { // 轉爐：梨形爐體剖開，氧槍由上方插入吹氧
  const lance = useRef<THREE.Group>(null), t = useRef(0)
  useFrame((_, dt) => { if (!reduced) t.current += Math.min(dt, .1); lance.current!.position.y = reduced ? 0 : 2.2 * ss(5, 6.4, t.current % 10) * (1 - ss(8.4, 9.8, t.current % 10)) })
  const shell = useMemo(() => latheLoop([[[0, 0], [1.1, 0]], [[1.1, 0], [1.6, .9]], [[1.6, .9], [1.6, 2.4]], [[1.6, 2.4], [.95, 3.6]], [[.95, 3.6], [.72, 3.6]], [[.72, 3.6], [1.3, 2.4]], [[1.3, 2.4], [1.3, 1]], [[1.3, 1], [.9, .3]], [[.9, .3], [0, .3]], [[0, .3], [0, 0]]], 40), [])
  const lining = useMemo(() => latheLoop([[[0, .3], [.9, .3]], [[.9, .3], [1.3, 1]], [[1.3, 1], [1.3, 2.4]], [[1.3, 2.4], [.72, 3.6]], [[.72, 3.6], [.56, 3.6]], [[.56, 3.6], [1.1, 2.4]], [[1.1, 2.4], [1.1, 1.05]], [[1.1, 1.05], [.78, .52]], [[.78, .52], [0, .52]], [[0, .52], [0, .3]]], 40), [])
  useEffect(() => () => { shell.dispose(); lining.dispose() }, [shell, lining])
  return <group position={[-11.4, 0, -8]}>
    <group position={[0, 1.2, 0]}>
      <Cut at={[0, 0, 0]} reach={1.8}><Mesh g={shell} m="enamelDark" /><Mesh g={lining} m="concrete" /></Cut>
      <Hot n={1} g={geo('steel-bofbath', () => { const s = new THREE.Shape(); s.absarc(0, 0, 1.06, 0, Math.PI, false); return new THREE.ExtrudeGeometry(s, { depth: .8, bevelEnabled: false }).rotateX(-Math.PI / 2) })} still at={() => (_, o) => { o.position.y = .56; return .9 }} />
      <Turn pts={tube(1.82, 1.58, .5)} p={[0, 1.7, 0]} m="darksteel" seg={40} />
    </group>
    {[-1, 1].map(s => <group key={s}><Cyl shadow={false} a={[.24, .24, .7]} axis="x" p={[s * 2.1, 2.9, 0]} m="steel" /><Box a={[.5, 2.9, 1.3]} p={[s * 2.55, 1.45, 0]} m="concrete" bevel={.06} /></group>)}
    <group ref={lance}><Cyl shadow={false} a={[.14, .14, 4.4]} p={[0, 5, 0]} m="steel" /><Cyl shadow={false} a={[.2, .14, .3]} p={[0, 2.85, 0]} m="copper" /><Pipe pts={[[0, 7.2, 0], [0, 7.6, 0], [1.4, 7.6, 0]]} d={.1} m="teal" /></group>
    <M k="bof-frame" m="grey" make={() => [bx([.22, 8, .22], [-2.6, 4, -1.6]), bx([.22, 8, .22], [2.6, 4, -1.6]), bx([5.4, .22, .22], [0, 8, -1.6]), bx([.18, .18, 1.6], [0, 8, -.8])]} />
    <Glow at={[[0, 3, 0, 2, .5], [0, 5, 0, 1.2, .2]]} />
  </group>
}
function BlastFurnace() {
  const wall = useMemo(() => bfWall(.3, 0), [])
  useEffect(() => () => wall.dispose(), [wall])
  const [X, Z] = BF
  return <Part id="blast-furnace" explode={[0, 1.5, -1.5]} label={[X + 2.9, 9.4, Z + .6]} view={[.25, .42, 1]} dist={27}>
    <group position={[X, 0, Z]}>
      <Turn pts={disc(2.7, .5)} p={[0, .25, 0]} m="concrete" seg={40} />
      <Cut at={[0, 0, 0]} reach={2.8}>
        <Mesh g={wall} m="darksteel" />
        <Turn pts={[[0, 10], [1.75, 10], [1.1, 10.9], [0, 10.9]]} m="grey" seg={32} />
      </Cut>
      <M k="bf-coke" m="graphite" make={() => burden(0)} />
      <M k="bf-ore" m="copper" make={() => burden(1)} />
      {/* 軟熔帶與爐缸鐵水 */}
      <Hot n={2} g={geo('steel-halfdisc', () => { const s = new THREE.Shape(); s.absarc(0, 0, 1, 0, Math.PI, false); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2) })} still at={() => (i, o) => { o.position.y = i ? 1.6 : .55; o.scale.set(1.95, i ? 1.1 : 1, 1.95); return i ? .55 : .95 }} />
      <M k="bf-rings" m="steel" make={() => [1.3, 4.1, 5.8, 7.5, 9.1].map(y => ring(bfR(y) + .33, .07, y, 48))} />
      {/* 熱風圍管與風口 */}
      <M k="bf-bustle" m="copper" make={() => [ring(2.85, .2, 2.9, 56), ...around(12, a => bx([.8, .14, .14], [2.55 * Math.cos(a), 2.5, 2.55 * Math.sin(a)], -a))]} />
      {/* 頂部煤氣上升管 */}
      <Pipe pts={[[-.9, 10.6, 0], [-.9, 12.2, 0], [0, 12.2, 0], [.9, 12.2, 0], [.9, 10.6, 0]]} d={.2} m="grey" bend={.4} />
      <Pipe pts={[[0, 12.2, 0], [0, 12.2, -1.8], [3.4, 6, -1.8], [3.4, .2, -1.8]]} d={.26} m="grey" bend={.6} />
      <M k="bf-deck" m="yellow" make={() => [ring(2.3, .05, 10.4, 48), ...around(12, a => cy(.03, .5, [2.3 * Math.cos(a), 10.15, 2.3 * Math.sin(a)], 6))]} />
      <Glow at={[[0, 1.3, .2, 2.3, .28], [0, 3, .2, 2.4, .2]]} />
    </group>
    {/* 熱風爐三座 */}
    <M k="stoves" m="enamel" make={() => range(3).flatMap(i => { const x = X - 2.6 + i * 1.75, z = Z - 3.1; return [new THREE.CylinderGeometry(.72, .78, 6, 28).translate(x, 3, z), new THREE.LatheGeometry([[.72, 6], [.6, 6.5], [.3, 6.82], [0, 6.9]].map(q => new THREE.Vector2(...q as [number, number])), 28).translate(x, 0, z)] })} />
    <M k="stove-rings" m="steel" make={() => range(3).flatMap(i => [2, 4.4].map(y => ring(.76, .05, y, 32).translate(X - 2.6 + i * 1.75, 0, Z - 3.1)))} />
    <Pipe pts={[[X - 2.6, 3.4, Z - 2.3], [X + 1.4, 3.4, Z - 2.3], [X + 1.4, 2.9, Z - 2]]} d={.18} m="copper" />
    {/* 上料斜橋與料車 */}
    <group position={[X - 3.5, 0, Z]}>
      <M k="bf-bridge" m="enamelDark" make={() => { const L = 10.9, a = 1.22; return [-.35, .35].map(z => bx([L, .14, .1], [1.9, 5.3, z], 0, a)).concat(range(12).map(i => bx([.08, .08, .7], [1.9 + (i - 5.5) * .9 * Math.cos(a), 5.3 + (i - 5.5) * .9 * Math.sin(a), 0]))) }} />
      <Mover path={[[.3, .9, 0], [3.4, 9.7, 0], [.3, .9, 0]]} speed={2} face={false}><Box shadow={false} a={[.8, .5, .6]} m="orange" bevel={.08} /></Mover>
    </group>
    {/* 鐵水車（魚雷車）往轉爐 */}
    <Rail k="torpedo" from={X + 1} to={-9.5} z={-6} />
    <group position={[-13.9, .15, -6]}><Turn pts={[[0, -1.2], [.3, -1.2], [.62, -.5], [.62, .5], [.3, 1.2], [0, 1.2]]} axis="x" p={[0, .7, 0]} m="darksteel" seg={24} /><M k="tc-wheel-roll" m="graphite" make={() => [-.9, -.55, .55, .9].flatMap(x => [-.45, .45].map(z => cy(.17, .12, [x, .17, z], 14, Math.PI / 2)))} /><Cyl shadow={false} a={[.22, .26, .2]} p={[0, 1.36, 0]} m="graphite" /><HotBox a={[.3, .04, .3]} p={[0, 1.47, 0]} heat={.9} /></group>
    <Converter />
    <Worker p={[-9.2, 0, -5]} r={-.4} suit="blue" helmet="yellow" />
  </Part>
}

/* ================= 廠房骨架 ================= */
/** 剖開的廠房：後牆、側牆、屋架；前面與屋頂敞開 */
function House({ k, x, z, w, d, h }: { k: string; x: number; z: number; w: number; d: number; h: number }) {
  return <>
    <Slab a={[w, .1, d]} p={[x, .05, z]} m="slab" />
    <Shell a={[w, h, d]} p={[x, h / 2 + .1, z]} open={['z+', 'y+', 'x+']} m="shell" th={.14} />
    <M k={k + 'frame'} m="grey" make={() => [...range(Math.round(w / 2.4) + 1).flatMap(i => { const a = x - w / 2 + .1 + i * (w - .2) / Math.round(w / 2.4); return [bx([.14, h, .14], [a, h / 2, z - d / 2 + .25]), bx([.1, .16, d * .45], [a, h, z - d / 2 + d * .22])] }), bx([w, .16, .14], [x, h, z - d / 2 + .25])]} />
    <M k={k + 'window'} m="graphite" make={() => range(Math.floor(w / 1.3)).map(i => bx([.8, .55, .04], [x - w / 2 + .85 + i * 1.3, h - .8, z - d / 2 + .16]))} />
  </>
}

/* ================= 3 電爐廠房 ================= */
function MiniEaf() {
  const tip = useRef<THREE.Group>(null), tilt = useRef<THREE.Group>(null), t = useRef(3)
  useFrame((_, dt) => {
    if (!reduced) t.current += Math.min(dt, .1)
    const u = t.current % 12
    tilt.current!.rotation.z = -.2 * ss(8.6, 9.6, u) * (1 - ss(10.6, 11.6, u)); tip.current!.position.y = 1 * ss(7.6, 8.4, u) * (1 - ss(11.4, 12, u)) + (reduced ? 0 : Math.sin(t.current * 5) * .03)
  })
  const body = useMemo(() => latheLoop([[[0, 0], [1.2, 0]], [[1.2, 0], [1.7, .6]], [[1.7, .6], [1.7, 1.9]], [[1.7, 1.9], [1.5, 1.9]], [[1.5, 1.9], [1.5, .9]], [[1.5, .9], [1.1, .4]], [[1.1, .4], [0, .4]], [[0, .4], [0, 0]]], 40), [])
  useEffect(() => () => body.dispose(), [body])
  return <group position={[-3.4, 1.1, -7.6]}>
    <M k="eaf-base" m="concrete" make={() => [bx([.5, 1.1, 2.6], [-1.3, -.55, 0]), bx([.5, 1.1, 2.6], [1.3, -.55, 0])]} />
    <group ref={tilt} position={[0, -.2, 0]}>
      <group position={[0, .2, 0]}>
        <Cut at={[0, 0, .5]} reach={1.6}><Mesh g={body} m="enamel" /><Turn pts={tube(1.74, 1.55, .1)} p={[0, 1.93, 0]} m="darksteel" seg={40} /></Cut>
        <Hot n={1} g={geo('steel-eafbath', () => new THREE.CylinderGeometry(1.34, 1.08, .34, 40))} still at={() => (_, o) => { o.position.y = .66; return .92 }} />
        <Cyl shadow={false} a={[.5, 1.72, .42]} open p={[0, 2.4, -.02]} m="enamelDark" />
        <Ring a={[1.72, .08]} r={[Math.PI / 2, 0, 0]} p={[0, 2.2, 0]} m="copper" />
        <group ref={tip}>
          {([[-.4, -.2], [.4, -.2], [0, .38]] as const).map(([x, z], i) => <Cyl key={i} a={[.15, .15, 2.7]} p={[x, 2.25, z]} m="graphite" />)}
          {[-.4, 0, .4].map((x, i) => <Box shadow={false} key={x} a={[.16, .18, 2.1]} p={[(x - 1.6) / 2, 3.4 + (i === 1 ? .25 : 0), (i === 1 ? .38 : -.2) / 2 - .9]} r={[0, Math.atan2(x + 1.6, (i === 1 ? .38 : -.2) + 1.8), 0]} m="copper" />)}
          <Box a={[.5, 2.6, .5]} p={[-1.7, 2.3, -1.85]} m="enamelDark" bevel={.05} />
        </group>
      </group>
    </group>
    <Glow at={[[0, 1.1, .4, 1.7, .55], [-.4, 1.05, -.2, .6, .6], [.4, 1.05, -.2, .6, .6], [0, 1.05, .38, .6, .6]]} />
  </group>
}
function EafBay() {
  return <Part id="eaf-bay" explode={[0, 2.2, 0]} label={[-3.4, 7.6, -8]} view={[.15, .45, 1]} dist={16}>
    <House k="eaf" x={-3} z={-8.2} w={9} d={5.6} h={6.4} />
    <MiniEaf />
    {/* 變壓器室與集塵管 */}
    <Box a={[1.6, 2.4, 1.8]} p={[-6.4, 1.3, -9.6]} m="white" bevel={.06} /><Box shadow={false} a={[.9, 1.3, .06]} p={[-6.4, 1.3, -8.68]} m="enamel" />
    {[-.2, 0, .2].map(d => <Pipe key={d} pts={[[-5.6, 2.3 + d, -9.3 + d], [-4.9, 2.5 + d, -9.2 + d], [-5, 4.6 + d, -9.5 + d]]} d={.07} m="rubber" bend={.6} />)}
    <Pipe pts={[[-2.9, 3.8, -8.3], [-2.9, 5.4, -8.6], [-.4, 5.4, -10.4], [.7, 5.4, -10.4], [.7, .1, -10.4]]} d={.34} m="darksteel" bend={.7} />
    <Box a={[1.8, .14, 1.3]} p={[-6.2, 3, -6.6]} m="darksteel" /><M k="eaf-deck" m="yellow" make={() => [bx([1.8, .05, .05], [-6.2, 3.9, -5.98]), ...range(4).map(i => bx([.05, .85, .05], [-7.05 + i * .56, 3.47, -5.98]))]} />
    <M k="eaf-leg" m="enamelDark" make={() => [-7, -5.4].flatMap(x => [-6.05, -7.15].map(z => bx([.12, 3, .12], [x, 1.5, z])))} />
    <Worker p={[-6.2, 3.07, -6.4]} r={.6} suit="orange" helmet="white" /><Worker p={[.2, .1, -6]} r={-1} suit="orange" helmet="white" />
  </Part>
}

/* ================= 4 盛鋼桶精煉爐 ================= */
function ladleGeo() { return geo('steel-cladle', () => latheLoop([[[0, 0], [.85, 0]], [[.85, 0], [1.05, 1.7]], [[1.05, 1.7], [.9, 1.7]], [[.9, 1.7], [.72, .18]], [[.72, .18], [0, .18]], [[0, .18], [0, 0]]], 32)) }
function LadlePot({ p, level = .75, cut = false }: { p: V3; level?: number; cut?: boolean }) {
  const inner = <Mesh g={ladleGeo()} m="enamelDark" />
  return <group position={p}>
    {cut ? <Cut at={[0, 0, .15]} reach={1.2}>{inner}</Cut> : inner}
    <Hot n={1} g={geo('steel-ladlebath', () => new THREE.CylinderGeometry(.87, .74, 1.3, 32))} still at={() => (_, o) => { o.position.y = .2 + .65 * level; o.scale.y = level; return .9 }} />
    <M k="pot-trim" m="steel" make={() => [ring(1.0, .05, 1.2, 40), ...[-1, 1].map(s => cy(.1, .3, [s * 1.12, 1.15, 0], 12, 0, Math.PI / 2))]} />
  </group>
}
function Car({ p, children }: { p: V3; children?: ReactNode }) {
  return <group position={p}>
    <Box a={[2.4, .24, 1.4]} p={[0, .42, 0]} m="yellow" bevel={.05} />
    <M k="ccar-wheel-roll" m="graphite" make={() => [-.85, .85].flatMap(x => [-.48, .48].map(z => cy(.22, .14, [x, .24, z], 16, Math.PI / 2)))} />
    <group position={[0, .54, 0]}>{children}</group>
  </group>
}
function LadleShuttle() { // 盛鋼桶台車：電爐 → 精煉位
  const g = useRef<THREE.Group>(null), t = useRef(6)
  useFrame((_, dt) => { if (!reduced) t.current += Math.min(dt, .1); const u = t.current % 12; g.current!.position.x = lerp(-1.6, 4.6, reduced || useStage.getState().part === 'ladle-furnace' ? 1 : ss(.5, 3.5, u) * (1 - ss(8.5, 11.5, u))) })
  return <group ref={g} position={[4.6, 0, -6.4]}><Car p={[0, 0, 0]}><LadlePot p={[0, 0, 0]} cut /></Car><Glow at={[[0, 2.3, 0, 1.2, .35]]} /></group>
}
function LadleFurnace() {
  return <Part id="ladle-furnace" explode={[0, 2.4, .5]} label={[4.6, 6.8, -7]} view={[.3, .4, 1]} dist={12}>
    <Slab a={[5.6, .1, 5.6]} p={[4.6, .05, -8.2]} m="slab" />
    <Rail k="lf" from={-1.8} to={7} z={-6.4} />
    <LadleShuttle />
    {/* 爐蓋、三電極、升降柱 */}
    <group position={[4.6, 0, -6.4]}>
      <Turn pts={[[.55, 2.55], [1.2, 2.55], [1.2, 2.72], [.55, 2.95]]} m="enamel" seg={36} />
      <Ring a={[1.2, .06]} r={[Math.PI / 2, 0, 0]} p={[0, 2.6, 0]} m="copper" />
      {([[-.26, -.14], [.26, -.14], [0, .24]] as const).map(([x, z], i) => <Cyl key={i} a={[.1, .1, 2.1]} p={[x, 3.3, z]} m="graphite" />)}
      <M k="lf-arm" m="copper" make={() => [-.26, 0, .26].map(x => bx([.12, .14, 2.3], [x, 4.15, -1.1]))} />
      <Box a={[.7, 3.6, .5]} p={[0, 2.6, -2.35]} m="enamelDark" bevel={.05} />
      <M k="lf-hang" m="grey" make={() => [bx([.14, 4.6, .14], [-1.6, 2.3, -1.2]), bx([.14, 4.6, .14], [1.6, 2.3, -1.2]), bx([3.4, .14, .14], [0, 4.6, -1.2]), bx([.06, 1.7, .06], [-.8, 3.6, 0]), bx([.06, 1.7, .06], [.8, 3.6, 0]), bx([1.8, .1, .1], [0, 4.45, 0]), bx([.1, .1, 1.2], [0, 4.55, -.6])]} />
    </group>
    {/* 合金料倉與溜管 */}
    {range(3).map(i => <group key={i} position={[2.8 + i * 1.3, 0, -10.2]}><Turn pts={[[0, 3], [.2, 3], [.55, 3.8], [.55, 5], [0, 5]]} m="enamel" seg={20} /><Box shadow={false} a={[.1, 3.6, .1]} p={[-.5, 1.8, 0]} m="grey" /><Box shadow={false} a={[.1, 3.6, .1]} p={[.5, 1.8, 0]} m="grey" /></group>)}
    <Pipe pts={[[4.1, 3, -10.2], [4.1, 2.9, -9], [4.1, 2.9, -7.4]]} d={.09} m="grey" />
    <Worker p={[6.6, .1, -7.8]} r={-.6} suit="blue" helmet="yellow" />
  </Part>
}

/* ================= 5 連續鑄造 ================= */
const CX = 10.6, CZ = -7
/** 鑄流中心線：結晶器垂直向下，再彎成水平往 +x */
const STRAND = (() => {
  const p = new THREE.CurvePath<THREE.Vector3>(), V = (x: number, y: number) => new THREE.Vector3(x, y, CZ), R = 3
  p.add(new THREE.LineCurve3(V(CX, 5), V(CX, .9 + R)))
  p.add(new THREE.CubicBezierCurve3(V(CX, .9 + R), V(CX, .9 + R * .45), V(CX + R * .45, .9), V(CX + R, .9)))
  p.add(new THREE.LineCurve3(V(CX + R, .9), V(19.6, .9)))
  return p
})()
const SLEN = STRAND.getLength(), CUT_U = (SLEN - 4.6) / SLEN
const strandHeat = (u: number) => u < CUT_U ? 1 - u / CUT_U * .42 : .56
function Caster() {
  const N = 66, tmp = useMemo(() => ({ p: new THREE.Vector3(), d: new THREE.Vector3() }), [])
  const rolls = useMemo(() => range(20).flatMap(i => {
    const u = (i + 1.6) / 24 * CUT_U * 1.08, p = STRAND.getPointAt(u), d = STRAND.getTangentAt(u), n = new THREE.Vector3(-d.y, d.x, 0)
    return [-1, 1].map(s => cy(.16, 1.5, [p.x + n.x * s * .34, p.y + n.y * s * .34, CZ], 12, Math.PI / 2))
  }), [])
  return <Part id="continuous-caster" explode={[0, 2.8, 0]} label={[12.6, 8.6, CZ]} view={[.05, .28, 1]} dist={18}>
    <Slab a={[11.6, .1, 5]} p={[15, .05, CZ]} m="slab" />
    {/* 澆鑄平台 */}
    <M k="cc-deck" m="darksteel" make={() => [bx([2.2, .16, 3], [8.9, 5, CZ]), bx([3.4, .16, .8], [10.6, 5, CZ - 1.6])]} />
    <M k="cc-leg" m="enamelDark" make={() => [8, 9.6, 11.6].flatMap(x => [-1.4, -2.1].map(d => bx([.18, 5, .18], [x, 2.5, CZ + d]))).concat([bx([.18, 5, .18], [8, 2.5, CZ + 1.3])])} />
    <M k="cc-rail" m="yellow" make={() => [bx([5.4, .06, .06], [10.2, 6, CZ - 2]), ...range(8).map(i => bx([.05, 1, .05], [7.6 + i * .74, 5.55, CZ - 2]))]} />
    {/* 回轉台與兩個盛鋼桶 */}
    <Cyl a={[.4, .55, 6.6]} p={[8.4, 3.3, CZ]} m="enamelDark" />
    <Box a={[4.6, .4, .5]} p={[8.4, 6.5, CZ]} m="yellow" bevel={.08} />
    <LadlePot p={[10.6, 5.95, CZ]} level={.6} /><LadlePot p={[6.2, 5.95, CZ]} level={.25} />
    {/* 澆注水口 → 分鋼槽 → 結晶器 */}
    <HotBox a={[.09, .75, .09]} p={[10.6, 5.75, CZ]} heat={1} />
    <Box a={[1.9, .5, .9]} p={[10.6, 5.15, CZ]} m="enamel" bevel={.1} /><HotBox a={[1.6, .05, .62]} p={[10.6, 5.42, CZ]} heat={.95} />
    <Turn pts={[[.34, -.3], [.6, -.3], [.6, .3], [.34, .3]]} p={[CX, 4.45, CZ]} m="copper" seg={4} />
    {/* 鑄流（由亮轉暗） */}
    <Hot n={N} g={unit()} at={t => (i, o) => {
      const u = (i + .5) / N, m = STRAND.getPointAt(u, tmp.p), d = STRAND.getTangentAt(u, tmp.d), L = SLEN / N
      o.position.copy(m); o.rotation.z = Math.atan2(d.y, d.x)
      const phase = (u * SLEN - t * .7) % 2.4, gap = u > CUT_U && ((phase + 2.4) % 2.4) < .28
      o.scale.set(gap ? .001 : L * 1.06, .34, .95)
      return strandHeat(u)
    }} />
    <M k="cc-rolls" m="steel" make={() => rolls} />
    <M k="cc-rollframe" m="enamel" make={() => [-.85, .85].flatMap(d => [bx([5.8, .16, .1], [16.9, .5, CZ + d]), ...range(5).map(i => bx([.14, .5, .1], [14.3 + i * 1.3, .25, CZ + d]))])} />
    <M k="cc-outroll" m="darksteel" make={() => range(10).map(i => cy(.14, 1.6, [14.2 + i * .6, .58, CZ], 12, Math.PI / 2))} />
    {/* 二次冷卻室（後半） */}
    <Box a={[.14, 3.4, 2]} p={[9.6, 2.2, CZ - .4]} m="grey" /><Box a={[2.6, 3.4, .14]} p={[11, 2.2, CZ - 1.35]} m="grey" />
    <M k="cc-spray" m="teal" make={() => range(5).map(i => cy(.04, 1.3, [9.95 + i * i * .07, 3.9 - i * .62, CZ - .65], 8, Math.PI / 2))} />
    {/* 火焰切割 */}
    <group position={[STRAND.getPointAt(CUT_U).x, 0, CZ]}>
      <M k="cc-torch" m="orange" make={() => [bx([.2, 2, .2], [0, 1, -1.05]), bx([.2, 2, .2], [0, 1, 1.05]), bx([.3, .26, 2.3], [0, 2, 0])]} />
      <Box shadow={false} a={[.26, .4, .26]} p={[0, 1.7, 0]} m="darksteel" /><Cyl shadow={false} a={[.05, .03, .4]} p={[0, 1.35, 0]} m="copper" />
      <Glow at={[[0, 1.1, .2, .55, .9]]} />
    </group>
    <Glow at={[[CX, 5.6, CZ + .4, 1.1, .5], [6.2, 7.7, CZ, 1, .3], [10.6, 7.8, CZ, 1.1, .35], [13, 1, CZ + .5, 1.6, .2]]} />
    <Worker p={[8.6, 5.08, CZ + 1.1]} r={1.2} suit="orange" helmet="white" />
  </Part>
}

/* ================= 6 熱軋 ================= */
const HZ = 1.2
/** 中排由右往左：加熱爐 → 粗軋 → 精軋列 → 噴水冷卻 → 盤捲 */
function Stand({ x, z, h = 2.4, roll = .34, m = 'enamel' as MatName, k }: { x: number; z: number; h?: number; roll?: number; m?: MatName; k: string }) {
  const g = geo(`steel-roll${roll}`, () => merged([new THREE.CylinderGeometry(roll, roll, 1.5, 24).rotateX(Math.PI / 2), bx([.06, roll * 1.7, .04], [0, 0, .76])]))
  return <group position={[x, 0, z]}>
    <M k={k + 'housing'} m={m} make={() => [-.85, .85].flatMap((d): THREE.BufferGeometry[] => [bx([.55, h, .22], [0, h / 2, d]), bx([.7, .2, .34], [0, .1, d])]).concat([bx([.6, .3, 1.92], [0, h, 0]), cy(.18, .5, [0, h + .38, 0], 16)])} />
    {[1, -1].map(s => <group key={s} position={[0, 1 + s * (roll + .06), 0]}><Spin axis="z" speed={s * 4}><Mesh g={g} m="chrome" /></Spin></group>)}
  </group>
}
function HotStrip() {
  const N = 90, X0 = -4.6, X1 = 14
  return <Hot n={N} g={unit()} at={t => (i, o) => {
    const L = (X1 - X0) / N, x = X0 + (i + .5) * L
    // 粗軋前是厚板坯（一段段），之後越軋越薄越長
    const thick = x > 9.2 ? .3 : x > 6.6 ? .18 : x > 4 ? .11 : .06
    const phase = ((x + t * 1.1) % 3.2 + 3.2) % 3.2, gap = x > 9 && phase < .55
    o.position.set(x, 1, HZ); o.scale.set(gap ? .001 : L * 1.08, thick, 1.05)
    return x > 9.2 ? .72 : .9 - (9.2 - x) / 13.8 * .42 - (x < 1.5 ? .1 : 0)
  }} />
}
function Coiler() { // 捲筒上的鋼捲越捲越大
  const g = useRef<THREE.Group>(null), t = useRef(5.5)
  useFrame((_, dt) => { if (!reduced) t.current += Math.min(dt, .1); const k = .45 + .55 * ((t.current % 9) / 9); g.current!.scale.set(k * 1.25, k * 1.25, 1.3) })
  return <group position={[-5.4, 1, HZ]}>
    <group ref={g}><Hot n={1} g={coilG()} still at={() => () => .55} /></group>
    <Cyl a={[.2, .2, 2]} axis="z" m="darksteel" />
    <Box a={[.7, 1.3, .3]} p={[0, -.35, -1.1]} m="enamel" bevel={.06} />
    <Glow at={[[0, 0, .6, 1, .25]]} />
  </group>
}
function Sprays() {
  const ref = useRef<THREE.InstancedMesh>(null), t = useRef(0), o = useMemo(() => new THREE.Object3D(), []), m = useMat('water'), n = 120
  const draw = () => { const me = ref.current!; for (let i = 0; i < n; i++) { const k = (t.current * 1.8 + i * .618) % 1; o.position.set(-3.4 + (i % 8) * .5, 2.25 - k * 1.15, HZ - .45 + ((i * 7) % 10) * .1); o.scale.set(1, 1 + k, 1); o.updateMatrix(); me.setMatrixAt(i, o.matrix) } me.instanceMatrix.needsUpdate = true }
  useLayoutEffect(() => { draw(); ref.current!.computeBoundingSphere() }, [])
  useFrame((_, dt) => { if (reduced) return; t.current += Math.min(dt, .1); draw() })
  return <instancedMesh ref={ref} args={[geo('steel-drop', () => new THREE.BoxGeometry(.035, .12, .035)), undefined, n]} material={m} frustumCulled={false} />
}
function HotRolling() {
  return <Part id="hot-rolling" explode={[0, 2, 1]} label={[8.4, 3.3, HZ + .4]} view={[-.12, .55, 1]} dist={29}>
    <Slab a={[25.6, .1, 4.2]} p={[6.6, .05, HZ]} m="slab" />
    {/* 由連鑄接過來的橫移台 */}
    <M k="hr-transfer" m="darksteel" make={() => [-.55, .55].map(d => bx([.14, .22, 6.6], [18.7 + d, .6, -2.9])).concat(range(6).map(i => bx([1.5, .5, .14], [18.7, .25, -6 + i * 1.25])))} />
    <Hot n={3} g={unit()} at={t => (i, o) => { const u = (t * .09 + i / 3) % 1; o.position.set(18.7, .88, -6.6 + u * 7.8); o.scale.set(1.9, .3, .95); return .56 - u * .1 }} />
    {/* 加熱爐：剖開看得到爐內鋼胚 */}
    <Cut at={[16.4, 0, HZ + .55]} reach={1.4}>
      <M k="hr-furnace" m="concrete" make={() => [bx([4.6, .7, 2.6], [16.4, .35, HZ]), bx([4.6, 1.5, .28], [16.4, 1.45, HZ - 1.16]), bx([4.6, 1.5, .28], [16.4, 1.45, HZ + 1.16]), bx([4.6, .3, 2.6], [16.4, 2.35, HZ])]} />
    </Cut>
    <Hot n={5} g={unit()} at={t => (i, o) => { const u = (t * .05 + i / 5) % 1; o.position.set(18.3 - u * 3.8, .92, HZ); o.scale.set(.55, .3, 1.7); return .5 + u * .46 }} />
    <M k="hr-fframe" m="darksteel" make={() => [...range(5).map(i => bx([.12, 1.9, .06], [14.2 + i * 1.1, 1.5, HZ - 1.33])), bx([4.7, .12, 2.7], [16.4, 2.54, HZ])]} />
    <M k="hr-duct" m="darksteel" make={() => [cy(.3, 2.6, [17.8, 3.8, HZ - .6], 16), cy(.36, .12, [17.8, 5.1, HZ - .6], 16)]} />
    <Glow at={[[16.4, 1.3, HZ + .7, 2, .45], [14, 1.1, HZ + .6, .9, .4]]} />
    {/* 輥道 */}
    <M k="hr-rolls" m="darksteel" make={() => range(31).map(i => cy(.13, 1.4, [-4.4 + i * .6, .84, HZ], 12, Math.PI / 2))} />
    <M k="hr-rollframe" m="enamelDark" make={() => [-.78, .78].flatMap(d => [bx([18.4, .14, .08], [4.6, .72, HZ + d]), ...range(10).map(i => bx([.14, .7, .08], [-4.3 + i * 1.98, .36, HZ + d]))])} />
    <Stand k="rough" x={11.4} z={HZ} h={3} roll={.5} />
    {range(5).map(i => <Stand key={i} k={'fin' + i} x={7.4 - i * 1.35} z={HZ} h={2.5} />)}
    <HotStrip />
    {/* 噴水冷卻集管 */}
    <M k="hr-header" m="teal" make={() => range(8).map((i): THREE.BufferGeometry => cy(.07, 1.7, [-3.4 + i * .5, 2.3, HZ], 8, Math.PI / 2)).concat([bx([3.9, .1, .1], [-1.65, 2.3, HZ - .9]), bx([.1, 2.3, .1], [-3.6, 1.15, HZ - .9]), bx([.1, 2.3, .1], [.3, 1.15, HZ - .9])])} />
    <Sprays />
    <Coiler />
    {range(2).map(i => <group key={i} position={[-5.6 + i * 1.5, .7, -1.6]}><Hot n={1} g={coilG()} still at={() => () => .3 - i * .12} /><Box shadow={false} a={[1, .2, 1]} p={[0, -.62, 0]} m="concrete" /></group>)}
    <Worker p={[12.8, .1, 3]} r={-2.6} suit="blue" helmet="yellow" /><Worker p={[2.2, .1, 3]} r={2.8} suit="orange" helmet="white" />
  </Part>
}

/* ================= 7 冷軋與鍍鋅 ================= */
const LZ = 8.4
/** 鋼帶路徑：[x, y]；酸洗 → 冷軋 → 退火爐 → 鋅鍋 → 冷卻塔 → 收捲 */
const WEB: [number, number][] = [[-14.6, 1.1], [-13.4, 1.1], [-12.8, .62], [-10.6, .62], [-10, 1], [-8.8, 1], [-5.6, 1], [-4.9, 3.3], [-4.3, .9], [-3.7, 3.3], [-3.1, .9], [-2.5, 3.3], [-1.6, 2.6], [-.6, .55], [.1, .55], [.5, 4.6], [1.7, 4.6], [2.1, 1], [3.6, 1]]
function Web() {
  return <M k="cr-web" m="chrome" make={() => WEB.slice(1).map((b, i) => { const a = WEB[i], dx = b[0] - a[0], dy = b[1] - a[1]; return bx([Math.hypot(dx, dy) + .02, .04, 1.05], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, LZ], 0, Math.atan2(dy, dx)) })} />
}
function Marks() { // 鋼帶上的反光刻痕，看得出在走
  const n = 26, ref = useRef<THREE.InstancedMesh>(null), t = useRef(0), o = useMemo(() => new THREE.Object3D(), []), m = useMat('white')
  const path = useMemo(() => { const c = [0]; WEB.slice(1).forEach((b, i) => c.push(c[i] + Math.hypot(b[0] - WEB[i][0], b[1] - WEB[i][1]))); return c }, [])
  const draw = () => {
    const me = ref.current!, L = path[path.length - 1]
    for (let i = 0; i < n; i++) { const s = (t.current * 1.6 + i * L / n) % L; let k = 1; while (k < path.length - 1 && path[k] < s) k++
      const a = WEB[k - 1], b = WEB[k], u = (s - path[k - 1]) / (path[k] - path[k - 1])
      o.position.set(lerp(a[0], b[0], u), lerp(a[1], b[1], u), LZ); o.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]); o.updateMatrix(); me.setMatrixAt(i, o.matrix) }
    me.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => { draw(); ref.current!.computeBoundingSphere() }, [])
  useFrame((_, dt) => { if (reduced) return; t.current += Math.min(dt, .1); draw() })
  return <instancedMesh ref={ref} args={[geo('steel-mark', () => new THREE.BoxGeometry(.09, .056, 1.07)), undefined, n]} material={m} frustumCulled={false} />
}
function ColdCoating() {
  return <Part id="cold-coating" explode={[-1, 1.6, 1.8]} label={[-7.6, 3.9, LZ]} view={[-.1, .42, 1]} dist={18}>
    <Slab a={[21, .1, 4.2]} p={[-5.6, .05, LZ]} m="slab" />
    {/* 開捲 */}
    <group position={[-14.7, 1.1, LZ]}><Spin axis="z" speed={-1.6}><Coil p={[0, 0, 0]} s={1.15} /></Spin><Box shadow={false} a={[.6, 1, .3]} p={[0, -.55, -.9]} m="enamel" bevel={.05} /></group>
    {/* 酸洗槽（剖開看得到酸液） */}
    <Cut at={[-11.7, 0, LZ + .25]} reach={1}>
      <M k="pickle" m="enamel" make={() => [bx([2.6, .2, 1.6], [-11.7, .2, LZ]), bx([2.6, .7, .14], [-11.7, .65, LZ - .73]), bx([2.6, .7, .14], [-11.7, .65, LZ + .73]), bx([.14, .7, 1.6], [-13, .65, LZ]), bx([.14, .7, 1.6], [-10.4, .65, LZ])]} />
    </Cut>
    <Box shadow={false} a={[2.4, .4, .9]} p={[-11.7, .52, LZ - .2]} m="water" />
    {/* 冷軋機 */}
    {[-9.2, -7.9, -6.6].map((x, i) => <Stand key={x} k={'cold' + i} x={x} z={LZ} h={2.2} roll={.28} m="teal" />)}
    {/* 退火爐：外殼剖開看得到上下穿行的鋼帶 */}
    <Cut at={[-3.6, 0, LZ + .1]} reach={1.5}>
      <M k="anneal" m="white" make={() => [bx([3.3, 3.4, .16], [-3.7, 2.15, LZ - .82]), bx([3.3, 3.4, .16], [-3.7, 2.15, LZ + .82]), bx([3.3, .2, 1.8], [-3.7, 3.95, LZ]), bx([3.3, .2, 1.8], [-3.7, .45, LZ]), bx([.14, 2.1, 1.8], [-5.35, 2.8, LZ]), bx([.14, 2.1, 1.8], [-2.05, 1.75, LZ])]} />
    </Cut>
    <M k="anneal-rolls" m="steel" make={() => [[-4.9, 3.42], [-4.3, .78], [-3.7, 3.42], [-3.1, .78], [-2.5, 3.42]].map(([x, y]) => cy(.14, 1.3, [x, y, LZ], 14, Math.PI / 2))} />
    <HotBox a={[2.9, .08, .08]} p={[-3.7, 1.9, LZ - .68]} heat={.6} /><HotBox a={[2.9, .08, .08]} p={[-3.7, 2.7, LZ - .68]} heat={.6} />
    {/* 鍍鋅鍋：剖開看得到鋼帶繞過沉沒輥 */}
    <Cut at={[-.25, 0, LZ + .2]} reach={1.2}>
      <M k="zinc-pot" m="darksteel" make={() => [bx([1.9, .16, 1.7], [-.25, .18, LZ]), bx([1.9, .9, .2], [-.25, .66, LZ - .76]), bx([1.9, .9, .2], [-.25, .66, LZ + .76]), bx([.2, .9, 1.7], [-1.2, .66, LZ]), bx([.2, .9, 1.7], [.7, .66, LZ])]} />
    </Cut>
    <Box shadow={false} a={[1.7, .62, 1.1]} p={[-.25, .57, LZ - .12]} m="alu" /><Cyl shadow={false} a={[.16, .16, 1.4]} axis="z" p={[-.25, .5, LZ]} m="steel" />
    {/* 氣刀與冷卻塔 */}
    <M k="cool-tower" m="grey" make={() => [.05, 2.15].flatMap(x => [-.85, .85].map(z => bx([.14, 5, .14], [x, 2.5, LZ + z]))).concat([1.8, 3.4, 5].flatMap(y => [bx([2.24, .1, .1], [1.1, y, LZ - .85])]))} />
    <Box shadow={false} a={[.3, .14, 1.5]} p={[.2, 1.45, LZ - .02]} m="copper" />
    <M k="top-roll" m="darksteel" make={() => [[.65, 4.45], [1.55, 4.45], [2.25, .85]].map(([x, y]) => cy(.15, 1.4, [x, y, LZ], 14, Math.PI / 2))} />
    <Web /><Marks />
    <group position={[4.2, 1, LZ]}><Spin axis="z" speed={-2}><Coil p={[0, 0, 0]} m="alu" /></Spin><Box shadow={false} a={[.6, .9, .3]} p={[0, -.5, -.9]} m="enamel" bevel={.05} /></group>
    <Worker p={[-12.6, .1, LZ + 1.8]} r={2.9} suit="blue" helmet="yellow" /><Worker p={[2.8, .1, LZ + 1.7]} r={-2.8} suit="orange" helmet="white" />
  </Part>
}

/* ================= 8 裁剪與出貨 ================= */
function Shear() { // 剪床：刀座起落
  const g = useRef<THREE.Group>(null), t = useRef(.4)
  useFrame((_, dt) => { if (!reduced) t.current += Math.min(dt, .1); const u = (t.current % 1.8) / 1.8; g.current!.position.y = reduced ? .2 : .42 * (1 - ss(0, .12, u) * (1 - ss(.16, .5, u))) })
  return <group position={[10.3, 0, LZ]}>
    <M k="shear-frame" m="enamel" make={() => [-.85, .85].map(z => bx([.7, 2.1, .28], [0, 1.05, z])).concat([bx([.8, .34, 2], [0, 2.2, 0]), bx([.5, .76, 1.45], [0, .38, 0])])} />
    <group ref={g}><Box a={[.3, .5, 1.4]} p={[0, 1.3, 0]} m="darksteel" bevel={.04} /><Box shadow={false} a={[.06, .14, 1.4]} p={[.1, 1, 0]} m="chrome" /></group>
    <Cyl shadow={false} a={[.12, .12, .5]} p={[0, 2.55, 0]} m="steel" />
  </group>
}
function CoilCrane() {
  const g = useRef<THREE.Group>(null), t = useRef(3)
  useFrame((_, dt) => { if (!reduced) t.current += Math.min(dt, .1); g.current!.position.x = 14.9 + 2.3 * Math.sin(t.current * .35) })
  return <group ref={g} position={[15, 0, LZ - .4]}>
    <Box a={[.45, .3, 4.2]} p={[0, 4.75, 0]} m="yellow" bevel={.04} /><Cyl shadow={false} a={[.04, .04, 1.3]} p={[0, 3.95, 0]} m="graphite" />
    <M k="chook" m="orange" make={() => [bx([.2, .18, 1.25], [0, 3.25, 0]), bx([.14, .75, .1], [0, 2.9, .62]), bx([.14, .1, .4], [0, 2.55, .45]), bx([.14, .75, .1], [0, 2.9, -.62])]} />
    <Coil p={[0, 2.72, 0]} s={.85} />
  </group>
}
function FinishingDock() {
  return <Part id="finishing-dock" explode={[2.2, 1.4, 1.8]} label={[10.6, 4, LZ + .6]} view={[.25, .5, 1]} dist={17}>
    <Slab a={[14.6, .1, 6.2]} p={[14.4, .05, LZ + .6]} m="concrete" />
    {/* 裁剪線 */}
    <group position={[8, 1, LZ]}><Spin axis="z" speed={-2}><Coil p={[0, 0, 0]} /></Spin><Box shadow={false} a={[.6, .9, .3]} p={[0, -.5, -.9]} m="enamel" bevel={.05} /></group>
    <M k="slit-table" m="darksteel" make={() => [...range(9).map(i => cy(.11, 1.35, [8.9 + i * .34 + (i > 3 ? .5 : 0), .84, LZ], 10, Math.PI / 2)), ...[-.72, .72].flatMap(d => [bx([3.6, .1, .07], [10.3, .73, LZ + d]), bx([.1, .7, .07], [8.9, .36, LZ + d]), bx([.1, .7, .07], [11.9, .36, LZ + d])])]} />
    <Box shadow={false} a={[3.4, .03, 1.05]} p={[10.3, .97, LZ]} m="chrome" />
    <Shear />
    {range(4).map(i => <Box key={i} a={[1.15, .05, 1.05]} p={[12.6, .2 + i * .07, LZ]} m="steel" />)}
    {/* 鋼捲庫與天車 */}
    <Gantry k="dock" x={15} z={LZ - .4} w={6} d={4} h={4.6} />
    {range(8).map(i => <group key={i} position={[13.5 + (i % 4) * 1.45, .72, LZ - 1.9 + Math.floor(i / 4) * 1.15]}><Coil p={[0, 0, 0]} s={.9} m={i % 3 ? 'steel' : 'alu'} /><Box shadow={false} a={[1.1, .16, .8]} p={[0, -.56, 0]} m="graphite" /></group>)}
    <CoilCrane />
    <Truck p={[17.6, .08, LZ + 2.6]} /><Truck p={[10.6, .08, LZ + 2.8]} r={Math.PI} />
    <Worker p={[13.6, .1, LZ + 2.2]} r={.3} suit="orange" helmet="white" /><Worker p={[20.6, .1, LZ + 1]} r={-1.4} suit="blue" helmet="yellow" />
  </Part>
}

/* ================= 地面與流向 ================= */
const FLOWS: { m: MatName; pts: [number, number][] }[] = [
  { m: 'teal', pts: [[-11.2, 1], [-8.6, 1], [-8.6, -5], [-6.6, -5]] },                    // 廢鋼 → 電爐
  { m: 'orange', pts: [[-2.4, -4.6], [3.4, -4.6]] },                                     // 電爐 → 精煉
  { m: 'orange', pts: [[5.8, -4.6], [8.4, -4.6], [8.4, -5.4]] },                          // 精煉 → 連鑄
  { m: 'orange', pts: [[20.4, -6.6], [20.4, -1.2]] },                                    // 連鑄 → 熱軋
  { m: 'teal', pts: [[-6.8, 2.4], [-9, 2.4], [-9, 5.6], [-14.8, 5.6], [-14.8, 6.8]] },     // 熱軋 → 冷軋
  { m: 'teal', pts: [[5.4, 10], [7.4, 10]] },                                             // 冷軋 → 出貨
  { m: 'grey', pts: [[-8.8, -10], [-7.8, -11.6], [4.6, -11.6], [4.6, -11]] },             // 轉爐 → 精煉（對照）
]
function Flow({ m, pts }: { m: MatName; pts: [number, number][] }) {
  const cum = useMemo(() => { const c = [0]; pts.slice(1).forEach((b, i) => c.push(c[i] + Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]))); return c }, [pts])
  const L = cum[cum.length - 1], n = Math.max(2, Math.floor(L / .9)), ref = useRef<THREE.InstancedMesh>(null), t = useRef(0), o = useMemo(() => new THREE.Object3D(), []), mat = useMat(m)
  const g = geo('steel-chevron', () => new THREE.ExtrudeGeometry(new THREE.Shape([[.26, 0], [-.06, .34], [-.26, .34], [.06, 0], [-.26, -.34], [-.06, -.34]].map(p => new THREE.Vector2(...p as [number, number]))), { depth: .05, bevelEnabled: false }).rotateX(-Math.PI / 2))
  const draw = () => {
    const me = ref.current!
    for (let i = 0; i < n; i++) { const s = (t.current * .9 + i * L / n) % L; let k = 1; while (k < cum.length - 1 && cum[k] < s) k++
      const a = pts[k - 1], b = pts[k], u = (s - cum[k - 1]) / (cum[k] - cum[k - 1])
      o.position.set(lerp(a[0], b[0], u), .12, lerp(a[1], b[1], u)); o.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); o.updateMatrix(); me.setMatrixAt(i, o.matrix) }
    me.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => { draw(); ref.current!.computeBoundingSphere() }, [])
  useFrame((_, dt) => { if (reduced) return; t.current += Math.min(dt, .1); draw() })
  return <instancedMesh ref={ref} args={[g, undefined, n]} material={mat} frustumCulled={false} raycast={() => null} />
}
function Scene() {
  return <>
    <group raycast={() => null}>
      <Slab a={[45, .3, 26]} p={[0, -.16, 0]} grid={2} />
      {FLOWS.map((f, i) => <Flow key={i} {...f} />)}
    </group>
    <ScrapYard />
    <BlastFurnace />
    <EafBay />
    <LadleFurnace />
    <Caster />
    <HotRolling />
    <ColdCoating />
    <FinishingDock />
  </>
}
const def: SceneDef = { Scene, pos: [7, 34.5, 45], target: [-.4, 3.1, -2.4], radius: 25, ground: -.32, aspect: 1.6 }
export default def
