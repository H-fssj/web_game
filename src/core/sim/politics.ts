/**
 * 宗门内部权斗（v0.5）。
 *
 * 三派影响力由成员战力、官职与忠诚推导；掌门权威随平均忠诚与动荡漂移。
 * 某派独大 + 权威低落时逼宫，玩家必须在期限内妥协 / 镇压 / 退位。
 * 镇压失败可能丢城，退位直接终局；这让「只打仗不管内政」也有代价。
 */
import type {
  Character,
  CoupChoice,
  FactionId,
  GameState,
  SectCliqueKey,
  SectPolitics,
} from '../types'
import {
  SECT_APPEASE_INFLUENCE,
  SECT_APPEASE_REPUTATION,
  SECT_APPEASE_STONE,
  SECT_CLIQUES,
  SECT_CLIQUE_KEYS,
  SECT_COUP_AUTHORITY,
  SECT_COUP_GRACE,
  SECT_COUP_INFLUENCE,
  SECT_COUP_MIN_TURN,
  SECT_PROMOTE_INFLUENCE,
  SECT_PROMOTE_STONE,
  SECT_PURGE_INFLUENCE,
  SECT_PURGE_REPUTATION,
} from '../data/sects'
import { activeSectPolicy, charPower } from '../selectors'
import { nextFloat } from '../rng'
import { addHistory, evacuateCity } from './characters'
import { addLog } from './log'

/** 公会里属于某派的角色；旧档未分派时按当前最大派系兜底 */
export function cliqueMembers(
  state: GameState,
  factionId: FactionId,
  clique: SectCliqueKey,
): Character[] {
  return Object.values(state.characters).filter(
    (character) => character.factionId === factionId && character.clique === clique,
  )
}

function normalizePolitics(politics: SectPolitics): void {
  const cliques = politics.cliques ?? { sword: 34, alchemy: 33, law: 33 }
  for (const key of SECT_CLIQUE_KEYS) {
    cliques[key] = Math.max(0, Math.min(100, Number(cliques[key]) || 0))
  }
  politics.cliques = cliques
  politics.authority = Math.max(0, Math.min(100, Number(politics.authority) || 0))
  politics.unrest = Math.max(0, Math.min(100, Number(politics.unrest) || 0))
}

function avgLoyalty(members: Character[]): number {
  if (members.length === 0) return 55
  return members.reduce((sum, character) => sum + character.loyalty, 0) / members.length
}

/** 由成员构成推导三派目标占比（合计 100），让玩家看到「谁在得势」 */
export function influenceTargets(
  state: GameState,
  factionId: FactionId,
): Record<SectCliqueKey, number> {
  const raw: Record<SectCliqueKey, number> = { sword: 0, alchemy: 0, law: 0 }
  for (const clique of SECT_CLIQUE_KEYS) {
    for (const character of cliqueMembers(state, factionId, clique)) {
      raw[clique] += charPower(state, character) * (0.7 + 0.3 * (character.loyalty / 100))
    }
  }
  // 官职给对应派系加权：城主/主将偏剑堂与律堂，治安官偏律堂
  for (const city of Object.values(state.cities)) {
    if (city.owner !== factionId) continue
    for (const role of ['mayor', 'general', 'sheriff'] as const) {
      const character = city.officials[role] ? state.characters[city.officials[role] as string] : null
      if (!character || character.factionId !== factionId) continue
      const clique = character.clique ?? 'law'
      raw[clique] += role === 'sheriff' ? 10 : 18
    }
  }
  const total = raw.sword + raw.alchemy + raw.law
  if (total <= 0) return { sword: 33.3, alchemy: 33.3, law: 33.4 }
  const result: Record<SectCliqueKey, number> = { sword: 0, alchemy: 0, law: 0 }
  for (const key of SECT_CLIQUE_KEYS) {
    const share = raw[key] / total
    // 保留 25% 的均衡惯性，避免一个高战力弟子直接把某派推到独大
    result[key] = 100 * (0.25 / 3 + 0.75 * share)
  }
  return result
}

function dominantClique(politics: SectPolitics): SectCliqueKey {
  let best: SectCliqueKey = 'law'
  for (const key of SECT_CLIQUE_KEYS) {
    if (politics.cliques[key] > politics.cliques[best]) best = key
  }
  return best
}

