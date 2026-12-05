/**
 * 可复现随机数。
 *
 * 做法：把 mulberry32 的状态直接存在 GameState.rngState 里。
 * 同一个种子 + 同一串操作 = 同一局游戏，读档、回放、回归测试都依赖这一点。
 * 因此 **禁止** 在 core 里使用 Math.random / Date.now。
 */
import type { GameState } from './types'

export interface RngCarrier {
  rngState: number
}

/** 由字符串种子生成 32 位整数种子 */
export function hashSeed(input: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** [0, 1) */
export function nextFloat(s: RngCarrier): number {
  s.rngState = (s.rngState + 0x6d2b79f5) >>> 0
  let t = s.rngState
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** 闭区间 [min, max] 整数 */
export function randInt(s: RngCarrier, min: number, max: number): number {
  if (max <= min) return min
  return min + Math.floor(nextFloat(s) * (max - min + 1))
}

/** 以 p（0-1）概率返回 true */
export function chance(s: RngCarrier, p: number): boolean {
  if (p <= 0) return false
  if (p >= 1) return true
  return nextFloat(s) < p
}

export function pickOne<T>(s: RngCarrier, list: readonly T[]): T {
  if (list.length === 0) throw new Error('pickOne: empty list')
  return list[Math.floor(nextFloat(s) * list.length)]
}

/** 原地洗牌（Fisher-Yates），返回同一数组 */
export function shuffle<T>(s: RngCarrier, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(nextFloat(s) * (i + 1))
    const tmp = list[i]
    list[i] = list[j]
    list[j] = tmp
  }
  return list
}

export interface Weighted<T> {
  item: T
  weight: number
}

export function pickWeighted<T>(s: RngCarrier, entries: readonly Weighted<T>[]): T {
  const total = entries.reduce((sum, e) => sum + Math.max(0, e.weight), 0)
  if (total <= 0) throw new Error('pickWeighted: total weight is 0')
  let roll = nextFloat(s) * total
  for (const e of entries) {
    roll -= Math.max(0, e.weight)
    if (roll < 0) return e.item
  }
  return entries[entries.length - 1].item
}

/** 按概率表挑选 key，例如 { a: 0.5, b: 0.5 } */
export function pickByChance<T extends string>(s: RngCarrier, table: Record<T, number>): T {
  const keys = Object.keys(table) as T[]
  return pickWeighted(
    s,
    keys.map((k) => ({ item: k, weight: table[k] })),
  )
}

export function cloneState(state: GameState): GameState {
  return structuredClone(state)
}
