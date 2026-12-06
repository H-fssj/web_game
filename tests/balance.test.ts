/**
 * 长期回归：连续跑多局，检查不会崩溃、不变量不被破坏，并输出节奏指标。
 * 这个文件也是 `pnpm balance` 的入口，改公式后先跑它。
 */
import { describe, expect, it } from 'vitest'
import { newGame } from './helpers'
import { endTurn } from '@/core/sim/turn'
import type { GameState } from '@/core/types'

function invariants(state: GameState): void {
  for (const city of Object.values(state.cities)) {
    expect(city.population).toBeGreaterThan(0)
    expect(Number.isFinite(city.population)).toBe(true)
    expect(city.loyalty).toBeGreaterThanOrEqual(0)
    expect(city.loyalty).toBeLessThanOrEqual(100)
  }
  for (const faction of Object.values(state.factions)) {
    expect(faction.resources.stone).toBeGreaterThanOrEqual(0)
    expect(Number.isFinite(faction.resources.stone)).toBe(true)
    expect(faction.resources.food).toBeGreaterThanOrEqual(0)
  }
}

describe('长期模拟', () => {
  it('3 个种子各跑 60 回合，状态始终自洽', () => {
    const report: string[] = []
    for (const seed of [11, 22, 33]) {
      const state = newGame(seed)
      let turns = 0
      while (state.status === 'playing' && turns < 60) {
        endTurn(state)
        invariants(state)
        turns += 1
      }
      const owned = Object.values(state.cities).filter((city) => city.owner === state.playerId).length
      report.push(
        'seed ' + seed + ': ' + turns + ' 回合, 城池 ' + owned + ', 状态 ' + state.status + ', 战报 ' + state.stats.battles,
      )
    }
    console.log(report.join('\n'))
    expect(report).toHaveLength(3)
  }, 180000)

  it('初始 10 回合不会被瞬间灭国', () => {
    for (const seed of [5, 6, 7, 8]) {
      const state = newGame(seed)
      for (let i = 0; i < 10 && state.status === 'playing'; i++) endTurn(state)
      expect(Object.values(state.cities).filter((city) => city.owner === state.playerId).length).toBeGreaterThan(0)
    }
  }, 20000)
})
