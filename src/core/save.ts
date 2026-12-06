/**
 * 存档：外层信封 + 版本迁移 + 引用完整性修复。
 *
 * 原则：
 * - 存档永远带 schemaVersion，结构一改就 +1，并在 MIGRATIONS 里补一条迁移函数。
 * - 读档时做「修复式校验」：缺角色/缺城池/缺物品这类引用问题清掉并给出警告，而不是让玩家崩档。
 * - v0.3 的大地图会新增势力/城池/点位；旧档按「保留玩家进度 + 补新内容」迁移。
 */
import { z } from 'zod'
import type {
  City,
  DiploPair,
  EquipSlot,
  Faction,
  GameState,
  Item,
  LogEntry,
  MaterialStock,
} from './types'
import { SCHEMA_VERSION } from './state'
import { DUNGEON_SEEDS, createDungeons } from './data/dungeons'
import { RECIPE_BY_KEY, recipeOf } from './data/items'
import { CITY_SEEDS, SITE_SEEDS, regionAtHex, terrainAtHex } from './data/map'
import { CHARACTER_SEEDS } from './data/characters'
import { FACTION_SEEDS, INITIAL_WARS, buildInitialRelations, relationKey } from './data/factions'
import { MATERIALS, MATERIAL_KINDS, materialIdsOf } from './data/materials'
import { DEFAULT_MODE, computeModeModifiers, normalizeMode } from './data/modes'
import { cliqueForCharacter, initialSectPolitics, stableRoll } from './data/sects'
import { TECHNIQUES, initialTechniqueFor, techniqueSlots } from './data/techniques'
import { SECT_POLICIES } from './data/policies'
import { storylineOf } from './data/storylines'
import { findPath } from './pathfinding'
import { hexKey } from './hex'
import { revealFogForFaction, visibleHexKeys } from './fog'
import { EVIL_SACRIFICE_GOAL } from './data/victories'

export const SAVE_KIND = 'jiuxianjie-save'

const envelopeSchema = z.object({
  kind: z.literal(SAVE_KIND),
  version: z.number().int().min(1),
  savedAt: z.string().optional(),
  state: z.record(z.unknown()),
})

export function serializeSave(state: GameState): string {
  return JSON.stringify({
    kind: SAVE_KIND,
    version: SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    state,
  })
}

type AnyState = Record<string, unknown>
type AnyRecord = Record<string, AnyState>

function asRecord(value: unknown): AnyRecord {
  return value && typeof value === 'object' ? (value as AnyRecord) : {}
}

