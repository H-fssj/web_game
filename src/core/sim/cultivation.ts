/** 修行：每年修为增长、年龄、寿元、突破判定 */
import type { Character, GameState, RealmTier, Stage } from '../types'
import { REALMS, nextRealmStep, realmLabel } from '../data/realms'
import { breakthroughPreview, cultivationPreview } from '../selectors'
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

    const lifespan = REALMS[character.realm].lifespan
    if (character.age >= lifespan) {
      removeCharacter(state, character.id, ' 寿元耗尽，坐化于' + placeOf(state, character))
    }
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
    const have = faction.resources.materials[preview.materialTier] ?? 0
    faction.resources.materials[preview.materialTier] = Math.max(0, have - preview.materialCount)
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
      addLog(state, '三道天雷散尽，元婴凝于紫府，' + placeOf(state, character) + ' 上空云开见月。', 'cult')
    }
    return { ok: true, error: null, success: true, died: false, message: '破境成功' }
  }

  state.stats.breakthroughsFailed += 1
  character.exp = Math.floor(character.exp * 0.7)
  character.injuredUntilTurn = state.turn + (preview.tribulation ? 3 : 1)
  addHistory(state, character, '突破失败')

  if (preview.tribulation) {
    if (chance(state, 0.5)) {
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
