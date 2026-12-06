/** 宗门国策的颁布、到期与每回合结算（v0.6） */
import type { FactionId, GameState } from '../types'
import { SECT_POLICIES, sectPolicyOf } from '../data/policies'
import { activeSectPolicy } from '../selectors'
import { addLog } from './log'

/** 颁布国策：同一时间只能有一条；改弦更张需重新付费 */
export function enactSectPolicy(state: GameState, factionId: FactionId, policyKey: string): string | null {
  const faction = state.factions[factionId]
  const politics = faction?.politics
  if (!faction || !politics) return '势力不存在'
  const def = SECT_POLICIES[policyKey]
  if (!def) return '没有这条国策'
  if (politics.coup) return '逼宫期间无法颁布国策，请先处理逼宫'
  if (activeSectPolicy(state, factionId)?.key === policyKey) return '这条国策正在施行'
  if (faction.resources.stone < def.costStone) return '灵石不足（需 ' + def.costStone + '）'
  if (faction.resources.reputation < def.costReputation) {
    return '声望不足（需 ' + def.costReputation + '）'
  }
  faction.resources.stone -= def.costStone
  faction.resources.reputation -= def.costReputation
  politics.policy = def.key
  // 含颁布当回合共 duration 个回合
  politics.policyUntilTurn = state.turn + def.duration - 1
  state.stats.policiesEnacted += 1
  addLog(
    state,
    faction.name + ' 颁布「' + def.name + '」：' + def.effectText + '，为期 ' + def.duration + ' 回合。',
    'good',
  )
  return null
}

/** 免费颁布（人物线奖励）：不检查资源，但仍受逼宫限制 */
export function grantSectPolicy(state: GameState, factionId: FactionId, policyKey: string): boolean {
  const politics = state.factions[factionId]?.politics
  const def = sectPolicyOf(policyKey)
  if (!politics || !def || politics.coup) return false
  politics.policy = def.key
  politics.policyUntilTurn = state.turn + def.duration - 1
  addLog(
    state,
    state.factions[factionId].name + ' 因人物线推进，颁布「' + def.name + '」，为期 ' + def.duration + ' 回合。',
    'good',
  )
  return true
}

/** 回合结算：到期国策自动失效并记一条日志 */
export function advanceSectPolicyTurn(state: GameState): string[] {
  const messages: string[] = []
  for (const faction of Object.values(state.factions)) {
    const politics = faction.politics
    if (!politics?.policy) continue
    if (politics.policyUntilTurn >= state.turn) continue
    const def = sectPolicyOf(politics.policy)
    politics.policy = null
    politics.policyUntilTurn = 0
    if (def) {
      const text = faction.name + ' 的「' + def.name + '」到期，国策恢复常制。'
      addLog(state, text, 'info')
      if (faction.isPlayer) messages.push(text)
    }
  }
  return messages
}
