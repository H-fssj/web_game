/**
 * 宗门国策（v0.6）。
 *
 * 一次只能施行一条国策，到期自动失效；可以提前改弦更张，但要重新付费。
 * 国策与三派权斗并行：派系决定「谁得势」，国策决定「宗门往哪走」。
 */
import type { SectPolicyKey } from '../types'

export interface SectPolicyEffects {
  /** 全宗战力 */
  powerPct?: number
  /** 全宗修炼 */
  cultPct?: number
  /** 全宗忠诚/年 */
  loyaltyPerYear?: number
  /** 全宗收入（税收、灵石、材料产出） */
  incomePct?: number
  /** 城池守军战力 */
  defensePct?: number
  /** 招揽费用折扣（0.2 = −20%） */
  recruitPct?: number
  /** 每回合动荡变化 */
  unrestPerTurn?: number
  /** 突破成功率，百分点 */
  breakBonus?: number
}

export interface SectPolicyDef {
  key: SectPolicyKey
  name: string
  glyph: string
  color: string
  tagline: string
  desc: string
  effectText: string
  costStone: number
  costReputation: number
  /** 持续回合 */
  duration: number
  effects: SectPolicyEffects
}

export const SECT_POLICY_DURATION = 12

export const SECT_POLICIES: Record<SectPolicyKey, SectPolicyDef> = {
  shangwu: {
    key: 'shangwu',
    name: '尚武令',
    glyph: '武',
    color: '#b5442e',
    tagline: '以战功定座次',
    desc: '全宗战力提升，适合扩张期；代价是弟子好斗、宗门更易动荡。',
    effectText: '战力 +8% · 招揽 −10% · 动荡 +0.2/回合',
    costStone: 2000,
    costReputation: 6,
    duration: SECT_POLICY_DURATION,
    effects: { powerPct: 0.08, recruitPct: 0.1, unrestPerTurn: 0.2 },
  },
  qingxiu: {
    key: 'qingxiu',
    name: '清修令',
    glyph: '清',
    color: '#6fd3a8',
    tagline: '闭关三年，不问世事',
    desc: '全宗修炼大幅提升，但商业与税收受损。适合冲境界的窗口期。',
    effectText: '修炼 +15% · 收入 −10% · 突破 +2%',
    costStone: 1600,
    costReputation: 5,
    duration: SECT_POLICY_DURATION,
    effects: { cultPct: 0.15, incomePct: -0.1, breakBonus: 2 },
  },
  zhongshang: {
    key: 'zhongshang',
    name: '重商令',
    glyph: '商',
    color: '#c9a961',
    tagline: '商路即血脉',
    desc: '全宗收入提升，坊市与资源点收益增加；弟子会抱怨铜臭。',
    effectText: '收入 +15% · 动荡 +0.1/回合',
    costStone: 1500,
    costReputation: 4,
    duration: SECT_POLICY_DURATION,
    effects: { incomePct: 0.15, unrestPerTurn: 0.1 },
  },
  guangna: {
    key: 'guangna',
    name: '广纳令',
    glyph: '纳',
    color: '#6aa6c9',
    tagline: '天下散修，皆可入我门',
    desc: '招揽费用大幅降低，快速补充弟子；人多则杂，权威略降。',
    effectText: '招揽费用 −25% · 收入 −5%',
    costStone: 1200,
    costReputation: 3,
    duration: SECT_POLICY_DURATION,
    effects: { recruitPct: 0.25, incomePct: -0.05 },
  },
  hushan: {
    key: 'hushan',
    name: '护山令',
    glyph: '护',
    color: '#7fa8d8',
    tagline: '先守山门，再图天下',
    desc: '城防与守军战力提升，适合被围攻时保命；野战进攻不加成。',
    effectText: '城防战力 +15% · 修炼 −5%',
    costStone: 1800,
    costReputation: 4,
    duration: SECT_POLICY_DURATION,
    effects: { defensePct: 0.15, cultPct: -0.05 },
  },
  juntian: {
    key: 'juntian',
    name: '均田令',
    glyph: '田',
    color: '#9fbf6a',
    tagline: '仓廪实而知礼节',
    desc: '安抚民心、降低动荡，但贵族与商贾不满，收入略降。',
    effectText: '忠诚 +3/年 · 动荡 −0.4/回合 · 收入 −5%',
    costStone: 1400,
    costReputation: 5,
    duration: SECT_POLICY_DURATION,
    effects: { loyaltyPerYear: 3, unrestPerTurn: -0.4, incomePct: -0.05 },
  },
}

export const SECT_POLICY_KEYS: SectPolicyKey[] = Object.keys(SECT_POLICIES)

export function sectPolicyOf(key: string | null | undefined): SectPolicyDef | null {
  if (!key) return null
  return SECT_POLICIES[key] ?? null
}
