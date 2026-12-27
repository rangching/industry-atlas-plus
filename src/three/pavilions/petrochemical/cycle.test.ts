import { describe, expect, it } from 'vitest'
import { AT, AY, H, L, L3, SHOT, STILL, STROKE, T, U, V, cooled, ejector, fill, phase, screwAt, theta, toggle } from './cycle'

const d = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
const times = Array.from({ length: 961 }, (_, i) => i / 100)

describe('曲肘連桿', () => {
  it('整個循環中每根連桿長度不變', () => {
    for (const t of times) {
      const g = toggle(theta(t))
      expect(d(g.A, g.B)).toBeCloseTo(L, 10); expect(d(g.B, g.C)).toBeCloseTo(L, 10)
      expect(d(g.A, g.D)).toBeCloseTo(Math.hypot(U, V), 10); expect(d(g.D, g.E)).toBeCloseTo(L3, 10)
      expect(Number.isFinite(g.E[0])).toBe(true); expect(g.C[1]).toBeCloseTo(H + AY, 10)
    }
  })
  it('合模時伸直、開模行程正確，十字頭往前推才合模', () => {
    expect(toggle(theta(STILL)).dx).toBeCloseTo(0, 10)
    expect(toggle(theta(0)).dx).toBeCloseTo(-STROKE, 10)
    let last = Infinity
    for (let i = 0; i <= 100; i++) { const x = toggle(theta(AT.closed * i / 100)).E[0]; if (i) expect(x).toBeGreaterThanOrEqual(last - 1e-12); last = x }
  })
})
describe('循環順序', () => {
  it('射出、保壓、冷卻時模具閉合；頂出時模具全開', () => {
    for (const t of times) if (['inject', 'hold', 'cool'].includes(phase(t))) expect(theta(t)).toBe(0)
    for (const t of times) if (ejector(t) > 1e-9) expect(toggle(theta(t)).dx).toBeCloseTo(-STROKE, 10)
  })
  it('螺桿射出前進、冷卻時後退，首尾銜接', () => {
    expect(screwAt(AT.inject)).toBe(SHOT); expect(screwAt(AT.plast)).toBe(0); expect(screwAt(AT.plastEnd)).toBe(SHOT)
    expect(screwAt(T)).toBe(screwAt(0)); expect(theta(T)).toBeCloseTo(theta(0), 10)
  })
  it('停格畫面是保壓、填滿、尚未冷卻完', () => {
    expect(phase(STILL)).toBe('hold'); expect(fill(STILL)).toBeCloseTo(1, 10); expect(cooled(STILL)).toBeLessThan(.3)
  })
})
