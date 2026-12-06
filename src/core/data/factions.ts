/**
 * 势力种子。v0.3：8 家势力（1 玩家 + 7 AI），态度分友好 / 中立 / 敌对。
 *
 * 规则完全相同，只有人格、初始关系与开局资源不同。
 * 关系矩阵是「无向」的：初始化时只写一半，构建时自动补齐对称项。
 */
import type { AiPersona, FactionDisposition, FactionId } from '../types'

export interface FactionSeed {
  id: FactionId
  name: string
  seal: string
  color: string
  isPlayer: boolean
  disposition: FactionDisposition
  persona: AiPersona | null
  aggression: number
  motto: string
  bio: string
  /** 开局年号偏移（负数表示早于天元元年立宗） */
  foundedYear: number
  /** 开局灵石 / 粮食 */
  stone: number
  food: number
  /** 开局材料：具名材料 ID → 数量 */
  materials: Record<string, number>
}

export const FACTION_SEEDS: FactionSeed[] = [
  {
    id: 'qingxuan',
    name: '青玄宗',
    seal: '青',
    color: '#6fd3a8',
    isPlayer: true,
    disposition: 'friendly',
    persona: null,
    aggression: 0,
    motto: '道法自然，守正不阿',
    bio: '东域正道魁首，立宗三百年。掌门凌沧溟闭关前留下一句「东域要变天了」。',
    foundedYear: -312,
    stone: 12000,
    food: 32000,
    materials: { h1: 6, o1: 4, b1: 2, h2: 2, o2: 1 },
  },
  {
    id: 'chixiao',
    name: '赤霄阁',
    seal: '赤',
    color: '#b5442e',
    isPlayer: false,
    disposition: 'hostile',
    persona: 'conservative',
    aggression: 0.65,
    motto: '焚尽千山，以火证道',
    bio: '东境地火之上立阁，以炼器与火法闻名。与青玄宗争东域商路已百年。',
    foundedYear: -260,
    stone: 9000,
    food: 28000,
    materials: { o1: 8, o2: 3, h2: 1, j1: 1 },
  },
  {
    id: 'wanshou',
    name: '万兽谷',
    seal: '兽',
    color: '#c9862e',
    isPlayer: false,
    disposition: 'hostile',
    persona: 'pioneer',
    aggression: 0.8,
    motto: '兽血为引，万灵同途',
    bio: '南疆荒原的妖修联盟，以骨为城、以血为盟。人族商队不敢夜行。',
    foundedYear: -198,
    stone: 8000,
    food: 30000,
    materials: { b1: 8, b2: 3, h1: 2 },
  },
  {
    id: 'xuantian',
    name: '玄天剑宗',
    seal: '剑',
    color: '#7fa8d8',
    isPlayer: false,
    disposition: 'friendly',
    persona: 'conservative',
    aggression: 0.35,
    motto: '一剑破万法',
    bio: '北荒剑道正统，镇守北岭三百年，与青玄宗世代交好。',
    foundedYear: -334,
    stone: 10000,
    food: 30000,
    materials: { o1: 6, o2: 3, j1: 2 },
  },
  {
    id: 'yaowang',
    name: '药王谷',
    seal: '药',
    color: '#9fbf6a',
    isPlayer: false,
    disposition: 'friendly',
    persona: 'conservative',
    aggression: 0.3,
    motto: '悬壶济世，丹香满谷',
    bio: '西漠绿洲中的炼丹宗门，不争天下，只做天下人的生意。',
    foundedYear: -276,
    stone: 9000,
    food: 32000,
    materials: { h1: 10, h2: 5, j1: 2 },
  },
  {
    id: 'youming',
    name: '幽冥教',
    seal: '幽',
    color: '#8a5fa8',
    isPlayer: false,
    disposition: 'hostile',
    persona: 'schemer',
    aggression: 0.75,
    motto: '渡尽苍生，唯我幽冥',
    bio: '幽海黑石殿中的邪修，以魂火为灯。教众自称「渡人」，渡的却是活人的命。',
    foundedYear: -150,
    stone: 8000,
    food: 26000,
    materials: { r1: 4, r2: 2, h2: 2 },
  },
  {
    id: 'sanxiu',
    name: '散修盟',
    seal: '散',
    color: '#b7a98c',
    isPlayer: false,
    disposition: 'neutral',
    persona: 'conservative',
    aggression: 0.45,
    motto: '天下散修，皆可入盟',
    bio: '没有城主的城，只有议事堂。什么都能买，什么都能卖，包括消息。',
    foundedYear: -120,
    stone: 9000,
    food: 26000,
    materials: { o1: 5, j1: 3, h1: 3 },
  },
  {
    id: 'nanjiang',
    name: '南疆巫族',
    seal: '巫',
    color: '#c07a5a',
    isPlayer: false,
    disposition: 'neutral',
    persona: 'pioneer',
    aggression: 0.6,
    motto: '祖灵在上，蛊虫在下',
    bio: '南疆密林中的古老部族，不信仙，只信祖灵与蛊。与万兽谷关系微妙。',
    foundedYear: -402,
    stone: 7000,
    food: 28000,
    materials: { b1: 6, h1: 4, r1: 2 },
  },
]

