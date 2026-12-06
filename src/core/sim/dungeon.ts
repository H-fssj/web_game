/** 闯秘境：校验 → 战力/难度判定 → 材料、灵石、修为、成品掉落 / 失败受伤 */
import type { Character, FactionId, GameState, ItemQuality, MaterialId } from '../types'
import {
  DUNGEON_COOLDOWN,
  DUNGEON_MAX_PARTY,
  DUNGEON_RANGE,
  dungeonExp,
  dungeonMaterialAmount,
  dungeonStone,
} from '../data/dungeons'
import { QUALITY_WEIGHTS, RECIPES } from '../data/items'
import { materialIdsOf, materialName } from '../data/materials'
import { stageExpNeed } from '../data/realms'
import { charPower, dungeonPreview, itemDisplayName, modeModifiers } from '../selectors'
import { makeId } from '../state'
import { nextFloat, pickOne, pickWeighted, randInt } from '../rng'
import { addLog } from './log'
import { addHistory } from './characters'
import { grantImmortalSeal } from './ritual'

export interface ExploreResult {
  ok: boolean
  error: string | null
  success: boolean
  message: string
  materialId: MaterialId | null
  materialTier: number
  materialAmount: number
  stone: number
  expGain: number
  itemId: string | null
  chance: number
}

function fail(error: string): ExploreResult {
  return { ok: false, error, success: false, message: error, materialId: null, materialTier: 0, materialAmount: 0, stone: 0, expGain: 0, itemId: null, chance: 0 }
}

export function exploreDungeon(
  state: GameState,
  factionId: FactionId,
  cityId: string,
  dungeonId: string,
  charIds: string[],
): ExploreResult {
  const city = state.cities[cityId]
  if (!city) return fail('城池不存在')
  if (city.owner !== factionId) return fail('不是你的城池')
  const dungeon = state.dungeons[dungeonId]
  if (!dungeon) return fail('秘境不存在')
  const preview = dungeonPreview(state, dungeon, city)
  if (preview.reason) return fail(preview.reason)
  if (!preview.inRange || preview.cost > DUNGEON_RANGE) return fail('秘境太远')

  const unique = Array.from(new Set(charIds))
  if (unique.length === 0) return fail('至少派出一名弟子')
  if (unique.length > DUNGEON_MAX_PARTY) return fail('一队最多 ' + DUNGEON_MAX_PARTY + ' 名弟子')
  const party: Character[] = []
  for (const id of unique) {
    const character = state.characters[id]
    if (!character) return fail('修士不存在')
    if (character.factionId !== factionId) return fail(character.name + ' 不是本宗修士')
    if (character.location.kind !== 'city' || character.location.cityId !== cityId) {
      return fail(character.name + ' 不在 ' + city.name)
    }
    if (character.injuredUntilTurn > state.turn) return fail(character.name + ' 伤势未愈')
    if (character.expeditionTurn >= state.turn) return fail(character.name + ' 本回合已经出行过')
    party.push(character)
  }

  const power = party.reduce((sum, character) => sum + charPower(state, character), 0)
  const chance = Math.min(0.95, Math.max(0.1, power / (power + preview.difficulty)))
  const success = nextFloat(state) < chance

  const mods = modeModifiers(state)
  dungeon.cooldownUntilTurn = state.turn + DUNGEON_COOLDOWN + mods.dungeonCooldownBonus
  for (const character of party) character.expeditionTurn = state.turn

  if (!success) {
    for (const character of party) {
      character.injuredUntilTurn = state.turn + 2
      character.loyalty = Math.max(0, character.loyalty - 3)
      addHistory(state, character, '闯' + dungeon.name + '失利')
    }
    const message = '闯「' + dungeon.name + '」失利，' + party.map((c) => c.name).join('、') + ' 重伤而归（2 回合）'
    addLog(state, message, 'bad')
    return { ok: true, error: null, success: false, message, materialId: null, materialTier: 0, materialAmount: 0, stone: 0, expGain: 0, itemId: null, chance }
  }

  const faction = state.factions[factionId]
  if (!faction) return fail('势力不存在')
  const materialTier = Math.min(5, dungeon.tier)
  const materialCandidates = materialIdsOf(materialTier, dungeon.lootKind)
  const materialId = materialCandidates[0] ?? null
  const materialAmount = Math.max(
    1,
    Math.round((dungeonMaterialAmount(dungeon.tier) + randInt(state, 0, 1)) * mods.dungeonReward),
  )
  if (materialId) {
    faction.resources.materials[materialId] = (faction.resources.materials[materialId] ?? 0) + materialAmount
    state.stats.materialsGathered += materialAmount
  }
  const stone = Math.round((dungeonStone(dungeon.tier) + randInt(state, 0, 80 * dungeon.tier)) * mods.dungeonReward)
  faction.resources.stone += stone
  const expGain = Math.round(dungeonExp(dungeon.tier) * mods.dungeonReward)
  for (const character of party) {
    const need = stageExpNeed(character.realm, character.stage)
    character.exp = Math.min(need, character.exp + expGain)
    addHistory(state, character, '闯' + dungeon.name + '得手')
  }

  // 成品掉落：秘境阶越高，越可能直接带出武器/丹药
  let itemId: string | null = null
  const dropChance = Math.min(0.8, (0.15 + 0.06 * dungeon.tier) * mods.dungeonReward)
  if (nextFloat(state) < dropChance) {
    const pool = RECIPES.filter((recipe) => recipe.tier <= Math.min(3, dungeon.tier))
    if (pool.length > 0) {
      const recipe = pickOne(state, pool)
      const weights = QUALITY_WEIGHTS[Math.min(3, dungeon.tier)] ?? QUALITY_WEIGHTS[1]
      const quality = pickWeighted(
        state,
        weights.map((weight, index) => ({ item: index as ItemQuality, weight })),
      )
      itemId = makeId(state, 'item')
      state.items[itemId] = {
        id: itemId,
        factionId,
        recipeKey: recipe.key,
        quality,
        craftedTurn: state.turn,
      }
      faction.inventory.push(itemId)
    }
  }

  dungeon.clears += 1
  state.stats.dungeonsCleared += 1
  const gotSeal = grantImmortalSeal(state, dungeon.id, dungeon.name)
  const loot: string[] = [materialId ? materialName(materialId) + ' ×' + materialAmount : '若干材料', '灵石 +' + stone]
  if (itemId) {
    const item = state.items[itemId]
    if (item) loot.push('「' + itemDisplayName(item) + '」')
  }
  if (gotSeal) loot.push('仙缘 +1')
  const message = '闯「' + dungeon.name + '」成功！' + loot.join('，') + '，参战弟子修为 +' + expGain
  addLog(state, message, 'good')
  return {
    ok: true,
    error: null,
    success: true,
    message,
    materialId,
    materialTier,
    materialAmount,
    stone,
    expGain,
    itemId,
    chance,
  }
}
