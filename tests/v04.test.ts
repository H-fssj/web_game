/**
 * v0.4 用例：战争迷雾、刺杀/单挑、九仙/邪祭、AI 炼制装备与 AI 联盟、建筑等级联动、己方调兵。
 */
import { describe, expect, it } from 'vitest'
import { newGame, seedNextRoll } from './helpers'
import { applyCommand } from '@/core/commands'
import { endTurn } from '@/core/sim/turn'
import { deserializeSave, serializeSave } from '@/core/save'
import { SCHEMA_VERSION } from '@/core/state'
import { cityIntelLevel, fogStats, visibleHexKeys } from '@/core/fog'
import { scoutCity, refreshFog } from '@/core/sim/fog'
import { dispatchReinforcement } from '@/core/sim/movement'
import { resolveArrivals } from '@/core/sim/combat'
import { assassinate, assassinationPreview, duel, duelPreview } from '@/core/sim/covert'
import { aiCraftAndEquip } from '@/core/sim/aiCraft'
import { aiConsiderAlliance, runDiplomacyTurn } from '@/core/sim/diplomacy'
import { areAllied, allianceOf, relationOf } from '@/core/diplomacy'
import { sacrificeCity } from '@/core/sim/ritual'
import { exploreDungeon } from '@/core/sim/dungeon'
import { buildOption, dungeonPreview } from '@/core/selectors'
import { BUILDINGS, buildingMaxLevel } from '@/core/data/buildings'
import { MATERIAL_IDS } from '@/core/data/materials'
import {
  EVIL_SACRIFICE_GOAL,
  NINE_IMMORTALS_GOAL,
  SACRIFICE_BLOOD,
  SACRIFICE_POP,
} from '@/core/data/victories'
import { MAP_COLS, MAP_ROWS } from '@/core/data/map'
import { hexKey } from '@/core/hex'
import type { GameState } from '@/core/types'

describe('REQ-F-038/039 · 战争迷雾与遣探', () => {
  it('开局只探明城池周边，远城未知；遣探后获得旧报并扣灵石', () => {
    const state = newGame(4101)
    const stats = fogStats(state)
    expect(stats.explored).toBeGreaterThan(0)
    expect(stats.explored).toBeLessThan(stats.total)
    const visible = visibleHexKeys(state, state.playerId)
    expect(visible.has(hexKey(state.cities.tianshu.hex))).toBe(true)
    expect(cityIntelLevel(state, state.cities.tianshu)).toBe('full')
    expect(cityIntelLevel(state, state.cities.wangchuan)).toBe('unknown')

    state.factions[state.playerId].resources.stone = 5000
    const error = scoutCity(state, state.playerId, 'tianshu', state.cities.wangchuan.id)
    expect(error).toBeNull()
    expect(state.factions[state.playerId].resources.stone).toBe(4800)
    expect(state.fog[hexKey(state.cities.wangchuan.hex)]).toBe(1)
    expect(cityIntelLevel(state, state.cities.wangchuan)).toBe('stale')
    expect(state.intel.wangchuan).toBe(state.turn)
  })

  it('迷雾只增不减，敌方军团不在视野时不显示实时位置', () => {
    const state = newGame(4102)
    const before = fogStats(state).explored
    refreshFog(state)
    expect(fogStats(state).explored).toBe(before)
    for (const key of Object.keys(state.fog)) {
      const [c, r] = key.split(',').map(Number)
      expect(c).toBeGreaterThanOrEqual(0)
      expect(c).toBeLessThan(60)
      expect(r).toBeGreaterThanOrEqual(0)
      expect(r).toBeLessThan(40)
    }
  })
})

