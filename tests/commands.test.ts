import { describe, expect, it } from 'vitest'
import { newGame, seedNextRoll } from './helpers'
import { applyCommand } from '@/core/commands'
import { createCharacter } from '@/core/state'
import { stageExpNeed } from '@/core/data/realms'
import { nearestOwnCity } from '@/core/selectors'
import { hexDistance } from '@/core/hex'

describe('命令层', () => {
  it('灵石不足时建造失败，且状态不变', () => {
    const state = newGame(101)
    state.factions[state.playerId].resources.stone = 0
    const result = applyCommand(state, { kind: 'build', cityId: 'linjiang', building: 'school' })
    expect(result.ok).toBe(false)
    expect(result.error).toContain('灵石')
    expect(result.state).toBe(state)
  })

  it('招揽候选后角色归入本宗并扣灵石', () => {
    const state = newGame(102)
    const character = createCharacter(state, { cityId: 'linjiang', factionId: null })
    state.offers.push({ id: 'offer_1', cityId: 'linjiang', characterId: character.id, cost: 200 })
    const before = state.factions[state.playerId].resources.stone
    const result = applyCommand(state, { kind: 'recruit', offerId: 'offer_1' })
    expect(result.ok).toBe(true)
    expect(result.state.characters[character.id].factionId).toBe(state.playerId)
    expect(result.state.factions[state.playerId].resources.stone).toBe(before - 200)
    expect(result.state.offers.some((offer) => offer.id === 'offer_1')).toBe(false)
  })

  it('小阶突破成功会提升小阶并清空修为', () => {
    const state = newGame(103)
    const character = state.characters.c_baizhi
    character.exp = stageExpNeed(character.realm, character.stage)
    seedNextRoll(state, (roll) => roll < 0.3)
    const result = applyCommand(state, { kind: 'breakthrough', charId: character.id })
    expect(result.ok).toBe(true)
    // 白芷是练气后期，突破后进入筑基初期
    expect(result.state.characters[character.id].realm).toBe(character.realm + 1)
    expect(result.state.characters[character.id].stage).toBe(0)
    expect(result.state.characters[character.id].exp).toBe(0)
    expect(result.state.stats.breakthroughs).toBe(1)
  })

  it('突破失败会倒退修为并进入受伤状态', () => {
    const state = newGame(104)
    const character = state.characters.c_baizhi
    character.exp = stageExpNeed(character.realm, character.stage)
    seedNextRoll(state, (roll) => roll > 0.9)
    const result = applyCommand(state, { kind: 'breakthrough', charId: character.id })
    expect(result.ok).toBe(true)
    const after = result.state.characters[character.id]
    expect(after.realm).toBe(character.realm)
    expect(after.exp).toBeLessThan(character.exp)
    expect(after.injuredUntilTurn).toBeGreaterThan(result.state.turn)
    expect(result.state.stats.breakthroughsFailed).toBe(1)
  })

  it('官职任命会互斥，且修为不足会被拒绝', () => {
    const state = newGame(105)
    const result = applyCommand(state, { kind: 'assign', cityId: 'linjiang', role: 'general', charId: 'c_lingshuang' })
    expect(result.ok).toBe(true)
    expect(result.state.cities.linjiang.officials.general).toBe('c_lingshuang')
    expect(result.state.cities.linjiang.officials.mayor).toBeNull()

    const rejected = applyCommand(state, { kind: 'assign', cityId: 'linjiang', role: 'mayor', charId: 'c_baizhi' })
    expect(rejected.ok).toBe(false)
    expect(rejected.error).toContain('修为')
  })

  it('非法出征会被拒绝', () => {
    const state = newGame(106)
    const result = applyCommand(state, {
      kind: 'sendLegion',
      fromCityId: 'linjiang',
      toCityId: 'chixiao',
      charIds: ['c_chiyan'],
      militia: 0,
    })
    expect(result.ok).toBe(false)
  })

  it('结束回合后状态推进', () => {
    const state = newGame(107)
    const result = applyCommand(state, { kind: 'endTurn' })
    expect(result.ok).toBe(true)
    expect(result.state.turn).toBe(2)
    expect(result.state).not.toBe(state)
  })

  it('敌城出征默认从最近的己方城池发兵', () => {
    const state = newGame(108)
    const enemy = Object.values(state.cities).find((city) => city.owner && city.owner !== state.playerId)
    expect(enemy).toBeTruthy()
    const nearest = nearestOwnCity(state, enemy!)
    expect(nearest).not.toBeNull()
    expect(nearest!.city.owner).toBe(state.playerId)
    expect(nearest!.city.id).not.toBe(enemy!.id)
    const ownCities = Object.values(state.cities).filter((city) => city.owner === state.playerId)
    const minDistance = Math.min(...ownCities.map((city) => hexDistance(city.hex, enemy!.hex)))
    expect(nearest!.distance).toBe(minDistance)
  })
})
