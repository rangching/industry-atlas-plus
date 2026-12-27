/* 展示柱上的放大樣本：隔震墊、挫屈束制斜撐、帷幕單元、鋼承板、梁柱接頭、黏滯阻尼器。
   樣本固定在展示架上，內部依同一套模擬結果變形，「拆解」時分層拉開。 */
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { useStage } from '../../../store'
import { Part, reduced, type V3 } from '../../kit'
import { Bolts, Cut, Frame, Plate, Turn, disc, tube } from '../../kit/solid'
import { driftSignal, isoSignal } from './pose'
import { G, Lift, Shear, Slide, bx, cy, ext, range, sector } from './util'

const RB = (a: V3, p: V3, r = .012) => new RoundedBoxGeometry(...a, 2, r).translate(...p)
const Z = .95, LX = -4.75, RX = 4.4, BIG = 1.22 // 樣本再放大一點
export const SHELF = { isolator: [LX, 1.5, Z], brb: [LX, 4.15, Z], curtain: [LX, 6.75, Z], deck: [RX, 1.45, Z], joint: [RX, 3.95, Z], damper: [RX, 7.05, Z] } as Record<string, V3>

/* ---------- 展示架 ---------- */
function Stand({ x, shelves }: { x: number; shelves: [V3, string, string][] }) {
  const top = Math.max(...shelves.map(s => s[0][1])), id = x < 0 ? 'L' : 'R'
  return <group raycast={() => null}>
    <G id={'post' + id} make={() => [cy(.075, top, [x, top / 2, .42], 'y', 24)]} m="white" />
    <G id={'postfoot' + id} make={() => [cy(.46, .07, [x, .035, .7], 'y', 40), cy(.15, .1, [x, .11, .42], 'y', 24), ...shelves.map(([p]) => cy(.1, .12, [x, p[1] - .26, .42], 'y', 24))]} m="enamelDark" />
    <G id={'postbolt' + id} make={() => range(8).map(k => cy(.02, .03, [x + Math.cos(k * .785) * .39, .08, .7 + Math.sin(k * .785) * .39], 'y', 6))} m="steel" />
    <G id={'shelf' + id} make={() => shelves.map(([[, y]]) => RB([1.56, .05, 1.0], [x, y - .025, Z]))} m="white" />
    <G id={'shelfedge' + id} make={() => shelves.map(([[, y]]) => bx([1.58, .016, 1.02], [x, y - .05, Z]))} m="enamel" />
    <G id={'brace' + id} make={() => shelves.flatMap(([[, y]]) => [bx([.09, .05, .52], [x, y - .085, .66]), new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [.42, 0], [0, -.3]].map(q => new THREE.Vector2(...q as [number, number]))), { depth: .03, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(x + .015, y - .11, .47)])} m="enamel" />
    {shelves.map(([[, y], zh, en]) => <group key={y}><Turn pts={disc(.012, .012)} p={[x, y - .11, 1.41]} m="chrome" seg={8} /><G id={'tag' + id + y} make={() => [bx([1.18, .15, .022], [x, y - .14, 1.405])]} m="darksteel" /><Plate lines={[zh, en]} a={[1.13, .135]} p={[x, y - .14, 1.4175]} /></group>)}
  </group>
}
function Up({ d, children }: { d: V3; children: ReactNode }) { return <Lift by={d}>{children}</Lift> }

