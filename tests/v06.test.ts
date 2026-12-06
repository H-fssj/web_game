/**
 * v0.6 用例：挑战/无尽模式、补给线与截粮道、符箓/法宝/功法书、
 * 功法系统、宗门国策、权斗人物线、12 域大地图与存档 v6。
 */
import { describe, expect, it } from 'vitest'
import { newGame, newGameWithMode } from './helpers'
import { applyCommand } from '@/core/commands'
import { checkVictory } from '@/core/sim/turn'
import { dispatchLegion } from '@/core/sim/movement'
import {
  RAID_MANUAL_DAMAGE,
  legionSupplyView,
  raidSupplyLine,
  tickLegionSupply,
} from '@/core/sim/supply'
import { createCharacter } from '@/core/state'
import { canLearnTechnique, techniqueBonuses, techniqueSlots, TECHNIQUES } from '@/core/data/techniques'
import {
  activeSectPolicy,
  charPower,
  cultivationPreview,
  legionPower,
} from '@/core/selectors'
import { advanceSectPolicyTurn, enactSectPolicy } from '@/core/sim/policies'
import { resolveStorylineChoice, runStorylineTurn, storylineView } from '@/core/sim/storylines'
import { deserializeSave, serializeSave } from '@/core/save'
import { SCHEMA_VERSION } from '@/core/state'
import { computeModeModifiers, normalizeMode } from '@/core/data/modes'
import { CITY_SEEDS, MAP_COLS, MAP_ROWS, REGIONS, SITE_SEEDS, terrainAtHex } from '@/core/data/map'
import { DUNGEON_SEEDS } from '@/core/data/dungeons'
import { findPath } from '@/core/pathfinding'
import { hexKey } from '@/core/hex'
import type { GameState, Legion } from '@/core/types'

function stageLegion(
  state: GameState,
  id: string,
  factionId: string,
  hex: { c: number; r: number },
  charIds: string[],
  militia: number,
  targetCityId: string,
): Legion {
  const legion: Legion = {
    id,
    factionId,
    fromCityId: 'tianshu',
    targetCityId,
    charIds,
    militia,
    departTurn: state.turn,
    arriveTurn: state.turn + 5,
    path: [hex],
    moveCost: 0,
    pathIndex: 0,
    stance: 'march',
    interceptTargetId: null,
    supply: 100,
  }
  state.legions[id] = legion
  for (const charId of charIds) {
    const character = state.characters[charId]
    if (character) character.location = { kind: 'legion', legionId: id }
  }
  return legion
}

describe('REQ-F-055 · 挑战模式与无尽模式', () => {
  it('无尽模式没有回合上限，挑战模式仍按难度判负', () => {
    const normal = newGameWithMode(6101, { modeType: 'challenge', difficulty: 'normal', conditions: [] })
    expect(normal.maxTurns).toBe(180)
    normal.turn = 181
    checkVictory(normal)
    expect(normal.status).toBe('lost')

    const endless = newGameWithMode(6102, { modeType: 'endless', difficulty: 'normal', conditions: ['tianzai'] })
    expect(endless.maxTurns).toBe(0)
    expect(computeModeModifiers(endless.mode).endless).toBe(true)
    expect(computeModeModifiers(endless.mode).maxTurns).toBe(0)
    endless.turn = 500
    checkVictory(endless)
    expect(endless.status).toBe('playing')
  })

  it('旧模式结构归一为挑战模式；特殊条件在两种模式都可选', () => {
    expect(normalizeMode({ difficulty: 'hard', conditions: [] }).modeType).toBe('challenge')
    const endless = newGameWithMode(6103, {
      modeType: 'endless',
      difficulty: 'easy',
      conditions: ['fengling', 'shanglu'],
    })
    expect(endless.mode.conditions).toEqual(['fengling', 'shanglu'])
    expect(endless.autoBreakthrough).toBe(false)
  })
})