function driftInfluences(state: GameState, factionId: FactionId, politics: SectPolitics): void {
  const targets = influenceTargets(state, factionId)
  for (const key of SECT_CLIQUE_KEYS) {
    const delta = Math.max(-2.2, Math.min(2.2, (targets[key] - politics.cliques[key]) * 0.22))
    politics.cliques[key] += delta
  }
  const total = SECT_CLIQUE_KEYS.reduce((sum, key) => sum + politics.cliques[key], 0)
  if (total > 0) {
    for (const key of SECT_CLIQUE_KEYS) politics.cliques[key] = (politics.cliques[key] / total) * 100
  }
}

function startCoup(state: GameState, factionId: FactionId, politics: SectPolitics, clique: SectCliqueKey): void {
  const faction = state.factions[factionId]
  if (!faction || politics.coup) return
  politics.coup = {
    clique,
    deadlineTurn: state.turn + SECT_COUP_GRACE,
    demand: SECT_CLIQUES[clique].demand,
  }
  addLog(
    state,
    '【宗门权斗】' + faction.name + ' 的' + SECT_CLIQUES[clique].name + '公然逼宫：' + SECT_CLIQUES[clique].demand,
    'bad',
  )
}

/** 罢黜一名修士：装备回库、卸任官职、变为散修但留在原城 */
function exileCharacter(state: GameState, factionId: FactionId, character: Character): void {
  const faction = state.factions[factionId]
  for (const slot of ['weapon', 'armor', 'accessory'] as const) {
    const itemId = character.equipment[slot]
    if (!itemId) continue
    if (faction && !faction.inventory.includes(itemId)) faction.inventory.push(itemId)
    delete character.equipment[slot]
  }
  for (const city of Object.values(state.cities)) {
    for (const role of ['mayor', 'general', 'sheriff'] as const) {
      if (city.officials[role] === character.id) city.officials[role] = null
    }
  }
  character.factionId = null
  character.clique = null
  character.loyalty = Math.max(0, character.loyalty - 10)
  addHistory(state, character, '被逐出宗门，成为散修')
}

function payClique(state: GameState, factionId: FactionId, clique: SectCliqueKey, amount: number): void {
  for (const character of cliqueMembers(state, factionId, clique)) {
    character.loyalty = Math.min(120, character.loyalty + amount)
  }
}

/** 结算一次权斗漂移、逼宫触发与逾期自动妥协；每回合对所有势力执行一次 */
export function runSectPoliticsTurn(state: GameState): string[] {
  const messages: string[] = []
  for (const faction of Object.values(state.factions)) {
    if (!faction.alive) continue
    const politics = faction.politics
    if (!politics) continue
    normalizePolitics(politics)
    if (politics.lastTurn === state.turn) continue
    politics.lastTurn = state.turn

    const members = Object.values(state.characters).filter((character) => character.factionId === faction.id)
    driftInfluences(state, faction.id, politics)
    const average = avgLoyalty(members)
    let authorityDelta = 0
    if (average >= 70) authorityDelta += 0.6
    else if (average < 50) authorityDelta -= 0.9
    if (faction.isPlayer) authorityDelta += 0.15
    authorityDelta -= politics.unrest / 55
    politics.authority = Math.max(0, Math.min(100, politics.authority + authorityDelta))

    const dominant = dominantClique(politics)
    let unrestDelta = -0.15
    if (average < 50) unrestDelta += 1.4
    if (politics.cliques[dominant] > 55) unrestDelta += 0.5
    if (politics.authority > 70) unrestDelta -= 1.1
    const policy = activeSectPolicy(state, faction.id)
    if (policy) unrestDelta += policy.effects.unrestPerTurn ?? 0
    politics.unrest = Math.max(0, Math.min(100, politics.unrest + unrestDelta))

    if (
      !politics.coup &&
      state.turn >= SECT_COUP_MIN_TURN &&
      state.turn > politics.lastCoupTurn + 5 &&
      politics.cliques[dominant] >= SECT_COUP_INFLUENCE &&
      politics.authority < SECT_COUP_AUTHORITY &&
      politics.unrest >= 25
    ) {
      startCoup(state, faction.id, politics, dominant)
    }

    if (politics.coup) {
      if (state.turn > politics.coup.deadlineTurn) {
        const auto = resolveCoupInternal(state, faction.id, 'yield', true)
        if (auto.message) messages.push(auto.message)
      } else if (state.turn === politics.coup.deadlineTurn) {
        messages.push(
          '【宗门权斗】' + faction.name + ' 的逼宫最后期限：' +
            SECT_CLIQUES[politics.coup.clique].name + '要求答复。',
        )
      }
    }
  }
  return messages
}

export interface CoupResult {
  message: string
  ended: boolean
}

