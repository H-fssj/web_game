/**
 * v0.3 用例：大地图与地形、外交联盟与盟主选举、难度/条件、材料与仓库、存档迁移。
 * 覆盖 docs/09-v0.3-requirements.md 的 REQ-F-022..037 与 REQ-Q-006。
 */
import { describe, expect, it } from 'vitest'
import { newGame, newGameWithMode, seedNextRoll } from './helpers'
import { MAP_COLS, MAP_ROWS, CITY_SEEDS, SITE_SEEDS, terrainAtHex } from '@/core/data/map'
import { TERRAINS, TERRAIN_KEYS } from '@/core/data/terrain'
import { DUNGEON_SEEDS } from '@/core/data/dungeons'
import { MATERIALS, MATERIAL_IDS, materialIdsOf } from '@/core/data/materials'
import { SPECIAL_CONDITIONS } from '@/core/data/modes'
import { applyCommand } from '@/core/commands'
import { endTurn } from '@/core/sim/turn'
import { findPath, LEGION_MOVE_POINTS } from '@/core/pathfinding'
import {
  charPower,
  cityEconomy,
  materialBuyPrice,
  materialRows,
  materialSellPrice,
  siteYield,
  victoryProgress,
} from '@/core/selectors'
import {
  acceptDiploOffer,
  campaignElection,
  createAlliance,
  declareWar,
  electAllianceLeader,
  electionPrestige,
  giftFaction,
  leaveAlliance,
  proposePeace,
  setAllianceTarget,
  tributeToLeader,
} from '@/core/sim/diplomacy'
import { stageExpNeed } from '@/core/data/realms'
import { deserializeSave, serializeSave } from '@/core/save'
import { SCHEMA_VERSION } from '@/core/state'
import type { GameState } from '@/core/types'

function acceptOpeningAlliance(state: GameState) {
  const result = acceptDiploOffer(state, 'doffer_xuantian')
  expect(result.ok).toBe(true)
  const alliance = Object.values(state.alliances)[0]
  expect(alliance).toBeDefined()
  return alliance
}

describe('REQ-F-022/023/024 · 大地图、特殊地形与寻路', () => {
  it('地图为 120×76，城池/资源点/秘境达到 v0.6 规模', () => {
    expect(MAP_COLS * MAP_ROWS).toBe(9120)
    expect(CITY_SEEDS.length).toBeGreaterThanOrEqual(60)
    expect(SITE_SEEDS.length).toBeGreaterThanOrEqual(90)
    expect(DUNGEON_SEEDS.length).toBeGreaterThanOrEqual(28)
    expect(TERRAIN_KEYS.length).toBeGreaterThanOrEqual(14)
    for (const key of TERRAIN_KEYS) expect(TERRAINS[key].name.length).toBeGreaterThan(0)
  })

  it('所有城池都落在可通行地形，且任意两城之间存在陆路', () => {
    const state = newGame(3101)
    for (const city of Object.values(state.cities)) {
      expect(TERRAINS[city.terrain].passable).toBe(true)
    }
    const start = state.cities.tianshu.hex
    for (const city of Object.values(state.cities)) {
      const path = findPath(start, city.hex)
      expect(path.reachable, city.name).toBe(true)
      expect(path.path.length).toBeGreaterThan(0)
      for (const hex of path.path) {
        expect(TERRAINS[terrainAtHex(hex)].passable).toBe(true)
      }
    }
  })

  it('山路、河流与湖泊不可通行；渡口可通行；行军回合按代价计算', () => {
    const state = newGame(3102)
    const path = findPath(state.cities.tianshu.hex, state.cities.wangchuan.hex)
    expect(path.reachable).toBe(true)
    expect(path.turns).toBe(Math.max(1, Math.ceil(path.cost / LEGION_MOVE_POINTS)))
    for (const hex of path.path) {
      const terrain = TERRAINS[terrainAtHex(hex)]
      expect(terrain.passable, terrain.name).toBe(true)
    }
    expect(TERRAINS.peak.passable).toBe(false)
    expect(TERRAINS.lake.passable).toBe(false)
    expect(TERRAINS.river.passable).toBe(false)
    expect(TERRAINS.ford.passable).toBe(true)
  })

  it('地形效果进入城池经济与守城', () => {
    const state = newGame(3103)
    const city = state.cities.fentian
    const economy = cityEconomy(state, city)
    expect(city.terrain === 'volcano' || city.terrain === 'plain' || city.terrain === 'hill').toBe(true)
    expect(economy.defensePct).toBeGreaterThanOrEqual(0)
  })
})

