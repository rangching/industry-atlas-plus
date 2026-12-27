import { expect, it } from 'vitest'
import { drag, kind, rolling, solve } from './range'
const base = { v: 100, m: 1800, cd: .25, e: 70, ac: 1 }
it('手算值：1,800 kg、100 km/h → 滾阻 176.6 N、風阻 266.2 N、15.5 kWh／100 km、452 km', () => {
  const r = solve(base)
  expect(r.fr).toBeCloseTo(176.6, 1); expect(r.fd).toBeCloseTo(266.2, 1); expect(r.per100).toBeCloseTo(15.47, 2); expect(r.range).toBeCloseTo(452.5, 0); expect(r.p).toBeCloseTo(15.47, 2)
})
it('風阻與車速平方成正比、滾阻與車重成正比', () => { expect(drag(120, .25) / drag(60, .25)).toBeCloseTo(4, 9); expect(rolling(2000) / rolling(1000)).toBeCloseTo(2, 9) })
it('車重加兩成，續航只少一點；低速時附屬用電影響大', () => {
  expect(1 - solve({ ...base, m: 2160 }).range / solve(base).range).toBeLessThan(.1)
  expect(solve({ ...base, v: 40, ac: 4 }).range / solve({ ...base, v: 40 }).range).toBeLessThan(.7)
})
it('結論分類與極端值', () => {
  expect([kind(base), kind({ ...base, v: 30, ac: 3 }), kind({ ...base, v: 30, ac: 0 }), kind({ ...base, v: 80 })]).toEqual(['air', 'aux', 'roll', 'both'])
  for (const v of [30, 150]) for (const m of [1000, 3000]) for (const ac of [0, 6]) for (const x of Object.values(solve({ v, m, cd: .4, e: 30, ac }))) expect(Number.isFinite(x)).toBe(true)
})
