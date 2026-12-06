/**
 * v0.5 用例：逐格行军与拦截、AI 信息不对称、宗门权斗、飞升/万民胜利线、
 * 地图与势力扩展、候选修为分布、统一仓库、邪祭重做、存档 v5。
 */
import { describe, expect, it } from 'vitest'
import { newGame, seedNextRoll } from './helpers'
import { applyCommand } from '@/core/commands'
import { endTurn, checkVictory } from '@/core/sim/turn'
import {
  advanceLegionsMovement,
  dispatchLegion,
  legionPathIndex,
  legionPosition,
  redirectLegion,
  setLegionStance,
} from '@/core/sim/movement'
import { resolveArrivals, resolveInterceptions } from '@/core/sim/combat'
import { updateAiIntel, aiCityKnowledge, aiKnownCities } from '@/core/sim/aiIntel'
import { runSectPoliticsTurn, resolveCoupInternal, purgeClique, appeaseClique } from '@/core/sim/politics'
import { startAscension, advanceAscension, sacrificeCity } from '@/core/sim/ritual'
import { createRecruitCharacter, recruitCost, RECRUIT_STAGE_WEIGHTS } from '@/core/state'
import {
  ascensionPreview,
  sacrificeQuote,
  sectBonuses,
  sectPoliticsView,
  warehouseItemCounts,
  warehouseItemRows,
  victoryProgress,
} from '@/core/selectors'
import { visibleHexKeys } from '@/core/fog'
import { hexKey, hexNeighbors } from '@/core/hex'
import { stageExpNeed } from '@/core/data/realms'
import { MAP_COLS, MAP_ROWS, CITY_SEEDS, SITE_SEEDS } from '@/core/data/map'
import { findPath } from '@/core/pathfinding'
import { DUNGEON_SEEDS } from '@/core/data/dungeons'
import { FACTION_SEEDS } from '@/core/data/factions'
import { WAREHOUSE_CATEGORIES } from '@/core/data/warehouse'
import {
  EVIL_SACRIFICE_GOAL,
  SACRIFICE_BLOOD,
  SACRIFICE_POP,
} from '@/core/data/victories'
import { deserializeSave, serializeSave } from '@/core/save'
import { SCHEMA_VERSION } from '@/core/state'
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
  }
  state.legions[id] = legion
  for (const charId of charIds) {
    const character = state.characters[charId]
    if (character) character.location = { kind: 'legion', legionId: id }
  }
  return legion
}

describe('REQ-F-047 · 逐格行军与拦截', () => {
  it('军团按移动力逐格推进，而不是在抵达回合瞬移', () => {
    const state = newGame(5101)
    const result = dispatchLegion(state, state.playerId, 'linjiang', 'chixiao', ['c_lingshuang'], 20)
    expect(result.error).toBeNull()
    const legion = state.legions[result.legionId as string]
    expect(legion.pathIndex).toBe(0)
    expect(legion.path.length).toBeGreaterThan(2)
    const start = legionPosition(state, legion)
    advanceLegionsMovement(state)
    expect(legionPathIndex(legion)).toBeGreaterThan(0)
    expect(legionPathIndex(legion)).toBeLessThan(legion.path.length - 1)
    const moved = legionPosition(state, legion)
    expect(moved).not.toEqual(start)

    expect(setLegionStance(state, state.playerId, legion.id, 'intercept')).toBeNull()
    expect(legion.stance).toBe('intercept')
    expect(redirectLegion(state, state.playerId, legion.id, 'linjiang')).toBeNull()
    expect(legion.targetCityId).toBe('linjiang')
    expect(legion.pathIndex).toBe(0)
  })

  it('军团抵达后才结算，不会被 arriveTurn 提前触发', () => {
    const state = newGame(5102)
    const result = dispatchLegion(state, state.playerId, 'linjiang', 'tianshu', ['c_baizhi'], 10)
    const legion = state.legions[result.legionId as string]
    expect(legion.path.length).toBeGreaterThan(1)
    resolveArrivals(state)
    expect(state.legions[legion.id]).toBeDefined()
    // 模拟走完剩余格数
    legion.pathIndex = legion.path.length - 1
    resolveArrivals(state)
    expect(state.legions[legion.id]).toBeUndefined()
    expect(state.characters.c_baizhi.location).toEqual({ kind: 'city', cityId: 'tianshu' })
  })

  it('敌我军团相邻会自动打野战，败方退出地图', () => {
    const state = newGame(5103)
    const base = state.cities.tianshu.hex
    const adjacent = hexNeighbors(base)[0]
    stageLegion(state, 'legion_a', state.playerId, base, ['c_lingchen'], 500, 'chixiao')
    stageLegion(state, 'legion_b', 'chixiao', adjacent, ['c_huoya'], 500, 'linjiang')
    seedNextRoll(state, (roll) => roll < 0.8)
    const messages = resolveInterceptions(state)
    expect(messages.length).toBeGreaterThan(0)
    expect(state.stats.battles).toBe(1)
    expect(state.legions.legion_a || state.legions.legion_b).toBeTruthy()
    expect(state.legions.legion_a && state.legions.legion_b).toBeFalsy()
  })
})

