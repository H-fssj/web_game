/**
 * 存档：外层信封 + 版本迁移 + 引用完整性修复。
 *
 * 原则：
 * - 存档永远带 schemaVersion，结构一改就 +1，并在 MIGRATIONS 里补一条迁移函数。
 * - 读档时做「修复式校验」：缺角色/缺城池这类引用问题清掉并给出警告，而不是让玩家崩档。
 */
import { z } from 'zod'
import type { GameState, LogEntry } from './types'
import { SCHEMA_VERSION } from './state'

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

/** 结构迁移：键是「源版本」，函数把源版本升级到 +1 */
const MIGRATIONS: Record<number, (state: AnyState) => AnyState> = {
  // 示例：
  // 1: (state) => ({ ...state, 新字段: 默认值 }),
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
  }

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
    }
  }

  return warnings
}
