/** 迷雾推进与遣探：每回合刷新视野、记录旧报；玩家可花费灵石主动侦察。 */
import type { CityId, FactionId, GameState } from '../types'
import { hexKey } from '../hex'
import {
  cityIntelLevel,
  hasCityDetailIntel,
  revealAround,
  revealFogForFaction,
  visibleHexKeys,
} from '../fog'
import { SCOUT_COST, SCOUT_RADIUS } from '../data/victories'
import { addLog } from './log'

/**
 * 刷新己方迷雾：把城池/军团视野写入 explored，并给当前视野内的非己方城池盖上情报时间戳。
 * 返回新增探明格数。
 */
export function refreshFog(state: GameState, factionId: FactionId = state.playerId): number {
  const added = revealFogForFaction(state, factionId)
  const visible = visibleHexKeys(state, factionId)
  for (const city of Object.values(state.cities)) {
    if (city.owner === factionId) continue
    if (!visible.has(hexKey(city.hex))) continue
    state.intel[city.id] = state.turn
  }
  return added
}

/** 玩家主动遣探：扣灵石，探明目标城周围 4 格并刷新情报 */
export function scoutCity(
  state: GameState,
  factionId: FactionId,
  fromCityId: CityId,
  targetCityId: CityId,
): string | null {
  const from = state.cities[fromCityId]
  const target = state.cities[targetCityId]
  if (!from) return '出发城池不存在'
  if (!target) return '目标城池不存在'
  if (from.owner !== factionId) return '不是你的城池'
  if (target.owner === factionId) return '无需侦察己方城池'
  const faction = state.factions[factionId]
  if (!faction) return '势力不存在'
  if (faction.resources.stone < SCOUT_COST) return '灵石不足（需 ' + SCOUT_COST + '）'
  faction.resources.stone -= SCOUT_COST
  revealAround(state, target.hex, SCOUT_RADIUS)
  state.intel[target.id] = state.turn
  const level = cityIntelLevel(state, target, factionId)
  addLog(
    state,
    '细作自 ' + from.name + ' 潜入 ' + target.name + '，' +
      (hasCityDetailIntel(level) ? '城防与守军尽在掌握。' : '只带回一份模糊的旧报。'),
    'info',
  )
  return null
}
