/**
 * 外交与联盟结算。
 *
 * 职责：
 * - 结盟 / 宣战 / 停战 / 赠礼 / 退出联盟 / 指定共同目标；
 * - 联盟每 10 回合选举盟主（威望 + 关系 + 竞选投入）；
 * - 每回合的关系漂移、外交使节过期、AI 的外交决策；
 * - 盟主抽盟员 5% 年入（在 economy.ts 调用 tributeToLeader）。
 *
 * 所有随机走 state.rngState；AI 决策也走同一套规则，不作弊。
 */
import type { Alliance, CityId, DiploOffer, FactionId, GameState } from '../types'
import {
  allianceOf,
  areAllied,
  diplomacyKey,
  diploPair,
  relationOf,
  truceRemaining,
} from '../diplomacy'
import { charPower, factionSummary, modeModifiers } from '../selectors'
import { addLog } from './log'
import { makeId } from '../state'
import { chance, pickOne } from '../rng'

export const ALLIANCE_MAX_MEMBERS = 4
export const ELECTION_INTERVAL = 10
export const CAMPAIGN_STONE = 800
export const CAMPAIGN_REPUTATION = 8
export const CAMPAIGN_PRESTIGE = 18
export const ALLIANCE_TRIBUTE_RATE = 0.05
export const ENVOY_COST = 500
export const PEACE_COST = 600
export const PEACE_REPUTATION = 5
export const TRUCE_TURNS = 10

export function factionPower(state: GameState, factionId: FactionId): number {
  let power = 0
  for (const character of Object.values(state.characters)) {
    if (character.factionId === factionId) power += charPower(state, character)
  }
  return power
}

export function allianceDisplayName(factionName: string): string {
  const base = factionName.slice(0, 2)
  return (base || '青岚') + '盟'
}

function setRelation(state: GameState, a: FactionId, b: FactionId, value: number): void {
  const pair = state.diplomacy[diplomacyKey(a, b)]
  if (!pair) return
  pair.relation = Math.max(-100, Math.min(100, value))
}

function addRelation(state: GameState, a: FactionId, b: FactionId, delta: number): void {
  setRelation(state, a, b, relationOf(state, a, b) + delta)
}

/* ------------------------------------------------------------------ */
/* 结盟                                                                */
/* ------------------------------------------------------------------ */

export function canProposeAlliance(state: GameState, from: FactionId, to: FactionId): string | null {
  if (from === to) return '不能与自己结盟'
  const fromFaction = state.factions[from]
  const toFaction = state.factions[to]
  if (!fromFaction || !fromFaction.alive) return '本宗已亡'
  if (!toFaction || !toFaction.alive) return '对方势力已亡'
  if (areAllied(state, from, to)) return '已经是盟友'
  if (diploPair(state, from, to).status === 'war') return '交战中不可结盟，请先停战'
  if (relationOf(state, from, to) < 30) return '关系不足（需 30）'
  const fromAlliance = allianceOf(state, from)
  const toAlliance = allianceOf(state, to)
  if (fromAlliance && toAlliance && fromAlliance.id !== toAlliance.id) return '双方各属不同联盟'
  const alliance = fromAlliance ?? toAlliance
  if (alliance && alliance.members.length >= ALLIANCE_MAX_MEMBERS) return '联盟已满（最多 ' + ALLIANCE_MAX_MEMBERS + ' 家）'
  return null
}

/** 创建联盟；发起方为盟主 */
export function createAlliance(state: GameState, founderId: FactionId, memberIds: FactionId[]): Alliance {
  const founder = state.factions[founderId]
  const members = Array.from(new Set([founderId, ...memberIds])).filter((id) => !!state.factions[id])
  const alliance: Alliance = {
    id: makeId(state, 'alliance'),
    name: allianceDisplayName(founder?.name ?? '宗门'),
    members,
    leaderId: founderId,
    foundedTurn: state.turn,
    electionDueTurn: state.turn + ELECTION_INTERVAL,
    targetCityId: null,
    campaignBonus: Object.fromEntries(members.map((id) => [id, 0])),
    votes: {},
    lastElectionTurn: 0,
  }
  state.alliances[alliance.id] = alliance
  for (const a of members) {
    for (const b of members) {
      if (a >= b) continue
      const pair = state.diplomacy[diplomacyKey(a, b)]
      if (!pair) continue
      pair.status = 'peace'
      pair.truceUntilTurn = 0
      pair.relation = Math.max(50, pair.relation)
    }
  }
  if (founder?.isPlayer) state.stats.alliancesFormed += 1
  addLog(
    state,
    '「' + alliance.name + '」立盟，' + members.map((id) => state.factions[id]?.name ?? id).join('、') + '共推 ' + (founder?.name ?? '') + ' 为盟主。',
    'good',
  )
  return alliance
}

