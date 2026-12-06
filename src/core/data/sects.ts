/**
 * 宗门内部权斗的数据与初始规则。
 *
 * v0.5：每个势力内部都有三派——剑堂（主战）、丹堂（主养）、律堂（主序）。
 * 影响力由成员战力、官职与忠诚共同推导；掌门权威过低且某派独大时会触发「逼宫」。
 * 玩家可以安抚、清洗、擢升三派，也可以在逼宫时妥协 / 镇压 / 退位。
 */
import type { RootKey, SectCliqueKey, SectPolitics, TraitKey } from '../types'

export interface SectCliqueDef {
  key: SectCliqueKey
  name: string
  glyph: string
  color: string
  /** 该派主张 */
  agenda: string
  /** 逼宫时的要求文本 */
  demand: string
  /** 当权时给全宗的加成（影响力 ≥ 50 时生效） */
  bonus: {
    powerPct: number
    cultPct: number
    loyaltyPerYear: number
  }
}

export const SECT_CLIQUES: Record<SectCliqueKey, SectCliqueDef> = {
  sword: {
    key: 'sword',
    name: '剑堂',
    glyph: '剑',
    color: '#b5442e',
    agenda: '扩军备战，以战功定座次',
    demand: '剑堂请掌门扩军三成、即日对邻宗用兵；否则剑堂将自行开战。',
    bonus: { powerPct: 0.06, cultPct: 0, loyaltyPerYear: 0 },
  },
  alchemy: {
    key: 'alchemy',
    name: '丹堂',
    glyph: '丹',
    color: '#6fd3a8',
    agenda: '广开丹房，厚养弟子',
    demand: '丹堂请掌门开库放粮、加赐丹药；否则丹堂将断供全宗。',
    bonus: { powerPct: 0, cultPct: 0.08, loyaltyPerYear: 0 },
  },
  law: {
    key: 'law',
    name: '律堂',
    glyph: '律',
    color: '#c9a961',
    agenda: '整肃门规，抑制豪强',
    demand: '律堂请掌门交出三名亲信、重立门规；否则律堂将弹劾掌门。',
    bonus: { powerPct: 0, cultPct: 0, loyaltyPerYear: 3 },
  },
}

export const SECT_CLIQUE_KEYS: SectCliqueKey[] = ['sword', 'alchemy', 'law']

export const SECT_AUTHORITY_START = 62
export const SECT_UNREST_START = 8
/** 开局若干回合内不逼宫，给玩家熟悉系统的时间 */
export const SECT_COUP_MIN_TURN = 8
/** 逼宫门槛：某派影响力达到该值且权威低于阈值 */
export const SECT_COUP_INFLUENCE = 60
export const SECT_COUP_AUTHORITY = 45
/** 逼宫期限（回合） */
export const SECT_COUP_GRACE = 3
export const SECT_APPEASE_STONE = 1200
export const SECT_APPEASE_REPUTATION = 4
export const SECT_PURGE_REPUTATION = 10
export const SECT_PROMOTE_STONE = 1500
export const SECT_APPEASE_INFLUENCE = 4
export const SECT_PURGE_INFLUENCE = 18
export const SECT_PROMOTE_INFLUENCE = 6

const SWORD_TRAITS = new Set([
  'sword_heart',
  'sword_body',
  'bloodthirsty',
  'proud',
  'hasty',
  'beast_blood',
])
const ALCHEMY_TRAITS = new Set(['scholar', 'photographic', 'earth_body', 'yang_body', 'yin_body', 'frail'])
const LAW_TRAITS = new Set(['dao_firm', 'calm', 'loyal'])

export function initialSectPolitics(isPlayer: boolean): SectPolitics {
  const base = isPlayer ? { sword: 38, alchemy: 32, law: 30 } : { sword: 34, alchemy: 33, law: 33 }
  return {
    authority: isPlayer ? SECT_AUTHORITY_START : SECT_AUTHORITY_START - 4,
    cliques: { ...base },
    unrest: SECT_UNREST_START,
    lastTurn: 0,
    coup: null,
    purges: 0,
    appeasements: 0,
    lastCoupTurn: 0,
    policy: null,
    policyUntilTurn: 0,
    storyline: null,
    completedStorylines: [],
  }
}

/**
 * 按词条 / 灵根给角色分派门派。roll 传 0–99 的确定性随机，
 * 让同一角色在迁移与新建时落到同一派系。
 */
export function cliqueForCharacter(traits: TraitKey[], root: RootKey, roll: number): SectCliqueKey {
  const scores: Record<SectCliqueKey, number> = { sword: 1, alchemy: 1, law: 1 }
  for (const trait of traits) {
    if (SWORD_TRAITS.has(trait)) scores.sword += 3
    if (ALCHEMY_TRAITS.has(trait)) scores.alchemy += 3
    if (LAW_TRAITS.has(trait)) scores.law += 3
  }
  if (root === 'heaven' || root === 'high') scores.sword += 1
  if (root === 'earth' || root === 'void') scores.alchemy += 1
  if (root === 'mixed' || root === 'low') scores.law += 1
  const total = scores.sword + scores.alchemy + scores.law
  let cursor = ((Math.abs(roll) % 100) / 100) * total
  for (const key of SECT_CLIQUE_KEYS) {
    cursor -= scores[key]
    if (cursor < 0) return key
  }
  return 'law'
}

/** 由角色 id 派生一个稳定 roll，供旧档 / 种子角色补派系 */
export function stableRoll(seed: string): number {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return Math.abs(hash) % 100
}
