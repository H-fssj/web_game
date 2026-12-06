/**
 * v0.4 两条仪式胜利线：九仙降世、邪祭天开。
 * v0.5：新增白日飞升与万民归心，并重做邪祭的代价与节奏。
 */
export const NINE_IMMORTALS_GOAL = 9

/* ---------------- 邪祭天开（v0.5 重做） ---------------- */
/** 目标血值不变，但单次收益从 1000 降到 600，且加入全局/城池冷却与反噬 */
export const EVIL_SACRIFICE_GOAL = 9000
export const SACRIFICE_POP = 1500
export const SACRIFICE_BLOOD = 600
export const SACRIFICE_LOYALTY = 6
export const SACRIFICE_MIN_POP = 5000
/** 同一座城两次血祭的最小间隔（回合） */
export const SACRIFICE_CITY_COOLDOWN = 4
/** 每回合最多一次血祭，由 ritual.lastSacrificeTurn 控制 */
export const SACRIFICE_BACKLASH_BASE = 0.12
/** 每 600 血值（约一次献祭）额外增加的人口成本 */
export const SACRIFICE_POP_STEP = 300

/* ---------------- 白日飞升（v0.5 新增） ---------------- */
export const ASCENSION_TURNS = 3
export const ASCENSION_STONE = 20000
export const ASCENSION_MATERIAL_TIER = 5
export const ASCENSION_MATERIAL_COUNT = 9
export const ASCENSION_REPUTATION = 60
/** 每次闭关遭遇天劫的概率；失败只受伤，不会直接打断仪式 */
export const ASCENSION_TRIBULATION_CHANCE = 0.25

/* ---------------- 万民归心（v0.5 新增） ---------------- */
/** 需占领至少一半城池 */
export const MANDATE_CITY_SHARE = 0.5
/** 本宗城池平均忠诚 */
export const MANDATE_AVG_LOYALTY = 85
/** 每座本宗城池的最低忠诚 */
export const MANDATE_MIN_CITY_LOYALTY = 70
export const MANDATE_REPUTATION = 80

export const SCOUT_COST = 200
export const SCOUT_RADIUS = 4
export const INTEL_FRESH_TURNS = 12
export const ASSASSINATION_COST = 400
export const COVERT_INJURY_TURNS = 2

export function ritualLabel(kind: 'immortal' | 'evil' | 'ascension'): string {
  if (kind === 'immortal') return '九仙降世'
  if (kind === 'evil') return '邪祭天开'
  return '白日飞升'
}
