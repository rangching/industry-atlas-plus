import type { ComponentType } from 'react'
import type { SceneDef } from '../Stage'
/** 每館的 3D 模組。machine／campus 匯出 SceneDef，lab 匯出一般 React 元件（default） */
export type PavilionVisual = { machine: () => Promise<{ default: SceneDef }>; campus: () => Promise<{ default: SceneDef }>; lab: () => Promise<{ default: ComponentType }> }
export const VISUALS: Record<string, PavilionVisual> = {
  semiconductor: { machine: () => import('./semiconductor/Machine'), campus: () => import('./semiconductor/Campus'), lab: () => import('./semiconductor/Lab') },
  'ai-server': { machine: () => import('./ai-server/Machine'), campus: () => import('./ai-server/Campus'), lab: () => import('./ai-server/Lab') },
  optical: { machine: () => import('./optical/Machine'), campus: () => import('./optical/Campus'), lab: () => import('./optical/Lab') },
  'grid-power': { machine: () => import('./grid-power/Machine'), campus: () => import('./grid-power/Campus'), lab: () => import('./grid-power/Lab') },
  quantum: { machine: () => import('./quantum/Machine'), campus: () => import('./quantum/Campus'), lab: () => import('./quantum/Lab') },
  defense: { machine: () => import('./defense/Machine'), campus: () => import('./defense/Campus'), lab: () => import('./defense/Lab') },
  biomedical: { machine: () => import('./biomedical/Machine'), campus: () => import('./biomedical/Campus'), lab: () => import('./biomedical/Lab') },
  'drone': { machine: () => import('./drone/Machine'), campus: () => import('./drone/Campus'), lab: () => import('./drone/Lab') },
  'humanoid-robot': { machine: () => import('./humanoid-robot/Machine'), campus: () => import('./humanoid-robot/Campus'), lab: () => import('./humanoid-robot/Lab') },
  'leo-satellite': { machine: () => import('./leo-satellite/Machine'), campus: () => import('./leo-satellite/Campus'), lab: () => import('./leo-satellite/Lab') },
  'food-beverage': { machine: () => import('./food-beverage/Machine'), campus: () => import('./food-beverage/Campus'), lab: () => import('./food-beverage/Lab') },
  'electric-vehicle': { machine: () => import('./electric-vehicle/Machine'), campus: () => import('./electric-vehicle/Campus'), lab: () => import('./electric-vehicle/Lab') },
  'petrochemical': { machine: () => import('./petrochemical/Machine'), campus: () => import('./petrochemical/Campus'), lab: () => import('./petrochemical/Lab') },
  'steel': { machine: () => import('./steel/Machine'), campus: () => import('./steel/Campus'), lab: () => import('./steel/Lab') },
  'quake-building': { machine: () => import('./quake-building/Machine'), campus: () => import('./quake-building/Campus'), lab: () => import('./quake-building/Lab') },
}