/** 结构迁移：键是「源版本」，函数把源版本升级到 +1 */
const MIGRATIONS: Record<number, (state: AnyState) => AnyState> = {
  /** v1 → v2：城池扩建、9 境、秘境、成品与装备、自动突破开关 */
  1: (state) => {
    const next: AnyState = { ...state }
    next.autoBreakthrough = true
    next.dungeons = createDungeons()
    next.items = {}
    const stats = next.stats && typeof next.stats === 'object' ? (next.stats as AnyState) : {}
    next.stats = {
      battles: 0,
      citiesTaken: 0,
      citiesLost: 0,
      charsLost: 0,
      breakthroughs: 0,
      breakthroughsFailed: 0,
      ...stats,
      dungeonsCleared: 0,
      itemsCrafted: 0,
    }
    for (const faction of Object.values(asRecord(next.factions))) {
      faction.inventory = []
    }
    for (const character of Object.values(asRecord(next.characters))) {
      character.equipment = {}
      character.bonus = { powerPct: 0, cultPct: 0, breakBonus: 0, lifespan: 0 }
      character.buffs = []
      character.expeditionTurn = 0
    }
    for (const city of Object.values(asRecord(next.cities))) {
      city.upgrade = null
    }
    return next
  },

  /** v2 → v3：模式、外交、联盟、具名材料、大地图寻路 */
  2: (state) => {
    const next: AnyState = { ...state }
    next.mode = { ...DEFAULT_MODE, conditions: [] }
    next.maxTurns = 180
    next.diplomacy = {}
    next.alliances = {}
    next.diplomacyOffers = []
    const stats = next.stats && typeof next.stats === 'object' ? (next.stats as AnyState) : {}
    next.stats = {
      battles: 0,
      citiesTaken: 0,
      citiesLost: 0,
      charsLost: 0,
      breakthroughs: 0,
      breakthroughsFailed: 0,
      dungeonsCleared: 0,
      itemsCrafted: 0,
      ...stats,
      alliancesFormed: 0,
      electionsWon: 0,
      peaceMade: 0,
      materialsGathered: 0,
    }
    for (const faction of Object.values(asRecord(next.factions))) {
      faction.disposition = faction.isPlayer ? 'friendly' : 'neutral'
      faction.bio = ''
      faction.resources = (faction.resources ?? {}) as AnyState
      const resources = faction.resources as AnyState
      resources.materials = migrateMaterialStock(resources.materials)
    }
    for (const legion of Object.values(asRecord(next.legions))) {
      legion.path = []
      legion.moveCost = 0
    }
    return next
  },

  /** v4 → v5：宗门权斗、飞升、AI 情报、逐格行军、势力/地图扩展 */
  4: (state) => {
    const next: AnyState = { ...state }
    const ritual = next.ritual && typeof next.ritual === 'object' ? (next.ritual as AnyState) : {}
    next.ritual = {
      seals: Array.isArray(ritual.seals) ? ritual.seals : [],
      blood: Number(ritual.blood) || 0,
      nineImmortalsTurn: typeof ritual.nineImmortalsTurn === 'number' ? ritual.nineImmortalsTurn : null,
      evilSacrificeTurn: typeof ritual.evilSacrificeTurn === 'number' ? ritual.evilSacrificeTurn : null,
      ascension: { charId: null, startedTurn: 0, completeTurn: 0, tribulations: 0 },
      lastSacrificeTurn: 0,
    }
    next.aiIntel = {}
    const stats = next.stats && typeof next.stats === 'object' ? (next.stats as AnyState) : {}
    next.stats = {
      battles: 0,
      citiesTaken: 0,
      citiesLost: 0,
      charsLost: 0,
      breakthroughs: 0,
      breakthroughsFailed: 0,
      dungeonsCleared: 0,
      itemsCrafted: 0,
      alliancesFormed: 0,
      electionsWon: 0,
      peaceMade: 0,
      materialsGathered: 0,
      assassinations: 0,
      duelsWon: 0,
      sacrifices: 0,
      ...stats,
      coupsSurvived: Number(stats.coupsSurvived) || 0,
      purges: Number(stats.purges) || 0,
      sacrificeBacklashes: Number(stats.sacrificeBacklashes) || 0,
      ascensions: Number(stats.ascensions) || 0,
    }
    for (const faction of Object.values(asRecord(next.factions))) {
      const isPlayer = !!faction.isPlayer
      faction.politics = initialSectPolitics(isPlayer)
    }
    for (const character of Object.values(asRecord(next.characters))) {
      const traits = Array.isArray(character.traits) ? (character.traits as string[]) : []
      const root = (typeof character.root === 'string' ? character.root : 'mixed') as
        | 'mixed'
        | 'low'
        | 'mid'
        | 'high'
        | 'earth'
        | 'heaven'
        | 'void'
      const id = typeof character.id === 'string' ? character.id : 'unknown'
      character.clique = cliqueForCharacter(
        traits as Parameters<typeof cliqueForCharacter>[0],
        root as Parameters<typeof cliqueForCharacter>[1],
        stableRoll(id),
      )
    }
    for (const legion of Object.values(asRecord(next.legions))) {
      legion.pathIndex = 0
      legion.stance = 'march'
      legion.interceptTargetId = null
    }
    for (const city of Object.values(asRecord(next.cities))) {
      city.ritualCooldownUntilTurn = 0
    }
    return next
  },

  /** v5 → v6：补给线、符箓/法宝/功法书、功法、国策、人物线、挑战/无尽模式 */
  5: (state) => {
    const next: AnyState = { ...state }
    const mode = next.mode && typeof next.mode === 'object' ? (next.mode as AnyState) : {}
    const modeType = mode.modeType === 'endless' ? 'endless' : 'challenge'
    next.mode = {
      modeType,
      difficulty: mode.difficulty ?? 'normal',
      conditions: Array.isArray(mode.conditions) ? mode.conditions : [],
    }
    next.maxTurns = modeType === 'endless' ? 0 : Number(next.maxTurns) || 180
    const stats = next.stats && typeof next.stats === 'object' ? (next.stats as AnyState) : {}
    next.stats = {
      ...stats,
      supplyRaids: 0,
      supplyLosses: 0,
      techniquesLearned: 0,
      policiesEnacted: 0,
      storylinesResolved: 0,
    }
    for (const character of Object.values(asRecord(next.characters))) {
      const traits = Array.isArray(character.traits) ? (character.traits as string[]) : []
      const root = (typeof character.root === 'string' ? character.root : 'mixed') as Parameters<typeof cliqueForCharacter>[1]
      const id = typeof character.id === 'string' ? character.id : 'unknown'
      const clique = character.clique ?? cliqueForCharacter(traits as Parameters<typeof cliqueForCharacter>[0], root, stableRoll(id))
      character.clique = clique
      const realm = Number(character.realm) || 1
      const initial = initialTechniqueFor(clique as Parameters<typeof initialTechniqueFor>[0], realm, id)
      character.techniques = initial ? [initial] : []
    }
    for (const legion of Object.values(asRecord(next.legions))) {
      legion.supply = 100
    }
    for (const faction of Object.values(asRecord(next.factions))) {
      const politics = faction.politics && typeof faction.politics === 'object' ? (faction.politics as AnyState) : {}
      politics.policy = null
      politics.policyUntilTurn = 0
      politics.storyline = null
      politics.completedStorylines = []
      faction.politics = politics
    }
    return next
  },

  /** v3 → v4：战争迷雾、城池情报、九仙/邪祭仪式进度、密战统计 */
  3: (state) => {
    const next: AnyState = { ...state }
    next.fog = {}
    next.intel = {}
    next.ritual = { seals: [], blood: 0, nineImmortalsTurn: null, evilSacrificeTurn: null }
    const stats = next.stats && typeof next.stats === 'object' ? (next.stats as AnyState) : {}
    next.stats = {
      battles: 0,
      citiesTaken: 0,
      citiesLost: 0,
      charsLost: 0,
      breakthroughs: 0,
      breakthroughsFailed: 0,
      dungeonsCleared: 0,
      itemsCrafted: 0,
      alliancesFormed: 0,
      electionsWon: 0,
      peaceMade: 0,
      materialsGathered: 0,
      ...stats,
      assassinations: 0,
      duelsWon: 0,
      sacrifices: 0,
    }
    return next
  },
}