export function resolveCoupInternal(
  state: GameState,
  factionId: FactionId,
  choice: CoupChoice,
  auto: boolean,
): CoupResult {
  const faction = state.factions[factionId]
  const politics = faction?.politics
  if (!faction || !politics || !politics.coup) return { message: '', ended: false }
  const clique = politics.coup.clique
  const cliqueName = SECT_CLIQUES[clique].name
  let message = ''

  if (choice === 'abdicate') {
    politics.coup = null
    politics.authority = 0
    if (faction.isPlayer) {
      state.status = 'lost'
      state.ending = '被废 · 宗门易主'
    } else {
      faction.alive = false
    }
    message = faction.name + ' 掌门退位，' + cliqueName + '接管宗门。'
    addLog(state, '【宗门权斗】' + message, 'bad')
    return { message, ended: true }
  }

  if (choice === 'yield') {
    politics.authority = Math.max(0, politics.authority - 15)
    politics.cliques[clique] = Math.min(100, politics.cliques[clique] + 12)
    politics.unrest = Math.min(100, politics.unrest + 5)
    faction.resources.stone = Math.floor(faction.resources.stone * 0.85)
    faction.resources.food = Math.floor(faction.resources.food * 0.85)
    for (const city of Object.values(state.cities)) {
      if (city.owner !== factionId) continue
      city.loyalty = Math.max(0, city.loyalty - 5)
    }
    politics.coup = null
    politics.lastCoupTurn = state.turn
    message = (auto ? '期限已至，' : '') + faction.name + ' 向' + cliqueName + '妥协：库房与人心皆损。'
    addLog(state, '【宗门权斗】' + message, 'bad')
    return { message, ended: false }
  }

  // 镇压：权威 + 忠于掌门的战力占比决定成功率
  const loyalPower = Object.values(state.characters)
    .filter((character) => character.factionId === factionId && character.clique !== clique)
    .reduce((sum, character) => sum + charPower(state, character), 0)
  const rebelPower = cliqueMembers(state, factionId, clique).reduce(
    (sum, character) => sum + charPower(state, character),
    0,
  )
  const loyalShare = loyalPower / Math.max(1, loyalPower + rebelPower)
  const chance = Math.max(0.1, Math.min(0.9, 0.2 + politics.authority / 150 + loyalShare * 0.35 - politics.cliques[clique] / 300))
  const success = nextFloat(state) < chance
  if (success) {
    politics.authority = Math.min(100, politics.authority + 15)
    politics.cliques[clique] = Math.max(5, politics.cliques[clique] - 20)
    politics.unrest = Math.min(100, politics.unrest + 10)
    politics.coup = null
    politics.lastCoupTurn = state.turn
    state.stats.coupsSurvived += 1
    const ringleader = cliqueMembers(state, factionId, clique).sort(
      (a, b) => charPower(state, b) - charPower(state, a),
    )[0]
    if (ringleader) exileCharacter(state, factionId, ringleader)
    message = faction.name + ' 镇压' + cliqueName + '逼宫成功' + (ringleader ? '，' + ringleader.name + '被逐出宗门' : '') + '。'
    addLog(state, '【宗门权斗】' + message, 'good')
    return { message, ended: false }
  }

  politics.authority = Math.max(0, politics.authority - 25)
  politics.unrest = Math.min(100, politics.unrest + 15)
  faction.resources.stone = Math.floor(faction.resources.stone * 0.8)
  faction.resources.food = Math.floor(faction.resources.food * 0.8)
  for (const city of Object.values(state.cities)) {
    if (city.owner !== factionId) continue
    city.loyalty = Math.max(0, city.loyalty - 10)
  }
  // 镇压失败：最低忠诚的非都城可能被逼宫派系带走
  const lostCity = Object.values(state.cities)
    .filter((city) => city.owner === factionId && !city.isCapital)
    .sort((a, b) => a.loyalty - b.loyalty)[0]
  if (lostCity) {
    evacuateCity(state, lostCity, factionId)
    lostCity.owner = null
    lostCity.loyalty = 30
    lostCity.officials = { mayor: null, general: null, sheriff: null }
    lostCity.queue = []
    lostCity.upgrade = null
  }
  politics.coup = null
  politics.lastCoupTurn = state.turn
  message =
    faction.name + ' 镇压' + cliqueName + '失败' +
    (lostCity ? '，' + lostCity.name + ' 被逼宫派系控制，脱离宗门' : '，宗门元气大伤') + '。'
  addLog(state, '【宗门权斗】' + message, 'bad')
  return { message, ended: false }
}