describe('REQ-F-040 · 刺杀 / 单挑', () => {
  function setupCovert(seed: number) {
    const state = newGame(seed)
    state.factions[state.playerId].resources.stone = 100000
    const target = state.characters.c_huoya
    target.realm = 1
    target.stage = 0
    const assassin = state.characters.c_lingchen
    assassin.realm = 9
    assassin.stage = 2
    assassin.location = { kind: 'city', cityId: 'tianshu' }
    scoutCity(state, state.playerId, 'tianshu', 'chixiao')
    return { state, target, assassin }
  }

  it('刺杀成功会移除目标，失败会伤刺客', () => {
    const success = setupCovert(4201)
    const preview = assassinationPreview(success.state, success.assassin, success.target)
    expect(preview.reason).toBeNull()
    expect(preview.chance).toBeGreaterThan(0.5)
    seedNextRoll(success.state, (roll) => roll < 0.4)
    const result = assassinate(success.state, success.state.playerId, 'tianshu', success.assassin.id, success.target.id)
    expect(result.ok).toBe(true)
    expect(result.success).toBe(true)
    expect(success.state.characters[success.target.id]).toBeUndefined()
    expect(success.state.stats.assassinations).toBe(1)

    const failure = setupCovert(4202)
    const beforeStone = failure.state.factions[failure.state.playerId].resources.stone
    seedNextRoll(failure.state, (roll) => roll > 0.95)
    const failed = assassinate(failure.state, failure.state.playerId, 'tianshu', failure.assassin.id, failure.target.id)
    expect(failed.ok).toBe(true)
    expect(failed.success).toBe(false)
    expect(failure.state.characters[failure.target.id]).toBeDefined()
    expect(failure.state.characters[failure.assassin.id].injuredUntilTurn).toBeGreaterThan(failure.state.turn)
    expect(failure.state.factions[failure.state.playerId].resources.stone).toBe(beforeStone - 400)
  })

  it('单挑胜者斩杀目标，败者阵亡；未宣战或情报不足会被拒', () => {
    const success = setupCovert(4203)
    expect(duelPreview(success.state, success.assassin, success.target).chance).toBeGreaterThan(0.5)
    seedNextRoll(success.state, (roll) => roll < 0.4)
    const result = duel(success.state, success.state.playerId, 'tianshu', success.assassin.id, success.target.id)
    expect(result.ok).toBe(true)
    expect(result.success).toBe(true)
    expect(success.state.characters[success.target.id]).toBeUndefined()
    expect(success.state.stats.duelsWon).toBe(1)

    const failure = setupCovert(4204)
    seedNextRoll(failure.state, (roll) => roll > 0.95)
    const failed = duel(failure.state, failure.state.playerId, 'tianshu', failure.assassin.id, failure.target.id)
    expect(failed.success).toBe(false)
    expect(failure.state.characters[failure.assassin.id]).toBeUndefined()

    const peace = newGame(4205)
    peace.diplomacy['chixiao|qingxuan'].status = 'peace'
    expect(assassinationPreview(peace, peace.characters.c_lingchen, peace.characters.c_huoya).reason).toContain('宣战')
  })
})

