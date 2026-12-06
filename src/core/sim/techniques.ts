/** 功法学习 / 遗忘（v0.6） */
import type { Character, FactionId, GameState } from '../types'
import { canLearnTechnique, techniqueOf } from '../data/techniques'
import { recipeOf } from '../data/items'
import { addLog } from './log'
import { addHistory } from './characters'

/** 从功法书学习：消耗府库中的功法书，占用一个功法槽 */
export function learnTechniqueFromItem(
  state: GameState,
  factionId: FactionId,
  character: Character,
  itemId: string,
): string | null {
  if (character.factionId !== factionId) return '不是本宗修士'
  const item = state.items[itemId]
  if (!item || item.factionId !== factionId) return '府库中没有这本书'
  const faction = state.factions[factionId]
  if (!faction || !faction.inventory.includes(itemId)) return '这本书不在府库中'
  const recipe = recipeOf(item.recipeKey)
  if (!recipe || recipe.kind !== 'manual' || !recipe.technique) return '这不是功法书'
  const techniqueKey = recipe.technique
  const blocked = canLearnTechnique(character, techniqueKey)
  if (blocked) return blocked
  const def = techniqueOf(techniqueKey)
  if (!def) return '功法失传'

  faction.inventory = faction.inventory.filter((id) => id !== itemId)
  delete state.items[itemId]
  character.techniques = [...(character.techniques ?? []), techniqueKey]
  state.stats.techniquesLearned += 1
  addHistory(state, character, '习得功法 · ' + def.name)
  addLog(state, character.name + ' 研习「' + def.name + '」，功法大成。', 'cult')
  return null
}

/** 遗忘功法：腾出槽位，不返还功法书 */
export function forgetTechnique(
  state: GameState,
  factionId: FactionId,
  character: Character,
  techniqueKey: string,
): string | null {
  if (character.factionId !== factionId) return '不是本宗修士'
  if (!(character.techniques ?? []).includes(techniqueKey)) return '没有习过这门功法'
  const def = techniqueOf(techniqueKey)
  character.techniques = (character.techniques ?? []).filter((key) => key !== techniqueKey)
  addHistory(state, character, '遗忘功法 · ' + (def?.name ?? techniqueKey))
  addLog(state, character.name + ' 散去「' + (def?.name ?? techniqueKey) + '」的修为。', 'info')
  return null
}

/** 直接授予功法（人物线奖励用）；不看功法书，但仍检查境界与槽位 */
export function grantTechnique(state: GameState, character: Character, techniqueKey: string): boolean {
  const blocked = canLearnTechnique(character, techniqueKey)
  if (blocked) return false
  character.techniques = [...(character.techniques ?? []), techniqueKey]
  const def = techniqueOf(techniqueKey)
  addHistory(state, character, '得授功法 · ' + (def?.name ?? techniqueKey))
  addLog(state, character.name + ' 得授「' + (def?.name ?? techniqueKey) + '」。', 'cult')
  return true
}
