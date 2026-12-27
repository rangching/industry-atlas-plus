import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Box, Cyl, Many, Mesh, Mover, Part, Person, Pipe, Shell, Slab, geo, reduced, type MatName, type V3 } from '../../kit'
import { Plate, Turn, disc, tube } from '../../kit/solid'
import type { SceneDef } from '../../Stage'
import { useStage } from '../../../store'
import { bodyGeometry } from './body'
import { Fuse } from './bits'
import { FRONT_X, REAR_X, TIRE_R, TRACK } from './geom'

/* 整車工廠（通用示意，非特定廠區）。後排：沖壓 → 焊裝 → 塗裝；前排：電池包、電驅組裝 → 底盤合車 → 下線檢測 → 充電場與試車道。
   比例約 1 單位＝1.5 m，距離與設備數量大幅壓縮。 */
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const CS = .283 // 小車相對主機車殼的比例（車長約 3 單位）

/* ---------- 小車 ---------- */
let shells: ReturnType<typeof bodyGeometry> | null = null
const shell = () => shells ??= bodyGeometry()
const dark = () => { const g = shell(), list = [g.glass, g.trim, g.tail].map(x => { const q = x.index ? x.toNonIndexed() : x.clone(); q.deleteAttribute('uv'); return q }); return mergeGeometries(list) }
const wheels = (r: number, w: number, hub: boolean) => mergeGeometries([FRONT_X, REAR_X].flatMap(x => [-1, 1].map(s =>
  new THREE.CylinderGeometry(r, r, w, hub ? 14 : 22).rotateX(Math.PI / 2).translate(x, TIRE_R, s * (TRACK / 2 + (hub ? .03 : 0))))))
function Wheels() { return <><Mesh g={geo('evc-tire', () => wheels(TIRE_R, .5, false))} m="rubber" shadow={false} /><Mesh g={geo('evc-hub', () => wheels(TIRE_R * .55, .52, true))} m="alu" shadow={false} /></> }
/** raw＝白車身（裸金屬、沒有玻璃與車輪）；painted＝塗裝後；done＝下線成車。原點在輪胎接地面 */
function Car({ kind = 'done', m = 'white', p, r }: { kind?: 'raw' | 'painted' | 'done'; m?: MatName; p?: V3; r?: number }) {
  const g = shell()
  return <group position={p} rotation={[0, r ?? 0, 0]} scale={CS}>
    <Mesh g={g.paint} m={kind === 'raw' ? 'alu' : m} />
    {kind === 'done' && <><Mesh g={geo('evc-dark', dark)} m="ink" shadow={false} /><Wheels /></>}
  </group>
}
/** 滑板底盤（合車用） */
function Chassis({ p }: { p: V3 }) {
  return <group position={p} scale={CS}>
    <Box a={[4.1, .34, 2.9]} p={[-.3, .55, 0]} m="graphite" bevel={.05} /><Many a={[.55, .12, 2.5]} at={range(5).map(i => [-1.9 + i * .65, .76, 0] as V3)} m="alu" />
    <Box a={[1.1, .9, 1.4]} p={[2.6, 1.05, 0]} m="alu" bevel={.12} /><Box a={[.9, .4, 1.0]} p={[2.6, 1.7, 0]} m="enamel" bevel={.08} />
    <Many a={[8.6, .22, .2]} at={[[0, .62, 1.55], [0, .62, -1.55]]} m="enamelDark" /><Box a={[1.2, .5, 2.2]} p={[-4, .85, 0]} m="darksteel" bevel={.08} />
    <Wheels />
  </group>
}