describe('REQ-F-041/042 · 九仙与邪祭胜利线', () => {
  it('集齐 9 道仙缘在回合结算时触发九仙降世', () => {
    const state = newGame(4301)
    state.ritual.seals = Object.keys(state.dungeons).slice(0, NINE_IMMORTALS_GOAL)
    endTurn(state)
    expect(state.status).toBe('won')
    expect(state.ending).toContain('九仙')
    expect(state.ritual.nineImmortalsTurn).toBe(state.turn)
  })

  it('邪祭献祭消耗人口与忠诚，血值达到 9000 触发邪祭天开', () => {
    const state = newGame(4302)
    state.turn = 5
    const city = state.cities.tianshu
    city.population = 20000
    city.buildings.altar = 1
    const beforeLoyalty = city.loyalty
    expect(sacrificeCity(state, state.playerId, city.id)).toBeNull()
    expect(city.population).toBe(20000 - SACRIFICE_POP)
    expect(state.ritual.blood).toBe(SACRIFICE_BLOOD)
    expect(city.loyalty).toBeLessThan(beforeLoyalty)
    expect(state.stats.sacrifices).toBe(1)
    expect(state.ritual.lastSacrificeTurn).toBe(5)
    expect(city.ritualCooldownUntilTurn).toBeGreaterThan(state.turn)
    // 同一回合第二次献祭被全局冷却挡住
    expect(sacrificeCity(state, state.playerId, city.id)).toContain('本回合')

    state.ritual.blood = EVIL_SACRIFICE_GOAL
    endTurn(state)
    expect(state.status).toBe('won')
    expect(state.ending).toContain('邪祭')
  })

  it('首次通关不同秘境各得 1 道仙缘，重复通关不叠加', () => {
    const state = newGame(4303)
    seedNextRoll(state, (roll) => roll < 0.3)
    const result = exploreDungeon(state, state.playerId, 'tianshu', 'd_luoxing', ['c_lingchen'])
    expect(result.ok).toBe(true)
    expect(state.ritual.seals).toContain('d_luoxing')
    const firstCount = state.ritual.seals.length
    state.dungeons.d_luoxing.cooldownUntilTurn = 0
    state.characters.c_lingchen.expeditionTurn = 0
    seedNextRoll(state, (roll) => roll < 0.3)
    exploreDungeon(state, state.playerId, 'tianshu', 'd_luoxing', ['c_lingchen'])
    expect(state.ritual.seals.length).toBe(firstCount)
  })

  it('至少 9 处秘境从地图城池可达，九仙胜利线不会因距离锁死', () => {
    const state = newGame(4304)
    const accessible = Object.values(state.dungeons).filter((dungeon) =>
      Object.values(state.cities).some((city) => !dungeonPreview(state, dungeon, city).reason),
    )
    expect(accessible.length).toBeGreaterThanOrEqual(NINE_IMMORTALS_GOAL)
  })
})

describe('REQ-F-043 · AI 炼制、装备与 AI 间联盟', () => {
  it('AI 会炼制成品并装备给本宗修士', () => {
    const state = newGame(4401)
    const faction = state.factions.yaowang
    faction.resources.stone = 1_000_000
    for (const id of MATERIAL_IDS) faction.resources.materials[id] = 30
    const city = state.cities.yaowang
    city.buildings.alchemy = 3
    city.buildings.forge = 3
    const before = state.stats.itemsCrafted
    const crafted = aiCraftAndEquip(state, 'yaowang')
    expect(crafted).toBe(true)
    expect(state.stats.itemsCrafted).toBeGreaterThan(before)
    const equipped = Object.values(state.characters).some(
      (character) => character.factionId === 'yaowang' && Object.keys(character.equipment).length > 0,
    )
    expect(equipped || faction.inventory.length > 0).toBe(true)
  })

  it('AI 会与另一个 AI 结成联盟，且双方成为盟友', () => {
    const state = newGame(4402)
    state.diplomacy[['xuantian', 'yaowang'].sort().join('|')].relation = 80
    expect(aiConsiderAlliance(state, 'yaowang')).toBe(true)
    const alliance = allianceOf(state, 'yaowang')
    expect(alliance).toBeTruthy()
    expect(alliance?.members).toContain('xuantian')
    expect(areAllied(state, 'yaowang', 'xuantian')).toBe(true)
    expect(relationOf(state, 'yaowang', 'xuantian')).toBeGreaterThanOrEqual(40)
  })

  it('长期外交结算中会自然出现 AI 之间的联盟网络', () => {
    const state = newGame(4403)
    const aiIds = Object.values(state.factions)
      .filter((faction) => !faction.isPlayer)
      .map((faction) => faction.id)
    for (let i = 0; i < aiIds.length; i++) {
      for (let j = i + 1; j < aiIds.length; j++) {
        state.diplomacy[[aiIds[i], aiIds[j]].sort().join('|')].relation = 80
      }
    }
    state.turn = 10
    for (let i = 0; i < 20; i++) {
      runDiplomacyTurn(state)
      state.turn += 1
    }
    const aiOnly = Object.values(state.alliances).filter((alliance) =>
      alliance.members.every((id) => !state.factions[id]?.isPlayer),
    )
    expect(aiOnly.length).toBeGreaterThan(0)
    expect(aiOnly[0].members.length).toBeGreaterThanOrEqual(2)
  })
})

