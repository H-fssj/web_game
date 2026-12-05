/** 回合推进：抵达 → 城池扩建 → 建造 → 经济 → 修行 → 自动突破 → AI → 事件 → 胜负 */
import type { GameState } from '../types'
import { addLog } from './log'
import { advanceConstruction } from './build'
import { advanceCityUpgrades } from './cityUpgrade'
import { settleEconomy } from './economy'
import { advanceCultivation, autoBreakthrough, tickBuffs } from './cultivation'
import { resolveArrivals } from './combat'
import { runAiFaction } from './ai'
import { rollRandomEvent } from './events'

export interface TurnReport {
  messages: string[]
}

function refreshFactionStatus(state: GameState): void {
  for (const faction of Object.values(state.factions)) {
    const cities = Object.values(state.cities).filter((city) => city.owner === faction.id).length
    const legions = Object.values(state.legions).filter((legion) => legion.factionId === faction.id).length
    const alive = cities > 0 || legions > 0
    if (faction.alive && !alive) {
      faction.alive = false
      addLog(state, faction.name + ' 失去最后一座城池，宗庙倾覆。', 'bad')
    } else if (!faction.alive && alive) {
      faction.alive = true
    }
  }
}

function checkVictory(state: GameState): void {
  if (state.status !== 'playing') return
  const all = Object.values(state.cities)
  const owned = all.filter((city) => city.owner === state.playerId).length
  if (owned === all.length) {
    state.status = 'won'
    state.ending = '一统东域 · 霸业达成'
    addLog(state, '青岚大陆尽归青玄宗，东域一统。', 'good')
    return
  }
  if (owned === 0) {
    state.status = 'lost'
    state.ending = '山门倾覆'
    addLog(state, '青玄宗失去最后一座城池，道统断绝。', 'bad')
    return
  }
  if (state.turn > state.maxTurns) {
    state.status = 'lost'
    state.ending = '百五十年期满 · 天下未定'
    addLog(state, '百五十年期满，东域仍未一统。', 'bad')
  }
}

export function endTurn(state: GameState): TurnReport {
  const messages: string[] = []
  if (state.status !== 'playing') return { messages }

  state.turn += 1

  messages.push(...resolveArrivals(state))
  messages.push(...advanceCityUpgrades(state))
  messages.push(...advanceConstruction(state))
  settleEconomy(state)
  advanceCultivation(state)
  messages.push(...autoBreakthrough(state, state.playerId))
  tickBuffs(state)

  for (const faction of Object.values(state.factions)) {
    if (!faction.alive || !faction.ai) continue
    runAiFaction(state, faction.id)
  }

  rollRandomEvent(state)
  refreshFactionStatus(state)
  checkVictory(state)

  return { messages }
}
