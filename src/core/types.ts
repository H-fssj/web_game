/**
 * 领域类型 —— core 层唯一的公共契约。
 *
 * 约定：
 * - 这里只有纯数据，没有类、没有方法、没有 React/DOM 依赖。
 * - 所有 ID 都是字符串，存档可读、日志可读。
 * - 派生值（战力、产出、突破率）不存进状态，统一由 selectors 计算，避免存档漂移。
 */

export type FactionId = string
export type CityId = string
export type CharId = string
export type LegionId = string
export type SiteId = string

export interface HexCoord {
  /** 列（odd-r 偏移坐标） */
  c: number
  /** 行 */
  r: number
}

/** 地形。名字与效果见 data/terrain.ts */
export type TerrainKey =
  | 'plain'
  | 'forest'
  | 'mountain'
  | 'lake'
  | 'snow'
  | 'peak'
  | 'swamp'
  | 'beastplain'
  | 'abyss'

/** 城池等级 1 集镇 / 2 县城 / 3 郡城 / 4 州城 / 5 王城 */
export type CityLevel = 1 | 2 | 3 | 4 | 5

/** 法修境界：1 练气 / 2 筑基 / 3 金丹 / 4 元婴（v0.1 上限） */
export type RealmTier = 1 | 2 | 3 | 4

/** 小阶：0 初期 / 1 中期 / 2 后期 */
export type Stage = 0 | 1 | 2

export type RootKey = 'mixed' | 'low' | 'mid' | 'high' | 'earth' | 'heaven' | 'void'
export type ComprehensionKey = 'dull' | 'normal' | 'sharp' | 'spirit' | 'genius' | 'heaven'
export type TraitKey = string
export type BuildingKey = string
export type OfficialRole = 'mayor' | 'general' | 'sheriff'
export type AiPersona = 'pioneer' | 'conservative' | 'schemer'

export type CharLocation =
  | { kind: 'city'; cityId: CityId }
  | { kind: 'legion'; legionId: LegionId }

export type MaterialStock = Record<number, number>

export interface FactionResources {
  stone: number
  food: number
  materials: MaterialStock
  faith: number
  reputation: number
}

export interface Faction {
  id: FactionId
  name: string
  /** 顶栏印章字，单字 */
  seal: string
  /** 势力主色，必须是 CSS 颜色 */
  color: string
  isPlayer: boolean
  resources: FactionResources
  ai: { persona: AiPersona; aggression: number } | null
  alive: boolean
  foundedYear: number
  motto: string
}

export interface BuildOrder {
  building: BuildingKey
  targetLevel: number
  remainingTurns: number
  totalTurns: number
}

export interface CityOfficials {
  mayor: CharId | null
  general: CharId | null
  sheriff: CharId | null
}

/**
 * 驻军。修士不冗余存放：谁在城里，由 Character.location 唯一决定，
 * 避免「角色移动了但驻军列表没更新」这类漂移。
 */
export interface CityGarrison {
  /** 凡兵数量 */
  militia: number
}

export interface City {
  id: CityId
  name: string
  level: CityLevel
  hex: HexCoord
  terrain: TerrainKey
  owner: FactionId | null
  population: number
  loyalty: number
  /** 建筑等级，0 或缺失表示没有 */
  buildings: Partial<Record<BuildingKey, number>>
  queue: BuildOrder[]
  /** 税率 0.10 / 0.15 / 0.25 */
  taxRate: number
  officials: CityOfficials
  garrison: CityGarrison
  /** 灵根检测进度，累计到 1 产出一个候选 */
  detectProgress: number
  specialty: string
  flavor: string
  isCapital: boolean
  foundedYear: number
}

export interface HistoryEntry {
  turn: number
  year: number
  text: string
}

export interface Character {
  id: CharId
  name: string
  factionId: FactionId | null
  location: CharLocation
  realm: RealmTier
  stage: Stage
  exp: number
  age: number
  /** 0-120 */
  loyalty: number
  root: RootKey
  comprehension: ComprehensionKey
  traits: TraitKey[]
  /** 受伤恢复的回合（不含），turn < injuredUntilTurn 时战力减半 */
  injuredUntilTurn: number
  history: HistoryEntry[]
  bio: string
  originCityId: CityId | null
}

export interface Legion {
  id: LegionId
  factionId: FactionId
  fromCityId: CityId
  targetCityId: CityId
  charIds: CharId[]
  militia: number
  departTurn: number
  arriveTurn: number
}

export type SiteKind = 'vein' | 'herb' | 'beast' | 'jade'

export interface ResourceSite {
  id: SiteId
  hex: HexCoord
  tier: 1 | 2 | 3 | 4 | 5
  kind: SiteKind
  name: string
}

/**
 * 招揽候选。候选本身就是一名 factionId 为 null 的角色，避免属性重复存储；
 * 招揽只是把 factionId 落到本宗并扣灵石。
 */
export interface RecruitOffer {
  id: string
  cityId: CityId
  characterId: CharId
  cost: number
}

export type LogKind = 'info' | 'good' | 'bad' | 'war' | 'cult'

export interface LogEntry {
  id: number
  turn: number
  year: number
  text: string
  kind: LogKind
}

export type GameStatus = 'playing' | 'won' | 'lost'

export interface GameStats {
  battles: number
  citiesTaken: number
  citiesLost: number
  charsLost: number
  breakthroughs: number
  breakthroughsFailed: number
}

export interface GameState {
  /** 存档结构版本，改动结构必须 +1 并补迁移 */
  schemaVersion: number
  seed: number
  /** 可复现随机数状态（mulberry32） */
  rngState: number
  turn: number
  maxTurns: number
  /** 开局年号：天元元年 = 1 */
  startYear: number
  playerId: FactionId
  factions: Record<FactionId, Faction>
  cities: Record<CityId, City>
  characters: Record<CharId, Character>
  legions: Record<LegionId, Legion>
  sites: Record<SiteId, ResourceSite>
  offers: RecruitOffer[]
  log: LogEntry[]
  /** 随机事件已触发次数，用于 maxTimes 限制 */
  eventCounts: Record<string, number>
  status: GameStatus
  ending: string | null
  /** 自增 ID 序号，保证同种子下 ID 可复现 */
  seq: number
  stats: GameStats
}

export type Command =
  | { kind: 'endTurn' }
  | { kind: 'recruit'; offerId: string }
  | { kind: 'dismissOffer'; offerId: string }
  | { kind: 'build'; cityId: CityId; building: BuildingKey }
  | { kind: 'cancelBuild'; cityId: CityId; index: number }
  | { kind: 'setTax'; cityId: CityId; rate: number }
  | { kind: 'assign'; cityId: CityId; role: OfficialRole; charId: CharId | null }
  | { kind: 'award'; charId: CharId }
  | { kind: 'sendLegion'; fromCityId: CityId; toCityId: CityId; charIds: CharId[]; militia: number }
  | { kind: 'breakthrough'; charId: CharId }

export interface CommandResult {
  state: GameState
  ok: boolean
  error: string | null
  /** 本次操作产生的提示（成功也返回） */
  messages: string[]
}
