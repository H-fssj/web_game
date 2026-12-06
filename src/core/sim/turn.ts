/** 回合推进：抵达 → 扩建 → 建造 → 经济 → 修行 → 自动突破 → 外交 → AI → 事件 → 妖潮 → 胜负 */
import type { GameState } from '../types'
import { addLog } from './log'
import { advanceConstruction } from './build'
import { advanceCityUpgrades } from './cityUpgrade'
import { settleEconomy } from './economy'
import { advanceCultivation, autoBreakthrough, tickBuffs } from './cultivation'
import { resolveArrivals, resolveInterceptions } from './combat'
import { advanceLegionsMovement } from './movement'
import { advanceAscension } from './ritual'
import { runSectPoliticsTurn } from './politics'
import { updateAiIntel } from './aiIntel'
import { runAiFaction } from './ai'
import { rollRandomEvent, triggerBeastTide } from './events'
import { runDiplomacyTurn } from './diplomacy'
import { allianceOf } from '../diplomacy'
import { modeModifiers, victoryProgress } from '../selectors'
import { EVIL_SACRIFICE_GOAL, NINE_IMMORTALS_GOAL } from '../data/victories'
import { refreshFog } from './fog'
import { tickLegionSupply } from './supply'
import { advanceSectPolicyTurn } from './policies'
import { runStorylineTurn } from './storylines'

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
      // 灭亡的势力退出联盟；若是盟主，立即重选
      const alliance = allianceOf(state, faction.id)
      if (alliance) {
        alliance.members = alliance.members.filter((id) => id !== faction.id)
        delete alliance.campaignBonus[faction.id]
        if (alliance.leaderId === faction.id) {
          if (alliance.members.length > 0) {
            addLog(state, '「' + alliance.name + '」盟主陨落，诸家重新推举。', 'war')
          } else {
            delete state.alliances[alliance.id]
          }
        }
      }
    } else if (!faction.alive && alive) {
      faction.alive = true
    }
  }
}

export function checkVictory(state: GameState): string | null {
  if (state.status !== 'playing') return state.ending
  const all = Object.values(state.cities)
  const owned = all.filter((city) => city.owner === state.playerId).length
  const progress = victoryProgress(state)
  const mods = modeModifiers(state)

  if (owned === all.length) {
    state.status = 'won'
    state.ending = '一统十二域 · 霸业达成'
    addLog(state, '青岚大陆尽归青玄宗，十二域一统。', 'good')
    return state.ending
  }

  if (
    mods.allianceVictory &&
    progress.hegemony.enabled &&
    progress.hegemony.leader &&
    progress.hegemony.current === progress.hegemony.total &&
    progress.hegemony.playerShare >= 0.5
  ) {
    const alliance = allianceOf(state, state.playerId)
    state.status = 'won'
    state.ending = '盟主共主 · ' + (alliance?.name ?? '盟约') + '定鼎十二域'
    addLog(state, '「' + (alliance?.name ?? '盟约') + '」尽取十二域，青玄宗以盟主之位共主天下。', 'good')
    return state.ending
  }

  if (state.ritual.seals.length >= NINE_IMMORTALS_GOAL) {
    state.ritual.nineImmortalsTurn = state.turn
    state.status = 'won'
    state.ending = '九仙降世 · 仙缘归一'
    addLog(state, '九道仙缘齐聚天枢峰，九仙法相自云海而降，青玄宗白日飞升。', 'good')
    return state.ending
  }

  if (state.ritual.blood >= EVIL_SACRIFICE_GOAL) {
    state.ritual.evilSacrificeTurn = state.turn
    state.status = 'won'
    state.ending = '邪祭天开 · 血染八域'
    addLog(state, '九千血值为引，邪祭之门洞开；青玄宗以血为盟，坐上八域白骨王座。', 'good')
    return state.ending
  }

  if (progress.ascension.complete) {
    state.stats.ascensions += 1
    state.status = 'won'
    state.ending = '白日飞升 · 天门洞开'
    addLog(state, progress.ascension.charName + ' 于天枢峰顶破关飞升，青玄宗一门仙踪，自此不再受六域兵戈所困。', 'good')
    return state.ending
  }

  if (progress.mandate.eligible) {
    state.status = 'won'
    state.ending = '万民归心 · 德化十二域'
    addLog(state, '青玄宗治下仓廪实、刑罚清，十二域百姓自愿归心，无需一兵一卒而定天下。', 'good')
    return state.ending
  }

  if (owned === 0) {
    state.status = 'lost'
    state.ending = '山门倾覆'
    addLog(state, '青玄宗失去最后一座城池，道统断绝。', 'bad')
    return state.ending
  }
  // v0.6：无尽模式 maxTurns = 0，没有期限；挑战模式仍按难度上限判负
  if (state.maxTurns > 0 && state.turn > state.maxTurns) {
    state.status = 'lost'
    state.ending = state.maxTurns + ' 年期满 · 天下未定'
    addLog(state, state.maxTurns + ' 年期满，八域仍未一统。', 'bad')
    return state.ending
  }
  return null
}

export function endTurn(state: GameState): TurnReport {
  const messages: string[] = []
  if (state.status !== 'playing') return { messages }

  state.turn += 1

  // v0.5：逐格行军 → 抵达 → 野战拦截
  messages.push(...advanceLegionsMovement(state).messages)
  messages.push(...resolveArrivals(state))
  messages.push(...resolveInterceptions(state))
  // v0.6：行军与野战后结算补给线；被截粮的军团本回合立即受损
  messages.push(...tickLegionSupply(state).messages)

  messages.push(...advanceCityUpgrades(state))
  messages.push(...advanceConstruction(state))
  settleEconomy(state)
  advanceCultivation(state)
  messages.push(...autoBreakthrough(state, state.playerId))
  tickBuffs(state)

  messages.push(...runDiplomacyTurn(state))
  // 权斗在 AI 行动前结算，AI 的出兵决策会受内政结果影响
  messages.push(...runSectPoliticsTurn(state))
  messages.push(...advanceSectPolicyTurn(state))
  messages.push(...runStorylineTurn(state))

  // AI 只能看见 / 记得自己视野内的城池，再据此决策
  updateAiIntel(state)

  for (const faction of Object.values(state.factions)) {
    if (!faction.alive || !faction.ai) continue
    runAiFaction(state, faction.id)
  }

  messages.push(...advanceAscension(state))

  const eventTitle = rollRandomEvent(state)
  if (eventTitle) messages.push('事件：' + eventTitle)
  const tide = triggerBeastTide(state)
  if (tide) messages.push(tide)

  refreshFactionStatus(state)
  refreshFog(state)
  checkVictory(state)

  return { messages }
}
