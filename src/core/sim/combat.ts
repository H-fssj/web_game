/**
 * 战斗结算：野战（军团 vs 城池守军）、破城、撤退。
 * 公式见 docs/设定补充与数值基线_v1.md §5；随机数一律走 state.rngState。
 */
import type { Character, City, GameState, Legion } from '../types'
import { charPower, cityDefensePower, legionPower } from '../selectors'
import { charactersInCity } from '../state'
import { canAttack } from '../diplomacy'
import { chance, nextFloat } from '../rng'
import { addLog } from './log'
import { evacuateCity, moveCharacterToCity, nearestFriendlyCity, removeCharacter } from './characters'
import { applyMarchAttrition } from './movement'

interface LossResult {
  charIds: string[]
  militia: number
  deaths: string[]
}

/** 承伤：凡兵先死，修士从弱到强，战力不足一格时改为受伤 */
function applyLoss(state: GameState, charIds: string[], militia: number, fraction: number): LossResult {
  const survivors = [...charIds]
  let remainingMilitia = Math.max(0, Math.round(militia))
  let power = remainingMilitia / 100
  for (const id of survivors) {
    const character = state.characters[id]
    if (character) power += charPower(state, character)
  }
  let lost = power * Math.max(0, Math.min(1, fraction))

  const militiaLost = Math.min(remainingMilitia, lost * 100)
  remainingMilitia -= militiaLost
  lost -= militiaLost / 100

  const deaths: string[] = []
  const ordered = survivors
    .map((id) => state.characters[id])
    .filter((character): character is Character => !!character)
    .sort((a, b) => charPower(state, a) - charPower(state, b))

  for (const character of ordered) {
    if (lost <= 0) break
    const characterPower = charPower(state, character)
    if (characterPower <= lost) {
      lost -= characterPower
      deaths.push(character.id)
      const index = survivors.indexOf(character.id)
      if (index >= 0) survivors.splice(index, 1)
    } else {
      character.injuredUntilTurn = state.turn + 1
      lost = 0
    }
  }

  return { charIds: survivors, militia: remainingMilitia, deaths }
}

function razeBuildings(state: GameState, city: City): void {
  for (const [key, level] of Object.entries(city.buildings)) {
    if (!level || level <= 0) continue
    if (!chance(state, 0.2)) continue
    if (level <= 1) delete city.buildings[key]
    else city.buildings[key] = level - 1
  }
}

function deleteLegion(state: GameState, legionId: string): void {
  delete state.legions[legionId]
}

export function resolveArrivals(state: GameState): string[] {
  const messages: string[] = []
  for (const legion of Object.values(state.legions)) {
    if (legion.arriveTurn <= state.turn) messages.push(resolveLegionArrival(state, legion))
  }
  return messages
}

