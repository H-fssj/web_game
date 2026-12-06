/**
 * 密战：刺杀与阵前单挑。
 *
 * 两者都要求：
 * - 行动者在己方出发城；
 * - 目标城池处于「详细情报」状态（当前视野或 12 回合内的旧报）；
 * - 双方交战、非盟友。
 *
 * 刺杀失败只伤刺客；单挑是生死斗，败者阵亡。全部随机走 state.rngState。
 */
import type { Character, CharId, City, CityId, FactionId, GameState } from '../types'
import { charPower } from '../selectors'
import { areAllied, diplomacyKey, isAtWar } from '../diplomacy'
import { cityIntelLevel, hasCityDetailIntel } from '../fog'
import { ASSASSINATION_COST, COVERT_INJURY_TURNS } from '../data/victories'
import { stageExpNeed } from '../data/realms'
import { nextFloat } from '../rng'
import { addLog } from './log'
import { addHistory, removeCharacter } from './characters'

export type CovertKind = 'assassinate' | 'duel'

export interface CovertPreview {
  kind: CovertKind
  attacker: Character
  target: Character
  targetCity: City
  chance: number
  cost: number
  reason: string | null
}

export interface CovertResult {
  ok: boolean
  success: boolean
  error: string | null
  message: string
  chance: number
}