describe('REQ-F-048 · AI 信息不对称', () => {
  it('AI 只认识视野内或旧报中的城池', () => {
    const state = newGame(5201)
    const ai = 'chixiao'
    updateAiIntel(state)
    const visible = visibleHexKeys(state, ai)
    const far = Object.values(state.cities).find(
      (city) => city.owner !== ai && !visible.has(hexKey(city.hex)),
    )
    expect(far).toBeDefined()
    const known = aiKnownCities(state, ai)
    expect(known.some((entry) => entry.city.id === far!.id)).toBe(false)
    expect(aiCityKnowledge(state, ai, far!)).toBeNull()

    const near = known[0]
    expect(near).toBeDefined()
    expect(near.level).toBe('live')
    expect(near.defense).toBeGreaterThan(0)

    // 旧报：超过保鲜期就完全不知道
    state.aiIntel[ai][far!.id] = {
      turn: state.turn - 5,
      defense: 1000,
      militia: 100,
      characters: 1,
      owner: far!.owner,
    }
    const stale = aiCityKnowledge(state, ai, far!)
    expect(stale?.level).toBe('stale')
    expect(stale?.defense).toBeGreaterThanOrEqual(1000)
    state.aiIntel[ai][far!.id].turn = state.turn - 30
    expect(aiCityKnowledge(state, ai, far!)).toBeNull()
  })
})

describe('REQ-F-049 · 宗门内部权斗', () => {
  it('三派影响力与权威存在，当权派系提供全宗加成', () => {
    const state = newGame(5301)
    const view = sectPoliticsView(state, state.playerId)
    expect(view.cliques).toHaveLength(3)
    const total = view.cliques.reduce((sum, clique) => sum + clique.influence, 0)
    expect(total).toBeGreaterThan(90)
    expect(total).toBeLessThan(110)
    expect(view.authority).toBeGreaterThan(0)

    state.factions[state.playerId].politics.cliques.sword = 70
    state.factions[state.playerId].politics.cliques.alchemy = 20
    state.factions[state.playerId].politics.cliques.law = 10
    const bonus = sectBonuses(state, state.playerId)
    expect(bonus.dominant).toBe('sword')
    expect(bonus.powerPct).toBeGreaterThan(0)
  })

  it('独大 + 权威低落会逼宫；妥协可解除并付出资源', () => {
    const state = newGame(5302)
    state.turn = 10
    const politics = state.factions[state.playerId].politics
    politics.authority = 20
    politics.unrest = 40
    politics.cliques = { sword: 85, alchemy: 10, law: 5 }
    politics.lastCoupTurn = 0
    politics.lastTurn = 0
    runSectPoliticsTurn(state)
    expect(politics.coup).not.toBeNull()
    const beforeStone = state.factions[state.playerId].resources.stone
    const result = resolveCoupInternal(state, state.playerId, 'yield', false)
    expect(result.message).toContain('妥协')
    expect(politics.coup).toBeNull()
    expect(state.factions[state.playerId].resources.stone).toBeLessThan(beforeStone)
  })

  it('清洗会降低派系影响并把成员逐出宗门', () => {
    const state = newGame(5303)
    const politics = state.factions[state.playerId].politics
    const before = politics.cliques.sword
    const target = Object.values(state.characters).find(
      (character) => character.factionId === state.playerId && character.clique === 'sword',
    )
    expect(target).toBeDefined()
    expect(purgeClique(state, state.playerId, 'sword')).toBeNull()
    expect(politics.cliques.sword).toBeLessThan(before)
    expect(state.stats.purges).toBe(1)
    expect(Object.values(state.characters).filter((character) => character.factionId === null).length).toBeGreaterThan(0)
    expect(appeaseClique(state, state.playerId, 'law')).toBeNull()
  })
})

