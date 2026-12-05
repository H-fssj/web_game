/** 建造队列。所有建造都走这里，保证扣款、槽位、队列规则只有一份实现。 */
import type { BuildingKey, City, FactionId, GameState, OfficialRole } from '../types'
import { BUILDINGS, buildingMaxLevel, buildingTurns } from '../data/buildings'
import { buildOption } from '../selectors'
import { addLog } from './log'

export function advanceConstruction(state: GameState): string[] {
  const messages: string[] = []
  for (const city of Object.values(state.cities)) {
    if (city.queue.length === 0) continue
    const remaining = []
    for (const order of city.queue) {
      order.remainingTurns -= 1
      if (order.remainingTurns > 0) {
        remaining.push(order)
        continue
      }
      city.buildings[order.building] = order.targetLevel
      const name = BUILDINGS[order.building]?.name ?? order.building
      const text = city.name + ' 的「' + name + '」落成，Lv.' + order.targetLevel
      messages.push(text)
      addLog(state, text, 'good')
    }
    city.queue = remaining
  }
  return messages
}

export function startConstruction(
  state: GameState,
  factionId: FactionId,
  city: City,
  key: BuildingKey,
): string | null {
  const def = BUILDINGS[key]
  if (!def) return '没有这种建筑'
  if (city.owner !== factionId) return '不是你的城池'
  const option = buildOption(state, city, key)
  if (option.reason) return option.reason
  const faction = state.factions[factionId]
  if (!faction) return '势力不存在'
  if (faction.resources.stone < option.cost) return '灵石不足'
  faction.resources.stone -= option.cost
  city.queue.push({
    building: key,
    targetLevel: option.nextLevel,
    remainingTurns: option.turns,
    totalTurns: option.turns,
  })
  addLog(
    state,
    city.name + ' 开始营建「' + def.name + '」Lv.' + option.nextLevel + '，需 ' + option.turns + ' 回合',
    'info',
  )
  return null
}

export function cancelConstruction(state: GameState, factionId: FactionId, city: City, index: number): string | null {
  if (city.owner !== factionId) return '不是你的城池'
  const order = city.queue[index]
  if (!order) return '没有这个建造任务'
  const def = BUILDINGS[order.building]
  const refund = def ? Math.round((def.cost[order.targetLevel - 1] ?? 0) * 0.5) : 0
  const faction = state.factions[factionId]
  if (faction) faction.resources.stone += refund
  city.queue.splice(index, 1)
  addLog(state, city.name + ' 取消营建，返还灵石 ' + refund, 'info')
  return null
}

/** 官职变更后的清理：角色离开/死亡时调用 */
export function clearOfficialRefs(state: GameState, characterId: string): void {
  for (const city of Object.values(state.cities)) {
    for (const role of ['mayor', 'general', 'sheriff'] as OfficialRole[]) {
      if (city.officials[role] === characterId) city.officials[role] = null
    }
  }
}

export function maxBuildingLevel(key: BuildingKey): number {
  const def = BUILDINGS[key]
  return def ? buildingMaxLevel(def) : 0
}

export function turnsFor(key: BuildingKey, level: number): number {
  const def = BUILDINGS[key]
  return def ? buildingTurns(def, level) : 1
}
