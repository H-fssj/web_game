import { describe, expect, it } from 'vitest'
import { newGame, seedNextRoll } from './helpers'
import { resolveLegionArrival } from '@/core/sim/combat'
import type { GameState, Legion } from '@/core/types'

function stageLegion(
  state: GameState,
  fromCityId: string,
  toCityId: string,
  charIds: string[],
  militia: number,
): Legion {
  const id = 'legion_test'
  const legion: Legion = {
    id,
    factionId: state.playerId,
    fromCityId,
    targetCityId: toCityId,
    charIds,
    militia,
    departTurn: state.turn,
    arriveTurn: state.turn,
    path: [],
    moveCost: 0,
  }
  state.legions[id] = legion
  for (const charId of charIds) {
    const character = state.characters[charId]
    if (character) character.location = { kind: 'legion', legionId: id }
  }
  return legion
}

describe('战斗结算', () => {
  it('压倒性兵力可以破城，并完成城池易主', () => {
    const state = newGame(9001)
    const legion = stageLegion(state, 'linjiang', 'qingshi', ['c_lingshuang', 'c_lingchen'], 0)
    seedNextRoll(state, (roll) => roll < 0.5)
    resolveLegionArrival(state, legion)
    expect(state.cities.qingshi.owner).toBe(state.playerId)
    expect(state.legions[legion.id]).toBeUndefined()
    expect(state.stats.battles).toBe(1)
    expect(state.stats.citiesTaken).toBe(1)
    expect(state.characters.c_lingshuang.location).toEqual({ kind: 'city', cityId: 'qingshi' })
  })

  it('兵力不足会被守军击退，退回归属城池', () => {
    const state = newGame(9002)
    const legion = stageLegion(state, 'linjiang', 'chixiao', ['c_baizhi'], 100)
    seedNextRoll(state, (roll) => roll > 0.5)
    resolveLegionArrival(state, legion)
    expect(state.cities.chixiao.owner).toBe('chixiao')
    expect(state.legions[legion.id]).toBeUndefined()
    expect(state.characters.c_baizhi.location).toEqual({ kind: 'city', cityId: 'linjiang' })
    expect(state.cities.linjiang.garrison.militia).toBeGreaterThanOrEqual(0)
  })

  it('增援本方城池不会触发战斗', () => {
    const state = newGame(9003)
    const legion = stageLegion(state, 'linjiang', 'tianshu', ['c_baizhi'], 200)
    const before = state.stats.battles
    resolveLegionArrival(state, legion)
    expect(state.stats.battles).toBe(before)
    expect(state.characters.c_baizhi.location).toEqual({ kind: 'city', cityId: 'tianshu' })
    expect(state.cities.tianshu.garrison.militia).toBe(1600)
  })

  it('中立城池有守军时会抵抗，而不是直接接管', () => {
    const state = newGame(9004)
    const legion = stageLegion(state, 'linjiang', 'qingshi', ['c_lingshuang'], 0)
    seedNextRoll(state, (roll) => roll > 0.5)
    resolveLegionArrival(state, legion)
    expect(state.stats.battles).toBe(1)
  })
})
