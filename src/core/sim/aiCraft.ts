/**
 * AI 炼制与装备。
 *
 * 与玩家同一套 craftItem / equipItem / usePill：
 * - AI 优先炼制当前角色缺部位的装备，其次补丹药；
 * - 材料/灵石不足、作坊等级不够时直接跳过，不产生「作弊资源」；
 * - 已装备的旧法宝会正常回到府库，不会凭空消失。
 */
import type { Character, City, FactionId, GameState, Item } from '../types'
import { RECIPES, recipeOf } from '../data/items'
import { charPower, craftOption, itemEffectOf, itemOf } from '../selectors'
import { charactersInCity } from '../state'
import { craftItem, equipItem, usePill } from './crafting'

function itemScore(item: Item): number {
  const effect = itemEffectOf(item)
  return (effect.powerPct ?? 0) * 100 + (effect.cultPct ?? 0) * 60 + (effect.breakBonus ?? 0) + (effect.lifespan ?? 0) * 0.1
}

function factionCharacters(state: GameState, factionId: FactionId): Character[] {
  return Object.values(state.characters).filter((character) => character.factionId === factionId)
}

function ownedCities(state: GameState, factionId: FactionId): City[] {
  return Object.values(state.cities).filter((city) => city.owner === factionId)
}

/** 把府库里更好的装备发给最合适的修士；返回是否发生装备变更 */
export function aiEquipInventory(state: GameState, factionId: FactionId): boolean {
  const faction = state.factions[factionId]
  if (!faction) return false
  const chars = factionCharacters(state, factionId).sort((a, b) => charPower(state, b) - charPower(state, a))
  if (chars.length === 0) return false
  let changed = false
  for (const itemId of [...faction.inventory]) {
    const item = state.items[itemId]
    const recipe = item ? recipeOf(item.recipeKey) : null
    if (!item || !recipe || recipe.kind === 'pill' || recipe.kind === 'manual') continue
    const slot = recipe.kind
    const score = itemScore(item)
    let best: Character | null = null
    let bestScore = Number.NEGATIVE_INFINITY
    for (const character of chars) {
      const current = itemOf(state, character.equipment[slot])
      const currentScore = current ? itemScore(current) : -1
      if (currentScore < bestScore) continue
      if (current && currentScore >= score) continue
      best = character
      bestScore = currentScore
    }
    if (!best) continue
    if (!equipItem(state, factionId, best, itemId)) changed = true
  }
  return changed
}

function tryUseBestPill(state: GameState, factionId: FactionId): boolean {
  const faction = state.factions[factionId]
  if (!faction) return false
  const pillId = faction.inventory.find((id) => {
    const item = state.items[id]
    return !!item && recipeOf(item.recipeKey)?.kind === 'pill'
  })
  if (!pillId) return false
  const chars = factionCharacters(state, factionId).sort((a, b) => charPower(state, b) - charPower(state, a))
  const target = chars[0]
  if (!target) return false
  return usePill(state, factionId, target, pillId) === null
}

/**
 * 尝试一次「炼制 + 使用」。返回是否成功炼出成品。
 * 不掷随机：调用方决定 AI 本回合是否尝试，炼制品质仍由 craftItem 走 state.rng。
 */
export function aiCraftAndEquip(
  state: GameState,
  factionId: FactionId,
  cities: City[] = ownedCities(state, factionId),
): boolean {
  const faction = state.factions[factionId]
  if (!faction || !faction.alive) return false
  const chars = factionCharacters(state, factionId)
  const hasAlchemy = cities.some((city) => (city.buildings.alchemy ?? 0) > 0)
  const hasForge = cities.some((city) => (city.buildings.forge ?? 0) > 0)
  const hasTalisman = cities.some((city) => (city.buildings.talisman ?? 0) > 0)
  if (!hasAlchemy && !hasForge && !hasTalisman) return false

  const needsSlot = (slot: 'weapon' | 'armor' | 'accessory' | 'talisman' | 'artifact'): boolean =>
    chars.some((character) => !character.equipment[slot])

  const recipes = [...RECIPES].sort((a, b) => {
    const aEquip = a.kind === 'pill' ? 0 : 1
    const bEquip = b.kind === 'pill' ? 0 : 1
    return bEquip - aEquip || b.tier - a.tier
  })
  for (const recipe of recipes) {
    if (recipe.kind === 'manual') continue
    if (recipe.building === 'alchemy' && !hasAlchemy) continue
    if (recipe.building === 'forge' && !hasForge) continue
    if (recipe.building === 'talisman' && !hasTalisman) continue
    // 装备优先补缺位；丹药只在没有装备配方可炼时尝试
    if (recipe.kind !== 'pill' && !needsSlot(recipe.kind)) continue
    for (const city of cities) {
      if ((city.buildings[recipe.building] ?? 0) < recipe.tier) continue
      const option = craftOption(state, city, recipe.key)
      if (option?.reason) continue
      const result = craftItem(state, factionId, city, recipe.key)
      if (!result.item) continue
      if (result.item.recipeKey && recipe.kind === 'pill') tryUseBestPill(state, factionId)
      else aiEquipInventory(state, factionId)
      return true
    }
  }
  return false
}

/** 一次完整的 AI 后勤结算：先整理府库，再决定是否再炼一件 */
export function aiCraftTurn(state: GameState, factionId: FactionId): void {
  aiEquipInventory(state, factionId)
  aiCraftAndEquip(state, factionId)
}

/** AI 城市驻军里的修士列表（供测试 / 调试） */
export function aiGarrison(state: GameState, cityId: string): Character[] {
  return charactersInCity(state, cityId)
}
