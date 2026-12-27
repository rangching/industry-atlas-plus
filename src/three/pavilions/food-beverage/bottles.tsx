/* 線上的瓶子：瓶胚、瓶身、液體與瓶蓋各一個實例群，每幀由共同相位更新 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { geo, reduced, useMat } from '../../kit'
import { useStage } from '../../../store'
import { COUNT, at, bottleS, progress, wheel } from './line'
import { CAP_AT, MY, clock, fill, grow, offset, smooth } from './motion'
import { COOL } from './parts'

/* 輪廓由瓶底到瓶口（瓶口在 y＝0）。瓶胚與瓶子點數相同，才能在兩者間連續變形 */
type P = [number, number]
const NECK: P[] = [[.047, -.115], [.045, -.088], [.066, -.082], [.066, -.068], [.045, -.064], [.048, -.045], [.043, -.036], [.048, -.026], [.043, -.017], [.047, -.008], [.045, 0]]
const BODY: P[] = [[0, -.755], [.052, -.78], [.1, -.776], [.119, -.75], [.121, -.71], [.121, -.6], [.11, -.575], [.121, -.55], [.121, -.43], [.11, -.405], [.121, -.38], [.121, -.27], [.108, -.215], [.074, -.155], ...NECK]
const PRE: P[] = [[0, -.36], [.022, -.357], [.04, -.346], [.051, -.33], [.055, -.31], [.055, -.29], [.055, -.27], [.055, -.25], [.055, -.23], [.055, -.21], [.055, -.19], [.054, -.17], [.052, -.15], [.049, -.132], ...NECK]
const lathe = (p: P[]) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), 22)
export const preformG = () => geo('fb-preform', () => lathe(PRE))
export const capG = () => new THREE.CylinderGeometry(.052, .053, .046, 20)
const morphG = () => geo('fb-morph', () => { const a = lathe(BODY), b = lathe(PRE); a.setAttribute('p2', b.attributes.position); a.setAttribute('n2', b.attributes.normal); return a })
/** 透明寶特瓶：邊緣較濃，白底上也看得出外形；pre＝1 時是較厚的瓶胚 */
function petMat() {
  const m = new THREE.MeshPhysicalMaterial({ color: '#cfeaf5', transparent: true, opacity: .25, roughness: .06, metalness: 0, depthWrite: false, clearcoat: 1, clearcoatRoughness: .05 })
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 p2; attribute vec3 n2; attribute float aPre; varying float vPre;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(normal, n2, aPre));')
      .replace('#include <begin_vertex>', 'vec3 transformed = mix(position, p2, aPre); vPre = aPre;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPre;')
      .replace('#include <opaque_fragment>', `float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 1.6);
diffuseColor.a = clamp(mix(diffuseColor.a, 0.5, vPre) + rim * 0.66, 0.0, 0.92);
outgoingLight = mix(outgoingLight, vec3(0.22, 0.42, 0.52) * (vec3(0.6) + 0.4 * diffuse), rim * 0.55);
#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'fb-pet'
  return m
}
const o = new THREE.Object3D(), tint = new THREE.Color(), HOT = new THREE.Color('#ff8a55'), WHITE = new THREE.Color('#ffffff'), ofs = [0, 0, 0]
export function Bottles() {
  const body = useRef<THREE.InstancedMesh>(null), liquid = useRef<THREE.InstancedMesh>(null), cap = useRef<THREE.InstancedMesh>(null), k = useRef(useStage.getState().explode)
  const pet = useMemo(petMat, []), aPre = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1).setUsage(THREE.DynamicDrawUsage), [])
  const bodyG = useMemo(() => { const g = morphG().clone(); g.setAttribute('aPre', aPre); return g }, [aPre])
  const tea = useMemo(() => new THREE.MeshPhysicalMaterial({ color: COOL, roughness: .25, emissive: '#3a1c00', emissiveIntensity: .45 }), [])
  useEffect(() => () => { pet.dispose(); bodyG.dispose(); tea.dispose() }, [pet, bodyG, tea])
  const run = (dt: number) => {
    const t = useStage.getState().explode; k.current = reduced ? t : THREE.MathUtils.damp(k.current, t, 7, dt)
    const w = wheel('cap'), capS = w.s0 + CAP_AT * (w.s1 - w.s0)
    for (let i = 0; i < COUNT; i++) {
      const s = bottleS(i, clock.phase), [x, z] = at(s); offset(s, k.current, ofs)
      const g = grow(s), f = fill(s)
      o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.position.set(x + ofs[0], MY + ofs[1], z + ofs[2]); o.updateMatrix(); body.current!.setMatrixAt(i, o.matrix)
      aPre.setX(i, 1 - g)
      const heat = smooth(.4, 1.6, s) * (1 - smooth(.45, .95, progress('blow', s)))
      body.current!.setColorAt(i, tint.copy(WHITE).lerp(HOT, heat * .85))
      o.position.y = MY - .775 + ofs[1]; o.scale.set(1, f, 1); if (!f) o.scale.set(0, 0, 0); o.updateMatrix(); liquid.current!.setMatrixAt(i, o.matrix)
      o.position.y = MY + .006 + ofs[1]; o.scale.setScalar(s >= capS ? 1 : 0); o.updateMatrix(); cap.current!.setMatrixAt(i, o.matrix)
    }
    for (const m of [body, liquid, cap]) m.current!.instanceMatrix.needsUpdate = true
    body.current!.instanceColor!.needsUpdate = true; aPre.needsUpdate = true
  }
  useEffect(() => { run(0) }, [])
  useFrame((_, dt) => run(dt))
  const liqG = geo('fb-liquid', () => new THREE.LatheGeometry([[0, 0], [.05, -.001], [.095, .003], [.113, .05], [.114, .49], [.1, .55], [.066, .615], [0, .62]].map(q => new THREE.Vector2(...q as P)), 18))
  return <group raycast={() => null}>
    <instancedMesh ref={liquid} args={[liqG, tea, COUNT]} frustumCulled={false} castShadow raycast={() => null} />
    <instancedMesh ref={cap} args={[geo('fb-cap', capG), undefined, COUNT]} material={useMat('white')} frustumCulled={false} castShadow raycast={() => null} />
    <instancedMesh ref={body} args={[bodyG, pet, COUNT]} frustumCulled={false} renderOrder={3} raycast={() => null} />
  </group>
}