export interface LoadResult {
  ok: boolean
  state: GameState | null
  error: string | null
  warnings: string[]
}

export function deserializeSave(raw: string): LoadResult {
  const invalid = (error: string): LoadResult => ({ ok: false, state: null, error, warnings: [] })

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return invalid('不是合法的 JSON 文件')
  }

  const envelope = envelopeSchema.safeParse(parsed)
  if (!envelope.success) return invalid('存档格式不正确（缺少 kind / version / state）')
  if (envelope.data.version > SCHEMA_VERSION) {
    return invalid('存档来自更新的版本，请升级游戏后再读取')
  }

  let state = envelope.data.state as AnyState
  for (let version = envelope.data.version; version < SCHEMA_VERSION; version++) {
    const migrate = MIGRATIONS[version]
    if (!migrate) return invalid('缺少 v' + version + ' → v' + (version + 1) + ' 的迁移函数')
    state = migrate(state)
  }
  state.schemaVersion = SCHEMA_VERSION

  if (
    typeof state.turn !== 'number' ||
    typeof state.playerId !== 'string' ||
    typeof state.factions !== 'object' ||
    typeof state.cities !== 'object' ||
    typeof state.characters !== 'object'
  ) {
    return invalid('存档缺少必要字段')
  }

  let warnings: string[]
  try {
    warnings = repairState(state as unknown as GameState)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return invalid('存档内容损坏：' + message)
  }
  return { ok: true, state: state as unknown as GameState, error: null, warnings }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.max(min, Math.min(max, value))
}

/**
 * 把 v2 的「按阶整数库存」迁到 v3 的具名材料：
 * 按类拆分，余数归灵草，保证总份数不丢。
 */
function migrateMaterialStock(raw: unknown): MaterialStock {
  const out: MaterialStock = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const amount = Math.max(0, Math.floor(Number(value) || 0))
    if (amount <= 0) continue
    if (MATERIALS[key]) {
      out[key] = (out[key] ?? 0) + amount
      continue
    }
    const tier = Number(key)
    if (!Number.isInteger(tier) || tier < 1 || tier > 5) continue
    const weights: Array<[string, number]> =
      tier <= 2
        ? [
            ['herb', 0.5],
            ['ore', 0.35],
            ['beast', 0.15],
          ]
        : [
            ['herb', 0.4],
            ['ore', 0.3],
            ['beast', 0.15],
            ['jade', 0.1],
            ['relic', 0.05],
          ]
    let remaining = amount
    for (let i = 0; i < weights.length; i++) {
      const [kind, weight] = weights[i]
      const isLast = i === weights.length - 1
      const take = isLast ? remaining : Math.floor(amount * weight)
      remaining -= take
      if (take <= 0) continue
      const ids = materialIdsOf(tier, kind as (typeof MATERIAL_KINDS)[number])
      const materialId = ids[0] ?? 'h' + tier
      out[materialId] = (out[materialId] ?? 0) + take
    }
    if (remaining > 0) out['h' + tier] = (out['h' + tier] ?? 0) + remaining
  }
  return out
}

function normalizeMaterialStock(raw: unknown): MaterialStock {
  const out: MaterialStock = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!MATERIALS[key]) continue
    const amount = Math.max(0, Math.floor(Number(value) || 0))
    if (amount > 0) out[key] = amount
  }
  return out
}

