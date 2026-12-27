import { describe, expect, it } from 'vitest'
import { CAVITIES, clampKN, coolTime, solve, tonForce } from './molding'

const base = { area: 150, cav: 2, wall: 2, melt: 230, mold: 40 }
describe('鎖模力與冷卻時間', () => {
  it('手算值：150 cm²、2 穴、35 MPa → 1,050 kN（107 公噸力）', () => {
    expect(clampKN(150, 2)).toBeCloseTo(1050, 9)             // 35e6 Pa × 0.03 m² ＝ 1.05e6 N
    expect(Math.round(tonForce(1050))).toBe(107)
  })
  it('手算值：壁厚 2 mm → 6.3 秒、一次 12.3 秒、每小時 586 個', () => {
    const s = solve(base)                                     // 4 ÷ (9.8696 × 0.09)＝4.503；ln(4.0319)＝1.3942
    expect(s.cool).toBeCloseTo(6.28, 2); expect(s.cycle.toFixed(1)).toBe('12.3'); expect(Math.round(s.perHour)).toBe(586)
  })
  it('壁厚 4 mm → 25.1 秒、231 個：壁厚變 2 倍，冷卻時間變 4 倍', () => {
    const s = solve({ ...base, wall: 4 })
    expect(s.cool.toFixed(1)).toBe('25.1'); expect(Math.round(s.perHour)).toBe(231)
    expect(s.cool / coolTime(2, 230, 40)).toBeCloseTo(4, 10)
  })
  it('模溫 40 → 20 °C 只少約 13%', () => {
    const t = coolTime(2, 230, 20); expect(t.toFixed(1)).toBe('5.4'); expect(1 - t / coolTime(2, 230, 40)).toBeCloseTo(.135, 2)
  })
  it('穴數加倍，鎖模力加倍', () => expect(solve({ ...base, cav: 4 }).kn).toBe(2 * solve(base).kn))
  it('滑桿極端值都是有限的正數', () => {
    for (const area of [20, 400]) for (const cav of CAVITIES) for (const wall of [1, 6]) for (const melt of [180, 300]) for (const mold of [15, 80]) {
      const s = solve({ area, cav, wall, melt, mold })
      for (const v of [s.kn, s.tonf, s.cool, s.cycle, s.perHour]) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThan(0) }
    }
    expect(solve({ ...base, area: 400, cav: 16 }).big).toBe(true); expect(solve(base).big).toBe(false)
  })
})
