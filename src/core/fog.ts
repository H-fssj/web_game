/**
 * 战争迷雾与情报（纯查询 / 纯状态写入，不依赖 UI 与 sim）。
 *
 * 规则：
 * - 己方城池提供基础视野，城池等级越高看得越远；都城额外 +1；
 * - 己方军团提供 2 格移动视野；
 * - 只有「探明」过的格会画地形，当前视野内的单位才显示实时情报；
 * - 离开视野后保留旧报（intel 回合），超过保鲜期只能看到模糊城池信息。
 */
import type { City, FactionId, GameState, HexCoord, Legion } from './types'
import { hexKey, hexesWithin } from './hex'
import { MAP_COLS, MAP_ROWS } from './data/map'
import { INTEL_FRESH_TURNS } from './data/victories'

/** 城池基础视野；实际 = 基础 + 城池等级 + 都城 1 */
export const FOG_CITY_SIGHT_BASE = 8
/** 军团移动视野 */
export const FOG_LEGION_SIGHT = 2

export type CityIntelLevel = 'full' | 'visible' | 'stale' | 'explored' | 'unknown'

function inBounds(hex: HexCoord): boolean {
  return hex.c >= 0 && hex.c < MAP_COLS && hex.r >= 0 && hex.r < MAP_ROWS
}

export function citySightRadius(city: Pick<City, 'level' | 'isCapital'>): number {
  return FOG_CITY_SIGHT_BASE + city.level + (city.isCapital ? 1 : 0)
}

/** 把以 center 为圆心、radius 内的格写入已探明集合 */
export function revealAround(state: GameState, center: HexCoord, radius: number): number {
  let added = 0
  for (const hex of hexesWithin(center, radius)) {
    if (!inBounds(hex)) continue
    const key = hexKey(hex)
    if (state.fog[key]) continue
    state.fog[key] = 1
    added += 1
  }
  return added
}

/** 己方城池 + 军团视野写入迷雾；返回新增探明格数 */
export function revealFogForFaction(state: GameState, factionId: FactionId): number {
  let added = 0
  for (const city of Object.values(state.cities)) {
    if (city.owner !== factionId) continue
    added += revealAround(state, city.hex, citySightRadius(city))
  }
  for (const legion of Object.values(state.legions)) {
    if (legion.factionId !== factionId) continue
    added += revealAround(state, legionCurrentHex(legion, state.turn), FOG_LEGION_SIGHT)
  }
  return added
}

/** 当前可见格。每回合 / 渲染时按需计算，不写入存档。 */
export function visibleHexKeys(
  state: GameState,
  factionId: FactionId = state.playerId,
): Set<string> {
  const visible = new Set<string>()
  for (const city of Object.values(state.cities)) {
    if (city.owner !== factionId) continue
    for (const hex of hexesWithin(city.hex, citySightRadius(city))) {
      if (inBounds(hex)) visible.add(hexKey(hex))
    }
  }
  for (const legion of Object.values(state.legions)) {
    if (legion.factionId !== factionId) continue
    for (const hex of hexesWithin(legionCurrentHex(legion, state.turn), FOG_LEGION_SIGHT)) {
      if (inBounds(hex)) visible.add(hexKey(hex))
    }
  }
  return visible
}

export function isHexVisible(state: GameState, hex: HexCoord, factionId: FactionId = state.playerId): boolean {
  return visibleHexKeys(state, factionId).has(hexKey(hex))
}

export function isHexExplored(state: GameState, hex: HexCoord): boolean {
  return !!state.fog[hexKey(hex)]
}

export function exploredCount(state: GameState): number {
  return Object.keys(state.fog).length
}

/** 军团当前所在格：v0.5 优先使用逐格行军的 pathIndex；旧档才按回合插值 */
export function legionCurrentHex(legion: Legion, turn: number): HexCoord {
  const path = legion.path
  if (!path || path.length === 0) {
    return { c: 0, r: 0 }
  }
  if (typeof legion.pathIndex === 'number') {
    const index = Math.max(0, Math.min(path.length - 1, Math.floor(legion.pathIndex)))
    return path[index]
  }
  const span = Math.max(1, legion.arriveTurn - legion.departTurn)
  const progress = Math.max(0, Math.min(1, (turn - legion.departTurn) / span))
  const index = Math.min(path.length - 1, Math.floor(progress * (path.length - 1)))
  return path[index]
}

export function intelAge(state: GameState, city: City): number | null {
  const last = state.intel?.[city.id]
  if (!last || last <= 0) return null
  return Math.max(0, state.turn - last)
}

/**
 * 城池情报等级：
 * full（己方）/ visible（当前视野）/ stale（旧报，12 回合内）/ explored（只知位置）/ unknown。
 */
export function cityIntelLevel(
  state: GameState,
  city: City,
  factionId: FactionId = state.playerId,
  visible?: Set<string>,
): CityIntelLevel {
  if (city.owner === factionId) return 'full'
  const view = visible ?? visibleHexKeys(state, factionId)
  if (view.has(hexKey(city.hex))) return 'visible'
  const age = intelAge(state, city)
  if (age !== null && age <= INTEL_FRESH_TURNS) return 'stale'
  if (state.fog[hexKey(city.hex)]) return 'explored'
  return 'unknown'
}

/** 旧报 / 当前视野都能看到守军；unknown / explored 只能看到大致位置 */
export function hasCityGarrisonIntel(level: CityIntelLevel): boolean {
  return level === 'full' || level === 'visible' || level === 'stale'
}

/** 密战 / 侦察可用的详细情报：当前视野或保鲜期内旧报 */
export function hasCityDetailIntel(level: CityIntelLevel): boolean {
  return level === 'full' || level === 'visible' || level === 'stale'
}

/** 实时情报：只有当前视野能确认城防与建筑 */
export function hasCityLiveIntel(level: CityIntelLevel): boolean {
  return level === 'full' || level === 'visible'
}

export function cityLabel(level: CityIntelLevel, city: City): string {
  if (level === 'unknown') return '未探明'
  if (level === 'explored') return city.name
  return city.name
}

/** UI 展示用：可见格 / 已探明格 / 全图格 */
export function fogStats(state: GameState): { visible: number; explored: number; total: number } {
  return {
    visible: visibleHexKeys(state, state.playerId).size,
    explored: exploredCount(state),
    total: MAP_COLS * MAP_ROWS,
  }
}