/** 引用完整性修复，返回给玩家看的警告 */
export function repairState(state: GameState): string[] {
  const warnings: string[] = []

  if (!state.factions[state.playerId]) {
    const first = Object.keys(state.factions)[0]
    if (!first) {
      throw new Error('存档中没有势力')
    }
    state.playerId = first
    warnings.push('玩家势力丢失，已切换到 ' + first)
  }

  state.mode = normalizeMode(state.mode)
  state.maxTurns = computeModeModifiers(state.mode).maxTurns
  if (!state.alliances || typeof state.alliances !== 'object') state.alliances = {}
  if (!state.diplomacy || typeof state.diplomacy !== 'object') state.diplomacy = {}
  if (!Array.isArray(state.diplomacyOffers)) state.diplomacyOffers = []
  if (!state.fog || typeof state.fog !== 'object') state.fog = {}
  if (!state.intel || typeof state.intel !== 'object') state.intel = {}
  if (!state.ritual || typeof state.ritual !== 'object') {
    state.ritual = {
      seals: [],
      blood: 0,
      nineImmortalsTurn: null,
      evilSacrificeTurn: null,
      ascension: { charId: null, startedTurn: 0, completeTurn: 0, tribulations: 0 },
      lastSacrificeTurn: 0,
    }
  } else {
    if (!Array.isArray(state.ritual.seals)) state.ritual.seals = []
    state.ritual.blood = clamp(Number(state.ritual.blood) || 0, 0, EVIL_SACRIFICE_GOAL)
    state.ritual.nineImmortalsTurn =
      typeof state.ritual.nineImmortalsTurn === 'number' ? state.ritual.nineImmortalsTurn : null
    state.ritual.evilSacrificeTurn =
      typeof state.ritual.evilSacrificeTurn === 'number' ? state.ritual.evilSacrificeTurn : null
    const ascension = state.ritual.ascension
    if (!ascension || typeof ascension !== 'object') {
      state.ritual.ascension = { charId: null, startedTurn: 0, completeTurn: 0, tribulations: 0 }
    } else {
      state.ritual.ascension = {
        charId: typeof ascension.charId === 'string' ? ascension.charId : null,
        startedTurn: Math.max(0, Number(ascension.startedTurn) || 0),
        completeTurn: Math.max(0, Number(ascension.completeTurn) || 0),
        tribulations: Math.max(0, Number(ascension.tribulations) || 0),
      }
    }
    state.ritual.lastSacrificeTurn = Math.max(0, Number(state.ritual.lastSacrificeTurn) || 0)
  }
  if (!state.aiIntel || typeof state.aiIntel !== 'object') state.aiIntel = {}

  warnings.push(...ensureFactionContent(state))
  warnings.push(...ensureCityContent(state))

  const cityIds = new Set(Object.keys(state.cities))
  const factionIds = new Set(Object.keys(state.factions))

  for (const city of Object.values(state.cities)) {
    if (city.owner && !factionIds.has(city.owner)) {
      city.owner = null
      warnings.push(city.name + ' 的归属势力不存在，已转为中立')
    }
    city.name = CITY_SEEDS.find((seed) => seed.id === city.id)?.name ?? city.name
    city.hex = { ...(CITY_SEEDS.find((seed) => seed.id === city.id)?.hex ?? city.hex) }
    city.terrain = terrainAtHex(city.hex)
    city.region = regionAtHex(city.hex).name
    city.isCapital = CITY_SEEDS.find((seed) => seed.id === city.id)?.isCapital ?? city.isCapital
    for (const role of ['mayor', 'general', 'sheriff'] as const) {
      const id = city.officials[role]
      if (!id) continue
      const character = state.characters[id]
      if (
        !character ||
        character.factionId !== city.owner ||
        character.location.kind !== 'city' ||
        character.location.cityId !== city.id
      ) {
        city.officials[role] = null
        warnings.push(city.name + ' 的' + role + '任命失效，已清除')
      }
    }
    if (!city.buildings || typeof city.buildings !== 'object') city.buildings = {}
    if (!Array.isArray(city.queue)) city.queue = []
    if (!city.officials || typeof city.officials !== 'object') {
      city.officials = { mayor: null, general: null, sheriff: null }
    }
    if (!city.garrison || typeof city.garrison.militia !== 'number') city.garrison = { militia: 0 }
    if (city.upgrade && (typeof city.upgrade.remainingTurns !== 'number' || typeof city.upgrade.totalTurns !== 'number')) {
      city.upgrade = null
    }
    if (!city.upgrade || !city.owner) city.upgrade = null
    city.population = Math.max(100, Number(city.population) || 100)
    city.loyalty = clamp(Number(city.loyalty) || 0, 0, 100)
    city.ritualCooldownUntilTurn = Math.max(0, Number(city.ritualCooldownUntilTurn) || 0)
  }

  warnings.push(...ensureCharacterContent(state))

  for (const [id, character] of Object.entries(state.characters)) {
    if (character.factionId && !factionIds.has(character.factionId)) {
      delete state.characters[id]
      continue
    }
    if (character.location.kind === 'city') {
      if (!cityIds.has(character.location.cityId)) {
        delete state.characters[id]
      }
    } else {
      if (!state.legions[character.location.legionId]) {
        delete state.characters[id]
      }
    }
  }

  for (const [id, legion] of Object.entries(state.legions)) {
    if (!cityIds.has(legion.fromCityId) || !cityIds.has(legion.targetCityId)) {
      delete state.legions[id]
      continue
    }
    legion.charIds = legion.charIds.filter((charId) => !!state.characters[charId])
    if (legion.charIds.length === 0 && legion.militia <= 0) {
      delete state.legions[id]
      continue
    }
    if (!Array.isArray(legion.path) || legion.path.length < 2) {
      const from = state.cities[legion.fromCityId]
      const to = state.cities[legion.targetCityId]
      const path = from && to ? findPath(from.hex, to.hex) : null
      legion.path = path && path.reachable ? path.path : from && to ? [from.hex, to.hex] : []
      legion.moveCost = path?.cost ?? 0
      legion.pathIndex = 0
      if (!Number.isFinite(legion.arriveTurn)) legion.arriveTurn = state.turn + 1
      if (!Number.isFinite(legion.departTurn)) legion.departTurn = state.turn
    }
    legion.pathIndex = Math.max(0, Math.min(Math.max(0, legion.path.length - 1), Math.floor(Number(legion.pathIndex) || 0)))
    if (legion.stance !== 'intercept' && legion.stance !== 'raid') legion.stance = 'march'
    if (legion.interceptTargetId && !state.legions[legion.interceptTargetId]) legion.interceptTargetId = null
    legion.supply = clamp(Number(legion.supply ?? 100) || 0, 0, 100)
  }

  // v0.4：补齐迷雾与首份情报；正常新档不会新增任何格，旧档则从城池视野重新点亮
  revealFogForFaction(state, state.playerId)
  const visible = visibleHexKeys(state, state.playerId)
  for (const city of Object.values(state.cities)) {
    if (city.owner === state.playerId) continue
    if (visible.has(hexKey(city.hex)) && !state.intel[city.id]) state.intel[city.id] = state.turn
  }

  state.offers = (state.offers ?? []).filter((offer) => {
    const character = state.characters[offer.characterId]
    return !!character && !character.factionId && cityIds.has(offer.cityId)
  })

  for (const faction of Object.values(state.factions)) {
    faction.resources.stone = Math.max(0, Number(faction.resources.stone) || 0)
    faction.resources.food = Math.max(0, Number(faction.resources.food) || 0)
    faction.resources.reputation = clamp(Number(faction.resources.reputation) || 0, 0, 100)
    faction.resources.materials = normalizeMaterialStock(faction.resources.materials)
    faction.inventory = Array.isArray(faction.inventory) ? faction.inventory : []
    if (!faction.disposition) faction.disposition = faction.isPlayer ? 'friendly' : 'neutral'
    if (typeof faction.bio !== 'string') faction.bio = ''
    if (!faction.politics || typeof faction.politics !== 'object') {
      faction.politics = initialSectPolitics(faction.isPlayer)
    }
  }

  warnings.push(...repairDungeons(state))
  warnings.push(...repairSites(state))
  warnings.push(...repairRitual(state))
  warnings.push(...repairPolitics(state))
  warnings.push(...repairAiIntel(state))
  warnings.push(...repairAscension(state))
  warnings.push(...repairDiplomacy(state))
  warnings.push(...repairAlliances(state))
  warnings.push(...repairItems(state))
  warnings.push(...repairCharacterExtras(state))

  if (!Array.isArray(state.log)) state.log = []
  state.log = state.log.slice(-240) as LogEntry[]
  if (!state.eventCounts) state.eventCounts = {}
  if (!state.stats) {
    state.stats = {
      battles: 0,
      citiesTaken: 0,
      citiesLost: 0,
      charsLost: 0,
      breakthroughs: 0,
      breakthroughsFailed: 0,
      dungeonsCleared: 0,
      itemsCrafted: 0,
      alliancesFormed: 0,
      electionsWon: 0,
      peaceMade: 0,
      materialsGathered: 0,
      assassinations: 0,
      duelsWon: 0,
      sacrifices: 0,
      coupsSurvived: 0,
      purges: 0,
      sacrificeBacklashes: 0,
      ascensions: 0,
      supplyRaids: 0,
      supplyLosses: 0,
      techniquesLearned: 0,
      policiesEnacted: 0,
      storylinesResolved: 0,
    }
  } else {
    state.stats.dungeonsCleared = state.stats.dungeonsCleared ?? 0
    state.stats.itemsCrafted = state.stats.itemsCrafted ?? 0
    state.stats.alliancesFormed = state.stats.alliancesFormed ?? 0
    state.stats.electionsWon = state.stats.electionsWon ?? 0
    state.stats.peaceMade = state.stats.peaceMade ?? 0
    state.stats.materialsGathered = state.stats.materialsGathered ?? 0
    state.stats.assassinations = state.stats.assassinations ?? 0
    state.stats.duelsWon = state.stats.duelsWon ?? 0
    state.stats.sacrifices = state.stats.sacrifices ?? 0
    state.stats.coupsSurvived = state.stats.coupsSurvived ?? 0
    state.stats.purges = state.stats.purges ?? 0
    state.stats.sacrificeBacklashes = state.stats.sacrificeBacklashes ?? 0
    state.stats.ascensions = state.stats.ascensions ?? 0
    state.stats.supplyRaids = state.stats.supplyRaids ?? 0
    state.stats.supplyLosses = state.stats.supplyLosses ?? 0
    state.stats.techniquesLearned = state.stats.techniquesLearned ?? 0
    state.stats.policiesEnacted = state.stats.policiesEnacted ?? 0
    state.stats.storylinesResolved = state.stats.storylinesResolved ?? 0
  }
  if (typeof state.autoBreakthrough !== 'boolean') state.autoBreakthrough = true
  if (!computeModeModifiers(state.mode).autoBreakthroughAllowed) state.autoBreakthrough = false
  if (typeof state.seq !== 'number') state.seq = 100

  return warnings
}