function joinAlliance(state: GameState, alliance: Alliance, factionId: FactionId): void {
  if (!alliance.members.includes(factionId)) alliance.members.push(factionId)
  alliance.campaignBonus[factionId] = alliance.campaignBonus[factionId] ?? 0
  for (const member of alliance.members) {
    if (member === factionId) continue
    const pair = state.diplomacy[diplomacyKey(member, factionId)]
    if (!pair) continue
    pair.status = 'peace'
    pair.truceUntilTurn = 0
    pair.relation = Math.max(40, pair.relation)
  }
  addLog(state, state.factions[factionId]?.name + ' 加入「' + alliance.name + '」。', 'good')
}

/** 玩家/外交命令：向目标提议结盟。会扣使节灵石，AI 按关系与性格判定 */
export function proposeAlliance(
  state: GameState,
  from: FactionId,
  to: FactionId,
): { ok: boolean; message: string; allianceId: string | null } {
  const reason = canProposeAlliance(state, from, to)
  if (reason) return { ok: false, message: reason, allianceId: null }
  const faction = state.factions[from]
  if (!faction) return { ok: false, message: '势力不存在', allianceId: null }
  if (faction.resources.stone < ENVOY_COST) return { ok: false, message: '使节费用不足（需 ' + ENVOY_COST + ' 灵石）', allianceId: null }
  faction.resources.stone -= ENVOY_COST

  const target = state.factions[to]
  const aggressive = target.ai?.aggression ?? 0.5
  const acceptChance = Math.min(
    0.95,
    Math.max(0.1, 0.45 + relationOf(state, from, to) / 150 - aggressive * 0.25 + (target.disposition === 'friendly' ? 0.15 : 0)),
  )
  if (!chance(state, acceptChance)) {
    addRelation(state, from, to, -3)
    addLog(state, target.name + ' 婉拒了结盟之议，使节无功而返。', 'info')
    return { ok: false, message: target.name + ' 婉拒了结盟（关系 −3）', allianceId: null }
  }

  let alliance = allianceOf(state, from) ?? allianceOf(state, to)
  if (!alliance) alliance = createAlliance(state, from, [to])
  else joinAlliance(state, alliance, from === alliance.leaderId ? to : from)
  addRelation(state, from, to, 10)
  return { ok: true, message: '「' + alliance.name + '」结盟达成', allianceId: alliance.id }
}

export function acceptDiploOffer(state: GameState, offerId: string): { ok: boolean; message: string } {
  const offer = state.diplomacyOffers.find((item) => item.id === offerId)
  if (!offer) return { ok: false, message: '使节已离开' }
  if (offer.toFactionId !== state.playerId) return { ok: false, message: '这不是给我的使节' }
  const from = offer.fromFactionId
  if (!state.factions[from]?.alive) {
    state.diplomacyOffers = state.diplomacyOffers.filter((item) => item.id !== offerId)
    return { ok: false, message: '对方势力已亡' }
  }

  if (offer.kind === 'alliance') {
    const reason = canProposeAlliance(state, from, state.playerId)
    if (reason) return { ok: false, message: reason }
    let alliance = allianceOf(state, state.playerId) ?? allianceOf(state, from)
    if (!alliance) {
      alliance = createAlliance(state, state.playerId, [from])
    } else if (alliance.members.includes(state.playerId)) {
      joinAlliance(state, alliance, from)
    } else {
      joinAlliance(state, alliance, state.playerId)
    }
    addRelation(state, from, state.playerId, 10)
    state.diplomacyOffers = state.diplomacyOffers.filter((item) => item.id !== offerId)
    return { ok: true, message: '已与 ' + state.factions[from]?.name + ' 结盟' }
  }

  const pair = diploPair(state, from, state.playerId)
  if (pair.status !== 'war') {
    state.diplomacyOffers = state.diplomacyOffers.filter((item) => item.id !== offerId)
    return { ok: false, message: '双方并未交战' }
  }
  pair.status = 'peace'
  pair.truceUntilTurn = state.turn + TRUCE_TURNS
  addRelation(state, from, state.playerId, 10)
  state.stats.peaceMade += 1
  state.diplomacyOffers = state.diplomacyOffers.filter((item) => item.id !== offerId)
  addLog(state, '与 ' + state.factions[from]?.name + ' 达成停战，休战 ' + TRUCE_TURNS + ' 回合。', 'good')
  return { ok: true, message: '停战达成' }
}

