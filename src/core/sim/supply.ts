/**
 * 补给线与截粮道（v0.6）。
 *
 * 每支在外军团都有一条「最近本宗城池」的补给线：
 * - 敌方军团站在补给线相邻格（截击姿态放宽到 2 格）即可截断；
 * - 断粮时补给额外流失，补给归零后大量掉兵、修士负伤；
 * - 断粮军团战力按 55%–90% 结算，攻城与野战都会吃亏；
 * - 截粮姿态（raid）会自动在 4 格内袭击敌军补给线，也可手动下令截粮。
 *
 * 所有计算是确定性的；补给消耗与地形 / 功法相关，不额外掷骰（掉兵除外）。
 */
import type { City, GameState, HexCoord, Legion } from '../types'
import { hexDistance } from '../hex'
import { findPath } from '../pathfinding'
import { areAllied, isAtWar } from '../diplomacy'
import { techniqueBonuses } from '../data/techniques'
import { chance, randInt } from '../rng'
import { addLog } from './log'

/** 与 sim/movement.legionPosition 等价；这里本地实现以避免 selectors → supply → movement → build → selectors 的循环依赖 */
function legionPosition(state: GameState, legion: Legion): HexCoord {
  if (legion.path && legion.path.length > 0) {
    const index = Math.max(0, Math.min(legion.path.length - 1, Math.floor(legion.pathIndex ?? 0)))
    return legion.path[index]
  }
  return state.cities[legion.fromCityId]?.hex ?? { c: 0, r: 0 }
}

export const SUPPLY_MAX = 100
export const SUPPLY_DRAIN_BASE = 5
export const SUPPLY_DRAIN_PER_HEX = 0.5
export const SUPPLY_CUT_DRAIN = 22
export const SUPPLY_REPLENISH = 35
/** 截粮姿态的索敌半径 */
export const RAID_RANGE = 4
/** 截粮姿态每回合自动造成的补给伤害 */
export const RAID_AUTO_DAMAGE = 14
/** 手动截粮一次造成的补给伤害 */
export const RAID_MANUAL_DAMAGE = 24
/** 截断判定：普通军团 1 格，截粮姿态 2 格 */
export const CUT_RANGE = 1
export const RAID_CUT_RANGE = 2

export type SupplyStatus = 'secure' | 'strained' | 'cut' | 'starving'

export interface LegionSupplyView {
  supply: number
  max: number
  sourceCityId: string | null
  sourceCityName: string
  /** 当前位置到补给城的直线格数 */
  distance: number
  path: HexCoord[]
  cutBy: Legion[]
  status: SupplyStatus
  /** 本回合预计补给变化（正为补充，负为消耗） */
  drain: number
  /** 断粮时预计损失的凡兵 */
  attrition: number
  /** 战力修正（0.55–1） */
  powerMod: number
  /** 功法带来的补给消耗减免 */
  techniqueReduction: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function supplyOf(legion: Legion): number {
  return clamp(Number(legion.supply ?? SUPPLY_MAX), 0, SUPPLY_MAX)
}

/** 最近的本宗城池；军团没有补给城时返回 null */
export function nearestSupplyCity(state: GameState, legion: Legion): City | null {
  const current = legionPosition(state, legion)
  let best: City | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const city of Object.values(state.cities)) {
    if (city.owner !== legion.factionId) continue
    const distance = hexDistance(current, city.hex)
    if (distance < bestDistance || (distance === bestDistance && city.id === legion.fromCityId)) {
      bestDistance = distance
      best = city
    }
  }
  return best
}

/** 补给线：当前位置到补给城的真实路径；无城时返回空数组 */
export function legionSupplyPath(state: GameState, legion: Legion): HexCoord[] {
  const city = nearestSupplyCity(state, legion)
  if (!city) return []
  const path = findPath(legionPosition(state, legion), city.hex)
  return path.reachable ? path.path : []
}