function ensureFactionContent(state: GameState): string[] {
  const warnings: string[] = []
  const mods = computeModeModifiers(state.mode)
  for (const seed of FACTION_SEEDS) {
    if (state.factions[seed.id]) continue
    const startMultiplier = seed.isPlayer ? mods.playerStart : mods.aiStart
    const faction: Faction = {
      id: seed.id,
      name: seed.name,
      seal: seed.seal,
      color: seed.color,
      isPlayer: seed.isPlayer,
      disposition: seed.disposition,
      resources: {
        stone: Math.round(seed.stone * startMultiplier),
        food: Math.round(seed.food * startMultiplier),
        materials: { ...seed.materials },
        faith: 0,
        reputation: 30,
      },
      inventory: [],
      ai: seed.persona ? { persona: seed.persona, aggression: seed.aggression } : null,
      alive: true,
      foundedYear: seed.foundedYear,
      motto: seed.motto,
      bio: seed.bio,
      politics: initialSectPolitics(seed.isPlayer),
    }
    state.factions[faction.id] = faction
    warnings.push('新增势力「' + seed.name + '」已加入天下')
  }
  return warnings
}

function ensureCityContent(state: GameState): string[] {
  const warnings: string[] = []
  for (const seed of CITY_SEEDS) {
    const existing = state.cities[seed.id]
    if (existing) {
      existing.hex = { ...seed.hex }
      existing.terrain = terrainAtHex(seed.hex)
      existing.region = regionAtHex(seed.hex).name
      existing.population = Math.max(100, Math.min(existing.population, 1_500_000))
      continue
    }
    const city: City = {
      id: seed.id,
      name: seed.name,
      level: seed.level,
      hex: { ...seed.hex },
      terrain: terrainAtHex(seed.hex),
      owner: seed.owner,
      population: seed.population,
      loyalty: seed.loyalty,
      buildings: { ...seed.buildings },
      queue: [],
      upgrade: null,
      taxRate: seed.taxRate,
      officials: { mayor: null, general: null, sheriff: null },
      garrison: { militia: seed.militia },
      detectProgress: 0,
      specialty: seed.specialty,
      flavor: seed.flavor,
      isCapital: seed.isCapital ?? false,
      foundedYear: -200,
      region: regionAtHex(seed.hex).name,
      ritualCooldownUntilTurn: 0,
    }
    state.cities[city.id] = city
    warnings.push('新增城池「' + seed.name + '」已加入地图')
  }
  return warnings
}

