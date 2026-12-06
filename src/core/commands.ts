/**
 * 命令层 —— UI 只能通过这里改状态。
 *
 * 每个命令：校验 → 在草稿上执行 → 返回新状态 + 提示消息。
 * 这样撤销/回放/联网都可以在「命令」这一层扩展，UI 不需要知道结算细节。
 */
import type { Command, CommandResult, GameState, OfficialRole, RealmTier } from './types'
import { cloneState } from './rng'
import { REALMS } from './data/realms'
import { SECT_CLIQUES } from './data/sects'
import { fmtInt } from './format'
import { breakthroughPreview, modeModifiers, recruitDiscount, roleRequiredRealm } from './selectors'
import { addLog } from './sim/log'
import { endTurn, checkVictory } from './sim/turn'
import { cancelConstruction, startConstruction } from './sim/build'
import { attemptBreakthrough, bulkBreakthrough } from './sim/cultivation'
import { startCityUpgrade } from './sim/cityUpgrade'
import { dispatchLegion, dispatchReinforcement, redirectLegion, setLegionStance } from './sim/movement'
import { exploreDungeon } from './sim/dungeon'
import { assassinate, duel } from './sim/covert'
import { scoutCity } from './sim/fog'
import { sacrificeCity, startAscension } from './sim/ritual'
import { appeaseClique, promoteClique, purgeClique, resolveCoupInternal } from './sim/politics'
import { buyMaterial, buyTreasure, craftItem, equipItem, sellMaterial, unequipItem, usePill } from './sim/crafting'
import { forgetTechnique, learnTechniqueFromItem } from './sim/techniques'
import { enactSectPolicy } from './sim/policies'
import { resolveStorylineChoice } from './sim/storylines'
import { raidSupplyLine } from './sim/supply'
import {
  acceptDiploOffer,
  campaignElection,
  declareWar,
  giftFaction,
  leaveAlliance,
  proposeAlliance,
  proposePeace,
  rejectDiploOffer,
  setAllianceTarget,
} from './sim/diplomacy'
import { addHistory } from './sim/characters'

const ROLES: OfficialRole[] = ['mayor', 'general', 'sheriff']
const TAX_RATES = [0.1, 0.15, 0.25]

export function applyCommand(state: GameState, command: Command): CommandResult {
  const fail = (error: string): CommandResult => ({ state, ok: false, error, messages: [] })
  if (state.status !== 'playing' && command.kind !== 'endTurn') return fail('本局已结束')

  const draft = cloneState(state)
  const messages: string[] = []
  try {
    const error = execute(draft, command, messages)
    if (error) return { state, ok: false, error, messages: [] }
    return { state: draft, ok: true, error: null, messages }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return fail('操作失败：' + message)
  }
}

