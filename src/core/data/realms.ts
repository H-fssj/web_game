/**
 * 境界表 —— 全部数值集中在这里，改平衡只动这张表。
 * 数值基线见 docs/09-v0.3-requirements.md §4 与 docs/设定补充与数值基线_v1.md §3.1。
 *
 * v0.3 开放 9 境，上限「渡劫后期（圆满）」：
 * 练气 → 筑基 → 金丹 → 元婴 → 化神 → 炼虚 → 合体 → 大乘 → 渡劫
 */
import type { RealmTier, Stage } from '../types'

export const STAGE_NAMES = ['初期', '中期', '后期'] as const
/** 小阶修为需求倍率 */
export const STAGE_EXP_MULT = [1, 1.2, 1.5] as const
/** 小阶战力倍率 */
export const STAGE_POWER_MULT = [1, 1.2, 1.5] as const
/** 三个小阶倍率之和：大境界需求按「总量」给出，单阶按比例拆分 */
export const STAGE_EXP_TOTAL = STAGE_EXP_MULT[0] + STAGE_EXP_MULT[1] + STAGE_EXP_MULT[2]

export interface RealmDef {
  tier: RealmTier
  name: string
  /** 大境界战力基数 */
  basePower: number
  /** 寿元上限（年） */
  lifespan: number
  /** 整个大境界的修为总需求 */
  expPerRealm: number
  /** 无加成时每年修为 */
  baseSpeed: number
  /** 每年灵石产出（修炼副产） */
  stonePerYear: number
  /** 每年维护费 */
  upkeep: number
  /** 培养成本（累计），仅用于 AI 与展示 */
  trainCost: number
}

export const REALMS: Record<RealmTier, RealmDef> = {
  1: { tier: 1, name: '练气', basePower: 10, lifespan: 130, expPerRealm: 720, baseSpeed: 60, stonePerYear: 10, upkeep: 4, trainCost: 0 },
  2: { tier: 2, name: '筑基', basePower: 50, lifespan: 200, expPerRealm: 1620, baseSpeed: 135, stonePerYear: 22, upkeep: 10, trainCost: 500 },
  3: { tier: 3, name: '金丹', basePower: 250, lifespan: 350, expPerRealm: 3600, baseSpeed: 300, stonePerYear: 48, upkeep: 22, trainCost: 1500 },
  4: { tier: 4, name: '元婴', basePower: 1250, lifespan: 600, expPerRealm: 8100, baseSpeed: 675, stonePerYear: 106, upkeep: 48, trainCost: 4500 },
  5: { tier: 5, name: '化神', basePower: 5000, lifespan: 900, expPerRealm: 18225, baseSpeed: 1519, stonePerYear: 233, upkeep: 106, trainCost: 12000 },
  6: { tier: 6, name: '炼虚', basePower: 20000, lifespan: 1300, expPerRealm: 41006, baseSpeed: 3417, stonePerYear: 513, upkeep: 233, trainCost: 32000 },
  7: { tier: 7, name: '合体', basePower: 80000, lifespan: 1800, expPerRealm: 92264, baseSpeed: 7689, stonePerYear: 1128, upkeep: 513, trainCost: 85000 },
  8: { tier: 8, name: '大乘', basePower: 320000, lifespan: 2400, expPerRealm: 207594, baseSpeed: 17300, stonePerYear: 2482, upkeep: 1128, trainCost: 220000 },
  9: { tier: 9, name: '渡劫', basePower: 1280000, lifespan: 3000, expPerRealm: 467087, baseSpeed: 38924, stonePerYear: 5460, upkeep: 2482, trainCost: 560000 },
}

export const REALM_TIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as RealmTier[]

/** v0.3 的修行上限：渡劫后期（圆满） */
export const MAX_TIER: RealmTier = 9
/** 跨越这些大境界时进入天劫剧本（50% 身死）：结婴、渡劫 */
export const TRIBULATION_TIERS: RealmTier[] = [4, 9]
/** 天劫失败身死概率 */
export const TRIBULATION_DEATH_CHANCE = 0.5

/** 基础突破成功率（百分点） */
export const BREAKTHROUGH_BASE = 70
/** 每高一境的成功率压制（百分点/境） */
export const BREAKTHROUGH_REALM_PENALTY = 6
/** 自动突破阈值：成功率 ≥20% 自动，<20% 需手动 */
export const AUTO_BREAKTHROUGH_MIN_CHANCE = 0.2

/** 进入第 tier 层所需的灵石（大境界突破） */
export const BREAKTHROUGH_STONE: Record<RealmTier, number> = {
  1: 0,
  2: 500,
  3: 1500,
  4: 4500,
  5: 12000,
  6: 26000,
  7: 55000,
  8: 110000,
  9: 240000,
}
/** 进入第 tier 层所需的材料阶数（0 = 不需要） */
export const BREAKTHROUGH_MATERIAL_TIER: Record<RealmTier, number> = {
  1: 0,
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 4,
  7: 5,
  8: 5,
  9: 5,
}
/** 材料份数：前四境 2 份，化神以上 3 份 */
export function breakthroughMaterialCount(tier: RealmTier): number {
  return tier >= 5 ? 3 : 2
}

export function stageExpNeed(tier: RealmTier, stage: Stage): number {
  const realm = REALMS[tier]
  return Math.round((realm.expPerRealm * STAGE_EXP_MULT[stage]) / STAGE_EXP_TOTAL)
}

export function stagePowerMult(stage: Stage): number {
  return STAGE_POWER_MULT[stage]
}

/** 例：「金丹后期」 */
export function realmLabel(tier: RealmTier, stage: Stage): string {
  const realm = REALMS[tier]
  if (!realm) return '未知境界'
  return realm.name + STAGE_NAMES[stage]
}

export function isNextRealm(tier: RealmTier, stage: Stage): boolean {
  return stage === 2 && tier < MAX_TIER
}

export function isTribulation(targetTier: RealmTier): boolean {
  return TRIBULATION_TIERS.includes(targetTier)
}

/** 突破后的境界；已至圆满返回 null */
export function nextRealmStep(tier: RealmTier, stage: Stage): { tier: RealmTier; stage: Stage } | null {
  if (stage < 2) return { tier, stage: (stage + 1) as Stage }
  if (tier < MAX_TIER) return { tier: (tier + 1) as RealmTier, stage: 0 }
  return null
}
