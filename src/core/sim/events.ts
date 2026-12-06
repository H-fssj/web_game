/** 随机事件结算（仅玩家）。事件数据在 data/events.ts，这里只负责按效果类型应用。 */
import type { City, Faction, GameState, ItemQuality, MaterialKind } from '../types'
import { EVENTS, type EventDef } from '../data/events'
import { QUALITY_WEIGHTS, RECIPES } from '../data/items'
import { materialIdsOf, materialName } from '../data/materials'
import { chance, pickOne, pickWeighted, randInt } from '../rng'
import { createRecruitCharacter, makeId, recruitCost } from '../state'
import { stageExpNeed } from '../data/realms'
import { itemDisplayName, modeModifiers } from '../selectors'
import { fmtInt, fmtSigned, fmtSignedPct } from '../format'
import { addLog } from './log'
import { MAX_OFFERS } from './economy'

/** 每回合触发随机事件的基准概率；难度与「天灾」条件会再乘系数 */
export const EVENT_CHANCE = 0.22

function ownedCities(state: GameState, factionId: string): City[] {
  return Object.values(state.cities).filter((city) => city.owner === factionId)
}

/** 负面数值按事件严重度放大，正数不动 */
function scaleNegative(value: number, severity: number): number {
  return value < 0 ? Math.round(value * severity) : value
}

function pickMaterial(state: GameState, tier: number, kind?: MaterialKind): string | null {
  const candidates = materialIdsOf(tier, kind)
  if (candidates.length === 0) return null
  return pickOne(state, candidates)
}

export function rollRandomEvent(state: GameState): string | null {
  const faction = state.factions[state.playerId]
  if (!faction || !faction.alive) return null
  const mods = modeModifiers(state)
  if (!chance(state, EVENT_CHANCE * mods.eventChance)) return null

  const eligible = EVENTS.filter(
    (event) => state.turn >= event.minTurn && (state.eventCounts[event.id] ?? 0) < event.maxTimes,
  )
  if (eligible.length === 0) return null

  const def = pickWeighted(
    state,
    eligible.map((event) => ({ item: event, weight: event.weight })),
  )
  state.eventCounts[def.id] = (state.eventCounts[def.id] ?? 0) + 1
  const summary = applyEvent(state, def, faction)
  addLog(
    state,
    '【' + def.title + '】' + def.text + (summary.length > 0 ? '（' + summary.join('，') + '）' : ''),
    def.kind,
  )
  return def.title
}