function fail(error: string): CovertResult {
  return { ok: false, success: false, error, message: error, chance: 0 }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function traitBonus(character: Character, positive: string[], negative: string[]): number {
  let bonus = 0
  for (const key of character.traits) {
    if (positive.includes(key)) bonus += 0.05
    if (negative.includes(key)) bonus -= 0.04
  }
  return bonus
}

function targetCityOf(state: GameState, target: Character): City | null {
  if (target.location.kind !== 'city') return null
  return state.cities[target.location.cityId] ?? null
}

function baseReason(state: GameState, attacker: Character, target: Character): string | null {
  if (!attacker.factionId) return '行动者不属于任何势力'
  if (!target.factionId) return '目标不属于任何势力'
  if (attacker.factionId === target.factionId) return '不能对同宗出手'
  if (areAllied(state, attacker.factionId, target.factionId)) return '盟友不可密战'
  if (!isAtWar(state, attacker.factionId, target.factionId)) return '尚未宣战，不可密战'
  if (attacker.injuredUntilTurn > state.turn) return '行动者伤势未愈'
  if (attacker.expeditionTurn >= state.turn) return '该修士本回合已经出行过'
  const city = targetCityOf(state, target)
  if (!city) return '目标不在城中'
  const intel = cityIntelLevel(state, city, attacker.factionId)
  if (!hasCityDetailIntel(intel)) return '目标城池情报不足，请先遣探'
  return null
}

function createPreview(
  state: GameState,
  kind: CovertKind,
  attacker: Character,
  target: Character,
): CovertPreview {
  const city = targetCityOf(state, target)
  const reason = baseReason(state, attacker, target)
  const attackPower = Math.max(1, charPower(state, attacker))
  const defendPower = Math.max(1, charPower(state, target))
  const ratio = attackPower / (attackPower + defendPower)
  const intelLevel = city ? cityIntelLevel(state, city, attacker.factionId ?? state.playerId) : 'unknown'
  const intelBonus = intelLevel === 'visible' ? 0.04 : intelLevel === 'full' ? 0.02 : 0
  let chance = 0
  if (kind === 'assassinate') {
    chance = clamp(0.08 + ratio * 0.62 + intelBonus + traitBonus(attacker, ['shadow', 'sword_heart', 'bloodthirsty'], ['frail', 'calm']), 0.05, 0.88)
  } else {
    chance = clamp(0.28 + ratio * 0.55 + intelBonus + traitBonus(attacker, ['sword_heart', 'sword_body', 'bloodthirsty', 'proud'], ['frail', 'inner_demon']), 0.05, 0.92)
  }
  return {
    kind,
    attacker,
    target,
    targetCity: city as City,
    chance,
    cost: kind === 'assassinate' ? ASSASSINATION_COST : 0,
    reason,
  }
}

export function assassinationPreview(state: GameState, assassin: Character, target: Character): CovertPreview {
  return createPreview(state, 'assassinate', assassin, target)
}

export function duelPreview(state: GameState, champion: Character, target: Character): CovertPreview {
  return createPreview(state, 'duel', champion, target)
}

function validateAttacker(state: GameState, factionId: FactionId, fromCityId: CityId, attacker: Character): string | null {
  const from = state.cities[fromCityId]
  if (!from) return '出发城池不存在'
  if (from.owner !== factionId) return '不是你的城池'
  if (attacker.factionId !== factionId) return '不是本宗修士'
  if (attacker.location.kind !== 'city' || attacker.location.cityId !== fromCityId) {
    return '行动者不在出发城中'
  }
  return null
}

function spendAssassinationCost(state: GameState, factionId: FactionId): string | null {
  const faction = state.factions[factionId]
  if (!faction) return '势力不存在'
  if (faction.resources.stone < ASSASSINATION_COST) return '灵石不足（需 ' + ASSASSINATION_COST + '）'
  faction.resources.stone -= ASSASSINATION_COST
  return null
}

export function assassinate(
  state: GameState,
  factionId: FactionId,
  fromCityId: CityId,
  assassinId: CharId,
  targetCharId: CharId,
): CovertResult {
  const assassin = state.characters[assassinId]
  const target = state.characters[targetCharId]
  if (!assassin) return fail('刺客不存在')
  if (!target) return fail('目标不存在')
  const fromError = validateAttacker(state, factionId, fromCityId, assassin)
  if (fromError) return fail(fromError)
  const preview = assassinationPreview(state, assassin, target)
  if (preview.reason) return fail(preview.reason)
  const costError = spendAssassinationCost(state, factionId)
  if (costError) return fail(costError)
  assassin.expeditionTurn = state.turn
  const success = nextFloat(state) < preview.chance
  const city = preview.targetCity
  const attackerFaction = state.factions[factionId]
  const targetFaction = target.factionId ? state.factions[target.factionId] : null
  if (success) {
    const name = target.name
    removeCharacter(state, target.id, ' 在' + city.name + '遇刺身亡')
    city.loyalty = Math.max(0, city.loyalty - 6)
    state.stats.assassinations += 1
    if (attackerFaction && target.factionId) {
      const pair = state.diplomacy[diplomacyKey(factionId, target.factionId)]
      if (pair) pair.relation = Math.max(-100, pair.relation - 10)
    }
    if (attackerFaction) attackerFaction.resources.reputation = Math.max(0, attackerFaction.resources.reputation - 2)
    addHistory(state, assassin, '刺杀' + name + '得手')
    const message = '刺客得手：' + name + ' 在' + city.name + '遇刺身亡。'
    addLog(state, message, 'war')
    return { ok: true, success: true, error: null, message, chance: preview.chance }
  }
  assassin.injuredUntilTurn = Math.max(assassin.injuredUntilTurn, state.turn + COVERT_INJURY_TURNS)
  assassin.loyalty = Math.max(0, assassin.loyalty - 4)
  city.loyalty = Math.min(100, city.loyalty + 2)
  if (attackerFaction && targetFaction) {
    const pair = state.diplomacy[diplomacyKey(factionId, target.factionId as string)]
    if (pair) pair.relation = Math.max(-100, pair.relation - 8)
  }
  if (attackerFaction) attackerFaction.resources.reputation = Math.max(0, attackerFaction.resources.reputation - 4)
  addHistory(state, assassin, '行刺' + city.name + '失手')
  const message = '行刺失手：' + assassin.name + ' 负伤逃回，' + city.name + '守备更严。'
  addLog(state, message, 'bad')
  return { ok: true, success: false, error: null, message, chance: preview.chance }
}

export function duel(
  state: GameState,
  factionId: FactionId,
  fromCityId: CityId,
  championId: CharId,
  targetCharId: CharId,
): CovertResult {
  const champion = state.characters[championId]
  const target = state.characters[targetCharId]
  if (!champion) return fail('挑战者不存在')
  if (!target) return fail('对手不存在')
  const fromError = validateAttacker(state, factionId, fromCityId, champion)
  if (fromError) return fail(fromError)
  const preview = duelPreview(state, champion, target)
  if (preview.reason) return fail(preview.reason)
  champion.expeditionTurn = state.turn
  const success = nextFloat(state) < preview.chance
  const city = preview.targetCity
  const attackerFaction = state.factions[factionId]
  if (success) {
    const name = target.name
    removeCharacter(state, target.id, ' 在' + city.name + '城下单挑败亡')
    champion.loyalty = Math.min(120, champion.loyalty + 8)
    const need = stageExpNeed(champion.realm, champion.stage)
    champion.exp = Math.min(need, champion.exp + Math.round(need * 0.15))
    if (attackerFaction) attackerFaction.resources.reputation = Math.min(100, attackerFaction.resources.reputation + 5)
    state.stats.duelsWon += 1
    addHistory(state, champion, '单挑斩杀' + name)
    const message = '阵前单挑：' + champion.name + ' 斩杀 ' + name + '，敌军胆寒。'
    addLog(state, message, 'war')
    return { ok: true, success: true, error: null, message, chance: preview.chance }
  }
  const championName = champion.name
  removeCharacter(state, champion.id, ' 在' + city.name + '城下单挑败亡')
  target.loyalty = Math.min(120, target.loyalty + 8)
  if (target.factionId) {
    const targetFaction = state.factions[target.factionId]
    if (targetFaction) targetFaction.resources.reputation = Math.min(100, targetFaction.resources.reputation + 3)
  }
  addHistory(state, target, '单挑斩杀' + championName)
  const message = '阵前单挑：' + championName + ' 不敌 ' + target.name + '，战死城下。'
  addLog(state, message, 'bad')
  return { ok: true, success: false, error: null, message, chance: preview.chance }
}
