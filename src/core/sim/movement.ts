/**
 * 行军：把城里的修士与凡兵编成军团，按地形加权最短路逐格推进。
 *
 * v0.5 不再「按抵达回合瞬移」：
 * - 每个回合军团消耗 6 点移动力，沿 path 逐格前进，pathIndex 记录当前格；
 * - 每进入一格立即结算该格地形风险；
 * - 主动截击姿态（intercept）会在 3 格内锁定敌军军团，靠拢后由 combat.resolveInterceptions 打野战。
 */
import type { CityId, FactionId, GameState, HexCoord, Legion, LegionStance } from '../types'
import { canAttack } from '../diplomacy'
import { LEGION_MOVE_POINTS, findPath, pathHazardTiles, pathTerrainSummary } from '../pathfinding'
import { TERRAINS } from '../data/terrain'
import { terrainAtHex } from '../data/map'
import { hexDistance } from '../hex'
import { makeId } from '../state'
import { chance, randInt } from '../rng'
import { addLog } from './log'
import { clearOfficialRefs } from './build'
import { revealFogForFaction } from '../fog'

export const LEGION_SPEED = LEGION_MOVE_POINTS
/** 主动截击的索敌半径（格） */
export const INTERCEPT_RANGE = 3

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
  stance?: LegionStance
}

export function legionPathIndex(legion: Legion): number {
  const max = Math.max(0, (legion.path?.length ?? 1) - 1)
  return Math.max(0, Math.min(max, Math.floor(legion.pathIndex ?? 0)))
}

/** 军团当前所在格；旧档 / 空路径时退回起点城 */
export function legionPosition(state: GameState, legion: Legion): HexCoord {
  const index = legionPathIndex(legion)
  if (legion.path && legion.path.length > 0) return legion.path[index]
  return state.cities[legion.fromCityId]?.hex ?? { c: 0, r: 0 }
}

export function legionRemainingCost(legion: Legion): number {
  if (!legion.path || legion.path.length === 0) return 0
  let cost = 0
  for (let i = legionPathIndex(legion) + 1; i < legion.path.length; i++) {
    cost += TERRAINS[terrainAtHex(legion.path[i])].moveCost
  }
  return cost
}

