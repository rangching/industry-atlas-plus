/* 塑料自己的材質：依填充程度露出、依溫度變色（藍＝固態塑料，橘＝熔膠）。支援零件淡出與剖面 */
import { useContext, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { Ctx } from '../../kit'

export const RESIN = '#2b9bd3', MELT = '#ff8a14', SOFT = '#f2c335'
const cold = new THREE.Color(RESIN), hot = new THREE.Color(MELT)
export type Resin = THREE.MeshStandardMaterial & { u: { uFill: { value: number }; uHot: { value: number } }; clip: THREE.Plane }
/** 杯件材質。幾何為旋轉體（軸＝y，澆口在 y＝top 的中心）；clip.constant 為世界座標 z 的切面 */
function cupMaterial(top: number, full: number) {
  const u = { uFill: { value: 1 }, uHot: { value: 0 } }, clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 10)
  const m = new THREE.MeshStandardMaterial({ color: RESIN, roughness: .38, side: THREE.DoubleSide, clippingPlanes: [clip] }) as Resin
  m.u = u; m.clip = clip
  m.onBeforeCompile = sh => {
    sh.uniforms.uFill = u.uFill; sh.uniforms.uHot = u.uHot; sh.uniforms.uCold = { value: cold }; sh.uniforms.uMelt = { value: hot }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; uniform float uFill; uniform float uHot; uniform vec3 uCold; uniform vec3 uMelt;')
      .replace('#include <color_fragment>', `#include <color_fragment>
if (length(vR.xz) + max(0.0, ${top.toFixed(3)} - vR.y) > uFill * ${full.toFixed(3)}) discard;
diffuseColor.rgb = mix(uCold, uMelt, uHot);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uMelt * uHot * 0.35;\nif (!gl_FrontFacing) totalEmissiveRadiance += diffuseColor.rgb * 0.3;')
  }
  m.customProgramCacheKey = () => 'resin-cup'
  return m
}
function dimmed<M extends THREE.Material>(m: M, dim: boolean) { m.transparent = dim; m.opacity = dim ? .12 : 1; m.depthWrite = !dim; m.needsUpdate = true; return m }
/** 跟著所在零件淡出的杯件材質 */
export function useCup(top: number, full: number) {
  const dim = useContext(Ctx) === 'dim', m = useMemo(() => cupMaterial(top, full), [top, full])
  useEffect(() => { dimmed(m, dim) }, [m, dim]); useEffect(() => () => m.dispose(), [m])
  return m
}
/** 一般塑料材質：color 省略時用實例顏色或頂點色；glow＝發熱微光 */
export function usePlastic(color: string = '#ffffff', glow = 0, vertex = false) {
  const dim = useContext(Ctx) === 'dim'
  const m = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: .42, side: THREE.DoubleSide, vertexColors: vertex, emissive: new THREE.Color(glow ? color : '#000000'), emissiveIntensity: glow }), [color, glow, vertex])
  useEffect(() => { dimmed(m, dim) }, [m, dim]); useEffect(() => () => m.dispose(), [m])
  return m
}
/** 放在 Part 裡的塑料網格：在零件內部才讀材質狀態，點選別的零件時才會一起變淡 */
export function Plastic({ g, color, glow, vertex, p }: { g: THREE.BufferGeometry; color?: string; glow?: number; vertex?: boolean; p?: [number, number, number] }) {
  return <mesh geometry={g} material={usePlastic(color, glow, vertex)} position={p} raycast={() => null} />
}