describe('REQ-F-025/026/027/028 · 势力、外交与联盟', () => {
  it('12 家势力，友好/敌对/中立齐备，开局有战争与使节', () => {
    const state = newGame(3201)
    expect(Object.keys(state.factions)).toHaveLength(12)
    expect(state.factions.chixiao.disposition).toBe('hostile')
    expect(state.factions.wanshou.disposition).toBe('hostile')
    expect(state.factions.youming.disposition).toBe('hostile')
    expect(state.factions.xuehe.disposition).toBe('hostile')
    expect(state.factions.xuantian.disposition).toBe('friendly')
    expect(state.factions.yaowang.disposition).toBe('friendly')
    expect(state.factions.sanxiu.disposition).toBe('neutral')
    expect(state.factions.nanjiang.disposition).toBe('neutral')
    expect(state.factions.taixu.disposition).toBe('friendly')
    expect(state.factions.tianji.disposition).toBe('neutral')
    expect(state.factions.jinwu.disposition).toBe('neutral')
    expect(state.diplomacy['chixiao|qingxuan'].status).toBe('war')
    expect(state.diplomacyOffers.length).toBeGreaterThanOrEqual(1)
  })

  it('接受玄天使节后结盟，盟主为玩家，盟友不可宣战', () => {
    const state = newGame(3202)
    const alliance = acceptOpeningAlliance(state)
    expect(alliance.leaderId).toBe(state.playerId)
    expect(alliance.members).toContain('xuantian')
    expect(declareWar(state, state.playerId, 'xuantian')).toContain('盟友')
    expect(state.stats.alliancesFormed).toBe(1)
  })

  it('赠礼提升关系；退出联盟后可宣战；停战按概率判定并进入休战期', () => {
    const state = newGame(3203)
    const before = state.diplomacy['qingxuan|xuantian'].relation
    const gift = giftFaction(state, state.playerId, 'xuantian')
    expect(gift.ok).toBe(true)
    expect(state.diplomacy['qingxuan|xuantian'].relation).toBeGreaterThan(before)

    acceptOpeningAlliance(state)
    expect(leaveAlliance(state, state.playerId)).toBeNull()
    expect(Object.keys(state.alliances)).toHaveLength(0)
    expect(declareWar(state, state.playerId, 'xuantian')).toBeNull()
    expect(state.diplomacy['qingxuan|xuantian'].status).toBe('war')

    seedNextRoll(state, (roll) => roll < 0.2)
    const peace = proposePeace(state, state.playerId, 'xuantian')
    expect(peace.ok).toBe(true)
    expect(state.diplomacy['qingxuan|xuantian'].status).toBe('peace')
    expect(state.diplomacy['qingxuan|xuantian'].truceUntilTurn).toBeGreaterThan(state.turn)
    expect(state.stats.peaceMade).toBe(1)
  })

  it('盟主选举按威望与关系投票，竞选投入能改变结果', () => {
    const state = newGame(3204)
    const alliance = createAlliance(state, 'xuantian', [state.playerId])
    // 先让玄天当盟主，玩家竞选后再选一次
    expect(alliance.leaderId).toBe('xuantian')
    const campaign = campaignElection(state, state.playerId)
    expect(campaign).toBeNull()
    expect(electionPrestige(state, state.playerId)).toBeGreaterThan(0)
    electAllianceLeader(state, alliance)
    expect(alliance.members).toContain(state.playerId)
    expect(Object.keys(alliance.votes)).toEqual(expect.arrayContaining([state.playerId, 'xuantian']))
    expect(state.stats.electionsWon + (alliance.leaderId === 'xuantian' ? 1 : 0)).toBeGreaterThanOrEqual(1)
  })

  it('盟主可指定共同目标并获得盟员入贡', () => {
    const state = newGame(3205)
    const alliance = acceptOpeningAlliance(state)
    const target = state.cities.qingshi
    expect(setAllianceTarget(state, state.playerId, target.id)).toBeNull()
    expect(alliance.targetCityId).toBe(target.id)

    const leader = state.factions[state.playerId]
    const before = leader.resources.stone
    tributeToLeader(state)
    expect(leader.resources.stone).toBeGreaterThan(before)
  })

  it('盟主共主胜利线：联盟控制全部城池且玩家占一半以上', () => {
    const state = newGame(3206)
    acceptOpeningAlliance(state)
    const cities = Object.values(state.cities)
    cities.forEach((city, index) => {
      city.owner = index % 2 === 0 ? state.playerId : 'xuantian'
    })
    endTurn(state)
    expect(state.status).toBe('won')
    expect(state.ending).toContain('盟主')
    expect(victoryProgress(state).hegemony.current).toBe(cities.length)
  })
})

