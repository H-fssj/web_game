/**
 * 外交关系的只读查询层。
 *
 * 刻意不依赖 selectors：战力、威望、票型等派生值在 sim/diplomacy.ts 里算，
 * 这里只回答「谁和谁在打仗 / 谁和谁同盟 / 能不能打」这类结构问题，
 * 避免 selectors ↔ sim 循环依赖。
 */
import type { Alliance, DiploPair, FactionId, GameState } from './types'

export function diplomacyKey(a: FactionId, b: FactionId): string {
  return a < b ? a + '|' + b : b + '|' + a
}

export function diploPair(state: GameState, a: FactionId, b: FactionId): DiploPair {
  const pair = state.diplomacy[diplomacyKey(a, b)]
  return pair ?? { relation: 0, status: 'peace', truceUntilTurn: 0, warStartTurn: 0 }
}

export function relationOf(state: GameState, a: FactionId, b: FactionId): number {
  return diploPair(state, a, b).relation
}

export function isAtWar(state: GameState, a: FactionId, b: FactionId): boolean {
  if (a === b) return false
  return diploPair(state, a, b).status === 'war'
}

export function truceRemaining(state: GameState, a: FactionId, b: FactionId): number {
  return Math.max(0, diploPair(state, a, b).truceUntilTurn - state.turn)
}

export function allianceOf(state: GameState, factionId: FactionId): Alliance | null {
  for (const alliance of Object.values(state.alliances)) {
    if (alliance.members.includes(factionId)) return alliance
  }
  return null
}

export function areAllied(state: GameState, a: FactionId, b: FactionId): boolean {
  if (a === b) return true
  const alliance = allianceOf(state, a)
  return !!alliance && alliance.members.includes(b)
}

export function allianceMembers(state: GameState, allianceId: string): FactionId[] {
  return state.alliances[allianceId]?.members ?? []
}

export function isAllianceLeader(state: GameState, factionId: FactionId): boolean {
  const alliance = allianceOf(state, factionId)
  return !!alliance && alliance.leaderId === factionId
}

export function playerAlliance(state: GameState): Alliance | null {
  return allianceOf(state, state.playerId)
}

/** 能否攻击：同势力不行；盟友不行；未宣战不行；停战期不行 */
export function canAttack(
  state: GameState,
  attacker: FactionId,
  defender: FactionId | null,
): { ok: boolean; reason: string | null } {
  if (!defender) return { ok: true, reason: null }
  if (attacker === defender) return { ok: false, reason: '不能攻击自己' }
  if (areAllied(state, attacker, defender)) return { ok: false, reason: '盟友不可攻击，需先退出联盟' }
  if (!isAtWar(state, attacker, defender)) return { ok: false, reason: '尚未宣战，请先在外交页宣战' }
  const truce = truceRemaining(state, attacker, defender)
  if (truce > 0) return { ok: false, reason: '停战期还剩 ' + truce + ' 回合' }
  return { ok: true, reason: null }
}

/** 某势力所有交战方 */
export function enemiesOf(state: GameState, factionId: FactionId): FactionId[] {
  return Object.keys(state.factions).filter(
    (other) => other !== factionId && state.factions[other]?.alive && isAtWar(state, factionId, other),
  )
}

/** 某势力所有盟友（含自己） */
export function alliesOf(state: GameState, factionId: FactionId): FactionId[] {
  const alliance = allianceOf(state, factionId)
  return alliance ? [...alliance.members] : [factionId]
}