export function rejectDiploOffer(state: GameState, offerId: string): { ok: boolean; message: string } {
  const offer = state.diplomacyOffers.find((item) => item.id === offerId)
  if (!offer) return { ok: false, message: '使节已离开' }
  state.diplomacyOffers = state.diplomacyOffers.filter((item) => item.id !== offerId)
  addRelation(state, offer.fromFactionId, state.playerId, -5)
  addLog(state, '拒绝了 ' + (state.factions[offer.fromFactionId]?.name ?? '来使') + ' 的提议。', 'info')
  return { ok: true, message: '已拒绝' }
}

/* ------------------------------------------------------------------ */
/* 宣战 / 停战 / 赠礼                                                  */
/* ------------------------------------------------------------------ */

export function declareWar(
  state: GameState,
  from: FactionId,
  to: FactionId,
  options: { silent?: boolean } = {},
): string | null {
  if (from === to) return '不能对自己宣战'
  const faction = state.factions[from]
  const target = state.factions[to]
  if (!faction || !faction.alive) return '本宗已亡'
  if (!target || !target.alive) return '对方势力已亡'
  if (areAllied(state, from, to)) return '盟友不可宣战，请先退出联盟'
  const pair = diploPair(state, from, to)
  if (pair.status === 'war') return '已经在交战'
  const truce = truceRemaining(state, from, to)
  if (truce > 0) return '停战期还剩 ' + truce + ' 回合'

  pair.status = 'war'
  pair.warStartTurn = state.turn
  addRelation(state, from, to, -40)
  faction.resources.reputation = Math.max(0, faction.resources.reputation - 5)
  addLog(state, faction.name + ' 向 ' + target.name + ' 宣战！', 'war')

  // 盟友自动参战
  const alliance = allianceOf(state, from)
  if (alliance) {
    for (const member of alliance.members) {
      if (member === from) continue
      const allyPair = state.diplomacy[diplomacyKey(member, to)]
      if (!allyPair || allyPair.status === 'war') continue
      allyPair.status = 'war'
      allyPair.warStartTurn = state.turn
      allyPair.relation = Math.min(allyPair.relation, -30)
      addLog(state, state.factions[member]?.name + ' 履行盟约，对 ' + target.name + ' 宣战。', 'war')
    }
  }
  if (!options.silent && target.isPlayer) {
    addLog(state, '战书已下，' + target.name + ' 边境进入戒备。', 'bad')
  }
  return null
}

export function proposePeace(
  state: GameState,
  from: FactionId,
  to: FactionId,
): { ok: boolean; message: string } {
  const faction = state.factions[from]
  const target = state.factions[to]
  if (!faction || !faction.alive) return { ok: false, message: '本宗已亡' }
  if (!target || !target.alive) return { ok: false, message: '对方势力已亡' }
  const pair = diploPair(state, from, to)
  if (pair.status !== 'war') return { ok: false, message: '并未交战' }
  if (faction.resources.stone < PEACE_COST) return { ok: false, message: '使节费用不足（需 ' + PEACE_COST + ' 灵石）' }
  if (faction.resources.reputation < PEACE_REPUTATION) return { ok: false, message: '声望不足（需 ' + PEACE_REPUTATION + '）' }
  faction.resources.stone -= PEACE_COST
  faction.resources.reputation -= PEACE_REPUTATION

  const myPower = factionPower(state, from)
  const theirPower = factionPower(state, to)
  const warTurns = Math.max(1, state.turn - (pair.warStartTurn || state.turn))
  const losing = myPower < theirPower * 1.15
  const exhausted = warTurns >= 10
  const acceptChance = Math.min(0.95, 0.35 + (losing ? 0.25 : 0) + (exhausted ? 0.2 : 0) + relationOf(state, from, to) / 200)
  if (!chance(state, acceptChance)) {
    addRelation(state, from, to, -2)
    addLog(state, target.name + ' 拒绝了停战，战事继续。', 'war')
    return { ok: false, message: target.name + ' 拒绝停战（关系 −2）' }
  }
  pair.status = 'peace'
  pair.truceUntilTurn = state.turn + TRUCE_TURNS
  addRelation(state, from, to, 10)
  state.stats.peaceMade += 1
  addLog(state, faction.name + ' 与 ' + target.name + ' 达成停战，休战 ' + TRUCE_TURNS + ' 回合。', 'good')
  return { ok: true, message: '停战达成，休战 ' + TRUCE_TURNS + ' 回合' }
}

