/* 頂部調諧質量阻尼器：鋼板疊成的質量塊、懸吊鋼索、斜置的黏滯阻尼器與底部緩衝環 */
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { useStage } from '../../../store'
import { Part, geo, useMat, type MatName, type V3 } from '../../kit'
import { Plate } from '../../kit/solid'
import { TMD } from './sim'
import { pose } from './pose'
import { G, Keep, Slide, bx, cy, range, yf } from './util'

const MY = yf(10) + .36, HY = .207          // 質量塊中心高、半高
const HANG = yf(12) - .2                    // 鋼索上端
const RB = (a: V3, p: V3, r = .012) => new RoundedBoxGeometry(...a, 2, r).translate(...p)
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

/** 兩端各自跟著某一層移動的直桿（鋼索、阻尼器）。list＝[起點, 起點所在自由度, 終點, 終點自由度]，from–to 為取用長度比例 */
type Rod = [V3, number, V3, number]
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vd = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), mm = new THREE.Matrix4(), sc = new THREE.Vector3()
function Rods({ list, r, m, from = 0, to = 1 }: { list: Rod[]; r: number; m: MatName; from?: number; to?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null), mat = useMat(m)
  const place = () => {
    const o = ref.current!
    list.forEach(([a, i, b, j], k) => {
      va.set(a[0] + pose.d[i], a[1], a[2]); vb.set(b[0] + pose.d[j], b[1], b[2]); vd.subVectors(vb, va); const L = vd.length()
      va.addScaledVector(vd, (from + to) / 2); q.setFromUnitVectors(UP, vd.divideScalar(L)); o.setMatrixAt(k, mm.compose(va, q, sc.set(1, L * (to - from), 1)))
    })
    o.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => { place(); ref.current!.computeBoundingSphere() }, [])
  useFrame(place)
  return <instancedMesh ref={ref} args={[geo('qb-rod' + r, () => new THREE.CylinderGeometry(r, r, 1, 12)), undefined, list.length]} material={mat} castShadow frustumCulled={false} />
}
/** 拆解後收起，避免鋼索與阻尼器懸在半空 */
function Joined({ children }: { children: ReactNode }) { return useStage(s => s.explode < .05) ? <>{children}</> : null }

const CABLES: Rod[] = CORNERS.map(([a, b]) => [[a * .34, HANG, b * .25], 12, [a * .34, MY + HY + .07, b * .25], TMD])
const DAMPERS: Rod[] = CORNERS.map(([a, b]) => [[a * .47, yf(10) + .045, b * .62], 10, [a * .33, MY - HY + .03, b * .39], TMD])

function Mass() {
  return <Slide get={() => pose.d[TMD]}>
    <Part id="tmd" explode={[0, .25, 2.3]} p={[0, MY, 0]} label={[0, HY + .2, .36]} view={[.32, .22, 1]} dist={3.3}>
      <Keep with="tmd-support">
      {range(5).map(i => <G key={i} id={'tmdpl' + i} make={() => [RB([.86, .077, .72], [0, -HY + .041 + i * .083, 0])]} m={i === 2 ? 'enamelDark' : 'darksteel'} />)}
      {/* 穿心螺桿、螺帽、側面夾板與吊耳 */}
      <G id="tmdrod" make={() => CORNERS.flatMap(([a, b]) => [cy(.016, HY * 2 + .06, [a * .36, 0, b * .29]), cy(.032, .026, [a * .36, HY + .012, b * .29], 'y', 6), cy(.042, .008, [a * .36, HY + .002, b * .29]), cy(.032, .026, [a * .36, -HY - .012, b * .29], 'y', 6)])} m="chrome" />
      <G id="tmdclamp" make={() => [-.22, .22].flatMap(x => [-1, 1].map(s => bx([.06, HY * 2, .014], [x, 0, s * .366])))} m="steel" />
      <G id="tmdbolt" make={() => [-.22, .22].flatMap(x => [-1, 1].flatMap(s => range(5).map(i => cy(.012, .016, [x, -HY + .041 + i * .083, s * .377], 'z', 6))))} m="graphite" shadow={false} />
      <G id="tmdlug" make={() => CORNERS.flatMap(([a, b]) => [bx([.09, .012, .09], [a * .34, HY + .006, b * .25]), bx([.022, .085, .06], [a * .34, HY + .05, b * .25]), cy(.014, .06, [a * .34, HY + .07, b * .25], 'x', 10)])} m="steel" />
      <G id="tmdpin" make={() => [cy(.05, .2, [0, -HY - .09, 0]), cy(.11, .03, [0, -HY - .015, 0], 'y', 24)]} m="steel" />
      <G id="tmdfoot" make={() => CORNERS.map(([a, b]) => bx([.07, .05, .07], [a * .33, -HY - .012, b * .39 * .9]))} m="darksteel" />
      <Plate lines={['調諧質量阻尼器', 'TUNED MASS DAMPER']} a={[.34, .11]} p={[0, .0, .369]} />
      </Keep>
    </Part>
  </Slide>
}

