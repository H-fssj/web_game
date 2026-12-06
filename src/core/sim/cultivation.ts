/** 修行：每年修为增长、年龄、寿元、突破判定、自动/一键突破 */
import type { Character, FactionId, GameState, RealmTier, Stage } from '../types'
import { AUTO_BREAKTHROUGH_MIN_CHANCE, nextRealmStep, realmLabel } from '../data/realms'
import { consumeRequirements } from '../data/materials'
import { breakthroughPreview, breakthroughReadyList, charLifespan, cultivationPreview, modeModifiers } from '../selectors'
import { chance, nextFloat } from '../rng'
import { addLog } from './log'
import { addHistory, removeCharacter } from './characters'

function placeOf(state: GameState, character: Character): string {
  if (character.location.kind !== 'city') return '行军途中'
  return state.cities[character.location.cityId]?.name ?? '荒野'
}

export function advanceCultivation(state: GameState): void {
  for (const character of Object.values(state.characters)) {
    if (!character.factionId) continue
    const faction = state.factions[character.factionId]
    if (!faction || !faction.alive) continue

    const preview = cultivationPreview(state, character)
    character.exp = Math.min(preview.need, character.exp + preview.rate)
    character.age += 1

    if (character.age >= charLifespan(state, character)) {
      removeCharacter(state, character.id, ' 寿元耗尽，坐化于' + placeOf(state, character))
    }
  }
}

/** 回合结束后清理过期增益 */
export function tickBuffs(state: GameState): void {
  for (const character of Object.values(state.characters)) {
    if (character.buffs.length === 0) continue
    character.buffs = character.buffs.filter((buff) => buff.untilTurn > state.turn)
  }
}

export interface BreakthroughOutcome {
  ok: boolean
  error: string | null
  success: boolean
  died: boolean
  message: string
}

export function attemptBreakthrough(state: GameState, character: Character): BreakthroughOutcome {
  const faction = character.factionId ? state.factions[character.factionId] : null
  const fail = (error: string): BreakthroughOutcome => ({ ok: false, error, success: false, died: false, message: error })
  if (!faction) return fail('无主修士不可突破')
  if (!faction.alive) return fail('势力已亡')
  const preview = breakthroughPreview(state, character)
  if (preview.blocked) return fail(preview.blocked)

  faction.resources.stone -= preview.stoneCost
  if (preview.materialTier > 0) {
    const paid = consumeRequirements(faction.resources.materials, [
      { tier: preview.materialTier, count: preview.materialCount },
    ])
    if (!paid) return fail('突破材料不足')
  }

  const success = nextFloat(state) < preview.chance
  if (success) {
    const step = nextRealmStep(character.realm, character.stage)
    if (!step) return fail('已至尽头')
    character.realm = step.tier as RealmTier
    character.stage = step.stage as Stage
    character.exp = 0
    character.injuredUntilTurn = 0
    state.stats.breakthroughs += 1
    addHistory(state, character, '破境 · ' + realmLabel(character.realm, character.stage))
    addLog(state, character.name + ' 破境成功，踏入「' + realmLabel(character.realm, character.stage) + '」。', 'cult')
    if (preview.tribulation) {
      addLog(state, '三道天雷散尽，' + realmLabel(character.realm, character.stage) + '已成，' + placeOf(state, character) + ' 上空云开见月。', 'cult')
    }
    return { ok: true, error: null, success: true, died: false, message: '破境成功' }
  }

  state.stats.breakthroughsFailed += 1
  character.exp = Math.floor(character.exp * 0.7)
  character.injuredUntilTurn = state.turn + (preview.tribulation ? 3 : 1)
  addHistory(state, character, '突破失败')

  if (preview.tribulation) {
    if (chance(state, preview.deathChance)) {
      removeCharacter(state, character.id, ' 渡劫失败，身死道消')
      return { ok: true, error: null, success: false, died: true, message: '渡劫失败，身死道消' }
    }
    addLog(state, character.name + ' 渡劫失败，修为跌落，重伤三回合。', 'bad')
    return { ok: true, error: null, success: false, died: false, message: '渡劫失败，重伤三回合' }
  }

  if (chance(state, 0.1)) character.age += 50
  addLog(state, character.name + ' 突破失败，修为倒退，受伤一回合。', 'bad')
  return { ok: true, error: null, success: false, died: false, message: '突破失败，修为倒退' }
}

function outcomeText(characterName: string, outcome: BreakthroughOutcome): string {
  if (!outcome.ok) return characterName + '：' + (outcome.error ?? '无法突破')
  if (outcome.died) return characterName + '：渡劫身死'
  if (outcome.success) return characterName + '：破境成功'
  return characterName + '：突破失败'
}

/**
 * 回合结算：成功率 ≥20% 且条件满足的弟子自动突破。
 * 只对玩家生效；AI 仍走 sim/ai.ts 的保守策略（docs/08 A7）。
 */
export function autoBreakthrough(state: GameState, factionId: FactionId): string[] {
  if (factionId === state.playerId && !state.autoBreakthrough) return []
  if (factionId === state.playerId && !modeModifiers(state).autoBreakthroughAllowed) return []
  const messages: string[] = []
  const ready = breakthroughReadyList(state, factionId).filter(
    (entry) => entry.preview.chance >= AUTO_BREAKTHROUGH_MIN_CHANCE,
  )
  for (const entry of ready) {
    const character = entry.character
    const preview = breakthroughPreview(state, character)
    if (preview.blocked || preview.chance < AUTO_BREAKTHROUGH_MIN_CHANCE) continue
    const outcome = attemptBreakthrough(state, character)
    messages.push(outcomeText(character.name, outcome))
  }
  if (messages.length > 0 && factionId === state.playerId) {
    addLog(state, '本宗自动突破：' + messages.join('；'), 'cult')
  }
  return messages
}

/**
 * 一键突破：玩家手动触发，遍历所有修为圆满且未被阻塞的弟子（含成功率 <20% 者）。
 * 每次尝试前重新校验资源，资源不足者自动跳过。
 */
export function bulkBreakthrough(state: GameState, factionId: FactionId): string[] {
  const ready = breakthroughReadyList(state, factionId)
  if (ready.length === 0) return ['没有满足突破条件的弟子']
  const messages: string[] = []
  for (const entry of ready) {
    const character = entry.character
    const preview = breakthroughPreview(state, character)
    if (preview.blocked) {
      messages.push(character.name + '：' + preview.blocked)
      continue
    }
    const outcome = attemptBreakthrough(state, character)
    messages.push(outcomeText(character.name, outcome))
  }
  return messages
}

/** 有效寿元，供界面使用 */
export function lifespanOf(state: GameState, character: Character): number {
  return charLifespan(state, character)
}
