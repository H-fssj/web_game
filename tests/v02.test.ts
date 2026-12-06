/**
 * v0.2 用例：城池扩建、自动/手动突破、一键突破、秘境、九境、炼丹炼器、穿戴、材料交易、存档迁移。
 * 覆盖 docs/08-v0.2-需求与验收.md §1 的 REQ-F-013..021 与 REQ-Q-005。
 */
import { describe, expect, it } from 'vitest'
import { newGame, seedNextRoll } from './helpers'
import { applyCommand } from '@/core/commands'
import { createCharacter, SCHEMA_VERSION } from '@/core/state'
import { endTurn } from '@/core/sim/turn'
import { advanceCityUpgrades } from '@/core/sim/cityUpgrade'
import { autoBreakthrough, bulkBreakthrough } from '@/core/sim/cultivation'
import { exploreDungeon } from '@/core/sim/dungeon'
import { buyMaterial } from '@/core/sim/crafting'
import { materialIdsOf, tierTotals } from '@/core/data/materials'
import { AUTO_BREAKTHROUGH_MIN_CHANCE, REALMS, stageExpNeed } from '@/core/data/realms'
import { CITY_LEVELS } from '@/core/data/cityLevels'
import { DUNGEON_SEEDS } from '@/core/data/dungeons'
import { breakthroughPreview, charPower, cityEconomy, cityUpgradeOption, marketLevel } from '@/core/selectors'
import { deserializeSave, serializeSave } from '@/core/save'
import type { ComprehensionKey, GameState, Item, RealmTier, RootKey, TraitKey } from '@/core/types'

function fillMaterials(state: GameState, amounts: Record<number, number>): void {
  const resources = state.factions[state.playerId].resources
  for (const [tier, amount] of Object.entries(amounts)) {
    for (const id of materialIdsOf(Number(tier))) resources.materials[id] = amount
  }
}

function addReadyCharacter(
  state: GameState,
  realm: RealmTier,
  opts: { root?: RootKey; comprehension?: ComprehensionKey; traits?: TraitKey[] } = {},
) {
  const character = createCharacter(state, {
    cityId: 'linjiang',
    factionId: state.playerId,
    realm,
    stage: 2,
    root: opts.root,
    comprehension: opts.comprehension,
    traits: opts.traits,
  })
  character.exp = stageExpNeed(character.realm, character.stage)
  return character
}

describe('REQ-F-017 · 九境与渡劫', () => {
  it('境界表开放到渡劫圆满', () => {
    expect(REALMS[9].name).toBe('渡劫')
    const state = newGame(7001)
    const top = state.characters.c_lingchen
    top.realm = 9
    top.stage = 2
    top.exp = stageExpNeed(9, 2)
    const preview = breakthroughPreview(state, top)
    expect(preview.noTarget).toBe(true)
    expect(preview.blocked).toContain('渡劫圆满')
  })

  it('大乘后期可渡劫进入渡劫初期，并消耗 3 份 5 阶材料', () => {
    const state = newGame(7002)
    const character = state.characters.c_lingchen
    character.realm = 8
    character.stage = 2
    character.exp = stageExpNeed(8, 2)
    const faction = state.factions[state.playerId]
    faction.resources.stone = 1_000_000
    fillMaterials(state, { 5: 10 })
    const preview = breakthroughPreview(state, character)
    expect(preview.targetLabel).toBe('渡劫初期')
    expect(preview.tribulation).toBe(true)
    expect(preview.materialCount).toBe(3)
    expect(preview.chance).toBeGreaterThan(0.2)

    seedNextRoll(state, (roll) => roll < 0.4)
    const result = applyCommand(state, { kind: 'breakthrough', charId: character.id })
    expect(result.ok).toBe(true)
    const after = result.state.characters[character.id]
    expect(after.realm).toBe(9)
    expect(after.stage).toBe(0)
    expect(tierTotals(result.state.factions[state.playerId].resources.materials)[5]).toBe(47)
  })
})