function execute(state: GameState, command: Command, messages: string[]): string | null {
  const playerId = state.playerId

  switch (command.kind) {
    case 'endTurn': {
      if (state.status !== 'playing') return '本局已结束'
      const report = endTurn(state)
      messages.push(...report.messages)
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
      const actualCost = Math.round(offer.cost * (1 - recruitDiscount(state, playerId)))
      if (faction.resources.stone < actualCost) return '灵石不足，无法招揽'
      faction.resources.stone -= actualCost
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

    case 'upgradeCity': {
      const city = state.cities[command.cityId]
      if (!city) return '城池不存在'
      return startCityUpgrade(state, playerId, city)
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

    case 'sendReinforcement': {
      const from = state.cities[command.fromCityId]
      if (!from) return '出发城池不存在'
      if (from.owner !== playerId) return '不是你的城池'
      const target = state.cities[command.toCityId]
      if (!target) return '目标城池不存在'
      if (target.owner !== playerId) return '只能驰援己方城池'
      const result = dispatchReinforcement(
        state,
        playerId,
        command.fromCityId,
        command.toCityId,
        command.charIds,
        command.militia,
      )
      if (result.error) return result.error
      messages.push('已从 ' + from.name + ' 调兵驰援 ' + target.name + '，预计 ' + Math.max(0, result.arriveTurn - state.turn) + ' 回合抵达')
      return null
    }

    case 'scout': {
      const error = scoutCity(state, playerId, command.fromCityId, command.targetCityId)
      if (error) return error
      messages.push('已遣细作侦察 ' + (state.cities[command.targetCityId]?.name ?? '目标城池'))
      return null
    }

    case 'assassinate': {
      const result = assassinate(state, playerId, command.fromCityId, command.assassinId, command.targetCharId)
      if (!result.ok) return result.error
      messages.push(result.message)
      return null
    }

    case 'duel': {
      const result = duel(state, playerId, command.fromCityId, command.championId, command.targetCharId)
      if (!result.ok) return result.error
      messages.push(result.message)
      return null
    }

    case 'sacrifice': {
      const error = sacrificeCity(state, playerId, command.cityId)
      if (error) return error
      messages.push('血祭完成，当前血值 ' + state.ritual.blood)
      const ending = checkVictory(state)
      if (ending) messages.push('终局：' + ending)
      return null
    }

    case 'ascend': {
      const error = startAscension(state, playerId, command.charId)
      if (error) return error
      messages.push('飞升仪式已开启，闭关 3 回合')
      return null
    }

    case 'setLegionStance': {
      const error = setLegionStance(state, playerId, command.legionId, command.stance)
      if (error) return error
      messages.push(
        command.stance === 'intercept'
          ? '军团改为主动截击'
          : command.stance === 'raid'
            ? '军团改为截粮道'
            : '军团改为直奔目标',
      )
      return null
    }

    case 'raidSupply': {
      const error = raidSupplyLine(state, playerId, command.legionId, command.targetLegionId)
      if (error) return error
      messages.push('截粮得手，敌军补给 −24')
      return null
    }

    case 'redirectLegion': {
      const error = redirectLegion(state, playerId, command.legionId, command.toCityId)
      if (error) return error
      messages.push('军团已改道 ' + (state.cities[command.toCityId]?.name ?? ''))
      return null
    }

    case 'sectAppease': {
      const error = appeaseClique(state, playerId, command.clique)
      if (error) return error
      messages.push('已安抚' + (SECT_CLIQUES[command.clique]?.name ?? '该派'))
      return null
    }

    case 'sectPurge': {
      const error = purgeClique(state, playerId, command.clique)
      if (error) return error
      messages.push('已清洗' + (SECT_CLIQUES[command.clique]?.name ?? '该派'))
      return null
    }

    case 'sectPromote': {
      const error = promoteClique(state, playerId, command.clique)
      if (error) return error
      messages.push('已擢升' + (SECT_CLIQUES[command.clique]?.name ?? '该派'))
      return null
    }

    case 'resolveCoup': {
      const result = resolveCoupInternal(state, playerId, command.choice, false)
      if (result.message) messages.push(result.message)
      if (result.ended) messages.push('终局：' + (state.ending ?? '宗门易主'))
      return null
    }

    case 'setSectPolicy': {
      const error = enactSectPolicy(state, playerId, command.policy)
      if (error) return error
      messages.push('国策已颁布')
      return null
    }

    case 'resolveStoryline': {
      const message = resolveStorylineChoice(state, playerId, command.choice)
      if (message === null) return null
      if (message.startsWith('【')) {
        messages.push(message)
        return null
      }
      return message
    }

    case 'breakthrough': {
      const character = state.characters[command.charId]
      if (!character) return '修士不存在'
      if (character.factionId !== playerId) return '不是本宗修士'
      const preview = breakthroughPreview(state, character)
      if (preview.blocked) return preview.blocked
      const outcome = attemptBreakthrough(state, character)
      if (!outcome.ok) return outcome.error
      messages.push(character.name + '：' + outcome.message)
      return null
    }

    case 'breakthroughAll': {
      messages.push(...bulkBreakthrough(state, playerId))
      return null
    }

    case 'setAutoBreakthrough': {
      if (command.enabled && !modeModifiers(state).autoBreakthroughAllowed) {
        return '「封灵禁制」下无法开启自动突破'
      }
      state.autoBreakthrough = command.enabled
      addLog(state, '自动突破已' + (command.enabled ? '开启（成功率 ≥20%）' : '关闭'), 'info')
      return null
    }

    case 'explore': {
      const result = exploreDungeon(state, playerId, command.cityId, command.dungeonId, command.charIds)
      if (!result.ok) return result.error
      messages.push(result.message)
      const ending = checkVictory(state)
      if (ending) messages.push('终局：' + ending)
      return null
    }

    case 'craft': {
      const city = state.cities[command.cityId]
      if (!city) return '城池不存在'
      if (city.owner !== playerId) return '不是你的城池'
      const result = craftItem(state, playerId, city, command.recipeKey)
      if (result.error) return result.error
      messages.push(result.message)
      return null
    }

    case 'equip': {
      const character = state.characters[command.charId]
      if (!character) return '修士不存在'
      return equipItem(state, playerId, character, command.itemId)
    }

    case 'unequip': {
      const character = state.characters[command.charId]
      if (!character) return '修士不存在'
      return unequipItem(state, playerId, character, command.slot)
    }

    case 'usePill': {
      const character = state.characters[command.charId]
      if (!character) return '修士不存在'
      const before = character.exp
      const error = usePill(state, playerId, character, command.itemId)
      if (error) return error
      messages.push(character.name + ' 服丹生效' + (character.exp > before ? '，修为 +' + Math.round(character.exp - before) : ''))
      return null
    }

    case 'learnTechnique': {
      const character = state.characters[command.charId]
      if (!character) return '修士不存在'
      const error = learnTechniqueFromItem(state, playerId, character, command.itemId)
      if (error) return error
      messages.push(character.name + ' 习得功法')
      return null
    }

    case 'forgetTechnique': {
      const character = state.characters[command.charId]
      if (!character) return '修士不存在'
      const error = forgetTechnique(state, playerId, character, command.techniqueKey)
      if (error) return error
      messages.push(character.name + ' 已遗忘该功法')
      return null
    }

    case 'buyTreasure': {
      const message = buyTreasure(state, playerId, command.cityId, command.treasureKind)
      if (message === null) return null
      if (message.includes('坊市秘宝阁')) {
        messages.push(message)
        return null
      }
      return message
    }

    case 'buyMaterial': {
      return buyMaterial(state, playerId, command.materialId, command.amount)
    }

    case 'sellMaterial': {
      return sellMaterial(state, playerId, command.materialId, command.amount)
    }

    case 'proposeAlliance': {
      const result = proposeAlliance(state, playerId, command.factionId)
      messages.push(result.message)
      return result.ok ? null : result.message
    }

    case 'proposePeace': {
      const result = proposePeace(state, playerId, command.factionId)
      messages.push(result.message)
      return result.ok ? null : result.message
    }

    case 'declareWar': {
      const error = declareWar(state, playerId, command.factionId)
      if (error) return error
      messages.push('已对 ' + (state.factions[command.factionId]?.name ?? '目标') + ' 宣战')
      return null
    }

    case 'gift': {
      const result = giftFaction(state, playerId, command.factionId)
      messages.push(result.message)
      return result.ok ? null : result.message
    }

    case 'acceptDiploOffer': {
      const result = acceptDiploOffer(state, command.offerId)
      messages.push(result.message)
      return result.ok ? null : result.message
    }

    case 'rejectDiploOffer': {
      const result = rejectDiploOffer(state, command.offerId)
      messages.push(result.message)
      return result.ok ? null : result.message
    }

    case 'campaignElection': {
      const error = campaignElection(state, playerId)
      if (error) return error
      messages.push('已为盟主选举投入 800 灵石与 8 声望')
      return null
    }

    case 'leaveAlliance': {
      const error = leaveAlliance(state, playerId)
      if (error) return error
      messages.push('已退出联盟')
      return null
    }

    case 'setAllianceTarget': {
      const error = setAllianceTarget(state, playerId, command.cityId)
      if (error) return error
      messages.push('已指定联盟共同目标：' + (state.cities[command.cityId]?.name ?? ''))
      return null
    }
  }
}

function roleName(role: OfficialRole): string {
  if (role === 'mayor') return '城主'
  if (role === 'general') return '主将'
  return '治安官'
}
