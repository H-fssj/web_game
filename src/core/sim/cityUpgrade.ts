/** 城池扩建：校验 → 扣款 → 工期 → 结算升级。与建筑队列分离，规则只有这一份实现。 */
import type { City, CityLevel, FactionId, GameState } from '../types'
import { CITY_LEVELS } from '../data/cityLevels'
import { cityUpgradeOption } from '../selectors'
import { addLog } from './log'

export function advanceCityUpgrades(state: GameState): string[] {
  const messages: string[] = []
  for (const city of Object.values(state.cities)) {
    if (!city.upgrade) continue
    city.upgrade.remainingTurns -= 1
    if (city.upgrade.remainingTurns > 0) continue
    if (city.level >= 5) {
      city.upgrade = null
      continue
    }
    city.level = (city.level + 1) as CityLevel
    city.loyalty = Math.max(0, city.loyalty - 5)
    city.upgrade = null
    const def = CITY_LEVELS[city.level]
    const text = city.name + ' 扩建完工，升为' + def.name + '（' + def.slots + ' 槽位 · 城防 ' + def.defense.toFixed(1) + '）'
    messages.push(text)
    addLog(state, text, 'good')
  }
  return messages
}

export function startCityUpgrade(state: GameState, factionId: FactionId, city: City): string | null {
  if (city.owner !== factionId) return '不是你的城池'
  const option = cityUpgradeOption(state, city)
  if (option.reason) return option.reason
  const faction = state.factions[factionId]
  if (!faction) return '势力不存在'
  if (faction.resources.stone < option.cost) return '灵石不足'
  faction.resources.stone -= option.cost
  city.upgrade = { remainingTurns: option.turns, totalTurns: option.turns }
  addLog(
    state,
    city.name + ' 开始扩建为' + option.nextName + '，需 ' + option.turns + ' 回合，耗灵石 ' + option.cost + '。',
    'info',
  )
  return null
}

export function clearCityUpgradeRefs(city: City): void {
  city.upgrade = null
}
