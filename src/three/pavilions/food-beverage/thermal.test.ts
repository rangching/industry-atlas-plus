import { expect, it } from 'vitest'
import { cook, dValue, f0, fromLog, reduction, show, survivorsLog } from './thermal'
// @ts-expect-error 腳本沒有型別宣告
import { num } from '../../../../scripts/predict.mjs'

it('手算值：135 °C 4 秒減 8.18 個對數、殘菌 6.6×10⁻⁶、F0 1.64 分', () => {
  expect(dValue(135, .2, 10)).toBeCloseTo(.4889, 3); expect(reduction(135, 4, .2, 10)).toBeCloseTo(8.18, 2)
  expect(10 ** survivorsLog(135, 4, 3, .2, 10)).toBeCloseTo(6.6e-6, 7); expect(f0(135, 4)).toBeCloseTo(1.64, 2)
})
it('130 °C 只減 2.59 個對數；升 5 度約 3.16 倍、時間加倍就 2 倍；初始菌數不影響減菌值', () => {
  expect(reduction(130, 4, .2, 10)).toBeCloseTo(2.59, 2)
  expect(reduction(135, 4, .2, 10) / reduction(130, 4, .2, 10)).toBeCloseTo(3.162, 3)
  expect(reduction(135, 8, .2, 10) / reduction(135, 4, .2, 10)).toBeCloseTo(2, 9)
  expect(10 ** survivorsLog(135, 4, 5, .2, 10) / 10 ** survivorsLog(135, 4, 3, .2, 10)).toBeCloseTo(100, 6)
})
it('風味受熱：135 °C 4 秒約等於 100 °C 煮 46 秒；同樣的 F0 改用 121.1 °C 要 98 秒、風味受熱約 9 倍', () => {
  expect(cook(135, 4)).toBeCloseTo(46, 0); expect(cook(135, 4, 121.1)).toBeCloseTo(10.55, 1)
  const t = f0(135, 4) * 60; expect(t).toBeCloseTo(98.2, 1); expect(cook(121.1, t) / cook(135, 4)).toBeCloseTo(9.3, 1)
})
it('顯示的字串可被預測題腳本讀回', () => {
  expect(fromLog(survivorsLog(135, 4, 3, .2, 10))).toBe('6.6 × 10⁻⁶'); expect(num(fromLog(-5.18))).toBeCloseTo(6.6e-6, 9)
  expect(num(show(reduction(135, 4, .2, 10)))).toBeCloseTo(8.18, 2); expect(num(fromLog(2))).toBe(100)
})
it('極端值不出現 NaN 或 Infinity', () => {
  for (const T of [115, 150]) for (const t of [1, 120]) for (const d of [.05, .5]) for (const z of [7, 13]) for (const n0 of [0, 6]) {
    const s = [fromLog(survivorsLog(T, t, n0, d, z)), show(reduction(T, t, d, z)), show(f0(T, t)), show(dValue(T, d, z)), show(cook(T, t))]
    for (const x of s) expect(x).not.toMatch(/NaN|Infinity|undefined/)
  }
})
