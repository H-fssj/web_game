/**
 * 城池建筑表。加建筑 = 加一条数据；效果字段由 selectors 统一汇总。
 * 数值基线见 docs/设定补充与数值基线_v1.md §4.2。
 *
 * v0.4：建筑从 1–4 级扩到 1–6 级，且可升到的上限由城池扩建等级决定：
 *   上限 = min(数据表等级数, 城池等级 + 1)
 * 因此集镇最多 Lv.2、县城 Lv.3、郡城 Lv.4、州城 Lv.5、王城 Lv.6。
 * 城主府 / 丹房 / 聚灵阵等核心建筑的高等级是扩建后的长期收益。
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
  /** 单字图标，效果图里的「府/田/阵」 */
  glyph: string
  category: 'economy' | 'military' | 'mystic' | 'special'
  /** 第 n 级造价，数组长度即数据表最高等级 */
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
    cost: [500, 900, 1500, 2400, 3800, 6000],
    upkeep: [10, 18, 28, 42, 60, 85],
    buildTurns: [2, 2, 3, 3, 4, 5],
    effects: [
      { loyaltyFlat: 10, loyaltyPerYear: 1, taxPct: 0.05 },
      { loyaltyFlat: 20, loyaltyPerYear: 2, taxPct: 0.1 },
      { loyaltyFlat: 30, loyaltyPerYear: 3, taxPct: 0.16 },
      { loyaltyFlat: 40, loyaltyPerYear: 4, taxPct: 0.23 },
      { loyaltyFlat: 50, loyaltyPerYear: 5, taxPct: 0.31 },
      { loyaltyFlat: 60, loyaltyPerYear: 6, taxPct: 0.4 },
    ],
    desc: '一城中枢：忠诚与税收随等级提升；高等级需先扩建城池',
  },
  house: {
    key: 'house',
    name: '民居',
    glyph: '居',
    category: 'economy',
    cost: [300, 500, 800, 1200, 1800, 2600],
    upkeep: [5, 8, 12, 18, 26, 36],
    buildTurns: [1, 2, 2, 3, 3, 4],
    effects: [
      { popCapPct: 0.2 },
      { popCapPct: 0.4 },
      { popCapPct: 0.6 },
      { popCapPct: 0.8 },
      { popCapPct: 1.0 },
      { popCapPct: 1.2 },
    ],
    desc: '人口上限 +20%/级，最高 6 级',
  },
  granary: {
    key: 'granary',
    name: '粮仓',
    glyph: '仓',
    category: 'economy',
    cost: [400, 700, 1100, 1700, 2500, 3600],
    upkeep: [5, 8, 12, 18, 26, 36],
    buildTurns: [2, 2, 3, 3, 4, 4],
    effects: [
      { storagePct: 0.5 },
      { storagePct: 1 },
      { storagePct: 1.5 },
      { storagePct: 2.1 },
      { storagePct: 2.8 },
      { storagePct: 3.6 },
    ],
    desc: '粮食存量上限 +50%/级，最高 6 级',
  },
  warehouse: {
    key: 'warehouse',
    name: '库房',
    glyph: '库',
    category: 'economy',
    cost: [500, 900, 1500, 2300, 3400, 4800],
    upkeep: [8, 14, 22, 32, 45, 60],
    buildTurns: [2, 2, 3, 3, 4, 4],
    effects: [
      { materialPct: 0.15, storagePct: 0.2 },
      { materialPct: 0.3, storagePct: 0.4 },
      { materialPct: 0.5, storagePct: 0.6 },
      { materialPct: 0.75, storagePct: 0.8 },
      { materialPct: 1.05, storagePct: 1.0 },
      { materialPct: 1.4, storagePct: 1.2 },
    ],
    desc: '资源点材料 +15%/级，粮食存量上限 +20%/级',
  },
  school: {
    key: 'school',
    name: '学堂',
    glyph: '学',
    category: 'economy',
    cost: [600, 1000, 1600, 2400, 3500, 5000],
    upkeep: [10, 15, 22, 30, 40, 52],
    buildTurns: [2, 3, 3, 3, 4, 4],
    effects: [
      { detectFlat: 1, cultPct: 0.05 },
      { detectFlat: 2, cultPct: 0.1 },
      { detectFlat: 3, cultPct: 0.15 },
      { detectFlat: 4, cultPct: 0.22 },
      { detectFlat: 5, cultPct: 0.3 },
      { detectFlat: 6, cultPct: 0.4 },
    ],
    desc: '灵根检测 +1/年，修炼 +5%/级，最高 6 级',
  },
  farm: {
    key: 'farm',
    name: '灵田',
    glyph: '田',
    category: 'economy',
    cost: [800, 1200, 1800, 2600, 3700, 5200],
    upkeep: [15, 22, 30, 40, 52, 66],
    buildTurns: [2, 3, 3, 4, 4, 5],
    effects: [
      { foodPct: 0.3, cultPct: 0.05 },
      { foodPct: 0.6, cultPct: 0.1 },
      { foodPct: 0.9, cultPct: 0.15 },
      { foodPct: 1.2, cultPct: 0.2 },
      { foodPct: 1.55, cultPct: 0.26 },
      { foodPct: 1.95, cultPct: 0.33 },
    ],
    desc: '粮产 +30%/级，修炼 +5%/级，最高 6 级',
  },
  mine: {
    key: 'mine',
    name: '矿场',
    glyph: '矿',
    category: 'economy',
    cost: [700, 1100, 1700, 2500, 3600, 5000],
    upkeep: [10, 16, 24, 34, 46, 60],
    buildTurns: [2, 3, 3, 4, 4, 5],
    effects: [
      { stoneFlat: 50 },
      { stoneFlat: 110 },
      { stoneFlat: 190 },
      { stoneFlat: 290 },
      { stoneFlat: 420 },
      { stoneFlat: 580 },
    ],
    desc: '灵石 +50/年，逐级提升，最高 6 级',
  },
  market: {
    key: 'market',
    name: '集市',
    glyph: '市',
    category: 'economy',
    cost: [900, 1500, 2300, 3400, 4800, 6600],
    upkeep: [20, 32, 46, 62, 82, 105],
    buildTurns: [2, 3, 3, 4, 4, 5],
    effects: [
      { taxPct: 0.25 },
      { taxPct: 0.5 },
      { taxPct: 0.8 },
      { taxPct: 1.15 },
      { taxPct: 1.55 },
      { taxPct: 2.0 },
    ],
    desc: '税收 +25%/级；集市等级同时决定坊市可买材料阶数（1/2 级 → 1–2/1–4 阶，3 级起 5 阶）',
  },
  wall: {
    key: 'wall',
    name: '城墙',
    glyph: '墙',
    category: 'military',
    cost: [1000, 1600, 2400, 3400, 4700, 6400],
    upkeep: [15, 22, 30, 40, 52, 66],
    buildTurns: [2, 3, 3, 4, 4, 5],
    effects: [
      { defenseFlat: 0.3 },
      { defenseFlat: 0.6 },
      { defenseFlat: 0.9 },
      { defenseFlat: 1.3 },
      { defenseFlat: 1.8 },
      { defenseFlat: 2.4 },
    ],
    desc: '城防 +0.3/级，最高 6 级',
  },
  shield: {
    key: 'shield',
    name: '护城大阵',
    glyph: '阵',
    category: 'military',
    cost: [2500, 4000, 6000, 8500, 11500, 15000],
    upkeep: [50, 75, 105, 145, 190, 245],
    buildTurns: [4, 4, 5, 5, 6, 6],
    effects: [
      { defensePct: 0.2, defenseFlat: 0.5, cultPct: 0.05 },
      { defensePct: 0.35, defenseFlat: 0.8, cultPct: 0.08 },
      { defensePct: 0.5, defenseFlat: 1.2, cultPct: 0.12 },
      { defensePct: 0.7, defenseFlat: 1.7, cultPct: 0.17 },
      { defensePct: 0.9, defenseFlat: 2.3, cultPct: 0.23 },
      { defensePct: 1.15, defenseFlat: 3.0, cultPct: 0.3 },
    ],
    desc: '守军战力 +20%/级，城防 +0.5/级，兼修全城修炼',
  },
  spirit: {
    key: 'spirit',
    name: '聚灵阵',
    glyph: '灵',
    category: 'mystic',
    cost: [2000, 3200, 4800, 6800, 9200, 12000],
    upkeep: [40, 60, 85, 115, 150, 190],
    buildTurns: [3, 3, 4, 4, 5, 5],
    effects: [
      { cultPct: 0.3 },
      { cultPct: 0.5 },
      { cultPct: 0.75 },
      { cultPct: 1.05 },
      { cultPct: 1.4 },
      { cultPct: 1.8 },
    ],
    desc: '全城修炼 +30%/级；高等级需先扩建城池，最高 Lv.6 时 +180%',
  },
  alchemy: {
    key: 'alchemy',
    name: '丹房',
    glyph: '丹',
    category: 'mystic',
    cost: [1200, 2200, 3600, 5400, 7600, 10000],
    upkeep: [20, 32, 48, 66, 88, 112],
    buildTurns: [2, 3, 3, 4, 4, 5],
    effects: [
      { cultPct: 0.05 },
      { cultPct: 0.08 },
      { cultPct: 0.12 },
      { cultPct: 0.17 },
      { cultPct: 0.23 },
      { cultPct: 0.3 },
    ],
    desc: '炼丹之所：等级决定可炼丹方阶与成品品质；Lv.4–6 需扩建城池后开放',
  },
  forge: {
    key: 'forge',
    name: '器坊',
    glyph: '器',
    category: 'mystic',
    cost: [1500, 2600, 4200, 6200, 8600, 11200],
    upkeep: [24, 38, 55, 75, 100, 128],
    buildTurns: [2, 3, 3, 4, 4, 5],
    effects: [
      { stoneFlat: 20 },
      { stoneFlat: 45 },
      { stoneFlat: 80 },
      { stoneFlat: 125 },
      { stoneFlat: 180 },
      { stoneFlat: 250 },
    ],
    desc: '炼器之所：等级决定可炼图谱阶与成品品质，兼售器收入；Lv.4–6 需扩建城池',
  },
  talisman: {
    key: 'talisman',
    name: '符堂',
    glyph: '符',
    category: 'mystic',
    cost: [1300, 2300, 3800, 5600, 7800, 10200],
    upkeep: [22, 34, 50, 70, 92, 118],
    buildTurns: [2, 3, 3, 4, 4, 5],
    effects: [
      { cultPct: 0.03 },
      { cultPct: 0.05 },
      { cultPct: 0.08 },
      { cultPct: 0.11 },
      { cultPct: 0.15 },
      { cultPct: 0.2 },
    ],
    desc: '绘制符箓之所：等级决定可绘符阶与符箓品质；符箓可装备，提供战力 / 修炼 / 破境加成',
  },
  library: {
    key: 'library',
    name: '藏经阁',
    glyph: '经',
    category: 'mystic',
    cost: [1600, 2800, 4300, 6300, 8800, 11500],
    upkeep: [26, 40, 58, 80, 105, 135],
    buildTurns: [3, 3, 4, 4, 5, 5],
    effects: [
      { cultPct: 0.04, detectFlat: 1 },
      { cultPct: 0.07, detectFlat: 1 },
      { cultPct: 0.1, detectFlat: 2 },
      { cultPct: 0.14, detectFlat: 2 },
      { cultPct: 0.18, detectFlat: 3 },
      { cultPct: 0.24, detectFlat: 4 },
    ],
    desc: '抄录功法书之所：等级决定可抄录功法阶与品质，兼作全城悟道之所',
  },
  altar: {
    key: 'altar',
    name: '血祭坛',
    glyph: '祭',
    category: 'mystic',
    cost: [1800, 3000, 4600, 6600, 9000, 11800],
    upkeep: [30, 45, 62, 82, 105, 132],
    buildTurns: [3, 3, 4, 4, 5, 5],
    effects: [
      { cultPct: 0.02, loyaltyPerYear: -1 },
      { cultPct: 0.04, loyaltyPerYear: -1 },
      { cultPct: 0.06, loyaltyPerYear: -2 },
      { cultPct: 0.08, loyaltyPerYear: -2 },
      { cultPct: 0.1, loyaltyPerYear: -3 },
      { cultPct: 0.12, loyaltyPerYear: -3 },
    ],
    desc: '邪祭之所：解锁血祭，等级越高单次血值越多；代价是全城忠诚持续下降',
  },
}

export const BUILDING_KEYS = Object.keys(BUILDINGS) as BuildingKey[]

/**
 * 数据表最高等级 / 当前城池可升上限。
 * 不传 cityLevel 时返回数据表硬上限，便于数据校验与测试。
 */
export function buildingMaxLevel(def: BuildingDef, cityLevel?: number): number {
  const hardMax = def.cost.length
  if (cityLevel === undefined) return hardMax
  return Math.max(1, Math.min(hardMax, Math.floor(cityLevel) + 1))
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
