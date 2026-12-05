/**
 * AI 势力。规则与玩家完全一致：不作弊、不加资源，只是决策更机械。
 * 每个回合最多：建造 1 次、突破 1 人、出兵 1 次、赏赐 1 人。
 */
import type { BuildingKey, City, FactionId, GameState } from '../types'
import { cityDefensePower, charPower, buildOption, officialCandidates, breakthroughPreview, cityUpgradeOption } from '../selectors'
import { charactersInCity } from '../state'
import { stageExpNeed } from '../data/realms'
import { hexDistance } from '../hex'
import { attemptBreakthrough } from './cultivation'
import { startConstruction } from './build'
import { startCityUpgrade } from './cityUpgrade'
import { dispatchLegion } from './movement'
import { roleCharacter } from './characters'
import { addLog } from './log'

const BUILD_PRIORITY: BuildingKey[] = ['manor', 'farm', 'wall', 'school', 'alchemy', 'market', 'granary', 'house', 'spirit', 'forge', 'shield', 'mine']

/** 按优先级补第一座缺的建筑；都补齐了就升等级最低的 */
function chooseBuilding(state: GameState, city: City): BuildingKey | null {
  if (city.queue.length >= 1) return null
  for (const key of BUILD_PRIORITY) {
    if ((city.buildings[key] ?? 0) > 0) continue
    return buildOption(state, city, key).reason ? null : key
  }
  const entries = Object.entries(city.buildings)
    .filter(([, level]) => !!level && level > 0)
    .sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0))
  for (const [key] of entries) {
    if (!buildOption(state, city, key).reason) return key
  }
  return null
}

function maintainOfficials(state: GameState, cities: City[]): void {
  for (const city of cities) {
    for (const role of ['mayor', 'general', 'sheriff'] as const) {
      if (roleCharacter(state, city, role)) continue
      const candidate = officialCandidates(state, city, role).find((c) => c.eligible && !c.reason)
      if (candidate) city.officials[role] = candidate.id
    }
  }
}

function adjustTax(state: GameState, factionId: FactionId, cities: City[]): void {
  const faction = state.factions[factionId]
  if (!faction) return
  for (const city of cities) {
    if (city.loyalty < 45 && city.taxRate > 0.1) city.taxRate = 0.1
    else if (faction.resources.stone < 1200 && city.loyalty > 65 && city.taxRate < 0.15) city.taxRate = 0.15
  }
}

function buildOnce(state: GameState, factionId: FactionId, cities: City[]): void {
  const faction = state.factions[factionId]
  if (!faction) return
  const sorted = [...cities].sort((a, b) => a.level - b.level)
  for (const city of sorted) {
    const key = chooseBuilding(state, city)
    if (!key) continue
    const error = startConstruction(state, factionId, city, key)
    if (!error) return
  }
}

/** 优先扩建人口最接近上限、且家底足够的城 */
function upgradeOnce(state: GameState, factionId: FactionId, cities: City[]): void {
  const faction = state.factions[factionId]
  if (!faction) return
  if (cities.some((city) => city.upgrade)) return
  const sorted = [...cities].sort((a, b) => a.level - b.level)
  for (const city of sorted) {
    const option = cityUpgradeOption(state, city)
    if (option.reason) continue
    if (faction.resources.stone < option.cost * 1.5) continue
    if (!startCityUpgrade(state, factionId, city)) return
  }
}

function breakthroughOnce(state: GameState, factionId: FactionId): void {
  const candidates = Object.values(state.characters)
    .filter((character) => character.factionId === factionId)
    .sort((a, b) => b.realm - a.realm)
  for (const character of candidates) {
    if (character.exp < stageExpNeed(character.realm, character.stage)) continue
    const preview = breakthroughPreview(state, character)
    if (preview.blocked) continue
    if (preview.chance < 0.6) continue
    attemptBreakthrough(state, character)
    return
  }
}

function pickSendChars(state: GameState, city: City): string[] {
  const garrison = charactersInCity(state, city.id).sort((a, b) => charPower(state, b) - charPower(state, a))
  if (garrison.length >= 3) return garrison.slice(1).map((c) => c.id)
  if (garrison.length === 2) return [garrison[1].id]
  return []
}

function considerAttack(state: GameState, factionId: FactionId, cities: City[]): boolean {
  // 同一势力同时只允许一支军团在路上，避免 AI 把家底全送出去
  if (Object.values(state.legions).some((legion) => legion.factionId === factionId)) return false
  let best:
    | { from: City; to: City; charIds: string[]; militia: number; chance: number }
    | null = null

  for (const from of cities) {
    const charIds = pickSendChars(state, from)
    const militia = Math.floor(from.garrison.militia * 0.6)
    if (charIds.length === 0 && militia < 50) continue
    let power = militia / 100
    for (const id of charIds) {
      const character = state.characters[id]
      if (character) power += charPower(state, character)
    }
    if (power <= 0) continue

    for (const to of Object.values(state.cities)) {
      if (to.owner === factionId) continue
      if (hexDistance(from.hex, to.hex) > 8) continue
      const defense = cityDefensePower(state, to)
      const chance = power / Math.max(1, power + defense)
      if (chance < 0.62) continue
      if (!best || chance > best.chance || (chance === best.chance && defense < cityDefensePower(state, best.to))) {
        best = { from, to, charIds, militia, chance }
      }
    }
  }

  if (!best) return false
  const result = dispatchLegion(state, factionId, best.from.id, best.to.id, best.charIds, best.militia)
  return !result.error
}

function awardOnce(state: GameState, factionId: FactionId): void {
  const faction = state.factions[factionId]
  if (!faction || faction.resources.stone < 1500) return
  const unhappy = Object.values(state.characters)
    .filter((character) => character.factionId === factionId && character.loyalty < 55)
    .sort((a, b) => a.loyalty - b.loyalty)[0]
  if (!unhappy) return
  faction.resources.stone -= 300
  unhappy.loyalty = Math.min(120, unhappy.loyalty + 12)
  addLog(state, faction.name + ' 厚赏 ' + unhappy.name + '，其忠诚有所回升。', 'info')
}

export function runAiFaction(state: GameState, factionId: FactionId): void {
  const faction = state.factions[factionId]
  if (!faction || !faction.alive) return
  const cities = Object.values(state.cities).filter((city) => city.owner === factionId)
  if (cities.length === 0) return

  maintainOfficials(state, cities)
  adjustTax(state, factionId, cities)
  buildOnce(state, factionId, cities)
  upgradeOnce(state, factionId, cities)
  breakthroughOnce(state, factionId)
  const attacked = considerAttack(state, factionId, cities)
  if (!attacked) awardOnce(state, factionId)
}


