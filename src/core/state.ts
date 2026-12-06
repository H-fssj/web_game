/**
 * 开局状态构造与角色工厂。
 *
 * 这里只负责「从种子数据拼出一局游戏」，不含任何回合逻辑。
 * v0.3：开局模式、8 势力、外交关系、联盟、25 城、具名材料都在这里落成。
 */
import type {
  Character,
  CharId,
  City,
  CityId,
  CityOfficials,
  ComprehensionKey,
  DiploOffer,
  DiploPair,
  Faction,
  FactionId,
  GameMode,
  GameState,
  RealmTier,
  RootKey,
  SectCliqueKey,
  Stage,
  TraitKey,
} from './types'
import { FACTION_SEEDS, INITIAL_WARS, PLAYER_ID, buildInitialRelations, relationKey } from './data/factions'
import { CITY_SEEDS, SITE_SEEDS, regionAtHex, terrainAtHex } from './data/map'
import { createDungeons } from './data/dungeons'
import { CHARACTER_SEEDS } from './data/characters'
import { COMPREHENSION_KEYS, COMPREHENSIONS, ROOTS, ROOT_KEYS, TRAITS, TRAIT_KEYS } from './data/attributes'
import { randomName } from './data/names'
import { CITY_LEVELS } from './data/cityLevels'
import { DEFAULT_MODE, computeModeModifiers, modeName, normalizeMode } from './data/modes'
import { pickWeighted, randInt } from './rng'
import { hexKey } from './hex'
import { revealFogForFaction, visibleHexKeys } from './fog'
import { cliqueForCharacter, initialSectPolitics, stableRoll } from './data/sects'
import { initialTechniqueFor } from './data/techniques'

export const SCHEMA_VERSION = 6
export const MAX_TURNS = 180

/**
 * 待入门弟子的修为分布：练气初期 → 筑基圆满，越高的档位概率越低。
 * 权重合计 100；改这里就等于改「天才弟子」出现率。
 */
export const RECRUIT_STAGE_WEIGHTS: Array<{ realm: RealmTier; stage: Stage; weight: number }> = [
  { realm: 1, stage: 0, weight: 34 },
  { realm: 1, stage: 1, weight: 26 },
  { realm: 1, stage: 2, weight: 19 },
  { realm: 2, stage: 0, weight: 12 },
  { realm: 2, stage: 1, weight: 6 },
  { realm: 2, stage: 2, weight: 3 },
]

/** 候选的招揽价：修为越高越贵，但仍是远低于直接培养的性价比 */
export function recruitCost(realm: RealmTier, stage: Stage): number {
  return 200 + (realm - 1) * 600 + stage * 150
}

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
  clique?: SectCliqueKey | null
  techniques?: string[]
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
  const root = opts.root ?? pickRoot(state)
  const comprehension = opts.comprehension ?? pickComprehension(state)
  const traits = opts.traits ?? pickTraits(state)
  const clique = opts.clique !== undefined ? opts.clique : cliqueForCharacter(traits, root, randInt(state, 0, 99))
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
    root,
    comprehension,
    traits,
    clique,
    techniques: opts.techniques ? [...opts.techniques] : [],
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

/** 按 v0.5 的权重抽一名待入门弟子的境界；高境界出现率严格递减 */
export function rollRecruitStage(state: GameState): { realm: RealmTier; stage: Stage } {
  const picked = pickWeighted(
    state,
    RECRUIT_STAGE_WEIGHTS.map((entry) => ({ item: entry, weight: entry.weight })),
  )
  return { realm: picked.realm, stage: picked.stage }
}

/** 生成一名待入门弟子（候选 / AI 直接招募都走这里），保证修为分布一致 */
export function createRecruitCharacter(
  state: GameState,
  cityId: CityId,
  factionId: FactionId | null,
): Character {
  const picked = rollRecruitStage(state)
  const age = 16 + (picked.realm - 1) * 16 + picked.stage * 5 + randInt(state, 0, 8)
  const loyalty = Math.max(
    35,
    62 - (picked.realm - 1) * 8 - picked.stage * 3 + randInt(state, 0, 18),
  )
  return createCharacter(state, {
    cityId,
    factionId,
    realm: picked.realm,
    stage: picked.stage,
    age,
    loyalty,
  })
}