/* ------------------------------------------------------------------ */
/* 玩家命令                                                            */
/* ------------------------------------------------------------------ */

export function appeaseClique(state: GameState, factionId: FactionId, clique: SectCliqueKey): string | null {
  const faction = state.factions[factionId]
  const politics = faction?.politics
  if (!faction || !politics) return '势力不存在'
  if (!SECT_CLIQUE_KEYS.includes(clique)) return '派系不合法'
  if (politics.coup) return '逼宫期间无法安抚，请先处理逼宫'
  if (faction.resources.stone < SECT_APPEASE_STONE) return '灵石不足（需 ' + SECT_APPEASE_STONE + '）'
  if (faction.resources.reputation < SECT_APPEASE_REPUTATION) {
    return '声望不足（需 ' + SECT_APPEASE_REPUTATION + '）'
  }
  faction.resources.stone -= SECT_APPEASE_STONE
  faction.resources.reputation -= SECT_APPEASE_REPUTATION
  politics.cliques[clique] = Math.max(5, politics.cliques[clique] - SECT_APPEASE_INFLUENCE)
  politics.authority = Math.min(100, politics.authority + 2)
  politics.unrest = Math.max(0, politics.unrest - 5)
  politics.appeasements += 1
  payClique(state, factionId, clique, 6)
  addLog(state, faction.name + ' 安抚' + SECT_CLIQUES[clique].name + '，赐灵石与丹药，人心稍定。', 'info')
  return null
}

export function purgeClique(state: GameState, factionId: FactionId, clique: SectCliqueKey): string | null {
  const faction = state.factions[factionId]
  const politics = faction?.politics
  if (!faction || !politics) return '势力不存在'
  if (!SECT_CLIQUE_KEYS.includes(clique)) return '派系不合法'
  if (politics.coup) return '逼宫期间无法清洗，请先处理逼宫'
  if (faction.resources.reputation < SECT_PURGE_REPUTATION) {
    return '声望不足（需 ' + SECT_PURGE_REPUTATION + '）'
  }
  const targets = cliqueMembers(state, factionId, clique).sort((a, b) => a.loyalty - b.loyalty)
  if (targets.length === 0) return '该派已无成员'
  const victim = targets[0]
  faction.resources.reputation -= SECT_PURGE_REPUTATION
  politics.cliques[clique] = Math.max(5, politics.cliques[clique] - SECT_PURGE_INFLUENCE)
  politics.authority = Math.min(100, politics.authority + 10)
  politics.unrest = Math.min(100, politics.unrest + 12)
  politics.purges += 1
  state.stats.purges += 1
  for (const character of Object.values(state.characters)) {
    if (character.factionId !== factionId || character.id === victim.id) continue
    character.loyalty = Math.max(0, character.loyalty - 2)
  }
  exileCharacter(state, factionId, victim)
  addLog(
    state,
    faction.name + ' 清洗' + SECT_CLIQUES[clique].name + '：' + victim.name + ' 被逐出宗门，宗门震荡 +' + 12 + '。',
    'bad',
  )
  return null
}

export function promoteClique(state: GameState, factionId: FactionId, clique: SectCliqueKey): string | null {
  const faction = state.factions[factionId]
  const politics = faction?.politics
  if (!faction || !politics) return '势力不存在'
  if (!SECT_CLIQUE_KEYS.includes(clique)) return '派系不合法'
  if (politics.coup) return '逼宫期间无法擢升，请先处理逼宫'
  if (faction.resources.stone < SECT_PROMOTE_STONE) return '灵石不足（需 ' + SECT_PROMOTE_STONE + '）'
  const candidate = cliqueMembers(state, factionId, clique).sort(
    (a, b) => b.loyalty - a.loyalty || charPower(state, b) - charPower(state, a),
  )[0]
  if (!candidate) return '该派已无成员'
  faction.resources.stone -= SECT_PROMOTE_STONE
  politics.cliques[clique] = Math.min(100, politics.cliques[clique] + SECT_PROMOTE_INFLUENCE)
  politics.authority = Math.min(100, politics.authority + 1)
  politics.unrest = Math.max(0, politics.unrest - 2)
  candidate.loyalty = Math.min(120, candidate.loyalty + 10)
  addHistory(state, candidate, '受掌门擢升')
  addLog(state, faction.name + ' 擢升' + SECT_CLIQUES[clique].name + '的 ' + candidate.name + '，赐予重宝。', 'info')
  return null
}