describe('REQ-F-056 · 补给线与截粮道', () => {
  it('军团有补给线；敌军靠近补给线即截断并降低战力', () => {
    const state = newGame(6201)
    const result = dispatchLegion(state, state.playerId, 'linjiang', 'chixiao', ['c_lingshuang'], 200)
    expect(result.error).toBeNull()
    const legion = state.legions[result.legionId as string]
    expect(legion.supply).toBe(100)
    expect(legion.path.length).toBeGreaterThan(3)
    legion.pathIndex = Math.max(1, Math.floor(legion.path.length / 2))
    const fullPower = legionPower(state, legion)
    const view = legionSupplyView(state, legion)
    expect(view.sourceCityId).toBeTruthy()
    expect(view.status === 'secure' || view.status === 'strained').toBe(true)

    const midpoint = legion.path[legion.pathIndex]
    const enemy = stageLegion(state, 'legion_enemy', 'chixiao', midpoint, ['c_huoya'], 300, 'linjiang')
    const cut = legionSupplyView(state, legion)
    expect(cut.cutBy.map((entry) => entry.id)).toContain(enemy.id)
    expect(cut.status).toBe('cut')
    expect(cut.powerMod).toBeLessThan(1)
    expect(legionPower(state, legion)).toBeLessThan(fullPower)
  })

  it('断粮会掉兵；截粮姿态可主动削减敌军补给', () => {
    const state = newGame(6202)
    const result = dispatchLegion(state, state.playerId, 'linjiang', 'chixiao', ['c_lingshuang'], 300)
    const legion = state.legions[result.legionId as string]
    expect(legion.path.length).toBeGreaterThan(4)
    legion.pathIndex = Math.floor(legion.path.length / 2)
    legion.supply = 0
    const beforeMilitia = legion.militia
    const beforeLosses = state.stats.supplyLosses
    tickLegionSupply(state)
    expect(legion.militia).toBeLessThan(beforeMilitia)
    expect(state.stats.supplyLosses).toBeGreaterThan(beforeLosses)

    const enemy = stageLegion(
      state,
      'legion_target',
      'chixiao',
      legion.path[Math.min(legion.path.length - 1, legion.pathIndex + 1)],
      ['c_huoya'],
      300,
      'linjiang',
    )
    const beforeSupply = enemy.supply
    expect(raidSupplyLine(state, state.playerId, legion.id, enemy.id)).toBeNull()
    expect(enemy.supply).toBe((beforeSupply ?? 100) - RAID_MANUAL_DAMAGE)
    expect(legion.stance).toBe('raid')
    expect(state.stats.supplyRaids).toBe(1)
  })
})

