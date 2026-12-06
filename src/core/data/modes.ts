/**
 * 难度与特殊条件表。
 *
 * 设计原则：难度不是隐藏规则，而是**一组可展示、可测试的乘数**。
 * 所有乘数由 computeModeModifiers 单点合并，经济 / 修行 / 战力 / 突破 / 事件 / AI 共用同一份结果。
 */
import type { DifficultyKey, GameMode, GameModeType, SpecialConditionKey } from '../types'

export interface DifficultyDef {
  key: DifficultyKey
  name: string
  tagline: string
  desc: string
  /** 玩家 / AI 经济收入乘数 */
  playerIncome: number
  aiIncome: number
  /** 玩家 / AI 修炼速度乘数 */
  playerCult: number
  aiCult: number
  /** 玩家 / AI 战力乘数 */
  playerPower: number
  aiPower: number
  aiAggression: number
  /** 突破成功率修正（百分点） */
  breakthroughBonus: number
  /** 负面事件强度与触发率 */
  eventSeverity: number
  eventChance: number
  /** 玩家 / AI 开局资源乘数 */
  playerStart: number
  aiStart: number
  /** 坊市价格乘数 */
  priceMultiplier: number
  /** 寿元乘数 */
  lifespanMultiplier: number
  maxTurns: number
  /** 终局评分乘数 */
  scoreMultiplier: number
}

export const DIFFICULTIES: Record<DifficultyKey, DifficultyDef> = {
  easy: {
    key: 'easy',
    name: '简单',
    tagline: '道途宽阔，容错极高',
    desc: '玩家资源与修炼加成，AI 更保守，负面事件更少。适合第一次接触 4X 修仙。',
    playerIncome: 1.35,
    aiIncome: 0.8,
    playerCult: 1.25,
    aiCult: 0.9,
    playerPower: 1.15,
    aiPower: 0.9,
    aiAggression: 0.75,
    breakthroughBonus: 8,
    eventSeverity: 0.7,
    eventChance: 0.85,
    playerStart: 1.3,
    aiStart: 0.85,
    priceMultiplier: 0.9,
    lifespanMultiplier: 1.15,
    maxTurns: 200,
    scoreMultiplier: 0.8,
  },
  normal: {
    key: 'normal',
    name: '一般',
    tagline: '标准九仙劫体验',
    desc: '双方规则数值对等，节奏按 180 回合设计。推荐首次通关使用。',
    playerIncome: 1,
    aiIncome: 1,
    playerCult: 1,
    aiCult: 1,
    playerPower: 1,
    aiPower: 1,
    aiAggression: 1,
    breakthroughBonus: 0,
    eventSeverity: 1,
    eventChance: 1,
    playerStart: 1,
    aiStart: 1,
    priceMultiplier: 1,
    lifespanMultiplier: 1,
    maxTurns: 180,
    scoreMultiplier: 1,
  },
  hard: {
    key: 'hard',
    name: '困难',
    tagline: '群狼环伺，一步三算',
    desc: '玩家经济与修炼受限，AI 更富侵略性；突破更依赖丹药与护法。',
    playerIncome: 0.85,
    aiIncome: 1.15,
    playerCult: 0.85,
    aiCult: 1.1,
    playerPower: 1,
    aiPower: 1.05,
    aiAggression: 1.15,
    breakthroughBonus: -4,
    eventSeverity: 1.25,
    eventChance: 1.1,
    playerStart: 0.9,
    aiStart: 1.1,
    priceMultiplier: 1.1,
    lifespanMultiplier: 0.95,
    maxTurns: 170,
    scoreMultiplier: 1.25,
  },
  extreme: {
    key: 'extreme',
    name: '极限',
    tagline: '逆天而行，九死一生',
    desc: 'AI 全面压制，负面事件频繁，回合更短。只推荐给熟悉全部机制的老玩家。',
    playerIncome: 0.7,
    aiIncome: 1.35,
    playerCult: 0.7,
    aiCult: 1.25,
    playerPower: 0.9,
    aiPower: 1.15,
    aiAggression: 1.4,
    breakthroughBonus: -10,
    eventSeverity: 1.5,
    eventChance: 1.2,
    playerStart: 0.8,
    aiStart: 1.2,
    priceMultiplier: 1.2,
    lifespanMultiplier: 0.9,
    maxTurns: 160,
    scoreMultiplier: 1.6,
  },
}

export const DIFFICULTY_KEYS: DifficultyKey[] = ['easy', 'normal', 'hard', 'extreme']