function ensureCharacterContent(state: GameState): string[] {
  const warnings: string[] = []
  for (const seed of CHARACTER_SEEDS) {
    if (state.characters[seed.id]) continue
    const city = state.cities[seed.cityId]
    if (!city) continue
    const seedClique = cliqueForCharacter(seed.traits, seed.root, stableRoll(seed.id))
    const seedTechnique = initialTechniqueFor(seedClique, seed.realm, seed.id)
    state.characters[seed.id] = {
      id: seed.id,
      name: seed.name,
      factionId: city.owner,
      location: { kind: 'city', cityId: seed.cityId },
      realm: seed.realm,
      stage: seed.stage,
      exp: 0,
      age: seed.age,
      loyalty: seed.loyalty,
      root: seed.root,
      comprehension: seed.comprehension,
      traits: [...seed.traits],
      clique: seedClique,
      techniques: seedTechnique ? [seedTechnique] : [],
      injuredUntilTurn: 0,
      equipment: {},
      bonus: { powerPct: 0, cultPct: 0, breakBonus: 0, lifespan: 0 },
      buffs: [],
      expeditionTurn: 0,
      history: [{ turn: state.turn, year: 1, text: '已在宗门名册之中' }],
      bio: seed.bio,
      originCityId: seed.cityId,
    }
    warnings.push('新增人物「' + seed.name + '」已加入 ' + city.name)
  }
  return warnings
}

function repairDungeons(state: GameState): string[] {
  const warnings: string[] = []
  if (!state.dungeons || typeof state.dungeons !== 'object') {
    state.dungeons = createDungeons()
    warnings.push('秘境数据缺失，已按当前版本补齐')
    return warnings
  }
  for (const seed of DUNGEON_SEEDS) {
    const dungeon = state.dungeons[seed.id]
    if (!dungeon) {
      state.dungeons[seed.id] = createDungeons()[seed.id]
      warnings.push('秘境「' + seed.name + '」缺失，已补齐')
      continue
    }
    dungeon.name = seed.name
    dungeon.hex = { ...seed.hex }
    dungeon.tier = seed.tier
    dungeon.lootKind = seed.lootKind
    dungeon.cooldownUntilTurn = Number.isFinite(dungeon.cooldownUntilTurn) ? Math.max(0, dungeon.cooldownUntilTurn) : 0
    dungeon.clears = Number.isFinite(dungeon.clears) ? Math.max(0, dungeon.clears) : 0
  }
  return warnings
}

function repairSites(state: GameState): string[] {
  const warnings: string[] = []
  if (!state.sites || typeof state.sites !== 'object') state.sites = {}
  for (const seed of SITE_SEEDS) {
    const site = state.sites[seed.id]
    if (!site) {
      state.sites[seed.id] = { ...seed, hex: { ...seed.hex } }
      warnings.push('资源点「' + seed.name + '」缺失，已补齐')
      continue
    }
    site.hex = { ...seed.hex }
    site.tier = seed.tier
    site.kind = seed.kind
    site.name = seed.name
  }
  return warnings
}

