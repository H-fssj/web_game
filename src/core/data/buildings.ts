/**
 * 城池建筑表。加建筑 = 加一条数据；效果字段由 selectors 统一汇总。
 * 数值基线见 docs/设定补充与数值基线_v1.md §4.2。
 */
import type { BuildingKey } from '../types'

export interface BuildingEffect {
  /** 粮产 */
  foodPct?: number
  /** 税收 */
  taxPct?: number
  /** 人口上限 */
  popCapPct?: number
  /** 粮食存量上限 */
  storagePct?: number
  /** 资源点材料产出 */
  materialPct?: number
  /** 灵根检测 +N/年 */
  detectFlat?: number
  /** 城防系数（加法） */
  defenseFlat?: number
  /** 守军战力 */
  defensePct?: number
  /** 修炼速度 */
  cultPct?: number
  /** 灵石 +N/年 */
  stoneFlat?: number
  /** 忠诚初值 */
  loyaltyFlat?: number
  /** 忠诚/年 */
  loyaltyPerYear?: number
}

export interface BuildingDef {
  key: BuildingKey
  name: string
  /** 单字图标，效果图里的「府/田/阵」**
   */
  glyph: string
  category: 'economy' | 'military' | 'mystic' | 'special'
  /** 第 n 级造价，数组长度即最高等级 */
  cost: number[]
  /** 第 n 级维护费/年 */
  upkeep: number[]
  /** 第 n 级建造回合 */
  buildTurns: number[]
  /** 第 n 级的**总效果**（不叠加，直接取当前等级） */
  effects: BuildingEffect[]
  desc: string
}

