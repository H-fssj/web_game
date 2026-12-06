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
export type AllianceId = string

export interface HexCoord {
  /** 列（odd-r 偏移坐标） */
  c: number
  /** 行 */
  r: number
}

/**
 * 地形。名字与效果见 data/terrain.ts。
 * v0.3 扩展：丘陵、河流、渡口、荒漠、火山、灵脉、古战场。
 * 不可通行：peak / lake / river / abyss；river 只能从 ford 渡过。
 */
export type TerrainKey =
  | 'plain'
  | 'forest'
  | 'hill'
  | 'mountain'
  | 'peak'
  | 'lake'
  | 'river'
  | 'ford'
  | 'swamp'
  | 'desert'
  | 'snow'
  | 'volcano'
  | 'beastplain'
  | 'spiritvein'
  | 'ruin'
  | 'abyss'

/** 城池等级 1 集镇 / 2 县城 / 3 郡城 / 4 州城 / 5 王城 */
export type CityLevel = 1 | 2 | 3 | 4 | 5

/**
 * 法修境界：1 练气 / 2 筑基 / 3 金丹 / 4 元婴 / 5 化神 / 6 炼虚 / 7 合体 / 8 大乘 / 9 渡劫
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
/** 宗门内部三派：剑堂 / 丹堂 / 律堂 */
export type SectCliqueKey = 'sword' | 'alchemy' | 'law'
/** 军团姿态：正常行军 / 主动截击 / 截粮道 */
export type LegionStance = 'march' | 'intercept' | 'raid'
export type CoupChoice = 'yield' | 'suppress' | 'abdicate'

/** 功法 ID，定义见 data/techniques.ts */
export type TechniqueId = string
/** 宗门政策 ID，定义见 data/policies.ts */
export type SectPolicyKey = string
/** 人物线 ID，定义见 data/storylines.ts */
export type StorylineKey = string

/** 势力对玩家的基础态度，用于界面标签与 AI 初始倾向 */
export type FactionDisposition = 'friendly' | 'neutral' | 'hostile'

export type CharLocation =
  | { kind: 'city'; cityId: CityId }
  | { kind: 'legion'; legionId: LegionId }

/* ------------------------------------------------------------------ */
/* 材料                                                                */
/* ------------------------------------------------------------------ */

export type MaterialKind = 'herb' | 'ore' | 'beast' | 'jade' | 'relic'

/** 具名材料 ID，例如 h1 / o3 / b5；定义见 data/materials.ts */
export type MaterialId = string

/** 势力材料库存：材料 ID → 数量 */
export type MaterialStock = Record<MaterialId, number>

/** 配方 / 突破的需求：按阶 + 可选类别 + 数量匹配任意具名材料 */
export interface MaterialRequirement {
  tier: number
  kind?: MaterialKind
  count: number
}

/* ------------------------------------------------------------------ */
/* 开局模式                                                            */
/* ------------------------------------------------------------------ */

export type DifficultyKey = 'easy' | 'normal' | 'hard' | 'extreme'

/** v0.6：挑战模式有回合上限；无尽模式不设回合上限 */
export type GameModeType = 'challenge' | 'endless'

export type SpecialConditionKey =
  | 'tianzai'
  | 'lingqi'
  | 'qunxiong'
  | 'yaochao'
  | 'fengling'
  | 'shouyuan'
  | 'mijing'
  | 'tiexue'
  | 'yicheng'
  | 'shanglu'

/** 写入存档的开局模式；派生修正统一由 selectors.modeModifiers 计算 */
export interface GameMode {
  /** 缺省视为挑战模式，兼容 v0.5 及更早的存档 / 调用 */
  modeType?: GameModeType
  difficulty: DifficultyKey
  conditions: SpecialConditionKey[]
}

/** 装备部位。丹药不占部位，用 kind='pill' 区分；符箓与法宝各有独立槽位 */
export type EquipSlot = 'weapon' | 'armor' | 'accessory' | 'talisman' | 'artifact'
export type ItemKind = 'pill' | 'manual' | EquipSlot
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
  /** 秘境主题决定掉落材料类别 */
  lootKind: MaterialKind
  /** 早于该回合不可再闯 */
  cooldownUntilTurn: number
  clears: number
}

/* ------------------------------------------------------------------ */
/* 外交                                                                */
/* ------------------------------------------------------------------ */

/**
 * 战争迷雾：只记录「已经探明」的格，未出现的格视为未知。
 * 键为 hexKey(c,r)，值为 1，便于 JSON 存档与旧档补字段。
 */
export type FogMap = Record<string, 1>

/** 城池情报：最后一次遣探的回合。0 / 缺失表示从未探明 */
export type IntelMap = Record<CityId, number>

/** 白日飞升仪式：渡劫圆满的修士闭关 3 回合，期间可能遭遇天劫 */
export interface AscensionRitual {
  charId: CharId | null
  startedTurn: number
  completeTurn: number
  tribulations: number
}

