/**
 * 功法系统（v0.6）。
 *
 * 功法是修士的长期成长线，与装备 / 丹药区分：
 * - 每名修士的功法槽位随境界开启（练气 1、元婴 2、合体 3）；
 * - 功法只给被动加成，不消耗行动；学习需要一本「功法书」；
 * - 战斗增幅、修炼增幅、破境、护体、补给五类，覆盖内政与行军。
 *
 * 功法书来自：藏经阁抄录、秘境掉落、坊市秘宝、人物线奖励。
 */
import type { Character, SectCliqueKey, TechniqueId } from '../types'
import { stableRoll } from './sects'

export type TechniqueKind = 'attack' | 'cultivation' | 'breakthrough' | 'guard' | 'supply'

export interface TechniqueEffects {
  /** 战力百分比 */
  powerPct?: number
  /** 修炼速度百分比 */
  cultPct?: number
  /** 突破成功率，百分点 */
  breakBonus?: number
  /** 寿元上限 +N 年 */
  lifespan?: number
  /** 军团补给消耗 −N%（0.2 = −20%，上限 60%） */
  supplyPct?: number
}

export interface TechniqueDef {
  key: TechniqueId
  name: string
  kind: TechniqueKind
  /** 1–3 阶，决定功法书图谱阶与学习门槛 */
  tier: 1 | 2 | 3
  rarity: 'common' | 'rare' | 'epic'
  effects: TechniqueEffects
  desc: string
  flavor: string
  /** 获取提示，界面展示 */
  source: string
}

export const TECHNIQUE_KIND_NAMES: Record<TechniqueKind, string> = {
  attack: '战斗增幅',
  cultivation: '修炼增幅',
  breakthrough: '破境心法',
  guard: '护体养命',
  supply: '行军补给',
}

export const TECHNIQUES: Record<TechniqueId, TechniqueDef> = {
  qingfeng_jue: {
    key: 'qingfeng_jue',
    name: '清风剑诀',
    kind: 'attack',
    tier: 1,
    rarity: 'common',
    effects: { powerPct: 0.08 },
    desc: '战力 +8%。',
    flavor: '青玄宗外门剑诀，胜在轻快，三招之内见胜负。',
    source: '藏经阁抄录 / 秘境掉落',
  },
  tieta_gong: {
    key: 'tieta_gong',
    name: '铁塔功',
    kind: 'guard',
    tier: 1,
    rarity: 'common',
    effects: { powerPct: 0.04, lifespan: 8 },
    desc: '战力 +4%，寿元 +8 年。',
    flavor: '以肉身承受灵压的笨功夫，练到深处自有铜皮铁骨。',
    source: '藏经阁抄录 / 坊市秘宝',
  },
  jingxin_jue: {
    key: 'jingxin_jue',
    name: '静心诀',
    kind: 'cultivation',
    tier: 1,
    rarity: 'common',
    effects: { cultPct: 0.1 },
    desc: '修炼速度 +10%。',
    flavor: '心静则灵气自聚，是丹堂弟子人手一册的入门功课。',
    source: '藏经阁抄录 / 人物线',
  },
  yujian_shu: {
    key: 'yujian_shu',
    name: '御剑术',
    kind: 'attack',
    tier: 2,
    rarity: 'rare',
    effects: { powerPct: 0.14 },
    desc: '战力 +14%。',
    flavor: '人剑合一，千里取首。剑堂内门弟子方能参习。',
    source: '藏经阁抄录 / 秘境掉落',
  },
  ziwu_liuzhuan: {
    key: 'ziwu_liuzhuan',
    name: '子午流转功',
    kind: 'cultivation',
    tier: 2,
    rarity: 'rare',
    effects: { cultPct: 0.18 },
    desc: '修炼速度 +18%。',
    flavor: '按十二时辰搬运周天，子午两刻事半功倍。',
    source: '坊市秘宝 / 人物线',
  },
  pozhang_xinfa: {
    key: 'pozhang_xinfa',
    name: '破障心法',
    kind: 'breakthrough',
    tier: 2,
    rarity: 'rare',
    effects: { breakBonus: 5 },
    desc: '突破成功率 +5%。',
    flavor: '不教人如何成功，只教人如何面对失败。',
    source: '藏经阁抄录 / 人物线',
  },
  xuanwu_bian: {
    key: 'xuanwu_bian',
    name: '玄吾变',
    kind: 'guard',
    tier: 2,
    rarity: 'rare',
    effects: { powerPct: 0.06, lifespan: 20 },
    desc: '战力 +6%，寿元 +20 年。',
    flavor: '玄天剑宗的护命法门，以慢换长。',
    source: '人物线 / 秘境掉落',
  },
  liangdao_fu: {
    key: 'liangdao_fu',
    name: '量道符',
    kind: 'supply',
    tier: 2,
    rarity: 'rare',
    effects: { supplyPct: 0.25 },
    desc: '军团补给消耗 −25%。',
    flavor: '以符纸丈量粮道，一里不多，一里不少。',
    source: '坊市秘宝 / 藏经阁抄录',
  },
  taishang_wangqing: {
    key: 'taishang_wangqing',
    name: '太上忘情录',
    kind: 'breakthrough',
    tier: 3,
    rarity: 'epic',
    effects: { breakBonus: 8, cultPct: 0.08 },
    desc: '突破成功率 +8%，修炼速度 +8%。',
    flavor: '忘情不是无情，是把七情都炼成了道基。',
    source: '人物线终极奖励',
  },
  jiuxiao_zhenjing: {
    key: 'jiuxiao_zhenjing',
    name: '九霄真经',
    kind: 'cultivation',
    tier: 3,
    rarity: 'epic',
    effects: { cultPct: 0.3 },
    desc: '修炼速度 +30%。',
    flavor: '太虚道宫镇宫真经，非掌门亲传不可得。',
    source: '坊市秘宝 / 秘境掉落',
  },
  tianmo_jieti: {
    key: 'tianmo_jieti',
    name: '天魔解体大法',
    kind: 'attack',
    tier: 3,
    rarity: 'epic',
    effects: { powerPct: 0.28, lifespan: -10 },
    desc: '战力 +28%，寿元 −10 年。',
    flavor: '燃血换力，血河宗弟子人人都会，活到最后的却不多。',
    source: '秘境掉落 / 坊市秘宝',
  },
  changtu_bujifa: {
    key: 'changtu_bujifa',
    name: '长途步法',
    kind: 'supply',
    tier: 3,
    rarity: 'epic',
    effects: { supplyPct: 0.4, powerPct: 0.05 },
    desc: '军团补给消耗 −40%，战力 +5%。',
    flavor: '万里奔袭而不掉一人，靠的不是脚，是算。',
    source: '人物线 / 秘境掉落',
  },
}