describe('REQ-F-014/015 · 自动与一键突破', () => {
  it('成功率 ≥20% 自动突破，<20% 保持待手动', () => {
    const state = newGame(7003)
    const auto = addReadyCharacter(state, 1, { root: 'high', comprehension: 'sharp', traits: [] })
    const manual = addReadyCharacter(state, 7, { root: 'mixed', comprehension: 'dull', traits: ['inner_demon', 'hasty'] })
    fillMaterials(state, { 1: 10, 2: 10, 3: 10, 4: 10, 5: 10 })
    state.factions[state.playerId].resources.stone = 2_000_000
    // 隔绝其它开局角色的自然修行，避免它们在本回合也已圆满而干扰计数
    for (const other of Object.values(state.characters)) {
      if (other.factionId !== state.playerId || other.id === auto.id || other.id === manual.id) continue
      other.injuredUntilTurn = state.turn + 10
    }

    const autoPreview = breakthroughPreview(state, auto)
    const manualPreview = breakthroughPreview(state, manual)
    expect(autoPreview.autoEligible).toBe(true)
    expect(manualPreview.manualOnly).toBe(true)
    expect(manualPreview.chance).toBeLessThan(AUTO_BREAKTHROUGH_MIN_CHANCE)

    const before = state.stats.breakthroughs + state.stats.breakthroughsFailed
    endTurn(state)
    const after = state.stats.breakthroughs + state.stats.breakthroughsFailed
    // 统计是全局的（AI 也可能突破）；只断言玩家的自动候选被尝试、手动候选原样保留
    expect(after - before).toBeGreaterThanOrEqual(1)
    expect(state.characters[manual.id].realm).toBe(7)
    expect(state.characters[manual.id].exp).toBe(stageExpNeed(7, 2))
    expect(breakthroughPreview(state, state.characters[manual.id]).manualOnly).toBe(true)
  })

  it('关闭自动突破后不再自动尝试', () => {
    const state = newGame(7004)
    state.autoBreakthrough = false
    const auto = addReadyCharacter(state, 1, { root: 'high', comprehension: 'sharp', traits: [] })
    state.factions[state.playerId].resources.stone = 100_000
    const before = state.stats.breakthroughs + state.stats.breakthroughsFailed
    endTurn(state)
    // AI 也可能突破，统计是全局的；只断言玩家这名弟子没有被自动尝试
    expect(state.characters[auto.id].exp).toBe(stageExpNeed(1, 2))
    expect(state.characters[auto.id].realm).toBe(1)
    expect(state.stats.breakthroughs + state.stats.breakthroughsFailed).toBeGreaterThanOrEqual(before)
  })

  it('autoBreakthrough 只处理达到阈值的弟子', () => {
    const state = newGame(7005)
    const auto = addReadyCharacter(state, 1, { root: 'high', comprehension: 'sharp', traits: [] })
    const manual = addReadyCharacter(state, 7, { root: 'mixed', comprehension: 'dull', traits: ['inner_demon', 'hasty'] })
    fillMaterials(state, { 1: 10, 5: 10 })
    state.factions[state.playerId].resources.stone = 1_000_000
    seedNextRoll(state, (roll) => roll < 0.5)
    const messages = autoBreakthrough(state, state.playerId)
    expect(messages).toHaveLength(1)
    expect(state.characters[auto.id].realm).toBe(2)
    expect(state.characters[manual.id].realm).toBe(7)
  })

  it('一键突破会遍历全部条件满足的弟子（含低成功率）', () => {
    const state = newGame(7006)
    addReadyCharacter(state, 1, { root: 'high', comprehension: 'sharp', traits: [] })
    addReadyCharacter(state, 7, { root: 'mixed', comprehension: 'dull', traits: ['inner_demon', 'hasty'] })
    fillMaterials(state, { 1: 10, 5: 10 })
    state.factions[state.playerId].resources.stone = 1_000_000
    const before = state.stats.breakthroughs + state.stats.breakthroughsFailed
    const result = applyCommand(state, { kind: 'breakthroughAll' })
    expect(result.ok).toBe(true)
    expect(result.messages).toHaveLength(2)
    const after = result.state.stats.breakthroughs + result.state.stats.breakthroughsFailed
    expect(after - before).toBe(2)
  })

  it('没有满足条件者时一键突破给出提示', () => {
    const state = newGame(7007)
    const result = applyCommand(state, { kind: 'breakthroughAll' })
    expect(result.ok).toBe(true)
    expect(result.messages[0]).toContain('没有满足突破条件')
  })

  it('手动批量突破在自动关闭时接管全部弟子', () => {
    const state = newGame(7008)
    state.autoBreakthrough = false
    addReadyCharacter(state, 1, { root: 'high', comprehension: 'sharp', traits: [] })
    state.factions[state.playerId].resources.stone = 100_000
    seedNextRoll(state, (roll) => roll < 0.5)
    const messages = bulkBreakthrough(state, state.playerId)
    expect(messages).toHaveLength(1)
    expect(state.stats.breakthroughs + state.stats.breakthroughsFailed).toBe(1)
  })
})