/* ---------- 鉛心橡膠隔震墊 ---------- */
const RH = .055, SH = .022, RN = 7, BOT = .1, BH = RN * RH + (RN - 1) * SH
const iso = () => isoSignal() * .11, zero = () => 0
function Isolator() {
  const cut = useStage(s => s.cut), k = String(cut), R = .37, ri = .11
  const layer = (i: number) => BOT + i * (RH + SH)
  return <Part id="isolator" p={SHELF.isolator} explode={[-.5, 0, 0]} label={[0, 1.22, .1]} view={[.66, .5, 1]} dist={3.7}>
    <group scale={BIG}>
      <G id="s-isofix" make={() => [RB([.86, .055, .78], [0, .028, 0])]} m="darksteel" />
      <Bolts n={4} R={.5} size={.028} h={.03} p={[0, .055, 0]} m="chrome" />
      <Shear y0={BOT} h={BH} bottom={zero} top={iso}>
        {range(RN).map(i => <Up key={i} d={[0, i * .085, 0]}><G id={'s-isr' + i + k} make={() => [sector(ri, R, layer(i), layer(i) + RH, cut, 72)]} m="rubber" /></Up>)}
        {range(RN - 1).map(i => <Up key={i} d={[0, i * .085 + .043, 0]}><G id={'s-iss' + i + k} make={() => [sector(ri, R - .03, layer(i) + RH, layer(i) + RH + SH, cut, 72)]} m="steel" />
          <G id={'s-isw' + i + k} make={() => [sector(R - .03, R, layer(i) + RH, layer(i) + RH + SH, cut, 72)]} m="rubber" /></Up>)}
        <Up d={[0, .8, 0]}><G id={'s-isl' + k} make={() => [sector(0, ri, BOT - .03, BOT + BH + .03, cut, 48)]} m="magnetS" /></Up>
        {/* 切口的紅色邊線 */}
        {cut && <Slide get={zero}><G id="s-isrim" make={() => [[0, 1], [1, 0]].flatMap(([x, z]) => range(RN).map(i => bx([.01, RH, .01], [x * R, layer(i) + RH / 2, z * R])))} m="cut" shadow={false} /></Slide>}
      </Shear>
      <G id={'s-isp0' + k} make={() => [sector(ri, .4, .055, .1, cut, 72)]} m="steel" />
      <Slide get={iso}><Up d={[0, RN * .085 - .04, 0]}><G id={'s-isp1' + k} make={() => [sector(ri, .4, BOT + BH, BOT + BH + .045, cut, 72)]} m="steel" /></Up></Slide>
      <Slide get={iso}><Up d={[0, RN * .085 + .02, 0]}>
        <G id="s-isotop" make={() => [RB([.86, .055, .78], [0, BOT + BH + .072, 0])]} m="darksteel" />
        <Bolts n={4} R={.5} size={.028} h={.03} p={[0, BOT + BH + .1, 0]} m="chrome" />
      </Up></Slide>
    </group>
  </Part>
}