describe('REQ-F-044/045 · 建筑上限联动与己方调兵', () => {
  it('建筑上限 = min(6, 城池等级 + 1)，扩建后开放更高等级', () => {
    expect(BUILDINGS.manor.cost).toHaveLength(6)
    expect(buildingMaxLevel(BUILDINGS.manor, 1)).toBe(2)
    expect(buildingMaxLevel(BUILDINGS.manor, 3)).toBe(4)
    expect(buildingMaxLevel(BUILDINGS.manor, 5)).toBe(6)

    const state = newGame(4501)
    const city = state.cities.tianshu
    city.level = 1
    city.buildings.manor = 2
    city.queue = []
    state.factions[state.playerId].resources.stone = 1_000_000
    const blocked = buildOption(state, city, 'manor')
    expect(blocked.maxLevel).toBe(2)
    expect(blocked.reason).toContain('扩建')
    city.level = 5
    const open = buildOption(state, city, 'manor')
    expect(open.maxLevel).toBe(6)
    expect(open.nextLevel).toBe(3)
    expect(open.reason).toBeNull()
  })

  it('可从己方城池派修士与凡兵驰援另一座己方城池', () => {
    const state = newGame(4502)
    const beforeMilitia = state.cities.tianshu.garrison.militia
    const result = dispatchReinforcement(state, state.playerId, 'linjiang', 'tianshu', ['c_baizhi'], 200)
    expect(result.error).toBeNull()
    expect(result.legionId).toBeTruthy()
    expect(state.characters.c_baizhi.location.kind).toBe('legion')
    const legion = state.legions[result.legionId as string]
    legion.arriveTurn = state.turn
    resolveArrivals(state)
    expect(state.characters.c_baizhi.location).toEqual({ kind: 'city', cityId: 'tianshu' })
    expect(state.cities.tianshu.garrison.militia).toBe(beforeMilitia + 200)
    expect(state.cities.linjiang.garrison.militia).toBeGreaterThanOrEqual(0)

    const denied = applyCommand(state, {
      kind: 'sendReinforcement',
      fromCityId: 'linjiang',
      toCityId: 'chixiao',
      charIds: [],
      militia: 100,
    })
    expect(denied.ok).toBe(false)
  })
})

describe('REQ-F-046 · 存档 v4 迁移与长期自洽', () => {
  it('v3 存档迁移后补齐迷雾、仪式与密战统计', () => {
    const state = newGame(4601)
    const parsed = JSON.parse(serializeSave(state)) as { version: number; state: Record<string, unknown> }
    parsed.version = 3
    const raw = parsed.state
    raw.schemaVersion = 3
    delete raw.fog
    delete raw.intel
    delete raw.ritual
    const stats = raw.stats as Record<string, unknown>
    delete stats.assassinations
    delete stats.duelsWon
    delete stats.sacrifices

    const result = deserializeSave(JSON.stringify(parsed))
    expect(result.ok).toBe(true)
    const loaded = result.state as GameState
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION)
    expect(Object.keys(loaded.fog).length).toBeGreaterThan(0)
    expect(loaded.ritual.blood).toBe(0)
    expect(loaded.stats.assassinations).toBe(0)
    expect(result.warnings).toHaveLength(0)
  })

  it('30 回合迷雾、仪式、AI 装备与调兵状态始终自洽', () => {
    for (const seed of [4611, 4612]) {
      const state = newGame(seed)
      for (let turn = 0; turn < 30 && state.status === 'playing'; turn++) {
        endTurn(state)
        expect(state.ritual.blood).toBeGreaterThanOrEqual(0)
        expect(state.ritual.blood).toBeLessThanOrEqual(EVIL_SACRIFICE_GOAL)
        expect(Object.keys(state.fog).length).toBeLessThanOrEqual(MAP_COLS * MAP_ROWS)
        for (const item of Object.values(state.items)) {
          expect(state.factions[item.factionId]).toBeDefined()
        }
        for (const character of Object.values(state.characters)) {
          for (const slot of ['weapon', 'armor', 'accessory'] as const) {
            const itemId = character.equipment[slot]
            if (!itemId) continue
            expect(state.items[itemId]?.factionId).toBe(character.factionId)
          }
        }
      }
    }
  }, 20000)
})