/** 九仙 / 邪祭 / 飞升三条仪式胜利线的进度 */
export interface RitualState {
  /** 已取得的「仙缘」来源（秘境 ID，去重）；集齐 9 道即九仙降世 */
  seals: DungeonId[]
  /** 邪祭血值；达到目标即邪祭天开 */
  blood: number
  /** 达成胜利的回合，便于终局展示 */
  nineImmortalsTurn: number | null
  evilSacrificeTurn: number | null
  ascension: AscensionRitual
  /** 最近一次血祭的回合：每回合最多一次 */
  lastSacrificeTurn: number
}

/** 一次逼宫；玩家需在期限内决定妥协 / 镇压 / 退位 */
export interface SectCoup {
  clique: SectCliqueKey
  deadlineTurn: number
  demand: string
}

/** v0.6：权斗人物线。一次只推进一条，玩家在宗门面板做出选择。 */
export interface SectStoryline {
  key: StorylineKey
  /** 卷入其中的本宗人物 */
  characterId: CharId
  /** 当前阶段，0 起 */
  stage: number
  startedTurn: number
  /** 已做出过的选择，供档案追溯 */
  choices: string[]
}

/** 势力内部权斗状态 */
export interface SectPolitics {
  /** 掌门权威 0–100 */
  authority: number
  /** 三派影响力，合计约 100 */
  cliques: Record<SectCliqueKey, number>
  /** 宗门动荡 0–100 */
  unrest: number
  /** 上一次结算回合，防重复漂移 */
  lastTurn: number
  coup: SectCoup | null
  purges: number
  appeasements: number
  lastCoupTurn: number
  /** v0.6：当前国策；null 表示无 */
  policy: SectPolicyKey | null
  /** 国策到期回合（state.turn > 该值即失效） */
  policyUntilTurn: number
  /** v0.6：当前人物线 */
  storyline: SectStoryline | null
  /** 已完成的人物线 ID */
  completedStorylines: string[]
}

/** AI 对某座城的最后一次观测；用于实现 AI 的信息不对称 */
export interface AiCityIntel {
  turn: number
  defense: number
  militia: number
  characters: number
  owner: FactionId | null
}

export type DiploStatus = 'peace' | 'war'

/** 无向关系，键为 [a,b].sort().join('|') */
export interface DiploPair {
  relation: number
  status: DiploStatus
  /** 停战期结束回合；之前不可宣战 */
  truceUntilTurn: number
  /** 本次战争开始回合，用于 AI 求和判断 */
  warStartTurn: number
}

export type DiploOfferKind = 'alliance' | 'peace'

/** AI 主动递来的外交使节；玩家在左栏接受/拒绝 */
export interface DiploOffer {
  id: string
  fromFactionId: FactionId
  toFactionId: FactionId
  kind: DiploOfferKind
  createdTurn: number
  expiresTurn: number
  note: string
}

/** 联盟。members 含盟主；同一势力最多加入一个联盟 */
export interface Alliance {
  id: AllianceId
  name: string
  members: FactionId[]
  leaderId: FactionId
  foundedTurn: number
  /** 下一届盟主选举回合 */
  electionDueTurn: number
  /** 盟主指定的共同进攻目标 */
  targetCityId: CityId | null
  /** 本轮竞选投入带来的威望加成，选举后清零 */
  campaignBonus: Record<FactionId, number>
  /** 上一届票型：投票者 → 被投者 */
  votes: Record<FactionId, FactionId>
  lastElectionTurn: number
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
  /** 对玩家的基础态度 */
  disposition: FactionDisposition
  resources: FactionResources
  /** 府库：未装备的成品（丹药 / 武器 / 护甲 / 饰品） */
  inventory: ItemId[]
  ai: { persona: AiPersona; aggression: number } | null
  alive: boolean
  foundedYear: number
  motto: string
  /** 势力简介，外交页展示 */
  bio: string
  /** 宗门内部权斗（v0.5） */
  politics: SectPolitics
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
  /** 所属地理区域，界面展示用 */
  region: string
  /** 血祭冷却结束回合（v0.5） */
  ritualCooldownUntilTurn: number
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
  /** 所属宗门派系（v0.5）；散修 / 候选也可能有倾向 */
  clique: SectCliqueKey | null
  /** v0.6：已习功法（受境界限制的槽位，见 data/techniques.ts） */
  techniques: TechniqueId[]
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
  /** 寻路得到的完整路径（含起点与终点），用于地图绘制与行军损耗 */
  path: HexCoord[]
  /** 路径总代价（地形移动点） */
  moveCost: number
  /** 当前所在路径下标；缺省视为 0（旧档兼容） */
  pathIndex?: number
  /** 行军姿态；缺省视为 march */
  stance?: LegionStance
  /** 主动截击锁定的敌军军团 */
  interceptTargetId?: string | null
  /** v0.6：军团补给 0–100；缺省按满补给处理 */
  supply?: number
}