/* ---------- 廠房與共用設備 ---------- */
/** 廠房：剖開時銘牌移到地板前緣（避免被標號蓋住）；剖開時拿掉屋頂、正面（through 時連左右牆，讓輸送線穿過）；合上時有屋頂設備、門窗與銘牌 */
function Hall({ p, w, d, h = 2.3, name, through = false, children }: { p: V3; w: number; d: number; h?: number; name: string; through?: boolean; children: ReactNode }) {
  const cut = useStage(s => s.cut)
  return <group position={p}>
    <Box a={[w, .08, d]} p={[0, .04, 0]} m="floor" />
    <group userData={{ live: true }}><Shell a={[w, h, d]} p={[0, h / 2 + .08, 0]} th={.12} m="shell" open={through ? ['z+', 'y+', 'x+', 'x-'] : ['z+', 'y+']} /></group>
    <Fuse key={+cut}>
    {cut && through && [-1, 1].map(s => <Box key={s} a={[.14, h, .14]} p={[s * (w / 2 - .07), h / 2 + .08, d / 2 - .07]} m="grey" bevel={.02} />)}
    {cut && <><Box a={[w, .1, .12]} p={[0, h + .12, -d / 2 + .06]} m="grey" /><Many a={[.07, h, .06]} at={range(Math.round(w / 1.4)).map(i => [-w / 2 + .7 + i * 1.4, h / 2 + .08, -d / 2 + .15] as V3)} m="grey" />
      <Many a={[.9, .42, .04]} at={range(Math.floor(w / 1.4)).map(i => [-w / 2 + .95 + i * 1.3, h * .78, -d / 2 + .13] as V3)} m="lens" /></>}
    {!cut && <>
      {/* 鋸齒採光罩、風管機、正面高窗、捲門與人員門 */}
      {range(Math.floor(w / 1.5)).map(i => <group key={i} position={[-w / 2 + .9 + i * 1.5, h + .08, -.3]}><Box a={[.85, .14, d * .6]} p={[0, .07, 0]} m="grey" bevel={.02} /><Box a={[.62, .05, d * .52]} p={[0, .16, 0]} m="lens" /></group>)}
      <Box a={[1.1, .4, .7]} p={[w * .22, h + .28, d * .31]} m="white" bevel={.05} /><Many shape="cyl" a={[.22, .22, .1]} at={[[w * .22 - .25, h + .53, d * .31], [w * .22 + .25, h + .53, d * .31]]} m="darksteel" />
      <Many a={[.62, .42, .05]} at={range(Math.floor((w - 2) / .9)).map(i => [-w / 2 + 1.9 + i * .9, h * .72, d / 2 + .012] as V3)} m="lens" />
      <Box a={[1.1, 1.25, .05]} p={[-w / 2 + .9, .72, d / 2 + .012]} m="grey" /><Many a={[1.04, .03, .03]} at={range(7).map(i => [-w / 2 + .9, .24 + i * .17, d / 2 + .045] as V3)} m="darksteel" />
      <Box a={[.42, .9, .05]} p={[w / 2 - .5, .53, d / 2 + .012]} m="enamel" /><Box a={[.04, .14, .05]} p={[w / 2 - .38, .55, d / 2 + .05]} m="chrome" />
    </>}
    <Plate lines={[name]} a={[Math.min(w * .5, name.length * .17 + .5), .34]} p={[0, cut ? .26 : h * .34, d / 2 + .05]} />
    {children}
    </Fuse>
  </group>
}
/** 六軸機械手臂：底座、轉台、大小臂、腕部與工具 */
function Robot({ p, r = 0, phase = 0, tool = 'weld', s = 1 }: { p: V3; r?: number; phase?: number; tool?: 'weld' | 'spray' | 'grip'; s?: number }) {
  const turn = useRef<THREE.Group>(null), upper = useRef<THREE.Group>(null), fore = useRef<THREE.Group>(null), t = useRef(phase)
  useFrame((_, dt) => {
    if (!reduced) t.current += Math.min(dt, .1)
    turn.current!.rotation.y = Math.sin(t.current * .7) * .4; upper.current!.rotation.z = -.35 + Math.sin(t.current * 1.3) * .18; fore.current!.rotation.z = -1.25 + Math.sin(t.current * 1.7 + 1) * .22
  })
  return <group position={p} rotation={[0, r, 0]} scale={s}>
    <Cyl a={[.2, .26, .16]} p={[0, .08, 0]} m="graphite" seg={16} shadow={false} />
    <group ref={turn} position={[0, .16, 0]} userData={{ live: true }}><Fuse shadow={false}>
      <Cyl a={[.17, .19, .22]} p={[0, .11, 0]} m="yellow" seg={16} /><Cyl a={[.11, .11, .34]} axis="z" p={[0, .3, 0]} m="graphite" seg={14} />
      <group ref={upper} position={[0, .3, 0]} userData={{ live: true }}><Fuse shadow={false}>
        <Box a={[.15, .72, .16]} p={[0, .34, 0]} m="yellow" bevel={.05} /><Cyl a={[.095, .095, .28]} axis="z" p={[0, .68, 0]} m="graphite" seg={14} />
        <group ref={fore} position={[0, .68, 0]} userData={{ live: true }}><Fuse shadow={false}>
          <Box a={[.12, .6, .13]} p={[0, .28, 0]} m="yellow" bevel={.04} /><Cyl a={[.065, .065, .18]} axis="z" p={[0, .57, 0]} m="graphite" seg={12} />
          <Box a={[.07, .2, .08]} p={[0, .68, 0]} m="graphite" />
          {tool === 'weld' && <><Box a={[.22, .05, .06]} p={[-.07, .8, 0]} m="copper" /><Box a={[.05, .16, .05]} p={[-.17, .85, 0]} m="copper" /></>}
          {tool === 'spray' && <Cyl a={[.11, .04, .12]} p={[0, .83, 0]} m="chrome" seg={14} />}
          {tool === 'grip' && <><Box a={[.3, .05, .2]} p={[0, .8, 0]} m="graphite" /><Many a={[.035, .14, .16]} at={[[-.13, .89, 0], [.13, .89, 0]]} m="graphite" /></>}
        </Fuse></group>
      </Fuse></group>
    </Fuse></group>
  </group>
}
/** 閃爍的焊接火花 */
function Sparks({ at }: { at: V3[] }) {
  const g = useRef<THREE.Group>(null), t = useRef(0)
  useFrame((_, dt) => { if (!reduced) t.current += dt; g.current!.children.forEach((c, i) => c.scale.setScalar(reduced ? .8 : .35 + Math.abs(Math.sin(t.current * (11 + i * 3.7) + i))) ) })
  return <group ref={g} userData={{ live: true }}>{at.map((p, i) => <mesh key={i} position={p} geometry={geo('evc-spark', () => new THREE.OctahedronGeometry(.07))} raycast={() => null}><meshBasicMaterial color="#ffd27a" toneMapped={false} /></mesh>)}</group>
}
/** 輸送帶：沿 x 或 z 的直段，含側框、支腳與滾輪 */
function Belt({ a, b, w = .7 }: { a: [number, number]; b: [number, number]; w?: number }) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz)
  return <group position={[(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]} rotation={[0, -Math.atan2(dz, dx), 0]}>
    <Box a={[L, .06, w]} p={[0, .14, 0]} m="graphite" /><Many a={[L, .1, .06]} at={[[0, .15, w / 2 + .03], [0, .15, -w / 2 - .03]]} m="enamel" />
    <Many a={[.07, .02, w * .9]} at={range(Math.floor(L / .32)).map(i => [-L / 2 + .2 + i * .32, .178, 0] as V3)} m="alu" />
    <Many a={[.08, .12, w]} at={range(Math.floor(L / 1.2) + 1).map(i => [-L / 2 + .08 + i * ((L - .16) / Math.max(1, Math.floor(L / 1.2))), .06, 0] as V3)} m="grey" />
  </group>
}
const Skid = () => <><Box a={[2.3, .05, .5]} p={[0, .24, 0]} m="darksteel" /><Many a={[.07, .14, .07]} at={[[-.7, .31, .18], [.7, .31, .18], [-.7, .31, -.18], [.7, .31, -.18]]} m="darksteel" /></>
/** 沿路徑移動的車（車頭朝行進方向） */
function Line({ path, n, speed, kind, colors, lift = 0, skid = false }: { path: V3[]; n: number; speed: number; kind: 'raw' | 'painted' | 'done'; colors: MatName[]; lift?: number; skid?: boolean }) {
  return <group userData={{ live: true }}>{range(n).map(i => <Mover key={i} path={path} speed={speed} offset={i / n}><group rotation={[0, Math.PI / 2, 0]} raycast={() => null}><Fuse>{skid && <Skid />}<Car kind={kind} m={colors[i % colors.length]} p={[0, lift, 0]} /></Fuse></group></Mover>)}</group>
}