export function giftFaction(state: GameState, from: FactionId, to: FactionId): { ok: boolean; message: string } {
  const faction = state.factions[from]
  const target = state.factions[to]
  if (!faction || !target || !target.alive) return { ok: false, message: '对方势力不存在' }
  if (diploPair(state, from, to).status === 'war') return { ok: false, message: '交战中不可赠礼' }
  if (faction.resources.stone < ENVOY_COST) return { ok: false, message: '灵石不足（需 ' + ENVOY_COST + '）' }
  faction.resources.stone -= ENVOY_COST
  faction.resources.reputation = Math.min(100, faction.resources.reputation + 1)
  addRelation(state, from, to, 12)
  addLog(state, faction.name + ' 向 ' + target.name + ' 赠礼，关系回暖。', 'info')
  return { ok: true, message: target.name + ' 关系 +12' }
}

/* ------------------------------------------------------------------ */
/* 联盟目标与选举                                                      */
/* ------------------------------------------------------------------ */

export function setAllianceTarget(state: GameState, factionId: FactionId, cityId: CityId): string | null {
  const alliance = allianceOf(state, factionId)
  if (!alliance) return '尚未加入联盟'
  if (alliance.leaderId !== factionId) return '只有盟主可以指定共同目标'
  const city = state.cities[cityId]
  if (!city) return '城池不存在'
  if (city.owner && areAllied(state, factionId, city.owner)) return '不能指定盟友的城池'
  alliance.targetCityId = cityId
  addLog(
    state,
    '盟主下令：联盟共同目标为 ' + city.name + (city.owner ? '（' + (state.factions[city.owner]?.name ?? '') + '）' : '（无主）') + '。',
    'war',
  )
  if (city.owner && !areAllied(state, factionId, city.owner)) {
    const pair = diploPair(state, factionId, city.owner)
    if (pair.status !== 'war') {
      const error = declareWar(state, factionId, city.owner)
      if (error) addLog(state, '但盟约未能让诸家同仇：' + error, 'info')
    }
  }
  return null
}

export function electionPrestige(state: GameState, factionId: FactionId): number {
  const faction = state.factions[factionId]
  if (!faction) return 0
  const cities = Object.values(state.cities).filter((city) => city.owner === factionId).length
  const power = factionPower(state, factionId)
  const alliance = allianceOf(state, factionId)
  const campaign = alliance?.campaignBonus[factionId] ?? 0
  return Math.round(cities * 10 + power / 200 + faction.resources.reputation * 0.5 + campaign)
}

export interface ElectionRow {
  factionId: FactionId
  name: string
  prestige: number
  votes: number
  isPlayer: boolean
  isLeader: boolean
}

export function electionPreview(state: GameState, alliance: Alliance): ElectionRow[] {
  const rows: ElectionRow[] = alliance.members
    .filter((id) => state.factions[id]?.alive)
    .map((id) => ({
      factionId: id,
      name: state.factions[id]?.name ?? id,
      prestige: electionPrestige(state, id),
      votes: Object.values(alliance.votes).filter((vote) => vote === id).length,
      isPlayer: id === state.playerId,
      isLeader: id === alliance.leaderId,
    }))
  return rows.sort((a, b) => b.votes - a.votes || b.prestige - a.prestige)
}