/** 截断这条补给线的敌军军团 */
export function supplyCutters(state: GameState, legion: Legion): Legion[] {
  const path = legionSupplyPath(state, legion)
  if (path.length === 0) return []
  const cutters: Legion[] = []
  for (const other of Object.values(state.legions)) {
    if (other.id === legion.id || other.factionId === legion.factionId) continue
    if (!state.factions[other.factionId]?.alive) continue
    if (!isAtWar(state, legion.factionId, other.factionId)) continue
    if (areAllied(state, legion.factionId, other.factionId)) continue
    const range = (other.stance ?? 'march') === 'raid' ? RAID_CUT_RANGE : CUT_RANGE
    const position = legionPosition(state, other)
    // 敌军团站在补给线任一格附近即视为截断
    if (path.slice(1).some((hex) => hexDistance(position, hex) <= range)) cutters.push(other)
  }
  return cutters
}

/** 军团上所有修士的补给减免（取叠加值，封顶 60%） */
export function legionSupplyReduction(state: GameState, legion: Legion): number {
  let reduction = 0
  for (const id of legion.charIds) {
    const character = state.characters[id]
    if (!character) continue
    reduction += techniqueBonuses(character).supplyPct
  }
  return Math.min(0.6, reduction)
}

/** 汇总一支军团的完整补给状态；UI 与结算共用 */
export function legionSupplyView(state: GameState, legion: Legion): LegionSupplyView {
  const supply = supplyOf(legion)
  const city = nearestSupplyCity(state, legion)
  const path = city ? legionSupplyPath(state, legion) : []
  const cutBy = supplyCutters(state, legion)
  const distance = city ? hexDistance(legionPosition(state, legion), city.hex) : 999
  const reduction = legionSupplyReduction(state, legion)
  let drain = 0
  if (!city) {
    drain = -SUPPLY_CUT_DRAIN
  } else if (distance <= 1) {
    drain = SUPPLY_REPLENISH
  } else {
    drain = -(SUPPLY_DRAIN_BASE + Math.min(20, distance * SUPPLY_DRAIN_PER_HEX) + (cutBy.length > 0 ? SUPPLY_CUT_DRAIN : 0))
    drain = Math.round(drain * (1 - reduction))
  }
  const status: SupplyStatus =
    supply <= 0 ? 'starving' : cutBy.length > 0 ? 'cut' : supply < 35 ? 'strained' : 'secure'
  const powerMod = status === 'starving' ? 0.55 : status === 'cut' ? 0.78 : status === 'strained' ? 0.9 : 1
  return {
    supply,
    max: SUPPLY_MAX,
    sourceCityId: city?.id ?? null,
    sourceCityName: city?.name ?? '无补给城',
    distance,
    path,
    cutBy,
    status,
    drain,
    attrition: status === 'starving' ? Math.max(1, Math.round(legion.militia * 0.08)) : 0,
    powerMod,
    techniqueReduction: reduction,
  }
}

/** 战力修正：给 selectors.legionPower 使用，避免 UI 与结算不一致 */
export function legionSupplyPowerMod(state: GameState, legion: Legion): number {
  return legionSupplyView(state, legion).powerMod
}

/** 手动截粮：己方军团在 4 格内截击敌军补给线 */
export function raidSupplyLine(
  state: GameState,
  factionId: string,
  legionId: string,
  targetLegionId: string,
): string | null {
  const legion = state.legions[legionId]
  if (!legion) return '军团不存在'
  if (legion.factionId !== factionId) return '不是你的军团'
  const target = state.legions[targetLegionId]
  if (!target) return '目标军团不存在'
  if (target.factionId === factionId) return '不能截自己的粮道'
  if (!isAtWar(state, factionId, target.factionId)) return '尚未与目标势力交战'
  if (areAllied(state, factionId, target.factionId)) return '盟友的粮道不可截'
  const distance = hexDistance(legionPosition(state, legion), legionPosition(state, target))
  if (distance > RAID_RANGE) return '距离太远（需在 ' + RAID_RANGE + ' 格内）'
  target.supply = clamp(supplyOf(target) - RAID_MANUAL_DAMAGE, 0, SUPPLY_MAX)
  legion.stance = 'raid'
  if (factionId === state.playerId) state.stats.supplyRaids += 1
  addLog(
    state,
    (state.factions[factionId]?.name ?? '军团') + ' 在 ' + distance + ' 格外截断 ' +
      (state.factions[target.factionId]?.name ?? '敌军') + ' 的粮道，敌军团补给 −' + RAID_MANUAL_DAMAGE + '。',
    'war',
  )
  return null
}