function repairPolitics(state: GameState): string[] {
  const warnings: string[] = []
  for (const faction of Object.values(state.factions)) {
    if (!faction.politics || typeof faction.politics !== 'object') {
      faction.politics = initialSectPolitics(faction.isPlayer)
      continue
    }
    const politics = faction.politics
    politics.authority = clamp(Number(politics.authority) || 0, 0, 100)
    politics.unrest = clamp(Number(politics.unrest) || 0, 0, 100)
    if (!politics.cliques || typeof politics.cliques !== 'object') {
      politics.cliques = { sword: 34, alchemy: 33, law: 33 }
    }
    for (const key of ['sword', 'alchemy', 'law'] as const) {
      politics.cliques[key] = clamp(Number(politics.cliques[key]) || 0, 0, 100)
    }
    politics.purges = Math.max(0, Number(politics.purges) || 0)
    politics.appeasements = Math.max(0, Number(politics.appeasements) || 0)
    politics.lastTurn = Math.max(0, Number(politics.lastTurn) || 0)
    politics.lastCoupTurn = Math.max(0, Number(politics.lastCoupTurn) || 0)
    if (politics.policy && !SECT_POLICIES[politics.policy]) politics.policy = null
    politics.policyUntilTurn = Math.max(0, Number(politics.policyUntilTurn) || 0)
    if (!politics.policy) politics.policyUntilTurn = 0
    if (!Array.isArray(politics.completedStorylines)) politics.completedStorylines = []
    if (politics.storyline) {
      const active = politics.storyline as unknown as Record<string, unknown>
      const def = storylineOf(typeof active.key === 'string' ? active.key : null)
      const character = typeof active.characterId === 'string' ? state.characters[active.characterId] : null
      if (!def || !character || character.factionId !== faction.id || !Number.isFinite(active.stage)) {
        politics.storyline = null
        warnings.push(faction.name + ' 的人物线记录损坏，已清除')
      } else {
        politics.storyline = {
          key: def.key,
          characterId: character.id,
          stage: Math.max(0, Math.min(def.stages.length - 1, Math.floor(Number(active.stage) || 0))),
          startedTurn: Math.max(0, Number(active.startedTurn) || 0),
          choices: Array.isArray(active.choices) ? (active.choices as string[]) : [],
        }
      }
    }
    if (politics.coup) {
      const validClique = ['sword', 'alchemy', 'law'].includes(politics.coup.clique)
      if (!validClique || !Number.isFinite(politics.coup.deadlineTurn)) {
        politics.coup = null
        warnings.push(faction.name + ' 的逼宫记录损坏，已清除')
      }
    }
  }
  return warnings
}

function repairAiIntel(state: GameState): string[] {
  const warnings: string[] = []
  if (!state.aiIntel || typeof state.aiIntel !== 'object') state.aiIntel = {}
  for (const [factionId, bucket] of Object.entries(state.aiIntel)) {
    if (!state.factions[factionId]) {
      delete state.aiIntel[factionId]
      continue
    }
    if (!bucket || typeof bucket !== 'object') {
      delete state.aiIntel[factionId]
      continue
    }
    for (const [cityId, intel] of Object.entries(bucket)) {
      if (!state.cities[cityId] || !intel || typeof intel !== 'object') {
        delete bucket[cityId]
        continue
      }
      intel.turn = Math.max(0, Number(intel.turn) || 0)
      intel.defense = Math.max(0, Number(intel.defense) || 0)
      intel.militia = Math.max(0, Number(intel.militia) || 0)
      intel.characters = Math.max(0, Number(intel.characters) || 0)
    }
  }
  return warnings
}

function repairAscension(state: GameState): string[] {
  const warnings: string[] = []
  const ascension = state.ritual.ascension
  if (!ascension?.charId) return warnings
  const character = state.characters[ascension.charId]
  if (!character || character.factionId !== state.playerId) {
    state.ritual.ascension = { charId: null, startedTurn: 0, completeTurn: 0, tribulations: 0 }
    warnings.push('飞升仪式施法者失效，仪式已中断')
    return warnings
  }
  if (!Number.isFinite(ascension.completeTurn) || ascension.completeTurn <= 0) {
    ascension.completeTurn = state.turn + 3
  }
  return warnings
}

function repairRitual(state: GameState): string[] {
  const warnings: string[] = []
  const validDungeons = new Set(Object.keys(state.dungeons ?? {}))
  const seals = Array.isArray(state.ritual.seals) ? state.ritual.seals : []
  const uniqueSeals = Array.from(new Set(seals.filter((id) => validDungeons.has(id))))
  if (uniqueSeals.length !== seals.length) {
    state.ritual.seals = uniqueSeals
    warnings.push('仙缘记录中有失效来源，已清理')
  }
  state.ritual.blood = clamp(Number(state.ritual.blood) || 0, 0, EVIL_SACRIFICE_GOAL)
  return warnings
}

function repairDiplomacy(state: GameState): string[] {
  const warnings: string[] = []
  const factionIds = Object.keys(state.factions)
  const defaults = buildInitialRelations()
  for (const a of factionIds) {
    for (const b of factionIds) {
      if (a >= b) continue
      const key = relationKey(a, b)
      const existing = state.diplomacy[key]
      if (existing) {
        existing.relation = clamp(Number(existing.relation) || 0, -100, 100)
        if (existing.status !== 'war' && existing.status !== 'peace') existing.status = 'peace'
        existing.truceUntilTurn = Math.max(0, Number(existing.truceUntilTurn) || 0)
        existing.warStartTurn = Math.max(0, Number(existing.warStartTurn) || 0)
        continue
      }
      const initialWar = INITIAL_WARS.some(([x, y]) => relationKey(x, y) === key)
      const pair: DiploPair = {
        relation: Math.min(defaults[key] ?? 0, initialWar ? -30 : 100),
        status: initialWar ? 'war' : 'peace',
        truceUntilTurn: 0,
        warStartTurn: initialWar ? 1 : 0,
      }
      state.diplomacy[key] = pair
    }
  }
  // 清理不存在的势力键
  for (const key of Object.keys(state.diplomacy)) {
    const [a, b] = key.split('|')
    if (!a || !b || !state.factions[a] || !state.factions[b]) delete state.diplomacy[key]
  }
  state.diplomacyOffers = state.diplomacyOffers.filter((offer) => {
    return (
      offer &&
      offer.toFactionId === state.playerId &&
      !!state.factions[offer.fromFactionId]?.alive &&
      (offer.expiresTurn ?? 0) >= state.turn
    )
  })
  if (!Array.isArray(state.diplomacyOffers)) state.diplomacyOffers = []
  return warnings
}