/* ---------- 挫屈束制斜撐 ---------- */
const TILT = .36, stroke = () => driftSignal() * .035
function Brb() {
  const end = useRef<THREE.Group>(null), core = useRef<THREE.Group>(null)
  useFrame(() => { const e = stroke(); end.current!.position.x = e; core.current!.scale.x = 1 + e / 1.24; core.current!.position.x = e / 2 })
  const hx = .68 * Math.cos(TILT), hy = .68 * Math.sin(TILT), cyy = .56
  const tip = (s: number) => <group><G id={'s-brbx' + s} make={() => [bx([.19, .17, .028], [s * .53, 0, 0]), bx([.19, .028, .17], [s * .53, 0, 0]), bx([.1, .11, .028], [s * .66, 0, 0])]} m="steel" />
    <G id={'s-brbsp' + s} make={() => [-1, 1].map(t => bx([.14, .1, .012], [s * .56, 0, t * .022]))} m="darksteel" />
    <G id={'s-brbbolt' + s} make={() => [-1, 1].flatMap(t => [.52, .57, .61].flatMap(x => [-.028, .028].map(y => cy(.011, .014, [s * x, y, t * .034], 'z', 6))))} m="chrome" />
    <Turn pts={disc(.042, .08)} axis="z" p={[s * .68, 0, 0]} m="chrome" seg={20} /></group>
  return <Part id="brb" p={SHELF.brb} explode={[-.5, 0, 0]} label={[.1, 1.36, .1]} view={[.22, .34, 1]} dist={3.6}>
    <group scale={BIG}>
    {/* 兩端的角隅板座 */}
    {([-1, 1] as const).map(s => { const x = s * hx, y = cyy + s * hy; return <group key={s}>
      <G id={'s-brbst' + s} make={() => [RB([.26, .035, .3], [x, .018, 0]), bx([.07, y - .1, .09], [x, (y - .1) / 2 + .03, -.05]), ext([[x - .09, y - .13], [x + .09, y - .13], [x + .06, y + .03], [x - .06, y + .03]], .022, -.052), ...[-1, 1].map(t => bx([.07, .11, .022], [x, y - .04, t * .052]))]} m="enamelDark" />
      <G id={'s-brbpin' + s} make={() => [cy(.02, .15, [x, y, 0], 'z', 12), ...[-.09, .09].flatMap(q => [-.1, .1].map(z => cy(.014, .02, [x + q, .045, z], 'y', 6)))]} m="chrome" />
    </group> })}
    <group position={[0, cyy, 0]} rotation={[0, 0, TILT]}>
      <group>{tip(-1)}</group><group ref={end}>{tip(1)}</group>
      <group ref={core}>
        <G id="s-brbcore" make={() => [bx([.92, .09, .03], [0, 0, 0])]} m="steel" />
        {/* 無握裹層：包住鋼芯，讓鋼芯可以自由伸縮 */}
        <G id="s-debond" make={() => [bx([.64, .112, .05], [-.12, 0, 0]), bx([.24, .112, .024], [.32, 0, -.014])]} m="rubber" />
      </group>
      {/* 圍束套管內的砂漿：前半剖掉 */}
      <Up d={[0, .2, 0]}><G id="s-grout" make={() => [bx([.86, .204, .085], [0, 0, -.058]), bx([.34, .044, .1], [-.26, .08, .035]), bx([.34, .044, .1], [-.26, -.08, .035])]} m="concrete" /></Up>
      <Up d={[0, .44, 0]}>
        <Cut at={[-.08, 0, 0]} a={[1, 0, 0]} b={[0, 0, 1]} reach={.8}>
          <Frame a={[.244, .88, .244]} th={.02} r={[0, 0, Math.PI / 2]} m="white" />
          {[-.425, .425].map(x => <Frame key={x} a={[.29, .045, .29]} th={.044} r={[0, 0, Math.PI / 2]} p={[x, 0, 0]} m="enamel" />)}
          <Frame a={[.268, .035, .268]} th={.015} r={[0, 0, Math.PI / 2]} m="enamel" />
        </Cut>
      </Up>
    </group>
    </group>
  </Part>
}

