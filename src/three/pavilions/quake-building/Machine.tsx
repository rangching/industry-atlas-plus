/* 耐震鋼骨高樓剖面教具（通用示意，非任何實際建物或產品）。1 單位約 6.25 m，接頭、隔震墊、阻尼器等刻意放大。
   由下到上：基樁與筏式基礎、連續壁、隔震墊、鋼骨樓層與斜撐、阻尼器、帷幕、頂部阻尼球；兩側展示架是放大樣本。
   位移由 sim.ts 的剪力屋架模型即時計算，僅供教學，不可作為設計或安全評估依據。 */
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { calm, geo } from '../../kit'
import { usePrefs, useStage } from '../../../store'
import type { SceneDef } from '../../Stage'
import { Frame } from './building'
import { Ground } from './ground'
import { Hud } from './Hud'
import { Driver } from './pose'
import { Samples } from './samples'
import { N } from './sim'
import { TunedMass } from './tmd'
import { H, Lift, XS, ZS, bx, merged, range, yf } from './util'

/** 暫停或減少動態時：原本（沒有位移）的結構輪廓，和位移後的結構對照 */
function Ghost() {
  const still = usePrefs(s => s.still), show = still || calm
  if (!show) return null
  return <GhostFrame />
}
function GhostFrame() {
  const [m] = useState(() => new THREE.MeshBasicMaterial({ color: '#5f7f9c', transparent: true, opacity: .5, depthWrite: false }))
  useEffect(() => () => m.dispose(), [m])
  const g = geo('qb-ghost', () => merged([
    ...[XS[0] - .08, ...XS.slice(1, 3), XS[3] + .08].map(x => bx([.034, N * H, .034], [x, yf(0) + N * H / 2, ZS[2] + .12])),
    ...range(N + 1).flatMap(i => [bx([3.76, .022, .022], [0, yf(i), ZS[2] + .12]), ...[XS[0] - .08, XS[3] + .08].map(x => bx([.022, .022, 2.32], [x, yf(i), 0]))]),
  ]))
  return <mesh geometry={g} material={m} raycast={() => null} />
}

/** 畫面上很小的網格不投影子，省繪製呼叫 */
function trimShadows(root: THREE.Object3D) {
  root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere!.radius < .5) m.castShadow = false })
}
function Scene() {
  const root = useRef<THREE.Group>(null), cut = useStage(s => s.cut)
  useEffect(() => trimShadows(root.current!), [cut])
  return <group ref={root}>
    <Driver />
    <Ground />
    <Lift by={[0, 1.3, 0]}><Frame /><TunedMass /><Ghost /></Lift>
    <Samples />
    <Hud />
  </group>
}
/* 手機：左下的裝置開關橫貼底邊，鏡頭往下移、拉遠一點，讓模型完整露在上方 */
const small = typeof matchMedia !== 'undefined' && matchMedia('(max-width:560px)').matches
const VIEW = [6.8, 4.35, 20.4], AT = [-.2, small ? 3 : 4.65, 0], FAR = small ? 1.3 : 1
const def: SceneDef = { Scene, pos: [AT[0] + VIEW[0] * FAR, AT[1] + VIEW[1] * FAR, VIEW[2] * FAR], target: [AT[0], AT[1], AT[2]], aspect: 1.18, radius: 10, ground: 0 }
export default def
