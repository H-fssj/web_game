/** 炼丹、炼器、装备、丹药服用、坊市收购材料 */
import type {
  Character,
  City,
  EquipSlot,
  FactionId,
  GameState,
  Item,
  ItemQuality,
  MaterialId,
} from '../types'
import { QUALITY_WEIGHTS, RECIPES, qualityName, recipeOf } from '../data/items'
import {
  consumeRequirements,
  countRequirement,
  materialDef,
  sellPriceOf,
} from '../data/materials'
import { stageExpNeed } from '../data/realms'
import {
  craftOption,
  itemDisplayName,
  itemEffectOf,
  itemOf,
  marketBuyCap,
  marketLevel,
  materialBuyPrice,
  materialSellPrice,
  modeModifiers,
} from '../selectors'
import { makeId } from '../state'
import { pickOne, pickWeighted } from '../rng'
import { fmtInt } from '../format'
import { addLog } from './log'
import { addHistory } from './characters'

export interface CraftResult {
  item: Item | null
  error: string | null
  message: string
}

/** 炼制：校验条件 → 扣灵石与材料 → 按作坊等级掷品质 → 入府库 */
export function craftItem(
  state: GameState,
  factionId: FactionId,
  city: City,
  recipeKey: string,
): CraftResult {
  const fail = (error: string): CraftResult => ({ item: null, error, message: error })
  if (city.owner !== factionId) return fail('不是你的城池')
  const option = craftOption(state, city, recipeKey)
  if (!option) return fail('没有这个配方')
  if (option.reason) return fail(option.reason)
  const faction = state.factions[factionId]
  if (!faction) return fail('势力不存在')
  const recipe = option.recipe
  if (faction.resources.stone < recipe.stone) return fail('灵石不足')
  for (const req of recipe.materials) {
    if (countRequirement(faction.resources.materials, req) < req.count) {
      return fail(req.tier + ' 阶' + (req.kind ? '材料' : '材料') + '不足')
    }
  }
  if (!consumeRequirements(faction.resources.materials, recipe.materials)) return fail('材料不足')

  faction.resources.stone -= recipe.stone

  const weights = QUALITY_WEIGHTS[Math.min(3, option.buildingLevel)] ?? QUALITY_WEIGHTS[1]
  const quality = pickWeighted(
    state,
    weights.map((weight, index) => ({ item: index as ItemQuality, weight })),
  )
  const item: Item = {
    id: makeId(state, 'item'),
    factionId,
    recipeKey: recipe.key,
    quality,
    craftedTurn: state.turn,
  }
  state.items[item.id] = item
  faction.inventory.push(item.id)
  state.stats.itemsCrafted += 1
  const name = itemDisplayName(item)
  const message = city.name + ' 炼成「' + name + '」'
  addLog(state, message, 'good')
  return { item, error: null, message }
}

export function equipItem(
  state: GameState,
  factionId: FactionId,
  character: Character,
  itemId: string,
): string | null {
  if (character.factionId !== factionId) return '不是本宗修士'
  const item = itemOf(state, itemId)
  if (!item || item.factionId !== factionId) return '府库中没有这件物品'
  const faction = state.factions[factionId]
  if (!faction || !faction.inventory.includes(itemId)) return '该物品不在府库中'
  const recipe = recipeOf(item.recipeKey)
  if (!recipe) return '图谱失传，无法装备'
  if (recipe.kind === 'pill') return '丹药不可装备'
  if (recipe.kind === 'manual') return '功法书需在修士档案中研习'
  const slot = recipe.kind as EquipSlot
  const current = character.equipment[slot]
  if (current) {
    const old = state.items[current]
    if (old) faction.inventory.push(current)
  }
  faction.inventory = faction.inventory.filter((id) => id !== itemId)
  character.equipment[slot] = itemId
  const name = itemDisplayName(item)
  addHistory(state, character, '装备 · ' + name)
  addLog(state, character.name + ' 装备「' + name + '」。', 'info')
  return null
}

export function unequipItem(
  state: GameState,
  factionId: FactionId,
  character: Character,
  slot: EquipSlot,
): string | null {
  if (character.factionId !== factionId) return '不是本宗修士'
  const itemId = character.equipment[slot]
  if (!itemId) return '该部位没有装备'
  const faction = state.factions[factionId]
  const item = state.items[itemId]
  if (item) faction?.inventory.push(itemId)
  delete character.equipment[slot]
  if (item) addLog(state, character.name + ' 卸下「' + itemDisplayName(item) + '」。', 'info')
  return null
}

export function usePill(
  state: GameState,
  factionId: FactionId,
  character: Character,
  itemId: string,
): string | null {
  if (character.factionId !== factionId) return '不是本宗修士'
  const item = itemOf(state, itemId)
  const faction = state.factions[factionId]
  if (!item || item.factionId !== factionId) return '府库中没有这枚丹药'
  if (!faction || !faction.inventory.includes(itemId)) return '该丹药不在府库中'
  const recipe = recipeOf(item.recipeKey)
  if (!recipe) return '丹方失传，无法服用'
  if (recipe.kind !== 'pill') return '装备不能服用'
  const effect = itemEffectOf(item)
  const name = itemDisplayName(item)

  if (effect.exp) {
    const need = stageExpNeed(character.realm, character.stage)
    character.exp = Math.min(need, character.exp + effect.exp)
  }
  if (effect.heal) character.injuredUntilTurn = 0
  if (effect.loyalty) character.loyalty = Math.min(120, character.loyalty + effect.loyalty)
  if (effect.buffTurns) {
    character.buffs.push({
      label: name,
      powerPct: effect.powerPct ?? 0,
      cultPct: effect.cultPct ?? 0,
      breakBonus: effect.breakBonus ?? 0,
      untilTurn: state.turn + effect.buffTurns,
    })
  } else {
    character.bonus.powerPct += effect.powerPct ?? 0
    character.bonus.cultPct += effect.cultPct ?? 0
    character.bonus.breakBonus += effect.breakBonus ?? 0
    character.bonus.lifespan += effect.lifespan ?? 0
  }

  faction.inventory = faction.inventory.filter((id) => id !== itemId)
  delete state.items[itemId]
  addHistory(state, character, '服丹 · ' + name)
  addLog(state, character.name + ' 服下「' + name + '」。', 'cult')
  return null
}

