/**
 * 灵根 / 悟性 / 词条 —— 角色属性的数据表。
 * 加一个新词条只需在 TRAITS 里加一条，生成、展示、结算会自动生效。
 */
import type { ComprehensionKey, RootKey, TraitKey } from '../types'

/** 所有属性修正的统一形状（百分数用小数，例如 0.15 = +15%） */
export interface AttrEffect {
  /** 战力 */
  powerPct?: number
  /** 修炼速度 */
  cultPct?: number
  /** 突破成功率，百分点（0.05 = +5 个百分点） */
  breakPct?: number
  /** 忠诚初值修正 */
  loyalty?: number
  /** 维护费 */
  upkeepPct?: number
}

export interface RootDef extends AttrEffect {
  key: RootKey
  name: string
  /** 生成权重 */
  weight: number
  /** 突破成功率加成（百分点） */
  breakBonus: number
  desc: string
}

export const ROOTS: Record<RootKey, RootDef> = {
  mixed: { key: 'mixed', name: '杂灵根', weight: 30, cultPct: 0, powerPct: 0, breakBonus: 0, desc: '五行驳杂，修行事倍功半' },
  low: { key: 'low', name: '下品灵根', weight: 26, cultPct: 0.2, powerPct: 0.05, breakBonus: 1, desc: '可入道门，难成大器' },
  mid: { key: 'mid', name: '中品灵根', weight: 20, cultPct: 0.5, powerPct: 0.12, breakBonus: 3, desc: '寻常宗门内门之资' },
  high: { key: 'high', name: '上品灵根', weight: 13, cultPct: 0.9, powerPct: 0.22, breakBonus: 6, desc: '一峰真传，可望金丹' },
  earth: { key: 'earth', name: '极品灵根', weight: 8, cultPct: 1.5, powerPct: 0.35, breakBonus: 9, desc: '百年一遇，天骄之姿' },
  heaven: { key: 'heaven', name: '仙品灵根', weight: 2.5, cultPct: 2.5, powerPct: 0.5, breakBonus: 12, desc: '万中无一，元婴可期' },
  void: { key: 'void', name: '空灵根', weight: 0.02, cultPct: 4, powerPct: 0.7, breakBonus: 18, desc: '万古空灵，修行如饮水（全局唯一）' },
}

export const ROOT_KEYS = Object.keys(ROOTS) as RootKey[]

export interface ComprehensionDef extends AttrEffect {
  key: ComprehensionKey
  name: string
  weight: number
  desc: string
}

export const COMPREHENSIONS: Record<ComprehensionKey, ComprehensionDef> = {
  dull: { key: 'dull', name: '愚钝', weight: 18, cultPct: 0, breakPct: 0, desc: '一点就透是别人的事' },
  normal: { key: 'normal', name: '普通', weight: 34, cultPct: 0.02, breakPct: 0.01, desc: '中人之资' },
  sharp: { key: 'sharp', name: '聪慧', weight: 24, cultPct: 0.06, breakPct: 0.02, desc: '举一反三' },
  spirit: { key: 'spirit', name: '通灵', weight: 14, cultPct: 0.1, breakPct: 0.04, desc: '闻道则喜' },
  genius: { key: 'genius', name: '天资', weight: 8, cultPct: 0.16, breakPct: 0.07, desc: '生而知之' },
  heaven: { key: 'heaven', name: '天授', weight: 2, cultPct: 0.24, breakPct: 0.1, desc: '天道垂青' },
}

export const COMPREHENSION_KEYS = Object.keys(COMPREHENSIONS) as ComprehensionKey[]

export interface TraitDef extends AttrEffect {
  key: TraitKey
  name: string
  kind: 'positive' | 'negative' | 'neutral'
  weight: number
  desc: string
}