export type SiteKind = 'vein' | 'herb' | 'beast' | 'jade' | 'relic'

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
  /** 结盟次数 */
  alliancesFormed: number
  /** 赢下的盟主选举次数 */
  electionsWon: number
  /** 达成的停战次数 */
  peaceMade: number
  /** 累计获得的材料份数 */
  materialsGathered: number
  /** 刺杀成功次数 */
  assassinations: number
  /** 单挑胜利次数 */
  duelsWon: number
  /** 邪祭献祭次数 */
  sacrifices: number
  /** 成功镇压逼宫次数 */
  coupsSurvived: number
  /** 清洗派系次数 */
  purges: number
  /** 血祭反噬次数 */
  sacrificeBacklashes: number
  /** 飞升仪式完成次数 */
  ascensions: number
  /** v0.6：主动截粮次数 */
  supplyRaids: number
  /** v0.6：因断粮造成的损兵总数 */
  supplyLosses: number
  /** v0.6：习成功法次数 */
  techniquesLearned: number
  /** v0.6：颁布国策次数 */
  policiesEnacted: number
  /** v0.6：完成人物线次数 */
  storylinesResolved: number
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
  /** 本局难度与特殊条件 */
  mode: GameMode
  factions: Record<FactionId, Faction>
  cities: Record<CityId, City>
  characters: Record<CharId, Character>
  legions: Record<LegionId, Legion>
  sites: Record<SiteId, ResourceSite>
  /** 秘境点位 */
  dungeons: Record<DungeonId, Dungeon>
  /** 所有已炼制的成品，归属由 factionId 决定；装配状态由角色的 equipment 反查 */
  items: Record<ItemId, Item>
  /** 战争迷雾：已探明格 hexKey → 1 */
  fog: FogMap
  /** 城池情报：最后遣探回合 */
  intel: IntelMap
  /** 九仙 / 邪祭 / 飞升胜利线 */
  ritual: RitualState
  /** AI 势力对城池的最后观测；玩家不写入，也不参与派生 */
  aiIntel: Record<FactionId, Record<CityId, AiCityIntel>>
  /** 势力两两关系，键为 [a,b].sort().join('|') */
  diplomacy: Record<string, DiploPair>
  /** 联盟，按 id 索引 */
  alliances: Record<AllianceId, Alliance>
  /** 待玩家处理的外交使节 */
  diplomacyOffers: DiploOffer[]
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
  | { kind: 'sendReinforcement'; fromCityId: CityId; toCityId: CityId; charIds: CharId[]; militia: number }
  | { kind: 'setLegionStance'; legionId: LegionId; stance: LegionStance }
  | { kind: 'redirectLegion'; legionId: LegionId; toCityId: CityId }
  | { kind: 'raidSupply'; legionId: LegionId; targetLegionId: LegionId }
  | { kind: 'scout'; fromCityId: CityId; targetCityId: CityId }
  | { kind: 'assassinate'; fromCityId: CityId; assassinId: CharId; targetCharId: CharId }
  | { kind: 'duel'; fromCityId: CityId; championId: CharId; targetCharId: CharId }
  | { kind: 'sacrifice'; cityId: CityId }
  | { kind: 'ascend'; charId: CharId }
  | { kind: 'sectAppease'; clique: SectCliqueKey }
  | { kind: 'sectPurge'; clique: SectCliqueKey }
  | { kind: 'sectPromote'; clique: SectCliqueKey }
  | { kind: 'resolveCoup'; choice: CoupChoice }
  | { kind: 'setSectPolicy'; policy: SectPolicyKey }
  | { kind: 'resolveStoryline'; choice: string }
  | { kind: 'breakthrough'; charId: CharId }
  | { kind: 'breakthroughAll' }
  | { kind: 'setAutoBreakthrough'; enabled: boolean }
  | { kind: 'explore'; cityId: CityId; dungeonId: DungeonId; charIds: CharId[] }
  | { kind: 'craft'; cityId: CityId; recipeKey: string }
  | { kind: 'equip'; charId: CharId; itemId: ItemId }
  | { kind: 'unequip'; charId: CharId; slot: EquipSlot }
  | { kind: 'usePill'; charId: CharId; itemId: ItemId }
  | { kind: 'learnTechnique'; charId: CharId; itemId: ItemId }
  | { kind: 'forgetTechnique'; charId: CharId; techniqueKey: TechniqueId }
  | { kind: 'buyTreasure'; cityId: CityId; treasureKind: 'talisman' | 'artifact' | 'manual' }
  | { kind: 'buyMaterial'; materialId: MaterialId; amount: number }
  | { kind: 'sellMaterial'; materialId: MaterialId; amount: number }
  | { kind: 'proposeAlliance'; factionId: FactionId }
  | { kind: 'proposePeace'; factionId: FactionId }
  | { kind: 'declareWar'; factionId: FactionId }
  | { kind: 'gift'; factionId: FactionId }
  | { kind: 'acceptDiploOffer'; offerId: string }
  | { kind: 'rejectDiploOffer'; offerId: string }
  | { kind: 'campaignElection' }
  | { kind: 'leaveAlliance' }
  | { kind: 'setAllianceTarget'; cityId: CityId }

export interface CommandResult {
  state: GameState
  ok: boolean
  error: string | null
  /** 本次操作产生的提示（成功也返回） */
  messages: string[]
}
