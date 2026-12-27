import { describe, expect, it } from 'vitest'
import { solve } from './heat'

const base = { mass: 100, t0: 25, tap: 1620, eff: 65, mw: 70 }
describe('電弧爐熔鋼用電', () => {
  it('手算值：100 t、25 → 1,620 °C、η 0.65、70 MW', () => {
    const s = solve(base) // 0.70×1505 + 247 + 0.82×90 = 1374.3 kJ/kg
    expect(s.theory).toBeCloseTo(1374.3 / 3.6, 6); expect(Math.round(s.theory)).toBe(382)
    expect(Math.round(s.actual)).toBe(587); expect(s.minutes).toBeCloseTo(50.3, 1)
    expect(Math.round(s.co2)).toBe(274)
  })
  it('預熱到 500 °C：445 kWh/t、約 38 分鐘', () => {
    const s = solve({ ...base, t0: 500 })
    expect(Math.round(s.actual)).toBe(445); expect(s.minutes).toBeCloseTo(38.2, 1)
    expect(s.actual / solve(base).actual).toBeCloseTo(.758, 3)
  })
  it('出鋼 1,700 °C：只多約 5%', () => expect(solve({ ...base, tap: 1700 }).actual / solve(base).actual).toBeCloseTo(1.048, 3))
  it('功率加倍：時間減半、每噸用電不變', () => {
    const a = solve(base), b = solve({ ...base, mw: 140 })
    expect(b.minutes).toBeCloseTo(a.minutes / 2, 10); expect(b.actual).toBe(a.actual)
  })
  it('熱量分配加總等於理論值，加散失等於實際用電；極端值皆為有限正數', () => {
    for (const mass of [30, 250]) for (const t0 of [25, 800]) for (const tap of [1560, 1700]) for (const eff of [50, 80]) for (const mw of [20, 150]) {
      const s = solve({ mass, t0, tap, eff, mw })
      expect(s.solid + s.melt + s.over).toBeCloseTo(s.theory, 8); expect(s.theory + s.loss).toBeCloseTo(s.actual, 8)
      expect(Object.values(s).every(v => Number.isFinite(v) && v > 0)).toBe(true)
    }
  })
})