export function legionEta(state: GameState, legion: Legion): number {
  return state.turn + Math.max(1, Math.ceil(legionRemainingCost(legion) / LEGION_SPEED))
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
  if (validChars.some((id) => state.ritual.ascension.charId === id)) {
    return fail('飞升闭关中的修士不可出行')
  }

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
    pathIndex: 0,
    stance: options.stance ?? 'march',
    interceptTargetId: null,
    supply: 100,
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

/** 切换军团姿态：march 直奔目标，intercept 主动索敌 */
export function setLegionStance(
  state: GameState,
  factionId: FactionId,
  legionId: string,
  stance: LegionStance,
): string | null {
  const legion = state.legions[legionId]
  if (!legion) return '军团不存在'
  if (legion.factionId !== factionId) return '不是你的军团'
  if (stance !== 'march' && stance !== 'intercept') return '姿态不合法'
  legion.stance = stance
  if (stance === 'march') legion.interceptTargetId = null
  addLog(
    state,
    (state.factions[factionId]?.name ?? '势力') + ' 军团改为' + (stance === 'intercept' ? '主动截击' : '直奔目标') + '。',
    'info',
  )
  return null
}

/** 行军途中改道；目标可以是敌城（需可攻击）或己方城池（驰援） */
export function redirectLegion(
  state: GameState,
  factionId: FactionId,
  legionId: string,
  toCityId: CityId,
): string | null {
  const legion = state.legions[legionId]
  if (!legion) return '军团不存在'
  if (legion.factionId !== factionId) return '不是你的军团'
  const target = state.cities[toCityId]
  if (!target) return '目标城池不存在'
  const current = legionPosition(state, legion)
  if (target.owner !== factionId) {
    const check = canAttack(state, factionId, target.owner)
    if (!check.ok) return check.reason ?? '不可前往'
  }
  const path = findPath(current, target.hex)
  if (!path.reachable || path.path.length === 0) return '没有可通行路线'
  legion.targetCityId = toCityId
  legion.path = path.path
  legion.pathIndex = 0
  legion.moveCost = path.cost
  legion.arriveTurn = state.turn + path.turns
  legion.interceptTargetId = null
  addLog(
    state,
    (state.factions[factionId]?.name ?? '势力') + ' 军团改道前往 ' + target.name + '。',
    'war',
  )
  return null
}

/**
 * 索敌与改道：intercept 姿态下，3 格内出现交战方军团就靠拢；
 * 目标消失后自动回到原目标城。所有路径都走 findPath 缓存，开销可控。
 */
function prepareInterceptPath(state: GameState, legion: Legion): void {
  if ((legion.stance ?? 'march') !== 'intercept') return
  const current = legionPosition(state, legion)
  const near = Object.values(state.legions)
    .filter((other) => other.id !== legion.id && other.factionId !== legion.factionId)
    .filter((other) => (state.factions[other.factionId]?.alive ?? false))
    .filter((other) => {
      const pair = state.diplomacy[[legion.factionId, other.factionId].sort().join('|')]
      return !!pair && pair.status === 'war'
    })
    .map((other) => ({ other, distance: hexDistance(current, legionPosition(state, other)) }))
    .filter((entry) => entry.distance <= INTERCEPT_RANGE)
    .sort((a, b) => a.distance - b.distance || a.other.id.localeCompare(b.other.id))[0]

  if (near) {
    const targetHex = legionPosition(state, near.other)
    const path = findPath(current, targetHex)
    if (path.reachable && path.path.length > 1) {
      legion.path = path.path
      legion.pathIndex = 0
      legion.moveCost = path.cost
      legion.arriveTurn = state.turn + path.turns
      legion.interceptTargetId = near.other.id
      return
    }
  }

  legion.interceptTargetId = null
  const target = state.cities[legion.targetCityId]
  if (!target) return
  const path = findPath(current, target.hex)
  if (!path.reachable || path.path.length === 0) return
  const last = path.path[path.path.length - 1]
  const currentLast = legion.path[legion.path.length - 1]
  if (!currentLast || currentLast.c !== last.c || currentLast.r !== last.r) {
    legion.path = path.path
    legion.pathIndex = 0
    legion.moveCost = path.cost
    legion.arriveTurn = state.turn + path.turns
  }
}

/** 行军损耗：进入某一格时立即结算该格风险；只结算一次，不按整条路径重复扣 */
export function applyMarchStepAttrition(state: GameState, legion: Legion, hex: HexCoord): string[] {
  const terrain = TERRAINS[terrainAtHex(hex)]
  if (terrain.hazard <= 0) return []
  const messages: string[] = []
  const militiaLost = Math.min(
    legion.militia,
    Math.round(legion.militia * terrain.hazard * 0.015) + randInt(state, 0, Math.max(1, Math.floor(terrain.hazard * 2))),
  )
  if (militiaLost > 0) {
    legion.militia -= militiaLost
    messages.push('凡兵 −' + militiaLost + '（' + terrain.name + '）')
  }
  if (chance(state, Math.min(0.35, terrain.hazard * 0.06))) {
    const candidates = legion.charIds.map((id) => state.characters[id]).filter((character) => !!character)
    if (candidates.length > 0) {
      const victim = candidates[randInt(state, 0, candidates.length - 1)]
      victim.injuredUntilTurn = Math.max(victim.injuredUntilTurn, state.turn + 1)
      messages.push(victim.name + ' 负伤')
    }
  }
  if (messages.length > 0) {
    addLog(
      state,
      (state.factions[legion.factionId]?.name ?? '军团') + ' 穿越' + terrain.name + '：' + messages.join('，') + '。',
      'bad',
    )
  }
  return messages
}

/** 旧接口：一次性结算整条路径风险（保留给外部调用 / 旧测试） */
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
  return messages
}

export interface MarchReport {
  messages: string[]
  movedLegions: string[]
}

/**
 * 每回合推进所有军团。只负责移动与损耗；抵达结算在 combat.resolveArrivals，
 * 军团拦截在 combat.resolveInterceptions。
 */
export function advanceLegionsMovement(state: GameState): MarchReport {
  const messages: string[] = []
  const movedLegions: string[] = []
  const legions = Object.values(state.legions).sort((a, b) => a.id.localeCompare(b.id))
  for (const legion of legions) {
    if (!state.legions[legion.id]) continue
    const faction = state.factions[legion.factionId]
    if (!faction || !faction.alive) continue
    if (!legion.path || legion.path.length === 0) continue
    prepareInterceptPath(state, legion)
    let points = LEGION_SPEED
    let index = legionPathIndex(legion)
    let moved = 0
    while (index < legion.path.length - 1 && points > 0) {
      const next = legion.path[index + 1]
      const terrain = TERRAINS[terrainAtHex(next)]
      if (!terrain.passable) break
      if (terrain.moveCost > points) break
      points -= terrain.moveCost
      index += 1
      moved += 1
      messages.push(...applyMarchStepAttrition(state, legion, next))
    }
    legion.pathIndex = index
    if (moved > 0) movedLegions.push(legion.id)
  }
  return { messages, movedLegions }
}

export function legionInRange(state: GameState, legion: Legion, radius: number): Legion[] {
  const current = legionPosition(state, legion)
  return Object.values(state.legions).filter(
    (other) => other.id !== legion.id && hexDistance(current, legionPosition(state, other)) <= radius,
  )
}
