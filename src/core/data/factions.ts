/** 势力种子。v0.1：1 个玩家 + 2 个 AI，规则完全相同，只有人格参数不同。 */
import type { AiPersona, FactionId } from '../types'

export interface FactionSeed {
  id: FactionId
  name: string
  seal: string
  color: string
  isPlayer: boolean
  persona: AiPersona | null
  aggression: number
  motto: string
  /** 开局年号偏移（负数表示早于天元元年立宗） */
  foundedYear: number
  /** 开局灵石 / 粮食 */
  stone: number
  food: number
  materials: Record<number, number>
}

export const FACTION_SEEDS: FactionSeed[] = [
  {
    id: 'qingxuan',
    name: '青玄宗',
    seal: '青',
    color: '#6fd3a8',
    isPlayer: true,
    persona: null,
    aggression: 0,
    motto: '道法自然，守正不阿',
    foundedYear: -312,
    stone: 8000,
    food: 26000,
    materials: { 1: 8, 2: 3, 3: 1 },
  },
  {
    id: 'chixiao',
    name: '赤霄阁',
    seal: '赤',
    color: '#b5442e',
    isPlayer: false,
    persona: 'conservative',
    aggression: 0.55,
    motto: '焚尽千山，以火证道',
    foundedYear: -260,
    stone: 6000,
    food: 22000,
    materials: { 1: 6, 2: 2, 3: 0 },
  },
  {
    id: 'wanshou',
    name: '万兽谷',
    seal: '兽',
    color: '#c9862e',
    isPlayer: false,
    persona: 'pioneer',
    aggression: 0.8,
    motto: '兽血为引，万灵同途',
    foundedYear: -198,
    stone: 5000,
    food: 20000,
    materials: { 1: 5, 2: 2, 3: 0 },
  },
]

export const PLAYER_ID = 'qingxuan'