/* ---------- 帷幕牆單元 ---------- */
function CurtainUnit() {
  const cut = useStage(s => s.cut), sway = () => driftSignal() * .05
  return <Part id="curtain-wall" p={SHELF.curtain} explode={[-.55, 0, 0]} label={[.66, 1.62, .2]} view={[.66, .24, 1]} dist={4.7}>
    <group scale={BIG}>
    {/* 樓板邊緣與支撐 */}
    <G id="s-cslab" make={() => [bx([1.08, .13, .34], [0, .62, -.2])]} m="concrete" />
    <G id="s-cpost" make={() => [-.46, .46].flatMap(x => [bx([.06, .56, .06], [x, .28, -.3]), bx([.14, .025, .14], [x, .012, -.3])])} m="enamelDark" />
    <G id="s-cedge" make={() => [bx([1.09, .016, .35], [0, .555, -.2]), bx([1.09, .016, .02], [0, .68, -.035])]} m="darksteel" />
    {/* 錨定鐵件：固定在樓板上、勾住立柱 */}
    <G id="s-canchor" make={() => [-.44, .44].flatMap(x => [bx([.16, .02, .2], [x, .695, -.09]), bx([.02, .09, .09], [x - .045, .73, .0]), bx([.02, .09, .09], [x + .045, .73, .0])])} m="steel" />
    <G id="s-cbolt" make={() => [-.44, .44].flatMap(x => [...[-.05, .05].map(q => cy(.018, .02, [x + q, .715, -.13], 'y', 6)), cy(.012, .13, [x, .745, .01], 'x', 8)])} m="chrome" />
    <Shear y0={.06} h={1.38} bottom={zero} top={sway}>
      <group position={[0, 0, .07]}>
        {/* 立柱與橫料（鋁擠型，中空） */}
        {[-.44, .44].map(x => <Frame key={x} a={[.058, 1.42, .1]} th={.012} p={[x, .73, 0]} m="alu" />)}
        <G id="s-ctran" make={() => [.05, .64, 1.415].flatMap(y => [bx([.83, .045, .07], [0, y, 0]), bx([.83, .02, .02], [0, y + .028, .045])])} m="alu" />
        <G id="s-ccap" make={() => [-.44, .44].map(x => bx([.035, 1.42, .018], [x, .73, .072]))} m="anod" />
        <G id="s-cslot" make={() => [-.44, .44].map(x => bx([.008, 1.42, .01], [x, .73, .058]))} m="rubber" shadow={false} />
        {/* 雙層玻璃：內片完整；外片與間隔條剖開一角 */}
        <Up d={[0, 0, .24]}><G id="s-gin" make={() => [bx([.82, .72, .014], [0, 1.028, -.008])]} m="lens" shadow={false} /></Up>
        <Up d={[0, 0, .42]}><G id={'s-spacer' + cut} make={() => [bx([.79, .022, .03], [0, .68, .015]), bx([.022, .69, .03], [-.395, 1.025, .015]), ...(cut ? [bx([.34, .022, .03], [-.225, 1.375, .015]), bx([.022, .3, .03], [.395, .84, .015])] : [bx([.79, .022, .03], [0, 1.375, .015]), bx([.022, .69, .03], [.395, 1.025, .015])])]} m="steel" /></Up>
        <Up d={[0, 0, .6]}><G id={'s-gout' + cut} make={() => [ext(cut ? [[-.41, .668], [.41, .668], [.41, .9], [-.09, 1.388], [-.41, 1.388]] : [[-.41, .668], [.41, .668], [.41, 1.388], [-.41, 1.388]], .014, .038)]} m="lens" shadow={false} /></Up>
        {/* 剖開處的紅色邊線 */}
        {cut && <Up d={[0, 0, .6]}><G id="s-gred" make={() => [bx([.698, .014, .02], [.16, 1.144, .04], -.773), bx([.513, .014, .022], [.23, .2475, .042], .764)]} m="cut" shadow={false} /></Up>}
        {/* 層間板：鋁板、保溫棉、鋼背板 */}
        <Up d={[0, 0, .1]}><G id="s-back" make={() => [bx([.82, .545, .012], [0, .345, -.028])]} m="grey" /></Up>
        <Up d={[0, 0, .3]}><G id="s-wool" make={() => [bx([.8, .53, .048], [0, .345, .002])]} m="brass" /></Up>
        <Up d={[0, 0, .55]}><G id={'s-span' + cut} make={() => [ext(cut ? [[-.41, .075], [.05, .075], [.41, .42], [.41, .615], [-.41, .615]] : [[-.41, .075], [.41, .075], [.41, .615], [-.41, .615]], .02, .036)]} m="anod" /></Up>
      </group>
    </Shear>
    </group>
  </Part>
}

/* ---------- 鋼承板樓版 ---------- */
const wave = () => { const p: [number, number][] = []; for (let i = 0; i < 6; i++) { const x = -.6 + i * .2; p.push([x, .43], [x + .06, .43], [x + .09, .35], [x + .17, .35], [x + .2, .43]) } return p }
const slabPts = (x0: number, x1: number): [number, number][] => { const at = (x: number) => { const u = ((x + .6) % .2 + .2) % .2; return u < .06 ? .43 : u < .09 ? .43 - (u - .06) / .03 * .08 : u < .17 ? .35 : .35 + (u - .17) / .03 * .08 }
  const xs = [x0, x1, ...wave().map(q => q[0]).filter(x => x > x0 && x < x1)].sort((a, b) => a - b); return [...xs.map(x => [x, at(x)] as [number, number]), [x1, .53], [x0, .53]] }