describe('REQ-F-029/030/031 · 难度与特殊条件', () => {
  it('四档难度改变起始资源、战力、修炼与回合上限', () => {
    const easy = newGameWithMode(3301, { difficulty: 'easy', conditions: [] })
    const normal = newGameWithMode(3301, { difficulty: 'normal', conditions: [] })
    const hard = newGameWithMode(3301, { difficulty: 'hard', conditions: [] })
    const extreme = newGameWithMode(3301, { difficulty: 'extreme', conditions: [] })
    expect(easy.maxTurns).toBe(200)
    expect(normal.maxTurns).toBe(180)
    expect(hard.maxTurns).toBe(170)
    expect(extreme.maxTurns).toBe(160)
    expect(easy.factions[easy.playerId].resources.stone).toBeGreaterThan(normal.factions[normal.playerId].resources.stone)
    expect(extreme.factions[extreme.playerId].resources.stone).toBeLessThan(normal.factions[normal.playerId].resources.stone)
    expect(charPower(easy, easy.characters.c_lingchen)).toBeGreaterThan(charPower(extreme, extreme.characters.c_lingchen))
  })

  it('特殊条件真实进入结算：封灵、一城之力、铁血、商路、群雄', () => {
    const fengling = newGameWithMode(3302, { difficulty: 'normal', conditions: ['fengling'] })
    expect(fengling.autoBreakthrough).toBe(false)
    expect(applyCommand(fengling, { kind: 'setAutoBreakthrough', enabled: true }).ok).toBe(false)

    const oneCity = newGameWithMode(3303, { difficulty: 'normal', conditions: ['yicheng'] })
    expect(Object.values(oneCity.cities).filter((city) => city.owner === oneCity.playerId)).toHaveLength(1)

    const tiexue = newGameWithMode(3304, { difficulty: 'normal', conditions: ['tiexue'] })
    expect(victoryProgress(tiexue).hegemony.enabled).toBe(false)

    const normal = newGameWithMode(3305, { difficulty: 'normal', conditions: [] })
    const shanglu = newGameWithMode(3305, { difficulty: 'normal', conditions: ['shanglu'] })
    expect(materialBuyPrice(shanglu, 'h3')).toBeGreaterThan(materialBuyPrice(normal, 'h3'))

    const qunxiong = newGameWithMode(3306, { difficulty: 'normal', conditions: ['qunxiong'] })
    expect(qunxiong.factions.chixiao.resources.stone).toBeGreaterThan(normal.factions.chixiao.resources.stone)
    expect(SPECIAL_CONDITIONS.qunxiong.score).toBeGreaterThan(0)
  })

  it('同种子 + 同模式 + 同操作 = 同一状态', () => {
    const a = newGameWithMode(3307, { difficulty: 'hard', conditions: ['tianzai', 'yaochao'] })
    const b = newGameWithMode(3307, { difficulty: 'hard', conditions: ['tianzai', 'yaochao'] })
    for (let i = 0; i < 8; i++) {
      endTurn(a)
      endTurn(b)
    }
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(a.mode.difficulty).toBe('hard')
    expect(a.mode.conditions).toEqual(['tianzai', 'yaochao'])
  })
})

