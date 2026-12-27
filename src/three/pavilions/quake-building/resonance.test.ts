import { describe, expect, it } from 'vitest'
import { relative, solve, transmit, type Params } from './resonance'

const base: Params = { mass: 5000, stiff: 2, damp: 5, tg: 1, iso: 'off', kiso: 8 }

describe('共振與隔震（手算值）', () => {
  it('預設：T＝0.99 s、放大 10.03 倍、相對位移約 9.9 倍', () => {
    const s = solve(base)
    expect(s.period).toBeCloseTo(.99, 2); expect(s.amp).toBeCloseTo(10.03, 1); expect(s.rel).toBeCloseTo(9.86, 1); expect(s.isoRel).toBeNull()
  })
  it('加裝隔震層：T＝5.07 s、0.074 倍、相對 1.04 倍、隔震層 1.00 倍', () => {
    const s = solve({ ...base, iso: 'on' })
    expect(s.period).toBeCloseTo(5.07, 2); expect(s.amp).toBeCloseTo(.074, 3); expect(s.rel).toBeCloseTo(1.04, 2); expect(s.isoRel).toBeCloseTo(1, 2); expect(s.zeta).toBeCloseTo(.15, 6)
  })
  it('阻尼比 10% 約 5.1 倍；隔震遇到 5 秒長週期約 3.4 倍', () => {
    expect(solve({ ...base, damp: 10 }).amp).toBeCloseTo(5.1, 1)
    expect(solve({ ...base, iso: 'on', tg: 5 }).amp).toBeCloseTo(3.4, 1)
    expect(solve({ ...base, iso: 'on', tg: 5 }).amp / solve({ ...base, iso: 'on' }).amp).toBeGreaterThan(44)
  })
  it('等效阻尼比上限 30%', () => { expect(solve({ ...base, damp: 20 }).zeta).toBeCloseTo(.2, 6); expect(solve({ ...base, damp: 20, iso: 'on' }).zeta).toBeCloseTo(.3, 6) })
  it('極限：很硬的結構跟著地面走；週期比 √2 時放大恰為 1', () => {
    expect(transmit(.01, .05)).toBeCloseTo(1, 3); expect(relative(.01, .05)).toBeCloseTo(0, 3)
    expect(transmit(Math.SQRT2, .05)).toBeCloseTo(1, 6); expect(transmit(Math.SQRT2, .3)).toBeCloseTo(1, 6)
  })
  it('絕對運動＝地面＋相對（含相位），和放大倍率公式一致', () => {
    for (const p of [base, { ...base, iso: 'on' as const }, { ...base, tg: 3, damp: 12 }]) {
      const s = solve(p)
      expect(Math.hypot(1 + s.rel * Math.cos(s.phase), s.rel * Math.sin(s.phase))).toBeCloseTo(s.amp, 6)
    }
  })
})