export interface SupplyTickResult {
  messages: string[]
}

/**
 * 每回合结算：补充 / 消耗 / 截粮 / 断粮掉兵。
 * 在行军与野战之后调用，保证「这一回合被截断」立即生效。
 */
export function tickLegionSupply(state: GameState): SupplyTickResult {
  const messages: string[] = []
  for (const legion of Object.values(state.legions).sort((a, b) => a.id.localeCompare(b.id))) {
    if (!state.legions[legion.id]) continue
    const faction = state.factions[legion.factionId]
    if (!faction?.alive) continue
    const view = legionSupplyView(state, legion)
    const before = view.supply
    const after = clamp(before + view.drain, 0, SUPPLY_MAX)
    legion.supply = after

    const isPlayer = legion.factionId === state.playerId
    if (view.status === 'cut' && isPlayer) {
      messages.push('「' + faction.name + '」一支军团粮道被截（' + view.cutBy.map((entry) => state.factions[entry.factionId]?.name ?? '敌军').join('、') + '），补给 ' + Math.round(after) + '/100')
    }
    if (before > 0 && after <= 0) {
      addLog(state, faction.name + ' 一支军团断粮，军心浮动。', 'bad')
    }
    if (after <= 0) {
      let lost = 0
      if (legion.militia > 0) {
        lost = Math.min(legion.militia, Math.max(1, Math.round(legion.militia * 0.08)))
        legion.militia -= lost
        state.stats.supplyLosses += lost
      }
      const wounded = legion.charIds
        .map((id) => state.characters[id])
        .filter((character): character is NonNullable<typeof character> => !!character)
      if (wounded.length > 0 && chance(state, 0.25)) {
        const victim = wounded[randInt(state, 0, wounded.length - 1)]
        victim.injuredUntilTurn = Math.max(victim.injuredUntilTurn, state.turn + 1)
        if (isPlayer) messages.push(victim.name + ' 因断粮负伤')
      }
      if (lost > 0) {
        addLog(state, faction.name + ' 军团断粮，凡兵 −' + lost + '。', 'bad')
        if (isPlayer) messages.push('断粮：' + faction.name + ' 凡兵 −' + lost)
      }
    }
  }

  // 截粮姿态自动袭击附近敌军
  messages.push(...resolveAutoRaids(state))
  return { messages }
}

/** 截粮姿态：每回合对 4 格内最近的敌军补给线造成一次自动伤害 */
export function resolveAutoRaids(state: GameState): string[] {
  const messages: string[] = []
  for (const legion of Object.values(state.legions).sort((a, b) => a.id.localeCompare(b.id))) {
    if ((legion.stance ?? 'march') !== 'raid') continue
    if (!state.legions[legion.id]) continue
    const position = legionPosition(state, legion)
    const candidates = Object.values(state.legions)
      .filter((other) => other.id !== legion.id && other.factionId !== legion.factionId)
      .filter((other) => isAtWar(state, legion.factionId, other.factionId) && !areAllied(state, legion.factionId, other.factionId))
      .map((other) => ({ other, distance: hexDistance(position, legionPosition(state, other)) }))
      .filter((entry) => entry.distance <= RAID_RANGE)
      .sort((a, b) => a.distance - b.distance || a.other.id.localeCompare(b.other.id))
    const target = candidates[0]?.other
    if (!target) continue
    target.supply = clamp(supplyOf(target) - RAID_AUTO_DAMAGE, 0, SUPPLY_MAX)
    if (legion.factionId === state.playerId) {
      state.stats.supplyRaids += 1
      messages.push('军团截粮得手：敌军补给 −' + RAID_AUTO_DAMAGE)
    }
    addLog(
      state,
      (state.factions[legion.factionId]?.name ?? '军团') + ' 以截粮姿态袭扰 ' +
        (state.factions[target.factionId]?.name ?? '敌军') + ' 粮道，敌补给 −' + RAID_AUTO_DAMAGE + '。',
      'war',
    )
  }
  return messages
}