function Deck() {
  const cut = useStage(s => s.cut)
  return <Part id="deck-slab" p={SHELF.deck} explode={[.55, 0, 0]} label={[0, 1.02, -.24]} view={[.42, .78, 1]} dist={3.3}>
    <group scale={BIG}>
    {/* 支承鋼梁與短柱 */}
    <G id="s-dbeam" make={() => [-.25, .25].flatMap(z => [bx([1.26, .022, .13], [0, .329, z]), bx([1.26, .08, .024], [0, .28, z]), bx([1.26, .022, .13], [0, .231, z])])} m="enamel" />
    <G id="s-dleg" make={() => [-.52, .52].flatMap(x => [-.25, .25].flatMap(z => [bx([.07, .22, .07], [x, .11, z]), bx([.14, .025, .14], [x, .012, z])]))} m="enamelDark" />
    <Up d={[0, .12, 0]}><G id="s-dsteel" make={() => { const w = wave(); return [ext([...w, ...w.map(([x, y]) => [x, y - .014] as [number, number]).reverse()], .74)] }} m="steel" /></Up>
    <Up d={[0, .06, 0]}>
      <G id="s-stud" make={() => range(6).flatMap(i => [-.25, .25].flatMap(z => [cy(.012, .12, [-.47 + i * .2, .41, z], 'y', 10), cy(.024, .018, [-.47 + i * .2, .475, z], 'y', 12)]))} m="darksteel" />
    </Up>
    <Up d={[0, .34, 0]}>
      <G id={'s-mesh' + cut} make={() => [...range(6).map(i => cy(.0065, cut ? .96 : 1.18, [cut ? -.12 : 0, .5, -.32 + i * .128], 'x', 8)), ...range(cut ? 8 : 10).map(i => cy(.0065, .72, [-.56 + i * .125, .512, 0], 'z', 8))]} m="anod" />
    </Up>
    <Up d={[0, .6, 0]}>
      <G id={'s-dconc' + cut} make={() => cut ? [ext(slabPts(-.6, -.2), .74), ext(slabPts(-.2, .22), .37, -.185)] : [ext(slabPts(-.6, .6), .74)]} m="concrete" />
      {cut && <G id="s-dred" make={() => [ext(slabPts(-.2, .22), .004, .001), bx([.004, .1, .37], [-.2, .48, .186]), bx([.004, .1, .37], [.221, .48, -.185])]} m="cut" shadow={false} />}
    </Up>
    </group>
  </Part>
}