/** 立即选举；返回给玩家看的消息 */
export function electAllianceLeader(state: GameState, alliance: Alliance): string[] {
  const messages: string[] = []
  const members = alliance.members.filter((id) => state.factions[id]?.alive)
  if (members.length === 0) return messages
  if (members.length === 1) {
    alliance.leaderId = members[0]
    alliance.electionDueTurn = state.turn + ELECTION_INTERVAL
    alliance.lastElectionTurn = state.turn
    alliance.votes = { [members[0]]: members[0] }
    return messages
  }

  const votes: Record<FactionId, FactionId> = {}
  for (const voter of members) {
    let best = members[0]
    let bestScore = Number.NEGATIVE_INFINITY
    for (const candidate of members) {
      const score =
        electionPrestige(state, candidate) +
        relationOf(state, voter, candidate) / 10 +
        (candidate === voter ? 4 : 0)
      if (score > bestScore) {
        bestScore = score
        best = candidate
      }
    }
    votes[voter] = best
  }
  const counts = new Map<FactionId, number>()
  for (const vote of Object.values(votes)) counts.set(vote, (counts.get(vote) ?? 0) + 1)
  let winner = members[0]
  let bestVotes = -1
  let bestPrestige = Number.NEGATIVE_INFINITY
  for (const member of members) {
    const voteCount = counts.get(member) ?? 0
    const prestige = electionPrestige(state, member)
    if (voteCount > bestVotes || (voteCount === bestVotes && prestige > bestPrestige)) {
      winner = member
      bestVotes = voteCount
      bestPrestige = prestige
    }
  }
  const previous = alliance.leaderId
  alliance.leaderId = winner
  alliance.votes = votes
  alliance.lastElectionTurn = state.turn
  alliance.electionDueTurn = state.turn + ELECTION_INTERVAL
  for (const member of Object.keys(alliance.campaignBonus)) alliance.campaignBonus[member] = 0

  const winnerName = state.factions[winner]?.name ?? winner
  if (winner === state.playerId) {
    state.stats.electionsWon += 1
    messages.push('盟主选举：你以 ' + bestVotes + ' 票当选「' + alliance.name + '」盟主')
    addLog(state, '盟主选举：青玄宗以 ' + bestVotes + ' 票当选「' + alliance.name + '」盟主。', 'good')
  } else {
    messages.push('盟主选举：' + winnerName + ' 当选盟主')
    addLog(state, '盟主选举：' + winnerName + ' 当选「' + alliance.name + '」盟主。', 'good')
  }
  if (previous !== winner && previous === state.playerId) {
    addLog(state, '青玄宗卸任盟主，' + winnerName + ' 接掌盟约。', 'info')
  }
  return messages
}

export function campaignElection(state: GameState, factionId: FactionId): string | null {
  const alliance = allianceOf(state, factionId)
  if (!alliance) return '尚未加入联盟'
  if (!alliance.members.includes(factionId)) return '不在联盟之中'
  const faction = state.factions[factionId]
  if (!faction) return '势力不存在'
  if ((alliance.campaignBonus[factionId] ?? 0) >= CAMPAIGN_PRESTIGE) return '本轮已经竞选过'
  if (faction.resources.stone < CAMPAIGN_STONE) return '灵石不足（需 ' + CAMPAIGN_STONE + '）'
  if (faction.resources.reputation < CAMPAIGN_REPUTATION) return '声望不足（需 ' + CAMPAIGN_REPUTATION + '）'
  faction.resources.stone -= CAMPAIGN_STONE
  faction.resources.reputation -= CAMPAIGN_REPUTATION
  alliance.campaignBonus[factionId] = (alliance.campaignBonus[factionId] ?? 0) + CAMPAIGN_PRESTIGE
  addLog(state, '青玄宗为盟主选举奔走，威望 +' + CAMPAIGN_PRESTIGE + '。', 'info')
  return null
}

export function leaveAlliance(state: GameState, factionId: FactionId): string | null {
  const alliance = allianceOf(state, factionId)
  if (!alliance) return '尚未加入联盟'
  const wasLeader = alliance.leaderId === factionId
  alliance.members = alliance.members.filter((id) => id !== factionId)
  delete alliance.campaignBonus[factionId]
  for (const member of alliance.members) addRelation(state, factionId, member, -20)
  addLog(state, (state.factions[factionId]?.name ?? '势力') + ' 退出「' + alliance.name + '」。', 'info')
  if (alliance.members.length <= 1) {
    addLog(state, '「' + alliance.name + '」因成员离散而解散。', 'info')
    delete state.alliances[alliance.id]
    return null
  }
  if (wasLeader) electAllianceLeader(state, alliance)
  return null
}