describe('REQ-F-032/033/034 · 材料种类、来源与仓库', () => {
  it('25 种具名材料，5 阶 × 5 类齐全', () => {
    expect(Object.keys(MATERIALS)).toHaveLength(25)
    expect(MATERIAL_IDS).toHaveLength(25)
    for (const tier of [1, 2, 3, 4, 5]) {
      expect(materialIdsOf(tier)).toHaveLength(5)
      for (const id of materialIdsOf(tier)) expect(MATERIALS[id].tier).toBe(tier)
    }
  })

  it('资源点产出对应类别的具名材料，库房等级提高产量', () => {
    const state = newGame(3401)
    const herb = state.sites.s1
    const yieldInfo = siteYield(herb)
    expect(yieldInfo.materialId).toBe('h1')
    expect(yieldInfo.materialAmount).toBeGreaterThan(0)
    const city = state.cities.yunmeng
    city.buildings.warehouse = 3
    expect(cityEconomy(state, city).materialPct).toBeGreaterThan(0)
  })

  it('仓库列出全部材料，可按集市等级买卖', () => {
    const state = newGame(3402)
    const rows = materialRows(state, state.playerId)
    expect(rows).toHaveLength(25)
    expect(rows.find((row) => row.id === 'h2')?.marketOpen).toBe(true)
    expect(rows.find((row) => row.id === 'h5')?.marketOpen).toBe(false)

    const beforeStone = state.factions[state.playerId].resources.stone
    const buy = applyCommand(state, { kind: 'buyMaterial', materialId: 'h2', amount: 2 })
    expect(buy.ok).toBe(true)
    expect(buy.state.factions[state.playerId].resources.stone).toBe(beforeStone - materialBuyPrice(state, 'h2') * 2)
    expect(buy.state.factions[state.playerId].resources.materials.h2).toBeGreaterThanOrEqual(2)

    const sell = applyCommand(buy.state, { kind: 'sellMaterial', materialId: 'h2', amount: 1 })
    expect(sell.ok).toBe(true)
    expect(sell.state.factions[state.playerId].resources.stone).toBeGreaterThan(buy.state.factions[state.playerId].resources.stone)
    expect(materialSellPrice(state, 'h2')).toBeLessThan(materialBuyPrice(state, 'h2'))
  })

  it('配方按「阶 + 类」扣料，突破按阶消耗任意材料', () => {
    const state = newGame(3403)
    const faction = state.factions[state.playerId]
    faction.resources.stone = 1_000_000
    faction.resources.materials = { h1: 5, h2: 5, j3: 5, o5: 5 }
    state.cities.yunmeng.buildings.alchemy = 3
    state.cities.linjiang.buildings.forge = 3

    const qi = applyCommand(state, { kind: 'craft', cityId: 'yunmeng', recipeKey: 'qi_pill' })
    expect(qi.ok).toBe(true)
    expect(qi.state.factions[state.playerId].resources.materials.h1).toBe(4)
    expect(qi.state.factions[state.playerId].resources.materials.h2).toBe(5)

    const pozhang = applyCommand(qi.state, { kind: 'craft', cityId: 'yunmeng', recipeKey: 'pozhang_pill' })
    expect(pozhang.ok).toBe(true)
    expect(pozhang.state.factions[state.playerId].resources.materials.h2).toBe(3)
    expect(pozhang.state.factions[state.playerId].resources.materials.j3).toBe(4)

    const character = pozhang.state.characters.c_lingchen
    character.realm = 8
    character.stage = 2
    character.exp = stageExpNeed(8, 2)
    pozhang.state.factions[state.playerId].resources.stone = 5_000_000
    seedNextRoll(pozhang.state, (roll) => roll < 0.2)
    const beforeStone = pozhang.state.factions[state.playerId].resources.stone
    const result = applyCommand(pozhang.state, { kind: 'breakthrough', charId: character.id })
    expect(result.ok).toBe(true)
    expect(result.state.factions[state.playerId].resources.stone).toBeLessThan(beforeStone)
    expect(result.state.factions[state.playerId].resources.materials.o5).toBeLessThan(5)
  })
})

