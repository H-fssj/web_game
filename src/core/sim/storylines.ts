/** 宗门人物线：触发、选择结算与奖励发放（v0.6） */
import type { Character, FactionId, GameState, Item, ItemQuality, SectCliqueKey } from '../types'
import { STORYLINES, storylineOf, type StorylineChoice } from '../data/storylines'
import { recipeOf } from '../data/items'
import { charPower } from '../selectors'
import { makeId } from '../state'
import { addLog } from './log'

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
import { addHistory } from './characters'
import { grantTechnique } from './techniques'
import { grantSectPolicy } from './policies'

function eligibleCharacter(state: GameState, factionId: FactionId, clique: SectCliqueKey | null): Character | null {
  const members = Object.values(state.characters)
    .filter((character) => character.factionId === factionId)
    .filter((character) => !clique || character.clique === clique)
    .sort((a, b) => charPower(state, b) - charPower(state, a))
  return members[0] ?? null
}

/** 每回合尝试触发一条新人物线；已有未决人物线时不触发 */
export function runStorylineTurn(state: GameState): string[] {
  const messages: string[] = []
  for (const faction of Object.values(state.factions)) {
    if (!faction.alive) continue
    const politics = faction.politics
    if (!politics) continue
    const active = politics.storyline
    if (active) {
      const character = state.characters[active.characterId]
      if (!character || character.factionId !== faction.id) {
        politics.storyline = null
        addLog(state, faction.name + ' 的一桩旧事随当事人离去而无疾而终。', 'info')
      }
      continue
    }
    const completed = new Set(politics.completedStorylines ?? [])
    const def = STORYLINES.find(
      (storyline) => !completed.has(storyline.key) && state.turn >= storyline.minTurn,
    )
    if (!def) continue
    if (def.clique && !Object.values(state.characters).some((c) => c.factionId === faction.id && c.clique === def.clique)) {
      continue
    }
    const character = eligibleCharacter(state, faction.id, def.clique)
    if (!character) continue
    politics.storyline = {
      key: def.key,
      characterId: character.id,
      stage: 0,
      startedTurn: state.turn,
      choices: [],
    }
    const text = '【人物线 · ' + def.name + '】' + faction.name + '：' + def.desc
    addLog(state, text, 'info')
    if (faction.isPlayer) messages.push(text)
  }
  return messages
}

/** 把人物线文本里的 {name} 换成当前角色名 */
export function storylineText(text: string, character: Character | null): string {
  return text.replace(/\{name\}/g, character?.name ?? '当事人')
}

export interface StorylineChoiceView {
  key: string
  label: string
  detail: string
  effects: StorylineChoice['effects']
}

export interface StorylineView {
  key: string
  name: string
  glyph: string
  desc: string
  stageIndex: number
  stageCount: number
  title: string
  text: string
  characterId: string
  characterName: string
  choices: StorylineChoiceView[]
}

export function storylineView(state: GameState, factionId: FactionId): StorylineView | null {
  const politics = state.factions[factionId]?.politics
  const active = politics?.storyline
  if (!active) return null
  const def = storylineOf(active.key)
  if (!def) return null
  const stage = def.stages[active.stage]
  if (!stage) return null
  const character = state.characters[active.characterId] ?? null
  return {
    key: def.key,
    name: def.name,
    glyph: def.glyph,
    desc: def.desc,
    stageIndex: active.stage,
    stageCount: def.stages.length,
    title: stage.title,
    text: storylineText(stage.text, character),
    characterId: active.characterId,
    characterName: character?.name ?? '当事人',
    choices: stage.choices.map((choice) => ({
      key: choice.key,
      label: choice.label,
      detail: storylineText(choice.detail, character),
      effects: choice.effects,
    })),
  }
}

function grantItem(state: GameState, factionId: FactionId, recipeKey: string, quality: ItemQuality): Item | null {
  const recipe = recipeOf(recipeKey)
  const faction = state.factions[factionId]
  if (!recipe || !faction) return null
  const item: Item = {
    id: makeId(state, 'item'),
    factionId,
    recipeKey,
    quality,
    craftedTurn: state.turn,
  }
  state.items[item.id] = item
  faction.inventory.push(item.id)
  return item
}

/** 玩家在宗门面板做出选择：应用效果，推进或结束人物线 */
export function resolveStorylineChoice(
  state: GameState,
  factionId: FactionId,
  choiceKey: string,
): string | null {
  const faction = state.factions[factionId]
  const politics = faction?.politics
  const active = politics?.storyline
  if (!faction || !politics || !active) return '当前没有待决人物线'
  const def = storylineOf(active.key)
  if (!def) return '人物线已失传'
  const stage = def.stages[active.stage]
  if (!stage) return '人物线阶段错误'
  const choice = stage.choices.find((entry) => entry.key === choiceKey)
  if (!choice) return '没有这个选择'
  const character = state.characters[active.characterId] ?? null
  if (!character) return '当事人已不在宗门'

  const effects = choice.effects
  if (effects.stone) {
    faction.resources.stone = Math.max(0, faction.resources.stone + effects.stone)
  }
  if (effects.reputation) {
    faction.resources.reputation = clamp(faction.resources.reputation + effects.reputation, 0, 100)
  }
  if (effects.authority) politics.authority = clamp(politics.authority + effects.authority, 0, 100)
  if (effects.unrest) politics.unrest = clamp(politics.unrest + effects.unrest, 0, 100)
  if (effects.characterLoyalty) {
    character.loyalty = clamp(character.loyalty + effects.characterLoyalty, 0, 120)
  }
  if (effects.clique) {
    for (const [clique, delta] of Object.entries(effects.clique)) {
      politics.cliques[clique as SectCliqueKey] = clamp(
        politics.cliques[clique as SectCliqueKey] + (delta ?? 0),
        0,
        100,
      )
    }
  }

  const rewards: string[] = []
  if (effects.itemRecipe) {
    const item = grantItem(state, factionId, effects.itemRecipe, effects.itemQuality ?? 1)
    if (item) {
      rewards.push('获得「' + (recipeOf(item.recipeKey)?.name ?? item.recipeKey) + '」')
    }
  }
  if (effects.technique) {
    if (grantTechnique(state, character, effects.technique)) {
      rewards.push(character.name + ' 习得功法')
    }
  }
  if (effects.policy) {
    if (grantSectPolicy(state, factionId, effects.policy)) rewards.push('国策已颁布')
  }

  active.choices.push(choiceKey)
  addHistory(state, character, '人物线 · ' + choice.label)
  active.stage += 1

  let completed = false
  if (active.stage >= def.stages.length) {
    politics.completedStorylines = [...(politics.completedStorylines ?? []), def.key]
    politics.storyline = null
    completed = true
    state.stats.storylinesResolved += 1
  }

  const message =
    '【人物线 · ' + def.name + '】' + choice.label +
    (rewards.length > 0 ? '：' + rewards.join('，') : '') +
    (completed ? '。人物线完成。' : '。')
  addLog(state, message, completed ? 'good' : 'info')
  return message
}
