/**
 * 出兵：把城里的修士与凡兵编成军团，按地形加权最短路计算抵达回合。
 *
 * v0.3 不再「直线飞行」：路径绕开山峰/湖泊/海渊，河流只能走渡口；
 * 沼泽、荒漠、火山、雪原会在行军途中造成损耗。
 */
import type { CityId, FactionId, GameState, HexCoord, Legion } from '../types'
import { canAttack } from '../diplomacy'
import { findPath, pathHazardTiles, pathTerrainSummary } from '../pathfinding'
import { TERRAINS } from '../data/terrain'
import { terrainAtHex } from '../data/map'
import { makeId } from '../state'
import { chance, randInt } from '../rng'
import { addLog } from './log'
import { clearOfficialRefs } from './build'
import { revealFogForFaction } from '../fog'

export const LEGION_SPEED = 6

export interface TravelInfo {
  path: HexCoord[]
  cost: number
  turns: number
  reachable: boolean
  hazardTiles: number
}

export function travelInfo(state: GameState, fromCityId: CityId, toCityId: CityId): TravelInfo {
  const from = state.cities[fromCityId]
  const to = state.cities[toCityId]
  if (!from || !to) return { path: [], cost: Number.POSITIVE_INFINITY, turns: 0, reachable: false, hazardTiles: 0 }
  const result = findPath(from.hex, to.hex)
  return {
    path: result.path,
    cost: result.cost,
    turns: result.turns,
    reachable: result.reachable,
    hazardTiles: pathHazardTiles(result.path),
  }
}

export function travelTurns(state: GameState, fromCityId: CityId, toCityId: CityId): number {
  const info = travelInfo(state, fromCityId, toCityId)
  return info.reachable ? info.turns : 999
}

export interface DispatchResult {
  error: string | null
  legionId: string | null
  arriveTurn: number
}

export interface DispatchOptions {
  /** attack = 出征敌城；reinforce = 驰援己方城池（不触发战斗） */
  intent?: 'attack' | 'reinforce'
}

export function dispatchLegion(
  state: GameState,
  factionId: FactionId,
  fromCityId: CityId,
  toCityId: CityId,
  charIds: string[],
  militia: number,
  options: DispatchOptions = {},
): DispatchResult {
  const fail = (error: string): DispatchResult => ({ error, legionId: null, arriveTurn: 0 })
  const from = state.cities[fromCityId]
  const to = state.cities[toCityId]
  const intent = options.intent ?? 'attack'
  if (!from) return fail('出发城池不存在')
  if (!to) return fail('目标城池不存在')
  if (from.owner !== factionId) return fail('不是你的城池')
  if (from.id === to.id) return fail('目标不能是出发城池')
  if (intent === 'reinforce' && to.owner !== factionId) return fail('只能驰援己方城池')
  if (charIds.length === 0 && militia < 50) return fail('至少需要一名修士或五十凡兵')
  if (militia < 0 || militia > from.garrison.militia) return fail('凡兵数量不合法')

  if (to.id !== from.id && to.owner !== factionId) {
    const check = canAttack(state, factionId, to.owner)
    if (!check.ok) return fail(check.reason ?? '不可出征')
  }

  const validChars = charIds.filter((id) => {
    const character = state.characters[id]
    return (
      !!character &&
      character.factionId === factionId &&
      character.location.kind === 'city' &&
      character.location.cityId === fromCityId
    )
  })
  if (validChars.length !== charIds.length) return fail('有修士不在城中')

  const travel = travelInfo(state, fromCityId, toCityId)
  if (!travel.reachable || travel.path.length === 0) return fail('两城之间没有可通行路线')
  const legionId = makeId(state, 'legion')
  state.legions[legionId] = {
    id: legionId,
    factionId,
    fromCityId,
    targetCityId: toCityId,
    charIds: validChars,
    militia,
    departTurn: state.turn,
    arriveTurn: state.turn + travel.turns,
    path: travel.path,
    moveCost: travel.cost,
  }
  from.garrison.militia -= militia
  for (const id of validChars) {
    const character = state.characters[id]
    if (!character) continue
    character.location = { kind: 'legion', legionId }
    clearOfficialRefs(state, id)
  }

  const names = validChars
    .map((id) => state.characters[id]?.name)
    .filter((name): name is string => !!name)
  const troops = militia > 0 ? '、凡兵 ' + militia : ''
  const terrains = pathTerrainSummary(travel.path)
  addLog(
    state,
    (state.factions[factionId]?.name ?? '势力') +
      (intent === 'reinforce' ? ' 自 ' + from.name + ' 调兵驰援 ' + to.name : ' 自 ' + from.name + ' 发兵 ' + to.name) +
      '：' +
      (names.length > 0 ? names.join('、') : '守备营') +
      troops +
      '，途经 ' +
      (terrains.length > 0 ? terrains.join('、') : '平原') +
      '，预计 ' +
      travel.turns +
      ' 回合后抵达。',
    intent === 'reinforce' ? 'info' : 'war',
  )
  revealFogForFaction(state, factionId)
  return { error: null, legionId, arriveTurn: state.turn + travel.turns }
}

/** 己方城池之间调兵：复用军团行军，抵达后并入驻军。 */
export function dispatchReinforcement(
  state: GameState,
  factionId: FactionId,
  fromCityId: CityId,
  toCityId: CityId,
  charIds: string[],
  militia: number,
): DispatchResult {
  return dispatchLegion(state, factionId, fromCityId, toCityId, charIds, militia, { intent: 'reinforce' })
}

/**
 * 行军损耗：抵达前按路径上的危险地形扣凡兵、伤修士。
 * 只结算一次，保证同一条路不会每回合重复扣。
 */
export function applyMarchAttrition(state: GameState, legion: Legion): string[] {
  const messages: string[] = []
  if (!legion.path || legion.path.length <= 1) return messages
  let hazard = 0
  for (const hex of legion.path) {
    const terrain = TERRAINS[terrainAtHex(hex)]
    hazard += terrain.hazard
  }
  if (hazard <= 0) return messages

  const militiaLost = Math.min(
    legion.militia,
    Math.round(legion.militia * Math.min(0.25, hazard * 4) + randInt(state, 0, Math.max(0, Math.floor(hazard * 10)))),
  )
  if (militiaLost > 0) {
    legion.militia -= militiaLost
    messages.push('行军损耗：凡兵 −' + militiaLost)
  }
  const injureChance = Math.min(0.4, hazard * 3)
  for (const charId of legion.charIds) {
    const character = state.characters[charId]
    if (!character) continue
    if (chance(state, injureChance)) {
      character.injuredUntilTurn = Math.max(character.injuredUntilTurn, state.turn + 1)
      messages.push(character.name + ' 在途中负伤')
    }
  }
  if (messages.length > 0) {
    addLog(
      state,
      (state.factions[legion.factionId]?.name ?? '军团') + ' 穿越险地：' + messages.join('，') + '。',
      'bad',
    )
  }
  return messages
}