describe('REQ-F-013 · 城池扩建', () => {
  it('扩建扣款、进入工期，完工后提升等级与上限', () => {
    const state = newGame(7101)
    state.factions[state.playerId].resources.stone = 100_000
    const city = state.cities.linjiang
    const beforeCap = cityEconomy(state, city).popCap
    const option = cityUpgradeOption(state, city)
    expect(option.reason).toBeNull()
    expect(option.cost).toBe(CITY_LEVELS[3].upgradeCost)
    expect(option.turns).toBe(6)

    const result = applyCommand(state, { kind: 'upgradeCity', cityId: 'linjiang' })
    expect(result.ok).toBe(true)
    const queued = result.state.cities.linjiang
    expect(queued.upgrade?.remainingTurns).toBe(6)
    expect(result.state.factions[state.playerId].resources.stone).toBe(100_000 - option.cost)

    for (let i = 0; i < 6; i++) advanceCityUpgrades(result.state)
    const after = result.state.cities.linjiang
    expect(after.level).toBe(4)
    expect(after.upgrade).toBeNull()
    expect(cityEconomy(result.state, after).popCap).toBeGreaterThan(beforeCap)
    expect(CITY_LEVELS[4].slots).toBe(10)
  })

  it('人口不足 / 已达王城时扩建被拒并给出原因', () => {
    const state = newGame(7102)
    const city = state.cities.linjiang
    city.population = 1000
    expect(cityUpgradeOption(state, city).reason).toContain('人口')
    city.population = 96000
    city.level = 5
    expect(cityUpgradeOption(state, city).reason).toContain('王城')
    const result = applyCommand(state, { kind: 'upgradeCity', cityId: 'linjiang' })
    expect(result.ok).toBe(false)
  })
})

describe('REQ-F-016 · 秘境与材料获取', () => {
  it('闯秘境成功获得材料、灵石与修为，并进入冷却', () => {
    const state = newGame(7201)
    const faction = state.factions[state.playerId]
    const beforeMaterial = faction.resources.materials.o1 ?? 0
    const beforeStone = faction.resources.stone
    seedNextRoll(state, (roll) => roll < 0.3)
    const result = exploreDungeon(state, state.playerId, 'tianshu', 'd_luoxing', ['c_lingchen'])
    expect(result.ok).toBe(true)
    expect(result.success).toBe(true)
    expect(faction.resources.materials.o1).toBeGreaterThan(beforeMaterial)
    expect(faction.resources.stone).toBeGreaterThan(beforeStone)
    expect(state.dungeons.d_luoxing.cooldownUntilTurn).toBe(state.turn + 3)
    expect(state.characters.c_lingchen.expeditionTurn).toBe(state.turn)
    expect(state.stats.dungeonsCleared).toBe(1)

    const again = exploreDungeon(state, state.playerId, 'tianshu', 'd_luoxing', ['c_lingchen'])
    expect(again.ok).toBe(false)
    expect(again.error).toContain('躁动')
  })

  it('失败时弟子受伤且不掉材料；过远的秘境不可进入', () => {
    const state = newGame(7202)
    const before = state.factions[state.playerId].resources.materials.h2 ?? 0
    seedNextRoll(state, (roll) => roll > 0.95)
    const result = exploreDungeon(state, state.playerId, 'luoxia', 'd_lingxu', ['c_luchuan'])
    expect(result.ok).toBe(true)
    expect(result.success).toBe(false)
    expect(state.characters.c_luchuan.injuredUntilTurn).toBeGreaterThan(state.turn)
    expect(state.factions[state.playerId].resources.materials.h2 ?? 0).toBe(before)

    const far = exploreDungeon(state, state.playerId, 'tianshu', 'd_jiuyou', ['c_lingchen'])
    expect(far.ok).toBe(false)
    expect(far.error).toContain('太远')
  })

  it('探索命令通过 applyCommand 走通并返回消息', () => {
    const state = newGame(7203)
    seedNextRoll(state, (roll) => roll < 0.5)
    const result = applyCommand(state, {
      kind: 'explore',
      cityId: 'tianshu',
      dungeonId: 'd_luoxing',
      charIds: ['c_lingchen'],
    })
    expect(result.ok).toBe(true)
    expect(result.messages[0]).toContain('落星涧')
  })

  it('集市可按阶购买材料，无集市时被拒', () => {
    const state = newGame(7204)
    expect(marketLevel(state, state.playerId)).toBeGreaterThan(0)
    const beforeStone = state.factions[state.playerId].resources.stone
    const beforeMaterial = state.factions[state.playerId].resources.materials.h2 ?? 0
    const result = applyCommand(state, { kind: 'buyMaterial', materialId: 'h2', amount: 2 })
    expect(result.ok).toBe(true)
    expect(result.state.factions[state.playerId].resources.stone).toBe(beforeStone - 760)
    expect(result.state.factions[state.playerId].resources.materials.h2).toBe(beforeMaterial + 2)

    const noMarket = newGame(7205)
    for (const city of Object.values(noMarket.cities)) {
      if (city.owner === noMarket.playerId) city.buildings.market = 0
    }
    expect(buyMaterial(noMarket, noMarket.playerId, 'h1', 1)).toContain('集市')
    expect(buyMaterial(state, state.playerId, 'nope', 1)).toContain('没有这种材料')
  })
})