export interface SpecialConditionDef {
  key: SpecialConditionKey
  name: string
  /** 一句话规则 */
  effect: string
  desc: string
  /** 终局评分加成 */
  score: number
}

export const SPECIAL_CONDITIONS: Record<SpecialConditionKey, SpecialConditionDef> = {
  tianzai: {
    key: 'tianzai',
    name: '天灾频仍',
    effect: '负面事件触发率 +10%，强度 +30%',
    desc: '春汛、时疫、妖兽袭城接连不断，粮仓与民心经不起折腾。',
    score: 0.15,
  },
  lingqi: {
    key: 'lingqi',
    name: '灵气枯竭',
    effect: '玩家修炼 −20%，AI 修炼 −10%',
    desc: '天地灵气日渐稀薄，闭关一年不如往年半年。',
    score: 0.1,
  },
  qunxiong: {
    key: 'qunxiong',
    name: '群雄并起',
    effect: 'AI 侵略性 +20%，AI 开局资源 +20%',
    desc: '东域诸宗同时扩张，谁也不肯让出先机。',
    score: 0.15,
  },
  yaochao: {
    key: 'yaochao',
    name: '妖潮',
    effect: '每 12 回合妖潮冲击玩家边境，负面事件强度 +25%',
    desc: '荒原兽群成潮，边城夜夜举火。',
    score: 0.15,
  },
  fengling: {
    key: 'fengling',
    name: '封灵禁制',
    effect: '无法开启自动突破，所有突破必须手动确认',
    desc: '宗门大阵封住灵气感应，破境只能由你亲自护法。',
    score: 0.1,
  },
  shouyuan: {
    key: 'shouyuan',
    name: '寿元如刀',
    effect: '所有修士寿元 −20%',
    desc: '天道吝啬，寿元比灵石更紧。',
    score: 0.1,
  },
  mijing: {
    key: 'mijing',
    name: '秘境紊乱',
    effect: '秘境冷却 +2 回合，奖励 +30%',
    desc: '空间裂隙频繁开合，秘境更难进，也更肥。',
    score: 0.1,
  },
  tiexue: {
    key: 'tiexue',
    name: '铁血征服',
    effect: '关闭「盟主共主」胜利线，必须亲自占领全部城池',
    desc: '盟约只是纸，天下只能有一个声音。',
    score: 0.2,
  },
  yicheng: {
    key: 'yicheng',
    name: '一城之力',
    effect: '开局只剩山门一城，其余城池自立',
    desc: '宗门初立，四方旧部各怀心思。',
    score: 0.25,
  },
  shanglu: {
    key: 'shanglu',
    name: '商路断绝',
    effect: '坊市买卖价格 +50%',
    desc: '西域商队不再东来，灵石买不到便宜材料。',
    score: 0.1,
  },
}

export const SPECIAL_CONDITION_KEYS: SpecialConditionKey[] = [
  'tianzai',
  'lingqi',
  'qunxiong',
  'yaochao',
  'fengling',
  'shouyuan',
  'mijing',
  'tiexue',
  'yicheng',
  'shanglu',
]

export interface ModeModifiers {
  /** 无尽模式：无回合上限，难度乘数仍生效 */
  endless: boolean
  playerIncome: number
  aiIncome: number
  playerCult: number
  aiCult: number
  playerPower: number
  aiPower: number
  aiAggression: number
  breakthroughBonus: number
  eventSeverity: number
  eventChance: number
  playerStart: number
  aiStart: number
  priceMultiplier: number
  lifespanMultiplier: number
  maxTurns: number
  scoreMultiplier: number
  autoBreakthroughAllowed: boolean
  allianceVictory: boolean
  dungeonReward: number
  dungeonCooldownBonus: number
  oneCityStart: boolean
  beastTide: boolean
}

export const DEFAULT_MODE: GameMode = { modeType: 'challenge', difficulty: 'normal', conditions: [] }

export const MODE_TYPE_NAMES: Record<GameModeType, string> = {
  challenge: '挑战模式',
  endless: '无尽模式',
}

export const MODE_TYPE_DESCS: Record<GameModeType, string> = {
  challenge: '四种难度各有回合上限（160–200 回合），在期限内达成任一胜利线；超时判负。',
  endless: '不设回合上限，四档难度乘数照常生效；适合慢慢经营、长期博弈与测试极限 build。',
}