/* ------------------------------------------------------------------ */
/* 每回合外交结算                                                      */
/* ------------------------------------------------------------------ */

function addOffer(state: GameState, from: FactionId, to: FactionId, kind: 'alliance' | 'peace', note: string): void {
  if (state.diplomacyOffers.some((offer) => offer.fromFactionId === from && offer.kind === kind)) return
  if (state.diplomacyOffers.length >= 5) return
  const offer: DiploOffer = {
    id: makeId(state, 'doffer'),
    fromFactionId: from,
    toFactionId: to,
    kind,
    createdTurn: state.turn,
    expiresTurn: state.turn + 6,
    note,
  }
  state.diplomacyOffers.push(offer)
  addLog(state, (state.factions[from]?.name ?? '来使') + ' 遣使入山：' + note, 'info')
}

function driftRelations(state: GameState): void {
  for (const [key, pair] of Object.entries(state.diplomacy)) {
    const [a, b] = key.split('|')
    if (!a || !b) continue
    const allied = areAllied(state, a, b)
    if (allied) {
      pair.relation = Math.min(100, pair.relation + 0.4)
    } else if (pair.status === 'war') {
      pair.relation = Math.max(-100, pair.relation - 0.4)
    } else {
      const target = a === state.playerId || b === state.playerId ? 0 : pair.relation
      if (pair.relation > target) pair.relation = Math.max(target, pair.relation - 0.15)
      else if (pair.relation < target) pair.relation = Math.min(target, pair.relation + 0.15)
    }
  }
}

/**
 * AI 之间的完整联盟网络：AI 会主动拉拢关系尚可的其他 AI（不替玩家做决定），
 * 双方各自至多一个联盟；若一方已有联盟则并入，双方都没有则新立盟约。
 * 玩家仍通过外交使节决定是否与 AI 结盟。
 */
export function aiConsiderAlliance(state: GameState, factionId: FactionId): boolean {
  const faction = state.factions[factionId]
  if (!faction || !faction.alive || !faction.ai) return false
  const candidates = Object.values(state.factions)
    .filter(
      (other) =>
        other.id !== factionId &&
        other.alive &&
        !other.isPlayer &&
        !areAllied(state, factionId, other.id) &&
        diploPair(state, factionId, other.id).status === 'peace' &&
        relationOf(state, factionId, other.id) >= 25,
    )
    .sort((a, b) => relationOf(state, factionId, b.id) - relationOf(state, factionId, a.id))
  for (const candidate of candidates) {
    const fromAlliance = allianceOf(state, factionId)
    const toAlliance = allianceOf(state, candidate.id)
    if (fromAlliance && toAlliance && fromAlliance.id !== toAlliance.id) continue
    const alliance = fromAlliance ?? toAlliance
    if (alliance && alliance.members.length >= ALLIANCE_MAX_MEMBERS) continue
    if (!alliance) {
      createAlliance(state, factionId, [candidate.id])
      addRelation(state, factionId, candidate.id, 12)
      return true
    }
    if (!alliance.members.includes(factionId)) joinAlliance(state, alliance, factionId)
    if (!alliance.members.includes(candidate.id)) joinAlliance(state, alliance, candidate.id)
    addRelation(state, factionId, candidate.id, 12)
    addLog(
      state,
      faction.name + ' 与 ' + candidate.name + ' 缔结盟约，共入「' + alliance.name + '」。',
      'good',
    )
    return true
  }
  return false
}

