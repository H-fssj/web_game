/** 九仙 / 邪祭 / 飞升仪式进度：仙缘入账、血祭、飞升闭关。 */
import type { CharId, CityId, DungeonId, FactionId, GameState } from '../types'
import {
  ASCENSION_MATERIAL_COUNT,
  ASCENSION_MATERIAL_TIER,
  ASCENSION_STONE,
  ASCENSION_TURNS,
  ASCENSION_TRIBULATION_CHANCE,
  EVIL_SACRIFICE_GOAL,
  NINE_IMMORTALS_GOAL,
  SACRIFICE_CITY_COOLDOWN,
} from '../data/victories'
import { consumeRequirements } from '../data/materials'
import { ascensionPreview, sacrificeQuote } from '../selectors'
import { nextFloat } from '../rng'
import { relationKey } from '../data/factions'
import { addLog } from './log'
import { addHistory } from './characters'

/** 首次通关一处秘境，取得一道仙缘；重复通关不再叠加 */
export function grantImmortalSeal(state: GameState, dungeonId: DungeonId, dungeonName: string): boolean {
  if (state.ritual.seals.includes(dungeonId)) return false
  state.ritual.seals.push(dungeonId)
  addLog(
    state,
    '仙缘现世：' + dungeonName + ' 深处得一道仙缘（' + state.ritual.seals.length + '/' + NINE_IMMORTALS_GOAL + '）。',
    'good',
  )
  return true
}

/**
 * 邪祭献祭（v0.5 重做）：
 * - 必须建有血祭坛；
 * - 每回合全局一次，同一座城 4 回合冷却；
 * - 人口 / 忠诚成本随血值递增；
 * - 有概率反噬，且每次都会拉低全城忠诚、声望与天下关系。
 */
export function sacrificeCity(
  state: GameState,
  factionId: FactionId,
  cityId: CityId,
): string | null {
  const city = state.cities[cityId]
  if (!city) return '城池不存在'
  if (city.owner !== factionId) return '不是你的城池'
  const quote = sacrificeQuote(state, city, factionId)
  if (!quote.allowed) return quote.reason
  const faction = state.factions[factionId]
  if (!faction) return '势力不存在'

  city.population = Math.max(0, city.population - quote.popCost)
  city.loyalty = Math.max(0, city.loyalty - quote.loyaltyCost)
  city.ritualCooldownUntilTurn = state.turn + SACRIFICE_CITY_COOLDOWN
  state.ritual.lastSacrificeTurn = state.turn
  state.stats.sacrifices += 1
  faction.resources.reputation = Math.max(0, faction.resources.reputation - 5)

  const backlash = nextFloat(state) < quote.backlashChance
  const gained = backlash ? Math.floor(quote.bloodGain / 2) : quote.bloodGain
  state.ritual.blood = Math.min(EVIL_SACRIFICE_GOAL, state.ritual.blood + gained)

  // 天下震动：全宗忠诚下降，其他势力关系恶化；血值越高越是众矢之的
  for (const ownCity of Object.values(state.cities)) {
    if (ownCity.owner !== factionId) continue
    ownCity.loyalty = Math.max(0, ownCity.loyalty - 2)
  }
  const relationHit = state.ritual.blood >= 6000 ? 6 : state.ritual.blood >= 3000 ? 5 : 4
  for (const other of Object.values(state.factions)) {
    if (other.id === factionId) continue
    const pair = state.diplomacy[relationKey(factionId, other.id)]
    if (pair) pair.relation = Math.max(-100, pair.relation - relationHit)
  }

  if (backlash) {
    state.stats.sacrificeBacklashes += 1
    const victim = Object.values(state.characters)
      .filter((character) => character.factionId === factionId)
      .sort((a, b) => a.loyalty - b.loyalty)[0]
    if (victim) {
      victim.injuredUntilTurn = Math.max(victim.injuredUntilTurn, state.turn + 2)
      victim.loyalty = Math.max(0, victim.loyalty - 10)
      addHistory(state, victim, '血祭反噬，重伤')
    }
    for (const ownCity of Object.values(state.cities)) {
      if (ownCity.owner === factionId) ownCity.loyalty = Math.max(0, ownCity.loyalty - 2)
    }
    addLog(
      state,
      city.name + ' 血祭反噬：祭坛崩裂，' + quote.popCost + ' 人填入祭坑，血值仅 +' + gained +
        '（' + state.ritual.blood + '/' + EVIL_SACRIFICE_GOAL + '）' +
        (victim ? '，' + victim.name + ' 重伤' : '') + '。',
      'bad',
    )
    return null
  }

  addLog(
    state,
    city.name + ' 设坛血祭：' + quote.popCost + ' 人填入祭坑，血值 +' + gained +
      '（' + state.ritual.blood + '/' + EVIL_SACRIFICE_GOAL + '），忠诚 −' + quote.loyaltyCost +
      '，天下关系 −' + relationHit + '。',
    'bad',
  )
  return null
}

