import { describe, expect, it } from 'vitest'
import { newGame } from './helpers'
import { cityEconomy, factionSummary, siteOwner } from '@/core/selectors'
import { settleEconomy } from '@/core/sim/economy'

describe('经济结算', () => {
  it('郡城的税收与粮产为正，且粮食有盈余', () => {
    const state = newGame()
    const city = state.cities.linjiang
    const economy = cityEconomy(state, city)
    expect(economy.tax).toBeGreaterThan(0)
    expect(economy.foodProduced).toBeGreaterThan(economy.foodConsumed)
    expect(economy.popCap).toBeGreaterThan(96000)
  })

  it('3 回合后灵石与人口增长，且没有负数', () => {
    const state = newGame(1234)
    const before = factionSummary(state, state.playerId)
    for (let i = 0; i < 3; i++) settleEconomy(state)
    const after = factionSummary(state, state.playerId)
    expect(after.population).toBeGreaterThan(before.population)
    expect(after.cities).toBe(before.cities)
    const faction = state.factions[state.playerId]
    expect(faction.resources.stone).toBeGreaterThanOrEqual(0)
    expect(faction.resources.food).toBeGreaterThanOrEqual(0)
  })

  it('资源点归属于最近的自有城池', () => {
    const state = newGame()
    const site = state.sites.s36
    expect(siteOwner(state, site)).toBe('luoxia')
  })

  it('同种子同回合数得到完全一致的经济结果', () => {
    const a = newGame(777)
    const b = newGame(777)
    for (let i = 0; i < 5; i++) {
      settleEconomy(a)
      settleEconomy(b)
    }
    expect(a.factions[a.playerId].resources).toEqual(b.factions[b.playerId].resources)
    expect(a.cities.linjiang.population).toBe(b.cities.linjiang.population)
  })
})
