/** 出兵：把城里的修士与凡兵编成军团，按距离计算抵达回合 */
import type { CityId, FactionId, GameState } from '../types'
import { hexDistance } from '../hex'
import { makeId } from '../state'
import { addLog } from './log'
import { clearOfficialRefs } from './build'

export const LEGION_SPEED = 2

export function travelTurns(state: GameState, fromCityId: CityId, toCityId: CityId): number {
  const from = state.cities[fromCityId]
  const to = state.cities[toCityId]
  if (!from || !to) return 1
  return Math.max(1, Math.ceil(hexDistance(from.hex, to.hex) / LEGION_SPEED))
}

export interface DispatchResult {
  error: string | null
  legionId: string | null
  arriveTurn: number
}

export function dispatchLegion(
  state: GameState,
  factionId: FactionId,
  fromCityId: CityId,
  toCityId: CityId,
  charIds: string[],
  militia: number,
): DispatchResult {
  const fail = (error: string): DispatchResult => ({ error, legionId: null, arriveTurn: 0 })
  const from = state.cities[fromCityId]
  const to = state.cities[toCityId]
  if (!from) return fail('出发城池不存在')
  if (!to) return fail('目标城池不存在')
  if (from.owner !== factionId) return fail('不是你的城池')
  if (charIds.length === 0 && militia < 50) return fail('至少需要一名修士或五十凡兵')
  if (militia < 0 || militia > from.garrison.militia) return fail('凡兵数量不合法')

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

  const travel = travelTurns(state, fromCityId, toCityId)
  const legionId = makeId(state, 'legion')
  state.legions[legionId] = {
    id: legionId,
    factionId,
    fromCityId,
    targetCityId: toCityId,
    charIds: validChars,
    militia,
    departTurn: state.turn,
    arriveTurn: state.turn + travel,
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
  addLog(
    state,
    (state.factions[factionId]?.name ?? '势力') +
      ' 自 ' +
      from.name +
      ' 发兵 ' +
      (names.length > 0 ? names.join('、') : '守备营') +
      troops +
      '，进军 ' +
      to.name +
      '，预计 ' +
      travel +
      ' 回合后抵达。',
    'war',
  )
  return { error: null, legionId, arriveTurn: state.turn + travel }
}