/* ---------- 梁柱接頭 ---------- */
const CX = -.34, JY = .66, FACE = CX + .17
/** 梁翼板俯視輪廓：靠柱處全寬，往外一段圓弧切窄（梁翼切削／狗骨式） */
function flange(y: number) {
  const L = FACE + .92, half = (x: number) => { const u = (x - (FACE + .12)) / .34; return u > 0 && u < 1 ? .13 - .048 * Math.sin(u * Math.PI) : .13 }
  const xs = [FACE, ...range(21).map(i => FACE + .12 + i * .017), L], pts = [...xs.map(x => new THREE.Vector2(x, half(x))), ...[...xs].reverse().map(x => new THREE.Vector2(x, -half(x)))]
  return new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: .03, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + .015, 0)
}
function Joint() {
  const beam = useRef<THREE.Group>(null)
  useFrame(() => { beam.current!.rotation.z = driftSignal() * .035 })
  return <Part id="moment-joint" p={SHELF.joint} explode={[.6, 0, 0]} label={[.5, 1.3, .2]} view={[-.12, .55, 1]} dist={4}>
    <group scale={BIG}>
    <G id="s-jbase" make={() => [bx([.52, .04, .52], [CX, .02, 0])]} m="darksteel" />
    <G id="s-janchor" make={() => [-.2, .2].flatMap(x => [-.2, .2].flatMap(z => [cy(.024, .03, [CX + x, .055, z], 'y', 6), cy(.012, .07, [CX + x, .065, z], 'y', 8)]))} m="chrome" />
    {/* 箱型柱：前左角剖開，看得到裡面的橫隔板 */}
    <Cut at={[CX + .02, 0, 0]} a={[0, 0, 1]} b={[-1, 0, 0]} reach={.7}><Frame a={[.34, 1.26, .34]} th={.04} p={[CX, .66, 0]} m="enamel" /></Cut>
    <Up d={[0, 0, .5]}><G id="s-jdia" make={() => [JY + .165, JY - .165].flatMap(y => [bx([.262, .03, .262], [CX, y, 0])])} m="steel" /></Up>
    <G id="s-jcap" make={() => [bx([.36, .025, .17], [CX, 1.303, -.085]), bx([.17, .025, .17], [CX + .095, 1.303, .085])]} m="darksteel" />
    {/* 另一方向的短梁（往後） */}
    <G id="s-jstub" make={() => [bx([.18, .024, .24], [CX, JY + .165, -.29]), bx([.02, .31, .24], [CX, JY, -.29]), bx([.18, .024, .24], [CX, JY - .165, -.29])]} m="enamel" />
    <Up d={[.34, 0, 0]}><group position={[FACE, JY, 0]}><group ref={beam}><group position={[-FACE, -JY, 0]}>
      <G id="s-jfl" make={() => [flange(JY + .165), flange(JY - .165)]} m="enamel" />
      <G id="s-jweb" make={() => [bx([.92, .3, .022], [FACE + .46, JY, 0])]} m="enamel" />
      <G id="s-jend" make={() => [bx([.012, .36, .012], [FACE + .84, JY, .016]), bx([.012, .36, .012], [FACE + .84, JY, -.016])]} m="enamelDark" />
    </group></group></group></Up>
    {/* 全滲透銲道與背墊板 */}
    <G id="s-jweld" make={() => [JY + .165, JY - .165].flatMap(y => [1, -1].map(s => ext([[FACE, y + s * .015], [FACE + .035, y + s * .015], [FACE, y + s * .05]], .262)))} m="graphite" />
    <G id="s-jback" make={() => [JY + .137, JY - .193].map(y => bx([.025, .012, .28], [FACE + .012, y + .001, 0]))} m="steel" />
    {/* 剪力板與高強度螺栓 */}
    <Up d={[.16, 0, .34]}>
      <G id="s-jtab" make={() => [bx([.16, .25, .016], [FACE + .08, JY, .02])]} m="steel" />
      <G id="s-jwash" make={() => range(4).flatMap(i => [.05, .12].map(x => cy(.022, .006, [FACE + x, JY - .087 + i * .058, .031], 'z', 16)))} m="darksteel" />
      <G id="s-jbolt" make={() => range(4).flatMap(i => [.05, .12].flatMap(x => [cy(.016, .018, [FACE + x, JY - .087 + i * .058, .042], 'z', 6), cy(.008, .09, [FACE + x, JY - .087 + i * .058, .006], 'z', 8), cy(.016, .018, [FACE + x, JY - .087 + i * .058, -.022], 'z', 6)]))} m="chrome" />
    </Up>
    </group>
  </Part>
}