function Support() {
  return <Part id="tmd-support" label={[.42, yf(10) + .1, .7]} view={[.55, .16, 1]} dist={3.3}>
    <Keep with="tmd">
    {/* 屋頂吊掛梁與鋼索上錨座 */}
    <Slide get={() => pose.d[12]}>
      <G id="hbeam" make={() => [-.34, .34].flatMap(x => [bx([.085, .014, 2.28], [x, yf(12) - .149, 0]), bx([.022, .03, 2.28], [x, yf(12) - .167, 0]), bx([.085, .014, 2.28], [x, yf(12) - .186, 0])])} m="enamelDark" />
      <G id="hseat" make={() => CORNERS.flatMap(([a, b]) => [bx([.11, .022, .1], [a * .34, HANG - .004, b * .25]), cy(.026, .06, [a * .34, HANG - .032, b * .25], 'z', 12), bx([.012, .05, .076], [a * .34 - .03, HANG - .03, b * .25]), bx([.012, .05, .076], [a * .34 + .03, HANG - .03, b * .25])])} m="darksteel" />
    </Slide>
    {/* 第 10 層上的緩衝環與阻尼器座 */}
    <Slide get={() => pose.d[10]}>
      <group position={[0, yf(10), 0]}>
        <G id="bumpbase" make={() => [bx([.56, .024, .5], [0, .012, 0]), ...CORNERS.map(([a, b]) => bx([.06, .11, .06], [a * .2, .075, b * .18]))]} m="enamelDark" />
        <G id="bumpframe" make={() => [bx([.48, .045, .045], [0, .11, -.19]), bx([.48, .045, .045], [0, .11, .19]), bx([.045, .045, .34], [-.215, .11, 0]), bx([.045, .045, .34], [.215, .11, 0])]} m="steel" />
        <G id="bumppad" make={() => [bx([.2, .06, .03], [0, .11, -.155]), bx([.2, .06, .03], [0, .11, .155]), bx([.03, .06, .2], [-.18, .11, 0]), bx([.03, .06, .2], [.18, .11, 0])]} m="rubber" />
        <G id="dseat" make={() => CORNERS.flatMap(([a, b]) => [bx([.14, .02, .14], [a * .47, .01, b * .62]), bx([.03, .06, .08], [a * .47, .045, b * .62]), cy(.018, .1, [a * .47, .045, b * .62], 'z', 10)])} m="darksteel" />
        <G id="dbolt" make={() => CORNERS.flatMap(([a, b]) => CORNERS.map(([c, d]) => cy(.01, .016, [a * .47 + c * .05, .026, b * .62 + d * .05], 'y', 6)))} m="chrome" shadow={false} />
      </group>
    </Slide>
    </Keep>
    <Keep with="tmd"><Joined>
      <Rods list={CABLES} r={.013} m="graphite" /><Rods list={CABLES} r={.024} m="steel" from={0} to={.14} /><Rods list={CABLES} r={.024} m="steel" from={.86} to={1} />
      <Rods list={DAMPERS} r={.036} m="turned" from={.08} to={.62} /><Rods list={DAMPERS} r={.046} m="enamel" from={.55} to={.62} /><Rods list={DAMPERS} r={.016} m="chrome" from={.55} to={1} />
    </Joined></Keep>
  </Part>
}

export function TunedMass() { return <group><Mass /><Support /></group> }