export function computeModeModifiers(mode: GameMode | null | undefined): ModeModifiers {
  const difficulty = DIFFICULTIES[mode?.difficulty ?? 'normal'] ?? DIFFICULTIES.normal
  const endless = mode?.modeType === 'endless'
  const mods: ModeModifiers = {
    endless,
    playerIncome: difficulty.playerIncome,
    aiIncome: difficulty.aiIncome,
    playerCult: difficulty.playerCult,
    aiCult: difficulty.aiCult,
    playerPower: difficulty.playerPower,
    aiPower: difficulty.aiPower,
    aiAggression: difficulty.aiAggression,
    breakthroughBonus: difficulty.breakthroughBonus,
    eventSeverity: difficulty.eventSeverity,
    eventChance: difficulty.eventChance,
    playerStart: difficulty.playerStart,
    aiStart: difficulty.aiStart,
    priceMultiplier: difficulty.priceMultiplier,
    lifespanMultiplier: difficulty.lifespanMultiplier,
    maxTurns: difficulty.maxTurns,
    scoreMultiplier: difficulty.scoreMultiplier,
    autoBreakthroughAllowed: true,
    allianceVictory: true,
    dungeonReward: 1,
    dungeonCooldownBonus: 0,
    oneCityStart: false,
    beastTide: false,
  }

  const conditions = mode?.conditions ?? []
  for (const key of conditions) {
    switch (key) {
      case 'tianzai':
        mods.eventChance += 0.1
        mods.eventSeverity *= 1.3
        mods.scoreMultiplier += 0.15
        break
      case 'lingqi':
        mods.playerCult *= 0.8
        mods.aiCult *= 0.9
        mods.scoreMultiplier += 0.1
        break
      case 'qunxiong':
        mods.aiAggression *= 1.2
        mods.aiStart *= 1.2
        mods.scoreMultiplier += 0.15
        break
      case 'yaochao':
        mods.eventSeverity *= 1.25
        mods.beastTide = true
        mods.scoreMultiplier += 0.15
        break
      case 'fengling':
        mods.autoBreakthroughAllowed = false
        mods.scoreMultiplier += 0.1
        break
      case 'shouyuan':
        mods.lifespanMultiplier *= 0.8
        mods.scoreMultiplier += 0.1
        break
      case 'mijing':
        mods.dungeonReward *= 1.3
        mods.dungeonCooldownBonus += 2
        mods.scoreMultiplier += 0.1
        break
      case 'tiexue':
        mods.allianceVictory = false
        mods.scoreMultiplier += 0.2
        break
      case 'yicheng':
        mods.oneCityStart = true
        mods.scoreMultiplier += 0.25
        break
      case 'shanglu':
        mods.priceMultiplier *= 1.5
        mods.scoreMultiplier += 0.1
        break
    }
  }
  if (endless) mods.maxTurns = 0
  return mods
}

export function difficultyName(key: DifficultyKey): string {
  return DIFFICULTIES[key]?.name ?? '一般'
}

export function conditionName(key: SpecialConditionKey): string {
  return SPECIAL_CONDITIONS[key]?.name ?? key
}

export function modeTypeName(modeType: GameModeType | undefined): string {
  return MODE_TYPE_NAMES[modeType ?? 'challenge'] ?? MODE_TYPE_NAMES.challenge
}

export function modeName(mode: GameMode): string {
  const names = mode.conditions.map(conditionName)
  const conditionLabel =
    names.length === 0 ? '' : ' · ' + (names.length > 2 ? names.slice(0, 2).join('、') + ' 等 ' + names.length + ' 项' : names.join('、'))
  return modeTypeName(mode.modeType) + ' · ' + difficultyName(mode.difficulty) + conditionLabel
}

/** 回合上限的展示文本；无尽模式没有上限 */
export function turnLimitLabel(maxTurns: number): string {
  return maxTurns > 0 ? maxTurns + ' 回合' : '无回合上限'
}

/** 把旧存档 / 缺失模式统一成合法结构；v0.5 及更早的存档一律视为挑战模式 */
export function normalizeMode(mode: GameMode | null | undefined): GameMode {
  if (!mode || !DIFFICULTIES[mode.difficulty]) return { ...DEFAULT_MODE, conditions: [] }
  const modeType: GameModeType = mode.modeType === 'endless' ? 'endless' : 'challenge'
  const conditions = Array.isArray(mode.conditions)
    ? Array.from(new Set(mode.conditions)).filter((key): key is SpecialConditionKey => !!SPECIAL_CONDITIONS[key])
    : []
  return { modeType, difficulty: mode.difficulty, conditions }
}

