import { describe, expect, it } from 'vitest'
import { D, DT, K, N, T1, advance, configure, makeState, steady, step, topPeak, type Config } from './sim'

const OFF: Config = { iso: false, damp: false, tmd: false }
const off = steady(OFF)

describe('耐震高樓的多自由度模型', () => {
  it('手算值：均勻剪力屋架的第一模態週期與共振時的頂樓位移', () => {
    expect(2 * Math.PI / (2 * Math.sqrt(K) * Math.sin(Math.PI / 50))).toBeCloseTo(T1, 10)
    // Γ₁·φ頂＝(Σφ／Σφ²)·φ₁₂，φj＝sin(jπ/25)：Σφ＝7.947、Σφ²＝6.25 → 1.269；共振放大 1/(2×0.05)＝10
    expect(off.top / D).toBeGreaterThan(12.69 * .94); expect(off.top / D).toBeLessThan(12.69 * 1.06)
  })
  it('關閉所有裝置時，共振位移最大', () => {
    for (const iso of [false, true]) for (const damp of [false, true]) for (const tmd of [false, true])
      if (iso || damp || tmd) expect(steady({ iso, damp, tmd }).top).toBeLessThan(off.top)
  })
  it('開隔震後，上部樓層的層間位移明顯變小，位移集中到隔震層', () => {
    const r = steady({ ...OFF, iso: true })
    expect(r.drift).toBeLessThan(off.drift * .2); expect(r.iso).toBeGreaterThan(r.drift * 3); expect(off.iso).toBe(0)
  })
  it('開阻尼球後頂樓位移變小；開阻尼器後更小於一半', () => {
    expect(steady({ ...OFF, tmd: true }).top).toBeLessThan(off.top * .75)
    expect(steady({ ...OFF, damp: true }).top).toBeLessThan(off.top * .5)
  })
  it('跑到一半關掉隔震，層間位移不跳動，之後回到固定基礎', () => {
    const s = makeState(); configure(s, { ...OFF, iso: true }); advance(s, 7)
    const d = s.x[N] - s.x[0]; configure(s, OFF); expect(s.x[N]).toBeCloseTo(d, 12); expect(s.x[0]).toBe(0)
    advance(s, 40); expect(topPeak(s)).toBeCloseTo(off.top, 2)
  })
  it('長時間計算不發散、沒有 NaN', () => {
    const s = makeState(); configure(s, { iso: true, damp: true, tmd: true }); for (let i = 0; i < 60 / DT; i++) step(s, DT)
    expect(Array.from(s.x).every(v => Number.isFinite(v) && Math.abs(v) < 1)).toBe(true)
  })
})
