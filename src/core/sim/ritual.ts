/** 九仙 / 邪祭仪式进度：仙缘入账、城池献祭。 */
import type { CityId, DungeonId, FactionId, GameState } from '../types'
import {
  EVIL_SACRIFICE_GOAL,
  SACRIFICE_BLOOD,
  SACRIFICE_LOYALTY,
  SACRIFICE_MIN_POP,
  SACRIFICE_POP,
} from '../data/victories'
import { addLog } from './log'

/** 首次通关一处秘境，取得一道仙缘；重复通关不再叠加 */
export function grantImmortalSeal(state: GameState, dungeonId: DungeonId, dungeonName: string): boolean {
  if (state.ritual.seals.includes(dungeonId)) return false
  state.ritual.seals.push(dungeonId)
  addLog(
    state,
    '仙缘现世：' + dungeonName + ' 深处得一道仙缘（' + state.ritual.seals.length + '/9）。',
    'good',
  )
  return true
}

/** 邪祭献祭：消耗人口与忠诚换取血值 */
export function sacrificeCity(
  state: GameState,
  factionId: FactionId,
  cityId: CityId,
): string | null {
  const city = state.cities[cityId]
  if (!city) return '城池不存在'
  if (city.owner !== factionId) return '不是你的城池'
  if (state.ritual.blood >= EVIL_SACRIFICE_GOAL) return '邪祭血值已满，等待回合结算'
  if (city.population < SACRIFICE_MIN_POP + SACRIFICE_POP) {
    return '人口不足（献祭后至少保留 ' + SACRIFICE_MIN_POP + ' 人）'
  }
  city.population -= SACRIFICE_POP
  city.loyalty = Math.max(0, city.loyalty - SACRIFICE_LOYALTY)
  state.ritual.blood = Math.min(EVIL_SACRIFICE_GOAL, state.ritual.blood + SACRIFICE_BLOOD)
  state.stats.sacrifices += 1
  addLog(
    state,
    city.name + ' 设坛血祭：' + SACRIFICE_POP + ' 人填入祭坑，血值 +' + SACRIFICE_BLOOD +
      '（' + state.ritual.blood + '/' + EVIL_SACRIFICE_GOAL + '），忠诚 −' + SACRIFICE_LOYALTY + '。',
    'bad',
  )
  return null
}