describe('REQ-F-050 · 飞升与万民归心', () => {
  it('渡劫圆满可开启飞升，3 回合后判胜', () => {
    const state = newGame(5401)
    const character = state.characters.c_lingchen
    character.realm = 9
    character.stage = 2
    character.exp = stageExpNeed(9, 2)
    character.location = { kind: 'city', cityId: 'tianshu' }
    state.factions[state.playerId].resources.stone = 1_000_000
    state.factions[state.playerId].resources.materials = { h5: 9 }
    state.factions[state.playerId].resources.reputation = 80
    expect(ascensionPreview(state, character).blocked).toBeNull()
    expect(startAscension(state, state.playerId, character.id)).toBeNull()
    expect(state.ritual.ascension.completeTurn).toBe(state.turn + 3)
    state.turn = state.ritual.ascension.completeTurn
    advanceAscension(state)
    checkVictory(state)
    expect(state.status).toBe('won')
    expect(state.ending).toContain('飞升')
    expect(state.stats.ascensions).toBe(1)
  })

  it('占半城、忠诚与声望达标触发万民归心', () => {
    const state = newGame(5402)
    const cities = Object.values(state.cities)
    const half = Math.ceil(cities.length / 2)
    cities.forEach((city, index) => {
      city.owner = index < half ? state.playerId : 'chixiao'
      city.loyalty = 100
    })
    state.factions[state.playerId].resources.reputation = 90
    checkVictory(state)
    expect(state.status).toBe('won')
    expect(state.ending).toContain('万民')
    expect(victoryProgress(state).mandate.eligible).toBe(true)
  })
})

describe('REQ-F-051/052 · 地图、势力、候选与仓库', () => {
  it('地图在 v0.6 扩展为 120×76，城池/资源点/秘境/势力继续扩容且连通', () => {
    expect(MAP_COLS * MAP_ROWS).toBe(9120)
    expect(FACTION_SEEDS.length).toBe(12)
    expect(CITY_SEEDS.length).toBe(66)
    expect(SITE_SEEDS.length).toBe(96)
    expect(DUNGEON_SEEDS.length).toBe(28)
    const state = newGame(5501)
    expect(Object.keys(state.factions)).toHaveLength(12)
    expect(Object.keys(state.cities)).toHaveLength(66)
    expect(Object.keys(state.dungeons)).toHaveLength(28)
    const start = state.cities.tianshu.hex
    for (const city of Object.values(state.cities)) {
      expect(findPath(start, city.hex).reachable, city.name).toBe(true)
    }
    const occupied = new Set<string>()
    for (const city of Object.values(state.cities)) {
      const key = hexKey(city.hex)
      expect(occupied.has(key), '重复节点 ' + city.name).toBe(false)
      occupied.add(key)
    }
    for (const dungeon of Object.values(state.dungeons)) {
      const key = hexKey(dungeon.hex)
      expect(occupied.has(key), '重复节点 ' + dungeon.name).toBe(false)
      occupied.add(key)
    }
  })

  it('候选修为限定练气—筑基圆满，越高越稀有，招揽价随修为上升', () => {
    expect(RECRUIT_STAGE_WEIGHTS[0].weight).toBeGreaterThan(RECRUIT_STAGE_WEIGHTS[RECRUIT_STAGE_WEIGHTS.length - 1].weight)
    const state = newGame(5502)
    const counts: Record<string, number> = {}
    for (let i = 0; i < 600; i++) {
      const character = createRecruitCharacter(state, 'tianshu', null)
      expect(character.realm).toBeGreaterThanOrEqual(1)
      expect(character.realm).toBeLessThanOrEqual(2)
      const key = character.realm + '-' + character.stage
      counts[key] = (counts[key] ?? 0) + 1
    }
    expect(counts['1-0']).toBeGreaterThan(counts['2-0'])
    expect(counts['2-0']).toBeGreaterThan(counts['2-2'])
    expect(recruitCost(2, 2)).toBeGreaterThan(recruitCost(1, 0))
    const offer = state.offers[0]
    if (offer) {
      const candidate = state.characters[offer.characterId]
      expect(offer.cost).toBe(recruitCost(candidate.realm, candidate.stage))
    }
  })

  it('仓库统一列出材料与成品，符箓品类已开放', () => {
    const state = newGame(5503)
    const faction = state.factions[state.playerId]
    faction.resources.stone = 1_000_000
    faction.resources.materials = { h1: 10, o1: 10, b1: 10, j1: 10 }
    state.cities.linjiang.buildings.alchemy = 1
    const result = applyCommand(state, { kind: 'craft', cityId: 'linjiang', recipeKey: 'qi_pill' })
    expect(result.ok).toBe(true)
    const rows = warehouseItemRows(result.state, state.playerId)
    expect(rows.some((row) => row.kind === 'pill')).toBe(true)
    expect(warehouseItemCounts(result.state, state.playerId).pill).toBe(1)
    expect(WAREHOUSE_CATEGORIES.some((category) => category.key === 'material')).toBe(true)
    expect(WAREHOUSE_CATEGORIES.some((category) => category.key === 'talisman' && category.enabled)).toBe(true)
  })
})

