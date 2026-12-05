/**
 * 开局状态构造与角色工厂。
 *
 * 这里只负责「从种子数据拼出一局游戏」，不含任何回合逻辑。
 */
import type {
  Character,
  CharId,
  City,
  CityId,
  CityOfficials,
  ComprehensionKey,
  Faction,
  FactionId,
  GameState,
  RealmTier,
  RootKey,
  Stage,
  TraitKey,
} from './types'
import { FACTION_SEEDS, PLAYER_ID } from './data/factions'
import { CITY_SEEDS, SITE_SEEDS, terrainAtHex } from './data/map'
import { createDungeons } from './data/dungeons'
import { CHARACTER_SEEDS } from './data/characters'
import { COMPREHENSION_KEYS, COMPREHENSIONS, ROOTS, ROOT_KEYS, TRAITS, TRAIT_KEYS } from './data/attributes'
import { randomName } from './data/names'
import { CITY_LEVELS } from './data/cityLevels'
import { pickWeighted, randInt } from './rng'

export const SCHEMA_VERSION = 2
export const MAX_TURNS = 150

/** 年号：天元 N 年 */
export function yearOf(state: GameState): number {
  return state.startYear + state.turn - 1
}

/** 自增 ID，同种子下可复现 */
export function makeId(state: GameState, prefix: string): string {
  state.seq += 1
  return prefix + '_' + state.seq.toString(36)
}

export interface CreateCharacterOptions {
  cityId: CityId
  factionId: FactionId | null
  realm?: RealmTier
  stage?: Stage
  root?: RootKey
  comprehension?: ComprehensionKey
  traits?: TraitKey[]
  name?: string
  age?: number
  loyalty?: number
}

function pickRoot(state: GameState): RootKey {
  const hasVoid = Object.values(state.characters).some((c) => c.root === 'void')
  const entries = ROOT_KEYS.filter((k) => k !== 'void' || !hasVoid).map((k) => ({
    item: k,
    weight: ROOTS[k].weight,
  }))
  return pickWeighted(state, entries)
}

function pickComprehension(state: GameState): ComprehensionKey {
  return pickWeighted(
    state,
    COMPREHENSION_KEYS.map((k) => ({ item: k, weight: COMPREHENSIONS[k].weight })),
  )
}

function pickTraits(state: GameState): TraitKey[] {
  const roll = randInt(state, 0, 99)
  const count = roll < 45 ? 0 : roll < 85 ? 1 : 2
  const pool = [...TRAIT_KEYS]
  const picked: TraitKey[] = []
  for (let i = 0; i < count && pool.length > 0; i++) {
    const key = pickWeighted(
      state,
      pool.map((k) => ({ item: k, weight: TRAITS[k].weight })),
    )
    picked.push(key)
    pool.splice(pool.indexOf(key), 1)
  }
  return picked
}

/** 生成一名随机修士并加入 state（会推进 rng 与 seq） */
export function createCharacter(state: GameState, opts: CreateCharacterOptions): Character {
  const realm: RealmTier = opts.realm ?? 1
  const stage: Stage = opts.stage ?? 0
  const character: Character = {
    id: makeId(state, 'c'),
    name: opts.name ?? randomName(state),
    factionId: opts.factionId,
    location: { kind: 'city', cityId: opts.cityId },
    realm,
    stage,
    exp: 0,
    age: opts.age ?? 16 + randInt(state, 0, 12),
    loyalty: opts.loyalty ?? 55 + randInt(state, 0, 25),
    root: opts.root ?? pickRoot(state),
    comprehension: opts.comprehension ?? pickComprehension(state),
    traits: opts.traits ?? pickTraits(state),
    injuredUntilTurn: 0,
    equipment: {},
    bonus: { powerPct: 0, cultPct: 0, breakBonus: 0, lifespan: 0 },
    buffs: [],
    expeditionTurn: 0,
    history: [{ turn: state.turn, year: yearOf(state), text: '灵根检测入选' }],
    bio: '自幼在城中长大，资质平平，直到灵根检测那一日。',
    originCityId: opts.cityId,
  }
  state.characters[character.id] = character
  return character
}

