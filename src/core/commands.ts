/**
 * 命令层 —— UI 只能通过这里改状态。
 *
 * 每个命令：校验 → 在草稿上执行 → 返回新状态。
 * 这样撤销/回放/联网都可以在「命令」这一层扩展，UI 不需要知道结算细节。
 */
import type { Command, CommandResult, GameState, OfficialRole, RealmTier } from './types'
import { cloneState } from './rng'
import { REALMS } from './data/realms'
import { fmtInt } from './format'
import { breakthroughPreview, roleRequiredRealm } from './selectors'
import { addLog } from './sim/log'
import { endTurn } from './sim/turn'
import { cancelConstruction, startConstruction } from './sim/build'
import { attemptBreakthrough } from './sim/cultivation'
import { dispatchLegion } from './sim/movement'
import { addHistory } from './sim/characters'

const ROLES: OfficialRole[] = ['mayor', 'general', 'sheriff']
const TAX_RATES = [0.1, 0.15, 0.25]

export function applyCommand(state: GameState, command: Command): CommandResult {
  const fail = (error: string): CommandResult => ({ state, ok: false, error, messages: [] })
  if (state.status !== 'playing' && command.kind !== 'endTurn') return fail('本局已结束')

  const draft = cloneState(state)
  try {
    const error = execute(draft, command)
    if (error) return { state, ok: false, error, messages: [] }
    return { state: draft, ok: true, error: null, messages: [] }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return fail('操作失败：' + message)
  }
}

function execute(state: GameState, command: Command): string | null {
  const playerId = state.playerId

  switch (command.kind) {
    case 'endTurn': {
      if (state.status !== 'playing') return '本局已结束'
      endTurn(state)
      return null
    }

    case 'recruit': {
      const offer = state.offers.find((item) => item.id === command.offerId)
      if (!offer) return '候选已失效'
      if (state.cities[offer.cityId]?.owner !== playerId) return '候选所在城池已失'
      const character = state.characters[offer.characterId]
      if (!character || character.factionId) return '候选已失效'
      const faction = state.factions[playerId]
      if (!faction) return '势力不存在'
      if (faction.resources.stone < offer.cost) return '灵石不足，无法招揽'
      faction.resources.stone -= offer.cost
      character.factionId = playerId
      character.loyalty = Math.min(120, character.loyalty + 5)
      addHistory(state, character, '入青玄宗门下')
      state.offers = state.offers.filter((item) => item.id !== offer.id)
      addLog(state, character.name + ' 拜入青玄宗，驻 ' + (state.cities[offer.cityId]?.name ?? '') + '。', 'good')
      return null
    }

    case 'dismissOffer': {
      const offer = state.offers.find((item) => item.id === command.offerId)
      if (!offer) return '候选已失效'
      const character = state.characters[offer.characterId]
      if (character && !character.factionId) delete state.characters[offer.characterId]
      state.offers = state.offers.filter((item) => item.id !== offer.id)
      return null
    }

    case 'build': {
      const city = state.cities[command.cityId]
      if (!city) return '城池不存在'
      if (city.owner !== playerId) return '不是你的城池'
      return startConstruction(state, playerId, city, command.building)
    }

    case 'cancelBuild': {
      const city = state.cities[command.cityId]
      if (!city) return '城池不存在'
      return cancelConstruction(state, playerId, city, command.index)
    }

    case 'setTax': {
      const city = state.cities[command.cityId]
      if (!city) return '城池不存在'
      if (city.owner !== playerId) return '不是你的城池'
      if (!TAX_RATES.includes(command.rate)) return '税率不合法'
      city.taxRate = command.rate
      addLog(state, city.name + ' 税率调整为 ' + Math.round(command.rate * 100) + '%。', 'info')
      return null
    }

    case 'assign': {
      const city = state.cities[command.cityId]
      if (!city) return '城池不存在'
      if (city.owner !== playerId) return '不是你的城池'
      if (!ROLES.includes(command.role)) return '职位不合法'
      if (command.charId === null) {
        city.officials[command.role] = null
        return null
      }
      const character = state.characters[command.charId]
      if (!character) return '修士不存在'
      if (character.factionId !== playerId) return '不是本宗修士'
      if (character.location.kind !== 'city' || character.location.cityId !== city.id) {
        return '该修士不在城中'
      }
      const required = roleRequiredRealm(city.level, command.role)
      if (character.realm < required) {
        return '需 ' + REALMS[required as RealmTier].name + ' 以上修为'
      }
      for (const role of ROLES) {
        if (role !== command.role && city.officials[role] === character.id) city.officials[role] = null
      }
      city.officials[command.role] = character.id
      addLog(state, city.name + ' 任命 ' + character.name + ' 为' + roleName(command.role) + '。', 'info')
      return null
    }

    case 'award': {
      const character = state.characters[command.charId]
      if (!character) return '修士不存在'
      if (character.factionId !== playerId) return '不是本宗修士'
      const faction = state.factions[playerId]
      if (!faction) return '势力不存在'
      const cost = 100 * character.realm
      if (faction.resources.stone < cost) return '需要 ' + fmtInt(cost) + ' 灵石'
      faction.resources.stone -= cost
      character.loyalty = Math.min(120, character.loyalty + 10)
      addLog(state, '赏赐 ' + character.name + '，其忠诚上升。', 'info')
      return null
    }

    case 'sendLegion': {
      const from = state.cities[command.fromCityId]
      if (!from) return '出发城池不存在'
      if (from.owner !== playerId) return '不是你的城池'
      const target = state.cities[command.toCityId]
      if (!target) return '目标城池不存在'
      const result = dispatchLegion(
        state,
        playerId,
        command.fromCityId,
        command.toCityId,
        command.charIds,
        command.militia,
      )
      return result.error
    }

    case 'breakthrough': {
      const character = state.characters[command.charId]
      if (!character) return '修士不存在'
      if (character.factionId !== playerId) return '不是本宗修士'
      const preview = breakthroughPreview(state, character)
      if (preview.blocked) return preview.blocked
      const outcome = attemptBreakthrough(state, character)
      return outcome.ok ? null : outcome.error
    }
  }
}

function roleName(role: OfficialRole): string {
  if (role === 'mayor') return '城主'
  if (role === 'general') return '主将'
  return '治安官'
}