function applyEvent(state: GameState, def: EventDef, faction: Faction): string[] {
  const summary: string[] = []
  const cities = ownedCities(state, faction.id)
  const mods = modeModifiers(state)
  const severity = mods.eventSeverity

  for (const effect of def.effects) {
    switch (effect.kind) {
      case 'resource': {
        const amount = scaleNegative(randInt(state, effect.min, effect.max), severity)
        if (effect.resource === 'stone') faction.resources.stone = Math.max(0, faction.resources.stone + amount)
        else faction.resources.food = Math.max(0, faction.resources.food + amount)
        summary.push((effect.resource === 'stone' ? '灵石 ' : '粮食 ') + fmtSigned(amount))
        break
      }
      case 'materials': {
        const materialId = pickMaterial(state, effect.tier, effect.materialKind)
        if (!materialId) break
        const amount = Math.max(0, randInt(state, effect.min, effect.max))
        faction.resources.materials[materialId] = (faction.resources.materials[materialId] ?? 0) + amount
        state.stats.materialsGathered += amount
        summary.push(materialName(materialId) + ' ×' + amount)
        break
      }
      case 'population': {
        const targets = effect.scope === 'all' ? cities : cities.length > 0 ? [pickOne(state, cities)] : []
        const pct = effect.pct < 0 ? effect.pct * severity : effect.pct
        for (const city of targets) {
          city.population = Math.max(100, Math.round(city.population * (1 + pct)))
        }
        if (targets.length > 0) summary.push('人口 ' + fmtSignedPct(pct, 0))
        break
      }
      case 'loyalty': {
        const targets = effect.scope === 'all' ? cities : cities.length > 0 ? [pickOne(state, cities)] : []
        const amount = scaleNegative(effect.amount, severity)
        for (const city of targets) city.loyalty = Math.max(0, Math.min(100, city.loyalty + amount))
        if (targets.length > 0) summary.push('城池忠诚 ' + fmtSigned(amount))
        break
      }
      case 'militia': {
        const targets = effect.scope === 'all' ? cities : cities.length > 0 ? [pickOne(state, cities)] : []
        const pct = effect.pct < 0 ? effect.pct * severity : effect.pct
        for (const city of targets) {
          city.garrison.militia = Math.max(0, Math.round(city.garrison.militia * (1 + pct)))
        }
        if (targets.length > 0) summary.push('凡兵 ' + fmtSignedPct(pct, 0))
        break
      }
      case 'culture': {
        for (const character of Object.values(state.characters)) {
          if (character.factionId !== faction.id) continue
          const need = stageExpNeed(character.realm, character.stage)
          character.exp = Math.min(need, character.exp + effect.amount)
        }
        summary.push('全宗修为 +' + effect.amount)
        break
      }
      case 'reputation': {
        faction.resources.reputation = Math.max(0, Math.min(100, faction.resources.reputation + effect.amount))
        summary.push('声望 ' + fmtSigned(effect.amount))
        break
      }
      case 'offer': {
        if (state.offers.length >= MAX_OFFERS) break
        const city = cities.length > 0 ? pickOne(state, cities) : null
        if (!city) break
        const character = createRecruitCharacter(state, city.id, null)
        state.offers.push({
          id: makeId(state, 'offer'),
          cityId: city.id,
          characterId: character.id,
          cost: recruitCost(character.realm, character.stage),
        })
        summary.push('新弟子候选')
        break
      }
      case 'item': {
        const pool = RECIPES.filter((recipe) => recipe.tier <= effect.maxTier)
        if (pool.length === 0) break
        const recipe = pickOne(state, pool)
        const weights = QUALITY_WEIGHTS[Math.min(3, effect.maxTier)] ?? QUALITY_WEIGHTS[1]
        const quality = pickWeighted(
          state,
          weights.map((weight, index) => ({ item: index as ItemQuality, weight })),
        )
        const itemId = makeId(state, 'item')
        state.items[itemId] = {
          id: itemId,
          factionId: faction.id,
          recipeKey: recipe.key,
          quality,
          craftedTurn: state.turn,
        }
        faction.inventory.push(itemId)
        summary.push('「' + itemDisplayName(state.items[itemId]) + '」')
        break
      }
    }
  }
  return summary
}

/**
 * 妖潮：特殊条件「妖潮」下，每 12 回合冲击玩家一座边境城。
 * 与随机事件独立，保证条件真的会咬人。
 */
export function triggerBeastTide(state: GameState): string | null {
  if (!modeModifiers(state).beastTide) return null
  if (state.turn % 12 !== 0) return null
  const player = state.factions[state.playerId]
  if (!player || !player.alive) return null
  const cities = ownedCities(state, state.playerId)
  if (cities.length === 0) return null
  const target = pickOne(state, cities)
  const populationLoss = Math.max(100, Math.round(target.population * 0.03 * modeModifiers(state).eventSeverity))
  const militiaLoss = Math.round(target.garrison.militia * 0.15)
  target.population = Math.max(100, target.population - populationLoss)
  target.garrison.militia = Math.max(0, target.garrison.militia - militiaLoss)
  target.loyalty = Math.max(0, target.loyalty - 4)
  const message =
    '【妖潮】兽群冲击 ' +
    target.name +
    '，人口 −' +
    fmtInt(populationLoss) +
    '、凡兵 −' +
    fmtInt(militiaLoss) +
    '，忠诚 −4。'
  addLog(state, message, 'bad')
  return message
}