/* ---------- 八個區域 ---------- */
function Press({ x, phase }: { x: number; phase: number }) {
  const slide = useRef<THREE.Group>(null), t = useRef(phase)
  useFrame((_, dt) => { if (!reduced) t.current += Math.min(dt, .1); const s = Math.max(0, Math.sin(t.current * 2.2)); slide.current!.position.y = -.42 * s * s })
  return <group position={[x, .08, -.4]} userData={{ live: true }}><Fuse>
    <Box a={[1.7, .5, 1.5]} p={[0, .25, 0]} m="enamelDark" bevel={.05} />
    {[-.72, .72].flatMap(a => [-.55, .55].map(b => <Box key={`${a}${b}`} a={[.2, 1.9, .2]} p={[a, 1.2, b]} m="enamel" bevel={.03} />))}
    <Box a={[1.75, .5, 1.45]} p={[0, 2.3, 0]} m="enamel" bevel={.07} /><Many shape="cyl" a={[.14, .14, .24]} at={[[-.45, 2.66, 0], [.45, 2.66, 0]]} m="darksteel" />
    <Box a={[1.2, .16, .95]} p={[0, .58, 0]} m="steel" bevel={.02} /><Box a={[1.0, .05, .78]} p={[0, .68, 0]} m="alu" />
    </Fuse><group ref={slide}><Fuse><Box a={[1.22, .3, 1.0]} p={[0, 1.5, 0]} m="darksteel" bevel={.04} /><Box a={[.95, .1, .75]} p={[0, 1.31, 0]} m="steel" />{[-.3, .3].map(a => <Cyl key={a} a={[.08, .08, .62]} p={[a, 1.92, 0]} m="chrome" seg={12} />)}</Fuse></group>
  </group>
}
function Stamping() {
  return <Part id="stamping" explode={[-1.4, 0, -1]} label={[-13.3, 3.4, -4.6]} view={[.25, .6, 1]} dist={12}>
    <Hall p={[-13.3, 0, -4.6]} w={7} d={5} h={2.9} name="STAMPING">
      <Press x={-.5} phase={0} /><Press x={1.7} phase={1.6} />
      {/* 鋼捲與開捲線 */}
      <group position={[-2.6, 0, -.4]}><Turn pts={tube(.62, .2, .75)} axis="z" p={[0, .72, 0]} m="steel" seg={40} />{[.34, .48].map(r => <Turn key={r} pts={tube(r + .008, r, .77)} axis="z" p={[0, .72, 0]} m="darksteel" seg={40} />)}<Box a={[.9, .2, 1.1]} p={[0, .18, 0]} m="enamelDark" bevel={.03} /><Cyl a={[.18, .18, 1.05]} axis="z" p={[0, .72, 0]} m="chrome" /></group>
      <Box a={[1.3, .025, .72]} p={[-1.75, .78, -.4]} m="alu" /><Belt a={[-1.9, -.4]} b={[-1.1, -.4]} />
      {/* 沖好的板件堆在料架上 */}
      {[-1.6, -.2, 1.2, 2.6].map((x, k) => <group key={x} position={[x, .08, 1.45]}><Box a={[1.0, .1, .8]} p={[0, .05, 0]} m="graphite" />{range(4 + (k % 3)).map(i => <Box key={i} a={[.86, .035, .66]} p={[0, .13 + i * .07, 0]} r={[0, (i % 2) * .03, 0]} m="alu" bevel={.012} />)}<Many a={[.05, .72, .05]} at={[[-.48, .4, -.38], [.48, .4, -.38], [-.48, .4, .38], [.48, .4, .38]]} m="yellow" /></group>)}
      <group position={[3.0, .08, .4]} scale={.62}><Person p={[0, 0, 0]} r={-1.6} suit="blue" helmet="yellow" /></group>
    </Hall>
  </Part>
}
const Jig = ({ x, z }: { x: number; z: number }) => <group position={[x, .08, z]}><Box a={[2.7, .16, .9]} p={[0, .08, 0]} m="enamelDark" bevel={.03} /><Many a={[.1, .28, .1]} at={[[-.8, .3, .35], [.8, .3, .35], [-.8, .3, -.35], [.8, .3, -.35]]} m="darksteel" /><Car kind="raw" p={[0, .28, 0]} /></group>
function Welding() {
  return <Part id="body-welding" explode={[-.5, 0, -1.4]} label={[-5.4, 3.3, -4.6]} view={[.15, .7, 1]} dist={11}>
    <Hall p={[-5.4, 0, -4.6]} w={7.4} d={5} name="BODY WELDING" through>
      <Jig x={-1.7} z={0} /><Jig x={1.75} z={0} />
      {[-1.7, 1.75].flatMap((x, k) => [[-.85, -1.25, -1.57], [.85, -1.25, -1.57], [-.85, 1.25, 1.57], [.85, 1.25, 1.57]].map(([a, z, r], i) => <Robot key={`${k}${i}`} p={[x + a, .08, z]} r={r} phase={k * 2 + i * 1.3} />))}
      <Sparks at={[[-2.15, 1.02, .36], [-1.2, .95, -.34], [1.35, 1.05, -.34], [2.3, .98, .36]]} />
      <Many a={[.05, .9, .05]} at={range(9).map(i => [-3.6 + i * .9, .53, 2.05] as V3)} m="yellow" /><Many a={[7.2, .04, .04]} at={[[0, .98, 2.05], [0, .6, 2.05]]} m="yellow" />
      <Pipe pts={[[-3.5, 2.05, -2.1], [3.5, 2.05, -2.1]]} d={.06} m="alu" />{[-1.7, 1.75].map(x => <Pipe key={x} pts={[[x, 2.05, -2.1], [x, 2.05, 0], [x, 1.75, 0]]} d={.025} m="graphite" />)}
    </Hall>
  </Part>
}
function Paint() {
  const dip = useRef<THREE.Group>(null), t = useRef(1.2)
  useFrame((_, dt) => { if (!reduced) t.current += Math.min(dt, .1); const u = Math.sin(t.current * .6); dip.current!.position.set(u * .55, .55 + u * u * .62, 0) })
  return <Part id="paint-shop" explode={[.6, 0, -1.5]} label={[3.4, 3.3, -4.6]} view={[.1, .65, 1]} dist={12}>
    <Hall p={[3.4, 0, -4.6]} w={9.6} d={5} name="PAINT SHOP" through>
      {/* 前處理與電著底漆浸槽 */}
      <group position={[-2.9, .08, -.2]}>
        {[[3.2, .66, .08, 0, .83], [3.2, .66, .08, 0, -.83]].map(([w, h, d, x, z]) => <Box key={z} a={[w, h, d]} p={[x, h / 2, z]} m={z > 0 ? 'glass' : 'steel'} />)}
        {[-1.56, 1.56].map(x => <Box key={x} a={[.08, .66, 1.66]} p={[x, .33, 0]} m="steel" />)}<Box a={[3.04, .42, 1.58]} p={[0, .22, 0]} m="fluid" shadow={false} />
        <Many a={[.06, 2.0, .06]} at={[[-1.7, 1, -.9], [1.7, 1, -.9]]} m="grey" /><Box a={[3.5, .1, .1]} p={[0, 2, -.9]} m="grey" />
        <group ref={dip} userData={{ live: true }}><Fuse><Box a={[.08, .08, .95]} p={[0, .78, -.42]} m="yellow" /><Box a={[.06, 1.0, .06]} p={[0, 1.25, -.88]} m="yellow" /><Car kind="painted" m="grey" p={[0, 0, 0]} /></Fuse></group>
      </group>
      {/* 噴漆房：玻璃隔間、手臂、頂部送風 */}
      <group position={[.7, .08, -.1]}>
        <Box a={[3.3, .06, 2.9]} p={[0, .03, 0]} m="graphite" /><Many a={[.07, 1.75, .07]} at={[-1.62, 1.62].flatMap(x => [-1.42, 1.42].map(z => [x, .9, z] as V3))} m="alu" />
        <Box a={[3.3, .14, 2.9]} p={[0, 1.83, -0]} m="glass" shadow={false} /><Many a={[3.32, .07, .07]} at={[[0, 1.8, 1.42], [0, 1.8, -1.42]]} m="alu" />
        <Box a={[3.25, 1.7, .03]} p={[0, .9, -1.42]} m="glass" shadow={false} />
        <Box a={[2.3, .14, .5]} p={[0, .15, 0]} m="enamelDark" /><Car kind="painted" m="enamel" p={[0, .26, 0]} />
        <Robot p={[-.9, .06, -1.0]} r={-1.57} tool="spray" /><Robot p={[.9, .06, 1.0]} r={1.57} tool="spray" phase={2} />
        <Pipe pts={[[1.0, 1.9, -.8], [1.0, 2.55, -.8], [1.0, 2.55, -2.3]]} d={.18} m="alu" /><Pipe pts={[[-1.0, 1.9, -.8], [-1.0, 2.55, -.8], [-1.0, 2.55, -2.3]]} d={.18} m="alu" />
      </group>
      {/* 烘烤爐 */}
      <group position={[3.65, .08, -.1]}>
        <Box a={[2.0, .1, 1.9]} p={[0, .05, 0]} m="graphite" /><Box a={[2.0, 1.35, .14]} p={[0, .72, -.9]} m="white" bevel={.03} /><Box a={[2.0, .18, 1.94]} p={[0, 1.48, 0]} m="white" bevel={.04} />
        <Box a={[2.0, .55, .1]} p={[0, .3, .9]} m="white" bevel={.02} /><Many a={[.09, .95, .09]} at={range(5).map(i => [-.95 + i * .475, .92, .9] as V3)} m="white" />
        <Many a={[1.7, .05, .03]} at={range(4).map(i => [0, .35 + i * .26, -.81] as V3)} m="amber" />
        <Car kind="painted" m="white" p={[0, .2, 0]} /><Turn pts={disc(.17, .6)} p={[.5, 1.85, -.3]} m="alu" /><Turn pts={disc(.24, .07)} p={[.5, 2.17, -.3]} m="darksteel" />
      </group>
    </Hall>
  </Part>
}
function PackAssembly() {
  const cells = range(96).map(i => [-2.3 + (i % 12) * .085, .72 + Math.floor(i / 48) * .2, -1.45 + (Math.floor(i / 12) % 4) * .24] as V3)
  return <Part id="pack-assembly" explode={[-1.4, 0, 1.1]} label={[-13, 3.0, 4]} view={[.25, .75, 1]} dist={10.5}>
    <Hall p={[-13, 0, 4]} w={6.6} d={4.8} h={2.1} name="PACK ASSEMBLY">
      {/* 電芯上料檯 */}
      <Box a={[1.35, .54, 1.2]} p={[-1.84, .35, -1.1]} m="white" bevel={.04} /><Many a={[.065, .18, .2]} at={cells} m="alu" /><Many shape="cyl" a={[.012, .012, .03]} at={cells.filter(c => c[1] > .8).map(c => [c[0], c[1] + .1, c[2]] as V3)} m="copper" />
      {/* 模組裝入托盤 */}
      {[-1.45, .55, 2.3].map((x, k) => <group key={x} position={[x, .08, .55]}>
        <Box a={[1.6, .28, 1.25]} p={[0, .14, 0]} m="enamelDark" bevel={.03} /><Box a={[1.5, .07, 1.1]} p={[0, .32, 0]} m="alu" />
        <Many a={[.04, .16, 1.1]} at={[[-.73, .41, 0], [.73, .41, 0]]} m="alu" /><Many a={[1.46, .16, .04]} at={[[0, .41, -.53], [0, .41, .53]]} m="alu" />
        {range([8, 6, 3][k]).map(i => <group key={i} position={[-.52 + Math.floor(i / 2) * .35, .44, i % 2 ? .25 : -.25]}><Box a={[.3, .16, .44]} m="grey" bevel={.02} /><Box a={[.24, .02, .05]} p={[0, .09, .13]} m="copper" /><Box a={[.24, .02, .05]} p={[0, .09, -.13]} m="copper" /></group>)}
      </group>)}
      <Box a={[1.6, .06, 1.25]} p={[2.3, 1.05, -.95]} m="enamel" bevel={.02} /><Many a={[.08, .9, .08]} at={[[1.6, .55, -1.45], [3.0, .55, -1.45], [1.6, .55, -.45], [3.0, .55, -.45]]} m="grey" />
      <Robot p={[-.45, .08, -.65]} r={.6} tool="grip" /><Robot p={[1.35, .08, -.65]} r={2.4} tool="grip" phase={1.8} />
      <group position={[-.4, .08, 1.6]} scale={.62}><Person p={[0, 0, 0]} r={2.8} suit="white" helmet="blue" /></group><group position={[1.45, .08, 1.6]} scale={.62}><Person p={[0, 0, 0]} r={-2.9} suit="white" helmet="blue" /></group>
    </Hall>
  </Part>
}
/** 一套電驅：馬達、減速箱、逆變器 */
function EUnit({ p }: { p: V3 }) {
  return <group position={p}><Turn pts={disc(.24, .5)} axis="z" p={[-.1, .24, 0]} m="alu" seg={24} />{[-.15, 0, .15].map(z => <Turn key={z} pts={tube(.265, .23, .035)} axis="z" p={[-.1, .24, z]} m="alu" seg={24} />)}
    <Turn pts={disc(.29, .2)} axis="z" p={[.22, .24, .12]} m="darksteel" seg={24} /><Box a={[.4, .12, .34]} p={[-.08, .53, -.04]} m="enamel" bevel={.03} /><Cyl a={[.045, .045, .85]} axis="z" p={[.22, .24, .1]} m="chrome" seg={10} /><Box a={[.62, .05, .55]} p={[0, -.02, 0]} m="graphite" /></group>
}
function EdriveAssembly() {
  return <Part id="edrive-assembly" explode={[-.5, 0, 1.6]} label={[-6.2, 3.0, 4]} view={[.2, .75, 1]} dist={10.5}>
    <Hall p={[-6.2, 0, 4]} w={5.8} d={4.8} h={2.1} name="E-DRIVE">
      {[-1.65, .1, 1.85].map((x, k) => <group key={x}><Box a={[1.0, .5, .85]} p={[x, .33, .5]} m="white" bevel={.04} /><Box a={[1.02, .05, .87]} p={[x, .6, .5]} m="alu" />
        {k === 0 ? <><Turn pts={tube(.3, .19, .42)} axis="z" p={[x, .93, .5]} m="magnetS" /><Turn pts={tube(.26, .19, .5)} axis="z" p={[x, .93, .5]} m="copper" /></> : k === 1 ? <><Turn pts={disc(.22, .1)} axis="z" p={[x - .18, .87, .5]} m="steel" /><Turn pts={disc(.31, .09)} axis="z" p={[x + .25, .96, .5]} m="steel" /><Turn pts={disc(.07, .5)} axis="z" p={[x + .25, .96, .5]} m="chrome" /><Turn pts={disc(.06, .4)} axis="z" p={[x - .18, .87, .5]} m="chrome" /></> : <EUnit p={[x, .66, .5]} />}
        <group position={[x, .08, 1.55]} scale={.62}><Person p={[0, 0, 0]} r={Math.PI} suit="white" helmet="blue" /></group></group>)}
      {/* 零件料架 */}
      <Many a={[.06, 1.5, .06]} at={[-2.6, -.9, .8, 2.5].flatMap(x => [[x, .83, -2.0], [x, .83, -1.4]] as V3[])} m="blue" /><Many a={[5.2, .05, .66]} at={[.45, 1.0, 1.55].map(y => [-.05, y, -1.7] as V3)} m="grey" />
      {range(9).map(i => <Turn key={i} pts={disc(.2, .42)} axis="z" p={[-2.25 + i * .56, .68, -1.7]} m={i % 3 === 2 ? 'copper' : 'alu'} seg={20} />)}
      <Many a={[.42, .26, .5]} at={range(9).map(i => [-2.25 + i * .56, 1.16, -1.7] as V3)} m="enamel" />
      <Robot p={[-.75, .08, -.45]} r={-.7} tool="grip" /><Robot p={[1.0, .08, -.45]} r={-2.2} tool="grip" phase={2.4} />
    </Hall>
  </Part>
}
function Marriage() {
  const body = useRef<THREE.Group>(null), t = useRef(2.6)
  useFrame((_, dt) => {
    if (!reduced) t.current += Math.min(dt, .1)
    const u = (t.current % 9) / 9, s = THREE.MathUtils.smoothstep
    body.current!.position.y = u < .4 ? 1.75 - 1.33 * s(u, .08, .4) : .42 + 1.33 * s(u, .72, .96) // 車身降到底盤上鎖附，再吊回起點循環
  })
  return <Part id="marriage-line" explode={[0, 0, 2.2]} label={[1, 4.0, 3.2]} view={[.35, .45, 1]} dist={10}>
    <group position={[1, 0, 3.2]}><Fuse>
      <Box a={[5.4, .08, 4.0]} p={[0, .04, 0]} m="floor" />
      {[-2.4, 2.4].flatMap(x => [-1.2, 1.2].map(z => <group key={`${x}${z}`}><Box a={[.2, 3.1, .2]} p={[x, 1.6, z]} m="enamel" bevel={.03} /><Box a={[.42, .08, .42]} p={[x, .12, z]} m="graphite" /></group>))}
      {[-1.2, 1.2].map(z => <Box key={z} a={[5.1, .2, .14]} p={[0, 3.2, z]} m="enamel" bevel={.03} />)}{[-2.4, 0, 2.4].map(x => <Box key={x} a={[.14, .16, 2.5]} p={[x, 3.2, 0]} m="enamelDark" bevel={.02} />)}
      <Plate lines={['MARRIAGE']} a={[1.6, .3]} p={[0, 3.21, 1.31]} />
      {/* 吊具與車身 */}
      <group ref={body} userData={{ live: true }}><Fuse><Car kind="painted" m="white" />
        {[-.72, .72].map(x => <group key={x}><Box a={[.1, .08, 1.5]} p={[x, .26, 0]} m="yellow" />{[-.72, .72].map(z => <Box key={z} a={[.07, 1.0, .07]} p={[x, .75, z]} m="yellow" />)}<Box a={[.1, .08, 1.5]} p={[x, 1.25, 0]} m="yellow" /></group>)}
        <Box a={[1.6, .1, .12]} p={[0, 1.3, 0]} m="darksteel" /><Cyl a={[.04, .04, 1.4]} p={[0, 2.0, 0]} m="chrome" seg={10} />
      </Fuse></group>
      {/* 底盤在無人搬運車上 */}
      <Box a={[2.4, .14, .7]} p={[0, .2, 0]} m="yellow" bevel={.04} /><Many shape="cyl" a={[.07, .07, .06]} at={[[-1.0, .11, .36], [1.0, .11, .36], [-1.0, .11, -.36], [1.0, .11, -.36]]} m="rubber" />
      <Chassis p={[0, .24, 0]} />
      {[-.9, .9].map((x, i) => <group key={x}><Robot p={[x, .08, -1.55]} r={-1.57} tool="grip" s={.85} phase={i * 2} /></group>)}
      <group position={[-1.95, .08, 1.35]} scale={.62}><Person p={[0, 0, 0]} r={2.2} suit="blue" helmet="yellow" /></group><group position={[1.95, .08, 1.35]} scale={.62}><Person p={[0, 0, 0]} r={-2.2} suit="blue" helmet="yellow" /></group>
    </Fuse></group>
  </Part>
}
function EndOfLine() {
  return <Part id="end-of-line" explode={[1.2, 0, 1.8]} label={[7.4, 3.2, 3.4]} view={[.3, .6, 1]} dist={10}>
    <Hall p={[7.4, 0, 3.8]} w={6} d={5.2} h={2.1} name="END OF LINE" through>
      {/* 滾筒測試台與燈光隧道 */}
      <Box a={[3.4, .06, 1.5]} p={[-.2, .11, -.9]} m="graphite" />{[FRONT_X, REAR_X].flatMap(x => [-.13, .13].map(o => <Cyl key={`${x}${o}`} a={[.09, .09, 1.4]} axis="z" p={[-.2 + x * CS + o, .14, -.9]} m="chrome" seg={14} />))}
      <Car p={[-.2, .06, -.9]} m="enamel" />
      {[-1.5, -.2, 1.1].map(x => <group key={x} position={[x, .08, -.9]}><Many a={[.12, 1.75, .12]} at={[[0, .88, -.92], [0, .88, .92]]} m="white" /><Box a={[.12, .12, 1.96]} p={[0, 1.76, 0]} m="white" /><Many a={[.05, 1.5, .03]} at={[[0, .85, -.85], [0, .85, .85]]} m="warm" /><Box a={[.05, .03, 1.65]} p={[0, 1.69, 0]} m="warm" /></group>)}
      <group position={[2.25, .08, -1.6]}><Box a={[.5, 1.0, .35]} p={[0, .5, 0]} m="white" bevel={.04} /><Box a={[.56, .36, .06]} p={[0, 1.2, .1]} r={[-.2, 0, 0]} m="graphite" /><Box a={[.48, .28, .02]} p={[0, 1.2, .14]} r={[-.2, 0, 0]} m="cyan" /></group>
      <group position={[2.25, .08, -.3]} scale={.62}><Person p={[0, 0, 0]} r={-1.7} suit="white" helmet="yellow" /></group>
      <Many a={[5.6, .012, .08]} at={[[0, .09, .1], [0, .09, 1.55]]} m="yellow" />
    </Hall>
  </Part>
}
/* 試車道：跑道形（兩直線＋兩半圓） */
const TC: [number, number] = [15.3, -1.2], TR = 2.6, TL = 2.9
const oval = (r: number, y: number): V3[] => [
  ...range(13).map(i => { const a = i / 12 * Math.PI; return [TC[0] + r * Math.cos(a), y, TC[1] + TL + r * Math.sin(a)] as V3 }),
  ...range(13).map(i => { const a = Math.PI + i / 12 * Math.PI; return [TC[0] + r * Math.cos(a), y, TC[1] - TL + r * Math.sin(a)] as V3 }),
  [TC[0] + r, y, TC[1] + TL],
]
function ribbon(r0: number, r1: number, y: number) {
  const a = oval(r0, y), b = oval(r1, y), pos: number[] = [], idx: number[] = []
  a.forEach((p, i) => pos.push(...p, ...b[i]))
  for (let i = 0; i < a.length - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
}
function Charging() {
  const posts = range(4).map(i => 11.7 + i * 1.75)
  return <Part id="charging-track" explode={[2.6, 0, 0]} label={[15.3, 2.6, 4.6]} view={[.1, .8, 1]} dist={17}><Fuse>
    {/* 試車道 */}
    <Mesh g={geo('evc-track', () => ribbon(TR + .85, TR - .85, .05))} m="graphite" />
    <Mesh g={geo('evc-mid', () => ribbon(TR + .025, TR - .025, .06))} m="white" />
    <Mesh g={geo('evc-curb', () => mergeGeometries([ribbon(TR + .95, TR + .85, .09), ribbon(TR - .85, TR - .95, .09)]))} m="yellow" />
    <Line path={oval(TR - .45, .06)} n={2} speed={2.6} kind="done" colors={['white', 'enamel']} />
    <Many shape="cyl" a={[.09, .09, .3]} at={range(7).map(i => [TC[0] - .5 + (i % 2), .2, TC[1] - 1.8 + i * .6] as V3)} m="orange" />
    {/* 充電場：雨棚、充電柱與插著線的車 */}
    <Box a={[7.6, .06, 3.6]} p={[14.3, .03, 6.3]} m="slab" />
    <Many a={[.14, 1.9, .14]} at={[10.9, 14.3, 17.7].map(x => [x, .95, 4.85] as V3)} m="grey" /><Box a={[7.6, .12, 1.5]} p={[14.3, 1.96, 5.35]} m="white" bevel={.03} /><Many a={[1.55, .05, 1.2]} at={range(4).map(i => [11.7 + i * 1.75, 2.06, 5.35] as V3)} m="ink" />
    {posts.map((x, i) => <group key={x}>
      {i !== 2 && <><Car p={[x, .06, 6.55]} r={-Math.PI / 2} m={(['white', 'grey', 'white', 'enamel'] as MatName[])[i]} />
        <Pipe pts={[[x - .45, .9, 4.98], [x - .72, .9, 5.1], [x - .72, .35, 5.5], [x - .6, .55, 5.95], [x - .5, .62, 6.0]]} d={.028} m="graphite" /></>}
      <group position={[x - .45, .06, 4.9]}><Box a={[.34, 1.15, .24]} p={[0, .58, 0]} m="white" bevel={.05} /><Box a={[.22, .2, .02]} p={[0, .86, .125]} m="cyan" /><Box a={[.28, .06, .25]} p={[0, 1.18, 0]} m="enamel" /></group>
      <Box a={[.05, .012, 2.6]} p={[x - .86, .068, 6.6]} m="white" />
    </group>)}
    <group position={[15.0, .06, 6.0]} scale={.62}><Person p={[0, 0, 0]} r={.3} suit="blue" /></group>
  </Fuse></Part>
}
/** 地面、廠內輸送線與移動中的車身（不可點） */
function Yard() {
  return <group raycast={() => null}><Fuse>
    <Slab a={[36.4, .2, 17.6]} p={[1.6, -.1, .4]} m="concrete" grid={1.2} />
    <Many a={[27, .012, .1]} at={[[-3.4, .006, -1.55], [-3.4, .006, .9]]} m="yellow" />
    {/* 白車身：焊裝 → 塗裝 */}
    <Belt a={[-1.9, -4.6]} b={[-.9, -4.6]} />
    <Line path={[[-2.6, 0, -4.6], [-.6, 0, -4.6]]} n={1} speed={.55} kind="raw" colors={['alu']} skid />
    {/* 塗裝後 → 合車 */}
    <Belt a={[8.3, -4.6]} b={[9.4, -4.6]} /><Belt a={[9.4, -4.6]} b={[9.4, -.4]} /><Belt a={[9.4, -.4]} b={[-2.6, -.4]} /><Belt a={[-2.6, -.4]} b={[-2.6, 2.6]} />
    <Line path={[[8.2, 0, -4.6], [9.4, 0, -4.6], [9.4, 0, -.4], [-2.6, 0, -.4], [-2.6, 0, 2.4]]} n={5} speed={.6} kind="painted" colors={['white', 'enamel', 'grey']} skid />
    {/* 合車後 → 下線 → 試車道 */}
    <Many a={[9, .012, .9]} at={[[8.2, .012, 5.25]]} m="slab" />
    <Line path={[[3.4, 0, 5.25], [10.6, 0, 5.25], [11.2, 0, 3.2], [13.1, 0, 1.7]]} n={2} speed={.7} kind="done" colors={['white', 'grey']} />
    {/* 電池包與電驅由無人搬運車送到合車站 */}
    <Many a={[12, .012, .5]} at={[[-6.2, .008, 1.25]]} m="slab" />
    <group userData={{ live: true }}>{range(4).map(i => <Mover key={i} path={[[-12.6, 0, 1.25], [-.6, 0, 1.25], [-.6, 0, 2.6]]} speed={.8} offset={i / 4}><group rotation={[0, Math.PI / 2, 0]}><Fuse>
      <Box a={[.95, .14, .55]} p={[0, .14, 0]} m="yellow" bevel={.03} />{i % 2 ? <group scale={.62}><EUnit p={[0, .38, 0]} /></group> : <><Box a={[.85, .12, .5]} p={[0, .28, 0]} m="graphite" bevel={.02} /><Many a={[.13, .03, .42]} at={range(5).map(k => [-.32 + k * .16, .35, 0] as V3)} m="alu" /></>}
    </Fuse></group></Mover>)}</group>
  </Fuse></group>
}
const Scene = () => <group><Yard /><Stamping /><Welding /><Paint /><PackAssembly /><EdriveAssembly /><Marriage /><EndOfLine /><Charging /></group>
const def: SceneDef = { Scene, pos: [11, 24, 35], target: [1.4, 0, .6], radius: 23, ground: -.22, aspect: 1.75 }
export default def
