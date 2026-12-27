/* 流向小珠：冷卻水與園區物流共用。一條路徑一串珠子，整組一次繪製 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { geo, reduced, useMat, type MatName, type V3 } from '../../kit'

/** n＝每條路徑的珠數；gap 有值時改依長度決定珠數 */
export function Beads({ paths, n = 8, gap, m, r, speed }: { paths: V3[][]; n?: number; gap?: number; m: MatName; r: number; speed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const data = useMemo(() => paths.map(p => {
    const v = p.map(q => new THREE.Vector3(...q)), cum = [0]; for (let i = 1; i < v.length; i++) cum.push(cum[i - 1] + v[i].distanceTo(v[i - 1]))
    return { v, cum, n: gap ? Math.max(1, Math.round(cum[cum.length - 1] / gap)) : n }
  }), [paths, n, gap])
  const total = data.reduce((a, d) => a + d.n, 0), o = useMemo(() => new THREE.Object3D(), [])
  const put = (t: number) => {
    let id = 0
    for (const { v, cum, n } of data) {
      const L = cum[cum.length - 1]
      for (let k = 0; k < n; k++) {
        const d = (k / n * L + t * speed) % L; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++
        o.position.lerpVectors(v[i - 1], v[i], (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)); o.scale.setScalar(Math.max(0, Math.min(1, d * 5, (L - d) * 5))); o.updateMatrix(); ref.current!.setMatrixAt(id++, o.matrix)
      }
    }
    ref.current!.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => { put(0); ref.current!.computeBoundingSphere() }, [data])
  useFrame(({ clock }) => { if (!reduced) put(clock.elapsedTime) })
  return <instancedMesh ref={ref} args={[geo('bead' + r, () => new THREE.SphereGeometry(r, 10, 8)), undefined, total]} material={useMat(m)} raycast={() => null} frustumCulled={false} />
}