function createDiplomacy(): Record<string, DiploPair> {
  const relations = buildInitialRelations()
  const diplomacy: Record<string, DiploPair> = {}
  for (const [key, relation] of Object.entries(relations)) {
    diplomacy[key] = { relation, status: 'peace', truceUntilTurn: 0, warStartTurn: 0 }
  }
  for (const [a, b] of INITIAL_WARS) {
    const key = relationKey(a, b)
    const pair = diplomacy[key]
    if (!pair) continue
    pair.status = 'war'
    pair.warStartTurn = 1
    pair.relation = Math.min(pair.relation, -30)
  }
  return diplomacy
}

function createOpeningOffers(): DiploOffer[] {
  return [
    {
      id: 'doffer_xuantian',
      fromFactionId: 'xuantian',
      toFactionId: 'qingxuan',
      kind: 'alliance',
      createdTurn: 1,
      expiresTurn: 8,
      note: '玄天剑宗宗主苏清和遣使：北荒兽潮将至，愿与青玄宗结「青岚盟」，共守北境。',
    },
  ]
}

export function createInitialState(seedInput: number, modeInput?: GameMode): GameState {
  const seed = (seedInput >>> 0) || 1
  const mode = normalizeMode(modeInput ?? DEFAULT_MODE)
  const mods = computeModeModifiers(mode)

  const state: GameState = {
    schemaVersion: SCHEMA_VERSION,
    seed,
    rngState: seed,
    turn: 1,
    maxTurns: mods.maxTurns,
    startYear: 1,
    playerId: PLAYER_ID,
    mode,
    factions: {},
    cities: {},
    characters: {},
    legions: {},
    sites: {},
    dungeons: createDungeons(),
    items: {},
    fog: {},
    intel: {},
    ritual: {
      seals: [],
      blood: 0,
      nineImmortalsTurn: null,
      evilSacrificeTurn: null,
      ascension: { charId: null, startedTurn: 0, completeTurn: 0, tribulations: 0 },
      lastSacrificeTurn: 0,
    },
    aiIntel: {},
    diplomacy: createDiplomacy(),
    alliances: {},
    diplomacyOffers: [],
    autoBreakthrough: mods.autoBreakthroughAllowed,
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
    },
  }

  for (const seedFaction of FACTION_SEEDS) {
    const startMultiplier = seedFaction.isPlayer ? mods.playerStart : mods.aiStart
    const faction: Faction = {
      id: seedFaction.id,
      name: seedFaction.name,
      seal: seedFaction.seal,
      color: seedFaction.color,
      isPlayer: seedFaction.isPlayer,
      disposition: seedFaction.disposition,
      resources: {
        stone: Math.round(seedFaction.stone * startMultiplier),
        food: Math.round(seedFaction.food * startMultiplier),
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
      bio: seedFaction.bio,
      politics: initialSectPolitics(seedFaction.isPlayer),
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
      region: regionAtHex(seedCity.hex).name,
      ritualCooldownUntilTurn: 0,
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

  // v0.4：开局先按己方城池点亮迷雾，并为视野内的非己方城池记下首份情报
  revealFogForFaction(state, PLAYER_ID)
  const openingVisible = visibleHexKeys(state, PLAYER_ID)
  for (const city of Object.values(state.cities)) {
    if (city.owner === PLAYER_ID) continue
    if (openingVisible.has(hexKey(city.hex))) state.intel[city.id] = 1
  }

  for (const seedChar of CHARACTER_SEEDS) {
    const city = state.cities[seedChar.cityId]
    const seedClique = cliqueForCharacter(seedChar.traits, seedChar.root, stableRoll(seedChar.id))
    const seedTechnique = initialTechniqueFor(seedClique, seedChar.realm, seedChar.id)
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
      clique: seedClique,
      techniques: seedTechnique ? [seedTechnique] : [],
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

  // 开局给两个候选弟子，第一屏就能体验招揽；修为按 v0.5 权重随机
  for (const cityId of ['linjiang', 'tianshu']) {
    const candidate = createRecruitCharacter(state, cityId, null)
    state.offers.push({
      id: makeId(state, 'offer'),
      cityId,
      characterId: candidate.id,
      cost: recruitCost(candidate.realm, candidate.stage),
    })
  }

  state.diplomacyOffers = createOpeningOffers()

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
    xuantian: { mayor: 'c_suqinghe' },
    jianmen: { mayor: 'c_guchangfeng' },
    baihong: { mayor: 'c_baihong' },
    yaowang: { mayor: 'c_mingyi' },
    baicao: { mayor: 'c_qingnang' },
    youming: { mayor: 'c_youwujiu' },
    wangchuan: { mayor: 'c_mengjiuyou' },
    baiguling: { mayor: 'c_baigu' },
    ziyou: { mayor: 'c_luxiaoyao' },
    luoyun: { mayor: 'c_yeqingzhou' },
    wushen: { mayor: 'c_yueji' },
    guxi: { mayor: 'c_gutong' },
    taiqing: { mayor: 'c_xuanji' },
    zixiao: { mayor: 'c_yunhe' },
    xingshu: { mayor: 'c_suanzhong' },
    guanlan: { mayor: 'c_guanlan' },
    chishui: { mayor: 'c_xuehezi' },
    xuehe: { mayor: 'c_chishui' },
    jinwu: { mayor: 'c_jinwu' },
    haishi: { mayor: 'c_haishi' },
    wanghaizhen: { mayor: 'c_wanghai' },
    duanrenya: { mayor: 'c_duanren' },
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

  // 一城之力：玩家只剩山门，其余城池自立
  if (mods.oneCityStart) {
    const capital = Object.values(state.cities).find((city) => city.owner === PLAYER_ID && city.isCapital)
    if (capital) {
      for (const city of Object.values(state.cities)) {
        if (city.owner !== PLAYER_ID || city.id === capital.id) continue
        city.owner = null
        city.loyalty = 40
        city.queue = []
        city.upgrade = null
        city.officials = { mayor: null, general: null, sheriff: null }
        city.garrison.militia = Math.max(80, Math.round(city.garrison.militia * 0.5))
        city.buildings = {}
        city.specialty = '自立 · 旧部'
      }
      for (const character of Object.values(state.characters)) {
        if (character.factionId !== PLAYER_ID) continue
        if (character.location.kind === 'city' && character.location.cityId !== capital.id) {
          character.location = { kind: 'city', cityId: capital.id }
        }
      }
    }
  }

  const opening: Array<{ text: string; kind: 'info' | 'good' | 'bad' | 'war' | 'cult' }> = [
    { text: '天元元年 · 春。青玄宗山门大开，三峰弟子列于天枢峰下。', kind: 'info' },
    { text: '赤霄阁在落霞城秘密传教，落霞城忠诚持续下降；两宗已在东域商路交火。', kind: 'war' },
    { text: '北荒玄天剑宗遣使入山；西漠药王谷、南疆巫族、散修盟皆在观望。', kind: 'info' },
    { text: '东海太虚道宫与天机阁争夺航路，南荒血河宗与金乌商盟沿赤水对峙；八域十二方，无人肯先动。', kind: 'info' },
    { text: '剑堂、丹堂、律堂三派长老在议事后各怀心事——宗门之内，也是一场战争。', kind: 'info' },
    { text: '东海之外尚有北溟、东溟、云州、南溟四域；十二域版图已开，粮道与补给线成为新的胜负手。', kind: 'info' },
    { text: '掌门凌沧溟闭关前留下一句话：东域要变天了。', kind: 'info' },
    { text: '本局模式：' + modeName(mode) + '。', kind: 'info' },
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

export function modeMaxTurns(mode: GameMode): number {
  return computeModeModifiers(mode).maxTurns
}