function maybeAiDiplomacy(state: GameState, factionId: FactionId): void {
  const faction = state.factions[factionId]
  if (!faction || !faction.alive || !faction.ai) return
  const playerId = state.playerId
  const aggression = (faction.ai.aggression ?? 0.5) * modeModifiers(state).aiAggression
  const relation = relationOf(state, factionId, playerId)
  const pair = diploPair(state, factionId, playerId)
  const myPower = factionPower(state, factionId)
  const playerPower = factionPower(state, playerId)
  const warTurns = pair.status === 'war' ? state.turn - pair.warStartTurn : 0

  // 求和：打久了或明显吃亏，就派使节
  if (pair.status === 'war' && !state.diplomacyOffers.some((offer) => offer.fromFactionId === factionId && offer.kind === 'peace')) {
    const losing = myPower < playerPower * 0.85
    if ((warTurns >= 8 || losing) && chance(state, 0.12 + (losing ? 0.15 : 0))) {
      addOffer(state, factionId, playerId, 'peace', faction.name + ' 愿以现有疆界停战，休兵十年。')
      return
    }
  }

  // 结盟：关系足够好、且玩家已有盟约时更容易
  if (pair.status === 'peace' && relation >= 45 && !areAllied(state, factionId, playerId)) {
    const playerAlliance = allianceOf(state, playerId)
    if (playerAlliance && chance(state, 0.08)) {
      addOffer(state, factionId, playerId, 'alliance', faction.name + ' 愿入「' + playerAlliance.name + '」，共进退。')
      return
    }
  }

  // 宣战：关系恶化且自认占优
  if (pair.status === 'peace' && truceRemaining(state, factionId, playerId) === 0 && relation < -35) {
    if (myPower > playerPower * 1.25 && chance(state, 0.05 * aggression)) {
      declareWar(state, factionId, playerId)
      return
    }
  }

  // AI 之间的小规模战争：让世界自己动起来，但概率很低
  if (state.turn > 10 && chance(state, 0.02 * aggression)) {
    const candidates = Object.values(state.factions).filter(
      (other) =>
        other.id !== factionId &&
        other.alive &&
        !other.isPlayer &&
        !areAllied(state, factionId, other.id) &&
        diploPair(state, factionId, other.id).status === 'peace' &&
        truceRemaining(state, factionId, other.id) === 0 &&
        relationOf(state, factionId, other.id) < -25 &&
        myPower > factionPower(state, other.id) * 1.1,
    )
    if (candidates.length > 0) {
      const picked = pickOne(state, candidates)
      declareWar(state, factionId, picked.id)
    }
  }

  // AI 之间的联盟网络：关系尚可的 AI 会主动抱团；不与玩家自动结盟
  if (state.turn >= 8 && chance(state, 0.05 * aggression)) {
    aiConsiderAlliance(state, factionId)
  }
}

export function runDiplomacyTurn(state: GameState): string[] {
  const messages: string[] = []
  // 使节过期
  state.diplomacyOffers = state.diplomacyOffers.filter((offer) => {
    const alive = offer.expiresTurn >= state.turn && state.factions[offer.fromFactionId]?.alive
    if (!alive) addLog(state, (state.factions[offer.fromFactionId]?.name ?? '来使') + ' 的使节已离去。', 'info')
    return alive
  })

  driftRelations(state)

  // 联盟选举 / 盟主失效
  for (const alliance of Object.values(state.alliances)) {
    const leader = state.factions[alliance.leaderId]
    const leaderAlive = !!leader && leader.alive
    const leaderHasCity = leaderAlive && Object.values(state.cities).some((city) => city.owner === alliance.leaderId)
    if (!leaderAlive || !leaderHasCity) {
      messages.push(...electAllianceLeader(state, alliance))
    } else if (state.turn >= alliance.electionDueTurn) {
      messages.push(...electAllianceLeader(state, alliance))
    }
    // 盟主每回合获得 1 点声望
    if (leaderAlive && leader) leader.resources.reputation = Math.min(100, leader.resources.reputation + 1)
  }

  for (const faction of Object.values(state.factions)) {
    if (!faction.alive || !faction.ai) continue
    maybeAiDiplomacy(state, faction.id)
  }
  return messages
}

/** 盟主抽盟员 5% 年入；在 economy 结算后调用 */
export function tributeToLeader(state: GameState): void {
  for (const alliance of Object.values(state.alliances)) {
    const leader = state.factions[alliance.leaderId]
    if (!leader || !leader.alive) continue
    let tribute = 0
    for (const memberId of alliance.members) {
      if (memberId === alliance.leaderId) continue
      const member = state.factions[memberId]
      if (!member || !member.alive) continue
      const cities = Object.values(state.cities).filter((city) => city.owner === memberId)
      if (cities.length === 0) continue
      const summary = factionSummary(state, memberId)
      const amount = Math.max(0, Math.round(summary.income * ALLIANCE_TRIBUTE_RATE))
      if (amount <= 0) continue
      const pay = Math.min(amount, Math.floor(member.resources.stone))
      member.resources.stone -= pay
      tribute += pay
    }
    if (tribute > 0) {
      leader.resources.stone += tribute
      if (leader.isPlayer) addLog(state, '盟员入贡：灵石 +' + tribute + '。', 'good')
    }
  }
}