function repairAlliances(state: GameState): string[] {
  const warnings: string[] = []
  for (const [id, alliance] of Object.entries(state.alliances)) {
    if (!alliance || !Array.isArray(alliance.members)) {
      delete state.alliances[id]
      warnings.push('一个联盟数据损坏，已移除')
      continue
    }
    alliance.members = alliance.members.filter((factionId) => !!state.factions[factionId])
    if (alliance.members.length <= 1) {
      delete state.alliances[id]
      warnings.push('联盟「' + (alliance.name ?? id) + '」成员不足，已解散')
      continue
    }
    if (!alliance.members.includes(alliance.leaderId)) {
      alliance.leaderId = alliance.members[0]
      warnings.push('联盟「' + alliance.name + '」盟主失效，已临时推举 ' + (state.factions[alliance.leaderId]?.name ?? alliance.leaderId))
    }
    if (!alliance.campaignBonus || typeof alliance.campaignBonus !== 'object') alliance.campaignBonus = {}
    if (!alliance.votes || typeof alliance.votes !== 'object') alliance.votes = {}
    if (!Number.isFinite(alliance.electionDueTurn)) alliance.electionDueTurn = state.turn + 10
    if (alliance.targetCityId && !state.cities[alliance.targetCityId]) alliance.targetCityId = null
    let rename = alliance.name
    if (typeof rename !== 'string' || rename.length === 0) rename = '青岚盟'
    alliance.name = rename
  }
  return warnings
}

function repairItems(state: GameState): string[] {
  const warnings: string[] = []
  if (!state.items || typeof state.items !== 'object') state.items = {}
  const factionIds = new Set(Object.keys(state.factions))
  for (const [id, item] of Object.entries(state.items)) {
    const record = item as Item
    if (!record || typeof record !== 'object' || !factionIds.has(record.factionId) || !recipeOf(record.recipeKey)) {
      delete state.items[id]
      warnings.push('一件物品来源失效，已移除')
    }
  }
  return warnings
}

function repairCharacterExtras(state: GameState): string[] {
  const warnings: string[] = []
  const equipped = new Set<string>()
  for (const character of Object.values(state.characters)) {
    if (
      character.clique !== 'sword' &&
      character.clique !== 'alchemy' &&
      character.clique !== 'law'
    ) {
      const traits = Array.isArray(character.traits) ? character.traits : []
      character.clique = cliqueForCharacter(
        traits,
        character.root,
        stableRoll(character.id),
      )
    }
    if (!character.bonus || typeof character.bonus !== 'object') {
      character.bonus = { powerPct: 0, cultPct: 0, breakBonus: 0, lifespan: 0 }
    }
    character.bonus.powerPct = Number(character.bonus.powerPct) || 0
    character.bonus.cultPct = Number(character.bonus.cultPct) || 0
    character.bonus.breakBonus = Number(character.bonus.breakBonus) || 0
    character.bonus.lifespan = Number(character.bonus.lifespan) || 0
    if (!Array.isArray(character.buffs)) character.buffs = []
    character.buffs = character.buffs.filter((buff) => buff && typeof buff.untilTurn === 'number')
    if (!Number.isFinite(character.expeditionTurn)) character.expeditionTurn = 0
    if (!Array.isArray(character.techniques)) character.techniques = []
    character.techniques = Array.from(
      new Set(character.techniques.filter((key) => typeof key === 'string' && !!TECHNIQUES[key])),
    ).slice(0, techniqueSlots(character.realm))
    if (!character.equipment || typeof character.equipment !== 'object') character.equipment = {}
    for (const slot of ['weapon', 'armor', 'accessory', 'talisman', 'artifact'] as EquipSlot[]) {
      const id = character.equipment[slot]
      if (!id) continue
      const item = state.items[id]
      const recipe = item ? RECIPE_BY_KEY[item.recipeKey] : null
      if (!item || item.factionId !== character.factionId || !recipe || recipe.kind !== slot) {
        delete character.equipment[slot]
        warnings.push(character.name + ' 的装备失效，已卸下')
        continue
      }
      equipped.add(id)
    }
  }

  for (const faction of Object.values(state.factions)) {
    const owned = Object.values(state.items)
      .filter((item) => item.factionId === faction.id && !equipped.has(item.id))
      .map((item) => item.id)
    if (!Array.isArray(faction.inventory)) {
      faction.inventory = owned
      warnings.push(faction.name + ' 的府库缺失，已按成品重列')
      continue
    }
    faction.inventory = faction.inventory.filter((id) => owned.includes(id))
    for (const id of owned) {
      if (!faction.inventory.includes(id)) faction.inventory.push(id)
    }
  }
  return warnings
}
