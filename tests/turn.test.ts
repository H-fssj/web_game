import { describe, expect, it } from 'vitest'
import { newGame } from './helpers'
import { endTurn } from '@/core/sim/turn'
import type { GameState } from '@/core/types'

function assertInvariants(state: GameState): void {
  const factionIds = new Set(Object.keys(state.factions))
  for (const city of Object.values(state.cities)) {
    if (city.owner) expect(factionIds.has(city.owner)).toBe(true)
    expect(city.population).toBeGreaterThan(0)
    expect(city.loyalty).toBeGreaterThanOrEqual(0)
    expect(city.garrison.militia).toBeGreaterThanOrEqual(0)
  }
  for (const character of Object.values(state.characters)) {
    if (character.factionId) expect(factionIds.has(character.factionId)).toBe(true)
    if (character.location.kind === 'city') {
      expect(state.cities[character.location.cityId]).toBeDefined()
    } else {
      expect(state.legions[character.location.legionId]).toBeDefined()
    }
  }
  for (const legion of Object.values(state.legions)) {
    expect(state.cities[legion.fromCityId]).toBeDefined()
    expect(state.cities[legion.targetCityId]).toBeDefined()
  }
  for (const faction of Object.values(state.factions)) {
    expect(faction.resources.stone).toBeGreaterThanOrEqual(0)
    expect(faction.resources.food).toBeGreaterThanOrEqual(0)
  }
  expect(state.log.length).toBeLessThanOrEqual(240)
}

describe('回合推进', () => {
  it('结束回合后回合数 +1，并产生新日志', () => {
    const state = newGame(31)
    const logCount = state.log.length
    endTurn(state)
    expect(state.turn).toBe(2)
    expect(state.log.length).toBeGreaterThanOrEqual(logCount)
    expect(state.status).toBe('playing')
  })

  it('连续 30 回合不崩溃，状态始终自洽', () => {
    const state = newGame(32)
    for (let i = 0; i < 30; i++) {
      endTurn(state)
      assertInvariants(state)
      if (state.status !== 'playing') break
    }
    expect(state.turn).toBeLessThanOrEqual(31)
  }, 20000)

  it('同种子同操作完全可复现', () => {
    const a = newGame(4242)
    const b = newGame(4242)
    for (let i = 0; i < 12; i++) {
      endTurn(a)
      endTurn(b)
    }
    expect(a.rngState).toBe(b.rngState)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  }, 15000)
})
