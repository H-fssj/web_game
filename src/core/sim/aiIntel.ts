/**
 * AI 情报（v0.5）。
 *
 * 设计目标：AI 不再全图作弊。它们每回合只能把「自己视野内」的敌城写入
 * state.aiIntel；攻击决策只使用实时或旧报情报，旧报越久越保守。
 * 情报属于势力私有，玩家看不到（只影响 AI 决策），因此不需要额外的迷雾渲染。
 */
import type { AiCityIntel, City, FactionId, GameState } from '../types'
import { charPower, cityBuildingTotals } from '../selectors'
import { charactersInCity } from '../state'
import { CITY_LEVELS } from '../data/cityLevels'
import { TERRAINS } from '../data/terrain'
import { hexDistance } from '../hex'
import { visibleHexKeys } from '../fog'
import { addLog } from './log'

/** AI 旧报保鲜期；超过后视为不知道守军 */
export const AI_INTEL_FRESH_TURNS = 10
/** AI 遣探费用与冷却 */
export const AI_SCOUT_COST = 120
export const AI_SCOUT_MAX_DISTANCE = 12

export interface AiCityKnowledge {
  city: City
  level: 'live' | 'stale'
  age: number
  defense: number
  militia: number
  characters: number
  owner: FactionId | null
}

/**
 * AI 观测用的城防估算：与 cityDefensePower 同源，但不跑完整 cityEconomy（省掉全图资源点扫描）。
 * AI 本来就只能看到旧报，估算略有偏差反而更符合信息不对称。
 */
export function estimateCityDefense(state: GameState, city: City): number {
  const totals = cityBuildingTotals(city)
  const level = CITY_LEVELS[city.level]
  const general = city.officials.general ? state.characters[city.officials.general] : null
  const generalBonus =
    general && general.location.kind === 'city' && general.location.cityId === city.id ? 0.1 * general.realm : 0
  let power = city.garrison.militia / 100
  for (const character of charactersInCity(state, city.id)) power += charPower(state, character)
  return Math.round(
    power * (level.defense + totals.defenseFlat) * (1 + totals.defensePct + generalBonus + TERRAINS[city.terrain].defensePct),
  )
}

function record(state: GameState, factionId: FactionId, city: City): void {
  const bucket = state.aiIntel[factionId] ?? (state.aiIntel[factionId] = {})
  bucket[city.id] = {
    turn: state.turn,
    defense: estimateCityDefense(state, city),
    militia: city.garrison.militia,
    characters: charactersInCity(state, city.id).length,
    owner: city.owner,
  }
}

/** 每回合刷新所有 AI 的视野情报；必须在 AI 行动之前调用 */
export function updateAiIntel(state: GameState): void {
  for (const faction of Object.values(state.factions)) {
    if (faction.isPlayer || !faction.ai || !faction.alive) continue
    const bucket = state.aiIntel[faction.id] ?? (state.aiIntel[faction.id] = {})
    const visible = visibleHexKeys(state, faction.id)
    for (const city of Object.values(state.cities)) {
      if (city.owner === faction.id) continue
      const key = city.hex.c + ',' + city.hex.r
      if (!visible.has(key)) continue
      bucket[city.id] = {
        turn: state.turn,
        defense: estimateCityDefense(state, city),
        militia: city.garrison.militia,
        characters: charactersInCity(state, city.id).length,
        owner: city.owner,
      }
    }
  }
}

/**
 * AI 对某城的认知：当前视野 = live；10 回合内旧报 = stale；否则 null。
 * 旧报的城防按「随时间虚高」估计，让 AI 对陈旧情报更保守，而不是精确作弊。
 */
export function aiCityKnowledge(
  state: GameState,
  factionId: FactionId,
  city: City,
  visible?: Set<string> | null,
): AiCityKnowledge | null {
  if (city.owner === factionId) return null
  const intel: AiCityIntel | undefined = state.aiIntel[factionId]?.[city.id]
  // 本回合已由 updateAiIntel 记录的视野情报：直接复用，避免重复算城防
  if (intel && intel.turn === state.turn) {
    return {
      city,
      level: 'live',
      age: 0,
      defense: intel.defense,
      militia: intel.militia,
      characters: intel.characters,
      owner: intel.owner ?? city.owner,
    }
  }
  const view = visible === null ? null : visible ?? visibleHexKeys(state, factionId)
  const key = city.hex.c + ',' + city.hex.r
  if (view?.has(key)) {
    return {
      city,
      level: 'live',
      age: 0,
      defense: estimateCityDefense(state, city),
      militia: city.garrison.militia,
      characters: charactersInCity(state, city.id).length,
      owner: city.owner,
    }
  }
  if (!intel) return null
  const age = Math.max(0, state.turn - intel.turn)
  if (age > AI_INTEL_FRESH_TURNS) return null
  return {
    city,
    level: 'stale',
    age,
    defense: Math.round(intel.defense * (1 + Math.min(0.4, age * 0.025))),
    militia: intel.militia,
    characters: intel.characters,
    owner: intel.owner,
  }
}

export function aiKnownCities(
  state: GameState,
  factionId: FactionId,
  visible?: Set<string>,
): AiCityKnowledge[] {
  // 有本回合由 updateAiIntel 写入的情报时不再重算视野；只有完全没情报才现场算一次
  const hasIntel = Object.keys(state.aiIntel[factionId] ?? {}).length > 0
  const view = visible ?? (hasIntel ? null : visibleHexKeys(state, factionId))
  const result: AiCityKnowledge[] = []
  for (const city of Object.values(state.cities)) {
    const knowledge = aiCityKnowledge(state, factionId, city, view)
    if (knowledge) result.push(knowledge)
  }
  return result
}

/**
 * AI 遣探：没有可用目标时，花钱买一份最近的敌城情报。
 * 每势力每回合最多一次，且只有真的缺情报时才做。
 */
export function aiScoutOnce(state: GameState, factionId: FactionId): boolean {
  const faction = state.factions[factionId]
  if (!faction || !faction.alive) return false
  if (faction.resources.stone < AI_SCOUT_COST + 500) return false
  const own = Object.values(state.cities).filter((city) => city.owner === factionId)
  if (own.length === 0) return false
  const visible = visibleHexKeys(state, factionId)
  let best: { city: City; distance: number } | null = null
  for (const city of Object.values(state.cities)) {
    if (city.owner === factionId) continue
    if (city.owner && state.diplomacy[[factionId, city.owner].sort().join('|')]?.status !== 'war') {
      // 未交战的目标只在关系很差时侦察
      const pair = state.diplomacy[[factionId, city.owner].sort().join('|')]
      if (!pair || pair.relation > -10) continue
    }
    if (visible.has(city.hex.c + ',' + city.hex.r)) continue
    let distance = Number.POSITIVE_INFINITY
    for (const origin of own) distance = Math.min(distance, hexDistance(origin.hex, city.hex))
    if (distance > AI_SCOUT_MAX_DISTANCE) continue
    if (!best || distance < best.distance) best = { city, distance }
  }
  if (!best) return false
  faction.resources.stone -= AI_SCOUT_COST
  record(state, factionId, best.city)
  addLog(state, faction.name + ' 的细作潜入 ' + best.city.name + '，摸清了守备。', 'info')
  return true
}
