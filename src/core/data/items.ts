/**
 * 炼丹 / 炼器数据表。
 *
 * 加一个丹方或图谱 = 在 RECIPES 里加一条；品质与缩放由这里统一推导，
 * 界面、结算、存档都只存 recipeKey + quality，不存展开后的数值，避免改表后老档漂移。
 */
import type { EquipSlot, ItemEffect, ItemKind, ItemQuality } from '../types'

export const SLOT_NAMES: Record<EquipSlot, string> = {
  weapon: '武器',
  armor: '护甲',
  accessory: '饰品',
}

export const ITEM_KIND_NAMES: Record<ItemKind, string> = {
  pill: '丹药',
  weapon: '武器',
  armor: '护甲',
  accessory: '饰品',
}

export const QUALITY_NAMES: Record<ItemQuality, string> = {
  0: '下品',
  1: '中品',
  2: '上品',
  3: '极品',
}

/** 品质对数值效果的倍率 */
export const QUALITY_MULT: Record<ItemQuality, number> = { 0: 1, 1: 1.5, 2: 2.2, 3: 3.2 }

/** 按作坊等级（1–3）的品质权重：下/中/上/极 */
export const QUALITY_WEIGHTS: Record<number, number[]> = {
  1: [70, 25, 5, 0],
  2: [40, 40, 18, 2],
  3: [15, 40, 35, 10],
}

/** 材料阶名 */
export const MATERIAL_NAMES: Record<number, string> = {
  1: '凡材',
  2: '灵材',
  3: '玄材',
  4: '地宝',
  5: '天材',
}

/** 坊市收购价（灵石/份） */
export const MATERIAL_PRICE: Record<number, number> = { 1: 150, 2: 450, 3: 1400, 4: 4200, 5: 12000 }

export function materialName(tier: number): string {
  return MATERIAL_NAMES[tier] ?? tier + ' 阶材料'
}

export function materialPrice(tier: number): number {
  return MATERIAL_PRICE[tier] ?? 0
}

export interface RecipeDef {
  key: string
  name: string
  kind: ItemKind
  /** 配方阶：决定所需作坊等级（1–3） */
  tier: 1 | 2 | 3
  /** 所需建筑：丹房 / 器坊 */
  building: 'alchemy' | 'forge'
  stone: number
  /** 材料消耗：阶 → 份数 */
  materials: Record<number, number>
  /** 基础效果，成品按品质倍率缩放 */
  effect: ItemEffect
  desc: string
}

export const RECIPES: RecipeDef[] = [
  // ---------------- 丹药 ----------------
  {
    key: 'qi_pill',
    name: '聚气丹',
    kind: 'pill',
    tier: 1,
    building: 'alchemy',
    stone: 200,
    materials: { 1: 1 },
    effect: { exp: 500 },
    desc: '服下立得 500 修为，闭关前后的常备之物。',
  },
  {
    key: 'ning_pill',
    name: '凝元丹',
    kind: 'pill',
    tier: 1,
    building: 'alchemy',
    stone: 320,
    materials: { 1: 2 },
    effect: { cultPct: 0.03 },
    desc: '梳理经脉，修炼速度 +3%（永久）。',
  },
  {
    key: 'heal_pill',
    name: '固本丹',
    kind: 'pill',
    tier: 1,
    building: 'alchemy',
    stone: 260,
    materials: { 1: 1, 2: 1 },
    effect: { heal: true, loyalty: 6 },
    desc: '疗愈伤势，忠诚 +6，受伤时最有用。',
  },
  {
    key: 'pozhang_pill',
    name: '破障丹',
    kind: 'pill',
    tier: 2,
    building: 'alchemy',
    stone: 900,
    materials: { 2: 2, 3: 1 },
    effect: { breakBonus: 12, buffTurns: 5 },
    desc: '五回合内突破成功率 +12%，高境界的保命符。',
  },
  {
    key: 'shou_pill',
    name: '驻颜丹',
    kind: 'pill',
    tier: 2,
    building: 'alchemy',
    stone: 780,
    materials: { 2: 2, 3: 1 },
    effect: { lifespan: 30 },
    desc: '寿元上限 +30 年（永久）。',
  },
  {
    key: 'xisui_pill',
    name: '洗髓丹',
    kind: 'pill',
    tier: 3,
    building: 'alchemy',
    stone: 2600,
    materials: { 3: 2, 4: 1 },
    effect: { cultPct: 0.06 },
    desc: '脱胎换骨，修炼速度 +6%（永久）。',
  },
  {
    key: 'ningshen_pill',
    name: '凝神丹',
    kind: 'pill',
    tier: 3,
    building: 'alchemy',
    stone: 3000,
    materials: { 3: 2, 4: 1 },
    effect: { breakBonus: 4 },
    desc: '道心澄明，突破成功率 +4%（永久）。',
  },
  // ---------------- 武器 ----------------
  {
    key: 'qingfeng_sword',
    name: '青锋剑',
    kind: 'weapon',
    tier: 1,
    building: 'forge',
    stone: 300,
    materials: { 1: 2 },
    effect: { powerPct: 0.08 },
    desc: '凡铁淬青，战力 +8%。',
  },
  {
    key: 'xuantie_sword',
    name: '玄铁重剑',
    kind: 'weapon',
    tier: 2,
    building: 'forge',
    stone: 1200,
    materials: { 2: 2, 3: 1 },
    effect: { powerPct: 0.16 },
    desc: '重剑无锋，战力 +16%。',
  },
  {
    key: 'chixiao_sword',
    name: '赤霄法剑',
    kind: 'weapon',
    tier: 3,
    building: 'forge',
    stone: 3600,
    materials: { 3: 2, 4: 1 },
    effect: { powerPct: 0.28 },
    desc: '以地火淬成的法剑，战力 +28%。',
  },
  {
    key: 'taixu_sword',
    name: '太虚剑',
    kind: 'weapon',
    tier: 3,
    building: 'forge',
    stone: 8000,
    materials: { 3: 1, 4: 2, 5: 1 },
    effect: { powerPct: 0.45 },
    desc: '剑成而空，战力 +45%，需天材方可铸。',
  },
  // ---------------- 护甲 ----------------
  {
    key: 'beast_armor',
    name: '兽皮甲',
    kind: 'armor',
    tier: 1,
    building: 'forge',
    stone: 400,
    materials: { 1: 1, 2: 1 },
    effect: { powerPct: 0.05, lifespan: 10 },
    desc: '战力 +5%，寿元 +10 年。',
  },
  {
    key: 'xuantie_armor',
    name: '玄铁甲',
    kind: 'armor',
    tier: 2,
    building: 'forge',
    stone: 1400,
    materials: { 2: 2, 3: 1 },
    effect: { powerPct: 0.12 },
    desc: '战力 +12%。',
  },
  {
    key: 'star_robe',
    name: '星纹法衣',
    kind: 'armor',
    tier: 3,
    building: 'forge',
    stone: 4200,
    materials: { 3: 2, 4: 1 },
    effect: { powerPct: 0.2, cultPct: 0.05 },
    desc: '战力 +20%，修炼 +5%。',
  },
  // ---------------- 饰品 ----------------
  {
    key: 'jade_pendant',
    name: '聚灵玉佩',
    kind: 'accessory',
    tier: 1,
    building: 'forge',
    stone: 500,
    materials: { 1: 1, 2: 1 },
    effect: { cultPct: 0.12 },
    desc: '修炼速度 +12%。',
  },
  {
    key: 'heart_mirror',
    name: '护心镜',
    kind: 'accessory',
    tier: 2,
    building: 'forge',
    stone: 1600,
    materials: { 2: 2, 3: 1 },
    effect: { breakBonus: 6 },
    desc: '突破成功率 +6%。',
  },
  {
    key: 'cosmos_plate',
    name: '造化玉碟',
    kind: 'accessory',
    tier: 3,
    building: 'forge',
    stone: 9000,
    materials: { 3: 1, 4: 2, 5: 1 },
    effect: { breakBonus: 10, cultPct: 0.1 },
    desc: '突破 +10%，修炼 +10%。',
  },
]

