import { createInitialState } from '@/core/state'
import { nextFloat } from '@/core/rng'
import type { GameMode, GameState } from '@/core/types'

export function newGame(seed = 20260101): GameState {
  return createInitialState(seed)
}

export function newGameWithMode(seed: number, mode: GameMode): GameState {
  return createInitialState(seed, mode)
}

/** 找到下一个随机数满足条件的 rngState，用于把随机战斗变成确定断言 */
export function seedNextRoll(state: GameState, predicate: (roll: number) => boolean): void {
  for (let candidate = 1; candidate < 20000; candidate++) {
    const probe = { rngState: candidate }
    if (predicate(nextFloat(probe))) {
      state.rngState = candidate
      return
    }
  }
  throw new Error('找不到满足条件的随机种子')
}

export function jsonRoundTrip<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}