/* ---------- 黏滯阻尼器 ---------- */
const AY = .42
function Damper() {
  const oilL = useRef<THREE.Group>(null), oilR = useRef<THREE.Group>(null), k = useRef(0)
  const e = () => driftSignal() * .1
  useFrame((_, dt) => {
    const t = useStage.getState().explode; k.current = reduced ? t : THREE.MathUtils.damp(k.current, t, 7, dt)
    const p = -.07 + e(), a = -.36, b = .26
    oilL.current!.scale.x = p - .045 - a; oilL.current!.position.x = (a + p - .045) / 2; oilR.current!.scale.x = b - p - .045; oilR.current!.position.x = (p + .045 + b) / 2
    oilL.current!.visible = oilR.current!.visible = k.current < .05
  })
  return <Part id="viscous-damper" p={SHELF.damper} explode={[.6, 0, 0]} label={[0, .92, .1]} view={[.2, .42, 1]} dist={3.5}>
    <group scale={BIG}>
    {/* 左端固定座、右端滑座 */}
    <G id="s-vdst" make={() => [RB([.17, .035, .34], [-.56, .018, 0]), bx([.08, .3, .1], [-.56, .18, -.07]), ...[-1, 1].map(t => bx([.09, .17, .024], [-.56, AY - .02, t * .055]))]} m="enamelDark" />
    <G id="s-vdrail" make={() => [bx([.44, .03, .05], [.54, .015, -.1]), bx([.44, .03, .05], [.54, .015, .1])]} m="chrome" />
    <Slide get={e}><Up d={[.22, 0, 0]}><G id="s-vdcar" make={() => [RB([.19, .055, .32], [.54, .058, 0]), bx([.08, .27, .1], [.54, .2, -.07]), ...[-1, 1].map(t => bx([.09, .17, .024], [.54, AY - .02, t * .055]))]} m="enamel" /></Up></Slide>
    <group position={[0, AY, 0]}>
      <Turn pts={disc(.052, .062)} axis="z" p={[-.56, 0, 0]} m="steel" /><Turn pts={disc(.02, .16)} axis="z" p={[-.56, 0, 0]} m="chrome" />
      <Turn pts={disc(.05, .11)} axis="x" p={[-.47, 0, 0]} m="steel" />
      <Cut at={[0, 0, 0]} a={[0, 0, 1]} b={[0, 1, 0]} reach={.6}>
        <Turn pts={tube(.15, .118, .64)} axis="x" p={[-.05, 0, 0]} m="white" seg={64} />
        {[-.26, .16].map(x => <Turn key={x} pts={tube(.158, .118, .035)} axis="x" p={[x, 0, 0]} m="enamel" seg={64} />)}
        <Up d={[-.16, 0, 0]}><Turn pts={disc(.17, .07)} axis="x" p={[-.395, 0, 0]} m="enamelDark" seg={48} /></Up>
        <Up d={[.24, 0, 0]}><Turn pts={tube(.17, .047, .07)} axis="x" p={[.295, 0, 0]} m="enamelDark" seg={48} /><Turn pts={tube(.08, .047, .04)} axis="x" p={[.35, 0, 0]} m="brass" seg={32} /></Up>
      </Cut>
      <Bolts n={10} R={.135} size={.012} h={.016} p={[-.432, 0, 0]} r={[0, 0, Math.PI / 2]} m="chrome" />
      <Up d={[.24, 0, 0]}><Bolts n={10} R={.135} size={.012} h={.016} p={[.332, 0, 0]} r={[0, 0, -Math.PI / 2]} m="chrome" /></Up>
      {/* 活塞（附孔口）與活塞桿 */}
      <Up d={[.55, 0, 0]}><Slide get={e}>
        <Turn pts={tube(.116, .046, .09)} axis="x" p={[-.07, 0, 0]} m="brass" seg={48} />
        <Turn pts={tube(.119, .1, .02)} axis="x" p={[-.07, 0, 0]} m="rubber" seg={48} />
        <G id="s-orif" make={() => range(6).map(i => cy(.012, .096, [-.07, Math.cos(i * 1.047 + .5) * .076, Math.sin(i * 1.047 + .5) * .076], 'x', 10))} m="graphite" />
        <Turn pts={disc(.046, .66)} axis="x" p={[.21, 0, 0]} m="chrome" seg={32} />
        <Turn pts={disc(.052, .062)} axis="z" p={[.54, 0, 0]} m="steel" /><Turn pts={disc(.02, .16)} axis="z" p={[.54, 0, 0]} m="chrome" />
      </Slide></Up>
      {/* 阻尼油（活塞兩側） */}
      <group ref={oilL}><Turn pts={disc(.114, 1, .047, .002)} axis="x" m="amberglass" shadow={false} /></group>
      <group ref={oilR}><Turn pts={disc(.114, 1, .047, .002)} axis="x" m="amberglass" shadow={false} /></group>
    </group>
    </group>
  </Part>
}

export function Samples() {
  return <group>
    <Stand x={LX} shelves={[[SHELF.isolator, '鉛心橡膠隔震墊（放大）', 'LEAD-RUBBER BEARING, ENLARGED'], [SHELF.brb, '挫屈束制斜撐（放大）', 'BUCKLING-RESTRAINED BRACE'], [SHELF.curtain, '帷幕牆單元（放大）', 'CURTAIN WALL UNIT']]} />
    <Stand x={RX} shelves={[[SHELF.deck, '鋼承板樓版（放大）', 'STEEL DECK SLAB'], [SHELF.joint, '梁柱接頭（放大）', 'BEAM-COLUMN JOINT'], [SHELF.damper, '黏滯阻尼器（放大）', 'VISCOUS DAMPER']]} />
    <Isolator /><Brb /><CurtainUnit /><Deck /><Joint /><Damper />
  </group>
}