describe('REQ-F-018/019/020 · 炼丹、炼器与穿戴', () => {
  it('炼丹消耗灵石材料并产出成品，配方阶受丹房等级限制', () => {
    const state = newGame(7301)
    const city = state.cities.linjiang
    city.buildings.alchemy = 1
    state.factions[state.playerId].resources.stone = 100_000
    fillMaterials(state, { 1: 10, 2: 10, 3: 10, 4: 10, 5: 10 })
    const beforeStone = state.factions[state.playerId].resources.stone
    const beforeMaterial = state.factions[state.playerId].resources.materials.h1

    const result = applyCommand(state, { kind: 'craft', cityId: 'linjiang', recipeKey: 'qi_pill' })
    expect(result.ok).toBe(true)
    const inventory = result.state.factions[state.playerId].inventory
    expect(inventory).toHaveLength(1)
    const item = result.state.items[inventory[0]]
    expect(item.recipeKey).toBe('qi_pill')
    // 丹房 Lv.1 的品质权重最高只到上品
    expect(item.quality).toBeLessThanOrEqual(2)
    expect(result.state.factions[state.playerId].resources.stone).toBe(beforeStone - 200)
    expect(result.state.factions[state.playerId].resources.materials.h1).toBe(beforeMaterial - 1)

    const denied = applyCommand(result.state, { kind: 'craft', cityId: 'linjiang', recipeKey: 'xisui_pill' })
    expect(denied.ok).toBe(false)
    expect(denied.error).toContain('丹房')
  })

  it('炼器成品可装备、替换、卸下，并真实提升战力', () => {
    const state = newGame(7302)
    state.cities.linjiang.buildings.forge = 1
    state.factions[state.playerId].resources.stone = 100_000
    fillMaterials(state, { 1: 10, 2: 10 })

    const crafted = applyCommand(state, { kind: 'craft', cityId: 'linjiang', recipeKey: 'qingfeng_sword' })
    expect(crafted.ok).toBe(true)
    const itemId = crafted.state.factions[state.playerId].inventory[0]
    const beforePower = charPower(crafted.state, crafted.state.characters.c_baizhi)

    const equipped = applyCommand(crafted.state, { kind: 'equip', charId: 'c_baizhi', itemId })
    expect(equipped.ok).toBe(true)
    expect(equipped.state.characters.c_baizhi.equipment.weapon).toBe(itemId)
    expect(equipped.state.factions[state.playerId].inventory).not.toContain(itemId)
    expect(charPower(equipped.state, equipped.state.characters.c_baizhi)).toBeGreaterThan(beforePower)

    const unequipped = applyCommand(equipped.state, { kind: 'unequip', charId: 'c_baizhi', slot: 'weapon' })
    expect(unequipped.ok).toBe(true)
    expect(unequipped.state.characters.c_baizhi.equipment.weapon).toBeUndefined()
    expect(unequipped.state.factions[state.playerId].inventory).toContain(itemId)
  })

  it('丹药可指定弟子服用并即时生效，限时丹写入增益', () => {
    const state = newGame(7303)
    const faction = state.factions[state.playerId]
    const pill: Item = { id: 'pill_qi', factionId: state.playerId, recipeKey: 'qi_pill', quality: 0, craftedTurn: 1 }
    state.items[pill.id] = pill
    faction.inventory.push(pill.id)
    const character = state.characters.c_baizhi
    const need = stageExpNeed(character.realm, character.stage)

    const result = applyCommand(state, { kind: 'usePill', charId: character.id, itemId: pill.id })
    expect(result.ok).toBe(true)
    expect(result.state.characters[character.id].exp).toBe(Math.min(need, 500))
    expect(result.state.items[pill.id]).toBeUndefined()
    expect(result.state.factions[state.playerId].inventory).not.toContain(pill.id)

    const buffState = newGame(7304)
    const breakPill: Item = { id: 'pill_break', factionId: buffState.playerId, recipeKey: 'pozhang_pill', quality: 0, craftedTurn: 1 }
    buffState.items[breakPill.id] = breakPill
    buffState.factions[buffState.playerId].inventory.push(breakPill.id)
    const before = breakthroughPreview(buffState, buffState.characters.c_baizhi).chance
    const buffed = applyCommand(buffState, { kind: 'usePill', charId: 'c_baizhi', itemId: breakPill.id })
    expect(buffed.ok).toBe(true)
    expect(buffed.state.characters.c_baizhi.buffs).toHaveLength(1)
    const after = breakthroughPreview(buffed.state, buffed.state.characters.c_baizhi).chance
    expect(after - before).toBeCloseTo(0.12, 5)
  })
})

