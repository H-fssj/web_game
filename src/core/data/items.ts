/**
 * 炼丹 / 炼器数据表。
 *
 * 加一个丹方或图谱 = 在 RECIPES 里加一条；品质与缩放由这里统一推导，
 * 界面、结算、存档都只存 recipeKey + quality，不存展开后的数值，避免改表后老档漂移。
 *
 * v0.3：材料需求从「按阶数量」升级为「阶 + 类 + 数量」，
 * 让灵草 / 矿石 / 兽材 / 灵玉 / 遗物五类材料各有用途。
 */
import type { EquipSlot, ItemEffect, ItemKind, ItemQuality, MaterialRequirement, TechniqueId } from '../types'
import { describeRequirement } from './materials'

export const SLOT_NAMES: Record<EquipSlot, string> = {
  weapon: '武器',
  armor: '护甲',
  accessory: '饰品',
  talisman: '符箓',
  artifact: '法宝',
}

export const ITEM_KIND_NAMES: Record<ItemKind, string> = {
  pill: '丹药',
  weapon: '武器',
  armor: '护甲',
  accessory: '饰品',
  talisman: '符箓',
  artifact: '法宝',
  manual: '功法书',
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

export interface RecipeDef {
  key: string
  name: string
  kind: ItemKind
  /** 配方阶：决定所需作坊等级（1–3） */
  tier: 1 | 2 | 3
  /** 所需建筑：丹房 / 器坊 / 符堂 / 藏经阁 */
  building: 'alchemy' | 'forge' | 'talisman' | 'library'
  stone: number
  /** 材料消耗：阶 + 可选类别 + 份数 */
  materials: MaterialRequirement[]
  /** 基础效果，成品按品质倍率缩放 */
  effect: ItemEffect
  /** 功法书专属：学习后获得的功法 */
  technique?: TechniqueId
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
    materials: [{ tier: 1, kind: 'herb', count: 1 }],
    effect: { exp: 500 },
    desc: '服下立得 500 修为，闭关前后的常备之物。凡草一味即可。',
  },
  {
    key: 'ning_pill',
    name: '凝元丹',
    kind: 'pill',
    tier: 1,
    building: 'alchemy',
    stone: 320,
    materials: [{ tier: 1, kind: 'herb', count: 2 }],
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
    materials: [
      { tier: 1, kind: 'herb', count: 1 },
      { tier: 2, kind: 'beast', count: 1 },
    ],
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
    materials: [
      { tier: 2, kind: 'herb', count: 2 },
      { tier: 3, kind: 'jade', count: 1 },
    ],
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
    materials: [
      { tier: 2, kind: 'herb', count: 2 },
      { tier: 2, kind: 'beast', count: 1 },
    ],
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
    materials: [
      { tier: 3, kind: 'herb', count: 2 },
      { tier: 3, kind: 'relic', count: 1 },
    ],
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
    materials: [
      { tier: 3, kind: 'herb', count: 2 },
      { tier: 4, kind: 'jade', count: 1 },
    ],
    effect: { breakBonus: 4 },
    desc: '道心澄明，突破成功率 +4%（永久）。',
  },
  {
    key: 'diling_pill',
    name: '地灵丹',
    kind: 'pill',
    tier: 3,
    building: 'alchemy',
    stone: 2400,
    materials: [
      { tier: 3, kind: 'herb', count: 2 },
      { tier: 3, kind: 'jade', count: 1 },
    ],
    effect: { breakBonus: 8, buffTurns: 4 },
    desc: '地脉灵气炼成的破境丹，四回合内突破 +8%。',
  },
  {
    key: 'longxue_pill',
    name: '龙血丹',
    kind: 'pill',
    tier: 3,
    building: 'alchemy',
    stone: 5200,
    materials: [
      { tier: 4, kind: 'beast', count: 1 },
      { tier: 4, kind: 'herb', count: 1 },
    ],
    effect: { powerPct: 0.12, lifespan: 20 },
    desc: '以蛟龙血入药，战力 +12%，寿元 +20 年（永久）。',
  },

  // ---------------- 武器 ----------------
  {
    key: 'qingfeng_sword',
    name: '青锋剑',
    kind: 'weapon',
    tier: 1,
    building: 'forge',
    stone: 300,
    materials: [{ tier: 1, kind: 'ore', count: 2 }],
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
    materials: [
      { tier: 2, kind: 'ore', count: 2 },
      { tier: 3, kind: 'ore', count: 1 },
    ],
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
    materials: [
      { tier: 3, kind: 'ore', count: 2 },
      { tier: 4, kind: 'jade', count: 1 },
    ],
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
    materials: [
      { tier: 4, kind: 'ore', count: 2 },
      { tier: 5, kind: 'ore', count: 1 },
    ],
    effect: { powerPct: 0.45 },
    desc: '剑成而空，战力 +45%，需天外陨铁方可铸。',
  },

  // ---------------- 护甲 ----------------
  {
    key: 'beast_armor',
    name: '兽皮甲',
    kind: 'armor',
    tier: 1,
    building: 'forge',
    stone: 400,
    materials: [
      { tier: 1, kind: 'beast', count: 1 },
      { tier: 2, kind: 'beast', count: 1 },
    ],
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
    materials: [
      { tier: 2, kind: 'ore', count: 2 },
      { tier: 3, kind: 'ore', count: 1 },
    ],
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
    materials: [
      { tier: 3, kind: 'jade', count: 2 },
      { tier: 4, kind: 'beast', count: 1 },
    ],
    effect: { powerPct: 0.2, cultPct: 0.05 },
    desc: '战力 +20%，修炼 +5%。',
  },
  {
    key: 'hunyuan_armor',
    name: '混元甲',
    kind: 'armor',
    tier: 3,
    building: 'forge',
    stone: 7600,
    materials: [
      { tier: 4, kind: 'ore', count: 2 },
      { tier: 4, kind: 'relic', count: 1 },
    ],
    effect: { powerPct: 0.26, lifespan: 20 },
    desc: '战力 +26%，寿元 +20 年；以仙宫残器为引。',
  },

  // ---------------- 饰品 ----------------
  {
    key: 'jade_pendant',
    name: '聚灵玉佩',
    kind: 'accessory',
    tier: 1,
    building: 'forge',
    stone: 500,
    materials: [
      { tier: 1, kind: 'jade', count: 1 },
      { tier: 2, kind: 'jade', count: 1 },
    ],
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
    materials: [
      { tier: 2, kind: 'jade', count: 2 },
      { tier: 2, kind: 'relic', count: 1 },
    ],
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
    materials: [
      { tier: 4, kind: 'jade', count: 2 },
      { tier: 5, kind: 'relic', count: 1 },
    ],
    effect: { breakBonus: 10, cultPct: 0.1 },
    desc: '突破 +10%，修炼 +10%。',
  },
  {
    key: 'xuanming_accessory',
    name: '玄冥佩',
    kind: 'accessory',
    tier: 3,
    building: 'forge',
    stone: 8200,
    materials: [
      { tier: 5, kind: 'jade', count: 1 },
      { tier: 4, kind: 'relic', count: 1 },
    ],
    effect: { breakBonus: 8, powerPct: 0.1 },
    desc: '突破 +8%，战力 +10%；幽冥教与剑宗都曾为它开战。',
  },

  // ---------------- 符箓（v0.6） ----------------
  {
    key: 'shenxing_talisman',
    name: '神行符',
    kind: 'talisman',
    tier: 1,
    building: 'talisman',
    stone: 260,
    materials: [
      { tier: 1, kind: 'herb', count: 1 },
      { tier: 1, kind: 'beast', count: 1 },
    ],
    effect: { powerPct: 0.06 },
    desc: '符纸绘朱砂，贴上双腿如风。战力 +6%。',
  },
  {
    key: 'hushen_talisman',
    name: '护身符',
    kind: 'talisman',
    tier: 1,
    building: 'talisman',
    stone: 420,
    materials: [
      { tier: 1, kind: 'beast', count: 1 },
      { tier: 1, kind: 'relic', count: 1 },
    ],
    effect: { powerPct: 0.04, lifespan: 10 },
    desc: '以兽血画就的护身符，战力 +4%，寿元 +10 年。',
  },
  {
    key: 'jingxin_talisman',
    name: '静心符',
    kind: 'talisman',
    tier: 2,
    building: 'talisman',
    stone: 900,
    materials: [
      { tier: 2, kind: 'herb', count: 1 },
      { tier: 2, kind: 'relic', count: 1 },
    ],
    effect: { cultPct: 0.09 },
    desc: '贴于洞府四壁，杂念自消。修炼速度 +9%。',
  },
  {
    key: 'pobi_talisman',
    name: '破壁符',
    kind: 'talisman',
    tier: 3,
    building: 'talisman',
    stone: 3200,
    materials: [
      { tier: 3, kind: 'relic', count: 1 },
      { tier: 3, kind: 'jade', count: 1 },
    ],
    effect: { powerPct: 0.1, breakBonus: 3, cultPct: 0.04 },
    desc: '以遗物残纹为引，战力 +10%，突破 +3%，修炼 +4%。',
  },

  // ---------------- 法宝（v0.6） ----------------
  {
    key: 'liuguang_zhu',
    name: '流光珠',
    kind: 'artifact',
    tier: 2,
    building: 'forge',
    stone: 2600,
    materials: [
      { tier: 2, kind: 'ore', count: 2 },
      { tier: 3, kind: 'jade', count: 1 },
    ],
    effect: { powerPct: 0.14, cultPct: 0.04 },
    desc: '珠内封着一线天光，战力 +14%，修炼 +4%。',
  },
  {
    key: 'zhenhun_fan',
    name: '镇魂幡',
    kind: 'artifact',
    tier: 3,
    building: 'forge',
    stone: 6200,
    materials: [
      { tier: 4, kind: 'beast', count: 1 },
      { tier: 4, kind: 'relic', count: 1 },
    ],
    effect: { powerPct: 0.22, breakBonus: 4 },
    desc: '幡动魂安，战力 +22%，突破 +4%；幽冥教视为禁物。',
  },
  {
    key: 'jiuxiao_ling',
    name: '九霄铃',
    kind: 'artifact',
    tier: 3,
    building: 'forge',
    stone: 7000,
    materials: [
      { tier: 4, kind: 'jade', count: 2 },
      { tier: 4, kind: 'ore', count: 1 },
    ],
    effect: { cultPct: 0.15, breakBonus: 6 },
    desc: '铃声响彻九霄，修炼 +15%，突破 +6%。',
  },
  {
    key: 'taixu_jing',
    name: '太虚镜',
    kind: 'artifact',
    tier: 3,
    building: 'forge',
    stone: 9800,
    materials: [
      { tier: 5, kind: 'relic', count: 1 },
      { tier: 5, kind: 'ore', count: 1 },
    ],
    effect: { powerPct: 0.2, cultPct: 0.1, lifespan: 20 },
    desc: '镜中映出另一条道途，战力 +20%，修炼 +10%，寿元 +20 年。',
  },

  // ---------------- 功法书（v0.6） ----------------
  {
    key: 'manual_qingfeng',
    name: '清风剑诀 · 抄本',
    kind: 'manual',
    tier: 1,
    building: 'library',
    stone: 900,
    materials: [{ tier: 1, kind: 'relic', count: 1 }],
    effect: {},
    technique: 'qingfeng_jue',
    desc: '藏经阁抄本。交给弟子研习，可习得清风剑诀。',
  },
  {
    key: 'manual_jingxin',
    name: '静心诀 · 抄本',
    kind: 'manual',
    tier: 1,
    building: 'library',
    stone: 800,
    materials: [{ tier: 1, kind: 'herb', count: 2 }],
    effect: {},
    technique: 'jingxin_jue',
    desc: '丹堂入门功课的抄本。交给弟子研习，可习得静心诀。',
  },
  {
    key: 'manual_tieta',
    name: '铁塔功 · 抄本',
    kind: 'manual',
    tier: 1,
    building: 'library',
    stone: 1000,
    materials: [
      { tier: 1, kind: 'ore', count: 1 },
      { tier: 1, kind: 'beast', count: 1 },
    ],
    effect: {},
    technique: 'tieta_gong',
    desc: '体修入门功法的抄本。交给弟子研习，可习得铁塔功。',
  },
  {
    key: 'manual_yujian',
    name: '御剑术 · 残卷',
    kind: 'manual',
    tier: 2,
    building: 'library',
    stone: 3000,
    materials: [
      { tier: 2, kind: 'relic', count: 1 },
      { tier: 2, kind: 'ore', count: 1 },
    ],
    effect: {},
    technique: 'yujian_shu',
    desc: '剑堂内门残卷。交给弟子研习，可习得御剑术。',
  },
  {
    key: 'manual_pozhang',
    name: '破障心法 · 残卷',
    kind: 'manual',
    tier: 2,
    building: 'library',
    stone: 2800,
    materials: [
      { tier: 2, kind: 'jade', count: 1 },
      { tier: 2, kind: 'relic', count: 1 },
    ],
    effect: {},
    technique: 'pozhang_xinfa',
    desc: '专讲破境失败的心法残卷。交给弟子研习，可习得破障心法。',
  },
  {
    key: 'manual_liangdao',
    name: '量道符 · 抄本',
    kind: 'manual',
    tier: 2,
    building: 'library',
    stone: 2600,
    materials: [
      { tier: 2, kind: 'herb', count: 1 },
      { tier: 2, kind: 'beast', count: 1 },
    ],
    effect: {},
    technique: 'liangdao_fu',
    desc: '军中丈量粮道的法门。交给弟子研习，可习得量道符。',
  },
  {
    key: 'manual_jiuxiao',
    name: '九霄真经 · 残页',
    kind: 'manual',
    tier: 3,
    building: 'library',
    stone: 7000,
    materials: [{ tier: 3, kind: 'relic', count: 2 }],
    effect: {},
    technique: 'jiuxiao_zhenjing',
    desc: '太虚道宫流出的残页。交给弟子研习，可习得九霄真经。',
  },
  {
    key: 'manual_tianmo',
    name: '天魔解体大法 · 血书',
    kind: 'manual',
    tier: 3,
    building: 'library',
    stone: 6800,
    materials: [
      { tier: 3, kind: 'beast', count: 2 },
      { tier: 3, kind: 'relic', count: 1 },
    ],
    effect: {},
    technique: 'tianmo_jieti',
    desc: '以血写就的禁术。交给弟子研习，可习得天魔解体大法。',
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

/** 配方材料需求的一行文字，例如「2 阶灵草 ×2、3 阶灵玉 ×1」 */
export function describeRecipeMaterials(recipe: RecipeDef): string {
  return recipe.materials.map(describeRequirement).join('、')
}