describe('REQ-F-053 · 邪祭重做', () => {
  it('必须建血祭坛；每回合一次、同城 4 回合冷却、成本随血值增加', () => {
    const state = newGame(5601)
    state.turn = 8
    const city = state.cities.tianshu
    city.population = 50000
    const quote0 = sacrificeQuote(state, city)
    expect(quote0.allowed).toBe(false)
    expect(quote0.reason).toContain('血祭坛')
    city.buildings.altar = 1
    expect(sacrificeCity(state, state.playerId, city.id)).toBeNull()
    expect(state.ritual.blood).toBe(SACRIFICE_BLOOD)
    expect(city.population).toBe(50000 - SACRIFICE_POP)
    expect(city.ritualCooldownUntilTurn).toBeGreaterThan(state.turn)
    expect(sacrificeCity(state, state.playerId, city.id)).toContain('本回合')

    // 换一座有祭坛的城，但仍在同一回合：全局冷却拦下
    state.cities.linjiang.buildings.altar = 1
    state.cities.linjiang.population = 50000
    expect(sacrificeCity(state, state.playerId, 'linjiang')).toContain('本回合')

    state.turn += 1
    const quoteLater = sacrificeQuote(state, state.cities.linjiang)
    expect(quoteLater.allowed).toBe(true)
    expect(quoteLater.popCost).toBeGreaterThan(quote0.popCost)
    expect(sacrificeCity(state, state.playerId, 'linjiang')).toBeNull()
    expect(state.ritual.blood).toBe(SACRIFICE_BLOOD * 2)
  })

  it('血值达到目标后在回合结算判胜', () => {
    const state = newGame(5602)
    state.turn = 12
    state.ritual.blood = EVIL_SACRIFICE_GOAL
    endTurn(state)
    expect(state.status).toBe('won')
    expect(state.ending).toContain('邪祭')
  })
})

describe('REQ-F-054 · 存档 v5 迁移', () => {
  it('v4 存档补齐权斗、飞升、AI 情报与逐格行军字段', () => {
    const state = newGame(5701)
    const parsed = JSON.parse(serializeSave(state)) as { version: number; state: Record<string, unknown> }
    parsed.version = 4
    const raw = parsed.state
    raw.schemaVersion = 4
    delete raw.aiIntel
    const ritual = raw.ritual as Record<string, unknown>
    delete ritual.ascension
    delete ritual.lastSacrificeTurn
    for (const faction of Object.values(raw.factions as Record<string, Record<string, unknown>>)) delete faction.politics
    for (const character of Object.values(raw.characters as Record<string, Record<string, unknown>>)) delete character.clique
    for (const city of Object.values(raw.cities as Record<string, Record<string, unknown>>)) delete city.ritualCooldownUntilTurn
    for (const legion of Object.values(raw.legions as Record<string, Record<string, unknown>>)) {
      delete legion.pathIndex
      delete legion.stance
    }
    const result = deserializeSave(JSON.stringify(parsed))
    expect(result.ok).toBe(true)
    const loaded = result.state as GameState
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION)
    expect(loaded.factions[loaded.playerId].politics).toBeDefined()
    expect(Object.values(loaded.characters).every((character) => !!character.clique)).toBe(true)
    expect(loaded.ritual.ascension).toBeDefined()
    expect(loaded.ritual.lastSacrificeTurn).toBe(0)
    expect(loaded.aiIntel).toBeDefined()
    expect(loaded.stats.coupsSurvived).toBe(0)
  })
})
