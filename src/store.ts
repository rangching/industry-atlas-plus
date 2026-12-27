import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Bi } from './data/schema'

export type Mode = 'machine' | 'campus' | 'lab'
export type Lang = 'zh' | 'en'
export type Depth = 'easy' | 'full'
/** 學習進度，只存在瀏覽器：看過的零件、完成的導覽、做過的預測題 */
export type Done = { parts: string[]; tour?: boolean; guess: number[] }
const NONE: Done = { parts: [], guess: [] }
type Prefs = {
  lang: Lang; theme: 'light' | 'dark'; still: boolean; favs: string[]; compare: string[]; best: Record<string, number>
  depth: Depth; done: Record<string, Done>; paths: Record<string, number>
  setLang(l: Lang): void; setTheme(t: 'light' | 'dark'): void; setStill(on: boolean): void
  toggleFav(id: string): void; toggleCompare(id: string): void; clearCompare(): void; setBest(slug: string, n: number): void
  setDepth(d: Depth): void; seePart(slug: string, id: string): void; endTour(slug: string): void; guessed(slug: string, i: number): void; walk(path: string, stop: number): void; clearProgress(): void
}
const initialTheme = (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark') ? 'dark' : 'light'
export const MAX_COMPARE = 4
export const usePrefs = create<Prefs>()(persist(set => ({
  lang: 'zh', theme: initialTheme, still: false, favs: [], compare: [], best: {}, depth: 'easy', done: {}, paths: {},
  setLang: lang => { const u = new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); history.replaceState(null, '', u) } set({ lang }) }, // 使用者自己切換後，網址不再指定語言
  setTheme: theme => { document.documentElement.dataset.theme = theme; set({ theme }) },
  setStill: still => set({ still }),
  toggleFav: id => set(s => ({ favs: s.favs.includes(id) ? s.favs.filter(x => x !== id) : [...s.favs, id] })),
  toggleCompare: id => set(s => ({ compare: s.compare.includes(id) ? s.compare.filter(x => x !== id) : s.compare.length >= MAX_COMPARE ? s.compare : [...s.compare, id] })),
  clearCompare: () => set({ compare: [] }),
  setBest: (slug, n) => set(s => ({ best: { ...s.best, [slug]: Math.max(n, s.best[slug] ?? 0) } })),
  setDepth: depth => set({ depth }),
  seePart: (slug, id) => set(s => { const d = s.done[slug] ?? NONE; return d.parts.includes(id) ? s : { done: { ...s.done, [slug]: { ...d, parts: [...d.parts, id] } } } }),
  endTour: slug => set(s => ({ done: { ...s.done, [slug]: { ...(s.done[slug] ?? NONE), tour: true } } })),
  guessed: (slug, i) => set(s => { const d = s.done[slug] ?? NONE; return d.guess.includes(i) ? s : { done: { ...s.done, [slug]: { ...d, guess: [...d.guess, i] } } } }),
  walk: (path, stop) => set(s => ({ paths: { ...s.paths, [path]: Math.max(stop, s.paths[path] ?? 0) } })),
  clearProgress: () => set({ best: {}, done: {}, paths: {} }),
}), { name: 'atlas-plus' }))
export const doneOf = (d: Record<string, Done>, slug: string) => d[slug] ?? NONE

export type Jump = { slug: string; part?: string; segment?: string; company?: string | null; mode?: Mode }
type StageState = {
  mode: Mode; part: string | null; hover: string | null; explode: number; cut: boolean; wide: boolean; tour: number | null
  company: string | null; lit: string[]; companySheet: string | null
  /** 要在某館開啟的位置：公司卡、學習路徑、測驗回看都走這裡，等該館資料載入後才執行 */
  jump: Jump | null; back: 'quiz' | null; ended: boolean
  reset(): void; setMode(m: Mode): void; select(id: string | null): void
}
/** 3D 舞台的暫時狀態；lit＝由公司反查而高亮的零件 */
export const useStage = create<StageState>(set => ({
  mode: 'machine', part: null, hover: null, explode: 0, cut: true, wide: false, tour: null, company: null, lit: [], companySheet: null, jump: null, back: null, ended: false,
  reset: () => set({ mode: 'machine', part: null, hover: null, explode: 0, cut: true, wide: false, tour: null, company: null, lit: [], back: null, ended: false }),
  setMode: mode => set({ mode, ended: false, part: null, hover: null, explode: 0, tour: null, lit: [], company: null }),
  select: part => set(part ? { part, wide: false, ended: false, lit: [], company: null } : { part, lit: [], company: null }),
}))
export const openCompany = (id: string | null) => useStage.setState({ companySheet: id })

export function useT() {
  const lang = usePrefs(s => s.lang)
  return {
    lang,
    b: (x: Bi) => x[lang] || x.zh,
    t: (zh: string, en: string) => (lang === 'zh' ? zh : en),
  }
}
