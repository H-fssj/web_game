/**
 * 存档：外层信封 + 版本迁移 + 引用完整性修复。
 *
 * 原则：
 * - 存档永远带 schemaVersion，结构一改就 +1，并在 MIGRATIONS 里补一条迁移函数。
 * - 读档时做「修复式校验」：缺角色/缺城池/缺物品这类引用问题清掉并给出警告，而不是让玩家崩档。
 */
import { z } from 'zod'
import type { EquipSlot, GameState, Item, LogEntry } from './types'
import { SCHEMA_VERSION } from './state'
import { DUNGEON_SEEDS, createDungeons } from './data/dungeons'
import { recipeOf } from './data/items'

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

  const cityIds = new Set(Object.keys(state.cities))
  const factionIds = new Set(Object.keys(state.factions))

  for (const city of Object.values(state.cities)) {
    if (city.owner && !factionIds.has(city.owner)) {
      city.owner = null
      warnings.push(city.name + ' 的归属势力不存在，已转为中立')
    }
    for (const role of ['mayor', 'general', 'sheriff'] as const) {
      const id = city.officials[role]
      if (!id) continue
      const character = state.characters[id]
      if (!character || character.factionId !== city.owner || character.location.kind !== 'city' || character.location.cityId !== city.id) {
        city.officials[role] = null
        warnings.push(city.name + ' 的' + role + '任命失效，已清除')
      }
    }
    if (!city.buildings || typeof city.buildings !== 'object') city.buildings = {}
    if (!Array.isArray(city.queue)) city.queue = []
    if (!city.garrison || typeof city.garrison.militia !== 'number') city.garrison = { militia: 0 }
    if (city.upgrade && (typeof city.upgrade.remainingTurns !== 'number' || typeof city.upgrade.totalTurns !== 'number')) {
      city.upgrade = null
    }
    if (!city.upgrade || !city.owner) city.upgrade = null
    city.population = Math.max(100, city.population)
    city.loyalty = Math.max(0, Math.min(100, city.loyalty))
  }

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
    if (legion.charIds.length === 0 && legion.militia <= 0) delete state.legions[id]
  }

  state.offers = (state.offers ?? []).filter((offer) => {
    const character = state.characters[offer.characterId]
    return !!character && !character.factionId && cityIds.has(offer.cityId)
  })

  for (const faction of Object.values(state.factions)) {
    faction.resources.stone = Math.max(0, faction.resources.stone)
    faction.resources.food = Math.max(0, faction.resources.food)
    if (!faction.resources.materials) faction.resources.materials = {}
    const materials = faction.resources.materials
    for (const key of Object.keys(materials)) {
      const tier = Number(key)
      const amount = Math.max(0, Math.floor(Number(materials[Number(key)]) || 0))
      delete materials[Number(key)]
      if (Number.isFinite(tier) && tier > 0 && tier <= 5) materials[tier] = amount
    }
  }

  warnings.push(...repairDungeons(state))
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
    }
  } else {
    state.stats.dungeonsCleared = state.stats.dungeonsCleared ?? 0
    state.stats.itemsCrafted = state.stats.itemsCrafted ?? 0
  }
  if (typeof state.autoBreakthrough !== 'boolean') state.autoBreakthrough = true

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
    dungeon.cooldownUntilTurn = Number.isFinite(dungeon.cooldownUntilTurn) ? Math.max(0, dungeon.cooldownUntilTurn) : 0
    dungeon.clears = Number.isFinite(dungeon.clears) ? Math.max(0, dungeon.clears) : 0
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
    if (!character.equipment || typeof character.equipment !== 'object') character.equipment = {}
    for (const slot of ['weapon', 'armor', 'accessory'] as EquipSlot[]) {
      const id = character.equipment[slot]
      if (!id) continue
      const item = state.items[id]
      const recipe = item ? recipeOf(item.recipeKey) : null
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