describe('REQ-F-057 · 符箓、法宝、功法书与功法系统', () => {
  it('符堂绘符、器坊炼法宝、藏经阁抄功法书；装备与研习真实生效', () => {
    const state = newGame(6301)
    const faction = state.factions[state.playerId]
    faction.resources.stone = 500_000
    faction.resources.materials = { h1: 20, o1: 20, b1: 20, j1: 20, r1: 20, h2: 10, o2: 10, j3: 5, r2: 10 }
    const city = state.cities.linjiang
    city.buildings.talisman = 1
    city.buildings.forge = 2
    city.buildings.library = 1

    const talisman = applyCommand(state, { kind: 'craft', cityId: city.id, recipeKey: 'shenxing_talisman' })
    expect(talisman.ok).toBe(true)
    const artifact = applyCommand(talisman.state, { kind: 'craft', cityId: city.id, recipeKey: 'liuguang_zhu' })
    expect(artifact.ok).toBe(true)
    const manual = applyCommand(artifact.state, { kind: 'craft', cityId: city.id, recipeKey: 'manual_qingfeng' })
    expect(manual.ok).toBe(true)
    expect(manual.state.stats.itemsCrafted).toBe(3)

    const inventory = manual.state.factions[state.playerId].inventory
    const talismanItem = inventory.find((id) => manual.state.items[id]?.recipeKey === 'shenxing_talisman')
    const artifactItem = inventory.find((id) => manual.state.items[id]?.recipeKey === 'liuguang_zhu')
    const manualItem = inventory.find((id) => manual.state.items[id]?.recipeKey === 'manual_qingfeng')
    expect(talismanItem).toBeTruthy()
    expect(artifactItem).toBeTruthy()
    expect(manualItem).toBeTruthy()

    const equippedTalisman = applyCommand(manual.state, { kind: 'equip', charId: 'c_baizhi', itemId: talismanItem as string })
    expect(equippedTalisman.ok).toBe(true)
    expect(equippedTalisman.state.characters.c_baizhi.equipment.talisman).toBe(talismanItem)
    const equippedArtifact = applyCommand(equippedTalisman.state, { kind: 'equip', charId: 'c_baizhi', itemId: artifactItem as string })
    expect(equippedArtifact.ok).toBe(true)
    expect(equippedArtifact.state.characters.c_baizhi.equipment.artifact).toBe(artifactItem)

    const learned = applyCommand(equippedArtifact.state, {
      kind: 'learnTechnique',
      charId: 'c_baizhi',
      itemId: manualItem as string,
    })
    expect(learned.ok).toBe(true)
    expect(learned.state.characters.c_baizhi.techniques).toContain('qingfeng_jue')
  })

  it('功法按类别提供战力、修炼、破境、寿元与补给减免', () => {
    const state = newGame(6302)
    const character = createCharacter(state, { cityId: 'tianshu', factionId: state.playerId, realm: 1, stage: 0 })
    const basePower = charPower(state, character)
    const baseRate = cultivationPreview(state, character).rate
    character.techniques = ['qingfeng_jue']
    expect(charPower(state, character)).toBeGreaterThan(basePower)
    expect(techniqueBonuses(character).powerPct).toBeGreaterThan(0)
    character.techniques = ['jingxin_jue']
    expect(cultivationPreview(state, character).rate).toBeGreaterThan(baseRate)
    character.techniques = ['pozhang_xinfa']
    expect(techniqueBonuses(character).breakBonus).toBe(5)
    character.techniques = ['liangdao_fu']
    expect(techniqueBonuses(character).supplyPct).toBe(0.25)
    expect(techniqueSlots(1)).toBe(1)
    expect(techniqueSlots(4)).toBe(2)
    expect(techniqueSlots(7)).toBe(3)
    expect(canLearnTechnique(character, 'qingfeng_jue')).toContain('槽')
    expect(TECHNIQUES.tianmo_jieti.effects.lifespan).toBeLessThan(0)
  })

  it('坊市秘宝阁可购买符箓 / 法宝 / 功法书', () => {
    const state = newGame(6303)
    const faction = state.factions[state.playerId]
    faction.resources.stone = 100_000
    state.cities.linjiang.buildings.market = 2
    const before = faction.inventory.length
    const result = applyCommand(state, { kind: 'buyTreasure', cityId: 'linjiang', treasureKind: 'talisman' })
    expect(result.ok).toBe(true)
    expect(result.state.factions[state.playerId].inventory.length).toBe(before + 1)
  })
})

describe('REQ-F-058 · 宗门国策与权斗人物线', () => {
  it('国策可颁布、生效、覆盖与到期', () => {
    const state = newGame(6401)
    const faction = state.factions[state.playerId]
    faction.resources.stone = 100_000
    faction.resources.reputation = 80
    const before = cultivationPreview(state, state.characters.c_lingchen).rate
    expect(enactSectPolicy(state, state.playerId, 'qingxiu')).toBeNull()
    expect(activeSectPolicy(state, state.playerId)?.key).toBe('qingxiu')
    expect(cultivationPreview(state, state.characters.c_lingchen).rate).toBeGreaterThan(before)
    expect(enactSectPolicy(state, state.playerId, 'shangwu')).toBeNull()
    expect(activeSectPolicy(state, state.playerId)?.key).toBe('shangwu')
    expect(activeSectPolicy(state, state.playerId)?.effects.powerPct).toBeGreaterThan(0)

    const politics = faction.politics
    const power = charPower(state, state.characters.c_lingchen)
    politics.policyUntilTurn = state.turn - 1
    const messages = advanceSectPolicyTurn(state)
    expect(messages.length).toBeGreaterThan(0)
    expect(activeSectPolicy(state, state.playerId)).toBeNull()
    expect(charPower(state, state.characters.c_lingchen)).toBeLessThanOrEqual(power)
  })

  it('人物线两幕选择能推进并发放奖励', () => {
    const state = newGame(6402)
    state.turn = 10
    const politics = state.factions[state.playerId].politics
    politics.authority = 50
    politics.storyline = null
    politics.completedStorylines = []
    runStorylineTurn(state)
    const view = storylineView(state, state.playerId)
    expect(view).not.toBeNull()
    expect(view?.choices).toHaveLength(2)
    const authority = politics.authority
    expect(resolveStorylineChoice(state, state.playerId, 'deny')).toContain('人物线')
    expect(politics.authority).toBeGreaterThan(authority)
    expect(storylineView(state, state.playerId)?.stageIndex).toBe(1)

    const stone = state.factions[state.playerId].resources.stone
    const inventory = state.factions[state.playerId].inventory.length
    expect(resolveStorylineChoice(state, state.playerId, 'forge')).toContain('人物线')
    expect(state.factions[state.playerId].resources.stone).toBeLessThan(stone)
    expect(state.factions[state.playerId].inventory.length).toBeGreaterThan(inventory)
    expect(politics.storyline).toBeNull()
    expect(politics.completedStorylines).toContain('sword_oath')
    expect(state.stats.storylinesResolved).toBe(1)
  })
})

