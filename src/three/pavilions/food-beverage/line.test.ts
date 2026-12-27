import { expect, test } from 'vitest'
import { COUNT, LEN, P, WHEELS, at, bottleS, wheelAngle } from './line'
const TAU = Math.PI * 2, d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
test('路徑連續，瓶子不跳格', () => {
  for (let s = 0; s < LEN - .01; s += .01) expect(d(at(s), at(s + .01))).toBeLessThan(.0101)
  expect(COUNT * P).toBeCloseTo(LEN, 9)
})
test('相鄰兩輪外切且反向', () => WHEELS.slice(1).forEach((w, i) => {
  const q = WHEELS[i]; expect(d([w.x, w.z], [q.x, q.z])).toBeCloseTo(w.R + q.R, 9); expect(w.dir).toBe(-q.dir)
}))
test('不相鄰的輪子不重疊', () => WHEELS.forEach((w, i) => WHEELS.slice(i + 2).forEach(q => expect(d([w.x, w.z], [q.x, q.z]) - w.R - q.R, `${w.id}-${q.id}`).toBeGreaterThan(.26))))
test('任何時刻，輪上的瓶子都落在凹槽裡', () => {
  for (const phase of [0, .13, 1.7, 9.31, LEN - .02]) for (let k = 0; k < COUNT; k++) {
    const s = bottleS(k, phase), w = WHEELS.find(q => s > q.s0 && s < q.s1); if (!w) continue
    const [x, z] = at(s), a = Math.atan2(z - w.z, x - w.x), step = TAU / w.n, off = ((a - wheelAngle(w, phase)) / step)
    expect(Math.abs(off - Math.round(off))).toBeLessThan(1e-6)
  }
})