export function resolveLegionArrival(state: GameState, legion: Legion): string {
  const city = state.cities[legion.targetCityId]
  const faction = state.factions[legion.factionId]
  if (!city || !faction || !faction.alive) {
    disbandLegion(state, legion)
    return ''
  }

  // 行军损耗先结算，再判断抵达后的归属
  applyMarchAttrition(state, legion)
  if (legion.militia <= 0 && legion.charIds.length === 0) {
    deleteLegion(state, legion.id)
    addLog(state, faction.name + ' 一支军团在途中损耗殆尽。', 'bad')
    return faction.name + ' 军团损耗殆尽'
  }
  if (legionPower(state, legion) <= 0) {
    deleteLegion(state, legion.id)
    addLog(state, faction.name + ' 一支军团在途中溃散。', 'bad')
    return faction.name + ' 军团溃散'
  }

  if (city.owner === legion.factionId) {
    for (const id of [...legion.charIds]) {
      const character = state.characters[id]
      if (character) moveCharacterToCity(state, character, city.id)
    }
    city.garrison.militia += legion.militia
    deleteLegion(state, legion.id)
    addLog(state, faction.name + ' 援军抵达 ' + city.name + '。', 'info')
    return faction.name + ' 援军抵达 ' + city.name
  }

  // 抵达前外交状态可能变化：停战/结盟则撤回，不强行开战
  if (city.owner) {
    const check = canAttack(state, legion.factionId, city.owner)
    if (!check.ok) {
      const home = state.cities[legion.fromCityId]
      const retreat = home && home.owner === legion.factionId ? home : nearestFriendlyCity(state, legion.fromCityId, legion.factionId)
      for (const id of legion.charIds) {
        const character = state.characters[id]
        if (character) {
          if (retreat) moveCharacterToCity(state, character, retreat.id)
          else removeCharacter(state, character.id, ' 无处可退，不知所踪')
        }
      }
      if (retreat) retreat.garrison.militia += legion.militia
      deleteLegion(state, legion.id)
      addLog(state, faction.name + ' 军团行至 ' + city.name + ' 城下，因' + check.reason + '，撤回 ' + (retreat?.name ?? '荒野') + '。', 'info')
      return '军团撤回'
    }
  }

  if (!city.owner && city.garrison.militia < 50 && charactersInCity(state, city.id).length === 0) {
    city.owner = legion.factionId
    city.loyalty = Math.max(20, Math.min(60, city.loyalty))
    city.garrison.militia += legion.militia
    for (const id of [...legion.charIds]) {
      const character = state.characters[id]
      if (character) moveCharacterToCity(state, character, city.id)
    }
    deleteLegion(state, legion.id)
    if (faction.isPlayer) state.stats.citiesTaken += 1
    addLog(state, faction.name + ' 兵不血刃，接管 ' + city.name + '。', 'good')
    return faction.name + ' 接管 ' + city.name
  }

  const attackPower = legionPower(state, legion)
  const defensePower = cityDefensePower(state, city)
  const winChance = Math.min(0.95, Math.max(0.05, attackPower / Math.max(1, attackPower + defensePower)))
  state.stats.battles += 1
  const attackerWins = nextFloat(state) < winChance

  if (attackerWins) {
    const attackerLoss = Math.min(0.6, 0.15 * Math.sqrt(defensePower / Math.max(1, attackPower)))

    const atk = applyLoss(state, legion.charIds, legion.militia, attackerLoss)
    const defenderIds = charactersInCity(state, city.id).map((c) => c.id)
    const def = applyLoss(state, defenderIds, city.garrison.militia, 0.5)
    for (const id of atk.deaths) removeCharacter(state, id, ' 战死于' + city.name + '城下')
    for (const id of def.deaths) removeCharacter(state, id, ' 战死于城头')

    const oldOwner = city.owner
    if (oldOwner) evacuateCity(state, city, oldOwner)

    city.owner = legion.factionId
    city.loyalty = Math.max(10, city.loyalty - 30)
    city.population = Math.round(city.population * 0.9)
    city.officials = { mayor: null, general: null, sheriff: null }
    city.queue = []
    city.upgrade = null
    city.garrison.militia = atk.militia
    razeBuildings(state, city)
    for (const id of atk.charIds) {
      const character = state.characters[id]
      if (character) moveCharacterToCity(state, character, city.id)
    }
    deleteLegion(state, legion.id)
    if (faction.isPlayer) state.stats.citiesTaken += 1
    if (oldOwner === state.playerId) state.stats.citiesLost += 1

    const defeated = oldOwner ? state.factions[oldOwner]?.name ?? '守军' : '守军'
    addLog(
      state,
      faction.name + ' 攻破 ' + city.name + '，' + defeated + '守军溃散，城池易主。',
      'war',
    )
    return faction.name + ' 攻破 ' + city.name
  }

  const attackerLoss = Math.min(0.6, 0.4 * Math.sqrt(defensePower / Math.max(1, attackPower)))
  const defenderLoss = Math.min(0.3, 0.15 * Math.sqrt(attackPower / Math.max(1, defensePower)))
  const atk = applyLoss(state, legion.charIds, legion.militia, attackerLoss)
  const defenderIds = charactersInCity(state, city.id).map((c) => c.id)
  const def = applyLoss(state, defenderIds, city.garrison.militia, defenderLoss)
  for (const id of atk.deaths) removeCharacter(state, id, ' 战死于' + city.name + '城下')
  for (const id of def.deaths) removeCharacter(state, id, ' 战死于' + city.name + '城头')

  const home = state.cities[legion.fromCityId]
  const retreat = home && home.owner === legion.factionId ? home : nearestFriendlyCity(state, legion.fromCityId, legion.factionId)
  for (const id of atk.charIds) {
    const character = state.characters[id]
    if (!character) continue
    if (retreat) moveCharacterToCity(state, character, retreat.id)
    else removeCharacter(state, character.id, ' 败退途中不知所踪')
  }
  deleteLegion(state, legion.id)
  addLog(state, city.name + ' 守军击退了 ' + faction.name + ' 的进攻。', 'war')
  return city.name + ' 守住了'
}

function disbandLegion(state: GameState, legion: Legion): void {
  const home = state.cities[legion.fromCityId]
  const retreat = home && home.owner === legion.factionId ? home : null
  for (const id of [...legion.charIds]) {
    const character = state.characters[id]
    if (!character) continue
    if (retreat) moveCharacterToCity(state, character, retreat.id)
    else removeCharacter(state, character.id, ' 迷途荒野，不知所踪')
  }
  deleteLegion(state, legion.id)
}