export const TRAITS: Record<TraitKey, TraitDef> = {
  sword_heart: { key: 'sword_heart', name: '剑心通明', kind: 'positive', weight: 8, cultPct: 0.1, breakPct: 0.05, desc: '剑即是我，我即是剑' },
  dao_firm: { key: 'dao_firm', name: '道心坚定', kind: 'positive', weight: 7, breakPct: 0.1, loyalty: 10, desc: '百折不改其志' },
  photographic: { key: 'photographic', name: '过目不忘', kind: 'positive', weight: 6, cultPct: 0.08, breakPct: 0.03, desc: '典藏一阅即通' },
  sword_body: { key: 'sword_body', name: '先天剑体', kind: 'positive', weight: 4, powerPct: 0.15, breakPct: 0.03, desc: '生来为剑' },
  loyal: { key: 'loyal', name: '忠义', kind: 'positive', weight: 8, loyalty: 18, desc: '受人之托，忠人之事' },
  calm: { key: 'calm', name: '沉稳', kind: 'positive', weight: 7, breakPct: 0.04, loyalty: 6, desc: '泰山崩于前而色不变' },
  scholar: { key: 'scholar', name: '博学', kind: 'positive', weight: 6, cultPct: 0.12, desc: '遍览道藏' },
  yin_body: { key: 'yin_body', name: '玄阴之体', kind: 'positive', weight: 4, powerPct: 0.1, cultPct: 0.06, desc: '阴气自生' },
  yang_body: { key: 'yang_body', name: '纯阳之体', kind: 'positive', weight: 4, powerPct: 0.1, breakPct: 0.05, desc: '纯阳无垢' },
  dao_seed: { key: 'dao_seed', name: '天生道种', kind: 'positive', weight: 1, cultPct: 0.2, breakPct: 0.08, desc: '生而有道' },
  shadow: { key: 'shadow', name: '影遁之资', kind: 'positive', weight: 4, powerPct: 0.08, desc: '来去无踪' },
  inner_demon: { key: 'inner_demon', name: '心魔未除', kind: 'negative', weight: 7, cultPct: -0.1, breakPct: -0.08, desc: '心魔不除，道途多阻' },
  frail: { key: 'frail', name: '病弱', kind: 'negative', weight: 6, powerPct: -0.12, desc: '旧疾缠身' },
  greedy: { key: 'greedy', name: '贪婪', kind: 'negative', weight: 6, loyalty: -6, upkeepPct: 0.1, desc: '见利忘义' },
  proud: { key: 'proud', name: '傲骨', kind: 'neutral', weight: 7, loyalty: -8, breakPct: 0.06, desc: '不肯低头' },
  hasty: { key: 'hasty', name: '急躁', kind: 'neutral', weight: 7, cultPct: 0.06, breakPct: -0.04, desc: '欲速则不达' },
  bloodthirsty: { key: 'bloodthirsty', name: '煞气', kind: 'neutral', weight: 5, powerPct: 0.12, loyalty: -6, desc: '杀伐过重' },
  ice_heart: { key: 'ice_heart', name: '冰心', kind: 'neutral', weight: 5, cultPct: 0.08, powerPct: -0.05, desc: '心冷如冰' },
  beast_blood: { key: 'beast_blood', name: '兽血', kind: 'neutral', weight: 4, powerPct: 0.18, cultPct: -0.08, desc: '血脉中藏着凶性' },
}

export const TRAIT_KEYS = Object.keys(TRAITS) as TraitKey[]

/** 汇总一组词条的修正，缺失的字段按 0 处理 */
export function sumTraitEffects(traits: readonly TraitKey[]): Required<AttrEffect> {
  const total = { powerPct: 0, cultPct: 0, breakPct: 0, loyalty: 0, upkeepPct: 0 }
  for (const key of traits) {
    const def = TRAITS[key]
    if (!def) continue
    total.powerPct += def.powerPct ?? 0
    total.cultPct += def.cultPct ?? 0
    total.breakPct += def.breakPct ?? 0
    total.loyalty += def.loyalty ?? 0
    total.upkeepPct += def.upkeepPct ?? 0
  }
  return total
}