export const TECHNIQUE_KEYS: TechniqueId[] = Object.keys(TECHNIQUES)

export function techniqueOf(key: string | null | undefined): TechniqueDef | null {
  if (!key) return null
  return TECHNIQUES[key] ?? null
}

export function techniqueKindName(kind: TechniqueKind): string {
  return TECHNIQUE_KIND_NAMES[kind] ?? kind
}

/** 功法槽位：练气 1、元婴 2、合体 3；与悟性无关，避免开局就堆满 */
export function techniqueSlots(realm: number): number {
  if (realm >= 7) return 3
  if (realm >= 4) return 2
  return 1
}

export interface TechniqueBonuses {
  powerPct: number
  cultPct: number
  breakBonus: number
  lifespan: number
  supplyPct: number
  entries: TechniqueDef[]
}

/** 汇总一名修士已习功法的被动加成（纯函数，UI 与 sim 共用） */
export function techniqueBonuses(character: Character): TechniqueBonuses {
  const total: TechniqueBonuses = {
    powerPct: 0,
    cultPct: 0,
    breakBonus: 0,
    lifespan: 0,
    supplyPct: 0,
    entries: [],
  }
  for (const key of character.techniques ?? []) {
    const def = TECHNIQUES[key]
    if (!def) continue
    total.entries.push(def)
    total.powerPct += def.effects.powerPct ?? 0
    total.cultPct += def.effects.cultPct ?? 0
    total.breakBonus += def.effects.breakBonus ?? 0
    total.lifespan += def.effects.lifespan ?? 0
    total.supplyPct += def.effects.supplyPct ?? 0
  }
  total.supplyPct = Math.min(0.6, total.supplyPct)
  return total
}

/** 学习前置：境界、槽位、是否已习得 */
export function canLearnTechnique(character: Character, techniqueKey: string): string | null {
  const def = techniqueOf(techniqueKey)
  if (!def) return '没有这门功法'
  if ((character.techniques ?? []).includes(techniqueKey)) return '已经习过这门功法'
  const slots = techniqueSlots(character.realm)
  if ((character.techniques ?? []).length >= slots) {
    return '功法槽已满（当前境界 ' + slots + ' 个；元婴 2 个、合体 3 个）'
  }
  if (def.tier > Math.max(1, Math.ceil(character.realm / 3))) {
    return '境界不足，需 ' + def.tier * 3 + ' 境以上'
  }
  return null
}

/** 开局给高境界种子角色一门本派功法，让功法系统第一屏可见 */
export function initialTechniqueFor(
  clique: SectCliqueKey | null,
  realm: number,
  id: string,
): TechniqueId | null {
  if (realm < 3) return null
  const pool: TechniqueId[] =
    clique === 'sword'
      ? ['qingfeng_jue', 'yujian_shu', 'xuanwu_bian']
      : clique === 'alchemy'
        ? ['jingxin_jue', 'ziwu_liuzhuan', 'pozhang_xinfa']
        : ['tieta_gong', 'pozhang_xinfa', 'liangdao_fu']
  const maxTier = Math.max(1, Math.min(3, Math.ceil(realm / 3)))
  const eligible = pool.filter((key) => TECHNIQUES[key].tier <= maxTier)
  if (eligible.length === 0) return null
  return eligible[stableRoll(id) % eligible.length]
}