export const PLAYER_ID = 'qingxuan'

/** 只写一半，构建时补齐对称项；键为 [a,b].sort().join('|') */
const PARTIAL_RELATIONS: Array<[FactionId, FactionId, number]> = [
  ['qingxuan', 'chixiao', -65],
  ['qingxuan', 'wanshou', -45],
  ['qingxuan', 'xuantian', 60],
  ['qingxuan', 'yaowang', 30],
  ['qingxuan', 'youming', -55],
  ['qingxuan', 'sanxiu', 0],
  ['qingxuan', 'nanjiang', -5],
  ['chixiao', 'wanshou', -20],
  ['chixiao', 'xuantian', -30],
  ['chixiao', 'yaowang', 10],
  ['chixiao', 'youming', 5],
  ['chixiao', 'sanxiu', 15],
  ['chixiao', 'nanjiang', -10],
  ['wanshou', 'xuantian', -35],
  ['wanshou', 'yaowang', -5],
  ['wanshou', 'youming', -50],
  ['wanshou', 'sanxiu', 5],
  ['wanshou', 'nanjiang', 35],
  ['xuantian', 'yaowang', 25],
  ['xuantian', 'youming', -60],
  ['xuantian', 'sanxiu', 20],
  ['xuantian', 'nanjiang', -20],
  ['yaowang', 'youming', -40],
  ['yaowang', 'sanxiu', 25],
  ['yaowang', 'nanjiang', 15],
  ['youming', 'sanxiu', -20],
  ['youming', 'nanjiang', -30],
  ['sanxiu', 'nanjiang', 10],
]

export function relationKey(a: FactionId, b: FactionId): string {
  return a < b ? a + '|' + b : b + '|' + a
}

export function buildInitialRelations(): Record<string, number> {
  const relations: Record<string, number> = {}
  for (const seed of FACTION_SEEDS) {
    for (const other of FACTION_SEEDS) {
      if (seed.id >= other.id) continue
      relations[relationKey(seed.id, other.id)] = 0
    }
  }
  for (const [a, b, value] of PARTIAL_RELATIONS) {
    relations[relationKey(a, b)] = value
  }
  return relations
}

/** 开局战争：青玄宗与赤霄阁正在争夺东域商路；万兽谷与幽冥教在南疆交火 */
export const INITIAL_WARS: Array<[FactionId, FactionId]> = [
  ['qingxuan', 'chixiao'],
  ['wanshou', 'youming'],
]

export function factionSeed(id: FactionId): FactionSeed | null {
  return FACTION_SEEDS.find((seed) => seed.id === id) ?? null
}

export function dispositionName(disposition: FactionDisposition): string {
  if (disposition === 'friendly') return '友好'
  if (disposition === 'hostile') return '敌对'
  return '中立'
}
