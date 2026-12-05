/** 日志：只保留最近 240 条，存档不会无限膨胀 */
import type { GameState, LogEntry, LogKind } from '../types'
import { yearOf } from '../state'

export function addLog(state: GameState, text: string, kind: LogKind = 'info'): void {
  const lastId = state.log.length > 0 ? state.log[state.log.length - 1].id : 0
  const entry: LogEntry = { id: lastId + 1, turn: state.turn, year: yearOf(state), text, kind }
  state.log.push(entry)
  if (state.log.length > 240) state.log.splice(0, state.log.length - 240)
}

export function recentLogs(state: GameState, count = 3): LogEntry[] {
  return state.log.slice(-count)
}
