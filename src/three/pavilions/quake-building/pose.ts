/* 模擬結果換算成畫面位移：每影格由 Driver 更新，各構件在自己的 useFrame 讀取（不配置新物件） */
import { useRef } from 'react'
import { create } from 'zustand'
import { useFrame } from '@react-three/fiber'
import { useStage } from '../../../store'
import { reduced } from '../../kit'
import { DOF, N, TMD, advance, configure, groundAt, makeState, steady, topPeak, type Config } from './sim'

export const PER_M = 1 / 6.25          // 模型 1 單位約 6.25 m
export const MAG = 10, MAG_NEAR = 2    // 位移放大倍率；近看零件時縮小，鏡頭才對得準
export const STROKE = .1               // 阻尼球相對頂樓的可見行程上限（緩衝裝置擋住）

/** g＝地面、d[i]＝各樓板、d[TMD]＝阻尼球，皆為畫面單位的絕對位移；x 為未放大的相對位移 m */
export const pose = { g: 0, d: new Float64Array(DOF), x: new Float64Array(DOF) }
export type Ui = Config & { cm: number; mag: number; still: boolean }
export const useSim = create<Ui>(() => ({ iso: false, damp: false, tmd: false, cm: 0, mag: MAG, still: false }))

/** 放大樣本用的訊號（−1…1），不受倍率影響 */
const clamp = (v: number) => Math.max(-1, Math.min(1, v))
export const isoSignal = () => clamp(-pose.x[0] / .035)
export const driftSignal = () => clamp((pose.x[2] - pose.x[1]) / .056)

export function Driver() {
  const r = useRef({ s: makeState(), mag: MAG, key: '', clock: 0, warm: false })
  useFrame((_, dt) => {
    const k = r.current, { iso, damp, tmd } = useSim.getState(), step = Math.min(dt, .05)
    configure(k.s, { iso, damp, tmd })
    if (!k.warm) { advance(k.s, 24 + .4); k.warm = true }   // 一進場就是穩定的擺動
    const near = useStage.getState().part != null
    k.mag = near ? MAG_NEAR : reduced ? MAG : Math.min(MAG, k.mag + step * 12)
    const u = k.mag * PER_M
    let g = 0, peak: number
    if (reduced) {
      const key = `${iso}${damp}${tmd}`
      if (k.key !== key) { k.key = key; pose.x.set(steady({ iso, damp, tmd }).pose) }
      peak = pose.x[N]
    } else {
      k.key = ''
      advance(k.s, step); pose.x.set(k.s.x); g = groundAt(k.s.t); peak = topPeak(k.s)
    }
    pose.g = g * u
    for (let i = 0; i <= N; i++) pose.d[i] = (g + pose.x[i]) * u
    pose.d[TMD] = pose.d[N] + STROKE * Math.tanh((pose.x[TMD] - pose.x[N]) * u / STROKE)
    k.clock += step
    const cm = Math.round(Math.abs(peak) * 100), mag = Math.round(k.mag), now = useSim.getState()
    if ((k.clock > .25 || now.mag !== mag || now.still !== reduced) && (now.cm !== cm || now.mag !== mag || now.still !== reduced)) { k.clock = 0; useSim.setState({ cm, mag, still: reduced }) }
  })
  return null
}