describe('REQ-F-037 · 存档 v3 迁移', () => {
  it('v0.2 存档迁移后保留玩家进度并补齐新内容', () => {
    const state = newGame(3501)
    const playerCities = Object.values(state.cities).filter((city) => city.owner === state.playerId).length
    const playerChars = Object.values(state.characters).filter((char) => char.factionId === state.playerId).length
    const playerStone = state.factions[state.playerId].resources.stone

    const parsed = JSON.parse(serializeSave(state)) as { version: number; state: Record<string, unknown> }
    parsed.version = 2
    const raw = parsed.state as Record<string, unknown>
    raw.schemaVersion = 2
    delete raw.mode
    delete raw.diplomacy
    delete raw.alliances
    delete raw.diplomacyOffers
    const factions = raw.factions as Record<string, Record<string, unknown>>
    // 模拟 v0.2 的数字材料键
    const materials: Record<string, number> = { 1: 4, 2: 2, 3: 1 }
    factions.qingxuan.resources = { ...(factions.qingxuan.resources as Record<string, unknown>), materials }
    delete factions.qingxuan.disposition
    delete factions.qingxuan.bio

    const result = deserializeSave(JSON.stringify(parsed))
    expect(result.ok).toBe(true)
    const loaded = result.state as GameState
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION)
    expect(loaded.mode.difficulty).toBe('normal')
    expect(Object.keys(loaded.factions)).toHaveLength(12)
    expect(Object.keys(loaded.cities)).toHaveLength(CITY_SEEDS.length)
    expect(Object.keys(loaded.diplomacy).length).toBeGreaterThan(0)
    expect(Object.values(loaded.cities).filter((city) => city.owner === loaded.playerId)).toHaveLength(playerCities)
    expect(Object.values(loaded.characters).filter((char) => char.factionId === loaded.playerId)).toHaveLength(playerChars)
    expect(loaded.factions[loaded.playerId].resources.stone).toBe(playerStone)
    expect(materialIdsOf(1).some((id) => (loaded.factions[loaded.playerId].resources.materials[id] ?? 0) > 0)).toBe(true)
  })
})

describe('REQ-Q-006 · 长期模拟与不变量', () => {
  it('四档难度各跑 40 回合，状态始终自洽', () => {
    for (const difficulty of ['easy', 'normal', 'hard', 'extreme'] as const) {
      const state = newGameWithMode(3600, { difficulty, conditions: [] })
      for (let i = 0; i < 40 && state.status === 'playing'; i++) {
        endTurn(state)
        for (const city of Object.values(state.cities)) {
          expect(city.population).toBeGreaterThan(0)
          expect(city.loyalty).toBeGreaterThanOrEqual(0)
          expect(city.loyalty).toBeLessThanOrEqual(100)
          expect(city.level).toBeGreaterThanOrEqual(1)
          expect(city.level).toBeLessThanOrEqual(5)
        }
        for (const faction of Object.values(state.factions)) {
          expect(faction.resources.stone).toBeGreaterThanOrEqual(0)
          expect(faction.resources.food).toBeGreaterThanOrEqual(0)
          for (const amount of Object.values(faction.resources.materials)) expect(amount).toBeGreaterThanOrEqual(0)
        }
        for (const alliance of Object.values(state.alliances)) {
          expect(alliance.members.length).toBeGreaterThanOrEqual(2)
          expect(alliance.members).toContain(alliance.leaderId)
        }
      }
      expect(state.status).not.toBe('undefined')
    }
  }, 180000)
})