/**
 * 开启白日飞升：消耗 20000 灵石、9 份 5 阶材料与 60 声望，闭关 3 回合。
 * 飞升不是即时胜利，期间会遭天劫；完成后由 checkVictory 统一判胜。
 */
export function startAscension(
  state: GameState,
  factionId: FactionId,
  charId: CharId,
): string | null {
  const character = state.characters[charId]
  if (!character) return '修士不存在'
  if (character.factionId !== factionId) return '不是本宗修士'
  const preview = ascensionPreview(state, character)
  if (preview.blocked) return preview.blocked
  const faction = state.factions[factionId]
  if (!faction) return '势力不存在'
  faction.resources.stone -= ASCENSION_STONE
  if (
    !consumeRequirements(faction.resources.materials, [
      { tier: ASCENSION_MATERIAL_TIER, count: ASCENSION_MATERIAL_COUNT },
    ])
  ) {
    faction.resources.stone += ASCENSION_STONE
    return '5 阶材料不足'
  }
  state.ritual.ascension = {
    charId,
    startedTurn: state.turn,
    completeTurn: state.turn + ASCENSION_TURNS,
    tribulations: 0,
  }
  addHistory(state, character, '闭关飞升')
  addLog(
    state,
    character.name + ' 于 ' + (character.location.kind === 'city' ? state.cities[character.location.cityId]?.name ?? '山门' : '山门') +
      ' 闭关飞升，预计 ' + ASCENSION_TURNS + ' 回合后破关。',
    'cult',
  )
  return null
}

/** 每回合推进飞升仪式；天劫只伤人，不会直接打断，最终由 checkVictory 判胜 */
export function advanceAscension(state: GameState): string[] {
  const ascension = state.ritual.ascension
  if (!ascension?.charId) return []
  const character = state.characters[ascension.charId]
  if (!character || character.factionId !== state.playerId) {
    state.ritual.ascension = { charId: null, startedTurn: 0, completeTurn: 0, tribulations: 0 }
    addLog(state, '飞升仪式因施法者陨落或离宗而中断。', 'bad')
    return []
  }
  if (state.turn <= ascension.startedTurn) return []
  const messages: string[] = []
  if (nextFloat(state) < ASCENSION_TRIBULATION_CHANCE) {
    ascension.tribulations += 1
    character.injuredUntilTurn = Math.max(character.injuredUntilTurn, state.turn + 1)
    const damage = Math.max(1, Math.round(character.exp * 0.15))
    character.exp = Math.max(0, character.exp - damage)
    messages.push(character.name + ' 飞升途中遭遇天劫，修为 −' + damage + '，重伤 1 回合。')
    addLog(state, messages[messages.length - 1], 'bad')
  }
  if (state.turn >= ascension.completeTurn) {
    messages.push(character.name + ' 飞升仪式完成，天门已开。')
  } else {
    messages.push(character.name + ' 飞升闭关中，还需 ' + (ascension.completeTurn - state.turn) + ' 回合。')
  }
  return messages
}
