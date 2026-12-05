/** 随机事件结算（仅玩家）。事件数据在 data/events.ts，这里只负责按效果类型应用。 */
import type { City, Faction, GameState, ItemQuality } from '../types'
import { EVENTS, type EventDef } from '../data/events'
import { QUALITY_WEIGHTS, RECIPES } from '../data/items'
import { chance, pickOne, pickWeighted, randInt } from '../rng'
import { createCharacter, makeId } from '../state'
import { stageExpNeed } from '../data/realms'
import { itemDisplayName } from '../selectors'
import { fmtSigned, fmtSignedPct } from '../format'
import { addLog } from './log'
import { MAX_OFFERS, OFFER_COST } from './economy'

/** 每回合触发随机事件的概率 */
export const EVENT_CHANCE = 0.22

function ownedCities(state: GameState, factionId: string): City[] {
  return Object.values(state.cities).filter((city) => city.owner === factionId)
}

export function rollRandomEvent(state: GameState): string | null {
  const faction = state.factions[state.playerId]
  if (!faction || !faction.alive) return null
  if (!chance(state, EVENT_CHANCE)) return null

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

  for (const effect of def.effects) {
    switch (effect.kind) {
      case 'resource': {
        const amount = randInt(state, effect.min, effect.max)
        if (effect.resource === 'stone') faction.resources.stone = Math.max(0, faction.resources.stone + amount)
        else faction.resources.food = Math.max(0, faction.resources.food + amount)
        summary.push((effect.resource === 'stone' ? '灵石 ' : '粮食 ') + fmtSigned(amount))
        break
      }
      case 'materials': {
        const amount = randInt(state, effect.min, effect.max)
        faction.resources.materials[effect.tier] = Math.max(
          0,
          (faction.resources.materials[effect.tier] ?? 0) + amount,
        )
        summary.push(effect.tier + ' 阶材料 ' + fmtSigned(amount))
        break
      }
      case 'population': {
        const targets = effect.scope === 'all' ? cities : cities.length > 0 ? [pickOne(state, cities)] : []
        for (const city of targets) {
          city.population = Math.max(100, Math.round(city.population * (1 + effect.pct)))
        }
        if (targets.length > 0) summary.push('人口 ' + fmtSignedPct(effect.pct, 0))
        break
      }
      case 'loyalty': {
        const targets = effect.scope === 'all' ? cities : cities.length > 0 ? [pickOne(state, cities)] : []
        for (const city of targets) city.loyalty = Math.max(0, Math.min(100, city.loyalty + effect.amount))
        if (targets.length > 0) summary.push('城池忠诚 ' + fmtSigned(effect.amount))
        break
      }
      case 'militia': {
        const targets = effect.scope === 'all' ? cities : cities.length > 0 ? [pickOne(state, cities)] : []
        for (const city of targets) {
          city.garrison.militia = Math.max(0, Math.round(city.garrison.militia * (1 + effect.pct)))
        }
        if (targets.length > 0) summary.push('凡兵 ' + fmtSignedPct(effect.pct, 0))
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
      case 'offer': {
        if (state.offers.length >= MAX_OFFERS) break
        const city = cities.length > 0 ? pickOne(state, cities) : null
        if (!city) break
        const character = createCharacter(state, { cityId: city.id, factionId: null })
        state.offers.push({
          id: makeId(state, 'offer'),
          cityId: city.id,
          characterId: character.id,
          cost: OFFER_COST,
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