export function createInitialState(seedInput: number): GameState {
  const seed = (seedInput >>> 0) || 1

  const state: GameState = {
    schemaVersion: SCHEMA_VERSION,
    seed,
    rngState: seed,
    turn: 1,
    maxTurns: MAX_TURNS,
    startYear: 1,
    playerId: PLAYER_ID,
    factions: {},
    cities: {},
    characters: {},
    legions: {},
    sites: {},
    dungeons: createDungeons(),
    items: {},
    autoBreakthrough: true,
    offers: [],
    log: [],
    eventCounts: {},
    status: 'playing',
    ending: null,
    seq: 100,
    stats: {
      battles: 0,
      citiesTaken: 0,
      citiesLost: 0,
      charsLost: 0,
      breakthroughs: 0,
      breakthroughsFailed: 0,
      dungeonsCleared: 0,
      itemsCrafted: 0,
    },
  }

  for (const seedFaction of FACTION_SEEDS) {
    const faction: Faction = {
      id: seedFaction.id,
      name: seedFaction.name,
      seal: seedFaction.seal,
      color: seedFaction.color,
      isPlayer: seedFaction.isPlayer,
      resources: {
        stone: seedFaction.stone,
        food: seedFaction.food,
        materials: { ...seedFaction.materials },
        faith: 0,
        reputation: 30,
      },
      inventory: [],
      ai: seedFaction.persona
        ? { persona: seedFaction.persona, aggression: seedFaction.aggression }
        : null,
      alive: true,
      foundedYear: seedFaction.foundedYear,
      motto: seedFaction.motto,
    }
    state.factions[faction.id] = faction
  }

  for (const seedCity of CITY_SEEDS) {
    const city: City = {
      id: seedCity.id,
      name: seedCity.name,
      level: seedCity.level,
      hex: { ...seedCity.hex },
      terrain: terrainAtHex(seedCity.hex),
      owner: seedCity.owner,
      population: Math.min(seedCity.population, CITY_LEVELS[seedCity.level].popCap),
      loyalty: seedCity.loyalty,
      buildings: { ...seedCity.buildings },
      queue: [],
      upgrade: null,
      taxRate: seedCity.taxRate,
      officials: { mayor: null, general: null, sheriff: null },
      garrison: { militia: seedCity.militia },
      detectProgress: 0,
      specialty: seedCity.specialty,
      flavor: seedCity.flavor,
      isCapital: seedCity.isCapital ?? false,
      foundedYear: -200,
    }
    state.cities[city.id] = city
  }

  for (const seedSite of SITE_SEEDS) {
    state.sites[seedSite.id] = {
      id: seedSite.id,
      hex: { ...seedSite.hex },
      tier: seedSite.tier,
      kind: seedSite.kind,
      name: seedSite.name,
    }
  }

  for (const seedChar of CHARACTER_SEEDS) {
    const city = state.cities[seedChar.cityId]
    const character: Character = {
      id: seedChar.id,
      name: seedChar.name,
      factionId: city?.owner ?? null,
      location: { kind: 'city', cityId: seedChar.cityId },
      realm: seedChar.realm,
      stage: seedChar.stage,
      exp: 0,
      age: seedChar.age,
      loyalty: seedChar.loyalty,
      root: seedChar.root,
      comprehension: seedChar.comprehension,
      traits: [...seedChar.traits],
      injuredUntilTurn: 0,
      equipment: {},
      bonus: { powerPct: 0, cultPct: 0, breakBonus: 0, lifespan: 0 },
      buffs: [],
      expeditionTurn: 0,
      history: [{ turn: 1, year: 1, text: '已在宗门名册之中' }],
      bio: seedChar.bio,
      originCityId: seedChar.cityId,
    }
    state.characters[character.id] = character
  }

  // 开局给两个候选弟子，第一屏就能体验招揽
  for (const cityId of ['linjiang', 'tianshu']) {
    const candidate = createCharacter(state, { cityId, factionId: null })
    state.offers.push({
      id: makeId(state, 'offer'),
      cityId,
      characterId: candidate.id,
      cost: 200,
    })
  }

  const officialsByCity: Record<string, Partial<CityOfficials>> = {
    tianshu: { mayor: 'c_lingchen' },
    linjiang: { mayor: 'c_lingshuang', general: 'c_shenyan', sheriff: 'c_baizhi' },
    yunmeng: { mayor: 'c_suwan' },
    luoxia: { mayor: 'c_luchuan' },
    chixiao: { mayor: 'c_huoya' },
    fentian: { mayor: 'c_chiyan' },
    luoyan: { mayor: 'c_shigandang' },
    wanshou: { mayor: 'c_canglang' },
    cangwu: { mayor: 'c_tieyu' },
  }
  for (const [cityId, roles] of Object.entries(officialsByCity)) {
    const city = state.cities[cityId]
    if (!city) continue
    city.officials.mayor = roles.mayor ?? null
    city.officials.general = roles.general ?? null
    city.officials.sheriff = roles.sheriff ?? null
    const roleNames: Record<string, string> = { mayor: '城主', general: '主将', sheriff: '治安官' }
    for (const [role, charId] of Object.entries(roles)) {
      if (!charId) continue
      const official = state.characters[charId]
      if (official) {
        official.history.unshift({ turn: 1, year: 1, text: '任 ' + city.name + ' ' + (roleNames[role] ?? '执事') })
      }
    }
  }

  const opening: Array<{ text: string; kind: 'info' | 'good' | 'bad' | 'war' | 'cult' }> = [
    { text: '天元元年 · 春。青玄宗山门大开，三峰弟子列于天枢峰下。', kind: 'info' },
    { text: '赤霄阁在落霞城秘密传教，落霞城忠诚持续下降。', kind: 'bad' },
    { text: '掌门凌沧溟闭关前留下一句话：东域要变天了。', kind: 'info' },
  ]
  state.log = opening.map((entry, index) => ({
    id: index + 1,
    turn: 1,
    year: 1,
    text: entry.text,
    kind: entry.kind,
  }))

  return state
}

export function characterName(state: GameState, id: CharId | null): string {
  if (!id) return '空缺'
  return state.characters[id]?.name ?? '未知'
}

export function characterById(state: GameState, id: CharId): Character | null {
  return state.characters[id] ?? null
}

/** 该城当前驻守的修士（由 location 推导，不存冗余列表） */
export function charactersInCity(state: GameState, cityId: CityId): Character[] {
  const city = state.cities[cityId]
  if (!city) return []
  return Object.values(state.characters).filter(
    (c) => c.location.kind === 'city' && c.location.cityId === cityId && c.factionId === city.owner,
  )
}