export const RECIPE_BY_KEY: Record<string, RecipeDef> = Object.fromEntries(
  RECIPES.map((recipe) => [recipe.key, recipe]),
)
export const RECIPE_KEYS = RECIPES.map((recipe) => recipe.key)

export function recipeOf(key: string): RecipeDef | null {
  return RECIPE_BY_KEY[key] ?? null
}

export function qualityName(quality: ItemQuality): string {
  return QUALITY_NAMES[quality] ?? '下品'
}

export function itemName(recipe: RecipeDef, quality: ItemQuality): string {
  return qualityName(quality) + '·' + recipe.name
}

/** 把基础效果按品质倍率展开；百分比保留 3 位，百分点保留 1 位 */
export function itemEffectAt(recipe: RecipeDef, quality: ItemQuality): ItemEffect {
  const mult = QUALITY_MULT[quality] ?? 1
  const effect = recipe.effect
  const out: ItemEffect = {}
  if (effect.powerPct !== undefined) out.powerPct = Math.round(effect.powerPct * mult * 1000) / 1000
  if (effect.cultPct !== undefined) out.cultPct = Math.round(effect.cultPct * mult * 1000) / 1000
  if (effect.breakBonus !== undefined) out.breakBonus = Math.round(effect.breakBonus * mult * 10) / 10
  if (effect.lifespan !== undefined) out.lifespan = Math.round(effect.lifespan * mult)
  if (effect.loyalty !== undefined) out.loyalty = Math.round(effect.loyalty * mult)
  if (effect.exp !== undefined) out.exp = Math.round(effect.exp * mult)
  if (effect.heal) out.heal = true
  if (effect.buffTurns !== undefined) out.buffTurns = effect.buffTurns
  return out
}

/** 效果的一行文字，用于列表与提示 */
export function describeEffect(effect: ItemEffect): string {
  const parts: string[] = []
  if (effect.powerPct) parts.push('战力 +' + Math.round(effect.powerPct * 1000) / 10 + '%')
  if (effect.cultPct) parts.push('修炼 +' + Math.round(effect.cultPct * 1000) / 10 + '%')
  if (effect.breakBonus) parts.push('突破 +' + effect.breakBonus + '%')
  if (effect.lifespan) parts.push('寿元 +' + effect.lifespan + ' 年')
  if (effect.loyalty) parts.push('忠诚 +' + effect.loyalty)
  if (effect.exp) parts.push('修为 +' + effect.exp)
  if (effect.heal) parts.push('疗伤')
  if (parts.length === 0) parts.push('无附加效果')
  return parts.join('，') + (effect.buffTurns ? '（限 ' + effect.buffTurns + ' 回合）' : '')
}
