/** 角色生命周期：死亡、迁城、任职查询。集中在一处，避免各处漏清引用。 */
import type { Character, City, CityId, FactionId, GameState, OfficialRole } from '../types'
import { hexDistance } from '../hex'
import { addLog } from './log'

export function roleCharacter(state: GameState, city: City, role: OfficialRole): Character | null {
  const id = city.officials[role]
  if (!id) return null
  const character = state.characters[id]
  if (!character) return null
  if (character.location.kind !== 'city' || character.location.cityId !== city.id) return null
  return character
}

/** 距离最近的同势力城池（排除 exclude） */
export function nearestFriendlyCity(state: GameState, from: CityId, factionId: FactionId): City | null {
  const origin = state.cities[from]
  if (!origin) return null
  let best: City | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const city of Object.values(state.cities)) {
    if (city.id === from || city.owner !== factionId) continue
    const distance = hexDistance(origin.hex, city.hex)
    if (distance < bestDistance) {
      bestDistance = distance
      best = city
    }
  }
  return best
}

export function removeCharacter(state: GameState, id: string, cause: string): void {
  const character = state.characters[id]
  if (!character) return
  delete state.characters[id]
  for (const city of Object.values(state.cities)) {
    for (const role of ['mayor', 'general', 'sheriff'] as OfficialRole[]) {
      if (city.officials[role] === id) city.officials[role] = null
    }
  }
  for (const legion of Object.values(state.legions)) {
    legion.charIds = legion.charIds.filter((cid) => cid !== id)
  }
  state.stats.charsLost += 1
  addLog(state, character.name + cause, 'bad')
}

/**
 * 城池易主/叛乱时，把原属势力的角色迁往最近的本方城池；没有退路则战死。
 * 返回迁走的角色名，便于调用方写日志。
 */
export function evacuateCity(state: GameState, city: City, factionId: FactionId): string[] {
  const refugees = Object.values(state.characters).filter(
    (character) =>
      character.factionId === factionId &&
      character.location.kind === 'city' &&
      character.location.cityId === city.id,
  )
  if (refugees.length === 0) return []
  const refuge = nearestFriendlyCity(state, city.id, factionId)
  const moved: string[] = []
  for (const character of refugees) {
    if (refuge) {
      character.location = { kind: 'city', cityId: refuge.id }
      moved.push(character.name)
    } else {
      removeCharacter(state, character.id, '走投无路，战死于乱军之中')
    }
  }
  if (moved.length > 0) {
    addLog(state, moved.join('、') + ' 退守 ' + (refuge ? refuge.name : '荒野'), 'war')
  }
  return moved
}

/** 把角色放到指定城池，并清理其原来的官职 */
export function moveCharacterToCity(state: GameState, character: Character, cityId: CityId): void {
  character.location = { kind: 'city', cityId }
  for (const city of Object.values(state.cities)) {
    for (const role of ['mayor', 'general', 'sheriff'] as OfficialRole[]) {
      if (city.officials[role] === character.id) city.officials[role] = null
    }
  }
}

export function addHistory(state: GameState, character: Character, text: string): void {
  character.history.unshift({ turn: state.turn, year: state.startYear + state.turn - 1, text })
  if (character.history.length > 12) character.history.length = 12
}
