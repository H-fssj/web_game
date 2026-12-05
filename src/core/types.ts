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
export type ItemId = string
export type DungeonId = string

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

/**
 * 法修境界：1 练气 / 2 筑基 / 3 金丹 / 4 元婴 / 5 化神 / 6 炼虚 / 7 合体 / 8 大乘 / 9 渡劫
 * v0.2 上限为渡劫后期（圆满）。
 */
export type RealmTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9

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

/** 装备部位。丹药不占部位，用 kind='pill' 区分 */
export type EquipSlot = 'weapon' | 'armor' | 'accessory'
export type ItemKind = 'pill' | EquipSlot
/** 0 下品 / 1 中品 / 2 上品 / 3 极品 */
export type ItemQuality = 0 | 1 | 2 | 3

/** 物品效果。百分比用小数（0.08 = +8%），breakBonus 用百分点（6 = +6%） */
export interface ItemEffect {
  /** 战力 */
  powerPct?: number
  /** 修炼速度 */
  cultPct?: number
  /** 突破成功率，百分点 */
  breakBonus?: number
  /** 寿元上限 +N 年 */
  lifespan?: number
  /** 忠诚 */
  loyalty?: number
  /** 立即获得修为 */
  exp?: number
  /** 疗伤（清除受伤状态） */
  heal?: boolean
  /** 若填写，则效果为限时增益而非永久；单位回合 */
  buffTurns?: number
}

export interface Item {
  id: ItemId
  factionId: FactionId
  recipeKey: string
  quality: ItemQuality
  craftedTurn: number
}

/** 永久丹药加成（服用后累计） */
export interface CharacterBonus {
  powerPct: number
  cultPct: number
  breakBonus: number
  lifespan: number
}

export interface Buff {
  label: string
  powerPct: number
  cultPct: number
  breakBonus: number
  /** 到该回合结束前有效；state.turn >= untilTurn 时移除 */
  untilTurn: number
}

export interface Dungeon {
  id: DungeonId
  name: string
  hex: HexCoord
  tier: 1 | 2 | 3 | 4 | 5
  /** 早于该回合不可再闯 */
  cooldownUntilTurn: number
  clears: number
}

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
  /** 府库：未装备的成品（丹药 / 武器 / 护甲 / 饰品） */
  inventory: ItemId[]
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

/** 城池扩建工期。与建筑队列分开，避免「扩建被建筑队列卡死」 */
export interface CityUpgradeOrder {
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
  /** 扩建工期；null 表示当前没有扩建 */
  upgrade: CityUpgradeOrder | null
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
  /** 装备，每部位至多一件，值为 ItemId */
  equipment: Partial<Record<EquipSlot, ItemId>>
  /** 永久丹药加成 */
  bonus: CharacterBonus
  /** 限时增益（破障丹等） */
  buffs: Buff[]
  /** 最近一次闯秘境的回合，防止同回合反复出行 */
  expeditionTurn: number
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
  /** 秘境成功次数 */
  dungeonsCleared: number
  /** 炼制成品件数 */
  itemsCrafted: number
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
  /** 秘境点位 */
  dungeons: Record<DungeonId, Dungeon>
  /** 所有已炼制的成品，归属由 factionId 决定；装配状态由角色的 equipment 反查 */
  items: Record<ItemId, Item>
  /** 修为圆满且成功率 ≥20% 时自动突破 */
  autoBreakthrough: boolean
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
  | { kind: 'upgradeCity'; cityId: CityId }
  | { kind: 'setTax'; cityId: CityId; rate: number }
  | { kind: 'assign'; cityId: CityId; role: OfficialRole; charId: CharId | null }
  | { kind: 'award'; charId: CharId }
  | { kind: 'sendLegion'; fromCityId: CityId; toCityId: CityId; charIds: CharId[]; militia: number }
  | { kind: 'breakthrough'; charId: CharId }
  | { kind: 'breakthroughAll' }
  | { kind: 'setAutoBreakthrough'; enabled: boolean }
  | { kind: 'explore'; cityId: CityId; dungeonId: DungeonId; charIds: CharId[] }
  | { kind: 'craft'; cityId: CityId; recipeKey: string }
  | { kind: 'equip'; charId: CharId; itemId: ItemId }
  | { kind: 'unequip'; charId: CharId; slot: EquipSlot }
  | { kind: 'usePill'; charId: CharId; itemId: ItemId }
  | { kind: 'buyMaterial'; tier: number; amount: number }

export interface CommandResult {
  state: GameState
  ok: boolean
  error: string | null
  /** 本次操作产生的提示（成功也返回） */
  messages: string[]
}
