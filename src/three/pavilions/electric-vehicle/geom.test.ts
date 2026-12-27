import { expect, it } from 'vitest'
import { BETA, C1, C2, IDLER, M1, M2, MOTOR, OMEGA, OUT, PACK, PERIOD, PHASE, RATE, RATIO, REAR_X, FRONT_X, S, TIRE_R, Z1, Z2, Z3, Z4, angle, bearing, flow, gearOutline, mode, rootR, speed, tipR, toothAt, travel } from './geom'

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
it('中心距＝模數×(z1+z2)/2，而且就是畫面上三根軸的距離', () => {
  expect(C1).toBeCloseTo(M1 * (21 + 62) / 2, 10); expect(C2).toBeCloseTo(M2 * (19 + 59) / 2, 10)
  expect(dist(MOTOR, IDLER)).toBeCloseTo(C1, 9); expect(dist(IDLER, OUT)).toBeCloseTo(C2, 9)
  expect([Z1, Z2, Z3, Z4]).toEqual([21, 62, 19, 59]); expect(BETA).toBeGreaterThan(0)
})
it('車長比例：軸距 2.9 m、電驅在後軸前方', () => { expect((REAR_X - FRONT_X) / S).toBeCloseTo(2.9, 9); expect(MOTOR[0]).toBeLessThan(OUT[0]); expect(PACK.x1).toBeLessThan(MOTOR[0] - .5) })
it('總減速比約 9.17：轉子與車輪同向，中間軸反向', () => {
  expect(RATIO).toBeCloseTo(9.17, 2); expect(RATE.rotor).toBeCloseTo(RATIO, 10); expect(RATE.rotor).toBeGreaterThan(0)
  expect(RATE.idler).toBeCloseTo(-59 / 19, 10); expect(RATE.idler * -Z2 / Z1).toBeCloseTo(RATE.rotor, 10)
  expect(RATE.diff).toBe(RATE.wheel)
})
it('任何時刻兩對齒輪都是齒對齒槽（相位和 ≡ 0.5）', () => {
  const sum = (dir: number, a: number, za: number, b: number, zb: number) => (toothAt(dir, a, za) + toothAt(dir + Math.PI, b, zb)) % 1
  for (const t of [0, 2.3, 6, 11.7, 40]) {
    const w = angle(t)
    expect(sum(bearing(OUT, IDLER), PHASE.g4 + w, Z4, PHASE.g3 + RATE.idler * w, Z3)).toBeCloseTo(.5, 6)
    expect(sum(bearing(IDLER, MOTOR), PHASE.g2 + RATE.idler * w, Z2, PHASE.g1 + RATE.rotor * w, Z1)).toBeCloseTo(.5, 6)
  }
})
it('齒數正確、齒頂不會頂到對方齒根', () => {
  for (const [z, m] of [[Z1, M1], [Z2, M1], [Z3, M2], [Z4, M2]] as const) {
    const r = gearOutline(z, m).map(p => Math.hypot(...p)), top = r.map(v => v > tipR(z, m) - 1e-9)
    expect(top.filter((v, i) => v && !top[(i + r.length - 1) % r.length]).length).toBe(z)
  }
  expect(tipR(Z1, M1) + rootR(Z2, M1)).toBeLessThan(C1); expect(tipR(Z2, M1) + rootR(Z1, M1)).toBeLessThan(C1)
  expect(tipR(Z3, M2) + rootR(Z4, M2)).toBeLessThan(C2); expect(tipR(Z4, M2) + rootR(Z3, M2)).toBeLessThan(C2)
})
it('車速循環 16 秒：加速、等速、回收、停；積分連續且等於車速', () => {
  expect(PERIOD).toBe(16)
  expect([0, 5, 7, 13.5, 15].map(speed)).toEqual([0, 1, 1, 0, 0])
  expect([2, 7, 11, 15].map(mode)).toEqual(['drive', 'drive', 'regen', 'stop'])
  for (let t = .05; t < 33; t += .37) expect((travel(t + 1e-4) - travel(t - 1e-4)) / 2e-4).toBeCloseTo(speed(t), 3)
  expect(travel(32) - travel(16)).toBeCloseTo(travel(16), 6); expect(angle(16)).toBeCloseTo(OMEGA * travel(16), 9)
  expect((flow(11.001) - flow(11)) / .001).toBeCloseTo(-speed(11), 2); expect((flow(3.001) - flow(3)) / .001).toBeCloseTo(speed(3), 2)
  expect(TIRE_R).toBe(.8)
})