export const BUILDINGS: Record<BuildingKey, BuildingDef> = {
  manor: {
    key: 'manor',
    name: '城主府',
    glyph: '府',
    category: 'special',
    cost: [500],
    upkeep: [10],
    buildTurns: [2],
    effects: [{ loyaltyFlat: 10, loyaltyPerYear: 1, taxPct: 0.05 }],
    desc: '一城中枢，忠诚 +10，税收 +5%',
  },
  house: {
    key: 'house',
    name: '民居',
    glyph: '居',
    category: 'economy',
    cost: [300, 500, 800, 1200],
    upkeep: [5, 8, 12, 18],
    buildTurns: [1, 2, 2, 3],
    effects: [{ popCapPct: 0.2 }, { popCapPct: 0.4 }, { popCapPct: 0.6 }, { popCapPct: 0.8 }],
    desc: '人口上限 +20%/级',
  },
  granary: {
    key: 'granary',
    name: '粮仓',
    glyph: '仓',
    category: 'economy',
    cost: [400, 700, 1100],
    upkeep: [5, 8, 12],
    buildTurns: [2, 2, 3],
    effects: [{ storagePct: 0.5 }, { storagePct: 1 }, { storagePct: 1.5 }],
    desc: '粮食存量上限 +50%/级',
  },
  warehouse: {
    key: 'warehouse',
    name: '库房',
    glyph: '库',
    category: 'economy',
    cost: [500, 900, 1500],
    upkeep: [8, 14, 22],
    buildTurns: [2, 2, 3],
    effects: [
      { materialPct: 0.15, storagePct: 0.2 },
      { materialPct: 0.3, storagePct: 0.4 },
      { materialPct: 0.5, storagePct: 0.6 },
    ],
    desc: '资源点材料 +15%/级，粮食存量上限 +20%/级',
  },
  school: {
    key: 'school',
    name: '学堂',
    glyph: '学',
    category: 'economy',
    cost: [600, 1000, 1600],
    upkeep: [10, 15, 22],
    buildTurns: [2, 3, 3],
    effects: [
      { detectFlat: 1, cultPct: 0.05 },
      { detectFlat: 2, cultPct: 0.1 },
      { detectFlat: 3, cultPct: 0.15 },
    ],
    desc: '灵根检测 +1/年，修炼 +5%/级',
  },
  farm: {
    key: 'farm',
    name: '灵田',
    glyph: '田',
    category: 'economy',
    cost: [800, 1200, 1800, 2600],
    upkeep: [15, 22, 30, 40],
    buildTurns: [2, 3, 3, 4],
    effects: [
      { foodPct: 0.3, cultPct: 0.05 },
      { foodPct: 0.6, cultPct: 0.1 },
      { foodPct: 0.9, cultPct: 0.15 },
      { foodPct: 1.2, cultPct: 0.2 },
    ],
    desc: '粮产 +30%/级，修炼 +5%/级',
  },
  mine: {
    key: 'mine',
    name: '矿场',
    glyph: '矿',
    category: 'economy',
    cost: [700, 1100],
    upkeep: [10, 16],
    buildTurns: [2, 3],
    effects: [{ stoneFlat: 50 }, { stoneFlat: 110 }],
    desc: '灵石 +50/年，二级 +110/年',
  },
  market: {
    key: 'market',
    name: '集市',
    glyph: '市',
    category: 'economy',
    cost: [900, 1500],
    upkeep: [20, 32],
    buildTurns: [2, 3],
    effects: [{ taxPct: 0.25 }, { taxPct: 0.5 }],
    desc: '税收 +25%/级',
  },
  wall: {
    key: 'wall',
    name: '城墙',
    glyph: '墙',
    category: 'military',
    cost: [1000, 1600, 2400],
    upkeep: [15, 22, 30],
    buildTurns: [2, 3, 3],
    effects: [{ defenseFlat: 0.3 }, { defenseFlat: 0.6 }, { defenseFlat: 0.9 }],
    desc: '城防 +0.3/级',
  },
  shield: {
    key: 'shield',
    name: '护城大阵',
    glyph: '阵',
    category: 'military',
    cost: [2500],
    upkeep: [50],
    buildTurns: [4],
    effects: [{ defensePct: 0.2, defenseFlat: 0.5, cultPct: 0.05 }],
    desc: '守军战力 +20%，城防 +0.5',
  },
  spirit: {
    key: 'spirit',
    name: '聚灵阵',
    glyph: '灵',
    category: 'mystic',
    cost: [2000],
    upkeep: [40],
    buildTurns: [3],
    effects: [{ cultPct: 0.3 }],
    desc: '全城修炼 +30%',
  },
  alchemy: {
    key: 'alchemy',
    name: '丹房',
    glyph: '丹',
    category: 'mystic',
    cost: [1200, 2200, 3600],
    upkeep: [20, 32, 48],
    buildTurns: [2, 3, 3],
    effects: [{ cultPct: 0.05 }, { cultPct: 0.08 }, { cultPct: 0.12 }],
    desc: '炼丹之所：等级决定可炼丹方阶与成品品质（Lv.1 下品丹方，Lv.3 上品丹方）',
  },
  forge: {
    key: 'forge',
    name: '器坊',
    glyph: '器',
    category: 'mystic',
    cost: [1500, 2600, 4200],
    upkeep: [24, 38, 55],
    buildTurns: [2, 3, 3],
    effects: [{ stoneFlat: 20 }, { stoneFlat: 45 }, { stoneFlat: 80 }],
    desc: '炼器之所：等级决定可炼图谱阶与成品品质，兼售器收入',
  },
}

export const BUILDING_KEYS = Object.keys(BUILDINGS) as BuildingKey[]

export function buildingMaxLevel(def: BuildingDef): number {
  return def.cost.length
}

export function buildingCost(def: BuildingDef, level: number): number {
  return def.cost[level - 1] ?? 0
}

export function buildingUpkeep(def: BuildingDef, level: number): number {
  return def.upkeep[level - 1] ?? 0
}

export function buildingTurns(def: BuildingDef, level: number): number {
  return def.buildTurns[level - 1] ?? 1
}

export function buildingEffect(def: BuildingDef, level: number): BuildingEffect {
  return def.effects[level - 1] ?? {}
}