/** 坊市收购：集市 ≥1 级，按集市等级开放可买阶数，价格受难度/商路条件影响 */
export function buyMaterial(
  state: GameState,
  factionId: FactionId,
  materialId: MaterialId,
  amount: number,
): string | null {
  if (!Number.isInteger(amount) || amount <= 0 || amount > 99) return '数量不合法'
  const def = materialDef(materialId)
  if (!def) return '没有这种材料'
  const level = marketLevel(state, factionId)
  if (level < 1) return '需要至少一座集市（Lv.1）'
  const cap = marketBuyCap(state, factionId)
  if (def.tier > cap) return '集市等级不足（当前只能买 ' + cap + ' 阶及以下）'
  const faction = state.factions[factionId]
  if (!faction) return '势力不存在'
  const price = materialBuyPrice(state, materialId)
  const total = price * amount
  if (faction.resources.stone < total) return '灵石不足，需要 ' + fmtInt(total)
  faction.resources.stone -= total
  faction.resources.materials[materialId] = (faction.resources.materials[materialId] ?? 0) + amount
  addLog(state, '坊市购入 ' + def.name + ' ' + amount + ' 份，耗灵石 ' + fmtInt(total) + '。', 'info')
  return null
}

/** 坊市出售：按买入价的 55% 回收，集市 ≥1 级可用 */
export function sellMaterial(
  state: GameState,
  factionId: FactionId,
  materialId: MaterialId,
  amount: number,
): string | null {
  if (!Number.isInteger(amount) || amount <= 0 || amount > 99) return '数量不合法'
  const def = materialDef(materialId)
  if (!def) return '没有这种材料'
  if (marketLevel(state, factionId) < 1) return '需要至少一座集市（Lv.1）'
  const faction = state.factions[factionId]
  if (!faction) return '势力不存在'
  const have = faction.resources.materials[materialId] ?? 0
  if (have < amount) return '库存不足'
  const total = materialSellPrice(state, materialId) * amount
  faction.resources.materials[materialId] = have - amount
  faction.resources.stone += total
  addLog(state, '坊市售出 ' + def.name + ' ' + amount + ' 份，得灵石 ' + fmtInt(total) + '。', 'info')
  return null
}

/** 兼容旧接口：按「阶」估算价格（仓库面板用） */
export function materialPriceAt(state: GameState, materialId: MaterialId): { buy: number; sell: number } {
  const def = materialDef(materialId)
  if (!def) return { buy: 0, sell: 0 }
  return {
    buy: materialBuyPrice(state, materialId),
    sell: sellPriceOf(def, modeModifiers(state).priceMultiplier),
  }
}

export function qualityLabel(quality: ItemQuality): string {
  return qualityName(quality)
}

/** 坊市秘宝：花灵石直接购得符箓 / 法宝 / 功法书，是炼制之外的稳定产出途径 */
export function buyTreasure(
  state: GameState,
  factionId: FactionId,
  cityId: string,
  kind: 'talisman' | 'artifact' | 'manual',
): string | null {
  const city = state.cities[cityId]
  if (!city) return '城池不存在'
  if (city.owner !== factionId) return '不是你的城池'
  const market = marketLevel(state, factionId)
  if (market < 2) return '需要至少一座 Lv.2 集市'
  const faction = state.factions[factionId]
  if (!faction) return '势力不存在'
  const cap = Math.min(3, market)
  const pool = RECIPES.filter((recipe) => recipe.kind === kind && recipe.tier <= cap)
  if (pool.length === 0) return '坊市暂无此类秘宝'
  const basePrice = kind === 'artifact' ? 3200 : kind === 'manual' ? 2200 : 1400
  const recipe = pickOne(state, pool)
  const cost = Math.round((basePrice + recipe.tier * 800) * modeModifiers(state).priceMultiplier)
  if (faction.resources.stone < cost) return '灵石不足（需 ' + fmtInt(cost) + '）'
  faction.resources.stone -= cost
  const level = Math.min(3, market)
  const weights = QUALITY_WEIGHTS[level] ?? QUALITY_WEIGHTS[2]
  const quality = pickWeighted(
    state,
    weights.map((weight, index) => ({ item: index as ItemQuality, weight })),
  )
  const item: Item = {
    id: makeId(state, 'item'),
    factionId,
    recipeKey: recipe.key,
    quality,
    craftedTurn: state.turn,
  }
  state.items[item.id] = item
  faction.inventory.push(item.id)
  const message =
    city.name + ' 坊市秘宝阁：以 ' + fmtInt(cost) + ' 灵石购得「' + itemDisplayName(item) + '」'
  addLog(state, message + '。', 'good')
  return message
}
