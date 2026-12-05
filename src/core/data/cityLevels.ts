/** 城池等级表 —— 人口上限、槽位、城防系数与扩建成本 */
import type { CityLevel } from '../types'

export interface CityLevelDef {
  level: CityLevel
  name: string
  popCap: number
  /** 建筑槽位 */
  slots: number
  /** 城防系数（守军战力乘数） */
  defense: number
  /** 升到下一级所需灵石 */
  upgradeCost: number
}

export const CITY_LEVELS: Record<CityLevel, CityLevelDef> = {
  1: { level: 1, name: '集镇', popCap: 10000, slots: 4, defense: 1.0, upgradeCost: 2000 },
  2: { level: 2, name: '县城', popCap: 50000, slots: 6, defense: 1.3, upgradeCost: 10000 },
  3: { level: 3, name: '郡城', popCap: 200000, slots: 8, defense: 1.7, upgradeCost: 50000 },
  4: { level: 4, name: '州城', popCap: 600000, slots: 10, defense: 2.2, upgradeCost: 250000 },
  5: { level: 5, name: '王城', popCap: 1500000, slots: 12, defense: 3.0, upgradeCost: 0 },
}

export const CITY_LEVEL_LIST = [1, 2, 3, 4, 5] as CityLevel[]

export function cityLevelDef(level: CityLevel): CityLevelDef {
  return CITY_LEVELS[level]
}