describe('REQ-F-059 · 十二域大地图', () => {
  it('120×76、12 域、66 城、96 资源点、28 秘境，节点不重复且全城连通', () => {
    expect(MAP_COLS * MAP_ROWS).toBe(9120)
    expect(REGIONS).toHaveLength(12)
    expect(CITY_SEEDS).toHaveLength(66)
    expect(SITE_SEEDS).toHaveLength(96)
    expect(DUNGEON_SEEDS).toHaveLength(28)
    const state = newGame(6501)
    expect(Object.keys(state.cities)).toHaveLength(66)
    const occupied = new Set<string>()
    for (const city of Object.values(state.cities)) {
      const key = hexKey(city.hex)
      expect(occupied.has(key), city.name).toBe(false)
      occupied.add(key)
      expect(terrainAtHex(city.hex)).not.toBe('abyss')
    }
    for (const dungeon of Object.values(state.dungeons)) {
      const key = hexKey(dungeon.hex)
      expect(occupied.has(key), dungeon.name).toBe(false)
      occupied.add(key)
      expect(terrainAtHex(dungeon.hex)).not.toBe('abyss')
    }
    const start = state.cities.tianshu.hex
    for (const city of Object.values(state.cities)) {
      expect(findPath(start, city.hex).reachable, city.name).toBe(true)
    }
    expect(Object.values(state.sites).length).toBe(96)
  })
})

describe('REQ-F-060 · 存档 v6 迁移与无尽模式回写', () => {
  it('v5 存档补齐模式、补给、功法、国策、人物线与统计字段', () => {
    const state = newGame(6601)
    const parsed = JSON.parse(serializeSave(state)) as { version: number; state: Record<string, unknown> }
    parsed.version = 5
    const raw = parsed.state
    raw.schemaVersion = 5
    raw.mode = { difficulty: 'normal', conditions: [] }
    for (const character of Object.values(raw.characters as Record<string, Record<string, unknown>>)) {
      delete character.techniques
    }
    for (const legion of Object.values(raw.legions as Record<string, Record<string, unknown>>)) {
      delete legion.supply
    }
    for (const faction of Object.values(raw.factions as Record<string, Record<string, unknown>>)) {
      const politics = faction.politics as Record<string, unknown>
      delete politics.policy
      delete politics.policyUntilTurn
      delete politics.storyline
      delete politics.completedStorylines
    }
    for (const key of ['supplyRaids', 'supplyLosses', 'techniquesLearned', 'policiesEnacted', 'storylinesResolved']) {
      delete (raw.stats as Record<string, unknown>)[key]
    }
    const result = deserializeSave(JSON.stringify(parsed))
    expect(result.ok).toBe(true)
    const loaded = result.state as GameState
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION)
    expect(loaded.mode.modeType).toBe('challenge')
    expect(Object.values(loaded.characters).every((character) => Array.isArray(character.techniques))).toBe(true)
    expect(loaded.factions[loaded.playerId].politics.policy).toBeNull()
    expect(loaded.factions[loaded.playerId].politics.storyline).toBeNull()
    expect(loaded.stats.supplyRaids).toBe(0)
    expect(loaded.stats.storylinesResolved).toBe(0)
  })

  it('无尽模式存档往返后仍为无回合上限', () => {
    const endless = newGameWithMode(6602, { modeType: 'endless', difficulty: 'hard', conditions: ['yaochao'] })
    const loaded = deserializeSave(serializeSave(endless))
    expect(loaded.ok).toBe(true)
    expect((loaded.state as GameState).mode.modeType).toBe('endless')
    expect((loaded.state as GameState).maxTurns).toBe(0)
  })
})