describe('REQ-Q-005 · 存档迁移与长期自洽', () => {
  it('v0.1 存档迁移到 v0.2 并补齐新字段', () => {
    const state = newGame(7401)
    const parsed = JSON.parse(serializeSave(state)) as {
      version: number
      state: Record<string, unknown>
    }
    parsed.version = 1
    parsed.state.schemaVersion = 1
    delete parsed.state.autoBreakthrough
    delete parsed.state.dungeons
    delete parsed.state.items
    for (const faction of Object.values(parsed.state.factions as Record<string, Record<string, unknown>>)) {
      delete faction.inventory
    }
    for (const character of Object.values(parsed.state.characters as Record<string, Record<string, unknown>>)) {
      delete character.equipment
      delete character.bonus
      delete character.buffs
      delete character.expeditionTurn
    }
    for (const city of Object.values(parsed.state.cities as Record<string, Record<string, unknown>>)) {
      delete city.upgrade
    }
    const stats = parsed.state.stats as Record<string, unknown>
    delete stats.dungeonsCleared
    delete stats.itemsCrafted

    const result = deserializeSave(JSON.stringify(parsed))
    expect(result.ok).toBe(true)
    const loaded = result.state as GameState
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION)
    expect(loaded.autoBreakthrough).toBe(true)
    expect(Object.keys(loaded.dungeons)).toHaveLength(DUNGEON_SEEDS.length)
    expect(loaded.items).toEqual({})
    expect(loaded.factions[loaded.playerId].inventory).toEqual([])
    expect(loaded.characters.c_lingchen.equipment).toEqual({})
    expect(loaded.characters.c_lingchen.buffs).toEqual([])
    expect(loaded.cities.tianshu.upgrade).toBeNull()
    expect(loaded.stats.dungeonsCleared).toBe(0)
    expect(result.warnings).toHaveLength(0)
  })

  it('40 回合模拟下秘境、府库、装备、工期始终自洽', () => {
    for (const seed of [71, 72]) {
      const state = newGame(seed)
      for (let turn = 0; turn < 40 && state.status === 'playing'; turn++) {
        endTurn(state)
        for (const city of Object.values(state.cities)) {
          if (!city.upgrade) continue
          expect(city.upgrade.remainingTurns).toBeGreaterThan(0)
          expect(city.upgrade.remainingTurns).toBeLessThanOrEqual(city.upgrade.totalTurns)
        }
        for (const faction of Object.values(state.factions)) {
          for (const itemId of faction.inventory) expect(state.items[itemId]).toBeDefined()
        }
        for (const character of Object.values(state.characters)) {
          for (const slot of ['weapon', 'armor', 'accessory'] as const) {
            const itemId = character.equipment[slot]
            if (!itemId) continue
            expect(state.items[itemId]?.factionId).toBe(character.factionId)
          }
          for (const buff of character.buffs) expect(buff.untilTurn).toBeGreaterThan(state.turn)
        }
      }
    }
  }, 40000)

  it('150 回合完整局能正常结束，且后期状态自洽', () => {
    for (const seed of [81, 82]) {
      const state = newGame(seed)
      while (state.status === 'playing' && state.turn <= state.maxTurns) {
        endTurn(state)
        for (const faction of Object.values(state.factions)) {
          expect(faction.resources.stone).toBeGreaterThanOrEqual(0)
          expect(faction.resources.food).toBeGreaterThanOrEqual(0)
          for (const amount of Object.values(faction.resources.materials)) expect(amount).toBeGreaterThanOrEqual(0)
        }
      }
      expect(state.status).not.toBe('playing')
      expect(state.turn).toBeLessThanOrEqual(state.maxTurns + 1)
      for (const city of Object.values(state.cities)) {
        expect(city.population).toBeGreaterThan(0)
        expect(city.level).toBeGreaterThanOrEqual(1)
        expect(city.level).toBeLessThanOrEqual(5)
      }
    }
  }, 180000)
})
